import { test } from 'node:test';
import assert from 'node:assert/strict';
import { actorFrame, replayPair, replayAngle, replayWindow } from '../src/replay.js';
import { RhythmAudio } from '../src/story/rhythm-audio.js';
import { RhythmGame } from '../src/story/rhythm.js';

test('回放按录制时间取样，低帧率下仍能播放最后事件和倒地帧',()=>{
  const frames = [0, .15, 4, 12, 12.28].map(t=>({t}));
  const {start,duration}=replayWindow(frames);
  assert.ok(Math.abs(start-.28)<1e-6);
  assert.equal(duration,12);
  assert.equal(replayPair(frames,8).a,.5);
  const final=replayPair(frames,start+duration);
  assert.equal(final.B,frames.at(-1));
  assert.equal(final.a,1);
  assert.equal(replayPair([{t:0},{t:0}],0).a,1);
  assert.ok(Math.abs(replayAngle(3,-3,.5)-Math.PI)<1e-6);
});

test('回放姿态和面罩来自当时的观察者，后续换装不会改写历史',()=>{
  const actor={body:{halfH:.8},isCrouching:true,armor:{visor:{max:150}},
    maneuver:{kind:'slide',progress:.25},_shieldOpen:true};
  const frame=actorFrame(actor);
  actor.maneuver.progress=1;
  actor.armor.visor=null;
  actor.body.halfH=1.2;
  assert.equal(frame.maneuver.progress,.25);
  assert.equal(frame.halfH,.8);
  assert.equal(frame.visorMax,150);
  assert.equal(frame.visorLift,1);
  assert.equal(frame.fov,55);
  assert.equal(actorFrame(actor).visorMax,0);
});

test('静音合奏暂停延后起点，恢复时不会跳过暂停区间的谱面',async()=>{
  const audio=new RhythmAudio({});
  assert.equal(await audio.start(),false);
  const start=audio._fallbackStart;
  audio.shiftClock(5);
  audio.shiftClock(-1);
  assert.equal(audio._fallbackStart,start+5);
  audio.stop();
});

test('重试不复用上一次异步启动的动画循环',async()=>{
  let resolve;
  const audio={start:()=>new Promise(r=>{resolve=r;})};
  let loops=0;
  const el={classList:{add(){},remove(){}}};
  const game=Object.assign(Object.create(RhythmGame.prototype),{
    _audio:audio,chart:{},cfg:{quote:['a']},root:el,elResult:el,elPause:el,
    _resize(){},_resetScore(){},_loop(){loops++;},
  });
  const previous=globalThis.document;
  try {
    globalThis.document={body:el,getElementById:()=>null};
    const task=game.start();
    game._audio={update(){}};
    resolve(true);
    await task;
    assert.equal(loops,0);
  } finally {
    if (previous === undefined) delete globalThis.document;
    else globalThis.document=previous;
  }
});

test('死亡同帧晚到的特效进入记录，重播特效不会再次录制',async()=>{
  const {readFileSync}=await import('node:fs');
  const src=readFileSync(new URL('../src/game.js',import.meta.url),'utf8');
  const methods=src.slice(src.indexOf('\n  _recordReplayFx('),src.indexOf('\n  _recordEnemyCam('));
  const world=Function('return new (class {'+methods+'\n})()')();
  world.time=3;
  world._deathRecord={time:3,fx:[]};
  world._recordReplayFx('explosion',{x:1,y:2,z:3});
  assert.equal(world._deathRecord.fx.length,1);
  let draws=0;
  world._spawnExplosionFX=(x,y,z,silent)=>{
    assert.ok(silent);
    draws++;
    world._recordReplayFx('explosion',{x,y,z});
  };
  world._playReplayFxEvent(world._deathRecord.fx[0],3);
  assert.equal(draws,1);
  assert.equal(world._deathRecord.fx.length,1);
  assert.equal(world._replayFx.length,1);
});
