import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ballisticPath, timeOfFlight, dropAtRange,
} from '../src/ballistics.js';

test('弹道采样从枪口出发，终点与飞行时间/落差一致', () => {
  const start = { x: 0, y: 1.5, z: 0 };
  const dir = { x: 0, y: 0, z: 1 };
  const v0 = 940, bc = 0.304, dist = 300;
  const T = timeOfFlight(v0, bc, dist);
  const pts = ballisticPath(start, dir, v0, bc, T, 24);
  assert.equal(pts.length, 25);
  assert.equal(pts[0].x, 0);
  assert.equal(pts[0].y, 1.5);
  assert.equal(pts[0].z, 0);
  const end = pts[pts.length - 1];
  // 水平方向应到达约 300m（阻力模型与 timeOfFlight 同源）。
  assert.ok(Math.abs(end.z - dist) < 6, '终点水平距离应接近 300m，实际 ' + end.z);
  // 垂直方向应下坠约 dropAtRange；允许积分误差。
  const drop = 1.5 - end.y;
  const want = dropAtRange(v0, bc, dist);
  assert.ok(Math.abs(drop - want) < 0.12, '落差应接近解析值 ' + want + '，实际 ' + drop);
  assert.ok(drop > 0.3, '300m 必须有可见下坠');
});

test('弹道采样是向上凸的弧线，不是直线', () => {
  const start = { x: 0, y: 2, z: 0 };
  const T = 0.5;
  const pts = ballisticPath(start, { x: 0, y: 0, z: 1 }, 750, 0.3, T, 20);
  const mid = pts[Math.floor(pts.length / 2)];
  const chordY = start.y + (pts[pts.length - 1].y - start.y) * 0.5;
  assert.ok(mid.y > chordY + 0.05, '中途应高于枪口—终点弦线');
});

test('零时长/零方向不会抛异常', () => {
  const pts = ballisticPath({ x: 1, y: 2, z: 3 }, { x: 0, y: 0, z: 0 }, 0, 0, 0, 4);
  assert.ok(Array.isArray(pts) && pts.length === 5);
  assert.equal(pts[0].x, 1);
  assert.equal(pts[0].z, 3);
  assert.ok(Math.abs(pts[4].y - 2) < 1e-4, '极短时长的下坠应可忽略');
});
