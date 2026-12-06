/* ============================================================
   Asaka · 世界时钟 / 时段光照
   ------------------------------------------------------------
   唯一真相源：存档 data.clock = { day, minutes }。
   本模块只做纯函数：推进分钟、时钟格式化、按钟点返回天空/雾/
   环境光/太阳光/曝光/亮度因子。

   为什么要单独成模块：
     · game.js 已经有 2.5 万行，时间系统再塞进去会不可测；
     · 亮度因子同时被 AI 视野、镜片反光、热成像、HUD 使用，
       必须是可断言的纯数据，而不是散落在渲染代码里的魔法数。
   ============================================================ */

export const MINUTES_PER_DAY = 1440;

// 亮度因子 0（全黑）~ 1（正午）。AI 视野、镜片反光、热像对比度都读它。
// 关键帧按“钟点 → 光照”写，帧间做 smoothstep 插值，避免整点跳变。
const KEYS = [
  { m: 0,    phase: 'deep_night', label: '深夜', sky: 0x05070d, fog: 0x070a12, ambient: 0.14, sun: 0.02, rim: 0.05, exposure: 0.70, light: 0.08, glint: 0.03 },
  { m: 270,  phase: 'deep_night', label: '深夜', sky: 0x06090f, fog: 0x080b13, ambient: 0.16, sun: 0.02, rim: 0.06, exposure: 0.72, light: 0.10, glint: 0.04 },
  { m: 330,  phase: 'dawn',       label: '黎明', sky: 0x2a2438, fog: 0x3a3040, ambient: 0.34, sun: 0.10, rim: 0.14, exposure: 0.82, light: 0.26, glint: 0.12 },
  { m: 390,  phase: 'dawn',       label: '黎明', sky: 0x6a5a62, fog: 0x8a7a74, ambient: 0.62, sun: 0.42, rim: 0.22, exposure: 0.92, light: 0.48, glint: 0.34 },
  { m: 480,  phase: 'morning',    label: '早晨', sky: 0x9fc0d8, fog: 0xc0d2e0, ambient: 0.94, sun: 1.05, rim: 0.28, exposure: 1.00, light: 0.80, glint: 0.72 },
  { m: 720,  phase: 'day',        label: '正午', sky: 0xbcd6e8, fog: 0xd0dce8, ambient: 1.12, sun: 1.55, rim: 0.36, exposure: 1.05, light: 1.00, glint: 1.00 },
  { m: 990,  phase: 'afternoon',  label: '下午', sky: 0xb0c8da, fog: 0xc8d6e2, ambient: 1.02, sun: 1.28, rim: 0.32, exposure: 1.02, light: 0.90, glint: 0.86 },
  { m: 1080, phase: 'dusk',       label: '黄昏', sky: 0x8a5a4a, fog: 0xa06a52, ambient: 0.70, sun: 0.50, rim: 0.40, exposure: 0.94, light: 0.56, glint: 0.42 },
  { m: 1140, phase: 'evening',    label: '入夜', sky: 0x342a3a, fog: 0x40323e, ambient: 0.38, sun: 0.12, rim: 0.20, exposure: 0.82, light: 0.28, glint: 0.12 },
  { m: 1260, phase: 'night',      label: '夜晚', sky: 0x0a0d16, fog: 0x0d1119, ambient: 0.20, sun: 0.04, rim: 0.08, exposure: 0.74, light: 0.13, glint: 0.05 },
  { m: 1440, phase: 'deep_night', label: '深夜', sky: 0x05070d, fog: 0x070a12, ambient: 0.14, sun: 0.02, rim: 0.05, exposure: 0.70, light: 0.08, glint: 0.03 },
];

export function normalizeMinutes(m) {
  const n = Number(m);
  if (!Number.isFinite(n)) return 0;
  let x = n % MINUTES_PER_DAY;
  if (x < 0) x += MINUTES_PER_DAY;
  return x;
}

export function normalizeDay(d) {
  const n = Math.floor(Number(d));
  return Number.isFinite(n) && n > 0 ? n : 1;
}

export function makeClock(day = 1, minutes = 480) {
  return { day: normalizeDay(day), minutes: normalizeMinutes(minutes) };
}

