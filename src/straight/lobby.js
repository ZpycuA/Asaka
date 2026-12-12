/* ============================================================
   Straight 联机 · 大厅 UI
   ------------------------------------------------------------
   纯 DOM，无框架。构造时不碰 document，mount 时才建 DOM。
   负责昵称、服务器地址、建房/加入、玩家列表、聊天、脚本面板。
   房间列表持久化在 localStorage: LaiAsaka_StraightRooms_v1。
   ============================================================ */

import { ArenaView } from './arena.js';

const ROOMS_KEY = 'LaiAsaka_StraightRooms_v1';const NICK_KEY = 'LaiAsaka_StraightNick_v1';
const SERVER_KEY = 'LaiAsaka_StraightServer_v1';
const DEFAULT_SERVER = 'ws://127.0.0.1:8787';

const STATUS_TEXT = {
  idle: '离线',
  connecting: '连接中…',
  hosting: '本地房间 · 主机',
  joined: '已加入房间',
  playing: '对局进行中',
  migrated: '主机迁移',
  ended: '对局已结束',
  error: '连接错误',
};

function storageGet(key) {
  try {
    if (typeof localStorage === 'undefined') return null;
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function storageSet(key, value) {
  try {
    if (typeof localStorage === 'undefined') return false;
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

function textEl(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

const LOBBY_STYLE = `
.sx-lobby{--sx-bg:rgba(14,22,34,.95);--sx-panel:rgba(10,18,28,.88);--sx-line:rgba(105,170,235,.45);--sx-line-soft:rgba(105,170,235,.2);--sx-text:#cfe8ff;--sx-dim:#7f9fbe;--sx-accent:#63b3ff;--sx-good:#54d6a0;--sx-warn:#ffcc66;--sx-bad:#ff6b6b;background:var(--sx-bg);border:1px solid var(--sx-line);border-radius:12px;color:var(--sx-text);font:inherit;box-sizing:border-box;width:100%;height:100%;min-height:560px;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 18px 60px rgba(0,0,0,.55);backdrop-filter:blur(6px)}
.sx-lobby *{box-sizing:border-box}
.sx-lobby button,.sx-lobby input,.sx-lobby select,.sx-lobby textarea{font:inherit;color:inherit}
.sx-head{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:14px 18px;border-bottom:1px solid var(--sx-line);background:linear-gradient(180deg,rgba(20,42,66,.7),rgba(12,22,36,.35))}
.sx-brand{display:flex;align-items:center;gap:10px}
.sx-logo{display:grid;place-items:center;width:34px;height:34px;border:1px solid var(--sx-line);border-radius:8px;color:var(--sx-accent);font-weight:800;letter-spacing:1px;background:rgba(99,179,255,.08)}
.sx-brand b{display:block;font-size:14px;letter-spacing:2.4px}
.sx-brand small{display:block;color:var(--sx-dim);font-size:10px;letter-spacing:.6px;margin-top:2px}
.sx-status{display:flex;align-items:center;gap:7px;font-size:12px;color:var(--sx-dim);padding:5px 10px;border:1px solid var(--sx-line-soft);border-radius:20px;background:rgba(5,12,20,.5)}
.sx-dot{width:8px;height:8px;border-radius:50%;background:var(--sx-dim);box-shadow:0 0 8px currentColor}
.sx-status[data-state="hosting"] .sx-dot,.sx-status[data-state="playing"] .sx-dot{background:var(--sx-good)}
.sx-status[data-state="joined"] .sx-dot{background:var(--sx-accent)}
.sx-status[data-state="connecting"] .sx-dot,.sx-status[data-state="migrated"] .sx-dot{background:var(--sx-warn)}
.sx-status[data-state="error"] .sx-dot{background:var(--sx-bad)}
.sx-grid{display:grid;grid-template-columns:290px minmax(0,1fr);gap:12px;padding:12px;flex:1;min-height:0}
.sx-col{display:flex;flex-direction:column;gap:10px;min-height:0;overflow:auto}
.sx-card{background:var(--sx-panel);border:1px solid var(--sx-line-soft);border-radius:9px;padding:10px 12px}
.sx-card h3{margin:0 0 8px;font-size:11px;letter-spacing:1.6px;color:var(--sx-dim);font-weight:600;display:flex;justify-content:space-between;align-items:center}
.sx-card label{display:flex;flex-direction:column;gap:4px;margin-bottom:8px;font-size:10px;letter-spacing:.6px;color:var(--sx-dim)}
.sx-card input,.sx-card select,.sx-script textarea{background:rgba(3,9,16,.75);border:1px solid var(--sx-line-soft);border-radius:6px;padding:7px 9px;font-size:12px;outline:none;min-width:0}
.sx-card input:focus,.sx-card select:focus,.sx-script textarea:focus{border-color:var(--sx-line);box-shadow:0 0 0 2px rgba(99,179,255,.12)}
.sx-hint{font-size:10px;line-height:1.55;color:var(--sx-dim);margin:2px 0 6px}
.sx-tag{display:inline-flex;align-items:center;gap:4px;font-size:10px;letter-spacing:1px;padding:3px 8px;border-radius:4px;border:1px solid rgba(255,120,90,.5);background:rgba(255,90,60,.12);color:#ffb09c;width:max-content}
.sx-tag[data-type="pve"]{border-color:rgba(84,214,160,.5);background:rgba(84,214,160,.1);color:#8ff0c8}
.sx-tag.muted{border-color:var(--sx-line-soft);background:rgba(105,170,235,.06);color:var(--sx-dim)}
.sx-btn{appearance:none;border:1px solid var(--sx-line-soft);background:rgba(105,170,235,.08);color:var(--sx-text);border-radius:6px;padding:7px 10px;font-size:11px;letter-spacing:.8px;cursor:pointer;transition:background .15s,border-color .15s,transform .1s}
.sx-btn:hover{border-color:var(--sx-line);background:rgba(105,170,235,.16)}
.sx-btn:active{transform:translateY(1px)}
.sx-btn.primary{border-color:rgba(99,179,255,.6);background:rgba(99,179,255,.18);color:#dff1ff}
.sx-btn.danger{border-color:rgba(255,107,107,.55);background:rgba(255,107,107,.12);color:#ffd0d0}
.sx-btn.ghost{background:transparent;color:var(--sx-dim)}
.sx-btn:disabled{opacity:.45;cursor:not-allowed}
.sx-rooms{display:flex;flex-direction:column;gap:4px;max-height:150px;overflow:auto}
.sx-roomitem{display:flex;justify-content:space-between;gap:8px;width:100%;text-align:left;border:1px solid transparent;background:rgba(105,170,235,.05);border-radius:5px;padding:6px 7px;font-size:10px;color:var(--sx-dim);cursor:pointer}
.sx-roomitem:hover{border-color:var(--sx-line-soft);color:var(--sx-text)}
.sx-roomitem b{color:var(--sx-accent);font-weight:600;letter-spacing:1px}
.sx-empty{color:#5c7d9e;font-size:11px;text-align:center;padding:12px 6px;border:1px dashed var(--sx-line-soft);border-radius:6px}
.sx-main{min-width:0}
.sx-roomhead{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:8px}
.sx-roomhead .sx-label{font-size:10px;letter-spacing:1.6px;color:var(--sx-dim);margin-right:8px}
.sx-roomhead b{font-size:18px;letter-spacing:3px;color:var(--sx-accent)}
.sx-actions{display:flex;gap:6px;flex-wrap:wrap}
.sx-error{display:none;margin-top:8px;padding:7px 9px;border:1px solid rgba(255,107,107,.5);border-radius:5px;background:rgba(255,60,60,.12);color:#ffc4c4;font-size:11px;line-height:1.5}
.sx-error.show{display:block}
.sx-players{flex:1;min-height:150px;display:flex;flex-direction:column}
.sx-player-list{display:flex;flex-direction:column;gap:5px;overflow:auto;flex:1}
.sx-player{display:grid;grid-template-columns:minmax(80px,1.2fr) 60px minmax(60px,1fr) 50px 62px;gap:8px;align-items:center;padding:7px 8px;border:1px solid rgba(105,170,235,.12);border-radius:5px;background:rgba(5,12,20,.4);font-size:11px}
.sx-player.self{border-color:rgba(99,179,255,.5);background:rgba(99,179,255,.08)}
.sx-player.dead{opacity:.55}
.sx-pname{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.sx-pname .sx-you,.sx-pname .sx-bot{font-size:9px;padding:1px 4px;border-radius:3px;margin-left:4px;border:1px solid var(--sx-line-soft);color:var(--sx-dim)}
.sx-team{font-size:10px;color:var(--sx-dim)}
.sx-hp{height:5px;background:rgba(255,255,255,.08);border-radius:3px;overflow:hidden}
.sx-hp i{display:block;height:100%;background:linear-gradient(90deg,#54d6a0,#63b3ff);border-radius:3px}
.sx-ping{font-size:10px;color:var(--sx-dim);text-align:right}
.sx-ready{font-size:10px;text-align:right;color:var(--sx-dim)}
.sx-ready.on{color:var(--sx-good)}
.sx-chat{display:flex;flex-direction:column;min-height:150px}
.sx-chatlog{flex:1;min-height:80px;max-height:150px;overflow:auto;font-size:11px;line-height:1.65;padding:4px 2px}
.sx-chatlog .sx-sys{color:#5c7d9e}
.sx-chatlog .sx-line b{color:var(--sx-accent);font-weight:600;margin-right:5px}
.sx-chatlog .sx-line.event{color:var(--sx-warn)}
.sx-inputrow{display:flex;gap:6px;margin-top:6px}
.sx-inputrow input{flex:1}
.sx-script{margin:0 12px 12px;display:flex;flex-direction:column;gap:6px}
.sx-scripth{display:flex;align-items:center;gap:10px;justify-content:space-between}
.sx-scripth h3{margin:0;font-size:11px;letter-spacing:1.6px;color:var(--sx-dim)}
.sx-scripth span{flex:1;text-align:right;font-size:10px;color:#5c7d9e}
.sx-script textarea{width:100%;height:58px;resize:vertical;font-family:var(--mono,ui-monospace,monospace);font-size:11px;line-height:1.5}
.sx-script pre{margin:0;max-height:90px;overflow:auto;background:rgba(3,9,16,.75);border:1px solid var(--sx-line-soft);border-radius:6px;padding:7px 9px;font-family:var(--mono,ui-monospace,monospace);font-size:10px;line-height:1.55;color:#9fc4e8;white-space:pre-wrap;word-break:break-word}
.sx-foot{padding:7px 14px;border-top:1px solid var(--sx-line-soft);font-size:10px;color:#5c7d9e;text-align:center}
@media (max-width:820px){.sx-grid{grid-template-columns:1fr;overflow:auto}.sx-col{overflow:visible}.sx-lobby{min-height:0;height:100%;overflow:auto}.sx-player{grid-template-columns:minmax(80px,1fr) 54px minmax(50px,.8fr) 44px 56px;gap:5px}}
`;

export class StraightLobbyUI {
  constructor(app, rootEl) {
    this.app = app || null;
    this.online = app && app.net ? app : (app && app.online ? app.online : app);
    this.rootEl = rootEl || null;
    this.mounted = false;
    this.players = [];
    this.snapshot = null;
    this.status = 'idle';
    this.error = '';
    this._rooms = [];
    this._unsubs = [];
    this._renderTimer = null;
    this._errorTimer = null;
    this._wrapper = null;
    this._els = {};
    this._styleEl = null;
    this._chatLines = 0;
    this._scriptLines = 0;
    this._busy = false;
  }

  /* ----------------------------------------------------------
     生命周期
     ---------------------------------------------------------- */
  mount() {
    if (this.mounted) return this;
    const doc = this.rootEl?.ownerDocument
      || (typeof document !== 'undefined' ? document : null);
    if (!doc) throw new Error('StraightLobbyUI.mount 需要浏览器 document');

    let root = this.rootEl;
    if (typeof root === 'string') root = doc.getElementById(root);
    if (!root) {
      root = doc.createElement('div');
      root.style.width = '100%';
      root.style.height = '100%';
      (doc.body || doc.documentElement).appendChild(root);
      this._createdRoot = true;
    }
    this.rootEl = root;

    if (!doc.head.querySelector('style[data-straight-lobby]')) {
      this._styleEl = doc.createElement('style');
      this._styleEl.setAttribute('data-straight-lobby', '1');
      this._styleEl.textContent = LOBBY_STYLE;
      doc.head.appendChild(this._styleEl);
    }

    root.innerHTML = '';
    const wrapper = doc.createElement('div');
    wrapper.className = 'sx-lobby';
    wrapper.innerHTML = this._template();
    root.appendChild(wrapper);
    this._wrapper = wrapper;
    this._els = {};
    wrapper.querySelectorAll('[data-ref]').forEach((el) => {
      this._els[el.dataset.ref] = el;
    });

    this._rooms = this._loadRooms();
    this._fillStaticFields();
    this._bindDom();
    this._bindOnline();
    this.mounted = true;
    if (this._els.arenaHost) {
      this.arena = new ArenaView(this._els.arenaHost, this.online);
      this.arena.mount();
    }

    const net = this.online && this.online.net;
    if (net && net.getPlayers) this.players = net.getPlayers();
    if (this.online && this.online.status) this.status = this.online.status;
    this.refresh();
    return this;
  }

  unmount() {
    if (!this.mounted) return;
    if (this.arena) { try { this.arena.unmount(); } catch (_) {} this.arena = null; }
    for (const fn of this._unsubs) {
      try { fn(); } catch { /* ignore */ }
    }
    this._unsubs = [];
    if (this._renderTimer) clearTimeout(this._renderTimer);
    if (this._errorTimer) clearTimeout(this._errorTimer);
    this._renderTimer = null;
    this._errorTimer = null;
    if (this._wrapper && this._wrapper.parentNode) this._wrapper.parentNode.removeChild(this._wrapper);
    if (this._styleEl && this._styleEl.parentNode) this._styleEl.parentNode.removeChild(this._styleEl);
    if (this._createdRoot && this.rootEl && this.rootEl.parentNode) {
      this.rootEl.parentNode.removeChild(this.rootEl);
    }
    this._wrapper = null;
    this._styleEl = null;
    this._els = {};
    this._createdRoot = false;
    this.mounted = false;
  }

  refresh() {
    if (!this.mounted) return this;
    const net = this.online && this.online.net;
    if (net && typeof net.getPlayers === 'function') this.players = net.getPlayers();
    if (net && typeof net.getSnapshot === 'function') this.snapshot = net.getSnapshot();
    if (this.online && this.online.status) this.status = this.online.status;
    this._renderStatus();
    this._renderRoom();
    this._renderPlayers();
    this._renderRooms();
    this._renderModeOptions();
    return this;
  }

  /* ----------------------------------------------------------
     模板与字段
     ---------------------------------------------------------- */
  _template() {
    return `
      <header class="sx-head">
        <div class="sx-brand">
          <span class="sx-logo">S</span>
          <div><b>STRAIGHT ONLINE</b><small>联机大厅 · 主机权威 20Hz</small></div>
        </div>
        <div class="sx-status" data-state="idle" data-ref="statusBox">
          <span class="sx-dot"></span><span data-ref="statusText">离线</span>
        </div>
      </header>
      <div class="sx-grid">
        <aside class="sx-col sx-left">
          <section class="sx-card">
            <h3>玩家身份</h3>
            <label>昵称<input data-ref="nick" maxlength="24" autocomplete="off"></label>
            <label>服务器 URL<input data-ref="server" maxlength="200" spellcheck="false" autocomplete="off"></label>
            <div class="sx-hint">创建房间走本地回环；加入他人时填写真实 WebSocket 服务器。没有服务器会明确报错。</div>
          </section>
          <section class="sx-card">
            <h3>创建房间</h3>
            <label>模式<select data-ref="mode"></select></label>
            <div class="sx-tag" data-ref="modeTag" data-type="pvp">PVP</div>
            <label>机器人数量<input data-ref="bots" type="number" min="0" max="10" value="3"></label>
            <button class="sx-btn primary" data-ref="create">创建本地房间</button>
          </section>
          <section class="sx-card">
            <h3>加入房间</h3>
            <label>房间码<input data-ref="code" maxlength="16" placeholder="ABC123" autocomplete="off"></label>
            <button class="sx-btn" data-ref="join">加入房间</button>
          </section>
          <section class="sx-card">
            <h3>历史房间</h3>
            <div class="sx-rooms" data-ref="rooms"></div>
          </section>
        </aside>
        <main class="sx-col sx-main">
          <section class="sx-card">
            <div class="sx-roomhead">
              <div><span class="sx-label">ROOM</span><b data-ref="roomCode">—</b></div>
              <div class="sx-tag muted" data-ref="roomMode">未连接</div>
            </div>
            <div class="sx-actions">
              <button class="sx-btn" data-ref="ready">准备</button>
              <button class="sx-btn primary" data-ref="start">开始</button>
              <button class="sx-btn ghost" data-ref="leave">离开</button>
            </div>
            <div class="sx-error" data-ref="error"></div>
          </section>
          <section class="sx-card sx-players">
            <h3>玩家 <span data-ref="playerCount">0</span></h3>
            <div class="sx-player-list" data-ref="players"></div>
          </section>
          <section class="sx-card sx-chat">
            <h3>聊天</h3>
            <div class="sx-chatlog" data-ref="chatlog"><div class="sx-sys">连接后可以聊天。</div></div>
            <div class="sx-inputrow">
              <input data-ref="chat" maxlength="200" placeholder="输入消息，Enter 发送" autocomplete="off">
              <button class="sx-btn" data-ref="sendChat">发送</button>
            </div>
          </section>
        </main>
      </div>
      <section class="sx-card sx-arena-card">
        <h3>战术视图 <span>本地：WASD + 鼠标</span></h3>
        <div data-ref="arenaHost" style="display:none"></div>
        <div class="sx-hint">开始对局后这里变成可玩的俯视战场；它跑 NetGame 的主机权威快照，不是 3D 撤离地图。</div>
      </section>
      <section class="sx-card sx-script">
        <div class="sx-scripth">
          <h3>脚本 API</h3><span>window.AsakaStraight</span>
          <button class="sx-btn primary" data-ref="runScript">运行</button>
        </div>
        <textarea data-ref="script" spellcheck="false">api.chat('hello from script');</textarea>
        <pre data-ref="scriptLog">// 输出显示在这里</pre>
      </section>
      <footer class="sx-foot">没有服务器时请用“创建本地房间”：Loopback + 机器人会真实推进。</footer>
    `;
  }

  _fillStaticFields() {
    const net = this.online && this.online.net;
    this._els.nick.value = storageGet(NICK_KEY) || net?.name || '玩家';
    this._els.server.value = storageGet(SERVER_KEY) || DEFAULT_SERVER;
    this._renderModeOptions();
    if (net && net.roomCode) this._els.code.value = net.roomCode;
  }

  _renderModeOptions() {
    const select = this._els.mode;
    if (!select) return;
    const net = this.online && this.online.net;
    const registry = this.online && this.online.registry;
    const modes = registry ? registry.list() : [];
    if (modes.length === 0) return;
    const current = select.value || modes[0].id;
    const sameOptions = select.options.length === modes.length
      && [...select.options].every((option, index) => option.value === modes[index].id);
    if (!sameOptions) {
      select.innerHTML = '';
      for (const mode of modes) {
        const option = document.createElement('option');
        option.value = mode.id;
        option.textContent = `[${mode.type === 'pve' ? 'PVE' : 'PVP'}] ${mode.name}`;
        select.appendChild(option);
      }
    }
    if (modes.some((m) => m.id === current)) select.value = current;
    if (net && net.modeId && modes.some((m) => m.id === net.modeId)) select.value = net.modeId;
    this._updateModeTag();
  }

  _selectedMode() {
    const id = this._els.mode ? this._els.mode.value : 'pvp_dm';
    const registry = this.online && this.online.registry;
    return registry ? registry.get(id) : null;
  }

  _updateModeTag() {
    const mode = this._selectedMode();
    const tag = this._els.modeTag;
    if (!mode || !tag) return;
    tag.textContent = mode.type === 'pve' ? 'PVE 合作' : 'PVP 对抗';
    tag.dataset.type = mode.type;
    tag.title = `${mode.name} · 最多 ${mode.maxPlayers} 人 · ${Math.round(mode.durationSec / 60)} 分钟`;
  }

  /* ----------------------------------------------------------
     事件绑定
     ---------------------------------------------------------- */
  _bindDom() {
    const on = (el, event, fn) => {
      if (!el) return;
      el.addEventListener(event, fn);
      this._unsubs.push(() => el.removeEventListener(event, fn));
    };

    on(this._els.mode, 'change', () => this._updateModeTag());
    on(this._els.nick, 'change', () => storageSet(NICK_KEY, this._els.nick.value.trim().slice(0, 24)));
    on(this._els.server, 'change', () => storageSet(SERVER_KEY, this._els.server.value.trim()));
    on(this._els.create, 'click', () => this._onCreate());
    on(this._els.join, 'click', () => this._onJoin());
    on(this._els.code, 'keydown', (ev) => {
      if (ev.key === 'Enter') this._onJoin();
    });
    on(this._els.start, 'click', () => this._onStart());
    on(this._els.leave, 'click', () => this._onLeave());
    on(this._els.ready, 'click', () => this._onReady());
    on(this._els.sendChat, 'click', () => this._sendChat());
    on(this._els.chat, 'keydown', (ev) => {
      if (ev.key === 'Enter') this._sendChat();
    });
    on(this._els.runScript, 'click', () => this._runScript());
    on(this._els.rooms, 'click', (ev) => {
      const item = ev.target.closest('.sx-roomitem');
      if (!item) return;
      this._els.code.value = item.dataset.code || '';
      if (item.dataset.mode) {
        this._els.mode.value = item.dataset.mode;
        this._updateModeTag();
      }
    });
  }

  _bindOnline() {
    const online = this.online;
    if (!online || typeof online.on !== 'function') return;
    const sub = (event, fn) => {
      online.on(event, fn);
      if (typeof online.off === 'function') this._unsubs.push(() => online.off(event, fn));
    };

    sub('players', (players) => {
      this.players = Array.isArray(players) ? players : [];
      this._scheduleRender();
    });
    sub('snapshot', (snapshot) => {
      this.snapshot = snapshot;
      const net = online.net;
      if (net && typeof net.getPlayers === 'function') this.players = net.getPlayers();
      this._scheduleRender();
    });
    sub('status', (status) => {
      this.status = status || 'idle';
      this._renderStatus();
      this._renderRoom();
    });
    sub('chat', (msg) => {
      this._appendChat(msg);
    });
    sub('event', (ev) => {
      if (!ev) return;
      if (ev.kind === 'ended') this._appendSystem('对局结束');
      else this._appendEvent(ev);
      this._scheduleRender();
    });
    sub('ended', (result) => {
      const reason = result && result.reason ? `（${result.reason}）` : '';
      this._appendSystem(`对局结束${reason}`);
      this._scheduleRender();
    });
    sub('host-migrated', (info) => {
      this._appendSystem(info && info.self ? '主机已离开，你成为新主机' : `主机已迁移: ${info?.hostId || '未知'}`);
    });
    sub('error', (err) => {
      this._showError(err && err.message ? err.message : String(err));
    });
  }

  /* ----------------------------------------------------------
     动作
     ---------------------------------------------------------- */
  _readName() {
    return (this._els.nick.value || '').trim().slice(0, 24) || '玩家';
  }

  _readServer() {
    return (this._els.server.value || '').trim();
  }

  async _onCreate() {
    if (this._busy) return;
    const mode = this._els.mode.value;
    const bots = Math.max(0, Math.min(10, Number(this._els.bots.value) || 0));
    const name = this._readName();
    this._setBusy(true);
    try {
      // 创建房间固定走本地回环；WebSocket 服务器地址只用于加入他人
      await this.online.createRoom({ mode, bots, name, serverUrl: '' });
      const net = this.online.net;
      const room = {
        code: net.roomCode,
        mode: net.modeId,
        modeName: net.mode ? net.mode.name : mode,
        host: name,
        type: net.mode ? net.mode.type : 'pvp',
        maxPlayers: net.maxPlayers,
        local: true,
        createdAt: Date.now(),
      };
      this._saveRoom(room);
      this._els.code.value = room.code;
      this._appendSystem(`已创建本地房间 ${room.code}，机器人 ${bots} 个`);
      this.refresh();
    } catch (err) {
      this._showError(err && err.message ? err.message : String(err));
    } finally {
      this._setBusy(false);
    }
  }

  async _onJoin() {
    if (this._busy) return;
    const code = (this._els.code.value || '').trim().toUpperCase();
    if (!code) {
      this._showError('请输入房间码');
      return;
    }
    const name = this._readName();
    const serverUrl = this._readServer();
    this._setBusy(true);
    try {
      await this.online.joinRoom(code, { name, serverUrl });
      const net = this.online.net;
      this._saveRoom({
        code: net.roomCode,
        mode: net.modeId,
        modeName: net.mode ? net.mode.name : net.modeId,
        host: net.hostId || '',
        type: net.mode ? net.mode.type : 'pvp',
        local: !/^wss?:/i.test(serverUrl),
        createdAt: Date.now(),
      });
      this._appendSystem(`已加入房间 ${code}`);
      this.refresh();
    } catch (err) {
      this._showError(err && err.message ? err.message : String(err));
    } finally {
      this._setBusy(false);
    }
  }

  async _onStart() {
    try {
      this.online.start();
      this._appendSystem('主机已开始对局');
      this.refresh();
    } catch (err) {
      this._showError(err && err.message ? err.message : String(err));
    }
  }

  async _onLeave() {
    try {
      await this.online.leave();
      this.players = [];
      this.snapshot = null;
      this._appendSystem('已离开房间');
      this.refresh();
    } catch (err) {
      this._showError(err && err.message ? err.message : String(err));
    }
  }

  _onReady() {
    const net = this.online && this.online.net;
    if (!net) return;
    const self = net.getSelf && net.getSelf();
    const next = !(self && self.ready);
    try {
      net.ready(next);
      this._appendSystem(next ? '已准备' : '取消准备');
      this.refresh();
    } catch (err) {
      this._showError(err && err.message ? err.message : String(err));
    }
  }

  _sendChat() {
    const input = this._els.chat;
    const text = (input.value || '').trim();
    if (!text) return;
    try {
      const ok = this.online.chat(text);
      if (ok === false) {
        this._showError('当前未连接，消息未发送');
        return;
      }
      input.value = '';
    } catch (err) {
      this._showError(err && err.message ? err.message : String(err));
    }
  }

  async _runScript() {
    const api = this.online && this.online.api;
    if (!api || typeof api.runScript !== 'function') {
      this._showError('脚本 API 不可用');
      return;
    }
    const source = this._els.script.value || '';
    try {
      let result = api.runScript(source);
      if (result && typeof result.then === 'function') result = await result;
      this._appendScript(`> ${source.split('\n')[0].slice(0, 80)}`);
      this._appendScript(result === undefined ? 'undefined' : JSON.stringify(result, null, 2));
    } catch (err) {
      this._appendScript(`ERROR: ${err && err.message ? err.message : String(err)}`);
    }
  }

  _setBusy(busy) {
    this._busy = busy;
    for (const key of ['create', 'join']) {
      if (this._els[key]) this._els[key].disabled = busy;
    }
  }

  /* ----------------------------------------------------------
     渲染
     ---------------------------------------------------------- */
  _scheduleRender() {
    if (!this.mounted || this._renderTimer) return;
    this._renderTimer = setTimeout(() => {
      this._renderTimer = null;
      if (this.mounted) this.refresh();
    }, 120);
  }

  _renderStatus() {
    if (!this.mounted) return;
    const state = this.status || 'idle';
    const box = this._els.statusBox;
    if (box) box.dataset.state = state;
    if (this._els.statusText) this._els.statusText.textContent = STATUS_TEXT[state] || state;
    const connected = state === 'hosting' || state === 'joined' || state === 'playing';
    if (this._els.start) {
      const host = !!(this.online && this.online.net && this.online.net.isHost);
      this._els.start.disabled = !host || state === 'playing' || state === 'ended' || state === 'idle';
    }
    if (this._els.ready) this._els.ready.disabled = !connected;
    if (this._els.leave) this._els.leave.disabled = state === 'idle';
    if (this.arena) this.arena.setActive(state === 'playing');
  }

  _renderRoom() {
    if (!this.mounted) return;
    const net = this.online && this.online.net;
    const code = net && net.roomCode ? net.roomCode : '—';
    if (this._els.roomCode) this._els.roomCode.textContent = code;
    const tag = this._els.roomMode;
    if (!tag) return;
    if (!net || !net.mode) {
      tag.textContent = '未连接';
      tag.className = 'sx-tag muted';
      tag.removeAttribute('data-type');
      return;
    }
    const count = this.players.length;
    const max = net.maxPlayers || net.mode.maxPlayers || 0;
    tag.textContent = `${net.mode.name} · ${net.mode.type === 'pve' ? 'PVE' : 'PVP'} · ${count}/${max}`;
    tag.className = 'sx-tag';
    tag.dataset.type = net.mode.type;
  }

  _renderPlayers() {
    if (!this.mounted) return;
    const host = this._els.players;
    if (!host) return;
    if (this._els.playerCount) this._els.playerCount.textContent = String(this.players.length);
    host.innerHTML = '';
    if (this.players.length === 0) {
      host.appendChild(textEl('div', 'sx-empty', '大厅为空 — 创建本地房间或加入房间'));
      return;
    }

    const net = this.online && this.online.net;
    const mode = net && net.mode;
    const selfId = net && net.selfId;
    const teamNames = (mode && mode.teamNames) || {};
    const sorted = [...this.players].sort((a, b) => (a.joinOrder || 0) - (b.joinOrder || 0));

    for (const player of sorted) {
      const row = textEl('div', 'sx-player');
      if (player.id === selfId) row.classList.add('self');
      if (!player.alive) row.classList.add('dead');

      const nameEl = textEl('div', 'sx-pname', player.name || player.id);
      if (player.id === selfId) nameEl.appendChild(textEl('span', 'sx-you', '你'));
      if (player.bot) nameEl.appendChild(textEl('span', 'sx-bot', 'BOT'));
      row.appendChild(nameEl);

      row.appendChild(textEl('div', 'sx-team', teamNames[player.team] || player.team || '—'));

      const hp = textEl('div', 'sx-hp');
      const bar = document.createElement('i');
      const ratio = Math.max(0, Math.min(1, (player.hp || 0) / (player.maxHp || 100)));
      bar.style.width = `${Math.round(ratio * 100)}%`;
      if (ratio <= 0.3) bar.style.background = '#ff6b6b';
      hp.appendChild(bar);
      row.appendChild(hp);

      row.appendChild(textEl('div', 'sx-ping', `${player.latency || 0}ms`));
      const readyEl = textEl('div', `sx-ready${player.ready ? ' on' : ''}`, player.ready ? '已准备' : '未准备');
      row.appendChild(readyEl);
      host.appendChild(row);
    }
  }

  _renderRooms() {
    if (!this.mounted) return;
    const host = this._els.rooms;
    if (!host) return;
    host.innerHTML = '';
    if (this._rooms.length === 0) {
      host.appendChild(textEl('div', 'sx-empty', '暂无历史房间'));
      return;
    }
    for (const room of this._rooms.slice(0, 8)) {
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'sx-roomitem';
      item.dataset.code = room.code;
      item.dataset.mode = room.mode || '';
      const left = document.createElement('span');
      left.appendChild(textEl('b', '', room.code));
      left.appendChild(document.createTextNode(` ${room.modeName || room.mode || ''}`));
      item.appendChild(left);
      item.appendChild(textEl('span', '', room.local === false ? 'WS' : '本地'));
      host.appendChild(item);
    }
  }

  /* ----------------------------------------------------------
     日志与错误
     ---------------------------------------------------------- */
  _appendChat(msg) {
    if (!this.mounted || !msg || !msg.text) return;
    const log = this._els.chatlog;
    if (!log) return;
    const line = textEl('div', 'sx-line');
    line.appendChild(textEl('b', '', msg.name || msg.id || '玩家'));
    line.appendChild(document.createTextNode(msg.text));
    log.appendChild(line);
    this._trimLog(log, 80);
    log.scrollTop = log.scrollHeight;
  }

  _appendEvent(ev) {
    const text = `[${ev.kind}]${ev.playerId ? ` ${ev.playerId}` : ''}${ev.enemyId ? ` ${ev.enemyId}` : ''}`;
    this._appendSystem(text, 'event');
  }

  _appendSystem(text, extraClass = '') {
    if (!this.mounted) return;
    const log = this._els.chatlog;
    if (!log) return;
    const line = textEl('div', `sx-sys ${extraClass}`.trim(), text);
    log.appendChild(line);
    this._trimLog(log, 80);
    log.scrollTop = log.scrollHeight;
  }

  _appendScript(text) {
    if (!this.mounted) return;
    const log = this._els.scriptLog;
    if (!log) return;
    log.textContent += `${this._scriptLines ? '\n' : ''}${text}`;
    this._scriptLines += 1;
    if (this._scriptLines > 60) {
      const lines = log.textContent.split('\n');
      log.textContent = lines.slice(-60).join('\n');
      this._scriptLines = 60;
    }
    log.scrollTop = log.scrollHeight;
  }

  _trimLog(log, max) {
    while (log.children.length > max) log.removeChild(log.firstChild);
  }

  _showError(message) {
    this.error = message;
    if (!this.mounted) return;
    const el = this._els.error;
    if (!el) return;
    el.textContent = message;
    el.classList.add('show');
    if (this._errorTimer) clearTimeout(this._errorTimer);
    this._errorTimer = setTimeout(() => {
      el.classList.remove('show');
      this._errorTimer = null;
    }, 6000);
  }

  /* ----------------------------------------------------------
     持久化
     ---------------------------------------------------------- */
  _loadRooms() {
    const raw = storageGet(ROOMS_KEY);
    if (!raw) return [];
    try {
      const list = JSON.parse(raw);
      if (!Array.isArray(list)) return [];
      return list
        .filter((room) => room && typeof room.code === 'string')
        .map((room) => ({
          code: String(room.code).slice(0, 16),
          mode: String(room.mode || ''),
          modeName: String(room.modeName || ''),
          host: String(room.host || ''),
          type: room.type === 'pve' ? 'pve' : 'pvp',
          maxPlayers: Number(room.maxPlayers) || 0,
          local: room.local !== false,
          createdAt: Number(room.createdAt) || 0,
        }))
        .slice(0, 20);
    } catch {
      return [];
    }
  }

  _saveRoom(room) {
    if (!room || !room.code) return;
    const list = this._rooms.filter((item) => item.code !== room.code);
    list.unshift(room);
    this._rooms = list.slice(0, 20);
    storageSet(ROOMS_KEY, JSON.stringify(this._rooms));
    this._renderRooms();
  }
}
