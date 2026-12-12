/* ============================================================
   Straight 联机 · 协议层
   ------------------------------------------------------------
   纯数据模块：不依赖 Three.js / DOM，Node 与浏览器共用。
   消息统一为 { v, type, ...字段 }，v 为协议版本。
   encode 负责补版本并序列化；decode 负责解析和版本校验；
   validate 返回 { ok, error }，供网络层丢弃非法消息。
   ============================================================ */

export const PROTOCOL_VERSION = 1;

/** 单条消息的序列化上限，防止异常大包拖垮主线程 */
export const MAX_MESSAGE_BYTES = 64 * 1024;

export const MESSAGE_TYPES = Object.freeze([
  'hello', 'welcome', 'join', 'leave', 'ready', 'input', 'fire',
  'reload', 'chat', 'snapshot', 'event', 'kick', 'ping', 'pong',
]);

const TYPE_SET = new Set(MESSAGE_TYPES);

export class ProtocolError extends Error {
  constructor(message, code = 'protocol_error') {
    super(message);
    this.name = 'ProtocolError';
    this.code = code;
  }
}

/* ------------------------------------------------------------
   字段描述工具
   ------------------------------------------------------------ */
const str = (min = 0, max = 64) => ({ type: 'string', minLength: min, maxLength: max });
const num = (min = -Number.MAX_SAFE_INTEGER, max = Number.MAX_SAFE_INTEGER) => ({ type: 'number', min, max });
const int = (min = 0, max = Number.MAX_SAFE_INTEGER) => ({ type: 'integer', min, max });
const bool = () => ({ type: 'boolean' });
const arr = (minItems, maxItems, item) => ({ type: 'array', minItems, maxItems, item });
const obj = (fields = null) => ({ type: 'object', fields, allowExtra: true });
const opt = (spec) => ({ ...spec, required: false });
const oneOf = (values) => ({ type: 'string', values });

/** 快照中的单个玩家；扁平坐标方便 JSON 与插值 */
const PLAYER_STATE = {
  id: str(1, 32),
  name: opt(str(0, 24)),
  team: opt(str(0, 16)),
  hp: num(0, 100000),
  maxHp: opt(num(1, 100000)),
  score: opt(num(-1e9, 1e9)),
  kills: opt(int(0, 1e6)),
  deaths: opt(int(0, 1e6)),
  alive: bool(),
  ready: opt(bool()),
  bot: opt(bool()),
  latency: opt(num(0, 5000)),
  joinOrder: opt(int(0, 1e6)),
  respawnIn: opt(num(0, 3600)),
  x: num(-100000, 100000),
  y: num(-100000, 100000),
  z: num(-100000, 100000),
  yaw: num(-1e6, 1e6),
  pitch: num(-Math.PI / 2, Math.PI / 2),
};

const PLAYER_LIST = arr(0, 64, { type: 'object', fields: PLAYER_STATE, allowExtra: true });

const MESSAGE_SCHEMA = Object.freeze({
  // 握手：客户端自报身份
  hello: {
    name: str(1, 24),
    client: opt(str(1, 32)),
    mode: opt(str(1, 32)),
    token: opt(str(0, 128)),
  },
  // 主机接受加入后回送
  welcome: {
    selfId: str(1, 32),
    hostId: str(1, 32),
    room: str(1, 16),
    mode: str(1, 32),
    players: PLAYER_LIST,
    tickRate: opt(num(1, 120)),
    started: opt(bool()),
    state: opt(obj()),
  },
  join: {
    room: str(1, 16),
    name: str(1, 24),
    mode: opt(str(1, 32)),
  },
  leave: {
    reason: opt(str(0, 120)),
  },
  ready: {
    ready: bool(),
  },
  // 客户端输入命令；seq 单调递增用于丢弃乱序包
  input: {
    seq: int(0, 1e9),
    moveX: num(-1, 1),
    moveZ: num(-1, 1),
    yaw: num(-1e6, 1e6),
    pitch: num(-Math.PI / 2, Math.PI / 2),
    buttons: opt(int(0, 65535)),
    dt: opt(num(0, 1)),
    clientTime: opt(num(0, 1e15)),
  },
  fire: {
    seq: int(0, 1e9),
    yaw: opt(num(-1e6, 1e6)),
    pitch: opt(num(-Math.PI / 2, Math.PI / 2)),
    targetKind: opt(oneOf(['player', 'enemy'])),
    targetId: opt(str(1, 32)),
    clientTime: opt(num(0, 1e15)),
  },
  reload: {
    seq: opt(int(0, 1e9)),
  },
  chat: {
    text: str(1, 200),
    channel: opt(oneOf(['all', 'team'])),
  },
  // 主机 20Hz 权威快照
  snapshot: {
    tick: int(0, 1e12),
    time: num(0, 1e15),
    players: PLAYER_LIST,
    mode: opt(str(1, 32)),
    started: opt(bool()),
    state: opt(obj()),
  },
  event: {
    kind: str(1, 40),
    data: opt(obj()),
    id: opt(str(1, 32)),
    time: opt(num(0, 1e15)),
  },
  kick: {
    targetId: str(1, 32),
    reason: opt(str(0, 120)),
  },
  ping: {
    t: opt(num(0, 1e15)),
    nonce: opt(str(0, 32)),
  },
  pong: {
    t: opt(num(0, 1e15)),
    nonce: opt(str(0, 32)),
  },
});

/** 判断消息类型是否已知 */
export function isKnownType(type) {
  return TYPE_SET.has(type);
}

export function messageTypes() {
  return [...MESSAGE_TYPES];
}

/** 构造带协议版本的消息；不做校验，交给 encode/send */
export function createMessage(type, fields = {}) {
  return { v: PROTOCOL_VERSION, type, ...fields };
}

