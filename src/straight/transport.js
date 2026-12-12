/* ============================================================
   Straight 联机 · 传输层
   ------------------------------------------------------------
   · EventEmitter：最小事件实现，供传输与网络层共用。
   · LoopbackTransport + LoopbackHub：本地回环，可模拟延迟/丢包，
     没有真实服务器也能完整跑通主机/客户端流程。
   · WebSocketTransport：浏览器 WebSocket 封装，自动重连、
     心跳、断线队列；首次连接失败会明确 reject，不假装在线。
   统一接口：connect(url, opts) / send(obj) / close()
   事件：open / message / close / error
   ============================================================ */

export class EventEmitter {
  constructor() {
    this._listeners = new Map();
  }

  on(event, fn) {
    if (typeof fn !== 'function') throw new TypeError('监听器必须是函数');
    let set = this._listeners.get(event);
    if (!set) {
      set = new Set();
      this._listeners.set(event, set);
    }
    set.add(fn);
    return this;
  }

  off(event, fn) {
    const set = this._listeners.get(event);
    if (!set) return this;
    if (fn === undefined) set.clear();
    else set.delete(fn);
    if (set.size === 0) this._listeners.delete(event);
    return this;
  }

  once(event, fn) {
    if (typeof fn !== 'function') throw new TypeError('监听器必须是函数');
    const wrapper = (...args) => {
      this.off(event, wrapper);
      fn(...args);
    };
    wrapper._original = fn;
    return this.on(event, wrapper);
  }

  emit(event, ...args) {
    const set = this._listeners.get(event);
    if (!set || set.size === 0) return false;
    for (const fn of [...set]) {
      try {
        fn(...args);
      } catch (err) {
        // 单个监听器异常不能打断网络循环
        try { console.error(`[straight] 事件 ${event} 监听器异常`, err); } catch { /* ignore */ }
      }
    }
    return true;
  }

  listenerCount(event) {
    const set = this._listeners.get(event);
    return set ? set.size : 0;
  }

  removeAllListeners(event) {
    if (event === undefined) this._listeners.clear();
    else this._listeners.delete(event);
    return this;
  }
}

/* ------------------------------------------------------------
   回环传输
   ------------------------------------------------------------ */
let NEXT_LOOP_ID = 1;
const DEFAULT_LATENCY = 0;
const DEFAULT_LOSS = 0;

function cloneMessage(msg) {
  try {
    return JSON.parse(JSON.stringify(msg));
  } catch {
    return msg;
  }
}

function clamp01(value) {
  return Math.max(0, Math.min(1, Number(value) || 0));
}

export class LoopbackHub {
  constructor(opts = {}) {
    this.latencyMs = Number.isFinite(opts.latencyMs) ? Math.max(0, opts.latencyMs) : DEFAULT_LATENCY;
    this.lossRate = clamp01(opts.lossRate ?? DEFAULT_LOSS);
    this.rng = typeof opts.rng === 'function' ? opts.rng : Math.random;
    this._servers = new Map();
    this._clients = new Set();
  }

  /** 注册一个虚拟服务器端点；同一 URL 只能有一个 */
  listen(url, opts = {}) {
    if (typeof url !== 'string' || !url) throw new Error('Loopback URL 不能为空');
    if (this._servers.has(url)) throw new Error(`Loopback 服务器已存在: ${url}`);
    const server = new LoopbackTransport({
      hub: this,
      role: 'server',
      url,
      latencyMs: opts.latencyMs ?? this.latencyMs,
      lossRate: opts.lossRate ?? this.lossRate,
      rng: opts.rng ?? this.rng,
    });
    server._open = true;
    this._servers.set(url, server);
    return server;
  }

  createClient(opts = {}) {
    const client = new LoopbackTransport({
      hub: this,
      role: 'client',
      latencyMs: opts.latencyMs ?? this.latencyMs,
      lossRate: opts.lossRate ?? this.lossRate,
      rng: opts.rng ?? this.rng,
    });
    this._clients.add(client);
    return client;
  }

  /** 便捷方法：创建客户端并等待连接完成 */
  async connect(url, opts = {}) {
    const client = this.createClient(opts);
    await client.connect(url, opts);
    return client;
  }

  getServer(url) {
    return this._servers.get(url) || null;
  }

  flush() {
    for (const server of [...this._servers.values()]) server.flush();
    for (const client of [...this._clients]) client.flush();
  }

