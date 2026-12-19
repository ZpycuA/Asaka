import {moveForCare, shelter} from './recovery.js';
export function engagementDistance(def,ai,rule,tactic) {
  const reach = def.range || 45;
  const intent = tactic === 'hunt' ? .19 : tactic === 'suppress' ? .52 : .36;
  const ideal = Math.max(ai.keepDistance || 0, reach*intent);
  return Math.min(reach*.86,rule.preferredMax || 60,Math.max(rule.preferredMin || 6,ideal));
}

import {updateAim} from './fieldGear.js';
/* ============================================================
   LaiAsaka Engine · AI 系统（从 game.js 拆出）
   ------------------------------------------------------------
   职责：
     · 敌兵 / 队友 / Boss / Moments 的感知、决策、移动与开火；
     · 战斗状态机：patrol / combat / investigate / flee / aid / loot 等；
     · 和平现场的队友跟随状态机（_updateFieldCompanion）也在这里。
   约束：
     · 只通过 world.* 的公开方法改世界，不直接写存档；
     · 不依赖 game.js 里的任何常量（本地报点由 squad.js 处理）。
   ============================================================ */

import { reportContact, travelHeading } from './squad.js';

export const AISystem = {
  update(world, enemy, dt){
    if (!enemy.alive) return;
    // ★ 训练人偶：只做靶场移动，不进入感知/战斗/闪避/击退状态。
    //   放在最前面，确保激光、狙击镜反光、爆炸击倒都不能让它“跑跑跳跳”。
    if (enemy.trainingDummy) {
      enemy._glintDodgeUntil = 0;
      enemy._knockdownUntil = 0;
      enemy._hitFlinch = 0;
      enemy.isCrouching = false;
      enemy.targetEntity = null;
      enemy.targetPos = null;
      enemy.awareness = 0;
      enemy.state = 'patrol';
      if (enemy.prone) this._setProne(enemy, false);
      if (enemy.status && enemy.status.isDowned()) return;
      this._trainingDummyMove(world, enemy, dt);
      return;
    }
    // ★ 被爆炸/重击击倒：倒地期间不能行动，起身后才重新进入 AI。
    if (enemy._knockdownUntil && world.time < enemy._knockdownUntil) {
      this._setProne(enemy, true);
      enemy.body.velocity.x *= 0.55;
      enemy.body.velocity.z *= 0.55;
      return;
    }
    if (enemy._knockdownUntil && world.time >= enemy._knockdownUntil) {
      enemy._knockdownUntil = 0;
      this._setProne(enemy, false);
      enemy.stunnedUntil = Math.max(enemy.stunnedUntil || 0, world.time + 0.35);
    }
    // ★ 平民：不参战、不索敌；被打中才逃。办事员/柜员也是这一类，可被杀死。
    if (enemy.isCivilian) { this._updateCivilian(world, enemy, dt); return; }
    // 在感知、跟随和交战重新分派状态前推进同一份自救进度。
    if (enemy.state !== 'remove' && enemy.state !== 'selfaid') enemy._care = null;
    if (!world.peaceful && !enemy.status?.isDowned?.() && this._updateCare(world, enemy, dt)) return;
    // ★ 反光不再在这里抢占整帧：由下方补丁段的 _glintReactUntil 处理，
    //   只影响交火移动与散布，感知/索敌/开火照常跑。
    // ★ 抢到 Assee 核心的其他阵营 AI：任务从“交战”切成“带核心离开”。
    if (enemy._asceRunner) { this._asceRunner(world, enemy, dt); return; }
    // ★ 友方 AI 走同一套感知/战斗数据，但跟随与支援逻辑单独处理
    if (enemy.isAlly) {
      // ★ 和平现场（据点/土地管理部/银行/神庙）：走“同伴跟随”状态机，
      //   不再走会散开探索/趴下据枪的战斗 AI。她们要跟着队长去买房、去接头。
      if (world.peaceful) this._updateFieldCompanion(world, enemy, dt);
      else this._updateAlly(world, enemy, dt);
      return;
    }

    if (enemy.status && enemy.status.isDowned()) {
      enemy.body.velocity.x *= 0.9;
      enemy.body.velocity.z *= 0.9;
      return; 
    }

    const ai = enemy.spec.ai || { aggression: 0.5, composure: 0.5, perception: 0.5, opportunism: 0.5 };

    // 无人机也是可被 AI 考虑的目标
    if(enemy.isMoment && !world._momentAggro){
      enemy.targetEntity=null;
      enemy._nadeTargetOverride=null;
      enemy.awareness=0;
      if(['combat','suppress','flank','chase'].includes(enemy.state))enemy.state='investigate';
    }else this._considerDrone(world, enemy, ai, dt);

    // 寻找目标（包含玩家和其他敌人）
    const target = this._findTarget(world, enemy, ai);
    const canSee = !!target;
    const dist = target ? Math.hypot(target.body.position.x - enemy.body.position.x, target.body.position.z - enemy.body.position.z) : Infinity;
    // ★ Prazer AI 会主动开耦合防护；等级越高越倾向 L2。
    if (enemy.spec && enemy.spec.prazer && enemy.status && !enemy.status.isDowned()) {
      // ★ 只有 A≥3 的 Prazer 才会把耦合能铺成 L2 弹道场；A1~2 的常规兵
      //   如果也开 L1（近战吸收 100%），会变成“近战无敌”的怪东西。
      const canField = (enemy.spec.A || 1) >= 3 && (enemy.coupling || 0) > 8;
      const wantProtect = canSee && dist < 60 && canField;
      enemy.protectionHold = wantProtect;
      if (wantProtect && !enemy.protection) enemy.protection = 'L2';
      if (!wantProtect) enemy.coupling = Math.min(enemy.maxCoupling || 100, (enemy.coupling || 0) + dt * 2.5);
    }
    
    if (target) {
      enemy.targetEntity = target;
      this._alertSquad(world, enemy, target, dist);
      this._switchEnemyWeapon(world, enemy, dist, true);

      // ★ 正在翻尸体/救人的单位，一旦看见玩家（近距离）必须立刻中断：
      //   旧版会继续蹲在尸体堆里，玩家看到的就是“看着我傻站着”。
      if (canSee && (enemy.state === 'loot' || enemy.state === 'aid')) {
        enemy.state = 'combat';
        enemy.stateT = 0;
        if (!(enemy.reactionTimer > 0)) {
          enemy.reactionTimer = dist <= 6 ? 0.1 : Math.min(0.5, 0.12 + dist / 90);
        }
      }
    } else {
      enemy.targetEntity = null;
      enemy._overwatch = false;
      enemy._roleTarget = null;
      // 没有视线但本阵营有人标记过：去最后已知位置查看，而不是完全失忆
      const marked = this._findMarkedTarget(world, enemy, 65);
      if (marked) {
        enemy.targetPos = { x: marked.body.position.x, z: marked.body.position.z };
        enemy.awareness = Math.max(enemy.awareness, 0.7);
        if (enemy.state === 'patrol') { enemy.state = 'investigate'; enemy.stateT = 0; }
      }
    }

    // ★ Assee 争夺：被核心信标吸引的阵营会主动向核心/携带者推进，
    //   而不是只在原地“警觉”。这是“其他阵营也在抢”的行为入口。
    if (enemy._asceAggro && !enemy.isMoment) {
      const a = world.asce;
      if (!a || a.resolved) {
        enemy._asceAggro = false;
      } else {
        const corePos = a.droppedAt
          ? { x: a.droppedAt.x, z: a.droppedAt.z }
          : (a.carrierEnemy && a.carrierEnemy.body)
            ? { x: a.carrierEnemy.body.position.x, z: a.carrierEnemy.body.position.z }
            : (world.player && world.player.alive)
              ? { x: world.player.body.position.x, z: world.player.body.position.z }
              : { x: a.x, z: a.z };
        if (!enemy.targetEntity && (enemy.state === 'patrol' || enemy.state === 'investigate' || enemy.state === 'loot')) {
          enemy.state = 'investigate';
          enemy.targetPos = corePos;
        }
        enemy._aiSpeedMul = Math.max(enemy._aiSpeedMul || 1, 1.12);
      }
    }

    // ★ 激光指示器是主动暴露源：敌人看到红点/光束后能反推射手方向。
    //   只在玩家确实开着激光、且敌人对红点或玩家有视线时生效。
    if (!enemy.isAlly && world._laserSpotted && world._laserSpotted(enemy)) {
      enemy.awareness = Math.max(enemy.awareness || 0, 0.9);
      if (!enemy.targetPos || enemy.state === 'patrol' || enemy.state === 'rest') {
        enemy.state = 'investigate';
        enemy.stateT = 0;
      }
      // 激光只能暴露“大致方向”，给 2~4m 的推测误差，不是精确透视。
      //   每 2 秒才更新一次推测点，避免每帧随机抖动导致 AI 原地抽搐。
      if (world.time > (enemy._laserInferAt || 0)) {
        enemy._laserInferAt = world.time + 2;
        enemy.targetPos = {
          x: world.player.body.position.x + (Math.random() - 0.5) * 4,
          z: world.player.body.position.z + (Math.random() - 0.5) * 4,
        };
      }
      const lp = world.player;
      if (lp && lp.body) {
        this._alertSquad(world, enemy, lp, Math.hypot(lp.body.position.x - enemy.body.position.x,
          lp.body.position.z - enemy.body.position.z));
      }
      if (world.time > (enemy._laserBarkAt || 0)) {
        enemy._laserBarkAt = world.time + 10 + Math.random() * 6;
        world._unitBark(enemy, 'alert');
      }
    }

    // ★ 同阵营互救：必须在“没有可见敌人 + 自己近期没挨打 + 该伤员还没被别人认领”时才去。
    //   旧版只要队友倒地就一群人围上去，一颗手雷能清空整队；被玩家打了还继续救。
    if (enemy.state !== 'flee' && enemy.state !== 'remove' && enemy.state !== 'nade') {
      const mate = this._findDownedMate(world, enemy, 16);
      const recentlyHit = !!(enemy._lastDamageAt && world.time - enemy._lastDamageAt < 4);
      if (mate && !canSee && !recentlyHit && this._aiHasAid(enemy)
          && (!mate._aidBy || mate._aidBy === enemy)
          && (!enemy._aidBanUntil || world.time > enemy._aidBanUntil)) {
        enemy.state = 'aid';
        enemy.aidTarget = mate;
        mate._aidBy = enemy;
        enemy._aidT = 0;
      }
    }

    // --- 感知逻辑 ---
    // ★ 识别速度随距离急剧变化：远处需要盯一会儿，贴脸基本是本能反应。
    //   旧版远近视别速率差距不够大，近距离也要按同样的秒数累积警觉度。
    if (canSee) {
      const prox = dist < 12 ? (1 - dist / 12) : 0;
      const reach = enemy.weapon?.def?.range || 0;
      const rate = (1.1 + (ai.perception ?? .5)*2.2 + prox*2.8) /
        (.72 + Math.min(dist*.055, dist <= reach ? 1.25 : 6));
      enemy.awareness = Math.min(1.2, enemy.awareness + dt * rate);
      if (dist <= 5) enemy.awareness = Math.max(enemy.awareness, 0.78);
    } else {
      enemy.awareness = Math.max(0, enemy.awareness - dt * 0.15);
    }

    // --- 状态机切换 ---
    const rule = this._aiRule(world);
    const playerRadius = (world.player && world.player.body) ? (world.player.body.radius || 1.2) : 1.2;
    const meleeRange = Math.max(rule.meleeRange || 2.8, (enemy.body.radius || 1.2) + playerRadius + (rule.spacingMargin || 0.5));
    const keep = ai.keepDistance || 0;
    const stunned = enemy.stunnedUntil && world.time < enemy.stunnedUntil;
    const blinded = enemy.blindedUntil && world.time < enemy.blindedUntil;

    // ★ 脚边有爆炸投掷物：优先逃开（除非已经在逃/撤离）
    if (!stunned && enemy.state !== 'flee') {
      const threat = this._grenadeThreat(world, enemy);
      if (threat) {
        enemy.state = 'flee';
        enemy.stateT = 0;
        const dx = enemy.body.position.x - threat.x;
        const dz = enemy.body.position.z - threat.z;
        const len = Math.hypot(dx, dz) || 1;
        enemy.targetPos = {
          x: enemy.body.position.x + dx / len * 13,
          z: enemy.body.position.z + dz / len * 13,
        };
        enemy._grenadeFleeUntil = world.time + 1.8;
        enemy.awareness = Math.max(enemy.awareness || 0, 0.8);
        if (world.player && world.player.alive) enemy.targetEntity = world.player;
      }
    }

    if (canSee && !stunned && !blinded) {
      // 贴脸：有近战武器就拔刀/尾击；AI 不再在 2.8m 内抱着枪站桩。
      if (dist <= meleeRange && enemy.weapons && enemy.weapons.melee && enemy.state !== 'nade') {
        if (enemy.weapon !== enemy.weapons.melee) {
          enemy.currentSlot = 'melee';
          enemy.weapon = enemy.weapons.melee;
          enemy._weaponLock = world.time + 1.4;
        }
        if (enemy.state !== 'melee') { enemy.state = 'melee'; enemy.stateT = 0; enemy.fireCd = Math.min(enemy.fireCd || 0, 0.15); }
      } else if (keep > 8 && dist < keep * 0.42 && enemy.state !== 'retreat' && enemy.state !== 'flee' && enemy.state !== 'loot' && enemy.state !== 'remove' && enemy.state !== 'nade') {
        enemy.state = 'retreat';
        enemy.stateT = 0;
      } else if (enemy.state === 'melee' && dist > meleeRange + 0.8) {
        enemy.state = 'combat';
        enemy.stateT = 0;
      } else if (enemy.state === 'retreat' && dist > keep * 0.8) {
        enemy.state = 'combat';
        enemy.stateT = 0;
      }
    }

    if (enemy.awareness >= 1.0 && enemy.state !== 'combat' && enemy.state !== 'flee' && enemy.state !== 'melee' && enemy.state !== 'retreat' && enemy.state !== 'drone' && enemy.state !== 'nade' && enemy.state !== 'aid') {
      enemy.state = 'combat';
      const baseReact = (rule.reactionBase || 1.5) - ai.composure * (rule.reactionComposureMul || 1.2);
      // 距离越近，抬枪/确认的时间越短；45m 外才给完整反应时间。
      const reactScale = Math.max(0.08, Math.min(1, dist / 45));
      enemy.reactionTimer = Math.max(0.06, baseReact * reactScale)
        + Math.random() * (rule.reactionJitter || 0.3) * reactScale;
      if (dist <= 6) enemy.reactionTimer = Math.min(enemy.reactionTimer, 0.10 + Math.random() * 0.08);
      enemy.stateT = 0;
    } else if (enemy.awareness < 0.7 && enemy.state === 'combat') {
      enemy.state = 'investigate';
      enemy.stateT = 0;
      if (enemy.targetEntity) {
        enemy.targetPos = { x: enemy.targetEntity.body.position.x, z: enemy.targetEntity.body.position.z };
      }
    }

    const healthPct = enemy.status.healthQuality;
    // Boss 不逃跑、也不自救：阶段与增援由 _bossAbilities 处理
    if (healthPct < 30 && ai.aggression < 0.7 && enemy.state !== 'flee' && !enemy.isBoss) {
      enemy.state = 'flee';
      enemy.stateT = 0;
      enemy.targetPos = (ai.opportunism > 0.4) ? this._findCover(world, enemy, world.player) : null;
    }

    // ★ Boss 技能独立于状态：导弹/召唤/冲刺（黑奈契在近战状态也能突进）
    if (enemy.isBoss && canSee && target) {
      this._bossAbilities(world, enemy, dt, target, dist);
      // 阶段变化时提高侵略性（不改 content 里的原始值，只改运行时副本）
      const prof = this._bossProfile(world, enemy);
      if (prof && this._bossPhase(enemy, prof) > 0) {
        enemy._aiAggroBonus = prof.phaseAggroAdd || 0;
      }
    }
    const effAi = enemy._aiAggroBonus ? Object.assign({}, ai, { aggression: Math.min(1, (ai.aggression || 0.5) + enemy._aiAggroBonus) }) : ai;

    // ★ 投掷物：强 AI 在交战距离内、库存有雷、队友不在爆区时进入投掷状态。
    //   先进入 0.7~1.2s 的投掷前摇，给玩家听到拉环/看到动作后撤的机会。
    if (canSee && !stunned && !blinded && enemy.state === 'combat') {
      this._considerGrenade(world, enemy, target, dist, ai);
    }

    // --- 拾荒/换装：状态不佳或弹尽、且暂时安全时，去搜附近尸体/容器 ---
    if (enemy.state === 'patrol' && enemy.awareness < 0.5) {
      const ammoOut = enemy.weapon && enemy.weapon.loaded && enemy.weapon.loaded.qty <= 0 && enemy.weapon.reserve <= 0;
      if (healthPct < 70 || ammoOut) {
        const src = this._findLootSource(world, enemy);
        if (src) {
          enemy.state = 'loot';
          enemy.lootTarget = src;
          enemy.stateT = 0;
        }
      }
    }

    // --- 危险状态：急性玻纤/燃烧。先判断“先打还是先灭”：
    //   敌人贴脸/自己还健康/够激进 → 继续战斗；否则才停下处理。
    // ★ 自我急救：没有视线（或已退到安全距离）时，受伤 AI 会停下给自己包扎。
    //   旧版只有玩家医疗兵 `_allySupport` 会自愈，普通敌人和医疗兵自己都不会用药。
    const canSelfAid = !enemy.isBoss && (!canSee || (enemy.state === 'retreat' && dist > 18) || (healthPct < 45 && dist > 15));
    if (canSelfAid && enemy.state !== 'selfaid' && enemy.state !== 'nade'
        && enemy.state !== 'aid' && enemy.state !== 'remove' && enemy.state !== 'flee') {
      this._considerSelfAid(world, enemy);
    }

    // ★ 离开交火状态就起身，避免 AI 趴着巡逻/搜索/撤退。
    if (enemy.state !== 'combat') { enemy.ads = false; enemy._aimTarget = null; }
    if (enemy.state !== 'combat' && enemy._sniperAimStart) enemy._sniperAimStart = 0;
    if (enemy.prone && enemy.state !== 'combat' && enemy.state !== 'melee') {
      this._setProne(enemy, false);
      enemy._holdProned = false;
    }

    switch (enemy.state) {
      case 'patrol': this._patrol(world, enemy, dt); break;
      case 'investigate': this._investigate(world, enemy, dt); break;
      case 'combat': this._combat(world, enemy, dt, dist, canSee, effAi); break;
      case 'melee': this._meleeCombat(world, enemy, dt, dist, effAi); break;
      case 'retreat': this._retreat(world, enemy, dt, dist, effAi); break;
      case 'drone': this._attackDrone(world, enemy, dt, effAi); break;
      case 'flee': this._flee(world, enemy, dt, enemy.targetEntity || world.player, effAi); break;
      case 'loot': this._loot(world, enemy, dt); break;
      case 'remove': this._removeFiber(world, enemy, dt); break;
      case 'nade': this._throwEnemyGrenade(world, enemy, dt); break;
      case 'aid': this._aidDowned(world, enemy, dt); break;
      case 'selfaid': this._aidSelf(world, enemy, dt, canSee, dist); break;
      // ★ Moments 的休息状态：在容器周围蹲守、扫描、补弹，不主动开火。
      case 'rest': world._momentRest(world, enemy, dt); break;
    }

    // 被压制：移动速度明显下降，配合射击散布惩罚形成“抬不起头”的效果
    if (enemy.suppressedUntil && world.time < enemy.suppressedUntil) {
      enemy.body.velocity.x *= 0.55;
      enemy.body.velocity.z *= 0.55;
    }

    // 敌方脚步：既进入声纹系统（AI 互相听），也按距离给玩家可听音效
    {
      const sp2 = enemy.body.velocity.x * enemy.body.velocity.x + enemy.body.velocity.z * enemy.body.velocity.z;
      if (sp2 > 1.2 && enemy.body.grounded) {
        enemy._stepTimer = (enemy._stepTimer || 0) - dt;
        if (enemy._stepTimer <= 0) {
          const sprinting = sp2 > 22;
          const crouched = !!enemy.isCrouching;
          enemy._stepTimer = crouched ? 0.9 : (sprinting ? 0.32 : 0.58);
          const intensity = crouched ? 0.05 : (sprinting ? 0.75 : 0.38);
          const range = crouched ? 3 : (sprinting ? 20 : 9);
          world.emitSound('benign', intensity, range, enemy.body.position.x, enemy.body.position.z,
            'enemy', enemy.spec ? enemy.spec.faction : 'nipsel');
          const pd = world.player ? Math.hypot(world.player.body.position.x - enemy.body.position.x,
            world.player.body.position.z - enemy.body.position.z) : 999;
          if (pd < 42) {
            world._playSFXAt('step_' + (crouched ? 'crouch' : (sprinting ? 'run' : 'walk')),
              enemy.body.position.x, enemy.body.position.z,
              { volume: crouched ? 0.22 : (sprinting ? 0.62 : 0.42), maxDist: 42 });
          }
        }
      }
    }

    // 所有移动状态最后统一做障碍规避，避免卡在墙角/门框
    this._separateFriends(world, enemy, dt);
    this._avoidObstacles(world, enemy, dt);

    const half = world.mapSpec.size / 2 - 2;
    enemy.body.position.x = Math.max(-half, Math.min(half, enemy.body.position.x));
    enemy.body.position.z = Math.max(-half, Math.min(half, enemy.body.position.z));

    if (enemy.hitFlash > 0) enemy.hitFlash -= dt;
  },

  _trainingDummyMove(world, enemy, dt) {
    const mode = enemy._rangeSettings?.dummyMoveMode || (world.training && (world.training.dummyMoveMode || (world.training.dummyMove ? 'patrol' : 'still'))) || 'still';
    if (!enemy._dummyHome) {
      const h = enemy.home || { x: enemy.body.position.x, z: enemy.body.position.z };
      enemy._dummyHome = { x: h.x, z: h.z };
    }
    const home = enemy._dummyHome;
    const p = enemy.body.position;

    if (mode === 'still') {
      p.x += (home.x - p.x) * Math.min(1, dt * 4);
      p.z += (home.z - p.z) * Math.min(1, dt * 4);
    } else if (mode === 'random') {
      if (!enemy._dummyTarget || world.time > (enemy._dummyRetarget || 0)) {
        enemy._dummyTarget = {
          x: home.x + (Math.random() * 12 - 6),
          // z 只做小幅随机，避免训练场三道矮墙穿模
          z: home.z + (Math.random() * 3 - 1.5),
        };
        enemy._dummyRetarget = world.time + 2.0 + Math.random() * 2.5;
      }
      const dx = enemy._dummyTarget.x - p.x;
      const dz = enemy._dummyTarget.z - p.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.15) {
        const step = Math.min(dist, 1.8 * dt);
        p.x += dx / dist * step;
        p.z += dz / dist * step;
      } else {
        enemy._dummyRetarget = 0;
      }
    } else {
      // patrol：以出生点为中心的左右巡逻
      if (enemy._dummyPhase === undefined) enemy._dummyPhase = Math.random() * Math.PI * 2;
      const tx = home.x + Math.sin(world.time * 0.9 + enemy._dummyPhase) * 4;
      const dx = tx - p.x;
      const step = Math.max(-2.2 * dt, Math.min(2.2 * dt, dx));
      p.x += step;
      p.z += (home.z - p.z) * Math.min(1, dt * 2);
    }

    // 不穿越地图边界（训练场外墙另有碰撞，这里只做兜底）
    const half = (world.mapSpec ? world.mapSpec.size : 120) / 2 - 3;
    p.x = Math.max(-half, Math.min(half, p.x));
    p.z = Math.max(-half, Math.min(half, p.z));
    // 始终面向玩家，方便近身查看详情/测试护具
    if (world.player && world.player.body) {
      enemy.angle = Math.atan2(
        world.player.body.position.z - p.z,
        world.player.body.position.x - p.x
      );
    }
    enemy.body.velocity.x = 0;
    enemy.body.velocity.z = 0;
  },

  // 同组同阵营的 AI 共享目标：一个看见玩家，附近队友会进入警戒/交战
  _alertSquad(world, enemy, target, dist) {
    if (!enemy.spec || !enemy.spec.faction) return;
    if (enemy._squadAlertAt && world.time - enemy._squadAlertAt < 2.5) return;
    enemy._squadAlertAt = world.time;
    let alerted = 0;
    for (const mate of world.enemies) {
      if (mate === enemy || !mate.alive) continue;
      if (mate.spec.faction !== enemy.spec.faction) continue;
      const d = Math.hypot(mate.body.position.x - enemy.body.position.x, mate.body.position.z - enemy.body.position.z);
      // ★ 只叫醒同一个小队，且只在近距交火时叫：旧版 20m 内、甚至跨小队都能被叫来，
      //   形成“一个人看到玩家，半张图都压过来”的排队枪毙。
      if (d > 13) continue;
      if (enemy.squad && mate.squad !== enemy.squad) continue;
      if (!enemy.squad && d > 8) continue;
      if (++alerted > 3) break;
      if (mate.awareness < 0.75) mate.awareness = 0.75;
      if (!mate.targetEntity || !mate.targetEntity.alive) mate.targetEntity = target;
      // ★ 只给“去查看”的指令，不直接把人推进 combat：
      //   真正是否接战交给 _limitEngagement 的交火名额判断，避免一个哨兵喊来整队。
      if (mate.state === 'patrol' || mate.state === 'investigate') {
        mate.state = 'investigate';
        mate.stateT = 0;
      }
      mate.targetPos = { x: target.body.position.x, z: target.body.position.z };
    }
  },

  // 看见无人机：按性格/感知决定是否值得抬头打它
  _considerDrone(world, enemy, ai, dt) {
    const d = world.drones && world.drones[0];
    if (!d || !d.alive) {
      enemy.droneTarget = null;
      if (enemy.state === 'drone') { enemy.state = 'patrol'; enemy.stateT = 0; }
      return;
    }
    // 友方 AI 不会把自家无人机当目标（以后敌方无人机只要换 owner/faction 就会被当作目标）
    if (enemy.isAlly && d.owner && (d.owner === world.player || d.owner.faction === 'player')) return;
    const rule = this._aiRule(world);
    // ★ 玩家威胁权重：站在敌人面前的活人永远优先于高空无人机。
    //   旧版只要无人机在 16m 内就能把 AI 从 combat 拉走，导致“贴脸还在打飞机”。
    const p = world.player;
    let playerDist = Infinity;
    let playerVisible = false;
    if (p && p.alive && p.body) {
      playerDist = Math.hypot(p.body.position.x - enemy.body.position.x, p.body.position.z - enemy.body.position.z);
      // 只在玩家可能构成近距威胁时才做视线检测，避免每帧对所有敌人打射线。
      if (playerDist < (rule.droneThreatRange || 22) + 6) {
        playerVisible = this._checkLOS(world, enemy, p);
      }
    }
    const recentlyShotByPlayer = !!(enemy._lastDamageByPlayer && world.time - (enemy._lastDamageAt || 0) < 6);
    const playerThreat = (playerVisible && playerDist < (rule.droneThreatRange || 22)) || recentlyShotByPlayer;
    if (playerThreat && playerVisible && playerDist < (rule.droneBreakRange || 13)) {
      if (enemy.state === 'drone') { enemy.state = 'combat'; enemy.stateT = 0; enemy.targetEntity = p; }
      enemy.droneTarget = null;
      enemy._wantsDrone = false;
      return;
    }
    const dx = d.mesh.position.x - enemy.body.position.x;
    const dy = d.mesh.position.y - (enemy.body.position.y + (enemy.body.halfH || 1.2) * 0.75);
    const dz = d.mesh.position.z - enemy.body.position.z;
    const dist = Math.hypot(dx, dy, dz);
    const maxDist = (rule.droneMaxDistBase || 20) + (ai.perception || 0.5) * (rule.droneMaxDistPerception || 18);
    if (dist > maxDist || playerThreat) {
      if (enemy.state === 'drone') { enemy.state = 'combat'; enemy.stateT = 0; }
      enemy.droneTarget = null;
      if (playerThreat) enemy._wantsDrone = false;
      return;
    }
    // 视线被墙体挡住时不会隔墙锁无人机
    if (world.physics.raycast(
      enemy.body.position.x, enemy.body.position.y + (enemy.body.halfH || 1.2) * 0.75, enemy.body.position.z,
      dx, dy, dz, dist,
      body => body.userData && body.userData.type === 'obstacle'
    )) return;

    if (!enemy._droneThink || world.time > enemy._droneThink) {
      enemy._droneThink = world.time + 3.0;
      // 感知高、侵略性低的单位更愿意先处理空中目标；玩家在近处时兴趣再压一档。
      let interest = (rule.droneInterestBase || 0.10)
        + (ai.perception || 0.5) * (rule.droneInterestPerception || 0.28)
        + (ai.composure || 0.5) * (rule.droneInterestComposure || 0.12)
        - (ai.aggression || 0.5) * (rule.droneInterestAggro || 0.18);
      if (playerVisible && playerDist < (rule.droneThreatRange || 22)) interest *= (rule.droneThreatMul || 0.18);
      enemy._wantsDrone = Math.random() < Math.max(0.02, interest);
    }
    if (enemy._wantsDrone && enemy.state !== 'flee' && enemy.state !== 'combat') {
      // ★ 交战中不再为无人机中断当前目标；只有确实空闲/调查时才抬头。
      enemy.droneTarget = d;
      enemy.state = 'drone';
      enemy.stateT = 0;
    }
  },

  _attackDrone(world, enemy, dt, ai) {
    const d = enemy.droneTarget;
    if (!d || !d.alive) { enemy.state = 'patrol'; enemy.droneTarget = null; return; }
    const rule = this._aiRule(world);
    const p = world.player;
    // ★ 玩家近身/刚被玩家击中：立刻放弃无人机转火活人。
    if (p && p.alive && p.body) {
      const pd = Math.hypot(p.body.position.x - enemy.body.position.x, p.body.position.z - enemy.body.position.z);
      const recent = !!(enemy._lastDamageByPlayer && world.time - (enemy._lastDamageAt || 0) < 6);
      if (recent || (pd < (rule.droneBreakRange || 13) && this._checkLOS(world, enemy, p))) {
        enemy.targetEntity = p;
        enemy.state = 'combat';
        enemy.stateT = 0;
        enemy.droneTarget = null;
        enemy._wantsDrone = false;
        return;
      }
    }
    const w = enemy.weapon;
    const feed = w && w.def ? (w.def.launcher ? 'internal' : (w.def.feed || 'mag')) : 'mag';
    const noMag = !!(w && w.item && feed === 'mag' && !(w.item.attachments && w.item.attachments.mag));
    // ★ 打无人机也必须消耗真实弹匣：不能绕过供弹具/弹量凭空生成曳光弹。
    if (!w || !w.loaded || w.loaded.qty <= 0 || noMag) {
      enemy.droneTarget = null;
      if (p && p.alive && this._checkLOS(world, enemy, p)) { enemy.targetEntity = p; enemy.state = 'combat'; }
      else { enemy.state = 'patrol'; }
      return;
    }
    const dx = d.mesh.position.x - enemy.body.position.x;
    const dz = d.mesh.position.z - enemy.body.position.z;
    const dy = d.mesh.position.y - (enemy.body.position.y + 1.2);
    enemy.angle = Math.atan2(dz, dx);
    enemy.body.velocity.x = 0;
    enemy.body.velocity.z = 0;
    enemy.stateT += dt;
    if (enemy.fireCd > 0) enemy.fireCd -= dt;
    if (enemy.fireCd > 0) return;
    // 命中率：感知/镇定决定上限，但距离、无人机高度和横向速度都会显著降低命中。
    // 旧版 75% 命中 + 每 1 秒一枪，70 耐久无人机几秒就被打爆，体感像自动瞄准。
    const dist3d = Math.hypot(dx, dy, dz);
    const rangeFactor = Math.max(0.12, 1 - dist3d / 42);
    const baseChance = 0.05 + (ai.perception || 0.5) * 0.14 + (ai.composure || 0.5) * 0.08;
    const hitChance = Math.max(0.02, Math.min(0.3, baseChance * rangeFactor));
    const ox = enemy.body.position.x;
    const oy = enemy.body.position.y + (enemy.body.halfH || 1.2) * 0.75;
    const oz = enemy.body.position.z;
    // 打偏的曳光弹也要看起来像在“打飞机”，偏移随距离放大
    const missSpread = 0.5 + dist3d * 0.05;
    const tx = d.mesh.position.x + (Math.random() - 0.5) * missSpread * 2;
    const ty = d.mesh.position.y + (Math.random() - 0.5) * missSpread;
    const tz = d.mesh.position.z + (Math.random() - 0.5) * missSpread * 2;
    // ★ 消耗一发真实子弹
    w.loaded.qty = Math.max(0, w.loaded.qty - 1);
    if (Array.isArray(w.loaded.queue) && w.loaded.queue.length > 0) w.loaded.queue.shift();
    if (w.item && w.item.attachments && w.item.attachments.mag && w._inv && w._inv._syncMagLoaded) {
      w._inv._syncMagLoaded(w.item, w.item.attachments.mag);
    }
    world._spawnTracer(ox, oy, oz, tx, ty, tz, 0xffb070);
    if (Math.random() < hitChance) {
      d.durability = Math.max(0, d.durability - (4 + Math.random() * 5));
      world._spawnSpark(tx, ty, tz);
      world._droneInterference(0.4 + Math.random() * 0.3);
      if (d.durability <= 0) {
        world._log('侦察无人机被击落', 'r');
        world._destroyDrone(d);
        enemy.state = 'patrol';
        enemy.droneTarget = null;
        return;
      }
    }
    enemy.fireCd = 0.95 + Math.random() * 1.1;
    // 打一会儿无人机后重新评估，避免所有 AI 一直抬头
    if (enemy.stateT > (rule.droneMaxFocus || 3.2)) {
      enemy.state = 'patrol';
      enemy.droneTarget = null;
      enemy.stateT = 0;
      enemy._wantsDrone = false;
      enemy._droneThink = world.time + 2.5 + Math.random() * 2;
    }
  },

  // AI 武器切换：按距离、目标护甲、弹匣/备弹、武器类别综合评分，而不是只看距离。
  // 旧版“当前枪加 3.5 分”会让 AI 在远距离死抱霰弹枪，或拿着空弹匣不换；
  // 队友和敌人共用这一套评分，避免两边表现割裂。
  _switchEnemyWeapon(world, enemy, dist, canSee) {
    const slots = enemy.weapons;
    if (!slots) return;
    if (enemy._weaponLock && world.time < enemy._weaponLock) return;
    const switchLocked = !!(enemy._weaponSwitchCd && world.time < enemy._weaponSwitchCd);
    const ai = enemy.spec.ai || {};
    const canUse = (w) => !!(w && w.def && !w.def.melee && !w.disabled
      && !(w.item && w.item.damaged)
      && (w.mag === undefined || w.mag > 0 || ((w.reserve || 0) + (w._aiReserve || 0)) > 0));

    // 不同类别的“舒适交战距离”
    const idealRange = (w) => {
      if (!w || !w.def) return 0;
      const d = w.def;
      if (d.launcher) return 26;
      if ((d.pellets || 1) > 1) return 7;
      if ((d.range || 0) >= 250) return 70;
      if ((d.range || 0) >= 120) return 36;
      if ((d.rpm || 0) >= 700) return 15;
      return 20;
    };
    // 当前目标的护甲等级；高护甲时优先高穿透弹种
    let targetArmorLv = 0;
    const tgt = enemy.targetEntity;
    if (tgt && tgt.armor) {
      for (const k of ['shell', 'visor', 'fiber', 'plate']) {
        const a = tgt.armor[k];
        if (a && typeof a.lv === 'number') targetArmorLv = Math.max(targetArmorLv, a.lv);
      }
    }
    const penOf = (w) => {
      if (!w || !w.def) return 0;
      const loadedId = (w.loaded && w.loaded.queue && w.loaded.queue[0]) || w.def.ammoType;
      const ammo = world.engine.content.get('ammo', loadedId) || w.ammoDef || {};
      return (ammo.pen || 0) + (ammo.impulse || 0);
    };
    const scoreWeapon = (key, w) => {
      const d = w.def;
      const cls = this._weaponClass(d);
      const ideal = idealRange(w);
      const magCap = w.magCap || d.mag || 1;
      let score = -Math.abs(dist - ideal) * 0.9;
      // 距离类别修正：近距离奖励霰弹/冲锋枪，远距离奖励步枪/狙击
      if (dist <= 12) {
        if ((d.pellets || 1) > 1) score += 9;
        if (cls === 'smg' || cls === 'pistol') score += 4;
        if (cls === 'sniper') score -= 14;
      } else if (dist >= 45) {
        if (cls === 'sniper') score += 9;
        if (cls === 'rifle') score += 3;
        if ((d.pellets || 1) > 1) score -= 16;
      }
      // 目标护甲：穿透不足时明显扣分，避免对 Lv5 插板死打 9mm
      if (targetArmorLv > 0) score += (penOf(w) - targetArmorLv) * 2.4;
      // 弹匣/备弹：空仓换枪，低弹量降权（影子备弹也算，避免误判为空仓）
      const ammoLeft = (w.reserve || 0) + (w._aiReserve || 0);
      if (w.mag <= 0) score -= ammoLeft > 0 ? 11 : 30;
      else if (w.mag < Math.min(5, magCap * 0.25)) score -= 3;
      if (ammoLeft <= 0 && w.mag <= 1) score -= 8;
      // 切换惯性：当前枪已经可用时不要每秒来回切
      if (key === (enemy.currentSlot || 'primary')) score += 5.5;
      // 性格：高侵略性更愿意贴脸，高镇定更愿意用远距离枪
      if (dist < 18 && (ai.meleeBias || 0) > 0.6) score += 2;
      return score;
    };

    const current = enemy.currentSlot || 'primary';
    let want = current;
    const cur = slots[current];
    const curBroken = !!(cur && (cur.disabled || (cur.item && cur.item.damaged)));
    const curEmpty = !!(cur && cur.def && !cur.def.melee && cur.mag <= 0
      && ((cur.reserve || 0) + (cur._aiReserve || 0)) <= 0);

    if (curBroken || curEmpty) {
      // 当前枪坏了/没弹：所有可用枪里重新评分，不再固定“先副后主”
      let best = null, bestScore = -Infinity;
      for (const key of ['primary', 'secondary']) {
        const w = slots[key];
        if (!canUse(w)) continue;
        const sc = scoreWeapon(key, w);
        if (sc > bestScore) { bestScore = sc; best = key; }
      }
      if (best) want = best;
      else if (slots.melee) want = 'melee';
    } else if (canSee) {
      if (dist <= 2.8 && slots.melee && ((ai.meleeBias || 0) > 0.12 || dist <= 2.2)) {
        want = 'melee';
      } else if (enemy.isAlly || (ai.switchBias || 0) >= 0.45 || targetArmorLv >= 4) {
        // ★ 队友贴脸交火时不要为了 2 分“理论舒适距离”反复换枪：
        //   旧版换枪锁 1.1~1.6s，看起来像“看着敌人发呆”。
        const curClass = (cur && cur.def) ? this._weaponClass(cur.def) : '';
        const keepCurrent = !!(enemy.isAlly && dist < 16 && cur && canUse(cur) && !curBroken
          && curClass !== 'sniper' && curClass !== 'shotgun');
        if (!keepCurrent) {
          let best = current;
          let bestScore = (cur && cur.def) ? scoreWeapon(current, cur) : -Infinity;
          for (const key of ['primary', 'secondary']) {
            if (key === current) continue;
            const w = slots[key];
            if (!canUse(w)) continue;
            const sc = scoreWeapon(key, w) - 2.5; // 非当前枪要付出切换成本
            if (sc > bestScore) { bestScore = sc; best = key; }
          }
          want = best;
        }
      }
    }

    if (want !== current && slots[want]) {
      // ★ 换枪冷却：防止“A 枪分数高→切 A→B 分数高→切 B”来回抖，
      //   旧版可以整场站在玩家面前反复换枪，等同于发呆。
      if (switchLocked && !curBroken && !curEmpty) return;
      enemy.currentSlot = want;
      enemy.weapon = slots[want];
      // 贴脸换枪必须快；远距离才有完整的 1.1~1.6s 换枪动作。
      const lockTime = dist <= 6 ? 0.35 : (enemy.isAlly && dist < 18 ? 0.55 : 1.1);
      enemy._weaponLock = world.time + lockTime + Math.random() * 0.25;
      enemy._weaponSwitchCd = world.time + 2.8 + Math.random() * 1.2;
      enemy.fireCd = Math.max(enemy.fireCd || 0, dist <= 6 ? 0.2 : 0.45);
      // 切枪后先完成一次抬枪，不会瞬间开枪
      enemy.reactionTimer = Math.max(enemy.reactionTimer || 0, dist <= 6 ? 0.06 : 0.18);
    }
  },

  // 附近是否有落地/飞行中的爆炸投掷物：AI 应该躲开，而不是站在原地等炸
  _grenadeThreat(world, enemy) {
    const list = world.projectiles || [];
    let best = null, bestD = 9.5;
    for (const pr of list) {
      if (!pr) continue;
      // 不躲自己刚扔出的投掷物（否则会出现扔完就逃跑的怪行为）。
      if (pr.owner === enemy) continue;
      const d = Math.hypot(pr.pos.x - enemy.body.position.x, pr.pos.z - enemy.body.position.z);
      if (d < bestD) { bestD = d; best = pr; }
    }
    return best ? { pr: best, dist: bestD, x: best.pos.x, z: best.pos.z } : null;
  },

  // 同一目标、同一阵营只保留两个前排。按现有距离排序，距离接近时维持分工。
  _limitEngagement(world, enemy, target, dist) {
    if (!target?.body || enemy.isMoment || enemy.isBoss || !enemy.spec) return false;
    if (enemy._roleTarget === target && world.time < enemy._roleUntil) return enemy._overwatch;
    const pos = target.body.position;
    const team = (world.enemies || []).filter(e => e.alive && e.body && !e.isBoss && !e.isMoment &&
      e.isAlly === enemy.isAlly && e.spec?.faction === enemy.spec.faction &&
      (e === enemy || e.targetEntity === target) && !e.status?.isDowned?.() &&
      !['selfaid','remove','flee','aid'].includes(e.state));
    const score = e => Math.hypot(e.body.position.x-pos.x,e.body.position.z-pos.z)
      + (e._roleTarget === target && e._overwatch ? 1.5 : 0);
    team.sort((a,b)=>score(a)-score(b));
    team.forEach((e,i)=>{
      e._roleTarget = target;
      e._roleUntil = world.time + 1.8;
      e._overwatch = i >= 2;
    });
    return enemy._overwatch;
  },

  _findTarget(world, enemy, ai) {
    // ★ 被闪光/震撼致盲期间视野失效（沉默光锥）
    if (enemy.blindedUntil && world.time < enemy.blindedUntil) return null;
    let bestTarget = null;
    let bestDist = Infinity;
    const eFaction = enemy.spec.faction;

    if(enemy.isMoment && !world._momentAggro)return null;
    const candidates = [world.player, ...world.enemies];

    for (const c of candidates) {
      if (!c?.body || c === enemy || !c.alive || c.status?.isDowned?.() ||
          (c.isMoment && !world._momentAggro)) continue;
      if (c.body && c.body.userData?.type === 'enemy' && c.body.userData.ref === enemy) continue;

      const cFaction = c.faction || (c.spec ? c.spec.faction : 'player');
      if (!world.isHostile(eFaction, cFaction)) continue;
      // ★ 区域控制：安全区不挡子弹，只挡“跨区追击”。敌方可以在边界还击，
      //   但 _aiMoveTo 会阻止他们踏进安全区。
      if (world.regions?.length && enemy.home && !enemy.isBoss && !enemy.isMoment) {
        const leash = (enemy.patrolRadius || 14) + 38;
        if (Math.hypot(enemy.body.position.x - enemy.home.x, enemy.body.position.z - enemy.home.z) > leash) continue;
        if (Math.hypot(c.body.position.x - enemy.home.x, c.body.position.z - enemy.home.z) > leash + 22) continue;
      } 
      // Moments『初等』先警告后开火：被动阶段不把玩家/队友当目标，直到被挑衅
      if (enemy.isMoment && enemy.passiveMoment && !world._momentAggro
          && (c === world.player || cFaction === 'player')) continue;

      const dx = c.body.position.x - enemy.body.position.x;
      const dz = c.body.position.z - enemy.body.position.z;
      const dist = Math.hypot(dx, dz);

      // 视野距离：基础感知 + 武器有效射程。狙击手不会明明拿着 350m 枪却只看到 40m。
      const weaponRange = (enemy.weapon && enemy.weapon.def && enemy.weapon.def.range) || 0;
      let maxDist = Math.min(140, Math.max(18 + ai.perception * 28, weaponRange * 0.8));
      // ★ 环境亮度：夜里没灯时，人眼看不远；室内灯下比野外亮。
      //   这条同时适用于玩家/队友/敌人——AI 不会在深夜隔着 60m 看见人。
      const ambientLight = (world.getAmbientLightFactor ? world.getAmbientLightFactor() : 1);
      maxDist *= 0.22 + 0.78 * Math.max(0, Math.min(1, ambientLight));
      // ★ 战术灯/激光：光源本身就是暴露渠道。开灯的人会被更远地看见，
      //   而且不再完全依赖“正面视野锥”——光会拐进侧面的眼角。
      let lightExposure = 0;
      if (c === world.player && world.getPlayerLightExposure) {
        lightExposure = world.getPlayerLightExposure();
        if (lightExposure > 0) maxDist *= 1 + 0.95 * lightExposure;
      }
      // 低姿态不仅缩小命中框，也应降低被发现的概率：趴下最不明显，蹲伏次之。
      if (c === world.player) {
        if (c.prone) maxDist *= 0.5;
        else if (c.isCrouching) maxDist *= 0.72;
      }
      if (dist > maxDist) continue;

      const angleToTarget = Math.atan2(dz, dx);
      let angleDiff = Math.abs(angleToTarget - enemy.angle);
      if (angleDiff > Math.PI) angleDiff = Math.PI * 2 - angleDiff;
      // ★ 贴脸识别：4m 内不再用视野锥卡人。人都站到脸上了还“没看见”，
      //   在仿真上说不通，也会让玩家觉得 AI 反应慢得诡异。
      if (dist > 4.0) {
        let fov = (Math.PI / 2) + (ai.perception * (Math.PI / 3)) + (dist < 9 ? Math.PI / 4 : 0);
        if (lightExposure > 0) fov += 0.5 * lightExposure;
        if (angleDiff > fov / 2) continue;
      }

      // ★ 安全区/平民区：玩家在里面时不索敌，敌人不会从敌对区一路追进来。
      if (world.isInSafeZone && c.body
          && world.isInSafeZone(c.body.position.x, c.body.position.z)
          && !world.isInSafeZone(enemy.body.position.x, enemy.body.position.z)) continue;
      if (!this._checkLOS(world, enemy, c)) continue;

      // 距离相近时维持仍然可见的目标，避免两人交错时每帧转向。
      const score = c === enemy.targetEntity ? dist * .85 : dist;
      if (score < bestDist) {
        bestDist = score;
        bestTarget = c;
      }
    }
    return bestTarget;
  },

  // ★ 同阵营共享标记：本阵营有人标记过的目标，即使当前没有视线，也知道最后位置。
  //   预留：敌方无人机/侦察技能只要用 world._markEntity(..., 'nipsel') 标记，敌方 AI 自动使用。
  _findMarkedTarget(world, enemy, maxDist = 70) {
    const now = world.time;
    const faction = enemy.spec && enemy.spec.faction;
    if (!faction) return null;
    let best = null, bestD = maxDist;
    if(enemy.isMoment && !world._momentAggro)return null;
    const candidates = [world.player, ...world.enemies];
    for (const c of candidates) {
      if (!c || c === enemy || !c.alive || !c.body) continue;
      if (enemy.isMoment && enemy.passiveMoment && !world._momentAggro) {
        const pf = c === world.player ? 'player' : (c.faction || (c.spec && c.spec.faction));
        if (pf === 'player') continue;
      }
      if (!(c.markedUntil > now)) continue;
      if (!(c.markedAllFactions || (c.markedFaction || 'player') === faction)) continue;
      const cf = c === world.player ? 'player' : (c.faction || (c.spec && c.spec.faction));
      if (!world.isHostile(faction, cf)) continue;
      if (c.body && world.isInSafeZone && world.isInSafeZone(c.body.position.x, c.body.position.z)) continue;
      const d = Math.hypot(c.body.position.x - enemy.body.position.x, c.body.position.z - enemy.body.position.z);
      if (d < bestD) { bestD = d; best = c; }
    }
    return best;
  },

  // ★ 同阵营分离：避免两三个人挤成一团互相挡枪线，最后全都不开火。
  //   只做很小的位置修正，不接管寻路；后面仍会过碰撞与地图边界。
  _separateFriends(world, enemy, dt) {
    if (!enemy || !enemy.body) return;
    let sx = 0, sz = 0, n = 0;
    const list = world.enemies || [];
    for (const o of list) {
      if (!o || o === enemy || !o.alive || !o.body) continue;
      if (!!o.isAlly !== !!enemy.isAlly) continue;
      const dx = enemy.body.position.x - o.body.position.x;
      const dz = enemy.body.position.z - o.body.position.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.05 && d < 2.0) {
        const w = (2.0 - d) / 2.0;
        sx += (dx / d) * w;
        sz += (dz / d) * w;
        n++;
      }
    }
    if (!n) {
      if (enemy._clumpT) enemy._clumpT = 0;
      return;
    }
    enemy._clumpT = (enemy._clumpT || 0) + dt;
    const push = Math.min(1.4, 0.35 + enemy._clumpT) * (enemy.spec && enemy.spec.speed ? enemy.spec.speed : 4);
    enemy.body.position.x += (sx / n) * push * dt;
    enemy.body.position.z += (sz / n) * push * dt;
    // 挤在一起时不要还保持“原地瞄准”的姿态：给一点侧移，让枪线错开。
    if (enemy._clumpT > 0.35) {
      const side = enemy._flankSlot || (enemy._flankSlot = Math.random() < 0.5 ? -1 : 1);
      enemy.body.position.x += (-sz / Math.max(0.01, Math.hypot(sx, sz))) * side * 0.9 * dt;
      enemy.body.position.z += (sx / Math.max(0.01, Math.hypot(sx, sz))) * side * 0.9 * dt;
    }
  },

  // 障碍规避：所有状态在写入速度后统一过一遍，防止 AI 顶着墙角“原地巡逻”
  _avoidObstacles(world, enemy, dt) {
    if(world.layout?.transfer && enemy._guidedAt===world.time)return;
    const vx = enemy.body.velocity.x;
    const vz = enemy.body.velocity.z;
    const sp = Math.hypot(vx, vz);
    if (sp < 0.05) {
      // 已经贴着障碍停住时，速度为零也要尝试抬腿上台阶，否则永远卡在坎前。
      if ((enemy._blockedT || 0) > 0.35) {
        enemy._stepTryT = (enemy._stepTryT || 0) - dt;
        if (enemy._stepTryT <= 0) {
          enemy._stepTryT = 0.55;
          const ax = Math.cos(enemy.angle || 0), az = Math.sin(enemy.angle || 0);
          if (world._aiTryStepUp && world._aiTryStepUp(enemy, ax, az)) {
            enemy._blockedT = 0;
            enemy._stuckT = 0;
            enemy._navPath = null;
            return;
          }
        }
      }
      enemy._stuckT = 0;
      return;
    }
    const ux = vx / sp, uz = vz / sp;
    const px = enemy.body.position.x;
    const py = enemy.body.position.y;
    const pz = enemy.body.position.z;
    const radius = Math.max(0.55, enemy.body.radius || 1);
    const lowY = py - (enemy.body.halfH || 1.2) + 0.45;
    const probe = (ax, az, len, yy) => {
      const hit = world.physics.raycast(px, yy !== undefined ? yy : py, pz, ax, 0, az, len,
        body => body.userData && body.userData.type === 'obstacle');
      return hit ? hit.t : Infinity;
    };
    const probeBoth = (ax, az, len) => Math.min(probe(ax, az, len, py), probe(ax, az, len, lowY));
    const forward = probeBoth(ux, uz, 1.6 + radius);
    if (forward >= 1.6 + radius) {
      // 正常移动；用位移检测兜底“贴着墙滑动但完全不动”
      if (!enemy._avoidLast) enemy._avoidLast = { x: px, z: pz, t: 0 };
      enemy._avoidLast.t += dt;
      if (enemy._avoidLast.t > 0.45) {
        const moved = Math.hypot(px - enemy._avoidLast.x, pz - enemy._avoidLast.z);
        if (moved < 0.06) enemy._stuckT = (enemy._stuckT || 0) + 0.45;
        else enemy._stuckT = 0;
        enemy._avoidLast = { x: px, z: pz, t: 0 };
      }
      if ((enemy._stuckT || 0) > 0.9) {
        // 卡住太久：强制侧移/后退，避免永久顶墙
        const side = enemy._avoidSide || (Math.random() < 0.5 ? 1 : -1);
        enemy._avoidSide = side;
        enemy.body.velocity.x = -uz * sp * side;
        enemy.body.velocity.z = ux * sp * side;
        enemy._stuckT = 0;
      }
      // 前方开阔一小段时间后，才允许重新选择绕行方向，避免左右横跳。
      if (world.time > (enemy._avoidUntil || 0) + 0.4) enemy._avoidSide = 0;
      enemy._blockedT = 0;
      return;
    }

    // ★ 前方被挡：绕行方向必须保持一段时间，否则每帧都会在左右两侧之间抖动。
    enemy._blockedT = (enemy._blockedT || 0) + dt;
    // 先试“抬腿上台阶/箱子”，成功就直接越过，不再左右磨。
    enemy._stepTryT = (enemy._stepTryT || 0) - dt;
    if (enemy._stepTryT <= 0) {
      enemy._stepTryT = 0.55;
      if (world._aiTryStepUp && world._aiTryStepUp(enemy, ux, uz)) {
        enemy._blockedT = 0;
        enemy._stuckT = 0;
        enemy._navPath = null;
        return;
      }
    }
    if (enemy._blockedT > 1.6) {
      // 侧滑超过 1.6 秒仍在同一面墙前：强制给一个明确的绕行点，不让它在墙边磨。
      const side0 = enemy._avoidSide || 1;
      enemy._aiDetour = {
        x: px - uz * side0 * 2.8,
        z: pz + ux * side0 * 2.8,
        until: world.time + 1.4,
      };
      enemy._navPath = null;
      enemy._blockedT = 0;
      return;
    }
    if (!enemy._avoidSide || world.time > (enemy._avoidUntil || 0)) {
      // 优先朝路径/目标那一侧绕；没有目标时随机选一次并锁住。
      let gx = 0, gz = 0;
      if (enemy._navGoal) { gx = enemy._navGoal.x - px; gz = enemy._navGoal.z - pz; }
      else if (enemy.targetPos) { gx = enemy.targetPos.x - px; gz = enemy.targetPos.z - pz; }
      const cross = ux * gz - uz * gx;
      enemy._avoidSide = Math.abs(cross) > 0.15 ? (cross > 0 ? 1 : -1)
        : (Math.random() < 0.5 ? 1 : -1);
      enemy._avoidUntil = world.time + 1.25;
    }
    const side = enemy._avoidSide || 1;
    const degs = side > 0
      ? [45, 90, 135, 30, 60, -45, 180]
      : [-45, -90, -135, -30, -60, 45, 180];
    let best = null;
    for (const deg of degs) {
      const a = Math.atan2(uz, ux) + deg * Math.PI / 180;
      const ax = Math.cos(a), az = Math.sin(a);
      const d = probeBoth(ax, az, 1.6 + radius);
      if (d > (best ? best.d : 0)) best = { x: ax, z: az, d };
      if (d > 2.4) break;
    }
    if (best && best.d > 1.0) {
      enemy.body.velocity.x = best.x * sp;
      enemy.body.velocity.z = best.z * sp;
      // ★ 交火/近战时绕障只改移动方向，不改瞄准朝向：
      //   旧版这里直接写 enemy.angle，贴墙时会和“看向目标”每帧互抢，模型原地打转。
      const aiming = enemy.state === 'combat' || enemy.state === 'melee'
        || enemy.state === 'retreat' || enemy.state === 'drone' || enemy.state === 'nade'
        || enemy.state === 'aid' || enemy.state === 'selfaid';
      if (!aiming) enemy.angle = Math.atan2(best.z, best.x);
    } else {
      // 连侧移都没有空间：给一个明确的侧向绕行点，交给 _aiMoveTo 执行，
      // 不要在墙边原地抖。工厂里的两道横墙/Boss 房门口主要靠这一步脱困。
      if (enemy._blockedT > 0.9) {
        const tx = px - uz * side * 2.6;
        const tz = pz + ux * side * 2.6;
        enemy._aiDetour = { x: tx, z: tz, until: world.time + 1.5 };
        enemy._navPath = null;
        enemy._blockedT = 0;
      }
      enemy.body.velocity.x = 0;
      enemy.body.velocity.z = 0;
    }
  },

  _findCover(world, enemy, player) {
    if (!player?.body) return null;
    if (world.physics?.raycast) return shelter(world,enemy,player.body.position);
    let bestCover = null;
    let bestDist = Infinity;
    const px = player.body.position.x;
    const pz = player.body.position.z;

    for (const obs of world.obstacles || []) {
      const ox = obs.body.position.x;
      const oz = obs.body.position.z;
      const odx = ox - enemy.body.position.x;
      const odz = oz - enemy.body.position.z;
      const d = Math.hypot(odx, odz);
      if (d > 20 || d < 5) continue;

      const pdx = ox - px;
      const pdz = oz - pz;
      const pDist = Math.hypot(pdx, pdz);
      if (pDist < 10) continue; 

      if (d < bestDist) {
        bestDist = d;
        const angleFromPlayer = Math.atan2(oz - pz, ox - px);
        bestCover = {
          x: ox + Math.cos(angleFromPlayer) * 2.0,
          z: oz + Math.sin(angleFromPlayer) * 2.0
        };
      }
    }
    return bestCover;
  },

  _patrol(world, enemy, dt){
    if(enemy.patrolRoute?.length && world.layout?.transfer){
      const route=enemy.patrolRoute, b=enemy.body;
      const index=enemy.patrolIndex||0;
      const [x,z,floor=0]=route[index];
      if(Math.hypot(b.position.x-x,b.position.z-z)<1.45 && Math.abs(b.footY-floor)<.48){
        enemy.patrolIndex=(index+1)%route.length;
        enemy._floorRoute=null;
      }else world._aiMoveTo(enemy,x,z,enemy.spec.speed*.54,dt,floor);
      return;
    }
    enemy.isCrouching = false; enemy.body.height = 2.4; enemy.body.halfH = 1.2;
    enemy.wanderT -= dt;
    const home = enemy.home || enemy.body.position;
    const dx = enemy.body.position.x - home.x;
    const dz = enemy.body.position.z - home.z;
    const away = Math.hypot(dx, dz);
    const radius = enemy.patrolRadius || 15;
    let target = enemy._patrolTarget;
    const targetLeft = target && Math.hypot(target.x - enemy.body.position.x, target.z - enemy.body.position.z) > 1.2;
    if (!target || enemy.wanderT <= 0 || !targetLeft) {
      if (away > radius) {
        target = { x: home.x, z: home.z };
      } else {
        // 在防区内找一个“看得见”的点，再交给 _aiMoveTo 绕墙
        let picked = null;
        for (let i = 0; i < 8; i++) {
          const a = Math.random() * Math.PI * 2;
          const d = 4 + Math.random() * Math.min(10, radius);
          const tx = home.x + Math.cos(a) * d;
          const tz = home.z + Math.sin(a) * d;
          if (world._navLineClear(enemy.body.position.x, enemy.body.position.z, tx, tz)) {
            picked = { x: tx, z: tz };
            break;
          }
        }
        target = picked || { x: home.x, z: home.z };
      }
      enemy._patrolTarget = target;
      enemy.wanderT = 2.2 + Math.random() * 2.4;
    }
    if (target) {
      const sp = enemy.spec.speed * (away > radius ? 0.7 : 0.38);
      world._aiMoveTo(enemy, target.x, target.z, sp, dt);
    }
  },

  // ★ 找附近可搜刮目标（优先未搜过的尸体/已开的容器）
  _findLootSource(world, enemy) {
    let best = null, bestD = Infinity;
    const now = world.time;
    const consider = (tg, x, z, kind) => {
      if (!tg) return;
      if (tg._aiLootT && now - tg._aiLootT < 45) return;
      const d = Math.hypot(x - enemy.body.position.x, z - enemy.body.position.z);
      if (d < 1.5 || d > 30) return;
      if (kind === 'corpse') {
        if (!tg.lootInv || tg.lootInv.items.size === 0) return;
      } else if (kind === 'container') {
        if (!tg.grid || tg.grid.items.size === 0) return;
      }
      if (d < bestD) { bestD = d; best = { target: tg, kind }; }
    };
    for (const c of world.groundLoots) {
      if (c.isCorpse) consider(c, c.x, c.z, 'corpse');
    }
    for (const c of world.containers) consider(c, c.x, c.z, 'container');
    return best;
  },

  _loot(world, enemy, dt) {
    enemy.isCrouching = false;
    enemy.body.height = 2.4; enemy.body.halfH = 1.2;
    enemy.stateT += dt;
    const t = enemy.lootTarget;
    if (!t || !t.target || enemy.stateT > 18) {
      enemy.state = 'patrol';
      enemy.lootTarget = null;
      return;
    }
    const tg = t.target;
    const dx = tg.x - enemy.body.position.x;
    const dz = tg.z - enemy.body.position.z;
    const d = Math.hypot(dx, dz);
    if (d > 1.8) {
      world._aiMoveTo(enemy, tg.x, tg.z, enemy.spec.speed * 0.8, dt);
    } else {
      enemy.body.velocity.x = 0;
      enemy.body.velocity.z = 0;
      world._aiLoot(enemy, tg, t.kind);
      tg._aiLootT = world.time;
      enemy.state = 'patrol';
      enemy.stateT = 0;
      enemy.lootTarget = null;
    }
  },

  _investigate(world, enemy, dt){
    enemy.isCrouching = false; enemy.body.height = 2.4; enemy.body.halfH = 1.2;
    enemy.stateT += dt;
    if (enemy.targetPos) {
      const dx = enemy.targetPos.x - enemy.body.position.x;
      const dz = enemy.targetPos.z - enemy.body.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 2) {
        // 不再直线撞墙：视线被挡时走 A* 路点
        world._aiMoveTo(enemy, enemy.targetPos.x, enemy.targetPos.z,
          enemy.spec.speed * 0.8 * (enemy._catCatch ? 1.2 : 1), dt);
      } else {
        enemy.body.velocity.x = 0;
        enemy.body.velocity.z = 0;
      }
    }
    if (enemy.stateT > 8) {
      enemy.state = 'patrol';
      enemy.awareness = 0;
    }
  },

  _updateCare(world, enemy, dt) {
    const st = enemy.status;
    const hazard = st?.hasEffect?.('burning') ? 'fire' : st?.hasEffect?.('fiber_acute') ? 'fiber' : null;
    const recent = world.time - enemy._lastDamageAt < 4;
    if (!hazard && enemy.state !== 'selfaid' && enemy.state !== 'remove' &&
        !(recent && (st?.healthQuality < 68 || st?.effectiveBleedLevel?.() > 0))) return false;
    if (world.time < enemy.stunnedUntil) return true;
    if (this._grenadeThreat(world, enemy)) {
      if (enemy.state === 'selfaid') enemy._selfAidCd = 0;
      if (enemy.state === 'selfaid' || enemy.state === 'remove') this._finishCare(enemy);
      return false;
    }
    if (hazard) {
      if (enemy.state !== 'remove' || enemy._hazardType !== hazard) {
        if (enemy.state === 'selfaid') enemy._selfAidCd = 0;
        if (enemy.aidTarget?._aidBy === enemy) enemy.aidTarget._aidBy = null;
        enemy.aidTarget = null;
        enemy.state = 'remove';
        enemy._hazardType = hazard;
        enemy.stateT = 0;
        if (enemy.isAlly && hazard === 'fire') world._squadSay(enemy.allyName,world._dlg('ally.fire'));
      }
      this._removeFiber(world,enemy,dt);
      return true;
    }
    if (enemy.state === 'remove') {
      this._finishCare(enemy);
      return false;
    }
    if (enemy.state !== 'selfaid' && (enemy.isBoss || ['aid','nade','melee'].includes(enemy.state) ||
        !this._considerSelfAid(world,enemy))) return false;
    this._aidSelf(world,enemy,dt);
    return true;
  },

  _finishCare(enemy) {
    enemy._care = null;
    enemy._hazardType = null;
    enemy.state = enemy.isAlly ? 'follow' : 'patrol';
    enemy.stateT = 0;
    this._setCrouch(enemy,false);
  },

  _advanceCare(world,enemy,dt) {
    enemy.ads = false;
    enemy._aimTarget = null;
    if (enemy.prone) this._setProne(enemy,false);
    const moving = moveForCare(world,enemy,dt);
    this._setCrouch(enemy,!moving);
    if (moving && world.physics?.raycast) this._avoidObstacles(world,enemy,dt);
    else enemy.body.velocity.x = enemy.body.velocity.z = 0;
    // 开阔地允许缓慢自救，不能因为找不到掩体永久无法完成。
    enemy.stateT += dt * (moving && enemy.state === 'selfaid' ? .65 : 1);
  },

  _removeFiber(world, enemy, dt) {
    this._advanceCare(world,enemy,dt);
    const type = enemy._hazardType || 'fiber';
    const need = type === 'fire' ? 3.2 : 4;
    if (enemy.stateT >= need) {
      if (enemy.status) {
        if (type === 'fire') {
          const lv = Object.values(enemy.status.burningParts || {}).reduce((a, b) => a + b, 0);
          enemy.status.removeEffect('burning');
          // AI 灭火后同样保留烧伤休克
          if (lv >= 2) enemy.status.addEffect('burnShock', Math.max(40, lv * 14), Math.min(5, lv));
          enemy.status.addEffect('pain', 20, Math.min(4, Math.max(2, lv + 1)));
        } else {
          enemy.status.removeEffect('fiber_acute');
          enemy.status.addEffect('fiber_chronic', 9999, 1);
        }
      }
      this._finishCare(enemy);
    }
  },

  /* ===================== 软编码规则读取 ===================== */
  // 所有 AI/武器手感参数来自 content.js，game.js 只做“读表 + 计算”。
  _aiRule(world) {
    return (world.engine.content && world.engine.content.get('aiRules', 'default')) || {};
  },

  _weaponClass(def) {
    if (!def) return 'default';
    if (def.launcher) return 'launcher';
    if ((def.pellets || 1) > 1) return 'shotgun';
    // 自动武器且弹容大 → 机枪（12.7mm 重机枪不能因为射程长被当成狙击枪）
    if (def.auto && (def.mag || 0) >= 40) return 'lmg';
    if ((def.range || 0) >= 250 && !def.auto) return 'sniper';
    if ((def.ammoType === '9mm' || def.ammoType === '.45acp') && (def.rpm || 0) < 700) return 'pistol';
    if ((def.rpm || 0) >= 740 && (def.range || 0) < 100) return 'smg';
    if ((def.mag || 0) >= 60) return 'lmg';
    return 'rifle';
  },

  _weaponRule(world, def) {
    const table = world.engine.content;
    const base = table.get('weaponRules', 'default') || {};
    if (!def) return base;
    const classRule = table.get('weaponRules', this._weaponClass(def)) || {};
    const idRule = def.id ? (table.get('weaponRules', def.id) || {}) : {};
    return Object.assign({}, base, classRule, idRule);
  },

  _bossProfile(world, enemy) {
    if (!enemy || !enemy.isBoss) return null;
    const key = enemy.bossProfile || (enemy.spec && enemy.spec.id);
    return key ? (world.engine.content.get('bossProfiles', key) || null) : null;
  },

  // 血量阶段：0 = 满血，1 = 进入第一档，依此类推
  _bossPhase(enemy, prof) {
    if (!prof || !Array.isArray(prof.phase) || !prof.phase.length) return 0;
    const hp = enemy.status ? enemy.status.healthQuality / 100 : 1;
    let phase = 0;
    for (const t of prof.phase) if (hp <= t) phase++;
    return phase;
  },

  // 蹲下时保持脚底高度不变，避免碰撞体高度突变把模型弹起来
  _setCrouch(enemy, on) {
    if (!enemy || !enemy.body) return;
    on = !!on;
    if (on && enemy.prone) this._setProne(enemy, false);
    if (!!enemy.isCrouching === on) return;
    const base = 2.4;
    const want = on ? 1.6 : base;
    const oldHalf = enemy.body.halfH || base / 2;
    enemy.body.height = want;
    enemy.body.halfH = want / 2;
    // 中心高度同步下移/上移，保持脚底位置不变（否则模型会被碰撞体重心带着弹跳）
    enemy.body.position.y -= (oldHalf - enemy.body.halfH);
    enemy.isCrouching = on;
  },

  // ★ 趴下：AI 的战术姿态，不是玩家专属。碰撞体压到 0.65m，视觉模型同步压低。
  _setProne(enemy, on) {
    if (!enemy || !enemy.body) return;
    on = !!on;
    if (!!enemy.prone === on) return;
    const base = 2.4;
    const oldHalf = enemy.body.halfH || base / 2;
    const want = on ? 0.65 : base;
    if (on) enemy.isCrouching = false;
    enemy.body.height = want;
    enemy.body.halfH = want / 2;
    enemy.body.position.y -= (oldHalf - enemy.body.halfH);
    enemy.prone = on;
  },

  // 普通 AI 的交火移动：保持间距、侧移、推进时按小队包抄
  _combatMove(world, enemy, dt, dist, ai, rule, target) {
    const wDef = (enemy.weapon && enemy.weapon.def) || {};
    const wRange = wDef.range || 45;
    const preferred = engagementDistance(wDef,ai,rule,enemy.planTactic);
    const contact = (enemy.body.radius || 1.2) + (target.body.radius || 1.2) + (rule.spacingMargin || 0.5);
    const sprint = (enemy.spec.speed || 4) * (enemy._aiSpeedMul || 1);
    const aim = enemy.angle;
    const ex = enemy.body.position.x, ez = enemy.body.position.z;
    const dx = target.body.position.x - ex, dz = target.body.position.z - ez;
    const d = Math.hypot(dx, dz) || 1;

    // ★ 交火名额之外的“火力支援位”：保持 14~22m，不冲脸，但继续射击。
    //   旧版让它们 investigate 站在 16m 看戏，看起来像傻站；现在它们会在射程内压枪。
    this._limitEngagement(world,enemy,target,dist);
    if (enemy._overwatch && d > 5 && !enemy._squadOrder) {
      if (enemy.prone) this._setProne(enemy, false);
      if (d < Math.min(14,preferred*.6)) {
        world._aiMoveTo(enemy, ex + (ex - target.body.position.x) / d * 4,
          ez + (ez - target.body.position.z) / d * 4, sprint * 0.9, dt);
      } else if (d > Math.max(26, preferred*1.45)) {
        world._aiMoveTo(enemy, ex + dx / d * 4, ez + dz / d * 4, sprint * 0.48, dt);
      } else {
        enemy.body.velocity.x *= 0.72;
        enemy.body.velocity.z *= 0.72;
        this._setCrouch(enemy, d < 18);
      }
      enemy.angle = aim;
      return;
    }

    // 低血量掩体：先跑到掩体，再在掩体后打；避免残血 AI 原地站桩或直线送死
    if (enemy._coverX !== undefined && world.time < (enemy._coverUntil || 0)) {
      const cd = Math.hypot(enemy._coverX - ex, enemy._coverZ - ez);
      if (cd > 1.4) {
        if (enemy.prone) this._setProne(enemy, false);
        world._aiMoveTo(enemy, enemy._coverX, enemy._coverZ, sprint, dt);
      } else {
        enemy.body.velocity.x *= 0.7;
        enemy.body.velocity.z *= 0.7;
        this._setCrouch(enemy, true);
      }
      enemy.angle = aim;
      return;
    }
    if (enemy._coverX !== undefined && world.time >= (enemy._coverUntil || 0)) enemy._coverX = undefined;

    // ★ 趴下据枪：狙击/精确射手在远距离、且不急需转移时趴下。
    //   由 _updateAlly / 敌人状态机设置 _holdProned；这里只负责姿态与停步。
    if (enemy._holdProned) {
      this._setCrouch(enemy, false);
      this._setProne(enemy, true);
      enemy.body.velocity.x *= 0.6;
      enemy.body.velocity.z *= 0.6;
      enemy.angle = aim;
      return;
    }
    if (enemy.prone) this._setProne(enemy, false);

    // Finish the first aim cycle before resuming an approach. Cover and evasion take priority.
    const readyHere = enemy.weapon?.loaded?.qty > 0 && !enemy.weapon.disabled &&
      !enemy._isReloading && d > contact && d < wRange*.92;
    if (readyHere && !enemy.isMoment && !enemy._lineBlockedT && !enemy._flank &&
        (enemy.planTactic === 'hold' || (world.time - enemy._aimSince < .85 && !enemy._huntOrder))) {
      enemy.body.velocity.x *= Math.exp(-dt*18);
      enemy.body.velocity.z *= Math.exp(-dt*18);
      return;
    }

    // ★ 队友在满血时也会因为“多个敌人 / 刚挨打”主动进掩体，
    //   不再等到 60% 血才第一次找掩体（那时往往已经来不及）。
    if (enemy.isAlly && world.time > (enemy._coverAt || 0)) {
      const hurtRecently = enemy._lastDamageAt && world.time - enemy._lastDamageAt < 3.5;
      let threatCount = 0;
      for (const e2 of world.enemies) {
        if (!e2 || !e2.alive || e2 === enemy || !world.isHostile(enemy.spec.faction, e2.spec.faction)) continue;
        if (Math.hypot(e2.body.position.x - ex, e2.body.position.z - ez) < 38) threatCount++;
      }
      if (hurtRecently || threatCount >= 2) {
        const c2 = this._findCover(world, enemy, target);
        if (c2) {
          enemy._coverX = c2.x; enemy._coverZ = c2.z;
          const coverDist = Math.hypot(c2.x - ex, c2.z - ez);
          enemy._coverUntil = world.time + Math.max(2.8, coverDist / sprint + 1.2);
          enemy._coverAt = world.time + 8;
        }
      }
    }
    // ★ Moments 携带员拿到核心后：任务优先于交火——往裂口撤退。
    if (enemy.isMoment && enemy.momentRole === 'carrier' && world.asce
        && world.asce.carriedByMoment && world.asce.momentCarrier === enemy && !world.asce.resolved) {
      this._setCrouch(enemy, false);
      world._aiMoveTo(enemy, world.asce.riftX, world.asce.riftZ, sprint * 0.98, dt);
      enemy.angle = aim;
      return;
    }
    // ★ Moments 携带员：容器还没被拿走时，任务优先于交火——直取容器。
    if (enemy.isMoment && enemy.momentRole === 'carrier' && world.asce
        && world.asce.breached && !world.asce.resolved && !world.asce.carried) {
      const corePoint = world.asce.droppedAt || { x: world.asce.x, z: world.asce.z };
      this._setCrouch(enemy, false);
      world._aiMoveTo(enemy, corePoint.x, corePoint.z, sprint * 0.95, dt);
      enemy.angle = aim;
      return;
    }
    // ★ Moments 盾兵：按小队战术占据“队长—玩家”连线上的前沿盾位。
    //   这是软目标点，仍然走 A* 与避障，不会穿墙。
    if (enemy.isMoment && enemy._momentFormation) {
      const fx = enemy._momentFormation.x, fz = enemy._momentFormation.z;
      if (Math.hypot(fx - ex, fz - ez) > 1.4) {
        this._setCrouch(enemy, false);
        world._aiMoveTo(enemy, fx, fz, sprint * 0.92, dt);
        enemy.angle = aim;
        return;
      }
    }
    // ★ Moments 小队命令：由 _momentTactics 每 6 秒分配。
    //   hold/suppress 蹲守或压制，advance 只推进到 9m，flank 走侧翼，withdraw 脱离。
    //   推进/侧翼途中不开火（见 _combat），避免“边冲刺边激光枪”。
    if (enemy.isMoment && enemy._momentOrder) {
      const order = enemy._momentOrder;
      if (order === 'hold' || order === 'suppress') {
        this._setProne(enemy, false);
        this._setCrouch(enemy, d < 30);
        if (d < 12 && !enemy._momentHoldFire) {
          world._aiMoveTo(enemy, ex - dx / d * 3.5, ez - dz / d * 3.5, sprint * 0.55, dt);
        } else if (d > 34) {
          world._aiMoveTo(enemy, ex + dx / d * 3.0, ez + dz / d * 3.0, sprint * 0.5, dt);
        } else {
          enemy.body.velocity.x *= 0.55;
          enemy.body.velocity.z *= 0.55;
        }
        enemy.angle = aim;
        return;
      }
      if (order === 'advance') {
        if (enemy.prone) this._setProne(enemy, false);
        this._setCrouch(enemy, d < 18);
        if (enemy._flankSlot === undefined) enemy._flankSlot = Math.floor(Math.random() * 3) - 1;
        const off = enemy._flankSlot * 2.2;
        const tx = target.body.position.x - dz / d * off;
        const tz = target.body.position.z + dx / d * off;
        if (d > 9) world._aiMoveTo(enemy, tx, tz, sprint * 0.72, dt);
        else { enemy.body.velocity.x *= 0.5; enemy.body.velocity.z *= 0.5; }
        enemy.angle = aim;
        return;
      }
      if (order === 'flank') {
        this._setCrouch(enemy, false);
        const side = enemy._flankSlot || (enemy._flankSlot = Math.random() < 0.5 ? -1 : 1);
        world._aiMoveTo(enemy, ex + dx / d * 3.5 - dz / d * side * 4.5,
          ez + dz / d * 3.5 + dx / d * side * 4.5, sprint * 0.62, dt);
        enemy.angle = aim;
        return;
      }
      if (order === 'withdraw') {
        this._setCrouch(enemy, false);
        world._aiMoveTo(enemy, ex - dx / d * 5, ez - dz / d * 5, sprint * 0.8, dt);
        enemy.angle = aim;
        return;
      }
    }
    // 队友比普通 AI 更早进掩体：他们不是消耗品，残血站桩对枪最容易白给。
    const coverThreshold = enemy.isAlly ? 60 : 55;
    const underFire = enemy._lastDamageAt && world.time - enemy._lastDamageAt < 1.6;
    if (enemy.status && (enemy.status.healthQuality < coverThreshold || underFire)
        && world.time > (enemy._coverAt || 0)) {
      const c = this._findCover(world, enemy, target);
      if (c) {
        enemy._coverX = c.x; enemy._coverZ = c.z;
        const coverDist = Math.hypot(c.x - ex, c.z - ez);
        enemy._coverUntil = world.time + Math.max(rule.coverHold || 2.2, coverDist / sprint + 0.5);
        enemy._coverAt = world.time + (rule.coverCooldown || 10);
        world._aiMoveTo(enemy, c.x, c.z, sprint, dt);
        enemy.angle = aim;
        return;
      }
      enemy._coverAt = world.time + 3;
    }

    // ★ 贴脸时先退出碰撞体积，绝不再向前把人推着走
    if (dist < contact + 0.25) {
      this._setCrouch(enemy, false);
      world._aiMoveTo(enemy, ex - dx / d * 4, ez - dz / d * 4, sprint * (rule.backOffMul || 0.6), dt);
      enemy.angle = aim;
      return;
    }

    // ★ 队友不追出队长 34m：旧版会为了一个远目标一路追进敌方防区，
    //   结果玩家还在后面搜刮，队友已经在前面对枪倒地。
    if (enemy.isAlly) {
      const p = world.player;
      if (p && p.alive && p.body) {
        const pd = Math.hypot(p.body.position.x - ex, p.body.position.z - ez);
        if (pd > 34) {
          world._aiMoveTo(enemy, p.body.position.x, p.body.position.z, sprint, dt);
          enemy.angle = aim;
          return;
        }
      }
    }

    const tooFar = dist > preferred * (rule.tooFarMul || 1.12);
    const tooClose = dist < preferred * (rule.tooCloseMul || 0.52);
    if (tooFar) {
      // 小队包抄：同一小队的人用不同的侧翼偏移，避免全队叠在一条枪线上
      if (enemy._flankSlot === undefined) enemy._flankSlot = Math.floor(Math.random() * 3) - 1;
      const off = enemy._flankSlot * (rule.flankSpacing || 2.4) * 1.6;
      const tx = target.body.position.x - dz / d * off;
      const tz = target.body.position.z + dx / d * off;
      this._setCrouch(enemy, false);
      const adv = sprint * ((rule.advanceMul || 0.55) + (ai.aggression || 0.5) * (rule.advanceAggroMul || 0.45));
      world._aiMoveTo(enemy, tx, tz, adv, dt);
      enemy.angle = aim;
    } else if (tooClose) {
      this._setCrouch(enemy, false);
      world._aiMoveTo(enemy, ex - dx / d * 5, ez - dz / d * 5, sprint * (rule.backOffMul || 0.6), dt);
      enemy.angle = aim;
    } else if ((ai.opportunism || 0) > 0.6 && dist > 8) {
      // 机会主义者：在射程边界蹲下侧移
      this._setCrouch(enemy, true);
      const side = (enemy._strafeDir || 1) * sprint * (rule.strafeBase || 0.28);
      enemy.body.velocity.x = Math.cos(aim + Math.PI / 2) * side;
      enemy.body.velocity.z = Math.sin(aim + Math.PI / 2) * side;
    } else {
      this._setCrouch(enemy, false);
      if (world.time > (enemy._strafeAt || 0)) {
        enemy._strafeDir = Math.random() < 0.5 ? -1 : 1;
        enemy._strafeAt = world.time + (rule.strafeSwitchMin || 1.1)
          + Math.random() * ((rule.strafeSwitchMax || 2.4) - (rule.strafeSwitchMin || 1.1));
      }
      const side = (enemy._strafeDir || 1) * sprint
        * ((rule.strafeBase || 0.28) + (ai.aggression || 0.5) * (rule.strafeAggroMul || 0.22));
      enemy.body.velocity.x = Math.cos(aim + Math.PI / 2) * side;
      enemy.body.velocity.z = Math.sin(aim + Math.PI / 2) * side;
    }
  },

  // Boss 专属移动：保持武器舒适距离、持续侧移、换弹/低电/重伤时找掩体
  _bossMove(world, enemy, dt, dist, ai, rule, target) {
    const prof = this._bossProfile(world, enemy) || {};
    const phase = this._bossPhase(enemy, prof);
    const speed = (enemy.spec.speed || 4) * (phase > 0 ? (prof.phaseSpeedMul || 1) : 1);
    const aim = enemy.angle;
    const ex = enemy.body.position.x, ez = enemy.body.position.z;
    const dx = target.body.position.x - ex, dz = target.body.position.z - ez;
    const d = Math.hypot(dx, dz) || 1;

    // 冲刺（黑奈契）：期间不覆盖速度
    if (enemy._dashUntil && world.time < enemy._dashUntil) {
      const ds = enemy._dashSpeed || speed * 2.4;
      enemy.body.velocity.x = Math.cos(enemy._dashAngle || aim) * ds;
      enemy.body.velocity.z = Math.sin(enemy._dashAngle || aim) * ds;
      enemy.angle = aim;
      return;
    }

    // 掩体：已选定掩体时先跑到位
    if (enemy._coverX !== undefined && world.time < (enemy._coverUntil || 0)) {
      world._aiMoveTo(enemy, enemy._coverX, enemy._coverZ, speed, dt);
      enemy.angle = aim;
      return;
    }

    const preferred = prof.preferredRange || Math.max(rule.preferredMin || 6,
      Math.min(rule.preferredMax || 60, ai.keepDistance || 18));
    const contact = (enemy.body.radius || 1.4) + (target.body.radius || 1.2) + (rule.spacingMargin || 0.5);

    // 换弹 / 电池见底 / 重伤：找一次掩体，而不是原地站桩
    const cover = prof.cover;
    const lowBattery = cover && cover.batteryBelow && enemy.exo && enemy.exo.battery
      && (enemy.exo.battery.dur / Math.max(1, enemy.exo.battery.durMax)) < cover.batteryBelow;
    const reloading = enemy.weapon && enemy.weapon.loaded && enemy.weapon.loaded.qty <= 0;
    const needCover = cover && world.time > (enemy._coverAt || 0)
      && ((cover.onReload && reloading) || lowBattery
        || (enemy.status && enemy.status.healthQuality < 45));
    if (needCover) {
      const c = this._findCover(world, enemy, target);
      if (c) {
        enemy._coverX = c.x;
        enemy._coverZ = c.z;
        const coverDist = Math.hypot(c.x - ex, c.z - ez);
        enemy._coverUntil = world.time + Math.max(cover.hold || 2.2, coverDist / speed + 0.5);
        enemy._coverAt = world.time + (cover.cd || 10);
        world._aiMoveTo(enemy, c.x, c.z, speed, dt);
        enemy.angle = aim;
        return;
      }
      enemy._coverAt = world.time + 3;
    }
    if (enemy._coverX !== undefined && world.time >= (enemy._coverUntil || 0)) enemy._coverX = undefined;

    if (dist < Math.max(contact, prof.backOffRange || 0)) {
      world._aiMoveTo(enemy, ex - dx / d * 6, ez - dz / d * 6, speed * 0.85, dt);
      enemy.angle = aim;
    } else if (dist > preferred * 1.15) {
      // 推进时仍保持一点侧移，避免直线走进玩家准星
      const side = (enemy._strafeDir || 1) * 2.0;
      world._aiMoveTo(enemy, target.body.position.x - dz / d * side,
        target.body.position.z + dx / d * side, speed * 0.9, dt);
      enemy.angle = aim;
    } else {
      if (world.time > (enemy._strafeAt || 0)) {
        enemy._strafeDir = Math.random() < 0.5 ? -1 : 1;
        enemy._strafeAt = world.time + (prof.strafeSwitch || 1.6) * (0.7 + Math.random() * 0.6);
      }
      const side = (enemy._strafeDir || 1) * speed * (prof.strafeMul || 0.5);
      enemy.body.velocity.x = Math.cos(aim + Math.PI / 2) * side;
      enemy.body.velocity.z = Math.sin(aim + Math.PI / 2) * side;
    }
  },

  // Boss 技能：导弹齐射 / 召唤增援 / 冲刺。全部由 BOSS_PROFILES 驱动。
  _bossAbilities(world, enemy, dt, target, dist) {
    const prof = this._bossProfile(world, enemy);
    if (!prof || !target || !target.alive) return;
    const phase = this._bossPhase(enemy, prof);

    if (Array.isArray(prof.summon)) {
      if (!enemy._summonDone) enemy._summonDone = [];
      const hp = enemy.status ? enemy.status.healthQuality / 100 : 1;
      for (let i = 0; i < prof.summon.length; i++) {
        const s = prof.summon[i];
        if (!enemy._summonDone[i] && hp <= s.atHp) {
          enemy._summonDone[i] = true;
          world._bossSummon(enemy, s);
        }
      }
    }

    if (prof.missile && dist >= prof.missile.minDist && dist <= prof.missile.maxDist) {
      if (enemy._missileAt === undefined) enemy._missileAt = world.time + 5;
      if (world.time > enemy._missileAt) {
        const base = prof.missile.cdMin + Math.random() * (prof.missile.cdMax - prof.missile.cdMin);
        enemy._missileAt = world.time + base * (phase > 0 ? (prof.missile.phaseCdMul || 1) : 1);
        world._fireBossMissiles(enemy, target);
      }
    }

    const dash = prof.dash;
    if (dash && dist > dash.minDist && dist < dash.maxDist && world.time > (enemy._dashAt || 0)) {
      enemy._dashAt = world.time + dash.cd * (phase > 0 ? 0.7 : 1) * (0.85 + Math.random() * 0.3);
      enemy._dashUntil = world.time + dash.duration;
      enemy._dashSpeed = dash.speed || 10;
      enemy._dashAngle = Math.atan2(target.body.position.z - enemy.body.position.z,
        target.body.position.x - enemy.body.position.x);
      enemy.angle = enemy._dashAngle;
      enemy.body.wake();
    }
  },

  _combat(world, enemy, dt, dist, canSee, ai){
    enemy._burstSpread = Math.max(1, (enemy._burstSpread || 1) - dt * 0.9);
    // ★ 狙击手（敌我双方）需要“架枪/索敌”时间：刚看到目标时不准，持续瞄准后才稳定。
    //   没装遮光罩的倍镜会周期性反光；敌方看到我方反光会躲，我方也会躲敌方反光。
    const _sniperCls = this._weaponClass(enemy.weapon && enemy.weapon.def);
    const skill = enemy._aimSkill = updateAim(enemy,enemy.targetEntity,world.time,canSee,ai,dist);
    const regularSniper = _sniperCls === 'sniper' && !enemy.isAlly && !enemy.spec.boss && !enemy.isMoment;
    if (_sniperCls === 'sniper' && canSee) {
      // ★ 换目标必须重新架枪：旧版只记“第一次看见”，切目标后第一发仍然满精度。
      if (enemy._sniperTarget !== enemy.targetEntity) {
        enemy._sniperTarget = enemy.targetEntity;
        enemy._sniperAimStart = world.time;
      }
      if (!enemy._sniperAimStart) enemy._sniperAimStart = world.time;
      const aimingFor = world.time - enemy._sniperAimStart;
      // 只有装了倍镜且没有遮光罩的枪才会反光。
      if (aimingFor > 1.2 && world._weaponGlintLevel(enemy.weapon) > 0 && world.time > (enemy._glintAt || 0)) {
        enemy._glintAt = world.time + 2.2 + Math.random() * 1.4;
        world._spawnScopeGlint(enemy);
      }
    } else {
      enemy._sniperAimStart = 0;
      enemy._sniperTarget = null;
    }
    // ★ 远程精确射手在远距离趴下据枪；近战/近距离自动起身。
    const wRangeNow = enemy.weapon && enemy.weapon.def ? (enemy.weapon.def.range || 0) : 0;
    const idealProne = !!(canSee && enemy.weapon && !enemy.weapon.def.melee
      && wRangeNow >= 250 && dist > 48
      && (!enemy.status || enemy.status.healthQuality > 35));
    enemy._holdProned = idealProne;
    if (!idealProne && enemy.prone) this._setProne(enemy, false);
    // ★ 拿到核心的携带员：无论有没有视线，都优先撤回裂口
    if (enemy.isMoment && enemy.momentRole === 'carrier' && world.asce
        && world.asce.carriedByMoment && world.asce.momentCarrier === enemy && !world.asce.resolved) {
      world._aiMoveTo(enemy, world.asce.riftX, world.asce.riftZ, (enemy.spec.speed || 4) * 1.0, dt);
      enemy.angle = Math.atan2(world.asce.riftZ - enemy.body.position.z, world.asce.riftX - enemy.body.position.x);
      return;
    }
    const target = enemy.targetEntity;
    if ((target?.isMoment || enemy.isMoment) && !world._momentAggro) {enemy.targetEntity=null;enemy.state='investigate';return;}
    if (!target || !target.alive) {
      enemy.state = 'investigate';
      return;
    }
    // 不同兵种接战台词：普通兵只出字幕，Boss/Moments 走各自频道。
    if (world._unitBark) world._unitBark(enemy, 'combat');
    // 不追出自家防区太远：避免一个阵营被玩家拖着横穿整张地图。
    // Moments 例外：他们为容器而来，Cat Cat Catch 后会跨图猎杀。
    if (enemy.home && !enemy.isMoment) {
      const homeDist = Math.hypot(enemy.body.position.x - enemy.home.x, enemy.body.position.z - enemy.home.z);
      if (homeDist > (enemy.patrolRadius || 14) * 2.6 + 10) {
        enemy.state = 'patrol';
        enemy.targetEntity = null;
        enemy.awareness = Math.min(enemy.awareness, 0.4);
        return;
      }
    }
    
    if (!canSee) {
      // ★ 失去视野 = 狩猎本能（不是立刻 Cat Cat Catch）：先展开搜索、放大听觉，
      //   之后再听到声音/感知 P 空间波动才升级为全队猎杀。
      if (enemy.isMoment && world._momentHuntingStart) {
        world._momentHuntingStart('失去视野', target.body ? target.body.position.x : enemy.body.position.x,
          target.body ? target.body.position.z : enemy.body.position.z);
      }
      world._unitBark(enemy, 'search');
      enemy.state = 'investigate';
      enemy.stateT = 0;
      enemy.targetPos = { x: target.body.position.x, z: target.body.position.z };
      return;
    }
    if (enemy.spec && enemy.spec.boss && world.time > (enemy._barkCombatAt || 0)) {
      enemy._barkCombatAt = world.time + 18 + Math.random() * 8;
      world._bossSpeak(enemy, 'combat');
    }

    // ★ Boss 技能（导弹/召唤/冲刺）在 AISystem.update 中统一驱动，避免重复触发

    // 手里是刀/枪托时走近战分支
    if (enemy.weapon && enemy.weapon.def && enemy.weapon.def.melee) {
      this._meleeCombat(world, enemy, dt, dist, ai);
      return;
    }

    const dx = target.body.position.x - enemy.body.position.x;
    const dz = target.body.position.z - enemy.body.position.z;
    enemy.angle = Math.atan2(dz, dx);

    // ★ 移动交给软编码规则：普通 AI 保持间距/包抄，Boss 走专属档
    const rule = this._aiRule(world);
    if (enemy.isBoss) {
      this._bossMove(world, enemy, dt, dist, ai, rule, target);
    } else {
      this._combatMove(world, enemy, dt, dist, ai, rule, target);
    }

    if (enemy.reactionTimer > 0) {
      enemy.reactionTimer -= dt;
      return;
    }

    const w = enemy.weapon;
    // ★ 武器手感参数来自 content.weaponRules（id 覆盖 → 类别 → default）
    const wr = this._weaponRule(world, w && w.def);
    if (enemy.fireCd > 0) enemy.fireCd -= dt;
    if (enemy.burstCount === undefined) enemy.burstCount = 0;
    if (enemy.burstCooldown === undefined) enemy.burstCooldown = 0;

    // ★ 面对面僵持：双方枪线里都有自己人时，旧版只会把 fireCd 推后，结果两边站着对看。
    //   被友军挡住超过 1.2 秒就侧移拉枪线；贴脸则直接切近战。绝不站着“比谁先眨眼”。
    let lineBlocked = false;
    try {
      lineBlocked = !!(world._hasFriendlyInLine && world._hasFriendlyInLine(enemy, target));
    } catch (_) {}
    if (lineBlocked) {
      enemy._lineBlockedT = (enemy._lineBlockedT || 0) + dt;
      if (enemy._lineBlockedT > 1.2) {
        enemy._lineBlockedT = 0;
        const _tdx = target.body.position.x - enemy.body.position.x;
        const _tdz = target.body.position.z - enemy.body.position.z;
        const _td = Math.hypot(_tdx, _tdz) || 1;
        if (_td <= 3.4 && enemy.weapons && enemy.weapons.melee) {
          enemy.currentSlot = 'melee';
          enemy.weapon = enemy.weapons.melee;
          enemy.state = 'melee';
          enemy.stateT = 0;
          enemy._weaponLock = world.time + 0.35;
        } else {
          const side = enemy._lineSide || (Math.random() < 0.5 ? 1 : -1);
          enemy._lineSide = side;
          world._aiMoveTo(enemy,
            enemy.body.position.x - (_tdz / _td) * side * 4.2,
            enemy.body.position.z + (_tdx / _td) * side * 4.2,
            (enemy.spec.speed || 4.8) * 1.25, dt);
        }
      }
    } else {
      enemy._lineBlockedT = 0;
    }

    // ★ 交替掩护的射击纪律：推进/侧翼/脱离途中不射击；空手目标未构成威胁时只警告。
    const momentMoving = !!(enemy.isMoment && (enemy._momentOrder === 'advance'
      || enemy._momentOrder === 'flank' || enemy._momentOrder === 'withdraw'));
    const momentHoldFire = !!(enemy.isMoment && enemy._momentHoldFire === true);

    const ready = !regularSniper || world.time-enemy._sniperAimStart >= 2.25-.75*skill;
    if (enemy.burstCooldown > 0) {
      enemy.burstCooldown -= dt;
    } else if (ready && enemy.fireCd <= 0 && !lineBlocked && !momentMoving && !momentHoldFire
        && enemy.weapon && !enemy.weapon.disabled && enemy.weapon.loaded.qty > 0
        && !(enemy.stunnedUntil && world.time < enemy.stunnedUntil)) {
      world.enemyFire(enemy, target);
      if (regularSniper) enemy._sniperAimStart = world.time;
      enemy._lastFireAt = world.time;
      enemy._burstSpread = Math.min(2.2, (enemy._burstSpread || 1) + 0.22);
      enemy.burstCount++;

      let maxBurst = Math.max(1, Math.round((wr.aiBurstBase || 2) + (ai.aggression || 0.5) * (wr.aiBurstAggro || 4)));
      // 压制手打更长点射；推进手不在这里开火。
      if (enemy.isMoment && enemy._momentOrder === 'suppress') maxBurst = Math.round(maxBurst * 1.8);
      if (enemy.burstCount >= maxBurst) {
        enemy.burstCount = 0;
        const cdMin = wr.aiBurstCdMin || 0.5, cdMax = wr.aiBurstCdMax || 1.3;
        const pause = cdMin + Math.random() * Math.max(0, cdMax - cdMin);
        enemy.burstCooldown = pause * (enemy.isAlly && enemy.ads ? 1-.65*skill : 1);
      }
    }

    const aiReload = wr.aiReload || 2.5;
    // ★ 备弹双账本：w.reserve 读真实库存，w._aiReserve 是生成时发给他的影子备弹。
    //   旧版只认库存 getter；一旦 AI 的胸挂/背包容器没被正确激活，reserve 永远为 0，
    //   打空第一梭后 AI 就切近战、再也不换弹——这是“只会打一梭子”的根因。
    const _invReserve = w ? (w.reserve || 0) : 0;
    const _shadowReserve = w ? (w._aiReserve || 0) : 0;
    const _ammoLeft = Math.max(_invReserve, _shadowReserve);
    if (w && w.loaded.qty <= 0 && _ammoLeft > 0) {
      if (enemy._reloadTimer === undefined || !enemy._isReloading) {
        enemy._reloadTimer = aiReload;
        enemy._isReloading = true;
        enemy._reloadDuration=aiReload;
        enemy.ads=false;
        world._unitBark(enemy, 'reload');
      }
      enemy._reloadTimer -= dt;
      if (enemy._reloadTimer <= 0) {
        const cur = w.loaded.queue ? w.loaded.queue.length : w.loaded.qty;
        const need = Math.max(0, (w.magCap || 0) - cur);
        const take = Math.min(need, _ammoLeft);
        let got = 0;
        if (typeof w.consumeReserve === 'function' && _invReserve > 0) {
          got = w.consumeReserve(take) || 0;
        } else if (typeof w.reserve === 'number') {
          got = Math.min(take, w.reserve);
          w.reserve -= got;
        }
        const fromShadow = Math.max(0, take - got);
        if (w._aiReserve !== undefined) {
          w._aiReserve = Math.max(0, (w._aiReserve || 0) - got - fromShadow);
        }
        if (take > 0) {
          if (w.loaded.queue) {
            // 特种兵换弹后继续装填自己的特殊弹种，不会“换一次弹就退回普通弹”
            const fillId = w.def && w.def.launcher ? 'nade:gl_he' : (w.specialAmmoId || (w.def && w.def.ammoType) || '5.56');
            for (let i = 0; i < take; i++) w.loaded.queue.push(fillId);
            w.loaded.qty = w.loaded.queue.length;
          } else {
            w.loaded.qty += take;
          }
        } else if (w.loaded.queue) {
          // 队列里有弹但 qty 记账漂移：以真实队列长度为准，避免“永远在换弹”。
          w.loaded.qty = w.loaded.queue.length;
        }
        // ★ AI 的弹匣也是实体：换弹后回写弹匣内容，尸体上不会出现“枪里满弹、弹匣却是空的”。
        if (w.item && w.item.attachments && w.item.attachments.mag && w._inv && w._inv._syncMagLoaded) {
          w._inv._syncMagLoaded(w.item, w.item.attachments.mag);
        }
        enemy._reloadTimer = aiReload;
        enemy._isReloading = false;
      }
    } else if (w) {
      enemy._reloadTimer = aiReload;
      enemy._isReloading = false;
    }

    // ★ 弹尽兜底：主武器空且没有任何备弹时，先换副武器，再拔近战；都没有就脱离。
    //   旧版会继续端着空枪站在原地，看起来像“纠结/发呆”。
    if (w && w.loaded && w.loaded.qty <= 0 && _ammoLeft <= 0) {
      const sec = enemy.weapons && enemy.weapons.secondary;
      const secAmmo = sec ? ((sec.loaded && sec.loaded.qty || 0) + (sec.reserve || 0) + (sec._aiReserve || 0)) : 0;
      if (sec && secAmmo > 0 && !sec.disabled && enemy.weapon !== sec) {
        enemy.currentSlot = 'secondary';
        enemy.weapon = sec;
        enemy._weaponLock = world.time + 0.5;
        enemy.fireCd = Math.max(enemy.fireCd || 0, 0.25);
        enemy._dryAt = 0;
      } else if (enemy.weapons && enemy.weapons.melee && enemy.weapon !== enemy.weapons.melee) {
        enemy.currentSlot = 'melee';
        enemy.weapon = enemy.weapons.melee;
        enemy.state = 'melee';
        enemy.stateT = 0;
        enemy._weaponLock = world.time + 0.3;
        enemy._dryAt = 0;
      } else if (!enemy._dryAt) {
        enemy._dryAt = world.time;
      } else if (world.time - enemy._dryAt > 2.5 && enemy.state !== 'retreat' && enemy.state !== 'flee') {
        // 真的没弹：不要站桩，向队友/掩体方向退，等换枪或补给。
        const p = world.player;
        enemy.state = 'retreat';
        enemy._retreatUntil = world.time + 6;
        if (p && p.body) {
          const dx = enemy.body.position.x - p.body.position.x;
          const dz = enemy.body.position.z - p.body.position.z;
          const d = Math.hypot(dx, dz) || 1;
          enemy.targetPos = { x: enemy.body.position.x + dx / d * 10, z: enemy.body.position.z + dz / d * 10 };
        }
      }
    } else {
      enemy._dryAt = 0;
    }

    // ★ 长时间一枪不放（换弹卡住/双方都在等对方先露头/弹匣记账异常）：
    //   空弹就拔近战压上去，有弹就强制打一个点射，打破“面对面站桩”。
    const _idleFor = world.time - (enemy._lastFireAt || 0);
    if (_idleFor > 5 && dist < 32 && !enemy._isReloading && !enemy.isMoment
        && !(enemy.stunnedUntil && world.time < enemy.stunnedUntil)) {
      if ((!w || w.loaded.qty <= 0) && enemy.weapons && enemy.weapons.melee) {
        enemy.currentSlot = 'melee';
        enemy.weapon = enemy.weapons.melee;
        enemy.state = 'melee';
        enemy.stateT = 0;
        enemy._weaponLock = world.time + 0.3;
      } else if (w && w.loaded.qty > 0 && !lineBlocked) {
        world.enemyFire(enemy, target);
        enemy._lastFireAt = world.time;
      }
    }
  },

  // 近战状态：贴脸挥刀；打完一刀按性格决定继续追还是拉开
  _meleeCombat(world, enemy, dt, dist, ai) {
    enemy.stateT += dt;
    this._setCrouch(enemy, false);
    const target = enemy.targetEntity;
    if ((target?.isMoment || enemy.isMoment) && !world._momentAggro) {enemy.targetEntity=null;enemy.state='investigate';return;}
    if (!target || !target.alive) { enemy.state = 'patrol'; return; }
    const dx = target.body.position.x - enemy.body.position.x;
    const dz = target.body.position.z - enemy.body.position.z;
    const d = Math.hypot(dx, dz) || 1;
    enemy.angle = Math.atan2(dz, dx);
    if (enemy.fireCd > 0) enemy.fireCd -= dt;

    // Boss 冲刺期间保持冲刺速度，不再被近战减速覆盖
    if (enemy._dashUntil && world.time < enemy._dashUntil) {
      const ds = enemy._dashSpeed || (enemy.spec.speed || 4) * 2.4;
      enemy.body.velocity.x = Math.cos(enemy._dashAngle || enemy.angle) * ds;
      enemy.body.velocity.z = Math.sin(enemy._dashAngle || enemy.angle) * ds;
      return;
    }

    const rule = this._aiRule(world);
    // ★ 停止距离必须大于双方碰撞半径之和，否则 AI 会一路把人顶走
    const stop = (enemy.body.radius || 1.2) + (target.body.radius || 1.2) + (rule.spacingMargin || 0.5) + 0.05;
    if (d > stop) {
      const sp = (enemy.spec.speed || 4) * 1.08 * (enemy._aiSpeedMul || 1);
      world._aiMoveTo(enemy, target.body.position.x, target.body.position.z, sp, dt);
      enemy.angle = Math.atan2(dz, dx);
    } else {
      enemy.body.velocity.x = 0;
      enemy.body.velocity.z = 0;
      if (enemy.fireCd <= 0) {
        // Prazer 近战会随机改用尾击：伤害更高、前摇更长
        if (enemy.spec && enemy.spec.prazer && Math.random() < 0.35 && world._tailStrike(enemy)) {
          enemy.fireCd = 1.15;
        } else {
          world._meleeAttack(enemy, enemy.weapon);
          enemy.fireCd = (enemy.weapon.def.cooldown || 0.65) + 0.15;
        }
      }
    }
    // 近战一轮后：只要枪里/备弹还有货，就退开重新拿枪。
    // 旧版只在 meleeBias<0.65 时切回，导致高侵略兵打空一梭后永远拔刀。
    if (enemy.stateT > 2.2 + (1 - (ai.aggression || 0.5)) * 1.5) {
      const slots = enemy.weapons || {};
      const gunReady = (w) => !!(w && w.def && !w.def.melee && !w.disabled
        && (w.mag > 0 || ((w.reserve || 0) + (w._aiReserve || 0)) > 0));
      const back = gunReady(slots.primary) ? 'primary' : (gunReady(slots.secondary) ? 'secondary' : null);
      if (back) {
        enemy.state = 'retreat';
        enemy.stateT = 0;
        enemy.currentSlot = back;
        enemy.weapon = slots[back];
        enemy._weaponLock = world.time + 0.7;
        enemy._weaponSwitchCd = 0;
      } else {
        enemy.stateT = 0;
      }
    }
  },

  // 后撤状态：保持面向目标，倒着退；狙击手/机枪手被贴脸时使用
  _retreat(world, enemy, dt, dist, ai) {
    enemy.stateT += dt;
    this._setCrouch(enemy, false);
    const target = enemy.targetEntity;
    if ((target?.isMoment || enemy.isMoment) && !world._momentAggro) {enemy.targetEntity=null;enemy.state='investigate';return;}
    if (!target || !target.alive) { enemy.state = 'patrol'; return; }
    const dx = target.body.position.x - enemy.body.position.x;
    const dz = target.body.position.z - enemy.body.position.z;
    const d = Math.hypot(dx, dz) || 1;
    const aim = Math.atan2(dz, dx);
    enemy.angle = aim;
    const keep = (ai.keepDistance || 20) * 0.75;
    if (d >= keep || enemy.stateT > 4.5) {
      enemy.state = 'combat';
      enemy.stateT = 0;
      return;
    }
    // 后撤方向 + 少量侧移，避免直线倒退被预瞄
    const side = (enemy.stateT % 2 < 1) ? 1 : -1;
    const mx = -dx / d + (-dz / d) * side * 0.35;
    const mz = -dz / d + (dx / d) * side * 0.35;
    const ml = Math.hypot(mx, mz) || 1;
    world._aiMoveTo(enemy,
      enemy.body.position.x + mx / ml * 6,
      enemy.body.position.z + mz / ml * 6,
      enemy.spec.speed * 0.95, dt);
    // 寻路只决定位移，不能把瞄准朝向改掉，否则会与“面向目标”每帧互抢
    enemy.angle = aim;
    // 后撤时仍会边退边打（精度由 _blindFire/散布惩罚体现）
    if (enemy.fireCd > 0) enemy.fireCd -= dt;
    if (enemy.fireCd <= 0 && enemy.weapon && !enemy.weapon.def.melee &&
        enemy.weapon.loaded && enemy.weapon.loaded.qty > 0) {
      enemy._blindFire = true;
      world.enemyFire(enemy, target);
      enemy._blindFire = false;
      enemy.fireCd = Math.max(enemy.fireCd, 0.35);
    }
  },

  /* ===================== 同阵营互救 ===================== */
  _findDownedMate(world, enemy, maxDist = 16) {
    const faction = enemy.spec && enemy.spec.faction;
    if (!faction) return null;
    let best = null, bestD = maxDist;
    const list = [];
    if (faction === 'player' && world.player) list.push(world.player);
    for (const e of world.enemies) {
      if (e === enemy || !e.alive || !e.status) continue;
      if ((e.spec && e.spec.faction) !== faction) continue;
      list.push(e);
    }
    for (const mate of list) {
      if (!mate.alive || !mate.body || !mate.status || !mate.status.isDowned() || mate.status.isDead()) continue;
      // 已被其他活着的队友认领的伤员不再重复派单
      if (mate._aidBy && mate._aidBy !== enemy && mate._aidBy.alive) continue;
      const d = Math.hypot(mate.body.position.x - enemy.body.position.x,
        mate.body.position.z - enemy.body.position.z);
      if (d < bestD) { bestD = d; best = mate; }
    }
    return best;
  },

  _aiHasAid(enemy) {
    // Boss 不参与拉人：它的职责是压制，被小兵拖去救人只会白给。
    if (enemy && enemy.spec && enemy.spec.boss) return false;
    const inv = enemy && enemy.lootInv;
    if (!inv) return false;
    for (const it of inv.items.values()) {
      if (!it || it.table !== 'medical') continue;
      const def = inv.getDef(it);
      const kind = def && def.use && def.use.kind;
      if (kind === 'surgery' || kind === 'blood' || kind === 'bandage') return true;
    }
    return false;
  },

  _abortAid(world, enemy, mate, ban = true) {
    if (mate && mate._aidBy === enemy) mate._aidBy = null;
    enemy.aidTarget = null;
    enemy._aidT = 0;
    if (enemy.isAlly) enemy._allyAidFor = null;
    if (ban) enemy._aidBanUntil = world.time + 8 + Math.random() * 5;
    // 被打了/看到敌人：立刻放下伤员，回到战斗或找掩体，不再站着被点。
    if (world.player && world.player.alive && world.player.body) {
      enemy.state = 'combat';
      enemy.awareness = 1;
      enemy.targetEntity = world.player;
      enemy.targetPos = { x: world.player.body.position.x, z: world.player.body.position.z };
      enemy.reactionTimer = Math.min(enemy.reactionTimer || 0.2, 0.12);
    } else {
      enemy.state = 'patrol';
    }
  },

  _aidDowned(world, enemy, dt) {
    enemy.stateT += dt;
    enemy.isCrouching = false;
    enemy.body.height = 2.4; enemy.body.halfH = 1.2;
    const mate = enemy.aidTarget;
    if (!mate || !mate.alive || !mate.status || !mate.status.isDowned()
        || (mate._aidBy && mate._aidBy !== enemy)) {
      if (mate && mate._aidBy === enemy) mate._aidBy = null;
      enemy.state = 'patrol'; enemy.aidTarget = null; enemy._aidT = 0; return;
    }
    // ★ 被玩家/其他敌人打中就中断救援。旧版会硬读完 3.2 秒，玩家打他也没反应。
    if (enemy._lastDamageAt && world.time - enemy._lastDamageAt < 3.0) {
      this._abortAid(world, enemy, mate);
      return;
    }
    // 视野里还有敌人：先打，不救。避免在枪口下围成一圈。
    const threat = enemy.targetEntity;
    if (threat && threat.alive && threat.body) {
      const td = Math.hypot(threat.body.position.x - enemy.body.position.x,
        threat.body.position.z - enemy.body.position.z);
      if (td < 35 && this._checkLOS(world, enemy, threat)) {
        this._abortAid(world, enemy, mate);
        return;
      }
    }
    // 认领伤员：同一名伤员只允许一个救援者，其余人负责掩护/继续战斗。
    mate._aidBy = enemy;
    const dx = mate.body.position.x - enemy.body.position.x;
    const dz = mate.body.position.z - enemy.body.position.z;
    const d = Math.hypot(dx, dz);
    enemy.angle = Math.atan2(dz, dx);
    if (d > 2.3) {
      world._aiMoveTo(enemy, mate.body.position.x, mate.body.position.z, (enemy.spec.speed || 4.6) * 0.9, dt);
      enemy._aidT = 0;
      return;
    }
    enemy.body.velocity.x = 0;
    enemy.body.velocity.z = 0;
    enemy._aidT = (enemy._aidT || 0) + dt;
    if (enemy._aidT >= 3.2) {
      const ok = world._reviveByAI(mate, enemy);
      if (mate._aidBy === enemy) mate._aidBy = null;
      if (!ok) {
        // 没有对症药品：放弃救援，回战斗/巡逻
        enemy.state = 'patrol';
        enemy.aidTarget = null;
        enemy._aidT = 0;
        return;
      }
      enemy.state = 'combat';
      enemy.aidTarget = null;
      enemy._aidT = 0;
      enemy._aidBanUntil = world.time + 1.5;
    }
  },

  // ★ AI 投掷物决策：满足距离/库存/冷却/队友安全后，进入 nade 状态。
  //   这不是“每帧随机扔雷”：先过一次思考间隔与概率，再走 0.7~1.2 秒前摇。
  // ★ 投掷前简单预判弹道：AI 会考虑自己扔出去的手雷也会撞墙/顶板弹回来。
  //   只做“路径上有没有障碍”的粗略检查，不追求弹跳落点解算——人类也控不好。
  _grenadePathClear(world, enemy, target, def) {
    if (!world || !enemy || !enemy.body || !target || !target.body || !def) return true;
    const G = 14.0;
    const startX = enemy.body.position.x + Math.cos(enemy.angle) * 0.45;
    const startZ = enemy.body.position.z + Math.sin(enemy.angle) * 0.45;
    const startY = enemy.body.position.y + (enemy.body.halfH || 1.2) * 0.9;
    const tx = target.body.position.x;
    const tz = target.body.position.z;
    const d = Math.hypot(tx - startX, tz - startZ);
    const flight = Math.max(0.55, Math.min(1.7, d / 22));
    const vy = (0.15 - startY + 0.5 * G * flight * flight) / flight;
    const bodies = (world.physics && world.physics.bodies) || [];
    const solid = bodies.filter(b => b && b.userData
      && (b.userData.type === 'obstacle' || b.userData.type === 'container'));
    // 采样整条抛物线，任何采样点落进实体内部都视为“会弹回来”。
    for (let i = 1; i <= 14; i++) {
      const t = flight * i / 14;
      const x = startX + (tx - startX) * (t / flight);
      const z = startZ + (tz - startZ) * (t / flight);
      const y = startY + vy * t - 0.5 * G * t * t;
      if (y <= 0.15) break;
      for (const b of solid) {
        const halfW = b.halfW || 1, halfD = b.halfD || 1;
        const yMin = b.yMin !== null && b.yMin !== undefined ? b.yMin : (b.position.y - (b.halfH || b.height / 2 || 1));
        const yMax = b.yMax !== null && b.yMax !== undefined ? b.yMax : (b.position.y + (b.halfH || b.height / 2 || 1));
        if (Math.abs(x - b.position.x) <= halfW + 0.12
          && Math.abs(z - b.position.z) <= halfD + 0.12
          && y >= yMin - 0.08 && y <= yMax + 0.08) return false;
      }
    }
    return true;
  },

  _considerGrenade(world, enemy, target, dist, ai) {
    // ★ Moments 在警告/未仇恨阶段只观察、不扔任何伤害性投掷物。
    if (enemy.isMoment && !world._momentAggro) return false;
    const skill = ai.grenade || 0;
    if (skill <= 0 || !target || !target.alive || !target.body) return false;
    if (enemy.state !== 'combat') return false;
    let list = world._aiGrenadeList ? world._aiGrenadeList(enemy) : [];
    // ★ 烟雾弹是防御性道具，交给 _allyUseSmoke 在撤退/挨打时使用；
    //   普通进攻投掷不会把烟扔到敌人脚下浪费掉。
    if (enemy.isAlly) list = list.filter(id => id !== 'smoke');
    if (!list.length) return false;
    if (dist < 7 || dist > 34) return false;
    if (enemy._nadeCd && world.time < enemy._nadeCd) return false;
    if (enemy._nadeThink && world.time < enemy._nadeThink) return false;
    enemy._nadeThink = world.time + 1.0 + Math.random() * 0.8;
    if (Math.random() > 0.28 + skill * 0.5) return false;

    // 优先破片；没有破片才用库存里的第一种（震撼/闪光/燃烧）
    const defId = list.find(id => {
      const d = world.engine.content.get('nade', id);
      return d && d.effect === 'frag';
    }) || list[0];
    const def = world.engine.content.get('nade', defId);
    if (!def) return false;

    // 队友安全：目标落点爆区内不能有友军/非敌对单位，避免 AI 一颗雷清空自己小队
    const clearR = Math.max(
      def.effect === 'frag' ? 10 : 6,
      (def.effect === 'flash' || def.effect === 'stun') ? (def.radius || 12) : 0
    );
    for (const mate of world.enemies) {
      if (mate === enemy || !mate.alive) continue;
      if (world.isHostile(mate.spec.faction, enemy.spec.faction)) continue;
      const dm = Math.hypot(mate.body.position.x - target.body.position.x,
        mate.body.position.z - target.body.position.z);
      if (dm < clearR) return false;
    }
    // 友方投掷还要避开玩家：玩家不在 world.enemies 里，旧版会朝玩家脚边的敌人扔雷
    if (enemy.isAlly && world.player && world.player.alive) {
      const dp = Math.hypot(world.player.body.position.x - target.body.position.x,
        world.player.body.position.z - target.body.position.z);
      if (dp < clearR + 2) return false;
    }
    // 目标贴得太近，自己也在爆区里：不扔。破片/燃烧按真实半径 + 落点散布留安全余量；
    // 闪光/震撼对投掷者本人豁免（AI 会闭眼/背身），但仍要求基本距离。
    const minSelf = def.effect === 'frag' ? (def.radius || 6) + 3 : 9;
    if (dist < Math.max(clearR * 0.85, minSelf)) return false;
    // ★ 弹道被墙/顶板挡住时宁可不扔，也不要扔出去弹回自己脚下。
    if (!this._grenadePathClear(world, enemy, target, def)) {
      enemy._nadeCd = world.time + 3.5;
      return false;
    }

    enemy._nadeDefId = defId;
    enemy._nadeWindup = 0.7 + Math.random() * 0.5;
    enemy._nadeWarned = false;
    enemy.state = 'nade';
    enemy.stateT = 0;
    enemy.body.velocity.x = 0;
    enemy.body.velocity.z = 0;
    return true;
  },

  /* ===================== 友方 AI（匹配队友） ===================== */
  // 友方复用同一套感知/射击/换弹/投掷数据，差别只在：跟随玩家、支援、对话。
  _allyUseSkills(world, ally, target, dist) {
    if (!ally || !ally.skillDefs || !ally.skillDefs.length) return;
    if (ally.state === 'selfaid' || ally.state === 'aid' || ally.state === 'remove') return;
    if (world.time < (ally._skillCheckAt || 0)) return;
    ally._skillCheckAt = world.time + 1.3;
    const now = world.time;
    const st = ally.status;
    for (const def of ally.skillDefs) {
      if (!def || !def.kind) continue;
      if ((ally._skillReady && ally._skillReady[def.id] || 0) > now) continue;
      let used = false;
      const kind = def.kind;
      if (kind === 'suppress' && target && dist < (def.radius || 22) && dist > 3) {
        world._suppressEnemies(ally, def);
        used = true;
      } else if (kind === 'inspire') {
        const hurt = (world.allies || []).some(a => a.alive && a.status && a.status.healthQuality < 75);
        if (hurt || (target && dist < 40)) { world._inspirePulse(ally, def); used = true; }
      } else if (kind === 'mimicArmor' && st && st.healthQuality < 82) {
        used = world._startMimic(ally, def);
      } else if (kind === 'backflash' && target && dist < (def.radius || 14)) {
        world._backflash(ally, def);
        used = true;
      } else if (kind === 'catleap' && target && dist > 7 && dist < 38) {
        // ★ 猫跃必须真的位移：向目标侧翼落点跃迁，而不是原地起跳。
        //   旧的直接写 velocity 会在同一帧被 _aiMoveTo 覆盖，看起来像原地抖了一下。
        const dx = target.body.position.x - ally.body.position.x;
        const dz = target.body.position.z - ally.body.position.z;
        const dl = Math.hypot(dx, dz) || 1;
        const side = Math.random() < 0.5 ? 1 : -1;
        const lx = target.body.position.x + (-dz / dl) * side * 5.5;
        const lz = target.body.position.z + (dx / dl) * side * 5.5;
        let vx = lx - ally.body.position.x, vz = lz - ally.body.position.z;
        const vl = Math.hypot(vx, vz) || 1;
        const leapSpeed = 16;
        ally._leapUntil = now + 0.34;
        ally._leapVX = vx / vl * leapSpeed;
        ally._leapVZ = vz / vl * leapSpeed;
        ally.body.velocity.x = ally._leapVX;
        ally.body.velocity.z = ally._leapVZ;
        ally.body.velocity.y = Math.max(ally.body.velocity.y, 4.8);
        ally.body.wake();
        ally.angle = Math.atan2(vz, vx);
        world._spawnSkillAura(ally, 0xffb0d8, 0.6);
        world._playSFXAt('switch', ally.body.position.x, ally.body.position.z, { volume: 0.45, maxDist: 30 });
        used = true;
      } else if (kind === 'srdispte' && target && dist < 50) {
        // 凯特：Srdispte 短时强化机动与射击稳定性
        ally._catCatch = true;
        ally._aiSpeedMul = Math.max(ally._aiSpeedMul || 1, 1.22);
        ally._skillBuffUntil = now + (def.duration || 10);
        ally.status.addEffect('srdispte', def.duration || 10, 1);
        world._spawnSkillAura(ally, 0xff6ec7, 1.0);
        used = true;
      } else if (kind === 'hate' && target && dist < 42) {
        // 玲娜：Hate 短时高速、快速换弹与更稳的枪线
        ally._catCatch = true;
        ally._aiSpeedMul = Math.max(ally._aiSpeedMul || 1, 1.28);
        ally._skillBuffUntil = now + 8;
        ally.status.addEffect('hate', 8, 1);
        ally.fireCd = Math.min(ally.fireCd || 0, 0.1);
        world._spawnSkillAura(ally, 0xff7a2a, 1.1);
        used = true;
      } else if (kind === 'radiantReturn' && st && st.healthQuality < 95) {
        // 布雯：拟载护甲，给队友一层可被击碎的额外防护
        used = world._startMimic(ally, def);
      }
      if (used) {
        ally._skillReady[def.id] = now + (def.cd || 30);
        const nm = world.engine.i18n.t(def.name || def.id);
        world._squadSay(ally.allyName, world._dlg('ally.skill', { name: nm }));
        world._spawnSkillAura(ally, 0x9fd8ff, 0.5);
        return;
      }
    }
  },

  // ★ 队友导弹防御：发现来袭导弹/火箭时先横移规避，有枪线时尝试用子弹打爆。
  //   他们不是“知道有导弹机制却站着挨炸”的木桩。
  _allyProjectileDefense(world, ally, dt) {
    if (!ally || !ally.body || !world.projectiles || !world.projectiles.length) return false;
    let threat = null, bestT = Infinity;
    for (const pr of world.projectiles) {
      if (!pr || !pr.pos || !pr.homingTarget) continue;
      if (pr.owner === ally || (pr.owner && pr.owner.isAlly)) continue;
      const d = Math.hypot(pr.pos.x - ally.body.position.x, pr.pos.z - ally.body.position.z);
      if (d > 34) continue;
      if (d < bestT) { bestT = d; threat = pr; }
    }
    if (!threat) return false;
    if (!ally._missileSaidAt || world.time > ally._missileSaidAt + 10) {
      ally._missileSaidAt = world.time;
      world._squadSay(ally.allyName, '导弹！散开，能打就打！');
    }
    // 尝试拦截：距离 8~45m，有枪、有弹、有射界；命中率随距离与训练度衰减。
    if (bestT >= 8 && bestT <= 45 && ally.weapon && !ally.weapon.def.melee
        && ally.weapon.loaded && ally.weapon.loaded.qty > 0
        && world.time > (threat._allyInterceptAt || 0)) {
      threat._allyInterceptAt = world.time + 0.35;
      world._allyShootProjectile(ally, threat);
    }
    // 横移规避：沿导弹速度的垂直方向拉开 7m，持续 1.1s。
    if (!ally._missileDodgeUntil || world.time > ally._missileDodgeUntil) {
      const vx = threat.vel ? threat.vel.x : 0, vz = threat.vel ? threat.vel.z : 0;
      const vl = Math.hypot(vx, vz) || 1;
      const side = Math.random() < 0.5 ? 1 : -1;
      const tx = ally.body.position.x + (-vz / vl) * 7 * side;
      const tz = ally.body.position.z + (vx / vl) * 7 * side;
      ally._missileDodgePoint = { x: tx, z: tz };
      ally._missileDodgeUntil = world.time + 1.1;
    }
    if (ally._missileDodgePoint) {
      world._aiMoveTo(ally, ally._missileDodgePoint.x, ally._missileDodgePoint.z,
        (ally.spec.speed || 4.8) * 1.4, dt);
      ally.angle = Math.atan2(ally._missileDodgePoint.z - ally.body.position.z,
        ally._missileDodgePoint.x - ally.body.position.x);
      return true;
    }
    return false;
  },

  // ★ 队友也会打敌方侦察无人机：有枪线、有弹时优先清除侦察节点。
  _allyAttackEnemyDrone(world, ally, dt) {
    if (!ally || !ally.body || !ally.weapon || ally.weapon.def.melee) return false;
    if (!world.enemyDrones || !world.enemyDrones.length) return false;
    if (!ally.weapon.loaded || (ally.weapon.loaded.qty || 0) <= 0) return false;
    let best = null, bestD = 34;
    for (const d of world.enemyDrones) {
      if (!d || !d.alive || !d.mesh) continue;
      const dx = d.mesh.position.x - ally.body.position.x;
      const dy = d.mesh.position.y - (ally.body.position.y + (ally.body.halfH || 1.2) * 0.8);
      const dz = d.mesh.position.z - ally.body.position.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist > bestD) continue;
      const los = this._checkLOS(world, ally, { body: { position: d.mesh.position } });
      if (!los) continue;
      best = d; bestD = dist;
    }
    if (!best) return false;
    ally.angle = Math.atan2(best.mesh.position.z - ally.body.position.z,
      best.mesh.position.x - ally.body.position.x);
    if (ally.fireCd > 0) {
      ally.fireCd -= dt;
      return true;
    }
    const eyeY = ally.body.position.y + (ally.body.halfH || 1.2) * 0.8;
    world._spawnTracer(ally.body.position.x, eyeY, ally.body.position.z,
      best.mesh.position.x, best.mesh.position.y, best.mesh.position.z, 0xffd080);
    world._damageMomentDrone(best, 1000);
    world._playSFXAt('shot_rifle', ally.body.position.x, ally.body.position.z,
      { volume: 0.32, maxDist: 42 });
    ally.fireCd = 0.34 + Math.random() * 0.18;
    if (ally.weapon.loaded) {
      if (Array.isArray(ally.weapon.loaded.queue) && ally.weapon.loaded.queue.length) ally.weapon.loaded.queue.shift();
      ally.weapon.loaded.qty = Math.max(0, (ally.weapon.loaded.qty || 0) - 1);
    }
    return true;
  },

  // ★ 队友不站在玩家准星/枪线上：玩家开镜或屏息时，横移离开射线。
  _allyAvoidPlayerLine(world, ally) {
    const p = world.player;
    if (!p || !p.body || !ally || !ally.body) return false;
    if (!(p.ads || p.holdingBreath)) return false;
    const dx = ally.body.position.x - p.body.position.x;
    const dz = ally.body.position.z - p.body.position.z;
    const d = Math.hypot(dx, dz);
    if (d < 1.2 || d > 14) return false;
    const yaw = p.angle || 0;
    const fx = Math.cos(yaw), fz = Math.sin(yaw);
    const along = dx * fx + dz * fz;
    if (along < 1.0) return false;
    const lateral = dx * (-fz) + dz * fx;
    if (Math.abs(lateral) > 1.6) return false;
    const side = lateral > 0 ? -1 : 1;
    world._aiMoveTo(ally,
      p.body.position.x + (-fz) * 3.2 * side,
      p.body.position.z + fx * 3.2 * side,
      (ally.spec.speed || 4.8) * 1.15, 0.016);
    return true;
  },

  // ★ 队友使用烟雾弹：重伤/刚挨打/后撤时在敌我之间拉烟，切断敌方枪线。
  //   只让“有烟 + 有战术判断”的队友用，不会每帧乱扔。
  _allyUseSmoke(world, ally, target, dist) {
    if (!ally || !ally.body || !target || !target.body) return false;
    if (ally.state === 'nade' || ally.state === 'aid' || ally.state === 'selfaid' || ally.state === 'remove') return false;
    if (world.time < (ally._allySmokeCd || 0)) return false;
    const st = ally.status;
    if (!st || st.isDowned()) return false;
    if (dist < 7 || dist > 40) return false;
    const list = world._aiGrenadeList ? world._aiGrenadeList(ally) : [];
    if (!list.includes('smoke')) return false;
    const underFire = ally._lastDamageAt && world.time - ally._lastDamageAt < 4;
    const hp = st.healthQuality;
    if (!(hp < 58 || underFire || ally._allyRetreating)) return false;
    // 已经在烟里就别再浪费一枚。
    if ((world.smokeFields || []).some(f => Math.hypot(f.x - ally.body.position.x, f.z - ally.body.position.z) < 9)) return false;
    const dx = target.body.position.x - ally.body.position.x;
    const dz = target.body.position.z - ally.body.position.z;
    const dl = Math.hypot(dx, dz) || 1;
    const sx = ally.body.position.x + dx / dl * 3.2;
    const sz = ally.body.position.z + dz / dl * 3.2;
    ally._nadeDefId = 'smoke';
    ally._nadeTargetOverride = {
      alive: true,
      body: { position: { x: sx, y: 0, z: sz }, velocity: { x: 0, z: 0 } },
    };
    ally._nadeWindup = 0.5 + Math.random() * 0.25;
    ally._nadeWarned = false;
    ally.state = 'nade';
    ally.stateT = 0;
    ally._allySmokeCd = world.time + 22;
    ally._allyNadeSaid = true;
    world._squadSay(ally.allyName, '烟雾弹，掩护换位！');
    return true;
  },

  // 非 Moments 阵营的 Assee 核心携带者：向地图边缘撤离，途中仍会还击。
  // 这不是“瞬移离场”：玩家可以追、可以打，击杀后核心掉回地面。
  _asceRunner(world, enemy, dt) {
    const a = world.asce;
    if (!a || a.resolved || a.carrierEnemy !== enemy || !enemy.body) {
      enemy._asceRunner = false;
      return;
    }
    // 携带者被打倒后不能继续带着核心跑。
    if (enemy.isDownedState || (enemy.status && enemy.status.isDowned())) {
      enemy.body.velocity.x *= 0.9;
      enemy.body.velocity.z *= 0.9;
      return;
    }
    const p = world.player;
    const half = ((world.mapSpec && world.mapSpec.size) || 200) / 2 - 4;
    if (!enemy._asceEscapeGoal) {
      const ex = enemy.body.position.x, ez = enemy.body.position.z;
      const candidates = [
        { x: half, z: ez }, { x: -half, z: ez },
        { x: ex, z: half }, { x: ex, z: -half },
      ];
      let best = candidates[0], bestScore = -Infinity;
      for (const c of candidates) {
        const dp = p && p.body ? Math.hypot(c.x - p.body.position.x, c.z - p.body.position.z) : 0;
        const de = Math.hypot(c.x - ex, c.z - ez);
        const score = dp - de * 0.35;
        if (score > bestScore) { bestScore = score; best = c; }
      }
      enemy._asceEscapeGoal = best;
    }
    const g = enemy._asceEscapeGoal;
    const gd = Math.hypot(g.x - enemy.body.position.x, g.z - enemy.body.position.z);
    if (gd < 3.0) {
      // 到达边缘后不再往前顶，原地固守；给玩家一段追击窗口。
      enemy.body.velocity.x = 0;
      enemy.body.velocity.z = 0;
      enemy.state = 'combat';
      enemy._asceEdgeT = (enemy._asceEdgeT || 0) + dt;
      if (enemy._asceEdgeT > 20) world._asceLostToFaction(enemy);
    } else {
      world._aiMoveTo(enemy, g.x, g.z, (enemy.spec.speed || 4) * 1.10, dt);
      world._avoidObstacles(world, enemy, dt);
    }
    // 撤离途中仍会对贴近的玩家还击，但不会停下来对枪。
    if (p && p.alive && enemy.weapon && enemy.weapon.loaded && enemy.weapon.loaded.qty > 0) {
      const dp = Math.hypot(p.body.position.x - enemy.body.position.x, p.body.position.z - enemy.body.position.z);
      if (dp < 20) {
        enemy.angle = Math.atan2(p.body.position.z - enemy.body.position.z, p.body.position.x - enemy.body.position.x);
        if (enemy.fireCd > 0) enemy.fireCd -= dt;
        if (enemy.fireCd <= 0) {
          world.enemyFire(enemy, p);
          enemy.fireCd = 0.35 + Math.random() * 0.45;
        }
      }
    }
  },

  // ★ 队友共享“玩家刚和谁交火/从哪挨打”的接触信息：
  //   人类听到队长开枪会立刻转头，而不是等自己的视野锥慢慢扫到敌人。
  _alertAlliesToPos(world, x, z, enemy = null) {
    if (!world || !world.allies || !world.allies.length) return;
    for (const a of world.allies) {
      if (!a || !a.alive || !a.body) continue;
      if (a.status && a.status.isDowned()) continue;
      if (world.time < (a._allyAlertAt || 0)) continue;
      const d = Math.hypot(a.body.position.x - x, a.body.position.z - z);
      if (d > 48) continue;
      a._allyAlertAt = world.time + 2.2;
      if (enemy && enemy.alive) {
        a._allyMarkedTarget = enemy;
        a._allyMarkedUntil = world.time + 8;
      }
      if (!a.targetEntity && ['patrol', 'follow', 'explore', 'prep', 'investigate'].includes(a.state)) {
        a.state = 'investigate';
        a.stateT = 0;
        a.targetPos = { x, z };
        a.awareness = Math.max(a.awareness || 0, 0.68);
      }
    }
  },

  /* ===================== 平民 / 办事员 =====================
     没有武器、不参战；被打中会逃。可以被玩家或流弹杀死，尸体仍留在原地。
     ======================================================== */
  _updateCivilian(world, enemy, dt) {
    const p = world.player;
    if (!p || !p.body || !enemy.body) return;
    const ex = enemy.body.position.x, ez = enemy.body.position.z;
    const dx = p.body.position.x - ex, dz = p.body.position.z - ez;
    const d = Math.hypot(dx, dz) || 1;
    const hurt = enemy._lastDamageAt && world.time - enemy._lastDamageAt < 9;
    if (hurt) {
      enemy.state = 'flee';
      const sp = (enemy.spec.speed || 2.4) * 2.2;
      world._aiMoveTo(enemy, ex - dx / d * 6, ez - dz / d * 6, sp, dt);
      enemy.angle = Math.atan2(-dz, -dx);
      this._avoidObstacles(world, enemy, dt);
      return;
    }
    enemy.state = 'idle';
    enemy.body.velocity.x *= 0.86;
    enemy.body.velocity.z *= 0.86;
    if (d < 7) enemy.angle = Math.atan2(dz, dx);
  },

  /* ===================== 和平现场 · 同伴跟随状态机 =====================
     只服务 world.peaceful 的真实队友实体（据点/土地管理部/银行/神庙）。
     职责：列队跟随、让路、门口不堵人、被抚摸时停下转向、远距离脱困追上。
     禁止：在这里做索敌/开枪/找掩体；那些交给出战时的 _updateAlly。
     ==================================================================== */
  _updateFieldCompanion(world, enemy, dt) {
    const p = world.player;
    if (!p || !p.alive || !p.body) return;
    const st = enemy.status;
    if (st && typeof st.isDowned === 'function' && st.isDowned()) {
      enemy.body.velocity.x *= 0.9;
      enemy.body.velocity.z *= 0.9;
      return;
    }
    // ★ 和平现场里被判定为叛徒：她们不会再跟着你，也不在据点里开枪；
    //   直接往远离你的方向退，等离开现场/结算时走永久离队流程。
    if (world._betrayedByPlayer || enemy.isBetrayed) {
      enemy.isBetrayed = true;
      enemy.state = 'flee';
      enemy.targetEntity = null;
      const ax = enemy.body.position.x - p.body.position.x;
      const az = enemy.body.position.z - p.body.position.z;
      const al = Math.hypot(ax, az) || 1;
      world._aiMoveTo(enemy,
        enemy.body.position.x + ax / al * 5,
        enemy.body.position.z + az / al * 5,
        (enemy.spec.speed || 4.8) * 1.3, dt);
      enemy.angle = Math.atan2(az, ax);
      this._avoidObstacles(world, enemy, dt);
      return;
    }
    // 现场里的同伴永远不趴下/不蹲守；有伤也先跟着走。
    if (enemy.prone) this._setProne(enemy, false);
    if (enemy.isCrouching) this._setCrouch(enemy, false);

    const px = p.body.position.x, pz = p.body.position.z;
    const dx = px - enemy.body.position.x;
    const dz = pz - enemy.body.position.z;
    const dPlayer = Math.hypot(dx, dz) || 1;

    // ★ 被抚摸：停下、面向玩家、轻微跳一下，不执行跟随。反应结束自动归队。
    if (enemy._petReactT > 0) {
      enemy._petReactT -= dt;
      enemy.body.velocity.x *= 0.72;
      enemy.body.velocity.z *= 0.72;
      enemy.angle = Math.atan2(dz, dx);
      return;
    }

    // ★ 让路：玩家贴到 1.5m 内并且正在移动时，同伴向侧面让开，而不是当一堵墙。
    if (enemy.body.grounded !== false && dPlayer < 1.55) {
      const moving = !!p._movingInput;
      if (moving) {
        const ax = dx / dPlayer, az = dz / dPlayer;
        // 取玩家前进方向的右侧，把站位推到枪线/门口之外
        const rx = -az, rz = ax;
        world._aiMoveTo(enemy, enemy.body.position.x + rx * 1.6, enemy.body.position.z + rz * 1.6,
          (enemy.spec.speed || 4.8) * 1.25, dt);
        this._avoidObstacles(world, enemy, dt);
        return;
      }
    }

    // ★ 编队：队长身后左右各一个，第三/第四人再退半步；室内不会挤在同一点。
    let idx = Number.isFinite(enemy.allyIndex) ? enemy.allyIndex : 0;
    if (idx < 0) idx = 0;
    const side = idx % 2 ? 1 : -1;
    const row = Math.floor(idx / 2);
    const back = 1.55 + row * 0.85;
    const lateral = 1.05 + row * 0.25;
    const yaw = travelHeading(enemy,p,dt);
    const fx = Math.sin(yaw), fz = -Math.cos(yaw);
    const rx = Math.cos(yaw), rz = Math.sin(yaw);
    let tx = px - fx * back + rx * side * lateral;
    let tz = pz - fz * back + rz * side * lateral;

    // ★ 门口/交互站点 3m 内有队长时，同伴退到侧面 2.2m，绝不堵住 4m 门洞。
    const field = world.field;
    const nearStation = field && field.nearestStation;
    if (nearStation && /(exit|door)$/.test(nearStation.id || '')) {
      tx = px - fx * 1.1 + rx * side * 2.1;
      tz = pz - fz * 1.1 + rz * side * 2.1;
    }

    const dTarget = Math.hypot(tx - enemy.body.position.x, tz - enemy.body.position.z);
    if (dTarget > 0.42) {
      let sp = (enemy.spec.speed || 4.8) * 0.75;
      if (dPlayer > 9) sp = (enemy.spec.speed || 4.8) * 1.35;      // 落队了：小跑跟上
      else if (dPlayer > 4.5) sp = (enemy.spec.speed || 4.8) * 1.05;
      else if (dTarget < 0.9) sp *= 0.65;
      world._aiMoveTo(enemy, tx, tz, sp, dt);
      enemy.state = 'follow';
    } else {
      enemy.body.velocity.x *= 0.72;
      enemy.body.velocity.z *= 0.72;
      enemy.state = 'follow';
    }
    this._avoidObstacles(world, enemy, dt);

    // 面向玩家：跟着走时看路，停下时看人。
    if (dTarget < 1.2 || dPlayer < 4.2) enemy.angle = Math.atan2(dz, dx);

    // ★ 脱困：被家具卡住 2.2 秒、且离队长超过 6m，就直接回到身后。
    //   和平现场没有战斗公平性问题，优先保证“队友真的在队伍里”。
    const moved = Math.hypot(enemy.body.velocity.x, enemy.body.velocity.z);
    if (dTarget > 1.0 && moved < 0.25 && dPlayer > 6) {
      enemy._fieldStuckT = (enemy._fieldStuckT || 0) + dt;
      if (enemy._fieldStuckT > 2.2) {
        enemy._fieldStuckT = 0;
        const bx = px - fx * 1.9 + rx * side * 1.2;
        const bz = pz - fz * 1.9 + rz * side * 1.2;
        if (!world._pointBlocked || !world._pointBlocked(bx, 1.2, bz, 0.35)) {
          enemy.body.position.x = bx;
          enemy.body.position.z = bz;
          enemy.body.wake();
        }
      }
    } else {
      enemy._fieldStuckT = 0;
    }

    // 闲置短句：只偶发，不刷屏；战斗中（本函数不跑战斗）不会占用频道。
    if (dTarget < 2.2 && dPlayer < 5.5) this._allyIdleChat(world, enemy);
  },

  _updateAlly(world, enemy, dt) {
    const p = world.player;
    const ai = enemy.spec.ai || {};
    if (!p || !p.alive) return;

    // ★ Prazing「血回声」：感知附近失血/受伤的敌人，把位置共享给小队（不是透视全图）。
    if (enemy.prazingWoundedSense && world.time > (enemy._bloodEchoAt || 0)) {
      enemy._bloodEchoAt = world.time + 5;
      const R = enemy.prazingWoundedSense;
      for (const e of world.enemies) {
        if (!e || e === enemy || !e.alive || e.isAlly || e.isCivilian) continue;
        if (!world.isHostile('player', e.spec ? e.spec.faction : 'nipsel')) continue;
        const d = Math.hypot(e.body.position.x - enemy.body.position.x, e.body.position.z - enemy.body.position.z);
        if (d > R) continue;
        const hurt = e.status && (e.status.healthQuality < 70 || (e.status.blood || 0) < (e.status.maxBlood || 1) * 0.75);
        if (!hurt) continue;
        e.markedUntil = world.time + 7;
        e.markedFaction = 'player';
      }
    }
    const st = enemy.status;
    if (st && st.isDowned()) {
      enemy.body.velocity.x *= 0.9;
      enemy.body.velocity.z *= 0.9;
      if (!enemy._allyDownSaid) {
        enemy._allyDownSaid = true;
        world._squadSay(enemy.allyName, world._dlg('ally.downed'));
      }
      return;
    }

    // ★ 队友也会躲雷：脚边有爆炸投掷物时立刻脱离，而不是站着等炸。
    //   旧版 _updateAlly 绕过了主状态机的 _grenadeThreat，导致队友对落地手雷
    //   完全没有反应，是“满雷直接吃死”的主要原因。
    const incoming = this._grenadeThreat(world, enemy);
    if (incoming) {
      if (!enemy._allyNadeFleeSaid && world.time > (enemy._allyNadeSaidAt || 0)) {
        enemy._allyNadeFleeSaid = true;
        enemy._allyNadeSaidAt = world.time + 8;
        world._squadSay(enemy.allyName, '手雷！散开！');
      }
      enemy.state = 'flee';
      enemy.stateT = 0;
      const ax = enemy.body.position.x - incoming.x;
      const az = enemy.body.position.z - incoming.z;
      const al = Math.hypot(ax, az) || 1;
      const tx = enemy.body.position.x + ax / al * 12;
      const tz = enemy.body.position.z + az / al * 12;
      world._aiMoveTo(enemy, tx, tz, (enemy.spec.speed || 4.8) * 1.35, dt);
      this._avoidObstacles(world, enemy, dt);
      return;
    }
    enemy._allyNadeFleeSaid = false;

    // ★ 导弹防御：先横移/尝试枪击，再回到正常战斗逻辑。
    if (this._allyProjectileDefense(world, enemy, dt)) {
      this._avoidObstacles(world, enemy, dt);
      return;
    }
    // ★ 敌方侦察无人机优先处理：有枪线就打，不追着它跑。
    if (this._allyAttackEnemyDrone(world, enemy, dt)) {
      this._avoidObstacles(world, enemy, dt);
      return;
    }

    // ★ 玩家被判定为叛徒：队友立刻脱离队伍逻辑，把玩家当敌人并拉开枪线
    if (world._betrayedByPlayer) {
      this._updateBetrayedAlly(world, enemy, dt);
      return;
    }

    // 防区跟随玩家：不改这个，_combat 会把队友当成“追出防区”拉回出生点
    enemy.home = { x: p.body.position.x, z: p.body.position.z };
    enemy.patrolRadius = 800;

    let target = this._findTarget(world, enemy, ai);
    let canSee = !!target;
    if (target) reportContact(world, enemy, target);
    let dist = target ? Math.hypot(target.body.position.x - enemy.body.position.x,
      target.body.position.z - enemy.body.position.z) : Infinity;
    // ★ 没有可见目标时解除趴下据枪，避免队友趴着跟队/搜索。
    if (!target || !canSee) {
      enemy._holdProned = false;
      if (enemy.prone) this._setProne(enemy, false);
    }
    // ★ 开局整备/观察：没有可见敌人时先蹲守准备，不主动探索。
    if (!target && enemy.state === 'prep') {
      this._allyPrep(world, enemy, dt);
      this._avoidObstacles(world, enemy, dt);
      return;
    }
    // ★ 玩家正在瞄准时，不要站在他的枪线里挡子弹/吃误伤。
    if (this._allyAvoidPlayerLine(world, enemy)) {
      this._avoidObstacles(world, enemy, dt);
      return;
    }
    if (target) {
      enemy.targetEntity = target;
      this._switchEnemyWeapon(world, enemy, dist, true);
    } else {
      enemy.targetEntity = null;
      // ★ 共享标记（无人机自动标记 / 队友标记）：即使目标在 70m 外也要记住最后位置，
      //   追击 18s 直到看到本人或标记过期。旧版只在 70m 内找标记，无人机在高空
      //   标到的远处敌人队友根本不会去。
      const marked = this._findMarkedTarget(world, enemy, 120);      if (marked) {
        enemy._allyMarkedTarget = marked;
        enemy._allyMarkedUntil = world.time + 18;
        enemy.targetPos = { x: marked.body.position.x, z: marked.body.position.z };
        enemy.awareness = Math.max(enemy.awareness, 0.7);
        if (enemy.state === 'patrol' || enemy.state === 'follow' || enemy.state === 'explore') {
          enemy.state = 'investigate';
          enemy.stateT = 0;
        }
        if (enemy._allyMarkSaidFor !== marked) {
          enemy._allyMarkSaidFor = marked;
          world._squadSay(enemy.allyName, world._dlg('ally.shareMark'));
        }
      } else if (enemy._allyMarkedTarget && enemy._allyMarkedTarget.alive
          && world.time < (enemy._allyMarkedUntil || 0)) {
        enemy.targetPos = {
          x: enemy._allyMarkedTarget.body.position.x,
          z: enemy._allyMarkedTarget.body.position.z,
        };
        enemy.awareness = Math.max(enemy.awareness, 0.6);
      } else if (enemy._lastDamageAt && world.time - enemy._lastDamageAt < 3.5
          && enemy._lastHitSrcX !== undefined) {
        // ★ 刚挨打但没有看到人：先朝弹道来源搜索，不要当场“失忆”原地站着。
        enemy.targetPos = { x: enemy._lastHitSrcX, z: enemy._lastHitSrcZ };
        enemy.awareness = Math.max(enemy.awareness, 0.7);
        if (enemy.state === 'patrol' || enemy.state === 'follow' || enemy.state === 'explore') {
          enemy.state = 'investigate';
          enemy.stateT = 0;
        }
      } else {
        enemy._allyMarkedTarget = null;
        enemy._allyMarkSaidFor = null;
        if (enemy.state !== 'combat' && enemy.state !== 'retreat' && enemy.state !== 'aid') {
          enemy.targetPos = null;
        }
      }
    }

    // ★ Prazer 队友同样按需开启耦合防护
    if (enemy.spec && enemy.spec.prazer && st && !st.isDowned()) {
      const wantProtect = canSee && dist < 60 && (enemy.coupling || 0) > 8;
      enemy.protectionHold = wantProtect;
      if (wantProtect && !enemy.protection) enemy.protection = 'L2';
    }

    // ★ 猫跃位移期间锁住速度，避免 _aiMoveTo 在同一帧把跃迁速度覆盖成走位。
    if (enemy._leapUntil && world.time < enemy._leapUntil) {
      enemy.body.velocity.x = enemy._leapVX || 0;
      enemy.body.velocity.z = enemy._leapVZ || 0;
      if (enemy.body.grounded && world.time < enemy._leapUntil - 0.06) {
        enemy.body.velocity.y = Math.max(enemy.body.velocity.y, 1.6);
      }
      this._avoidObstacles(world, enemy, dt);
      return;
    }
    // 技能强化到期复位：只清队友自己的临时状态，不动基础 ai.composure
    if (enemy._skillBuffUntil && world.time > enemy._skillBuffUntil) {
      enemy._skillBuffUntil = 0;
      enemy._catCatch = false;
      enemy._aiSpeedMul = 1;
    }

    this._allyUseSkills(world, enemy, target, dist);
    // ★ 队友战术烟雾：重伤/挨打/后撤时拉烟切断枪线（只消耗真实库存）。
    if (this._allyUseSmoke(world, enemy, target, dist)) {
      this._avoidObstacles(world, enemy, dt);
      return;
    }

    // ★ 队友优先互救：玩家或队友倒下时，先救人再打。
    //   和敌兵同一规则：有可见敌人/刚挨打时不去送；同一伤员只派一人。
    const downedMate = this._findDownedMate(world, enemy, 24);
    const rescueHit = !!(enemy._lastDamageAt && world.time - enemy._lastDamageAt < 4);
    if (downedMate && this._aiHasAid(enemy) && !canSee && !rescueHit
        && (!downedMate._aidBy || downedMate._aidBy === enemy)) {
      if (enemy._allyAidFor !== downedMate) {
        enemy._allyAidFor = downedMate;
        world._squadSay(enemy.allyName,
          world._dlg(downedMate === p ? 'ally.rescuePlayer' : 'ally.rescueMate'));
      }
      downedMate._aidBy = enemy;
      enemy.state = 'aid';
      enemy.aidTarget = downedMate;
      this._aidDowned(world, enemy, dt);
      this._avoidObstacles(world, enemy, dt);
      return;
    }
    if (enemy._allyAidFor) enemy._allyAidFor = null;

    // ★ 正在自我包扎：停步蹲下，完成后再回到战斗/跟随
    if (enemy.state === 'selfaid') {
      this._aidSelf(world, enemy, dt, canSee, dist);
      this._avoidObstacles(world, enemy, dt);
      return;
    }

    // ★ 玩家建议：只是建议，队友会按自己的伤势判断是否执行
    const current = world._squadOrder;
    const order = current && world.time < current.t && (!current.recipient || current.recipient === enemy) ? current : null;
    if (order && enemy._lastOrderId !== order.id) {
      enemy._lastOrderId = order.id;
      world._squadSay(enemy.allyName, order.type === 'advance' ? world._dlg('ally.orderAdvance') : world._dlg('ally.orderRetreat'));
    }
    const hpQ = st ? st.healthQuality : 100;
    if (order && ((order.type === 'retreat' && (hpQ < 80 || !canSee))
        || (order.type === 'advance' && !canSee && hpQ > 55))) {
      const dxo = order.x - enemy.body.position.x;
      const dzo = order.z - enemy.body.position.z;
      const dOrd = Math.hypot(dxo, dzo);
      enemy.state = order.type === 'retreat' ? 'retreat' : 'advance';
      if (dOrd > 2.2 || Math.abs(enemy.body.footY-order.floorY)>1) {
        const sp = (enemy.spec.speed || 4.8) * (order.type === 'retreat' ? 1.05 : 0.9);
        world._aiMoveTo(enemy, order.x, order.z, sp, dt, order.floorY);
      } else {
        enemy.body.velocity.x = 0;
        enemy.body.velocity.z = 0;
      }
      // 执行建议途中如果伤势过重且没看到敌人，先停下自救
      if (!target && this._considerSelfAid(world, enemy)) {
        this._aidSelf(world, enemy, dt, canSee, dist);
        this._avoidObstacles(world, enemy, dt);
        return;
      }
      this._allySupport(world, enemy, dt, target);
      this._avoidObstacles(world, enemy, dt);
      return;
    }

    // ★ 队友受伤后要真的后撤：血量低于 55% 进入撤退，回升到 68% 以上才回到进攻
    if (enemy._allyRetreating && enemy._allyRetreatUntil && world.time > enemy._allyRetreatUntil) {
      enemy._allyRetreating = false;
      enemy._allyRetreatSaid = false;
      enemy._allyRetreatUntil = 0;
    }
    const allyBleed = st && st.effectiveBleedLevel ? st.effectiveBleedLevel() : 0;
    if (hpQ < 55 || allyBleed >= 2) {
      if (!enemy._allyRetreating) enemy._allyRetreatUntil = world.time + 12;
      enemy._allyRetreating = true;
    } else if (hpQ > 68 && allyBleed <= 0) {
      enemy._allyRetreating = false;
      enemy._allyRetreatUntil = 0;
    }
    if (enemy._allyRetreating && target) {
      enemy.state = 'retreat';
      // 自定义后撤距离：拉到 18m 外，而不是 _retreat 的 keep*0.75（约 10m）就停下
      const ax = enemy.body.position.x - target.body.position.x;
      const az = enemy.body.position.z - target.body.position.z;
      const ad = Math.hypot(ax, az) || 1;
      // ★ 后撤优先去“掩体点”，而不是沿枪线直线后退。
      //   没有掩体时才退向远离目标的方向，避免队友把自己送进开阔地。
      if (!enemy._allyCoverPoint || world.time > (enemy._allyCoverT || 0) || enemy._allyCoverDead) {
        const cover = this._findCover(world, enemy, target);
        enemy._allyCoverPoint = cover || null;
        enemy._allyCoverT = world.time + 7;
      }
      const cover = enemy._allyCoverPoint;
      if (cover && Math.hypot(cover.x - enemy.body.position.x, cover.z - enemy.body.position.z) > 1.4) {
        world._aiMoveTo(enemy, cover.x, cover.z, (enemy.spec.speed || 4.8) * 1.12, dt);
      } else if (cover) {
        enemy.body.velocity.x *= 0.75;
        enemy.body.velocity.z *= 0.75;
        enemy.isCrouching = true;
        enemy.body.height = 1.6; enemy.body.halfH = 0.8;
      } else if (ad < 18) {
        const sp = (enemy.spec.speed || 4.8) * 1.05;
        world._aiMoveTo(enemy,
          enemy.body.position.x + ax / ad * 6,
          enemy.body.position.z + az / ad * 6, sp, dt);
      } else {
        enemy.body.velocity.x *= 0.8;
        enemy.body.velocity.z *= 0.8;
        enemy.isCrouching = true;
        enemy.body.height = 1.6; enemy.body.halfH = 0.8;
      }
      // 找到掩体后清掉旧缓存，避免下一轮抽到同一个点
      if (cover && world.time > (enemy._allyCoverT || 0) - 1) enemy._allyCoverPoint = null;
      if (!enemy._allyRetreatSaid) {
        enemy._allyRetreatSaid = true;
        world._squadSay(enemy.allyName, world._dlg('ally.retreat'));
      }
      // 退到 16m 外、暂时没被贴脸时，停下用自带药品给自己包扎
      if (ad > 16 && this._considerSelfAid(world, enemy)) {
        this._aidSelf(world, enemy, dt, canSee, dist);
        this._avoidObstacles(world, enemy, dt);
        return;
      }
      this._allySupport(world, enemy, dt, target);
      this._avoidObstacles(world, enemy, dt);
      return;
    }
    enemy._allyRetreatSaid = false;

    // 没有可见敌人但伤势明显：先自救，不带着半血去探索/接战
    if (!target && this._considerSelfAid(world, enemy)) {
      this._aidSelf(world, enemy, dt, canSee, dist);
      this._avoidObstacles(world, enemy, dt);
      return;
    }

    // ★ 队伍撤离计划优先于搜索/交战：队长进撤离区、时间不足时会主动靠拢
    if (world._squadPlan === 'extract' && world._squadExtract) {
      const ex = world._squadExtract;
      const ed = Math.hypot(ex.x - enemy.body.position.x, ex.z - enemy.body.position.z);
      enemy.state = 'extract';
      if (ed > 4) {
        world._aiMoveTo(enemy, ex.x, ex.z, (enemy.spec.speed || 4.8) * 1.02, dt);
      } else if (target && canSee) {
        // 已经在撤离区：就地防守，而不是站着挨打
        enemy.isCrouching = false;
        enemy.body.height = 2.4; enemy.body.halfH = 1.2;
        if (enemy.weapon && enemy.weapon.def && enemy.weapon.def.melee) {
          this._meleeCombat(world, enemy, dt, dist, ai);
        } else {
          this._combat(world, enemy, dt, dist, true, ai);
        }
      } else {
        enemy.body.velocity.x = 0;
        enemy.body.velocity.z = 0;
        enemy.isCrouching = true;
        enemy.body.height = 1.6; enemy.body.halfH = 0.8;
      }
      this._allySupport(world, enemy, dt, target);
      this._avoidObstacles(world, enemy, dt);
      return;
    }

    // 医疗、脱险、撤离优先。脱离接触后回到各自的待命点。
    if (enemy._regroup && !target && enemy.state !== 'nade') {
      this._allyFollowPlayer(world, enemy, dt);
      this._allySupport(world, enemy, dt, null);
      this._avoidObstacles(world, enemy, dt);
      return;
    }
    if (enemy._station && !target && enemy.state !== 'nade') {
      const { x, z } = enemy._station;
      enemy.state = 'follow';
      if (Math.hypot(x - enemy.body.position.x, z - enemy.body.position.z) > 1.6) {
        world._aiMoveTo(enemy, x, z, enemy.spec.speed || 4.8, dt);
      } else {
        enemy.body.velocity.x = enemy.body.velocity.z = 0;
      }
      this._allySupport(world, enemy, dt, null);
      this._avoidObstacles(world, enemy, dt);
      return;
    }

    // 投掷前摇期间不再执行其它动作
    if (enemy.state === 'nade') {
      this._throwEnemyGrenade(world, enemy, dt);
      this._avoidObstacles(world, enemy, dt);
      return;
    }

    if (target && canSee) {
      enemy.state = 'combat';
      // ★ 贴脸自动近战：有刀/近战武器就拔出近战，没有才继续用枪托/拳。
      //   队友之前完全不会切近战，近距离只会站着打空或对枪。
      const contactRange = Math.max(2.8,
        (enemy.body.radius || 1.2) + (target.body.radius || 1.2) + 0.5);
      if (dist <= contactRange && enemy.weapons && enemy.weapons.melee
          && enemy.weapon !== enemy.weapons.melee) {
        this._setProne(enemy, false);
        enemy.currentSlot = 'melee';
        enemy.weapon = enemy.weapons.melee;
        enemy._weaponLock = world.time + 1.5;
        enemy.state = 'melee';
        enemy.stateT = 0;
      }
      // ★ 狙击/精确射手远距离趴下据枪；距离拉近或需要转移时由 _combatMove 解除。
      const wRange = enemy.weapon && enemy.weapon.def ? (enemy.weapon.def.range || 0) : 0;
      enemy._holdProned = !!(enemy.weapon && !enemy.weapon.def.melee
        && wRange >= 250 && dist > 42 && enemy.status.healthQuality > 45);
      if (enemy.weapon && enemy.weapon.def && enemy.weapon.def.melee) {
        this._meleeCombat(world, enemy, dt, dist, ai);
      } else {
        this._combat(world, enemy, dt, dist, true, ai);
      }
      if (enemy.state === 'combat') this._considerGrenade(world, enemy, target, dist, ai);
      // 友方投掷：真正出手时用一句短报点告诉玩家，而不是悄悄扔雷
      if (enemy.state === 'nade' && !enemy._allyNadeSaid) {
        enemy._allyNadeSaid = true;
        world._squadSay(enemy.allyName, world._dlg('ally.grenade'));
      }

    } else if (enemy.targetPos) {
      enemy.state = 'investigate';
      this._investigate(world, enemy, dt);
      // 调查结束（8s）后清掉旧点，否则队友会永远朝同一个空位置来回走
      if (enemy.state === 'patrol') enemy.targetPos = null;
    } else {
      this._allyIdleChat(world, enemy);
      const dPlayer = Math.hypot(p.body.position.x - enemy.body.position.x,
        p.body.position.z - enemy.body.position.z);
      // ★ 开局 30 秒是“落地阶段”：队友贴着队长，不主动散开探索。
      //   旧版一进图就各自找点，正好撞上附近刷新的敌人，导致开局连续送人头。
      const followGrace = world.time < 30;
      // 附近有敌人视线但还没进入 combat 时，不要主动散开探索，贴身跟队。
      const threatNear = this._allyThreatNear(world, enemy, 36);
      if (followGrace || threatNear || dPlayer > 34) {
        this._allyFollowPlayer(world, enemy, dt);
      } else if (!this._allyExplore(world, enemy, dt)) {
        this._allyFollowPlayer(world, enemy, dt);
      }
    }

    this._allySupport(world, enemy, dt, target);
    this._avoidObstacles(world, enemy, dt);
    const half = world.mapSpec.size / 2 - 2;
    enemy.body.position.x = Math.max(-half, Math.min(half, enemy.body.position.x));
    enemy.body.position.z = Math.max(-half, Math.min(half, enemy.body.position.z));
    if (enemy.hitFlash > 0) enemy.hitFlash -= dt;
  },

  // 背叛状态：不再跟随/治疗/接受命令；低距离优先脱离，远距离把玩家当目标射击
  _updateBetrayedAlly(world, enemy, dt) {
    const p = world.player;
    if (!p || !p.body || !p.alive) return;
    enemy.isBetrayed = true;
    enemy.targetEntity = p;
    const dx = p.body.position.x - enemy.body.position.x;
    const dz = p.body.position.z - enemy.body.position.z;
    const d = Math.hypot(dx, dz) || 1;
    if (d < 26) {
      enemy.state = 'flee';
      world._aiMoveTo(enemy,
        enemy.body.position.x - dx / d * 20,
        enemy.body.position.z - dz / d * 20,
        (enemy.spec.speed || 4.8) * 1.35, dt);
    } else {
      enemy.state = 'combat';
      enemy.body.velocity.x = 0;
      enemy.body.velocity.z = 0;
      enemy.angle = Math.atan2(dz, dx);
    }
    // 拉开到 8m 外后仍会还击；近身时优先逃，不站着对枪
    if (d > 8 && d < 46 && enemy.weapon && enemy.weapon.loaded && enemy.weapon.loaded.qty > 0) {
      if (enemy.fireCd > 0) enemy.fireCd -= dt;
      if (enemy.fireCd <= 0) {
        world.enemyFire(enemy, p);
        enemy.fireCd = 0.4 + Math.random() * 0.5;
      }
    }
    this._avoidObstacles(world, enemy, dt);
  },

  _allyIdleChat(world, enemy) {
    if (world.time < (enemy._allyIdleCd || 0)) return;
    enemy._allyIdleCd = world.time + 18 + Math.random() * 16;
    let line = world._dlg('ally.idle');
    // ★ 只有 Prazer 才有尾巴/兽耳，人类队友（叶）不会说这种台词。
    if (enemy.charSpec && enemy.charSpec.prazer && Math.random() < 0.25) line = world._dlg('ally.idlePrazer');
    world._squadSay(enemy.allyName, line);
  },

  _allySupport(world, enemy, dt, target) {
    const p = world.player;
    const now = world.time;
    const st = enemy.status;
    if (!p || !st) return;

    // 自我急救已改成可见的 `selfaid` 状态（见 _considerSelfAid / _aidSelf）：
    // 队友会先停步、蹲下包扎，再回到战斗，不再在奔跑中瞬间回血。

    // 侦察/标记：队内第一名负责共享标记，其他人直接受益
    if (enemy.allyIndex === 0 && target && now > (enemy._allyMarkCd || 0)) {
      enemy._allyMarkCd = now + 12;
      world._markEntity(target, 10, 'ally_mark', 'player');
      world._squadSay(enemy.allyName, world._dlg('ally.mark'));
    }

    // 医疗兵：在 10m 内给最重的队友/玩家包扎（会补血、封堵 2 级出血、修复最伤部位）
    if (enemy.allyRole === 'medic' && now > (enemy._allyAidCd || 0)) {
      const patients = [p, ...world.allies].filter(a =>
        a && a.alive && a !== enemy && a.status && !a.status.isDowned() && a.status.healthQuality < 62);
      patients.sort((a, b) => a.status.healthQuality - b.status.healthQuality);
      const patient = patients.find(a =>
        Math.hypot(a.body.position.x - enemy.body.position.x, a.body.position.z - enemy.body.position.z) < 10);
      if (patient) {
        enemy._allyAidCd = now + 16;
        const s = patient.status;
        const pid = 'ally_heal_' + (patient === p ? 'player' : (patient.allyIndex !== undefined ? patient.allyIndex : patient.uid));
        // ★ 队友治疗改为被动进程：医疗兵把药递过来/包扎的 2.2 秒里，
        //   玩家仍可换弹、观察、移动；多个被动治疗也可以同时存在。
        if (!world.actionProcess.hasPassive(pid)) {
          let worst = null, ratio = 1;
          for (const k in s.parts) {
            const r = s.parts[k].hp / s.parts[k].maxHp;
            if (r < ratio) { ratio = r; worst = k; }
          }
          const totalBlood = s.maxBlood * 0.12;
          const totalPart = worst ? s.parts[worst].maxHp * 0.12 : 0;
          let bloodDone = 0, partDone = 0;
          world.actionProcess.startPassive({
            id: pid, label: '队友处理伤口', duration: 2.2,
            onTick: (pct) => {
              if (!patient.alive || !s) return;
              const wantBlood = totalBlood * pct;
              if (wantBlood > bloodDone) {
                s.blood = Math.min(s.maxBlood, s.blood + (wantBlood - bloodDone));
                bloodDone = wantBlood;
              }
              if (worst && s.parts[worst]) {
                const wantPart = totalPart * pct;
                if (wantPart > partDone) {
                  s.parts[worst].hp = Math.min(s.parts[worst].maxHp,
                    s.parts[worst].hp + (wantPart - partDone));
                  partDone = wantPart;
                }
              }
              s.updateOverallHealth();
            },
            onComplete: () => {
              if (!patient.alive || !s) return;
              s.sealBleeding(2);
              s.updateOverallHealth();
            },
          });
          world._squadSay(enemy.allyName,
            world._dlg('ally.heal', { target: patient === p ? '队长' : (patient.allyName || '队友') }));
        }
      }
    }

    // 低血量 / 玩家重伤 / 计划汇报
    if (st.healthQuality < 35 && !enemy._allyLowSaid) {
      enemy._allyLowSaid = true;
      world._squadSay(enemy.allyName, world._dlg('ally.low'));
    } else if (st.healthQuality > 60) {
      enemy._allyLowSaid = false;
    }
    if (p.status && p.status.healthQuality < 40 && now > (world._allyPlayerLowCd || 0)) {
      world._allyPlayerLowCd = now + 18;
      world._squadSay(enemy.allyName, world._dlg('ally.playerLow'));
    }
    if (p.status && p.status.isDowned() && !world._allyPlayerDownSaid) {
      world._allyPlayerDownSaid = true;
      world._squadSay(enemy.allyName, world._dlg('ally.playerDown'));
    }
    // 低弹量报点：让队友的弹药状态也成为可听信息
    const w = enemy.weapon;
    if (w && w.loaded && w.magCap && w.loaded.qty <= Math.max(2, Math.floor(w.magCap * 0.2))
        && now > (enemy._allyAmmoCd || 0)) {
      enemy._allyAmmoCd = now + 14;
      world._squadSay(enemy.allyName, world._dlg(Math.max(w.reserve || 0, w._aiReserve || 0) > 0 ? 'ally.ammoLow' : 'ally.ammoOut'));
    }
    if (enemy.allyIndex === 0 && now > (enemy._allyPlanCd || 0)) {
      enemy._allyPlanCd = now + 32 + Math.random() * 16;
      world._squadSay(enemy.allyName, world._dlg(target ? 'ally.planCombat' : 'ally.planIdle'));
    }
  },

  // ★ 开局整备：蹲在玩家附近掩体后观察，检查弹匣/状态，不主动散开。
  _allyPrep(world, ally, dt) {
    const p = world.player;
    if (!p || !p.body) return;
    if (!ally._prepUntil) ally._prepUntil = world.time + 6;
    // ★ 整备阶段先把弹匣补满：不会带着半空弹匣进入第一轮接敌。
    const w = ally.weapon;
    const prepReserve = w ? Math.max(w.reserve || 0, w._aiReserve || 0) : 0;
    if (w && w.loaded && w.magCap && w.loaded.qty < w.magCap && prepReserve > 0) {
      const need = Math.min(w.magCap - w.loaded.qty, prepReserve);
      if (Array.isArray(w.loaded.queue)) {
        for (let i = 0; i < need; i++) w.loaded.queue.push(w.def.ammoType);
        w.loaded.qty = w.loaded.queue.length;
      } else {
        w.loaded.qty += need;
      }
      const invReserve = Math.max(0, w.reserve || 0);
      const fromInv = Math.min(need, invReserve);
      if (typeof w.consumeReserve === 'function' && fromInv > 0) w.consumeReserve(fromInv);
      else if (fromInv > 0) w.reserve = Math.max(0, (w.reserve || 0) - fromInv);
      if (w._aiReserve !== undefined) w._aiReserve = Math.max(0, (w._aiReserve || 0) - (need - fromInv));
    }
    const yaw = p.angle || 0;
    const side = (ally.allyIndex % 2 === 0 ? -1 : 1);
    const tx = p.body.position.x + Math.cos(yaw) * side * 2.8 - Math.sin(yaw) * 1.8;
    const tz = p.body.position.z + Math.sin(yaw) * side * 2.8 + Math.cos(yaw) * 1.8;
    const d = Math.hypot(tx - ally.body.position.x, tz - ally.body.position.z);
    if (d > 1.6) {
      world._aiMoveTo(ally, tx, tz, (ally.spec.speed || 4.8) * 0.5, dt);
      ally.angle = yaw;
      return;
    }
    ally.body.velocity.x *= 0.7;
    ally.body.velocity.z *= 0.7;
    this._setCrouch(ally, true);
    // 缓慢扫视两侧，而不是呆站
    if (!ally._prepLookAt || world.time > ally._prepLookAt) {
      ally._prepLookAt = world.time + 1.8 + Math.random() * 1.4;
      ally.angle = yaw + (Math.random() * 2 - 1) * 0.9;
    }
    if (world.time > ally._prepUntil) {
      this._setCrouch(ally, false);
      ally.state = 'follow';
      world._squadSay(ally.allyName, '弹匣检查完毕，观察四周。');
    }
  },

  /* ===================== 友方 AI 探索 / 跟随 ===================== */
  _allyFollowPlayer(world, enemy, dt) {
    const p = world.player;
    if (!p || !p.body) return;
    enemy.state = 'follow';
    // ★ 两名队友分居玩家左右后方，避免叠在同一个点互相挡枪/一起被手雷覆盖。
    const side = (enemy.allyIndex % 2 === 0) ? -1 : 1;
    const yaw = travelHeading(enemy,p,dt);
    const row = Math.floor((enemy.allyIndex || 0)/2);
    const rightX = Math.cos(yaw), rightZ = Math.sin(yaw);
    const backX = -Math.sin(yaw) * (2.2+row*3), backZ = Math.cos(yaw) * (2.2+row*3);
    const tx = p.body.position.x + rightX * side * 3.4 + backX;
    const tz = p.body.position.z + rightZ * side * 3.4 + backZ;
    const dx = tx - enemy.body.position.x;
    const dz = tz - enemy.body.position.z;
    const d = Math.hypot(dx, dz);
    const different=Math.abs(p.body.footY-enemy.body.footY)>1;
    enemy._closingGap = different || d > (enemy._closingGap ? 1.35 : 2.25);
    if (enemy._closingGap) {
      const sp = (d > 12 ? 1.0 : 0.68) * (enemy.spec.speed || 4.8);
      world._aiMoveTo(enemy, different?p.body.position.x:tx, different?p.body.position.z:tz, sp, dt,p.body.footY);
    } else {
      enemy.body.velocity.x *= 0.82;
      enemy.body.velocity.z *= 0.82;
      // Keep the last facing inside the arrival radius.
    }
  },

  // ★ 队友生存判断：附近有能看见自己的敌人时，不主动脱离玩家去探索。
  _allyThreatNear(world, ally, radius = 36) {
    if (!ally || !ally.body) return false;
    for (const e of world.enemies) {
      if (!e || !e.alive || e.isAlly || !e.body) continue;
      if (e.status && e.status.isDowned()) continue;
      const d = Math.hypot(e.body.position.x - ally.body.position.x, e.body.position.z - ally.body.position.z);
      if (d > radius) continue;
      if (this._checkLOS(world, e, ally)) return true;
    }
    return false;
  },

  // 主动探索：没有敌人、没有共享标记时，队友不再原地转圈，
  // 而是去地图上尚未探索、且当前看得见的区域；到达后标记该格并换下一个点。
  _allyExplore(world, enemy, dt) {
    const p = world.player;
    if (!p || !p.body) return false;
    let ep = enemy._explorePoint;
    let needNew = !ep;
    if (ep) {
      const pd = Math.hypot(ep.x - p.body.position.x, ep.z - p.body.position.z);
      if (pd > 32 || world.time > (enemy._exploreUntil || 0) || (enemy._stuckT || 0) > 1.2) needNew = true;
    }
    if (needNew && ep) {
      world._markExplored(ep.x, ep.z, 1);
      ep = null;
      enemy._explorePoint = null;
      enemy._explorePauseUntil = world.time + 0.8;
    }
    if (!ep) {
      if (world.time < (enemy._explorePauseUntil || 0)) {
        // 到达一个探索点后原地观察/等待，不要立刻往玩家方向折返
        enemy.state = 'explore';
        enemy.body.velocity.x = 0;
        enemy.body.velocity.z = 0;
        return true;
      }
      ep = world._pickAllyExplorePoint(enemy);
      if (!ep) {
        // 附近没有可去的未探索点时别每帧重算 32 条射线
        enemy._explorePauseUntil = world.time + 2 + Math.random() * 2;
        return false;
      }
      enemy._explorePoint = ep;
      enemy._exploreUntil = world.time + 10;
      enemy.state = 'explore';
    }
    const dx = ep.x - enemy.body.position.x;
    const dz = ep.z - enemy.body.position.z;
    const d = Math.hypot(dx, dz);
    enemy.state = 'explore';
    if (d > 2.4) {
      const sp = (enemy.spec.speed || 4.8) * (d > 12 ? 0.8 : 0.55);
      world._aiMoveTo(enemy, ep.x, ep.z, sp, dt);
    } else {
      enemy.body.velocity.x = 0;
      enemy.body.velocity.z = 0;
      world._markExplored(ep.x, ep.z, 1);
      enemy._explorePoint = null;
      enemy._explorePauseUntil = world.time + 1.2 + Math.random() * 1.4;
    }
    return true;
  },

  /* ===================== AI 自我急救 ===================== */
  // 进入 selfaid：先判定有没有对症药品，再决定是否值得停步。
  // 敌我通用；是否安全由调用处（!canSee / 撤退距离）决定。
  _considerSelfAid(world, enemy) {
    if (!world || !enemy || !enemy.alive || !enemy.status) return false;
    if (['melee','nade'].includes(enemy.state) || this._grenadeThreat(world, enemy)) return false;
    if (enemy.state === 'selfaid') return true;
    if (!this._aiHasAid(enemy)) return false;
    if (enemy._selfAidCd && world.time < enemy._selfAidCd) return false;
    const st = enemy.status;
    if (st.isDowned() || st.isDead()) return false;
    const bleed = st.effectiveBleedLevel ? st.effectiveBleedLevel() : 0;
    // 轻伤不浪费药品；出血或健康度明显下降才停下来处理
    if (st.healthQuality >= 68 && bleed <= 0) return false;
    enemy.state = 'selfaid';
    enemy.stateT = 0;
    enemy._care = null;
    enemy._selfAidNeed = bleed > 0 ? 2.6 : (st.healthQuality < 45 ? 3.6 : 2.8);
    enemy._selfAidCd = world.time + 26;
    if (enemy.isAlly) world._squadSay(enemy.allyName, world._dlg('ally.selfaid'));
    return true;
  },

  _aidSelf(world, enemy, dt) {
    this._advanceCare(world,enemy,dt);
    if (enemy.stateT < (enemy._selfAidNeed || 2.8)) return;
    if (!world._aiHealByAI(enemy, enemy)) enemy._selfAidCd = world.time + 10;
    this._finishCare(enemy);
  },

  _throwEnemyGrenade(world, enemy, dt) {
    enemy.stateT += dt;
    enemy.isCrouching = false;
    enemy.body.height = 2.4; enemy.body.halfH = 1.2;
    enemy.body.velocity.x = 0;
    enemy.body.velocity.z = 0;
    // ★ 烟雾弹可以指定一个“战术落点”（假的 target），不必追着真实敌人扔。
    const target = enemy._nadeTargetOverride || enemy.targetEntity;
    if (!target || target.alive === false || !target.body || !enemy._nadeDefId) {
      enemy.state = 'combat';
      enemy.stateT = 0;
      enemy._nadeDefId = null;
      enemy._nadeTargetOverride = null;
      enemy._nadeWarned = false;
      return;
    }
    enemy.angle = Math.atan2(target.body.position.z - enemy.body.position.z,
      target.body.position.x - enemy.body.position.x);
    // 前摇中期拉环声：给玩家“听到—后撤”的窗口，而不是无声空袭
    if (!enemy._nadeWarned && enemy.stateT >= (enemy._nadeWindup || 0.9) * 0.45) {
      enemy._nadeWarned = true;
      world._playSFXAt('switch', enemy.body.position.x, enemy.body.position.z, { volume: 0.55, maxDist: 34 });
      // ★ 投掷前必须喊出来：玩家听到“手雷！”才有后撤窗口，而不是无声空袭。
      world._unitBark(enemy, 'grenade');
    }
    if (enemy.stateT >= (enemy._nadeWindup || 0.9)) {
      const ok = world._aiThrowGrenade(enemy, enemy._nadeDefId, target);
      if (ok) {
        enemy._nadeCd = world.time + 12 + Math.random() * 10;
        enemy.fireCd = Math.max(enemy.fireCd || 0, 0.55);
        enemy.awareness = Math.max(enemy.awareness || 0, 0.8);
        enemy._allyNadeSaid = false;
      }
      enemy.state = 'combat';
      enemy.stateT = 0;
      enemy._nadeDefId = null;
      enemy._nadeTargetOverride = null;
      enemy._nadeWarned = false;
    }
  },

  _flee(world, enemy, dt, target, ai){
    enemy.stateT += dt;
    enemy.isCrouching = false; enemy.body.height = 2.4; enemy.body.halfH = 1.2;
    // 因手雷逃跑：威胁消失后立即回到战斗，不必傻跑满 7 秒
    if (enemy._grenadeFleeUntil && world.time > enemy._grenadeFleeUntil) {
      const still = AISystem._grenadeThreat(world, enemy);
      if (!still) {
        enemy._grenadeFleeUntil = 0;
        enemy.state = 'combat';
        enemy.stateT = 0;
        if (!enemy.targetEntity && world.player && world.player.alive) enemy.targetEntity = world.player;
        return;
      }
      enemy._grenadeFleeUntil = world.time + 1.2;
      const dx = enemy.body.position.x - still.x;
      const dz = enemy.body.position.z - still.z;
      const len = Math.hypot(dx, dz) || 1;
      enemy.targetPos = { x: enemy.body.position.x + dx / len * 13, z: enemy.body.position.z + dz / len * 13 };
    }
    // 逃太久或伤势稳定后回到巡逻，避免被闪一次就永远逃跑
    if (enemy.stateT > 7 && (!target || !target.alive || enemy.status.healthQuality > 35)) {
      enemy.state = 'patrol';
      enemy.stateT = 0;
      enemy.awareness = 0;
      enemy.targetEntity = null;
      return;
    }

    let moveX = 0, moveZ = 0;
    if (enemy.targetPos) {
      const dx = enemy.targetPos.x - enemy.body.position.x;
      const dz = enemy.targetPos.z - enemy.body.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 1.5) {
        world._aiMoveTo(enemy, enemy.targetPos.x, enemy.targetPos.z, enemy.spec.speed, dt);
        moveX = enemy.body.velocity.x;
        moveZ = enemy.body.velocity.z;
      } else {
        enemy.isCrouching = true;
        enemy.body.height = 1.6; enemy.body.halfH = 0.8;
      }
    } else {
      if (!target || !target.body) {
        enemy.state = 'patrol';
        enemy.stateT = 0;
        enemy.targetEntity = null;
        return;
      }
      const dx = target.body.position.x - enemy.body.position.x;
      const dz = target.body.position.z - enemy.body.position.z;
      enemy.angle = Math.atan2(dz, dx) + Math.PI; 
      moveX = Math.cos(enemy.angle) * enemy.spec.speed;
      moveZ = Math.sin(enemy.angle) * enemy.spec.speed;
    }

    if (target && target.body && (ai.opportunism > 0.5 || ai.aggression > 0.6)) {
      const distToTarget = Math.hypot(target.body.position.x - enemy.body.position.x, target.body.position.z - enemy.body.position.z);
      if (distToTarget < 20 && enemy.weapon && enemy.weapon.def && !enemy.weapon.def.melee && enemy.weapon.loaded.qty > 0) {
        if (enemy.fireCd > 0) enemy.fireCd -= dt;
        if (enemy.fireCd <= 0) {
          const origAngle = enemy.angle;
          enemy.angle = Math.atan2(target.body.position.z - enemy.body.position.z, target.body.position.x - enemy.body.position.x);
          enemy._blindFire = true; 
          world.enemyFire(enemy, target);
          enemy._blindFire = false;
          enemy.angle = origAngle;
          enemy.fireCd = 0.3 + Math.random() * 0.4;
        }
      }
    }

    enemy.body.velocity.x = moveX;
    enemy.body.velocity.z = moveZ;
  },

  _checkLOS(world, a, b){
    const ax = a.body.position.x, ay = a.body.position.y, az = a.body.position.z;
    const bx = b.body.position.x, by = b.body.position.y, bz = b.body.position.z;
    const dx = bx - ax, dy = by - ay, dz = bz - az;
    const len = Math.hypot(dx, dy, dz) || 1;
    if (len < 0.1) return true;
    // ★ 烟幕遮挡 AI 视线（子弹仍然能穿过烟，只是看不见目标）。
    if (world._smokeBlocksLine && world._smokeBlocksLine(ax, ay, az, bx, by, bz)) return false;
    const hit = world.physics.raycast(
      ax, ay, az,
      dx, dy, dz,
      len,
      body => body.userData && body.userData.type === 'obstacle'
    );
    return !hit;
  },

  // 按弹道起点找“真正开枪的人”：友军被敌人打了，不能像旧版那样反过来把玩家当目标。
  _findEntityAt(world, enemy, x, z, maxDist = 2.8) {
    const candidates = [world.player, ...(world.enemies || [])];
    let best = null, bestD = maxDist;
    for (const c of candidates) {
      if (!c || c === enemy || !c.alive || !c.body) continue;
      const cf = c === world.player ? 'player' : (c.faction || (c.spec && c.spec.faction));
      if (!world.isHostile(enemy.spec.faction, cf)) continue;
      const d = Math.hypot(c.body.position.x - x, c.body.position.z - z);
      if (d < bestD) { bestD = d; best = c; }
    }
    return best;
  },

  onHit(world, enemy, hitPart, srcX, srcZ, attacker = null) {
    if (!enemy.alive) return;
    const ai = enemy.spec.ai || { aggression: 0.5, composure: 0.5, opportunism: 0.5 };
    
    enemy.awareness = 1.0; 
    const dx = srcX - enemy.body.position.x;
    const dz = srcZ - enemy.body.position.z;
    const hitDist = Math.hypot(dx, dz);
    const attackAngle = Math.atan2(dz, dx);
    // 受击方向必须可靠：先面向攻击来源，再按镇定程度给很小的角度误差。
    // 旧版低镇定单位会随机转半圈，看起来像“左右迷茫”。
    const err = (1 - (ai.composure || 0.5)) * 0.35;
    enemy.angle = attackAngle + (Math.random() - 0.5) * err;
    enemy._lastKnownTarget = { x: srcX, z: srcZ, t: world.time };
    const srcEntity = (attacker && attacker.alive) ? attacker
      : AISystem._findEntityAt(world, enemy, srcX, srcZ);
    const srcFaction = srcEntity
      ? (srcEntity === world.player ? 'player' : (srcEntity.faction || (srcEntity.spec && srcEntity.spec.faction)))
      : null;
    if (srcEntity && srcFaction && world.isHostile(enemy.spec.faction, srcFaction)) {
      enemy.targetEntity = srcEntity;
      enemy.targetPos = { x: srcX, z: srcZ };
      AISystem._alertSquad(world, enemy, srcEntity, hitDist);
    } else if (!enemy.isAlly && world.player && world.player.alive) {
      // 来源完全不明时，敌方默认仍会往玩家方向警戒；友方 AI 绝不把玩家当敌人。
      enemy.targetEntity = world.player;
      enemy.targetPos = { x: srcX, z: srcZ };
      AISystem._alertSquad(world, enemy, world.player, hitDist);
    }

    const isLegBroken = enemy.status.parts.legs.fracture > 0;
    const isHeavyHurt = enemy.status.healthQuality < 30;
    // 被贴脸打中时，确认来源几乎不需要时间；远距离中弹才保留完整反应延迟。
    const hitReact = hitDist <= 8 ? 0.08 : 0.25;

    if (isLegBroken && ai.opportunism > 0.4) {
      enemy.state = 'combat';
      enemy.isCrouching = true;
      enemy.body.height = 1.6; enemy.body.halfH = 0.8;
      enemy.targetPos = null;
      enemy.reactionTimer = Math.min(hitReact + 0.04, 0.3);
    } else if (isHeavyHurt && ai.aggression < 0.7) {
      enemy.state = 'flee';
      enemy.targetPos = AISystem._findCover(world, enemy, world.player);
      enemy.reactionTimer = hitReact + 0.1;
    } else {
      enemy.state = 'combat';
      enemy.stateT = 0;
      enemy.reactionTimer = Math.min(enemy.reactionTimer || hitReact, hitReact);
      if (ai.aggression > 0.8) {
        enemy.body.velocity.x = Math.cos(attackAngle) * enemy.spec.speed * 0.45;
        enemy.body.velocity.z = Math.sin(attackAngle) * enemy.spec.speed * 0.45;
      }
    }
  }
};



