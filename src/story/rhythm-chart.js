/* ============================================================
   Asaka · 音游谱面 / 判定（纯数据，无 DOM）
   ------------------------------------------------------------
   目的：把“谱面”从渲染里拆出来，做到：
     · 同一 seed + 同一曲速 = 同一谱面（可复现、可测试）；
     · 谱面按音乐小节/拍生成，而不是随机定时器；
     · 判定窗口/分数/评级只有这一份真相源。
   渲染在 rhythm.js，音乐在 rhythm-audio.js。
   ============================================================ */

export const LANE_COUNT = 6;
export const JUDGE = {
  perfect: 55,     // ms
  excellent: 105,
  good: 165,
  miss: 225,
};

export const GRADE_VALUE = {
  perfect: 1000,
  excellent: 700,
  good: 400,
  miss: 0,
};

export const GRADE_COLOR = {
  perfect: '#ffe08a',
  excellent: '#7fe8ff',
  good: '#9effc0',
  miss: '#ff5a6a',
};

// 角色曲速/谱面性格：不是“难度”，是她的呼吸。
export const CHARACTER_CHART = {
  kate:    { bpm: 112, density: 0.78, chord: 0.10, hold: 0.24, swing: 0.02, leadInBeat: 8 },
  lingna:  { bpm: 150, density: 1.10, chord: 0.18, hold: 0.12, swing: 0.07, leadInBeat: 8 },
  yukino:  { bpm: 132, density: 0.96, chord: 0.22, hold: 0.18, swing: 0.04, leadInBeat: 8 },
  buwen:   { bpm: 124, density: 0.88, chord: 0.12, hold: 0.22, swing: 0.03, leadInBeat: 8 },
  default: { bpm: 126, density: 0.92, chord: 0.14, hold: 0.18, swing: 0.04, leadInBeat: 8 },
};

