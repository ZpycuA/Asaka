import test from 'node:test';
import assert from 'node:assert/strict';
import { AISystem } from '../src/ai.js';

test('AI 仲裁补丁已挂到 AISystem 上', () => {
  for (const k of ['_glintMove', '_combatMove', '_combat', '_limitEngagement', '_considerSelfAid', '_allyAvoidPlayerLine', '_setCrouch']) {
    assert.equal(typeof AISystem[k], 'function', k + ' 应该是函数');
  }
});

test('队友让枪线只提交一次固定点，且有冷却', () => {
  const moves = [];
  const world = {
    time: 10,
    player: { body: { position: { x: 0, y: 0, z: 0 } }, ads: true, holdingBreath: false, angle: 0 },
    _aiMoveTo: (...args) => moves.push(args),
  };
  const ally = {
    alive: true,
    body: { position: { x: 2, y: 0, z: 0 } },
    spec: { speed: 4.8 },
    targetEntity: null,
  };
  assert.equal(AISystem._allyAvoidPlayerLine(world, ally, 0.016), true);
  assert.equal(moves.length, 1);
  const first = ally._avoidLinePoint;
  assert.ok(first && Math.abs(first.z) > 2.5, '应横移出玩家枪线');
  // 同一秒内继续调用：移动同一个点，不重新选边。
  world.time = 10.4;
  assert.equal(AISystem._allyAvoidPlayerLine(world, ally, 0.016), true);
  assert.deepEqual(ally._avoidLinePoint, first);
  // 冷却期内不再触发。
  world.time = 12.5;
  assert.equal(AISystem._allyAvoidPlayerLine(world, ally, 0.016), false);
  assert.equal(moves.length, 2);
});

test('队友有可见敌人时不让枪线，优先交火', () => {
  const world = {
    time: 20,
    player: { body: { position: { x: 0, y: 0, z: 0 } }, ads: true, angle: 0 },
    _aiMoveTo: () => { throw new Error('不应该移动'); },
  };
  const ally = {
    alive: true,
    body: { position: { x: 2, y: 0, z: 0 } },
    spec: { speed: 4.8 },
    targetEntity: { alive: true, body: { position: { x: 2, y: 0, z: 10 } } },
  };
  const oldLos = AISystem._checkLOS;
  AISystem._checkLOS = () => true;
  try {
    assert.equal(AISystem._allyAvoidPlayerLine(world, ally, 0.016), false);
  } finally {
    AISystem._checkLOS = oldLos;
  }
});
