import {carriedCard,ease} from '../interactions.js';
/* ============================================================
   LaiAsaka · NF-17C 剧情 raid 的切片导演
   ------------------------------------------------------------
   服务主模式与 Straight 的 factory_slice：
     · 开场 3 镜头过场（相机 / 字幕 / 跳过）
     · 目标阶段：断电 → 破门 / 东侧缺口 → Boss → 货运单 → 撤离
     · 目标 HUD、交互提示、门体碰撞、撤离锁定
   约束：
     · 只读 factory_slice.json 的 raid 段；
     · 不新增大系统；没有配置就完全不启动。
   ============================================================ */

// ★ 切片导演是单实例：重复出击/热更新/开发命令连点都不允许在屏幕上叠出第二套目标 HUD。
//   旧的 RaidDirector 在创建新实例时被 destroy()（同时清掉它的 DOM）。
let ACTIVE_DIRECTOR = null;

const DOM_IDS = ['raid-objective', 'raid-prompt', 'raid-cinema'];

function raidDoc() {
  return (typeof document === 'undefined') ? null : document;
}

const STAGE_ORDER = { power: 0, breach: 1, entry: 1, boss: 2, intel: 3, extract: 4 };

const STAGE_INFO = {
  power:  { title: '切断变电站电源', detail: '只切厂房与通讯，不碰生活区。' },
  breach: { title: '破开厂房大门',   detail: '正门是主入口；东侧卷帘门可刷卡进入，卡在院里货箱上。' },
  entry:  { title: '从西侧排水渠进入', detail: '排水渠通向厂房西墙。闸门要手动升起，不会触发警报。' },
  boss:   { title: '找到谢廖沙顿',   detail: '他在厂房北侧的办公室。' },
  intel:  { title: '取走货运单',     detail: '保险柜在办公室北侧。' },
  extract:{ title: '从南门撤离',     detail: '货运单到手。南门在出生点方向。' },
};

export class RaidDirector {
  constructor(app, world, cfg) {
    this.app = app;
    this.world = world;
    this.cfg = cfg || {};
    this.stage = null;
    this.powered = false;
    this.intelTaken = false;
    this.doorOpen = false;
    this.cinematicActive = false;
    this.cineT = 0;
    this._cineGrace = 0.45;
    this._cineKey = null;
    this._cineElapsed = 0;
    this._destroyed = false;
    this._started = false;
    this._sawBoss = false;
    this._poi = null;
    this.cardDoors = [];
    this._cardPickup = null;
    this._cardPoi = null;
    this.cardTaken = false;
    this._hudT = 0;
    this._promptT = 0;
    this._hud = null;
    this._prompt = null;
    this._cinema = null;
    this._sub = null;
    this._style = null;
    this._shots = Array.isArray(this.cfg.cinema) && this.cfg.cinema.length
      ? this.cfg.cinema.slice()
      : [
          { t: 0, cam: [-6, 4.2, 98], look: [0, 3.2, 5], text: '城西北。NF-17C。' },
          { t: 2.6, cam: [9, 2.4, 88], look: [0, 1.6, 80], text: '队伍。一条退路。' },
          { t: 5.2, cam: [0, 2.2, 72], look: [0, 2.0, 5], text: '按计划走。' },
        ];
    this._cineDuration = Number(this.cfg.duration) || 7.6;
  }

  start() {
    if (this._destroyed) return false;
    if (!this.world || !this.world.player) return false;
    if (this._started) return true;
    this._started = true;
    // ★ 先接管单实例：任何旧导演（上一个世界/上一次出击）连同它的 HUD 一起清掉，
    //   这样屏幕上永远只有一套“行动目标”。
    if (ACTIVE_DIRECTOR && ACTIVE_DIRECTOR !== this) {
      try { ACTIVE_DIRECTOR.destroy(); } catch (_) {}
    }
    ACTIVE_DIRECTOR = this;
    this._cleanStaleDom();
    this._injectStyle();
    this._buildHud();
    this._lockExtracts();
    this._addDoor();
    this._sealSideDoors();
    const route = this._route();
    const initial = route === 'cut' ? 'power' : (route === 'drain' ? 'entry' : 'breach');
    this._setStage(initial);
    if(this.world.modeId!=='straight')this._startCinematic();
    return true;
  }

  // ★ 厂房侧墙在 z=-18 左右各有一个 4.4m 的缺口（东侧是门禁卷帘门，西侧是排水渠）。
  //   旧版排水路线直接留一个可走进去的洞，等于“门禁卡/破门都没意义”。
  //   现在：东侧永远是读卡卷帘门；西侧是排水闸门——只有排水路线能打开，
  //   而且必须交互升起闸门，不能从缝里直接钻进去。
  _sealSideDoors() {
    const list = Array.isArray(this.cfg.sideDoors) ? this.cfg.sideDoors : [];
    this.sealedDoors = [];
    this.cardDoors = [];
    this.drainDoor = null;
    if (!list.length) return;
    const route = this._route();
    for (const d of list) {
      if (!d) continue;
      // 东侧读卡门：任何路线都存在，是“安静备选入口”。
      if (d.requires) { this._addCardDoor(d); continue; }
      // 西侧排水闸门：只在排水路线生成可开启的实体门。
      if (d.drain) {
        if (route === 'drain') this._addDrainDoor(d);
        else this._sealGap(d, '排水闸门已经焊死');
        continue;
      }
      this._sealGap(d, '西侧侧门已经焊死');
    }
    if (this.sealedDoors.length && this.world._log) {
      this.world._log('西侧侧门已经焊死。', 'y');
    }
    if (this.cardDoors.length) {
      this._spawnKeycard();
      if (this.world._log) this.world._log('东侧卷帘门有读卡器。门禁卡在院子里的货箱上。', 'y');
    }
    if (this.drainDoor && this.world._log) {
      this.world._log('西侧排水闸门还锁着。走到闸门旁可以手动升起。', 'y');
    }
  }

  _sealGap(d, text) {
    const before = this.world.obstacles.length;
    try {
      this.world._buildFromLayout({
        obstacles: [Object.assign({ type: 'building', color: 0x6a5a48, noPoi: true }, d, { requires: undefined, drain: undefined, label: undefined })],
      });
    } catch (e) { console.warn('[Raid] 侧门封闭失败', d.id, e); return; }
    const o = this.world.obstacles[before];
    if (o) { o.raidSealed = true; o.raidLabel = text; this.sealedDoors.push(o); }
  }