function fail(error) {
  return { ok: false, error };
}

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function byteLength(text) {
  if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(text).length;
  return text.length * 3;
}

function checkValue(value, spec, path) {
  if (value === undefined) {
    return spec.required === false ? null : `${path} 缺失`;
  }
  if (value === null) return `${path} 不能为 null`;

  switch (spec.type) {
    case 'string': {
      if (typeof value !== 'string') return `${path} 必须是字符串`;
      const len = [...value].length;
      if (spec.minLength !== undefined && len < spec.minLength) return `${path} 长度不能小于 ${spec.minLength}`;
      if (spec.maxLength !== undefined && len > spec.maxLength) return `${path} 长度不能大于 ${spec.maxLength}`;
      if (spec.values && !spec.values.includes(value)) return `${path} 必须是 ${spec.values.join('/')} 之一`;
      return null;
    }
    case 'number': {
      if (typeof value !== 'number' || !Number.isFinite(value)) return `${path} 必须是有限数`;
      if (spec.min !== undefined && value < spec.min) return `${path} 不能小于 ${spec.min}`;
      if (spec.max !== undefined && value > spec.max) return `${path} 不能大于 ${spec.max}`;
      return null;
    }
    case 'integer': {
      if (typeof value !== 'number' || !Number.isInteger(value)) return `${path} 必须是整数`;
      if (spec.min !== undefined && value < spec.min) return `${path} 不能小于 ${spec.min}`;
      if (spec.max !== undefined && value > spec.max) return `${path} 不能大于 ${spec.max}`;
      return null;
    }
    case 'boolean':
      return typeof value === 'boolean' ? null : `${path} 必须是布尔值`;
    case 'array': {
      if (!Array.isArray(value)) return `${path} 必须是数组`;
      if (spec.minItems !== undefined && value.length < spec.minItems) return `${path} 元素不能少于 ${spec.minItems}`;
      if (spec.maxItems !== undefined && value.length > spec.maxItems) return `${path} 元素不能多于 ${spec.maxItems}`;
      for (let i = 0; i < value.length; i++) {
        const err = checkValue(value[i], { ...spec.item, required: true }, `${path}[${i}]`);
        if (err) return err;
      }
      return null;
    }
    case 'object': {
      if (!isPlainObject(value)) return `${path} 必须是对象`;
      if (spec.fields) {
        for (const [key, fieldSpec] of Object.entries(spec.fields)) {
          const err = checkValue(value[key], fieldSpec, `${path}.${key}`);
          if (err) return err;
        }
      }
      return null;
    }
    default:
      return null;
  }
}

/**
 * 校验消息。默认允许省略 v（encode 会补齐）；decode 使用 requireVersion。
 * @returns {{ok: boolean, error: string|null}}
 */
export function validate(msg, opts = {}) {
  if (!isPlainObject(msg)) return fail('消息必须是对象');
  if (typeof msg.type !== 'string') return fail('消息缺少 type');
  if (!TYPE_SET.has(msg.type)) return fail(`未知消息类型: ${msg.type}`);
  if (msg.v === undefined) {
    if (opts.requireVersion) return fail('消息缺少协议版本 v');
  } else if (msg.v !== PROTOCOL_VERSION) {
    return fail(`协议版本不匹配: ${msg.v} != ${PROTOCOL_VERSION}`);
  }

  const schema = MESSAGE_SCHEMA[msg.type];
  for (const [key, spec] of Object.entries(schema)) {
    const err = checkValue(msg[key], spec, `${msg.type}.${key}`);
    if (err) return fail(err);
  }
  return { ok: true, error: null };
}

/** 校验并序列化为 JSON 文本 */
export function encode(msg) {
  const result = validate(msg);
  if (!result.ok) throw new ProtocolError(`协议校验失败: ${result.error}`, 'invalid_message');
  const text = JSON.stringify({ ...msg, v: PROTOCOL_VERSION });
  if (byteLength(text) > MAX_MESSAGE_BYTES) {
    throw new ProtocolError(`消息过大: ${byteLength(text)} bytes`, 'too_large');
  }
  return text;
}

/** 解析 JSON 文本并校验版本与字段 */
export function decode(raw) {
  let text = raw;
  if (typeof text !== 'string') {
    const canDecode = typeof TextDecoder !== 'undefined'
      && ((typeof ArrayBuffer !== 'undefined' && text instanceof ArrayBuffer)
        || (typeof Uint8Array !== 'undefined' && text instanceof Uint8Array));
    if (!canDecode) throw new ProtocolError('decode 只接受字符串或字节数组', 'invalid_input');
    text = new TextDecoder().decode(text);
  }
  if (byteLength(text) > MAX_MESSAGE_BYTES) {
    throw new ProtocolError(`消息过大: ${byteLength(text)} bytes`, 'too_large');
  }

  let msg;
  try {
    msg = JSON.parse(text);
  } catch (err) {
    throw new ProtocolError(`JSON 解析失败: ${err.message}`, 'bad_json');
  }
  if (!isPlainObject(msg)) throw new ProtocolError('消息必须是 JSON 对象', 'bad_json');
  if (msg.v !== PROTOCOL_VERSION) {
    throw new ProtocolError(`协议版本不匹配: ${msg.v} != ${PROTOCOL_VERSION}`, 'bad_version');
  }
  if (!TYPE_SET.has(msg.type)) {
    throw new ProtocolError(`未知消息类型: ${msg.type}`, 'unknown_type');
  }
  const result = validate(msg, { requireVersion: true });
  if (!result.ok) throw new ProtocolError(`协议校验失败: ${result.error}`, 'invalid_message');
  return msg;
}
