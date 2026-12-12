/* ============================================================
   LaiAsaka Engine · AI API 适配层
   ------------------------------------------------------------
   · 只依赖标准 fetch，不绑定第三方 SDK；
   · 所有网络请求可注入 fetchImpl，便于 node:test 断言；
   · 错误信息统一脱敏，apiKey 不会出现在 message 里；
   · 模块顶层不访问 window / document / localStorage。
   ============================================================ */

export const AI_SETTINGS_STORAGE_KEY = 'LaiAsaka_AISettings_v1';
export const DEFAULT_AI_BASE_URL = 'https://api.openai.com/v1';
export const DEFAULT_AI_MODEL = 'gpt-4o-mini';
export const DEFAULT_AI_TIMEOUT_MS = 30000;

function isObject(v) {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}

function stripTrailingSlash(v) {
  return String(v == null ? '' : v).trim().replace(/\/+$/, '');
}

// 按字面量替换密钥，避免正则转义问题；空密钥不处理。
function redact(text, secret) {
  let out = String(text == null ? '' : text);
  const key = secret == null ? '' : String(secret);
  if (!key) return out;
  out = out.split(key).join('[已脱敏]');
  try {
    const encoded = encodeURIComponent(key);
    if (encoded && encoded !== key) out = out.split(encoded).join('[已脱敏]');
  } catch (e) {
    // encodeURIComponent 对孤立代理项会抛错，忽略即可
  }
  return out;
}

async function readBody(res) {
  if (!res) return '';
  if (typeof res.text === 'function') return await res.text();
  if (typeof res.json === 'function') return JSON.stringify(await res.json());
  return '';
}

// 宽松 JSON 提取：兼容 ```json 围栏、前后说明文字。AI 输出不稳时很有用。
export function parseLooseJson(text) {
  if (typeof text !== 'string') return null;
  let t = text.trim();
  if (!t) return null;
  const fenced = t.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fenced) t = fenced[1].trim();
  try {
    return JSON.parse(t);
  } catch (e) {
    // 继续尝试截取第一个对象/数组
  }
  const objStart = t.indexOf('{');
  const objEnd = t.lastIndexOf('}');
  if (objStart >= 0 && objEnd > objStart) {
    try {
      return JSON.parse(t.slice(objStart, objEnd + 1));
    } catch (e) {
      // ignore
    }
  }
  const arrStart = t.indexOf('[');
  const arrEnd = t.lastIndexOf(']');
  if (arrStart >= 0 && arrEnd > arrStart) {
    try {
      return JSON.parse(t.slice(arrStart, arrEnd + 1));
    } catch (e) {
      // ignore
    }
  }
  return null;
}

function extractText(data) {
  if (!isObject(data)) return '';
  const choice = Array.isArray(data.choices) && data.choices.length ? data.choices[0] : null;
  const content = choice && choice.message ? choice.message.content : undefined;
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => {
        if (typeof part === 'string') return part;
        if (part && typeof part.text === 'string') return part.text;
        return '';
      })
      .join('');
  }
  if (choice && typeof choice.text === 'string') return choice.text;
  if (typeof data.output_text === 'string') return data.output_text;
  return '';
}

export class OpenAICompatibleProvider {
  constructor(options = {}) {
    const opts = isObject(options) ? options : {};
    this.baseUrl = stripTrailingSlash(opts.baseUrl || DEFAULT_AI_BASE_URL) || DEFAULT_AI_BASE_URL;
    this.apiKey = opts.apiKey == null ? '' : String(opts.apiKey);
    this.model = opts.model == null || opts.model === '' ? DEFAULT_AI_MODEL : String(opts.model);
    this.temperature = Number.isFinite(Number(opts.temperature)) ? Number(opts.temperature) : 0.7;
    this.timeoutMs = Number.isFinite(Number(opts.timeoutMs)) && Number(opts.timeoutMs) > 0
      ? Number(opts.timeoutMs)
      : DEFAULT_AI_TIMEOUT_MS;
    this.maxTokens = Number.isFinite(Number(opts.maxTokens)) && Number(opts.maxTokens) > 0
      ? Math.floor(Number(opts.maxTokens))
      : 0;
    this.fetchImpl = typeof opts.fetchImpl === 'function'
      ? opts.fetchImpl
      : (typeof fetch === 'function' ? fetch.bind(globalThis) : null);
  }