/* ============================================================
   merged patch section (AI 仲裁 / 反光 / 枪线 / 姿态)
   ============================================================ */
/* ============================================================
   LaiAsaka · AI 仲裁补丁
   ------------------------------------------------------------
   原 AI 状态机在上方，本段只对“互相打架”
   的几条支线做仲裁与节流：

     1. 镜片反光：旧版在 update 最前面直接 return，2~3 秒内完全
        接管移动/瞄准/开火，所有单位周期性一起蹲/侧闪，看起来像
        “抽搐逃跑”。现在改成战斗内 0.9~1.3 秒的低优先级侧闪，
        有 9~13 秒冷却，只影响移动/散布，不再吞掉整帧状态机。
     2. 姿态：反光侧闪不再直接写 isCrouching，而是走 _setCrouch，
        碰撞体高度与视觉同步；蹲/站切换有最小驻留时间。
     3. 面对面僵持：交火超过 2.8 秒没开火时，先检查友军枪线；
        被挡就提交一个 2 秒的侧翼点，没被挡就强制一个点射。
        不再“双方站着等对方先眨眼”。
     4. 交火名额：_overwatch 有超时，超出 10 秒重新轮换。
     5. 队友让枪线：只在“没有可见敌人”时横移，且提交 1 秒的
        固定让位点；不会因为玩家一直开镜就整场不打。
     6. 战斗中不再停下来自救；自救只在脱离交火后发生。
   ============================================================ */