  close() {
    for (const server of [...this._servers.values()]) server.close({ reason: 'hub closed' });
    for (const client of [...this._clients]) client.close({ reason: 'hub closed' });
    this._servers.clear();
    this._clients.clear();
  }
}

export class LoopbackTransport extends EventEmitter {
  constructor(opts = {}) {
    super();
    if (!opts.hub) throw new Error('LoopbackTransport 需要 hub');
    this.hub = opts.hub;
    this.role = opts.role === 'server' ? 'server' : 'client';
    this.url = opts.url || null;
    this.id = `loop-${NEXT_LOOP_ID++}`;
    this.latencyMs = Number.isFinite(opts.latencyMs) ? Math.max(0, opts.latencyMs) : this.hub.latencyMs;
    this.lossRate = clamp01(opts.lossRate ?? this.hub.lossRate);
    this.rng = typeof opts.rng === 'function' ? opts.rng : this.hub.rng;
    this._open = false;
    this._closed = false;
    this._server = null;
    this._peers = new Map(); // server: peerId -> transport
    this._timers = new Map(); // timerId -> callback
    this._connectPromise = null;
  }

  get open() {
    return this._open && !this._closed;
  }

  get peers() {
    return [...this._peers.values()];
  }

  connect(url, opts = {}) {
    if (this._closed) return Promise.reject(new Error('传输已关闭'));
    if (this._connectPromise) return this._connectPromise;
    if (opts.latencyMs !== undefined) this.latencyMs = Math.max(0, Number(opts.latencyMs) || 0);
    if (opts.lossRate !== undefined) this.lossRate = clamp01(opts.lossRate);
    this.url = url || this.url;

    if (this.role === 'server') {
      this._open = true;
      this._connectPromise = Promise.resolve(this);
      return this._connectPromise;
    }

    const server = this.hub.getServer(this.url);
    if (!server || !server.open) {
      const err = new Error(`没有可用的 Loopback 服务器: ${this.url || '(未指定)'}`);
      this._connectPromise = Promise.reject(err);
      this.emit('error', err);
      return this._connectPromise;
    }

    this._connectPromise = new Promise((resolve, reject) => {
      this._schedule(() => {
        if (this._closed) {
          reject(new Error('连接已关闭'));
          return;
        }
        if (!server.open) {
          const err = new Error(`Loopback 服务器已关闭: ${this.url}`);
          this.emit('error', err);
          reject(err);
          return;
        }
        this._server = server;
        this._open = true;
        server._peers.set(this.id, this);
        server.emit('connection', this);
        this.emit('open', { url: this.url });
        resolve(this);
      }, this.latencyMs);
    });
    return this._connectPromise;
  }

  /**
   * 客户端：发往服务器；服务器：target 为 peer id 时单发，否则广播。
   * 返回是否进入发送队列（丢包视为已发送）。
   */
  send(obj, target) {
    if (!this.open) {
      this.emit('error', new Error('传输未连接，无法发送'));
      return false;
    }

    if (this.role === 'client') {
      const server = this._server;
      if (!server || !server.open) {
        this.emit('error', new Error('Loopback 服务器已断开'));
        return false;
      }
      return this._deliver(server, obj, { from: this.id, transport: this });
    }

    if (target !== undefined && target !== null) {
      const peer = this._peers.get(target) || (target && this._peers.get(target.id));
      if (!peer) {
        this.emit('error', new Error(`Loopback 目标不存在: ${target.id || target}`));
        return false;
      }
      return this._deliver(peer, obj, { from: this.id, transport: this });
    }

    let queued = false;
    for (const peer of this._peers.values()) {
      // 广播时每个接收者独立掷骰，避免一丢全丢
      if (this._deliver(peer, obj, { from: this.id, transport: this })) queued = true;
    }
    return queued;
  }

  _deliver(target, obj, meta) {
    if (this.lossRate > 0 && this.rng() < this.lossRate) return true;
    const payload = cloneMessage(obj);
    this._schedule(() => {
      if (!target.open) return;
      target.emit('message', cloneMessage(payload), meta);
    }, this.latencyMs);
    return true;
  }

  _schedule(fn, delay) {
    const timer = setTimeout(() => {
      if (!this._timers.has(timer)) return;
      this._timers.delete(timer);
      try { fn(); } catch (err) { this.emit('error', err); }
    }, Math.max(0, delay || 0));
    this._timers.set(timer, fn);
    return timer;
  }

