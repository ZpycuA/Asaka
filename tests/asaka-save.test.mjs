// 主模式“出击前存档点”回归：
//  - 战死回滚进度/队友/任务；
//  - 但保留战死结算后的空库存（装备不能复活）；
//  - 死亡记录不被回滚。
import test from 'node:test';
import assert from 'node:assert/strict';

const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
  clear: () => store.clear(),
};

const { AsakaSave } = await import('../src/asakaSave.js');

test('checkpoint：回滚进度但保留战死后的空库存', () => {
  store.clear();
  const save = new AsakaSave();
  save.newGame();
  save.data.partyRoster = ['kate', 'lingna'];
  save.data.flags = { factory_lead: true };
  save.data.inventory = { marker: 'pre-run-gear' };
  save.save({ force: true });

  assert.equal(save.saveCheckpoint('出击前 · NF-17C'), true);

  // 模拟战死结算：装备已清空、队友阵亡、任务/旗标被写脏。
  save.data.inventory = { marker: 'cleared-after-death' };
  save.data.partyRoster = ['lingna'];
  save.data.flags = { factory_lead: true, ally_dead_kate: true };
  save.data.lastReport = { success: false, scene: 'NF-17C' };
  save.save({ force: true });

  assert.equal(save.restoreCheckpoint({ keepInventory: true }), true);
  assert.deepEqual(save.data.partyRoster, ['kate', 'lingna'], '队友应回到出击前');
  assert.equal(save.data.flags.ally_dead_kate, undefined, '阵亡旗标应被回滚');
  assert.equal(save.data.inventory.marker, 'cleared-after-death', '装备不能随存档点复活');
  assert.equal(save.data.lastReport.scene, 'NF-17C', '死亡记录不被回滚');
});

test('checkpoint：没有存档点时 restore 返回 false，不破坏当前档', () => {
  store.clear();
  const save = new AsakaSave();
  save.newGame();
  save.data.checkpoint = null;
  save.data.inventory = { marker: 'current' };
  assert.equal(save.restoreCheckpoint({ keepInventory: true }), false);
  assert.equal(save.data.inventory.marker, 'current');
});


test('checkpoint：死亡回标题时整份恢复存档点（含随身物资）', () => {
  store.clear();
  const save = new AsakaSave();
  save.newGame();
  save.data.partyRoster = ['kate'];
  save.data.inventory = { marker: 'checkpoint-gear' };
  save.save({ force: true });
  save.saveCheckpoint('出击前');
  save.data.inventory = { marker: 'run-loot' };
  save.data.partyRoster = [];
  save.save({ force: true });
  assert.equal(save.restoreCheckpoint(), true);
  assert.equal(save.data.inventory.marker, 'checkpoint-gear');
  assert.deepEqual(save.data.partyRoster, ['kate']);
});

test('checkpoint：据点占领状态跟着存档点回滚', () => {
  store.clear();
  const save = new AsakaSave();
  save.newGame();
  save.data.outposts = { relay: 'player' };
  save.save({ force: true });
  save.saveCheckpoint('出击前');
  save.data.outposts = { relay: 'player', depot: 'player' };
  save.save({ force: true });
  assert.equal(save.restoreCheckpoint(), true);
  assert.equal(save.data.outposts.relay, 'player');
  assert.equal(save.data.outposts.depot, undefined);
});