const nowMs = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());

/* ---------------- 1. 反光：低优先级反应，不再抢占整帧 ---------------- */

AISystem._glintMove = function (world, enemy, dt) {
  if (!enemy || !enemy.body) return;
  const src = (enemy._glintSource && enemy._glintSource.alive !== false) ? enemy._glintSource : enemy.targetEntity;
  const ex = enemy.body.position.x, ez = enemy.body.position.z;
  if (src && src.body) {
    enemy.angle = Math.atan2(src.body.position.z - ez, src.body.position.x - ex);
  }
  if (!enemy._glintPoint || world.time > (enemy._glintPointUntil || 0)) {
    let point = null;
    if (src && src.body && this._findCover) {
      const cover = this._findCover(world, enemy, src);
      if (cover && Math.hypot(cover.x - ex, cover.z - ez) > 1.2) point = cover;
    }
    if (!point) {
      const side = enemy._glintSide || (Math.random() < 0.5 ? 1 : -1);
      enemy._glintSide = -side;
      const dx = src && src.body ? src.body.position.x - ex : Math.cos(enemy.angle || 0);
      const dz = src && src.body ? src.body.position.z - ez : Math.sin(enemy.angle || 0);
      const d = Math.hypot(dx, dz) || 1;
      point = { x: ex - (dz / d) * side * 4.4, z: ez + (dx / d) * side * 4.4 };
    }
    enemy._glintPoint = point;
    enemy._glintPointUntil = world.time + 1.2;
  }
  const p = enemy._glintPoint;
  const d = Math.hypot(p.x - ex, p.z - ez);
  if (d > 1.15) {
    this._setCrouch(enemy, false);
    world._aiMoveTo(enemy, p.x, p.z, (enemy.spec.speed || 4.8) * 1.15, dt);
  } else {
    enemy.body.velocity.x *= 0.72;
    enemy.body.velocity.z *= 0.72;
    this._setCrouch(enemy, true);
  }
  // 侧闪期间枪口还在抖：只加一点散布，不禁止还击。
  enemy._burstSpread = Math.max(enemy._burstSpread || 1, 1.35);
};

