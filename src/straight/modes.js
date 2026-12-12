/* ============================================================
   Straight 联机 · 模式层
   ------------------------------------------------------------
   纯逻辑，不依赖 Three.js / DOM，可直接单测。
   模式通过 ctx 操作玩家与状态：
     { state, players: Map, dt, now, rng, emit }
   内置四个模式：pvp_dm / pvp_tdm / pve_waves / pve_extract。
   ============================================================ */

export const MODE_TYPES = Object.freeze(['pvp', 'pve']);

const BASE_HP = 100;
const SPAWN_RADIUS = 8;
const BOT_SPEED = 2.4;
const BOT_FIRE_RANGE = 30;

export function spawnPosition(index, rng = Math.random, radius = SPAWN_RADIUS) {
  const golden = 2.399963229728653;
  const angle = index * golden + (rng() - 0.5) * 0.6;
  const dist = radius + (index % 5) * 1.5 + rng() * 2;
  return {
    x: Math.cos(angle) * dist,
    y: 1,
    z: Math.sin(angle) * dist,
  };
}

function eachPlayer(ctx) {
  return [...ctx.players.values()];
}

function alivePlayers(ctx) {
  return eachPlayer(ctx).filter((p) => p.alive);
}

function resetPlayer(ctx, player, index) {
  player.hp = BASE_HP;
  player.maxHp = BASE_HP;
  player.alive = true;
  player.score = player.score || 0;
  player.kills = player.kills || 0;
  player.deaths = player.deaths || 0;
  player.respawnIn = 0;
  player.pos = spawnPosition(index, ctx.rng);
  player.yaw = Math.atan2(-player.pos.x, -player.pos.z);
  player.pitch = 0;
  player.aiTimer = 0;
  player.fireCooldown = 0;
}

function respawn(ctx, player) {
  const index = Math.max(0, [...ctx.players.keys()].indexOf(player.id));
  player.hp = BASE_HP;
  player.alive = true;
  player.respawnIn = 0;
  player.pos = spawnPosition(index + (ctx.state.wave || 0), ctx.rng);
  player.yaw = Math.atan2(-player.pos.x, -player.pos.z);
  player.pitch = 0;
}

function nearestAlive(ctx, from, candidates, predicate = null) {
  let best = null;
  let bestDist = Infinity;
  for (const candidate of candidates) {
    if (!candidate || !candidate.alive || candidate.id === from.id) continue;
    if (predicate && !predicate(candidate)) continue;
    const pos = candidate.pos || candidate;
    const dx = pos.x - from.pos.x;
    const dz = pos.z - from.pos.z;
    const dist = Math.hypot(dx, dz);
    if (dist < bestDist) {
      best = candidate;
      bestDist = dist;
    }
  }
  return { target: best, dist: bestDist };
}

function teamScore(ctx, team) {
  let total = 0;
  for (const player of ctx.players.values()) {
    if (player.team === team) total += player.score || 0;
  }
  return total;
}

function notOver(reason = '') {
  return { over: false, winners: [], reason };
}

/**
 * 通用机器人驱动：巡逻 + 朝目标开火。
 * 模式 tick 调用；真正伤害由网络层消费 'bot_fire' 事件。
 */
