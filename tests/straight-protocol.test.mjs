import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PROTOCOL_VERSION,
  MESSAGE_TYPES,
  encode,
  decode,
  validate,
  createMessage,
  isKnownType,
  ProtocolError,
} from '../src/straight/protocol.js';

const player = {
  id: 'p1',
  name: '玩家',
  team: 'ffa',
  hp: 100,
  scores: undefined,
  score: 0,
  alive: true,
  ready: true,
  bot: false,
  latency: 20,
  x: 1,
  y: 1,
  z: 2,
  yaw: 0.5,
  pitch: -0.1,
};

const validSamples = {
  hello: { name: '玩家', client: 'straight-web' },
  welcome: {
    selfId: 'p1', hostId: 'h1', room: 'ROOM01', mode: 'pvp_dm',
    players: [player], tickRate: 20, started: true, state: {},
  },
  join: { room: 'ROOM01', name: '玩家' },
  leave: { reason: 'bye' },
  ready: { ready: true },
  input: { seq: 1, moveX: 0.5, moveZ: -0.5, yaw: 1.2, pitch: 0.3, buttons: 1 },
  fire: { seq: 2, yaw: 0.1, pitch: 0, clientTime: 12.5 },
  reload: { seq: 3 },
  chat: { text: 'hello' },
  snapshot: { tick: 1, time: 2.5, players: [player], mode: 'pvp_dm', started: true, state: { wave: 1 } },
  event: { kind: 'kill', data: { killerId: 'p1' }, time: 3 },
  kick: { targetId: 'p1', reason: '房间已满' },
  ping: { t: 123 },
  pong: { t: 123 },
};

test('协议版本与类型常量完整', () => {
  assert.equal(PROTOCOL_VERSION, 1);
  assert.deepEqual(MESSAGE_TYPES, [
    'hello', 'welcome', 'join', 'leave', 'ready', 'input', 'fire',
    'reload', 'chat', 'snapshot', 'event', 'kick', 'ping', 'pong',
  ]);
  for (const type of MESSAGE_TYPES) assert.equal(isKnownType(type), true);
  assert.equal(isKnownType('nope'), false);
});

test('所有内置消息类型都能通过校验并完成编解码', () => {
  for (const [type, fields] of Object.entries(validSamples)) {
    const msg = createMessage(type, fields);
    assert.equal(validate(msg).ok, true, `${type} 应通过校验`);
    const decoded = decode(encode(msg));
    assert.equal(decoded.type, type);
    assert.equal(decoded.v, PROTOCOL_VERSION);
    assert.deepEqual(decoded, JSON.parse(encode(msg)));
  }
});

test('encode 自动补协议版本，validate 允许省略 v', () => {
  const msg = { type: 'chat', text: 'hi' };
  assert.equal(validate(msg).ok, true);
  const text = encode(msg);
  const parsed = JSON.parse(text);
  assert.equal(parsed.v, PROTOCOL_VERSION);
  assert.equal(parsed.type, 'chat');
  assert.equal(decode(text).text, 'hi');
});

test('decode 拒绝非 JSON、未知类型、缺版本与错误版本', () => {
  assert.throws(() => decode('{oops'), (err) => err instanceof ProtocolError && err.code === 'bad_json');
  assert.throws(
    () => decode(JSON.stringify({ v: 1, type: 'not_a_type' })),
    (err) => err instanceof ProtocolError && err.code === 'unknown_type',
  );
  assert.throws(
    () => decode(JSON.stringify({ type: 'ping', t: 1 })),
    (err) => err instanceof ProtocolError && err.code === 'bad_version',
  );
  assert.throws(
    () => decode(JSON.stringify({ v: 2, type: 'ping', t: 1 })),
    (err) => err instanceof ProtocolError && err.code === 'bad_version',
  );
  assert.throws(
    () => decode(JSON.stringify({ v: 1, type: 'chat', text: '' })),
    (err) => err instanceof ProtocolError && err.code === 'invalid_message',
  );
});

test('encode 对非法字段抛 ProtocolError', () => {
  assert.throws(
    () => encode(createMessage('input', { seq: 1, moveX: 2, moveZ: 0, yaw: 0, pitch: 0 })),
    ProtocolError,
  );
  assert.throws(
    () => encode(createMessage('input', { seq: -1, moveX: 0, moveZ: 0, yaw: 0, pitch: 0 })),
    ProtocolError,
  );
  assert.throws(
    () => encode(createMessage('chat', { text: 'x'.repeat(201) })),
    ProtocolError,
  );
  assert.throws(
    () => encode(createMessage('event', { kind: '' })),
    ProtocolError,
  );
});

test('数值范围与有限数校验', () => {
  const base = { seq: 1, moveX: 0, moveZ: 0, yaw: 0, pitch: 0 };
  assert.equal(validate(createMessage('input', base)).ok, true);
  assert.match(validate(createMessage('input', { ...base, moveX: -2 })).error, /moveX/);
  assert.match(validate(createMessage('input', { ...base, moveZ: 1.5 })).error, /moveZ/);
  assert.match(validate(createMessage('input', { ...base, yaw: Infinity })).error, /yaw/);
  assert.match(validate(createMessage('input', { ...base, pitch: 2 })).error, /pitch/);
  assert.match(validate(createMessage('input', { ...base, seq: 1.5 })).error, /seq/);
  assert.match(validate(createMessage('snapshot', { tick: 1, time: 0, players: [{ ...player, hp: NaN }] })).error, /hp/);
  assert.match(validate(createMessage('snapshot', { tick: 1, time: 0, players: [{ ...player, x: 'bad' }] })).error, /x/);
});

test('welcome 与 snapshot 的玩家数组结构校验', () => {
  const bad = createMessage('welcome', {
    selfId: 'p1', hostId: 'h1', room: 'R', mode: 'pvp_dm', players: [{ id: 'p1' }],
  });
  const result = validate(bad);
  assert.equal(result.ok, false);
  assert.match(result.error, /players\[0\]/);
});

test('超大消息被拒绝', () => {
  assert.throws(
    () => decode('x'.repeat(70000)),
    (err) => err instanceof ProtocolError && err.code === 'too_large',
  );
});

test('validate 明确返回 {ok,error}', () => {
  assert.deepEqual(validate(null), { ok: false, error: '消息必须是对象' });
  const ok = validate(createMessage('ping', { t: 1 }));
  assert.equal(ok.ok, true);
  assert.equal(ok.error, null);
});