/* ---------------- 2. 状态更新：节流 / 冷却 / 清理 ---------------- */

const _origUpdate = AISystem.update;
AISystem.update = function (world, enemy, dt) {
  if (!enemy || !enemy.alive) return;
  if (!enemy.trainingDummy) {
    // game.js 的镜片反光仍写 _glintDodgeUntil；这里把它降级成
    // _glintReactUntil（只给 _combatMove 用），并限时/限频。
    if (enemy._glintDodgeUntil) {
      let skip = false;
      const src = enemy._glintSource;
      if (src && src.body && enemy.body) {
        const d = Math.hypot(src.body.position.x - enemy.body.position.x,
          src.body.position.z - enemy.body.position.z);
        // 70m 外的反光只当情报，不再让整队停火侧闪。
        if (d > 70) skip = true;
      }
      const tgt = enemy.targetEntity;
      if (!skip && tgt && tgt.body && enemy.body) {
        const d = Math.hypot(tgt.body.position.x - enemy.body.position.x,
          tgt.body.position.z - enemy.body.position.z);
        // 贴脸交火时先打，不为一个远处的反光蹲下。
        if (d < 10) skip = true;
      }
      if (skip || world.time < (enemy._glintReactCd || 0)) {
        enemy._glintDodgeUntil = 0;
      } else {
        enemy._glintReactCd = world.time + 9 + Math.random() * 4;
        const until = Math.min(enemy._glintDodgeUntil, world.time + 0.9 + Math.random() * 0.4);
        enemy._glintDodgeUntil = 0;
        enemy._glintReactUntil = until;
        enemy._glintPoint = null;
      }
    }
    if (enemy._glintReactUntil && world.time >= enemy._glintReactUntil) {
      enemy._glintReactUntil = 0;
      enemy._glintPoint = null;
    }
  }
  const r = _origUpdate.call(this, world, enemy, dt);
  if (enemy.state === 'combat' && enemy.reactionTimer > 0.65) enemy.reactionTimer = 0.65;
  return r;
};

