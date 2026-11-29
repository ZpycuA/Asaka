/* ============================================================
   LaiAsaka Engine · Game Layer
   v3.3.0 · © 2026 ZpycuA · 游戏代码 Apache-2.0 · 游戏资产 CC BY-NC 4.0
   ------------------------------------------------------------
   更新日志：暂无
   ============================================================ */

import * as THREE from 'three';
import { Body } from './engine.js';
import { CombatLog, showCombatReport, hideCombatReport } from './combatlog.js';
import { Inventory, GridContainer } from './inventory.js';
import { BagUI } from './bagUI.js';
import { TitleScreen } from './title.js';
import { StoryPlayer } from './story.js';
import { MissionSystem } from './missions.js';
import { HomeScreen } from './home.js';
import { AsakaSave } from './asakaSave.js';
import { ModeSettings } from './settings.js';
import { getPlanNode } from './story/asaka-plan.js';
import { getStoryChapter } from './story/asaka.prologue.js';
import { FieldSystem, getFieldLayout, isFieldMap, CITY_ROOMS } from './asaka/field.js';
import { ASAKA_SITES } from './asaka/sites.js';
import { COMBAT, NEGATIVE_EFFECT_IDS, FIST_DEF, PART_MAX_HP, WOUND_ENERGY_THRESHOLD, MAX_WOUNDS_PER_PART, MAX_WOUND_LEVEL, MAX_BURN_LEVEL } from './combat-constants.js';
import { HUDSystem } from './hud.js';
import { ActionProcess } from './action.js';
import { TaskSystem } from './tasks.js';
import { AISystem } from './ai.js';

/* ============================================================
   [0.5] 动作映射表 · 单一真相源
   ------------------------------------------------------------
   · keys   → PC 键位注册（engine.input.registerAction）
   · mouse  → 鼠标键位注册
   · mobile → 移动端按钮配置（null 表示无移动按钮）
   · actionId → 按钮实际触发的 action（默认等于自身 key，用于 fire_left 复用 fire）
   ============================================================ */
// ★ 游戏性设置键：新档开始时锁定，之后在主模式大厅/战局内都不能改。
//   体验性设置（灵敏度/开镜方式等）不在此表，始终可调。
const GAMEPLAY_SETTING_KEYS = [
  'hud.hpBar', 'hud.cpBar', 'hud.ammoCounter', 'hud.taskList', 'hud.statusIcons',
  'hud.warnings', 'hud.warnNade', 'hud.soundRadar',
  'visual.damageNumbers', 'visual.hitMarkers', 'visual.minimap', 'visual.enemyOutline',
  'visual.extractGuide', 'visual.bossMarkers',
  'audio.pspaceVoice', 'audio.enemyVoice',
  'skills.enabled', 'skills.cooldownReduction',
  'world.squadProtect', 'world.asceDebug', 'world.devMode',
  'combat.limbDamage', 'combat.armorLayerBreak', 'combat.bulletDrop',
  'combat.headshotInstantKill', 'combat.realisticRecoil', 'combat.realisticReload',
  'combat.friendlyFire',
];

// 游戏性设置里“缺省为开/数值”的键：快照必须按真实默认值记，不能用 false 兜底，
// 否则锁定会把“默认开启”的提示项误锁成关闭。
const GAMEPLAY_SETTING_DEFAULTS = {
  'hud.statusIcons': true, 'hud.warnings': true, 'hud.warnNade': true, 'hud.soundRadar': true,
  'audio.pspaceVoice': true, 'audio.enemyVoice': true,
  'hud.taskList': true,
  'skills.cooldownReduction': 1.0,
};

const ACTION_MAP = {
  fire: {
    keys: [],
    mouse: 'left',
    label: '攻击',
    // ★ 右开火键上移，给武器框里的弹药与屏息/侧瞄按钮留出空间。
    mobile: { right: '18px', bottom: '118px', size: 78, color: 'rgba(255,80,80,.4)', border: 'rgba(255,100,100,.8)', mode: 'hold', rotate: true },
  },
  reload: {
    keys: ['r'],
    label: '换弹',
    mobile: { right: '102px', bottom: '112px', size: 58, color: 'rgba(200,200,200,.3)', border: 'rgba(255,255,255,.6)', mode: 'hold' },
  },
  fireMode: {
    keys: ['v'],
    label: '模式',
    // 开火方式按钮在弹药数字下面（DOM），不再额外生成移动端圆钮。
  },
  holdBreath: {
    keys: ['h'],
    label: '屏息',
    // 点一下切换屏息开关；PC 的 H 仍可按住屏息。
    mobile: { left: '128px', bottom: '246px', size: 45, color: 'rgba(120,200,255,.3)', border: 'rgba(150,220,255,.65)', mode: 'click' },
  },
  throw: {
    keys: ['g'],
    label: '投掷',
    // ★ 不再常驻独立投掷键：先选投掷物（轮盘/背包），攻击键自动变为投掷
  },
  armThrow: {
    keys: ['j'],
    label: '解除保险',
  },
  throwWheel: {
    keys: ['t'],
    label: '投掷轮盘',
    mobile: { left: '20px', bottom: '290px', size: 45, color: 'rgba(255,170,60,.3)', border: 'rgba(255,200,90,.65)', mode: 'click' },
  },
  medWheel: {
    keys: ['n'],
    label: '医疗轮盘',
    mobile: { left: '72px', bottom: '290px', size: 45, color: 'rgba(90,220,160,.3)', border: 'rgba(120,255,190,.65)', mode: 'click' },
  },
  squadAdvance: { keys: ['p'], label: '建议前进' },
  squadRetreat: { keys: ['o'], label: '建议撤退' },
  allyCare: {
    keys: ['u'],
    label: '救治',
    mobile: { right: '196px', bottom: '160px', size: 54, color: 'rgba(80,220,160,.32)', border: 'rgba(120,255,190,.75)', mode: 'click' },
  },
  droneControl: {
    keys: ['y'],
    label: '无人机操控',
    mobile: { left: '124px', bottom: '348px', size: 48, color: 'rgba(80,200,255,.3)', border: 'rgba(120,220,255,.7)', mode: 'click' },
  },
  jump: {
    keys: [' '],
    label: '跳跃',
    mobile: { right: '196px', bottom: '38px', size: 60, color: 'rgba(80,255,150,.4)', border: 'rgba(100,255,150,.8)', mode: 'hold' },
  },
    switchWeapon: {
  keys: ['f'],
  label: '切枪',
  mobile: { right: '20px', bottom: '268px', size: 55, color: 'rgba(160,120,255,.35)', border: 'rgba(180,140,255,.7)', mode: 'click' },
},
  bag: {
    keys: ['b'],
    label: '背包',
    mobile: { right: '82px', bottom: '268px', size: 55, color: 'rgba(80,140,255,.35)', border: 'rgba(120,180,255,.7)', mode: 'click' },
  },
  // ★ PC 交互：Tab 打开最近容器/尸体/地面物品。旧版只能按 Alt 释放鼠标再点左上列表。
  interact: {
    keys: ['tab'],
    label: '交互',
    mobile: { right: '82px', bottom: '160px', size: 52, color: 'rgba(120,220,255,.3)', border: 'rgba(150,235,255,.75)', mode: 'click' },
  },
  protectL1:    { keys: ['['], label: '防护 L1' },
protectL2:    { keys: [']'], label: '防护 L2' },
protectL3:    { keys: ['\\'], label: '防护 L3' },
hazardAction:{ keys: ['k'], label: '拔除/灭火' },
  tailStrike: {
    keys: ['m'],
    label: '尾击',
    mobile: { right: '196px', bottom: '100px', size: 54, color: 'rgba(255,190,80,.32)', border: 'rgba(255,210,120,.75)', mode: 'click' },
  },
  // ★ 快速近战：靠近敌人时自动出现提示/按钮。优先用随身刀，没刀则拳击。
  quickMelee: {
    keys: ['f2'],
    mouse: 'middle',
    label: '快速近战',
    mobile: { right: '130px', bottom: '100px', size: 54, color: 'rgba(255,200,90,.34)', border: 'rgba(255,220,130,.8)', mode: 'click' },
  },
  // ★ 侧瞄切换：装了 sideSight 才有意义；开镜时枪身侧倾 45°，不提供倍率。
  sideSight: {
    keys: ['f4'],
    label: '侧瞄',
  },
  exoVisor: {
    keys: ['l'],
    label: '外骨骼目镜',
    mobile: { right: '196px', bottom: '218px', size: 54, color: 'rgba(80,220,255,.32)', border: 'rgba(120,240,255,.8)', mode: 'click' },
  },
  exoAuto: {
    // 与 I 检视冲突：拆分到 Insert，避免外骨骼头显在线时按 I 同时触发两件事
    keys: ['insert'],
    label: '外骨骼自动火力',
    mobile: { right: '138px', bottom: '218px', size: 54, color: 'rgba(255,150,80,.32)', border: 'rgba(255,190,110,.8)', mode: 'click' },
  },
  inspectWeapon: {
    keys: ['i'],
    label: '检视武器',
    mobile: { right: '16px', bottom: '492px', size: 44, color: 'rgba(180,200,220,.28)', border: 'rgba(210,225,240,.7)', mode: 'click' },
  },
  exoBoost: {
    // ★ PC 与移动端同权：外骨骼加速在 PC 上跟随疾跑键（头显在线时才生效）
    keys: ['shift'],
    label: '外骨骼加速',
    mobile: { right: '130px', bottom: '340px', size: 52, color: 'rgba(80,220,255,.3)', border: 'rgba(120,240,255,.75)', mode: 'hold' },
  },
  exoJet: {
    // ★ PC：Ctrl 喷气；移动端保留独立按钮。空中双击空格仍然可用。
    keys: ['control'],
    label: '喷气背包',
    mobile: { right: '188px', bottom: '340px', size: 52, color: 'rgba(150,120,255,.3)', border: 'rgba(190,160,255,.75)', mode: 'click' },
  },
  laserToggle: {
    keys: ['home'],
    label: '激光指示器',
    mobile: { left: '20px', bottom: '348px', size: 44, color: 'rgba(255,80,80,.3)', border: 'rgba(255,130,130,.75)', mode: 'click' },
  },
  lightToggle: {
    keys: ['end'],
    label: '战术灯',
    mobile: { left: '74px', bottom: '348px', size: 44, color: 'rgba(255,230,140,.3)', border: 'rgba(255,245,180,.8)', mode: 'click' },
  },
   weaponSlot1: { keys: ['1'], label: '武器一' },
weaponSlot2: { keys: ['2'], label: '武器二' },
weaponSlot3: { keys: ['3'], label: '副武器' },
weaponSlot0: { keys: ['0'], label: '空手' },
  // ★ 外骨骼头显在线时，4~9 直接切换 6 个挂载硬点（不占玩家主/副手）
  exoMount1: { keys: ['4'], label: '外骨骼挂载 1' },
  exoMount2: { keys: ['5'], label: '外骨骼挂载 2' },
  exoMount3: { keys: ['6'], label: '外骨骼挂载 3' },
  exoMount4: { keys: ['7'], label: '外骨骼挂载 4' },
  exoMount5: { keys: ['8'], label: '外骨骼挂载 5' },
  exoMount6: { keys: ['9'], label: '外骨骼挂载 6' },
  sprint:       { keys: ['shift'], label: '疾跑' },
  fire_left: {
    keys: [],
    label: '开火',
    actionId: 'fire',
    mobile: { left: '30px', bottom: '150px', size: 70, color: 'rgba(255,80,80,.3)', border: 'rgba(255,100,100,.6)', mode: 'hold', rotate: true },
  },
      crouch: {
  keys: ['c'],
  label: '蹲',
  mobile: { right: '112px', bottom: '38px', size: 55, color: 'rgba(150,150,150,.3)', border: 'rgba(255,255,255,.5)', mode: 'hold', rotate: true },
},
  prone: {
    keys: ['`'],
    label: '趴下',
    mobile: { right: '16px', bottom: '576px', size: 44, color: 'rgba(140,140,150,.28)', border: 'rgba(220,220,230,.55)', mode: 'click' },
  },
ads: {
  mouse: 'right',
  label: '开镜',
  mobile: { right: '20px', bottom: '206px', size: 55, color: 'rgba(50,150,255,.3)', border: 'rgba(100,180,255,.6)', mode: 'hold', rotate: true },
},
lean_left: {
  keys: ['z'],
  label: '左',
  mobile: { left: '20px', bottom: '238px', size: 45, color: 'rgba(100,100,100,.3)', border: 'rgba(200,200,200,.5)', mode: 'hold', rotate: true },
},
lean_right: {
  keys: ['x'],
  label: '右',
  mobile: { left: '72px', bottom: '238px', size: 45, color: 'rgba(100,100,100,.3)', border: 'rgba(200,200,200,.5)', mode: 'hold', rotate: true },
},
skill1: {
  keys: ['q'],
  label: '',
  mobile: { right: '16px', bottom: '340px', size: 45, color: 'rgba(160,120,255,.3)', border: 'rgba(180,140,255,.6)', mode: 'click' },
},
skill2: {
  keys: ['e'],
  label: '',
  mobile: { right: '72px', bottom: '340px', size: 45, color: 'rgba(160,120,255,.3)', border: 'rgba(180,140,255,.6)', mode: 'click' },
},
};

/* ============================================================
   [1] 战斗系统 · 纯函数
   ============================================================ */
const CombatSystem = {
  kinetic(massG, v0){
    const m = massG / 1000;
    return 0.5 * m * v0 * v0;
  },

  energyAtRange(baseEnergy, traveled, range, decayK){
  if (!range || range <= 0) return baseEnergy;
  const k = decayK !== undefined ? decayK : COMBAT.RANGE_DECAY;
  const t = Math.min(traveled / range, 5.0);
  return baseEnergy * Math.exp(-k * t);
},

  applyArmor(armorItem, energy, pen, applyBruise){
  if (!armorItem || armorItem.dur <= 0 || !armorItem.lv) {
    return { absorbed: 0, remaining: energy, wear: 0, pierced: pen >= 3 };
  }

  // 防护系数以 content.js 的 armor 表为单一真相源；没有 red 时才回退旧等级表。
  // 旧表与 content 不一致（例如 lv2 0.25 vs 0.38），会凭空改变真实防护。
  const baseSpec = { 1: 0.22, 2: 0.38, 3: 0.52, 4: 0.64, 5: 0.74, 6: 0.95, 7: 0.99 };
  const lv = armorItem.lv;
  const baseRed = (typeof armorItem.red === 'number') ? armorItem.red : (baseSpec[lv] || 0.99);

  const diff = pen - lv;
  let redMul = 1.0;
  if (diff >= 4) redMul = 0.05;
  else if (diff === 3) redMul = 0.2;
  else if (diff === 2) redMul = 0.4;
  else if (diff === 1) redMul = 0.7;
  else if (diff === 0) redMul = 1.0;
  else if (diff === -1) redMul = 1.15;
  else if (diff <= -2) redMul = 1.3;

  const durRatio = Math.max(0, Math.min(1, armorItem.dur / armorItem.max));
  const wearPenalty = 0.2 + 0.8 * durRatio;

  let effRed = Math.min(0.99, baseRed * redMul * wearPenalty);
  const pierced = diff >= 1;

  const absorbed = energy * effRed;
  const afterArmor = energy - absorbed;

  // 钝击传导由 _applyArmorLayers 按层处理；这里只返回穿透护具后的能量，
  // 避免再出现一个隐藏的 ×0.25 双重语义。
  const finalDamage = afterArmor;

  const wear = Math.min(armorItem.dur, absorbed / COMBAT.ARMOR_J_PER_DUR);
  armorItem.dur = Math.max(0, armorItem.dur - wear);

  return { absorbed, remaining: finalDamage, wear, pierced };
},

  applyCoupling(player, energy, type){
    if (!player.charSpec.prazer) return { absorbed: 0, remaining: energy, cost: 0 };
    if (!player.protectionHold || !player.protection || player.coupling <= 0) {
      return { absorbed: 0, remaining: energy, cost: 0 };
    }
    let mult = 0;
    if (type === 'melee') mult = COMBAT.PROTECT_ABSORB.L1_MELEE;
    else if (type === 'ballistic') {
      if (player.protection === 'L2') mult = COMBAT.PROTECT_ABSORB.L2_BALLISTIC;
      else if (player.protection === 'L3') mult = COMBAT.PROTECT_ABSORB.L3_BALLISTIC;
    } else if (type === 'explosion') {
      // 破片同样属于可被耦合场偏转的动能；L2/L3 提供较低比例的防护
      if (player.protection === 'L2') mult = 0.42;
      else if (player.protection === 'L3') mult = 0.58;
    } else if (type === 'blast') {
      // 超压不能被完全挡下，但耦合场可以削掉一部分峰值
      if (player.protection === 'L2') mult = 0.22;
      else if (player.protection === 'L3') mult = 0.32;
    }
    if (mult <= 0) return { absorbed: 0, remaining: energy, cost: 0 };
    const absorbed = energy * mult;
    const remaining = energy - absorbed;
    const cost = COMBAT.PSI * absorbed * COMBAT.T_EFF;
    return { absorbed, remaining, cost };
  },

  energyToHP(energy, isPrazer){
    const coeff = isPrazer ? COMBAT.BODY_COEFF_PRAZER : COMBAT.BODY_COEFF_HUMAN;
    return energy / coeff;
  },
};


/* ============================================================
   [1.5] 实体健康与状态系统 (EntityStatus) - 仿真核心
   ============================================================ */
class EntityStatus {
  constructor(entity, isPrazer) {
    this.entity = entity;
    this.isPrazer = isPrazer;
    // ★ Boss 的 spec.hp 不能只做展示：按 250 HP ≈ 1 倍部位耐久放大，
    //   否则 1400 HP 的 Boss 和 100 HP 小兵用同一套 800J 胸腔。
    //   Boss 也可以直接写 bossPartScale（content.js）覆盖，避免公式绑死。
    this._partScale = entity && entity.partScale
      ? Math.max(1, Math.min(24, entity.partScale))
      : (entity && entity.boss
        ? Math.max(1, Math.min(8, entity.bossPartScale || (entity.hp || 100) / 250)) : 1);
    this.maxBlood = (isPrazer ? 6000 : 5000) * this._partScale; // 血量单位：毫升(ml)
    this.blood = this.maxBlood;
    
    this.parts = {};
    // Boss 头部额外耐打：避免“随便一发步枪弹就爆头”，头部倍率同样来自数据。
    const headMul = (entity && entity.boss && entity.headHpMul) ? entity.headHpMul : 1;
    for (const p in PART_MAX_HP) {
      // ★ 覆耳羽/兽尾只属于 Prazer；人类没有这两个部位，不能凭数据表凭空多出来。
      if ((p === 'ear' || p === 'tail') && !isPrazer) continue;
      const maxHp = PART_MAX_HP[p] * this._partScale * (p === 'head' ? headMul : 1);
      this.parts[p] = { hp: maxHp, maxHp, wounds: [], fracture: 0 };
    }
    
    this.effects = new Map();
    // ★ 燃烧按部位记录：只有接触火/被点燃的部位先着火，之后才可能扩散
    this.burningParts = {};
    // ★ 状态新增/升级时的通知回调；状态栏本身只做持续显示，不兼任通知栏。
    this.onEffect = null;
    this._burnSpreadT = 0;
    // ★ 包扎/手术封堵的流血等级：伤口本身不会消失，但外部出血被压住。
    //   新伤口会让总等级上升，封堵量不变，于是又会重新流血。
    this.bleedSeal = 0;
    // ★ 近期止痛药服用时间戳：用于判断重复用药/过量（只在运行时存在）
    this.painkillerDoses = [];
    this.healthQuality = 100;
    // ★ 外骨骼全身密封：免疫着火；Boss 另有燃烧/伤害抗性
    this.immuneBurn = false;
    this.burnResist = 0;
    this.damageResist = 1;
    this.godMode = false;
  }

  addEffect(id, duration, strength, awareness = 0) {
    if (this.godMode && NEGATIVE_EFFECT_IDS.has(id)) return;
    // ★ Prazing「空间呼吸」等提供的是“概率抵抗负面状态”，不是免疫。
    if (NEGATIVE_EFFECT_IDS.has(id) && this.entity && (this.entity.statusResist || 0) > 0) {
      if (Math.random() < this.entity.statusResist) return;
    }
    const existing = this.effects.get(id);
    const isNew = !existing;
    let gained = false;
    if (existing) {
      // 刷新型效果（技能每帧续 0.25s）保留最初的总时长，用于 UI 透明度；
      // 持续效果标记 persistent，避免被误判为“快结束”。
      if (duration > existing.duration) existing.duration = duration;
      const oldStrength = existing.strength;
      existing.strength = Math.max(existing.strength, strength);
      gained = existing.strength > oldStrength + 0.5;
      if (duration <= 0.6 && existing.maxDuration >= 2) existing.persistent = true;
      existing.maxDuration = Math.max(existing.maxDuration || duration, duration);
    } else {
      this.effects.set(id, {
        id, duration, strength, awareness,
        maxDuration: Math.max(duration, 0.01),
        persistent: false,
        bornAt: this._now || 0,
      });
      gained = true;
    }
    if (gained && this.onEffect) {
      try { this.onEffect(id, strength, duration, isNew); } catch (_) {}
    }
  }

  removeEffect(id) {
    if (id === 'burning') this.burningParts = {};
    this.effects.delete(id);
  }
  hasEffect(id) { return this.effects.has(id); }

  // ★ 部位伤口对象：数量有限制、等级有限制。
  //   treated=false 表示仍在活动性出血/疼痛；包扎/手术后转为 treated=true，
  //   只留下部位耐久损耗，不再作为“未处理伤口”显示。
  addWound(part, level) {
    const p = this.parts[part];
    if (!p) return;
    level = Math.max(1, Math.min(MAX_WOUND_LEVEL, level | 0));
    if (!p.wounds) p.wounds = [];
    if (p.wounds.length < MAX_WOUNDS_PER_PART) {
      p.wounds.push({ level, treated: false });
    } else {
      // 伤口位满：优先替换已处理的旧伤口，其次提升最低的未处理伤口。
      let idx = -1;
      for (let i = 0; i < p.wounds.length; i++) {
        if (p.wounds[i].treated === true) { idx = i; break; }
      }
      if (idx < 0) {
        idx = 0;
        for (let i = 1; i < p.wounds.length; i++) {
          if (p.wounds[i].level < p.wounds[idx].level) idx = i;
        }
      }
      const old = p.wounds[idx];
      p.wounds[idx] = { level: old.treated === true ? level : Math.max(level, old.level || 0), treated: false };
    }
    this._recomputePartWound(p);
  }

  _recomputePartWound(p) {
    let max = 0;
    for (const w of (p.wounds || [])) {
      if (w.treated === true) continue;
      max = Math.max(max, w.level || 0);
    }
    p.wound = max;
  }

  // 全身未处理伤口总等级（用于流血/疼痛）：已包扎/手术的伤口不再计入。
  totalWoundLevel() {
    let s = 0;
    for (const k in this.parts) {
      const p = this.parts[k];
      if (p.wounds && p.wounds.length) {
        for (const w of p.wounds) {
          if (w.treated === true) continue;
          s += w.level;
        }
      } else {
        s += (p.wound || 0);
      }
    }
    return s;
  }

  // 真正参与出血计算的等级。已处理伤口直接从 totalWoundLevel 里消失，
  // 不再用全局 bleedSeal 做第二套扣减，避免“治好了还在扣血”。
  effectiveBleedLevel() {
    return this.totalWoundLevel();
  }

  // 包扎/手术：把未处理伤口转为已处理，返回实际消耗的封堵预算。
  // 一次处理会完整封闭一处伤口，不会留下“处理过还显示 Lv1”的半截状态。
  sealBleeding(levels) {
    let budget = Math.max(0, levels || 0);
    const open = [];
    for (const k in this.parts) {
      const p = this.parts[k];
      for (const w of (p.wounds || [])) {
        if (w.treated !== true && w.level > 0) open.push({ part: p, w });
      }
    }
    open.sort((a, b) => b.w.level - a.w.level);
    for (const { part, w } of open) {
      if (budget <= 0) break;
      // 一次包扎会完整封闭一处伤口；等级高于材料上限时按上限消耗预算，
      // 但不会留下“处理过还显示 Lv1 伤口”的半截状态。
      budget -= Math.min(w.level, budget);
      w.treated = true;
      this._recomputePartWound(part);
    }
    this.bleedSeal = 0; // 旧字段只做兼容，不再参与实际出血
    return Math.max(0, (levels || 0) - budget);
  }

  // 手术/夹板清除骨折：limbsOnly 时只处理四肢（夹板），否则处理全身（手术）。
  treatFractures(maxSeverity = 2, limbsOnly = false) {
    let fixed = 0;
    for (const k in this.parts) {
      if (limbsOnly && k !== 'larm' && k !== 'legs') continue;
      const p = this.parts[k];
      if (p.fracture > 0 && p.fracture <= maxSeverity) {
        p.fracture = 0;
        fixed++;
      }
    }
    let still = false;
    for (const k in this.parts) if (this.parts[k].fracture > 0) { still = true; break; }
    if (!still) this.removeEffect('fracture');
    return fixed;
  }

  // 治疗带来的有限组织恢复：只恢复耐久，不抹掉“曾经受过伤”的事实。
  restorePartHp(partOrAll, ratio) {
    const amount = Math.max(0, ratio || 0);
    if (amount <= 0) return 0;
    let healed = 0;
    const apply = (p) => {
      if (!p || p.hp >= p.maxHp) return;
      const before = p.hp;
      p.hp = Math.min(p.maxHp, p.hp + p.maxHp * amount);
      healed += p.hp - before;
    };
    if (typeof partOrAll === 'string') apply(this.parts[partOrAll]);
    else for (const k in this.parts) apply(this.parts[k]);
    if (healed > 0) this.updateOverallHealth();
    return healed;
  }

  // 止痛：疼痛相关惩罚是否被压制
  painSuppressed() {
    return this.effects.has('painkiller');
  }

  // ★ 点燃：只有接触火焰的部位先着火；等级越高，后续扩散越快
  ignite(part, strength) {
    if (this.immuneBurn || this.godMode) return;
    if (!this.parts[part]) part = 'legs';
    const lv = Math.max(1, Math.min(MAX_BURN_LEVEL, strength | 0));
    this.burningParts[part] = Math.max(this.burningParts[part] || 0, lv);
    this.addEffect('burning', 12, lv);
    const total = Object.values(this.burningParts).reduce((a, b) => a + b, 0);
    const eff = this.effects.get('burning');
    if (eff) eff.strength = Math.max(1, total);
  }

  takeDamage(part, energy, pen) {
    if (this.godMode) return;
    if (!this.parts[part]) part = 'thorax';
    if (part === 'rarm') part = 'larm'; 
    if (part === 'lleg' || part === 'rleg') part = 'legs';

    const p = this.parts[part];
    if (!p) return;

    // ★ 核心仿真：直接用动能扣除部位血量
    p.hp = Math.max(-p.maxHp * 2, p.hp - energy);

    // 伤口等级判定 → 作为部位伤口对象附加
    let newWound = 0;
    for (let i = 1; i < WOUND_ENERGY_THRESHOLD.length; i++) {
      if (energy >= WOUND_ENERGY_THRESHOLD[i]) newWound = i;
    }

    // 瞬时空腔/血管破裂造成的即时失血：
    // 与动能、伤口等级、部位血管密度相关。旧版 0.08 系数下，5.56 胸部只掉约 4% 血，
    // 玩家几乎看不到“中枪瞬间大量失血”，这里提高即时失血并保留部位差异。
    const vascularity = { head: 1.4, thorax: 1.2, abdomen: 1.15, larm: 0.55, legs: 0.6, ear: 0.95, tail: 0.5 }[part] || 0.7;
    const instantBleed = energy * 0.18 * vascularity + newWound * 35;
    this.blood = Math.max(0, this.blood - instantBleed);

    // ★ Prazer 特有器官的局部反应：
    //   覆耳羽被命中会强烈耳鸣/剧痛，打烂后听力骤降并因剧痛与失血危及生命；
    //   兽尾被命中会剧痛并影响平衡/移动。它们不属于头盔/护甲覆盖范围。
    if (part === 'ear') {
      this.addEffect('tinnitus', 14, 2);
      this.addEffect('pain', 24, 3);
      if (p.hp <= 0) {
        this.addEffect('deafened', 35, 1);
        this.blood = Math.max(0, this.blood - this.maxBlood * 0.06);
      }
    } else if (part === 'tail') {
      this.addEffect('pain', 24, 3);
    }

    if (newWound > 0) {
      this.addWound(part, newWound);
      // 持续流血：按全身伤口总等级，更致命
      this.addEffect('bleeding', 999, this.totalWoundLevel());
      // 疼痛由 tick 按“伤口是否还在”持续刷新；这里先给一个短时触发，让受击瞬间立刻生效
      this.addEffect('pain', 20, 1);
    }
    
    // 骨折判定（部位被彻底摧毁）
    if (p.hp <= 0 && p.fracture === 0) {
      p.fracture = 1; // 骨折
      this.addEffect('fracture', 999999, 1);
    } else if (p.hp <= -p.maxHp && p.fracture === 1) {
      p.fracture = 2; // 粉碎性骨折
      this.addEffect('fracture', 999999, 2);
    }

    this.updateOverallHealth();
    return { hp: p.hp, wound: p.wound, fracture: p.fracture };
  }

  tick(dt) {
    if (this.isDead()) { this.blood = 0; this.updateOverallHealth(); return; }
    // 1. 伤口持续流血（按“未封堵”的伤口总等级驱动；包扎只能压住，不能凭空愈合）
    const totalWound = this.totalWoundLevel();
    const bleedLevel = this.effectiveBleedLevel();
    if (bleedLevel > 0) this.addEffect('bleeding', 999, bleedLevel);
    else this.removeEffect('bleeding');
    let bleedRate = bleedLevel * 40; // 每秒每级伤口流 40ml；高等级伤口会明显快速失血

    // 玻纤滞留：急性（剧痛+大出血）/ 慢性（永久轻度）
    // ★ 玻纤的出血应明显快于旧版 26ml/s，但低于大块肌肉创伤的 160ml/s；
    //   5.56 GF 为急性 2 级、手枪 GF 为 1 级，所以按强度拉开差距。
    if (this.hasEffect('fiber_acute')) {
      const fa = this.effects.get('fiber_acute');
      const sev = Math.max(1, Math.min(3, (fa && fa.strength) || 1));
      bleedRate += 50 + (sev - 1) * 14; // 50 / 64 / 78 ml/s
    } else if (this.hasEffect('fiber_chronic')) {
      bleedRate += 10;
    }
    // 队长被动「直觉与回忆」的闪回：失血速度小幅增加
    if (this.hasEffect('flashback')) bleedRate *= 1.18;
    // 「Hate」反噬：不直接改 bleed，而是让伤口更痛、更难止血（这里表现为出血增加）
    if (this.hasEffect('hate_backlash')) bleedRate *= 1.12;

    // 2. 燃烧：只烧“真正着火的部位”，等级越高的部位越疼；4 秒后才向相邻部位扩散。
    //    旧版每帧随机挑一个部位，可能两秒内连续烧到头，造成不合理的瞬间骨折/死亡。
    const burn = this.effects.get('burning');
    if (burn) {
      const burnMul = Math.max(0, 1 - (this.burnResist || 0));
      let totalLv = 0;
      for (const [pt, lv] of Object.entries(this.burningParts)) {
        const pp = this.parts[pt];
        if (!pp) continue;
        totalLv += lv;
        // 局部灼烧：约 22J/s/级。2 级火在 10 秒左右就能烧穿肌肉/皮肤，
        // 持续灼烧会继续破坏到骨骼，但不再像旧版几秒内直接烧死。
        const dmg = lv * 22 * dt * burnMul;
        pp.hp = Math.max(-pp.maxHp * 2, pp.hp - dmg);
        this.blood = Math.max(0, this.blood - lv * 4 * dt * burnMul);
        this.addEffect('pain', 4, Math.min(3, lv));
        if (pp.hp <= 0 && pp.fracture === 0) {
          pp.fracture = 1;
          this.addEffect('fracture', 999999, 1);
        }
        // 持续灼烧到组织完全炭化：从闭合性骨折升级为粉碎性/骨结构破坏
        if (pp.hp <= -pp.maxHp && pp.fracture < 2) {
          pp.fracture = 2;
          this.addEffect('fracture', 999999, 2);
        }
      }
      if (totalLv <= 0) {
        this.burningParts = {};
        this.effects.delete('burning');
        this.removeEffect('burnShock');
      } else {
        burn.strength = Math.max(1, totalLv);
        // 火势随燃烧时间升级：衣物/脂肪开始持续燃烧，约每 4 秒升一级（上限 3）
        this._burnRampT = (this._burnRampT || 0) + dt;
        if (this._burnRampT >= 4 && totalLv < 6) {
          this._burnRampT = 0;
          let maxPt = null, maxLv = 0;
          for (const [pt, lv] of Object.entries(this.burningParts)) {
            if (lv > maxLv) { maxLv = lv; maxPt = pt; }
          }
          if (maxPt && maxLv < 3) this.burningParts[maxPt] = maxLv + 1;
        }
        this._burnSpreadT = (this._burnSpreadT || 0) + dt;
        if (this._burnSpreadT >= 4.5) {
          this._burnSpreadT = 0;
          // 火势从高等级部位向相邻部位缓慢扩散，每次只降一级
          const adjacent = {
            legs: ['abdomen'], abdomen: ['thorax', 'legs'],
            thorax: ['abdomen', 'head'], head: [], larm: ['thorax'],
          };
          for (const [pt, lv] of Object.entries(this.burningParts)) {
            if (lv < 2) continue;
            for (const to of (adjacent[pt] || [])) {
              if (this.burningParts[to]) continue;
              this.burningParts[to] = Math.max(1, lv - 1);
              burn.strength = Object.values(this.burningParts).reduce((a, b) => a + b, 0);
              break;
            }
          }
        }
        // 大面积烧伤 → 烧伤休克：持续失血/循环崩溃，约 30~60 秒可致死
        if (totalLv >= 3) {
          this.addEffect('burnShock', 60, Math.min(5, totalLv));
        }
      }
      const shock = this.effects.get('burnShock');
      if (shock) {
        const sev = Math.max(1, Math.min(5, shock.strength || 1));
        this.blood = Math.max(0, this.blood - this.maxBlood * 0.008 * sev * dt);
        this.addEffect('pain', 6, 2);
      }
    } else if (Object.keys(this.burningParts).length) {
      // ★ 火灭了不代表休克立刻结束：burnShock 保留到自己的计时结束
      this.burningParts = {};
    }

    // ★ 疼痛持续化：伤口还在、玻纤还在、火还在烧，就一直疼。
    //   旧版每次受击只给 10 秒，时间一到再重的伤也“无痛”；这里改为每帧按伤势刷新。
    //   止痛药只压制疼痛惩罚（painSuppressed），不会删除疼痛本身。
    // 疼痛分级：1 轻 / 2 中 / 3 重 / 4 剧痛（玻纤急性、重度烧伤）
    let painLv = 0;
    if (totalWound > 0) painLv = Math.min(4, 1 + Math.floor(totalWound / 3));
    if (this.hasEffect('fiber_acute')) painLv = Math.max(painLv, 4);
    else if (this.hasEffect('fiber_chronic')) painLv = Math.max(painLv, 1);
    const burningLv = Object.values(this.burningParts).reduce((a, b) => a + b, 0);
    if (burningLv > 0) painLv = Math.max(painLv, Math.min(4, 1 + Math.floor(burningLv / 2)));
    if (painLv > 0) this.addEffect('pain', 20, painLv);

    // 3. 其余效果倒计时（bleeding 由伤口驱动，不在这里扣减）
    const expiredStim = [];
    for (const [id, eff] of this.effects) {
      if (id === 'bleeding') continue;
      eff.duration -= dt;
      if (eff.duration <= 0) {
        if (id === 'burning') this.burningParts = {};
        if (id === 'stimulant') expiredStim.push(eff);
        this.effects.delete(id);
      }
    }
    // ★ 兴奋剂药效结束后的反噬：desc 里写了“药效过后会明显疲惫”，这里真正落地。
    //   不在循环内 add，避免新效果被同一轮 for...of 再扣一次时间。
    for (const eff of expiredStim) {
      // 用独立 id：weakness 由技能系统按 _weaknessUntil 每帧 clear，不能共用。
      this.addEffect('stim_crash', 18 + 4 * Math.max(1, Math.min(3, eff.strength || 1)), 1);
    }

    this.blood = Math.max(0, this.blood - bleedRate * dt);
    
    // 失血量超过约 35%（约 1750ml）进入有临床意义的低血容量状态；
    // 旧版用 50%，已经接近失血性休克晚期，触发太晚。
    if (this.blood < this.maxBlood * 0.35 && this.blood > 0) {
      this.addEffect('hypovolemia', 999, 1);
    } else {
      this.removeEffect('hypovolemia');
    }

    this.updateOverallHealth();
  }

  updateOverallHealth() {
    // 所有与生命直接相关的部位都计入：头、胸、腹、双臂、双腿，
    // 以及 Prazer 的覆耳羽/兽尾。四肢权重较低，但不再是“断了也不影响状态条”。
    const partWeights = { head: 0.28, thorax: 0.3, abdomen: 0.16, larm: 0.06, legs: 0.2, ear: 0.02, tail: 0.03 };
    // ★ 只对“这个实体实际存在的部位”归一化：人类没有覆耳羽/兽尾，
    //   否则满血人类的健康度会被算成 95%，永远回不到 100%。
    let weightSum = 0;
    for (const k in partWeights) if (this.parts[k]) weightSum += partWeights[k];
    let tissueQuality = 0;
    for (const k in partWeights) {
      const p = this.parts[k];
      if (!p) continue;
      const ratio = Math.max(0, Math.min(1, p.hp / p.maxHp));
      tissueQuality += ratio * partWeights[k] / (weightSum || 1);
    }
    const bloodRatio = this.maxBlood > 0 ? Math.max(0, Math.min(1, this.blood / this.maxBlood)) : 0;
    // 失血本身也会降低“健康度”：不能出现组织完好但已经失血 40% 还显示健康。
    // 取“组织/血容量”的较小值，保证任何一项见底都会让状态条同步见底。
    let q = Math.min(1, tissueQuality, bloodRatio) * 100;
    if (this.blood <= 0 || this.parts.head.hp <= 0) q = 0;
    this.healthQuality = Math.max(0, Math.min(100, q));
  }

  getHealthText() {
    if (this.isDead()) return '死亡';
    if (this.isDowned()) return '濒死击倒';
    if (this.healthQuality > 85) return '健康';
    if (this.healthQuality > 60) return '轻伤';
    if (this.healthQuality > 35) return '重伤';
    if (this.healthQuality > 15) return '濒死';
    return '危殆';
  }

  getMoveSpeedMul() {
    let mul = 1;
    if (this.effects.has('hypovolemia')) mul *= 0.75;
    if (this.parts.legs.fracture > 0) mul *= 0.5;
    if (this.effects.has('pain') && !this.painSuppressed()) {
      const lv = Math.max(1, Math.min(4, (this.effects.get('pain') || {}).strength || 1));
      mul *= 0.95 - 0.04 * (lv - 1);
    }
    if (this.effects.has('burnShock')) mul *= 0.6;
    if (this.effects.has('stimulant')) mul *= 1.12;
    if (this.effects.has('moving_speed_up')) mul *= 1.2;
    if (this.effects.has('fiber_acute')) mul *= 0.85;
    else if (this.effects.has('fiber_chronic')) mul *= 0.95;
    if (this.effects.has('blind')) mul *= 0.9;
    if (this.effects.has('dazzle')) mul *= 0.94;
    if (this.effects.has('stun')) mul *= 0.65;
    if (this.effects.has('emp_disrupted')) mul *= 0.92;
    // ★ 药物副作用：恶心/镇静/过量/药效后疲惫
    if (this.effects.has('nausea')) mul *= 0.95;
    // ★ P空间波动祝福：身体被耦合能推着走，但恶心会同时拉低操控
    if (this.effects.has('pspace_echo')) mul *= 1.10;
    if (this.effects.has('sedation')) mul *= 0.76;
    if (this.effects.has('overdose')) mul *= 0.55;
    if (this.effects.has('weakness')) mul *= 0.9;
    if (this.effects.has('stim_crash')) mul *= 0.88;
    return mul;
  }

  getHandlingMul() {
    let mul = 1;
    if (this.effects.has('hypovolemia')) mul *= 0.8;
    if (this.effects.has('pain') && !this.painSuppressed()) {
      const lv = Math.max(1, Math.min(4, (this.effects.get('pain') || {}).strength || 1));
      mul *= 0.9 - 0.04 * (lv - 1);
    }
    if (this.effects.has('fiber_acute')) mul *= 0.85;
    if (this.effects.has('blind')) mul *= 0.8;
    if (this.effects.has('dazzle')) mul *= 0.86;
    if (this.effects.has('stun')) mul *= 0.6;
    if (this.effects.has('emp_disrupted')) mul *= 0.82;
    if (this.effects.has('nausea')) mul *= 0.9;
    if (this.effects.has('pspace_echo')) mul *= 1.12;
    if (this.effects.has('sedation')) mul *= 0.74;
    if (this.effects.has('overdose')) mul *= 0.6;
    if (this.effects.has('stim_crash')) mul *= 0.93;
    // 尾部/覆耳羽被打烂：平衡与本体感觉受损
    if (this.parts.tail && this.parts.tail.hp <= 0) mul *= 0.88;
    if (this.parts.ear && this.parts.ear.hp <= 0) mul *= 0.94;
    return mul;
  }

  // 听力：耳鸣/震撼期间外界声音被明显削弱；覆耳羽被打烂后听力永久受损
  getHearingMul() {
    let mul = 1;
    if (this.effects.has('tinnitus')) mul *= 0.42;
    if (this.effects.has('deafened')) mul *= 0.2;
    if (this.effects.has('stun')) mul *= 0.7;
    if (this.parts.ear && this.parts.ear.hp <= 0) mul *= 0.55;
    return Math.max(0.1, mul);
  }

  // 视野惩罚：失明/强光/失血/闪回会收窄或压暗画面
  getVisionPenalty() {
    let p = 0;
    if (this.effects.has('blind')) p = Math.max(p, 0.95);
    if (this.effects.has('dazzle')) p = Math.max(p, 0.6);
    if (this.effects.has('hypovolemia')) p = Math.max(p, 0.35);
    if (this.effects.has('flashback')) p = Math.max(p, 0.3);
    if (this.effects.has('weakness')) p = Math.max(p, 0.32);
    if (this.effects.has('hate_backlash')) p = Math.max(p, 0.3);
    if (this.effects.has('pain') && !this.painSuppressed()) {
      const lv = Math.max(1, Math.min(4, (this.effects.get('pain') || {}).strength || 1));
      // 1 轻 / 2 中 / 3 重 / 4 剧痛（玻纤急性）：剧痛视野惩罚明显更重
      p = Math.max(p, 0.10 + 0.09 * lv);
    }
    if (this.effects.has('nausea')) p = Math.max(p, 0.18);
    if (this.effects.has('sedation')) p = Math.max(p, 0.35);
    if (this.effects.has('overdose')) p = Math.max(p, 0.55);
    if (this.effects.has('stim_crash')) p = Math.max(p, 0.2);
    return Math.min(1, p);
  }

  isDead() {
    if (this.blood <= 0) return true;
    if (this.parts.head.hp <= 0) return true; // 头部承伤 60J 即死
    return false;
  }

  isDowned() {
    if (this.isDead()) return false;
    // 胸部被打穿，或失血极低，进入倒地等死状态
    return this.parts.thorax.hp <= 0 || this.blood < this.maxBlood * 0.2;
  }
}


function migratePlateToFiber(inv) {
  if (!inv) return;
  const legacyUid = inv.equipped.vestPlate;
  const fiberUid = inv.equipped.vestFiber;
  if (!legacyUid) return;
  const plate = inv.items.get(legacyUid);
  if (!plate) { inv.equipped.vestPlate = null; return; }
  // 旧存档里可能只有 vestPlate 槽、没有穿纤维：插板不能单独穿戴，退回背包/仓库
  if (!fiberUid) {
    inv.equipped.vestPlate = null;
    if (!inv.addToContainer('bag', legacyUid).ok
        && !inv.addToContainer('chest', legacyUid).ok
        && !inv.addToContainer('safe', legacyUid).ok) {
      inv.addToContainer('stash', legacyUid);
    }
    return;
  }
  const fiber = inv.items.get(fiberUid);
  if (!fiber) { inv.equipped.vestPlate = null; return; }
  const fiberDef = inv.content.get('vestFiber', fiber.defId);
  if (fiberDef && fiberDef.exoskeleton) {
    // 外骨骼没有插板槽：旧独立插板退回背包，绝不写进 subSlots
    inv.equipped.vestPlate = null;
    if (!inv.addToContainer('bag', legacyUid).ok
        && !inv.addToContainer('chest', legacyUid).ok
        && !inv.addToContainer('safe', legacyUid).ok) {
      inv.addToContainer('stash', legacyUid);
    }
    return;
  }
  if (!fiber.subSlots) fiber.subSlots = { plate: null };
  if (!fiber.subSlots.plate) {
    fiber.subSlots.plate = legacyUid;
    inv.parentOf.set(legacyUid, fiberUid);
    inv.equipped.vestPlate = null;
  } else {
    // 纤维里已经有插板：旧槽里的插板不能继续挂在隐藏槽位上，退回背包
    inv.equipped.vestPlate = null;
    if (!inv.addToContainer('bag', legacyUid).ok
        && !inv.addToContainer('chest', legacyUid).ok
        && !inv.addToContainer('safe', legacyUid).ok) {
      inv.addToContainer('stash', legacyUid);
    }
  }
}

/* ============================================================
   [5] GameWorld · 3D 世界与战局运行时
   ============================================================ */
class GameWorld {
  constructor(engine, config){
this.engine = engine;
this.config = config;

this.mapId   = config.mapId;
this.charId  = config.charId;
this.diffId  = config.diffId;
this.modeId  = config.modeId;
this.kind    = config.kind;
// ★ peaceful：可行走的现场（街区/住所/土地管理部/神庙）。这种局不刷敌人、
//   不生成撤离点与容器，世界照常跑物理和交互，只是“不打”。
this.peaceful = !!config.peaceful;
this.field = null;
this.layout  = config.layout || null;
// ★ 主模式剧情触发点：来自地图 JSON 的 storyTriggers，剧情本身仍由 story.js 播放。
this.storyTriggers = (this.layout && Array.isArray(this.layout.storyTriggers))
  ? this.layout.storyTriggers.slice()
  : [];
// ★ 区域控制：地图 JSON 或 sites.js 注入的控制区/敌对领区。
//   safe 区里敌方 AI 不会跨进来追；hostile 区才是容器/Assee 的生成范围。
this.regions = (this.layout && Array.isArray(this.layout.regions)) ? this.layout.regions.slice() : [];
this._storyTriggered = new Set();
this._storyPlaying = false;
const _asakaData = engine.app && engine.app.asakaSave ? engine.app.asakaSave.data : null;
this.asakaFlags = _asakaData ? Object.assign({}, _asakaData.flags) : {};
// ★ 训练场独立配置：不依赖地图选择，也不写入正式玩法
this.training = config.kind === 'training' ? {
  showDamage: true,
  showAttackPanel: true,
  infiniteAmmo: true,
  infiniteNades: true,
  skills: true,
  noCd: true,
  // 人偶移动：still 静止 / patrol 左右巡逻 / random 随机游走
  dummyMoveMode: 'patrol',
  dummyMove: true,
  dummyHp: 100,
  // 四个护具槽分别引用 content 表里的任意一件防具；null = 空槽
  dummyGear: { shell: null, visor: null, fiber: null, plate: null },
  creative: true,
  godMode: false,
} : null;
this.trainingStats = config.kind === 'training' ? {
  shots: 0, hits: 0, damage: 0, lastDamage: 0,
  fightStart: 0, lastTtk: null, kills: 0,
} : null;

this.mapSpec  = config.mapSpec || engine.content.get('maps', this.mapId);
this.charSpec = engine.content.get('characters', this.charId);
this.modeConfig = engine.modeRegistry.get(this.modeId);

this._playerSpawnPos = null;
this._enemySpawnPositions = null;
// ★ 匹配友方 AI 小队：训练场不刷，避免把人偶逻辑和队友混在一起
this.matchAllies = !!config.matchAllies && config.kind !== 'training';
this.allies = [];
this._squadChat = [];
this._squadOrder = null;
// ★ 队友自己的战术计划：search / fight / extract；与玩家 P/O 建议分开
this._squadPlan = null;
this._squadPlanT = 0;
this._squadExtract = null;
// ★ 背叛判定：玩家连续/重度误伤队友后，友方 AI 会立刻敌对并脱离枪线
this._betrayedByPlayer = false;
this._betrayalAt = 0;
this._ffLog = [];
// ★ 友方 AI 探索记忆：所有队友与玩家走过的格子记为“已探索”，
//   队友空闲时会优先去地图上还没去过的区域，而不是原地打转。
this._exploredCells = new Set();
this._exploreTick = 0;
// ★ AI 导航网格：2m 一格，首次需要寻路时构建；只服务 CPU AI，不参与渲染/存档
this._navGrid = null;

  if (!this.mapSpec)   throw new Error('[World] 地图不存在: ' + this.mapId);
  if (!this.charSpec)  throw new Error('[World] 角色不存在: ' + this.charId);
  if (!this.modeConfig) throw new Error('[World] 模式不存在: ' + this.modeId);

  this.physics    = engine.physicsFactory();
  this.player     = null;
  this.allies     = [];
  this.enemies    = [];
  this.extracts   = [];
  this.containers = [];
  this.groundLoots = [];
  this.asce = null;
  this._asceSpawnAt = null;
  // ★ 只认当前设置，且必须同时处于开发模式；不再读 localStorage 里的旧调试痕迹。
  //   旧版测试期勾过一次“必出容器”会永久留在这个键里，导致正式局也每把都出 Assee。
  let _urlDev = false;
  try { _urlDev = new URLSearchParams(location.search).has('dev'); } catch (_) {}
  const _devOn = _urlDev || !!(engine.profile && engine.profile.get && engine.profile.get('world.devMode', false));
  this._asceForce = _devOn && !!(engine.profile && engine.profile.get && engine.profile.get('world.asceDebug', false));
  try { localStorage.removeItem('LaiAsaka_AsceDebug'); } catch (_) {}
  this._momentAggro = false;
  this._momentWarned = false;
  // ★ Moments 降级计时：收枪/拉开距离后不再永久仇恨。
  this._momentStowSince = 0;
  this._momentFarSince = 0;
  this._momentRadioAt = 0;
  this._momentLastAggroAt = 0;
  // ★ P空间波及/撕裂的表现层：扩张环、裂缝、HUD、语音字幕都在本世界内创建与销毁
  this._pspaceWaves = [];
  this._asceHudEl = null;
  this._asceHudT = 0;
  this._asceVoiceEl = null;
  this._asceVoiceTimer = 0;
  // ★ Moments 的 Cat Cat Catch 猎杀状态 / P空间补给口 / 敌方侦查无人机
  this._momentHunt = false;
  this._momentHuntAt = 0;
  this._momentHuntReason = '';
  this.enemyDrones = [];
  this._momentPortals = [];
  this.obstacles  = [];
  this.tracers    = [];
  this.projectiles = [];
  this.fireFields = [];
  this.thermoFields = [];
  // ★ 烟雾场：烟幕遮挡 AI 视线，但不阻挡弹道。
  this.smokeFields = [];
  // ★ 狙击镜反光：短暂的高光点，提示玩家“有人在瞄准你”。
  this._scopeGlints = [];
  this.pois       = [];
  this._hazardVfx = new Map();

  this.time       = 0;
  this.running    = false;
  this.paused     = false;
  this.extractTimer = 0;
  this.activeExtract = null;
  this.timeLimit  = config.timeLimit || 0;

  this.stats = { shots: 0, hits: 0, headshots: 0, kills: 0 };

  this.onEnd = null;
  this._searchTarget = null;
  this._searchTimer = 0;
  this._searching = false;
  this._lastProtectionUse = 0;
  this._protectionStartTime = 0;

    this.tasks = new TaskSystem(this);
  this.missions = new MissionSystem(this.engine.app, this);
  this.hud = new HUDSystem(this);
  this.combatLog = new CombatLog();
  this.actionProcess = new ActionProcess(this);
  this._actionPrev = {};
  this._edge = {};
  this.lastHitDir = 0;
  this.lastHitTime = -10;
  this.soundEvents = []; 
  this._alerts = []; // 屏幕中上警觉提示（位置暴露等）
  // ★ 死亡回放：整场最近约 14 秒的实体快照（10Hz）
  this._replayBuf = [];
  this._replayShots = [];
  this._replayFps = 10;
  // ★ 死亡回放：与快照同时间轴的表现事件（爆炸/闪光/屏幕闪白等）。
  //   状态类效果（致盲/震撼/燃烧…）直接读实体快照里的 effects，
  //   以后新增持续效果只要写入 status.effects 就会自动出现在回放里。
  this._replayFx = [];
  this._replayFxMuted = false;
  this._replayBadges = new Map();
  this._replayBadgeTextures = new Map();
  this._nadeWheelOpen = false;
}

  start(){
    this._setupScene();
    // ★ 出战规划板的插入点必须在 _setupScene 之后覆盖（地图 JSON 会写默认出生点）。
    const _plan = this.engine.app && this.engine.app._deploymentPlan;
    if (_plan && _plan.spawn && Number.isFinite(Number(_plan.spawn.x)) && Number.isFinite(Number(_plan.spawn.z))) {
      this._playerSpawnPos = { x: Number(_plan.spawn.x), z: Number(_plan.spawn.z), angle: Number(_plan.spawn.angle) || 0 };
    }
    this._spawnPlayer();
    this._spawnEnemies();
    if (this.matchAllies) {
      try { this._spawnAllies(); }
      catch (e) { console.warn('[World] 友方 AI 生成失败（不影响本局）:', e); }
    }
    if (!this.peaceful) {
      this._spawnExtracts();
      this._spawnContainers();
    }
    if (this.training) this._spawnTrainingRack();
    this._registerInputActions();
    this.tasks.initFromRegistry();
    // 主模式空图/可行走现场不挂 Straight 的击杀/搜刮任务；主线只走 MissionSystem。
    if ((this.mapSpec.storyOnly || this.peaceful) && this.tasks) {
      this.tasks.active.clear();
      this.tasks.render();
    }
    this._lastEffectsSet = new Set();

    if (this.modeConfig.setup) {
      try { this.modeConfig.setup(this); }
      catch (e) { console.error('[Mode] setup err:', e); }
    }

    const footY = this.player.body.position.y - this.player.body.halfH;
this.engine.cameraCtl.follow(
  this.player.body.position.x,
  footY + 1.55,
  this.player.body.position.z
);
this.engine.cameraCtl.camera.position.x = this.player.body.position.x;
this.engine.cameraCtl.camera.position.z = this.player.body.position.z;
if (this._playerSpawnPos && typeof this._playerSpawnPos.angle === 'number') {
  this.engine.cameraCtl.yaw = this._playerSpawnPos.angle;
  this.player.angle = this._playerSpawnPos.angle;
}

    this.hud.update();
    this.running = true;
    this._processModeHook('onMatchStart');
    this._processModeHook('onPlayerSpawn', this.player);

    this._log(
      this.engine.i18n.t('log.match_start', {
        map: this.engine.i18n.t(this.mapSpec.name),
        char: this.engine.i18n.t(this.charSpec.name),
      }), 'p'
    );
    // ★ 预设只影响 HUD/提示等游戏性设置，不参与敌人血量/伤害；这里不再打印“难度”。
    const prof = this.engine.profile.profiles.get(this.engine.profile.currentProfileId);
    this._log('玩法预设：' + (prof ? this.engine.i18n.t(prof.name) : '自定义'), 'y');
    if (this.kind === 'training') {
      this._log(this.engine.i18n.t('log.training_mode'), 'y');
      this._log('训练场不配发装备：用武器架或创造模式自选；中途退出不会结算战利品。', 'y');
    }
  }

  // ===================== 主模式角色持续状态 =====================
  // 主模式的队伍是持续存档：部位耐久、伤口、失血、状态效果都要跨战局保留。
  // Straight 是单局模式，不调用这两个入口。
  _serializeCharacterState(e) {
    if (!e || !e.alive || !e.status) return null;
    const st = e.status;
    const parts = {};
    for (const k in st.parts) {
      const p = st.parts[k];
      parts[k] = {
        hp: p.hp,
        wounds: (p.wounds || []).map(w => ({ level: w.level, treated: !!w.treated })),
        fracture: p.fracture || 0,
      };
    }
    const effects = [];
    for (const [id, ef] of st.effects.entries()) {
      if (!ef) continue;
      effects.push({ id, duration: ef.duration, strength: ef.strength, awareness: ef.awareness || 0 });
    }
    return { blood: st.blood, bleedSeal: st.bleedSeal || 0, parts, effects };
  }

  _applyCharacterState(e, snap) {
    if (!e || !e.alive || !e.status || !snap) return;
    const st = e.status;
    for (const k in (snap.parts || {})) {
      const p = st.parts[k], s = snap.parts[k];
      if (!p || !s) continue;
      p.hp = Math.max(0, Math.min(p.maxHp, Number(s.hp) || 0));
      p.wounds = Array.isArray(s.wounds) ? s.wounds.map(w => ({ level: w.level, treated: !!w.treated })) : [];
      p.fracture = Number(s.fracture) || 0;
    }
    if (snap.blood !== undefined) st.blood = Math.max(0, Math.min(st.maxBlood, Number(snap.blood) || 0));
    st.bleedSeal = Math.max(0, Number(snap.bleedSeal) || 0);
    st.effects.clear();
    for (const ef of (snap.effects || [])) {
      const dur = Number(ef && ef.duration);
      if (!ef || !ef.id || !(dur > 0) || !isFinite(dur)) continue;
      st.addEffect(ef.id, dur, Number(ef.strength) || 1, Number(ef.awareness) || 0);
    }
    st.updateOverallHealth();
  }

  serializeParty() {
    const out = {};
    if (this.player) out.player = this._serializeCharacterState(this.player);
    for (const a of (this.allies || [])) {
      if (!a || !a.alive) continue;
      const id = a.charId || a.allyName || ('ally' + (a.allyIndex || 0));
      out['ally:' + id] = this._serializeCharacterState(a);
    }
    return out;
  }

  applyParty(party, opts = {}) {
    if (!party || typeof party !== 'object') return;
    // ★ 和平现场（据点/土地管理部/银行/神庙）不恢复玩家战斗伤势：
    //   否则“倒地时退出游戏”会让读档后的玩家直接以濒死状态出现在据点里，动不了也出不去。
    if (opts.includePlayer !== false && party.player) this._applyCharacterState(this.player, party.player);
    if (opts.includeAllies === false) return;
    for (const a of (this.allies || [])) {
      const id = a.charId || a.allyName || ('ally' + (a.allyIndex || 0));
      const snap = party['ally:' + id];
      if (snap) this._applyCharacterState(a, snap);
    }
  }

  // ===================== 3D 剧情演员 =====================
  // 剧情期间世界暂停，但 StoryPlayer 每 60ms 调一次这里，让在场角色有
  // “呼吸/点头/抬手说话”的动作；不再是一群静止木桩。
  setStorySpeaker(name){
    this._storySpeakerName = name || '';
    this._storySpeakerUntil = performance.now() + 3200;
    if (!this._storyStartedAt) this._storyStartedAt = performance.now();
  }

  _storyActorList(){
    const out = [];
    if (!this.peaceful) return out;
    for (const a of (this.allies || [])) if (a && a.alive) out.push(a);
    if (this.field) {
      for (const e of Object.values(this.field.roomNpcs || {})) if (e && e.alive) out.push(e);
      for (const n of (this.field.npcs || [])) out.push(n);
    }
    return out;
  }

  _animateStoryCast(dt){
    if (!this._storyStartedAt) this._storyStartedAt = performance.now();
    const t = (performance.now() - this._storyStartedAt) / 1000;
    const speaking = performance.now() < (this._storySpeakerUntil || 0);
    const who = this._storySpeakerName || '';
    for (const actor of this._storyActorList()) {
      const mesh = actor.mesh || actor.group;
      if (!mesh) continue;
      const isSpeaker = speaking && (actor._roomNpcName === who || actor.name === who
        || actor.allyName === who || actor.charId === who);
      const phase = (actor.charId ? actor.charId.length * 1.7 : 0) + (actor._statusUid || 0) * 0.9;
      const head = mesh.children.find(o => o.userData && o.userData.part === 'head');
      const larm = mesh.children.find(o => o.userData && o.userData.part === 'larm');
      const rarm = mesh.children.find(o => o.userData && o.userData.part === 'rarm');
      if (head) {
        head.rotation.x = isSpeaker ? Math.sin(t * 8.5) * 0.055 : Math.sin(t * 1.35 + phase) * 0.012;
        head.rotation.y = isSpeaker ? Math.sin(t * 5.2) * 0.05 : 0;
      }
      if (larm) larm.rotation.x = isSpeaker ? -0.16 + Math.sin(t * 4.2) * 0.11 : Math.sin(t * 1.1 + phase) * 0.018;
      if (rarm) rarm.rotation.x = isSpeaker ? -0.10 + Math.sin(t * 4.2 + 0.8) * 0.09 : Math.sin(t * 1.1 + phase + 1.1) * 0.018;
    }
  }

  _clearStoryCast(){
    for (const actor of this._storyActorList()) {
      const mesh = actor.mesh || actor.group;
      if (!mesh) continue;
      const head = mesh.children.find(o => o.userData && o.userData.part === 'head');
      const larm = mesh.children.find(o => o.userData && o.userData.part === 'larm');
      const rarm = mesh.children.find(o => o.userData && o.userData.part === 'rarm');
      if (head) { head.rotation.x = 0; head.rotation.y = 0; }
      if (larm) larm.rotation.x = 0;
      if (rarm) rarm.rotation.x = 0;
    }
    this._storySpeakerName = '';
    this._storySpeakerUntil = 0;
    this._storyStartedAt = 0;
  }

  // 3D 剧情触发：玩家进入半径才播放；同一触发点只触发一次，已看过的章节不重复。
  _updateStoryTriggers(dt){
    if (this.modeId !== 'asaka' || this._storyPlaying || !this.storyTriggers.length) return;
    const p = this.player;
    if (!p || !p.alive || !p.body) return;
    for (const t of this.storyTriggers) {
      if (!t || !t.chapter) continue;
      const key = t.id || (t.chapter + '@' + t.x + ',' + t.z);
      if (this._storyTriggered.has(key)) continue;
      const d = Math.hypot(p.body.position.x - (t.x || 0), p.body.position.z - (t.z || 0));
      if (d > (t.r || 5)) continue;
      if (t.once !== false) this._storyTriggered.add(key);
      const app = this.engine.app;
      if (app && app.asakaSave && app.asakaSave.hasSeenStory(t.chapter)) continue;
      if (this.startStory(t.chapter)) break;
    }
  }

  // 外部（剧情触发点 / 任务 / 交互）播放一章剧情。真正的 UI 在 story.js。
  startStory(chapterId){
    const app = this.engine.app;
    if (!app || !app.story) return false;
    if (this._storyPlaying) return false;
    const ok = app.story.play(chapterId, { world: this });
    if (ok) this._storyPlaying = true;
    return ok;
  }

  _regionAt(x, z){
    for (const r of (this.regions || [])) {
      if (!r) continue;
      if (Math.abs(x - r.x) <= (r.w || 0) / 2 && Math.abs(z - r.z) <= (r.d || 0) / 2) return r;
    }
    return null;
  }

  // 安全区优先：住宅/南门/神庙/东高架下。安全区内不接收敌方追击。
  isInSafeZone(x, z){
    for (const r of (this.regions || [])) {
      if (!r || !r.safe) continue;
      if (Math.abs(x - r.x) <= (r.w || 0) / 2 && Math.abs(z - r.z) <= (r.d || 0) / 2) return true;
    }
    return false;
  }

  // 敌对控制区：容器、Assee、敌情都只应落在这里；安全区/中立区不刷物资。
  isHostileZone(x, z){
    if (this.isInSafeZone(x, z)) return false;
    for (const r of (this.regions || [])) {
      if (!r || !r.hostile) continue;
      if (Math.abs(x - r.x) <= (r.w || 0) / 2 && Math.abs(z - r.z) <= (r.d || 0) / 2) return true;
    }
    return false;
  }

  _setupScene(){
  const r = this.engine.renderer;
  r.clearScene();

  const mapSize = this.mapSpec.size;
  const half = mapSize / 2;

  const groundGeo = new THREE.PlaneGeometry(mapSize, mapSize);
  const groundMat = new THREE.MeshStandardMaterial({
    color: 0xa8b4c0, roughness: 0.85, metalness: 0.05,
  });
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.rotation.x = -Math.PI / 2;
  r.scene.add(ground);

  const grid = new THREE.GridHelper(mapSize, Math.floor(mapSize / 3), 0x6a8aa8, 0x4a6a88);
  grid.material.opacity = 0.55;
  grid.material.transparent = true;
  grid.position.y = 0.02;
  r.scene.add(grid);

  if (this.layout && Array.isArray(this.layout.obstacles)) {
    this._buildFromLayout(this.layout);
  } else {
    // 地图 JSON 加载失败时也不要出生在地图正中心：退到西南角
    this._playerSpawnPos = { x: -(half - 12), z: half - 12, angle: 0.4 };
    this._buildRandomObstacles(half);
  }
}

_buildFromLayout(layout){
  const r = this.engine.renderer;
  for (const o of layout.obstacles) {
    const yMin = o.yMin !== undefined ? o.yMin : 0;
    const yMax = o.yMax !== undefined ? o.yMax : (o.h || 3);
    const h = Math.max(0.2, yMax - yMin);
    const w = o.w || 3;
    const d = o.d || 3;

    let color = o.color !== undefined ? o.color : 0xb4bcc8;
    if (o.color === undefined) {
      if (o.type === 'crate')       color = 0xd4b878;
      else if (o.type === 'step')   color = 0x9aa8b8;
      else if (o.type === 'platform') color = 0x8aa2ba;
      else if (o.type === 'pillar') color = 0x7a8696;
      else if (o.type === 'lowWall') color = 0xaab4c4;
      else if (o.type === 'building' || o.type === 'roof') color = 0x8a96a8;
    }

    // ★ noMesh：家具/墙体由 field.js 画精细网格，这里只保留碰撞盒，避免两层网格闪面。
    let mesh = null;
    if (!o.noMesh) {
      mesh = this.engine.meshes.build('obstacle', { w, h, d, color });
      mesh.position.x = o.x;
      mesh.position.y = yMin + h / 2;
      mesh.position.z = o.z;
      r.scene.add(mesh);
    }

    const body = this.physics.add(new Body({
      x: o.x, z: o.z,
      isStatic: true,
      shape: 'aabb',
      halfW: w / 2,
      halfD: d / 2,
      yMin, yMax,
      height: h,
      radius: 0,
      userData: { type: 'obstacle' },
    }));
    // ★ 只有矮墙/箱子/台阶/平台能翻越；建筑、屋顶、高墙不可攀爬
    body.climbable = !!(o.climbable || ['lowWall', 'crate', 'step', 'platform'].includes(o.type));
    this.obstacles.push({ mesh, body });
    if (!o.noPoi) this.pois.push({ x: o.x, z: o.z, type: 'obstacle', w, h: d, color: 'rgba(120,140,160,0.65)' });
  }

  if (Array.isArray(layout.containers)) {
    for (const c of layout.containers) this._spawnContainerAt(c.x, c.z);
  }
  if (Array.isArray(layout.extracts)) {
    for (const e of layout.extracts) this._spawnExtractAt(e.x, e.z);
  }
  if (layout.playerSpawn) this._playerSpawnPos = layout.playerSpawn;
  if (Array.isArray(layout.enemySpawns)) this._enemySpawnPositions = layout.enemySpawns;
}

_buildRandomObstacles(half){
  const r = this.engine.renderer;
  const obstacleCount = this.mapSpec.obstacleCount || 30;
  for (let i = 0; i < obstacleCount; i++) {
    const w = 3 + Math.random() * 6;
    const d = 3 + Math.random() * 6;
    const h = 2 + Math.random() * 2.5;
    const x = (Math.random() * 2 - 1) * (half - 6);
    const z = (Math.random() * 2 - 1) * (half - 6);
    if (Math.hypot(x, z) < 6) continue;
    const ps = this._playerSpawnPos;
    if (ps && Math.hypot(x - ps.x, z - ps.z) < 10) continue;

    const mesh = this.engine.meshes.build('obstacle', {
      w, h, d,
      color: Math.random() < 0.5 ? 0xc8d0d8 : 0xb4bcc8,
    });
    mesh.position.x = x;
    mesh.position.y = h / 2;
    mesh.position.z = z;
    r.scene.add(mesh);

    const body = this.physics.add(new Body({
      x, z,
      isStatic: true,
      shape: 'aabb',
      halfW: w / 2,
      halfD: d / 2,
      yMin: 0,
      yMax: h,
      height: h,
      radius: 0,
      userData: { type: 'obstacle' },
    }));
    body.climbable = h <= 2.2;
    this.obstacles.push({ mesh, body });
    this.pois.push({ x, z, type: 'obstacle', w, h: d, color: 'rgba(120,140,160,0.65)' });
  }
}

  // 靶场武器架：靠近后交互可直接替换主/副武器，不依赖创造模式物品库
  _spawnTrainingRack(){
    const spawn = this._playerSpawnPos || { x: -60, z: 60 };
    const x = spawn.x + 2.6;
    const z = spawn.z + 2.2;
    const group = new THREE.Group();
    const wood = new THREE.MeshStandardMaterial({ color: 0x6a4a2a, roughness: 0.8 });
    const metal = new THREE.MeshStandardMaterial({ color: 0x3a4a5a, roughness: 0.5, metalness: 0.5 });
    for (const ox of [-1.0, 1.0]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.2, 0.12), wood);
      post.position.set(ox, 1.1, 0);
      group.add(post);
    }
    for (const y of [0.8, 1.25, 1.7]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.08, 0.12), metal);
      bar.position.set(0, y, 0);
      group.add(bar);
    }
    const sign = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.32, 0.06),
      new THREE.MeshBasicMaterial({ color: 0xffcc66 }));
    sign.position.set(0, 2.05, 0);
    group.add(sign);
    group.position.set(x, 0, z);
    this.engine.renderer.scene.add(group);
    const body = this.physics.add(new Body({
      x, z, y: 1.1, height: 2.2, isStatic: true, shape: 'circle', radius: 1.2,
      userData: { type: 'obstacle' },
    }));
    this.containers.push({
      x, z, mesh: group, body,
      opened: false, loot: [], revealed: [], searched: true,
      isWeaponRack: true, label: '靶场武器架',
    });
    this.pois.push({ x, z, type: 'container', color: '#ffcc66' });
  }

_spawnContainerAt(cx, cz, typeId){
  const types = this.engine.content.all('containers') || [];
  const type = this.engine.content.get('containers', typeId)
    || types[Math.floor(Math.random() * types.length)]
    || { id: 'crate', name: '物资容器', color: 0xffcc33, size: [1.6, 1.3, 1.6], count: [1, 2], weights: { ammo: 40, weapons: 10, armor: 10, valuables: 15, medical: 15, attach: 5, nade: 10 } };
  const [w, h, d] = type.size || [1.6, 1.3, 1.6];
  const mesh = this.engine.meshes.build('container', {
    color: type.color, w, h, d, marker: type.marker || type.color,
  });
  mesh.position.x = cx;
  mesh.position.z = cz;
  this.engine.renderer.scene.add(mesh);

  const cBody = this.physics.add(new Body({
    x: cx, z: cz,
    y: h / 2,
    height: h,
    isStatic: true,
    shape: 'circle',
    radius: Math.max(w, d) * 0.5,
    userData: { type: 'container' },
  }));

  this.containers.push({
    x: cx, z: cz, mesh, body: cBody,
    opened: false, loot: null, revealed: [], searched: false,
    type: type.id,
    label: this.engine.i18n.t(type.name),
  });
  this.pois.push({ x: cx, z: cz, type: 'container', color: '#' + (type.color || 0xffcc33).toString(16).padStart(6, '0') });
}

/* ===================== Assee 异常容器事件 ===================== */
// 数据在 content.asce；这里只负责生成/计时/感知/破坏与 Moment 小队调用。
_scheduleAsce(force = false) {
  // 训练场默认不自动刷；调试命令仍可强制
  if ((this.training && !force) || this.asce || this._asceSpawnAt) return;
  const cfg = this.engine.content.get('asce', 'default');
  if (!cfg) return;
  this._asceSpawnAt = this.time + (force ? 0.5 : (cfg.delay || 14));
  this._asceSpawnNear = !!force;
}

_spawnAsce(forceNear = false) {
  if (this.asce) return this.asce;
  const cfg = this.engine.content.get('asce', 'default') || {};
  const p = this.player;
  const px = p ? p.body.position.x : 0, pz = p ? p.body.position.z : 0;
  let x = 0, z = 0, best = -1;

  if (forceNear) {
    // 调试保底：玩家正前方 8m；如果正好在墙里，依次退到 12/18m
    const ang = p ? p.angle : 0;
    for (const dist of [8, 12, 18]) {
      const tx = px + Math.sin(ang) * dist;
      const tz = pz - Math.cos(ang) * dist;
      x = tx; z = tz; best = 1;
      if (!this._pointBlocked(tx, 1.4, tz, 1.2)) break;
    }
  } else {
    // 选一个离玩家足够远、可达、且不压在其它容器/撤离点上的地点
    for (let i = 0; i < 50; i++) {
      const ang = Math.random() * Math.PI * 2;
      const r = 30 + Math.random() * Math.max(20, (this.mapSpec.size || 200) * 0.32);
      const tx = px + Math.cos(ang) * r;
      const tz = pz + Math.sin(ang) * r;
      const half = (this.mapSpec.size || 200) / 2 - 10;
      if (Math.abs(tx) > half || Math.abs(tz) > half) continue;
      const d = Math.hypot(tx - px, tz - pz);
      if (d <= best || this._pointBlocked(tx, 1.2, tz, 0.9)) continue;
      if ((this.containers || []).some(c => Math.hypot(c.x - tx, c.z - tz) < 6)) continue;
      if ((this.extracts || []).some(e => Math.hypot(e.x - tx, e.z - tz) < 10)) continue;
      if (!this._navGrid) this._ensureNavGrid();
      const path = this._findNavPath(px, pz, tx, tz);
      if (!path || !path.length) continue;
      // ★ Assee 是敌对控制区事件：不能降落在安全区/住宅旁。
      if (this.modeId === 'asaka' && (this.regions || []).length && !this.isHostileZone(tx, tz)) continue;
      best = d; x = tx; z = tz;
      if (best > 60) break;
    }
  }
  // 极端地图/全是墙时：主模式没有敌对区可落则不刷，不退化为“玩家旁边突然出现”。
  if (best < 0) {
    if (this.modeId === 'asaka' && (this.regions || []).length) {
      this._log('Assee 容器没有落在敌对控制区，本次不生成', 'y');
      this._asceSpawnAt = null;
      return null;
    }
    const ang = p ? p.angle : 0;
    x = px + Math.sin(ang) * 18;
    z = pz - Math.cos(ang) * 18;
    this._log('Assee 选址失败，退化为玩家前方 18m', 'y');
  }

  // ★ Assee 容器本体：不是物资箱，而是一枚悬浮的、混沌多面体结晶。
  const c = {
    x, z, mesh: null, body: null,
    opened: false, loot: [{ table: 'valuables', defId: 'asce_core' }],
    revealed: [], searched: false, type: 'asce', isAsce: true,
  };
  const mesh = this._buildAsseeContainerMesh();
  mesh.position.set(x, 0, z);
  this.engine.renderer.scene.add(mesh);
  c.mesh = mesh;
  c.body = this.physics.add(new Body({
    x, z, y: 1.4, height: 2.8, isStatic: true, shape: 'circle', radius: 1.0,
    userData: { type: 'container' },
  }));
  c.asceSerial = 'ASCE-' + (100000 + Math.floor(Math.random() * 900000));
  c.label = 'Assee 容器 · ' + c.asceSerial;
  this.containers.push(c);

  // ★ 锚定站与撕裂点都在独立坐标生成，绝不和容器叠在一起。
  const halfMap = (this.mapSpec.size || 200) / 2 - 10;
  const inward = x > 0 ? -1 : 1;
  const riftSpot = this._pickAsceSpot(x, z, cfg.riftMinDist || 45, cfg.riftMaxDist || 75, 5)
    || { x: Math.max(-halfMap, Math.min(halfMap, x + inward * 55)), z: Math.max(-halfMap, Math.min(halfMap, z + 18)) };
  let stationSpot = this._pickAsceSpot(x, z, cfg.stationMinDist || 40, cfg.stationMaxDist || 65, 5);
  // 锚定站与撕裂口也不能挨在一起，否则“护送”路线会被 Moments 出生点覆盖
  if (stationSpot && Math.hypot(stationSpot.x - riftSpot.x, stationSpot.z - riftSpot.z) < 20) {
    const retry = this._pickAsceSpot(x, z, (cfg.stationMinDist || 40) + 10, (cfg.stationMaxDist || 65) + 10, 5);
    if (retry) stationSpot = retry;
  }
  if (!stationSpot) {
    stationSpot = { x: Math.max(-halfMap, Math.min(halfMap, x - inward * 45)), z: Math.max(-halfMap, Math.min(halfMap, z + 34)) };
  }

  this.asce = {
    x, z, container: c,
    serial: c.asceSerial,
    spawnedAt: this.time,
    breachAt: this.time + (cfg.breachTime || 180),
    resolved: false,
    breached: false,
    carried: false,
    anchored: false,
    anchorT: 0,
    riftX: riftSpot.x, riftZ: riftSpot.z,
    stationSpot,
    station: null,
    nextAttract: this.time + 3,
    nextPulse: this.time + 6,
    nextWave: this.time + 4,
    nextExpose: 0,
    momentProvokeAt: 0,
    momentTacticsAt: 0,
  };
  this._spawnAsceStation(this.asce, stationSpot);

  this.pois.push({ x, z, type: 'asce', color: '#c060ff' });
  this.pois.push({ x: stationSpot.x, z: stationSpot.z, type: 'asce_station', color: '#60e0ff' });
  // 全队警告：玩家、队友、周围 AI 同时被 P 空间波动惊动
  const arrival = (cfg.arrivalLines && cfg.arrivalLines.length)
    ? cfg.arrivalLines[Math.floor(Math.random() * cfg.arrivalLines.length)]
    : '检测到剧烈的 P 空间波动：有东西正在降临。';
  this.addAlert(0, 'P 空间波动：Assee 容器降临（' + c.asceSerial + '）', 10);
  this._log('Assee 容器已降临：' + c.asceSerial + '。带离它，否则这里会被撕开。', 'r');
  this._squadSay('队伍', arrival);
  // 降临只保留一条无线电字幕，不再叠 TTS 长句。
  this._spawnPspaceWave(x, z, 1.25);
  // 周围敌方 AI 立刻进入警戒并向容器方向搜索
  for (const e of this.enemies) {
    if (!e.alive || e.isAlly || e.isMoment || e === this.player) continue;
    if (Math.hypot(e.body.position.x - x, e.body.position.z - z) < (cfg.alertRadius || 120)) {
      e.awareness = Math.max(e.awareness || 0, 0.9);
      e.state = 'investigate';
      e.targetPos = { x, z };
      e._asceAggro = true;
    }
  }
  if (this.player && this.player.charSpec && this.player.charSpec.prazer) {
    this._hint('你的耦合能感知到剧烈的 P 空间波动', 'y');
    this.player.status.addEffect('nausea', 8, 1);
  }
  this._ensureAsceHud();
  return this.asce;
}

// 在指定中心附近找一个可达、不压容器/撤离点的坐标。
_pickAsceSpot(px, pz, minD, maxD, pad = 5) {
  const half = (this.mapSpec.size || 200) / 2 - 10;
  for (let i = 0; i < 60; i++) {
    const ang = Math.random() * Math.PI * 2;
    const r = minD + Math.random() * Math.max(1, maxD - minD);
    const x = px + Math.cos(ang) * r;
    const z = pz + Math.sin(ang) * r;
    if (Math.abs(x) > half || Math.abs(z) > half) continue;
    if (this._pointBlocked(x, 1.2, z, 0.9)) continue;
    if ((this.containers || []).some(c => Math.hypot(c.x - x, c.z - z) < pad)) continue;
    if ((this.extracts || []).some(e => Math.hypot(e.x - x, e.z - z) < 8)) continue;
    if (!this._navGrid) this._ensureNavGrid();
    const path = this._findNavPath(px, pz, x, z);
    if (!path || !path.length) continue;
    return { x, z };
  }
  return null;
}

// Assee 容器模型：双层不规则多面体 + 轨道碎片 + 内部脉动核心。
// 不复用物资箱，避免“魔法心脏被做成一个木箱”的出戏感。
_buildAsseeContainerMesh() {
  const g = new THREE.Group();
  const shellMat = new THREE.MeshPhysicalMaterial({
    color: 0xb066ff, emissive: 0x3a0a5a, emissiveIntensity: 1.1,
    metalness: 0.15, roughness: 0.06, transmission: 0.72, thickness: 1.4,
    transparent: true, opacity: 0.82, clearcoat: 1.0, clearcoatRoughness: 0.05,
    iridescence: 0.8, side: THREE.DoubleSide, depthWrite: false,
  });
  const shell = new THREE.Mesh(new THREE.IcosahedronGeometry(1.15, 1), shellMat);
  shell.scale.set(1.0, 1.22, 0.9);
  shell.position.y = 1.45;
  g.add(shell);

  const coreMat = new THREE.MeshBasicMaterial({
    color: 0xffb8ff, transparent: true, opacity: 0.9,
    blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
  });
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), coreMat);
  core.position.y = 1.45;
  g.add(core);

  const wire = new THREE.LineSegments(
    new THREE.EdgesGeometry(shell.geometry),
    new THREE.LineBasicMaterial({ color: 0xf0d0ff, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  wire.position.copy(shell.position);
  wire.scale.copy(shell.scale);
  g.add(wire);

  // 轨道碎片：每片有独立半径/速度/倾角，造成“混沌但有序”的观感
  const shards = [];
  const shardGeo = new THREE.TetrahedronGeometry(0.12, 0);
  for (let i = 0; i < 11; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: i % 3 === 0 ? 0x80f0ff : (i % 3 === 1 ? 0xff90ff : 0xc080ff),
      transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending,
      depthWrite: false, toneMapped: false,
    });
    const s = new THREE.Mesh(shardGeo, mat);
    const r = 1.2 + Math.random() * 0.9;
    const a = Math.random() * Math.PI * 2;
    s.position.set(Math.cos(a) * r, 1.45 + (Math.random() - 0.5) * 1.8, Math.sin(a) * r);
    s.userData = { a, r, y: s.position.y, sp: 0.25 + Math.random() * 0.55, tilt: Math.random() * Math.PI };
    shards.push(s);
    g.add(s);
  }

  // 地面法阵：三层反向旋转的环
  const rings = [];
  for (const [r1, r2, color, y] of [[1.25, 1.4, 0xb060ff, 0.04], [1.7, 1.78, 0x60d0ff, 0.03], [2.15, 2.2, 0xff70d0, 0.02]]) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(r1, r2, 64),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = y;
    rings.push(ring);
    g.add(ring);
  }

  const light = new THREE.PointLight(0xc070ff, 4.0, 26, 2);
  light.position.y = 1.8;
  g.add(light);
  g.userData = { shell, core, wire, shards, rings, light, shellMat };
  return g;
}

_spawnAsceStation(a, spot) {
  if (!a || !spot) return;
  const g = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: 0x1a3048, roughness: 0.35, metalness: 0.8, emissive: 0x0a2030 });
  const glow = new THREE.MeshBasicMaterial({ color: 0x70e0ff, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const pylons = [];
  // 三根锚柱 + 中央锚定晶体
  for (let i = 0; i < 3; i++) {
    const ang = (i / 3) * Math.PI * 2;
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.0, 0.24), metal);
    pylon.position.set(Math.cos(ang) * 2.1, 1.5, Math.sin(ang) * 2.1);
    pylon.rotation.y = -ang;
    g.add(pylon);
    const tip = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), glow.clone());
    tip.position.set(Math.cos(ang) * 2.1, 3.05, Math.sin(ang) * 2.1);
    g.add(tip);
    pylons.push({ x: spot.x + Math.cos(ang) * 2.1, z: spot.z + Math.sin(ang) * 2.1, tip });
  }
  const base = new THREE.Mesh(new THREE.RingGeometry(2.5, 2.75, 48), new THREE.MeshBasicMaterial({ color: 0x60d0ff, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
  base.rotation.x = -Math.PI / 2; base.position.y = 0.03; g.add(base);
  const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), new THREE.MeshPhysicalMaterial({
    color: 0x70e0ff, emissive: 0x2080c0, emissiveIntensity: 1.2, roughness: 0.1, metalness: 0.2,
    transparent: true, opacity: 0.8, transmission: 0.5, depthWrite: false,
  }));
  crystal.position.y = 1.25;
  g.add(crystal);
  const light = new THREE.PointLight(0x60d0ff, 3.2, 22, 2);
  light.position.y = 1.6;
  g.add(light);
  g.position.set(spot.x, 0, spot.z);
  this.engine.renderer.scene.add(g);
  a.station = { x: spot.x, z: spot.z, mesh: g, crystal, base, light, radius: 5.0, pylons };
}

_spawnAsceFallback() {
  try { this._spawnAsce(true); }
  catch (err) {
    console.error('[Assee] 保底降临仍失败', err);
    this._log('Assee 保底降临仍失败：' + (err && err.message ? err.message : err), 'r');
  }
}

// 当前相位对应的锚柱：0/1/2 三根，每完成 1/3 进度换下一根。
_ascePlayerOnActivePylon(a) {
  const p = this.player;
  if (!p || !p.alive || !p.body || !a || !a.station || !a.station.pylons || !a.station.pylons.length) return false;
  if (p.status && p.status.isDowned()) return false;
  const cfg = this.engine.content.get('asce', 'default') || {};
  const phaseTime = Math.max(1, (cfg.anchorTime || 90) / 3);
  const rawPhase = Math.min(2, Math.floor((a.anchorT || 0) / phaseTime));
  // 相位只前进不回退：进度在边界来回抖动时，亮起的锚柱不能跟着闪。
  a.anchorPhase = Math.max(a.anchorPhase || 0, rawPhase);
  const phase = Math.min(2, a.anchorPhase);
  a.activePylon = phase;
  const py = a.station.pylons[phase];
  return !!py && Math.hypot(p.body.position.x - py.x, p.body.position.z - py.z) <= 1.45;
}

_updateAsce(dt) {
  this._updatePspaceWaves(dt);
  this._updatePspaceShatter(dt);
  this._updateMomentMaterialize(dt);
  this._updateMomentDrones(dt);
  this._updateMomentPortals(dt);
  // 延迟降临
  if (!this.asce && this._asceSpawnAt && this.time >= this._asceSpawnAt) {
    this._asceSpawnAt = null;
    try {
      this._spawnAsce(!!this._asceSpawnNear);
      this._asceSpawnNear = false;
    } catch (err) {
      console.error('[Assee] 降临失败', err);
      this._log('Assee 降临失败：' + (err && err.message ? err.message : err), 'r');
      this._asceSpawnAt = this.time + 3;
    }
    // ★ 主模式不做事后保底：没有敌对区就不生成，不能让 Assee 落在玩家/住所旁。
    if (!this.asce && this.modeId !== 'asaka') this._spawnAsceFallback();
  }
  const a = this.asce;
  if (!a) return;
  if (a.resolved) {
    this._removeAsceHud();
    return;
  }
  const p = this.player;
  const cfg = this.engine.content.get('asce', 'default') || {};
  this._animateAsceVisuals(a, dt);

  let holder = this._findCarriedAsceCore(a);
  // 兜底：容器已经打开，但网格里已经没有核心 → 说明被拿走了。
  // 即使编号因转移/旧存档丢失，也能正确进入“持有/暴露/锚定”流程。
  if (!holder && !a.coreTaken && a.container && a.container.opened && a.container.grid) {
    const inv = this.engine.app && this.engine.app.inventory;
    const stillThere = inv && Array.from(a.container.grid.items.keys())
      .some(uid => { const it = inv.items.get(uid); return it && it.defId === 'asce_core'; });
    if (!stillThere) {
      a.coreTaken = true;
      this._collapseAsceContainer(a);
      holder = this._findCarriedAsceCore(a, true);
    }
  }
  // 容器已经崩塌说明核心曾被拿走；若编号因旧存档/转移丢失，则放宽到“任何随身 asce_core”。
  // 只有在没有 droppedAt（即不是主动丢在地上）时才启用，避免把旧核心算进来。
  if (!holder && (a.containerCollapsed || a.coreTaken) && !a.droppedAt) holder = this._findCarriedAsceCore(a, true);
  // ★ 其他阵营也会抢核心：不再是 Moments 的专属剧情。核心掉在地上或容器
  //   被打开后，附近任意敌对阵营的 AI 都可能把它捡走；击杀携带者才能拿回。
  if (!holder && !a.carriedByMoment && !a.carrierEnemy && !a.resolved &&
      this.time > (a.nextFactionGrab || 0)) {
    a.nextFactionGrab = this.time + 0.9;
    this._tryFactionGrabAsce(a);
  }
  if (a.carrierEnemy && !a.carrierEnemy.alive) {
    // 兜底：击杀钩子没来得及处理时，也要把核心掉回地面，不能凭空消失。
    this._dropMomentCarriedCore(a.carrierEnemy);
  }
  const prevCarried = !!a.carried;
  a.carried = !!holder || !!a.carriedByMoment || !!(a.carrierEnemy && a.carrierEnemy.alive);
  if (holder) {
    a.droppedAt = null;
    // 核心在锚定站里完成锚定后再被拿起：锚定状态必须跟随物品。
    if (a.anchored) {
      holder.anchored = true;
      holder.valueMul = Math.max(holder.valueMul || 1, 1.25);
    }
    if (!a.containerCollapsed) this._collapseAsceContainer(a);
  }
  const holderIsPlayer = !!(holder && p && p.alive);
  this._updateAsceHud(a, holder);
  // 核心被拿起的瞬间就是一次 P 空间状态改变：Moments 会感知到
  if (a.breached && holder && !prevCarried) this._momentCatCatch('容器状态改变：核心被带走');


  // ★ 持有者全图暴露：不再是“背包里藏着没人知道”。每 8 秒向外广播一次位置，
  //   所有敌对 AI 收到最后已知坐标；Moments 的侦察兵另有无人机标记。
  if (holderIsPlayer && this.time > (a.nextExpose || 0)) {
    a.nextExpose = this.time + 8;
    // 一次广播只发一条警告；真实效果是让所有敌对阵营知道大致坐标并主动来抢。
    if (this.time > (a.nextExposeAlert || 0)) {
      a.nextExposeAlert = this.time + 16;
      this.addAlert(1, '位置暴露：Assee 核心正在向周围广播你的坐标', 6);
    }
    // 'all' = 所有敌对阵营共享标记，而不仅是 Moments。
    this._markEntity(p, 10, 'asce', 'all');
    for (const e of this.enemies) {
      if (!e.alive || e.isAlly || !e.body) continue;
      if (e.isMoment && !this._momentAggro) continue; // Moments 警告阶段不因核心广播直接开战
      const d = Math.hypot(e.body.position.x - p.body.position.x, e.body.position.z - p.body.position.z);
      if (d > (cfg.alertRadius || 120)) continue;
      e.awareness = Math.max(e.awareness || 0, 1.0);
      e._asceAggro = true;
      if (e.state !== 'combat' && e.state !== 'flee' && e.state !== 'aid' && e.state !== 'remove') {
        e.state = 'investigate';
        e.targetPos = { x: p.body.position.x, z: p.body.position.z };
      }
    }
  }

  // Moments 拿到核心后会向裂口撤退；一旦进入裂口，事件以“被夺走”结束。
  if (a.carriedByMoment && a.momentCarrier && a.momentCarrier.alive && a.momentCarrier.body) {
    const dr = Math.hypot(a.momentCarrier.body.position.x - a.riftX, a.momentCarrier.body.position.z - a.riftZ);
    if (dr < 4.0) {
      this._momentStoleAsce(a);
      return;
    }
  }

  // ★ 锚定站：把核心护送到站内，保持站位完成锚定。
  //   锚定进度不会瞬间清零，离开站会缓慢回退，给“被打退再回来”留余地。
  // ★ 三锚柱相位对消：核心只是“电源”，玩家必须按顺序站到当前亮起的锚柱旁。
  //   不再站在中央读秒，锚定过程被拆成三个需要移动的相位。
  const onPylon = this._ascePlayerOnActivePylon(a);
  if (holderIsPlayer && !a.anchored && a.station) {
    const d = Math.hypot(p.body.position.x - a.station.x, p.body.position.z - a.station.z);
    if (d <= (cfg.anchorRadius || 5.0)) {
      if (!a.anchorStarted) {
        a.anchorStarted = true;
        a.anchorT = a.anchorT || 0;
        const line = (cfg.anchorLines && cfg.anchorLines.length) ? cfg.anchorLines[0] : '对消阵列已接入。靠近亮起的锚柱。';
        this._log(line, 'p');
      }
      if (onPylon) a.anchorT += dt;
      else a.anchorT = Math.max(0, a.anchorT - dt * 0.85);
      if (this.time > (a.nextDecodeLog || 0)) {
        a.nextDecodeLog = this.time + 20;
        this._log('对消进度：' + Math.round(100 * a.anchorT / (cfg.anchorTime || 90)) + '%', 'p');
      }
      if (a.anchorT >= (cfg.anchorTime || 90)) {
        a.anchored = true;
        a.anchorT = cfg.anchorTime || 90;
        a.anchoredAt = this.time;
        holder.anchored = true;
        holder.valueMul = Math.max(holder.valueMul || 1, 1.25);
        a.breachAt = Infinity;
        const line = (cfg.anchorDoneLines && cfg.anchorDoneLines.length) ? cfg.anchorDoneLines[0] : '对消完成。核心已经稳定。';
        this._log('Assee 核心频谱对消完成：带它去撤离点。', 'g');
        this._spawnPspaceWave(a.station.x, a.station.z, 1.5);
        this._momentCatCatch('P空间对消完成：核心状态改变');
        if (a.container) a.container.label = 'Assee 容器 · ' + a.serial + '（已对消）';
      }
    } else {
      a.anchorStarted = false;
      a.anchorPhase = 0;
      if (a.anchorT > 0) a.anchorT = Math.max(0, a.anchorT - dt * 0.5);
    }
  } else if (!holder && !a.anchored && a.station && a.droppedAt && !a.carriedByMoment) {
    // ★ 把核心丢在锚定站里也应该继续锚定：核心躺在地上并不影响它与站点的耦合。
    //   旧版只认“玩家背包里的核心”，丢下就永久停在原地，等于逼玩家一直抱着。
    const d = Math.hypot(a.droppedAt.x - a.station.x, a.droppedAt.z - a.station.z);
    if (d <= (cfg.anchorRadius || 5.0)) {
      if (!a.anchorStarted) {
        a.anchorStarted = true;
        a.anchorT = a.anchorT || 0;
        const line = (cfg.anchorLines && cfg.anchorLines.length) ? cfg.anchorLines[0] : '对消阵列已接入。靠近亮起的锚柱。';
        this._log(line, 'p');
      }
      // ★ 核心丢在阵内后，对消阵列会继续工作：玩家站上激活锚柱是全速，
      //   离开阵内则自动以 0.35 倍速率继续，不再直接清零。
      a.anchorT += dt * (onPylon ? 1.0 : 0.65);
      if (a.anchorT >= (cfg.anchorTime || 90)) {
        a.anchored = true;
        a.anchorT = cfg.anchorTime || 90;
        a.breachAt = Infinity;
        a.anchoredAt = this.time;
        a.droppedAt.anchored = true;
        const line = (cfg.anchorDoneLines && cfg.anchorDoneLines.length) ? cfg.anchorDoneLines[0] : '对消完成。核心已经稳定。';
        this._log('地面上的 Assee 核心已完成频谱对消：现在可以带走它。', 'g');
        this._spawnPspaceWave(a.station.x, a.station.z, 1.5);
        this._momentCatCatch('P空间对消完成：核心状态改变');
        if (a.container) a.container.label = 'Assee 容器 · ' + a.serial + '（已对消）';
      }
    } else {
      a.anchorStarted = false;
      a.anchorPhase = 0;
      if (a.anchorT > 0) a.anchorT = Math.max(0, a.anchorT - dt * 0.5);
    }
  } else if (!holder && a.anchorT > 0) {
    a.anchorPhase = 0;
    a.anchorT = Math.max(0, a.anchorT - dt * 0.5);
  }

  // ★ 对消完成不等于事件结束：只要核心还在场上，Moments 会沿着残余 P 空间回声追来。
  //   旧版 anchored 后把事件彻底关掉，Moments 还没入场就直接放弃。
  if (a.anchored && !a.breached && !a.resolved && a.anchoredAt
      && (holder || a.droppedAt || (a.carrierEnemy && a.carrierEnemy.alive) || a.carriedByMoment)) {
    if (!a.momentRaidAt) a.momentRaidAt = this.time + 35;
    if (this.time >= a.momentRaidAt) {
      a.momentRaidAt = Infinity;
      this._log('对消后的核心仍在向 P 空间发出回声；Moments 重新锁定。', 'r');
      this._breachAsce(true);
      this.addAlert(0, 'P 空间回声：Moments 仍在追猎核心', 6);
    }
  }

  // ★ 带离判定：必须真的完成撤离倒计时，而不是“踩一下撤离圈就结算”。
  if (holderIsPlayer) {
    const ex = this._nearestExtract(p.body.position.x, p.body.position.z);
    if (ex && ex.active && ex.timer >= COMBAT.EXTRACT_TIME - 0.25) {
      const anchored = !!(a.anchored || holder.anchored);
      const reward = Math.round((cfg.reward || 50000) * (anchored ? 1 : (cfg.rawRewardMul || 0.15)));
      a.resolved = true;
      a.rawExtracted = !anchored;
      this._removeAsceFx(a);
      this._removeAsceHud();
      if (anchored) {
        holder.anchored = true;
        holder.rarity = 'INC';
        holder.valueMul = Math.max(holder.valueMul || 1, 1.25);
        this._log('Assee 核心已对消并带离：' + a.serial + '。资产完整，可在仓库中保留。', 'g');
        this.stats.asceExtracted = (this.stats.asceExtracted || 0) + 1;
      } else {
        // 未锚定核心仍是“活的 P 空间伤口”，撤离舱一关门就崩解，不能当资产带出。
        const inv = this.engine.app && this.engine.app.inventory;
        if (inv && holder) inv.destroyItem(holder.uid);
        this._log('未完成对消的核心在撤离舱内崩解。只有完成频谱对消的核心才能作为电子资产带出。', 'r');
        this.stats.asceLost = (this.stats.asceLost || 0) + 1;
      }
      if (this.engine.save && this.engine.save.data) {
        this.engine.save.data.credits = (this.engine.save.data.credits || 0) + reward;
      }
      return;
    }
  }

  // 吸引周围 AI：都想要这个容器，巡逻兵会向信标聚拢
  if (this.time > (a.nextAttract || 0)) {
    a.nextAttract = this.time + 3;
    const aim = holderIsPlayer
      ? { x: p.body.position.x, z: p.body.position.z }
      : (a.carriedByMoment && a.momentCarrier && a.momentCarrier.body)
        ? { x: a.momentCarrier.body.position.x, z: a.momentCarrier.body.position.z }
        : (a.carrierEnemy && a.carrierEnemy.body)
          ? { x: a.carrierEnemy.body.position.x, z: a.carrierEnemy.body.position.z }
          : (a.droppedAt ? { x: a.droppedAt.x, z: a.droppedAt.z } : { x: a.x, z: a.z });
    for (const e of this.enemies) {
      if (!e.alive || e.isMoment || e.isAlly || !e.body) continue;
      // 携带核心的人不被“核心信标”吸住，否则他会把自己的坐标当目标原地罚站。
      if (e === a.carrierEnemy) continue;
      const d = Math.hypot(e.body.position.x - aim.x, e.body.position.z - aim.z);
      if (d > (cfg.alertRadius || 120)) continue;
      if (e.state === 'patrol' || e.state === 'investigate') {
        e.state = 'investigate';
        e.targetPos = { x: aim.x, z: aim.z };
        e.awareness = Math.max(e.awareness || 0, 0.75);
      }
      e._asceAggro = true;
    }
  }

  // P 空间波动：容器周围周期性扩张波，Prazer 会恶心但获得短时体能增幅
  if (p && p.alive && this.time > (a.nextWave || 0)) {
    a.nextWave = this.time + 16;
    this._spawnPspaceWave(a.x, a.z, 1.0);
    this._pspacePulse(a.x, a.z, cfg.alertRadius || 120, '容器');
  }
  if (a.breached && this.time > (a.nextRiftWave || 0)) {
    a.nextRiftWave = this.time + 12;
    this._spawnPspaceWave(a.riftX, a.riftZ, 1.4);
    this._pspacePulse(a.riftX, a.riftZ, cfg.alertRadius || 120, '裂口');
  }

  // 失稳前 30 秒预警：语音 + 字幕，不再“突然就撕开”
  if (!a.breached && !a.anchored && isFinite(a.breachAt) && a.breachAt - this.time <= 30
      && a.breachAt - this.time > 0 && !a.warned30) {
    a.warned30 = true;
    const line = (cfg.warn30Lines && cfg.warn30Lines.length)
      ? cfg.warn30Lines[Math.floor(Math.random() * cfg.warn30Lines.length)]
      : 'P 空间结构正在失稳。三十秒内带离核心。';
    this.addAlert(0, 'P 空间结构即将撕裂：立刻带离核心', 8);
    this._log(line, 'r');
    this._spawnPspaceWave(a.x, a.z, 1.2);
  }

  // 超时：P 空间破坏，Moments『初等』抵达
  if (!a.breached && !a.anchored && this.time >= a.breachAt) {
    this._breachAsce();
  }

  // 核心持有者无论距离多远都会被 Cat Cat Catch 锁定；即使队伍还没完全出场，
  // 这里也会持续重试，避免“核心在手上但 Moments 原地聊天”。
  if (a.breached && holderIsPlayer && !this._momentHunt
      && p && p.alive && this.time > (a.momentProvokeAt || 0)) {
    this._momentCatCatch('核心在目标身上');
  }

  // 已破坏后：Moment 先警告；玩家持武器逼近/开镜超过数秒才转战斗
  if (a.breached && !this._momentAggro && p && p.alive) {
    let nearest = Infinity;
    for (const e of this.enemies) {
      if (!e.alive || !e.isMoment || !e.body) continue;
      nearest = Math.min(nearest, Math.hypot(e.body.position.x - p.body.position.x, e.body.position.z - p.body.position.z));
    }
    // ★ 警告阶段先给玩家反应时间：召唤后的 warnGrace 秒内，即使贴脸也只警告。
    //   旧版 nearest<4.5 直接仇恨，玩家蹲在容器边搜刮时 Moment 一落地就打，像没有警告。
    const _acfg = this.engine.content.get('asce', 'default') || {};
    const _grace = _acfg.warnGrace !== undefined ? _acfg.warnGrace : 8;
    const _prox = _acfg.proximityRange !== undefined ? _acfg.proximityRange : 2.8;
    const _armedLinger = _acfg.armedLinger !== undefined ? _acfg.armedLinger : 7;
    const warnElapsed = this.time - (this._momentWarnAt || this.time);
    if (warnElapsed > _grace && nearest < _prox) {
      this._momentProvoke('你进入了 Moment 的警戒圈');
    } else if (warnElapsed > _grace && nearest < 8 && p.activeWeapon && p.activeWeapon.def && !p.activeWeapon.def.melee) {
      if (!this._momentCloseSince) this._momentCloseSince = this.time;
      else if (this.time - this._momentCloseSince > _armedLinger) this._momentProvoke('持械在警告距离内停留过久');
    } else {
      this._momentCloseSince = 0;
    }
    // ★ 仅“开镜”不再自动视为挑衅：玩家可能只是观察。真正开火、持核心、
    //   贴脸或持械在警告区赖着不走才会升级。
    // 持有核心 / 在警告区赖着不走：警告时限一到立刻转入清除
    if (!this._momentHunt && holderIsPlayer && this.time > (a.momentProvokeAt || 0)) {
      this._momentCatCatch('核心在目标身上');
    }
    // ★ 不再因为“玩家是 Prazer 且在 30m 内”就自动进入 Cat Cat Catch。
    //   他们是有纪律的战术小队：先警告、先要容器，只有玩家持核心、主动攻击、
    //   使用 Prazing 或无视警告时限时才会转入清除。
  }

  // ★ Moments 的仇恨不是永久的：收起武器保持距离，或直接拉开到脱战距离，
  //   都会让小队回到“警戒/搜索容器”而不是无限追杀。
  if (a.breached && this._momentAggro && !this._momentHunt && p && p.alive && !holderIsPlayer) {
    const _deCfg = this.engine.content.get('asce', 'default') || {};
    const de = _deCfg.deescalate || {};
    let nearestMoment = Infinity;
    let recentMomentDamage = false;
    for (const e of this.enemies) {
      if (!e || !e.alive || !e.isMoment || !e.body) continue;
      nearestMoment = Math.min(nearestMoment, Math.hypot(e.body.position.x - p.body.position.x, e.body.position.z - p.body.position.z));
      if (e._lastDamageByPlayer && this.time - (e._lastDamageAt || 0) < 15) recentMomentDamage = true;
    }
    const wNow = p.activeWeapon;
    const stowed = !wNow || !wNow.def || wNow.def.melee || wNow.isFist || wNow.isMelee;
    if (!recentMomentDamage && stowed && nearestMoment > 6) {
      if (!this._momentStowSince) this._momentStowSince = this.time;
    } else {
      this._momentStowSince = 0;
    }
    if (!recentMomentDamage && nearestMoment > (de.breakDistance || 45)) {
      if (!this._momentFarSince) this._momentFarSince = this.time;
    } else {
      this._momentFarSince = 0;
    }
    const stowedLongEnough = this._momentStowSince && this.time - this._momentStowSince > (de.stowTime || 8);
    const farLongEnough = this._momentFarSince && this.time - this._momentFarSince > (de.breakTime || 12);
    if (stowedLongEnough || farLongEnough) {
      this._momentDeescalate(stowedLongEnough ? '目标收起武器并保持距离' : '目标脱离接触');
    }
  } else {
    this._momentStowSince = 0;
    this._momentFarSince = 0;
  }

  // ★ 战术小队电台：彼此报方向、距离与动作；不是只对玩家喊一句。
  if (a.breached && p && p.alive && this.time > (this._momentRadioAt || 0)) {
    const squad = this.enemies.filter(e => e && e.alive && e.isMoment && e.body);
    if (squad.length) {
      this._momentRadioAt = this.time + 9 + Math.random() * 7;
      this._momentRadio(a, squad);
    }
  }

  // Moment 辅助兵：同级侦察标记，被标记者会收到“位置暴露”警告
  if (a.breached && p && p.alive && this.time > (this._momentDroneAt || 0)) {
    const support = this.enemies.find(e => e.alive && e.isMoment && e.momentRole === 'scout_medic');
    if (support) {
      const d = Math.hypot(support.body.position.x - p.body.position.x, support.body.position.z - p.body.position.z);
      if (d < 90) {
        this._momentDroneAt = this.time + 8;
        this._markEntity(p, 8, 'moment_drone', 'moment');
        this.addAlert(1, '位置暴露：被 Moment 辅助无人机标记', 4);
      }
    }
  }

  // 小队战术：集火携带者、盾兵压线、携带员去找容器、全队共享最后已知位置
  if (a.breached && this.time > (a.momentTacticsAt || 0)) {
    a.momentTacticsAt = this.time + 0.5;
    this._momentTactics(a, holderIsPlayer);
  }
  // 狩猎本能不是永久全图透视：搜索 26 秒仍无接触就回到容器任务。
  if (this._momentHunting && !this._momentHunt && this.time - (this._momentHuntingAt || 0) > 26) {
    this._momentHuntingEnd();
  }

  // P 空间破坏后：先巨响/裂缝，几秒后 Moments 一个接一个从裂口出来
  if (a.breached && Array.isArray(a.momentQueue) && a.momentQueue.length && this.time >= (a.momentSpawnAt || 0)) {
    const id = a.momentQueue.shift();
    this._spawnMomentOne(a, id);
    a.momentSpawnAt = this.time + 0.85;
    this._playSFXAt('explosion', a.riftX, a.riftZ, { volume: 0.35, maxDist: 60 });
  }
  // 携带员真正“拿走”容器：到达容器/掉落核心后把核心转移到自己身上
  if (a.breached && !a.carried && !a.resolved && this.time > (a.nextCoreTry || 0)) {
    a.nextCoreTry = this.time + 0.5;
    this._momentTryTakeCore(a);
  }

  // 侦查/医疗兵的实体无人机：会标记、共享位置、投掷破片，也能被击落
  if (a.breached && this.time > (a.nextDroneAt || 0)) {
    a.nextDroneAt = this.time + 3;
    this._ensureMomentScoutDrone(a);
  }
  // P空间补给：缺弹/重伤的 Moments 会撕开小口子补给自己
  if (a.breached && this.time > (a.nextSupplyAt || 0)) {
    a.nextSupplyAt = this.time + 4;
    this._momentSupplyTick(a);
  }

  // Moments 战斗语音：不是只有一次警告
  if (a.breached && this._momentAggro && this.time > (a._momentVoiceAt || 0)) {
    a._momentVoiceAt = this.time + 35 + Math.random() * 20;
    const lines = cfg.momentCombatLines || [];
    if (lines.length) {
      const line = lines[Math.floor(Math.random() * lines.length)];
      // 敌方语音从空间/无线电传来，不写入玩家小队频道
      this._asceVoice('Moments『初等』', line, { pitch: 0.5, rate: 0.85, speak: true, subtitle: true });
    }
  }
}

// 从“随身容器”里找 Assee 核心；仓库/安全箱里的旧核心不算持有。
_findCarriedAsceCore(a, loose = false) {
  const inv = this.engine.app && this.engine.app.inventory;
  if (!inv) return null;
  for (const it of inv.items.values()) {
    if (!it || it.defId !== 'asce_core') continue;
    // 只认本局事件编号的核心：上一局带回来的、创造模式手搓的都不算。
    // loose=true 只在“容器已崩塌、又不是主动丢弃”的兜底路径使用。
    if (!loose && a && a.serial && it.serial !== a.serial) continue;
    if (this._isItemCarried(inv, it.uid)) return it;
  }
  return null;
}

// parentOf 是唯一归属真相源：沿父链回溯，只有 chest/bag/pocket/safe 与装备槽算“携带”。
_isItemCarried(inv, uid) {
  let cur = uid, guard = 0;
  while (cur && guard++ < 10) {
    const parent = inv.parentOf.get(cur);
    if (!parent) return false;
    if (parent.startsWith('c:')) {
      return ['chest', 'bag', 'pocket', 'safe'].includes(parent.slice(2));
    }
    if (parent.startsWith('eq:')) return true;
    if (parent.startsWith('inner:')) {
      cur = parent.slice(6);
      continue;
    }
    if (inv.items.has(parent)) {
      // 配件/插板/电池：继续沿宿主向上找
      cur = parent;
      continue;
    }
    return false;
  }
  return false;
}

// 尸体 Assee 核心的等级带：10^20 是设定里的“过强感召阈值”。
// 不超过阈值的核心统一落在 L1~L5，超过则为 INC（过强，普通 Prazer 不可能安全吸收）。
_aseBand(A) {
  const a = Number(A) || 0;
  if (a > 1e20) return 'INC';
  if (a >= 1e10) return 'L5';
  if (a >= 1e6) return 'L4';
  if (a >= 100) return 'L3';
  if (a >= 10) return 'L2';
  return 'L1';
}

// 点击尸体 Praze 栏：把核心**提取成一件真正的物品**，而不是立刻吸收。
// 物品等级（L1~L5/INC）由原主 Aselevel 决定；之后可在背包详情里选择吸收。
// 人类/等级不足仍会被拒绝；背包空间不足则原地保留。
_extractCorpseAssee(corpse) {
  const p = this.player;
  const core = corpse && corpse.prazeCore;
  if (!p || !p.alive || !core || core.taken) return { ok: false, reason: 'no_core' };
  if (!(p.charSpec && p.charSpec.prazer)) {
    this._rejectAssee('human', core);
    return { ok: false, reason: 'human' };
  }
  const myA = Number(p.aseLevel || (p.charSpec && p.charSpec.A) || 0);
  if (!(myA > core.A)) {
    this._rejectAssee('level', core);
    return { ok: false, reason: 'level', myA, coreA: core.A };
  }
  const d = Math.hypot(p.body.position.x - corpse.x, p.body.position.z - corpse.z);
  if (d > 6.5) return { ok: false, reason: 'far', text: '离尸体太远了。' };

  const inv = this.engine.app && this.engine.app.inventory;
  if (!inv) return { ok: false, reason: 'no_inventory' };
  const uid = inv.createItem('valuables', 'praze_core', { lockValue: true });
  if (!uid) return { ok: false, reason: 'create_failed' };
  const it = inv.items.get(uid);
  if (!it) return { ok: false, reason: 'create_failed' };
  // 物品等级就是用户说的“L”：使用核心自带 rarity，而不是固定 INC。
  it.rarity = core.band;
  it.aseA = core.A;
  it.aseBand = core.band;
  it.owner = core.owner;
  it.prazeCore = true;
  it.serial = 'PRZ-' + (100000 + Math.floor(Math.random() * 900000));
  it.anchored = false;
  it.cracked = true;
  it.valueMul = { L1: 1, L2: 2.2, L3: 5, L4: 12, L5: 30, INC: 80 }[core.band] || 1;
  let placed = false;
  for (const cName of ['chest', 'bag', 'pocket', 'safe']) {
    const r = inv.addToContainer(cName, uid);
    if (r && r.ok) { placed = true; break; }
  }
  if (!placed) {
    inv.destroyItem(uid);
    return { ok: false, reason: 'space', text: '背包/胸挂没有 2×2 空间，先腾位置。' };
  }
  core.taken = true;
  core.absorbed = true; // 兼容旧 UI 判断
  this._log('Assee 核心已封装为独立物品：' + core.band + ' 级。', 'g');
  this._log('提取 ' + core.owner + ' 的 Praze 核心：物品等级 ' + core.band + '，已放入背包。', 'g');
  if (this.engine.app && this.engine.app.bagUI && this.engine.app.bagUI.open) {
    try { this.engine.app.bagUI.refresh(); } catch (_) {}
  }
  return { ok: true, itemUid: uid, band: core.band };
}

// 兼容旧调用名；行为已经是“提取为物品”。
_absorbCorpseAssee(corpse) {
  return this._extractCorpseAssee(corpse);
}

// 从背包详情里吸收一件 Praze 核心物品：等级校验通过后消耗物品、提升耦合。
_absorbPrazeCoreItem(uid) {
  const p = this.player;
  const inv = this.engine.app && this.engine.app.inventory;
  const it = inv && inv.items.get(uid);
  if (!p || !p.alive || !it || !it.prazeCore) return { ok: false, reason: 'no_item' };
  if (!(p.charSpec && p.charSpec.prazer)) {
    this._rejectAssee('human', it);
    return { ok: false, reason: 'human' };
  }
  const myA = Number(p.aseLevel || (p.charSpec && p.charSpec.A) || 0);
  if (!(myA > (it.aseA || 0))) {
    this._rejectAssee('level', it);
    return { ok: false, reason: 'level' };
  }
  const A = Number(it.aseA) || 0;
  const owner = it.owner || '未知 Prazer';
  const band = it.aseBand || it.rarity || 'L1';
  const x = p.body.position.x, z = p.body.position.z;

  const gain = Math.max(4, Math.min(36, 4 + Math.log10(A + 1) * 9));
  p.maxCoupling = (p.maxCoupling || 100) + gain;
  p.coupling = p.maxCoupling;
  p.aseLevel = Math.max(myA, myA + Math.max(0.05, Math.log10(A + 1) * 0.06));
  p.aseAbsorbed = (p.aseAbsorbed || 0) + 1;
  p.status.addEffect('pspace_echo', 45, 1);
  p.status.addEffect('nausea', 25, 1);
  p._pspaceBoostUntil = this.time + 45;
  inv.destroyItem(uid);

  this._log('吸收 ' + owner + ' 的 Praze 核心物品：耦合上限 +' + Math.round(gain) + '，等级 A=' + this._fmtAseLevel(p.aseLevel), 'g');
  this._spawnPspaceWave(x, z, 1.35);
  this._pspacePulse(x, z, 55, '吸收核心');
  if (this.engine.cameraCtl) this.engine.cameraCtl.shake(0.35, 0.4);
  if (this.engine.app && this.engine.app.bagUI && this.engine.app.bagUI.open) {
    try { this.engine.app.bagUI.refresh(); } catch (_) {}
  }
  return { ok: true, gain, band };
}

_rejectAssee(kind, core) {
  const p = this.player;
  const x = p && p.body ? p.body.position.x : 0;
  const z = p && p.body ? p.body.position.z : 0;
  this._spawnPspaceWave(x, z, 0.7);
  if (this.engine.cameraCtl) this.engine.cameraCtl.shake(0.5, 0.35);
  this._playSFX('tinnitus', { volume: 0.45 });
  if (kind === 'human') {
    this._log('Kaprz,haispelo', 'r');
    if (this.engine.app && this.engine.app.bagUI && this.engine.app.bagUI._showKaprz) {
      this.engine.app.bagUI._showKaprz();
    }
  } else {
    const myA = this._fmtAseLevel(p && p.aseLevel ? p.aseLevel : 0);
    const coreA = this._fmtAseLevel(core ? (core.A !== undefined ? core.A : core.aseA) : 0);
    const text = '你的耦合等级 A=' + myA + ' 低于核心 A=' + coreA + '。核心拒绝被吸收。';
    this._log(text, 'r');
    if (this.engine.app && this.engine.app.bagUI && this.engine.app.bagUI._toast) {
      this.engine.app.bagUI._toast(text);
    }
  }
  return false;
}

_fmtAseLevel(A) {
  const a = Number(A) || 0;
  if (a >= 1e6) return a.toExponential(2).replace('e+', '×10^');
  if (a >= 1000) return Math.round(a).toString();
  if (a >= 10) return a.toFixed(1);
  return a.toFixed(2);
}

// ===================== Moments 侦查无人机（实体） =====================
_createMomentDroneMesh() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(0.62, 0.2, 0.62),
    new THREE.MeshStandardMaterial({ color: 0x2a1038, emissive: 0x5a1080, emissiveIntensity: 0.9, metalness: 0.7, roughness: 0.3 })
  );
  g.add(body);
  for (const [sx, sz] of [[-0.48, -0.48], [0.48, -0.48], [-0.48, 0.48], [0.48, 0.48]]) {
    const rotor = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.22, 0.03, 12),
      new THREE.MeshBasicMaterial({ color: 0xff70c0, transparent: true, opacity: 0.65, blending: THREE.AdditiveBlending })
    );
    rotor.position.set(sx, 0.08, sz);
    g.add(rotor);
  }
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.75, 0.92, 24),
    new THREE.MeshBasicMaterial({ color: 0xff3070, transparent: true, opacity: 0.55, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = -0.16;
  g.add(ring);
  const light = new THREE.PointLight(0xff3060, 2.4, 12, 2);
  light.position.y = 0.1;
  g.add(light);
  return g;
}

_ensureMomentScoutDrone(a) {
  if (!a || !a.breached) return null;
  if ((this.enemyDrones || []).some(d => d.alive)) return null;
  const scout = this.enemies.find(e => e && e.alive && e.isMoment && e.momentRole === 'scout_medic');
  if (!scout || !scout.body) return null;
  const cfg = this.engine.content.get('asce', 'default') || {};
  const def = cfg.scoutDrone || {};
  const mesh = this._createMomentDroneMesh();
  let sy = scout.body.position.y + 9;
  while (sy < 55 && this._droneBlocked(scout.body.position.x, sy, scout.body.position.z)) sy += 2;
  mesh.position.set(scout.body.position.x + 3, sy, scout.body.position.z + 3);
  this.engine.renderer.scene.add(mesh);
  const d = {
    owner: scout, mesh, alive: true,
    durability: def.durability || 70, maxDurability: def.durability || 70,
    markInterval: def.markInterval || 5,
    nadeInterval: def.nadeInterval || 13,
    markAt: this.time + 2,
    nadeAt: this.time + 8,
    nades: def.nades !== undefined ? def.nades : 2,
    orbit: Math.random() * Math.PI * 2,
    spawnT: this.time,
  };
  this.enemyDrones.push(d);
  this.addAlert(1, 'Moments 放出侦查无人机：它会标记并共享你的位置', 5);
  this._log('Moments 侦察无人机升空。实体目标，可击落。', 'r');
  if (this.player && this.player.charId === 'kate') {
    this._hint('你的直觉捕捉到一个微型无人机信号——它在高处。', 'y');
  }
  return d;
}

_updateMomentDrones(dt) {
  if (!this.enemyDrones || !this.enemyDrones.length) return;
  const p = this.player;
  const cfg = this.engine.content.get('asce', 'default') || {};
  for (let i = this.enemyDrones.length - 1; i >= 0; i--) {
    const d = this.enemyDrones[i];
    if (!d || !d.alive) { this.enemyDrones.splice(i, 1); continue; }
    if (this.asce && this.asce.resolved) { this._removeMomentDrone(d); this.enemyDrones.splice(i, 1); continue; }
    const owner = d.owner;
    const center = (p && p.alive && (this._momentHunt || this._momentAggro)) ? p : owner;
    if (!center || !center.body) { this._removeMomentDrone(d); this.enemyDrones.splice(i, 1); continue; }
    d.orbit += dt * 0.45;
    const radius = 10 + Math.sin(this.time * 0.4 + d.spawnT) * 2;
    const tx = center.body.position.x + Math.cos(d.orbit) * radius;
    const tz = center.body.position.z + Math.sin(d.orbit) * radius;
    const ty = center.body.position.y + 9 + Math.sin(this.time * 1.2 + d.spawnT) * 0.8;
    const k = Math.min(1, dt * 1.8);
    d.mesh.position.x += (tx - d.mesh.position.x) * k;
    d.mesh.position.y += (ty - d.mesh.position.y) * k;
    d.mesh.position.z += (tz - d.mesh.position.z) * k;
    d.mesh.rotation.y += dt * 1.8;

    if (owner && owner.alive && p && p.alive && this.time > d.markAt) {
      d.markAt = this.time + (d.markInterval || 5);
      // 无人机不能隔墙标人：从机腹向玩家胸口打一条遮挡射线
      const py = p.body.position.y + (p.body.halfH || 1.2) * 0.65;
      const ddx = p.body.position.x - d.mesh.position.x;
      const ddy = py - d.mesh.position.y;
      const ddz = p.body.position.z - d.mesh.position.z;
      const ddist = Math.hypot(ddx, ddy, ddz) || 1;
      const blocked = this.physics.raycast(
        d.mesh.position.x, d.mesh.position.y, d.mesh.position.z,
        ddx / ddist, ddy / ddist, ddz / ddist, ddist,
        body => body.userData && body.userData.type === 'obstacle'
      );
      if (blocked) continue;
      this._markEntity(p, 8, 'moment_drone', 'moment');
      this.addAlert(1, '位置暴露：被遡踪无人机标记', 4);
      // 队长的无人机同级标记：全队共享
      for (const e of this.enemies) {
        if (!e || !e.alive || !e.isMoment || !e.body) continue;
        e.awareness = Math.max(e.awareness || 0, 0.95);
      }
      if (!this._momentDroneVoiceAt || this.time > this._momentDroneVoiceAt + 18) {
        this._momentDroneVoiceAt = this.time;
      }
      // 凯特的直觉能持续“看到”无人机的大致方位；其他角色只能靠肉眼
      if (p.charId === 'kate' && this.time > (d.kateHintAt || 0)) {
        d.kateHintAt = this.time + 14;
        const dd = Math.round(Math.hypot(d.mesh.position.x - p.body.position.x, d.mesh.position.z - p.body.position.z));
        this._hint('直觉：无人机在你上方约 ' + dd + 'm 处盘旋。', 'y');
      }
    }
    // 无人机也会朝被标记的玩家丢破片
    if (owner && owner.alive && p && p.alive && this._momentAggro && d.nades > 0 && this.time > d.nadeAt) {
      const dist = Math.hypot(p.body.position.x - d.mesh.position.x, p.body.position.z - d.mesh.position.z);
      if (dist < 24) {
        d.nadeAt = this.time + (d.nadeInterval || 13);
        d.nades--;
        this._momentDroneDropNade(d, p);
      }
    }
    if (d.durability <= 0) {
      this._removeMomentDrone(d);
      this.enemyDrones.splice(i, 1);
    }
  }
}

_momentDroneDropNade(d, target) {
    // 未仇恨时无人机只做侦察标记，不投伤害性载荷。
    if (!this._momentAggro) return false;
  const def = this.engine.content.get('nade', 'frag');
  if (!def || !d || !d.mesh || !target || !target.body) return;
  const start = d.mesh.position.clone();
  const lead = 0.35;
  const tx = target.body.position.x + (target.body.velocity ? target.body.velocity.x * lead : 0) + (Math.random() - 0.5) * 1.8;
  const tz = target.body.position.z + (target.body.velocity ? target.body.velocity.z * lead : 0) + (Math.random() - 0.5) * 1.8;
  const G = 14.0;
  const dist = Math.hypot(tx - start.x, tz - start.z);
  const flight = Math.max(0.55, Math.min(1.5, dist / 24));
  const vy = (0.15 - start.y + 0.5 * G * flight * flight) / flight;
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.12, 8, 6),
    new THREE.MeshStandardMaterial({ color: def.color || 0x3a3a3a, roughness: 0.6, metalness: 0.3 })
  );
  mesh.position.copy(start);
  this.engine.renderer.scene.add(mesh);
  this.projectiles.push({
    owner: d.owner && d.owner.alive ? d.owner : null,
    mesh, pos: start.clone(),
    vel: new THREE.Vector3((tx - start.x) / flight, vy, (tz - start.z) / flight),
    fuse: def.trigger === 'timed' ? (def.fuse || 3) : 0.04,
    damage: def.damage || 0,
    radius: def.radius || 6,
    def, effect: def.effect || 'frag',
    trigger: def.trigger || 'timed',
    fragments: def.fragmentCount || 6,
    life: 8,
    name: this.engine.i18n.t(def.name),
    prev: start.clone(),
    startPos: start.clone(),
    bornAt: this.time,
    armed: true,
  });
  this._playSFXAt('switch', start.x, start.z, { volume: 0.4, maxDist: 35 });
}

_damageMomentDrone(d, energy) {
  if (!d || !d.alive) return;
  const dmg = Math.max(5, energy / 55);
  d.durability = Math.max(0, d.durability - dmg);
  if (d.mesh) {
    this._spawnSpark(d.mesh.position.x, d.mesh.position.z);
    this._spawnDamageNumber(d.mesh.position.x, d.mesh.position.z, Math.round(dmg), 'enemy');
  }
  if (d.durability <= 0) {
    this._log('Moments 侦察无人机被击落。', 'g');
    this._removeMomentDrone(d);
  }
}

_removeMomentDrone(d) {
  if (!d) return;
  d.alive = false;
  if (d.mesh) {
    if (d.mesh.parent) d.mesh.parent.remove(d.mesh);
    d.mesh.traverse(o => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        if (Array.isArray(o.material)) o.material.forEach(m => m && m.dispose && m.dispose());
        else if (o.material.dispose) o.material.dispose();
      }
    });
    d.mesh = null;
  }
}

// ===================== P空间补给口 =====================
_spawnMomentSupplyPortal(e) {
  if (!e || !e.body) return;
  const g = new THREE.Group();
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.95, 0.09, 8, 32),
    new THREE.MeshBasicMaterial({ color: 0xb060ff, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  ring.position.y = 1.2;
  g.add(ring);
  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(0.9, 32),
    new THREE.MeshBasicMaterial({ color: 0x401060, transparent: true, opacity: 0.55, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  disc.position.y = 1.2;
  g.add(disc);
  const light = new THREE.PointLight(0xb060ff, 3.0, 14, 2);
  light.position.y = 1.2;
  g.add(light);
  g.position.set(e.body.position.x, 0, e.body.position.z);
  this.engine.renderer.scene.add(g);
  this._momentPortals.push({ mesh: g, ring, disc, light, t: 0, dur: 2.4, owner: e });
  this._spawnPspaceWave(e.body.position.x, e.body.position.z, 0.8);
}

_updateMomentPortals(dt) {
  if (!this._momentPortals || !this._momentPortals.length) return;
  for (let i = this._momentPortals.length - 1; i >= 0; i--) {
    const m = this._momentPortals[i];
    m.t += dt;
    const u = Math.min(1, m.t / m.dur);
    m.mesh.scale.setScalar(0.6 + Math.sin(u * Math.PI) * 0.6);
    m.ring.rotation.z += dt * 2.2;
    m.disc.material.opacity = 0.35 + Math.sin(this.time * 9) * 0.15;
    if (m.light) m.light.intensity = 2.2 + Math.sin(this.time * 8) * 1.2;
    if (u >= 1) {
      if (m.mesh.parent) m.mesh.parent.remove(m.mesh);
      m.mesh.traverse(o => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) {
          if (Array.isArray(o.material)) o.material.forEach(x => x && x.dispose && x.dispose());
          else if (o.material.dispose) o.material.dispose();
        }
      });
      this._momentPortals.splice(i, 1);
    }
  }
}

_momentSupplyTick(a) {
  if (!a || !a.breached) return;
  const p = this.player;
  const moments = this.enemies.filter(e => e && e.alive && e.isMoment && e.body
    && (!e.status || !e.status.isDowned()));
  for (const e of moments) {
    if (e._supplyAt && this.time >= e._supplyAt) {
      e._supplyAt = 0;
      this._refillMomentFromPspace(e);
    }
    const w = e.weapon;
    const lowAmmo = !!(w && w.loaded && w.loaded.qty <= 0 && (w.reserve || 0) <= 0);
    const lowHp = !!(e.status && e.status.healthQuality < 45);
    if (!(lowAmmo || lowHp) || e._supplyAt || this.time < (e._nextSupplyAt || 0)) continue;
    // 玩家就在脸上时不会当着面慢悠悠开补给口
    if (p && p.alive && Math.hypot(p.body.position.x - e.body.position.x, p.body.position.z - e.body.position.z) < 12) continue;
    e._nextSupplyAt = this.time + 26;
    e._supplyAt = this.time + 2.2;
    this._spawnMomentSupplyPortal(e);
    const cfg = this.engine.content.get('asce', 'default') || {};
    const line = (cfg.supplyLines && cfg.supplyLines.length) ? cfg.supplyLines[Math.floor(Math.random() * cfg.supplyLines.length)] : 'P空间补给口已打开。';
    this._asceVoice('Moments『初等』', line, { pitch: 0.55, rate: 0.9, speak: true, subtitle: true });
    this._log('Moments 撕开了一个小型 P 空间补给口。', 'r');
  }
}

// ★ 非 Moments 阵营抢核心：检查核心落点附近是否有敌对 AI，谁先到谁拿。
//   拿走后核心跟随该 AI，HUD 会显示“某阵营已夺取”，击杀携带者才能抢回。
_tryFactionGrabAsce(a) {
  if (!a || a.resolved || a.carried || a.carriedByMoment || a.carrierEnemy) return false;
  let corePos = null;
  if (a.droppedAt) corePos = { x: a.droppedAt.x, z: a.droppedAt.z };
  else if (a.container && a.container.opened) corePos = { x: a.container.x, z: a.container.z };
  if (!corePos) return false;

  let best = null, bestD = 2.8;
  for (const e of (this.enemies || [])) {
    if (!e || !e.alive || !e.body || e.isMoment || e.isAlly) continue;
    if (e.trainingDummy || e.faction === 'training') continue;
    if (e.status && e.status.isDowned()) continue;
    if (!e.faction || e.faction === 'player') continue;
    const d = Math.hypot(e.body.position.x - corePos.x, e.body.position.z - corePos.z);
    if (d < bestD) { bestD = d; best = e; }
  }
  if (!best) return false;
  if (!this._consumeAsceCoreAt(a)) return false;

  a.carrierEnemy = best;
  a.carrierFaction = best.faction;
  a.carried = true;
  a.coreTaken = true;
  a.droppedAt = null;
  best._asceRunner = true;
  this._attachCoreGlow(best);
  if (!a.containerCollapsed) this._collapseAsceContainer(a);
  const factionName = best.spec ? this.engine.i18n.t(best.spec.name) : (best.faction || '敌对阵营');
  this.addAlert(0, 'Assee 核心被 ' + factionName + ' 夺取：击杀携带者夺回', 8);
  this._log(factionName + ' 抢走了 Assee 核心。它现在跟着那个人移动。', 'r');
  this._spawnPspaceWave(best.body.position.x, best.body.position.z, 0.9);
  if (this.engine.app && this.engine.app.bagUI && this.engine.app.bagUI.open) {
    try { this.engine.app.bagUI.refresh(); } catch (_) {}
  }
  return true;
}

// 从地面丢弃物或已打开的容器里移除核心实物；找不到返回 false。
_consumeAsceCoreAt(a) {
  if (!a) return false;
  const inv = this.engine.app && this.engine.app.inventory;
  const eatGrid = (grid) => {
    if (!grid || !inv) return false;
    for (const uid of Array.from(grid.items.keys())) {
      const it = inv.items.get(uid);
      if (it && it.defId === 'asce_core') { inv.destroyItem(uid); return true; }
    }
    return false;
  };
  if (a.droppedAt) {
    const gl = (this.groundLoots || []).find(g => g && g.isGround &&
      Math.hypot(g.x - a.droppedAt.x, g.z - a.droppedAt.z) < 1.6);
    if (!gl) return false;
    // grid 一旦存在就是权威数据源；loot 数组只是生成前的规格表，不能再拿它判断。
    if (gl.grid) return eatGrid(gl.grid);
    if (Array.isArray(gl.loot) && gl.loot.some(s => s && s.defId === 'asce_core')) {
      gl.loot = gl.loot.filter(s => !(s && s.defId === 'asce_core'));
      return true;
    }
    return false;
  }
  const c = a.container;
  if (!c || !c.opened) return false;
  if (c.grid) return eatGrid(c.grid);
  if (Array.isArray(c.loot) && c.loot.some(s => s && s.defId === 'asce_core')) {
    c.loot = c.loot.filter(s => !(s && s.defId === 'asce_core'));
    return true;
  }
  return false;
}

// Moments 携带员真正夺取核心：容器里还在就开容器拿，地上有就捡起来。
// 夺取后 a.carriedByMoment=true；携带员死亡时核心会掉在尸体旁，玩家可以抢回。
_momentTryTakeCore(a) {
  if (!a || a.carried || a.resolved) return false;
  const carrier = this.enemies.find(e => e && e.alive && e.isMoment && e.body
    && (e.momentRole === 'carrier' || e._momentRole === 'carrier' || e._actingCarrier));
  if (!carrier) return false;

  // 1) 地上的核心：携带员走到 droppedAt 附近
  if (a.droppedAt) {
    const d = Math.hypot(carrier.body.position.x - a.droppedAt.x, carrier.body.position.z - a.droppedAt.z);
    if (d < 3.0 && this._consumeAsceCoreAt(a)) {
      this._takeCoreByMoment(a, carrier, '从地面拾取');
      return true;
    }
  }

  // 2) 容器里的核心：携带员走到晶体旁边直接开容器取走
  const c = a.container;
  if (!c) return false;
  const dc = Math.hypot(carrier.body.position.x - c.x, carrier.body.position.z - c.z);
  if (dc < 3.2 && this._consumeAsceCoreAt(a)) {
    this._takeCoreByMoment(a, carrier, '从容器夺取');
    return true;
  }
  return false;
}

_takeCoreByMoment(a, carrier, how) {
  a.carriedByMoment = true;
  a.momentCarrier = carrier;
  a.carried = true;
  a.coreTaken = true;
  a.droppedAt = null;
  if (!a.containerCollapsed) this._collapseAsceContainer(a);
  this._spawnPspaceWave(carrier.body.position.x, carrier.body.position.z, 1.2);
  this.addAlert(0, 'Assee 核心被 Moments 夺取：' + (how || ''), 8);
  this._log('Moments 携带员已夺取 Assee 核心（' + (how || '') + '）。击杀他才能抢回。', 'r');
  this._momentCatCatch('核心被Moments夺取');
  // 给携带员加一个可见的紫色核心光晕
  this._attachCoreGlow(carrier);
  if (this.engine.app && this.engine.app.bagUI && this.engine.app.bagUI.open) {
    try { this.engine.app.bagUI.refresh(); } catch (_) {}
  }
}

_attachCoreGlow(carrier) {
  if (!carrier || !carrier.mesh) return;
  if (carrier._coreGlow) return;
  const glow = new THREE.Mesh(
    new THREE.SphereGeometry(0.22, 12, 10),
    new THREE.MeshBasicMaterial({ color: 0xc060ff, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  glow.position.set(0, 1.4, 0);
  carrier.mesh.add(glow);
  carrier._coreGlow = glow;
}

_momentStoleAsce(a) {
  if (!a || a.resolved) return;
  a.resolved = true;
  a.stolen = true;
  this._removeAsceFx(a);
  this.addAlert(0, 'Assee 核心被 Moments 带回了 P 空间', 10);
  this._log('Moments 携带员带着核心进入裂口。事件失败。', 'r');
}

// 非 Moments 阵营把核心带到地图边缘并坚持足够久：视为带离战区，事件失败。
_asceLostToFaction(enemy) {
  const a = this.asce;
  if (!a || a.resolved) return;
  a.resolved = true;
  a.stolen = true;
  a.stolenBy = enemy && enemy.faction ? enemy.faction : '敌方阵营';
  a.carrierEnemy = null;
  a.carrierFaction = null;
  a.carried = false;
  if (enemy) {
    enemy._asceRunner = false;
    if (enemy._coreGlow) {
      if (enemy._coreGlow.parent) enemy._coreGlow.parent.remove(enemy._coreGlow);
      if (enemy._coreGlow.geometry) enemy._coreGlow.geometry.dispose();
      if (enemy._coreGlow.material) enemy._coreGlow.material.dispose();
      enemy._coreGlow = null;
    }
  }
  this._removeAsceFx(a);
  this._removeAsceHud();
  const name = enemy && enemy.spec ? this.engine.i18n.t(enemy.spec.name) : a.stolenBy;
  this.addAlert(0, 'Assee 核心被 ' + name + ' 带离战区：事件失败', 10);
  this._log(name + ' 带着 Assee 核心撤出了战区。这次没抢到。', 'r');
}

_dropMomentCarriedCore(enemy) {
  const a = this.asce;
  if (!a || a.resolved) return;
  const isMoment = a.momentCarrier === enemy;
  const isFaction = a.carrierEnemy === enemy;
  if (!isMoment && !isFaction) return;
  if (isMoment) { a.carriedByMoment = false; a.momentCarrier = null; }
  if (isFaction) { a.carrierEnemy = null; a.carrierFaction = null; }
  a.carried = false;
  if (enemy) {
    enemy._asceRunner = false;
    enemy._asceEscapeGoal = null;
  }
  const x = enemy.body ? enemy.body.position.x : (enemy.mesh ? enemy.mesh.position.x : a.x);
  const z = enemy.body ? enemy.body.position.z : (enemy.mesh ? enemy.mesh.position.z : a.z);
  a.droppedAt = { x, z, serial: a.serial, anchored: !!a.anchored };
  if (enemy._coreGlow) {
    if (enemy._coreGlow.parent) enemy._coreGlow.parent.remove(enemy._coreGlow);
    if (enemy._coreGlow.geometry) enemy._coreGlow.geometry.dispose();
    if (enemy._coreGlow.material) enemy._coreGlow.material.dispose();
    enemy._coreGlow = null;
  }
  this._spawnGroundLoot(x, z, [{
    table: 'valuables', defId: 'asce_core',
    extras: { lockValue: true, serial: a.serial, anchored: !!a.anchored },
  }], isMoment ? 'Assee 核心（Moments 掉落）' : 'Assee 核心（阵营掉落）');
  if (isMoment) {
    this._log('Moments 携带员被击杀，核心掉在原地。', 'g');
    // ★ 携带员阵亡不等于任务放弃：由离核心最近的存活队员接替携带职责。
    const successors = this.enemies
      .filter(e => e && e.alive && e.isMoment && e.body && e !== enemy)
      .sort((u, v) => Math.hypot(u.body.position.x - x, u.body.position.z - z) -
        Math.hypot(v.body.position.x - x, v.body.position.z - z));
    const next = successors[0];
    if (next && next.momentRole !== 'carrier' && !next._actingCarrier) {
      // 不覆盖原职责：队长/盾兵/医疗兵仍然是原职责，只是临时兼任携带员。
      next._actingCarrier = true;
      this._log('Moments 由最近的队员接替携带员，继续争夺核心。', 'r');
    }
  } else {
    this._log('夺取核心的敌方携带者被击杀，核心掉在原地。', 'g');
  }
}

_refillMomentFromPspace(e) {
  if (!e || !e.alive) return;
  const w = e.weapon;
  if (w) {
    const ammoId = (w.def && w.def.ammoType) || '5.56';
    const cap = w.magCap || (w.loaded && w.loaded.queue ? w.loaded.queue.length : 0) || 30;
    // ★ 从 P 空间补充：AI 的 reserve 现在是从 lootInv 实时统计的 getter，
    //   不能直接赋值；改为把弹药实物塞回胸挂。
    if (typeof w.consumeReserve === 'function') {
      if (e.lootInv && w.def && w.def.ammoType !== '40mm') {
        const suppId = w.specialAmmoId || w.def.ammoType;
        const auid = e.lootInv.createItem('ammo', suppId, { qty: 90 });
        if (auid && !e.lootInv.addToContainer('chest', auid).ok) e.lootInv.destroyItem(auid);
      }
    } else {
      w.reserve = Math.max(w.reserve || 0, 180);
    }
    if (w.loaded) {
      w.loaded.queue = [];
      for (let i = 0; i < cap; i++) w.loaded.queue.push(ammoId);
      w.loaded.qty = cap;
      w.loaded.ammoType = ammoId;
    } else {
      w.loaded = { ammoType: ammoId, qty: cap, queue: [] };
      for (let i = 0; i < cap; i++) w.loaded.queue.push(ammoId);
    }
  }
  if (e.status) {
    e.status.blood = Math.min(e.status.maxBlood, e.status.blood + e.status.maxBlood * 0.25);
    for (const k in e.status.parts) {
      const part = e.status.parts[k];
      part.hp = Math.min(part.maxHp, part.hp + part.maxHp * 0.15);
    }
    e.status.updateOverallHealth();
  }
  // 顺手补 2 枚破片
  if (e.lootInv) {
    for (let i = 0; i < 2; i++) {
      const uid = e.lootInv.createItem('nade', 'frag');
      if (uid) {
        const r = e.lootInv.addToContainer('chest', uid);
        if (!r || !r.ok) e.lootInv.destroyItem(uid);
      }
    }
  }
  this._spawnPspaceWave(e.body.position.x, e.body.position.z, 0.9);
  this._log('Moments 从 P 空间补给口取回了弹药与药品。', 'y');
}

// 容器、锚定站、撕裂口的每帧动画
_animateAsceVisuals(a, dt) {
  const now = this.time;
  const g = a.container && a.container.mesh;
  if (g && g.userData) {
    const u = g.userData;
    g.position.y = Math.sin(now * 1.1) * 0.06;
    u.shell.rotation.y += dt * 0.32;
    u.shell.rotation.x = Math.sin(now * 0.7) * 0.16;
    u.core.rotation.y -= dt * 1.5;
    u.core.rotation.z += dt * 0.9;
    u.core.scale.setScalar(0.9 + Math.sin(now * 4.2) * 0.12);
    u.wire.rotation.copy(u.shell.rotation);
    u.shellMat.emissive.setHSL((now * 0.035) % 1, 0.85, 0.28);
    u.shellMat.emissiveIntensity = 0.9 + Math.sin(now * 3.1) * 0.35;
    for (const s of u.shards) {
      const d = s.userData;
      d.a += dt * d.sp;
      s.position.set(Math.cos(d.a) * d.r, d.y + Math.sin(now * 1.7 + d.a) * 0.22, Math.sin(d.a) * d.r);
      s.rotation.x += dt * d.sp * 2.2;
      s.rotation.y += dt * d.sp * 1.7;
      if (s.material) s.material.opacity = 0.55 + Math.sin(now * 2.4 + d.a) * 0.35;
    }
    for (let i = 0; i < u.rings.length; i++) {
      u.rings[i].rotation.z += dt * (i % 2 ? -0.35 : 0.55) * (i + 1);
      u.rings[i].material.opacity = 0.28 + Math.sin(now * 1.8 + i) * 0.16;
    }
    u.light.intensity = 3.2 + Math.sin(now * 3.6) * 1.4;
  }
  if (a.station && a.station.mesh) {
    const s = a.station;
    // ★ 阵体不能整体旋转：三根锚柱的世界坐标是固定的，旋转后“亮起的柱子”
    //   会和玩家实际要站的位置错位。晶体和底环各自转即可。
    s.mesh.rotation.y = 0;
    s.crystal.rotation.y -= dt * 1.2;
    s.crystal.position.y = 1.25 + Math.sin(now * 2.1) * 0.12;
    s.base.rotation.z += dt * 0.3;
    s.light.intensity = a.anchorStarted && !a.anchored ? 5.0 + Math.sin(now * 7) * 1.5 : 2.4;
    s.crystal.material.emissiveIntensity = 0.8 + Math.sin(now * 4.0) * 0.4;
    // 当前相位锚柱高亮：玩家不需要猜“下一根是哪根”。
    if (s.pylons) {
      const active = a.activePylon || 0;
      for (let i = 0; i < s.pylons.length; i++) {
        const tip = s.pylons[i].tip;
        if (!tip || !tip.material) continue;
        const on = i === active;
        tip.material.opacity = on ? 0.95 : 0.22;
        const sc = on ? 1.25 + Math.sin(now * 8) * 0.18 : 0.85;
        tip.scale.setScalar(sc);
        tip.material.color.setHex(on ? 0xd8f8ff : 0x2a6a88);
      }
    }
  }
  if (a.breachFx) {
    const b = a.breachFx.userData || {};
    a.breachFx.rotation.y += dt * 0.18;
    if (b.rings) for (let i = 0; i < b.rings.length; i++) {
      b.rings[i].rotation.z += dt * (0.4 + i * 0.25) * (i % 2 ? -1 : 1);
      b.rings[i].material.opacity = 0.35 + Math.sin(now * (2 + i) + i) * 0.25;
    }
    if (b.shell) {
      b.shell.rotation.y -= dt * 0.55;
      b.shell.rotation.z = Math.sin(now * 0.8) * 0.2;
      b.shell.material.opacity = 0.50 + Math.sin(now * 3.2) * 0.18;
    }
    if (b.shards) for (const s of b.shards) {
      const d = s.userData;
      d.a += dt * d.sp;
      s.position.set(Math.cos(d.a) * d.r, d.y + Math.sin(now * 1.3 + d.a) * d.dy, Math.sin(d.a) * d.r);
      s.rotation.x += dt * 1.5;
      s.rotation.y += dt * 1.1;
      if (s.material) s.material.opacity = 0.4 + Math.sin(now * 2.6 + d.a) * 0.35;
    }
    if (b.arcs) for (let i = 0; i < b.arcs.length; i++) {
      if (b.arcs[i].material) b.arcs[i].material.opacity = 0.18 + Math.abs(Math.sin(now * (2.2 + i * 0.3) + i)) * 0.65;
    }
    if (b.light) b.light.intensity = 5.0 + Math.sin(now * 5.0) * 3.0;
  }
}

// P 空间波动对范围内 Prazer 的统一结算：恶心 + 短时体能增幅 + 警告。
_pspacePulse(x, z, radius, sourceName) {
  const p = this.player;
  const d = p && p.body ? Math.hypot(p.body.position.x - x, p.body.position.z - z) : Infinity;
  const inRange = d < radius;
  if (inRange && p && p.alive && p.charSpec && p.charSpec.prazer) {
    p.status.addEffect('pspace_echo', 20, 1);
    p.status.addEffect('nausea', 12, 1);
    p._pspaceBoostUntil = this.time + 20;
    this._hint('P 空间波动冲击：恶心、耳鸣，但速度/操控/力量短时上升', 'r');
    this._playSFXAt('tinnitus', x, z, { volume: 0.35, maxDist: 45 });
  }
  // 附近的 Prazer 敌人同样被波动影响：它们也会恶心，但同样获得短时增幅
  for (const e of this.enemies) {
    if (!e.alive || !e.status || !e.spec || !e.spec.prazer || !e.body) continue;
    if (Math.hypot(e.body.position.x - x, e.body.position.z - z) > radius) continue;
    e.status.addEffect('nausea', 10, 1);
    e.status.addEffect('pspace_echo', 16, 1);
    e._pspaceBoostUntil = this.time + 16;
    if (e.isAlly) continue; // 队友也会恶心/增幅，但不该被波动改写战术状态
    // 波动会暴露位置：附近敌人被惊动，但不会凭空获得精确目标
    e.awareness = Math.max(e.awareness || 0, 0.55);
    if (e.state === 'patrol' || e.state === 'loot') {
      e.state = 'investigate';
      e.targetPos = { x, z };
    }
  }
  if (inRange && p && p.alive) {
    if (this.engine.cameraCtl && d < 45) this.engine.cameraCtl.shake(0.24, 0.3);
    this._log('P 空间波动：' + sourceName + '方向出现耦合能脉冲', 'y');
  }
  // Moments 能从 P 空间感知波动，但“容器/裂口的周期性脉冲”只是环境噪声：
  //   只有玩家主动使用 P-space 技能、核心被移动/对消这类主动事件才升级为猫抓。
  //   旧版连容器每 16 秒一次的被动脉冲都会触发 Cat Cat Catch，导致玩家没动手也被追杀。
  const activePspaceEvent = /技能|Prazer|核心|对消|吸收|丢弃|带走/.test(String(sourceName || ''));
  if (activePspaceEvent && this.asce && this.asce.breached && !this._momentHunt
      && this.time > (this._momentWarnAt || 0) + 8) {
    for (const e of this.enemies) {
      if (!e || !e.alive || !e.isMoment || !e.body) continue;
      if (Math.hypot(e.body.position.x - x, e.body.position.z - z) > radius * 0.75) continue;
      this._momentCatCatch('感知到P空间波动：' + sourceName);
      break;
    }
  } else if (this.asce && this.asce.breached) {
    // 环境脉冲只把他们推向大致方向，不锁定玩家
    for (const e of this.enemies) {
      if (!e || !e.alive || !e.isMoment || !e.body) continue;
      if (Math.hypot(e.body.position.x - x, e.body.position.z - z) > radius * 0.75) continue;
      e.awareness = Math.max(e.awareness || 0, 0.5);
      if (e.state === 'patrol' || e.state === 'rest') { e.state = 'investigate'; e.targetPos = { x, z }; }
    }
  }
}

_spawnPspaceWave(x, z, power = 1) {
  if (!this.engine || !this.engine.renderer) return;
  const geo = new THREE.RingGeometry(0.6, 0.82, 64);
  const mat = new THREE.MeshBasicMaterial({
    color: 0xc060ff, transparent: true, opacity: 0.55,
    side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, 0.08, z);
  this.engine.renderer.scene.add(mesh);
  this._pspaceWaves.push({ mesh, t: 0, dur: 1.6, maxR: 24 * power });
  // ★ 紫色声纹：P 空间波动必须进入声纹系统，否则玩家只能看到地面光圈，
  //   雷达上没有对应的紫色竖线。
  this.emitSound('pspace', Math.min(1, 0.7 + power * 0.3), 55 * power, x, z, 'pspace', 'pspace', {
    pspace: true, weapon: 'P空间波动', life: 1.6, maxLife: 1.6,
  });
}

// ★ P 空间破碎：空间像玻璃一样炸开，碎片沿球面飞散并逐渐熄灭。
//   只做表现，不参与伤害；真正的 3D 裂缝由 _buildPspaceRift 保留。
_spawnPspaceShatter(x, z) {
  const scene = this.engine && this.engine.renderer && this.engine.renderer.scene;
  if (!scene) return;
  const group = new THREE.Group();
  group.position.set(x, 1.2, z);
  const shards = [];
  const geo = new THREE.TetrahedronGeometry(0.24, 0);
  for (let i = 0; i < 30; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: i % 3 === 0 ? 0xe0b0ff : (i % 3 === 1 ? 0x9a5cff : 0x70e0ff),
      transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending,
      depthWrite: false, toneMapped: false,
    });
    const m = new THREE.Mesh(geo, mat);
    const a = Math.random() * Math.PI * 2;
    const el = Math.random() * Math.PI - Math.PI / 2;
    const speed = 5 + Math.random() * 16;
    m.userData.vel = new THREE.Vector3(
      Math.cos(a) * Math.cos(el) * speed,
      Math.sin(el) * speed + 2.5,
      Math.sin(a) * Math.cos(el) * speed
    );
    m.userData.spin = new THREE.Vector3(Math.random() * 4, Math.random() * 4, Math.random() * 4);
    m.position.set(Math.random() * 0.8, Math.random() * 2.4, Math.random() * 0.8);
    m.scale.setScalar(0.6 + Math.random() * 1.4);
    shards.push(m);
    group.add(m);
  }
  // 三道不规则的“空间裂纹”光带
  const cracks = [];
  for (let i = 0; i < 3; i++) {
    const pts = [];
    let px = 0, py = 1 + Math.random() * 4, pz = 0;
    for (let k = 0; k < 6; k++) {
      pts.push(new THREE.Vector3(px, py, pz));
      px += (Math.random() - 0.5) * 3.4;
      py += (Math.random() - 0.35) * 2.6;
      pz += (Math.random() - 0.5) * 3.4;
    }
    const line = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineBasicMaterial({ color: 0xd8a0ff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    cracks.push(line);
    group.add(line);
  }
  const light = new THREE.PointLight(0xc060ff, 18, 60, 2);
  light.position.y = 4;
  group.add(light);
  scene.add(group);
  this._pspaceShatters = this._pspaceShatters || [];
  this._pspaceShatters.push({ group, shards, cracks, light, t: 0, dur: 2.4 });
}

_updatePspaceShatter(dt) {
  if (!this._pspaceShatters || !this._pspaceShatters.length) return;
  for (let i = this._pspaceShatters.length - 1; i >= 0; i--) {
    const fx = this._pspaceShatters[i];
    fx.t += dt;
    const k = Math.min(1, fx.t / fx.dur);
    for (const sh of fx.shards) {
      sh.position.addScaledVector(sh.userData.vel, dt);
      sh.userData.vel.y -= 9.8 * dt;
      sh.rotation.x += sh.userData.spin.x * dt;
      sh.rotation.y += sh.userData.spin.y * dt;
      sh.material.opacity = Math.max(0, 0.95 * (1 - k * k));
    }
    for (const c of fx.cracks) c.material.opacity = Math.max(0, 0.9 * (1 - k));
    if (fx.light) fx.light.intensity = 18 * (1 - k);
    if (fx.t >= fx.dur) {
      if (fx.group.parent) fx.group.parent.remove(fx.group);
      fx.group.traverse(o => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) o.material.dispose();
      });
      this._pspaceShatters.splice(i, 1);
    }
  }
}

// 紫色空间闪光：只做视觉，不改变画面红/黑失血蒙版的语义。
_pspaceFlash() {
  const el = document.getElementById('fx-pspace');
  if (!el) return;
  el.classList.remove('on');
  // 强制重排以重启动画
  void el.offsetWidth;
  el.classList.add('on');
  clearTimeout(this._pspaceFlashTimer);
  this._pspaceFlashTimer = setTimeout(() => el.classList.remove('on'), 1600);
}

// Moments 从裂口“凝实”出场：旧版模型瞬间站满裂口，看起来像凭空弹出。
// 这里只做缩放与透明度过渡，不改碰撞体和 AI。
_beginMomentMaterialize(e) {
  if (!e || !e.mesh) return;
  e.mesh.scale.setScalar(0.04);
  e.mesh.traverse(o => {
    if (o.isMesh && o.material) {
      // 记录原透明度/混合状态，凝实完成后恢复（眼睛/发光件原本就是半透明）
      o.material.userData = o.material.userData || {};
      if (o.material.userData.__mo === undefined) {
        o.material.userData.__mo = o.material.opacity;
        o.material.userData.__mt = !!o.material.transparent;
      }
      o.material.transparent = true;
      o.material.opacity = 0;
    }
  });
  this._momentMaterialize = this._momentMaterialize || [];
  this._momentMaterialize.push({ e, t: 0, dur: 1.05 });
}

_updateMomentMaterialize(dt) {
  if (!this._momentMaterialize || !this._momentMaterialize.length) return;
  for (let i = this._momentMaterialize.length - 1; i >= 0; i--) {
    const m = this._momentMaterialize[i];
    m.t += dt;
    const k = Math.min(1, m.t / m.dur);
    const ease = 1 - Math.pow(1 - k, 3);
    if (m.e && m.e.mesh) {
      m.e.mesh.scale.setScalar(0.04 + 0.96 * ease);
      const op = Math.min(1, k * 1.7);
      m.e.mesh.traverse(o => {
        if (o.isMesh && o.material && o.material.transparent) {
          const base = (o.material.userData && o.material.userData.__mo !== undefined) ? o.material.userData.__mo : 1;
          o.material.opacity = base * op;
        }
      });
    }
    if (k >= 1) {
      if (m.e && m.e.mesh) {
        m.e.mesh.scale.setScalar(1);
        m.e.mesh.traverse(o => {
          if (o.isMesh && o.material && o.material.transparent) {
            const ud = o.material.userData || {};
            o.material.opacity = ud.__mo !== undefined ? ud.__mo : 1;
            o.material.transparent = ud.__mt !== undefined ? ud.__mt : false;
          }
        });
      }
      this._momentMaterialize.splice(i, 1);
    }
  }
}

_updatePspaceWaves(dt) {
  if (!this._pspaceWaves || !this._pspaceWaves.length) return;
  for (let i = this._pspaceWaves.length - 1; i >= 0; i--) {
    const w = this._pspaceWaves[i];
    w.t += dt;
    const u = Math.min(1, w.t / w.dur);
    const s = 1 + u * w.maxR;
    w.mesh.scale.set(s, s, 1);
    w.mesh.material.opacity = 0.55 * (1 - u);
    if (u >= 1) {
      this.engine.renderer.scene.remove(w.mesh);
      w.mesh.geometry.dispose();
      w.mesh.material.dispose();
      this._pspaceWaves.splice(i, 1);
    }
  }
}

// Assee 事件 HUD：倒计时 / 持有状态 / 锚定进度 / 锚定站距离。
// 旧版只有零散 alert，玩家不知道“还剩多久、该去哪”。
_ensureAsceHud() {
  if (this._asceHudEl && this._asceHudEl.isConnected) return this._asceHudEl;
  const el = document.createElement('div');
  el.id = 'asce-hud';
  el.style.cssText = 'position:fixed;left:50%;top:128px;transform:translateX(-50%);z-index:74;display:none;width:min(520px,92vw);padding:7px 12px 8px;border-radius:8px;background:linear-gradient(180deg,rgba(28,8,42,.94),rgba(10,6,20,.94));border:1px solid rgba(190,100,255,.55);box-shadow:0 0 22px rgba(150,60,255,.28);color:#eadcff;font-family:-apple-system,"PingFang SC",sans-serif;font-size:11px;line-height:1.45;pointer-events:none;text-shadow:0 1px 3px #000';
  document.body.appendChild(el);
  this._asceHudEl = el;
  return el;
}

_updateAsceHud(a, holder) {
  if (!a) return;
  if (this.time < (this._asceHudT || 0)) return;
  this._asceHudT = this.time + 0.25;
  const el = this._ensureAsceHud();
  const cfg = this.engine.content.get('asce', 'default') || {};
  const p = this.player;
  const anchored = !!(a.anchored || (holder && holder.anchored));
  const anchorTime = cfg.anchorTime || 90;
  const anchorPct = Math.min(100, Math.round(100 * (a.anchorT || 0) / anchorTime));
  const remain = isFinite(a.breachAt) ? Math.max(0, a.breachAt - this.time) : Infinity;
  // ★ 不再显示精确到秒的倒计时（旧版直接把 03:00 摆在玩家脸上，既出戏又剧透）。
  //   只给 P 空间结构的粗粒度阶段，让玩家靠声音、紫色波动和画面判断紧迫感。
  let breachPhase = '';
  if (!isFinite(remain)) breachPhase = '结构稳定';
  else if (remain > 60) breachPhase = '结构稳定';
  else if (remain > 30) breachPhase = '结构波动';
  else breachPhase = '失稳临界';

  let state, color = '#c9a8ff';
  if (a.carriedByMoment) { state = 'Moments 已夺取核心 · 击杀携带员可抢回'; color = '#ff5b5b'; }
  else if (a.carrierEnemy && a.carrierEnemy.alive) {
    const factionName = (a.carrierEnemy.spec && a.carrierEnemy.spec.name)
      ? this.engine.i18n.t(a.carrierEnemy.spec.name) : (a.carrierFaction || '敌方阵营');
    state = factionName + ' 已夺取核心 · 击杀夺回';
    color = '#ff5b5b';
  }
  else if (anchored) { state = '对消完成 · 带核心前往撤离点'; color = '#7dffb0'; }
  else if (holder) { state = '核心持有中 · 位置已暴露'; color = '#ffd36a'; }
  else if (a.breached) { state = 'P 空间已撕裂 · Moments 正在推进'; color = '#ff7b7b'; }
  else if (a.droppedAt && a.anchorStarted) { state = '核心在对消阵内 · 相位对消中'; color = '#60d0ff'; }
  else if (a.droppedAt) { state = '核心掉落 · 坐标锁定在丢弃点'; color = '#ffd36a'; }
  else { state = '容器裸露 · 无人持有'; color = '#c9a8ff'; }

  let stationLine = '';
  if (p && p.alive && a.station && !anchored && (holder || a.droppedAt)) {
    const d = Math.hypot(p.body.position.x - a.station.x, p.body.position.z - a.station.z);
    stationLine = ` · 对消阵 ${Math.round(d)}m`;
    if (d <= (cfg.anchorRadius || 5)) {
      const onPylon = this._ascePlayerOnActivePylon(a);
      const phase = Math.min(2, a.anchorPhase || 0);
      stationLine += onPylon
        ? ` · 相位 ${phase + 1}/3 对消中`
        : ` · 相位 ${phase + 1}/3 · 靠近亮起的锚柱`;
    }
  }

  let barColor = '#b060ff';
  let barPct = 0;
  let barLabel = '';
  if (anchored) { barColor = '#60e090'; barPct = 100; barLabel = '核心稳定'; }
  else if (a.anchorStarted && !anchored) { barColor = a.breached ? '#ffb060' : '#60d0ff'; barPct = anchorPct; barLabel = '频谱对消进度'; }
  else if (a.breached) { barColor = '#ff4a4a'; barPct = 100; barLabel = '撕裂'; }
  else if (isFinite(remain)) {
    // 只表达三个阶段，不做逐秒倒计时
    barColor = remain <= 30 ? '#ff4a4a' : (remain <= 60 ? '#b060ff' : '#7a5aa0');
    barPct = remain > 60 ? 34 : (remain > 30 ? 62 : 88);
    barLabel = 'P空间结构状态 · ' + breachPhase;
  }

  el.style.display = 'block';
  el.innerHTML =
    `<div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px">` +
      `<span style="font-weight:800;letter-spacing:1.4px;color:#d9b8ff">ASSEE · ${a.serial}</span>` +
      `<span style="color:${color};font-weight:700">${state}${stationLine}</span>` +
    `</div>` +
    `<div style="height:4px;margin-top:5px;border-radius:3px;background:rgba(255,255,255,.10);overflow:hidden">` +
      `<div style="height:100%;width:${barPct.toFixed(1)}%;background:${barColor};box-shadow:0 0 8px ${barColor};transition:width .2s"></div>` +
    `</div>` +
    `<div style="display:flex;justify-content:space-between;margin-top:3px;font-size:10px;color:#a890c8">` +
      `<span>${barLabel}</span>` +
      `<span>${isFinite(remain) && !a.breached && !anchored ? breachPhase : (a.breached ? 'Moments『初等』已入场' : '')}</span>` +
    `</div>`;
}

_removeAsceHud() {
  if (this._asceHudEl) {
    this._asceHudEl.remove();
    this._asceHudEl = null;
  }
}

// P 空间/Moments 的统一语音入口：屏幕字幕 + 浏览器 TTS。
// 不引入外部音频资源；语音生成失败时至少保留字幕，不影响玩法。
_asceVoice(name, text, opts = {}) {
  if (!text) return;
  const label = name || 'P空间';
  if (opts.subtitle !== false) {
    let el = this._asceVoiceEl;
    if (!el || !el.isConnected) {
      el = document.createElement('div');
      el.id = 'asce-speech';
      el.style.cssText = 'position:fixed;left:50%;bottom:196px;transform:translateX(-50%);z-index:73;display:none;pointer-events:none;max-width:min(620px,90vw);padding:6px 14px;border-radius:7px;background:rgba(20,4,30,.92);border:1px solid rgba(210,110,255,.55);color:#f0d8ff;font-size:12px;line-height:1.5;letter-spacing:.4px;text-align:center;text-shadow:0 1px 4px #000;box-shadow:0 0 18px rgba(160,60,255,.25)';
      document.body.appendChild(el);
      this._asceVoiceEl = el;
    }
    el.style.display = 'block';
    el.textContent = label + '：' + text;
    clearTimeout(this._asceVoiceTimer);
    this._asceVoiceTimer = setTimeout(() => {
      if (el) el.style.display = 'none';
    }, Math.max(2600, Math.min(6000, text.length * 120)));
  }

  // ★ 语音只给“必须让玩家听见”的短句（Moments 警告、开火宣告等）。
  //   普通 P 空间现象、锚定进度、拾取/吸收提示只走字幕或日志，避免持续念设定。
  if (opts.speak !== true) return;
  if (!this.engine.profile.get('audio.pspaceVoice', true)) return;
  if (typeof window === 'undefined' || !window.speechSynthesis || typeof SpeechSynthesisUtterance === 'undefined') return;
  try {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'zh-CN';
    u.rate = opts.rate !== undefined ? opts.rate : 0.94;
    u.pitch = opts.pitch !== undefined ? opts.pitch : 0.8;
    u.volume = opts.quiet ? 0.62 : 0.86;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(u);
  } catch (_) {}
}

// 核心被拿走后，容器晶体必须一起消失/崩塌；否则会出现“核心在身上，
// 原地还亮着同一颗晶体”的鬼影。只移除容器本体，保留锚定站和事件 HUD。
_collapseAsceContainer(a) {
  if (!a || a.containerCollapsed || !a.container) return;
  a.containerCollapsed = true;
  const c = a.container;
  if (c.mesh) {
    if (c.mesh.parent) c.mesh.parent.remove(c.mesh);
    c.mesh.traverse(o => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        if (Array.isArray(o.material)) o.material.forEach(m => m && m.dispose && m.dispose());
        else if (o.material.dispose) o.material.dispose();
      }
    });
    c.mesh = null;
  }
  if (c.body && this.physics) { try { this.physics.remove(c.body); } catch (_) {} c.body = null; }
  this.containers = (this.containers || []).filter(x => x !== c);
  this.pois = (this.pois || []).filter(p2 => !(Math.abs(p2.x - c.x) < 0.01 && Math.abs(p2.z - c.z) < 0.01 && p2.type === 'asce'));
  this._spawnPspaceWave(c.x, c.z, 1.0);
  this._log('Assee 容器失去核心，晶体结构崩塌。', 'y');
}

_removeAsceFx(a) {
  const scene = this.engine && this.engine.renderer && this.engine.renderer.scene;
  const disposeObj = (obj) => {
    if (!obj) return;
    if (obj.parent) obj.parent.remove(obj);
    obj.traverse(o => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        if (Array.isArray(o.material)) o.material.forEach(m => m && m.dispose && m.dispose());
        else if (o.material.dispose) o.material.dispose();
      }
    });
  };
  if (a && a.container) {
    const c = a.container;
    if (c.mesh) { disposeObj(c.mesh); c.mesh = null; }
    if (c.body && this.physics) { try { this.physics.remove(c.body); } catch (_) {} c.body = null; }
    this.containers = (this.containers || []).filter(x => x !== c);
    this.pois = (this.pois || []).filter(p2 => !(Math.abs(p2.x - c.x) < 0.01 && Math.abs(p2.z - c.z) < 0.01 && p2.type === 'asce'));
  }
  if (a && a.station && a.station.mesh) {
    disposeObj(a.station.mesh);
    a.station.mesh = null;
    this.pois = (this.pois || []).filter(p2 => !(Math.abs(p2.x - a.station.x) < 0.01 && Math.abs(p2.z - a.station.z) < 0.01 && p2.type === 'asce_station'));
  }
  if (a && a.breachFx) {
    disposeObj(a.breachFx);
    a.breachFx = null;
  }
  if (this._pspaceWaves && this._pspaceWaves.length) {
    for (const w of this._pspaceWaves) {
      if (w.mesh) disposeObj(w.mesh);
    }
    this._pspaceWaves.length = 0;
  }
  // ★ 破碎碎片与凝实动画也必须随事件清理，避免退出战局后残留 scene 节点。
  if (this._pspaceShatters && this._pspaceShatters.length) {
    for (const fx of this._pspaceShatters) disposeObj(fx.group);
    this._pspaceShatters.length = 0;
  }
  if (this._momentMaterialize) this._momentMaterialize.length = 0;
  if (a && a.momentCarrier && a.momentCarrier._coreGlow) {
    const g = a.momentCarrier._coreGlow;
    if (g.parent) g.parent.remove(g);
    if (g.geometry) g.geometry.dispose();
    if (g.material) g.material.dispose();
    a.momentCarrier._coreGlow = null;
  }
  if (this.enemyDrones && this.enemyDrones.length) {
    for (const d of this.enemyDrones) this._removeMomentDrone(d);
    this.enemyDrones.length = 0;
  }
  if (this._momentPortals && this._momentPortals.length) {
    for (const m of this._momentPortals) if (m.mesh) disposeObj(m.mesh);
    this._momentPortals.length = 0;
  }
  this._removeAsceHud();
  if (scene && this._asceVoiceEl) {
    this._asceVoiceEl.remove();
    this._asceVoiceEl = null;
  }
}

_forceMoments() {
  if (!this.asce) this._spawnAsce();
  const a = this.asce;
  if (!a) return false;
  if (a.breached) return true;
  a.breachAt = this.time;
  this._breachAsce(true);
  return true;
}

_breachAsce(forceAnchored = false) {
  const a = this.asce;
  if (!a || a.breached || (a.anchored && !forceAnchored)) return;
  a.breached = true;
  const cfg = this.engine.content.get('asce', 'default') || {};
  const lines = (cfg.breachLines && cfg.breachLines.length) ? cfg.breachLines : ['P 空间被撕开了。'];
  const line = lines[Math.floor(Math.random() * lines.length)];
  this.addAlert(0, line, 10);
  this._log('P 空间破坏：Moments『初等』正在从独立裂口进入战区', 'r');
  this.emitSound('malignant', 1.4, 220, a.riftX, a.riftZ, 'enemy', 'pspace', { weapon: 'P 空间破坏', pspace: true });
  // ★ 破碎过程：紫色闪屏 + 空间碎片爆发 + 低频巨响，然后再让 Moments 逐个凝实出场。
  this._pspaceFlash();
  this._playSFXAt('pspace_break', a.riftX, a.riftZ, { volume: 1.15, maxDist: 260 });
  this._spawnPspaceShatter(a.riftX, a.riftZ);
  if (this.player && this.player.alive) {
    const d = Math.hypot(this.player.body.position.x - a.riftX, this.player.body.position.z - a.riftZ);
    if (d < 80) this.engine.cameraCtl.shake(0.9, 0.6);
    if (this.player.charSpec && this.player.charSpec.prazer) {
      this.player.status.addEffect('nausea', 20, 2);
      this.player.status.addEffect('pspace_echo', 18, 1);
    }
  }
  // ★ 撕裂口与容器分离：Moments 从裂口出来，再推进到容器。
  //   旧版把裂缝直接放在容器脚下，6 个人贴脸刷出，没有任何反应时间。
  const g = this._buildPspaceRift(a.riftX, a.riftZ);
  this.engine.renderer.scene.add(g);
  a.breachFx = g;
  this.pois.push({ x: a.riftX, z: a.riftZ, type: 'asce_rift', color: '#ff4060' });
  this._spawnPspaceWave(a.riftX, a.riftZ, 1.8);

  const squadIds = cfg.momentSquad || ['moment_leader', 'moment_shield', 'moment_breacher', 'moment_assault', 'moment_carrier', 'moment_scout_medic'];
  a.momentQueue = squadIds.slice();
  a.momentSpawnAt = this.time + 4.0;
  a.momentProvokeAt = this.time + 6.0;
  a.momentEscalateAt = this.time + 25.0;
  a.nextRiftWave = this.time + 6.0;
  this._momentWarn([]);
  this._momentRadioAt = this.time + 6;
  // 距离提示：告诉玩家裂口在哪个方向，而不是只看到“位置暴露”
  if (this.player && this.player.alive) {
    const d = Math.round(Math.hypot(this.player.body.position.x - a.riftX, this.player.body.position.z - a.riftZ));
    this._log('撕裂口距你约 ' + d + ' m。Moments 会从那里推进。', 'r');
  }
}

// 真正的 P 空间撕裂：拉长的黑色裂缝 + 三层反向环 + 碎片 + 电弧线
_buildPspaceRift(x, z) {
  const g = new THREE.Group();
  const darkMat = new THREE.MeshBasicMaterial({
    color: 0x120018, transparent: true, opacity: 0.86, side: THREE.DoubleSide,
    depthWrite: false, blending: THREE.NormalBlending,
  });
  // 竖直、狭长的“伤口”本体
  const shell = new THREE.Mesh(new THREE.SphereGeometry(1.0, 24, 18), darkMat);
  shell.scale.set(0.55, 5.0, 2.6);
  shell.position.y = 4.2;
  g.add(shell);
  const rim = new THREE.Mesh(
    new THREE.SphereGeometry(1.06, 24, 18),
    new THREE.MeshBasicMaterial({ color: 0xc060ff, transparent: true, opacity: 0.35, wireframe: true, depthWrite: false, blending: THREE.AdditiveBlending })
  );
  rim.scale.copy(shell.scale);
  rim.position.copy(shell.position);
  g.add(rim);

  const rings = [];
  for (const [r1, r2, color, y, tilt] of [
    [1.8, 2.05, 0xc060ff, 0.15, 0],
    [2.6, 2.75, 0x60d0ff, 0.25, Math.PI / 2],
    [3.4, 3.5, 0xff5080, 0.35, Math.PI / 3],
  ]) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(r1, r2, 64),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending })
    );
    ring.rotation.x = -Math.PI / 2 + tilt * 0.15;
    ring.position.y = y;
    rings.push(ring);
    g.add(ring);
  }

  // 沿裂缝向上飞的碎片
  const shards = [];
  const shardGeo = new THREE.TetrahedronGeometry(0.16, 0);
  for (let i = 0; i < 16; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: i % 2 ? 0xc060ff : 0x70e0ff, transparent: true, opacity: 0.7,
      blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    });
    const s = new THREE.Mesh(shardGeo, mat);
    const a = Math.random() * Math.PI * 2;
    s.userData = { a, r: 0.8 + Math.random() * 2.8, y: 0.4 + Math.random() * 7.5, sp: (Math.random() - 0.5) * 1.2, dy: 0.4 + Math.random() * 1.2 };
    s.position.set(Math.cos(a) * s.userData.r, s.userData.y, Math.sin(a) * s.userData.r);
    shards.push(s);
    g.add(s);
  }

  // 电弧：从裂口中心向外甩出的折线
  const arcs = [];
  for (let i = 0; i < 7; i++) {
    const pts = [];
    const a0 = Math.random() * Math.PI * 2;
    let px = 0, py = 0.5 + Math.random() * 5.5, pz = 0;
    for (let k = 0; k < 5; k++) {
      pts.push(new THREE.Vector3(px, py, pz));
      px += Math.cos(a0 + k * 0.9) * (1.2 + Math.random() * 1.4);
      pz += Math.sin(a0 + k * 0.9) * (1.2 + Math.random() * 1.4);
      py += (Math.random() - 0.5) * 1.6;
    }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0xd080ff, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
    arcs.push(line);
    g.add(line);
  }

  const light = new THREE.PointLight(0xb040ff, 8.0, 46, 2);
  light.position.y = 3.0;
  g.add(light);
  g.position.set(x, 0, z);
  g.userData = { shell, rim, rings, shards, arcs, light };
  return g;
}

_spawnMomentOne(a, id) {
  if (!a) return null;
  const spec = this.engine.content.get('enemies', id);
  if (!spec) return null;
  const half = (this.mapSpec.size || 200) / 2 - 6;
  // ★ 从撕裂口出来，而不是容器脚下；找一圈没被墙占住的落点
  let x = a.riftX, z = a.riftZ;
  for (let i = 0; i < 8; i++) {
    const ang = Math.random() * Math.PI * 2;
    const r = 1.8 + Math.random() * 2.6;
    const tx = Math.max(-half, Math.min(half, a.riftX + Math.cos(ang) * r));
    const tz = Math.max(-half, Math.min(half, a.riftZ + Math.sin(ang) * r));
    if (this._pointBlocked(tx, 1.2, tz, 0.7)) continue;
    x = tx; z = tz; break;
  }
  this._spawnEnemy(spec, x, z, 1, {
    faction: 'moment', squad: 'moment', combatAI: true,
    // Moments 不按普通防区巡逻：他们的任务是容器，Cat Cat Catch 后可以跨图追
    homeX: a.riftX, homeZ: a.riftZ, patrolRadius: 9999,
  });
  const e = this.enemies[this.enemies.length - 1];
  if (!e) return null;
  // ★ 从裂口凝实：先出现一团紫色空间收缩，再展开成完整模型（不瞬间弹出来）
  this._beginMomentMaterialize(e);
  this._playSFXAt('pspace_pop', x, z, { volume: 0.5, maxDist: 55 });
  e.isMoment = true;
  e.passiveMoment = !this._momentAggro;
  e.state = this._momentAggro ? 'combat' : 'investigate';
  e.targetEntity = this._momentAggro ? this.player : null;
  if (this._momentHunt) {
    // Cat Cat Catch 期间后续出场的队员也直接进入狩猎状态
    e._catCatch = true;
    e._aiSpeedMul = Math.max(e._aiSpeedMul || 1, 1.14);
    e._aiAggroBonus = Math.max(e._aiAggroBonus || 0, 0.18);
    e.reactionTimer = 0.08;
  }
  // 被动阶段先向容器推进，而不是原地发呆
  e.targetPos = { x: a.x, z: a.z };
  e.awareness = 0.9;
  e._momentWarnAt = this.time;
  e._momentSpawnAt = this.time;
  e._momentRole = e.momentRole || spec.momentRole || 'assault';
  this._spawnPspaceWave(x, z, 0.7);
  e._momentRole = e.momentRole || spec.momentRole || 'assault';
  // ★ 单个队员出场不再各喊一句：六个人同时刷台词只会盖住枪声和警告。
  //   小队台词统一由 _momentWarn / _momentProvoke / _momentCatCatch 触发。
  return e;
}

_spawnMomentSquad(a) {
  const cfg = this.engine.content.get('asce', 'default') || {};
  const ids = cfg.momentSquad || ['moment_leader', 'moment_shield', 'moment_breacher', 'moment_assault', 'moment_carrier', 'moment_scout_medic'];
  const spawned = [];
  this._momentWarnAt = this.time;
  this._momentCloseSince = 0;
  for (const id of ids) {
    const e = this._spawnMomentOne(a, id);
    if (e) spawned.push(e);
  }
  if (spawned.length) this._momentWarn(spawned);
}

_momentWarn(squad) {
  if (this._momentWarned) return;
  this._momentWarned = true;
  this._momentAggro = false;
  this._momentWarnAt = this.time;
  const cfg = this.engine.content.get('asce', 'default') || {};
  const line = (cfg.warningLines && cfg.warningLines.length)
    ? cfg.warningLines[Math.floor(Math.random() * cfg.warningLines.length)]
    : 'Moments：离开容器。';
  this._asceVoice('Moments『初等』', String(line).replace(/^Moments：/, ''), { pitch: 0.55, rate: 0.9, speak: true, subtitle: false });
  this.addAlert(0, 'Moments『初等』已抵达：警告阶段，尚未锁定', 8);
  this._log('Moments『初等』已抵达，正在发出警告。', 'r');
  // ★ 未仇恨阶段不直接给全队“透视标记”；只有侦察无人机在视线内看到玩家时才标记。
  for (const e of (squad || [])) {
    e._momentWarnAt = this.time;
  }
}

_momentProvoke(reason) {
  if (this._momentAggro) return;
  this._momentAggro = true;
  this._momentStowSince = 0;
  this._momentFarSince = 0;
  for (const e of this.enemies) {
    if (!e || !e.alive || !e.isMoment) continue;
    e.passiveMoment = false;
    e.awareness = 1;
    e.targetEntity = this.player;
    e.state = 'combat';
    e.reactionTimer = 0.1;
    // 真正的战术小队不会一个个送：统一压上，但保留职责间距
    e._aiSpeedMul = Math.max(e._aiSpeedMul || 1, 1.08);
    if (e.spec && e.spec.ai) e._aiAggroBonus = Math.max(e._aiAggroBonus || 0, 0.12);
  }
  const line = (this.engine.content.get('asce', 'default') || {}).provokeLine || '警告无效。开火。';
  this._asceVoice('Moments『初等』', line, { pitch: 0.52, rate: 0.88, speak: true, subtitle: false });
  this.addAlert(0, 'Moments『初等』转入战斗状态', 6);
  this._log('Moments『初等』开始猎杀：' + (reason || '威胁判定'), 'r');
  this._momentLastAggroAt = this.time;
  if (this.asce) {
    this.asce.aggroAt = this.time;
    this.asce.momentEscalateAt = this.time + 9999;
  }
}

// ★ Moment 降级：收起武器/拉开距离后回到警告与容器任务。
//   这不是“永久和解”：再持械靠近、开火或拿核心会重新升级。
_momentDeescalate(reason) {
  if (!this._momentAggro || this._momentHunt) return false;
  const a = this.asce;
  if (!a || a.resolved) return false;
  const p = this.player;
  // 玩家还拿着核心时绝不降级：核心是 Moments 的第一目标。
  if (p && p.alive && this._findCarriedAsceCore(a)) return false;
  const cfg = this.engine.content.get('asce', 'default') || {};
  this._momentAggro = false;
  this._momentWarned = true;
  this._momentWarnAt = this.time;
  this._momentStowSince = 0;
  this._momentFarSince = 0;
  for (const e of this.enemies) {
    if (!e || !e.alive || !e.isMoment) continue;
    e.passiveMoment = true;
    e.targetEntity = null;
    e.awareness = Math.max(0.45, Math.min(0.7, e.awareness || 0.5));
    e.reactionTimer = 0.35;
    const dCore = e.body ? Math.hypot(e.body.position.x - a.x, e.body.position.z - a.z) : 99;
    e.state = dCore < 12 ? 'rest' : 'investigate';
    e.targetPos = { x: a.x, z: a.z };
  }
  a.aggroAt = 0;
  a.momentEscalateAt = this.time + 30;
  const lines = cfg.momentDeescalateLines || ['解除接触。回到警戒位置。'];
  const line = lines[Math.floor(Math.random() * lines.length)];
  this._asceVoice('Moments 队长', line, { pitch: 0.55, rate: 0.88, speak: true, subtitle: true });
  this.addAlert(1, 'Moments 暂时解除接触：他们回到容器警戒', 5);
  this._log('Moments 降级：' + (reason || '目标不再构成即时威胁'), 'y');
  return true;
}

// 战术电台：报方向/距离/职责，让 Moments 像一支会互相交流的小队。
_momentRadio(a, squad) {
  const p = this.player;
  if (!p || !p.alive || !squad || !squad.length) return;
  const cfg = this.engine.content.get('asce', 'default') || {};
  const templates = cfg.momentRadioLines || [];
  if (!templates.length) return;
  let cx = 0, cz = 0;
  for (const e of squad) { cx += e.body.position.x; cz += e.body.position.z; }
  cx /= squad.length; cz /= squad.length;
  const dx = p.body.position.x - cx;
  const dz = p.body.position.z - cz;
  const dist = Math.hypot(dx, dz);
  if (dist > 95) return;
  const dir = Math.abs(dx) >= Math.abs(dz) ? (dx >= 0 ? '东' : '西') : (dz >= 0 ? '南' : '北');
  const distWord = dist < 12 ? '很近' : (dist < 32 ? '中距离' : '远处');
  const speaker = squad[Math.floor(Math.random() * squad.length)];
  const role = speaker.momentRole || 'assault';
  const roleName = ({ leader: '队长', shield: '盾兵', breacher: '破障手', assault: '突击手', carrier: '携带员', scout_medic: '侦察兵' })[role] || '队员';
  const line = templates[Math.floor(Math.random() * templates.length)]
    .replace(/\{role\}/g, roleName)
    .replace(/\{dir\}/g, dir)
    .replace(/\{dist\}/g, distWord);
  this._asceVoice('Moments · ' + roleName, line, { pitch: role === 'leader' ? 0.5 : 0.58, rate: 0.9, speak: true, subtitle: true });
}

// Cat Cat Catch：Moments 的狩猎本能状态。
// 触发源：声音、附近的 Prazer、P空间波动、容器状态改变。
// 一旦进入，全队共享被标记目标的位置，移速/侵略性/射击稳定性上升；
// 目标（若是 Prazer）会收到“位置暴露：被遡踪”的警告。
_momentHuntingStart(reason, x, z) {
  if (this._momentHunt) return false;
  const squad = this.enemies.filter(e => e && e.alive && e.isMoment && e.body);
  if (!squad.length) return false;
  const fresh = !this._momentHunting;
  this._momentHunting = true;
  this._momentHuntingAt = this.time;
  this._momentHuntingReason = reason || '';
  if (x !== undefined && z !== undefined) this._momentLastKnown = { x, z };
  for (const e of squad) {
    e._momentHunting = true;
    e.awareness = 1;
    e._aiSpeedMul = Math.max(e._aiSpeedMul || 1, 1.06);
    if (e.state !== 'combat') {
      e.state = 'investigate';
      if (this._momentLastKnown) e.targetPos = { x: this._momentLastKnown.x, z: this._momentLastKnown.z };
    }
  }
  if (fresh) {
    const cfg = this.engine.content.get('asce', 'default') || {};
    this._asceVoice('Moments『初等』', '目标失去目视。展开搜索，听声音。', { pitch: 0.5, rate: 0.85, speak: true, subtitle: true });
    this._log('Moments 进入狩猎本能：失去视野，听觉与搜索范围提升。', 'r');
    // 这一段只给玩家一个“他们在找你”的模糊提示，不暴露精确位置。
    if (this.player && this.player.alive) {
      const best = squad.reduce((m, e) => Math.min(m, Math.hypot(
        e.body.position.x - this.player.body.position.x,
        e.body.position.z - this.player.body.position.z)), Infinity);
      if (best < 65) this.addAlert(1, 'Moments 正在搜索：保持安静或换位', 5);
    }
  }
  return true;
}

_momentHuntingEnd() {
  if (!this._momentHunting) return;
  this._momentHunting = false;
  this._momentHuntingAt = 0;
  const a = this.asce;
  for (const e of this.enemies) {
    if (!e || !e.isMoment) continue;
    e._momentHunting = false;
    e._aiSpeedMul = 1;
    if (e.state === 'investigate') {
      if (a && a.carriedByMoment && a.momentCarrier && a.momentCarrier.body) {
        e.targetPos = { x: a.momentCarrier.body.position.x, z: a.momentCarrier.body.position.z };
      } else if (a) {
        e.targetPos = { x: a.x, z: a.z };
      }
    }
  }
  this._log('Moments 搜索无果，回到容器任务。', 'y');
}

_momentCatCatch(reason, x, z) {
  const a = this.asce;
  if (!a || !a.breached || a.resolved) return false;
  const squad = this.enemies.filter(e => e && e.alive && e.isMoment && e.body);
  if (!squad.length) return false;
  // 已经在猫抓状态：目标由 _momentTactics 每 0.5s 刷新，这里直接返回，避免每帧全队遍历
  if (this._momentHunt) return true;
  const p = this.player;
  const first = true;
  this._momentHunt = true;
  this._momentHuntAt = this.time;
  this._momentHuntReason = reason || '';
  this._momentHunting = false;
  this._momentAggro = true;

  for (const e of squad) {
    e.passiveMoment = false;
    e._catCatch = true;
    e.awareness = 1;
    e.reactionTimer = Math.min(e.reactionTimer || 0.2, 0.08);
    e._aiSpeedMul = Math.max(e._aiSpeedMul || 1, 1.14);
    e._aiAggroBonus = Math.max(e._aiAggroBonus || 0, 0.18);
    if (p && p.alive) {
      e.targetEntity = p;
      e.targetPos = { x: p.body.position.x, z: p.body.position.z };
      e.state = 'combat';
    } else if (x !== undefined && z !== undefined) {
      e.targetPos = { x, z };
      e.state = 'investigate';
    }
  }
  if (first) {
    const cfg = this.engine.content.get('asce', 'default') || {};
    // 只有 Prazer 能感知到这条“恰好被感知到”的追踪警告
    if (p && p.alive && p.charSpec && p.charSpec.prazer) {
      this.addAlert(0, cfg.trackedWarning || '位置暴露：被遡踪', 8);
      if (this.engine.cameraCtl) this.engine.cameraCtl.shake(0.28, 0.35);
    }
    const lines = cfg.catCatchLines || ['Cat Cat Catch.'];
    const line = lines[Math.floor(Math.random() * lines.length)];
    this._asceVoice('Moments『初等』', line, { pitch: 0.48, rate: 0.82, speak: true, subtitle: false });
    this._log('Moments 进入 Cat Cat Catch：' + (reason || '感知到目标'), 'r');
    if (p && p.alive && p.charSpec && p.charSpec.prazer) {
      this._hint('你的耦合能突然绷紧——他们锁定了你。', 'r');
    }
  } else if (p && p.alive) {
    // 已经处于猫抓状态：刷新目标，不再重复播报
    for (const e of squad) {
      e.targetEntity = p;
      e.targetPos = { x: p.body.position.x, z: p.body.position.z };
    }
  }
  return true;
}

// Moments 的小队战术：不是“各打各的”，而是由队长/侦察共享目标、
// 盾兵压线、携带员去抢容器。只写入 AI 的目标与状态，不直接改速度/位置。
_momentTactics(a, holderIsPlayer) {
  if (!a || !a.breached) return;
  const p = this.player;
  const squad = this.enemies.filter(e => e && e.alive && e.isMoment && e.body);
  if (!squad.length) return;
  let leader = null, shield = null;
  for (const e of squad) {
    if (e.momentRole === 'leader' && !leader) leader = e;
    if (e.momentRole === 'shield' && !shield) shield = e;
  }
  // ★ 狩猎本能阶段：全队只知道最后目击点，不会凭空透视玩家。
  if (this._momentHunting && !this._momentAggro) {
    const last = this._momentLastKnown || { x: a.x, z: a.z };
    for (const e of squad) {
      if (e.state === 'combat') continue;
      e.state = 'investigate';
      e.targetPos = { x: last.x + (e.momentRole === 'shield' ? 2.5 : 0), z: last.z };
      e.awareness = Math.max(e.awareness || 0, 0.95);
      e._aiSpeedMul = Math.max(e._aiSpeedMul || 1, 1.06);
    }
    return;
  }
  if (this._momentAggro) {
    // 目标共享：所有成员都知道携带者/玩家的最后位置，不会因为一面墙就失忆。
    // 4 秒一次共享标记，而不是每 0.5 秒一次，避免变成全队透视。
    if (p && p.alive) {
      if (!a.nextSquadMark || this.time > a.nextSquadMark) {
        a.nextSquadMark = this.time + 4;
        this._markEntity(p, 7, 'moment_squad', 'moment');
      }
      for (const e of squad) {
        if (this._momentHunt || !e.targetEntity) e.targetEntity = p;
        e.awareness = Math.max(e.awareness || 0, 0.92);
        if ((e.state === 'investigate' || e.state === 'patrol') && p.body) {
          e.state = 'combat';
          e.targetPos = { x: p.body.position.x, z: p.body.position.z };
        }
      }
    }
    // 盾兵站在队长与玩家之间，吸收正面火力
    if (shield && leader && p && p.alive) {
      const dx = p.body.position.x - leader.body.position.x;
      const dz = p.body.position.z - leader.body.position.z;
      const len = Math.hypot(dx, dz) || 1;
      shield._momentFormation = {
        x: leader.body.position.x + dx / len * 3.2,
        z: leader.body.position.z + dz / len * 3.2,
      };
    } else if (shield) {
      shield._momentFormation = null;
    }
    // 携带员：容器没被拿走时优先冲向容器；被拿走后吊在火力圈外等机会
    const carrier = squad.find(e => e.momentRole === 'carrier' || e._actingCarrier);
    if (carrier) {
      if (!a.carried) {
        const corePoint = a.droppedAt || { x: a.x, z: a.z };
        if (carrier.state === 'investigate' || carrier.state === 'patrol' || carrier.state === 'combat') {
          carrier.targetPos = { x: corePoint.x, z: corePoint.z };
          if (carrier.state !== 'combat') carrier.state = 'investigate';
        }
      } else {
        carrier._momentCarrierGoal = holderIsPlayer ? 'player' : 'container';
      }
    }
  } else {
    // 警告阶段：全队向容器推进，但保持被动，不先开火。
    // 抵达容器且附近没有目标时进入“休息/蹲守”状态：蹲下、扫描、补弹。
    for (const e of squad) {
      // 未仇恨阶段不锁定玩家；只以容器/最后位置为调查点。
      e.targetEntity = null;
      if (!e.targetPos) e.targetPos = { x: a.x, z: a.z };
      if (e.state === 'patrol') e.state = 'investigate';
      const dCore = Math.hypot(e.body.position.x - a.x, e.body.position.z - a.z);
      if (dCore < 5.0 && e.state !== 'rest' && e.state !== 'combat' && !this._momentHunting) {
        e.state = 'rest';
        e.stateT = 0;
      }
    }
  }
}

// ★ Moments 的休息状态：不是“站着发呆”，而是蹲守容器、缓慢扫视、补弹。
//   不主动开火；玩家进入近距离/持械逼近仍由 _updateAsce 的警告逻辑升级。
_momentRest(world, enemy, dt) {
  enemy.stateT += dt;
  enemy.isCrouching = true;
  enemy.body.height = 1.6; enemy.body.halfH = 0.8;
  enemy.body.velocity.x *= 0.82;
  enemy.body.velocity.z *= 0.82;
  const base = enemy._restAngle !== undefined ? enemy._restAngle : (enemy.angle || 0);
  if (enemy._restAngle === undefined) enemy._restAngle = base;
  enemy.angle = base + Math.sin(world.time * 0.6 + (enemy.body.position.x || 0)) * 0.5;
  // 补弹：休息状态也有换弹时间，不能无限火力
  const w = enemy.weapon;
  if (w && w.loaded && w.loaded.qty < (w.magCap || 0) * 0.6 && (w.reserve || 0) > 0) {
    enemy._reloadTimer = (enemy._reloadTimer || 0) - dt;
    if (enemy._reloadTimer <= 0) {
      const need = (w.magCap || 0) - w.loaded.qty;
      const take = Math.min(need, w.reserve);
      if (w.loaded.queue) {
        const fillId = w.specialAmmoId || (w.def && w.def.ammoType);
        for (let i = 0; i < take; i++) w.loaded.queue.push(fillId);
        w.loaded.qty = w.loaded.queue.length;
      } else {
        w.loaded.qty += take;
      }
      if (typeof w.consumeReserve === 'function') w.consumeReserve(take);
      else w.reserve -= take;
      if (w.item && w.item.attachments && w.item.attachments.mag && w._inv && w._inv._syncMagLoaded) {
        w._inv._syncMagLoaded(w.item, w.item.attachments.mag);
      }
      enemy._reloadTimer = 2.4;
    }
  }
  const p = world.player;
  if (p && p.alive && p.body) {
    const d = Math.hypot(p.body.position.x - enemy.body.position.x, p.body.position.z - enemy.body.position.z);
    if (d < 12) {
      enemy.isCrouching = false;
      enemy.body.height = 2.4; enemy.body.halfH = 1.2;
      enemy.state = 'investigate';
      enemy.stateT = 0;
      enemy.targetPos = { x: p.body.position.x, z: p.body.position.z };
    }
  }
}


_spawnGroundLoot(x, z, lootArray, label) {
  const mesh = new THREE.Group();
  const boxMat = new THREE.MeshStandardMaterial({ color: 0xaa7744, roughness: 0.7, metalness: 0.2 });
  const box = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.5, 1.0), boxMat);
  box.position.y = 0.25;
  mesh.add(box);
  const markerMat = new THREE.MeshBasicMaterial({ color: 0xffcc33, transparent: true, opacity: 0.65, side: THREE.DoubleSide });
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.1, 1.35, 24), markerMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.03;
  mesh.add(ring);
  mesh.position.x = x;
  mesh.position.z = z;
  this.engine.renderer.scene.add(mesh);

  const loot = {
  x, z, mesh,
  opened: false,
  loot: lootArray || [],
  revealed: [],
  searched: true,
  isGround: true,
  label: label || '地面物品',
  grid: null // 预留
};
  this.groundLoots.push(loot);
  const poi = { x, z, type: 'container', color: '#ffcc33' };
  loot._poi = poi;
  this.pois.push(poi);
  return loot;
}

// ★ 地面丢弃物被拿空后，木箱/光圈不能继续留在地上当“幽灵盒子”。
//   这里只处理玩家丢下的地面物品；尸体和普通容器不在此列。
_pruneGroundLoot(){
  for (let i = this.groundLoots.length - 1; i >= 0; i--) {
    const c = this.groundLoots[i];
    if (!c || c.isCorpse || !c.opened || !c.grid) continue;
    if (c.grid.items.size > 0) continue;
    c._empty = true;
    if (c.mesh) this.engine.renderer.scene.remove(c.mesh);
    if (c._poi) {
      const pi = this.pois.indexOf(c._poi);
      if (pi >= 0) this.pois.splice(pi, 1);
    }
    this.groundLoots.splice(i, 1);
  }
}

_dropItemToGround(uid) {
  const inv = this.engine.app ? this.engine.app.inventory : null;
  if (!inv) return false;
  const item = inv.items.get(uid);
  if (!item) return false;
  const wasAsceCore = item.defId === 'asce_core';
  const parent = inv.parentOf.get(uid);
  let cName = null;
  let eqSlot = null;
  let nestedParent = false;
  if (parent && parent.startsWith('c:')) cName = parent.slice(2);
  else if (parent && parent.startsWith('eq:')) eqSlot = parent.slice(3);
  else if (parent && parent.startsWith('inner:')) nestedParent = true;
  else if (parent && inv.items.has(parent)) nestedParent = true;
  else return false;
  if (cName === 'stash' || cName === 'safe') {
    this._log('仓库/安全箱物品无法直接丢弃', 'y');
    return false;
  }

  const p = this.player;
  if (!p) return false;
  const dropDist = 1.8;
  const angle = p.angle || 0;
  // 相机 yaw 的 forward = (sin, -cos)，丢弃物应落在面前而不是侧面
  const dropX = p.body.position.x + Math.sin(angle) * dropDist;
  const dropZ = p.body.position.z - Math.cos(angle) * dropDist;

  const makeSpec = (it) => ({
    table: it.table,
    defId: it.defId,
    qty: it.qty,
    dur: it.dur,
    rarity: it.rarity,
    loaded: it.loaded ? { ammoType: it.loaded.ammoType, qty: it.loaded.qty } : null,
    loadedQueue: it.loaded && it.loaded.queue ? [...it.loaded.queue] : undefined,
    attachments: it.attachments || undefined,
    extras: {
      lockValue: true,
      valueMul: it.valueMul,
      damaged: !!it.damaged,
      empSurge: it.empSurge || 0,
      empHardenedHit: it.empHardenedHit === true,
      // Assee 核心的编号/锚定状态必须跟随掉落物，否则丢下再捡会变成“无编号核心”
      serial: it.serial,
      valueMul: it.valueMul,
      anchored: it.anchored === true,
      aseA: it.aseA,
      aseBand: it.aseBand,
      owner: it.owner,
      prazeCore: it.prazeCore === true,
      cracked: it.cracked === true,
      overStrong: it.overStrong === true,
    },
  });
  const spec = makeSpec(item);
  // ★ 枪械配件：地面掉落物不能复制 UID（源物品会随武器一起销毁），
  //   改为把每个配件作为独立物品一起掉在地上，玩家可重新安装。
  const attachSpecs = [];
  if (item.table === 'weapons' && item.attachments) {
    for (const slot in item.attachments) {
      const aUid = item.attachments[slot];
      if (!aUid) continue;
      const aItem = inv.items.get(aUid);
      if (aItem) attachSpecs.push({ table: 'attach', defId: aItem.defId, qty: 1 });
    }
    spec.attachments = undefined;
  }
  // ★ 护甲内嵌插板同理：作为独立物品掉落，避免随宿主一起被 destroyItem 吞掉
  if (item.subSlots) {
    for (const subSlot in item.subSlots) {
      const sUid = item.subSlots[subSlot];
      if (!sUid) continue;
      const sItem = inv.items.get(sUid);
      if (sItem) attachSpecs.push({ table: sItem.table, defId: sItem.defId, qty: 1 });
    }
    spec.subSlots = undefined;
  }
  // 背包/胸挂里的东西一起掉出来，不能让 destroyItem 把它们吞掉
  const childSpecs = [];
  if (item.innerGrid) {
    for (const childUid of Array.from(item.innerGrid.items.keys())) {
      const child = inv.items.get(childUid);
      if (child) childSpecs.push(makeSpec(child));
    }
  }

  if (eqSlot) inv.unequip(eqSlot);
  else if (nestedParent) inv._detach(uid);
  else inv.removeFromContainer(cName, uid);
  inv.destroyItem(uid);

  // ★ 与曼德尔砖同一逻辑：核心一旦被丢到地面（含“把装着核心的背包丢下”），
  //   暴露坐标锁定在丢弃点，不会跟随背包/玩家移动；只有重新拾取才恢复持有者暴露。
  const droppedCoreSpec = (wasAsceCore && spec.defId === 'asce_core'
      && this.asce && spec.extras && spec.extras.serial === this.asce.serial)
    ? spec
    : childSpecs.find(s => s.defId === 'asce_core' && s.extras && this.asce && s.extras.serial === this.asce.serial);
  const hasDroppedCore = !!(droppedCoreSpec && this.asce);
  this._spawnGroundLoot(dropX, dropZ, [spec, ...childSpecs, ...attachSpecs], hasDroppedCore ? 'Assee 核心（已锁定坐标）' : '丢弃物');
  if (hasDroppedCore) {
    this.asce.droppedAt = { x: dropX, z: dropZ, serial: droppedCoreSpec.extras.serial, anchored: !!droppedCoreSpec.extras.anchored };
    this.asce.carried = false;
    this._log('Assee 核心被丢在地上。所有人都会看到这个坐标。', 'r');
    this._momentCatCatch('容器状态改变：核心被丢弃', dropX, dropZ);
  }
  this._syncWeaponsFromInventory();
  this._syncArmorFromInventory();
  // 背包/胸挂被丢下后，容器引用回到空网格
  if (eqSlot === 'backpack') inv.containers.bag = new GridContainer(0, 0);
  if (eqSlot === 'chestRig') inv.containers.chest = new GridContainer(0, 0);
  this._log('已丢弃 ' + this.engine.i18n.t((inv.content.get(item.table, item.defId) || {}).name || item.defId), 'y');
  return true;
}

_spawnExtractAt(ex, ez){
  const mesh = this.engine.meshes.build('extract', { radius: 3.5 });
  mesh.position.x = ex;
  mesh.position.z = ez;
  this.engine.renderer.scene.add(mesh);
  this.extracts.push({ x: ex, z: ez, mesh, timer: 0, active: false });
  this.pois.push({ x: ex, z: ez, type: 'extract', color: '#5fd4ff' });
}

  /* ===================== 力量 / 负重 / 攀爬 ===================== */
  // 设定：Aselevel 为 A 的 Prazer 徒手硬拉力约 140·ln(A) kg。
  // 人类按受过训练的军人约 80kg 硬拉；负重不线性放大，用 0.6 次方折算。
  _strengthPullKg(spec) {
    if (!spec || !spec.prazer) return 80;
    const A = Math.max(1, spec.A || 1);
    return 140 * Math.log(A);
  }

  _carryLimitFor(spec) {
    const bonus = 1 + (spec && spec.carryBonus ? spec.carryBonus : 0);
    const base = 34; // 人类士兵战斗负重基准
    if (!spec || !spec.prazer) return Math.round(base * bonus * 10) / 10;
    const pull = this._strengthPullKg(spec);
    return Math.round(base * Math.pow(Math.max(0.5, pull / 80), 0.6) * bonus * 10) / 10;
  }

  _meleeStrengthMul(owner) {
    let spec = (owner && owner.charSpec) || (owner && owner.spec) || {};
    // 玩家本局吸收过的 Assee 等级只存在 player.aseLevel，不污染 content.charSpec
    if (owner && owner === this.player && owner.aseLevel) spec = { ...spec, A: owner.aseLevel };
    if (!spec.prazer) return 1;
    // 拳击/近战能量与力量同阶增长；上限防止高 A 一拳秒杀全场
    let mul = Math.max(1, Math.min(4.5, this._strengthPullKg(spec) / 80));
    // P空间共鸣：耦合能直接参与做功，近战力量短时上升
    if (owner.status && owner.status.hasEffect && owner.status.hasEffect('pspace_echo')) mul *= 1.25;
    return Math.min(5.2, mul);
  }

  _climbHeight(owner) {
    const spec = (owner && owner.charSpec) || (owner && owner.spec) || {};
    if (!spec.prazer) return 1.05;
    const pull = this._strengthPullKg(spec);
    return Math.max(1.15, Math.min(2.3, 0.9 + pull / 120));
  }

  _pointBlocked(x, y, z, r = 0) {
    const bodies = [];
    for (const o of (this.obstacles || [])) if (o.body) bodies.push(o.body);
    for (const c of (this.containers || [])) if (c.body) bodies.push(c.body);
    for (const b of bodies) {
      const hh = b.halfH || (b.height || 2.4) / 2;
      const y0 = b.yMin !== null && b.yMin !== undefined ? b.yMin : (b.position.y - hh);
      const y1 = b.yMax !== null && b.yMax !== undefined ? b.yMax : (b.position.y + hh);
      if (y < y0 - 0.02 || y > y1 + 0.02) continue;
      if (b.shape === 'aabb') {
        if (Math.abs(x - b.position.x) < (b.halfW || 0) + r &&
            Math.abs(z - b.position.z) < (b.halfD || 0) + r) return true;
      } else if (Math.hypot(x - b.position.x, z - b.position.z) < (b.radius || 1) + r) {
        return true;
      }
    }
    return false;
  }

  _ceilingClearanceAt(x, y, z, max = 3) {
    const hit = this.physics.raycast(x, y, z, 0, 1, 0, max,
      body => body.userData && body.userData.type === 'obstacle');
    return hit ? Math.max(0, hit.t) : max;
  }

  _ceilingClearance(ent) {
    if (!ent || !ent.body) return 3;
    const b = ent.body;
    return this._ceilingClearanceAt(b.position.x, b.position.y + b.halfH - 0.05, b.position.z, 3);
  }

  // 自动跨越/攀爬：只对 climbable（矮墙/箱子/台阶/平台）生效。
  // 低矮障碍移动时自动越过；较高的需要按跳跃，且不超过 Prazer 力量对应高度。
  _tryMantle(p, moving, jumpPressed, engine) {
    if (!p || !p.body || !engine) return false;
    if (p._mantleCd && this.time < p._mantleCd) return false;
    if (!p.body.grounded) return false;
    if (!moving && !jumpPressed) return false;
    const yaw = engine.cameraCtl.yaw;
    const fx = Math.sin(yaw), fz = -Math.cos(yaw);
    const foot = p.body.position.y - p.body.halfH;
    const originY = foot + Math.min(0.55, p.body.height * 0.28);
    const hit = this.physics.raycast(
      p.body.position.x, originY, p.body.position.z, fx, 0, fz, 2.0,
      body => body.userData && body.userData.type === 'obstacle' && body.climbable
    );
    if (!hit || hit.t < 0.2 || hit.t > 1.95) return false;
    const b = hit.body;
    const hh = b.halfH || (b.height || 2.4) / 2;
    const top = b.yMax !== null && b.yMax !== undefined ? b.yMax : (b.position.y + hh);
    const rise = top - foot;
    if (rise < 0.2 || rise > this._climbHeight(p)) return false;
    // 低矮障碍自动跨越；超过 1m 必须有跳跃动作
    if (!jumpPressed && rise > 1.0) return false;
    // ★ 落点只比障碍近侧表面多 0.35m：先站上/跨上障碍顶面，
    //   再由惯性走/落下去；旧版直接加“厚度+身体半径”，看起来像瞬移。
    const forwardDist = hit.t + 0.35;
    const landX = p.body.position.x + fx * forwardDist;
    const landZ = p.body.position.z + fz * forwardDist;
    const landY = top + p.body.halfH + 0.03;
    const half = ((this.mapSpec && this.mapSpec.size) || 200) / 2 - 2;
    if (landX < -half || landX > half || landZ < -half || landZ > half) return false;
    if (this._pointBlocked(landX, landY, landZ, 0.28)) return false;
    if (this._ceilingClearanceAt(landX, landY + p.body.halfH - 0.05, landZ, 2.4) < 0.22) return false;
    const cost = 7 + rise * 4;
    if (p.stamina < cost) {
      if (!p._mantleHintAt || this.time - p._mantleHintAt > 2) {
        p._mantleHintAt = this.time;
        this._hint('体力不足，无法翻越', 'y');
      }
      return false;
    }
    p.stamina -= cost;
    p.body.position.x = landX;
    p.body.position.z = landZ;
    p.body.position.y = landY;
    // 少量向前的惯性，让角色自然从障碍上走下去，而不是原地站住
    p.body.velocity.x = fx * 2.4;
    p.body.velocity.y = 0.8;
    p.body.velocity.z = fz * 2.4;
    p.body.wake();
    p._mantleCd = this.time + 0.55;
    if (engine.cameraCtl.shake) engine.cameraCtl.shake(0.2, 0.12);
    return true;
  }

  _spawnPlayer(){
  const spec = this.charSpec;
  const mesh = this.engine.meshes.build('player', spec);
  this.engine.renderer.scene.add(mesh);
  
  // FPS模式隐藏玩家身体
  mesh.visible = false;

  const spawnX = this._playerSpawnPos ? this._playerSpawnPos.x : 0;
const spawnZ = this._playerSpawnPos ? this._playerSpawnPos.z : 0;
const body = this.physics.add(new Body({
  x: spawnX, z: spawnZ,
  y: 0.9,
  height: 1.8,
  // ★ 碰撞体按人体宽度缩小：旧版 1.2m 半径（2.4m 直径）会让玩家/敌人
  //   在还没碰到模型时就被推开，也会让激光打到“模型旁边的空气”。
  radius: 0.5,
  mass: 70,
  restitution: 0.1,
  // ★ 玩家地面摩擦略低于 AI：配合 content.movement 的加速度，急停仍然快，
  //   但不会每帧吃掉约 10% 位移，走路/疾跑的手感不再“黏在地上”。
  friction: (this.engine.content.get('movement', 'default') || {}).groundFriction || 4.6,
  userData: { type: 'player' },
}));

  // ★ FPS 视图武器：只建空容器，具体模型由 _ensureViewmodel() 按当前枪械/配件生成。
  //   旧版是一把所有人共用的方盒子枪，所以“装消音器/瞄具/弹匣”外观完全不变。
  const weaponGroup = new THREE.Group();
  weaponGroup.position.set(0.25, -0.2, -0.4);
  this.engine.renderer.camera.add(weaponGroup);

    const inv = this.engine.app ? this.engine.app.inventory : null;
  const invPrimary = this._buildWeaponFromInventory(inv, 'main');
  const invSecondary = this._buildWeaponFromInventory(inv, 'side');
  const invMelee = this._buildMeleeFromInventory(inv, 'melee');
  const invArmor = this._buildArmorFromInventory(inv);

  const fist = { def: FIST_DEF, fireCd: 0, isFist: true };
  const carryLimit = this._carryLimitFor(spec);
  const maxStamina = spec.prazer
    ? 110 + Math.round(2 * Math.max(1, spec.A || 1))
    : 100;

  let activeSlot = 'fist';
  if (invPrimary) activeSlot = 'primary';
  else if (invSecondary) activeSlot = 'secondary';
  else if (invMelee) activeSlot = 'melee';

  this.player = {
  mesh, body,
  weaponGroup,
  charSpec: spec,
  charId: spec.id,
  faction: 'player',
  hp: spec.hp,
  maxHp: spec.hp,
  carryLimit,
  carryWeight: 0,
  loadState: 'normal',
  exo: null,
  exoVisor: false,
  exoAutoFire: false,
  exoMounts: [],
  exoMountIdx: -1,
  laserOn: false,
  lightOn: false,
  _exoHudT: 0,
  _adaptBonus: spec.carryBonus || 0,
  coupling: spec.prazer ? 100 : 0,
  maxCoupling: spec.prazer ? 100 : 0,
  // ★ 本局内可成长的基础耦合等级（不直接改 content.charSpec，避免污染下一局/其它角色）
  aseLevel: spec.prazer ? Math.max(0.001, Number(spec.A) || 1) : 0,
  aseAbsorbed: 0,
  grenades: 2,
  activeThrowable: null,
  protection: null,
  protectionHold: false,
  angle: 0,

  weapons: {
    primary: invPrimary,
    secondary: invSecondary,
    melee: invMelee,
  },
  fist,
  activeSlot,
  get activeWeapon() {
    // ★ 外骨骼挂载优先：头显在线时玩家可以“接管”硬点上的枪，仍用相机瞄准。
    if (this.exoMountIdx >= 0 && this.exoMounts && this.exoMounts[this.exoMountIdx]) {
      return this.exoMounts[this.exoMountIdx];
    }
    if (this.activeSlot === 'fist') return this.fist;
    return this.weapons[this.activeSlot] || this.fist;
  },
  get weapon() { return this.activeWeapon; },
  get sidearm() {
    if (this.activeSlot === 'primary') return this.weapons.secondary || null;
    if (this.activeSlot === 'secondary') return this.weapons.primary || null;
    return this.weapons.primary || this.weapons.secondary || null;
  },
  get usingSidearm() { return this.activeSlot === 'secondary'; },

  fireCd: 0,
  alive: true,
  _downedLogged: false,
  _downedAt: 0,
  kills: 0,
  dealt: 0,
  taken: 0,
  carriedValue: 0,
  limbDamage: 0,
  prone: false,
  bracing: false,
  speedMul: 1,
  stamina: maxStamina,
  maxStamina,
  armor: invArmor || {
     shell: { lv: 3, dur: 100, max: 100, red: 0.52 },
     visor: { lv: 3, dur: 100, max: 100, red: 0.52 },
     fiber: { lv: 4, dur: 100, max: 100, red: 0.64 },
     plate: { lv: 4, dur: 100, max: 100, red: 0.64 },
  },
  skills: this._buildSkills(spec.skills || []),
  status: new EntityStatus(spec, spec.prazer),
};
  // ★ 玩家新增状态 → 独立提示；状态栏仍只做持续显示，不作为通知栏。
  this.player.status.onEffect = (id, strength, duration, isNew) => this._onStatusGained(id, strength, duration, isNew);
  this.player.exo = invArmor && invArmor.exo ? invArmor.exo : null;
  if (this.player.status) {
    this.player.status.immuneBurn = !!this.player.exo;
    if (this.player.exo) {
      this.player.status.burningParts = {};
      this.player.status.removeEffect('burning');
      this.player.status.removeEffect('burnShock');
    }
  }
  this._syncExoMounts();
  this.player.body.userData.ref = this.player;

// ★ 收集轮廓流光 mesh，并初始化消耗检测状态
this.player.glowMeshes = [];
this.player.mesh.traverse(obj => {
  if (obj.isMesh && obj.name === '__prazer_glow__') this.player.glowMeshes.push(obj);
});
this.player._lastCoupling = this.player.coupling;
this.player._glowTimer = 0;

 // 将整个相机加入场景（否则相机子节点无法显示）
if (!this.engine.renderer.scene.children.includes(this.engine.renderer.camera)) {
  this.engine.renderer.scene.add(this.engine.renderer.camera);
}

  this._carriedValueBaseline = this._computeCarriedValue();
  // ★ 本局开局时的随身重量。重装/特种配装本身可能已经超过 1.35 倍硬上限，
  //   若硬上限仍按裸负重算，玩家一进图就无法再捡任何东西。这里给“开局负重”
  //   留 6kg 余量，保证再重也有最低限度的拾取空间，同时不随拾取无限膨胀。
  this.player._carryWeightFloor = inv ? inv.getCarryWeight() : 0;
  this.player.carryHardLimit = Math.round(Math.max(carryLimit * 1.35, this.player._carryWeightFloor + 6) * 10) / 10;
  if (inv) inv.maxCarryWeight = this.player.carryHardLimit;
  this._carriedValueTimer = 0;
  this._bob = { phase: 0 };
  this._sprintProgress = 0;
  this._ensureViewmodel();
  if (this.training && this.training.godMode) this._setTrainingGod(true);
}

  /* ===== FPS 视图武器建模（按枪械类别 + 实际配件生成） ===== */
  _viewmodelMaterial(color, metalness = 0.55, roughness = 0.45) {
    return new THREE.MeshStandardMaterial({ color, metalness, roughness });
  }

  _clearViewmodel(group) {
    if (!group) return;
    for (const child of [...group.children]) {
      group.remove(child);
      child.traverse(obj => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material && !Array.isArray(obj.material)) obj.material.dispose();
      });
    }
  }

  _ensureViewmodel() {
    const p = this.player;
    if (!p || !p.weaponGroup) return;
    const w = p.activeWeapon;
    const def = w && w.def;
    const mods = (w && w.mods && Array.isArray(w.mods.list)) ? w.mods.list : [];
    const modIds = mods.map(m => (m.def && m.def.id) || '').join(',');
    const key = def ? (def.id + '|' + modIds + '|' + (w.magCap || 0)) : 'fist';
    if (p._vmKey === key) return;
    p._vmKey = key;

    const g = p.weaponGroup;
    this._clearViewmodel(g);
    p._vmRecoil = 0;
    p._muzzleFlash = null;
    p._muzzleLight = null;
    g.rotation.set(0, 0, 0);
    if (!def || w.isFist) { g.visible = false; return; }
    g.visible = !p._controllingDrone;

    const cls = AISystem._weaponClass(def);
    const baseColor = (typeof def.color === 'number') ? def.color : 0x2b3542;
    const metal = this._viewmodelMaterial(baseColor, 0.62, 0.36);
    const dark = this._viewmodelMaterial(0x14171c, 0.55, 0.5);
    const accent = this._viewmodelMaterial(0x3a4652, 0.7, 0.32);
    const lensMat = new THREE.MeshStandardMaterial({
      color: 0x7fc8e8, metalness: 0.25, roughness: 0.08,
      transparent: true, opacity: 0.38, depthWrite: false,
      emissive: 0x1a4a66, emissiveIntensity: 0.35,
    });

    const addBox = (mat, sx, sy, sz, x, y, z, rx = 0) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
      mesh.position.set(x, y, z);
      if (rx) mesh.rotation.x = rx;
      g.add(mesh);
      return mesh;
    };
    const addCyl = (mat, r1, r2, len, x, y, z, seg = 10, openEnded = false) => {
      const geo = new THREE.CylinderGeometry(r1, r2, len, seg, 1, openEnded);
      geo.rotateX(Math.PI / 2);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y, z);
      g.add(mesh);
      return mesh;
    };

    // 实际安装的配件：外观只跟随真实安装状态，没装就不生成对应模型
    const sight = mods.find(m => m.slot === 'sight') || null;
    const muzzle = mods.find(m => m.slot === 'muzzle') || null;
    const gripMod = mods.find(m => m.slot === 'grip') || null;
    const magMod = mods.find(m => m.slot === 'mag') || null;
    const stockMod = mods.find(m => m.slot === 'stock') || null;
    const sideSightMod = mods.find(m => m.slot === 'sideSight') || null;
    const sideTacticalMod = mods.find(m => m.slot === 'sideTactical') || null;
    const patchMod = mods.find(m => m.slot === 'muzzlePatch') || null;
    const hoodMod = mods.find(m => m.slot === 'lensHood') || null;
    const laserMod = mods.find(m => m.def && m.def.stats && m.def.stats.laser) || null;
    const lightMod = mods.find(m => m.def && m.def.stats && m.def.stats.light) || null;

    // 近战：刀身 + 护手 + 刀柄，不再显示一把“枪”
    if (def.melee) {
      const bladeLen = def.id === 'krona_nightcut' ? 0.40 : (def.range && def.range > 2.3 ? 0.42 : 0.32);
      const bladeMat = def.id === 'krona_nightcut'
        ? new THREE.MeshStandardMaterial({ color: 0xd8f0ff, metalness: 0.92, roughness: 0.12 })
        : metal;
      addBox(bladeMat, def.id === 'krona_nightcut' ? 0.010 : 0.014, 0.055, bladeLen, 0, 0.02, -0.12 - bladeLen / 2);
      addBox(accent, 0.075, 0.018, 0.035, 0, 0, -0.10);
      addBox(dark, 0.032, 0.038, 0.13, 0, -0.01, -0.01);
      g.position.set(0.22, -0.20, -0.35);
      return;
    }

    // 枪械外形参数：不同类别在长度、枪管、弹匣、枪托上明显不同
    const cfg = {
      pistol:  { len: 0.20, bar: 0.10, bodyH: 0.090, bodyW: 0.070, stock: false, stockLen: 0,    magH: 0.10, hand: 0.10 },
      smg:     { len: 0.34, bar: 0.14, bodyH: 0.105, bodyW: 0.082, stock: true,  stockLen: 0.16, magH: 0.18, hand: 0.20 },
      rifle:   { len: 0.46, bar: 0.30, bodyH: 0.115, bodyW: 0.088, stock: true,  stockLen: 0.22, magH: 0.16, hand: 0.26 },
      lmg:     { len: 0.54, bar: 0.34, bodyH: 0.140, bodyW: 0.105, stock: true,  stockLen: 0.22, magH: 0.25, hand: 0.30, bipod: true },
      sniper:  { len: 0.58, bar: 0.44, bodyH: 0.105, bodyW: 0.086, stock: true,  stockLen: 0.26, magH: 0.10, hand: 0.26 },
      shotgun: { len: 0.50, bar: 0.40, bodyH: 0.115, bodyW: 0.090, stock: true,  stockLen: 0.22, magH: 0.08, hand: 0.30, pump: true },
      launcher:{ len: 0.52, bar: 0.00, bodyH: 0.150, bodyW: 0.110, stock: true,  stockLen: 0.16, magH: 0.00, hand: 0.18, tube: true },
    }[cls] || { len: 0.44, bar: 0.28, bodyH: 0.115, bodyW: 0.088, stock: true, stockLen: 0.20, magH: 0.15, hand: 0.24 };

    const bodyBack = -0.22;
    const bodyFront = bodyBack - cfg.len;
    const bodyCenter = (bodyBack + bodyFront) / 2;

    if (cfg.tube) {
      // 榴弹炮：粗发射管 + 弹巢
      addCyl(metal, cfg.bodyH * 0.52, cfg.bodyH * 0.52, cfg.len, 0, 0, bodyCenter, 14);
      addCyl(dark, cfg.bodyH * 0.62, cfg.bodyH * 0.62, 0.16, 0, 0, bodyFront - 0.08, 14);
      addBox(dark, 0.05, 0.10, 0.16, 0, -0.10, bodyCenter + 0.06);
    } else {
      addBox(metal, cfg.bodyW, cfg.bodyH, cfg.len, 0, 0, bodyCenter);
      // 上机匣/导轨
      addBox(accent, cfg.bodyW * 0.72, 0.022, cfg.len * 0.8, 0, cfg.bodyH / 2 + 0.012, bodyCenter);
      // 枪管
      addCyl(dark, 0.017, 0.019, Math.max(0.06, cfg.bar), 0, 0.022, bodyFront - cfg.bar / 2);
      // 护木
      addBox(accent, cfg.bodyW * 0.92, cfg.bodyH * 0.55, cfg.hand, 0, -0.004, bodyFront + cfg.hand / 2);
      // 弹匣
      if (cfg.magH > 0) {
        const magH = cfg.magH * (magMod ? 1.35 : 1);
        addBox(dark, cfg.bodyW * 0.62, magH, 0.075, 0, -cfg.bodyH / 2 - magH / 2 + 0.02, bodyCenter + 0.02);
      }
      // 枪托：自带的托 + 玩家装的枪托配件（外观叠加，不代表两把托）
      if (cfg.stock) addBox(accent, cfg.bodyW * 0.8, cfg.bodyH * 0.72, cfg.stockLen, 0, -0.01, bodyBack + cfg.stockLen / 2 - 0.02);
      if (stockMod) {
        const sl = stockMod.def.stats && stockMod.def.stats.recoilMul < 0.85 ? 0.26 : 0.2;
        addBox(dark, cfg.bodyW * 0.86, cfg.bodyH * 0.7, sl, 0, -0.012, bodyBack + sl / 2 - 0.02);
        addBox(accent, cfg.bodyW * 0.9, 0.035, 0.05, 0, -cfg.bodyH * 0.35, bodyBack - 0.01 - sl / 2);
      }
      // 枪口配重贴片：套在枪管前段的薄环
      if (patchMod) addCyl(dark, 0.026, 0.026, 0.06, 0, 0.022, bodyFront - cfg.bar * 0.35, 10, true);
      // 泵动霰弹枪的护木
      if (cfg.pump) addBox(dark, cfg.bodyW * 1.02, cfg.bodyH * 0.5, 0.16, 0, -0.02, bodyFront + 0.16);
      // 两脚架
      if (cfg.bipod) {
        addBox(dark, 0.018, 0.16, 0.02, -0.05, -0.12, bodyFront + 0.10, 0.28);
        addBox(dark, 0.018, 0.16, 0.02, 0.05, -0.12, bodyFront + 0.10, -0.28);
      }
    }

    // 握把（始终保留）
    addBox(dark, 0.052, 0.15, 0.07, 0, -cfg.bodyH / 2 - 0.075, bodyBack + 0.06, -0.26);

    // 瞄具：有 sight 装镜，没有就机瞄
    if (sight) {
      const scopeLen = sight.def.stats && sight.def.stats.zoom >= 4 ? 0.24 : 0.16;
      // 镜筒必须两端开口：闭口圆柱从后方看就是一面黑色实心墙
      addCyl(dark, 0.036, 0.036, scopeLen, 0, cfg.bodyH / 2 + 0.075, bodyCenter - 0.02, 12, true);
      addCyl(dark, 0.044, 0.044, 0.03, 0, cfg.bodyH / 2 + 0.075, bodyCenter - 0.02 - scopeLen / 2, 12, true);
      addCyl(lensMat, 0.031, 0.031, 0.006, 0, cfg.bodyH / 2 + 0.075, bodyCenter - 0.02 - scopeLen / 2 - 0.017, 12);
      addBox(dark, 0.022, 0.045, 0.035, 0, cfg.bodyH / 2 + 0.04, bodyCenter - 0.02 - scopeLen / 2 + 0.05);
      // ★ 遮光罩：套在倍镜物镜端的一小段开口圆筒，外观上直接可见
      if (hoodMod && sight.def.stats && sight.def.stats.zoom >= 2) {
        addCyl(dark, 0.050, 0.050, 0.10, 0, cfg.bodyH / 2 + 0.075, bodyCenter - 0.02 - scopeLen / 2 - 0.045, 12, true);
      }
    } else {
      addBox(dark, 0.012, 0.03, 0.02, 0, cfg.bodyH / 2 + 0.025, bodyFront + 0.06);
      addBox(dark, 0.026, 0.024, 0.02, 0, cfg.bodyH / 2 + 0.022, bodyBack - 0.02);
    }
    // 侧瞄：45 度小镜，装在机匣右侧
    if (sideSightMod) {
      addBox(dark, 0.018, 0.05, 0.07, cfg.bodyW * 0.55, cfg.bodyH / 2 + 0.025, bodyCenter + 0.02, 0.55);
      addCyl(lensMat, 0.018, 0.018, 0.012, cfg.bodyW * 0.62, cfg.bodyH / 2 + 0.045, bodyCenter - 0.015, 8);
    }
    // 侧面战术具：左侧导轨上的小盒子，激光/灯用不同颜色点缀
    if (sideTacticalMod) {
      const isSideLight = !!(sideTacticalMod.def.stats && sideTacticalMod.def.stats.light);
      const tc = isSideLight ? 0xffe08a : 0xff4040;
      addBox(dark, 0.035, 0.04, 0.09, -cfg.bodyW * 0.62, 0.0, bodyCenter + 0.02);
      addBox(new THREE.MeshBasicMaterial({ color: tc, toneMapped: false }), 0.012, 0.012, 0.012,
        -cfg.bodyW * 0.62, 0.0, bodyCenter - 0.035);
      // ★ 侧轨设备的光束出射点独立登记，和握把激光/灯分开。
      if (isSideLight) {
        g.userData.sideLightLocal = { x: -cfg.bodyW * 0.62, y: 0.0, z: bodyCenter - 0.04 };
      } else {
        g.userData.sideLaserLocal = { x: -cfg.bodyW * 0.62, y: 0.0, z: bodyCenter - 0.04 };
      }
    }

    // 枪口配件：消音器 / 制退器
    if (muzzle && muzzle.def && muzzle.def.stats && muzzle.def.stats.soundMul !== undefined && muzzle.def.stats.soundMul < 0.8) {
      addCyl(dark, 0.038, 0.038, 0.18, 0, 0.022, bodyFront - cfg.bar - 0.10, 12);
    } else if (muzzle) {
      addBox(dark, 0.052, 0.052, 0.08, 0, 0.022, bodyFront - cfg.bar - 0.04);
    }
    // 枪口焰位置：有消音器时前移，避免火焰从消音器中间冒出来
    const suppressor = !!(muzzle && muzzle.def && muzzle.def.stats && muzzle.def.stats.soundMul < 0.8);
    g.userData.muzzleZ = bodyFront - cfg.bar - (suppressor ? 0.20 : 0.05);
    g.userData.muzzleY = 0.022;

    // 握把/战术配件：前握把、激光、战术灯
    if (gripMod) {
      addBox(dark, 0.042, 0.10, 0.05, 0, -cfg.bodyH / 2 - 0.10, bodyFront + cfg.hand * 0.52, 0.10);
    }
    if (laserMod) {
      addBox(dark, 0.034, 0.034, 0.06, 0.062, 0.01, bodyFront + 0.10);
      addBox(new THREE.MeshStandardMaterial({ color: 0x3a0a0a, emissive: 0xff1a1a, emissiveIntensity: 1.4, metalness: 0.2, roughness: 0.3 }), 0.016, 0.016, 0.012, 0.062, 0.01, bodyFront + 0.065);
      g.userData.laserLocal = { x: 0.062, y: 0.01, z: bodyFront + 0.062 };
    } else {
      g.userData.laserLocal = null;
    }
    if (lightMod) {
      addBox(dark, 0.036, 0.036, 0.07, -0.062, 0.01, bodyFront + 0.10);
      addBox(new THREE.MeshStandardMaterial({ color: 0x4a4630, emissive: 0xfff0b0, emissiveIntensity: 1.6, metalness: 0.3, roughness: 0.2 }), 0.022, 0.022, 0.01, -0.062, 0.01, bodyFront + 0.062);
      g.userData.lightLocal = { x: -0.062, y: 0.01, z: bodyFront + 0.058 };
    } else {
      g.userData.lightLocal = null;
    }

    g.position.set(0.25, -0.2, -0.4);
  }


  /* ===== AI 枪械配装（真实弹匣 + 实体配件） ===== */
  // ★ 敌人不再“裸枪凭空开火”：每把可拆弹匣的枪都会生成真实弹匣 item，
  //   并按兵种/类别安装实体瞄具、枪口、握把、枪托。弹药、弹匣、配件都会随尸体掉落。
  _tryAIAttach(inv, weaponUid, slot, attachId) {
    if (!inv || !weaponUid || !attachId) return false;
    const aUid = inv.createItem('attach', attachId);
    if (!aUid) return false;
    const r = inv.attachTo(weaponUid, slot, aUid);
    if (!r.ok) { inv.destroyItem(aUid); return false; }
    return true;
  }

  _equipAIWeapon(inv, pair, spec) {
    if (!inv || !pair || !pair.w) return;
    const w = pair.w;
    const def = w.def;
    if (!def) return;
    // 先把基础弹链写进真实武器 item；弹匣 item 再从同一份弹链初始化，保证两者一致。
    const baseQueue = w.loaded && Array.isArray(w.loaded.queue) ? [...w.loaded.queue] : [];
    const itemUid = inv.createItem('weapons', pair.id, {
      loadedQty: w.magCap || 0,
      loadedQueue: baseQueue,
    });
    if (!itemUid) return;
    pair.uid = itemUid;

    // ★ 可拆弹匣武器必须有实体弹匣：没有弹匣的枪只是一块铁，AI 也不允许开火。
    //   榴弹炮/转轮/管式/内置弹仓/弹链不适用可拆弹匣。
    const feed = def.launcher ? 'internal' : (def.feed || 'mag');
    if (feed === 'mag' && def.stdMag) {
      const magUid = inv.createItem('attach', def.stdMag, { loadedQueue: baseQueue });
      if (magUid) {
        const r = inv.attachTo(itemUid, 'mag', magUid);
        if (!r.ok) inv.destroyItem(magUid);
      }
    }

    const table = this.engine.content.get('aiLoadout', 'default') || {};
    const cls = AISystem._weaponClass(def);
    const elite = !!(spec.boss || spec.moment || spec.rank === 'elite' || spec.rank === 'leader');
    const chances = (elite ? table.eliteChances : table.chances) || {};
    // 主瞄具：狙击手一定装倍镜，普通步枪按概率装中低倍镜。
    const sightIds = (table.sight && table.sight[cls]) || [];
    for (const id of sightIds) {
      if (this._tryAIAttach(inv, itemUid, 'sight', id)) break;
    }
    if (Math.random() < (chances.muzzle || 0)) {
      // 精英有概率直接上抑制器；普通兵用制退器/消焰器，保留枪声线索。
      const suppId = elite && table.suppressor ? table.suppressor[def.ammoType] : null;
      if (suppId && Math.random() < (table.suppressorEliteChance || 0)
          && this._tryAIAttach(inv, itemUid, 'muzzle', suppId)) {
        // 已装抑制器
      } else {
        const ids = (table.muzzle && table.muzzle[def.ammoType]) || [];
        for (const id of ids) {
          if (this._tryAIAttach(inv, itemUid, 'muzzle', id)) break;
        }
      }
    }
    if (Math.random() < (chances.grip || 0)) {
      const ids = (table.grip && table.grip[cls]) || [];
      for (const id of ids) {
        if (this._tryAIAttach(inv, itemUid, 'grip', id)) break;
      }
    }
    if (Math.random() < (chances.stock || 0)) {
      const ids = (table.stock && table.stock[cls]) || [];
      for (const id of ids) {
        if (this._tryAIAttach(inv, itemUid, 'stock', id)) break;
      }
    }

    // ★ 运行时从真实 item 重建：弹匣容量、配件修正与尸体掉落从此共用同一份数据。
    const rt = this._buildWeaponRuntime(inv, inv.items.get(itemUid));
    if (rt) {
      rt.specialAmmoId = w.specialAmmoId;
      pair.w = rt;
    } else {
      inv.destroyItem(itemUid);
      pair.uid = null;
    }
  }

  _buildWeapon(id){
  const def = this.engine.content.get('weapons', id);
  if (!def) return null;
  const ammoDef = this.engine.content.get('ammo', def.ammoType);
  const magCap = def.mag || 0;
  return {
  def, defId: id, ammoDef,
  loaded: def.launcher
    ? { ammoType: '40mm', qty: magCap, queue: new Array(magCap).fill('nade:gl_he') }
    : { ammoType: def.ammoType, qty: magCap, queue: new Array(magCap).fill(def.ammoType) },
  magCap,
  reserve: def.launcher ? magCap * 4 : magCap * 3,
  fireCd: 0,
  reloading: 0,
  fireModes: def.fireModes || (def.auto ? ['auto'] : ['semi']),
  fireMode: (def.fireModes && def.fireModes[0]) || (def.auto ? 'auto' : 'semi'),
  get mag() { return this.loaded.qty; },
  set mag(v) { this.loaded.qty = Math.max(0, Math.min(this.magCap, v)); },
};}

  /* ===== Inventory 对接 ===== */
  _buildWeaponFromInventory(inv, equipSlot) {
  if (!inv) return null;
  const uid = inv.equipped[equipSlot];
  if (!uid) return null;
  const item = inv.items.get(uid);
  if (!item || item.table !== 'weapons') return null;
  return this._buildWeaponRuntime(inv, item);
  }

  // ★ 从具体 item 构建武器运行时：装备槽与外骨骼挂载硬点共用同一套语义。
  //   弹匣只读写 item.loaded，配件只读 getAttachmentStats，绝不回写 def。
  _buildWeaponRuntime(inv, item) {
  if (!inv || !item) return null;
  const def = this.engine.content.get('weapons', item.defId);
  if (!def) return null;
  const ammoDef = this.engine.content.get('ammo', def.ammoType);
if (!item.loaded) item.loaded = { ammoType: def.ammoType, qty: 0, queue: [] };
  inv.normalizeLoaded(item);

  // ★ 配件修正：运行时只读汇总，不回写 def。扩容弹匣会改变 magCap。
  const mods = inv.getAttachmentStats ? inv.getAttachmentStats(item) : { magMul: 1, reloadMul: 1, spreadMul: 1, recoilMul: 1, adsSpreadMul: 1, rangeMul: 1, soundMul: 1, count: 0 };
  const magCap = (mods.magCapacity > 0) ? mods.magCapacity : Math.max(1, Math.round((def.mag || 0) * (mods.magMul || 1)));
  // ★ 开火模式必须跨“换配件/重新同步”保留：旧版每次 _syncWeaponsFromInventory
  //   都用 def.fireModes[0] 重建运行时，于是装个配件就自动跳回全自动/默认模式。
  const modes = def.fireModes || (def.auto ? ['auto'] : ['semi']);
  const savedMode = item.fireMode && modes.includes(item.fireMode) ? item.fireMode : null;

return {
  item,
  def,
  defId: def.id,
  ammoDef,
  mods,
  magCap,
  fireCd: 0,
  reloading: 0,
  // ★ 运行时记住它属于哪个 Inventory：AI 的弹匣同步、备弹统计都在自己的 lootInv 里，
  //   不能回退到 engine.app.inventory（那是玩家的背包）。
  _inv: inv,
  fireModes: modes,
  fireMode: savedMode || modes[0] || 'semi',
  // ★ 修复：正确指向 item.loaded.qty，并暴露 loaded 供开火取队列子弹
  get loaded() { return this.item.loaded; },
  get mag() { return this.item.loaded.qty; },
  set mag(v) { this.item.loaded.qty = Math.max(0, Math.min(this.magCap, v)); },
  // 备用弹药按“兼容口径”统计，5.56 武器也能看到玻纤弹等特殊弹种；
  // 只统计随身容器，仓库/stash 不参与战局换弹。
  get reserve() { return inv.countCompatibleAmmo(def, ['chest', 'pocket', 'bag', 'safe']); },
  consumeReserve(count) { inv.consumeCompatibleAmmo(def, count, ['chest', 'pocket', 'bag', 'safe']); },
};
  }


_buildMeleeFromInventory(inv, equipSlot) {
  if (!inv) return null;
  const uid = inv.equipped[equipSlot];
  if (!uid) return null;
  const item = inv.items.get(uid);
  if (!item) return null;
  if (item.table === 'melee') {
    const def = this.engine.content.get('melee', item.defId);
    if (!def) return null;
    return { item, def, fireCd: 0 };
  }
  if (item.table === 'weapons') {
    return this._buildWeaponFromInventory(inv, equipSlot);
  }
  return null;
}
   
_syncWeaponsFromInventory(){
  const p = this.player;
  const inv = this.engine.app ? this.engine.app.inventory : null;
  if (!p || !inv) return;

  const slots = [
    ['primary', 'main'],
    ['secondary', 'side'],
    ['melee', 'melee'],
  ];

  for (const [pSlot, iSlot] of slots) {
    const uid = inv.equipped[iSlot];
    const current = p.weapons[pSlot];
    const currentUid = current && current.item ? current.item.uid : null;

    if (!uid) {
      p.weapons[pSlot] = null;
      continue;
    }

    const item = inv.items.get(uid);
    if (!item) { p.weapons[pSlot] = null; continue; }

    // ★ 同一把枪也可能因为“装/拆配件”而需要重建运行时（弹匣容量、散布、后坐都变了）。
    //   旧版只比较 uid，导致配件装上后数值不生效，直到重新装备这把枪。
    const modSig = item.attachments
      ? Object.keys(item.attachments).sort().map(k => item.attachments[k] || '').join('|')
      : '';
    if (currentUid === uid && current && current._modSig === modSig) continue;

    // ★ 拆掉扩容弹匣时弹匣容量变小：先留档旧弹链，重建后把溢出的子弹退回背包，
    //   不能像旧版一样被 normalizeLoaded 静默截断销毁。
    const oldQueue = item.loaded && Array.isArray(item.loaded.queue) ? [...item.loaded.queue] : null;
    let built;
    if (item.table === 'melee') {
      built = this._buildMeleeFromInventory(inv, iSlot);
    } else {
      built = this._buildWeaponFromInventory(inv, iSlot);
    }
    if (built) {
      built._modSig = modSig;
      if (oldQueue && built.magCap && oldQueue.length > built.magCap) {
        this._preserveOverflowRounds(inv, oldQueue.slice(built.magCap));
      }
    }
    p.weapons[pSlot] = built;
  }

  if (p.activeSlot !== 'fist' && p.weapons[p.activeSlot] === null) {
    const nextAvail = ['primary', 'secondary', 'melee'].find(s => p.weapons[s] !== null);
    p.activeSlot = nextAvail || 'fist';
  }

  if (p.activeSlot === 'fist') {
    p.fist.fireCd = 0;
  }
}

// ★ 外骨骼 6 个挂载硬点 → 运行时武器。挂载枪不占玩家主/副手，
//   只有头显在线时才能切换（4~9）或交给自动火力。
_syncExoMounts() {
  const p = this.player;
  if (!p) return;
  const inv = this.engine.app ? this.engine.app.inventory : null;
  const exo = p.exo;
  const list = (exo && exo.item && Array.isArray(exo.item.mounts)) ? exo.item.mounts : [];
  p.exoMounts = list.map((uid) => {
    if (!uid) return null;
    const item = inv && inv.items.get(uid);
    if (!item || item.table !== 'weapons') return null;
    return this._buildWeaponRuntime(inv, item);
  });
  if (!Array.isArray(p.exoMounts) || p.exoMounts.length === 0) {
    p.exoMounts = new Array(6).fill(null);
  }
  if (p.exoMountIdx >= 0 && !p.exoMounts[p.exoMountIdx]) p.exoMountIdx = -1;
}

// 把因弹匣容量变小而多出来的子弹按弹种合并成堆，优先放回随身容器，最后进仓库。
// 这些子弹本来就在枪里，不重新计算负重硬上限，避免“拆弹匣反而卡住”。
_preserveOverflowRounds(inv, ammoIds) {
  if (!inv || !ammoIds || !ammoIds.length) return;
  const groups = new Map();
  for (const id of ammoIds) groups.set(id, (groups.get(id) || 0) + 1);
  for (const [ammoId, qty] of groups) {
    const def = this.engine.content.get('ammo', ammoId);
    if (!def) continue;
    const uid = inv.createItem('ammo', ammoId, { qty, lockValue: true });
    if (!uid) continue;
    let placed = false;
    for (const t of ['bag', 'chest', 'pocket', 'safe']) {
      if (inv.addToContainer(t, uid, { ignoreWeight: true }).ok) { placed = true; break; }
    }
    if (!placed) inv.addToContainer('stash', uid, { ignoreWeight: true });
  }
}

_computeCarriedValue(){
  const inv = this.engine.app ? this.engine.app.inventory : null;
  if (!inv) return 0;
  let total = 0;
  for (const slot of ['main', 'side', 'melee', 'helmetShell', 'helmetVisor', 'helmetEar', 'vestFiber', 'vestPlate', 'backpack', 'chestRig']) {
    const uid = inv.equipped[slot];
    if (uid) total += inv.getItemValue(uid);
  }
  // ★ 包含 safe 安全箱，因为安全箱也是带在身上的
  for (const cName of ['chest', 'pocket', 'bag', 'safe']) {
    const c = inv.containers[cName];
    if (!c) continue;
    for (const uid of c.uids) total += inv.getItemValue(uid);
  }
  return total;
}
   
_computeLootValue(){
  const current = this._computeCarriedValue();
  const base = this._carriedValueBaseline || 0;
  return Math.max(0, current - base);
}

_countAmmoInInventory(inv, ammoType) {
  if (!inv) return 0;
  let total = 0;
  for (const cName of ['chest', 'pocket', 'bag', 'safe']) {
    const c = inv.containers[cName];
    if (!c) continue;
    for (const uid of c.uids) {
      const item = inv.items.get(uid);
      if (item && item.table === 'ammo' && item.defId === ammoType) {
        total += item.qty;
      }
    }
  }
  return total;
}

_consumeAmmoInInventory(inv, ammoType, count) {
  if (!inv || count <= 0) return 0;
  let remaining = count;
  for (const cName of ['chest', 'pocket', 'bag', 'safe']) {
    const c = inv.containers[cName];
    if (!c) continue;
    for (let i = c.uids.length - 1; i >= 0 && remaining > 0; i--) {
      const uid = c.uids[i];
      const item = inv.items.get(uid);
      if (!item || item.table !== 'ammo' || item.defId !== ammoType) continue;
      const take = Math.min(item.qty, remaining);
      item.qty -= take;
      remaining -= take;
      if (item.qty <= 0) inv.destroyItem(uid);
    }
  }
  return count - remaining;
}

  _buildArmorFromInventory(inv) {
  if (!inv) return null;
  const result = {};
  const make = (uid) => {
    if (!uid) return { lv: 0, dur: 0, max: 0 };
    const item = inv.items.get(uid);
    if (!item) return { lv: 0, dur: 0, max: 0 };
    const def = this.engine.content.get(item.table, item.defId);
    if (!def || !def.armorLv) return { lv: 0, dur: 0, max: 0 };
    const armorDef = this.engine.content.get('armor', 'lv' + def.armorLv);
    return {
      item,
      lv: def.armorLv,
      red: armorDef && typeof armorDef.red === 'number' ? armorDef.red : undefined,
      max: item.durMax,
      get dur() { return this.item.dur; },
      set dur(v) { this.item.dur = v; },
    };
  };
  result.shell = make(inv.equipped.helmetShell);
  result.visor = make(inv.equipped.helmetVisor);
  result.fiber = make(inv.equipped.vestFiber);
  // ★ 插板唯一真相源：优先护甲纤维的 plate 子槽；旧存档的 vestPlate 槽仅作兼容回退。
  const fiberUid = inv.equipped.vestFiber;
  const fiberItem = fiberUid ? inv.items.get(fiberUid) : null;
  const nestedPlate = fiberItem && fiberItem.subSlots ? fiberItem.subSlots.plate : null;
  result.plate = make(nestedPlate || inv.equipped.vestPlate);
  // ★ 外骨骼：占 vestFiber 槽，但不是普通护甲；电池在 fiber.subSlots.battery
  const fiberDef = fiberItem ? this.engine.content.get('vestFiber', fiberItem.defId) : null;
  if (fiberDef && fiberDef.exoskeleton) {
    // 外骨骼没有插板槽：即使旧存档残留独立 vestPlate 槽也不参与承伤
    result.plate = { lv: 0, dur: 0, max: 0 };
    const bUid = fiberItem.subSlots && fiberItem.subSlots.battery;
    const bItem = bUid ? inv.items.get(bUid) : null;
    result.exo = {
      item: fiberItem, def: fiberDef,
      battery: bItem || null,
      energy: bItem && !bItem.damaged ? Math.max(0, bItem.dur || 0) : 0,
      active: !fiberItem.damaged && !!bItem && !bItem.damaged && (bItem.dur || 0) > 0,
    };
  } else {
    result.exo = null;
  }
  return result;
}

  // 旧存档迁移：插板原本占独立 vestPlate 槽，现在必须并进护甲纤维。
  // 实际逻辑在模块级 migratePlateToFiber()，大厅与战局共用同一套迁移。
  _migratePlateToFiber(inv) {
    migratePlateToFiber(inv);
  }

  // ★ 装备槽是护甲唯一真相源：换甲/脱甲后必须重建 player.armor。
  //   旧版只在出生时构建一次，导致“脱掉的甲仍在承伤、背包里的甲掉耐久”。
  _syncArmorFromInventory() {
    const p = this.player;
    if (!p) return;
    if (p._mimicUntil && this.time < p._mimicUntil) return; // 拟载期间保持 BYinC
    const inv = this.engine.app ? this.engine.app.inventory : null;
    if (!inv) return;
    this._migratePlateToFiber(inv);
    // ★ 旧存档可能把插板错误塞进外骨骼：外骨骼没有插板槽，
    //   启动时把板退回背包，避免详情里点到“外骨骼里的插板”却显示纤维。
    const exoUid = inv.equipped.vestFiber;
    const exoItem = exoUid ? inv.items.get(exoUid) : null;
    const exoDef = exoItem ? this.engine.content.get('vestFiber', exoItem.defId) : null;
    if (exoDef && exoDef.exoskeleton && exoItem.subSlots && exoItem.subSlots.plate) {
      const pid = inv.detachSubSlot(exoUid, 'plate');
      if (pid) {
        let moved = false;
        for (const t of ['bag', 'chest', 'pocket', 'safe']) {
          if (inv.addToContainer(t, pid, { ignoreWeight: true }).ok) { moved = true; break; }
        }
        if (!moved) moved = inv.addToContainer('stash', pid, { ignoreWeight: true }).ok;
        if (!moved) {
          // 连仓库都放不下：退回独立 vestPlate 槽，不把物品丢进虚空
          inv.equipped.vestPlate = pid;
          inv.parentOf.set(pid, 'eq:vestPlate');
        }
      }
    }
    const armor = this._buildArmorFromInventory(inv);
    if (armor) {
      p.armor = armor;
      p.exo = armor.exo || null;
      if (p.status) {
        p.status.immuneBurn = !!p.exo;
        if (p.exo) {
          p.status.burningParts = {};
          p.status.removeEffect('burning');
          p.status.removeEffect('burnShock');
        }
      }
      this._syncExoMounts();
    }
  }

  _buildSkills(skillIds){
    const result = [];
    for (let i = 0; i < skillIds.length; i++) {
      const def = this.engine.content.get('skills', skillIds[i]);
      if (!def) continue;
      result.push({ id: skillIds[i], def, ready: true, cd: 0, slot: i });
    }
    return result;
  }

  _spawnEnemies(){
  // ★ 可行走的现场不刷普通敌人：街区里只有平民与剧情 NPC。
  if (this.peaceful) return;
  // ★ 主模式空图（storyOnly）不刷普通敌人：剧情由 storyTriggers 驱动。
  if (this.mapSpec && this.mapSpec.storyOnly) return;
  const specs = this.engine.content.all('enemies').filter(s => !s.moment);
  if (!specs.length) return;
  const count = this.mapSpec.enemyCount || 12;
  const half = this.mapSpec.size / 2 - 6;
  // ★ 敌人数量由地图布置决定，敌人属性由兵种体质决定；这里不再应用难度倍率。
  const diffMul = 1;
  const playerSpawn = this._playerSpawnPos || { x: 0, z: 0 };
  // ★ 出生安全区：正式图 60m 内不生成普通敌人，避免一进场就被多队夹击。
  const safeRadius = this.training ? 0 : 60;
  const minPlayerDist = safeRadius;

  // ★ 每张正式地图一个 Boss：取离玩家出生点最远的既有防区作为 Boss 区域，
  //   避免把 Boss 刷在出生点脸上，也不依赖手写坐标。
  if (!this.training && this.mapSpec.boss && this._enemySpawnPositions && this._enemySpawnPositions.length) {
    const bossSpec = this.engine.content.get('enemies', this.mapSpec.boss);
    if (bossSpec) {
      let anchor = this._enemySpawnPositions[0];
      let best = -1;
      for (const p of this._enemySpawnPositions) {
        const d = Math.hypot(p.x - playerSpawn.x, p.z - playerSpawn.z);
        if (d > best) { best = d; anchor = p; }
      }
      const bx = Math.max(-half, Math.min(half, anchor.x + 3));
      const bz = Math.max(-half, Math.min(half, anchor.z + 3));
      this._spawnEnemy(bossSpec, bx, bz, diffMul, {
        ...anchor,
        x: bx, z: bz,
        squad: 'boss',
        homeX: bx, homeZ: bz,
        patrolRadius: 18,
      });
    }
  }

  // ★ 地图 JSON 提供了具体兵种/小队/防区时，按布置生成
  if (this._enemySpawnPositions && this._enemySpawnPositions.length) {
    const spawnList = (this.mapSpec && this.mapSpec.raidLimit)
      ? this._enemySpawnPositions.slice(0, this.mapSpec.raidLimit)
      : this._enemySpawnPositions;
    let placed = 0;
    for (const pos of spawnList) {
      // 布置点如果离玩家出生点太近，直接跳过；不足的数量由后面的远处补位补上。
      if (Math.hypot(pos.x - playerSpawn.x, pos.z - playerSpawn.z) < safeRadius) continue;
      let spec = pos.spec ? this.engine.content.get('enemies', pos.spec) : null;
      if (!spec && pos.faction) {
        const pool = specs.filter(s => s.faction === pos.faction);
        if (pool.length) spec = pool[Math.floor(Math.random() * pool.length)];
      }
      if (!spec) spec = specs[Math.floor(Math.random() * specs.length)];
      this._spawnEnemy(spec, pos.x, pos.z, diffMul, pos);
      placed++;
    }
    // ★ 地图布置点不够时，在原有防区附近补巡逻单位；
    //   只做小幅偏移，保持“各阵营守自己区域”的分布，不再整图乱刷。
    //   补位同样避开出生安全区，否则前面刚过滤掉，后面又刷回来。
    const need = Math.max(0, count - placed);
    for (let i = 0; i < need; i++) {
      const pos = spawnList[i % spawnList.length];
      const ang = Math.random() * Math.PI * 2;
      const rad = 5 + Math.random() * 9;
      const ex = pos.x + Math.cos(ang) * rad;
      const ez = pos.z + Math.sin(ang) * rad;
      if (Math.hypot(ex - playerSpawn.x, ez - playerSpawn.z) < safeRadius) continue;
      let spec = pos.spec ? this.engine.content.get('enemies', pos.spec) : null;
      if (!spec) spec = specs[Math.floor(Math.random() * specs.length)];
      this._spawnEnemy(spec, ex, ez, diffMul, {
        ...pos,
        x: ex, z: ez,
        squad: pos.squad ? pos.squad + '-r' : null,
      });
    }
    return;
  }

  // 无布局时的兜底：尽量远离出生点，并按阵营轮换
  const factions = ['nipsel', 'bank', 'unknown'];
  for (let i = 0; i < count; i++) {
    const faction = factions[i % factions.length];
    const pool = specs.filter(s => s.faction === faction);
    const spec = pool.length ? pool[Math.floor(Math.random() * pool.length)] : specs[i % specs.length];
    let ex, ez, tries = 0;
    do {
      ex = (Math.random() * 2 - 1) * half;
      ez = (Math.random() * 2 - 1) * half;
      tries++;
    } while ((Math.hypot(ex - playerSpawn.x, ez - playerSpawn.z) < minPlayerDist) && tries < 80);
    this._spawnEnemy(spec, ex, ez, diffMul, { faction });
  }
}

  _spawnEnemy(spec, x, z, diffMul, spawnInfo = {}){
  // ★ 难度不再参与敌人属性。血量、护甲、伤害全部来自 content 的体质/装备数据：
  //   spec.hp 就是该兵种的体质基准，Boss/精英靠 armorDurMul、头甲和武器而非倍率变强。
  //   diffMul 仅为旧调用签名兼容保留，后续增援也不继承任何难度倍率。
  const statMul = 1;

  const mesh = this.engine.meshes.build('enemy', spec);
  mesh.traverse(obj => {
    if (obj.isMesh) obj.material = obj.material.clone();
  });
  // ★ Boss 地面信标：属于调试/辅助信息，默认关闭；在设置里开启后才显示。
  if (spec.boss && this.engine.profile.get('visual.bossMarkers', false)) {
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.5, 0.9, 42, 10, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xff3030, transparent: true, opacity: 0.075, depthWrite: false, side: THREE.DoubleSide })
    );
    beam.position.y = 21;
    beam.userData.isBossBeacon = true;
    mesh.add(beam);
    const groundRing = new THREE.Mesh(
      new THREE.RingGeometry(2.0, 2.35, 30),
      new THREE.MeshBasicMaterial({ color: 0xff3030, transparent: true, opacity: 0.55, side: THREE.DoubleSide })
    );
    groundRing.rotation.x = -Math.PI / 2;
    groundRing.position.y = 0.04;
    groundRing.userData.isBossBeacon = true;
    mesh.add(groundRing);
  }
  this.engine.renderer.scene.add(mesh);

  // ★ 碰撞高度与视觉模型对齐（视觉 2.325，碰撞 2.4）
  const body = this.physics.add(new Body({
    x, z,
    y: 1.2,
    height: 2.4,
    radius: spec.boss ? 0.85 : (spec.moment ? 0.6 : 0.5),
    // Boss 质量更大：不会被玩家随手推着走，但 Boss 自己也会在贴身时主动让位
    mass: spec.moment ? 260 : (spec.boss ? 150 : 60),
    restitution: 0.1,
    friction: 5,
    userData: { type: 'enemy' },
  }));

  // ★ 特殊兵种抽取：spec.special 是一层“额外配装档”，未抽中时完全回退到基础 gear。
  //   战术机动人员靠它获得双持特种武器 + 龙息/玻纤弹 + 更高护甲的装备组合。
  const special = (spec.special && Math.random() < (spec.special.chance !== undefined ? spec.special.chance : 0.5))
    ? spec.special : null;
  const gearArmor = (special && special.armor) || (spec.gear && spec.gear.armor);

  // ★ 根据 gear.armor 构造敌人护甲（和玩家同结构）
  const armor = {
    shell: { lv: 0, dur: 0, max: 0 },
    visor: { lv: 0, dur: 0, max: 0 },
    fiber: { lv: 0, dur: 0, max: 0 },
    plate: { lv: 0, dur: 0, max: 0 },
  };
  if (gearArmor) {
    // ★ Boss/精英护具更厚：耐久倍率 / 头部护具等级都来自 content 数据，不在代码里写死。
    const armorDurMul = spec.armorDurMul || (spec.boss ? 2 : 1);
    const headArmorLv = spec.headArmor || (spec.boss ? 4 : 0);
    for (const slot in armor) {
      const g = gearArmor[slot];
      // 外骨骼 Boss 的纤维层就是外骨骼本体，不再生成第二件幽灵纤维
      if (slot === 'fiber' && spec.exo) continue;
      if (g && g.lv > 0) {
        const lv = (slot === 'shell' || slot === 'visor') ? Math.max(g.lv, headArmorLv) : g.lv;
        const armorDef = this.engine.content.get('armor', 'lv' + lv);
        const maxDur = 100 * armorDurMul;
        armor[slot] = {
          lv, dur: maxDur, max: maxDur,
          // 头部护具等级被 Boss 数据抬高时，战利品也要跟着换成同一等级，避免“身上 lv5、尸体掉 lv4”
          defId: (slot === 'shell' || slot === 'visor') ? ('lv' + lv) : g.defId,
          red: armorDef && typeof armorDef.red === 'number' ? armorDef.red : undefined,
        };
      }
    }
  }

  const isPrazer = !!spec.prazer;
  const maxCoup = isPrazer ? 100 : 0;

  // ★ 武器组：主武器 + 备用武器 + 近战。AI 会按距离/弹量自动切换
  const weaponIds = [];
  if (special && Array.isArray(special.weaponSets) && special.weaponSets.length) {
    const set = special.weaponSets[Math.floor(Math.random() * special.weaponSets.length)];
    weaponIds.push(...set);
  } else if (Array.isArray(spec.weaponSets) && spec.weaponSets.length) {
    const set = spec.weaponSets[Math.floor(Math.random() * spec.weaponSets.length)];
    weaponIds.push(...set);
  } else if (Array.isArray(spec.weapons) && spec.weapons.length) {
    weaponIds.push(...spec.weapons);
  } else if (Array.isArray(spec.weaponOptions) && spec.weaponOptions.length) {
    weaponIds.push(spec.weaponOptions[Math.floor(Math.random() * spec.weaponOptions.length)]);
  } else if (spec.weapon) {
    weaponIds.push(spec.weapon);
  }
  // AI 只实际使用主/副两把枪；多出来的配置不入库，避免背包放不下的幽灵物品
  if (weaponIds.length > 2) weaponIds.length = 2;
  // 先配对 id 与运行时，避免某个武器定义缺失时 built 下标错位、把 A 枪的弹链装到 B 枪上
  const builtPairs = weaponIds.map(id => ({ id, w: this._buildWeapon(id) })).filter(p => p.w);
  const built = builtPairs.map(p => p.w);
  // ★ 特种弹药：抽中 special 时把弹链整体换成对应口径的特殊弹（龙息/玻纤等），
  //   这样 AI 从第一发开始就真的在使用特殊弹药，而不是只在尸体上塞一盒。
  if (special && special.ammo) {
    for (const w of built) {
      if (!w || !w.def) continue;
      const ammoId = special.ammo[w.def.ammoType];
      const ad = ammoId ? this.engine.content.get('ammo', ammoId) : null;
      if (!ad || ad.caliber !== w.def.ammoType) continue;
      w.loaded.queue = new Array(w.magCap).fill(ammoId);
      w.loaded.qty = w.magCap;
      w.loaded.ammoType = ammoId;
      w.specialAmmoId = ammoId;
    }
  }
  // ★ AI 库存必须早于敌人对象创建：武器 item、弹匣、配件都要先落进 lootInv，
  //   再从这里重建运行时，保证“AI 手里那把枪”和“尸体上那把枪”是同一件物品。
  const lootInv = new Inventory(this.engine.content);
  for (const pair of builtPairs) this._equipAIWeapon(lootInv, pair, spec);
  for (let i = 0; i < builtPairs.length; i++) built[i] = builtPairs[i].w;
  const primary = built[0] || null;
  const secondary = built[1] || null;
  const meleeDef = this.engine.content.get('melee', spec.melee || 'knife');
  const melee = meleeDef ? { def: meleeDef, fireCd: 0, isMelee: true, mag: Infinity, reserve: 0 } : null;
  const weapons = { primary, secondary, melee };
  const startWeapon = primary || secondary || melee;

  const enemy = {
    mesh, body, spec,
    faction: spec.faction || 'nipsel',
    squad: spawnInfo.squad || spec.squad || null,
    home: { x: spawnInfo.homeX !== undefined ? spawnInfo.homeX : x, z: spawnInfo.homeZ !== undefined ? spawnInfo.homeZ : z },
    patrolRadius: spawnInfo.patrolRadius || spec.patrolRadius || 14,
    hp: spec.hp * statMul,
    maxHp: spec.hp * statMul,
    // ★ 体质倍率：EntityStatus 只读实体上的 partScale；旧版只写了 spec.bossPartScale
    //   导致 Boss 部位倍率永远不生效。这里只透传显式 partScale，避免顺手改 Boss 平衡。
    partScale: spec.partScale || 1,
    // ★ 后续召唤增援继承的是兵种体质，不是难度倍率
    diffMul: 1,
    bossProfile: spec.id || null,
    angle: spawnInfo.angle !== undefined ? spawnInfo.angle : Math.random() * Math.PI * 2,
    weapons,
    weapon: startWeapon,
    currentSlot: primary ? 'primary' : (secondary ? 'secondary' : 'melee'),
    _weaponLock: 0,
    fireCd: 0.5 + Math.random() * 1.0,
    alive: true,
    awareness: 0,
    state: 'patrol',
    stateT: 0,
    wanderT: 1 + Math.random() * 2,
    wanderDir: Math.random() * Math.PI * 2,
    strafeDir: Math.random() < 0.5 ? 1 : -1,
    strafeT: 0.7 + Math.random() * 1.2,
    hitFlash: 0,
    trainingDummy: this.kind === 'training' && !spawnInfo.combatAI,
    _damageFromPlayer: 0,
    _lastDamageDealt: 0,
    _lastDamageByPlayer: false,
    armor,
    coupling: maxCoup,
    maxCoupling: maxCoup,
    protection: null,
    protectionHold: false,
    limbDamage: 0,
    speedMul: 1,
    charSpec: { prazer: isPrazer, A: spec.A || 0, hp: spec.hp },
    status: new EntityStatus(spec, isPrazer),
    lootInv
  };
  // ★ Boss 外骨骼：与玩家同规则的能量抵消层（每点 50J，最多吸收 78%）。
  if (spec.exo) {
    const cap = spec.exo.battery || 460;
    enemy.exo = {
      active: true,
      battery: { dur: cap, durMax: cap, damaged: false },
      item: { dur: 1200, durMax: 1200, damaged: false },
      energy: cap,
    };
    // 外骨骼 Boss 会使用头显：索敌/瞄准时视为已接入光学链路
    enemy.exoVisor = true;
  } else {
    enemy.exo = null;
  }
  if (spec.boss) {
    enemy.isBoss = true;
    enemy.bossTitle = spec.name;
    enemy._missileAt = this.time + 4 + Math.random() * 4;
  }
  if (spec.civilian) {
    enemy.isCivilian = true;
    enemy.state = 'patrol';
    enemy.awareness = 0;
  }
  if (spec.moment) {
    enemy.isMoment = true;
    enemy.passiveMoment = spec.passiveMoment !== false;
    enemy.momentRole = spec.momentRole || spec.id || 'moment';
  }
  if (enemy.status) {
    // ★ 外骨骼单位全身密封：免疫着火；Boss 另外有燃烧/伤害抗性，避免被一枪龙息烧死。
    enemy.status.immuneBurn = !!enemy.exo;
    enemy.status.burnResist = spec.boss ? 0.65 : 0;
    // ★ 体质抗性从 content 读取；Boss/Moment 等重装单位可单独覆盖
    enemy.status.damageResist = spec.damageResist || (spec.boss ? 0.65 : 1);
  }
  body.userData.ref = enemy;

  // ★ 初始化敌人库存：主武器、备用武器、护甲、胸挂背包、备弹
  //   武器 item 已在生成运行时前创建好（含弹匣与配件），这里只负责装备/收纳。
  enemy._wUids = { extra: [] };
  builtPairs.forEach((pair, idx) => {
    if (!pair.uid) return;
    if (idx === 0) {
      lootInv.equip('main', pair.uid);
      enemy._wUids.primary = pair.uid;
    } else {
      if (idx === 1) enemy._wUids.secondary = pair.uid;
      enemy._wUids.extra.push(pair.uid);
    }
  });

  if (gearArmor) {
    const map = { shell: 'helmetShell', visor: 'helmetVisor', fiber: 'vestFiber', plate: 'vestPlate' };
    for (const s in map) {
      const g = gearArmor[s];
      if (s === 'fiber' && spec.exo) continue; // Boss 外骨骼单独生成
      if (g && g.lv > 0) {
        const aUid = lootInv.createItem(map[s], g.defId);
        if (aUid) {
          const r = lootInv.equip(map[s], aUid);
          // 插板没有护甲纤维可装时，放进背包；背包也满则销毁，避免幽灵物品
          if (!r.ok && !lootInv.addToContainer('bag', aUid).ok) lootInv.destroyItem(aUid);
        }
      }
    }
  }
  // ★ 携带外骨骼的 Boss：尸体上能摸到本体 + 科技电池（电池不可修补，打完基本见底）
  if (spec.exo) {
    const exoUid = lootInv.createItem('vestFiber', 'exo_nipsel');
    if (exoUid) {
      const r = lootInv.equip('vestFiber', exoUid);
      if (!r.ok) lootInv.addToContainer('bag', exoUid);
      const cellUid = lootInv.createItem('battery', 'exo_cell_hi');
      if (cellUid) {
        const er = lootInv.attachToSubSlot(exoUid, 'battery', cellUid);
        if (!er.ok) { if (!lootInv.addToContainer('bag', cellUid).ok) lootInv.destroyItem(cellUid); }
      }
    }
  }
  // 近战武器实物：Boss 的黑奈·夜切会掉在尸体上
  if (spec.melee) {
    const mUid = lootInv.createItem('melee', spec.melee);
    if (mUid) {
      const r = lootInv.equip('melee', mUid);
      if (!r.ok && !lootInv.addToContainer('bag', mUid).ok) lootInv.destroyItem(mUid);
    }
  }

  const chestUid = lootInv.createItem('chestRig', 'large');
  if (chestUid) lootInv.equip('chestRig', chestUid);
  const bagUid = lootInv.createItem('backpack', 'medium');
  if (bagUid) lootInv.equip('backpack', bagUid);

  // 备用/额外武器塞进背包，尸体上能搜到
  for (const extraUid of enemy._wUids.extra) {
    if (!lootInv.addToContainer('bag', extraUid).ok
        && !lootInv.addToContainer('chest', extraUid).ok) {
      lootInv.destroyItem(extraUid);
    }
  }

  // 往他包里塞点备弹：普通兵 90 发；特种兵塞 60 发对应特殊弹，玩家可以缴获
  for (const w of [primary, secondary]) {
    if (!w || !w.def) continue;
    // ★ 榴弹炮不使用 ammo 表，备弹是真实投掷物；没有实物就无法换弹。
    if (w.def.launcher) {
      for (let i = 0; i < 8; i++) {
        const nadeUid = lootInv.createItem('nade', 'gl_he');
        if (nadeUid && !lootInv.addToContainer('chest', nadeUid).ok
            && !lootInv.addToContainer('bag', nadeUid).ok) lootInv.destroyItem(nadeUid);
      }
      w._aiReserve = 8;
      continue;
    }
    const ammoId = w.specialAmmoId || w.def.ammoType;
    const ammoUid = lootInv.createItem('ammo', ammoId, { qty: w.specialAmmoId ? 60 : 90 });
    if (ammoUid && !lootInv.addToContainer('chest', ammoUid).ok
        && !lootInv.addToContainer('bag', ammoUid).ok) lootInv.destroyItem(ammoUid);
    // ★ 影子备弹：与真实库存同步扣减，但即使容器状态异常也能保证换弹链不断。
    w._aiReserve = w.def.launcher ? 8 : (w.specialAmmoId ? 60 : 90);
  }

  // ★ 投掷物：按 spec.gear.nades / special.nades 生成真实物品。
  //   AI 从 lootInv 里取用，扔出去消耗实物；玩家击杀后能搜到剩下的。
  const nadeIds = (special && special.nades) || (spec.gear && spec.gear.nades) || [];
  for (const nadeId of nadeIds) {
    const nadeUid = lootInv.createItem('nade', nadeId);
    if (!nadeUid) continue;
    if (!lootInv.addToContainer('chest', nadeUid).ok
        && !lootInv.addToContainer('bag', nadeUid).ok) lootInv.destroyItem(nadeUid);
  }
  if (nadeIds.length) {
    // 开局至少给 5 秒思考时间，不会一见面就扔雷
    enemy._nadeCd = 5 + Math.random() * 6;
  }

  // ★ 基础药品：敌我都带一点，用于互相救治/自愈
  //   普通兵至少 1 条绷带；精锐/队长/机动/警卫多一个手术包；友方 AI 多一个血浆袋。
  if (!this.training) {
    const strongMed = ['elite', 'leader', 'mobile', 'guard', 'boss'].includes(spec.rank);
    const medIds = spec.rank === 'ally'
      ? ['bandage', 'bandage', 'blood_pack', 'surgical_kit']
      : (strongMed ? ['bandage', 'blood_pack', 'surgical_kit'] : ['bandage', 'bandage']);
    for (const medId of medIds) {
      const mUid = lootInv.createItem('medical', medId);
      if (!mUid) continue;
      if (!lootInv.addToContainer('chest', mUid).ok
          && !lootInv.addToContainer('bag', mUid).ok) lootInv.destroyItem(mUid);
    }
  }

  // ★ 普通敌人也会在包里随机塞价值品：装备之外还有搜刮收益。
  if (!this.training) {
    const vals = (this.engine.content.all('valuables') || []).filter(v => !v.asc);
    if (vals.length) {
      const rolls = Math.random() < 0.55 ? 1 + (Math.random() < 0.25 ? 1 : 0) : 0;
      for (let i = 0; i < rolls; i++) {
        const v = vals[Math.floor(Math.random() * vals.length)];
        const vUid = lootInv.createItem('valuables', v.id, { lockValue: true });
        if (!vUid) continue;
        if (!lootInv.addToContainer('bag', vUid).ok
            && !lootInv.addToContainer('chest', vUid).ok) lootInv.destroyItem(vUid);
      }
    }
  }

  // ★ Boss 额外战利品：更高价值与更多件数，鼓励冒险击杀。
  if (spec.boss) {
    const valuables = (this.engine.content.all('valuables') || []).filter(v => !v.asc);
    const pool = valuables.filter(v => ['L2', 'L3', 'L4', 'L5', 'INC'].includes(v.rarity));
    const use = pool.length ? pool : valuables;
    const n = Math.max(3, spec.lootBonus || 5);
    for (let i = 0; i < n && use.length; i++) {
      const v = use[Math.floor(Math.random() * use.length)];
      const vUid = lootInv.createItem('valuables', v.id, { lockValue: true });
      if (!vUid) continue;
      if (!lootInv.addToContainer('bag', vUid).ok
          && !lootInv.addToContainer('chest', vUid).ok) lootInv.destroyItem(vUid);
    }
  }

  // ★ 收集轮廓流光（非 Prazer 时为空数组）
  enemy.glowMeshes = [];
  enemy.mesh.traverse(obj => {
    if (obj.isMesh && obj.name === '__prazer_glow__') enemy.glowMeshes.push(obj);
  });
  enemy._lastCoupling = enemy.coupling;
  enemy._glowTimer = 0;
  if (this.training && enemy.trainingDummy) this._configureTrainingDummy(enemy);

  this.enemies.push(enemy);
  if (spec.boss) {
    setTimeout(() => { if (enemy.alive && this.running) this._bossSpeak(enemy, 'spawn'); }, 900);
  }
  if (spec.boss && this.engine.profile.get('visual.bossMarkers', false)) {
    const bossName = this.engine.i18n.t(spec.name || 'Boss');
    this.addAlert(0, 'Boss 区域：' + bossName + '（小地图红点 / 红色光柱）', 10);
    this._log('Boss 已进入战区：' + bossName, 'r');
  }
}

  // ★ 匹配友方 AI：用玩家的装备等级/武器价值作为参照，避免“队友一身顶级、玩家一身破烂”
  _allyArmorFromPlayer(inv) {
    const fromUid = (uid, fallbackId) => {
      const item = uid && inv && inv.items.get(uid);
      const def = item && inv.getDef(item);
      // 外骨骼本体不复制给队友；队友只按常规 4 级复合护甲配装。
      // ★ 不存在“队友版外骨骼”：外骨骼是唯一一件，队友只接收降级后的战术信息。
      if (def && def.exoskeleton) return { defId: 'lv4', lv: 4 };
      // ★ 队友自带基础战术护具：不因为队长裸装就完全无甲冲脸。
      //   仍然沿用玩家护具等级，只把下限抬到 3 级，避免开局对枪被秒。
      // 队友是长期出勤的精锐，基础护具下限抬到 4 级；仍然沿用玩家护具上限。
      const lv = Math.max(4, def && def.armorLv ? def.armorLv : 0);
      return { defId: 'lv' + lv, lv };
    };
    // 插板在 4.x 之后位于 fiber.subSlots.plate，不再占独立 vestPlate 槽
    const fiberUid = inv && inv.equipped.vestFiber;
    const fiberItem = fiberUid && inv.items.get(fiberUid);
    const plateUid = (fiberItem && fiberItem.subSlots && fiberItem.subSlots.plate)
      || (inv && inv.equipped.vestPlate);
    return {
      shell: fromUid(inv && inv.equipped.helmetShell, 'lv3'),
      visor: fromUid(inv && inv.equipped.helmetVisor, 'lv3'),
      fiber: fromUid(inv && inv.equipped.vestFiber, 'lv3'),
      plate: fromUid(plateUid, 'lv3'),
    };
  }

  _spawnAllies(onlyMissing = false) {
    this._alliesSpawned = true;
    const p = this.player;
    if (!p || !p.body) return;
    const inv = this.engine.app && this.engine.app.inventory;
    const content = this.engine.content;
    // 玩家当前的主/副武器与护甲等级就是“我方装备价值”的参照
    const mainUid = inv && inv.equipped.main;
    const sideUid = inv && inv.equipped.side;
    const mainItem = mainUid && inv.items.get(mainUid);
    const sideItem = sideUid && inv.items.get(sideUid);
    const mainId = mainItem && mainItem.table === 'weapons' ? mainItem.defId : null;
    const sideId = sideItem && sideItem.table === 'weapons' ? sideItem.defId : null;
    const armor = this._allyArmorFromPlayer(inv);
    // ★ 主模式：优先使用存档里已经入队的角色；Straight/未入队时才随机。
    const rosterIds = this.engine.app && typeof this.engine.app.getPartyRoster === 'function'
      ? this.engine.app.getPartyRoster().map(r => r.id) : [];
    // ★ onlyMissing：剧情中途有人入队时，只补新成员，不把已经在场的队友重新生成一遍。
    const existingIds = new Set((this.allies || []).map(a => a && a.charId).filter(Boolean));
    const allyPool = (rosterIds.length ? rosterIds : ['kate', 'lingna', 'buwen'])
      .filter(id => id !== this.charId && (!onlyMissing || !existingIds.has(id)));
    if (!allyPool.length) return;
    const baseIndex = (this.allies || []).length;
    for (let i = allyPool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const t = allyPool[i]; allyPool[i] = allyPool[j]; allyPool[j] = t;
    }
    const charIds = allyPool.slice(0, Math.min(2, allyPool.length));
    const names = [];
    for (let i = 0; i < charIds.length; i++) {
      const char = content.get('characters', charIds[i]);
      if (!char) continue;
      const useRosterGear = rosterIds.length > 0;
      const _pg = useRosterGear && this.engine.app && this.engine.app.asakaSave
        ? ((this.engine.app.asakaSave.data.partyGear || {})[charIds[i]] || {}) : {};
      const weaponId = useRosterGear ? (_pg.main || char.weapon) : (mainId || char.weapon);
      const sidearmId = useRosterGear ? (_pg.side || char.sidearm) : (sideId || char.sidearm);
      const spec = {
        name: char.name, tag: char.tag,
        faction: 'player', group: 'player', rank: 'ally',
        // ★ 队友是长期出勤的强力 AI：体质按角色本体，不靠难度补正；
        //   命中率单独给出，弥补玩家武器/护甲与 AI 散布模型之间的落差。
        // ★ 队友是高智商精锐：更强体质、更高命中，但仍然会被打死（不是无敌）。
        hp: Math.max(165, char.hp || 115), speed: char.speed || 4.8, radius: char.radius || 1.15,
        // 精锐体质：部位耐久/血容量 ×1.2，仍然会被集中火力打死。
        partScale: 1.2,
        acc: charIds[i] === 'kate' ? 0.96 : (charIds[i] === 'buwen' ? 0.9 : 0.93),
        color: char.color || 0x66ccff,
        weapons: [weaponId, sidearmId].filter((v, idx, arr) => v && arr.indexOf(v) === idx),
        ai: {
          aggression: 0.82, composure: 0.9, perception: 0.88,
          opportunism: 0.8, keepDistance: charIds[i] === 'kate' ? 30 : (charIds[i] === 'buwen' ? 8 : 14),
          meleeBias: 0.35, switchBias: 0.85, grenade: 0.78,
        },
        // 队友带两枚破片：AI 有实物库存才会进入 nade 状态，扔一枚少一枚
        gear: { armor, nades: ['frag', 'frag', 'smoke'] },
        alertness: char.alertness || 2,
        charId: charIds[i],
        skills: char.skills || [],
        prazer: !!char.prazer, A: char.A || 0,
      };
      // ★ 神庙获得的 Prazing 技巧按角色读取，并在队友身上实际生效一部分。
      const _attrs = this.engine.app && this.engine.app.asakaSave
        ? ((this.engine.app.asakaSave.data.attributes || {})[charIds[i]] || {}) : {};
      const _praz = Array.isArray(_attrs.prazing) ? _attrs.prazing : [];
      // ★ Prazing 技巧的实战效果统一读 content.prazing[*].combat，禁止在这里再写第二套数值。
      let _prazBlast = 0, _prazMelee = 0, _prazStatus = 0, _prazSense = 0;
      for (const pid of _praz) {
        const pd = content.get('prazing', pid);
        const cb = pd && pd.combat;
        if (!cb) continue;
        if (cb.moveMul) spec.speed = (spec.speed || 5) * cb.moveMul;
        if (cb.perception) spec.ai.perception = Math.min(1, (spec.ai.perception || 0.8) + cb.perception);
        if (cb.blastResist) _prazBlast = Math.max(_prazBlast, cb.blastResist);
        if (cb.meleeResist) _prazMelee = Math.max(_prazMelee, cb.meleeResist);
        if (cb.statusResist) _prazStatus = Math.max(_prazStatus, cb.statusResist);
        if (cb.woundedSense) _prazSense = Math.max(_prazSense, cb.woundedSense);
      }
      spec.statusResist = Math.max(spec.statusResist || 0, _prazStatus);
      spec.prazingBlastResist = _prazBlast;
      spec.prazingMeleeResist = _prazMelee;
      spec.prazingWoundedSense = _prazSense;
      const ang = (p.angle || 0) + (i === 0 ? 2.35 : -2.35);
      const plan = this.engine.app && this.engine.app._deploymentOffsets;
      const off = plan && plan[charIds[i]];
      // ★ 出战规划板给的是地图绝对坐标（off.abs）；旧阵型按钮给的是相对偏移（off.x/z）。
      let px, pz;
      if (off && off.abs && Number.isFinite(Number(off.abs.x)) && Number.isFinite(Number(off.abs.z))) {
        px = Number(off.abs.x); pz = Number(off.abs.z);
      } else {
        px = p.body.position.x + (off ? Number(off.x) || 0 : Math.cos(ang) * 3.4);
        pz = p.body.position.z + (off ? Number(off.z) || 0 : Math.sin(ang) * 3.4);
      }
      this._spawnEnemy(spec, px, pz, 1, {
        faction: 'player', squad: 'ally', angle: p.angle || 0, patrolRadius: 800,
      });
      const ally = this.enemies[this.enemies.length - 1];
      if (!ally) continue;
      ally.isAlly = true;
      // ★ 出战规划板指定的角色/战术：只改 AI 距离、侵略性与职责，不额外加血量。
      const _pr = (this.engine.app && this.engine.app._deploymentRoles && this.engine.app._deploymentRoles[charIds[i]]) || null;
      const _role = _pr ? _pr.role : '';
      const _tactic = _pr ? _pr.tactic : '';
      // ★ AI 参数挂在 spec.ai（AISystem 读 enemy.spec.ai），不是 enemy.ai。
      const _ai = (ally.spec && ally.spec.ai) ? ally.spec.ai : null;
      if (_ai) {
        if (_role === 'sniper') { _ai.keepDistance = 32; _ai.aggression = 0.55; _ai.composure = 0.95; }
        else if (_role === 'assault') { _ai.keepDistance = 10; _ai.aggression = 0.95; }
        else if (_role === 'support') { _ai.keepDistance = 18; _ai.grenade = 0.92; }
        else if (_role === 'recon') { _ai.perception = Math.min(1, (_ai.perception || 0.85) + 0.1); _ai.keepDistance = 22; }
        else if (_role === 'shield') { _ai.keepDistance = 6; _ai.aggression = 0.9; }
        if (_tactic === 'suppress') { _ai.keepDistance = Math.max(_ai.keepDistance || 14, 25); _ai.aggression = 0.7; }
        if (_tactic === 'hunt') { _ai.aggression = 0.95; _ai.opportunism = 0.95; }
        if (_tactic === 'flank') { _ai.keepDistance = Math.max(_ai.keepDistance || 14, 22); }
      }
      if (_tactic === 'hold') { ally.home = { x: px, z: pz }; ally.patrolRadius = 8; ally.state = 'prep'; ally._prepUntil = this.time + 5; }
      if (_tactic === 'flank') ally._flank = true;
      if (_tactic === 'hunt') ally._huntOrder = true;
      ally.planRole = _role; ally.planTactic = _tactic;
      ally.allyRole = _role === 'support' ? 'medic' : (i === 0 ? 'assault' : 'medic');
      ally.statusResist = Math.max(ally.statusResist || 0, spec.statusResist || 0);
      ally.prazingBlastResist = spec.prazingBlastResist || 0;
      ally.prazingMeleeResist = spec.prazingMeleeResist || 0;
      ally.prazingWoundedSense = spec.prazingWoundedSense || 0;
      ally.allyIndex = baseIndex + i;
      ally.allyName = this.engine.i18n.t(char.name);
      // ★ 队伍持续状态、角色面板、装备建议都用 charId 对齐；
      //   旧版实体上没有 charId，serializeParty 退回翻译后的名字，面板会查不到部位伤。
      ally.charId = charIds[i];
      // ★ 开局先“整备/观察”：找附近掩体蹲下、检查弹匣与周围，而不是一落地就冲。
      ally.state = 'prep';
      ally._prepUntil = this.time + 7 + i * 2.5;
      ally._prepLookAt = this.time + 1.2;
      ally.patrolRadius = 800;
      ally.home = { x: p.body.position.x, z: p.body.position.z };
      ally._allyMarkCd = 0;
      ally._allyAidCd = 0;
      ally._allyPlanCd = 0;
      ally._allySpotCd = 0;
      ally._allyLowSaid = false;
      ally.skillDefs = (char.skills || []).map(id => content.get('skills', id)).filter(Boolean);
      ally._skillReady = {};
      this.allies.push(ally);
      names.push(ally.allyName);
    }
    if (names.length) {
      this._squadSay('队伍', this._dlg('ally.join', { names: names.join('、') }));
    }
  }

  _spawnTrainingAI(kind = 'enemy', specId = null) {
    if (!this.training) return false;
    const p = this.player;
    if (!p || !p.body) return false;
    const content = this.engine.content;
    let spec = null;
    const ang = p.angle || 0;
    let sx = p.body.position.x + Math.sin(ang) * 10;
    let sz = p.body.position.z - Math.cos(ang) * 10;
    // 找一块不在墙里的落点；训练场箱子多，不能只看一个方向
    let free = !this._pointBlocked(sx, 1.2, sz, 0.9);
    for (let i = 0; i < 24 && !free; i++) {
      const a = ang + i * 0.55;
      const r = 4 + (i % 8) * 1.6;
      sx = p.body.position.x + Math.sin(a) * r;
      sz = p.body.position.z - Math.cos(a) * r;
      free = !this._pointBlocked(sx, 1.2, sz, 0.9);
    }
    if (!free) {
      sx = p.body.position.x + Math.sin(ang) * 2.0;
      sz = p.body.position.z - Math.cos(ang) * 2.0;
    }
    if (kind === 'ally') {
      const charIds = ['kate', 'lingna', 'buwen'].filter(id => id !== this.charId);
      const charId = specId || charIds[Math.floor(Math.random() * charIds.length)] || 'kate';
      const char = content.get('characters', charId);
      if (!char) return false;
      const armor = this._allyArmorFromPlayer(this.engine.app && this.engine.app.inventory);
      spec = {
        name: char.name, tag: char.tag,
        faction: 'player', group: 'player', rank: 'ally',
        hp: Math.max(145, char.hp || 115), speed: char.speed || 4.8, radius: char.radius || 1.15,
        acc: charId === 'kate' ? 0.92 : (charId === 'buwen' ? 0.82 : 0.88),
        color: char.color || 0x66ccff,
        weapons: [char.weapon, char.sidearm].filter(Boolean),
        ai: { aggression: 0.8, composure: 0.86, perception: 0.86, opportunism: 0.75, keepDistance: charId === 'kate' ? 30 : (charId === 'buwen' ? 8 : 14), meleeBias: 0.35, switchBias: 0.8, grenade: 0.72 },
        gear: { armor, nades: ['frag', 'smoke'] },
        alertness: char.alertness || 2,
        charId: char.id, skills: char.skills || [],
        prazer: !!char.prazer, A: char.A || 0,
      };
    } else if (kind === 'boss') {
      spec = content.get('enemies', specId || 'boss_nipsel_leader');
      if (!spec) spec = content.get('enemies', 'boss_nipsel_leader');
    } else {
      const pool = ['nipsel_elite', 'bank_guard', 'unknown_leader', 'nipsel_mobile'];
      spec = content.get('enemies', specId || pool[Math.floor(Math.random() * pool.length)]);
    }
    if (!spec) return false;
    this._spawnEnemy(spec, sx, sz, 1, {
      faction: spec.faction, squad: kind === 'ally' ? 'ally' : 'training-ai',
      combatAI: true, angle: ang + Math.PI, patrolRadius: 100,
    });
    const e = this.enemies[this.enemies.length - 1];
    if (!e) return false;
    if (kind !== 'ally') {
      // 召唤即真实 AI：即使训练场默认人偶逻辑误判，也必须解除 dummy 标记
      e.trainingDummy = false;
      e.state = 'combat';
      e.awareness = 1;
      e.targetEntity = this.player;
      e._stuckT = 0;
      e.isCrouching = false;
    }
    if (kind === 'ally') {
      e.isAlly = true;
      e.allyName = this.engine.i18n.t(spec.name);
      e.allyIndex = this.allies.length;
      e.skillDefs = (spec.skills || []).map(id => content.get('skills', id)).filter(Boolean);
      e._skillReady = {};
      this.allies.push(e);
    }
    this._log((kind === 'ally' ? '训练场召唤队友：' : (kind === 'boss' ? '训练场召唤 Boss：' : '训练场召唤 AI：')) + this.engine.i18n.t(spec.name), 'p');
    return true;
  }

_configureTrainingDummy(enemy) {
  if (!this.training || !enemy || !enemy.status) return;
  enemy.trainingDummy = true;
  // ★ 人偶复位必须是“完整复位”：位置/姿态/AI状态/武器槽/命中反馈都要清，
  //   否则复活后仍带着上一轮的倒地姿势、战斗状态或空武器槽。
  enemy.isDownedState = false;
  enemy._wasDowned = false;
  enemy._downedAt = 0;
  enemy.deathTimer = undefined;
  enemy.deathTotal = 0;
  enemy.state = 'patrol';
  enemy.stateT = 0;
  enemy.isCrouching = false;
  enemy.hitFlash = 0;
  enemy.fireCd = 0;
  enemy.burstCount = 0;
  enemy.burstCooldown = 0;
  enemy._nadeCd = 0;
  enemy._nadeDefId = null;
  enemy._nadeWarned = false;
  enemy._nadeThink = 0;
  enemy.hp = enemy.maxHp;
  if (enemy.weapons) {
    enemy.currentSlot = enemy.weapons.primary ? 'primary' : (enemy.weapons.secondary ? 'secondary' : 'melee');
    enemy.weapon = enemy.weapons.primary || enemy.weapons.secondary || enemy.weapons.melee || enemy.weapon;
  }
  if (enemy.body) {
    enemy.body.height = 2.4;
    enemy.body.halfH = 1.2;
    enemy.body.radius = enemy.spec.boss ? 0.85 : 0.5;
    enemy.body.position.y = 1.2;
    enemy.body.velocity.x = 0;
    enemy.body.velocity.y = 0;
    enemy.body.velocity.z = 0;
  }
  if (enemy.mesh) {
    enemy.mesh.visible = true;
    enemy.mesh.rotation.x = 0;
    enemy.mesh.rotation.z = 0;
    enemy.mesh.scale.set(1, 1, 1);
    enemy.mesh.traverse(obj => {
      if (obj.isMesh && obj.material && obj.material.emissive) {
        obj.material.emissive.setHex(0x000000);
        obj.material.emissiveIntensity = 0;
      }
    });
  }
  enemy._dummyTarget = null;
  enemy._dummyRetarget = 0;
  enemy._dummyPhase = undefined;
  enemy.status.painkillerDoses = [];
  const hp = Math.max(10, this.training.dummyHp || 100);
  const ratio = hp / 100;
  const st = enemy.status;
  // ★ 基准值必须来自固定的部位上限，而不是“当前 status”。
  //   旧版只在第一次配置时缓存；若中途被 EMP/爆炸改过 maxHp 或进入过异常状态，
  //   后续“应用设置”会以受伤后的数值为基准，人偶看起来永远带伤。
  enemy._dummyBase = {
    maxBlood: st.isPrazer ? 6000 : 5000,
    parts: Object.assign({}, PART_MAX_HP),
  };
  st.maxBlood = Math.round(enemy._dummyBase.maxBlood * ratio);
  st.blood = st.maxBlood;
  for (const k in st.parts) {
    const part = st.parts[k];
    part.maxHp = Math.max(10, (enemy._dummyBase.parts[k] || part.maxHp) * ratio);
    part.hp = part.maxHp;
    part.wounds = [];
    part.wound = 0;
    part.fracture = 0;
  }
  st.effects.clear();
  st.burningParts = {};
  st._burnSpreadT = 0;
  st._burnRampT = 0;
  st.bleedSeal = 0;
  st.healthQuality = 100;
  st.updateOverallHealth();
  // 彻底清掉上次战斗残留的负面来源：否则复活后仍会继续流血/着火/玻纤/眩晕
  enemy._hazardType = null;
  enemy.blindedUntil = 0;
  enemy.stunnedUntil = 0;
  enemy.suppressedUntil = 0;
  enemy._dazzledUntil = 0;
  enemy.awareness = 0;
  enemy.targetEntity = null;
  enemy.fireCd = 0;
  enemy._lastHitSrcX = undefined;
  enemy._lastHitSrcZ = undefined;
  const oldHazard = this._hazardVfx && this._hazardVfx.get(enemy);
  if (oldHazard) {
    if (oldHazard.group && oldHazard.group.parent) oldHazard.group.parent.remove(oldHazard.group);
    this._hazardVfx.delete(enemy);
  }
  enemy._damageFromPlayer = 0;
  enemy._lastDamageDealt = 0;
  enemy._lastDamageByPlayer = false;
  // 重新应用设置时把被打倒/打歪的人偶扶正，避免血量恢复了却还趴着
  if (enemy.isDownedState) {
    enemy.isDownedState = false;
    if (enemy.body) {
      enemy.body.height = 2.4;
      enemy.body.halfH = 1.2;
      enemy.body.radius = enemy.spec.boss ? 0.85 : 0.5;
      enemy.body.position.y = 1.2;
    }
    if (enemy.mesh) enemy.mesh.rotation.z = 0;
  }
  // 每个槽位独立选择 content 表里的任意一件防具，不再用“统一几级”
  const gear = this.training.dummyGear || {};
  const tableMap = {
    shell: 'helmetShell',
    visor: 'helmetVisor',
    fiber: 'vestFiber',
    plate: 'vestPlate',
  };
  for (const slot of ['shell', 'visor', 'fiber', 'plate']) {
    const defId = gear[slot];
    const def = defId ? this.engine.content.get(tableMap[slot], defId) : null;
    if (def && def.armorLv > 0) {
      const armorDef = this.engine.content.get('armor', 'lv' + def.armorLv);
      const maxDur = def.maxDur || 100;
      enemy.armor[slot] = {
        lv: def.armorLv,
        dur: maxDur,
        max: maxDur,
        defId,
        red: armorDef && typeof armorDef.red === 'number' ? armorDef.red : undefined,
      };
    } else {
      enemy.armor[slot] = { lv: 0, dur: 0, max: 0 };
    }
  }
}

_reviveTrainingDummy(enemy) {
  if (!this.training || !enemy || !enemy.body) return;
  if (!enemy.alive) {
    enemy.alive = true;
    enemy.body.alive = true;
    try { this.physics.add(enemy.body); } catch (_) {}
  }
  enemy.isDownedState = false;
  enemy._wasDowned = false;
  enemy._downedAt = 0;
  enemy.deathTimer = undefined;
  enemy.deathTotal = 0;
  enemy.state = 'patrol';
  enemy.stateT = 0;
  enemy.isCrouching = false;
  enemy.hitFlash = 0;
  enemy.fireCd = 0;
  enemy.burstCount = 0;
  enemy.burstCooldown = 0;
  enemy._nadeCd = 0;
  enemy._nadeDefId = null;
  enemy._nadeWarned = false;
  enemy._nadeThink = 0;
  enemy.hp = enemy.maxHp;
  if (enemy.weapons) {
    enemy.currentSlot = enemy.weapons.primary ? 'primary' : (enemy.weapons.secondary ? 'secondary' : 'melee');
    enemy.weapon = enemy.weapons.primary || enemy.weapons.secondary || enemy.weapons.melee || enemy.weapon;
  }
  if (enemy.status) {
    const st = enemy.status;
    st.effects.clear();
    st.burningParts = {};
    st._burnSpreadT = 0;
    st._burnRampT = 0;
    st.bleedSeal = 0;
    st.painkillerDoses = [];
    st.blood = st.maxBlood;
    for (const k in st.parts) {
      const part = st.parts[k];
      part.hp = part.maxHp;
      part.wounds = [];
      part.wound = 0;
      part.fracture = 0;
    }
    st.healthQuality = 100;
    st.updateOverallHealth();
  }
  enemy._hazardType = null;
  enemy.blindedUntil = 0;
  enemy.stunnedUntil = 0;
  enemy.suppressedUntil = 0;
  enemy.targetEntity = null;
  enemy.awareness = 0;
  enemy.body.height = 2.4;
  enemy.body.halfH = 1.2;
  enemy.body.radius = enemy.spec.boss ? 0.85 : 0.5;
  const home = enemy._dummyHome || enemy.home || { x: enemy.body.position.x, z: enemy.body.position.z };
  enemy.body.position.x = home.x;
  enemy.body.position.z = home.z;
  enemy.body.position.y = 1.2;
  enemy.body.velocity.x = 0;
  enemy.body.velocity.y = 0;
  enemy.body.velocity.z = 0;
  if (enemy.mesh) {
    enemy.mesh.visible = true;
    enemy.mesh.rotation.x = 0;
    enemy.mesh.rotation.z = 0;
    enemy.mesh.scale.set(1, 1, 1);
    enemy.mesh.traverse(obj => {
      if (obj.isMesh && obj.material && obj.material.emissive) {
        obj.material.emissive.setHex(0x000000);
        obj.material.emissiveIntensity = 0;
      }
    });
  }
  enemy._dummyTarget = null;
  enemy._dummyRetarget = 0;
  enemy._dummyPhase = undefined;
  const oldVfx = this._hazardVfx.get(enemy);
  if (oldVfx) {
    if (oldVfx.group.parent) oldVfx.group.parent.remove(oldVfx.group);
    this._hazardVfx.delete(enemy);
  }
}

  _setTrainingGod(on) {
    if (!this.training) return;
    this.training.godMode = !!on;
    const p = this.player;
    if (p) {
      p.godMode = !!on;
      if (p.status) {
        p.status.godMode = !!on;
        if (on) {
          p.status.effects.clear();
          p.status.burningParts = {};
          p.status.bleedSeal = 0;
          p.status.blood = p.status.maxBlood;
          for (const k in p.status.parts) {
            const part = p.status.parts[k];
            part.hp = part.maxHp;
            part.wounds = [];
            part.fracture = 0;
            part.wound = 0;
          }
          p.status.updateOverallHealth();
        }
      }
    }
    this._log('训练场调试无敌：' + (on ? '开（不受伤害、不染负面状态）' : '关'), on ? 'p' : 'y');
  }

_applyTrainingSettings() {
  if (!this.training) return;
  for (const e of this.enemies) {
    if (!e.trainingDummy) continue;
    // 只有玩家主动“应用设置/重开靶场”才复位死亡人偶；不会自动复活
    if (!e.alive) this._reviveTrainingDummy(e);
    if (e.alive) this._configureTrainingDummy(e);
  }
  // 详情面板有签名缓存；复位后必须强制重绘，否则仍显示上一轮的伤口/状态
  if (this.hud) this.hud._dummyInfoSig = '';
  this._refillTrainingLoadout();
  if (this.training.noCd && this.player && this.player.skills) {
    for (const sk of this.player.skills) {
      sk.ready = true;
      sk.cd = 0;
      if (sk.def.maxCharges) sk.charges = sk.def.maxCharges;
    }
  }
  const panel = document.getElementById('training-attack-panel');
  if (panel) panel.style.display = this.training.showAttackPanel ? 'block' : 'none';
}

_refillTrainingLoadout() {
  const p = this.player;
  if (!p) return;
  for (const slot of ['primary', 'secondary', 'melee']) {
    const w = p.weapons[slot];
    if (w && w.item && w.item.loaded) {
      // 补满配装不能覆盖玩家在靶场排好的弹链顺序；只补到满弹匣
      const inv = this.engine.app && this.engine.app.inventory;
      if (inv) inv.normalizeLoaded(w.item);
      const L = w.item.loaded;
      const pref = w.item.loadedPreference;
      const prefDef = pref ? this.engine.content.get('ammo', pref) : null;
      const fillId = (prefDef && this.engine.app.inventory &&
        this.engine.app.inventory.isAmmoCompatible(w.def, prefDef)) ? pref : w.def.ammoType;
      while (L.queue.length < w.magCap) L.queue.push(fillId);
      if (L.queue.length > w.magCap) L.queue.length = w.magCap;
      L.qty = L.queue.length;
      L.ammoType = L.queue[0] || fillId;
    }
  }
  if (p.armor) {
    for (const k of ['shell', 'visor', 'fiber', 'plate']) {
      if (p.armor[k] && p.armor[k].max) p.armor[k].dur = p.armor[k].max;
    }
  }
  p.coupling = p.maxCoupling;
  p.stamina = p.maxStamina;
  // ★ 只补满现有弹匣/护甲/体力，不再顺手塞投掷物、药品和配件。
  //   靶场补给应当由玩家从武器架/创造模式自行选择，避免“重置一下又多一堆东西”。
  this._log('靶场配装已补满', 'p');
}
  _spawnExtracts(){
  if (this.training) return; // 靶场没有撤离点
  if (this.peaceful) return; // 街区/住所里没有撤离点，那是“生活”，不是“战局”
  // ★ 主模式空图不自动生成撤离点；以后由任务/地图显式布置。
  if (this.mapSpec && this.mapSpec.storyOnly) return;
  if (this.extracts.length > 0) return;
  const half = this.mapSpec.size / 2 - 4;
  const positions = [
    { x: -half, z: -half }, { x: half, z: -half },
    { x: -half, z: half },  { x: half, z: half },
  ];
  for (const pos of positions) this._spawnExtractAt(pos.x, pos.z);
}

  _spawnContainers(){
  if (this.mapSpec && this.mapSpec.storyOnly) return;
  // ★ Assee 的调度必须放在“地图自带容器”早退之前。
  //   旧版地图 JSON 一旦定义了 containers，this.containers.length > 0 就直接 return，
  //   正式战局永远走不到下面的 Assee 概率判定——这就是“正式战局刷不出来”的根因。
  const asceForce = !!this._asceForce;
  if (!this.training || asceForce) {
    const cfg = this.engine.content.get('asce', 'default');
    // ★ Assee 是地图事件而不是难度奖励：概率固定取自 content，不再受难度倍率影响。
    const chance = Math.min(0.95, cfg && cfg.chance ? cfg.chance : 0.6);
    if (cfg && (asceForce || Math.random() < chance)) {
      this._scheduleAsce(!!asceForce);
      if (asceForce) {
        this._hint('调试：Assee 强制降临已启用，0.5 秒后出现', 'p');
        this._log('调试：Assee 已强制排队，约 0.5 秒后降临', 'p');
      }
    }
  }
  if (this.containers.length > 0) return;
  const half = this.mapSpec.size / 2 - 6;
  const count = this.mapSpec.containerCount || 10;
  const _ps = this._playerSpawnPos || { x: 0, z: 0 };
  const _hostileOnly = this.modeId === 'asaka' && (this.regions || []).length > 0;
  // 容器类型权重：物资箱最多，保险柜/冷藏柜稀有（数据来自 content.containers）
  const typeWeights = { crate: 5, ammobox: 3, medbox: 2, toolbox: 2, safe: 1, fridge: 1 };
  const pool = [];
  for (const t of (this.engine.content.all('containers') || [])) {
    const w = typeWeights[t.id] || 1;
    for (let i = 0; i < w; i++) pool.push(t.id);
  }
  for (let i = 0; i < count; i++) {
    let cx = null, cz = null;
    for (let tries = 0; tries < 70; tries++) {
      const tx = (Math.random() * 2 - 1) * half;
      const tz = (Math.random() * 2 - 1) * half;
      if (Math.hypot(tx, tz) < 8) continue;
      // ★ 战区早期：容器只出现在敌方控制区，且离玩家插入点足够远。
      //   不允许“一出门住宅旁边/安全区里突然刷个箱子”这种事。
      if (_hostileOnly) {
        if (!this.isHostileZone(tx, tz)) continue;
        if (Math.hypot(tx - _ps.x, tz - _ps.z) < 85) continue;
      }
      cx = tx; cz = tz; break;
    }
    if (cx === null) continue; // 没有合适点位就少刷，不回落到安全区
    const typeId = pool.length ? pool[Math.floor(Math.random() * pool.length)] : 'crate';
    this._spawnContainerAt(cx, cz, typeId);
  }
}

  _registerInputActions(){
  const input = this.engine.input;
  for (const [name, cfg] of Object.entries(ACTION_MAP)) {
    if (!cfg.keys && !cfg.mouse) continue;
    const reg = {};
    if (cfg.keys) reg.keys = cfg.keys.slice();
    if (cfg.mouse) reg.mouse = cfg.mouse;
    input.registerAction(name, reg);
  }
  }

  update(dt){
  if (this.replayMode) { this._updateReplay(dt); return; }
  if (!this.running || this.paused) return;
  this.time += dt;

  this.tasks.tickSurvive(dt);

  // ★ 1. 状态机更新（受伤、流血、状态倒计时）
  if (this.player && this.player.status) this.player.status.tick(dt);
  for (const e of this.enemies) { if (e.alive && e.status) e.status.tick(dt); }

  // ★ 1.5 生死/击倒同步：出血、燃烧、玻纤等持续伤害也能在这一帧结算
  if (this.player && this.player.alive) this._syncEntityLifecycle(this.player, true);
  for (const e of this.enemies) {
    if (e.alive) this._syncEntityLifecycle(e, false);
  }

  // ★ 击倒后失血：给 30 秒救援窗口，超时转入真正的死亡并写入死亡记录
  if (this.player && this.player.alive && this.player.status && this.player.status.isDowned()) {
    if (!this.player._downedAt) this.player._downedAt = this.time;
    if (this.time - this.player._downedAt > 30) {
      this.player.status.blood = 0;
      this.player.status.updateOverallHealth();
      this._log('失血过多，伤势恶化', 'r');
      this._playerDown(this.player._lastDamageSource || null);
    }
  }

  // ★ 2. 玩家更新（只跑一次）
  this._updateThrowFuse(dt);
  this._updatePlayer(dt);
  // ★ 3D 场景内的剧情触发：玩家走进 storyTrigger 范围后暂停世界、拉起剧情 UI。
  this._updateStoryTriggers(dt);
  if (this._storyPlaying) return;
  this._updateExoskeleton(dt);
  this._updateExoOverlay();
  this._updateBossBar();

  // ★ 3. 状态弹窗检测 + 受伤/疼痛/着火的叫唤
  this._checkPlayerEffects(dt);
  this._updateEntityVoice(dt);

  // ★ 4. 其他逻辑更新
  this.actionProcess.update(dt);
  this._updateEnemies(dt);
  this._updateAsce(dt);
  this._updateExplorationMemory(dt);
  this._updateSquadPlan(dt);
  this._updateSoundSystem(dt);
  this._updateExtracts(dt);
  this._updateContainers(dt);
this._updateNearbyList();
  // ★ 主模式现场：平民、NPC、交互提示、任务信标都归 FieldSystem 管。
  if (this.field) this.field.update(dt);
  this._updateAllyCarePanel();
  this._updateSquadOrderUI();
  this._updateTracers(dt);
  this._updateProjectiles(dt);
  this._updateFireFields(dt);
  this._updateSmokeFields(dt);
  this._updateScopeGlints(dt);
  this._updatePlayerScopeGlint(dt);
  this._updateThermoFields(dt);
  this._updateThrowPreview();
  this._updateDrones(dt);
  this._updateDroneFeed(dt);
  this._updateMobileButtons();
  this._tickAlerts(dt);

  // ★ 5. 物理同步与渲染
  this.physics.step(dt);
  // ★ 物理之后做一次玩家脱困：墙角/门框/家具缝里被挤住时，主动挪到最近空位。
  this._unstickPlayer(dt);
  this._syncMeshes(dt);
  this._updateAimFovAndLaser(dt);
  this._recordReplayFrame(dt);
  this._updateGlowState(this.player, dt);

  // ★ 6. 相机跟随（活/死/无人机互斥）
 if (this.player && this.player.alive) {
  const p = this.player;
  if (p._controllingDrone && this.drones && this.drones[0]) {
    const dm = this.drones[0].mesh.position;
    this.engine.cameraCtl.follow(dm.x, dm.y, dm.z);
  } else {
    const footY = p.body.position.y - p.body.halfH;
    // 侧身偏移计算
    const leanOff = p.leanOffset || 0;
    const rightX = Math.cos(this.engine.cameraCtl.yaw);
    const rightZ = Math.sin(this.engine.cameraCtl.yaw);
    const camX = p.body.position.x + rightX * leanOff;
    const camZ = p.body.position.z + rightZ * leanOff;

    this.engine.cameraCtl.follow(camX, footY + (p.camHeight || 1.55), camZ);
  }
} else {
  this._updateDeathCamera(dt);
}
  this.hud.update();

  // ★ 7. 时间限制
  if (this.timeLimit > 0 && this.time >= this.timeLimit) {
    this._log('时间耗尽', 'r');
    this._end(false);
  }
}

_updateThrowFuse(dt){
  const p = this.player;
  if (!p || !p.alive || !p.activeThrowable || !p._throwPinPulled) return;
  if (p._throwFuse === undefined) return;
  p._throwFuse = Math.max(0, p._throwFuse - dt);
  if (p._throwFuse <= 0) this._detonateHeldThrowable(p);
}

// ★ 体力恢复的唯一入口。玩家正常移动与“操控无人机时本体静止”都走这里，
//   避免无人机分支提前 return 后体力永远不回（旧版 bug）。
_regenPlayerStamina(p, dt, isMoving = false){
  if (!p || p.stamina === undefined) return;
  if (this.training) { p.stamina = p.maxStamina; return; }
  const spec = p.charSpec || {};
  const baseIdleRegen = spec.staminaRegen && spec.staminaRegen.idle !== undefined ? spec.staminaRegen.idle : 6;
  const baseMoveRegen = spec.staminaRegen && spec.staminaRegen.move !== undefined ? spec.staminaRegen.move : 1.5;
  const ratio = Math.max(0, Math.min(1, p.stamina / Math.max(1, p.maxStamina || 100)));
  // 越累恢复越慢：与冲刺消耗的 fatigueMul 成对，不能只惩罚消耗不惩罚恢复。
  const recoveryMul = 0.55 + ratio * 0.9;
  const pspaceRegen = (p.status && p.status.hasEffect && p.status.hasEffect('pspace_echo')) ? 1.35 : 1;
  const regen = isMoving ? baseMoveRegen : baseIdleRegen;
  p.stamina = Math.min(p.maxStamina, p.stamina + dt * regen * recoveryMul * pspaceRegen);
}

// ★ 玩家脱困：物理把身体卡进墙角/门框/家具缝时，输入仍在但速度接近 0。
//   连续 0.8 秒后沿 12 个方向找最近空位挪出去；不做“穿墙”，只找未占用点。
_unstickPlayer(dt){
  const p = this.player;
  if (!p || !p.alive || !p.body) return;
  if (p._controllingDrone || this._searching || this.replayMode || this._nadeWheelOpen) { p._stuckT = 0; return; }
  if (!p._movingInput || p.body.grounded === false) { p._stuckT = 0; return; }
  if (this.time < (p._unstickCd || 0)) return;
  const spd = Math.hypot(p.body.velocity.x, p.body.velocity.z);
  if (spd > 0.35) { p._stuckT = 0; return; }
  p._stuckT = (p._stuckT || 0) + dt;
  if (p._stuckT < 0.8) return;
  const bx = p.body.position.x, bz = p.body.position.z, by = p.body.position.y;
  // 只是顶墙（中心没进障碍）时多等 1.2 秒，避免“贴着墙走”被误判成卡缝后瞬移。
  const overlapped = this._pointBlocked(bx, by, bz, (p.body.radius || 0.5) * 0.8);
  if (!overlapped && p._stuckT < 2.0) return;
  p._stuckT = 0;
  const foot = by - (p.body.halfH || 0.9);
  const half = ((this.mapSpec && this.mapSpec.size) || 200) / 2 - 2;
  for (const r of [0.9, 1.4, 2.1, 2.8]) {
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const x = bx + Math.cos(a) * r;
      const z = bz + Math.sin(a) * r;
      if (x < -half || x > half || z < -half || z > half) continue;
      if (this._pointBlocked(bx + (x - bx) * 0.5, by, bz + (z - bz) * 0.5, 0.38)) continue;
      if (this._pointBlocked(x, by, z, 0.52)) continue;
      if (this._pointBlocked(x, foot + 0.25, z, 0.52)) continue;
      if (this._ceilingClearanceAt(x, by + 0.4, z, 2.4) < 1.0) continue;
      p.body.position.x = x;
      p.body.position.z = z;
      p.body.velocity.x *= 0.35;
      p.body.velocity.z *= 0.35;
      p.body.wake();
      p._unstickCd = this.time + 1.1;
      this._hint('从缝隙里挪了出来', 'y');
      return;
    }
  }
  // 找不到平面空位：至少抬离地面，交给物理下一帧重新落位。
  p.body.position.y = by + 0.4;
  p.body.velocity.y = Math.max(p.body.velocity.y, 0);
  p.body.wake();
  p._unstickCd = this.time + 1.4;
}

_updatePlayer(dt){
  const p = this.player;
  if (!p || !p.alive) return;

  const e = this.engine;
  this._refreshEdges();
  // ★ 失衡：被重击/爆炸打出硬直时，短暂失去移动与开火控制，只能等身体恢复。
  if (p._staggerUntil && this.time < p._staggerUntil) {
    p.ads = false;
    p._throwAiming = false;
    p.body.velocity.x *= Math.max(0, 1 - dt * 2.2);
    p.body.velocity.z *= Math.max(0, 1 - dt * 2.2);
    // 失衡期间也要夹在地图内，避免被冲击波打飞出几千米
    const half = ((this.mapSpec && this.mapSpec.size) || 200) / 2 - 1;
    p.body.position.x = Math.max(-half, Math.min(half, p.body.position.x));
    p.body.position.z = Math.max(-half, Math.min(half, p.body.position.z));
    this._updateSpeedFeedback(dt, false);
    return;
  }
  this._updateSkillStates(dt);
  // ★ 投掷轮盘打开时冻结玩家输入：避免点击轮盘触发开火/切枪，
  //   同时用 _refreshEdges 吃掉这一帧的边沿，关闭后不会补放技能。
  if (this._nadeWheelOpen) return;  if (this.training) {
    // 靶场默认保持满耦合/满体力，便于反复测试技能与移动
    p.coupling = p.maxCoupling;
    p.stamina = p.maxStamina;
  }

  // 倒地后立即断开无人机操控，不能靠无人机继续行动/攻击
  if (p._controllingDrone && p.status && p.status.isDowned()) {
    this._exitDroneControl('倒地，无人机链路断开');
  }

  // ★ 负重：0.25s 刷新一次，决定普通/负重/超重
  if (!this._weightT || this.time - this._weightT > 0.25) {
    this._weightT = this.time;
    const inv = this.engine.app && this.engine.app.inventory;
    p.carryWeight = inv ? inv.getCarryWeight() : 0;
    // 装备槽变化（脱甲/换甲/背包内挪甲）同步到承伤模型
    this._syncArmorFromInventory();
    const lim = p.carryLimit || 34;
    p.loadState = p.carryWeight > lim ? 'overweight' : (p.carryWeight > lim * 0.75 ? 'loaded' : 'normal');
    // ★ 负重硬上限：允许短时超载到 1.35 倍，但不能无限背。
    //   若开局配装已超过该值（重装/特种），则以开局重量 + 6kg 作为下限，
    //   避免“一进图就超硬限、连一枚弹匣都捡不起来”。
    const raidFloor = Math.max(0, p._carryWeightFloor || 0);
    p.carryHardLimit = Math.round(Math.max(lim * 1.35, raidFloor + 6) * 10) / 10;
    if (inv) inv.maxCarryWeight = p.carryHardLimit;
    if (p.carryWeight > p.carryHardLimit && !p._overCapLogged) {
      p._overCapLogged = true;
      this._log('负重超过硬上限（' + p.carryWeight.toFixed(1) + '/' + p.carryHardLimit.toFixed(1) + 'kg），无法再拾取物品', 'r');
    } else if (p.carryWeight <= lim) {
      p._overCapLogged = false;
    }
    let loadMul = 1;
    if (p.loadState === 'loaded') loadMul = Math.min(1, 0.9 + (p._adaptBonus || 0) * 0.2);
    else if (p.loadState === 'overweight') loadMul = 0.72 + (p._adaptBonus || 0) * 0.3;
    p._loadMul = loadMul;
    // ★ 手持武器重量单独影响走路/转向：同样负重，端 9kg 机枪和端 3kg 步枪
    //   的费劲程度必须不同。只作用于当前手持物，不影响背在身上的枪。
    const heldItem = this.currentWeapon && this.currentWeapon.item;
    p.heldWeight = heldItem && inv ? (inv.getItemWeight(heldItem.uid) || 0) : 0;
    p._heldWeightMul = 1 - Math.min(0.22, Math.max(0, p.heldWeight - 2.4) * 0.018);
  }

  // 当前枪械/配件变化时重建视图模型（切枪、换弹匣、加装瞄具/消音器）
  this._ensureViewmodel();
  // 侧瞄状态跟着当前武器走：切到没装侧瞄的枪就自动关闭。
  const _activeW = this.currentWeapon;
  if (p.sideSightOn && !(_activeW && _activeW.item && _activeW.item.attachments && _activeW.item.attachments.sideSight)) {
    p.sideSightOn = false;
  }

  // ★ 投掷物手持表现
  if (p.activeThrowable) this._updateHeldThrowable(p);
  else { this._updateThrowChargeUI(); if (this._heldThrowable) this._removeHeldThrowable(); }

  // ★ 无人机操控：Y 切换进入/退出，进入后改用无人机视角与移动
  if (this._edge.droneControl) this._toggleDroneControl();
  if (p._controllingDrone && this.drones && this.drones[0]) {
    this._updateDroneControl(dt, e, p);
    if (e.input.isActive('fire')) this._droneScanAttack(p);
    if (this._edge.weaponSlot1) this._droneThrowPayload(p, 'frag');
    if (this._edge.weaponSlot2) this._droneThrowPayload(p, 'emp');
    // ★ 无人机视角下也能下战术建议：P/O 用当前（无人机）准星落点生成标记，
    //   否则一进无人机就被前面的 return 吃掉按键，队友完全不听指挥。
    if (this._edge.squadAdvance) this._issueSquadOrder('advance');
    if (this._edge.squadRetreat) this._issueSquadOrder('retreat');
    // ★ 操控无人机时本体枪模必须隐藏：无人机分支在视口更新前 return，
    //   旧版只靠后面的 weaponGroup.visible 判断，结果人已经上天了枪还挂在屏幕上。
    if (p.weaponGroup) p.weaponGroup.visible = false;
    // ★ 操控无人机时本体站在原地：按静止速率恢复体力。
    //   旧版在这里直接 return，体力永远不回，退出无人机后还是空体力。
    this._regenPlayerStamina(p, dt, false);
    return;
  }

  // ★ 1. 陀螺仪视角控制（增量计算，防飘防抖）
  if (e.input.gyroEnabled) {
    const fresh = performance.now() - (e.input.gyroLastEventAt || 0) < 400;
    if (fresh) {
      const g = e.input.currentGyro;
      if (!this._gyroBase) {
        this._gyroBase = { beta: g.beta, gamma: g.gamma };
      } else {
        const dx = g.gamma - this._gyroBase.gamma;
        // beta 增大 = 设备顶部向远离玩家方向倒；相机 pitch 应低头，所以取负。
        const dy = g.beta - this._gyroBase.beta;
        if (Math.abs(dx) > 0.08 || Math.abs(dy) > 0.08) {
          const sens = 1.8 * (e.input.gyroSensitivity || 1);
          e.cameraCtl.rotate(dx * sens, -dy * sens);
        }
        // 无论是否触发，都更新基准（修死区累积）
        this._gyroBase.gamma = g.gamma;
        this._gyroBase.beta = g.beta;
      }
    }
  } else {
    // 关闭后清基准，重新开启时不会因为旧基准产生一次大跳。
    this._gyroBase = null;
  }

 // ★ 2. 硬核体力值系统（非线性）
const mv = e.input.getMoveVector();
// ★ 被冲击/重击击倒期间：方向输入直接归零，玩家不能靠按 W 爬起来。
const knockedNow = this.time < (p._knockdownUntil || 0);
if (knockedNow) { mv.x = 0; mv.z = 0; }
const isMoving = (mv.x !== 0 || mv.z !== 0);
p._movingInput = isMoving;

// ★ 逐发压弹/装填是双手动作：移动、开火或再次按换弹都会打断它。
//   已经压进去的子弹保留（部分装填），不会凭空退回。
if (this._loadJob && this.actionProcess.isRunning('loadmag')) {
  const j = this._loadJob;
  const moved = Math.hypot(p.body.position.x - (j.startX || 0), p.body.position.z - (j.startZ || 0));
  if (moved > 1.1 || e.input.isActive('fire')) {
    this.actionProcess.cancel('移动/操作中断');
  }
}

// 移动打断搜索/尸体读条
if (this.actionProcess.isRunning('search_corpse') && (Math.abs(mv.x) > 0.15 || Math.abs(mv.z) > 0.15)) {
  this.actionProcess.cancel('移动中断');
}
if (this._searching && (Math.abs(mv.x) > 0.15 || Math.abs(mv.z) > 0.15)) {
  this._closeSearch();
  this._log('搜索已取消', 'y');
}

const wantsToSprint = e.input.keys.has('shift') ||
                      e.input.isActive('sprint') ||
                      (e.input.isActive('exoBoost') && p.exoVisor) ||
                      (e.input.joystickLeft && e.input.joystickLeft.vector.magnitude > 0.9);
// ★ 按住瞄准时强制走路：否则冲刺 FOV 与开镜 FOV 每帧争夺，画面会抽动。
const wantsAds = e.input.isActive('ads') || !!p._adsToggled;

const spec = p.charSpec || {};
const baseCost        = spec.sprintCost !== undefined ? spec.sprintCost : 3.0;

const staminaRatio = p.stamina / p.maxStamina;
const downedNow = !!(p.status && p.status.isDowned());
// 稳定性恢复：最后一次重击 0.9s 后开始回正。
this._updateStability(p, dt);
// 越累消耗越快；恢复反而变慢（旧版写成“越累恢复越快”，等于跑不死）
const fatigueMul   = 1 + (1 - staminaRatio) * 1.2;   // 1~2.2
const loadFactor   = (1 + Math.min(0.8, (p.carryWeight || 0) / Math.max(1, p.carryLimit || 34)) * 0.55)
  * (1 + Math.max(0, (p.heldWeight || 0) - 2.4) * 0.035);

// 蹲着不能疾跑：想跑就站起来。旧版允许蹲姿冲刺，视觉和体力都不合理。
const canSprint = !downedNow && !knockedNow && isMoving && wantsToSprint && !wantsAds && !p.isCrouching && !p.prone && p.stamina > 2 && staminaRatio > 0.08;

let isSprinting = false;
if (canSprint) {
  isSprinting = true;
  p.stamina = Math.max(0, p.stamina - dt * baseCost * fatigueMul * loadFactor);
} else {
  // ★ 恢复统一走 _regenPlayerStamina，避免这里和无人机分支各写一套公式。
  this._regenPlayerStamina(p, dt, isMoving);
}
// 外骨骼喷气冲刺：只有头显在线（系统激活）时才提供加速与耗电；
// 不戴头显时外骨骼视为离线，不消耗电量。
p._exoSprint = !!(isSprinting && this._exoActive(p) && p.exoVisor);

// 平滑冲刺进度：让 speed/FOV 连续变化，避免布尔跳变导致抽动
if (this._sprintProgress === undefined) this._sprintProgress = 0;
const targetProgress = isSprinting ? 1 : 0;
this._sprintProgress += (targetProgress - this._sprintProgress) * Math.min(1, dt * 6);
const sp = this._sprintProgress;

// 移速加成统一走 status.effects.pspace_echo（单一真相源），
// 旧 _pspaceBoostUntil 字段保留只做兼容，不再叠加第二套速度乘算。
// ★ 行走/疾跑手感来自 content.movement：走路不再慢得像负重爬行，Shift 疾跑有明显速度差。
const moveCfg = this.engine.content.get('movement', 'default') || {};
const baseSpeed = p.charSpec.speed * (moveCfg.walkSpeedMul || 1.2) * (p.speedMul !== undefined ? p.speedMul : 1);
const sprintMul = spec.prazer ? (moveCfg.prazerSprintMul || 1.85) : (moveCfg.sprintMul || 1.8);
const speedMul = 1 + sp * (sprintMul - 1);
const speed = baseSpeed * speedMul;

// 力竭惩罚：< 20% 体力时移动减速
const exhaustionMul = staminaRatio < 0.2 ? 0.75 : 1;

// ★ 状态惩罚：骨折、失血过多、疼痛等
let statusSpeedMul = p.status ? p.status.getMoveSpeedMul() : 1;
if (p._immuneNeg) statusSpeedMul = 1;
else {
  const nr = Math.max(0, Math.min(0.9, p.skillNegResist || 0));
  statusSpeedMul = 1 - (1 - statusSpeedMul) * (1 - nr);
}

// ★ 3. 位移冲刺（猫跃 / Srdispte 侧闪）：用插值滑过去，而不是瞬移
const dashing = this._updateDash(p, dt);

  // ★ 3. 移动计算（搜索时锁定移动）
let moveX = 0, moveZ = 0;
const jetting = this.time < (p._jetpackUntil || 0);
if (!this._searching && !dashing && !jetting) {
  const forwardX = Math.sin(e.cameraCtl.yaw);
  const forwardZ = -Math.cos(e.cameraCtl.yaw);
  const rightX = Math.cos(e.cameraCtl.yaw);
  const rightZ = Math.sin(e.cameraCtl.yaw);
  moveX = rightX * mv.x + forwardX * -mv.z;
  moveZ = rightZ * mv.x + forwardZ * -mv.z;
}

// ★ 击倒爬行极慢
let downedSpeedMul = 1;
if (p.status && p.status.isDowned()) downedSpeedMul = 0.15;

// ★ 姿态影响移速：蹲姿与开镜都会明显放慢，避免“蹲着全速跑/开镜滑步”。
const stanceMul = (p.prone ? 0.32 : (p.isCrouching ? 0.55 : 1)) * (p.ads ? 0.72 : 1);
// ★ 失稳直接降低移动控制：站不稳的人跑不快，也急停不住。
const stabilityMoveMul = 0.55 + 0.45 * this._stabilityOf(p);
const finalSpeed = speed * exhaustionMul * statusSpeedMul * downedSpeedMul * stanceMul * stabilityMoveMul * (p.skillSpeedMul || 1) * (p._loadMul || 1) * (p._heldWeightMul || 1) * (p._exoSprint ? 1.32 : 1);
// ★ 惯性：不再把速度瞬间写成目标值。起步要克服体重与装备惯性，松键后
//   还要滑一小段；空中只能小幅修正。仿真优先，但保留足够的操作响应。
if (!dashing) {
  const targetVX = moveX * finalSpeed;
  const targetVZ = moveZ * finalSpeed;
  const grounded = !!p.body.grounded;
  const loadNorm = Math.min(1.5, (p.carryWeight || 0) / Math.max(1, p.carryLimit || 34));
  const accelBase = p.prone ? 16 : (p.isCrouching ? 24 : (isSprinting ? (moveCfg.accelSprint || 48) : (moveCfg.accelWalk || 64)));
  // ★ 空中控制很弱：起跳后主要靠惯性飞行，不能像地面一样瞬间改方向。
  const accel = (grounded ? accelBase : 3.6) * (1 - Math.min(0.32, loadNorm * 0.2));
  const decel = grounded ? (p.prone ? 34 : (p.isCrouching ? 30 : (moveCfg.decel || 58))) : 0.45;
  const rate = (isMoving && !this._searching) ? accel : decel;
  const maxDelta = rate * dt;
  const dvx = targetVX - p.body.velocity.x;
  const dvz = targetVZ - p.body.velocity.z;
  const dvLen = Math.hypot(dvx, dvz);
  if (dvLen > maxDelta && dvLen > 1e-5) {
    p.body.velocity.x += dvx / dvLen * maxDelta;
    p.body.velocity.z += dvz / dvLen * maxDelta;
  } else {
    p.body.velocity.x = targetVX;
    p.body.velocity.z = targetVZ;
  }
}
// ★ 喷气背包的短时推力优先于走位：否则空中加速逻辑会在同一帧把后坐速度吃掉，
//   看起来就只是镜头震了一下。
if (jetting) {
  p.body.velocity.x = p._jetpackVX || 0;
  p.body.velocity.z = p._jetpackVZ || 0;
}
if (isMoving && !this._searching) p.body.wake();

 // ★ 4. 自动跨越/攀爬 + 跳跃检测（grounded 标志）
// 跳跃只认“按下那一帧”，按住空格不能连跳；攀爬仍可用按住跳跃触发。
const jumpHeld = !downedNow && !knockedNow && (e.input.keys.has(' ') || e.input.isActive('jump'));
const jumpPressed = !downedNow && !knockedNow && !!this._edge.jump;
const mantled = this._tryMantle(p, isMoving, jumpHeld, e);
if (!mantled && jumpPressed && p.body.grounded && p.body.velocity.y <= 0.1) {
  // 低矮屋内跳跃：按头顶净空限制初速，避免头穿过屋顶后被物理挤飞
  const headClear = this._ceilingClearance(p);
  const maxRise = Math.max(0, headClear - 0.12);
  if (maxRise > 0.08) {
    // ★ 人类起跳约 1.2m、Prazer 约 1.8m；不再是旧版 2.26m 的“超人气球跳”。
    //   水平惯性由空中阻力（engine.js）与起跳前速度保留，不再被地面摩擦吃掉。
    const baseJumpV = spec.prazer ? 8.4 : 7.0;
    p.body.velocity.y = Math.min(baseJumpV, Math.sqrt(2 * 20 * maxRise));
    p.body.wake();
    // 起跳的“发力”反馈：轻微镜头冲击 + 枪口上扬，避免跳起来像纸片。
    p._jumpKick = Math.max(p._jumpKick || 0, 0.055);
    // 负重越大，起跳越费力；不阻止起跳，只消耗体力。
    p.stamina = Math.max(0, p.stamina - 3.5 * loadFactor);
    if (this.engine.cameraCtl && this.engine.cameraCtl.shake) this.engine.cameraCtl.shake(0.10, 0.08);
  } else if (!p._ceilHintAt || this.time - p._ceilHintAt > 2) {
    p._ceilHintAt = this.time;
    this._hint('头顶空间不足，无法起跳', 'y');
  }
} else if (!mantled && jumpPressed && !p.body.grounded && this._edge.jump) {
  // ★ 外骨骼喷气背包：空中再次按跳跃 → 向后喷气（类似猫跃），按次扣电。
  this._exoJet(p);
}

// ★ 落地反馈：记录离地瞬间的垂直速度，落地时按冲击强度给镜头下沉、
//   脚步和声纹。没有这个，跳/落地都像“浮”在空中，手感发虚。
const groundedNow = !!p.body.grounded;
if (p._wasGrounded === undefined) p._wasGrounded = groundedNow;
if (!p._wasGrounded && groundedNow) {
  const impact = Math.abs(p._fallVy || 0);
  if (impact > 5.0) {
    // 普通起跳落地约 9.4m/s，旧版按 12m/s 给足 0.15m 下沉，像地震。
    // 现在常规落地只有 2~5cm 下沉，真正高处坠落才明显。
    const k = Math.max(0, Math.min(1, (impact - 5.0) / 10));
    p._landDip = Math.max(p._landDip || 0, 0.018 + 0.055 * k);
    if (this.engine.cameraCtl && this.engine.cameraCtl.shake) {
      this.engine.cameraCtl.shake(0.035 + 0.09 * k, 0.05 + 0.04 * k);
    }
    this._playSFXAt('step_run', p.body.position.x, p.body.position.z, {
      volume: 0.18 + 0.3 * k, maxDist: 40,
    });
    this.emitSound('benign', 0.3 + 0.45 * k, 12, p.body.position.x, p.body.position.z, 'player', 'player');
  }
  // ★ 坠落伤害：普通跳跃（约 9.4m/s）不受伤；从楼层/高处落地按
  //   0.5·m·v² 扣除腿部承伤，护甲与骨骼仍按既有结算。
  if (impact > 12) {
    const bodyMass = 78 + Math.min(70, (p.carryWeight || 0) * 0.45);
    const fallEnergy = 0.5 * bodyMass * (impact * impact - 144) * 0.20;
    if (fallEnergy > 40) {
      this._damagePlayer(p, fallEnergy, 0, 'legs', undefined, undefined, null, 'fall');
      this._log('坠落冲击：' + Math.round(fallEnergy) + ' J 作用于腿部', 'r');
    }
  }
}
p._wasGrounded = groundedNow;
p._fallVy = groundedNow ? 0 : p.body.velocity.y;

// ★ 战术动作：蹲下 / 趴下（点按切换）。趴下有自己的低姿态、低视高与更小的受弹轮廓。
if (!downedNow && this._edge.prone && p.body.grounded) {
  p.prone = !p.prone;
  if (p.prone) p.isCrouching = false;
}
if (!downedNow && this._edge.crouch && p.body.grounded) {
  // 趴着按蹲 = 起身；站着/蹲着按蹲 = 切换蹲伏
  if (p.prone) { p.prone = false; p.isCrouching = false; }
  else p.isCrouching = !p.isCrouching;
}
if (downedNow) p.prone = false;
const wantCrouchH = knockedNow ? 0.8 : (downedNow ? 0.9 : (p.prone ? 0.65 : (p.isCrouching ? 1.6 : 2.4)));
if (p.body.height !== wantCrouchH) {
  p.body.height = wantCrouchH;
  p.body.halfH = wantCrouchH / 2;
  // 只在下蹲的瞬间调整倒地中心；站立/趴下交给重力与碰撞体自然下沉，
  // 否则站在箱子/楼板上会被直接吸到地面高度。
  if (downedNow) p.body.position.y = wantCrouchH / 2;
}

// ★ 战术动作：侧身（点按切换，再按一次取消）
if (this._edge.lean_left) p._leanDir = (p._leanDir === -1) ? 0 : -1;
if (this._edge.lean_right) p._leanDir = (p._leanDir === 1) ? 0 : 1;
const leanTarget = p._leanDir || 0;
p.leanAmount = (p.leanAmount || 0) + (leanTarget - (p.leanAmount || 0)) * Math.min(1, dt * 10);
p.leanOffset = p.leanAmount * 0.5;

// ★ 瞄准：设置里可选「按住瞄准」或「点按瞄准」
const adsToggle = this.engine.profile.get('input.adsToggle', false);
const lightDisabled = !!(p.status && (p.status.hasEffect('blind') || p.status.hasEffect('dazzle')));
// ★ 击倒/严重失衡时无法稳定据枪：强制退出开镜与屏息。
if (knockedNow || this._stabilityOf(p) < 0.28) p._adsBlockedUntil = this.time + 0.25;
// ★ 近战/空手/手持投掷物没有瞄准镜：右键不应产生开镜 FOV 或散布收束。
const _adsWeapon = this.currentWeapon;
const _noAdsWeapon = !_adsWeapon || _adsWeapon.isFist
  || (_adsWeapon.def && _adsWeapon.def.melee)
  || !!p.activeThrowable || !!p._throwAiming;
if (_noAdsWeapon || knockedNow || this.time < (p._adsBlockedUntil || 0)) {
  p.ads = false;
  p._adsToggled = false;
  p._forceAds = false;
} else if (lightDisabled) {
  p.ads = false;
  p._adsToggled = false;
  p._forceAds = false;
} else if (p._forceAds) {
  // 凯特应激位移后的强制开镜：即使当前是“按住瞄准”，也会保持开镜，
  // 直到玩家再次点按瞄准键才退出。
  p.ads = true;
  p._adsToggled = true;
  if (this._edge.ads) {
    p._forceAds = false;
    p._adsToggled = false;
    p.ads = adsToggle ? false : e.input.isActive('ads');
  }
} else if (adsToggle) {
  if (this._edge.ads) p._adsToggled = !p._adsToggled;
  p.ads = !!p._adsToggled;
} else {
  p.ads = e.input.isActive('ads');
  p._adsToggled = p.ads;
}
// ★ 疾跑时强制收镜：真枪在全力奔跑时不可能保持贴腮瞄准。
if (isSprinting) { p.ads = false; p._adsToggled = false; }

// ★ 体验性设置：开火自动开镜。只对枪械生效，近战/空手/投掷物不强制 ADS。
if (this.engine.profile.get('input.autoAdsOnFire', false) && !p.ads && !_noAdsWeapon
    && !knockedNow && !lightDisabled && !isSprinting
    && this.time >= (p._adsBlockedUntil || 0)
    && (e.input.isActive('fire') || this._edge.fire)) {
  p.ads = true;
}

// ★ 屏息：开镜时按住/切换屏息，压制晃动/散布，但持续消耗体力
const breathEnabled = this.engine.profile.get('input.breathHold', true);
const autoBreath = this.engine.profile.get('input.autoBreathOnAds', false);
// 移动端屏息是“点一下切换”，PC H 仍是按住；两种都受“开镜自动屏息”影响。
p.holdingBreath = !!(p.ads && breathEnabled
  && (e.input.isActive('holdBreath') || p._breathToggle || autoBreath)
  && p.stamina > 0);
if (p.holdingBreath) p.stamina = Math.max(0, p.stamina - dt * 9);

// 记录相机基础高度（供 update 主循环读取）
// 倒地后不要贴地到 0.3m：近裁剪面会切进地板。0.7m 接近“侧躺抬头”的真实视高。
p.camHeight = knockedNow ? 0.5 : (downedNow ? 0.7 : (p.prone ? 0.32 : (p.isCrouching ? 1.05 : 1.55)));
// ★ 击倒镜头：贴地、侧翻、短促下沉；起身时恢复并进入 0.65s 的“踉跄”恢复期。
if (knockedNow) {
  p._wasKnocked = true;
  this.engine.cameraCtl.setDeathPose(0.95, 0.55, 0.18);
} else if (p._wasKnocked) {
  p._wasKnocked = false;
  if (!downedNow) {
    this.engine.cameraCtl.resetDeathPose();
    p._staggerUntil = Math.max(p._staggerUntil || 0, this.time + 0.65);
    this._hint('正在起身：短暂无法稳定射击', 'y');
  }
}

// ★ 靠墙据枪：身体侧向贴墙/掩体时，枪身获得依托，散布与后坐明显下降。
//   旧版只在开镜时检测、且射线从身体中心发出，矮墙/箱体常常检测不到；
//   现在站立/蹲伏靠近墙体即可触发，开镜时收益更高，并给玩家明确的 HUD 提示。
p.bracing = false;
if (!isSprinting && !p._controllingDrone && p.body.grounded) {
  if (p.prone) {
    // 卧姿本身有地面/两脚架支撑
    p.bracing = true;
  } else {
    const yaw = e.cameraCtl.yaw;
    const rx = Math.cos(yaw), rz = Math.sin(yaw);
    // 胸/肩两个高度各测一次，避免矮掩体从身体中心下方漏判
    const heights = [p.body.position.y, p.body.position.y + (p.body.halfH || 1.2) * 0.35];
    const checkDir = (dx, dz, range) => {
      for (const hy of heights) {
        const hit = this.physics.raycast(p.body.position.x, hy, p.body.position.z,
          dx, 0, dz, range,
          body => body.userData && body.userData.type === 'obstacle');
        if (hit) return hit;
      }
      return null;
    };
    // 左右侧墙（贴墙据枪）
    for (const side of [-1, 1]) {
      if (checkDir(rx * side, rz * side, 1.15)) { p.bracing = true; break; }
    }
    // 正前方矮掩体：枪管搭在箱体/矮墙上（不挡枪口，距离 1.05m 内）
    if (!p.bracing && checkDir(rx, rz, 1.05)) p.bracing = true;
  }
}
if (p.bracing && !p._braceHinted) {
  p._braceHinted = true;
  this._hint(p.ads ? '已依托掩体：散布与后坐大幅下降' : '已依托掩体：开镜后散布与后坐进一步下降', 'p');
} else if (!p.bracing) {
  p._braceHinted = false;
}

// ★ 5. 角色朝向始终跟随相机前方
   
  // ★ 5. 角色朝向始终跟随相机前方
  p.angle = e.cameraCtl.yaw;

  // 更新耦合防护状态（耗能/恢复）
this._updateProtection(dt);

// ★ 防护数字键（1/2/3）· edge trigger
if (p.charSpec && p.charSpec.prazer) {
  if (this._edge.protectL1) this._toggleProtection('L1');
  if (this._edge.protectL2) this._toggleProtection('L2');
  if (this._edge.protectL3) this._toggleProtection('L3');
}

// 技能冷却 / 充能
for (const sk of p.skills) {
  if (sk.def.maxCharges) {
    if (sk.charges === undefined) sk.charges = sk.def.maxCharges;
    if (sk.charges < sk.def.maxCharges) {
      sk.cd -= dt;
      if (sk.cd <= 0) {
        sk.charges = Math.min(sk.def.maxCharges, sk.charges + 1);
        sk.cd = sk.charges < sk.def.maxCharges ? (sk.def.chargeRecover || sk.def.cd) : 0;
      }
    }
    sk.ready = sk.charges > 0;
  } else if (!sk.ready) {
    sk.cd -= dt;
    if (sk.cd <= 0) { sk.ready = true; sk.cd = 0; }
  }
}

// ★ 6. 换弹与开火逻辑（击倒状态全面禁用）
const isDowned = p.status && p.status.isDowned();
const isStunned = (p._stunnedUntil && this.time < p._stunnedUntil)
  || knockedNow || (p._staggerUntil && this.time < p._staggerUntil);
const reloading = this.actionProcess.isRunning('reload') || this.actionProcess.isRunning('loadmag') || this.actionProcess.isRunning('search_corpse');
if (!this._searching && !isDowned && !isStunned) {
  if (p.fireCd > 0) p.fireCd -= dt;
  const cw = this.currentWeapon;
  if (p.activeThrowable) {
    // ★ 已选中投掷物：攻击键按住 = 拔保险/瞄准/蓄力，松手投出。
    //   保险式在按住瞬间拔销并开始倒计时；压感式没有引信，撞到即爆。
    const def = this.engine.content.get('nade', p.activeThrowable);
    const firing = e.input.isActive('fire');
    if (firing && !p._throwAiming) {
      p._throwAiming = true;
      p._throwCharge = Math.max(0.35, p._throwCharge || 0.35);
      // 保险不再由长按自动解除：必须先点“解除保险”按钮/按 J
    } else if (!firing && p._throwAiming) {
      p._throwAiming = false;
      this._doThrowNow(p);
    }
    if (p._throwAiming) {
      p._throwCharge = Math.min(1, (p._throwCharge || 0.35) + dt / 1.35);
    }
  } else if (!reloading && p.fireCd <= 0 && cw) {
  if (cw.isFist || (cw.def && cw.def.melee)) {
    if (e.input.isActive('fire')) this._meleeAttack(p, cw);
  } else if (cw.mag <= 0) {
    // ★ 压制状态：无需换弹，直接从备弹压入
    if (p.skillStates && p.skillStates.suppress) this._finishReload();
    else if (!p._noAutoReloadWeapon || p._noAutoReloadWeapon !== (cw.item && cw.item.uid)) this._startReload();
  } else {
    // ★ 开火模式：全自动按住连发，单发/半自动/泵动按一下打一发
    const mode = cw.fireMode || (cw.def && cw.def.auto ? 'auto' : 'semi');
    const wantFire = mode === 'auto' ? e.input.isActive('fire') : this._edge.fire;
    if (wantFire) this._fireWeapon(p, cw, true);
  }
}
}

// ★ 7. 其他输入动作检测（edge-trigger，搜索/击倒时禁用）
if (!this._searching && !isDowned && !knockedNow) {
  if (this._edge.reload) { if (p) { p._noAutoReloadWeapon = null; } this._reloadBlockUntil = 0; this._startReload(); }
  if (this._edge.interact) this._interactNearest();
  if (this._edge.switchWeapon) this._switchWeapon();
  if (this._edge.fireMode) this._cycleFireMode();
  // I 键：有外骨骼头显时优先给自动火力，否则检视当前武器
  if (this._edge.inspectWeapon && !(p.exoVisor && this._exoActive && this._exoActive(p))) this._startWeaponInspect();
  if (this._edge.throw) this._quickThrow(p);
  if (this._edge.armThrow) this._armThrowable(p);
  if (this._edge.throwWheel) this._toggleNadeWheel();
  if (this._edge.medWheel) this._toggleMedWheel();
  if (this._edge.squadAdvance) this._issueSquadOrder('advance');
  if (this._edge.squadRetreat) this._issueSquadOrder('retreat');
  if (this._edge.allyCare) this._toggleAllyCare();
  if (this._edge.tailStrike) this._tailStrike(p);
  if (this._edge.quickMelee) this._quickMelee(p);
  if (this._edge.sideSight) this._toggleSideSight();
  if (this._edge.exoVisor) this._toggleExoVisor();
  if (this._edge.exoAuto && p.exoVisor && this._exoActive(p)) this._toggleExoAutoFire();
  if (this._edge.exoJet) this._exoJet(p);
  if (this._edge.laserToggle) this._toggleWeaponDevice('laser');
  if (this._edge.lightToggle) this._toggleWeaponDevice('light');
  if (this._edge.bag && this.engine.app && this.engine.app.bagUI) this.engine.app.bagUI.toggle();
  if (this._edge.skill1) this._useSkill(0);
  if (this._edge.skill2) this._useSkill(1);
  if (this._edge.hazardAction) {
    if (p.status && p.status.hasEffect('burning')) this._startExtinguish();
    else if (p.status && p.status.hasEffect('fiber_acute')) this._startFiberPull();
  }
  if (this._edge.weaponSlot1) this._switchToSlot('primary');
if (this._edge.weaponSlot2) this._switchToSlot('secondary');
if (this._edge.weaponSlot3) this._switchToSlot('melee');
if (this._edge.weaponSlot0) this._switchToSlot('fist');
  // 外骨骼挂载 4~9：只在头显在线时生效，避免占用普通换枪肌肉记忆
  for (let mi = 1; mi <= 6; mi++) {
    if (this._edge['exoMount' + mi]) { this._selectExoMount(mi - 1); break; }
  }
}

  // ★ 8. Headbob + 武器摆动 + 冲刺 FOV
this._updateSpeedFeedback(dt, isMoving);
this._updateQuickMeleeHint(p);

  // 边界限制，防止跑出地图
  const half = this.mapSpec.size / 2 - 1;
  p.body.position.x = Math.max(-half, Math.min(half, p.body.position.x));
  p.body.position.z = Math.max(-half, Math.min(half, p.body.position.z));

  // ★ 击倒状态视觉由 _syncEntityLifecycle 统一处理，这里不再重复设置相机
// ★ 发出良性声纹（脚步）
const speedSq = p.body.velocity.x * p.body.velocity.x + p.body.velocity.z * p.body.velocity.z;
if (speedSq > 1.0 && p.body.grounded) {
  if (!p._stepTimer) p._stepTimer = 0;
  p._stepTimer -= dt;
  
  if (p._stepTimer <= 0) {
    const isSprinting = speedSq > 25;
    const isWalking = speedSq < 9;
    p._stepTimer = isSprinting ? 0.3 : (isWalking ? 0.6 : 0.45);
    
    let stepIntensity = isSprinting ? 0.8 : 0.4;
    let stepRange = isSprinting ? 20 : 8;
    
    if (p.isCrouching) {
      stepIntensity = 0.05;
      stepRange = 2;
    }
    
    this.emitSound('benign', stepIntensity, stepRange, p.body.position.x, p.body.position.z, 'player', 'player');
    // 玩家自己的脚步：蹲伏几乎无声、走路轻、疾跑重
    const stepName = p.isCrouching ? 'crouch' : (isSprinting ? 'run' : 'walk');
    this._playSFXAt('step_' + stepName, p.body.position.x, p.body.position.z, {
      volume: p.isCrouching ? 0.2 : (isSprinting ? 0.7 : 0.45),
      maxDist: 40,
    });
  }
}
}

_updateSpeedFeedback(dt, isMoving) {
  const p = this.player;
  const camCtl = this.engine.cameraCtl;
  const cam = this.engine.renderer.camera;
  const sp = this._sprintProgress || 0;

  // ★ 后坐力回正：只回收一部分（约 30%），其余留给玩家压枪，既不“激光枪”也不“疲软”。
  if (camCtl) {
    const recP = p._recoilRecoverPitch || 0;
    if (recP > 0.00001) {
      const d = recP * Math.min(1, dt * 7);
      camCtl.pitch = Math.max(-1.47, Math.min(1.47, camCtl.pitch - d));
      p._recoilRecoverPitch = recP - d;
    }
    const recY = p._recoilRecoverYaw || 0;
    if (recY > 0.00001) {
      const d = recY * Math.min(1, dt * 6);
      camCtl.yaw -= d;
      p._recoilRecoverYaw = recY - d;
    }
  }

  if (!this._bob) this._bob = { phase: 0 };
  // ★ 步行晃动收敛：旧版冲刺时垂直晃动 6cm、13rad/s，走两步就像坐船。
  //   新值最高约 2.4cm，频率也降下来；开镜/屏息再额外压制。
  const adsBobMul = p.ads ? 0.35 : 1;
  const bobAmp = (0.010 + sp * 0.012) * adsBobMul;
  const bobFreq = 7.2 + sp * 2.4;
  if (isMoving) this._bob.phase += dt * bobFreq;

  let bobY = Math.sin(this._bob.phase * 2) * bobAmp;
  const bobX = Math.cos(this._bob.phase) * bobAmp * 0.18;
  // ★ 失稳时镜头轻微摇晃/侧倾，视觉上能感到“站不稳”，但幅度不超过 2cm。
  const unstable = 1 - this._stabilityOf(p);
  const unstableRoll = Math.sin(this.time * 4.4) * 0.018 * unstable;
  bobY += Math.sin(this.time * 5.4) * 0.018 * unstable;
  // 落地/起跳的垂直冲击：短促下沉或上抬，而不是只靠屏幕震动。
  if (p._landDip > 0) {
    p._landDip = Math.max(0, p._landDip - dt * 1.8);
    bobY -= p._landDip;
  }
  if (p._jumpKick > 0) {
    p._jumpKick = Math.max(0, p._jumpKick - dt * 0.35);
    bobY += p._jumpKick;
  }

  if (camCtl && typeof camCtl.setBob === 'function') {
    // 侧身时给相机一个明确的 roll，配合底部战术状态条形成可见反馈。
    // 右倾（leanAmount>0）时相机应向左滚，世界地平线才向反方向倾斜；旧版符号反了。
    const leanRoll = -(p.leanAmount || 0) * 0.18;
    camCtl.setBob(bobY, bobX * 0.15 + leanRoll + unstableRoll);
  }

  // 4 倍镜/2 倍镜开镜时不再隐藏枪模；改为把枪移到画面中心，让镜筒对准视线
  if (p.weaponGroup) {
    // 手里拿着投掷物时收起枪模，避免“手里是雷、画面里还端着枪”
    const holdingThrow = !!(p.activeThrowable || p._throwAiming);
    p.weaponGroup.visible = !p._controllingDrone && !holdingThrow;
  }

  if (p.weaponGroup && p.weaponGroup.visible) {
    const wNow = p.activeWeapon;
    const meleeNow = !!(wNow && wNow.def && wNow.def.melee);
    if (p._inspectT !== undefined) {
      // 检视动作：枪从右下持枪位抬到画面中心，绕竖轴缓慢转一整圈，
      // 同时轻微俯仰/侧倾，让玩家能看清枪身两面。旧版只往右侧偏 7cm，
      // 大部分视角下枪直接滑出屏幕，看起来像“晃了一下就没了”。
      p._inspectT += dt;
      const dur = p._inspectDur || 3.0;
      const u = Math.min(1, p._inspectT / dur);
      // 0→1→0 的抬枪权重；两端回到正常持枪位
      const lift = Math.sin(u * Math.PI);
      const hold = Math.sin(Math.min(1, u * 1.35) * Math.PI / 2);
      const baseX = 0.25 - 0.23 * lift;
      const baseY = -0.20 + 0.115 * lift;
      const baseZ = -0.40 + 0.035 * lift;
      p.weaponGroup.position.set(baseX, baseY, baseZ);
      p.weaponGroup.rotation.set(
        Math.sin(u * Math.PI * 2) * 0.10 * hold,
        -Math.PI * 2 * u,
        Math.sin(u * Math.PI * 2) * 0.28 * lift
      );
      if (u >= 1) {
        delete p._inspectT; delete p._inspectDur; delete p._inspectKind;
        p.weaponGroup.rotation.set(0, 0, 0);
      }
    } else if (meleeNow && p._meleeAnim) {
      // 刀术动画：按 moveset 的招式播刺/横斩/竖劈/反手/转刀/收刀
      const anim = p._meleeAnim;
      anim.t += dt;
      const u = Math.min(1, anim.t / anim.dur);
      const a = Math.sin(u * Math.PI);
      const kind = anim.kind || '';
      p.weaponGroup.position.set(0.20, -0.18, -0.34 - a * 0.12);
      let rx = 0, ry = 0, rz = 0;
      if (kind.includes('thrust')) {
        rz = 0.1;
        p.weaponGroup.position.z -= a * 0.30;
      } else if (kind.includes('slash_h')) {
        rz = -1.7 * a; ry = 0.8 * a;
        p.weaponGroup.position.x += 0.10 * a;
      } else if (kind.includes('slash_v') || kind.includes('chop')) {
        rx = -1.8 * a; rz = 0.5 * a;
        p.weaponGroup.position.y += 0.08 * a;
      } else if (kind.includes('slash_d')) {
        rz = -1.25 * a; rx = -0.8 * a; ry = 0.4 * a;
        p.weaponGroup.position.x += 0.07 * a;
      } else if (kind.includes('backhand')) {
        ry = -1.8 * a; rz = 0.7 * a;
      } else if (kind.includes('spin')) {
        ry = -Math.PI * 2 * u; rz = 0.4 * a;
      } else if (kind.includes('finisher')) {
        rz = -1.9 * a; rx = -0.55 * a;
        p.weaponGroup.position.z -= 0.10 * a;
      } else {
        rz = -1.0 * a;
      }
      p.weaponGroup.rotation.set(rx, ry, rz);
      if (u >= 1) delete p._meleeAnim;
    } else {
      delete p._meleeAnim;
      const swayAmp = (0.005 + sp * 0.015)
        * (p.holdingBreath ? 0.45 : 1)
        * (p.ads ? 0.55 : 1);
      const swayX = Math.cos(this._bob.phase) * swayAmp;
      const swayY = Math.sin(this._bob.phase * 2) * swayAmp * 0.6;
      // 开镜时枪移到画面中线；有瞄具时让镜筒中心对准屏幕中心（不隐藏枪模）
      const sightMod = (wNow && wNow.mods && wNow.mods.list)
        ? wNow.mods.list.find(m => m.slot === 'sight') : null;
      const sightAds = !!(p.ads && sightMod);
      // 疾跑时枪口下压、枪身略向外摆；停下后平滑回到持枪位。
      const sprintLower = !p.ads ? sp : 0;
      const baseX = sightAds ? 0 : (p.ads ? 0.055 : 0.25 + sprintLower * 0.02);
      const baseY = sightAds ? -0.135 : (p.ads ? -0.105 : -0.2 - sprintLower * 0.055);
      const baseZ = p.ads ? -0.30 : -0.4 + sprintLower * 0.03;
      // 后坐力余量：枪身后缩 + 上跳，快速衰减
      const kick = p._vmRecoil || 0;
      // 用 dt 做平滑，避免 60/120fps 下开镜速度与枪模跟随速度不一致
      const vmK = Math.min(1, dt * 12);
      p.weaponGroup.position.x += (baseX + swayX - p.weaponGroup.position.x) * vmK;
      p.weaponGroup.position.y += (baseY + swayY + kick * 0.025 - p.weaponGroup.position.y) * vmK;
      p.weaponGroup.position.z += (baseZ + kick * 0.055 - p.weaponGroup.position.z) * vmK;
      p.weaponGroup.rotation.x = -kick * 0.10 - sprintLower * 0.10;
      p.weaponGroup.rotation.y = 0;
      // ★ 侧瞄：枪身向内侧倾 45°，用侧置机械瞄具对准，而不是假装有倍镜。
      const sideTilt = (p.ads && p.sideSightOn) ? -0.72 : 0;
      p.weaponGroup.rotation.z = (isMoving ? Math.cos(this._bob.phase) * 0.012 + sprintLower * 0.035 : sprintLower * 0.035) + sideTilt;
      p._vmRecoil = Math.max(0, kick - dt * 18);
    }
  }

  // ★ FOV 唯一来源：开镜倍率 > 蹲下 > 冲刺。旧版 _updateSpeedFeedback 与
  //   _updateAimFovAndLaser 同时写 FOV，4 倍镜会被 45° 反复覆盖，看起来“拉不近”。
  const cw = this.currentWeapon;
  const moveCfg = this.engine.content.get('movement', 'default') || {};
  let zoom = 1.2; // 机瞄也有轻微放大
  if (cw && cw.mods && cw.mods.zoom > 1) zoom = cw.mods.zoom;
  // ★ 侧瞄没有倍率：开镜保持 1x，靠侧倾枪身快速瞄准。
  if (p.ads && p.sideSightOn) zoom = 1.0;
  let targetFov;
  if (p._inspectT !== undefined) targetFov = 54; // 检视时轻微聚焦，避免枪占满屏幕
  else if (p.ads)            targetFov = Math.max(12, 60 / zoom);
  else if (p.isCrouching) targetFov = 55;
  else                  targetFov = 60 + sp * (moveCfg.sprintFov || 16);
  const fovDiff = targetFov - cam.fov;
  if (Math.abs(fovDiff) > 0.05) {
    cam.fov += fovDiff * Math.min(1, dt * 6);
    cam.updateProjectionMatrix();
  }
}

  // 旧版全屏镜筒蒙版已废弃：高倍镜改为把枪模/镜筒移到屏幕中心。
  // 这里只负责清掉可能残留的旧 DOM，避免卡在菜单/大厅。
  _updateScopeOverlay() {
    const el = document.getElementById('scope-overlay');
    if (el) el.remove();
  }

  

  _wasPressed(action) {
  if (!this._actionPrev) this._actionPrev = {};
  const current = !!this.engine.input.isActive(action);
  const prev = this._actionPrev[action] || false;
  this._actionPrev[action] = current;
  return current && !prev;
}

_refreshEdges() {
  if (!this._actionPrev) this._actionPrev = {};
  if (!this._edge) this._edge = {};
  const names = ['reload', 'switchWeapon', 'skill1', 'skill2', 'protectL1', 'protectL2', 'protectL3', 'search', 'interact', 'weaponSlot1', 'weaponSlot2', 'weaponSlot3', 'weaponSlot0', 'exoMount1', 'exoMount2', 'exoMount3', 'exoMount4', 'exoMount5', 'exoMount6', 'jump', 'fire', 'fireMode', 'crouch', 'prone', 'ads', 'throw', 'armThrow', 'hazardAction', 'tailStrike', 'quickMelee', 'sideSight', 'exoVisor', 'exoAuto', 'exoJet', 'inspectWeapon', 'laserToggle', 'lightToggle', 'bag', 'throwWheel', 'medWheel', 'droneControl', 'squadAdvance', 'squadRetreat', 'allyCare', 'lean_left', 'lean_right'];
  for (let i = 0; i < names.length; i++) {
    const a = names[i];
    const cur = !!this.engine.input.isActive(a);
    const prev = !!this._actionPrev[a];
    this._edge[a] = cur && !prev;
    this._actionPrev[a] = cur;
  }
}

_updateProgressUI() {
  const el = document.getElementById('action-progress');
  if (!el) return;
  const prog = this.actionProcess.getProgress();
  if (!prog) {
    el.classList.remove('on');
    el.style.pointerEvents = '';
    return;
  }
  el.classList.add('on');
  el.style.pointerEvents = 'auto';
  const labelEl = document.getElementById('action-progress-label');
  const fillEl = document.getElementById('action-progress-fill');
  const timeEl = document.getElementById('action-progress-time');
  if (labelEl) labelEl.textContent = prog.label;
  if (fillEl) fillEl.style.width = (prog.pct * 100).toFixed(1) + '%';
  if (timeEl) timeEl.textContent = prog.remain.toFixed(1) + 's';

  const cancelBtn = document.getElementById('action-progress-cancel');
  if (cancelBtn) {
    cancelBtn.textContent = '取消 (⌫)';
    cancelBtn.title = '取消当前动作（Backspace）';
    // ★ 按钮是 index.html 的静态 DOM；旧版用 _bound 只绑一次，换一局后
    //   监听器仍指向已销毁的旧 world，于是“点取消没反应”。这里按 world 重绑并解绑旧监听。
    if (cancelBtn._cancelWorld !== this) {
      if (cancelBtn._cancelHandler) {
        cancelBtn.removeEventListener('pointerdown', cancelBtn._cancelHandler);
        cancelBtn.removeEventListener('click', cancelBtn._cancelHandler);
      }
      const doCancel = (e) => {
        if (e) { e.preventDefault(); e.stopPropagation(); }
        this._cancelCurrentAction('手动取消');
      };
      cancelBtn.addEventListener('pointerdown', doCancel);
      cancelBtn.addEventListener('click', doCancel);
      cancelBtn._cancelHandler = doCancel;
      cancelBtn._cancelWorld = this;
    }
    cancelBtn.style.touchAction = 'manipulation';
    cancelBtn.style.pointerEvents = 'auto';
  }
}

// 统一的“取消当前动作”入口：按钮、键盘 X 都走这里。
// 取消换弹后短时间禁止自动重开，避免取消下一帧又自己续上。
_cancelCurrentAction(reason = '手动取消') {
  const p = this.player;
  const cw = this.currentWeapon;
  this._reloadBlockUntil = this.time + 1.0;
  if (p && cw && cw.item) p._noAutoReloadWeapon = cw.item.uid;
  return this.actionProcess.cancel(reason, true);
}

_updateProtection(dt){
  const p = this.player;
  if (!p.charSpec.prazer) return;

  // ★ 大招持续消耗期间不回耦合，避免"回能抵消耗能"导致技能永动
  const skillDraining = !!(p.skillStates && (p.skillStates.srdispte || p.skillStates.hate));

    if (p.protectionHold && p.protection && p.coupling > 0) {
      const drain = COMBAT.PROTECT_DRAIN[p.protection] || 0;
      p.coupling = Math.max(0, p.coupling - drain * dt);
      this._protectionStartTime += dt;
      if (p.coupling <= 0) {
        p.protectionHold = false;
        this._log('耦合能耗尽', 'r');
      }
    } else if (!skillDraining) {
      if (this._protectionStartTime > 0) {
        this._lastProtectionUse = this.time;
        this._protectionStartTime = 0;
      }
      const sinceLastUse = this.time - this._lastProtectionUse;
      if (sinceLastUse > COMBAT.COUPLING_REGEN_DELAY) {
        const rate = (this.time - this._lastProtectionUse > COMBAT.COUPLING_LONG_THRESHOLD)
          ? COMBAT.COUPLING_REGEN_LONG : COMBAT.COUPLING_REGEN_IDLE;
        p.coupling = Math.min(p.maxCoupling, p.coupling + rate * dt);
      }
    }
  }

  _toggleProtection(level){
    const p = this.player;
    if (!p || !p.charSpec.prazer || p.coupling <= 0) return;
    if (p.protectionHold && p.protection === level) {
      p.protectionHold = false;
      return;
    }
    p.protection = level;
    p.protectionHold = true;
  }

  _releaseProtection(){
    if (this.player) this.player.protectionHold = false;
  }

_switchToSlot(slot) {
  const p = this.player;
  if (!p) return;

  // ★ 切枪即退出投掷物选择
  p.activeThrowable = null;
  p._throwAiming = false;
  p.exoMountIdx = -1;
  p._noAutoReloadWeapon = null;
  if (this._clearThrowPreview) this._clearThrowPreview();
  if (this._removeHeldThrowable) this._removeHeldThrowable();

  this._syncWeaponsFromInventory();

  if (slot === 'fist') {
    if (p.activeSlot === 'fist') return;
    if (this.actionProcess.isRunning()) {
      if (!this.actionProcess.cancel('切换武器')) return;
    }
    p.activeSlot = 'fist';
    p.fireCd = Math.max(p.fireCd, 0.3);
    this._playSFX('switch');
    return;
  }

  if (!p.weapons[slot]) return;
  if (p.activeSlot === slot) return;

  if (this.actionProcess.isRunning()) {
    if (!this.actionProcess.cancel('切换武器')) return;
  }

  p.activeSlot = slot;
  p.fireCd = Math.max(p.fireCd, 0.3);
  this._playSFX('switch');
}


_switchWeapon(){
  const p = this.player;
  if (!p) return;

  // ★ 切枪即退出投掷物选择
  p.activeThrowable = null;
  p._throwAiming = false;
  p.exoMountIdx = -1;
  p._noAutoReloadWeapon = null;
  if (this._clearThrowPreview) this._clearThrowPreview();
  if (this._removeHeldThrowable) this._removeHeldThrowable();

  this._syncWeaponsFromInventory();

  const cycle = ['primary', 'secondary', 'melee', 'fist'];
  const available = cycle.filter(s => s === 'fist' || p.weapons[s] !== null);

  if (available.length <= 1) return;

  if (this.actionProcess.isRunning()) {
    if (!this.actionProcess.cancel('切换武器')) return;
  }

  let currentIdx = available.indexOf(p.activeSlot);
  if (currentIdx === -1) currentIdx = 0;
  const nextIdx = (currentIdx + 1) % available.length;
  const nextSlot = available[nextIdx];

  if (p.activeSlot === nextSlot) return;

  p.activeSlot = nextSlot;
  p.fireCd = Math.max(p.fireCd, 0.3);
  this._playSFX('switch');
}

  get currentWeapon(){
  const p = this.player;
  if (!p) return null;
  return p.activeWeapon;
}

  // ★ 头显在线时接管外骨骼硬点上的枪：4~9 直接切换，不改变玩家主/副手。
  _selectExoMount(idx) {
    const p = this.player;
    if (!p) return;
    if (!this._exoActive(p) || !p.exoVisor) {
      this._hint('需要外骨骼在供电状态并接入头显，才能切换挂载武器', 'y');
      return;
    }
    const w = p.exoMounts && p.exoMounts[idx];
    if (!w) { this._hint('该挂载硬点是空的', 'y'); return; }
    if (this.actionProcess.isRunning()) {
      if (!this.actionProcess.cancel('切换挂载武器')) return;
    }
    p.activeThrowable = null;
    p._throwAiming = false;
    if (this._clearThrowPreview) this._clearThrowPreview();
    if (this._removeHeldThrowable) this._removeHeldThrowable();
    p.exoMountIdx = idx;
    w._exoMountIndex = idx;
    p.fireCd = Math.max(p.fireCd, 0.28);
    this._playSFX('switch', { volume: 0.55 });
    this._log('外骨骼接管挂载：' + this.engine.i18n.t(w.def.name || '武器'), 'p');
  }

  _fireModeLabel(mode) {
    return { single: '单发', semi: '半自动', auto: '全自动', pump: '泵动' }[mode] || mode || '—';
  }

  _startWeaponInspect() {
    const p = this.player;
    const w = this.currentWeapon;
    if (!p || !w || w.isFist || !w.def) return;
    if (p.activeThrowable || p._throwAiming || p._controllingDrone) return;
    if (p._inspectT !== undefined) return;
    // 开镜/检视二选一：开镜时枪已贴到准星，强插检视会穿模
    if (p.ads) { this._hint('先退出开镜再检视武器', 'y'); return; }
    p._inspectT = 0;
    p._inspectDur = w.def.melee ? 2.2 : 3.0;
    p._inspectKind = w.def.melee ? 'melee' : 'gun';
    this._playSFX('switch', { volume: 0.3 });
    this._log('检视：' + this.engine.i18n.t(w.def.name || '武器'), 'p');
  }

  _toggleSideSight() {
    const p = this.player;
    const w = this.currentWeapon;
    if (!p || !w || !w.item || !w.item.attachments || !w.item.attachments.sideSight) {
      this._hint('当前武器没有安装侧瞄具', 'y');
      return;
    }
    p.sideSightOn = !p.sideSightOn;
    if (p.sideSightOn) p.ads = false;
    this._log('侧瞄：' + (p.sideSightOn ? '启用（开镜时枪身侧倾，无倍率）' : '关闭'), p.sideSightOn ? 'p' : 'y');
    this._playSFX('switch', { volume: 0.35 });
  }

  _cycleFireMode(){
    const w = this.currentWeapon;
    if (!w || w.isFist || (w.def && w.def.melee)) return;
    const modes = w.fireModes || [];
    if (modes.length <= 1) return;
    const idx = modes.indexOf(w.fireMode);
    w.fireMode = modes[(idx + 1) % modes.length];
    // 存回 item，换配件/重新同步后不会跳回默认模式
    if (w.item) w.item.fireMode = w.fireMode;
    this._log('开火模式：' + this._fireModeLabel(w.fireMode), 'p');
  }

  _startUnload(weaponUid){
    const p = this.player;
    if (!p || !p.alive) return;
    let w = this.currentWeapon;
    if (weaponUid) {
      w = Object.values(p.weapons || {}).find(x => x && x.item && x.item.uid === weaponUid) || null;
    }
    if (!w) return;
    if (w.isFist || (w.def && w.def.melee)) return;
    if (w.mag <= 0) return;
    if (this.actionProcess.isRunning()) { this._log('当前动作尚未完成', 'y'); return; }
    // 卸弹链比完整换弹快：0.75s 基准，作为独立动作进程，期间不能装填
    this.actionProcess.start({
      id: 'unload',
      label: '卸下弹链',
      duration: 0.55,
      cancelable: true,
      onComplete: () => {
        const inv = this.engine.app && this.engine.app.inventory;
        if (!inv) return;
        const res = inv.unloadAmmo(w.item.uid, null, Infinity);
        if (!res.ok) {
          this._log(res.reason === 'no_space' ? '背包/胸挂/口袋放不下卸下的子弹' : '卸下弹链失败', 'y');
          return;
        }
        this._log('已卸下弹链（' + res.removed + ' 发）', 'p');
      },
      onCancel: () => this._log('卸下弹链被中断', 'y'),
    });
  }

  // ★ 备用弹匣：只扫随身容器（含内部网格），不把仓库里的弹匣算进战斗换弹。
  // ★ 备用弹匣数量：用于 HUD 显示“还有几个满/半满弹匣”。
  _spareMagCount(weapon) {
    const inv = this.engine.app && this.engine.app.inventory;
    if (!inv || !weapon || !weapon.def) return 0;
    if (!inv.usesDetachableMagazine(weapon.def)) return 0;
    const currentMag = weapon.item && weapon.item.attachments ? weapon.item.attachments.mag : null;
    let n = 0;
    const scanGrid = (grid) => {
      if (!grid) return;
      for (const uid of grid.items.keys()) {
        const it = inv.items.get(uid);
        if (!it || it.table !== 'attach' || uid === currentMag) continue;
        const def = inv.getDef(it);
        if (!def || def.slot !== 'mag' || def.caliber !== weapon.def.ammoType) continue;
        if (((it.loaded && it.loaded.qty) || 0) > 0) n++;
      }
    };
    for (const name of ['chest', 'pocket', 'bag', 'safe']) scanGrid(inv.containers[name]);
    for (const name of ['bag', 'chest']) {
      const c = inv.containers[name];
      if (!c) continue;
      for (const uid of c.items.keys()) {
        const host = inv.items.get(uid);
        if (host && host.innerGrid) scanGrid(host.innerGrid);
      }
    }
    return n;
  }

  _findSpareMagazine(weapon) {
    const inv = this.engine.app && this.engine.app.inventory;
    if (!inv || !weapon || !weapon.def) return null;
    const currentMag = weapon.item && weapon.item.attachments ? weapon.item.attachments.mag : null;
    let best = null;
    const scanGrid = (grid) => {
      if (!grid) return;
      for (const uid of grid.items.keys()) {
        const it = inv.items.get(uid);
        if (!it || it.table !== 'attach' || uid === currentMag) continue;
        const def = inv.getDef(it);
        if (!def || def.slot !== 'mag' || def.caliber !== weapon.def.ammoType) continue;
        const qty = (it.loaded && it.loaded.qty) || 0;
        if (qty <= 0) continue;
        if (!best || qty > best.qty) best = { uid, item: it, qty };
      }
    };
    for (const name of ['chest', 'pocket', 'bag', 'safe']) scanGrid(inv.containers[name]);
    // 背包内部网格
    for (const name of ['bag', 'chest']) {
      const c = inv.containers[name];
      if (!c) continue;
      for (const uid of c.items.keys()) {
        const host = inv.items.get(uid);
        if (host && host.innerGrid) scanGrid(host.innerGrid);
      }
    }
    return best;
  }

  /* ===================== 逐发压弹 / 装填（可中断） =====================
     塔科夫式供弹：散装子弹不是“点一下瞬间装满”，而是一发一发压进去。
     - 可拆弹匣：子弹进弹匣 item；枪内 loaded 只是当前弹匣的镜像。
     - 转轮/管式/内置弹仓：没有弹匣，子弹直接进枪的弹仓。
     - ActionProcess 负责节奏；中断时已经压进去的子弹保留，这就是“部分装填”。
     - 进程期间目标弹匣/武器与当前弹药堆被锁定，背包不能把它们拖走。
     ================================================================ */
  isItemLocked(uid) {
    if (!uid || !this._loadJob) return false;
    return this._loadJob.targetUid === uid || this._loadJob.ammoUid === uid
      || this._loadJob.weaponUid === uid;
  }

  // 扫描随身容器，按首选弹种排序返回可压入的弹药堆。
  _compatibleAmmoStacks(inv, caliber, preferred) {
    if (!inv || !caliber) return [];
    const out = [];
    for (const name of ['chest', 'pocket', 'bag', 'safe']) {
      const c = inv.containers[name];
      if (!c) continue;
      for (const uid of c.items.keys()) {
        const it = inv.items.get(uid);
        if (!it || it.table !== 'ammo' || !(it.qty > 0)) continue;
        const ad = inv.getDef(it);
        if (!ad || ad.caliber !== caliber) continue;
        out.push({ uid, item: it, def: ad });
      }
    }
    out.sort((a, b) => {
      const ap = preferred && a.item.defId === preferred ? 1 : 0;
      const bp = preferred && b.item.defId === preferred ? 1 : 0;
      return bp - ap;
    });
    return out;
  }

  _findCompatibleAmmoUid(inv, caliber, preferred) {
    const list = this._compatibleAmmoStacks(inv, caliber, preferred);
    return list.length ? list[0].uid : null;
  }

  _loadOneRound(job) {
    const inv = this.engine.app && this.engine.app.inventory;
    if (!inv || !job) return { ok: false, reason: 'no_inv' };
    let uid = job.ammoUid;
    if (!uid || !inv.items.get(uid)) uid = this._findCompatibleAmmoUid(inv, job.caliber, job.preferred);
    job.ammoUid = uid;
    if (!uid) return { ok: false, reason: 'no_ammo' };
    const res = job.targetKind === 'mag'
      ? inv.loadOneRoundIntoMagazine(job.targetUid, uid)
      : inv.loadOneRoundIntoWeapon(job.targetUid, uid);
    if (res.ok) {
      job.loaded = (job.loaded || 0) + 1;
      // 这堆打空了就自动换下一堆兼容弹种
      if (!inv.items.get(uid)) job.ammoUid = null;
      if (job.weaponUid) this._syncWeaponsFromInventory();
    }
    return res;
  }

  // 公共入口：从背包/详情/快捷键开始“逐发压弹”。count=Infinity 表示能装多少装多少。
  startLoadRounds(targetUid, ammoUid, count, feedHint) {
    const inv = this.engine.app && this.engine.app.inventory;
    if (!inv || !targetUid) return { ok: false, reason: 'no_inv' };
    if (this.actionProcess.isRunning()) return { ok: false, reason: 'busy' };
    let target = inv.items.get(targetUid);
    if (!target) return { ok: false, reason: 'no_item' };

    // 拖到枪上时，可拆弹匣枪自动转成“给它的弹匣压弹”，避免绕过弹匣直接改枪。
    if (target.table === 'weapons') {
      const mag = inv.getMagazineOfWeapon(target);
      if (mag && inv.usesDetachableMagazine(inv.getDef(target))) {
        target = mag;
        targetUid = mag.uid;
        feedHint = 'mag';
      }
    }
    let caliber = null, cap = 0, queueLen = 0, targetKind = 'weapon', weaponDef = null, weaponUid = null;
    if (target.table === 'attach') {
      const nm = inv.normalizeMagazine(target);
      if (!nm) return { ok: false, reason: 'not_mag' };
      caliber = nm.def.caliber;
      cap = nm.cap;
      queueLen = nm.loaded.queue.length;
      targetKind = 'mag';
      const ownerUid = inv.parentOf.get(targetUid);
      const owner = ownerUid && inv.items.get(ownerUid);
      if (owner && owner.table === 'weapons') weaponUid = ownerUid;
    } else if (target.table === 'weapons') {
      const norm = inv.normalizeLoaded(target);
      weaponDef = norm && norm.def;
      if (!weaponDef || weaponDef.launcher) return { ok: false, reason: 'not_supported' };
      if (inv.getMagazineOfWeapon(target)) return { ok: false, reason: 'has_mag' };
      // 可拆弹匣枪没装弹匣时，散装子弹不能绕过弹匣直接塞进枪里。
      if (inv.usesDetachableMagazine(weaponDef)) return { ok: false, reason: 'no_mag' };
      caliber = weaponDef.ammoType;
      cap = norm.cap;
      queueLen = norm.loaded.queue.length;
      weaponUid = target.uid;
      feedHint = weaponDef.feed || feedHint;
    } else {
      return { ok: false, reason: 'not_feed' };
    }
    const space = Math.max(0, cap - queueLen);
    if (space <= 0) return { ok: false, reason: 'full' };
    const stacks = this._compatibleAmmoStacks(inv, caliber, target.loadedPreference || (weaponDef && weaponDef.loadedPreference));
    const available = ammoUid
      ? ((inv.items.get(ammoUid) && inv.items.get(ammoUid).qty) || 0)
      : stacks.reduce((a, s) => a + (s.item.qty || 0), 0);
    if (available <= 0) return { ok: false, reason: 'no_ammo' };
    const want = Math.max(1, Math.min(space, count === undefined || count === null || count === Infinity ? space : count, available));
    const feed = feedHint || (targetKind === 'mag' ? 'mag' : 'internal');
    // 每发间隔：压弹匣最慢，转轮次之，管式霰弹更慢，内置弹仓需要逐发推弹。
    const interval = feed === 'cylinder' ? 0.42 : (feed === 'tube' ? 0.68 : (feed === 'internal' ? 0.85 : 0.52));
    const duration = 0.18 + want * interval;
    const job = {
      targetUid, targetKind, ammoUid: ammoUid || null, caliber, want,
      loaded: 0, feed, weaponUid,
      preferred: target.loadedPreference || (weaponDef ? weaponDef.loadedPreference : null),
      startX: this.player ? this.player.body.position.x : 0,
      startZ: this.player ? this.player.body.position.z : 0,
      startedAt: this.time,
    };
    this._loadJob = job;
    const label = feed === 'mag' ? '压弹' : (feed === 'cylinder' ? '装填转轮' : (feed === 'tube' ? '装填弹仓' : '装填弹药'));
    const ok = this.actionProcess.start({
      id: 'loadmag',
      label: `${label} 0/${want}`,
      duration,
      cancelable: true,
      onTick: (pct) => {
        if (!this._loadJob || this._loadJob !== job) return;
        const targetCount = Math.min(want, Math.floor(pct * want + 1e-6));
        while (job.loaded < targetCount) {
          const r = this._loadOneRound(job);
          if (!r.ok) {
            if (r.reason !== 'full') {
              this._log('压弹中止：' + (r.reason === 'no_ammo' ? '没有兼容弹药' : (r.reason === 'no_space' ? '背包放不下' : r.reason)), 'y');
            }
            this.actionProcess.cancel('no_ammo', true);
            return;
          }
        }
        const pr = this.actionProcess.getProgress();
        if (pr && this.actionProcess.current) {
          this.actionProcess.current.label = `${label} ${job.loaded}/${want}`;
        }
      },
      onComplete: () => {
        if (this._loadJob === job) {
          // 最后一帧可能因浮点没有 tick 到满，补齐
          while (job.loaded < want) {
            const r = this._loadOneRound(job);
            if (!r.ok) break;
          }
          this._loadJob = null;
          if (job.weaponUid) this._syncWeaponsFromInventory();
          this._log(`${label}完成：${job.loaded}/${want} 发`, 'p');
        }
      },
      onCancel: (reason) => {
        if (this._loadJob === job) {
          this._loadJob = null;
          if (job.weaponUid) this._syncWeaponsFromInventory();
          this._log(`${label}中断：已装入 ${job.loaded}/${want} 发（保留在弹匣内）`, 'y');
        }
      },
    });
    if (ok) {
      this._playSFX('reload', { volume: 0.55 });
      this.emitSound('benign', 0.25, 8, this.player.body.position.x, this.player.body.position.z, 'player', 'player');
    } else {
      this._loadJob = null;
    }
    return { ok: !!ok, want, job };
  }

  _startReload(){
    const p = this.player;
    const w = this.currentWeapon;
    if (!w || !p.alive) return;
    if (this.time < (this._reloadBlockUntil || 0)) return;
    if (w.isFist || (w.def && w.def.melee)) {
      this._log('当前武器无法换弹', 'y');
      return;
    }
    // ★ 榴弹炮：逐发装填投掷物实物，保持原有独立动作。
    if (w.def && w.def.launcher) {
      if (this.actionProcess.isRunning()) return;
      if (w.mag >= w.magCap) { this._log('四联弹膛已装满', 'y'); return; }
      const inv0 = this.engine.app && this.engine.app.inventory;
      const n = inv0 ? this._countLauncherNades(inv0) : 0;
      if (n <= 0) { this._log('没有可装填的投掷物（高爆弹/温压弹/手雷均可）', 'y'); return; }
      const realistic = true;
      const lwr = AISystem._weaponRule(this, w.def);
      const duration = (w.def.reload || 4.4) * (realistic ? (lwr.reloadRealMul || 1.3) : (lwr.reloadFastMul || 0.85));
      this.actionProcess.start({
        id: 'reload',
        label: '逐发装填榴弹',
        duration,
        cancelable: true,
        onComplete: () => this._finishReload(),
        onCancel: () => this._log('装填被中断', 'y'),
      });
      this._playSFX('reload');
      return;
    }
    if (this.actionProcess.isRunning()) return;
    const inv = this.engine.app && this.engine.app.inventory;
    if (!inv || !w.item) return;
    const feed = w.def.feed || 'mag';

    // ★ 转轮 / 管式霰弹 / 内置弹仓：没有可拆弹匣，逐发把散装子弹压进弹仓。
    if (feed !== 'mag') {
      const norm = inv.normalizeLoaded(w.item);
      if (!norm) return;
      if (norm.loaded.queue.length >= norm.cap) { this._log('弹仓已装满', 'y'); return; }
      const available = inv.countCompatibleAmmo(w.def, ['chest', 'pocket', 'bag', 'safe']);
      if (available <= 0) { this._log('没有兼容的散装弹药', 'y'); return; }
      const r = this.startLoadRounds(w.item.uid, null, norm.cap - norm.loaded.queue.length, feed);
      if (!r.ok) this._log(r.reason === 'busy' ? '当前动作尚未完成' : '无法装填', 'y');
      return;
    }

    // ★ 可拆弹匣：必须先有弹匣，否则枪只是一块铁。
    const magUid = w.item.attachments && w.item.attachments.mag;
    if (!magUid) {
      this._log('没有安装弹匣，无法换弹（先在背包里装弹匣）', 'y');
      return;
    }
    const mag = inv.items.get(magUid);
    const nm = inv.normalizeMagazine(mag);
    if (!nm) { this._log('弹匣数据异常', 'y'); return; }
    if (nm.loaded.queue.length >= nm.cap) { this._log('弹匣已满', 'y'); return; }

    // ★ 塔科夫式换弹：优先换上一个已压好子弹的备用弹匣，而不是凭空补弹。
    const spare = this._findSpareMagazine(w);
    if (spare && spare.item.loaded && spare.item.loaded.qty > nm.loaded.queue.length) {
      const reloadMul0 = (w.def.reload || 2.3) * (AISystem._weaponRule(this, w.def).reloadRealMul || 1.5)
        * (w.mods ? (w.mods.reloadMul || 1) : 1);
      this.actionProcess.start({
        id: 'reload',
        label: '更换弹匣',
        duration: Math.max(1.2, reloadMul0),
        cancelable: true,
        onComplete: () => {
          const inv2 = this.engine.app && this.engine.app.inventory;
          const cur = this.currentWeapon;
          if (!inv2 || !cur || cur !== w) return;
          const magItem = inv2.items.get(spare.uid);
          if (!magItem) return;
          const r = inv2.attachTo(w.item.uid, 'mag', spare.uid);
          if (!r.ok) { this._log('换弹匣失败：' + (r.reason || '未知'), 'y'); return; }
          const oldMag = r.swapped && inv2.items.get(r.swapped);
          if (oldMag) {
            let placed = false;
            for (const t of ['bag', 'chest', 'pocket', 'safe']) {
              if (inv2.addToContainer(t, oldMag.uid).ok) { placed = true; break; }
            }
            if (!placed) {
              // 没有空间放旧弹匣：整体撤销，避免凭空吞掉一个弹匣
              inv2.attachTo(w.item.uid, 'mag', oldMag.uid);
              // 新弹匣已经从原格取出，必须放回某个容器，不能变成不可见幽灵。
              let back = false;
              for (const t of ['bag', 'chest', 'pocket', 'safe', 'stash']) {
                if (inv2.addToContainer(t, spare.uid, { ignoreWeight: true }).ok) { back = true; break; }
              }
              if (!back) this._log('警告：换下的新弹匣没有可放置的格子，请立即整理背包', 'r');
              this._log('背包没有空间放换下的弹匣，换弹取消', 'y');
              return;
            }
          }
          this._syncWeaponsFromInventory();
          if (this.training && this.training.infiniteAmmo && w.item.loaded) {
            const fillId = w.item.loaded.queue[0] || w.def.ammoType;
            while (w.item.loaded.queue.length < w.magCap) w.item.loaded.queue.push(fillId);
            w.item.loaded.qty = w.item.loaded.queue.length;
            inv2._syncMagLoaded(w.item, spare.uid);
          }
          this._log('已更换弹匣：' + (magItem.defId || '弹匣'), 'p');
        },
        onCancel: () => this._log('更换弹匣被中断', 'y'),
      });
      this._playSFX('reload', { volume: 0.5 });
      return;
    }

    // ★ 没有备用弹匣：给当前弹匣逐发压散装子弹（慢，可中断，压多少算多少）。
    //   这是“备用弹匣全部用尽”后的最后手段，不是每次换弹的默认动作。
    const available = inv.countCompatibleAmmo(w.def, ['chest', 'pocket', 'bag', 'safe']);
    if (available <= 0) { this._log('无备用弹药', 'y'); return; }
    this._log('备用弹匣已用尽：开始逐发压弹（可中断，已压入的保留）', 'y');
    const r = this.startLoadRounds(magUid, null, nm.cap - nm.loaded.queue.length, 'mag');
    if (!r.ok) this._log(r.reason === 'busy' ? '当前动作尚未完成' : '无法压弹', 'y');
  }

      _finishReload(){
  const p = this.player;
  const w = this.currentWeapon;
  if (!w) return;
  if (w.def && w.def.launcher) return this._finishLauncherReload(w);
  let need = w.magCap - w.mag;
  if (need <= 0) return;
  const inv = this.engine.app.inventory;
  inv.normalizeLoaded(w.item);
  const loaded = w.item.loaded;
  const queue = loaded.queue;
  need = Math.max(0, w.magCap - queue.length);
  if (need <= 0) return;

  // ★ 靶场无限弹药：保留玩家自己排好的弹链顺序，只补足到满弹匣，
  //   不再用默认弹种覆盖整条弹链（旧版会把特殊弹全部冲掉）。
  if (this.training && this.training.infiniteAmmo) {
    const preferred = w.item.loadedPreference;
    const prefDef = preferred ? inv.content.get('ammo', preferred) : null;
    const fillId = (prefDef && inv.isAmmoCompatible(w.def, prefDef)) ? preferred : w.def.ammoType;
    while (queue.length < w.magCap) queue.push(fillId);
    if (queue.length > w.magCap) queue.length = w.magCap;
    loaded.qty = queue.length;
    loaded.ammoType = queue[0] || fillId;
    return;
  }

  const targets = ['chest', 'pocket', 'bag', 'safe'];
  let loadedCount = 0;
  const needMore = () => loadedCount < need;

  // ★ 首选弹种优先；找不到时再按容器顺序装兼容弹种
  const fillFrom = (forceDefId) => {
    for (const t of targets) {
      if (!needMore()) return;
      const c = inv.containers[t];
      if (!c) continue;
      for (const uid of Array.from(c.items.keys())) {
        if (!needMore()) return;
        const it = inv.items.get(uid);
        if (!it || it.table !== 'ammo') continue;
        const ad = inv.getDef(it);
        if (!ad || !inv.isAmmoCompatible(w.def, ad)) continue;
        if (forceDefId && it.defId !== forceDefId) continue;

        const take = Math.min(it.qty, need - loadedCount);
        for (let i = 0; i < take; i++) queue.push(it.defId);
        loadedCount += take;
        it.qty -= take;
        if (it.qty <= 0) inv.destroyItem(uid);
      }
    }
  };
  fillFrom(w.item.loadedPreference);
  fillFrom(null);
  loaded.qty = queue.length;
  loaded.ammoType = queue[0] || w.def.ammoType;
  // ★ 弹匣枪的弹链镜像必须回写弹匣，否则关背包/切枪后弹匣还是旧数量。
  if (w.item.attachments && w.item.attachments.mag) {
    inv._syncMagLoaded(w.item, w.item.attachments.mag);
  }
}

  // 四联榴弹炮：把随身容器里的投掷物实物逐发塞进弹膛（队列项带 nade: 前缀）。
  _finishLauncherReload(w) {
    const inv = this.engine.app && this.engine.app.inventory;
    if (!inv || !w || !w.item) return;
    const queue = w.item.loaded.queue;
    let need = Math.max(0, w.magCap - queue.length);
    if (need <= 0) return;
    if (this.training && this.training.infiniteAmmo) {
      while (queue.length < w.magCap) queue.push(queue[0] || 'nade:frag');
      w.item.loaded.qty = queue.length;
      w.item.loaded.ammoType = queue[0] || '40mm';
      return;
    }
    const containers = ['chest', 'pocket', 'bag', 'safe'];
    const fillFrom = (wantDefId) => {
      for (const name of containers) {
        if (need <= 0) return;
        const c = inv.containers[name];
        if (!c) continue;
        for (const uid of Array.from(c.items.keys())) {
          if (need <= 0) return;
          const it = inv.items.get(uid);
          if (!it || it.table !== 'nade') continue;
          if (wantDefId && it.defId !== wantDefId) continue;
          const take = Math.min(it.qty || 1, need);
          for (let i = 0; i < take; i++) queue.push('nade:' + it.defId);
          need -= take;
          it.qty -= take;
          if (it.qty <= 0) inv.destroyItem(uid);
        }
      }
    };
    // ★ 详情里“设为首选”对榴弹炮同样有效：先装首选弹种，再补其他投掷物。
    const prefRaw = w.item.loadedPreference ? String(w.item.loadedPreference) : null;
    const prefId = prefRaw ? prefRaw.replace(/^nade:/, '') : null;
    fillFrom(prefId);
    fillFrom(null);
    w.item.loaded.qty = queue.length;
    w.item.loaded.ammoType = queue[0] || '40mm';
    this._log('榴弹弹膛：' + queue.length + ' / ' + w.magCap, 'p');
  }

  _countLauncherNades(inv) {
    if (!inv) return 0;
    let n = 0;
    for (const name of ['chest', 'pocket', 'bag', 'safe']) {
      const c = inv.containers[name];
      if (!c) continue;
      for (const uid of c.items.keys()) {
        const it = inv.items.get(uid);
        if (it && it.table === 'nade') n += (it.qty || 1);
      }
    }
    return n;
  }

_meleeAttack(owner, weapon) {
  if (!weapon || !weapon.def) return;
  const def = weapon.def;
  // ★ 刀术循环：每把刀有自己的 moveset；连续出刀按顺序推进，2.4s 不出刀重置。
  const moveset = (Array.isArray(def.moveset) && def.moveset.length)
    ? def.moveset
    : [{ label: null, mul: 1, range: def.range || 1.5, cd: def.cooldown || 0.5, bleed: 1 }];
  if (!weapon._comboIdx || (this.time - (weapon._comboAt || 0)) > 2.4) weapon._comboIdx = 0;
  const moveIdx = weapon._comboIdx % moveset.length;
  const move = moveset[moveIdx];
  weapon._comboIdx = (moveIdx + 1) % moveset.length;
  weapon._comboAt = this.time;
  owner.fireCd = move.cd || def.cooldown || 0.5;
  // 玩家近战动作：把当前的 moveset 招式交给视图武器播动画，不再永远只做“刺”
  if (owner === this.player) {
    if (owner._inspectT !== undefined) { delete owner._inspectT; delete owner._inspectDur; delete owner._inspectKind; }
    owner._meleeAnim = {
      t: 0,
      dur: Math.max(0.22, Math.min(0.9, owner.fireCd)),
      kind: move.label || '',
      idx: moveIdx,
    };
  }

  const range = move.range || def.range || 1.5;
  const hits = Math.max(1, Math.min(8, move.hits || 1));

  // ★ Prazer 的拳/近战伤害按 Aselevel 力量放大；人类保持基准
  const energy = (def.damage || 80) * (move.mul || 1) * this._meleeStrengthMul(owner);
  const pen = 6;

  // ★ 玩家近战用相机真实朝向（可抬头劈头/低头砍腿），AI 仍用水平朝向
  const cam = this.engine.renderer.camera;
  let ox, oy, oz, baseX, baseY, baseZ;
  if (owner === this.player) {
    const origin = new THREE.Vector3();
    cam.getWorldPosition(origin);
    const dir = new THREE.Vector3();
    cam.getWorldDirection(dir);
    ox = origin.x; oy = origin.y; oz = origin.z;
    baseX = dir.x; baseY = dir.y; baseZ = dir.z;
  } else {
    // ★ 旧实现错误使用了玩家相机 yaw，导致 AI 近战永远朝玩家面朝的方向挥
    const yaw = owner.angle || 0;
    ox = owner.body.position.x;
    oy = owner.body.position.y;
    oz = owner.body.position.z;
    baseX = Math.cos(yaw); baseY = 0; baseZ = Math.sin(yaw);
  }

  let hitAny = false;
  for (let h = 0; h < hits; h++) {
    // 转刀：在同一瞬间多道刀光，方向在正面 ±0.55rad 内抖动
    let dirX = baseX, dirY = baseY, dirZ = baseZ;
    if (hits > 1) {
      const a = (Math.random() * 2 - 1) * 0.55;
      const ca = Math.cos(a), sa = Math.sin(a);
      dirX = baseX * ca - baseZ * sa;
      dirZ = baseX * sa + baseZ * ca;
    }
    const hit = this.physics.raycast(
      ox, oy, oz, dirX, dirY, dirZ, range,
      body => body !== owner.body && (body.userData && (body.userData.type === 'enemy' || body.userData.type === 'player'))
    );
    if (!hit) {
      // ★ 倒地目标碰撞体只有半米高，水平挥刀会从头顶掠过。
      //   这里补一次“近身横扫”：按水平距离/朝向/高度容差找目标，再做遮挡检查。
      const ownerFaction = owner.faction || (owner.spec && owner.spec.faction) || (owner === this.player ? 'player' : 'enemy');
      const candidates = [];
      if (this.player) candidates.push(this.player);
      for (const e of this.enemies) if (e.alive) candidates.push(e);
      for (const t of candidates) {
        if (!t || t === owner || !t.alive || !t.body) continue;
        const tf = t === this.player ? 'player' : (t.faction || (t.spec && t.spec.faction));
        if (!this.isHostile(ownerFaction, tf)) continue;
        const tdx = t.body.position.x - ox, tdz = t.body.position.z - oz;
        const hd = Math.hypot(tdx, tdz);
        if (hd > range + (t.body.radius || 0.5)) continue;
        if (Math.abs(t.body.position.y - oy) > 1.9) continue;
        const dot = hd > 0.01 ? (tdx / hd) * baseX + (tdz / hd) * baseZ : 1;
        if (dot < 0.35) continue; // 只扫正面
        const los = this.physics.raycast(ox, oy, oz, tdx, t.body.position.y - oy, tdz,
          Math.hypot(tdx, t.body.position.y - oy, tdz) + 0.2,
          body => body.userData && body.userData.type === 'obstacle');
        if (los && los.t < hd - 0.4) continue;
        if (t === this.player) this._damagePlayer(t, energy, pen, 'thorax', ox, oz, owner, 'melee');
        else this._damageEnemy(t, energy, pen, 'thorax', owner === this.player, 'melee');
        // ★ 钝性重击的力量差距：明显压制时目标失稳，极端差距直接击倒。
        this._applyStabilityImpact(owner, t, energy, 'melee');
        hitAny = true;
      }
      continue;
    }
    hitAny = true;
    const targetBody = hit.body;
    const hitY = hit.point.y;
    const relY = hitY - targetBody.position.y;
    const hh = targetBody.halfH || 1.2;
    const r = relY / hh;
    let part;
    if (r > 0.5625) part = 'head';
    else if (r > 0.0833) part = 'thorax';
    else if (r > -0.1667) part = 'abdomen';
    else part = 'legs';

    const isEnemy = targetBody.userData && targetBody.userData.type === 'enemy';
    const target = isEnemy ? targetBody.userData.ref : (targetBody.userData.type === 'player' ? targetBody.userData.ref : null);
    if (target) {
      if (isEnemy) {
        // ★ 近战同样允许同阵营友伤
        this._damageEnemy(target, energy, pen, part, owner === this.player, 'melee');
      } else {
        this._damagePlayer(target, energy, pen, part,
          owner.body.position.x, owner.body.position.z, owner, 'melee');
      }
      this._applyStabilityImpact(owner, target, energy, 'melee');
      // ★ 夜切这类刀术的高出血：命中的同时额外撕开伤口，不只靠一次动能判定
      if (def.bleedMul && def.bleedMul > 1 && target.status && target.alive) {
        const extra = Math.max(1, Math.min(2, Math.round(def.bleedMul / 1.4)));
        const lv = Math.max(1, Math.min(4, Math.ceil((move.bleed || 1) * 1.5)));
        for (let k = 0; k < extra; k++) target.status.addWound(part, lv);
      }
    }
  }

  // 转刀在 0.1s 内完成：视觉上给一圈短刀光，手感上只播一次命中声
  if (hits > 1) {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      this._spawnTracer(ox, oy - 0.1, oz,
        ox + Math.cos(a) * 1.1, oy + Math.sin(a * 1.7) * 0.35, oz + Math.sin(a) * 1.1, 0xbfe8ff);
    }
    if (owner === this.player && this.engine.cameraCtl) this.engine.cameraCtl.shake(0.28, 0.12);
  } else if (owner === this.player && this.engine.cameraCtl) {
    // 每次挥刀给一点镜头冲击，避免“摊煎饼”式的无力感
    this.engine.cameraCtl.shake(0.12, 0.06);
  }
  if (hitAny) this._playSFX('hit', { volume: hits > 1 ? 0.62 : 0.5 });

  if (owner.weaponGroup) {
    const baseZ = -0.4;
    owner.weaponGroup.position.z = baseZ + 0.2;
    setTimeout(() => {
      if (owner.weaponGroup) owner.weaponGroup.position.z = baseZ;
    }, 120);
  }
}

  /* ===================== 快速近战（玩家） ===================== */
  // 靠近敌人时自动出现提示/按钮；优先使用随身刀，没有刀则拳击。
  // 不切换当前武器，不打断枪械状态，是一个短促的应急近战动作。
  _nearestMeleeTarget(p, range) {
    if (!p || !p.body) return null;
    const ex = Math.cos(this.engine.cameraCtl.yaw);
    const ez = Math.sin(this.engine.cameraCtl.yaw);
    let best = null, bestD = range || 2.9;
    for (const e of this.enemies) {
      if (!e || !e.alive || !e.body) continue;
      if (!this.isHostile('player', e.faction || (e.spec && e.spec.faction))) continue;
      const dx = e.body.position.x - p.body.position.x;
      const dz = e.body.position.z - p.body.position.z;
      const d = Math.hypot(dx, dz);
      if (d > bestD) continue;
      const dot = d > 0.01 ? (dx / d) * ex + (dz / d) * ez : 1;
      if (dot < 0.15) continue; // 只提示正面/侧前方的目标
      best = e; bestD = d;
    }
    return best;
  }

  _findCarriedMelee(inv) {
    if (!inv) return null;
    const tryUid = (uid, table) => {
      const item = uid ? inv.items.get(uid) : null;
      if (!item) return null;
      const def = inv.getDef(item);
      return def ? { item, def, table: item.table } : null;
    };
    const equipped = tryUid(inv.equipped && inv.equipped.melee, 'melee');
    if (equipped && equipped.table === 'melee') return equipped;
    // 没装备刀时，翻随身容器的近战物品（含背包内部网格）
    const scanGrid = (grid) => {
      if (!grid) return null;
      for (const uid of grid.items.keys()) {
        const item = inv.items.get(uid);
        if (item && item.table === 'melee') {
          const def = inv.getDef(item);
          if (def) return { item, def, table: 'melee' };
        }
      }
      return null;
    };
    for (const name of ['chest', 'pocket', 'bag', 'safe']) {
      const hit = scanGrid(inv.containers[name]);
      if (hit) return hit;
      const c = inv.containers[name];
      if (!c) continue;
      for (const uid of c.items.keys()) {
        const host = inv.items.get(uid);
        if (host && host.innerGrid) {
          const h2 = scanGrid(host.innerGrid);
          if (h2) return h2;
        }
      }
    }
    return null;
  }

  _quickMelee(p) {
    if (!p || !p.alive || !p.body) return false;
    if (p.status && (p.status.isDowned() || this.time < (p._knockdownUntil || 0))) return false;
    if (this.time < (p._quickMeleeCd || 0)) return false;
    const target = this._nearestMeleeTarget(p, 3.0);
    if (!target) { this._hint('附近没有可近战的目标', 'y'); return false; }
    // 快速近战时立即收镜：近战动作不应保留开镜 FOV/散布状态。
    p.ads = false;
    p._adsToggled = false;
    const inv = this.engine.app && this.engine.app.inventory;
    const carried = this._findCarriedMelee(inv);
    const base = carried ? carried.def : FIST_DEF;
    // 快速近战使用独立招式：短、快、伤害约为武器基础伤害的 0.85，
    // 不推进刀术连段，避免“应急近战”变成慢速重击。
    const def = Object.assign({}, base, {
      isQuickMelee: true,
      damage: (base.damage || FIST_DEF.damage || 80) * 0.85,
      range: 2.4,
      cooldown: 0.55,
      moveset: [{ label: 'quick_melee', mul: 1, range: 2.4, cd: 0.55, bleed: 1 }],
    });
    const temp = { def, isMelee: true, mag: Infinity, reserve: 0, fireCd: 0 };
    p._quickMeleeCd = this.time + 0.55;
    p.stamina = Math.max(0, (p.stamina || 0) - (carried ? 5 : 8));
    this._meleeAttack(p, temp);
    // 快速近战不应让枪械也进入长冷却：只给极短的抬枪时间。
    p.fireCd = Math.max(p.fireCd || 0, 0.22);
    this._log(carried ? ('快速近战：' + this.engine.i18n.t(base.name || '刀')) : '快速近战：拳击', 'y');
    return true;
  }

  _updateQuickMeleeHint(p) {
    const el = document.getElementById('quick-melee-hint');
    if (!el) return;
    const can = !!(p && p.alive && !p._controllingDrone
      && !(p.status && p.status.isDowned())
      && this.time >= (p._knockdownUntil || 0)
      && this._nearestMeleeTarget(p, 2.9));
    el.style.display = can ? 'block' : 'none';
  }

  /* ===================== 尾击（Prazer 专属） ===================== */
  // 尾部最大绕力约 730·ln(A) kg，是徒手硬拉力的 5 倍以上；
  // 游戏内取 2.2 倍拳击能量，代价是 24 点体力和 1.1s 冷却。
  _tailStrike(owner) {
    if (!owner || !owner.body) return false;
    const spec = owner.charSpec || owner.spec || {};
    if (!spec.prazer) {
      if (owner === this.player) this._hint('人类没有可用的尾巴', 'y');
      return false;
    }
    if (owner === this.player) {
      if (owner._controllingDrone) return false;
      if (owner.status && owner.status.isDowned()) return false;
      if (owner._tailCd && this.time < owner._tailCd) return false;
      const cost = 24;
      if (owner.stamina < cost) {
        this._hint('体力不足，无法尾击', 'y');
        return false;
      }
      owner.stamina -= cost;
      owner._tailCd = this.time + 1.1;
      owner.fireCd = Math.max(owner.fireCd || 0, 0.55);
    } else {
      if (owner._tailCd && this.time < owner._tailCd) return false;
      owner._tailCd = this.time + 1.6;
    }

    const range = 2.8;
    const cam = this.engine.renderer.camera;
    let ox, oy, oz, dx, dy, dz;
    if (owner === this.player) {
      const origin = new THREE.Vector3();
      cam.getWorldPosition(origin);
      const dir = new THREE.Vector3();
      cam.getWorldDirection(dir);
      ox = origin.x; oy = origin.y; oz = origin.z;
      dx = dir.x; dy = dir.y; dz = dir.z;
    } else {
      const yaw = owner.angle || 0;
      ox = owner.body.position.x;
      oy = owner.body.position.y;
      oz = owner.body.position.z;
      dx = Math.cos(yaw); dy = 0; dz = Math.sin(yaw);
    }
    const hit = this.physics.raycast(ox, oy, oz, dx, dy, dz, range,
      body => body !== owner.body && (body.userData && (body.userData.type === 'enemy' || body.userData.type === 'player')));
    const energy = (FIST_DEF.damage || 80) * this._meleeStrengthMul(owner) * 2.2;
    const end = hit && hit.point ? hit.point : new THREE.Vector3(ox + dx * range, oy + dy * range, oz + dz * range);
    this._spawnTracer(ox, oy - 0.2, oz, end.x, end.y, end.z, 0xffcc66);
    if (owner === this.player && this.engine.cameraCtl) {
      this.engine.cameraCtl.shake(0.35, 0.18);
    }
    if (hit) {
      const targetBody = hit.body;
      const relY = hit.point.y - targetBody.position.y;
      const hh = targetBody.halfH || 1.2;
      const r = relY / hh;
      let part = 'thorax';
      if (r > 0.5625) part = 'head';
      else if (r > 0.0833) part = 'thorax';
      else if (r > -0.1667) part = 'abdomen';
      else part = 'legs';
      if (targetBody.userData.type === 'enemy') {
        const targetEnemy = targetBody.userData.ref;
        this._damageEnemy(targetEnemy, energy, 7, part, owner === this.player, 'melee');
      } else if (targetBody.userData.type === 'player') {
        const targetPlayer = targetBody.userData.ref;
        this._damagePlayer(targetPlayer, energy, 7, part,
          owner.body.position.x, owner.body.position.z, owner, 'melee');
      }
      const hitTarget = targetBody.userData.type === 'enemy'
        ? targetBody.userData.ref : targetBody.userData.ref;
      this._applyStabilityImpact(owner, hitTarget, energy, 'melee');
      this._playSFX('hit', { volume: 0.65 });
    } else {
      this._playSFX('switch', { volume: 0.35 });
    }
    // 尾部横扫的视觉：角色轻微侧转
    if (owner.mesh && owner !== this.player) {
      const orig = owner.mesh.rotation.y;
      owner.mesh.rotation.y = orig + (Math.random() < 0.5 ? -0.5 : 0.5);
      setTimeout(() => { if (owner.mesh) owner.mesh.rotation.y = orig; }, 140);
    }
    return true;
  }

  /* ===================== 投掷物（有 owner） ===================== */
  _throwGrenade(owner) {
    if (!owner || !owner.body) return;
    if (owner === this.player && (owner.grenades || 0) <= 0) {
      this._log('没有可投掷物', 'y');
      return;
    }
    if (owner === this.player) owner.grenades--;

    const def = this.engine.content.get('nade', 'frag');
    if (!def) return;

    const cam = this.engine.renderer.camera;
    const origin = new THREE.Vector3();
    cam.getWorldPosition(origin);
    const dir = new THREE.Vector3();
    cam.getWorldDirection(dir);
    const start = origin.clone().add(dir.clone().multiplyScalar(0.5));

    const geo = new THREE.SphereGeometry(0.12, 8, 6);
    const mat = new THREE.MeshStandardMaterial({ color: def.color || 0x3a3a3a, roughness: 0.6, metalness: 0.3 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(start);
    this.engine.renderer.scene.add(mesh);

    const speed = 20;
    this.projectiles.push({
      owner, mesh,
      pos: start.clone(),
      vel: new THREE.Vector3(dir.x * speed, dir.y * speed + 2.5, dir.z * speed),
      fuse: def.fuse || 3,
      damage: def.damage || 1500,
      radius: def.radius || 6,
      name: this.engine.i18n.t(def.name),
    });

    this.combatLog.push({ type: 'nade_throw', t: this.time, name: this.engine.i18n.t(def.name), distance: 0 });
    this._playSFX('switch', { volume: 0.4 });
    owner.fireCd = Math.max(owner.fireCd || 0, 0.4);
  }

  _updateProjectiles(dt) {
    if (!this.projectiles || this.projectiles.length === 0) { this._updateNadeWarning(); return; }
    const G = 14.0;
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      if (!pr || !pr.mesh || !pr.pos) { this.projectiles.splice(i, 1); continue; }
      const ox = pr.pos.x, oy = pr.pos.y, oz = pr.pos.z;
      // ★ 半追踪导弹：按有限转向率追向目标胸口；目标死亡/丢失后恢复自由飞行。
      if (pr.homingTarget) {
        const ht = pr.homingTarget;
        if (!ht.alive || !ht.body) {
          pr.homingTarget = null;
        } else {
          const tx = ht.body.position.x;
          const ty = ht.body.position.y + (ht.body.halfH || 0.9) * 0.2;
          const tz = ht.body.position.z;
          const dx = tx - pr.pos.x, dy = ty - pr.pos.y, dz = tz - pr.pos.z;
          const dl = Math.hypot(dx, dy, dz) || 1;
          const sp = pr.homingSpeed || 28;
          const k = Math.min(1, (pr.homingTurn || 1.2) * dt);
          pr.vel.x += (dx / dl * sp - pr.vel.x) * k;
          pr.vel.y += (dy / dl * sp - pr.vel.y) * k;
          pr.vel.z += (dz / dl * sp - pr.vel.z) * k;
          // 近炸引信：贴到 1.4m 内直接引爆，不要求撞上身体
          if (dl < 1.4) pr.fuse = 0;
          pr.trailT = (pr.trailT || 0) - dt;
          if (pr.trailT <= 0) {
            pr.trailT = 0.05;
            this._spawnTracer(pr.pos.x, pr.pos.y, pr.pos.z,
              pr.pos.x - pr.vel.x * 0.06, pr.pos.y - pr.vel.y * 0.06, pr.pos.z - pr.vel.z * 0.06, 0xff8a3a);
          }
        }
      }
      if (!pr.noGravity) pr.vel.y -= G * dt;
      pr.pos.x += pr.vel.x * dt;
      pr.pos.y += pr.vel.y * dt;
      pr.pos.z += pr.vel.z * dt;

      // ★ 压感式：撞到墙/地面/人立即生效，但必须有“解除保险后的最小飞行距离”。
      //   现实中的压感引信也不是离手 5cm 就炸；旧版把出手点前 0.5m 当作可碰撞点，
      //   贴墙/低头/身体边缘都会让它刚脱手就在脚边炸开。
      if (pr.trigger === 'impact') {
        if (pr.pos.y < 0.04) pr.pos.y = 0.04;
        const sx = pr.startPos ? pr.startPos.x : ox, sy = pr.startPos ? pr.startPos.y : oy, sz = pr.startPos ? pr.startPos.z : oz;
        const travelled = Math.hypot(pr.pos.x - sx, pr.pos.y - sy, pr.pos.z - sz);
        if (!pr.armed) {
          const age = this.time - (pr.bornAt || 0);
          // 0.9m 或 0.35s 任一满足即视为解除保险，避免贴地投掷卡在未引爆状态
          if (age >= 0.07 && (travelled >= 0.9 || age >= 0.35)) pr.armed = true;
        }
        const dx = pr.pos.x - ox, dy = pr.pos.y - oy, dz = pr.pos.z - oz;
        const len = Math.hypot(dx, dy, dz);
        let exploded = false;
        if (pr.armed) {
          if (pyGround(pr.pos)) {
            pr.pos.y = 0.12;
            exploded = true;
          } else if (len > 0.001) {
            const hit = this.physics.raycast(ox, oy, oz, dx / len, dy / len, dz / len, len,
              body => body !== (pr.owner && pr.owner.body) &&
                body.userData && (body.userData.type === 'obstacle' || body.userData.type === 'container' || body.userData.type === 'enemy' || body.userData.type === 'player'));
            // 忽略“出发瞬间就在体内/贴脸”的 0 距离命中
            if (hit && hit.t > 0.12) {
              pr.pos.x = hit.point.x; pr.pos.y = hit.point.y; pr.pos.z = hit.point.z;
              exploded = true;
            }
          }
        }
        if (exploded) {
          this._explodeProjectile(pr);
          this.engine.renderer.scene.remove(pr.mesh);
          if (pr.mesh.geometry) pr.mesh.geometry.dispose();
          if (pr.mesh.material) pr.mesh.material.dispose();
          this.projectiles.splice(i, 1);
          continue;
        }
      } else {
        // ★ 定时引信也要和墙体碰撞：旧版只判断地面，手雷会直接穿过墙/箱子。
        //   用本帧位移做线段检测，薄墙也不会被“穿透”。
        const dx = pr.pos.x - ox, dy = pr.pos.y - oy, dz = pr.pos.z - oz;
        const len = Math.hypot(dx, dy, dz);
        let bounced = false;
        if (len > 0.001) {
          const hit = this.physics.raycast(ox, oy, oz, dx / len, dy / len, dz / len, len,
            body => body.userData && (body.userData.type === 'obstacle' || body.userData.type === 'container'));
          if (hit && hit.t > 0.02) {
            const b = hit.body;
            let nx = 0, ny = 0, nz = 0;
            if (b.shape === 'aabb') {
              const relX = hit.point.x - b.position.x;
              const relZ = hit.point.z - b.position.z;
              const gapX = Math.abs(b.halfW || 1) - Math.abs(relX);
              const gapZ = Math.abs(b.halfD || 1) - Math.abs(relZ);
              const yTop = b.yMax !== null && b.yMax !== undefined ? b.yMax : (b.position.y + (b.height || 0) / 2);
              if (Math.abs(hit.point.y - yTop) < 0.08 && pr.vel.y < 0) { ny = 1; }
              else if (gapX < gapZ) nx = relX >= 0 ? 1 : -1;
              else nz = relZ >= 0 ? 1 : -1;
            } else {
              const hd = Math.hypot(dx, dz) || 1;
              nx = -dx / hd; nz = -dz / hd;
            }
            pr.pos.x = hit.point.x + nx * 0.07;
            pr.pos.z = hit.point.z + nz * 0.07;
            pr.pos.y = Math.max(0.13, hit.point.y + ny * 0.07);
            this._reflectProjectile(pr, nx, ny, nz);
            bounced = true;
          }
        }
        if (!bounced && pyGround(pr.pos)) {
          const impactV = Math.abs(pr.vel.y);
          pr.pos.y = 0.14;
          pr.vel.y = Math.abs(pr.vel.y) * 0.28;
          pr.vel.x *= 0.62;
          pr.vel.z *= 0.62;
          if (impactV > 1.0) bounced = true;
        }
        if (bounced) this._projectileBounceFeedback(pr);
      }

      pr.mesh.position.copy(pr.pos);
      pr.mesh.rotation.x += dt * 8;
      pr.mesh.rotation.y += dt * 6;
      // ★ 手投物飞行拖尾：只在前 1.2 秒、只给玩家投出的弹体加，避免 AI 弹幕刷屏。
      if (pr.owner === this.player && this.time - (pr.bornAt || 0) < 1.2) {
        pr.trailT = (pr.trailT || 0) - dt;
        if (pr.trailT <= 0) {
          pr.trailT = 0.055;
          const k = pr.trigger === 'impact' ? 0x9fd0ff : 0xffb060;
          this._spawnTracer(pr.pos.x, pr.pos.y, pr.pos.z,
            pr.pos.x - pr.vel.x * 0.03, pr.pos.y - pr.vel.y * 0.03 + 0.02, pr.pos.z - pr.vel.z * 0.03, k);
        }
      }
      // ★ 压感引信没有时间引信；旧版仍走 fuse 倒计时，导致出手 0.02s 就自爆
      if (pr.trigger !== 'impact') pr.fuse -= dt;
      if (pr.trigger === 'impact') {
        pr.life = (pr.life || 8) - dt;
        if (pr.life <= 0) pr.fuse = 0;
      }
      if (pr.fuse <= 0) {
        this._explodeProjectile(pr);
        this.engine.renderer.scene.remove(pr.mesh);
        if (pr.mesh.geometry) pr.mesh.geometry.dispose();
        if (pr.mesh.material) pr.mesh.material.dispose();
        this.projectiles.splice(i, 1);
      }
    }
    this._updateNadeWarning();
    function pyGround(pos) { return pos.y < 0.12; }
  }

  // ★ 附近投掷物警告：只给一个图标 + 大概方向，不报距离/引信/类型。
  //   方向按玩家当前视角换算，图标浮在准星周围；贴近时会变红。
  _updateNadeWarning() {
    let el = document.getElementById('nade-warning');
    const p = this.player;
    if (!this.engine.profile.get('hud.warnNade', true) || !p || !p.alive) {
      if (el) el.style.display = 'none';
      return;
    }
    let best = null, bd = Infinity;
    for (const pr of (this.projectiles || [])) {
      if (!pr || !pr.pos || pr.owner === p) continue;
      const d = Math.hypot(pr.pos.x - p.body.position.x, pr.pos.z - p.body.position.z);
      if (d < 18 && d < bd) { bd = d; best = pr; }
    }
    if (!el) {
      el = document.createElement('div');
      el.id = 'nade-warning';
      el.style.cssText = 'position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:65;pointer-events:none;display:none;width:34px;height:34px;border-radius:50%;background:rgba(28,12,8,.55);border:1px solid rgba(255,150,110,.55);align-items:center;justify-content:center;font-size:17px;line-height:1;text-shadow:0 1px 4px #000;filter:drop-shadow(0 0 6px rgba(255,120,60,.35))';
      document.body.appendChild(el);
    }
    if (!best) { el.style.display = 'none'; return; }
    const yaw = (this.engine.cameraCtl && typeof this.engine.cameraCtl.yaw === 'number') ? this.engine.cameraCtl.yaw : (p.angle || 0);
    const dx = best.pos.x - p.body.position.x;
    const dz = best.pos.z - p.body.position.z;
    // 相机前向 = (sin(yaw), -cos(yaw))，右向 = (cos(yaw), sin(yaw))
    const forward = dx * Math.sin(yaw) - dz * Math.cos(yaw);
    const right = dx * Math.cos(yaw) + dz * Math.sin(yaw);
    const ang = Math.atan2(right, forward);
    const R = Math.min(window.innerWidth, window.innerHeight) * 0.19;
    el.style.display = 'flex';
    el.style.left = (window.innerWidth / 2 + Math.sin(ang) * R) + 'px';
    el.style.top = (window.innerHeight / 2 - Math.cos(ang) * R) + 'px';
    el.style.color = bd < 6 ? '#ff6a55' : '#ffd36a';
    el.style.borderColor = bd < 6 ? 'rgba(255,90,70,.9)' : 'rgba(255,190,100,.55)';
    el.textContent = '💣';
  }

  _reflectProjectile(pr, nx, ny, nz){
    // v' = v - 2(v·n)n，再按弹性系数衰减；没有法线时直接反向
    const nlen = Math.hypot(nx, ny, nz);
    if (nlen < 1e-4) { pr.vel.x *= -0.45; pr.vel.z *= -0.45; return; }
    nx /= nlen; ny /= nlen; nz /= nlen;
    const vn = pr.vel.x * nx + pr.vel.y * ny + pr.vel.z * nz;
    const e = 0.45;
    pr.vel.x = (pr.vel.x - 2 * vn * nx) * e;
    pr.vel.y = (pr.vel.y - 2 * vn * ny) * e;
    pr.vel.z = (pr.vel.z - 2 * vn * nz) * e;
    if (pr.vel.y < 0) pr.vel.y = Math.abs(pr.vel.y) * 0.5 + 0.4;
  }

  _projectileBounceFeedback(pr){
    // 弹体碰撞声 + 声纹：AI 应该能听见“脚边落了一颗雷”
    const now = this.time;
    if (pr._lastBounceSfx && now - pr._lastBounceSfx < 0.09) return;
    pr._lastBounceSfx = now;
    const x = pr.pos.x, z = pr.pos.z;
    this._playSFXAt('nade_bounce', x, z, { volume: 0.55, maxDist: 40 });
    this.emitSound('malignant', 0.45, 18, x, z,
      pr.owner === this.player ? 'player' : 'enemy',
      pr.owner && pr.owner.spec ? pr.owner.spec.faction : 'player');
  }

  // ★ 子弹击爆飞行中的投掷物：先从列表移除再引爆，避免同一帧被重复结算。
  _detonateShotProjectile(pr) {
    if (!pr) return false;
    const idx = this.projectiles.indexOf(pr);
    if (idx < 0) return false;
    this.projectiles.splice(idx, 1);
    if (pr.mesh) {
      this.engine.renderer.scene.remove(pr.mesh);
      if (pr.mesh.geometry) pr.mesh.geometry.dispose();
      if (pr.mesh.material) pr.mesh.material.dispose();
    }
    this._explodeProjectile(pr);
    return true;
  }

  _explodeProjectile(pr) {
    // ★ 烟雾弹不是爆炸物：在爆炸特效/伤害之前单独处理，避免“烟雾弹炸出一团火”。
    const _sd = pr.def || this.engine.content.get('nade', 'frag');
    const _se = (pr.def && pr.def.effect) || pr.effect || '';
    if (_se === 'smoke') {
      this._spawnSmokeField(pr.pos.x, pr.pos.z, (_sd && _sd.smokeRadius) || pr.radius || 8.5,
        (_sd && _sd.smokeDuration) || 20, pr.owner);
      this._log('烟雾弹起烟：烟幕持续 ' + Math.round((_sd && _sd.smokeDuration) || 20) + ' 秒', 'y');
      return;
    }
    const x = pr.pos.x, y = Math.max(0.2, pr.pos.y), z = pr.pos.z;
    this._spawnExplosionFX(x, y, z);
    this._playSFXAt('explosion', x, z, { volume: 1.0, maxDist: 220 });
    this.emitSound('malignant', 1.0, 80, x, z, pr.owner === this.player ? 'player' : 'enemy',
      pr.owner && pr.owner.spec ? pr.owner.spec.faction : 'player');

    const def = pr.def || this.engine.content.get('nade', 'frag');
    const effect = (def && def.effect) || pr.effect || 'frag';

    // ===== 闪光弹 =====
    if (effect === 'flash') {
      const dur = (def && def.flashDuration) || 2.6;
      const peak = (def && def.flashPeak) || 1.0;
      // AI 投掷闪光时会背身/闭眼：只豁免投掷者本人，其他 AI 仍会被闪到
      const flashExclude = (pr.owner && pr.owner !== this.player) ? pr.owner : null;
      const res = this._applyFlash(x, z, pr.radius, dur, peak, flashExclude, y + 0.4, pr.owner === this.player);
      this._spawnLightField(x, y + 0.4, z, pr.radius, peak, 0xffffff);
      const p = this.player;
      if (p && p.alive && p.status && (p.status.hasEffect('blind') || p.status.hasEffect('dazzle'))) {
        // 只有 _applyFlash 判定为真实受影响（含墙体遮挡）时才补一层屏幕白光，
        // 否则隔墙爆炸也会闪白屏幕，与“闪光被墙挡住”的逻辑矛盾。
        const d = Math.hypot(p.body.position.x - x, p.body.position.z - z);
        if (d < pr.radius) {
          const f = Math.max(0, 1 - d / pr.radius);
          this._flashScreen(Math.min(0.9, 0.18 + f * f * 0.85));
        }
      }
      this._log('闪光弹引爆：失明 ' + res.blind + ' 人，强光刺眼 ' + res.dazzle + ' 人', 'y');
      return;
    }

    // ===== 震撼弹 =====
    if (effect === 'stun') {
      const dur = (def && def.stunDuration) || 3;
      const stunExclude = (pr.owner && pr.owner !== this.player) ? pr.owner : null;
      this._applyStun(x, y, z, pr.radius, dur, stunExclude, pr.owner === this.player);
      this._spawnLightField(x, y + 0.3, z, pr.radius * 0.8, 0.45, 0xaab0ff);
      const p = this.player;
      if (p && p.alive && !p.godMode) {
        const eyeY = p.body.position.y + (p.body.halfH || 1.2) * 0.85;
        const d = Math.hypot(p.body.position.x - x, eyeY - y, p.body.position.z - z);
        if (d < pr.radius) {
          // 墙体/掩体削弱震撼：先做遮挡判定
          const len = Math.max(0.1, d);
          const blocked = this.physics.raycast(x, y, z,
            (p.body.position.x - x) / len, (eyeY - y) / len, (p.body.position.z - z) / len, len,
            body => body.userData && body.userData.type === 'obstacle');
          const f = Math.max(0, 1 - d / pr.radius) * (blocked ? 0.4 : 1);
          if (f > 0.02) {
            p._stunnedUntil = Math.max(p._stunnedUntil || 0, this.time + dur * f);
            p.status.addEffect('stun', dur * f, Math.max(1, f));
            this._applyTinnitus(Math.max(2.5, dur * f), Math.max(0.4, f));
            this.engine.cameraCtl.shake(0.7, 0.3);
          }
        }
      }
      this._flashScreen(0.3);
      return;
    }

    // ===== EMP：电磁场随距离衰减；加固设备降低损坏概率但仍会掉耐久 =====
    if (effect === 'emp') {
      const res = this._applyEmpField(x, y, z, pr.radius || 14, (def && def.empPeak) || 1.0, pr.owner);
      this._flashScreen(0.18);
      this._log('EMP 爆发：' + res.damaged + ' 件电子物品损坏，' + res.disrupted + ' 个目标被电磁干扰', 'y');
      return;
    }

    // ===== 烟雾弹：定时发烟，形成遮挡 AI 视线的烟幕 =====
    if (effect === 'smoke') {
      this._spawnSmokeField(x, z, (def && def.smokeRadius) || pr.radius || 8.5,
        (def && def.smokeDuration) || 20, pr.owner);
      this._log('烟雾弹起烟：烟幕持续 ' + Math.round((def && def.smokeDuration) || 20) + ' 秒', 'y');
      return;
    }

    // ===== 燃烧瓶：压感式，落地形成火焰区域 =====
    if (effect === 'fire') {
      this._spawnFireField(x, z, pr.radius || 5.2, (def && def.fireDuration) || 11, (def && def.fireDps) || 55, pr.owner);
      this._spawnLightField(x, y + 0.4, z, pr.radius || 5.2, 0.7, 0xff7a2a);
      this._flashScreen(0.22);
      this._log('燃烧瓶破裂：地面形成 ' + ((pr.radius || 5.2).toFixed(1)) + ' 米火焰区域', 'y');
      return;
    }

    // ===== 温压弹：先抛撒云爆剂，再二次点火；伤害由温压场按浓度结算 =====
    if (effect === 'thermo') {
      this._spawnThermoField(x, y, z, def, pr.owner);
      return;
    }

    // ===== 破片手雷：中心冲压 + 四面破片 =====
    const byPlayer = pr.owner === this.player;
    const victims = [];
    if (this.player && this.player.alive) victims.push(this.player);
    for (const e of this.enemies) if (e.alive) victims.push(e);
    const parts = ['head', 'thorax', 'abdomen', 'larm', 'legs'];

    for (const v of victims) {
      if (!v.body) continue;
      // ★ Prazer 的覆耳羽/兽尾也会被破片命中；人类没有这两个部位。
      const vParts = v.status && v.status.parts && v.status.parts.ear
        ? parts.concat(['ear', 'tail']) : parts;
      // ★ 爆炸判定必须是三维距离：旧版只看水平距离，手雷扔到 30m 高空仍能炸到
      //   正下方的人。这里取“爆心到身体胶囊最近点”的距离，贴脚爆炸仍是 0m，
      //   头顶/高空爆炸则按真实高度差迅速衰减。
      const vHalfH = v.body.halfH || 1.2;
      const vFoot = v.body.position.y - vHalfH;
      const vHead = v.body.position.y + vHalfH;
      const nearestY = Math.max(vFoot, Math.min(vHead, y));
      const d = Math.hypot(v.body.position.x - x, nearestY - y, v.body.position.z - z);
      if (d > pr.radius) continue;
      const falloff = Math.max(0, 1 - d / pr.radius);
      const energy = pr.damage * falloff * falloff;
      this._pendingHitSrcX = x;
      this._pendingHitSrcZ = z;
      if (energy >= 40) {
        const part = vParts[Math.floor(Math.random() * vParts.length)];
        if (v === this.player) {
          this._damagePlayer(v, energy, 0, part, x, z, { spec: { name: '破片手雷' } }, 'blast');
        } else {
          this._damageEnemy(v, energy, 0, part, byPlayer, 'blast');
        }
      }
      // ★ 真实手雷有上百枚预制破片；逐枚结算不现实，这里按弹体数据抽样 8~12 枚，
      //   每一枚都是独立伤害、独立失血与独立日志，不再固定“三颗”。
      const fragCount = Math.max(3, Math.min(16, pr.fragments || (pr.def && pr.def.fragmentCount) || 8));
      for (let k = 0; k < fragCount; k++) {
        const fragE = (28 + Math.random() * 70) * (0.55 + 0.45 * falloff);
        const fragPart = parts[Math.floor(Math.random() * parts.length)];
        if (v === this.player) {
          this._damagePlayer(v, fragE, 1, fragPart, x, z, { spec: { name: '破片' } }, 'explosion');
        } else {
          this._damageEnemy(v, fragE, 1, fragPart, byPlayer, 'explosion');
        }
        if (!v.alive) break;
      }
      this._pendingHitSrcX = undefined;
      this._pendingHitSrcZ = undefined;
    }

    // ★ 侦察无人机也吃爆炸：冲击波/破片按三维距离衰减掉耐久。
    //   旧版只遍历 player/enemies，无人机悬停在手雷上方也毫发无伤。
    if (this.drones) {
      for (const d of this.drones) {
        if (!d.alive) continue;
        const ddx = d.mesh.position.x - x;
        const ddy = (d.mesh.position.y - y) * 0.7;
        const ddz = d.mesh.position.z - z;
        const dd = Math.hypot(ddx, ddy, ddz);
        if (dd > pr.radius * 1.1) continue;
        const f = Math.max(0, 1 - dd / (pr.radius * 1.1));
        const loss = (26 + Math.random() * 34) * f * f * (d.empHardened ? 0.85 : 1);
        d.durability = Math.max(0, d.durability - loss);
        this._spawnSpark(d.mesh.position.x, d.mesh.position.y, d.mesh.position.z);
        if (d.owner === this.player) this._droneInterference(0.35 + f * 0.4);
        if (d.durability <= 0) this._destroyDrone(d);
      }
    }

    // 四面八方破片视觉
    for (let i = 0; i < 10; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = pr.radius * (0.4 + Math.random() * 0.6);
      this._spawnTracer(x, y, z, x + Math.cos(a) * r, y + Math.random() * 1.5, z + Math.sin(a) * r, 0xffcc66);
    }
  }

  _spawnExplosionFX(x, y, z, silent) {
    if (!silent && !this._replayFxMuted) this._recordReplayFx('explosion', { x, y, z });
    const geo = new THREE.SphereGeometry(0.5, 12, 8);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffaa44, transparent: true, opacity: 0.8 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    this.engine.renderer.scene.add(mesh);
    const start = performance.now();
    const step = () => {
      const t = (performance.now() - start) / 420;
      if (t >= 1) {
        this.engine.renderer.scene.remove(mesh);
        geo.dispose();
        mat.dispose();
        return;
      }
      mesh.scale.setScalar(1 + t * 8);
      mat.opacity = 0.8 * (1 - t);
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  // 震撼：AI 全体眩晕/抖动；玩家由调用处单独处理
  _applyStun(x, y, z, radius, duration, exclude, byPlayer = false) {
    let affected = 0;
    for (const e of this.enemies) {
      if (!e.alive || e === exclude) continue;
      const ey = e.body.position.y + (e.body.halfH || 1.2) * 0.85;
      const d = Math.hypot(e.body.position.x - x, ey - y, e.body.position.z - z);
      if (d > radius) continue;
      const len = Math.max(0.1, d);
      const blocked = this.physics.raycast(x, y, z,
        (e.body.position.x - x) / len, (ey - y) / len, (e.body.position.z - z) / len, len,
        body => body.userData && body.userData.type === 'obstacle');
      const f = Math.max(0, 1 - d / radius) * (blocked ? 0.4 : 1);
      if (f <= 0.02) continue;
      e.stunnedUntil = Math.max(e.stunnedUntil || 0, this.time + duration * (0.5 + 0.5 * f));
      e.blindedUntil = Math.max(e.blindedUntil || 0, this.time + duration * 0.6 * f);
      if (e.status) e.status.addEffect('stun', duration * (0.5 + 0.5 * f), 1);
      e.awareness = 0;
      if (!e.isAlly) affected++;
    }
    if (byPlayer && affected > 0) this._hitMarker(false, { effect: 'stun' });
  }

  _applyTinnitus(duration, intensity = 1) {
    const p = this.player;
    if (!p || !p.alive || !p.status || p.godMode) return;
    p.status.addEffect('tinnitus', Math.max(1.5, duration || 3), Math.max(1, Math.round(intensity * 2)));
    // 耳鸣声不要每次破片都叠一遍，1.2 秒内只播一次
    if (!this._lastTinnitusAt || this.time - this._lastTinnitusAt > 1.2) {
      this._lastTinnitusAt = this.time;
      this._playSFX('tinnitus', { volume: Math.min(0.6, 0.25 + intensity * 0.35) });
    }
  }

  _ensureBlindOverlay() {
    let el = document.getElementById('blind-overlay');
    if (!el) {
      el = document.createElement('div');
      el.id = 'blind-overlay';
      el.style.cssText = 'position:fixed;inset:0;z-index:410;pointer-events:none;opacity:0;transition:opacity .12s;background:radial-gradient(circle at 50% 50%, rgba(255,255,255,.95) 0%, rgba(255,255,255,.85) 18%, rgba(0,0,0,.98) 55%, #000 100%)';
      document.body.appendChild(el);
    }
    return el;
  }

  _blindOverlay(duration, intensity) {
    const el = this._ensureBlindOverlay();
    // 真实闪光弹不是“闪一下 0.12s 就恢复”：先接近全白，保持一小段，再随失明时间恢复。
    const peak = Math.min(0.985, 0.55 + (intensity || 1) * 0.45);
    el.style.transition = 'opacity .09s';
    el.style.opacity = String(peak);
    clearTimeout(this._blindTimer);
    const holdMs = Math.min(700, Math.max(260, (duration || 2) * 180));
    this._blindTimer = setTimeout(() => {
      el.style.transition = 'opacity ' + Math.max(0.9, (duration || 2) * 0.85) + 's';
      el.style.opacity = '0';
    }, holdMs);
  }

  /* ===================== 随身物品递归收集 ===================== */
  // 胸挂/背包/口袋/安全箱 → 背包 innerGrid → 嵌套背包 innerGrid。
  // 轮盘、快捷投掷、医疗都必须走这里，否则“药放在背包内部网格里”会被判定为没药。
  _collectCarriedItems(filter) {
    const inv = this.engine.app && this.engine.app.inventory;
    if (!inv) return [];
    const out = [];
    const seen = new Set();
    const walk = (grid) => {
      if (!grid || seen.has(grid)) return;
      seen.add(grid);
      for (const uid of grid.items.keys()) {
        const it = inv.items.get(uid);
        if (!it) continue;
        const def = inv.getDef(it);
        if (!def) continue;
        if (!filter || filter(it, def)) out.push({ uid, it, def });
        if (it.innerGrid) walk(it.innerGrid);
      }
    };
    for (const cName of ['chest', 'pocket', 'bag', 'safe']) walk(inv.containers[cName]);
    return out;
  }

  /* ===================== 投掷物选择 / 投掷 ===================== */
  _getThrowableList() {
    const map = new Map();
    for (const { it, def } of this._collectCarriedItems(it => it.table === 'nade')) {
      if (!def || def.launchOnly) continue; // 40mm 高爆/温压弹只能由榴弹炮发射
      const cur = map.get(it.defId) || { defId: it.defId, def, qty: 0 };
      cur.qty += it.qty || 1;
      map.set(it.defId, cur);
    }
    // 靶场无限投掷物：即使背包里没有，也把全部可手投的投掷物列出来供测试
    if (this.training && this.training.infiniteNades) {
      for (const def of this.engine.content.all('nade')) {
        if (def.launchOnly) continue;
        if (!map.has(def.id)) map.set(def.id, { defId: def.id, def, qty: 99 });
      }
    }
    return Array.from(map.values());
  }

  _hasThrowable(defId) {
    return this._getThrowableList().some(t => t.defId === defId);
  }

  _takeThrowableItem(defId) {
    // 靶场无限投掷物：不消耗库存
    if (this.training && this.training.infiniteNades) return true;
    const inv = this.engine.app && this.engine.app.inventory;
    if (!inv) return false;
    for (const { uid, it, def } of this._collectCarriedItems(it => it.table === 'nade' && it.defId === defId)) {
      if (!def || def.launchOnly) return false;
      it.qty -= 1;
      if (it.qty <= 0) inv.destroyItem(uid);
      return true;
    }
    return false;
  }

  /* ===================== AI 投掷物 ===================== */
  // AI 的投掷物库存就是它的 lootInv 实物：扔一枚销毁一枚，剩下的尸体上可搜。
  _aiGrenadeList(enemy) {
    const inv = enemy && enemy.lootInv;
    if (!inv) return [];
    const out = [];
    for (const it of inv.items.values()) {
      if (!it || it.table !== 'nade') continue;
      const def = inv.getDef(it);
      if (!def || def.launchOnly) continue;
      if (!out.includes(it.defId)) out.push(it.defId);
    }
    return out;
  }

  _takeEnemyThrowable(enemy, defId) {
    const inv = enemy && enemy.lootInv;
    if (!inv) return false;
    for (const [uid, it] of inv.items) {
      if (!it || it.table !== 'nade' || it.defId !== defId) continue;
      if ((it.qty || 1) > 1) it.qty -= 1;
      else inv.destroyItem(uid);
      return true;
    }
    return false;
  }

  // AI 专用抛物线投掷：与玩家共用 projectiles 物理/爆炸入口，只是出手点与初速由 AI 计算。
  _aiThrowGrenade(enemy, defId, target) {
    if (!enemy || !enemy.alive || !target || !target.body) return false;
    const def = this.engine.content.get('nade', defId);
    if (!def) return false;
    // 简单弹道预判：出手前再确认一次，避免动画期间目标移动导致手雷砸墙弹回。
    if (!AISystem._grenadePathClear(this, enemy, target, def)) return false;
    if (!this._takeEnemyThrowable(enemy, defId)) return false;

    const eyeY = enemy.body.position.y + (enemy.body.halfH || 1.2) * 0.9;
    const start = new THREE.Vector3(
      enemy.body.position.x + Math.cos(enemy.angle) * 0.45,
      eyeY,
      enemy.body.position.z + Math.sin(enemy.angle) * 0.45
    );
    // 目标点：玩家当前位置 + 少量速度预判 + 落点散布（AI 不是制导武器）
    const lead = def.trigger === 'timed' ? 0.35 : 0.15;
    const tx = target.body.position.x + (target.body.velocity ? target.body.velocity.x * lead : 0)
      + (Math.random() - 0.5) * 2.4;
    const tz = target.body.position.z + (target.body.velocity ? target.body.velocity.z * lead : 0)
      + (Math.random() - 0.5) * 2.4;
    const G = 14.0;
    const d = Math.hypot(tx - start.x, tz - start.z);
    const flight = Math.max(0.55, Math.min(1.7, d / 22));
    const vy = (0.15 - start.y + 0.5 * G * flight * flight) / flight;

    const geo = new THREE.SphereGeometry(0.12, 8, 6);
    const mat = new THREE.MeshStandardMaterial({ color: def.color || 0x3a3a3a, roughness: 0.6, metalness: 0.3 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(start);
    this.engine.renderer.scene.add(mesh);
    this.projectiles.push({
      owner: enemy, mesh,
      pos: start.clone(),
      vel: new THREE.Vector3((tx - start.x) / flight, vy, (tz - start.z) / flight),
      fuse: def.trigger === 'timed' ? (def.fuse || 3) : (def.fuse || 0.02),
      damage: def.damage || 0,
      radius: def.radius || 6,
      def, effect: def.effect || 'frag',
      trigger: def.trigger || 'timed',
      fragments: def.fragmentCount || 6,
      life: 8,
      name: this.engine.i18n.t(def.name),
      prev: start.clone(),
      startPos: start.clone(),
      bornAt: this.time,
      armed: (def.trigger || 'timed') !== 'impact',
    });
    this._playSFXAt('switch', enemy.body.position.x, enemy.body.position.z, { volume: 0.45, maxDist: 30 });
    return true;
  }

  // 队友用枪拦截飞行中的导弹/火箭：打不中也会有真实曳光，打中则提前引爆。
  _allyShootProjectile(ally, pr) {
    if (!ally || !ally.body || !pr || !pr.pos) return false;
    const dist = Math.hypot(pr.pos.x - ally.body.position.x, pr.pos.z - ally.body.position.z);
    if (dist < 6 || dist > 50) return false;
    const eyeY = ally.body.position.y + (ally.body.halfH || 1.2) * 0.85;
    const chance = Math.max(0.04, Math.min(0.4,
      (ally.spec.acc || 0.7) * 0.38 - dist * 0.004 + (ally._catCatch ? 0.06 : 0)));
    this._spawnTracer(ally.body.position.x, eyeY, ally.body.position.z,
      pr.pos.x, pr.pos.y, pr.pos.z, 0xffd080);
    this._playSFXAt('shot_rifle', ally.body.position.x, ally.body.position.z,
      { volume: 0.35, maxDist: 45 });
    ally.fireCd = Math.max(ally.fireCd || 0, 0.28 + Math.random() * 0.2);
    if (ally.weapon.loaded) {
      if (Array.isArray(ally.weapon.loaded.queue) && ally.weapon.loaded.queue.length) ally.weapon.loaded.queue.shift();
      ally.weapon.loaded.qty = Math.max(0, (ally.weapon.loaded.qty || 0) - 1);
    }
    if (Math.random() < chance && this.projectiles.includes(pr)) {
      this._detonateShotProjectile(pr);
      this._log((ally.allyName || '队友') + ' 用枪打爆了来袭导弹', 'p');
      this._squadSay(ally.allyName, '导弹打掉了！');
      return true;
    }
    return false;
  }

  /* ===================== 投掷物轮盘（径向） =====================
     设计目标：
       1. 中心圆 + 上/右/下/左（多物品时自动扩展为 8 向）大扇区，
          不再是一列小按钮，避免“点不到/点空”。
       2. PC 端保持 Pointer Lock，用鼠标位移推动虚拟摇杆，松手/点击确认；
          不再反复 exitPointerLock/requestPointerLock，杜绝闪屏。
       3. 触屏端直接在任意位置按下、拖向扇区、松手确认；中间圆取消。
     ============================================================ */
  _buildNadeWheel() {
    let st = document.getElementById('nade-wheel-css');
    if (!st) {
      st = document.createElement('style');
      st.id = 'nade-wheel-css';
      document.head.appendChild(st);
    }
    // 每次都覆盖旧样式，避免历史版本缓存导致新轮盘仍走旧布局
    st.textContent = `
      #nade-wheel{position:fixed;inset:0;z-index:9999;display:none;overflow:hidden;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;background:radial-gradient(circle at 50% 50%,rgba(4,8,14,.24) 0%,rgba(4,8,14,.68) 72%)}
      #nade-wheel.on{display:block}
      #nade-wheel .nw-hint{position:absolute;left:50%;top:calc(50% - 214px);transform:translateX(-50%);color:#ffd98a;font-size:11px;letter-spacing:2px;font-weight:700;white-space:nowrap;text-shadow:0 1px 4px #000;pointer-events:none;opacity:.9}
      #nade-wheel .nw-center{position:absolute;left:50%;top:50%;width:108px;height:108px;transform:translate(-50%,-50%);border-radius:50%;background:rgba(10,18,30,.97);border:2px solid rgba(255,200,90,.55);box-shadow:0 0 0 6px rgba(255,200,90,.06),0 10px 34px rgba(0,0,0,.7);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;pointer-events:none;z-index:3}
      #nade-wheel .nw-center-title{color:#ffe8b0;font-size:12px;font-weight:800;letter-spacing:1px;max-width:92px;text-align:center;line-height:1.25;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      #nade-wheel .nw-center-sub{color:#8fa6bd;font-size:9px;letter-spacing:1px;max-width:92px;text-align:center;line-height:1.2}
      #nade-wheel .nw-slots{position:absolute;inset:0;pointer-events:none;z-index:2}
      #nade-wheel .nw-slot{position:absolute;left:50%;top:50%;width:clamp(96px,19vw,132px);min-height:64px;transform:translate(-50%,-50%) translate(var(--x),var(--y));display:flex;align-items:center;gap:8px;padding:8px 10px;border-radius:12px;background:rgba(14,24,38,.96);border:1px solid rgba(255,200,90,.4);color:#ffe8b0;box-shadow:0 6px 20px rgba(0,0,0,.55);transition:transform .12s,background .12s,border-color .12s,box-shadow .12s;pointer-events:auto;cursor:pointer}
      #nade-wheel .nw-slot.active{background:rgba(86,63,18,.98);border-color:rgba(255,226,120,1);box-shadow:0 0 0 2px rgba(255,210,90,.4),0 0 26px rgba(255,180,60,.5);transform:translate(-50%,-50%) translate(var(--x),var(--y)) scale(1.08)}
      #nade-wheel .nw-icon{font-size:22px;line-height:1;flex:0 0 auto}
      #nade-wheel .nw-text{display:flex;flex-direction:column;min-width:0;text-align:left}
      #nade-wheel .nw-name{font-size:12px;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:88px}
      #nade-wheel .nw-qty{font-size:10px;color:#c8a860;line-height:1.4}
      #nade-wheel .nw-aim{position:absolute;left:50%;top:50%;height:2px;width:0;transform:translateY(-50%) rotate(0rad);transform-origin:0 50%;background:linear-gradient(90deg,rgba(255,220,120,.08),rgba(255,220,120,.85));border-radius:2px;opacity:.22;pointer-events:none;z-index:1}
    `;

    let el = document.getElementById('nade-wheel');
    if (!el) {
      el = document.createElement('div');
      el.id = 'nade-wheel';
      document.body.appendChild(el);
    }
    // 兼容旧版本残留的 list 轮盘 DOM
    if (!el.querySelector('.nw-slots')) {
      el.innerHTML =
        '<div class="nw-hint">移动鼠标 / 手指选择 · 松开或点击确认</div>' +
        '<div class="nw-aim"></div>' +
        '<div class="nw-slots"></div>' +
        '<div class="nw-center"><div class="nw-center-title">投掷物</div><div class="nw-center-sub">取消</div></div>';
    }

    if (!this._wheelBound) {
      this._wheelBound = true;
      const canvas = () => this.engine.renderer.canvas;
      this._onWheelPointerMove = (ev) => {
        if (!this._nadeWheelOpen) return;
        if (document.pointerLockElement === canvas()) {
          this._updateWheelAim(ev.movementX || 0, ev.movementY || 0, false);
        } else {
          this._updateWheelAim(ev.clientX, ev.clientY, true);
        }
      };
      this._onWheelPointerDown = (ev) => {
        if (!this._nadeWheelOpen) return;
        ev.preventDefault();
        ev.stopPropagation();
        this._wheelPressing = true;
        // 直接点卡片也能选中：很多玩家不会拖拽，旧版“点上去没反应”
        const slot = ev.target && ev.target.closest ? ev.target.closest('.nw-slot') : null;
        if (slot && slot.dataset && slot.dataset.index !== undefined) {
          const idx = parseInt(slot.dataset.index, 10);
          this._wheelActive = idx;
          this._wheelSlotPressed = idx;
        } else {
          this._wheelSlotPressed = -1;
          if (document.pointerLockElement !== canvas()) {
            this._updateWheelAim(ev.clientX, ev.clientY, true);
          }
        }
      };
      this._onWheelPointerUp = (ev) => {
        if (!this._nadeWheelOpen) return;
        ev.preventDefault();
        ev.stopPropagation();
        const slot = ev.target && ev.target.closest ? ev.target.closest('.nw-slot') : null;
        if (slot && slot.dataset && slot.dataset.index !== undefined) {
          this._wheelActive = parseInt(slot.dataset.index, 10);
        } else if (this._wheelSlotPressed !== undefined && this._wheelSlotPressed >= 0) {
          // pointerdown 在卡片上、pointerup 时手指滑出卡片：仍然按按下的那张卡片结算
          this._wheelActive = this._wheelSlotPressed;
        } else if (document.pointerLockElement !== canvas()) {
          this._updateWheelAim(ev.clientX, ev.clientY, true);
        }
        this._wheelSlotPressed = -1;
        this._wheelPressing = false;
        this._wheelPick();
      };
      this._onWheelKey = (ev) => {
        if (!this._nadeWheelOpen) return;
        const k = ev.key;
        if (k === 'Escape' || k.toLowerCase() === 't' || k.toLowerCase() === 'n') {
          ev.preventDefault();
          ev.stopPropagation();
          this._closeNadeWheel();
          return;
        }
        const dirs = { ArrowUp: -Math.PI / 2, ArrowRight: 0, ArrowDown: Math.PI / 2, ArrowLeft: Math.PI };
        if (dirs[k] !== undefined) {
          ev.preventDefault();
          ev.stopPropagation();
          if (this._wheelItems && this._wheelItems.length) {
            const r = this._wheelRadius || 140;
            this._wheelAim = { x: Math.cos(dirs[k]) * r * 0.9, y: Math.sin(dirs[k]) * r * 0.9 };
            this._updateWheelAim(0, 0, false);
          }
          return;
        }
        if (k === 'Enter' || k === ' ') {
          ev.preventDefault();
          ev.stopPropagation();
          this._wheelPick();
          return;
        }
        if (/^[1-9]$/.test(k)) {
          const idx = parseInt(k, 10) - 1;
          if (this._wheelItems && this._wheelItems[idx]) {
            ev.preventDefault();
            ev.stopPropagation();
            // 数字键在医疗轮盘里必须使用医疗物品，不能误走到投掷物选择
            this._wheelActive = idx;
            this._wheelPick();
          }
        }
      };
      this._onWheelPointerCancel = () => {
        if (this._nadeWheelOpen) this._closeNadeWheel();
      };
      // Pointer Lock 下个别浏览器只派发 mouse 事件，补一层 mouse 兜底；
      // 重复触发时第二次会因为 _nadeWheelOpen 已 false 而直接返回。
      this._onWheelMouseDown = (ev) => {
        if (!this._nadeWheelOpen) return;
        this._wheelPressing = true;
        const slot = ev.target && ev.target.closest ? ev.target.closest('.nw-slot') : null;
        if (slot && slot.dataset && slot.dataset.index !== undefined) {
          this._wheelActive = parseInt(slot.dataset.index, 10);
          this._wheelSlotPressed = this._wheelActive;
        } else if (document.pointerLockElement !== canvas()) {
          this._updateWheelAim(ev.clientX, ev.clientY, true);
        }
      };
      this._onWheelMouseUp = (ev) => {
        if (!this._nadeWheelOpen) return;
        const slot = ev.target && ev.target.closest ? ev.target.closest('.nw-slot') : null;
        if (slot && slot.dataset && slot.dataset.index !== undefined) {
          this._wheelActive = parseInt(slot.dataset.index, 10);
        } else if (this._wheelSlotPressed !== undefined && this._wheelSlotPressed >= 0) {
          this._wheelActive = this._wheelSlotPressed;
        } else if (document.pointerLockElement !== canvas()) {
          this._updateWheelAim(ev.clientX, ev.clientY, true);
        }
        this._wheelSlotPressed = -1;
        this._wheelPressing = false;
        this._wheelPick();
      };
      document.addEventListener('pointermove', this._onWheelPointerMove, true);
      document.addEventListener('pointerdown', this._onWheelPointerDown, true);
      document.addEventListener('pointerup', this._onWheelPointerUp, true);
      document.addEventListener('pointercancel', this._onWheelPointerCancel, true);
      document.addEventListener('mousedown', this._onWheelMouseDown, true);
      document.addEventListener('mouseup', this._onWheelMouseUp, true);
      window.addEventListener('keydown', this._onWheelKey, true);
    }
  }

  _toggleNadeWheel() {
    if (this.replayMode) return;
    const p = this.player;
    if (!p || !p.alive) return;
    this._buildNadeWheel();
    // 已经开着医疗轮盘时，按投掷键应切换到投掷轮盘，而不是只关掉
    if (this._nadeWheelOpen) {
      if (this._wheelMode === 'nade') { this._closeNadeWheel(); return; }
      this._wheelMode = 'nade';
      this._renderNadeWheel();
      this._updateWheelAim(0, 0, false);
      return;
    }
    this._wheelMode = 'nade';
    this._openNadeWheel();
  }

  // 医疗便携轮盘：和投掷轮盘共用同一套径向 UI，只是数据源与确认动作不同
  _toggleMedWheel() {
    if (this.replayMode) return;
    const p = this.player;
    if (!p || !p.alive) return;
    this._buildNadeWheel();
    if (this._nadeWheelOpen) {
      if (this._wheelMode === 'med') { this._closeNadeWheel(); return; }
      this._wheelMode = 'med';
      this._renderNadeWheel();
      this._updateWheelAim(0, 0, false);
      return;
    }
    this._wheelMode = 'med';
    this._openNadeWheel();
  }

  _getMedicalWheelList() {
    const out = [];
    for (const { uid, it, def } of this._collectCarriedItems(it => it.table === 'medical')) {
      if (!def || !def.use) continue;
      out.push({ uid, def, qty: it.qty || 1 });
    }
    return out;
  }

  _openNadeWheel() {
    const el = document.getElementById('nade-wheel');
    if (!el) return;
    this._nadeWheelOpen = true;
    this._wheelPressing = false;
    this._wheelActive = -1;
    this._wheelSlotPressed = -1;
    this._wheelAim = { x: 0, y: 0 };
    // 打开轮盘时取消正在按住的投掷瞄准，避免关闭后立刻把手雷扔出去
    if (this.player) this.player._throwAiming = false;
    this._clearThrowPreview();
    this._wheelHadLock = document.pointerLockElement === this.engine.renderer.canvas;
    // ★ 医疗轮盘与投掷轮盘完全同构：保持 Pointer Lock，用鼠标位移/拖拽选择，
    //   松手或点击确认。旧版医疗轮盘会退出鼠标锁定，导致“按了 N 鼠标飞出/点不到”。
    this._renderNadeWheel();
    el.classList.add('on');
    this._updateWheelAim(0, 0, false);
  }

  _renderNadeWheel() {
    const el = document.getElementById('nade-wheel');
    if (!el) return;
    const wrap = el.querySelector('.nw-slots');
    if (wrap) wrap.innerHTML = '';
    const isMed = this._wheelMode === 'med';
    const list = isMed ? this._getMedicalWheelList() : this._getThrowableList();
    this._wheelItems = list;
    this._wheelCenterX = window.innerWidth / 2;
    this._wheelCenterY = window.innerHeight / 2;
    this._wheelRadius = Math.max(122, Math.min(178, Math.min(window.innerWidth, window.innerHeight) * 0.27));
    const n = list.length;
    // 上/右/下/左为默认四向；3 个时自动均分，5~8 个时扩展为环形
    this._wheelAngles = n > 0
      ? Array.from({ length: n }, (_, i) => -Math.PI / 2 + i * (Math.PI * 2 / n))
      : [];
    const centerTitle = el.querySelector('.nw-center-title');
    const centerSub = el.querySelector('.nw-center-sub');
    if (n === 0) {
      if (centerTitle) centerTitle.textContent = isMed ? '没有医疗用品' : '没有投掷物';
      if (centerSub) centerSub.textContent = '点击任意处关闭';
      this._wheelActive = -1;
      return;
    }
    if (centerTitle) centerTitle.textContent = isMed ? '医疗用品' : '投掷物';
    if (centerSub) centerSub.textContent = '中间取消';
    for (let i = 0; i < n; i++) {
      const it = list[i];
      const ang = this._wheelAngles[i];
      const x = Math.cos(ang) * this._wheelRadius;
      const y = Math.sin(ang) * this._wheelRadius;
      const icon = isMed
        ? (it.def.icon || (it.def.use && it.def.use.kind === 'blood' ? '🩸' : '🩹'))
        : (it.def.effect === 'flash' ? '⚡'
        : (it.def.effect === 'stun' ? '💫'
        : (it.def.effect === 'emp' ? '📡'
        : (it.def.effect === 'fire' ? '🔥' : (it.def.effect === 'smoke' ? '🌫' : '💣')))));
      const slot = document.createElement('div');
      slot.className = 'nw-slot';
      slot.dataset.index = String(i);
      slot.style.setProperty('--x', x.toFixed(1) + 'px');
      slot.style.setProperty('--y', y.toFixed(1) + 'px');
      slot.innerHTML =
        '<div class="nw-icon">' + icon + '</div>' +
        '<div class="nw-text"><div class="nw-name">' + this._esc(String(this.engine.i18n.t(it.def.name))) + '</div>' +
        '<div class="nw-qty">×' + (it.qty || 1) + (isMed ? ' · 点击使用' : '') + '</div></div>';
      // ★ 卡片自己的兜底：document 捕获层没接住指针事件时，click 仍能选中
      slot.addEventListener('pointerdown', (ev) => {
        ev.stopPropagation();
        this._wheelActive = i;
        this._wheelSlotPressed = i;
      });
      slot.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        if (!this._nadeWheelOpen) return;
        this._wheelActive = i;
        this._wheelPick();
      });
      if (wrap) wrap.appendChild(slot);
    }
  }

  _updateWheelAim(dx, dy, absolute) {
    if (!this._nadeWheelOpen) return;
    const el = document.getElementById('nade-wheel');
    if (!el) return;
    const centerX = this._wheelCenterX || window.innerWidth / 2;
    const centerY = this._wheelCenterY || window.innerHeight / 2;
    if (absolute) {
      this._wheelAim = { x: dx - centerX, y: dy - centerY };
    } else {
      // 轮盘灵敏度：默认 2.4 倍，解决“鼠标拖满也转不动”的问题
      const sens = Math.max(0.5, Number(this.engine.profile.get('input.wheelSensitivity', 2.4)) || 2.4);
      this._wheelAim.x += dx * sens;
      this._wheelAim.y += dy * sens;
    }
    const maxR = Math.max(50, (this._wheelRadius || 140) * 1.05);
    let ax = this._wheelAim.x;
    let ay = this._wheelAim.y;
    const rawLen = Math.hypot(ax, ay);
    if (rawLen > maxR) {
      ax = ax / rawLen * maxR;
      ay = ay / rawLen * maxR;
    }
    this._wheelAim = { x: ax, y: ay };
    const dist = Math.hypot(ax, ay);
    let active = -1;
    if (dist > 34 && this._wheelItems && this._wheelItems.length) {
      const ang = Math.atan2(ay, ax);
      let best = Infinity;
      for (let i = 0; i < this._wheelAngles.length; i++) {
        let d = Math.abs(ang - this._wheelAngles[i]);
        while (d > Math.PI) d = Math.abs(d - Math.PI * 2);
        if (d < best) { best = d; active = i; }
      }
    }
    this._wheelActive = active;
    const slots = el.querySelectorAll('.nw-slot');
    for (let i = 0; i < slots.length; i++) slots[i].classList.toggle('active', i === active);
    const aim = el.querySelector('.nw-aim');
    if (aim) {
      aim.style.width = dist.toFixed(1) + 'px';
      aim.style.transform = 'translateY(-50%) rotate(' + Math.atan2(ay, ax).toFixed(3) + 'rad)';
      aim.style.opacity = active >= 0 ? '1' : '0.22';
    }
    const centerTitle = el.querySelector('.nw-center-title');
    const centerSub = el.querySelector('.nw-center-sub');
    if (active >= 0 && this._wheelItems && this._wheelItems[active]) {
      if (centerTitle) centerTitle.textContent = this.engine.i18n.t(this._wheelItems[active].def.name);
      if (centerSub) centerSub.textContent = this._wheelMode === 'med' ? '松开 / 点击使用' : '松开 / 点击确认';
    } else {
      const isMed = this._wheelMode === 'med';
      if (centerTitle) centerTitle.textContent = (this._wheelItems && this._wheelItems.length) ? (isMed ? '医疗用品' : '投掷物') : (isMed ? '没有医疗用品' : '没有投掷物');
      if (centerSub) centerSub.textContent = (this._wheelItems && this._wheelItems.length) ? '移到扇区选择' : '点击任意处关闭';
    }
  }

  _wheelPick() {
    if (!this._nadeWheelOpen) return;
    if (this._wheelActive >= 0 && this._wheelItems && this._wheelItems[this._wheelActive]) {
      const picked = this._wheelItems[this._wheelActive];
      if (this._wheelMode === 'med') {
        this._closeNadeWheel();
        this._useMedical(picked.uid);
        return;
      }
      this._selectThrowable(picked.defId);
    } else {
      this._closeNadeWheel();
    }
  }

  _closeNadeWheel(restoreLock = true) {
    const wasOpen = this._nadeWheelOpen;
    this._nadeWheelOpen = false;
    this._wheelPressing = false;
    this._wheelActive = -1;
    this._wheelSlotPressed = -1;
    this._wheelItems = [];
    const el = document.getElementById('nade-wheel');
    if (el) el.classList.remove('on');
    if (wasOpen && restoreLock && this._wheelHadLock) {
      const canvas = this.engine.renderer.canvas;
      if (canvas && !document.pointerLockElement && typeof canvas.requestPointerLock === 'function') {
        try {
          const p = canvas.requestPointerLock();
          if (p && typeof p.catch === 'function') p.catch(() => {});
        } catch (_) {}
      }
    }
    this._wheelHadLock = false;
  }

  _selectThrowable(defId) {
    const p = this.player;
    const def = this.engine.content.get('nade', defId);
    if (!p || !def) { this._closeNadeWheel(); return; }
    // ★ 40mm 高爆/温压弹是榴弹炮炮弹，不能因为轮盘/旧快捷键传进来就当手雷扔。
    if (def.launchOnly) {
      this._hint('40mm 弹药只能由榴弹炮发射', 'y');
      this._closeNadeWheel();
      return;
    }
    p.activeThrowable = defId;
    p._throwAiming = false;
    p._throwPinPulled = false;
    p._throwFuse = def.fuse || 3;
    p._throwCharge = 0.45;
    this._closeNadeWheel();
    const kind = def.trigger === 'impact' ? '压感式·撞击即爆' : '保险式·拔销后倒计时';
    this._log('已选择：' + this.engine.i18n.t(def.name) + '（' + kind + '；长按攻击键蓄力，松手投出）', 'p');
  }

  _pullThrowablePin(p) {
    if (!p || !p.activeThrowable || p._throwPinPulled) return;
    const def = this.engine.content.get('nade', p.activeThrowable);
    if (!def || def.trigger !== 'timed') return;
    p._throwPinPulled = true;
    p._throwFuse = def.fuse || 3;
    this._playSFX('pin_pull', { volume: 0.55 });
    this._log('保险已解除：' + (def.fuse || 3).toFixed(1) + ' 秒引信开始倒计时', 'r');
  }

  // 独立“解除保险”按钮/按键：玩家可以先瞄准调整角度，再主动开始引信
  _armThrowable(p) {
    if (!p || !p.alive || !p.activeThrowable) return;
    if (p.status && p.status.isDowned()) return;
    this._pullThrowablePin(p);
  }

  _throwSpeed(p) {
    const charge = Math.max(0, Math.min(1, p && p._throwCharge !== undefined ? p._throwCharge : 0.5));
    const power = Number(this.engine.profile.get('input.throwPower', 1.0)) || 1.0;
    return { speed: (24 + charge * 14) * power, lift: 3.0 + charge * 1.8 };
  }

  _detonateHeldThrowable(p) {
    if (!p || !p.activeThrowable) return;
    const defId = p.activeThrowable;
    const def = this.engine.content.get('nade', defId);
    const cam = this.engine.renderer.camera;
    const dir = new THREE.Vector3();
    cam.getWorldDirection(dir);
    const origin = new THREE.Vector3(p.body.position.x, p.body.position.y + 1.0, p.body.position.z)
      .add(dir.clone().multiplyScalar(0.35));
    this._takeThrowableItem(defId);
    const geo = new THREE.SphereGeometry(0.12, 8, 6);
    const mat = new THREE.MeshStandardMaterial({ color: def ? (def.color || 0x3a3a3a) : 0x3a3a3a });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(origin);
    this.engine.renderer.scene.add(mesh);
    const pr = {
      owner: p, mesh, pos: origin.clone(), vel: new THREE.Vector3(0, 0, 0),
      fuse: 0.01, damage: def ? (def.damage || 0) : 0, radius: def ? (def.radius || 1.2) : 1.2,
      def, effect: def ? def.effect : 'frag',
      name: def ? this.engine.i18n.t(def.name) : '投掷物', trigger: 'timed',
      fragments: def ? (def.fragmentCount || 6) : 6,
    };
    this._explodeProjectile(pr);
    this.engine.renderer.scene.remove(mesh);
    if (mesh.geometry) mesh.geometry.dispose();
    if (mesh.material) mesh.material.dispose();
    p.activeThrowable = null;
    p._throwAiming = false;
    p._throwPinPulled = false;
    p._throwFuse = 0;
    p._throwCharge = 0;
    this._clearThrowPreview();
    this._removeHeldThrowable();
    this._log('引信在手中耗尽！', 'r');
    this._playSFX('explosion', { volume: 0.9 });
  }

  _quickThrow(p) {
    if (!p) return;
    if (!p.activeThrowable) {
      const list = this._getThrowableList();
      if (list.length === 0) { this._log('没有可投掷物', 'y'); return; }
      this._selectThrowable(list[0].defId);
    }
    const def = this.engine.content.get('nade', p.activeThrowable);
    // ★ 快速投掷（G）不再要求先按 J 拔销：直接拔销并出手，否则“投掷键不能用”的手感很差。
    //   需要精确抛投时仍可长按瞄准，保险会保持拔出状态。
    if (def && def.trigger === 'timed' && !p._throwPinPulled) this._pullThrowablePin(p);
    p._throwCharge = Math.max(0.62, p._throwCharge || 0.62);
    this._doThrowNow(p);
  }

  // 长按瞄准后松手 / 快捷投掷：消耗并立即出手
  _doThrowNow(p) {
    if (!p || !p.activeThrowable) return;
    const defId = p.activeThrowable;
    const def = this.engine.content.get('nade', defId);
    if (def && def.trigger === 'timed' && !p._throwPinPulled) {
      this._log('保险尚未解除：先点「解除保险」按钮或按 J', 'y');
      return;
    }
    if (p._throwPinPulled && p._throwFuse <= 0) {
      this._detonateHeldThrowable(p);
      return;
    }
    if (!this._takeThrowableItem(defId)) {
      this._log('投掷物已用尽', 'y');
      p.activeThrowable = null;
      p._throwAiming = false;
      p._throwPinPulled = false;
      p._throwFuse = 0;
      p._throwCharge = 0;
      this._clearThrowPreview();
      this._removeHeldThrowable();
      return;
    }
    this._spawnThrowable(p, defId);
    p._throwAiming = false;
    p._throwPinPulled = false;
    p._throwFuse = 0;
    p._throwCharge = 0;
    this._clearThrowPreview();
    if (!this._hasThrowable(defId)) {
      p.activeThrowable = null;
      this._removeHeldThrowable();
    }
  }

  _startThrow(p) { this._doThrowNow(p); }

  // 手持投掷物（隐藏枪模，右手显示投掷物）
  _updateHeldThrowable(p) {
    const def = p.activeThrowable ? this.engine.content.get('nade', p.activeThrowable) : null;
    if (!def) { this._removeHeldThrowable(); return; }
    if (!this._heldThrowable || this._heldThrowable.userData.defId !== p.activeThrowable) {
      this._removeHeldThrowable();
      const geo = new THREE.IcosahedronGeometry(0.13, 0);
      const mat = new THREE.MeshStandardMaterial({ color: def.color || 0x3a3a3a, metalness: 0.4, roughness: 0.6 });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(0.32, -0.26, -0.72);
      mesh.userData.defId = p.activeThrowable;
      // 引信/拉环的一点高光，方便确认手里拿的是哪种投掷物
      const cap = new THREE.Mesh(
        new THREE.CylinderGeometry(0.03, 0.03, 0.08, 6),
        new THREE.MeshBasicMaterial({ color: def.effect === 'flash' ? 0xffffff : (def.effect === 'stun' ? 0x9fa8ff : 0xff9a3c) })
      );
      cap.position.y = 0.15;
      mesh.add(cap);
      this.engine.renderer.camera.add(mesh);
      this._heldThrowable = mesh;
    }
    this._heldThrowable.visible = true;
    // 长按瞄准：把投掷物收回到肩侧并抬高，表示“蓄力/准备掷出”；松手后快速甩出。
    const aim = !!p._throwAiming;
    const tx = aim ? 0.42 : 0.32;
    const ty = aim ? -0.12 : -0.26;
    const tz = aim ? -0.58 : -0.72;
    this._heldThrowable.position.x += (tx - this._heldThrowable.position.x) * 0.22;
    this._heldThrowable.position.y += (ty - this._heldThrowable.position.y) * 0.22;
    this._heldThrowable.position.z += (tz - this._heldThrowable.position.z) * 0.22;
    this._heldThrowable.rotation.z = aim ? -0.35 : 0;
    if (p.weaponGroup) p.weaponGroup.visible = false;
    this._updateThrowChargeUI();
  }

  // ★ 蓄力/引信提示：只在手持投掷物蓄力时出现，让玩家确认力度和剩余引信。
  _updateThrowChargeUI() {
    const p = this.player;
    let el = document.getElementById('throw-charge');
    if (!p || !p.activeThrowable || !p._throwAiming) {
      if (el) el.style.display = 'none';
      return;
    }
    if (!el) {
      el = document.createElement('div');
      el.id = 'throw-charge';
      el.style.cssText = 'position:fixed;left:50%;bottom:238px;transform:translateX(-50%);width:132px;z-index:64;pointer-events:none;text-align:center;font-size:10px;color:#ffe8b0;text-shadow:0 1px 3px #000';
      el.innerHTML = '<div style="height:4px;border:1px solid rgba(255,210,110,.65);border-radius:2px;overflow:hidden;background:rgba(20,14,6,.45)">'
        + '<div id="throw-charge-fill" style="height:100%;width:0%;background:linear-gradient(90deg,#ffb040,#ffe880);box-shadow:0 0 6px rgba(255,210,90,.8)"></div></div>'
        + '<div id="throw-charge-label" style="margin-top:2px;letter-spacing:1px"></div>';
      document.body.appendChild(el);
    }
    el.style.display = 'block';
    const pct = Math.round((p._throwCharge || 0) * 100);
    const fill = document.getElementById('throw-charge-fill');
    if (fill) fill.style.width = pct + '%';
    const label = document.getElementById('throw-charge-label');
    if (label) {
      const fuse = p._throwPinPulled ? ' · 引信 ' + (p._throwFuse || 0).toFixed(1) + 's' : ' · 未拔销（J）';
      label.textContent = '投掷蓄力 ' + pct + '%' + fuse;
    }
  }

  _removeHeldThrowable() {
    if (this._heldThrowable) {
      this.engine.renderer.camera.remove(this._heldThrowable);
      if (this._heldThrowable.geometry) this._heldThrowable.geometry.dispose();
      if (this._heldThrowable.material) this._heldThrowable.material.dispose();
      this._heldThrowable = null;
    }
    if (this.player && this.player.weaponGroup) this.player.weaponGroup.visible = true;
  }

  _spawnThrowable(p, defId) {
    const def = this.engine.content.get('nade', defId);
    // 再兜一层：任何入口都不允许手投炮弹。
    if (!def || def.launchOnly) return;
    const cam = this.engine.renderer.camera;
    const origin = new THREE.Vector3();
    cam.getWorldPosition(origin);
    const dir = new THREE.Vector3();
    cam.getWorldDirection(dir);
    // 贴墙投掷时不要把弹体生成在墙体内部：从眼睛向前探 0.5m，被挡住就缩短出手点。
    const blockHit = this.physics.raycast(origin.x, origin.y, origin.z, dir.x, dir.y, dir.z, 0.55,
      body => body.userData && body.userData.type === 'obstacle');
    const spawnDist = blockHit ? Math.max(0.06, blockHit.t - 0.08) : 0.5;
    const start = origin.clone().add(dir.clone().multiplyScalar(spawnDist));

    const geo = new THREE.SphereGeometry(0.12, 8, 6);
    const mat = new THREE.MeshStandardMaterial({ color: def.color || 0x3a3a3a, roughness: 0.6, metalness: 0.3 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(start);
    this.engine.renderer.scene.add(mesh);

    const { speed, lift } = this._throwSpeed(p);
    this.projectiles.push({
      owner: p, mesh,
      pos: start.clone(),
      vel: new THREE.Vector3(dir.x * speed, dir.y * speed + lift, dir.z * speed),
      fuse: (def.trigger === 'timed' && p._throwFuse > 0) ? p._throwFuse : (def.fuse || 3),
      damage: def.damage || 0,
      radius: def.radius || 6,
      def, effect: def.effect || 'frag',
      trigger: def.trigger || 'timed',
      fragments: def.fragmentCount || 6,
      life: 8,
      name: this.engine.i18n.t(def.name),
      prev: start.clone(),
      // 压感引信的最小解除保险距离/时间（防止刚脱手就炸）
      startPos: start.clone(),
      bornAt: this.time,
      armed: (def.trigger || 'timed') !== 'impact',
    });

    this.combatLog.push({ type: 'nade_throw', t: this.time, name: this.engine.i18n.t(def.name), distance: 0 });
    // ★ 投掷手感：镜头短促上扬 + 甩臂声 + 轻微 FOV 冲击，让“出手”有明确重量。
    //   仍保持物理：这些只作用于镜头/音效，不改变弹道。
    if (this.engine.cameraCtl) {
      this.engine.cameraCtl.shake(0.22, 0.09);
      this.engine.cameraCtl.pitch = Math.max(-1.47, Math.min(1.47, this.engine.cameraCtl.pitch + 0.018));
      p._recoilRecoverPitch = (p._recoilRecoverPitch || 0) + 0.018;
    }
    this._playSFX('throw_whoosh', { volume: 0.65 });
    p.fireCd = Math.max(p.fireCd || 0, 0.5);
  }

  _updateThrowPreview() {
    const p = this.player;
    if (!p || !p.activeThrowable || !p._throwAiming) {
      this._clearThrowPreview();
      return;
    }
    const cam = this.engine.renderer.camera;
    const origin = new THREE.Vector3();
    cam.getWorldPosition(origin);
    const dir = new THREE.Vector3();
    cam.getWorldDirection(dir);
    const start = origin.clone().add(dir.clone().multiplyScalar(0.5));
    const { speed, lift } = this._throwSpeed(p);
    let px = start.x, py = start.y, pz = start.z;
    let vx = dir.x * speed, vy = dir.y * speed + lift, vz = dir.z * speed;
    const stepT = 0.04;
    const pts = [];
    const g = 14.0;
    let land = null;
    for (let i = 0; i < 90; i++) {
      vy -= g * stepT;
      px += vx * stepT; py += vy * stepT; pz += vz * stepT;
      if (py < 0.12) {
        py = 0.12;
        pts.push(new THREE.Vector3(px, py, pz));
        land = { x: px, z: pz };
        break;
      }
      pts.push(new THREE.Vector3(px, py, pz));
    }
    if (pts.length < 2) { this._clearThrowPreview(); return; }

    // 1. 点状弹道：比 1px 线更容易看清落点和弧度
    let group = this._nadePreview;
    if (!group) {
      group = new THREE.Group();
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      const mat = new THREE.PointsMaterial({ color: 0xffcc66, size: 0.14, sizeAttenuation: true, transparent: true, opacity: 0.95, depthWrite: false });
      const dots = new THREE.Points(geo, mat);
      group.add(dots);
      const landMat = new THREE.MeshBasicMaterial({ color: 0xffcc66, transparent: true, opacity: 0.75, side: THREE.DoubleSide });
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.85, 28), landMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.04;
      ring.visible = false;
      group.add(ring);
      group.userData = { dots, ring };
      this._nadePreview = group;
      this.engine.renderer.scene.add(group);
    }
    const dots = group.userData.dots;
    const ring = group.userData.ring;
    dots.geometry.dispose();
    dots.geometry = new THREE.BufferGeometry().setFromPoints(pts);
    if (land) {
      ring.visible = true;
      ring.position.x = land.x;
      ring.position.z = land.z;
      const s = 1 + 0.12 * Math.sin(performance.now() / 120);
      ring.scale.setScalar(s);
    } else {
      ring.visible = false;
    }
  }

  _clearThrowPreview() {
    if (!this._nadePreview) return;
    this.engine.renderer.scene.remove(this._nadePreview);
    this._nadePreview.traverse(obj => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) obj.material.dispose();
    });
    this._nadePreview = null;
  }


  // ★ Boss 召唤增援：名单与阶段来自 content.bossProfiles[].summon。
  //   新单位继承 Boss 的难度倍率，进入战斗并锁定玩家，避免“召出来看戏”。
  _bossSummon(enemy, entry) {
    if (!enemy || !entry || !Array.isArray(entry.ids) || !entry.ids.length) return;
    const half = ((this.mapSpec && this.mapSpec.size) || 200) / 2 - 3;
    const count = Math.max(1, entry.count || 1);
    for (let i = 0; i < count; i++) {
      const id = entry.ids[i % entry.ids.length];
      const spec = this.engine.content.get('enemies', id);
      if (!spec) continue;
      // 在 Boss 周围找一块无碰撞的落点，避免增援卡进墙里
      let x = enemy.body.position.x, z = enemy.body.position.z, ok = false;
      for (let k = 0; k < 12 && !ok; k++) {
        const ang = Math.random() * Math.PI * 2;
        const r = 3 + Math.random() * 5;
        x = Math.max(-half, Math.min(half, enemy.body.position.x + Math.cos(ang) * r));
        z = Math.max(-half, Math.min(half, enemy.body.position.z + Math.sin(ang) * r));
        ok = !this._pointBlocked(x, 1.2, z, 0.6);
      }
      if (!ok) continue;
      this._spawnEnemy(spec, x, z, enemy.diffMul || 1, {
        faction: spec.faction,
        squad: entry.squad || 'boss-adds',
        homeX: x, homeZ: z,
        patrolRadius: 24,
        // 训练场里召出来的增援也必须是真实 AI，不能变成人偶
        combatAI: !!this.training,
      });
      const add = this.enemies[this.enemies.length - 1];
      if (add && add !== enemy) {
        add.state = 'combat';
        add.awareness = 1;
        add.targetEntity = this.player;
        add._stuckT = 0;
      }
    }
    const line = entry.line || this._dlg('boss.summon');
    this._log((enemy.spec ? this.engine.i18n.t(enemy.spec.name) : 'Boss') + ' 呼叫增援', 'r');
    this.addAlert(1, line, 4);
  }

  // ★ Boss 导弹巢：4 枚半追踪微型导弹。只在发射时锁定一次，之后有限转向，
  //   目标躲进掩体/急转仍有机会甩掉，不是必中魔法弹。
  _fireBossMissiles(enemy, target) {
    if (!enemy || !target || !target.alive) return;
    this._bossSpeak(enemy, 'missile');
    const origin = enemy.body ? enemy.body.position : { x: 0, y: 1, z: 0 };
    const baseYaw = enemy.angle || 0;
    const def = {
      name: 'content.nade.boss_missile.name',
      effect: 'frag', damage: 2400, radius: 6.5, fragmentCount: 10,
      color: 0xb05a2a,
    };
    for (let i = 0; i < 4; i++) {
      const side = (i - 1.5) * 0.7;
      const sx = origin.x + Math.cos(baseYaw + Math.PI / 2) * side;
      const sz = origin.z + Math.sin(baseYaw + Math.PI / 2) * side;
      const sy = origin.y + 0.9 + (i % 2) * 0.25;
      const geo = new THREE.ConeGeometry(0.09, 0.34, 6);
      geo.rotateX(Math.PI / 2);
      const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0xb05a2a, emissive: 0x6a2508, emissiveIntensity: 0.7 }));
      mesh.position.set(sx, sy, sz);
      this.engine.renderer.scene.add(mesh);
      const up = 10 + Math.random() * 2;
      this.projectiles.push({
        owner: enemy, mesh,
        pos: new THREE.Vector3(sx, sy, sz),
        vel: new THREE.Vector3(Math.cos(baseYaw) * 6, up, Math.sin(baseYaw) * 6),
        fuse: 4.6,
        damage: def.damage,
        radius: def.radius,
        def,
        effect: 'frag',
        // ★ BOSS 导弹是碰炸/近炸引信，不是会弹跳的定时手雷。
        //   旧版用 timed，撞墙后按弹性反射飞回来，才会出现“导弹在屋里打台球”。
        trigger: 'impact',
        fragments: def.fragmentCount,
        life: 9,
        name: '导弹',
        startPos: new THREE.Vector3(sx, sy, sz),
        bornAt: this.time,
        armed: true,
        homingTarget: target,
        homingSpeed: 30,
        homingTurn: 1.35,
        noGravity: true,
        trailT: 0,
      });
    }
    this._playSFXAt('shot_rocket', origin.x, origin.z, { volume: 0.9, maxDist: 200 });
    this.emitSound('malignant', 1.0, 160, origin.x, origin.z, 'enemy', 'nipsel', { weapon: '导弹巢' });
    this.combatLog.push({ type: 'shot_fired', t: this.time, weapon: '外骨骼导弹巢', pellets: 4, energy: def.damage * 4 });
  }

  // ★ 四联发榴弹炮：弹膛里装的是“投掷物实物”，不是子弹。
  _fireLauncher(owner, weapon, isPlayer, target) {
    const def = weapon.def;
    // ★ 榴弹炮初速/重力/抬升也走 weaponRules，不在代码里写死
    const lr = AISystem._weaponRule(this, def);
    const launchSpeed = lr.launchSpeed || 44;
    const launchGravity = lr.launchGravity || 14;
    const launchLift = lr.launchLift || 3.5;
    let id = null;
    if (weapon.loaded && Array.isArray(weapon.loaded.queue) && weapon.loaded.queue.length) {
      id = weapon.loaded.queue.shift();
    }
    const nadeId = id && String(id).startsWith('nade:') ? String(id).slice(5) : null;
    const nadeDef = nadeId ? this.engine.content.get('nade', nadeId) : null;
    if (!nadeDef) {
      if (isPlayer) this._log('弹膛是空的：按 R 装填投掷物', 'y');
      return;
    }
    if (weapon.loaded) {
      weapon.loaded.qty = Math.max(0, weapon.loaded.qty - 1);
      weapon.loaded.ammoType = weapon.loaded.queue[0] || '40mm';
    }
    owner.fireCd = isPlayer ? (60 / (def.rpm || 60)) : (60 / (def.rpm || 60)) * (0.9 + Math.random() * 0.4);
    if (isPlayer) this.stats.shots++;

    const cam = this.engine.renderer.camera;
    let ox, oy, oz, dirX, dirY, dirZ;
    if (isPlayer) {
      const origin = new THREE.Vector3();
      cam.getWorldPosition(origin);
      const dir = new THREE.Vector3();
      if (weapon._forceAim) {
        dir.set(weapon._forceAim.x - origin.x, weapon._forceAim.y - origin.y, weapon._forceAim.z - origin.z).normalize();
      } else {
        cam.getWorldDirection(dir);
      }
      ox = origin.x; oy = origin.y - 0.1; oz = origin.z;
      dirX = dir.x; dirY = dir.y; dirZ = dir.z;
    } else {
      const eyeY = owner.body.position.y + (owner.body.halfH || 0.9) * 0.7;
      const tx = target && target.body ? target.body.position.x : owner.body.position.x + Math.cos(owner.angle || 0) * 20;
      const tz = target && target.body ? target.body.position.z : owner.body.position.z + Math.sin(owner.angle || 0) * 20;
      const ty = target && target.body ? target.body.position.y : eyeY;
      const dx = tx - owner.body.position.x, dy = ty - eyeY, dz = tz - owner.body.position.z;
      const hl = Math.hypot(dx, dz) || 1;
      const spread = 0.012 * (1.6 - ((owner.spec && owner.spec.ai && owner.spec.ai.composure) || 0.6));
      const yaw = Math.atan2(dz, dx) + (Math.random() * 2 - 1) * spread;
      dirX = Math.cos(yaw); dirZ = Math.sin(yaw);
      // 榴弹是抛物线：AI 按目标水平距离补偿下坠，而不是直线瞄胸口
      const flightT = hl / launchSpeed;
      dirY = dy / hl + (0.5 * launchGravity * flightT * flightT) / Math.max(1, hl) + 0.04;
      ox = owner.body.position.x; oy = eyeY; oz = owner.body.position.z;
    }

    // 枪口前探，贴墙时不把弹体生成在墙体里
    const blockHit = this.physics.raycast(ox, oy, oz, dirX, dirY, dirZ, 0.8,
      body => body.userData && body.userData.type === 'obstacle');
    const spawnDist = blockHit ? Math.max(0.08, blockHit.t - 0.1) : 0.55;
    const start = new THREE.Vector3(ox + dirX * spawnDist, oy + dirY * spawnDist, oz + dirZ * spawnDist);

    const geo = new THREE.CylinderGeometry(0.075, 0.085, 0.28, 8);
    geo.rotateX(Math.PI / 2);
    const mat = new THREE.MeshStandardMaterial({ color: nadeDef.color || 0x4a5a3a, roughness: 0.55, metalness: 0.45 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(start);
    this.engine.renderer.scene.add(mesh);

    const speed = launchSpeed;
    const fuse = nadeDef.trigger === 'timed' ? (nadeDef.fuse || 3) : (nadeDef.fuse || 0.04);
    this.projectiles.push({
      owner, mesh,
      pos: start.clone(),
      vel: new THREE.Vector3(dirX * speed, dirY * speed + launchLift, dirZ * speed),
      fuse,
      damage: nadeDef.damage || 0,
      radius: nadeDef.radius || 6,
      def: nadeDef,
      effect: nadeDef.effect || 'frag',
      trigger: nadeDef.trigger || 'impact',
      fragments: nadeDef.fragmentCount || 8,
      life: 10,
      name: this.engine.i18n.t(nadeDef.name),
      startPos: start.clone(),
      bornAt: this.time,
      // 40mm 弹丸出膛即解除保险：初速高，不存在“刚出手就炸”的手投风险
      armed: true,
      launched: true,
    });

    if (isPlayer && !weapon._exoAutoShot) {
      if (this.engine.cameraCtl) this.engine.cameraCtl.shake(0.35, 0.16);
      if (owner.weaponGroup) {
        const baseZ = owner.ads ? -0.2 : -0.4;
        owner.weaponGroup.position.z = baseZ + 0.14;
        setTimeout(() => { if (owner.weaponGroup) owner.weaponGroup.position.z = baseZ; }, 70);
      }
    }
    const srcX = owner.body ? owner.body.position.x : 0;
    const srcZ = owner.body ? owner.body.position.z : 0;
    this._playSFXAt('shot_rifle', srcX, srcZ, { volume: 0.9, maxDist: 160 });
    this.emitSound('malignant', 1.0, 140, srcX, srcZ, isPlayer ? 'player' : 'enemy',
      isPlayer ? 'player' : (owner.spec ? owner.spec.faction : 'nipsel'), { weapon: this.engine.i18n.t(def.name || '榴弹炮') });
    if (isPlayer) {
      this.combatLog.push({ type: 'shot_fired', t: this.time, weapon: this.engine.i18n.t(def.name), pellets: 1, energy: nadeDef.damage || 0 });
    }
    // 靶场无限弹药：保持 4 发实弹，但不凭空生成其他弹种
    if (isPlayer && this.training && this.training.infiniteAmmo) {
      while (weapon.loaded.queue.length < weapon.magCap) weapon.loaded.queue.push('nade:' + nadeId);
      weapon.loaded.qty = weapon.loaded.queue.length;
      weapon.loaded.ammoType = weapon.loaded.queue[0] || '40mm';
    }
  }

 _fireWeapon(owner, weapon, isPlayer, target){
  if (!weapon || !weapon.def) return;
  // ★ EMP 损坏的电子枪械：弹链还在，但击发/供弹组件失效
  if (weapon.disabled || (weapon.item && weapon.item.damaged) || (weapon.loaded && weapon.loaded.disabled)) {
    if (isPlayer) {
      if (!this._empLogAt || this.time - this._empLogAt > 1.2) {
        this._empLogAt = this.time;
        this._log('武器电子组件已损坏，无法开火', 'y');
      }
    } else if (owner && owner.weapons && owner.weapons.melee) {
      owner.currentSlot = 'melee';
      owner.weapon = owner.weapons.melee;
    }
    return;
  }
  // ★ 榴弹炮走独立弹道：不使用 ammo 表、不做子弹射线。
  if (weapon.def.launcher) { this._fireLauncher(owner, weapon, isPlayer, target); return; }
  const def = weapon.def;
  // ★ 只有可拆弹匣武器才要求弹匣：转轮（cylinder）、管式霰弹（tube）、
  //   内置弹仓（internal）和弹链武器（belt）没有可拆弹匣，不能因为“没装弹匣”被拦。
  //   这条对玩家和 AI 一视同仁：敌人也不能凭空发射没有弹匣的枪。
  const feed = def.feed || 'mag';
  const missingMag = !!(weapon.item && feed === 'mag' && !(weapon.item.attachments && weapon.item.attachments.mag));
  if (missingMag) {
    if (isPlayer) {
      if (!this._noMagHintAt || this.time - this._noMagHintAt > 1.5) {
        this._noMagHintAt = this.time;
        this._hint('没有安装弹匣：先在背包里装上适配口径的弹匣', 'y');
      }
    } else if (owner && owner.weapons && owner.weapons.melee && owner.weapon !== owner.weapons.melee) {
      // AI 的枪没有供弹具：拔刀而不是继续“空气弹匣”。
      owner.weapon = owner.weapons.melee;
      owner.currentSlot = 'melee';
    }
    return;
  }
  // ★ 空膛时绝不能再拿 def.ammoType 当“幽灵子弹”打出去。
  if (!weapon.loaded || !Array.isArray(weapon.loaded.queue) || weapon.loaded.queue.length === 0) {
    if (isPlayer) {
      this._playSFX('dry', { volume: 0.4 });
      if (!this._dryHintAt || this.time - this._dryHintAt > 1.2) {
        this._dryHintAt = this.time;
        this._hint(feed === 'mag' ? '弹匣已空，按 R 更换弹匣' : '弹仓已空，按 R 装填', 'y');
      }
    }
    return;
  }

// ★ AI 不穿过队友/玩家开火：枪线里有同阵营单位时先停火，避免“队友互射”
if (!isPlayer && target && this._hasFriendlyInLine(owner, target)) {
  owner.fireCd = 0.45 + Math.random() * 0.25;
  return;
}

// ★ 彩虹子弹：从队列中取出当前一发
let currentAmmoId = def.ammoType;
if (weapon.loaded && weapon.loaded.queue && weapon.loaded.queue.length > 0) {
  currentAmmoId = weapon.loaded.queue.shift();
}
const ammo = this.engine.content.get('ammo', currentAmmoId);
if (!ammo) return;

  if (isPlayer) owner.fireCd = (60 / def.rpm) / (owner.skillFireRateMul || 1);
else owner.fireCd = 60 / def.rpm * (0.9 + Math.random() * 0.4);
  // ★ 在 Moments 警告距离内开火 = 主动挑衅，不能继续“被动站桩”
  if (isPlayer && this.asce && this.asce.breached && !this._momentAggro) {
    for (const e of this.enemies) {
      if (!e || !e.alive || !e.isMoment || !e.body) continue;
      if (Math.hypot(e.body.position.x - owner.body.position.x, e.body.position.z - owner.body.position.z) < 48
          && AISystem._checkLOS(this, e, owner)) {
        // ★ 只有 Moment 真的看见你开火才视为挑衅；隔着墙/烟乱开枪不再自动开战。
        this._momentProvoke('在警告区内开火');
        break;
      }
    }
  }
if (weapon.loaded) {
  weapon.loaded.qty = Math.max(0, weapon.loaded.qty - 1);
  if (isPlayer && this.training && this.training.infiniteAmmo) {
    // 靶场无限子弹：只补到满弹匣，保留已排好的弹链顺序
    if (weapon.loaded.queue) {
      const pref = weapon.item && weapon.item.loadedPreference;
      const prefDef = pref ? this.engine.content.get('ammo', pref) : null;
      const fillId = (prefDef && prefDef.caliber === def.ammoType) ? pref : def.ammoType;
      while (weapon.loaded.queue.length < weapon.magCap) weapon.loaded.queue.push(fillId);
      if (weapon.loaded.queue.length > weapon.magCap) weapon.loaded.queue.length = weapon.magCap;
      weapon.loaded.qty = weapon.loaded.queue.length;
      weapon.loaded.ammoType = weapon.loaded.queue[0] || fillId;
    } else {
      weapon.loaded.qty = weapon.magCap;
    }
  }
  // ★ 弹匣独立存弹：每打一发就把枪内镜像写回弹匣，否则下一局会“满弹复活”。
  //   AI 的枪同样有实体弹匣（在 lootInv 里），必须一起同步，尸体上的弹匣才不是满的。
  if (weapon.item && weapon.item.attachments && weapon.item.attachments.mag) {
    const inv2 = weapon._inv || (this.engine.app && this.engine.app.inventory);
    if (inv2 && inv2._syncMagLoaded) inv2._syncMagLoaded(weapon.item, weapon.item.attachments.mag);
  }
} else if (typeof weapon.mag === 'number') {
  weapon.mag--;
}
if (isPlayer) this.stats.shots++;
if (isPlayer) {
  // 开火会打断检视动作，避免枪还在翻转时射击
  if (owner._inspectT !== undefined) { delete owner._inspectT; delete owner._inspectDur; delete owner._inspectKind; }
  this._flashPlayerMuzzle(owner);
}

// ★ 1. 动态散布计算（基于开镜、蹲下、状态）
//    配件修正只在这里乘一次，武器 def 永远是原始数据。
const wmods = weapon.mods || null;
let baseSpread = (def.spread || 0.02) * (wmods ? (wmods.spreadMul || 1) : 1);
let spread = baseSpread;
if (isPlayer) {
  if (owner.ads) spread *= (owner.sideSightOn ? 0.68 : 0.4) * (owner.skillAdsSpreadMul || 1) * (wmods ? (wmods.adsSpreadMul || 1) : 1);
  if (owner.isCrouching) spread *= 0.6; 
  if (owner.prone) spread *= 0.45; // 卧姿贴地，散布显著收束
  if (owner.bracing) spread *= 0.72; // 靠墙据枪 / 两脚架依托
  // 操控加成：直接收束散布，让「激励 / 压制 / 应激」有实际手感
  if (owner.skillHandlingMul && owner.skillHandlingMul > 1) spread /= owner.skillHandlingMul;

  if (owner.holdingBreath) spread *= 0.5; // 屏息压制晃动
  // ★ 身体失稳：准星晃动与散布直接放大，直到稳定性恢复。
  spread *= 1 + (1 - this._stabilityOf(owner)) * 1.6;
  if (!owner._immuneNeg) {
    if (owner.status && owner.status.hasEffect('pain') && !(owner.status.painSuppressed && owner.status.painSuppressed())) {
      const painLv = Math.max(1, Math.min(4, (owner.status.effects.get('pain') || {}).strength || 1));
      spread *= 1.04 + 0.06 * painLv; // 1.10 / 1.16 / 1.22 / 1.28
    }
    if (owner.status && owner.status.hasEffect('blind')) spread *= 1.4;
    if (owner.status && owner.status.hasEffect('dazzle')) spread *= 1.22;
    if (owner.status && owner.status.hasEffect('stun')) spread *= 1.5;
  }
  } else {
  // ★ AI 散布
  const ai = owner.spec && owner.spec.ai ? owner.spec.ai : { composure: 0.5 };
  const composureMul = 1.5 - (ai.composure || 0.5); 
  // 武器类别对 AI 散布的修正同样来自 content.weaponRules
  // ★ 兵种 acc（0~1）终于参与命中：精英/狙击手明显比杂兵准，杂兵仍然会打偏
  const acc = (owner.spec && typeof owner.spec.acc === 'number') ? owner.spec.acc : 0.6;
  const accMul = Math.max(0.45, Math.min(1.05, 1.35 - acc * 0.9));
  spread = baseSpread * composureMul * accMul * (AISystem._weaponRule(this, def).aiSpreadMul || 1);
  // ★ 小队完整性保护：敌人对受保护队友的命中率下降（“面对时强度降低”）。
  if (target && target.isAlly && this.engine.profile.get('world.squadProtect', false)) spread *= 1.35;
  // ★ AI 失稳同样会打不准；被尾击/拳击压制后不会继续激光枪。
  spread *= 1 + (1 - this._stabilityOf(owner)) * 1.5;
  // Cat Cat Catch：全队进入狩猎状态，射击稳定性明显上升
  if (owner._catCatch) spread *= 0.80;
  
  if (owner.isCrouching) spread *= 0.6;
  if (owner._blindFire) spread *= 3.0;
  if (owner.hitFlash > 0 && (ai.composure || 0.5) < 0.6) spread *= 1.5;
  // ★ 闪光/震撼：视野与稳定性严重受影响
  if (owner.blindedUntil && this.time < owner.blindedUntil) spread *= 3.0;
  if (owner._dazzledUntil && this.time < owner._dazzledUntil) spread *= 1.8;
  if (owner.stunnedUntil && this.time < owner.stunnedUntil) spread *= 2.0;
  if (owner.suppressedUntil && this.time < owner.suppressedUntil) spread *= 2.4;

  // ★ 敌方狙击 AI 不再是激光自瞄：需要架枪时间，远距离散布更大；
  //   队友不受此惩罚（他们是精锐，但也不该无脑秒杀）。
  const shooterCls = AISystem._weaponClass(def);
  // 只削“小兵的狙击”：Boss/Moments 的精准射手仍保持原有威胁。
  const gruntSniper = !owner.isAlly && shooterCls === 'sniper' && !owner.spec.boss && !owner.spec.moment;
  if (gruntSniper) {
    const sniperRule = AISystem._weaponRule(this, def);
    spread *= sniperRule.enemySpreadMul || 3.4;
    const aimFor = owner._sniperAimStart ? this.time - owner._sniperAimStart : 0;
    if (aimFor < (sniperRule.enemySettleTime || 2.6)) spread *= sniperRule.enemySettleSpreadMul || 2.0;
  }
  // ★ 仿真命中率：距离越远越不准；目标高速移动更难命中；连发后坐扩散
  let tdist = 25;
  if (target && target.body) {
    tdist = Math.hypot(target.body.position.x - owner.body.position.x, target.body.position.z - owner.body.position.z);
    const tv = Math.abs(target.body.velocity.x) + Math.abs(target.body.velocity.z);
    if (tv > 2) spread *= 1.25;
    if (tv > 5) spread *= 1.2;
  }
  spread *= 1 + Math.min(1.6, tdist / 45);
  spread *= (owner._burstSpread || 1);
  // 移动中射击更不准：避免 AI 一边全速冲刺一边像架枪一样点射
  const aiSpeed = Math.hypot(owner.body.velocity.x, owner.body.velocity.z);
  if (aiSpeed > 2) spread *= Math.min(1.8, 1.15 + aiSpeed * 0.07);
  // 感知/镇定越低越抖
  spread *= (1.15 - (ai.composure || 0.5) * 0.25);
}
    
const baseEnergy = CombatSystem.kinetic(ammo.massG, ammo.v0);
const range = (def.range || 50) * 10 * (wmods ? (wmods.rangeMul || 1) : 1);
// ★ 弹丸数优先读弹药：独头弹 pellets=1，不能被霰弹枪的 9 颗覆盖
const pellets = Math.max(1, ammo.pellets || def.pellets || 1);

if (isPlayer) {
  this.combatLog.push({
    type: 'shot_fired', t: this.time,
    weapon: this.engine.i18n.t(def.name),
    pellets: pellets,
    energy: baseEnergy,
  });
}
  
  if (isPlayer) {
  // 枪模后坐统一由 owner._vmRecoil 驱动（_updateSpeedFeedback 中衰减），
  // 不再用 setTimeout 直接改 position.z，避免和视角回正互相打架。

  // ★ 3. 视角后坐力：垂直上抬 + 少量水平偏移 + 短促镜头震动；外骨骼自动射击不推镜头
  if (this.engine.cameraCtl && !weapon._exoAutoShot) {
    const wr = AISystem._weaponRule(this, def);
    const stability = def.stability || 50;
    const recoilK = wr.recoilK || 0.00015;
    const adsMul = owner.ads ? (wr.recoilAdsMul || 0.65) : 1;
    const stanceRecoilMul = owner.prone ? 0.55 : (owner.isCrouching ? (wr.recoilCrouchMul || 0.8) : 1);
    const braceMul = owner.bracing ? 0.7 : 1;
    const stabilityRecoilMul = 1 + (1 - this._stabilityOf(owner)) * 1.4;
    const recoilAmt = (def.recoil || 20) * (wmods ? (wmods.recoilMul || 1) : 1)
      * recoilK * (100 / stability) * adsMul * stanceRecoilMul * braceMul * stabilityRecoilMul;
    const ctl = this.engine.cameraCtl;
    ctl.pitch = Math.max(-1.47, Math.min(1.47, ctl.pitch + recoilAmt));
    const yawKick = (Math.random() * 2 - 1) * recoilAmt * (wr.recoilYawMul || 0.35);
    ctl.yaw += yawKick;
    // 只自动回正一部分，剩下的交给玩家压枪
    owner._recoilRecoverPitch = (owner._recoilRecoverPitch || 0) + recoilAmt * (wr.recoilRecover || 0.32);
    owner._recoilRecoverYaw = (owner._recoilRecoverYaw || 0) + yawKick * (wr.recoilRecover || 0.32);
    // 枪模后坐（由 _updateSpeedFeedback 衰减）
    owner._vmRecoil = Math.min(1.8, (owner._vmRecoil || 0) + 0.55 + recoilAmt * 8);
    ctl.shake(0.06 + recoilAmt * 0.55, 0.05);
  }

  const cam = this.engine.renderer.camera;
  const camPos = new THREE.Vector3();
  cam.getWorldPosition(camPos);
  const dir = new THREE.Vector3();
  cam.getWorldDirection(dir);
  const fromExo = isPlayer && weapon._exoMountIndex !== undefined;
  let muzzlePos;
  if (fromExo) {
    // ★ 外骨骼硬点的枪从肩背硬点出膛，而不是从玩家手里的枪口出膛。
    const idx = weapon._exoMountIndex | 0;
    const side = (idx % 2 === 0 ? 1 : -1) * (0.48 + Math.floor(idx / 2) * 0.04);
    const yaw = this.engine.cameraCtl ? this.engine.cameraCtl.yaw : 0;
    const up = 0.55 + (Math.floor(idx / 2) % 2) * 0.08;
    muzzlePos = new THREE.Vector3(
      owner.body.position.x + Math.cos(yaw) * side,
      owner.body.position.y + up,
      owner.body.position.z + Math.sin(yaw) * side
    );
    if (weapon._forceAim) {
      dir.set(weapon._forceAim.x - muzzlePos.x, weapon._forceAim.y - muzzlePos.y, weapon._forceAim.z - muzzlePos.z).normalize();
    }
  } else {
    // ★ 玩家腰射/开镜的命中射线必须从相机中心发出，否则 0.25m 的枪口右偏移
    //   会在 5~10m 内造成“准星明明在头上却打偏”的割裂感。枪模只负责表现。
    muzzlePos = camPos.clone();
    if (weapon._forceAim) {
      dir.set(weapon._forceAim.x - muzzlePos.x, weapon._forceAim.y - muzzlePos.y, weapon._forceAim.z - muzzlePos.z).normalize();
    }
  }

  // 构建相机方向的正交基（right / up），用于圆形散布采样
  const dLen = Math.hypot(dir.x, dir.y, dir.z) || 1;
  const nX = dir.x / dLen, nY = dir.y / dLen, nZ = dir.z / dLen;
  const xzLen = Math.hypot(nX, nZ) || 1e-6;
  const rightX = -nZ / xzLen, rightZ = nX / xzLen;
  const upX = -nX * nY / xzLen;
  const upY = xzLen;
  const upZ = -nZ * nY / xzLen;

  for (let i = 0; i < pellets; i++) {
    // 圆盘均匀采样：角度均匀，半径按 sqrt 分布
    const ang = Math.random() * Math.PI * 2;
    const rad = Math.sqrt(Math.random()) * spread;
    const sx = Math.cos(ang) * rad;
    const sy = Math.sin(ang) * rad;

    const dX = nX + rightX * sx + upX * sy;
    const dY = nY + upY * sy;
    const dZ = nZ + rightZ * sx + upZ * sy;
    const len = Math.hypot(dX, dY, dZ) || 1;

    this._raycastBullet(owner, muzzlePos.x, muzzlePos.y, muzzlePos.z, dX / len, dY / len, dZ / len, baseEnergy, range, def, ammo, true);
  }
} else {
    // ★ 敌人射击：瞄准随机部位（头 10% / 胸 45% / 腹 20% / 腿 25%）
    const eyeY = owner.body.position.y + (owner.body.halfH || 0.9) * 0.75;
    const tgtBody = target && target.body ? target.body : null;
    const hh = tgtBody ? (tgtBody.halfH || 0.9) : 0.9;

    const roll = Math.random();
    // ★ 狙击 AI 不再高概率锁头：基础 5%；敌方小兵狙击的锁头率来自 weaponRules（默认 1%）。
    const _sniperRule = (!owner.isAlly && !owner.spec.boss && !owner.spec.moment
      && AISystem._weaponClass(def) === 'sniper') ? AISystem._weaponRule(this, def) : null;
    const headChance = _sniperRule ? (_sniperRule.enemyHeadChance !== undefined ? _sniperRule.enemyHeadChance : 0.01) : 0.05;
    let aimYOffset = 0;
    if (roll < headChance) aimYOffset = hh * 0.75;
    else if (roll < 0.45) aimYOffset = hh * 0.25;
    else if (roll < 0.65) aimYOffset = -hh * 0.05;
    else aimYOffset = -hh * 0.70;

    const aimX = tgtBody ? tgtBody.position.x : owner.body.position.x;
    const aimY = tgtBody ? (tgtBody.position.y + aimYOffset) : eyeY;
    const aimZ = tgtBody ? tgtBody.position.z : owner.body.position.z;

    const dx = aimX - owner.body.position.x;
    const dz = aimZ - owner.body.position.z;
    const dy = aimY - eyeY;
    const horizLen = Math.hypot(dx, dz) || 1;
    const baseYaw = Math.atan2(dz, dx);
    const basePitchTan = dy / horizLen;

    for (let i = 0; i < pellets; i++) {
      const yawErr = (Math.random() * 2 - 1) * spread;
      const pitchErr = (Math.random() * 2 - 1) * spread * 0.5;
      const yaw = baseYaw + yawErr;
      const pitchTan = basePitchTan + pitchErr;
      const dirX = Math.cos(yaw);
      const dirY = pitchTan;
      const dirZ = Math.sin(yaw);
      this._raycastBullet(owner, owner.body.position.x, eyeY, owner.body.position.z, dirX, dirY, dirZ, baseEnergy, range, def, ammo, false);
    }
  }
  // 发射子弹的动画和声音：按武器类别合成不同枪声，并按距离衰减/声像
  const shotCls = def.pellets > 1 ? 'shotgun'
    : ((def.range || 0) >= 200 ? 'sniper'
      : (['9mm', '.45acp'].includes(def.ammoType) ? 'pistol' : 'rifle'));
  const srcX = owner.body ? owner.body.position.x : 0;
  const srcZ = owner.body ? owner.body.position.z : 0;
  // ★ 消音器必须真的降低枪声与 AI 听觉半径，而不只是换个枪声模型。
  //   soundMul 来自 Inventory.getAttachmentStats（当前枪口件乘算）。
  const soundMul = (wmods && typeof wmods.soundMul === 'number') ? wmods.soundMul : 1;
  const audibleMul = Math.max(0.3, Math.min(1, soundMul));
  this._playSFXAt('shot_' + shotCls, srcX, srcZ, {
    volume: (isPlayer ? 0.85 : 0.8) * audibleMul,
    maxDist: (shotCls === 'sniper' ? 260 : (shotCls === 'pistol' ? 120 : 180)) * (0.55 + 0.45 * audibleMul),
  });

// ★ 增加恶性声纹（枪声）
const soundSource = isPlayer ? 'player' : 'enemy';
const soundFaction = isPlayer ? 'player' : (owner.spec ? owner.spec.faction : 'nipsel');
this.emitSound('malignant', 1.0 * audibleMul, (def.range ? def.range * 1.5 : 150) * (0.5 + 0.5 * audibleMul), srcX, srcZ, soundSource, soundFaction,
  { weapon: this.engine.i18n.t(def.name || '枪械') });
}

  // 射线与球求交：dir 必须是单位向量；返回最近的正向 t，没命中返回 Infinity。
  _raySphereT(ox, oy, oz, dx, dy, dz, cx, cy, cz, r) {
    const lx = cx - ox, ly = cy - oy, lz = cz - oz;
    const tca = lx * dx + ly * dy + lz * dz;
    if (tca < 0) return Infinity;
    const d2 = lx * lx + ly * ly + lz * lz - tca * tca;
    const r2 = r * r;
    if (d2 > r2) return Infinity;
    const thc = Math.sqrt(r2 - d2);
    const t0 = tca - thc;
    return t0 >= 0 ? t0 : (tca + thc >= 0 ? tca + thc : Infinity);
  }

  // ★ Prazer 的覆耳羽/兽尾独立命中区。耳朵在头顶两侧，尾巴在身后；
  //   这些位置不在胶囊躯干里，所以不能只靠 physics.raycast。
  //   返回比躯干更近的命中点，由 _raycastBullet 优先结算。
  _prazerAppendageHit(ox, oy, oz, dx, dy, dz, range, ownerBody) {
    const cands = [];
    if (this.player && this.player.alive && this.player.charSpec &&
        this.player.charSpec.prazer && this.player.mesh && this.player.body !== ownerBody) {
      cands.push({ ent: this.player, isPlayer: true });
    }
    for (const e of (this.enemies || [])) {
      if (!e || !e.alive || !e.spec || !e.spec.prazer || !e.mesh) continue;
      if (ownerBody && e.body === ownerBody) continue;
      cands.push({ ent: e, isPlayer: false });
    }
    if (!cands.length) return null;

    const v = new THREE.Vector3();
    let best = null;
    for (const c of cands) {
      const ent = c.ent;
      ent.mesh.updateMatrixWorld(true);
      // 局部坐标：耳朵在头顶两侧；尾巴沿胶囊轴向取三点，覆盖整条尾巴。
      const pts = [
        { part: 'ear', x: 0.15, y: 2.36, z: 0.00, r: 0.13 },
        { part: 'ear', x: -0.15, y: 2.36, z: 0.00, r: 0.13 },
        { part: 'tail', x: 0.00, y: 1.12, z: -0.56, r: 0.11 },
        { part: 'tail', x: 0.00, y: 0.92, z: -0.34, r: 0.12 },
        { part: 'tail', x: 0.00, y: 0.72, z: -0.12, r: 0.11 },
      ];
      for (const pt of pts) {
        v.set(pt.x, pt.y, pt.z).applyMatrix4(ent.mesh.matrixWorld);
        const t = this._raySphereT(ox, oy, oz, dx, dy, dz, v.x, v.y, v.z, pt.r);
        if (t < range && (!best || t < best.t)) {
          best = { t, part: pt.part, ent, isPlayer: c.isPlayer, x: v.x, y: v.y, z: v.z };
        }
      }
    }
    return best;
  }

_raycastBullet(owner, ox, oy, oz, dirX, dirY, dirZ, baseEnergy, range, weaponDef, ammoDef, isPlayer){
  // ★ 只要不是自己，物理上都可以挡住子弹
  const hitFilter = (body) => body !== owner.body && (body.userData?.type === 'enemy' || body.userData?.type === 'player' || body.userData?.type === 'obstacle' || body.userData?.type === 'container');

  const dirLen = Math.hypot(dirX, dirY, dirZ) || 1;
  const nx = dirX / dirLen, ny = dirY / dirLen, nz = dirZ / dirLen;

  const hit = this.physics.raycast(ox, oy, oz, nx, ny, nz, range, hitFilter);

  // ★ 敌方侦察无人机没有刚体（悬停实体），单独做一次“射线 vs 球”检测；
  //   玩家可以真的把它打下来，而不是只能看着它标记。
  let droneHit = null, droneT = Infinity;
  if (isPlayer && this.enemyDrones && this.enemyDrones.length) {
    for (const d of this.enemyDrones) {
      if (!d || !d.alive || !d.mesh) continue;
      const ocx = d.mesh.position.x - ox, ocy = d.mesh.position.y - oy, ocz = d.mesh.position.z - oz;
      const tca = ocx * nx + ocy * ny + ocz * nz;
      if (tca <= 0 || tca > range) continue;
      const r = 0.85;
      const d2 = ocx * ocx + ocy * ocy + ocz * ocz - tca * tca;
      if (d2 > r * r) continue;
      const t = tca - Math.sqrt(r * r - d2);
      if (t >= 0 && t < droneT) { droneT = t; droneHit = d; }
    }
  }
  const useDrone = !!(droneHit && (!hit || droneT < hit.t));
  // ★ 飞行中的投掷物/导弹也可以被子弹打爆。以前它们只是 mesh，没有刚体，
  //   子弹会直接穿过去；现在按“射线 vs 小球”单独检测。
  let projHit = null, projT = Infinity;
  if (this.projectiles && this.projectiles.length) {
    for (const pr of this.projectiles) {
      if (!pr || !pr.pos || pr.owner === owner) continue;
      const t = this._raySphereT(ox, oy, oz, nx, ny, nz, pr.pos.x, pr.pos.y, pr.pos.z, 0.22);
      if (t < range && t < projT) { projT = t; projHit = pr; }
    }
  }
  // ★ Prazer 附加命中区：耳朵/尾巴可能比胶囊躯干更靠前，优先按更近的点结算。
  const appendage = this._prazerAppendageHit(ox, oy, oz, nx, ny, nz, range, owner.body);
  const useAppendage = !!(appendage && !useDrone && (!hit || appendage.t < hit.t));
  const useProjectile = !!(projHit && (!hit || projT < hit.t) && (!useDrone || projT < droneT) &&
    (!useAppendage || projT < appendage.t));

  const actualDist = useProjectile ? projT : (useAppendage ? appendage.t : (useDrone ? droneT : (hit ? hit.t : range)));
  const endX = useProjectile ? (ox + nx * projT) : (useAppendage ? (ox + nx * appendage.t) : (useDrone ? (ox + nx * droneT) : (hit ? hit.point.x : (ox + nx * actualDist))));
  const endY = useProjectile ? (oy + ny * projT) : (useAppendage ? (oy + ny * appendage.t) : (useDrone ? (oy + ny * droneT) : (hit ? hit.point.y : (oy + ny * actualDist))));
  const endZ = useProjectile ? (oz + nz * projT) : (useAppendage ? (oz + nz * appendage.t) : (useDrone ? (oz + nz * droneT) : (hit ? hit.point.z : (oz + nz * actualDist))));

  if (weaponDef && weaponDef.laserWeapon) {
    this._spawnLaserBeam(ox, oy, oz, endX, endY, endZ, isPlayer ? 0x66e8ff : 0xc060ff);
  } else {
    this._spawnTracer(ox, oy, oz, endX, endY, endZ, isPlayer ? 0xffe08a : 0xff8b7b);
  }
  if (!isPlayer) {
    const hitPlayer = !!(hit && hit.body && hit.body.userData && hit.body.userData.type === 'player');
    this._recordReplayShot(owner, endX, endY, endZ, hitPlayer);
  }
  if (useProjectile && projHit) {
    this._detonateShotProjectile(projHit);
    return;
  }
  if (useDrone) {
    this._damageMomentDrone(droneHit, baseEnergy);
    return;
  }

  // ★ 子弹下坠是弹道物理的一部分，固定开启，不提供关闭开关。
  const realisticDrop = true;
const decayK = realisticDrop ? COMBAT.RANGE_DECAY_REALISTIC : COMBAT.RANGE_DECAY;

// ★ 有效射程（def.range）作为衰减基准，与物理射程上限（range = def.range * 10）解耦
const effectiveRange = weaponDef.range || 100;

// 1. 动能衰减：真实弹道近似为 exp(-k * traveled / effectiveRange)
const energy = CombatSystem.energyAtRange(baseEnergy, actualDist, effectiveRange, decayK);

// 2. 穿透力衰减：超出有效射程 80% 后，每超出一个有效射程降 1 点
// ★ 冲压（impulse）是额外穿透加成，与初速动能解耦（如未来的穿甲弹）
const basePen = ((ammoDef && typeof ammoDef.pen === 'number') ? ammoDef.pen : 0)
              + ((ammoDef && typeof ammoDef.impulse === 'number') ? ammoDef.impulse : 0);
let currentPen = basePen;
if (basePen > 0) {
  const decayStart = effectiveRange * 0.8;
  if (actualDist > decayStart) {
    const over = actualDist - decayStart;
    const decayPen = Math.floor(over / effectiveRange);
    currentPen = Math.max(0, basePen - decayPen);
  }
}
const pen = currentPen;

  // ★ 命中覆耳羽/兽尾：不走躯干部位比例，直接按附加命中区结算。
  //   这两个部位没有头盔/护甲覆盖，动能几乎全部进入组织。
  if (useAppendage) {
    const target = appendage.ent;
    this._pendingHitSrcX = ox;
    this._pendingHitSrcZ = oz;
    if (appendage.isPlayer) {
      if (!isPlayer) {
        this._damagePlayer(target, energy, pen, appendage.part, ox, oz, owner);
        this._applyAmmoEffects(target.status, appendage.part, ammoDef);
      }
    } else {
      this._damageEnemy(target, energy, pen, appendage.part, isPlayer);
      this._applyAmmoEffects(target.status, appendage.part, ammoDef);
      if (ammoDef && ammoDef.glassfiber && target.armor && target.armor.fiber) {
        target.armor.fiber.dur = Math.max(0, target.armor.fiber.dur - (ammoDef.fiberArmorDamage || 18));
      }
      if (ammoDef && ammoDef.burn) this._spawnSpark(appendage.x, appendage.y, appendage.z);
    }
    this._pendingHitSrcX = undefined;
    this._pendingHitSrcZ = undefined;
    return;
  }

  if (hit && hit.body.userData.type !== 'obstacle') {
    const targetBody = hit.body;
    const hitY = hit.point.y;
    const relY = hitY - targetBody.position.y;
    const hh = targetBody.halfH || 1.2;

    const r = relY / hh;
    let part;
    if (r > 0.5625) part = 'head';
    else if (r > 0.0833) part = 'thorax';
    else if (r > -0.1667) part = 'abdomen';
    else part = 'legs';

    // ★ 伤害归属判定：同阵营也吃友伤（子弹/投掷物一视同仁）
    if (hit.body.userData.type === 'enemy') {
      const targetEnemy = hit.body.userData.ref;
      this._pendingHitSrcX = ox;
      this._pendingHitSrcZ = oz;
      this._damageEnemy(targetEnemy, energy, pen, part, isPlayer);
      this._pendingHitSrcX = undefined;
      this._pendingHitSrcZ = undefined;
      this._applyAmmoEffects(targetEnemy.status, part, ammoDef);
      // ★ 玻纤弹对纤维护具破坏极大
      if (ammoDef && ammoDef.glassfiber && targetEnemy.armor && targetEnemy.armor.fiber) {
        targetEnemy.armor.fiber.dur = Math.max(0, targetEnemy.armor.fiber.dur - (ammoDef.fiberArmorDamage || 18));
      }
      if (ammoDef && ammoDef.burn) this._spawnSpark(hit.point.x, hit.point.y, hit.point.z);
    } else if (hit.body.userData.type === 'player') {
      // 玩家被击中（目前只有 AI 会走这条线）
      if (!isPlayer) {
        this._damagePlayer(hit.body.userData.ref, energy, pen, part, ox, oz, owner);
        this._applyAmmoEffects(hit.body.userData.ref.status, part, ammoDef);
        if (ammoDef && ammoDef.glassfiber && hit.body.userData.ref.armor && hit.body.userData.ref.armor.fiber) {
          hit.body.userData.ref.armor.fiber.dur = Math.max(0, hit.body.userData.ref.armor.fiber.dur - (ammoDef.fiberArmorDamage || 18));
        }
        if (ammoDef && ammoDef.burn) this._spawnSpark(hit.point.x, hit.point.y, hit.point.z);
      }
    }
    return;
  }

  if (endY <= 0.01) {
    this._spawnSpark(endX, 0.1, endZ);
  } else if (hit && hit.body.userData.type === 'obstacle') {
    this._spawnSpark(endX, endY, endZ);
  }
}
   
  enemyFire(enemy, target){
  if (!enemy.alive || !enemy.weapon) return;
  if (enemy.trainingDummy) return;
  this._fireWeapon(enemy, enemy.weapon, false, target);
}

  // 同阵营单位是否挡在 AI 的枪线上。玩家/队友/同派系敌人都会让 AI 停火，
  // 只有已经判定玩家为叛徒的队友才会越过这条检查。
  _hasFriendlyInLine(owner, target) {
    if (!owner || !target || !target.body || !owner.body) return false;
    if (owner.isBetrayed) return false;
    // Boss 不在乎增援的枪线：不会因为自己人站在前面就停火
    if (owner.isBoss) return false;
    const ox = owner.body.position.x, oz = owner.body.position.z;
    const tx = target.body.position.x, tz = target.body.position.z;
    const dx = tx - ox, dz = tz - oz;
    const dist = Math.hypot(dx, dz) || 1;
    const ux = dx / dist, uz = dz / dist;
    const ownerFaction = owner.faction || (owner.spec && owner.spec.faction) || 'enemy';
    const candidates = [this.player, ...(this.enemies || [])];
    for (const other of candidates) {
      if (!other || other === owner || other === target || !other.alive || !other.body) continue;
      const of = other === this.player ? 'player' : (other.faction || (other.spec && other.spec.faction));
      const friendly = owner.isAlly ? (of === 'player') : (of === ownerFaction);
      if (!friendly) continue;
      const rx = other.body.position.x - ox;
      const rz = other.body.position.z - oz;
      const along = rx * ux + rz * uz;
      if (along < 0.5 || along > dist + 1.0) continue;
      const lateral = Math.abs(rx * uz - rz * ux);
      const radius = other.body.radius || 1;
      // ★ 队友比普通 AI 更保守：枪线附近的友军余量更大，宁可晚开枪也不误伤。
      const margin = owner.isAlly ? radius + 0.9 : radius * 0.9 + 0.35;
      if (lateral < margin) return true;
    }
    return false;
  }

_applyArmorLayers(entity, energy, pen, hitPart, damageType) {
  let remaining = energy;
  let snapshot = null;

  // ★ 外骨骼是全身能量抵消层，先于所有护具结算；对枪弹/破片/爆炸/钝击都有效。
  //   能量层在线时按“全身密封装甲”单独承伤，不再叠加普通护具；
  //   电池耗尽后才回到头盔/插板/纤维结算。旧版的问题是电池一空也直接 return，
  //   导致 Boss 外骨骼停机后完全裸奔。
  let exoDead = false;
  let exoSnap = null;
  if (entity && entity.exo) {
    const exoLive = entity.exo.active && entity.exo.battery &&
      !entity.exo.battery.damaged && (entity.exo.battery.dur || 0) > 0;
    if (!exoLive) {
      // 电池耗尽/电子损坏：外骨骼只剩死重，不再拿它自带的 lv6 层承伤。
      exoDead = true;
    } else {
      const exo = entity.exo;
      const maxAbsorb = Math.max(0, exo.battery.dur || 0) * 50;
      const absorbed = Math.min(energy * 0.78, maxAbsorb);
      remaining = Math.max(0, energy - absorbed);
      exo.battery.dur = Math.max(0, (exo.battery.dur || 0) - absorbed / 50);
      exo.energy = exo.battery.dur;
      if (exo.item) exo.item.dur = Math.max(0, (exo.item.dur || 0) - absorbed / 120);
      if ((exo.battery.dur || 0) <= 0 || (exo.item && exo.item.dur <= 0)) exo.active = false;
      exoSnap = {
        layer: '外骨骼', lv: 6, absorbed,
        wear: absorbed / 120, broke: false, pierced: false,
        blunt: 0.05, energyCost: absorbed / 50,
      };
      // 能量层在线时就是“全身密封装甲”，不再叠加普通护具；
      // 电池耗尽后才回到头盔/插板/纤维结算（见下方 exoDead）。
      return { remaining, snapshot: exoSnap };
    }
  }

  // 爆炸冲击波（超压/内脏伤）不是子弹，硬质插板不能像挡弹一样把它吃掉
  if (damageType === 'blast') return { remaining, snapshot: exoSnap };
  // ★ 温压：高温气体与缺氧不分“穿甲/不穿甲”，护甲层一律不参与；
  //   只有外骨骼的能量层（上面已结算）还能挡掉一部分热流与超压。
  if (damageType === 'thermo') return { remaining, snapshot: exoSnap };
  if (!entity.armor) return { remaining, snapshot: exoSnap };

  const isMelee = damageType === 'melee';
  let mainAbsorbed = 0;

  // bluntFactor：弹体被护具挡住后，真正以钝击形式传入人体的能量比例。
  // 硬质插板/头盔壳靠背面变形吸能，比例低；软质纤维靠拉伸吸能，比例高。
  // 这是“防弹衣不等于无敌”的物理来源，而不是旧版统一 remaining *= 0.25。
  const applyOne = (piece, layerName, bluntFactor) => {
    if (!piece || piece.lv <= 0 || piece.dur <= 0) return null;
    // 外骨骼电池死后只有它自带的 lv6 层失效，普通头盔/插板/纤维照常承伤
    if (exoDead && piece.lv >= 6) return null;
    const before = piece.dur;

    let res;
    if (isMelee) {
      const absorbRatio = Math.min(0.5, piece.lv * 0.05);
      const absorbed = remaining * absorbRatio;
      const wear = Math.min(piece.dur, absorbed / COMBAT.ARMOR_J_PER_DUR);
      piece.dur = Math.max(0, piece.dur - wear);
      res = { absorbed, remaining: remaining - absorbed, wear, pierced: false };
    } else {
      res = CombatSystem.applyArmor(piece, remaining, pen, false);
    }

    remaining = res.remaining;
    // 未被击穿：只有钝击部分进入人体
    if (!isMelee && !res.pierced && res.absorbed > 0) {
      remaining *= bluntFactor;
    }

    if (res.absorbed > 0) {
      const snap = {
        layer: layerName,
        lv: piece.lv,
        absorbed: res.absorbed,
        wear: before - piece.dur,
        broke: piece.dur <= 0,
        pierced: res.pierced,
        blunt: res.pierced ? 0 : bluntFactor,
      };
      if (res.absorbed > mainAbsorbed) {
        mainAbsorbed = res.absorbed;
        snapshot = snap;
      }
      return snap;
    }
    return null;
  };

  if (hitPart === 'head') {
    // 头盔壳覆盖头顶/后脑，面罩覆盖面部；一次命中只走一层，
    // 避免旧版“壳+面罩”叠加成双层无敌脸。
    if (entity.armor.shell && entity.armor.shell.lv > 0 && entity.armor.shell.dur > 0) {
      applyOne(entity.armor.shell, '头盔壳', 0.10);
    } else {
      applyOne(entity.armor.visor, '面罩', 0.12);
    }
  } else if (hitPart === 'thorax') {
    // 插板在纤维外层：先插板，余能再交给纤维；两层都按各自钝击系数折减
    applyOne(entity.armor.plate, '插板', 0.08);
    applyOne(entity.armor.fiber, '纤维', 0.28);
  } else if (hitPart === 'abdomen') {
    // 腹部通常没有硬插板，只有软质纤维
    applyOne(entity.armor.fiber, '纤维', 0.28);
  } else if (hitPart === 'larm' || hitPart === 'legs') {
    applyOne(entity.armor.fiber, '纤维', 0.28);
  }
  // ★ 覆耳羽/兽尾没有护甲覆盖：不要落到“默认纤维”分支，否则打尾巴会被防弹衣挡。


  return { remaining, snapshot: snapshot || exoSnap };
}
   
  // ★ 特殊弹药效果（燃烧/玻纤滞留等）
  _applyAmmoEffects(status, part, ammoDef){
    if (!status || !ammoDef) return;
    if (status.godMode) return;
    if (ammoDef.burn) {
      status.ignite(part, ammoDef.burnLevel || 1);
    }
    if (ammoDef.glassfiber) {
      status.addEffect('fiber_acute', 999, ammoDef.fiberAcute || 2);
      status.addEffect('fiber_chronic', 9999, ammoDef.fiberChronic || 1);
      status.addEffect('pain', 8, 1);
    }
  }

  // 友伤判定：第一次非致命命中只警告；6 秒内第二次，或单次打掉 >45% 健康/
  // 直接击倒，才认定为“故意背刺”，避免流弹误伤立即翻脸。
  _noteFriendlyFire(enemy, energy, remaining, hpBefore) {
    if (!enemy || !enemy.isAlly || this.training) return;
    if (this._betrayedByPlayer) return;
    const now = this.time;
    this._ffLog = (this._ffLog || []).filter(e => now - e.t < 6);
    const drop = Math.max(0, (hpBefore || 0) - (enemy.status ? enemy.status.healthQuality : 0));
    const last = this._ffLog[this._ffLog.length - 1];
    if (last && last.t === now) {
      // 同一帧的多枚霰弹/破片算一次射击，避免一次误伤就判定背叛
      last.drop = Math.max(last.drop, drop);
      last.energy = Math.max(last.energy, Math.max(0, remaining || 0));
    } else {
      this._ffLog.push({ t: now, drop, energy: Math.max(0, remaining || 0) });
    }
    const downed = enemy.status && enemy.status.isDowned();
    const lethal = !enemy.alive || downed || drop > 60;
    if (lethal || this._ffLog.length >= 2) {
      this._triggerBetrayal(enemy);
    } else {
      this._hint('停火！你打到了队友', 'r');
      this._squadSay(enemy.allyName || '队友', this._dlg('ally.friendlyFire'));
    }
  }

  _triggerBetrayal(source) {
    if (this._betrayedByPlayer) return;
    this._betrayedByPlayer = true;
    this._betrayalAt = this.time;
    this._squadPlan = 'fight';
    this._squadOrder = null;
    for (const a of (this.allies || [])) {
      if (!a || !a.alive) continue;
      a.isBetrayed = true;
      a._allyAidFor = null;
      a._allyMarkedTarget = null;
      a._allyMarkSaidFor = null;
      a.state = 'flee';
      a._betrayalFleeUntil = this.time + 30;
    }
    this._log('队友已判定你为叛徒：他们不再接受指令，并会远离你的枪线。', 'r');
    this._hint('你被队伍判定为叛徒！', 'r');
    const leader = (this.allies || []).find(a => a.alive) || source;
    if (leader) this._squadSay(leader.allyName || '队友', this._dlg('ally.betrayal'));

    // ★ 背叛不是“本局临时状态”：写进主模式存档，之后他们永久离队。
    //   只记录、不立刻从名册删——本局还要让他们以敌对状态活着走完；结算/读档时统一生效。
    //   注意：这里是 GameWorld，长期存档在 engine.app.asakaSave，不在 this 上。
    const _app = this.engine && this.engine.app;
    const _save = _app && _app.asakaSave;
    if (_save && this.modeId === 'asaka') {
      const d = _save.data;
      d.flags = d.flags || {};
      d.flags.player_betrayed = true;
      const ids = (this.allies || []).map(a => a && a.charId).filter(Boolean);
      d.betrayal = { at: Date.now(), allies: ids, applied: false };
      for (const id of ids) {
        d.affection[id] = Math.min(d.affection[id] === undefined ? 0 : d.affection[id], -12);
        d.flags['ally_betrayed_' + id] = true;
      }
      _save.save({ force: true });
      if (this.combatLog && this.combatLog.push) {
        this.combatLog.push({ type: 'betrayal', t: this.time, allies: ids });
      }
    }
  }

  // ★ 动能击退：按实际传入身体的动能计算速度变化，而不是“命中就抖一下”。
  //   体重越大/越强韧的单位越难被推动；超过 3000J 进入短暂失衡，期间无法正常操作。
  /* ===================== 身体稳定性 / 击倒 =====================
     非锐性重击（拳、尾击、枪托、爆炸冲击）不一定直接扣死，但会：
     1. 打掉稳定性 → 散布变大、移速下降、无法开镜/屏息；
     2. 力量差距足够大时直接击倒，倒地期间不能移动/开火/换弹；
     3. 爆炸冲击波同样会把玩家和 AI 掀倒，起身后才恢复操作。
     ============================================================ */
  _stabilityOf(ent) {
    if (!ent) return 1;
    if (ent._stability === undefined) ent._stability = 1;
    return ent._stability;
  }

  _destabilize(ent, amount, reason = '') {
    if (!ent || !ent.body || (ent.status && ent.status.godMode)) return;
    if (!Number.isFinite(amount)) amount = 0;
    const before = this._stabilityOf(ent);
    const next = Math.max(0, Math.min(1, before - Math.max(0, amount)));
    ent._stability = next;
    ent._stabilityHitAt = this.time;
    if (ent === this.player) {
      ent.ads = false;
      ent._adsToggled = false;
      this.engine.cameraCtl.shake(Math.min(0.55, 0.12 + amount * 1.4), 0.18);
      if (amount >= 0.16 && this.time > (ent._stabHintAt || 0)) {
        ent._stabHintAt = this.time + 2.2;
        this._hint(next < 0.35 ? '身体严重失衡：准星与移动明显失控' : '身体失衡：散布上升、移速下降', 'r');
      }
    } else if (ent.isAlly && amount >= 0.2 && this.time > (ent._stabBarkAt || 0)) {
      ent._stabBarkAt = this.time + 6;
      this._squadSay(ent.allyName, '……站不稳！');
    }
    // 失稳时立即打断瞄准/换弹以外的精细动作
    if (next < 0.25 && ent === this.player && this.actionProcess.isRunning() && !this.actionProcess.isRunning('reload')) {
      this.actionProcess.cancel('身体失衡');
    }
  }

  _updateStability(ent, dt) {
    if (!ent) return;
    if (ent._stability === undefined) ent._stability = 1;
    if (this.time - (ent._stabilityHitAt || 0) > 0.9) {
      ent._stability = Math.min(1, ent._stability + dt * 0.26);
    }
  }

  // 击倒：不是医疗意义上的“濒死”，只是短时失去行动能力，起身后继续战斗。
  _knockdownEntity(ent, duration, srcX, srcZ) {
    if (!ent || !ent.body) return;
    if (ent.status && (ent.status.godMode || ent.status.isDead() || ent.status.isDowned())) return;
    const dur = Math.max(0.6, Math.min(3.2, duration || 1.2));
    const until = this.time + dur;
    if (ent === this.player) {
      if (this.time < (ent._knockdownUntil || 0)) return;
      ent._knockdownUntil = until;
      ent._knockdownFrom = { x: srcX, z: srcZ };
      ent.ads = false;
      ent._adsToggled = false;
      ent._forceAds = false;
      ent._throwAiming = false;
      if (this.actionProcess.isRunning()) this.actionProcess.cancel('被冲击击倒');
      this._hint('被冲击掀倒：起身前无法行动', 'r');
      this.engine.cameraCtl.shake(0.7, 0.35);
      this._playSFX('hurt', { volume: 0.6 });
    } else {
      ent._knockdownUntil = Math.max(ent._knockdownUntil || 0, until);
      AISystem._setProne(ent, true);
      ent.stunnedUntil = Math.max(ent.stunnedUntil || 0, until * 0.8);
      ent.body.velocity.x *= 0.25;
      ent.body.velocity.z *= 0.25;
    }
  }

  // 近战力量差产生的失稳/击倒判定。能量来自真实拳/刀/尾击公式。
  _applyStabilityImpact(attacker, target, energy, kind) {
    if (!attacker || !target || !target.body) return;
    const atk = this._meleeStrengthMul(attacker);
    const def = Math.max(0.35, this._meleeStrengthMul(target));
    const ratio = atk / def;
    if (kind === 'blast') {
      this._destabilize(target, Math.min(0.85, 0.15 + energy / 2200));
      return;
    }
    // 只有明显力量压制 + 足够重的一击才会失稳；同级对拳不触发。
    if (ratio <= 1.12 || energy < 320) return;
    const amount = Math.min(0.85, 0.12 + (ratio - 1.12) * 0.42 + energy / 9000);
    this._destabilize(target, amount, 'melee');
    if (ratio > 1.65 && energy >= 780) {
      this._knockdownEntity(target, 0.75 + Math.min(0.8, (ratio - 1.6) * 0.45), 
        attacker.body.position.x, attacker.body.position.z);
    }
  }

  _applyKnockback(ent, energy, srcX, srcZ) {
    if (!ent || !ent.body || (ent.status && ent.status.godMode)) return;
    if (!Number.isFinite(srcX) || !Number.isFinite(srcZ)) return;
    const dx = ent.body.position.x - srcX;
    const dz = ent.body.position.z - srcZ;
    const d = Math.hypot(dx, dz) || 1;
    let power = Math.min(24, energy / 900);
    const mass = ent.body.mass || 70;
    power *= Math.max(0.25, Math.min(1.6, 70 / mass));
    if (ent.spec && (ent.spec.boss || ent.spec.moment)) power *= 0.32;
    ent.body.velocity.x += dx / d * power;
    ent.body.velocity.z += dz / d * power;
    if (ent.body.velocity.y > -0.5 && energy >= 5000) ent.body.velocity.y = Math.max(ent.body.velocity.y, 2.2);
    ent.body.wake();
    if (energy >= 3000) {
      const stagger = Math.min(1.5, 0.45 + energy / 12000);
      if (ent === this.player) {
        ent._staggerUntil = Math.max(ent._staggerUntil || 0, this.time + stagger);
        ent.ads = false;
        this._hint('受到冲击，身体失衡', 'r');
      } else {
        ent.stunnedUntil = Math.max(ent.stunnedUntil || 0, this.time + stagger * 0.6);
      }
    }
  }

_damageEnemy(enemy, energy, pen, hitPart = 'thorax', byPlayer = true, damageType = 'ballistic'){
  if (!enemy.alive) return;
  if (enemy.isMoment) this._momentProvoke('受到攻击');
  if (hitPart === true) hitPart = 'head';
  else if (hitPart === false || hitPart === undefined) hitPart = 'thorax';

  const profile = this.engine.profile;
  const hpBefore = enemy.status.healthQuality;

  let remaining = energy;
  let couplingSnapshot = null;
  let armorSnapshot = null;
  // ★ 小队完整性保护（玩家在游戏性设置里自行开启）：
  //   队友受到的伤害大幅降低；致命伤在结算后被拉回“半血重伤”，
  //   用于剧情长期陪伴，但默认关闭保持纯仿真。
  // ★ Prazing「尾守」：对破片/冲击与近战有短促防护弧，纯数据驱动，不是无敌。
  if (enemy.isAlly) {
    if (damageType === 'blast' && enemy.prazingBlastResist) remaining *= (1 - enemy.prazingBlastResist);
    if (damageType === 'melee' && enemy.prazingMeleeResist) remaining *= (1 - enemy.prazingMeleeResist);
  }
  const squadProtect = !!(enemy.isAlly && this.engine.profile.get('world.squadProtect', false));
  if (squadProtect) {
    remaining *= (damageType === 'melee' || damageType === 'blast') ? 0.35 : 0.45;
  }

  if (enemy.spec && enemy.spec.prazer && enemy.protectionHold && enemy.coupling > 0) {
  const coup = CombatSystem.applyCoupling(enemy, remaining, damageType);
    if (coup.cost > 0) enemy.coupling = Math.max(0, enemy.coupling - coup.cost);
    if (coup.absorbed > 0) couplingSnapshot = { level: enemy.protection || '?', absorbed: coup.absorbed, cost: coup.cost };
    remaining = coup.remaining;
  }

  const armorRes = this._applyArmorLayers(enemy, remaining, pen, hitPart, damageType);
  remaining = armorRes.remaining;
  armorSnapshot = armorRes.snapshot;
  // Boss 体质抗性：避免高爆发弹药几秒融掉 Boss；外骨骼 Boss 还先吃能量层
  if (enemy.status && enemy.status.damageResist && enemy.status.damageResist !== 1) {
    remaining *= enemy.status.damageResist;
  }

  const res = enemy.status.takeDamage(hitPart, remaining, pen);
  // ★ 保护开启时，致命/濒死伤害不直接夺走队友：改为“扣半血的重伤”。
  //   先恢复循环血量与关键部位，再让 _syncEntityLifecycle 正常走后续流程。
  if (squadProtect && (enemy.status.isDead() || enemy.status.isDowned())) {
    const st = enemy.status;
    st.blood = Math.max(st.blood, st.maxBlood * 0.5);
    const head = st.parts.head;
    if (head && head.hp <= 0) head.hp = head.maxHp * 0.28;
    const thorax = st.parts.thorax;
    if (thorax && thorax.hp <= 0) thorax.hp = thorax.maxHp * 0.38;
    // 至少保留一级真实伤口与疼痛：不是“免疫伤害”，而是重伤后还能动。
    st.addEffect('pain', 24, 2);
    if (st.totalWoundLevel() > 0) st.addEffect('bleeding', 999, st.totalWoundLevel());
    st.updateOverallHealth();
    if (this.time > (enemy._protectSaidAt || 0) + 12) {
      enemy._protectSaidAt = this.time;
      this._squadSay(enemy.allyName, '咳……我还能动，别管我！');
      this._log(enemy.allyName + ' 受到致命伤：小队完整性保护将其转为重伤（半血）', 'y');
    }
  }
  // ★ 爆炸冲击波对 AI 同样会掀倒，起身前不能行动。
  if (damageType === 'blast') {
    this._destabilize(enemy, Math.min(0.9, 0.2 + remaining / 1800));
    if (remaining >= 420 && !enemy.status.isDead()) {
      this._knockdownEntity(enemy, 0.8 + Math.min(1.4, remaining / 1600),
        this._pendingHitSrcX, this._pendingHitSrcZ);
    }
  }
  if ((damageType === 'melee' || damageType === 'blast') && remaining >= 1200) {
    this._applyKnockback(enemy, remaining, this._pendingHitSrcX, this._pendingHitSrcZ);
  }
  if (enemy.spec && enemy.spec.boss && enemy.status.healthQuality < 35 && !enemy._barkLow) {
    enemy._barkLow = true;
    this._bossSpeak(enemy, 'low');
  } else if (!enemy.isBoss && enemy.status.healthQuality < 35 && !enemy._unitBarkLow) {
    enemy._unitBarkLow = true;
    this._unitBark(enemy, 'low');
  }
  // 近距离爆炸超压直接致命：否则手雷只会把人打成“濒死站立”
  if (damageType === 'blast' && remaining >= 900) enemy.status.blood = 0;
  enemy.hitFlash = 0.15;
  // ★ 受击时间：救援 AI 用它判断“现在去拉人会不会一起死”。
  enemy._lastDamageAt = this.time;
  this._entityVoice(enemy, 'hurt', 0.4);
  enemy._lastDamageDealt = remaining;
  if (byPlayer) {
    // 队友会听到/看到队长开火，立刻朝接触方向转头确认。
    AISystem._alertAlliesToPos(this, enemy.body.position.x, enemy.body.position.z, enemy);
    enemy._damageFromPlayer = (enemy._damageFromPlayer || 0) + Math.max(0, remaining);
    enemy._lastDamageByPlayer = true;
    // 只有枪械/近战逐次命中才冒浮字；爆炸/破片用击杀/击倒提示的累计伤害
    if (damageType !== 'explosion' && damageType !== 'blast') {
      this._spawnDamageNumber(enemy.body.position.x, enemy.body.position.z, Math.round(remaining), 'enemy');
    }
  } else {
    enemy._lastDamageByPlayer = false;
  }
  enemy._lastHitSrcX = this._pendingHitSrcX;
  enemy._lastHitSrcZ = this._pendingHitSrcZ;
  if (enemy._lastHitSrcX === undefined) delete enemy._lastHitSrcX;
  if (enemy._lastHitSrcZ === undefined) delete enemy._lastHitSrcZ;
  
  // ★ 只有玩家造成的伤害才算入战绩和日志
  if (byPlayer) {
    this.player.dealt += remaining;
    this.stats.hits++;
    if (this.training && this.trainingStats) {
      if (!this.trainingStats.fightStart || this.trainingStats.fightStart <= 0) this.trainingStats.fightStart = this.time;
      this.trainingStats.hits++;
      this.trainingStats.damage += remaining;
      this.trainingStats.lastDamage = remaining;
    }
    this._hitMarker(hitPart === 'head', { armor: armorSnapshot, coupling: couplingSnapshot });

    const targetEffs = Array.from(enemy.status.effects.keys()).map(k => {
      const d = this.engine.content.get('effects', k);
      return d ? d.name : k;
    });

    this.combatLog.push({
      type: 'damage_dealt',
      t: this.time,
      target: { name: this.engine.i18n.t(enemy.spec.name), faction: enemy.spec.faction, isBoss: false, isElite: false, effects: targetEffs },
      amount: Math.round(remaining),
      part: hitPart,
      // ★ 只有枪械/近战伤害才显示武器；爆炸/破片/燃烧不能冒充当前手里的 5.56
      weapon: (damageType === 'ballistic' || damageType === 'melee') && this.currentWeapon
        ? { name: this.engine.i18n.t(this.currentWeapon.def.name) } : null,
      source: (damageType === 'ballistic' || damageType === 'melee') ? null
        : { name: damageType === 'explosion' ? '破片' : (damageType === 'blast' ? '爆炸冲击波' : (damageType === 'fire' ? '燃烧' : '环境伤害')) },
      headshot: hitPart === 'head',
      pierced: pen >= 3,
      armor: armorSnapshot,
      coupling: couplingSnapshot,
      targetHpBefore: hpBefore,
      targetHpAfter: Math.round(enemy.status.healthQuality),
      targetMaxHp: 100,
    });
  }

  // ★ 统一生死同步：持续伤害也能立即触发倒地/死亡
  const ended = this._syncEntityLifecycle(enemy, false);
  // ★ 玩家对队友的枪/近战伤害才纳入背叛判定；爆炸/燃烧不当作“故意瞄准”
  if (byPlayer && enemy.isAlly && (damageType === 'ballistic' || damageType === 'melee')) {
    this._noteFriendlyFire(enemy, energy, remaining, hpBefore);
  }
  if (!ended && enemy.alive) {
    // 任何来源的伤害都会触发敌人的受击反击；来源坐标用真实弹道起点，而不是玩家位置
    const srcX = enemy._lastHitSrcX !== undefined ? enemy._lastHitSrcX : this.player.body.position.x;
    const srcZ = enemy._lastHitSrcZ !== undefined ? enemy._lastHitSrcZ : this.player.body.position.z;
    AISystem.onHit(this, enemy, hitPart, srcX, srcZ, byPlayer ? this.player : null);
  }
}
   
_damagePlayer(player, energy, pen, part = 'thorax', srcX, srcZ, sourceEnt = null, damageType = 'ballistic'){
  if (!player || !player.alive) return;
  // 队长挨打时，附近队友朝弹道来源方向警戒（不透视，只共享大致方向）。
  if (srcX !== undefined && srcZ !== undefined) AISystem._alertAlliesToPos(this, srcX, srcZ);
  if (player.godMode || (this.training && this.training.godMode)) return;
  if (sourceEnt) {
    this._lastDamageSource = sourceEnt;
    // ★ 死亡结算/回放读取的是 player._lastDamageSource；旧版只写了 world 上的字段，
    //   所以任何死亡都会显示“未知”。这里同时记录到玩家实体上。
    player._lastDamageSource = sourceEnt;
  }

  if (part === true) part = 'head';
  else if (part === false || part === undefined) part = 'thorax';

  if (!player.status) player.status = new EntityStatus(player.charSpec, player.charSpec ? player.charSpec.prazer : false);

  const profile = this.engine.profile;
  const hpBefore = player.status.healthQuality;

  const coup = CombatSystem.applyCoupling(player, energy, damageType);
  if (coup.cost > 0) player.coupling = Math.max(0, player.coupling - coup.cost);
  const couplingSnapshot = (coup.absorbed > 0) ? { level: player.protection || '?', absorbed: coup.absorbed, cost: coup.cost } : null;
  let remaining = coup.remaining;

  if (srcX !== undefined && srcZ !== undefined) {
    const ang = Math.atan2(srcZ - player.body.position.z, srcX - player.body.position.x);
    this.lastHitDir = ang - this.engine.cameraCtl.yaw;
    this.lastHitTime = this.time;
  }

  // ★ 爆炸/破片/震撼：巨响与耳鸣，耳鸣期间外界声音明显变小
  if (damageType === 'blast' || damageType === 'explosion') {
    this._applyTinnitus(Math.min(14, 3 + energy / 180), Math.max(0.4, Math.min(1, energy / 600)));
    // 极近距离爆炸：短时听力几乎丧失
    if (energy >= 900) player.status.addEffect('deafened', 5, 1);
  }
  const armorRes = this._applyArmorLayers(player, remaining, pen, part, damageType);  remaining = armorRes.remaining;
  const armorSnapshot = armorRes.snapshot;

  player.status.takeDamage(part, remaining, pen);
  // ★ 冲击波击倒：不是“站着掉血”，近距离爆炸会把人掀倒，起身前不能操作。
  if (damageType === 'blast') {
    this._destabilize(player, Math.min(0.9, 0.2 + remaining / 1800));
    if (remaining >= 420 && !player.status.isDead()) {
      this._knockdownEntity(player, 0.9 + Math.min(1.5, remaining / 1500), srcX, srcZ);
    }
  }
  // ★ 动能击退/失衡：近战重击与爆炸会把身体推出去；超大动能直接打出硬直
  if ((damageType === 'melee' || damageType === 'blast') && energy >= 1200) {
    this._applyKnockback(player, remaining, srcX, srcZ);
  }
  if (damageType === 'blast' && remaining >= 900) player.status.blood = 0;
  player.taken += remaining;
  player._lastHitSrcX = srcX;
  player._lastHitSrcZ = srcZ;
  player._lastHitSrcY = sourceEnt && sourceEnt.body
    ? sourceEnt.body.position.y + (sourceEnt.body.halfH || 1.2) * 0.8
    : (player.body.position.y + 1.2);
  // ★ 本体被攻击立刻退出无人机操控：不能一边本体挨打一边继续远程操控
  if (player._controllingDrone) {
    this._exitDroneControl('本体遭到攻击，无人机链路断开');
  }
  this._triggerOnHitPassives(player, energy);

  const sourceWeapon = sourceEnt && sourceEnt.weapon && sourceEnt.weapon.def ? { name: this.engine.i18n.t(sourceEnt.weapon.def.name) } : null;
  const selfEffs = Array.from(player.status.effects.keys()).map(k => {
    const d = this.engine.content.get('effects', k);
    return d ? d.name : k;
  });

  this.combatLog.push({
    type: 'damage_taken',
    t: this.time,
    source: sourceEnt ? { name: this.engine.i18n.t(sourceEnt.spec ? sourceEnt.spec.name : '敌人'), weapon: sourceWeapon, effects: [] } : { name: '未知', effects: [] },
    amount: Math.round(remaining),
    part: part,
    pierced: pen >= 3,
    armor: armorSnapshot,
    coupling: couplingSnapshot,
    hpBefore: hpBefore,
    hpAfter: Math.round(player.status.healthQuality),
    maxHp: 100,
    bleeding: player.status.hasEffect('bleeding'),
    effects: selfEffs,
  });

  if (damageType !== 'explosion' && damageType !== 'blast') {
    this._spawnDamageNumber(player.body.position.x, player.body.position.z, Math.round(remaining), 'player');
  }
  this._hurtFX();
  this._entityVoice(player, 'hurt', 0.5);
  this.engine.cameraCtl.shake(0.4, 0.15);
  this._playSFX('hurt', { volume: 0.5 });

  if (this._searching) { this._closeSearch(); this._log('搜索被打断', 'r'); }
  // ★ 换弹不再被受伤打断；搜索/拔纤/灭火等动作仍会中断。
  if (this.actionProcess.isRunning() && !this.actionProcess.isRunning('reload')) {
    this.actionProcess.cancel('受伤');
  }

  const wasDowned = player.status.isDowned();
  const ended = this._syncEntityLifecycle(player, true);
  if (!ended) {
    // 覆柔：在“已进入击倒”的同一瞬间尝试把玩家拉回来；失败才保留倒地
    if (wasDowned && !player.isDownedState) {
      this._coveyOnDowned(player);
    } else if (wasDowned && player.isDownedState) {
      this._coveyOnDowned(player);
    }
    if (!wasDowned && player.skillStates && player.skillStates.srdispte) {
      this._srdispteDodge(player, srcX, srcZ);
    }
  }
}

  /* ============================================================
     [生死同步] 每帧根据 status 的真实血液/部位/伤口状态判定
     死亡与击倒，而不是只在“受击瞬间”检查一次。
     这样持续流血、燃烧、玻纤、EMP 等非子弹伤害也能正确致死。
     ============================================================ */
  _syncEntityLifecycle(ent, isPlayer = false) {
    if (!ent || !ent.status || !ent.alive) return false;
    const st = ent.status;

    if (st.isDead()) {
      if (isPlayer) this._playerDown(ent._lastDamageSource || null);
      else {
        const px = this.player && this.player.body ? this.player.body.position.x : ent.body.position.x;
        const pz = this.player && this.player.body ? this.player.body.position.z : ent.body.position.z;
        const dist = Math.round(Math.hypot(px - ent.body.position.x, pz - ent.body.position.z));
        this._killEnemy(ent, ent._damageFromPlayer || 0, dist, ent._lastDamageByPlayer !== false);
      }
      return true;
    }

    const downed = st.isDowned();
    if (downed && !ent.isDownedState) this._setEntityDowned(ent, true, isPlayer);
    else if (!downed && ent.isDownedState) this._setEntityDowned(ent, false, isPlayer);
    if (downed && isPlayer && !ent._downedAt) ent._downedAt = this.time;
    return false;
  }

  _setEntityDowned(ent, down, isPlayer = false) {
    if (!ent) return;
    ent.isDownedState = !!down;
    if (isPlayer) {
      ent._wasDowned = !!down;
      if (down) {
        this._log('严重受损，已丧失行动能力', 'r');
        // 相机只轻微下沉；旧版 0.8m 下沉 + 0.55m 眼高会把镜头压到地面以下
        this.engine.cameraCtl.setDeathPose(Math.PI / 2 * 0.75, 0.12, 0);
        // 击倒状态由生命/部位面板和中央提示承担，不再额外弹一条“状态通知”。
      } else {
        ent._downedAt = 0;
        this.engine.cameraCtl.resetDeathPose();
        this._log('恢复行动能力', 'p');
      }
      return;
    }
    if (!ent.body) return;
    if (down) {
      ent.wasCrouching = ent.isCrouching;
      ent.isCrouching = false;
      ent.body.velocity.x = 0;
      ent.body.velocity.z = 0;
      ent.body.height = 0.5;
      ent.body.halfH = 0.25;
      ent.body.position.y = 0.25;
      ent.body.radius = Math.max(ent.body.radius || 1, 1.6);
      if (ent.mesh) ent.mesh.rotation.z = Math.PI / 2;
      const dd = Math.round(Math.hypot(
        (this.player ? this.player.body.position.x : ent.body.position.x) - ent.body.position.x,
        (this.player ? this.player.body.position.z : ent.body.position.z) - ent.body.position.z
      ));
      if (ent._lastDamageByPlayer) {
        this.player.downs = (this.player.downs || 0) + 1;
        this.stats.downs = (this.stats.downs || 0) + 1;
        this._addDownFeed(ent, ent._damageFromPlayer || ent._lastDamageDealt || 0, dd);
      }
      this.combatLog.push({
        type: 'downed', t: this.time,
        target: { name: this.engine.i18n.t(ent.spec.name), faction: ent.spec.faction },
        distance: dd,
        damageContributed: Math.round(ent._damageFromPlayer || 0),
      });
      if (ent.status) ent.status.addEffect('pain', 10, 2);
    } else {
      ent.body.height = 2.4;
      ent.body.halfH = 1.2;
      ent.body.position.y = Math.max(ent.body.position.y, 1.2);
      ent.body.radius = ent.spec.boss ? 0.85 : 0.5;
      if (ent.mesh) ent.mesh.rotation.z = 0;
      ent._downedAt = 0;
    }
  }

  _killEnemy(enemy, dmg, dist, byPlayer = true){
  if (!enemy || !enemy.alive) return;
  dmg = Math.max(0, Number(dmg) || 0);
  dist = Math.max(0, Math.round(Number(dist) || 0));
  enemy.alive = false;
  enemy.isDownedState = false;
  // ★ 尸体不是“打开就全知道”：所有遗物先处于未搜索状态，玩家在背包里逐件搜索。
  //   否则击杀后一开尸体就能瞬间看清全部战利品，没有任何搜刮风险。
  if (!enemy.trainingDummy && enemy.lootInv) {
    for (const it of enemy.lootInv.items.values()) {
      if (it) it.searched = false;
    }
  }
  if (enemy.spec && enemy.spec.boss) this._bossSpeak(enemy, 'death');
  else if (!enemy.isAlly) this._unitBark(enemy, 'death');
  this._entityVoice(enemy, 'death', 0.1);
  if (enemy.isAlly) {
    this._squadSay(enemy.allyName || '队友', this._dlg('ally.death'));
    this._log('队友 ' + (enemy.allyName || '队友') + ' 阵亡', 'r');
  }
  if (enemy.status) {
    enemy.status.blood = 0;
    enemy.status.updateOverallHealth();
  }
  enemy.body.alive = false;
  // ★ 同阵营目睹/听到队友被击杀：立刻进入警戒，而不是继续自顾自巡逻
  //   友方 AI 死亡时不能走这段：否则其他队友会把玩家当成凶手目标
  if (this.enemies && !enemy.isAlly) {
    for (const mate of this.enemies) {
      if (mate === enemy || !mate.alive) continue;
      if (mate.spec.faction !== enemy.spec.faction) continue;
      const d = Math.hypot(mate.body.position.x - enemy.body.position.x, mate.body.position.z - enemy.body.position.z);
      if (d > 28) continue;
      mate.awareness = Math.min(1.2, Math.max(0.8, mate.awareness || 0));
      if (mate.state === 'patrol' || mate.state === 'investigate' || mate.state === 'loot') {
        mate.state = 'combat';
        mate.stateT = 0;
        mate.reactionTimer = Math.min(mate.reactionTimer || 0.5, 0.5);
        mate.targetEntity = this.player;
        mate.targetPos = { x: enemy.body.position.x, z: enemy.body.position.z };
      }
    }
  }
  this.physics.remove(enemy.body);
  // ★ 倒地动画交给 _syncMeshes 每帧驱动，避免 setTimeout 与帧循环冲突
  enemy.deathTimer = 0.6;
  enemy.deathTotal = 0.6;
  enemy.deathStartY = enemy.mesh ? enemy.mesh.position.y : 0;
  // ★ 只有玩家击杀才计入战绩/任务/击杀提示，友军互殴/误杀队友不冒领
  if (byPlayer && !enemy.isAlly) {
    this.player.kills++;
    this.stats.kills++;
    if (this.training && this.trainingStats) {
      this.trainingStats.kills++;
      if (this.trainingStats.fightStart > 0) {
        this.trainingStats.lastTtk = this.time - this.trainingStats.fightStart;
      }
      this.trainingStats.fightStart = 0;
    }
    this.tasks.progress('kill', 1, { faction: enemy.spec.faction });
    this._addKillFeed(enemy, Math.round(dmg), dist);
  }
  this.combatLog.push({
  type: 'kill',
  t: this.time,
  target: {
    name: this.engine.i18n.t(enemy.spec.name),
    faction: enemy.spec.faction,
    isBoss: false,
    isElite: enemy.spec.rank === 'elite' || enemy.spec.rank === 'leader',
  },
  distance: dist,
  damageContributed: dmg,
  byPlayer: !!byPlayer,
});
  this._spawnSpark(enemy.body.position.x, enemy.body.position.z);
  this._processModeHook('onEnemyKilled', enemy);

  // 训练人偶不生成搜刮箱/尸体箱，避免挡住靶场视线；模型本身保留倒地
  if (enemy.trainingDummy) return;

  // ★ 尸体生成：同步所有武器/护甲状态，并生成可搜刮实体
  if (!enemy.lootInv) enemy.lootInv = new Inventory(this.engine.content);
  if (enemy.lootInv) {
    const lootInv = enemy.lootInv;
    // 主/副武器：按 _wUids 精确回写，避免 AI 切枪后尸体上只剩一把枪
    for (const slot of ['primary', 'secondary']) {
      const w = enemy.weapons && enemy.weapons[slot];
      const uid = enemy._wUids && enemy._wUids[slot];
      if (!w || !uid || !w.loaded) continue;
      const wItem = lootInv.items.get(uid);
      if (wItem && wItem.loaded) {
        wItem.loaded.qty = w.loaded.qty;
        wItem.loaded.queue = [...(w.loaded.queue || [])];
      }
    }
    // 当前武器若是从地上捡来的，也补一把进尸体背包，避免“枪消失”
    if (enemy.weapon && enemy.weapon.def && !enemy.weapon.def.melee) {
      const known = Object.values(enemy._wUids || {}).some(uid => {
        const it = lootInv.items.get(uid);
        return it && it.defId === enemy.weapon.defId;
      });
      if (!known && enemy.weapon.defId) {
        const nuid = lootInv.createItem('weapons', enemy.weapon.defId, {
          loadedQty: enemy.weapon.mag || 0,
        });
        if (nuid) lootInv.addToContainer('bag', nuid);
      }
    }

    const armorMap = { shell: 'helmetShell', visor: 'helmetVisor', fiber: 'vestFiber' };
    for (const slot in armorMap) {
      const uid = lootInv.equipped[armorMap[slot]];
      if (uid && enemy.armor[slot]) {
        const aItem = lootInv.items.get(uid);
        if (aItem) aItem.dur = enemy.armor[slot].dur;
      }
    }
    // 插板现在嵌在护甲纤维里；旧数据仍可能在 vestPlate 槽
    if (enemy.armor.plate) {
      const fiberItem = lootInv.equipped.vestFiber ? lootInv.items.get(lootInv.equipped.vestFiber) : null;
      const plateUid = (fiberItem && fiberItem.subSlots && fiberItem.subSlots.plate) || lootInv.equipped.vestPlate;
      if (plateUid) {
        const pItem = lootInv.items.get(plateUid);
        if (pItem) pItem.dur = enemy.armor.plate.dur;
      }
    }

    const lx = enemy.body.position.x;
    const lz = enemy.body.position.z;
    const lootMesh = this.engine.meshes.build('container', { color: 0xaa4444 });
    lootMesh.position.set(lx, 0, lz);
    this.engine.renderer.scene.add(lootMesh);

    const fDef = this.engine.content.get('factions', enemy.spec.faction);
    // ★ Prazer 尸体的 Assee 核心：不是普通战利品，而是“有等级门槛的契约物”。
    //   人类角色能看见它、但无法吸收；Prazer 必须比核心等级高。
    //   和裸露的 Assee 容器核心区分：那个谁都能拿，这个要满足条件。
    let prazeCore = null;
    if (enemy.spec && enemy.spec.prazer) {
      const rawA = Number(enemy.spec.A);
      const coreA = isFinite(rawA) && rawA > 0 ? rawA : 0.5;
      prazeCore = {
        A: coreA,
        band: this._aseBand(coreA),
        owner: this.engine.i18n.t(enemy.spec.name || 'Prazer'),
        cracked: true,
        absorbed: false,
        taken: false,
      };
    }
    const corpseObj = {
      x: lx,
      z: lz,
      mesh: lootMesh,
      label: (fDef ? '[' + this.engine.i18n.t(fDef.short) + '] ' : '') + this.engine.i18n.t(enemy.spec.name) + ' 的尸体',
      isCorpse: true,
      lootInv,
      faction: enemy.spec.faction,
      grid: null,
      searched: true,
      prazeCore,
    };
    this.groundLoots.push(corpseObj);
    this.pois.push({ x: lx, z: lz, type: 'container', color: '#ff5555' });
  }
  // Moments / 其他阵营携带员死亡：核心掉在尸体旁，可被玩家或其他阵营再次拾取
  if (this.asce && (this.asce.momentCarrier === enemy || this.asce.carrierEnemy === enemy)) {
    this._dropMomentCarriedCore(enemy);
  }
}

  // 阵营方框：击杀/击倒提示里放在兵种名前面
  _factionChip(factionId) {
    const f = this.engine.content.get('factions', factionId);
    if (!f) return '';
    const color = f.css || '#ffffff';
    const label = this.engine.i18n.t(f.short);
    return `<span style="display:inline-flex;align-items:center;gap:4px;margin-right:5px;padding:1px 5px;border:1px solid ${color};border-radius:3px;background:rgba(0,0,0,.35);color:${color};font-size:9px;font-weight:700;letter-spacing:.5px;vertical-align:middle"><span style="display:inline-block;width:7px;height:7px;background:${color};box-shadow:0 0 4px ${color}"></span>${this._esc(label)}</span>`;
  }

_addKillFeed(enemy, dmg, dist) {
  const feed = document.getElementById('kill-feed');
  if (!feed) return;
  const spec = enemy && enemy.spec ? enemy.spec : { name: '', faction: 'unknown' };
  const el = document.createElement('div');
  el.style.cssText = 'background:rgba(0,0,0,0.68); padding:4px 10px; border-left:3px solid #ff5a5a; border-radius:4px; animation: slideIn 0.2s ease-out;';
  el.innerHTML = `击败 ${this._factionChip(spec.faction)}<b style="color:#ff8b7b">${this.engine.i18n.t(spec.name)}</b> <span style="color:#aaa;font-size:11px;">(${dist}m · 累计 ${Math.round(dmg)} 伤害)</span>`;
  feed.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transition = 'opacity 0.5s';
    setTimeout(() => el.remove(), 500);
  }, 3000);
  while (feed.children.length > 5) feed.removeChild(feed.firstChild);
}

  // ★ 击倒提示（与击杀区分颜色），并保证不会撑爆面板
  _addDownFeed(enemy, dmg, dist) {
    const feed = document.getElementById('kill-feed');
    if (!feed) return;
    const spec = enemy && enemy.spec ? enemy.spec : { name: '', faction: 'unknown' };
    const el = document.createElement('div');
    el.style.cssText = 'background:rgba(0,0,0,0.68); padding:4px 10px; border-left:3px solid #ffb74a; border-radius:4px; animation: slideIn 0.2s ease-out;';
    el.innerHTML = `击倒 ${this._factionChip(spec.faction)}<b style="color:#ffd08a">${this.engine.i18n.t(spec.name)}</b> <span style="color:#aaa;font-size:11px;">(${dist}m · 累计 ${Math.round(dmg)} 伤害)</span>`;
    feed.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.5s';
      setTimeout(() => el.remove(), 500);
    }, 3000);
    while (feed.children.length > 6) feed.removeChild(feed.firstChild);
  }

  // ★ AI 搜刮：从尸体/容器里换更好的枪、甲，并补同口径弹药
  _aiLoot(enemy, target, kind) {
    if (!enemy || !target) return;
    const playerInv = this.engine.app ? this.engine.app.inventory : null;
    const srcInv = kind === 'corpse' ? target.lootInv : playerInv;
    if (!srcInv) return;

    const candidates = [];
    if (kind === 'corpse') {
      for (const it of srcInv.items.values()) candidates.push(it);
    } else if (kind === 'container' && target.grid) {
      for (const uid of target.grid.items.keys()) {
        const it = srcInv.items.get(uid);
        if (it) candidates.push(it);
      }
    }
    if (candidates.length === 0) return;
    const getDef = (it) => srcInv.getDef(it);

    const stashOld = (uid) => {
      if (!uid) return;
      if (!enemy.lootInv.addToContainer('chest', uid).ok) {
        enemy.lootInv.addToContainer('bag', uid);
      }
    };

    // 从世界容器取物前，先从它自己的网格摘除，避免 containers.loot 指向别处时留下幽灵占格
    const prep = (uid) => {
      if (kind === 'container' && target.grid) {
        srcInv._vacate(target.grid, uid);
        if (srcInv.parentOf.get(uid) === 'c:loot') srcInv.parentOf.set(uid, null);
      }
    };

    // 1) 换更好的主武器
    const curVal = (enemy.weapon && enemy.weapon.def) ? (enemy.weapon.def.value || 0) : 0;
    let bestW = null, bestWv = curVal;
    for (const it of candidates) {
      if (it.table !== 'weapons') continue;
      if (it.damaged) continue;
      const def = getDef(it);
      if (!def) continue;
      const v = def.value || 0;
      if (v > bestWv * 1.15) { bestWv = v; bestW = it; }
    }
    if (bestW) {
      prep(bestW.uid);
      const r = srcInv.transferItem(enemy.lootInv, bestW.uid, 'eq:main');
      if (r.ok) {
        stashOld(r.swapped);
        const w = this._buildWeaponFromInventory(enemy.lootInv, 'main');
        if (w) {
          enemy.weapon = w;
          if (enemy.weapons) enemy.weapons.primary = w;
          enemy.currentSlot = 'primary';
          if (enemy._wUids) enemy._wUids.primary = enemy.lootInv.equipped.main;
          enemy.fireCd = 0.6;
        }
      }
    }

    // 2) 换更好的护甲
    const armorMap = {
      helmetShell: { eq: 'helmetShell', slot: 'shell' },
      helmetVisor: { eq: 'helmetVisor', slot: 'visor' },
      vestFiber: { eq: 'vestFiber', slot: 'fiber' },
      vestPlate: { eq: 'vestPlate', slot: 'plate' },
    };
    for (const table in armorMap) {
      const { eq, slot } = armorMap[table];
      const curLv = (enemy.armor && enemy.armor[slot]) ? (enemy.armor[slot].lv || 0) : 0;
      let bestA = null, bestLv = curLv;
      for (const it of candidates) {
        if (it.table !== table) continue;
        const def = getDef(it);
        if (!def || !def.armorLv || def.armorLv <= bestLv) continue;
        bestLv = def.armorLv; bestA = it;
      }
      if (bestA) {
        const def = getDef(bestA);
        const dur = bestA.dur !== undefined ? bestA.dur : (def.maxDur || 100);
        const max = def.maxDur || 100;
        prep(bestA.uid);
        const r = srcInv.transferItem(enemy.lootInv, bestA.uid, 'eq:' + eq);
        if (r.ok) {
          if (!enemy.armor) enemy.armor = {};
          enemy.armor[slot] = { lv: def.armorLv, dur, max };
          stashOld(r.swapped);
        }
      }
    }

    // 3) 补同口径弹药（转移到胸挂，重建武器会自动计入）
    if (enemy.weapon && enemy.weapon.def) {
      const cal = enemy.weapon.def.ammoType;
      for (const it of candidates) {
        if (it.table !== 'ammo') continue;
        const def = getDef(it);
        if (!def || def.caliber !== cal) continue;
        const qty = it.qty || 1;
        prep(it.uid);
        const r = srcInv.transferItem(enemy.lootInv, it.uid, 'chest');
        if (r.ok) {
          try {
            if (typeof enemy.weapon.reserve === 'number') enemy.weapon.reserve += qty;
          } catch (_) { /* getter-only reserve：胸挂弹药已自动计入 */ }
          break;
        }
      }
    }

    // 4) 顺手带走医疗物资（AI 目前不会主动使用，但会保留在尸体/背包里）
    for (const it of candidates) {
      if (it.table !== 'medical') continue;
      prep(it.uid);
      const r = srcInv.transferItem(enemy.lootInv, it.uid, 'bag');
      if (r.ok) break;
    }

    // 5) 补充投掷物：会扔雷的 AI 最多捡 2 枚，扔完还能从尸体/箱子里续上
    if (enemy.spec && enemy.spec.ai && (enemy.spec.ai.grenade || 0) > 0) {
      let nadesTaken = 0;
      for (const it of candidates) {
        if (nadesTaken >= 2) break;
        if (it.table !== 'nade') continue;
        if (!srcInv.items.has(it.uid)) continue;
        prep(it.uid);
        const r = srcInv.transferItem(enemy.lootInv, it.uid, 'chest');
        if (r.ok) { nadesTaken++; enemy._nadeCd = 0; enemy._nadeThink = 0; }
      }
    }

    // 如果玩家正开着这个容器的搜刮界面，刷新一下
    const bu = this.engine.app && this.engine.app.bagUI;
    if (bu && bu.open && bu._lootTarget === target) bu.refresh();
  }

 _playerDown(sourceEnt){
const p = this.player;
if (!p || !p.alive) return;
this._entityVoice(p, 'death', 0.1);
if (!sourceEnt) sourceEnt = p._lastDamageSource || this._lastDamageSource || null;
// 死亡时把真实生理状态也推到“死亡”，否则 HUD 仍会显示濒死/危殆，
// 并且状态条不会归零（这是旧版“假死”观感的根因之一）。
if (p.status) {
  p.status.blood = 0;
  p.status.updateOverallHealth();
}
p.isDownedState = true;
p._wasDowned = true;
if (this.actionProcess.isRunning()) {
  this.actionProcess.cancel('死亡', true);
}
if (this._searching) {
  this._closeSearch();
}
    // ★ 新增：退出战局时关闭 bagUI
if (this.engine.app && this.engine.app.bagUI && this.engine.app.bagUI.open) {
  this.engine.app.bagUI.close();
}
this._removeHeldThrowable();
this._clearThrowPreview();
this._closeNadeWheel(false);
// 死亡瞬间关闭技能屏幕特效，避免闭眼/回放时残留粉色/橙色滤镜
const _fxS = document.getElementById('fx-skill');
if (_fxS) { _fxS.style.opacity = '0'; _fxS.style.boxShadow = ''; }
const _fxL = document.getElementById('fx-skill-lines');
if (_fxL) _fxL.classList.remove('on');
p._controllingDrone = false;
p.exoVisor = false;
p.exoAutoFire = false;
const _exoOv = document.getElementById('exo-overlay');
if (_exoOv) _exoOv.style.display = 'none';
if (this._flashLight) this._flashLight.visible = false;
      if (this._flashLight2) this._flashLight2.visible = false;
if (this._laserBeam) this._laserBeam.visible = false;
      if (this._laserBeam2) this._laserBeam2.visible = false;
if (this._laserDot) this._laserDot.visible = false;
      if (this._laserDot2) this._laserDot2.visible = false;
if (p.mesh) p.mesh.visible = false;
const _hud = document.getElementById('hud');
if (_hud) _hud.classList.remove('drone-mode');
const _dh = document.getElementById('drone-hud');
if (_dh) _dh.classList.remove('on');
if (!p._downedLogged) {
  p._downedLogged = true;
  this.combatLog.push({
    type: 'downed',
    t: this.time,
    self: true,
  });
}
p.alive = false;
p.deadAt = this.time;
// ★ 不再自动播放回放：直接进入正常死亡闭眼；录像存入死亡记录，供"查看死亡回放"按钮使用
const kc = (sourceEnt && sourceEnt !== p && sourceEnt.spec) ? sourceEnt : null;
this._deathReplayFrames = null;
this._deathReplayKiller = null;
this._killcamKiller = null;
this._killcamUntil = 0;
const replayFrames = this._replayBuf.slice(-Math.round(12 * this._replayFps));
// 在录像末尾补一个“倒地”帧，让回放能看见自己中弹倒下，而不是最后还站着
if (replayFrames.length) {
  const last = replayFrames[replayFrames.length - 1];
  const fall = {
    t: last.t + 0.28,
    p: {
      x: last.p.x, y: last.p.y, z: last.p.z, angle: last.p.angle,
      alive: false, downed: true,
      hp: last.p.hp, blood: last.p.blood,
      effects: Array.isArray(last.p.effects) ? last.p.effects.slice() : [],
    },
    enemies: last.enemies.map(e => ({ ...e })),
  };
  replayFrames.push(fall);
}
const killerIdx = kc ? this.enemies.indexOf(kc) : -1;
this._deathRecord = {
  killerName: kc && kc.spec ? this.engine.i18n.t(kc.spec.name) : '未知',
  killerIdx,
  frames: replayFrames.length >= 2 ? replayFrames : [],
  shots: this._replayShots.slice(-120),
  fx: this._replayFx.slice(-160),
  time: this.time,
  killerFaction: kc && kc.spec ? kc.spec.faction : '',
};
// ★ 死亡事件（此前只有 downed，没有 death）
this.combatLog.push({
  type: 'death', t: this.time,
  killer: kc && kc.spec ? this.engine.i18n.t(kc.spec.name) : '未知',
  killedBy: kc && kc.spec ? (kc.spec.faction || '') : '',
  killerFaction: kc && kc.spec ? kc.spec.faction : '',
});
p.deathStartedAt = this.time;
p._deathShaken = false;
p.deathRollOffset = (Math.random() * 2 - 1) * 0.10; // 极轻随机侧偏，主姿态是后仰
this._processModeHook('onPlayerDowned');

// ★ 死亡视觉：pitch 归零，从水平开始后仰
const ctl = this.engine.cameraCtl;
ctl.pitch = 0;
ctl.shake(0.9, 0.18);
ctl.setHurtOffset(0, 0);
ctl.setBob(0, 0);

// ★ 确保眼皮图层存在；直接闭眼
this._ensureEyelids();

setTimeout(() => {
  this._end(false);
}, 2000);
}

  _showKillcamLabel(killer) {
    let el = document.getElementById('killcam-label');
    if (!el) {
      el = document.createElement('div');
      el.id = 'killcam-label';
      el.style.cssText = 'position:absolute;left:50%;top:9%;transform:translateX(-50%);z-index:70;padding:6px 18px;background:rgba(0,0,0,.62);border:1px solid rgba(255,90,90,.6);border-radius:6px;color:#ff9b8b;font-size:13px;letter-spacing:2px;pointer-events:none;font-weight:700';
      const gs = document.getElementById('game-screen');
      if (gs) gs.appendChild(el); else document.body.appendChild(el);
    }
    const name = killer && killer.spec ? this.engine.i18n.t(killer.spec.name) : '敌人';
    el.textContent = '死亡回放 · ' + name + ' 视角';
    el.style.display = 'block';
  }

  _hideKillcamLabel() {
    const el = document.getElementById('killcam-label');
    if (el) el.style.display = 'none';
  }

// ★ 眼皮图层：上下两片黑色幕布，自注入 DOM
_ensureEyelids() {
  if (document.getElementById('eyelid-top')) return;

  if (!document.getElementById('eyelid-css')) {
  const css = document.createElement('style');
  css.id = 'eyelid-css';
  css.textContent = `
    #eyelid-top, #eyelid-bottom {
      position: fixed; left: 0; right: 0;
      background: #000;
      pointer-events: none;
      z-index: 350;
      will-change: transform;
    }
    #eyelid-top {
      top: 0;
      height: 60%;
      border-radius: 0 0 20% 20% / 0 0 10% 10%;
      transform: translateY(-100%);
    }
    #eyelid-bottom {
      bottom: 0;
      height: 60%;
      border-radius: 20% 20% 0 0 / 10% 10% 0 0;
      transform: translateY(100%);
    }
  `;
  document.head.appendChild(css);
}

  const top = document.createElement('div');
  top.id = 'eyelid-top';
  document.body.appendChild(top);
  const bottom = document.createElement('div');
  bottom.id = 'eyelid-bottom';
  document.body.appendChild(bottom);
}

// t = 0 完全睁开，t = 1 完全闭合
// smoothstep 曲线 + 弧形眼皮，视觉更柔和
_updateEyelids(t) {
  const top = document.getElementById('eyelid-top');
  const bottom = document.getElementById('eyelid-bottom');
  if (!top || !bottom) return;
  const p = Math.max(0, Math.min(1, t));
  const ease = p * p * (3 - 2 * p); // smoothstep：首尾柔和，中段加速
  top.style.transform = `translateY(${-100 + 100 * ease}%)`;
  bottom.style.transform = `translateY(${100 - 100 * ease}%)`;
}

// 结算前收起眼皮（带 0.15 秒淡出）
_clearEyelids() {
  const top = document.getElementById('eyelid-top');
  const bottom = document.getElementById('eyelid-bottom');
  if (!top || !bottom) return;
  top.style.transition = 'transform 0.15s ease-out';
  bottom.style.transition = 'transform 0.15s ease-out';
  top.style.transform = 'translateY(-100%)';
  bottom.style.transform = 'translateY(100%)';
  setTimeout(() => {
    if (top) top.style.transition = 'none';
    if (bottom) bottom.style.transition = 'none';
  }, 200);
}

  // ★ 统一清空全屏表现层。
  //   死亡时 _updateDeathCamera 会把 fx-filter 写成暗红蒙版、把眼皮合上；
  //   回放/重开/退出时必须一次性复位，否则回放会带着“自己重伤”的 HUD 蒙版。
  _resetScreenFx() {
    this._clearEyelids();
    const filterEl = document.getElementById('fx-filter');
    if (filterEl) {
      filterEl.style.background = '';
      filterEl.style.opacity = '';
      filterEl.style.backdropFilter = '';
    }
    const vignEl = document.getElementById('fx-vignette');
    if (vignEl) vignEl.style.opacity = '0';
    const couplingEl = document.getElementById('fx-coupling');
    if (couplingEl) {
      couplingEl.style.boxShadow = 'none';
      couplingEl.style.opacity = '';
    }
    const hitEl = document.getElementById('fx-hit-flash');
    if (hitEl) {
      hitEl.style.opacity = '0';
      hitEl.style.background = '';
    }
    const skillEl = document.getElementById('fx-skill');
    if (skillEl) {
      skillEl.style.opacity = '0';
      skillEl.style.boxShadow = '';
      skillEl.style.background = '';
    }
    const linesEl = document.getElementById('fx-skill-lines');
    if (linesEl) linesEl.classList.remove('on', 'fast');
    const blindEl = document.getElementById('blind-overlay');
    if (blindEl) blindEl.style.opacity = '0';
    const dazzleEl = document.getElementById('dazzle-overlay');
    if (dazzleEl) { dazzleEl.classList.remove('hands'); dazzleEl.style.opacity = '0'; }
    const hazardEl = document.getElementById('hazard-overlay');
    if (hazardEl) { hazardEl.className = ''; hazardEl.style.opacity = '0'; }
    const flashEl = document.getElementById('flash-overlay');
    if (flashEl) flashEl.style.opacity = '0';
    const droneEl = document.getElementById('drone-interference');
    if (droneEl) {
      droneEl.classList.remove('on');
      droneEl.style.opacity = '0';
    }
    this._droneFeedGlitch = 0;
    const staticEl = document.getElementById('drone-static');
    if (staticEl) staticEl.style.opacity = '0';
    document.getElementById('action-progress')?.classList.remove('on');
    document.getElementById('extract-progress')?.classList.remove('on');
    const dmgCanvas = document.getElementById('dmg-indicator');
    if (dmgCanvas) {
      const ctx = dmgCanvas.getContext && dmgCanvas.getContext('2d');
      if (ctx) ctx.clearRect(0, 0, dmgCanvas.width, dmgCanvas.height);
    }
    const hitMarker = document.getElementById('hit-marker');
    if (hitMarker) hitMarker.style.opacity = '0';
  }

// ★ 死亡相机每帧驱动：快速后仰倒地 + 撞击震屏 + 闭眼
_updateDeathCamera(dt) {
  const p = this.player;
  if (!p || p.alive) return;
  if (p.deathStartedAt === undefined && !this._killcamKiller && !this._deathReplayFrames) return;

  // ★ 录像式死亡回放：按击杀者最近约 3 秒的录像插值播放
  if (this._deathReplayFrames && this.time < this._deathReplayUntil) {
    const frames = this._deathReplayFrames;
    if (frames.length >= 2) {
      const f = Math.max(0, (this.time - this._deathReplayStart) / 0.08);
      const i0 = Math.max(0, Math.min(frames.length - 2, Math.floor(f)));
      const i1 = Math.min(frames.length - 1, i0 + 1);
      const a = Math.max(0, Math.min(1, f - i0));
      const A = frames[i0], B = frames[i1];
      const cam = this.engine.renderer.camera;
      cam.position.set(
        A.x + (B.x - A.x) * a,
        A.y + (B.y - A.y) * a,
        A.z + (B.z - A.z) * a
      );
      cam.lookAt(
        A.ax + (B.ax - A.ax) * a,
        A.ay + (B.ay - A.ay) * a,
        A.az + (B.az - A.az) * a
      );
      this._updateEyelids(0);
      this._showKillcamLabel(this._deathReplayKiller);
      return;
    }
  }
  if (this._deathReplayFrames) {
    this._deathReplayFrames = null;
    this._deathReplayKiller = null;
    this._hideKillcamLabel();
    p.deathStartedAt = this.time;
  }

  // ★ 回退：击杀者实时 POV
  const kc = this._killcamKiller;
  if (kc && this.time < this._killcamUntil) {
    const cam = this.engine.renderer.camera;
    const eyeY = kc.body.position.y + (kc.body.halfH || 1.2) * 0.75;
    cam.position.set(kc.body.position.x, eyeY, kc.body.position.z);
    cam.lookAt(p.body.position.x, p.body.position.y + 0.15, p.body.position.z);
    this._updateEyelids(0);
    this._showKillcamLabel(kc);
    return;
  }
  if (kc) {
    this._killcamKiller = null;
    this._hideKillcamLabel();
    p.deathStartedAt = this.time; // 回放结束，开始正常倒地/闭眼
  }

  const elapsed = this.time - p.deathStartedAt;
  // 倒地阶段 0.45 秒完成（快，不做华尔兹）
  const t = Math.min(1, elapsed / 0.45);
  const et = 1 - Math.pow(1 - t, 2); // ease-out 二次：起步快、收尾稳

  const ctl = this.engine.cameraCtl;
  const footY = p.body.position.y - p.body.halfH;

  // 相机高度：站立 1.55 → 躺地 0.22
  const camY = footY + 1.55 * (1 - et) + 0.22 * et;
  ctl.follow(p.body.position.x, Math.max(footY + 0.22, camY), p.body.position.z);

  // 后仰姿态：pitch 0 → +1.25 rad（约 72°，仰面朝天）
  // 极轻侧偏保留人体不完美的观感
  const roll = (p.deathRollOffset || 0) * et;
  ctl.setDeathPose(roll, 0, 1.25 * et);

  // 死亡期间禁用 bob/hurt 累积
  ctl.setBob(0, 0);
  ctl.setHurtOffset(0, 0);

  // 撞击地面瞬间（倒地进度 30%~50% 区间）震屏一次
  if (t > 0.30 && !p._deathShaken) {
    p._deathShaken = true;
    ctl.shake(0.9, 0.18);
  }

  // FOV 收窄（晕眩、失血）
  const cam = this.engine.renderer.camera;
  const targetFov = 60 - et * 8;
  const fovDiff = targetFov - cam.fov;
  if (Math.abs(fovDiff) > 0.05) {
    cam.fov += fovDiff * Math.min(1, dt * 14);
    cam.updateProjectionMatrix();
  }

  // 边缘红雾加深
  const vignEl = document.getElementById('fx-vignette');
  if (vignEl) vignEl.style.opacity = String(Math.min(1, 0.30 + et * 0.65));
  const filterEl = document.getElementById('fx-filter');
  if (filterEl) {
    filterEl.style.background = `radial-gradient(ellipse at center, rgba(0,0,0,${et * 0.55}) 25%, rgba(60,0,0,${et * 0.85}) 100%)`;
  }

  // 闭眼：倒地后 0.40s 开始，再 0.50s 完全合上（合计约 0.9s 全黑）
  const eyeT = Math.max(0, Math.min(1, (elapsed - 0.40) / 0.50));
  this._updateEyelids(eyeT);
}

  // 回放里的第一人称枪模（替代敌人身上的黑色枪管方块）
  _buildReplayGun(killer){
    const cam = this.engine.renderer.camera;
    if (this._replayGun) {
      cam.remove(this._replayGun);
      this._replayGun.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
      this._replayGun = null;
      this._replayMuzzle = null;
    }
    if (!killer) return;
    const g = new THREE.Group();
    const gunColor = (killer && killer.weapon && killer.weapon.def && killer.weapon.def.color) || 0x2b3542;
    const bodyMat = new THREE.MeshStandardMaterial({ color: gunColor, metalness: 0.55, roughness: 0.45 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x15181d, metalness: 0.4, roughness: 0.6 });
    const handMat = new THREE.MeshStandardMaterial({ color: 0xd9a77a, roughness: 0.7 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.11, 0.62), bodyMat);
    body.position.z = -0.26;
    g.add(body);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.42, 8), darkMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.03, -0.68);
    g.add(barrel);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.19, 0.10), darkMat);
    grip.position.set(0, -0.13, 0.03);
    grip.rotation.x = -0.22;
    g.add(grip);
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.09, 0.22), bodyMat);
    stock.position.set(0, -0.01, 0.14);
    g.add(stock);
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.10, 0.14), handMat);
    hand.position.set(0, -0.11, 0.04);
    g.add(hand);
    const muzzle = new THREE.Mesh(
      new THREE.SphereGeometry(0.045, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0xffe0a0, transparent: true, opacity: 0.95 })
    );
    muzzle.position.set(0, 0.03, -0.9);
    muzzle.visible = false;
    g.add(muzzle);
    g.position.set(0.24, -0.20, -0.38);
    cam.add(g);
    this._replayGun = g;
    this._replayMuzzle = muzzle;
  }

  // ===================== 死亡回放（整场快照重建） =====================
  _startReplay(frames, killerName, shots, killerIdx, fxEvents){
    if (!frames || frames.length < 2) return false;
    if (this._nadeWheelOpen) this._closeNadeWheel(false);
    if (document.pointerLockElement) document.exitPointerLock();
    this._hideKillcamLabel();
    // ★ 关键：死亡时残留的眼皮、暗红蒙版、受击闪光、技能滤镜必须先清掉
    this._resetScreenFx();
    this._replayFrames = frames;
    this._replayName = killerName || '敌人';
    this._replayShots = (shots || []).slice();
    this._replayFxEvents = (fxEvents || []).slice();
    this._replayKillerIdx = (killerIdx !== undefined && killerIdx !== null) ? killerIdx : -1;
    this._replayT = 0;
    this._replayDur = Math.min(12, (frames.length - 1) / (this._replayFps || 10));
    this._replayStartT = frames[0].t;
    this._replayShotCursor = 0;
    this._replayFxCursor = 0;
    this._replayRecoil = 0;
    this._replayLastHp = null;
    this._replayDmgTimer = null;
    this.lastHitTime = -10;
    this._replayKillerFaction = '';
    const killerEnt = this._replayKillerIdx >= 0 ? this.enemies[this._replayKillerIdx] : null;
    if (killerEnt && killerEnt.spec) this._replayKillerFaction = killerEnt.spec.faction || '';
    this.replayMode = true;
    this.running = true;
    this.paused = false;
    // ★ 回放里不能出现战术聊天/队内建议标记：它们属于当前战局 UI，不是死亡记录
    this._squadOrder = null;
    this._clearSquadMarkers();
    const _chatEl = document.getElementById('squad-chat');
    if (_chatEl) _chatEl.style.display = 'none';
    const _exoOvEl = document.getElementById('exo-overlay');
    if (_exoOvEl) _exoOvEl.style.display = 'none';
    if (this._flashLight) this._flashLight.visible = false;
      if (this._flashLight2) this._flashLight2.visible = false;
    if (this._laserBeam) this._laserBeam.visible = false;
      if (this._laserBeam2) this._laserBeam2.visible = false;
    if (this._laserDot) this._laserDot.visible = false;
      if (this._laserDot2) this._laserDot2.visible = false;
    // 回放时把玩家实体显示出来：击杀者视角必须能看见“我”
    if (this.player && this.player.mesh) this.player.mesh.visible = true;
    this._removeHeldThrowable();
    this._closeNadeWheel(false);
    // 第一人称枪模挂在相机上，回放必须隐藏，否则画面里会飘着一把枪
    if (this.player && this.player.weaponGroup) {
      this._replayWeaponVisible = this.player.weaponGroup.visible;
      this.player.weaponGroup.visible = false;
    }
    this._buildReplayGun(killerEnt);
    // 击杀者本体在回放里隐藏，否则第一人称视角会看到自己的头/枪管黑块
    this._replayHiddenKiller = killerEnt || null;
    this._replayKillerWasVisible = killerEnt && killerEnt.mesh ? killerEnt.mesh.visible : true;
    if (killerEnt && killerEnt.mesh) killerEnt.mesh.visible = false;
    const hud = document.getElementById('hud');
    if (hud) {
      hud.style.visibility = '';
      hud.classList.add('replay-hud');
    }
    const mobCtl = document.getElementById('mobile-controls');
    if (mobCtl) mobCtl.style.display = 'none';
    const pauseBtn = document.getElementById('pause-btn');
    if (pauseBtn) pauseBtn.style.display = 'none';
    const ch = document.getElementById('crosshair');
    if (ch) ch.style.display = '';
    const vig = document.getElementById('fx-vignette');
    if (vig) vig.style.opacity = '0';
    const hf = document.getElementById('fx-hit-flash');
    if (hf) hf.style.opacity = '0';
    const hm = document.getElementById('hit-marker');
    if (hm) hm.style.opacity = '0';
    this._showReplayBar(this._replayName);
    return true;
  }

  _lerp(a, b, t) { return a + (b - a) * t; }

  _applyReplayFrame(A, B, a){
    const p = this.player;
    if (!p) return;
    // 玩家实体
    if (p.mesh) {
      p.mesh.visible = true;
      p.mesh.position.set(
        this._lerp(A.p.x, B.p.x, a),
        this._lerp(A.p.y, B.p.y, a) - (p.body.halfH || 0.9),
        this._lerp(A.p.z, B.p.z, a)
      );
      p.mesh.rotation.y = Math.PI - this._lerp(A.p.angle, B.p.angle, a);
      p.mesh.rotation.z = (A.p.downed || B.p.downed) ? Math.PI / 2 : 0;
    }
    // 所有敌人
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      const sa = A.enemies[i];
      const sb = B.enemies[i];
      if (!e.mesh || !sa || !sb) continue;
      e.mesh.visible = !!(sa.alive || sb.alive || sa.downed || sb.downed);
      if (!e.mesh.visible) continue;
      e.mesh.position.set(
        this._lerp(sa.x, sb.x, a),
        this._lerp(sa.y, sb.y, a) - (e.body.halfH || 1.2),
        this._lerp(sa.z, sb.z, a)
      );
      e.mesh.rotation.y = Math.PI / 2 - this._lerp(sa.angle, sb.angle, a);
      e.mesh.rotation.z = (sa.downed || sb.downed) ? Math.PI / 2 : 0;
    }
    // 击杀者本体不显示，画面由第一人称枪模代替
    if (this._replayHiddenKiller && this._replayHiddenKiller.mesh) {
      this._replayHiddenKiller.mesh.visible = false;
    }
    this._applyReplayEffects(A, B, a);
  }

  // 状态 → 角色身上的发光颜色。以后新增持续效果时，在这里补一条即可；
  // 即使不补，也会以默认红色显示，并且头顶状态图标仍然自动出现。
  _replayEffectTint(ids){
    if (!ids || !ids.length) return null;
    const has = (id) => ids.indexOf(id) >= 0;
    if (has('blind')) return { color: 0xffffff, intensity: 0.62 };
    if (has('stun')) return { color: 0x9f8cff, intensity: 0.52 };
    if (has('burning')) return { color: 0xff6a2a, intensity: 0.55 };
    if (has('bleeding') || has('hypovolemia') || has('fracture') || has('pain')) {
      return { color: 0x9a2020, intensity: 0.30 };
    }
    if (has('fiber_acute') || has('fiber_chronic')) return { color: 0x9a6a20, intensity: 0.28 };
    return { color: 0x6a5a8a, intensity: 0.22 };
  }

  _setReplayTint(mesh, ids){
    if (!mesh) return;
    const tint = this._replayEffectTint(ids);
    mesh.traverse((o) => {
      if (!o.isMesh || !o.material || !o.material.emissive) return;
      if (tint) {
        o.material.emissive.setHex(tint.color);
        o.material.emissiveIntensity = tint.intensity;
      } else {
        o.material.emissive.setHex(0x000000);
        o.material.emissiveIntensity = 0;
      }
    });
  }

  // 状态图标纹理按 effectId 缓存，避免每次回放重复建 canvas
  _replayBadgeTexture(effectId){
    if (this._replayBadgeTextures.has(effectId)) return this._replayBadgeTextures.get(effectId);
    const def = this.engine.content.get('effects', effectId) || {};
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, 64, 64);
      ctx.beginPath();
      ctx.arc(32, 32, 27, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(8,14,22,.82)';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = def.positive ? 'rgba(110,224,122,.9)' : 'rgba(255,139,106,.9)';
      ctx.stroke();
      ctx.font = '34px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(def.icon || '●', 32, 34);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    this._replayBadgeTextures.set(effectId, tex);
    return tex;
  }

  _updateReplayBadges(A, B, a){
    if (!this._replayBadges) this._replayBadges = new Map();
    const entries = [];
    const pSnapA = A && A.p ? A.p : null;
    const pSnapB = B && B.p ? B.p : null;
    if (pSnapA && pSnapB) {
      entries.push({
        key: '__player',
        effects: (pSnapB.effects || pSnapA.effects || []).slice(0, 4),
        x: this._lerp(pSnapA.x, pSnapB.x, a),
        y: this._lerp(pSnapA.y, pSnapB.y, a) + 1.55,
        z: this._lerp(pSnapA.z, pSnapB.z, a),
        visible: !!(pSnapA.alive || pSnapB.alive || pSnapA.downed || pSnapB.downed),
      });
    }
    for (let i = 0; i < this.enemies.length; i++) {
      // 击杀者就是回放摄像机本人，头顶图标会贴在相机上，跳过
      if (i === this._replayKillerIdx) continue;
      const sa = A && A.enemies ? A.enemies[i] : null;
      const sb = B && B.enemies ? B.enemies[i] : null;
      if (!sa || !sb) continue;
      entries.push({
        key: 'e' + i,
        effects: (sb.effects || sa.effects || []).slice(0, 4),
        x: this._lerp(sa.x, sb.x, a),
        y: this._lerp(sa.y, sb.y, a) + 1.35,
        z: this._lerp(sa.z, sb.z, a),
        visible: !!(sa.alive || sb.alive || sa.downed || sb.downed),
      });
    }

    const seen = new Set();
    for (const en of entries) {
      seen.add(en.key);
      let list = this._replayBadges.get(en.key);
      if (!list) { list = []; this._replayBadges.set(en.key, list); }
      for (let j = 0; j < list.length; j++) list[j].visible = false;
      if (!en.visible) continue;
      for (let j = 0; j < en.effects.length; j++) {
        const id = en.effects[j];
        let sprite = list[j];
        if (!sprite) {
          sprite = new THREE.Sprite(new THREE.SpriteMaterial({
            transparent: true, depthTest: false, depthWrite: false,
          }));
          sprite.scale.set(0.58, 0.58, 1);
          sprite.renderOrder = 999;
          this.engine.renderer.scene.add(sprite);
          list[j] = sprite;
        }
        if (sprite.userData.effectId !== id) {
          sprite.userData.effectId = id;
          sprite.material.map = this._replayBadgeTexture(id);
          sprite.material.needsUpdate = true;
        }
        sprite.visible = true;
        const off = (j - (en.effects.length - 1) / 2) * 0.52;
        sprite.position.set(en.x + off, en.y, en.z);
      }
    }
    for (const [key, list] of this._replayBadges) {
      if (seen.has(key)) continue;
      for (const s of list) s.visible = false;
    }
  }

  _applyReplayEffects(A, B, a){
    const pA = A && A.p ? A.p : null;
    const pB = B && B.p ? B.p : null;
    if (pA && pB) this._setReplayTint(this.player && this.player.mesh, pB.effects || pA.effects);
    for (let i = 0; i < this.enemies.length; i++) {
      const sa = A && A.enemies ? A.enemies[i] : null;
      const sb = B && B.enemies ? B.enemies[i] : null;
      if (!sa || !sb) continue;
      this._setReplayTint(this.enemies[i].mesh, sb.effects || sa.effects);
    }
    this._updateReplayBadges(A, B, a);
  }

  _clearReplayBadges(){
    if (!this._replayBadges) return;
    for (const list of this._replayBadges.values()) {
      for (const s of list) {
        this.engine.renderer.scene.remove(s);
        if (s.material) s.material.dispose();
      }
    }
    this._replayBadges.clear();
  }

  _updateReplay(dt){
    this._replayT += dt;
    const frames = this._replayFrames || [];
    if (!frames.length || this._replayT >= this._replayDur) { this._endReplay(); return; }
    const fps = this._replayFps || 10;
    const f = this._replayT * fps;
    const i0 = Math.max(0, Math.min(frames.length - 2, Math.floor(f)));
    const i1 = Math.min(frames.length - 1, i0 + 1);
    const a = Math.max(0, Math.min(1, f - i0));
    const A = frames[i0], B = frames[i1];

    this._applyReplayFrame(A, B, a);

    // 击杀者第一人称视角；没有击杀者（爆炸/坠落）时用玩家侧后方俯视
    const cam = this.engine.renderer.camera;
    const ki = this._replayKillerIdx;
    const kSnapA = ki >= 0 ? A.enemies[ki] : null;
    const kSnapB = ki >= 0 ? B.enemies[ki] : null;
    const pSnap = {
      x: this._lerp(A.p.x, B.p.x, a),
      y: this._lerp(A.p.y, B.p.y, a),
      z: this._lerp(A.p.z, B.p.z, a),
    };
    // 注意：引擎主循环随后会调用 cameraCtl.update()，
    // 所以这里要写 cameraCtl 的 target/yaw/pitch，而不是直接摆相机。
    const ctl = this.engine.cameraCtl;
    let cx, cy, cz, tx, ty, tz;
    if (kSnapA && kSnapB) {
      cx = this._lerp(kSnapA.x, kSnapB.x, a);
      cy = this._lerp(kSnapA.eye, kSnapB.eye, a);
      cz = this._lerp(kSnapA.z, kSnapB.z, a);
      // 用录制时的实际瞄准点，而不是强制 lookAt 玩家，避免“自动锁头”感
      if (kSnapA.aimX !== undefined && kSnapB.aimX !== undefined) {
        tx = this._lerp(kSnapA.aimX, kSnapB.aimX, a);
        ty = this._lerp(kSnapA.aimY, kSnapB.aimY, a);
        tz = this._lerp(kSnapA.aimZ, kSnapB.aimZ, a);
      } else {
        tx = pSnap.x; ty = pSnap.y + 0.55; tz = pSnap.z;
      }
    } else {
      const ang = Math.atan2(pSnap.z - (kSnapA ? kSnapA.z : pSnap.z), pSnap.x - (kSnapA ? kSnapA.x : pSnap.x));
      cx = pSnap.x + Math.cos(ang + Math.PI) * 6;
      cy = pSnap.y + 4.2;
      cz = pSnap.z + Math.sin(ang + Math.PI) * 6;
      tx = pSnap.x; ty = pSnap.y + 0.8; tz = pSnap.z;
    }
    ctl.target.x = cx; ctl.target.y = cy; ctl.target.z = cz;
    const dx = tx - cx, dy = ty - cy, dz = tz - cz;
    const len = Math.hypot(dx, dy, dz) || 1;
    ctl.pitch = Math.asin(Math.max(-1, Math.min(1, dy / len)));
    ctl.yaw = Math.atan2(dx, -dz);
    // 呼吸/瞄准微晃，避免回放像固定机位
    if (kSnapA && kSnapB) {
      ctl.yaw += Math.sin(this._replayT * 1.9) * 0.0022;
      ctl.pitch += Math.cos(this._replayT * 1.35) * 0.0016;
      if (this._replayRecoil > 0.0005) {
        ctl.pitch += this._replayRecoil * 0.7;
        this._replayRecoil *= Math.exp(-dt * 11);
      }
    }
    ctl.deathRoll = 0;
    ctl.deathDrop = 0;
    ctl.deathPitchOffset = 0;
    ctl.setBob(0, 0);
    ctl.setHurtOffset(0, 0);
    cam.fov = 68;
    cam.updateProjectionMatrix();
    this._updateReplayHUD(A, B, a);
    this._applyReplayScreenFx(A, B, a);

    // 回放这段时间内发生的射击：补上曳光弹
    const nowWorldT = this._replayStartT + this._replayT;
    while (this._replayShotCursor < this._replayShots.length &&
           this._replayShots[this._replayShotCursor].t <= nowWorldT) {
      const s = this._replayShots[this._replayShotCursor++];
      const age = nowWorldT - s.t;
      if (age >= 0 && age < 0.25) {
        // 用当前帧的敌人位置重建弹道起点，避免快照/现实坐标错位导致曳光弹偏移
        const eA = A.enemies[s.idx], eB = B.enemies[s.idx];
        let sx = s.x, sy = s.y, sz = s.z;
        if (eA && eB) {
          sx = this._lerp(eA.x, eB.x, a);
          sy = this._lerp(eA.eye, eB.eye, a);
          sz = this._lerp(eA.z, eB.z, a);
        }
        const ex = sx + (s.dx || 0) * (s.dist || 20);
        const ey = sy + (s.dy || 0) * (s.dist || 20);
        const ez = sz + (s.dz || 0) * (s.dist || 20);
        this._spawnTracer(sx, sy, sz, ex, ey, ez, s.idx === ki ? 0xffd08a : 0xff8b7b);
        if (s.idx === ki) {
          this._replayRecoil = Math.min(0.08, this._replayRecoil + 0.035);
          if (this._replayMuzzle) {
            this._replayMuzzle.visible = true;
            setTimeout(() => { if (this._replayMuzzle) this._replayMuzzle.visible = false; }, 55);
          }
          if (s.hitPlayer) this._replayShowHit();
        }
      }
    }

    // 回放这段时间内的瞬时表现：爆炸、闪光球、屏幕闪白
    const fxEvents = this._replayFxEvents || [];
    while (this._replayFxCursor < fxEvents.length &&
           fxEvents[this._replayFxCursor].t <= nowWorldT) {
      this._playReplayFxEvent(fxEvents[this._replayFxCursor++], nowWorldT);
    }

    if (this._replayGun) {
      this._replayGun.position.z = -0.38 + this._replayRecoil * 1.8;
      this._replayGun.rotation.x = this._replayRecoil * 2.2;
    }
    this._updateTracers(dt);

    // 进度条
    const fill = document.getElementById('replay-progress-fill');
    if (fill) fill.style.width = Math.min(100, (this._replayT / this._replayDur) * 100) + '%';
    const timeEl = document.getElementById('replay-time');
    if (timeEl) timeEl.textContent = this._replayT.toFixed(1) + 's / ' + this._replayDur.toFixed(1) + 's';
  }

  _replayShowHit(){
    this._hitMarker(false);
  }

  _updateReplayHUD(A, B, a){
    const ki = this._replayKillerIdx;
    // 没有击杀者（爆炸/坠落/环境死亡）：不要沿用玩家倒地时的濒死 HUD，
    // 清成中性状态，避免回放里还挂着“我”的重伤面板。
    if (ki < 0 || !A.enemies[ki] || !B.enemies[ki]) {
      const nameEl = document.getElementById('player-name');
      if (nameEl) nameEl.textContent = '死亡回放';
      const tagEl = document.getElementById('player-tag');
      if (tagEl) { tagEl.textContent = '无击杀者'; tagEl.style.color = 'var(--dim)'; }
      const hpBar = document.getElementById('hp-bar');
      if (hpBar) { hpBar.style.width = '0%'; hpBar.style.background = '#666'; }
      const hpTxt = document.getElementById('hp-text');
      if (hpTxt) hpTxt.textContent = '—';
      const stam = document.getElementById('stamina-bar');
      if (stam) stam.style.width = '0%';
      const statusBar = document.getElementById('status-bar');
      if (statusBar) statusBar.innerHTML = '';
      const weaponName = document.getElementById('weapon-name');
      if (weaponName) weaponName.textContent = '—';
      const magEl = document.getElementById('ammo-mag');
      if (magEl) magEl.textContent = '0';
      const resEl = document.getElementById('ammo-reserve');
      if (resEl) resEl.textContent = '0';
      const cpRow = document.getElementById('cp-row');
      if (cpRow) cpRow.style.display = 'none';
      const weightRow = document.getElementById('weight-row');
      if (weightRow) weightRow.style.display = 'none';
      const effBar = document.getElementById('effect-bar');
      if (effBar) { effBar.innerHTML = ''; effBar.style.display = 'none'; }
      const cells = document.querySelectorAll('#armor-row .armor-cell');
      for (let i = 0; i < cells.length; i++) {
        const bar = cells[i].querySelector('.armor-bar > i');
        if (bar) bar.style.width = '0%';
        const lv = cells[i].querySelector('.armor-lv');
        if (lv) lv.textContent = '—';
        cells[i].classList.add('empty');
      }
      return;
    }
    const sa = A.enemies[ki], sb = B.enemies[ki];
    const hp = this._lerp(sa.hp || 0, sb.hp || 0, a);
    const blood = this._lerp(sa.blood || 0, sb.blood || 0, a);

    // 直接复用玩家 HUD：左下角色面板 + 右下武器面板 + 状态栏 + 准星
    const nameEl = document.getElementById('player-name');
    if (nameEl) nameEl.textContent = this._replayName || '敌人';
    const tagEl = document.getElementById('player-tag');
    if (tagEl) {
      const f = this.engine.content.get('factions', this._replayKillerFaction);
      tagEl.textContent = f ? this.engine.i18n.t(f.short) : '未知阵营';
      tagEl.style.color = (f && f.css) || 'var(--accent)';
    }
    const hpBar = document.getElementById('hp-bar');
    const hpTxt = document.getElementById('hp-text');
    if (hpBar) {
      hpBar.style.width = Math.max(0, Math.min(100, hp)) + '%';
      hpBar.style.background = hp > 60 ? '#5fd47a' : (hp > 30 ? '#ffd93d' : '#ff6a6a');
    }
    if (hpTxt) hpTxt.textContent = Math.round(hp) + '%';
    const stam = document.getElementById('stamina-bar');
    if (stam) stam.style.width = '100%';
    const cpRow = document.getElementById('cp-row');
    if (cpRow) cpRow.style.display = 'none';
    const weightRow = document.getElementById('weight-row');
    if (weightRow) weightRow.style.display = 'none';
    const effBar = document.getElementById('effect-bar');
    if (effBar) { effBar.innerHTML = ''; effBar.style.display = 'none'; }

    // 与 _renderArmor 同款的四格护甲条
    const slots = ['shell', 'visor', 'fiber', 'plate'];
    const cells = document.querySelectorAll('#armor-row .armor-cell');
    for (let i = 0; i < cells.length && i < slots.length; i++) {
      const cell = cells[i];
      const aArm = (sb.armor && sb.armor[slots[i]]) || { lv: 0, dur: 0 };
      const bar = cell.querySelector('.armor-bar > i');
      const lv = cell.querySelector('.armor-lv');
      const pct = aArm.lv > 0 ? Math.max(0, Math.min(100, aArm.dur)) : 0;
      if (bar) bar.style.width = pct + '%';
      if (lv) lv.textContent = aArm.lv > 0 ? ('Lv' + aArm.lv) : '—';
      cell.classList.toggle('empty', !(aArm.lv > 0));
    }

    const wEl = document.getElementById('weapon-name');
    if (wEl) wEl.textContent = sb.weapon || '—';
    const magEl = document.getElementById('ammo-mag');
    const resEl = document.getElementById('ammo-reserve');
    const nextEl = document.getElementById('next-ammo');
    if (magEl) magEl.textContent = String(sb.mag || 0);
    if (resEl) resEl.textContent = String(sb.reserve || 0);
    if (nextEl) nextEl.textContent = '';
    const sparesEl = document.getElementById('ammo-spares');
    if (sparesEl) sparesEl.textContent = '';
    const carryVal = document.getElementById('carry-value');
    if (carryVal) carryVal.textContent = '—';
    const fm = document.getElementById('fire-mode-btn');
    if (fm) fm.style.display = 'none';

    const st = document.getElementById('status-bar');
    if (st) {
      const ids = (sb.effects || []).slice(0, 10);
      st.innerHTML = ids.map(id => {
        const d = this.engine.content.get('effects', id);
        if (!d) return '';
        const cls = d.positive ? 'pos' : 'neg';
        return `<div class="status-chip ${cls}" title="${this._esc(d.name)}">${d.icon}</div>`;
      }).join('');
    }

    // 与玩家一致的准星/伤害反馈
    this.hud._crosshairSpread = 0.008;
    this.hud._renderDamageIndicator();

    // 击杀者受伤：直接复用玩家的红色边缘/受击闪光
    if (this._replayLastHp !== null && hp < this._replayLastHp - 0.4) {
      const vig = document.getElementById('fx-vignette');
      const hit = document.getElementById('fx-hit-flash');
      if (vig) vig.style.opacity = '0.62';
      if (hit) hit.style.opacity = '0.18';
      clearTimeout(this._replayDmgTimer);
      this._replayDmgTimer = setTimeout(() => {
        this._replayDmgTimer = null;
        if (vig) vig.style.opacity = '0';
        if (hit) hit.style.opacity = '0';
      }, 220);
    }
    this._replayLastHp = hp;
  }

  // 击杀者视角的持续屏幕效果：失明、燃烧、失血。
  // 状态来自快照 effects，因此新增状态只要写入 effects 就会自动生效。
  _applyReplayScreenFx(A, B, a){
    const ki = this._replayKillerIdx;
    if (ki < 0) return;
    const sa = A && A.enemies ? A.enemies[ki] : null;
    const sb = B && B.enemies ? B.enemies[ki] : null;
    if (!sa || !sb) return;
    const ids = sb.effects || sa.effects || [];
    const has = (id) => ids.indexOf(id) >= 0;
    const hp = this._lerp(sa.hp || 0, sb.hp || 0, a);
    const blood = this._lerp(sa.blood || 0, sb.blood || 0, a);

    // 失明：直接复用玩家闪光弹的全屏白/黑蒙版
    const blindEl = has('blind') ? this._ensureBlindOverlay() : document.getElementById('blind-overlay');
    if (blindEl) {
      blindEl.style.transition = 'opacity .12s';
      blindEl.style.opacity = has('blind') ? '0.82' : '0';
    }

    // 失血/低血量：轻度边缘红雾；燃烧时加强
    const vig = document.getElementById('fx-vignette');
    if (vig) {
      let op = 0;
      if (hp > 0 && hp < 70) op = Math.min(0.55, (70 - hp) / 70 * 0.55);
      if (blood > 0 && blood < 45) op = Math.max(op, Math.min(0.62, (45 - blood) / 45 * 0.62));
      if (has('hypovolemia')) op = Math.max(op, 0.55);
      if (has('burning')) op = Math.max(op, 0.42);
      // 受击闪红由 _updateReplayHUD 的 220ms 计时器控制，这里只做持续底噪
      if (!this._replayDmgTimer) vig.style.opacity = String(op);
    }
  }

  _endReplay(){
    if (!this.replayMode) return;
    this.replayMode = false;
    this.running = false;
    this._replayFrames = null;
    this._replayFxEvents = null;
    this._clearReplayBadges();
    this._resetScreenFx();
    this._setReplayTint(this.player && this.player.mesh, null);
    for (const e of this.enemies) this._setReplayTint(e.mesh, null);
    if (this.player && this.player.mesh) this.player.mesh.visible = false;
    if (this.player && this.player.weaponGroup) {
      this.player.weaponGroup.visible = this._replayWeaponVisible !== false;
    }
    if (this._replayGun) {
      this.engine.renderer.camera.remove(this._replayGun);
      this._replayGun.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
      this._replayGun = null;
      this._replayMuzzle = null;
    }
    if (this._replayHiddenKiller && this._replayHiddenKiller.mesh) {
      this._replayHiddenKiller.mesh.visible = this._replayKillerWasVisible !== false;
    }
    this._replayHiddenKiller = null;
    clearTimeout(this._replayHitTimer);
    clearTimeout(this._replayDmgTimer);
    this._replayDmgTimer = null;
    this._replayHitTimer = null;
    const hud = document.getElementById('hud');
    if (hud) { hud.style.visibility = ''; hud.classList.remove('replay-hud'); }
    const chatEl = document.getElementById('squad-chat');
    if (chatEl) chatEl.style.display = '';
    this._clearSquadMarkers();
    const vig = document.getElementById('fx-vignette');
    if (vig) vig.style.opacity = '0';
    const hf = document.getElementById('fx-hit-flash');
    if (hf) hf.style.opacity = '0';
    const cpRow = document.getElementById('cp-row');
    if (cpRow) cpRow.style.display = '';
    const weightRow = document.getElementById('weight-row');
    if (weightRow) weightRow.style.display = '';
    const el = document.getElementById('replay-overlay');
    if (el) el.remove();
    if (this.engine.app && this.engine.app._onReplayEnd) this.engine.app._onReplayEnd();
  }

  _showReplayBar(name){
    let el = document.getElementById('replay-overlay');
    if (!el) {
      el = document.createElement('div');
      el.id = 'replay-overlay';
      el.style.cssText = 'position:fixed;inset:0;z-index:430;pointer-events:none';
      document.body.appendChild(el);
    }
    el.innerHTML =
      '<div style="position:absolute;left:50%;top:18px;transform:translateX(-50%);padding:6px 18px;background:rgba(0,0,0,.76);border:1px solid rgba(255,90,90,.55);border-radius:6px;color:#ff9b8b;font-size:13px;letter-spacing:2px;font-weight:700;white-space:nowrap">死亡回放 · ' + this._esc(String(name)) + ' 视角</div>' +
      '<div style="position:absolute;left:50%;bottom:74px;transform:translateX(-50%);width:min(460px,72vw);height:6px;background:rgba(0,0,0,.72);border:1px solid rgba(255,120,120,.45);border-radius:4px;overflow:hidden"><div id="replay-progress-fill" style="height:100%;width:0%;background:linear-gradient(90deg,#ff6a6a,#ffd08a)"></div></div>' +
      '<div id="replay-time" style="position:absolute;left:50%;bottom:52px;transform:translateX(-50%);color:#ffb0a0;font-size:11px;font-family:ui-monospace,monospace">0.0s</div>' +
      '<button id="replay-close" style="position:absolute;left:50%;bottom:18px;transform:translateX(-50%);pointer-events:auto;padding:8px 24px;border-radius:8px;background:rgba(40,80,130,.85);border:1px solid rgba(110,180,255,.6);color:#cfe8ff;font-size:13px;cursor:pointer;font-family:inherit">关闭回放</button>';
    const btn = document.getElementById('replay-close');
    if (btn) btn.onclick = () => this._endReplay();
  }

  _updateCivilian(e, dt){
    const p = this.player;
    if (!e || !e.body) return;
    if (!p || !p.alive || !p.body) return;
    const dx = e.body.position.x - p.body.position.x;
    const dz = e.body.position.z - p.body.position.z;
    const d = Math.hypot(dx, dz) || 1;
    // ★ 房间 NPC（办事员/柜员/雪乃/祭司）：上班时站自己的位置，被打才逃。
    //   旧逻辑把“玩家在 24m 内”当成逃跑条件，导致办事员一进门就跑没影。
    if (e._roomId) {
      const hurt = e._lastDamageAt && this.time - e._lastDamageAt < 9;
      if (hurt) {
        this._aiMoveTo(e, e.body.position.x - (dx / d) * 8, e.body.position.z - (dz / d) * 8,
          (e.spec.speed || 2.4) * 2.0, dt);
        e.angle = Math.atan2(-dz, -dx);
        e.state = 'flee';
      } else {
        e.body.velocity.x *= 0.7;
        e.body.velocity.z *= 0.7;
        if (d < 9) e.angle = Math.atan2(dz, dx);
        e.state = 'idle';
      }
      return;
    }
    // 普通平民：玩家靠得很近/听到枪声才跑；远处继续走自己的路。
    if (d < 10 || (e.awareness || 0) > 0.35) {
      const fleeX = e.body.position.x + (dx / d) * 14 + (Math.random() - 0.5) * 3;
      const fleeZ = e.body.position.z + (dz / d) * 14 + (Math.random() - 0.5) * 3;
      this._aiMoveTo(e, fleeX, fleeZ, (e.spec.speed || 5) * 1.2, dt);
      e.angle = Math.atan2(fleeZ - e.body.position.z, fleeX - e.body.position.x);
      e.state = 'flee';
    } else {
      e.angle += Math.sin(this.time * 0.4 + (e.body.position.x || 0)) * dt * 0.2;
      e.body.velocity.x *= 0.7;
      e.body.velocity.z *= 0.7;
      e.state = 'patrol';
    }
  }

  _updateEnemies(dt){
    for (const e of this.enemies) {
      if (!e.alive) continue;
      this._updateStability(e, dt);
      if (e.isCivilian) {
        this._updateCivilian(e, dt);
        continue;
      }
      // 单个 AI 状态异常不应让整张地图的 AI 停止更新；只记录一次堆栈。
      try {
        AISystem.update(this, e, dt);
      } catch (err) {
        if (!e._aiErrorLogged) {
          e._aiErrorLogged = true;
          console.warn('[AI] 更新失败，已隔离该单位:', e.spec && e.spec.name, err);
        }
      }
    }
    this._updateStatusVfx(dt);
  }

  // 玻纤/燃烧的实体特效：不是只改数值，身上要能看出来
  _updateStatusVfx(dt){
    for (const e of this.enemies) {
      if (!e.alive || !e.mesh || !e.status) continue;
      const burning = e.status.hasEffect('burning');
      const fiber = e.status.hasEffect('fiber_acute') || e.status.hasEffect('fiber_chronic');
      let v = this._hazardVfx.get(e);
      if (!v && (burning || fiber)) {
        const g = new THREE.Group();
        const flames = [];
        for (let i = 0; i < 5; i++) {
          const m = new THREE.MeshBasicMaterial({ color: i % 2 ? 0xffcc55 : 0xff5a1a, transparent: true, opacity: .75, blending: THREE.AdditiveBlending, depthWrite: false });
          const mesh = new THREE.Mesh(new THREE.ConeGeometry(.10 + Math.random() * .08, .35 + Math.random() * .35, 6), m);
          mesh.position.set((Math.random() - .5) * .55, .5 + Math.random() * 1.4, (Math.random() - .5) * .55);
          mesh.userData.phase = Math.random() * Math.PI * 2;
          mesh.userData.ox = (Math.random() - .5) * .45;
          mesh.userData.oz = (Math.random() - .5) * .45;
          g.add(mesh); flames.push(mesh);
        }
        const shards = [];
        for (let i = 0; i < 7; i++) {
          const m = new THREE.MeshBasicMaterial({ color: 0xd8b47a, transparent: true, opacity: .9 });
          const mesh = new THREE.Mesh(new THREE.BoxGeometry(.025, .11, .025), m);
          mesh.position.set((Math.random() - .5) * .65, .75 + Math.random() * .95, (Math.random() - .5) * .65);
          mesh.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
          g.add(mesh); shards.push(mesh);
        }
        const light = new THREE.PointLight(0xff6a2a, 0, 4, 2);
        light.position.y = 1.1;
        g.add(light);
        e.mesh.add(g);
        v = { group: g, flames, shards, light };
        this._hazardVfx.set(e, v);
      }
      if (!v) continue;
      const burningParts = burning ? Object.keys(e.status.burningParts || {}) : [];
      const partY = { head: 1.95, thorax: 1.5, abdomen: 1.15, larm: 1.5, legs: .55 };
      v.flames.forEach((f, i) => {
        const pt = burningParts[i];
        f.visible = burning && !!pt;
        if (!pt) return;
        f.userData.baseY = partY[pt] || 1.1;
        f.position.x = f.userData.ox || 0;
        f.position.z = f.userData.oz || 0;
      });
      v.shards.forEach(s => { s.visible = fiber; });
      v.light.visible = burning;
      v.light.intensity = burning ? 2.2 + Math.sin(this.time * 12) * .8 : 0;
      if (burning) {
        for (const f of v.flames) {
          if (!f.visible) continue;
          const ph = this.time * 10 + (f.userData.phase || 0);
          f.scale.y = .8 + Math.sin(ph) * .25;
          f.position.y = (f.userData.baseY || 1.1) + Math.sin(ph * .7) * .10;
          f.material.opacity = .55 + Math.sin(ph * 1.3) * .2;
        }
      }
    }
    // 已死亡/移除的实体清掉挂件
    for (const [e, v] of this._hazardVfx) {
      if (!e.alive) { if (v.group.parent) v.group.parent.remove(v.group); this._hazardVfx.delete(e); }
    }
  }

  // ★ 全场快照：记录玩家与所有敌人的位置/朝向/生死，供死亡回放重建场景
  _recordReplayFrame(dt){
    const p = this.player;
    if (!p || !p.alive) return;
    if (this.time - (this._lastReplaySnapAt || 0) < 1 / this._replayFps) return;
    this._lastReplaySnapAt = this.time;
    const snap = {
      t: this.time,
      p: {
        x: p.body.position.x, y: p.body.position.y, z: p.body.position.z,
        angle: p.angle || 0, alive: p.alive, downed: !!(p.status && p.status.isDowned()),
        hp: p.status ? p.status.healthQuality : 0,
        blood: p.status ? p.status.blood / p.status.maxBlood * 100 : 0,
        effects: p.status ? Array.from(p.status.effects.keys()) : [],
      },
      enemies: this.enemies.map(e => ({
        x: e.body.position.x, y: e.body.position.y, z: e.body.position.z,
        angle: e.angle || 0, alive: !!e.alive,
        downed: !!(e.isDownedState || (e.status && e.status.isDowned())),
        eye: e.body.position.y + (e.body.halfH || 1.2) * 0.75,
        hp: e.status ? e.status.healthQuality : 0,
        blood: e.status ? e.status.blood / e.status.maxBlood * 100 : 0,
        effects: e.status ? Array.from(e.status.effects.keys()) : [],
        weapon: e.weapon && e.weapon.def ? this.engine.i18n.t(e.weapon.def.name) : '—',
        mag: e.weapon && typeof e.weapon.mag === 'number' ? e.weapon.mag : 0,
        reserve: e.weapon && typeof e.weapon.reserve === 'number' ? e.weapon.reserve : 0,
        aimX: (e.targetEntity && e.targetEntity.body && ['combat', 'melee', 'retreat', 'drone'].includes(e.state))
          ? e.targetEntity.body.position.x : (e.body.position.x + Math.cos(e.angle || 0) * 16),
        aimY: (e.targetEntity && e.targetEntity.body && ['combat', 'melee', 'retreat', 'drone'].includes(e.state))
          ? (e.targetEntity.body.position.y + 0.35) : (e.body.position.y + (e.body.halfH || 1.2) * 0.75),
        aimZ: (e.targetEntity && e.targetEntity.body && ['combat', 'melee', 'retreat', 'drone'].includes(e.state))
          ? e.targetEntity.body.position.z : (e.body.position.z + Math.sin(e.angle || 0) * 16),
        armor: {
          shell: { lv: e.armor && e.armor.shell ? e.armor.shell.lv : 0, dur: e.armor && e.armor.shell ? e.armor.shell.dur : 0 },
          visor: { lv: e.armor && e.armor.visor ? e.armor.visor.lv : 0, dur: e.armor && e.armor.visor ? e.armor.visor.dur : 0 },
          fiber: { lv: e.armor && e.armor.fiber ? e.armor.fiber.lv : 0, dur: e.armor && e.armor.fiber ? e.armor.fiber.dur : 0 },
          plate: { lv: e.armor && e.armor.plate ? e.armor.plate.lv : 0, dur: e.armor && e.armor.plate ? e.armor.plate.dur : 0 },
        },
      })),
    };
    this._replayBuf.push(snap);
    // 只保留最近 15 秒
    const cutoff = this.time - 15;
    while (this._replayBuf.length && this._replayBuf[0].t < cutoff) this._replayBuf.shift();
    while (this._replayShots.length && this._replayShots[0].t < cutoff) this._replayShots.shift();
    while (this._replayFx.length && this._replayFx[0].t < cutoff) this._replayFx.shift();
  }

  // 记录一次敌方开火事件，回放时重放曳光弹
  _recordReplayShot(owner, endX, endY, endZ, hitPlayer){
    if (!owner || owner === this.player) return;
    const idx = this.enemies.indexOf(owner);
    if (idx < 0) return;
    const ox = owner.body.position.x;
    const oy = owner.body.position.y + (owner.body.halfH || 1.2) * 0.75;
    const oz = owner.body.position.z;
    const dx = endX - ox, dy = endY - oy, dz = endZ - oz;
    const dist = Math.hypot(dx, dy, dz) || 1;
    this._replayShots.push({
      t: this.time, idx,
      x: ox, y: oy, z: oz,
      dx: dx / dist, dy: dy / dist, dz: dz / dist, dist,
      hitPlayer: !!hitPlayer,
    });
    if (this._replayShots.length > 300) this._replayShots.shift();
  }

  // 记录一次“表现事件”，回放时按时间轴重放。
  // 与快照里的 effects 分工：持续性状态读 effects，瞬时表现走这里。
  _recordReplayFx(type, data){
    if (!this._replayFx) this._replayFx = [];
    this._replayFx.push({ t: this.time, type, data: data || {} });
    if (this._replayFx.length > 240) this._replayFx.shift();
  }

  _playReplayFxEvent(ev, nowWorldT){
    if (!ev || !ev.data) return;
    const d = ev.data;
    const age = nowWorldT - ev.t;
    if (age < 0 || age > 0.9) return;
    // 静默播放：不再次写回录像
    const prevMuted = this._replayFxMuted;
    this._replayFxMuted = true;
    try {
      if (ev.type === 'explosion') {
        this._spawnExplosionFX(d.x, d.y, d.z, true);
      } else if (ev.type === 'flash') {
        this._spawnFlashFX(d.x, d.y, d.z, d.color, true);
      } else if (ev.type === 'screenflash') {
        this._flashScreen(d.intensity);
      } else if (ev.type === 'aura') {
        this._spawnSkillAura({ body: { position: { x: d.x, y: d.y, z: d.z }, halfH: d.halfH || 0.9 } }, d.color, d.duration);
      }
    } finally {
      this._replayFxMuted = prevMuted;
    }
  }

  // ★ 敌人视角录像：约 12.5Hz，保留最近约 3.6 秒，供死亡回放
  _recordEnemyCam(e){
    if (!e || !e.alive || !e.body) return;
    if (this.time - (e._camT || 0) < 0.08) return;
    e._camT = this.time;
    const bx = e.body.position.x, bz = e.body.position.z;
    const eyeY = e.body.position.y + (e.body.halfH || 1.2) * 0.75;
    let ax, ay, az;
    const t = e.targetEntity;
    if (t && t.body && t.alive) {
      ax = t.body.position.x; ay = t.body.position.y; az = t.body.position.z;
    } else {
      ax = bx + Math.cos(e.angle) * 12;
      ay = eyeY;
      az = bz + Math.sin(e.angle) * 12;
    }
    e._camBuf = e._camBuf || [];
    e._camBuf.push({ t: this.time, x: bx, y: eyeY, z: bz, ax, ay, az });
    if (e._camBuf.length > 160) e._camBuf.shift(); // 约 12.8 秒
  }

  _updateExtracts(dt){
    if (this.training) return; // 靶场不触发撤离倒计时
    const p = this.player;
    if (!p || !p.alive) return;
    for (const ex of this.extracts) {
      const d = Math.hypot(p.body.position.x - ex.x, p.body.position.z - ex.z);
      if (d < COMBAT.EXTRACT_RADIUS) {
        ex.timer += dt;
        if (!ex.active) {
          ex.active = true;
          this._processModeHook('onExtractStart', ex);
          this._log(this.engine.i18n.t('log.extract_started'), 'p');
           this.combatLog.push({
  type: 'extract', t: this.time,
  pointName: (ex.x.toFixed(0) + ',' + ex.z.toFixed(0)),
});
        }
        if (ex.timer >= COMBAT.EXTRACT_TIME) {
          this._log(this.engine.i18n.t('log.extract_complete'), 'g');
          this.tasks.progress('extract', 1);
          this._end(true);
          return;
        }
      } else {
        ex.timer = 0;
        ex.active = false;
      }
    }
  }

 _updateContainers(dt){
  // 容器的自动探测和搜索逻辑迁移到 _updateNearbyList
}

_scanNearby() {
  const p = this.player;
  if (!p || !p.alive) return [];
  const results = [];
  const R = 6.0;
  this._pruneGroundLoot();

  // ★ 现场交互站点（门/仓库/终端/战术板/供坛/队友）：与容器同一套“最近交互”入口，
  //   PC 的 Tab 与移动端「互动」按钮因此不需要第二套逻辑。
  if (this.field && Array.isArray(this.field.stations)) {
    for (const st of this.field.stations) {
      if (this.field.stationAvailable && !this.field.stationAvailable(st)) continue;
      const d = Math.hypot(p.body.position.x - st.x, p.body.position.z - st.z);
      if (d < (st.r || 4)) results.push({ kind: 'station', ref: st, dist: d, label: st.label || '互动' });
    }
    const pet = this.field.nearestStation;
    // ★ 队友抚摸是动态站点，不在 field.stations 里；两种 action 都兼容。
    if (pet && (pet.action === 'field.pet' || pet.action === 'home.pet') && !this.field.stations.includes(pet)) {
      const d = Math.hypot(p.body.position.x - pet.x, p.body.position.z - pet.z);
      if (d < 3.2) results.push({ kind: 'station', ref: pet, dist: d, label: pet.label || '互动' });
    }
  }

  for (const c of this.containers) {
    const d = Math.hypot(p.body.position.x - c.x, p.body.position.z - c.z);
    if (d < R) results.push({ kind: 'container', ref: c, dist: d, label: c.label || this.engine.i18n.t('ui.nearby.container') });
  }
  for (const c of this.groundLoots) {
    const d = Math.hypot(p.body.position.x - c.x, p.body.position.z - c.z);
    if (d < R) {
      const label = c.isCorpse
        ? this.engine.i18n.t('ui.nearby.corpse')
        : (c.label || this.engine.i18n.t('ui.nearby.ground'));
      results.push({ kind: c.isCorpse ? 'corpse' : 'ground', ref: c, dist: d, label });
    }
  }

  // 尸体/地面物品优先于普通容器；交互站点再优先（门/仓库/终端旁边不该先弹箱子）。
  const rank = (it) => (it.kind === 'station' ? 0 : (it.kind === 'container' ? 2 : 1));
  results.sort((a, b) => rank(a) - rank(b) || a.dist - b.dist);
  // ★ Tab/互动必须和屏幕上的提示完全一致：提示由 field.nearestStation 决定
  //   （门口会让 exit 优先），所以这里把它提到第一位，避免“提示说离开、按下去开了柜台”。
  const primary = this.field && this.field.nearestStation;
  if (primary) {
    const i = results.findIndex(r => r.kind === 'station' && r.ref === primary);
    if (i > 0) results.unshift(results.splice(i, 1)[0]);
  }
  return results.slice(0, 8);
}

_updateNearbyList() {
  const el = document.getElementById('nearby-list');
  if (!el) return;
  if (!this.player || !this.player.alive) {
    if (this._nearbySig !== '') { this._nearbySig = ''; el.innerHTML = ''; }
    return;
  }

  const list = this._scanNearby();

  // ★ 只有列表内容变化时才重绘，避免每帧重建 DOM 干扰点击
  const sig = list.map(i => i.kind + ':' + Math.round(i.dist) + ':' + (i.ref.label || '')).join('|');
  if (sig === this._nearbySig) return;
  this._nearbySig = sig;

  if (list.length === 0) {
    el.innerHTML = '';
    return;
  }

  const i18n = this.engine.i18n;
  let html = '';
  for (let i = 0; i < list.length; i++) {
    const item = list[i];
    let name;
    if (item.kind === 'container') {
      name = item.label;
    } else if (item.kind === 'corpse') {
      name = item.ref.label || item.label;
    } else {
      name = item.ref.label || item.label;
    }
    const icon = item.kind === 'station' ? (item.ref.icon || '◈') : (item.kind === 'container' ? '📦' : (item.kind === 'corpse' ? '💀' : '🎁'));
    html += `<div class="nb-item" data-idx="${i}">` +
            `<span class="nb-icon">${icon}</span>` +
            `<span class="nb-name">${this._esc(name)}</span>` +
            `<span class="nb-dist">${i18n.t('ui.nearby.distance', { d: Math.round(item.dist) })}</span>` +
            `</div>`;
  }
  el.innerHTML = html;

  el.querySelectorAll('.nb-item').forEach(itemEl => {
    itemEl.addEventListener('click', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      const idx = parseInt(itemEl.dataset.idx, 10);
      if (isFinite(idx) && list[idx]) {
        this._openNearbyContainer(list[idx]);
      }
    });
  });
}

// ★ PC 交互键（Tab）：打开最近的容器/尸体/地面物品。
//   与左上角 nearby-list 点击走同一入口，避免出现“移动端能点、PC 没键位”的第二套逻辑。
_interactNearest() {
  if (!this.player || !this.player.alive) return;
  const app = this.engine.app;
  if (app && app.bagUI && app.bagUI.open) return;
  const list = this._scanNearby();
  if (!list.length) { this._hint('附近没有可交互目标', 'y'); return; }
  this._openNearbyContainer(list[0]);
}

_openNearbyContainer(entry) {
  if (!entry) return;
  const target = entry.ref;
  if (entry.kind === 'station') {
    if (this.field) this.field.interactStation(target);
    return;
  }

  if (target && target.isWeaponRack) {
    const app = this.engine.app;
    if (app && app._openTrainingWeaponRack) app._openTrainingWeaponRack();
    return;
  }

  if (entry.kind === 'corpse') {
    if (!target.lootInv) target.lootInv = new Inventory(this.engine.content);
    // ★ 尸体上的东西也是缴获物：开尸体时标记，回据点自动入仓并登记归属。
    for (const it of target.lootInv.items.values()) {
      if (!it) continue;
      it.looted = true;
      if (!it.belongsTo) it.belongsTo = 'captain';
    }
    this.engine.app.bagUI.openLoot(target);
    return;
  }

  const inv = this.engine.app.inventory;
  const grid = this._ensureLootGrid(target, 8, 6);

  // ★ 切到当前容器网格：旧容器里未取走的物品会先解除 c:loot 归属，
  //   避免"上一个容器物品变成幽灵、这个容器显示不出来"的反复 bug。
  this._bindLootGrid(grid);

  if (grid.items.size === 0 && target.searched) {
    this._log('容器已空', 'y');
    return;
  }

  this.engine.app.bagUI.openLoot(target);
}

  // 生成（或复用）容器/地面物品网格，返回网格
  _ensureLootGrid(target, w, h) {
    if (target.grid) return target.grid;
    const inv = this.engine.app.inventory;
    // ★ 生成新网格前，先解除旧 loot 网格物品的 c:loot 归属（防幽灵物品）
    const old = inv.containers.loot;
    if (old && old !== target.grid) {
      for (const uid of old.items.keys()) {
        if (inv.parentOf.get(uid) === 'c:loot') inv.parentOf.set(uid, null);
      }
    }
    target.grid = new GridContainer(w, h);
    inv.containers.loot = target.grid;

    let items = [];
    if (target.loot && target.loot.length > 0) items = target.loot;
    else if (target.revealed && target.revealed.length > 0) items = target.revealed;
    else if (!target.searched) items = this._generateLootSpecs(target.type);

    for (const spec of items) {
      // 地面丢弃物/裸露的 Assee 核心不需要“搜索”延迟：应该能立刻拿起
      const extras = { searched: !!(target.isGround || target.isAsce), qty: spec.qty || 1 };
      if (spec.extras) Object.assign(extras, spec.extras);
      if (spec.dur !== undefined) extras.dur = spec.dur;
      if (spec.loaded && spec.loaded.qty !== undefined) extras.loadedQty = spec.loaded.qty;
      if (spec.loadedQueue) extras.loadedQueue = spec.loadedQueue;
      if (spec.attachments) extras.attachments = spec.attachments;
      const uid = inv.createItem(spec.table, spec.defId, extras);
      if (uid) {
        // 地面掉落/转移过来的 Assee 核心：保留编号与锚定状态
        const created = inv.items.get(uid);
        // 任何带独立编号的物品（Assee/Praze 核心）都保留编号与资产字段
        if (created) {
          if (spec.rarity) created.rarity = spec.rarity;
          if (spec.extras) {
            if (spec.extras.serial) created.serial = spec.extras.serial;
            if (spec.extras.anchored) created.anchored = true;
            if (spec.extras.valueMul !== undefined) created.valueMul = spec.extras.valueMul;
            if (spec.extras.aseA !== undefined) created.aseA = spec.extras.aseA;
            if (spec.extras.aseBand) created.aseBand = spec.extras.aseBand;
            if (spec.extras.owner) created.owner = spec.extras.owner;
            if (spec.extras.prazeCore) created.prazeCore = true;
            if (spec.extras.cracked) created.cracked = true;
            if (spec.extras.overStrong) created.overStrong = true;
          }
        }
        if (created && spec.defId === 'asce_core') {
          const coreSerial = spec.serial || (spec.extras && spec.extras.serial);
          if (coreSerial) created.serial = coreSerial;
          const coreAnchored = !!(spec.anchored || (spec.extras && spec.extras.anchored) || created.anchored);
          if (coreAnchored) created.anchored = true;
          // ★ 未锚定核心仍是“活的 P 空间伤口”，只有残值；不能按 24 万完整资产计价，
          //   否则玩家会看到“没锚定也有几十万”的荒谬估值。锚定完成后再恢复完整价值。
          created.valueMul = coreAnchored
            ? Math.max(created.valueMul || 1, 1.25)
            : Math.min(created.valueMul || 1, 0.15);
          if (spec.aseA !== undefined) created.aseA = spec.aseA;
          else if (spec.extras && spec.extras.aseA !== undefined) created.aseA = spec.extras.aseA;
          if (spec.overStrong || (spec.extras && spec.extras.overStrong)) created.overStrong = true;
        }
        // Assee 核心保留容器编号，作为“每件都不同的电子资产”的标识
        if (spec.defId === 'asce_core' && target.asceSerial) {
          const it = inv.items.get(uid);
          if (it) {
            it.serial = target.asceSerial;
            // 裸露核心与尸体核心是两套东西：这个谁都能拿，不需要等级校验。
            it.overStrong = true;
            it.aseA = 1e21;
            it.anchored = false;
          }
        }
        // ★ 战利品标记：回据点时这些物品自动进仓库，并登记为队长的东西。
        const _lootItem = inv.items.get(uid);
        if (_lootItem) {
          _lootItem.looted = true;
          if (!_lootItem.belongsTo) _lootItem.belongsTo = 'captain';
        }
        inv.addToContainer('loot', uid);
      }
    }
    target.loot = [];
    target.revealed = [];
    target.searched = true;
    target.opened = true;
    return target.grid;
  }

  // 把指定网格绑定为当前 loot 容器，并维护 parentOf 一致性
  _bindLootGrid(grid) {
    const inv = this.engine.app.inventory;
    if (inv.containers.loot !== grid) {
      const old = inv.containers.loot;
      if (old) {
        for (const uid of old.items.keys()) {
          if (inv.parentOf.get(uid) === 'c:loot') inv.parentOf.set(uid, null);
        }
      }
      inv.containers.loot = grid;
    }
    for (const uid of grid.items.keys()) {
      inv.parentOf.set(uid, 'c:loot');
    }
  }

  // ★ 警觉提示系统（屏幕中上）：level 为警觉度门槛，低于角色警觉度才会显示
  addAlert(level, text, duration = 3) {
    // ★ 预设里的“屏幕警告”只过滤战斗警告（暴露/标记/EMP），任务与事件提示不受影响。
    if (!this.engine.profile.get('hud.warnings', true)
        && /位置暴露|被标记|被遡踪|电磁干扰|抗磁|警告/.test(String(text || ''))) return;
    // 去重：相同文案刷新持续时间
    const existing = this._alerts.find(a => a.text === text);
    if (existing) { existing.ttl = Math.max(existing.ttl, duration); existing.level = level; return; }
    this._alerts.push({ level, text, ttl: duration });
  }

  _tickAlerts(dt) {
    // ★ 警觉提示只由「技能标记」等显式来源产生（如以后侦查技能调用 addAlert）。
    //   不再因为 AI 发现玩家就自动警告——那不符合仿真，也无信息量。
    for (let i = this._alerts.length - 1; i >= 0; i--) {
      this._alerts[i].ttl -= dt;
      if (this._alerts[i].ttl <= 0) this._alerts.splice(i, 1);
    }
    this._renderAlerts();
  }

  _renderAlerts() {
    const el = document.getElementById('alert-bar');
    if (!el) return;
    const p = this.player;
    const alertness = (p && p.charSpec && p.charSpec.alertness) || 1;
    const visible = this._alerts.filter(a => a.level <= alertness);

    const sig = visible.map(a => a.level + ':' + a.text).join('|');
    if (this._alertSig === sig) return;
    this._alertSig = sig;

    if (visible.length === 0) { el.innerHTML = ''; return; }

    // 横向排列，超过 3 条时右边用三点省略
    const MAX = 3;
    let html = '';
    for (let i = 0; i < Math.min(visible.length, MAX); i++) {
      html += `<div class="alert-chip">⚠ ${this._esc(visible[i].text)}</div>`;
    }
    if (visible.length > MAX) html += `<div class="alert-more">…</div>`;
    el.innerHTML = html;
  }

   _esc(s){
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

_generateLootSpecs(typeId){
  const specs = [];
  // ★ 容器类型决定概率表：数据全部来自 content.containers，game.js 不再写死“物资容器只有一种”
  const type = typeId ? this.engine.content.get('containers', typeId) : null;
  const weights = (type && type.weights) || { ammo: 30, weapons: 8, armor: 10, valuables: 14, medical: 8, attach: 8, nade: 12 };
  const cr = (type && type.count) || [1, 3];
  const count = cr[0] + Math.floor(Math.random() * Math.max(1, cr[1] - cr[0] + 1));
  const pool = [];
  for (const [cat, w] of Object.entries(weights)) {
    for (let i = 0; i < Math.max(0, w | 0); i++) pool.push(cat);
  }
  const pick = (arr) => arr.length ? arr[Math.floor(Math.random() * arr.length)] : null;
  const content = this.engine.content;

  const makeAmmo = () => {
    const r = Math.random();
    const gfTypes = ['9mm_gf', 'glassfiber', '762_gf', '762x54_gf', '45acp_gf', '12ga_gf'];
    const at = r < 0.55 ? pick(['9mm', '5.56', '7.62', '762x54', '.45acp', '12ga', '.357', '12.7mm'])
      : (r < 0.78 ? 'ap556' : (r < 0.9 ? '12ga_slug' : (r < 0.97 ? pick(gfTypes) : 'dragon')));
    const qty = gfTypes.includes(at) || at === 'dragon' ? 3 + Math.floor(Math.random() * 5) : 12 + Math.floor(Math.random() * 42);
    specs.push({ table: 'ammo', defId: at, qty });
  };
  const makeWeapon = () => {
    // 近战武器单独占一档：箱子里能搜到新刀，而不是只有枪
    if (Math.random() < 0.14) {
      const mel = pick((content.all('melee') || []).filter(m => m.id !== 'krona_nightcut' && !m.momentOnly));
      if (mel) { specs.push({ table: 'melee', defId: mel.id }); return; }
    }
    const pool = ['p9', 'p45', 'smg45', 'smg9', 'ak762', 'ar556', 'rev357', 'dmr762', 'lmg556', 'saw762'];
    if (Math.random() < 0.05) pool.push('gl4');
    if (Math.random() < 0.06) pool.push('am50');
    if (Math.random() < 0.03) pool.push('hmg50');
    const wId = pick(pool);
    const wDef = content.get('weapons', wId);
    specs.push({ table: 'weapons', defId: wId, extras: { loadedQty: (wDef && wDef.mag) || 0 } });
  };
  const makeArmor = () => {
    const armorTable = pick(['helmetShell', 'helmetVisor', 'vestFiber', 'vestPlate']);
    const defIds = {
      helmetShell: ['lv3', 'lv4', 'lv5'],
      helmetVisor: ['lv3', 'lv4', 'lv5'],
      vestFiber:   ['lv3', 'lv4', 'lv5'],
      vestPlate:   ['lv4', 'lv5'],
    }[armorTable];
    specs.push({ table: armorTable, defId: pick(defIds) });
  };
  const makeValuable = () => { const v = pick((content.all('valuables') || []).filter(x => !x.asc)); if (v) specs.push({ table: 'valuables', defId: v.id }); };
  const makeMedical = () => {
    const m = pick(content.all('medical') || []);
    if (m) specs.push({ table: 'medical', defId: m.id, qty: Math.min(m.stackLimit || 1, 1 + (Math.random() < 0.3 ? 1 : 0)) });
  };
  const makeAttach = () => { const a = pick(content.all('attach') || []); if (a) specs.push({ table: 'attach', defId: a.id }); };
  const makeNade = () => { specs.push({ table: 'nade', defId: pick(['frag', 'flashbang', 'stun', 'emp', 'molotov', 'smoke', 'stun_impact', 'flash_impact', 'gl_he', 'gl_thermo']), qty: 1 }); };

  for (let i = 0; i < count; i++) {
    const cat = pool.length ? pool[Math.floor(Math.random() * pool.length)] : 'ammo';
    if (cat === 'ammo') makeAmmo();
    else if (cat === 'weapons') makeWeapon();
    else if (cat === 'armor') makeArmor();
    else if (cat === 'valuables') makeValuable();
    else if (cat === 'medical') makeMedical();
    else if (cat === 'attach') makeAttach();
    else if (cat === 'nade') makeNade();
  }
  return specs;
}

_startSearch(c){
  if (!c) return;
  this._playSFX('loot', { volume: 0.5 });
  this.emitSound('benign', 0.25, 10, c.x, c.z, 'player', 'player');
  this._searching = true;
  this._searchTimer = 0;
  this._searchTarget = c;
  this._revealInterval = 0.5;

  if (!c.loot) {
    c.loot = this._generateLootSpecs(c.type);
    c.revealed = [];
    c.searched = false;
  }
  if (!c.revealed) c.revealed = [];

  this._ensureSearchPanel();

  const panel = document.getElementById('search-panel');
  if (panel) {
    panel.classList.add('on');
  } else {
    console.error('[Search] panel 创建失败');
    this._searching = false;
    return;
  }
  this._renderSearchPanel();
  this._log('开始搜索…', 'p');
  this._playSFX('reload');
}

_ensureSearchPanel(){
  if (document.getElementById('search-panel')) return;
  if (!document.getElementById('search-panel-css')) {
    const style = document.createElement('style');
    style.id = 'search-panel-css';
    style.textContent = `
      #search-panel{position:absolute;inset:0;z-index:45;display:none;align-items:center;justify-content:center;background:rgba(4,8,14,.5);pointer-events:auto}
      #search-panel.on{display:flex}
      #search-panel .search-box{width:90%;max-width:380px;max-height:72vh;background:rgba(14,22,34,.97);border:1px solid rgba(105,170,235,.45);border-radius:10px;display:flex;flex-direction:column;box-shadow:0 8px 32px rgba(0,0,0,.7)}
      #search-panel .search-header{padding:10px 14px;border-bottom:1px solid rgba(105,170,235,.25);display:flex;justify-content:space-between;align-items:center;color:#a8d8ff;font-size:13px;letter-spacing:2px;font-weight:700}
      #search-panel .search-header button{width:26px;height:26px;border-radius:5px;background:rgba(60,100,150,.5);border:1px solid rgba(110,180,255,.4);color:#cfe8ff;cursor:pointer;font-size:13px;font-family:inherit}
      #search-panel .search-body{flex:1;overflow-y:auto;padding:8px;min-height:100px;max-height:48vh}
      #search-panel .search-empty{text-align:center;color:#5c82a8;padding:20px;font-size:12px}
      #search-panel .search-item{display:flex;justify-content:space-between;align-items:center;padding:8px 10px;margin-bottom:4px;background:rgba(20,32,46,.7);border-radius:5px;font-size:12px;color:#cfe4f8}
      #search-panel .search-item-take{padding:4px 12px;border-radius:4px;background:rgba(60,120,185,.5);border:1px solid rgba(120,190,255,.5);color:#e0f0ff;font-size:11px;cursor:pointer;font-family:inherit}
      #search-panel .search-footer{padding:8px 14px;border-top:1px solid rgba(105,170,235,.25);display:flex;justify-content:flex-end}
      #search-panel .search-footer button{padding:6px 18px;border-radius:5px;background:rgba(40,80,130,.7);border:1px solid rgba(110,180,255,.5);color:#cfe8ff;font-size:12px;cursor:pointer;font-family:inherit}
      #search-panel .search-footer button:disabled{opacity:.4;cursor:default}
    `;
    document.head.appendChild(style);
  }
  const panel = document.createElement('div');
  panel.id = 'search-panel';
  panel.innerHTML =
    '<div class="search-box">' +
      '<div class="search-header"><span>物资容器</span><button id="search-close">✕</button></div>' +
      '<div class="search-body" id="search-body"><div class="search-empty">搜索中…</div></div>' +
      '<div class="search-footer"><button id="search-take-all" disabled>全部拾取</button></div>' +
    '</div>';
  const gameScreen = document.getElementById('game-screen');
  if (gameScreen) gameScreen.appendChild(panel);
  else document.body.appendChild(panel);
}

_revealOne(){
  const c = this._searchTarget;
  if (!c || !c.loot || c.loot.length === 0) return;
  const spec = c.loot.shift();
  c.revealed.push(spec);
  if (c.loot.length === 0) c.searched = true;
  this._renderSearchPanel();
  this._playSFX('hit', { volume: 0.25 });
}

_renderSearchPanel(){
  const c = this._searchTarget;
  const body = document.getElementById('search-body');
  const takeAllBtn = document.getElementById('search-take-all');
  if (!body || !c) return;
  const i18n = this.engine.i18n;

  const headerEl = document.querySelector('#search-panel .search-header span');
  if (headerEl) {
    headerEl.textContent = c.isGround ? (c.label || '地面物品') : '物资容器';
  }

  let html = '';
  if (c.revealed.length === 0 && c.loot && c.loot.length > 0) {
    html = '<div class="search-empty">搜索中…</div>';
  } else if (c.revealed.length === 0) {
    html = '<div class="search-empty">容器已空</div>';
  } else {
    for (let i = 0; i < c.revealed.length; i++) {
      const spec = c.revealed[i];
      const def = this.engine.content.get(spec.table, spec.defId);
      const name = def ? i18n.t(def.name || def.n || spec.defId) : spec.defId;
      const qty = spec.qty > 1 ? ' ×' + spec.qty : '';
      html += `<div class="search-item">
        <span class="search-item-name">${this._esc(name)}${qty}</span>
        <button class="search-item-take" data-index="${i}">拾取</button>
      </div>`;
    }
  }
  body.innerHTML = html;

  body.querySelectorAll('.search-item-take').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      this._takeLoot(parseInt(btn.dataset.index, 10));
    });
  });

  if (takeAllBtn) {
    takeAllBtn.disabled = c.revealed.length === 0;
    takeAllBtn.onclick = () => this._takeAllLoot();
  }
  const closeBtn = document.getElementById('search-close');
  if (closeBtn) closeBtn.onclick = () => this._closeSearch();
}

_takeLoot(index){
  const c = this._searchTarget;
  if (!c || !c.revealed[index]) return;
  const inv = this.engine.app ? this.engine.app.inventory : null;
  if (!inv) return;
  const spec = c.revealed[index];
const extras = { qty: spec.qty || 1 };
if (spec.extras) Object.assign(extras, spec.extras);
if (spec.dur !== undefined) extras.dur = spec.dur;
if (spec.loaded && spec.loaded.qty !== undefined) extras.loadedQty = spec.loaded.qty;
const uid = inv.createItem(spec.table, spec.defId, extras);
  if (!uid) return;
  const r = inv.addToContainer('bag', uid);
  if (!r.ok) {
    inv.destroyItem(uid);
    this._log('背包已满', 'y');
    return;
  }
  c.revealed.splice(index, 1);
  this._renderSearchPanel();
}

_takeAllLoot(){
  const c = this._searchTarget;
  if (!c) return;
  const inv = this.engine.app ? this.engine.app.inventory : null;
  if (!inv) return;
  for (let i = c.revealed.length - 1; i >= 0; i--) {
  const spec = c.revealed[i];
const extras = { qty: spec.qty || 1 };
if (spec.extras) Object.assign(extras, spec.extras);
if (spec.dur !== undefined) extras.dur = spec.dur;
if (spec.loaded && spec.loaded.qty !== undefined) extras.loadedQty = spec.loaded.qty;
const uid = inv.createItem(spec.table, spec.defId, extras);
     if (!uid) continue;
    const r = inv.addToContainer('bag', uid);
    if (!r.ok) { inv.destroyItem(uid); this._log('背包已满', 'y'); break; }
    c.revealed.splice(i, 1);
  }
  this._renderSearchPanel();
}

_closeSearch(){
  this._searching = false;
  this._searchTimer = 0;
  const panel = document.getElementById('search-panel');
  if (panel) panel.classList.remove('on');
  this._searchTarget = null;
}

_updateMobileButtons(){
  const app = this.engine.app;
  if (!app || !app._mobileButtons) return;
  const buttons = app._mobileButtons;
  const p = this.player;

  const reloadBtn = buttons.reload;
  if (reloadBtn) {
    const reloading = this.actionProcess.isRunning('reload');
    if (reloading) {
      reloadBtn.style.background = 'rgba(255,210,80,.65)';
      reloadBtn.style.borderColor = 'rgba(255,220,100,.95)';
    } else {
      reloadBtn.style.background = 'rgba(200,200,200,.3)';
      reloadBtn.style.borderColor = 'rgba(255,255,255,.6)';
    }
  }

  const switchBtn = buttons.switchWeapon;
  if (switchBtn) {
    if (p) {
      const slotCount = ['primary', 'secondary', 'melee'].filter(s => p.weapons[s] !== null).length;
      switchBtn.style.opacity = slotCount > 1 ? '1' : '0.4';
    }
  }

  // ★ 攻击键：无人机操控时是「标记」，手持投掷物时是「投掷」，否则「攻击」
  const droneMode = !!(p && p._controllingDrone);
  for (const fireBtn of [buttons.fire, buttons.fire_left]) {
    if (!fireBtn) continue;
    const label = droneMode ? '标记' : ((p && p.activeThrowable) ? '投掷' : '攻击');
    if (fireBtn.textContent !== label) fireBtn.textContent = label;
    fireBtn.style.background = droneMode
      ? 'rgba(80,200,255,.42)'
      : ((p && p.activeThrowable) ? 'rgba(255,170,60,.42)' : 'rgba(255,80,80,.4)');
    fireBtn.style.borderColor = droneMode
      ? 'rgba(120,225,255,.9)'
      : ((p && p.activeThrowable) ? 'rgba(255,210,100,.85)' : 'rgba(255,100,100,.8)');
  }
  // 无人机操控时收起人类的换弹/切枪/技能/轮盘按钮
  for (const n of ['reload', 'switchWeapon', 'throwWheel', 'skill1', 'skill2', 'ads', 'holdBreath', 'lean_left', 'lean_right']) {
    if (buttons[n]) buttons[n].style.display = droneMode ? 'none' : '';
  }
  // 尾击按钮只对 Prazer 显示，无人机操控时隐藏
  if (buttons.tailStrike) {
    const canTail = !!(p && p.charSpec && p.charSpec.prazer && !droneMode);
    buttons.tailStrike.style.display = canTail ? '' : 'none';
  }
  // ★ 快速近战按钮：只有靠近敌人才出现（PC 对应 F2 / 鼠标中键）。
  if (buttons.quickMelee) {
    const near = !!(p && !droneMode && !(p.status && p.status.isDowned())
      && this.time >= (p._knockdownUntil || 0)
      && this._nearestMeleeTarget(p, 2.9));
    buttons.quickMelee.style.display = near ? '' : 'none';
  }
  if (buttons.exoVisor) {
    buttons.exoVisor.style.display = (p && this._exoActive(p) && !droneMode) ? '' : 'none';
  }
  if (buttons.exoAuto) {
    buttons.exoAuto.style.display = (p && this._exoActive(p) && !droneMode) ? '' : 'none';
  }
  if (buttons.exoBoost) {
    buttons.exoBoost.style.display = (p && this._exoActive(p) && p.exoVisor && !droneMode) ? '' : 'none';
  }
  if (buttons.exoJet) {
    buttons.exoJet.style.display = (p && this._exoActive(p) && !droneMode) ? '' : 'none';
  }
  // ★ 侧瞄按钮：只在当前武器装了 sideSight 时出现。
  if (buttons.sideSight) {
    const wNow = p && p.activeWeapon;
    const hasSide = !!(wNow && wNow.item && wNow.item.attachments && wNow.item.attachments.sideSight);
    buttons.sideSight.style.display = (hasSide && !droneMode) ? '' : 'none';
    if (hasSide) {
      buttons.sideSight.textContent = p.sideSightOn ? '侧瞄·开' : '侧瞄';
      buttons.sideSight.style.opacity = p.sideSightOn ? '1' : '0.75';
    }
  }
  // 屏息按钮：点按切换，开/关用颜色反馈。
  if (buttons.holdBreath) {
    const on = !!(p && p._breathToggle);
    buttons.holdBreath.style.background = on ? 'rgba(60,130,200,.55)' : 'rgba(120,200,255,.3)';
    buttons.holdBreath.style.borderColor = on ? 'rgba(180,240,255,.95)' : 'rgba(150,220,255,.6)';
    buttons.holdBreath.style.opacity = on ? '1' : '0.8';
  }
  // ★ 开火模式按钮：移动端独立显示，文字就是当前模式；只有一种模式时半透明。
  if (buttons.fireMode) {
    const wNow = p && p.activeWeapon;
    const canShow = !!(wNow && !wNow.isFist && !(wNow.def && wNow.def.melee) && !droneMode);
    buttons.fireMode.style.display = canShow ? '' : 'none';
    if (canShow) {
      const modes = wNow.fireModes || [];
      const mode = wNow.fireMode || modes[0] || (wNow.def && wNow.def.auto ? 'auto' : 'semi');
      buttons.fireMode.textContent = this._fireModeLabel(mode);
      buttons.fireMode.style.opacity = modes.length > 1 ? '1' : '0.5';
    }
  }
  const devMods = (p && p.activeWeapon && p.activeWeapon.mods && p.activeWeapon.mods.list) || [];
  if (buttons.laserToggle) {
    const has = devMods.some(x => x.def && x.def.stats && x.def.stats.laser);
    buttons.laserToggle.style.display = (has && !droneMode) ? '' : 'none';
  }
  if (buttons.lightToggle) {
    const has = devMods.some(x => x.def && x.def.stats && x.def.stats.light);
    buttons.lightToggle.style.display = (has && !droneMode) ? '' : 'none';
  }

  // ★ 移动端技能按钮显示真实技能名（永远不再显示「技能1/技能2」或键位字母）
  if (p && p.skills) {
    const SHORT = {
      drone: '无人机', inspire: '激励', srdispte: 'Srdispte', catleap: '猫跃',
      hate: 'Hate', suppress: '压制', radiantReturn: '闪耀回归', backflash: '背闪',
      jump: '跃迁', aimbuff: '精准', dash: '疾行', rally: '鼓舞', shield: '护盾', taunt: '嘲讽',
    };
    const ICONS = { drone: '🛸', inspire: '🎖', srdispte: '🌪', catleap: '🐾', hate: '🔥', suppress: '🎯', radiantReturn: '💎', backflash: '✨', jump: '↗', aimbuff: '🎯', dash: '💨', rally: '🎖', shield: '🛡', taunt: '📢' };
    const setSkill = (btn, sk, idx) => {
      if (!btn) return;
      if (!sk || droneMode) { btn.style.display = 'none'; return; }
      btn.style.display = '';
      const label = SHORT[sk.id] || this.engine.i18n.t(sk.def.name);
      if (btn.textContent !== label) btn.textContent = label;
      btn.style.opacity = sk.ready ? '1' : '0.45';
      btn.style.fontSize = '9px';
      btn.style.overflow = 'hidden';
      btn.style.padding = '0 2px';
      btn.style.lineHeight = '1.1';
      btn.title = (ICONS[sk.id] || '✦') + ' ' + this.engine.i18n.t(sk.def.name) +
        (sk.ready ? '' : ' · 冷却 ' + Math.ceil(sk.cd) + 's') +
        (sk.def.minCoupling ? ' · 需耦合 ' + sk.def.minCoupling + '%' : '');
    };
    setSkill(buttons.skill1, p.skills[0], 0);
    setSkill(buttons.skill2, p.skills[1], 1);
  }

  // ★ 无人机操控中：临时把跳跃/蹲伏按钮改成升/降
  const droneBtn = buttons.droneControl;
  const controlling = !!(p && p._controllingDrone);
  if (buttons.jump) buttons.jump.textContent = controlling ? '升' : '跳跃';
  if (buttons.crouch) buttons.crouch.textContent = controlling ? '降' : '蹲';
  if (droneBtn) {
    droneBtn.style.display = (this.drones && this.drones[0]) || controlling ? '' : 'none';
    droneBtn.textContent = controlling ? '退出' : '无人机';
    droneBtn.style.opacity = controlling ? '1' : '0.85';
  }
}
   
_trySearchContainer(){
  // 已废弃：走 _openNearbyContainer
}
   
  _generateLoot(){
  const inv = this.engine.app ? this.engine.app.inventory : null;
  if (!inv) return [];
  const results = [];

  // 1. 弹药（55%）
  if (Math.random() < 0.55) {
    const types = ['9mm', '5.56', '7.62', '.45acp', '12ga'];
    const at = types[Math.floor(Math.random() * types.length)];
    const qty = 15 + Math.floor(Math.random() * 45);
    const uid = inv.createItem('ammo', at, { qty });
    if (uid) {
      if (inv.addToContainer('bag', uid).ok) results.push({ uid, name: at, qty });
      else inv.destroyItem(uid);
    }
  }

  // 2. 护甲 / 武器（一次判定，二选一）
  const second = Math.random();
  if (second < 0.28) {
    const armorTable = ['helmetShell', 'helmetVisor', 'vestFiber', 'vestPlate'][Math.floor(Math.random() * 4)];
    const defIds = {
      helmetShell: ['lv3', 'lv4'],
      helmetVisor: ['lv3', 'lv4'],
      vestFiber:   ['lv3', 'lv4'],
      vestPlate:   ['lv4', 'lv5'],
    }[armorTable];
    const defId = defIds[Math.floor(Math.random() * defIds.length)];
    const uid = inv.createItem(armorTable, defId);
    if (uid) {
      if (inv.addToContainer('bag', uid).ok) results.push({ uid, name: defId });
      else inv.destroyItem(uid);
    }
  } else if (second < 0.42) {
    const weapons = ['p9', 'smg45', 'ak762'];
    const wid = weapons[Math.floor(Math.random() * weapons.length)];
    const uid = inv.createItem('weapons', wid);
    if (uid) {
      if (inv.addToContainer('bag', uid).ok) results.push({ uid, name: wid });
      else inv.destroyItem(uid);
    }
  }

  return results;
  }

  _useSkill(slot){
    const p = this.player;
    if (!p || !p.alive) return;
    // 倒地/濒死状态不能再用技能（包括无人机接管）
    if (p.status && p.status.isDowned()) {
      this._log('倒地状态无法使用技能', 'y');
      return;
    }

    // ★ [Profile] 技能启用开关；训练场用自己的开关覆盖
    const skillsAllowed = this.training ? !!this.training.skills : this.engine.profile.get('skills.enabled', true);
    if (!skillsAllowed) {
      this._log(this.training ? '靶场设置中未启用技能' : '当前玩法禁用技能', 'y');
      return;
    }

    const sk = p.skills[slot];
    if (!sk) return;
    const def = sk.def;
    const trainingFree = !!this.training;

    // ★ 无人机技能：已有无人机时改为接管/退出操控。
    //   这一步必须在 ready 检查之前，否则技能冷却中就无法再次按 Q 接管。
    if (def.kind === 'drone' && this.drones && this.drones[0]) {
      this._toggleDroneControl();
      return;
    }
    if (!sk.ready) return;

    // ★ 大招耦合门槛
    if (!trainingFree && def.minCoupling && p.coupling < def.minCoupling) {
      this._log('耦合能不足（需 ' + def.minCoupling + '%）', 'y');
      return;
    }
    // ★ 猫跃允许耦合不足时按比例缩短
    let costRatio = 1;
    if (!trainingFree && def.cost > 0) {
      if (p.coupling < def.cost) {
        if (def.kind === 'catleap') costRatio = p.coupling / def.cost;
        else { this._log('耦合能不足', 'y'); return; }
      }
      p.coupling = Math.max(0, p.coupling - def.cost * costRatio);
    }
    p._leapRatio = costRatio;

    // ★ 冷却 / 充能；靶场可开启无 CD
    if (trainingFree && this.training.noCd) {
      if (def.maxCharges) sk.charges = def.maxCharges;
      sk.cd = 0;
      sk.ready = true;
    } else if (def.maxCharges) {
      if (sk.charges === undefined) sk.charges = def.maxCharges;
      if (sk.charges <= 0) return;
      sk.charges--;
      sk.cd = def.chargeRecover || def.cd;
      sk.ready = sk.charges > 0;
    } else {
      const cdMul = this.engine.profile.get('skills.cooldownReduction', 1.0);
      sk.cd = def.cd * cdMul;
      sk.ready = false;
    }

    this._applySkillEffect(p, def);
    // ★ Prazer 使用 Prazing = 可被 P 空间感知的波动；Moments 会进入 Cat Cat Catch
    if (p.charSpec && p.charSpec.prazer && this.asce && this.asce.breached && !this._momentHunt) {
      this._momentCatCatch('感知到Prazer使用技能');
    }
    this._log('【' + this.engine.i18n.t(def.name) + '】已触发', 'p');
    this.combatLog.push({
      type: 'skill_use', t: this.time,
      name: this.engine.i18n.t(def.name),
      detail: '',
    });
    this._playSFX('skill');
  }

  _applySkillEffect(p, def){
    const now = this.time;
    p.skillStates = p.skillStates || {};
    switch (def.kind) {
      case 'dash': {
        const angle = p.angle;
        const dist = def.distance || 5;
        p.body.position.x += Math.cos(angle) * dist;
        p.body.position.z += Math.sin(angle) * dist;
        break;
      }
      case 'timedBuff': {
        p.buffs = p.buffs || {};
        p.buffs[def.effect] = now + def.duration;
        break;
      }
      case 'healPercent': {
        this._healPlayer(p, p.maxHp * def.percent);
        break;
      }
      case 'taunt': {
        for (const e of this.enemies) {
          if (!e.alive) continue;
          const d = Math.hypot(p.body.position.x - e.body.position.x, p.body.position.z - e.body.position.z);
          if (d < 15) e.state = 'combat';
        }
        break;
      }
      // ===== 队长 =====
      case 'drone': this._spawnDrone(p, def); break;
      case 'inspire':
        // ★ 激励是对“队伍/无人机链路”的指挥增益，不再给玩家本人加数值或状态。
        p.skillStates.inspire = { end: now + def.duration, def };
        this._inspirePulse(p, def);
        break;
      // ===== 凯特 =====
      case 'srdispte': {
        p.skillStates.srdispte = { def, startKills: p.kills || 0, startDowns: p.downs || 0 };
        p.status.addEffect('srdispte', 0.5, 1);
        this._spawnSkillAura(p, 0xff6ec7, 1.2);
        break;
      }
      case 'catleap':
        this._catLeap(p, def);
        p._catleapUntil = now + 1.5;
        p.status.addEffect('catleap', 1.5, 1);
        this._spawnSkillAura(p, 0xffb0d8, 0.6);
        break;
      // ===== 玲娜 =====
      case 'hate':
        p.skillStates.hate = { def };
        p.status.addEffect('hate', 0.5, 1);
        this._spawnSkillAura(p, 0xff7a2a, 1.2);
        break;
      case 'suppress':
        p.skillStates.suppress = { end: now + def.duration, def };
        p.status.addEffect('suppress', def.duration, 1);
        this._suppressEnemies(p, def);
        this._spawnSkillAura(p, 0xffd24a, 0.8);
        break;
      // ===== 叶 =====
      case 'mimicArmor':
        this._startMimic(p, def);
        p.status.addEffect('mimic', def.duration, 1);
        break;
      case 'backflash':
        this._backflash(p, def);
        p.status.addEffect('backflash', def.duration, 1);
        break;
    }
  }

  // ============ 技能周期状态 ============
  _updateSkillStates(dt){
    const p = this.player;
    if (!p || !p.alive) return;
    const now = this.time;
    p.skillStates = p.skillStates || {};

    p.skillSpeedMul = 1;
    p.skillReloadMul = 1;
    p.skillFireRateMul = 1;
    p.skillAdsSpreadMul = 1;
    p.skillNegResist = 0;
    p.skillHandlingMul = 1;
    p._immuneNeg = false;

    const refresh = (id) => { if (p.status) p.status.addEffect(id, 0.25, 1); };
    const clear = (id) => { if (p.status) p.status.removeEffect(id); };

    // ===== 队长：无人机链路 / 被动 =====
    if (this.drones && this.drones[0]) refresh('drone'); else clear('drone');
    const passiveId = p.charSpec && p.charSpec.passive;
    if (passiveId === 'intuition') refresh('intuition'); else clear('intuition');
    if (passiveId === 'adapt') refresh('adapt'); else clear('adapt');

    const ins = p.skillStates.inspire;
    if (ins && now >= ins.end) delete p.skillStates.inspire;
    clear('inspire'); // 激励不挂在玩家本人身上，避免误以为自我增益

    const sup = p.skillStates.suppress;
    if (sup && now >= sup.end) {
      delete p.skillStates.suppress;
      clear('suppress');
      this._log('压制结束', 'y');
    } else if (sup) {
      refresh('suppress');
      p.skillFireRateMul *= 1.1;
      p.skillHandlingMul *= 1.1;
    } else clear('suppress');
    if (p._catleapUntil && now < p._catleapUntil) {
      refresh('catleap');
      p.skillSpeedMul *= 1.15;
    } else clear('catleap');
    if (p._backflashUntil && now < p._backflashUntil) refresh('backflash'); else clear('backflash');

    const srd = p.skillStates.srdispte;
    if (srd) {
      refresh('srdispte');
      p.coupling = Math.max(0, p.coupling - (srd.def.drain || 2) * dt);
      p.skillSpeedMul *= (srd.def.speedMul || 1.32);
      p.skillHandlingMul *= (srd.def.handlingMul || 1.25);
      p.skillAdsSpreadMul *= (srd.def.adsSpreadMul || 0.4);
      if (p.coupling <= 0) {
        delete p.skillStates.srdispte;
        clear('srdispte');
        const kills = (p.kills || 0) - (srd.startKills || 0);
        const downs = (p.downs || 0) - (srd.startDowns || 0);
        this._healPlayer(p, Math.min(0.6, 0.08 * (kills + downs)) * p.status.maxBlood);
        p._weaknessUntil = now + 10;
        p.status.addEffect('weakness', 10, 1);
        this._log('Srdispte 结束：精力虚弱（开镜/散布/视野惩罚 10 秒）', 'y');
      }
    } else clear('srdispte');

    const hate = p.skillStates.hate;
    if (hate) {
      refresh('hate');
      p.coupling = Math.max(0, p.coupling - (hate.def.drain || 3) * dt);
      p.skillSpeedMul *= (hate.def.speedMul || 1.45);
      p.skillHandlingMul *= (hate.def.handlingMul || 1.2);
      p.skillReloadMul *= (hate.def.reloadMul || 0.3);
      p.skillFireRateMul *= (hate.def.fireRateMul || 1.5);
      p._immuneNeg = true;
      if (p.coupling <= 0) {
        delete p.skillStates.hate;
        clear('hate');
        p.status.blood = Math.max(1, p.status.blood * (1 - (hate.def.bloodCost || 0.12)));
        for (const eff of p.status.effects.values()) eff.duration += (hate.def.extendDebuff || 6);
        p._hateBacklashUntil = now + 10;
        p.status.addEffect('hate_backlash', 10, 1);
        this._log('Hate 结束：血液反噬（移速/射击/换弹下降 10 秒）', 'r');
      }
    } else clear('hate');

    if (p._weaknessUntil && now < p._weaknessUntil) {
      refresh('weakness');
      p.skillSpeedMul *= 0.8;
      p.skillHandlingMul *= 0.8;
      p.skillAdsSpreadMul *= 1.5;
      p.skillReloadMul *= 1.15;
    } else clear('weakness');
    if (p._hateBacklashUntil && now < p._hateBacklashUntil) {
      refresh('hate_backlash');
      p.skillSpeedMul *= 0.85;
      p.skillAdsSpreadMul *= 1.3;
      p.skillReloadMul *= 1.2;
      p.skillHandlingMul *= 0.8;
    } else clear('hate_backlash');
    if (p._flashbackUntil && now < p._flashbackUntil) {
      refresh('flashback');
      p.skillSpeedMul *= 0.85;
      p.skillAdsSpreadMul *= 1.4;
      p.skillReloadMul *= 1.15;
    } else clear('flashback');
    if (p._stressUntil) {
      if (now >= p._stressUntil) {
        p._stressUntil = 0;
        clear('stress');
        p._weaknessUntil = Math.max(p._weaknessUntil || 0, now + 6);
      } else {
        refresh('stress');
        p.skillSpeedMul *= 1.15;
        p.skillHandlingMul *= 1.2;
        p.skillAdsSpreadMul *= 0.8;
        p.skillNegResist = Math.max(p.skillNegResist, 0.3);
      }
    } else clear('stress');
    if (p._speedBuffUntil && now < p._speedBuffUntil) p.skillSpeedMul *= 1.2;
    if (p._coveyUntil && now < p._coveyUntil) {
      p.skillNegResist = Math.max(p.skillNegResist, 0.35);
      p.skillSpeedMul *= 1.12;
    }

    if (p._mimicUntil && now >= p._mimicUntil) this._endMimic(p);
    if (p._mimicUntil && now < p._mimicUntil) {
      refresh('mimic');
      p.skillSpeedMul *= (p._mimicSpeedMul || 0.72);
    } else clear('mimic');

    if ((p._coveyLayers || 0) > 0 || (p._coveyUntil && now < p._coveyUntil)) refresh('covey'); else clear('covey');

    this._updateSkillFX(p);
  }

  // 技能持续期间的屏幕边缘氛围光 + 流动能量线
  _updateSkillFX(p){
    const fx = document.getElementById('fx-skill');
    const lines = document.getElementById('fx-skill-lines');
    if (!fx) return;

    let color = '';
    let edge = '';
    let lineColor = '';
    let fast = false;
    let aura = null;
    if (p.skillStates && p.skillStates.srdispte) {
      color = 'rgba(255,90,190,.42)'; edge = 'inset 0 0 110px 22px rgba(255,80,180,.42)';
      lineColor = 'rgba(255,120,210,.6)'; fast = true; aura = 0xff6ec7;
    } else if (p.skillStates && p.skillStates.hate) {
      color = 'rgba(255,120,30,.42)'; edge = 'inset 0 0 110px 22px rgba(255,110,20,.42)';
      lineColor = 'rgba(255,150,50,.6)'; fast = true; aura = 0xff7a2a;
    } else if (p._mimicUntil && this.time < p._mimicUntil) {
      color = 'rgba(255,210,80,.36)'; edge = 'inset 0 0 100px 18px rgba(255,210,80,.38)';
      lineColor = 'rgba(255,225,120,.55)'; aura = 0xffd85a;
    } else if (p.skillStates && p.skillStates.inspire) {
      color = 'rgba(90,255,150,.26)'; edge = 'inset 0 0 90px 14px rgba(90,255,150,.3)';
      lineColor = 'rgba(120,255,170,.45)'; aura = 0x66ff99;
    } else if (p._stressUntil) {
      color = 'rgba(90,180,255,.28)'; edge = 'inset 0 0 90px 14px rgba(90,180,255,.3)';
      lineColor = 'rgba(120,200,255,.45)'; aura = 0x66bbff;
    } else if (p._backflashUntil && this.time < p._backflashUntil) {
      color = 'rgba(255,220,120,.3)'; edge = 'inset 0 0 100px 18px rgba(255,230,140,.34)';
      lineColor = 'rgba(255,235,160,.55)'; aura = 0xffe08a;
    } else if (p._hateBacklashUntil && this.time < p._hateBacklashUntil) {
      color = 'rgba(160,20,20,.34)'; edge = 'inset 0 0 110px 22px rgba(170,15,15,.42)';
      lineColor = 'rgba(220,60,50,.5)'; fast = true; aura = 0xa01010;
    } else if (p._weaknessUntil && this.time < p._weaknessUntil) {
      color = 'rgba(80,120,160,.26)'; edge = 'inset 0 0 90px 16px rgba(70,110,150,.34)';
      lineColor = 'rgba(120,170,210,.4)'; aura = 0x4a7aa0;
    } else if (p._controllingDrone || (this.drones && this.drones[0])) {
      color = 'rgba(80,200,255,.22)'; edge = 'inset 0 0 90px 14px rgba(80,200,255,.24)';
      lineColor = 'rgba(120,225,255,.4)'; aura = 0x66ccff;
    } else if (p.skillStates && p.skillStates.suppress) {
      color = 'rgba(255,200,80,.2)'; edge = 'inset 0 0 80px 12px rgba(255,200,80,.22)';
      lineColor = 'rgba(255,220,120,.4)'; aura = 0xffd24a;
    }

    fx.style.boxShadow = edge;
    fx.style.background = color ? `radial-gradient(circle at 50% 50%, transparent 58%, ${color} 100%)` : '';
    fx.style.opacity = edge ? '1' : '0';
    if (lines) {
      if (color) {
        lines.style.setProperty('--sk-color', lineColor);
        lines.classList.add('on');
        lines.classList.toggle('fast', fast);
      } else {
        lines.classList.remove('on');
        lines.classList.remove('fast');
      }
    }
    p._activeAuraColor = aura;
  }

  // 技能/状态激活瞬间：脚下扩散光环 + 竖向能量柱（廉价但有效）
  _spawnSkillAura(p, color, duration = 1.0){
    if (!p || !p.body) return;
    if (!this._replayFxMuted) {
      this._recordReplayFx('aura', {
        x: p.body.position.x,
        y: p.body.position.y,
        z: p.body.position.z,
        halfH: p.body.halfH || 0.9,
        color: color || 0xffffff,
        duration,
      });
    }
    const scene = this.engine.renderer.scene;
    const group = new THREE.Group();
    const ringMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.6, 1.0, 36), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.05;
    group.add(ring);
    const pillarMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false });
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.4, 3.2, 20, 1, true), pillarMat);
    pillar.position.y = 1.6;
    group.add(pillar);
    const footY = p.body.position.y - (p.body.halfH || 0.9) + 0.05;
    group.position.set(p.body.position.x, footY, p.body.position.z);
    scene.add(group);
    const start = performance.now();
    const life = Math.max(300, duration * 1000);
    const step = () => {
      const t = (performance.now() - start) / life;
      if (t >= 1) {
        scene.remove(group);
        ring.geometry.dispose(); ringMat.dispose();
        pillar.geometry.dispose(); pillarMat.dispose();
        return;
      }
      ring.scale.setScalar(1 + t * 5);
      ringMat.opacity = 0.85 * (1 - t);
      pillar.scale.set(1 + t * 0.6, 1 + t * 0.2, 1 + t * 0.6);
      pillarMat.opacity = 0.28 * (1 - t);
      group.rotation.y += 0.04;
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  // ===== 队长：激励（仅对队友生效）=====
  _inspirePulse(p, def){
    const radius = def.radius || 36;
    const duration = def.duration || 9;
    let buffed = 0;
    // 当前版本为单人战局，allies 默认为空；保留通用逻辑，后续加入队友/无人机链路时直接生效。
    for (const a of (this.allies || [])) {
      if (!a || !a.alive || !a.status) continue;
      const d = Math.hypot(a.body.position.x - p.body.position.x, a.body.position.z - p.body.position.z);
      if (d > radius) continue;
      a.status.addEffect('inspire', duration, 1);
      a._inspireUntil = this.time + duration;
      a._inspireNegResist = def.negativeResist || 0.35;
      a._inspireHandling = def.handlingBonus || 0.3;
      buffed++;
    }
    // 无人机视为链路单位，激励期间获得更远扫描半径
    if (this.drones && this.drones[0]) this.drones[0].inspireUntil = this.time + duration;
    for (let i = 0; i < 3; i++) {
      setTimeout(() => {
        if (p && p.body) this._spawnSkillAura(p, 0x66ff99, 0.55);
      }, i * 90);
    }
    this._log(buffed > 0
      ? ('激励脉冲：' + buffed + ' 名队友获得增益，无人机扫描增强')
      : '激励脉冲：附近没有队友，仅维持无人机链路增益', buffed > 0 ? 'p' : 'y');
  }

  // ===== 玲娜：压制 =====
  _suppressEnemies(p, def){
    const radius = def.radius || 22;
    const halfCone = (def.cone || Math.PI) / 2;
    let hit = 0;
    for (const e of this.enemies) {
      if (!e.alive || e.isAlly) continue;
      const dx = e.body.position.x - p.body.position.x;
      const dz = e.body.position.z - p.body.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist > radius) continue;
      let ang = Math.atan2(dz, dx);
      let diff = Math.abs(ang - p.angle);
      if (diff > Math.PI) diff = Math.PI * 2 - diff;
      if (diff > halfCone) continue;
      e.suppressedUntil = Math.max(e.suppressedUntil || 0, this.time + (def.duration || 7));
      e.suppressedBy = p;
      e._burstSpread = Math.min(3.2, (e._burstSpread || 1) + 0.9);
      if (e.status) e.status.addEffect('suppressed', def.duration || 7, 1);
      this._spawnSkillAura(e, 0xffd24a, 0.5);
      hit++;
    }
    this._log('压制生效：' + hit + ' 名敌人被压制', hit ? 'p' : 'y');
  }

  _healPlayer(p, amount){
    if (!p || !p.status || amount <= 0) return;
    p.status.blood = Math.min(p.status.maxBlood, p.status.blood + amount);
    for (const k in p.status.parts) {
      const part = p.status.parts[k];
      if (part.hp < part.maxHp) part.hp = Math.min(part.maxHp, part.hp + amount * 0.02);
    }
    p.status.updateOverallHealth();
  }

  // ===== 队长：侦察无人机 =====
  _spawnDrone(p, def){
    this.drones = this.drones || [];
    for (const d of this.drones) this._removeDrone(d);
    this.drones = [];
    const group = new THREE.Group();
    const geo = new THREE.BoxGeometry(0.55, 0.22, 0.55);
    const mat = new THREE.MeshStandardMaterial({ color: 0x66ccff, emissive: 0x1a3a55, emissiveIntensity: 0.8, metalness: 0.6, roughness: 0.35 });
    const body = new THREE.Mesh(geo, mat);
    group.add(body);
    // 四旋翼
    for (const [sx, sz] of [[-0.42, -0.42], [0.42, -0.42], [-0.42, 0.42], [0.42, 0.42]]) {
      const rotor = new THREE.Mesh(
        new THREE.CylinderGeometry(0.2, 0.2, 0.03, 12),
        new THREE.MeshBasicMaterial({ color: 0x9fe8ff, transparent: true, opacity: 0.7 })
      );
      rotor.position.set(sx, 0.08, sz);
      group.add(rotor);
    }
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.7, 0.9, 24),
      new THREE.MeshBasicMaterial({ color: 0x66ccff, transparent: true, opacity: 0.55, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = -0.18;
    group.add(ring);
    let sy = p.body.position.y + (def.deployHeight || 10);
    // 如果玩家在室内，向上找到不被屋顶/夹层挡住的高度再放飞
    while (sy < 55 && this._droneBlocked(p.body.position.x, sy, p.body.position.z)) sy += 2;
    group.position.set(p.body.position.x, sy, p.body.position.z);
    this.engine.renderer.scene.add(group);
    const d = {
      mesh: group, owner: p,
      battery: 100, maxBattery: 100,
      durability: def.maxDurability || 70, maxDurability: def.maxDurability || 70,
      markTimer: 0, def, alive: true, attackCd: 0, spawnT: this.time,
      // 电磁加固（不是免疫）：EMP 只按 empResist 折算耐久损失
      empHardened: def.empHardened !== false,
      empResist: typeof def.empResist === 'number' ? def.empResist : 1,
      payload: { frag: 2, emp: 2 },
    };
    this.drones.push(d);
    this._droneMark(d);
    if (p.status) p.status.addEffect('drone', 1.0, 1);
    this._spawnSkillAura(p, 0x66ccff, 1.2);
    this._log('侦察无人机已升空：小地图将标记附近敌人，按 Y 接管操控', 'p');
  }

  // ★ 标记唯一入口：同阵营 AI 通过 markedFaction 共享“已发现目标”的位置情报。
  //   以后敌方无人机/敌方侦察技能只要用同一个方法标记，敌方 AI 也会自动使用。
  _markEntity(target, duration, by, faction = 'player') {
    if (!target || !target.alive) return;
    target.markedUntil = Math.max(target.markedUntil || 0, this.time + Math.max(0.1, duration || 0));
    target.markedBy = by || 'mark';
    if (faction === 'all') target.markedAllFactions = true;
    else target.markedFaction = faction;
  }

  _droneMark(d, silent = false){
    const R = (d.def.markRadius || 45) + (d.inspireUntil && this.time < d.inspireUntil ? 12 : 0);
    const hold = (d.def.markInterval || 5) + 2.5;
    let found = 0;
    for (const e of this.enemies) {
      if (!e.alive || e.isAlly) continue; // 无人机只标记敌对目标，不把队友框出来
      const ex = e.body.position.x, ey = e.body.position.y + 0.4, ez = e.body.position.z;
      const dx = ex - d.mesh.position.x, dy = ey - d.mesh.position.y, dz = ez - d.mesh.position.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist > R) continue;
      // 无人机不能隔墙透视：墙体/屋顶挡住的目标不标记
      const blocked = this.physics.raycast(
        d.mesh.position.x, d.mesh.position.y, d.mesh.position.z,
        dx, dy, dz, dist,
        body => body.userData && body.userData.type === 'obstacle'
      );
      if (blocked) continue;
      found++;
      this._markEntity(e, hold, 'drone', 'player');
      e.warnings = e.warnings || [];
      if (!silent && (!e._lastDroneWarn || this.time - e._lastDroneWarn > 6)) {
        e._lastDroneWarn = this.time;
        e.warnings.push({ title: '位置暴露', context: '被侦察无人机标记', level: d.def.alertLevel || 3, t: this.time });
        if (e.warnings.length > 4) e.warnings.shift();
      }
      const alertness = (e.spec && e.spec.alertness) || 1;
      if (alertness >= (d.def.alertLevel || 3)) {
        e.awareness = Math.min(1.2, e.awareness + (silent ? 0.01 : 0.12));
      }
    }
    if (!silent && (!d._lastMarkLog || this.time - d._lastMarkLog > 15)) {
      d._lastMarkLog = this.time;
      if (found > 0) this._log('无人机标记 ' + found + ' 个目标', 'p');
      else this._log('无人机未发现目标', 'y');
    }
  }

  _updateDrones(dt){
    if (!this.drones) return;
    for (let i = this.drones.length - 1; i >= 0; i--) {
      const d = this.drones[i];
      const p = d.owner;
      if (!p || !p.alive) { this._removeDrone(d); this.drones.splice(i, 1); continue; }
      // 退出操控后停在原地悬停，不会自动飞回玩家/初始释放点
      if (!p._controllingDrone) {
        d.mesh.position.y += Math.sin(this.time * 1.8 + (d.spawnT || 0)) * 0.06 * dt;
      }
      d.mesh.rotation.y += dt * 1.5;
      if (d.empGlitch) d.empGlitch = Math.max(0, d.empGlitch - dt * 0.35);
      d.battery -= (d.def.batteryDrain || 3.3) * dt;
      d.markTimer -= dt;
      if (d.markTimer <= 0) {
        d.markTimer = d.def.markInterval || 8;
        this._droneMark(d);
      }
      if (d.battery <= 0) {
        this._log('侦察无人机电量耗尽', 'y');
        this._destroyDrone(d);
        continue;
      }
      if (d.durability <= 0) {
        this._destroyDrone(d);
        continue;
      }
    }
  }

  _toggleDroneControl(){
    const p = this.player;
    if (!p || !p.alive) return;
    if (p.status && p.status.isDowned()) {
      this._log('倒地状态无法操控无人机', 'y');
      return;
    }
    if (!this.drones || !this.drones[0]) {
      this._log('当前没有可用无人机，先使用「侦察无人机」技能', 'y');
      return;
    }
    if (p._controllingDrone) {
      this._exitDroneControl('退出无人机操控');
      return;
    }
    p._controllingDrone = true;
    // ★ 无人机视角不继承玩家第一人称枪模/配件：否则枪灯和激光会“粘”在无人机上
    if (p.weaponGroup) p.weaponGroup.visible = false;
    if (this._laserBeam) this._laserBeam.visible = false;
      if (this._laserBeam2) this._laserBeam2.visible = false;
    if (this._laserDot) this._laserDot.visible = false;
      if (this._laserDot2) this._laserDot2.visible = false;
    if (this._flashLight) this._flashLight.visible = false;
      if (this._flashLight2) this._flashLight2.visible = false;
    if (this._flashCone) this._flashCone.visible = false;
    // 无人机视角固定广角，避免带着开镜倍率进入无人机
    if (this.engine.renderer && this.engine.renderer.camera) {
      const cam = this.engine.renderer.camera;
      cam.fov = 72;
      cam.updateProjectionMatrix();
    }
    // 接管时继承无人机自身的电磁干扰余波（例如 EMP 时玩家没在操控）
    const d0 = this.drones && this.drones[0];
    if (d0 && d0.empGlitch) this._droneFeedGlitch = Math.max(this._droneFeedGlitch || 0, d0.empGlitch);
    // 无人机视角下恢复玩家模型，让操控者能看到自己的角色站在释放点
    if (p.mesh) p.mesh.visible = true;
    const hud = document.getElementById('hud');
    if (hud) hud.classList.add('drone-mode');
    const dh = document.getElementById('drone-hud');
    if (dh) dh.classList.add('on');
    p.ads = false;
    p._throwAiming = false;
    p.activeThrowable = null;
    this._clearThrowPreview();
    this._removeHeldThrowable();
    const app = this.engine.app;
    const isTouch = app && (app.platform === 'mobile' || (app.platform === 'auto' && 'ontouchstart' in window));
    this._log(isTouch
      ? '进入无人机操控：左侧摇杆平移 / 「升」「降」/ 点「退出」返回'
      : '进入无人机操控：WASD 平移 / 空格上升 / C 下降 / Y 退出', 'p');
    this._spawnSkillAura(p, 0x66ccff, 0.8);
    this._updateMobileButtons();
  }

  // 统一退出无人机操控。本体被攻击、倒地、无人机失联都走这里，
  // 保证 HUD、相机、移动端按钮不会残留“操控中”状态。
  _exitDroneControl(reason){
    const p = this.player;
    if (!p || !p._controllingDrone) return false;
    p._controllingDrone = false;
    this._clearDroneFeed();
    // 回到第一人称：隐藏自己的身体，避免遮挡视线/穿模
    if (p.mesh) p.mesh.visible = false;
    // 恢复玩家枪模（按当前武器/配件重建一次，避免无人机期间换枪导致外观过期）
    if (p.weaponGroup) {
      p._vmKey = null;
      this._ensureViewmodel();
    }
    if (this._flashLight) this._flashLight.visible = false;
      if (this._flashLight2) this._flashLight2.visible = false;
    if (this._flashCone) this._flashCone.visible = false;
    const hud = document.getElementById('hud');
    if (hud) hud.classList.remove('drone-mode');
    const dh = document.getElementById('drone-hud');
    if (dh) dh.classList.remove('on');
    if (this.engine.cameraCtl && this.engine.cameraCtl.resetDeathPose) {
      this.engine.cameraCtl.resetDeathPose();
    }
    if (this.engine.renderer && this.engine.renderer.camera) {
      const cam = this.engine.renderer.camera;
      cam.fov = 60;
      cam.updateProjectionMatrix();
    }
    if (reason) this._log(reason, 'y');
    this._updateMobileButtons();
    return true;
  }

  // 手动操控：WASD 水平移动，空格升 / C 降，Y 退出；玩家本体原地不动
  _updateDroneControl(dt, e, p){
    const d = this.drones && this.drones[0];
    if (!d) { this._exitDroneControl('无人机失联，操控中断'); return; }
    const mv = e.input.getMoveVector ? e.input.getMoveVector() : { x: 0, z: 0 };
    const yaw = e.cameraCtl.yaw;
    const fx = Math.sin(yaw), fz = -Math.cos(yaw);
    const rx = Math.cos(yaw), rz = Math.sin(yaw);
    const speed = 14;
    const cruise = Math.max(0.35, Math.min(1, d.battery / 25));
    const half = (this.mapSpec ? this.mapSpec.size : 200) / 2 - 2;
    const clampX = (v) => Math.max(-half, Math.min(half, v));
    const clampZ = (v) => Math.max(-half, Math.min(half, v));
    const ox = d.mesh.position.x, oy = d.mesh.position.y, oz = d.mesh.position.z;
    const nx = clampX(ox + (rx * mv.x + fx * (-mv.z)) * speed * cruise * dt);
    const nz = clampZ(oz + (rz * mv.x + fz * (-mv.z)) * speed * cruise * dt);
    const up = e.input.isActive('jump') || e.input.keys.has(' ') || e.input.keys.has('Space');
    const down = e.input.isActive('crouch') || e.input.keys.has('c') || e.input.keys.has('C');
    let ny = oy + (up ? 10 * dt : 0) - (down ? 10 * dt : 0);
    ny = Math.max(1.2, Math.min(55, ny));
    // 与建筑/掩体做实体碰撞，不能穿模
    if (!this._droneBlocked(nx, ny, nz)) {
      d.mesh.position.set(nx, ny, nz);
    } else {
      if (!this._droneBlocked(nx, oy, oz)) d.mesh.position.x = nx;
      if (!this._droneBlocked(d.mesh.position.x, oy, nz)) d.mesh.position.z = nz;
      if (!this._droneBlocked(d.mesh.position.x, ny, d.mesh.position.z)) d.mesh.position.y = ny;
    }
    // 机身随移动倾斜，给一点“在飞”的反馈
    d.mesh.rotation.x += ((-mv.z * 0.35) - d.mesh.rotation.x) * Math.min(1, dt * 6);
    d.mesh.rotation.z += ((-mv.x * 0.35) - d.mesh.rotation.z) * Math.min(1, dt * 6);
    p.body.velocity.x = 0;
    p.body.velocity.z = 0;
    // 操控中持续标记，避免无人机飞到敌人头顶却不刷新
    if (this.time - (d._lastMarkAt || 0) > 0.5) {
      d._lastMarkAt = this.time;
      this._droneMark(d, true);
    }
  }

  _droneBlocked(x, y, z) {
    for (const obs of this.obstacles) {
      const b = obs.body;
      if (!b || b.shape !== 'aabb') continue;
      const y0 = b.yMin !== null && b.yMin !== undefined ? b.yMin : 0;
      const y1 = b.yMax !== null && b.yMax !== undefined ? b.yMax : (b.position.y + (b.height || 0) / 2);
      if (y < y0 - 0.25 || y > y1 + 0.35) continue;
      if (Math.abs(x - b.position.x) < (b.halfW || 0) + 0.35 &&
          Math.abs(z - b.position.z) < (b.halfD || 0) + 0.35) return true;
    }
    return false;
  }

  // 无人机攻击键：光学标记/照射，不再沿用人类的枪械开火
  _droneScanAttack(p){
    const d = this.drones && this.drones[0];
    if (!d || !d.alive) return;
    if (d.attackCd && this.time < d.attackCd) return;
    d.attackCd = this.time + 0.75;
    const cam = this.engine.renderer.camera;
    const origin = new THREE.Vector3();
    cam.getWorldPosition(origin);
    const dir = new THREE.Vector3();
    cam.getWorldDirection(dir);
    const hit = this.physics.raycast(origin.x, origin.y, origin.z, dir.x, dir.y, dir.z, 80,
      body => body.userData && (body.userData.type === 'enemy' || body.userData.type === 'obstacle'));
    const end = hit ? hit.point : origin.clone().add(dir.clone().multiplyScalar(80));
    this._spawnTracer(origin.x, origin.y, origin.z, end.x, end.y, end.z, 0x66e8ff);
    if (hit && hit.body.userData.type === 'enemy') {
      const e = hit.body.userData.ref;
      if (e.isAlly) return; // 别用无人机照射自己的队友
      this._markEntity(e, 12, 'drone_scan', 'player');
      if (e.status) e.status.addEffect('suppressed', 3, 1);
      this._spawnFlashFX(end.x, end.y, end.z, 0x66e8ff);
      this._hitMarker(false);
      this._log('无人机光学标记：' + this.engine.i18n.t(e.spec.name) + '（12 秒）', 'p');
    } else if (hit) {
      this._spawnSpark(end.x, end.y, end.z);
    }
  }

  // 无人机自带的投掷物：2 枚手雷 + 2 枚 EMP
  _droneThrowPayload(p, type) {
    const d = this.drones && this.drones[0];
    if (!d || !d.alive || !d.payload) return;
    const left = d.payload[type] || 0;
    if (left <= 0) { this._log('无人机' + (type === 'frag' ? '手雷' : 'EMP') + '已用尽', 'y'); return; }
    d.payload[type] = left - 1;
    const defId = type === 'emp' ? 'emp' : 'frag';
    const def = this.engine.content.get('nade', defId);
    if (!def) return;
    const cam = this.engine.renderer.camera;
    const dir = new THREE.Vector3();
    cam.getWorldDirection(dir);
    const origin = new THREE.Vector3(d.mesh.position.x, d.mesh.position.y - 0.25, d.mesh.position.z);
    const geo = new THREE.SphereGeometry(0.16, 8, 6);
    const mat = new THREE.MeshStandardMaterial({ color: def.color || 0x3a3a3a, metalness: 0.4, roughness: 0.6 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(origin);
    this.engine.renderer.scene.add(mesh);
    this.projectiles.push({
      owner: p, mesh,
      pos: origin.clone(),
      vel: new THREE.Vector3(dir.x * 14, dir.y * 14 + 1.0, dir.z * 14),
      fuse: def.fuse || 2,
      damage: def.damage || 0,
      radius: def.radius || 8,
      def, effect: def.effect,
      name: this.engine.i18n.t(def.name),
    });
    this._spawnFlashFX(origin.x, origin.y, origin.z, 0x66e8ff);
    this._log('无人机投下 ' + this.engine.i18n.t(def.name) + '（剩余 ' + d.payload[type] + '）', 'p');
  }


  _destroyDrone(d){
    if (!d || !d.alive) return;
    d.alive = false;
    const p = this.player;
    if (p && p._controllingDrone) {
      p._controllingDrone = false;
      this._clearDroneFeed();
      if (p.mesh) p.mesh.visible = false;
      const hud = document.getElementById('hud');
      if (hud) hud.classList.remove('drone-mode');
      const dh = document.getElementById('drone-hud');
      if (dh) dh.classList.remove('on');
      this._log('无人机失联，返回本体视角', 'r');
    }
    const ox = d.mesh.position.x, oy = d.mesh.position.y, oz = d.mesh.position.z;
    this._spawnFlashFX(ox, oy, oz, 0xff8844);
    // ★ 无人机被击毁：机上剩余实弹从坠毁点被抛出后殉爆，而不是留一个可搜刮盒子。
    //   弹体走真实 projectiles 物理（会下落/碰墙/引爆），EMP 也会真的炸出电磁场。
    const defs = [];
    if (d.payload) {
      for (const type of Object.keys(d.payload)) {
        const n = Math.max(0, d.payload[type] | 0);
        const defId = type === 'emp' ? 'emp' : (type === 'frag' ? 'frag' : type);
        for (let i = 0; i < n; i++) defs.push(defId);
        d.payload[type] = 0;
      }
    }
    for (let i = 0; i < defs.length; i++) {
      const defId = defs[i];
      const def = this.engine.content.get('nade', defId);
      if (!def) continue;
      const ang = Math.random() * Math.PI * 2;
      const sp = 3 + Math.random() * 5;
      const start = new THREE.Vector3(ox + Math.cos(ang) * 0.25, oy, oz + Math.sin(ang) * 0.25);
      const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.14, 8, 6),
        new THREE.MeshStandardMaterial({ color: def.color || 0x3a3a3a, metalness: 0.5, roughness: 0.5 })
      );
      mesh.position.copy(start);
      this.engine.renderer.scene.add(mesh);
      this.projectiles.push({
        owner: d.owner || this.player, mesh,
        pos: start.clone(),
        vel: new THREE.Vector3(Math.cos(ang) * sp, 1.2 + Math.random() * 2.2, Math.sin(ang) * sp),
        fuse: 0.55 + Math.random() * 0.85,
        damage: def.damage || 0,
        radius: def.radius || 6,
        def, effect: def.effect || 'frag',
        trigger: 'timed',
        fragments: def.fragmentCount || 6,
        life: 8,
        name: this.engine.i18n.t(def.name),
        prev: start.clone(),
        startPos: start.clone(),
        bornAt: this.time,
        armed: true,
      });
    }
    this._spawnExplosionFX(ox, oy, oz);
    this._playSFXAt('explosion', ox, oz, { volume: 0.9, maxDist: 140 });
    this._log(defs.length
      ? '无人机被击毁：' + defs.length + ' 枚机载实弹被抛出，随即殉爆'
      : '无人机被击毁：机载弹药已打空，残骸在空中解体', 'r');
    this._removeDrone(d);
    if (this.drones) {
      const i = this.drones.indexOf(d);
      if (i >= 0) this.drones.splice(i, 1);
    }
    this._updateMobileButtons();
  }

  _removeDrone(d){
    this.engine.renderer.scene.remove(d.mesh);
    d.mesh.traverse(obj => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        if (Array.isArray(obj.material)) obj.material.forEach(m => m.dispose());
        else obj.material.dispose();
      }
    });
  }

  // ===== 通用平滑位移 =====
  _startDash(p, dx, dz, dist, duration, lift = 0) {
    const len = Math.hypot(dx, dz) || 1;
    const half = (this.mapSpec ? this.mapSpec.size : 120) / 2 - 2;
    let useDist = dist;
    // 冲刺不能穿墙：用膝盖/腰/胸三条水平射线取最近障碍，再按身体半径内缩。
    // 只测腰高会从矮墙上方“滑过去”，只测脚底又会漏掉窗台。
    const radius = Math.max(0.35, p.body.radius || 0.8);
    let hitT = Infinity;
    for (const yOff of [0.35, 1.0, 1.65]) {
      const hit = this.physics.raycast(
        p.body.position.x, p.body.position.y + yOff - (p.body.halfH || 1.2), p.body.position.z,
        dx / len, 0, dz / len, dist,
        body => body.userData && body.userData.type === 'obstacle'
      );
      if (hit) hitT = Math.min(hitT, hit.t);
    }
    if (hitT < Infinity) useDist = Math.max(0.2, hitT - radius - 0.08);
    useDist = Math.min(dist, useDist);
    const tx = Math.max(-half, Math.min(half, p.body.position.x + dx / len * useDist));
    const tz = Math.max(-half, Math.min(half, p.body.position.z + dz / len * useDist));
    p._dash = {
      sx: p.body.position.x,
      sz: p.body.position.z,
      tx, tz,
      t: 0,
      dur: Math.max(0.08, duration || 0.18),
    };
    p._dashGraceUntil = this.time + 0.35;
    if (lift > 0) {
      p.body.velocity.y = lift;
      p.body.wake();
    }
  }

  _updateDash(p, dt) {
    const d = p._dash;
    if (!d) return false;
    d.t += dt;
    const k = Math.min(1, d.t / d.dur);
    const e = 1 - Math.pow(1 - k, 3); // ease-out：先快后慢，像滑步
    p.body.position.x = d.sx + (d.tx - d.sx) * e;
    p.body.position.z = d.sz + (d.tz - d.sz) * e;
    p.body.velocity.x = 0;
    p.body.velocity.z = 0;
    if (k >= 1) p._dash = null;
    return true;
  }

  // ===== 凯特：猫跃 =====
  _catLeap(p, def){
    let ax = Math.cos(p.angle), az = Math.sin(p.angle);
    const mv = this.engine.input.getMoveVector ? this.engine.input.getMoveVector() : null;
    if (mv && (Math.abs(mv.x) + Math.abs(mv.z) > 0.1)) {
      const yaw = this.engine.cameraCtl.yaw;
      const fx = Math.sin(yaw), fz = -Math.cos(yaw);
      const rx = Math.cos(yaw), rz = Math.sin(yaw);
      ax = rx * mv.x + fx * -mv.z;
      az = rz * mv.x + fz * -mv.z;
    }
    const ratio = p._leapRatio !== undefined ? p._leapRatio : 1;
    const dist = (def.leap || 6) * ratio;
    this._startDash(p, ax, az, dist, 0.20, 2.8);
  }

  // ===== 叶：拟载护甲 =====
  _startMimic(p, def){
    if (!p.armor) p.armor = {};
    // ★ 直接保存原护具对象引用：JSON 深拷贝会丢掉 item 引用和 dur getter，
    //   导致拟载结束后原护甲耐久与背包数据脱钩。
    p._mimicBackup = {
      shell: p.armor.shell || null,
      visor: p.armor.visor || null,
      fiber: p.armor.fiber || null,
      plate: p.armor.plate || null,
    };
    const lv = def.armorLv || 7;
    const dur = def.durability || 520;
    p.armor = {
      shell: { lv, dur, max: dur, mimic: true, red: 0.99 },
      visor: { lv, dur, max: dur, mimic: true, red: 0.99 },
      fiber: { lv, dur, max: dur, mimic: true, red: 0.99 },
      plate: { lv, dur, max: dur, mimic: true, red: 0.99 },
    };
    p._mimicUntil = this.time + (def.duration || 25);
    p._mimicLock = true;
    p._mimicSpeedMul = def.speedMul || 0.72;
    p.status.addEffect('mimic', def.duration || 25, 1);
    // 背包开着时立刻重绘，让四个护具槽马上变成金色锁定拟载
    const bu = this.engine.app && this.engine.app.bagUI;
    if (bu && bu.open) bu.refresh();
    this._spawnSkillAura(p, 0xffd85a, 1.6);
    this._log('闪耀回归：BYinC 拟载展开（Lv7 / ' + dur + ' 耐久）', 'p');
  }

  _endMimic(p){
    p._mimicUntil = 0;
    p._mimicLock = false;
    p._mimicSpeedMul = 1;
    if (p._mimicBackup) {
      p.armor = {
        shell: p._mimicBackup.shell || { lv: 0, dur: 0, max: 0 },
        visor: p._mimicBackup.visor || { lv: 0, dur: 0, max: 0 },
        fiber: p._mimicBackup.fiber || { lv: 0, dur: 0, max: 0 },
        plate: p._mimicBackup.plate || { lv: 0, dur: 0, max: 0 },
      };
      p._mimicBackup = null;
    }
    if (p.status) p.status.removeEffect('mimic');
    const bu = this.engine.app && this.engine.app.bagUI;
    if (bu && bu.open) bu.refresh();
    this._log('闪耀回归结束：原护具已恢复', 'y');
  }

  // ===== 叶：背闪 =====
  _backflash(p, def){
    const radius = def.flashRadius || 12;
    const flashDur = def.flashDuration || 4.2;
    const peak = def.flashPeak || 1.0;
    // 与闪光弹共用同一套距离/视线衰减、光场和强光刺眼逻辑；自身被排除
    const res = this._applyFlash(p.body.position.x, p.body.position.z, radius, flashDur, peak, p, p.body.position.y + 1.4, true);
    this._spawnLightField(p.body.position.x, p.body.position.y + 1.4, p.body.position.z, radius, peak, 0xfff2b0);
    this._spawnFlashFX(p.body.position.x, p.body.position.y + 1.4, p.body.position.z, 0xffffff);
    // 让玩家清楚看到被闪到的敌人：白色光球 + 状态图标
    for (const e of this.enemies) {
      if (!e.alive || e === p || (p.isAlly && e.isAlly)) continue;
      const d = Math.hypot(e.body.position.x - p.body.position.x, e.body.position.z - p.body.position.z);
      if (d > radius) continue;
      this._spawnFlashFX(e.body.position.x, e.body.position.y + (e.body.halfH || 1.2) * 0.8, e.body.position.z, 0xffffcc);
      e.hitFlash = Math.max(e.hitFlash || 0, 0.6);
      if (e.status && e.status.hasEffect('blind')) this._spawnDamageNumber(e.body.position.x, e.body.position.z, '✦', 'stun');
    }
    // 自身也有一点曝光，但不致盲；身后仍有白色余晖
    this._spawnSkillAura(p, 0xfff2b0, 0.9);
    p._speedBuffUntil = this.time + (def.duration || 6);
    p._backflashUntil = this.time + (def.duration || 6);
    this._flashScreen(res.blind > 0 ? 0.38 : 0.22);
    this._log(res.blind > 0 ? ('背闪！' + res.blind + ' 名敌人失明，' + res.dazzle + ' 名被强光压制') : '背闪！附近没有敌人被闪到', res.blind > 0 ? 'p' : 'y');
  }

  _droneInterference(intensity = 1){
    // 图传链路干扰属于“无人机视角”的效果，不能绑在玩家眼球上：
    // 只有正在操控无人机时才显示；退出/坠毁/断电立即清空。
    const p = this.player;
    if (!p || !p._controllingDrone) return;
    this._droneFeedGlitch = Math.max(this._droneFeedGlitch || 0, Math.min(1, intensity));
    const el = document.getElementById('drone-interference');
    if (el) {
      el.classList.add('on');
      el.style.opacity = String(Math.min(0.9, 0.35 + intensity * 0.45));
    }
    this.engine.cameraCtl.shake(0.8 * intensity, 0.18);
  }

  _clearDroneFeed(){
    this._droneFeedGlitch = 0;
    const el = document.getElementById('drone-interference');
    if (el) { el.classList.remove('on'); el.style.opacity = '0'; }
    const cv = document.getElementById('drone-static');
    if (cv) cv.style.opacity = '0';
  }

  // 图传雪花/马赛克：只在无人机视角下绘制，退出后不会残留在眼睛上
  _updateDroneFeed(dt){
    const p = this.player;
    const controlling = !!(p && p._controllingDrone && this.drones && this.drones[0] && this.drones[0].alive);
    const g = this._droneFeedGlitch || 0;
    if (!controlling || g <= 0.01) {
      if (this._droneFeedGlitch) this._droneFeedGlitch = 0;
      const cv = document.getElementById('drone-static');
      if (cv && cv.style.opacity !== '0') cv.style.opacity = '0';
      const el = document.getElementById('drone-interference');
      if (el && el.classList.contains('on')) { el.classList.remove('on'); el.style.opacity = '0'; }
      return;
    }
    this._droneFeedGlitch = Math.max(0, g - dt * 0.55);
    let cv = document.getElementById('drone-static');
    if (!cv) {
      cv = document.createElement('canvas');
      cv.id = 'drone-static';
      cv.width = 160; cv.height = 90;
      cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:416;pointer-events:none;opacity:0;image-rendering:pixelated;mix-blend-mode:screen';
      document.body.appendChild(cv);
    }
    this._feedNoiseT = (this._feedNoiseT || 0) - dt;
    if (this._feedNoiseT <= 0) {
      this._feedNoiseT = 0.07;
      const ctx = cv.getContext('2d');
      if (ctx) {
        const img = ctx.createImageData(cv.width, cv.height);
        const data = img.data;
        const heavy = Math.random() < 0.35 + g * 0.4;
        for (let i = 0; i < data.length; i += 4) {
          // 雪花噪点：随着干扰强度提高，亮噪点比例上升
          const v = Math.random() < (0.18 + g * 0.5) ? 200 + Math.random() * 55 : (heavy ? 40 : 0);
          data[i] = data[i + 1] = data[i + 2] = v;
          data[i + 3] = 200 + Math.random() * 55;
        }
        ctx.putImageData(img, 0, 0);
        // 马赛克花屏块
        ctx.fillStyle = 'rgba(120,220,255,0.18)';
        const blocks = Math.floor(g * 8);
        for (let b = 0; b < blocks; b++) {
          const bw = 8 + Math.random() * 34, bh = 4 + Math.random() * 18;
          ctx.fillRect(Math.random() * cv.width, Math.random() * cv.height, bw, bh);
        }
      }
    }
    cv.style.opacity = String(Math.min(0.9, g));
    const el = document.getElementById('drone-interference');
    if (el) {
      el.classList.add('on');
      el.style.opacity = String(Math.min(0.85, 0.3 + g * 0.5));
    }
  }

  _spawnFlashFX(x, y, z, color, silent){
    if (!silent && !this._replayFxMuted) this._recordReplayFx('flash', { x, y, z, color: color || 0xffffff });
    const geo = new THREE.SphereGeometry(0.35, 10, 8);
    const mat = new THREE.MeshBasicMaterial({ color: color || 0xffffff, transparent: true, opacity: 0.95 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    this.engine.renderer.scene.add(mesh);
    const start = performance.now();
    const step = () => {
      const t = (performance.now() - start) / 320;
      if (t >= 1) {
        this.engine.renderer.scene.remove(mesh);
        geo.dispose(); mat.dispose();
        return;
      }
      mesh.scale.setScalar(1 + t * 5);
      mat.opacity = 0.95 * (1 - t);
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  // 闪光/震撼对 AI：短暂致盲（沉默视野）+ 震撼（枪口抖动）+ 状态标记
  // 闪光/震撼对 AI 与玩家：按距离与视线衰减。亮度足够才失明，
  // 亮度不足但刺眼时进入“强光刺眼”（dazzle），强制退出开镜。
  _applyFlash(x, z, radius, duration, strength, exclude, yOverride, byPlayer = false){
    const y = yOverride !== undefined ? yOverride : 1.2;
    const entities = [];
    let enemyAffected = 0;
    if (this.player && this.player.alive && this.player !== exclude) entities.push({ ent: this.player, isPlayer: true });
    for (const e of this.enemies) {
      if (!e.alive || e === exclude) continue;
      entities.push({ ent: e, isPlayer: false });
    }
    let blindCount = 0, dazzleCount = 0;
    for (const item of entities) {
      const e = item.ent;
      const ey = e.body.position.y + (e.body.halfH || 1.2) * 0.85;
      // ★ 用三维距离：扔到百米高空再“瞟一眼”不应该被闪/震到
      const d = Math.hypot(e.body.position.x - x, ey - y, e.body.position.z - z);
      if (d > radius) continue;
      // 墙体/掩体会切断闪光能量：先做一次真实射线遮挡
      const len = Math.hypot(e.body.position.x - x, ey - y, e.body.position.z - z) || 1;
      const blocked = this.physics.raycast(x, y, z,
        (e.body.position.x - x) / len, (ey - y) / len, (e.body.position.z - z) / len, len,
        body => body.userData && body.userData.type === 'obstacle');
      const los = blocked ? 0.18 : 1;
      // 平方反比式衰减 + 半径线性衰减；闪光弹在 5~8m 仍应明显致盲
      const falloff = Math.max(0, 1 - d / radius);
      const intensity = Math.min(1.2, Math.pow(falloff, 1.05) * los * (strength || 1));
      if (intensity < 0.05) continue;
      const isBlind = intensity >= 0.22;
      const blindT = isBlind ? duration * (0.35 + 0.65 * Math.min(1, intensity)) : 0;
      const dazzleT = Math.max(1.2, duration * 0.55 * intensity);
      // 闪光弹同时有震撼效果：近距/高照度会短暂眩晕 + 耳鸣
      const stunRange = radius * 0.55;
      const stunF = Math.max(0, 1 - d / Math.max(1, stunRange));
      const stunT = stunF > 0 && intensity > 0.35 ? (0.8 + duration * 0.22) * (0.5 + stunF * 0.5) : 0;
      if (item.isPlayer) {
        const p = e;
        if (p.godMode) continue;
        if (p._immuneNeg) continue; // Hate：无视一切负面状态
        if (isBlind) {
          p.status.addEffect('blind', blindT, Math.min(2, 1 + intensity));
          this._blindOverlay(blindT, intensity);
          blindCount++;
        } else {
          p.status.addEffect('dazzle', dazzleT, 1);
          this._dazzleScreen(intensity, dazzleT);
          dazzleCount++;
        }
        // 强光/失明期间不允许开镜
        p.ads = false;
        p._adsToggled = false;
        if (p._forceAds) p._forceAds = false;
        p._dazzledUntil = this.time + (isBlind ? blindT : dazzleT);
        this.engine.cameraCtl.shake(0.25 * intensity, 0.12);
        if (stunT > 0) {
          p._stunnedUntil = Math.max(p._stunnedUntil || 0, this.time + stunT);
          p.status.addEffect('stun', stunT, 1);
          this.engine.cameraCtl.shake(0.55 * intensity, 0.28);
        }
        if (isBlind || stunT > 0) this._applyTinnitus(Math.max(2.2, blindT * 0.6), intensity);
        // 玩家自己也会被闪到，但这里只做视线内的亮度衰减，不额外扩大范围
      } else {
        if (!e.isAlly) enemyAffected++;
        if (isBlind) {
          e.blindedUntil = Math.max(e.blindedUntil || 0, this.time + blindT);
          e.stunnedUntil = Math.max(e.stunnedUntil || 0, this.time + duration * 0.35 * intensity);
          e.awareness = Math.min(e.awareness || 0, 0.25);
          e.targetEntity = null;
          if (e.status) e.status.addEffect('blind', blindT, 1);
          if (e.state === 'combat') {
            e.state = 'flee';
            e.targetPos = AISystem._findCover(this, e, e.targetEntity || this.player);
          }
          blindCount++;
        } else {
          e._dazzledUntil = Math.max(e._dazzledUntil || 0, this.time + dazzleT);
          if (e.status) e.status.addEffect('dazzle', dazzleT, 1);
          e.awareness = Math.max(e.awareness || 0, 0.55);
          dazzleCount++;
        }
        e._burstSpread = Math.min(3.2, (e._burstSpread || 1) + (isBlind ? 1.2 : 0.55));
        if (stunT > 0) {
          e.stunnedUntil = Math.max(e.stunnedUntil || 0, this.time + stunT);
          if (e.status) e.status.addEffect('stun', stunT, 1);
        }
      }
    }
    if (byPlayer && enemyAffected > 0) this._hitMarker(false, { effect: 'flash' });
    return { blind: blindCount, dazzle: dazzleCount, affected: enemyAffected };
  }

  // 真正的“光场”：点光源 + 扩散球，距离越远照度越低。
  // 不是只给范围内的人贴一个状态。
  _spawnLightField(x, y, z, radius, peak, color = 0xffffff){
    const scene = this.engine.renderer.scene;
    const light = new THREE.PointLight(color, 4 * (peak || 1), Math.max(4, radius * 2.2), 2);
    light.position.set(x, y, z);
    scene.add(light);
    const geo = new THREE.SphereGeometry(0.28, 12, 10);
    const mat = new THREE.MeshBasicMaterial({
      color, transparent: true, opacity: 0.95,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    scene.add(mesh);
    const start = performance.now();
    const step = () => {
      const t = (performance.now() - start) / 420;
      if (t >= 1) {
        scene.remove(light); scene.remove(mesh);
        geo.dispose(); mat.dispose();
        return;
      }
      light.intensity = 4 * (peak || 1) * (1 - t) * (1 - t);
      mesh.scale.setScalar(1 + t * 9);
      mat.opacity = 0.95 * (1 - t);
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  _applyEmpField(x, y, z, radius, peak, owner){
    let disrupted = 0, damaged = 0, enemyDisrupted = 0;
    let playerDisrupted = false;
    let playerSurge = false;
    const targets = [];
    if (this.player && this.player.alive) targets.push({ ent: this.player, isPlayer: true });
    for (const e of this.enemies) { if (e.alive) targets.push({ ent: e, isPlayer: false }); }
    for (const t of targets) {
      const e = t.ent;
      const d = Math.hypot(e.body.position.x - x, e.body.position.z - z);
      if (d > radius) continue;
      const f = Math.pow(Math.max(0, 1 - d / radius), 1.5) * (peak || 1);
      if (f < 0.08) continue;
      disrupted++;
      if (e.status) e.status.addEffect('emp_disrupted', 4 + 4 * f, 1);
      if (t.isPlayer) {
        if (e.godMode) continue;
        playerDisrupted = true;
        const inv = this.engine.app && this.engine.app.inventory;
        if (inv) {
          const r = inv.applyEmpDamage(1);
          damaged += r.damaged.length;
          if (r.shieldBroken.length > 0) {
            playerSurge = true;
            this.addAlert(0, '抗磁层被击穿：' + r.shieldBroken.length + ' 件电子设备的抗磁耐久耗尽', 6);
          }
          // 电磁加固装备没坏，但也被强电磁冲刷：显示“强电磁干扰”
          if (r.damaged.length === 0 && r.spared.length > 0) {
            playerSurge = true;
            if (e.status) e.status.addEffect('emp_silence', 5, 1);
          }
        }
        this._droneInterference(0.8);
        this.engine.cameraCtl.shake(0.7, 0.25);
      } else {
        // 敌人：无加固电子物品损坏；加固设备也可能被击穿，电子击发的枪械失效
        if (e.lootInv) {
          const r = e.lootInv.applyEmpDamage(1);
          damaged += r.damaged.length;
        }
        for (const slot of ['primary', 'secondary']) {
          const w = e.weapons && e.weapons[slot];
          if (!w || !w.def) continue;
          if (w.item && w.item.damaged) w.disabled = true;
          else if (w.def.electronics && !w.def.empShielded) w.disabled = true;
        }
        if (e.weapon && e.weapon.def && e.weapon.def.electronics && !e.weapon.def.empShielded) e.weapon.disabled = true;
        e.suppressedUntil = Math.max(e.suppressedUntil || 0, this.time + 5);
        e.awareness = Math.max(0.4, e.awareness || 0);
        if (!e.isAlly) enemyDisrupted++;
        if (e.state === 'combat') {
          e.state = 'flee';
          e.targetPos = AISystem._findCover(this, e, this.player);
        }
      }
    }
    // 所有人的电子设备都应受影响，包括正在飞行的无人机。
    // 电磁加固只降低当量，不是免疫：加固机仍然会掉耐久并出现图传干扰。
    if (this.drones) {
      for (const d of this.drones) {
        if (!d.alive) continue;
        const ddx = d.mesh.position.x - x, ddz = d.mesh.position.z - z;
        const ddy = (d.mesh.position.y - y) * 0.6;
        const dd = Math.hypot(ddx, ddz, ddy);
        if (dd > radius) continue;
        const f = Math.pow(Math.max(0, 1 - dd / radius), 1.5) * (peak || 1);
        const resist = d.empHardened ? Math.max(0.15, 1 - (d.empResist || 0.5)) : 1;
        const loss = 35 * f * resist;
        d.durability = Math.max(0, d.durability - loss);
        d.empGlitch = Math.max(d.empGlitch || 0, Math.min(1, 0.5 + f * 0.6));
        if (d.owner === this.player) this._droneInterference(0.5 + f * 0.5);
        if (d.durability <= 0) this._destroyDrone(d);
      }
    }
    // 只有真正生效才发警告：有设备实际损坏 → 损坏警告；
    // 只有加固设备被冲刷但没坏 → 强电磁干扰警告。远处空爆不再全图提示。
    if (damaged > 0) {
      this.addAlert(0, '电磁干扰：' + damaged + ' 件电子物品已损坏', 6);
    } else if (playerSurge) {
    }
    this._spawnEmpRings(x, y, z, radius);
    this._spawnLightField(x, y + 0.3, z, radius, 0.55, 0x66ffcc);
    if (owner === this.player && enemyDisrupted > 0) this._hitMarker(false, { effect: 'emp' });
    return { disrupted, damaged, enemyDisrupted };
  }

  _spawnEmpRings(x, y, z, radius){
    const scene = this.engine.renderer.scene;
    const group = new THREE.Group();
    for (let i = 0; i < 3; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0x66ffcc, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false });
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.75, 36), mat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.05 + i * 0.02;
      group.add(ring);
    }
    group.position.set(x, y, z);
    scene.add(group);
    const start = performance.now();
    const step = () => {
      const t = (performance.now() - start) / 700;
      if (t >= 1) {
        scene.remove(group);
        group.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
        return;
      }
      group.children.forEach((ring, i) => {
        const local = Math.max(0, t - i * 0.16);
        ring.scale.setScalar(1 + local * radius * 1.6);
        ring.material.opacity = 0.5 * (1 - local);
      });
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  // ★ 烟幕：可视化用一组半透明球体，逻辑上用 _smokeBlocksLine 遮挡 AI 视线。
  //   烟幕不阻挡子弹/破片，玩家和 AI 仍可穿烟射击，只是看不清目标。
  _spawnSmokeField(x, z, radius, duration, owner) {
    const group = new THREE.Group();
    const geo = new THREE.SphereGeometry(1, 10, 8);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xc8ccd0, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide,
    });
    for (let i = 0; i < 9; i++) {
      const puff = new THREE.Mesh(geo, mat);
      const r = radius * (0.35 + Math.random() * 0.42);
      puff.scale.set(r, r * (0.55 + Math.random() * 0.25), r);
      puff.position.set(
        (Math.random() - 0.5) * radius * 0.9,
        0.5 + Math.random() * 1.8,
        (Math.random() - 0.5) * radius * 0.9
      );
      group.add(puff);
    }
    group.position.set(x, 0, z);
    this.engine.renderer.scene.add(group);
    this.smokeFields.push({
      x, z, radius: Math.max(2, radius), ttl: Math.max(1, duration), maxTtl: Math.max(1, duration),
      group, mat, geo, owner, t: 0,
    });
    this._playSFXAt('nade_bounce', x, z, { volume: 0.3, maxDist: 40 });
  }

  _updateSmokeFields(dt) {
    if (!this.smokeFields || !this.smokeFields.length) return;
    for (let i = this.smokeFields.length - 1; i >= 0; i--) {
      const f = this.smokeFields[i];
      f.t += dt;
      f.ttl -= dt;
      if (f.group) {
        f.group.rotation.y += dt * 0.12;
        // 起烟 1.2s 渐显，最后 3s 渐散
        const fadeIn = Math.min(1, f.t / 1.2);
        const fadeOut = f.ttl < 3 ? Math.max(0, f.ttl / 3) : 1;
        if (f.mat) f.mat.opacity = 0.52 * fadeIn * fadeOut;
        f.group.visible = f.ttl > 0;
      }
      if (f.ttl <= 0) {
        if (f.group) {
          this.engine.renderer.scene.remove(f.group);
          if (f.geo) f.geo.dispose();
          if (f.mat) f.mat.dispose();
        }
        this.smokeFields.splice(i, 1);
      }
    }
  }

  // 线段是否穿过烟幕（只用于 AI 视线；弹道不受影响）。
  _smokeBlocksLine(ax, ay, az, bx, by, bz) {
    if (!this.smokeFields || !this.smokeFields.length) return false;
    // 双方都明显高于烟柱时不遮挡（屋顶/无人机视角）
    if (Math.min(ay, by) > 4.5) return false;
    const vx = bx - ax, vz = bz - az;
    const len2 = vx * vx + vz * vz;
    for (const f of this.smokeFields) {
      if (!f || f.ttl <= 0) continue;
      let t = 0;
      if (len2 > 1e-5) {
        t = ((f.x - ax) * vx + (f.z - az) * vz) / len2;
        t = Math.max(0, Math.min(1, t));
      }
      const px = ax + vx * t, pz = az + vz * t;
      if (Math.hypot(f.x - px, f.z - pz) <= f.radius * 0.92) return true;
    }
    return false;
  }

  _spawnFireField(x, z, radius, duration, dps, owner){
    const scene = this.engine.renderer.scene;
    const group = new THREE.Group();
    const mats = [];
    for (let i = 0; i < 14; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: i % 3 === 0 ? 0xffd35a : 0xff6a2a, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false });
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.28 + Math.random() * 0.4, 0.9 + Math.random() * 1.1, 7), mat);
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * radius * 0.85;
      flame.position.set(Math.cos(a) * r, 0.45, Math.sin(a) * r);
      flame.userData.phase = Math.random() * Math.PI * 2;
      flame.userData.baseY = 0.45;
      group.add(flame);
      mats.push(mat);
    }
    const light = new THREE.PointLight(0xff7a2a, 3.2, radius * 2.2, 2);
    light.position.set(0, 1.2, 0);
    group.add(light);
    group.position.set(x, 0, z);
    scene.add(group);
    this.fireFields.push({ x, z, radius, ttl: duration, maxTtl: duration, dps, group, light, tick: 0, owner });
  }

  _updateFireFields(dt){
    if (!this.fireFields || this.fireFields.length === 0) return;
    for (let i = this.fireFields.length - 1; i >= 0; i--) {
      const f = this.fireFields[i];
      f.ttl -= dt;
      f.tick -= dt;
      const t = Math.max(0, f.ttl / f.maxTtl);
      f.group.children.forEach((c) => {
        if (c.isMesh) {
          const ph = (c.userData.phase || 0) + this.time * 5;
          c.position.y = (c.userData.baseY || 0.45) + Math.sin(ph) * 0.12;
          c.scale.y = 0.85 + Math.sin(ph * 1.7) * 0.22;
          if (c.material) c.material.opacity = 0.55 * t;
        }
      });
      if (f.light) f.light.intensity = 3.2 * t;
      if (f.tick <= 0) {
        f.tick = 0.25;
        const targets = [];
        if (this.player && this.player.alive) targets.push(this.player);
        for (const e of this.enemies) if (e.alive) targets.push(e);
        let hitAny = false;
        for (const e of targets) {
          const d = Math.hypot(e.body.position.x - f.x, e.body.position.z - f.z);
          if (d > f.radius) continue;
          // 地面火焰只烧到贴近地面的人；站在高台/掩体后不应隔空着火
          if (e.body.position.y - (e.body.halfH || 1.2) > 2.2) continue;
          if (d > 0.2) {
            const blocked = this.physics.raycast(f.x, 0.9, f.z,
              (e.body.position.x - f.x) / d, 0, (e.body.position.z - f.z) / d, d,
              body => body.userData && body.userData.type === 'obstacle');
            if (blocked) continue;
          }
          const wasBurning = !!(e.status && e.status.hasEffect('burning'));
          if (e.status) e.status.ignite('legs', 2);
          // 新染上燃烧的敌人给一次命中提示，不让燃烧瓶像“扔进虚空”
          if (!wasBurning && e !== this.player && !e.isAlly && f.owner === this.player) hitAny = true;
        }
        if (hitAny) this._hitMarker(false, { effect: 'fire' });
      }
      if (f.ttl <= 0) {
        this.engine.renderer.scene.remove(f.group);
        f.group.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
        this.fireFields.splice(i, 1);
      }
    }
  }

  /* ===================== 温压场 ===================== */
  // 云爆剂抛撒后与空气混合，二次点火形成高温超压云团。
  // 关键仿真：开阔地气体迅速稀释，室内/坑道聚集后浓度与持续时间显著上升。
  _spawnThermoField(x, y, z, def, owner) {
    // 用 8 方向射线估算“封闭度”：平均可逃逸距离越短，越像室内。
    let sum = 0;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const hit = this.physics.raycast(x, Math.max(0.4, y), z, Math.cos(a), 0, Math.sin(a), 14,
        body => body.userData && body.userData.type === 'obstacle');
      sum += hit ? hit.t : 14;
    }
    const avg = sum / 8;
    const confinement = Math.max(0, Math.min(1, (14 - avg) / 14));
    // fuel 是云爆剂装药量：同一发温压弹，燃料越多，峰值超压与持续燃烧越强。
    const fuel = Math.max(0.4, Number(def && def.fuel) || 1);
    const radius = 3.6 + 5.4 * confinement;
    const life = (2.2 + 5.0 * confinement) * (0.8 + 0.2 * fuel);
    const dps = (def && def.damage ? def.damage : 1800) * (0.40 + confinement * 1.35) * fuel;
    const decay = 1.15 - confinement * 0.98; // 室外 ~1.15/s，室内 ~0.17/s

    this._spawnLightField(x, y + 0.6, z, radius * 1.2, 1.15, 0xff7a2a);
    this._playSFXAt('explosion', x, z, { volume: 1.0, maxDist: 240 });
    this._flashScreen(0.16 + confinement * 0.16);
    this.emitSound('malignant', 1.0, 100, x, z, owner === this.player ? 'player' : 'enemy',
      owner && owner.spec ? owner.spec.faction : 'player');

    // 初始点火超压：气体还没扩散时对爆心附近最致命
    const victims = [];
    if (this.player && this.player.alive) victims.push(this.player);
    for (const e of this.enemies) if (e.alive) victims.push(e);
    for (const v of victims) {
      if (!v.body) continue;
      const d = Math.hypot(v.body.position.x - x, v.body.position.z - z);
      if (d > radius * 0.9) continue;
      const f = Math.max(0, 1 - d / (radius * 0.9));
      const energy = (def && def.damage ? def.damage : 1800) * (0.35 + confinement * 0.65) * fuel * f * f;
      if (energy < 10) continue;
      const byPlayer = owner === this.player;
      this._pendingHitSrcX = x;
      this._pendingHitSrcZ = z;
      if (v === this.player) this._damagePlayer(v, energy, 0, 'thorax', x, z, owner, 'thermo');
      else this._damageEnemy(v, energy, 0, 'thorax', byPlayer, 'thermo');
      this._pendingHitSrcX = undefined;
      this._pendingHitSrcZ = undefined;
      if (v.status && v.alive) v.status.ignite('thorax', 2);
    }

    // 可视化：半透明橙色云团 + 内部翻滚的灰烟
    const geo = new THREE.SphereGeometry(1, 18, 12);
    const mat = new THREE.MeshBasicMaterial({ color: 0xff8a3a, transparent: true, opacity: 0.16, depthWrite: false });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, Math.max(0.8, y + 0.5), z);
    mesh.scale.setScalar(Math.max(0.4, radius * 0.18));
    this.engine.renderer.scene.add(mesh);
    const inner = new THREE.Mesh(
      new THREE.SphereGeometry(1, 14, 10),
      new THREE.MeshBasicMaterial({ color: 0x3a3a3a, transparent: true, opacity: 0.12, depthWrite: false })
    );
    mesh.add(inner);

    this.thermoFields.push({
      x, y: mesh.position.y, z, radius,
      maxRadius: radius,
      conc: 1,
      decay,
      dps,
      life,
      maxLife: life,
      owner,
      mesh,
      def,
    });
    this._log('温压弹点火：' + (confinement > 0.55 ? '封闭空间内气体聚集，超压与缺氧效果剧增' : '开阔空间气体迅速稀释，杀伤范围有限'), 'y');
  }

  _updateThermoFields(dt) {
    if (!this.thermoFields || !this.thermoFields.length) return;
    for (let i = this.thermoFields.length - 1; i >= 0; i--) {
      const f = this.thermoFields[i];
      f.life -= dt;
      f.conc = Math.max(0, f.conc * Math.exp(-f.decay * dt));
      if (f.mesh) {
        const grow = 0.18 + 0.82 * Math.max(0, 1 - f.life / f.maxLife);
        f.mesh.scale.setScalar(Math.max(0.4, f.radius * grow));
        if (f.mesh.material) f.mesh.material.opacity = 0.05 + 0.16 * f.conc;
        if (f.mesh.children[0] && f.mesh.children[0].material) f.mesh.children[0].material.opacity = 0.04 + 0.12 * f.conc;
      }
      // 持续伤害：浓度 × 暴露时间；没有穿甲判定，只有距离与遮挡。
      // 每 0.2s 结算一次，避免逐帧调用 _damagePlayer/_damageEnemy 刷爆战斗日志。
      f.acc = (f.acc || 0) + dt;
      if (f.conc > 0.035 && f.acc >= 0.2) {
        const step = f.acc;
        f.acc = 0;
        const victims = [];
        if (this.player && this.player.alive) victims.push(this.player);
        for (const e of this.enemies) if (e.alive) victims.push(e);
        for (const v of victims) {
          if (!v.body) continue;
          const d = Math.hypot(v.body.position.x - f.x, v.body.position.z - f.z);
          if (d > f.radius) continue;
          if (Math.abs(v.body.position.y - f.y) > 3.2) continue;
          const falloff = Math.max(0, 1 - d / f.radius);
          const energy = f.dps * f.conc * falloff * step;
          if (energy < 0.8) continue;
          const byPlayer = f.owner === this.player;
          this._pendingHitSrcX = f.x;
          this._pendingHitSrcZ = f.z;
          if (v === this.player) this._damagePlayer(v, energy, 0, 'thorax', f.x, f.z, f.owner, 'thermo');
          else this._damageEnemy(v, energy, 0, 'thorax', byPlayer, 'thermo');
          this._pendingHitSrcX = undefined;
          this._pendingHitSrcZ = undefined;
          if (v.status && v.alive) {
            v.status.addEffect('pain', 3, 2);
            if (Math.random() < dt * 0.8 * f.conc) v.status.ignite('thorax', 1);
          }
        }
      }
      if (f.life <= 0) {
        if (f.mesh) {
          this.engine.renderer.scene.remove(f.mesh);
          f.mesh.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
        }
        this.thermoFields.splice(i, 1);
      }
    }
  }

  _dazzleScreen(intensity, duration){
    let el = document.getElementById('dazzle-overlay');
    if (!el) {
      el = document.createElement('div');
      el.id = 'dazzle-overlay';
      el.style.cssText = 'position:fixed;inset:0;z-index:409;pointer-events:none;opacity:0;transition:opacity .1s;background:radial-gradient(circle at 50% 42%, rgba(255,255,255,.92) 0%, rgba(255,255,255,.55) 26%, rgba(210,220,255,.18) 58%, transparent 78%)';
      el.innerHTML = '<div class="dz-hand dz-left"></div><div class="dz-hand dz-right"></div><div class="dz-tip">强光刺眼 · 无法开镜</div>';
      document.body.appendChild(el);
      if (!document.getElementById('dazzle-css')) {
        const st = document.createElement('style');
        st.id = 'dazzle-css';
        st.textContent = `
          #dazzle-overlay .dz-hand{position:absolute;bottom:-12%;width:44%;height:62%;background:radial-gradient(ellipse at 50% 100%, rgba(35,26,26,.92) 0%, rgba(35,26,26,.75) 42%, transparent 72%);filter:blur(10px);opacity:0;transition:opacity .25s}
          #dazzle-overlay .dz-left{left:-4%;transform:rotate(18deg)}
          #dazzle-overlay .dz-right{right:-4%;transform:rotate(-18deg)}
          #dazzle-overlay .dz-tip{position:absolute;left:50%;bottom:18%;transform:translateX(-50%);color:#fff;font-size:12px;letter-spacing:2px;font-weight:700;text-shadow:0 1px 6px #000;opacity:.85;white-space:nowrap}
          #dazzle-overlay.hands .dz-hand{opacity:1}
        `;
        document.head.appendChild(st);
      }
    }
    el.style.transition = 'opacity .08s';
    el.style.opacity = String(Math.min(0.92, 0.25 + intensity * 0.7));
    el.classList.add('hands');
    clearTimeout(this._dazzleTimer);
    this._dazzleTimer = setTimeout(() => {
      el.style.transition = 'opacity .9s';
      el.style.opacity = '0';
      el.classList.remove('hands');
    }, Math.max(180, duration * 900));
  }

  _flashScreen(intensity){
    let el = document.getElementById('flash-overlay');
    if (!el) {
      el = document.createElement('div');
      el.id = 'flash-overlay';
      el.style.cssText = 'position:fixed;inset:0;background:#fff;z-index:400;pointer-events:none;opacity:0;transition:opacity .12s';
      document.body.appendChild(el);
    }
    el.style.transition = 'opacity .12s';
    el.style.opacity = String(Math.min(0.95, intensity));
    setTimeout(() => {
      el.style.transition = 'opacity 1.2s';
      el.style.opacity = '0';
    }, 120);
  }

  // ===== 医疗物品：真正可用 =====
  // 统一入口：校验 → 判断是否真的有效 → 启动动作进程 → 完成时才扣物品并生效。
  // 取消动作不消耗物品；药品用完才销毁堆叠。
  _useMedical(uid) {
    const p = this.player;
    const inv = this.engine.app && this.engine.app.inventory;
    if (!p || !p.alive || !inv) return false;
    const item = inv.items.get(uid);
    if (!item || item.table !== 'medical') return false;
    const def = inv.getDef(item);
    const use = def && def.use;
    if (!use) { this._hint('该物品无法使用', 'y'); return false; }
    if (p.status.isDowned()) { this._hint('倒地状态无法自行使用医疗物品', 'y'); return false; }
    if (this.actionProcess.isRunning()) { this._hint('当前动作尚未完成', 'y'); return false; }

    // 预检：没有对应伤情时明确告诉玩家为什么不能用（不需要浪费物品）。
    // 注意：止痛药不再被“已有止痛效果”拦截——允许重复服用，但会累积副作用。
    const st = p.status;
    if (use.kind === 'bandage' && st.effectiveBleedLevel() <= 0) {
      this._hint('没有需要包扎的外部出血', 'y'); return false;
    }
    if (use.kind === 'splint' && !st.parts.larm.fracture && !st.parts.legs.fracture) {
      this._hint('没有可以固定的大腿/手臂骨折', 'y'); return false;
    }
    if (use.kind === 'blood' && st.blood >= st.maxBlood * 0.98) {
      this._hint('血容量充足（' + Math.round(st.blood) + '/' + Math.round(st.maxBlood) + ' ml），不需要输血', 'y'); return false;
    }
    if (use.kind === 'surgery' && st.effectiveBleedLevel() <= 0 && st.blood >= st.maxBlood * 0.95
        && !st.parts.larm.fracture && !st.parts.legs.fracture) {
      this._hint('当前没有需要手术处理的伤情', 'y'); return false;
    }
    if (use.kind === 'repair') {
      const slots = use.target === 'helmet' ? ['shell', 'visor'] : ['fiber', 'plate'];
      let repairable = false;
      for (const s of slots) {
        const piece = p.armor && p.armor[s];
        if (!piece || !piece.lv || !piece.max) continue;
        const pdef = piece.item ? this.engine.content.get('vestFiber', piece.item.defId) : null;
        if (s === 'fiber' && (p.exo || (pdef && pdef.exoskeleton))) continue; // 外骨骼不可修补
        if ((piece.dur || 0) < piece.max) { repairable = true; break; }
      }
      if (!repairable) {
        this._hint(p.exo && use.target === 'armor' ? '外骨骼完全无法修补' : '没有需要维修的护甲耐久', 'y');
        return false;
      }
    }

    const label = {
      bandage: '包扎止血', painkiller: '服用止痛药', splint: '上夹板固定',
      blood: '静脉输注血浆', surgery: '进行野外手术', stim: '注射兴奋剂',
      repair: use.target === 'helmet' ? '维修头盔' : '维修护甲',
    }[use.kind] || '使用医疗物品';

    const duration = Math.max(0.8, use.time || 2);
    // ★ 分段生效状态：血包按毫升、包扎按封堵等级、维修按耐久逐帧累积。
    //   中途取消时已产生的效果保留，物品按“已开封/已接上”处理并消耗一份。
    const medState = { bloodApplied: 0, sealed: 0, repaired: 0, painApplied: false, applied: false };

    const consumeOne = () => {
      const cur = inv.items.get(uid);
      if (!cur || cur.table !== 'medical') return false;
      cur.qty -= 1;
      if (cur.qty <= 0) inv.destroyItem(uid);
      const bu = this.engine.app && this.engine.app.bagUI;
      if (bu && bu.open) bu.refresh();
      return true;
    };

    this.actionProcess.start({
      id: 'medical',
      label,
      duration,
      cancelable: true,
      onTick: (pct, dt) => this._tickMedicalUse(p, use, def, medState, pct, dt, duration),
      onComplete: () => {
        const cur = inv.items.get(uid);
        if (!cur || cur.table !== 'medical') return;
        medState.applied = true;
        this._applyMedicalUse(p, use, def, medState);
        consumeOne();
        this.stats.medicalUses = (this.stats.medicalUses || 0) + 1;
        this.combatLog.push({
          type: 'medical_use', t: this.time,
          name: this.engine.i18n.t(def.name || def.id || '医疗物品'),
          detail: label,
        });
      },
      onCancel: (reason, progress) => {
        // ★ 已经产生实际效果的半程使用：效果保留，物品消耗。
        //   不能按“进度 >12%”才消耗，否则反复开始/取消 5% 可以白嫖少量血。
        if (medState.applied && consumeOne()) {
          this.stats.medicalUses = (this.stats.medicalUses || 0) + 1;
          this._log(label + '被打断：已产生 ' + Math.round(progress * 100) + '% 的效果，物品已开封消耗', 'y');
        } else if (!medState.applied) {
          this._log(label + '被打断', 'y');
        }
      },
    });
    this._playSFX('switch', { volume: 0.4 });
    return true;
  }

  // ★ 医疗品分段生效：每帧按进度把血容量/封堵/维修量写进身体状态。
  //   血包不是“读完条瞬间 +900ml”，而是随输注时间线性增加，中断就停在当前毫升数。
  _tickMedicalUse(p, use, def, state, pct, dt, duration) {
    const st = p && p.status;
    if (!st || !state) return;
    const kind = use.kind;

    if (kind === 'blood' || kind === 'surgery') {
      const total = use.blood || 0;
      if (total > 0) {
        const target = total * Math.min(1, pct / 0.92);
        const delta = Math.max(0, target - state.bloodApplied);
        if (delta > 0.01) {
          st.blood = Math.min(st.maxBlood, st.blood + delta);
          state.bloodApplied += delta;
          state.applied = true;
          if (st.blood >= st.maxBlood * 0.35) st.removeEffect('hypovolemia');
        }
      }
    }

    if (kind === 'bandage' || kind === 'surgery') {
      const total = use.bleedSeal || (kind === 'surgery' ? 9 : 1);
      const target = Math.floor(total * Math.min(1, pct / 0.85));
      if (target > state.sealed && st.effectiveBleedLevel() > 0) {
        const done = st.sealBleeding(target - state.sealed);
        state.sealed += Math.max(0, done);
        if (done > 0) state.applied = true;
      }
      // 手术的疼痛在切开/缝合阶段就开始，而不是全部结束时才突然出现
      if (kind === 'surgery' && !state.painApplied && pct > 0.35) {
        st.addEffect('pain', Math.max(1, Math.round((use.pain || 5) * 0.4)), 1);
        state.painApplied = true;
      }
    }

    if (kind === 'repair') {
      const perSec = (use.amount || 30) / Math.max(0.8, duration || use.time || 1);
      const gain = perSec * dt;
      const slots = use.target === 'helmet' ? ['shell', 'visor'] : ['fiber', 'plate'];
      for (const s of slots) {
        const piece = p.armor && p.armor[s];
        if (!piece || !piece.lv || !piece.max) continue;
        const pdef = piece.item ? this.engine.content.get('vestFiber', piece.item.defId) : null;
        if (s === 'fiber' && (p.exo || (pdef && pdef.exoskeleton))) continue;
        if ((piece.dur || 0) >= piece.max) continue;
        const add = Math.min(gain, piece.max - piece.dur);
        piece.dur += add;
        state.repaired = (state.repaired || 0) + add;
        state.applied = true;
      }
    }

    if (state.applied) st.updateOverallHealth();
  }

  _applyMedicalUse(p, use, def, state = {}) {
    const st = p.status;
    const kind = use.kind;
    if (kind === 'bandage') {
      const wantSeal = Math.max(0, (use.bleedSeal || 1) - (state.sealed || 0));
      const sealed = wantSeal > 0 ? st.sealBleeding(wantSeal) : 0;
      const sealedTotal = (state.sealed || 0) + Math.max(0, sealed);
      st.addEffect('pain', use.pain || 2, 1);
      // 包扎只恢复少量组织耐久；伤口本体留下永久损耗。
      let worst = null, worstRatio = 1;
      for (const k in st.parts) {
        const r = st.parts[k].hp / st.parts[k].maxHp;
        if (r < worstRatio) { worstRatio = r; worst = k; }
      }
      if (worst) st.restorePartHp(worst, 0.04);
      st.updateOverallHealth();
      this._log('包扎完成：封堵 ' + sealedTotal + ' 级活动性出血', 'p');
    } else if (kind === 'surgery') {
      const wantSeal = Math.max(0, (use.bleedSeal || 99) - (state.sealed || 0));
      if (wantSeal > 0) st.sealBleeding(wantSeal);
      const wantBlood = Math.max(0, (use.blood || 0) - (state.bloodApplied || 0));
      if (wantBlood > 0) st.blood = Math.min(st.maxBlood, st.blood + wantBlood);
      st.treatFractures(use.fracture || 2, false);
      st.restorePartHp(null, 0.08);
      st.addEffect('painkiller', use.painkiller || 20, 1);
      st.addEffect('pain', use.pain || 5, 1);
      st.updateOverallHealth();
      this._log('手术完成：活动性出血已控制，骨折已复位固定', 'p');
    } else if (kind === 'splint') {
      const fixed = st.treatFractures(use.fracture || 1, true);
      st.restorePartHp('larm', 0.04);
      st.restorePartHp('legs', 0.04);
      st.addEffect('pain', use.pain || 3, 1);
      st.updateOverallHealth();
      this._log(fixed ? '夹板固定完成：肢体骨折已临时固定' : '没有可固定的肢体骨折', fixed ? 'p' : 'y');
    } else if (kind === 'blood') {
      const wantBlood = Math.max(0, (use.blood || 600) - (state.bloodApplied || 0));
      if (wantBlood > 0) st.blood = Math.min(st.maxBlood, st.blood + wantBlood);
      if (st.blood >= st.maxBlood * 0.35) st.removeEffect('hypovolemia');
      st.updateOverallHealth();
      this._log('输血完成：血容量 ' + Math.round(st.blood) + ' ml', 'p');
    } else if (kind === 'repair') {
      const slots = use.target === 'helmet' ? ['shell', 'visor'] : ['fiber', 'plate'];
      // 分段维修已经把大部分耐久写回去了，这里只补足剩余量
      let remaining = Math.max(0, (use.amount || 30) - (state.repaired || 0));
      let repaired = 0;
      for (const s of slots) {
        const piece = p.armor && p.armor[s];
        if (!piece || !piece.lv || !piece.max) continue;
        const pdef = piece.item ? this.engine.content.get('vestFiber', piece.item.defId) : null;
        if (s === 'fiber' && (p.exo || (pdef && pdef.exoskeleton))) continue; // 外骨骼不可修补
        if ((piece.dur || 0) >= piece.max) continue;
        const add = Math.min(remaining, piece.max - piece.dur);
        piece.dur = Math.min(piece.max, (piece.dur || 0) + add);
        remaining = Math.max(0, remaining - add);
        repaired++;
      }
      if (repaired > 0) this._log('维修完成：恢复 ' + repaired + ' 件护具耐久', 'p');
    } else if (kind === 'painkiller') {
      // ★ 允许在药效未过时继续服用，但每次都会累积剂量：
      //   2 剂恶心、3 剂镇静、4 剂以上药物过量。止痛本身不会因为多吃而更强，
      //   只是把“能不能用”换成“用了要付什么代价”。
      const now = this.time || 0;
      const windowSec = 150;
      st.painkillerDoses = (st.painkillerDoses || []).filter(t => now - t < windowSec);
      st.painkillerDoses.push(now);
      const doses = st.painkillerDoses.length;
      st.addEffect('painkiller', use.painkiller || 60, 1);
      if (doses >= 2) st.addEffect('nausea', 30, 1);
      if (doses >= 3) st.addEffect('sedation', 45, 1);
      if (doses >= 4) st.addEffect('overdose', 60, 1);
      const warn = doses >= 4 ? '——药物过量：移动、操控与视野严重受损'
        : doses === 3 ? '——镇静过度：动作明显迟缓'
          : doses === 2 ? '——开始恶心：操控与视野下降'
            : '';
      this._hint('止痛药起效（' + doses + ' 剂/150s）：疼痛惩罚被压制' + warn, doses >= 3 ? 'r' : 'p');
    } else if (kind === 'stim') {
      st.addEffect('stimulant', use.duration || 25, 1);
      st.addEffect('painkiller', use.painkiller || use.duration || 25, 1);
      p.stamina = Math.min(p.maxStamina || 100, p.stamina + 40);
      p._speedBuffUntil = this.time + (use.duration || 25);
      this._log('兴奋剂注射完成：短时机能提升', 'p');
    }
    st.updateOverallHealth();
    // 用药结果由动作进度、状态栏与日志呈现，不再把“已使用”当成屏幕通知。
  }

  /* ===================== 玩家救治队友（靠近查看伤情） ===================== */
  _updateAllyCarePanel() {
    const el = document.getElementById('ally-care');
    if (!el) return;
    const p = this.player;
    if (!this.allies || !this.allies.length || !p || !p.alive) {
      if (el.style.display !== 'none') el.style.display = 'none';
      this._careAlly = null;
      return;
    }
    let best = null, bestD = 4.5;
    for (const a of this.allies) {
      if (!a.alive || !a.body) continue;
      const d = Math.hypot(a.body.position.x - p.body.position.x, a.body.position.z - p.body.position.z);
      if (d < bestD) { bestD = d; best = a; }
    }
    if (!best) {
      if (el.style.display !== 'none') el.style.display = 'none';
      this._careAlly = null;
      this._allyCareOpen = false;
      return;
    }
    this._careAlly = best;
    const st = best.status;
    if (!st) return;
    const meds = this._getMedicalWheelList();
    const effectSig = Array.from(st.effects.keys()).join(',');
    const medSig = meds.map(m => m.uid + ':' + (m.qty || 1)).join(',');
    const sig = best.allyIndex + ':' + Math.round(st.healthQuality) + ':' + Math.round(st.blood) + ':'
      + (st.isDowned() ? 1 : 0) + ':' + effectSig + ':' + medSig + ':' + best.alive
      + ':' + (this._allyCareOpen ? 1 : 0);
    if (sig === this._allyCareSig && el.style.display !== 'none') return;
    this._allyCareSig = sig;

    const hp = Math.max(0, Math.round(st.healthQuality));
    const col = hp > 60 ? '#5fd47a' : (hp > 30 ? '#ffd93d' : '#ff5a5a');
    // ★ 队友伤情只给“可观察的严重程度”，不暴露精确血量/血容量：
    //   玩家能看到他在流血、脸色差、动作迟缓，但不能像体检报告一样读数值。
    const severity = (v) => v > 75 ? '良好' : (v > 50 ? '轻伤' : (v > 25 ? '重伤' : '危重'));
    const partNames = { head: '头', thorax: '胸', abdomen: '腹', larm: '臂', legs: '腿', ear: '覆耳羽', tail: '尾' };
    const parts = ['head', 'thorax', 'abdomen', 'larm', 'legs', 'ear', 'tail'].map(k => {
      const part = st.parts[k];
      if (!part) return '';
      const pct = Math.max(0, Math.round(part.hp / part.maxHp * 100));
      const openWounds = part.wounds ? part.wounds.filter(w => w.treated !== true).length : 0;
      const w = openWounds ? ' 出血' : '';
      const f = part.fracture ? ' 骨折' : '';
      return '<span style="color:' + (pct > 60 ? '#9fe8b0' : pct > 30 ? '#ffe066' : '#ff8b7b') + '">'
        + partNames[k] + ' ' + severity(pct) + w + f + '</span>';
    }).filter(Boolean).join(' · ');
    const eff = Array.from(st.effects.entries()).map(([id, e]) => {
      const d = this.engine.content.get('effects', id);
      return (d ? d.icon + d.name : id) + (e.strength > 1 ? ' Lv' + Math.round(e.strength) : '');
    }).join(' / ') || '无异常状态';
    const medLabels = {
      bandage: '包扎', painkiller: '止痛', splint: '夹板', blood: '输血',
      surgery: '手术', stim: '兴奋剂',
    };
    let medHtml = '';
    if (meds.length) {
      medHtml = '<div class="ac-med">' + meds.map(m => {
        const def = m.def;
        const kind = def.use && def.use.kind;
        const usable = !st.isDowned() || kind === 'surgery' || kind === 'blood';
        const label = (medLabels[kind] || '使用') + ' · ' + this.engine.i18n.t(def.name || '?');
        return '<button data-ally-med="' + m.uid + '"' + (usable ? '' : ' disabled title="队友已倒地，需要手术包或血浆"') + '>'
          + this._esc(label) + ' ×' + (m.qty || 1) + '</button>';
      }).join('') + '</div>';
    } else {
      medHtml = '<div style="color:#6f8fae;font-size:9px;margin-top:4px">你没有可用的医疗用品</div>';
    }
    if (!this._allyCareOpen) {
      // 默认只显示一行队友状态，按 U 才展开部位/药品，避免站旁边时糊满屏幕
      el.innerHTML =
        '<div class="ac-title">' + this._esc(best.allyName || '队友') + ' · <span style="color:' + col + '">'
        + (st.isDowned() ? '倒地' : this._esc(st.getHealthText())) + '</span></div>'
        + '<div style="font-size:9px;color:#8fb0c8">距离 ' + bestD.toFixed(1) + 'm · 按 U 查看伤情/用药</div>';
      el.style.pointerEvents = 'none';
      el.style.display = 'block';
      return;
    }
    el.style.pointerEvents = 'auto';
    el.innerHTML =
      '<div class="ac-title">' + this._esc(best.allyName || '队友') + ' · ' + (st.isDowned() ? '倒地' : this._esc(st.getHealthText())) + '</div>' +
      '<div style="font-size:10px;color:#8fb0c8">距离 ' + bestD.toFixed(1) + 'm · 总体：' + (st.isDowned() ? '倒地' : this._esc(st.getHealthText())) + '</div>' +
      '<div class="ac-bar"><i style="width:100%;background:' + col + ';opacity:.55"></i></div>' +
      '<div style="font-size:9px;color:#8fb0c8">部位：' + parts + '</div>' +
      '<div style="font-size:9px;color:#8fb0c8;margin-top:2px">状态：' + this._esc(eff) + '</div>' +
      medHtml +
      '<div style="font-size:8px;color:#5c82a8;margin-top:4px">靠近 4.5m 内可见 · 按 U 合上</div>';
    el.style.display = 'block';
    if (!this._allyCareHinted) {
      this._allyCareHinted = true;
      this._hint('发现队友伤情：按 U 锁定鼠标后可点击药品，也可直接按 U 关闭', 'y');
    }
    // 用 onclick + world 标记覆盖绑定，避免换局后仍调用上一局的 world
    if (el._allyCareWorld !== this) {
      el._allyCareWorld = this;
      el.onclick = (ev) => {
        const btn = ev.target && ev.target.closest ? ev.target.closest('[data-ally-med]') : null;
        if (btn && !btn.disabled) this._useMedicalOnAlly(btn.dataset.allyMed);
      };
    }
  }

  _toggleAllyCare() {
    if (!this._careAlly) { this._hint('靠近队友才能查看伤情', 'y'); return; }
    const el = document.getElementById('ally-care');
    this._allyCareOpen = !this._allyCareOpen;
    if (!el) return;
    el.classList.toggle('active', this._allyCareOpen);
    if (this._allyCareOpen) {
      this._allyCareHadLock = !!document.pointerLockElement;
      if (document.pointerLockElement) document.exitPointerLock();
      this._hint('队友伤情已展开：点击药品使用，按 U 关闭', 'p');
    } else if (this._allyCareHadLock) {
      const canvas = this.engine.renderer.canvas;
      if (canvas && !document.pointerLockElement && typeof canvas.requestPointerLock === 'function') {
        try { const p = canvas.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (_) {}
      }
    }
  }

  _useMedicalOnAlly(uid) {
    const p = this.player;
    const ally = this._careAlly;
    const inv = this.engine.app && this.engine.app.inventory;
    if (!p || !p.alive || !ally || !ally.alive || !inv) return false;
    const d = Math.hypot(ally.body.position.x - p.body.position.x, ally.body.position.z - p.body.position.z);
    if (d > 5.5) { this._hint('离队友太远了', 'y'); return false; }
    const item = inv.items.get(uid);
    if (!item || item.table !== 'medical') return false;
    const def = inv.getDef(item);
    const use = def && def.use;
    if (!use) return false;
    if (this.actionProcess.isRunning()) { this._hint('当前动作尚未完成', 'y'); return false; }
    if (use.kind === 'repair') {
      this._hint('护甲维修套件只能给自己使用', 'y');
      return false;
    }
    const st = ally.status;
    if (st.isDowned() && use.kind !== 'surgery' && use.kind !== 'blood') {
      this._hint('队友已倒地，需要手术包或血浆才能救起', 'y'); return false;
    }
    if (use.kind === 'bandage' && st.effectiveBleedLevel() <= 0) {
      this._hint('队友没有需要包扎的外部出血', 'y'); return false;
    }
    if (use.kind === 'splint' && !st.parts.larm.fracture && !st.parts.legs.fracture) {
      this._hint('队友没有可固定的肢体骨折', 'y'); return false;
    }
    if (use.kind === 'blood' && st.blood >= st.maxBlood * 0.98 && !st.isDowned()) {
      this._hint('队友血容量充足，不需要输血', 'y'); return false;
    }
    const label = {
      bandage: '为队友包扎', painkiller: '给队友止痛', splint: '为队友上夹板',
      blood: '给队友输血', surgery: '为队友手术', stim: '给队友注射兴奋剂',
    }[use.kind] || '救治队友';
    this.actionProcess.start({
      id: 'ally_medical',
      label,
      // ★ 小队完整性保护开启时，队友救治更快（体验性平衡，不改变药品本身数据）。
      duration: Math.max(0.8, (use.time || 2) * (this.engine.profile.get('world.squadProtect', false) ? 0.7 : 1)),
      cancelable: true,
      onComplete: () => {
        if (!ally.alive || !ally.status) return;
        const d2 = Math.hypot(ally.body.position.x - p.body.position.x, ally.body.position.z - p.body.position.z);
        if (d2 > 6.5) { this._hint('队友已经离开，救治中断', 'y'); return; }
        const cur = inv.items.get(uid);
        if (!cur || cur.table !== 'medical') return;
        this._applyMedicalToAlly(ally, use, def);
        cur.qty -= 1;
        if (cur.qty <= 0) inv.destroyItem(uid);
        this.stats.medicalUses = (this.stats.medicalUses || 0) + 1;
        this.combatLog.push({
          type: 'medical_use', t: this.time,
          name: this.engine.i18n.t(def.name || '医疗物品'),
          detail: label + '（友军）',
        });
        this._allyCareSig = '';
        this._updateAllyCarePanel();
      },
      onCancel: () => this._hint(label + '被打断', 'y'),
    });
    this._playSFX('switch', { volume: 0.4 });
    return true;
  }

  _applyMedicalToAlly(ally, use, def) {
    const st = ally.status;
    if (!st) return;
    const wasDowned = st.isDowned();
    const kind = use.kind;
    if (kind === 'bandage') {
      st.sealBleeding(use.bleedSeal || 1);
      st.addEffect('pain', use.pain || 2, 1);
    } else if (kind === 'surgery') {
      st.sealBleeding(use.bleedSeal || 99);
      st.blood = Math.min(st.maxBlood, st.blood + (use.blood || 0));
      st.treatFractures(use.fracture || 2, false);
      st.restorePartHp(null, 0.06);
      st.addEffect('painkiller', use.painkiller || 20, 1);
      st.addEffect('pain', use.pain || 5, 1);
    } else if (kind === 'splint') {
      st.treatFractures(use.fracture || 1, true);
      st.restorePartHp('larm', 0.03);
      st.restorePartHp('legs', 0.03);
      st.addEffect('pain', use.pain || 3, 1);
    } else if (kind === 'blood') {
      st.blood = Math.min(st.maxBlood, st.blood + (use.blood || 600));
    } else if (kind === 'painkiller') {
      st.addEffect('painkiller', use.painkiller || 60, 1);
    } else if (kind === 'stim') {
      st.addEffect('stimulant', use.duration || 25, 1);
      st.addEffect('painkiller', use.painkiller || use.duration || 25, 1);
    }
    if (st.blood >= st.maxBlood * 0.35) st.removeEffect('hypovolemia');
    st.updateOverallHealth();
    // ★ 小队完整性保护：医疗效率提升（更多血量/组织恢复），配合更快读条。
    if (this.engine.profile.get('world.squadProtect', false)) {
      st.blood = Math.min(st.maxBlood, st.blood + (use.blood || 350) * 0.6);
      st.restorePartHp(null, 0.08);
      st.updateOverallHealth();
    }
    // 倒地队友：手术/血浆把血容量与胸腔拉过倒地线后，真正扶起
    if (wasDowned && (kind === 'surgery' || kind === 'blood')) {
      st.blood = Math.max(st.blood, st.maxBlood * 0.3);
      st.parts.thorax.hp = Math.max(st.parts.thorax.hp, st.parts.thorax.maxHp * 0.2);
      st.parts.abdomen.hp = Math.max(st.parts.abdomen.hp, st.parts.abdomen.maxHp * 0.18);
      st.updateOverallHealth();
      if (!st.isDowned()) {
        this._setEntityDowned(ally, false, false);
        ally._downedAt = 0;
        this._hint('已把 ' + (ally.allyName || '队友') + ' 救起', 'p');
        this._squadSay(ally.allyName, this._dlg('ally.thanks'));
      }
    }
    this._hint('已对 ' + (ally.allyName || '队友') + ' 使用 ' + this.engine.i18n.t(def.name || '医疗物品'), 'p');
  }

  /* ===================== AI 互救 / 用药 ===================== */
  _takeMedicalForAI(healer, forRevive = false, prefer = null) {
    const inv = healer && healer.lootInv;
    if (!inv) return null;
    let order = forRevive ? ['surgery', 'blood', 'bandage'] : ['bandage', 'blood', 'surgery'];
    // 对症下药：出血优先绷带，低血容量优先血浆，其余才用手术包。
    // 旧版永远先拿绷带，AI 自己低血量时也会把绷带当万能药。
    if (prefer) order = [prefer, ...order.filter(k => k !== prefer)];
    for (const kind of order) {
      for (const [uid, it] of inv.items) {
        if (!it || it.table !== 'medical') continue;
        const def = inv.getDef(it);
        if (!def || !def.use || def.use.kind !== kind) continue;
        if ((it.qty || 1) > 1) it.qty -= 1;
        else inv.destroyItem(uid);
        return def;
      }
    }
    return null;
  }

  _aiHealByAI(target, healer) {
    if (!target || !target.alive || !target.status) return false;
    const st = target.status;
    // 按当前伤情挑药：出血→绷带，低血容量→血浆，否则→手术包/绷带
    const bleed = st.effectiveBleedLevel ? st.effectiveBleedLevel() : 0;
    const prefer = bleed > 0 ? 'bandage' : (st.blood < st.maxBlood * 0.72 ? 'blood' : 'surgery');
    const def = this._takeMedicalForAI(healer, false, prefer);
    if (!def) return false;
    const use = def.use || {};
    const kind = use.kind;
    if (kind === 'blood') {
      st.blood = Math.min(st.maxBlood, st.blood + (use.blood || 600));
      if (bleed > 0) st.sealBleeding(1);
    } else if (kind === 'surgery') {
      st.sealBleeding(use.bleedSeal || 2);
      st.blood = Math.min(st.maxBlood, st.blood + st.maxBlood * 0.12 + (use.blood || 0));
      let worst = null, ratio = 1;
      for (const k in st.parts) {
        const r = st.parts[k].hp / st.parts[k].maxHp;
        if (r < ratio) { ratio = r; worst = k; }
      }
      if (worst) st.parts[worst].hp = Math.min(st.parts[worst].maxHp,
        st.parts[worst].hp + st.parts[worst].maxHp * 0.15);
    } else {
      st.blood = Math.min(st.maxBlood, st.blood + st.maxBlood * 0.08);
      st.sealBleeding(use.bleedSeal || 1);
      let worst = null, ratio = 1;
      for (const k in st.parts) {
        const r = st.parts[k].hp / st.parts[k].maxHp;
        if (r < ratio) { ratio = r; worst = k; }
      }
      if (worst) st.parts[worst].hp = Math.min(st.parts[worst].maxHp,
        st.parts[worst].hp + st.parts[worst].maxHp * 0.1);
    }
    st.updateOverallHealth();
    if (healer && healer.isAlly) {
      const doneKey = kind === 'blood' ? 'ally.healDoneBlood' : (kind === 'surgery' ? 'ally.healDoneSurgery' : 'ally.healDoneSelf');
      this._squadSay(healer.allyName,
        target === healer ? this._dlg(doneKey) : this._dlg('ally.healDoneOther', { target: target.allyName || '队友' }));
    }
    return true;
  }

  _reviveByAI(target, healer) {
    if (!target || !target.alive || !target.status) return false;
    if (!target.status.isDowned()) return false;
    const def = this._takeMedicalForAI(healer, true);
    if (!def) return false;
    const st = target.status;
    st.blood = Math.max(st.blood, st.maxBlood * 0.3);
    st.parts.thorax.hp = Math.max(st.parts.thorax.hp, st.parts.thorax.maxHp * 0.2);
    st.parts.abdomen.hp = Math.max(st.parts.abdomen.hp, st.parts.abdomen.maxHp * 0.18);
    st.removeEffect('hypovolemia');
    st.sealBleeding(2);
    st.updateOverallHealth();
    if (target === this.player) {
      this._setEntityDowned(target, false, true);
      target.isDownedState = false;
      target._downedAt = 0;
      target._wasDowned = false;
      target._downedLogged = false;
      this._log((healer.allyName || '队友') + ' 把你救了起来', 'p');
    } else {
      this._setEntityDowned(target, false, false);
      target.isDownedState = false;
      target._downedAt = 0;
      if (healer.isAlly) this._squadSay(healer.allyName,
        this._dlg('ally.revive', { target: target.allyName || '队友' }));
      else this._log(healer.spec ? this.engine.i18n.t(healer.spec.name) + ' 正在救治同伴' : '敌人正在救治同伴', 'y');
    }
    return true;
  }

  // ===== 玻纤拔除（玩家）=====
  _startFiberPull(){
    const p = this.player;
    if (!p || !p.alive || !p.status) return;
    if (p.status.isDowned()) { this._log('倒地状态无法拔除玻纤', 'y'); return; }
    if (!p.status.hasEffect('fiber_acute')) return;
    if (this.actionProcess.isRunning()) { this._log('当前无法拔除', 'y'); return; }
    this.actionProcess.start({
      id: 'fiber',
      label: '拔除玻纤',
      duration: 4,
      cancelable: true,
      onComplete: () => {
        p.status.removeEffect('fiber_acute');
        p.status.addEffect('fiber_chronic', 9999, 1);
        this._log('玻纤已拔除（残留慢性损伤）', 'p');
      },
      onCancel: () => this._log('拔除被打断', 'y'),
    });
    this._log('开始拔除玻纤…', 'y');
  }

  // ===== 灭火（玩家）=====
  _startExtinguish(){
    const p = this.player;
    if (!p || !p.alive || !p.status) return;
    if (p.status.isDowned()) { this._log('倒地状态无法灭火', 'y'); return; }
    if (!p.status.hasEffect('burning')) return;
    if (this.actionProcess.isRunning()) { this._log('当前无法灭火', 'y'); return; }
    this.actionProcess.start({
      id: 'extinguish',
      label: '灭火',
      duration: 3.2,
      cancelable: true,
      onComplete: () => {
        const st = p.status;
        const burnLv = Object.values(st.burningParts || {}).reduce((a, b) => a + b, 0);
        st.removeEffect('burning');
        // ★ 灭火只终止继续灼烧；烧伤休克（循环崩溃/持续失血）必须留下。
        //   旧版火一灭就把 burnShock 一起清掉，等于大面积烧伤瞬间“痊愈”。
        if (burnLv >= 2) {
          st.addEffect('burnShock', Math.max(40, burnLv * 14), Math.min(5, burnLv));
        }
        st.addEffect('pain', 20, Math.min(4, Math.max(2, burnLv + 1)));
        this._log(burnLv >= 2 ? '火焰已扑灭（仍有灼痛与烧伤休克）' : '火焰已扑灭（仍有灼痛）', 'p');
      },
      onCancel: () => this._log('灭火被打断', 'y'),
    });
    this._log('开始扑灭火焰…', 'y');
  }

  // ===== 被动触发 =====
  _triggerOnHitPassives(p, energy){
    const now = this.time;
    const passive = p.charSpec && p.charSpec.passive;
    if (passive === 'intuition' && !(p._intuitionCd && now < p._intuitionCd)) {
      if (energy >= 500 || p.status.healthQuality < 60) {
        p._intuitionCd = now + 45;
        p._flashbackUntil = now + 6;
        p.status.addEffect('flashback', 6, 1);
        const sx = p._lastHitSrcX !== undefined ? p._lastHitSrcX : p.body.position.x;
        const sz = p._lastHitSrcZ !== undefined ? p._lastHitSrcZ : p.body.position.z;
        for (const e of this.enemies) {
          if (!e.alive || e.isAlly) continue;
          const dPlayer = Math.hypot(e.body.position.x - p.body.position.x, e.body.position.z - p.body.position.z);
          const dSrc = Math.hypot(e.body.position.x - sx, e.body.position.z - sz);
          if (dPlayer < 12 || dSrc < 7) this._markEntity(e, 6, 'intuition', 'player');
        }
        this._log('直觉与回忆：攻击者及周围目标已标记，进入闪回', 'p');
      }
    }
    if (passive === 'stress' && !(p._stressUntil && now < p._stressUntil) && !(p._stressCd && now < p._stressCd)) {
      p._stressUntil = now + 4;
      p._stressCd = now + 20;
      this._log('应激：机能爆发', 'p');
    }
    if (passive === 'covey' && !(p._coveyLockUntil && now < p._coveyLockUntil)) {
      // 一次覆柔结算后给 4 秒锁：避免霰弹/连发在倒地瞬间连续触发无数次“强行站稳”
      p._coveyLayers = (p._coveyLayers || 0) + 1;
    }
  }

  _coveyOnDowned(p){
    if (!p.charSpec || p.charSpec.passive !== 'covey') return false;
    if (p._coveyLockUntil && this.time < p._coveyLockUntil) return false;
    const n = p._coveyLayers || 0;
    if (n <= 0) return false;
    // 覆柔不是“回一点血”，而是把濒死状态强行拉回来：
    // 必须同时把胸/腹关键部位与血容量抬过倒地阈值，否则下一帧仍会判定倒地。
    const st = p.status;
    this._healPlayer(p, st.maxBlood * 0.08 * n);
    st.blood = Math.max(st.blood, st.maxBlood * (0.30 + 0.03 * Math.min(3, n)));
    st.parts.thorax.hp = Math.max(st.parts.thorax.hp, st.parts.thorax.maxHp * 0.22);
    st.parts.abdomen.hp = Math.max(st.parts.abdomen.hp, st.parts.abdomen.maxHp * 0.18);
    st.removeEffect('hypovolemia');
    st.updateOverallHealth();
    p.isDownedState = false;
    p._downedAt = 0;
    p._wasDowned = false;
    if (p.body) {
      p.body.height = 2.4;
      p.body.halfH = 1.2;
      p.body.position.y = Math.max(p.body.position.y, 1.2);
    }
    p._coveyLayers = 0;
    p._coveyLockUntil = this.time + 4.0;
    p._coveyUntil = this.time + 5.0;
    p._weaknessUntil = 0;
    p.skillStates = p.skillStates || {};
    p.skillStates.suppress = { end: this.time + 5, def: { duration: 5 } };
    this.engine.cameraCtl.resetDeathPose();
    this._spawnSkillAura(p, 0x66ff99, 1.0);
    this._log('覆柔：消耗 ' + n + ' 层，强行从击倒状态站起', 'p');
    return true;
  }

  // 凯特 Srdispte：被击中后的应激位移（消耗耦合，按剩余比例缩短）
  _srdispteDodge(p, srcX, srcZ){
    if (srcX === undefined || srcZ === undefined) return;
    let dx = p.body.position.x - srcX;
    let dz = p.body.position.z - srcZ;
    const len = Math.hypot(dx, dz) || 1;
    dx /= len; dz /= len;
    const srd = p.skillStates && p.skillStates.srdispte;
    const cost = (srd && srd.def && srd.def.dodgeCost) || 5;
    let ratio = 1;
    if (p.coupling < cost) ratio = Math.max(0, p.coupling / cost);
    p.coupling = Math.max(0, p.coupling - cost * ratio);
    const dist = ((srd && srd.def && srd.def.dodgeDistance) || 5.5) * ratio;
    // 平滑滑步而不是瞬移；_startDash 内做墙体截断
    this._startDash(p, dx, dz, dist, 0.18, 1.0);
    const d = p._dash;
    const fx = d ? d.tx : p.body.position.x;
    const fz = d ? d.tz : p.body.position.z;
    // ★ 锁定“攻击发生时攻击者所在位置”，而不是玩家当前朝向或随机空气
    const targetY = (p._lastHitSrcY !== undefined)
      ? p._lastHitSrcY
      : (p.body.position.y + 1.1);
    // ★ 相机 yaw 的约定是 forward = (sin(yaw), -cos(yaw))，
    //   所以“看向某点”必须用 atan2(dx, -dz)；旧版写成 atan2(dz, dx) 会整整偏 90°，
    //   表现就是凯特应激后朝空气开镜。这里同时用滑步落点重新求角。
    const yawTo = Math.atan2(srcX - fx, -(srcZ - fz));
    const horiz = Math.max(0.4, Math.hypot(srcX - fx, srcZ - fz));
    const eyeY = p.body.position.y - (p.body.halfH || 1.2) + (p.camHeight || 1.55);
    const pitchTo = Math.atan2(targetY - eyeY, horiz);
    p.angle = yawTo;
    this.engine.cameraCtl.yaw = yawTo;
    this.engine.cameraCtl.pitch = Math.max(-1.35, Math.min(1.35, pitchTo));
    p._srdispteAim = { x: srcX, y: targetY, z: srcZ, until: this.time + 1.4 };
    p.ads = true;
    p._adsToggled = true;
    p._forceAds = true;
    p.fireCd = Math.min(p.fireCd || 0, 0.15);
    this._spawnSkillAura(p, 0xff6ec7, 0.35);
    this._log('Srdispte 应激滑步：已锁定攻击者原位置', 'p');
  }

  // ★ 第一人称枪口焰：贴在视图武器枪口上，短促显示；有消音器时前移且更小
  _flashPlayerMuzzle(p) {
    if (!p || !p.weaponGroup || !p.weaponGroup.visible) return;
    const g = p.weaponGroup;
    const z = Number.isFinite(g.userData.muzzleZ) ? g.userData.muzzleZ : -1.05;
    const y = Number.isFinite(g.userData.muzzleY) ? g.userData.muzzleY : 0.02;
    if (!p._muzzleFlash || !p._muzzleFlash.parent) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffd28a, transparent: true, opacity: 0.9,
        blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
      });
      const geo = new THREE.ConeGeometry(0.055, 0.18, 6, 1, true);
      const flash = new THREE.Mesh(geo, mat);
      flash.rotation.x = -Math.PI / 2;
      g.add(flash);
      p._muzzleFlash = flash;
    }
    if (!p._muzzleLight) {
      p._muzzleLight = new THREE.PointLight(0xffc070, 0, 9, 2);
      g.add(p._muzzleLight);
    }
    const flash = p._muzzleFlash;
    flash.position.set(0, y, z);
    flash.rotation.z = Math.random() * Math.PI * 2;
    flash.scale.setScalar(0.7 + Math.random() * 0.7);
    flash.visible = true;
    p._muzzleLight.position.set(0, y, z - 0.04);
    p._muzzleLight.intensity = 7.5;
    clearTimeout(p._muzzleTimer);
    p._muzzleTimer = setTimeout(() => {
      if (p._muzzleFlash) p._muzzleFlash.visible = false;
      if (p._muzzleLight) p._muzzleLight.intensity = 0;
    }, 45);
  }

  // 真正的激光表现：瞬时细光束 + 命中点辉光，不使用子弹曳光
  _spawnLaserBeam(x1, y1, z1, x2, y2, z2, color = 0xb060ff) {
    const start = new THREE.Vector3(x1, y1, z1);
    const end = new THREE.Vector3(x2, y2, z2);
    const len = start.distanceTo(end);
    if (len < 0.05) return;
    const geo = new THREE.CylinderGeometry(0.012, 0.004, 1, 6, 1, true);
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
    const beam = new THREE.Mesh(geo, mat);
    beam.position.copy(start).add(end).multiplyScalar(0.5);
    beam.scale.set(1, len, 1);
    beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), end.clone().sub(start).normalize());
    this.engine.renderer.scene.add(beam);
    const glow = new THREE.Mesh(new THREE.SphereGeometry(0.10, 8, 6),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    glow.position.copy(end);
    this.engine.renderer.scene.add(glow);
    setTimeout(() => {
      this.engine.renderer.scene.remove(beam);
      this.engine.renderer.scene.remove(glow);
      geo.dispose(); mat.dispose(); glow.geometry.dispose(); glow.material.dispose();
    }, 90);
  }

  _spawnTracer(x1, y1, z1, x2, y2, z2, color){
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array([x1, y1, z1, x2, y2, z2]);
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.8 });
    const line = new THREE.Line(geo, mat);
    this.engine.renderer.scene.add(line);
    this.tracers.push({ line, ttl: 0.08 });
  }

  _updateTracers(dt){
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const t = this.tracers[i];
      t.ttl -= dt;
      if (t.ttl <= 0) {
        this.engine.renderer.scene.remove(t.line);
        t.line.geometry.dispose();
        t.line.material.dispose();
        this.tracers.splice(i, 1);
      }
    }
  }

  // ★ 狙击镜反光：没有遮光罩的倍镜在阳光下会反光。敌方狙击 AI 获得射界后
  //   周期性出现一个明显的白色光源，作为玩家寻找/反制的线索。
  //   ——只保留“看得见的光”，不再弹“狙击镜反光：约 xx m”的文字警告。
  _weaponGlintLevel(w) {
    const mods = w && w.mods;
    if (!mods || !(mods.zoom >= 2)) return 0;
    if (mods.glintMul !== undefined && mods.glintMul <= 0) return 0;
    return mods.zoom;
  }

  _glintTexture() {
    if (this._glintTex) return this._glintTex;
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.25, 'rgba(255,252,235,0.95)');
    grd.addColorStop(0.55, 'rgba(255,240,190,0.45)');
    grd.addColorStop(1, 'rgba(255,235,180,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 64, 64);
    this._glintTex = new THREE.CanvasTexture(c);
    this._glintTex.needsUpdate = true;
    return this._glintTex;
  }

  _spawnScopeGlint(enemy) {
    if (!enemy || !enemy.body) return;
    const eyeY = enemy.body.position.y + (enemy.body.halfH || 1.2) * 0.78;
    const group = new THREE.Group();
    group.position.set(enemy.body.position.x, eyeY, enemy.body.position.z);
    // 核心：小而极亮的白点
    const geo = new THREE.SphereGeometry(0.10, 8, 6);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff, transparent: true, opacity: 1,
      blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    });
    const core = new THREE.Mesh(geo, mat);
    group.add(core);
    // 光晕：添加混合的 Sprite，远距离也明显可见
    const sprMat = new THREE.SpriteMaterial({
      map: this._glintTexture(), color: 0xffffff,
      transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending,
      depthWrite: false, depthTest: true, toneMapped: false,
    });
    const sprite = new THREE.Sprite(sprMat);
    // 近距离不至于糊满屏幕，远距离仍然是一个明显光点。
    const p = this.player;
    const dToPlayer = p && p.body ? Math.hypot(p.body.position.x - enemy.body.position.x, p.body.position.z - enemy.body.position.z) : 100;
    const baseScale = Math.max(0.7, Math.min(2.6, dToPlayer * 0.02));
    sprite.scale.setScalar(baseScale);
    group.add(sprite);
    this.engine.renderer.scene.add(group);
    this._scopeGlints.push({ group, core, sprite, geo, mat, sprMat, baseScale, ttl: 1.1, max: 1.1 });
    this._spawnSpark(enemy.body.position.x, eyeY, enemy.body.position.z);

    // ★ 反光不只是一个装饰：看到反光的人会判断“有狙击手在瞄”，并立刻躲避/拉开。
    if (enemy.isAlly) {
      // 我方狙击手的反光暴露给敌方：附近有视线的敌人先找掩体，而不是继续站着对枪。
      for (const e of this.enemies) {
        if (!e || e === enemy || !e.alive || e.isAlly || !e.body) continue;
        const d = Math.hypot(e.body.position.x - enemy.body.position.x, e.body.position.z - enemy.body.position.z);
        if (d > 130) continue;
        if (!AISystem._checkLOS(this, e, enemy)) continue;
        e.awareness = Math.max(e.awareness || 0, 0.75);
        e._glintSource = enemy;
        e._glintDodgeUntil = this.time + 2.4 + Math.random() * 0.6;
        e._glintSide = Math.random() < 0.5 ? 1 : -1;
        if (!e.targetEntity || !e.targetEntity.alive) e.targetPos = { x: enemy.body.position.x, z: enemy.body.position.z };
      }
      if (p && p.body && this.time > (this._allyGlintHintAt || 0)) {
        const d = Math.hypot(p.body.position.x - enemy.body.position.x, p.body.position.z - enemy.body.position.z);
        if (d < 100 && AISystem._checkLOS(this, p, enemy)) {
          this._allyGlintHintAt = this.time + 9;
          this._hint('队友的镜片反光暴露了位置——给她装遮光罩，或者换个射击位。', 'y');
        }
      }
    } else {
      // 敌方狙击手的反光被我方看到：玩家收到方向提示，附近队友先躲。
      if (p && p.body) {
        if (dToPlayer < 170 && AISystem._checkLOS(this, p, enemy) && this.time > (this._glintHintAt || 0)) {
          this._glintHintAt = this.time + 5;
          this._hint('狙击镜反光：约 ' + Math.round(dToPlayer) + ' 米。别站着不动。', 'r');
        }
        for (const a of (this.allies || [])) {
          if (!a || !a.alive || !a.body) continue;
          const ad = Math.hypot(a.body.position.x - enemy.body.position.x, a.body.position.z - enemy.body.position.z);
          if (ad > 140) continue;
          if (!AISystem._checkLOS(this, a, enemy)) continue;
          a._glintSource = enemy;
          a._glintDodgeUntil = this.time + 2.2 + Math.random() * 0.5;
          a._glintSide = Math.random() < 0.5 ? 1 : -1;
        }
      }
    }
  }

  _updateScopeGlints(dt) {
    if (!this._scopeGlints || !this._scopeGlints.length) return;
    for (let i = this._scopeGlints.length - 1; i >= 0; i--) {
      const g = this._scopeGlints[i];
      g.ttl -= dt;
      const u = Math.max(0, g.ttl / g.max);
      if (g.core) g.core.material.opacity = Math.min(1, u * 1.6);
      if (g.sprite) {
        g.sprite.material.opacity = 0.95 * u;
        // 先亮后收：闪光有“炸开”感，但不会一直糊在屏幕上
        g.sprite.scale.setScalar((g.baseScale || 1) * (1 + (1 - u) * 0.7));
      }
      if (g.ttl <= 0) {
        if (g.group) this.engine.renderer.scene.remove(g.group);
        if (g.geo) g.geo.dispose();
        if (g.mat) g.mat.dispose();
        if (g.sprMat) g.sprMat.dispose();
        this._scopeGlints.splice(i, 1);
      }
    }
  }

  // ★ 我方开镜时镜片同样会反光：AI 在视野锥内、有视线时会注意到白光。
  //   装了遮光罩（glintMul=0）就没有这个暴露渠道。
  _updatePlayerScopeGlint(dt) {
    const p = this.player;
    if (!p || !p.alive || p._controllingDrone) return;
    const w = p.weapon || (p.activeWeapon);
    const mods = w && w.mods;
    const cfg = (this.engine.content.get('aiRules', 'default') || {}).scopeGlint || {};
    const minZoom = cfg.minZoom || 2;
    const glinty = !!(mods && mods.zoom >= minZoom && !(mods.glintMul !== undefined && mods.glintMul <= 0));
    if (!p.ads || !glinty) { p._scopeGlintAcc = 0; return; }
    p._scopeGlintAcc = (p._scopeGlintAcc || 0) + dt;
    if (p._scopeGlintAcc < (cfg.interval || 1.7)) return;
    p._scopeGlintAcc = 0;
    const range = cfg.range || 140;
    const cone = cfg.cone || 1.15;
    let spotted = false;
    for (const e of this.enemies) {
      if (!e || !e.alive || e.isAlly || !e.body) continue;
      const d = Math.hypot(e.body.position.x - p.body.position.x, e.body.position.z - p.body.position.z);
      if (d > range) continue;
      if (!AISystem._checkLOS(this, e, p)) continue;
      // 只有正对玩家的敌人会被白光晃到；背对/侧对的不会凭空转头。
      const toP = Math.atan2(p.body.position.z - e.body.position.z, p.body.position.x - e.body.position.x);
      let diff = Math.abs(((toP - (e.angle || 0) + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
      if (diff > cone) continue;
      spotted = true;
      e.awareness = Math.max(e.awareness || 0, cfg.awareness || 0.7);
      if (!e.targetEntity || !e.targetEntity.alive) {
        e.targetPos = { x: p.body.position.x, z: p.body.position.z };
        if (e.state === 'patrol') { e.state = 'investigate'; e.stateT = 0; }
      }
      // ★ 注意到反光的人会先躲：冷却 6 秒，避免玩家一直开镜把敌人永久钉在掩体里。
      if (this.time > (e._glintReactCd || 0)) {
        e._glintReactCd = this.time + 6;
        e._glintSource = p;
        e._glintDodgeUntil = this.time + 2.2;
        e._glintSide = Math.random() < 0.5 ? 1 : -1;
      }
    }
    if (spotted && !p._glintHintShown) {
      p._glintHintShown = true;
      this._hint('狙击镜反光暴露了位置：安装遮光罩可以消除', 'y');
    }
  }

 _spawnSpark(x, y, z){
    const mesh = this.engine.meshes.build('spark', { color: 0xffaa44 });
    mesh.position.set(x, y, z);
    this.engine.renderer.scene.add(mesh);
    setTimeout(() => {
      this.engine.renderer.scene.remove(mesh);
      if (mesh.geometry) mesh.geometry.dispose();
      if (mesh.material) mesh.material.dispose();
    }, 120);
  }

  _spawnDamageNumber(x, z, val, kind){
    // ★ 伤害显示统一取整；文字型标记（如“✦”）原样显示
    if (typeof val === 'number' && isFinite(val)) val = String(Math.round(val));
    else val = String(val == null ? 0 : val);
    // ★ 靶场用靶场开关；正式战局才看 Profile
    if (this.training) {
      if (!this.training.showDamage) return;
    } else if (!this.engine.profile.get('visual.damageNumbers', true)) {
      return;
    }

    const cam = this.engine.renderer.camera;
    const v = new THREE.Vector3(x, 2.5, z).project(cam);
    const sx = (v.x * 0.5 + 0.5) * window.innerWidth;
    const sy = (-v.y * 0.5 + 0.5) * window.innerHeight;
    const el = document.createElement('div');
    el.textContent = String(val);
    const color = kind === 'player' ? '#ff6a6a' : '#ffe08a';
    el.style.cssText = `
      position:fixed;left:${sx}px;top:${sy}px;
      color:${color};font-weight:800;font-size:14px;
      text-shadow:0 2px 4px #000;pointer-events:none;z-index:40;
      transform:translate(-50%,-50%);
      transition:all .7s ease-out;opacity:1;
      font-family:ui-monospace,Menlo,Consolas,monospace;
    `;
    document.body.appendChild(el);
    requestAnimationFrame(() => {
      el.style.transform = 'translate(-50%,-80px)';
      el.style.opacity = '0';
    });
    setTimeout(() => el.remove(), 750);
  }

  _hitMarker(isHead = false, opts = {}){
  const el = document.getElementById('hit-marker');
  if (!el) return;
  // 设置里关闭命中标记后，伤害命中/投掷效果命中都不应再闪
  if (this.engine.profile && !this.engine.profile.get('visual.hitMarkers', true)) return;
  el.style.opacity = '1';
  // 爆头稍微放大；颜色统一白色（黄/红都改白）
  el.style.transform = isHead ? 'scale(1.35)' : 'scale(1)';

  // ★ 爆头双线：在基础 X 之外追加一组平移的 X，命中头部时显示。
  //   旧版只是把同一个 X 放大 1.35 倍，视觉上根本没有“双线”的区分。
  let headGroup = document.getElementById('hit-marker-head');
  if (!headGroup) {
    headGroup = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    headGroup.id = 'hit-marker-head';
    headGroup.setAttribute('transform', 'translate(1.8,-1.8)');
    headGroup.setAttribute('opacity', '0');
    headGroup.innerHTML =
      '<line x1="4" y1="4" x2="8" y2="8" stroke="#ffffff" stroke-width="2" />' +
      '<line x1="20" y1="4" x2="16" y2="8" stroke="#ffffff" stroke-width="2" />' +
      '<line x1="4" y1="20" x2="8" y2="16" stroke="#ffffff" stroke-width="2" />' +
      '<line x1="20" y1="20" x2="16" y2="16" stroke="#ffffff" stroke-width="2" />';
    el.appendChild(headGroup);
  }
  headGroup.setAttribute('opacity', isHead ? '1' : '0');

  const dashed = !!(opts.coupling && (opts.coupling.absorbed || 0) > 0);
  el.querySelectorAll('line').forEach(l => {
    l.setAttribute('stroke', '#ffffff');
    if (dashed) l.setAttribute('stroke-dasharray', '3 3');
    else l.removeAttribute('stroke-dasharray');
  });

  // ★ 命中护甲/头盔：准星中心显示对应图标 + 圆圈；击碎则虚线圆圈
  this._showArmorHit(opts.armor);

  clearTimeout(this._hitTimer);
  this._hitTimer = setTimeout(() => {
    el.style.opacity = '0';
  }, 150);
}

  _showArmorHit(armor){
    const wrap = document.getElementById('armor-hit-indicator');
    const icon = document.getElementById('armor-hit-icon');
    if (!wrap) return;
    if (!armor || !(armor.absorbed > 0)) {
      wrap.classList.remove('on');
      return;
    }
    const iconMap = { '头盔壳': '⛑', '面罩': '🕶', '插板': '🛡', '纤维': '🦺' };
    if (icon) icon.textContent = iconMap[armor.layer] || '🛡';
    wrap.classList.toggle('broken', !!armor.broke);
    wrap.classList.add('on');
    clearTimeout(this._armorHitTimer);
    this._armorHitTimer = setTimeout(() => {
      wrap.classList.remove('on');
      wrap.classList.remove('broken');
    }, 420);
  }

  _hurtFX(){
  const el = document.getElementById('fx-hit-flash');
  if (!el) return;
  el.style.opacity = '0.2';
  setTimeout(() => {
    el.style.opacity = '0';
  }, 80);
}

  _playSFX(name, opts){
    const audio = this.engine.audio;
    if (!audio || !audio.enabled || !audio.ctx) return;
    // 首次交互后 AudioContext 仍可能处于 suspended（移动端尤甚），这里兜底恢复
    if (audio.ctx.state === 'suspended' && audio.resume) audio.resume();
    if (audio._clips.has(name)) {
      audio.play(name, opts);
    } else {
      this._synthSFX(name, opts);
    }
  }

  // 位置音效：按距离衰减 + 左右声道声像。远处的枪声/爆炸更闷、更轻。
  // AI 与玩家“听到”的差异由这里的衰减和 _updateSoundSystem 的声纹分别处理。
  _playSFXAt(name, x, z, opts = {}){
    const p = this.player;
    if (!p || !p.body) { this._playSFX(name, opts); return; }
    const dx = x - p.body.position.x;
    const dz = z - p.body.position.z;
    const dist = Math.hypot(dx, dz);
    const isShot = name.startsWith('shot_');
    const maxDist = opts.maxDist || (isShot ? 180 : (name === 'explosion' ? 220 : 55));
    const att = Math.max(0, 1 - dist / maxDist);
    if (att <= 0.03) return;
    // 相机 yaw 的右向量是 (cos(yaw), sin(yaw))
    const yaw = (this.engine.cameraCtl && this.engine.cameraCtl.yaw) || 0;
    const pan = Math.max(-1, Math.min(1, (dx * Math.cos(yaw) + dz * Math.sin(yaw)) / Math.max(3, dist)));
    let vol = (opts.volume !== undefined ? opts.volume : 1) * Math.pow(att, 1.15);
    // 耳鸣/震撼期间外界声音被削弱（自己的枪声仍由 _playSFX 非定位播放）
    const hearing = (p.status && p.status.getHearingMul) ? p.status.getHearingMul() : 1;
    vol *= hearing;
    if (vol <= 0.01) return;
    this._playSFX(name, { ...opts, volume: vol, pan, distant: dist });
  }

  // ★ 实体叫唤：敌我都会在受伤/疼痛时出声；着火是独立的剧烈惨叫
  _entityVoice(ent, kind = 'hurt', throttle = 0.45) {
    if (!ent || !ent.body) return;
    const now = this.time;
    if (ent._voiceCd && now < ent._voiceCd) return;
    ent._voiceCd = now + throttle;
    const isPlayer = ent === this.player;
    const ally = isPlayer || ent.isAlly;
    const name = kind === 'scream' ? 'voice_scream'
      : (kind === 'death' ? 'voice_death'
        : (kind === 'breath' ? 'voice_breath'
          : (kind === 'pain' ? 'voice_pain'
            : (ally ? 'voice_hurt_ally' : 'voice_hurt'))));
    if (isPlayer) {
      this._playSFX(name, {
        volume: kind === 'scream' ? 0.95 : (kind === 'breath' ? 0.3 : 0.55),
      });
    } else {
      this._playSFXAt(name, ent.body.position.x, ent.body.position.z, {
        volume: kind === 'scream' ? 1.0 : (kind === 'breath' ? 0.32 : 0.65),
        maxDist: kind === 'scream' ? 55 : 38,
      });
    }
  }

  _updateEntityVoice(dt) {
    this._voiceTick = (this._voiceTick || 0) + dt;
    if (this._voiceTick < 0.35) return;
    this._voiceTick = 0;
    const now = this.time;
    const targets = [];
    if (this.player && this.player.alive && this.player.status) targets.push(this.player);
    for (const e of this.enemies) if (e.alive && e.status) targets.push(e);
    for (const ent of targets) {
      const st = ent.status;
      const burning = st.hasEffect('burning');
      const painEffect = st.effects.get('pain');
      const pain = !!painEffect && !(st.painSuppressed && st.painSuppressed());
      if (!burning && !pain) continue;
      if (!ent._voiceNext) ent._voiceNext = now + Math.random() * (burning ? 1.2 : 2.5);
      if (now < ent._voiceNext) continue;
      const painLv = pain ? Math.max(1, Math.min(4, painEffect.strength || 1)) : 0;
      let kind = 'breath';
      if (burning) {
        kind = 'scream';
        ent._voiceNext = now + 1.1 + Math.random() * 0.7;
      } else if (painLv >= 3) {
        // 剧痛：持续粗重喘气，偶尔压不住惨叫
        const roll = Math.random();
        kind = roll < 0.12 ? 'scream' : (roll < 0.55 ? 'pain' : 'breath');
        ent._voiceNext = now + 1.7 + Math.random() * 1.0;
      } else {
        const roll = Math.random();
        kind = roll < 0.18 ? 'pain' : 'breath';
        ent._voiceNext = now + 2.6 + Math.random() * 1.6;
      }
      this._entityVoice(ent, kind, 0.05);
    }
  }

  _synthSFX(name, opts){
    const audio = this.engine.audio;
    const ac = audio && audio.ctx;
    if (!ac) return;
    // 简易发声预算：大规模交火时避免一帧创建上百个音频节点导致卡顿
    const nowMs = performance.now();
    if (nowMs - (this._sfxWindowT || 0) > 100) { this._sfxWindowT = nowMs; this._sfxCount = 0; }
    if ((this._sfxCount = (this._sfxCount || 0) + 1) > 18) return;
    const now = ac.currentTime;
    const o = opts || {};
    const vol = Math.max(0.0001, o.volume !== undefined ? o.volume : 0.4);
    try {
      // 统一输出节点：支持声像，并走 sfx 总线（旧版直连 destination，绕过音量设置）
      const out = ac.createGain();
      out.gain.value = 1;
      if (o.pan !== undefined && ac.createStereoPanner) {
        const panNode = ac.createStereoPanner();
        panNode.pan.value = Math.max(-1, Math.min(1, o.pan));
        out.connect(panNode).connect(audio.sfxGain || ac.destination);
      } else {
        out.connect(audio.sfxGain || ac.destination);
      }
      const noise = (dur, gain, type, freq, when = 0) => {
        const len = Math.max(1, Math.floor(ac.sampleRate * dur));
        const buffer = ac.createBuffer(1, len, ac.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < len; i++) {
          const env = Math.exp(-i / len * (type === 'step' ? 9 : 4));
          data[i] = (Math.random() * 2 - 1) * env;
        }
        const src = ac.createBufferSource();
        src.buffer = buffer;
        const g = ac.createGain();
        g.gain.value = gain;
        const f = ac.createBiquadFilter();
        f.type = type === 'step' ? 'bandpass' : 'lowpass';
        f.frequency.value = freq;
        f.Q.value = type === 'step' ? 0.9 : 0.7;
        src.connect(f).connect(g).connect(out);
        src.start(now + when); src.stop(now + when + dur + 0.02);
      };
      const tone = (wave, f0, f1, dur, gain, when = 0) => {
        const osc = ac.createOscillator();
        osc.type = wave;
        osc.frequency.setValueAtTime(Math.max(20, f0), now + when);
        if (f1 && f1 !== f0) osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), now + when + dur);
        const g = ac.createGain();
        g.gain.setValueAtTime(gain, now + when);
        g.gain.exponentialRampToValueAtTime(0.0001, now + when + dur);
        osc.connect(g).connect(out);
        osc.start(now + when); osc.stop(now + when + dur + 0.02);
      };

      if (name.startsWith('shot_')) {
        const kind = name.slice(5);
        const distant = o.distant || 0;
        const lp = Math.max(700, 4200 - distant * 22);
        if (kind === 'sniper') {
          noise(0.4, vol * 1.6, 'shot', lp);
          tone('sine', 90, 45, 0.35, vol * 0.9);
          tone('square', 220, 60, 0.12, vol * 0.25);
        } else if (kind === 'shotgun') {
          noise(0.28, vol * 1.5, 'shot', lp * 0.85);
          tone('sine', 110, 55, 0.22, vol * 0.7);
        } else if (kind === 'pistol') {
          noise(0.12, vol * 0.9, 'shot', lp * 1.2);
          tone('square', 320, 120, 0.06, vol * 0.25);
        } else {
          noise(0.2, vol * 1.15, 'shot', lp);
          tone('square', 260, 90, 0.08, vol * 0.3);
        }
      } else if (name.startsWith('step_')) {
        const kind = name.slice(5);
        if (kind === 'run') { noise(0.11, vol * 1.15, 'step', 520); tone('sine', 95, 55, 0.09, vol * 0.5); }
        else if (kind === 'crouch') { noise(0.07, vol * 0.62, 'step', 340); }
        else { noise(0.1, vol * 0.95, 'step', 420); tone('sine', 82, 50, 0.07, vol * 0.3); }
      } else if (name === 'loot') {
        noise(0.14, vol * 0.8, 'step', 2600);
        noise(0.12, vol * 0.6, 'step', 1800, 0.11);
        tone('triangle', 600, 300, 0.08, vol * 0.12, 0.02);
      } else if (name === 'explosion') {
        noise(0.7, vol * 1.8, 'shot', 900);
        tone('sine', 70, 28, 0.6, vol * 1.2);
        tone('sawtooth', 180, 40, 0.25, vol * 0.4);
      } else if (name === 'pspace_break') {
        // ★ P 空间破碎：低频撕裂 + 玻璃状碎片 + 先下潜后上扬的空间啸叫
        noise(1.15, vol * 2.2, 'shot', 620);
        tone('sine', 54, 19, 1.35, vol * 1.35);
        tone('sawtooth', 1400, 60, 0.55, vol * 0.5);
        tone('sine', 40, 260, 0.42, vol * 0.55, 0.06);
        for (let i = 0; i < 5; i++) {
          const d = 0.10 + i * 0.07 + Math.random() * 0.05;
          noise(0.16, vol * (0.6 - i * 0.08), 'step', 2800 + Math.random() * 1800, d);
          tone('triangle', 2400 + Math.random() * 1400, 400, 0.18, vol * 0.14, d);
        }
      } else if (name === 'pspace_pop') {
        tone('sine', 760, 150, 0.2, vol * 0.32);
        noise(0.14, vol * 0.45, 'step', 1400);
        tone('triangle', 180, 420, 0.22, vol * 0.18, 0.04);
      } else if (name === 'throw_whoosh') {
        // 甩臂破风声：短促的高频噪声下滑，给投掷动作一个明确的听觉落点
        noise(0.2, vol * 1.1, 'step', 900);
        tone('sine', 420, 120, 0.16, vol * 0.16);
        noise(0.08, vol * 0.35, 'step', 2400, 0.04);
      } else if (name === 'pin_pull') {
        tone('square', 1800, 1400, 0.025, vol * 0.28);
        noise(0.035, vol * 0.25, 'step', 3600);
        tone('triangle', 900, 600, 0.05, vol * 0.12, 0.05);
      } else if (name === 'voice_radio') {
        // ★ 敌兵无线电语音：用带限噪声与短促锯齿音模拟“隔着耳机传来的人声”，
        //   不依赖任何外部音频资源；音节数随台词长度变化，音高随训练程度变化。
        const pitch = Math.max(0.5, Math.min(1.6, o.pitch || 1));
        const n = Math.max(3, Math.min(10, o.syllables || 5));
        noise(0.05, vol * 0.28, 'step', 2400);
        const base = 150 * pitch;
        for (let i = 0; i < n; i++) {
          const f = base * (0.78 + ((i * 37) % 11) / 24);
          tone('sawtooth', f, f * 0.82, 0.065 + Math.random() * 0.03, vol * (0.13 + Math.random() * 0.06), 0.06 + i * 0.085);
          if (i % 2 === 0) noise(0.028, vol * 0.1, 'step', 2600 + Math.random() * 800, 0.06 + i * 0.085);
        }
        tone('square', 1300, 900, 0.025, vol * 0.2, 0.02);
      } else if (name === 'tinnitus') {
        tone('sine', 3900, 3700, 2.4, vol * 0.22);
        tone('sine', 6100, 5800, 1.8, vol * 0.12, 0.05);
        tone('sine', 760, 620, 0.5, vol * 0.2);
      } else if (name === 'nade_bounce') {
        tone('triangle', 1250, 520, 0.09, vol * 0.55);
        noise(0.05, vol * 0.35, 'step', 3200);
      } else if (name === 'hit') {
        tone('square', 900, 500, 0.05, vol * 0.5);
      } else if (name === 'armor_hit') {
        tone('triangle', 1800, 900, 0.09, vol * 0.35);
        noise(0.05, vol * 0.3, 'step', 3000);
      } else if (name === 'dry') {
        tone('square', 240, 180, 0.04, vol * 0.3);
      } else if (name === 'reload') {
        for (let i = 0; i < 3; i++) {
          tone('triangle', i === 0 ? 300 : (i === 1 ? 520 : 420), 200, 0.06, vol * 0.35, i * 0.11);
          noise(0.05, vol * 0.2, 'step', 2400, i * 0.11);
        }
      } else if (name === 'switch') {
        tone('square', 420, 640, 0.07, vol * 0.25);
      } else if (name === 'hurt') {
        tone('sawtooth', 220, 70, 0.22, vol * 0.5);
      } else if (name === 'voice_hurt' || name === 'voice_hurt_ally' || name === 'voice_pain') {
        // 受伤/疼痛的短促叫唤：基频低、快速下滑，像被闷住的一声“呃”
        const base = name === 'voice_hurt_ally' ? 235 : (name === 'voice_pain' ? 190 : 165);
        tone('sawtooth', base, base * 0.55, 0.22, vol * 0.55);
        tone('square', base * 1.7, base * 0.9, 0.13, vol * 0.18, 0.01);
        noise(0.12, vol * 0.18, 'voice', 1200);
      } else if (name === 'voice_breath') {
        // 疼痛时的粗重呼吸：两声带滤波的噪声，一吸一呼
        noise(0.32, vol * 0.55, 'step', 700);
        noise(0.42, vol * 0.42, 'step', 480, 0.3);
        tone('sine', 90, 70, 0.28, vol * 0.08, 0.02);
      } else if (name === 'voice_scream') {
        // 着火：更长、更高、更破的惨叫，明显区别于普通受伤
        noise(0.85, vol * 0.75, 'shot', 2400);
        tone('sawtooth', 640, 240, 0.9, vol * 0.65);
        tone('square', 980, 410, 0.72, vol * 0.28, 0.04);
        tone('sine', 140, 62, 0.8, vol * 0.55);
      } else if (name === 'voice_death') {
        tone('sawtooth', 210, 55, 0.65, vol * 0.5);
        noise(0.5, vol * 0.35, 'shot', 600);
      } else if (name === 'skill') {
        [420, 620, 900].forEach((f, i) => tone('sine', f, f, 0.16, vol * 0.3, i * 0.05));
      }
    } catch (e) { /* 忽略音效错误 */ }
  }

  _onStatusGained(id, strength, duration, isNew) {
    const p = this.player;
    if (!p || !p.status) return;
    const def = this.engine.content.get('effects', id);
    if (!def) return;
    p._statusNotifyAt = p._statusNotifyAt || {};
    // 同一状态 6 秒内不重复提示；疼痛/流血这类会被 tick 反复刷新的状态尤其要节流。
    if (this.time < (p._statusNotifyAt[id] || 0)) return;
    p._statusNotifyAt[id] = this.time + 6;
    const label = def.name || id;
    const level = strength > 1.5 ? '（Lv' + Math.round(strength) + '）' : '';
    // 只对“会改变行为”的状态弹屏幕短提示，其余进战斗日志，避免通知栏化。
    const important = ['bleeding', 'fracture', 'burning', 'burnShock', 'hypovolemia', 'emp_disrupted', 'emp_silence', 'blind', 'stun', 'deafened', 'overdose', 'nausea'];
    if (important.includes(id)) {
      this._hint((def.positive ? '' : '状态异常：') + label + level, def.positive ? 'p' : 'r');
    }
    this._log('状态：' + label + level + (duration > 0 && duration < 900 ? '（' + Math.ceil(duration) + 's）' : ''), def.positive ? 'p' : 'y');
  }

  _log(text, cls){
    const el = document.getElementById('event-banner');
    if (!el) return;
    el.textContent = text;
    el.style.background = cls === 'p'
      ? 'linear-gradient(90deg,rgba(120,60,200,.9),rgba(60,90,200,.9))'
      : cls === 'y'
        ? 'linear-gradient(90deg,rgba(140,110,40,.9),rgba(80,60,20,.9))'
        : cls === 'r'
          ? 'linear-gradient(90deg,rgba(180,40,40,.9),rgba(120,20,20,.9))'
          : 'linear-gradient(90deg,rgba(60,120,80,.9),rgba(30,70,50,.9))';
    el.classList.add('on');
    if (this._logTimer) clearTimeout(this._logTimer);
    this._logTimer = setTimeout(() => el.classList.remove('on'), 1800);
  }

  // ★ 给玩家的即时提示：HUD 顶部横幅 + 背包打开时的置顶 toast。
  //   HUD 的 z-index 低于背包遮罩，旧版在背包里点医疗只写 _log，玩家什么都看不见。
  _hint(text, cls = 'y') {
    this._log(text, cls);
    const bu = this.engine.app && this.engine.app.bagUI;
    if (bu && bu.open && bu.showToast) bu.showToast(text);
  }

  /* ===================== 队内建议 / 标记点 ===================== */
  _getSuggestionPoint() {
    const cam = this.engine.renderer.camera;
    const origin = new THREE.Vector3();
    cam.getWorldPosition(origin);
    const dir = new THREE.Vector3();
    cam.getWorldDirection(dir);
    const hit = this.physics.raycast(origin.x, origin.y, origin.z, dir.x, dir.y, dir.z, 70,
      body => body.userData && (body.userData.type === 'obstacle' || body.userData.type === 'container'));
    let t = hit ? hit.t : 70;
    if (dir.y < -0.02) {
      const tg = (0.2 - origin.y) / dir.y;
      if (tg > 0 && tg < t) t = tg;
    }
    t = Math.max(2, Math.min(70, t));
    const pt = origin.clone().add(dir.clone().multiplyScalar(t));
    pt.y = 0.2;
    // 无人机在高空俯视时落点可能超出地图；建议点必须落在地图内
    const half = ((this.mapSpec && this.mapSpec.size) || 200) / 2 - 3;
    pt.x = Math.max(-half, Math.min(half, pt.x));
    pt.z = Math.max(-half, Math.min(half, pt.z));
    return pt;
  }

  /* ===================== 队友战术计划 ===================== */
  _nearestExtract(x, z) {
    let best = null, bestD = Infinity;
    for (const ex of (this.extracts || [])) {
      const d = Math.hypot(ex.x - x, ex.z - z);
      if (d < bestD) { bestD = d; best = ex; }
    }
    return best;
  }

  _updateSquadPlan(dt) {
    if (!this.allies || !this.allies.length) return;
    if (this.time < 8) return;
    if (this.time < (this._squadPlanT || 0)) return;
    this._squadPlanT = this.time + 6;
    const p = this.player;
    if (!p || !p.body || !p.alive) return;
    const ex = this._nearestExtract(p.body.position.x, p.body.position.z);
    const exDist = ex ? Math.hypot(ex.x - p.body.position.x, ex.z - p.body.position.z) : Infinity;
    const timeLow = this.timeLimit > 0 && (this.timeLimit - this.time) < 75;
    let plan = 'search';
    if (ex && (exDist < COMBAT.EXTRACT_RADIUS + 2 || timeLow || (ex.active && ex.timer > 0))) {
      plan = 'extract';
    } else if (this._squadOrder && this.time < this._squadOrder.t) {
      plan = 'order';
    } else if (this.allies.some(a => a.alive && a.targetEntity)) {
      plan = 'fight';
    }
    if (plan !== this._squadPlan) {
      const leader = this.allies.find(a => a.alive && a.allyIndex === 0) || this.allies.find(a => a.alive);
      if (leader) {
        const line = plan === 'extract' ? this._dlg('squad.planExtract')
          : (plan === 'fight' ? this._dlg('squad.planFight') : this._dlg('squad.planSearch'));
        this._squadSay(leader.allyName, line);
      }
    }
    this._squadPlan = plan;
    this._squadExtract = ex;
  }

  /* ===================== AI 导航网格 / A* ===================== */
  // 纯 CPU 的 2m 网格寻路：不是完美 navmesh，但能解决“所有 AI 直线撞墙”的主问题。
  // 建筑内部没有多层 navmesh，因此门洞/楼梯仍靠 _avoidObstacles 兜底。
  _ensureNavGrid() {
    if (this._navGrid) return this._navGrid;
    const size = (this.mapSpec && this.mapSpec.size) || 200;
    const cell = 2.0;
    const cols = Math.max(8, Math.ceil(size / cell));
    const rows = cols;
    const min = -size / 2;
    const blocked = new Uint8Array(cols * rows);
    const bodies = [];
    for (const o of (this.obstacles || [])) if (o && o.body) bodies.push(o.body);
    for (const c of (this.containers || [])) if (c && c.body) bodies.push(c.body);
    for (let gy = 0; gy < rows; gy++) {
      for (let gx = 0; gx < cols; gx++) {
        const x = min + (gx + 0.5) * cell;
        const z = min + (gy + 0.5) * cell;
        let b = 0;
        for (const body of bodies) {
          if (this._navBodyBlocked(body, x, z, 0.55)) { b = 1; break; }
        }
        blocked[gy * cols + gx] = b;
      }
    }
    this._navGrid = { cell, cols, rows, min, blocked };
    return this._navGrid;
  }

  _navBodyBlocked(body, x, z, r) {
    if (!body) return false;
    const halfH = body.halfH || (body.height || 2.4) / 2;
    const y0 = body.yMin !== null && body.yMin !== undefined ? body.yMin : (body.position.y - halfH);
    const y1 = body.yMax !== null && body.yMax !== undefined ? body.yMax : (body.position.y + halfH);
    // 脚踝以下可跨/头顶以上可穿，其余都按阻挡处理
    if (y1 <= 0.45 || y0 >= 2.1) return false;
    if (body.shape === 'aabb') {
      return Math.abs(x - body.position.x) < (body.halfW || 0) + r &&
        Math.abs(z - body.position.z) < (body.halfD || 0) + r;
    }
    return Math.hypot(x - body.position.x, z - body.position.z) < (body.radius || 1) + r;
  }

  _navCellIndex(x, z, g) {
    const gx = Math.max(0, Math.min(g.cols - 1, Math.floor((x - g.min) / g.cell)));
    const gy = Math.max(0, Math.min(g.rows - 1, Math.floor((z - g.min) / g.cell)));
    return gy * g.cols + gx;
  }

  _navCellCenter(idx, g) {
    const gx = idx % g.cols;
    const gy = Math.floor(idx / g.cols);
    return { x: g.min + (gx + 0.5) * g.cell, z: g.min + (gy + 0.5) * g.cell };
  }

  _navNearestWalkable(idx, g, maxRing = 4) {
    if (idx < 0 || idx >= g.blocked.length) return -1;
    if (!g.blocked[idx]) return idx;
    const cx = idx % g.cols, cy = Math.floor(idx / g.cols);
    for (let r = 1; r <= maxRing; r++) {
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.abs(dx) !== r && Math.abs(dy) !== r) continue;
          const x = cx + dx, y = cy + dy;
          if (x < 0 || y < 0 || x >= g.cols || y >= g.rows) continue;
          const ni = y * g.cols + x;
          if (!g.blocked[ni]) return ni;
        }
      }
    }
    return -1;
  }

  _findNavPath(sx, sz, tx, tz) {
    const g = this._ensureNavGrid();
    let start = this._navNearestWalkable(this._navCellIndex(sx, sz, g), g);
    let goal = this._navNearestWalkable(this._navCellIndex(tx, tz, g), g);
    if (start < 0 || goal < 0) return null;
    if (start === goal) return [this._navCellCenter(goal, g)];

    const n = g.blocked.length;
    const gScore = new Float32Array(n);
    gScore.fill(Infinity);
    const came = new Int32Array(n);
    came.fill(-1);
    const closed = new Uint8Array(n);
    const heap = [];
    const h = (i) => {
      const ax = i % g.cols, ay = Math.floor(i / g.cols);
      const bx = goal % g.cols, by = Math.floor(goal / g.cols);
      return Math.hypot(ax - bx, ay - by);
    };
    const push = (idx, f) => {
      heap.push([f, idx]);
      let i = heap.length - 1;
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (heap[p][0] <= heap[i][0]) break;
        const t = heap[p]; heap[p] = heap[i]; heap[i] = t; i = p;
      }
    };
    const pop = () => {
      const top = heap[0];
      const last = heap.pop();
      if (heap.length && last) {
        heap[0] = last;
        let i = 0;
        while (true) {
          let l = i * 2 + 1, r = l + 1, m = i;
          if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
          if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
          if (m === i) break;
          const t = heap[m]; heap[m] = heap[i]; heap[i] = t; i = m;
        }
      }
      return top;
    };

    gScore[start] = 0;
    push(start, h(start));
    const dirs = [[1,0,1],[-1,0,1],[0,1,1],[0,-1,1],[1,1,1.414],[1,-1,1.414],[-1,1,1.414],[-1,-1,1.414]];
    let found = false;
    while (heap.length) {
      const cur = pop()[1];
      if (closed[cur]) continue;
      closed[cur] = 1;
      if (cur === goal) { found = true; break; }
      const cx = cur % g.cols, cy = Math.floor(cur / g.cols);
      for (const [dx, dz, cost] of dirs) {
        const nx = cx + dx, ny = cy + dz;
        if (nx < 0 || ny < 0 || nx >= g.cols || ny >= g.rows) continue;
        const ni = ny * g.cols + nx;
        if (g.blocked[ni] || closed[ni]) continue;
        // 斜向不允许切墙角
        if (dx !== 0 && dz !== 0) {
          if (g.blocked[cy * g.cols + nx] || g.blocked[ny * g.cols + cx]) continue;
        }
        const ng = gScore[cur] + cost;
        if (ng < gScore[ni]) {
          gScore[ni] = ng;
          came[ni] = cur;
          push(ni, ng + h(ni));
        }
      }
    }
    if (!found) return null;
    const cells = [];
    let cur = goal;
    for (let guard = 0; guard < n && cur !== -1; guard++) {
      cells.push(cur);
      if (cur === start) break;
      cur = came[cur];
    }
    if (cells[cells.length - 1] !== start) return null;
    cells.reverse();
    const path = cells.map(idx => this._navCellCenter(idx, g));
    if (path.length) path.shift(); // 起点格不需要作为路点
    return path;
  }

  _navLineClear(sx, sz, tx, tz) {
    const dx = tx - sx, dz = tz - sz;
    const len = Math.hypot(dx, dz);
    if (len < 0.15) return true;
    const filter = body => body.userData && (body.userData.type === 'obstacle' || body.userData.type === 'container');
    // 小腿高度也要探：矮墙/箱子在 1.05m 视线高度可能“看得过去”，但身体过不去
    const low = this.physics.raycast(sx, 0.55, sz, dx / len, 0, dz / len, len, filter);
    if (low && low.t < len - 0.25) return false;
    const hit = this.physics.raycast(sx, 1.05, sz, dx / len, 0, dz / len, len, filter);
    return !hit || hit.t >= len - 0.25;
  }

  // 所有 AI 的目标移动统一入口：视线直通就走直线，被挡就 A* 绕路。
  _tryAIVault(enemy, fx, fz) {
    if (!enemy || !enemy.body || !enemy.body.grounded) return false;
    if (enemy._aiVaultCd && this.time < enemy._aiVaultCd) return false;
    const b = enemy.body;
    const foot = b.position.y - b.halfH;
    const originY = Math.min(b.position.y, foot + 0.55);
    const hit = this.physics.raycast(b.position.x, originY, b.position.z, fx, 0, fz, 1.9,
      body => body.userData && body.userData.type === 'obstacle' && body.climbable);
    if (!hit || hit.t < 0.15 || hit.t > 1.8) return false;
    const ob = hit.body;
    const hh = ob.halfH || (ob.height || 2.4) / 2;
    const top = ob.yMax !== null && ob.yMax !== undefined ? ob.yMax : (ob.position.y + hh);
    const rise = top - foot;
    if (rise < 0.15 || rise > this._climbHeight(enemy)) return false;
    const landX = b.position.x + fx * (hit.t + 0.45);
    const landZ = b.position.z + fz * (hit.t + 0.45);
    const landY = top + b.halfH + 0.03;
    const half = ((this.mapSpec && this.mapSpec.size) || 200) / 2 - 2;
    if (landX < -half || landX > half || landZ < -half || landZ > half) return false;
    if (this._pointBlocked(landX, landY, landZ, 0.25)) return false;
    b.position.x = landX;
    b.position.z = landZ;
    b.position.y = landY;
    b.velocity.x = fx * 2.2;
    b.velocity.y = 0.6;
    b.velocity.z = fz * 2.2;
    b.wake();
    enemy._aiVaultCd = this.time + 0.8;
    return true;
  }

  // 同阵营 AI 之间的轻微分离：避免一群人叠在门口/墙角互相顶住，
  // 也避免“一窝蜂”时全部挤成一个点。
  _aiSeparation(enemy, speed) {
    if (!enemy || !enemy.body) return null;
    let sx = 0, sz = 0, n = 0;
    const list = this.enemies || [];
    for (const o of list) {
      if (!o || o === enemy || !o.alive || !o.body) continue;
      if (o.status && o.status.isDowned && o.status.isDowned()) continue;
      const f1 = enemy.faction || (enemy.spec && enemy.spec.faction);
      const f2 = o.faction || (o.spec && o.spec.faction);
      if (!f1 || f1 !== f2) continue;
      const dx = enemy.body.position.x - o.body.position.x;
      const dz = enemy.body.position.z - o.body.position.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.12 || d > 1.65) continue;
      sx += (dx / d) * (1.65 - d);
      sz += (dz / d) * (1.65 - d);
      n++;
    }
    if (!n) return null;
    const len = Math.hypot(sx, sz) || 1;
    return { x: sx / len * speed * 0.42, z: sz / len * speed * 0.42 };
  }

  _applyAiSeparation(enemy, speed) {
    const sep = this._aiSeparation(enemy, speed);
    if (!sep) return;
    enemy.body.velocity.x += sep.x;
    enemy.body.velocity.z += sep.z;
  }

  _aiMoveTo(enemy, tx, tz, speed, dt) {
    if (!enemy || !enemy.body) return false;
    // ★ 区域控制：敌方单位不越过安全区边界追人；安全区里没有“全图追杀”。
    if (!enemy.isAlly && !enemy.isCivilian && this.regions && this.regions.length
        && this.isInSafeZone(tx, tz) && !this.isInSafeZone(enemy.body.position.x, enemy.body.position.z)) {
      return false;
    }
    // ★ 失稳/击倒的 AI 跑不快：稳定度越低，实际移动速度越慢。
    speed *= 0.55 + 0.45 * this._stabilityOf(enemy);
    const ex = enemy.body.position.x, ez = enemy.body.position.z;
    const now = this.time;

    // 明确侧向脱困点：优先级高于 A*，持续很短，避免在墙角无限重算。
    if (enemy._aiDetour) {
      if (now > enemy._aiDetour.until) {
        enemy._aiDetour = null;
      } else {
        const ddx = enemy._aiDetour.x - ex, ddz = enemy._aiDetour.z - ez;
        const dd = Math.hypot(ddx, ddz);
        if (dd < 0.45) {
          enemy._aiDetour = null;
        } else {
          enemy.angle = Math.atan2(ddz, ddx);
          enemy.body.velocity.x = ddx / dd * speed;
          enemy.body.velocity.z = ddz / dd * speed;
          this._applyAiSeparation(enemy, speed);
          return true;
        }
      }
    }

    const dx0 = tx - ex, dz0 = tz - ez;
    const dist = Math.hypot(dx0, dz0);
    if (dist < 0.2) {
      enemy.body.velocity.x = 0;
      enemy.body.velocity.z = 0;
      return true;
    }
    const setDirect = () => {
      enemy.angle = Math.atan2(dz0, dx0);
      enemy.body.velocity.x = dx0 / dist * speed;
      enemy.body.velocity.z = dz0 / dist * speed;
      this._applyAiSeparation(enemy, speed);
    };
    if (dist < 1.2 || this._navLineClear(ex, ez, tx, tz)) {
      enemy._navPath = null;
      setDirect();
      return true;
    }
    // ★ AI 也会翻越低矮障碍；否则会被 1m 栏杆/箱子挡住，在 _avoidObstacles 里原地打转。
    if (this._tryAIVault(enemy, dx0 / dist, dz0 / dist)) {
      enemy._navPath = null;
      return true;
    }
    const goalMoved = !enemy._navGoal || Math.hypot(tx - enemy._navGoal.x, tz - enemy._navGoal.z) > 2.2;
    if (goalMoved || now > (enemy._navRepathAt || 0) || !enemy._navPath) {
      enemy._navPath = this._findNavPath(ex, ez, tx, tz);
      enemy._navGoal = { x: tx, z: tz };
      enemy._navRepathAt = now + 1.4 + Math.random() * 0.6;
      enemy._navIndex = 0;
    }
    const path = enemy._navPath;
    if (!path || !path.length) { setDirect(); return true; }

    // 进度检测：如果 1 秒内几乎没动，说明路点被挡/卡在墙角，先跳过当前路点，
    // 连续卡住就换成侧向脱困点。不要像旧版那样把 _stuckT 清零后假装没事。
    if (!enemy._navProgress) enemy._navProgress = { x: ex, z: ez, t: now };
    if (now - enemy._navProgress.t > 0.9) {
      const moved = Math.hypot(ex - enemy._navProgress.x, ez - enemy._navProgress.z);
      enemy._navStuckT = moved < 0.28 ? (enemy._navStuckT || 0) + 1 : 0;
      enemy._navProgress = { x: ex, z: ez, t: now };
    }
    if ((enemy._navStuckT || 0) >= 1.0) {
      enemy._navStuckT = 0;
      if ((enemy._navIndex || 0) < path.length - 1) enemy._navIndex = (enemy._navIndex || 0) + 1;
      else {
        const side = enemy._avoidSide || (Math.random() < 0.5 ? 1 : -1);
        enemy._aiDetour = {
          x: ex - (dz0 / (dist || 1)) * side * 3.0,
          z: ez + (dx0 / (dist || 1)) * side * 3.0,
          until: now + 1.4,
        };
        enemy._navPath = null;
        enemy._navIndex = 0;
        enemy._blockedT = 0;
      }
    }

    let idx = enemy._navIndex || 0;
    while (idx < path.length - 1) {
      const wp0 = path[idx];
      if (Math.hypot(wp0.x - ex, wp0.z - ez) > 0.7) break;
      idx++;
    }
    enemy._navIndex = idx;
    const wp = path[Math.min(idx, path.length - 1)];
    const dx = wp.x - ex, dz = wp.z - ez;
    const d = Math.hypot(dx, dz);
    if (d < 0.15) { setDirect(); return true; }
    enemy.angle = Math.atan2(dz, dx);
    enemy.body.velocity.x = dx / d * speed;
    enemy.body.velocity.z = dz / d * speed;
    this._applyAiSeparation(enemy, speed);
    return true;
  }

  /* ===================== 友方 AI 探索记忆 ===================== */
  // 10m 一格；玩家与所有活着的队友每 0.5s 把周围 3×3 格记为已探索。
  // 这个集合只服务友方 AI，不参与战斗/伤害/存档。
  _updateExplorationMemory(dt) {
    if (!this.allies || !this.allies.length) return;
    if (!this._exploredCells) this._exploredCells = new Set();
    if (this._exploreTick > 0) { this._exploreTick -= dt; return; }
    this._exploreTick = 0.5;
    if (this.player && this.player.alive) this._markExplored(this.player.body.position.x, this.player.body.position.z);
    for (const a of this.allies) {
      if (a && a.alive && a.body) this._markExplored(a.body.position.x, a.body.position.z);
    }
  }

  _markExplored(x, z, r = 1) {
    if (!this._exploredCells) this._exploredCells = new Set();
    const cs = 10;
    const cx = Math.floor(x / cs), cz = Math.floor(z / cs);
    for (let i = -r; i <= r; i++) {
      for (let j = -r; j <= r; j++) this._exploredCells.add((cx + i) + ',' + (cz + j));
    }
  }

  _isExplored(x, z) {
    if (!this._exploredCells) return false;
    return this._exploredCells.has(Math.floor(x / 10) + ',' + Math.floor(z / 10));
  }

  // 给队友挑一个“没去过、看得见、别离队长太远”的探索点。
  // 不用完整 A*：候选点先做视线检查，移动中再由 _avoidObstacles 绕墙。
  _pickAllyExplorePoint(enemy) {
    const p = this.player;
    if (!enemy || !enemy.body || !p || !p.body || !this.mapSpec) return null;
    const half = (this.mapSpec.size || 200) / 2 - 3;
    const ex = enemy.body.position.x, ez = enemy.body.position.z;
    const py = enemy.body.position.y || 1;
    let best = null, bestScore = -Infinity;
    for (let i = 0; i < 32; i++) {
      const ang = Math.random() * Math.PI * 2;
      const dist = 8 + Math.random() * 14;
      const x = Math.max(-half, Math.min(half, ex + Math.cos(ang) * dist));
      const z = Math.max(-half, Math.min(half, ez + Math.sin(ang) * dist));
      if (Math.hypot(x - ex, z - ez) < 7) continue;
      if (this._isExplored(x, z)) continue;
      const dp = Math.hypot(x - p.body.position.x, z - p.body.position.z);
      if (dp > 30) continue;
      // 别两个队友抢同一个角落
      let taken = false;
      for (const mate of (this.allies || [])) {
        if (!mate || mate === enemy || !mate.alive || !mate._explorePoint) continue;
        if (Math.hypot(mate._explorePoint.x - x, mate._explorePoint.z - z) < 9) { taken = true; break; }
      }
      if (taken) continue;
      const dx = x - ex, dz = z - ez;
      const len = Math.hypot(dx, dz) || 1;
      // 视线检查：从胸口高度看向目标点，墙体/大箱子后面的点不选
      const hit = this.physics.raycast(ex, py + 0.4, ez, dx / len, 0, dz / len, len,
        body => body.userData && (body.userData.type === 'obstacle' || body.userData.type === 'container'));
      if (hit && hit.t < len - 1.2) continue;
      // 偏好 15~22m、离队长 15~35m 的点，避免全队挤在出生点
      let score = 20 - Math.abs(dist - 18) - Math.abs(dp - 25) * 0.18 + Math.random() * 3;
      if (dp < 10) score -= 4;
      if (score > bestScore) { bestScore = score; best = { x, z }; }
    }
    return best;
  }

  _issueSquadOrder(type) {
    if (this.replayMode) return;
    if (!this.allies || !this.allies.some(a => a.alive)) {
      this._hint('当前没有可指挥的友方 AI', 'y');
      return;
    }
    const pt = this._getSuggestionPoint();
    this._squadOrder = {
      type, x: pt.x, z: pt.z, t: this.time + 8,
      id: (this._squadOrderId = (this._squadOrderId || 0) + 1),
    };
    this._spawnSquadOrderMarker(pt.x, pt.z, type === 'advance' ? 0x66e8ff : 0xffb066);
    this._squadSay('队长', type === 'advance'
      ? this._dlg('squad.orderAdvance')
      : this._dlg('squad.orderRetreat'));
    this._hint('已发出' + (type === 'advance' ? '前进' : '撤退') + '建议（队友会自行判断是否执行）', 'p');
  }

  _spawnSquadOrderMarker(x, z, color) {
    if (this.replayMode) return;
    const group = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.65, 0.95, 28), mat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.06;
    group.add(ring);
    const beamMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.16, 3.2, 8, 1, true), beamMat);
    beam.position.y = 1.6;
    group.add(beam);
    group.position.set(x, 0, z);
    this.engine.renderer.scene.add(group);
    if (!this._squadMarkers) this._squadMarkers = [];
    this._squadMarkers.push(group);
    const start = performance.now();
    const step = () => {
      const t = (performance.now() - start) / 5000;
      if (t >= 1) {
        this.engine.renderer.scene.remove(group);
        group.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
        const idx = this._squadMarkers ? this._squadMarkers.indexOf(group) : -1;
        if (idx >= 0) this._squadMarkers.splice(idx, 1);
        return;
      }
      const s = 1 + Math.sin(t * Math.PI * 8) * 0.08;
      group.scale.set(s, 1, s);
      mat.opacity = 0.8 * (1 - t);
      beamMat.opacity = 0.22 * (1 - t);
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  _clearSquadMarkers() {
    if (!this._squadMarkers) { this._squadMarkers = []; return; }
    for (const group of this._squadMarkers) {
      this.engine.renderer.scene.remove(group);
      group.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
    }
    this._squadMarkers.length = 0;
  }

  _updateSquadOrderUI() {
    const has = !!(this.allies && this.allies.some(a => a.alive));
    for (const [id, type] of [['squad-advance-btn', 'advance'], ['squad-retreat-btn', 'retreat']]) {
      const btn = document.getElementById(id);
      if (!btn) continue;
      btn.style.display = has ? 'block' : 'none';
      if (btn._squadWorld !== this) {
        btn._squadWorld = this;
        btn.onclick = (e) => {
          e.preventDefault();
          e.stopPropagation();
          this._issueSquadOrder(type);
        };
      }
    }
  }

  /* ===================== 友方小队对话（纯文字，无框） ===================== */
  _squadSay(name, text, kind = '') {
    if (!text || this.replayMode) return;
    const line = { name: name || '队友', text: String(text), t: this.time, kind };
    const last = this._squadChat[this._squadChat.length - 1];
    if (last && last.name === line.name && last.text === line.text && this.time - last.t < 3) return;
    this._squadChat.push(line);
    if (this._squadChat.length > 30) this._squadChat.shift();
    this._renderSquadChat();
  }

  // 普通敌兵的状态台词：按兵种/阵营取 spec.barks，没有专属文本时按训练程度回退。
  // 字幕 + 随距离衰减的无线电化人声（voice_radio），不念 TTS，避免多方向同时抢语音。
  _unitBark(enemy, eventName) {
    if (!enemy || enemy.isAlly || enemy.isBoss || enemy.trainingDummy) return;
    const spec = enemy.spec || {};
    const direct = spec.barks && spec.barks[eventName];
    const rankTone = { private: 'raw', guard: 'raw', mobile: 'raw', assault: 'trained', sniper: 'veteran', elite: 'veteran', moment: 'veteran' }[spec.rank] || 'trained';
    const tone = spec.voiceTone || rankTone;
    let lines = direct;
    if ((!lines || !lines.length) && eventName !== 'death') {
      const fallback = this._dlg('enemy.' + eventName + '.' + tone);
      if (fallback && fallback !== '……') lines = [fallback];
    }
    if (!lines || !lines.length) return;
    if (eventName !== 'death' && this.time < (enemy._unitBarkCd || 0)) return;
    // 全局节流：同时交火的敌人很多，只让最近一个说话，避免字幕刷屏。
    if (this.time < (this._unitBarkGlobalAt || 0)) return;
    this._unitBarkGlobalAt = this.time + (eventName === 'death' ? 1.5 : 3 + Math.random() * 3);
    if (eventName !== 'death') {
      enemy._unitBarkCd = this.time + (eventName === 'combat' ? 12 + Math.random() * 7 : 26);
    }
    const line = lines[Math.floor(Math.random() * lines.length)];
    // ★ 敌方语音是“从那个方向传来的说话声”，不是队友频道字幕：
    //   这里不再调用 _squadSay，避免敌兵台词混进玩家小队通讯。
    this._unitVoice(enemy, line);
  }

  // ★ 敌兵人声：优先用浏览器语音合成真正“说话”，按距离衰减音量；
  //   语音不可用时退回无线电化合成音。敌方台词不会进入玩家小队字幕。
  _unitVoice(enemy, line) {
    if (!enemy || !enemy.body || !line) return;
    if (!this.engine.profile.get('audio.enemyVoice', true)) return;
    const p = this.player;
    if (!p || !p.alive) return;
    const d = Math.hypot(enemy.body.position.x - p.body.position.x, enemy.body.position.z - p.body.position.z);
    if (d > 58) return;
    const spec = enemy.spec || {};
    const comp = (spec.ai && spec.ai.composure) || 0.5;
    const rankTone = spec.voiceTone || ({ private: 'raw', guard: 'raw', mobile: 'raw', assault: 'trained', sniper: 'veteran', elite: 'veteran', moment: 'calm' }[spec.rank] || 'trained');
    const voicePitch = rankTone === 'calm' ? 0.55 : (rankTone === 'veteran' ? 0.82 : (rankTone === 'trained' ? 0.95 : 1.08));
    const voiceRate = rankTone === 'calm' ? 0.88 : (rankTone === 'veteran' ? 0.94 : 1.0);
    const vol = Math.max(0.08, Math.min(0.92, (1 - d / 58) * 0.95));

    // 真正的语音：不 cancel 其他语音，避免打断 Moments 警告/Boss 台词。
    let spoke = false;
    if (typeof window !== 'undefined'
        && window.speechSynthesis && typeof SpeechSynthesisUtterance !== 'undefined') {
      try {
        const u = new SpeechSynthesisUtterance(String(line));
        u.lang = 'zh-CN';
        u.rate = voiceRate;
        // 训练越有素/体型越大，声线越低沉；这里只做音高，不做声道声像。
        u.pitch = Math.max(0.3, Math.min(1.6, voicePitch));
        u.volume = vol;
        // 尽量选一个真实中文音色；没有也不影响下面的无线电兜底。
        try {
          const voices = window.speechSynthesis.getVoices ? window.speechSynthesis.getVoices() : [];
          const v = voices.find(x => /zh|cmn|Chinese/i.test((x.lang || '') + ' ' + (x.name || '')));
          if (v) u.voice = v;
        } catch (_) {}
        u.onerror = () => { this._ttsUnavailable = true; };
        // 不 cancel：多句会自然排队；全局节流已限制并发。
        window.speechSynthesis.speak(u);
        spoke = true;
        this._ttsSpokeAt = performance.now();
      } catch (_) { spoke = false; this._ttsUnavailable = true; }
    }
    // ★ 无线电化人声始终播放一层“方向/距离可定位”的底噪：
    //   手机 WebView/不支持 TTS 的浏览器里，旧版只在 speak 抛异常时才兜底，
    //   而实际上 speak 常常“成功但没声音”，结果玩家完全听不到敌兵语音。
    this._playSFXAt('voice_radio', enemy.body.position.x, enemy.body.position.z, {
      volume: Math.min(0.72, vol * (spoke ? 0.55 : 0.9)),
      maxDist: 58,
      pitch: Math.max(0.55, Math.min(1.5, 0.72 + comp * 0.5 - (enemy.isMoment ? 0.35 : 0))),
      syllables: Math.max(3, Math.min(9, Math.ceil(String(line).length / 3))),
    });
  }

  // ★ 对白统一入口：台词写在 content.dialogue，这里只做随机挑选/语言选择/占位符替换。
  //   规则：禁止再把角色台词硬编码进 game.js。
  _dlg(key, params) {
    const entry = this.engine.content.get('dialogue', key);
    let text = entry;
    if (entry && typeof entry === 'object' && !Array.isArray(entry)) {
      const lang = (this.engine.i18n && this.engine.i18n.currentCode) || 'zh-CN';
      const list = String(lang).toLowerCase().startsWith('en') ? (entry.en || entry.zh) : entry.zh;
      text = list;
    }
    if (Array.isArray(text)) text = text[Math.floor(Math.random() * text.length)];
    if (typeof text !== 'string') {
      // 最后一道防线：数据缺失时绝不把内部 key 当台词显示
      console.warn('[Dlg] 缺少台词:', key);
      return key.startsWith('ally.') || key.startsWith('squad.') ? '……' : '';
    }
    if (/^(ally|squad|content)\./.test(text)) {
      console.warn('[Dlg] 台词仍是引用:', key, text);
      return '……';
    }
    if (params) {
      for (const k in params) text = text.split('{' + k + '}').join(String(params[k]));
    }
    return text;
  }

  _renderSquadChat() {
    const el = document.getElementById('squad-chat');
    if (!el) return;
    // ★ 顶部战术字幕：只显示最近 4 条，单行省略，不接收滚动事件。
    //   历史仍保留在 _squadChat 里供回放/调试，但不再撑出一个可误触的滚动区。
    const lines = this._squadChat.slice(-4);
    el.innerHTML = lines.map(l =>
      '<div class="sc-line"><span class="sc-name' + (l.kind === 'enemy' ? ' enemy' : '') + '">' + this._esc(l.name) + '</span>'
      + '<span class="sc-text">' + this._esc(l.text) + '</span></div>'
    ).join('');
  }

   _checkPlayerEffects(dt) {
  // ★ 状态变化只更新底部状态栏，不再每来一个效果就弹中央通知。
  //   医疗、流血、疼痛、骨折等都在身体面板/状态栏里有固定位置。
}

  _showEffectPopup(name, icon, isPositive) {
  let container = document.getElementById('effect-popups');
  if (!container) {
    container = document.createElement('div');
    container.id = 'effect-popups';
    // ★ 产生时提示：中下靠左、半透明方块，避免长条遮挡
    container.style.cssText = 'position:absolute; left:20%; bottom:180px; transform:translateX(-50%); display:flex; flex-direction:column; align-items:flex-start; gap:6px; pointer-events:none; z-index:60;';
    const hud = document.getElementById('hud');
    if (hud) { hud.appendChild(container); } else { document.body.appendChild(container); }
  }
  
  const el = document.createElement('div');
  const bg = isPositive ? 'rgba(40,160,90,.45)' : 'rgba(180,40,40,.45)';
  const border = isPositive ? 'rgba(120,255,170,.6)' : 'rgba(255,110,110,.6)';
  el.style.cssText = 'padding:8px 12px; background:' + bg + '; border:1px solid ' + border + '; border-radius:8px; color:#fff; font-size:13px; font-weight:700; letter-spacing:1px; box-shadow:0 4px 14px rgba(0,0,0,.45); backdrop-filter:blur(2px); opacity:0; transition:all 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275); transform:translateY(16px) scale(0.92); display:flex; align-items:center; gap:8px;';
  el.innerHTML = `<span style="font-size:16px">${icon}</span><span>${name}</span>`;
  container.appendChild(el);
  
  requestAnimationFrame(() => {
    el.style.opacity = '1';
    el.style.transform = 'translateY(0) scale(1)';
  });
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transform = 'translateY(-16px) scale(0.92)';
    setTimeout(() => { if (el.parentNode) el.parentNode.removeChild(el); }, 300);
  }, 2500);
}

  _processModeHook(hookName, ...args){
    const hooks = this.modeConfig && this.modeConfig.hooks;
    if (!hooks) return;
    const fn = hooks[hookName];
    if (typeof fn !== 'function') return;
    try { fn(this, ...args); }
    catch (e) { console.error(`[Mode] ${hookName}:`, e); }
  }

// ★ 流光状态更新：耦合能随时间减少时点亮，粘滞 0.2 秒防单帧闪烁
_updateGlowState(entity, dt) {
  if (!entity || !entity.glowMeshes || entity.glowMeshes.length === 0) return;
  const cur = entity.coupling || 0;
  const last = entity._lastCoupling;
  if (last === undefined) {
    entity._lastCoupling = cur;
    entity._glowTimer = 0;
    return;
  }
  const consuming = cur < last - 0.0001;
  entity._lastCoupling = cur;

  if (consuming) {
    entity._glowTimer = 0.2; // 粘滞 0.2s
  } else if (entity._glowTimer > 0) {
    entity._glowTimer -= dt;
    if (entity._glowTimer < 0) entity._glowTimer = 0;
  }

  const targetOpacity = entity._glowTimer > 0 ? 0.55 : 0;
  const lerpSpeed = Math.min(1, dt * 8);
  for (const g of entity.glowMeshes) {
    const mat = g.material;
    mat.opacity += (targetOpacity - mat.opacity) * lerpSpeed;
    g.visible = mat.opacity > 0.01;
  }
}

// ★ 阵营判定
isHostile(factionA, factionB) {
  if (!factionA || !factionB) return true;
  if (factionA === factionB) return false;
  // ★ 平民不参与敌对：AI 不会把平民当目标，玩家仍可误伤，但不会触发阵营战。
  if (factionA === 'civilian' || factionB === 'civilian') return false;
  // Moments『初等』对所有人敌对：他们只为容器而来，挡路者一律清除
  if (factionA === 'moment' || factionB === 'moment') return true;
  // 玩家与所有武装阵营敌对；不同 AI 阵营之间默认不主动开战。
  // 这样三个派系是“各自盘踞的据点势力”，而不是一张图里互相绞肉的大战场。
  if (factionA === 'player' || factionB === 'player') return true;
  return false;
}

// ★ 发出声纹
emitSound(type, intensity, maxRange, x, z, source = 'enemy', faction = 'nipsel', extra = null) {
  this.soundEvents.push(Object.assign({
    type, intensity, maxRange,
    x, z, source, faction, // ★ 带上阵营
    life: 0.5,
    maxLife: 0.5
  }, extra || {}));
}

// ★ 更新声纹系统
_updateSoundSystem(dt) {
  for (let i = this.soundEvents.length - 1; i >= 0; i--) {
    this.soundEvents[i].life -= dt;
    if (this.soundEvents[i].life <= 0) {
      this.soundEvents.splice(i, 1);
    }
  }

  for (const e of this.enemies) {
    if (!e.alive) continue;
    if (!this.soundEvents || this.soundEvents.length === 0) break;
    const ai = e.spec.ai || { perception: 0.5 };
    const eFaction = e.spec.faction;

    for (const s of this.soundEvents) {
      // 不听自己发出的声音
      if (s.source === 'enemy' && Math.hypot(s.x - e.body.position.x, s.z - e.body.position.z) < 1.0) continue;
      // ★ Moments 的听觉分两级：普通敌情先进入狩猎本能搜索；已在狩猎本能中
      //   再听到声音才升级 Cat Cat Catch（全队猎杀）。不再“一听到就全图追杀”。
      if (e.isMoment && !this._momentHunt && this.isHostile(eFaction, s.faction)) {
        const d0 = Math.hypot(e.body.position.x - s.x, e.body.position.z - s.z);
        const ear0 = (14 + ai.perception * 24) * (s.type === 'malignant' ? 2.6 : 1);
        if (d0 <= ear0 && d0 <= (s.maxRange || 20)) {
          if (this._momentHunting) this._momentCatCatch('狩猎本能：听到声音', s.x, s.z);
          else if (d0 <= 14) this._momentHuntingStart('听到可疑声音', s.x, s.z);
        }
      }
      if (e.state === 'combat' || e.state === 'flee') continue;

      const dist = Math.hypot(e.body.position.x - s.x, e.body.position.z - s.z);
      // 枪声传得比脚步远，但不再让整张图的巡逻队都循声扑过来：
      // 远处只提高警觉，30m 内才真正去调查。
      const earRange = (14 + ai.perception * 24) * (s.type === 'malignant' ? 1.55 : 1);
      if (dist > earRange || dist > s.maxRange) continue;

      const isEnemySound = this.isHostile(eFaction, s.faction);
      const heardIntensity = s.intensity * (1 - dist / s.maxRange);
      
      if (heardIntensity > 0.15) {
        if (isEnemySound) {
          // ★ 狩猎本能：搜索中的小队听到敌对声音 → 升级 Cat Cat Catch。
          //   听觉范围在狩猎阶段被放大；未进入狩猎本能时，只有贴脸的声音才会惊动。
          if (e.isMoment && !this._momentHunt) {
            if (this._momentHunting) this._momentCatCatch('狩猎本能：听到声音', s.x, s.z);
            else if (dist <= 18) this._momentHuntingStart('听到敌对声音', s.x, s.z);
          }
          // 敌对声音，大幅提升警觉，并可能去调查
          e.awareness = Math.min(1.0, e.awareness + heardIntensity * (s.type === 'malignant' ? 0.8 : 0.4));
          if (e.awareness > 0.3 && e.state === 'patrol' && (s.type !== 'malignant' || dist <= 30)) {
            e.state = 'investigate';
            e.targetPos = { x: s.x, z: s.z };
            this._unitBark(e, 'alert');
          }
        } else {
          // 同阵营声音，小幅提升警觉，但不调查
          e.awareness = Math.min(1.0, e.awareness + heardIntensity * 0.2);
        }
      }
    }
  }
}

  _toggleWeaponDevice(kind, slotName) {
    const p = this.player;
    const w = this.currentWeapon;
    if (!p || !w || !w.mods) return;
    const entries = (w.mods.list || []).filter(x => x.def && x.def.stats && x.def.stats[kind]);
    if (!entries.length) {
      this._hint(kind === 'laser' ? '当前武器没有激光指示器' : '当前武器没有战术灯', 'y');
      return;
    }
    // ★ 多件同类设备（握把激光 + 侧轨激光）时，键盘/按钮每次切换下一件，
    //   背包详情里也可以按单个配件独立开关。
    let idx = 0;
    if (slotName) {
      const found = entries.findIndex(x => x.slot === slotName);
      idx = found >= 0 ? found : 0;
    } else {
      if (!p._deviceToggleIdx) p._deviceToggleIdx = {};
      idx = ((p._deviceToggleIdx[kind] || 0) + (p._deviceToggleIdx[kind] === undefined ? 0 : 1)) % entries.length;
      p._deviceToggleIdx[kind] = idx;
    }
    const entry = entries[idx];
    if (entry.item && entry.item.damaged) {
      this._hint('电子组件已损坏，无法开启', 'y');
      return;
    }
    entry.item.deviceOn = !entry.item.deviceOn;
    this._syncWeaponDeviceAggregate();
    const slotLabel = { grip: '握把', sideTactical: '侧轨', muzzle: '枪口', sight: '瞄具' }[entry.slot] || entry.slot;
    const on = !!entry.item.deviceOn;
    this._log((kind === 'laser' ? '激光指示器' : '战术灯') + '（' + slotLabel + '）：' + (on ? '开' : '关'), on ? 'p' : 'y');
  }

  // 兼容旧字段：p.laserOn/p.lightOn 只作为“是否至少有一件同类设备开启”的汇总，
  // 真正的单件开关状态在 item.deviceOn。禁止再用旧的布尔值控制所有设备。
  _syncWeaponDeviceAggregate() {
    const p = this.player;
    const w = this.currentWeapon;
    if (!p || !w || !w.mods) return;
    const list = w.mods.list || [];
    p.laserOn = list.some(x => x.def && x.def.stats && x.def.stats.laser && x.item && x.item.deviceOn);
    p.lightOn = list.some(x => x.def && x.def.stats && x.def.stats.light && x.item && x.item.deviceOn);
  }

  // ★ 敌人看到激光红点/光束后，反推射手位置。
  //   只检查两个可见点：激光落点、玩家躯干；任一没被墙挡住就说明暴露。
  _laserSpotted(enemy) {
    const p = this.player;
    if (!p || !p.alive || !p.body || !p.laserOn) return false;
    if (p._controllingDrone) return false;
    const dot = this._laserDot;
    if (!dot || !dot.visible) return false;
    if (enemy.blindedUntil && this.time < enemy.blindedUntil) return false;
    if (!enemy.body) return false;
    const ex = enemy.body.position.x;
    const ez = enemy.body.position.z;
    const ey = enemy.body.position.y + (enemy.body.halfH || 1.2) * 0.75;
    const points = [
      { x: dot.position.x, y: dot.position.y, z: dot.position.z },
      { x: p.body.position.x, y: p.body.position.y, z: p.body.position.z },
    ];
    for (const pt of points) {
      const dx = pt.x - ex, dy = pt.y - ey, dz = pt.z - ez;
      const len = Math.hypot(dx, dy, dz);
      if (len < 0.6 || len > 70) continue;
      const hit = this.physics.raycast(ex, ey, ez, dx / len, dy / len, dz / len, len,
        body => body.userData && body.userData.type === 'obstacle');
      if (!hit) return true;
    }
    return false;
  }

  // 开镜 FOV 在 _updateSpeedFeedback 统一处理；这里只负责激光/战术灯表现
  _updateAimFovAndLaser(dt){
    const p = this.player;
    if (!p || !p.alive) {
      if (this._laserBeam) this._laserBeam.visible = false;
      if (this._laserBeam2) this._laserBeam2.visible = false;
      if (this._laserDot) this._laserDot.visible = false;
      if (this._laserDot2) this._laserDot2.visible = false;
      if (this._flashLight) this._flashLight.visible = false;
      if (this._flashLight2) this._flashLight2.visible = false;
      return;
    }
    // ★ 无人机视角不显示玩家枪械配件的光束/灯光，避免光锥粘在无人机镜头上
    if (p._controllingDrone) {
      if (this._laserBeam) this._laserBeam.visible = false;
      if (this._laserBeam2) this._laserBeam2.visible = false;
      if (this._laserDot) this._laserDot.visible = false;
      if (this._laserDot2) this._laserDot2.visible = false;
      if (this._flashLight) this._flashLight.visible = false;
      if (this._flashLight2) this._flashLight2.visible = false;
      const panel = document.getElementById('device-panel');
      if (panel) panel.style.display = 'none';
      return;
    }
    const cam = this.engine.renderer.camera;
    // 手持投掷物/收起枪模时，激光和灯也应一起收起，避免从虚空出射
    if (p.weaponGroup && !p.weaponGroup.visible) {
      if (this._laserBeam) this._laserBeam.visible = false;
      if (this._laserBeam2) this._laserBeam2.visible = false;
      if (this._laserDot) this._laserDot.visible = false;
      if (this._laserDot2) this._laserDot2.visible = false;
      if (this._flashLight) this._flashLight.visible = false;
      if (this._flashLight2) this._flashLight2.visible = false;
      const dp = document.getElementById('device-panel');
      if (dp) dp.style.display = 'none';
      return;
    }
    // ★ 检视动作中不再收起激光/战术灯：枪身会旋转，光束改为跟随枪模朝向，
    //   而不是永远指向相机准星。这样检视时配件仍然真实存在，也不会从虚空出射。
    const inspecting = p._inspectT !== undefined;
    // 激光/强光灯：配件自带小电池，开启时持续耗电；EMP 损坏后失效
    const w = this.currentWeapon;
    const modList = (w && w.mods && w.mods.list) ? w.mods.list : [];
    // ★ 同类设备可能有多件（握把激光/侧轨激光、握把灯/侧轨灯）。
    //   deviceOn 是单件开关；旧 p.laserOn 只做兼容汇总。
    const laserEntries = modList.filter(x => x.def && x.def.stats && x.def.stats.laser);
    const lightEntries = modList.filter(x => x.def && x.def.stats && x.def.stats.light);
    for (const entry of laserEntries.concat(lightEntries)) {
      if (entry.item && (!entry.item.durMax || entry.item.durMax <= 0)) {
        entry.item.durMax = 100;
        entry.item.dur = 100;
      }
      if (entry.item && entry.item.deviceOn === undefined) entry.item.deviceOn = false;
    }
    this._syncWeaponDeviceAggregate();
    // ★ 同类设备全部独立：两件激光/两件灯可以同时开启，不能互相顶掉。
    const activeLasers = laserEntries.filter(x => x.item && x.item.deviceOn && !x.item.damaged && (x.item.dur || 0) > 0);
    const activeLights = lightEntries.filter(x => x.item && x.item.deviceOn && !x.item.damaged && (x.item.dur || 0) > 0);
    const laserEntry = activeLasers[0] || null;
    const lightEntry = activeLights[0] || null;
    const laserOn = !!laserEntry;
    const lightOn = !!lightEntry;
    if (this._laserLine) this._laserLine.visible = false; // 兼容旧版 1px 线对象

    if (laserOn) {
      // ★ 用有厚度的圆柱体而不是 1px Line，暗处/亮处都能看见
      // ★ 细激光束：真实指示器只有几毫米直径，旧版 2~3cm 的圆柱像根光棒
      if (!this._laserBeam) {
        const geo = new THREE.CylinderGeometry(0.0028, 0.0016, 1, 6, 1, true);
        const mat = new THREE.MeshBasicMaterial({ color: 0xff1a1a, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
        this._laserBeam = new THREE.Mesh(geo, mat);
        this._laserBeam.frustumCulled = false;
        this.engine.renderer.scene.add(this._laserBeam);
        const dot = new THREE.Mesh(new THREE.SphereGeometry(0.021, 8, 6),
          new THREE.MeshBasicMaterial({ color: 0xff3030, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
        this._laserDot = dot;
        this.engine.renderer.scene.add(dot);
      }
      const origin = new THREE.Vector3();
      cam.getWorldPosition(origin);
      const camDir = new THREE.Vector3();
      cam.getWorldDirection(camDir);
      // ★ 激光从枪模上的指示器出射；开镜时枪模移到屏幕中心，光束也会跟着对齐
      const vm = p.weaponGroup;
      let start;
      if (vm && vm.visible && vm.userData && (vm.userData.laserLocal || vm.userData.sideLaserLocal)) {
        vm.updateMatrixWorld(true);
        const l = (laserEntry.slot === 'sideTactical' && vm.userData.sideLaserLocal)
          ? vm.userData.sideLaserLocal : vm.userData.laserLocal;
        start = new THREE.Vector3(l.x, l.y, l.z).applyMatrix4(vm.matrixWorld);
      } else {
        start = origin.clone().add(camDir.clone().multiplyScalar(0.35)).add(new THREE.Vector3(0.1, -0.08, 0));
      }
      // 指向相机准星方向（45m 汇聚点）；检视时改为沿枪模枪口方向。
      const aimPoint = origin.clone().add(camDir.clone().multiplyScalar(45));
      let dir;
      if (inspecting && vm && vm.visible) {
        vm.updateMatrixWorld(true);
        dir = new THREE.Vector3(0, 0, -1).transformDirection(vm.matrixWorld).normalize();
      } else {
        dir = aimPoint.sub(start).normalize();
      }
      let end = start.clone().add(dir.clone().multiplyScalar(45));
      const hit = this.physics.raycast(start.x, start.y, start.z, dir.x, dir.y, dir.z, 45,
        body => body !== p.body && body.userData && (body.userData.type === 'obstacle' || body.userData.type === 'enemy' || body.userData.type === 'player' || body.userData.type === 'container'));
      if (hit) end = new THREE.Vector3(hit.point.x, hit.point.y, hit.point.z);
      const mid = start.clone().add(end).multiplyScalar(0.5);
      const len = start.distanceTo(end);
      this._laserBeam.position.copy(mid);
      this._laserBeam.scale.set(1, len, 1);
      this._laserBeam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), end.clone().sub(start).normalize());
      this._laserBeam.visible = true;
      if (this._laserDot) { this._laserDot.position.copy(end); this._laserDot.visible = true; }
      // 小电池消耗：约 160 秒持续开启
      laserEntry.item.dur = Math.max(0, (laserEntry.item.dur || 0) - dt * 0.62);
    } else {
      if (this._laserBeam) this._laserBeam.visible = false;
      if (this._laserBeam2) this._laserBeam2.visible = false;
      if (this._laserDot) this._laserDot.visible = false;
      if (this._laserDot2) this._laserDot2.visible = false;
    }

    // ★ 第二件激光：独立出射点与光束，不再因为“只画第一条”看起来像互斥。
    const laser2 = activeLasers[1] || null;
    if (laser2) {
      if (!this._laserBeam2) {
        const geo2 = new THREE.CylinderGeometry(0.0028, 0.0016, 1, 6, 1, true);
        const mat2 = new THREE.MeshBasicMaterial({ color: 0xff1a1a, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
        this._laserBeam2 = new THREE.Mesh(geo2, mat2);
        this._laserBeam2.frustumCulled = false;
        this.engine.renderer.scene.add(this._laserBeam2);
        this._laserDot2 = new THREE.Mesh(new THREE.SphereGeometry(0.021, 8, 6),
          new THREE.MeshBasicMaterial({ color: 0xff3030, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
        this.engine.renderer.scene.add(this._laserDot2);
      }
      const origin2 = new THREE.Vector3();
      cam.getWorldPosition(origin2);
      const camDir2 = new THREE.Vector3();
      cam.getWorldDirection(camDir2);
      const vm3 = p.weaponGroup;
      let start2;
      if (vm3 && vm3.visible && vm3.userData && (vm3.userData.laserLocal || vm3.userData.sideLaserLocal)) {
        vm3.updateMatrixWorld(true);
        const l2 = (laser2.slot === 'sideTactical' && vm3.userData.sideLaserLocal)
          ? vm3.userData.sideLaserLocal : vm3.userData.laserLocal;
        start2 = new THREE.Vector3(l2.x, l2.y, l2.z).applyMatrix4(vm3.matrixWorld);
      } else {
        start2 = origin2.clone().add(camDir2.clone().multiplyScalar(0.35)).add(new THREE.Vector3(-0.1, -0.08, 0));
      }
      let dir2;
      if (inspecting && vm3 && vm3.visible) {
        vm3.updateMatrixWorld(true);
        dir2 = new THREE.Vector3(0, 0, -1).transformDirection(vm3.matrixWorld).normalize();
      } else {
        dir2 = origin2.clone().add(camDir2.clone().multiplyScalar(45)).sub(start2).normalize();
      }
      let end2 = start2.clone().add(dir2.clone().multiplyScalar(45));
      const hit2 = this.physics.raycast(start2.x, start2.y, start2.z, dir2.x, dir2.y, dir2.z, 45,
        body => body !== p.body && body.userData && (body.userData.type === 'obstacle' || body.userData.type === 'enemy' || body.userData.type === 'player' || body.userData.type === 'container'));
      if (hit2) end2 = new THREE.Vector3(hit2.point.x, hit2.point.y, hit2.point.z);
      this._laserBeam2.position.copy(start2.clone().add(end2).multiplyScalar(0.5));
      this._laserBeam2.scale.set(1, start2.distanceTo(end2), 1);
      this._laserBeam2.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), end2.clone().sub(start2).normalize());
      this._laserBeam2.visible = true;
      if (this._laserDot2) { this._laserDot2.position.copy(end2); this._laserDot2.visible = true; }
      laser2.item.dur = Math.max(0, (laser2.item.dur || 0) - dt * 0.62);
    } else {
      if (this._laserBeam2) this._laserBeam2.visible = false;
      if (this._laserDot2) this._laserDot2.visible = false;
    }

    if (lightOn) {
      if (!this._flashLight) {
        // 只保留真实聚光灯：旧版额外套了一个 10m 长的可见圆锥，
        // 转身/贴墙时会像弹簧一样伸长，视觉上非常出戏。
        this._flashLight = new THREE.SpotLight(0xfff4d8, 9.0, 58, Math.PI / 7, 0.62, 1.15);
        this._flashLight.castShadow = false;
        this._flashTarget = new THREE.Object3D();
        this.engine.renderer.scene.add(this._flashTarget);
        this._flashLight.target = this._flashTarget;
        this.engine.renderer.scene.add(this._flashLight);
      }
      const lo = new THREE.Vector3();
      cam.getWorldPosition(lo);
      const ld = new THREE.Vector3();
      cam.getWorldDirection(ld);
      // 灯从枪模上的灯头出射，开镜时不会从相机/枪后方照出去
      const vm2 = p.weaponGroup;
      let lightOrigin = lo.clone().add(ld.clone().multiplyScalar(0.28));
      if (vm2 && vm2.visible && vm2.userData && (vm2.userData.lightLocal || vm2.userData.sideLightLocal)) {
        vm2.updateMatrixWorld(true);
        const l = (lightEntry.slot === 'sideTactical' && vm2.userData.sideLightLocal)
          ? vm2.userData.sideLightLocal : vm2.userData.lightLocal;
        lightOrigin = new THREE.Vector3(l.x, l.y, l.z).applyMatrix4(vm2.matrixWorld);
      }
      this._flashLight.position.copy(lightOrigin);
      let lightDir;
      if (inspecting && vm2 && vm2.visible) {
        vm2.updateMatrixWorld(true);
        lightDir = new THREE.Vector3(0, 0, -1).transformDirection(vm2.matrixWorld).normalize();
      } else {
        const lightAim = lo.clone().add(ld.clone().multiplyScalar(20));
        lightDir = lightAim.sub(lightOrigin).normalize();
      }
      this._flashTarget.position.copy(lightOrigin).add(lightDir.multiplyScalar(14));
      this._flashTarget.updateMatrixWorld();
      this._flashLight.visible = true;
      lightEntry.item.dur = Math.max(0, (lightEntry.item.dur || 0) - dt * 0.45);
    } else if (this._flashLight) {
      this._flashLight.visible = false;
    }

    // ★ 第二件战术灯：独立 SpotLight，双灯可以同时亮，不会一盏开另一盏灭。
    const light2 = activeLights[1] || null;
    if (light2) {
      if (!this._flashLight2) {
        this._flashLight2 = new THREE.SpotLight(0xfff4d8, 7.5, 52, Math.PI / 7, 0.62, 1.15);
        this._flashLight2.castShadow = false;
        this._flashTarget2 = new THREE.Object3D();
        this.engine.renderer.scene.add(this._flashTarget2);
        this._flashLight2.target = this._flashTarget2;
        this.engine.renderer.scene.add(this._flashLight2);
      }
      const lo2 = new THREE.Vector3();
      cam.getWorldPosition(lo2);
      const ld2 = new THREE.Vector3();
      cam.getWorldDirection(ld2);
      const vm4 = p.weaponGroup;
      let lightOrigin2 = lo2.clone().add(ld2.clone().multiplyScalar(0.28));
      if (vm4 && vm4.visible && vm4.userData && (vm4.userData.lightLocal || vm4.userData.sideLightLocal)) {
        vm4.updateMatrixWorld(true);
        const l4 = (light2.slot === 'sideTactical' && vm4.userData.sideLightLocal)
          ? vm4.userData.sideLightLocal : vm4.userData.lightLocal;
        lightOrigin2 = new THREE.Vector3(l4.x, l4.y, l4.z).applyMatrix4(vm4.matrixWorld);
      }
      this._flashLight2.position.copy(lightOrigin2);
      let lightDir2;
      if (inspecting && vm4 && vm4.visible) {
        vm4.updateMatrixWorld(true);
        lightDir2 = new THREE.Vector3(0, 0, -1).transformDirection(vm4.matrixWorld).normalize();
      } else {
        lightDir2 = lo2.clone().add(ld2.clone().multiplyScalar(20)).sub(lightOrigin2).normalize();
      }
      this._flashTarget2.position.copy(lightOrigin2).add(lightDir2.multiplyScalar(14));
      this._flashTarget2.updateMatrixWorld();
      this._flashLight2.visible = true;
      light2.item.dur = Math.max(0, (light2.item.dur || 0) - dt * 0.45);
    } else if (this._flashLight2) {
      this._flashLight2.visible = false;
    }
    // 无第二件激光/灯时隐藏旧对象
    if (!activeLasers[1]) {
      if (this._laserBeam2) this._laserBeam2.visible = false;
      if (this._laserDot2) this._laserDot2.visible = false;
    }
    if (this._flashCone) this._flashCone.visible = false;
    if (inspecting) {
      const dp = document.getElementById('device-panel');
      if (dp) dp.style.display = 'none';
    } else {
      this._updateWeaponDeviceHud(laserEntries, lightEntries);
    }
  }

  // 激光/战术灯的 HUD 开关；不开就不耗电、无光束。
  _updateWeaponDeviceHud(laserEntries, lightEntries) {
    const p = this.player;
    let panel = document.getElementById('device-panel');
    if (!panel) {
      panel = document.createElement('div');
      panel.id = 'device-panel';
      panel.style.cssText = 'position:fixed;right:16px;top:200px;z-index:66;display:none;pointer-events:auto;touch-action:manipulation;padding:5px;border-radius:7px;background:rgba(6,18,28,.9);border:1px solid rgba(90,170,220,.5);flex-direction:column;gap:4px;min-width:112px';
      document.body.appendChild(panel);
      panel.addEventListener('click', (ev) => {
        const t = ev.target && ev.target.closest ? ev.target.closest('[data-device]') : null;
        if (!t) return;
        ev.preventDefault(); ev.stopPropagation();
        this._toggleWeaponDevice(t.dataset.device, t.dataset.deviceSlot || null);
      });
    }
    const lasers = Array.isArray(laserEntries) ? laserEntries : [];
    const lights = Array.isArray(lightEntries) ? lightEntries : [];
    if (!p || !p.alive || (!lasers.length && !lights.length)) { panel.style.display = 'none'; return; }
    panel.style.display = 'flex';
    const SLOT = { grip: '握把', sideTactical: '侧轨', muzzle: '枪口', sight: '瞄具' };
    const rows = [];
    for (const kind of ['laser', 'light']) {
      const entries = kind === 'laser' ? lasers : lights;
      for (const entry of entries) {
        if (!entry.item) continue;
        const ok = !entry.item.damaged && (entry.item.dur || 0) > 0;
        const on = !!entry.item.deviceOn;
        const label = (kind === 'laser' ? '激光' : '战术灯') + '·' + (SLOT[entry.slot] || entry.slot);
        rows.push(`<button data-device="${kind}" data-device-slot="${entry.slot}" style="min-height:28px;padding:3px 7px;border-radius:4px;font-family:inherit;font-size:10px;cursor:pointer;border:1px solid ${ok ? (on ? 'rgba(120,255,180,.8)' : 'rgba(120,180,220,.55)') : 'rgba(80,90,100,.4)'};background:${ok ? (on ? 'rgba(30,110,80,.8)' : 'rgba(20,45,65,.8)') : 'rgba(25,25,28,.6)'};color:${ok ? '#dff8ff' : '#6f7f8f'}">${label}：${ok ? (on ? '开' : '关') : '无'} <span style="color:#7fa8c0">${kind === 'laser' ? 'HOME' : 'END'}</span></button>`);
      }
    }
    const sig = rows.join('|');
    if (panel._sig === sig) return;
    panel._sig = sig;
    panel.innerHTML = rows.join('');
  }

  /* ===================== 尼珀斯尔外骨骼 ===================== */
  _exoActive(p = this.player) {
    const exo = p && p.exo;
    const ok = !!(exo && exo.battery && !exo.battery.damaged &&
      !exo.item.damaged && (exo.battery.dur || 0) > 0 && (exo.item.dur || 0) > 0);
    // ★ exo.active 是缓存：换上新电池后即使旧对象没来得及重建，也以电池实况为准。
    if (exo) exo.active = ok;
    return ok;
  }

  _toggleExoVisor() {
    const p = this.player;
    if (!p) return;
    // 容错：装备槽已换外骨骼/电池但运行时还没刷新时，先重建一次
    if (this._syncArmorFromInventory) this._syncArmorFromInventory();
    if (!this._exoActive(p)) { this._hint('外骨骼未激活：缺少可用科技电池或电子系统损坏', 'y'); return; }
    p.exoVisor = !p.exoVisor;
    if (p.exoVisor) {
      // ★ 戴上头显不是瞬间开屏：先走 NIPsel 冷启动，再进入蓝色战术叠层。
      p._exoBootUntil = this.time + 2.2;
      p._exoShutdownUntil = 0;
      this._playSFX('switch', { volume: 0.65 });
      this._log('外骨骼头戴装置已接入：NIPsel 战术链路冷启动', 'p');
    } else {
      p.exoAutoFire = false;
      p.exoMountIdx = -1;
      p._exoBootUntil = 0;
      p._exoShutdownUntil = this.time + 0.55;
      this._log('外骨骼头戴装置已断开：光学链路关闭', 'y');
    }
  }

  _toggleExoAutoFire() {
    const p = this.player;
    if (!p) return;
    if (!this._exoActive(p)) { this._hint('外骨骼未激活，无法启用自动火力', 'y'); return; }
    if (!p.exoAutoFire) {
      if (!p.exoVisor) {
        p.exoVisor = true;
        p._exoBootUntil = this.time + 2.2;
        p._exoShutdownUntil = 0;
      }
      const ready = (p.exoMounts || []).some(w => w && w.loaded && w.loaded.qty > 0 && !w.disabled);
      if (!ready) {
        this._hint('6 个挂载硬点上没有可开火的枪；先在详情里把枪装上去', 'y');
        return;
      }
    }
    p.exoAutoFire = !p.exoAutoFire;
    this._log('外骨骼自动火力：' + (p.exoAutoFire ? '开（由外骨骼自行瞄准）' : '关'), p.exoAutoFire ? 'p' : 'y');
  }

  // ★ 喷气背包：空中再按一次跳跃，向背后喷气并获得类似猫跃的抬升。
  //   只在电池供电时可用，按次扣电，不占用新的常驻按钮。
  _exoJet(p) {
    if (!p || !this._exoActive(p)) return false;
    // 喷气点火时从卧姿撑起，否则低碰撞体会贴着地面被向上推
    if (p.prone) p.prone = false;
    if (this.time < (p._exoJetCd || 0)) return false;
    const battery = p.exo.battery;
    if (!battery || (battery.dur || 0) < 6) {
      if (!p._exoJetHintT || this.time - p._exoJetHintT > 3) {
        p._exoJetHintT = this.time;
        this._hint('电池电量不足，喷气背包无法点火', 'y');
      }
      return false;
    }
    const yaw = this.engine.cameraCtl ? this.engine.cameraCtl.yaw : 0;
    const backX = -Math.sin(yaw);
    const backZ = Math.cos(yaw);
    p._jetpackVX = backX * 11.0;
    p._jetpackVZ = backZ * 11.0;
    p._jetpackUntil = this.time + 0.34;
    p.body.velocity.x = p._jetpackVX;
    p.body.velocity.z = p._jetpackVZ;
    p.body.velocity.y = Math.max(p.body.velocity.y, 8.4);
    p.body.wake();
    battery.dur = Math.max(0, battery.dur - 7);
    p.exo.energy = battery.dur;
    p._exoJetCd = this.time + 1.15;
    this.engine.cameraCtl && this.engine.cameraCtl.shake(0.42, 0.22);
    this._playSFX('switch', { volume: 0.5 });
    this.emitSound('malignant', 0.35, 16, p.body.position.x, p.body.position.z, 'player', 'player');
    if (this._spawnTracer) {
      this._spawnTracer(p.body.position.x, p.body.position.y - 0.2, p.body.position.z,
        p.body.position.x + backX * 2.2, p.body.position.y - 1.2, p.body.position.z + backZ * 2.2, 0x7be8ff);
    }
    this._log('喷气背包点火：向后跃迁，电量 -7', 'p');
    return true;
  }

  _updateExoskeleton(dt) {
    const p = this.player;
    if (!p) return;
    const exo = p.exo;
    const active = this._exoActive(p);
    if (!active) {
      p.exoVisor = false;
      p.exoAutoFire = false;
      p.exoMountIdx = -1;
    }
    if (active) {
      let drain = 0;
      // ★ 不戴头显就不耗头显/自动火力的待机电；只有主动开着的系统才计费。
      if (p.exoVisor) drain += 1.1;
      if (p.exoAutoFire) drain += 2.0;
      if (p._exoSprint && p.exoVisor) drain += 3.2;
      if (drain > 0) {
        exo.battery.dur = Math.max(0, (exo.battery.dur || 0) - drain * dt);
        exo.energy = exo.battery.dur;
        if (exo.battery.dur <= 0) {
          exo.active = false;
          p.exoVisor = false;
          p.exoAutoFire = false;
          p.exoMountIdx = -1;
          this._log('外骨骼电池耗尽：能量抵消与辅助系统离线', 'r');
        }
      }
      // 头戴装置：每 0.5s 标记视野内敌对目标
      if (!p._controllingDrone && p.exoVisor && this.time > (p._exoMarkT || 0)) {
        p._exoMarkT = this.time + 0.5;
        for (const e of this.enemies) {
          if (!e.alive || e.isAlly) continue;
          const d = Math.hypot(e.body.position.x - p.body.position.x, e.body.position.z - p.body.position.z);
          if (d > 70) continue;
          if (!AISystem._checkLOS(this, p, e)) continue;
          this._markEntity(e, 1.3, 'exo', 'player');
        }
      }
      // ★ 自动火力：只操纵外骨骼 6 个硬点上的枪，由外骨骼自己瞄准；
      //   不再“替玩家按住扳机”，也不消耗玩家手里的枪。
      // ★ 操控无人机时外骨骼自动火力仍然工作：由本体硬点自行防卫，不等玩家退出无人机。
      if (p.exoVisor && p.exoAutoFire && this.time > (p._exoBootUntil || 0) &&
          exo.battery.dur > (exo.battery.durMax || 300) * 0.04 && p.fireCd <= 0) {
        if (this.time > (p._exoFireT || 0)) {
          p._exoFireT = this.time + 0.02;
          let best = null, bestD = 60;
          for (const e of this.enemies) {
            if (!e.alive || e.isAlly || !e.body) continue;
            if (!this.isHostile('player', e.spec ? e.spec.faction : e.faction)) continue;
            const d = Math.hypot(e.body.position.x - p.body.position.x, e.body.position.z - p.body.position.z);
            if (d >= bestD) continue;
            if (!AISystem._checkLOS(this, p, e)) continue;
            best = e; bestD = d;
          }
          const mounts = (p.exoMounts || [])
            .map((w, i) => ({ w, i }))
            .filter(o => o.w && o.w.loaded && o.w.loaded.qty > 0 && !o.w.disabled);
          if (!mounts.length) {
            if (!p._exoMountHintT || this.time - p._exoMountHintT > 10) {
              p._exoMountHintT = this.time;
              this._hint('自动火力待机：挂载硬点没有已装填的枪', 'y');
            }
          } else if (best) {
            if (this._hasFriendlyInLine(p, best)) best = null;
            if (best) {
              // ★ 优先使用玩家当前“接管”的那把硬点枪；没接管才轮到其他硬点。
              let pick = mounts.find(o => o.i === p.exoMountIdx);
              if (!pick) pick = mounts.find(o => o.i === p._exoAutoIdx);
              if (!pick) pick = mounts[0];
              p._exoAutoIdx = pick.i;
              const cw = pick.w;
              cw._exoMountIndex = pick.i;
              cw._forceAim = {
                x: best.body.position.x,
                y: best.body.position.y + (best.body.halfH || 0.9) * 0.25,
                z: best.body.position.z,
              };
              cw._exoAutoShot = true;
              this._fireWeapon(p, cw, true, best);
              cw._exoAutoShot = false;
              cw._forceAim = null;
              exo.battery.dur = Math.max(0, exo.battery.dur - 0.18);
              exo.energy = exo.battery.dur;
            }
          }
        }
      }
    } else {
      p._exoBootUntil = 0;
    }
    this._updateExoHud(active, exo);
  }

  _updateExoHud(active, exo) {
    const p = this.player;
    let panel = document.getElementById('exo-panel');
    if (!panel) {
      panel = document.createElement('div');
      panel.id = 'exo-panel';
      panel.style.cssText = 'position:fixed;left:50%;top:120px;transform:translateX(-50%);z-index:65;display:none;pointer-events:auto;touch-action:manipulation;padding:8px 11px;border-radius:8px;background:rgba(4,14,22,.95);border:1px solid rgba(80,220,255,.7);color:#bfefff;font-size:10px;line-height:1.5;letter-spacing:.4px;box-shadow:0 0 20px rgba(40,180,255,.3);text-align:center;min-width:270px';
      const hud = document.getElementById('hud');
      (hud || document.body).appendChild(panel);
      panel.addEventListener('click', (ev) => {
        const t = ev.target && ev.target.closest ? ev.target.closest('[data-exo-act]') : null;
        if (!t) return;
        ev.preventDefault();
        ev.stopPropagation();
        const act = t.dataset.exoAct;
        if (act === 'auto') this._toggleExoAutoFire();
        else if (act === 'visor') this._toggleExoVisor();
        else if (act === 'mount') this._selectExoMount(parseInt(t.dataset.exoIdx, 10) || 0);
      });
    }
    if (!exo) { panel.style.display = 'none'; return; }
    panel.style.display = 'block';
    const pct = Math.round(Math.max(0, Math.min(100, ((exo.battery && exo.battery.dur) || 0) / ((exo.battery && exo.battery.durMax) || 300) * 100)));
    const state = active ? (p.exoVisor ? (pct > 25 ? '在线' : '低电量') : '待机（未戴头显）') : '离线';
    const mounts = p.exoMounts || [];
    const mountSig = mounts.map(w => w ? ((w.item && w.item.uid) + ':' + (w.loaded ? w.loaded.qty : 0)) : '-').join(',');
    const sig = [active, pct, p.exoVisor, p.exoAutoFire, state, p.exoMountIdx, mountSig].join('|');
    if (panel._sig === sig) return;
    panel._sig = sig;
    let mountHtml = '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:3px;margin-top:4px">';
    for (let i = 0; i < 6; i++) {
      const w = mounts[i];
      const on = p.exoMountIdx === i;
      const nm = w ? this.engine.i18n.t(w.def.name || '武器') : '空';
      const qty = w && w.loaded ? w.loaded.qty : 0;
      mountHtml += `<button data-exo-act="mount" data-exo-idx="${i}" style="min-height:26px;padding:3px 4px;border-radius:4px;border:1px solid ${on ? '#7be8ff' : 'rgba(90,160,200,.45)'};background:${on ? 'rgba(40,120,160,.7)' : 'rgba(20,55,75,.65)'};color:#dff8ff;font-family:inherit;font-size:9px;cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${i + 4} ${this.engine.i18n.t(nm)}${w ? ' ' + qty : ''}</button>`;
    }
    mountHtml += '</div>';
    panel.innerHTML =
      '<b style="color:#7be8ff;letter-spacing:2px">NIPsel 外骨骼</b> · ' +
      (active ? '<span style="color:#8fe8b0">' + state + '</span>' : '<span style="color:#ff7b6b">' + state + '</span>') +
      '<br>电量 <b style="color:' + (pct > 30 ? '#8fe8b0' : '#ffb066') + '">' + pct + '%</b>' +
      ' · 头显 <b style="color:' + (p.exoVisor ? '#8fe8b0' : '#6f8fae') + '">' + (p.exoVisor ? '已戴' : '未戴') + '</b>' +
      ' · 自动火力 <b style="color:' + (p.exoAutoFire ? '#8fe8b0' : '#6f8fae') + '">' + (p.exoAutoFire ? '开' : '关') + '</b>' +
      '<div style="display:flex;gap:4px;justify-content:center;margin-top:4px">' +
      '<button data-exo-act="visor" style="min-height:28px;padding:4px 10px;border-radius:4px;border:1px solid rgba(120,230,255,.7);background:rgba(30,90,120,.8);color:#dff8ff;font-family:inherit;font-size:10px;cursor:pointer">头显 L</button>' +
      '<button data-exo-act="auto" style="min-height:28px;padding:4px 10px;border-radius:4px;border:1px solid rgba(120,230,255,.7);background:rgba(30,90,120,.8);color:#dff8ff;font-family:inherit;font-size:10px;cursor:pointer">自动火力 I</button>' +
      '</div>' + mountHtml;
  }

  _updateExoOverlay() {
    let ov = document.getElementById('exo-overlay');
    if (!ov) {
      if (!document.getElementById('exo-overlay-style')) {
        const st = document.createElement('style');
        st.id = 'exo-overlay-style';
        st.textContent = `
          @keyframes exoBootPulse { 0%{opacity:0;letter-spacing:14px;filter:blur(8px)} 45%{opacity:1;filter:blur(0)} 100%{opacity:1;letter-spacing:7px} }
          @keyframes exoBootBar { 0%{width:0} 100%{width:100%} }
          @keyframes exoScan { 0%{transform:translateY(-100%)} 100%{transform:translateY(100%)} }
          #exo-boot-screen{position:absolute;inset:0;background:#02060a;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#7be8ff;font-family:"Courier New",monospace}
          #exo-boot-screen .logo{font-size:44px;font-weight:900;letter-spacing:7px;color:#e8fbff;text-shadow:0 0 14px #2ad4ff,0 0 40px #2ad4ff;animation:exoBootPulse 1.4s ease-out both}
          #exo-boot-screen .sub{margin-top:6px;font-size:10px;letter-spacing:5px;color:#6fc8ff;opacity:.9}
          #exo-boot-screen .barwrap{margin-top:22px;width:240px;height:2px;background:rgba(80,200,255,.18)}
          #exo-boot-screen .bar{height:100%;background:#7be8ff;box-shadow:0 0 10px #2ad4ff;animation:exoBootBar 1.9s ease-out both}
          #exo-boot-screen .log{margin-top:14px;font-size:8px;line-height:1.7;letter-spacing:2px;color:#4fa8cc;text-align:left}
          #exo-hud-screen{position:absolute;inset:0;display:none}
          #exo-hud-screen .corner{position:absolute;width:26px;height:26px;border-color:rgba(100,235,255,.5);border-style:solid;border-width:0}
          #exo-hud-screen .tl{left:18px;top:16px;border-left-width:1px;border-top-width:1px}
          #exo-hud-screen .tr{right:18px;top:16px;border-right-width:1px;border-top-width:1px}
          #exo-hud-screen .bl{left:18px;bottom:16px;border-left-width:1px;border-bottom-width:1px}
          #exo-hud-screen .br{right:18px;bottom:16px;border-right-width:1px;border-bottom-width:1px}
          #exo-hud-screen .scan{position:absolute;left:0;right:0;height:25%;background:linear-gradient(180deg,transparent,rgba(80,220,255,.06),transparent);animation:exoScan 5.5s linear infinite}
          #exo-hud-screen .tag{position:absolute;top:18px;color:#7be8ff;font-size:9px;letter-spacing:2px;text-shadow:0 0 8px #2ad4ff;font-family:"Courier New",monospace}
          #exo-hud-screen .bat{right:22px;color:#8fe8b0;font-size:10px;letter-spacing:1px;font-family:"Courier New",monospace}
          #exo-shutdown{position:absolute;inset:0;background:#010305;display:none;align-items:center;justify-content:center;color:#ff6b6b;font-family:"Courier New",monospace;font-size:12px;letter-spacing:4px}
        `;
        document.head.appendChild(st);
      }
      ov = document.createElement('div');
      ov.id = 'exo-overlay';
      ov.style.cssText = 'position:fixed;inset:0;z-index:80;pointer-events:none;display:none;background:radial-gradient(ellipse at center,rgba(20,110,150,.06),rgba(8,40,60,.20) 60%,rgba(2,10,18,.55) 100%);box-shadow:inset 0 0 110px rgba(30,180,230,.20)';
      ov.innerHTML = '<div id="exo-hud-screen">' +
        '<div class="scan"></div>' +
        '<div class="corner tl"></div><div class="corner tr"></div><div class="corner bl"></div><div class="corner br"></div>' +
        '<div class="tag" style="left:32px">NIPsel TACTICAL LINK // ONLINE</div>' +
        '<div class="tag bat" id="exo-overlay-bat">BAT --%</div>' +
        '<div class="tag" style="left:32px;bottom:22px;color:#5fa8c8;font-size:8px">OPTICS: MANUAL · RELAY: SQUAD-DEGRADED</div>' +
        '</div>' +
        '<div id="exo-boot-screen"><div class="logo">NIPsel</div><div class="sub">TACTICAL EXOSKELETON</div>' +
        '<div class="barwrap"><div class="bar"></div></div>' +
        '<div class="log">NEURAL LINK ........ OK<br>OPTICAL RELAY ...... OK<br>BALLISTIC TRACKING . OK<br>MICRO-MISSILE BUS .. STANDBY</div></div>' +
        '<div id="exo-shutdown">LINK TERMINATED // OPTICS OFFLINE</div>';
      document.body.appendChild(ov);
    }
    const p = this.player;
    const worn = !!(p && p.exoVisor && !p._controllingDrone && this._exoActive(p));
    const booting = worn && this.time < (p._exoBootUntil || 0);
    const shutting = !worn && !!(p && this.time < (p._exoShutdownUntil || 0));
    ov.style.display = (worn || shutting) ? 'block' : 'none';
    if (!worn && !shutting) return;
    const mode = booting ? 'boot' : (worn ? 'online' : 'shutdown');
    const hudEl = document.getElementById('exo-hud-screen');
    const bootEl = document.getElementById('exo-boot-screen');
    const shutEl = document.getElementById('exo-shutdown');
    if (hudEl) hudEl.style.display = mode === 'online' ? 'block' : 'none';
    if (bootEl) bootEl.style.display = mode === 'boot' ? 'flex' : 'none';
    if (shutEl) shutEl.style.display = mode === 'shutdown' ? 'flex' : 'none';
    if (mode === 'online') {
      const bat = document.getElementById('exo-overlay-bat');
      if (bat) bat.textContent = 'BAT ' + Math.round((p.exo.battery.dur || 0) / (p.exo.battery.durMax || 300) * 100) + '% · AUTO ' + (p.exoAutoFire ? 'ON' : 'OFF');
    }
  }

  // ★ Boss 台词/语音：字幕 + 浏览器语音合成（无外部音频资源时也能“说话”）。
  _bossSpeak(enemy, eventName) {
    const spec = enemy && enemy.spec;
    const barks = spec && spec.barks;
    const lines = barks && barks[eventName];
    if (!lines || !lines.length) return;
    if (eventName !== 'death' && this.time < (enemy._barkCd || 0)) return;
    if (eventName !== 'death') enemy._barkCd = this.time + (eventName === 'combat' ? 30 : 3);
    const line = lines[Math.floor(Math.random() * lines.length)];
    const name = this.engine.i18n.t(spec.name || 'Boss');
    let el = document.getElementById('boss-speech');
    if (!el) {
      el = document.createElement('div');
      el.id = 'boss-speech';
      el.style.cssText = 'position:fixed;left:50%;bottom:140px;transform:translateX(-50%);z-index:72;display:none;pointer-events:none;max-width:min(620px,88vw);padding:7px 14px;border-radius:7px;background:rgba(30,6,6,.9);border:1px solid rgba(255,90,80,.55);color:#ffe0d0;font-size:12px;line-height:1.5;letter-spacing:.5px;text-align:center;text-shadow:0 1px 4px #000';
      document.body.appendChild(el);
    }
    el.style.display = 'block';
    el.textContent = name + '：' + line;
    clearTimeout(this._bossSpeechTimer);
    this._bossSpeechTimer = setTimeout(() => { if (el) el.style.display = 'none'; }, 4200);
    // 浏览器语音合成：不阻塞游戏；不同 Boss 用不同音高
    if (this.engine.profile.get('audio.bossVoice', true) && typeof window !== 'undefined' &&
        window.speechSynthesis && typeof SpeechSynthesisUtterance !== 'undefined') {
      try {
        const u = new SpeechSynthesisUtterance(line);
        u.lang = 'zh-CN';
        u.rate = 0.94;
        u.pitch = (spec.name && spec.name.includes('boss_yukino')) ? 1.15 : (spec.faction === 'nipsel' ? 0.72 : 0.92);
        u.volume = 0.75;
        window.speechSynthesis.cancel();
        window.speechSynthesis.speak(u);
      } catch (_) {}
    }
  }

  // ★ Boss 状态条：屏幕顶部常显最近 Boss 的名称/血量/距离，配合小地图红点与光柱定位。
  _updateBossBar() {
    let bar = document.getElementById('boss-bar');
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'boss-bar';
      bar.style.cssText = 'position:fixed;left:50%;top:58px;transform:translateX(-50%);z-index:57;display:none;pointer-events:none;min-width:280px;max-width:min(560px,92vw);padding:7px 14px 8px;border-radius:8px;background:linear-gradient(180deg,rgba(44,8,8,.92),rgba(16,6,6,.9));border:1px solid rgba(255,80,70,.65);box-shadow:0 0 22px rgba(255,40,30,.25);color:#ffd8cc;font-size:11px;letter-spacing:1px;text-align:center';
      document.body.appendChild(bar);
    }
    const p = this.player;
    if (!this.engine.profile.get('visual.bossMarkers', false)) { bar.style.display = 'none'; return; }
    if (!p || !p.alive || this._deathReplayFrames) { bar.style.display = 'none'; return; }
    let boss = null, bd = Infinity;
    for (const e of this.enemies) {
      if (!e.alive || !e.isBoss || !e.body) continue;
      const d = Math.hypot(e.body.position.x - p.body.position.x, e.body.position.z - p.body.position.z);
      if (d < bd) { bd = d; boss = e; }
    }
    if (!boss) { bar.style.display = 'none'; return; }
    const hp = Math.max(0, Math.round(boss.status ? boss.status.healthQuality : 100));
    const name = this.engine.i18n.t(boss.spec.name || 'Boss');
    const sig = name + '|' + hp + '|' + Math.round(bd);
    bar.style.display = 'block';
    if (bar._sig === sig) return;
    bar._sig = sig;
    bar.innerHTML =
      '<div style="display:flex;justify-content:space-between;gap:12px;align-items:baseline">' +
      '<span style="color:#ff8b7b;font-weight:800;letter-spacing:2px">⚠ BOSS · ' + name + '</span>' +
      '<span style="color:#ffb066;font-size:10px">' + Math.round(bd) + 'm</span></div>' +
      '<div style="margin-top:4px;height:7px;background:rgba(0,0,0,.6);border:1px solid rgba(255,100,90,.35);border-radius:4px;overflow:hidden">' +
      '<div style="height:100%;width:' + hp + '%;background:linear-gradient(90deg,#8a1414,#ff4a3a);box-shadow:0 0 10px rgba(255,60,40,.6)"></div></div>';
  }

// ★ 敌人手里的枪按“实际武器 + 实际配件”生成外观，替换 engine 里的占位方盒。
//   这样狙击手有倍镜、步枪兵有制退器/握把、机枪有弹箱，而不是全员裸枪。
_refreshEnemyWeaponVisual(enemy) {
  const w = enemy && enemy.weapon;
  const def = w && w.def;
  if (enemy._gunVis && (!def || def.melee)) {
    enemy._gunVis.visible = false;
    enemy._gunVisSig = null;
    return;
  }
  if (!def) {
    // 平民/空手单位：把 engine 的占位枪藏起来，只保留人形。
    if (enemy.mesh) enemy.mesh.traverse(o => { if (o.name === '__default_gun__' || o.name === '__default_barrel__') o.visible = false; });
    return;
  }
  if (def.melee || !enemy.mesh) {
    if (enemy.mesh) enemy.mesh.traverse(o => { if (o.name === '__default_gun__' || o.name === '__default_barrel__') o.visible = false; });
    return;
  }
  const modIds = (w.mods && Array.isArray(w.mods.list)) ? w.mods.list.map(m => (m.def && m.def.id) || '').join(',') : '';
  const sig = (w.defId || def.id || '') + '|' + modIds;
  if (enemy._gunVisSig === sig) return;
  enemy._gunVisSig = sig;
  // 占位枪/旧狙击长管只隐藏一次
  enemy.mesh.traverse(o => {
    if (o.name === '__default_gun__' || o.name === '__default_barrel__') o.visible = false;
  });
  if (enemy._gunVis) {
    if (enemy._gunVis.parent) enemy._gunVis.parent.remove(enemy._gunVis);
    enemy._gunVis.traverse(o => {
      if (o.geometry) o.geometry.dispose();
      if (o.material && !Array.isArray(o.material)) o.material.dispose();
    });
  }
  const cls = AISystem._weaponClass(def);
  const dims = {
    pistol:  { len: 0.30, bw: 0.075, bh: 0.09 },
    smg:     { len: 0.42, bw: 0.082, bh: 0.10 },
    rifle:   { len: 0.56, bw: 0.088, bh: 0.11 },
    lmg:     { len: 0.62, bw: 0.105, bh: 0.14 },
    sniper:  { len: 0.68, bw: 0.086, bh: 0.105 },
    shotgun: { len: 0.60, bw: 0.09,  bh: 0.115 },
    launcher:{ len: 0.58, bw: 0.11,  bh: 0.15 },
  }[cls] || { len: 0.56, bw: 0.088, bh: 0.11 };
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: def.color || 0x2b3542, roughness: 0.5, metalness: 0.5 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1c2328, roughness: 0.45, metalness: 0.6 });
  const lensMat = new THREE.MeshStandardMaterial({ color: 0x6fd8ff, emissive: 0x2a7ea0, emissiveIntensity: 0.7, metalness: 0.8, roughness: 0.15 });
  const addBox = (mat, sx, sy, sz, x, y, z, rx = 0) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
    m.position.set(x, y, z);
    if (rx) m.rotation.x = rx;
    group.add(m);
    return m;
  };
  const addCyl = (mat, r, len, x, y, z) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 10), mat);
    m.rotation.x = Math.PI / 2;
    m.position.set(x, y, z);
    group.add(m);
    return m;
  };
  // 机匣 / 枪管 / 护木
  addBox(bodyMat, dims.bw, dims.bh, dims.len, 0, 0, 0);
  addCyl(darkMat, 0.018, Math.max(0.18, dims.len * 0.55), 0, 0.02, dims.len * 0.68);
  addBox(darkMat, dims.bw * 0.9, dims.bh * 0.5, dims.len * 0.32, 0, -0.005, dims.len * 0.12);
  // 握把
  addBox(darkMat, 0.045, 0.14, 0.06, 0, -dims.bh * 0.9, -dims.len * 0.18, -0.2);
  // 弹匣：实际装了弹匣才显示；弹鼓/弹箱更大
  if (w.item && w.item.attachments && w.item.attachments.mag) {
    const magItem = w._inv && w._inv.items.get(w.item.attachments.mag);
    const magDef = magItem && w._inv.getDef(magItem);
    const big = !!(magDef && (magDef.capacity || 0) >= 40);
    addBox(darkMat, dims.bw * (big ? 0.95 : 0.62), big ? 0.24 : 0.16, big ? 0.16 : 0.09, 0, -dims.bh * 0.8, dims.len * 0.08);
  }
  // 瞄具：装了就画镜筒，倍镜更长
  const sight = w.mods && w.mods.list ? w.mods.list.find(m => m.slot === 'sight') : null;
  if (sight) {
    const zoom = sight.def && sight.def.stats ? (sight.def.stats.zoom || 1) : 1;
    const scopeLen = zoom >= 4 ? 0.22 : 0.15;
    addCyl(darkMat, 0.035, scopeLen, 0, dims.bh * 0.75, -0.02);
    addCyl(lensMat, 0.031, 0.008, 0, dims.bh * 0.75, -0.02 + scopeLen / 2 + 0.004);
    addBox(darkMat, 0.02, 0.04, 0.03, 0, dims.bh * 0.5, -0.02);
    const hood = w.mods.list.find(m => m.slot === 'lensHood');
    if (hood) addCyl(darkMat, 0.048, 0.09, 0, dims.bh * 0.75, -0.02 + scopeLen / 2 + 0.05);
  }
  // 枪口：抑制器 / 制退器
  const muzzle = w.mods && w.mods.list ? w.mods.list.find(m => m.slot === 'muzzle') : null;
  if (muzzle) {
    const silent = !!(muzzle.def && muzzle.def.stats && muzzle.def.stats.soundMul < 0.8);
    addCyl(darkMat, silent ? 0.036 : 0.03, silent ? 0.18 : 0.07, 0, 0.02, dims.len * 0.68 + dims.len * 0.27 + 0.04);
  }
  // 枪托 / 前握把
  if (w.mods && w.mods.list && w.mods.list.some(m => m.slot === 'stock')) {
    addBox(darkMat, dims.bw * 0.9, dims.bh * 0.75, 0.20, 0, -0.01, -dims.len * 0.62);
  }
  if (w.mods && w.mods.list && w.mods.list.some(m => m.slot === 'grip')) {
    addBox(darkMat, 0.04, 0.09, 0.05, 0, -dims.bh * 0.85, dims.len * 0.16);
  }
  group.position.set(0.25, 1.55, 0.40);
  group.name = '__enemy_weapon__';
  enemy.mesh.add(group);
  enemy._gunVis = group;
}

_syncMeshes(dt){
  const p = this.player;
  if (p && p.mesh) {
    p.mesh.position.set(p.body.position.x, p.body.footY, p.body.position.z);
    p.mesh.rotation.y = Math.PI - p.angle;
  }
  for (const e of this.enemies) {
    if (!e.mesh) continue;

    if (!e.alive) {
      if (e.deathTimer !== undefined && e.deathTimer > 0) {
        e.deathTimer -= dt;
        const total = e.deathTotal || 0.6;
        const t = Math.min(1, 1 - Math.max(0, e.deathTimer) / total);
        const et = 1 - Math.pow(1 - t, 3);
        e.mesh.rotation.z = (Math.PI / 2) * et;
        if (e.deathStartY !== undefined) {
          e.mesh.position.y = e.deathStartY - et * 0.2;
        }
        e.mesh.traverse(obj => {
          if (obj.isMesh && obj.material && obj.material.emissive) {
            obj.material.emissive.setHex(0x000000);
            obj.material.emissiveIntensity = 0;
          }
        });
        if (e.deathTimer <= 0) e.mesh.visible = !!e.trainingDummy;
      } else {
        e.mesh.visible = !!e.trainingDummy;
      }
      continue;
    }

    // ★ 视觉平滑：碰撞体换高度（蹲/起身/翻越）与朝向突变（绕障/转身）时，
    //   模型不再逐帧瞬移或像陀螺一样旋转；逻辑朝向 enemy.angle 仍即时生效。
    this._refreshEnemyWeaponVisual(e);
    if (e._visY === undefined || Math.abs(e._visY - e.body.footY) > 2.5) e._visY = e.body.footY;
    if (e._visYaw === undefined) e._visYaw = Math.PI / 2 - e.angle;
    e._visY += (e.body.footY - e._visY) * Math.min(1, dt * 16);
    const targetYaw = Math.PI / 2 - e.angle;
    let dYaw = ((targetYaw - e._visYaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    const maxTurn = 10 * dt;
    e._visYaw += Math.max(-maxTurn, Math.min(maxTurn, dYaw));

    if (e.isDownedState) {
      e.mesh.position.set(e.body.position.x, 0.18, e.body.position.z);
      e.mesh.rotation.z = Math.PI / 2;
      e.mesh.rotation.y = e._visYaw;
      e.mesh.scale.set(1, 1, 1);
      e.mesh.rotation.x = 0;
    } else {
      // ★ 被抚摸时的即时反应：轻轻一跳 + 面向玩家（只影响视觉，不改碰撞体）。
      const _petBob = (e.isAlly && e._petReactT > 0)
        ? Math.max(0, Math.sin(e._petReactT * 22)) * 0.07 : 0;
      e.mesh.position.set(e.body.position.x, e._visY + _petBob, e.body.position.z);
      e.mesh.rotation.y = e._visYaw;
      e.mesh.rotation.z = 0;
      // ★ 姿态可视化：蹲下压低、趴下更矮并前倾；不再“人蹲了模型还站着”。
      const wantScale = e.prone ? 0.42 : (e.isCrouching ? 0.72 : 1);
      e._visScaleY = (e._visScaleY === undefined) ? wantScale
        : e._visScaleY + (wantScale - e._visScaleY) * Math.min(1, dt * 12);
      e.mesh.scale.set(1, e._visScaleY, e.prone ? 1.12 : 1);
      e.mesh.rotation.x = (e.prone ? -0.35 : 0) + (e.isCrouching ? -0.05 : 0);
    }

    this._updateGlowState(e, dt);

    if (e.hitFlash > 0) {
      e.hitFlash -= dt;
      e.mesh.traverse(obj => {
        if (obj.isMesh && obj.material && obj.material.emissive) {
          obj.material.emissive.setHex(0xffffff);
          obj.material.emissiveIntensity = 0.8;
        }
      });
    } else {
      e.mesh.traverse(obj => {
        if (obj.isMesh && obj.material && obj.material.emissive) {
          obj.material.emissive.setHex(0x000000);
          obj.material.emissiveIntensity = 0;
        }
      });
    }
  }
}

  pause(){ this.paused = true; }
  resume(){ this.paused = false; }

_end(success){
if (!this.running) return;
this.running = false;
this._killcamKiller = null;
this._deathReplayFrames = null;
this._deathReplayKiller = null;
this._hideKillcamLabel();
// ★ 清理死亡姿态，避免污染下一局
if (this.engine.cameraCtl && this.engine.cameraCtl.resetDeathPose) {
  this.engine.cameraCtl.resetDeathPose();
}
// ★ 收起眼皮 + 清掉死亡暗红蒙版/受击闪光/技能滤镜
this._resetScreenFx();
try { this._processModeHook('onMatchEnd', success); }
  catch (e) { console.error('[Mode] onMatchEnd:', e); }
  if (this.modeConfig && this.modeConfig.teardown) {
    try { this.modeConfig.teardown(this); }
    catch (e) { console.error('[Mode] teardown:', e); }
  }
  if (this.onEnd) {
  try {
    const lootValue = this._computeLootValue();
    this.player.carriedValue = lootValue;
    this.onEnd(success, {
      kills: this.player.kills,
      accuracy: this.stats.shots > 0 ? Math.round(this.stats.hits / this.stats.shots * 100) : 0,
      dealt: Math.round(this.player.dealt),
      taken: Math.round(this.player.taken),
      time: Math.round(this.time),
      carriedValue: lootValue,
    });
  } catch (e) {
    console.error('[World._end] onEnd 回调异常：', e);
  }
}
}

destroy(){
// ★ 退出战局/切换现场前先把 field 的 DOM、公民与信标清掉，避免残留到下一局。
if (this.field) { try { this.field.detach(); } catch (e) { console.warn('[Field] detach', e); } }
this.running = false;
this.paused = false;
// ★ 压弹进程属于本世界：退出时清掉锁定状态，避免背包 UI 把下一局物品当成“压弹中”。
this._loadJob = null;
if (this.actionProcess) this.actionProcess.clearPassives();
// 清掉友方战术对话，避免下一局残留上一队的话
const _squadChatEl = document.getElementById('squad-chat');
if (_squadChatEl) _squadChatEl.innerHTML = '';
this._squadChat = [];
// ★ 轮盘监听器属于本世界，退出时解绑，避免多局叠加
if (this._wheelBound) {
  try {
    document.removeEventListener('pointermove', this._onWheelPointerMove, true);
    document.removeEventListener('pointerdown', this._onWheelPointerDown, true);
    document.removeEventListener('pointerup', this._onWheelPointerUp, true);
    document.removeEventListener('pointercancel', this._onWheelPointerCancel, true);
    document.removeEventListener('mousedown', this._onWheelMouseDown, true);
    document.removeEventListener('mouseup', this._onWheelMouseUp, true);
    window.removeEventListener('keydown', this._onWheelKey, true);
  } catch (_) {}
  this._wheelBound = false;
}
if (this._replayBadgeTextures) {
  for (const tex of this._replayBadgeTextures.values()) { try { tex.dispose(); } catch (_) {} }
  this._replayBadgeTextures.clear();
}
this._clearReplayBadges();
// ★ 如果正在回放时退出，别把回放 HUD/遮罩带进菜单或下一局
this.replayMode = false;
document.getElementById('replay-overlay')?.remove();
document.getElementById('exo-overlay')?.remove();
document.getElementById('exo-panel')?.remove();
document.getElementById('device-panel')?.remove();
document.getElementById('boss-bar')?.remove();
document.getElementById('boss-speech')?.remove();
document.getElementById('scope-overlay')?.remove();
document.getElementById('ai-status-layer')?.remove();
if (this.asce) this._removeAsceFx(this.asce);
// 即使本局没有 Assee，也要清掉残留的波动环/HUD/语音字幕
if (this._pspaceWaves && this._pspaceWaves.length) {
  for (const w of this._pspaceWaves) {
    if (!w || !w.mesh) continue;
    this.engine.renderer.scene.remove(w.mesh);
    if (w.mesh.geometry) w.mesh.geometry.dispose();
    if (w.mesh.material) w.mesh.material.dispose();
  }
  this._pspaceWaves.length = 0;
}
// ★ 破碎碎片/凝实动画/投掷提示都是本局的 DOM 或 scene 节点，退出时统一清掉。
if (this._pspaceShatters && this._pspaceShatters.length) {
  for (const fx of this._pspaceShatters) {
    if (!fx || !fx.group) continue;
    if (fx.group.parent) fx.group.parent.remove(fx.group);
    fx.group.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
  }
  this._pspaceShatters.length = 0;
}
if (this._momentMaterialize) this._momentMaterialize.length = 0;
document.getElementById('nade-warning')?.remove();
document.getElementById('throw-charge')?.remove();
if (this.enemyDrones && this.enemyDrones.length) {
  for (const d of this.enemyDrones) { try { this._removeMomentDrone(d); } catch (_) {} }
  this.enemyDrones.length = 0;
}
if (this._momentPortals && this._momentPortals.length) {
  for (const m of this._momentPortals) {
    if (!m || !m.mesh) continue;
    if (m.mesh.parent) m.mesh.parent.remove(m.mesh);
    m.mesh.traverse(o => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) o.material.dispose();
    });
  }
  this._momentPortals.length = 0;
}
this._removeAsceHud();
if (this._asceVoiceEl) { this._asceVoiceEl.remove(); this._asceVoiceEl = null; }
clearTimeout(this._asceVoiceTimer);
try { if (typeof window !== 'undefined' && window.speechSynthesis) window.speechSynthesis.cancel(); } catch (_) {}
if (this._flashLight) {
  this.engine.renderer.scene.remove(this._flashLight);
  this._flashLight = null;
}
if (this._flashTarget) {
  this.engine.renderer.scene.remove(this._flashTarget);
  this._flashTarget = null;
}
if (this._flashCone) {
  this.engine.renderer.scene.remove(this._flashCone);
  if (this._flashCone.geometry) this._flashCone.geometry.dispose();
  if (this._flashCone.material) this._flashCone.material.dispose();
  this._flashCone = null;
}
if (this._laserBeam) {
  this.engine.renderer.scene.remove(this._laserBeam);
  if (this._laserBeam.geometry) this._laserBeam.geometry.dispose();
  if (this._laserBeam.material) this._laserBeam.material.dispose();
  this._laserBeam = null;
}
if (this._laserDot) {
  this.engine.renderer.scene.remove(this._laserDot);
  if (this._laserDot.geometry) this._laserDot.geometry.dispose();
  if (this._laserDot.material) this._laserDot.material.dispose();
  this._laserDot = null;
}
const _replayHud = document.getElementById('hud');
if (_replayHud) _replayHud.classList.remove('replay-hud');
// ★ 退出战局时一并复位暂停蒙版，避免下一局开局卡在暂停界面
const _pause = document.getElementById('pause-screen');
if (_pause) _pause.classList.remove('on');
// ★ 清理死亡姿态
if (this.engine.cameraCtl && this.engine.cameraCtl.resetDeathPose) {
  this.engine.cameraCtl.resetDeathPose();
}
// ★ 收起眼皮 + 清掉全屏滤镜
this._resetScreenFx();
if (this._searching) this._closeSearch();
   // ★ 新增：死亡时关闭 bagUI
if (this.engine.app && this.engine.app.bagUI && this.engine.app.bagUI.open) {
  this.engine.app.bagUI.close();
}
  const _sp = document.getElementById('search-panel');
  if (_sp) _sp.classList.remove('on');
  
  // ★ 核心修复：强制停止换弹动作并清除 UI
  if (this.actionProcess) {
    this.actionProcess.cancel('退出战局', true);
  }
  const _ap = document.getElementById('action-progress');
  if (_ap) _ap.classList.remove('on');
  if (this.player && this.player.weaponGroup) {
      this._clearViewmodel(this.player.weaponGroup);
      this.engine.renderer.camera.remove(this.player.weaponGroup);
    }
    if (this._replayGun) {
      this.engine.renderer.camera.remove(this._replayGun);
      this._replayGun = null;
    }
    for (const t of this.tracers) {
      this.engine.renderer.scene.remove(t.line);
      t.line.geometry.dispose();
      t.line.material.dispose();
    }
    this.tracers = [];
    for (const pr of this.projectiles) {
      this.engine.renderer.scene.remove(pr.mesh);
      if (pr.mesh.geometry) pr.mesh.geometry.dispose();
      if (pr.mesh.material) pr.mesh.material.dispose();
    }
    this.projectiles = [];
    for (const f of this.fireFields || []) {
      this.engine.renderer.scene.remove(f.group);
      f.group.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
    }
    this.fireFields = [];
    for (const f of this.smokeFields || []) {
      if (!f.group) continue;
      this.engine.renderer.scene.remove(f.group);
      if (f.geo) f.geo.dispose();
      if (f.mat) f.mat.dispose();
    }
    this.smokeFields = [];
    for (const g of this._scopeGlints || []) {
      if (g.group) this.engine.renderer.scene.remove(g.group);
      if (g.mesh) this.engine.renderer.scene.remove(g.mesh);
      if (g.geo) g.geo.dispose();
      if (g.mat) g.mat.dispose();
      if (g.sprMat) g.sprMat.dispose();
    }
    this._scopeGlints = [];
    if (this._glintTex) { this._glintTex.dispose(); this._glintTex = null; }
    for (const f of this.thermoFields || []) {
      if (!f.mesh) continue;
      this.engine.renderer.scene.remove(f.mesh);
      f.mesh.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
    }
    this.thermoFields = [];
    this._hazardVfx.clear();
    document.getElementById('hazard-overlay')?.remove();
    document.getElementById('dazzle-overlay')?.remove();
    this._clearThrowPreview();
    this._removeHeldThrowable();
    if (this.drones) {
      for (const d of this.drones) this._removeDrone(d);
      this.drones = [];
    }
    this.physics.clear();
    this.enemies = [];
    this.obstacles = [];
    this.containers = [];
    this.extracts = [];
    this.engine.renderer.clearScene();
  }
}

/* ============================================================
   [6] GameApp
   ============================================================ */
export class GameApp {
  constructor(engine){
    this.engine = engine;
    this.world = null;
    this.menuState = {
      mode: 'straight',
      map: 'factory',
      diff: 'normal',
      char: 'captain',
      profile: 'tactical',
      // ★ 是否匹配友方 AI 小队（默认关闭，保持原单人体验；可在菜单勾选）
      matchAllies: false,
    };
    this._lastMatchKind = 'normal';
    this._menuReady = false;
    this.platform = 'auto'; 
    this.inventory = null;
    // ★ 两套库存：主模式与 Straight 各自独立，不能因为共用 this.inventory 互相污染。
    this.straightInventory = null;
    this.asakaInventory = null;
    this.activeMode = 'asaka';
    this.bagUI = null;
    // ★ 主模式存档与 Straight 完全分离：计划树、自动存档、剧情 flag 都在这里。
    this.asakaSave = new AsakaSave();
    // ★ 设置按模式分别持久化：asaka（主模式）/ straight（DLC 战斗）。
    this.modeSettings = new ModeSettings();
    this.settingsContext = 'asaka';
    this._settingsModalContext = null;
    this.title = null;
    this.story = null;
    this.home = null;
    this._deploymentOffsets = {};
    this._fieldSpawnOverride = null;
    this._cityLayoutCache = null;
    this._deployBoard = null;
    this._newGameSetupOpen = false;
  }

  boot(){
  // 初始化存档
  if (!this.engine.save.data) {
    this.engine.save.load({
      version: 1,
      credits: 5000, // 默认给点钱方便测试市场
      stats: { runs: 0, extracts: 0, deaths: 0, kills: 0 },
      flags: {},
    });
  }
  // 匹配友方 AI 的开关写入 flags，跨局保留
  const _flags = this.engine.save.data && this.engine.save.data.flags;
  this.menuState.matchAllies = !!(_flags && _flags.matchAllies);
  // ★ 记住上次选的玩法预设：否则每次回大厅都重置成 tactical，
  //   玩家会以为“点了没用/一直卡在战术”。
  if (_flags && _flags.profile && this.engine.profile.has(_flags.profile)) {
    this.menuState.profile = _flags.profile;
  }
  // ★ 旧版把 Straight 设置塞在存档 flags 里；第一次升级时迁移成分模式设置。
  if (!this.modeSettings.get('straight')) {
    const _f = this.engine.save.data.flags || {};
    if (_f.profileConfig || _f.profile) {
      this.modeSettings.data.straight = {
        profileId: _f.profile || 'tactical',
        values: _f.profileConfig || {},
        platform: this.platform,
        updatedAt: Date.now(),
      };
      this.modeSettings.save();
    }
  }
  this.story = new StoryPlayer(this);
  // ★ 固定存档槽的视觉反馈：自动保存时在右上角亮一下，不提供导入/导出按钮。
  if (!document.getElementById('save-indicator')) {
    const el = document.createElement('div');
    el.id = 'save-indicator';
    el.style.cssText = 'position:fixed;right:18px;top:16px;z-index:210;padding:5px 10px;border-radius:5px;background:rgba(8,12,18,.86);border:1px solid rgba(216,170,80,.4);color:#ffd98a;font-size:9px;letter-spacing:2px;opacity:0;transition:opacity .2s;pointer-events:none;font-family:ui-monospace,monospace';
    el.textContent = '✦ 走过的路已记下';
    document.body.appendChild(el);
    let hideTimer = null;
    window.addEventListener('asaka-saved', (ev) => {
      // ★ 只有自动存档（关键节点）与退出存档会点亮图标；普通字段写入保持静默。
      const kind = ev && ev.detail && ev.detail.kind;
      el.textContent = kind === 'exit' ? '✦ 记下了 · 离开时的位置' : '✦ 走过的路已记下';
      el.style.opacity = '1';
      clearTimeout(hideTimer);
      hideTimer = setTimeout(() => { el.style.opacity = '0'; }, 1200);
    });
  }
  this._setupMenu();
  this._bindGlobalHandlers();
  this._registerDevCommands();
  this._syncDevButton();
  // ★ 设置唯一持久化入口：任何设置变化都写入“当前所在模式”的本地设置文件。
  this.engine.profile.onChange(() => {
    // ★ 这个存档的游戏性设置在开局后不可改：任何入口（预设/自定义/调试）都先回滚。
    this._enforceGameplayLock();
    this._updateDifficultyDisplay();
    this._syncCustomSettingsUI();
    this._persistActiveSettings();
  });
  // ★ 主模式“退出前最新状态”：关闭页面/切后台/回大厅时同步写入（两类存档之一）。
  const _saveAsakaLatest = (notify = false) => {
    try {
      if (this.world && this.world.modeId === 'asaka' && this.asakaSave) {
        const now = Date.now();
        this._captureAnchor();
        this._syncAsakaInventory();
        this._syncAsakaParty();
        this.asakaSave.saveLatest({ label: notify ? '退出前状态' : '切后台暂存', notify });
        this._lastSilentLatestAt = now;
      }
    } catch (_) {}
  };
  // 真退出（关闭页面）显示图标；切后台/锁屏只静默写，不刷图标。
  window.addEventListener('beforeunload', () => _saveAsakaLatest(true));
  // 移动端/部分 WebView 不触发 beforeunload，pagehide 是最后一道退出存档。
  window.addEventListener('pagehide', () => _saveAsakaLatest(true));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') _saveAsakaLatest(false);
  });

  // ★ 两套库存分开加载：Straight 在 engine.save；主模式在 AsakaSave.data.inventory。
  const _mkInv = (saved) => {
    const inv = new Inventory(this.engine.content);
    if (saved) {
      try { inv.deserialize(saved); }
      catch (e) { console.warn('[Bag] 库存反序列化失败，重置', e); }
    }
    // ★ 大厅就要完成插板迁移，否则配装页详情里看不到、也取不出插板
    migratePlateToFiber(inv);
    this._ensureWeaponMagazines(inv);
    return inv;
  };
  this.straightInventory = _mkInv(this.engine.save.data && this.engine.save.data.inventory);
  this.asakaInventory = _mkInv(this.asakaSave.data && this.asakaSave.data.inventory);
  this.activeMode = 'asaka';
  this.inventory = this.asakaInventory;
  this.bagUI = new BagUI(this.engine, this.inventory);
  this.bagUI.mode = 'asaka';
  this.home = new HomeScreen(this);
  
  // ★ 初始化市场
  import('./market.js').then(({ MarketSystem }) => {
    this.market = new MarketSystem(this.engine);
  });
}

        _setupMenu(){
  const e = this.engine;
  const i18n = e.i18n;

  // Tab 切换
  document.querySelectorAll('.menu-tab').forEach(tab => {
    tab.onclick = () => {
      document.querySelectorAll('.menu-tab').forEach(t => t.classList.remove('on'));
      document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('on'));
      tab.classList.add('on');
      document.getElementById('tab-' + tab.dataset.tab).classList.add('on');
    };
  });

  this._renderOptions('map-options', e.content.all('maps').filter(m => !m.training && !m.storyOnly && !m.asakaOnly), (i) => i.id === this.menuState.map, (i) => ({ title: i18n.t(i.name), sub: `${i.size}×${i.size}m`, value: i.id }), (i) => { this.menuState.map = i.id; });
  this._renderOptions('char-options', e.content.all('characters'), (i) => i.id === this.menuState.char, (i) => ({ title: i18n.t(i.name), sub: i18n.t(i.tag), value: i.id }), (i) => { this.menuState.char = i.id; });
  this._renderPresetOptions();

  const platEl = document.getElementById('platform-options');
  if (platEl) {
    platEl.querySelectorAll('.option').forEach(el => {
      el.onclick = () => {
        platEl.querySelectorAll('.option').forEach(x => x.classList.remove('on'));
        el.classList.add('on');
        this.platform = el.dataset.value;
        this._persistActiveSettings();
      };
    });
  }

  // ★ 设置由 ModeSettings 统一管理：进入 Straight 大厅时已应用 straight 快照。
  //   这里只负责按当前运行时设置重绘 UI，不能再 setProfile（会覆盖用户选择）。
  if (!e.profile.currentProfileId && this.menuState.profile) {
    e.profile.setProfile(this.menuState.profile);
  }
  this._renderCustomSettings();
  this._syncCustomSettingsUI();
  // ★ 恢复持久化的灵敏度
  const savedSens = e.profile.get('input.sensitivity', 1.0);
  if (e.cameraCtl) e.cameraCtl.sensitivity = savedSens;
  if (e.input) e.input.gyroSensitivity = e.profile.get('input.gyroSensitivity', 1.0);
  this._updateDifficultyDisplay();
  this._updateCredits();

  // ★ 匹配友方 AI 开关：写 flags，下一局生效
  const matchChk = document.getElementById('chk-match-allies');
  if (matchChk) {
    matchChk.checked = !!this.menuState.matchAllies;
    matchChk.onchange = () => {
      this.menuState.matchAllies = !!matchChk.checked;
      const data = this.engine.save.data || (this.engine.save.data = {});
      if (!data.flags) data.flags = {};
      data.flags.matchAllies = this.menuState.matchAllies;
      try { this.engine.save.save(); } catch (_) {}
    };
  }
  this._menuReady = true;
}

    // ★ 玩法预设单独渲染：只允许一个高亮，点击后立即以 ProfileSystem 为准重绘，
  //   不再依赖“点完不重建 DOM”的旧路径（那会出现显示与真实预设脱节/多个 on）。
  _renderPresetOptions(){
    const el = document.getElementById('profile-options');
    if (!el) return;
    const e = this.engine;
    const list = e.profile.list();
    // 首次进入/旧存档没有 currentProfileId 时，用 menuState（或 tactical）初始化一次。
    if (!e.profile.currentProfileId) {
      e.profile.setProfile(e.profile.has(this.menuState.profile) ? this.menuState.profile : 'tactical');
    }
    // 以运行时 ProfileSystem 为唯一真相源；menuState 只是缓存。
    const current = e.profile.currentProfileId || this.menuState.profile || 'tactical';
    this.menuState.profile = current;
    el.innerHTML = '';
    for (const p of list) {
      const div = document.createElement('div');
      div.className = 'option' + (p.id === current ? ' on' : '');
      div.dataset.value = p.id;
      div.dataset.profile = p.id;
      div.setAttribute('role', 'radio');
      div.setAttribute('aria-checked', p.id === current ? 'true' : 'false');
      div.innerHTML = `<div class="opt-title">${this._esc(e.i18n.t(p.name))}${p.id === current ? ' · 当前' : ''}</div>`
        + (p.desc ? `<div class="opt-sub">${this._esc(e.i18n.t(p.desc))}</div>` : '');
      div.onclick = (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        this._selectPreset(p.id);
      };
      el.appendChild(div);
    }
  }

  _selectPreset(id){
    const e = this.engine;
    if (!id || !e.profile.has(id)) return;
    if (this.settingsContext === 'asaka' && this._gameplayLocked()) {
      alert('这一档的辅助方式在出发时就定下了。\n想换，只能重新开始；灵敏度、开镜方式这些手感设置随时可调。');
      this._enforceGameplayLock();
      this._syncCustomSettingsUI();
      return;
    }
    this.menuState.profile = id;
    e.profile.setProfile(id);
    const data = e.save.data || (e.save.data = {});
    if (!data.flags) data.flags = {};
    data.flags.profile = id;
    try { e.save.save(); } catch (_) {}
    // 先重绘选项保证恰好一个 on，再刷新右侧说明与自定义设置。
    this._renderPresetOptions();
    this._updateDifficultyDisplay();
    this._syncCustomSettingsUI();
  }
  _updateDifficultyDisplay(){
    const el = document.getElementById('difficulty-display');
    if (!el) return;
    const profile = this.engine.profile;
    const i18n = this.engine.i18n;
    const p = profile.profiles.get(profile.currentProfileId) || { name: 'profile.tactical.name', desc: 'profile.tactical.desc' };
    const on = (k, d) => profile.get(k, d) !== false;
    const chip = (label, enabled) => `<span style="color:${enabled ? '#7dffb0' : '#55687a'}">${enabled ? '●' : '○'} ${label}</span>`;
    // ★ 只展示“这一预设会改哪些游戏性设置”，不再显示 0~100 的伪难度分数。
    el.innerHTML = `
      <div>
        <div style="color:var(--dim);font-size:10px">玩法预设</div>
        <div style="color:var(--accent);font-weight:800;font-size:17px;margin-top:3px">${i18n.t(p.name)}</div>
        <div style="color:var(--dim2);font-size:10px;margin-top:2px;max-width:360px">${i18n.t(p.desc || '')}</div>
      </div>
      <div style="text-align:right;display:flex;flex-direction:column;gap:3px;font-size:10px;line-height:1.5">
        <div>${chip('生命/弹药', on('hud.hpBar', true))} ${chip('状态图标', on('hud.statusIcons', true))}</div>
        <div>${chip('屏幕警报', on('hud.warnings', true))} ${chip('投掷警告', on('hud.warnNade', true))}</div>
        <div>${chip('小地图', on('visual.minimap', true))} ${chip('声纹提示', on('hud.soundRadar', true))}</div>
      </div>`;
  }

  _renderOptions(containerId, items, isSelected, buildItem, onSelect){
  const el = document.getElementById(containerId);
  if (!el) return;
  el.innerHTML = '';
  for (const item of items) {
    const data = buildItem(item);
    const div = document.createElement('div');
    div.className = 'option' + (isSelected(item) ? ' on' : '');
    div.dataset.value = data.value;
    div.innerHTML =
      `<div class="opt-title">${data.title}</div>` +
      (data.sub ? `<div class="opt-sub">${data.sub}</div>` : '');
    div.addEventListener('click', () => {
      el.querySelectorAll('.option').forEach(x => x.classList.remove('on'));
      div.classList.add('on');
      onSelect(item);
    });
    el.appendChild(div);
  }
}

  _updateModeHint(){
    const el = document.getElementById('mode-hint');
    if (!el) return;
    const mode = this.engine.modeRegistry.get(this.menuState.mode);
    if (mode) el.textContent = this.engine.i18n.t(mode.name);
  }

   _bindGlobalHandlers(){
  const e = this.engine;

  // ★ 移动端/浏览器 TTS 需要一次用户手势解锁；否则敌兵语音“启用了但没声”。
  if (typeof window !== 'undefined' && window.speechSynthesis) {
    const unlockTTS = () => {
      try {
        const u = new SpeechSynthesisUtterance(' ');
        u.volume = 0.01;
        window.speechSynthesis.speak(u);
      } catch (_) {}
      window.removeEventListener('pointerdown', unlockTTS);
      window.removeEventListener('touchstart', unlockTTS);
      window.removeEventListener('keydown', unlockTTS);
    };
    window.addEventListener('pointerdown', unlockTTS, { passive: true });
    window.addEventListener('touchstart', unlockTTS, { passive: true });
    window.addEventListener('keydown', unlockTTS);
  }

  // 模态框关闭
  document.querySelectorAll('.modal-close').forEach(btn => {
    btn.onclick = () => document.getElementById(btn.dataset.close).classList.remove('on');
  });

  // ★ 设置入口：主模式 / Straight 分模式持久化。战局内只开放体验性设置，
  //   信息与辅助属于战局规则，不能中途改。
  document.getElementById('btn-settings').onclick = () => this.openSettingsModal(this.settingsContext);
  const sideSightBtn = document.getElementById('side-sight-btn');
  if (sideSightBtn) sideSightBtn.onclick = () => { if (this.world) this.world._toggleSideSight(); };
  const gameSettingsBtn = document.getElementById('btn-settings-game');
  if (gameSettingsBtn) gameSettingsBtn.onclick = () => {
    const ctx = this.world && this.world.modeId === 'asaka' ? 'asaka' : 'straight';
    this.openSettingsModal(ctx);
  };
  const settingsModalEl = document.getElementById('settings-modal');
  const settingsCloseBtn = settingsModalEl && settingsModalEl.querySelector('.modal-close');
  if (settingsCloseBtn) settingsCloseBtn.addEventListener('click', () => this.closeSettingsModal());
  document.getElementById('btn-back-title')?.addEventListener('click', () => this.enterTitle());

  // ★ F1：PC 键位速查。移动端按钮与 PC 键位来自同一张 ACTION_MAP，
  //   这里只渲染，不维护第二套键位表。
  window.addEventListener('keydown', (ev) => {
    if (ev.key === 'F1') {
      ev.preventDefault();
      this._toggleKeyHelp();
    }
  });

  // 打开市场
  document.getElementById('btn-market').onclick = () => {
    this._renderMarketList();
    document.getElementById('market-modal').classList.add('on');
  };

  // 无人机专用投掷按钮（触屏/鼠标均可）
  document.getElementById('drone-frag-btn')?.addEventListener('click', (ev) => {
    ev.preventDefault(); ev.stopPropagation();
    if (this.world && this.world._droneThrowPayload) this.world._droneThrowPayload(this.world.player, 'frag');
  });
  document.getElementById('drone-emp-btn')?.addEventListener('click', (ev) => {
    ev.preventDefault(); ev.stopPropagation();
    if (this.world && this.world._droneThrowPayload) this.world._droneThrowPayload(this.world.player, 'emp');
  });
  // 无人机 HUD 的前进/撤退点：移动端没有 P/O 键盘也能在鸟瞰视角下指挥队友
  for (const [id, type] of [['drone-advance-btn', 'advance'], ['drone-retreat-btn', 'retreat']]) {
    document.getElementById(id)?.addEventListener('click', (ev) => {
      ev.preventDefault(); ev.stopPropagation();
      if (this.world) this.world._issueSquadOrder(type);
    });
  }

  // 靶场设置
  document.getElementById('training-settings-btn')?.addEventListener('click', () => this._openTrainingModal());
  document.getElementById('tr-close')?.addEventListener('click', () => {
    document.getElementById('training-modal')?.classList.remove('on');
  });
  document.getElementById('tr-apply')?.addEventListener('click', () => this._applyTrainingModal());
  document.getElementById('tr-creative-inv')?.addEventListener('click', () => this._openCreativeModal());
  document.getElementById('tr-refill')?.addEventListener('click', () => {
    if (this.world && this.world._refillTrainingLoadout) this.world._refillTrainingLoadout();
  });
  document.getElementById('tr-restart')?.addEventListener('click', () => {
    document.getElementById('training-modal')?.classList.remove('on');
    this.startMatch('training');
  });

  document.getElementById('pause-btn')?.addEventListener('click', () => this._togglePause());

  // 战局内 DEV 按钮：移动端也能打开命令控制台（asce / moments / item 等）
  // ★ 默认隐藏，只在训练场 / 设置开启“调试按钮” / URL 带 ?dev=1 时出现。
  //   旧版无条件常驻，正式战局里也一直挂着一个点不动的按钮。
  if (!document.getElementById('dev-toggle-btn')) {
    const devBtn = document.createElement('button');
    devBtn.id = 'dev-toggle-btn';
    devBtn.textContent = 'DEV';
    devBtn.style.cssText = 'position:fixed;right:12px;bottom:170px;z-index:96;width:46px;height:30px;border-radius:6px;background:rgba(20,20,26,.9);border:1px solid rgba(180,120,255,.75);color:#e0c8ff;font:bold 10px/1 ui-monospace,monospace;cursor:pointer;pointer-events:auto;touch-action:manipulation;display:none';
    devBtn.addEventListener('click', (ev) => {
      ev.preventDefault(); ev.stopPropagation();
      // 指针锁定时点不到 DOM；先释放鼠标，再打开控制台
      if (document.pointerLockElement) document.exitPointerLock();
      if (e.devConsole) {
        e.devConsole.open();
        this._syncDevButton();
      }
    });
    document.body.appendChild(devBtn);
  }
  // 主菜单 DEV：旧版连点击监听都没有，按钮纯装饰。这里补上同一套控制台。
  const menuDevBtn = document.getElementById('btn-dev-console');
  if (menuDevBtn && !menuDevBtn._bound) {
    menuDevBtn._bound = true;
    menuDevBtn.addEventListener('click', (ev) => {
      ev.preventDefault(); ev.stopPropagation();
      if (e.devConsole) e.devConsole.toggle();
    });
  }
  document.getElementById('btn-resume')?.addEventListener('click', () => this._togglePause(false));
  document.getElementById('btn-quit')?.addEventListener('click', () => this._quitToMenu());

  document.getElementById('btn-again')?.addEventListener('click', () => {
    document.getElementById('result-screen')?.classList.remove('on');
    this.startMatch(this._lastMatchKind);
  });
  document.getElementById('btn-menu')?.addEventListener('click', () => {
    document.getElementById('result-screen')?.classList.remove('on');
    this._quitToMenu();
  });

  document.getElementById('btn-loadout-ticket')?.addEventListener('click', () => this._openLoadoutPage());
  document.getElementById('btn-loadout-close')?.addEventListener('click', () => this._closeLoadoutPage());
  document.getElementById('btn-loadout-reroll')?.addEventListener('click', () => this._rollLoadout(this._loadoutTier));
  document.getElementById('btn-loadout-equip')?.addEventListener('click', () => this._applyLoadout());
  document.getElementById('btn-loadout-empty')?.addEventListener('click', () => this._applyEmptyLoadout());

  document.getElementById('btn-stash')?.addEventListener('click', () => {
    if (this.bagUI) this.bagUI.toggle();
  });

  window.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape') {
      // 输入框 / 下拉框里的 Esc 交给控件本身，不能弹暂停菜单。
      const tag = ev.target && ev.target.tagName;
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(tag || '')) return;
      // 上一层 UI 已经处理过 Esc（例如出战规划板自己关闭）时不再重复触发暂停。
      if (ev.defaultPrevented) return;
      // ★ 背包/据点面板/任务页/设置打开时，Esc 只关这一层，不能把人送回“主菜单观感”的暂停屏。
      if (this.bagUI && this.bagUI.open) { ev.preventDefault(); try { this.bagUI.close(); } catch (_) {} return; }
      if (this.home && this.home.isOpen()) { ev.preventDefault(); try { this.home.close(); } catch (_) {} return; }
      const missionPage = document.getElementById('mission-page');
      if (missionPage && missionPage.classList.contains('on')) {
        ev.preventDefault();
        try { this.world && this.world.missions && this.world.missions.close(); } catch (_) {}
        return;
      }
      const settings = document.getElementById('settings-modal');
      if (settings && settings.classList.contains('on')) { ev.preventDefault(); this.closeSettingsModal(); return; }
      if (this.story && this.story.isPlaying()) return;
      if (this.world && this.world.running) {
        ev.preventDefault();
        this._togglePause();
      }
      return;
    }
    // ★ 动作取消热键：指针锁定时点不到 UI 按钮，Backspace 也能取消换弹/医疗/拔纤/灭火
    if (ev.key === 'Backspace' && this.world && this.world.running
        && !(ev.target && /^(INPUT|TEXTAREA|SELECT)$/.test(ev.target.tagName))) {
      if (this.world.actionProcess && this.world.actionProcess.isRunning()) {
        ev.preventDefault();
        this.world._cancelCurrentAction('键盘取消');
      }
    }
    // ★ 按住/点按 Alt 释放鼠标：指针锁定时 HUD 按钮点不到，释放后即可点击战术灯/外骨骼等按钮
    if (ev.key === 'Alt') {
      ev.preventDefault();
      const cv = document.getElementById('game-canvas');
      if (document.pointerLockElement) document.exitPointerLock();
      else if (cv && cv.requestPointerLock) cv.requestPointerLock();
      return;
    }
    if (ev.key.toLowerCase() === 'b' && this.bagUI && this.engine.save.data) {
      // 剧情演出期间不允许翻背包：这是“不能存档”的段落，也不能靠背包绕过。
      if (this.story && this.story.isPlaying()) return;
      // 主模式大厅没有 Straight 式仓库；仓库只能在据点/战局内管理。
      if (this.activeMode === 'asaka' && !(this.world && this.world.running)) return;
      const bootEl = document.getElementById('boot-screen');
      const inBoot = bootEl && bootEl.classList.contains('on');
      // 倒地/死亡时不能再翻背包，否则会出现“躺着整理装备”的假活人观感
      const p = this.world && this.world.player;
      if (p && (!p.alive || (p.status && p.status.isDowned()))) return;
      if (!inBoot) { ev.preventDefault(); this.bagUI.toggle(); }
    }
  });

  e.i18n.onLanguageChange(() => {
    if (this._menuReady) {
      this._setupMenu();
      if (this.world) this.world.hud.update();
    }
  });
  
  // 语言切换按钮
  document.querySelectorAll('.lang-btn').forEach(btn => {
    btn.onclick = () => {
      document.querySelectorAll('.lang-btn').forEach(b => b.classList.remove('on'));
      btn.classList.add('on');
      this.setLanguage(btn.dataset.lang);
    };
  });
  
  // 陀螺仪设置事件绑定
  const gyroBtn = document.getElementById('btn-gyro-toggle');
  const gyroStatus = document.getElementById('gyro-status');
  const gyroSens = document.getElementById('gyro-sensitivity');
  const gyroSensVal = document.getElementById('gyro-sens-val');
  // 恢复陀螺仪灵敏度并同步到运行时（旧版滑块只改内存，重开菜单就丢）
  const savedGyroSens = e.profile.get('input.gyroSensitivity', 1.0);
  if (gyroSens) gyroSens.value = savedGyroSens;
  if (gyroSensVal) gyroSensVal.textContent = Number(savedGyroSens).toFixed(1);
  e.input.gyroSensitivity = savedGyroSens;

  const setGyroStatus = (text, cls) => {
    if (!gyroStatus) return;
    gyroStatus.textContent = text;
    gyroStatus.style.color = cls === 'ok' ? '#7dffb0' : (cls === 'bad' ? '#ff9070' : '');
  };
  if (gyroBtn) {
    gyroBtn.addEventListener('click', async () => {
      if (e.input.gyroEnabled) {
        e.input.disableGyro();
        e.profile.set('input.gyroEnabled', false);
        setGyroStatus('未开启');
        return;
      }
      setGyroStatus('授权中…');
      try {
        const ok = await e.input.enableGyro();
        if (!ok) { setGyroStatus('拒绝/不可用', 'bad'); return; }
        e.profile.set('input.gyroEnabled', true);
        setGyroStatus('已启用');
        // 1.2s 后检查是否真的收到传感器数据；收不到就明确提示，而不是假装已启用。
        setTimeout(() => {
          if (!e.input.gyroEnabled) return;
          if (!e.input.gyroLastEventAt) setGyroStatus('无数据（需 HTTPS/传感器权限）', 'bad');
          else setGyroStatus('已启用 · 有数据', 'ok');
        }, 1200);
      } catch (err) {
        setGyroStatus('不支持', 'bad');
      }
    });
  }
  if (gyroSens) {
    gyroSens.addEventListener('input', (ev) => {
      const val = parseFloat(ev.target.value);
      e.input.gyroSensitivity = val;
      e.profile.set('input.gyroSensitivity', val);
      if (gyroSensVal) gyroSensVal.textContent = val.toFixed(1);
    });
  }
}

  // 把 content 里所有可用防具填进四个下拉框（每个槽位独立选择）
  _populateTrainingArmorSelects(){
    const tableMap = {
      shell: 'helmetShell',
      visor: 'helmetVisor',
      fiber: 'vestFiber',
      plate: 'vestPlate',
    };
    for (const slot in tableMap) {
      const el = document.getElementById('tr-dummy-' + slot);
      if (!el) continue;
      el.innerHTML = '<option value="">无</option>';
      const defs = this.engine.content.all(tableMap[slot])
        .filter(d => d.armorLv > 0)
        .sort((a, b) => (a.armorLv - b.armorLv) || String(a.name).localeCompare(String(b.name)));
      for (const def of defs) {
        const opt = document.createElement('option');
        opt.value = def.id;
        opt.textContent = this.engine.i18n.t(def.name) + ' · Lv' + def.armorLv;
        el.appendChild(opt);
      }
    }
  }

  // ===================== 靶场创造模式 =====================
  _openTrainingWeaponRack(){
    const w = this.world;
    if (!w || !w.training) return;
    if (document.pointerLockElement) document.exitPointerLock();
    let modal = document.getElementById('rack-modal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'rack-modal';
      modal.className = 'modal-overlay';
      modal.style.zIndex = '96';
      modal.innerHTML =
        '<div style="width:min(820px,94vw);max-height:86vh;display:flex;flex-direction:column;padding:16px 18px;background:rgba(10,18,30,.99);border:1px solid rgba(255,200,90,.5);border-radius:12px;text-align:left">' +
          '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px">' +
            '<h2 style="font-size:17px;letter-spacing:3px;margin:0;color:#ffe8b0">靶场武器架</h2>' +
            '<button id="rack-close" class="icon-btn" style="padding:4px 12px">关闭</button>' +
          '</div>' +
          '<div style="font-size:10px;color:#8fb0c8;margin-bottom:8px">点「主」或「副」就换枪。换下来的枪会回到背包或仓库。</div>' +
          '<div id="rack-list" style="overflow-y:auto;max-height:66vh;display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:6px;font-size:11px"></div>' +
        '</div>';
      document.body.appendChild(modal);
      modal.addEventListener('click', (ev) => { if (ev.target === modal) modal.classList.remove('on'); });
      modal.querySelector('#rack-close').addEventListener('click', () => modal.classList.remove('on'));
    }
    this._renderRackWeapons();
    modal.classList.add('on');
  }

  _renderRackWeapons(){
    const host = document.getElementById('rack-list');
    if (!host) return;
    const content = this.engine.content;
    const i18n = this.engine.i18n;
    const weapons = (content.all('weapons') || []).filter(d => !d.melee);
    host.innerHTML = weapons.map(d => `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;padding:7px 8px;background:rgba(20,34,52,.85);border:1px solid rgba(105,170,235,.22);border-radius:6px">
        <div style="min-width:0">
          <div style="font-weight:700;color:#d8e8ff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${this._esc(i18n.t(d.name))}</div>
          <div style="font-size:9px;color:#7f9cb8">${d.ammoType} · ${d.mag} 发 · ${d.rpm} rpm · 射程 ${d.range}m</div>
        </div>
        <div style="display:flex;gap:4px;flex:0 0 auto">
          <button class="icon-btn" data-rack-weapon="${d.id}" data-rack-slot="main" style="padding:3px 8px;font-size:10px">主</button>
          <button class="icon-btn" data-rack-weapon="${d.id}" data-rack-slot="side" style="padding:3px 8px;font-size:10px">副</button>
        </div>
      </div>`).join('');
    host.querySelectorAll('[data-rack-weapon]').forEach(btn => {
      btn.onclick = () => this._equipRackWeapon(btn.dataset.rackWeapon, btn.dataset.rackSlot);
    });
  }

  _equipRackWeapon(defId, slot){
    const w = this.world;
    if (!w || !w.training || !this.inventory) return;
    const inv = this.inventory;
    const def = this.engine.content.get('weapons', defId);
    if (!def) return;
    const uid = inv.createItem('weapons', defId, { loadedQty: def.mag || 0 });
    if (!uid) return;
    const r = inv.equip(slot, uid);
    if (!r.ok) { inv.destroyItem(uid); alert('替换失败：' + (r.reason || '未知原因')); return; }
    if (r.swapped) {
      let placed = false;
      for (const c of ['bag', 'chest', 'pocket', 'stash']) {
        if (inv.addToContainer(c, r.swapped).ok) { placed = true; break; }
      }
      if (!placed) inv.destroyItem(r.swapped);
    }
    this._ensureWeaponMagazines(inv);
    w._syncWeaponsFromInventory();
    w._log('武器架：已替换' + (slot === 'main' ? '主武器' : '副武器') + '为 ' + this.engine.i18n.t(def.name), 'p');
  }

  _openCreativeModal(){
    const w = this.world;
    if (!w || !w.training) return;
    const creativeChk = document.getElementById('tr-creative');
    const creativeOn = creativeChk ? !!creativeChk.checked : (w.training.creative !== false);
    if (!creativeOn) {
      alert('请先在靶场设置中勾选“创造模式”');
      return;
    }
    // 打开物品库前先提交靶场设置，避免“改了护具/移动但没点应用”
    if (document.getElementById('training-modal')?.classList.contains('on')) {
      this._applyTrainingModal();
    }
    document.getElementById('training-modal')?.classList.remove('on');
    if (document.pointerLockElement) document.exitPointerLock();
    let modal = document.getElementById('creative-modal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'creative-modal';
      modal.className = 'modal-overlay';
      modal.style.zIndex = '95';
      modal.innerHTML =
        '<div style="width:min(760px,94vw);max-height:86vh;display:flex;flex-direction:column;padding:16px 18px;background:rgba(10,18,30,.99);border:1px solid rgba(255,200,90,.5);border-radius:12px;text-align:left">' +
          '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px">' +
            '<h2 style="font-size:17px;letter-spacing:3px;margin:0;color:#ffe8b0">创造模式 · 物品库</h2>' +
            '<button id="creative-close" class="icon-btn" style="padding:4px 12px">关闭</button>' +
          '</div>' +
          '<div id="creative-list" style="overflow-y:auto;max-height:66vh;font-size:11px"></div>' +
        '</div>';
      document.body.appendChild(modal);
      modal.addEventListener('click', (ev) => {
        if (ev.target === modal) modal.classList.remove('on');
      });
      modal.querySelector('#creative-close').addEventListener('click', () => modal.classList.remove('on'));
    }
    this._renderCreativeList();
    modal.classList.add('on');
  }

  _renderCreativeList(){
    const host = document.getElementById('creative-list');
    if (!host) return;
    host.innerHTML = '';
    const categories = [
      ['weapons', '武器'],
      ['ammo', '弹药'],
      ['melee', '近战'],
      ['nade', '投掷物'],
      ['helmetShell', '头盔壳'],
      ['helmetVisor', '面罩'],
      ['helmetEar', '耳罩'],
      ['vestFiber', '纤维内衬 / 外骨骼'],
      ['vestPlate', '防弹插板'],
      ['battery', '外骨骼电池'],
      ['attach', '枪械配件'],
      ['backpack', '背包'],
      ['chestRig', '胸挂'],
      ['valuables', '贵重品 / 情报'],
      ['medical', '医疗物资'],
    ];
    const i18n = this.engine.i18n;
    for (const [table, label] of categories) {
      const defs = this.engine.content.all(table);
      if (!defs.length) continue;
      const title = document.createElement('div');
      title.textContent = label;
      title.style.cssText = 'color:#7fe8ff;font-weight:800;letter-spacing:2px;margin:10px 0 5px;border-bottom:1px solid rgba(80,140,200,.2);padding-bottom:3px';
      host.appendChild(title);
      const grid = document.createElement('div');
      grid.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:5px';
      for (const def of defs) {
        if (!def || !def.id) continue;
        const btn = document.createElement('button');
        btn.className = 'btn ghost';
        btn.style.cssText = 'padding:6px 8px;font-size:11px;text-align:left;white-space:normal;line-height:1.3';
        const lv = def.armorLv ? ' · Lv' + def.armorLv : '';
        btn.textContent = i18n.t(def.name) + lv;
        btn.onclick = () => this._giveCreativeItem(table, def.id);
        grid.appendChild(btn);
      }
      host.appendChild(grid);
    }
  }

  _giveCreativeItem(table, defId){
    const inv = this.inventory;
    if (!inv) return;
    const def = this.engine.content.get(table, defId);
    if (!def) return;
    const extras = {};
    if (table === 'weapons') extras.loadedQty = def.mag || 0;
    if (table === 'ammo') extras.qty = 120;
    if (table === 'nade') extras.qty = Math.min(3, def.stackLimit || 3);
    if (table === 'medical') extras.qty = Math.min(3, def.stackLimit || 3);
    const uid = inv.createItem(table, defId, extras);
    if (!uid) { this.world?._log?.('创造物品失败：' + defId); return; }
    let placed = false;
    for (const cName of ['bag', 'chest', 'pocket', 'stash']) {
      const r = inv.addToContainer(cName, uid, { noMerge: table !== 'ammo' });
      if (r && r.ok) { placed = true; break; }
    }
    if (!placed) {
      inv.destroyItem(uid);
      alert('背包/胸挂/口袋/仓库都放不下了');
      return;
    }
    if (this.bagUI && this.bagUI.open) this.bagUI.refresh();
    const qty = extras.qty ? ' ×' + extras.qty : '';
    if (this.world) this.world._log('创造模式：已发放 ' + this.engine.i18n.t(def.name) + qty, 'p');
  }

  _openTrainingModal(){
    const w = this.world;
    if (!w || !w.training) return;
    this._ensureTrainingDevUI(w);
    const t = w.training;
    const set = (id, val) => { const el = document.getElementById(id); if (el) el.checked = !!val; };
    const sel = (id, val) => { const el = document.getElementById(id); if (el) el.value = String(val); };
    this._populateTrainingArmorSelects();
    set('tr-show-damage', t.showDamage);
    set('tr-show-panel', t.showAttackPanel);
    set('tr-infinite-ammo', t.infiniteAmmo);
    set('tr-infinite-nades', t.infiniteNades);
    set('tr-skills', t.skills);
    set('tr-nocd', t.noCd);
    set('tr-creative', t.creative !== false);
    sel('tr-dummy-move', t.dummyMoveMode || 'patrol');
    sel('tr-dummy-hp', t.dummyHp);
    const gear = t.dummyGear || {};
    for (const slot of ['shell', 'visor', 'fiber', 'plate']) {
      sel('tr-dummy-' + slot, gear[slot] || '');
    }
    const invBtn = document.getElementById('tr-creative-inv');
    if (invBtn) invBtn.disabled = t.creative === false;
    if (document.pointerLockElement) document.exitPointerLock();
    document.getElementById('training-modal')?.classList.add('on');
  }

  _applyTrainingModal(){
    const w = this.world;
    if (!w || !w.training) return;
    const get = (id) => { const el = document.getElementById(id); return el ? (el.type === 'checkbox' ? el.checked : el.value) : null; };
    w.training.showDamage = !!get('tr-show-damage');
    w.training.showAttackPanel = !!get('tr-show-panel');
    w.training.infiniteAmmo = !!get('tr-infinite-ammo');
    w.training.infiniteNades = !!get('tr-infinite-nades');
    w.training.skills = !!get('tr-skills');
    w.training.noCd = !!get('tr-nocd');
    w.training.creative = !!get('tr-creative');
    w.training.dummyMoveMode = get('tr-dummy-move') || 'patrol';
    w.training.dummyMove = w.training.dummyMoveMode !== 'still';
    w.training.dummyHp = parseInt(get('tr-dummy-hp'), 10) || 100;
    w.training.dummyGear = {
      shell: get('tr-dummy-shell') || null,
      visor: get('tr-dummy-visor') || null,
      fiber: get('tr-dummy-fiber') || null,
      plate: get('tr-dummy-plate') || null,
    };
    w._applyTrainingSettings();
    this._syncTrainingDevUI(w);
    document.getElementById('training-modal')?.classList.remove('on');
  }

  _ensureTrainingDevUI(w) {
    const modal = document.getElementById('training-modal');
    if (!modal) return;
    const existing = document.getElementById('tr-dev-ai');
    if (existing && existing._devWorld === w) { this._syncTrainingDevUI(w); return; }
    if (existing) existing.remove();
    const box = document.createElement('div');
    box.id = 'tr-dev-ai';
    box._devWorld = w;
    box.style.cssText = 'margin-top:10px;padding:8px;border:1px solid rgba(105,170,235,.35);border-radius:6px;background:rgba(15,28,42,.75);display:flex;flex-wrap:wrap;gap:6px;align-items:center;justify-content:center';
    box.innerHTML =
      '<span style="width:100%;color:#8fb0c8;font-size:10px;letter-spacing:1px;text-align:center">调试控制台：enemy &lt;id&gt; / boss &lt;id&gt; / ally &lt;id&gt; / item &lt;table&gt; &lt;id&gt; [qty] / asce / moments / god on|off</span>' +
      '<div style="display:flex;gap:6px;width:100%">' +
      '<input id="tr-dev-cmd" placeholder="例如：enemy nipsel_elite 或 asce" style="flex:1;min-width:120px;background:#0d1826;color:#dff0ff;border:1px solid rgba(120,190,255,.5);border-radius:4px;padding:5px;font-family:ui-monospace,monospace;font-size:11px">' +
      '<button id="tr-dev-run" style="padding:5px 10px;border-radius:4px;border:1px solid rgba(120,200,255,.65);background:rgba(35,90,140,.85);color:#dff0ff;font-family:inherit;font-size:11px;cursor:pointer">执行</button>' +
      '<button id="tr-dev-god" style="padding:5px 9px;border-radius:4px;border:1px solid rgba(255,150,150,.5);background:rgba(70,35,35,.8);color:#ffe8e0;font-family:inherit;font-size:11px;cursor:pointer">调试无敌：关</button>' +
      '</div>' +
      '<div id="tr-dev-log" style="width:100%;min-height:16px;color:#9fc8e8;font-size:10px;font-family:ui-monospace,monospace;white-space:pre-wrap"></div>';

    const input = box.querySelector('#tr-dev-cmd');
    const logEl = box.querySelector('#tr-dev-log');
    const say = (msg, bad) => {
      if (logEl) logEl.innerHTML = '<span style="color:' + (bad ? '#ff8b7b' : '#9fe8b8') + '">' + this._esc(String(msg)) + '</span>';
    };
    const runCmd = () => {
      const raw = (input && input.value || '').trim();
      if (!raw) return;
      const parts = raw.split(/\s+/);
      const cmd = parts[0].toLowerCase();
      try {
        if (cmd === 'enemy') {
          const id = parts[1] || 'nipsel_elite';
          if (!w.engine.content.get('enemies', id)) return say('未找到敌人：' + id, true);
          w._spawnTrainingAI('enemy', id); return say('已召唤敌人：' + id);
        }
        if (cmd === 'boss') {
          const id = parts[1] || 'boss_nipsel_leader';
          if (!w.engine.content.get('enemies', id)) return say('未找到 Boss：' + id, true);
          w._spawnTrainingAI('boss', id); return say('已召唤 Boss：' + id);
        }
        if (cmd === 'ally') {
          const id = parts[1] || 'kate';
          if (!w.engine.content.get('characters', id)) return say('未找到角色：' + id, true);
          w._spawnTrainingAI('ally', id); return say('已召唤队友：' + id);
        }
        if (cmd === 'item') {
          const table = parts[1], id = parts[2];
          if (!table || !id || !w.engine.content.get(table, id)) return say('用法：item <table> <id> [qty]', true);
          const n = Math.min(20, Math.max(1, parseInt(parts[3], 10) || 1));
          for (let i = 0; i < n; i++) this._giveCreativeItem(table, id);
          return say('已发放 ' + n + ' × ' + table + '/' + id);
        }
        if (cmd === 'asce' || cmd === 'assee') {
          w._spawnAsce(true);
          return say('Assee 容器已强制降临（' + (w.asce ? w.asce.serial : '失败') + '）', !w.asce);
        }
        if (cmd === 'moments' || cmd === 'moment') {
          if (!w.asce) w._spawnAsce(true);
          if (!w.asce) return say('Assee 生成失败，无法触发 Moments', true);
          w._forceMoments();
          return say('P 空间已破坏，Moments『初等』入场');
        }
        if (cmd === 'god') {
          const v = (parts[1] || '').toLowerCase();
          const on = v ? (v === 'on' || v === '1' || v === 'true') : !w.training.godMode;
          w._setTrainingGod(on);
          this._syncTrainingDevUI(w);
          return say('调试无敌：' + (on ? '开' : '关'));
        }
        return say('未知命令：' + cmd, true);
      } catch (err) {
        return say('执行失败：' + (err && err.message ? err.message : err), true);
      }
    };
    const run = box.querySelector('#tr-dev-run');
    if (run) run.onclick = runCmd;
    const godBtn = box.querySelector('#tr-dev-god');
    if (godBtn) godBtn.onclick = () => {
      w._setTrainingGod(!w.training.godMode);
      this._syncTrainingDevUI(w);
    };
    if (input) input.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter') { ev.preventDefault(); runCmd(); }
    });
    modal.appendChild(box);
  }

  _syncTrainingDevUI(w) {
    const god = document.getElementById('tr-dev-god');
    if (!god || !w || !w.training) return;
    const on = !!w.training.godMode;
    god.textContent = '调试无敌：' + (on ? '开' : '关');
    god.style.borderColor = on ? 'rgba(120,255,180,.9)' : 'rgba(255,150,150,.5)';
    god.style.background = on ? 'rgba(30,110,80,.8)' : 'rgba(70,35,35,.8)';
  }

   _renderMarketList() {   const el = document.getElementById('market-list');
  if (!el) return;
  if (!this.market) {
    el.innerHTML = '<div style="padding:20px;text-align:center;color:#5c82a8">市场加载中…</div>';
    setTimeout(() => this._renderMarketList(), 200);
    return;
  }
  
  const content = this.engine.content;
  const tables = ['weapons', 'ammo', 'melee', 'nade', 'attach', 'helmetShell', 'helmetVisor', 'helmetEar', 'vestFiber', 'vestPlate', 'battery', 'backpack', 'chestRig', 'valuables', 'medical'];
  let html = '';
  
  for (const t of tables) {
    for (const item of content.all(t)) {
      if (!item.value) continue;
      const price = this.market.getPrice(t, item.id);
      const name = this.engine.i18n.t(item.name);
      
      html += `<div class="market-item">
        <div class="market-info">
          <span class="market-name">${name}</span>
          <span class="market-price">${price} cp</span>
        </div>
        <button class="market-buy" data-table="${t}" data-id="${item.id}" data-price="${price}">购买</button>
      </div>`;
    }
  }
  el.innerHTML = html;
  
  el.querySelectorAll('.market-buy').forEach(btn => {
    btn.onclick = () => {
      const r = this.market.buy(btn.dataset.table, btn.dataset.id);
      this._updateCredits();
      if (r.ok) alert('购买成功，已存入仓库。');
      else alert('购买失败：' + r.reason);
    };
  });
}

  _registerDevCommands(){
    const dc = this.engine.devConsole;

    dc.register('kick', {
      desc: '踢掉所有敌人',
      fn: () => {
        if (!this.world) return '当前无对局';
        let count = 0;
        for (const e of this.world.enemies) {
          if (e.alive) {
            e.hp = 0;
            this.world._killEnemy(e);
            count++;
          }
        }
        return `已击杀 ${count} 个敌人`;
      }
    });

    dc.register('heal', {
      desc: '回满 HP',
      fn: () => {
        if (!this.world || !this.world.player) return '当前无对局';
        const p = this.world.player;
        p.hp = p.maxHp;
        p.coupling = p.maxCoupling;
        p.limbDamage = 0;
        p.speedMul = 1;
        if (p.status) {
          p.status.blood = p.status.maxBlood;
          p.status.effects.clear();
          for (const k in p.status.parts) {
            const part = p.status.parts[k];
            part.hp = part.maxHp; part.wound = 0; part.fracture = 0;
            if (part.wounds) part.wounds = [];
          }
          p.status.updateOverallHealth();
        }
        return 'HP 与耦合能已回满';
      }
    });

    dc.register('burn', {
      desc: '点燃自己测试燃烧效果，用法：burn [档位1-3]',
      usage: 'burn [1-3]',
      fn: (args) => {
        if (!this.world || !this.world.player) return '当前无对局';
        const s = Math.min(3, Math.max(1, parseInt(args[0], 10) || 1));
        this.world.player.status.ignite('thorax', s);
        return '已点燃 ' + s + ' 档燃烧';
      }
    });

    dc.register('wound', {
      desc: '给自己加伤口测试，用法：wound <部位> <等级1-4>',
      usage: 'wound <part> <level>',
      fn: (args) => {
        if (!this.world || !this.world.player) return '当前无对局';
        const part = args[0] || 'thorax';
        const lv = Math.min(4, Math.max(1, parseInt(args[1], 10) || 1));
        this.world.player.status.addWound(part, lv);
        this.world.player.status.addEffect('bleeding', 999, this.world.player.status.totalWoundLevel());
        return '已添加 ' + part + ' 伤口 Lv' + lv;
      }
    });

    dc.register('extract', {
      desc: '强制撤离',
      fn: () => {
        if (!this.world) return '当前无对局';
        this.world._end(true);
        return '已强制撤离';
      }
    });

    dc.register('give', {
      desc: '给予物资价值，用法：give <数值>',
      usage: 'give <number>',
      fn: (args) => {
        if (!this.world || !this.world.player) return '当前无对局';
        const amount = parseInt(args[0], 10);
        if (!isFinite(amount)) return '用法：give <数值>';
        this.world.player.carriedValue += amount;
        return `+${amount} cp（当前携带 ${this.world.player.carriedValue} cp）`;
      }
    });

    dc.register('nade', {
      desc: '补充投掷物，用法：nade [数量]',
      usage: 'nade [count]',
      fn: (args) => {
        if (!this.world || !this.world.player) return '当前无对局';
        const n = Math.min(20, Math.max(1, parseInt(args[0], 10) || 2));
        this.world.player.grenades = (this.world.player.grenades || 0) + n;
        return `投掷物 +${n}（当前 ${this.world.player.grenades}）`;
      }
    });

    dc.register('spawn', {
      desc: '生成敌人，用法：spawn <敌人id> [数量]；训练场是真实 AI',
      usage: 'spawn <enemyId> [count]',
      fn: (args) => {
        if (!this.world || !this.world.player) return '当前无对局';
        const spec = this.engine.content.get('enemies', args[0]);
        if (!spec) return '未找到敌人：' + args[0];
        const count = Math.min(parseInt(args[1], 10) || 1, 20);
        const p = this.world.player;
        if (this.world.training) {
          for (let i = 0; i < count; i++) this.world._spawnTrainingAI('enemy', args[0]);
          return `已在训练场召唤 ${count} 个真实 AI：${args[0]}`;
        }
        for (let i = 0; i < count; i++) {
          const a = Math.random() * Math.PI * 2;
          const r = 5 + Math.random() * 5;
          this.world._spawnEnemy(spec,
            p.body.position.x + Math.cos(a) * r,
            p.body.position.z + Math.sin(a) * r, 1);
        }
        return `已在玩家附近生成 ${count} 个 ${args[0]}`;
      }
    });

    dc.register('spawnally', {
      desc: '召唤指定队友，用法：spawnally <角色id>',
      usage: 'spawnally <charId>',
      fn: (args) => {
        if (!this.world || !this.world.training) return '仅训练场可用';
        if (!this.engine.content.get('characters', args[0])) return '未找到角色：' + args[0];
        return this.world._spawnTrainingAI('ally', args[0]) ? '已召唤队友：' + args[0] : '召唤失败';
      }
    });

    dc.register('asce', {
      desc: '强制召唤 Assee 异常容器：asce（训练场/正式战局均可，正式战局可直接测试降临）',
      usage: 'asce',
      fn: () => {
        if (!this.world) return '当前无对局';
        if (this.world.asce) return '本局 Assee 已存在：' + this.world.asce.serial;
        this.world._spawnAsce(true);
        return this.world.asce ? 'Assee 已降临：' + this.world.asce.serial : 'Assee 生成失败（可能是地图无可达点）';
      }
    });

    dc.register('moments', {
      desc: '立即触发 P 空间破坏并让 Moments『初等』入场：moments',
      usage: 'moments',
      fn: () => {
        if (!this.world) return '当前无对局';
        if (!this.world.asce) this.world._spawnAsce(true);
        if (!this.world.asce) return 'Assee 生成失败';
        this.world._forceMoments();
        return 'P 空间已破坏，Moments『初等』正在入场';
      }
    });

    dc.register('summon', {
      desc: '按 content id 召唤：summon enemy <id> | boss <id> | ally <charId> | item <table> <id> [qty]',
      usage: 'summon <enemy|boss|ally|item> <id> [count]',
      fn: (args) => {
        if (!this.world || !this.world.player) return '当前无对局';
        const kind = args[0] || '';
        if (kind === 'item') {
          const table = args[1], id = args[2];
          if (!this.engine.content.get(table, id)) return '未找到物品：' + table + '/' + id;
          if (!this.world.training) return '仅训练场可用';
          const n = Math.min(20, Math.max(1, parseInt(args[3], 10) || 1));
          for (let i = 0; i < n; i++) this._giveCreativeItem(table, id);
          return `已发放 ${n} × ${table}/${id}`;
        }
        if (!this.world.training) return '仅训练场可召唤 AI';
        if (kind === 'ally') return this.world._spawnTrainingAI('ally', args[1]) ? '已召唤队友：' + args[1] : '召唤失败';
        if (kind === 'boss') return this.world._spawnTrainingAI('boss', args[1]) ? '已召唤 Boss：' + (args[1] || 'boss_nipsel_leader') : '召唤失败';
        // 兼容 summon <enemyId>
        const enemyId = kind === 'enemy' ? args[1] : kind;
        if (!this.engine.content.get('enemies', enemyId)) return '未找到敌人：' + enemyId;
        return this.world._spawnTrainingAI('enemy', enemyId) ? '已召唤敌人：' + enemyId : '召唤失败';
      }
    });

    dc.register('god', {
      desc: '训练场调试无敌：god on|off|toggle',
      usage: 'god <on|off|toggle>',
      fn: (args) => {
        if (!this.world || !this.world.training) return '仅训练场可用';
        const arg = (args[0] || 'toggle').toLowerCase();
        const on = arg === 'on' ? true : arg === 'off' ? false : !this.world.training.godMode;
        this.world._setTrainingGod(on);
        return '调试无敌：' + (on ? '开' : '关');
      }
    });

    dc.register('giveitem', {
      desc: '按 content 发放物品，用法：giveitem <table> <id> [数量]',
      usage: 'giveitem <table> <id> [count]',
      fn: (args) => {
        const table = args[0], id = args[1];
        if (!this.engine.content.get(table, id)) return '未找到物品：' + table + '/' + id;
        if (!this.world || !this.world.training) return '仅训练场可用';
        const n = Math.min(20, Math.max(1, parseInt(args[2], 10) || 1));
        for (let i = 0; i < n; i++) this._giveCreativeItem(table, id);
        return `已发放 ${n} × ${table}/${id}`;
      }
    });

    // ★ [Profile] 运行时切换预设
    dc.register('profile', {
      desc: '切换玩法预设或显示当前预设，用法：profile <id> | profile list | profile',
      usage: 'profile <id|list>',
      fn: (args) => {
        const prof = this.engine.profile;
        const cmd = args[0];
        if (!cmd) {
          const a = prof.assess();
          return `当前预设 ${this.engine.i18n.t(a.label)} · 撤离收益 ×${a.rewardMul}（不影响敌人属性）`;
        }
        if (cmd === 'list') {
          return '预设：' + prof.list().map(p => p.id).join(', ');
        }
        const ok = prof.setProfile(cmd);
        if (!ok) return '未找到预设：' + cmd;
        this._updateDifficultyDisplay();
        const a = prof.assess();
        return `已切换到 ${cmd} · 撤离收益 ×${a.rewardMul}（不影响敌人属性）`;
      }
    });
  }
       // 初始化库存

_ensureStarterThrowables(){
  const inv = this.inventory;
  if (!inv) return;
  const has = (defId) => {
    for (const cn of ['chest', 'pocket', 'bag', 'safe']) {
      const c = inv.containers[cn];
      if (!c) continue;
      for (const uid of c.items.keys()) {
        const it = inv.items.get(uid);
        if (it && it.table === 'nade' && it.defId === defId) return true;
      }
    }
    return false;
  };
  const give = (defId, qty) => {
    const uid = inv.createItem('nade', defId, { qty });
    if (!uid) return;
    if (inv.addToContainer('chest', uid).ok) return;
    if (inv.addToContainer('bag', uid).ok) return;
    inv.addToContainer('stash', uid);
  };
  // 老存档没有投掷物时补发，便于测试
  if (!has('frag')) give('frag', 2);
  if (!has('flashbang')) give('flashbang', 1);
  if (!has('stun')) give('stun', 1);
  if (!has('emp')) give('emp', 1);
  // ★ 烟雾弹是基础战术道具，老存档也补一枚，避免“游戏里根本没有烟”的错觉。
  if (!has('smoke')) give('smoke', 1);

  // 基础急救：保证新玩家能真正体验止血/止痛流程（老存档缺则补）
  const hasMed = (defId) => {
    for (const cn of ['chest', 'pocket', 'bag', 'safe']) {
      const c = inv.containers[cn];
      if (!c) continue;
      for (const uid of c.items.keys()) {
        const it = inv.items.get(uid);
        if (it && it.table === 'medical' && it.defId === defId) return true;
      }
    }
    return false;
  };
  const giveMed = (defId, qty) => {
    const uid = inv.createItem('medical', defId, { qty });
    if (!uid) return;
    if (inv.addToContainer('chest', uid).ok) return;
    if (inv.addToContainer('bag', uid).ok) return;
    inv.addToContainer('stash', uid);
  };
  if (!hasMed('bandage')) giveMed('bandage', 2);
  if (!hasMed('painkiller')) giveMed('painkiller', 1);

  // 枪械改装：给新手各一个瞄具/握把，保证进战局就能在背包里试装（老存档缺则补）
  const hasAttach = (defId) => {
    for (const cn of ['chest', 'pocket', 'bag', 'safe']) {
      const c = inv.containers[cn];
      if (!c) continue;
      for (const uid of c.items.keys()) {
        const it = inv.items.get(uid);
        if (it && it.table === 'attach' && it.defId === defId) return true;
      }
    }
    return false;
  };
  const giveAttach = (defId) => {
    const uid = inv.createItem('attach', defId);
    if (!uid) return;
    if (inv.addToContainer('chest', uid).ok) return;
    if (inv.addToContainer('bag', uid).ok) return;
    inv.addToContainer('stash', uid);
  };
  if (!hasAttach('sight_2x')) giveAttach('sight_2x');
  if (!hasAttach('grip_angled')) giveAttach('grip_angled');
}

// ★ GameApp 侧的弹药统计：战局外的配装/制式券也要用它，
//   不能误调 GameWorld 的同名方法（那会导致 startMatch 在 try 之前抛错、加载遮罩卡死）
_countAmmoInInventory(inv, ammoType) {
  if (!inv) return 0;
  let total = 0;
  for (const cName of ['chest', 'pocket', 'bag', 'safe']) {
    const c = inv.containers[cName];
    if (!c) continue;
    for (const uid of c.items.keys()) {
      const item = inv.items.get(uid);
      if (item && item.table === 'ammo' && item.defId === ammoType) total += item.qty;
    }
  }
  return total;
}

  // ★ 弹匣是“可拆弹匣武器”的必需供弹具：旧存档/新生成的枪如果没有弹匣，补一个制式弹匣。
  //   转轮/管式/内置弹仓（feed !== 'mag'）不装弹匣，旧存档里误装的弹匣会被拆回背包，
  //   否则会出现“转轮手枪缺弹匣无法开火”的假故障。
  _ensureWeaponMagazines(inv) {
    if (!inv) return;
    const std = {
      '5.56': 'mag_std_556', '7.62': 'mag_std_762', '762x54': 'mag_std_762x54',
      '9mm': 'mag_std_9mm', '.45acp': 'mag_std_45', '12ga': 'mag_std_12ga',
      '12.7mm': 'mag_std_127',
    };
    for (const item of Array.from(inv.items.values())) {
      if (!item || item.table !== 'weapons') continue;
      const def = inv.getDef(item);
      if (!def || def.launcher || def.melee) continue;
      item.attachments = item.attachments || {};
      // ★ 非弹匣武器：不补弹匣，已有的弹匣拆下来放回背包/仓库。
      if (def.feed && def.feed !== 'mag') {
        if (item.attachments.mag) {
          // 拆掉误装弹匣前保留枪内已有子弹：转轮/管式枪的弹仓不随弹匣走。
          const keepQueue = item.loaded && Array.isArray(item.loaded.queue) ? [...item.loaded.queue] : [];
          const old = inv.detachFrom(item.uid, 'mag');
          item.loaded = { ammoType: def.ammoType, qty: keepQueue.length, queue: keepQueue };
          if (old) {
            let placed = false;
            for (const c of ['bag', 'chest', 'pocket', 'safe', 'stash']) {
              if (inv.addToContainer(c, old, { ignoreWeight: true }).ok) { placed = true; break; }
            }
            if (!placed) inv.destroyItem(old);
          }
        }
        inv.normalizeLoaded(item);
        continue;
      }
      if (item.attachments.mag) {
        // 旧弹匣没有独立存弹：把武器当前弹链迁移进去
        const m = inv.items.get(item.attachments.mag);
        if (m && !m.loaded) m.loaded = inv._copyLoaded(item.loaded, def.ammoType);
        if (m) {
          inv.normalizeMagazine(m);
          // 让枪内镜像回到“弹匣自己的容量”，避免旧存档枪内 30 发但弹匣只有 15 发。
          inv.syncWeaponFromMagazine(m.uid);
        }
        continue;
      }
      const magId = def.stdMag || std[def.ammoType];
      if (!magId) {
        // 没有制式弹匣定义的口径：不要生成错误口径弹匣，交给数据侧补表。
        console.warn('[Mag] 武器缺少制式弹匣定义:', item.defId, def.ammoType);
        continue;
      }
      const mUid = inv.createItem('attach', magId);
      if (!mUid) continue;
      const mag = inv.items.get(mUid);
      if (mag) mag.loaded = inv._copyLoaded(item.loaded, def.ammoType);
      const r = inv.attachTo(item.uid, 'mag', mUid);
      if (!r || !r.ok) { try { inv.destroyItem(mUid); } catch (_) {} }
    }
  }

_ensureInitialInventory(forceReset){
  const inv = this.inventory;
  if (!inv) return;
  const data = this.engine.save.data;
  if (!data) return;
  if (!data.flags) data.flags = {};

  if (forceReset) {
    this._stripInventoryForLoadout();
  }
  // ★ 不再因 initialInventoryGiven 而整体跳过：战败会清空装备，
  //   下一局必须补齐缺失的主/副武器、护具与基础弹药，否则玩家只能空手上阵。

  const charSpec = this.engine.content.get('characters', this.menuState.char);
  if (!charSpec) return;

  if (!inv.equipped.main && charSpec.weapon) {
    const wDef = this.engine.content.get('weapons', charSpec.weapon);
    const uid = inv.createItem('weapons', charSpec.weapon, {
      loadedQty: wDef ? (wDef.mag || 0) : 0,
    });
    if (uid) inv.equip('main', uid);
  }
  // ★ 角色副武器也要实际发放，否则玩家永远只有一把主武器，1/2 切换形同虚设
  if (!inv.equipped.side && charSpec.sidearm) {
    const sDef = this.engine.content.get('weapons', charSpec.sidearm);
    const suid = inv.createItem('weapons', charSpec.sidearm, {
      loadedQty: sDef ? (sDef.mag || 0) : 0,
    });
    if (suid) inv.equip('side', suid);
  }

  const armorSlots = [
    ['helmetShell', 'helmetShell', 'lv3'],
    ['helmetVisor', 'helmetVisor', 'lv3'],
    ['vestFiber', 'vestFiber', 'lv4'],
    ['vestPlate', 'vestPlate', 'lv4'],
  ];
  for (const [slot, table, defId] of armorSlots) {
    if (!inv.equipped[slot]) {
      const uid = inv.createItem(table, defId);
      if (uid) inv.equip(slot, uid);
    }
  }

  if (!inv.equipped.backpack) {
    const uid = inv.createItem('backpack', 'medium');
    if (uid) inv.equip('backpack', uid);
  }
  if (!inv.equipped.chestRig) {
    const uid = inv.createItem('chestRig', 'large');
    if (uid) inv.equip('chestRig', uid);
  }

  const giveAmmo = (ammoType, qty) => {
    const uid = inv.createItem('ammo', ammoType, { qty });
    if (!uid) return;
    if (inv.addToContainer('bag', uid).ok) return;
    if (inv.addToContainer('chest', uid).ok) return;
    inv.addToContainer('stash', uid);
  };

  if (charSpec.weapon) {
    const wDef = this.engine.content.get('weapons', charSpec.weapon);
    if (wDef && this._countAmmoInInventory(inv, wDef.ammoType) < 30) giveAmmo(wDef.ammoType, 120);
  }
  if (charSpec.sidearm) {
    const sDef = this.engine.content.get('weapons', charSpec.sidearm);
    if (sDef && this._countAmmoInInventory(inv, sDef.ammoType) < 20) giveAmmo(sDef.ammoType, 90);
  }

  const fixLoaded = (slotName) => {
    const uid = inv.equipped[slotName];
    if (!uid) return;
    const item = inv.items.get(uid);
    if (!item || item.table !== 'weapons') return;
    if (!item.loaded) {
      const wDef = this.engine.content.get('weapons', item.defId);
      if (wDef) item.loaded = { ammoType: wDef.ammoType, qty: 0, queue: [] };
    }
    if (item.loaded && item.loaded.qty === 0) {
      const wDef = this.engine.content.get('weapons', item.defId);
      if (wDef) item.loaded.qty = wDef.mag || 0;
    }
  };
  fixLoaded('main');
  fixLoaded('side');

  // ★ 初始近战与投掷物（便于测试刀/破片/闪光/震撼/EMP）
  if (!inv.equipped.melee) {
    const kuid = inv.createItem('melee', 'knife');
    if (kuid) inv.equip('melee', kuid);
  }
  const hasNade = (defId) => {
    for (const cn of ['chest', 'pocket', 'bag', 'safe']) {
      const c = inv.containers[cn];
      if (!c) continue;
      for (const uid of c.items.keys()) {
        const it = inv.items.get(uid);
        if (it && it.table === 'nade' && it.defId === defId) return true;
      }
    }
    return false;
  };
  const giveNade = (defId, qty) => {
    if (hasNade(defId)) return;
    const uid = inv.createItem('nade', defId, { qty });
    if (!uid) return;
    if (inv.addToContainer('chest', uid).ok) return;
    if (inv.addToContainer('bag', uid).ok) return;
    inv.addToContainer('stash', uid);
  };
  giveNade('frag', 2);
  giveNade('flashbang', 1);
  giveNade('stun', 1);
  giveNade('emp', 1);

  data.flags.initialInventoryGiven = true;
  this.engine.save.save();
}

_stripInventoryForLoadout(){
  const inv = this.inventory;
  if (!inv) return;
  // 先把胸挂/口袋/背包里的东西全部转进仓库，避免卸下背包时把内容一起销毁
  for (const cName of ['pocket', 'bag', 'chest']) {
    const c = inv.containers[cName];
    if (!c) continue;
    for (const uid of Array.from(c.items.keys())) {
      inv.addToContainer('stash', uid);
    }
  }
  // 再卸下装备槽；能进仓库就保留，实在放不下才销毁
  for (const slot of ['main', 'side', 'melee', 'helmetShell', 'helmetVisor', 'helmetEar', 'vestFiber', 'vestPlate', 'backpack', 'chestRig']) {
    const uid = inv.equipped[slot];
    if (!uid) continue;
    inv.unequip(slot);
    if (!inv.addToContainer('stash', uid).ok) inv.destroyItem(uid);
  }
  // 安全箱不动；如果还有残留的随身容器物品（仓库已满），尽量塞回仓库
  for (const cName of ['chest', 'pocket', 'bag']) {
    const c = inv.containers[cName];
    if (!c) continue;
    for (const uid of Array.from(c.items.keys())) inv.addToContainer('stash', uid);
  }
}

  /* ===================== 制式券 / 配装页 ===================== */
  _updateCredits(){
    const credits = (this.engine.save.data && this.engine.save.data.credits) || 0;
    for (const id of ['menu-credits', 'loadout-credits']) {
      const el = document.getElementById(id);
      if (el) el.textContent = credits.toLocaleString('en-US') + ' cp';
    }
  }

  _pick(arr){ return arr && arr.length ? arr[Math.floor(Math.random() * arr.length)] : null; }
  _randInt(a, b){ return a + Math.floor(Math.random() * (b - a + 1)); }
  // ★ 制式券改装：按“硬点”随机，而不是随机抽 1~3 个配件再因同槽被丢弃。
  //   每个硬点最多一件，优先主瞄/枪口/握把/枪托/弹匣/侧瞄/侧战术/枪口贴片。
  _rollAttachmentsFor(defId, count, excludeSlots) {
    const content = this.engine.content;
    const wDef = content.get('weapons', defId);
    if (!wDef || wDef.melee || wDef.launcher) return [];
    const inv = this.inventory;
    const order = ['sight', 'muzzle', 'grip', 'stock', 'mag', 'sideSight', 'sideTactical', 'muzzlePatch'];
    const slots = order.filter(s => {
      if (excludeSlots && excludeSlots.includes(s)) return false;
      // 非弹匣武器不刷弹匣；口径不匹配的枪口/弹匣自动被下面的筛选排除。
      if (s === 'mag') return false;
      return true;
    });
    // 洗牌但保留优先级：先在前 5 个槽里随机，低优先级槽只在前面的槽没货时补位
    slots.sort(() => Math.random() - 0.5);
    const out = [];
    for (const slot of slots) {
      if (out.length >= count) break;
      const candidates = (content.all('attach') || []).filter(a => {
        if (!a || a.slot !== slot) return false;
        if (a.caliber && a.caliber !== wDef.ammoType) return false;
        const explicitFit = Array.isArray(a.fits) && a.fits.length && a.fits.includes(defId);
        if (!explicitFit && inv && !inv._genericAttachAllowed(wDef, slot, a)) return false;
        return true;
      });
      const pick = this._pick(candidates);
      if (pick) out.push(pick.id);
    }
    return out;
  }
  _esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

  _openLoadoutPage(){
    this._showScreen('menu');
    document.getElementById('loadout-page')?.classList.add('on');
    const tiers = this.engine.content.all('loadoutTiers') || [];
    this._loadoutTier = this._loadoutTier || (tiers[0] && tiers[0].id) || 'standard';
    this._rollLoadout(this._loadoutTier);
    this._updateCredits();
  }

  _closeLoadoutPage(){
    document.getElementById('loadout-page')?.classList.remove('on');
    this._setupMenu();
  }

  _rollLoadout(tierId){
    const content = this.engine.content;
    const tier = content.get('loadoutTiers', tierId) || content.get('loadoutTiers', 'standard') || {
      id: 'standard', name: '标准', desc: '', primary: ['ar556'], sidearm: ['p9'], dual: 0,
      armorLv: [3, 4], plateChance: 1, bag: ['medium'], rig: ['large'], ammo: 120, sideAmmo: 45,
      meds: 3, nades: 2, attach: 1, special: [],
    };
    this._loadoutTier = tier.id || tierId;
    const primary = this._pick(tier.primary);
    const primaryDef = content.get('weapons', primary);
    let second = null;
    if (Math.random() < (tier.dual || 0)) {
      const pool = (tier.primary || []).filter(w => w !== primary);
      second = this._pick(pool);
    }
    const sidearm = !second && Math.random() < 0.85 ? this._pick(tier.sidearm) : null;
    const lvRange = tier.armorLv || [3, 4];
    const lv = this._randInt(lvRange[0], lvRange[1]);
    const shellLv = Math.max(2, Math.min(5, lv));
    const fiberLv = Math.max(3, Math.min(5, lv));
    const plateLv = Math.max(3, Math.min(5, lv));
    const armor = {
      shell: 'lv' + shellLv,
      visor: 'lv' + Math.max(2, Math.min(5, lv)),
      fiber: 'lv' + fiberLv,
      plate: Math.random() < (tier.plateChance || 0) ? 'lv' + plateLv : null,
    };
    const bag = this._pick(tier.bag);
    const rig = this._pick(tier.rig);
    // 随机医疗/投掷物/配件/特殊装备
    const medPool = (content.all('medical') || []).map(m => m.id);
    const meds = [];
    for (let i = 0; i < (tier.meds || 0); i++) { const id = this._pick(medPool); if (id) meds.push(id); }
    const nadePool = ['frag', 'flashbang', 'stun', 'emp', 'molotov', 'smoke', 'stun_impact', 'flash_impact'];
    const nades = [];
    for (let i = 0; i < (tier.nades || 0); i++) { const id = this._pick(nadePool); if (id) nades.push(id); }
    // ★ 制式券自带改装：按硬点生成，不会出现 3 个配件全抢同一个瞄具槽。
    //   标准 3 件、重装 4 件、特种 5 件；手枪/副武器也给 1~2 件。
    const attaches = this._rollAttachmentsFor(primary, tier.attach || 0);
    const sideWeaponForAttach = second || sidearm;
    const sideAttaches = [];
    if (sideWeaponForAttach) {
      const sideCount = tier.sideAttach !== undefined ? tier.sideAttach : ((tier.attach || 0) >= 3 ? 2 : 1);
      // 避免和主武器完全重复的槽位没有意义；副武器单独随机。
      sideAttaches.push(...this._rollAttachmentsFor(sideWeaponForAttach, sideCount, []));
    }
    const special = (tier.special || []).filter(() => Math.random() < 0.75);
    this._loadoutRoll = {
      tier, primary, primaryDef, second, sidearm, armor, bag, rig,
      ammo: tier.ammo || 120, sideAmmo: tier.sideAmmo || 45,
      meds, nades, attaches, sideAttaches, sideWeaponForAttach, special,
      value: 0,
    };
    // 估算价值（只用于展示）
    const val = (table, id) => { const d = content.get(table, id); return (d && d.value) || 0; };
    let v = val('weapons', primary);
    if (second) v += val('weapons', second);
    if (sidearm) v += val('weapons', sidearm);
    v += val('helmetShell', armor.shell) + val('helmetVisor', armor.visor) + val('vestFiber', armor.fiber);
    if (armor.plate) v += val('vestPlate', armor.plate);
    v += val('backpack', bag) + val('chestRig', rig);
    for (const m of meds) v += val('medical', m);
    for (const a of nades) v += val('nade', a);
    for (const a of attaches) v += val('attach', a);
    for (const a of sideAttaches) v += val('attach', a);
    for (const s of special) v += val(s.table, s.id);
    this._loadoutRoll.value = v;
    this._renderLoadoutPage();
  }

  _renderLoadoutPage(){
    const content = this.engine.content;
    const i18n = this.engine.i18n;
    const tierHost = document.getElementById('loadout-tiers');
    const preview = document.getElementById('loadout-preview');
    const summary = document.getElementById('loadout-summary');
    if (!tierHost || !preview || !summary) return;
    const tiers = content.all('loadoutTiers') || [];
    tierHost.innerHTML = tiers.map(t => {
      const active = t.id === this._loadoutTier;
      return `<button data-loadout-tier="${t.id}" style="text-align:left;padding:12px;border-radius:10px;cursor:pointer;font-family:inherit;background:${active ? 'rgba(50,110,170,.45)' : 'rgba(14,22,34,.9)'};border:1.5px solid ${active ? 'rgba(120,200,255,.85)' : 'rgba(105,170,235,.25)'};color:#d8e2ee">
        <div style="font-size:14px;font-weight:800;color:${active ? '#9fe8ff' : '#cfe4f8'};letter-spacing:2px">${this._esc(i18n.t(t.name))}</div>
        <div style="font-size:10px;color:#8fb0c8;margin-top:4px;line-height:1.5">${this._esc(i18n.t(t.desc))}</div>
      </button>`;
    }).join('');
    tierHost.querySelectorAll('[data-loadout-tier]').forEach(btn => {
      btn.onclick = () => { this._loadoutTier = btn.dataset.loadoutTier; this._rollLoadout(this._loadoutTier); };
    });

    const L = this._loadoutRoll;
    if (!L) return;
    const name = (table, id) => { const d = content.get(table, id); return d ? i18n.t(d.name) : id; };
    const weaponRow = (label, id) => {
      const d = content.get('weapons', id);
      if (!d) return '';
      return `<div style="padding:5px 0;border-bottom:1px solid rgba(105,170,235,.12)">
        <div><span style="color:#7fd0ff">${label}</span> <b>${this._esc(name('weapons', id))}</b></div>
        <div style="font-size:10px;color:#8fb0c8">${d.ammoType} · ${d.mag} 发 · ${d.rpm} rpm · 射程 ${d.range}m · 后坐 ${d.recoil} · 价值 ${d.value} cp</div>
      </div>`;
    };
    let html = `<div style="font-size:11px;color:#7fd0ff;letter-spacing:2px;margin-bottom:6px">配装预览</div>`;
    html += weaponRow('主武器', L.primary);
    if (L.second) html += weaponRow('副主武器（双枪）', L.second);
    if (L.sidearm) html += weaponRow('手枪', L.sidearm);
    html += `<div style="margin-top:8px;color:#8fb0c8">护具：${this._esc(name('helmetShell', L.armor.shell))} / ${this._esc(name('helmetVisor', L.armor.visor))} / ${this._esc(name('vestFiber', L.armor.fiber))}${L.armor.plate ? ' + ' + this._esc(name('vestPlate', L.armor.plate)) : '（无插板）'}</div>`;
    html += `<div style="color:#8fb0c8">携行：${this._esc(name('backpack', L.bag))} + ${this._esc(name('chestRig', L.rig))}</div>`;
    html += `<div style="color:#8fb0c8;margin-top:4px">医疗：${L.meds.length ? L.meds.map(id => this._esc(i18n.t((content.get('medical', id) || {}).name || id))).join('、') : '无'}</div>`;
    html += `<div style="color:#8fb0c8">投掷物：${L.nades.length ? L.nades.map(id => this._esc(i18n.t((content.get('nade', id) || {}).name || id))).join('、') : '无'}</div>`;
    if (L.attaches.length) html += `<div style="color:#8fb0c8">主武器配件：${L.attaches.map(id => this._esc(i18n.t((content.get('attach', id) || {}).name || id))).join('、')}</div>`;
    if (L.sideAttaches && L.sideAttaches.length) html += `<div style="color:#8fb0c8">副武器配件：${L.sideAttaches.map(id => this._esc(i18n.t((content.get('attach', id) || {}).name || id))).join('、')}</div>`;
    if (L.special.length) html += `<div style="color:#ffd93d">特殊装备：${L.special.map(s => this._esc(i18n.t((content.get(s.table, s.id) || {}).name || s.id))).join('、')}</div>`;
    preview.innerHTML = html;

    summary.innerHTML = `<div style="font-size:11px;color:#7fd0ff;letter-spacing:2px">配装估值</div>
      <div style="font-size:22px;font-weight:900;color:#ffd93d;margin:4px 0">${L.value.toLocaleString('en-US')} cp</div>
      <div style="color:#8fb0c8">武器弹药：主武器 ${L.ammo} 发${L.second ? ' ×2 把' : ''}${L.sidearm ? ' · 手枪 ' + L.sideAmmo + ' 发' : ''}</div>
      <div style="color:#8fb0c8">弹匣：枪内 1 + 备用 ${L.tier.spareMags || 0}${L.sidearm ? ' · 副武器备用 ' + (L.tier.sideSpareMags || 0) : ''}</div>
      <div style="color:#8fb0c8">配装来源：<b style="color:#a8d8ff">${this._esc(i18n.t(L.tier.name))}</b> 制式券</div>
      <div style="font-size:10px;color:#5c82a8;margin-top:6px">刷新只改变预览；领取后才会写入仓库/随身装备。</div>`;
  }

  _giveToCarry(inv, table, defId, qty){
    const uid = inv.createItem(table, defId, qty !== undefined ? { qty } : {});
    if (!uid) return null;
    for (const c of ['chest', 'bag', 'pocket', 'safe']) {
      if (inv.addToContainer(c, uid).ok) return uid;
    }
    inv.addToContainer('stash', uid);
    return uid;
  }

  // ★ 制式券附带备用弹匣：先创建标准弹匣，再用随身散装弹药逐发压满。
  //   这样进战局时是“1 个在枪上 + N 个在背包”，R 键只需要换匣。
  _preloadSpareMags(inv, weaponUid, count){
    if (!inv || !weaponUid || !count) return;
    const weapon = inv.items.get(weaponUid);
    const def = weapon ? inv.getDef(weapon) : null;
    if (!weapon || !def || !inv.usesDetachableMagazine(def)) return;
    const magId = def.stdMag;
    if (!magId) return;
    for (let i = 0; i < count; i++) {
      const magUid = inv.createItem('attach', magId);
      if (!magUid) break;
      const mag = inv.items.get(magUid);
      const nm = inv.normalizeMagazine(mag);
      if (!nm) { inv.destroyItem(magUid); break; }
      // 逐发从随身散装弹药里压满；随身没有时再退回仓库（配装页允许动用仓库弹药）。
      let guard = 0;
      const pickAmmo = () => {
        let groups = inv.listCompatibleAmmo(weapon, ['chest', 'bag', 'pocket', 'safe']);
        if (!groups.length) groups = inv.listCompatibleAmmo(weapon, ['stash']);
        const g = groups.find(x => x.uids && x.uids.some(u => inv.items.get(u)));
        return g && g.uids.find(u => inv.items.get(u));
      };
      while (nm.loaded.queue.length < nm.cap && guard++ < nm.cap + 2) {
        const srcUid = pickAmmo();
        if (!srcUid) break;
        const r = inv.loadOneRoundIntoMagazine(magUid, srcUid);
        if (!r.ok) break;
      }
      let placed = false;
      for (const c of ['chest', 'bag', 'pocket', 'safe', 'stash']) {
        if (inv.addToContainer(c, magUid).ok) { placed = true; break; }
      }
      if (!placed) { inv.destroyItem(magUid); break; }
    }
  }

  _applyLoadout(){
    const L = this._loadoutRoll;
    if (!L || !this.inventory) return;
    const inv = this.inventory;
    const content = this.engine.content;
    inv.maxCarryWeight = 0; // 菜单配装不受上一局负重硬上限影响
    this._stripInventoryForLoadout();

    const equipWeapon = (defId, slot) => {
      const d = content.get('weapons', defId);
      if (!d) return null;
      const uid = inv.createItem('weapons', defId, { loadedQty: d.mag || 0 });
      if (uid) inv.equip(slot, uid);
      return uid;
    };
    const mainUid = equipWeapon(L.primary, 'main');
    let sideWeaponUid = null;
    if (L.second) sideWeaponUid = equipWeapon(L.second, 'side');
    else if (L.sidearm) sideWeaponUid = equipWeapon(L.sidearm, 'side');
    // 近战
    const kuid = inv.createItem('melee', 'knife');
    if (kuid) inv.equip('melee', kuid);
    // 护具（插板必须在纤维之后）
    const eqArmor = (table, defId, slot) => {
      if (!defId) return null;
      const uid = inv.createItem(table, defId);
      if (uid) inv.equip(slot, uid);
      return uid;
    };
    eqArmor('helmetShell', L.armor.shell, 'helmetShell');
    eqArmor('helmetVisor', L.armor.visor, 'helmetVisor');
    eqArmor('vestFiber', L.armor.fiber, 'vestFiber');
    if (L.armor.plate) eqArmor('vestPlate', L.armor.plate, 'vestPlate');
    eqArmor('backpack', L.bag, 'backpack');
    eqArmor('chestRig', L.rig, 'chestRig');

    // 弹药：主武器/副主武器/手枪各自口径
    const mainDef = content.get('weapons', L.primary);
    if (mainDef) this._giveToCarry(inv, 'ammo', mainDef.ammoType, L.ammo);
    if (L.second) {
      const d = content.get('weapons', L.second);
      if (d) this._giveToCarry(inv, 'ammo', d.ammoType, Math.round(L.ammo * 0.6));
    }
    if (L.sidearm) {
      const d = content.get('weapons', L.sidearm);
      if (d) this._giveToCarry(inv, 'ammo', d.ammoType, L.sideAmmo);
    }
    // 医疗/投掷物
    for (const m of L.meds) this._giveToCarry(inv, 'medical', m, 1);
    for (const n of L.nades) this._giveToCarry(inv, 'nade', n, 1);
    // ★ 标准及以上制式券至少配 1 枚烟雾弹：撤退/救人/换位是基础战术，
    //   不应该因为随机池没抽到就整局没有烟。
    if ((L.tier.order || 0) >= 2 && !L.nades.includes('smoke')) {
      this._giveToCarry(inv, 'nade', 'smoke', 1);
    }
    // 配件：主武器 + 副武器分别按硬点安装
    const applyAttaches = (wUid, list) => {
      if (!wUid || !list || !list.length) return;
      const wItem = inv.items.get(wUid);
      if (!wItem) return;
      for (const aId of list) {
        const aDef = content.get('attach', aId);
        if (!aDef || !wItem) continue;
        const aUid = inv.createItem('attach', aId);
        if (!aUid) continue;
        const ar = inv.attachTo(wUid, aDef.slot, aUid);
        if (!ar.ok) {
          // 槽位被占/不兼容：放回背包
          for (const c of ['chest', 'bag', 'pocket']) if (inv.addToContainer(c, aUid).ok) break;
        } else if (ar.swapped) {
          // 同槽位被替换下来的旧配件回背包，不能变幽灵
          for (const c of ['chest', 'bag', 'pocket']) if (inv.addToContainer(c, ar.swapped).ok) break;
        }
      }
    };
    applyAttaches(mainUid, L.attaches);
    applyAttaches(sideWeaponUid, L.sideAttaches);
    for (const s of L.special) this._giveToCarry(inv, s.table, s.id, 1);

    // ★ 制式券装备后立刻补齐制式弹匣/清理非弹匣武器的错误弹匣，
    //   否则打开背包会看到“枪已装好但没弹匣”，进战局前还要再修一次。
    this._ensureWeaponMagazines(inv);
    // ★ 备用弹匣：标准 2、重装 3、特种 4，副武器 0~2；从随身弹药逐发压满。
    //   用户想要的是“进战局前先压好 N 个满弹匣”，而不是打几发就现场压弹。
    this._preloadSpareMags(inv, mainUid, L.tier.spareMags || 0);
    this._preloadSpareMags(inv, sideWeaponUid, L.tier.sideSpareMags || 0);
    this.engine.save.save();
    if (this.bagUI) this.bagUI.refresh();
    this._updateCredits();
    this._closeLoadoutPage();
    alert('制式券已装备：' + this.engine.i18n.t(L.tier.name) + '配装。按 B 打开背包查看。');
  }

  _applyEmptyLoadout(){
    if (!this.inventory) return;
    if (!confirm('卸下当前随身装备与容器？所有物品会移入仓库，仓库物品保留。')) return;
    this._stripInventoryForLoadout();
    this.engine.save.save();
    if (this.bagUI) this.bagUI.refresh();
    this._closeLoadoutPage();
    alert('已卸下随身装备（物品已移入仓库），可从仓库自行配装后进入战区。');
  }


async startMatch(kind){
  const e = this.engine;
  this._lastMatchKind = kind;
  this._matchSettled = false;
  this._lastDeadAllies = [];
  this._settingsPausedWorld = false;
  // ★ 每局先把天空/雾复位：上局是住所/神庙的室内雾，不能带进下一局。
  try {
    e.renderer.setClearColor(0xc8d4e0);
    e.renderer.scene.fog = new THREE.Fog(0xd0dce8, 60, 200);
  } catch (_) {}

  // ★ 开场统一复位：上一局可能残留暂停蒙版 / 换弹条 / 附近列表
  if (this.bagUI && this.bagUI.open) {
    try { this.bagUI.close(); } catch (err) { console.warn(err); }
  }
  this._clearMatchUI();
  // 控制台不应该盖在加载/战局上；开局前统一收起
  if (this.engine.devConsole) this.engine.devConsole.close();
  this._showScreen('game');

  // ★ 加一个加载遮罩，避免看到虚空/上一场残留
  let loadingEl = document.getElementById('match-loading');
  if (!loadingEl) {
    loadingEl = document.createElement('div');
    loadingEl.id = 'match-loading';
    loadingEl.style.cssText = 'position:absolute;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;flex-direction:column;background:rgba(4,8,14,.96);color:#a8d8ff;font-family:-apple-system,"PingFang SC",sans-serif;letter-spacing:4px;gap:14px';
    loadingEl.innerHTML = '<div style="font-size:15px">进入战区…</div><div style="width:200px;height:3px;background:rgba(80,140,200,.15);border-radius:2px;overflow:hidden"><div id="match-loading-bar" style="height:100%;width:0%;background:linear-gradient(90deg,#3fa8ff,#8ee7ff);transition:width .2s"></div></div>';
    const gameScreen = document.getElementById('game-screen');
    if (gameScreen) gameScreen.appendChild(loadingEl);
    else document.body.appendChild(loadingEl);
  }
  loadingEl.style.display = 'flex';
  const _loadingTitle = loadingEl.querySelector('div');
  if (_loadingTitle) _loadingTitle.textContent = kind === 'field' ? '推开门…' : (kind === 'training' ? '进入训练场…' : '进入战区…');
  const loadingBar = document.getElementById('match-loading-bar');
  if (loadingBar) loadingBar.style.width = '20%';

  document.getElementById('result-screen')?.classList.remove('on');
  document.getElementById('pause-screen')?.classList.remove('on');
  const _again = document.getElementById('btn-again');
  if (_again) _again.style.display = '';
  const _reportBtn = document.getElementById('btn-view-report');
  if (_reportBtn) _reportBtn.remove();
  hideCombatReport();
  // ★ 进入战局前锁定本局模式库存：主模式绝不能用 Straight 的仓库。
  this._setActiveInventory(this.menuState.mode === 'asaka' ? 'asaka' : 'straight');
  this._ensureWeaponMagazines(this.inventory);
  
  const crosshair = document.getElementById('crosshair');
  if (crosshair) crosshair.style.display = 'block';

  let isMobile = this.platform === 'mobile';
  if (this.platform === 'auto') isMobile = 'ontouchstart' in window;
  
  e.input.enableVirtualJoysticks = isMobile;
  // 移动按钮/相机绑定失败不应该把整局卡在加载遮罩里
  try { this._setupMobileControls(isMobile); }
  catch (err) { console.warn('[GameApp] 移动端控件初始化失败（继续启动）:', err); }
  try { this._bindCameraControls(); }
  catch (err) { console.warn('[GameApp] 相机控制初始化失败（继续启动）:', err); }

  if (this.world) {
    try { this.world.destroy(); } catch (err) { console.warn(err); }
    this.world = null;
  }

  // ★ 任何模式都不自动发放制式券/初始装备：普通战局从仓库自行配装，
  //   训练场用武器架/创造模式自选。旧版每次进靶场都塞满一套，退出后还会
  //   被当成“本局战利品”留在仓库，既破坏负重仿真也污染存档。
  try {
    if (!this.inventory) {
      this.inventory = new Inventory(this.engine.content);
      if (this.activeMode === 'asaka') this.asakaInventory = this.inventory;
      else this.straightInventory = this.inventory;
    }
  } catch (err) {
    console.error('[GameApp] 配装初始化失败:', err);
    if (loadingEl) loadingEl.style.display = 'none';
    this._clearMatchUI();
    this._showScreen('menu');
    alert('配装初始化失败：' + (err && err.message ? err.message : String(err)));
    return;
  }

  // 尝试加载外置地图；训练场固定使用独立靶场，不随菜单地图选择变化
  let layout = null;
  const matchMapId = kind === 'training' ? 'training' : (this.menuState.map || 'factory');
  // ★ 训练场保底：即使 content 表被外部覆盖/旧缓存漏掉 training，
  //   也必须能进入靶场，而不是抛「地图不存在」。
  let mapSpec = e.content.get('maps', matchMapId);
  // ★ 主模式剧情 raid：只调整本局的敌人数/巡逻上限，不改 content 表里的地图定义。
  if (this._asakaRaidSpec && this._asakaRaid && this._asakaRaid.mapId === matchMapId) {
    mapSpec = Object.assign({}, mapSpec, this._asakaRaidSpec);
    this._asakaRaidSpec = null;
  }
  if (!mapSpec && kind === 'training') mapSpec = this._trainingMapSpec();
  if (!mapSpec) {
    if (loadingEl) loadingEl.style.display = 'none';
    this._clearMatchUI();
    this._showScreen('menu');
    alert('找不到地图：' + matchMapId + '\n可用地图：' + e.content.all('maps').map(m => m.id).join('、'));
    return;
  }
  if (mapSpec.layoutUrl) {
    try {
      // 相对 game.js 解析，避免页面 URL 没有结尾斜杠时 maps/ 被解析到站点根目录
      const layoutUrl = new URL('../' + mapSpec.layoutUrl, import.meta.url).href;
      const res = await fetch(layoutUrl, { cache: 'no-cache' });
      if (res.ok) {
        layout = await res.json();
      } else {
        console.warn('[Map] layoutUrl 加载失败，回退随机生成：', mapSpec.layoutUrl, res.status);
      }
    } catch (err) {
      console.warn('[Map] layoutUrl fetch 异常，回退随机生成：', err);
    }
  }
  // ★ 训练场布局加载失败时用内置布局，而不是随机障碍；
  //   保证“靶场”永远是可测试的固定靶位，而不是报错/空图。
  if (kind === 'training' && (!layout || !Array.isArray(layout.obstacles))) {
    layout = this._trainingFallbackLayout();
  }
  // ★ 室内现场：碰撞与家具坐标同源于 field.js，不依赖地图 JSON。
  if (!layout && mapSpec.interior) {
    layout = getFieldLayout(matchMapId);
    if (!layout) console.warn('[Field] 室内布局缺失：' + matchMapId);
  }
  // ★ 城北战区的区域控制层：控制区/敌对领区由 sites.js 统一提供。
  if (matchMapId === 'asaka_city' && layout) {
    layout = Object.assign({}, layout, { regions: ASAKA_SITES.deployRegions });
  }
  // ★ 现场出生点：从哪扇门进来就出现在哪扇门旁边（街区 JSON 的默认出生点会被覆盖）。
  if (layout && this._fieldSpawnOverride) {
    layout = Object.assign({}, layout, { playerSpawn: Object.assign({}, this._fieldSpawnOverride) });
  }
  this._fieldSpawnOverride = null;

  try {
    this.world = new GameWorld(e, {
      mapId: matchMapId,
      mapSpec,
      charId: this.menuState.char,
      diffId: 'normal',
      modeId: this.menuState.mode,
      kind,
      layout,
      matchAllies: !!this.menuState.matchAllies,
      // 现场（街区/室内）为 peaceful；只有主模式的现场才允许，Straight/训练场一律战斗规则。
      peaceful: this.menuState.mode === 'asaka' && !!this.menuState.peaceful,
    });

    this.world.onEnd = (success, stats) => this._onMatchEnd(success, stats);
if (loadingBar) loadingBar.style.width = '70%';
this.world.start();
// ★ 主模式出战：先做一次“出发前急救”，把读档带回来的倒地/濒死队友拉回可战状态。
//   据点里能休息、能包扎，没有理由让上一局的濒死状态原样带进下一局开场。
if (this.menuState.mode === 'asaka' && (this.world.matchAllies || !this.world.peaceful)) {
  try { this._stabilizeDeploymentParty(); } catch (e) { console.warn('[Asaka] 队友状态稳定失败', e); }
}
// ★ 和平现场里队友是“跟着走”的活人，不是战斗开局蹲守；让他们立即进入跟随。
if (this.world.peaceful && this.world.matchAllies && Array.isArray(this.world.allies)) {
  for (const a of this.world.allies) {
    if (!a) continue;
    a.state = 'follow';
    a._prepUntil = 0;
    a.patrolRadius = 10;
    if (this.world.player) a.home = { x: this.world.player.body.position.x, z: this.world.player.body.position.z };
  }
}
// ★ 现场层：只给 peaceful 的街区/室内挂载；出战地图不挂平民与交互站点。
if (isFieldMap(matchMapId) && this.world.peaceful) {
  try {
    if (!this.field) this.field = new FieldSystem(this);
    this.field.attach(this.world);
  } catch (err) { console.error('[Field] attach failed:', err); }
}
// 主模式：把关键帧/最新状态里的部位、伤口、失血和效果灌回本局角色。
if (this.menuState.mode === 'asaka' && this.asakaSave && this.asakaSave.data.party) {
  try { this.world.applyParty(this.asakaSave.data.party, { includePlayer: !this.world.peaceful, includeAllies: !this.world.peaceful }); } catch (e) { console.warn('[AsakaSave] party 恢复失败', e); }
  // ★ 读档会把上一局的部位/失血/负面状态灌回来；出战开场必须再急救一次，
  //   否则玩家会遇到“一进场队友就倒地/流血死”的荒谬情况。
  if (this.world.matchAllies && Array.isArray(this.world.allies) && this.world.allies.length) {
    try { this._stabilizeDeploymentParty(); } catch (e) { console.warn('[Asaka] 队友状态稳定失败', e); }
  }
}
this._syncDevButton();
if (isMobile) this.world._updateMobileButtons();
e.bus.emit('matchStarted', { kind });
if (loadingBar) loadingBar.style.width = '100%';
setTimeout(() => {
  if (loadingEl) loadingEl.style.display = 'none';
}, 250);

    if (!isMobile) {
      const canvas = e.renderer.canvas;
      if (typeof canvas.requestPointerLock === 'function') {
        try {
          const p = canvas.requestPointerLock();
          if (p && typeof p.catch === 'function') {
            p.catch((err) => { console.warn('[PointerLock] 首次请求失败，需用户点击', err); });
          }
        } catch (_) {}
      }
    }
    } catch (err) {
    console.error('[GameApp] startMatch failed:', err);
    if (loadingEl) loadingEl.style.display = 'none';
    try { if (this.world) { this.world.destroy(); this.world = null; } } catch (_) {}
    this._clearMatchUI();
    alert('启动失败，请查看控制台：' + (err && err.message ? err.message : String(err)));
    this._showScreen('menu');
  }
}

  // 训练场的保底地图定义：与 content.js / maps/training.json 保持同一语义。
  _trainingMapSpec(){
    return {
      id: 'training',
      name: 'content.map.training.name',
      desc: 'content.map.training.desc',
      size: 120,
      obstacleCount: 20,
      enemyCount: 6,
      layoutUrl: 'maps/training.json',
      training: true,
    };
  }

  // 训练场 JSON 不可用时的内置布局：外墙 + 三道矮墙 + 固定靶位。
  // 只用于兜底，正常情况下优先读取 maps/training.json。
  _trainingFallbackLayout(){
    const dummy = (x, z) => ({
      x, z, spec: 'training_dummy', squad: 'dummy', patrolRadius: 2,
    });
    return {
      id: 'training',
      size: 120,
      playerSpawn: { x: 0, z: 46, angle: 0 },
      obstacles: [
        { x: 0, z: -52, w: 100, d: 1, yMin: 0, yMax: 3, type: 'highWall' },
        { x: -50, z: 0, w: 1, d: 104, yMin: 0, yMax: 3, type: 'highWall' },
        { x: 50, z: 0, w: 1, d: 104, yMin: 0, yMax: 3, type: 'highWall' },
        { x: 0, z: 20, w: 64, d: 0.6, yMin: 0, yMax: 1, type: 'lowWall' },
        { x: 0, z: 5, w: 64, d: 0.6, yMin: 0, yMax: 1, type: 'lowWall' },
        { x: 0, z: -10, w: 64, d: 0.6, yMin: 0, yMax: 1, type: 'lowWall' },
        { x: 0, z: -46, w: 70, d: 2, yMin: 0, yMax: 5, type: 'building' },
        { x: -42, z: 34, w: 3, d: 3, yMin: 0, yMax: 1.6, type: 'crate' },
        { x: 42, z: 34, w: 3, d: 3, yMin: 0, yMax: 1.6, type: 'crate' },
      ],
      containers: [{ x: -10, z: 40 }, { x: 10, z: 40 }, { x: 0, z: 30 }],
      extracts: [],
      enemySpawns: [dummy(0, 18), dummy(-12, 3), dummy(12, 3), dummy(0, -12), dummy(-12, -12), dummy(12, -12)],
    };
  }

_onMatchEnd(success, stats){
try {
  this._matchSettled = true;
  if (document.pointerLockElement) document.exitPointerLock();
  const e = this.engine;
  const save = e.save;
  const assessment = e.profile.assess();

  /* ---- 存档兜底 ---- */
  if (!save.data) save.data = {};
  if (!save.data.stats) save.data.stats = { runs: 0, extracts: 0, deaths: 0, kills: 0 };
    save.data.stats.runs++;
    if (success) save.data.stats.extracts++;
    else save.data.stats.deaths++;
    save.data.stats.kills = (save.data.stats.kills || 0) + (stats.kills || 0);

    let baseReward = 0;
if (success) baseReward += 500;
baseReward += (stats.kills || 0) * 30;
baseReward += (stats.carriedValue || 0);
const finalReward = Math.round(baseReward * assessment.rewardMul);
// ★ 预设只影响 HUD/提示辅助与撤离收益，不再给敌人加血量或改伤害。
save.data.credits = (save.data.credits || 0) + finalReward;

// ★ Inventory 结算：失败掉落装备与身上容器，安全箱保留；成功全部保留
try {
  const inv = this.inventory;
  if (inv) {
    // 训练场是沙盒：死亡/重置不结算装备损失；主模式当前也不走 Straight 的掉落规则。
    if (!success && !(this.world && this.world.training) && !(this.world && this.world.modeId === 'asaka')) {
      this._clearRaidInventory(inv);
    }
    if (this.world && this.world.modeId === 'asaka') {
      this.asakaSave.data.inventory = inv.serialize();
      this.asakaSave.save();
    } else {
      save.data.inventory = inv.serialize();
    }
  }
} catch (e) {
  console.warn('[GameApp] Inventory 结算失败', e);
}

save.save();

    /* ---- 结束日志 ---- */
    const world = this.world;
    if (world && world.combatLog) world.combatLog.end(world.time);
    const summary = world && world.combatLog ? world.combatLog.summary() : null;
    const isStraight = world && world.modeId === 'straight';
    const isTraining = world && world.kind === 'training';

    /* ---- 清理旧界面 ---- */
    document.getElementById('result-screen')?.classList.remove('on');
    document.getElementById('pause-screen')?.classList.remove('on');
    const mob = document.getElementById('mobile-controls');
    if (mob) mob.style.display = 'none';

    /* ---- 分支：主模式（Asaka）· 剧情空图/据点行动 ---- */
    if (world && world.modeId === 'asaka') {
      // ★ 剧情 raid 的目标是谢廖沙顿本人：只撤离、没打掉 Boss，不算完成。
      let raidBossAlive = false;
      if (this._asakaRaid && success) {
        try {
          raidBossAlive = (world.enemies || []).some(e => e && e.alive && e.spec && e.spec.boss);
        } catch (_) {}
        if (raidBossAlive) success = false;
      }
      const titleEl = document.getElementById('result-title');
      const statsEl2 = document.getElementById('result-stats');
      if (titleEl) {
        titleEl.textContent = success ? '行 动 结 束' : '行 动 失 败';
        titleEl.className = success ? 'success' : 'fail';
      }
      if (statsEl2) {
        statsEl2.innerHTML = [
          `存活：<b>${Math.round(stats.time || 0)}s</b>　击杀：<b>${stats.kills || 0}</b>`,
          raidBossAlive
            ? '目标：<b>谢廖沙顿</b> — 未确认死亡'
            : `最后的位置：<b>${(getPlanNode(this.asakaSave && this.asakaSave.data.node) || {}).label || '—'}</b>`,
          `<div style="margin-top:8px;padding-top:8px;border-top:1px solid rgba(120,180,240,.2);color:var(--dim)">活下来的人自己走回去。门还锁着。</div>`,
        ].join('<br>');
      }
      const againBtn2 = document.getElementById('btn-again');
      if (againBtn2) againBtn2.style.display = 'none';
      const menuBtn2 = document.getElementById('btn-menu');
      if (menuBtn2) {
        const canHome = !!(this.asakaSave && this.asakaSave.data.home && this.asakaSave.data.home.purchased);
        menuBtn2.textContent = canHome ? '回据点' : '返回主大厅';
        menuBtn2.onclick = () => {
          document.getElementById('result-screen')?.classList.remove('on');
          if (canHome) {
            // ★ 回据点 = 进入 3D 住所，不再是 DOM 据点面板。
            this._setFieldStage('free', 'home');
            const firstDone = !!(this.asakaSave && this.asakaSave.data.missions
              && this.asakaSave.data.missions.done && this.asakaSave.data.missions.done.first_deployment);
            const willTell = !!(success && firstDone && this.asakaSave
              && !this.asakaSave.hasSeenStory('asaka.after_first'));
            const raidStory = this._pendingRaidStory || null;
            this._pendingRaidStory = null;
            const tellStory = raidStory || (willTell ? 'asaka.after_first' : null);
            const _hr = CITY_ROOMS.asaka_home;
            this.enterAsakaLocation('asaka_city', {
              stage: 'free',
              // 回据点 = 回到同一张城市地图里的住所门内，不重开小地图。
              spawn: { x: _hr.x, z: _hr.z + _hr.d / 2 - 2.2, angle: 0 },
              debrief: tellStory ? null : this._postBattleDebrief(success, stats),
              story: tellStory,
            });
          } else this._quitToMenu();
        };
      }
      // ★ 主模式也有战斗记录：结算页直接可看；退出后还能在据点终端回看。
      const _reportSummary = world.combatLog ? world.combatLog.summary() : null;
      const _reportEntries = world.combatLog ? world.combatLog.entries.slice(-120) : [];
      const _deathEntry = (_reportEntries || []).slice().reverse().find(x => x && x.type === 'death') || null;
      try {
        this.asakaSave.setLastReport({
          success, stats, summary: _reportSummary,
          entries: _reportEntries.map(e => this._compactReportEntry(e)).filter(Boolean),
          killer: _deathEntry ? (_deathEntry.killer || null) : null,
          scene: this._asakaRaid ? (this._asakaRaid.label || this._asakaRaid.mapId || '主线行动') : (world.mapId || ''),
        });
      } catch (e) { console.warn('[Asaka] 战斗记录保存失败', e); }
      const _reportHost = document.getElementById('result-stats');
      const _oldReport = document.getElementById('btn-view-report');
      if (_oldReport) _oldReport.remove();
      if (_reportHost && _reportHost.parentNode) {
        const _btn = document.createElement('button');
        _btn.id = 'btn-view-report';
        _btn.textContent = '查看战斗记录';
        _btn.style.cssText = 'margin-top:10px;padding:10px 22px;border-radius:8px;background:rgba(40,80,130,.7);border:1px solid rgba(110,180,255,.5);color:#cfe8ff;font-size:13px;font-family:inherit;cursor:pointer;';
        _btn.onclick = () => showCombatReport({
          title: success ? '战 斗 记 录' : '作 战 记 录',
          titleClass: success ? 'success' : 'fail',
          sub: '存活 ' + Math.round(stats.time || 0) + 's · 击杀 ' + (stats.kills || 0)
            + (_deathEntry && _deathEntry.killer ? ' · 阵亡于 ' + _deathEntry.killer : ''),
          summary: _reportSummary,
          log: world.combatLog,
          buttons: [{ label: '关闭', onClick: () => hideCombatReport() }],
        });
        _reportHost.parentNode.appendChild(_btn);
      }
      const _oldReplay = document.getElementById('btn-death-replay');
      if (_oldReplay) _oldReplay.remove();
      if (!success && _reportHost && _reportHost.parentNode && world._deathRecord && (world._deathRecord.frames || []).length > 1) {
        const _replayBtn = document.createElement('button');
        _replayBtn.id = 'btn-death-replay';
        _replayBtn.textContent = '死亡回放';
        _replayBtn.style.cssText = 'margin-top:10px;margin-left:8px;padding:10px 22px;border-radius:8px;background:rgba(120,40,40,.7);border:1px solid rgba(255,120,120,.5);color:#ffd0d0;font-size:13px;font-family:inherit;cursor:pointer;';
        _replayBtn.onclick = () => this._playDeathReplay();
        _reportHost.parentNode.appendChild(_replayBtn);
      }
      // ★ 背叛结算：幸存者永久离队；名册/装备/好感一并落地。
      try { this._applyBetrayalOutcome(); } catch (e) { console.warn('[Asaka] 背叛结算失败', e); }
      // ★ 队友战死永久退队：阵亡者不再出现在队伍/据点/出击列表里。
      let _deadThisRun = [];
      try { _deadThisRun = this._removeDeadAlliesFromRoster(); } catch (e) { console.warn('[Asaka] 处理阵亡队友失败', e); }
      if (_deadThisRun && _deadThisRun.length) this._lastDeadAllies = _deadThisRun;
      this._awardSkillExp(stats, success);
      // ★ 主模式剧情 raid：成功才推进任务/写 flag；失败保留任务，允许重打。
      const raidResult = this._asakaRaid || null;
      if (raidResult) {
        if (success) {
          if (raidResult.mission) this.completeMission(raidResult.mission);
          if (raidResult.flag) this.setStoryFlag(raidResult.flag, true);
          this._pendingRaidStory = raidResult.story || null;
        }
        this._asakaRaid = null;
        this._asakaRaidSpec = null;
      }
      if (success && this.asakaSave && this.asakaSave.data.missions
          && this.asakaSave.data.missions.active && this.asakaSave.data.missions.active.first_deployment) {
        this.completeMission('first_deployment');
      }
      this._lastDebrief = this._postBattleDebrief(success, stats);
      if (this.asakaSave) this.asakaSave.saveLatest({ label: '行动结束', notify: true });
      document.getElementById('result-screen')?.classList.add('on');
      e.bus.emit('matchEnded', { success, stats, reward: finalReward, assessment });
      return;
    }

    /* ---- 分支：straight 死亡 / 失败 → 战斗记录（无再来一次） ---- */
    if (isStraight && !success && !isTraining) {
      const distanceSub = `存活 ${Math.round(stats.time || 0)}s · 击杀 ${stats.kills || 0} · 造成 ${Math.round(stats.dealt || 0)} 伤害`;
      showCombatReport({
        title: '作 战 记 录',
        titleClass: 'fail',
        sub: distanceSub,
        summary,
        log: world.combatLog,
        buttons: [
          {
            label: '查看死亡回放',
            onClick: () => {
              this._playDeathReplay();
            },
          },
          {
            label: '查看仓库 / 配装',
            primary: true,
            onClick: () => {
              hideCombatReport();
              this._quitToMenu();
              /* TODO: 仓库系统完成后，改成 engine.app.openStash() */
            },
          },
          {
            label: '返回菜单',
            onClick: () => {
              hideCombatReport();
              this._quitToMenu();
            },
          },
        ],
      });
      e.bus.emit('matchEnded', { success, stats, reward: finalReward, assessment });
      return;
    }

    /* ---- 分支：straight 成功 → 战利品总结（无再来一次） ---- */
    if (isStraight && success && !isTraining) {
      const title = document.getElementById('result-title');
      const statsEl = document.getElementById('result-stats');
      if (title) {
        title.textContent = '撤 离 成 功';
        title.className = 'success';
      }
      if (statsEl) {
        statsEl.innerHTML = [
          `击杀：<b>${stats.kills || 0}</b>　命中率：<b>${stats.accuracy || 0}%</b>`,
          `造成伤害：<b>${Math.round(stats.dealt || 0)}</b>　承受伤害：<b>${Math.round(stats.taken || 0)}</b>`,
          `存活：<b>${stats.time || 0}s</b>　携带物资：<b>${stats.carriedValue || 0} cp</b>`,
          `<div style="margin-top:8px;padding-top:8px;border-top:1px solid rgba(120,180,240,.2);color:var(--dim)">
            游戏性预设：<b>${e.i18n.t(assessment.label)}</b>　撤离收益倍率：<b>×${assessment.rewardMul}</b>
          </div>`,
          `<div style="padding-top:8px;border-top:1px solid rgba(120,180,240,.2)">
            本局奖励：<b style="color:var(--gold)">+${finalReward} cp</b>
          </div>`,
        ].join('<br>');
      }
      /* 隐藏"再来一次"，改成"查看战斗记录 + 返回菜单" */
      const againBtn = document.getElementById('btn-again');
      if (againBtn) againBtn.style.display = 'none';
      const menuBtn = document.getElementById('btn-menu');
      if (menuBtn) {
        menuBtn.textContent = '返回菜单';
        menuBtn.onclick = () => {
          document.getElementById('result-screen')?.classList.remove('on');
          this._quitToMenu();
        };
      }
      /* 加一个"查看战斗记录"按钮（一次性） */
      let reportBtn = document.getElementById('btn-view-report');
      if (!reportBtn && statsEl && statsEl.parentNode) {
        reportBtn = document.createElement('button');
        reportBtn.id = 'btn-view-report';
        reportBtn.textContent = '查看战斗记录';
        reportBtn.style.cssText = 'margin-top:10px;padding:10px 22px;border-radius:8px;background:rgba(40,80,130,.7);border:1px solid rgba(110,180,255,.5);color:#cfe8ff;font-size:13px;cursor:pointer;';
        statsEl.parentNode.appendChild(reportBtn);
      }
      if (reportBtn) {
        reportBtn.onclick = () => {
          showCombatReport({
            title: '战 斗 记 录',
            titleClass: 'success',
            sub: `存活 ${Math.round(stats.time || 0)}s · 击杀 ${stats.kills || 0}`,
            summary,
            log: world.combatLog,
            buttons: [
              { label: '关闭', onClick: () => hideCombatReport() },
            ],
          });
        };
      }
      document.getElementById('result-screen')?.classList.add('on');
      e.bus.emit('matchEnded', { success, stats, reward: finalReward, assessment });
      return;
    }

    /* ---- 其他分支（训练场 / 未来 asaka）→ 保持原样 ---- */
    const title = document.getElementById('result-title');
    const statsEl = document.getElementById('result-stats');
    if (title) {
      title.textContent = e.i18n.t(success ? 'ui.result.extract_success' : 'ui.result.operation_failed');
      title.className = success ? 'success' : 'fail';
    }
    const againBtn = document.getElementById('btn-again');
    if (againBtn) againBtn.style.display = '';
    const menuBtn = document.getElementById('btn-menu');
    if (menuBtn) {
      menuBtn.textContent = '返回菜单';
      menuBtn.onclick = () => {
        document.getElementById('result-screen')?.classList.remove('on');
        this._quitToMenu();
      };
    }
    const reportBtn2 = document.getElementById('btn-view-report');
    if (reportBtn2) reportBtn2.remove();

    // ★ 非 straight 失败：结果页提供死亡回放
    let drBtn = document.getElementById('btn-death-replay');
    if (!drBtn && !success && statsEl && statsEl.parentNode) {
      drBtn = document.createElement('button');
      drBtn.id = 'btn-death-replay';
      drBtn.textContent = '死亡回放';
      drBtn.style.cssText = 'margin-top:10px;padding:10px 22px;border-radius:8px;background:rgba(120,40,40,.7);border:1px solid rgba(255,120,120,.5);color:#ffd0d0;font-size:13px;cursor:pointer;';
      statsEl.parentNode.appendChild(drBtn);
    }
    if (drBtn) {
      drBtn.onclick = () => {
        this._playDeathReplay();
      };
    }

    if (statsEl) {
      statsEl.innerHTML = [
        `击杀：<b>${stats.kills || 0}</b>　命中率：<b>${stats.accuracy || 0}%</b>`,
        `造成伤害：<b>${Math.round(stats.dealt || 0)}</b>　承受伤害：<b>${Math.round(stats.taken || 0)}</b>`,
        `存活：<b>${stats.time || 0}s</b>　携带物资：<b>${stats.carriedValue || 0} cp</b>`,
        `<div style="margin-top:8px;padding-top:8px;border-top:1px solid rgba(120,180,240,.2);color:var(--dim)">
          游戏性预设：<b>${e.i18n.t(assessment.label)}</b>　撤离收益倍率：<b>×${assessment.rewardMul}</b>
        </div>`,
        `<div style="padding-top:8px;border-top:1px solid rgba(120,180,240,.2)">
          本局奖励：<b style="color:var(--gold)">+${finalReward} cp</b>
        </div>`,
      ].join('<br>');
    }
    document.getElementById('result-screen')?.classList.add('on');
    e.bus.emit('matchEnded', { success, stats, reward: finalReward, assessment });
  } catch (err) {
    console.error('[GameApp] 结算出错:', err);
  }
}

  _togglePause(force){
  // 剧情演出期间不允许暂停/设置/退出，避免在“不可存档”的段落里制造读档点。
  if (this.story && this.story.isPlaying()) return;
  const pauseScreen = document.getElementById('pause-screen');
  // ★ 战局已结束/未开始时也要把蒙版收掉，避免暂停界面卡在大厅
  if (!this.world || !this.world.running) {
    if (pauseScreen) pauseScreen.classList.remove('on');
    return;
  }
  const isPaused = this.world.paused;
  const target = force !== undefined ? force : !isPaused;

  if (target) {
    this.world.pause();
    if (pauseScreen) pauseScreen.classList.add('on');
    if (document.pointerLockElement) document.exitPointerLock();
    const statsEl = document.getElementById('pause-stats');
    if (statsEl) {
      const p = this.world.player;
      statsEl.innerHTML =
        `击杀：<b>${p.kills}</b>　存活：<b>${Math.round(this.world.time)}s</b><br>` +
        `携带物资：<b>${p.carriedValue} cp</b>`;
    }
  } else {
    this.world.resume();
    if (pauseScreen) pauseScreen.classList.remove('on');
    /* 从暂停恢复：用户点"继续"是手势事件，直接重新锁鼠标 */
    const canvas = this.engine.renderer.canvas;
    if (typeof canvas.requestPointerLock === 'function') {
      try { canvas.requestPointerLock(); } catch (_) {}
    }
  }
}

  // DEV 按钮的单一可见性入口：训练场 / 设置 world.devMode / URL ?dev=1。
  // 正式战局默认不显示，避免“正式对局里也常驻一个调试按钮”。
  _syncDevButton(){
    const btn = document.getElementById('dev-toggle-btn');
    if (!btn) return;
    let urlDev = false;
    try { urlDev = new URLSearchParams(location.search).has('dev'); } catch (_) {}
    const profileDev = !!(this.engine.profile && this.engine.profile.get && this.engine.profile.get('world.devMode', false));
    const show = !!(this.world && (this.world.training || profileDev || urlDev));
    btn.style.display = show ? 'block' : 'none';
    // 主菜单 DEV 也只在调试模式/URL 下出现；正式玩家不该看到一个点不动的按钮。
    const menuBtn = document.getElementById('btn-dev-console');
    if (menuBtn) menuBtn.style.display = (profileDev || urlDev) ? '' : 'none';
  }

  // ★ 战败/中途退出的统一结算：装备槽、胸挂、口袋、背包里的东西全部丢失；
  //   安全箱与仓库保留。旧版只有“死亡”走这段，点暂停退出会把整局战利品原样带走。
  _clearRaidInventory(inv){
    if (!inv) return;
    for (const slot of ['main', 'side', 'melee', 'helmetShell', 'helmetVisor', 'helmetEar', 'vestFiber', 'vestPlate', 'backpack', 'chestRig']) {
      const uid = inv.equipped[slot];
      if (uid) { inv.unequip(slot); inv.destroyItem(uid); }
    }
    for (const cName of ['chest', 'pocket', 'bag']) {
      const c = inv.containers[cName];
      if (!c) continue;
      const uids = c.uids.slice();
      for (const uid of uids) {
        inv.removeFromContainer(cName, uid);
        inv.destroyItem(uid);
      }
    }
  }

  _abandonRaid(){
    const inv = this.inventory;
    if (!inv) return;
    try {
      this._clearRaidInventory(inv);
      const save = this.engine.save;
      if (!save.data.stats) save.data.stats = { runs: 0, extracts: 0, deaths: 0, kills: 0 };
      save.data.stats.runs++;
      save.data.stats.deaths++;
      save.data.inventory = inv.serialize();
      save.save();
      this._matchSettled = true;
    } catch (e) {
      console.warn('[GameApp] 中途退出结算失败', e);
    }
  }

    _quitToMenu(){
  const wasAsaka = !!(this.world && this.world.modeId === 'asaka') || this.menuState.mode === 'asaka';
  // ★ 退出战局：清掉本局 raid 上下文，避免下一局被误判成 NF-17C。
  this._asakaRaid = null;
  this._asakaRaidSpec = null;
  this._pendingRaidStory = null;
  // ★ Straight 中途退出必须结算，否则“退出”就成了无风险带出战利品的外挂。
  //   主模式当前是无战利品结算的剧情空图，不能走这套清空逻辑。
  if (!wasAsaka && this.world && !this.world.training && !this._matchSettled && this.world.running) {
    const ok = confirm('中途退出将视为行动失败：随身装备与搜刮物资会丢失，安全箱与仓库保留。\n确定退出？');
    if (!ok) return;
    this._abandonRaid();
  }
  if (wasAsaka && this.asakaSave) {
    // 中途退出也算这局结束：背叛离队、阵亡队友同样永久生效，不能靠退出重进复活。
    try { this._applyBetrayalOutcome(); } catch (_) {}
    try { this._removeDeadAlliesFromRoster(); } catch (_) {}
    // 退出前保存“最新状态”：与计划树里的关键节点快照是两套东西。
    this._captureAnchor();
    this._syncAsakaInventory();
    this._syncAsakaParty();
    this.asakaSave.saveLatest({ label: '退出前状态', notify: true });
  }
  if (document.pointerLockElement) document.exitPointerLock();

  // ★ 先关搜刮界面，再统一复位战局内 UI：
  //   暂停蒙版 / 换弹进度 / 附近列表 / 武器栏都不能残留到大厅或下一局
  if (this.bagUI) {
    try { this.bagUI.close(); } catch (e) { console.warn(e); }
  }
  if (this.engine.devConsole) this.engine.devConsole.close();
  this._clearMatchUI();

  if (this.world) {
    try { this.world.destroy(); } catch (e) { console.warn(e); }
    this.world = null;
    if (this.inventory) {
      // 战局结束解除负重硬上限，仓库/大厅里的整理不受战斗配装限制
      this.inventory.maxCarryWeight = 0;
      this._syncActiveInventoryToSave();
    }
  }
  this._syncDevButton();
  const mob = document.getElementById('mobile-controls');
if (mob) {
  mob.style.display = 'none';
  mob.innerHTML = '';
}
this._mobileButtons = null;

if (wasAsaka) {
    this.menuState.mode = 'asaka';
    this.showTitle();
  } else {
    this.menuState.mode = 'straight';
    this._showScreen('menu');
    if (this._menuReady) this._setupMenu();
  }
  if (this.engine.save.refreshMenu) this.engine.save.refreshMenu();
}

  // 统一清理战局内的临时 DOM 状态（进入/退出战局都要调用）
  _clearMatchUI(){
    // 剧情演出属于战局临时状态：退出/重开时必须先中止并恢复 HUD，不能把剧情 UI 带进大厅。
    if (this.story && (this.story.isPlaying() || this.story._summaryOpen || this.story._gatePending)) {
      try { this.story.abort(); } catch (e) { console.warn(e); }
    }
    document.getElementById('game-screen')?.classList.remove('story-mode');
    document.body.classList.remove('story-mode');
    document.getElementById('story-ui')?.classList.remove('on');
    if (document.pointerLockElement) document.exitPointerLock();
    if (this.world && this.world._closeNadeWheel) this.world._closeNadeWheel(false);

    for (const id of ['pause-screen', 'result-screen', 'bagui-overlay', 'search-panel', 'training-modal', 'creative-modal', 'loadout-page']) {
      document.getElementById(id)?.classList.remove('on');
    }
    document.getElementById('action-progress')?.classList.remove('on');
    document.getElementById('extract-progress')?.classList.remove('on');

    const nearby = document.getElementById('nearby-list');
    if (nearby) nearby.innerHTML = '';
    const weaponBar = document.getElementById('weapon-bar');
    if (weaponBar) weaponBar.innerHTML = '';
    for (const id of ['nade-wheel-btn', 'med-wheel-btn', 'throwable-arm-btn']) {
      const b = document.getElementById(id);
      if (b) b.style.display = 'none';
    }
    const killFeed = document.getElementById('kill-feed');
    if (killFeed) killFeed.innerHTML = '';
    const taskList = document.getElementById('task-list');
    if (taskList) taskList.innerHTML = '';
    const statusBar = document.getElementById('status-bar');
    if (statusBar) statusBar.innerHTML = '';
    const tacBar = document.getElementById('tactical-state');
    if (tacBar) tacBar.innerHTML = '';
    if (this.world && this.world.hud) {
      this.world.hud._tacSig = '';
      this.world.hud._lastEffectSig = '';
    }
    const hazard = document.getElementById('hazard-overlay');
    if (hazard) { hazard.className = ''; hazard.style.opacity = '0'; }
    const dazzle = document.getElementById('dazzle-overlay');
    if (dazzle) { dazzle.classList.remove('hands'); dazzle.style.opacity = '0'; }
    const ext = document.getElementById('extinguish-btn');
    if (ext) ext.style.display = 'none';
    const alertBar = document.getElementById('alert-bar');
    if (alertBar) alertBar.innerHTML = '';
    const skillBar = document.getElementById('skill-bar');
    if (skillBar) skillBar.innerHTML = '';
    const armorHit = document.getElementById('armor-hit-indicator');
    if (armorHit) { armorHit.classList.remove('on'); armorHit.classList.remove('broken'); }
    const hitMarker = document.getElementById('hit-marker');
    if (hitMarker) hitMarker.style.opacity = '0';
    const fireModeBtn = document.getElementById('fire-mode-btn');
    if (fireModeBtn) fireModeBtn.style.display = 'none';
    const effectPopups = document.getElementById('effect-popups');
    if (effectPopups) effectPopups.innerHTML = '';
    const dummyInfo = document.getElementById('dummy-info-panel');
    if (dummyInfo) dummyInfo.style.display = 'none';
    const kcLabel = document.getElementById('killcam-label');
    if (kcLabel) kcLabel.style.display = 'none';
    const nw = document.getElementById('nade-wheel');
    if (nw) nw.classList.remove('on');
    const bo = document.getElementById('blind-overlay');
    if (bo) bo.style.opacity = '0';
    const th = document.getElementById('throwable-hint');
    if (th) th.style.display = 'none';
    const armBtn = document.getElementById('throwable-arm-btn');
    if (armBtn) armBtn.style.display = 'none';
    const dp = document.getElementById('drone-panel');
    if (dp) dp.style.display = 'none';
    const fxSkill = document.getElementById('fx-skill');
    if (fxSkill) { fxSkill.style.opacity = '0'; fxSkill.style.boxShadow = ''; fxSkill.style.background = ''; }
    const fxLines = document.getElementById('fx-skill-lines');
    if (fxLines) fxLines.classList.remove('on');
    const hudEl = document.getElementById('hud');
    if (hudEl) { hudEl.classList.remove('drone-mode'); hudEl.classList.remove('training-mode'); }
    const droneHud = document.getElementById('drone-hud');
    if (droneHud) droneHud.classList.remove('on');
  }

  // ★ 死亡回放：从死亡记录播放击杀者前十几秒的录像
  _playDeathReplay(){
    const w = this.world;
    if (!w || !w._deathRecord || !w._deathRecord.frames || w._deathRecord.frames.length < 2) {
      alert('没有可用的死亡回放');
      return;
    }
    const reportEl = document.getElementById('combat-report-overlay');
    const resultEl = document.getElementById('result-screen');
    const wasReport = !!(reportEl && reportEl.classList.contains('on'));
    const wasResult = !!(resultEl && resultEl.classList.contains('on'));
    this._replayReturn = wasReport ? 'report' : (wasResult ? 'result' : 'none');
    if (resultEl) resultEl.classList.remove('on');
    hideCombatReport();
    if (this.bagUI && this.bagUI.open) this.bagUI.close();
    const ch = document.getElementById('crosshair');
    if (ch) ch.style.display = 'none';
    const ok = w._startReplay(
      w._deathRecord.frames,
      w._deathRecord.killerName,
      w._deathRecord.shots,
      w._deathRecord.killerIdx,
      w._deathRecord.fx
    );
    if (!ok) alert('录像数据不足');
  }

  _onReplayEnd(){
    const ch = document.getElementById('crosshair');
    if (ch) ch.style.display = 'none';
    if (this._replayReturn === 'report') {
      const ov = document.getElementById('combat-report-overlay');
      if (ov) ov.classList.add('on');
    } else if (this._replayReturn === 'result') {
      document.getElementById('result-screen')?.classList.add('on');
    }
    this._replayReturn = null;
  }

  _showScreen(name){
    if (name !== 'title') document.body.classList.remove('title-active');
    const map = { boot: 'boot-screen', menu: 'menu-screen', game: 'game-screen', title: 'title-screen' };
    for (const key in map) {
      const el = document.getElementById(map[key]);
      if (!el) continue;
      el.classList.toggle('on', key === name);
    }
    // ★ 暂停按钮只在战局内显示，防止回大厅后残留
    const pauseBtn = document.getElementById('pause-btn');
    if (pauseBtn) pauseBtn.style.display = name === 'game' ? 'flex' : 'none';
    if (name === 'menu') this._updateCredits();
    if (name === 'title') document.getElementById('game-screen')?.classList.remove('story-mode');
  }

  setLanguage(code){
    const ok = this.engine.setLanguage(code);
    if (ok) {
      if (this._menuReady) this._setupMenu();
      if (this.world) {
        this.world.hud.update();
        this.world.tasks.render();
      }
    }
    return ok;
  }
_bindCameraControls() {
  const canvas = this.engine.renderer.canvas;
  const e = this.engine;

  /* ==================================================
     每次重新绑定前，先 abort 上一轮所有监听器。
     取代 _camBound 一次性锁定 → 支持 PC↔移动端切换。
     ================================================== */
  if (this._camAbort) {
    try { this._camAbort.abort(); } catch (_) {}
  }
  this._camAbort = new AbortController();
  const sig = { signal: this._camAbort.signal };

  let isMobile = this.platform === 'mobile';
  if (this.platform === 'auto') isMobile = 'ontouchstart' in window;

  /* ============== PC 端 · Pointer Lock（仅非移动端注册） ============== */
  if (!isMobile) {
    let lockSupported = typeof canvas.requestPointerLock === 'function';
    let fallbackDrag = false;

    const tryLock = () => {
      if (!this.world || !this.world.running || this.world.paused) return;
      if (this.bagUI && this.bagUI.open) return;
      if (document.pointerLockElement === canvas) return;
      if (!lockSupported) return;
      try {
        const p = canvas.requestPointerLock();
        if (p && typeof p.catch === 'function') p.catch(() => { lockSupported = false; });
      } catch (_) { lockSupported = false; }
    };

    canvas.addEventListener('click', tryLock, sig);

    document.addEventListener('pointerlockchange', () => {
      const locked = document.pointerLockElement === canvas;
      document.body.style.cursor = locked ? 'none' : '';
      if (!locked) fallbackDrag = false;
    }, sig);

    document.addEventListener('pointerlockerror', () => {
      console.warn('[Camera] Pointer Lock 不可用，降级为拖拽');
      lockSupported = false;
    }, sig);

    document.addEventListener('mousemove', (ev) => {
      // ★ 轮盘打开时鼠标位移用于推轮盘虚拟摇杆，不能再转视角
      if (this.world && this.world._nadeWheelOpen) return;
      if (document.pointerLockElement === canvas) {
        e.cameraCtl.rotate(ev.movementX || 0, ev.movementY || 0);
        return;
      }
      if (fallbackDrag && (ev.buttons & 1)) {
        e.cameraCtl.rotate(ev.movementX || 0, ev.movementY || 0);
      }
    }, sig);

    canvas.addEventListener('mousedown', (ev) => {
      if (ev.button === 0 && lockSupported === false) fallbackDrag = true;
    }, sig);
    canvas.addEventListener('mouseup', () => { fallbackDrag = false; }, sig);
    canvas.addEventListener('contextmenu', (ev) => ev.preventDefault(), sig);
    canvas.addEventListener('blur', () => { fallbackDrag = false; }, sig);
  }

  /* ============== 移动端 · 触摸（无条件注册，与平台判定无关） ==============
     放在 if 外，确保 PC↔移动切换、auto 判定失败等场景下触摸逻辑永远在。
     在 PC 上触摸事件不触发（鼠标不产生 touch），互不干扰。
     ==================================================================== */
  canvas.addEventListener('touchstart', (ev) => {
    ev.preventDefault();
    for (let i = 0; i < ev.changedTouches.length; i++) {
      const t = ev.changedTouches[i];
      const el = document.elementFromPoint(t.clientX, t.clientY);
      if (el && (el.closest('.mobile-btn') || el.closest('button'))) continue;
      if (t.clientX < window.innerWidth * 0.45) {
        e.input.startLeftStick(t.clientX, t.clientY, t.identifier);
      } else {
        e.input.startRightDrag(t.clientX, t.clientY, t.identifier);
      }
    }
  }, Object.assign({ passive: false }, sig));

  canvas.addEventListener('touchmove', (ev) => {
    ev.preventDefault();
    for (let i = 0; i < ev.changedTouches.length; i++) {
      const t = ev.changedTouches[i];
      if (e.input.touch.left && e.input.touch.left.id === t.identifier) {
        e.input.moveLeftStick(t.clientX, t.clientY);
      } else if (e.input.touch.right && e.input.touch.right.id === t.identifier) {
        const delta = e.input.moveRightDrag(t.clientX, t.clientY);
        if (delta) e.cameraCtl.rotate(delta.dx * 1.5, delta.dy * 1.5);
      }
    }
  }, Object.assign({ passive: false }, sig));

  const endTouch = (ev) => {
    ev.preventDefault();
    for (let i = 0; i < ev.changedTouches.length; i++) {
      const t = ev.changedTouches[i];
      if (e.input.touch.left && e.input.touch.left.id === t.identifier) {
        e.input.endLeftStick();
      } else if (e.input.touch.right && e.input.touch.right.id === t.identifier) {
        e.input.endRightDrag();
      }
    }
  };
  canvas.addEventListener('touchend', endTouch, Object.assign({ passive: false }, sig));
  canvas.addEventListener('touchcancel', endTouch, Object.assign({ passive: false }, sig));
}
  




  /* ===================== 主大厅 / 分模式设置 / 主模式入口 ===================== */
  showTitle(){
    if (this.story && this.story.isPlaying()) return;
    if (this.asakaSave) this.asakaSave.suspend = false;
    if (!this.story) this.story = new StoryPlayer(this);
    // 从 Straight 大厅返回时，先保存 Straight 快照，再切回主模式设置。
    if (this.settingsContext !== 'asaka') this._persistActiveSettings();
    this.settingsContext = 'asaka';
    this._applyModeSettings('asaka');
    this._setActiveInventory('asaka');
    if (!this.title) this.title = new TitleScreen(this);
    this.title.show();
  }

  showTitleScreen(){
    document.body.classList.add('title-active');
    this._showScreen('title');
    this._updateCredits && this._updateCredits();
  }

  // 主模式与 Straight 的模式切换：两边设置互不覆盖，各自写入本地设置文件。
  enterTitle(){
    if (this.story && this.story.isPlaying()) this.story.abort();
    this.showTitle();
  }

  enterStraightLobby(){
    this._persistActiveSettings();
    this.menuState.peaceful = false;
    this.menuState.matchAllies = false;
    this.settingsContext = 'straight';
    this._applyModeSettings('straight');
    this._setActiveInventory('straight');
    this.menuState.mode = 'straight';
    const _badMap = this.engine.content.get('maps', this.menuState.map);
    if (!this.menuState.map || !_badMap || _badMap.asakaOnly || _badMap.storyOnly || _badMap.training) {
      this.menuState.map = 'factory';
    }
    this._showScreen('menu');
    if (this._menuReady) this._setupMenu();
    this._updateCredits && this._updateCredits();
  }

  openAbout(){
    if (!this.title) this.title = new TitleScreen(this);
    this.title.openAbout();
  }

  openSettingsModal(context){
    const ctx = context === 'straight' ? 'straight' : 'asaka';
    if (ctx !== this.settingsContext) {
      this._persistActiveSettings();
      this.settingsContext = ctx;
      this._applyModeSettings(ctx);
    }
    this._settingsModalContext = ctx;
    if (document.pointerLockElement) { try { document.exitPointerLock(); } catch (_) {} }
    const w = this.world;
    const inGame = !!(w && w.running);
    if (w && w.running && !w.paused) {
      w.pause();
      this._settingsPausedWorld = true;
    }
    this._renderCustomSettings();
    this._syncCustomSettingsUI();
    // 战局中只开放体验性设置：HUD/辅助/调试属于这一局的规则，不能中途改。
    const gpWrap = document.getElementById('custom-settings-gameplay');
    const gpGroup = gpWrap && gpWrap.closest('.settings-group');
    if (gpGroup) gpGroup.style.display = inGame ? 'none' : '';
    const platWrap = document.getElementById('platform-options');
    const platGroup = platWrap && platWrap.closest('.settings-group');
    if (platGroup) platGroup.style.display = inGame ? 'none' : '';
    const title = document.querySelector('#settings-modal .modal-head h3');
    const modeLabel = ctx === 'asaka' ? '主模式' : 'Straight';
    if (title) title.textContent = inGame ? `设置 · ${modeLabel} · 战局内` : `设置 · ${modeLabel}`;
    document.getElementById('settings-modal').classList.add('on');
  }

  closeSettingsModal(){
    document.getElementById('settings-modal')?.classList.remove('on');
    this._persistActiveSettings();
    if (this._settingsPausedWorld) {
      this._settingsPausedWorld = false;
      if (this.world && this.world.running) {
        this.world.resume();
        try {
          const cv = document.getElementById('game-canvas');
          if (cv && !document.pointerLockElement && cv.requestPointerLock) cv.requestPointerLock();
        } catch (_) {}
      }
    }
  }

  // ===================== 双库存：主模式 / Straight =====================
  // activeMode 决定 this.inventory 指向哪一套；BagUI、GameWorld、配装页都跟着它走。
  _setActiveInventory(mode){
    const id = mode === 'straight' ? 'straight' : 'asaka';
    this.activeMode = id;
    this.inventory = id === 'asaka' ? this.asakaInventory : this.straightInventory;
    if (this.bagUI) {
      this.bagUI.inv = this.inventory;
      this.bagUI.viewInv = this.inventory;
      this.bagUI.mode = id;
      if (id === 'asaka') { this.bagUI._sellMode = false; this.bagUI._sellSel.clear(); }
      if (this.bagUI.open) {
        try { this.bagUI.refresh(); } catch (_) {}
      }
    }
  }

  _syncActiveInventoryToSave(){
    if (!this.inventory) return;
    try {
      const data = this.inventory.serialize();
      if (this.activeMode === 'asaka') {
        this.asakaSave.data.inventory = data;
        this.asakaSave.save();
      } else {
        this.engine.save.data.inventory = data;
        this.engine.save.save();
      }
    } catch (e) { console.warn('[Bag] 库存写入失败', e); }
  }

  _syncAsakaInventory(){
    if (this.asakaSave && this.asakaInventory) {
      try { this.asakaSave.data.inventory = this.asakaInventory.serialize(); } catch (_) {}
    }
  }

  _syncAsakaParty(){
    try {
      if (this.asakaSave && this.world && this.world.modeId === 'asaka' && this.world.serializeParty) {
        const d = this.asakaSave.data;
        const party = this.world.serializeParty();
        // ★ 已阵亡/背叛离队/永久离队的人不再写回持续状态，避免读档后“复活”或状态叠加。
        const flags = d.flags || {};
        for (const id of ['kate', 'lingna', 'buwen']) {
          if (flags['ally_dead_' + id] || flags['ally_left_' + id] || flags['ally_betrayed_' + id]) {
            delete party['ally:' + id];
          }
        }
        d.party = party;
      }
    } catch (e) { console.warn('[AsakaSave] party 同步失败', e); }
  }

  _loadAsakaInventoryFromSave(){
    const inv = new Inventory(this.engine.content);
    const saved = this.asakaSave && this.asakaSave.data ? this.asakaSave.data.inventory : null;
    if (saved) {
      try { inv.deserialize(saved); }
      catch (e) { console.warn('[Bag] 主模式库存反序列化失败', e); }
    }
    migratePlateToFiber(inv);
    this._ensureWeaponMagazines(inv);
    this.asakaInventory = inv;
    if (this.activeMode === 'asaka') this._setActiveInventory('asaka');
  }

  _persistActiveSettings(){
    if (this._applyingSettings) return;
    if (!this.modeSettings || !this.engine.profile) return;
    this.modeSettings.capture(this.engine, this.settingsContext || 'asaka', this.platform);
  }

  _applyModeSettings(mode){
    if (!this.engine || !this.engine.profile) return;
    this._applyingSettings = true;
    try {
      let applied = false;
      try { applied = this.modeSettings ? this.modeSettings.apply(this.engine, mode) : false; } catch (e) { console.warn('[Settings] apply failed', e); }
      if (!applied) {
        const fallback = mode === 'straight'
          ? (this.menuState.profile || 'tactical')
          : 'tactical';
        if (this.engine.profile.has(fallback)) this.engine.profile.setProfile(fallback);
      }
      const snap = this.modeSettings && this.modeSettings.get(mode);
      if (snap && snap.platform) this.platform = snap.platform;
      document.querySelectorAll('#platform-options .option').forEach(el => {
        el.classList.toggle('on', el.dataset.value === this.platform);
      });
      const sens = this.engine.profile.get('input.sensitivity', 1.0);
      if (this.engine.cameraCtl) this.engine.cameraCtl.sensitivity = sens;
      if (this.engine.input) this.engine.input.gyroSensitivity = this.engine.profile.get('input.gyroSensitivity', 1.0);
      this._enforceGameplayLock();
      this._syncCustomSettingsUI();
      this._updateDifficultyDisplay();
    } finally {
      this._applyingSettings = false;
    }
  }

  // ===================== 游戏性设置锁定 =====================
  // 主模式新档开始时把游戏性设置定格；此后在大厅/战局/设置页任何入口都回滚。
  _gameplayLocked(){
    // 开局设置页正在打开：这是唯一允许改游戏性设置的地方（还没写新存档）。
    if (this._newGameSetupOpen) return false;
    // ★ 只有主模式（Asaka）的存档会锁定游戏性设置；Straight 是独立模式，必须能改自己的。
    if (this.settingsContext !== 'asaka') return false;
    return !!(this.asakaSave && this.asakaSave.hasSave && this.asakaSave.hasSave()
      && this.asakaSave.data && this.asakaSave.data.lockedGameplay);
  }

  _gameplayDefault(key){
    return Object.prototype.hasOwnProperty.call(GAMEPLAY_SETTING_DEFAULTS, key)
      ? GAMEPLAY_SETTING_DEFAULTS[key] : false;
  }

  _snapshotGameplay(dest){
    const out = dest || {};
    for (const k of GAMEPLAY_SETTING_KEYS) out[k] = this.engine.profile.get(k, this._gameplayDefault(k));
    return out;
  }

  _enforceGameplayLock(){
    if (this._applyingLock || this._newGameSetupOpen) return;
    // ★ 不能在 Straight 模式里执行主模式存档的锁定回滚。
    if (this.settingsContext !== 'asaka') return;
    const lk = this.asakaSave && this.asakaSave.data && this.asakaSave.data.lockedGameplay;
    if (!lk) return;
    this._applyingLock = true;
    try {
      for (const [k, v] of Object.entries(lk)) {
        if (this.engine.profile.get(k, this._gameplayDefault(k)) !== v) this.engine.profile.set(k, v);
      }
    } finally {
      this._applyingLock = false;
    }
  }

  // ===================== 主模式 · 剧情/队伍/长期属性接口 =====================
  // 剧情只能通过这里改长期数据；story.js 不直接碰存档结构。
  canStartStory(chapter){
    const p = this.world && this.world.player;
    if (!p || !p.status) return { ok: true };
    if (p.status.isDowned && p.status.isDowned()) {
      return { ok: false, reason: '你现在处于倒地/重伤状态，先把人救起来再继续。处理好后回到这个入口，剧情会继续等你。' };
    }
    const bad = [];
    // ★ 只有“会在演出中途把人放倒/打断意识”的状态才拦剧情；
    //   疼痛、骨折、耳鸣这类长期后果不该让一段对话完全进不去。
    const blocking = new Set(['bleeding', 'hypovolemia', 'burning', 'burnShock',
      'fiber_acute', 'suffocation', 'hypoxia', 'stun', 'blind', 'dazzle']);
    try {
      for (const [id, eff] of (p.status.effects || new Map())) {
        if (!eff) continue;
        if (eff.remaining !== undefined && eff.remaining <= 0) continue;
        if (!blocking.has(id)) continue;
        const def = this.engine.content.get('effects', id);
        bad.push(def ? (def.name || id) : id);
      }
    } catch (_) {}
    if (bad.length) {
      return { ok: false, reason: '先处理身上的负面状态：' + bad.join('、') + '。\n这些状态可能在剧情中途打断任务或必需演出。处理好后再回来，入口会继续开着。' };
    }
    return { ok: true };
  }

  getPartyRoster(){
    const save = this.asakaSave;
    const ids = save && save.data && Array.isArray(save.data.partyRoster) ? save.data.partyRoster : [];
    return ids.map(id => {
      const c = this.engine.content.get('characters', id);
      return { id, name: c ? this.engine.i18n.t(c.name) : id };
    });
  }

  _addPartyMember(id){
    if (!this.asakaSave || !id) return;
    const data = this.asakaSave.data;
    if (!Array.isArray(data.partyRoster)) data.partyRoster = [];
    if (!data.partyRoster.includes(id)) data.partyRoster.push(id);
    if (data.affection[id] === undefined) data.affection[id] = 0;
    if (!data.attributes[id]) data.attributes[id] = { aselevel: 1, skillExp: 0, compatibility: 0 };
    // ★ 演出期间由 AsakaSave.suspend 挡住写盘；入队只改内存，章节正常结束才一起落地。
    //   如果中途退出，pendingStory 事务会把整份队伍回滚到章节开始前，不会留下半入队。
    this.asakaSave.save();
  }

  _removePartyMember(id){
    if (!this.asakaSave || !id) return;
    const data = this.asakaSave.data;
    data.partyRoster = (data.partyRoster || []).filter(x => x !== id);
    this.asakaSave.save();
  }

  giveStoryItems(items){
    if (!Array.isArray(items) || !this.asakaInventory) return;
    for (const it of items) {
      if (!it) continue;
      const table = it.table || 'weapons';
      const defId = it.id || it.defId;
      if (!defId) continue;
      const uid = this.asakaInventory.createItem(table, defId, {
        qty: it.qty || 1,
        loadedQty: it.loadedQty,
        loadedQueue: it.loadedQueue,
      });
      if (!uid) continue;
      const _created = this.asakaInventory.items.get(uid);
      if (_created) _created.belongsTo = it.belongsTo || 'captain';
      let placed = false;
      for (const cName of ['bag', 'chest', 'pocket', 'safe', 'stash']) {
        if (this.asakaInventory.addToContainer(cName, uid).ok) { placed = true; break; }
      }
      if (!placed) {
        // 装备槽兜底：初始长枪/护甲直接穿上，避免新档物品因为空背包丢失。
        const eq = { weapons: 'main', melee: 'melee', helmetShell: 'helmetShell', helmetVisor: 'helmetVisor', vestFiber: 'vestFiber', backpack: 'backpack', chestRig: 'chestRig' }[table];
        if (eq && this.asakaInventory.equip(eq, uid).ok) placed = true;
      }
      if (!placed) this.asakaInventory.destroyItem(uid);
    }
    this._syncAsakaInventory();
  }

  applyStoryEffects(effects, state, chapter, world){
    if (!effects || !this.asakaSave) return;
    const data = this.asakaSave.data;
    if (!data.attributes) data.attributes = {};
    if (!data.compatibility) data.compatibility = {};
    if (effects.party || effects.partyAdd) {
      const ids = Array.isArray(effects.party || effects.partyAdd) ? (effects.party || effects.partyAdd) : [effects.party || effects.partyAdd];
      for (const id of ids) if (id) this._addPartyMember(id);
    }
    if (effects.leaveParty) this._removePartyMember(effects.leaveParty);
    // ★ 剧情给的初始配装：写 partyGear，出战/据点装备建议都读同一份。
    if (effects.partyGear && typeof effects.partyGear === 'object') {
      data.partyGear = data.partyGear || {};
      for (const [cid, gear] of Object.entries(effects.partyGear)) {
        if (!cid || !gear) continue;
        data.partyGear[cid] = Object.assign({ main: null, side: null }, data.partyGear[cid] || {}, gear);
      }
    }
    if (typeof effects.assee === 'number') data.assee = Math.max(0, (data.assee || 0) + effects.assee);
    if (effects.credits) data.credits = (data.credits || 0) + Number(effects.credits || 0);
    if (effects.planNode) this.asakaSave.setNode(effects.planNode);
    if (effects.home) {
      data.home = Object.assign({ purchased: false, node: null }, data.home || {}, effects.home);
      if (effects.home.purchased) this.asakaSave.setNode('base_purchased');
    }
    if (effects.stats) {
      for (const [k, v] of Object.entries(effects.stats)) {
        if (k === 'aselevel') data.attributes.aselevel = Number(v || 0);
        else if (!data.attributes[k]) data.attributes[k] = Number(v || 0);
        else data.attributes[k] = Number(data.attributes[k] || 0) + Number(v || 0);
      }
    }
    if (effects.compatibility) {
      for (const [k, v] of Object.entries(effects.compatibility)) {
        data.compatibility[k] = (data.compatibility[k] || 0) + Number(v || 0);
        if (!data.attributes[k]) data.attributes[k] = { aselevel: 1, skillExp: 0, compatibility: 0 };
        data.attributes[k].compatibility = (data.attributes[k].compatibility || 0) + Number(v || 0);
      }
    }
    if (Array.isArray(effects.abilities)) {
      data.abilities = data.abilities || [];
      for (const a of effects.abilities) if (!data.abilities.includes(a)) data.abilities.push(a);
    }
    if (Array.isArray(effects.items)) this.giveStoryItems(effects.items);
    if (effects.mission) {
      if (typeof effects.mission === 'string') {
        if (typeof this.startMission === 'function') this.startMission(effects.mission);
      } else if (typeof effects.mission === 'object') {
        const m = effects.mission;
        if (m.complete) this.completeMission(m.complete);
        if (m.start) this.startMission(m.start);
        if (m.advance) this.advanceMission(m.advance, m.stage);
      }
    }
    // ★ 入队/买房/任务/信用点是硬进度；正常演出时 suspend=true 会挡住这里的写盘，
    //   章节结束会统一落地。只有“章节外”的效果才需要立即写。
    this.asakaSave.save();
  }

  applyRhythmResult(result){
    if (!result || !this.asakaSave) return;
    const data = this.asakaSave.data;
    const id = result.character || 'unknown';
    if (!data.compatibility) data.compatibility = {};
    data.compatibility[id] = (data.compatibility[id] || 0) + Number(result.compatibilityDelta || 0);
    if (!data.attributes[id]) data.attributes[id] = { aselevel: 1, skillExp: 0, compatibility: 0 };
    data.attributes[id].compatibility = data.compatibility[id];
    this.asakaSave.save();
    if (this.world && this.world._log) {
      const word = result.interrupted ? '中断' : (result.compatibilityDelta >= 8 ? '很合拍' : (result.compatibilityDelta >= 3 ? '渐渐合拍' : '还需要磨合'));
      this.world._log('结算阶段：' + word + '（' + (result.grade || '—') + '）', result.compatibilityDelta >= 0 ? 'g' : 'y');
    }
  }

  storyCommand(name, args = [], state, world, chapter){
    if (!name) return;
    const argsList = Array.isArray(args) ? args : [args];
    // 允许剧情调用 GameApp / GameWorld 的显式函数；数据文件决定调用哪些，
    // 但永远走函数白名单式判断，不 eval 字符串。
    const allow = ['setPlanNode', 'addCredits', 'startMission', 'advanceMission', 'giveStoryItems', 'setStoryFlag', 'openHome', 'startMatch'];
    if (!allow.includes(name)) console.warn('[Story] 未授权的剧情命令：' + name);
    if (world && typeof world[name] === 'function') return world[name](...argsList);
    if (typeof this[name] === 'function') return this[name](...argsList);
  }

  setStoryFlag(key, value){
    if (!this.asakaSave || !key) return;
    this.asakaSave.data.flags = this.asakaSave.data.flags || {};
    this.asakaSave.data.flags[key] = value;
    this.asakaSave.save();
  }

  setPlanNode(nodeId){
    if (this.asakaSave) this.asakaSave.setNode(nodeId);
  }

  addCredits(amount){
    if (!this.asakaSave) return;
    this.asakaSave.data.credits = (this.asakaSave.data.credits || 0) + Number(amount || 0);
    this.asakaSave.save();
  }

  startMission(id){
    if (!this.asakaSave || !id) return;
    const data = this.asakaSave.data;
    data.missions = data.missions || { current: null, active: {}, done: {} };
    data.missions.active = data.missions.active || {};
    data.missions.active[id] = data.missions.active[id] || { stage: 0, startedAt: Date.now() };
    data.missions.current = id;
    // ★ 剧情演出中 suspend 会挡住写盘；任务推进由章节结束统一落地。
    this.asakaSave.save();
    if (this.world && this.world.missions) this.world.missions.start(id);
    if (this.world && this.world._log) {
      const def = this.engine.content.get('missions', id);
      if (def) this.world._log('新任务：' + this.engine.i18n.t(def.title || id), 'p');
    }
  }

  advanceMission(id, stage){
    if (!this.asakaSave || !id) return;
    const data = this.asakaSave.data;
    data.missions = data.missions || { current: null, active: {}, done: {} };
    data.missions.active = data.missions.active || {};
    const inst = data.missions.active[id] || (data.missions.active[id] = { stage: 0, startedAt: Date.now() });
    inst.stage = stage !== undefined ? Number(stage) : (inst.stage || 0) + 1;
    this.asakaSave.save();
    if (this.world && this.world.missions) this.world.missions.advance(id, inst.stage);
  }

  completeMission(id){
    if (!this.asakaSave || !id) return;
    const data = this.asakaSave.data;
    data.missions = data.missions || { current: null, active: {}, done: {} };
    if (this.world && this.world.missions) this.world.missions.complete(id);
    else {
      data.missions.done = data.missions.done || {};
      data.missions.done[id] = { at: Date.now() };
      if (data.missions.active) delete data.missions.active[id];
      if (data.missions.current === id) data.missions.current = null;
      this.asakaSave.save();
    }
    if (this.world && this.world._log) {
      const def = this.engine.content.get('missions', id);
      if (def) this.world._log('任务完成：' + this.engine.i18n.t(def.title || id), 'g');
    }
  }

  _equipNewGameStarterKit(inv){
    if (!inv) return;
    // createItem 只认白名单字段，belongsTo 必须在创建后补写，不能靠 extras 透传。
    const make = (table, id, extras = {}) => {
      const uid = inv.createItem(table, id, Object.assign({ lockValue: true }, extras));
      const it = uid ? inv.items.get(uid) : null;
      if (it) it.belongsTo = 'captain';
      return uid;
    };
    // 主武器：AR-556 + 标准弹匣；副武器 P9 + 弹匣。这里不是“制式券”，只是开局自持装备。
    const ar = make('weapons', 'ar556', { loadedQty: 0 });
    const arMag = make('attach', 'mag_std_556', { loadedQueue: new Array(30).fill('5.56') });
    if (ar && arMag) inv.attachTo(ar, 'mag', arMag);
    const ar2 = make('weapons', 'p9');
    const p9Mag = make('attach', 'mag_std_9mm', { loadedQueue: new Array(15).fill('9mm') });
    if (ar2 && p9Mag) inv.attachTo(ar2, 'mag', p9Mag);
    const kit = [
      ['helmetShell', 'lv3'], ['helmetVisor', 'lv3'], ['vestFiber', 'lv3'], ['vestPlate', 'lv3'],
      ['chestRig', 'large'], ['backpack', 'medium'], ['melee', 'combat_knife'],
    ];
    const uids = { weapons: ar, melee: null };
    for (const [table, id] of kit) {
      const uid = make(table, id);
      if (!uid) continue;
      if (table === 'melee') uids.melee = uid;
      else uids[table] = uid;
    }
    const ammo5 = make('ammo', '5.56', { qty: 120 });
    const ammo9 = make('ammo', '9mm', { qty: 60 });
    const meds = make('medical', 'bandage', { qty: 2 });
    inv.equip('main', ar); inv.equip('side', ar2); inv.equip('melee', uids.melee);
    inv.equip('helmetShell', uids.helmetShell); inv.equip('helmetVisor', uids.helmetVisor);
    inv.equip('vestFiber', uids.vestFiber);
    if (uids.vestPlate) inv.installPlate(uids.vestFiber, uids.vestPlate);
    inv.equip('chestRig', uids.chestRig); inv.equip('backpack', uids.backpack);
    for (const uid of [ammo5, ammo9, meds]) {
      if (!uid) continue;
      if (!inv.addToContainer('chest', uid).ok && !inv.addToContainer('bag', uid).ok) inv.destroyItem(uid);
    }
  }

  // ===================== 据点 / 现场 / 出战 / 战后 =====================
  // 主模式的“去哪里”只有这一组入口：
  //   enterAsakaLocation —— 进入一个 peaceful 现场（街区/住所/土地管理部/神庙）
  //   startAsakaDeployment —— 带着出战规划进入有敌人的城北战区
  // 剧情只通过 fieldAction / onStoryEnd 推进，不在 UI 里直接改存档。
  _ensureField(){
    if (!this.field) this.field = new FieldSystem(this);
    return this.field;
  }

  _fieldStage(){
    const d = this.asakaSave && this.asakaSave.data;
    return (d && d.flow && d.flow.stage) || 'intro';
  }

  // ★ 退出时记下“人站在哪”：继续游戏不是回地图原点，而是回到离开的地方。
  _captureAnchor(){
    const w = this.world;
    if (!w || !w.player || !w.player.body || !this.asakaSave) return;
    const d = this.asakaSave.data;
    d.flow = Object.assign({ stage: 'intro', location: 'city' }, d.flow || {});
    d.flow.anchor = {
      mapId: w.mapId,
      x: Math.round(w.player.body.position.x * 10) / 10,
      z: Math.round(w.player.body.position.z * 10) / 10,
      angle: Number(w.player.angle) || 0,
    };
  }

  _setFieldStage(stage, location){
    if (!this.asakaSave) return;
    const d = this.asakaSave.data;
    d.flow = Object.assign({ stage: 'intro', location: 'city' }, d.flow || {});
    if (stage) d.flow.stage = stage;
    if (location) d.flow.location = location;
    this.asakaSave.save();
  }

  // 城市场景加载一次后缓存：出战规划板与任务都要用同一份地形。
  async _loadCityLayout(){
    if (this._cityLayoutCache) return this._cityLayoutCache;
    try {
      const url = new URL('../maps/asaka_city.json', import.meta.url).href;
      const res = await fetch(url, { cache: 'no-cache' });
      if (res.ok) this._cityLayoutCache = await res.json();
    } catch (e) { console.warn('[Field] 城北地图加载失败', e); }
    return this._cityLayoutCache || { size: 480, obstacles: [], extracts: [], enemySpawns: [] };
  }

  _citySpawnForStage(stage){
    if (stage === 'to_office') return { x: ASAKA_SITES.officeDoor.x, z: ASAKA_SITES.officeDoor.z + 7, angle: 0 };
    if (stage === 'to_home') return { x: ASAKA_SITES.homeDoor.x, z: ASAKA_SITES.homeDoor.z + 9, angle: 0 };
    if (stage === 'free' || stage === 'deploy') return { x: ASAKA_SITES.homeDoor.x + 5, z: ASAKA_SITES.homeDoor.z + 8, angle: 0 };
    return ASAKA_SITES.spawn;
  }

  // 进入主世界现场：一律 peaceful（没有敌人、没有撤离点）。
  async enterAsakaLocation(locationId = 'asaka_city', opts = {}){
    const allowed = ['asaka_city', 'asaka_home', 'asaka_office', 'asaka_temple', 'asaka_bank'];
    if (!allowed.includes(locationId)) locationId = 'asaka_city';
    // ★ 进入可行走现场 = 离开战局，清掉 raid 上下文（剧情 pending 不在这里清）。
    this._asakaRaid = null;
    this._asakaRaidSpec = null;
    // 已经在同一个现场：不重开世界，只刷新目标（避免进门时整局白重载）。
    if (!opts.force && this.world && this.world.modeId === 'asaka' && this.world.mapId === locationId && this.world.peaceful) {
      this.menuState.peaceful = true;
      this.refreshFieldObjective();
      if (opts.debrief) this._showFieldDebrief(opts.debrief);
      if (opts.story) setTimeout(() => this.playFieldStory(opts.story), opts.storyDelay || 900);
      return true;
    }
    if (this.world) {
      try { this._syncAsakaParty(); } catch (_) {}
      try { this.world.destroy(); } catch (_) {}
      this.world = null;
    }
    this.settingsContext = 'asaka';
    this.menuState.mode = 'asaka';
    this.menuState.map = locationId;
    this.menuState.char = 'captain';
    // ★ 剧情现场也用战局里的真实队友实体（同一套 humanoid/生命/护甲/武器），
    //   不是另一种胶囊 NPC；他们走友方 AI 的跟随逻辑，玩家误伤会走背叛判定。
    const _storyRoster = (this.asakaSave && this.asakaSave.data.partyRoster) || [];
    this.menuState.matchAllies = opts.noAllies !== true && _storyRoster.length > 0;
    this.menuState.peaceful = true;
    this._deploymentPlan = null;
    this._deploymentOffsets = {};
    // 室内不要按战斗队形在玩家周围撒 3m：门边/墙里会卡住。让队友站在玩家身后。
    if (locationId !== 'asaka_city' && this.menuState.matchAllies) {
      (_storyRoster || []).forEach((id, i) => {
        this._deploymentOffsets[id] = { x: i % 2 ? 1.5 : -1.5, z: -1.7 };
      });
    }
    this._fieldSpawnOverride = opts.spawn || (locationId === 'asaka_city' ? this._citySpawnForStage(opts.stage || this._fieldStage()) : null);
    if (opts.location) this._setFieldStage(null, opts.location);
    this._setActiveInventory('asaka');
    this._applyModeSettings('asaka');
    this._persistActiveSettings();
    this._showScreen('game');
    await this.startMatch('field');
    this.refreshFieldObjective();
    if (this.world && this.world.peaceful) {
      try { this._recoverPlayerAtBase(); } catch (e) { console.warn('[Asaka] 玩家据点恢复失败', e); }
    }
    if (locationId === 'asaka_home') {
      try { this._recoverPartyAtHome(); } catch (e) { console.warn('[Asaka] 据点恢复失败', e); }
      try { this._depositLootToStash(); } catch (e) { console.warn('[Asaka] 缴获入仓失败', e); }
    }
    if (opts.debrief) this._showFieldDebrief(opts.debrief);
    if (locationId === 'asaka_home' && this.world && this.world._hint) {
      this.world._hint('门在身后锁上。灯是暖的，屋里只有你们。', 'p');
    }
    if (opts.story) setTimeout(() => this.playFieldStory(opts.story), opts.storyDelay || 900);
    // 进入现场就静默落一份 latest + anchor，避免“走到半路崩溃回原点”。
    try {
      this._captureAnchor();
      this._syncAsakaInventory();
      this._syncAsakaParty();
      this.asakaSave.saveLatest({ label: '抵达现场', notify: false });
    } catch (_) {}
    return true;
  }

  // 新手引导：只在新档第一次进街区时出现一次，不阻塞操作，也不写存档。
  _showFieldTutorial(){
    if (document.getElementById('field-tutorial')) return;
    const mobile = this.platform === 'mobile' || (this.platform === 'auto' && 'ontouchstart' in window);
    const el = document.createElement('div');
    el.id = 'field-tutorial';
    el.style.cssText = 'position:fixed;left:18px;bottom:176px;z-index:120;max-width:340px;padding:13px 16px;border-radius:10px;border:1px solid rgba(216,170,80,.36);background:linear-gradient(180deg,rgba(14,17,22,.94),rgba(6,8,11,.94));color:#dce7f2;font-family:-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;font-size:11px;line-height:1.9;box-shadow:0 14px 40px rgba(0,0,0,.6);pointer-events:none;transition:opacity .6s';
    el.innerHTML = '<div style="font-size:9px;letter-spacing:4px;color:#a78a56;margin-bottom:5px">新手引导 · 城北</div>'
      + '<b style="color:#ffe0a0">' + (mobile ? '左侧摇杆移动，右侧按钮互动。' : 'WASD 移动 · 鼠标看 · Tab 互动。') + '</b><br>'
      + '跟着画面中央的金色指引走。走近门、箱子、终端或人时，底部会出现「互动」按钮。<br>'
      + '左上角只记着当前最要紧的一件事；想看全部，点「查看全部任务」。';
    document.body.appendChild(el);
    setTimeout(() => { el.style.opacity = '0'; }, 11000);
    setTimeout(() => { el.remove(); }, 12000);
  }

  // 住所是和平区：有床、有灯、有止血带。回到这里时把队伍存档里的濒死状态拉回可生活水平，
  // 但不会把已经死亡（不在存档里）的人复活；玩家自己的伤仍然保留，需要主动休息。
  // ★ 撤离/回据点后，身上搜来的东西自动进大厅大箱子；仓库存放时标记 owner。
  //   弹药、药品、贵重品、武器都走这条；安全箱里的东西不强制上交。
  _depositLootToStash(){
    const inv = this.asakaInventory;
    if (!inv) return;
    let moved = 0, left = 0;
    for (const cName of ['bag', 'chest', 'pocket']) {
      const box = inv.containers[cName];
      if (!box) continue;
      for (const uid of Array.from(box.items.keys())) {
        const it = inv.items.get(uid);
        if (!it || !it.looted) continue;
        const res = inv.addToContainer('stash', uid);
        if (res && res.ok) {
          const still = inv.items.get(uid);
          if (still) { still.looted = false; still.belongsTo = 'captain'; }
          moved++;
        } else {
          left++;
        }
      }
    }
    if (moved) {
      this._syncAsakaInventory();
      this.asakaSave.save();
      try { if (this.bagUI && this.bagUI.open) this.bagUI.refresh(); } catch (_) {}
      const msg = '缴获物已自动入仓：' + moved + ' 件' + (left ? '（仓库容量不足，' + left + ' 件留在身上）' : '');
      if (this.world && this.world._hint) this.world._hint(msg, 'y');
    }
  }

  // ★ 据点/和平现场：玩家不该带着上一局的濒死状态出现。
  //   这里只做“能站起来”的下限处理，并清掉存档里的玩家战斗快照；
  //   真正的养伤仍然去床边休息。旧版把玩家倒地快照原样带回据点，
  //   读档后动不了，只能打队友再被打死——这是坏档感的主要来源。
  _recoverPlayerAtBase(){
    const w = this.world;
    const p = w && w.player;
    const d = this.asakaSave && this.asakaSave.data;
    if (!w || !p || !p.status) return;
    const LETHAL = new Set(['bleeding', 'hypovolemia', 'burning', 'burnShock', 'fiber_acute']);
    const st = p.status;
    const downed = (typeof st.isDowned === 'function' && st.isDowned())
      || !p.alive || (st.healthQuality !== undefined && st.healthQuality < 20);
    if (downed) {
      p.alive = true;
      p.isDownedState = false;
      if (typeof p._downedAt === 'number') p._downedAt = 0;
      for (const id of Array.from(st.effects.keys())) if (LETHAL.has(id)) st.removeEffect(id);
      for (const k in (st.parts || {})) {
        const part = st.parts[k];
        if (!part) continue;
        part.hp = Math.max(part.hp || 0, (part.maxHp || 100) * 0.35);
        part.wounds = (part.wounds || []).map(x => ({ ...x, treated: true }));
      }
      st.blood = Math.max(st.blood || 0, (st.maxBlood || 5000) * 0.45);
      st.updateOverallHealth();
      if (w._hint) w._hint('你在据点里缓了过来：伤口还在，但至少能走了。想真正恢复，去床边休息。', 'y');
    }
    if (d && d.party && d.party.player) {
      delete d.party.player;
      this.asakaSave.save();
    }
  }

  _recoverPartyAtHome(){
    const d = this.asakaSave && this.asakaSave.data;
    if (!d || !d.party) return;
    // ★ 回住所不是免费治疗：只处理“濒死/致死状态”，把队友稳定到能说话、能走；
    //   想真正养伤要去床边休息（HomeScreen 的休息会把部位抬回 60%）。
    const PART_FLOOR = { head: 18, thorax: 170, abdomen: 130, larm: 90, rarm: 90, lleg: 110, rleg: 110 };
    const LETHAL = new Set(['bleeding', 'hypovolemia', 'burning', 'burnShock', 'fiber_acute']);
    let changed = false;
    // 旧版队伍状态用翻译名做键（ally:凯特），现在统一 ally:<id>；进据点时迁移一次。
    for (const id of ['kate', 'lingna', 'buwen']) {
      const c = this.engine.content.get('characters', id);
      const cn = c ? this.engine.i18n.t(c.name) : null;
      if (!cn) continue;
      const oldKey = 'ally:' + cn;
      const newKey = 'ally:' + id;
      if (d.party[oldKey] && !d.party[newKey]) { d.party[newKey] = d.party[oldKey]; delete d.party[oldKey]; changed = true; }
    }
    for (const key of Object.keys(d.party)) {
      if (!key.startsWith('ally:')) continue;
      const snap = d.party[key];
      if (!snap) continue;
      const thorax = snap.parts && snap.parts.thorax;
      const lethal = (snap.effects || []).some(ef => ef && LETHAL.has(ef.id));
      const downed = (snap.blood || 0) < 600 || (thorax && (thorax.hp || 0) <= 0);
      if (!(lethal || downed)) continue;
      snap.effects = (snap.effects || []).filter(ef => !(ef && LETHAL.has(ef.id)));
      for (const [part, p] of Object.entries(snap.parts || {})) {
        if (!p) continue;
        const floor = PART_FLOOR[part] || 90;
        if ((p.hp || 0) < floor) { p.hp = floor; p.wounds = (p.wounds || []).map(w => ({ ...w, treated: true })); }
      }
      if ((snap.blood || 0) < 1250) snap.blood = 1250;
      if (!(snap.effects || []).some(ef => ef && ef.id === 'pain')) snap.effects.push({ id: 'pain', duration: 180, strength: 1.1, awareness: 0 });
      changed = true;
    }
    if (changed) this.asakaSave.save();
  }

  _showFieldDebrief(text){
    if (!text || !this.field) return;
    this.field.showChoice({ title: '回到据点', text: String(text), options: [], closeLabel: '关上门' });
  }

  // ★ 战斗记录落盘前压成纯数据：日志条目里可能带 entity/weapon 引用，
  //   直接 JSON.stringify 会遇到循环引用或把整份 mesh 写进 localStorage。
  _compactReportEntry(e){
    if (!e || typeof e !== 'object') return null;
    const out = {};
    const nameOf = (v) => {
      if (!v || typeof v !== 'object') return v;
      const n = v.name || (v.spec && v.spec.name) || (v.def && v.def.name) || '?';
      return String(n);
    };
    for (const [k, v] of Object.entries(e)) {
      if (v === null || v === undefined) { out[k] = v; continue; }
      const t = typeof v;
      if (t === 'number' || t === 'string' || t === 'boolean') { out[k] = v; continue; }
      if (k === 'target' || k === 'source' || k === 'weapon' || k === 'killer') {
        out[k] = { name: nameOf(v), isBoss: !!(v && (v.isBoss || (v.spec && v.spec.boss))) };
        continue;
      }
      if (k === 'armor' || k === 'coupling') {
        try { out[k] = JSON.parse(JSON.stringify(v)); } catch (_) {}
        continue;
      }
      if (Array.isArray(v) && v.every(x => typeof x !== 'object')) out[k] = v.slice(0, 16);
    }
    return out;
  }

  // ★ 主模式上一场战斗记录：把存档里的条目重建成 CombatLog 再渲染。
  //   死亡后即使已经回到据点，也能在终端回看“上一场到底发生了什么”。
  _showSavedReport(){
    const lr = this.asakaSave && this.asakaSave.data.lastReport;
    if (!lr) return false;
    if (document.pointerLockElement) { try { document.exitPointerLock(); } catch (_) {} }
    const log = new CombatLog({ maxEntries: 200 });
    log.entries = Array.isArray(lr.entries) ? lr.entries.slice() : [];
    log.startedAt = 0;
    log.endedAt = lr.stats ? (lr.stats.time || 0) : 0;
    const death = log.entries.slice().reverse().find(x => x && x.type === 'death');
    showCombatReport({
      title: lr.success ? '上 次 行 动' : '上 次 阵 亡',
      titleClass: lr.success ? 'success' : 'fail',
      sub: (lr.scene ? lr.scene + ' · ' : '')
        + (lr.stats ? ('存活 ' + Math.round(lr.stats.time || 0) + 's · 击杀 ' + (lr.stats.kills || 0)) : '')
        + (death && death.killer ? ' · 阵亡于 ' + death.killer : ''),
      summary: lr.summary,
      log,
      buttons: [{ label: '关闭', onClick: () => hideCombatReport() }],
    });
    return true;
  }

  // ★ 走进大地图里的实体房间：住所/土地管理部/银行/神庙都在这一个世界里，
  //   进门只切 currentRoom，不再 startMatch 小地图。
  onFieldRoomEnter(roomId, prevRoom){
    if (!roomId || !this.asakaSave) return;
    const d = this.asakaSave.data;
    if (roomId === 'asaka_home') {
      try { this._recoverPartyAtHome(); } catch (e) { console.warn('[Asaka] 据点恢复失败', e); }
      try { this._depositLootToStash(); } catch (e) { console.warn('[Asaka] 缴获入仓失败', e); }
      try { this._recoverPlayerAtBase(); } catch (e) { console.warn('[Asaka] 玩家恢复失败', e); }
      if (d.home && d.home.purchased && !this.asakaSave.hasSeenStory('asaka.firstnight')) {
        setTimeout(() => {
          if (this.field && this.field.currentRoom === 'asaka_home') this.playFieldStory('asaka.firstnight');
        }, 450);
      } else if (d.missions && d.missions.done && d.missions.done.first_deployment
          && !this.asakaSave.hasSeenStory('asaka.after_first')) {
        setTimeout(() => {
          if (this.field && this.field.currentRoom === 'asaka_home') this.playFieldStory('asaka.after_first');
        }, 500);
      } else if (d.flags && d.flags.factory_done && !this.asakaSave.hasSeenStory('asaka.factory_after')) {
        setTimeout(() => {
          if (this.field && this.field.currentRoom === 'asaka_home') this.playFieldStory('asaka.factory_after');
        }, 500);
      }
      return;
    }
    if (roomId === 'asaka_office') {
      const bought = !!(d.home && d.home.purchased);
      const roster = d.partyRoster || [];
      if (!bought && roster.length >= 2 && !this.asakaSave.hasSeenStory('asaka.purchase')) {
        setTimeout(() => {
          if (this.field && this.field.currentRoom === 'asaka_office') this.playFieldStory('asaka.purchase');
        }, 450);
      }
      return;
    }
    if (roomId === 'asaka_bank') {
      const fl = d.flags || {};
      if (fl.bank_lead && !fl.bank_met && !this.asakaSave.hasSeenStory('asaka.bank')) {
        setTimeout(() => {
          if (this.field && this.field.currentRoom === 'asaka_bank') this.playFieldStory('asaka.bank');
        }, 450);
      }
    }
  }

  // 当前任务目标 → 3D 光柱 + 小地图金点 + 顶部距离。目标由流程阶段决定，只有一个来源。
  refreshFieldObjective(){
    const f = this.field;
    if (!f || !f.isActive || !f.isActive()) return;
    const stage = this._fieldStage();
    const mapId = f.mapId;
    if (mapId === 'asaka_home') {
      f.setObjective(null);
      return;
    }
    if (mapId === 'asaka_office') {
      const bought = !!(this.asakaSave && this.asakaSave.data.home && this.asakaSave.data.home.purchased);
      if (bought) f.setObjective({ x: 0, z: 9.6 }, '离开土地管理部', '房契已经写好');
      else if (stage === 'to_office') f.setObjective({ x: 0, z: 5.8 }, '办事窗口', '和办事员谈房价');
      else f.setObjective(null);
      return;
    }
    if (mapId === 'asaka_temple') {
      f.setObjective({ x: 0, z: -6.4 }, '供坛', '用 Assee 供奉');
      return;
    }
    if (mapId === 'asaka_bank') {
      f.setObjective({ x: 0, z: -11 }, '总经理办公室', '去和雪乃谈一谈');
      return;
    }
    if (stage === 'intro') { f.setObjective(null); return; }
    if (stage === 'to_meet') { f.setObjective(ASAKA_SITES.meet, '旧公路检查线', '穿过市场街，与凯特、玲娜会合'); return; }
    if (stage === 'to_office') { f.setObjective(ASAKA_SITES.officeDoor, 'Asaka 土地管理部', '在办事窗口买下城北的房子'); return; }
    if (stage === 'to_home') { f.setObjective(ASAKA_SITES.homeDoor, '住所大门', '走到门口，进门'); return; }
    if (stage === 'free' || stage === 'deploy') {
      const flags = (this.asakaSave && this.asakaSave.data.flags) || {};
      if (flags.before_sandcity_ready && !flags.before_sandcity_done) {
        f.setObjective(ASAKA_SITES.homeDoor, '住所 · 终端', '出发之前，把线索清点一遍');
        return;
      }
      if (flags.krona_lead && !flags.krona_done) {
        f.setObjective(ASAKA_SITES.kronaRoad, '城南检查线', '告示牌下有人留了话');
        return;
      }
      if (flags.factory_done && this.asakaSave && !this.asakaSave.hasSeenStory('asaka.factory_after')) {
        f.setObjective(ASAKA_SITES.homeDoor, '住所 · 终端', '回去把工厂里的事说完');
        return;
      }
      if (flags.factory_lead && !flags.factory_done) {
        f.setObjective(ASAKA_SITES.homeDoor, '住所大门', '按计划出击 NF-17C 工厂');
        return;
      }
      if (flags.buwen_lead && !flags.buwen_done) {
        f.setObjective(ASAKA_SITES.buwenYard, '城东废车场', '那里传来枪声');
        return;
      }
      if (flags.bank_lead && !flags.bank_met) {
        f.setObjective(ASAKA_SITES.bankDoor, '大陆银行 · 城北支行', '去问问那枚封条是谁的');
        return;
      }
      f.setObjective(ASAKA_SITES.homeDoor, '住所大门', '随时可以回到这里');
      return;
    }
    f.setObjective(null);
  }

  // 播一章现场剧情：已经看过的不重复播；剧情未结束时不叠第二段。
  playFieldStory(chapterId, force = false){
    if (!this.world || this.world._storyPlaying) return false;
    if (!force && this.asakaSave && this.asakaSave.hasSeenStory(chapterId)) return false;
    const chapter = getStoryChapter(chapterId);
    if (!chapter) { console.warn('[Field] 章节不存在', chapterId); return false; }
    return this.world.startStory(chapterId);
  }

  // 街区里的自动触发点：目前只有“走到市场口，凯特与玲娜在等你”。
  onFieldBeat(key){
    if (!this.asakaSave) return;
    if (key === 'meet') {
      if (this._fieldStage() !== 'to_meet') return;
      if (this.asakaSave.hasSeenStory('asaka.meet')) return;
      this.playFieldStory('asaka.meet');
      return;
    }
    if (key === 'office') {
      const d = this.asakaSave.data;
      if (d.home && d.home.purchased) return;
      if (this.asakaSave.hasSeenStory('asaka.purchase')) return;
      const roster = d.partyRoster || [];
      if (roster.length < 2) return;
      if (this._fieldStage() === 'intro' || this._fieldStage() === 'to_meet') {
        this._setFieldStage('to_office', 'city');
      }
      // 不再传送进小地图：土地管理部就在同一张城市地图里，玩家自己走进去。
      if (this.world && this.world._hint) this.world._hint('登记大厅的门开着，直接走进去。', 'y');
    }
  }

  // 所有现场交互的唯一分发口（field.js 只回传 action 字符串）。
  fieldAction(action, st){
    if (!action) return;
    if (this.world && this.world._storyPlaying) return;
    const f = this.field;
    const gold = (t) => { if (this.world && this.world._hint) this.world._hint(t, 'y'); };
    switch (action) {
      case 'city.office': {
        const stage = this._fieldStage();
        const roster = (this.asakaSave && this.asakaSave.data.partyRoster) || [];
        if ((stage === 'intro' || stage === 'to_meet') && roster.length >= 2) {
          this._setFieldStage('to_office', 'city');
        }
        if (stage === 'intro' || stage === 'to_meet') {
          gold('登记大厅还开着，但你还没把凯特和玲娜找齐。先去市场口完成接头。');
          return;
        }
        gold('登记大厅的门开着，直接走进去。');
        return;
      }
      case 'city.temple':
        gold('庙门开着，直接走进去。');
        return;
      case 'city.home': {
        const bought = !!(this.asakaSave && this.asakaSave.data.home && this.asakaSave.data.home.purchased);
        if (!bought) { gold('门是锁着的。先去土地管理部把房契办下来。'); return; }
        this.field?.syncCityDoor('asaka_home');
        gold('门开着，直接走进去。');
        return;
      }
      case 'city.meet': {
        if (this._fieldStage() !== 'to_meet') { gold('凯特和玲娜已经在队伍里了。'); return; }
        this.playFieldStory('asaka.meet');
        return;
      }
      case 'city.bank': {
        if (!f) return;
        const flags = (this.asakaSave && this.asakaSave.data.flags) || {};
        if (!flags.bank_lead) {
          gold('银行的门开着。但你手上还没有什么值得存进去的东西。');
          return;
        }
        gold('银行门开着，直接走进去。');
        return;
      }
      case 'city.buwen': {
        if (!f) return;
        const seen = this.asakaSave && this.asakaSave.hasSeenStory('asaka.buwen');
        const flags = (this.asakaSave && this.asakaSave.data.flags) || {};
        if (seen || flags.buwen_done) {
          f.showChoice({
            title: '城东废车场',
            text: '废车场里只剩下风吹铁皮的声音。\n地上有一道被重甲压出来的印子，从废公交一直延伸到街口。',
            options: [],
            closeLabel: '离开',
          });
          return;
        }
        if (!flags.buwen_lead) {
          gold('废车场里传来几声金属碰撞，但离得太远，听不清是修车还是打枪。');
          return;
        }
        this.playFieldStory('asaka.buwen');
        return;
      }
      case 'city.notice': {
        if (!f) return;
        const flags = (this.asakaSave && this.asakaSave.data.flags) || {};
        if (flags.krona_lead && !(this.asakaSave && this.asakaSave.hasSeenStory('asaka.krona'))) {
          this.playFieldStory('asaka.krona');
          return;
        }
        if (flags.krona_ally && flags.common_route_done && this.asakaSave
            && !this.asakaSave.hasSeenStory('asaka.krona_route')) {
          this.playFieldStory('asaka.krona_route');
          return;
        }
        const cur = this.asakaSave && this.asakaSave.data.missions ? this.asakaSave.data.missions.current : null;
        const def = cur ? this.engine.content.get('missions', cur) : null;
        f.showChoice({
          title: '城南检查线 · 告示',
          text: '一张被风吹得卷边的告示：\n“城北空置房将于月底统一封存。现有住户请到土地管理部登记。”\n下面的日期被人用炭笔改过。\n\n当前主线：' + (def ? this.engine.i18n.t(def.title || def.id) : '暂无'),
          options: [],
          closeLabel: '继续走',
        });
        return;
      }
      case 'office.clerk': {
        const bought = !!(this.asakaSave && this.asakaSave.data.home && this.asakaSave.data.home.purchased);
        const clerkAlive = !!(this.field && this.field.findRoomNpc && this.field.findRoomNpc('办事员'));
        if (bought) {
          if (f) f.showChoice({
            title: '办事窗口',
            text: clerkAlive
              ? '办事员抬头看了你一眼，又低头去粘那张价目表。\n“房契已经写好了。别弄丢。补办要钱，也很麻烦。”'
              : '窗口后面没有人。价目表被一块石头压着，墨迹已经干了。',
            options: [], closeLabel: '离开',
          });
          return;
        }
        this.playFieldStory('asaka.purchase');
        return;
      }
      case 'office.exit':
        this.field?.placePlayerOutside('asaka_office');
        gold('你走出了登记大厅。');
        return;
      case 'temple.exit':
        this.field?.placePlayerOutside('asaka_temple');
        gold('你走出了神庙。');
        return;
      case 'temple.altar':
        this.openHomePanel('shrine');
        return;
      case 'bank.exit':
        this.field?.placePlayerOutside('asaka_bank');
        gold('你走出了银行。');
        return;
      case 'bank.teller': {
        if (!f) return;
        f.showChoice({
          title: '柜台 · 业务',
          text: '“营业时间，周一到周五，早上九点到下午四点。寄存按周计费，最低一档每周五枚 Assee；贵重品另加锁。”\n柜台后的职员没有抬头，只把价目表朝你推了推。',
          options: [],
          closeLabel: '离开',
        });
        return;
      }
      case 'bank.yukino': {
        if (!f) return;
        const flags = (this.asakaSave && this.asakaSave.data.flags) || {};
        if (flags.common_route_done && this.asakaSave && !this.asakaSave.hasSeenStory('asaka.yukino_route')) {
          this.playFieldStory('asaka.yukino_route');
          return;
        }
        f.showChoice({
          title: '总经理 · 二里缘雪乃',
          text: '总经理今天不接没有预约的客人。',
          options: [],
          closeLabel: '离开',
        });
        return;
      }
      case 'home.door': {
        if (!f) return;
        const homeMissions = this.asakaSave && this.asakaSave.data.missions;
        const homeFlags = (this.asakaSave && this.asakaSave.data.flags) || {};
        const firstDoneDoor = !!(homeMissions && homeMissions.done && homeMissions.done.first_deployment);
        if (firstDoneDoor && this.asakaSave && !this.asakaSave.hasSeenStory('asaka.after_first')) {
          this.playFieldStory('asaka.after_first');
          return;
        }
        if (homeFlags.factory_done && this.asakaSave && !this.asakaSave.hasSeenStory('asaka.factory_after')) {
          this.playFieldStory('asaka.factory_after');
          return;
        }
        // 第一次出门前，先演完简报；不把玩家直接扔进大地图。
        const missions = homeMissions;
        const first = missions && missions.active && missions.active.first_deployment;
        if (first && (first.stage || 0) === 0 && this.asakaSave
            && !this.asakaSave.hasSeenStory('asaka.first_deployment')) {
          this.playFieldStory('asaka.first_deployment');
          return;
        }
        // 工厂出击前，先在据点里把计划说完。
        if (homeFlags.factory_lead && !homeFlags.factory_done && this.asakaSave
            && !this.asakaSave.hasSeenStory('asaka.factory_brief')) {
          this.playFieldStory('asaka.factory_brief');
          return;
        }
        const doorOptions = [
          {
            label: '出门 · 去街区走走',
            hint: '街上只有平民。不会有人先开枪。',
            run: () => { this.field?.placePlayerOutside('asaka_home'); },
          },
          {
            label: '出战准备',
            hint: '打开城北大地图，规划插入点、站位与战术。',
            run: () => this.openDeployBoard(),
          },
        ];
        if (homeFlags.factory_lead && !homeFlags.factory_done) {
          doorOptions.unshift({
            label: '按计划出击 · NF-17C',
            hint: '工厂区。谢廖沙顿。队伍会跟着你进去。',
            run: () => this.startAsakaRaid('factory'),
          });
        }
        f.showChoice({
          title: '大门',
          text: '门从里面反锁着。\n要开锁吗？——只是到街区里走走，或者召集队伍出战，都可以；门后的灯会一直留着。',
          options: doorOptions,
        });
        return;
      }
      case 'home.stash':
        this._openHomeStash();
        return;
      case 'home.terminal': {
        const flags = (this.asakaSave && this.asakaSave.data.flags) || {};
        const termMissions = this.asakaSave && this.asakaSave.data.missions;
        const termFirstDone = !!(termMissions && termMissions.done && termMissions.done.first_deployment);
        if (termFirstDone && this.asakaSave && !this.asakaSave.hasSeenStory('asaka.after_first')) {
          this.playFieldStory('asaka.after_first');
          return;
        }
        if (flags.factory_done && this.asakaSave && !this.asakaSave.hasSeenStory('asaka.factory_after')) {
          this.playFieldStory('asaka.factory_after');
          return;
        }
        if (flags.before_sandcity_ready && this.asakaSave
            && !this.asakaSave.hasSeenStory('asaka.before_sandcity')) {
          this.playFieldStory('asaka.before_sandcity');
          return;
        }
        // ★ 有上一场记录时，终端先给“回看战斗记录”入口（死亡后也能查）。
        const _lastReport = this.asakaSave && this.asakaSave.data.lastReport;
        if (_lastReport && Array.isArray(_lastReport.entries) && _lastReport.entries.length) {
          const _when = _lastReport.at ? new Date(_lastReport.at).toLocaleString('zh-CN', { hour12: false }) : '上一场';
          f.showChoice({
            title: '终端 · 行动记录',
            text: (_lastReport.success ? '上一次行动：完成。' : '上一次行动：失败。')
              + '\n记录时间：' + _when
              + ((_lastReport.summary && _lastReport.summary.kills) ? '\n击杀：' + _lastReport.summary.kills : '')
              + '\n\n要不要回看那一场？',
            options: [
              { label: '回看战斗记录', hint: '逐条查看造成/承受伤害、击杀与阵亡', run: () => this._showSavedReport() },
              { label: '打开终端', hint: '信用点 / Assee / 当前任务 / 存档状态', run: () => this.openHomePanel('terminal') },
            ],
            closeLabel: '离开',
          });
          return;
        }
        this.openHomePanel('terminal');
        return;
      }
      case 'home.crew': {
        // ★ 个人线：好感足够、还没看过时，先播个人线，而不是直接开队伍面板。
        const aff = (this.asakaSave && this.asakaSave.data.affection) || {};
        const roster = (this.asakaSave && this.asakaSave.data.partyRoster) || [];
        if (roster.includes('kate') && (aff.kate || 0) >= 12
            && this.asakaSave && !this.asakaSave.hasSeenStory('asaka.kate_route')) {
          this.playFieldStory('asaka.kate_route');
          return;
        }
        if (roster.includes('lingna') && (aff.lingna || 0) >= 12
            && this.asakaSave && !this.asakaSave.hasSeenStory('asaka.lingna_route')) {
          this.playFieldStory('asaka.lingna_route');
          return;
        }
        if (roster.includes('buwen') && (aff.buwen || 0) >= 12
            && this.asakaSave && !this.asakaSave.hasSeenStory('asaka.buwen_route')) {
          this.playFieldStory('asaka.buwen_route');
          return;
        }
        this.openHomePanel('team');
        return;
      }
      case 'home.rest':
        this.openHomePanel('rest');
        return;
      case 'field.pet':
        this.field?.petCompanion(st && st.charId);
        return;
      case 'home.pet':
        // 兼容旧站点：野外互动不再打开队伍面板，改成即时反应。
        this.field?.petCompanion(st && st.charId);
        return;
      default:
        gold('这里暂时没有可做的事。');
    }
  }

  _openHomeStash(){
    // 没有任何运行中的世界时不要开背包：BagUI 会拒绝，但把界面状态留在半开状态。
    if (!this.world || !this.world.running) {
      if (this.world && this.world._hint) this.world._hint('仓库只在据点或战局内可用。', 'y');
      return;
    }
    if (this.bagUI && this.bagUI.open) { try { this.bagUI.close(); } catch (_) {} return; }
    // 面板打开时世界可能被暂停；仓库要接管输入，先把世界恢复到运行态。
    try { if (this.world.paused) this.world.resume(); } catch (_) {}
    this._setActiveInventory('asaka');
    this._syncAsakaInventory();
    try {
      if (this.bagUI) this.bagUI.toggle();
    } catch (e) {
      console.error('[Asaka] 打开仓库失败', e);
      if (this.world && this.world._hint) this.world._hint('仓库打开失败，请查看控制台。', 'r');
    }
  }

  // 出战准备：大地图规划板。模块按需加载，缺少时给出可读提示而不是白屏。
  async openDeployBoard(){
    if (!this.asakaSave || !this.asakaSave.data.home || !this.asakaSave.data.home.purchased) {
      if (this.world && this.world._hint) this.world._hint('还没有据点。先完成序章买房。', 'y');
      return;
    }
    // 先停住世界，再异步加载地图/模块；否则加载那半秒玩家还能走。
    try { if (this.world && this.world.running && !this.world.paused) this.world.pause(); } catch (_) {}
    const layout = await this._loadCityLayout();
    let mod = null;
    try { mod = await import('./asaka/deploy.js'); }
    catch (e) { console.error('[Deploy] 规划板加载失败', e); }
    if (!mod || !mod.DeploymentBoard) {
      if (this.world && this.world.paused) { try { this.world.resume(); } catch (_) {} }
      if (this.world && this.world._hint) this.world._hint('出战规划板暂时不可用，请查看控制台。', 'r');
      return;
    }
    try { if (this.world && this.world.running && !this.world.paused) this.world.pause(); } catch (_) {}
    if (this.field) this.field.closeChoice();
    if (this.bagUI && this.bagUI.open) { try { this.bagUI.close(); } catch (_) {} }
    const c = this.engine.content;
    const roster = this.getPartyRoster().map(r => {
      const gear = (this.asakaSave.data.partyGear || {})[r.id] || {};
      const wdef = gear.main ? c.get('weapons', gear.main) : null;
      return {
        id: r.id,
        name: r.name,
        role: '',
        weapon: wdef ? this.engine.i18n.t(wdef.name) : '未配枪',
        gearValue: wdef ? (wdef.value || 0) : 0,
      };
    });
    if (!this._deployBoard) this._deployBoard = new mod.DeploymentBoard(this);
    const intel = (layout.enemySpawns || []).map(e => ({ x: e.x, z: e.z, label: e.spec || '敌情', strength: 1 }));
    this._deployBoard.open({
      layout: Object.assign({}, layout, { regions: ASAKA_SITES.deployRegions }),
      roster,
      zones: ASAKA_SITES.deployZones,
      regions: ASAKA_SITES.deployRegions,
      objectives: ASAKA_SITES.deployObjectives,
      enemyIntel: intel,
      plan: this._deploymentPlanDraft || null,
      onConfirm: (plan) => { this._deploymentPlanDraft = plan; this.startAsakaDeployment(plan); },
      onClose: () => {
        if (this.world && this.world.paused) { try { this.world.resume(); } catch (_) {} }
        this.refreshFieldObjective();
      },
    });
  }

  // 出战前让队友自己从仓库挑更好的枪：只拿仓库里、且优先自己的东西。
  // 这不是“凭空发装备”：被挑中的枪会从仓库移除，转成队友的 partyGear。
  _autoEquipAlliesFromStash(){
    const inv = this.asakaInventory;
    const d = this.asakaSave && this.asakaSave.data;
    if (!inv || !d) return [];
    d.partyGear = d.partyGear || {};
    const roster = d.partyRoster || [];
    const content = this.engine.content;
    const logs = [];
    const ROLE_PREF = {
      kate: { sniper: true }, lingna: { rifle: true },
    };
    for (const id of roster) {
      const char = content.get('characters', id);
      if (!char) continue;
      const gear = d.partyGear[id] || (d.partyGear[id] = { main: char.weapon || null, side: char.sidearm || null });
      const curDef = gear.main ? content.get('weapons', gear.main) : null;
      const curVal = curDef ? (curDef.value || 0) : 0;
      let bestUid = null, bestDef = null, bestScore = 0;
      for (const it of inv.items.values()) {
        if (!it || it.table !== 'weapons') continue;
        if (inv.parentOf.get(it.uid) !== 'c:stash') continue;
        // 别人登记过的枪，AI 不主动拿；只有自己的/无主的才考虑。
        if (it.belongsTo && it.belongsTo !== id && it.belongsTo !== 'captain') continue;
        if (it.owner && it.owner !== id) continue;
        const def = content.get('weapons', it.defId);
        if (!def) continue;
        let score = (def.value || 0);
        // 性格偏好：凯特偏远程/狙击，玲娜偏中近距离步枪与冲锋枪。
        const longGun = /sr|dmr|sniper|762/i.test(it.defId) || (def.tag && /狙击|精确/.test(String(def.tag)));
        const closeGun = /smg|ar|shot|sg/i.test(it.defId);
        if (id === 'kate' && longGun) score *= 1.35;
        if (id === 'lingna' && closeGun) score *= 1.3;
        if (score > bestScore) { bestScore = score; bestUid = it.uid; bestDef = def; }
      }
      if (bestUid && bestScore > curVal * 1.12) {
        const it = inv.items.get(bestUid);
        const name = this.engine.i18n.t(bestDef.name);
        gear.main = bestDef.id;
        // 同时给一个满的制式弹匣，避免“拿了枪没弹匣”。
        if (bestDef.stdMag) gear.mag = bestDef.stdMag;
        if (it) {
          // ★ 不销毁：枪仍然在仓库里，但登记到这名队友名下。
          //   这样仓库能显示“谁的东西”，也不会出现“AI 用了枪但仓库少一把”的黑洞。
          it.belongsTo = id;
          it.looted = false;
        }
        logs.push((char.name ? this.engine.i18n.t(char.name) : id) + ' 从仓库取用「' + name + '」（登记在' + (char.name ? this.engine.i18n.t(char.name) : id) + '名下）');
      }
    }
    if (logs.length) {
      this.asakaSave.save();
      this._syncAsakaInventory();
      if (this.world && this.world._hint) this.world._hint(logs.join('；'), 'y');
    }
    return logs;
  }

  // 出战开场急救：只处理“已经倒地/濒死”的队友，不给他们加额外血量上限。
  _stabilizeDeploymentParty(){
    const w = this.world;
    if (!w) return;
    // ★ 仿真优先：不做“每次出发全员满血”，只把“读档带回来的濒死/倒地”拉回可行动，
    //   并付出疼痛与未完全愈合的代价；普通挂彩照常带进战局。
    const LETHAL = new Set(['bleeding', 'hypovolemia', 'burning', 'burnShock', 'fiber_acute']);
    let n = 0;
    const stabilize = (ent) => {
      if (!ent || !ent.status) return false;
      const st = ent.status;
      const downed = (typeof st.isDowned === 'function' && st.isDowned()) || !ent.alive;
      const thoraxGone = st.parts && st.parts.thorax && st.parts.thorax.hp <= 0;
      const bloodGone = (st.blood || 0) < (st.maxBlood || 5000) * 0.12;
      const hasLethal = Array.from(st.effects.keys()).some(id => LETHAL.has(id));
      if (!(downed || thoraxGone || bloodGone || hasLethal)) return false;
      // 只解除会立刻致死的状态，保留疼痛/骨折/耳鸣等真实后果。
      for (const id of Array.from(st.effects.keys())) {
        if (LETHAL.has(id)) st.removeEffect(id);
      }
      for (const k in (st.parts || {})) {
        const part = st.parts[k];
        if (!part) continue;
        // 20% 是“能站起来、能开枪，但随时会倒”的下限，不是满血。
        part.hp = Math.max(part.hp, (part.maxHp || 100) * 0.2);
        part.wounds = (part.wounds || []).map(x => ({ ...x, treated: true }));
      }
      st.blood = Math.max(st.blood || 0, (st.maxBlood || 5000) * 0.25);
      st.addEffect('pain', 90, 1.3, 0);
      st.updateOverallHealth();
      ent.alive = true;
      if (ent.isDownedState) ent.isDownedState = false;
      return true;
    };
    if (stabilize(w.player)) n++;
    for (const a of (w.allies || [])) if (stabilize(a)) n++;
    if (n && w._hint) w._hint('出发前急救：' + n + ' 人从濒死状态被拉回可行动（仍带疼痛）', 'y');
  }

  // 主模式剧情 raid：把小队送进一张正式地图（当前只有 NF-17C）。
  // 与 Straight 的区别：modeId 仍是 asaka，结果结算/回据点/剧情钩子都走主模式。
  async startAsakaRaid(mapId = 'factory'){
    if (!this.asakaSave || !mapId) return false;
    const RAID = {
      factory: {
        label: 'NF-17C 工厂',
        mission: 'factory_job',
        flag: 'factory_done',
        story: 'asaka.factory_after',
        enemyCount: 10,
        raidLimit: 10,
      },
    };
    const raid = RAID[mapId];
    if (!raid) return false;
    if (this.world) {
      try { this._syncAsakaParty(); } catch (_) {}
      try { this.world.destroy(); } catch (_) {}
      this.world = null;
    }
    this._asakaRaid = Object.assign({ mapId }, raid);
    this._asakaRaidSpec = { enemyCount: raid.enemyCount, raidLimit: raid.raidLimit };
    this.menuState.mode = 'asaka';
    this.menuState.map = mapId;
    this.menuState.char = 'captain';
    this.menuState.peaceful = false;
    const roster = this.asakaSave.data.partyRoster || [];
    this.menuState.matchAllies = roster.length > 0;
    this._deploymentPlan = null;
    this._deploymentOffsets = {};
    this._deploymentRoles = {};
    this._fieldSpawnOverride = null;
    this._setActiveInventory('asaka');
    try { this._autoEquipAlliesFromStash(); } catch (e) { console.warn('[Raid] 自动配装失败', e); }
    this._setFieldStage('free', 'home');
    this._applyModeSettings('asaka');
    this._persistActiveSettings();
    this._showScreen('game');
    await this.startMatch('normal');
    if (this.world && this.world._log) {
      this.world._log('出击：' + raid.label + '。这不是巡逻线。', 'r');
    }
    return true;
  }

  // 出门 → 有敌人的城北战区。plan 来自出战规划板（含插入点与队友绝对站位）。
  async startAsakaDeployment(plan){
    if (!plan || !plan.spawn) plan = { spawn: { x: ASAKA_SITES.deployZones[0].x, z: ASAKA_SITES.deployZones[0].z, angle: 0 }, allies: [] };
    this._deploymentPlan = plan;
    this._deploymentOffsets = {};
    for (const a of (plan.allies || [])) {
      if (!a || !a.id) continue;
      const abs = { x: Number(a.x), z: Number(a.z) };
      if (Number.isFinite(abs.x) && Number.isFinite(abs.z)) this._deploymentOffsets[a.id] = { abs, x: 0, z: 0 };
    }
    if (this._deployBoard && this._deployBoard.close) { try { this._deployBoard.close(); } catch (_) {} }
    this.menuState.mode = 'asaka';
    this.menuState.map = 'asaka_city';
    this.menuState.char = 'captain';
    this.menuState.peaceful = false;
    const roster = (this.asakaSave && this.asakaSave.data.partyRoster) || [];
    this.menuState.matchAllies = roster.length > 0;
    // ★ 队员在出发前自己决定配装：只从仓库拿，并优先自己的/无主的枪。
    try { this._autoEquipAlliesFromStash(); } catch (e) { console.warn('[Deploy] 自动配装失败', e); }
    // 把规划板里的角色/战术带到本局，供 _spawnAllies 调整 AI 距离与职责。
    this._deploymentRoles = {};
    for (const a of (plan.allies || [])) {
      if (a && a.id) this._deploymentRoles[a.id] = { role: a.role || 'assault', tactic: a.tactic || 'follow' };
    }
    this._setFieldStage('deploy', 'city');
    if (this.asakaSave && this.asakaSave.data.missions && this.asakaSave.data.missions.active
        && this.asakaSave.data.missions.active.first_deployment) {
      this.advanceMission('first_deployment', 1);
    }
    this._showScreen('game');
    await this.startMatch('normal');
    // 战区里仍然把选中的目标点标在最小地图上，方便地面推进。
    if (this.world && plan.objectiveId) {
      const obj = (ASAKA_SITES.deployObjectives || []).find(o => o.id === plan.objectiveId);
      if (obj && this.world.missions) {
        this.world.missions._waypointPoi = { x: obj.x, z: obj.z, type: 'mission', color: '#ffd36b' };
        this.world.pois.push(this.world.missions._waypointPoi);
      }
    }
    if (this.world && this.world._log) this.world._log('按出战计划从' + ((ASAKA_SITES.deployZones.find(z => z.id === (plan.spawn.zoneId)) || {}).label || '预定位置') + '进入城北战区', 'p');
  }

  // 旧的 DOM 据点入口：现在只负责“进入 3D 住所”，不再是一整屏 HUD。
  openHome(opts = {}){
    if (!this.asakaSave) return false;
    const data = this.asakaSave.data;
    if (!data.home || !data.home.purchased) {
      if (this.world && this.world._hint) this.world._hint('还没有据点。先完成序章的买房任务。', 'y');
      return false;
    }
    this._setActiveInventory('asaka');
    this._syncAsakaInventory();
    this._syncAsakaParty();
    const hr = CITY_ROOMS.asaka_home;
    return this.enterAsakaLocation('asaka_city', {
      stage: 'free',
      spawn: { x: hr.x, z: hr.z + hr.d / 2 - 2.2, angle: 0 },
      debrief: opts.debrief,
    });
  }

  // 面板（仓库/终端/队伍/休息/供奉）：由 3D 交互站点打开，不再承担“据点主界面”。
  openHomePanel(tab = 'terminal', opts = {}){
    if (!this.asakaSave) return false;
    if (!this.home) this.home = new HomeScreen(this);
    this._setActiveInventory('asaka');
    this._syncAsakaInventory();
    this._syncAsakaParty();
    this.home.open(Object.assign({ tab }, opts));
    return true;
  }

  onStorySummaryClosed(chapterId){
    // 剧情播完、结算框关掉以后，世界已经恢复；这时才移动目标/提示下一步。
    const stage = this._fieldStage();
    if (chapterId === 'asaka.monologue') {
      this._showFieldTutorial();
      if (this.world && this.world._hint) this.world._hint('任务已更新：穿过市场街，去旧公路检查线。', 'y');
    } else if (chapterId === 'asaka.meet') {
      if (this.world && this.world._hint) this.world._hint('凯特、玲娜已入队。去 Asaka 土地管理部买下城北的旧仓库。', 'y');
    } else if (chapterId === 'asaka.purchase') {
      if (this.world && this.world._hint) this.world._hint('房契已写好。从土地管理部出去，走到城北的住所门口。', 'y');
    } else if (chapterId === 'asaka.firstnight') {
      if (this.world && this.world._hint) this.world._hint('据点已建立。走到大门，天亮了，该决定第一次出门怎么走。', 'y');
    } else if (chapterId === 'asaka.first_deployment') {
      if (this.world && this.world._hint) this.world._hint('简报结束。再走到大门，选择「出战准备」。', 'y');
    } else if (chapterId === 'asaka.after_first') {
      if (this.world && this.world._hint) this.world._hint('城西北的 NF-17C 工厂。谢廖沙顿在那里。', 'y');
    } else if (chapterId === 'asaka.factory_brief') {
      if (this.world && this.world._hint) this.world._hint('计划定了。再走到大门，按计划出击。', 'y');
    } else if (chapterId === 'asaka.factory_after') {
      if (this.world && this.world._hint) this.world._hint('银行在城东。带上画册里的编号。', 'y');
    } else if (chapterId === 'asaka.bank') {
      if (this.world && this.world._hint) this.world._hint('银行记住了你们的名字。城东废车场那边，还有人在等。', 'y');
    } else if (chapterId === 'asaka.buwen') {
      if (this.world && this.world._hint) this.world._hint('城南检查线的告示牌下有人留了话。', 'y');
    } else if (chapterId === 'asaka.krona') {
      if (this.world && this.world._hint) this.world._hint('回据点。出发之前，在终端前把线索清点一遍。', 'y');
    } else if (chapterId === 'asaka.before_sandcity') {
      if (this.world && this.world._hint) this.world._hint('决定已经做出。沙城在西北。', 'y');
    }
    // 个人线可进入时，给一句不剧透的提示。
    const _aff = (this.asakaSave && this.asakaSave.data.affection) || {};
    const _roster = (this.asakaSave && this.asakaSave.data.partyRoster) || [];
    const _routeReady =
      (_roster.includes('kate') && (_aff.kate || 0) >= 12 && this.asakaSave && !this.asakaSave.hasSeenStory('asaka.kate_route'))
      || (_roster.includes('lingna') && (_aff.lingna || 0) >= 12 && this.asakaSave && !this.asakaSave.hasSeenStory('asaka.lingna_route'))
      || (_roster.includes('buwen') && (_aff.buwen || 0) >= 12 && this.asakaSave && !this.asakaSave.hasSeenStory('asaka.buwen_route'));
    if (_routeReady && this.world && this.world._hint) {
      this.world._hint('有人好像有话想单独和你说——去战术板看看。', 'y');
    }
    this.refreshFieldObjective();
  }

  // 供奉面板：只消耗 Assee；没有 Prazer 时不能供奉（由 home.js 判断）。
  openAsseeOffering(){
    return this.openHomePanel('shrine');
  }

  _removeDeadAlliesFromRoster(){
    const w = this.world;
    const d = this.asakaSave && this.asakaSave.data;
    if (!w || !d || !Array.isArray(w.allies)) return [];
    const dead = [];
    const wounded = [];
    // ★ 主线完整性：凯特/玲娜在共通线结束前是剧情必需角色。
    //   她们战死时按“重伤被拖回据点”处理，不退队；背叛导致的击杀不受保护。
    const mainGuard = (id) => (id === 'kate' || id === 'lingna')
      && !d.flags.common_route_done && !this._betrayedByPlayer;
    for (const a of w.allies) {
      if (!a || !a.charId || a.alive !== false || a._rosterRemoved) continue;
      a._rosterRemoved = true;
      if (mainGuard(a.charId)) {
        wounded.push(a.charId);
        a._woundedExtracted = true;
      } else {
        dead.push(a.charId);
      }
    }
    if (!dead.length && !wounded.length) return [];
    if (wounded.length) {
      for (const id of wounded) {
        d.flags = d.flags || {};
        d.flags['ally_wounded_' + id] = true;
        if (d.party) delete d.party['ally:' + id];
        d.affection[id] = (d.affection[id] || 0) - 1;
      }
      if (w._log) w._log('重伤撤离：' + wounded.map(id => this._charDisplayName(id)).join('、') + '。回据点后还能见到她们。', 'y');
    }
    if (dead.length) {
      d.partyRoster = (d.partyRoster || []).filter(id => !dead.includes(id));
      for (const id of dead) {
        if (d.partyGear) delete d.partyGear[id];
        if (d.party) delete d.party['ally:' + id];
        d.flags = d.flags || {};
        d.flags['ally_dead_' + id] = true;
        if (this._betrayedByPlayer) d.flags['ally_betrayed_' + id] = true;
        // 阵亡者名下的仓库物品转回公共/队长，避免仓库里留着“死人的枪”却永远拿不到。
        for (const it of (this.asakaInventory ? this.asakaInventory.items.values() : [])) {
          if (it && it.belongsTo === id) it.belongsTo = 'captain';
        }
      }
      if (w._log) w._log('阵亡：' + dead.map(id => this._charDisplayName(id)).join('、') + '。不会再回到队伍。', 'r');
    }
    this.asakaSave.save();
    this._syncAsakaInventory();
    return dead;
  }

  _awardSkillExp(stats, success){
    if (!this.asakaSave) return;
    const d = this.asakaSave.data;
    if (!d.home || !d.home.purchased) return;
    if (!this.engine.profile.get('skills.enabled', true)) return;
    const roster = d.partyRoster || [];
    if (!roster.length) return;
    const xp = Math.max(1, Math.round((stats.kills || 0) * 2 + (success ? 6 : 2) + (stats.time || 0) / 90));
    d.attributes = d.attributes || {};
    for (const id of roster) {
      const attr = d.attributes[id] || (d.attributes[id] = { aselevel: 1, skillExp: 0, compatibility: d.compatibility[id] || 0 });
      attr.skillExp = (attr.skillExp || 0) + xp;
      // 技能经验只做小幅成长：每 100 点提升一个小级，不滚雪球。
      const lv = 1 + Math.floor(attr.skillExp / 100);
      if (lv > (attr.skillLevel || 1)) {
        attr.skillLevel = lv;
        if (this.world && this.world._log) this.world._log(this._charDisplayName(id) + ' 的技能熟练度提升（Lv.' + lv + '）', 'p');
      }
      // 好感只做战后小幅回温，给用户看到的仍是定性。
      d.affection[id] = (d.affection[id] || 0) + (success ? 1 : 0);
    }
    this.asakaSave.save();
  }

  _charDisplayName(id){
    const c = this.engine.content.get('characters', id);
    return c ? this.engine.i18n.t(c.name) : id;
  }

  _postBattleDebrief(success, stats){
    const name = (this.asakaSave && this.asakaSave.data.partyRoster && this.asakaSave.data.partyRoster[0]) || null;
    const _dead = (this._lastDeadAllies || []).map(id => this._charDisplayName(id)).join('、');
    const _deadText = _dead ? '\n\n阵亡：' + _dead + '。名字已经从队伍名册上划掉，不会再回来。' : '';
    if (!name) return (success ? '你回到了据点。大厅里只有你自己的脚步声。' : '你回到了据点。没有人说话。') + _deadText;
    const who = this._charDisplayName(name);
    let base;
    if (success) {
      base = who + '把装备放下，先检查了你的伤。\n“回来了就好。下一次别把后背交给无人机。”';
    } else {
      base = who + '在门口等你。看到你活着回来，她没有先问战利品。\n“先坐下。剩下的待会儿再说。”';
    }
    const dead = this._lastDeadAllies || [];
    if (dead.length) {
      base += '\n\n阵亡：' + dead.map(id => this._charDisplayName(id)).join('、') + '。名字已经从队伍名册上划掉，不会再回来。';
    }
    return base;
  }

  // 开主模式新档：只重置主模式进度，Straight 的仓库/设置不受影响。
  async startAsakaNewGame(profileId, opts = {}){
    if (!this.asakaSave) this.asakaSave = new AsakaSave();
    this.asakaSave.suspend = false;
    this.asakaSave.newGame();
    const pid = profileId || this.engine.profile.currentProfileId || 'tactical';
    // ★ 游戏性设置在新档开始时定格：4 个预设只是模板，custom 允许玩家自己勾。
    try {
      if (pid === 'custom') {
        // 自定义模板 = 玩家在开局设置页调好的当前值，不再回落到战术模板。
        for (const [k, v] of Object.entries(opts.overrides || {})) this.engine.profile.set(k, v);
        this.engine.profile.custom = true;
      } else if (this.engine.profile.has(pid)) {
        this.engine.profile.setProfile(pid);
      }
    } catch (e) { console.warn('[NewGame] 设定应用失败', e); }
    this.asakaSave.data.profileLocked = pid;
    // 顺序很重要：先把开局页选定的设置写进本模式快照，再套回运行时，
    // 最后才定格 lockedGameplay，三处必须完全一致。
    this.settingsContext = 'asaka';
    this._persistActiveSettings();
    this._applyModeSettings('asaka');
    this.asakaSave.data.lockedGameplay = this._snapshotGameplay();
    this.asakaSave.save();
    // 新主模式存档 = 新的主模式库存；不碰 Straight 仓库。
    this.asakaSave.data.inventory = null;
    this.asakaSave.data.party = {};
    this.asakaSave.data.partyGear = { kate: { main: 'sr762', side: 'p9' }, lingna: { main: 'ar556', side: 'smg45' } };
    this.asakaSave.data.flow = { stage: 'intro', location: 'city' };
    this.asakaSave.save();
    this.asakaInventory = new Inventory(this.engine.content);
    this._equipNewGameStarterKit(this.asakaInventory);
    this.asakaSave.data.credits = 4200;
    this.asakaSave.data.assee = 120;
    // 初始装备先序列化进存档，再写 prologue_start 关键帧，保证回档不会空手。
    this._syncAsakaInventory();
    this.asakaSave.save();
    this.asakaSave.autosave('prologue_start', {
      chapter: 'asaka.monologue',
      label: '序章 · 沙尘里的第一间房',
    });
    this._setActiveInventory('asaka');
    if (this.bagUI && this.bagUI.open) { try { this.bagUI.close(); } catch (_) {} }
    this._newGameSetupOpen = false;
    this.menuState.mode = 'asaka';
    this.menuState.map = 'asaka_city';
    this.menuState.char = 'captain';
    this.menuState.peaceful = true;
    this.menuState.matchAllies = false;
    this._deploymentPlan = null;
    this._fieldSpawnOverride = Object.assign({}, ASAKA_SITES.spawn);
    this._showScreen('game');
    await this.startMatch('field');
    this.refreshFieldObjective();
    // 开场独白：等加载遮罩收起后再播，避免台词被加载条挡住。
    setTimeout(() => {
      if (!this.world || this.world.mapId !== 'asaka_city') return;
      if (this.asakaSave.hasSeenStory('asaka.monologue')) return;
      this.playFieldStory('asaka.monologue', true);
    }, 650);
  }

  // ★ 背叛结算：结算/退出/读档时调用。幸存者永久离队，死者的名字保留在阵亡记录里。
  _applyBetrayalOutcome(){
    const d = this.asakaSave && this.asakaSave.data;
    if (!d || !d.betrayal || d.betrayal.applied) return [];
    const ids = Array.isArray(d.betrayal.allies) ? d.betrayal.allies : [];
    const left = [];
    d.flags = d.flags || {};
    d.partyRoster = Array.isArray(d.partyRoster) ? d.partyRoster : [];
    for (const id of ids) {
      if (!id) continue;
      d.flags['ally_betrayed_' + id] = true;
      d.flags['ally_left_' + id] = true;
      if (d.partyRoster.includes(id)) { d.partyRoster = d.partyRoster.filter(x => x !== id); left.push(id); }
      if (d.partyGear) delete d.partyGear[id];
      if (d.party) delete d.party['ally:' + id];
      d.affection[id] = -18;
    }
    d.betrayal.applied = true;
    this.asakaSave.save({ force: true });
    if (left.length && this.world && this.world._log) {
      this.world._log('已离队：' + left.map(id => this._charDisplayName(id)).join('、') + '。她们不会再回来。', 'r');
    }
    return left;
  }

  // ★ 存档自检：把“剧情演到一半/旧版本写坏”的进度掰回一个能继续玩的状态。
  //   原则：只依据已看过的章节（storySeen）与住所/任务事实，不猜“应该入队”。
  _repairSaveIntegrity(){
    const save = this.asakaSave;
    if (!save || !save.data) return false;
    const d = save.data;
    d.flags = d.flags || {};
    d.affection = d.affection || {};
    d.partyRoster = Array.isArray(d.partyRoster) ? d.partyRoster : [];
    d.partyGear = d.partyGear || {};
    d.missions = d.missions && typeof d.missions === 'object' ? d.missions : { current: null, active: {}, done: {} };
    d.missions.active = d.missions.active || {};
    d.missions.done = d.missions.done || {};
    d.flow = d.flow && typeof d.flow === 'object' ? d.flow : { stage: 'intro', location: 'city' };
    const seen = (id) => save.hasSeenStory(id);
    const dead = (id) => !!(d.flags['ally_dead_' + id] || d.flags['ally_left_' + id] || d.flags['ally_betrayed_' + id]);
    const meetDone = seen('asaka.meet');
    const monoDone = seen('asaka.monologue') || seen('asaka.opening');
    const purchaseDone = seen('asaka.purchase') || !!(d.home && d.home.purchased);
    const firstNightDone = seen('asaka.firstnight');
    let changed = false;
    const touch = () => { changed = true; };

    // ---- 0. 旧档的“主线必需角色永久阵亡”：共通线未结束前救回 ----
    //   旧版本没有“重伤撤离”保护，凯特/玲娜可能已被标记 dead；那会让主线永远卡在
    //   requires.party。只救回非背叛、非主动离队的；背叛者仍然永久出队。
    if (!d.flags.common_route_done) {
      for (const id of ['kate', 'lingna']) {
        if (!d.flags['ally_dead_' + id]) continue;
        if (d.flags['ally_betrayed_' + id] || d.flags['ally_left_' + id]) continue;
        delete d.flags['ally_dead_' + id];
        d.flags['ally_wounded_' + id] = true;
        if (!d.partyRoster.includes(id)) d.partyRoster.push(id);
        if (!d.partyGear[id]) {
          const c = this.engine.content.get('characters', id);
          if (c) d.partyGear[id] = { main: c.weapon || null, side: c.sidearm || null };
        }
        if (d.party) delete d.party['ally:' + id];
        if (d.affection[id] === undefined) d.affection[id] = 0;
        touch();
      }
    }

    // ---- 1. 接头尚未完成：清掉半截入队与“第二节”任务 ----
    if (!meetDone) {
      for (const id of ['kate', 'lingna']) {
        if (d.partyRoster.includes(id) && !dead(id)) {
          d.partyRoster = d.partyRoster.filter(x => x !== id);
          touch();
        }
      }
      for (const k of ['recruited_kate', 'recruited_lingna', 'opening_meet_done']) {
        if (d.flags[k]) { delete d.flags[k]; touch(); }
      }
      if (d.missions.active.opening_home) { delete d.missions.active.opening_home; touch(); }
      if (d.missions.active.first_deployment) { delete d.missions.active.first_deployment; touch(); }
      if (d.missions.done.opening_meet) { delete d.missions.done.opening_meet; touch(); }
      if (monoDone && !d.missions.active.opening_meet) {
        d.missions.active.opening_meet = { stage: 0, startedAt: Date.now() };
        d.missions.current = 'opening_meet';
        touch();
      }
      if (d.flow.stage !== 'intro' && monoDone) { d.flow.stage = 'to_meet'; touch(); }
    } else {
      // ---- 2. 接头已完成：补回队伍、把第二节任务挂上 ----
      for (const id of ['kate', 'lingna']) {
        if (!dead(id) && !d.partyRoster.includes(id)) {
          d.partyRoster.push(id);
          if (d.affection[id] === undefined) d.affection[id] = 0;
          touch();
        }
      }
      if (d.missions.active.opening_meet) { delete d.missions.active.opening_meet; touch(); }
      if (!d.missions.done.opening_meet) {
        d.missions.done.opening_meet = { at: Date.now(), stage: 0 };
        touch();
      }
      if (!purchaseDone) {
        if (d.flow.stage !== 'to_office') { d.flow.stage = 'to_office'; touch(); }
        // 旧档可能把 opening_home 误标完成（或半截写进 done）：回到进行中，允许继续买房。
        if (d.missions.done.opening_home) { delete d.missions.done.opening_home; touch(); }
        if (!d.missions.active.opening_home && !d.missions.done.opening_home) {
          d.missions.active.opening_home = { stage: 0, startedAt: Date.now() };
          if (!d.missions.current || d.missions.current === 'opening_meet') d.missions.current = 'opening_home';
          touch();
        }
        // 房子没买之前，第一次出战任务不应存在。
        if (d.missions.active.first_deployment) { delete d.missions.active.first_deployment; touch(); }
      } else {
        // ---- 3. 房子已买：补“第一晚”，再进自由阶段 ----
        // 章节已看完但 home 数据被旧快照吃掉：补回房契，否则会 free 却没房子。
        if (seen('asaka.purchase') && !(d.home && d.home.purchased)) {
          d.home = Object.assign({ purchased: true, price: 2800, node: 'base_purchased' }, d.home || {});
          d.home.purchased = true;
          touch();
        }
        if (!seen('asaka.purchase')) { save.data.storySeen['asaka.purchase'] = true; touch(); }
        if (!firstNightDone) {
          // ★ 买完房只是“拿到钥匙”，任务还没结束：把 opening_home 停在第 4 阶段
          //   “走到住所门口，进门”，第一晚演完才 complete 并开第一次出战。
          if (d.missions.done.opening_home) { delete d.missions.done.opening_home; touch(); }
          const inst = d.missions.active.opening_home || (d.missions.active.opening_home = { stage: 3, startedAt: Date.now() });
          if ((inst.stage || 0) < 3) { inst.stage = 3; touch(); }
          if (d.missions.current !== 'opening_home') {
            d.missions.current = 'opening_home';
            touch();
          }
          if (d.missions.active.first_deployment) { delete d.missions.active.first_deployment; touch(); }
          if (d.flow.stage !== 'to_home' && d.flow.stage !== 'free' && d.flow.stage !== 'deploy') {
            d.flow.stage = 'to_home'; touch();
          }
        } else {
          if (d.missions.active.opening_home) { delete d.missions.active.opening_home; touch(); }
          if (!d.missions.done.opening_home) { d.missions.done.opening_home = { at: Date.now(), stage: 3 }; touch(); }
          if (d.flow.stage !== 'free' && d.flow.stage !== 'deploy') { d.flow.stage = 'free'; touch(); }
        }
      }
    }

    // ---- 4. 背叛/永久离队：结算一次，之后不随读档复活 ----
    if (d.betrayal && !d.betrayal.applied) {
      this._applyBetrayalOutcome(true);
      changed = true;
    }

    // ---- 5. 队伍里已经死亡/离队的人不再占名册 ----
    const beforeLen = d.partyRoster.length;
    d.partyRoster = d.partyRoster.filter(id => !dead(id));
    if (d.partyRoster.length !== beforeLen) touch();

    if (changed) save.save({ force: true });
    return changed;
  }

  async continueAsaka(opts = {}){
    if (!this.asakaSave || !this.asakaSave.hasSave()) {
      alert('这城里还没有你的落脚处。');
      return;
    }
    // ★ 剧情事务：上次退出时章节没演完 → 先整份回滚到“章节开始前”，
    //   读完档后再从本章开头重播。这样不会留下“队友已入队、剧情却没看完”的半截档。
    let _resumeStory = null;
    if (opts && opts.nodeId && this.asakaSave.restoreKeyframe) {
      // 计划树明确回滚到某个关键节点：关键帧优先，放弃未完成的剧情事务。
      this.asakaSave.data.pendingStory = null;
      this.asakaSave.suspend = false;
      this.asakaSave.restoreKeyframe(opts.nodeId);
    } else if (this.asakaSave.hasPendingStory()) {
      const rb = this.asakaSave.rollbackStory();
      if (rb && rb.chapter) _resumeStory = rb;
    }
    // ★ 普通“继续游戏”直接使用当前存档数据，不再 restoreLatest。
    //   旧版把 latest 快照覆盖回 data；一旦 latest 是队友入队前/任务推进前的旧快照，
    //   就会出现“任务回到检查站、队友消失、位置回原点”。当前 data 才是最新写入。
    const _latest = this.asakaSave.getLatest && this.asakaSave.getLatest();
    this._continueSource = _latest && Date.parse(_latest.at || '') > (this.asakaSave.data.updatedAt || 0)
      ? 'latest' : 'current';
    this._loadAsakaInventoryFromSave();
    this.asakaSave.suspend = false;
    this._setActiveInventory('asaka');
    this.settingsContext = 'asaka';
    this._applyModeSettings('asaka');
    this._enforceGameplayLock();
    this._persistActiveSettings();
    // ★ 旧存档没有 lockedGameplay：第一次读档时就地定格当前游戏性设置，之后同样不能再改。
    if (this.asakaSave.hasSave() && !this.asakaSave.data.lockedGameplay) {
      this.asakaSave.data.lockedGameplay = this._snapshotGameplay();
      this.asakaSave.save();
    }
    const d = this.asakaSave.data;
    // ★ 旧档/旧版半截剧情修复：在补队伍、推阶段之前先把不一致的状态掰正。
    try { this._repairSaveIntegrity(); } catch (e) { console.warn('[Asaka] 存档自检失败', e); }
    // ★ 修复旧快照/旧版本丢失的队伍：flags 已经写明入队，但 roster 被旧 latest 覆盖时补回来。
    d.flags = d.flags || {};
    d.affection = d.affection || {};
    d.partyRoster = Array.isArray(d.partyRoster) ? d.partyRoster : [];
    d.partyGear = d.partyGear || {};
    const _recruits = [];
    const _deadFlag = (id) => !!(d.flags['ally_dead_' + id] || d.flags['ally_left_' + id] || d.flags['ally_betrayed_' + id]);
    const _met = this.asakaSave.hasSeenStory('asaka.meet');
    // ★ partyGear 只是“他们的配装表”，新档一开始就有，不能当成入队凭据。
    //   旧版拿 partyGear 推断入队，导致第一次续档就凭空多出凯特/玲娜。
    const _kateKnown = !!(d.flags.recruited_kate && _met) || _met;
    const _lingnaKnown = !!(d.flags.recruited_lingna && _met) || _met;
    if (!_deadFlag('kate') && _kateKnown && !d.partyRoster.includes('kate')) _recruits.push('kate');
    if (!_deadFlag('lingna') && _lingnaKnown && !d.partyRoster.includes('lingna')) _recruits.push('lingna');
    if (!_deadFlag('buwen') && d.flags.recruited_buwen && !d.partyRoster.includes('buwen')) _recruits.push('buwen');
    for (const id of _recruits) {
      d.partyRoster.push(id);
      if (!d.partyGear[id]) {
        const c = this.engine.content.get('characters', id);
        if (c) d.partyGear[id] = { main: c.weapon || null, side: c.sidearm || null };
      }
      if (d.affection[id] === undefined) d.affection[id] = 0;
    }
    if (_recruits.length) this.asakaSave.save({ force: true });
    const _seenMono = this.asakaSave.hasSeenStory('asaka.monologue') || this.asakaSave.hasSeenStory('asaka.opening');
    const _progressed = !!(d.home && d.home.purchased) || (d.partyRoster || []).length > 0 || _seenMono;
    // ★ 阶段修复：旧 latest 可能把 flow 拉回 to_meet，但 flags/任务已经推进。
    if (d.flow && d.flow.stage === 'to_meet'
        && (d.flags.opening_meet_done || (d.partyRoster || []).length >= 2)) {
      d.flow.stage = 'to_office';
    }
    if (d.home && d.home.purchased && d.flow && (d.flow.stage === 'to_office' || d.flow.stage === 'to_meet')) {
      d.flow.stage = d.flags.opening_done ? 'free' : 'to_home';
    }
    // flow 缺失，或旧档被 _read 补成了 intro 但其实已经推进过：都按存档事实重新推断。
    if (!d.flow || !d.flow.stage || (d.flow.stage === 'intro' && _progressed)) {
      let stage = 'intro';
      if (d.home && d.home.purchased) stage = 'free';
      else if (!_seenMono) stage = 'intro';
      else if ((d.partyRoster || []).length >= 2) stage = 'to_office';
      else stage = 'to_meet';
      d.flow = { stage, location: stage === 'free' ? 'home' : 'city' };
      this.asakaSave.save();
    }
    const stage = d.flow.stage;
    const homeOwned = !!(d.home && d.home.purchased);
    let loc = 'asaka_city';
    let spawn = null;
    const anchor = d.flow && d.flow.anchor;
    const _cityRooms = CITY_ROOMS;
    if (stage === 'free' || stage === 'deploy') {
      // 据点已经内嵌在城市地图里：读档直接进住所房间，不重开小地图。
      if (homeOwned) {
        const hr = _cityRooms.asaka_home;
        spawn = { x: hr.x, z: hr.z + hr.d / 2 - 2.2, angle: 0 };
      }
    } else if (anchor && anchor.mapId && _cityRooms[anchor.mapId]) {
      // 旧存档锚点是室内小地图：映射成城市里对应房间的门内坐标。
      const hr = _cityRooms[anchor.mapId];
      spawn = { x: hr.x, z: hr.z + hr.d / 2 - 2.2, angle: 0 };
    } else if (anchor && anchor.mapId === 'asaka_city') {
      spawn = { x: anchor.x, z: anchor.z, angle: anchor.angle || 0 };
    } else {
      spawn = this._citySpawnForStage(stage);
    }
    await this.enterAsakaLocation(loc, { stage, spawn });
    // 读档后校正“当前主线”，避免任务栏还指着上一个检查站。
    try { if (this.world && this.world.missions) this.world.missions.reconcileCurrent(); } catch (_) {}
    // 读档时如果独白还没播完，要接着播，否则 stage 会永远停在 intro。
    if (stage === 'intro' && !this.asakaSave.hasSeenStory('asaka.monologue') && !this.asakaSave.hasSeenStory('asaka.opening')) {
      setTimeout(() => {
        if (!this.world || this.world.mapId !== 'asaka_city') return;
        this.playFieldStory('asaka.monologue');
      }, 600);
    }
    // 继续游戏时补齐任务：只补“还没开始也没完成”的那一条。
    if (stage === 'to_meet') this.startMissionIfMissing('opening_meet');
    if (stage === 'to_office') this.startMissionIfMissing('opening_home');
    if (stage === 'free') {
      this.startMissionIfMissing('first_deployment');
      const fl = d.flags || {};
      if (fl.factory_lead && !fl.factory_done) this.startMissionIfMissing('factory_job');
      if (fl.bank_lead && !fl.bank_met) this.startMissionIfMissing('bank_job');
      if (fl.buwen_lead && !fl.buwen_done) this.startMissionIfMissing('buwen_job');
      if (fl.krona_lead && !fl.krona_done) this.startMissionIfMissing('krona_job');
      if (fl.before_sandcity_ready && !fl.before_sandcity_done) this.startMissionIfMissing('before_sandcity');
    }
    if (!this.world) return;
    // ★ 上次剧情没演完：读档并回滚后，从本章开头自动续播。
    //   延后一拍等加载遮罩收起；如果同一现场已经自动触发了本章，则不叠第二段。
    if (_resumeStory) {
      const _rb = _resumeStory;
      setTimeout(() => {
        if (!this.world || this.world._storyPlaying) return;
        if (this.story && this.story.isPlaying()) return;
        this.playFieldStory(_rb.chapter, true);
        if (this.world._hint) this.world._hint('上次的话还没说完。', 'p');
      }, 1100);
    }
    // ★ 上次是阵亡：读档后给一句明确反馈，并提醒可以在终端回看战斗记录。
    const _lr = this.asakaSave.data.lastReport;
    if (_lr && !_lr.seen) {
      _lr.seen = true;
      this.asakaSave.save();
      if (this.world._hint) {
        this.world._hint(_lr.success ? '上次行动结束了。战斗记录可在据点终端回看。'
          : '上次行动失败：' + (_lr.killer ? ('阵亡于 ' + _lr.killer) : '没能活着回来') + '。战斗记录可在据点终端回看。', 'y');
      }
    }
    const auto = this.asakaSave.getAutosave();
    if (auto) this.world._log('回到了上一次停下的地方：' + ((getPlanNode(auto.nodeId) || {}).label || auto.nodeId), 'p');
  }

  // 只在任务既没开始也没完成时启动；避免读档把已完成任务重新挂上。
  startMissionIfMissing(id){
    const d = this.asakaSave && this.asakaSave.data;
    if (!d) return false;
    d.missions = d.missions || { current: null, active: {}, done: {} };
    if (d.missions.done && d.missions.done[id]) return false;
    if (d.missions.active && d.missions.active[id]) return false;
    return this.startMission(id);
  }

  // 主模式章节开始：同步运行时，并开启“剧情事务”。
  // ★ 事务 = 章节开始前的完整快照 + suspend 写盘。演出中途被杀进程/退出，
  //   读档会先回滚这份快照再重播本章，绝不会留下半入队、半任务的状态。
  onStoryStart(chapter){
    if (!chapter || !this.asakaSave) return;
    this._syncAsakaInventory();
    this._syncAsakaParty();
    const loc = this.world && this.world.mapId ? this.world.mapId : null;
    this.asakaSave.beginStory(chapter.id, { location: loc, stage: this._fieldStage() });
    // ★ 3D 剧情先“摆镜头”：把本章说话的人和队友放到玩家正面，而不是背后/墙后。
    try { this._stageStoryCast(chapter); } catch (e) { console.warn('[Story] 摆位失败', e); }
    try { this._gatherPartyForStory(); } catch (e) { console.warn('[Story] 聚拢队友失败', e); }
  }

  // ★ 剧情摆位：玩家不动，但先把本章相关的 NPC 摆到正面 2.4m，
  //   队友摆在左右前侧；镜头/身体朝向一起转过去。这样第一人称也能看到表情/动作。
  _stageStoryCast(chapter){
    const w = this.world;
    const p = w && w.player;
    if (!w || !p || !p.body || !w.peaceful) return;
    const id = chapter && chapter.id;
    const field = w.field;
    const roomId = id === 'asaka.purchase' ? 'asaka_office'
      : (id === 'asaka.firstnight' ? 'asaka_home'
        : (id === 'asaka.yukino_route' ? 'asaka_bank' : null));
    const room = roomId && field && field.getRoom ? field.getRoom(roomId) : null;
    let yaw = Number.isFinite(p.angle) ? p.angle : 0;
    if (room) {
      // 关键章节固定在房间南侧、面朝屋内；不再用旧室内小地图的 0,7.0 坐标。
      p.body.position.x = room.x;
      p.body.position.z = room.z + room.d / 2 - 3.2;
      yaw = 0;
    } else if (id === 'asaka.bank' && field && field.currentRoom === 'asaka_bank') {
      const br = field.getRoom('asaka_bank');
      p.body.position.x = br.x; p.body.position.z = br.z + 2.5; yaw = 0;
    }
    p.body.velocity.x = 0; p.body.velocity.z = 0; p.body.wake();
    p.angle = yaw;
    const ctl = w.engine && w.engine.cameraCtl;
    if (ctl) {
      ctl.yaw = yaw;
      ctl.pitch = -0.03;
      const footY = p.body.position.y - (p.body.halfH || 0.9);
      ctl.follow(p.body.position.x, footY + (p.camHeight || 1.55), p.body.position.z);
    }
    const fx = Math.sin(yaw), fz = -Math.cos(yaw);
    const rx = Math.cos(yaw), rz = Math.sin(yaw);
    const placeStatic = (n, x, z) => {
      if (!n || !n.group) return;
      n.x = x; n.z = z;
      n.group.position.set(x, 0, z);
      n.group.rotation.y = Math.atan2(p.body.position.z - z, p.body.position.x - x);
    };
    const placeEntity = (e, x, z) => {
      if (!e || !e.body) return;
      e.body.position.x = x; e.body.position.z = z;
      e.body.velocity.x = 0; e.body.velocity.z = 0;
      e.body.wake();
      e.home = { x, z };
      e.angle = Math.atan2(p.body.position.z - z, p.body.position.x - x);
      e.state = 'idle';
    };
    // 指定 NPC：买房=办事员，雪乃线=雪乃；它们是可被杀死/可站位的真实实体。
    let ent = null;
    if (field && id === 'asaka.purchase') {
      ent = field.ensureRoomNpc && field.ensureRoomNpc('asaka_office', '办事员', { pos: { x: p.body.position.x, z: p.body.position.z - 2.4 }, color: 0x55514a, angle: Math.PI / 2 });
    } else if (field && id === 'asaka.yukino_route') {
      ent = field.ensureRoomNpc && field.ensureRoomNpc('asaka_bank', '二里缘雪乃', { pos: { x: p.body.position.x, z: p.body.position.z - 2.4 }, color: 0x4a5a6a, angle: Math.PI / 2 });
    } else if (field && id === 'asaka.bank') {
      ent = field.ensureRoomNpc && field.ensureRoomNpc('asaka_bank', '二里缘雪乃', { pos: { x: p.body.position.x, z: p.body.position.z - 2.4 }, color: 0x4a5a6a, angle: Math.PI / 2 });
    }
    if (ent) {
      let nx = p.body.position.x + fx * 2.4;
      let nz = p.body.position.z + fz * 2.4;
      if (w._pointBlocked(nx, 1.2, nz, 0.35)) { nx = p.body.position.x + fx * 1.8; nz = p.body.position.z + fz * 1.8; }
      placeEntity(ent, nx, nz);
    }
    if (field && Array.isArray(field.npcs) && id === 'asaka.meet') {
      const kate = field.npcs.find(n => n.charId === 'kate');
      const lingna = field.npcs.find(n => n.charId === 'lingna');
      const base = p.body.position;
      if (kate) placeStatic(kate, base.x + fx * 2.1 - rx * 1.35, base.z + fz * 2.1 - rz * 1.35);
      if (lingna) placeStatic(lingna, base.x + fx * 2.1 + rx * 1.35, base.z + fz * 2.1 + rz * 1.35);
    }
    if (field && Array.isArray(field.npcs) && (id === 'asaka.buwen' || id === 'asaka.krona')) {
      const who = id === 'asaka.buwen' ? 'buwen' : 'krona';
      const npc = field.npcs.find(n => n.charId === who);
      if (npc) placeStatic(npc, p.body.position.x + fx * 2.3, p.body.position.z + fz * 2.3);
    }
  }

  // ★ 剧情开始：把真实队友实体挪到玩家正面左右，面朝玩家。
  //   他们不会在剧情里乱走（世界已暂停），但至少“一起进了这间屋子”，看得见表情。
  _gatherPartyForStory(){
    const w = this.world;
    const p = w && w.player;
    if (!w || !p || !p.body || !w.peaceful || !Array.isArray(w.allies)) return;
    const fx = Math.sin(p.angle || 0), fz = -Math.cos(p.angle || 0);
    const rx = Math.cos(p.angle || 0), rz = Math.sin(p.angle || 0);
    let i = 0;
    for (const a of w.allies) {
      if (!a || !a.alive || !a.body || a.isBetrayed) continue;
      if (a.status && typeof a.status.isDowned === 'function' && a.status.isDowned()) continue;
      const side = i % 2 ? 1 : -1;
      const row = Math.floor(i / 2);
      const fwd = 1.8 + row * 0.55;
      const lat = 1.8 + row * 0.25;
      let x = p.body.position.x + fx * fwd + rx * side * lat;
      let z = p.body.position.z + fz * fwd + rz * side * lat;
      // 落点被家具/墙挡住：退到更近的侧位；仍被挡就不硬塞。
      if (w._pointBlocked(x, 1.2, z, 0.35)) {
        x = p.body.position.x + fx * 1.15 + rx * side * 1.2;
        z = p.body.position.z + fz * 1.15 + rz * side * 1.2;
        if (w._pointBlocked(x, 1.2, z, 0.35)) continue;
      }
      a.body.position.x = x;
      a.body.position.z = z;
      a.body.velocity.x = 0;
      a.body.velocity.z = 0;
      a.body.wake();
      a.state = 'follow';
      a._petReactT = 0;
      a.angle = Math.atan2(p.body.position.z - z, p.body.position.x - x);
      i++;
    }
  }

  // 主模式章节结束：推进计划树节点、记录选择轨迹，不额外写自动存档。
  onStoryEnd(chapterId, state, endNode){
    if (!this.asakaSave) return;
    // ★ 先关闭剧情事务（清 pendingStory、恢复写盘），后面的 flags/队伍才算正式落地。
    this.asakaSave.endStory(chapterId);
    this._syncAsakaInventory();
    this._syncAsakaParty();
    this.asakaSave.markStorySeen(chapterId);
    // 兼容旧触发点 id：旧地图/旧存档可能仍引用 asaka.prologue。
    if (chapterId === 'asaka.opening') this.asakaSave.markStorySeen('asaka.prologue');
    const nextNode = (endNode && endNode.nextNode) || this.asakaSave.data.node;
    // 结局节点自己的 flags 也要写入（例如 prologue_done），不能只记选择支的 flags。
    const flags = Object.assign({}, (state && state.flags) || {}, (endNode && endNode.flags) || {});
    const affection = Object.assign({}, (state && state.affection) || {});
    if (endNode && endNode.affection) {
      for (const [k, v] of Object.entries(endNode.affection)) affection[k] = (affection[k] || 0) + Number(v || 0);
    }
    this.asakaSave.setNode(nextNode, {
      flags,
      affection,
      trail: { chapter: chapterId, choices: (state && state.choices) || [] },
    });
    // ★ 支线章节的“到过”节点：主线 nextNode 仍是 first_deployment，
    //   但计划树要把银行/布雯/黑奈契这三根枝点亮。
    const _branchNode = {
      'asaka.factory_after': 'factory',
      'asaka.bank': 'bank_job',
      'asaka.buwen': 'buwen',
      'asaka.krona': 'krona',
      'asaka.kate_route': 'kate_line',
      'asaka.lingna_route': 'lingna_line',
      'asaka.yukino_route': 'yukino',
      'asaka.buwen_route': 'buwen_line',
      'asaka.krona_route': 'krona_line',
    };
    if (_branchNode[chapterId]) {
      this.asakaSave.setNode(_branchNode[chapterId]);
    }
    // 章节已经演完，才允许把“里程碑”写成关键节点自动存档。
    // ★ 只有接头/买房/第一晚/沙城之前会写；独白结束不写（新档已经写过 prologue_start），
    //   避免序章里反复闪存档图标。
    const _milestone = {
      'asaka.meet': 'squad_formed',
      'asaka.purchase': 'base_purchased',
      'asaka.firstnight': 'base_purchased',
      'asaka.before_sandcity': 'before_sandcity',
    };
    const _chapter = getStoryChapter(chapterId);
    if (_milestone[chapterId]) {
      this.asakaSave.autosave(_milestone[chapterId], {
        chapter: chapterId,
        label: (_chapter && _chapter.title ? _chapter.title : chapterId) + ' · 完成',
      });
    }
    // 同步给本局运行时，后续任务/对话可以直接读，不必再查存档。
    if (this.world) {
      if (!this.world.asakaFlags) this.world.asakaFlags = {};
      Object.assign(this.world.asakaFlags, flags);
      if (this.world.affection && typeof this.world.affection.modify === 'function') {
        for (const [k, v] of Object.entries(affection)) {
          if (v) this.world.affection.modify(k, v);
        }
      }
      // ★ 入队后在本局直接生成队友，不用等到下一次战局。
      const roster = this.asakaSave.data.partyRoster || [];
      if (this.world.modeId === 'asaka' && roster.length) {
        this.menuState.matchAllies = true;
        this.world.matchAllies = true;
        if (this.world.peaceful && this.field && this.field.addCompanions) {
          try { this.field.addCompanions(); } catch (e) { console.warn('[Field] 同伴加入失败', e); }
        }
        const _before = (this.world.allies || []).length;
        try { this.world._spawnAllies(true); } catch (e) { console.warn('[Asaka] 队友生成失败', e); }
        const _added = (this.world.allies || []).length - _before;
        if (_added > 0) {
          this.world._log('已入队：' + roster.map(id => this._charDisplayName(id)).join('、') + '。', 'p');
          this.world._hint('身边的人多了。回据点可以看看她们的脸色。', 'y');
        }
      }
    }
    // ★ 主流程阶段只由章节 id 推进（唯一契约）：文本可以改，阶段名不要改。
    const _stageMap = {
      'asaka.monologue': 'to_meet', 'asaka.opening': 'to_meet',
      'asaka.meet': 'to_office',
      'asaka.purchase': 'to_home',
      'asaka.firstnight': 'free',
    };
    if (_stageMap[chapterId]) {
      const _loc = this.world && this.world.mapId === 'asaka_home' ? 'home' : 'city';
      this._setFieldStage(_stageMap[chapterId], _loc);
    }
    if (chapterId === 'asaka.purchase') {
      try { this.field?.syncCityDoor?.('asaka_home'); } catch (_) {}
    }
    // ★ 章节结束后校正当前主线：新任务刚 start，旧任务可能还占着 current。
    try { if (this.world && this.world.missions) this.world.missions.reconcileCurrent(); } catch (_) {}
    // 章节结束生成一份静默 latest（此时 flow/任务都已推进，快照才和当前数据一致）。
    try { this.asakaSave.saveLatest({ label: '章节结束', notify: false }); } catch (_) {}
    if (this.world && this.world._log) {
      this.world._log('剧情推进：' + (getPlanNode(nextNode)?.label || nextNode), 'p');
    }
    if (this.title) this.title._refresh();
  }

 _renderCustomSettings(){
  const expEl = document.getElementById('custom-settings-experience');
  const gameEl = document.getElementById('custom-settings-gameplay');
  if (!expEl && !gameEl) return;

  // ★ 设置分区：体验性设置只影响手感/视角/显示偏好；游戏性设置才影响
  //   信息获取、辅助强度与仿真平衡。旧版把灵敏度、HUD、调试混在一张表里。
  const options = [
    { key: 'hud.hpBar', name: '显示血条', type: 'checkbox', group: 'gameplay' },
    { key: 'hud.ammoCounter', name: '显示弹药', type: 'checkbox', group: 'gameplay' },
    { key: 'hud.statusIcons', name: '显示状态图标', type: 'checkbox', def: true, group: 'gameplay' },
    { key: 'hud.warnings', name: '屏幕警报（位置暴露/EMP/被标记）', type: 'checkbox', def: true, group: 'gameplay' },
    { key: 'hud.warnNade', name: '附近投掷物警告', type: 'checkbox', def: true, group: 'gameplay' },
    { key: 'hud.soundRadar', name: '声纹提示', type: 'checkbox', def: true, group: 'gameplay' },
    { key: 'visual.damageNumbers', name: '伤害数字', type: 'checkbox', group: 'gameplay' },
    { key: 'visual.hitMarkers', name: '命中标记', type: 'checkbox', group: 'gameplay' },
    { key: 'visual.minimap', name: '小地图', type: 'checkbox', group: 'gameplay' },
    { key: 'audio.pspaceVoice', name: 'P空间/Moments 警告语音', type: 'checkbox', def: true, group: 'gameplay' },
    { key: 'audio.enemyVoice', name: '敌兵语音（方向/距离衰减）', type: 'checkbox', def: true, group: 'gameplay' },
    { key: 'skills.enabled', name: '开启技能', type: 'checkbox', group: 'gameplay' },
    // ★ 小队完整性保护：为剧情长期陪伴服务，但必须由玩家自己选；默认关闭保持纯仿真。
    { key: 'world.squadProtect', name: '小队完整性保护', type: 'checkbox', def: false, group: 'gameplay' },
    { key: 'visual.bossMarkers', name: 'Boss 调试标记', type: 'checkbox', def: false, group: 'gameplay', dev: true },
    { key: 'world.asceDebug', name: '下一局必出 Assee 容器', type: 'checkbox', def: false, group: 'gameplay', dev: true },
    { key: 'world.devMode', name: '战局内显示 DEV 按钮', type: 'checkbox', def: false, group: 'gameplay', dev: true },
    // 体验性
    { key: 'input.adsToggle', name: '瞄准：点按切换', type: 'checkbox', def: false, group: 'experience' },
    { key: 'input.autoAdsOnFire', name: '开火自动开镜', type: 'checkbox', def: false, group: 'experience' },
    { key: 'input.autoBreathOnAds', name: '开镜自动屏息', type: 'checkbox', def: false, group: 'experience' },
    { key: 'input.breathHold', name: '启用屏息', type: 'checkbox', def: true, group: 'experience' },
    { key: 'input.sensitivity', name: '视角灵敏度', type: 'range', min: 0.5, max: 3.0, step: 0.1, group: 'experience' },
    { key: 'input.wheelSensitivity', name: '投掷轮盘灵敏度', type: 'range', min: 0.8, max: 4.0, step: 0.1, def: 2.4, group: 'experience' },
    { key: 'input.throwPower', name: '投掷力度', type: 'range', min: 0.7, max: 1.6, step: 0.05, def: 1.0, group: 'experience' }
  ];

  if (expEl) expEl.innerHTML = '';
  if (gameEl) gameEl.innerHTML = '';
  // ★ 存档已经锁定游戏性设置：这里只展示，不允许改。体验性设置不受影响。
  const _lockGameplay = this._gameplayLocked();
  if (gameEl && _lockGameplay) {
    const note = document.createElement('div');
    note.style.cssText = 'grid-column:1/-1;padding:8px 10px;border-radius:6px;border:1px solid rgba(216,170,80,.3);background:rgba(90,64,26,.2);color:#ffd98a;font-size:10px;line-height:1.6;letter-spacing:1px';
    note.textContent = '这一档的辅助方式在出发时已经定下（' + (this.asakaSave.data.profileLocked || '—') + '）。\n想换，只能重新开始；手感与画面随时可调。';
    gameEl.appendChild(note);
  }
  let devAllowed = false;
  try { devAllowed = new URLSearchParams(location.search).has('dev'); } catch (_) {}
  try { if (localStorage.getItem('LaiAsaka_AsceDebug') === '1') devAllowed = true; } catch (_) {}
  if (this.engine.profile.get('world.devMode', false)) devAllowed = true;
  for (const opt of options) {
    // 调试项只对开发者可见，普通玩家不看“调试开关”这类测试残留。
    if (opt.dev && !devAllowed) continue;
    const host = (opt.group === 'experience' ? expEl : gameEl) || gameEl || expEl;
    if (!host) continue;
    const label = document.createElement('label');
    label.style.cssText = 'display:flex;align-items:center;gap:8px;cursor:pointer;color:#cfe4f8;font-size:12px;padding:6px;background:rgba(20,32,46,.5);border-radius:6px;';

    if (opt.type === 'checkbox') {
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.dataset.key = opt.key;
      checkbox.dataset.def = opt.def ? '1' : '0';
      checkbox.style.cssText = 'width:16px;height:16px;cursor:pointer;';
      checkbox.addEventListener('change', (e) => {
        this.engine.profile.set(opt.key, e.target.checked);
        if (opt.key === 'world.devMode') {
          try { this._syncDevButton(); } catch (_) {}
        }
        if (opt.key === 'world.squadProtect' && this.world) {
          this._hint(e.target.checked ? '小队完整性保护已开启：队友致命伤将转为重伤' : '小队完整性保护已关闭：队友按正常仿真结算', 'y');
        }
      });
      label.appendChild(checkbox);
    } else if (opt.type === 'range') {
      const slider = document.createElement('input');
      slider.type = 'range';
      slider.min = opt.min;
      slider.max = opt.max;
      slider.step = opt.step;
      slider.dataset.key = opt.key;
      slider.style.cssText = 'flex:1;cursor:pointer;';
      slider.addEventListener('input', (e) => {
        const val = parseFloat(e.target.value);
        this.engine.profile.set(opt.key, val);
        if (opt.key === 'input.sensitivity') {
          this.engine.cameraCtl.sensitivity = val;
        }
        if (opt.key === 'input.wheelSensitivity') {
          this.engine.profile.set('input.wheelSensitivity', val);
        }
      });
      label.appendChild(slider);
    }

    label.appendChild(document.createTextNode(opt.name));
    if (_lockGameplay && opt.group === 'gameplay') {
      label.style.opacity = '0.55';
      label.title = '这一档的辅助方式在出发时定下';
      label.querySelectorAll('input').forEach(input => { input.disabled = true; input.style.cursor = 'not-allowed'; });
    }
    host.appendChild(label);
  }
  this._syncCustomSettingsUI();
}

  _syncCustomSettingsUI(){
  const roots = [
    document.getElementById('custom-settings-experience'),
    document.getElementById('custom-settings-gameplay'),
  ].filter(Boolean);
  if (!roots.length) return;

  for (const el of roots) el.querySelectorAll('input').forEach(input => {
    const key = input.dataset.key;
    const def = input.dataset.def === '1';
    let val = this.engine.profile.get(key, def);
    if (input.type === 'checkbox') {
      input.checked = val === true;
    } else if (input.type === 'range') {
      const rangeDef = key === 'input.wheelSensitivity' ? 2.4
        : (key === 'input.throwPower' ? 1.0 : (key === 'input.retroSens' ? 1.0 : 1.0));
      const rangeVal = this.engine.profile.get(key, rangeDef);
      input.value = (rangeVal !== false && rangeVal !== undefined) ? rangeVal : rangeDef;
      if (key === 'input.sensitivity') {
        this.engine.cameraCtl.sensitivity = parseFloat(input.value);
      }
    }
  });
}

  _toggleKeyHelp() {
    let el = document.getElementById('key-help');
    if (el) { el.remove(); return; }
    const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const keyName = (k) => ({
      ' ': '空格', shift: 'Shift', control: 'Ctrl', tab: 'Tab', insert: 'Insert',
      home: 'Home', end: 'End', '[': '[', ']': ']', '\\': '\\', escape: 'Esc',
    }[k] || String(k).toUpperCase());
    const mouseName = (m) => ({ left: '鼠标左键', right: '鼠标右键', middle: '鼠标中键' }[m] || m);
    const rows = [];
    for (const [name, cfg] of Object.entries(ACTION_MAP)) {
      if (!cfg.keys && !cfg.mouse) continue;
      const keys = (cfg.keys || []).map(keyName);
      if (cfg.mouse) keys.push(mouseName(cfg.mouse));
      const label = cfg.label || name;
      rows.push('<div style="display:flex;justify-content:space-between;gap:14px;padding:4px 8px;border-bottom:1px solid rgba(90,140,190,.16);font-size:12px;color:#cfe4f8">'
        + '<span>' + esc(label) + '</span>'
        + '<b style="color:#ffd98a;font-weight:700;letter-spacing:1px">' + esc(keys.join(' / ')) + '</b></div>');
      }
    el = document.createElement('div');
    el.id = 'key-help';
    el.style.cssText = 'position:fixed;inset:0;z-index:9998;background:rgba(3,6,12,.9);display:flex;align-items:center;justify-content:center;padding:20px;pointer-events:auto';
    el.innerHTML = '<div style="width:min(760px,94vw);max-height:82vh;overflow-y:auto;padding:16px 20px;background:rgba(10,18,30,.98);border:1px solid rgba(110,180,255,.5);border-radius:12px;box-shadow:0 10px 40px rgba(0,0,0,.7)">'
      + '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px"><h3 style="margin:0;font-size:18px;letter-spacing:6px;color:#9fd8ff">PC 键位</h3>'
      + '<span style="font-size:10px;color:#7fa0bc">F1 / 点击任意处关闭</span></div>'
      + '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:2px">' + rows.join('') + '</div>'
      + '<div style="margin-top:10px;font-size:10px;color:#7fa0bc;line-height:1.6">Alt 释放鼠标以点击 HUD · Backspace 取消当前动作 · Tab 交互最近容器/尸体/物品 · 移动端按钮与本表同源，不会出现“手机能点、PC 没键”</div>'
      + '</div>';
    el.addEventListener('click', () => el.remove());
    document.body.appendChild(el);
  }

  _setupMobileControls(isMobile) {
  let container = document.getElementById('mobile-controls');
  if (!container) {
    container = document.createElement('div');
    container.id = 'mobile-controls';
    container.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:35;display:none';
    document.getElementById('game-screen').appendChild(container);
  }

  const gameScreenEl = document.getElementById('game-screen');
  if (!isMobile) {
    container.style.display = 'none';
    gameScreenEl?.classList.remove('mobile-ui');
    return;
  }
  container.style.display = 'block';
  gameScreenEl?.classList.add('mobile-ui');
  container.innerHTML = '';
  this._mobileButtons = {};

  for (const [name, cfg] of Object.entries(ACTION_MAP)) {
    if (!cfg.mobile) continue;
    const m = cfg.mobile;
    const el = document.createElement('div');
    el.className = 'mobile-btn';
    el.dataset.actionId = name;

    let posCss = '';
    if (m.left) posCss += `left:${m.left};`;
    if (m.right) posCss += `right:${m.right};`;
    posCss += `bottom:${m.bottom};`;

    el.style.cssText = `
      position:absolute;${posCss}
      width:${m.size}px;height:${m.size}px;border-radius:50%;
      background:${m.color};border:2px solid ${m.border};
      color:#fff;display:flex;align-items:center;justify-content:center;
      pointer-events:auto;font-weight:800;font-size:${Math.max(11, m.size * 0.18)}px;
      user-select:none;-webkit-user-select:none;touch-action:none;
      box-shadow:0 4px 12px rgba(0,0,0,.4);z-index:36;
      transition:opacity .2s, transform .1s;
    `;
    el.textContent = cfg.label;
     
    const actionKey = cfg.actionId || name;

    if (m.mode === 'click') {
  el.addEventListener('pointerdown', (e) => {
    e.preventDefault(); e.stopPropagation();
    el.style.transform = 'scale(0.9)';
    setTimeout(() => { el.style.transform = 'scale(1)'; }, 100);
    if (name === 'bag') {
  if (this.story && this.story.isPlaying()) return;
  if (this.bagUI) this.bagUI.toggle();
} else if (name === 'search' || name === 'interact') {
  if (this.world) this.world._interactNearest();
} else if (name === 'switchWeapon') {
  if (this.world) this.world._switchWeapon();
} else if (name === 'fireMode') {
  if (this.world) this.world._cycleFireMode();
} else if (name === 'sideSight') {
  if (this.world) this.world._toggleSideSight();
} else if (name === 'holdBreath') {
  const p = this.world && this.world.player;
  if (p) p._breathToggle = !p._breathToggle;
} else if (name === 'skill1') {
  if (this.world) this.world._useSkill(0);
} else if (name === 'skill2') {
  if (this.world) this.world._useSkill(1);
} else if (name === 'throwWheel') {
  if (this.world) this.world._toggleNadeWheel();
} else if (name === 'medWheel') {
  if (this.world) this.world._toggleMedWheel();
} else if (name === 'tailStrike') {
  if (this.world) this.world._tailStrike(this.world.player);
} else if (name === 'allyCare') {
  if (this.world) this.world._toggleAllyCare();
} else if (name === 'prone') {
  const pl = this.world && this.world.player;
  if (pl) { pl.prone = !pl.prone; if (pl.prone) pl.isCrouching = false; }
} else if (name === 'exoVisor') {
  if (this.world) this.world._toggleExoVisor();
} else if (name === 'throw') {
  if (this.world) this.world._quickThrow(this.world.player);
} else if (name === 'droneControl') {
  if (this.world) this.world._toggleDroneControl();
} else if (name === 'laserToggle') {
  if (this.world) this.world._toggleWeaponDevice('laser');
} else if (name === 'lightToggle') {
  if (this.world) this.world._toggleWeaponDevice('light');
} else if (name === 'exoAuto') {
  if (this.world) this.world._toggleExoAutoFire();
} else if (name === 'inspectWeapon') {
  if (this.world) this.world._startWeaponInspect();
} else if (name === 'exoJet') {
  if (this.world && this.world.player) this.world._exoJet(this.world.player);
}
  });
} else {
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault(); e.stopPropagation();
        this.engine.input.setActionState(actionKey, true);
        el.style.transform = 'scale(0.9)';
        if (m.rotate) {
          el._dragPointerId = e.pointerId;
          el._lastX = e.clientX;
          el._lastY = e.clientY;
          try { el.setPointerCapture(e.pointerId); } catch (_) {}
        }
      });
      if (m.rotate) {
  el.addEventListener('pointermove', (e) => {
    if (el._dragPointerId !== e.pointerId) return;
    const dx = e.clientX - el._lastX;
    const dy = e.clientY - el._lastY;
    el._lastX = e.clientX;
    el._lastY = e.clientY;
    if (Math.abs(dx) + Math.abs(dy) > 0.5) {
      this.engine.cameraCtl.rotate(dx * 1.5, dy * 1.5);
    }
  });
}
      const release = (e) => {
  e.preventDefault(); e.stopPropagation();
  this.engine.input.setActionState(actionKey, false);
  el.style.transform = 'scale(1)';
  if (m.rotate) el._dragPointerId = null;
};
el.addEventListener('pointerup', release);
el.addEventListener('pointercancel', release);
// ★ 移除 pointerleave 的强制释放，防止按住战术按钮时手指滑出导致动作断断续续
// 如果手指按住后滑出，直到抬起（pointerup）才会取消动作
    }

    this._mobileButtons[name] = el;
    container.appendChild(el);
  }

  // 如果战局已存在，立刻把技能按钮刷成真实技能名（避免首帧出现“技能1/技能2”）
  if (this.world) this.world._updateMobileButtons();
  else {
    if (this._mobileButtons.skill1) this._mobileButtons.skill1.textContent = '✦';
    if (this._mobileButtons.skill2) this._mobileButtons.skill2.textContent = '✦';
    if (this._mobileButtons.droneControl) this._mobileButtons.droneControl.style.display = 'none';
  }
}
 
}