  // 排水闸门：实体卷闸，交互 1.8s 升起。它不扣卡、不触发警报。
  _addDrainDoor(d) {
    const before = this.world.obstacles.length;
    try {
      this.world._buildFromLayout({
        obstacles: [Object.assign({ type: 'building', color: 0x4a4038, noPoi: true }, d, { requires: undefined, label: undefined })],
      });
    } catch (e) { console.warn('[Raid] 排水闸门生成失败', e); return; }
    const obs = this.world.obstacles[before] || null;
    // 闸门上的横向加强筋/黄黑警示条，让玩家一眼看出“这是门，不是墙缝”。
    try {
      const scene = this.world.engine.renderer.scene;
      for (const dy of [0.9, 2.0, 3.1]) {
        const bar = this.world.engine.meshes.build('obstacle', { w: 0.14, h: 0.12, d: 4.1, color: 0xc8a23a, noPoi: true });
        bar.position.set(d.x + (d.id === 'west' ? -0.36 : 0.36), dy, d.z);
        scene.add(bar);
        if (!this._drainBars) this._drainBars = [];
        this._drainBars.push(bar);
      }
    } catch (_) {}
    const poi = { x: d.x, z: d.z, type: 'container', color: '#c8a23a' };
    this.world.pois.push(poi);
    this.drainDoor = { cfg: d, obs, poi, open: false };
  }

  _nearDrainDoor() {
    if (!this._onGroundFloor()) return null;
    const p = this._playerPos();
    const dd = this.drainDoor;
    if (!p || !dd || dd.open) return null;
    const dist = Math.hypot(p.x - dd.cfg.x, p.z - dd.cfg.z);
    return dist < 3.4 ? { door: dd, dist } : null;
  }

  _openDrainDoor() {
    const dd = this.drainDoor;
    if (!dd || dd.open) return;
    dd.open = true;
    const o = dd.obs;
    if (o) {
      try { if (o.mesh) this.world.engine.renderer.scene.remove(o.mesh); } catch (_) {}
      try { if (o.body) this.world.physics.remove(o.body); } catch (_) {}
      const i = this.world.obstacles.indexOf(o);
      if (i >= 0) this.world.obstacles.splice(i, 1);
      dd.obs = null;
    }
    try {
      const scene = this.world.engine.renderer.scene;
      for (const b of (this._drainBars || [])) scene.remove(b);
      this._drainBars = [];
    } catch (_) {}
    const i = this.world.pois.indexOf(dd.poi);
    if (i >= 0) this.world.pois.splice(i, 1);
    try { this.world._spawnSmokeField(dd.cfg.x, dd.cfg.z, 1.8, 4, null); } catch (_) {}
    this.world._log('排水闸门升起来了。渠里只有水声。', 'g');
    this.world._hint('闸门开了。钻进去，别在渠口停留。', 'p');
  }

  _addCardDoor(d) {
    const before = this.world.obstacles.length;
    try {
      this.world._buildFromLayout({
        obstacles: [Object.assign({ type: 'building', color: 0x5a5f66, noPoi: true }, d)],
      });
    } catch (e) { console.warn('[Raid] 卷帘门生成失败', d.id, e); return; }
    const obs = this.world.obstacles[before] || null;
    let reader = null;
    try {
      const scene = this.world.engine.renderer.scene;
      reader = this.world.engine.meshes.build('obstacle', { w: 0.26, h: 1.05, d: 0.16, color: 0x2d6a5a });
      // ★ 读卡器必须在玩家能走到的那一侧：东墙外面是 +x，西墙外面是 -x。
      //   旧版把东侧读卡器放在 -0.55（墙里/厂房内），玩家在门外当然看不到也刷不到。
      const side = d.id === 'east' ? 0.55 : -0.55;
      reader.position.set(d.x + side, 1.2, d.z);
      scene.add(reader);
      const led = this.world.engine.meshes.build('spark', { color: 0x8fe0ff });
      led.position.set(d.x + side, 1.78, d.z);
      led.userData.raidLed = true;
      reader.userData.led = led;
      scene.add(led);
    } catch (e) { console.warn('[Raid] 读卡器生成失败', e); }
    const poi = { x: d.x + (d.id === 'east' ? 1.2 : -1.2), z: d.z, type: 'container', color: '#8fe0ff' };
    this.world.pois.push(poi);
    this.cardDoors.push({ cfg: d, obs, reader, poi, open: false });
  }

  // 院子货箱上的门禁卡：不是敌人掉落，避免“必须杀某个兵才开门”的硬依赖。
  _spawnKeycard() {
    const cfg = this.cfg.keycard;
    if (!cfg || !cfg.item) return;
    if (this.hasKeycard(cfg.item)) return;
    let mesh = null;
    let glow = null;
    try {
      const scene = this.world.engine.renderer.scene;
      mesh = this.world._makeAccessCard?.(false) || this.world.engine.meshes.build('obstacle', { w: 0.38, h: 0.05, d: 0.24, color: 0x6fe0ff });
      mesh.position.set(cfg.x, cfg.y || 1.4, cfg.z);
      scene.add(mesh);
      glow = this.world.engine.meshes.build('spark', { color: 0x8fe0ff });
      glow.position.set(cfg.x, (cfg.y || 1.4) + 0.18, cfg.z);
      scene.add(glow);
    } catch (e) { console.warn('[Raid] 门禁卡生成失败', e); }
    const poi = { x: cfg.x, z: cfg.z, type: 'mission', color: '#8fe0ff' };
    this.world.pois.push(poi);
    this._cardPickup = { cfg, mesh, glow, poi };
  }

  hasKeycard(requires) {
    return !!carriedCard(this.app?.inventory,requires);
  }

  _nearCardDoor() {
    if (!this._onGroundFloor()) return null;
    const p = this._playerPos();
    if (!p || !this.cardDoors || !this.cardDoors.length) return null;
    let best = null;
    for (const cd of this.cardDoors) {
      if (!cd || cd.open) continue;
      const d = Math.hypot(p.x - cd.cfg.x, p.z - cd.cfg.z);
      if (d < 3.6 && (!best || d < best.dist)) best = { cd, dist: d };
    }
    return best;
  }

