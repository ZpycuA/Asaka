/* ============================================================
   LaiAsaka · 外弹道（点质量模型）
   ------------------------------------------------------------
   只做“可验证的近似”，不假装是 6DOF 弹道求解器：
     · 阻力：dv/dx = -k·v，k 由弹道系数 BC(G1) 推得；
     · 重力：垂直位移 = ½·g·t²；
     · 存速/飞行时间/落差/动能都由同一套积分给出，
       所以 UI 里显示的数字和战斗里实际用的数字是同一来源。
   ------------------------------------------------------------
   单位：距离 m，速度 m/s，质量 g，能量 J，落差 m。
   ============================================================ */

export const GRAVITY = 9.81;

// 用 BC 反推指数阻力系数。0.00043 是用 5.56 M855(BC≈0.304) 与
// 7.62×54R(BC≈0.40) 在 300m 的存速做两点标定得到，误差在几个百分点内。
// 不是“物理常数”，是给游戏外弹道用的标定值；改 BC 时请重跑 tests/ballistics。
export const DRAG_K_PER_BC = 0.00043;

export function dragK(bc) {
  const b = Number(bc);
  if (!isFinite(b) || b <= 0) return DRAG_K_PER_BC / 0.3;
  return DRAG_K_PER_BC / b;
}

export function kineticEnergy(massG, v) {
  const m = Math.max(0, Number(massG) || 0) / 1000;
  const s = Math.max(0, Number(v) || 0);
  return 0.5 * m * s * s;
}

export function velocityAtRange(v0, bc, distance) {
  const v = Math.max(1, Number(v0) || 1);
  const d = Math.max(0, Number(distance) || 0);
  return v * Math.exp(-dragK(bc) * d);
}

export function timeOfFlight(v0, bc, distance) {
  const v = Math.max(1, Number(v0) || 1);
  const d = Math.max(0, Number(distance) || 0);
  const k = dragK(bc);
  return (Math.exp(k * d) - 1) / (k * v);
}

// 从枪口水平线算起的下坠（米）。真实枪械有归零距离，
// 这里给“未归零、瞄哪打哪”的物理量；UI 显示的是这个值。
export function dropAtRange(v0, bc, distance) {
  const t = timeOfFlight(v0, bc, distance);
  return 0.5 * GRAVITY * t * t;
}

// 以归零距离 zeroM 为基准的净下坠：正值 = 要抬枪补偿。
export function relativeDrop(v0, bc, distance, zeroM = 0) {
  return dropAtRange(v0, bc, distance) - dropAtRange(v0, bc, zeroM);
}

// 命中某距离目标时，子弹相对瞄准线低了多少（米）。
export function dropMoa(v0, bc, distance) {
  const d = Math.max(1, Number(distance) || 1);
  return (dropAtRange(v0, bc, d) / d) * 1000; // 毫弧度
}

// 自由后坐能量（J）：(弹头动量)² / (2 × 枪重)，不含制退器。
export function recoilEnergy(massG, v0, gunMassKg) {
  const mb = Math.max(0, Number(massG) || 0) / 1000;
  const mg = Math.max(0.1, Number(gunMassKg) || 0.1);
  const p = mb * Math.max(0, Number(v0) || 0);
  return (p * p) / (2 * mg);
}

export function moaToRad(moa) {
  return (Number(moa) || 0) * (Math.PI / 180) / 60;
}

export function radToMoa(rad) {
  return (Number(rad) || 0) * (180 / Math.PI) * 60;
}

// 由枪管长度修正初速：以标准枪管为 1.0，每 ±10% 枪管长度约 ±2.2% 初速
// （155mm 以下步枪弹的常见经验值；只给游戏用）。
export function muzzleVelocityForBarrel(baseV0, barrelMm, refBarrelMm) {
  const base = Math.max(1, Number(baseV0) || 1);
  const ref = Math.max(1, Number(refBarrelMm) || 1);
  const cur = Math.max(50, Number(barrelMm) || ref);
  return base * (1 + (cur / ref - 1) * 0.22);
}

// 一条完整的“弹道卡”，供背包详情/靶场面板共用。
export function ballisticCard(ammo, opts = {}) {
  const massG = Number(ammo.massG) || 0;
  const v0 = Number(ammo.v0) || 0;
  const bc = Number(ammo.bcG1) || 0.3;
  const ranges = opts.ranges || [0, 100, 200, 300, 500];
  const points = ranges.map(d => ({
    distance: d,
    velocity: velocityAtRange(v0, bc, d),
    energy: kineticEnergy(massG, velocityAtRange(v0, bc, d)),
    drop: dropAtRange(v0, bc, d),
    time: timeOfFlight(v0, bc, d),
  }));
  return {
    massG, v0, bcG1: bc,
    muzzleEnergy: kineticEnergy(massG, v0),
    points,
  };
}