export function makeRng(seed) {
  let a = (seed >>> 0) || 0x9e3779b9;
  return function rng() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick(rng, arr) { return arr[Math.floor(rng() * arr.length) % arr.length]; }

// 判定：正数 = 慢了，负数 = 早了。
export function judgeDelta(deltaMs) {
  const a = Math.abs(deltaMs);
  if (a <= JUDGE.perfect) return { grade: 'perfect', early: deltaMs < 0, abs: a };
  if (a <= JUDGE.excellent) return { grade: 'excellent', early: deltaMs < 0, abs: a };
  if (a <= JUDGE.good) return { grade: 'good', early: deltaMs < 0, abs: a };
  return { grade: 'miss', early: deltaMs < 0, abs: a };
}

/**
 * 生成一张谱面。
 * @param {object} opts
 *  - character: kate/lingna/yukino/buwen
 *  - duration: 秒（含前奏/尾奏）
 *  - seed: 数字
 *  - lanes: 轨道数，默认 6
 * @returns {{bpm:number, lanes:number, duration:number, leadIn:number, notes:Array, sections:Array}}
 */
export function generateChart(opts = {}) {
  const character = CHARACTER_CHART[opts.character] ? opts.character : 'default';
  const prof = CHARACTER_CHART[character];
  const bpm = Number(opts.bpm) || prof.bpm;
  const duration = Math.max(24, Number(opts.duration) || 90);
  const lanes = Math.max(4, Math.min(7, Number(opts.lanes) || LANE_COUNT));
  const seed = Number(opts.seed) || 20261205;
  const rng = makeRng(seed);
  const beatSec = 60 / bpm;
  const leadIn = Math.max(3.2, prof.leadInBeat * beatSec);
  const notes = [];
  const sections = [];
  const endTime = duration - 2.0;

  // 段落：前奏 / 主歌 / 副歌 / 尾奏。密度与和弦随段落变化。
  const marks = [
    { t: leadIn, name: 'intro', density: 0.45, chord: 0.0, hold: 0.30 },
    { t: leadIn + 8 * beatSec, name: 'verse', density: 0.78, chord: prof.chord * 0.7, hold: prof.hold },
    { t: leadIn + 32 * beatSec, name: 'chorus', density: 1.18, chord: prof.chord * 1.35, hold: prof.hold * 0.75 },
    { t: Math.max(leadIn + 34 * beatSec, endTime - 8 * beatSec), name: 'outro', density: 0.55, chord: 0.04, hold: 0.34 },
  ];
  for (const s of marks) sections.push({ ...s });

  const sectionAt = (t) => {
    let cur = marks[0];
    for (const m of marks) if (t >= m.t) cur = m;
    return cur;
  };

  // 用“拍”推进；每拍根据段落密度决定 1/2/4 分音。
  const totalBeats = Math.floor((endTime - leadIn) / beatSec);
  let lastLane = Math.floor(rng() * lanes);
  let lastTime = -1;
  for (let b = 0; b <= totalBeats; b++) {
    const beatTime = leadIn + b * beatSec;
    if (beatTime > endTime) break;
    const sec = sectionAt(beatTime);
    // 小节重音：每 4 拍更密，形成可听的“段落感”。
    const barPos = b % 4;
    const density = sec.density * (barPos === 0 ? 1.12 : (barPos === 2 ? 1.04 : 0.96));
    const subdivisions = density >= 1.18 ? 4 : (density >= 0.96 ? 2 : (density >= 0.7 ? 2 : 1));
    for (let sub = 0; sub < subdivisions; sub++) {
      const t = beatTime + (sub * beatSec) / subdivisions;
      if (t > endTime) break;
      // 不是每个细分都出音符：密度决定概率。
      if (sub > 0 && rng() > density * 0.58) continue;
      // ★ 核心拍（tier 0）保持稳定的“每拍一下”，不随副歌突然变密。
      //   难度梯度交给 tier 1/2 逐层放开，而不是让新手在副歌被拍死。
      if (sub === 0 && rng() > 0.93) continue;
      if (t - lastTime < 0.09) continue;
      // 轨道移动：优先相邻/对称，避免一直同一条线。
      let lane = lastLane;
      const move = rng();
      if (move < 0.34) lane = Math.min(lanes - 1, lastLane + 1);
      else if (move < 0.68) lane = Math.max(0, lastLane - 1);
      else if (move < 0.82) lane = lanes - 1 - lastLane; // 对称跳
      else lane = Math.floor(rng() * lanes);
      if (lane === lastLane && rng() < 0.55) lane = (lane + 1 + Math.floor(rng() * (lanes - 1))) % lanes;
      lastLane = lane;
      lastTime = t;

      const isHold = rng() < sec.hold && (b % 8 === 0 || rng() < 0.35);
      const holdLen = isHold ? Math.max(0.45, (0.5 + rng() * 1.4) * beatSec) : 0;
      // ★ 自适应难度：同一个谱面里标出三层。
      //   tier 0 = 每拍核心音；tier 1 = 八分/长按；tier 2 = 十六分/和弦。
      //   低水平玩家只激活 0；表现变好再逐层放开，不会突然从“散步”跳到“暴雨”。
      let tier = 0;
      if (sub > 0) tier = subdivisions >= 4 && sub % 2 === 0 ? 2 : 1;
      if (isHold) tier = Math.max(tier, 1);
      notes.push({ lane, time: +t.toFixed(4), type: isHold ? 'hold' : 'tap', hold: +holdLen.toFixed(3), tier });

      // 和弦：同一拍多一条轨道，但不同 lane、时间略错开 0–18ms，避免看起来完全重叠。
      if (!isHold && rng() < sec.chord) {
        const l2 = (lane + 1 + Math.floor(rng() * (lanes - 1))) % lanes;
        notes.push({ lane: l2, time: +(t + 0.008 + rng() * 0.012).toFixed(4), type: 'tap', hold: 0, tier: 2 });
      }
    }
  }
  notes.sort((a, b) => a.time - b.time || a.lane - b.lane);
  return { bpm, lanes, duration, leadIn, notes, sections, seed, character };
}

export function accuracyOf(stats) {
  const total = (stats.perfect || 0) + (stats.excellent || 0) + (stats.good || 0) + (stats.miss || 0);
  if (!total) return 100;
  const v = (stats.perfect || 0) * 1 + (stats.excellent || 0) * 0.75 + (stats.good || 0) * 0.45;
  return Math.max(0, Math.min(100, (v / total) * 100));
}

export function gradeOf(acc) {
  if (acc >= 98) return 'S';
  if (acc >= 93) return 'A';
  if (acc >= 85) return 'B';
  if (acc >= 70) return 'C';
  return 'D';
}