  _pickupKeycard() {
    const pickup = this._cardPickup;
    if (!pickup) return false;
    const inv = this.app && this.app.inventory;
    if (!inv) return false;
    const uid = inv.createItem('keycards', pickup.cfg.item);
    if (!uid) return false;
    let placed = false;
    for (const c of ['pocket', 'chest', 'bag']) {
      try { if (inv.addToContainer(c, uid).ok) { placed = true; break; } } catch (_) {}
    }
    if (!placed) {
      try { inv.destroyItem(uid); } catch (_) {}
      this.world._hint('背包没有空位放门禁卡。', 'y');
      return false;
    }
    try {
      const scene = this.world.engine.renderer.scene;
      if (pickup.mesh) scene.remove(pickup.mesh);
      if (pickup.glow) scene.remove(pickup.glow);
    } catch (_) {}
    const i = this.world.pois.indexOf(pickup.poi);
    if (i >= 0) this.world.pois.splice(i, 1);
    this._cardPickup = null;
    this.cardTaken = true;
    this.world._log('门禁卡到手：东侧卷帘门可以刷开。', 'g');
    this.world._hint('门禁卡到手。东侧卷帘门可以刷卡进入，不必破门。', 'p');
    return true;
  }

  _openCardDoor(cd) {
    if (!cd || cd.open) return;
    cd.open = true;
    const at=this.world.pois.indexOf(cd.poi);
    if(at>=0)this.world.pois.splice(at,1);
    cd.reader?.userData?.led?.material?.color?.setHex(0x69efaa);
    const o = cd.obs;
    if (o) {
      try { if (o.mesh) this.world.engine.renderer.scene.remove(o.mesh); } catch (_) {}
      try { if (o.body) this.world.physics.remove(o.body); } catch (_) {}
      const i = this.world.obstacles.indexOf(o);
      if (i >= 0) this.world.obstacles.splice(i, 1);
      cd.obs = null;
    }
    try { this.world._spawnSmokeField(cd.cfg.x, cd.cfg.z, 2.2, 5, null); } catch (_) {}
    try { this.world._spawnSpark(cd.cfg.x, 1.2, cd.cfg.z); } catch (_) {}
    this.world._log('读卡通过。卷帘门升起来了。', 'g');
    this.world._hint('东侧卷帘门已开。没有警报。', 'p');
  }

  destroy() {
    if (this._destroyed) return;
    this._destroyed = true;
    this.world?.clearSecurity?.();
    const process=this.world?.actionProcess;
    if(process?.current?.id?.startsWith('raid_'))process.cancel('结束战局',true);
    for(const mesh of [this._cardPickup?.mesh,this._cardPickup?.glow,...(this.cardDoors||[]).flatMap(cd=>[cd.reader,cd.reader?.userData?.led])]){
      mesh?.removeFromParent?.();
    }
    for(const poi of [this._cardPickup?.poi,...(this.cardDoors||[]).map(cd=>cd.poi)]){
      const index=this.world?.pois?.indexOf(poi);
      if(index>=0)this.world.pois.splice(index,1);
    }
    this._clearPoi();
    this._stopCinematicKey();
    try { raidDoc()?.getElementById('hud')?.classList.remove('raid-cinema-on'); } catch (_) {}
    try {
      const mob = raidDoc()?.getElementById('mobile-controls');
      if (mob && this._mobPrevDisplay !== undefined) mob.style.display = this._mobPrevDisplay;
    } catch (_) {}
    this._mobPrevDisplay = undefined;
    this._cleanStaleDom();
    for (const el of [this._hud, this._prompt, this._cinema, this._style]) {
      try { if (el && el.parentNode) el.parentNode.removeChild(el); } catch (_) {}
    }
    this._hud = this._prompt = this._cinema = this._sub = this._style = null;
    this.cinematicActive = false;
    if (ACTIVE_DIRECTOR === this) ACTIVE_DIRECTOR = null;
  }

  // 清掉所有同名节点：热更新/旧实例/重复启动留下的孤儿 HUD 不能继续挂在屏幕上。
  _cleanStaleDom() {
    const doc = raidDoc();
    if (!doc || typeof doc.querySelectorAll !== 'function') return;
    for (const id of DOM_IDS) {
      try {
        for (const el of doc.querySelectorAll('#' + id)) {
          if (el === this._hud || el === this._prompt || el === this._cinema) continue;
          if (el.parentNode) el.parentNode.removeChild(el);
        }
      } catch (_) {}
    }
    // 旧导演如果死在过场里，`#hud` 会一直保持淡出；新导演启动时复位。
    if (!this.cinematicActive) {
      try { doc.getElementById('hud')?.classList.remove('raid-cinema-on'); } catch (_) {}
    }
  }

  _route() {
    if(this.world.modeId==='straight')return 'drain';
    const d = this.app && this.app.asakaSave && this.app.asakaSave.data;
    const f = d && d.flags;
    return (f && f.factory_route) || 'front';
  }

  _isPrazer() {
    const p = this.world.player;
    return !!(p && p.charSpec && p.charSpec.prazer);
  }

  _playerPos() {
    const p = this.world && this.world.player;
    return p && p.body ? p.body.position : null;
  }

  // Factory doors, keycard and paperwork are on the ground floor.
  _onGroundFloor() {
    const p=this._playerPos();
    return !!p && (p.y ?? .9) - (this.world.player.body.halfH ?? .9) < 2.4;
  }

  _objective(key) {
    return (this.cfg.objectives && this.cfg.objectives[key]) || null;
  }

  _distTo(obj) {
    const p = this._playerPos();
    if (!p || !obj) return Infinity;
    return Math.hypot(p.x - obj.x, p.z - obj.z, (p.y ?? .9) - .9);
  }

  _setStage(id) {
    if (!id || !STAGE_INFO[id]) return;
    const old = this.stage ? (STAGE_ORDER[this.stage] ?? -1) : -1;
    const next = STAGE_ORDER[id] ?? -1;
    if (next < old) return;
    this.stage = id;
    this._clearPoi();
    const key = id === 'breach' ? 'breach' : id;
    const obj = this._objective(key);
    if (obj) {
      this._poi = { x: obj.x, z: obj.z, type: 'mission', color: '#ffd36b' };
      this.world.pois.push(this._poi);
    }
    if (id === 'extract') this._unlockExtracts();
    if (id === 'intel') this.world._log('谢廖沙顿倒下。办公室里有东西。', 'p');
    if (id === 'breach' && this.powered) {
      this.world._hint('电断了。大门不会报警，但里面的人还在。', 'p');
    }
    this._renderHud();
  }

