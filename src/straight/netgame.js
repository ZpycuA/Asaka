/* ============================================================
   Straight 联机 · 网络对局
   ------------------------------------------------------------
   主机权威模型：
     · 主机以 20Hz 推进模式并广播快照；
     · 客户端 20Hz 上报输入，渲染时对快照做插值；
     · 主机保存 2 秒位置历史，命中判定可回溯 100ms；
     · 机器人由模式 tick 的 applyBotAI 驱动巡逻/开火。
   Loopback 与 WebSocket 走同一套消息，不伪造在线状态。
   ============================================================ */

import { EventEmitter, LoopbackHub, WebSocketTransport } from './transport.js';
import { createDefaultModeRegistry, spawnPosition } from './modes.js';
import { createMessage, validate, PROTOCOL_VERSION } from './protocol.js';

const DEFAULT_WS_URL = 'ws://127.0.0.1:8787';
const DEFAULT_TICK_RATE = 20;
const DEFAULT_INTERP_MS = 100;
const DEFAULT_LAG_COMP_MS = 100;
const PLAYER_SPEED = 4.4;
const PLAYER_DAMAGE = 25;
const BOT_PLAYER_DAMAGE = 12;
const BOT_ENEMY_DAMAGE = 18;
const MAP_LIMIT = 32;

let NEXT_NET_ID = 1;

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function finiteOr(value, fallback = 0) {
  return Number.isFinite(value) ? value : fallback;
}

function sanitizeName(value, fallback = '玩家') {
  const text = String(value ?? '').trim().slice(0, 24);
  return text || fallback;
}

function makeRoomCode() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) code += alphabet[Math.floor(Math.random() * alphabet.length)];
  return code;
}

function cloneJson(value, fallback = null) {
  try {
    return JSON.parse(JSON.stringify(value));
  } catch {
    return fallback;
  }
}

export class NetGame extends EventEmitter {
  constructor(opts = {}) {
    super();
    this.registry = opts.registry || createDefaultModeRegistry();
    this.name = sanitizeName(opts.name);
    this.rng = typeof opts.rng === 'function' ? opts.rng : Math.random;
    this.idPrefix = `net${NEXT_NET_ID++}`;

    this.role = 'idle'; // idle / host / client / spectator
    this.isHost = false;
    this.roomCode = null;
    this.url = null;
    this.hostId = null;
    this.selfId = null;
    this.mode = null;
    this.modeId = null;

    this.players = new Map();
    this.state = {};
    this.started = false;
    this.ended = false;
    this.result = null;
    this.tick = 0;
    this.time = 0;

    this.snapshotRate = opts.snapshotRate || DEFAULT_TICK_RATE;
    this.inputRate = opts.inputRate || DEFAULT_TICK_RATE;
    this.interpolationDelayMs = opts.interpolationDelayMs ?? DEFAULT_INTERP_MS;
    this.lagCompensationMs = opts.lagCompensationMs ?? DEFAULT_LAG_COMP_MS;
    this.maxPlayers = 16;

    this.hub = opts.hub || null;
    this.transport = null;
    this.peers = new Map(); // peerId -> { transport, playerId }
    this.hostTransport = null;

    this.currentInput = { moveX: 0, moveZ: 0, yaw: 0, pitch: 0, buttons: 0 };
    this._inputSeq = 0;
    this._tickAcc = 0;
    this._inputAcc = 0;
    this._joinOrder = 0;
    this._botSeq = 0;
    this._playerSeq = 0;
    this._leaving = false;
    this._joining = false;
    this._pendingWelcome = null;
    this._welcomeTimer = null;
    this._lastSnapshot = null;
    this._history = [];
    this._interp = [];
    this._playerCenter = { x: 0, z: 0 };
    this._modeEmit = (kind, data) => this._onModeEmit(kind, data);
    this._ctx = {
      state: this.state,
      players: this.players,
      dt: 0,
      now: 0,
      rng: this.rng,
      emit: this._modeEmit,
    };
  }

  /* ----------------------------------------------------------
     生命周期
     ---------------------------------------------------------- */
  async host(opts = {}) {
    if (this.role !== 'idle') throw new Error('已经在房间中');
    const mode = opts.modeDef || this.registry.get(opts.mode || 'pvp_dm');
    if (!mode) throw new Error(`未知模式: ${opts.mode || 'pvp_dm'}`);
    this._resetSession();

    this.mode = mode;
    this.modeId = mode.id;
    this.name = sanitizeName(opts.name || this.name);
    this.maxPlayers = clamp(opts.maxPlayers || mode.maxPlayers || 12, 1, 64);
    this.roomCode = String(opts.room || opts.roomCode || makeRoomCode()).toUpperCase().slice(0, 16);
    this.url = opts.url || `loop://${this.roomCode}`;
    if (/^wss?:/i.test(this.url)) {
      this.role = 'idle';
      this.isHost = false;
      throw new Error('浏览器端主机只能使用 Loopback；WebSocket 房间需要独立服务器');
    }
    this.role = 'host';
    this.isHost = true;

    if (opts.transport) {
      this.transport = opts.transport;
      if (this.transport.open === false && typeof this.transport.connect === 'function') {
        await this.transport.connect(this.url, { role: 'server' });
      }
    } else {
      this.hub = opts.hub || this.hub || new LoopbackHub({
        latencyMs: opts.latencyMs || 0,
        lossRate: opts.lossRate || 0,
        rng: opts.rng || this.rng,
      });
      this.transport = this.hub.listen(this.url, opts);
    }
    this.hostTransport = this.transport;
    this.transport.on('connection', (peer) => this._bindPeer(peer));
    this.transport.on('message', (msg, meta) => this._onHostMessage(msg, meta));
    this.transport.on('disconnect', (peer) => this._onPeerGone(peer));
    this.transport.on('error', (err) => this.emit('error', err));

    this.selfId = `${this.idPrefix}-host`;
    this._createPlayer({ id: this.selfId, name: this.name, ready: true, host: true });
    if (opts.bots) this.fillBots(opts.bots);

    this.mode.setup(this._ctx);
    this.hostId = this.selfId;
    this.started = opts.started === true;
    this._lastSnapshot = this._buildSnapshot();
    this.emit('welcome', {
      selfId: this.selfId,
      hostId: this.hostId,
      room: this.roomCode,
      mode: this.modeId,
      players: this.getPlayers(),
      started: this.started,
      host: true,
    });
    this.emit('players', this.getPlayers());
    this._broadcastSnapshot();
    return this;
  }

