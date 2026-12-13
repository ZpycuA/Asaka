import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { RaidDirector } from '../src/asaka/raid.js';

function makeWorld(route = 'cut') {
  const logs = [];
  const extracts = [{ x: 0, z: 10, locked: true }];
  const world = {
    running: true,
    player: {
      charSpec: { prazer: false },
      body: { position: { x: 0, y: 1, z: 0 }, halfH: 0.9 },
      angle: 0,
    },
    enemies: [],
    pois: [],
    obstacles: [],
    extracts,
    engine: {
      cameraCtl: { shake() {}, follow() {}, setBob() {}, yaw: 0, pitch: 0 },
      renderer: { scene: { remove() {} } },
      content: { get(table, id) { return table === 'enemies' ? { id: id || 'nipsel_assault' } : null; } },
    },
    physics: { remove() {} },
    _buildFromLayout(layout) {
      for (const o of (layout && layout.obstacles) || []) {
        this.obstacles.push({ mesh: null, body: { position: { x: o.x, z: o.z }, halfW: (o.w || 3) / 2, halfD: (o.d || 3) / 2 }, yMin: o.yMin, yMax: o.yMax });
      }
    },
    _spawnSmokeField() {},
    _spawnSpark() {},
    _log(t) { logs.push(t); },
    _hint(t) { logs.push(t); },
    addAlert() {},
    _spawnEnemy() {},
    actionProcess: {
      _running: false,
      isRunning() { return false; },
      start(opts) { opts.onComplete && opts.onComplete(); return true; },
    },
  };
  return { world, logs, extracts, route };
}

function makeApp(route) {
  return { asakaSave: { data: { flags: { factory_route: route } } } };
}

const cfg = {
  objectives: {
    power: { x: 0, z: 0, r: 5, label: '变电站' },
    breach: { x: 0, z: 0, r: 5, label: '厂房大门' },
    entry: { x: 0, z: 0, r: 5, label: '东侧缺口' },
    boss: { x: 0, z: 0, r: 5, label: '办公室' },
    intel: { x: 0, z: 0, r: 5, label: '保险柜' },
    extract: { x: 0, z: 10, r: 8, label: '南门撤离' },
  },
  door: { x: 0, z: 0, w: 4, d: 0.5, yMin: 0, yMax: 3 },
  cinema: [],
  duration: 1,
};

test('RaidDirector：cut 路线 power → breach → boss → intel → extract', () => {
  const { world, extracts } = makeWorld('cut');
  const d = new RaidDirector(makeApp('cut'), world, cfg);
  d._setStage('power');
  assert.equal(d.stage, 'power');
  assert.ok(d._currentAction(), '应该能切断电源');
  assert.equal(d.tryInteract(), true);
  assert.equal(d.stage, 'breach');
  assert.equal(d.powered, true);
  assert.equal(d.tryInteract(), true);
  assert.equal(d.stage, 'boss');
  d._setStage('intel');
  assert.equal(d.tryInteract(), true);
  assert.equal(d.stage, 'extract');
  assert.equal(extracts[0].locked, false, '取到货运单后撤离点应解锁');
});

test('RaidDirector：front 路线破门会触发警报', () => {
  const { world } = makeWorld('front');
  const d = new RaidDirector(makeApp('front'), world, cfg);
  let alarms = 0;
  world.addAlert = () => { alarms++; };
  d._setStage('breach');
  d.tryInteract();
  assert.equal(d.stage, 'boss');
  assert.equal(alarms, 1, '正门破门应触发一次警报');
});

test('RaidDirector：drain 路线从东侧备用入口进入也会推进阶段', () => {
  const { world } = makeWorld('drain');
  const d = new RaidDirector(makeApp('drain'), world, cfg);
  d._setStage('entry');
  assert.equal(d.stage, 'entry');
  // 玩家走进厂房（x<30,z<20）后进入 boss 阶段
  world.player.body.position.x = 10;
  world.player.body.position.z = 0;
  d.update(0.2);
  assert.equal(d.stage, 'boss');
});