  _lockExtracts() {
    for (const ex of (this.world.extracts || [])) {
      ex.locked = true;
      ex.label = '撤离点（未解锁）';
    }
  }

  _unlockExtracts() {
    for (const ex of (this.world.extracts || [])) {
      if(ex.rail&&!this.rail)continue;
      ex.locked = false;
      ex.label = ex.rail?'撤离点 · 北线':'撤离点 · 南门';
    }
    this.world._hint(this.rail?'货运单到手，可走北线或南门':'货运单到手，南门已开放', 'p');
  }

  _addDoor() {
    const d = this.cfg.door;
    if (!d || this.doorOpen) return;
    const before = this.world.obstacles.length;
    this.world._buildFromLayout({
      obstacles: [Object.assign({ type: 'building', color: 0x5a4a3a, noPoi: true }, d)],
    });
    this.doorObs = this.world.obstacles[before] || null;
    // ★ 门楣：正门门体只有 3.2m 高，墙洞却有 6.8m。旧版门上方留了 3.6m 的大缝，
    //   看起来像“门没了/旁边还有缝”，子弹和视线也能直接穿过去。
    //   门体可以炸开，门楣（墙）不能。
    const lintelMin = Number(d.yMax || 3.2);
    const wallMax = Number(this.cfg.wallHeight || 6.8);
    if (wallMax > lintelMin + 0.05) {
      try {
        this.world._buildFromLayout({
          obstacles: [{
            x: d.x, z: d.z, w: d.w || 4.4, d: d.d || 0.6,
            yMin: lintelMin, yMax: wallMax,
            type: 'building', color: 0x5a4a3a, noPoi: true,
          }],
        });
        this.doorLintel = this.world.obstacles[this.world.obstacles.length - 1] || null;
      } catch (e) { console.warn('[Raid] 门楣生成失败', e); }
    }
    // 门框两侧的警示条：告诉玩家“这里是可破坏正门”，而不是一堵普通墙。
    try {
      const scene = this.world.engine.renderer.scene;
      for (const sx of [-1, 1]) {
        const bar = this.world.engine.meshes.build('obstacle', { w: 0.16, h: 2.4, d: 0.12, color: 0xc8a23a });
        bar.position.set(d.x + sx * ((d.w || 4.4) / 2 - 0.12), 1.2, d.z + 0.36);
        scene.add(bar);
        if (!this._doorBars) this._doorBars = [];
        this._doorBars.push(bar);
      }
    } catch (_) {}
  }

  _openDoor() {
    if (this.doorOpen) return;
    this.doorOpen = true;
    const o = this.doorObs;
    if (o) {
      try { if (o.mesh) this.world.engine.renderer.scene.remove(o.mesh); } catch (_) {}
      try { if (o.body) this.world.physics.remove(o.body); } catch (_) {}
      const i = this.world.obstacles.indexOf(o);
      if (i >= 0) this.world.obstacles.splice(i, 1);
    }
    this.doorObs = null;
    try {
      const scene = this.world.engine.renderer.scene;
      for (const b of (this._doorBars || [])) scene.remove(b);
      this._doorBars = [];
    } catch (_) {}
    const x = (this.cfg.door && this.cfg.door.x) || 0;
    const z = (this.cfg.door && this.cfg.door.z) || 5;
    try { this.world._spawnSmokeField(x, z, 3.2, 7, null); } catch (_) {}
    try { this.world._spawnSpark(x, 1.2, z); } catch (_) {}
    try { this.world.engine.cameraCtl.shake(0.32, 0.3); } catch (_) {}
    this.world._log(this.powered ? '门开了。没有警报。' : '门被炸开。警报响了。', this.powered ? 'g' : 'r');
  }

  _alarm() {
    if(this.alarmSent)return;
    this.alarmSent=true;
    if(!this.powered)this.world.dispatchPatrol?.(this.cfg.patrolRoutes);
    const spec = this.world.engine.content.get('enemies', 'nipsel_assault');
    if (!spec) return;
    // ★ 增援从地图上的入口进来，不再在玩家旁边凭空出现。
    //   入口坐标由 maps/factory_slice.json 的 raid.reinforcements 提供；
    //   没有配置时退回南门（出生点方向），至少离破门位置有一段距离。
    let points = Array.isArray(this.cfg.reinforcements) ? this.cfg.reinforcements.filter(Boolean) : [];
    if (!points.length) points = [{ x: 0, z: 70, label: '南门岗哨' }];
    points = points.slice(0, 3);
    const px = this._playerPos();
    for (const pt of points) {
      const x = Number(pt.x) || 0;
      const z = Number(pt.z) || 70;
      try {
        this.world._spawnEnemy(spec, x, z, 1, {
          faction: 'nipsel', squad: 'alarm', patrolRadius: 34,
          homeX: x, homeZ: z,
        });
        const e = this.world.enemies[this.world.enemies.length - 1];
        if (e) {
          // 从入口向厂房推进：有目标点，AI 不会只在原地巡逻。
          e.state = 'advance';
          e.targetPos = { x: 0, z: 18 };
          e.alerted = true;
          e.awareness = 1;
        }
      } catch (_) {}
    }
    const names = points.map(p => p.label || '外围入口').join(' / ');
    this.world.addAlert(0, '警报：增援从' + names + '进入', 8);
    if (this.world._log) {
      const d = px ? Math.round(Math.min(...points.map(p => Math.hypot(px.x - p.x, px.z - p.z)))) : null;
      this.world._log('增援正在从' + names + '进入厂房' + (d !== null ? '（约 ' + d + 'm）' : '') + '。', 'r');
    }
  }

  // 主厂房内部：前墙 z=5，后墙 z=-41，左右墙 x=±32。
  // 旧版用 |z|<20，把正门外 5~20m 的院子也算成“室内”，从侧门/正门判断都会误触。
  _insideBuilding() {
    const p = this._playerPos();
    if (!p) return false;
    return this._onGroundFloor() && p.z < 4.4 && p.z > -40.5 && Math.abs(p.x) < 31.5;
  }

  _bossState() {
    const list = this.world.enemies || [];
    const alive = list.find(e => e && e.alive && e.spec && e.spec.boss);
    if (alive) this._sawBoss = true;
    return { alive: !!alive, seen: this._sawBoss };
  }