  async join(opts = {}) {
    if (this.role !== 'idle') throw new Error('已经在房间中');
    const room = String(opts.room || opts.code || opts.roomCode || '').trim();
    if (!room) throw new Error('缺少房间码');
    this._resetSession();
    this.name = sanitizeName(opts.name || this.name);
    this.roomCode = room.toUpperCase().slice(0, 16);
    this.role = 'client';
    this.isHost = false;
    this._joining = true;
    this._leaving = false;

    const serverUrl = opts.url || opts.serverUrl || '';
    if (serverUrl && /^wss?:/i.test(serverUrl)) {
      this.url = serverUrl;
      this.transport = opts.transport || new WebSocketTransport(opts.transportOptions || {});
    } else {
      this.url = opts.url || `loop://${this.roomCode}`;
      this.hub = opts.hub || this.hub || null;
      if (!this.hub) {
        const err = new Error('本地加入需要与主机共享 LoopbackHub；填写 ws:// 地址可连接真实服务器');
        this._joining = false;
        this.role = 'idle';
        this.emit('error', err);
        throw err;
      }
      this.transport = opts.transport || this.hub.createClient(opts.clientOptions || {});
    }

    const transport = this.transport;
    transport.on('message', (msg) => this._onClientMessage(msg));
    transport.on('close', (info) => this._onClientClose(info));
    transport.on('error', (err) => this.emit('error', err));

    try {
      await transport.connect(this.url, opts.connectOptions || {});
    } catch (err) {
      this._joining = false;
      this.role = 'idle';
      this._closeTransport();
      this.emit('error', err);
      throw err;
    }

    const welcome = new Promise((resolve, reject) => {
      this._pendingWelcome = { resolve, reject };
    });
    const timeoutMs = opts.timeoutMs ?? 6000;
    this._welcomeTimer = setTimeout(() => {
      this._welcomeTimer = null;
      this._failJoin(new Error(`加入房间超时: ${this.roomCode}`));
    }, timeoutMs);
    this._welcomeTimer.unref?.();

    try {
      this._send(transport, createMessage('hello', {
        name: this.name,
        client: 'straight-web',
      }));
      this._send(transport, createMessage('join', {
        room: this.roomCode,
        name: this.name,
      }));
      await welcome;
      this._joining = false;
      return this;
    } catch (err) {
      this._joining = false;
      this.emit('error', err);
      throw err;
    }
  }

  _applyWelcome(msg) {
    const mode = this.registry.get(msg.mode);
    if (!mode) throw new Error(`本机没有模式: ${msg.mode}`);
    this.mode = mode;
    this.modeId = mode.id;
    this.selfId = msg.selfId;
    this.hostId = msg.hostId;
    this.roomCode = msg.room || this.roomCode;
    this.players = new Map((msg.players || []).map((p) => [p.id, this._deserializePlayer(p)]));
    this.state = msg.state || {};
    this.started = !!msg.started;
    this._ctx.players = this.players;
    this._ctx.state = this.state;
    this._clearWelcomeTimer();
    this._resolveWelcome(msg);
    this.emit('welcome', {
      ...msg,
      players: this.getPlayers(),
      host: false,
    });
    this.emit('players', this.getPlayers());
  }

  _resolveWelcome(msg) {
    if (!this._pendingWelcome) return;
    const { resolve } = this._pendingWelcome;
    this._pendingWelcome = null;
    resolve(msg);
  }

  _rejectWelcome(err) {
    if (!this._pendingWelcome) return;
    const { reject } = this._pendingWelcome;
    this._pendingWelcome = null;
    reject(err);
  }

  _clearWelcomeTimer() {
    if (this._welcomeTimer) {
      clearTimeout(this._welcomeTimer);
      this._welcomeTimer = null;
    }
  }

  _failJoin(err) {
    this._clearWelcomeTimer();
    this._rejectWelcome(err);
    this._closeTransport();
    this._joining = false;
    this.role = 'idle';
    this.isHost = false;
    this.selfId = null;
    this.hostId = null;
    this.players.clear();
    this.emit('error', err);
  }

  leave() {
    if (this.role === 'idle') return false;
    this._leaving = true;
    const transport = this.transport;

    if (this.isHost && transport) {
      const next = this._nextHostCandidate();
      try {
        this._broadcast(createMessage('event', {
          kind: 'host_left',
          time: this.time,
          data: { hostId: this.selfId, nextHostId: next ? next.id : null },
        }));
      } catch { /* 广播失败不阻塞离开 */ }
      transport.flush?.();
    } else if (transport) {
      try {
        this._send(transport, createMessage('leave', { reason: 'left' }));
      } catch { /* ignore */ }
      transport.flush?.();
    }

    this._closeTransport();
    this._cleanupSession();
    this._leaving = false;
    this.emit('left', { reason: 'left' });
    this.emit('close', { manual: true, willRetry: false });
    return true;
  }

  _closeTransport() {
    if (!this.transport) return;
    try { this.transport.close({ reason: 'left' }); } catch { /* ignore */ }
    this.transport = null;
    this.hostTransport = null;
    this.peers.clear();
  }

