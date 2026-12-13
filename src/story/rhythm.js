/* ============================================================
   LaiAsaka Engine · 剧情结算音游（v2）
   ------------------------------------------------------------
   v1 是“4 轨 DOM 小卡片”；v2 改成：
     · 全屏 Canvas 舞台，6 轨透视轨道，音符按音乐拍点下落；
     · WebAudio 现场合成鼓/贝斯/铺底/琶音，谱面与音频同源时钟；
     · 判定不靠文字：perfect=金环、excellent=青环、good=绿环、
       miss=红色虚线断轨、早/晚=冷暖偏移；
     · 角色不再是一张绑在旁边的图片：Canvas 里画一个会呼吸、
       眨眼、跟拍点头、按命中抬手、连击会脸红的 Q 版桌宠；
     · 有暂停/设置：音符速度、判定偏移、判定线位置、音量、镜像；
     · 一局 75–90 秒，有前奏/主歌/副歌/尾奏，不是 20 秒体验版。
   本模块只负责播放与结算；不写存档、不改剧情。
   ============================================================ */

import {
  generateChart, judgeDelta, accuracyOf, gradeOf,
  JUDGE, GRADE_VALUE, GRADE_COLOR, LANE_COUNT,
} from './rhythm-chart.js';
import { RhythmAudio } from './rhythm-audio.js';

const SETTINGS_KEY = 'LaiAsaka_RhythmSettings_v1';
const DEFAULT_SETTINGS = {
  offsetMs: 0,
  judgeLine: 0.78,
  musicVolume: 0.62,
  sfxVolume: 0.8,
  mirror: false,
  noteSize: 1.0,
  adaptive: true,
};
const SETTING_RANGE = {
  offsetMs: [-150, 150, 5],
  judgeLine: [0.62, 0.86, 0.01],
  musicVolume: [0, 1, 0.01],
  sfxVolume: [0, 1, 0.01],
  noteSize: [0.75, 1.35, 0.05],
};
// ★ 音符速度固定，不开放设置：音游的读谱速度必须是玩家能形成肌肉记忆的常量。
//   难度只通过“激活哪一层音符”变化，不通过忽快忽慢的掉落速度。
const APPROACH = 1.85;

const CHARACTER = {
  lingna: {
    name: '玲娜', color: '#ff9ec4', hair: '#3d6a6a', hair2: '#2a4c4c', cloth: '#1f3f42',
    skin: '#f2c9a8', accent: '#ffd0e0', eye: '#ff9ec4', tall: 0.92,
    quote: ['再快一点。别停。', '这才像在活着。', '队长，跟得上吗？'],
    resultLine: ['节奏对上了。下一次别慢下来。', '还行。你的手比嘴诚实。'],
  },
  kate: {
    name: '凯特', color: '#8fd6ff', hair: '#8a3f38', hair2: '#5e2a26', cloth: '#2b2f36',
    skin: '#f0c6a6', accent: '#8fd6ff', eye: '#ffb0b0', tall: 1.0,
    quote: ['慢一点。先把呼吸稳住。', '别急着证明什么。', '我在这里，不用慌。'],
    resultLine: ['你终于学会等我了。', '慢下来之后，反而更准。'],
  },
  yukino: {
    name: '二里缘雪乃', color: '#e8d6ff', hair: '#cbb8d8', hair2: '#a892b8', cloth: '#3a3444',
    skin: '#f4d2b8', accent: '#e8d6ff', eye: '#d6b4ff', tall: 0.96,
    quote: ['时间按秒计费。请专心。', '你可以更快，我不加价。', '客人，别分心。'],
    resultLine: ['时间到了。', '加钱可以续。'],
  },
  buwen: {
    name: '布雯', color: '#c8e05a', hair: '#9aa04a', hair2: '#6f7430', cloth: '#3c4220',
    skin: '#f2c9a8', accent: '#c8e05a', eye: '#d8e88a', tall: 0.9,
    quote: ['我、我跟着你。', '这个节奏……我好像会了。', '甲没卡住，别担心。'],
    resultLine: ['我做到了。', '下次我会更稳。'],
  },
  default: {
    name: '队员', color: '#ffd98a', hair: '#6a5a48', hair2: '#4a3f32', cloth: '#2a2a2e',
    skin: '#f0c6a6', accent: '#ffd98a', eye: '#ffd98a', tall: 0.95,
    quote: ['继续。', '跟着拍子。'], resultLine: ['还行。'],
  },
};

const LANE_COLORS = ['#ffcf6b', '#8fd6ff', '#ff9ec4', '#9effc0', '#d6b4ff', '#ffb08a', '#ffe08a'];
const KEY6 = ['d', 'f', 'g', 'j', 'k', 'l'];
const KEY7 = ['s', 'd', 'f', 'g', 'h', 'j', 'k'];

function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function lerp(a, b, t) { return a + (b - a) * t; }
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

function loadSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    return Object.assign({}, DEFAULT_SETTINGS, parsed && typeof parsed === 'object' ? parsed : {});
  } catch (_) { return Object.assign({}, DEFAULT_SETTINGS); }
}
function saveSettings(s) {
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(s)); } catch (_) {}
}

export class RhythmGame {
  constructor(opts = {}) {
    this.app = opts.app || null;
    this.characterId = opts.character || 'lingna';
    this.cfg = CHARACTER[this.characterId] || CHARACTER.default;
    this.onFinish = typeof opts.onFinish === 'function' ? opts.onFinish : null;
    this.title = opts.title || '呼吸';
    this.subtitle = opts.subtitle || '';
    this.duration = Math.max(30, Number(opts.duration) || 90);
    this.seed = Number(opts.seed) || 20261205;
    this.settings = loadSettings();
    this.chart = generateChart({
      character: this.characterId,
      duration: this.duration,
      seed: this.seed,
      lanes: LANE_COUNT,
    });
    this.lanes = this.chart.lanes;
    this.notes = this.chart.notes.map((n, i) => Object.assign({}, n, {
      id: i, judged: false, holding: false, broken: false, completed: false, skipped: false,
      holdStart: 0, lastTick: 0, grade: '',
    }));
    this.score = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.stats = { perfect: 0, excellent: 0, good: 0, miss: 0 };
    this.health = 100;
    this.atmosphere = 0;
    this.compatibility = 0;
    this.baseCompat = 0;
    try {
      const d = this.app && this.app.asakaSave && this.app.asakaSave.data;
      const c = d && d.compatibility && d.compatibility[this.characterId];
      if (Number.isFinite(Number(c))) this.baseCompat = Number(c);
    } catch (_) {}
    // ★ 自适应难度：0 核心拍 / 1 八分与长按 / 2 十六分与和弦。
    this.skillTier = 0;
    this.recent = [];
    this.fever = false;
    this.shake = 0;
    this.hitFlash = 0;
    this.laneFlash = new Array(this.lanes).fill(0);
    this._lastTierBeat = 0;
    this._tierCd = 0;
    this._badSince = 0;
    this._nextTalk = 0;
    this._lowSkillHinted = false;
    this.effects = [];
    this.sparks = [];
    this.hitPulse = 0;
    this.lastLane = Math.floor(this.lanes / 2);
    this.lastGrade = '';
    this.blush = 0;
    this.bubble = null;
    this.paused = false;
    this.open = false;
    this._finished = false;
    this._result = null;
    this._raf = null;
    this._lastTs = 0;
    this._pointerLanes = new Map();
    this._keyLane = new Map();
    this._audio = new RhythmAudio(this.settings);
    this._buildDom();
    this._bind();
  }