  _currentAction() {
    if(this.cinematicActive||this.world.riding)return null;
    const pos=this._playerPos();
    if(pos)for(const t of this.cfg.terminals||[]){
      if(this[t.id]||this.powered&&!t.backup&&t.id!=='rail')continue;
      if(t.id==='dispatch' && this.rail)continue;
      if(Math.abs(pos.y-(this.world.player.body.halfH??.9)-t.y)<1.2 && Math.hypot(pos.x-t.x,pos.z-t.z)<2.8)
        return {key:'plant_'+t.id,obj:t,label:t.label,prompt:'互动 · '+t.label,duration:1.6};
    }
    if (!this._onGroundFloor()) return null;
    if (this.cinematicActive) return null;
    // 门禁卡优先：它不在当前阶段目标上，但玩家走到货箱旁边应该能看见提示。
    if (this._cardPickup) {
      const p = this._playerPos();
      const cfg0 = this._cardPickup.cfg;
      if (p && Math.hypot(p.x - cfg0.x, p.z - cfg0.z) < 2.8) {
        return { key: 'keycard', obj: cfg0, duration: 1.1, label: '取走门禁卡', prompt: '互动 · 取走门禁卡' };
      }
    }
    const nearDoor = this._nearCardDoor();
    if (nearDoor && this.hasKeycard(nearDoor.cd.cfg.requires)) {
      return {
        key: 'card_' + nearDoor.cd.cfg.id,
        obj: nearDoor.cd.cfg,
        duration: 1.6,
        label: '刷卡开门',
        prompt: '互动 · 刷门禁卡',
      };
    }
    const drain = this._nearDrainDoor();
    if (drain) {
      return {
        key: 'drain',
        obj: drain.door.cfg,
        duration: 1.8,
        label: '升起排水闸门',
        prompt: '互动 · 升起排水闸门',
      };
    }
    if (this.stage === 'power' || (this.world.modeId==='straight' && !this.powered && !this.doorOpen)) {
      const obj = this._objective('power');
      if (obj && this._distTo(obj) < (obj.r || 5)) {
        return { key: 'power', obj, duration: 2.8, label: '切断电源', prompt: '互动 · 切断电源' };
      }
    }
    // ★ 正门破门不是“某条路线专属”：只要门还关着，任何阶段走到门口都能炸开。
    //   这样排水路线/断电路线也永远保留“正面强攻”的备选，不会出现“破门没了”。
    if (!this.doorOpen && ['power', 'breach', 'entry'].includes(this.stage)) {
      const obj = this._objective('breach');
      if (obj && this._distTo(obj) < (obj.r || 5)) {
        return { key: 'breach', obj, duration: 3.2, label: '破门', prompt: '互动 · 破门' };
      }
    }
    if (this.stage === 'intel') {
      const obj = this._objective('intel');
      if (obj && this._distTo(obj) < (obj.r || 4)) {
        return { key: 'intel', obj, duration: 2.2, label: '取走货运单', prompt: '互动 · 取走货运单' };
      }
    }
    return null;
  }

  // HUD 的纯数据模型：距离只在这里算，渲染/测试都读同一份。
  _hudModel() {
    const info = STAGE_INFO[this.stage] || STAGE_INFO.breach;
    const obj = this._objective(this.stage);
    const d = obj ? Math.max(0, Math.round(this._distTo(obj))) : null;
    return {
      title: info.title,
      detail: info.detail,
      dist: Number.isFinite(d) ? d : null,
      target: obj && obj.label ? obj.label : '',
    };
  }

  tryInteract() {
    if (this.cinematicActive) return true;
    const act = this._currentAction();
    if (!act) {
      const door = this._nearCardDoor();
      if (door) {
        this.world._hint('东侧卷帘门需要门禁卡。卡在院子里的货箱上。', 'y');
        return true;
      }
      return false;
    }
    if (this.world.actionProcess.isRunning()) {
      this.world._hint('当前动作尚未完成', 'y');
      return true;
    }
    const door=act.key.startsWith('card_')?this.cardDoors.find(cd=>cd.cfg===act.obj):null;
    const card=door && carriedCard(this.app.inventory,door.cfg.requires);
    const pickup=act.key==='keycard'?this._cardPickup:null;
    const shutter=door?.obs?.mesh;
    const startY=shutter?.position.y||0;
    const led=door?.reader?.userData?.led?.material?.color;
    const valid=()=>{
      if(this._destroyed || !this.world.running || this.world.player?.alive===false || this.world.player?.status?.isDowned?.())return false;
      if(door && (!card || !carriedCard(this.app.inventory,door.cfg.requires,card.uid)))return false;
      if(pickup && pickup!==this._cardPickup)return false;
      return this._currentAction()?.key===act.key;
    };
    const restore=()=>{
      if(shutter)shutter.position.y=startY;
      if(pickup?.mesh)pickup.mesh.visible=true;
      led?.setHex(0x8fe0ff);
    };
    this.world.actionProcess.start({
      id: 'raid_' + act.key,
      onTick:t=>{
        if(!valid()){this.world.actionProcess.cancel('交互中断');return;}
        if(pickup?.mesh)pickup.mesh.visible=t<.34;
        if(door){
          led?.setHex(t<.52?0xf4b941:0x69efaa);
          if(shutter)shutter.position.y=startY+ease((t-.54)/.46)*((door.cfg.yMax||6.8)-(door.cfg.yMin||0));
        }
      },
      label: act.label,
      duration: act.duration,
      cancelable: true,
      onComplete: () => {
        if(!valid()){restore();return;}
        if(act.key.startsWith('plant_')){
          this[act.obj.id]=true;
          if(act.obj.id==='dispatch')this.rail=true;
          if(this.rail && this.intelTaken)this._unlockExtracts();
          if(act.obj.id==='interlock'){
            for(const v of this.world.fleet||[])if(v.hostile&&v.type==='tank'){
              v.jammedUntil=Math.max(v.jammedUntil||0,this.world.time+90);
              v.lockAt=null;
            }
            this.interlockUntil=this.world.time+90;
            this.world._hint('装甲车停机 90 秒，可接管驾驶位','p');
          }else if(act.obj.id==='coolant'){
            this.steamUntil=this.world.time+60;
            for(const z of [-25,-18,-11])this.world._spawnSmokeField(-39,z,6,60);
            for(const s of this.stations||[])if(s.config.x<0)s.jammedUntil=this.steamUntil;
            this.world._hint('西门蒸汽屏障已升起，西侧监控停用 60 秒','p');
          }else if(act.obj.id==='pump'){
            for(const x of [-7,0,7])this.world._spawnSmokeField(x,12,5,32);
            this.world._hint('消防水雾遮蔽月台 · 32 秒','p');
          }else this.world._hint(act.obj.id!=='radar'?(this.intelTaken?'北线撤离已开放':'北线授权完成 · 取得货运单后可撤离'):'航空调度已停用','p');
        }else if (act.key === 'keycard') {
          if(!this._pickupKeycard())restore();
        } else if (act.key.startsWith('card_')) {
          const id = act.key.slice(5);
          const cd = this.cardDoors.find(c => c.cfg.id === id);
          this._openCardDoor(cd);
        } else if (act.key === 'drain') {
          this._openDrainDoor();
        } else if (act.key === 'power') {
          this.powered = true;
          this.world._raidPowerOff = true;
          if(this.world._plantLights)this.world._plantLights.visible=false;
          this.world._log('变电站切断：厂房与通讯断电。生活区还亮着。', 'g');
          this.world._hint('电断了。去厂房大门。', 'p');
          this._setStage('breach');
        } else if (act.key === 'breach') {
          this._openDoor();
          // 以本局实际完成的任务为准。
          if (!this.powered) this._alarm();
          this._setStage('boss');
        } else if (act.key === 'intel') {
          this.intelTaken = true;
          this.world._log('取走货运单。签收人是谢廖沙顿，出资方是大陆银行第七区结算处。', 'p');
          this._setStage('extract');
        }
      },
      onCancel: () => {restore();this.world._log('动作被打断', 'y');},
    });
    return true;
  }