  _cleanupSession() {
    this._clearWelcomeTimer();
    this._rejectWelcome(new Error('会话已结束'));
    this.role = 'idle';
    this.isHost = false;
    this.roomCode = null;
    this.url = null;
    this.hostId = null;
    this.selfId = null;
    this.mode = null;
    this.modeId = null;
    this.players = new Map();
    this.state = {};
    this.started = false;
    this.ended = false;
    this.result = null;
    this.tick = 0;
    this.time = 0;
    this._inputSeq = 0;
    this._tickAcc = 0;
    this._inputAcc = 0;
    this._joinOrder = 0;
    this._botSeq = 0;
    this._playerSeq = 0;
    this._lastSnapshot = null;
    this._history = [];
    this._interp = [];
    this.currentInput = { moveX: 0, moveZ: 0, yaw: 0, pitch: 0, buttons: 0 };
    this._ctx = {
      state: this.state,
      players: this.players,
      dt: 0,
      now: 0,
      rng: this.rng,
      emit: this._modeEmit,
    };
  }

  _resetSession() {
    // 只重置对局数据，保留 hub 与 registry，便于同页面再次建房
    this.players = new Map();
    this.state = {};
    this.selfId = null;
    this.hostId = null;
    this.started = false;
    this.ended = false;
    this.result = null;
    this.tick = 0;
    this.time = 0;
    this._inputSeq = 0;
    this._tickAcc = 0;
    this._inputAcc = 0;
    this._joinOrder = 0;
    this._botSeq = 0;
    this._playerSeq = 0;
    this._lastSnapshot = null;
    this._history = [];
    this._interp = [];
    this._leaving = false;
    this._joining = false;
    this._ctx = {
      state: this.state,
      players: this.players,
      dt: 0,
      now: 0,
      rng: this.rng,
      emit: this._modeEmit,
    };
  }

  start() {
    if (!this.isHost) throw new Error('只有主机可以开始对局');
    if (this.ended) throw new Error('对局已结束，请重新创建房间');
    if (this.started) return false;
    this.started = true;
    this.ended = false;
    const ev = { kind: 'match_started', time: this.time };
    this.emit('event', ev);
    this._broadcast(createMessage('event', { kind: ev.kind, time: ev.time, data: {} }));
    this.emit('start', ev);
    this._broadcastSnapshot();
    return true;
  }

  /* ----------------------------------------------------------
     玩家与机器人
     ---------------------------------------------------------- */
  fillBots(count) {
    if (!this.isHost) throw new Error('只有主机可以填充机器人');
    const wanted = Math.max(0, Math.floor(Number(count) || 0));
    const capacity = Math.max(0, this.maxPlayers - this.players.size);
    const actual = Math.min(wanted, capacity);
    for (let i = 0; i < actual; i++) {
      this._botSeq += 1;
      this._createPlayer({
        id: `${this.idPrefix}-bot${this._botSeq}`,
        name: `BOT-${String(this._botSeq).padStart(2, '0')}`,
        bot: true,
        ready: true,
      });
    }
    if (actual > 0) {
      this.emit('players', this.getPlayers());
      this._broadcastSnapshot();
    }
    return actual;
  }

  _createPlayer(opts = {}) {
    this._joinOrder += 1;
    const team = opts.team && this.mode && this.mode.teams.includes(opts.team)
      ? opts.team
      : this._pickTeam();
    const index = this._joinOrder;
    const spawn = spawnPosition(index, this.rng);
    const player = {
      id: opts.id || `${this.idPrefix}-p${++this._playerSeq}`,
      name: sanitizeName(opts.name, opts.bot ? 'BOT' : '玩家'),
      team: team || 'ffa',
      hp: 100,
      maxHp: 100,
      score: 0,
      kills: 0,
      deaths: 0,
      alive: true,
      ready: opts.ready !== false,
      bot: !!opts.bot,
      latency: 0,
      joinOrder: index,
      respawnIn: 0,
      pos: { x: spawn.x, y: spawn.y, z: spawn.z },
      yaw: 0,
      pitch: 0,
      lastSeq: -1,
      lastInput: null,
      lastInputAt: 0,
      lastFireAt: -1,
      aiTimer: 0,
      fireCooldown: 0,
    };
    this.players.set(player.id, player);
    return player;
  }

  _pickTeam() {
    if (!this.mode || !Array.isArray(this.mode.teams) || this.mode.teams.length <= 1) {
      return this.mode && this.mode.teams ? this.mode.teams[0] : 'ffa';
    }
    const counts = new Map(this.mode.teams.map((team) => [team, 0]));
    for (const player of this.players.values()) {
      if (counts.has(player.team)) counts.set(player.team, counts.get(player.team) + 1);
    }
    let best = this.mode.teams[0];
    for (const team of this.mode.teams) {
      if (counts.get(team) < counts.get(best)) best = team;
    }
    return best;
  }

  getPlayers() {
    return [...this.players.values()].map((p) => this._serializePlayer(p));
  }

  getSelf() {
    const player = this.selfId ? this.players.get(this.selfId) : null;
    return player ? this._serializePlayer(player) : null;
  }

  // 3D 联机接线：把本地玩家的真实 3D 坐标/血量写回权威状态，避免“大厅 2D、战局另一套”。
  setLocalPose(pose = {}) {
    const player = this.selfId ? this.players.get(this.selfId) : null;
    if (!player) return false;
    if (Number.isFinite(Number(pose.x))) player.pos.x = clamp(Number(pose.x), -MAP_LIMIT, MAP_LIMIT);
    if (Number.isFinite(Number(pose.z))) player.pos.z = clamp(Number(pose.z), -MAP_LIMIT, MAP_LIMIT);
    if (Number.isFinite(Number(pose.y))) player.pos.y = Number(pose.y);
    if (Number.isFinite(Number(pose.yaw))) player.yaw = Number(pose.yaw);
    if (Number.isFinite(Number(pose.hp))) player.hp = Math.max(0, Math.min(player.maxHp || 100, Number(pose.hp)));
    return true;
  }

