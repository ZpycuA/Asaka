import { galleryMarkup, mountGallery } from './gallery.js';
/* ============================================================
   LaiAsaka Engine · 主大厅
   ------------------------------------------------------------
   这是进入游戏后的第一屏，也是“主模式（Asaka）”的入口。
   布局按正式单机游戏的习惯：
     · 全屏背景（Default 背景图先留空，使用 CSS 渐变占位）；
     · 左下方纵向菜单：开始游戏 / 继续游戏 / 计划树 / Straight 模式 / 关于；
     · 右上角设置，与 Straight 大厅、战局内设置共用同一套设置面板，
       但按模式分别持久化（见 GameApp 的 settingsContext）。
   本模块不直接改游戏状态，只调用 GameApp 暴露的入口。
   ============================================================ */

import { PlanTree } from './plantree.js';
import { getPlanNode } from './story/asaka-plan.js';
import { STORY_CHAPTERS } from './story/asaka.prologue.js';

export class TitleScreen {
  constructor(app){
    this.app = app;
    this.planTree = null;
    this._bound = false;
    this._build();
  }

  _t(key){
    const i18n = this.app.engine && this.app.engine.i18n;
    return i18n ? i18n.t(key) : key;
  }

  _build(){
    this.root = document.getElementById('title-screen');
    if (!this.root) {
      console.warn('[Title] 缺少 #title-screen');
      return;
    }
    const item = (id, cn, en, note) => `
      <button class="title-item" id="${id}" type="button">
        <span class="ti-main">${cn}</span>
        <span class="ti-side">${en}</span>
        ${note ? `<span class="ti-note">${note}</span>` : ''}
      </button>`;
    this.root.innerHTML = `
      <div class="title-land" aria-hidden="true"></div>
      <div class="front-cover">
        <div class="cover-brand"><img src="assets/game-icon.svg" alt=""><span>PRAZE</span><i></i>ASAKA PROJECT</div>
        <header><small>第一卷　／　城南旧公路</small><h1>ASAKA<span>.</span></h1>
        <p>沙尘里的第一间房</p></header>
        <nav class="title-nav" aria-label="主菜单">
          ${item('title-continue', '继续旅程', 'CONTINUE', '回到上次停下的地方')}
          ${item('title-new', '开始游戏', 'NEW GAME', '')}
          <div class="cover-links">
            ${item('title-story','剧情回廊','ARCHIVE','')}
            ${item('title-plan','计划树','PLAN TREE','')}
            ${item('title-straight','Straight','独立模式','')}
            ${item('title-cast','人物志','CHARACTERS','')}
            ${item('title-settings','设置','SETTINGS','')}
            ${item('title-about','关于','CREDITS','')}
          </div>
          <div id="title-save-hint" class="title-save-hint"></div>
        </nav>
      </div>
      ${galleryMarkup()}`;
    mountGallery(this.root);
    this.planTree = new PlanTree(this.app);
    this._bind();
    this._refresh();
  }

  _bind(){
    if (this._bound) return;
    this._bound = true;
    this.root.querySelector('#title-new')?.addEventListener('click', () => this._startNew());
    this.root.querySelector('#title-continue')?.addEventListener('click', () => this._continue());
    this.root.querySelector('#title-story')?.addEventListener('click', () => this._openStoryGallery());
    this.root.querySelector('#title-plan')?.addEventListener('click', () => this.planTree.show());
    this.root.querySelector('#title-straight')?.addEventListener('click', () => this.app.enterStraightLobby());
    this.root.querySelector('#title-about')?.addEventListener('click', () => this.app.openAbout());
    this.root.querySelector('#title-settings')?.addEventListener('click', () => this.app.openSettingsModal('asaka'));
  }

  show(){
    this._refresh();
    this.app.showTitleScreen();
  }

