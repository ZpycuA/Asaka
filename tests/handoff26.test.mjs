import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DeploymentBoard} from '../src/asaka/deploy.js';
import {ASAKA_SITES} from '../src/asaka/sites.js';
import {STORY_CHAPTERS} from '../src/story/asaka.prologue.js';

const read = file => readFileSync(new URL('../'+file,import.meta.url),'utf8');
const source = read('src/game.js');
// Run the world methods without importing the WebGL application shell.
function method(name) {
  const start = source.indexOf('\n  '+name+'(');
  assert.ok(start >= 0, name);
  const code = source.slice(start,source.indexOf('\n  }',start)+4);
  return Function('ASAKA_SITES', 'return ({'+code+'}).'+name)(ASAKA_SITES);
}

test('蹲卧、滑铲和翻滚中即使按住跳跃也不会自动登上矮箱',()=>{
  const world={time:1,physics:{raycast:()=>({t:1,body:{yMax:1,halfH:.5}})},
    _climbHeight:()=>2,_pointBlocked:()=>false,_ceilingClearanceAt:()=>1};
  const mantle=method('_tryMantle');
  for(const pose of [{prone:true},{isCrouching:true},{maneuver:{kind:'slide'}},{maneuver:{kind:'roll'}},{}]){
    for(const held of [false,true]){
      const player={...pose,stamina:30,body:{grounded:true,height:2,halfH:1,position:{x:0,y:1,z:0},velocity:{},wake(){}}};
      const before=structuredClone(player.body.position);
      const standing=!Object.keys(pose).length;
      assert.equal(mantle.call(world,player,true,held,{cameraCtl:{yaw:0}}),standing);
      if(!standing){
        assert.deepEqual(player.body.position,before);
        assert.equal(player.stamina,30);
        assert.equal(player._mantleCd,undefined);
      } else assert.ok(player.body.position.y>2);
    }
  }
});

test('城北三点占领、离圈重置、单次收益及下次规划板状态',()=>{
  const layout=JSON.parse(read('maps/asaka_city.json'));
  const app={asakaSave:{data:{credits:0},save(){}}};
  const board=Object.create(DeploymentBoard.prototype);
  Object.assign(board,{_layout:layout,_spawn:{x:0,z:0},_t:(_,fallback)=>fallback});
  const world={time:10,engine:{app},modeId:'asaka',mapId:'asaka_city',regions:structuredClone(ASAKA_SITES.deployRegions),
    player:{alive:true,body:{}},outposts:{},_hint(){},_log(){},_renderOutpostHud(){}};
  for(const name of ['_applyOutpostsToRegions','_captureOutpost','_updateOutposts']) world[name]=method(name);
  const data=method('_outpostBoardData');
  for(const site of ASAKA_SITES.outposts){
    const credits=app.asakaSave.data.credits;
    board._objectives=board._normalizeObjectives(data.call(app).objectives);
    board._objectiveId=site.id;
    const html=board._sideObjectiveHTML();
    assert.ok(html.includes(site.reward+' cp') && html.includes(site.hold+' 秒'));
    assert.equal(board._nearestExit(site).distance, Math.min(...layout.extracts.map(e=>Math.hypot(e.x-site.x,e.z-site.z))));
    world.player.body.position=site;
    world.mapId='factory_slice';
    world._updateOutposts(site.hold);
    assert.equal(world._outpostProgress,0);
    world.mapId='asaka_city';
    world._updateOutposts(2);
    world.enemies=[{alive:true,body:{position:site}}];
    world._updateOutposts(.5);
    assert.ok(world._outpostProgress>0 && world._outpostProgress<2);
    world.player.body.position={x:0,z:0};
    world._updateOutposts(1);
    assert.equal(world._outpostProgress,0);
    world.player.body.position=site;
    world.enemies=[];
    world._updateOutposts(site.hold);
    world._captureOutpost(site);
    assert.equal(app.asakaSave.data.credits,credits+site.reward);
    const next=data.call(app);
    assert.ok(next.regions.find(r=>r.id===site.region).safe);
    board._objectives=board._normalizeObjectives(next.objectives);
    assert.ok(board._sideObjectiveHTML().includes('已控制'));
    assert.ok(!board._sideObjectiveHTML().includes(site.reward+' cp'));
  }
});

test('三条工厂路线和超时分支都交代办公室与南门，画册去向不阻塞银行任务',()=>{
  const brief=STORY_CHAPTERS['asaka.factory_brief'].nodes;
  const after=STORY_CHAPTERS['asaka.factory_after'].nodes;
  function walk(nodes,id,end){
    const seen=new Set();
    while(id!==end){
      assert.ok(nodes[id] && !seen.has(id),id);
      seen.add(id);
      id=nodes[id].next;
    }
    return [...seen].map(k=>nodes[k].text).join('');
  }
  for(const id of [...brief.q01.choices.map(c=>c.next),brief.q01.timeoutNext]){
    assert.match(walk(brief,id,'q02'),/办公室.*南门/s);
  }
  for(const choice of after.q01.choices){
    assert.match(walk(after,choice.next,'i13'),/办公室/);
    assert.equal(!!choice.effects.items,!!choice.effects.flags.kept_sketchbook);
  }
  assert.equal(after.i12.effects.mission.start,'bank_job');
  assert.doesNotMatch(after.i13.summaryText,/死了|画册里的/);
});
