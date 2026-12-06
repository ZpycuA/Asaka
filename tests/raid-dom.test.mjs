// 无浏览器下的 RaidDirector DOM 回归：
//  - 开场过场真的能开始/推进（旧版 _startCinematic 调了不存在的 _updateCinematic，
//    抛出后被 startAsakaRaid 的 catch 吞掉，结果没有过场、目标距离冻结、交互全失效）；
//  - 目标 HUD 只有一个、距离随玩家位置更新。
import test from 'node:test';
import assert from 'node:assert/strict';

class ClassList {
  constructor() { this.s = new Set(); }
  add(...c) { c.forEach(x => this.s.add(x)); }
  remove(...c) { c.forEach(x => this.s.delete(x)); }
  contains(c) { return this.s.has(c); }
  toggle(c, on) { if (on === undefined) on = !this.s.has(c); if (on) this.s.add(c); else this.s.delete(c); }
}

class El {
  constructor(tag) {
    this.tagName = String(tag).toUpperCase();
    this.id = '';
    this.className = '';
    this.children = [];
    this.parentNode = null;
    this.style = {};
    this.classList = new ClassList();
    this._text = '';
    this._html = '';
    this.listeners = new Map();
  }
  appendChild(c) { c.parentNode = this; this.children.push(c); return c; }
  removeChild(c) {
    const i = this.children.indexOf(c);
    if (i >= 0) this.children.splice(i, 1);
    c.parentNode = null;
    return c;
  }
  remove() { if (this.parentNode) this.parentNode.removeChild(this); }
  addEventListener(type, fn) {
    if (!this.listeners.has(type)) this.listeners.set(type, []);
    this.listeners.get(type).push(fn);
  }
  fire(type, ev) { for (const fn of (this.listeners.get(type) || [])) fn(ev || {}); }
  querySelector(sel) {
    const want = sel[0] === '.' ? sel.slice(1) : null;
    if (!want) return null;
    const walk = (e) => {
      for (const c of e.children) {
        if ((c.className || '').split(/\s+/).includes(want)) return c;
        const hit = walk(c);
        if (hit) return hit;
      }
      return null;
    };
    return walk(this);
  }
  get textContent() { return this._text; }
  set textContent(v) { this._text = String(v == null ? '' : v); }
  get firstChild() { return this.children[0] || null; }
  get innerHTML() { return this._html; }
  set innerHTML(v) { this._html = String(v == null ? '' : v); this.children = []; }
}

function makeDoc() {
  const body = new El('body');
  const head = new El('head');
  const hud = new El('div'); hud.id = 'hud'; body.appendChild(hud);
  const topLeft = new El('div'); topLeft.id = 'top-left'; hud.appendChild(topLeft);
  const doc = {
    body,
    head,
    createElement(tag) { return new El(tag); },
    getElementById(id) {
      const walk = (e) => {
        if (e.id === id) return e;
        for (const c of e.children) { const hit = walk(c); if (hit) return hit; }
        return null;
      };
      return walk(body) || walk(head);
    },
    querySelectorAll(sel) {
      if (sel[0] !== '#') return [];
      const want = sel.slice(1);
      const out = [];
      const walk = (e) => {
        if (e.id === want) out.push(e);
        for (const c of e.children) walk(c);
      };
      walk(body); walk(head);
      return out;
    },
  };
  return doc;
}

function makeWorld(playerZ = 80) {
  const world = {
    running: true,
    player: {
      charSpec: { prazer: false },
      body: { position: { x: 0, y: 1, z: playerZ }, halfH: 0.9 },
      angle: 0,
    },
    enemies: [],
    pois: [],
    obstacles: [],
    extracts: [{ x: 0, z: 80, locked: true }],
    engine: {
      cameraCtl: { shake() {}, follow() {}, setBob() {}, yaw: 0, pitch: 0 },
      renderer: { scene: { remove() {} } },
      content: { get() { return null; } },
    },
    physics: { remove() {} },
    _buildFromLayout(layout) {
      for (const o of (layout && layout.obstacles) || []) {
        this.obstacles.push({ mesh: null, body: { position: { x: o.x, z: o.z }, halfW: (o.w || 3) / 2, halfD: (o.d || 3) / 2 } });
      }
    },
    _spawnSmokeField() {},
    _spawnSpark() {},
    _log() {},
    _hint() {},
    addAlert() {},
    _spawnEnemy() {},
    actionProcess: {
      isRunning() { return false; },
      start(opts) { opts.onComplete && opts.onComplete(); return true; },
    },
  };
  return world;
}