  // 3D 命中结算入口：按 id 扣网络玩家血量，走现有的模式规则与事件广播。
  damagePlayer(targetId, amount, attackerId = null) {
    const target = this.players.get(targetId);
    if (!target) return false;
    const attacker = this.players.get(attackerId || this.selfId) || target;
    if (this.isHost) return this._damagePlayer(target, Math.max(1, Number(amount) || 1), attacker);
    // 客户端不直接改权威状态：交给主机处理。
    if (!this.transport || !this.transport.open) return false;
    return this._send(this.transport, createMessage('event', {
      kind: 'client_damage',
      targetId,
      amount: Math.max(1, Number(amount) || 1),
      time: this.time,
    }));
  }

  getSnapshot() {
    if (this._lastSnapshot) return cloneJson(this._lastSnapshot, this._lastSnapshot);
    return this.isHost ? this._buildSnapshot() : null;
  }

  getInterpolatedPlayers(nowMs = Date.now()) {
    if (this.isHost || this._interp.length === 0) return this.getPlayers();
    const buffer = this._interp;
    const latest = buffer[buffer.length - 1];
    const target = latest.serverTime
      - this.interpolationDelayMs / 1000
      - Math.max(0, nowMs - latest.recv) / 1000;

    let before = buffer[0];
    let after = buffer[buffer.length - 1];
    for (let i = 0; i < buffer.length; i++) {
      if (buffer[i].serverTime <= target) before = buffer[i];
      if (buffer[i].serverTime >= target) {
        after = buffer[i];
        break;
      }
    }
    if (!after) after = before;
    const span = after.serverTime - before.serverTime;
    const alpha = span > 0 ? clamp((target - before.serverTime) / span, 0, 1) : 0;

    return before.players.map((p) => {
      const q = after.players.find((item) => item.id === p.id) || p;
      return {
        ...p,
        x: p.x + (q.x - p.x) * alpha,
        y: p.y + (q.y - p.y) * alpha,
        z: p.z + (q.z - p.z) * alpha,
        yaw: q.yaw,
        hp: q.hp,
        alive: q.alive,
        score: q.score,
      };
    });
  }

  /* ----------------------------------------------------------
     每帧推进
     ---------------------------------------------------------- */
  update(dt) {
    if (!(dt > 0)) return;
    if (this.role === 'host') this._updateHost(dt);
    else if (this.role === 'client') this._updateClient(dt);
  }

  _updateHost(dt) {
    this.time += dt;
    this._tickAcc += dt;
    const step = 1 / this.snapshotRate;
    let guard = 0;
    while (this._tickAcc >= step && guard < 10) {
      this._tickAcc -= step;
      this._hostStep(step);
      guard++;
    }
    if (guard >= 10) this._tickAcc = 0;
  }

  _hostStep(dt) {
    this.tick += 1;
    this._ctx.dt = dt;
    this._ctx.now = this.time;
    this._ctx.state = this.state;
    this._ctx.players = this.players;

    if (this.started && !this.ended) {
      for (const player of this.players.values()) {
        if (!player.bot && player.alive) this._applyPlayerInput(player, dt);
      }
      try {
        this.mode.tick(this._ctx, dt);
      } catch (err) {
        this.emit('error', err);
      }
      const result = this.mode.checkWin(this._ctx);
      if (result && result.over) this._endMatch(result);
    }

    this._recordHistory();
    this._broadcastSnapshot();
  }

  _updateClient(dt) {
    this.time += dt;
    if (!this.transport || !this.transport.open || !this.selfId) return;
    this._inputAcc += dt;
    const step = 1 / this.inputRate;
    let guard = 0;
    while (this._inputAcc >= step && guard < 10) {
      this._inputAcc -= step;
      this._sendInput();
      guard++;
    }
    if (guard >= 10) this._inputAcc = 0;
  }

  _applyPlayerInput(player, dt) {
    const input = player.lastInput;
    if (!input) return;
    let mx = clamp(finiteOr(input.moveX), -1, 1);
    let mz = clamp(finiteOr(input.moveZ), -1, 1);
    const len = Math.hypot(mx, mz);
    if (len > 1) {
      mx /= len;
      mz /= len;
    }
    const yaw = finiteOr(input.yaw, player.yaw);
    const sin = Math.sin(yaw);
    const cos = Math.cos(yaw);
    player.pos.x = clamp(player.pos.x + (mz * sin + mx * cos) * PLAYER_SPEED * dt, -MAP_LIMIT, MAP_LIMIT);
    player.pos.z = clamp(player.pos.z + (mz * cos - mx * sin) * PLAYER_SPEED * dt, -MAP_LIMIT, MAP_LIMIT);
    player.yaw = yaw;
    player.pitch = clamp(finiteOr(input.pitch), -Math.PI / 2, Math.PI / 2);
    player.lastInputAt = this.time;
  }

  setInput(input = {}) {
    const next = {
      moveX: clamp(finiteOr(Number(input.moveX), this.currentInput.moveX), -1, 1),
      moveZ: clamp(finiteOr(Number(input.moveZ), this.currentInput.moveZ), -1, 1),
      yaw: finiteOr(Number(input.yaw), this.currentInput.yaw),
      pitch: clamp(finiteOr(Number(input.pitch), this.currentInput.pitch), -Math.PI / 2, Math.PI / 2),
      buttons: Math.max(0, Math.floor(finiteOr(Number(input.buttons), this.currentInput.buttons))),
    };
    this.currentInput = next;
    if (this.isHost && this.selfId) {
      const player = this.players.get(this.selfId);
      if (player) {
        player.lastInput = { ...next, seq: ++this._inputSeq, clientTime: this.time };
        player.yaw = next.yaw;
        player.pitch = next.pitch;
      }
    }
    return next;
  }

