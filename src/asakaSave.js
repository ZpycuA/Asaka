/* ============================================================
   LaiAsaka Engine · Asaka 主模式存档
   ------------------------------------------------------------
   主模式与 Straight 的存档彼此独立。存档分两类：
     · latest    ─ 退出战局/关闭页面前保存的“最新状态”；
     · keyframes ─ 所有重要节点各保存一份，可在计划树回档。
   剧情演出途中不写盘；只有章节开始/结束等关键节点才写 keyframe。
   ============================================================ */

// ★ 固定存档槽：浏览器写 localStorage 的固定键；以后转为桌面端时
//   对应固定文件 saves/asaka.json，不提供运行时导入/导出。
const STORAGE_KEY = 'LaiAsaka_AsakaSave_v2';

// 允许写入“重要节点”的白名单。不在表里的节点只能记录进度，不能成为回档点。
const KEY_NODES = new Set([
  'prologue_start',
  'prologue_end',
  'base_purchased',
  'squad_formed',
  'first_deployment',
  'before_sandcity',
  'end_te',
  'end_se',
  'end_he',
  'end_lonely',
]);

function nowIso(){
  try { return new Date().toISOString(); } catch (_) { return String(Date.now()); }
}

function emptyData(){
  return {
    version: 2,
    started: false,
    createdAt: 0,
    updatedAt: 0,
    // 当前进度节点（计划树 node id）
    node: 'root',
    // 已抵达/已读过的计划树节点
    unlocked: ['root'],
    // 已看过的剧情章节
    storySeen: {},
    // 剧情选择写入的 flags（信任、阵营态度、后续分支）
    flags: {},
    // 队友好感度（主模式长期数据；玩家只看到定性描述）
    affection: {},
    // ★ 队伍成员与长期属性（Aselevel、技能经验、默契等）；剧情/战局结算写入。
    partyRoster: [],
    partyGear: {},
    attributes: {},
    compatibility: {},
    abilities: [],
    // ★ 主模式自己的信用点与住所状态，和 Straight 的 credits 分开。
    credits: 0,
    home: { purchased: false, node: null },
    // ★ 世界时钟：day 从 1 开始，minutes 是当天 0..1439。
    //   据点休息/剧情过夜写这里；进入任何现场/战局都从同一份钟点继续。
    clock: { day: 1, minutes: 8 * 60 + 20 },
    // ★ 任务/计划进程：当前主线、阶段、完成记录。由任务系统与剧情效果共同写。
    missions: { current: null, active: {}, done: {} },
    // 主模式建立新档时是否已锁定玩法模板
    profileLocked: null,
    // ★ 游戏性设置一旦在新档开始时确定，就不能在这个存档里改。
    //   lockedGameplay 保存当时的完整快照，切回大厅/设置页时强制恢复。
    lockedGameplay: null,
    // ★ 主流程阶段：intro / to_meet / to_office / to_home / free / deploy
    //   只由 GameApp 写；field 只读，用来决定场景里摆哪些人、开哪些门。
    flow: { stage: 'intro', location: 'city' },
    // ★ 祭祀用的 Assee（不是信用点）。只能从 Assee 容器/任务获得。
    assee: 0,
    // 关键选择轨迹
    trail: [],
    // 主模式当前库存（序列化后的 Inventory；与 Straight 的 save.data.inventory 完全独立）
    inventory: null,
    // 队伍持续状态：部位、伤口、失血、效果；只有主模式写
    party: {},
    // 退出前最新状态（唯一）
    latest: null,
    // ★ 出击前的存档点：死亡后“读取上一个存档点”回滚到这里。
    //   与 latest 分开，避免战场中途的 saveLatest 把出击前状态覆盖掉。
    checkpoint: null,
    // 所有重要节点快照（可回档）
    keyframes: {},
    // ★ 旧硬核档的一次性反馈迁移标记（见 game.js _migrateHardcoreFeedback）
    feedbackMigration: 0,
    // ★ 剧情事务：进入章节时记下“章节开始前的完整快照”。
    //   演出途中退出/崩溃后，读档先回滚到这份快照，再从章节开头重播，
    //   避免“队友已入队、剧情却没看完、两个任务同时进行中”的半截状态。
    pendingStory: null,
    // ★ 据点占领：outposts[id] = 'player'；只有成功清空守军并站住才写入。
    outposts: {},
    // ★ 上一场战斗/死亡记录：主模式死亡后也能在据点终端回看。
    lastReport: null,
  };
}