export function applyBotAI(ctx, dt, opts = {}) {
  const targetKind = opts.targets === 'enemies' ? 'enemy' : 'player';
  const enemies = targetKind === 'enemy' && Array.isArray(ctx.state.enemies) ? ctx.state.enemies : [];
  const players = eachPlayer(ctx);

  for (const bot of players) {
    if (!bot.bot || !bot.alive) continue;

    bot.aiTimer = (bot.aiTimer ?? 0) - dt;
    if (bot.aiTimer <= 0) {
      bot.aiYaw = ctx.rng() * Math.PI * 2;
      bot.aiTimer = 1.2 + ctx.rng() * 2.2;
    }
    const yaw = bot.aiYaw ?? 0;
    bot.pos.x += Math.cos(yaw) * BOT_SPEED * dt;
    bot.pos.z += Math.sin(yaw) * BOT_SPEED * dt;
    // 简单边界反弹，避免机器人跑出地图
    if (Math.abs(bot.pos.x) > 24) {
      bot.pos.x = Math.sign(bot.pos.x) * 24;
      bot.aiYaw = (bot.aiYaw ?? 0) + Math.PI;
    }
    if (Math.abs(bot.pos.z) > 24) {
      bot.pos.z = Math.sign(bot.pos.z) * 24;
      bot.aiYaw = (bot.aiYaw ?? 0) + Math.PI;
    }

    bot.fireCooldown = (bot.fireCooldown ?? 0) - dt;
    if (bot.fireCooldown > 0) continue;

    const pool = targetKind === 'enemy'
      ? enemies.filter((e) => e.alive)
      : players.filter((p) => p.id !== bot.id && p.alive
        && (ctx.state.freeForAll || p.team !== bot.team));

    const pick = nearestAlive(ctx, bot, pool);
    if (pick.target && pick.dist <= BOT_FIRE_RANGE) {
      bot.yaw = Math.atan2(pick.target.pos.x - bot.pos.x, pick.target.pos.z - bot.pos.z);
      ctx.emit?.('bot_fire', {
        botId: bot.id,
        targetKind,
        targetId: pick.target.id,
        distance: Math.round(pick.dist * 10) / 10,
      });
      bot.fireCooldown = 1.1 + ctx.rng() * 1.3;
    } else {
      bot.fireCooldown = 0.35;
    }
  }
}

/* ------------------------------------------------------------
   模式注册表
   ------------------------------------------------------------ */
export function validateModeDefinition(def) {
  if (!def || typeof def !== 'object') throw new TypeError('模式定义必须是对象');
  if (typeof def.id !== 'string' || !/^[a-z0-9_]{2,32}$/.test(def.id)) {
    throw new TypeError('模式 id 必须是 2-32 位小写字母/数字/下划线');
  }
  if (typeof def.name !== 'string' || !def.name) throw new TypeError('模式 name 不能为空');
  if (typeof def.desc !== 'string') throw new TypeError('模式 desc 必须是字符串');
  if (!MODE_TYPES.includes(def.type)) throw new TypeError(`模式 type 必须是 ${MODE_TYPES.join('/')}`);
  if (!Array.isArray(def.teams) || def.teams.length === 0) throw new TypeError('模式 teams 必须是非空数组');
  if (!def.teams.every((t) => typeof t === 'string' && t)) throw new TypeError('模式 teams 必须都是非空字符串');
  if (!Number.isInteger(def.maxPlayers) || def.maxPlayers < 1 || def.maxPlayers > 64) {
    throw new TypeError('模式 maxPlayers 必须是 1-64 的整数');
  }
  if (!Number.isFinite(def.durationSec) || def.durationSec <= 0) {
    throw new TypeError('模式 durationSec 必须是正数');
  }
  for (const fn of ['setup', 'tick', 'onEvent', 'canDamage', 'scoreFor', 'checkWin']) {
    if (typeof def[fn] !== 'function') throw new TypeError(`模式缺少函数 ${fn}`);
  }
  if (def.teamNames !== undefined && (typeof def.teamNames !== 'object' || def.teamNames === null)) {
    throw new TypeError('模式 teamNames 必须是对象');
  }
  return true;
}

export class StraightModeRegistry {
  constructor() {
    this._modes = new Map();
  }

  register(def) {
    validateModeDefinition(def);
    if (this._modes.has(def.id)) throw new Error(`模式已注册: ${def.id}`);
    this._modes.set(def.id, def);
    return def;
  }

  get(id) {
    return this._modes.get(id) || null;
  }

  list() {
    return [...this._modes.values()];
  }

  unregister(id) {
    return this._modes.delete(id);
  }

  ids() {
    return [...this._modes.keys()];
  }
}

/* ------------------------------------------------------------
   PVP · 自由混战
   ------------------------------------------------------------ */
