import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Inventory } from '../src/inventory.js';
import { registerDefaultContent } from '../src/content.js';
import { bindings,positions } from '../src/controls.js';
import { ModeSettings } from '../src/settings.js';
import { AISystem } from '../src/ai.js';
import { COMBAT } from '../src/combat-constants.js';

const source=name=>readFileSync(new URL('../src/'+name+'.js',import.meta.url),'utf8');
const game=source('game'),engine=source('engine');
const start=engine.indexOf('class ContentRegistry {');
const Registry=Function('return '+engine.slice(start,engine.indexOf('\n}',start)+2))();
const content=new Registry();
registerDefaultContent({content});
function magazine(){
  const inv=new Inventory(content);
  const uid=inv.createItem('attach','mag_std_556');
  const mag=inv.items.get(uid);
  mag.loaded={ammoType:'5.56',qty:5,queue:['5.56','m856','5.56','m856','5.56']};
  return {uid,mag,inv};
}
test('中段取弹按位置出队，混装顺序与数量守恒',()=>{
  const {uid,mag,inv}=magazine();
  assert.equal(inv.takeRounds(uid,2,['5.56','m856'],'pocket'),true);
  assert.deepEqual(mag.loaded.queue,['5.56','m856','5.56']);
  assert.equal(mag.loaded.qty,3);
  assert.equal([...inv.items.values()].filter(x=>inv.parentOf.get(x.uid)==='c:pocket').length,2);
});
test('取弹拒绝过期选择，第二个弹种放不下则整体回滚',()=>{
  const {uid,mag,inv}=magazine();
  const original=structuredClone(mag.loaded.queue);
  assert.equal(inv.takeRounds(uid,1,['5.56']),false);
  const add=inv.addToContainer.bind(inv);
  let n=0;
  inv.addToContainer=(...args)=>++n===2?{ok:false}:add(...args);
  assert.equal(inv.takeRounds(uid,1,['m856','5.56'],'pocket'),false);
  assert.deepEqual(mag.loaded.queue,original);
  assert.equal(inv.items.size,1);
  assert.deepEqual([...inv.parentOf],[[uid,null]]);
});
test('丢弃成功才移除，重复弹种精确定位',()=>{
  const {uid,mag,inv}=magazine();
  assert.equal(inv.takeRounds(uid,2,['5.56'],'ground',()=>false),false);
  assert.equal(inv.takeRounds(uid,2,['5.56'],'ground',items=>items[0].qty===1),true);
  assert.deepEqual(mag.loaded.queue,['5.56','m856','m856','5.56']);
});
test('保存后重新创建设置，模式隔离且按键不修改默认配置',()=>{
  const old=globalThis.localStorage;
  const data=new Map();
  globalThis.localStorage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};
  try{
    const current={'input.layout':{ads:[65,43,10,60]},'input.bindings':{bag:'j'},'input.sensitivity':1.7};
    new ModeSettings().capture({profile:{current}},'asaka','mobile');
    const saved=new ModeSettings();
    assert.deepEqual(saved.get('asaka').values,current);
    assert.equal(saved.get('straight'),null);
    const map={bag:{keys:['b'],mobile:{}}};
    assert.equal(bindings(map,{get:k=>saved.get('asaka').values[k]}).bag.keys[0],'j');
    assert.equal(map.bag.keys[0],'b');
    assert.ok(positions(map).bag);
  }finally{globalThis.localStorage=old;}
});
test('警告中的 Moments 不会从视野或共享标记得到目标',()=>{
  const m={isMoment:true,spec:{faction:'moment'}};
  const world={time:2,_momentAggro:false};
  assert.equal(AISystem._findTarget(world,m,{}),null);
  assert.equal(AISystem._findMarkedTarget(world,m),null);
  const i=game.indexOf('\nisHostile(factionA');
  const w=Function('return ({'+game.slice(i,game.indexOf('\n}',i)+2)+'})')();
  assert.equal(w.isHostile('player','moment'),false);
  assert.equal(w.isHostile('moment','player'),false);
  w._momentAggro=true;
  assert.equal(w.isHostile('moment','player'),true);
});
test('变倍镜保留平台限制，热像和弹药型号使用正式物品表',()=>{
  for(const [a,b] of [['sight_4x','lpvo14'],['sight_6x','optic26'],['thermal_scope','thermal24']]){
    const base=content.get('attach',a),variable=content.get('attach',b);
    assert.deepEqual(base.fits,variable.fits);
    assert.equal(variable.stats.steps.at(-1),base.stats.zoom);
    assert.equal(variable.stats.thermal,base.stats.thermal);
  }
  assert.ok(content.get('ammo','m62').tracer);
  assert.ok(content.get('ammo','762x51_pierce').pen>content.get('ammo','m62').pen);
  assert.ok(content.get('vestPlate','lv4_light').maxDur<content.get('vestPlate','lv4').maxDur);
});
test('濒毁插板吸收量受剩余耐久约束，破裂后不再挡弹',()=>{
  const i=game.indexOf('  applyArmor(armorItem,');
  const combat=Function('COMBAT','return ({'+game.slice(i,game.indexOf('\n},',i)+2)+'})')(COMBAT);
  const armor={lv:5,dur:1,max:100};
  const r=combat.applyArmor(armor,4000,1);
  assert.equal(r.absorbed,COMBAT.ARMOR_J_PER_DUR);
  assert.equal(r.remaining+r.absorbed,4000);
  assert.equal(r.pierced,true);
  assert.equal(combat.applyArmor(armor,100,1).remaining,100);
});
