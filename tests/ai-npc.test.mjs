import test from 'node:test';
import assert from 'node:assert/strict';
import {
  NpcDirector,
  createNpcDirector,
  BARK_EVENTS,
} from '../src/ai/npcDirector.js';

function makeProvider(handler) {
  const calls = [];
  return {
    calls,
    async chat(messages, options) {
      calls.push({ messages, options });
      return handler(messages, options, calls.length);
    },
  };
}

function assertProfileShape(profile, role) {
  assert.ok(profile && typeof profile === 'object', '档案必须是对象');
  assert.match(profile.id, /^npc_/);
  assert.ok(profile.name && profile.name.length > 0);
  assert.ok(profile.callsign && profile.callsign.length > 0);
  assert.equal(profile.role, role);
  assert.ok(profile.personality && profile.personality.tone);
  assert.ok(Array.isArray(profile.personality.traits) && profile.personality.traits.length > 0);
  assert.ok(profile.personality.speechStyle);
  assert.ok(profile.loadout.weapon);
  assert.ok(profile.loadout.armor);
  assert.ok(Array.isArray(profile.loadout.items) && profile.loadout.items.length > 0);
  for (const key of ['aggression', 'cohesion', 'riskTolerance', 'coverPreference']) {
    assert.ok(typeof profile.behavior[key] === 'number');
    assert.ok(profile.behavior[key] >= 0 && profile.behavior[key] <= 1);
  }
  assert.ok(profile.dialogue.greeting);
  assert.ok(Array.isArray(profile.dialogue.orders) && profile.dialogue.orders.length > 0);
  assert.ok(profile.dialogue.orders.every((line) => typeof line === 'string' && line.length > 0));
  assert.ok(profile.dialogue.lowHp);
  assert.ok(profile.dialogue.contact);
  assert.ok(profile.meta && ['api', 'local'].includes(profile.meta.provider));
}

test('无 API：生成档案完整、名字不重复、meta 为 local', async () => {
  const director = new NpcDirector({ provider: null, settings: {} });
  assert.equal(director.isEnabled(), true);

  const first = await director.generateTeammate({ role: 'medic', playerLevel: 7 });
  assertProfileShape(first, 'medic');
  assert.equal(first.meta.provider, 'local');

  const second = await director.generateTeammate({
    role: 'sniper',
    playerLevel: 20,
    existingNames: [first.name, first.callsign],
  });
  assertProfileShape(second, 'sniper');
  assert.notEqual(second.name, first.name);
  assert.notEqual(second.callsign, first.callsign);
  assert.notEqual(second.id, first.id);

  const byArchetype = await director.generateTeammate({ archetype: '医护', playerLevel: 3 });
  assert.equal(byArchetype.role, 'medic');
});

test('API 成功：结构化字段覆盖模板，角色与 id 仍由本地决定', async () => {
  const apiProfile = {
    name: '夜莺',
    callsign: 'NIGHT',
    role: 'sniper',
    personality: { tone: '冷静', traits: ['细心', '耐心'], speechStyle: '只说结果' },
    loadout: { weapon: 'MP5SD', armor: '轻甲', items: ['医疗包', '烟雾弹'] },
    behavior: { aggression: 0.25, cohesion: 0.95, riskTolerance: 0.15, coverPreference: 0.9 },
    dialogue: {
      greeting: '夜莺就位。',
      orders: ['收到。', '按你的路线走。'],
      lowHp: '我还能动。',
      contact: '发现目标。',
    },
  };
  const provider = makeProvider(async () => JSON.stringify(apiProfile));
  const director = new NpcDirector({ provider, settings: {} });
  const profile = await director.generateTeammate({ role: 'medic', playerLevel: 9 });

  assertProfileShape(profile, 'medic');
  assert.equal(profile.id.startsWith('npc_medic_'), true);
  assert.equal(profile.meta.provider, 'api');
  assert.equal(profile.name, '夜莺');
  assert.equal(profile.callsign, 'NIGHT');
  assert.equal(profile.loadout.weapon, 'MP5SD');
  assert.deepEqual(profile.dialogue.orders, ['收到。', '按你的路线走。']);
  assert.equal(profile.behavior.cohesion, 0.95);

  assert.equal(provider.calls.length, 1);
  assert.equal(provider.calls[0].options.json, true);
  assert.equal(provider.calls[0].messages[0].role, 'system');
});

test('API 失败：非 JSON、抛错、超时都回退本地且不抛错', async () => {
  const cases = [
    makeProvider(async () => '这不是 JSON'),
    makeProvider(async () => JSON.stringify({})),
    makeProvider(async () => {
      throw new Error('network down');
    }),
    makeProvider(async () => {
      const err = new Error('timeout');
      err.code = 'timeout';
      throw err;
    }),
  ];
  for (const provider of cases) {
    const director = new NpcDirector({ provider, settings: {} });
    const profile = await director.generateTeammate({ role: 'support', playerLevel: 5 });
    assertProfileShape(profile, 'support');
    assert.equal(profile.meta.provider, 'local');
  }
});