  _sendInput() {
    if (!this.transport || !this.transport.open) return false;
    const msg = createMessage('input', {
      ...this.currentInput,
      seq: ++this._inputSeq,
      clientTime: this.time,
    });
    return this._send(this.transport, msg);
  }

  fire(opts = {}) {
    const payload = {
      seq: ++this._inputSeq,
      yaw: finiteOr(Number(opts.yaw), this.currentInput.yaw),
      pitch: clamp(finiteOr(Number(opts.pitch), this.currentInput.pitch), -Math.PI / 2, Math.PI / 2),
      clientTime: this.time,
    };
    if (opts.targetKind) payload.targetKind = opts.targetKind;
    if (opts.targetId) payload.targetId = String(opts.targetId).slice(0, 32);

    if (this.isHost) {
      const player = this.selfId ? this.players.get(this.selfId) : null;
      if (player) this._handleFire(player, payload);
      return true;
    }
    if (!this.transport || !this.transport.open) return false;
    return this._send(this.transport, createMessage('fire', payload));
  }

  reload() {
    if (this.isHost) {
      this._emitAndBroadcastEvent({ kind: 'reload', playerId: this.selfId });
      return true;
    }
    if (!this.transport || !this.transport.open) return false;
    return this._send(this.transport, createMessage('reload', { seq: ++this._inputSeq }));
  }

  ready(value = true) {
    if (this.isHost) {
      const player = this.selfId ? this.players.get(this.selfId) : null;
      if (player) player.ready = !!value;
      this.emit('players', this.getPlayers());
      this._broadcastSnapshot();
      return true;
    }
    if (!this.transport || !this.transport.open) return false;
    return this._send(this.transport, createMessage('ready', { ready: !!value }));
  }

  chat(text, channel = 'all') {
    const clean = String(text ?? '').trim().slice(0, 200);
    if (!clean) throw new Error('聊天内容不能为空');
    const payload = {
      id: this.selfId || 'local',
      name: this.name,
      text: clean,
      channel: channel === 'team' ? 'team' : 'all',
      time: this.time,
    };
    if (this.isHost) {
      this._broadcast(createMessage('chat', {
        text: clean,
        channel: payload.channel,
        id: payload.id,
        name: payload.name,
        time: payload.time,
      }));
      this.emit('chat', payload);
      return true;
    }
    if (!this.transport || !this.transport.open) return false;
    return this._send(this.transport, createMessage('chat', { text: clean, channel: payload.channel }));
  }

  command(cmd, payload = {}) {
    switch (cmd) {
      case 'input': return this.setInput(payload || {});
      case 'fire': return this.fire(payload || {});
      case 'reload': return this.reload();
      case 'chat': return this.chat(typeof payload === 'string' ? payload : payload?.text);
      case 'ready': return this.ready(payload?.ready !== false);
      case 'start': return this.start();
      case 'leave': return this.leave();
      default: {
        const kind = String(cmd || '').trim().slice(0, 40);
        if (!kind) throw new Error('命令名不能为空');
        if (this.isHost) {
          this._emitAndBroadcastEvent({ kind, ...(payload && typeof payload === 'object' ? payload : { value: payload }) });
          return true;
        }
        if (!this.transport || !this.transport.open) return false;
        return this._send(this.transport, createMessage('event', {
          kind,
          time: this.time,
          data: payload && typeof payload === 'object' ? payload : { value: payload },
        }));
      }
    }
  }

  /* ----------------------------------------------------------
     主机消息处理
     ---------------------------------------------------------- */
  _bindPeer(peer) {
    this.peers.set(peer.id, { transport: peer, playerId: null });
    peer.on?.('close', () => this._onPeerGone(peer));
  }

  _onPeerGone(peer) {
    const entry = this.peers.get(peer.id);
    if (!entry) return;
    this.peers.delete(peer.id);
    if (!entry.playerId) return;
    this.players.delete(entry.playerId);
    this._emitAndBroadcastEvent({ kind: 'player_left', id: entry.playerId });
    this.emit('players', this.getPlayers());
    this._broadcastSnapshot();
  }

  _onHostMessage(msg, meta) {
    const check = validate(msg);
    if (!check.ok) {
      this.emit('error', new Error(`收到非法消息: ${check.error}`));
      return;
    }
    const peerId = meta && meta.from;
    const entry = peerId ? this.peers.get(peerId) : null;
    const player = entry && entry.playerId ? this.players.get(entry.playerId) : null;

    switch (msg.type) {
      case 'hello':
        if (entry) entry.name = msg.name;
        break;
      case 'join':
        this._hostAcceptJoin(msg, peerId, entry);
        break;
      case 'leave':
        if (player) this._removePlayer(player.id, 'leave');
        break;
      case 'ready':
        if (player) {
          player.ready = !!msg.ready;
          this.emit('players', this.getPlayers());
          this._broadcastSnapshot();
        }
        break;
      case 'input':
        if (player && msg.seq > player.lastSeq) {
          player.lastSeq = msg.seq;
          player.lastInput = {
            moveX: msg.moveX,
            moveZ: msg.moveZ,
            yaw: msg.yaw,
            pitch: msg.pitch,
            buttons: msg.buttons || 0,
            seq: msg.seq,
            clientTime: msg.clientTime ?? this.time,
          };
          player.yaw = msg.yaw;
          player.pitch = msg.pitch;
          player.lastInputAt = this.time;
        }
        break;
      case 'fire':
        if (player) this._handleFire(player, msg);
        break;
      case 'reload':
        if (player) this._emitAndBroadcastEvent({ kind: 'reload', playerId: player.id });
        break;
      case 'chat': {
        const payload = {
          id: player ? player.id : (peerId || 'unknown'),
          name: player ? player.name : '玩家',
          text: msg.text,
          channel: msg.channel || 'all',
          time: this.time,
        };
        this._broadcast(createMessage('chat', {
          text: msg.text,
          channel: payload.channel,
          id: payload.id,
          name: payload.name,
          time: payload.time,
        }));
        this.emit('chat', payload);
        break;
      }
      case 'ping':
        if (peerId) {
          this._sendToPeer(peerId, createMessage('pong', { t: msg.t, nonce: msg.nonce }));
        }
        break;
      case 'event':
        if (player) {
          if (msg.kind === 'client_damage' && msg.targetId) {
            const target = this.players.get(String(msg.targetId));
            if (target) this._damagePlayer(target, Math.max(1, Number(msg.amount) || 1), player);
            break;
          }
          this._emitAndBroadcastEvent({
            kind: msg.kind,
            ...(msg.data && typeof msg.data === 'object' ? msg.data : {}),
            playerId: player.id,
          });
        }
        break;
      default:
        // 其余消息由客户端发往主机的路径忽略
        break;
    }
  }