  /* ===================== DOM / CSS ===================== */
  _style() {
    if (document.getElementById('rhythm-style-v2')) return;
    const st = document.createElement('style');
    st.id = 'rhythm-style-v2';
    st.textContent = `
body.rhythm-active #hud,body.rhythm-active #mobile-controls,body.rhythm-active #story-ui,body.rhythm-active #exposure-chip{opacity:0!important;pointer-events:none!important}
#rhythm-ui{position:fixed;inset:0;z-index:2147483600;display:none;background:radial-gradient(circle at 50% 45%,#161024 0%,#06070c 60%,#020306 100%);color:#eaf2fb;font-family:-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;overflow:hidden;touch-action:none}
#rhythm-ui.on{display:block}
#rhythm-ui.rh-result-on #rhythm-canvas,#rhythm-ui.rh-result-on .rh-head,#rhythm-ui.rh-result-on .rh-top-right,#rhythm-ui.rh-result-on .rh-hud-bottom{opacity:0;pointer-events:none}
#rhythm-canvas{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none}
.rh-head{position:absolute;left:22px;top:16px;right:22px;display:flex;justify-content:space-between;align-items:flex-start;pointer-events:none;z-index:2}
.rh-song{font-size:13px;letter-spacing:3px;color:#ffe0a0;text-shadow:0 2px 10px #000}
.rh-sub{font-size:9px;letter-spacing:2px;color:#8fa8bc;margin-top:3px}
.rh-score{font:11px/1.4 ui-monospace,monospace;color:#bcd8f0;text-align:right}
.rh-score b{font-size:22px;color:#fff3d0;letter-spacing:1px}
.rh-top-right{position:absolute;right:18px;top:54px;z-index:4;display:flex;gap:8px}
.rh-icon-btn{width:36px;height:36px;border-radius:50%;border:1px solid rgba(180,220,255,.35);background:rgba(10,18,28,.72);color:#cfe8ff;font-size:14px;cursor:pointer;pointer-events:auto;touch-action:manipulation}
.rh-icon-btn:active{transform:scale(.94)}
.rh-hud-bottom{position:absolute;left:22px;right:22px;bottom:16px;display:flex;justify-content:space-between;align-items:flex-end;pointer-events:none;z-index:2}
.rh-acc{font:11px/1.4 ui-monospace,monospace;color:#9fc7e8}
.rh-acc b{font-size:18px;color:#fff2cf}
.rh-health{width:160px;height:4px;background:rgba(255,255,255,.10);border-radius:3px;overflow:hidden;margin-top:5px}
.rh-health i{display:block;height:100%;width:100%;background:linear-gradient(90deg,#ff6a6a,#ffd36b,#9effc0);transition:width .12s}
.rh-meters{display:flex;gap:10px;margin-top:6px;align-items:center}
.rh-meter{display:flex;align-items:center;gap:5px;font-size:9px;letter-spacing:1px;color:#8fa8bc}
.rh-meter i{display:block;width:0;max-width:78px;height:3px;border-radius:2px;background:linear-gradient(90deg,#6a5cff,#ff9ec4);transition:width .15s}
.rh-meter b{font:10px/1 ui-monospace,monospace;color:#d9e6f2;min-width:22px}
.rh-meter.fever i{background:linear-gradient(90deg,#ffb347,#fff2a0);box-shadow:0 0 8px rgba(255,200,90,.6)}
#rhythm-ui.fever-on .rh-meter.fever span{color:#ffe08a;text-shadow:0 0 10px rgba(255,190,80,.8)}
.rh-keys-hint{font-size:9px;letter-spacing:2px;color:#7f9ab3;text-align:right}
.rh-pause{position:absolute;inset:0;z-index:6;display:none;align-items:center;justify-content:center;background:rgba(2,4,8,.82);backdrop-filter:blur(3px)}
.rh-pause.on{display:flex}
.rh-card{width:min(520px,92vw);max-height:88vh;overflow:auto;padding:22px 24px;border-radius:14px;border:1px solid rgba(140,200,255,.26);background:linear-gradient(180deg,rgba(18,24,34,.98),rgba(6,8,12,.98));box-shadow:0 24px 80px rgba(0,0,0,.7)}
.rh-card h3{margin:0 0 4px;font-size:17px;letter-spacing:5px;color:#ffe0a0}
.rh-card .sub{font-size:10px;letter-spacing:2px;color:#8fa8bc;margin-bottom:16px}
.rh-row{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:8px 0;border-top:1px solid rgba(255,255,255,.06);font-size:12px;color:#d9e6f2}
.rh-row label{flex:0 0 108px;color:#b9c8d8}
.rh-row input[type=range]{flex:1;accent-color:#7fd0ff;height:26px}
.rh-row .val{width:54px;text-align:right;font:10px/1 ui-monospace,monospace;color:#8fd6ff}
.rh-row select{flex:1;background:#0d1620;color:#d9e6f2;border:1px solid rgba(140,200,255,.3);border-radius:5px;padding:5px;font-family:inherit}
.rh-actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:16px}
.rh-btn{flex:1 1 120px;min-height:38px;border-radius:7px;border:1px solid rgba(180,220,255,.36);background:rgba(30,54,78,.72);color:#e6f2ff;font-family:inherit;letter-spacing:2px;cursor:pointer;touch-action:manipulation}
.rh-btn.primary{background:rgba(120,84,30,.62);border-color:rgba(255,204,120,.55);color:#ffe8c0}
.rh-btn:active{transform:scale(.98)}
.rh-result{position:absolute;inset:0;z-index:8;display:none;align-items:center;justify-content:center;background:rgba(2,4,8,.88);backdrop-filter:blur(3px)}
.rh-result.on{display:flex}
.rh-result-card{width:min(560px,92vw);padding:26px 28px;border-radius:16px;border:1px solid rgba(255,204,120,.42);background:linear-gradient(180deg,rgba(30,22,16,.98),rgba(7,7,10,.98));text-align:center}
.rh-result-card .grade{font-size:64px;font-weight:900;color:#ffe7a8;line-height:1;margin:2px 0 6px;text-shadow:0 0 30px rgba(255,190,80,.35)}
.rh-result-card .row{display:flex;justify-content:space-between;font-size:12px;color:#d9e6f2;padding:6px 0;border-top:1px solid rgba(255,255,255,.07)}
.rh-result-card .line{margin:14px 0 18px;font-size:12px;line-height:1.8;color:#e8dcc8}
.rh-nsfw{font-size:9px;letter-spacing:1px;line-height:1.6;color:#c9b6d8;border:1px solid rgba(200,150,230,.35);background:rgba(70,40,90,.28);border-radius:5px;padding:6px 9px;margin:8px 0;text-align:left}
@media(max-width:700px){.rh-head{left:12px;right:12px;top:10px}.rh-hud-bottom{left:12px;right:12px;bottom:10px}.rh-top-right{top:44px;right:12px}.rh-score b{font-size:18px}}
`;
    document.head.appendChild(st);
  }

  _buildDom() {
    this._style();
    document.getElementById('rhythm-ui')?.remove();
    const root = document.createElement('div');
    root.id = 'rhythm-ui';
    root.innerHTML = `
      <canvas id="rhythm-canvas"></canvas>
      <div class="rh-head">
        <div>
          <div class="rh-song" id="rh-title">${esc(this.title)}</div>
          <div class="rh-sub" id="rh-sub">${esc(this.cfg.name)} · ${this.chart.bpm} BPM · ${this.lanes} 轨</div>
        </div>
        <div class="rh-score">SCORE<br><b id="rh-score">0</b></div>
      </div>
      <div class="rh-top-right">
        <button class="rh-icon-btn" id="rh-pause" type="button" title="暂停 / 设置">Ⅱ</button>
      </div>
      <div class="rh-hud-bottom">
        <div>
          <div class="rh-acc">ACC <b id="rh-acc">100.0%</b> <span id="rh-diff" style="margin-left:10px;color:#ffd36b">谱面 Lv1</span></div>
          <div class="rh-health"><i id="rh-health-fill"></i></div>
          <div class="rh-meters">
            <div class="rh-meter"><span>氛围</span><i id="rh-atmo-fill"></i><b id="rh-atmo">0</b></div>
            <div class="rh-meter"><span>默契</span><i id="rh-compat-fill"></i><b id="rh-compat">+0</b></div>
          </div>
        </div>
        <div class="rh-keys-hint" id="rh-keys-hint">${this.lanes === 6 ? 'D F G J K L · 触屏点轨道' : 'S D F G H J K · 触屏点轨道'}</div>
      </div>
      <div class="rh-pause" id="rh-pause-screen">
        <div class="rh-card">
          <h3>暂停</h3>
          <div class="sub">${esc(this.cfg.name)} · ${esc(this.title)}</div>
          <div id="rh-settings-body"></div>
          <div class="rh-actions">
            <button class="rh-btn primary" id="rh-resume" type="button">继续</button>
            <button class="rh-btn" id="rh-restart" type="button">重新开始</button>
            <button class="rh-btn" id="rh-reset-settings" type="button">恢复默认</button>
            <button class="rh-btn" id="rh-quit" type="button">退出</button>
          </div>
        </div>
      </div>
      <div class="rh-result" id="rh-result">
        <div class="rh-result-card">
          <h3 style="margin:0;font-size:16px;letter-spacing:6px;color:#ffe0a0">结算</h3>
          <div class="grade" id="rh-grade">—</div>
          <div class="row"><span>准确率</span><span id="rh-res-acc">—</span></div>
          <div class="row"><span>最大连击</span><span id="rh-res-combo">0</span></div>
          <div class="row"><span>Perfect / Excellent / Good</span><span id="rh-res-counts">0 / 0 / 0</span></div>
          <div class="row"><span>Miss</span><span id="rh-res-miss">0</span></div>
          <div class="row"><span>默契变化</span><span id="rh-res-compat">0</span></div>
          <div class="line" id="rh-res-line"></div>
          <div class="rh-nsfw">尺度说明：本段为音游代替演出；不含露骨描写或画面。</div>
          <div class="rh-actions">
            <button class="rh-btn" id="rh-again" type="button">再来一次</button>
            <button class="rh-btn primary" id="rh-close" type="button">记住这一拍</button>
          </div>
        </div>
      </div>`;
    document.body.appendChild(root);
    this.root = root;
    this.canvas = root.querySelector('#rhythm-canvas');
    this.ctx = this.canvas.getContext('2d');
    this.elScore = root.querySelector('#rh-score');
    this.elAcc = root.querySelector('#rh-acc');
    this.elHealth = root.querySelector('#rh-health-fill');
    this.elAtmo = root.querySelector('#rh-atmo');
    this.elAtmoFill = root.querySelector('#rh-atmo-fill');
    this.elFeverFill = root.querySelector('#rh-compat-fill');
    this.elCompat = root.querySelector('#rh-compat');
    this.elDiff = root.querySelector('#rh-diff');
    this.elPause = root.querySelector('#rh-pause-screen');
    this.elResult = root.querySelector('#rh-result');
    this.elSettings = root.querySelector('#rh-settings-body');
    this._renderSettings();
    this._resize();
  }

