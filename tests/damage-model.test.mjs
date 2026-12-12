import test from 'node:test';
import assert from 'node:assert/strict';
import { PART_MAX_HP, FIST_DEF, WOUND_ENERGY_THRESHOLD } from '../src/combat-constants.js';

test('空手重拳不应一拳打穿无盔头部', () => {
  assert.ok(FIST_DEF.damage < PART_MAX_HP.head, '80J 拳 < 90J 头部耐久');
});

test('头部/胸腔/腹腔耐久足以支撑部位伤害模型', () => {
  assert.equal(PART_MAX_HP.head, 90);
  assert.ok(PART_MAX_HP.thorax > PART_MAX_HP.head);
  assert.ok(PART_MAX_HP.abdomen > 0);
});

test('伤口等级阈值保持递增，避免同一能量重复计级', () => {
  for (let i = 1; i < WOUND_ENERGY_THRESHOLD.length; i++) {
    assert.ok(WOUND_ENERGY_THRESHOLD[i] > WOUND_ENERGY_THRESHOLD[i - 1]);
  }
});