  _refresh(){
    if (!this.root) return;
    const save = this.app.asakaSave;
    const has = save && save.hasSave();
    const cont = this.root.querySelector('#title-continue');
    const note = cont ? cont.querySelector('.ti-note') : null;
    this.root.classList.toggle('has-journey', !!has);
    if (cont) {
      cont.disabled = !has;
      cont.classList.toggle('locked', !has);
    }
    if (note) {
      const latest = has ? save.getLatest() : null;
      note.textContent = has
        ? (latest ? '上一次离开时 · ' + this._time(latest.at) : '回到你上次停下的地方')
        : '还没有人在这座城里住下';
    }
    const hint = this.root.querySelector('#title-save-hint');
    if (hint) {
      if (has) {
        const latest = save.getLatest();
        const auto = save.getAutosave();
        hint.innerHTML = `<span class="dot"></span>${latest ? '上一次离开时 · ' + this._time(latest.at) : '走到了 · ' + this._esc(this._nodeName((auto && auto.nodeId) || save.data.node))}`;
      } else {
        hint.innerHTML = '<span class="dot dim"></span>还没有在这座城里住下';
      }
    }
  }

  _nodeName(id){
    const node = getPlanNode(id);
    return node ? node.label : id;
  }

  _time(iso){
    if (!iso) return '';
    try {
      const d = new Date(iso);
      const p = n => String(n).padStart(2, '0');
      return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
    } catch (_) { return String(iso); }
  }

  _startNew(){
    const save = this.app.asakaSave;
    if (save && save.hasSave()) {
      if (!confirm('开始新游戏会让这一档的进度从头开始。\n确定？')) return;
    }
    this._openNewGameSetup();
  }