  // 是否具备发起请求的最低条件。没有 key 也可能指向本地兼容服务。
  isConfigured() {
    return typeof this.fetchImpl === 'function' && !!this.baseUrl;
  }

  _error(message, code, extra) {
    const err = new Error(redact(message, this.apiKey));
    err.__aiSafe = true;
    if (code) err.code = code;
    if (isObject(extra)) Object.assign(err, extra);
    return err;
  }

  async _request(path, options = {}) {
    if (typeof this.fetchImpl !== 'function') {
      throw this._error('当前环境没有可用的 fetch，AI 请求无法发送', 'no-fetch');
    }
    const {
      method = 'GET',
      body,
      signal,
      timeoutMs,
    } = options;
    const url = `${this.baseUrl}${path}`;
    const headers = { Accept: 'application/json' };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (this.apiKey) headers.Authorization = `Bearer ${this.apiKey}`;

    const limit = Number.isFinite(Number(timeoutMs)) && Number(timeoutMs) > 0
      ? Number(timeoutMs)
      : this.timeoutMs;
    const ctrl = new AbortController();
    let timedOut = false;
    let timer = null;
    const onOuterAbort = () => {
      try { ctrl.abort(); } catch (e) { /* ignore */ }
    };
    if (signal) {
      if (signal.aborted) throw this._error('AI 请求已取消', 'aborted');
      signal.addEventListener('abort', onOuterAbort, { once: true });
    }

    // 即使注入的 fetch 不响应 signal，也能靠这个 Promise 结束等待。
    const abortPromise = new Promise((resolve, reject) => {
      ctrl.signal.addEventListener('abort', () => {
        if (timedOut) reject(this._error(`AI 请求超时（${limit}ms）`, 'timeout'));
        else reject(this._error('AI 请求已取消', 'aborted'));
      }, { once: true });
    });

    timer = setTimeout(() => {
      timedOut = true;
      try { ctrl.abort(); } catch (e) { /* ignore */ }
    }, limit);

    try {
      const init = { method, headers, signal: ctrl.signal };
      if (body !== undefined) init.body = JSON.stringify(body);
      const res = await Promise.race([this.fetchImpl(url, init), abortPromise]);
      return res;
    } catch (err) {
      if (err && err.__aiSafe) throw err;
      if (timedOut) throw this._error(`AI 请求超时（${limit}ms）`, 'timeout');
      if (signal && signal.aborted) throw this._error('AI 请求已取消', 'aborted');
      const detail = err && err.message ? err.message : String(err);
      throw this._error(`AI 网络请求失败：${detail}`, 'network');
    } finally {
      clearTimeout(timer);
      if (signal) {
        try { signal.removeEventListener('abort', onOuterAbort); } catch (e) { /* ignore */ }
      }
    }
  }

