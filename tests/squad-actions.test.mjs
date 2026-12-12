import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ActionProcess } from '../src/action.js';
import { Inventory } from '../src/inventory.js';
import { areaName, reportContact, shareBandage } from '../src/squad.js';

test('并行动作按通道互斥，帧中取消不误完成或清掉接替动作', () => {
  const actions = new ActionProcess({ _updateProgressUI() {} });
  const events = [];
  actions.start({ id:'main', onComplete:()=>events.push('main') });
  const job = { id:'visor', channel:'shield', duration:0.5,
    onTick:()=>actions.cancelChannel('shield'), onCancel:()=>events.push('cancel'),
    onComplete:()=>events.push('wrong') };
  assert.ok(actions.start(job));
  assert.equal(actions.start(job), false);
  actions.update(0.5);
  assert.equal(actions.getProgress().pct, 0.5);
  assert.ok(actions.start({ id:'return', channel:'shield', duration:0.4, onComplete:()=>events.push('return') }));
  actions.update(0.5);
  assert.deepEqual(events, ['cancel','return','main']);
});

test('工厂按真实地图区分东西门，队友共享报点冷却', () => {
  const cfg = JSON.parse(readFileSync(new URL('../maps/factory_slice.json',import.meta.url))).raid;
  assert.equal(areaName(cfg,{x:-32,z:-18}), '西侧排水闸门');
  assert.equal(areaName(cfg,{x:32,z:-18}), '东侧卷帘门');
  const log = [];
  const w = { time:0, raidDirector:{cfg}, player:{body:{position:{x:0,z:0}}}, _squadSay:(n,t)=>log.push(t) };
  const target = {body:{position:{x:0,z:-16}}};
  reportContact(w,{},target);
  w.time = 8;
  reportContact(w,{},target);
  assert.deepEqual(log,['办公室有人，离你约16米。']);
});

test('分享走真实背包，保留自用，手动可给最后一份，遮挡和满包不丢物', () => {
  const content = {get:()=>({w:1,h:1,weight:0.1,stackLimit:1})};
  const inventory = new Inventory(content), lootInv = new Inventory(content);
  const body = {position:{x:0,z:0}};
  const w = {engine:{app:{inventory}}, time:1, player:{body,status:{isDowned:()=>false,effectiveBleedLevel:()=>1}},
    allies:[{alive:true,body,lootInv}], _canHandOver:()=>true, _hint(){}, _squadSay(){}};
  function add() {
    const uid = lootInv.createItem('medical','bandage');
    assert.ok(lootInv.addToContainer('pocket',uid).ok);
  }
  add();
  assert.equal(shareBandage(w),false);
  add();
  w.time = 10;
  assert.ok(shareBandage(w));
  assert.equal(inventory.items.size,1);
  w._canHandOver = ()=>false;
  assert.equal(shareBandage(w,true),false);
  w._canHandOver = ()=>true;
  const original = inventory.addToContainer;
  inventory.addToContainer = ()=>({ok:false,reason:'no_space'});
  assert.equal(shareBandage(w,true),false);
  assert.equal(lootInv.items.size,1);
  assert.equal(inventory.items.size,1);
  inventory.addToContainer = original;
  assert.ok(shareBandage(w,true));
  assert.equal(lootInv.items.size,0);
  assert.equal(inventory.items.size,2);
});

import { noticeSound } from '../src/squad.js';
test('Moments 多人多帧听见同一事件，只算一次', () => {
  const sound = {x:1,z:2};
  const calls = [];
  const world = {
    _momentHuntingStart() { calls.push('search'); this._momentHunting = true; },
    _momentCatCatch() { calls.push('hunt'); }
  };
  for (let i=0; i<10; i++) noticeSound(world, sound);
  assert.deepEqual(calls, ['search']);
  noticeSound(world, {x:1,z:2});
  assert.deepEqual(calls, ['search','hunt']);
});

import { STORY_CHAPTERS } from '../src/story/asaka.prologue.js';
test('画册三条路径先取单据，再汇入开户任务，只有留证获得画册', () => {
  const nodes = STORY_CHAPTERS['asaka.factory_after'].nodes;
  assert.equal(nodes.i05.next,'i05_page');
  assert.equal(nodes.i05_page.next,'i06');
  assert.equal(nodes.q01.choices.length,3);
  for (const choice of nodes.q01.choices) {
    assert.equal(!!choice.effects.items?.some(i => i.id === 'sketchbook'), choice.next === 'i08_keep');
    let id = choice.next;
    const visited = new Set();
    while (id) {
      assert.ok(!visited.has(id));
      visited.add(id);
      const node = nodes[id];
      assert.ok(node);
      assert.doesNotMatch(node.text,/带上画册/);
      id = node.next;
    }
    assert.ok(visited.has('i12') && visited.has('i13'));
  }
  assert.equal(nodes.i12.effects.mission.start,'bank_job');
});