  _renderSettings() {
    if (!this.elSettings) return;
    const s = this.settings;
    const row = (key, label, fmt) => {
      const [min, max, step] = SETTING_RANGE[key];
      return `<div class="rh-row"><label>${label}</label>`
        + `<input type="range" data-set="${key}" min="${min}" max="${max}" step="${step}" value="${s[key]}">`
        + `<span class="val" id="rh-set-${key}">${fmt(s[key])}</span></div>`;
    };
    this.elSettings.innerHTML =
      row('offsetMs', '判定偏移', v => (v > 0 ? '+' : '') + Math.round(v) + 'ms')
      + row('judgeLine', '判定线位置', v => Math.round(v * 100) + '%')
      + row('noteSize', '音符大小', v => Number(v).toFixed(2) + 'x')
      + row('musicVolume', '音乐音量', v => Math.round(v * 100) + '%')
      + row('sfxVolume', '打击音量', v => Math.round(v * 100) + '%')
      + `<div class="rh-row"><label>镜像轨道</label><input type="checkbox" id="rh-set-mirror" ${s.mirror ? 'checked' : ''}></div>`
      + `<div class="rh-row"><label>自适应难度</label><input type="checkbox" id="rh-set-adaptive" ${s.adaptive !== false ? 'checked' : ''}></div>`
      + `<div class="rh-row" style="color:#7f9ab3;font-size:10px;line-height:1.6">音符速度固定，不提供调节；难度只改变激活的谱面层。</div>`;
    this.elSettings.querySelectorAll('[data-set]').forEach(el => {
      el.addEventListener('input', () => {
        const key = el.dataset.set;
        s[key] = Number(el.value);
        const fmt = {
          offsetMs: v => (v > 0 ? '+' : '') + Math.round(v) + 'ms',
          judgeLine: v => Math.round(v * 100) + '%',
          noteSize: v => Number(v).toFixed(2) + 'x',
          musicVolume: v => Math.round(v * 100) + '%',
          sfxVolume: v => Math.round(v * 100) + '%',
        }[key];
        const out = document.getElementById('rh-set-' + key);
        if (out) out.textContent = fmt ? fmt(s[key]) : String(s[key]);
        if (key === 'musicVolume' || key === 'sfxVolume') this._audio.setVolumes(s);
        saveSettings(s);
      });
    });
    const mirror = this.elSettings.querySelector('#rh-set-mirror');
    if (mirror) mirror.addEventListener('change', () => { s.mirror = !!mirror.checked; saveSettings(s); });
    const adaptive = this.elSettings.querySelector('#rh-set-adaptive');
    if (adaptive) adaptive.addEventListener('change', () => { s.adaptive = !!adaptive.checked; saveSettings(s); });
  }

  _bind() {
    this._onKeyDown = (ev) => {
      if (this.open || this._result) ev.stopImmediatePropagation();
      if (!this.open || this._finished) return;
      if (ev.key === 'Escape') { ev.preventDefault(); this._togglePause(); return; }
      if (this.paused) return;
      const k = String(ev.key || '').toLowerCase();
      const keys = this.lanes === 7 ? KEY7 : KEY6;
      const lane = keys.indexOf(k);
      if (lane < 0) return;
      ev.preventDefault();
      if (ev.repeat) return;
      this._pressLane(lane, 'key');
    };
    this._onKeyUp = (ev) => {
      if (this.open || this._result) ev.stopImmediatePropagation();
      if (!this.open) return;
      const k = String(ev.key || '').toLowerCase();
      const keys = this.lanes === 7 ? KEY7 : KEY6;
      const lane = keys.indexOf(k);
      if (lane >= 0) this._releaseLane(lane);
    };
    window.addEventListener('keydown', this._onKeyDown, true);
    window.addEventListener('keyup', this._onKeyUp, true);
    this._stopProp = (ev) => { if (this.open) ev.stopPropagation(); };
    this.root.addEventListener('pointerdown', this._stopProp);
    this._onResize = () => { try { this._resize(); } catch (_) {} };
    window.addEventListener('resize', this._onResize);

    const mapX = (clientX) => {
      const r = this.canvas.getBoundingClientRect();
      const x = clientX - r.left;
      const geo = this._laneGeo();
      if (x < geo.left - 28 || x > geo.right + 28) return -1;
      let best = 0, bestD = Infinity;
      for (let i = 0; i < this.lanes; i++) {
        const d = Math.abs(x - geo.bottomCenter[i]);
        if (d < bestD) { bestD = d; best = i; }
      }
      return best;
    };
    this.canvas.addEventListener('pointerdown', (ev) => {
      if (!this.open || this.paused || this._finished) return;
      ev.preventDefault(); ev.stopPropagation();
      const lane = mapX(ev.clientX);
      if (lane < 0) return;
      this._pointerLanes.set(ev.pointerId, lane);
      try { this.canvas.setPointerCapture(ev.pointerId); } catch (_) {}
      this._pressLane(lane, 'touch');
    });
    const endPointer = (ev) => {
      const lane = this._pointerLanes.get(ev.pointerId);
      if (lane === undefined) return;
      this._pointerLanes.delete(ev.pointerId);
      this._releaseLane(lane);
    };
    this.canvas.addEventListener('pointerup', endPointer);
    this.canvas.addEventListener('pointercancel', endPointer);
    this.canvas.addEventListener('lostpointercapture', endPointer);

    const closePause = this.root.querySelector('#rh-resume');
    if (closePause) closePause.onclick = () => this._setPaused(false);
    const restart = this.root.querySelector('#rh-restart');
    if (restart) restart.onclick = () => this.restart();
    const quit = this.root.querySelector('#rh-quit');
    if (quit) quit.onclick = () => { this.elPause.classList.remove('on'); this.paused = false; this._finish('interrupted'); };
    const resetSet = this.root.querySelector('#rh-reset-settings');
    if (resetSet) resetSet.onclick = () => {
      this.settings = Object.assign({}, DEFAULT_SETTINGS);
      saveSettings(this.settings);
      this._renderSettings();
      this._audio.setVolumes(this.settings);
    };
    const pauseBtn = this.root.querySelector('#rh-pause');
    if (pauseBtn) pauseBtn.onclick = () => this._togglePause();
    const close = this.root.querySelector('#rh-close');
    if (close) close.onclick = () => this._closeResult();
    const again = this.root.querySelector('#rh-again');
    if (again) again.onclick = () => this.restart();
  }

