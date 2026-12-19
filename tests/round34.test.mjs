import {itemArt} from '../src/itemArt.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {registerDefaultContent} from '../src/content.js';

const src=name=>readFileSync(new URL('../src/'+name+'.js',import.meta.url),'utf8');
const game=src('game'),engine=src('engine');
const at=engine.indexOf('class ContentRegistry {');
const Registry=Function('return '+engine.slice(at,engine.indexOf('\n}',at)+2))();
const content=new Registry();
registerDefaultContent({content});
import {transferLayout} from '../src/asaka/transfer.js';
import {armorIcon} from '../src/armorIcon.js';

test('动态视场在行走、冲刺和换弹时均可连续更新',()=>{
  const world=Function('isHandling','return ({'+game.slice(game.indexOf('\n_updateSpeedFeedback(dt, isMoving) {'),game.indexOf('\n  _updateScopeOverlay() {'))+'\n})')(()=>false);
  const camera={fov:75,updateProjectionMatrix(){}};
  Object.assign(world,{engine:{renderer:{camera},content:{get(){return {}}}},player:{},time:3,actionProcess:{isRunning(){return false}},_stabilityOf(){return 1}});
  world._updateSpeedFeedback(.016,true);
  assert.equal(camera.fov,73.56);
  world.actionProcess.isRunning=id=>id==='reload';
  world._updateSpeedFeedback(.016,true);
  assert.ok(camera.fov<70);
  for(let i=0;i<120;i++){
    world._sprintProgress=i<60?1:0;
    world.player.isCrouching=i>=60;
    world._updateSpeedFeedback(1/60,true);
  }
  assert.ok(Math.abs(camera.fov-55)<.06);
});
test('物品表在模型预览未就绪时也有图，护具命中独立于图集',()=>{
  for(const t of 'weapons melee attach nade armor ammo helmetShell helmetVisor helmetMount helmetEar vestPlate vestFiber chestRig backpack valuables battery medical keycards'.split(' ')){
    for(const def of content.all(t))assert.match(itemArt(t,def),/<svg|<img/,t+'/'+def.id);
  }
  const icons='头盔壳 面罩 插板 纤维 外骨骼 盾体 观察窗 未知'.split(' ').map(layer=>armorIcon(layer,true));
  assert.equal(new Set(icons).size,8);
  for(const icon of icons)assert.match(icon,/impact-tile.*background-position/);
});
const layout=transferLayout(JSON.parse(readFileSync(new URL('../maps/factory_slice.json',import.meta.url))));
const section=name=>engine.slice(engine.indexOf('class '+name+' {'),engine.indexOf('\n}',engine.indexOf('class '+name+' {'))+2);
const {Body,PhysicsWorld}=Function('clamp',section('SpatialHash')+'\n'+section('Body')+'\n'+engine.slice(engine.indexOf('class PhysicsWorld {'),engine.indexOf('class AudioSystem {'))+'\nreturn {Body,PhysicsWorld}')((v,a,b)=>Math.min(b,Math.max(a,v)));
function walk(x,z,alt,dx,dz,n){
  const physics=new PhysicsWorld();
  const player=physics.add(new Body({x,z,y:alt+.9,radius:.5,height:1.8,restitution:.1,friction:4.6}));
  for(const o of layout.obstacles){
    if(o.x+o.w/2<Math.min(x,x+dx*n)-1||o.x-o.w/2>Math.max(x,x+dx*n)+1||
      o.z+o.d/2<Math.min(z,z+dz*n)-1||o.z-o.d/2>Math.max(z,z+dz*n)+1)continue;
    physics.add(new Body({...o,isStatic:true,shape:'aabb',halfW:o.w/2,halfD:o.d/2}));
  }
  for(let i=0;i<n*10;i++){
    const speed=6/(1-(player.grounded?player.friction:player.airDrag)/60);
    player.velocity.x=dx*speed;
    player.velocity.z=dz*speed;
    physics.step(1/60);
  }
  assert.ok(Math.hypot(player.position.x-x-dx*n,player.position.z-z-dz*n)<.3,JSON.stringify(player.position));
  return +(player.position.y-.9).toFixed(2);
}
test('出生到正门下穿全程无阻，转运桥可连续步行登顶',()=>{
  assert.equal(walk(0,80,0,0,-1,73),0);
  assert.equal(walk(-7,71,0,0,-1,70),7.08);
});
test('东库横桥、外梯、双侧检修梯无需跳跃',()=>{
  assert.equal(walk(-6,49,3.68,1,0,44),3.68);
  assert.equal(walk(84.2,68,0,0,-1,16),3.68);
  assert.equal(walk(-73,58.8,0,1,0,31),3.7);
  for(const sign of [-1,1])assert.equal(walk(sign*13,1.9,0,sign,0,17),3.7);
});

