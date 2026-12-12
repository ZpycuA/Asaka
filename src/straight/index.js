/* ============================================================
   Straight 联机 · 入口
   ------------------------------------------------------------
   把协议、传输、模式、网络对局、大厅 UI 与脚本 API 串起来。
   app 只要求可选 engine；没有 engine 也能独立运行联机大厅。
   无构建、原生 ES module；DOM 只在 mount 内使用。
   ============================================================ */

import { EventEmitter, LoopbackHub } from './transport.js';
import { createDefaultModeRegistry } from './modes.js';
import { NetGame } from './netgame.js';
import { StraightLobbyUI } from './lobby.js';
import { createScriptAPI, installStraightGlobal, API_VERSION } from './api.js';

export class StraightOnline {
  constructor(app = null, opts = {}) {
    this.app = app;
    this.opts = opts;
    this.registry = opts.registry || createDefaultModeRegistry();
    this.events = new EventEmitter();
    this.net = new NetGame({
      registry: this.registry,
      name: opts.name || '玩家',
      rng: opts.rng,
      snapshotRate: opts.snapshotRate,
      inputRate: opts.inputRate,
      interpolationDelayMs: opts.interpolationDelayMs,
      lagCompensationMs: opts.lagCompensationMs,
    });
    this.hub = opts.hub || null;
    this.lobby = null;
    this.api = createScriptAPI({
      net: this.net,
      registry: this.registry,
      version: opts.version || API_VERSION,
    });

    this._status = 'idle';
    this._root = null;
    this._raf = null;
    this._lastFrame = 0;
    this._uninstallGlobal = null;
    this._forwarded = new Set();
    this._bindNet();
  }

  /* ----------------------------------------------------------
     生命周期
     ---------------------------------------------------------- */
  get status() {
    return this._status;
  }

  get mounted() {
    return !!this.lobby && this.lobby.mounted;
  }

  _bindNet() {
    const forward = (event) => {
      this.net.on(event, (...args) => this.events.emit(event, ...args));
      this._forwarded.add(event);
    };
    for (const event of [
      'players', 'snapshot', 'event', 'chat', 'ended',
      'host-migrated', 'welcome', 'error', 'start', 'left', 'close',
    ]) {
      forward(event);
    }

    this.net.on('welcome', (msg) => {
      this._setStatus(msg && msg.host ? 'hosting' : 'joined');
    });
    this.net.on('start', () => this._setStatus('playing'));
    this.net.on('event', (ev) => {
      if (ev && ev.kind === 'match_started' && this._status === 'joined') this._setStatus('playing');
    });
    this.net.on('ended', () => this._setStatus('ended'));
    this.net.on('host-migrated', (info) => {
      this._setStatus(info && info.self ? 'hosting' : 'migrated');
    });
    this.net.on('error', () => {
      if (this._status === 'connecting') this._setStatus('error');
    });
    this.net.on('left', () => this._setStatus('idle'));
  }

  on(event, cb) {
    this.events.on(event, cb);
    return this;
  }

  off(event, cb) {
    this.events.off(event, cb);
    return this;
  }

  _setStatus(status) {
    if (this._status === status) return;
    this._status = status;
    this.events.emit('status', status);
  }

  async createRoom(opts = {}) {
    if (this.net.role !== 'idle') this.leave();
    const serverUrl = String(opts.serverUrl || '').trim();
    if (/^wss?:/i.test(serverUrl)) {
      throw new Error('浏览器不能直接创建 WebSocket 房间：请使用本地回环，或部署服务器后加入');
    }

    this.hub = opts.hub || this.hub || new LoopbackHub({
      latencyMs: opts.latencyMs || 0,
      lossRate: opts.lossRate || 0,
      rng: opts.rng || this.opts.rng,
    });
    this._setStatus('connecting');
    try {
      await this.net.host({
        ...opts,
        name: opts.name || this.opts.name,
        hub: this.hub,
      });
      this._setStatus('hosting');
      return this.net;
    } catch (err) {
      this._setStatus('error');
      this.events.emit('error', err);
      throw err;
    }
  }

