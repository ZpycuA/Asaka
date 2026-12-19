import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Inventory} from '../src/inventory.js';
import {registerDefaultContent} from '../src/content.js';
import {shieldAbsorption} from '../src/fieldGear.js';
import {mountCrew,releaseCrew,crewImpact,board,dismount,canDrive,setupVehicle,fleetTick,vehicleCamera} from '../src/asaka/fleet.js';
import * as constants from '../src/combat-constants.js';
const read=file=>readFileSync(new URL('../'+file,import.meta.url));
const engine=String(read('src/engine.js')),game=String(read('src/game.js'));
const start=engine.indexOf('class ContentRegistry {');
const Registry=Function('return '+engine.slice(start,engine.indexOf('\n}',start)+2))();
const content=new Registry();
registerDefaultContent({content});
test('五个 Blender GLB 文件完整，服装、脸部、眼睛、四肢和顶点色都可加载',()=>{
  for(const id of ['kate','lingna','buwen','yukino','guard']){
    const f=read('assets/actors/blender/'+id+'.glb');
    assert.equal(f.readUInt32LE(8),f.length);
    const n=f.readUInt32LE(12),doc=JSON.parse(f.subarray(20,20+n));
    assert.match(doc.asset.generator,/Blender/);
    assert.equal(doc.buffers[0].byteLength+n+28,f.length);
    let faces=0;
    for(const key of ['head','eyes','fringe','uniform','larm','rarm','lleg','rleg','larm-distal','rarm-distal','lleg-distal','rleg-distal',...id==='guard'?[]:['back-hair']]){
      const joint=doc.nodes.find(node=>node.name===key);
      const p=doc.meshes[joint.mesh].primitives[0];
      const a=doc.accessors[p.attributes.POSITION];
      assert.equal(a.count,doc.accessors[p.attributes.COLOR_0].count);
      assert.ok(a.count>0 && a.max.every(Number.isFinite));
      const idx=doc.accessors[p.indices],offset=28+n+doc.bufferViews[idx.bufferView].byteOffset;
      for(let i=0;i<idx.count;i++)if(f.readUInt16LE(offset+i*2)>=a.count)assert.fail(key);
      faces+=idx.count/3;
    }
    assert.ok(id==='guard'?faces<10000:faces>30000);
  }
});
test('机架助力先于负重准入，断电和脱下立即撤销，跨库存按新装备计算',()=>{
  const inv=new Inventory(content),dst=new Inventory(content);
  inv.maxCarryWeight=25;dst.maxCarryWeight=25;
  const suit=inv.createItem('vestFiber','exo_nipsel'),cell=inv.createItem('battery','exo_cell_hi');
  assert.ok(!inv.equip('special',suit).ok);
  assert.ok(inv.attachToSubSlot(suit,'battery',cell).ok);
  assert.ok(inv.equip('special',suit).ok);
  assert.equal(inv.maxCarryWeight,83);assert.equal(inv.getCarryWeight(),42.55);
  inv.items.get(cell).dur=0;assert.equal(inv.maxCarryWeight,25);
  inv.items.get(cell).dur=90;
  assert.ok(inv.transferItem(dst,suit,'eq:special').ok);
  assert.equal(inv.maxCarryWeight,25);assert.equal(dst.maxCarryWeight,83);
  dst.unequip('special');assert.equal(dst.maxCarryWeight,25);
});
test('盾牌背负减轻负荷，背包拒收，窗口和盾体单独穿透与损坏',()=>{
  const inv=new Inventory(content),uid=inv.createItem('vestFiber','riot_shield');
  assert.ok(inv.equip('special',uid).ok);
  const front=inv.getCarryWeight();inv.shieldBack=true;
  assert.ok(front>inv.getCarryWeight());assert.equal(inv.getItemWeight(uid),25.4);
  assert.equal(inv.addToContainer('pocket',uid,{ignoreWeight:true}).reason,'shield_slot');
  const it=inv.items.get(uid),dur=it.dur;
  assert.ok(shieldAbsorption(it,'windowDur',2400,5)<2400);
  assert.equal(it.dur,dur);
  assert.ok(shieldAbsorption(it,'dur',4500,6)<4500);
  assert.ok(it.dur<dur && it.dur>0);
});
test('负部位生命值治疗后大于零，夹板只固定可治疗的骨折',()=>{
  const Status=Function(...Object.keys(constants),'return '+game.slice(game.indexOf('class EntityStatus {'),game.indexOf('function migratePlateToFiber')))(...Object.values(constants));
  const st=new Status({},false);
  st.parts.legs.hp=-2*st.parts.legs.maxHp;st.parts.legs.fracture=1;
  st.parts.larm.hp=-10;st.parts.larm.fracture=2;
  assert.equal(st.treatFractures(1,true),1);assert.ok(st.parts.legs.hp>0);
  assert.equal(st.parts.larm.fracture,2);
  st.restorePartHp('larm',.04);
  assert.ok(st.parts.larm.hp>0 && st.parts.larm.hp<st.parts.larm.maxHp*.1);
});
function scenario(){
  const actor=()=>({mesh:{},alive:true,body:{position:{x:2,y:1.2,z:0},velocity:{x:0,y:0,z:0},footY:0,halfH:1.2,mask:7,wake(){}}});
  const v={type:'heli',width:2.6,length:6,hp:15000,mobility:3500,body:{position:{}},mesh:{position:{set(x,y,z){Object.assign(this,{x,y,z})}},rotation:{}},cabin:{position:{set(){}},rotation:{}}};
  v.mesh.position.set(0,0,0);setupVehicle(v,{});
  const w={time:1,mapSpec:{size:200},fleet:[v],fleetHud:{},player:actor(),actionProcess:{cancel(){}},physics:{bodies:[]},
    engine:{input:{getMoveVector:()=>({x:0,z:0}),isActive:()=>false},cameraCtl:{follow(x,y,z){this.eye={x,y,z}}}},_hint(){},_pointBlocked:()=>false};
  return {v,w,actor};
}
test('触屏升空、第一人称机舱、结构归零后空中不弹出，着陆后自动撤离',()=>{
  const {v,w}=scenario();assert.ok(board(w,v));
  v.control.add('rise');
  for(let i=0;i<50;i++)fleetTick(w,.02);
  vehicleCamera(w,w.engine.cameraCtl);
  assert.ok(v.mesh.position.y>1);assert.ok(w.engine.cameraCtl.eye.y>2.74);assert.ok(v.cabin.visible);
  v.hp=0;fleetTick(w,.02);assert.equal(w.riding,v);
  for(let i=0;i<200;i++)fleetTick(w,.02);
  assert.equal(w.riding,null);assert.equal(v.mesh.position.y,0);assert.equal(v.driver,null);
  assert.equal(w.player.body.mask,7);assert.equal(v.cabin.visible,false);
});
test('车辆撞击有冲量，接触冷却避免逐帧伤害，乘员可被击穿',()=>{
  const {v,w,actor}=scenario(),ally=actor(),pilot=actor();
  v.speed=8;v.driver=w.player;
  Object.assign(ally.body,{alive:true,radius:.5,userData:{type:'enemy',ref:ally}});
  w.physics.bodies=[ally.body];
  let hits=0;w._damageEnemy=(a,e)=>{assert.ok(e>0);hits++};
  for(let i=0;i<2;i++)canDrive(w,v,1,0,0,0);
  assert.equal(hits,1);assert.ok(ally.body.velocity.z>0);
  v.driver=null;mountCrew(v,pilot);
  v.port={z:3,y:1.6,w:.9,h:.35};v.glassHP=500;
  assert.ok(crewImpact(w,v,{x:0,y:1.6,z:8},{x:0,y:0,z:-1},800,2,w.player));
  assert.equal(hits,2);assert.equal(v.glassHP,0);
  releaseCrew(v);assert.equal(pilot.body.mask,7);assert.ok(pilot.mesh.visible);
});
import {reloadVehicle} from '../src/asaka/fleet.js';
import {GridContainer} from '../src/inventory.js';
test('机枪装填完成才消耗随身弹药，保留弹种顺序，不碰仓库',()=>{
  const {w,v}=scenario(),inventory=new Inventory(content);
  assert.ok(board(w,v));
  w.engine.app={inventory};w.engine.content=content;
  v.loaded.queue.length=0;v.ammo=v.loaded.qty=0;
  for(const [name,id] of [['pocket','762x51'],['pocket','m62'],['stash','m62']]){
    const uid=inventory.createItem('ammo',id,{qty:2});
    assert.ok(inventory.addToContainer(name,uid).ok);
  }
  w.actionProcess={isRunning:()=>false,start:a=>w.job=a};
  reloadVehicle(w);
  assert.equal(v.ammo,0);w.job.onComplete();
  assert.deepEqual(v.loaded.queue,['762x51','762x51','m62','m62']);
  assert.equal(v.ammo,4);assert.equal(inventory.containers.stash.items.size,1);
});
test('护盾丢弃和重新装备保留原件与破窗',()=>{
  const inv=new Inventory(content),uid=inv.createItem('vestFiber','riot_shield');
  inv.equip('special',uid);inv.items.get(uid).windowDur=0;
  const fn=game.slice(game.indexOf('_dropItemToGround(uid) {'),game.indexOf('_spawnExtractAt(ex, ez){'));
  const world=Function('GridContainer','return new class {'+fn+'}')(GridContainer);
  world.engine={app:{inventory:inv}};world.player={body:{position:{x:1,z:1}}};
  world._spawnGroundLoot=()=>world.drop={};world._syncWeaponsFromInventory=world._syncArmorFromInventory=()=>{};
  assert.ok(world._dropItemToGround(uid));
  assert.ok(world.drop.grid.items.has(uid));
  inv.containers.loot=world.drop.grid;inv.parentOf.set(uid,'c:loot');
  assert.ok(inv.equip('special',uid).ok);assert.equal(inv.getItem(uid).windowDur,0);
});
