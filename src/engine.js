import {glove} from './combatVisuals.js';
import {stanceTransform} from './stance.js';
import { dressActor, looks } from './castModel.js';
/* ============================================================
   LaiAsaka Engine · Core
   v3.0.0 · © 2026 ZpycuA · 游戏代码 Apache-2.0 · 游戏资产 CC BY-NC 4.0
   ------------------------------------------------------------
   定位：轻量级第三人称射击 / 撤离玩法专用内核。

   内核负责机制（事件、循环、物理、渲染、输入、音频、存档），
   题材负责内容（武器、敌人、地图、模式），
   两者通过注册表解耦：content.js 注册内容，modes.js 注册玩法，
   game.js 承载应用逻辑。

   因此本文件不含任何硬编码玩法，默认资产与校验按本题材提供，
   均可被外部注册覆盖。

   
   模块清单：
     [0]  工具函数
     [1]  EventBus
     [2]  ObjectPool
     [3]  SpatialHash
     [4]  FixedLoop（含 TimeScale）
     [5]  I18nSystem
     [6]  ContentRegistry
     [7]  SaveSystem
     [8]  VirtualJoystick
     [9]  InputSystem（键鼠 + 触屏 + 摇杆）
     [10] PerformanceMonitor
     [11] Renderer3D
     [12] MeshFactory（含默认 builders）
     [13] SceneManager
     [14] CameraController
     [15] Body
     [16] PhysicsWorld（重力/碰撞/射线/睡眠/事件）
     [17] AudioSystem（完整 Web Audio 实现）
     [18] Loader（完整 GLTF/Texture/Audio/JSON 实现）
     [19] DevConsole（完整命令/自动补全/历史）
     [20] ModeRegistry
     [20.5]ProfileSystem（玩法操作难度预设）
     [21] Engine（总装）
     [22] 导出
   ============================================================ */

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { ThermalProjector } from './thermal.js';
import { setModelQuality, modelQuality, lodSegments, lodDetailEnabled, detectDefaultQuality } from './quality.js';

/* ============================================================
   [0] 工具函数
   ============================================================ */
const TAU = Math.PI * 2;

const clamp   = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp    = (a, b, t) => a + (b - a) * t;
const rand    = (a, b) => a + Math.random() * (b - a);
const randi   = (a, b) => Math.floor(a + Math.random() * (b - a + 1));
const pick    = arr => arr[(Math.random() * arr.length) | 0];
const dist    = (ax, az, bx, bz) => Math.hypot(bx - ax, bz - az);
const distSq  = (ax, az, bx, bz) => (bx - ax) ** 2 + (bz - az) ** 2;

const angDiff = (a, b) => {
  let d = (a - b) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
};

const $  = id  => (typeof document !== 'undefined' ? document.getElementById(id) : null);
const $$ = sel => (typeof document !== 'undefined' ? Array.from(document.querySelectorAll(sel)) : []);

const isNum = v => typeof v === 'number' && isFinite(v);
const safeNum = (v, d) => isNum(v) ? v : (isNum(d) ? d : 0);

const deepCopy = obj => {
  try { return JSON.parse(JSON.stringify(obj)); }
  catch (e) { return obj; }
};

const deepMerge = (target, source) => {
  if (!source || typeof source !== 'object') return target;
  for (const k in source) {
    if (Array.isArray(source[k])) {
      target[k] = source[k].slice();
    } else if (source[k] && typeof source[k] === 'object') {
      if (!target[k] || typeof target[k] !== 'object') target[k] = {};
      deepMerge(target[k], source[k]);
    } else {
      target[k] = source[k];
    }
  }
  return target;
};

const Utils = {
  TAU, clamp, lerp, rand, randi, pick, dist, distSq, angDiff,
  $, $$, isNum, safeNum, deepCopy, deepMerge,
};

/* ============================================================
   [1] EventBus
   ============================================================ */
class EventBus {
  constructor(){
    this._m = new Map();
    this._once = new Map();
  }
  on(name, fn){
    let s = this._m.get(name);
    if (!s) { s = new Set(); this._m.set(name, s); }
    s.add(fn);
    return () => s.delete(fn);
  }
  off(name, fn){
    const s = this._m.get(name);
    if (s) s.delete(fn);
  }
  once(name, fn){
    const off = this.on(name, (p) => { off(); fn(p); });
    return off;
  }
  emit(name, payload){
    const s = this._m.get(name);
    if (s) {
      for (const fn of [...s]) {
        try { fn(payload); } catch (e) { console.error('[bus]', name, e); }
      }
    }
    const s2 = this._once.get(name);
    if (s2) {
      this._once.delete(name);
      for (const fn of [...s2]) {
        try { fn(payload); } catch (e) { console.error('[bus:once]', name, e); }
      }
    }
  }
  clear(name){
    if (name) { this._m.delete(name); this._once.delete(name); }
    else { this._m.clear(); this._once.clear(); }
  }
  listenerCount(name){
    return (this._m.get(name)?.size || 0) + (this._once.get(name)?.size || 0);
  }
}

/* ============================================================
   [2] ObjectPool
   ============================================================ */
class ObjectPool {
  constructor(factory, reset, opts){
    opts = opts || {};
    this.factory = factory;
    this.reset   = reset || null;
    this.free    = [];
    this.active  = new Set();
    this.maxSize = opts.maxSize || Infinity;
    this._stats  = { acquired: 0, released: 0, created: 0 };
    // 预热
    if (opts.prewarm && opts.prewarm > 0) {
      for (let i = 0; i < opts.prewarm; i++) {
        const obj = this.factory();
        this.free.push(obj);
        this._stats.created++;
      }
    }
  }
  acquire(){
    let obj;
    if (this.free.length > 0) {
      obj = this.free.pop();
    } else {
      obj = this.factory();
      this._stats.created++;
    }
    this.active.add(obj);
    this._stats.acquired++;
    return obj;
  }
  release(obj){
    if (!this.active.has(obj)) return false;
    this.active.delete(obj);
    if (this.reset) {
      try { this.reset(obj); } catch (e) { console.warn('[Pool] reset err', e); }
    }
    if (this.free.length < this.maxSize) this.free.push(obj);
    this._stats.released++;
    return true;
  }
  releaseAll(){
    for (const obj of this.active) {
      if (this.reset) this.reset(obj);
      if (this.free.length < this.maxSize) this.free.push(obj);
    }
    this.active.clear();
    this._stats.released += this.active.size;
  }
  forEachActive(fn){ for (const o of this.active) fn(o); }
  get stats(){
    return {
      free: this.free.length,
      active: this.active.size,
      ...this._stats,
    };
  }
}

/* ============================================================
   [3] SpatialHash
   ============================================================ */
class SpatialHash {
  constructor(cellSize){
    this.cellSize = cellSize || 8;
    this.cells = new Map();
    this._objCells = new WeakMap(); // 记录对象所在格，便于快速移除
  }
  _key(cx, cz){ return cx + ',' + cz; }
  clear(){ this.cells.clear(); this._objCells = new WeakMap(); }
  insert(body){
    const cx = Math.floor(body.position.x / this.cellSize);
    const cz = Math.floor(body.position.z / this.cellSize);
    const k  = this._key(cx, cz);
    let arr = this.cells.get(k);
    if (!arr) { arr = []; this.cells.set(k, arr); }
    arr.push(body);
    this._objCells.set(body, { cx, cz });
  }
  remove(body){
    const info = this._objCells.get(body);
    if (!info) return;
    const arr = this.cells.get(this._key(info.cx, info.cz));
    if (arr) {
      const i = arr.indexOf(body);
      if (i >= 0) arr.splice(i, 1);
    }
    this._objCells.delete(body);
  }
  queryCircle(x, z, r){
    const result = [];
    const cs = this.cellSize;
    const minCX = Math.floor((x - r) / cs);
    const maxCX = Math.floor((x + r) / cs);
    const minCZ = Math.floor((z - r) / cs);
    const maxCZ = Math.floor((z + r) / cs);
    const r2 = r * r;
    for (let cx = minCX; cx <= maxCX; cx++) {
      for (let cz = minCZ; cz <= maxCZ; cz++) {
        const arr = this.cells.get(this._key(cx, cz));
        if (!arr) continue;
        for (const b of arr) {
          const dx = b.position.x - x;
          const dz = b.position.z - z;
          const rr = r + (b.radius || 0);
          if (dx * dx + dz * dz <= rr * rr) result.push(b);
        }
      }
    }
    return result;
  }
  queryAABB(minX, minZ, maxX, maxZ){
    const result = [];
    const cs = this.cellSize;
    const cx0 = Math.floor(minX / cs);
    const cx1 = Math.floor(maxX / cs);
    const cz0 = Math.floor(minZ / cs);
    const cz1 = Math.floor(maxZ / cs);
    for (let cx = cx0; cx <= cx1; cx++) {
      for (let cz = cz0; cz <= cz1; cz++) {
        const arr = this.cells.get(this._key(cx, cz));
        if (!arr) continue;
        for (const b of arr) result.push(b);
      }
    }
    return result;
  }
  get count(){
    let n = 0;
    for (const arr of this.cells.values()) n += arr.length;
    return n;
  }
}

/* ============================================================
   [4] FixedLoop（含 TimeScale）
   ============================================================ */
class FixedLoop {
  constructor({ step = 1/60, maxSteps = 4, onStep, onRender, onFrame }){
    this.baseStep = step;
    this.step = step;
    this.maxSteps = maxSteps;
    this.onStep = onStep;
    this.onRender = onRender;
    this.onFrame = onFrame;
    this.accumulator = 0;
    this.lastTime = 0;
    this.running = false;
    this.paused = false;
    this.timeScale = 1;
    this._raf = null;
    this._tick = this._tick.bind(this);
    // 性能统计
    this._stats = { frames: 0, steps: 0, stepTime: 0, renderTime: 0, frameTime: 0 };
  }
  start(){
    if (this.running) return;
    this.running = true;
    this.lastTime = performance.now();
    this._raf = requestAnimationFrame(this._tick);
  }
  stop(){
    this.running = false;
    if (this._raf) cancelAnimationFrame(this._raf);
    this._raf = null;
  }
  pause(){ this.paused = true; }
  resume(){
    this.paused = false;
    this.lastTime = performance.now();
  }
  setTimeScale(s){
    this.timeScale = clamp(s, 0, 10);
  }
  _tick(now){
    if (!this.running) return;
    const frameStart = performance.now();
    let frameTime = (now - this.lastTime) / 1000;
    this.lastTime = now;
    if (frameTime > 0.25) frameTime = 0.25;
    if (this.paused) {
      this._stats.frameTime = frameTime;
      this._raf = requestAnimationFrame(this._tick);
      return;
    }
    const scaledFrame = frameTime * this.timeScale;
    this.accumulator += scaledFrame;
    let steps = 0;
    const stepStart = performance.now();
    while (this.accumulator >= this.step && steps < this.maxSteps) {
      try { this.onStep(this.step); }
      catch (e) { console.error('[FixedLoop] step err:', e); }
      this.accumulator -= this.step;
      steps++;
    }
    if (steps >= this.maxSteps) this.accumulator = 0;
    const stepEnd = performance.now();
    try { if (this.onRender) this.onRender(this.accumulator / this.step); }
    catch (e) { console.error('[FixedLoop] render err:', e); }
    if (this.onFrame) {
      try { this.onFrame(frameTime); }
      catch (e) { console.error('[FixedLoop] frame err:', e); }
    }
    this._stats.frames++;
    this._stats.steps += steps;
    this._stats.stepTime = this._stats.stepTime * 0.9 + (stepEnd - stepStart) * 0.1;
    this._stats.renderTime = this._stats.renderTime * 0.9 + (performance.now() - stepEnd) * 0.1;
    this._stats.frameTime = this._stats.frameTime * 0.9 + frameTime * 1000 * 0.1;
    this._raf = requestAnimationFrame(this._tick);
  }
  get stats(){ return { ...this._stats }; }
}

/* ============================================================
   [5] I18nSystem
   ============================================================ */
class I18nSystem {
  constructor(){
    this.tables = new Map();
    this.current = {};
    this.currentCode = null;
    this.fallback = {};
    this.listeners = new Set();
  }
  register(code, table){
    this.tables.set(code, table || {});
    return this;
  }
  setLanguage(code){
    if (!this.tables.has(code)) {
      console.warn('[I18n] 未注册的语言:', code);
      return false;
    }
    this.currentCode = code;
    this.current = this.tables.get(code);
    for (const fn of this.listeners) {
      try { fn(code); } catch (e) { console.warn('[I18n] listener err', e); }
    }
    return true;
  }
  setFallback(table){ this.fallback = table || {}; return this; }
  hasLanguage(code){ return this.tables.has(code); }
  getLanguages(){ return [...this.tables.keys()]; }
  onLanguageChange(fn){
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
  t(key, params){
    let str = this.current[key];
    if (str === undefined) str = this.fallback[key];
    if (str === undefined) str = key;
    if (params) {
      for (const k in params) {
        str = str.split('{' + k + '}').join(String(params[k]));
      }
    }
    return str;
  }
  applyToDOM(root){
    root = root || document;
    root.querySelectorAll('[data-i18n]').forEach(el => {
      el.textContent = this.t(el.dataset.i18n);
    });
    root.querySelectorAll('[data-i18n-html]').forEach(el => {
      el.innerHTML = this.t(el.dataset.i18nHtml);
    });
    root.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
      el.placeholder = this.t(el.dataset.i18nPlaceholder);
    });
    root.querySelectorAll('[data-i18n-title]').forEach(el => {
      el.title = this.t(el.dataset.i18nTitle);
    });
  }
  applyToElement(el, key){
    if (!el) return;
    el.textContent = this.t(key);
  }
}

/* ============================================================
   [6] ContentRegistry
   ============================================================ */
class ContentRegistry {
  constructor(){
    this.tables = new Map();
    this._schemas = new Map();
  }
  table(name){
    if (!this.tables.has(name)) this.tables.set(name, new Map());
    return this.tables.get(name);
  }
  register(table, id, spec){
    if (!id) throw new Error('[Content] id required for ' + table);
    this.table(table).set(id, Object.freeze({ id, ...spec }));
  }
  registerAll(table, items){
    for (const [id, spec] of Object.entries(items || {})) this.register(table, id, spec);
  }
  load(json){
    for (const [table, items] of Object.entries(json || {})) {
      if (!items || typeof items !== 'object') continue;
      for (const [id, spec] of Object.entries(items)) this.register(table, id, spec);
    }
  }
  get(table, id){ return this.table(table).get(id); }
  has(table, id){ return this.table(table).has(id); }
  all(table){ return Array.from(this.table(table).values()); }
  ids(table){ return Array.from(this.table(table).keys()); }
  count(table){ return this.table(table).size; }
  remove(table, id){ return this.table(table).delete(id); }
  clear(table){
    if (table) this.table(table).clear();
    else this.tables.clear();
  }
  defineSchema(table, fields){
    this._schemas.set(table, fields);
  }
  validate(){
    const errs = [];
    const check = (table, id, field, target) => {
      const spec = this.get(table, id);
      if (!spec) return;
      const ref = spec[field];
      if (ref && !this.has(target, ref)) {
        errs.push(`${table}/${id}.${field} → ${target}/${ref} 不存在`);
      }
    };
    for (const w of this.all('weapons')) if(!w.launcher)check('weapons', w.id, 'ammoType', 'ammo');
    for (const e of this.all('enemies'))    check('enemies', e.id, 'weapon', 'weapons');
    for (const c of this.all('characters')) {
      check('characters', c.id, 'weapon', 'weapons');
      check('characters', c.id, 'sidearm', 'weapons');
      if (Array.isArray(c.skills)) {
        for (const sid of c.skills) {
          if (!this.has('skills', sid)) errs.push(`characters/${c.id}.skills → skills/${sid} 不存在`);
        }
      }
    }
    return errs;
  }
}

