import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnIdentity, faceCovered, fractureStage, cracks, updateAim } from '../src/fieldGear.js';
import { stanceTransform, startMove, advanceMove } from '../src/stance.js';

test('混编只在出生时选择，明确身份与共享配置保留',()=>{
  const spec = {mixedPopulation:true,prazer:true,A:2};
  assert.equal(spawnIdentity(spec,{},()=>.75).A,0);
  assert.equal(spawnIdentity(spec,{},()=>.1).A,2);
  assert.equal(spawnIdentity(spec,{prazer:false}).prazer,false);
  assert.equal(spawnIdentity({...spec,charId:'kate'},{},()=>1).prazer,true);
  assert.equal(spec.A,2);
});

test('正面区域随朝向改变，耐久下降时裂纹逐级累积',()=>{
  assert.ok(faceCovered(0,0,-1));
  assert.ok(!faceCovered(0,1,0));
  assert.ok(!faceCovered(0,0,1));
  assert.ok(faceCovered(Math.PI/2,1,0));
  assert.ok(!faceCovered(0,NaN,NaN));
  let size = -1;
  for (const [i,dur] of [100,99,65,40,10,0].entries()) {
    assert.equal(fractureStage({dur,max:100}),i);
    assert.ok(cracks(i).length > size);
    size = cracks(i).length;
  }
});

test('熟练队员更早稳定，切换目标或失去视野时退出瞄准',()=>{
  for(const level of [.2,.9]){
    const unit = {spec:{acc:level},weapon:{def:{}}};
    const target = {};
    const aim = (t,enemy,visible=true)=>updateAim(unit,enemy,t,visible,{composure:level},25);
    aim(1,target);
    aim(1.4,target);
    assert.equal(unit.ads,level>.5);
    aim(2,target);
    assert.ok(unit.ads);
    aim(2.1,{});
    assert.ok(!unit.ads);
    aim(3,target,false);
    assert.ok(!unit.ads);
  }
});

test('滑铲与翻滚消耗体力，拒绝重复输入和空中续滑',()=>{
  for(const kind of ['slide','roll']){
    const actor={body:{velocity:{x:6,z:0},grounded:true},stamina:40};
    assert.ok(startMove(actor,kind,1));
    assert.ok(!startMove(actor,kind,1));
    advanceMove(actor,1.32,false);
    assert.ok(actor.body.velocity.x < 6);
    assert.ok(actor.stamina<40);
    const pose = stanceTransform(actor);
    assert.ok(kind==='roll' ? pose.fold>.9 : pose.slide>.9);
    actor.body.grounded=false;
    advanceMove(actor,1.4,false);
    assert.equal(actor.maneuver,null);
  }
});
