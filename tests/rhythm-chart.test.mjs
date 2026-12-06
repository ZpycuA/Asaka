import test from 'node:test';
import assert from 'node:assert/strict';
import {
  generateChart, judgeDelta, accuracyOf, gradeOf, JUDGE, LANE_COUNT,
} from '../src/story/rhythm-chart.js';

test('谱面：同 seed 可复现，音符按时间排序且在轨道内', () => {
  const a = generateChart({ character: 'kate', duration: 60, seed: 42 });
  const b = generateChart({ character: 'kate', duration: 60, seed: 42 });
  assert.deepEqual(a.notes, b.notes);
  assert.equal(a.lanes, LANE_COUNT);
  assert.ok(a.notes.length > 30, '60 秒至少有 30 个音符');
  let last = -1;
  for (const n of a.notes) {
    assert.ok(n.lane >= 0 && n.lane < a.lanes);
    assert.ok(n.time >= last - 0.001, '音符必须按时间排序');
    assert.ok(n.time >= a.leadIn - 0.01);
    assert.ok(n.time <= a.duration);
    assert.ok(n.type === 'tap' || n.type === 'hold');
    assert.ok(n.tier >= 0 && n.tier <= 2, '每个音符必须有 0/1/2 难度层');
    if (n.type === 'hold') assert.ok(n.hold > 0);
    last = n.time;
  }
});

test('谱面：不同角色/seed 生成不同谱面，但都限制在时长内', () => {
  const k = generateChart({ character: 'kate', duration: 45, seed: 1 });
  const l = generateChart({ character: 'lingna', duration: 45, seed: 1 });
  const l2 = generateChart({ character: 'lingna', duration: 45, seed: 2 });
  assert.notEqual(k.bpm, l.bpm);
  assert.notDeepEqual(l.notes, l2.notes);
  for (const n of l.notes) assert.ok(n.time <= l.duration);
});

test('判定窗口：perfect/excellent/good/miss 边界', () => {
  assert.equal(judgeDelta(0).grade, 'perfect');
  assert.equal(judgeDelta(JUDGE.perfect + 1).grade, 'excellent');
  assert.equal(judgeDelta(JUDGE.excellent + 1).grade, 'good');
  assert.equal(judgeDelta(JUDGE.good + 1).grade, 'miss');
  assert.equal(judgeDelta(-(JUDGE.perfect + 1)).early, true);
  assert.equal(judgeDelta(JUDGE.perfect + 1).early, false);
});

test('准确率/评级', () => {
  assert.equal(accuracyOf({ perfect: 10, excellent: 0, good: 0, miss: 0 }), 100);
  const acc = accuracyOf({ perfect: 5, excellent: 5, good: 0, miss: 0 });
  assert.ok(acc > 80 && acc < 90);
  assert.equal(gradeOf(100), 'S');
  assert.equal(gradeOf(80), 'C');
});