/* ============================================================
   [7] SaveSystem
   ============================================================ */
class SaveSystem {
  constructor(key, opts){
    opts = opts || {};
    this.key = key || 'LaiAsaka_Save';
    this.data = null;
    this.autoSave = opts.autoSave !== false;
    this._timer = null;
  }
  load(defaults){
    const def = deepCopy(defaults || {});
    try {
      const raw = localStorage.getItem(this.key);
      this.data = raw ? JSON.parse(raw) : def;
      for (const k in def) {
        if (this.data[k] === undefined) this.data[k] = deepCopy(def[k]);
      }
    } catch (e) {
      console.warn('[Save] load fail', e);
      this.data = def;
    }
    return this.data;
  }
  save(){
    if (!this.data) return false;
    try {
      localStorage.setItem(this.key, JSON.stringify(this.data));
      return true;
    } catch (e) {
      console.warn('[Save] write fail', e);
      return false;
    }
  }
  saveAsync(delay){
    if (this._timer) clearTimeout(this._timer);
    this._timer = setTimeout(() => this.save(), delay || 100);
  }
  reset(defaults){
    this.data = deepCopy(defaults || {});
    this.save();
    return this.data;
  }
  export(){
    return JSON.stringify(this.data, null, 2);
  }
  import(json){
    try {
      const parsed = typeof json === 'string' ? JSON.parse(json) : json;
      if (parsed && typeof parsed === 'object') {
        this.data = parsed;
        this.save();
        return true;
      }
    } catch (e) {
      console.warn('[Save] import fail', e);
    }
    return false;
  }
}

/* ============================================================
   [8] VirtualJoystick
   ============================================================ */
class VirtualJoystick {
  constructor(opts){
    opts = opts || {};
    this.side = opts.side || 'left';
    this.size = opts.size || 110;
    this.returnToCenter = opts.returnToCenter !== false;
    this._id = null;
    this._ox = 0; this._oy = 0;
    this._cx = 0; this._cy = 0;
    this._dx = 0; this._dy = 0;
    this.visible = false;
    this._baseEl = null;
    this._knobEl = null;
    this._parentEl = opts.parent || document.body;
    this._enabled = opts.enabled !== false;
  }

  _ensureElements(){
    if (this._baseEl) return;
    const base = document.createElement('div');
    base.style.cssText = `
      position:fixed;width:${this.size}px;height:${this.size}px;border-radius:50%;
      border:2px solid rgba(140,190,240,.35);background:rgba(60,100,150,.12);
      transform:translate(-50%,-50%);display:none;pointer-events:none;z-index:25;
      box-sizing:border-box;
    `;
    const knob = document.createElement('div');
    knob.style.cssText = `
      position:absolute;left:50%;top:50%;width:${this.size * 0.45}px;height:${this.size * 0.45}px;
      border-radius:50%;background:rgba(150,200,250,.4);border:2px solid rgba(180,220,255,.6);
      transform:translate(-50%,-50%);box-sizing:border-box;
    `;
    base.appendChild(knob);
    this._parentEl.appendChild(base);
    this._baseEl = base;
    this._knobEl = knob;
  }

  show(x, y){
    this._ensureElements();
    this._ox = x; this._oy = y;
    this._cx = x; this._cy = y;
    this._dx = 0; this._dy = 0;
    this.visible = true;
    this._baseEl.style.left = x + 'px';
    this._baseEl.style.top = y + 'px';
    this._baseEl.style.display = 'block';
    this._knobEl.style.left = '50%';
    this._knobEl.style.top = '50%';
  }

  update(x, y){
    if (!this.visible) return;
    const maxR = this.size / 2;
    let dx = x - this._ox;
    let dy = y - this._oy;
    const d = Math.hypot(dx, dy);
    if (d > maxR) {
      dx = dx / d * maxR;
      dy = dy / d * maxR;
    }
    this._dx = dx; this._dy = dy;
    this._cx = this._ox + dx;
    this._cy = this._oy + dy;
    if (this._knobEl) {
      this._knobEl.style.left = (50 + dx / maxR * 50) + '%';
      this._knobEl.style.top  = (50 + dy / maxR * 50) + '%';
    }
  }

  hide(){
    if (!this.visible) return;
    this.visible = false;
    if (this.returnToCenter) {
      this._dx = 0; this._dy = 0;
    }
    if (this._baseEl) this._baseEl.style.display = 'none';
  }

  get vector(){
    const maxR = this.size / 2;
    return {
      x: clamp(this._dx / maxR, -1, 1),
      y: clamp(this._dy / maxR, -1, 1),
      magnitude: clamp(Math.hypot(this._dx, this._dy) / maxR, 0, 1),
    };
  }

  destroy(){
    if (this._baseEl && this._baseEl.parentNode) this._baseEl.parentNode.removeChild(this._baseEl);
    this._baseEl = null;
    this._knobEl = null;
  }
}

/* ============================================================
   [9] InputSystem
   ============================================================ */
class InputSystem {
  constructor(){
    this.keys = new Set();
    this.mouse = { x: 0, y: 0, left: false, right: false, middle: false };
    // 严格区分左摇杆和右视角的 touch 状态
    this.touch = { left: null, right: null };
    this.actions = new Map();
    this.axes = new Map();
    this._bound = false;
    this._canvas = null;
    this.joystickLeft = null;
    this.enableVirtualJoysticks = false;
    this.virtualActions = new Map();
    this.gyroEnabled = false;
    this.gyroSensitivity = 1.0;
    this.currentGyro = { alpha: 0, beta: 0, gamma: 0 };
  }

  registerAction(name, cfg){ this.actions.set(name, cfg || {}); return this; }
  setActionState(name, active, pointerId = 0) {
    let held = this.virtualActions.get(name);
    if (active) {
      if (!held) this.virtualActions.set(name, held = new Set());
      held.add(pointerId);
    } else if (held) {
      held.delete(pointerId);
      if (!held.size) this.virtualActions.delete(name);
    }
  }
  isKeyDown(k){ return this.keys.has(k.toLowerCase()); }

  // ★ 一次松开所有输入。转场/暂停/失焦时必须调用：
  //   手机按钮的 pointerup 可能在切屏时丢失，虚拟 fire 会一直为 true，
  //   表现就是“角色不受控制地自己开火”。这不是 AI，是输入状态泄漏。
  releaseAll(){
    this.keys.clear();
    this.mouse.left = false;
    this.mouse.right = false;
    this.mouse.middle = false;
    this.touch.left = null;
    this.touch.right = null;
    this.virtualActions.clear();
    try { if (this.joystickLeft) this.joystickLeft.hide(); } catch (_) {}
  }

  isActive(name){
    if (this.virtualActions.has(name)) {
      return this.virtualActions.get(name).size > 0;
    }
    const cfg = this.actions.get(name);
    if (!cfg) return false;
    if (cfg.keys) {
      for (const k of cfg.keys) if (this.keys.has(k)) return true;
    }
    if (cfg.mouse === 'left'  && this.mouse.left)  return true;
    if (cfg.mouse === 'right' && this.mouse.right) return true;
    if (cfg.mouse === 'middle' && this.mouse.middle) return true;
    return false;
  }

  getMoveVector(){
    let mx = 0, mz = 0;
    if (this.actions.has('moveForward') ? this.isActive('moveForward') : this.keys.has('w') || this.keys.has('arrowup'))    mz -= 1;
    if (this.actions.has('moveBack') ? this.isActive('moveBack') : this.keys.has('s') || this.keys.has('arrowdown'))  mz += 1;
    if (this.actions.has('moveLeft') ? this.isActive('moveLeft') : this.keys.has('a') || this.keys.has('arrowleft'))  mx -= 1;
    if (this.actions.has('moveRight') ? this.isActive('moveRight') : this.keys.has('d') || this.keys.has('arrowright')) mx += 1;
    
    if (this.joystickLeft && this.joystickLeft.visible) {
      const v = this.joystickLeft.vector;
      mx = v.x;
      mz = v.y;
    } else if (this.touch.left) {
      const dx = this.touch.left.x - this.touch.left.ox;
      const dz = this.touch.left.y - this.touch.left.oy;
      const l = Math.hypot(dx, dz);
      if (l > 8) {
        const k = Math.min(l, 60) / 60;
        mx = dx / l * k;
        mz = dz / l * k;
      }
    }
    const l = Math.hypot(mx, mz);
    if (l > 1) { mx /= l; mz /= l; }
    return { x: mx, z: mz };
  }

  // 左摇杆
  startLeftStick(x, y, id) {
    this.touch.left = { id, ox: x, oy: y, x, y };
    if (this.enableVirtualJoysticks) {
      if (!this.joystickLeft) this.joystickLeft = new VirtualJoystick({ side: 'left' });
      this.joystickLeft.show(x, y);
    }
  }
  moveLeftStick(x, y) {
    if (this.touch.left) {
      this.touch.left.x = x;
      this.touch.left.y = y;
      if (this.joystickLeft) this.joystickLeft.update(x, y);
    }
  }
  endLeftStick() {
    this.touch.left = null;
    if (this.joystickLeft) this.joystickLeft.hide();
  }

  // 右视角拖拽
  startRightDrag(x, y, id) {
    if (this.touch.right) return; // 如果已经有手指在转视角，忽略第二根
    this.touch.right = { id, ox: x, oy: y, x, y };
  }
  moveRightDrag(x, y) {
    if (!this.touch.right) return null;
    const dx = x - this.touch.right.x;
    const dy = y - this.touch.right.y;
    this.touch.right.x = x;
    this.touch.right.y = y;
    return { dx, dy };
  }
  endRightDrag() { this.touch.right = null; }

  attach(canvas){
    if (this._bound) return;
    this._bound = true;
    this._canvas = canvas;

    window.addEventListener('keydown', e => {
      if(e.target?.closest?.('input,textarea,select,[contenteditable],dialog'))return;
      const k = e.key.toLowerCase();
      this.keys.add(k);
      if ([' ', 'tab', 'shift'].includes(k)) e.preventDefault();
    });
    window.addEventListener('keyup', e => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => this.releaseAll());

    canvas.addEventListener('mousedown', e => {
      if (e.button === 0) this.mouse.left = true;
      if (e.button === 1) { this.mouse.middle = true; e.preventDefault(); }
      if (e.button === 2) this.mouse.right = true;
    });
    window.addEventListener('mouseup', e => {
      if (e.button === 0) this.mouse.left = false;
      if (e.button === 1) this.mouse.middle = false;
      if (e.button === 2) this.mouse.right = false;
    });
    canvas.addEventListener('auxclick', e => { if (e.button === 1) e.preventDefault(); });
    canvas.addEventListener('contextmenu', e => e.preventDefault());
  }

   _bindGyro() {
  if (this._gyroBound) {
    this.gyroEnabled = true;
    return;
  }
  this._gyroBound = true;
  this.gyroEnabled = true;
  this._gyroEventCount = 0;
  this.gyroLastEventAt = 0;
  const handler = (e) => {
    // 部分浏览器会先派发全是 null 的占位事件；不能拿它当有效数据。
    if (e.beta === null && e.gamma === null && e.alpha === null) return;
    const b = Number(e.beta), g = Number(e.gamma), a = Number(e.alpha);
    if (!Number.isFinite(b) || !Number.isFinite(g)) return;
    this.currentGyro.alpha = Number.isFinite(a) ? a : 0;
    this.currentGyro.beta  = b;
    this.currentGyro.gamma = g;
    this._gyroEventCount = (this._gyroEventCount || 0) + 1;
    this.gyroLastEventAt = performance.now();
  };
  // Android Chrome 某些版本只在 deviceorientationabsolute 上给绝对值；
  // 两个事件都听，谁先来用谁，避免“开了陀螺仪完全没反应”。
  window.addEventListener('deviceorientation', handler);
  if ('ondeviceorientationabsolute' in window) {
    window.addEventListener('deviceorientationabsolute', handler);
  }
  this._gyroHandler = handler;
}

disableGyro() {
  this.gyroEnabled = false;
  if (this._gyroHandler) {
    window.removeEventListener('deviceorientation', this._gyroHandler);
    try { window.removeEventListener('deviceorientationabsolute', this._gyroHandler); } catch (_) {}
    this._gyroHandler = null;
    this._gyroBound = false;
  }
}


   async enableGyro() {
    if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
      try {
        const state = await DeviceOrientationEvent.requestPermission();
        if (state === 'granted') { this._bindGyro(); return true; }
        return false;
      } catch (e) {
        console.error('陀螺仪授权失败', e);
        return false;
      }
    } else {
      this._bindGyro();
      return true;
    }
   }
   
}
      

/* ============================================================
   [10] PerformanceMonitor
   ============================================================ */
class PerformanceMonitor {
  constructor(){
    this.samples = {
      fps: [],
      frameTime: [],
      stepTime: [],
      renderTime: [],
      drawCalls: [],
    };
    this.maxSamples = 120;
    this.visible = false;
    this._el = null;
    this._updateTimer = 0;
    this._lastUpdate = 0;
  }

  record(name, value){
    const arr = this.samples[name];
    if (!arr) return;
    arr.push(value);
    if (arr.length > this.maxSamples) arr.shift();
  }

  avg(name){
    const arr = this.samples[name];
    if (!arr || !arr.length) return 0;
    let sum = 0;
    for (const v of arr) sum += v;
    return sum / arr.length;
  }

  recordFrame(frameTime){
    this.record('frameTime', frameTime * 1000);
    this.record('fps', frameTime > 0 ? 1 / frameTime : 0);
  }
  recordStep(ms){ this.record('stepTime', ms); }
  recordRender(ms, drawCalls){
    this.record('renderTime', ms);
    if (drawCalls !== undefined) this.record('drawCalls', drawCalls);
  }

