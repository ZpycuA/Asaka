import test from 'node:test';
import assert from 'node:assert/strict';
import {
  StraightModeRegistry,
  createDefaultModeRegistry,
  validateModeDefinition,
  applyBotAI,
  pvpDeathmatch,
  pvpTeamDeathmatch,
  pveWaves,
  pveExtract,
} from '../src/straight/modes.js';

function mulberry32(seed) {
  let a = seed >>> 0;
  return function rng() {
    a += 0x6D2B79F5;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCtx(mode, ids, opts = {}) {
  const players = new Map();
  ids.forEach((id, index) => {
    players.set(id, {
      id,
      name: id,
      team: mode.teams[index % mode.teams.length],
      hp: 100,
      maxHp: 100,
      score: 0,
      kills: 0,
      deaths: 0,
      alive: true,
      pos: { x: index * 2, y: 1, z: 0 },
      yaw: 0,
      pitch: 0,
      bot: Array.isArray(opts.bots) && opts.bots.includes(id),
    });
  });
  const events = [];
  const ctx = {
    state: { ...(opts.state || {}) },
    players,
    dt: 0,
    now: 0,
    rng: mulberry32(opts.seed || 7),
    emit: (kind, data) => events.push({ kind, ...(data || {}) }),
  };
  mode.setup(ctx);
  return { ctx, events };
}

test('模式注册表注册、查询、列表、反注册', () => {
  const registry = createDefaultModeRegistry();
  assert.deepEqual(registry.ids().sort(), ['pve_extract', 'pve_waves', 'pvp_dm', 'pvp_tdm']);
  assert.equal(registry.get('pvp_dm'), pvpDeathmatch);
  assert.equal(registry.get('missing'), null);
  assert.equal(registry.list().length, 4);
  assert.equal(registry.unregister('pvp_dm'), true);
  assert.equal(registry.unregister('pvp_dm'), false);
  assert.equal(registry.get('pvp_dm'), null);
});

test('模式定义校验会拒绝缺字段与非法 id', () => {
  assert.throws(() => validateModeDefinition(null), /对象/);
  assert.throws(
    () => validateModeDefinition({ ...pvpDeathmatch, id: 'Bad ID' }),
    /模式 id/,
  );
  assert.throws(
    () => validateModeDefinition({ ...pvpDeathmatch, type: 'coop' }),
    /type/,
  );
  assert.throws(
    () => validateModeDefinition({ ...pvpDeathmatch, maxPlayers: 0 }),
    /maxPlayers/,
  );
  assert.throws(
    () => validateModeDefinition({ ...pvpDeathmatch, tick: null }),
    /tick/,
  );
  const registry = new StraightModeRegistry();
  registry.register(pvpDeathmatch);
  assert.throws(() => registry.register(pvpDeathmatch), /已注册/);
});

test('PVP 自由混战：友伤判定、计分、击杀目标与时间胜负', () => {
  const { ctx, events } = makeCtx(pvpDeathmatch, ['a', 'b', 'c']);
  assert.equal(ctx.state.freeForAll, true);
  assert.equal(pvpDeathmatch.canDamage(ctx, ctx.players.get('a'), ctx.players.get('b')), true);
  assert.equal(pvpDeathmatch.canDamage(ctx, ctx.players.get('a'), ctx.players.get('a')), false);

  pvpDeathmatch.onEvent(ctx, { kind: 'kill', killerId: 'a', victimId: 'b' });
  assert.equal(ctx.players.get('a').score, 1);
  assert.equal(ctx.players.get('a').kills, 1);
  assert.equal(ctx.players.get('b').deaths, 1);
  assert.equal(ctx.players.get('b').respawnIn, 3);
  assert.ok(events.some((ev) => ev.kind === 'score'));

  assert.equal(pvpDeathmatch.checkWin(ctx).over, false);
  ctx.players.get('a').score = 29;
  pvpDeathmatch.onEvent(ctx, { kind: 'kill', killerId: 'a', victimId: 'c' });
  const win = pvpDeathmatch.checkWin(ctx);
  assert.equal(win.over, true);
  assert.equal(win.reason, 'score');
  assert.deepEqual(win.winners, ['a']);

  const timed = makeCtx(pvpDeathmatch, ['a', 'b']).ctx;
  timed.state.elapsed = pvpDeathmatch.durationSec;
  timed.players.get('b').score = 4;
  const timedWin = pvpDeathmatch.checkWin(timed);
  assert.equal(timedWin.over, true);
  assert.deepEqual(timedWin.winners, ['b']);
});

test('PVP 两队：队伍编组、无友伤、团队比分与胜利', () => {
  const { ctx } = makeCtx(pvpTeamDeathmatch, ['a', 'b', 'c', 'd']);
  assert.equal(ctx.players.get('a').team, 'blue');
  assert.equal(ctx.players.get('b').team, 'red');
  assert.equal(pvpTeamDeathmatch.canDamage(ctx, ctx.players.get('a'), ctx.players.get('b')), true);
  assert.equal(pvpTeamDeathmatch.canDamage(ctx, ctx.players.get('a'), ctx.players.get('c')), false);

  // 友军击杀不计分
  pvpTeamDeathmatch.onEvent(ctx, { kind: 'kill', killerId: 'a', victimId: 'c' });
  assert.equal(ctx.players.get('a').score, 0);

  const before = ctx.players.get('a').score;
  pvpTeamDeathmatch.onEvent(ctx, { kind: 'kill', killerId: 'a', victimId: 'b' });
  assert.equal(ctx.players.get('a').score, before + 1);

  ctx.players.get('a').score = 19;
  ctx.players.get('c').score = 1;
  pvpTeamDeathmatch.onEvent(ctx, { kind: 'kill', killerId: 'a', victimId: 'b' });
  const win = pvpTeamDeathmatch.checkWin(ctx);
  assert.equal(win.over, true);
  assert.deepEqual(win.winnerTeams, ['blue']);
});

test('PVE 波次：倒计时开波、击杀推进、清场胜利', () => {
  const { ctx, events } = makeCtx(pveWaves, ['a', 'b'], { state: { maxWaves: 1 } });
  assert.equal(ctx.state.phase, 'intermission');
  assert.equal(ctx.state.countdown, 3);

  pveWaves.tick(ctx, 3.1);
  assert.equal(ctx.state.wave, 1);
  assert.equal(ctx.state.phase, 'combat');
  assert.ok(ctx.state.enemies.length > 0);
  assert.ok(events.some((ev) => ev.kind === 'wave_started' && ev.wave === 1));

  for (const enemy of [...ctx.state.enemies]) {
    pveWaves.onEvent(ctx, {
      kind: 'hit',
      targetKind: 'enemy',
      targetId: enemy.id,
      damage: 100,
      attackerId: 'a',
    });
  }
  assert.equal(ctx.state.enemies.filter((e) => e.alive).length, 0);
  assert.equal(ctx.state.kills, ctx.state.enemies.length);
  assert.ok(ctx.players.get('a').score > 0);
  assert.ok(events.some((ev) => ev.kind === 'enemy_killed'));

  pveWaves.tick(ctx, 0.1);
  assert.equal(ctx.state.phase, 'cleared');
  const win = pveWaves.checkWin(ctx);
  assert.equal(win.over, true);
  assert.equal(win.reason, 'cleared');
  assert.deepEqual(win.winners.sort(), ['a', 'b']);
});

test('PVE 波次：全员倒地判负', () => {
  const { ctx } = makeCtx(pveWaves, ['a', 'b'], { state: { maxWaves: 2 } });
  pveWaves.tick(ctx, 0.1); // 还在倒计时
  pveWaves.tick(ctx, 3.1); // 开波
  for (const player of ctx.players.values()) {
    player.alive = false;
    player.hp = 0;
    player.respawnIn = 99;
  }
  pveWaves.tick(ctx, 0.1);
  assert.equal(ctx.state.phase, 'wiped');
  const result = pveWaves.checkWin(ctx);
  assert.equal(result.over, true);
  assert.equal(result.reason, 'wiped');
  assert.deepEqual(result.winners, []);
});

test('PVE 撤离：情报目标、开启撤离点、全员撤离胜利', () => {
  const { ctx, events } = makeCtx(pveExtract, ['a']);
  assert.equal(ctx.state.phase, 'collect');
  for (let i = 0; i < 3; i++) {
    pveExtract.onEvent(ctx, { kind: 'intel', playerId: 'a' });
  }
  assert.equal(ctx.state.intel, 3);
  assert.equal(ctx.state.phase, 'extract');
  assert.ok(events.some((ev) => ev.kind === 'extract_open'));

  pveExtract.onEvent(ctx, { kind: 'extract', playerId: 'a' });
  const win = pveExtract.checkWin(ctx);
  assert.equal(win.over, true);
  assert.equal(win.reason, 'extracted');
  assert.deepEqual(win.winners, ['a']);
  assert.equal(ctx.state.phase, 'extracted');
});

test('PVE 撤离：超时失败', () => {
  const { ctx } = makeCtx(pveExtract, ['a']);
  pveExtract.tick(ctx, pveExtract.durationSec + 1);
  assert.equal(ctx.state.phase, 'failed');
  const result = pveExtract.checkWin(ctx);
  assert.equal(result.over, true);
  assert.equal(result.reason, 'timeout');
});

test('机器人驱动：会移动并发出开火事件', () => {
  const { ctx, events } = makeCtx(pvpDeathmatch, ['human', 'bot1'], { bots: ['bot1'] });
  const bot = ctx.players.get('bot1');
  const startX = bot.pos.x;
  const startZ = bot.pos.z;
  ctx.state.freeForAll = true;
  applyBotAI(ctx, 0.5, { targets: 'players' });
  assert.notEqual(bot.pos.x, startX);
  assert.ok(events.some((ev) => ev.kind === 'bot_fire' && ev.botId === 'bot1'));
  assert.ok(bot.pos.z !== undefined && Number.isFinite(bot.pos.z));
  assert.ok(startZ !== undefined);
});

test('PVE 模式没有友伤', () => {
  const ctx = makeCtx(pveWaves, ['a', 'b']).ctx;
  assert.equal(pveWaves.canDamage(ctx, ctx.players.get('a'), ctx.players.get('b')), false);
  const extractCtx = makeCtx(pveExtract, ['a', 'b']).ctx;
  assert.equal(pveExtract.canDamage(extractCtx, extractCtx.players.get('a'), extractCtx.players.get('b')), false);
});
