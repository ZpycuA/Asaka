/* ============================================================
   LaiAsaka · 主模式 · 出战准备战术规划板（DeploymentBoard）
   ------------------------------------------------------------
   从住所大门出去后，队伍在“城北大地图”上决定从哪里插入、谁走哪、
   打哪个点。旧版 home.js 只有楔形/分翼/一线三个按钮和几张 DOM 方块，
   本模块把它换成一张真正可操作的战术地图：

     · 画布地图：地面、道路带、建筑/矮墙/箱体轮廓、撤离点、插入区、
       任务目标、已知敌情、出生点与队员标记；
     · 自由拖拽：队员标记可拖到任意可通行位置；拖动空白平移地图；
       滚轮 / 双指缩放；点击插入区可整体移动出生点；
     · 每人可选「定位角色」与「战术意图」，按钮组显示选中态；
     · 阵型模板（楔形 / 双翼 / 纵队 / 散兵）只做一键摆位，
       摆完仍然可以继续自由拖动；
     · 确认前做 AABB 点检测：任何队员卡进建筑/墙体或越界都会阻止确认。

   坐标约定（与 sites.js / 地图 JSON 一致）：
     x 向东，z 向南（z 越小越靠北），单位米，地图为 size × size 正方形。
     画布换算：sx = W/2 + panX + x * scale
               sy = H/2 + panY + z * scale
     即画布上方为北、下方为南。“出生角” angle 为弧度，0 面向正北，
     方向向量 = (sin(angle), -cos(angle))。

   对外只做两件事：
     · new DeploymentBoard(app).open({layout, roster, zones, objectives,
       enemyIntel, plan, onConfirm, onClose});
     · 不写存档、不改 app 的任何字段，只读 app.engine.i18n 与 app.inventory。
   ============================================================ */

const STYLE_ID = 'deployment-board-style';
const ROOT_ID = 'deployment-board';
const FONT = '-apple-system,"PingFang SC","Microsoft YaHei",sans-serif';
const GOLD = '#ffd98a';
const MIN_ZOOM = 0.55;
const MAX_ZOOM = 6;

/* ============================================================
   1. 角色 / 战术 / 阵型定义
   ============================================================ */

export const DEPLOY_ROLES = Object.freeze([
  { id: 'assault', label: '突击', glyph: '突', key: 'deploy.role.assault', color: '#ffd98a' },
  { id: 'sniper',  label: '狙击', glyph: '狙', key: 'deploy.role.sniper',  color: '#e6dcb2' },
  { id: 'support', label: '支援', glyph: '支', key: 'deploy.role.support', color: '#a9c7a0' },
  { id: 'recon',   label: '侦察', glyph: '侦', key: 'deploy.role.recon',   color: '#9cc7a8' },
  { id: 'shield',  label: '盾卫', glyph: '盾', key: 'deploy.role.shield',  color: '#d6b07a' },
]);

const ROLE_BY_ID = Object.create(null);
for (const role of DEPLOY_ROLES) ROLE_BY_ID[role.id] = role;

// 兼容 HomeScreen / 旧数据里常见的职责命名（中英文都收）。
const ROLE_ALIAS = Object.create(null);
const ROLE_ALIAS_PAIRS = [
  ['assault', ['assault', 'leader', 'breacher', '突击', '突击手', '队长', '破障手']],
  ['sniper', ['sniper', 'marksman', '狙击', '狙击手', '神枪手']],
  ['support', ['support', 'carrier', 'medic', '支援', '支援兵', '医疗', '医疗兵', '携带员']],
  ['recon', ['recon', 'scout', 'scout_medic', '侦察', '侦察兵', '斥候']],
  ['shield', ['shield', 'tank', '盾卫', '盾兵', '护盾', '重装']],
];
for (const pair of ROLE_ALIAS_PAIRS) {
  for (const alias of pair[1]) ROLE_ALIAS[alias] = pair[0];
}

const TACTICS = [
  { id: 'follow',   label: '跟随队长', key: 'deploy.tactic.follow' },
  { id: 'suppress', label: '牵制火力', key: 'deploy.tactic.suppress' },
  { id: 'flank',    label: '侧翼绕后', key: 'deploy.tactic.flank' },
  { id: 'hold',     label: '固守点位', key: 'deploy.tactic.hold' },
  { id: 'hunt',     label: '自由猎杀', key: 'deploy.tactic.hunt' },
];
const TACTIC_BY_ID = Object.create(null);
const TACTIC_ALIAS = Object.create(null);
for (const tactic of TACTICS) {
  TACTIC_BY_ID[tactic.id] = tactic;
  TACTIC_ALIAS[tactic.id] = tactic.id;
  TACTIC_ALIAS[tactic.label] = tactic.id;
}

// 名册没有写职责时的默认定位：前排 → 支援 → 侦察 → 狙击。
const DEFAULT_ROLE_IDS = ['assault', 'support', 'recon', 'sniper'];

const FORMATIONS = [
  {
    id: 'wedge',
    label: '楔形',
    key: 'deploy.form.wedge',
    desc: '队长前压，两翼展开',
    offsets: [[0, 0.8], [-1.0, 0], [1.0, 0], [0, -0.7]],
  },
  {
    id: 'dual',
    label: '双翼',
    key: 'deploy.form.dual',
    desc: '左右分翼，兼顾两个方向',
    offsets: [[-1.4, 0.3], [1.4, 0.3], [-2.5, -0.4], [2.5, -0.4]],
  },
  {
    id: 'column',
    label: '纵队',
    key: 'deploy.form.column',
    desc: '单列跟进，适合走窄路',
    offsets: [[0, 0], [0, -1.0], [0, -2.0], [0, -3.0]],
  },
  {
    id: 'skirmish',
    label: '散兵',
    key: 'deploy.form.skirmish',
    desc: '散开推进，减少被集火',
    offsets: [[-1.8, 0.3], [-0.6, -0.8], [0.6, -0.2], [1.8, -1.1]],
  },
];
const FORMATION_BY_ID = Object.create(null);
for (const form of FORMATIONS) FORMATION_BY_ID[form.id] = form;

const MAP_NAMES = {
  asaka_city: '城北旧城区',
  factory: '废弃工厂',
  desert: '沙海废镇',
  lab: '地下实验室',
  training: '训练场',
  void: '空白区域',
};

const OBSTACLE_LABELS = {
  building: '建筑',
  highWall: '高墙',
  lowWall: '矮墙',
  wall: '墙体',
  crate: '箱体',
  pillar: '立柱',
  platform: '平台',
  roof: '楼体',
  container: '货柜',
  sandbag: '沙袋',
  fence: '围栏',
  barrier: '路障',
};
const PASSABLE_TYPES = {
  step: true,
  road: true,
  decal: true,
  ground: true,
  trigger: true,
  spawn: true,
};
const OBJECTIVE_KINDS = {
  objective: '任务目标',
  extract: '撤离点',
  rescue: '救援点',
  sabotage: '破坏点',
  intel: '情报点',
  boss: '高危目标',
};

/* ============================================================
   2. 小工具
   ============================================================ */

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[c]));
}

function clamp(v, lo, hi) {
  return v < lo ? lo : (v > hi ? hi : v);
}