  /** 立即投递尚未到期的本地消息，测试与离开房间前刷队列用 */
  flush() {
    const entries = [...this._timers.entries()];
    this._timers.clear();
    for (const [timer, fn] of entries) {
      clearTimeout(timer);
      try { fn(); } catch (err) { this.emit('error', err); }
    }
  }

  _clearTimers() {
    for (const timer of this._timers.keys()) clearTimeout(timer);
    this._timers.clear();
  }

  close(info = {}) {
    if (this._closed) return;
    this._closed = true;
    this._open = false;
    this._clearTimers();

    if (this.role === 'client' && this._server) {
      const server = this._server;
      this._server = null;
      if (server._peers.get(this.id) === this) {
        server._peers.delete(this.id);
        server.emit('disconnect', this, info);
      }
      this.hub._clients.delete(this);
    } else if (this.role === 'server') {
      for (const peer of [...this._peers.values()]) peer._closeFromServer(info);
      this._peers.clear();
      if (this.hub._servers.get(this.url) === this) this.hub._servers.delete(this.url);
    }

    this.emit('close', {
      code: info.code ?? 4000,
      reason: info.reason || 'loopback closed',
      willRetry: false,
    });
  }

  _closeFromServer(info = {}) {
    if (this._closed) return;
    this._closed = true;
    this._open = false;
    this._server = null;
    this._clearTimers();
    this.hub._clients.delete(this);
    this.emit('close', {
      code: info.code ?? 4001,
      reason: info.reason || 'loopback server closed',
      willRetry: false,
    });
  }
}

/* ------------------------------------------------------------
   WebSocket 传输
   ------------------------------------------------------------ */
export class WebSocketTransport extends EventEmitter {
  constructor(opts = {}) {
    super();
    this.WebSocketImpl = opts.WebSocket || null;
    this.pingIntervalMs = opts.pingIntervalMs ?? 15000;
    this.pongTimeoutMs = opts.pongTimeoutMs ?? 8000;
    this.baseReconnectDelayMs = opts.baseReconnectDelayMs ?? 500;
    this.maxReconnectDelayMs = opts.maxReconnectDelayMs ?? 30000;
    this.maxReconnectAttempts = opts.maxReconnectAttempts ?? Infinity;
    this.maxQueue = opts.maxQueue ?? 256;
    this.reconnect = opts.reconnect !== false;
    this.url = opts.url || null;
    this._state = 'idle';
    this._manualClose = false;
    this._everOpened = false;
    this._closeEmitted = false;
    this._awaitingPong = false;
    this._lastPing = 0;
    this._reconnectAttempts = 0;
    this._queue = [];
    this._ws = null;
    this._connectPromise = null;
    this._resolveConnect = null;
    this._rejectConnect = null;
    this._heartbeatTimer = null;
    this._reconnectTimer = null;
  }

  get state() {
    return this._state;
  }

  get open() {
    return this._state === 'open' && !!this._ws;
  }

  connect(url, opts = {}) {
    if (url) this.url = url;
    if (opts.reconnect !== undefined) this.reconnect = !!opts.reconnect;
    if (opts.pingIntervalMs !== undefined) this.pingIntervalMs = opts.pingIntervalMs;
    if (opts.pongTimeoutMs !== undefined) this.pongTimeoutMs = opts.pongTimeoutMs;
    if (opts.maxReconnectAttempts !== undefined) this.maxReconnectAttempts = opts.maxReconnectAttempts;
    if (this._state === 'open') return Promise.resolve(this);
    if (this._connectPromise) return this._connectPromise;

    this._manualClose = false;
    this._closeEmitted = false;
    this._reconnectAttempts = 0;
    this._state = 'connecting';

    const promise = new Promise((resolve, reject) => {
      this._resolveConnect = resolve;
      this._rejectConnect = reject;
      this._openFirstAttempt();
    });
    this._connectPromise = promise;
    // 避免内部 catch 被视为未处理拒绝；调用方仍拿到原 promise
    promise.catch(() => {
      if (this._connectPromise === promise) this._connectPromise = null;
    });
    return promise;
  }