  // ★ 新档第一次进入主模式：先让玩家确认模板与游戏性设置，再开始剧情。
  //   4 个预设只是模板；「自定义」会打开同一套设置面板，让玩家自己勾。
  //   点「开始」后游戏性设置写入新存档并锁定，主模式里不能再改。
  _openNewGameSetup(){
    let el = document.getElementById('newgame-setup');
    if (!el) {
      el = document.createElement('div');
      el.id = 'newgame-setup';
      el.className = 'screen';
      el.style.cssText = 'position:fixed;inset:0;z-index:190;display:none;align-items:center;justify-content:center;background:rgba(3,5,9,.92);backdrop-filter:blur(8px);color:#e8eef6;font-family:inherit';
      el.innerHTML = `
        <div style="width:min(860px,95vw);max-height:90vh;overflow-y:auto;padding:24px 26px;border:1px solid rgba(216,170,80,.35);border-radius:14px;background:linear-gradient(180deg,rgba(24,20,14,.98),rgba(7,9,12,.98));box-shadow:0 30px 100px rgba(0,0,0,.75)">
          <div style="font-size:9px;letter-spacing:5px;color:#a78a56;font-family:ui-monospace,monospace">NEW GAME · ASAKA</div>
          <h2 style="margin:4px 0 6px;font-size:22px;letter-spacing:5px;color:#ffe0a0">出发前 · 定个规矩</h2>
          <p style="margin:0 0 6px;font-size:12px;line-height:1.8;color:#b9c7d6">这一趟怎么走，先由你定。下面四种只是起点，也可以自己调。</p>
          <p style="margin:0 0 14px;font-size:11px;line-height:1.7;color:#e0b877;border-left:2px solid rgba(216,170,80,.5);padding-left:9px">出发之后，这套辅助方式不再改。手感、画面与声音随时可调。</p>
          <div id="newgame-profiles" style="display:grid;grid-template-columns:1fr 1fr;gap:8px"></div>
          <div style="margin-top:12px;padding:11px 13px;border-radius:8px;border:1px solid rgba(150,190,230,.16);background:rgba(255,255,255,.025)">
            <div style="font-size:10px;letter-spacing:2px;color:#a78a56;margin-bottom:5px">随身的东西</div>
            <div style="font-size:11px;line-height:1.8;color:#9fb3c6">一套旧装备（Zanta-16A / Glock 17 / 三级纤维背心与壳盔）、<b style="color:#ffe0a0">4200 CP</b> 流动信用点、<b style="color:#ffe0a0">120 Assee</b>。<br>钱不多，枪是旧的。先找一间能锁门的房子。</div>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;margin-top:16px;gap:10px;flex-wrap:wrap">
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <button type="button" id="newgame-settings" style="padding:8px 14px;border-radius:6px;border:1px solid rgba(150,190,230,.28);background:rgba(30,45,60,.5);color:#cfe4f8;font-family:inherit;font-size:11px;cursor:pointer">自己调</button>
              <span style="font-size:9px;color:#7f8d9c;align-self:center;line-height:1.5">这些只改你怎么看战场，不改谁会跟着你。</span>
            </div>
            <span style="display:flex;gap:8px">
              <button type="button" id="newgame-cancel" style="padding:9px 18px;border-radius:6px;border:1px solid rgba(160,180,200,.3);background:rgba(30,40,50,.5);color:#cfdae6;font-family:inherit;cursor:pointer">取消</button>
              <button type="button" id="newgame-start" style="padding:9px 22px;border-radius:6px;border:1px solid rgba(255,204,120,.5);background:rgba(120,80,30,.4);color:#ffe8c0;font-family:inherit;letter-spacing:2px;cursor:pointer">开始</button>
            </span>
          </div>
        </div>`;
      document.body.appendChild(el);
      const closeSetup = () => {
        el.classList.remove('on');
        el.style.display = 'none';
        if (this.app) this.app._newGameSetupOpen = false;
      };
      el.querySelector('#newgame-cancel')?.addEventListener('click', closeSetup);
      el.addEventListener('pointerdown', (ev) => { if (ev.target === el) closeSetup(); });
      el.querySelector('#newgame-settings')?.addEventListener('click', () => {
        if (this.app) this.app._newGameSetupOpen = true;
        this.app.openSettingsModal('asaka');
      });
    }
    const box = el.querySelector('#newgame-profiles');
    const profiles = (this.app.engine.content.all('profiles') || []);
    const current = this.app.engine.profile.currentProfileId || 'tactical';
    this._newGameProfile = this._newGameProfile || current;
    this.app._newGameSetupOpen = true;
    this.app.settingsContext = 'asaka';
    box.innerHTML = profiles.map(p => {
      const name = this.app.engine.i18n.t(p.name);
      const desc = this.app.engine.i18n.t(p.desc);
      const on = p.id === this._newGameProfile;
      return `<button type="button" class="ng-profile" data-pid="${p.id}" style="text-align:left;padding:11px 13px;border-radius:8px;border:1px solid ${on ? 'rgba(255,204,120,.55)' : 'rgba(150,180,210,.18)'};background:${on ? 'rgba(216,170,80,.12)' : 'rgba(255,255,255,.025)'};color:#dfe8f2;font-family:inherit;cursor:pointer">
        <div style="font-size:13px;letter-spacing:2px;color:#ffe0a0">${this._esc(name)}</div>
        <div style="font-size:10px;line-height:1.6;color:#93a4b5;margin-top:3px">${this._esc(desc)}</div>
      </button>`;
    }).join('') + `<button type="button" class="ng-profile" data-pid="custom" style="text-align:left;padding:11px 13px;border-radius:8px;border:1px solid ${this._newGameProfile === 'custom' ? 'rgba(255,204,120,.55)' : 'rgba(120,200,255,.28)'};background:${this._newGameProfile === 'custom' ? 'rgba(216,170,80,.12)' : 'rgba(60,110,150,.08)'};color:#dfe8f2;font-family:inherit;cursor:pointer">
        <div style="font-size:13px;letter-spacing:2px;color:#9fd8ff">自定义模板</div>
        <div style="font-size:10px;line-height:1.6;color:#93a4b5;margin-top:3px">从当前这套开始，自己挑要看什么、不看什么。</div>
      </button>`;
    box.querySelectorAll('.ng-profile').forEach(btn => {
      btn.addEventListener('click', () => {
        const pid = btn.dataset.pid;
        this._newGameProfile = pid;
        if (pid === 'custom') {
          if (this.app) this.app._newGameSetupOpen = true;
          this.app.openSettingsModal('asaka');
        } else if (this.app.engine.profile.has(pid)) {
          this.app.engine.profile.setProfile(pid);
        }
        box.querySelectorAll('.ng-profile').forEach(b => {
          const on = b === btn;
          b.style.borderColor = on ? 'rgba(255,204,120,.55)' : (b.dataset.pid === 'custom' ? 'rgba(120,200,255,.28)' : 'rgba(150,180,210,.18)');
          b.style.background = on ? 'rgba(216,170,80,.12)' : (b.dataset.pid === 'custom' ? 'rgba(60,110,150,.08)' : 'rgba(255,255,255,.025)');
        });
      });
    });
    el.querySelector('#newgame-start').onclick = () => {
      el.classList.remove('on');
      el.style.display = 'none';
      this.app.startAsakaNewGame(this._newGameProfile);
    };
    el.classList.add('on');
    el.style.display = 'flex';
  }

