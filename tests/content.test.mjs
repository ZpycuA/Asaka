import test from 'node:test';
import assert from 'node:assert/strict';
import { registerDefaultContent } from '../src/content.js';

// 最小 ContentRegistry / ProfileSystem 替身：只测数据，不碰 Three.js / DOM。
function loadContent() {
  const tables = {};
  const c = {
    registerAll(t, o) { tables[t] = o; },
    register(t, id, v) { (tables[t] ||= {})[id] = v; },
    get() { return null; },
    load() {},
    validate() { return []; },
    count(t) { return Object.keys(tables[t] || {}).length; },
  };
  const profile = {
    currentProfileId: null,
    registerProfiles() {},
    setProfile() {},
    has() { return false; },
  };
  registerDefaultContent({ content: c, profile });
  return tables;
}

test('硬核预设保留反馈通道，但仍然是硬核', () => {
  const t = loadContent();
  const h = t.profiles.hardcore.config;
  assert.equal(h.hud.statusIcons, true, '状态图标必须保留');
  assert.equal(h.hud.warnings, true, '屏幕警告必须保留');
  assert.equal(h.hud.warnNade, true, '投掷警告必须保留');
  assert.equal(h.visual.hitMarkers, true, '命中标记必须保留');
  assert.equal(h.skills.enabled, true, '技能不应被单方面关闭');
  assert.equal(h.hud.hpBar, false, '硬核仍不显示血条');
  assert.equal(h.hud.ammoCounter, false, '硬核仍不显示弹药数');
  assert.equal(h.visual.minimap, false, '硬核仍不显示小地图');
  assert.equal(h.visual.damageNumbers, false, '硬核仍不显示伤害数字');
});

test('战术预设保留完整 HUD', () => {
  const t = loadContent();
  const h = t.profiles.tactical.config;
  assert.equal(h.hud.statusIcons, true);
  assert.equal(h.hud.hpBar, true);
  assert.equal(h.hud.ammoCounter, true);
  assert.equal(h.visual.minimap, true);
});

test('投掷物数据：破片/闪光/烟雾半径与引信', () => {
  const t = loadContent();
  assert.equal(t.nade.frag.radius, 7.5);
  assert.equal(t.nade.frag.fuse, 3.2);
  assert.equal(t.nade.flashbang.radius, 20);
  assert.equal(t.nade.smoke.smokeRadius, 8.5);
  assert.equal(t.nade.gl_thermo.effect, 'thermo');
  // 破片数量必须大于单次结算上限：说明这是“抽样结算”，不是“只有 12 片”。
  assert.ok(t.nade.frag.fragments > t.nade.frag.fragmentCount);
});

test('战斗预设不会给敌人加血：只改 HUD/辅助', () => {
  const t = loadContent();
  for (const id of ['hardcore', 'tactical', 'arcade', 'apex']) {
    const p = t.profiles[id];
    assert.ok(p && p.config, `${id} 必须存在`);
    assert.equal(p.config.enemyHpMul, undefined, `${id} 不应有 enemyHpMul`);
  }
});

test('NF-17C 切片地图存在且由 raid 配置驱动', async () => {
  const t = loadContent();
  assert.ok(t.maps.factory_slice, 'factory_slice 必须注册');
  assert.equal(t.maps.factory_slice.layoutUrl, 'maps/factory_slice.json');
  assert.equal(t.maps.factory_slice.raid, true);
  const fs = await import('node:fs');
  const m = JSON.parse(fs.readFileSync(new URL('../maps/factory_slice.json', import.meta.url), 'utf8'));
  assert.equal(m.id, 'factory_slice');
  assert.ok(m.raid && m.raid.objectives, '必须有 raid.objectives');
  for (const k of ['power', 'breach', 'entry', 'boss', 'intel', 'extract']) {
    assert.ok(m.raid.objectives[k], '缺少目标：' + k);
  }
  assert.equal(m.raid.door.x, 0);
  assert.ok(m.enemySpawns.some(e => e.spec === 'boss_nipsel_leader'), 'Boss 必须在敌人布置里');
  assert.ok(m.extracts.length >= 1, '至少一个撤离点');
  assert.equal(m.raid.objectives.extract.x, m.extracts[0].x);
  assert.equal(m.raid.objectives.extract.z, m.extracts[0].z);
});