function numOr(v, fallback) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function numOrNull(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function roundTo(v, digits) {
  const m = Math.pow(10, digits || 0);
  return Math.round(v * m) / m;
}

function fmtNumber(v) {
  if (!Number.isFinite(v)) return '—';
  const sign = v < 0 ? '-' : '';
  const s = String(Math.abs(Math.round(v)));
  return sign + s.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

function shortText(s, n) {
  const str = String(s == null ? '' : s);
  const max = Math.max(1, n || 8);
  return str.length > max ? str.slice(0, max - 1) + '…' : str;
}

function hasOwn(obj, key) {
  return Object.prototype.hasOwnProperty.call(obj, key);
}

function obstacleLabel(type) {
  return hasOwn(OBSTACLE_LABELS, type) ? OBSTACLE_LABELS[type] : '障碍物';
}

/* ============================================================
   3. DeploymentBoard
   ============================================================ */

export class DeploymentBoard {
  constructor(app) {
    this.app = app || null;

    this._built = false;
    this._root = null;
    this._els = {};
    this._binds = {};
    this._ctx = null;
    this._dpr = 1;
    this._cw = 0;
    this._ch = 0;
    this._lastW = 0;
    this._lastH = 0;
    this._raf = 0;
    this._lastPct = null;
    this._hatch = null;

    this._isOpen = false;
    this._opts = {};
    this._layout = { size: 200, obstacles: [], extracts: [] };
    this._obstacles = [];
    this._solid = [];
    this._drawOrder = [];
    this._roster = [];
    this._zones = [];
    this._regions = [];
    this._objectives = [];
    this._enemyIntel = [];
    this._allies = [];
    this._spawn = { x: 0, z: 0, angle: 0, zoneId: null };
    this._objectiveId = null;
    this._formation = 'wedge';
    this._activeKey = null;
    this._terrain = null;
    this._bad = new Set();
    this._spawnBad = null;
    this._notice = null;
    this._view = { zoom: 1, panX: 0, panY: 0, base: 0 };

    this._ptrs = new Map();
    this._drag = null;
    this._pinch = null;
    this._toastTimer = 0;
    this._prevFocus = null;
    this._prevOverflow = null;
    this._callbacks = { onConfirm: null, onClose: null };

    this._style();

    // ESC 只在本板打开时生效；构造函数里只挂一次，避免反复打开重复绑定。
    this._onKeyDown = (ev) => {
      if (!this._isOpen) return;
      if (ev.key === 'Escape' || ev.key === 'Esc' || ev.keyCode === 27) {
        ev.preventDefault();
        this.close();
      }
    };
    document.addEventListener('keydown', this._onKeyDown);
  }

  /* ------------------------------------------------------------
     样式：只注入一次，全部作用域收在 #deployment-board 下面
     ------------------------------------------------------------ */

  _style() {
    if (document.getElementById(STYLE_ID)) return;
    const st = document.createElement('style');
    st.id = STYLE_ID;
    st.textContent = `
#deployment-board{--dp-gold:#ffd98a;--dp-gold-dim:rgba(216,170,80,.26);--dp-line:rgba(216,170,80,.16);--dp-text:#e8e3cf;position:fixed;inset:0;z-index:150;display:none;align-items:center;justify-content:center;padding:16px;box-sizing:border-box;color:var(--dp-text);font-family:${FONT};background:radial-gradient(1300px 760px at 50% -12%,rgba(92,108,62,.20),transparent 66%),repeating-linear-gradient(0deg,transparent 0 47px,rgba(255,217,138,.028) 47px 48px),repeating-linear-gradient(90deg,transparent 0 47px,rgba(255,217,138,.028) 47px 48px),rgba(3,6,4,.92);backdrop-filter:blur(7px);-webkit-tap-highlight-color:transparent}
#deployment-board.on{display:flex}
#deployment-board *{box-sizing:border-box}
#deployment-board button{font-family:inherit;touch-action:manipulation}
#deployment-board button:focus-visible{outline:2px solid rgba(255,217,138,.8);outline-offset:2px}
#deployment-board button:active{transform:translateY(1px)}
.dp-shell{position:relative;display:flex;flex-direction:column;width:min(1560px,100%);height:min(1040px,100%);overflow:hidden;border:1px solid rgba(216,170,80,.28);border-radius:14px;background:linear-gradient(180deg,rgba(14,20,14,.985),rgba(6,9,7,.99));box-shadow:0 34px 110px rgba(0,0,0,.72),0 0 0 1px rgba(0,0,0,.5) inset}
.dp-head{flex:none;display:flex;align-items:flex-end;justify-content:space-between;gap:12px;padding:14px 18px 11px;border-bottom:1px solid var(--dp-line);background:linear-gradient(180deg,rgba(24,32,21,.9),rgba(10,14,10,.55))}
.dp-head-main{min-width:0}
.dp-kicker{font-family:ui-monospace,monospace;font-size:9px;letter-spacing:4px;color:#9d8855;line-height:1.2}
.dp-title{margin:3px 0 0;font-size:21px;font-weight:800;letter-spacing:5px;line-height:1.2;color:#ffe0a0;text-shadow:0 2px 14px rgba(0,0,0,.8)}
.dp-title-en{margin-left:9px;font-size:9px;font-weight:400;letter-spacing:2px;color:#7e8f74;vertical-align:2px}
.dp-subline{display:flex;flex-wrap:wrap;gap:8px;margin-top:5px;font-size:10px;letter-spacing:1px;color:#b7c6ad}
.dp-subline .dp-sep{color:#6f7d63}
.dp-close{flex:none;display:inline-flex;align-items:center;gap:6px;min-height:40px;padding:0 13px;border:1px solid rgba(216,170,80,.3);border-radius:7px;background:rgba(28,36,26,.7);color:#ecd9ae;font-size:11px;letter-spacing:1px;cursor:pointer}
.dp-close:hover{border-color:rgba(255,217,138,.6);color:#ffe7b0;background:rgba(52,44,24,.65)}
.dp-close-x{font-size:17px;line-height:1;transform:translateY(-1px)}
.dp-body{flex:1;min-height:0;display:grid;grid-template-columns:minmax(0,1fr) 348px;overflow:hidden}
.dp-stage{position:relative;display:flex;min-width:0;min-height:0;padding:12px;background:radial-gradient(900px 520px at 42% 42%,rgba(67,82,48,.16),transparent 70%)}
.dp-canvas-wrap{position:relative;flex:1;min-width:0;min-height:340px;overflow:hidden;border:1px solid rgba(216,170,80,.22);border-radius:10px;background:#0a0f0a;box-shadow:inset 0 0 60px rgba(0,0,0,.6),0 12px 32px rgba(0,0,0,.35)}
.dp-canvas{display:block;width:100%;height:100%;touch-action:none;cursor:grab;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}
.dp-map-badge{position:absolute;left:10px;top:10px;pointer-events:none;padding:4px 8px;border:1px solid rgba(216,170,80,.18);border-radius:4px;background:rgba(4,8,5,.74);color:#b7c3a8;font-size:9px;letter-spacing:1px;line-height:1.3}
.dp-zoom{position:absolute;right:10px;bottom:10px;display:flex;align-items:center;gap:4px;padding:4px;border:1px solid rgba(216,170,80,.2);border-radius:8px;background:rgba(5,9,6,.86);box-shadow:0 6px 18px rgba(0,0,0,.4)}
.dp-zoom button{display:inline-flex;align-items:center;justify-content:center;width:38px;min-width:38px;height:38px;padding:0;border:1px solid rgba(160,185,145,.22);border-radius:6px;background:rgba(22,31,22,.9);color:#d8e2cd;font-size:17px;line-height:1;cursor:pointer}
.dp-zoom button:hover{border-color:rgba(255,217,138,.55);color:#ffe7b0}
.dp-zoom button[data-dp-zoom="fit"]{width:auto;min-width:44px;padding:0 8px;font-size:10px;letter-spacing:1px}
.dp-zoom-pct{min-width:42px;text-align:center;font-family:ui-monospace,monospace;font-size:10px;color:#d9c58b;letter-spacing:1px}
.dp-side{min-width:0;min-height:0;overflow-y:auto;overscroll-behavior:contain;padding:12px 14px 18px;border-left:1px solid var(--dp-line);background:linear-gradient(180deg,rgba(13,19,13,.72),rgba(7,10,8,.9))}
.dp-side::-webkit-scrollbar{width:6px}
.dp-side::-webkit-scrollbar-thumb{background:rgba(216,170,80,.24);border-radius:3px}
.dp-sec{margin-bottom:16px}
.dp-sec-head{display:flex;align-items:baseline;justify-content:space-between;gap:8px;margin-bottom:8px;padding-bottom:5px;border-bottom:1px solid rgba(216,170,80,.15)}
.dp-sec-head h3{margin:0;font-size:10px;font-weight:700;letter-spacing:2px;color:#c7a96b}
.dp-sec-head>span{font-size:9px;color:#7f8e74;letter-spacing:.5px}
.dp-mapcard{padding:9px 10px;border:1px solid rgba(216,170,80,.16);border-radius:8px;background:rgba(20,27,18,.55)}
.dp-mapname{font-size:14px;font-weight:700;letter-spacing:2px;color:#ffe3ac;line-height:1.3}
.dp-mapmeta{margin-top:3px;font-size:9px;line-height:1.7;color:#8c9b81}
.dp-zone-list{display:flex;flex-wrap:wrap;gap:5px;margin-top:8px}
.dp-zone-btn{min-height:36px;padding:0 9px;border:1px solid rgba(160,185,145,.28);border-radius:6px;background:rgba(22,31,22,.7);color:#c8d6bd;font-size:10px;letter-spacing:.5px;cursor:pointer}
.dp-zone-btn:hover{border-color:rgba(255,217,138,.5);color:#ffe7b0}
.dp-zone-btn.on{border-color:#ffd98a;background:rgba(118,82,30,.38);color:#ffe7b0;box-shadow:inset 0 0 0 1px rgba(255,217,138,.18)}
.dp-terrain{margin-top:9px;padding-top:8px;border-top:1px dashed rgba(216,170,80,.14)}
.dp-terrain-head{display:flex;align-items:baseline;justify-content:space-between;gap:8px}
.dp-terrain-title{font-size:11px;font-weight:700;letter-spacing:1px;color:#ffd98a}
.dp-terrain-density{font-size:9px;color:#8c9b81}
.dp-terrain-p{margin:4px 0 0;font-size:10px;line-height:1.75;color:#9fae93}
.dp-chips{display:flex;flex-wrap:wrap;gap:4px;margin-top:6px}
.dp-chip{padding:2px 6px;border:1px solid rgba(160,185,145,.18);border-radius:4px;background:rgba(255,255,255,.03);color:#a9b99d;font-size:9px;line-height:1.5}
.dp-member{margin-bottom:8px;padding:9px 10px;border:1px solid rgba(160,185,145,.16);border-radius:9px;background:linear-gradient(180deg,rgba(22,29,20,.8),rgba(10,14,10,.82));cursor:default}
.dp-member.on{border-color:rgba(255,217,138,.5);box-shadow:inset 0 0 0 1px rgba(255,217,138,.1),0 6px 18px rgba(0,0,0,.25)}
.dp-member.bad{border-color:rgba(205,118,86,.55)}
.dp-member-head{display:flex;align-items:center;gap:8px}
.dp-avatar{flex:none;display:flex;align-items:center;justify-content:center;width:30px;height:30px;border:1px solid rgba(255,217,138,.45);border-radius:50%;background:rgba(60,48,26,.55);color:#ffd98a;font-size:13px;font-weight:800}
.dp-member-id{min-width:0;flex:1}
.dp-member-name{display:flex;align-items:center;flex-wrap:wrap;gap:5px;font-size:12px;font-weight:700;letter-spacing:1px;color:#f0e5c8}
.dp-leader{padding:1px 4px;border-radius:3px;background:#d8b26a;color:#0b0f09;font-size:8px;font-weight:700;letter-spacing:1px}
.dp-member-meta{margin-top:3px;font-size:9px;line-height:1.7;color:#93a287}
.dp-member-meta .dp-gear{color:#cdb57b}
.dp-member-meta .dp-dot{margin:0 3px;color:#5f6d55}
.dp-state{flex:none;margin-left:auto;padding:1px 4px;border-radius:3px;font-size:8px;letter-spacing:1px}
.dp-state.ok{color:#a8d0aa;border:1px solid rgba(120,170,120,.25);background:rgba(70,120,75,.22)}
.dp-state.bad{color:#f0b39a;border:1px solid rgba(205,118,86,.4);background:rgba(140,70,50,.28)}
.dp-group-label{margin:7px 0 4px;font-size:9px;letter-spacing:1px;color:#7f8d73}
.dp-choice-row{display:flex;flex-wrap:wrap;gap:4px}
.dp-choice{display:inline-flex;align-items:center;justify-content:center;gap:3px;min-width:44px;min-height:36px;padding:0 7px;border:1px solid rgba(155,180,140,.18);border-radius:6px;background:rgba(20,28,19,.72);color:#aeba9f;font-size:10px;line-height:1.15;cursor:pointer}
.dp-choice:hover{border-color:rgba(255,217,138,.45);color:#f1e4bf}
.dp-choice.on{border-color:#ffd98a;background:linear-gradient(180deg,rgba(146,102,38,.48),rgba(76,50,18,.6));color:#ffe6ad;font-weight:700;box-shadow:inset 0 0 0 1px rgba(255,255,255,.06)}
.dp-choice-glyph{font-size:10px;opacity:.95}
.dp-obj-list{display:flex;flex-direction:column;gap:5px}
.dp-obj{display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:40px;padding:0 10px;border:1px solid rgba(155,180,140,.2);border-radius:7px;background:rgba(20,28,19,.7);color:#bfcdb4;font-size:11px;text-align:left;cursor:pointer}
.dp-obj:hover{border-color:rgba(255,217,138,.45);color:#f1e4bf}
.dp-obj.on{border-color:rgba(255,217,138,.7);background:rgba(98,68,24,.42);color:#ffe6ad}
.dp-obj-name{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;letter-spacing:1px}
.dp-obj-meta{flex:none;font-size:9px;color:#8a977f}
.dp-form-grid{display:grid;grid-template-columns:1fr 1fr;gap:6px}
.dp-form{min-height:52px;padding:6px 8px;border:1px solid rgba(155,180,140,.2);border-radius:7px;background:rgba(20,28,19,.7);text-align:left;cursor:pointer}
.dp-form b{display:block;font-size:11px;font-weight:700;letter-spacing:1px;color:#dce7cf}
.dp-form span{display:block;margin-top:2px;font-size:9px;line-height:1.4;color:#8e9c83}
.dp-form:hover{border-color:rgba(255,217,138,.45)}
.dp-form.on{border-color:rgba(255,217,138,.7);background:rgba(98,68,24,.42)}
.dp-form.on b{color:#ffe6ad}
.dp-form-note{margin:6px 0 0;font-size:9px;line-height:1.6;color:#7d8b73}
.dp-empty{padding:7px 9px;border:1px dashed rgba(155,180,140,.18);border-radius:7px;font-size:10px;line-height:1.7;color:#7f8d75}
.dp-notice{margin-bottom:10px;padding:8px 10px;border:1px solid rgba(205,118,86,.45);border-radius:8px;background:rgba(74,30,22,.4);color:#f4c4ad;font-size:10px;line-height:1.7}
.dp-notice strong{color:#ffcfb4;font-weight:700}
.dp-foot{flex:none;display:flex;align-items:center;justify-content:space-between;gap:14px;padding:10px 16px;border-top:1px solid var(--dp-line);background:rgba(8,12,8,.9)}
.dp-foot-hint{font-size:10px;line-height:1.6;color:#87947c}
.dp-foot-actions{flex:none;display:flex;gap:8px}
.dp-btn{min-height:42px;padding:0 18px;border:1px solid rgba(170,190,150,.28);border-radius:8px;background:rgba(28,38,28,.75);color:#dbe6cf;font-size:12px;letter-spacing:2px;cursor:pointer}
.dp-btn:hover{border-color:rgba(255,217,138,.5);color:#ffe7b0}
.dp-btn.primary{border-color:rgba(255,217,138,.62);background:linear-gradient(180deg,rgba(146,102,38,.55),rgba(88,58,22,.62));color:#ffe9b8;box-shadow:0 0 18px rgba(216,170,80,.15),inset 0 1px rgba(255,255,255,.08)}
.dp-btn.primary:hover{border-color:#ffe0a0;color:#fff2cf}
.dp-toast{position:absolute;left:50%;top:82px;z-index:8;max-width:min(580px,88vw);padding:9px 14px;border:1px solid rgba(220,140,100,.5);border-radius:8px;background:rgba(46,18,12,.95);color:#ffd6bc;font-size:12px;line-height:1.65;box-shadow:0 14px 40px rgba(0,0,0,.55);opacity:0;pointer-events:none;transform:translate(-50%,-6px);transition:opacity .16s ease,transform .16s ease}
.dp-toast.on{opacity:1;transform:translate(-50%,0)}
@media (max-width:920px){
  #deployment-board{padding:0}
  .dp-shell{width:100%;height:100%;border:0;border-radius:0}
  .dp-head{align-items:center;padding:10px 12px 8px}
  .dp-kicker{display:none}
  .dp-title{font-size:18px;letter-spacing:3px}
  .dp-title-en{display:none}
  .dp-subline{margin-top:3px;font-size:9px}
  .dp-close{min-height:38px;padding:0 10px}
  .dp-body{display:block;overflow-y:auto;-webkit-overflow-scrolling:touch}
  .dp-stage{display:block;padding:8px}
  .dp-canvas-wrap{height:62vh;min-height:60vh;flex:none}
  .dp-side{overflow:visible;border-left:0;border-top:1px solid var(--dp-line);padding:12px 12px 16px}
  .dp-foot{gap:8px;padding:8px 10px}
  .dp-foot-hint{display:none}
  .dp-foot-actions{width:100%}
  .dp-btn{flex:1;min-height:44px}
  .dp-toast{top:70px;font-size:11px}
}
@media (max-width:520px){
  .dp-sec-head h3{font-size:9px}
  .dp-choice{min-height:38px;padding:0 5px;font-size:10px}
  .dp-zoom button{width:40px;min-width:40px;height:40px}
  .dp-zoom button[data-dp-zoom="fit"]{width:auto;min-width:44px;padding:0 6px}
  .dp-map-badge{padding:3px 6px;font-size:8px}
  .dp-obj{min-height:42px}
}
`;
    document.head.appendChild(st);
  }

  /* ------------------------------------------------------------
     构建 DOM（只在第一次 open 时做一次；关闭只是隐藏）
     ------------------------------------------------------------ */

  _build() {
    if (this._built && this._root) return;

    // 防热重载/旧实例残留：同 id 的旧节点先清掉，保证不会出现两张板。
    const stale = document.getElementById(ROOT_ID);
    if (stale && stale.parentNode) stale.parentNode.removeChild(stale);

    const root = document.createElement('div');
    root.id = ROOT_ID;
    root.className = 'dp-overlay';
    root.setAttribute('aria-hidden', 'true');
    root.setAttribute('tabindex', '-1');
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.innerHTML = `
      <div class="dp-shell" role="document">
        <header class="dp-head">
          <div class="dp-head-main">
            <div class="dp-kicker" data-dp-bind="kicker">ASAKA · DEPLOYMENT</div>
            <h2 class="dp-title"><span data-dp-bind="title">出战准备</span><span class="dp-title-en" data-dp-bind="titleEn">TACTICAL BOARD</span></h2>
            <div class="dp-subline"><span data-dp-bind="map">城北旧城区</span><span class="dp-sep">/</span><span data-dp-bind="zone">未选择插入区</span></div>
            <div class="dp-subline" style="margin-top:4px;opacity:.78;font-size:9px;letter-spacing:1px">选择目标可查看占领范围和撤离参考。未选中的据点也能占领。</div>
          </div>
          <button type="button" class="dp-close" data-dp-act="close" aria-label="关闭">
            <span class="dp-close-x" aria-hidden="true">×</span><span data-dp-bind="close">关闭</span>
          </button>
        </header>
        <div class="dp-body">
          <section class="dp-stage">
            <div class="dp-canvas-wrap">
              <canvas class="dp-canvas" aria-label="战术地图"></canvas>
              <div class="dp-map-badge" data-dp-bind="badge">北向上 · 战术地图</div>
              <div class="dp-zoom" role="group" aria-label="地图缩放">
                <button type="button" data-dp-zoom="out" aria-label="缩小地图" title="缩小">−</button>
                <span class="dp-zoom-pct" data-dp-bind="zoom">100%</span>
                <button type="button" data-dp-zoom="in" aria-label="放大地图" title="放大">＋</button>
                <button type="button" data-dp-zoom="fit" aria-label="适配地图" title="适配"><span data-dp-bind="fit">适配</span></button>
              </div>
            </div>
          </section>
          <aside class="dp-side" aria-label="出战信息"></aside>
        </div>
        <footer class="dp-foot">
          <div class="dp-foot-hint" data-dp-bind="hint">拖动队员标记规划站位 · 拖动空白平移 · 滚轮或双指缩放</div>
          <div class="dp-foot-actions">
            <button type="button" class="dp-btn" data-dp-act="cancel">取消</button>
            <button type="button" class="dp-btn primary" data-dp-act="confirm">确认出战</button>
          </div>
        </footer>
        <div class="dp-toast" role="status" aria-live="polite"></div>
      </div>
    `;

    const host = document.body || document.documentElement;
    host.appendChild(root);

    this._root = root;
    this._binds = {};
    root.querySelectorAll('[data-dp-bind]').forEach((el) => {
      this._binds[el.getAttribute('data-dp-bind')] = el;
    });

    this._els.canvas = root.querySelector('.dp-canvas');
    this._els.wrap = root.querySelector('.dp-canvas-wrap');
    this._els.side = root.querySelector('.dp-side');
    this._els.toast = root.querySelector('.dp-toast');
    this._els.close = root.querySelector('[data-dp-act="close"]');
    this._els.cancel = root.querySelector('[data-dp-act="cancel"]');
    this._els.confirm = root.querySelector('[data-dp-act="confirm"]');
    this._ctx = this._els.canvas ? this._els.canvas.getContext('2d') : null;

    this._bindEvents();
    this._built = true;
  }

  _bindEvents() {
    const root = this._root;
    const canvas = this._els.canvas;
    if (!root || !canvas) return;

    // 点击遮罩（只有点在 shell 外面）关闭。
    root.addEventListener('click', (ev) => {
      if (ev.target === root) this.close();
    });

    if (this._els.close) this._els.close.addEventListener('click', () => this.close());
    if (this._els.cancel) this._els.cancel.addEventListener('click', () => this.close());

    if (this._els.confirm) {
      this._els.confirm.addEventListener('click', () => this._confirm());
    }

    root.querySelectorAll('[data-dp-zoom]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.getAttribute('data-dp-zoom');
        if (mode === 'fit') {
          this._fitView();
        } else {
          const cx = this._cw / 2;
          const cy = this._ch / 2;
          this._zoomAt(mode === 'in' ? 1.35 : 1 / 1.35, cx, cy);
        }
      });
    });

    // 侧栏用事件委托：每次重渲染不需要重新绑定。
    if (this._els.side) {
      this._els.side.addEventListener('click', (ev) => this._onSideClick(ev));
    }

    canvas.addEventListener('pointerdown', (ev) => this._onPointerDown(ev));
    canvas.addEventListener('pointermove', (ev) => this._onPointerMove(ev));
    canvas.addEventListener('pointerup', (ev) => this._onPointerUp(ev));
    canvas.addEventListener('pointercancel', (ev) => this._onPointerCancel(ev));
    canvas.addEventListener('wheel', (ev) => this._onWheel(ev), { passive: false });
    canvas.addEventListener('contextmenu', (ev) => ev.preventDefault());
    canvas.addEventListener('dragstart', (ev) => ev.preventDefault());

    window.addEventListener('resize', () => {
      if (!this._isOpen) return;
      this._resize(false);
    });

    if (typeof ResizeObserver !== 'undefined' && this._els.wrap) {
      this._ro = new ResizeObserver(() => {
        if (!this._isOpen) return;
        this._resize(false);
      });
      this._ro.observe(this._els.wrap);
    }
  }

  /* ------------------------------------------------------------
     打开 / 关闭
     ------------------------------------------------------------ */

  open(opts) {
    if (this._isOpen) this._teardown(false);
    if (!this._built || !this._root || !document.body || !document.body.contains(this._root)) {
      this._built = false;
      this._build();
    }

    const raw = opts && typeof opts === 'object' ? opts : {};
    this._opts = raw;
    this._layout = this._normalizeLayout(raw.layout);
    this._obstacles = this._layout.obstacles;
    this._solid = this._obstacles.filter((o) => this._isBlocking(o));
    this._drawOrder = this._obstacles.slice().sort((a, b) => (b.w * b.d) - (a.w * a.d));
    this._roster = this._normalizeRoster(raw.roster);
    this._zones = this._normalizeZones(raw.zones);
    this._regions = this._normalizeRegions(raw.regions);
    this._objectives = this._normalizeObjectives(raw.objectives);
    this._enemyIntel = this._normalizeIntel(raw.enemyIntel);

    this._callbacks = {
      onConfirm: typeof raw.onConfirm === 'function' ? raw.onConfirm : null,
      onClose: typeof raw.onClose === 'function' ? raw.onClose : null,
    };

    this._terrain = this._analyzeTerrain();
    this._initSpawn(raw.plan);
    this._initAllies(raw.plan);
    this._activeKey = this._allies.length ? this._allies[0].key : null;
    this._notice = null;
    this._bad = new Set();
    this._spawnBad = null;
    this._ptrs.clear();
    this._drag = null;
    this._pinch = null;
    this._lastPct = null;
    this._view = { zoom: 1, panX: 0, panY: 0, base: 0 };

    this._applyStaticText();
    this._renderHeader();

    // 打开时让计划里已有问题的站位先标出来，但确认前不拦操作。
    const v = this._validate();
    this._bad = v.bad;
    this._spawnBad = this._blocked(this._spawn.x, this._spawn.z, 0.9);
    if (!v.ok) this._notice = { kind: 'error', text: this._invalidText(v) };
    this._renderSide();

    this._isOpen = true;
    this._prevFocus = document.activeElement;

    this._prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    try {
      if (document.exitPointerLock) document.exitPointerLock();
    } catch (err) { /* 没锁定时忽略 */ }

    this._root.classList.add('on');
    this._root.setAttribute('aria-hidden', 'false');

    // 显示后才有真实尺寸。
    this._resize(true);
    this._renderHeader();
    this._scheduleDraw();

    try {
      this._root.focus({ preventScroll: true });
    } catch (err) {
      try { this._root.focus(); } catch (err2) { /* ignore */ }
    }

    return this;
  }

  close() {
    this._teardown(true);
  }

  _teardown(notifyClose) {
    if (!this._isOpen) return;

    this._isOpen = false;
    if (this._raf) {
      window.cancelAnimationFrame(this._raf);
      this._raf = 0;
    }
    this._ptrs.clear();
    this._drag = null;
    this._pinch = null;

    if (this._toastTimer) {
      window.clearTimeout(this._toastTimer);
      this._toastTimer = 0;
    }
    if (this._els.toast) {
      this._els.toast.classList.remove('on');
      this._els.toast.textContent = '';
    }

    if (this._root) {
      this._root.classList.remove('on');
      this._root.setAttribute('aria-hidden', 'true');
    }
    if (this._prevOverflow !== null) {
      document.body.style.overflow = this._prevOverflow;
      this._prevOverflow = null;
    }

    const restore = this._prevFocus;
    this._prevFocus = null;
    if (restore && restore !== document.body && document.contains(restore) && typeof restore.focus === 'function') {
      try { restore.focus({ preventScroll: true }); } catch (err) { /* ignore */ }
    }

    const onClose = this._callbacks ? this._callbacks.onClose : null;
    this._callbacks = { onConfirm: null, onClose: null };

    if (notifyClose && typeof onClose === 'function') {
      try { onClose(); } catch (err) {
        if (window.console && console.error) console.error('[DeploymentBoard] onClose error', err);
      }
    }
  }

  /* ------------------------------------------------------------
     数据规整：只读、不改调用方对象
     ------------------------------------------------------------ */

  _normalizeLayout(rawIn) {
    const raw = rawIn && typeof rawIn === 'object' ? rawIn : {};
    const size = Math.max(40, numOr(raw.size, 200));
    const obstacles = [];
    const list = Array.isArray(raw.obstacles) ? raw.obstacles : [];
    for (const item of list) {
      if (!item || typeof item !== 'object') continue;
      const x = numOrNull(item.x);
      const z = numOrNull(item.z);
      const w = Math.abs(numOr(item.w, 0));
      const d = Math.abs(numOr(item.d, 0));
      if (x === null || z === null || w <= 0 || d <= 0) continue;
      const type = String(item.type || 'building');
      obstacles.push({
        x,
        z,
        w,
        d,
        type,
        yMin: numOr(item.yMin, 0),
        yMax: numOr(item.yMax, 3),
      });
    }

    const extracts = [];
    const exList = Array.isArray(raw.extracts) ? raw.extracts : [];
    for (const item of exList) {
      if (!item || typeof item !== 'object') continue;
      const x = numOrNull(item.x);
      const z = numOrNull(item.z);
      if (x === null || z === null) continue;
      extracts.push({ x, z, label: this._txt(item.label, '') });
    }

    let playerSpawn = null;
    if (raw.playerSpawn && typeof raw.playerSpawn === 'object') {
      const px = numOrNull(raw.playerSpawn.x);
      const pz = numOrNull(raw.playerSpawn.z);
      if (px !== null && pz !== null) {
        playerSpawn = {
          x: px,
          z: pz,
          angle: numOr(raw.playerSpawn.angle, 0),
        };
      }
    }

    const rawName = this._txt(raw.name, '') || this._txt(raw.label, '');
    const mapKey = String(raw.id || '');
    let name = rawName;
    if (!name) {
      name = this._t('deploy.map.' + mapKey, MAP_NAMES[mapKey] || this._t('deploy.map.unknown', '城北战区'));
    }

    return {
      id: mapKey,
      name,
      size,
      obstacles,
      extracts,
      playerSpawn,
    };
  }

  _normalizeRoster(rawIn) {
    const list = Array.isArray(rawIn) ? rawIn.slice(0, 4) : [];
    const out = [];
    for (let i = 0; i < list.length; i++) {
      const r = list[i];
      if (!r || typeof r !== 'object') continue;
      const id = this._txt(r.id, 'member-' + (i + 1));
      const name = this._txt(r.name, this._t('deploy.memberFallback', '队员') + ' ' + (i + 1));
      const gear = numOrNull(r.gearValue);
      out.push({
        id,
        key: id + '#' + i,
        name,
        role: r.role == null ? '' : String(r.role),
        weapon: r.weapon == null ? '' : String(r.weapon),
        gearValue: gear,
      });
    }
    return out;
  }

  _normalizeRegions(rawIn) {
    const list = Array.isArray(rawIn) ? rawIn : [];
    const out = [];
    for (let i = 0; i < list.length; i++) {
      const r = list[i];
      if (!r || typeof r !== 'object') continue;
      const x = numOrNull(r.x);
      const z = numOrNull(r.z);
      const w = Math.abs(numOr(r.w, 0));
      const d = Math.abs(numOr(r.d, 0));
      if (x === null || z === null || w <= 0 || d <= 0) continue;
      out.push({
        id: this._txt(r.id, 'region-' + (i + 1)),
        label: this._txt(r.label, this._t('deploy.region.fallback', '控制区') + ' ' + (i + 1)),
        x, z, w, d,
        owner: this._txt(r.owner, 'neutral'),
        safe: !!r.safe,
        hostile: !!r.hostile,
        captured: !!r.captured,
        color: this._txt(r.color, r.hostile ? '#ff6a6a' : (r.safe ? '#5fd4ff' : '#d8c98a')),
      });
    }
    return out;
  }

  _normalizeZones(rawIn) {
    const list = Array.isArray(rawIn) ? rawIn : [];
    const out = [];
    for (let i = 0; i < list.length; i++) {
      const z = list[i];
      if (!z || typeof z !== 'object') continue;
      const x = numOrNull(z.x);
      const zz = numOrNull(z.z);
      if (x === null || zz === null) continue;
      out.push({
        id: this._txt(z.id, 'zone-' + (i + 1)),
        label: this._txt(z.label, this._t('deploy.zone.fallback', '插入区') + ' ' + (i + 1)),
        x,
        z: zz,
        r: Math.max(4, numOr(z.r, 10)),
      });
    }
    return out;
  }

  _normalizeObjectives(rawIn) {
    const list = Array.isArray(rawIn) ? rawIn : [];
    const out = [];
    for (let i = 0; i < list.length; i++) {
      const o = list[i];
      if (!o || typeof o !== 'object') continue;
      const x = numOrNull(o.x);
      const z = numOrNull(o.z);
      if (x === null || z === null) continue;
      out.push({
        id: this._txt(o.id, 'objective-' + (i + 1)),
        label: this._txt(o.label, this._t('deploy.objective.fallback', '目标点') + ' ' + (i + 1)),
        x,
        z,
        kind: this._txt(o.kind, 'objective'),
        captured: !!o.captured,
        radius: numOrNull(o.radius),
        hold: numOrNull(o.hold),
        reward: numOrNull(o.reward),
      });
    }
    return out;
  }

  _normalizeIntel(rawIn) {
    const list = Array.isArray(rawIn) ? rawIn : [];
    const out = [];
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (!e || typeof e !== 'object') continue;
      const x = numOrNull(e.x);
      const z = numOrNull(e.z);
      if (x === null || z === null) continue;
      out.push({
        x,
        z,
        label: this._txt(e.label, this._t('deploy.intel.fallback', '敌情') + ' ' + (i + 1)),
        strength: Math.max(0, Math.round(numOr(e.strength, 1))),
      });
    }
    return out;
  }

  _isBlocking(o) {
    if (!o || o.w <= 0 || o.d <= 0) return false;
    if (PASSABLE_TYPES[o.type] === true) return false;
    if (o.yMax < 0.8) return false;       // 台阶 / 路缘可以踩过去
    if (o.yMin > 1.35) return false;      // 头顶雨棚/高架不挡人
    return true;
  }

  /* ------------------------------------------------------------
     初始站位 / 阵型
     ------------------------------------------------------------ */

  _initSpawn(plan) {
    const p = plan && plan.spawn && typeof plan.spawn === 'object' ? plan.spawn : null;
    const zones = this._zones;

    let zoneId = p && p.zoneId != null ? String(p.zoneId) : null;
    let zone = zoneId ? this._zoneById(zoneId) : null;
    let x = p ? numOrNull(p.x) : null;
    let z = p ? numOrNull(p.z) : null;
    const hadCoords = x !== null && z !== null;

    if (x === null || z === null) {
      if (zone) {
        x = zone.x;
        z = zone.z;
      } else if (zones.length) {
        zone = zones[0];
        zoneId = zone.id;
        x = zone.x;
        z = zone.z;
      } else if (this._layout.playerSpawn) {
        x = this._layout.playerSpawn.x;
        z = this._layout.playerSpawn.z;
      } else {
        x = 0;
        z = this._layout.size * 0.38;
      }
    }

    if (!zone && zoneId) zone = this._zoneById(zoneId);
    if (!zone && zoneId) zoneId = null;

    // 没有显式 zoneId 时，如果出生点就在某个插入区里，自动认领该区域。
    if (!zoneId && zones.length) {
      const near = this._nearestZone(x, z);
      if (near && Math.hypot(near.x - x, near.z - z) <= near.r * 1.25) {
        zoneId = near.id;
      }
    }

    // 没有存档计划（或计划只有 zoneId 没有坐标）时把出生点从墙体里挪出来；
    // 有完整坐标计划则尊重原坐标，交给确认前的校验。
    if (!p || !hadCoords) {
      const free = this._findFreeSpot(x, z, 0.9);
      x = free.x;
      z = free.z;
    }

    const half = this._layout.size / 2;
    x = clamp(x, -half + 0.8, half - 0.8);
    z = clamp(z, -half + 0.8, half - 0.8);

    this._objectiveId = null;
    if (plan && plan.objectiveId != null) {
      const want = String(plan.objectiveId);
      for (const obj of this._objectives) {
        if (obj.id === want) { this._objectiveId = obj.id; break; }
      }
    }
    if (!this._objectiveId && this._objectives.length) {
      this._objectiveId = this._objectives[0].id;
    }

    const formId = plan && plan.formation != null ? String(plan.formation) : '';
    this._formation = hasOwn(FORMATION_BY_ID, formId) ? formId : 'wedge';

    let angle = p ? numOrNull(p.angle) : null;
    if (angle === null) angle = this._angleToObjective(x, z);

    this._spawn = { x, z, angle, zoneId };
  }

  _initAllies(plan) {
    const planAllies = plan && Array.isArray(plan.allies) ? plan.allies : [];
    const byId = Object.create(null);
    for (const item of planAllies) {
      if (!item || typeof item !== 'object') continue;
      if (item.id == null) continue;
      const key = String(item.id);
      if (!hasOwn(byId, key)) byId[key] = item;
    }

    const form = FORMATION_BY_ID[this._formation] || FORMATION_BY_ID.wedge;
    const unit = clamp(this._layout.size * 0.06, 7, 32);

    this._allies = this._roster.map((r, i) => {
      let p = byId[r.id] || null;
      if (!p && planAllies[i] && typeof planAllies[i] === 'object' && String(planAllies[i].id) === r.id) {
        p = planAllies[i];
      }

      const role = (p && this._roleId(p.role)) || this._roleId(r.role) || DEFAULT_ROLE_IDS[i % DEFAULT_ROLE_IDS.length];
      let tactic = (p && this._tacticId(p.tactic)) || '';
      if (!tactic) tactic = this._defaultTactic(role);

      let x = p ? numOrNull(p.x) : null;
      let z = p ? numOrNull(p.z) : null;

      if (x === null || z === null) {
        const off = form.offsets[i % form.offsets.length];
        const pos = this._offsetPoint(this._spawn.x, this._spawn.z, this._spawn.angle, off[0] * unit, off[1] * unit);
        const free = this._findFreeSpot(pos.x, pos.z, 0.75);
        x = free.x;
        z = free.z;
      } else {
        // 存档坐标也要落在可绘制范围内，避免出现“看不见的队员”。
        const half = this._layout.size / 2;
        x = clamp(x, -half + 0.35, half - 0.35);
        z = clamp(z, -half + 0.35, half - 0.35);
      }

      return {
        key: r.key,
        id: r.id,
        name: r.name,
        x,
        z,
        role,
        tactic,
      };
    });
  }

  _offsetPoint(baseX, baseZ, angle, lat, fwd) {
    const fx = Math.sin(angle);
    const fz = -Math.cos(angle);
    const rx = Math.cos(angle);
    const rz = Math.sin(angle);
    return {
      x: baseX + rx * lat + fx * fwd,
      z: baseZ + rz * lat + fz * fwd,
    };
  }

  _angleToObjective(fromX, fromZ) {
    const obj = this._selectedObjective();
    if (!obj) return 0;
    return Math.atan2(obj.x - fromX, -(obj.z - fromZ));
  }

  _roleId(raw) {
    if (raw == null) return '';
    const s = String(raw).trim();
    if (hasOwn(ROLE_BY_ID, s)) return s;
    const lower = s.toLowerCase();
    if (hasOwn(ROLE_BY_ID, lower)) return lower;
    if (hasOwn(ROLE_ALIAS, s)) return ROLE_ALIAS[s];
    if (hasOwn(ROLE_ALIAS, lower)) return ROLE_ALIAS[lower];
    return '';
  }

  _tacticId(raw) {
    if (raw == null) return '';
    const s = String(raw).trim();
    if (hasOwn(TACTIC_BY_ID, s)) return s;
    if (hasOwn(TACTIC_ALIAS, s)) return TACTIC_ALIAS[s];
    return '';
  }

  _defaultTactic(role) {
    if (role === 'shield') return 'hold';
    if (role === 'sniper') return 'suppress';
    if (role === 'recon') return 'flank';
    if (role === 'support') return 'follow';
    return 'follow';
  }

  _applyFormation(id) {
    const form = hasOwn(FORMATION_BY_ID, id) ? FORMATION_BY_ID[id] : FORMATION_BY_ID.wedge;
    this._formation = form.id;
    const unit = clamp(this._layout.size * 0.06, 7, 32);

    for (let i = 0; i < this._allies.length; i++) {
      const ally = this._allies[i];
      const off = form.offsets[i % form.offsets.length];
      const pos = this._offsetPoint(this._spawn.x, this._spawn.z, this._spawn.angle, off[0] * unit, off[1] * unit);
      const free = this._findFreeSpot(pos.x, pos.z, 0.75);
      ally.x = free.x;
      ally.z = free.z;
    }

    this._notice = null;
    this._refreshBad();
    this._renderSide();
    this._scheduleDraw();
  }

  _selectZone(zoneId) {
    const zone = this._zoneById(zoneId);
    if (!zone) return;

    // 插入区中心也可能压在建筑/墙上（地图改版后的旧坐标），
    // 先找一个最近的空地作为真正的出生点，区域 id 仍然保留。
    const target = this._findFreeSpot(zone.x, zone.z, 0.9);
    const dx = target.x - this._spawn.x;
    const dz = target.z - this._spawn.z;
    this._spawn.x = target.x;
    this._spawn.z = target.z;
    this._spawn.zoneId = zone.id;
    if (this._objectiveId) {
      this._spawn.angle = this._angleToObjective(target.x, target.z);
    }

    // 插入区改变时把整队平移过去，保留相对站位。
    for (const ally of this._allies) {
      const free = this._findFreeSpot(ally.x + dx, ally.z + dz, 0.75);
      ally.x = free.x;
      ally.z = free.z;
    }

    this._notice = null;
    this._refreshBad();
    this._renderHeader();
    this._renderSide();
    this._scheduleDraw();
  }

  _selectObjective(id) {
    if (id == null || id === '') {
      this._objectiveId = null;
    } else {
      const obj = this._objectiveById(String(id));
      if (!obj) return;
      this._objectiveId = obj.id;
      this._spawn.angle = this._angleToObjective(this._spawn.x, this._spawn.z);
    }
    this._notice = null;
    this._refreshBad();
    this._renderSide();
    this._scheduleDraw();
  }

  _selectMember(key, rerender) {
    if (!this._allyByKey(key)) return;
    const changed = this._activeKey !== key;
    this._activeKey = key;
    if (rerender !== false && changed) this._renderSide();
    if (changed) this._scheduleDraw();
  }

  _setRole(key, role) {
    const ally = this._allyByKey(key);
    if (!ally || !hasOwn(ROLE_BY_ID, role)) return;
    ally.role = role;
    this._activeKey = key;
    this._renderSide();
    this._scheduleDraw();
  }

  _setTactic(key, tactic) {
    const ally = this._allyByKey(key);
    if (!ally || !hasOwn(TACTIC_BY_ID, tactic)) return;
    ally.tactic = tactic;
    this._activeKey = key;
    this._renderSide();
    this._scheduleDraw();
  }

  _refreshBad() {
    const bad = new Set();
    for (const ally of this._allies) {
      if (this._blocked(ally.x, ally.z, 0.75)) bad.add(ally.key);
    }
    this._bad = bad;
    this._spawnBad = this._blocked(this._spawn.x, this._spawn.z, 0.9);
    return bad;
  }

  /* ------------------------------------------------------------
     校验 / 确认
     ------------------------------------------------------------ */

  _blocked(x, z, radius) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return 'bounds';
    const half = this._layout.size / 2;
    const r = radius == null ? 0.7 : radius;
    if (x < -half + 0.35 || x > half - 0.35 || z < -half + 0.35 || z > half - 0.35) {
      return 'bounds';
    }
    for (let i = 0; i < this._solid.length; i++) {
      const o = this._solid[i];
      const hw = o.w / 2 + r;
      const hd = o.d / 2 + r;
      if (x >= o.x - hw && x <= o.x + hw && z >= o.z - hd && z <= o.z + hd) {
        return o.type || 'obstacle';
      }
    }
    return null;
  }

  _reasonText(reason) {
    if (reason === 'bounds') return this._t('deploy.err.bounds', '超出地图边界');
    const name = this._t('deploy.obstacle.' + reason, obstacleLabel(reason));
    return this._tParams('deploy.err.inside', { type: name }, '卡在' + name + '内');
  }

  _validate() {
    const errors = [];
    const bad = new Set();

    const sp = this._blocked(this._spawn.x, this._spawn.z, 0.9);
    if (sp) {
      errors.push(this._t('deploy.err.spawn', '出生点') + '：' + this._reasonText(sp));
    }

    for (const ally of this._allies) {
      const b = this._blocked(ally.x, ally.z, 0.75);
      if (b) {
        bad.add(ally.key);
        errors.push(this._txt(ally.name, this._t('deploy.memberFallback', '队员')) + '：' + this._reasonText(b));
      }
    }

    return { ok: errors.length === 0, errors, bad };
  }

  _invalidText(result) {
    let text = this._t('deploy.invalid', '站位校验未通过');
    const parts = [];
    for (let i = 0; i < result.errors.length && i < 2; i++) parts.push(result.errors[i]);
    if (parts.length) text += '：' + parts.join('；');
    if (result.errors.length > 2) {
      text += '；' + this._tParams('deploy.moreErrors', { n: result.errors.length - 2 }, '另有 ' + (result.errors.length - 2) + ' 处');
    }
    text += '。' + this._t('deploy.invalidTip', '把标红的队员拖到道路或空地上再确认。');
    return text;
  }

  _confirm() {
    const v = this._validate();
    if (!v.ok) {
      this._bad = v.bad;
      this._spawnBad = this._blocked(this._spawn.x, this._spawn.z, 0.9);
      this._notice = { kind: 'error', text: this._invalidText(v) };
      this._renderSide();
      this._showToast(this._notice.text);
      this._scheduleDraw();
      return;
    }

    const plan = this._makePlan();
    const cb = this._callbacks ? this._callbacks.onConfirm : null;

    // 确认不是“取消”，不触发 onClose。
    this._teardown(false);

    if (typeof cb === 'function') {
      try { cb(plan); } catch (err) {
        if (window.console && console.error) console.error('[DeploymentBoard] onConfirm error', err);
      }
    }
  }

  _makePlan() {
    const spawn = {
      x: roundTo(this._spawn.x, 1),
      z: roundTo(this._spawn.z, 1),
      angle: roundTo(this._spawn.angle, 4),
      zoneId: this._spawn.zoneId || null,
    };
    const allies = this._allies.map((a) => ({
      id: a.id,
      x: roundTo(a.x, 1),
      z: roundTo(a.z, 1),
      role: a.role,
      tactic: a.tactic,
    }));
    return {
      spawn,
      allies,
      objectiveId: this._objectiveId || null,
      formation: this._formation,
    };
  }

  /* ------------------------------------------------------------
     地形研判（按障碍密度给定性描述）
     ------------------------------------------------------------ */

  _analyzeTerrain() {
    const size = this._layout.size;
    const half = size / 2;
    const n = 28;
    let blocked = 0;
    let total = 0;

    for (let i = 0; i < n; i++) {
      const z = -half + (i + 0.5) * (size / n);
      for (let j = 0; j < n; j++) {
        const x = -half + (j + 0.5) * (size / n);
        total++;
        if (this._blocked(x, z, 0)) blocked++;
      }
    }

    const density = total ? blocked / total : 0;
    let kind = 'open';
    if (density >= 0.3) kind = 'dense';
    else if (density >= 0.15) kind = 'street';

    return {
      kind,
      density,
      corridor: this._hasCorridor(),
      buildings: this._obstacles.filter((o) => o.type === 'building').length,
      obstacles: this._solid.length,
    };
  }

  _hasCorridor() {
    const size = this._layout.size;
    const half = size / 2;
    const n = 36;
    const cell = size / n;
    const grid = [];

    for (let i = 0; i < n; i++) {
      const row = [];
      const z = -half + (i + 0.5) * cell;
      for (let j = 0; j < n; j++) {
        const x = -half + (j + 0.5) * cell;
        row.push(this._blocked(x, z, 0) ? 1 : 0);
      }
      grid.push(row);
    }

    const narrow = (len, before, after) => len > 0 && len * cell <= 14 && before === 1 && after === 1;
    let count = 0;

    for (let i = 0; i < n; i++) {
      let run = 0;
      for (let j = 0; j <= n; j++) {
        const passable = j < n && grid[i][j] === 0;
        if (passable) {
          run++;
        } else if (run > 0) {
          const before = j - run - 1 < 0 ? 1 : grid[i][j - run - 1];
          const after = j >= n ? 1 : grid[i][j];
          if (narrow(run, before, after)) count++;
          run = 0;
        }
      }
    }

    for (let j = 0; j < n; j++) {
      let run = 0;
      for (let i = 0; i <= n; i++) {
        const passable = i < n && grid[i][j] === 0;
        if (passable) {
          run++;
        } else if (run > 0) {
          const before = i - run - 1 < 0 ? 1 : grid[i - run - 1][j];
          const after = i >= n ? 1 : grid[i][j];
          if (narrow(run, before, after)) count++;
          run = 0;
        }
      }
    }

    return count >= 8;
  }

  _terrainTitle() {
    if (!this._terrain) return this._t('deploy.terrain.open', '开阔地');
    if (this._terrain.kind === 'dense') return this._t('deploy.terrain.dense', '建筑密集');
    if (this._terrain.kind === 'street') return this._t('deploy.terrain.street', '街区交错');
    return this._t('deploy.terrain.open', '开阔地');
  }

  _terrainDesc() {
    let desc = '';
    if (!this._terrain) return desc;
    if (this._terrain.kind === 'dense') {
      desc = this._t('deploy.terrain.desc.dense', '楼体与低墙交错，推进时贴墙走，先清窗口与天台。');
    } else if (this._terrain.kind === 'street') {
      desc = this._t('deploy.terrain.desc.street', '掩体与射界交替，适合分翼压进，留一人看后路。');
    } else {
      desc = this._t('deploy.terrain.desc.open', '视野长、硬掩体少，尽量拉烟或沿低墙推进。');
    }
    if (this._terrain.corridor) {
      desc += ' ' + this._t('deploy.terrain.corridor', '图中存在狭窄走廊，别从正面硬进。');
    }
    return desc;
  }

  /* ------------------------------------------------------------
     侧栏渲染
     ------------------------------------------------------------ */

  _renderSide() {
    const side = this._els.side;
    if (!side) return;
    const top = side.scrollTop;

    const html = [
      this._noticeHTML(),
      this._sideMapHTML(),
      this._sideTeamHTML(),
      this._sideObjectiveHTML(),
      this._sideFormHTML(),
    ].join('');

    side.innerHTML = html;
    side.scrollTop = top;
  }

  _noticeHTML() {
    if (!this._notice) return '';
    return '<div class="dp-notice" role="alert"><strong>'
      + esc(this._t('deploy.notice.title', '站位校验'))
      + '</strong> ' + esc(this._notice.text) + '</div>';
  }

  _sideMapHTML() {
    const size = Math.round(this._layout.size);
    const zone = this._selectedZone();
    let zoneLine;
    if (zone) {
      zoneLine = this._t('deploy.zone.current', '当前插入区') + '：' + zone.label;
    } else if (this._zones.length) {
      zoneLine = this._t('deploy.zone.manual', '手动插入点');
    } else {
      zoneLine = this._t('deploy.zone.none', '未提供插入区');
    }

    const terrain = this._terrain || { density: 0, buildings: 0, obstacles: this._solid.length, corridor: false };
    const coverage = this._tParams(
      'deploy.terrain.coverage',
      { p: Math.round(terrain.density * 100) },
      '建筑占图 ' + Math.round(terrain.density * 100) + '%'
    );

    let zonesHtml = '';
    if (this._zones.length) {
      const btns = this._zones.map((z) => {
        const on = zone && z.id === zone.id;
        return '<button type="button" class="dp-zone-btn' + (on ? ' on' : '') + '"'
          + ' data-dp-zone="' + esc(z.id) + '"'
          + ' aria-pressed="' + (on ? 'true' : 'false') + '">'
          + esc(z.label) + '</button>';
      }).join('');
      zonesHtml = '<div class="dp-zone-list">' + btns + '</div>';
    } else {
      zonesHtml = '<div class="dp-empty" style="margin-top:8px">'
        + esc(this._t('deploy.zone.noneHint', '这张图没有预设插入区，可以直接拖动出生点。')) + '</div>';
    }

    const chips = [];
    chips.push('<span class="dp-chip">' + esc(this._tParams('deploy.chip.buildings', { n: terrain.buildings }, terrain.buildings + ' 栋建筑')) + '</span>');
    chips.push('<span class="dp-chip">' + esc(this._tParams('deploy.chip.obstacles', { n: terrain.obstacles }, terrain.obstacles + ' 处障碍')) + '</span>');
    chips.push('<span class="dp-chip">' + esc(this._tParams('deploy.chip.intel', { n: this._enemyIntel.length }, this._enemyIntel.length + ' 处敌情')) + '</span>');
    if (terrain.corridor) {
      chips.push('<span class="dp-chip">' + esc(this._t('deploy.chip.corridor', '狭窄走廊')) + '</span>');
    }

    const regionLegend = (this._regions || []).length
      ? '<div style="margin-top:8px;display:flex;flex-direction:column;gap:3px">'
        + this._regions.map((r) => '<div style="display:flex;align-items:center;gap:6px;font-size:9px;color:#b9b39f;line-height:1.5">'
          + '<i style="width:8px;height:8px;border-radius:2px;flex:0 0 auto;background:' + esc(r.color) + ';opacity:.85"></i>'
          + '<span>' + esc(r.label) + ' · ' + esc(r.safe ? '安全区' : (r.hostile ? '敌方控制' : '中立')) + '</span></div>').join('')
        + '</div>'
      : '';
    return '<section class="dp-sec">'
      + '<div class="dp-sec-head"><h3>' + esc(this._t('deploy.section.map', '地图 / 插入区域')) + '</h3><span>' + size + ' × ' + size + ' m</span></div>'
      + '<div class="dp-mapcard">'
      + '<div class="dp-mapname">' + esc(this._layout.name) + '</div>'
      + '<div class="dp-mapmeta">' + esc(zoneLine) + '</div>'
      + zonesHtml
      + regionLegend
      + '<div class="dp-terrain">'
      + '<div class="dp-terrain-head"><span class="dp-terrain-title">' + esc(this._terrainTitle()) + '</span><span class="dp-terrain-density">' + esc(coverage) + '</span></div>'
      + '<p class="dp-terrain-p">' + esc(this._terrainDesc()) + '</p>'
      + '<div class="dp-chips">' + chips.join('') + '</div>'
      + '</div>'
      + '</div>'
      + '</section>';
  }

  _sideTeamHTML() {
    const n = this._allies.length;
    let html = '<section class="dp-sec">'
      + '<div class="dp-sec-head"><h3>' + esc(this._t('deploy.section.team', '编队')) + '</h3><span>' + n + ' / 4</span></div>';

    if (!n) {
      html += '<div class="dp-empty">' + esc(this._t('deploy.team.empty', '当前没有编队成员，将单人出战。')) + '</div></section>';
      return html;
    }

    for (let i = 0; i < n; i++) {
      const ally = this._allies[i];
      const roster = this._roster[i] || {};
      const role = ROLE_BY_ID[ally.role] || ROLE_BY_ID.assault;
      const roleLabel = this._t(role.key, role.label);
      const active = ally.key === this._activeKey;
      const bad = !!this._blocked(ally.x, ally.z, 0.75);
      const weapon = this._weaponLabel(roster);
      const gear = this._gearValue(roster);

      let roleBtns = '';
      for (const r of DEPLOY_ROLES) {
        const on = ally.role === r.id;
        roleBtns += '<button type="button" class="dp-choice' + (on ? ' on' : '') + '"'
          + ' data-dp-member="' + esc(ally.key) + '" data-dp-role="' + r.id + '"'
          + ' aria-pressed="' + (on ? 'true' : 'false') + '">'
          + '<span class="dp-choice-glyph" style="color:' + r.color + '">' + esc(r.glyph) + '</span>'
          + esc(this._t(r.key, r.label)) + '</button>';
      }

      let tacticBtns = '';
      for (const t of TACTICS) {
        const on = ally.tactic === t.id;
        tacticBtns += '<button type="button" class="dp-choice' + (on ? ' on' : '') + '"'
          + ' data-dp-member="' + esc(ally.key) + '" data-dp-tactic="' + t.id + '"'
          + ' aria-pressed="' + (on ? 'true' : 'false') + '">'
          + esc(this._t(t.key, t.label)) + '</button>';
      }

      const gearText = gear === null
        ? this._t('deploy.gear.unknown', '未知')
        : fmtNumber(gear);

      html += '<div class="dp-member' + (active ? ' on' : '') + (bad ? ' bad' : '') + '" data-dp-member="' + esc(ally.key) + '">'
        + '<div class="dp-member-head">'
        + '<span class="dp-avatar">' + esc(role.glyph) + '</span>'
        + '<div class="dp-member-id">'
        + '<div class="dp-member-name">' + esc(ally.name)
        + (i === 0 ? '<span class="dp-leader">' + esc(this._t('deploy.team.leader', '队长')) + '</span>' : '')
        + '</div>'
        + '<div class="dp-member-meta">' + esc(roleLabel)
        + '<span class="dp-dot">·</span>' + esc(this._t('deploy.team.weapon', '武器')) + ' · ' + esc(weapon) + '</div>'
        + '<div class="dp-member-meta">' + esc(this._t('deploy.team.gear', '装备估值')) + ' · <span class="dp-gear">' + esc(gearText) + '</span></div>'
        + '</div>'
        + (bad
          ? '<span class="dp-state bad">' + esc(this._t('deploy.state.bad', '位置无效')) + '</span>'
          : '<span class="dp-state ok">' + esc(this._t('deploy.state.ok', '就位')) + '</span>')
        + '</div>'
        + '<div class="dp-group-label">' + esc(this._t('deploy.team.role', '定位角色')) + '</div>'
        + '<div class="dp-choice-row">' + roleBtns + '</div>'
        + '<div class="dp-group-label">' + esc(this._t('deploy.team.tactic', '战术意图')) + '</div>'
        + '<div class="dp-choice-row">' + tacticBtns + '</div>'
        + '</div>';
    }

    return html + '</section>';
  }

  _sideObjectiveHTML() {
    let html = '<section class="dp-sec">'
      + '<div class="dp-sec-head"><h3>' + esc(this._t('deploy.section.objective', '行动目标')) + '</h3><span>'
      + (this._objectiveId ? '1' : '0') + ' / ' + this._objectives.length + '</span></div>';

    if (!this._objectives.length) {
      html += '<div class="dp-empty">' + esc(this._t('deploy.objective.empty', '本次没有指定目标点。')) + '</div></section>';
      return html;
    }

    html += '<div class="dp-obj-list">';
    for (const obj of this._objectives) {
      const on = obj.id === this._objectiveId;
      const dist = Math.hypot(obj.x - this._spawn.x, obj.z - this._spawn.z);
      const kind = this._objectiveKind(obj.kind);
      const objName = obj.captured ? ('已占领 · ' + obj.label) : obj.label;
      html += '<button type="button" class="dp-obj' + (on ? ' on' : '') + '" data-dp-objective="' + esc(obj.id) + '"'
        + ' aria-pressed="' + (on ? 'true' : 'false') + '">'
        + '<span class="dp-obj-name">' + esc(objName) + '</span>'
        + '<span class="dp-obj-meta">' + esc(kind) + ' · ' + Math.round(dist) + ' m</span>'
        + '</button>';
    }
    const selected = this._selectedObjective();
    if (selected) {
      const exit = this._nearestExit(selected);
      const details = [];
      if (selected.captured) details.push('已控制 · 附近已转为安全区，后续出战保留。');
      else if (selected.radius > 0 && selected.hold > 0) {
        details.push('在半径 ' + selected.radius + ' m 内停留 ' + selected.hold + ' 秒，首次占领 +' + selected.reward + ' cp。');
        details.push('附近有敌人时进度回退，离圈清零。占领后附近转为安全区。');
      }
      if (exit) details.push('最近撤离点直线距离 ' + Math.round(exit.distance) + ' m。虚线仅供参考，未绕开障碍。');
      if (details.length) html += '<div style="margin:8px 0;color:#c7d6bf;font-size:12px;line-height:1.6">' + details.map(esc).join('<br>') + '</div>';
    }
    const noneOn = !this._objectiveId;
    html += '<button type="button" class="dp-obj' + (noneOn ? ' on' : '') + '" data-dp-objective=""'
      + ' aria-pressed="' + (noneOn ? 'true' : 'false') + '">'
      + '<span class="dp-obj-name">' + esc(this._t('deploy.objective.none', '暂不指定目标')) + '</span>'
      + '<span class="dp-obj-meta">—</span>'
      + '</button>';
    html += '</div></section>';
    return html;
  }

  _sideFormHTML() {
    let btns = '';
    for (const form of FORMATIONS) {
      const on = form.id === this._formation;
      btns += '<button type="button" class="dp-form' + (on ? ' on' : '') + '" data-dp-formation="' + form.id + '"'
        + ' aria-pressed="' + (on ? 'true' : 'false') + '">'
        + '<b>' + esc(this._t(form.key, form.label)) + '</b>'
        + '<span>' + esc(this._t(form.key + '.desc', form.desc)) + '</span>'
        + '</button>';
    }

    return '<section class="dp-sec">'
      + '<div class="dp-sec-head"><h3>' + esc(this._t('deploy.section.formation', '阵型模板')) + '</h3><span>'
      + esc(this._t('deploy.formation.tag', '一键摆位')) + '</span></div>'
      + '<div class="dp-form-grid">' + btns + '</div>'
      + '<p class="dp-form-note">' + esc(this._t('deploy.formation.note', '模板只摆一次位，摆完仍可继续拖动队员。')) + '</p>'
      + '</section>';
  }

  _renderHeader() {
    if (!this._binds.map) return;
    this._binds.map.textContent = this._layout.name;
    const zone = this._selectedZone();
    if (this._binds.zone) {
      if (zone) this._binds.zone.textContent = zone.label;
      else if (this._zones.length) this._binds.zone.textContent = this._t('deploy.zone.manual', '手动插入点');
      else this._binds.zone.textContent = this._t('deploy.zone.none', '未提供插入区');
    }
  }

  _applyStaticText() {
    const b = this._binds;
    if (b.kicker) b.kicker.textContent = this._t('deploy.kicker', 'ASAKA · DEPLOYMENT');
    if (b.title) b.title.textContent = this._t('deploy.title', '出战准备');
    if (b.titleEn) b.titleEn.textContent = this._t('deploy.titleEn', 'TACTICAL BOARD');
    if (b.close) b.close.textContent = this._t('deploy.close', '关闭');
    if (b.badge) b.badge.textContent = this._t('deploy.badge', '北向上 · 战术地图');
    if (b.hint) b.hint.textContent = this._t('deploy.hint', '拖动队员标记规划站位 · 拖动空白平移 · 滚轮或双指缩放');
    if (b.fit) b.fit.textContent = this._t('deploy.zoom.fit', '适配');
    if (this._els.cancel) this._els.cancel.textContent = this._t('deploy.cancel', '取消');
    if (this._els.confirm) this._els.confirm.textContent = this._t('deploy.confirm', '确认出战');
    if (this._els.close) this._els.close.setAttribute('aria-label', this._t('deploy.close', '关闭'));
    if (this._root) this._root.setAttribute('aria-label', this._t('deploy.dialog', '出战准备战术规划板'));
    if (this._els.canvas) this._els.canvas.setAttribute('aria-label', this._t('deploy.canvas', '战术地图，拖动队员标记规划站位'));
    if (this._els.side) this._els.side.setAttribute('aria-label', this._t('deploy.side', '出战信息'));

    const zoomLabels = {
      out: this._t('deploy.zoom.out', '缩小'),
      in: this._t('deploy.zoom.in', '放大'),
      fit: this._t('deploy.zoom.fit', '适配'),
    };
    if (this._root) {
      this._root.querySelectorAll('[data-dp-zoom]').forEach((btn) => {
        const mode = btn.getAttribute('data-dp-zoom');
        btn.setAttribute('title', zoomLabels[mode] || mode);
        btn.setAttribute('aria-label', this._t('deploy.zoom.' + mode + '.aria', zoomLabels[mode] || mode));
      });
    }
  }

  /* ------------------------------------------------------------
     侧栏交互（事件委托）
     ------------------------------------------------------------ */

  _onSideClick(ev) {
    if (!this._isOpen) return;
    const target = ev.target;
    if (!target || !target.closest) return;

    const roleBtn = target.closest('[data-dp-role]');
    if (roleBtn) {
      this._setRole(roleBtn.getAttribute('data-dp-member'), roleBtn.getAttribute('data-dp-role'));
      return;
    }

    const tacticBtn = target.closest('[data-dp-tactic]');
    if (tacticBtn) {
      this._setTactic(tacticBtn.getAttribute('data-dp-member'), tacticBtn.getAttribute('data-dp-tactic'));
      return;
    }

    const zoneBtn = target.closest('[data-dp-zone]');
    if (zoneBtn) {
      this._selectZone(zoneBtn.getAttribute('data-dp-zone'));
      return;
    }

    const objBtn = target.closest('[data-dp-objective]');
    if (objBtn) {
      this._selectObjective(objBtn.hasAttribute('data-dp-objective') ? objBtn.getAttribute('data-dp-objective') : '');
      return;
    }

    const formBtn = target.closest('[data-dp-formation]');
    if (formBtn) {
      this._applyFormation(formBtn.getAttribute('data-dp-formation'));
      return;
    }

    const card = target.closest('[data-dp-member]');
    if (card) {
      this._selectMember(card.getAttribute('data-dp-member'), true);
    }
  }

  /* ------------------------------------------------------------
     指针 / 滚轮 / 缩放
     ------------------------------------------------------------ */

  _canvasPoint(ev) {
    const rect = this._els.canvas.getBoundingClientRect();
    return { x: ev.clientX - rect.left, y: ev.clientY - rect.top };
  }

  _scale() {
    return this._view.base * this._view.zoom;
  }

  _screenOf(x, z) {
    const s = this._scale();
    return {
      x: this._cw / 2 + this._view.panX + x * s,
      y: this._ch / 2 + this._view.panY + z * s,
    };
  }

  _worldOf(sx, sy) {
    const s = this._scale();
    return {
      x: (sx - this._cw / 2 - this._view.panX) / s,
      z: (sy - this._ch / 2 - this._view.panY) / s,
    };
  }

  _fitScale(w, h) {
    return Math.max(0.02, Math.min((w - 20) / this._layout.size, (h - 20) / this._layout.size));
  }

  _clampPan() {
    const halfMap = this._scale() * this._layout.size / 2;
    const limX = Math.max(24, halfMap - this._cw / 2 + 48);
    const limY = Math.max(24, halfMap - this._ch / 2 + 48);
    this._view.panX = clamp(this._view.panX, -limX, limX);
    this._view.panY = clamp(this._view.panY, -limY, limY);
  }

  _fitView() {
    this._view.zoom = 1;
    this._view.panX = 0;
    this._view.panY = 0;
    this._clampPan();
    this._scheduleDraw();
  }

  _zoomAt(factor, px, py) {
    if (!Number.isFinite(factor) || factor <= 0) return;
    const before = this._worldOf(px, py);
    const next = clamp(this._view.zoom * factor, MIN_ZOOM, MAX_ZOOM);
    if (Math.abs(next - this._view.zoom) < 0.0001) return;
    this._view.zoom = next;
    const s = this._scale();
    this._view.panX = px - this._cw / 2 - before.x * s;
    this._view.panY = py - this._ch / 2 - before.z * s;
    this._clampPan();
    this._scheduleDraw();
  }

  _onWheel(ev) {
    if (!this._isOpen) return;
    ev.preventDefault();
    const pt = this._canvasPoint(ev);
    let delta = ev.deltaY;
    if (ev.deltaMode === 1) delta *= 16;
    else if (ev.deltaMode === 2) delta *= this._ch;
    let factor = Math.exp(-delta * 0.0012);
    factor = clamp(factor, 0.5, 2);
    this._zoomAt(factor, pt.x, pt.y);
  }

  _hitTest(sx, sy) {
    let best = null;
    let bestDist = 1e9;

    const allyR = this._cw < 540 ? 18 : 20;
    for (const ally of this._allies) {
      const p = this._screenOf(ally.x, ally.z);
      const d = Math.hypot(p.x - sx, p.y - sy);
      if (d <= allyR && d < bestDist) {
        best = { kind: 'ally', ally };
        bestDist = d;
      }
    }
    if (best) return best;

    const sp = this._screenOf(this._spawn.x, this._spawn.z);
    if (Math.hypot(sp.x - sx, sp.y - sy) <= 20) {
      return { kind: 'spawn' };
    }

    for (const zone of this._zones) {
      const p = this._screenOf(zone.x, zone.z);
      const r = Math.max(18, zone.r * this._scale() + 4);
      if (Math.hypot(p.x - sx, p.y - sy) <= r) {
        return { kind: 'zone', zone };
      }
    }

    for (const obj of this._objectives) {
      const p = this._screenOf(obj.x, obj.z);
      if (Math.hypot(p.x - sx, p.y - sy) <= 16) {
        return { kind: 'objective', objective: obj };
      }
    }

    return null;
  }

  _beginPinch() {
    const pts = Array.from(this._ptrs.values());
    if (pts.length < 2) return;
    const p1 = pts[0];
    const p2 = pts[1];
    const mid = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 };
    this._pinch = {
      dist: Math.max(1, Math.hypot(p2.x - p1.x, p2.y - p1.y)),
      zoom: this._view.zoom,
      world: this._worldOf(mid.x, mid.y),
    };
    this._drag = null;
  }

  _updatePinch() {
    if (!this._pinch) return;
    const pts = Array.from(this._ptrs.values());
    if (pts.length < 2) return;
    const p1 = pts[0];
    const p2 = pts[1];
    const dist = Math.max(1, Math.hypot(p2.x - p1.x, p2.y - p1.y));
    const mid = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 };
    const zoom = clamp(this._pinch.zoom * (dist / this._pinch.dist), MIN_ZOOM, MAX_ZOOM);
    this._view.zoom = zoom;
    const s = this._scale();
    this._view.panX = mid.x - this._cw / 2 - this._pinch.world.x * s;
    this._view.panY = mid.y - this._ch / 2 - this._pinch.world.z * s;
    this._clampPan();
    this._scheduleDraw();
  }

  _onPointerDown(ev) {
    if (!this._isOpen) return;
    if (ev.pointerType === 'mouse' && ev.button !== 0) return;
    if (!this._cw || !this._ch) return;

    const pt = this._canvasPoint(ev);
    this._ptrs.set(ev.pointerId, { x: pt.x, y: pt.y });

    try { this._els.canvas.setPointerCapture(ev.pointerId); } catch (err) { /* ignore */ }

    if (this._ptrs.size >= 2) {
      this._beginPinch();
      ev.preventDefault();
      return;
    }

    const hit = this._hitTest(pt.x, pt.y);
    let mode = 'pan';
    if (hit && hit.kind === 'ally') mode = 'ally';
    else if (hit && hit.kind === 'spawn') mode = 'spawn';

    const originAllies = [];
    if (mode === 'spawn') {
      for (const ally of this._allies) originAllies.push({ key: ally.key, x: ally.x, z: ally.z });
    }

    this._drag = {
      mode,
      pointerId: ev.pointerId,
      startX: pt.x,
      startY: pt.y,
      startPanX: this._view.panX,
      startPanY: this._view.panY,
      moved: false,
      tap: hit && (hit.kind === 'zone' || hit.kind === 'objective') ? hit : null,
      ally: hit && hit.kind === 'ally' ? hit.ally : null,
      originSpawnX: this._spawn.x,
      originSpawnZ: this._spawn.z,
      originAllies,
    };

    if (mode === 'ally' && this._drag.ally) {
      this._selectMember(this._drag.ally.key, true);
    }

    this._els.canvas.style.cursor = mode === 'pan' ? 'grabbing' : 'move';
    ev.preventDefault();
  }

  _onPointerMove(ev) {
    if (!this._isOpen) return;
    const pt = this._canvasPoint(ev);
    if (this._ptrs.has(ev.pointerId)) {
      this._ptrs.set(ev.pointerId, { x: pt.x, y: pt.y });
    }

    if (this._pinch && this._ptrs.size >= 2) {
      this._updatePinch();
      ev.preventDefault();
      return;
    }

    const d = this._drag;
    if (!d || d.pointerId !== ev.pointerId) {
      if (ev.pointerType === 'mouse' && !this._ptrs.size) {
        const hover = this._hitTest(pt.x, pt.y);
        this._els.canvas.style.cursor = hover
          ? ((hover.kind === 'ally' || hover.kind === 'spawn') ? 'move' : 'grab')
          : 'grab';
      }
      return;
    }

    const dx = pt.x - d.startX;
    const dy = pt.y - d.startY;
    if (!d.moved && (Math.abs(dx) + Math.abs(dy) > 3)) d.moved = true;
    if (!d.moved) {
      ev.preventDefault();
      return;
    }

    if (d.mode === 'pan') {
      this._view.panX = d.startPanX + dx;
      this._view.panY = d.startPanY + dy;
      this._clampPan();
      this._scheduleDraw();
    } else if (d.mode === 'ally' && d.ally) {
      const w = this._worldOf(pt.x, pt.y);
      const half = this._layout.size / 2;
      d.ally.x = clamp(w.x, -half + 0.35, half - 0.35);
      d.ally.z = clamp(w.z, -half + 0.35, half - 0.35);
      this._notice = null;
      this._scheduleDraw();
    } else if (d.mode === 'spawn') {
      const w = this._worldOf(pt.x, pt.y);
      const half = this._layout.size / 2;
      const nx = clamp(w.x, -half + 0.8, half - 0.8);
      const nz = clamp(w.z, -half + 0.8, half - 0.8);
      const mx = nx - d.originSpawnX;
      const mz = nz - d.originSpawnZ;

      this._spawn.x = nx;
      this._spawn.z = nz;
      this._spawn.zoneId = null;

      for (const origin of d.originAllies) {
        const ally = this._allyByKey(origin.key);
        if (!ally) continue;
        ally.x = clamp(origin.x + mx, -half + 0.35, half - 0.35);
        ally.z = clamp(origin.z + mz, -half + 0.35, half - 0.35);
      }
      this._notice = null;
      this._scheduleDraw();
    }

    ev.preventDefault();
  }

  _onPointerUp(ev) {
    if (!this._isOpen) {
      this._ptrs.delete(ev.pointerId);
      return;
    }
    try { this._els.canvas.releasePointerCapture(ev.pointerId); } catch (err) { /* ignore */ }
    this._ptrs.delete(ev.pointerId);

    if (this._pinch) {
      if (this._ptrs.size < 2) {
        this._pinch = null;
        if (this._ptrs.size === 1) {
          const leftId = this._ptrs.keys().next().value;
          const left = this._ptrs.get(leftId);
          this._drag = {
            mode: 'pan',
            pointerId: leftId,
            startX: left.x,
            startY: left.y,
            startPanX: this._view.panX,
            startPanY: this._view.panY,
            moved: true,
            tap: null,
            ally: null,
            originAllies: [],
          };
        }
      }
      return;
    }

    const d = this._drag;
    if (!d || d.pointerId !== ev.pointerId) return;
    this._drag = null;
    if (this._els.canvas) this._els.canvas.style.cursor = 'grab';

    if (!d.moved) {
      if (d.tap && d.tap.kind === 'zone') {
        this._selectZone(d.tap.zone.id);
        return;
      }
      if (d.tap && d.tap.kind === 'objective') {
        this._selectObjective(d.tap.objective.id);
        return;
      }
      if (d.mode === 'ally' && d.ally) {
        this._selectMember(d.ally.key, true);
        return;
      }
    }

    if (d.moved) {
      this._refreshBad();
      if (d.mode === 'spawn') this._renderHeader();
      this._renderSide();
      this._scheduleDraw();
    }
  }

  _onPointerCancel(ev) {
    this._ptrs.delete(ev.pointerId);
    if (this._pinch && this._ptrs.size < 2) this._pinch = null;
    if (this._drag && this._drag.pointerId === ev.pointerId) this._drag = null;
    if (this._els.canvas) this._els.canvas.style.cursor = 'grab';
  }

  /* ------------------------------------------------------------
     尺寸 / 按需重绘
     ------------------------------------------------------------ */

  _resize(reset) {
    if (!this._isOpen || !this._els.wrap || !this._els.canvas) return false;
    const w = Math.round(this._els.wrap.clientWidth);
    const h = Math.round(this._els.wrap.clientHeight);
    if (!w || !h) return false;

    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const bw = Math.round(w * dpr);
    const bh = Math.round(h * dpr);
    if (this._els.canvas.width !== bw || this._els.canvas.height !== bh) {
      this._els.canvas.width = bw;
      this._els.canvas.height = bh;
    }

    this._cw = w;
    this._ch = h;
    this._dpr = dpr;
    this._ctx = this._els.canvas.getContext('2d');

    if (reset || !this._view.base) {
      this._view.zoom = 1;
      this._view.panX = 0;
      this._view.panY = 0;
      this._view.base = this._fitScale(w, h);
      this._lastW = w;
      this._lastH = h;
      this._clampPan();
      this._scheduleDraw();
      return true;
    }

    const oldScale = this._view.base * this._view.zoom;
    const centerX = oldScale ? (-this._view.panX) / oldScale : 0;
    const centerZ = oldScale ? (-this._view.panY) / oldScale : 0;

    this._view.base = this._fitScale(w, h);
    const newScale = this._view.base * this._view.zoom;
    this._view.panX = -centerX * newScale;
    this._view.panY = -centerZ * newScale;
    this._lastW = w;
    this._lastH = h;
    this._clampPan();
    this._scheduleDraw();
    return true;
  }

  _scheduleDraw() {
    if (!this._isOpen || this._raf) return;
    this._raf = window.requestAnimationFrame(() => {
      this._raf = 0;
      this._draw();
    });
  }

  _syncHud() {
    const pct = Math.round(this._view.zoom * 100);
    if (this._binds.zoom && pct !== this._lastPct) {
      this._binds.zoom.textContent = pct + '%';
      this._lastPct = pct;
    }
  }

  _showToast(text) {
    if (!this._els.toast) return;
    this._els.toast.textContent = String(text == null ? '' : text);
    this._els.toast.classList.add('on');
    if (this._toastTimer) window.clearTimeout(this._toastTimer);
    this._toastTimer = window.setTimeout(() => {
      if (this._els.toast) this._els.toast.classList.remove('on');
      this._toastTimer = 0;
    }, 4600);
  }

  /* ------------------------------------------------------------
     画布绘制
     ------------------------------------------------------------ */

  _draw() {
    if (!this._isOpen || !this._ctx || !this._cw || !this._ch) return;
    const ctx = this._ctx;
    const w = this._cw;
    const h = this._ch;
    const dpr = this._dpr;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    this._drawBackdrop(ctx, w, h);

    const rect = this._mapRect();
    if (rect.w <= 0 || rect.h <= 0) return;

    ctx.save();
    ctx.beginPath();
    ctx.rect(rect.x, rect.y, rect.w, rect.h);
    ctx.clip();
    this._drawGround(ctx, rect);
    this._drawRoads(ctx, rect);
    this._drawGrid(ctx, rect);
    this._drawRegions(ctx, rect);
    this._drawObstacles(ctx, rect);
    this._drawZones(ctx, rect);
    this._drawObjectivePlan(ctx, rect);
    this._drawExtracts(ctx, rect);
    this._drawObjectives(ctx, rect);
    this._drawEnemies(ctx, rect);
    this._drawSightline(ctx, rect);
    this._drawSpawn(ctx, rect);
    this._drawAllies(ctx, rect);
    ctx.restore();

    this._drawFrame(ctx, rect);
    this._drawCompass(ctx, w, h);
    this._drawScaleBar(ctx, rect);
    this._syncHud();
  }

  _mapRect() {
    const s = this._scale();
    const half = this._layout.size / 2;
    const p = this._screenOf(-half, -half);
    return { x: p.x, y: p.y, w: this._layout.size * s, h: this._layout.size * s, s };
  }

  _drawBackdrop(ctx, w, h) {
    ctx.fillStyle = '#050805';
    ctx.fillRect(0, 0, w, h);

    const g = ctx.createRadialGradient(w * 0.5, h * 0.36, 10, w * 0.5, h * 0.5, Math.max(w, h) * 0.78);
    g.addColorStop(0, 'rgba(54,66,40,.20)');
    g.addColorStop(0.6, 'rgba(19,25,16,.10)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }

  _drawGround(ctx, rect) {
    const g = ctx.createLinearGradient(rect.x, rect.y, rect.x + rect.w, rect.y + rect.h);
    g.addColorStop(0, '#131a12');
    g.addColorStop(0.5, '#181e14');
    g.addColorStop(1, '#10160f');
    ctx.fillStyle = g;
    ctx.fillRect(rect.x, rect.y, rect.w, rect.h);

    // 几条很淡的等高线，让地面不像纯色底板。
    ctx.save();
    ctx.strokeStyle = 'rgba(210,190,140,.035)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 9; i++) {
      const yy = rect.y + rect.h * ((i * 17 + 11) % 100) / 100;
      ctx.beginPath();
      ctx.moveTo(rect.x, yy);
      ctx.bezierCurveTo(
        rect.x + rect.w * 0.3, yy - 7,
        rect.x + rect.w * 0.7, yy + 7,
        rect.x + rect.w, yy
      );
      ctx.stroke();
    }
    ctx.restore();

    const glow = ctx.createRadialGradient(
      rect.x + rect.w * 0.5, rect.y + rect.h * 0.42, rect.w * 0.05,
      rect.x + rect.w * 0.5, rect.y + rect.h * 0.5, rect.w * 0.64
    );
    glow.addColorStop(0, 'rgba(255,217,138,.045)');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
  }

  _drawRoads(ctx, rect) {
    const half = this._layout.size / 2;
    const s = rect.s;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // 中央干道：十字路带
    ctx.strokeStyle = 'rgba(198,176,124,.05)';
    ctx.lineWidth = Math.max(8, 18 * s);
    const n = this._screenOf(0, -half);
    const so = this._screenOf(0, half);
    const w = this._screenOf(-half, 0);
    const e = this._screenOf(half, 0);
    ctx.beginPath();
    ctx.moveTo(n.x, n.y);
    ctx.lineTo(so.x, so.y);
    ctx.moveTo(w.x, w.y);
    ctx.lineTo(e.x, e.y);
    ctx.stroke();

    // 撤离点 → 地图中心的后勤道路（先沿主轴再进中心）
    const extracts = this._layout.extracts;
    if (extracts.length) {
      ctx.strokeStyle = 'rgba(198,176,124,.06)';
      ctx.lineWidth = Math.max(10, 22 * s);
      for (const ex of extracts) {
        const p0 = this._screenOf(ex.x, ex.z);
        const mid = Math.abs(ex.x) >= Math.abs(ex.z) ? { x: ex.x, z: 0 } : { x: 0, z: ex.z };
        const p1 = this._screenOf(mid.x, mid.z);
        const p2 = this._screenOf(0, 0);
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
      }

      ctx.strokeStyle = 'rgba(232,207,154,.16)';
      ctx.lineWidth = 1;
      ctx.setLineDash([7, 9]);
      for (const ex of extracts) {
        const p0 = this._screenOf(ex.x, ex.z);
        const mid = Math.abs(ex.x) >= Math.abs(ex.z) ? { x: ex.x, z: 0 } : { x: 0, z: ex.z };
        const p1 = this._screenOf(mid.x, mid.z);
        const p2 = this._screenOf(0, 0);
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
      }
      ctx.setLineDash([]);
    }

    ctx.restore();
  }

  _drawGrid(ctx, rect) {
    const half = this._layout.size / 2;
    const s = rect.s;
    let step = 20;
    if (step * s < 18) step = 40;
    if (step * s > 64 && 10 * s >= 18) step = 10;

    ctx.save();
    ctx.lineWidth = 1;

    ctx.strokeStyle = 'rgba(210,190,140,.045)';
    ctx.beginPath();
    for (let v = -half; v <= half + 0.001; v += step) {
      const idx = Math.round((v + half) / step);
      if (idx % 4 === 0) continue;
      const px = this._screenOf(v, 0).x;
      ctx.moveTo(px, rect.y);
      ctx.lineTo(px, rect.y + rect.h);
      const py = this._screenOf(0, v).y;
      ctx.moveTo(rect.x, py);
      ctx.lineTo(rect.x + rect.w, py);
    }
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255,217,138,.11)';
    ctx.beginPath();
    for (let v = -half; v <= half + 0.001; v += step) {
      const idx = Math.round((v + half) / step);
      if (idx % 4 !== 0) continue;
      const px = this._screenOf(v, 0).x;
      ctx.moveTo(px, rect.y);
      ctx.lineTo(px, rect.y + rect.h);
      const py = this._screenOf(0, v).y;
      ctx.moveTo(rect.x, py);
      ctx.lineTo(rect.x + rect.w, py);
    }
    ctx.stroke();

    // 中央轴线略亮，便于读方位。
    ctx.strokeStyle = 'rgba(255,217,138,.2)';
    ctx.setLineDash([3, 6]);
    const c0 = this._screenOf(0, -half);
    const c1 = this._screenOf(0, half);
    ctx.beginPath();
    ctx.moveTo(c0.x, c0.y);
    ctx.lineTo(c1.x, c1.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  _makeHatch() {
    if (this._hatch) return this._hatch;
    const c = document.createElement('canvas');
    c.width = 10;
    c.height = 10;
    const g = c.getContext('2d');
    if (!g) return null;
    g.strokeStyle = 'rgba(236,214,160,.15)';
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(-2, 12);
    g.lineTo(12, -2);
    g.moveTo(-2, 7);
    g.lineTo(7, -2);
    g.stroke();
    try {
      this._hatch = this._ctx.createPattern(c, 'repeat');
    } catch (err) {
      this._hatch = null;
    }
    return this._hatch;
  }

  // ★ 区域控制层：玩家控制区/中立区/敌方领区。物资与敌情只在敌对领区里出现，
  //   安全区不会拉出一条横穿全图的追击线。
  _drawRegions(ctx, rect) {
    if (!this._regions || !this._regions.length) return;
    ctx.save();
    for (const r of this._regions) {
      const p0 = this._screenOf(r.x - r.w / 2, r.z - r.d / 2);
      const p1 = this._screenOf(r.x + r.w / 2, r.z + r.d / 2);
      const x = Math.min(p0.x, p1.x), y = Math.min(p0.y, p1.y);
      const w = Math.abs(p1.x - p0.x), h = Math.abs(p1.y - p0.y);
      ctx.fillStyle = this._hexA(r.color, r.safe ? 0.10 : (r.hostile ? 0.12 : 0.07));
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = this._hexA(r.color, 0.55);
      ctx.lineWidth = 1.4;
      ctx.setLineDash([7, 5]);
      ctx.strokeRect(x + 1, y + 1, Math.max(1, w - 2), Math.max(1, h - 2));
      ctx.setLineDash([]);
      if (w > 90 && h > 46) {
        ctx.fillStyle = this._hexA(r.color, 0.9);
        ctx.font = '700 10px ' + FONT;
        ctx.textAlign = 'left';
        ctx.fillText((r.safe ? '◈ ' : (r.hostile ? '◆ ' : '◇ ')) + r.label, x + 8, y + 16);
        ctx.font = '9px ' + FONT;
        ctx.fillStyle = 'rgba(232,227,207,.58)';
        ctx.fillText(r.owner === 'player' ? '我方控制' : (r.hostile ? '敌方控制 · 物资/敌情' : '中立'), x + 8, y + 29);
      }
    }
    ctx.restore();
  }

  _hexA(hex, a) {
    const h = String(hex || '#d8c98a').replace('#', '');
    const full = h.length === 3 ? h.split('').map(c => c + c).join('') : h;
    const n = parseInt(full, 16);
    if (!Number.isFinite(n)) return 'rgba(216,201,138,' + a + ')';
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }

  _drawObstacles(ctx, rect) {
    const order = this._drawOrder;
    const s = rect.s;
    const hatch = this._makeHatch();

    for (const o of order) {
      const p = this._screenOf(o.x - o.w / 2, o.z - o.d / 2);
      const w = o.w * s;
      const h = o.d * s;
      if (w < 0.6 || h < 0.6) continue;
      if (p.x + w < rect.x - 30 || p.x > rect.x + rect.w + 30) continue;
      if (p.y + h < rect.y - 30 || p.y > rect.y + rect.h + 30) continue;

      const x = p.x;
      const y = p.y;

      ctx.save();

      if (o.type === 'roof') {
        ctx.fillStyle = 'rgba(72,80,62,.2)';
        ctx.fillRect(x, y, w, h);
        ctx.strokeStyle = 'rgba(178,194,158,.26)';
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 5]);
        ctx.strokeRect(x + 0.5, y + 0.5, Math.max(1, w - 1), Math.max(1, h - 1));
        ctx.setLineDash([]);
        ctx.restore();
        continue;
      }

      if (o.type === 'step') {
        ctx.fillStyle = 'rgba(150,142,108,.14)';
        ctx.fillRect(x, y, w, h);
        ctx.strokeStyle = 'rgba(210,196,154,.18)';
        ctx.lineWidth = 1;
        ctx.strokeRect(x + 0.5, y + 0.5, Math.max(1, w - 1), Math.max(1, h - 1));
        ctx.restore();
        continue;
      }

      if (o.type === 'highWall' || o.type === 'wall') {
        ctx.fillStyle = 'rgba(20,22,15,.95)';
        ctx.fillRect(x, y, w, h);
        ctx.strokeStyle = 'rgba(255,217,138,.44)';
        ctx.lineWidth = 1.4;
        ctx.strokeRect(x + 0.5, y + 0.5, Math.max(1, w - 1), Math.max(1, h - 1));
        ctx.beginPath();
        ctx.moveTo(x, y + h);
        ctx.lineTo(x + w, y + h);
        ctx.strokeStyle = 'rgba(255,217,138,.14)';
        ctx.stroke();
        ctx.restore();
        continue;
      }

      if (o.type === 'lowWall' || o.type === 'sandbag' || o.type === 'barrier' || o.type === 'fence') {
        ctx.fillStyle = 'rgba(124,108,74,.42)';
        ctx.fillRect(x, y, w, h);
        ctx.strokeStyle = 'rgba(226,202,148,.4)';
        ctx.lineWidth = 1;
        ctx.strokeRect(x + 0.5, y + 0.5, Math.max(1, w - 1), Math.max(1, h - 1));
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + w, y);
        ctx.strokeStyle = 'rgba(255,232,180,.16)';
        ctx.stroke();
        ctx.restore();
        continue;
      }

      if (o.type === 'crate' || o.type === 'container') {
        ctx.fillStyle = 'rgba(150,116,68,.38)';
        ctx.fillRect(x, y, w, h);
        ctx.strokeStyle = 'rgba(255,217,138,.42)';
        ctx.lineWidth = 1;
        ctx.strokeRect(x + 0.5, y + 0.5, Math.max(1, w - 1), Math.max(1, h - 1));
        if (w > 9 && h > 9) {
          ctx.strokeStyle = 'rgba(30,28,18,.44)';
          ctx.beginPath();
          ctx.moveTo(x + 2, y + 2);
          ctx.lineTo(x + w - 2, y + h - 2);
          ctx.moveTo(x + w - 2, y + 2);
          ctx.lineTo(x + 2, y + h - 2);
          ctx.stroke();
        }
        ctx.restore();
        continue;
      }

      if (o.type === 'pillar') {
        ctx.fillStyle = 'rgba(150,128,86,.5)';
        ctx.fillRect(x, y, w, h);
        ctx.strokeStyle = 'rgba(255,224,166,.46)';
        ctx.lineWidth = 1;
        ctx.strokeRect(x + 0.5, y + 0.5, Math.max(1, w - 1), Math.max(1, h - 1));
        ctx.restore();
        continue;
      }

      if (o.type === 'platform') {
        ctx.fillStyle = 'rgba(112,100,68,.4)';
        ctx.fillRect(x, y, w, h);
        ctx.strokeStyle = 'rgba(226,202,148,.35)';
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 4]);
        ctx.strokeRect(x + 0.5, y + 0.5, Math.max(1, w - 1), Math.max(1, h - 1));
        ctx.setLineDash([]);
        ctx.restore();
        continue;
      }

      // 建筑/未知障碍：暗沙色块 + 金色描边 + 斜纹，不要灰方块。
      ctx.fillStyle = o.yMax >= 12 ? 'rgba(47,52,35,.95)' : 'rgba(57,61,42,.92)';
      ctx.fillRect(x, y, w, h);
      if (hatch && w * h > 160) {
        ctx.globalAlpha = 0.5;
        ctx.fillStyle = hatch;
        ctx.fillRect(x, y, w, h);
        ctx.globalAlpha = 1;
      }
      ctx.strokeStyle = 'rgba(236,211,151,.3)';
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 0.5, y + 0.5, Math.max(1, w - 1), Math.max(1, h - 1));

      if (w > 16 && h > 16) {
        ctx.strokeStyle = 'rgba(8,10,6,.32)';
        ctx.strokeRect(x + 3.5, y + 3.5, Math.max(1, w - 7), Math.max(1, h - 7));
      }
      if (w > 22 && h > 22) {
        ctx.strokeStyle = 'rgba(255,217,138,.42)';
        ctx.beginPath();
        ctx.moveTo(x + 2.5, y + 9);
        ctx.lineTo(x + 2.5, y + 2.5);
        ctx.lineTo(x + 9, y + 2.5);
        ctx.moveTo(x + w - 9, y + 2.5);
        ctx.lineTo(x + w - 2.5, y + 2.5);
        ctx.lineTo(x + w - 2.5, y + 9);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  _drawZones(ctx, rect) {
    const s = rect.s;
    for (const zone of this._zones) {
      const p = this._screenOf(zone.x, zone.z);
      const rad = Math.max(16, zone.r * s);
      if (p.x + rad < rect.x - 40 || p.x - rad > rect.x + rect.w + 40) continue;
      if (p.y + rad < rect.y - 40 || p.y - rad > rect.y + rect.h + 40) continue;
      const on = zone.id === this._spawn.zoneId;

      ctx.save();
      ctx.beginPath();
      ctx.arc(p.x, p.y, rad, 0, Math.PI * 2);
      const g = ctx.createRadialGradient(p.x, p.y, rad * 0.2, p.x, p.y, rad);
      g.addColorStop(0, on ? 'rgba(255,217,138,.15)' : 'rgba(154,190,150,.075)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fill();

      ctx.lineWidth = on ? 2 : 1.2;
      ctx.strokeStyle = on ? GOLD : 'rgba(170,200,160,.48)';
      ctx.setLineDash(on ? [] : [5, 6]);
      if (on) {
        ctx.shadowColor = 'rgba(255,200,100,.5)';
        ctx.shadowBlur = 12;
      }
      ctx.stroke();
      ctx.restore();

      const label = zone.label + (on ? ' · ' + this._t('deploy.zone.birth', '出生') : '');
      const above = p.y - rad - 10;
      const chipY = above < 15 ? p.y + rad + 10 : above;
      this._labelChip(ctx, p.x, chipY, label, on ? 'gold' : 'muted');
    }
  }

  _nearestExit(obj) {
    let nearest = null;
    for (const exit of this._layout.extracts) {
      const distance = Math.hypot(exit.x - obj.x, exit.z - obj.z);
      if (!nearest || distance < nearest.distance) nearest = { exit, distance };
    }
    return nearest;
  }

  _drawObjectivePlan(ctx, rect) {
    const obj = this._selectedObjective();
    if (!obj) return;
    const p = this._screenOf(obj.x, obj.z);
    const nearest = this._nearestExit(obj);
    ctx.save();
    if (nearest) {
      const end = this._screenOf(nearest.exit.x, nearest.exit.z);
      ctx.strokeStyle = '#91e6b5';
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(end.x, end.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (!obj.captured && obj.radius > 0) {
      ctx.strokeStyle = GOLD;
      ctx.fillStyle = 'rgba(255,198,105,.15)';
      ctx.beginPath();
      ctx.arc(p.x, p.y, obj.radius * rect.s, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawExtracts(ctx, rect) {
    const s = rect.s;
    const list = this._layout.extracts;
    for (const ex of list) {
      const p = this._screenOf(ex.x, ex.z);
      const rad = 8;
      if (p.x < rect.x - 20 || p.x > rect.x + rect.w + 20) continue;
      if (p.y < rect.y - 20 || p.y > rect.y + rect.h + 20) continue;

      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = 'rgba(60,96,68,.55)';
      ctx.fillRect(-rad, -rad, rad * 2, rad * 2);
      ctx.strokeStyle = 'rgba(159,208,168,.8)';
      ctx.lineWidth = 1.4;
      ctx.strokeRect(-rad + 0.5, -rad + 0.5, rad * 2 - 1, rad * 2 - 1);
      ctx.restore();

      ctx.save();
      ctx.fillStyle = 'rgba(210,236,214,.9)';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - 3.5);
      ctx.lineTo(p.x + 3.5, p.y + 2.5);
      ctx.lineTo(p.x - 3.5, p.y + 2.5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      if (list.length <= 6) {
        this._labelChip(ctx, p.x, p.y + rad + 11, this._t('deploy.extract', '撤离点'), 'green');
      }
    }
  }

  _drawObjectives(ctx, rect) {
    for (const obj of this._objectives) {
      const p = this._screenOf(obj.x, obj.z);
      if (p.x < rect.x - 30 || p.x > rect.x + rect.w + 30) continue;
      if (p.y < rect.y - 30 || p.y > rect.y + rect.h + 30) continue;
      const on = obj.id === this._objectiveId;
      const rad = on ? 11 : 9;

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - rad);
      ctx.lineTo(p.x + rad, p.y);
      ctx.lineTo(p.x, p.y + rad);
      ctx.lineTo(p.x - rad, p.y);
      ctx.closePath();
      ctx.fillStyle = on ? 'rgba(255,217,138,.32)' : 'rgba(18,24,16,.86)';
      ctx.fill();
      ctx.strokeStyle = on ? GOLD : 'rgba(216,190,130,.58)';
      ctx.lineWidth = on ? 2 : 1.3;
      if (on) {
        ctx.shadowColor = 'rgba(255,200,100,.65)';
        ctx.shadowBlur = 12;
      }
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.fillStyle = on ? '#fff0c8' : 'rgba(233,210,158,.82)';
      ctx.beginPath();
      ctx.arc(p.x, p.y, on ? 2.6 : 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      if (on && !obj.radius) {
        ctx.save();
        ctx.strokeStyle = 'rgba(255,217,138,.22)';
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 4]);
        ctx.beginPath();
        ctx.arc(p.x, p.y, rad + 7, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }

      const dist = Math.hypot(obj.x - this._spawn.x, obj.z - this._spawn.z);
      const label = shortText(obj.label, 10) + ' · ' + Math.round(dist) + 'm';
      this._labelChip(ctx, p.x, p.y + rad + 13, label, on ? 'gold' : 'muted');
    }
  }

  _drawEnemies(ctx, rect) {
    const many = this._enemyIntel.length > 8;
    const showLabels = !many || this._scale() > 1.25;
    for (const e of this._enemyIntel) {
      const p = this._screenOf(e.x, e.z);
      if (p.x < rect.x - 30 || p.x > rect.x + rect.w + 30) continue;
      if (p.y < rect.y - 30 || p.y > rect.y + rect.h + 30) continue;
      const strength = Math.max(1, Math.min(9, e.strength || 1));
      const rad = 6 + strength * 0.8;

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - rad);
      ctx.lineTo(p.x + rad, p.y + rad * 0.82);
      ctx.lineTo(p.x - rad, p.y + rad * 0.82);
      ctx.closePath();
      ctx.fillStyle = 'rgba(148,70,46,.6)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(224,154,124,.82)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.fillStyle = 'rgba(255,214,190,.92)';
      ctx.font = '700 9px ' + FONT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(strength), p.x, p.y + 1);
      ctx.restore();

      if (showLabels) {
        const text = shortText(e.label, 8) + (e.strength > 1 ? ' ×' + e.strength : '');
        this._labelChip(ctx, p.x, p.y - rad - 11, text, 'danger');
      }
    }
  }

  _drawSightline(ctx, rect) {
    const obj = this._selectedObjective();
    if (!obj) return;
    const a = this._screenOf(this._spawn.x, this._spawn.z);
    const b = this._screenOf(obj.x, obj.z);

    ctx.save();
    ctx.strokeStyle = 'rgba(255,217,138,.3)';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([6, 7]);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.setLineDash([]);

    const ang = Math.atan2(b.y - a.y, b.x - a.x);
    const tipX = b.x - Math.cos(ang) * 16;
    const tipY = b.y - Math.sin(ang) * 16;
    ctx.fillStyle = 'rgba(255,217,138,.45)';
    ctx.beginPath();
    ctx.moveTo(tipX, tipY);
    ctx.lineTo(tipX - Math.cos(ang - 0.45) * 7, tipY - Math.sin(ang - 0.45) * 7);
    ctx.lineTo(tipX - Math.cos(ang + 0.45) * 7, tipY - Math.sin(ang + 0.45) * 7);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  _drawSpawn(ctx, rect) {
    const p = this._screenOf(this._spawn.x, this._spawn.z);
    if (p.x < rect.x - 40 || p.x > rect.x + rect.w + 40) return;
    if (p.y < rect.y - 40 || p.y > rect.y + rect.h + 40) return;
    const bad = !!this._blocked(this._spawn.x, this._spawn.z, 0.9);

    ctx.save();
    ctx.strokeStyle = bad ? 'rgba(220,138,106,.9)' : 'rgba(255,217,138,.75)';
    ctx.lineWidth = 1.4;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.arc(p.x, p.y, 17, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    const dx = Math.sin(this._spawn.angle);
    const dz = -Math.cos(this._spawn.angle);
    const sx = p.x + dx * 8;
    const sy = p.y + dz * 8;
    const tx = p.x + dx * 27;
    const ty = p.y + dz * 27;

    ctx.strokeStyle = bad ? '#dc8a6a' : GOLD;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(tx, ty);
    ctx.stroke();

    ctx.fillStyle = bad ? '#dc8a6a' : GOLD;
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(tx - dx * 7 - dz * 4, ty - dz * 7 + dx * 4);
    ctx.lineTo(tx - dx * 7 + dz * 4, ty - dz * 7 - dx * 4);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
    ctx.fillStyle = bad ? '#dc8a6a' : 'rgba(255,236,190,.95)';
    ctx.fill();
    ctx.restore();

    this._labelChip(ctx, p.x, p.y + 29, this._t('deploy.spawn', '出生点'), bad ? 'danger' : 'muted');
  }

  _drawAllies(ctx, rect) {
    if (!this._allies.length) return;
    const showNames = this._scale() >= 1.35;
    const baseR = this._cw < 540 ? 12 : 14;

    // 选中队员到出生点的虚线，先画在地图底层。
    const active = this._allyByKey(this._activeKey);
    if (active) {
      const a = this._screenOf(active.x, active.z);
      const sp = this._screenOf(this._spawn.x, this._spawn.z);
      ctx.save();
      ctx.strokeStyle = 'rgba(255,217,138,.22)';
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 6]);
      ctx.beginPath();
      ctx.moveTo(sp.x, sp.y);
      ctx.lineTo(a.x, a.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    const order = this._allies.slice().sort((a, b) => (a.key === this._activeKey ? 1 : 0) - (b.key === this._activeKey ? 1 : 0));

    for (let i = 0; i < order.length; i++) {
      const ally = order[i];
      const p = this._screenOf(ally.x, ally.z);
      if (p.x < rect.x - 40 || p.x > rect.x + rect.w + 40) continue;
      if (p.y < rect.y - 40 || p.y > rect.y + rect.h + 40) continue;

      const role = ROLE_BY_ID[ally.role] || ROLE_BY_ID.assault;
      const selected = ally.key === this._activeKey;
      const bad = !!this._blocked(ally.x, ally.z, 0.75);
      const r = baseR + (selected ? 3 : 0);
      const index = this._allies.indexOf(ally);

      if (selected) {
        ctx.save();
        ctx.strokeStyle = 'rgba(255,217,138,.7)';
        ctx.lineWidth = 1.2;
        ctx.setLineDash([3, 4]);
        ctx.beginPath();
        ctx.arc(p.x, p.y, r + 6, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }

      ctx.save();
      ctx.shadowColor = selected ? 'rgba(255,210,120,.65)' : (bad ? 'rgba(200,100,70,.45)' : 'rgba(0,0,0,.55)');
      ctx.shadowBlur = selected ? 15 : 9;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(12,17,11,.96)';
      ctx.fill();
      ctx.strokeStyle = bad ? '#dc8a6a' : role.color;
      ctx.lineWidth = selected ? 2.4 : 1.8;
      ctx.stroke();
      ctx.shadowBlur = 0;

      ctx.strokeStyle = 'rgba(255,236,190,.18)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r - 3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.fillStyle = bad ? '#f0b39a' : role.color;
      ctx.font = '800 ' + (selected ? 12 : 11) + 'px ' + FONT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(role.glyph, p.x, p.y + 0.5);
      ctx.restore();

      // 队长的小三角标记。
      if (index === 0) {
        ctx.save();
        ctx.fillStyle = GOLD;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y - r - 7);
        ctx.lineTo(p.x + 4, p.y - r - 1);
        ctx.lineTo(p.x - 4, p.y - r - 1);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      if (bad) {
        ctx.save();
        ctx.fillStyle = '#dc8a6a';
        ctx.beginPath();
        ctx.arc(p.x + r - 2, p.y - r + 2, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#1a0906';
        ctx.font = '800 9px ' + FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('!', p.x + r - 2, p.y - r + 2.5);
        ctx.restore();
      }

      if (selected || showNames) {
        const tactic = TACTIC_BY_ID[ally.tactic];
        let label = shortText(ally.name, 9);
        if (selected) label += ' · ' + this._t('deploy.tactic.short.' + ally.tactic, tactic ? tactic.label : ally.tactic);
        const above = index % 2 === 0;
        const y = above ? p.y - r - 13 : p.y + r + 13;
        this._labelChip(ctx, p.x, y, label, bad ? 'danger' : (selected ? 'gold' : 'muted'));
      }
    }
  }

  _drawFrame(ctx, rect) {
    ctx.save();
    ctx.strokeStyle = 'rgba(216,170,80,.42)';
    ctx.lineWidth = 1;
    ctx.strokeRect(rect.x + 0.5, rect.y + 0.5, Math.max(1, rect.w - 1), Math.max(1, rect.h - 1));

    const len = 15;
    ctx.strokeStyle = 'rgba(255,217,138,.8)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(rect.x, rect.y + len);
    ctx.lineTo(rect.x, rect.y);
    ctx.lineTo(rect.x + len, rect.y);
    ctx.moveTo(rect.x + rect.w - len, rect.y);
    ctx.lineTo(rect.x + rect.w, rect.y);
    ctx.lineTo(rect.x + rect.w, rect.y + len);
    ctx.moveTo(rect.x + rect.w, rect.y + rect.h - len);
    ctx.lineTo(rect.x + rect.w, rect.y + rect.h);
    ctx.lineTo(rect.x + rect.w - len, rect.y + rect.h);
    ctx.moveTo(rect.x + len, rect.y + rect.h);
    ctx.lineTo(rect.x, rect.y + rect.h);
    ctx.lineTo(rect.x, rect.y + rect.h - len);
    ctx.stroke();
    ctx.restore();
  }

  _drawCompass(ctx, w, h) {
    const rad = w < 520 ? 15 : 18;
    const cx = w - rad - 14;
    const cy = rad + 14;

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(5,10,6,.76)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,217,138,.38)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = GOLD;
    ctx.beginPath();
    ctx.moveTo(cx, cy - rad * 0.58);
    ctx.lineTo(cx + rad * 0.26, cy + rad * 0.1);
    ctx.lineTo(cx, cy - rad * 0.02);
    ctx.lineTo(cx - rad * 0.26, cy + rad * 0.1);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = 'rgba(255,217,138,.8)';
    ctx.font = '700 8px ' + FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('N', cx, cy + rad * 0.5);
    ctx.restore();
  }

  _drawScaleBar(ctx, rect) {
    const options = [5, 10, 20, 50, 100, 200, 500];
    const maxPx = Math.min(140, this._cw * 0.3);
    let meters = options[0];
    for (const m of options) {
      if (m * rect.s <= maxPx) meters = m;
    }
    const px = Math.max(10, meters * rect.s);
    const x0 = 16;
    const y0 = this._ch - 20;

    ctx.save();
    ctx.fillStyle = 'rgba(4,8,5,.62)';
    ctx.fillRect(x0 - 5, y0 - 24, px + 10, 31);
    ctx.strokeStyle = 'rgba(255,217,138,.62)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x0 + px, y0);
    ctx.moveTo(x0, y0 - 4);
    ctx.lineTo(x0, y0 + 4);
    ctx.moveTo(x0 + px, y0 - 4);
    ctx.lineTo(x0 + px, y0 + 4);
    ctx.stroke();

    ctx.fillStyle = 'rgba(233,214,168,.86)';
    ctx.font = '600 9px ' + FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(meters + ' m', x0 + px / 2, y0 - 10);
    ctx.restore();
  }

  _labelChip(ctx, x, y, text, tone) {
    const safe = String(text == null ? '' : text);
    if (!safe) return;
    let bg = 'rgba(8,13,8,.82)';
    let border = 'rgba(160,180,145,.3)';
    let color = '#c7d4ba';
    if (tone === 'gold') {
      bg = 'rgba(30,23,10,.9)';
      border = 'rgba(255,217,138,.62)';
      color = '#ffe6ad';
    } else if (tone === 'green') {
      bg = 'rgba(9,18,11,.84)';
      border = 'rgba(159,208,168,.5)';
      color = '#c9e5cb';
    } else if (tone === 'danger') {
      bg = 'rgba(34,13,9,.9)';
      border = 'rgba(220,138,106,.65)';
      color = '#f2c0a6';
    }

    ctx.save();
    ctx.font = '600 10px ' + FONT;
    const tw = ctx.measureText(safe).width;
    const w = Math.ceil(tw) + 14;
    const h = 19;
    let bx = x - w / 2;
    let by = y - h / 2;
    bx = clamp(bx, 4, this._cw - w - 4);
    by = clamp(by, 4, this._ch - h - 4);

    this._roundRectPath(ctx, bx, by, w, h, 4);
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.strokeStyle = border;
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(safe, bx + w / 2, by + h / 2 + 0.5);
    ctx.restore();
  }

  _roundRectPath(ctx, x, y, w, h, r) {
    const rr = Math.min(r || 0, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.lineTo(x + w - rr, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
    ctx.lineTo(x + w, y + h - rr);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    ctx.lineTo(x + rr, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
    ctx.lineTo(x, y + rr);
    ctx.quadraticCurveTo(x, y, x + rr, y);
    ctx.closePath();
  }

  /* ------------------------------------------------------------
     查询 / 文本 helpers
     ------------------------------------------------------------ */

  _selectedZone() {
    return this._spawn.zoneId ? this._zoneById(this._spawn.zoneId) : null;
  }

  _selectedObjective() {
    return this._objectiveId ? this._objectiveById(this._objectiveId) : null;
  }

  _zoneById(id) {
    for (const z of this._zones) if (z.id === id) return z;
    return null;
  }

  _objectiveById(id) {
    for (const o of this._objectives) if (o.id === id) return o;
    return null;
  }

  _allyByKey(key) {
    for (const a of this._allies) if (a.key === key) return a;
    return null;
  }

  _nearestZone(x, z) {
    let best = null;
    let bestD = 1e9;
    for (const zone of this._zones) {
      const d = Math.hypot(zone.x - x, zone.z - z);
      if (d < bestD) {
        bestD = d;
        best = zone;
      }
    }
    return best;
  }

  _objectiveKind(kind) {
    if (!kind) return this._t('deploy.kind.objective', '任务目标');
    const fallback = hasOwn(OBJECTIVE_KINDS, kind) ? OBJECTIVE_KINDS[kind] : this._txt(kind, '目标点');
    return this._t('deploy.kind.' + kind, fallback);
  }

  _findFreeSpot(x, z, radius) {
    const half = this._layout.size / 2;
    const r = radius == null ? 0.7 : radius;
    let cx = clamp(x, -half + 0.9, half - 0.9);
    let cz = clamp(z, -half + 0.9, half - 0.9);
    if (!this._blocked(cx, cz, r)) return { x: cx, z: cz };

    for (let ring = 1; ring <= 18; ring++) {
      const steps = 8 + ring * 2;
      for (let i = 0; i < steps; i++) {
        const a = (i / steps) * Math.PI * 2;
        const nx = clamp(cx + Math.cos(a) * ring, -half + 0.9, half - 0.9);
        const nz = clamp(cz + Math.sin(a) * ring, -half + 0.9, half - 0.9);
        if (!this._blocked(nx, nz, r)) return { x: nx, z: nz };
      }
    }
    return { x: cx, z: cz };
  }

  _weaponLabel(roster) {
    const raw = this._txt(roster && roster.weapon, '');
    if (!raw) return this._t('deploy.weapon.none', '未配武器');

    // 如果 roster.weapon 是库存 uid，尽量从 app.inventory 解析出中文名；
    // 解析不到就原样显示 uid（不是 undefined）。
    const inv = this.app && this.app.inventory;
    if (inv && typeof inv.getItem === 'function') {
      try {
        const item = inv.getItem(raw);
        if (item) {
          const def = typeof inv.getDef === 'function' ? inv.getDef(item) : null;
          if (def && def.name) return this._t(String(def.name), String(def.name));
        }
      } catch (err) { /* ignore */ }
    }
    return raw;
  }

  _gearValue(roster) {
    if (roster && roster.gearValue !== null && roster.gearValue !== undefined) {
      const n = Number(roster.gearValue);
      if (Number.isFinite(n)) return n;
    }

    const inv = this.app && this.app.inventory;
    if (inv && typeof inv.getItemValue === 'function' && roster && roster.weapon) {
      try {
        const item = typeof inv.getItem === 'function' ? inv.getItem(String(roster.weapon)) : null;
        if (item) {
          const v = inv.getItemValue(item);
          if (Number.isFinite(v)) return v;
        }
      } catch (err) { /* ignore */ }
    }
    return null;
  }

  _t(key, fallback) {
    let v = null;
    try {
      if (this.app && this.app.engine && this.app.engine.i18n && typeof this.app.engine.i18n.t === 'function') {
        v = this.app.engine.i18n.t(key);
      }
    } catch (err) { v = null; }

    // i18n 缺 key 时通常原样返回 key；这里同时兜住 undefined / 空串 / 原 key，
    // 保证任何情况下不会把 undefined 显示到 UI 上。
    if (v === undefined || v === null || v === '' || v === key) {
      return fallback === undefined || fallback === null ? key : String(fallback);
    }
    return String(v);
  }

  _tParams(key, params, fallback) {
    let v = null;
    try {
      if (this.app && this.app.engine && this.app.engine.i18n && typeof this.app.engine.i18n.t === 'function') {
        v = this.app.engine.i18n.t(key, params);
      }
    } catch (err) { v = null; }

    if (v === undefined || v === null || v === '' || v === key) {
      let s = fallback === undefined || fallback === null ? key : String(fallback);
      if (params) {
        for (const k in params) {
          if (!hasOwn(params, k)) continue;
          s = s.split('{' + k + '}').join(String(params[k]));
        }
      }
      return s;
    }
    return String(v);
  }

  _txt(v, fallback) {
    if (v === undefined || v === null) return fallback === undefined || fallback === null ? '' : String(fallback);
    const s = String(v);
    if (!s.trim()) return fallback === undefined || fallback === null ? '' : String(fallback);
    return s;
  }
}