export const pvpDeathmatch = {
  id: 'pvp_dm',
  name: '自由混战',
  desc: '所有人互为敌人，先达到击杀目标或时间结束时得分最高者获胜。',
  type: 'pvp',
  teams: ['ffa'],
  teamNames: { ffa: '自由' },
  maxPlayers: 12,
  durationSec: 300,

  setup(ctx) {
    const s = ctx.state;
    s.freeForAll = true;
    s.scoreLimit = s.scoreLimit || 30;
    s.respawnSec = s.respawnSec || 3;
    s.elapsed = 0;
    s.matchOver = false;
    let index = 0;
    for (const player of ctx.players.values()) {
      player.team = 'ffa';
      resetPlayer(ctx, player, index++);
    }
  },

  tick(ctx, dt) {
    const s = ctx.state;
    if (s.matchOver) return;
    s.elapsed += dt;
    for (const player of ctx.players.values()) {
      if (player.alive) continue;
      player.respawnIn = (player.respawnIn ?? 0) - dt;
      if (player.respawnIn <= 0) respawn(ctx, player);
    }
    applyBotAI(ctx, dt, { targets: 'players' });
  },

  onEvent(ctx, ev) {
    if (!ev || ev.kind !== 'kill') return;
    const killer = ctx.players.get(ev.killerId);
    const victim = ctx.players.get(ev.victimId);
    if (victim) {
      victim.deaths = (victim.deaths || 0) + 1;
      victim.respawnIn = ctx.state.respawnSec || 3;
    }
    if (!killer || !victim || killer.id === victim.id) return;
    killer.score = (killer.score || 0) + this.scoreFor(ctx, ev);
    killer.kills = (killer.kills || 0) + 1;
    ctx.emit?.('score', { id: killer.id, score: killer.score, victimId: victim.id });
  },

  canDamage(ctx, a, b) {
    return !!(a && b && a.alive && b.alive && a.id !== b.id && !ctx.state.matchOver);
  },

  scoreFor(ctx, ev) {
    return ev && ev.kind === 'kill' ? 1 : 0;
  },

  checkWin(ctx) {
    const s = ctx.state;
    if (s.matchOver) return { over: true, winners: s.winners || [], reason: s.endReason || 'ended' };
    const limit = s.scoreLimit || 30;
    const players = eachPlayer(ctx);
    const best = players.reduce((max, p) => Math.max(max, p.score || 0), 0);
    if (best >= limit) {
      const winners = players.filter((p) => (p.score || 0) === best).map((p) => p.id);
      s.matchOver = true;
      s.winners = winners;
      s.endReason = 'score';
      return { over: true, winners, reason: 'score' };
    }
    if (s.elapsed >= pvpDeathmatch.durationSec) {
      const winners = players.filter((p) => (p.score || 0) === best && best > 0).map((p) => p.id);
      s.matchOver = true;
      s.winners = winners;
      s.endReason = 'time';
      return { over: true, winners, reason: 'time' };
    }
    return notOver();
  },
};

/* ------------------------------------------------------------
   PVP · 两队
   ------------------------------------------------------------ */