  show(){
    if (this._el) { this._el.style.display = 'block'; this.visible = true; return; }
    const el = document.createElement('div');
    el.style.cssText = `
      position:fixed;left:10px;bottom:10px;z-index:300;
      background:rgba(0,0,0,.75);color:#7fe0ff;
      font-family:ui-monospace,Menlo,Consolas,monospace;
      font-size:11px;line-height:1.6;padding:8px 12px;
      border-radius:6px;border:1px solid rgba(120,200,255,.35);
      pointer-events:none;white-space:pre;
    `;
    document.body.appendChild(el);
    this._el = el;
    this.visible = true;
  }
  hide(){
    if (this._el) this._el.style.display = 'none';
    this.visible = false;
  }
  toggle(){
    if (this.visible) this.hide();
    else this.show();
  }
  update(){
    if (!this._el || !this.visible) return;
    const now = performance.now();
    if (now - this._lastUpdate < 250) return;
    this._lastUpdate = now;
    const fps = this.avg('fps');
    const frameT = this.avg('frameTime');
    const stepT = this.avg('stepTime');
    const renderT = this.avg('renderTime');
    const draws = this.avg('drawCalls');
    this._el.textContent =
      `FPS    ${fps.toFixed(1).padStart(6)}\n` +
      `Frame  ${frameT.toFixed(2).padStart(6)} ms\n` +
      `Step   ${stepT.toFixed(2).padStart(6)} ms\n` +
      `Render ${renderT.toFixed(2).padStart(6)} ms\n` +
      `Draws  ${Math.round(draws).toString().padStart(6)}`;
  }
}

/* ============================================================
   [11] Renderer3D
   ============================================================ */
class Renderer3D {
  constructor(canvas){
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
this.renderer.setClearColor(0xc8d4e0);
this._clearColor = 0xc8d4e0;
this._clearAlpha = 1;
this.renderer.shadowMap.enabled = true;
// ★ 手机浏览器/平板在背包里再开一个 WebGL 预览时可能丢主上下文；
//   丢了以后 clearColor 会回到默认黑，表现就是“天空突然黑了”。
//   这里记住最近一次天空色，恢复时重新应用。
canvas.addEventListener('webglcontextlost', (e) => {
  try { e.preventDefault(); } catch (_) {}
  this._contextLost = true;
  console.warn('[Renderer] WebGL context lost');
}, false);
canvas.addEventListener('webglcontextrestored', () => {
  this._contextLost = false;
  try { this.renderer.setClearColor(this._clearColor, this._clearAlpha); } catch (_) {}
  try { this._setupLights(); } catch (_) {}
  console.info('[Renderer] WebGL context restored');
}, false);

this.scene = new THREE.Scene();
this.scene.fog = new THREE.Fog(0xd0dce8, 60, 200);

    this.camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 1000);
    this.camera.position.set(0, 20, 20);
    this.camera.lookAt(0, 0, 0);

    this._lightGroup = null;
    this._setupLights();

    // 热成像投影：真实模型的第二渲染通道（惰性创建，只有真的开热像才付代价）
    this.thermal = null;
    this._lastRenderT = 0;
    this._quality = 'high';
    // 自动降档：连续低帧率时只往下降，不自动升，避免画质在两档之间反复跳。
    this.autoQuality = true;
    this.onQualityChange = null;
    this._fpsAcc = 0;
    this._fpsFrames = 0;
    this._lowFpsStreak = 0;
    this._qualityCooldown = 0;

    this.resize();
    window.addEventListener('resize', () => this.resize());
    window.visualViewport?.addEventListener('resize',()=>this.resize());
  }

  _setupLights(){
    if (!this._lightGroup) {
      this._lightGroup = new THREE.Group();
      this._lightGroup.name = '__engine_lights__';
    }
    if (!this._lightGroup.parent) this.scene.add(this._lightGroup);
    while (this._lightGroup.children.length) {
      this._lightGroup.remove(this._lightGroup.children[0]);
    }
    const ambient = new THREE.AmbientLight(0xffffff, 1.1);
this._lightGroup.add(ambient);
const sun = new THREE.DirectionalLight(0xfff4e0, 1.5);
sun.position.set(30, 60, 30);
sun.castShadow = true;
this._lightGroup.add(sun);
const rim = new THREE.DirectionalLight(0xffb0d0, 0.4);
rim.position.set(-40, 30, -20);
this._lightGroup.add(rim);
// ★ 世界时钟要按钟点改环境光/太阳/轮廓光；引用必须留在引擎上，
//   否则 game.js 只能每帧 scene.traverse 猜哪盏是太阳。
this._ambientLight = ambient;
this._sunLight = sun;
this._rimLight = rim;
  }

  // ★ 世界时钟入口：game.js 只传“已经算好的光照状态”，渲染器不再自己判断时间。
  applyLighting(state) {
    if (!state) return false;
    try {
      if (this._ambientLight) {
        this._ambientLight.intensity = state.ambient;
        if (state.ambientColor !== undefined) this._ambientLight.color.setHex(state.ambientColor);
      }
      if (this._sunLight) {
        this._sunLight.intensity = state.sun;
        if (state.sunColor !== undefined) this._sunLight.color.setHex(state.sunColor);
        if (state.sunPos) this._sunLight.position.set(state.sunPos[0], state.sunPos[1], state.sunPos[2]);
      }
      if (this._rimLight) this._rimLight.intensity = state.rim;
      if (this.renderer && state.exposure !== undefined && 'toneMappingExposure' in this.renderer) {
        this.renderer.toneMappingExposure = state.exposure;
      }
      return true;
    } catch (e) {
      console.warn('[Renderer] applyLighting failed', e);
      return false;
    }
  }

  // ★ 对外保持“渲染器”的常用接口：field.js / startMatch 一直按原生 WebGLRenderer
  //   调用 setClearColor/getClearColor，但 engine.renderer 是 Renderer3D 包装层。
  //   旧版没有转发，导致这些调用全部抛错并被 catch 吞掉：
  //     · 每局天空/雾复位失败；
  //     · 现场 attach 在 getClearColor 处中断 → 房间、门、交互站点全没建出来。
  //   转发后，天空/室内雾/门禁/据点交互一起恢复。
  setClearColor(color, alpha = 1) {
    this._clearColor = color;
    this._clearAlpha = alpha;
    return this.renderer.setClearColor(color, alpha);
  }
  getClearColor(target) { return this.renderer.getClearColor(target); }
  setClearAlpha(alpha) { this._clearAlpha = alpha; return this.renderer.setClearAlpha(alpha); }
  getClearAlpha() { return this.renderer.getClearAlpha(); }

  resize(){
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    // 强制覆盖 Canvas 的 CSS，解决 UI 缩放问题
    this.canvas.style.width = '100%';
    this.canvas.style.height = '100%';
    if (this.thermal) this.thermal.resize(w, h);
    }

  /* ---------- 画质 / 模型精度 ---------- */
  setQuality(level) {
    const q = setModelQuality(level);
    this._quality = q.level;
    const dpr = (typeof window !== 'undefined' && window.devicePixelRatio) || 1;
    try { this.renderer.setPixelRatio(Math.min(dpr, q.pixelRatio)); } catch (_) {}
    try {
      this.renderer.shadowMap.enabled = !!q.shadows;
      if (this._sunLight) {
        this._sunLight.castShadow = !!q.shadows;
        if (this._sunLight.shadow) {
          const size = q.shadowSize;
          if (this._sunLight.shadow.mapSize.x !== size) {
            this._sunLight.shadow.mapSize.set(size, size);
            if (this._sunLight.shadow.map) {
              this._sunLight.shadow.map.dispose();
              this._sunLight.shadow.map = null;
            }
          }
        }
      }
    } catch (e) { console.warn('[Renderer] setQuality shadows failed', e); }
    this.applyDetailVisibility();
    this.resize();
    return q;
  }

  // 低画质隐藏装饰件（肩甲/膝垫/尖刺/头显等 userData.lod='detail'）。
  applyDetailVisibility() {
    const show = modelQuality().detail !== false;
    try {
      this.scene.traverse(o => {
        if (!o || !o.isMesh) return;
        if (o.userData && o.userData.lod === 'detail') o.visible = show;
      });
    } catch (_) {}
  }

  /* ---------- 热成像 ---------- */
  setThermal(active, opts = {}) {
    if (!this.thermal) this.thermal = new ThermalProjector(this);
    if (typeof window !== 'undefined') this.thermal.resize(window.innerWidth, window.innerHeight);
    this.thermal.setActive(!!active, opts);
    return this.thermal;
  }


  clearScene(){
    while (this.scene.children.length) {
      const c = this.scene.children[0];
      this.scene.remove(c);
      this._disposeObject(c);
    }
    this._lightGroup = null;
    this._setupLights();
  }

  _disposeObject(obj){
    if (!obj) return;
    obj.traverse(o => {
      if (o.geometry && o.geometry.dispose) o.geometry.dispose();
      if (o.material) {
        if (Array.isArray(o.material)) {
          for (const m of o.material) if (m.dispose) m.dispose();
        } else if (o.material.dispose) {
          o.material.dispose();
        }
      }
    });
  }

  render(){
    const now = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    const dt = this._lastRenderT ? Math.min(0.1, (now - this._lastRenderT) / 1000) : 0.016;
    this._lastRenderT = now;
    // 帧率采样：热像模式本来就多一次渲染，不参与降档判定；切后台回来的大 dt 也不计入。
    if (!(this.thermal && this.thermal.active) && dt < 0.06) {
      this._fpsAcc += dt;
      this._fpsFrames++;
      this._qualityCooldown = Math.max(0, this._qualityCooldown - dt);
      if (this._fpsAcc >= 2.0) {
        const fps = this._fpsFrames / this._fpsAcc;
        this._fpsAcc = 0;
        this._fpsFrames = 0;
        if (fps < 38) this._lowFpsStreak++;
        else this._lowFpsStreak = 0;
        if (this.autoQuality && this._lowFpsStreak >= 2 && this._qualityCooldown <= 0) {
          const order = ['low', 'medium', 'high', 'ultra'];
          const idx = order.indexOf(this._quality);
          if (idx > 0) {
            const next = order[idx - 1];
            this._lowFpsStreak = 0;
            this._qualityCooldown = 20;
            this.setQuality(next);
            try { this.onQualityChange && this.onQualityChange(next, fps); } catch (_) {}
          }
        }
      }
    }
    if (this.thermal && this.thermal.active) {
      try {
        if (this.thermal.render(dt)) return;
      } catch (e) {
        console.warn('[Renderer] thermal render failed, fallback to normal', e);
        this.thermal.active = false;
      }
    }
    this.renderer.render(this.scene, this.camera);
  }

  get drawCalls(){ return this.renderer.info.render.calls; }
  get triangles(){ return this.renderer.info.render.triangles; }

  dispose(){
    this.renderer.dispose();
    this.clearScene();
  }
}

/* ============================================================
   [12] MeshFactory
   ============================================================ */

// GLB surfaces are cached per cast member. Gameplay owns the joints and hit boxes.
// Only replace matching surfaces, so existing blink, tail and limb tracks stay live.
const castAssets = new Map();
let textile;
function castTexture(){
  if(!textile) textile=new THREE.TextureLoader().loadAsync(
    new URL('../assets/actors/weave.png', import.meta.url).href
  ).then(map=>{
    map.flipY=false;
    map.anisotropy=4;
    return map;
  }).catch(error=>{console.warn('角色织物纹理加载失败',error);textile=null;return null;});
  return textile;
}
export function loadCastSurfaces(id) {
  if (id!=='captain' && id!=='guard' && !Object.hasOwn(looks,id)) return Promise.resolve(null);
  if (!castAssets.has(id)) {
    const url = new URL('../assets/actors/blender/' + id + '.glb?v=37', import.meta.url);
    const task = Promise.all([new GLTFLoader().loadAsync(url.href),id==='guard'?null:castTexture()]).then(([{scene},atlas]) => {
      const surfaces = new Map();
      scene.traverse(node => {
        if (!node.isMesh) return;
        node.geometry.userData.rest=node.position.toArray();
        node.geometry.userData.keys=node.morphTargetDictionary;
        surfaces.set(node.name,node.geometry);
      });
      for (const key of ['head','eyes','fringe','uniform','larm','rarm','lleg','rleg']) {
        if (!surfaces.has(key)) throw Error('missing surface ' + key);
      }
      surfaces.atlas=atlas;
      return surfaces;
    }).catch(error => {
      console.warn('使用内置角色模型',id,error);
      castAssets.delete(id);
      return null;
    });
    castAssets.set(id,task);
  }
  return castAssets.get(id);
}

export function applyCastSurfaces(group,surfaces) {
  if (!surfaces || group.userData.castDisposed) return false;
  let applied = 0;
  if(surfaces.get('larm-distal')?.hasAttribute('uv')) group.traverse(node=>{
    if(node.name==='glove'||node.name==='fieldHand')node.visible=false;
  });
  group.traverse(node => {
    if (!node.isMesh || node.userData.isGlow) return;
    const key = node.name || node.userData.part;
    // The exported outfit contains cuffs, boots, ornaments and the shaped torso.
    // Keep the old limb pivots and physics volumes without drawing duplicate shells.
    if(['shoulder','boot','ribbon','blossom','thorax','abdomen'].includes(key) ||
        (surfaces.has('back-hair') && ['ear-left','ear-right'].includes(key))){
      node.material=node.material.clone();
      node.material.visible=false;
      return;
    }
    const source = surfaces.get(key);
    if (!source || !key || key.startsWith('__')) return;
    const previous = node.geometry;
    node.geometry = source.clone();
    if(source.userData.rest && /^[lr](arm|leg)$/.test(key)) node.position.fromArray(source.userData.rest);
    node.updateMorphTargets();
    if(source.userData.keys) node.morphTargetDictionary={...source.userData.keys};
    if(source.hasAttribute('color')){
      // Limb materials were originally shared with the torso.
      node.material=node.material.clone();
      node.material.color.setHex(0xffffff);
      node.material.vertexColors=true;
      node.material.metalness=.035;
      node.material.roughness=key==='eyes'?.55:.78;
      node.material.side=THREE.DoubleSide;
      if(source.hasAttribute('uv') && surfaces.atlas){
        node.material.map=surfaces.atlas;
        // Unmapped vertices (buckles, skin, piping) use UV (0,0).
        node.material.onBeforeCompile=shader=>{
          shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',
            'if(vMapUv.x > .001) diffuseColor.rgb *= mix(vec3(1.),texture2D(map,vMapUv).rgb * 1.25,.57);');
        };
      }
      node.material.needsUpdate=true;
    }
    applied++;
    for (const child of node.children) {
      if (child.userData.isGlow) child.geometry = node.geometry;
    }
    previous.dispose();
  });
  if (!applied) return false;
  group.userData.castAsset = true;
  return true;
}

class MeshFactory {
  constructor(){
    this.builders = new Map();
    this._installDefaults();
  }
  register(type, builder){ this.builders.set(type, builder); return this; }
  has(type){ return this.builders.has(type); }
  build(type, spec){
    const b = this.builders.get(type);
    if (!b) {
      console.warn('[MeshFactory] Unknown type:', type);
      return new THREE.Mesh(
        new THREE.BoxGeometry(1, 1, 1),
        new THREE.MeshBasicMaterial({ color: 0xff00ff })
      );
    }
    try {
      return b(spec || {});
    } catch (e) {
      console.error('[MeshFactory] build err', type, e);
      return new THREE.Mesh(
        new THREE.BoxGeometry(1, 1, 1),
        new THREE.MeshBasicMaterial({ color: 0xff00ff })
      );
    }
  }
  _installDefaults(){
   /* -------- humanoid 统一人形模型（头/胸/腹/左右臂/左右腿） -------- */
const buildHumanoid = (spec, opts) => {
  const g = new THREE.Group();
  const color = spec.color !== undefined ? spec.color : (opts.defaultColor || 0x5a6b7c);
  const skinColor = spec.skinColor !== undefined ? spec.skinColor : (opts.defaultSkin || 0xf0d0a0);
  const ringColor = opts.ringColor !== undefined ? opts.ringColor : color;
  const ringOpacity = opts.ringOpacity !== undefined ? opts.ringOpacity : 0.4;

  const bodyMat = new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.15 });
  const skinMat = new THREE.MeshStandardMaterial({ color: skinColor, roughness: 0.7 });
  const gunMat = new THREE.MeshStandardMaterial({ color: 0x2b3542, roughness: 0.5, metalness: 0.5 });

