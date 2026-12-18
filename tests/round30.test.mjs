import {itemArt} from '../src/itemArt.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {MarketSystem} from '../src/market.js';
import {Inventory} from '../src/inventory.js';
import {registerDefaultContent} from '../src/content.js';
import {fractureStage} from '../src/fieldGear.js';
import zh from '../src/locale/zh-CN.js';

const src=name=>readFileSync(new URL('../src/'+name+'.js',import.meta.url),'utf8');
const game=src('game'),engine=src('engine'),bag=src('bagUI');
const at=engine.indexOf('class ContentRegistry {');
const Registry=Function('return '+engine.slice(at,engine.indexOf('\n}',at)+2))();
const content=new Registry();
registerDefaultContent({content});

test('商城按盒扣款，仓库满或余额不足时没有多余物品',()=>{
  const inventory=new Inventory(content);
  const save={data:{credits:100000},save(){}};
  const market=new MarketSystem({content,app:{inventory},save});
  assert.equal(inventory.containers.stash.h,40);
  const price=market.getPrice('ammo','5.56');
  assert.ok(market.buy('ammo','5.56').ok);
  assert.equal(save.data.credits,100000-30*price);
  assert.equal([...inventory.items.values()][0].qty,30);
  const before=save.data.credits;
  inventory.containers.stash=new (inventory.containers.stash.constructor)(0,0);
  assert.equal(market.buy('ammo','m856').ok,false);
  assert.equal(save.data.credits,before);
  save.data.credits=price;
  assert.equal(market.buy('ammo','5.56').ok,false);
  assert.equal(inventory.items.size,1);
});
test('弹匣连续段用真实起点，显示三堆，末段取出保留首段',()=>{
  const inv=new Inventory(content);
  const id=inv.createItem('attach','mag_std_556',{loadedQueue:['5.56','5.56','m856','5.56']});
  const queue=inv.items.get(id).loaded.queue;
  const method=bag.slice(bag.indexOf('  _roundGrid('),bag.indexOf('  _bindRounds('));
  const grid=Function('itemArt','return ({'+method+'})')(itemArt);
  grid._esc=x=>x;
  grid.engine={i18n:{t:k=>zh[k]||k}};
  const html=grid._roundGrid(inv,queue,30,'',id,true);
  assert.deepEqual([...html.matchAll(/data-round="(\d+)" data-count="(\d+)"/g)].map(m=>m.slice(1)),[['0','2'],['2','1'],['3','1']]);
  assert.match(html,/5\.56x45mm M855/);
  assert.ok(inv.takeRounds(id,3,['5.56'],'pocket'));
  assert.deepEqual(inv.items.get(id).loaded.queue,['5.56','5.56','m856']);
});
test('面罩显示满耐久时无裂纹',()=>{
  assert.equal(fractureStage({dur:99.6,max:100}),0);
  assert.equal(fractureStage({dur:99,max:100}),1);
});
test('手动枪拉栓或泵动阶段不能从其他开火入口重复击发，半自动无 RPM 冷却',()=>{
  const body=game.slice(game.indexOf(' _fireWeapon(owner,'),game.indexOf('  // ★ 在 Moments 警告距离内开火'));
  const world=Function('return ({'+body+'}})')();
  world.engine={content};
  for(const id of ['sr762','sg12','dmr762']){
    const def=content.get('weapons',id);
    const player={fireCd:0};
    const w={def,item:{attachments:{mag:'test'}},loaded:{queue:[def.ammoType,def.ammoType]}};
    world._fireWeapon(player,w,true);
    assert.equal(player.fireCd,0);
    world._fireWeapon(player,w,true);
    assert.equal(w.loaded.queue.length,id==='dmr762'?0:1);
  }
});

import * as constants from '../src/combat-constants.js';
test('倒地持续燃烧，灭火后停止局部伤害',()=>{
  const Status=Function(...Object.keys(constants),'return '+game.slice(game.indexOf('class EntityStatus {'),game.indexOf('function migratePlateToFiber')))(...Object.values(constants));
  const st=new Status({},false);
  st.parts.thorax.hp=0;
  st.ignite('legs',1);
  assert.ok(st.isDowned());
  for(let i=0;i<130;i++)st.tick(.1);
  assert.ok(st.hasEffect('burning'));
  const hp=st.parts.legs.hp;
  st.tick(.1);
  assert.ok(st.parts.legs.hp<hp);
  st.removeEffect('burning');
  const after=st.parts.legs.hp;
  st.tick(.1);
  assert.equal(st.parts.legs.hp,after);
});

