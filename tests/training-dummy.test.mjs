import test from 'node:test';
import assert from 'node:assert/strict';
import { AISystem } from '../src/ai.js';

test('训练人偶不会被激光/反光/击倒状态带跑', () => {
  const calls = [];
  const enemy = {
    alive: true,
    trainingDummy: true,
    body: {
      position: { x: 0, y: 0, z: 0 },
      velocity: { x: 3, z: 3 },
    },
    status: { isDowned: () => false },
    home: { x: 0, z: 0 },
    prone: false,
    isCrouching: true,
    _glintDodgeUntil: 999,
    _knockdownUntil: 999,
    _hitFlinch: 0.25,
    state: 'combat',
    awareness: 1,
    targetEntity: { alive: true },
    targetPos: { x: 1, z: 1 },
  };
  const world = {
    time: 10,
    training: { dummyMoveMode: 'still' },
    player: { body: { position: { x: 0, z: 5 } } },
    mapSpec: { size: 120 },
    _setProne() { calls.push('prone'); },
  };

  AISystem.update(world, enemy, 0.1);

  assert.equal(enemy._glintDodgeUntil, 0, '反光闪避必须被清掉');
  assert.equal(enemy._knockdownUntil, 0, '击倒必须被清掉');
  assert.equal(enemy._hitFlinch, 0, '受击后仰必须被清掉');
  assert.equal(enemy.isCrouching, false, '不应蹲下');
  assert.equal(enemy.state, 'patrol', '不应进入战斗');
  assert.equal(enemy.awareness, 0, '不应有警戒');
  assert.equal(enemy.targetEntity, null, '不应锁玩家');
  assert.equal(enemy.body.velocity.x, 0);
  assert.equal(enemy.body.velocity.z, 0);
  assert.equal(calls.length, 0, '不应调用 _setProne');
});

test('训练人偶静止模式回到出生点，不追玩家', () => {
  const enemy = {
    alive: true,
    trainingDummy: true,
    body: { position: { x: 4, y: 0, z: 0 }, velocity: { x: 0, z: 0 } },
    status: { isDowned: () => false },
    home: { x: 0, z: 0 },
    prone: false,
    isCrouching: false,
    _glintDodgeUntil: 0,
    _knockdownUntil: 0,
    _hitFlinch: 0,
    state: 'patrol',
    awareness: 0,
  };
  const world = {
    time: 10,
    training: { dummyMoveMode: 'still' },
    player: { body: { position: { x: 20, z: 20 } } },
    mapSpec: { size: 120 },
    _setProne() {},
  };

  AISystem.update(world, enemy, 0.1);

  assert.ok(enemy.body.position.x < 4, '应向出生点回位');
  assert.ok(enemy.body.position.x >= 0, '不应越过出生点');
  assert.equal(enemy.body.position.z, 0, '不应横向追玩家');
});
