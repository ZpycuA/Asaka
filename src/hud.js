/* ============================================================
   LaiAsaka Engine · HUD 系统（从 game.js 拆出）
   ------------------------------------------------------------
   职责：把 world/player 的运行时数据渲染到 DOM：状态、护甲、弹药、
         声纹、小地图、状态图标、撤离进度、提示与训练场数据。
   约束：
     · 只读 world/player，不改战斗状态；
     · 不写存档，不播放剧情；
     · DOM 只在本文件内创建/缓存，避免和 story/field 抢节点。
   ============================================================ */

import * as THREE from 'three';
import { COMBAT } from './combat-constants.js';

export class HUDSystem {
  constructor(world){
    this.world = world;
    this.engine = world.engine;
    this._cache = {};
    this._els = null;
    this._protectBtns = null;
    // 旧版本 AI 头顶状态牌已废弃：新 HUD 创建时清掉旧层，避免热更新残留。
    if (typeof document !== 'undefined') {
      document.getElementById('ai-status-layer')?.remove();
      document.getElementById('exposure-chip')?.remove();
    }
  }

  _initEls(){
  if (this._els) return;
  this._els = {
    hpRow: document.querySelector('#hp-bar')?.closest('.stat-row'),
    cpRow: document.getElementById('cp-row'),
    ammoEl: document.getElementById('bottom-right'),
    // ★ 修复：之前找的是 id="task-panel"，但 HTML 里是 class="task-panel"
    taskPanel: document.querySelector('.task-panel'), 
     weaponBar: document.getElementById('weapon-bar'),
    crosshair: document.getElementById('crosshair'),
  };
}

  _bindProtectionButtons(){
    if (this._protectBtns) return;
    this._protectBtns = Array.from(document.querySelectorAll('.protect-btn'));
    for (const btn of this._protectBtns) {
      const level = btn.dataset.level;
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        // ★ 点按切换（不再需要按住），避免开火/瞄准时按不到防护
        this.world._toggleProtection(level);
        this._syncProtectButtons();
      });
    }
    this._syncProtectButtons();
  }

  _syncProtectButtons(){
    if (!this._protectBtns) return;
    const p = this.world.player;
    for (const btn of this._protectBtns) {
      const level = btn.dataset.level;
      const active = !!(p && p.protectionHold && p.protection === level);
      btn.classList.toggle('active', active);
    }
  }

 update(){
  const p = this.world.player;
  if (!p) return;

  this._initEls();
  this._bindProtectionButtons();
  this._syncProtectButtons();

  // ★ 动态准星散布（供 _renderDamageIndicator 绘制）
  const cwNow = this.world.currentWeapon;
  let chSpread = 0;
  if (cwNow && !cwNow.isFist && !(cwNow.def && cwNow.def.melee)) {
    chSpread = cwNow.def.spread || 0.02;
    if (p.ads) chSpread *= 0.2;
    if (p.isCrouching) chSpread *= 0.6;
    if (p.holdingBreath) chSpread *= 0.5;
    if (p.status && p.status.hasEffect('pain')) chSpread *= 1.2;
  }
  this._crosshairSpread = chSpread;

  this._applyVisibility();
  this._renderMinimap();
  this._renderWeaponBar();
  this._renderSkillBar(p);
  this._renderFiberBtn(p);
  this._renderExtinguishBtn(p);
  this._renderThrowArmBtn(p);
  this._renderHazardOverlay(p);
  this._renderTacticalState(p);
  this._renderDamageIndicator();
  this._renderSoundRadar();
    
  // 数值更新
  this._setText('player-name', p.charSpec ? this.engine.i18n.t(p.charSpec.name) : '—');
  this._setText('player-tag', p.charSpec ? this.engine.i18n.t(p.charSpec.tag) : '—');

  // 更新定性状态与颜色
const hq = p.status ? p.status.healthQuality : 100;
const hText = p.status ? p.status.getHealthText() : '健康';
this._setStyle('hp-bar', 'width', Math.max(0, Math.round(hq)) + '%');

let hColor = '#5fd47a'; // 绿
if (hq <= 15) hColor = '#ff3030';
else if (hq <= 35) hColor = '#ff8b7b';
else if (hq <= 60) hColor = '#ffd93d';
else if (hq <= 85) hColor = '#a8e05a';

this._setStyle('hp-bar', 'background', hColor);
this._setText('hp-text', hText);

// 渲染效果图标
this._renderEffects(p);
 if (p.stamina !== undefined) {
  const stPct = Math.max(0, Math.min(100, p.stamina / p.maxStamina * 100));
  this._setStyle('stamina-bar', 'width', stPct + '%');
  let stBg;
  if (stPct < 20)      stBg = 'linear-gradient(90deg,#d94040,#ff6a4a)';
  else if (stPct < 40) stBg = 'linear-gradient(90deg,#e09a30,#ffc850)';
  else                 stBg = 'linear-gradient(90deg,#ffd93d,#fff08a)';
  this._setStyle('stamina-bar', 'background', stBg);
}

// ★ 负重显示
if (p.carryWeight !== undefined) {
  const lim = p.carryLimit || 34;
  const hard = p.carryHardLimit || Math.round(lim * 1.35 * 10) / 10;
  // 超过软上限后把“硬上限”一起显示：玩家需要知道最多还能超到多少，而不是以为没有上限
  const hardTxt = p.carryWeight > lim ? '（硬上限 ' + hard.toFixed(1) + '）' : '';
  this._setText('carry-weight', p.carryWeight.toFixed(1) + ' / ' + Math.round(lim) + ' kg' + hardTxt);
  const st = p.loadState || 'normal';
  const label = st === 'overweight' ? '超重' : (st === 'loaded' ? '负重' : '正常');
  const col = st === 'overweight' ? '#ff6a6a' : (st === 'loaded' ? '#ffd93d' : '#6fe07a');
  this._setText('load-state', label);
  this._setStyle('load-state', 'color', col);
}

  if (p.charSpec && p.charSpec.prazer) {
    const cpPct = Math.max(0, Math.min(100, p.coupling / p.maxCoupling * 100));
    this._setStyle('cp-bar', 'width', cpPct + '%');
    this._setText('cp-text', Math.round(cpPct) + '%');
  }

 // 武器与弹药
const cw = this.world.currentWeapon;
if (cw) {
  this._setText('weapon-name', (cw.item && cw.item.damaged ? '[损坏] ' : '') + this.engine.i18n.t(cw.def.name));
  const isMeleeLike = cw.isFist || (cw.def && cw.def.melee);
  if (isMeleeLike) {
    this._setText('ammo-mag', '—');
    this._setText('ammo-reserve', '—');
    this._setText('next-ammo', '');
    this._setText('ammo-spares', '');
    this._setFireModeBtn(null);
  } else {
    this._setText('ammo-mag', String(cw.mag));
    this._setText('ammo-reserve', String(cw.reserve));
    // ★ 备用弹匣数：让玩家一眼知道还能换几次匣，而不是只看到散弹总数。
    const spareN = this.world._spareMagCount ? this.world._spareMagCount(cw) : 0;
    const spEl = document.getElementById('ammo-spares');
    if (spEl) {
      spEl.textContent = (cw.def && cw.def.feed && cw.def.feed !== 'mag') ? '' : ('备用弹匣 ' + spareN);
    }
    // 下一发子弹名称（彩虹子弹队列的第一发）
    let nextId = cw.def.ammoType;
    if (cw.loaded && cw.loaded.queue && cw.loaded.queue.length > 0) nextId = cw.loaded.queue[0];
    const inv = this.engine.app && this.engine.app.inventory;
    const nextDef = inv && inv.resolveLoadedDef ? inv.resolveLoadedDef(nextId) : this.engine.content.get('ammo', nextId);
    this._setText('next-ammo', nextDef ? ('下一发 · ' + this.engine.i18n.t(nextDef.name)) : '');
    this._setFireModeBtn(cw);
    // ★ 侧瞄按钮：只有装了 sideSight 才显示；开/关状态直接可见。
    const sideBtn = document.getElementById('side-sight-btn');
    if (sideBtn) {
      const installed = !!(cw.item && cw.item.attachments && cw.item.attachments.sideSight);
      sideBtn.style.display = installed ? '' : 'none';
      if (installed) {
        sideBtn.textContent = p.sideSightOn ? '侧瞄·开' : '侧瞄';
        sideBtn.style.background = p.sideSightOn ? 'rgba(70,160,120,.8)' : '';
        sideBtn.style.borderColor = p.sideSightOn ? 'rgba(120,255,190,.9)' : '';
      }
    }
  }
  // 近战/空手时隐藏侧瞄按钮
  const sideBtn2 = document.getElementById('side-sight-btn');
  if (sideBtn2 && isMeleeLike) sideBtn2.style.display = 'none';
}

// ★ 投掷模式提示
const thHint = document.getElementById('throwable-hint');
if (thHint) {
  if (p.activeThrowable) {
    const nd = this.engine.content.get('nade', p.activeThrowable);
    const name = nd ? this.engine.i18n.t(nd.name) : p.activeThrowable;
    const charge = Math.round((p._throwCharge || 0) * 100);
    const fuse = p._throwPinPulled ? ` · 引信 ${(p._throwFuse || 0).toFixed(1)}s` : '';
    const trigger = nd && nd.trigger === 'impact' ? '压感·撞击即爆' : '保险·先解除保险(J)';
    thHint.textContent = `投掷 · ${name}（${trigger}${fuse} · 蓄力 ${charge}% · 松开攻击键投出）`;
    thHint.style.display = 'block';
  } else {
    thHint.style.display = 'none';
  }
}
// ★ 投掷物轮盘入口按钮
const nwb = document.getElementById('nade-wheel-btn');
if (nwb) {
  if (!this._nadeBtnBound) {
    this._nadeBtnBound = true;
    nwb.addEventListener('click', (e) => {
      e.stopPropagation();
      if (this.world && this.world._toggleNadeWheel) this.world._toggleNadeWheel();
    });
  }
  const hasNades = !!(this.world && this.world._getThrowableList && this.world._getThrowableList().length > 0);
  nwb.style.display = hasNades ? 'block' : 'none';
}
// ★ 医疗轮盘入口按钮
const mwb = document.getElementById('med-wheel-btn');
if (mwb) {
  if (!this._medBtnBound) {
    this._medBtnBound = true;
    mwb.addEventListener('click', (e) => {
      e.stopPropagation();
      if (this.world && this.world._toggleMedWheel) this.world._toggleMedWheel();
    });
  }
  const hasMeds = !!(this.world && this.world._getMedicalWheelList && this.world._getMedicalWheelList().length > 0);
  mwb.style.display = hasMeds ? 'block' : 'none';
}

// ★ 无人机面板
const dp = document.getElementById('drone-panel');
if (dp) {
  const wld = this.world;
  if (wld.drones && wld.drones[0]) {
    const d = wld.drones[0];
    const isTouch = (this.world.engine.app && this.world.engine.app.platform === 'mobile') ||
      (this.world.engine.app && this.world.engine.app.platform === 'auto' && 'ontouchstart' in window);
    dp.style.display = 'block';
    const panelText = '侦察无人机<br>电量 ' + Math.max(0, Math.round(d.battery)) + '% · 耐久 ' + Math.round(d.durability) + '/' + d.maxDurability +
      (wld.player && wld.player._controllingDrone
        ? '<br><span style="color:#7bf5a8">操控中 · ' + (isTouch ? '点「升 / 降 / 退出」' : '空格升 / C 降 / Y 退出') + '</span>'
        : '<br><span style="color:#8fb0c8">' + (isTouch ? '点「无人机」按钮接管' : 'Y / 再按技能进入操控') + '</span>');
    if (dp._panelText !== panelText) { dp.innerHTML = panelText; dp._panelText = panelText; }
    const dh = document.getElementById('drone-hud');
    if (dh) {
      const on = !!(wld.player && wld.player._controllingDrone);
      dh.classList.toggle('on', on);
      const hudEl = document.getElementById('hud');
      if (hudEl) hudEl.classList.toggle('drone-mode', on);
      const stats = document.getElementById('drone-hud-stats');
      if (stats) {
        const pl = d.payload || { frag: 0, emp: 0 };
        const statsText = '电量 <b>' + Math.max(0, Math.round(d.battery)) + '%</b> · 耐久 <b>' +
          Math.round(d.durability) + '/' + d.maxDurability + '</b> · 手雷 <b>' + pl.frag + '</b> · EMP <b>' + pl.emp + '</b>';
        if (stats._last !== statsText) { stats.innerHTML = statsText; stats._last = statsText; }
      }
      const fb = document.getElementById('drone-frag-btn');
      const eb = document.getElementById('drone-emp-btn');
      if (fb) fb.textContent = '手雷 ×' + ((d.payload && d.payload.frag) || 0);
      if (eb) eb.textContent = 'EMP ×' + ((d.payload && d.payload.emp) || 0);
    }
  } else {
    const dh2 = document.getElementById('drone-hud');
    if (dh2) dh2.classList.remove('on');
    document.getElementById('hud')?.classList.remove('drone-mode');
    dp.style.display = 'none';
  }
}

if (p.carriedValue !== undefined) {
  this._setText('carry-value', String(Math.round(p.carriedValue)));
}

  // ★ 核心：受伤视觉状态机
  this._updateHurtFX(hq);
  
  // ★ 核心：耦合视觉特效
  this._updateCouplingFX(p);
  
  // ★ 防护按钮可用性与显隐
const protectGroup = document.getElementById('protect-group');
if (protectGroup) {
  if (p.charSpec && p.charSpec.prazer) {
    protectGroup.style.display = 'flex'; // Prazer 显示
  } else {
    protectGroup.style.display = 'none'; // 人类彻底隐藏
  }
}

if (this._protectBtns) {
  const canProtect = p.charSpec && p.charSpec.prazer && p.coupling > 0;
  for (const btn of this._protectBtns) {
    if (canProtect) btn.classList.remove('dead');
    else btn.classList.add('dead');
  }
}
  this._renderArmor();
    // 撤离进度
  this._renderExtractProgress();
  this._updateTrainingHUD();
}