/* ---------------- 3. 移动：反光侧闪 / 已提交的侧翼点 ---------------- */

const _origCombatMove = AISystem._combatMove;
AISystem._combatMove = function (world, enemy, dt, dist, ai, rule, target) {
  // 交给本补丁的 2.8 秒侧翼逻辑统一处理“被友军挡枪线”；
  // 旧版 _combat 里的 1.2 秒单帧侧移会和寻路每帧互抢，看起来就是原地抽搐。
  enemy._lineBlockedT = 0;
  if (enemy._glintReactUntil && world.time < enemy._glintReactUntil) {
    this._glintMove(world, enemy, dt);
    return;
  }
  if (enemy._lineFlank && world.time < enemy._lineFlank.until) {
    const p = enemy._lineFlank;
    const ex = enemy.body.position.x, ez = enemy.body.position.z;
    const d = Math.hypot(p.x - ex, p.z - ez);
    if (target && target.body) {
      enemy.angle = Math.atan2(target.body.position.z - ez, target.body.position.x - ex);
    }
    if (d > 1.0) {
      this._setCrouch(enemy, false);
      world._aiMoveTo(enemy, p.x, p.z, (enemy.spec.speed || 4.8) * 1.1, dt);
    } else {
      enemy.body.velocity.x *= 0.7;
      enemy.body.velocity.z *= 0.7;
      this._setCrouch(enemy, true);
    }
    return;
  }
  if (enemy._lineFlank) enemy._lineFlank = null;
  return _origCombatMove.apply(this, arguments);
};