  _continue(){
    if (!this.app.asakaSave || !this.app.asakaSave.hasSave()) return;
    this.app.continueAsaka();
  }

  // ★ 剧情回廊：用于“后面剧情还没玩到/想重看”的玩家。
  //   预览会临时搭一个只读现场，并把存档键切到 preview 槽，结束后恢复；
  //   主存档、队伍、任务、信用点都不会被改动。真正的进度仍然只能靠正常游玩推进。
  _openStoryGallery(){
    const ORDER = [
      ['asaka.monologue', '序章 · 独白'],
      ['asaka.meet', '序章 · 接头'],
      ['asaka.purchase', '序章 · 买房'],
      ['asaka.firstnight', '序章 · 第一晚'],
      ['asaka.first_deployment', '第一章 · 第一次出击'],
      ['asaka.after_first', '第一章 · 回来的人'],
      ['asaka.factory_brief', '第一章 · 工厂简报'],
      ['asaka.factory_after', '第一章 · 画册'],
      ['asaka.bank', '第二章 · 银行'],
      ['asaka.bank_ledger', '第二章 · 金库账本'],
      ['asaka.buwen', '第二章 · 废车场'],
      ['asaka.krona', '第二章 · 陲延镇'],
      ['asaka.before_sandcity', '第三章 · 沙城之前'],
      ['asaka.kate_route', '个人线 · 凯特'],
      ['asaka.lingna_route', '个人线 · 玲娜'],
      ['asaka.buwen_route', '个人线 · 布雯'],
      ['asaka.yukino_route', '个人线 · 雪乃'],
      ['asaka.krona_route', '个人线 · 黑奈契'],
    ];
    const save = this.app.asakaSave;
    const seen = (save && save.data && save.data.storySeen) || {};
    const esc = (s) => this._esc(s);
    let el = document.getElementById('story-gallery');
    if (!el) {
      el = document.createElement('div');
      el.id = 'story-gallery';
      el.style.cssText = 'position:fixed;inset:0;z-index:190;display:none;align-items:center;justify-content:center;background:rgba(3,5,9,.9);backdrop-filter:blur(8px);color:#e8eef6;font-family:inherit';
      document.body.appendChild(el);
      el.addEventListener('pointerdown', (ev) => { if (ev.target === el) this.closeStoryGallery(); });
    }
    const cards = ORDER.map(([id, label]) => {
      const ch = STORY_CHAPTERS[id];
      const has = !!ch;
      const ok = !!seen[id];
      return `<button type="button" class="sg-card" data-cid="${esc(id)}" ${has ? '' : 'disabled'} style="text-align:left;padding:11px 13px;border-radius:9px;border:1px solid ${ok ? 'rgba(130,220,170,.32)' : 'rgba(150,190,230,.18)'};background:${ok ? 'rgba(40,90,65,.18)' : 'rgba(255,255,255,.025)'};color:#dfe8f2;font-family:inherit;cursor:${has ? 'pointer' : 'not-allowed'};opacity:${has ? '1' : '.45'}">
        <div style="display:flex;justify-content:space-between;gap:8px;align-items:baseline">
          <span style="font-size:13px;letter-spacing:1px;color:#ffe0a0">${esc(label)}</span>
          <span style="font-size:9px;color:${ok ? '#7fd6a2' : '#7f95a8'};white-space:nowrap">${ok ? '已看过' : '未看过'}</span>
        </div>
        <div style="font-size:10px;line-height:1.55;color:#93a4b5;margin-top:3px">${esc((ch && ch.title) || id)}</div>
      </button>`;
    }).join('');
    el.innerHTML = `
      <div style="width:min(980px,95vw);max-height:90vh;overflow-y:auto;padding:22px 24px;border:1px solid rgba(216,170,80,.38);border-radius:14px;background:linear-gradient(180deg,rgba(24,20,14,.98),rgba(7,9,12,.98));box-shadow:0 30px 100px rgba(0,0,0,.8)">
        <div style="display:flex;justify-content:space-between;align-items:flex-end;gap:12px;flex-wrap:wrap">
          <div>
            <div style="font-size:9px;letter-spacing:5px;color:#a78a56;font-family:ui-monospace,monospace">STORY ARCHIVE · ASAKA</div>
            <h2 style="margin:4px 0 4px;font-size:22px;letter-spacing:5px;color:#ffe0a0">剧情回廊</h2>
            <p style="margin:0;font-size:11px;line-height:1.7;color:#b9c7d6">重看任何一章。预览会临时搭一个现场，<b style="color:#ffe0a0">不会改动当前存档</b>；想真正推进进度，仍然要从「继续游戏」里走。</p>
          </div>
          <button type="button" id="story-gallery-close" style="padding:9px 18px;border-radius:7px;border:1px solid rgba(160,180,200,.3);background:rgba(30,40,50,.5);color:#cfdae6;font-family:inherit;cursor:pointer">关闭</button>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:16px">${cards}</div>
        <div style="margin-top:14px;font-size:10px;line-height:1.7;color:#8fa3b6;border-top:1px solid rgba(150,190,230,.12);padding-top:10px">
          回廊只开放剧情演出，不结算任务奖励，也不会把角色永久加入队伍。个人线会按“好感足够”的状态摆位，方便直接看后续。
        </div>
      </div>`;
    el.querySelector('#story-gallery-close')?.addEventListener('click', () => this.closeStoryGallery());
    el.querySelectorAll('.sg-card').forEach(btn => {
      btn.addEventListener('click', () => {
        const cid = btn.dataset.cid;
        if (!cid || !STORY_CHAPTERS[cid]) return;
        this.closeStoryGallery();
        if (this.app && typeof this.app.previewStory === 'function') {
          const ok = this.app.previewStory(cid);
          if (ok === false) alert('这一章暂时无法预览。请先进入一次主模式，或查看控制台。');
        } else {
          alert('剧情预览入口未接上。');
        }
      });
    });
    el.classList.add('on');
    el.style.display = 'flex';
  }

