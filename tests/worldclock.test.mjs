import test from 'node:test';
import assert from 'node:assert/strict';
import {
  makeClock, advanceClock, minutesUntilHour, formatClock, clockText,
  lightingFor, normalizeMinutes, MINUTES_PER_DAY,
} from '../src/worldclock.js';

test('normalizeMinutes 环绕到 0..1439', () => {
  assert.equal(normalizeMinutes(0), 0);
  assert.equal(normalizeMinutes(1440), 0);
  assert.equal(normalizeMinutes(-1), 1439);
  assert.equal(normalizeMinutes(1500), 60);
});

test('advanceClock 跨天递增 day', () => {
  const c = advanceClock(makeClock(1, 23 * 60 + 30), 60);
  assert.equal(c.day, 2);
  assert.equal(c.minutes, 30);
  const back = advanceClock(c, -40);
  assert.equal(back.day, 1);
  assert.equal(back.minutes, 1430);
});

test('minutesUntilHour 从夜里睡到早晨', () => {
  const c = makeClock(1, 22 * 60 + 40);
  // 22:40 → 次日 06:00 = 7h20m
  assert.equal(minutesUntilHour(c, 6), 440);
  // 目标与当前相同：视为再睡一整天
  assert.equal(minutesUntilHour(makeClock(1, 360), 6), MINUTES_PER_DAY);
});

test('formatClock / clockText', () => {
  assert.deepEqual(formatClock(makeClock(3, 6 * 60 + 5)), { day: 3, h: 6, m: 5, hhmm: '06:05' });
  assert.equal(clockText(makeClock(3, 6 * 60 + 5)), '第3天 · 06:05');
});

test('光照：正午比深夜亮，且亮度因子单调在 0..1', () => {
  const night = lightingFor(2 * 60);
  const noon = lightingFor(12 * 60);
  assert.ok(noon.ambient > night.ambient, '正午环境光应高于深夜');
  assert.ok(noon.sun > night.sun, '正午太阳光应高于深夜');
  assert.ok(noon.light > night.light, '正午亮度因子应高于深夜');
  assert.ok(night.light >= 0 && night.light <= 1);
  assert.ok(noon.light >= 0 && noon.light <= 1);
  assert.equal(night.phase, 'deep_night');
  assert.equal(noon.phase, 'day');
});

test('光照：帧间连续，不出现整点跳变', () => {
  let prev = lightingFor(0).light;
  for (let m = 0; m <= 1440; m += 5) {
    const cur = lightingFor(m).light;
    assert.ok(Math.abs(cur - prev) < 0.08, '分钟 ' + m + ' 亮度跳变 ' + (cur - prev));
    prev = cur;
  }
});

test('室内：夜里仍有可读环境光，且天空固定为室内色', () => {
  const inside = lightingFor(2 * 60, { interior: true });
  const outside = lightingFor(2 * 60);
  assert.ok(inside.ambient >= 0.52);
  assert.ok(inside.ambient > outside.ambient);
  assert.ok(inside.light >= 0.42);
  assert.equal(inside.sky, 0x0b0a09);
});