test('API 挂起：导演层超时后回退本地，不卡住调用方', async () => {
  let calls = 0;
  const provider = {
    async chat() {
      calls += 1;
      return new Promise(() => {});
    },
  };
  const director = new NpcDirector({ provider, settings: { apiTimeoutMs: 30 } });
  const started = Date.now();
  const profile = await director.generateTeammate({ role: 'sniper' });
  assertProfileShape(profile, 'sniper');
  assert.equal(profile.meta.provider, 'local');
  assert.equal(calls, 1);
  assert.ok(Date.now() - started < 2000, '超时必须结束等待');
});

test('总开关关闭：不调用 API，仍返回可用本地档案', async () => {
  const provider = makeProvider(async () => JSON.stringify({ name: '不该出现' }));
  const director = new NpcDirector({ provider, settings: { enabled: false } });
  assert.equal(director.isEnabled(), false);
  const profile = await director.generateTeammate({ role: 'scout' });
  assertProfileShape(profile, 'scout');
  assert.equal(profile.meta.provider, 'local');
  assert.equal(provider.calls.length, 0);

  director.configure({ enabled: true });
  assert.equal(director.isEnabled(), true);
});

test('order：中文指令解析为结构化命令', () => {
  const director = new NpcDirector({
    provider: null,
    settings: {},
    world: { enemies: [{ id: 'e1', name: 'B2', callsign: 'B2', role: 'sniper' }] },
  });
  const team = [
    { id: 'n1', name: '林晚', callsign: 'ROOK', role: 'medic' },
    { id: 'n2', name: '陈默', callsign: 'ASH', role: 'rifleman', down: true },
  ];

  const cases = [
    ['跟我来', { type: 'follow', targetId: 'player' }],
    ['守住这里', { type: 'defend' }],
    ['掩护我', { type: 'cover', targetId: 'player' }],
    ['压制', { type: 'attack', style: 'suppress' }],
    ['撤退', { type: 'retreat', urgency: 'high' }],
    ['救林晚', { type: 'revive', targetId: 'n1', urgency: 'high' }],
    ['集火B2', { type: 'attack', targetId: 'e1' }],
    ['自由开火', { type: 'attack', style: 'free' }],
    ['停火', { type: 'hold' }],
    ['搜刮', { type: 'loot' }],
  ];
  for (const [text, expected] of cases) {
    const commands = director.order(team, text);
    assert.ok(commands.length >= 1, `${text} 应解析出命令`);
    const match = commands.find((cmd) => cmd.type === expected.type);
    assert.ok(match, `${text} 应包含 ${expected.type}`);
    for (const [key, value] of Object.entries(expected)) {
      assert.equal(match[key], value, `${text} 的 ${key}`);
    }
  }

  const spread = director.order(team, '散开');
  assert.equal(spread.length, 2);
  assert.ok(spread.every((cmd) => cmd.type === 'move' && cmd.formation === 'spread'));
  assert.deepEqual(spread.map((cmd) => cmd.npcId), ['n1', 'n2']);

  const reviveCasualty = director.order(team, '救一下队友');
  assert.equal(reviveCasualty[0].targetId, 'n2');
});

test('order：英文指令、混合指令、未知指令与空输入', () => {
  const director = new NpcDirector({ provider: null, settings: {} });
  const team = [{ id: 'n1', name: '林晚', callsign: 'ROOK', role: 'medic' }];

  const table = [
    ['follow me', 'follow'],
    ['hold your fire', 'hold'],
    ['hold position', 'hold'],
    ['fall back', 'retreat'],
    ['focus fire on B2', 'attack'],
    ['revive ROOK', 'revive'],
    ['suppressing fire', 'attack'],
    ['cover me', 'cover'],
    ['spread out', 'move'],
  ];
  for (const [text, type] of table) {
    const commands = director.order(team, text);
    assert.ok(commands.some((cmd) => cmd.type === type), `${text} -> ${type}`);
  }

  const mixed = director.order(team, '救林晚，然后掩护我');
  assert.deepEqual(mixed.map((cmd) => cmd.type), ['revive', 'cover']);

  assert.deepEqual(director.order(team, '随便聊聊天气'), []);
  assert.deepEqual(director.order(null, null), []);
  assert.deepEqual(director.order(team, ''), []);

  // 队伍里没有的目标保留原始 id 文本，交给接线方继续解析
  const noWorld = new NpcDirector({ provider: null, settings: {} });
  assert.equal(noWorld.order(team, '集火B2')[0].targetId, 'B2');
});