  _openFirstAttempt() {
    const Impl = this.WebSocketImpl
      || (typeof globalThis !== 'undefined' ? globalThis.WebSocket : undefined);
    if (!Impl) {
      const err = new Error('WebSocket 不可用：请在浏览器中运行，或注入 WebSocket 实现');
      this._state = 'error';
      this.emit('error', err);
      this._rejectInitial(err);
      return;
    }
    if (!this.url) {
      const err = new Error('WebSocket URL 不能为空');
      this._state = 'error';
      this.emit('error', err);
      this._rejectInitial(err);
      return;
    }

    let ws;
    try {
      ws = new Impl(this.url);
    } catch (err) {
      this._state = 'error';
      this.emit('error', err);
      this._rejectInitial(err);
      return;
    }
    this._attachSocket(ws);
  }

  _attachSocket(ws) {
    this._ws = ws;
    try { ws.binaryType = 'arraybuffer'; } catch { /* ignore */ }
    ws.onopen = () => this._handleOpen(ws);
    ws.onclose = (ev) => this._handleClose(ws, ev);
    ws.onerror = () => this._handleSocketError(ws);
    ws.onmessage = (ev) => this._handleData(ev && ev.data);
  }

  _handleOpen(ws) {
    if (ws !== this._ws || this._manualClose) return;
    const reconnected = this._everOpened;
    this._everOpened = true;
    this._state = 'open';
    this._closeEmitted = false;
    this._reconnectAttempts = 0;
    this._reconnectTimer = null;
    this._startHeartbeat();
    this._flushQueue();
    this.emit('open', { reconnected, url: this.url });

    if (this._resolveConnect) {
      const resolve = this._resolveConnect;
      this._resolveConnect = null;
      this._rejectConnect = null;
      resolve(this);
    }
  }

  _handleSocketError() {
    const err = new Error(`WebSocket 连接错误: ${this.url || '(未指定)'}`);
    this.emit('error', err);
    if (this._state === 'connecting' && this._rejectConnect) {
      // 浏览器随后还会触发 close；这里先让 connect() 明确失败
      this._state = 'error';
      this._rejectInitial(err);
    }
  }

  _handleClose(ws, ev = {}) {
    if (ws && ws !== this._ws && this._ws !== null) return;
    this._ws = null;
    const wasOpen = this._state === 'open';
    this._stopHeartbeat();

    if (this._manualClose) {
      this._state = 'closed';
      this._connectPromise = null;
      this._emitCloseOnce({ code: ev.code ?? 1000, reason: ev.reason || 'client close', manual: true, willRetry: false });
      return;
    }

    const canRetry = this.reconnect
      && this._everOpened
      && this._reconnectAttempts < this.maxReconnectAttempts;
    this._state = canRetry ? 'reconnecting' : 'closed';
    this._emitCloseOnce({
      code: ev.code ?? 1006,
      reason: ev.reason || (wasOpen ? 'connection lost' : 'connect failed'),
      wasOpen,
      willRetry: canRetry,
    });

    if (!this._everOpened) {
      this._rejectInitial(new Error(`WebSocket 连接失败: ${this.url || '(未指定)'}${ev.code ? ` (code ${ev.code})` : ''}`));
      if (!canRetry) this._state = 'error';
      this._connectPromise = null;
      return;
    }
    if (canRetry) this._scheduleReconnect();
    else this._connectPromise = null;
  }

  _rejectInitial(err) {
    if (!this._rejectConnect) return;
    const reject = this._rejectConnect;
    this._resolveConnect = null;
    this._rejectConnect = null;
    reject(err);
  }

  _scheduleReconnect() {
    if (this._manualClose || !this.reconnect) return;
    if (this._reconnectAttempts >= this.maxReconnectAttempts) return;
    const delay = Math.min(
      this.maxReconnectDelayMs,
      this.baseReconnectDelayMs * (2 ** this._reconnectAttempts),
    );
    this._reconnectAttempts++;
    this._state = 'reconnecting';
    this.emit('reconnecting', { attempt: this._reconnectAttempts, delayMs: delay });
    this._reconnectTimer = setTimeout(() => {
      this._reconnectTimer = null;
      if (this._manualClose) return;
      this._openReconnectAttempt();
    }, delay);
    this._reconnectTimer.unref?.();
  }

  _openReconnectAttempt() {
    const Impl = this.WebSocketImpl
      || (typeof globalThis !== 'undefined' ? globalThis.WebSocket : undefined);
    if (!Impl) {
      this._state = 'closed';
      this.emit('error', new Error('WebSocket 不可用，重连终止'));
      return;
    }
    let ws;
    try {
      ws = new Impl(this.url);
    } catch (err) {
      this.emit('error', err);
      this._scheduleReconnect();
      return;
    }
    this._attachSocket(ws);
  }