export const pvpTeamDeathmatch = {
  id: 'pvp_tdm',
  name: '两队对抗',
  desc: '蓝队与红队对抗，团队击杀先到目标或时间结束时领先者获胜。',
  type: 'pvp',
  teams: ['blue', 'red'],
  teamNames: { blue: '蓝队', red: '红队' },
  maxPlayers: 16,
  durationSec: 480,

  setup(ctx) {
    const s = ctx.state;
    s.freeForAll = false;
    s.scoreLimit = s.scoreLimit || 20;
    s.respawnSec = s.respawnSec || 5;
    s.elapsed = 0;
    s.matchOver = false;
    let index = 0;
    for (const player of ctx.players.values()) {
      if (!pvpTeamDeathmatch.teams.includes(player.team)) {
        player.team = pvpTeamDeathmatch.teams[index % pvpTeamDeathmatch.teams.length];
      }
      resetPlayer(ctx, player, index++);
    }
  },

  tick(ctx, dt) {
    const s = ctx.state;
    if (s.matchOver) return;
    s.elapsed += dt;
    for (const player of ctx.players.values()) {
      if (player.alive) continue;
      player.respawnIn = (player.respawnIn ?? 0) - dt;
      if (player.respawnIn <= 0) respawn(ctx, player);
    }
    applyBotAI(ctx, dt, { targets: 'players' });
  },

  onEvent(ctx, ev) {
    if (!ev || ev.kind !== 'kill') return;
    const killer = ctx.players.get(ev.killerId);
    const victim = ctx.players.get(ev.victimId);
    if (victim) {
      victim.deaths = (victim.deaths || 0) + 1;
      victim.respawnIn = ctx.state.respawnSec || 5;
    }
    if (!killer || !victim || killer.id === victim.id || killer.team === victim.team) return;
    killer.score = (killer.score || 0) + this.scoreFor(ctx, ev);
    killer.kills = (killer.kills || 0) + 1;
    ctx.emit?.('score', { id: killer.id, team: killer.team, score: killer.score });
  },

  canDamage(ctx, a, b) {
    return !!(a && b && a.alive && b.alive && a.team !== b.team && !ctx.state.matchOver);
  },

  scoreFor(ctx, ev) {
    return ev && ev.kind === 'kill' ? 1 : 0;
  },

  checkWin(ctx) {
    const s = ctx.state;
    if (s.matchOver) return { over: true, winners: s.winners || [], reason: s.endReason || 'ended' };
    const limit = s.scoreLimit || 20;
    const scores = pvpTeamDeathmatch.teams.map((team) => ({ team, score: teamScore(ctx, team) }));
    scores.sort((a, b) => b.score - a.score);
    if (scores[0].score >= limit) {
      const winners = scores.filter((t) => t.score === scores[0].score).map((t) => t.team);
      s.matchOver = true;
      s.winners = winners;
      s.winnerTeams = winners;
      s.endReason = 'score';
      return { over: true, winners, winnerTeams: winners, reason: 'score' };
    }
    if (s.elapsed >= pvpTeamDeathmatch.durationSec) {
      const winners = scores.filter((t) => t.score === scores[0].score && t.score > 0).map((t) => t.team);
      s.matchOver = true;
      s.winners = winners;
      s.winnerTeams = winners;
      s.endReason = 'time';
      return { over: true, winners, winnerTeams: winners, reason: 'time' };
    }
    return notOver();
  },
};

/* ------------------------------------------------------------
   PVE · 合作波次
   ------------------------------------------------------------ */
function spawnWave(ctx) {
  const s = ctx.state;
  s.wave += 1;
  const count = Math.min(20, 3 + s.wave * 2);
  const enemies = [];
  for (let i = 0; i < count; i++) {
    const pos = spawnPosition(i + s.wave * 7, ctx.rng, 14);
    enemies.push({
      id: `wave${s.wave}-enemy${i + 1}`,
      wave: s.wave,
      hp: 100,
      maxHp: 100,
      alive: true,
      attackCd: 1 + ctx.rng(),
      pos: { x: pos.x, y: 1, z: pos.z },
    });
  }
  s.enemies = enemies;
  s.phase = 'combat';
  ctx.emit?.('wave_started', { wave: s.wave, enemies: count, maxWaves: s.maxWaves });
}

function updateEnemies(ctx, dt) {
  const s = ctx.state;
  const targets = alivePlayers(ctx);
  if (!s.aliveEnemies) s.aliveEnemies = 0;
  for (const enemy of s.enemies || []) {
    if (!enemy.alive) continue;
    const pick = nearestAlive(ctx, enemy, targets);
    if (!pick.target) continue;
    const dx = pick.target.pos.x - enemy.pos.x;
    const dz = pick.target.pos.z - enemy.pos.z;
    const dist = Math.hypot(dx, dz) || 1;
    if (dist > 1.4) {
      const speed = 1.1;
      enemy.pos.x += (dx / dist) * speed * dt;
      enemy.pos.z += (dz / dist) * speed * dt;
    }
    enemy.attackCd = (enemy.attackCd ?? 0) - dt;
    if (dist <= 1.7 && enemy.attackCd <= 0) {
      enemy.attackCd = 1.4;
      pick.target.hp = Math.max(0, pick.target.hp - 6);
      if (pick.target.hp <= 0) {
        pick.target.alive = false;
        pick.target.deaths = (pick.target.deaths || 0) + 1;
        pick.target.respawnIn = s.respawnSec || 4;
        ctx.emit?.('player_died', { playerId: pick.target.id, by: enemy.id });
      } else {
        ctx.emit?.('player_hit', { playerId: pick.target.id, by: enemy.id, hp: pick.target.hp });
      }
    }
  }
}