  // 头部（球）· 视觉中心 2.10，覆盖 1.875~2.325
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.225, spec.studio?48:lodSegments(16, 8, 24), spec.studio?32:lodSegments(16, 6, 20)), skinMat);
  head.position.y = 2.10;
  head.userData.part = 'head';
  g.add(head);

  // 胸（盒）· 1.30~1.90
  const thorax = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.60, 0.28), bodyMat);
  thorax.position.y = 1.60;
  thorax.userData.part = 'thorax';
  g.add(thorax);

  // 腹（盒）· 1.00~1.30
  const abdomen = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.30, 0.24), bodyMat);
  abdomen.position.y = 1.15;
  abdomen.userData.part = 'abdomen';
  g.add(abdomen);

  // Local +Z is forward. Keep the original four part keys for existing poses.
  const segments = spec.studio ? 28 : lodDetailEnabled() ? 10 : 6;
  function profile(points) {
    return new THREE.LatheGeometry(points.map(([r,y]) => new THREE.Vector2(r,y)), segments);
  }
  const sleeve = profile([[0,-.39],[.072,-.36],[.086,-.29],[.096,-.09],[.08,-.01],[0,.02]]);
  const cuff = profile([[0,-.35],[.061,-.32],[.061,-.26],[.073,-.24],[.079,-.04],[0,.02]]);
  const thigh = profile([[0,-.52],[.088,-.48],[.112,-.32],[.12,-.09],[.105,0],[0,.015]]);
  const shin = profile([[0,-.47],[.09,-.45],[.086,-.28],[.102,-.15],[.094,-.04],[0,.012]]);
  function limb(key, x, y, upper, lower, joint) {
    const root = new THREE.Mesh(upper, bodyMat);
    root.userData.part = key;
    root.position.set(x,y,0);
    g.add(root);
    const end = new THREE.Mesh(lower, bodyMat);
    end.userData.part = key;
    end.name = key + '-distal';
    end.position.y = -joint;
    root.add(end);
    return root;
  }
  const larm = limb('larm',-.34,1.87,sleeve,cuff,.33);
  const rarm = limb('rarm', .34,1.87,sleeve,cuff,.33);
  for(const arm of [larm,rarm]){
    const hand=glove(THREE,arm===larm?-1:1);
    hand.name='fieldHand';
    hand.position.y=-.36;
    hand.rotation.x=Math.PI/2;
    arm.children[0].add(hand);
  }
  const lleg = limb('lleg',-.14,1.00,thigh,shin,.48);
  const rleg = limb('rleg', .14,1.00,thigh,shin,.48);
  const leftKnee = lleg.children[0], rightKnee = rleg.children[0];
  larm.children[0].rotation.x = rarm.children[0].rotation.x = -.38;
  let lastX, lastZ, phase = 0, stride = 0;
  g.walkPose = (pos, dt, grounded) => {
    const d = lastX === undefined ? 0 : Math.hypot(pos.x-lastX, pos.z-lastZ);
    lastX = pos.x;
    lastZ = pos.z;
    const distance = grounded || d > 1.6 ? 0 : d;
    stride += (Math.min(1, distance / Math.max(.001, dt * 3)) - stride) * Math.min(1, dt * 14);
    phase = (phase + distance * 3.7) % (Math.PI * 2);
    g.motionStrength = stride;

    const swing = Math.sin(phase) * stride;
    const lift = Math.cos(phase) * stride;
    lleg.rotation.x = -.48 * swing;
    rleg.rotation.x = .48 * swing;
    leftKnee.rotation.x = .72 * Math.max(0, lift);
    rightKnee.rotation.x = .72 * Math.max(0, -lift);
    larm.rotation.x = .26 * swing;
    rarm.rotation.x = -.26 * swing;
  };

  // ★ 兵种可视化：同一套人形骨架，用护甲件/头盔/披风/光效区分兵种与 Boss。

  const zones = [head,thorax,abdomen,larm,rarm,lleg,rleg,leftKnee,rightKnee,larm.children[0],rarm.children[0]];
  const inverse = new THREE.Matrix4(), localRay = new THREE.Ray(), point = new THREE.Vector3();
  const bounds = zones.map(zone => {
    zone.geometry.computeBoundingBox();
    if(zone===head)zone.geometry.computeBoundingSphere();
    return zone.geometry.boundingBox.clone().expandByScalar(.028);
  });
  const equipmentRay=new THREE.Raycaster(),contacts=[];
  g.partHit = (ox,oy,oz,x,y,z,limit) => {
    const dx = g.position.x-ox, dz = g.position.z-oz;
    if (Math.abs(dx*z-dz*x)>2.6 || Math.hypot(dx,dz)>limit+2.6) return null;
    g.updateMatrixWorld(true);
    let part = null;
    for (let i=0;i<zones.length;i++) {
      const bone = zones[i];
      inverse.copy(bone.matrixWorld).invert();
      localRay.origin.set(ox,oy,oz);
      localRay.direction.set(x,y,z);
      localRay.applyMatrix4(inverse);
      if (!(bone===head?localRay.intersectSphere(head.geometry.boundingSphere,point):localRay.intersectBox(bounds[i],point))) continue;
      point.applyMatrix4(bone.matrixWorld);
      const t = Math.hypot(point.x-ox,point.y-oy,point.z-oz);
      if (t >= limit) continue;
      limit = t;
      const id = bone.userData.part;
      part = id.endsWith('leg') ? 'legs' : id.endsWith('arm') ? 'larm' : id;
    }
    // The padded head box used to swallow the curved helmet surface.
    // Intersect the real head sphere and the shell independently.
    if(g._protection){
      equipmentRay.ray.origin.set(ox,oy,oz);
      equipmentRay.ray.direction.set(x,y,z);
      equipmentRay.far=limit;
      contacts.length=0;
      for(const layer of g._protection.children){
        if(layer.name==='shell'||layer.name==='visor')equipmentRay.intersectObject(layer,true,contacts);
      }
      const first=contacts[0];
      if(first && first.distance<limit){
        return {part:'head',t:first.distance,layer:first.object.parent.name,graze:part!=='head'};
      }
    }
    return part ? {part,t:limit} : null;
  };
  g.rotation.order = 'YXZ';
  const pivot = new THREE.Vector3();
  g.poseActor = actor => {
    const {tilt,lean,hip,bend,slide,fold} = stanceTransform(actor);
    const brace=actor._brace||0, cover=actor._eyeCover||0, pat=actor._pat||0;
    g.rotation.x += tilt+.37*brace+.17*cover+.12*pat;
    g.rotation.z += lean+.34*brace;

    pivot.set(0,1,0).applyQuaternion(g.quaternion);
    g.position.x -= pivot.x;
    g.position.y += hip-pivot.y-.24*brace;
    g.position.z -= pivot.z;
    for (const leg of [lleg,rleg]) {
      leg.rotation.x = leg.rotation.x*(1-bend*.65) - bend + slide*.65 - fold*.65;
      leg.children[0].rotation.x = leg.children[0].rotation.x*(1-bend*.7)+bend*1.61-slide*1.8;
    }
    for (const arm of [larm,rarm]) {
      if (actor.prone || actor.ads || fold) arm.rotation.x = actor.prone ? -1.05 : -.72;
      arm.children[0].rotation.x = actor.ads || actor.prone ? -1.12 : -.38-fold;
      if(actor._isReloading && arm===larm){
        arm.rotation.z=.65;
        arm.children[0].rotation.x=-1.65;
      }else arm.rotation.z=0;
    }
    if(actor._reaching){
      larm.rotation.x=-1.26*actor._reaching;
      larm.rotation.z=.24*actor._reaching;
      larm.children[0].rotation.x=-.38-.52*actor._reaching;
      rarm.rotation.x=-.47*actor._reaching;
    }
    if(brace || cover || pat){
      for(const arm of [larm,rarm]){
        const side=arm===larm?-1:1;
        arm.rotation.z=side*(.97*brace+.36*cover-.28*pat);
        arm.rotation.x=-.62*brace-1.19*cover-(side<0?.85:.42)*pat;
        arm.children[0].rotation.x=-.38-.75*brace-1.32*cover-.91*pat;
      }
      lleg.rotation.x-=.75*brace;
      rleg.rotation.x+=.34*brace;
      leftKnee.rotation.x+=1.1*brace;
      rightKnee.rotation.x+=.41*brace;
    }
    head.rotation.x = actor.prone ? -.94 : fold*.48+.54*cover+.24*brace;
  };

  //   只影响视觉，不参与碰撞与伤害判定。
  const rank = spec.rank || '';
  const isBoss = spec.boss === true || rank === 'boss';
  if (rank && rank !== 'dummy' && !looks[spec.charId]) {
    const accentMap = {
      private: 0x6a6258, assault: 0x4a6a4a, sniper: 0x5a4a72,
      elite: 0x8a2a2a, mobile: 0x8a5a2a, guard: 0x2a5a8a,
      leader: 0x6a3a8a, boss: 0xb01a1a,
    };
    const accent = spec.accentColor !== undefined ? spec.accentColor : (accentMap[rank] || 0x4a5a6a);
    const armorMat = new THREE.MeshStandardMaterial({ color: accent, roughness: 0.45, metalness: 0.35 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x1c2328, roughness: 0.5, metalness: 0.55 });

    if (rank === 'sniper') {
      // 狙击手：兜帽 + 加长枪管
      const hood = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.34, 8), bodyMat);
      hood.position.y = 2.30;
      g.add(hood);
      const longBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 1.25, 8), gunMat);
      longBarrel.rotation.x = Math.PI / 2;
      longBarrel.position.set(0.25, 1.55, 0.85);
      // ★ 实际武器模型由 GameWorld 按枪械/配件生成；这里只是旧占位件，必须能被替换。
      longBarrel.name = '__default_barrel__';
      g.add(longBarrel);
    }
    if (rank === 'mobile') {
      // 机动人员：轻甲 + 膝垫，体型略瘦
      for (const side of [-1, 1]) {
        const knee = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.12), darkMat);
        knee.position.set(side * 0.14, 0.58, 0.10);
        g.add(knee);
      }
    }
    if (rank === 'elite' || isBoss) {
      // 精锐/ Boss：背部电源包 + 肩部尖刺
      const pack = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.46, 0.22), darkMat);
      pack.position.set(0, 1.58, -0.24);
      g.add(pack);
      for (const side of [-1, 1]) {
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.24, 6), armorMat);
        spike.position.set(side * 0.40, 1.94, -0.02);
        spike.rotation.z = side * 0.25;
        g.add(spike);
      }
    }
    if (spec.exo) {
      // 尼珀斯尔领导：全身外骨骼外框 + 头显 + 青色能量导管
      const exoMat = new THREE.MeshStandardMaterial({ color: 0x2a2f36, roughness: 0.35, metalness: 0.75 });
      const exoTrim = new THREE.MeshStandardMaterial({ color: 0x8a9aa6, roughness: 0.28, metalness: 0.85 });
      const exoGlow = new THREE.MeshBasicMaterial({ color: 0x66e8ff, transparent: true, opacity: 0.85 });
      const exoChest = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.58, 0.18), exoMat);
      exoChest.position.set(0, 1.60, 0.17);
      g.add(exoChest);
      // 全封闭外骨骼头盔 + 头显面罩
      const exoHelm = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.32, 0.48), exoMat);
      exoHelm.position.set(0, 2.14, 0.02);
      g.add(exoHelm);
      const exoVisor = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.085, 0.035), exoGlow);
      exoVisor.position.set(0, 2.14, 0.26);
      g.add(exoVisor);
      // 肩部动力包 / 背部电池
      for (const side of [-1, 1]) {
        const pod = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.20, 0.30), exoTrim);
        pod.position.set(side * 0.45, 1.82, -0.02);
        g.add(pod);
        const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.55, 6), exoGlow);
        tube.position.set(side * 0.22, 1.48, 0.27);
        g.add(tube);
        // 手臂/腿部外骨骼壳
        const armShell = new THREE.Mesh(new THREE.CapsuleGeometry(0.105, 0.55, 4, 8), exoMat);
        armShell.position.set(side * 0.33, 1.55, 0);
        g.add(armShell);
        const legShell = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.62, 4, 8), exoMat);
        legShell.position.set(side * 0.14, 0.50, 0);
        g.add(legShell);
        const boot = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.18, 0.38), exoTrim);
        boot.position.set(side * 0.14, 0.12, 0.08);
        g.add(boot);
        const knee = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.10, 0.16), exoGlow);
        knee.position.set(side * 0.14, 0.62, 0.16);
        g.add(knee);
      }
      const backPack = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.58, 0.28), exoMat);
      backPack.position.set(0, 1.60, -0.28);
      g.add(backPack);
      const backGlow = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.10, 0.03), exoGlow);
      backGlow.position.set(0, 1.62, -0.43);
      g.add(backGlow);
    }
    if (isBoss) {
      // Boss：整体放大、披风、悬浮光环、金色饰边，远距离也能一眼认出
      g.scale.setScalar(1.14);      const cape = new THREE.Mesh(
        new THREE.PlaneGeometry(0.88, 1.25, 1, 1),
        new THREE.MeshStandardMaterial({ color: 0x1a0d0d, roughness: 0.9, metalness: 0.1, side: THREE.DoubleSide, transparent: true, opacity: 0.92 })
      );
      cape.position.set(0, 1.35, -0.22);
      cape.rotation.x = -0.08;
      g.add(cape);
      const halo = new THREE.Mesh(
        new THREE.TorusGeometry(0.62, 0.035, 8, 28),
        new THREE.MeshBasicMaterial({ color: 0xff3030, transparent: true, opacity: 0.72 })
      );
      halo.rotation.x = Math.PI / 2;
      halo.position.y = 2.62;
      g.add(halo);
      const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.5, 6), darkMat);
      antenna.position.set(-0.18, 2.55, -0.12);
      g.add(antenna);
      const emitter = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff5a3a }));
      emitter.position.set(-0.18, 2.81, -0.12);
      g.add(emitter);
    }
  }
  if (rank !== 'dummy') {
    dressActor(g,spec,{head,thorax,abdomen,larm,rarm,lleg,rleg},lodDetailEnabled());
    const actorId=spec.charId==='captain'||Object.hasOwn(looks,spec.charId)?spec.charId:
      (!spec.civilian && !spec.prazer && !spec.charId && rank!=='boss'?'guard':null);
    if (actorId && typeof window !== 'undefined') {
      g.castReady = loadCastSurfaces(actorId).then(surfaces => applyCastSurfaces(g,surfaces));
    }
  }

  // 手持武器（枪管指向局部 +z）
