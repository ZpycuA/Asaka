import test from 'node:test';
import assert from 'node:assert/strict';
import {Inventory} from '../src/inventory.js';
const def = { weightKg:18.4, armorLv:7, durability:520, rarity:'INC' };
function fixture() {
  const inv = new Inventory({get:(table,id)=>({name:id, weight:1, maxDur:75, w:1, h:1})});
  const ids = {};
  for (const table of ['helmetShell','helmetVisor','vestFiber','vestPlate','helmetMount']) {
    ids[table] = inv.createItem(table,table,{dur:32});
  }
  for (const table of ['helmetShell','helmetVisor','vestFiber']) assert.ok(inv.equip(table,ids[table]).ok);
  for (const [host,key,child] of [['vestFiber','plate','vestPlate'],['helmetShell','helmetMount','helmetMount']]) {
    inv.getItem(ids[host]).subSlots = {[key]:ids[child]};
    inv.parentOf.set(ids[child],ids[host]);
  }
  return {inv,ids};
}
test('拟载使用独立物品，满包可恢复嵌套物、身份、负重和耐久',()=>{
  const {inv,ids}=fixture();
  const originals = new Map(inv.items);
  const originalWeight = inv.getCarryWeight();
  inv.maxCarryWeight = originalWeight;
  for (const [name,grid] of Object.entries(inv.containers)) {
    grid.w = grid.h = 1;
    const uid = inv.createItem('valuables','full',{weight:0});
    assert.ok(inv.addToContainer(name,uid,{ignoreWeight:true}).ok);
    originals.set(uid,inv.getItem(uid));
  }
  assert.ok(inv.beginMimic(def));
  assert.equal(inv.beginMimic(def),false);
  assert.ok(Math.abs(inv.getCarryWeight()-18.4)<1e-6);
  const fiber = inv.equipped.vestFiber;
  const plate = inv.getItem(fiber).subSlots.plate;
  assert.equal(inv.parentOf.get(plate),fiber);
  assert.equal(inv.getDef(plate).armorLv,7);
  inv.getItem(plate).dur-=12;
  assert.equal(inv.unequip('vestFiber'),null);
  assert.equal(inv.detachSubSlot(fiber,'plate'),null);
  assert.equal(inv.destroyItem(plate),false);
  assert.equal(inv.addToContainer('stash',plate).ok,false);
  assert.equal(inv.transferItem(new Inventory(inv.content),fiber,'stash').ok,false);
  assert.ok(inv.endMimic());
  assert.ok(!inv.endMimic());
  assert.equal(inv.items.size, originals.size);
  for (const [uid,item] of originals) assert.equal(inv.getItem(uid),item);
  assert.equal(inv.getItem(ids.vestPlate).dur,32);
  assert.equal(inv.parentOf.get(ids.helmetMount),ids.helmetShell);
  assert.equal(inv.getCarryWeight(),originalWeight);
});
test('拟载中保存和读档只保留原装备，过期回调不会覆盖读档',()=>{
  const {inv,ids}=fixture();
  inv.beginMimic(def);
  const save = JSON.parse(JSON.stringify(inv.serialize()));
  assert.equal(save.equipped.vestFiber,ids.vestFiber);
  assert.equal(save.items.some(i=>i.mimicDef),false);
  assert.notEqual(inv.equipped.vestFiber,ids.vestFiber);
  inv.deserialize(save);
  assert.equal(inv.endMimic(),false);
  assert.equal(inv.getItem(ids.vestFiber).subSlots.plate,ids.vestPlate);
  assert.equal(inv.parentOf.get(ids.vestPlate),ids.vestFiber);
  assert.ok(inv.beginMimic(def));
  assert.ok(inv.endMimic());
});
