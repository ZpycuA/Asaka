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

test('整批入库失败保留装备、随身格和嵌套物，成功时保留 UID 与归属',()=>{
  const inv=new Inventory({get(table,id){return {name:id,w:1,h:1,innerW:1,innerH:1,weight:1,maxDur:50};}});
  const bag=inv.createItem('backpack','bag');
  const shell=inv.createItem('helmetShell','shell');
  const child=inv.createItem('helmetMount','child');
  const goods=inv.createItem('valuables','goods');
  inv.getItem(goods).belongsTo='kate';
  inv.getItem(shell).subSlots={helmetMount:child};
  inv.parentOf.set(child,shell);
  assert.ok(inv.equip('backpack',bag).ok);
  assert.ok(inv.equip('helmetShell',shell).ok);
  assert.ok(inv.addToContainer('bag',goods).ok);
  const stash=inv.containers.stash;
  stash.w=2; stash.h=1;
  const before=inv.serialize();
  assert.equal(inv.storeLoadout(),false);
  assert.deepEqual(inv.serialize(),before);
  stash.w=3;
  assert.ok(inv.storeLoadout());
  assert.deepEqual(new Set(stash.uids),new Set([bag,shell,goods]));
  assert.equal(inv.getItem(goods).belongsTo,'kate');
  assert.equal(inv.getItem(bag).innerGrid.count,0);
  assert.equal(inv.parentOf.get(child),shell);
  assert.equal(inv.parentOf.get(goods),'c:stash');
  assert.equal(inv.equipped.backpack,null);
});

test('同一格内再次放入可堆叠物时不能与自己合并并消失',()=>{
  const inv=new Inventory({get:()=>({w:1,h:1,weight:0,stackLimit:10})});
  const uid=inv.createItem('valuables','same',{qty:2});
  assert.ok(inv.addToContainer('stash',uid).ok);
  inv.addToContainer('stash',uid);
  assert.equal(inv.getItem(uid).qty,2);
  assert.equal(inv.containers.stash.count,1);
});