  _hostAcceptJoin(msg, peerId, entry) {
    if (!peerId || !entry) return;
    if (entry.playerId) return;
    if (msg.room !== this.roomCode) {
      this._sendToPeer(peerId, createMessage('kick', {
        targetId: peerId,
        reason: '房间码不匹配',
      }));
      return;
    }
    if (this.players.size >= this.maxPlayers) {
      this._sendToPeer(peerId, createMessage('kick', {
        targetId: peerId,
        reason: '房间已满',
      }));
      return;
    }

    const player = this._createPlayer({ name: msg.name, ready: false });
    entry.playerId = player.id;
    if (this.mode && this.started && typeof this.mode.setup === 'function') {
      // 中途加入的玩家也拿到合法出生点与满血
      player.pos = spawnPosition(player.joinOrder, this.rng);
    }
    const welcome = createMessage('welcome', {
      selfId: player.id,
      hostId: this.hostId,
      room: this.roomCode,
      mode: this.modeId,
      players: this.getPlayers(),
      started: this.started,
      state: this._stateForSnapshot(),
      tickRate: this.snapshotRate,
    });
    this._sendToPeer(peerId, welcome);
    this._emitAndBroadcastEvent({ kind: 'player_joined', id: player.id, name: player.name });
    this.emit('players', this.getPlayers());
    this._broadcastSnapshot();
  }

  _removePlayer(playerId, reason) {
    const player = this.players.get(playerId);
    if (!player) return;
    this.players.delete(playerId);
    for (const [peerId, entry] of this.peers.entries()) {
      if (entry.playerId === playerId) entry.playerId = null;
      void peerId;
    }
    this._emitAndBroadcastEvent({ kind: 'player_left', id: playerId, reason });
    this.emit('players', this.getPlayers());
    this._broadcastSnapshot();
  }

  /* ----------------------------------------------------------
     射击、伤害、模式事件
     ---------------------------------------------------------- */
  _handleFire(player, msg) {
    if (!this.started || this.ended || !player || !player.alive) return;
    const now = this.time;
    if (now - (player.lastFireAt ?? -1) < 0.12) return;
    player.lastFireAt = now;

    const yaw = finiteOr(Number(msg.yaw), player.yaw);
    const pitch = clamp(finiteOr(Number(msg.pitch), player.pitch), -Math.PI / 2, Math.PI / 2);
    player.yaw = yaw;
    player.pitch = pitch;

    const enemies = Array.isArray(this.state.enemies) ? this.state.enemies : [];
    const preferEnemy = msg.targetKind === 'enemy'
      || (this.mode && this.mode.type === 'pve' && enemies.some((e) => e.alive));
    const rewind = this._rewindPositions(this.lagCompensationMs);

    if (preferEnemy) {
      const target = this._pickShotTarget(player, enemies, yaw, pitch, msg.targetId, null);
      if (!target) return;
      this.mode.onEvent(this._ctx, {
        kind: 'hit',
        targetKind: 'enemy',
        targetId: target.id,
        damage: PLAYER_DAMAGE,
        attackerId: player.id,
      });
      return;
    }

    const pool = [...this.players.values()].filter((p) => p.id !== player.id);
    const target = this._pickShotTarget(player, pool, yaw, pitch, msg.targetId, rewind);
    if (!target) return;
    this._damagePlayer(target, PLAYER_DAMAGE, player);
  }

  _pickShotTarget(shooter, pool, yaw, pitch, explicitId, rewind) {
    const dx = Math.cos(pitch) * Math.sin(yaw);
    const dy = Math.sin(pitch);
    const dz = Math.cos(pitch) * Math.cos(yaw);
    let best = null;
    let bestScore = Infinity;

    for (const candidate of pool) {
      if (!candidate || !candidate.alive || candidate.id === shooter.id) continue;
      const pos = (rewind && rewind.get(candidate.id)) || candidate.pos;
      const vx = pos.x - shooter.pos.x;
      const vy = (pos.y ?? 1) - shooter.pos.y;
      const vz = pos.z - shooter.pos.z;
      const dist = Math.hypot(vx, vy, vz);
      if (dist > 40 || dist < 0.01) continue;

      if (explicitId) {
        if (candidate.id !== explicitId) continue;
        return candidate;
      }
      const dot = (vx * dx + vy * dy + vz * dz) / dist;
      if (dot < 0.55) continue;
      const score = dist * (2 - dot);
      if (score < bestScore) {
        bestScore = score;
        best = candidate;
      }
    }
    return best;
  }