  async _readJson(res) {
    const status = Number(res && res.status) || 200;
    const ok = !(res && res.ok === false);
    let text = '';
    try {
      text = await readBody(res);
    } catch (err) {
      throw this._error(`读取 AI 响应失败：${err && err.message ? err.message : err}`, 'network');
    }
    if (!ok) {
      const detail = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 300);
      const message = `AI 请求失败 HTTP ${status}${detail ? `：${detail}` : ''}`;
      throw this._error(message, 'http', { status });
    }
    if (!String(text || '').trim()) throw this._error('AI 响应为空', 'parse', { status });
    try {
      return JSON.parse(text);
    } catch (e) {
      throw this._error('AI 响应不是有效 JSON', 'parse', { status });
    }
  }

  async chat(messages, options = {}) {
    if (!Array.isArray(messages) || messages.length === 0) {
      throw this._error('messages 不能为空', 'invalid');
    }
    const opts = isObject(options) ? options : {};
    const body = {
      model: this.model,
      messages,
      stream: false,
      temperature: Number.isFinite(Number(opts.temperature))
        ? Number(opts.temperature)
        : this.temperature,
    };
    const maxTokens = Number.isFinite(Number(opts.maxTokens)) && Number(opts.maxTokens) > 0
      ? Math.floor(Number(opts.maxTokens))
      : this.maxTokens;
    if (maxTokens > 0) body.max_tokens = maxTokens;
    if (opts.json) body.response_format = { type: 'json_object' };

    const res = await this._request('/chat/completions', {
      method: 'POST',
      body,
      signal: opts.signal,
      timeoutMs: opts.timeoutMs,
    });
    const data = await this._readJson(res);
    const text = extractText(data);
    if (!String(text || '').trim()) throw this._error('AI 返回空内容', 'empty');
    return text;
  }

  // 要求结构化输出时的便捷方法；解析失败会抛出脱敏错误。
  async chatJSON(messages, options = {}) {
    const text = await this.chat(messages, Object.assign({}, options, { json: true }));
    const parsed = parseLooseJson(text);
    if (parsed === null) throw this._error('AI 返回的 JSON 无法解析', 'parse');
    return parsed;
  }

  // 列表接口失败不抛错：设置界面照常显示空列表。
  async listModels(options = {}) {
    try {
      const res = await this._request('/models', {
        method: 'GET',
        signal: options && options.signal,
        timeoutMs: options && options.timeoutMs,
      });
      const data = await this._readJson(res);
      const list = Array.isArray(data && data.data)
        ? data.data
        : (Array.isArray(data) ? data : []);
      return list
        .map((item) => {
          if (typeof item === 'string') return { id: item, object: 'model', ownedBy: '' };
          if (!isObject(item)) return null;
          return {
            id: String(item.id || item.name || ''),
            object: String(item.object || 'model'),
            ownedBy: String(item.owned_by || item.ownedBy || ''),
          };
        })
        .filter((item) => item && item.id);
    } catch (e) {
      return [];
    }
  }
}

// 允许从 localStorage 读取；模块导入阶段不碰存储。
export function readAiSettings(settings) {
  if (isObject(settings) && Object.keys(settings).length > 0) return settings;
  try {
    const storage = typeof localStorage !== 'undefined' ? localStorage : null;
    if (!storage || typeof storage.getItem !== 'function') return {};
    const raw = storage.getItem(AI_SETTINGS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return isObject(parsed) ? parsed : {};
  } catch (e) {
    return {};
  }
}

export function providerFromSettings(settings) {
  const s = readAiSettings(settings);
  if (!isObject(s)) return null;
  const ai = isObject(s.ai) ? s.ai : {};
  const api = isObject(s.api) ? s.api : {};
  const merged = Object.assign({}, s, ai, api);

  const providerName = typeof merged.provider === 'string' ? merged.provider.toLowerCase() : '';
  if (providerName === 'none' || providerName === 'local') return null;
  if (merged.enabled === false || merged.aiEnabled === false || merged.disabled === true) return null;

  const baseUrl = merged.baseUrl || merged.apiBaseUrl || merged.endpoint || '';
  const apiKey = merged.apiKey || merged.key || merged.token || '';
  // 没有地址也没有密钥时不创建空 provider，交给本地模板兜底。
  if (!stripTrailingSlash(baseUrl) && !apiKey) return null;

  return new OpenAICompatibleProvider({
    baseUrl: stripTrailingSlash(baseUrl) || DEFAULT_AI_BASE_URL,
    apiKey: String(apiKey || ''),
    model: merged.model || merged.modelId || DEFAULT_AI_MODEL,
    temperature: merged.temperature,
    timeoutMs: merged.timeoutMs != null ? merged.timeoutMs : merged.apiTimeoutMs,
    maxTokens: merged.maxTokens,
    fetchImpl: typeof merged.fetchImpl === 'function' ? merged.fetchImpl : undefined,
  });
}
