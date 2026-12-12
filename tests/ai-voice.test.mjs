import test from 'node:test';
import assert from 'node:assert/strict';
import {
  VoiceService,
  OPENAI_VOICES,
} from '../src/ai/voice.js';

const API_KEY = 'sk-voice-secret-xyz';

function audioResponse(byteLength = 8, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    async arrayBuffer() {
      return new ArrayBuffer(byteLength);
    },
    async text() {
      return '';
    },
  };
}

function makeAudioClass(instances) {
  return class FakeAudio {
    constructor(src) {
      this.src = src;
      this.paused = true;
      this.ended = false;
      this.currentTime = 0;
      instances.push(this);
    }

    play() {
      this.paused = false;
      return Promise.resolve();
    }

    pause() {
      this.paused = true;
    }
  };
}

function makeSynth(voices) {
  return {
    speaking: false,
    pending: false,
    cancelled: false,
    spoken: [],
    getVoices() {
      return voices;
    },
    speak(utterance) {
      this.spoken.push(utterance);
      this.speaking = true;
    },
    cancel() {
      this.cancelled = true;
      this.speaking = false;
    },
  };
}

class FakeUtterance {
  constructor(text) {
    this.text = text;
    this.onend = null;
    this.onerror = null;
  }
}

test('没有 speechSynthesis：listVoices 为空，speak 返回 false 而不抛', async () => {
  const service = new VoiceService({
    settings: { voice: { provider: 'browser' } },
    speechSynthesisImpl: null,
    UtteranceImpl: null,
    AudioImpl: null,
  });
  assert.equal(service.provider, 'browser');
  assert.deepEqual(service.listVoices(), []);
  assert.equal(await service.speak('你好'), false);
  assert.equal(await service.speak('   '), false);
  assert.equal(service.isSpeaking(), false);
  service.stop();
});

test('openai：请求体、Bearer 头、ArrayBuffer 播放与 stop', async () => {
  const requests = [];
  const audios = [];
  const service = new VoiceService({
    settings: {
      voice: {
        provider: 'openai',
        baseUrl: 'https://tts.example/v1/',
        apiKey: API_KEY,
        model: 'tts-1',
        voiceId: 'nova',
      },
    },
    fetchImpl: async (url, init) => {
      requests.push({ url, init });
      return audioResponse(16);
    },
    AudioImpl: makeAudioClass(audios),
  });

  assert.equal(service.provider, 'openai');
  assert.equal(await service.speak('收到，我掩护你。', { npcId: 'n1' }), true);
  assert.equal(requests.length, 1);
  assert.equal(requests[0].url, 'https://tts.example/v1/audio/speech');
  assert.equal(requests[0].init.method, 'POST');
  assert.equal(requests[0].init.headers.Authorization, `Bearer ${API_KEY}`);

  const body = JSON.parse(requests[0].init.body);
  assert.equal(body.model, 'tts-1');
  assert.equal(body.voice, 'nova');
  assert.equal(body.input, '收到，我掩护你。');
  assert.equal(body.speed, undefined);

  assert.equal(audios.length, 1);
  assert.ok(audios[0].src instanceof ArrayBuffer, '注入的 Audio 应收到 ArrayBuffer');
  assert.equal(service.isSpeaking(), true);

  service.stop();
  assert.equal(audios[0].paused, true);
  assert.equal(service.isSpeaking(), false);
});

test('openai：同一 npcId 音色稳定，语速进入 speed', async () => {
  const requests = [];
  const audios = [];
  const service = new VoiceService({
    settings: {
      voice: {
        provider: 'openai',
        baseUrl: 'https://tts.example/v1',
        apiKey: API_KEY,
      },
    },
    fetchImpl: async (url, init) => {
      requests.push(JSON.parse(init.body));
      return audioResponse();
    },
    AudioImpl: makeAudioClass(audios),
  });

  assert.equal(service.listVoices().length, OPENAI_VOICES.length);
  assert.equal(await service.speak('一。', { npcId: 'npc-42' }), true);
  assert.equal(await service.speak('二。', { npcId: 'npc-42', rate: 1.5 }), true);
  assert.equal(requests[0].voice, requests[1].voice, '同一角色音色不能漂移');
  assert.equal(requests[1].speed, 1.5);

  assert.equal(await service.speak('三。', { npcId: 'npc-1', voiceId: 'echo' }), true);
  assert.equal(requests[2].voice, 'echo', '显式音色优先');
});

test('openai 失败：401 且无浏览器语音时返回 false', async () => {
  const service = new VoiceService({
    settings: {
      voice: {
        provider: 'openai',
        baseUrl: 'https://tts.example/v1',
        apiKey: API_KEY,
      },
    },
    fetchImpl: async () => ({
      ok: false,
      status: 401,
      async text() {
        return `Incorrect API key provided: ${API_KEY}`;
      },
    }),
    speechSynthesisImpl: null,
    UtteranceImpl: null,
    AudioImpl: null,
  });
  assert.equal(await service.speak('测试'), false);
  assert.equal(service.isSpeaking(), false);
});