test('RaidDirector：HUD 距离随玩家接近大门变化，不冻结在初始值', () => {
  const { world } = makeWorld('front');
  const c = JSON.parse(JSON.stringify(cfg));
  c.objectives.breach = { x: 0, z: 5, r: 5, label: '厂房大门' };
  const d = new RaidDirector(makeApp('front'), world, c);
  d._setStage('breach');
  world.player.body.position.z = 80;
  assert.equal(d._hudModel().dist, 75);
  world.player.body.position.z = 40;
  assert.equal(d._hudModel().dist, 35);
  world.player.body.position.z = 9.9;
  assert.equal(d._hudModel().dist, 5);
  assert.ok(d._currentAction(), '5m 内应出现破门交互');
  assert.equal(d._currentAction().prompt, '互动 · 破门');
});

test('RaidDirector：重复 start 不会叠第二套目标 HUD', () => {
  const a = makeWorld('front');
  const b = makeWorld('front');
  const d1 = new RaidDirector(makeApp('front'), a.world, cfg);
  assert.equal(d1.start(), true);
  const d2 = new RaidDirector(makeApp('front'), b.world, cfg);
  assert.equal(d2.start(), true);
  assert.equal(d1._destroyed, true, '旧导演应被销毁（HUD 随之移除）');
  assert.equal(d2._destroyed, false);
  // 同一个世界重复 start 自身也不应叠加：start 是幂等接管。
  d2.start();
  assert.equal(d2._destroyed, false);
});

test('RaidDirector：东侧卷帘门需要门禁卡，读卡后开门', () => {
  const { world } = makeWorld('front');
  world.pois = [];
  const app = makeApp('front');
  app.inventory = { items: new Map(), parentOf: new Map() };
  const c = JSON.parse(JSON.stringify(cfg));
  c.sideDoors = [
    { id: 'east', x: 32, z: -18, w: 0.6, d: 4.4, yMin: 0, yMax: 6.8, requires: 'factory_master', label: '东侧卷帘门' },
  ];
  c.keycard = { x: 18, z: 54, item: 'factory_master' };
  const d = new RaidDirector(app, world, c);
  d._sealSideDoors();
  assert.equal(d.cardDoors.length, 1);
  world.player.body.position.x = 31;
  world.player.body.position.z = -18;
  assert.equal(d.hasKeycard('factory_master'), false);
  assert.equal(d._currentAction(), null, '没卡时不能刷卡');
  assert.ok(d._nearCardDoor(), '站在门口应有门禁提示');

  const uid = 'k1';
  app.inventory.items.set(uid, { uid, table: 'keycards', defId: 'factory_master' });
  app.inventory.parentOf.set(uid, 'pocket');
  assert.equal(d.hasKeycard('factory_master'), true);
  const act = d._currentAction();
  assert.ok(act, '有卡时应出现刷卡交互');
  assert.equal(act.label, '刷卡开门');
  d._openCardDoor(d.cardDoors[0]);
  assert.equal(d.cardDoors[0].open, true);
  assert.equal(d.cardDoors[0].obs, null);
});


test('RaidDirector：正门有门体 + 门楣，不再留下 3.2m 以上的大缝', () => {
  const { world } = makeWorld('front');
  const d = new RaidDirector(makeApp('front'), world, cfg);
  d.start();
  // cfg.door 只到 yMax=3；门楣应把 3~6.8m 补上。
  const lintel = world.obstacles.find(o => o.yMin === 3 && o.yMax >= 6);
  assert.ok(lintel, '门上方应有门楣碰撞');
  assert.ok(d.doorObs, '正门门体应存在');
});

