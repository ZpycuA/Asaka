import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AI_SETTINGS_STORAGE_KEY,
  OpenAICompatibleProvider,
  providerFromSettings,
  parseLooseJson,
} from '../src/ai/providers.js';

const API_KEY = 'sk-test-secret-abc123';

function jsonResponse(body, status = 200) {
  const text = typeof body === 'string' ? body : JSON.stringify(body);
  return {
    ok: status >= 200 && status < 300,
    status,
    async text() {
      return text;
    },
  };
}

function chatResponse(content) {
  return { choices: [{ message: { role: 'assistant', content } }] };
}

test('chat：POST 地址、鉴权、模型与 JSON 模式都正确', async () => {
  const calls = [];
  const provider = new OpenAICompatibleProvider({
    baseUrl: 'https://api.example.com/v1/',
    apiKey: API_KEY,
    model: 'test-model',
    temperature: 0.2,
    maxTokens: 128,
    fetchImpl: async (url, init) => {
      calls.push({ url, init });
      return jsonResponse(chatResponse('你好，队长。'));
    },
  });

  const text = await provider.chat([{ role: 'user', content: '报到' }], { json: true });
  assert.equal(text, '你好，队长。');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://api.example.com/v1/chat/completions');
  assert.equal(calls[0].init.method, 'POST');
  assert.equal(calls[0].init.headers.Authorization, `Bearer ${API_KEY}`);
  assert.equal(calls[0].init.headers['Content-Type'], 'application/json');

  const body = JSON.parse(calls[0].init.body);
  assert.equal(body.model, 'test-model');
  assert.equal(body.temperature, 0.2);
  assert.equal(body.max_tokens, 128);
  assert.deepEqual(body.response_format, { type: 'json_object' });
  assert.deepEqual(body.messages, [{ role: 'user', content: '报到' }]);
});

test('chat：兼容 content 数组格式，且非 JSON 模式不带 response_format', async () => {
  const calls = [];
  const provider = new OpenAICompatibleProvider({
    apiKey: API_KEY,
    fetchImpl: async (url, init) => {
      calls.push({ url, init });
      return jsonResponse(chatResponse([
        { type: 'text', text: '第一段' },
        { type: 'text', text: '，第二段' },
      ]));
    },
  });
  const text = await provider.chat([{ role: 'user', content: '讲两句' }]);
  assert.equal(text, '第一段，第二段');
  const body = JSON.parse(calls[0].init.body);
  assert.equal(body.response_format, undefined);
});

test('chat：超时由 AbortController 结束，错误不泄漏 apiKey', async () => {
  const provider = new OpenAICompatibleProvider({
    apiKey: API_KEY,
    timeoutMs: 50,
    fetchImpl: () => new Promise(() => {}),
  });
  const started = Date.now();
  await assert.rejects(
    provider.chat([{ role: 'user', content: '超时测试' }]),
    (err) => {
      assert.equal(err.code, 'timeout');
      assert.match(err.message, /超时/);
      assert.ok(!err.message.includes(API_KEY));
      assert.ok(!String(err.stack).includes(API_KEY));
      return true;
    },
  );
  assert.ok(Date.now() - started < 3000, '超时不应拖住调用方');
});

test('chat：401 错误带状态码，响应体里的 key 会被脱敏', async () => {
  const provider = new OpenAICompatibleProvider({
    apiKey: API_KEY,
    fetchImpl: async () => jsonResponse(
      { error: { message: `Incorrect API key provided: ${API_KEY}` } },
      401,
    ),
  });
  await assert.rejects(
    provider.chat([{ role: 'user', content: 'x' }]),
    (err) => {
      assert.equal(err.code, 'http');
      assert.equal(err.status, 401);
      assert.match(err.message, /HTTP 401/);
      assert.ok(!err.message.includes(API_KEY), '错误信息不能包含 apiKey');
      return true;
    },
  );
});

test('chat：非 JSON 响应与空响应都失败但可诊断', async () => {
  const broken = new OpenAICompatibleProvider({
    apiKey: API_KEY,
    fetchImpl: async () => jsonResponse('<html>gateway error</html>'),
  });
  await assert.rejects(
    broken.chat([{ role: 'user', content: 'x' }]),
    (err) => {
      assert.equal(err.code, 'parse');
      assert.match(err.message, /JSON/);
      assert.ok(!err.message.includes(API_KEY));
      return true;
    },
  );

  const empty = new OpenAICompatibleProvider({
    apiKey: API_KEY,
    fetchImpl: async () => jsonResponse(''),
  });
  await assert.rejects(empty.chat([{ role: 'user', content: 'x' }]), /为空/);
});