const muzzle = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.7), gunMat);
muzzle.position.set(0.25, 1.55, 0.40);
// ★ 占位裸枪：GameWorld 会按实际武器与配件替换它，避免所有敌人永远端同一块方盒。
muzzle.name = '__default_gun__';
if (!spec.civilian) g.add(muzzle);
else muzzle.geometry.dispose();

 // ★ Prazer 轮廓流光（B 方案：每个部位复制一份 BackSide 放大体）
// 默认不可见，由 _updateGlowState 在耦合能消耗时点亮
// forceGlow = true 时（背包预览）强制可见
if (spec.prazer) {
  const glowColor = spec.glowColor !== undefined ? spec.glowColor : 0xb98cff;
  const initialVisible = !!spec.forceGlow;
  const glowMeshes = [];
  g.traverse(obj => {
    if (obj.isMesh && obj.userData.part) glowMeshes.push(obj);
  });
  for (const m of glowMeshes) {
    const glow = new THREE.Mesh(m.geometry, new THREE.MeshBasicMaterial({
      color: glowColor,
      side: THREE.BackSide,
      transparent: true,
      opacity: initialVisible ? 0.5 : 0,
      depthWrite: false,
    }));
    glow.scale.set(1.08, 1.08, 1.08);
    // Inherit the joint transform, including knee and elbow rotation.
    glow.name = '__prazer_glow__';
    glow.userData.isGlow = true;
    glow.visible = initialVisible;
    m.add(glow);
  }
}

  // 画质分级：没有命中部位的装饰件（头盔/面罩/肩甲/膝垫/披风/光效）统一标记为 detail。
  // 低画质下由 Renderer3D.applyDetailVisibility 隐藏，命中区与碰撞不受影响。
  g.traverse(o => {
    if (!o.isMesh) return;
    if (o.userData && (o.userData.part || o.userData.isGlow || o.userData.characterSurface)) return;
    if (o.name === '__default_gun__' || o.name === '__default_barrel__') return;
    o.userData.lod = 'detail';
  });
  if (!lodDetailEnabled()) {
    g.traverse(o => {
      if (o.isMesh && o.userData && o.userData.lod === 'detail') o.visible = false;
    });
  }

  return g;
};
this.register('player', (spec) => {
  return buildHumanoid(spec, {
    defaultColor: 0x5a6b7c,
    defaultSkin: 0xf0d0a0,
    ringColor: spec.color,
    ringOpacity: 0.4,
  });
});

/* -------- enemy -------- */
this.register('enemy', (spec) => {
  return buildHumanoid(spec, {
    defaultColor: 0x9a6a4a,
    defaultSkin: 0xe0a070,
    ringColor: 0xff5a5a,
    ringOpacity: 0.45,
  });
});

/* -------- humanoid 通用别名 -------- */
this.register('humanoid', (spec) => {
  return buildHumanoid(spec, { defaultColor: 0x5a6b7c, defaultSkin: 0xf0d0a0 });
});

    /* -------- obstacle -------- */
    this.register('obstacle', (spec) => {
      const w = spec.w || 4;
      const h = spec.h || 3;
      const d = spec.d || 4;
      const color = spec.color !== undefined ? spec.color : 0x22314a;
      const geo = new THREE.BoxGeometry(w, h, d);
      const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.9, metalness: 0.15 });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.y = h / 2;
      return mesh;
    });

    /* -------- bullet -------- */
    this.register('bullet', (spec) => {
      const color = spec.color !== undefined ? spec.color : 0xffe08a;
      return new THREE.Mesh(
        new THREE.SphereGeometry(0.15, 8, 8),
        new THREE.MeshBasicMaterial({ color })
      );
    });

    /* -------- extractPoint -------- */
    this.register('extract', (spec) => {
      const g = new THREE.Group();
      const r = spec.radius || 3.5;
      const color = spec.color !== undefined ? spec.color : 0x5fd4ff;
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(r * 0.7, r, 40),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, side: THREE.DoubleSide })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.05;
      g.add(ring);
      const pillar = new THREE.Mesh(
        new THREE.CylinderGeometry(r * 0.95, r * 0.95, 5, 32, 1, true),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.12, side: THREE.DoubleSide })
      );
      pillar.position.y = 2.5;
      g.add(pillar);
      return g;
    });

    /* -------- container -------- */
    this.register('container', (spec) => {
      const color = spec.color !== undefined ? spec.color : 0xffcc33;
      const w = spec.w || 1.6, h = spec.h || 1.3, d = spec.d || 1.6;
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, d),
        new THREE.MeshStandardMaterial({ color, emissive: 0x553300, emissiveIntensity: 0.25, roughness: 0.65, metalness: 0.25 })
      );
      mesh.position.y = h / 2;
      // 箱盖 + 两道加固带：让不同容器至少有可辨识的轮廓差异
      const lid = new THREE.Mesh(
        new THREE.BoxGeometry(w * 1.04, h * 0.12, d * 1.04),
        new THREE.MeshStandardMaterial({ color: 0x2a2a2a, roughness: 0.8 })
      );
      lid.position.y = h * 0.48;
      mesh.add(lid);
      for (const dir of [-1, 1]) {
        const band = new THREE.Mesh(
          new THREE.BoxGeometry(w * 1.02, h * 0.9, 0.06),
          new THREE.MeshStandardMaterial({ color: 0x202020, roughness: 0.9 })
        );
        band.position.set(0, 0, dir * d * 0.32);
        mesh.add(band);
      }
      // 顶面识别色条：靠颜色快速区分容器类型
      const tag = new THREE.Mesh(
        new THREE.BoxGeometry(w * 0.36, 0.03, d * 0.36),
        new THREE.MeshBasicMaterial({ color: spec.marker || 0xffcc33 })
      );
      tag.position.y = h * 0.56;
      mesh.add(tag);
      return mesh;
    });

    /* -------- spark -------- */
    this.register('spark', (spec) => {
      const color = spec.color !== undefined ? spec.color : 0xffaa44;
      return new THREE.Mesh(
        new THREE.SphereGeometry(0.2, 4, 4),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9 })
      );
    });
  }
}

/* ============================================================
   [13] SceneManager
   ============================================================ */
class SceneManager {
  constructor(renderer){
    this.renderer = renderer;
    this.scenes = new Map();
    this.current = null;
    this.currentName = null;
  }
  register(name, factory){ this.scenes.set(name, factory); return this; }
  has(name){ return this.scenes.has(name); }
  switchTo(name, ...args){
    if (this.current && this.current.exit) {
      try { this.current.exit(); } catch (e) { console.warn('[Scene] exit err:', e); }
    }
    const factory = this.scenes.get(name);
    if (!factory) throw new Error('[Scene] not found: ' + name);
    this.current = factory(this.renderer, ...args);
    this.currentName = name;
    if (this.current.enter) {
      try { this.current.enter(); } catch (e) { console.warn('[Scene] enter err:', e); }
    }
    return this.current;
  }
  update(dt){ if (this.current && this.current.update) this.current.update(dt); }
  render(alpha){
    if (this.current && this.current.render) this.current.render(alpha);
    else this.renderer.render();
  }
  destroy(){
    if (this.current && this.current.exit) {
      try { this.current.exit(); } catch (e) { /* ignore */ }
    }
    this.current = null;
    this.currentName = null;
    this.scenes.clear();
  }
}

/* ============================================================
   [14] CameraController
   ============================================================ */

class CameraController {
  constructor(camera, opts){
    this.camera = camera;
    this.yaw = 0;
    this.pitch = 0;
    this.distance = 0; 
    this.followSpeed = opts.followSpeed || 0.2;
    this.target = { x: 0, y: 1.6, z: 0 }; 
    this.shakeIntensity = 0;
    this.shakeTimer = 0;
    this.shakeOffset = { x: 0, y: 0, z: 0 };
    this.sensitivity = 1.0; 
    this.bobOffsetY = 0;
    this.bobRoll = 0;
    this.hurtOffsetX = 0;
    this.hurtOffsetY = 0;
    // ★ 死亡姿态（在 lookAt 之后统一应用，避免被覆盖导致闪烁）
    this.deathRoll = 0;
    this.deathDrop = 0;
    this.deathPitchOffset = 0;
  }
  
  follow(x, y, z){ 
    this.target.x = x; 
    this.target.y = y; 
    this.target.z = z; 
  }
  
  setBob(yOffset, roll) {
    this.bobOffsetY = yOffset || 0;
    this.bobRoll = roll || 0;
  }

  setHurtOffset(x, y) {
    this.hurtOffsetX = x || 0;
    this.hurtOffsetY = y || 0;
  }

  // ★ 死亡姿态：roll 侧倾弧度，drop 相机下沉距离，pitchOffset 俯仰偏移
  setDeathPose(roll, drop, pitchOffset) {
    this.deathRoll = roll || 0;
    this.deathDrop = drop || 0;
    this.deathPitchOffset = pitchOffset || 0;
  }

  resetDeathPose() {
    this.deathRoll = 0;
    this.deathDrop = 0;
    this.deathPitchOffset = 0;
  }
  
  rotate(dx, dy) {
    this.yaw += dx * 0.002 * this.sensitivity;
    this.pitch = clamp(this.pitch - dy * 0.002 * this.sensitivity, -Math.PI/2 + 0.1, Math.PI/2 - 0.1);
}

  shake(amount, duration){
    this.shakeIntensity = Math.max(this.shakeIntensity, amount || 0.5);
    this.shakeTimer = Math.max(this.shakeTimer, duration || 0.2);
  }

  update(dt){
    if (this.shakeTimer > 0) {
      const i = this.shakeIntensity * (this.shakeTimer / 0.2);
      this.shakeOffset.x = (Math.random() * 2 - 1) * i;
      this.shakeOffset.y = (Math.random() * 2 - 1) * i;
      this.shakeOffset.z = (Math.random() * 2 - 1) * i;
      this.shakeTimer -= dt;
      if (this.shakeTimer <= 0) { this.shakeOffset.x = 0; this.shakeOffset.y = 0; this.shakeOffset.z = 0; }
    }

    const ox = this.target.x + this.shakeOffset.x + this.hurtOffsetX;
    // ★ 硬性抬到地面以上：倒地/死亡时相机基准高度很低，近裁剪面会切进地板，
    //   表现就是“趴下后视角穿到地面底下”。0.32m 低于任何站/蹲姿态，不影响正常视角。
    const oy = Math.max(0.32, this.target.y + this.shakeOffset.y + this.hurtOffsetY + this.bobOffsetY - this.deathDrop);
    const oz = this.target.z + this.shakeOffset.z;

    this.camera.position.set(ox, oy, oz);
    
    const lookX = ox + Math.sin(this.yaw) * Math.cos(this.pitch + this.deathPitchOffset);
    const lookY = oy + Math.sin(this.pitch + this.deathPitchOffset);
    const lookZ = oz - Math.cos(this.yaw) * Math.cos(this.pitch + this.deathPitchOffset);
    this.camera.lookAt(lookX, lookY, lookZ);

    if (this.bobRoll !== 0) {
      this.camera.rotateZ(this.bobRoll);
    }
    // ★ 死亡侧倾（lookAt 之后应用，保证不被覆盖）
    if (this.deathRoll !== 0) {
      this.camera.rotateZ(this.deathRoll);
    }
  }
}
/* ============================================================
   [15] Body
   ============================================================ */
class Body {
  constructor(opts){
    opts = opts || {};
    this.position = { x: opts.x || 0, y: opts.y || 0, z: opts.z || 0 };
    this.velocity = { x: 0, y: 0, z: 0 };
    this.force    = { x: 0, y: 0, z: 0 };
    this.radius   = opts.radius || 1;
    this.height   = opts.height !== undefined ? opts.height : this.radius * 2;
    this.halfH    = this.height / 2;
    this.mass     = opts.mass !== undefined ? opts.mass : 1;
    this.invMass  = this.mass > 0 ? 1 / this.mass : 0;
    this.restitution = opts.restitution !== undefined ? opts.restitution : 0.2;
    this.friction = opts.friction !== undefined ? opts.friction : 0.1;
    // ★ 空中阻力（仅未接地时生效）：默认很小，保留跳跃惯性；飞行物可单独调大。
    this.airDrag = opts.airDrag !== undefined ? opts.airDrag : 0.04;
    this.isStatic = !!opts.isStatic;
    this.shape    = opts.shape || 'circle';
    this.halfW    = opts.halfW || 0;
    this.halfD    = opts.halfD || 0;
    this.yMin     = opts.yMin !== undefined ? opts.yMin : null;
    this.yMax     = opts.yMax !== undefined ? opts.yMax : null;
    this.userData = opts.userData || null;
    this.layer    = opts.layer !== undefined ? opts.layer : 1;
    this.mask     = opts.mask !== undefined ? opts.mask : -1;
    this.ignoreGravity = !!opts.ignoreGravity;
    this.alive = true;
    this.grounded = false;
    this.allowSleep = opts.allowSleep !== false;
    this.sleeping = false;
    this.sleepTimer = 0;
    this.sleepThreshold = opts.sleepThreshold !== undefined ? opts.sleepThreshold : 0.1;
    this.sleepTime = opts.sleepTime !== undefined ? opts.sleepTime : 0.5;
  }
  get footY(){ return this.position.y - this.halfH; }
  get headY(){ return this.position.y + this.halfH; }
  applyImpulse(ix, iy, iz){
    if (this.isStatic) return;
    this.velocity.x += ix * this.invMass;
    this.velocity.y += iy * this.invMass;
    this.velocity.z += iz * this.invMass;
    this.wake();
  }
  applyForce(fx, fy, fz){
    if (this.isStatic) return;
    this.force.x += fx;
    this.force.y += fy;
    this.force.z += fz;
    this.wake();
  }
  wake(){
    this.sleeping = false;
    this.sleepTimer = 0;
  }
}

/* ============================================================
   [16] PhysicsWorld
   ============================================================ */
