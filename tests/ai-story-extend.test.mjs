import test from 'node:test';
import assert from 'node:assert/strict';
import {
  NpcDirector, NPC_ACTIONS, NPC_EXPRESSIONS, AI_GENERATED_WARNING,
} from '../src/ai/npcDirector.js';

function localDirector(settings = {}) {
  return new NpcDirector({ settings: { mode: 'off', ...settings } });
}

test('AI 队友初始提示词包含剧情参数与玩家自定义提示', async () => {
  const d = localDirector({ initialPrompt: '称呼玩家为队长' });
  const profile = await d.generateTeammate({
    role: 'medic',
    scene: { chapterId: 'asaka.bank', playerLevel: 7, affection: { kate: 3 } },
  });
  assert.ok(profile.systemPrompt && profile.systemPrompt.includes('asaka.bank'));
  assert.ok(profile.systemPrompt.includes('称呼玩家为队长'));
  assert.equal(profile.meta.promptVersion, 1);
  assert.ok(profile.dialogue && profile.dialogue.greeting);
});

test('剧情延展：本地模板只在有信号时给台词，动作/表情在白名单内', async () => {
  const d = localDirector();
  const lowHp = await d.extendStory({
    scene: { speaker: '凯特', playerHp: 28 },
    recentEvents: ['玩家受伤：胸口'],
  });
  assert.ok(lowHp.lines.length >= 1);
  for (const l of lowHp.lines) {
    assert.ok(NPC_ACTIONS.includes(l.action));
    assert.ok(NPC_EXPRESSIONS.includes(l.expression));
  }
  const noSignal = await d.extendStory({
    scene: { speaker: '凯特', playerHp: 100 },
    recentEvents: [],
  });
  assert.equal(noSignal.lines.length, 0, '没有信号时不应硬编造延长台词');
});

test('剧情延展：章节禁用时直接返回空', async () => {
  const d = localDirector();
  const res = await d.extendStory({ scene: { speaker: '凯特', forbidden: true }, recentEvents: ['击杀'] });
  assert.deepEqual(res.lines, []);
});

test('对话回复：无 API 时也返回台词，并带动作/表情元数据', async () => {
  const d = localDirector();
  const profile = await d.generateTeammate({ role: 'rifleman' });
  const reply = await d.generateReply({
    npc: profile,
    playerText: '你还撑得住吗？',
    scene: { speaker: profile.name, playerHp: 35 },
    recentEvents: ['玩家受伤'],
  });
  assert.ok(reply && reply.text);
  assert.ok(NPC_ACTIONS.includes(reply.action));
  assert.ok(NPC_EXPRESSIONS.includes(reply.expression));
  assert.equal(reply.meta.provider, 'local');
});

test('AI 警告文案固定，不随设置变化', () => {
  assert.equal(AI_GENERATED_WARNING, '未经审核的 AI 生成内容');
});