// 受伤视觉引擎 · 中央视野保持清晰，只处理边缘 + 轻微相机抖动
_updateHurtFX(hpPct) {
  const p = this.world.player;
  if (p && !p.alive) return; // 死亡后视觉由 _updateDeathCamera 接管，避免覆盖

  const filterEl = document.getElementById('fx-filter');
  const vignetteEl = document.getElementById('fx-vignette');

  let vignetteOpacity = 0;
  let filterOpacity = 0;
  let centerDark = 0;
  let shakeAmp = 0;

  // ★ 失血过多：强制视野收缩、边缘发黑、轻微颤抖
  if (p && p.status && p.status.hasEffect('hypovolemia')) {
    vignetteOpacity = 0.8;
    filterOpacity = 0.35;
    centerDark = 0.3;
    shakeAmp = 0.008;
  }

  if (hpPct > 70) {
    vignetteOpacity = 0;
    filterOpacity = 0;
    centerDark = 0;
    shakeAmp = 0;
  } else if (hpPct > 40) {
    vignetteOpacity = 0.20;
    filterOpacity = 0.08;
    centerDark = 0;
    shakeAmp = 0;
  } else if (hpPct > 20) {
    vignetteOpacity = 0.52;
    filterOpacity = 0.18;
    centerDark = 0.02;
    shakeAmp = 0.006;
  } else if (hpPct > 10) {
    // 濒死：重度边缘黑红 + 强脉冲
    const pulse = Math.sin(this.world.time * 5.5) * 0.20;
    vignetteOpacity = 0.72 + pulse;
    filterOpacity = 0.28;
    centerDark = 0.10;
    shakeAmp = 0.011;
  } else {
    // 危殆：几乎全屏暗红压暗 + 剧烈脉冲
    const pulse = Math.sin(this.world.time * 6.5) * 0.22;
    vignetteOpacity = 0.88 + pulse;
    filterOpacity = 0.38;
    centerDark = 0.22;
    shakeAmp = 0.016;
  }

  // ★ 闪光/强光/闪回/失血的视野惩罚，统一折进边缘暗化
  const visionPenalty = (p && !p._immuneNeg && p.status && p.status.getVisionPenalty) ? p.status.getVisionPenalty() : 0;
  if (visionPenalty > 0) {
    vignetteOpacity = Math.max(vignetteOpacity, 0.25 + visionPenalty * 0.65);
    centerDark = Math.max(centerDark, visionPenalty * 0.16);
  }

  if (vignetteEl) {
    const v = Math.max(0, Math.min(1, vignetteOpacity));
    vignetteEl.style.opacity = String(v);
  }
  if (filterEl) {
    // 中心逐渐压暗模拟视野收缩/失血性黑视
    filterEl.style.background = `radial-gradient(ellipse at center, rgba(0,0,0,${centerDark}) 10%, rgba(140,20,20,${filterOpacity}) 100%)`;
    filterEl.style.backdropFilter = 'none';
  }

  const camCtl = this.engine.cameraCtl;
  if (shakeAmp > 0 && camCtl && typeof camCtl.setHurtOffset === 'function') {
    this._vitalShakePhase = (this._vitalShakePhase || 0) + 0.016;
    const sx = Math.sin(this._vitalShakePhase * 11) * shakeAmp;
    const sy = Math.cos(this._vitalShakePhase * 13) * shakeAmp;
    camCtl.setHurtOffset(sx, sy);
  } else if (camCtl && typeof camCtl.setHurtOffset === 'function') {
    camCtl.setHurtOffset(0, 0);
  }
}

  // ★ 声纹 HUD（重做）：录音器式的 4 根竖线，而不是全屏同心圆/受伤阴影。
  //   白色 = 良性声源（脚步、换弹、落物）；红色 = 恶性声源（枪声、爆炸）；
  //   紫色 = P 空间波动/破碎。戴耳机听得更远、柱状更清晰；无耳机只剩近距离的微弱轮廓。
  //   声源在视野外时贴屏幕边缘显示，并带一个指向声源的小三角，不再用大面积渐变遮挡画面。
  _renderSoundRadar() {
    const canvas = document.getElementById('sound-radar-canvas');
    if (!canvas) return;
    if (canvas.width !== window.innerWidth || canvas.height !== window.innerHeight) {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    }
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const p = this.world.player;
    if (!p || !p.alive || !p.body) return;
    // 预设关闭声纹提示时不再绘制（画布也已在 _applyVisibility 隐藏）
    if (!this.engine.profile.get('hud.soundRadar', true)) return;

    // 检查耳机装备；EMP 损坏的耳机不再提供增强听觉
    const inv = this.engine.app && this.engine.app.inventory;
    const earUid = inv && inv.equipped ? inv.equipped.helmetEar : null;
    const earItem = earUid && inv.items ? inv.items.get(earUid) : null;
    const exoAudio = !!(this.world._exoActive && this.world._exoActive(p));
    const hasHeadset = !!(earUid && earItem && !earItem.damaged) || exoAudio;

    // 有耳机听 60 米；外骨骼声纹阵列 85 米；都没有 25 米
    const maxHearRange = exoAudio ? 85 : (hasHeadset ? 60 : 25);
    const w = canvas.width, h = canvas.height;
    const cx = w / 2, cy = h / 2;
    const cam = this.engine.renderer.camera;
    const now = performance.now() / 1000;
    const yaw = (this.engine.cameraCtl && this.engine.cameraCtl.yaw) || 0;
    const list = [];

    for (const s of this.world.soundEvents) {
      if (!s || s.source === 'player') continue;
      const dx = s.x - p.body.position.x;
      const dz = s.z - p.body.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist > maxHearRange || dist > (s.maxRange || 20)) continue;

      let alpha = (s.intensity || 0.3) * (1 - dist / Math.max(1, s.maxRange || 20));
      if (!hasHeadset) alpha *= 0.34;
      if (alpha < 0.045) continue;

      const isPspace = !!(s.pspace || s.pspaceTint || s.faction === 'pspace' || s.type === 'pspace');
      const isMalignant = !isPspace && (s.type === 'malignant' || s.malignant === true);
      const color = isPspace ? '186, 102, 255' : (isMalignant ? '255, 64, 64' : '222, 240, 255');

      // ★ 声纹不再投影到“声源在画面上的位置”（那会贴在敌人/队友身上，甚至
      //   因为相机投影误差跑到人物背后）。改为相对玩家朝向的方向环：
      //   正前方=屏幕上方，右侧=右侧，声音越近环半径越小、竖线越高。
      //   rel 以“正前方”为 0，顺时针为正（屏幕坐标系）。
      let rel = Math.atan2(dx, -dz) - yaw;
      while (rel > Math.PI) rel -= Math.PI * 2;
      while (rel < -Math.PI) rel += Math.PI * 2;
      const maxDim = Math.min(w, h);
      const distNorm = Math.max(0, Math.min(1, dist / Math.max(1, maxHearRange)));
      const ring = maxDim * (0.15 + distNorm * 0.25);
      const sx = cx + Math.sin(rel) * ring;
      const sy = cy - Math.cos(rel) * ring;
      list.push({
        s, sx, sy, alpha: Math.min(1, alpha), color, isPspace, isMalignant,
        offscreen: true, dist, rel, distNorm, ring,
      });
    }

    // 近处的声纹优先；同屏最多 12 条，避免大规模交火时糊满屏幕
    list.sort((a, b) => a.dist - b.dist);
    for (const item of list.slice(0, 12)) this._drawSoundBars(ctx, item, now, exoAudio);
  }

  // 单条声纹：方向环上的一组竖线，长度随强度/距离变化，并带一个朝外的方向刻度。
  // 不再把图形画在声源世界坐标上，避免“声纹贴在敌人身上/出现在人物背后”。
  _drawSoundBars(ctx, item, now, exoAudio) {
    const s = item.s;
    const { sx, sy, alpha, color, isPspace, isMalignant, rel, distNorm } = item;
    if (!s._visSeed) s._visSeed = Math.random() * 12;
    const seed = s._visSeed;
    const bars = 4;
    const spread = isMalignant ? 6.5 : (isPspace ? 7.5 : 5.5);
    // ★ 强度直接决定竖线高度：越近/越响越高，不再只有透明度变化。
    const base = (isMalignant ? 15 : (isPspace ? 13 : 10))
      * (0.55 + alpha * 0.9) * (1.18 - distNorm * 0.42);
    const breath = 0.85 + Math.sin(now * 6 + seed) * 0.15;

    ctx.save();
    ctx.translate(sx, sy);
    // 旋转到“波前切线”方向：正前方时竖线横躺，右侧时竖线竖直。
    ctx.rotate(rel);
    ctx.lineCap = 'round';
    ctx.shadowBlur = isPspace ? 10 : (isMalignant ? 7 : 4);
    ctx.shadowColor = `rgba(${color}, ${0.5 + alpha * 0.4})`;
    for (let i = 0; i < bars; i++) {
      const mid = (bars - 1) / 2;
      const off = (i - mid) * spread;
      const jitter = 0.35 + 0.65 * Math.abs(Math.sin(now * (7.5 + i * 2.1) + seed + i * 1.7));
      const hh = base * jitter * breath + (isPspace ? 2.2 : 0);
      ctx.beginPath();
      ctx.moveTo(off, -hh / 2);
      ctx.lineTo(off, hh / 2);
      ctx.strokeStyle = `rgba(${color}, ${Math.min(0.96, 0.35 + alpha)})`;
      ctx.lineWidth = isMalignant ? 2.4 : (isPspace ? 2.2 : 1.9);
      ctx.stroke();
    }
    // 朝外的方向刻度：告诉玩家声音在环的哪一侧
    ctx.beginPath();
    ctx.moveTo(0, -base / 2 - 2);
    ctx.lineTo(0, -base / 2 - 8);
    ctx.strokeStyle = `rgba(${color}, ${Math.min(0.9, 0.3 + alpha * 0.8)})`;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    if (isPspace) {
      ctx.beginPath();
      ctx.arc(0, 0, base * 0.9 + 4, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(${color}, ${0.18 + alpha * 0.25})`;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    ctx.restore();

    if (exoAudio) {
      const threat = s.intensity > 0.7 ? '高威胁' : (s.intensity > 0.35 ? '中威胁' : '低威胁');
      const fdef = this.engine.content.get('factions', s.faction);
      const side = s.faction === 'player' ? '友方' : (fdef ? this.engine.i18n.t(fdef.short) : '敌对');
      ctx.font = '9px monospace';
      ctx.textAlign = 'left';
      ctx.fillStyle = isPspace ? 'rgba(210,160,255,.95)' : (isMalignant ? 'rgba(255,150,150,.95)' : 'rgba(190,240,255,.92)');
      const label = side + ' · ' + threat + ' · ' + Math.round(item.dist) + 'm' + (s.weapon ? ' · ' + s.weapon : '');
      ctx.fillText(label, sx + 10, sy + 4);
    }
  }
_renderMinimap(){
  const canvas = document.getElementById('minimap');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const w = canvas.width, h = canvas.height;
  ctx.clearRect(0, 0, w, h);
ctx.fillStyle = 'rgba(7,10,15,0.94)';
ctx.fillRect(0, 0, w, h);
// 深色网格：与大地图统一
ctx.strokeStyle = 'rgba(120,150,180,.10)';
ctx.lineWidth = 1;
for (let g = 0; g <= w; g += 30) { ctx.beginPath(); ctx.moveTo(g,0); ctx.lineTo(g,h); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0,g); ctx.lineTo(w,g); ctx.stroke(); }

  const p = this.world.player;
  if (!p) return;

  const mapSize = this.world.mapSpec.size;
  const scale = w / mapSize;
  const cx = w/2, cy = h/2;
  const drone = this.world.drones && this.world.drones[0];
  const controlling = !!(p._controllingDrone && drone);
  const center = controlling ? drone.mesh.position : p.body.position;
  const px = center.x, pz = center.z;

  // ★ 小地图就是地图入口：街区里点一下直接展开城北大地图，不再额外放一枚“地图/引路”按钮。
  //   小地图 canvas 是 index.html 里的常驻节点，跨局共享：
  //   旧版用 `canvas._droneBound` 永远只绑第一局的处理器，第二局点小地图会操作旧世界。
  //   这里按 HUDSystem 实例重绑，并移除上一局的处理器。
  if (canvas._asakaMapHud !== this) {
    canvas._asakaMapHud = this;
    if (canvas._asakaMapHandler) {
      try { canvas.removeEventListener('pointerdown', canvas._asakaMapHandler); } catch (_) {}
    }
    canvas.style.pointerEvents = 'auto';
    canvas.title = '点击展开战术地图';
    const handler = (ev) => {
      ev.preventDefault(); ev.stopPropagation();
      const w2 = this.world;
      const app = w2 && w2.engine && w2.engine.app;
      const field = app && app.field;
      if (field && field.isActive && field.isActive() && field.mapId === 'asaka_city'
          && !field._combat
          && w2 && !w2._storyPlaying && !w2.paused) {
        try { if (field.openMap()) return; } catch (e) { console.warn('[Map] open from minimap failed', e); }
      }
      // ★ 小地图只负责“看地图”，不再抢无人机操控；无人机走技能/按钮。
      this.toggleBigMap();
    };
    canvas._asakaMapHandler = handler;
    canvas.addEventListener('pointerdown', handler);
  }

  // ★ 渲染所有兴趣点 (POI)
  for (const poi of this.world.pois) {
    const sx = cx + (poi.x - px) * scale;
    const sy = cy + (poi.z - pz) * scale;
    
    // 屏幕外剔除
    if (sx < -10 || sx > w+10 || sy < -10 || sy > h+10) continue;

    if (poi.type === 'obstacle') {
      ctx.fillStyle = poi.color;
      ctx.fillRect(sx - (poi.w * scale)/2, sy - (poi.h * scale)/2, poi.w * scale, poi.h * scale);
    } else if (poi.type === 'extract') {
      ctx.fillStyle = poi.color;
      ctx.beginPath();
      ctx.arc(sx, sy, 4, 0, Math.PI * 2);
      ctx.fill();
    } else if (poi.type === 'container') {
      // 画个小方块代表容器
      ctx.fillStyle = poi.color;
      ctx.fillRect(sx - 2, sy - 2, 4, 4);
    } else if (poi.type === 'mission') {
      // 主线任务点：金色菱形 + 呼吸圈，和容器/Assee 明确区分
      const pulse = 0.65 + 0.35 * Math.sin(this.world.time * 3.2);
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = 'rgba(255,211,107,' + pulse + ')';
      ctx.fillRect(-4, -4, 8, 8);
      ctx.strokeStyle = 'rgba(255,240,190,.95)';
      ctx.lineWidth = 1;
      ctx.strokeRect(-4, -4, 8, 8);
      ctx.restore();
      ctx.beginPath();
      ctx.arc(sx, sy, 8 + pulse * 3, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255,211,107,.35)';
      ctx.stroke();
    } else if (poi.type === 'asce') {
      // Assee 容器：紫色菱形 + 呼吸光晕
      const pulse = 0.6 + 0.4 * Math.sin(this.world.time * 4);
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = 'rgba(200,110,255,' + pulse + ')';
      ctx.fillRect(-4, -4, 8, 8);
      ctx.strokeStyle = 'rgba(245,210,255,.95)';
      ctx.lineWidth = 1;
      ctx.strokeRect(-4, -4, 8, 8);
      ctx.restore();
    } else if (poi.type === 'asce_station') {
      // 锚定站：青色空心环
      ctx.strokeStyle = poi.color || '#60e0ff';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(sx, sy, 4.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(96,224,255,.75)';
      ctx.fillRect(sx - 1, sy - 1, 2, 2);
    } else if (poi.type === 'asce_rift') {
      // 撕裂口：红色三角
      ctx.fillStyle = poi.color || '#ff4060';
      ctx.beginPath();
      ctx.moveTo(sx, sy - 5);
      ctx.lineTo(sx + 4.5, sy + 3.5);
      ctx.lineTo(sx - 4.5, sy + 3.5);
      ctx.closePath();
      ctx.fill();
    }
  }

  // ★ Boss 常显（调试/辅助）：默认关闭，只在设置里开启 Boss 标记时显示。
  const blink = 0.55 + 0.45 * Math.sin(this.world.time * 6);
  if (this.engine.profile.get('visual.bossMarkers', false)) {
    for (const e of this.world.enemies) {
    if (!e.alive || !e.isBoss) continue;
    const sx = cx + (e.body.position.x - px) * scale;
    const sy = cy + (e.body.position.z - pz) * scale;
    if (sx < -10 || sx > w + 10 || sy < -10 || sy > h + 10) continue;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = '#ff2a2a';
    ctx.fillRect(-5, -5, 10, 10);
    ctx.strokeStyle = 'rgba(255,230,180,.95)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(-5, -5, 10, 10);
    ctx.restore();
    ctx.fillStyle = '#fff2c8';
    ctx.font = 'bold 9px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('B', sx, sy + 3);
    ctx.strokeStyle = 'rgba(255,60,60,.45)';
    ctx.beginPath(); ctx.arc(sx, sy, 9 + blink * 3, 0, Math.PI * 2); ctx.stroke();
    }
  }
  ctx.textAlign = 'left';

  // ★ 被标记的敌人（无人机/技能标记）：按阵营着色，带脉冲环
  for (const e of this.world.enemies) {
    if (!e.alive) continue;
    if (!(e.markedUntil && this.world.time < e.markedUntil)) continue;
    const sx = cx + (e.body.position.x - px) * scale;
    const sy = cy + (e.body.position.z - pz) * scale;
    if (sx < -8 || sx > w + 8 || sy < -8 || sy > h + 8) continue;
    const fdef = this.engine.content.get('factions', e.spec.faction);
    const color = (fdef && fdef.css) || '#ff3b3b';
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(sx, sy, 4, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.9)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.strokeStyle = color;
    ctx.globalAlpha = blink;
    ctx.beginPath(); ctx.arc(sx, sy, 6.5 + blink * 2, 0, Math.PI * 2); ctx.stroke();
    ctx.globalAlpha = 1;
  }

  // ★ 无人机位置 / 操控中位于中心
  if (drone) {
    const dm = drone.mesh.position;
    const sx = controlling ? cx : cx + (dm.x - px) * scale;
    const sy = controlling ? cy : cy + (dm.z - pz) * scale;
    if (sx > -8 && sx < w + 8 && sy > -8 && sy < h + 8) {
      ctx.fillStyle = '#3fd0ff';
      ctx.beginPath();
      ctx.moveTo(sx, sy - 6); ctx.lineTo(sx + 5, sy + 4); ctx.lineTo(sx - 5, sy + 4);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      // 不再绘制大范围侦测圈：它会盖住半张小地图，只保留无人机图标与敌人标记
    }
  }

  // ★ 共享队友位置：友方 AI 的位置/倒地状态画在小地图上
  if (this.world.allies) {
    for (const a of this.world.allies) {
      if (!a || !a.alive || !a.body) continue;
      const sx = cx + (a.body.position.x - px) * scale;
      const sy = cy + (a.body.position.z - pz) * scale;
      if (sx < -8 || sx > w + 8 || sy < -8 || sy > h + 8) continue;
      const downed = a.status && a.status.isDowned();
      ctx.fillStyle = (downed || a.isBetrayed) ? '#ff6b6b' : '#51e08a';
      ctx.beginPath();
      ctx.arc(sx, sy, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,.8)';
      ctx.lineWidth = 1;
      ctx.stroke();
      if (downed) {
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(sx - 3, sy - 3); ctx.lineTo(sx + 3, sy + 3);
        ctx.moveTo(sx + 3, sy - 3); ctx.lineTo(sx - 3, sy + 3);
        ctx.stroke();
      }
    }
  }

  // 用户标点
  const uw = this.world._userWaypoint;
  if (uw) {
    const sx = cx + (uw.x - px) * scale;
    const sy = cy + (uw.z - pz) * scale;
    if (sx > -12 && sx < w + 12 && sy > -12 && sy < h + 12) {
      ctx.strokeStyle = '#ffe08a';
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(sx, sy, 5, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(sx, sy - 8); ctx.lineTo(sx, sy + 8); ctx.moveTo(sx - 8, sy); ctx.lineTo(sx + 8, sy); ctx.stroke();
    }
  }

  // 绘制玩家（非操控时位于中心；操控时显示玩家真实位置）
  const playerSx = controlling ? cx + (p.body.position.x - px) * scale : cx;
  const playerSy = controlling ? cy + (p.body.position.z - pz) * scale : cy;
ctx.fillStyle = '#1a6ab8';
ctx.beginPath();
ctx.arc(playerSx, playerSy, 5, 0, Math.PI * 2);
ctx.fill();
ctx.strokeStyle = '#ffffff';
ctx.lineWidth = 1.5;
ctx.stroke();

// 玩家朝向线
ctx.strokeStyle = 'rgba(26,106,184,0.9)';
ctx.lineWidth = 2;
ctx.beginPath();
ctx.moveTo(playerSx, playerSy);
ctx.lineTo(playerSx + Math.sin(this.engine.cameraCtl.yaw) * 14, playerSy - Math.cos(this.engine.cameraCtl.yaw) * 14);
ctx.stroke();

  if (controlling) {
    ctx.fillStyle = 'rgba(10,30,50,.75)';
    ctx.fillRect(4, 4, 74, 15);
    ctx.fillStyle = '#7be8ff';
    ctx.font = '10px monospace';
    ctx.fillText('无人机视角', 8, 15);
  }
}

_renderDamageIndicator(){
  const canvas = document.getElementById('dmg-indicator');
  if (!canvas) return;
  if (canvas.width !== window.innerWidth || canvas.height !== window.innerHeight) {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  }
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const cx = canvas.width / 2;
  const cy = canvas.height / 2;

  // ★ 动态准星：随当前武器/开镜/蹲下/屏息/疼痛变化散布
  const spread = this._crosshairSpread || 0;
  const gap = 7 + Math.min(70, spread * 800);
  const len = 6;
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.95)';
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.shadowColor = 'rgba(0,0,0,0.85)';
  ctx.shadowBlur = 2;
  ctx.beginPath();
  ctx.moveTo(cx - gap - len, cy); ctx.lineTo(cx - gap, cy);
  ctx.moveTo(cx + gap, cy); ctx.lineTo(cx + gap + len, cy);
  ctx.moveTo(cx, cy - gap - len); ctx.lineTo(cx, cy - gap);
  ctx.moveTo(cx, cy + gap); ctx.lineTo(cx, cy + gap + len);
  ctx.stroke();
  // 中心点
  ctx.beginPath();
  ctx.arc(cx, cy, 1, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.fill();
  ctx.restore();

  // ★ 被无人机/技能标记的敌人：在视野里画四角括号 + 距离，而不是整块方框糊脸
  const w0 = this.world;
  if (w0 && w0.player && w0.time !== undefined) {
    const cam = this.engine.renderer.camera;
    const v = new THREE.Vector3();
    for (const e of w0.enemies) {
      if (!e.alive || !(e.markedUntil && w0.time < e.markedUntil)) continue;
      v.set(e.body.position.x, e.body.position.y + 1.4, e.body.position.z).project(cam);
      if (v.z > 1 || v.z < -1) continue;
      const sx = (v.x * 0.5 + 0.5) * canvas.width;
      const sy = (-v.y * 0.5 + 0.5) * canvas.height;
      if (sx < -40 || sx > canvas.width + 40 || sy < -40 || sy > canvas.height + 40) continue;
      const fdef = this.engine.content.get('factions', e.spec.faction);
      const color = (fdef && fdef.css) || '#ff6a6a';
      const half = 15, arm = 6;
      ctx.save();
      ctx.strokeStyle = color;
      ctx.globalAlpha = 0.85;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      // 左上
      ctx.moveTo(sx - half, sy - half + arm); ctx.lineTo(sx - half, sy - half); ctx.lineTo(sx - half + arm, sy - half);
      // 右上
      ctx.moveTo(sx + half - arm, sy - half); ctx.lineTo(sx + half, sy - half); ctx.lineTo(sx + half, sy - half + arm);
      // 左下
      ctx.moveTo(sx - half, sy + half - arm); ctx.lineTo(sx - half, sy + half); ctx.lineTo(sx - half + arm, sy + half);
      // 右下
      ctx.moveTo(sx + half - arm, sy + half); ctx.lineTo(sx + half, sy + half); ctx.lineTo(sx + half, sy + half - arm);
      ctx.stroke();
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = color;
      ctx.font = '9px ui-monospace, monospace';
      const distTxt = Math.round(Math.hypot(e.body.position.x - w0.player.body.position.x, e.body.position.z - w0.player.body.position.z)) + 'm';
      ctx.fillText(distTxt, sx - 10, sy + half + 11);
      ctx.restore();
    }
  }

  const w = this.world;
  if (!w || !w.lastHitDir || w.time - (w.lastHitTime || 0) > 1.5) return;

  // 受击弧线（相对于玩家当前的 yaw）
  const relAngle = w.lastHitDir; 
  const radius = 120;
  const alpha = Math.max(0, 1 - (w.time - w.lastHitTime) / 1.5);

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(relAngle);
  
  // 画一道红色弧线
  ctx.beginPath();
  ctx.arc(0, 0, radius, -Math.PI/2 - 0.4, -Math.PI/2 + 0.4);
  ctx.strokeStyle = `rgba(255, 50, 50, ${alpha})`;
  ctx.lineWidth = 8;
  ctx.stroke();
  
  ctx.restore();
}
// 耦合屏幕边缘光效
_updateCouplingFX(p) {
  const el = document.getElementById('fx-coupling');
  if (!el) return;
  const guard = p.protectionHold && p.coupling > 0 ? p.protection : '';
  if (el.dataset.guard !== guard) el.dataset.guard = guard;
}

 _applyVisibility(){
  const profile = this.engine.profile;
  const els = this._els;
  const p = this.world.player;

  // 血条、弹药、任务列表
  if (els.hpRow) this._setDisplay('hpRow', profile.get('hud.hpBar', true));
  if (els.ammoEl) this._setDisplay('ammoEl', profile.get('hud.ammoCounter', true));
  if (els.taskPanel) this._setDisplay('taskPanel', profile.get('hud.taskList', true));

  // ★ 状态图标 / 声纹提示由玩法预设统一控制；屏幕警报的过滤在 addAlert 内做，
  //   这样关掉“警告”时仍能看见任务/事件类提示，不会连核心被夺都看不见。
  const statusBar = document.getElementById('status-bar');
  if (statusBar) statusBar.style.display = profile.get('hud.statusIcons', true) ? '' : 'none';
  const radarCanvas = document.getElementById('sound-radar-canvas');
  if (radarCanvas) radarCanvas.style.display = profile.get('hud.soundRadar', true) ? '' : 'none';

  // 小地图
  const mapEl = document.getElementById('minimap-container');
  if (mapEl) mapEl.style.display = profile.get('visual.minimap', true) ? 'block' : 'none';

  // 命中标记
  const hitMarkerEl = document.getElementById('hit-marker');
  if (hitMarkerEl && !profile.get('visual.hitMarkers', true)) {
    hitMarkerEl.style.opacity = '0';
  }

  // 耦合条
  if (els.cpRow) {
    const show = (p && p.charSpec && p.charSpec.prazer) && profile.get('hud.cpBar', true);
    this._setDisplay('cpRow', show);
  }
}

  // ★ 小地图点开的大地图：切片/训练/Straight 都能用。
  //   街区仍走 field 的详细城市地图（可拖动缩放）；这里给工厂/战区一张能看清
  //   目标、撤离点、队友与已标记敌人的整图，不额外造第二套导航系统。
  _ensureBigMap() {
    let root = document.getElementById('bigmap');
    // 跨局时 #bigmap 还在，但旧 HUD 的按钮/ESC 处理器已经指向旧世界：重建并重绑。
    if (root && root._asakaHud !== this) {
      try { root.remove(); } catch (_) {}
      root = null;
    }
    if (root) return root;
    root = document.createElement('div');
    root.id = 'bigmap';
    root._asakaHud = this;
    root.innerHTML = '<div class="bm-card">'
      + '<div class="bm-head"><div><h3>战术地图</h3><div class="bm-sub" id="bigmap-sub"></div></div>'
      + '<button type="button" class="bm-close" id="bigmap-close">✕ 关闭</button></div>'
      + '<canvas id="bigmap-canvas" width="720" height="720"></canvas>'
      + '<div class="bm-foot">拖动 / 滚轮 · 双指缩放 · 点击标点　白：你 · 青：队友 · 金：目标 · 蓝：撤离点 · 红：已标记敌人</div>'
      + '</div>';
    document.body.appendChild(root);
    root.querySelector('#bigmap-close')?.addEventListener('click', (ev) => {
      ev.preventDefault(); ev.stopPropagation(); this.toggleBigMap(false);
    });
    root.addEventListener('pointerdown', (ev) => {
      if (ev.target === root) { ev.preventDefault(); this.toggleBigMap(false); }
    });
    this._bigmapKey = (ev) => {
      if (!ev || ev.key !== 'Escape') return;
      if (!root.classList.contains('on')) return;
      ev.preventDefault(); ev.stopPropagation();
      this.toggleBigMap(false);
    };
    // 每局一个 HUDSystem；旧局的 ESC 监听必须解掉，避免多局叠加。
    try {
      if (window.__asakaBigMapKey) window.removeEventListener('keydown', window.__asakaBigMapKey, true);
      window.__asakaBigMapKey = this._bigmapKey;
    } catch (_) {}
    window.addEventListener('keydown', this._bigmapKey, true);
    this._bindBigMapGestures(root);
    return root;
  }

  _bigmapViewState() {
    if (!this._bigmapView) this._bigmapView = { zoom: 1, panX: 0, panY: 0 };
    return this._bigmapView;
  }

  _bindBigMapGestures(root) {
    const cv = root.querySelector('#bigmap-canvas');
    if (!cv || cv._boundBigMapHud === this) return;
    cv._boundBigMapHud = this;
    const pointers = new Map();
    let drag = null;
    let pinch = null;
    const rectScale = () => {
      const r = cv.getBoundingClientRect();
      return { kx: cv.width / (r.width || 1), ky: cv.height / (r.height || 1), rect: r };
    };
    const worldAt = (clientX, clientY) => {
      const { kx, ky, rect } = rectScale();
      const x = (clientX - rect.left) * kx;
      const y = (clientY - rect.top) * ky;
      const v = this._bigmapViewState();
      const size = cv.width;
      const pad = 26;
      const mapSize = (this.world && this.world.mapSpec && this.world.mapSpec.size) || 480;
      const scale = (size - pad * 2) / mapSize * v.zoom;
      return {
        x: (x - size / 2 - v.panX) / scale,
        z: (y - size / 2 - v.panY) / scale,
      };
    };
    const clampPan = () => {
      const v = this._bigmapViewState();
      const lim = Math.max(0, (cv.width / 2 - 26) * (v.zoom - 1));
      v.panX = Math.max(-lim, Math.min(lim, v.panX));
      v.panY = Math.max(-lim, Math.min(lim, v.panY));
    };
    cv.addEventListener('pointerdown', (ev) => {
      ev.preventDefault(); ev.stopPropagation();
      try { cv.setPointerCapture(ev.pointerId); } catch (_) {}
      pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      if (pointers.size === 1) {
        const v = this._bigmapViewState();
        drag = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, panX: v.panX, panY: v.panY, moved: 0 };
        pinch = null;
      } else if (pointers.size === 2) {
        drag = null;
        const [a, b] = [...pointers.values()];
        pinch = { d: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), zoom: this._bigmapViewState().zoom };
      }
    });
    cv.addEventListener('pointermove', (ev) => {
      if (!pointers.has(ev.pointerId)) return;
      ev.preventDefault();
      pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      const v = this._bigmapViewState();
      if (pointers.size >= 2 && pinch) {
        const [a, b] = [...pointers.values()];
        const d = Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
        v.zoom = Math.max(1, Math.min(5, pinch.zoom * (d / pinch.d)));
        clampPan();
        this._drawBigMap();
        return;
      }
      if (drag && drag.id === ev.pointerId) {
        const { kx, ky } = rectScale();
        const dx = (ev.clientX - drag.x) * kx;
        const dy = (ev.clientY - drag.y) * ky;
        drag.moved = Math.max(drag.moved, Math.abs(dx) + Math.abs(dy));
        v.panX = drag.panX + dx;
        v.panY = drag.panY + dy;
        clampPan();
        this._drawBigMap();
      }
    });
    const release = (ev) => {
      const wasDrag = drag && drag.id === ev.pointerId ? drag : null;
      pointers.delete(ev.pointerId);
      if (pointers.size === 0) {
        drag = null; pinch = null;
        if (wasDrag && wasDrag.moved < 6 && this.world) {
          const p = worldAt(ev.clientX, ev.clientY);
          const old = this.world._userWaypoint;
          if (old && Math.hypot(old.x - p.x, old.z - p.z) < 2) this.world._userWaypoint = null;
          else this.world._userWaypoint = { x: p.x, z: p.z };
          this._drawBigMap();
        }
      } else if (pointers.size === 1) {
        const [id, pt] = [...pointers.entries()][0];
        const v = this._bigmapViewState();
        drag = { id, x: pt.x, y: pt.y, panX: v.panX, panY: v.panY, moved: 0 };
        pinch = null;
      }
    };
    cv.addEventListener('pointerup', release);
    cv.addEventListener('pointercancel', release);
    cv.addEventListener('wheel', (ev) => {
      ev.preventDefault(); ev.stopPropagation();
      const v = this._bigmapViewState();
      v.zoom = Math.max(1, Math.min(5, v.zoom * (ev.deltaY < 0 ? 1.18 : 0.85)));
      clampPan();
      this._drawBigMap();
    }, { passive: false });
  }

  toggleBigMap(open) {
    const root = this._ensureBigMap();
    const want = (open === undefined) ? !root.classList.contains('on') : !!open;
    if (!want) {
      root.classList.remove('on');
      if (this._bigmapPaused && this.world) {
        this._bigmapPaused = false;
        try { this.world.resume(); } catch (_) {}
      }
      // PC：关图后把鼠标交回视角（手机不需要）。
      const app = this.engine && this.engine.app;
      if (this.world && !this.world.paused && !this.world._storyPlaying
          && (!app || app.platform !== 'mobile')) {
        try { this.world.engine.input.requestPointerLock?.(); } catch (_) {}
      }
      return false;
    }
    if (!this.world || !this.world.player) return false;
    if (this.world._storyPlaying) return false;
    if (this.world.running && !this.world.paused) {
      try { this.world.pause(); this._bigmapPaused = true; } catch (_) { this._bigmapPaused = false; }
    }
    const sub = document.getElementById('bigmap-sub');
    if (sub) {
      const ms = this.world.mapSpec || {};
      let name = ms.name || ms.id || '';
      try { if (ms.name) name = this.engine.i18n.t(ms.name); } catch (_) {}
      sub.textContent = name + ' · 目标 / 撤离点 / 队友';
    }
    root.classList.add('on');
    this._drawBigMap();
    if (document.pointerLockElement) { try { document.exitPointerLock(); } catch (_) {} }
    return true;
  }

  _drawBigMap() {
    const canvas = document.getElementById('bigmap-canvas');
    const w = this.world;
    if (!canvas || !w) return;
    const ctx = canvas.getContext('2d');
    const size = canvas.width;
    const pad = 26;
    const mapSize = (w.mapSpec && w.mapSpec.size) || 480;
    const view = this._bigmapViewState();
    const scale = (size - pad * 2) / mapSize * view.zoom;
    const mw = mapSize * scale;
    const ox = size / 2 - mw / 2 + view.panX;
    const oy = size / 2 - mw / 2 + view.panY;
    const P = (x, z) => ({ x: ox + (x + mapSize / 2) * scale, y: oy + (z + mapSize / 2) * scale });

    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = '#070a0e';
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = '#0d1117';
    ctx.fillRect(ox, oy, mw, mw);
    ctx.strokeStyle = 'rgba(150,190,230,.25)';
    ctx.strokeRect(ox, oy, mw, mw);

    // 网格：每 20m 一条
    ctx.strokeStyle = 'rgba(120,150,180,.10)';
    ctx.lineWidth = 1;
    for (let g = -mapSize / 2; g <= mapSize / 2; g += 20) {
      const a = P(g, -mapSize / 2), b = P(g, mapSize / 2);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      const c = P(-mapSize / 2, g), d = P(mapSize / 2, g);
      ctx.beginPath(); ctx.moveTo(c.x, c.y); ctx.lineTo(d.x, d.y); ctx.stroke();
    }

    // 障碍/墙
    ctx.fillStyle = 'rgba(150,165,182,.34)';
    for (const o of (w.obstacles || [])) {
      const b = o && o.body;
      if (!b || !b.position) continue;
      const hw = b.halfW || 0, hd = b.halfD || 0;
      if (hw <= 0 || hd <= 0) continue;
      const q = P(b.position.x - hw, b.position.z - hd);
      ctx.fillRect(q.x, q.y, hw * 2 * scale, hd * 2 * scale);
    }

    if(w.layout?.raid?.zones){
      ctx.save();ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.font='bold '+Math.min(17,Math.max(10,scale*3))+'px sans-serif';
      for(const zone of w.layout.raid.zones){
        const q=P(zone.x,zone.z),label=zone.code+' '+zone.name;
        ctx.strokeStyle='#658896aa';ctx.lineWidth=1;
        ctx.strokeRect(q.x-zone.w*scale/2,q.y-zone.d*scale/2,zone.w*scale,zone.d*scale);
        ctx.lineWidth=4;ctx.strokeStyle='#07101a';ctx.strokeText(label,q.x,q.y);
        ctx.fillStyle='#f3e6b9';ctx.fillText(label,q.x,q.y);
      }
      for(const v of w.fleet||[]){
        const q=P(v.mesh.position.x,v.mesh.position.z);
        if(v.hp&&!v.hostile){ctx.fillStyle='#83f6c0';ctx.fillText(v.name,q.x,q.y-12);}
      }
      for(const t of w.layout.raid.terminals){
        const q=P(t.x,t.z),raid=w.raidDirector;
        const active=raid?.[t.id] || (t.id==='dispatch' && raid?.rail);
        const until=t.id==='coolant'?raid?.steamUntil:t.id==='interlock'?raid?.interlockUntil:0;
        const timer=until>w.time?'  '+Math.ceil(until-w.time)+'s':'';
        const floor=t.y>5?'3F':t.y>2?'2F':'1F';
        const label=(active?'✓ ':floor+' ')+t.label.split(' · ')[0]+timer;
        const tint=timer?'#ffc873':active?'#91acaa':'#68e0ff';
        const width=ctx.measureText(label).width+12;
        const y=q.y+19;
        ctx.fillStyle='#081923ed';ctx.fillRect(q.x-width/2,y-9,width,18);
        ctx.fillStyle=tint;ctx.fillRect(q.x-2,q.y-2,4,4);
        ctx.fillRect(q.x-1,q.y+2,2,8);
        ctx.fillText(label,q.x,y);
      }
      ctx.restore();
    }
    // POI
    for (const poi of (w.pois || [])) {
      if (!poi) continue;
      const q = P(poi.x, poi.z);
      if (poi.type === 'mission') {
        ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(Math.PI / 4);
        ctx.fillStyle = 'rgba(255,211,107,.95)';
        ctx.fillRect(-7, -7, 14, 14);
        ctx.strokeStyle = '#fff1c0'; ctx.lineWidth = 1.5;
        ctx.strokeRect(-7, -7, 14, 14);
        ctx.restore();
      } else if (poi.type === 'container') {
        ctx.fillStyle = poi.color || 'rgba(212,184,120,.8)';
        ctx.fillRect(q.x - 3, q.y - 3, 6, 6);
      }
    }

    // 撤离点
    for (const ex of (w.extracts || [])) {
      if (!ex) continue;
      const q = P(ex.x, ex.z);
      ctx.beginPath(); ctx.arc(q.x, q.y, 11, 0, Math.PI * 2);
      ctx.strokeStyle = ex.locked ? 'rgba(255,110,110,.85)' : 'rgba(90,210,255,.95)';
      ctx.lineWidth = 2.4; ctx.stroke();
      ctx.fillStyle = ex.locked ? 'rgba(255,110,110,.18)' : 'rgba(90,210,255,.22)';
      ctx.fill();
      ctx.fillStyle = '#bfe8ff';
      ctx.font = '11px -apple-system,"PingFang SC","Microsoft YaHei",sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(ex.locked ? '撤离点 · 未解锁' : '撤离点', q.x, q.y - 17);
    }

    // 已标记敌人（与 HUD 小地图同一规则：没标记就不显示）
    for (const e of (w.enemies || [])) {
      if (!e || !e.alive || !e.body) continue;
      if (!(e.markedUntil && w.time < e.markedUntil)) continue;
      const q = P(e.body.position.x, e.body.position.z);
      const fdef = this.engine.content.get('factions', e.spec && e.spec.faction);
      ctx.fillStyle = (fdef && fdef.css) || '#ff3b3b';
      ctx.beginPath(); ctx.arc(q.x, q.y, 5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 1; ctx.stroke();
    }

    // 队友
    for (const a of (w.allies || [])) {
      if (!a || !a.alive || !a.body) continue;
      const q = P(a.body.position.x, a.body.position.z);
      const downed = a.status && a.status.isDowned && a.status.isDowned();
      ctx.fillStyle = (downed || a.isBetrayed) ? '#ff6b6b' : '#51e08a';
      ctx.beginPath(); ctx.arc(q.x, q.y, 6, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(220,255,240,.9)'; ctx.lineWidth = 1.2; ctx.stroke();
    }

    // 玩家
    const p = w.player;
    if (p && p.body) {
      const q = P(p.body.position.x, p.body.position.z);
      ctx.save();
      ctx.translate(q.x, q.y);
      ctx.rotate(p.angle || 0);
      ctx.beginPath();
      ctx.moveTo(0, -13); ctx.lineTo(8, 10); ctx.lineTo(0, 5); ctx.lineTo(-8, 10);
      ctx.closePath();
      ctx.fillStyle = '#ffffff'; ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,.9)'; ctx.lineWidth = 1.6; ctx.stroke();
      ctx.restore();
    }

    // 用户标点
    if (w._userWaypoint) {
      const q = P(w._userWaypoint.x, w._userWaypoint.z);
      ctx.strokeStyle = '#ffe08a'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(q.x, q.y, 9, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(q.x, q.y - 14); ctx.lineTo(q.x, q.y + 14);
      ctx.moveTo(q.x - 14, q.y); ctx.lineTo(q.x + 14, q.y); ctx.stroke();
    }

    // 指北
    ctx.fillStyle = '#8fa3b6';
    ctx.font = '13px ui-monospace,monospace';
    ctx.textAlign = 'center';
    ctx.fillText('N', size / 2, 18);
  }

  _setDisplay(key, show){
    const cacheKey = 'display:' + key;
    if (this._cache[cacheKey] === show) return;
    this._cache[cacheKey] = show;
    const el = this._els[key];
    if (el) el.style.display = show ? '' : 'none';
  }
   
  _renderEffects(p) {
  if (!this.engine.profile.get('hud.statusIcons', true)) {
    if (this._lastEffectSig !== 'off') { this._lastEffectSig = 'off'; const bar = document.getElementById('status-bar'); if (bar) bar.innerHTML = ''; }
    return;
  }
  const el = document.getElementById('status-bar');
  if (!el) return;
  if (!p.status) { el.innerHTML = ''; this._lastEffectSig = ''; return; }
  
  // 效果列表/强度变化才重建 DOM；剩余时间每帧只更新透明度，避免闪烁
  const sig = Array.from(p.status.effects.entries()).map(([id, eff]) => id + ':' + eff.strength).join(',');
  if (this._lastEffectSig !== sig) {
    this._lastEffectSig = sig;
    let html = '';
    for (const [id, eff] of p.status.effects) {
      const def = this.engine.content.get('effects', id);
      if (!def) continue;
      const cls = def.positive ? 'pos' : 'neg';
      const lvTag = eff.strength > 1 ? `<span style="font-size:10px;font-weight:700">Lv${Math.round(eff.strength)}</span>` : '';
      const partTag = id === 'burning' && p.status.burningParts
        ? ' · ' + Object.entries(p.status.burningParts).map(([pt, lv]) => ({ head: '头', thorax: '胸', abdomen: '腹', larm: '臂', legs: '腿', ear: '覆耳羽', tail: '尾' }[pt] || pt) + 'Lv' + lv).join('/')
        : '';
      html += `<div class="status-chip ${cls}" data-eid="${this._esc(id)}" title="${this._esc(def.name + (eff.strength > 1 ? ' Lv' + Math.round(eff.strength) : '') + partTag)}">${def.icon}${lvTag}</div>`;
    }
    el.innerHTML = html;
  }
  // ★ 屏幕最下方效果图标透明度随剩余时间占比衰减
  for (const chip of el.children) {
    const id = chip.dataset.eid;
    const eff = p.status.effects.get(id);
    if (!eff) { chip.style.opacity = '0'; continue; }
    const maxD = Math.max(0.01, eff.maxDuration || eff.duration || 1);
    const ratio = eff.persistent || maxD > 900 ? 1 : Math.max(0.12, Math.min(1, eff.duration / maxD));
    chip.style.opacity = String(0.28 + 0.72 * ratio);
    chip.style.filter = ratio < 0.25 ? 'grayscale(.35)' : '';
  }
  }

  _renderExtinguishBtn(p) {
    const btn = document.getElementById('extinguish-btn');
    if (!btn) return;
    if (!this._extinguishBound) {
      this._extinguishBound = true;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (this.world) this.world._startExtinguish();
      });
    }
    const has = !!(p && p.status && p.status.hasEffect('burning') && !p.status.isDowned());
    const busy = !!(this.world.actionProcess && (this.world.actionProcess.isRunning('extinguish') || this.world.actionProcess.isRunning('fiber')));
    btn.style.display = (has && !busy) ? 'block' : 'none';
  }

  _renderThrowArmBtn(p) {
    const btn = document.getElementById('throwable-arm-btn');
    if (!btn) return;
    if (!this._armBtnBound) {
      this._armBtnBound = true;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (this.world) this.world._armThrowable(this.world.player);
      });
    }
    const def = p && p.activeThrowable ? this.engine.content.get('nade', p.activeThrowable) : null;
    const isTimed = !!(def && def.trigger === 'timed');
    const show = !!(p && p.alive && isTimed && !(p.status && p.status.isDowned()));
    btn.style.display = show ? 'block' : 'none';
    if (!show) return;
    if (p._throwPinPulled) {
      btn.textContent = `保险已解除 · ${Math.max(0, p._throwFuse || 0).toFixed(1)}s`;
      btn.disabled = true;
      btn.style.background = 'rgba(90,40,40,.75)';
      btn.style.borderColor = 'rgba(255,120,120,.45)';
      btn.style.color = '#ffb0a0';
    } else {
      btn.textContent = '解除保险';
      btn.disabled = false;
      btn.style.background = 'rgba(150,40,40,.82)';
      btn.style.borderColor = 'rgba(255,120,120,.8)';
      btn.style.color = '#ffe0e0';
    }
  }

  _renderHazardOverlay(p) {
    let el = document.getElementById('hazard-overlay');
    if (!el) {
      el = document.createElement('div');
      el.id = 'hazard-overlay';
      document.body.appendChild(el);
    }
    const burning = !!(p && p.status && p.status.hasEffect('burning'));
    const fiber = !!(p && p.status && p.status.hasEffect('fiber_acute'));
    const bleedEff = (p && p.status && p.status.effects) ? p.status.effects.get('bleeding') : null;
    const bleeding = !!bleedEff;
    const bleedLv = bleeding ? Math.max(1, Math.min(4, bleedEff.strength || 1)) : 0;
    el.classList.toggle('burning', burning);
    el.classList.toggle('bleeding', !burning && bleeding);
    el.classList.toggle('fiber', !burning && !bleeding && fiber);
    el.style.opacity = burning ? '0.82'
      : (bleeding ? String(Math.min(0.62, 0.24 + bleedLv * 0.1))
        : (fiber ? '0.55' : '0'));
  }

  _renderTacticalState(p) {
    const el = document.getElementById('tactical-state');
    if (!el || !p) return;
    const lean = p.leanAmount || 0;
    const chips = [];
    if (p.prone) chips.push(['卧姿', true, '']);
    else if (p.isCrouching) chips.push(['蹲伏', true, '']);
    if (p.bracing) chips.push(['依托', true, '']);
    // ★ 身体稳定性/击倒状态：让玩家知道“为什么准星突然散/不能操作”。
    const stab = (p._stability === undefined ? 1 : p._stability);
    if (this.world.time < (p._knockdownUntil || 0)) chips.push(['击倒', true, 'warn']);
    else if (stab < 0.7) chips.push([`失衡 ${Math.round((1 - stab) * 100)}%`, true, 'warn']);
    if ((this.world._sprintProgress || 0) > 0.45) chips.push(['疾跑', true, '']);
    if (p.ads) chips.push(['开镜', true, '']);
    if (p.holdingBreath) chips.push(['屏息', true, '']);
    if (lean < -0.12) chips.push(['左倾', true, '']);
    else if (lean > 0.12) chips.push(['右倾', true, '']);
    if (p._throwAiming) {
      const fuse = p._throwPinPulled ? ` · ${(p._throwFuse || 0).toFixed(1)}s` : '';
      chips.push([`投掷蓄力 ${Math.round((p._throwCharge || 0) * 100)}%${fuse}`, true, 'warn']);
    }
    if (p._controllingDrone) chips.push(['无人机操控', true, '']);
    // 只有内容变化才重建
    const sig = chips.map(c => c[0]).join('|');
    if (this._tacSig !== sig) {
      this._tacSig = sig;
      el.innerHTML = chips.map(([name, on, cls]) => `<div class="tac-chip ${on ? 'on' : ''} ${cls}">${name}</div>`).join('');
    }
  }
   
   _updateTrainingHUD(){
    const w = this.world;
    const panel = document.getElementById('training-attack-panel');
    const btn = document.getElementById('training-settings-btn');
    const isTraining = !!(w && w.training);
    const hudRoot = document.getElementById('hud');
    if (hudRoot) hudRoot.classList.toggle('training-mode', isTraining);
    if (btn) btn.style.display = isTraining ? 'block' : 'none';
    // 人偶详情与攻击面板独立：即使关闭攻击数据面板，靠近人偶仍要看详情
    this._updateDummyInfoPanel(w);
    if (!panel) return;
    if (!isTraining) { panel.style.display = 'none'; return; }
    panel.style.display = w.training.showAttackPanel ? 'block' : 'none';
    if (!w.training.showAttackPanel) return;
    const st = w.trainingStats || { hits: 0, damage: 0, lastDamage: 0, lastTtk: null, fightStart: 0 };
    const shots = w.stats.shots || 0;
    const hitRate = shots > 0 ? Math.min(100, Math.round(st.hits / shots * 100)) : 0;
    const fightTime = st.fightStart > 0 ? Math.max(0.01, w.time - st.fightStart) : 0;
    const dps = fightTime > 0 ? Math.round(st.damage / fightTime) : 0;
    const body = document.getElementById('training-attack-body');
    if (body) {
      body.innerHTML =
        '射击 <b>' + shots + '</b> · 命中 <b>' + st.hits + '</b> · 命中率 <b>' + hitRate + '%</b><br>' +
        '累计伤害 <b>' + Math.round(st.damage) + '</b> J · DPS <b>' + dps + '</b><br>' +
        '上次伤害 <b>' + Math.round(st.lastDamage) + '</b> J · 击杀 <b>' + (st.kills || 0) + '</b><br>' +
        '上次 TTK <b>' + (st.lastTtk != null ? st.lastTtk.toFixed(2) + 's' : '—') + '</b>';
    }
  }

  _esc(s){
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[c]));
  }

  _updateDummyInfoPanel(w){
    const panel = document.getElementById('dummy-info-panel');
    if (!panel) return;
    if (!w || !w.training || !w.player || !w.player.body) {
      panel.style.display = 'none';
      this._dummyInfoSig = '';
      return;
    }
    let best = null;
    let bestDist = 6.5;
    for (const e of w.enemies) {
      if (!e.alive || !e.trainingDummy || !e.body) continue;
      const d = Math.hypot(
        w.player.body.position.x - e.body.position.x,
        w.player.body.position.z - e.body.position.z
      );
      if (d < bestDist) { best = e; bestDist = d; }
    }
    if (!best || !best.status) {
      panel.style.display = 'none';
      this._dummyInfoSig = '';
      return;
    }
    let edit=panel.querySelector('[data-dummy-edit]');
    if(!edit){
      edit=document.createElement('button');
      edit.dataset.dummyEdit='';
      edit.className='icon-btn';
      edit.textContent='设置此人偶';
      panel.prepend(edit);
    }
    if(this._rangeDummy!==best){
      this._rangeDummy=best;
      edit.onclick=()=>this.engine.app._openTrainingModal(best);
    }
    const st = best.status;
    const slotNames = { shell: '头盔壳', visor: '面罩', fiber: '纤维', plate: '插板' };
    const tableMap = { shell: 'helmetShell', visor: 'helmetVisor', fiber: 'vestFiber', plate: 'vestPlate' };
    const gearLines = [];
    for (const slot of ['shell', 'visor', 'fiber', 'plate']) {
      const piece = best.armor && best.armor[slot];
      if (!piece || piece.lv <= 0) {
        gearLines.push(slotNames[slot] + '：—');
        continue;
      }
      const def = piece.defId ? this.engine.content.get(tableMap[slot], piece.defId) : null;
      const name = def ? this.engine.i18n.t(def.name) : ('Lv' + piece.lv);
      const pct = piece.max > 0 ? Math.round(piece.dur / piece.max * 100) : 0;
      gearLines.push(slotNames[slot] + '：' + this._esc(name) + ' <b>' + pct + '%</b>');
    }
    const effList = [];
    for (const [id, eff] of st.effects) {
      const def = this.engine.content.get('effects', id);
      if (!def) continue;
      effList.push((def.icon || '•') + this.engine.i18n.t(def.name) + (eff.strength > 1 ? '×' + Math.round(eff.strength) : ''));
    }
    const effText = effList.length ? effList.join(' · ') : '无';
    const hp = Math.round(st.healthQuality);
    const blood = Math.round(st.blood);
    const name = this.engine.i18n.t(best.spec.name);
    const dist = Math.round(bestDist * 10) / 10;
    const sig = [name, hp, blood, effText, gearLines.join('|'), dist.toFixed(1), best.isDownedState ? 1 : 0].join('~');
    if (sig === this._dummyInfoSig) { panel.style.display = 'block'; return; }
    this._dummyInfoSig = sig;
    const body = document.getElementById('dummy-info-body');
    if (body) {
      body.innerHTML =
        '<div style="color:#ffe8b0;font-weight:800">' + this._esc(name) + ' · ' + dist.toFixed(1) + 'm</div>' +
        '<div>状态：<b>' + this._esc(st.getHealthText()) + '</b>　健康度 <b>' + hp + '%</b></div>' +
        '<div>血液：<b>' + blood + ' / ' + st.maxBlood + ' ml</b></div>' +
        '<div style="margin-top:3px;color:#8fb0d8">护具</div>' +
        '<div>' + gearLines.join('<br>') + '</div>' +
        '<div style="margin-top:3px;color:#8fb0d8">异常状态</div>' +
        '<div style="color:#ffb0a0">' + this._esc(effText) + '</div>';
    }
    panel.style.display = 'block';
  }

  _renderArmor() {
  const p = this.world.player;
  if (!p || !p.armor) return;
  const slots = ['shell', 'visor', 'fiber', 'plate'];
  const cells = document.querySelectorAll('#armor-row .armor-cell');
  for (let i = 0; i < cells.length && i < slots.length; i++) {
    const cell = cells[i];
    const a = p.armor[slots[i]];
    const bar = cell.querySelector('.armor-bar > i');
    const lv  = cell.querySelector('.armor-lv');

    if (!a || !a.lv) {
      cell.classList.add('empty');
      cell.classList.remove('broken');
      if (bar) bar.style.width = '0%';
      if (lv) lv.textContent = '—';
      continue;
    }

    cell.classList.remove('empty');
    const max = a.max || 100;
    const pct = Math.max(0, Math.min(100, (a.dur / max) * 100));
    const broken = pct <= 0;
    cell.classList.toggle('broken', broken);

    if (bar) {
      bar.style.width = pct + '%';
      let color;
      if (broken)            color = 'linear-gradient(90deg,#8a2020,#c04040)';
      else if (pct > 60)     color = 'linear-gradient(90deg,#6fe07a,#a8e05a)';
      else if (pct > 30)     color = 'linear-gradient(90deg,#ffd93d,#ffe880)';
      else                   color = 'linear-gradient(90deg,#ff6b4a,#ff9a6a)';
      bar.style.background = color;
    }
    if (lv) lv.textContent = broken ? '断' : ('Lv' + a.lv);
  }
}

  _renderSkillBar(p){
    const el = document.getElementById('skill-bar');
    if (!el || !p || !p.skills) return;
    const ICONS = { drone: '🛸', inspire: '🎖', srdispte: '🌪', catleap: '🐾', hate: '🔥', suppress: '🎯', radiantReturn: '💎', backflash: '✨', jump: '↗', aimbuff: '🎯', dash: '💨', rally: '🎖', shield: '🛡', taunt: '📢' };
    if (!this._skillBarBuilt || el.children.length !== p.skills.length) {
      el.innerHTML = p.skills.map((sk) =>
        `<div class="skill-slot"><span class="sk-icon"></span><span class="sk-name"></span><span class="sk-cd"></span></div>`
      ).join('');
      this._skillBarBuilt = true;
    }
    p.skills.forEach((sk, i) => {
      const slotEl = el.children[i];
      if (!slotEl) return;
      const iconEl = slotEl.querySelector('.sk-icon');
      const nameEl = slotEl.querySelector('.sk-name');
      const cdEl = slotEl.querySelector('.sk-cd');
      const icon = ICONS[sk.id] || '✦';
      if (iconEl && iconEl.textContent !== icon) iconEl.textContent = icon;
      const name = this.engine.i18n.t(sk.def.name);
      if (nameEl && nameEl.textContent !== name) nameEl.textContent = name;
      const desc = sk.def.desc ? this.engine.i18n.t(sk.def.desc) : '';
      const tip = name + (desc ? '\n' + desc : '') +
        (sk.def.cost ? '\n耦合消耗：' + sk.def.cost + (sk.def.drain ? ' + ' + sk.def.drain + '/s' : '') : '');
      slotEl.title = tip;
      let cdTxt = '';
      if (sk.def.maxCharges) {
        cdTxt = (sk.charges || 0) + '/' + sk.def.maxCharges + (sk.ready ? '' : ' · ' + Math.ceil(sk.cd) + 's');
      } else if (!sk.ready) {
        cdTxt = Math.ceil(sk.cd) + 's';
      }
      if (cdEl && cdEl.textContent !== cdTxt) cdEl.textContent = cdTxt;
      slotEl.classList.toggle('ready', !!sk.ready);
    });
  }

  _renderFiberBtn(p){
    const btn = document.getElementById('fiber-pull-btn');
    if (!btn) return;
    if (!this._fiberBound) {
      this._fiberBound = true;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (this.world) this.world._startFiberPull();
      });
    }
    const has = !!(p && p.status && p.status.hasEffect('fiber_acute') && !p.status.isDowned());
    const pulling = !!(this.world.actionProcess && (this.world.actionProcess.isRunning('fiber') || this.world.actionProcess.isRunning('extinguish')));
    btn.style.display = (has && !pulling) ? 'block' : 'none';
    if (has && !pulling && btn.textContent !== '拔除玻纤') btn.textContent = '拔除玻纤';
  }

  _renderWeaponBar() {
  const el = document.getElementById('weapon-bar');
  if (!el) return;
  const p = this.world.player;
  if (!p || !p.weapons) { el.innerHTML = ''; this._weaponBarSig = ''; return; }

  const i18n = this.engine.i18n;
  const slots = [
    { id: 'primary',   label: i18n.t('ui.weaponbar.primary'),   key: '1' },
    { id: 'secondary', label: i18n.t('ui.weaponbar.secondary'), key: '2' },
    { id: 'melee',     label: i18n.t('ui.weaponbar.melee'),     key: '3' },
    { id: 'fist',      label: i18n.t('ui.weaponbar.fist'),      key: '0' },
  ];

  // ★ 旧版每帧重建 innerHTML + 重绑 pointerdown：60fps 下每秒 60 次 DOM 替换，
  //   点击瞬间节点被换掉会“点了没反应”。这里只在槽位/当前武器/投掷物/语言变化时重建。
  if (!el.firstChild) this._weaponBarSig = '';
  const sig = [
    i18n.currentCode || 'zh-CN',
    p.activeSlot || '',
    p.activeThrowable || '',
    ...slots.map(s => {
      const w = s.id === 'fist' ? p.fist : p.weapons[s.id];
      return s.id + ':' + (w && w.def ? w.def.id : '');
    }),
  ].join('|');
  if (sig === this._weaponBarSig) return;
  this._weaponBarSig = sig;

  let html = '';
  for (const s of slots) {
    const weapon = s.id === 'fist' ? p.fist : p.weapons[s.id];
    const active = p.activeSlot === s.id;
    const empty = s.id !== 'fist' && !weapon;
    const name = weapon && weapon.def ? i18n.t(weapon.def.name) : s.label;
    html += `<div class="wb-slot${active ? ' active' : ''}${empty ? ' empty' : ''}" data-slot="${s.id}">` +
            `<span class="wb-num">${s.key}</span>` +
            `<span class="wb-name">${empty ? '—' : name}</span>` +
            `</div>`;
  }
  // ★ 选中投掷物时，武器栏额外显示投掷物槽
  if (p.activeThrowable) {
    const nd = this.engine.content.get('nade', p.activeThrowable);
    const ndName = nd ? i18n.t(nd.name) : p.activeThrowable;
    html += `<div class="wb-slot active" data-slot="throw">` +
            `<span class="wb-num">💣</span>` +
            `<span class="wb-name">${ndName}</span>` +
            `</div>`;
  }
  el.innerHTML = html;

  el.querySelectorAll('.wb-slot').forEach(slotEl => {
    slotEl.addEventListener('pointerdown', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      const slotId = slotEl.dataset.slot;
      if (slotId === 'throw') {
        p.activeThrowable = null;
        p._throwAiming = false;
        if (this.world._clearThrowPreview) this.world._clearThrowPreview();
        if (this.world._removeHeldThrowable) this.world._removeHeldThrowable();
        if (this.world._log) this.world._log('退出投掷模式', 'y');
        return;
      }
      if (slotId === 'fist' || p.weapons[slotId]) {
        this.world._switchToSlot(slotId);
      }
    });
  });
}


  _renderExtractProgress(){
    const el = document.getElementById('extract-progress');
    const fill = document.getElementById('extract-fill');
    if (!el || !fill) return;
    let maxT = 0;
    for (const ex of this.world.extracts) {
      if (ex.timer > maxT) maxT = ex.timer;
    }
    if (maxT > 0) {
      el.classList.add('on');
      fill.style.width = (maxT / COMBAT.EXTRACT_TIME * 100) + '%';
    } else {
      el.classList.remove('on');
      fill.style.width = '0%';
    }
  }

  _setText(id, text){
    if (this._cache[id] === text) return;
    const el = document.getElementById(id);
    if (el) el.textContent = text;
    this._cache[id] = text;
  }

  _setStyle(id, prop, value){
    const key = id + ':' + prop;
    if (this._cache[key] === value) return;
    const el = document.getElementById(id);
    if (el) el.style[prop] = value;
    this._cache[key] = value;
  }

  // ★ 开火模式按钮：只显示在有多种模式的枪械上，点一下轮换
  _setFireModeBtn(cw){
    const btn = document.getElementById('fire-mode-btn');
    if (!btn) return;
    if (!this._fireModeBound) {
      this._fireModeBound = true;
      btn.addEventListener('pointerdown', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        if (this.world) this.world._cycleFireMode();
      });
    }
    const modes = cw ? (cw.fireModes || []) : [];
    // 所有枪械都显示开火模式，即使只有一种模式，也让玩家知道当前默认是什么
    const show = !!(cw && !cw.isFist && !(cw.def && cw.def.melee));
    btn.style.display = show ? '' : 'none';
    if (show) {
      const mode = cw.fireMode || (modes[0] || (cw.def && cw.def.auto ? 'auto' : 'semi'));
      const label = this.world._fireModeLabel(mode);
      if (btn.textContent !== label) btn.textContent = label;
      btn.title = modes.length > 1 ? '点击切换开火模式' : '当前开火模式（不可切换）';
      btn.style.cursor = modes.length > 1 ? 'pointer' : 'default';
      btn.style.opacity = modes.length > 1 ? '1' : '.78';
      btn.style.pointerEvents = modes.length > 1 ? 'auto' : 'none';
    }
  }

  /* ===================== 战场状态标签 =====================
     让玩家一眼看懂“他为什么站着不动”：换弹、没弹、救治、包扎、
     眩晕、倒地、投掷、整备、敌对。只显示 24m 内，避免满屏字。
     ======================================================== */
  // ★ 已取消 AI 头顶状态机文字：玩家通过动作/枪声/姿态判断 AI，
  //   不再在单位头顶挂“换弹/搜索/救治”等调试牌。
  _renderAIStatus(){
    const old = typeof document !== 'undefined' && document.getElementById('ai-status-layer');
    if (old) old.style.display = 'none';
  }
}

/* ============================================================
   [5] GameWorld
   ============================================================ */
// 旧存档迁移：插板原本占独立 vestPlate 槽，现在必须并进护甲纤维的子槽。
// 放在模块级，让大厅（尚未创建 GameWorld）也能在加载存档后立刻迁移，
// 否则玩家在配装页会看到一件“详情里没有插板、也拿不出来”的护甲。