export class AsakaSave {
  constructor(){
    this.key = STORAGE_KEY;
    this.data = this._read();
    // ★ 剧情演出期间挂起写盘：节点 effects 只改内存，章节结束/退出时才落地。
    //   saveLatest 会强制写（真退出不能丢档），普通 save/keyframe 会被忽略。
    this.suspend = false;
  }

  _read(){
    try {
      const raw = localStorage.getItem(this.key)
        || localStorage.getItem('LaiAsaka_AsakaSave_v1');
      if (!raw) return emptyData();
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return emptyData();
      const data = Object.assign(emptyData(), parsed);
      if (!Array.isArray(data.unlocked)) data.unlocked = ['root'];
      if (!data.flags || typeof data.flags !== 'object') data.flags = {};
      if (!data.affection || typeof data.affection !== 'object') data.affection = {};
      if (!data.storySeen || typeof data.storySeen !== 'object') data.storySeen = {};
      if (!Array.isArray(data.trail)) data.trail = [];
      if (!Array.isArray(data.partyRoster)) data.partyRoster = [];
      if (!data.partyGear || typeof data.partyGear !== 'object') data.partyGear = {};
      if (!data.attributes || typeof data.attributes !== 'object') data.attributes = {};
      if (!data.compatibility || typeof data.compatibility !== 'object') data.compatibility = {};
      if (!Array.isArray(data.abilities)) data.abilities = [];
      if (typeof data.credits !== 'number') data.credits = 0;
      if (!data.home || typeof data.home !== 'object') data.home = { purchased: false, node: null };
      // ★ 世界时钟迁移：旧档没有 clock，就从早晨 08:20 开始，不影响任何旧进度。
      if (!data.clock || typeof data.clock !== 'object'
          || !Number.isFinite(Number(data.clock.minutes))) {
        data.clock = { day: 1, minutes: 8 * 60 + 20 };
      } else {
        const day = Math.floor(Number(data.clock.day));
        const minutes = Math.floor(Number(data.clock.minutes));
        data.clock = {
          day: Number.isFinite(day) && day > 0 ? day : 1,
          minutes: ((Number.isFinite(minutes) ? minutes : 0) % 1440 + 1440) % 1440,
        };
      }
      if (!data.missions || typeof data.missions !== 'object') data.missions = { current: null, active: {}, done: {} };
      if (!data.flow || typeof data.flow !== 'object') data.flow = { stage: 'intro', location: 'city' };
      if (typeof data.assee !== 'number') data.assee = data.home && data.home.purchased ? 120 : 120;
      if (data.lockedGameplay === undefined) data.lockedGameplay = null;
      if (!data.keyframes || typeof data.keyframes !== 'object') data.keyframes = {};
      if (!data.latest || typeof data.latest !== 'object') data.latest = null;
      if (!data.checkpoint || typeof data.checkpoint !== 'object') data.checkpoint = null;
      if (data.pendingStory && typeof data.pendingStory !== 'object') data.pendingStory = null;
      if (data.lastReport && typeof data.lastReport !== 'object') data.lastReport = null;
      if (!data.outposts || typeof data.outposts !== 'object') data.outposts = {};
      // v1 只有一个 autosave：迁移成“该节点的 keyframe + 最新状态”。
      if (parsed.autosave && parsed.autosave.nodeId) {
        const a = parsed.autosave;
        if (!data.keyframes[a.nodeId]) data.keyframes[a.nodeId] = Object.assign({}, a);
        if (!data.latest) data.latest = Object.assign({}, a);
      }
      delete data.autosave;
      data.version = 2;
      return data;
    } catch (e) {
      console.warn('[AsakaSave] 读取失败，使用空存档', e);
      return emptyData();
    }
  }

  hasSave(){
    return !!(this.data && this.data.started);
  }

