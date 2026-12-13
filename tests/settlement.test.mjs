import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {AsakaSave} from '../src/asakaSave.js';

const source=readFileSync(new URL('../src/game.js',import.meta.url),'utf8');
const settlement=source.slice(source.indexOf('\n_onMatchEnd(success, stats){'),source.indexOf('\n  _togglePause(force){'));
const menu={};
const callbacks=Function('document','CITY_ROOMS','return ({'+settlement+'})')(
  {getElementById:id=>id==='btn-menu'?menu:null},{asaka_home:{x:0,z:0,d:12}});
function runTest(outcome) {
  const previous=globalThis.localStorage;
  const entries=new Map();
  globalThis.localStorage={getItem:k=>entries.get(k)??null,setItem:(k,v)=>entries.set(k,v),removeItem:k=>entries.delete(k)};
  try {
    const save=new AsakaSave();
    save.newGame();
    save.data.credits=100;
    save.data.flags.factory_lead=true;
    save.data.home.purchased=true;
    save.data.inventory={marker:'before'};
    save.saveCheckpoint('工厂');
    save.data.outposts.relay='player';
    const events=[];
    const visits=[];
    const app={
      ...callbacks,asakaSave:save,
      engine:{save:{data:{credits:9},save(){}},profile:{assess:()=>({rewardMul:1})},bus:{emit:(_,e)=>events.push(e)}},
      inventory:{serialize:()=>({marker:'after'})},
      world:{modeId:'asaka',enemies:[],raidDirector:{intelTaken:outcome!=='missing'}},
      _asakaRaid:{mapId:'factory_slice',mission:'factory_job',flag:'factory_done',story:'asaka.factory_after'},
      _applyBetrayalOutcome(){},_removeDeadAlliesFromRoster(){return [];},_awardSkillExp(){},
      _postBattleDebrief(){},_loadAsakaInventoryFromSave(){},
      _setFieldStage(){},enterAsakaLocation:(location,options)=>visits.push({location,...options}),
      completeMission(id){save.data.missions.done[id]=true;},
      setStoryFlag(id,value){save.data.flags[id]=value;},
    };
    app.world.replayMode=true;
    app._onMatchEnd(true,{kills:1});
    app.world.replayMode=false;
    app._onMatchEnd(outcome!=='death',{kills:0});
    app._onMatchEnd(true,{kills:2});
    const ok=outcome==='won';
    assert.equal(events.length,1);
    assert.equal(events[0].success,ok);
    assert.equal(app.engine.save.data.credits,9);
    assert.equal(save.data.credits,ok?600:100);
    assert.equal(save.data.inventory.marker,ok?'after':'before');
    assert.equal(!!save.data.flags.factory_done,ok);
    assert.equal(!!save.data.missions.done.factory_job,ok);
    assert.equal(app._pendingRaidStory,ok?'asaka.factory_after':undefined);
    assert.equal(!!save.data.checkpoint,!ok);
    if (ok) {
      assert.equal(menu.textContent,'回据点');
      menu.onclick();
      assert.equal(visits.length,1);
      assert.equal(visits[0].story,'asaka.factory_after');
      assert.equal(app._pendingRaidStory,null);
    }
    const read=new AsakaSave();
    assert.equal(read.data.credits,save.data.credits);
    assert.equal(!!read.data.flags.factory_done,ok);
    assert.equal(read.data.outposts.relay,ok?'player':undefined);
  } finally {
    if(previous===undefined) delete globalThis.localStorage;
    else globalThis.localStorage=previous;
  }
}
for (const outcome of ['death','missing','won']) test('工厂结算与重读 '+outcome,()=>runTest(outcome));

test('结果页回据点不能提前触发通用退出监听',()=>{
  assert.ok(!source.includes("getElementById('btn-menu')?.addEventListener("));
});

test('同一排练结果只结算一次，旧档缺少属性时补齐',()=>{
  const method=source.slice(source.indexOf('\n  applyRhythmResult('),source.indexOf('\n  storyCommand('));
  const app=Function('return ({'+method+'})')();
  let saves=0;
  app.asakaSave={data:{},save(){saves++;}};
  const result={character:'lingna',compatibilityDelta:3};
  app.applyRhythmResult(result);
  app.applyRhythmResult(result);
  assert.equal(saves,1);
  assert.equal(app.asakaSave.data.attributes.lingna.compatibility,3);
  app.applyRhythmResult({...result});
  assert.equal(app.asakaSave.data.compatibility.lingna,6);
});
