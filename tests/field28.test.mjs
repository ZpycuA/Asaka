import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Inventory} from '../src/inventory.js';
import {registerDefaultContent} from '../src/content.js';
import {actorFrame} from '../src/replay.js';
import {signedTurn,stableFacing} from '../src/equipment.js';

const read = file => readFileSync(new URL('../src/'+file+'.js',import.meta.url),'utf8');
const engine = read('engine');
const Registry = Function('return '+engine.slice(engine.indexOf('class ContentRegistry {'),engine.indexOf('\n}',engine.indexOf('class ContentRegistry {'))+2))();
const content = new Registry();
registerDefaultContent({content});
const game = read('game');
function method(name) {
  const start = game.indexOf('\n  '+name+'(');
  assert.ok(start>0,name);
  return Function('alert','return ({'+game.slice(start,game.indexOf('\n  }',start)+4)+'})')(()=>{})[name];
}

test('每种重装和特种主槽都能拿到相容特殊弹，低档维持普通弹',()=>{
  const app = {engine:{content},_rollLoadout:method('_rollLoadout'),
    _renderLoadoutPage(){},_randInt:a=>a,_rollAttachmentsFor:()=>[]};
  for (const tier of content.all('loadoutTiers')) {
    for (const primary of tier.primary) {
      app._pick = pool => pool?.includes(primary) ? primary : pool?.[0];
      app._rollLoadout(tier.id);
      const L = app._loadoutRoll;
      let special = false;
      for (const [id,round] of [[L.primary,L.mainRound],[L.second||L.sidearm,L.sideRound]]) {
        if (!id) continue;
        const type = content.get('weapons',id).ammoType;
        if (content.get('weapons',id).launcher) {
          assert.equal(round,'nade:gl_he');
          continue;
        }
        if (round !== type) {
          assert.equal(content.get('ammo',round)?.caliber,type);
          special = true;
        }
      }
      assert.equal(special,tier.order>=3,primary);
    }
  }
});

test('队友拟载隔离玩家库存，结束归还原装备，拒绝共用库存',()=>{
  const inventory=new Inventory(content), lootInv=new Inventory(content);
  const original={shell:{dur:31}};
  const ally={lootInv,armor:original,status:{addEffect(){},removeEffect(){}}};
  const world={player:{},time:1,engine:{content,app:{inventory}},_buildArmorFromInventory:()=>({})};
  const start=method('_startMimic'), end=method('_endMimic');
  const skill=content.get('skills','radiantReturn');
  assert.ok(start.call(world,ally,skill));
  assert.equal(lootInv.items.size,4);
  assert.equal(inventory.items.size,0);
  assert.ok(!inventory._mimic);
  end.call(world,ally);
  assert.equal(ally.armor,original);
  assert.equal(lootInv.items.size,0);
  ally.lootInv=inventory;
  assert.equal(start.call(world,ally,skill),false);
});

test('回放保留观察者模型和配件，换装不改历史',()=>{
  const w={def:{id:'a'},mods:{list:[{slot:'sight',def:{id:'b'}}]}};
  const frame=actorFrame({body:{},weapon:w});
  w.def.id='c';w.mods.list[0].def.id='d';
  assert.equal(frame.weaponId,'a');
  assert.deepEqual(frame.modelMods,[['sight','b']]);
});

test('交替反向请求不会打转，持续转身跨过正负 π 时走短弧',()=>{
  const e={_visYaw:0};
  for(let i=0;i<80;i++) e._visYaw=stableFacing(e,i%2?0:Math.PI,1/60);
  assert.equal(e._visYaw,0);
  for(let i=0;i<60;i++) e._visYaw=stableFacing(e,i%2?3.13:-3.13,1/60);
  assert.ok(Math.abs(signedTurn(e._visYaw,Math.PI))<.03);
});

test('高级券预览的特殊弹进入实际库存和装填队列',()=>{
  const app = {
    engine:{content,i18n:{t:k=>k}},_renderLoadoutPage(){},_randInt:a=>a,
    _rollAttachmentsFor:()=>[],_stripInventoryForLoadout:()=>true,
    _syncActiveInventoryToSave(){},_updateCredits(){},_closeLoadoutPage(){}
  };
  for (const key of ['_rollLoadout','_applyLoadout','_giveToCarry','_ensureWeaponMagazines','_preloadSpareMags']) app[key]=method(key);
  for (const tier of ['heavy','special']) {
    for (const primary of content.get('loadoutTiers',tier).primary) {
      app.inventory=new Inventory(content);
      app._pick=pool=>pool?.includes(primary)?primary:pool?.[0];
      app._rollLoadout(tier);
      app._applyLoadout();
      const L=app._loadoutRoll;
      for (const [slot,id] of [['main',L.mainRound],['side',L.sideRound]]) {
        if (!id) continue;
        const item=app.inventory.getItem(app.inventory.equipped[slot]);
        assert.equal(item.loaded.queue[0],id,primary+' '+slot);
        if (item.attachments.mag) assert.equal(app.inventory.getItem(item.attachments.mag).loaded.queue[0],id);
      }
    }
  }
});

test('两个相近目标交错时保持原朝向，失去视线立即释放',async()=>{
  const {AISystem}=await import('../src/ai.js');
  const actor=(x,z)=>({body:{position:{x,z},userData:{}},alive:true,spec:{faction:'other'}});
  const e=actor(0,0),old=actor(3,0),next=actor(-2.9,0);
  e.targetEntity=old;
  const world={player:next,enemies:[old,e],isHostile:()=>true};
  const pick=visible=>AISystem._findTarget.call({_checkLOS:(_,a,c)=>c!==old||visible},world,e,{perception:1});
  assert.equal(pick(true),old);
  assert.equal(pick(false),next);
  next.body.position.x=-2;
  assert.equal(pick(true),next);
});

test('上局遗留拟载在大厅换券前解除，原头盔同一 UID 归仓',()=>{
  const inventory=new Inventory(content);
  const uid=inventory.createItem('helmetShell','lv3');
  assert.ok(inventory.equip('helmetShell',uid).ok);
  assert.ok(inventory.beginMimic(content.get('skills','radiantReturn')));
  const start=game.indexOf('\n_stripInventoryForLoadout(){');
  const strip=Function('alert','return ({'+game.slice(start,game.indexOf('\n}',start)+2)+'})._stripInventoryForLoadout')(()=>{});
  assert.equal(strip.call({inventory,world:{running:true}}),false);
  assert.ok(inventory._mimic);
  assert.ok(strip.call({inventory}));
  assert.ok(!inventory._mimic);
  assert.equal(inventory.parentOf.get(uid),'c:stash');
  assert.equal(inventory.items.size,1);
});