  // 新游戏：清空主模式进度；不在任何剧情演出里调用。
  newGame(){
    this.suspend = false;
    this.data = emptyData();
    this.data.started = true;
    this.data.createdAt = Date.now();
    this.data.updatedAt = Date.now();
    this.data.node = 'prologue_start';
    this.data.credits = 4200;
    this.data.partyRoster = [];
    this.data.partyGear = {};
    this.data.attributes = {};
    this.data.compatibility = {};
    this.data.abilities = [];
    this.data.home = { purchased: false, node: null };
    this.data.missions = { current: null, active: {}, done: {} };
    this.data.profileLocked = null;
    this.data.lockedGameplay = null;
    this.data.flow = { stage: 'intro', location: 'city' };
    this.data.assee = 120;
    this.data.pendingStory = null;
    this.data.lastReport = null;
    this._unlock('root');
    this._unlock('prologue_start');
    this.save();
    return this.data;
  }

  // opts.notify：只有“自动存档/退出存档”才点亮右上角图标；普通字段写入保持静默。
  save(opts = {}){
    if (this.suspend && !opts.force) return false;
    try {
      this.data.updatedAt = Date.now();
      localStorage.setItem(this.key, JSON.stringify(this.data));
      if (opts && opts.notify) {
        try {
          if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
            window.dispatchEvent(new CustomEvent('asaka-saved', { detail: { at: this.data.updatedAt, node: this.data.node, kind: opts.kind || 'auto' } }));
          }
        } catch (_) {}
      }
      return true;
    } catch (e) {
      console.warn('[AsakaSave] 写入失败', e);
      return false;
    }
  }

  _unlock(id){
    if (!id) return;
    if (!this.data.unlocked.includes(id)) this.data.unlocked.push(id);
  }

  _snapshot(nodeId, extra = {}){
    return {
      nodeId,
      at: nowIso(),
      chapter: extra.chapter || null,
      label: extra.label || '',
      flags: Object.assign({}, this.data.flags),
      affection: Object.assign({}, this.data.affection),
      storySeen: Object.assign({}, this.data.storySeen),
      trail: this.data.trail.slice(-32),
      partyRoster: JSON.parse(JSON.stringify(this.data.partyRoster || [])),
      partyGear: JSON.parse(JSON.stringify(this.data.partyGear || {})),
      attributes: JSON.parse(JSON.stringify(this.data.attributes || {})),
      compatibility: JSON.parse(JSON.stringify(this.data.compatibility || {})),
      abilities: JSON.parse(JSON.stringify(this.data.abilities || [])),
      credits: this.data.credits || 0,
      home: JSON.parse(JSON.stringify(this.data.home || {})),
      outposts: JSON.parse(JSON.stringify(this.data.outposts || {})),
      // ★ 世界时钟跟着快照回滚：死亡读档后不能把“今天打到半夜”的时间带回去。
      clock: this.data.clock ? JSON.parse(JSON.stringify(this.data.clock)) : { day: 1, minutes: 8 * 60 + 20 },
      missions: JSON.parse(JSON.stringify(this.data.missions || {})),
      // ★ 背叛记录跟着快照回滚：否则回档到背叛前，flags 回去了、betrayal 仍 applied，
      //   下次读档又会把队友踢走。
      betrayal: this.data.betrayal ? JSON.parse(JSON.stringify(this.data.betrayal)) : null,
      flow: JSON.parse(JSON.stringify(this.data.flow || {})),
      assee: Number(this.data.assee || 0),
      lockedGameplay: this.data.lockedGameplay ? JSON.parse(JSON.stringify(this.data.lockedGameplay)) : null,
      inventory: this.data.inventory ? JSON.parse(JSON.stringify(this.data.inventory)) : null,
      party: this.data.party ? JSON.parse(JSON.stringify(this.data.party)) : {},
    };
  }

  setNode(id, opts = {}){
    if (!id) return false;
    this.data.node = id;
    this._unlock(id);
    if (opts.flags && typeof opts.flags === 'object') Object.assign(this.data.flags, opts.flags);
    if (opts.affection && typeof opts.affection === 'object') {
      for (const [k, v] of Object.entries(opts.affection)) {
        this.data.affection[k] = (this.data.affection[k] || 0) + Number(v || 0);
      }
    }
    if (opts.trail) {
      this.data.trail.push({ node: id, at: nowIso(), ...opts.trail });
      if (this.data.trail.length > 120) this.data.trail.splice(0, this.data.trail.length - 120);
    }
    return this.save();
  }

  // 重要节点快照：同一节点再次抵达会更新，不删除其它节点。
  saveKeyframe(nodeId, extra = {}){
    if (!KEY_NODES.has(nodeId)) {
      console.warn('[AsakaSave] 非关键节点，拒绝写入关键帧：' + nodeId);
      return false;
    }
    this.data.node = nodeId;
    this._unlock(nodeId);
    this.data.keyframes[nodeId] = this._snapshot(nodeId, extra);
    return this.save({ notify: true, kind: 'auto' });
  }

  // 兼容旧调用名
  autosave(nodeId, extra = {}){
    return this.saveKeyframe(nodeId, extra);
  }

  // 退出前最新状态：唯一，覆盖前一次。
  // extra.notify === false 时静默写（切后台/锁屏），不点亮退出存档图标。
  saveLatest(extra = {}){
    if (!this.data.started) return false;
    const notify = extra.notify !== false;
    const clean = Object.assign({}, extra);
    delete clean.notify;
    this.data.latest = this._snapshot(this.data.node, clean);
    // force：演出中途退出也必须落盘，否则“退出一定存档”的承诺不成立。
    return this.save({ notify, kind: 'exit', force: true });
  }

  getLatest(){
    return this.data.latest || null;
  }

  // ★ 主模式出击前写一个独立存档点。死亡后只能回到这里，而不是把战场上的
  //   装备/队友状态原样带回据点。
  saveCheckpoint(label = '出击前') {
    if (!this.data.started) return false;
    const snapshot = this._snapshot(this.data.node, { label });
    // ★ 存档点必须包含当时的随身库存：战死回到标题后“继续游戏”应该恢复
    // 出击前的完整状态，而不是把这一局的损失带进上一个存档点。
    this.data.checkpoint = {
      at: nowIso(),
      label,
      snapshot,
    };
    return this.save({ notify: false, force: true });
  }

  getCheckpoint() {
    return this.data.checkpoint || null;
  }

  // keepInventory：死亡结算时装备已经按“战死掉落”清空，恢复存档点时要保留
  // 清空后的库存（安全箱/仓库），否则会把出战装备又变回来。
  restoreCheckpoint(opts = {}) {
    const cp = this.data.checkpoint;
    if (!cp || !cp.snapshot) return false;
    const keptInv = opts.keepInventory
      ? (this.data.inventory ? JSON.parse(JSON.stringify(this.data.inventory)) : null)
      : undefined;
    const keptReport = this.data.lastReport || null;
    this.restoreSnapshot(cp.snapshot);
    if (opts.keepInventory) this.data.inventory = keptInv;
    // 死亡记录不属于进度，不能被存档点回滚掉。
    if (keptReport) this.data.lastReport = keptReport;
    this.save({ force: true, notify: false });
    return true;
  }

  // 兼容旧调用名：返回最新状态，没有则返回当前节点的关键帧。
  getAutosave(){
    if (this.data.latest) return this.data.latest;
    const k = this.data.keyframes[this.data.node];
    return k || null;
  }

  // ★ 读档时不要盲目信任 latest：旧版可能因为切后台/剧情挂起留下一个比关键帧更早的
  //   “最新状态”。按进度评分选最完整的一份，避免“队友好感/队伍/任务被旧快照吃回去”。
  getBestSnapshot(){
    const list = [];
    if (this.data.latest) list.push(this.data.latest);
    for (const k of Object.values(this.data.keyframes || {})) if (k) list.push(k);
    if (!list.length) return null;
    const stageRank = { intro: 0, to_meet: 1, to_office: 2, to_home: 3, free: 4, deploy: 5 };
    const score = (snap) => {
      let sc = 0;
      if (snap.home && snap.home.purchased) sc += 1000;
      sc += (Array.isArray(snap.partyRoster) ? snap.partyRoster.length : 0) * 120;
      sc += Object.keys(snap.storySeen || {}).length * 15;
      const st = snap.flow && snap.flow.stage;
      sc += (stageRank[st] !== undefined ? stageRank[st] : 0) * 40;
      const ms = snap.missions || {};
      sc += Object.keys(ms.done || {}).length * 25;
      return sc;
    };
    let best = list[0], bestScore = score(best), bestAt = Date.parse(best.at || '') || 0;
    for (const snap of list.slice(1)) {
      const sc = score(snap);
      const at = Date.parse(snap.at || '') || 0;
      if (sc > bestScore || (sc === bestScore && at > bestAt)) {
        best = snap; bestScore = sc; bestAt = at;
      }
    }
    return best;
  }

  getKeyframe(nodeId){
    return this.data.keyframes[nodeId] || null;
  }

  hasKeyframe(nodeId){
    return !!this.data.keyframes[nodeId];
  }

  restoreSnapshot(snap){
    if (!snap) return false;
    this.suspend = false;
    this.data.node = snap.nodeId || this.data.node;
    this.data.flags = Object.assign({}, snap.flags || {});
    this.data.affection = Object.assign({}, snap.affection || {});
    this.data.storySeen = Object.assign({}, snap.storySeen || {});
    this.data.trail = Array.isArray(snap.trail) ? snap.trail.slice() : [];
    if (Array.isArray(snap.partyRoster)) this.data.partyRoster = snap.partyRoster.slice();
    if (snap.partyGear) this.data.partyGear = JSON.parse(JSON.stringify(snap.partyGear));
    if (snap.attributes) this.data.attributes = JSON.parse(JSON.stringify(snap.attributes));
    if (snap.compatibility) this.data.compatibility = JSON.parse(JSON.stringify(snap.compatibility));
    if (Array.isArray(snap.abilities)) this.data.abilities = snap.abilities.slice();
    if (typeof snap.credits === 'number') this.data.credits = snap.credits;
    if (snap.home) this.data.home = JSON.parse(JSON.stringify(snap.home));
    if (snap.outposts) this.data.outposts = JSON.parse(JSON.stringify(snap.outposts));
    if (snap.clock && Number.isFinite(Number(snap.clock.minutes))) {
      const day = Math.floor(Number(snap.clock.day));
      const minutes = Math.floor(Number(snap.clock.minutes));
      this.data.clock = {
        day: Number.isFinite(day) && day > 0 ? day : 1,
        minutes: ((Number.isFinite(minutes) ? minutes : 0) % 1440 + 1440) % 1440,
      };
    }
    if (snap.missions) this.data.missions = JSON.parse(JSON.stringify(snap.missions));
    if (snap.betrayal !== undefined) this.data.betrayal = snap.betrayal ? JSON.parse(JSON.stringify(snap.betrayal)) : null;
    // ★ 旧关键帧没有 flow：置空，让 GameApp.continueAsaka 从 flags/队伍/住所重新推断，
    //   不能沿用“当前”流程，否则回档到序章却站在已买房的阶段。
    if (snap.flow) this.data.flow = JSON.parse(JSON.stringify(snap.flow));
    else this.data.flow = null;
    if (typeof snap.assee === 'number') this.data.assee = snap.assee;
    if (snap.lockedGameplay !== undefined) this.data.lockedGameplay = snap.lockedGameplay ? JSON.parse(JSON.stringify(snap.lockedGameplay)) : null;
    if (snap.inventory) this.data.inventory = JSON.parse(JSON.stringify(snap.inventory));
    if (snap.party) this.data.party = JSON.parse(JSON.stringify(snap.party));
    this._unlock(this.data.node);
    return this.save();
  }

  restoreLatest(){
    return this.restoreSnapshot(this.getLatest());
  }

  restoreAutosave(){
    return this.restoreLatest();
  }

  restoreKeyframe(nodeId){
    return this.restoreSnapshot(this.getKeyframe(nodeId));
  }

  markStorySeen(chapterId){
    if (!chapterId) return;
    this.data.storySeen[chapterId] = true;
    this.save();
  }

  hasSeenStory(chapterId){
    return !!this.data.storySeen[chapterId];
  }

  /* ---------------- 剧情事务 ----------------
     约定：
       · beginStory 在章节第一帧前调用，保存“章节开始前”的快照并挂起普通写盘；
       · 演出期间所有 save() 都被 suspend 挡住，不再出现“队友先入队、章节没结束”；
       · endStory 在章节正常结束时调用，恢复写盘并清掉事务；
       · rollbackStory 在读档发现未完成章节时调用，整份回到章节开始前。
     不存“章节中间节点”是有意为之：剧情文本有分支和临时状态，从节点中间恢复
     比重播一遍更容易产生双重语义。重播是唯一安全解。 */
  beginStory(chapterId, meta = {}){
    if (!chapterId) return false;
    const old = this.data.pendingStory;
    // 同一章重播（读档恢复）不覆盖快照；不同章说明上一章被异常中断，
    // 先回滚旧事务，避免把“演到一半的状态”当成新章节的起点。
    if (old && old.chapter !== chapterId) this.rollbackStory();
    const old2 = this.data.pendingStory;
    if (!old2 || old2.chapter !== chapterId || !old2.snapshot) {
      // 先解除挂起，才能把事务本身写进 storage；事务写完再挂起正式演出。
      this.suspend = false;
      this.data.pendingStory = {
        chapter: chapterId,
        at: nowIso(),
        location: meta.location || null,
        stage: meta.stage || null,
        // 完整快照：flags/好感/队伍/任务/住所/库存/flow 全部回到章节前。
        snapshot: this._snapshot(this.data.node, { chapter: chapterId, label: '剧情开始前' }),
      };
      this.save({ force: true });
    }
    this.suspend = true;
    return true;
  }

  endStory(chapterId){
    this.suspend = false;
    const p = this.data.pendingStory;
    if (!p || !chapterId || p.chapter === chapterId) this.data.pendingStory = null;
    // 不在这里落盘：随后 onStoryEnd 会写 flags/队伍/节点，一次性保存更安全。
    return true;
  }

  // 返回 { chapter, location, stage }；没有待恢复章节时返回 null。
  rollbackStory(){
    const p = this.data.pendingStory;
    if (!p) return null;
    if (!p.snapshot) {
      // 旧版/损坏的事务没有快照：清掉标记，按当前数据继续，不要让读档永远卡在“待恢复”。
      this.suspend = false;
      this.data.pendingStory = null;
      this.save({ force: true });
      return null;
    }
    const out = { chapter: p.chapter, location: p.location || null, stage: p.stage || null };
    this.suspend = false;
    // 先摘掉事务，再恢复快照，避免 restoreSnapshot 的 save() 把事务又写回去。
    this.data.pendingStory = null;
    this.restoreSnapshot(p.snapshot);
    this.data.pendingStory = null;
    this.save({ force: true });
    return out;
  }

  hasPendingStory(){
    return !!(this.data && this.data.pendingStory && this.data.pendingStory.chapter);
  }

  // 战斗记录只留最近一份，避免 localStorage 被整场日志撑爆。
  setLastReport(report){
    if (!report) return;
    try {
      this.data.lastReport = {
        at: Date.now(),
        success: !!report.success,
        stats: report.stats || null,
        summary: report.summary || null,
        killer: report.killer || null,
        entries: Array.isArray(report.entries) ? report.entries.slice(-120) : [],
        scene: report.scene || null,
      };
      this.save({ force: true });
    } catch (e) { console.warn('[AsakaSave] 战斗记录写入失败', e); }
  }

  // 计划树节点状态：current / completed / locked
  nodeState(nodeId){
    if (!this.data.started) return nodeId === 'root' ? 'current' : 'locked';
    if (this.data.node === nodeId) return 'current';
    if (this.data.keyframes[nodeId]) return 'completed';
    if (this.data.unlocked.includes(nodeId)) return 'completed';
    return 'locked';
  }

  isAutoSaveNode(nodeId){
    return this.hasKeyframe(nodeId);
  }

  reset(){
    this.data = emptyData();
    return this.save();
  }
}
