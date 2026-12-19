import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=path=>readFileSync(new URL('../'+path,import.meta.url));

test('角色 GLB 的变形、纹理坐标与关节匹配',()=>{
  const atlas=read('assets/actors/weave.png');
  assert.equal(atlas.toString('ascii',1,4),'PNG');
  assert.equal(atlas.readUInt32BE(16),atlas.readUInt32BE(20));
  for(const id of ['kate','lingna','buwen','yukino','captain']){
    const glb=read('assets/actors/blender/'+id+'.glb');
    const size=glb.readUInt32LE(12),doc=JSON.parse(glb.subarray(20,20+size));
    assert.equal(glb.length,glb.readUInt32LE(8));
    const joint=name=>doc.nodes.find(n=>n.name===name);
    const mesh=name=>doc.meshes[joint(name).mesh];
    const primitive=name=>mesh(name).primitives[0];
    assert.match(doc.asset.generator,/Blender/);
    assert.deepEqual(mesh('eyes').extras.targetNames,['blink','smile','anger','talk']);
    if(id!=='captain')assert.deepEqual(mesh('back-hair').extras.targetNames,['sway']);
    for(const key of ['eyes','back-hair']){
      const part=primitive(key);
      for(const target of part.targets||[]){
        const deltas=doc.accessors[target.POSITION];
        assert.equal(deltas.count,doc.accessors[part.attributes.POSITION].count);
        assert.ok([...deltas.min,...deltas.max].some(n=>Math.abs(n)>.001));
      }
    }
    for(const key of ['uniform','fringe','back-hair','larm','rleg-distal']){
      const {POSITION,TEXCOORD_0}=primitive(key).attributes;
      assert.equal(doc.accessors[TEXCOORD_0].count,doc.accessors[POSITION].count);
    }
    if(id==='buwen')assert.ok(doc.accessors[primitive('fringe').attributes.POSITION].max[1]<.29);
    for(const name of ['larm','rarm','lleg','rleg']){
      const [x,y]=joint(name).translation,[dx,dy]=joint(name+'-distal').translation;
      assert.equal(x,dx);
      assert.ok(Math.abs(y-dy-(name.endsWith('arm')?.33:.48))<.001);
    }
  }
});

import {shieldBlast,shieldSweep,poweredImpact} from '../src/fieldGear.js';
import {blastVehicles} from '../src/rangeVehicle.js';

test('正面盾板可截获高速投掷物，背负后防护方向逆转，碎窗漏过',()=>{
  const shield={dur:1600,windowDur:90};
  const p={angle:0,alive:true,body:{position:{x:0,y:1.2,z:0},halfH:1.2},armor:{shield}};
  const a={x:0,y:1,z:-4},b={...a,z:4};
  assert.equal(shieldSweep(p,a,b).nz,-1);
  assert.equal(shieldSweep(p,a,b,2),null);
  assert.ok(shieldBlast(p,a,1500)<.5 && shield.dur<1600);
  assert.equal(shieldBlast(p,b,1500),1);
  p.shieldStowed=true;
  assert.ok(shieldBlast(p,b,1500)<.5);
  shield.windowDur=0;
  assert.equal(shieldSweep(p,{...b,y:2.05},{...a,y:2.05}),null);
});

test('机甲承受普通弹集火，超载和供电不足留下剩余能量',()=>{
  const exo={active:true,item:{dur:1200,durMax:1200},battery:{dur:460}};
  for(let i=0;i<60;i++)assert.ok(poweredImpact(exo,2400,4,'ballistic').remaining<6);
  assert.ok(exo.active && exo.item.dur<1200 && exo.battery.dur<460);
  assert.ok(poweredImpact(exo,11000,7,'ballistic').snapshot.pierced);
  exo.battery.dur=1;
  assert.equal(poweredImpact(exo,2500,1,'blast').remaining,2325);
  assert.equal(exo.active,false);
});

test('靶场和战局共用三维爆炸伤害，履带中弹也扣结构，闪光无损伤',()=>{
  const tank=()=>({hp:60000,type:'tank',mobility:6500,mesh:{position:{x:0,y:0,z:0}},body:{halfW:1.8,halfD:3.5}});
  const v=tank(),t=tank(),origin={x:1.85,y:.4,z:3};
  const world={fleet:[v],rangeVehicle:t,physics:{raycast:()=>null}};
  blastVehicles(world,origin,5,5400,'flash');
  blastVehicles(world,{...origin,y:12},5,5400,'he');
  assert.equal(v.hp,60000);
  blastVehicles(world,origin,5,5400,'he');
  assert.ok(v.hp<50000&&v.mobility<6500);
  assert.equal(v.hp,t.hp);
  world.physics.raycast=()=>({t:1});
  const old=v.hp;
  blastVehicles(world,{...origin,x:2.5},5,5400,'he');
  assert.ok(old-v.hp<2000);
});