  /* ===================== 生命周期 ===================== */
  async start() {
    if (this.open) return;
    this.app?.engine?.input?.releaseAll();
    this.open = true;
    this.paused = false;
    this._finished = false;
    this._result = null;
    this._pauseFallbackTs = 0;
    this.effects = [];
    this.sparks = [];
    this.elResult.classList.remove('on');
    this.elPause.classList.remove('on');
    this.root.classList.add('on');
    this.root.classList.remove('rh-result-on');
    document.body.classList.add('rhythm-active');
    document.getElementById('hud')?.classList.add('rhythm-hide');
    this._resetScore();
    this.bubble = { text: this.cfg.quote[0], ttl: 4 };
    this._nextTalk = 11;
    this._resize();
    const audio = this._audio;
    const audible = await audio.start({ bpm: this.chart.bpm, duration: this.duration });
    if (!this.open || this._finished) return;
    if (audio !== this._audio) return;
    if (this.paused) {
      this._pauseFallbackTs = performance.now() / 1000;
      audio.suspend();
    }
    if (!audible) this.bubble = {text:'当前为静音演奏，跟随下落的音符拍击。',ttl:5};
    this._audio.update();
    this._lastTs = 0;
    this._loop();
  }

  restart() {
    if (this._raf) cancelAnimationFrame(this._raf);
    this._raf = null;
    this.open = false;
    this._audio.stop();
    this._audio = new RhythmAudio(this.settings);
    return this.start();
  }

  _resetScore() {
    this.score = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.stats = { perfect: 0, excellent: 0, good: 0, miss: 0 };
    this.health = 100;
    this.atmosphere = 0;
    this.compatibility = 0;
    this.skillTier = 0;
    this.recent = [];
    this.fever = false;
    this.shake = 0;
    this.hitFlash = 0;
    this.laneFlash = new Array(this.lanes).fill(0);
    this._lastTierBeat = 0;
    this._tierCd = 0;
    this._badSince = 0;
    this._nextTalk = 0;
    this._lowSkillHinted = false;
    this.hitPulse = 0;
    this.blush = 0;
    this.bubble = null;
    this._pointerLanes.clear();
    this.root.classList.remove('fever-on');
    for (const n of this.notes) {
      n.judged = false; n.holding = false; n.broken = false; n.completed = false; n.skipped = false;
      n.grade = ''; n.holdStart = 0; n.lastTick = 0;
    }
    this._renderHud(true);
  }

  _loop() {
    if (!this.open || this._finished) return;
    this._raf = requestAnimationFrame((ts) => {
      if (!this.open || this._finished) return;
      this._audio.update();
      const now = this._audio.time();
      const dt = this._lastTs ? Math.min(0.05, (ts - this._lastTs) / 1000) : 0.016;
      this._lastTs = ts;
      if (!this.paused) this._update(now, dt);
      this._draw(now, dt);
      this._loop();
    });
  }

  _noteActive(n) {
    if (n.skipped) return false;
    if (!this.settings.adaptive) return true;
    return (n.tier || 0) <= this.skillTier;
  }

  _updateAdaptive(now) {
    if (!this.settings.adaptive) { this.skillTier = 2; this._renderHud(); return; }
    const arr = this.recent.slice(-16);
    if (arr.length < 10) return;
    const avg = arr.reduce((a, b) => a + b, 0) / arr.length;
    if (this._tierCd > 0) { this._tierCd--; return; }
    if (avg >= 0.84 && this.atmosphere >= 40 && this.health > 50 && this.skillTier < 2) {
      this.skillTier++;
      // ★ 升层不是把“已经在落下的音符”突然点亮。
      //   新层里 2 秒内就要到判定线的音符直接跳过，避免出现即 miss。
      for (const n of this.notes) {
        if (n.judged || n.holding || n.skipped) continue;
        if ((n.tier || 0) !== this.skillTier) continue;
        if (n.time - now < 2.0) n.skipped = true;
      }
      // 4 个评估周期（16 拍）才允许再升一层，避免新手刚适应就被推到下一层。
      this._tierCd = 4;
      this.effects.push({ type: 'empty', lane: this.lanes - 1, ttl: 0.3, max: 0.3, x: 0, y: 0 });
      this.bubble = { text: this.skillTier >= 2 ? '跟得上。那就再快一点。' : '可以。再加一层。', ttl: 2.2 };
    } else if ((avg < 0.55 || this.health < 34) && this.skillTier > 0) {
      this.skillTier--;
      this._tierCd = 3;
      this.bubble = { text: '慢一点。先把拍子踩稳。', ttl: 2.2 };
      if (!this._lowSkillHinted) {
        this._lowSkillHinted = true;
        if (this.app && this.app.world && this.app.world._hint) this.app.world._hint('谱面已简化：只保留核心拍。', 'y');
      }
    }
    this._renderHud();
  }

  _update(now, dt) {
    const offset = (this.settings.offsetMs || 0) / 1000;
    const missSec = JUDGE.miss / 1000;
    this.hitPulse = Math.max(0, this.hitPulse - dt * 3.2);
    this.shake = Math.max(0, this.shake - dt * 5.0);
    this.hitFlash = Math.max(0, this.hitFlash - dt * 6.0);
    for (let i = 0; i < this.laneFlash.length; i++) this.laneFlash[i] = Math.max(0, this.laneFlash[i] - dt * 6.0);
    this.blush = Math.max(0, this.blush - dt * 0.6);
    if (this.bubble) { this.bubble.ttl -= dt; if (this.bubble.ttl <= 0) this.bubble = null; }

    // 自适应难度按“每 4 拍”评估一次，不做逐音符跳变。
    const beat = this._audio.beat();
    if (beat - this._lastTierBeat >= 4) {
      this._lastTierBeat = beat;
      this._updateAdaptive(now);
    }
    // FEVER：氛围 + 连击都够才进入，掉下去就退出。
    if (!this.fever && this.atmosphere >= 75 && this.combo >= 20 && this.health > 35) {
      this.fever = true;
      this.shake = Math.max(this.shake, 0.6);
      this.bubble = { text: 'FEVER。别停。', ttl: 2.6 };
      this.root.classList.add('fever-on');
    } else if (this.fever && (this.atmosphere < 55 || this.combo < 10 || this.health < 25)) {
      this.fever = false;
      this.root.classList.remove('fever-on');
    }
    // 桌宠偶尔说话，不是只在连击里程碑。
    if (now > this._nextTalk) {
      const q = this.cfg.quote[Math.floor(Math.random() * this.cfg.quote.length)];
      this.bubble = { text: q, ttl: 2.8 };
      this._nextTalk = now + 10 + Math.random() * 6;
    }

    for (const n of this.notes) {
      const hitTime = n.time + offset;
      if (n.completed || n.broken) continue;
      if (!n.holding && !this._noteActive(n)) continue;
      if (n.holding) {
        if (now - n.lastTick > 0.11) {
          n.lastTick = now;
          this.score += 18;
          this.atmosphere = clamp(this.atmosphere + 0.4, 0, 100);
          // 长按不是“按住等结束”：判定线持续跳、轨道持续亮，手感是连续的。
          this.hitPulse = Math.max(this.hitPulse, 0.42);
          const screenLane = this.settings.mirror ? this.lanes - 1 - n.lane : n.lane;
          if (this.laneFlash[screenLane] !== undefined) this.laneFlash[screenLane] = Math.max(this.laneFlash[screenLane], 0.45);
          this.shake = Math.max(this.shake, 0.12);
        }
        if (now >= hitTime + n.hold) {
          n.completed = true;
          n.holding = false;
          // 按下时已经记过 grade/连击；这里只给“按满”的额外奖励，不重复计数。
          this.score += GRADE_VALUE.excellent * 0.6;
          this.compatibility += 1.0;
          this._burst(n.lane, 'excellent', 0, true);
          this._audio.playHit('excellent');
          this._renderHud();
        }
        continue;
      }
      if (n.judged) continue;
      // 过晚：miss。红色虚线 + 断连。
      if (now - hitTime > missSec) {
        n.judged = true;
        n.grade = 'miss';
        this.stats.miss++;
        this.recent.push(0);
        if (this.recent.length > 24) this.recent.shift();
        this.combo = 0;
        this.health = Math.max(0, this.health - 2.2);
        this.atmosphere = clamp(this.atmosphere - 2.5, 0, 100);
        this.compatibility -= 1.2;
        this.shake = Math.max(this.shake, 0.35);
        this._burst(n.lane, 'miss', 0, false);
        this._audio.playMiss();
        try { if (typeof navigator !== 'undefined' && navigator.vibrate) navigator.vibrate(18); } catch (_) {}
        if (this.stats.miss % 8 === 0) this.bubble = { text: '别急。先听鼓。', ttl: 2.2 };
        this._renderHud();
        if (this.health <= 0) { this._finish('interrupted'); return; }
      }
    }
    // ★ 低水平不是被羞辱：先自动简化；简化后仍然打不动，就安静地提前结束。
    const accNow = accuracyOf(this.stats);
    if (now > 18 && ((accNow < 48 && this.health < 36) || (this.stats.miss >= 28 && accNow < 55))) {
      this._badSince += dt;
      if (this._badSince > 4.5) {
        this.bubble = { text: '今天先到这里。拍子还在。', ttl: 3 };
        this._finish('interrupted');
        return;
      }
    } else {
      this._badSince = 0;
    }
    if (now > this.duration + 1.2) { this._finish('complete'); return; }
  }