const cfg = {
  objectives: {
    power: { x: -45, z: 35, r: 5, label: '变电站' },
    breach: { x: 0, z: 5, r: 5, label: '厂房大门' },
    entry: { x: 32, z: -18, r: 5, label: '东侧缺口' },
    boss: { x: 0, z: -16, r: 10, label: '办公室' },
    intel: { x: 4, z: -17, r: 4, label: '保险柜' },
    extract: { x: 0, z: 82, r: 8, label: '南门撤离' },
  },
  door: { x: 0, z: 5, w: 4.4, d: 0.6, yMin: 0, yMax: 3.2 },
  cinema: [
    { t: 0, cam: [-6, 4.2, 98], look: [0, 3.2, 5], text: '城西北。NF-17C。' },
    { t: 2.6, cam: [9, 2.4, 88], look: [0, 1.6, 80], text: '队伍。一条退路。' },
    { t: 5.2, cam: [0, 2.2, 72], look: [0, 2, 5], text: '按计划走。' },
  ],
  duration: 7.6,
};

async function loadRaid() {
  const mod = await import('../src/asaka/raid.js');
  return mod.RaidDirector;
}

const app = { asakaSave: { data: { flags: { factory_route: 'front' } } } };

test('RaidDirector.start：过场能真正开始并推进（回归 _startCinematic 抛错）', async () => {
  const RaidDirector = await loadRaid();
  const prevDoc = globalThis.document;
  const doc = makeDoc();
  globalThis.document = doc;
  try {
    const world = makeWorld(80);
    const d = new RaidDirector(app, world, cfg);
    assert.doesNotThrow(() => d.start());
    assert.equal(d.cinematicActive, true, '开场过场应进入播放状态');
    const cinema = doc.body.children.find(e => e.id === 'raid-cinema');
    assert.ok(cinema, '过场层应挂到 body');
    assert.equal(d._sub.textContent, '城西北。NF-17C。');
    d.updateCinematic(3.0);
    assert.equal(d._sub.textContent, '队伍。一条退路。');
    d.updateCinematic(3.0);
    assert.equal(d._sub.textContent, '按计划走。');
    d.updateCinematic(2.0);
    assert.equal(d.cinematicActive, false, '7.6s 后过场应结束');
    d.destroy();
  } finally {
    if (prevDoc === undefined) delete globalThis.document; else globalThis.document = prevDoc;
  }
});

test('RaidDirector：目标 HUD 距离随玩家位置更新', async () => {
  const RaidDirector = await loadRaid();
  const prevDoc = globalThis.document;
  const doc = makeDoc();
  globalThis.document = doc;
  try {
    const world = makeWorld(80);
    const d = new RaidDirector(app, world, cfg);
    d.start();
    d._endCinematic();
    const hud = doc.querySelectorAll('#raid-objective');
    assert.equal(hud.length, 1);
    assert.match(hud[0].querySelector('.ro-dist').textContent, /距离 75 m/);
    world.player.body.position.z = 40;
    d.update(0.25);
    assert.match(doc.querySelectorAll('#raid-objective')[0].querySelector('.ro-dist').textContent, /距离 35 m/);
    d.destroy();
  } finally {
    if (prevDoc === undefined) delete globalThis.document; else globalThis.document = prevDoc;
  }
});

test('RaidDirector：重复 start 后屏幕只剩一套目标 HUD', async () => {
  const RaidDirector = await loadRaid();
  const prevDoc = globalThis.document;
  const doc = makeDoc();
  globalThis.document = doc;
  try {
    const d1 = new RaidDirector(app, makeWorld(80), cfg);
    d1.start();
    const d2 = new RaidDirector(app, makeWorld(80), cfg);
    d2.start();
    assert.equal(doc.querySelectorAll('#raid-objective').length, 1);
    assert.equal(doc.body.children.filter(e => e.id === 'raid-cinema').length, 1);
    d2.destroy();
    assert.equal(doc.querySelectorAll('#raid-objective').length, 0);
    assert.equal(doc.body.children.filter(e => e.id === 'raid-cinema').length, 0);
  } finally {
    if (prevDoc === undefined) delete globalThis.document; else globalThis.document = prevDoc;
  }
});
