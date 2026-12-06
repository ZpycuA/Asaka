import test from 'node:test';
import assert from 'node:assert/strict';
import { ASAKA_SITES } from '../src/asaka/sites.js';

test('城北三个据点定义完整，且指向真实控制区', () => {
  const outposts = ASAKA_SITES.outposts || [];
  assert.equal(outposts.length, 3);
  const regionIds = new Set((ASAKA_SITES.deployRegions || []).map(r => r.id));
  const ids = new Set();
  for (const o of outposts) {
    assert.ok(o.id && !ids.has(o.id), '据点 id 唯一');
    ids.add(o.id);
    assert.ok(regionIds.has(o.region), o.id + ' 的区域必须存在');
    assert.ok(Number.isFinite(o.x) && Number.isFinite(o.z));
    assert.ok(o.radius >= 8 && o.radius <= 16);
    assert.ok(o.hold >= 4 && o.hold <= 12);
    assert.ok(o.reward > 0);
  }
});

test('三个据点分别对应中继塔/北区仓库/旧检查站', () => {
  assert.deepEqual((ASAKA_SITES.outposts || []).map(o => o.id).sort(), ['checkpoint', 'depot', 'relay']);
});