  _damagePlayer(target, amount, attacker) {
    if (!target || !target.alive) return false;
    if (!this.mode.canDamage(this._ctx, attacker, target)) return false;
    target.hp = Math.max(0, target.hp - amount);
    if (target.hp > 0) {
      this._emitAndBroadcastEvent({
        kind: 'hit',
        attackerId: attacker.id,
        victimId: target.id,
        hp: target.hp,
      });
      return true;
    }
    target.alive = false;
    this.mode.onEvent(this._ctx, {
      kind: 'kill',
      killerId: attacker.id,
      victimId: target.id,
    });
    this._emitAndBroadcastEvent({
      kind: 'kill',
      killerId: attacker.id,
      victimId: target.id,
      hp: 0,
    });
    return true;
  }

  _onModeEmit(kind, data = {}) {
    if (kind === 'bot_fire') {
      const bot = data && data.botId ? this.players.get(data.botId) : null;
      if (bot) this._handleBotFire(bot, data.targetKind, data.targetId);
      return;
    }
    if (typeof kind !== 'string' || !kind) return;
    const payload = data && typeof data === 'object' ? { ...data } : { value: data };
    const ev = { kind: kind.slice(0, 40), time: this.time, ...payload };
    this.emit('event', ev);
    if (this.isHost) {
      this._broadcast(createMessage('event', {
        kind: ev.kind,
        time: ev.time,
        data: payload,
      }));
    }
  }

  _handleBotFire(bot, targetKind, targetId) {
    if (!this.started || this.ended || !bot.alive) return;
    if (targetKind === 'enemy') {
      const enemy = (this.state.enemies || []).find((e) => e.id === targetId && e.alive);
      if (!enemy) return;
      this.mode.onEvent(this._ctx, {
        kind: 'hit',
        targetKind: 'enemy',
        targetId,
        damage: BOT_ENEMY_DAMAGE,
        attackerId: bot.id,
      });
      return;
    }
    const target = this.players.get(targetId);
    if (!target || !target.alive) return;
    this._damagePlayer(target, BOT_PLAYER_DAMAGE, bot);
  }

  _emitAndBroadcastEvent(info = {}) {
    const ev = { time: this.time, ...info };
    this.emit('event', ev);
    if (this.isHost) {
      const { kind, time, ...data } = ev;
      this._broadcast(createMessage('event', { kind, time, data }));
    }
  }

  _endMatch(result) {
    if (this.ended) return;
    this.ended = true;
    this.started = false;
    this.result = result;
    this.state.matchOver = true;
    const ev = { kind: 'ended', time: this.time, ...result };
    this.emit('event', ev);
    this._broadcast(createMessage('event', {
      kind: 'ended',
      time: this.time,
      data: { ...result },
    }));
    this.emit('ended', { ...result });
    this._broadcastSnapshot();
  }

  /* ----------------------------------------------------------
     客户端消息处理与断线
     ---------------------------------------------------------- */
  _onClientMessage(msg) {
    const check = validate(msg);
    if (!check.ok) {
      this.emit('error', new Error(`收到非法消息: ${check.error}`));
      return;
    }

    try {
      switch (msg.type) {
        case 'welcome':
          this._applyWelcome(msg);
          break;
        case 'snapshot':
          this._applySnapshot(msg);
          break;
        case 'event':
          this._handleRemoteEvent(msg);
          break;
        case 'chat':
          this.emit('chat', {
            id: msg.id || '',
            name: msg.name || '玩家',
            text: msg.text,
            channel: msg.channel || 'all',
            time: msg.time ?? this.time,
          });
          break;
        case 'kick': {
          const err = new Error(`被移出房间: ${msg.reason || '未说明'}`);
          this._leaving = true;
          this._rejectWelcome(err);
          this._closeTransport();
          this._cleanupSession();
          this._leaving = false;
          this.emit('error', err);
          break;
        }
        case 'ping':
          if (this.transport && this.transport.open) {
            this._send(this.transport, createMessage('pong', { t: msg.t, nonce: msg.nonce }));
          }
          break;
        case 'pong':
          break;
        default:
          break;
      }
    } catch (err) {
      const error = err instanceof Error ? err : new Error(String(err));
      this.emit('error', error);
      this._rejectWelcome(error);
    }
  }

  _handleRemoteEvent(msg) {
    const data = msg.data && typeof msg.data === 'object' ? msg.data : {};
    const ev = { kind: msg.kind, time: msg.time ?? this.time, ...data };
    if (msg.kind === 'match_started') this.started = true;
    if (msg.kind === 'ended') {
      this.started = false;
      this.ended = true;
      this.result = data;
      this.emit('ended', ev);
    }
    this.emit('event', ev);
  }

  _applySnapshot(msg) {
    if (this.modeId && msg.mode && msg.mode !== this.modeId) return;
    this.tick = msg.tick;
    this.time = msg.time;
    this.started = !!msg.started;
    this.state = msg.state || {};
    this._ctx.state = this.state;

    const players = new Map();
    for (const p of msg.players || []) {
      players.set(p.id, this._deserializePlayer(p));
    }
    this.players = players;
    this._ctx.players = this.players;
    this._lastSnapshot = msg;

    const recv = Date.now();
    this._interp.push({
      recv,
      serverTime: msg.time,
      players: (msg.players || []).map((p) => ({ ...p })),
    });
    while (this._interp.length > 2 && recv - this._interp[0].recv > 2000) this._interp.shift();

    this.emit('snapshot', msg);
    this.emit('players', this.getPlayers());
  }