  async joinRoom(code, opts = {}) {
    if (!code) throw new Error('缺少房间码');
    if (this.net.role !== 'idle') this.leave();
    const serverUrl = String(opts.serverUrl || '').trim();
    this._setStatus('connecting');
    try {
      if (/^wss?:/i.test(serverUrl)) {
        await this.net.join({
          ...opts,
          room: code,
          url: serverUrl,
          name: opts.name || this.opts.name,
        });
      } else {
        if (!this.hub) {
          throw new Error('没有可用的本地房间：请先创建本地房间，或填写真实 WebSocket 服务器地址');
        }
        await this.net.join({
          ...opts,
          room: code,
          hub: this.hub,
          url: `loop://${String(code).toUpperCase()}`,
          name: opts.name || this.opts.name,
        });
      }
      this._setStatus('joined');
      return this.net;
    } catch (err) {
      this._setStatus('error');
      this.events.emit('error', err);
      throw err;
    }
  }

  leave() {
    const result = this.net.leave();
    this._setStatus('idle');
    return result;
  }

  start() {
    if (!this.net.isHost) throw new Error('只有主机可以开始对局');
    const result = this.net.start();
    this._setStatus('playing');
    return result;
  }

  update(dt) {
    this.net.update(dt);
  }

  chat(text) {
    return this.net.chat(text);
  }

  send(cmd, payload) {
    return this.net.command(cmd, payload);
  }

  getSnapshot() {
    return this.net.getSnapshot();
  }

  getSelf() {
    return this.net.getSelf();
  }

  /* ----------------------------------------------------------
     挂载
     ---------------------------------------------------------- */
  mount(container) {
    if (this.mounted) this.unmount();
    const doc = container?.ownerDocument
      || (typeof document !== 'undefined' ? document : null);
    if (!doc) throw new Error('StraightOnline.mount 需要浏览器 document');

    let host = container;
    if (typeof host === 'string') host = doc.getElementById(host);
    if (!host) {
      host = doc.createElement('div');
      host.style.width = '100%';
      host.style.height = '100%';
      (doc.body || doc.documentElement).appendChild(host);
      this._createdHost = true;
    }
    this._mountHost = host;
    const root = doc.createElement('div');
    root.className = 'straight-online-root';
    root.style.width = '100%';
    root.style.height = '100%';
    host.appendChild(root);
    this._root = root;

    this.lobby = new StraightLobbyUI(this, root);
    this.lobby.mount();

    const win = doc.defaultView || (typeof window !== 'undefined' ? window : null);
    if (win) this._uninstallGlobal = installStraightGlobal(this.api, win);

    this._startLoop(win);
    return this;
  }

  unmount() {
    this._stopLoop();
    if (this.lobby) {
      this.lobby.unmount();
      this.lobby = null;
    }
    if (this._uninstallGlobal) {
      this._uninstallGlobal();
      this._uninstallGlobal = null;
    }
    if (this._root && this._root.parentNode) this._root.parentNode.removeChild(this._root);
    this._root = null;
    if (this._createdHost && this._mountHost && this._mountHost.parentNode) {
      this._mountHost.parentNode.removeChild(this._mountHost);
    }
    this._mountHost = null;
    this._createdHost = false;
    return this;
  }

  _startLoop(win) {
    if (this.opts.autoTick === false) return;
    const raf = win && typeof win.requestAnimationFrame === 'function'
      ? win.requestAnimationFrame.bind(win)
      : null;
    if (!raf) return;
    this._lastFrame = (win.performance && win.performance.now) ? win.performance.now() : Date.now();
    const tick = (now) => {
      if (!this._root) return;
      const dt = Math.min(0.1, Math.max(0, (now - this._lastFrame) / 1000));
      this._lastFrame = now;
      this.update(dt);
      this._raf = raf(tick);
    };
    this._raf = raf(tick);
  }

  _stopLoop() {
    if (this._raf === null) return;
    const win = this._root?.ownerDocument?.defaultView
      || (typeof window !== 'undefined' ? window : null);
    if (win && typeof win.cancelAnimationFrame === 'function') win.cancelAnimationFrame(this._raf);
    this._raf = null;
  }

  dispose() {
    this.unmount();
    this.leave();
    this.events.removeAllListeners();
  }
}

export { StraightLobbyUI } from './lobby.js';
export { NetGame } from './netgame.js';
export { StraightModeRegistry, createDefaultModeRegistry } from './modes.js';
export { EventEmitter, LoopbackHub, LoopbackTransport, WebSocketTransport } from './transport.js';
export { PROTOCOL_VERSION, encode, decode, validate } from './protocol.js';
export { createScriptAPI, runScript, installStraightGlobal } from './api.js';