export const pveWaves = {
  id: 'pve_waves',
  name: '合作波次',
  desc: '小队守住阵地，清完所有波次即可胜利；全员倒地则失败。',
  type: 'pve',
  teams: ['coop'],
  teamNames: { coop: '合作' },
  maxPlayers: 4,
  durationSec: 600,

  setup(ctx) {
    const s = ctx.state;
    s.freeForAll = false;
    s.maxWaves = s.maxWaves || 5;
    s.wave = 0;
    s.phase = 'intermission';
    s.countdown = 3;
    s.enemies = [];
    s.kills = 0;
    s.elapsed = 0;
    s.respawnSec = 4;
    s.matchOver = false;
    let index = 0;
    for (const player of ctx.players.values()) {
      player.team = 'coop';
      resetPlayer(ctx, player, index++);
    }
  },

  tick(ctx, dt) {
    const s = ctx.state;
    if (s.matchOver || s.phase === 'cleared' || s.phase === 'wiped') return;
    s.elapsed += dt;

    for (const player of ctx.players.values()) {
      if (player.alive) continue;
      player.respawnIn = (player.respawnIn ?? 0) - dt;
      if (player.respawnIn <= 0) respawn(ctx, player);
    }

    if (s.phase === 'intermission') {
      s.countdown = (s.countdown ?? 0) - dt;
      if (s.countdown <= 0) spawnWave(ctx);
    } else if (s.phase === 'combat') {
      updateEnemies(ctx, dt);
      const remains = (s.enemies || []).some((e) => e.alive);
      if (!remains) {
        if (s.wave >= s.maxWaves) {
          s.phase = 'cleared';
          ctx.emit?.('all_cleared', { wave: s.wave, elapsed: s.elapsed });
        } else {
          s.phase = 'intermission';
          s.countdown = 4;
          ctx.emit?.('wave_cleared', { wave: s.wave, next: s.wave + 1 });
        }
      }
    }

    if (!alivePlayers(ctx).length) {
      s.phase = 'wiped';
      ctx.emit?.('team_wiped', { wave: s.wave });
      return;
    }
    applyBotAI(ctx, dt, { targets: 'enemies' });
  },

  onEvent(ctx, ev) {
    if (!ev || ev.kind !== 'hit' || ev.targetKind !== 'enemy') return;
    const s = ctx.state;
    const enemy = (s.enemies || []).find((e) => e.id === ev.targetId);
    if (!enemy || !enemy.alive) return;
    const damage = Number.isFinite(ev.damage) ? Math.max(0, ev.damage) : 0;
    enemy.hp = Math.max(0, enemy.hp - damage);
    if (enemy.hp > 0) {
      ctx.emit?.('enemy_hit', { enemyId: enemy.id, hp: enemy.hp, by: ev.attackerId || null });
      return;
    }
    enemy.alive = false;
    s.kills += 1;
    const attacker = ev.attackerId ? ctx.players.get(ev.attackerId) : null;
    if (attacker) {
      attacker.score = (attacker.score || 0) + this.scoreFor(ctx, { kind: 'enemy_killed' });
      attacker.kills = (attacker.kills || 0) + 1;
    }
    ctx.emit?.('enemy_killed', {
      enemyId: enemy.id,
      by: attacker ? attacker.id : null,
      wave: s.wave,
      remaining: (s.enemies || []).filter((e) => e.alive).length,
    });
  },

  canDamage() {
    return false; // 合作模式没有友伤
  },

  scoreFor(ctx, ev) {
    return ev && ev.kind === 'enemy_killed' ? 1 : 0;
  },

  checkWin(ctx) {
    const s = ctx.state;
    if (s.phase === 'wiped') return { over: true, winners: [], reason: 'wiped' };
    if (s.phase === 'cleared') {
      return {
        over: true,
        winners: alivePlayers(ctx).map((p) => p.id),
        reason: 'cleared',
      };
    }
    if (s.elapsed >= pveWaves.durationSec) {
      return { over: true, winners: [], reason: 'timeout' };
    }
    return notOver();
  },
};

