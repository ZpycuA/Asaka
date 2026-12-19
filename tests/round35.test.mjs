import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {floorGraph} from '../src/asaka/navigation.js';
import {transferLayout} from '../src/asaka/transfer.js';
import {board,dismount,canDrive,fleetTick,setupVehicle} from '../src/asaka/fleet.js';
import {deathRecord,dropFloor,inLootReach} from '../src/combatRecord.js';
import {shieldContact} from '../src/fieldGear.js';
import {suitTick,trackSuitTarget} from '../src/suit.js';
import {checkAction,failureChance,fragmentBurst} from '../src/weaponEffects.js';
const source=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
const layout=transferLayout(JSON.parse(source('maps/factory_slice.json')));
const bodies=layout.obstacles.map(o=>({...o,alive:true,shape:'aabb',position:o,halfW:o.w/2,halfD:o.d/2,surface:o.type}));
test('实图全部楼梯双向连通，跨层绕开厂房墙体',()=>{
  const g=floorGraph(layout.size,bodies,layout.transfer.flights);
  assert.equal(g.links.size,36);
  const route=g.path({x:0,z:80,y:0},{x:-7,z:7,y:7.08});
  assert.equal(route.filter(p=>p.flight).length,2);
  assert.equal(route.at(-1).y,7.08);
  assert.ok(g.path({x:0,z:8,y:0},{x:30,z:-22,y:3.7}).some(p=>p.flight));
});
test('平台分隔物品与玩家',()=>{
  const floorY=dropFloor({staticBodies:bodies},0,47,3.68);
  assert.equal(floorY,3.68);
  const player={position:{x:0,y:4.88,z:47},halfH:1.2};
  assert.equal(inLootReach(player,{x:0,z:47},6),false);
  assert.equal(inLootReach(player,{x:0,z:47,floorY},6),true);
});
test('死亡录像保存击杀者和受害者末帧',()=>{
  const victim={allyName:'玲娜'},killer={spec:{name:'警卫',faction:'guard'}};
  const w={time:10,player:{},enemies:[victim,killer],engine:{i18n:{t:s=>s}},
    _replayBuf:[{t:9,p:{alive:true},enemies:[{alive:true},{alive:true}]}],_replayShots:[{idx:1}],_replayFx:[]};
  const ally=deathRecord(w,victim,killer),player=deathRecord(w,w.player,killer);
  assert.deepEqual(Object.keys(ally),Object.keys(player));
  assert.equal(ally.killerIdx,1);
  assert.equal(ally.frames.at(-1).enemies[0].alive,false);
  assert.equal(w._replayBuf[0].enemies[0].alive,true);
  assert.equal(player.frames.at(-1).p.alive,false);
});
test('背盾与展开方向相反',()=>{
  const p={alive:true,body:{position:{x:0,y:1.2,z:0},halfH:1.2},angle:0,armor:{shield:{dur:100,windowDur:4}}};
  const cast=s=>shieldContact(p,0,1,s*4,0,0,-s,6);
  assert.ok(cast(-1));assert.equal(cast(1),null);
  p.shieldStowed=true;
  assert.ok(cast(1));assert.equal(cast(-1),null);
});
test('头显热保护滞回、低电限制和持续跟踪',()=>{
  const p={exo:{battery:{dur:60,durMax:100}},exoVisor:true,exoAutoFire:true,_exoBootUntil:2},e={};
  assert.ok(!suitTick(p,0,0).ready);assert.ok(suitTick(p,0,3).ready);
  assert.equal(trackSuitTarget(p,e,3),false);assert.ok(trackSuitTarget(p,e,3.5));
  p.suit.heat=100;
  assert.ok(!suitTick(p,.1,4).ready);assert.ok(!suitTick(p,3,7).ready);
  assert.ok(suitTick(p,6,13).ready);p.exo.battery.dur=9;assert.ok(!suitTick(p,0,14).ready);
});
test('装载车驾驶、停车、出口受阻及离车',()=>{
  const position={set(x,y,z){Object.assign(this,{x,y,z});}};
  const v={width:2.6,length:6,type:'truck',hp:100,mobility:10,body:{position:{}},mesh:{position,rotation:{}}};
  position.set(0,0,0);setupVehicle(v,{});
  const b={position:{x:2,y:1.2,z:0},velocity:{},footY:0,halfH:1.2,mask:-1,wake(){}};
  const w={mapSpec:{size:200},time:1,fleetHud:{},engine:{input:{getMoveVector:()=>({x:0,z:-1}),isActive:()=>false},cameraCtl:{}},
    physics:{bodies:[]},player:{body:b,alive:true},actionProcess:{cancel(){}},fleet:[v],_hint(){},_pointBlocked:()=>true};
  assert.ok(board(w,v));for(let i=0;i<40;i++)fleetTick(w,.016);
  assert.ok(position.z>0);assert.equal(dismount(w),false);v.speed=0;
  assert.equal(dismount(w),false);w._pointBlocked=()=>false;
  assert.ok(dismount(w));assert.equal(b.mask,-1);assert.equal(canDrive(w,v,0,0,99,0),false);
});
test('玻纤破片不穿墙跨层，每目标每发仅一次，可流血',()=>{
  const actor=(x,y)=>({alive:true,status:{addWound(){hits.push('bleed')}},body:{position:{x,y,z:0},halfH:1.2}});
  const hits=[],seen=new Set(),w={player:actor(0,5),enemies:[actor(1,1.2),actor(-1,1.2)],
    physics:{raycast:(x,y,z,dx)=>dx<0},_damageEnemy(a){hits.push(a)}};
  for(let i=0;i<9;i++)fragmentBurst(w,w.player,0,.05,0,seen,()=>0);
  assert.deepEqual(hits,[w.enemies[0],'bleed']);
});
test('低概率异常随枪型和热量变化，排障中断保留故障与弹药',()=>{
  const w={item:{defId:'ak762'},def:{feed:'mag'},loaded:{queue:['x']}},states=new WeakMap();
  assert.ok(failureChance(w,0)<failureChance({item:{defId:'mk18'},def:{}},0));
  assert.ok(failureChance(w,80)>failureChance(w,0));assert.ok(failureChance(w,90)<.002);
  assert.equal(checkAction(w,states,0,()=>0),'供弹受阻');
  const game=source('src/game.js'),start=game.indexOf('  _startReload(){');
  const world=Function('return ({'+game.slice(start,game.indexOf('    if (this.time < (this._reloadBlockUntil',start))+'}})')();
  world.currentWeapon=w;world.player={alive:true};world.actionProcess={isRunning:()=>false,start:a=>world.job=a};
  world._playSFX=world._hint=()=>{};
  world._startReload();world.currentWeapon=null;world.job.onComplete();assert.ok(w.item.stoppage);
  world.currentWeapon=w;world._startReload();world.job.onComplete();assert.ok(!w.item.stoppage);
  assert.deepEqual(w.loaded.queue,['x']);
});
test('坦克从炮口检查遮挡，跨越相机视差，弹着回调执行爆炸与射击间隔',()=>{
  const position={set(x,y,z){Object.assign(this,{x,y,z});}};
  const v={width:3.6,length:7,type:'tank',hp:60000,mobility:6500,body:{position:{}},mesh:{position,rotation:{}},turret:{rotation:{}},cannon:{rotation:{},position:{}}};
  position.set(0,0,0);setupVehicle(v,{});
  const b={position:{x:2,y:1.2,z:0},velocity:{},footY:0,halfH:1.2,mask:-1,wake(){}};
  const hits=[],shots=[];
  const w={running:true,time:1,fleetHud:{},engine:{input:{getMoveVector:()=>({x:0,z:0}),isActive:id=>id==='fire'},cameraCtl:{pitch:0,camera:{position:{x:0,y:5,z:-8}}}},
    physics:{bodies:[],raycast(x,y,z,dx,dy,dz){hits.push({y,dy});return {t:y===5?50:7};}},
    player:{body:b,alive:true},actionProcess:{cancel(){}},fleet:[v],_hint(){},_playSFXAt(){},_spawnSpark(){},
    _spawnTracerFlight(...args){args.at(-1)();},_explodeProjectile(pr){shots.push(pr)}};
  assert.ok(board(w,v));
  fleetTick(w,.016);fleetTick(w,.016);
  assert.equal(hits.length,2);assert.ok(hits[1].dy>0);
  assert.equal(shots.length,1);assert.ok(shots[0].pos.z<7.01);
  assert.equal(v.ammo,17);assert.ok(v.cannon.position.z<0);
});
test('从南门到每个控制台均可走到同层互动距离内',()=>{
  const g=floorGraph(layout.size,bodies,layout.transfer.flights);
  for(const t of layout.raid.terminals){
    const end=g.path({...layout.playerSpawn,y:0},t).at(-1);
    assert.ok(end && end.y===t.y && Math.hypot(t.x-end.x,t.z-end.z)<2.8,t.id);
  }
});