class PhysicsWorld {
  constructor(opts){
    opts = opts || {};
    this.gravity  = opts.gravity || { x: 0, y: -20, z: 0 };
    this.cellSize = opts.cellSize || 8;
    this.substeps = opts.substeps || 1;
    this.bodies        = [];
    this.dynamicBodies = [];
    this.staticBodies  = [];
    this.hash = new SpatialHash(this.cellSize);
    this.onCollision = null;
    this._contactEvents = [];
    this.enableSleep = opts.enableSleep !== false;
  }
  add(body){
    this.bodies.push(body);
    if (body.isStatic) this.staticBodies.push(body);
    else this.dynamicBodies.push(body);
    return body;
  }
  remove(body){
    let i = this.bodies.indexOf(body);
    if (i >= 0) this.bodies.splice(i, 1);
    i = this.dynamicBodies.indexOf(body);
    if (i >= 0) this.dynamicBodies.splice(i, 1);
    i = this.staticBodies.indexOf(body);
    if (i >= 0) this.staticBodies.splice(i, 1);
    this.hash.remove(body);
  }
  clear(){
    this.bodies.length = 0;
    this.dynamicBodies.length = 0;
    this.staticBodies.length = 0;
    this.hash.clear();
    this._contactEvents.length = 0;
  }
  step(dt){
    const sub = Math.max(1, this.substeps);
    const sdt = dt / sub;
    this._contactEvents.length = 0;
    for (let s = 0; s < sub; s++) {
      this._integrate(sdt);
      this._solveCollisions();
      this._postStep();
    }
    if (this.onCollision) {
      for (const ev of this._contactEvents) {
        try { this.onCollision(ev); } catch (e) { console.warn('[Physics] onCollision err', e); }
      }
    }
  }
  _integrate(dt){
    const g = this.gravity;
    for (const b of this.dynamicBodies) {
      if (b.isStatic || !b.alive) continue;
      
      if (b.sleeping) {
        // ★ 空中不允许睡眠：旧版只看水平速度，垂直起跳（水平速度≈0）会在
        //   半空中睡着，重力积分被跳过，表现就是“跳起来定在空中/平地跳”。
        if (!b.grounded || b.velocity.x !== 0 || b.velocity.y !== 0 || b.velocity.z !== 0 || b.force.x !== 0 || b.force.z !== 0) {
          b.wake();
        } else {
          continue;
        }
      }

      if (this.enableSleep && b.allowSleep) {
        // 睡眠判定必须包含垂直速度与接地状态：站着不动可以睡，腾空不能睡。
        const speed2 = b.velocity.x ** 2 + b.velocity.y ** 2 + b.velocity.z ** 2;
        if (b.grounded && speed2 < b.sleepThreshold ** 2 && !b.sleeping) {
          b.sleepTimer += dt;
          if (b.sleepTimer > b.sleepTime) {
            b.sleeping = true;
            b.velocity.x = 0;
            b.velocity.z = 0;
          }
        } else {
          b.sleepTimer = 0;
        }
      }
      
      if (!b.ignoreGravity) {
        b.velocity.x += (g.x + b.force.x * b.invMass) * dt;
        b.velocity.y += (g.y + b.force.y * b.invMass) * dt;
        b.velocity.z += (g.z + b.force.z * b.invMass) * dt;
      } else {
        b.velocity.x += b.force.x * b.invMass * dt;
        b.velocity.z += b.force.z * b.invMass * dt;
      }
      
      // ★ 摩擦只在接地时生效：旧版把地面摩擦也施加到空中，跳跃后水平速度
      //   每帧被吃掉约 1-friction*dt，起跳不到半秒就被“刹停”，看起来像原地平地跳。
      //   空中只保留极小的空气阻力（airDrag），惯性由起跳瞬间的水平速度决定。
      if (b.friction > 0 && (b.grounded || b.ignoreGravity)) {
        const f = Math.max(0, 1 - b.friction * dt);
        b.velocity.x *= f;
        b.velocity.z *= f;
      } else if (b.airDrag > 0 && !b.grounded) {
        const f = Math.max(0, 1 - b.airDrag * dt);
        b.velocity.x *= f;
        b.velocity.z *= f;
      }
      
      b.position.x += b.velocity.x * dt;
      b.position.y += b.velocity.y * dt;
      b.position.z += b.velocity.z * dt;
      
      b.force.x = 0; b.force.y = 0; b.force.z = 0;
    }
  }
  _canCollide(a, b){
    if ((a.mask & b.layer) === 0) return false;
    if ((b.mask & a.layer) === 0) return false;
    return true;
  }
  _solveCollisions(){
  this.hash.clear();
  for (const b of this.dynamicBodies) if (b.alive && !b.sleeping) this.hash.insert(b);
  
  for (const a of this.dynamicBodies) {
    if (!a.alive || a.isStatic || a.sleeping) continue;
    const neighbors = this.hash.queryCircle(a.position.x, a.position.z, a.radius * 2);
    for (const b of neighbors) {
      if (a === b || b.isStatic || !b.alive) continue;
      if (!this._canCollide(a, b)) continue;
      this._resolveCircleCircle(a, b);
    }
  }
  for (const a of this.dynamicBodies) {
    if (!a.alive || a.isStatic || a.sleeping) continue;
    for (const s of this.staticBodies) {
      if (!s.alive) continue;
      if (!this._canCollide(a, s)) continue;
      if (s.shape === 'aabb') this._resolveCircleAABB(a, s);
      else this._resolveCircleCircle(a, s);
    }
  }

  for (const a of this.dynamicBodies) {
    if (!a.alive || a.isStatic) continue;
    this._solveGround(a);
  }
}

_solveGround(b){
  const footY = b.position.y - b.halfH;
  const vY = b.velocity.y;

  let bestGroundY = 0;
  let bestWall = null;
  for (const s of this.staticBodies) {
    if (!s.alive || s.shape !== 'aabb') continue;
    const sBot = s.yMin !== null ? s.yMin : 0;
    const sTop = s.yMax !== null ? s.yMax : (s.height || Infinity);
    const reachX = s.halfW + b.radius * 0.85;
    const reachZ = s.halfD + b.radius * 0.85;
    if (Math.abs(b.position.x - s.position.x) > reachX) continue;
    if (Math.abs(b.position.z - s.position.z) > reachZ) continue;
    if (footY >= sTop - 0.25 && sTop > bestGroundY) {
      bestGroundY = sTop;
      bestWall = s;
    }
  }

  const stoodOn = footY <= bestGroundY + 0.05 && vY <= 0.5;

  if (stoodOn) {
    b.position.y = bestGroundY + b.halfH;
    if (vY < 0) {
      if(-vY>5)b.landingSpeed=Math.max(b.landingSpeed||0,-vY);
      b.velocity.y = -vY * b.restitution;
      if (Math.abs(b.velocity.y) < 0.5) b.velocity.y = 0;
    }
    b.grounded = true;
  } else {
    b.grounded = false;
  }
}
  _resolveCircleCircle(a, b){
  const aBot = a.position.y - a.halfH;
  const aTop = a.position.y + a.halfH;
  const bBot = b.position.y - b.halfH;
  const bTop = b.position.y + b.halfH;
  if (aTop <= bBot + 0.05 || aBot >= bTop - 0.05) return false;

  const dx = b.position.x - a.position.x;
  const dz = b.position.z - a.position.z;
  const r  = a.radius + b.radius;
  const d2 = dx * dx + dz * dz;
  if (d2 >= r * r || d2 < 1e-9) return false;
  const d = Math.sqrt(d2);
  const nx = dx / d, nz = dz / d;
  const overlap = r - d;
  const invA = a.invMass, invB = b.invMass;
  const totalInv = invA + invB;
  if (totalInv <= 0) return true;
  const corr = overlap / totalInv;
  a.position.x -= nx * corr * invA;
  a.position.z -= nz * corr * invA;
  b.position.x += nx * corr * invB;
  b.position.z += nz * corr * invB;
  const vx = b.velocity.x - a.velocity.x;
  const vz = b.velocity.z - a.velocity.z;
  const vn = vx * nx + vz * nz;
  if (vn > 0) return true;
  const e = Math.min(a.restitution, b.restitution);
  const j = -(1 + e) * vn / totalInv;
  a.velocity.x -= j * nx * invA;
  a.velocity.z -= j * nz * invA;
  b.velocity.x += j * nx * invB;
  b.velocity.z += j * nz * invB;
  return true;
}
  _resolveCircleAABB(c, box){
  const boxBot = box.yMin !== null ? box.yMin : 0;
  const boxTop = box.yMax !== null ? box.yMax : (box.height || Infinity);
  const cBot = c.position.y - c.halfH;
  const cTop = c.position.y + c.halfH;

  if (cTop <= boxBot + 0.05) return false;
  if (cBot >= boxTop - 0.05) return false;

  // 正在下落且脚底靠近墙顶 → 不推，让 _solveGround 落地
  if (c.velocity.y < 0.5 && cBot > boxTop - 0.6 && cBot < boxTop) return false;

  const bx = box.position.x, bz = box.position.z;
  const minX = bx - box.halfW, maxX = bx + box.halfW;
  const minZ = bz - box.halfD, maxZ = bz + box.halfD;
  const cx = clamp(c.position.x, minX, maxX);
  const cz = clamp(c.position.z, minZ, maxZ);
  const dx = c.position.x - cx;
  const dz = c.position.z - cz;
  const d2 = dx * dx + dz * dz;
  if (d2 >= c.radius * c.radius) return false;
  if (d2 < 1e-9) {
    const dl = c.position.x - minX;
    const dr = maxX - c.position.x;
    const dt = c.position.z - minZ;
    const db = maxZ - c.position.z;
    const m = Math.min(dl, dr, dt, db);
    if      (m === dl) { c.position.x = minX - c.radius; c.velocity.x = Math.min(0, c.velocity.x); }
    else if (m === dr) { c.position.x = maxX + c.radius; c.velocity.x = Math.max(0, c.velocity.x); }
    else if (m === dt) { c.position.z = minZ - c.radius; c.velocity.z = Math.min(0, c.velocity.z); }
    else               { c.position.z = maxZ + c.radius; c.velocity.z = Math.max(0, c.velocity.z); }
    return true;
  }
  const d = Math.sqrt(d2);
  const nx = dx / d, nz = dz / d;
  const overlap = c.radius - d;
  c.position.x += nx * overlap;
  c.position.z += nz * overlap;
  const vn = c.velocity.x * nx + c.velocity.z * nz;
  if (vn < 0) {
    if(-vn>8)c.wallImpact=Math.max(c.wallImpact||0,-vn);
    const e = c.restitution;
    c.velocity.x -= (1 + e) * vn * nx;
    c.velocity.z -= (1 + e) * vn * nz;
  }
  return true;
}
  _postStep(){
    for (let i = this.dynamicBodies.length - 1; i >= 0; i--) {
      if (!this.dynamicBodies[i].alive) {
        const b = this.dynamicBodies[i];
        this.dynamicBodies.splice(i, 1);
        const bi = this.bodies.indexOf(b);
        if (bi >= 0) this.bodies.splice(bi, 1);
      }
    }
  }
   raycast(ox, oy, oz, dx, dy, dz, maxDist, filter, articulated = false){
  const len = Math.hypot(dx, dy, dz) || 1;
  const nx = dx / len, ny = dy / len, nz = dz / len;
  let closestT = maxDist;
  let closest  = null;
  for (const b of this.bodies) {
    if (!b.alive) continue;
    if (filter && !filter(b)) continue;
    let t, part, layer, graze;
    const actor = articulated && b.userData?.ref;
    if (actor?.mesh?.partHit && actor.alive && !actor.isDownedState && !actor.status?.isDowned?.()) {
      const hit = actor.mesh.partHit(ox,oy,oz,nx,ny,nz,closestT);
      if (!hit) continue;
      t = hit.t;
      part = hit.part;layer=hit.layer;graze=hit.graze;
    }
    else if (b.shape === 'aabb') t = this._rayAABB(ox, oy, oz, nx, ny, nz, b, closestT);
    else t = this._rayCylinder(ox, oy, oz, nx, ny, nz, b, closestT);
    if (t >= 0 && t < closestT) {
      closestT = t;
      closest = {
        body: b, t, part, layer, graze,
        point: { x: ox + nx * t, y: oy + ny * t, z: oz + nz * t },
      };
    }
  }
  return closest;
}

_rayCylinder(ox, oy, oz, dx, dy, dz, c, maxT){
  const fakeBox = {
    position: c.position,
    halfW: c.radius,
    halfD: c.radius,
    yMin: c.position.y - c.halfH,
    yMax: c.position.y + c.halfH,
  };
  return this._rayAABB(ox, oy, oz, dx, dy, dz, fakeBox, maxT);
}

_rayAABB(ox, oy, oz, dx, dy, dz, box, maxT){
  const minX = box.position.x - box.halfW, maxX = box.position.x + box.halfW;
  const minZ = box.position.z - box.halfD, maxZ = box.position.z + box.halfD;
  const minY = box.yMin !== null && box.yMin !== undefined ? box.yMin : -Infinity;
  const maxY = box.yMax !== null && box.yMax !== undefined ? box.yMax : Infinity;

  let tmin = 0, tmax = maxT;

  if (Math.abs(dx) < 1e-6) {
    if (ox < minX || ox > maxX) return -1;
  } else {
    let t1 = (minX - ox) / dx;
    let t2 = (maxX - ox) / dx;
    if (t1 > t2) { const s = t1; t1 = t2; t2 = s; }
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return -1;
  }

  if (Math.abs(dy) < 1e-6) {
    if (oy < minY || oy > maxY) return -1;
  } else {
    let t1 = (minY - oy) / dy;
    let t2 = (maxY - oy) / dy;
    if (t1 > t2) { const s = t1; t1 = t2; t2 = s; }
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return -1;
  }

  if (Math.abs(dz) < 1e-6) {
    if (oz < minZ || oz > maxZ) return -1;
  } else {
    let t1 = (minZ - oz) / dz;
    let t2 = (maxZ - oz) / dz;
    if (t1 > t2) { const s = t1; t1 = t2; t2 = s; }
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return -1;
  }

  return tmin;
}
  isGrounded(x, y, z, radius) {
    const hit = this.raycast(x, y, z, 0, -1, 0, radius + 0.3, b => b.isStatic || b.userData?.type === 'obstacle');
    return !!hit || y <= radius + 0.1;
  }
}
    

/* ============================================================
   [17] AudioSystem
   ============================================================ */
class AudioSystem {
  constructor(engine){
    this.engine = engine;
    this.ctx = null;
    this.master = null;
    this.bgmGain = null;
    this.sfxGain = null;
    this.voiceGain = null;
    this.enabled = true;
    this._clips = new Map();
    this._currentBGM = null;
    this._volumes = { master: 0.4, bgm: 0.5, sfx: 0.7, voice: 0.8 };
    this._initialized = false;
  }

  async init(){
    if (this._initialized || this.ctx) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) { this.enabled = false; return; }
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this._volumes.master;
      this.master.connect(this.ctx.destination);

      this.bgmGain = this.ctx.createGain();
      this.bgmGain.gain.value = this._volumes.bgm;
      this.bgmGain.connect(this.master);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = this._volumes.sfx;
      this.sfxGain.connect(this.master);

      this.voiceGain = this.ctx.createGain();
      this.voiceGain.gain.value = this._volumes.voice;
      this.voiceGain.connect(this.master);