  closeStoryGallery(){
    const el = document.getElementById('story-gallery');
    if (el) { el.classList.remove('on'); el.style.display = 'none'; }
  }

  // 关于页：引擎、游戏、世界观入口、制作者与授权。
  // 图片依赖：游戏图标使用本地 assets/game-icon.svg；引擎图标沿用启动页的 LA 标识。
  openAbout(){
    let el = document.getElementById('about-screen');
    if (!el) {
      el = document.createElement('div');
      el.id = 'about-screen';
      el.className = 'screen about-screen';
      document.body.appendChild(el);
    }
    el.innerHTML = `
      <div class="about-stars"></div>
      <div class="about-head">
        <div>
          <div class="about-kicker">ABOUT · LAIASAKA</div>
          <h2>关于</h2>
        </div>
        <button class="title-btn small" id="about-close">关闭</button>
      </div>
      <div class="about-wrap">
        <div class="about-hero">
          <div class="about-engine-icon" aria-hidden="true">LA</div>
          <div class="about-game-icon"><img src="assets/game-icon.svg" alt="Asaka 游戏图标"></div>
          <div class="about-hero-text">
            <h3>Asaka <span>主模式</span></h3>
            <p>带着小队穿过工厂，把一张货运单带回据点。谁跟你出门，谁能回来，都会改变接下来的故事。</p>
            <p class="about-hero-sub">LaiAsaka Engine</p>
          </div>
        </div>
        <section class="about-card">
          <h4>世界观</h4>
          <p>故事发生在 Praze 世界观下的 Asaka 大陆。人类、Prazer 与旧秩序在这片土地上互相挤压。主模式从这里开始；Straight 是同一套战斗规则下的独立模式。</p>
          <a class="about-link" href="https://zpycua.github.io/Praze_Site/" target="_blank" rel="noopener noreferrer">阅读 Praze 世界观设定 →</a>
        </section>
        <section class="about-card">
          <h4>创作团队</h4>
          <div class="about-credit-row"><b>ZpycuA</b><span>原作与制作人 · Praze 世界观、角色与故事构思、玩法设计、美术素材、体验评审与方向决策</span></div>
          <h4>AI 协作</h4>
          <div class="about-credit-row"><b>DeepSeek V4.1 Flash</b><span>早期程序、交互界面与系统原型</span></div>
          <div class="about-credit-row"><b>DeepSeek V4 Pro</b><span>早期剧情文本</span></div>
          <div class="about-credit-row"><b>ChatGPT · Codex</b><span>本地小队协作、动作并行、角色展示与回归测试</span></div>
        </section>
        <section class="about-card">
          <h4>协议与说明</h4>
          <div class="about-license-row"><b>游戏资产</b><span><a class="about-link" href="https://creativecommons.org/licenses/by-nc/4.0/" target="_blank" rel="noopener noreferrer">CC BY-NC 4.0</a> · 允许署名、非商业分享与改编，禁止商业使用。</span></div>
          <div class="about-license-row"><b>游戏本体 / 代码</b><span><a class="about-link" href="https://www.apache.org/licenses/LICENSE-2.0" target="_blank" rel="noopener noreferrer">Apache-2.0</a> · 源码可自由使用、修改与再分发，保留版权与许可声明即可。</span></div>
          <div class="about-license-row"><b>Three.js</b><span><a class="about-link" href="https://github.com/mrdoob/three.js/blob/dev/LICENSE" target="_blank" rel="noopener noreferrer">MIT License</a> · 渲染引擎依赖。</span></div>
          <p class="about-small">世界观、剧本与角色均来自 Praze 企划。引用与二次创作请保留署名。</p>
        </section>
        <div class="about-foot">© 2026 ZpycuA · LaiAsaka Engine · Asaka Straight Project</div>
      </div>`;
    el.querySelector('#about-close')?.addEventListener('click', () => this.closeAbout());
    el.classList.add('on');
    if (document.pointerLockElement) {
      try { document.exitPointerLock(); } catch (_) {}
    }
  }

  closeAbout(){
    document.getElementById('about-screen')?.classList.remove('on');
  }

  _esc(str){
    return String(str == null ? '' : str).replace(/[&<>"']/g, c => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[c]));
  }
}
