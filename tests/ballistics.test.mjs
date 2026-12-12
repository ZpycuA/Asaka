import test from 'node:test';
import assert from 'node:assert/strict';
import {
  kineticEnergy, velocityAtRange, timeOfFlight, dropAtRange,
  dragK, ballisticCard, recoilEnergy, muzzleVelocityForBarrel,
} from '../src/ballistics.js';

test('枪口动能与现实量级一致', () => {
  // 5.56 M855：4.0g @ 940m/s ≈ 1.77kJ
  const e556 = kineticEnergy(4.0, 940);
  assert.ok(e556 > 1700 && e556 < 1820, '5.56 动能约 1.77kJ，实际 ' + e556);
  // 12.7×99：42g @ 900m/s ≈ 17kJ
  const e127 = kineticEnergy(42, 900);
  assert.ok(e127 > 16000 && e127 < 17500, '12.7 动能约 17kJ，实际 ' + e127);
});

test('存速与落差随距离单调增加', () => {
  const v100 = velocityAtRange(940, 0.304, 100);
  const v300 = velocityAtRange(940, 0.304, 300);
  assert.ok(v100 < 940 && v300 < v100, '存速必须单调下降');
  const d100 = dropAtRange(940, 0.304, 100);
  const d300 = dropAtRange(940, 0.304, 300);
  assert.ok(d100 > 0.02 && d100 < 0.12, '100m 落差约几厘米，实际 ' + d100);
  assert.ok(d300 > 0.4 && d300 < 1.2, '300m 落差约 0.6~0.9m，实际 ' + d300);
});

test('弹道系数越大，同距离存速越高', () => {
  const low = velocityAtRange(830, 0.275, 300);
  const high = velocityAtRange(830, 0.395, 300);
  assert.ok(high > low, '高 BC 弹存速应更高');
  assert.ok(dragK(0.4) < dragK(0.3));
});

test('飞行时间与落差满足自由落体关系', () => {
  const t = timeOfFlight(800, 0.3, 300);
  const drop = dropAtRange(800, 0.3, 300);
  assert.ok(Math.abs(drop - 0.5 * 9.81 * t * t) < 1e-9);
  assert.ok(t > 0.3 && t < 0.7);
});

test('弹道卡给出 0/100/300/500 四个点且能量递减', () => {
  const card = ballisticCard({ massG: 9.6, v0: 830, bcG1: 0.395 }, { ranges: [0, 100, 300, 500] });
  assert.equal(card.points.length, 4);
  assert.ok(card.points[0].velocity === 830);
  assert.ok(card.points[3].energy < card.points[0].energy);
  assert.ok(card.muzzleEnergy > 3000);
});

test('后坐能量与枪重成反比', () => {
  const light = recoilEnergy(9.6, 830, 4);
  const heavy = recoilEnergy(9.6, 830, 8);
  assert.ok(light > heavy);
});

test('枪管越短初速越低', () => {
  const short = muzzleVelocityForBarrel(940, 262, 508);
  const long = muzzleVelocityForBarrel(940, 508, 508);
  assert.ok(short < long);
  assert.ok(Math.abs(long - 940) < 1e-9);
});
