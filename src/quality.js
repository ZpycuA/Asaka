/* ============================================================
   LaiAsaka · 画质/模型精度分级
   ------------------------------------------------------------
   用户能选的是“模型加载精度”，落到三处真实开销：
     1. 设备像素比上限（移动端最吃 GPU 带宽）；
     2. 阴影贴图分辨率与是否开阴影；
     3. 人形模型的球体细分与装饰件（肩甲/膝垫/尖刺/头显）是否生成/显示。
   另外把热像 RT 分辨率、雾距、粒子预算一并分级。
   ============================================================ */

export const QUALITY_LEVELS = ['low', 'medium', 'high', 'ultra'];

export const QUALITY = {
  low: {
    level: 'low', label: '低 · 省电', pixelRatio: 0.75, shadows: false, shadowSize: 512,
    segments: 0.55, detail: false, fogMul: 0.72, thermalScale: 0.55, particleMul: 0.45,
  },
  medium: {
    level: 'medium', label: '中 · 移动端', pixelRatio: 1.0, shadows: true, shadowSize: 512,
    segments: 0.75, detail: true, fogMul: 0.9, thermalScale: 0.7, particleMul: 0.7,
  },
  high: {
    level: 'high', label: '高 · 桌面', pixelRatio: 1.5, shadows: true, shadowSize: 1024,
    segments: 1.0, detail: true, fogMul: 1.0, thermalScale: 0.85, particleMul: 1.0,
  },
  ultra: {
    level: 'ultra', label: '极高 · 截图', pixelRatio: 2.0, shadows: true, shadowSize: 2048,
    segments: 1.25, detail: true, fogMul: 1.15, thermalScale: 1.0, particleMul: 1.25,
  },
};

let _current = 'high';

export function detectDefaultQuality() {
  try {
    const mem = navigator.deviceMemory || 4;
    const touch = 'ontouchstart' in window;
    const small = Math.min(window.innerWidth, window.innerHeight) < 760;
    if (touch && (mem <= 4 || small)) return 'medium';
    if (mem <= 2) return 'low';
    return 'high';
  } catch (_) {
    return 'high';
  }
}

export function setModelQuality(level) {
  const id = QUALITY_LEVELS.includes(level) ? level : 'high';
  _current = id;
  return QUALITY[id];
}

export function modelQuality() {
  return QUALITY[_current] || QUALITY.high;
}

export function modelQualityId() {
  return _current;
}

// 建模时调用：把基准细分缩到当前档位，低画质不再生成 16×16 的球头。
export function lodSegments(base, min = 6, max = 32) {
  const q = modelQuality();
  const v = Math.round(base * q.segments);
  return Math.max(min, Math.min(max, v));
}

// 低画质不生成装饰件；中高画质生成但可被运行时隐藏。
export function lodDetailEnabled() {
  return modelQuality().detail !== false;
}