test('RaidDirector：门禁卡在 c:pocket（随身）里才算带着，仓库/搜刮不算', () => {
  const { world } = makeWorld('front');
  const app = makeApp('front');
  app.inventory = { items: new Map(), parentOf: new Map() };
  const d = new RaidDirector(app, world, cfg);
  const uid = 'k1';
  app.inventory.items.set(uid, { uid, table: 'keycards', defId: 'factory_master' });
  app.inventory.parentOf.set(uid, 'c:stash');
  assert.equal(d.hasKeycard('factory_master'), false, '仓库里的卡不能刷卡');
  app.inventory.parentOf.set(uid, 'c:loot');
  assert.equal(d.hasKeycard('factory_master'), false, '搜刮网格里的卡不能刷卡');
  app.inventory.parentOf.set(uid, 'c:pocket');
  assert.equal(d.hasKeycard('factory_master'), true, '口袋里的卡应该能刷卡');
  app.inventory.parentOf.set(uid, 'c:bag');
  assert.equal(d.hasKeycard('factory_master'), true, '背包里的卡应该能刷卡');
});

test('RaidDirector：排水路线生成可开启的排水闸门，而不是留一个能直接走的洞', () => {
  const { world } = makeWorld('drain');
  const app = makeApp('drain');
  const c = JSON.parse(JSON.stringify(cfg));
  c.sideDoors = [
    { id: 'east', x: 32, z: -18, w: 0.6, d: 4.4, yMin: 0, yMax: 6.8, requires: 'factory_master' },
    { id: 'west', x: -32, z: -18, w: 0.6, d: 4.4, yMin: 0, yMax: 6.8, drain: true },
  ];
  const d = new RaidDirector(app, world, c);
  d._sealSideDoors();
  assert.ok(d.drainDoor && !d.drainDoor.open, '排水闸门应关闭');
  // 站在闸门旁会出现交互，而不是直接穿过去。
  world.player.body.position.x = -31.5;
  world.player.body.position.z = -18;
  const act = d._currentAction();
  assert.ok(act && act.key === 'drain', '应出现“升起排水闸门”交互');
  d._openDrainDoor();
  assert.equal(d.drainDoor.open, true);
  assert.equal(d.drainDoor.obs, null);
});

for (const route of ['cut', 'front', 'drain']) {
  test('factory_slice 实图目标坐标到南门解锁 · ' + route, () => {
    const map = JSON.parse(readFileSync(new URL('../maps/factory_slice.json', import.meta.url), 'utf8'));
    const { world } = makeWorld(route);
    world.extracts = map.extracts;
    const boss = { spec: { boss: true }, alive: true };
    world.enemies.push(boss);
    const director = new RaidDirector(makeApp(route), world, map.raid);
    director._startCinematic = () => {}; // Only exercise objective transitions.
    const move = key => {
      const { x, z } = map.raid.objectives[key];
      Object.assign(world.player.body.position, { x, z });
    };
    const interact = (key, action = key) => {
      move(key);
      assert.equal(director._currentAction()?.key, action);
      assert.ok(director.tryInteract());
    };
    try {
      director.start();
      assert.equal(director.stage, {cut:'power', front:'breach', drain:'entry'}[route]);
      if (route === 'cut') interact('power');
      if (route === 'drain') {
        interact('entry', 'drain');
        assert.ok(director.drainDoor.open);
        assert.ok(!director.doorOpen);
      } else interact('breach');
      move('boss');
      director.update(.2);
      assert.equal(director.stage, 'boss');
      boss.alive = false;
      director.update(.2);
      assert.equal(director.stage, 'intel');
      const target = map.raid.objectives.extract;
      const south = world.extracts.find(e => e.x === target.x && e.z === target.z);
      assert.ok(south?.locked);
      interact('intel');
      assert.ok(director.intelTaken);
      assert.equal(director.stage, 'extract');
      assert.equal(south.locked, false);
    } finally {
      director.destroy();
    }
  });
}

test('工厂简报选项本身不等于已完成支线目标',()=>{
  const {world}=makeWorld('cut');
  const layout=JSON.parse(readFileSync(new URL('../maps/factory_slice.json',import.meta.url),'utf8'));
  const director=new RaidDirector(makeApp('cut'), world, layout.raid);
  let events=0;
  world.addAlert=()=>{events++;};
  const {x,z}=layout.raid.objectives.breach;
  Object.assign(world.player.body.position,{x,z});
  director._setStage('power');
  assert.ok(director.tryInteract());
  assert.equal(director.powered,false);
  assert.equal(events,1);
});