export function cloneClock(clock) {
  return makeClock(clock && clock.day, clock && clock.minutes);
}

// 推进分钟；跨过 1440 时天数 +1。返回新对象，不原地改。
export function advanceClock(clock, deltaMinutes) {
  const base = makeClock(clock && clock.day, clock && clock.minutes);
  const delta = Number(deltaMinutes) || 0;
  const total = base.minutes + delta;
  const days = Math.floor(total / MINUTES_PER_DAY);
  return makeClock(base.day + days, total - days * MINUTES_PER_DAY);
}

// 从当前时间睡到下一个 targetHour 点（targetHour 可为小数，例如 6.5）。
// 若目标就是当前这一分钟，视为“再睡一整天”，避免点了没反应。
export function minutesUntilHour(clock, targetHour) {
  const cur = normalizeMinutes(clock && clock.minutes);
  const target = normalizeMinutes(Math.round((Number(targetHour) || 0) * 60));
  let d = target - cur;
  if (d <= 0) d += MINUTES_PER_DAY;
  return d;
}

export function formatClock(clock) {
  const c = makeClock(clock && clock.day, clock && clock.minutes);
  const h = Math.floor(c.minutes / 60);
  const m = Math.floor(c.minutes % 60);
  return { day: c.day, h, m, hhmm: String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0') };
}

export function clockText(clock) {
  const f = formatClock(clock);
  return '第' + f.day + '天 · ' + f.hhmm;
}

export function isNight(minutes, threshold = 0.34) {
  return lightingFor(minutes).light <= threshold;
}

function lerp(a, b, t) { return a + (b - a) * t; }

function lerpColorHex(a, b, t) {
  const ar = (a >> 16) & 255, ag = (a >> 8) & 255, ab = a & 255;
  const br = (b >> 16) & 255, bg = (b >> 8) & 255, bb = b & 255;
  const r = Math.round(lerp(ar, br, t));
  const g = Math.round(lerp(ag, bg, t));
  const bl = Math.round(lerp(ab, bb, t));
  return (r << 16) | (g << 8) | bl;
}

function smooth(t) {
  const x = Math.max(0, Math.min(1, t));
  return x * x * (3 - 2 * x);
}

// 返回该钟点的完整光照状态。interior=true 时只用于室内：
// 天空/雾不参与，但环境光仍有“白天亮、夜里暗”的差异。
export function lightingFor(minutes, opts = {}) {
  const m = normalizeMinutes(minutes);
  let i = 0;
  for (let k = 0; k < KEYS.length - 1; k++) {
    if (m >= KEYS[k].m && m <= KEYS[k + 1].m) { i = k; break; }
  }
  const a = KEYS[i], b = KEYS[i + 1] || KEYS[i];
  const span = Math.max(1, b.m - a.m);
  const t = smooth((m - a.m) / span);
  const interior = !!opts.interior;
  const light = lerp(a.light, b.light, t);
  const state = {
    minutes: m,
    phase: t < 0.5 ? a.phase : b.phase,
    label: t < 0.5 ? a.label : b.label,
    sky: lerpColorHex(a.sky, b.sky, t),
    fog: lerpColorHex(a.fog, b.fog, t),
    ambient: lerp(a.ambient, b.ambient, t),
    sun: lerp(a.sun, b.sun, t),
    rim: lerp(a.rim, b.rim, t),
    exposure: lerp(a.exposure, b.exposure, t),
    light,
    glint: lerp(a.glint, b.glint, t),
    interior,
  };
  if (interior) {
    // 室内不跟着天空全黑：灯是开着的。但白天仍比夜里亮一点。
    state.ambient = Math.max(0.52, state.ambient * 0.92);
    state.sun = Math.max(0.10, state.sun * 0.55);
    state.rim = Math.max(0.06, state.rim * 0.5);
    state.light = Math.max(0.42, light);
    state.glint = Math.max(0.10, state.glint * 0.5);
    state.sky = 0x0b0a09;
    state.fog = 0x15110d;
    state.exposure = Math.max(0.86, state.exposure);
  }
  return state;
}

// 给 HUD/调试用：当前钟点的定性描述。
export function phaseLabel(minutes, opts = {}) {
  return lightingFor(minutes, opts).label;
}