/* ---------------- 4. 交火：2.8 秒不开火就打破僵局 ---------------- */

const _origCombat = AISystem._combat;
AISystem._combat = function (world, enemy, dt, dist, canSee, ai) {
  const r = _origCombat.apply(this, arguments);
  if (!canSee || enemy.state !== 'combat' || enemy.isBoss) return r;
  const target = enemy.targetEntity;
  if (!target || !target.alive || !target.body) return r;
  const w = enemy.weapon;
  const loaded = !!(w && w.loaded && w.loaded.qty > 0 && !w.disabled && !(w.item && w.item.damaged));
  if (!loaded || enemy._isReloading) return r;
  if (enemy.stunnedUntil && world.time < enemy.stunnedUntil) return r;
  const idle = world.time - (enemy._lastFireAt || 0);
  if (idle <= 2.8 || dist > (w.def?.range || 0)) return r;
  const blocked = world._hasFriendlyInLine ? world._hasFriendlyInLine(enemy, target) : false;
  if (blocked) {
    if (world.time > (enemy._lineFlankAt || 0)) {
      const dx = target.body.position.x - enemy.body.position.x;
      const dz = target.body.position.z - enemy.body.position.z;
      const d = Math.hypot(dx, dz) || 1;
      const side = enemy._lineSide || (Math.random() < 0.5 ? 1 : -1);
      enemy._lineSide = -side;
      enemy._lineFlankAt = world.time + 2.4;
      enemy._lineFlank = {
        x: enemy.body.position.x - (dz / d) * 5.0 * side,
        z: enemy.body.position.z + (dx / d) * 5.0 * side,
        until: world.time + 2.0,
      };
    }
    return r;
  }
  // The recovery path must respect the same locks as the main combat state.
  if (enemy.reactionTimer > 0 || enemy.fireCd > 0 || enemy.burstCooldown > 0 ||
      enemy.isMoment || w.def?.melee || this._weaponClass(w.def) === 'sniper') return r;
  world.enemyFire(enemy, target);
  enemy._lastFireAt = world.time;
  enemy.fireCd = Math.max(enemy.fireCd || 0, 0.35 + Math.random() * 0.35);
  return r;
};