test('chat：网络异常信息也会脱敏', async () => {
  const provider = new OpenAICompatibleProvider({
    apiKey: API_KEY,
    fetchImpl: async () => {
      throw new Error(`connect failed with ${API_KEY}`);
    },
  });
  await assert.rejects(
    provider.chat([{ role: 'user', content: 'x' }]),
    (err) => {
      assert.equal(err.code, 'network');
      assert.ok(!err.message.includes(API_KEY));
      return true;
    },
  );
});

test('chat：外部 signal 已取消时立即失败', async () => {
  const provider = new OpenAICompatibleProvider({
    apiKey: API_KEY,
    fetchImpl: async () => jsonResponse(chatResponse('不会到这里')),
  });
  const ctrl = new AbortController();
  ctrl.abort();
  await assert.rejects(
    provider.chat([{ role: 'user', content: 'x' }], { signal: ctrl.signal }),
    (err) => {
      assert.equal(err.code, 'aborted');
      assert.match(err.message, /取消/);
      return true;
    },
  );
});

test('listModels：成功归一化，失败返回空数组', async () => {
  const ok = new OpenAICompatibleProvider({
    apiKey: API_KEY,
    fetchImpl: async () => jsonResponse({
      data: [
        { id: 'gpt-x', object: 'model', owned_by: 'openai' },
        'local-model',
      ],
    }),
  });
  const models = await ok.listModels();
  assert.deepEqual(models.map((m) => m.id), ['gpt-x', 'local-model']);
  assert.equal(models[0].ownedBy, 'openai');

  const httpFail = new OpenAICompatibleProvider({
    apiKey: API_KEY,
    fetchImpl: async () => jsonResponse({ error: 'nope' }, 500),
  });
  assert.deepEqual(await httpFail.listModels(), []);

  const networkFail = new OpenAICompatibleProvider({
    apiKey: API_KEY,
    fetchImpl: async () => {
      throw new Error('offline');
    },
  });
  assert.deepEqual(await networkFail.listModels(), []);
});

test('providerFromSettings：嵌套配置、关闭开关、本地无 key 服务', () => {
  const nested = providerFromSettings({
    api: { baseUrl: 'https://api.example.com/v1/', apiKey: API_KEY, model: 'm1' },
  });
  assert.ok(nested instanceof OpenAICompatibleProvider);
  assert.equal(nested.baseUrl, 'https://api.example.com/v1');
  assert.equal(nested.model, 'm1');

  assert.equal(providerFromSettings({ enabled: false, apiKey: API_KEY }), null);
  assert.equal(providerFromSettings({ provider: 'local', apiKey: API_KEY }), null);
  assert.equal(providerFromSettings({ apiKey: API_KEY }).baseUrl, 'https://api.openai.com/v1');

  const local = providerFromSettings({ api: { baseUrl: 'http://127.0.0.1:11434/v1' } });
  assert.ok(local);
  assert.equal(local.apiKey, '');
});

test('providerFromSettings：空设置时读取 localStorage 的固定键', () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const stored = {
    [AI_SETTINGS_STORAGE_KEY]: JSON.stringify({
      baseUrl: 'https://stored.example/v1',
      apiKey: API_KEY,
      model: 'stored-model',
    }),
  };
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    writable: true,
    value: {
      getItem(key) {
        return stored[key] == null ? null : stored[key];
      },
    },
  });
  try {
    const provider = providerFromSettings();
    assert.ok(provider);
    assert.equal(provider.baseUrl, 'https://stored.example/v1');
    assert.equal(provider.model, 'stored-model');
  } finally {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else delete globalThis.localStorage;
  }
});

test('parseLooseJson：能从围栏/夹带说明的文本里取出 JSON', () => {
  assert.deepEqual(parseLooseJson('{"a":1}'), { a: 1 });
  assert.deepEqual(parseLooseJson('```json\n{"a":2}\n```'), { a: 2 });
  assert.deepEqual(parseLooseJson('先说明一下 {"a":3} 后面是废话'), { a: 3 });
  assert.deepEqual(parseLooseJson('[{"a":4}]'), [{ a: 4 }]);
  assert.equal(parseLooseJson('完全不是 JSON'), null);
  assert.equal(parseLooseJson(null), null);
});
