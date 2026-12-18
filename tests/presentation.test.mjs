import assert from 'node:assert/strict';
import test from 'node:test';
import {Inventory} from '../src/inventory.js';
import {stowShield,levelDroneCamera,signedTurn} from '../src/equipment.js';
import {samplePulse,syncPulse,tryPulse} from '../src/resonance.js';
import {travelHeading} from '../src/squad.js';
import {finish,reloadPose,resetProp} from '../src/viewPose.js';
import {cast} from '../src/gallery.js';
import {existsSync} from 'node:fs';

test('四张作者原画都有本地文件',()=>{
  for(const c of cast) assert.ok(existsSync(new URL('../imageResourse/'+c.image+'_wm.png',import.meta.url)));
});
test('摘下面罩保持同一个 UID，失败保留原装备',()=>{
  const inv=new Inventory({get:()=>({w:2,h:1,weight:.4,stackLimit:1})});
  const uid=inv.createItem('helmetVisor','lv2');
  assert.ok(inv.equip('helmetVisor',uid).ok);
  const item=inv.items.get(uid);
  item.dur=37;
  assert.equal(stowShield(inv,'outdated'),null);
  item.w=100;
  assert.equal(stowShield(inv,uid),null);
  assert.equal(inv.equipped.helmetVisor,uid);
  assert.equal(inv.parentOf.get(uid),'eq:helmetVisor');
  item.w=2;
  const dest=stowShield(inv,uid);
  assert.ok(dest);
  assert.equal(inv.parentOf.get(uid),'c:'+dest);
  assert.equal(inv.equipped.helmetVisor,null);
  assert.equal(inv.items.get(uid).dur,37);
  assert.equal(inv.items.size,1);
});
test('无人机清掉倾斜和受击偏移，保留朝向',()=>{
  const p={_leanDir:1,leanAmount:.9,leanOffset:.45};
  const camera={yaw:2,setBob(y,z){this.roll=z;this.y=y},setHurtOffset(x,y){this.offset=x+y}};
  levelDroneCamera(p,camera);
  assert.deepEqual([p._leanDir,p.leanAmount,p.leanOffset,camera.roll,camera.y,camera.offset,camera.yaw],[0,0,0,0,0,0,2]);
});
test('跨越负 π 边界走最短弧，队长站定转头时队友驻足',()=>{
  assert.ok(Math.abs(signedTurn(Math.PI-.03,-Math.PI+.03)-.06)<1e-6);
  const p={angle:0,body:{velocity:{x:0,z:0}}}, ally={};
  travelHeading(ally,p,.1);
  p.angle=Math.PI;
  assert.equal(travelHeading(ally,p,.1),0);
  p.body.velocity.x=3;
  const a=travelHeading(ally,p,.1);
  assert.ok(a>0 && a<Math.PI/2);
});
test('Assee 每拍只能互动一次，成功不跨相位，离开或完成后拒绝输入',()=>{
  const event={anchorT:29,anchorPhase:0,anchorStarted:true};
  syncPulse(event,0,true);
  assert.equal(tryPulse(event,.01,90),'miss');
  assert.equal(tryPulse(event,2,90),'wait');
  assert.equal(event.anchorT,29);
  assert.equal(tryPulse(event,6,90),'hit');
  assert.equal(event.anchorT,30);
  event.anchorPhase=1;
  syncPulse(event,7,true);
  assert.ok(samplePulse(event,8.75).ready);
  assert.equal(tryPulse(event,8.75,90),'hit');
  assert.equal(event.anchorT,36);
  syncPulse(event,9,false);
  assert.equal(tryPulse(event,10,90),null);
  event.anchored=true;
  syncPulse(event,12,true);
  assert.equal(tryPulse(event,13,90),null);
});
test('外观按道具区分，动画中断复位，不累积位移',()=>{
  const a=finish('one','pistol'), b=finish('two','sniper');
  assert.notDeepEqual(a,b);
  const group={rotation:{set(){}},position:{set(){}}};
  const part={position:{},rotation:{},userData:{restY:-.1}};
  reloadPose(group,.43,a,part,false);
  assert.ok(part.position.y<-.4);
  resetProp(part);
  assert.equal(part.position.y,-.1);
  assert.equal(part.position.x,0);
  assert.equal(part.rotation.z,0);
});

import {faceOf} from '../src/gallery.js';
import {shareBandage} from '../src/squad.js';
test('角色别名映射同一头像，旁白和未知姓名不冒用角色',()=>{
  assert.equal(faceOf('雪乃'),faceOf('二里缘雪乃'));
  assert.equal(faceOf('布雯·叶'),'buwen');
  assert.equal(faceOf('陌生人'),'');
  assert.equal(faceOf(''),'');
});
test('点名索取物资不能改扣另一人的背包',()=>{
  const body={position:{x:0,z:0}}, receiver={items:new Map()};
  const first={alive:true,body,lootInv:{items:new Map(), transferItem(){throw Error('wrong member')}}};
  const selected={alive:true,body,lootInv:{items:new Map([['b',{table:'medical',uid:'b',defId:'bandage'}]]),
    isCarried(){return true},transferItem(to){to.items.set('new',{});return {ok:true,newUid:'new'}}}};
  const world={time:0,allies:[first,selected],player:{body},_canHandOver:()=>true,
    engine:{app:{inventory:receiver}},_squadSay(){},_hint(){}};
  assert.equal(shareBandage(world,true,first),false);
  assert.equal(receiver.items.size,0);
  assert.ok(shareBandage(world,true,selected));
  assert.equal(receiver.items.get('new').belongsTo,'captain');
});