/* ---------------- 5. 交火名额超时 ---------------- */

/* ---------------- 7. 队友让枪线：只让不打断交火 ---------------- */

AISystem._allyAvoidPlayerLine = function (world, ally, dt) {
  const p = world.player;
  if (!p || !p.body || !ally || !ally.body) return false;
  if (!(p.ads || p.holdingBreath)) {
    ally._avoidLinePoint = null;
    return false;
  }
  // 队友自己有可见的敌人时，战斗优先；不再为了玩家开镜整场横移。
  const t = ally.targetEntity;
  if (t && t.alive && t.body) {
    try {
      if (this._checkLOS && this._checkLOS(world, ally, t)) return false;
    } catch (_) {}
  }
  const dx = ally.body.position.x - p.body.position.x;
  const dz = ally.body.position.z - p.body.position.z;
  const d = Math.hypot(dx, dz);
  if (d < 1.2 || d > 14) return false;
  const yaw = p.angle || 0;
  const fx = Math.cos(yaw), fz = Math.sin(yaw);
  const along = dx * fx + dz * fz;
  if (along < 1.0) return false;
  const lateral = dx * (-fz) + dz * fx;
  if (Math.abs(lateral) > 1.8) return false;

  // 提交一个固定让位点，持续约 1 秒；之后冷却 3.2 秒再来。
  if (!ally._avoidLinePoint || world.time > (ally._avoidLineUntil || 0)) {
    if (world.time < (ally._avoidLineCd || 0)) return false;
    const side = lateral > 0 ? -1 : 1;
    ally._avoidLinePoint = {
      x: p.body.position.x + (-fz) * 3.6 * side,
      z: p.body.position.z + fx * 3.6 * side,
    };
    ally._avoidLineUntil = world.time + 1.0;
    ally._avoidLineCd = world.time + 4.2;
    ally._avoidLineAt = nowMs();
  }
  if (world.time < ally._avoidLineUntil) {
    world._aiMoveTo(ally, ally._avoidLinePoint.x, ally._avoidLinePoint.z,
      (ally.spec.speed || 4.8) * 1.12, dt || 0.016);
    return true;
  }
  return false;
};

/* ---------------- 8. 姿态切换最小驻留（防每帧蹲/站抖动） ---------------- */

const _origSetCrouch = AISystem._setCrouch;
AISystem._setCrouch = function (enemy, on, force) {
  if (!enemy || !enemy.body) return;
  on = !!on;
  if (!force && !!enemy.isCrouching !== on && enemy._stanceAt && (nowMs() - enemy._stanceAt) < 420) return;
  const before = !!enemy.isCrouching;
  _origSetCrouch.call(this, enemy, on);
  if (before !== !!enemy.isCrouching) enemy._stanceAt = nowMs();
};
