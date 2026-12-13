/* ============================================================
   LaiAsaka Engine · 战斗公式与体质常数（从 game.js 拆出）
   ------------------------------------------------------------
   职责：只放纯数据/冻结常量，不放任何运行时逻辑。
     · COMBAT：伤害/护甲/撤离时间等公式常数；
     · FIST_DEF：空手兜底武器；
     · NEGATIVE_EFFECT_IDS：负面状态白名单；
     · PART_MAX_HP / WOUND_*：部位耐久与伤口档位。
   依赖约定：game.js、hud.js、ai.js 都可以 import；本文件不 import 任何模块。
   ============================================================ */

/* ============================================================
   [0] 战斗公式常数
   ============================================================ */
export const COMBAT = Object.freeze({  PSI: 0.00335791,
  T_EFF: 0.5,
  BODY_COEFF_HUMAN: 34,
  BODY_COEFF_PRAZER: 48,
  HEAD_MULT: 2.0,
  // 1 点护具耐久对应的“被护具吸收的能量”。40J/点 → 100 耐久约吸收 4kJ，
  // 约相当于 Level IV 插板承受 2~3 发 5.56 的吸能量级。
  ARMOR_J_PER_DUR: 40,
  RANGE_DECAY: 0.25,
  RANGE_DECAY_REALISTIC: 0.50,
  MELEE_RANGE: 3,
  MELEE_DAMAGE: 60,
  COUPLING_REGEN_IDLE: 4.0,
  COUPLING_REGEN_LONG: 2.0,
  COUPLING_REGEN_DELAY: 1.0,
  COUPLING_LONG_THRESHOLD: 10.0,
  PROTECT_DRAIN: { L1: 0.4, L2: 1, L3: 1.75 },
  PROTECT_ABSORB: { L1_MELEE: 1.0, L2_BALLISTIC: 0.86, L3_BALLISTIC: 0.93 },
  EXTRACT_TIME: 8,
  SEARCH_TIME: 2.5,
  SEARCH_RADIUS: 3.5,
  EXTRACT_RADIUS: 4.5,
});

/* ============================================================
   [0.4] 空手拳击定义
   ------------------------------------------------------------
   玩家没有装备任何武器时的兜底"武器"。不占背包槽位，
   由 player.fist 常驻持有。
   ============================================================ */
export const NEGATIVE_EFFECT_IDS = new Set([
  'bleeding', 'pain', 'burning', 'burnShock', 'hypovolemia', 'fracture',
  'stun', 'blind', 'dazzle', 'suppressed', 'emp_disrupted', 'emp_silence',
  'fiber_acute', 'fiber_chronic', 'tinnitus', 'deafened', 'flashback',
  'hate_backlash', 'hypoxia', 'suffocation',
]);

export const FIST_DEF = Object.freeze({  name: 'content.melee.fist.name',
  desc: 'content.melee.fist.desc',
  damage: 80,
  range: 1.5,
  cooldown: 0.5,
  melee: true,
  isFist: true,
});

// 部位承受极限（单位：焦耳 J）。代表该部位肌肉骨骼被彻底摧毁的阈值。
export const PART_MAX_HP = {
  head: 90,     // 头部：9mm/5.56 命中仍致命；空手重拳(80J)不会一拳打死戴盔目标
  thorax: 800,  // 胸部核心：5.56(1700J)一枪打穿，9mm(500J)两枪死
  abdomen: 600, // 腹部：内脏较多
  larm: 400,    // 手臂：骨骼+肌肉
  legs: 500,    // 腿部：更粗壮
  // ★ Prazer 特有器官：覆耳羽和兽尾是独立命中区，不是“头部/躯干”的装饰。
  //   覆耳羽极敏感且血管丰富，兽尾有独立感知与运动能力；两者被破坏都会
  //   造成持续疼痛/失血，并影响听力、平衡与移动。
  ear: 55,
  tail: 160,
};

// 单次动能对应的伤口等级
export const WOUND_ENERGY_THRESHOLD = [0, 100, 350, 700, 1200];
// 每部位最多伤口数 / 伤口等级上限 / 燃烧档位上限
export const MAX_WOUNDS_PER_PART = 3;
export const MAX_WOUND_LEVEL = 4;
export const MAX_BURN_LEVEL = 3;