  _renderHud(force) {
    const acc = accuracyOf(this.stats);
    if (this.elScore) this.elScore.textContent = String(Math.round(this.score));
    if (this.elAcc) this.elAcc.textContent = acc.toFixed(1) + '%';
    if (this.elHealth) this.elHealth.style.width = clamp(this.health, 0, 100) + '%';
    if (this.elAtmo) this.elAtmo.textContent = String(Math.round(this.atmosphere));
    if (this.elAtmoFill) this.elAtmoFill.style.width = Math.round(clamp(this.atmosphere, 0, 100) * 0.78) + 'px';
    if (this.elFeverFill) this.elFeverFill.style.width = Math.round(clamp(this.compatibility / 40 * 100, 0, 100) * 0.78) + 'px';
    if (this.elCompat) this.elCompat.textContent = String(Math.round(this.baseCompat + this.compatibility));
    if (this.elDiff) this.elDiff.textContent = '谱面 Lv' + (this.skillTier + 1) + (this.fever ? ' · FEVER' : '');
  }

  _pressLane(lane, source) {
    if (!this.open || this.paused || this._finished) return;
    if (this.settings.mirror) lane = this.lanes - 1 - lane;
    const now = this._audio.time();
    const offset = (this.settings.offsetMs || 0) / 1000;
    let best = null, bestDelta = Infinity;
    for (const n of this.notes) {
      if (n.judged || n.holding || n.completed || n.broken || n.lane !== lane) continue;
      if (!this._noteActive(n)) continue;
      const delta = (now - (n.time + offset)) * 1000;
      if (Math.abs(delta) > JUDGE.good) continue;
      if (Math.abs(delta) < bestDelta) { best = n; bestDelta = Math.abs(delta); }
    }
    if (!best) {
      // 空击：不算 miss，但断连击、扣一点氛围，给一条短暂红色轨道线。
      this.combo = 0;
      this.atmosphere = clamp(this.atmosphere - 1.0, 0, 100);
      this.effects.push({ type: 'empty', lane, ttl: 0.18, max: 0.18, x: 0, y: 0 });
      this._renderHud();
      return;
    }
    const deltaMs = (now - (best.time + offset)) * 1000;
    const j = judgeDelta(deltaMs);
    const grade = j.grade === 'miss' ? 'good' : j.grade;
    best.judged = true;
    best.grade = grade;
    if (!best.hold) {
      this._award(grade, lane, deltaMs, false);
    } else {
      best.holding = true;
      best.holdStart = now;
      best.lastTick = now;
      this._award(grade, lane, deltaMs, true);
    }
  }

  _releaseLane(lane) {
    if (!this.open || this.paused || this._finished) return;
    if (this.settings.mirror) lane = this.lanes - 1 - lane;
    const now = this._audio.time();
    for (const n of this.notes) {
      if (!n.holding || n.broken || n.completed || n.lane !== lane) continue;
      const tail = n.time + (this.settings.offsetMs || 0) / 1000 + n.hold;
      if (now < tail - 0.14) {
        n.broken = true;
        n.holding = false;
        this.stats.miss++;
        this.combo = 0;
        this.health = Math.max(0, this.health - 1.6);
        this.compatibility -= 0.8;
        this._burst(lane, 'miss', 0, false);
        this._audio.playMiss();
        this._renderHud();
      }
      return;
    }
  }