import {RaidDirector} from '../src/asaka/raid.js';
test('屋面不触发入厂或隔层取单，地面交互保持可用',()=>{
  const position={x:4,z:-17,y:7.98};
  const raid=new RaidDirector({},{player:{body:{position,halfH:.9}}},layout.raid);
  raid.stage='intel';
  raid.cinematicActive=false;
  assert.equal(raid._insideBuilding(),false);
  assert.equal(raid._currentAction(),null);
  position.y=.9;
  assert.equal(raid._insideBuilding(),true);
  assert.equal(raid._currentAction().key,'intel');
});

import {ActionProcess} from '../src/action.js';
import {advanceMove} from '../src/stance.js';

test('战局连续帧从键盘切至摇杆，动作、AI、粒子、物理与镜头同步推进',()=>{
  const Input=Function('return '+engine.slice(engine.indexOf('class InputSystem {'),engine.indexOf('class PerformanceMonitor {')))();
  const input=new Input();
  input.keys.add('w');
  input.actions.set('sprint',{keys:['shift']});
  input.keys.add('shift');
  const camera={fov:75,updateProjectionMatrix(){}};
  const physics=new PhysicsWorld();
  const body=physics.add(new Body({z:80,y:.9,height:1.8,radius:.5,mass:70,restitution:.1,friction:4.6}));
  const player={body,alive:true,skills:[],charSpec:content.get('characters','captain'),stamina:100,maxStamina:100,fireCd:0};
  let frames=0,particles=0,ai=0,finished=false;
  const cameraCtl={yaw:0,pitch:0,resetDeathPose(){},follow(x,y,z){assert.equal(z,body.position.z);frames++;}};
  const methods=game.slice(game.indexOf('  update(dt){\n  if (this.replayMode)'),game.indexOf('\n  _updateScopeOverlay() {'));
  const world=Function('advanceMove','isHandling','return new class { '+methods+'\n}') (advanceMove,()=>false);
  Object.assign(world,{running:true,time:0,physics,player,enemies:[],mapSpec:layout,_edge:{},
    engine:{input,cameraCtl,renderer:{camera},content,profile:{get:(k,v)=>v}},
    tasks:{tickSurvive(){}},hud:{update(){}},_particles:{update(){particles++;}},
    _updateEnemies(){ai++;},_stabilityOf(){return 1;},_updateProgressUI(){}});
  // Leave unrelated rendering/audio and AI out of this headless tick.
  for(const [,key] of methods.matchAll(/this\.(\w+)\(/g))world[key]??=()=>{};
  world.actionProcess=new ActionProcess(world);
  world.actionProcess.start({id:'reload',duration:.4,onComplete(){finished=true;}});
  for(let i=0;i<90;i++){
    if(i===45){
      assert.ok(body.position.z<78);
      input.releaseAll();
      input.joystickLeft={visible:true,vector:{x:0,y:-1,magnitude:1}};
      cameraCtl.yaw=Math.PI/2;
    }
    world.update(1/60);
  }
  assert.ok(body.position.x>2);
  assert.ok(finished);
  assert.deepEqual([ai,particles,frames],[90,90,90]);
});
test('两翼检修平台、北线分拣台和屋顶北梯可连续步行',()=>{
  for(const x of [-112,112]){
    assert.equal(walk(x,73,0,0,-1,52),7.08);
    assert.equal(walk(x,-73,0,0,1,52),7.08);
  }
  assert.equal(walk(57,-114,0,-1,0,19),3.68);
  assert.equal(walk(21,-82,0,-1,0,18),3.68);
  assert.equal(walk(0,-82,3.68,0,1,22),7.08);
});
