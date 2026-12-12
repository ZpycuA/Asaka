import test from 'node:test';
import assert from 'node:assert/strict';
import { NetGame } from '../src/straight/netgame.js';
import { LoopbackHub, WebSocketTransport } from '../src/straight/transport.js';
import { createScriptAPI } from '../src/straight/api.js';
import { createDefaultModeRegistry } from '../src/straight/modes.js';

function mulberry32(seed) {
  let a = seed >>> 0;
  return function rng() {
    a += 0x6D2B79F5;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function until(check, timeoutMs = 2000, label = '条件') {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    let value;
    try { value = check(); } catch { value = false; }
    if (value) return value;
    await sleep(5);
  }
  throw new Error(`等待超时: ${label}`);
}

async function makeSession({ mode = 'pvp_dm', bots = 2, latencyMs = 0, room = 'ROOM01' } = {}) {
  const hub = new LoopbackHub({ latencyMs });
  const host = new NetGame({ name: 'Host', rng: mulberry32(1) });
  await host.host({ hub, room, mode, bots });
  host.start();

  const client = new NetGame({ name: 'Client', rng: mulberry32(2) });
  await client.join({ hub, room, url: `loop://${room}` });
  await sleep(Math.max(10, latencyMs * 3));
  return { hub, host, client };
}

function cleanup(...games) {
  for (const game of games) {
    try { game.leave(); } catch { /* ignore */ }
  }
}

test('Loopback 两客户端加入、玩家列表、快照与准备状态', async () => {
  const { host, client } = await makeSession({ bots: 2 });
  try {
    assert.equal(host.players.size, 4);
    assert.equal(client.players.size, 4);
    assert.ok(client.selfId);
    assert.equal(client.hostId, host.selfId);
    assert.equal(client.getPlayers().length, 4);

    const snapshots = [];
    client.on('snapshot', (snap) => snapshots.push(snap));
    host.update(0.06);
    await until(() => snapshots.length > 0, 2000, '客户端快照');
    assert.equal(snapshots[0].players.length, 4);
    assert.ok(client.getSnapshot());
    assert.equal(client.getSnapshot().players.length, 4);

    client.ready(true);
    await until(
      () => client.getPlayers().find((p) => p.id === client.selfId)?.ready === true,
      2000,
      '准备状态同步',
    );
    assert.equal(host.players.get(client.selfId).ready, true);
    const self = client.getPlayers().find((p) => p.id === client.selfId);
    assert.equal(self.ready, true);
  } finally {
    cleanup(client, host);
  }
});

test('客户端输入由主机推进并回传位置', async () => {
  const { host, client } = await makeSession({ bots: 0 });
  try {
    host.update(0.06);
    await sleep(20);
    const before = client.getPlayers().find((p) => p.id === client.selfId);
    for (let i = 0; i < 10; i++) {
      client.setInput({ moveX: 1, moveZ: 0, yaw: 0, pitch: 0 });
      client.update(0.06);
      await sleep(6);
      host.update(0.06);
      await sleep(6);
    }
    await until(
      () => client.getPlayers().find((p) => p.id === client.selfId)?.x > before.x + 0.5,
      2000,
      '客户端位置回传',
    );
    const after = client.getPlayers().find((p) => p.id === client.selfId);
    assert.ok(after.x > before.x + 0.5, `位置应从 ${before.x} 增加到更右侧，实际 ${after.x}`);
    assert.equal(after.id, client.selfId);
  } finally {
    cleanup(client, host);
  }
});

test('聊天在主机与客户端之间双向广播', async () => {
  const { host, client } = await makeSession({ bots: 0 });
  try {
    const hostChat = [];
    const clientChat = [];
    host.on('chat', (msg) => hostChat.push(msg));
    client.on('chat', (msg) => clientChat.push(msg));

    client.chat('来自客户端');
    await until(() => hostChat.some((m) => m.text === '来自客户端'), 2000, '主机收到客户端聊天');
    await until(() => clientChat.some((m) => m.text === '来自客户端' && m.name === 'Client'), 2000, '客户端收到广播');
    assert.ok(hostChat.some((m) => m.text === '来自客户端'));

    host.chat('来自主机');
    await until(() => clientChat.some((m) => m.text === '来自主机'), 2000, '客户端收到主机聊天');

    assert.throws(() => client.chat('   '), /不能为空/);
  } finally {
    cleanup(client, host);
  }
});

test('机器人填充受房间容量限制', async () => {
  const hub = new LoopbackHub();
  const host = new NetGame({ name: 'Host' });
  await host.host({ hub, room: 'BOTS', mode: 'pvp_dm', bots: 0 });
  try {
    assert.equal(host.players.size, 1);
    const added = host.fillBots(5);
    assert.equal(added, 5);
    assert.equal(host.players.size, 6);
    assert.equal([...host.players.values()].filter((p) => p.bot).length, 5);
    // 自由混战上限 12 人，已有 6 人时只能再补 6 个
    assert.equal(host.fillBots(100), 6);
    assert.equal(host.players.size, 12);
    assert.equal(host.fillBots(1), 0);
  } finally {
    cleanup(host);
  }
});

test('客户端离开会通知主机并从对局移除', async () => {
  const { host, client } = await makeSession({ bots: 1 });
  try {
    const before = host.players.size;
    const left = [];
    const leavingId = client.selfId;
    host.on('event', (ev) => {
      if (ev.kind === 'player_left') left.push(ev);
    });
    client.leave();
    await until(() => host.players.size === before - 1, 2000, '主机移除离开的客户端');
    assert.equal(host.players.size, before - 1);
    assert.ok(left.some((ev) => ev.id === leavingId));
    assert.equal(client.role, 'idle');
  } finally {
    cleanup(host);
  }
});

test('主机离开后按加入顺序选出新主机并继续本地推进', async () => {
  const hub = new LoopbackHub();
  const host = new NetGame({ name: 'Host' });
  await host.host({ hub, room: 'MIGRATE', mode: 'pvp_dm', bots: 1 });
  host.start();
  const client = new NetGame({ name: 'Survivor' });
  await client.join({ hub, room: 'MIGRATE', url: 'loop://MIGRATE' });
  await sleep(20);

  const migrated = new Promise((resolve) => client.once('host-migrated', resolve));
  host.leave();
  const info = await Promise.race([migrated, sleep(1000).then(() => null)]);
  assert.ok(info, '应收到 host-migrated');
  assert.equal(info.self, true);
  assert.equal(info.hostId, client.selfId);
  assert.equal(client.role, 'host');
  assert.equal(client.isHost, true);
  assert.equal(client.players.has(host.selfId), false);
  assert.ok(client.players.has(client.selfId));

  const before = client.players.get(client.selfId).pos.x;
  client.setInput({ moveX: 1, moveZ: 0, yaw: 0 });
  client.update(0.07);
  client.update(0.07);
  assert.equal(client.role, 'host');
  assert.notEqual(client.players.get(client.selfId).pos.x, before);
  cleanup(client);
});

test('PVE 波次通过主机快照同步给客户端', async () => {
  const { host, client } = await makeSession({ mode: 'pve_waves', bots: 1 });
  try {
    for (let i = 0; i < 8; i++) {
      host.update(0.5);
      await sleep(4);
    }
    await until(() => client.state && client.state.wave === 1, 3000, '波次快照');
    assert.equal(host.state.wave, 1);
    assert.equal(client.state.wave, 1);
    assert.ok(Array.isArray(client.state.enemies));
    assert.ok(client.state.enemies.length > 0);
  } finally {
    cleanup(client, host);
  }
});

test('Loopback 支持延迟与丢包模拟', async () => {
  const hub = new LoopbackHub({ latencyMs: 10, lossRate: 1 });
  const server = hub.listen('loop://loss');
  const messages = [];
  server.on('message', (msg) => messages.push(msg));
  const client = hub.createClient();
  await client.connect('loop://loss');
  client.send({ v: 1, type: 'ping', t: 1 });
  await sleep(40);
  assert.equal(messages.length, 0, 'lossRate=1 时应全部丢弃');
  client.close();
  server.close();
});

test('Loopback 收到消息带发送者元数据', async () => {
  const hub = new LoopbackHub();
  const server = hub.listen('loop://meta');
  const meta = [];
  server.on('message', (msg, info) => meta.push(info));
  const client = hub.createClient();
  await client.connect('loop://meta');
  client.send({ v: 1, type: 'hello', name: 'A' });
  await sleep(15);
  assert.equal(meta.length, 1);
  assert.equal(meta[0].from, client.id);
  assert.equal(meta[0].transport, client);
  client.close();
  server.close();
});

test('WebSocket 首次连接失败会明确 reject 并发出 error', async () => {
  class FailingWebSocket {
    constructor() {
      setTimeout(() => {
        if (this.onerror) this.onerror({ type: 'error' });
        if (this.onclose) this.onclose({ code: 1006, reason: 'fake failure' });
      }, 0);
    }
    send() {}
    close() {}
  }
  const transport = new WebSocketTransport({ WebSocket: FailingWebSocket, reconnect: false });
  const errors = [];
  transport.on('error', (err) => errors.push(err));
  await assert.rejects(
    transport.connect('ws://127.0.0.1:9'),
    (err) => /WebSocket/.test(err.message),
  );
  assert.ok(errors.length >= 1);
  transport.close();
});

test('WebSocket 未连接时的消息进入队列，open 后发送', async () => {
  class FakeWebSocket {
    constructor() {
      this.sent = [];
      FakeWebSocket.last = this;
      setTimeout(() => { if (this.onopen) this.onopen({}); }, 0);
    }
    send(text) { this.sent.push(text); }
    close() {}
  }
  const transport = new WebSocketTransport({ WebSocket: FakeWebSocket, reconnect: false, pingIntervalMs: 0 });
  const opening = transport.connect('ws://fake');
  assert.equal(transport.send({ v: 1, type: 'ping', t: 1 }), true);
  await opening;
  await sleep(5);
  assert.equal(transport.state, 'open');
  assert.equal(FakeWebSocket.last.sent.length, 1);
  assert.equal(JSON.parse(FakeWebSocket.last.sent[0]).type, 'ping');
  transport.close();
});

test('脚本 API：白名单方法可用，危险全局被遮蔽', () => {
  const registry = createDefaultModeRegistry();
  const net = new NetGame({ registry, name: 'Scripter' });
  const api = createScriptAPI({ net, registry });

  assert.equal(api.runScript('return 2 + 3'), 5);
  assert.equal(api.runScript('return api.version'), api.version);
  assert.equal(api.runScript('return typeof api.runScript'), 'function');
  assert.equal(api.runScript('return typeof window'), 'undefined');
  assert.equal(api.runScript('return typeof document'), 'undefined');
  assert.equal(api.runScript('return typeof globalThis'), 'undefined');
  assert.equal(api.runScript('return typeof fetch'), 'undefined');
  assert.equal(api.runScript('return typeof eval'), 'undefined');
  assert.equal(api.runScript('return typeof this.window'), 'undefined');
  assert.throws(() => api.runScript('return window.document'), TypeError);
  assert.throws(() => api.runScript('return document.body'), TypeError);
  assert.throws(() => api.runScript('return fetch("x")'), TypeError);

  assert.deepEqual(
    api.listModes().map((mode) => mode.id).sort(),
    ['pve_extract', 'pve_waves', 'pvp_dm', 'pvp_tdm'],
  );
  assert.equal(api.getSnapshot(), null);
  assert.equal(api.getSelf(), null);
  assert.equal(api.send('input', { moveX: 0.25, moveZ: 0, yaw: 0, pitch: 0 }).moveX, 0.25);

  let count = 0;
  const cb = () => { count += 1; };
  api.on('chat', cb);
  net.emit('chat', { text: 'x' });
  api.off('chat', cb);
  net.emit('chat', { text: 'y' });
  assert.equal(count, 1);
  assert.throws(() => api.registerMode({ id: 'pvp_dm' }), /模式 id|name|teams|maxPlayers/);
});