  send(obj) {
    if (this._state === 'open') {
      return this._rawSend(obj);
    }
    if ((this._state === 'connecting' || this._state === 'reconnecting') && this._queue.length < this.maxQueue) {
      this._queue.push(obj);
      return true;
    }
    this.emit('error', new Error(`WebSocket 未连接，消息被丢弃 (state=${this._state})`));
    return false;
  }

  _rawSend(obj) {
    if (!this._ws) return false;
    let text;
    try {
      text = typeof obj === 'string' ? obj : JSON.stringify(obj);
      this._ws.send(text);
      return true;
    } catch (err) {
      this.emit('error', err);
      return false;
    }
  }

  _flushQueue() {
    while (this._queue.length && this._state === 'open') {
      const msg = this._queue.shift();
      if (!this._rawSend(msg)) break;
    }
  }

  _handleData(data) {
    if (data === undefined || data === null) return;
    if (typeof Blob !== 'undefined' && data instanceof Blob) {
      data.text().then((text) => this._parseAndEmit(text)).catch((err) => this.emit('error', err));
      return;
    }
    if (typeof data !== 'string') {
      try {
        if (typeof TextDecoder !== 'undefined'
          && ((typeof ArrayBuffer !== 'undefined' && data instanceof ArrayBuffer)
            || (typeof Uint8Array !== 'undefined' && data instanceof Uint8Array))) {
          data = new TextDecoder().decode(data);
        } else {
          data = String(data);
        }
      } catch (err) {
        this.emit('error', err);
        return;
      }
    }
    this._parseAndEmit(data);
  }

  _parseAndEmit(text) {
    let msg;
    try {
      msg = JSON.parse(text);
    } catch (err) {
      this.emit('error', new Error(`WebSocket 收到非 JSON 消息: ${err.message}`));
      return;
    }
    if (!msg || typeof msg !== 'object') return;
    this._awaitingPong = false;

    // 心跳在传输层消化，不交给上层
    if (msg.type === 'ping') {
      this._rawSend({ type: 'pong', v: PROTOCOL_VERSION_SAFE, t: msg.t, nonce: msg.nonce });
      return;
    }
    if (msg.type === 'pong') return;
    this.emit('message', msg);
  }

  _startHeartbeat() {
    this._stopHeartbeat();
    if (!(this.pingIntervalMs > 0)) return;
    this._heartbeatTimer = setInterval(() => {
      if (this._state !== 'open') return;
      const now = Date.now();
      if (this._awaitingPong && now - this._lastPing > this.pongTimeoutMs) {
        this.emit('error', new Error('WebSocket 心跳超时'));
        try { this._ws?.close(4000, 'heartbeat timeout'); } catch { /* ignore */ }
        return;
      }
      this._awaitingPong = true;
      this._lastPing = now;
      this._rawSend({ type: 'ping', v: PROTOCOL_VERSION_SAFE, t: now });
    }, this.pingIntervalMs);
    this._heartbeatTimer.unref?.();
  }

  _stopHeartbeat() {
    if (this._heartbeatTimer) {
      clearInterval(this._heartbeatTimer);
      this._heartbeatTimer = null;
    }
    this._awaitingPong = false;
  }

  _emitCloseOnce(info) {
    if (this._closeEmitted) return;
    this._closeEmitted = true;
    this.emit('close', info);
  }

  close(code = 1000, reason = 'client close') {
    if (this._state === 'closed' && this._manualClose) return;
    this._manualClose = true;
    this._state = 'closed';
    this._stopHeartbeat();
    if (this._reconnectTimer) {
      clearTimeout(this._reconnectTimer);
      this._reconnectTimer = null;
    }
    this._queue.length = 0;
    const ws = this._ws;
    this._ws = null;
    if (ws) {
      try { ws.close(code, reason); } catch { /* ignore */ }
    }
    this._rejectInitial(new Error('WebSocket 连接已关闭'));
    this._connectPromise = null;
    this._emitCloseOnce({ code, reason, manual: true, willRetry: false });
  }
}

// 心跳只依赖版本号，避免 transport 反向依赖整个协议模块
const PROTOCOL_VERSION_SAFE = 1;