  _award(grade, lane, deltaMs, isHold) {
    const feverMul = this.fever ? 1.5 : 1;
    const value = (GRADE_VALUE[grade] || 0) * feverMul;
    const early = deltaMs < 0;
    this.score += value;
    this.stats[grade] = (this.stats[grade] || 0) + 1;
    const skillVal = grade === 'perfect' ? 1 : grade === 'excellent' ? 0.8 : grade === 'good' ? 0.5 : 0;
    this.recent.push(skillVal);
    if (this.recent.length > 24) this.recent.shift();
    if (grade === 'miss') {
      this.combo = 0;
    } else {
      this.combo++;
      this.maxCombo = Math.max(this.maxCombo, this.combo);
      this.atmosphere = clamp(this.atmosphere + (grade === 'perfect' ? 2.4 : grade === 'excellent' ? 1.8 : 1.1), 0, 100);
      const gain = grade === 'perfect' ? 1.5 : grade === 'excellent' ? 1.1 : 0.7;
      this.compatibility += gain;
      this.health = Math.min(100, this.health + (grade === 'perfect' ? 0.5 : 0.2));
      this.blush = Math.min(1, this.blush + (grade === 'perfect' ? 0.16 : 0.08));
      this._audio.playHit(grade);
      if (this.combo > 0 && this.combo % 15 === 0) {
        const q = this.cfg.quote[Math.floor(Math.random() * this.cfg.quote.length)];
        this.bubble = { text: q, ttl: 2.4 };
      }
    }
    // ★ 打击感：不是只有一个小圈。命中会震屏、闪轨道、闪屏、加大的碎屑。
    this.hitPulse = 1;
    this.shake = Math.max(this.shake, grade === 'perfect' ? 0.85 : grade === 'excellent' ? 0.5 : 0.25);
    this.hitFlash = Math.max(this.hitFlash, grade === 'perfect' ? 0.55 : 0.25);
    // lane 是谱面原始轨道；特效绘制时再镜像。轨道闪光/桌宠朝向用屏幕轨道。
    const screenLane = this.settings.mirror ? this.lanes - 1 - lane : lane;
    if (this.laneFlash[screenLane] !== undefined) this.laneFlash[screenLane] = 1;
    this.lastLane = screenLane;
    this.lastGrade = grade;
    this._burst(lane, grade, deltaMs, isHold);
    try {
      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        navigator.vibrate(grade === 'perfect' ? 12 : grade === 'excellent' ? 8 : 5);
      }
    } catch (_) {}
    this._renderHud();
  }

  _burst(lane, grade, deltaMs, isHold) {
    const color = GRADE_COLOR[grade] || '#ffffff';
    this.effects.push({
      type: grade, lane, ttl: grade === 'miss' ? 0.62 : 0.55, max: grade === 'miss' ? 0.62 : 0.55,
      early: deltaMs < 0, delta: deltaMs, hold: !!isHold,
      big: grade === 'perfect' || this.fever,
    });
    const n = grade === 'perfect' ? 26 : grade === 'excellent' ? 16 : grade === 'good' ? 9 : 14;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 60 + Math.random() * 220;
      this.sparks.push({
        lane, x: 0, y: 0, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40,
        ttl: 0.45 + Math.random() * 0.45, max: 0.9, color, size: 2 + Math.random() * 3.6,
      });
    }
  }

  _setPaused(paused) {
    if (this._finished || this.paused === !!paused) return;
    this.paused = !!paused;
    this.elPause.classList.toggle('on', this.paused);
    // 用 suspend/resume 保留 AudioContext 时钟；stop/restart 会让谱面回到 0 秒。
    if (this.paused) {
      this._pauseFallbackTs = performance.now() / 1000;
      this._audio.suspend();
    } else {
      if (this._pauseFallbackTs) {
        this._audio.shiftClock(performance.now() / 1000 - this._pauseFallbackTs);
        this._pauseFallbackTs = 0;
      }
      this._audio.resume();
      this._lastTs = 0;
    }
  }

  _togglePause() {
    if (this._finished) return;
    this._setPaused(!this.paused);
  }

  /* ===================== 绘制 ===================== */
  _resize() {
    if (!this.canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this._w = window.innerWidth;
    this._h = window.innerHeight;
    this.canvas.width = Math.floor(this._w * dpr);
    this.canvas.height = Math.floor(this._h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  _laneGeo() {
    const w = this._w || 800, h = this._h || 600;
    const mascot = w >= 760;
    const left = mascot ? w * 0.24 : 14;
    const right = w - 14;
    const laneW = (right - left) / this.lanes;
    const topInset = laneW * 0.18;
    const topCenter = [], bottomCenter = [], topX = [];
    for (let i = 0; i < this.lanes; i++) {
      const bottom = left + laneW * (i + 0.5);
      const top = left + topInset + (laneW - topInset * 2) * (i + 0.5);
      topCenter.push(top); bottomCenter.push(bottom);
      topX.push(top);
    }
    return {
      left, right, laneW, mascot,
      topCenter, bottomCenter,
      topY: h * 0.13,
      judgeY: h * clamp(this.settings.judgeLine, 0.62, 0.86),
      laneLeft: i => left + laneW * i,
    };
  }

  _draw(now, dt = 0.016) {
    const ctx = this.ctx;
    if (!ctx) return;
    // 暂停时 _update 不跑，震屏/闪光要在这里归零，否则暂停画面会一直抖。
    if (this.paused) {
      this.shake = 0; this.hitFlash = 0;
      for (let i = 0; i < this.laneFlash.length; i++) this.laneFlash[i] = 0;
    }
    const w = this._w, h = this._h;
    const geo = this._laneGeo();
    const beat = this._audio.beat();
    const pulse = Math.max(0, Math.sin(beat * Math.PI));
    ctx.clearRect(0, 0, w, h);

    // 背景：径向光 + 呼吸 + 细星点。
    const bg = ctx.createRadialGradient(w * 0.5, h * 0.42, 20, w * 0.5, h * 0.42, Math.max(w, h) * 0.72);
    bg.addColorStop(0, 'rgba(34,24,54,0.9)');
    bg.addColorStop(0.55, 'rgba(8,8,14,0.96)');
    bg.addColorStop(1, 'rgba(2,3,6,1)');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    ctx.save();
    ctx.globalAlpha = 0.10 + pulse * 0.10;
    const rg = ctx.createRadialGradient(w * 0.5, geo.judgeY, 10, w * 0.5, geo.judgeY, w * 0.55);
    rg.addColorStop(0, this.cfg.color);
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();

    // 轨道只保留极淡的边界：现代音游多数不再画“固定音轨”，
    // 但端游仍需要落点提示，所以压到几乎只剩一条呼吸线。
    ctx.save();
    const shx = (Math.random() * 2 - 1) * this.shake * 10;
    const shy = (Math.random() * 2 - 1) * this.shake * 8;
    ctx.translate(shx, shy);
    for (let i = 0; i < this.lanes; i++) {
      const topHalf = geo.laneW * 0.32;
      const bottomHalf = geo.laneW * 0.46;
      const flash = this.laneFlash[i] || 0;
      if (flash > 0.01) {
        ctx.beginPath();
        ctx.moveTo(geo.topCenter[i] - topHalf, geo.topY);
        ctx.lineTo(geo.topCenter[i] + topHalf, geo.topY);
        ctx.lineTo(geo.bottomCenter[i] + bottomHalf, geo.judgeY + 30);
        ctx.lineTo(geo.bottomCenter[i] - bottomHalf, geo.judgeY + 30);
        ctx.closePath();
        ctx.fillStyle = LANE_COLORS[i % LANE_COLORS.length];
        ctx.globalAlpha = flash * 0.12;
        ctx.fill();
        ctx.globalAlpha = 1;
      }
      // 两条边界线，只画判定线附近的一小段：上半屏让音符“浮”着，不画固定轨道。
      const guideTop = geo.judgeY - Math.min(118, (geo.judgeY - geo.topY) * 0.46);
      const gk = clamp((guideTop - geo.topY) / Math.max(1, geo.judgeY - geo.topY), 0, 1);
      const gCenter = lerp(geo.topCenter[i], geo.bottomCenter[i], gk);
      const gHalf = geo.laneW * (0.32 + 0.14 * gk);
      ctx.strokeStyle = `rgba(150,190,230,${0.028 + (i === this.lastLane ? 0.025 : 0)})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(gCenter - gHalf, guideTop);
      ctx.lineTo(geo.bottomCenter[i] - bottomHalf, geo.judgeY + 30);
      ctx.moveTo(gCenter + gHalf, guideTop);
      ctx.lineTo(geo.bottomCenter[i] + bottomHalf, geo.judgeY + 30);
      ctx.stroke();
      // 按键字母：低亮度，不抢音符
      ctx.fillStyle = i === this.lastLane ? 'rgba(255,240,200,.62)' : 'rgba(180,210,240,.22)';
      ctx.font = '700 10px ui-monospace,monospace';
      ctx.textAlign = 'center';
      ctx.fillText((this.lanes === 7 ? KEY7 : KEY6)[i].toUpperCase(), geo.bottomCenter[i], geo.judgeY + 42);
    }

    // 判定线：金色/角色色渐变，命中时闪。
    const lineY = geo.judgeY;
    const lineGrd = ctx.createLinearGradient(geo.left, 0, geo.right, 0);
    lineGrd.addColorStop(0, 'rgba(255,207,107,.12)');
    lineGrd.addColorStop(0.5, `rgba(255,235,180,${0.52 + this.hitPulse * 0.4})`);
    lineGrd.addColorStop(1, 'rgba(255,207,107,.12)');
    ctx.save();
    ctx.shadowColor = this.fever ? 'rgba(255,190,80,1)' : 'rgba(255,210,120,.75)';
    ctx.shadowBlur = 16 + this.hitPulse * 22;
    ctx.strokeStyle = lineGrd;
    ctx.lineWidth = 2.6 + this.hitPulse * 1.6;
    ctx.beginPath();
    ctx.moveTo(geo.left, lineY);
    ctx.lineTo(geo.right, lineY);
    ctx.stroke();
    ctx.restore();
    // 判定线下的暗带
    const under = ctx.createLinearGradient(0, lineY, 0, lineY + 34);
    under.addColorStop(0, 'rgba(255,220,150,.09)');
    under.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = under;
    ctx.fillRect(geo.left, lineY, geo.right - geo.left, 34);

    // 角色桌宠：画在轨道左侧，随拍呼吸。
    if (geo.mascot) this._drawMascot(ctx, w * 0.11, h * 0.62, Math.min(1.25, h / 620), now, beat);
    else this._drawMascot(ctx, 52, 104, 0.52, now, beat, true);

    // 音符
    const offset = (this.settings.offsetMs || 0) / 1000;
    const approach = APPROACH;
    for (const n of this.notes) {
      if (n.completed || n.broken) continue;
      if (!n.holding && !this._noteActive(n)) continue;
      if (!n.holding && n.judged && n.grade === 'miss' && now - (n.time + offset) > 1.2) continue;
      const remain = (n.time + offset) - now;
      if (remain > approach + 0.1) continue;
      if (remain < -0.6) continue;
      const lane = this.settings.mirror ? this.lanes - 1 - n.lane : n.lane;
      const y = lineY - (remain / approach) * (lineY - geo.topY);
      const la = this._laneAt(lane, y, geo);
      const col = LANE_COLORS[lane % LANE_COLORS.length];
      const tailY = n.hold ? lineY - (((n.time + offset + n.hold) - now) / approach) * (lineY - geo.topY) : y;

      // 长按条：跟着轨道透视走（不是一根垂直矩形），宽度与音头同比例。
      if (n.hold) {
        const bodyHead = n.holding ? lineY : y;
        const bodyTail = Math.min(tailY, bodyHead - 2);
        const hA = this._laneAt(lane, bodyHead, geo);
        const tA = this._laneAt(lane, bodyTail, geo);
        const hw = hA.width * 0.44, tw = tA.width * 0.44;
        ctx.save();
        ctx.globalAlpha = n.holding ? 0.92 : (n.judged && n.grade === 'miss' ? 0.2 : 0.40);
        const hg = ctx.createLinearGradient(0, bodyHead, 0, bodyTail);
        hg.addColorStop(0, col);
        hg.addColorStop(0.55, 'rgba(255,255,255,.18)');
        hg.addColorStop(1, 'rgba(255,255,255,.02)');
        ctx.beginPath();
        ctx.moveTo(hA.cx - hw, bodyHead);
        ctx.lineTo(tA.cx - tw, bodyTail);
        ctx.lineTo(tA.cx + tw, bodyTail);
        ctx.lineTo(hA.cx + hw, bodyHead);
        ctx.closePath();
        ctx.fillStyle = hg;
        ctx.fill();
        ctx.strokeStyle = col;
        ctx.lineWidth = n.holding ? 2.2 : 1.2;
        ctx.globalAlpha *= 0.8;
        ctx.stroke();
        // 长按内的流动高光
        if (n.holding) {
          ctx.globalAlpha = 0.45 + Math.sin(now * 18) * 0.18;
          ctx.strokeStyle = 'rgba(255,255,255,.75)';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(hA.cx, bodyHead);
          ctx.lineTo(tA.cx, bodyTail);
          ctx.stroke();
          // 按住时判定线上持续脉冲
          ctx.globalAlpha = 0.55;
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.ellipse(hA.cx, lineY, hA.width * 0.38, 4 + Math.sin(now * 16) * 1.5, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      ctx.save();
      if (n.judged && n.grade === 'miss') ctx.globalAlpha = 0.32;
      ctx.shadowColor = this.fever ? '#ffe08a' : col;
      ctx.shadowBlur = this.fever ? 18 : 10;
      const hgt = Math.max(9, 14 * (this.settings.noteSize || 1) * (0.85 + 0.15 * la.k));
      const headY = n.holding ? lineY : y;
      const hla = this._laneAt(lane, headY, geo);
      this._roundRect(ctx, hla.cx - hla.width / 2, headY - hgt / 2, hla.width, hgt, hgt / 2);
      const ng = ctx.createLinearGradient(hla.cx - hla.width / 2, 0, hla.cx + hla.width / 2, 0);
      ng.addColorStop(0, this.fever ? '#ffd36b' : col);
      ng.addColorStop(1, 'rgba(255,255,255,.95)');
      ctx.fillStyle = ng;
      ctx.fill();
      ctx.restore();
    }

    // 命中特效：环 / 碎屑 / 红色断轨。
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const e = this.effects[i];
      e.ttl -= dt;
      if (e.ttl <= 0) { this.effects.splice(i, 1); continue; }
      const u = 1 - e.ttl / e.max;
      const lane = this.settings.mirror ? this.lanes - 1 - e.lane : e.lane;
      const cx = geo.bottomCenter[lane];
      if (e.type === 'miss') {
        ctx.save();
        ctx.globalAlpha = (1 - u) * 0.95;
        ctx.strokeStyle = '#ff5a6a';
        ctx.lineWidth = 4;
        ctx.setLineDash([10, 7]);
        ctx.beginPath();
        ctx.moveTo(cx - geo.laneW * 0.46, lineY);
        ctx.lineTo(cx + geo.laneW * 0.46, lineY);
        ctx.stroke();
        ctx.setLineDash([]);
        // 下坠的红色断片，让 miss 有“掉下去”的感觉
        ctx.globalAlpha = (1 - u) * 0.7;
        ctx.fillStyle = '#ff5a6a';
        for (let k = 0; k < 3; k++) {
          ctx.fillRect(cx - 10 + k * 8, lineY + u * 40 + k * 4, 5, 10);
        }
        ctx.restore();
      } else if (e.type !== 'empty') {
        const color = GRADE_COLOR[e.type] || '#fff';
        const r = 14 + u * 78;
        ctx.save();
        ctx.globalAlpha = (1 - u) * 0.95;
        ctx.strokeStyle = color;
        ctx.lineWidth = Math.max(1.2, 6 - u * 4.2);
        ctx.beginPath();
        ctx.arc(cx, lineY + (e.early ? -10 : 10), r, 0, Math.PI * 2);
        ctx.stroke();
        if (e.big || e.type === 'perfect') {
          ctx.globalAlpha = (1 - u) * 0.5;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(cx, lineY + (e.early ? -10 : 10), r * 0.62, 0, Math.PI * 2);
          ctx.stroke();
        }
        // 早/晚：一条短刻线偏移，替代文字
        ctx.globalAlpha = (1 - u) * 0.8;
        ctx.strokeStyle = e.early ? '#7fd0ff' : '#ffab66';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cx - 10, lineY + (e.early ? -16 : 16));
        ctx.lineTo(cx + 10, lineY + (e.early ? -16 : 16));
        ctx.stroke();
        ctx.restore();
      } else {
        ctx.save();
        ctx.globalAlpha = (1 - u) * 0.5;
        ctx.strokeStyle = 'rgba(255,150,150,.6)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cx - geo.laneW * 0.3, lineY - 18);
        ctx.lineTo(cx + geo.laneW * 0.3, lineY - 18);
        ctx.stroke();
        ctx.restore();
      }
    }

    // 碎屑
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.ttl -= dt;
      if (s.ttl <= 0) { this.sparks.splice(i, 1); continue; }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vy += 240 * dt;
      const lane = this.settings.mirror ? this.lanes - 1 - s.lane : s.lane;
      const cx = geo.bottomCenter[lane];
      const u = 1 - s.ttl / s.max;
      ctx.save();
      ctx.globalAlpha = 1 - u;
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(cx + s.x, lineY + s.y, s.size * (1 - u * 0.5), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 命中闪屏：整块屏幕极短的一层光，配合震屏形成“打到了”的实感。
    ctx.restore();
    if (this.hitFlash > 0.01) {
      ctx.save();
      ctx.globalAlpha = Math.min(0.28, this.hitFlash * 0.22);
      ctx.fillStyle = this.fever ? '#ffd36b' : '#fff3d0';
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }
    if (this.fever) {
      ctx.save();
      ctx.globalAlpha = 0.18 + Math.sin(beat * Math.PI) * 0.06;
      const fg = ctx.createLinearGradient(0, 0, 0, h);
      fg.addColorStop(0, 'rgba(255,190,80,.22)');
      fg.addColorStop(0.5, 'rgba(0,0,0,0)');
      fg.addColorStop(1, 'rgba(255,190,80,.16)');
      ctx.fillStyle = fg;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }

    // Combo / 判定不写字：只画一个按拍缩放的环与数字。
    if (this.combo >= 3) {
      const pop = 1 + this.hitPulse * 0.12;
      ctx.save();
      ctx.translate(w * 0.5, h * 0.24);
      ctx.scale(pop, pop);
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(255,240,200,.92)';
      ctx.font = '900 38px ui-monospace,monospace';
      ctx.shadowColor = 'rgba(255,190,80,.6)';
      ctx.shadowBlur = 18;
      ctx.fillText(String(this.combo), 0, 0);
      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(255,255,255,.35)';
      ctx.font = '700 10px ui-monospace,monospace';
      ctx.fillText('COMBO', 0, 16);
      ctx.restore();
    }

    // 设置/暂停时仍需画背景与角色；暂停层是 DOM。
    // 倒计时 / 开场提示
    if (now < this.chart.leadIn) {
      const left = Math.ceil(this.chart.leadIn - now);
      ctx.save();
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(255,235,190,.9)';
      ctx.font = '900 54px ui-monospace,monospace';
      ctx.globalAlpha = 0.5 + 0.5 * Math.abs(Math.sin(now * Math.PI));
      ctx.fillText(String(Math.max(1, left)), w * 0.5, h * 0.42);
      ctx.font = '10px ui-monospace,monospace';
      ctx.globalAlpha = 0.7;
      ctx.fillStyle = '#b9c8d8';
      ctx.fillText('准备 · ESC 暂停 / 设置', w * 0.5, h * 0.42 + 26);
      ctx.restore();
    }
  }

  _laneAt(lane, y, geo) {
    const k = clamp((y - geo.topY) / Math.max(1, geo.judgeY - geo.topY), 0, 1.25);
    return {
      cx: lerp(geo.topCenter[lane], geo.bottomCenter[lane], k),
      width: geo.laneW * (0.52 + 0.22 * k) * (this.settings.noteSize || 1),
      k,
    };
  }

  _roundRect(ctx, x, y, w, h, r) {
    const rr = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  _drawMascot(ctx, cx, baseY, scale, now, beat, small = false) {
    const c = this.cfg;
    const bob = Math.sin(beat * Math.PI) * (small ? 2 : 5);
    const breathe = Math.sin(now * 1.6) * 1.5;
    const lean = (this.lastLane - (this.lanes - 1) / 2) * 0.018;
    const happy = this.blush;
    const blink = (Math.sin(now * 1.7 + 1.2) > 0.985) ? 0.1 : 1;
    const arm = this.hitPulse;
    ctx.save();
    ctx.translate(cx, baseY + bob);
    ctx.scale(scale, scale * (c.tall || 1));
    ctx.rotate(lean);
    // 地面光
    const glow = ctx.createRadialGradient(0, 78, 4, 0, 78, 72);
    glow.addColorStop(0, `rgba(${happy > 0.2 ? '255,150,180' : '120,170,220'},.18)`);
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.ellipse(0, 80, 72, 14, 0, 0, Math.PI * 2); ctx.fill();
    // 身体
    ctx.fillStyle = c.cloth;
    this._roundRect(ctx, -25, 8, 50, 64, 18);
    ctx.fill();
    ctx.fillStyle = c.accent;
    this._roundRect(ctx, -8, 22, 16, 40, 6);
    ctx.fill();
    // 手臂
    ctx.strokeStyle = c.cloth;
    ctx.lineWidth = 9;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-24, 24); ctx.lineTo(-34 - arm * 8, 46 - arm * 10);
    ctx.moveTo(24, 24); ctx.lineTo(34 + arm * 8, 46 - arm * 10);
    ctx.stroke();
    // 头发后层
    ctx.fillStyle = c.hair2;
    ctx.beginPath(); ctx.ellipse(0, -18, 38, 42, 0, 0, Math.PI * 2); ctx.fill();
    // 脸
    ctx.fillStyle = c.skin;
    ctx.beginPath(); ctx.ellipse(0, -14, 28, 30, 0, 0, Math.PI * 2); ctx.fill();
    // 刘海
    ctx.fillStyle = c.hair;
    ctx.beginPath();
    ctx.arc(0, -24, 30, Math.PI, Math.PI * 2);
    ctx.lineTo(28, -8);
    ctx.quadraticCurveTo(12, -16, 0, -8);
    ctx.quadraticCurveTo(-12, -16, -28, -8);
    ctx.closePath();
    ctx.fill();
    // 呆毛/挑染
    ctx.strokeStyle = c.accent;
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(10, -50); ctx.quadraticCurveTo(22, -62, 18, -74); ctx.stroke();
    // 眼睛
    const eyeY = -10;
    for (const sx of [-11, 11]) {
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.ellipse(sx, eyeY, 6.5, 7.5 * blink, 0, 0, Math.PI * 2); ctx.fill();
      if (blink > 0.5) {
        ctx.fillStyle = c.eye;
        ctx.beginPath(); ctx.arc(sx + 1, eyeY + 1, 3.8, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#1a1420';
        ctx.beginPath(); ctx.arc(sx + 1, eyeY + 1, 1.8, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,.9)';
        ctx.beginPath(); ctx.arc(sx - 0.5, eyeY - 1.5, 1.2, 0, Math.PI * 2); ctx.fill();
      }
    }
    // 嘴：跟拍张合
    const mouth = 1.2 + Math.abs(Math.sin(beat * Math.PI)) * (small ? 1.6 : 2.6);
    ctx.fillStyle = 'rgba(120,60,70,.85)';
    ctx.beginPath(); ctx.ellipse(0, 4, 5.2, mouth, 0, 0, Math.PI * 2); ctx.fill();
    // 腮红
    if (happy > 0.05) {
      ctx.fillStyle = `rgba(255,120,150,${0.10 + happy * 0.28})`;
      ctx.beginPath(); ctx.ellipse(-18, 2, 7, 4, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(18, 2, 7, 4, 0, 0, Math.PI * 2); ctx.fill();
    }
    // 耳机/发饰
    ctx.strokeStyle = c.accent;
    ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.arc(0, -18, 33, -0.4, 0.4); ctx.stroke();
    ctx.restore();

    // 说话气泡：连击里程碑、FEVER、失误、以及每隔十来秒主动说一句。
    //   小屏也要说话：桌宠不是装饰。
    if (this.bubble) {
      const alpha = clamp(this.bubble.ttl / 0.5, 0, 1);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = (small ? 9 : 11) + 'px -apple-system,"PingFang SC",sans-serif';
      const tw = Math.min(small ? 130 : 210, ctx.measureText(this.bubble.text).width + 20);
      const bx = small ? cx + 16 : cx - tw / 2;
      const by = small ? baseY - 26 : baseY - 116 + bob;
      ctx.fillStyle = 'rgba(10,14,20,.9)';
      this._roundRect(ctx, bx, by, tw, small ? 22 : 26, 8); ctx.fill();
      ctx.strokeStyle = 'rgba(255,220,160,.38)'; ctx.lineWidth = 1; ctx.stroke();
      ctx.fillStyle = '#ffe8c0'; ctx.textAlign = 'center';
      ctx.fillText(this.bubble.text, small ? bx + tw / 2 : cx, by + (small ? 15 : 17));
      ctx.restore();
    }
  }

  /* ===================== 结算 ===================== */
  _finish(reason) {
    if (this._finished) return;
    this._finished = true;
    this.open = false;
    this.root.classList.remove('fever-on');
    if (this._raf) cancelAnimationFrame(this._raf);
    this._raf = null;
    this._audio.stop();
    const acc = accuracyOf(this.stats);
    const grade = reason === 'interrupted' ? '中断' : gradeOf(acc);
    const result = {
      character: this.characterId,
      compatibilityDelta: Math.round(reason === 'interrupted' ? Math.min(this.compatibility, -4) : this.compatibility),
      compatibilityTotal: Math.round(this.compatibility),
      atmosphere: Math.round(this.atmosphere),
      hits: (this.stats.perfect || 0) + (this.stats.excellent || 0) + (this.stats.good || 0),
      misses: this.stats.miss || 0,
      maxCombo: this.maxCombo,
      score: Math.round(this.score),
      accuracy: +acc.toFixed(1),
      grade,
      interrupted: reason === 'interrupted',
      counts: Object.assign({}, this.stats),
      line: reason === 'interrupted'
        ? (this.characterId === 'kate' ? '……你又急着往前跑了。先到这里吧。' : '气氛断了。下次再试。')
        : this.cfg.resultLine[Math.floor(Math.random() * this.cfg.resultLine.length)],
    };
    this._result = result;
    const q = (id) => this.root.querySelector(id);
    const set = (id, v) => { const el = q(id); if (el) el.textContent = v; };
    set('#rh-grade', grade);
    set('#rh-res-acc', acc.toFixed(1) + '%');
    set('#rh-res-combo', String(this.maxCombo));
    set('#rh-res-counts', `${this.stats.perfect || 0} / ${this.stats.excellent || 0} / ${this.stats.good || 0}`);
    set('#rh-res-miss', String(this.stats.miss || 0));
    set('#rh-res-compat', (result.compatibilityDelta >= 0 ? '+' : '') + result.compatibilityDelta);
    set('#rh-res-line', result.line);
    this.elResult.classList.add('on');
    // ★ 不要移除 root 的 on：结算层就在 root 里。旧版移除后整个 UI 隐藏，结果页看不见。
    this.root.classList.add('on', 'rh-result-on');
  }

  _closeResult() {
    if (!this._result) return;
    this.elResult.classList.remove('on');
    const result = this._result;
    this._result = null;
    this._destroyRoot();
    if (this.onFinish) this.onFinish(result);
  }

  _destroyRoot() {
    document.body.classList.remove('rhythm-active');
    document.getElementById('hud')?.classList.remove('rhythm-hide');
    try { this.root.remove(); } catch (_) {}
  }

  abort() {
    if (!this.open && !this._result) return;
    this._result = null;
    this._finished = true;
    this.open = false;
    this.root.classList.remove('fever-on');
    if (this._raf) cancelAnimationFrame(this._raf);
    this._raf = null;
    this._audio.stop();
    if (this.elPause) this.elPause.classList.remove('on');
    if (this.elResult) this.elResult.classList.remove('on');
    this._destroyRoot();
  }

  destroy() {
    this.abort();
    this.onFinish = null;
    if (this._onKeyDown) window.removeEventListener('keydown', this._onKeyDown, true);
    if (this._onKeyUp) window.removeEventListener('keyup', this._onKeyUp, true);
    if (this._onResize) window.removeEventListener('resize', this._onResize);
    if (this._stopProp) { try { this.root.removeEventListener('pointerdown', this._stopProp); } catch (_) {} }
    this.root?.remove();
  }
}

export function getRhythmCharacter(id) { return CHARACTER[id] || CHARACTER.default; }