  _onClientClose(info = {}) {
    if (this._leaving || this.role === 'idle') return;
    this.emit('close', info);
    if (this._joining) return;
    if (this.role === 'host') return; // 主机本地权威，传输断开不自动迁移

    const oldHostId = this.hostId;
    const candidates = [...this.players.values()]
      .filter((p) => !p.bot && p.id !== oldHostId)
      .sort((a, b) => a.joinOrder - b.joinOrder);
    const next = candidates[0] || null;

    if (!next) {
      this.started = false;
      this.role = 'spectator';
      this.transport = null;
      this.emit('ended', { reason: 'host-lost', hostId: oldHostId });
      return;
    }

    this.hostId = next.id;
    this.transport = null;
    if (oldHostId) this.players.delete(oldHostId);
    if (next.id === this.selfId) {
      this._becomeHost(oldHostId);
    } else {
      this.role = 'spectator';
      this.started = false;
    }
    const payload = {
      hostId: next.id,
      self: next.id === this.selfId,
      oldHostId,
    };
    this.emit('host-migrated', payload);
    this.emit('event', { kind: 'host_migrated', time: this.time, ...payload });
  }

  _becomeHost(oldHostId) {
    const wasStarted = this.started && !this.ended;
    this.isHost = true;
    this.role = 'host';
    this.players.delete(oldHostId);
    this.hostId = this.selfId;
    this.started = wasStarted;
    this._ctx.players = this.players;
    this._ctx.state = this.state;
    // 说明：Loopback 迁移后不再重建对底层连接，剩余机器人继续由本机推进。
    this.emit('players', this.getPlayers());
  }

  _nextHostCandidate() {
    return [...this.players.values()]
      .filter((p) => !p.bot && p.id !== this.selfId)
      .sort((a, b) => a.joinOrder - b.joinOrder)[0] || null;
  }

  /* ----------------------------------------------------------
     快照、历史、插值
     ---------------------------------------------------------- */
  _buildSnapshot() {
    return {
      v: PROTOCOL_VERSION,
      type: 'snapshot',
      tick: this.tick,
      time: Math.round(this.time * 1000) / 1000,
      mode: this.modeId,
      started: this.started,
      players: this.getPlayers(),
      state: this._stateForSnapshot(),
    };
  }

  _broadcastSnapshot() {
    const snapshot = this._buildSnapshot();
    this._lastSnapshot = snapshot;
    if (this.role === 'host') this._broadcast(snapshot);
    this.emit('snapshot', snapshot);
    return snapshot;
  }

  _stateForSnapshot() {
    return cloneJson(this.state, {}) || {};
  }

  _serializePlayer(player) {
    return {
      id: player.id,
      name: player.name,
      team: player.team,
      hp: Math.round(player.hp * 100) / 100,
      maxHp: player.maxHp,
      score: player.score || 0,
      kills: player.kills || 0,
      deaths: player.deaths || 0,
      alive: !!player.alive,
      ready: !!player.ready,
      bot: !!player.bot,
      latency: player.latency || 0,
      joinOrder: player.joinOrder,
      respawnIn: Math.round((player.respawnIn || 0) * 100) / 100,
      x: Math.round(player.pos.x * 100) / 100,
      y: Math.round(player.pos.y * 100) / 100,
      z: Math.round(player.pos.z * 100) / 100,
      yaw: player.yaw,
      pitch: player.pitch,
    };
  }

  _deserializePlayer(raw) {
    return {
      id: raw.id,
      name: raw.name || '',
      team: raw.team || 'ffa',
      hp: raw.hp,
      maxHp: raw.maxHp || 100,
      score: raw.score || 0,
      kills: raw.kills || 0,
      deaths: raw.deaths || 0,
      alive: !!raw.alive,
      ready: !!raw.ready,
      bot: !!raw.bot,
      latency: raw.latency || 0,
      joinOrder: raw.joinOrder || 0,
      respawnIn: raw.respawnIn || 0,
      pos: { x: raw.x, y: raw.y, z: raw.z },
      yaw: raw.yaw,
      pitch: raw.pitch,
      lastSeq: -1,
      lastInput: null,
      lastFireAt: -1,
      aiTimer: 0,
      fireCooldown: 0,
    };
  }

  _recordHistory() {
    const players = [];
    for (const p of this.players.values()) {
      players.push({ id: p.id, x: p.pos.x, y: p.pos.y, z: p.pos.z });
    }
    this._history.push({ time: this.time, players });
    while (this._history.length > 2 && this.time - this._history[0].time > 2) this._history.shift();
  }

  _rewindPositions(ms = this.lagCompensationMs) {
    const map = new Map();
    if (this._history.length === 0) return map;
    const target = this.time - ms / 1000;
    let best = this._history[0];
    let bestDelta = Infinity;
    for (const entry of this._history) {
      const delta = Math.abs(entry.time - target);
      if (delta < bestDelta) {
        bestDelta = delta;
        best = entry;
      }
    }
    for (const p of best.players) map.set(p.id, { x: p.x, y: p.y, z: p.z });
    return map;
  }

  /* ----------------------------------------------------------
     发送与校验
     ---------------------------------------------------------- */
  _send(transport, msg) {
    if (!transport || !transport.open) return false;
    const check = validate(msg);
    if (!check.ok) throw new Error(`发送非法消息: ${check.error}`);
    return transport.send(msg);
  }

  _broadcast(msg) {
    if (!this.transport || !this.transport.send) return false;
    const check = validate(msg);
    if (!check.ok) throw new Error(`广播非法消息: ${check.error}`);
    try {
      return this.transport.send(msg);
    } catch (err) {
      this.emit('error', err);
      return false;
    }
  }

  _sendToPeer(peerId, msg) {
    if (!this.transport || !this.transport.send) return false;
    const check = validate(msg);
    if (!check.ok) throw new Error(`发送非法消息: ${check.error}`);
    try {
      return this.transport.send(msg, peerId);
    } catch (err) {
      this.emit('error', err);
      return false;
    }
  }
}

export { DEFAULT_WS_URL, makeRoomCode };
