// 安全箱容量回归：3×3 物品不能塞进 3×1 安全箱。
import test from 'node:test';
import assert from 'node:assert/strict';
import { Inventory } from '../src/inventory.js';

const content = {
  get(table, id) {
    if (table === 'backpack') return { name: '背包', w: 3, h: 3, weight: 1.3, stackLimit: 1 };
    if (table === 'valuables') return { name: '小件', w: 1, h: 1, weight: 0.1, value: 10, stackLimit: 1 };
    return null;
  },
};

test('安全箱 3×1 不能放进 3×3 物品（精确落点路径）', () => {
  const inv = new Inventory(content);
  const big = inv.createItem('backpack', 'medium');
  assert.ok(big);
  assert.equal(inv.containers.safe.w, 3);
  assert.equal(inv.containers.safe.h, 1);
  const r = inv.addToContainer('safe', big, { x: 0, y: 0 });
  assert.equal(r.ok, false, '3×3 物品不应放进 3×1 安全箱');
  assert.ok(!inv.parentOf.get(big), '失败后物品不应挂在安全箱');
});

test('安全箱 3×1 仍能放 1×1 物品', () => {
  const inv = new Inventory(content);
  const small = inv.createItem('valuables', 'trinket');
  const r = inv.addToContainer('safe', small, { x: 0, y: 0 });
  assert.equal(r.ok, true);
});

test('热成像仪装进头盔壳子槽，而不是独立装备槽', () => {
  const content2 = {
    get(table, id) {
      if (table === 'helmetShell') return { name: '头盔', w: 2, h: 2, weight: 1.3, stackLimit: 1, subSlots: ['helmetMount'] };
      if (table === 'helmetMount') return { name: '热成像仪', w: 2, h: 1, weight: 0.38, stackLimit: 1 };
      return null;
    },
  };
  const inv = new Inventory(content2);
  const shell = inv.createItem('helmetShell', 'lv3');
  const mount = inv.createItem('helmetMount', 'thermal_imager');
  const r = inv.attachToSubSlot(shell, 'helmetMount', mount);
  assert.equal(r.ok, true);
  const host = inv.items.get(shell);
  assert.equal(host.subSlots.helmetMount, mount);
  assert.equal(inv.parentOf.get(mount), shell);
  assert.equal(inv.detachSubSlot(shell, 'helmetMount'), mount);
  assert.equal(inv.items.get(shell).subSlots.helmetMount, null);
});