test('openai 失败：静默降级到 browser，并保留语速/音量/音色', async () => {
  const voices = [
    { voiceURI: 'v1', name: '本地女声', lang: 'zh-CN', localService: true },
    { voiceURI: 'v2', name: '本地男声', lang: 'zh-CN', localService: true },
  ];
  const synth = makeSynth(voices);
  const service = new VoiceService({
    settings: {
      voice: {
        provider: 'openai',
        baseUrl: 'https://tts.example/v1',
        apiKey: API_KEY,
        rate: 1.2,
        pitch: 0.8,
        volume: 0.6,
        lang: 'zh-CN',
      },
    },
    fetchImpl: async () => ({
      ok: false,
      status: 500,
      async text() {
        return 'server error';
      },
    }),
    speechSynthesisImpl: synth,
    UtteranceImpl: FakeUtterance,
    AudioImpl: null,
  });

  assert.equal(await service.speak('向我靠拢。', { npcId: 'n1' }), true);
  assert.equal(synth.spoken.length, 1);
  const utterance = synth.spoken[0];
  assert.equal(utterance.text, '向我靠拢。');
  assert.equal(utterance.rate, 1.2);
  assert.equal(utterance.pitch, 0.8);
  assert.equal(utterance.volume, 0.6);
  assert.equal(utterance.lang, 'zh-CN');
  assert.ok(utterance.voice && ['v1', 'v2'].includes(utterance.voice.voiceURI));

  service.stop();
  assert.equal(synth.cancelled, true);
  assert.equal(service.isSpeaking(), false);
});

test('openai 超时：无浏览器语音时 false，不卡住调用方', async () => {
  const service = new VoiceService({
    settings: {
      voice: {
        provider: 'openai',
        baseUrl: 'https://tts.example/v1',
        apiKey: API_KEY,
        timeoutMs: 50,
      },
    },
    fetchImpl: () => new Promise(() => {}),
    speechSynthesisImpl: null,
    UtteranceImpl: null,
    AudioImpl: null,
  });
  const started = Date.now();
  assert.equal(await service.speak('超时测试'), false);
  assert.ok(Date.now() - started < 3000);
  assert.equal(service.isSpeaking(), false);
});

test('openai：音频响应缺失时回退 browser 或返回 false', async () => {
  const service = new VoiceService({
    settings: {
      voice: {
        provider: 'openai',
        baseUrl: 'https://tts.example/v1',
        apiKey: API_KEY,
      },
    },
    fetchImpl: async () => ({ ok: true, status: 200 }),
    speechSynthesisImpl: null,
    UtteranceImpl: null,
    AudioImpl: null,
  });
  assert.equal(await service.speak('没有音频'), false);
});

test('browser：listVoices 映射、同一 npcId 音色稳定、onend 收尾', async () => {
  const voices = [
    { voiceURI: 'v1', name: '本地女声', lang: 'zh-CN', localService: true },
    { voiceURI: 'v2', name: '本地男声', lang: 'ja-JP', localService: false },
  ];
  const synth = makeSynth(voices);
  const service = new VoiceService({
    settings: { voice: { provider: 'browser', rate: 1, pitch: 1, volume: 1 } },
    speechSynthesisImpl: synth,
    UtteranceImpl: FakeUtterance,
    AudioImpl: null,
  });

  const listed = service.listVoices();
  assert.deepEqual(listed.map((v) => v.id), ['v1', 'v2']);
  assert.equal(listed[0].local, true);
  assert.equal(listed[1].local, false);
  assert.ok(listed.every((v) => v.provider === 'browser'));

  assert.equal(await service.speak('第一句', { npcId: 'npc-42' }), true);
  const firstVoice = synth.spoken[0].voice.voiceURI;
  synth.speaking = false;
  assert.equal(await service.speak('第二句', { npcId: 'npc-42' }), true);
  assert.equal(synth.spoken[1].voice.voiceURI, firstVoice, '同一 npcId 音色稳定');

  synth.speaking = false;
  synth.spoken[1].onend();
  assert.equal(service.isSpeaking(), false);
});

test('voiceSettingsSchema：provider/音色/语速音高音量/语言/API 字段齐全', () => {
  const service = new VoiceService({
    settings: { voice: { provider: 'openai' } },
    speechSynthesisImpl: null,
  });
  const schema = service.voiceSettingsSchema();
  const byKey = Object.fromEntries(schema.map((field) => [field.key, field]));
  assert.deepEqual(
    byKey.provider.options.map((o) => o.value),
    ['browser', 'openai', 'none'],
  );
  assert.ok(Array.isArray(byKey.voiceId.options) && byKey.voiceId.options.length > 1);
  assert.equal(byKey.rate.min, 0.5);
  assert.equal(byKey.rate.max, 2);
  assert.equal(byKey.pitch.min, 0.5);
  assert.equal(byKey.pitch.max, 2);
  assert.equal(byKey.volume.max, 1);
  assert.equal(byKey.lang.type, 'select');
  for (const key of ['baseUrl', 'apiKey', 'model']) {
    assert.ok(byKey[key], `缺少 ${key} 字段`);
  }
  assert.equal(byKey.provider.default, 'browser');
  assert.ok(schema.every((field) => field.section === 'voice'));
});

test('provider=none：不发请求、不朗读', async () => {
  let called = false;
  const service = new VoiceService({
    settings: { voice: { provider: 'none' } },
    fetchImpl: async () => {
      called = true;
      return audioResponse();
    },
    speechSynthesisImpl: makeSynth([]),
    UtteranceImpl: FakeUtterance,
  });
  assert.equal(service.provider, 'none');
  assert.deepEqual(service.listVoices(), []);
  assert.equal(await service.speak('不该出声'), false);
  assert.equal(called, false);
});