  _security(dt){
    const w=this.world,p=w.player;
    if(!this.cfg?.sensors?.length || !p?.alive || !w.physics || w.replayMode)return;
    if(!this.stations){
      this.stations=this.cfg.sensors.map(config=>Object.assign(w.buildStation(config),{config,lock:0}));
      w.securityStations=this.stations;
    }
    this.scanDelay=(this.scanDelay||0)-dt;
    if(this.scanDelay>0)return;
    this.scanDelay=.1;
    for(const s of this.stations){
      const c=s.config;
      if(s.disabled || this.powered || s.jammedUntil>w.time){
        s.lock=0;
        s.led.material.color.setHex(0x20262a);
        continue;
      }
      const yaw=c.yaw+c.sweep*Math.sin(w.time*.62+c.x);
      s.head.rotation.y=yaw;
      const dx=p.body.position.x-c.x,dz=p.body.position.z-c.z,dy=p.body.position.y+.35-c.y;
      const d=Math.hypot(dx,dy,dz);
      const seen=d<c.range && dx*Math.sin(yaw)+dz*Math.cos(yaw)>.84*Math.hypot(dx,dz) &&
        !w.physics.raycast(c.x,c.y,c.z,dx/d,dy/d,dz/d,d,b=>b!==s.body && b.userData?.type==='obstacle');
      s.lock=Math.max(0,Math.min(26,s.lock+(seen?1:-3)));
      s.led.material.color.setHex(s.lock>=12?0xff5b32:s.lock?0xffb646:0x6ef6bb);
      if(!seen)continue;
      if(s.lock===5)w.addAlert(2,'监控追踪：'+c.label+' · 离开视野',1.4);
      if(s.lock>=12 && !(s.nextPing>w.time)){
        s.nextPing=w.time+4;
        w._markEntity(p,5,'security','nipsel');
        w.addAlert(1,'位置暴露：'+c.label+'监控已通报巡逻组',4);
        for(const e of w.enemies){
          if(!e.alive || e.isAlly || e.spec?.boss || e.state==='combat' ||
             Math.hypot(e.body.position.x-c.x,e.body.position.z-c.z)>38)continue;
          e.targetPos={x:p.body.position.x,z:p.body.position.z};
          e.state='advance';
          e.alerted=true;
        }
      }
      if(s.lock===26 && !this.alarmSent){
        w._log('厂区广播 · '+c.label+'确认入侵，各班组撤至封闭区。','r');
        this._alarm();
      }
    }
  }

  update(dt) {
    if (!this.world || !this.world.running || this.cinematicActive) return;
    this._security(dt);
    if(this.interlockUntil && this.world.time>=this.interlockUntil){
      this.interlockUntil=0;
      this.world._hint('联锁解除，未接管的装甲车恢复运行','y');
    }
    if(this.steamUntil && this.world.time>=this.steamUntil){
      this.steamUntil=0;
      this.world._hint('西门蒸汽屏障已消散','y');
    }
    const bs = this._bossState();
    if (bs.seen && !bs.alive && (this.stage === 'boss' || this.stage === 'breach' || this.stage === 'entry' || this.stage === 'power')) {
      this._setStage('intel');
    }
    if (this.stage === 'entry' && this._insideBuilding()) {
      const pp = this._playerPos();
      const viaEast = !!(pp && pp.x > 0);
      this.world._log(viaEast ? '从东侧卷帘门进来了。没有警报。' : '从西侧排水渠进来了。里面比外面黑。', viaEast ? 'g' : 'p');
      this._setStage('boss');
    } else if ((this.stage === 'breach' || this.stage === 'power') && this._insideBuilding()) {
      // ★ 从东侧卷帘门刷卡进来：不触发警报，也不要求先破正门。
      this.world._log('从东侧卷帘门进来了。没有警报。', 'g');
      this._setStage('boss');
    }
    this._hudT += dt;
    if (this._hudT >= 0.2) { this._hudT = 0; this._renderHud(); }
    this._promptT += dt;
    if (this._promptT >= 0.12) { this._promptT = 0; this._renderPrompt(); }
  }

