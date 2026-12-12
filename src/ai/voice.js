/* ============================================================
   LaiAsaka Engine · TTS 语音服务
   ------------------------------------------------------------
   · browser：SpeechSynthesisUtterance，本地可用、不花钱；
   · openai ：POST /audio/speech，拿 ArrayBuffer 交给 Audio 播放；
   · 失败静默降级 browser，再失败返回 false，绝不抛到游戏循环；
   · 同一 npcId 通过哈希稳定映射音色，不随机漂移；
   · 模块顶层不访问 window / document / localStorage。
   ============================================================ */

export const OPENAI_VOICES = Object.freeze(['alloy', 'echo', 'fable', 'onyx', 'nova', 'shimmer']);
export const VOICE_PROVIDERS = Object.freeze(['browser', 'openai', 'none']);

const AI_SETTINGS_STORAGE_KEY = 'LaiAsaka_AISettings_v1';
const DEFAULT_BASE_URL = 'https://api.openai.com/v1';
const DEFAULT_MODEL = 'tts-1';
const DEFAULT_TIMEOUT_MS = 20000;

function isObject(v) {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}

function stripTrailingSlash(v) {
  return String(v == null ? '' : v).trim().replace(/\/+$/, '');
}

function clamp(n, min, max, fallback) {
  const num = Number(n);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

function cleanText(v, maxLength) {
  return String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, maxLength);
}

function redact(text, secret) {
  let out = String(text == null ? '' : text);
  const key = secret == null ? '' : String(secret);
  if (!key) return out;
  out = out.split(key).join('[已脱敏]');
  try {
    const encoded = encodeURIComponent(key);
    if (encoded && encoded !== key) out = out.split(encoded).join('[已脱敏]');
  } catch (e) {
    // 忽略孤立代理项
  }
  return out;
}