/* ------------------------------------------------------------
   PVE · 合作撤离
   ------------------------------------------------------------ */
function addIntel(ctx, player) {
  const s = ctx.state;
  if (s.phase !== 'collect') return false;
  s.intel = Math.min(s.intelNeeded, s.intel + 1);
  if (player) {
    player.score = (player.score || 0) + pveExtract.scoreFor(ctx, { kind: 'intel' });
  }
  ctx.emit?.('intel_collected', { intel: s.intel, needed: s.intelNeeded, by: player ? player.id : null });
  if (s.intel >= s.intelNeeded) {
    s.phase = 'extract';
    ctx.emit?.('extract_open', { intel: s.intel });
  }
  return true;
}

export const pveExtract = {
  id: 'pve_extract',
  name: '合作撤离',
  desc: '收集三份情报后开启撤离点，所有存活队员抵达撤离点即可获胜。',
  type: 'pve',
  teams: ['coop'],
  teamNames: { coop: '合作' },
  maxPlayers: 4,
  durationSec: 300,

  setup(ctx) {
    const s = ctx.state;
    s.freeForAll = false;
    s.phase = 'collect';
    s.intel = 0;
    s.intelNeeded = s.intelNeeded || 3;
    s.elapsed = 0;
    s.extractedIds = [];
    s.respawnSec = 5;
    s.matchOver = false;
    let index = 0;
    for (const player of ctx.players.values()) {
      player.team = 'coop';
      resetPlayer(ctx, player, index++);
    }
  },

  tick(ctx, dt) {
    const s = ctx.state;
    if (s.matchOver || s.phase === 'extracted' || s.phase === 'failed') return;
    s.elapsed += dt;
    for (const player of ctx.players.values()) {
      if (player.alive) continue;
      player.respawnIn = (player.respawnIn ?? 0) - dt;
      if (player.respawnIn <= 0) respawn(ctx, player);
    }
    if (s.elapsed >= pveExtract.durationSec) {
      s.phase = 'failed';
      ctx.emit?.('extract_failed', { reason: 'timeout' });
    }
    applyBotAI(ctx, dt, { targets: 'players' });
  },

  onEvent(ctx, ev) {
    if (!ev) return;
    if (ev.kind === 'intel' || ev.kind === 'pickup_intel') {
      addIntel(ctx, ev.playerId ? ctx.players.get(ev.playerId) : null);
      return;
    }
    if (ev.kind === 'extract') {
      const s = ctx.state;
      if (s.phase !== 'extract') return;
      const player = ev.playerId ? ctx.players.get(ev.playerId) : null;
      if (!player || !player.alive || s.extractedIds.includes(player.id)) return;
      s.extractedIds.push(player.id);
      player.score = (player.score || 0) + this.scoreFor(ctx, { kind: 'extract' });
      ctx.emit?.('player_extracted', {
        playerId: player.id,
        extracted: s.extractedIds.length,
        alive: alivePlayers(ctx).length,
      });
    }
  },

  canDamage() {
    return false;
  },

  scoreFor(ctx, ev) {
    if (!ev) return 0;
    if (ev.kind === 'intel') return 10;
    if (ev.kind === 'extract') return 50;
    return 0;
  },

  checkWin(ctx) {
    const s = ctx.state;
    if (s.phase === 'failed') return { over: true, winners: [], reason: 'timeout' };
    const alive = alivePlayers(ctx);
    if (s.phase === 'extract' && alive.length > 0
      && alive.every((p) => s.extractedIds.includes(p.id))) {
      s.phase = 'extracted';
      return { over: true, winners: alive.map((p) => p.id), reason: 'extracted' };
    }
    if (s.phase === 'extracted') {
      return { over: true, winners: s.extractedIds.slice(), reason: 'extracted' };
    }
    return notOver();
  },
};

export const BUILTIN_MODES = Object.freeze([
  pvpDeathmatch,
  pvpTeamDeathmatch,
  pveWaves,
  pveExtract,
]);

export function createDefaultModeRegistry() {
  const registry = new StraightModeRegistry();
  for (const mode of BUILTIN_MODES) registry.register(mode);
  return registry;
}
