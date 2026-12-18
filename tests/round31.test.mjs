import {test} from 'node:test';
import assert from 'node:assert/strict';
import {openSync,readSync,closeSync} from 'node:fs';
import {ActionProcess} from '../src/action.js';
import {RaidDirector} from '../src/asaka/raid.js';
import {carriedCard,interactionPose} from '../src/interactions.js';
import {artSpec,itemArt} from '../src/itemArt.js';

function setup(){
  const card={uid:'a',table:'keycards',defId:'factory_master',dur:0,durMax:0};
  const inventory={items:new Map([['a',card],['b',{uid:'b',table:'backpack'}]]),
    parentOf:new Map([['a','inner:b'],['b','c:bag']])};
  const position={x:32,z:-18};
  const world={running:true,player:{alive:true,body:{position}},obstacles:[],pois:[],
    engine:{renderer:{scene:{remove(){}}}},physics:{remove(){}},_log(){},_hint(){},_updateProgressUI(){}};
  const process=world.actionProcess=new ActionProcess(world);
  const director=new RaidDirector({inventory},world,{objectives:{}});
  const door={cfg:{id:'east',x:32,z:-18,yMax:6.8,requires:card.defId},open:false,
    obs:{mesh:{position:{y:3.4}},body:{}},poi:{}};
  world.obstacles.push(door.obs);
  world.pois.push(door.poi);
  director.cardDoors=[door];
  return {inventory,card,position,world,process,director,door};
}
test('卡跟随内层背包的实际位置，拒绝损坏、错误型号、孤儿和环',()=>{
  const {inventory:i,card}=setup();
  const valid=()=>!!carriedCard(i,'factory_master');
  assert.ok(valid());
  assert.equal(carriedCard(i,'bank_vault'),null);
  card.damaged=true;assert.ok(!valid());card.damaged=false;
  for(const parent of ['c:stash','c:loot','inner:b','missing',null]){
    i.parentOf.set('b',parent);assert.ok(!valid());
  }
  i.parentOf.set('b','c:safe');assert.ok(valid());
});
test('刷卡升门时走远或换卡会回落，完成前保留碰撞，完成后清除标记',()=>{
  const {director:d,door,world,process:p,position,inventory:i,card}=setup();
  try{
    assert.ok(d.tryInteract());
    p.update(1.25);
    assert.ok(door.obs.mesh.position.y>3.4);
    assert.equal(world.obstacles.length,1);
    position.x+=6;p.update(.5);
    assert.equal(door.obs.mesh.position.y,3.4);
    position.x-=6;d.tryInteract();
    i.parentOf.set('a','c:stash');
    i.items.set('other',{...card,uid:'other'});i.parentOf.set('other','c:pocket');
    p.update(2);
    assert.equal(door.open,false);
    assert.ok(d.tryInteract());p.update(2);
    assert.ok(door.open);assert.equal(world.obstacles.length,0);
    assert.equal(world.pois.length,0);
  }finally{d.destroy();}
});
test('满包取卡失败保留模型和拾取点，取消动作不创建卡',()=>{
  const {director:d,inventory:i,process:p}=setup();
  const pickup=d._cardPickup={mesh:{visible:true},cfg:{item:'factory_master',x:32,z:-18}};
  i.createItem=()=>{i.items.set('temp',{});return 'temp'};
  i.addToContainer=()=>({ok:false});
  i.destroyItem=uid=>i.items.delete(uid);
  try{
    d.tryInteract();p.update(.5);assert.equal(pickup.mesh.visible,false);
    p.cancel('受击');assert.equal(pickup.mesh.visible,true);
    d.tryInteract();p.update(1.2);
    assert.equal(i.items.has('temp'),false);
    assert.equal(d._cardPickup,pickup);assert.equal(pickup.mesh.visible,true);
  }finally{d.destroy();}
});
test('手部动作分段，夹住卡后再提起，结束恢复原姿势',()=>{
  assert.equal(interactionPose('raid_keycard',.2).show,false);
  assert.ok(interactionPose('raid_keycard',.58).show);
  assert.equal(interactionPose('raid_card_east',.75).slide,1);
  for(const id of ['reach_loot','raid_power','raid_keycard','bank_card']){
    const end=interactionPose(id,1);
    assert.equal(end.reach,0);assert.equal(end.show,false);
  }
});
test('所有头盔都有独立图块，图集与相对路径可用',()=>{
  const keys=new Set();
  for(const suffix of ['','_light'])for(let n=2;n<=5;n++){
    const spec=artSpec('helmetShell',{id:'lv'+n+suffix});
    const fd=openSync(new URL('../'+spec.url,import.meta.url),'r'); const data=Buffer.alloc(26);readSync(fd,data);closeSync(fd);
    assert.equal(data.readUInt32BE(16),1254);assert.equal(data[25],6);
    keys.add(JSON.stringify(spec));
  }
  assert.equal(keys.size,8);
  assert.match(itemArt('keycards',{id:'bank_vault'}),/supplies.png/);
  assert.match(itemArt('unknown',{iconUrl:'assets/custom.webp'}),/src="assets\/custom.webp"/);
  assert.equal(itemArt('unknown',{},null,null,'?'),'?');
});