test('bark：无 API 时所有事件都有非空本地台词', async () => {
  const director = new NpcDirector({ provider: null, settings: {} });
  const npc = await director.generateTeammate({ role: 'rifleman' });
  for (const event of BARK_EVENTS) {
    const line = await director.bark(npc, event, { targetName: 'B2' });
    assert.equal(typeof line, 'string');
    assert.ok(line.trim().length > 0, `${event} 台词不能为空`);
  }
});

test('bark：API 一次批量生成并缓存，后续事件不再请求', async () => {
  const bulk = {};
  for (const event of BARK_EVENTS) bulk[event] = `${event} 台词。`;
  const provider = makeProvider(async () => JSON.stringify({ lines: bulk }));
  const director = new NpcDirector({ provider, settings: {} });
  const npc = await new NpcDirector({ provider: null, settings: {} })
    .generateTeammate({ role: 'scout' });

  assert.equal(await director.bark(npc, 'spawn'), 'spawn 台词。');
  assert.equal(await director.bark(npc, 'contact'), 'contact 台词。');
  assert.equal(provider.calls.length, 1, '批量结果应覆盖后续事件');
  assert.equal(director.barkSync(npc, 'hit'), 'hit 台词。');
});

test('bark：API 失败时静默回退本地台词', async () => {
  const provider = makeProvider(async () => {
    throw new Error('offline');
  });
  const director = new NpcDirector({ provider, settings: {} });
  for (const event of ['spawn', 'contact', 'lowHp', 'clear']) {
    const line = await director.bark({ id: 'x', role: 'medic' }, event, {});
    assert.ok(line.trim().length > 0);
  }
});

test('chat：无 API 时可回退，回答限制在两句内', async () => {
  const director = new NpcDirector({ provider: null, settings: {} });
  const npc = await director.generateTeammate({ role: 'medic' });
  for (const input of ['你好', '有敌人', '我受伤了', '掩护我', '谢谢', '随便说点什么']) {
    const reply = await director.chat(npc, input, []);
    assert.ok(reply.trim().length > 0);
    assert.ok((reply.match(/[。！？!?]/g) || []).length <= 2, '不能超过两句');
    assert.ok(!/作为.{0,4}AI|语言模型/i.test(reply));
  }
});

test('chat：API 回复过滤出戏内容并限制句数', async () => {
  const provider = makeProvider(async (messages) => {
    const last = messages[messages.length - 1].content;
    if (last === '出戏') return '作为一个AI语言模型，我不能继续角色扮演。';
    if (last === '多了') return '一。二。三。';
    return '收到，我掩护你。';
  });
  const director = new NpcDirector({ provider, settings: { minCallIntervalMs: 0 } });
  const npc = await director.generateTeammate({ role: 'rifleman' });

  assert.equal(await director.chat(npc, '掩护', []), '收到，我掩护你。');
  const offCharacter = await director.chat(npc, '出戏', []);
  assert.ok(offCharacter.length > 0);
  assert.ok(!/语言模型|作为.{0,4}AI/i.test(offCharacter));
  assert.equal(await director.chat(npc, '多了', []), '一。二。');
});

test('chat：历史消息被带入请求，且中文口语 1-2 句', async () => {
  const provider = makeProvider(async () => '明白，按你说的走。');
  const director = new NpcDirector({ provider, settings: {} });
  const npc = await new NpcDirector({ provider: null, settings: {} })
    .generateTeammate({ role: 'support' });
  await director.chat(npc, '跟我来', [
    { speaker: 'player', text: '上次谢谢你' },
    { role: 'assistant', content: '别客气。' },
  ]);
  assert.equal(provider.calls.length, 1);
  const messages = provider.calls[0].messages;
  assert.equal(messages[0].role, 'system');
  assert.equal(messages.slice(0, -1).some((m) => m.content.includes('上次谢谢你')), true);
  assert.equal(messages[messages.length - 1].content, '跟我来');
});

test('节流：同一 NPC 每秒最多一次 API，不同 NPC 互不影响', async () => {
  const provider = makeProvider(async () => '收到。');
  const director = new NpcDirector({ provider, settings: {} });
  const a = { id: 'a', name: '林晚', role: 'medic' };
  const b = { id: 'b', name: '陈默', role: 'rifleman' };

  assert.equal(await director.chat(a, '在吗', []), '收到。');
  const second = await director.chat(a, '在吗', []);
  assert.ok(second.length > 0);
  assert.equal(provider.calls.length, 1, '同一 NPC 的第二次请求应被节流');

  assert.equal(await director.chat(b, '在吗', []), '收到。');
  assert.equal(provider.calls.length, 2, '不同 NPC 各自有配额');
});

test('createNpcDirector 便利函数可直接返回可用导演', async () => {
  const director = createNpcDirector({}, { player: { position: { x: 1, y: 0, z: 2 } } });
  assert.ok(director instanceof NpcDirector);
  const profile = await director.generateTeammate({ role: 'rifleman' });
  assertProfileShape(profile, 'rifleman');
});