function readRawSettings(settings) {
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

function normalizeVoiceSettings(settings) {
  const source = readRawSettings(settings);
  const ai = isObject(source.ai) ? source.ai : {};
  const voice = isObject(source.voice) ? source.voice : {};
  const merged = Object.assign({}, source, ai, voice);
  const api = isObject(source.api) ? source.api : (isObject(ai.api) ? ai.api : {});

  const nestedProvider = String(voice.provider || source.ttsProvider || source.voiceProvider || '').toLowerCase();
  const rootProvider = String(merged.provider || '').toLowerCase();
  let provider = nestedProvider;
  if (!provider && VOICE_PROVIDERS.includes(rootProvider)) provider = rootProvider;

  const apiKey = String(voice.apiKey || merged.apiKey || api.apiKey || '');
  const baseUrl = stripTrailingSlash(voice.baseUrl || merged.baseUrl || api.baseUrl || '') || DEFAULT_BASE_URL;
  if (!provider) provider = (apiKey && (voice.baseUrl || merged.baseUrl || api.baseUrl)) ? 'openai' : 'browser';
  if (!VOICE_PROVIDERS.includes(provider)) provider = 'browser';

  const voiceIds = Array.isArray(voice.voices)
    ? voice.voices.map((v) => String(v)).filter(Boolean)
    : [];

  return {
    provider,
    baseUrl,
    apiKey,
    model: String(voice.model || source.ttsModel || DEFAULT_MODEL),
    voiceId: String(voice.voiceId || voice.voice || ''),
    voiceIds: voiceIds.length ? voiceIds : OPENAI_VOICES.slice(),
    rate: clamp(voice.rate != null ? voice.rate : merged.rate, 0.5, 2, 1),
    pitch: clamp(voice.pitch != null ? voice.pitch : merged.pitch, 0.5, 2, 1),
    volume: clamp(voice.volume != null ? voice.volume : merged.volume, 0, 1, 1),
    lang: String(voice.lang || source.lang || 'zh-CN'),
    timeoutMs: clamp(voice.timeoutMs != null ? voice.timeoutMs : merged.timeoutMs, 50, 120000, DEFAULT_TIMEOUT_MS),
  };
}

export class VoiceService {
  constructor(options = {}) {
    const opts = isObject(options) ? options : {};
    this.fetchImpl = typeof opts.fetchImpl === 'function'
      ? opts.fetchImpl
      : (typeof fetch === 'function' ? fetch.bind(globalThis) : null);
    this.speechSynthesis = 'speechSynthesisImpl' in opts
      ? opts.speechSynthesisImpl
      : (typeof globalThis !== 'undefined' ? globalThis.speechSynthesis : null);
    this.AudioImpl = 'AudioImpl' in opts
      ? opts.AudioImpl
      : (typeof globalThis !== 'undefined' ? globalThis.Audio : null);
    this.UtteranceImpl = 'UtteranceImpl' in opts
      ? opts.UtteranceImpl
      : (typeof globalThis !== 'undefined' ? globalThis.SpeechSynthesisUtterance : null);
    this._audioInjected = 'AudioImpl' in opts && typeof opts.AudioImpl === 'function';

    this._voiceMap = new Map();
    this._activeAudio = null;
    this._objectUrl = null;
    this._abortCtrl = null;
    this._browserUtterance = null;
    this._speaking = false;
    this.settings = {};
    this._applySettings(normalizeVoiceSettings(opts.settings));
  }

  _applySettings(settings) {
    this.settings = settings;
    this._provider = settings.provider;
    this._baseUrl = settings.baseUrl;
    this._apiKey = settings.apiKey;
    this._model = settings.model;
    this._voiceId = settings.voiceId;
    this._voiceIds = settings.voiceIds.slice();
    this._rate = settings.rate;
    this._pitch = settings.pitch;
    this._volume = settings.volume;
    this._lang = settings.lang;
    this._timeoutMs = settings.timeoutMs;
  }

  configure(settings) {
    this._applySettings(normalizeVoiceSettings(settings));
    return this;
  }

  get provider() {
    return this._provider;
  }

  _error(message, code, extra) {
    const err = new Error(redact(message, this._apiKey));
    err.__voiceSafe = true;
    if (code) err.code = code;
    if (isObject(extra)) Object.assign(err, extra);
    return err;
  }

  listVoices() {
    if (this._provider === 'openai') {
      return this._voiceIds.map((id) => ({
        id,
        name: id,
        lang: this._lang,
        local: false,
        provider: 'openai',
      }));
    }
    if (this._provider !== 'browser') return [];
    return this._browserVoices();
  }

  _browserVoices() {
    const synth = this.speechSynthesis;
    if (!synth || typeof synth.getVoices !== 'function') return [];
    let raw = [];
    try {
      raw = synth.getVoices() || [];
    } catch (e) {
      return [];
    }
    const seen = new Set();
    const out = [];
    for (const voice of raw) {
      if (!voice) continue;
      const id = String(voice.voiceURI || voice.name || '');
      if (!id || seen.has(id)) continue;
      seen.add(id);
      out.push({
        id,
        name: String(voice.name || id),
        lang: String(voice.lang || ''),
        local: voice.localService !== false,
        provider: 'browser',
      });
    }
    return out;
  }

  _availableVoiceIds(provider) {
    if (provider === 'openai') return this._voiceIds.length ? this._voiceIds : OPENAI_VOICES.slice();
    if (provider === 'browser') return this._browserVoices().map((voice) => voice.id);
    return [];
  }

  _hash(text) {
    let h = 2166136261;
    const value = String(text == null ? '' : text);
    for (let i = 0; i < value.length; i++) {
      h ^= value.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  _voiceIdFor(provider, npcId, explicitVoiceId) {
    const explicit = explicitVoiceId == null ? '' : String(explicitVoiceId).trim();
    if (explicit) return explicit;
    // 用户在设置里选定的音色优先于自动分配，保证听感一致。
    if (this._voiceId) return this._voiceId;
    const npc = npcId == null ? '' : String(npcId);
    const ids = this._availableVoiceIds(provider);
    if (!ids.length) return null;
    if (!npc) return ids[0];
    const key = `${provider}:${npc}`;
    if (this._voiceMap.has(key)) return this._voiceMap.get(key);
    const id = ids[this._hash(npc) % ids.length];
    this._voiceMap.set(key, id);
    return id;
  }

  _findBrowserVoice(id) {
    if (!id) return null;
    const synth = this.speechSynthesis;
    if (!synth || typeof synth.getVoices !== 'function') return null;
    let voices = [];
    try {
      voices = synth.getVoices() || [];
    } catch (e) {
      return null;
    }
    return voices.find((voice) => voice && String(voice.voiceURI || voice.name || '') === String(id)) || null;
  }

  async _fetchAudio(url, body) {
    if (typeof this.fetchImpl !== 'function') {
      throw this._error('当前环境没有可用的 fetch，TTS 无法请求', 'no-fetch');
    }
    const headers = { 'Content-Type': 'application/json', Accept: 'audio/mpeg' };
    if (this._apiKey) headers.Authorization = `Bearer ${this._apiKey}`;
    const ctrl = new AbortController();
    this._abortCtrl = ctrl;
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      try { ctrl.abort(); } catch (e) { /* ignore */ }
    }, this._timeoutMs);
    const abortPromise = new Promise((resolve, reject) => {
      ctrl.signal.addEventListener('abort', () => {
        reject(this._error(timedOut ? `TTS 请求超时（${this._timeoutMs}ms）` : 'TTS 请求已取消',
          timedOut ? 'timeout' : 'aborted'));
      }, { once: true });
    });
    try {
      const res = await Promise.race([
        this.fetchImpl(url, {
          method: 'POST',
          headers,
          body: JSON.stringify(body),
          signal: ctrl.signal,
        }),
        abortPromise,
      ]);
      if (res && res.ok === false) {
        let detail = '';
        try { detail = typeof res.text === 'function' ? await res.text() : ''; } catch (e) { detail = ''; }
        detail = cleanText(detail, 200);
        throw this._error(`TTS 请求失败 HTTP ${res.status || 0}${detail ? `：${detail}` : ''}`, 'http');
      }
      if (!res || typeof res.arrayBuffer !== 'function') {
        throw this._error('TTS 响应缺少音频数据', 'parse');
      }
      const buffer = await res.arrayBuffer();
      if (!buffer || !Number.isFinite(Number(buffer.byteLength)) || Number(buffer.byteLength) === 0) {
        throw this._error('TTS 音频数据为空', 'parse');
      }
      return buffer;
    } catch (err) {
      if (err && err.__voiceSafe) throw err;
      if (timedOut) throw this._error(`TTS 请求超时（${this._timeoutMs}ms）`, 'timeout');
      if (ctrl.signal.aborted) throw this._error('TTS 请求已取消', 'aborted');
      throw this._error(`TTS 网络请求失败：${err && err.message ? err.message : err}`, 'network');
    } finally {
      clearTimeout(timer);
      if (this._abortCtrl === ctrl) this._abortCtrl = null;
    }
  }

  _releaseObjectUrl() {
    if (this._objectUrl) {
      try { URL.revokeObjectURL(this._objectUrl); } catch (e) { /* ignore */ }
      this._objectUrl = null;
    }
  }

  async _playBuffer(buffer) {
    const AudioImpl = this.AudioImpl;
    if (typeof AudioImpl !== 'function') throw this._error('当前环境没有 Audio 播放器', 'no-audio');

    let source = buffer;
    let objectUrl = null;
    if (!this._audioInjected && typeof Blob !== 'undefined' && typeof URL !== 'undefined'
      && typeof URL.createObjectURL === 'function') {
      try {
        objectUrl = URL.createObjectURL(new Blob([buffer], { type: 'audio/mpeg' }));
        source = objectUrl;
      } catch (e) {
        objectUrl = null;
        source = buffer;
      }
    }

    let audio = null;
    try {
      audio = new AudioImpl(source);
    } catch (e) {
      try {
        audio = AudioImpl(source);
      } catch (e2) {
        if (objectUrl) {
          try { URL.revokeObjectURL(objectUrl); } catch (e3) { /* ignore */ }
        }
        throw this._error('无法创建音频播放器', 'audio');
      }
    }
    if (!audio || typeof audio.play !== 'function') {
      if (objectUrl) {
        try { URL.revokeObjectURL(objectUrl); } catch (e) { /* ignore */ }
      }
      throw this._error('音频播放器不可用', 'audio');
    }

    this._releaseObjectUrl();
    this._objectUrl = objectUrl;
    this._activeAudio = audio;
    this._speaking = true;
    const finish = () => {
      if (this._activeAudio === audio) {
        this._activeAudio = null;
        this._speaking = false;
        this._releaseObjectUrl();
      }
    };
    try { audio.onended = finish; } catch (e) { /* ignore */ }
    try {
      if (typeof audio.addEventListener === 'function') audio.addEventListener('ended', finish);
    } catch (e) {
      // ignore
    }

    let result = null;
    try {
      result = audio.play();
    } catch (e) {
      finish();
      throw this._error('音频播放失败', 'audio');
    }
    if (result && typeof result.then === 'function') {
      try {
        await result;
      } catch (e) {
        finish();
        throw this._error('音频播放被拒绝', 'audio');
      }
    }
    return true;
  }

  async _speakOpenAI(text, opts) {
    const voice = this._voiceIdFor('openai', opts.npcId, opts.voiceId);
    if (!voice) throw this._error('没有可用音色', 'invalid');
    const body = { model: this._model, voice, input: text };
    const rate = clamp(opts.rate != null ? opts.rate : this._rate, 0.5, 2, 1);
    if (rate !== 1) body.speed = rate;
    const buffer = await this._fetchAudio(`${this._baseUrl}/audio/speech`, body);
    return await this._playBuffer(buffer);
  }

  _speakBrowser(text, opts) {
    const synth = this.speechSynthesis;
    if (!synth || typeof synth.speak !== 'function') return false;
    const Utterance = this.UtteranceImpl;
    if (typeof Utterance !== 'function') return false;
    try {
      let utterance = null;
      try {
        utterance = new Utterance(text);
      } catch (e) {
        utterance = Utterance(text);
      }
      if (!utterance || typeof utterance !== 'object') return false;
      const voiceId = this._voiceIdFor('browser', opts.npcId, opts.voiceId);
      const rawVoice = this._findBrowserVoice(voiceId);
      if (rawVoice) utterance.voice = rawVoice;
      utterance.lang = String(opts.lang || (rawVoice && rawVoice.lang) || this._lang);
      utterance.rate = clamp(opts.rate != null ? opts.rate : this._rate, 0.5, 2, 1);
      utterance.pitch = clamp(opts.pitch != null ? opts.pitch : this._pitch, 0.5, 2, 1);
      utterance.volume = clamp(opts.volume != null ? opts.volume : this._volume, 0, 1, 1);
      const finish = () => {
        if (this._browserUtterance === utterance) this._browserUtterance = null;
        this._speaking = false;
      };
      utterance.onend = finish;
      utterance.onerror = finish;
      this._browserUtterance = utterance;
      this._speaking = true;
      synth.speak(utterance);
      return true;
    } catch (e) {
      this._speaking = false;
      return false;
    }
  }

  async speak(text, options = {}) {
    const opts = isObject(options) ? options : {};
    const content = cleanText(text, 300);
    if (!content) return false;
    if (this._provider === 'none') return false;
    if (this._provider === 'openai') {
      try {
        return await this._speakOpenAI(content, opts);
      } catch (err) {
        if (err && err.code === 'aborted') return false;
        // 网络、鉴权、播放失败都静默降级到浏览器语音
      }
      return this._speakBrowser(content, opts);
    }
    return this._speakBrowser(content, opts);
  }

  stop() {
    this._speaking = false;
    if (this._abortCtrl) {
      try { this._abortCtrl.abort(); } catch (e) { /* ignore */ }
      this._abortCtrl = null;
    }
    const synth = this.speechSynthesis;
    try {
      if (synth && typeof synth.cancel === 'function') synth.cancel();
    } catch (e) {
      // ignore
    }
    this._browserUtterance = null;
    const audio = this._activeAudio;
    this._activeAudio = null;
    if (audio) {
      try {
        if (typeof audio.pause === 'function') audio.pause();
        if ('currentTime' in audio) audio.currentTime = 0;
      } catch (e) {
        // ignore
      }
    }
    this._releaseObjectUrl();
  }

  isSpeaking() {
    const synth = this.speechSynthesis;
    if (synth && (synth.speaking === true || synth.pending === true)) return true;
    const audio = this._activeAudio;
    if (audio) {
      if (audio.ended === true) return false;
      if (audio.paused === false) return true;
    }
    return this._speaking === true;
  }

  voiceSettingsSchema() {
    const voices = this.listVoices();
    const fallback = OPENAI_VOICES.map((id) => ({ id, name: id }));
    const voiceOptions = [{ value: '', label: '按角色自动分配' }].concat(
      (voices.length ? voices : fallback).map((voice) => ({ value: voice.id, label: voice.name })),
    );
    return [
      {
        key: 'provider',
        label: '语音来源',
        type: 'select',
        section: 'voice',
        default: 'browser',
        options: [
          { value: 'browser', label: '浏览器语音（本地）' },
          { value: 'openai', label: 'OpenAI TTS' },
          { value: 'none', label: '关闭语音' },
        ],
      },
      {
        key: 'voiceId',
        label: '音色',
        type: 'select',
        section: 'voice',
        default: '',
        options: voiceOptions,
        hint: '不选则按角色稳定自动分配',
      },
      {
        key: 'rate',
        label: '语速',
        type: 'range',
        section: 'voice',
        min: 0.5,
        max: 2,
        step: 0.05,
        default: 1,
      },
      {
        key: 'pitch',
        label: '音高',
        type: 'range',
        section: 'voice',
        min: 0.5,
        max: 2,
        step: 0.05,
        default: 1,
      },
      {
        key: 'volume',
        label: '音量',
        type: 'range',
        section: 'voice',
        min: 0,
        max: 1,
        step: 0.05,
        default: 1,
      },
      {
        key: 'lang',
        label: '语言',
        type: 'select',
        section: 'voice',
        default: 'zh-CN',
        options: [
          { value: 'zh-CN', label: '简体中文' },
          { value: 'zh-TW', label: '繁体中文' },
          { value: 'ja-JP', label: '日语' },
          { value: 'en-US', label: '英语' },
        ],
      },
      {
        key: 'baseUrl',
        label: 'API 地址',
        type: 'text',
        section: 'voice',
        default: DEFAULT_BASE_URL,
        placeholder: 'https://api.openai.com/v1',
        showWhen: { key: 'provider', equals: 'openai' },
      },
      {
        key: 'apiKey',
        label: 'API Key',
        type: 'password',
        section: 'voice',
        default: '',
        showWhen: { key: 'provider', equals: 'openai' },
      },
      {
        key: 'model',
        label: 'TTS 模型',
        type: 'select',
        section: 'voice',
        default: DEFAULT_MODEL,
        options: [
          { value: 'tts-1', label: 'tts-1' },
          { value: 'tts-1-hd', label: 'tts-1-hd' },
        ],
        showWhen: { key: 'provider', equals: 'openai' },
      },
    ];
  }
}
