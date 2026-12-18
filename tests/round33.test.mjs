import {test} from 'node:test';
import assert from 'node:assert/strict';
import {damageMachine,jamMachines,patrolTick} from '../src/asaka/security.js';
import {RaidDirector} from '../src/asaka/raid.js';
import {actorFrame} from '../src/replay.js';

function scene(){
  const led={material:{color:{setHex(){}}}};
  const unit={body:{position:{x:0,y:.47,z:0},footY:0,velocity:{}},
    route:[{x:0,z:0},{x:0,z:5}],legs:[],phase:0,lock:0,index:1,
    mesh:{position:{set(){}},rotation:{y:0}},hp:4400,led};
  const w={time:0,patrolUnits:[unit],shots:0,blocked:false,
    physics:{raycast(){return w.blocked}},
    player:{alive:true,body:{position:{x:0,y:1.2,z:12}}},
    _raycastBullet(){this.shots++},_playSFXAt(){}};
  return {w,unit,step(n){for(let i=0;i<n;i++){w.time+=.1;patrolTick(w,unit,.1)}}};
}
test('机器犬视线受阻中断锁定；重新锁定后按射击间隔开火',()=>{
  const {unit,w,step}=scene();
  step(6);
  w.blocked=true;step(20);
  assert.equal(w.shots,0);
  w.blocked=false;step(14);
  assert.equal(w.shots,1);
  assert.ok(unit.body.velocity.z>0);
  step(5);assert.equal(w.shots,1);
});
test('EMP 边缘暂停追击、近距摧毁，不能重复扣除',()=>{
  const {unit,w,step}=scene();
  step(6);jamMachines(w,9,.47,0,10,1);
  assert.equal(unit.hp,3600);
  step(100);
  assert.equal(w.shots,0);
  assert.equal(unit.body.velocity.z,0);
  step(40);assert.ok(w.shots>0);
  jamMachines(w,0,.47,0,10,1);
  assert.ok(unit.disabled);
  assert.equal(damageMachine(unit,500),false);
  assert.equal(unit.body.alive,false);
});
test('摄像头毁坏后不再扫描；同一警报仅派遣一次',()=>{
  const {w,unit}=scene();
  let dispatch=0;
  w.engine={content:{get(){return null}}};
  w.dispatchPatrol=()=>dispatch++;
  w.buildStation=()=>({head:{rotation:{}},led:unit.led,body:{},hp:320});
  const raid=new RaidDirector({},w,{sensors:[{x:0,y:2,z:0,yaw:0,sweep:0,range:23}]});
  raid._security(.1);
  damageMachine(w.securityStations[0],350);
  for(let i=0;i<50;i++)raid._security(.1);
  assert.equal(dispatch,0);
  raid._alarm();raid._alarm();
  assert.equal(dispatch,1);
});
test('回放速度按水平分量采样，角色消失后保留记录',()=>{
  const actor={body:{velocity:{x:3,y:6,z:4}}};
  const frame=actorFrame(actor);
  actor.body.velocity.x=0;
  assert.equal(frame.speed,5);
});

import {configureTarget,hitTarget,advanceTarget} from '../src/rangeVehicle.js';
function range(type){
  const v={hp:5000,body:{position:{x:0,z:0},halfW:1.3,halfD:3,yMin:0,yMax:2.6},
    mesh:{position:{x:0,y:0,z:0}},rotor:type==='heli'?{rotation:{y:0}}:null};
  const world={time:0,alerts:0,rangeMoving:true,physics:{bodies:[],raycast:()=>false},
    player:{alive:true,body:{position:{x:0,y:1.2,z:20}}},addAlert(){this.alerts++}};
  configureTarget(v,type);
  return {v,world};
}
test('移动靶视觉与碰撞同步，车轮受损后停止',()=>{
  const {v,world}=range('truck');
  advanceTarget(world,v,.1);
  assert.ok(v.mesh.position.x>0);
  assert.equal(v.mesh.position.x,v.body.position.x);
  const start=v.mesh.position.x;
  assert.match(hitTarget(v,{x:start+1.1,y:.5,z:0},3000),/车轮失效/);
  advanceTarget(world,v,.1);
  assert.equal(v.body.position.x,start);
});
test('雷达照射受障碍、干扰和部件破坏限制',()=>{
  const {v,world}=range('heli');
  world.physics.raycast=()=>true;
  advanceTarget(world,v,.1);
  world.time=3;
  world.physics.raycast=()=>false;
  v.jammedUntil=4;
  advanceTarget(world,v,.1);
  assert.equal(world.alerts,0);
  world.time=5;advanceTarget(world,v,.1);
  assert.equal(world.alerts,1);
  hitTarget(v,{x:0,y:2,z:2},2000);
  world.time=18;advanceTarget(world,v,.1);
  assert.equal(world.alerts,1);
});

import {Inventory} from '../src/inventory.js';
const registry={get:(table,id)=>({id,w:1,h:1,innerW:4,innerH:4,weight:1,stackLimit:1,mag:8,ammoType:'a'})};
test('装具移入仓库后内部物品不再指向新背包',()=>{
  const inv=new Inventory(registry);
  const pack=inv.createItem('backpack','a');
  const other=inv.createItem('backpack','b');
  const child=inv.createItem('medical','x');
  inv.equip('backpack',pack);
  assert.ok(inv.addToContainer('bag',child).ok);
  assert.ok(inv.addToContainer('stash',pack).ok);
  inv.equip('backpack',other);
  assert.equal(inv.parentOf.get(child),'inner:'+pack);
  assert.equal(inv.containers.bag.items.has(child),false);
  assert.ok(inv.addToContainer('pocket',child).ok);
  assert.equal(inv.items.get(pack).innerGrid.items.has(child),false);
});
test('跨库存失败保持嵌套 UID、位置、物权和弹链，成功重新映射所有引用',()=>{
  const a=new Inventory(registry),b=new Inventory(registry);
  const pack=a.createItem('backpack','a');
  const gun=a.createItem('weapons','gun');
  const part=a.createItem('attach','optic');
  const rifle=a.items.get(gun);
  rifle.attachments.sight=part;
  rifle.loaded={queue:['a','b'],qty:2};
  rifle.belongsTo='lingna';
  a.parentOf.set(part,gun);
  assert.ok(a.addToContainer('stash',pack).ok);
  assert.ok(a.addToContainer('inner:'+pack,gun).ok);
  const before=a.serialize();
  assert.equal(a.transferItem(b,pack,'bag').ok,false);
  assert.equal(b.items.size,0);
  assert.deepEqual(a.serialize().items,before.items);
  const result=a.transferItem(b,pack,'eq:backpack');
  assert.ok(result.ok);
  assert.equal(a.items.size,0);
  const next=b.items.get(b.containers.bag.uids[0]);
  assert.equal(next.belongsTo,'lingna');
  assert.deepEqual(next.loaded.queue,['a','b']);
  assert.notEqual(next.attachments.sight,part);
  assert.equal(b.parentOf.get(next.attachments.sight),next.uid);
  assert.equal(b.parentOf.get(next.uid),'c:bag');
});