  _injectStyle() {
    const doc = raidDoc();
    if (!doc) return;
    if (doc.getElementById('raid-style')) return;
    const st = doc.createElement('style');
    st.id = 'raid-style';
    st.textContent = `
#hud.raid-cinema-on{opacity:0;transition:opacity .2s;pointer-events:none}
#raid-objective{margin-top:8px;padding:8px 10px 9px;border-radius:8px;background:linear-gradient(180deg,rgba(12,14,18,.92),rgba(6,8,11,.86));border:1px solid rgba(216,170,80,.35);border-left:3px solid #d8aa50;min-width:220px;max-width:280px;color:#e7edf5;font-family:-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;box-shadow:0 10px 26px rgba(0,0,0,.5);pointer-events:none}
#raid-objective .ro-kicker{font:9px/1.2 ui-monospace,monospace;letter-spacing:2px;color:#a78a56;text-shadow:0 1px 4px #000}
#raid-objective .ro-title{font-size:12px;font-weight:800;letter-spacing:1px;color:#ffe0a0;margin-top:3px;text-shadow:0 2px 6px #000}
#raid-objective .ro-detail{font-size:10px;line-height:1.55;color:#b9c8d8;margin-top:2px}
#raid-objective .ro-dist{font:10px/1.2 ui-monospace,monospace;color:#7fd0ff;margin-top:4px}
#raid-prompt{position:fixed;left:50%;bottom:21vh;transform:translateX(-50%);z-index:125;display:none;padding:9px 16px;border-radius:9px;background:rgba(8,12,16,.9);border:1px solid rgba(216,170,80,.6);color:#ffe2a8;font:12px/1.3 -apple-system,"PingFang SC","Microsoft YaHei",sans-serif;letter-spacing:1px;pointer-events:auto;cursor:pointer;white-space:nowrap;box-shadow:0 8px 24px rgba(0,0,0,.5);touch-action:manipulation}
#raid-prompt .rp-key{display:block;margin-top:2px;font:9px/1.2 -apple-system,"PingFang SC","Microsoft YaHei",sans-serif;letter-spacing:2px;color:#a78a56}
#raid-prompt:active{transform:translateX(-50%) scale(.97)}
#raid-cinema{position:fixed;inset:0;z-index:205;pointer-events:auto;opacity:1;transition:opacity .35s;touch-action:none}
#raid-cinema .rc-bar{position:absolute;left:0;right:0;height:9vh;background:#000}
#raid-cinema .rc-bar.top{top:0}
#raid-cinema .rc-bar.bottom{bottom:0}
#raid-cinema .rc-text{position:absolute;left:50%;bottom:13.5vh;transform:translateX(-50%);max-width:80vw;text-align:center;font:15px/1.8 -apple-system,"PingFang SC","Microsoft YaHei",sans-serif;letter-spacing:2px;color:#f2e8d6;text-shadow:0 2px 10px #000;opacity:.95}
#raid-cinema .rc-skip{position:absolute;right:24px;bottom:13.5vh;pointer-events:auto;padding:9px 16px;border-radius:7px;border:1px solid rgba(216,170,80,.45);background:rgba(10,12,16,.78);color:#cbb27a;font:11px/1 -apple-system,"PingFang SC","Microsoft YaHei",sans-serif;letter-spacing:2px;cursor:pointer;touch-action:manipulation}
#raid-cinema .rc-skip:hover{color:#ffe0a0;border-color:rgba(255,204,120,.6)}
#raid-cinema .rc-hint{position:absolute;left:50%;bottom:5.2vh;transform:translateX(-50%);font:10px/1 -apple-system,"PingFang SC","Microsoft YaHei",sans-serif;letter-spacing:2px;color:rgba(203,178,122,.75)}
@media (max-width:900px){
  #raid-prompt{bottom:24vh;padding:11px 20px;font-size:13px}
  #raid-cinema .rc-skip{right:14px;bottom:11vh;padding:11px 18px;font-size:12px}
  #raid-cinema .rc-text{bottom:16vh;font-size:14px;line-height:1.7}
  #raid-cinema .rc-hint{bottom:4vh;font-size:11px}
}
`;
    doc.head.appendChild(st);
    this._style = st;
  }

  _buildHud() {
    const doc = raidDoc();
    if (!doc) return;
    this._cleanStaleDom();
    const host = doc.getElementById('top-left') || doc.body;
    const el = doc.createElement('div');
    el.id = 'raid-objective';
    host.appendChild(el);
    this._hud = el;
    const prompt = doc.createElement('div');
    prompt.id = 'raid-prompt';
    const label = doc.createElement('span');
    label.className = 'rp-label';
    const key = doc.createElement('span');
    key.className = 'rp-key';
    key.textContent = 'Tab · 或点这里';
    prompt.appendChild(label);
    prompt.appendChild(key);
    prompt.addEventListener('pointerdown', (ev) => {
      ev.preventDefault(); ev.stopPropagation();
      this.tryInteract();
    });
    doc.body.appendChild(prompt);
    this._prompt = prompt;
    this._promptLabel = label;
    this._renderHud();
  }

  _renderHud() {
    if (!this._hud) return;
    const m = this._hudModel();
    // 阶段/标题/说明变化才重建 DOM；距离每次只改一个文本节点，避免 5Hz innerHTML。
    const key = this.stage + '|' + m.title + '|' + m.detail;
    if (this._hudKey !== key) {
      this._hudKey = key;
      const doc = raidDoc();
      while (this._hud.firstChild) this._hud.removeChild(this._hud.firstChild);
      const mk = (cls, text) => {
        const n = doc.createElement('div');
        n.className = cls;
        n.textContent = text;
        this._hud.appendChild(n);
        return n;
      };
      mk('ro-kicker', 'NF-17C · 行动目标');
      mk('ro-title', m.title);
      mk('ro-detail', m.detail);
      this._hudDist = mk('ro-dist', '');
    }
    if (this._hudDist) {
      const text = (m.dist !== null)
        ? ((m.target ? m.target + ' · ' : '') + '距离 ' + m.dist + ' m')
        : '';
      if (this._hudDist.textContent !== text) this._hudDist.textContent = text;
      this._hudDist.style.display = text ? 'block' : 'none';
    }
    this._renderPrompt();
  }

  _renderPrompt() {
    if (!this._prompt) return;
    const act = this._currentAction();
    const label = this._promptLabel || this._prompt.querySelector('.rp-label');
    if (act) {
      if (label && label.textContent !== act.prompt) label.textContent = act.prompt;
      this._prompt.style.display = 'block';
      return;
    }
    // 站在读卡门前、身上没卡：也给一个明确的提示，而不是什么都不显示。
    const door = this._nearCardDoor();
    if (door && !this.hasKeycard(door.cd.cfg.requires)) {
      const text = '门禁卡 · 需要门禁卡';
      if (label && label.textContent !== text) label.textContent = text;
      this._prompt.style.display = 'block';
      return;
    }
    this._prompt.style.display = 'none';
  }

  _clearPoi() {
    if (!this._poi) return;
    const i = this.world.pois.indexOf(this._poi);
    if (i >= 0) this.world.pois.splice(i, 1);
    this._poi = null;
  }