      this._initialized = true;
    } catch (e) {
      console.warn('[Audio] init fail', e);
      this.enabled = false;
    }
  }

  async resume(){
    if (this.ctx && this.ctx.state === 'suspended') {
      try { await this.ctx.resume(); } catch (e) { /* ignore */ }
    }
  }

  decode(arrayBuffer){
    if (!this.ctx) return Promise.reject(new Error('[Audio] 未初始化'));
    return new Promise((resolve, reject) => {
      this.ctx.decodeAudioData(arrayBuffer, resolve, reject);
    });
  }

  register(name, buffer){
    this._clips.set(name, buffer);
    return this;
  }

  play(name, opts){
    if (!this.enabled || !this.ctx) return null;
    const buffer = this._clips.get(name);
    if (!buffer) {
      console.warn('[Audio] clip not found:', name);
      return null;
    }
    opts = opts || {};
    try {
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = !!opts.loop;
      src.playbackRate.value = opts.pitch !== undefined ? clamp(opts.pitch, 0.1, 10) : 1;
      if (opts.detune) src.detune.value = opts.detune;

      const gain = this.ctx.createGain();
      const vol = opts.volume !== undefined ? opts.volume : 1;
      gain.gain.value = vol;

      let destNode = gain;
      if (opts.pan !== undefined && this.ctx.createStereoPanner) {
        const panNode = this.ctx.createStereoPanner();
        panNode.pan.value = clamp(opts.pan, -1, 1);
        gain.connect(panNode);
        destNode = panNode;
      }

      destNode.connect(this.sfxGain);

      const startTime = this.ctx.currentTime + (opts.delay || 0);
      src.start(startTime);
      src.onended = () => {
        try { src.disconnect(); gain.disconnect(); if (destNode !== gain) destNode.disconnect(); }
        catch (e) { /* ignore */ }
      };
      return { src, gain };
    } catch (e) {
      console.warn('[Audio] play err', e);
      return null;
    }
  }

  playBGM(name, opts){
    if (!this.enabled || !this.ctx) return;
    const buffer = this._clips.get(name);
    if (!buffer) {
      console.warn('[Audio] BGM not found:', name);
      return;
    }
    opts = opts || {};
    if (this._currentBGM) {
      this.stopBGM(opts.crossfade !== undefined ? opts.crossfade : 0.5);
    }
    try {
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = opts.loop !== false;
      const gain = this.ctx.createGain();
      gain.gain.value = 0;
      src.connect(gain).connect(this.bgmGain);
      src.start(0);
      const fadeIn = opts.fadeIn !== undefined ? opts.fadeIn : 1.0;
      if (fadeIn > 0) {
        const now = this.ctx.currentTime;
        gain.gain.linearRampToValueAtTime(1, now + fadeIn);
      } else {
        gain.gain.value = 1;
      }
      this._currentBGM = { src, gain, name };
    } catch (e) {
      console.warn('[Audio] BGM err', e);
    }
  }

  stopBGM(fadeOut){
    if (!this._currentBGM) return;
    const { src, gain } = this._currentBGM;
    const fade = fadeOut !== undefined ? fadeOut : 0.5;
    try {
      if (fade > 0 && this.ctx) {
        const now = this.ctx.currentTime;
        gain.gain.cancelScheduledValues(now);
        gain.gain.setValueAtTime(gain.gain.value, now);
        gain.gain.linearRampToValueAtTime(0, now + fade);
        setTimeout(() => {
          try { src.stop(); src.disconnect(); gain.disconnect(); }
          catch (e) { /* ignore */ }
        }, fade * 1000 + 50);
      } else {
        src.stop();
        src.disconnect();
        gain.disconnect();
      }
    } catch (e) { /* ignore */ }
    this._currentBGM = null;
  }

  setVolume(channel, v){
    this._volumes[channel] = clamp(v, 0, 1);
    if (!this.ctx) return;
    const node = { master: this.master, bgm: this.bgmGain, sfx: this.sfxGain, voice: this.voiceGain }[channel];
    if (node) node.gain.value = this._volumes[channel];
  }

  getVolume(channel){ return this._volumes[channel]; }

  mute(){ this.setVolume('master', 0); }
  unmute(){ this.setVolume('master', 0.4); }

  stopAll(){
    this.stopBGM(0);
    if (this.ctx && this.ctx.state === 'running') {
      // 不 suspend，让用户后续操作仍能播放
    }
  }
}

/* ============================================================
   [18] Loader
   ============================================================ */
class Loader {
  constructor(engine){
    this.engine = engine;
    this.cache = new Map();
    this.pending = new Map();
    this._gltfLoader = new GLTFLoader();
    this._textureLoader = new THREE.TextureLoader();
  }

  async loadGLTF(url, onProgress){
    const key = 'gltf:' + url;
    if (this.cache.has(key)) return this.cache.get(key);
    if (this.pending.has(key)) return this.pending.get(key);
    const promise = new Promise((resolve, reject) => {
      this._gltfLoader.load(
        url,
        gltf => {
          this.cache.set(key, gltf);
          this.pending.delete(key);
          resolve(gltf);
        },
        ev => {
          if (onProgress && ev.total > 0) {
            try { onProgress(ev.loaded / ev.total); } catch (e) { /* ignore */ }
          }
        },
        err => {
          this.pending.delete(key);
          console.error('[Loader] GLTF 加载失败:', url, err);
          reject(err);
        }
      );
    });
    this.pending.set(key, promise);
    return promise;
  }

  async loadTexture(url){
    const key = 'tex:' + url;
    if (this.cache.has(key)) return this.cache.get(key);
    if (this.pending.has(key)) return this.pending.get(key);
    const promise = new Promise((resolve, reject) => {
      this._textureLoader.load(
        url,
        tex => {
          this.cache.set(key, tex);
          this.pending.delete(key);
          resolve(tex);
        },
        undefined,
        err => {
          this.pending.delete(key);
          console.error('[Loader] 贴图加载失败:', url, err);
          reject(err);
        }
      );
    });
    this.pending.set(key, promise);
    return promise;
  }

  async loadJSON(url){
    const key = 'json:' + url;
    if (this.cache.has(key)) return this.cache.get(key);
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      this.cache.set(key, data);
      return data;
    } catch (e) {
      console.error('[Loader] JSON 加载失败:', url, e);
      throw e;
    }
  }

  async loadAudio(url){
    const key = 'audio:' + url;
    if (this.cache.has(key)) return this.cache.get(key);
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const arrayBuffer = await res.arrayBuffer();
      if (this.engine.audio && this.engine.audio.ctx) {
        const audioBuffer = await this.engine.audio.decode(arrayBuffer);
        this.cache.set(key, audioBuffer);
        return audioBuffer;
      }
      // 没有 AudioContext 时返回原始 ArrayBuffer
      this.cache.set(key, arrayBuffer);
      return arrayBuffer;
    } catch (e) {
      console.error('[Loader] 音频加载失败:', url, e);
      throw e;
    }
  }

  async load(url, type){
    switch (type) {
      case 'gltf': case 'glb': return this.loadGLTF(url);
      case 'texture': case 'png': case 'jpg': return this.loadTexture(url);
      case 'audio': case 'mp3': case 'wav': case 'ogg': return this.loadAudio(url);
      case 'json': return this.loadJSON(url);
      default:
        throw new Error('[Loader] 未知类型: ' + type);
    }
  }

  async loadAll(specs, onProgress){
    const results = {};
    const total = specs.length;
    let completed = 0;
    for (const spec of specs) {
      try {
        results[spec.key || spec.url] = await this.load(spec.url, spec.type);
      } catch (e) {
        console.warn('[Loader] loadAll 单项失败:', spec.url, e);
        results[spec.key || spec.url] = null;
      }
      completed++;
      if (onProgress) {
        try { onProgress(completed / total); } catch (e) { /* ignore */ }
      }
    }
    return results;
  }

  get(url, type){
    const prefix = { gltf: 'gltf:', texture: 'tex:', json: 'json:', audio: 'audio:' }[type] || '';
    return this.cache.get(prefix + url);
  }
  has(url, type){
    const prefix = { gltf: 'gltf:', texture: 'tex:', json: 'json:', audio: 'audio:' }[type] || '';
    return this.cache.has(prefix + url);
  }
  clear(){
    for (const [key, value] of this.cache) {
      // 释放贴图
      if (key.startsWith('tex:') && value && value.dispose) {
        try { value.dispose(); } catch (e) { /* ignore */ }
      }
    }
    this.cache.clear();
    this.pending.clear();
  }
}

/* ============================================================
   [19] DevConsole
   ============================================================ */
class DevConsole {
  constructor(engine){
    this.engine = engine;
    this.commands = new Map();
    this.isOpen = false;
    this.history = [];
    this.historyIdx = -1;
    this._bound = false;
    this._registerDefaults();
  }

  _registerDefaults(){
    this.register('help', {
      desc: '显示所有命令',
      usage: 'help [命令名]',
      fn: (args) => {
        if (args[0]) {
          const cmd = this.commands.get(args[0]);
          if (!cmd) return '未知命令：' + args[0];
          return cmd.name + ' — ' + (cmd.desc || '') + '\n用法：' + (cmd.usage || cmd.name);
        }
        const lines = ['可用命令：'];
        const names = [...this.commands.keys()].sort();
        for (const name of names) {
          const cmd = this.commands.get(name);
          lines.push('  ' + name.padEnd(14) + (cmd.desc || ''));
        }
        return lines.join('\n');
      }
    });
    this.register('clear', {
      desc: '清空控制台',
      fn: () => { this._clear(); return ''; }
    });
    this.register('version', {
      desc: '显示引擎版本',
      fn: () => `LaiAsaka Engine v${this.engine.version} · ${this.engine.license}`
    });
    this.register('lang', {
      desc: '切换语言',
      usage: 'lang [code]',
      fn: (args) => {
        if (!args[0]) {
          const langs = this.engine.i18n.getLanguages();
          return '可用语言：' + langs.join(', ') + '\n当前：' + this.engine.currentLanguage;
        }
        const ok = this.engine.setLanguage(args[0]);
        return ok ? `已切换到 ${args[0]}` : `未找到语言 ${args[0]}`;
      }
    });
    this.register('content', {
      desc: '列出已注册内容',
      usage: 'content [表名]',
      fn: (args) => {
        const c = this.engine.content;
        const table = args[0];
        if (!table) {
          const tables = [...c.tables.keys()];
          if (!tables.length) return '内容表为空';
          return '内容表：\n' + tables.map(t => '  ' + t + ' (' + c.count(t) + ')').join('\n');
        }
        const list = c.all(table);
        if (!list.length) return `${table}: 空`;
        return list.map(x => '  ' + x.id + (x.name ? ' — ' + this.engine.i18n.t(x.name) : '')).join('\n');
      }
    });
    this.register('bodies', {
      desc: '显示物理体数量',
      fn: () => {
        const world = this.engine.app && this.engine.app.world;
        if (!world || !world.physics) return '当前无运行中的物理世界';
        const p = world.physics;
        return `bodies=${p.bodyCount}, dynamic=${p.activeCount}, static=${p.bodies.filter(b => b.isStatic).length}`;
      }
    });
    this.register('perf', {
      desc: '切换性能面板',
      fn: () => {
        const pm = this.engine.performance;
        if (!pm) return '性能监控未启用';
        pm.toggle();
        return '性能面板：' + (pm.visible ? '开' : '关');
      }
    });
    this.register('timescale', {
      desc: '设置时间缩放',
      usage: 'timescale <数值>',
      fn: (args) => {
        const s = parseFloat(args[0]);
        if (!isFinite(s)) return '当前时间缩放：' + this.engine.loop.timeScale;
        this.engine.loop.setTimeScale(s);
        return '时间缩放已设为 ' + this.engine.loop.timeScale;
      }
    });
    this.register('pause', {
      desc: '暂停/恢复',
      fn: () => {
        if (this.engine.loop.paused) {
          this.engine.loop.resume();
          return '已恢复';
        } else {
          this.engine.loop.pause();
          return '已暂停';
        }
      }
    });
  }

  register(name, def){
    this.commands.set(name, { name, ...def });
    return this;
  }

  _bind(){
    if (this._bound) return;
    this._bound = true;
    const input = $('dc-input');
    const closeBtn = $('dc-close');
    if (closeBtn) closeBtn.addEventListener('click', () => this.close());
    if (input) {
      input.addEventListener('keydown', (e) => {
        e.stopPropagation();
        if (e.key === 'Enter') {
          const val = input.value;
          input.value = '';
          if (val.trim()) {
            this.history.push(val);
            if (this.history.length > 100) this.history.shift();
            this.historyIdx = this.history.length;
            this.exec(val);
          }
        } else if (e.key === 'Tab') {
          e.preventDefault();
          this._autocomplete(input);
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          if (this.historyIdx > 0) {
            this.historyIdx--;
            input.value = this.history[this.historyIdx] || '';
          }
        } else if (e.key === 'ArrowDown') {
          e.preventDefault();
          if (this.historyIdx < this.history.length - 1) {
            this.historyIdx++;
            input.value = this.history[this.historyIdx] || '';
          } else {
            this.historyIdx = this.history.length;
            input.value = '';
          }
        }
      });
    }
    window.addEventListener('keydown', (e) => {
      if (e.key === '`' || e.key === '~') {
        const tag = e.target && e.target.tagName ? e.target.tagName.toUpperCase() : '';
        if (tag === 'INPUT' || tag === 'TEXTAREA') return;
        e.preventDefault();
        this.toggle();
      } else if (e.key === 'Escape' && this.isOpen) {
        e.preventDefault();
        this.close();
      }
    });
  }

  _autocomplete(input){
    const val = input.value;
    const parts = val.split(/\s+/);
    const cmd = parts[0];
    if (!cmd) return;
    // 唯一候选
    const matches = [...this.commands.keys()].filter(k => k.startsWith(cmd));
    if (matches.length === 1) {
      input.value = matches[0] + (parts.length > 1 ? ' ' + parts.slice(1).join(' ') : '');
    } else if (matches.length > 1) {
      this.log(matches.join('  '));
    }
  }

  toggle(){ if (this.isOpen) this.close(); else this.open(); }
  open(){
    const el = $('dev-console');
    if (!el) return;
    // ★ 控制台在 index.html 里用内联 display:none 收起；只加 .on 类不会覆盖内联样式，
    //   旧版因此“按钮点了没反应”。这里同时写 display，关闭时再收回 none。
    el.classList.add('on');
    el.style.display = 'flex';
    this.isOpen = true;
    this.log('DEV CONSOLE · 输入 help 查看命令', 'sys');
    const input = $('dc-input');
    if (input) setTimeout(() => input.focus(), 30);
  }
  close(){
    const el = $('dev-console');
    if (!el) return;
    el.classList.remove('on');
    el.style.display = 'none';
    this.isOpen = false;
  }

  log(text, cls){
    const out = $('dc-out');
    if (!out) return;
    const line = document.createElement('div');
    line.className = 'line ' + (cls || '');
    line.textContent = text;
    out.appendChild(line);
    out.scrollTop = out.scrollHeight;
    while (out.children.length > 400) out.removeChild(out.firstChild);
  }

  _clear(){
    const out = $('dc-out');
    if (out) out.innerHTML = '';
  }

  exec(raw){
    const str = (raw || '').trim();
    if (!str) return;
    this.log('› ' + str, 'cmd');
    const parts = str.split(/\s+/);
    const name = parts[0].toLowerCase();
    const args = parts.slice(1);
    const cmd = this.commands.get(name);
    if (!cmd) {
      this.log('未知命令：' + name + '（输入 help 查看）', 'err');
      return;
    }
    try {
      const result = cmd.fn(args);
      if (typeof result === 'string' && result.length) this.log(result);
    } catch (e) {
      this.log('错误：' + (e && e.message ? e.message : String(e)), 'err');
    }
  }
}

/* ============================================================
   [20] ModeRegistry
   ============================================================ */
class ModeRegistry {
  constructor(){ this.modes = new Map(); }
  register(id, spec){
    if (this.modes.has(id)) console.warn('[Mode] 重复注册:', id);
    this.modes.set(id, Object.freeze({ id, ...spec }));
    return this;
  }
  get(id){ return this.modes.get(id); }
  has(id){ return this.modes.has(id); }
  all(){ return Array.from(this.modes.values()); }
  ids(){ return Array.from(this.modes.keys()); }
}

