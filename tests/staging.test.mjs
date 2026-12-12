import test from 'node:test';
import assert from 'node:assert/strict';
import { STAGING, getStaging } from '../src/story/staging.js';

test('所有 staging.shots 都有有效时长/from/lookAt', () => {
  for (const [id, s] of Object.entries(STAGING)) {
    assert.ok(Array.isArray(s.shots) && s.shots.length >= 2, id + ' 至少 2 个镜头');
    for (const shot of s.shots) {
      assert.ok(typeof shot.from === 'string' && shot.from.length > 0, id + ' shot.from');
      assert.ok(typeof shot.lookAt === 'string' && shot.lookAt.length > 0, id + ' shot.lookAt');
      assert.ok(Number(shot.duration) > 0, id + ' shot.duration');
    }
  }
});

test('银行/据点关键章节有数据驱动摆位：位置、角色、镜头', () => {
  for (const id of ['asaka.bank', 'asaka.yukino_route']) {
    const s = getStaging(id);
    assert.ok(s, id + ' 必须有 staging');
    assert.equal(s.location, 'asaka_bank');
    assert.equal(s.floor, 'upper');
    assert.ok(s.player && Number.isFinite(s.player.x) && Number.isFinite(s.player.z));
    assert.ok((s.actor || (s.actors && s.actors[0])) && (s.actor || s.actors[0]).id === 'yukino');
    assert.ok((s.actor || s.actors[0]).x > s.player.x, '雪乃应在玩家右侧/窗边，而不是贴在桌子前');
    assert.ok(s.camera && s.camera.push > 0);
    assert.ok(Array.isArray(s.shots) && s.shots.length >= 2, '至少两个镜头');
  }
  for (const id of ['asaka.factory_brief', 'asaka.firstnight']) {
    const s = getStaging(id);
    assert.ok(s, id + ' 必须有 staging');
    assert.equal(s.location, 'asaka_home');
    assert.ok(Array.isArray(s.actors) && s.actors.length >= 2);
    for (const a of s.actors) {
      assert.ok(Number.isFinite(a.x) && Number.isFinite(a.z));
      assert.ok(['kate', 'lingna'].includes(a.id));
    }
  }
});

test('街区章节也有 staging：接头/废车场用绝对坐标', () => {
  for (const id of ['asaka.meet', 'asaka.buwen']) {
    const s = getStaging(id);
    assert.ok(s, id + ' 必须有 staging');
    assert.equal(s.space, 'city');
    assert.equal(s.location, 'asaka_city');
    assert.ok(s.player && Number.isFinite(s.player.x) && Number.isFinite(s.player.z));
    assert.ok(Array.isArray(s.actors) && s.actors.length >= 1);
    assert.ok(Array.isArray(s.shots) && s.shots.length >= 2);
  }
});

test('未迁移章节返回 null，game.js 会走兼容分支', () => {
  // factory_after 已在 2026-12 迁入 staging，这里改用仍未迁移的章节。
  assert.equal(getStaging('asaka.opening'), null);
  assert.equal(getStaging('nope'), null);
  assert.equal(Object.keys(STAGING).length, 18);
});