  _esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[c]));
  }

  /* ===================== 开场过场 ===================== */

  _startCinematic() {
    if (!this._shots.length) return false;
    const doc = raidDoc();
    if (!doc || !doc.body) { this.cinematicActive = false; return false; }
    this.cinematicActive = true;
    this.cineT = 0;
    this._cineElapsed = 0;
    const hud = doc.getElementById('hud');
    if (hud) hud.classList.add('raid-cinema-on');
    // 过场期间收起手机战斗按钮：它们不在 #hud 里，不收起会从黑边外露出来。
    const mob = doc.getElementById('mobile-controls');
    if (mob) {
      this._mobPrevDisplay = mob.style.display;
      mob.style.display = 'none';
    }
    const p = this.world.player;
    if (p && p.weaponGroup) p.weaponGroup.visible = false;
    const wrap = doc.createElement('div');
    wrap.id = 'raid-cinema';
    const mk = (tag, cls, text) => {
      const n = doc.createElement(tag);
      if (cls) n.className = cls;
      if (text != null) n.textContent = text;
      wrap.appendChild(n);
      return n;
    };
    mk('div', 'rc-bar top');
    mk('div', 'rc-bar bottom');
    this._sub = mk('div', 'rc-text');
    const skip = mk('button', 'rc-skip', '跳过 ▸');
    skip.type = 'button';
    mk('div', 'rc-hint', '点击屏幕 / 空格 跳过');
    doc.body.appendChild(wrap);
    this._cinema = wrap;
    if (skip) skip.addEventListener('click', (ev) => { ev.preventDefault(); ev.stopPropagation(); this._endCinematic(); });
    // ★ 移动端没有键盘：点过场任意处都能跳过。起手 0.45s 是保护期，
    //   防止“点出击按钮的那一下”把刚开场的过场立刻关掉（旧版正是被按住状态直接跳过的）。
    wrap.addEventListener('pointerdown', (ev) => {
      if (ev.target && ev.target.closest && ev.target.closest('.rc-skip')) return;
      if (this._cineElapsed < this._cineGrace) return;
      ev.preventDefault(); ev.stopPropagation();
      this._endCinematic();
    });
    this._bindCinematicKey();
    this.updateCinematic(0);
    try { console.info('[Raid] 开场过场开始：' + this._shots.length + ' 个镜头 / ' + this._cineDuration + 's'); } catch (_) {}
    return true;
  }

  _bindCinematicKey() {
    if (this._cineKey) return;
    const doc = raidDoc();
    if (!doc || typeof window === 'undefined') return;
    this._cineKey = (ev) => {
      if (!this.cinematicActive || !ev) return;
      if (ev.key !== ' ' && ev.key !== 'Tab' && ev.key !== 'Escape') return;
      ev.preventDefault(); ev.stopPropagation();
      this._endCinematic();
    };
    window.addEventListener('keydown', this._cineKey, true);
  }

  _stopCinematicKey() {
    if (!this._cineKey) return;
    try { window.removeEventListener('keydown', this._cineKey, true); } catch (_) {}
    this._cineKey = null;
  }

  updateCinematic(dt) {
    if (!this.cinematicActive) return;
    // ★ 不再用 input.isActive 轮询：按住交互/跳跃的残留状态会让过场在第一帧就结束。
    //   跳过只走“按下”事件（见 _bindCinematicKey / 过场层 pointerdown）。
    this._cineElapsed += dt;
    this.cineT += dt;
    if (this.cineT >= this._cineDuration) { this._endCinematic(); return; }
    const shots = this._shots;
    let i = 0;
    for (let k = 0; k < shots.length; k++) if (this.cineT >= (shots[k].t || 0)) i = k;
    const a = shots[i];
    const b = shots[i + 1] || null;
    let k = b ? (this.cineT - (a.t || 0)) / Math.max(0.001, (b.t || 0) - (a.t || 0)) : 1;
    k = Math.max(0, Math.min(1, k));
    k = k * k * (3 - 2 * k);
    const camA = a.cam || [0, 2.2, 90];
    const lookA = a.look || [0, 2, 0];
    const camB = b ? (b.cam || camA) : camA;
    const lookB = b ? (b.look || lookA) : lookA;
    const cam = camA.map((v, j) => v + (camB[j] - v) * k);
    const look = lookA.map((v, j) => v + (lookB[j] - v) * k);
    const ctl = this.world.engine.cameraCtl;
    if (!ctl) return;
    ctl.follow(cam[0], cam[1], cam[2]);
    const dx = look[0] - cam[0];
    const dy = look[1] - cam[1];
    const dz = look[2] - cam[2];
    ctl.yaw = Math.atan2(dx, -dz);
    ctl.pitch = Math.atan2(dy, Math.hypot(dx, dz));
    ctl.setBob(0, 0);
    if (this._sub) {
      const text = a.text || '';
      if (this._sub.textContent !== text) this._sub.textContent = text;
    }
  }

  _endCinematic() {
    if (!this.cinematicActive) return;
    this.cinematicActive = false;
    this._cineElapsed = 0;
    this._stopCinematicKey();
    const doc = raidDoc();
    try { doc?.getElementById('hud')?.classList.remove('raid-cinema-on'); } catch (_) {}
    try {
      const mob = doc?.getElementById('mobile-controls');
      if (mob) mob.style.display = (this._mobPrevDisplay !== undefined ? this._mobPrevDisplay : '');
    } catch (_) {}
    this._mobPrevDisplay = undefined;
    const p0 = this.world.player;
    if (p0 && p0.weaponGroup) p0.weaponGroup.visible = true;
    if (this._cinema) {
      this._cinema.style.opacity = '0';
      this._cinema.style.pointerEvents = 'none';
      const el = this._cinema;
      setTimeout(() => { try { if (el.parentNode) el.parentNode.removeChild(el); } catch (_) {} }, 380);
      this._cinema = null;
      this._sub = null;
    }
    const p = this.world.player;
    if (p && p.body) {
      const ctl = this.world.engine.cameraCtl;
      if (ctl) {
        const footY = p.body.position.y - (p.body.halfH || 0.9);
        ctl.follow(p.body.position.x, footY + (p.camHeight || 1.55), p.body.position.z);
        ctl.yaw = p.angle || 0;
        ctl.pitch = 0;
        ctl.setBob(0, 0);
      }
    }
    this.world._hint('按计划走。目标：厂房。', 'y');
    this._renderHud();
    this._renderPrompt();
  }
}