/* ============================================================
   [20.5] ProfileSystem · 玩法预设与难度评估
   ------------------------------------------------------------
   玩家通过 profile 控制"仿真 ↔ 游戏性"平衡。
   每个 profile 是一组扁平配置键值对，例如：
     hud.hpBar: true
     combat.limbDamage: false
     skills.enabled: true

   引擎提供：
     registerProfiles(data)  注册预设表（content.js 调用）
     setProfile(id)          应用预设
     set(key, value)         自定义单键
     get(key, defaultValue)  读取
     assess()                返回实时难度评分
     onChange(fn)            配置变化回调
   ============================================================ */
class ProfileSystem {
  constructor(engine){
    this.engine = engine;
    this.profiles = new Map();
    this.current = {};
    this.currentProfileId = null;
    this.custom = false;
    this._listeners = new Set();

    // 辅助项权重（开启 = 游戏变简单）
    this.auxWeights = {
      'hud.hpBar': 1.5,
      'hud.cpBar': 1.0,
      'hud.ammoCounter': 1.0,
      'hud.taskList': 0.5,
      'visual.damageNumbers': 1.5,
      'visual.hitMarkers': 1.0,
      'visual.minimap': 2.0,
      'visual.enemyOutline': 2.5,
      'visual.extractGuide': 1.5,
      'skills.enabled': 3.0,
      'skills.cooldownReduction': 2.0,
    };
    // 仿真项权重（开启 = 游戏变难）
    this.realismWeights = {
      'combat.limbDamage': 2.0,
      'combat.armorLayerBreak': 2.0,
      'combat.bulletDrop': 2.5,
      'combat.headshotInstantKill': 1.5,
      'combat.realisticRecoil': 2.0,
      'combat.realisticReload': 1.0,
      'combat.friendlyFire': 1.5,
    };
  }

  registerProfiles(profilesData){
    if (!profilesData) return;
    for (const [id, p] of Object.entries(profilesData)) {
      this.profiles.set(id, p);
    }
  }

  // ★ 必须带 id：主菜单用 i.id 绑定选项。旧版只返回配置对象，
  //   所有选项的 id 都是 undefined，点击后永远回落到默认预设。
  list(){ return Array.from(this.profiles.entries()).map(([id, p]) => Object.assign({ id }, p)); }
  has(id){ return this.profiles.has(id); }

  setProfile(id){
    const p = this.profiles.get(id);
    if (!p) { console.warn('[Profile] 未找到预设:', id); return false; }
    // ★ 体验性设置（灵敏度/陀螺仪/瞄准方式）和小队完整性保护属于“玩家自己的选择”，
    //   切换玩法预设时不能被清空；游戏性 HUD 默认值仍随预设变化。
    const keep = {};
    const persist = ['input.layout','input.bindings','input.sensitivity','input.wheelSensitivity','input.throwPower',
      'input.adsToggle','input.autoAdsOnFire','input.autoBreathOnAds','input.breathHold',
      'input.gyroSensitivity','input.gyroEnabled','world.squadProtect','visual.modelQuality','visual.autoQuality'];
    for (const k of persist) if (k in this.current) keep[k] = this.current[k];
    this.currentProfileId = id;
    this.custom = false;
    this.current = {};
    this._flatten(p.config || {}, '', this.current);
    for (const k in keep) if (k.startsWith('input.') || !(k in this.current)) this.current[k] = keep[k];
    this._notify();
    return true;
  }

  set(key, value){
    this.current[key] = value;
    this.custom = true;
    this._notify();
  }

  get(key, defaultValue){
    if (key in this.current) return this.current[key];
    return defaultValue;
  }

  _flatten(obj, prefix, out){
    for (const k in obj) {
      const fullKey = prefix ? prefix + '.' + k : k;
      const v = obj[k];
      if (v && typeof v === 'object' && !Array.isArray(v)) {
        this._flatten(v, fullKey, out);
      } else {
        out[fullKey] = v;
      }
    }
  }

  /* 实时难度评估 */
  assess(){
    let auxSum = 0, auxMax = 0;
    for (const [key, w] of Object.entries(this.auxWeights)) {
      auxMax += w;
      if (this.get(key, false) === true) auxSum += w;
    }
    let realismSum = 0, realismMax = 0;
    for (const [key, w] of Object.entries(this.realismWeights)) {
      realismMax += w;
      if (this.get(key, false) === true) realismSum += w;
    }
    const auxRatio = auxMax > 0 ? auxSum / auxMax : 0;
    const realismRatio = realismMax > 0 ? realismSum / realismMax : 0;
    const raw = realismRatio - auxRatio;
    const score = clamp(0.5 + raw * 0.4, 0.05, 0.95);

    let tier, label, rewardMul;
    if      (score < 0.20) { tier = 'casual';     label = 'profile.tier.casual';     rewardMul = 0.5; }
    else if (score < 0.40) { tier = 'normal';     label = 'profile.tier.normal';     rewardMul = 0.75; }
    else if (score < 0.60) { tier = 'tactical';   label = 'profile.tier.tactical';   rewardMul = 1.0; }
    else if (score < 0.80) { tier = 'hardcore';   label = 'profile.tier.hardcore';   rewardMul = 1.5; }
    else                   { tier = 'simulation'; label = 'profile.tier.simulation'; rewardMul = 2.0; }

    return {
      score: Math.round(score * 100) / 100,
      tier, label, rewardMul,
      profileId: this.custom ? 'custom' : this.currentProfileId,
      auxRatio, realismRatio,
    };
  }

  onChange(fn){
    this._listeners.add(fn);
    return () => this._listeners.delete(fn);
  }

  _notify(){
    const assessment = this.assess();
    for (const fn of this._listeners) {
      try { fn(assessment); } catch (e) { console.warn('[Profile] listener err', e); }
    }
  }
}

/* ============================================================
   [21] Engine · 总装
   ============================================================ */

const BUILTIN_LOCALE_ZH = {
  'engine.title': 'LaiAsaka',
  'engine.subtitle': 'ENGINE',
  'engine.copyright': '© 2026 <b>ZpycuA</b> · 游戏本体 Apache-2.0 · 资产 CC BY-NC 4.0',
  'ui.boot.loading': '正在初始化引擎…',
  'ui.menu.title': 'Asaka Straight Project',
  'ui.menu.subtitle': 'LaiAsaka Engine',
  'ui.menu.start': '进 入 战 区',
  'ui.menu.train': '训 练 场',
  'ui.game.task_title': '📋 任务',
  'ui.game.hp': '生命',
  'ui.game.cp': '耦合',
  'ui.game.protect_l1': '冷兵器',
  'ui.game.protect_l2': '+热兵器',
  'ui.game.protect_l3': '全防护',
  'ui.game.extract_progress': '撤 离 中',
  'ui.pause.title': '暂 停',
  'ui.pause.resume': '继续',
  'ui.pause.quit': '放弃并返回',
  'ui.result.extract_success': '撤 离 成 功',
  'ui.result.operation_failed': '作 战 失 败',
  'ui.result.again': '再来一次',
  'ui.result.menu': '返回菜单',
  'ui.console.title': 'DEV CONSOLE · 输入 help 查看命令',
  'ui.console.placeholder': 'help',
};

class Engine {
  constructor(){
    this.name    = 'LaiAsaka';
    this.version = '3.3.0';
    this.author  = 'ZpycuA';
    this.license = 'Apache-2.0 (code) / CC BY-NC 4.0 (assets)';

    // 子系统（无依赖，构造函数里直接创建）
    this.bus          = new EventBus();
    this.input        = new InputSystem();
    this.i18n         = new I18nSystem();
    this.content      = new ContentRegistry();
    this.save         = new SaveSystem('LaiAsaka_Save_v3');
    this.meshes       = new MeshFactory();
    this.modeRegistry = new ModeRegistry();
    this.profile      = new ProfileSystem(this);
    this.devConsole   = new DevConsole(this);
    this.loader       = new Loader(this);
    this.audio        = new AudioSystem(this);
    this.performance  = new PerformanceMonitor();

    // 延迟创建（需要 canvas / 依赖注入）
    this.renderer   = null;
    this.scenes     = null;
    this.loop       = null;
    this.cameraCtl  = null;
    this.app        = null;

    this.currentLanguage = 'zh-CN';
    this._initialized = false;
    this._destroyed = false;
  }

  async init({ canvas, locale, defaultLocale }){
    if (this._initialized) {
      console.warn('[Engine] 重复 init 调用被忽略');
      return this;
    }
    if (!canvas) {
      throw new Error('[Engine] init 需要 canvas 参数');
    }

    // ---- 1. 语言 ----
    const loadedLocales = locale || {};
    for (const [code, table] of Object.entries(loadedLocales)) {
      this.i18n.register(code, table);
    }
    if (!this.i18n.getLanguages().length) {
      this.i18n.register('zh-CN', BUILTIN_LOCALE_ZH);
    }
    const defCode = defaultLocale ||
      (this.i18n.hasLanguage('zh-CN') ? 'zh-CN' : this.i18n.getLanguages()[0]);
    this.i18n.setFallback(this.i18n.tables.get(defCode) || BUILTIN_LOCALE_ZH);
    this.i18n.setLanguage(defCode);
    this.currentLanguage = defCode;
    this.i18n.applyToDOM(document);

    // ---- 2. 输入 ----
    this.input.attach(canvas);

    // ---- 3. 渲染 ----
    this.renderer = new Renderer3D(canvas);
    this.renderer.onQualityChange = (level, fps) => {
      try { this.profile.set('visual.modelQuality', level); } catch (_) {}
      try {
        const names = { low: '低', medium: '中', high: '高', ultra: '极高' };
        this.app && this.app._hint && this.app._hint('帧率偏低（' + Math.round(fps) + ' fps），画质已自动降到「' + (names[level] || level) + '」。', 'y');
      } catch (_) {}
      console.info('[Renderer] 自动降档到 ' + level + '（' + Math.round(fps) + ' fps）');
    };
    try { this.renderer.setQuality(detectDefaultQuality()); } catch (e) { console.warn('[Engine] initial quality failed', e); }
    this.scenes   = new SceneManager(this.renderer);
    this.cameraCtl = new CameraController(this.renderer.camera, { followSpeed: 0.15 });

    // ---- 4. 主循环 ----
    this.loop = new FixedLoop({
      step: 1/60,
      maxSteps: 4,
      onStep: (dt) => {
        const stepStart = performance.now();
        if (this.scenes) this.scenes.update(dt);
        if (this.app && this.app.world && this.app.world.running &&
            typeof this.app.world.update === 'function') {
          try { this.app.world.update(dt); }
          catch (e) { console.error('[Engine] world.update err:', e); }
        }
        if (this.cameraCtl) this.cameraCtl.update(dt);
        this.bus.emit('step', dt);
        this.performance.recordStep(performance.now() - stepStart);
      },
      onRender: (alpha) => {
        const renderStart = performance.now();
        if (this.scenes) this.scenes.render(alpha);
        else if (this.renderer) this.renderer.render();
        this.performance.recordRender(performance.now() - renderStart, this.renderer?.drawCalls || 0);
        this.bus.emit('render', alpha);
      },
      onFrame: (frameTime) => {
        this.performance.recordFrame(frameTime);
        this.performance.update();
      }
    });

    // ---- 5. 控制台 ----
    this.devConsole._bind();

    // ---- 6. 输入动作 ----
    this.input.registerAction('fire',   { mouse: 'left' });
    this.input.registerAction('reload', { keys: ['r'] });
    this.input.registerAction('pause',  { keys: ['escape'] });
    this.input.registerAction('switchWeapon', { keys: ['f'] });

    // ---- 7. 音频（延迟到首次交互） ----
    const initAudioOnce = () => {
      this.audio.init().then(() => this.audio.resume()).catch(() => {});
      window.removeEventListener('pointerdown', initAudioOnce);
      window.removeEventListener('keydown', initAudioOnce);
    };
    window.addEventListener('pointerdown', initAudioOnce, { once: true });
    window.addEventListener('keydown', initAudioOnce, { once: true });

    // ---- 8. 语言切换回调 ----
    this.i18n.onLanguageChange((code) => {
      this.currentLanguage = code;
      this.bus.emit('languageChanged', code);
    });

    this._initialized = true;
    return this;
  }

  /* --- 物理工厂 --- */
  physicsFactory(opts){
  return new PhysicsWorld(Object.assign({
    gravity: { x: 0, y: -20, z: 0 },
    cellSize: 8,
    substeps: 1,
    enableSleep: false,
  }, opts || {}));
}

  /* --- 主循环控制 --- */
  start(){
    if (!this.loop) { console.warn('[Engine] 未初始化，不能 start()'); return; }
    this.loop.start();
    this.bus.emit('engineStarted');
  }
  stop(){
    if (this.loop) this.loop.stop();
    this.bus.emit('engineStopped');
  }
  pause(){ if (this.loop) this.loop.pause(); }
  resume(){ if (this.loop) this.loop.resume(); }
  setTimeScale(s){ if (this.loop) this.loop.setTimeScale(s); }

  /* --- 语言 --- */
  setLanguage(code){
    if (!this.i18n.hasLanguage(code)) {
      console.warn('[Engine] 未加载语言:', code);
      return false;
    }
    const ok = this.i18n.setLanguage(code);
    if (ok) {
      this.i18n.applyToDOM(document);
    }
    return ok;
  }

  /* --- 事件转发 --- */
  on(name, fn){ return this.bus.on(name, fn); }
  once(name, fn){ return this.bus.once(name, fn); }
  off(name, fn){ this.bus.off(name, fn); }
  emit(name, payload){ this.bus.emit(name, payload); }

  /* --- 存档 --- */
  saveGame(data){
    if (data) this.save.data = data;
    return this.save.save();
  }
  loadGame(defaults){
    return this.save.load(defaults);
  }

  /* --- 内容快捷方法 --- */
  getContent(table, id){ return this.content.get(table, id); }
  allContent(table){ return this.content.all(table); }

  /* --- 销毁 --- */
  destroy(){
    if (this._destroyed) return;
    this._destroyed = true;
    this.stop();
    if (this.app && this.app.world && this.app.world.destroy) {
      try { this.app.world.destroy(); } catch (e) { /* ignore */ }
    }
    if (this.scenes) this.scenes.destroy();
    if (this.renderer) this.renderer.dispose();
    if (this.audio) this.audio.stopAll();
    this.bus.clear();
    this.content.clear();
    this.loader.clear();
    this._initialized = false;
  }
}

/* ============================================================
   [22] 导出
   ============================================================ */
export {
  Engine,
  EventBus,
  ObjectPool,
  SpatialHash,
  FixedLoop,
  I18nSystem,
  ContentRegistry,
  SaveSystem,
  InputSystem,
  VirtualJoystick,
  PerformanceMonitor,
  Renderer3D,
  MeshFactory,
  SceneManager,
  CameraController,
  Body,
  PhysicsWorld,
  AudioSystem,
  Loader,
  DevConsole,
  ModeRegistry,
  ProfileSystem,
  Utils,
};
