import {RhythmGame} from './story/rhythm.js';
/* ============================================================
   LaiAsaka Engine · 据点 / 队伍 / 出战准备
   ------------------------------------------------------------
   据点本体已经是 3D 住所（见 src/asaka/field.js）。本文件只负责
   从实体家具/供坛打开的 DOM 面板：
     · 队伍：角色面板、好感定性、身体状态、技能、默契、抚摸、装备建议
     · 仓库：打开现有 BagUI 的 stash 网格
     · 终端：流动信用点 / Assee / 当前任务 / 存档状态
     · 休息：处理状态
     · 神庙：Assee 供奉 + 普勒语祷词 → 概率获得 Prazing 技巧
   所有长期数据只写 AsakaSave，不直接改 GameWorld。
   注意：游戏性设置在新档开局时已锁定（terminal 页只展示，不提供修改入口）。
   ============================================================ */

import { makeClock, advanceClock, minutesUntilHour, clockText } from './worldclock.js';

function esc(s){
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// ★ 抚摸台词唯一真相源：据点面板与 3D 现场（field.js）共用。
//   面板里是文字，现场里是“她抬头说一句 + 轻跳”的即时反应。
export function petLine(id, part, aff){
  if (aff < 0) return '她侧过身，不让你碰。';
  const lines = {
    kate: {
      head: aff >= 7 ? '……别摸。再摸一下。' : '她偏了偏头，没躲开。',
      ear: '耳朵不行！她拍开你的手，但没用力。',
      tail: '尾巴甩了一下，正好打在你腿上。',
      hand: '她握住你的手，检查了一下你指节上的伤。',
    },
    lingna: {
      head: aff >= 7 ? '嗯……再摸一会儿。' : '她眯起眼，没有躲。',
      ear: '她咬了你一口。很轻，像在确认什么。',
      tail: '尾巴绕上你的手腕，收紧了一点。',
      hand: '她抓了抓你的手指，像猫踩奶。',
    },
    buwen: {
      head: '她低头配合了一下，盔甲发出响声。',
      ear: '她把你的手按开：“别碰甲缝。”',
      tail: '尾巴在盔甲外面敲了一下。',
      hand: '她把手套脱了，和你握了一下。',
    },
  };
  return (lines[id] && lines[id][part]) || '她没有反应。';
}

const AFF_WORD = (v) => {  if (v < -6) return '厌恶';
  if (v < 0) return '敌意';
  if (v < 2) return '冷淡';
  if (v < 4) return '稍微在意';
  if (v < 7) return '有些亲近';
  if (v < 11) return '信任';
  if (v < 16) return '依赖';
  return '不想离开';
};

// 好感只给定性描述，不给数值；不同档位写清楚她大概怎么看你。
const AFF_DESC = (v) => {
  if (v < -6) return '她厌恶你，连看都不想看，更不会让你靠近。';
  if (v < 0) return '她把你当成需要提防的人，不会让你靠近。';
  if (v < 2) return '她还在观察你，公事公办，不会主动多说一句。';
  if (v < 4) return '她记住了你说过的话，偶尔会多看你一眼。';
  if (v < 7) return '她开始把你当自己人，愿意先听你的判断。';
  if (v < 11) return '她信任你，会把后背交给你，也会在撤离时等你。';
  if (v < 16) return '她依赖你，回到据点会先找你在哪。';
  return '她不想离开你；门口那盏灯她会替你留着。';
};

const COMPAT_WORD = (v) => {
  if (v < 0) return '错拍';
  if (v < 4) return '生疏';
  if (v < 10) return '开始合拍';
  if (v < 18) return '默契';
  if (v < 28) return '呼吸同拍';
  return '几乎不用看';
};

// 好感分层语音（区别于抚摸语音）：打开角色面板/靠近时，按好感档位说的话。
const AFF_GREET = {
  kate: [
    { min: 16, text: '回来就好。以后每天都要回来。' },
    { min: 11, text: '你站我后面，别挡我的射界……我是说，别挡我。' },
    { min: 7, text: '门我给你留着了，灯也开着。' },
    { min: 4, text: '今天回来得有点晚。下次早点。' },
    { min: 2, text: '来了？先坐。别踩到我的子弹。' },
    { min: 0, text: '有话快说，我还要擦枪。' },
    { min: -6, text: '别过来。我现在不想听你说话。' },
    { min: -99, text: '她连一个眼神都没给你，转身就走。' },
  ],
  lingna: [
    { min: 16, text: '今晚……别走。' },
    { min: 11, text: '下次别让我等这么久。' },
    { min: 7, text: '你回来了。水在桌上，凉的。' },
    { min: 4, text: '嗯。我在。你不用找我。' },
    { min: 2, text: '坐。' },
    { min: 0, text: '有事？' },
    { min: -6, text: '有事？没事就别站我旁边。' },
    { min: -99, text: '她背过身，一个字都没说。' },
  ],
  buwen: [
    { min: 11, text: '你回来啦！我的甲今天没卡。' },
    { min: 7, text: '队长，我今天没撞墙。' },
    { min: 2, text: '有子弹吗？我枪又空了。' },
    { min: 0, text: '这套甲今天有点响。' },
    { min: -6, text: '她抱着头盔，站到离你最远的墙角。' },
    { min: -99, text: '别碰我。也别碰我的甲。' },
  ],
};


const ROLE_LABEL = {
  leader: '队长', shield: '盾兵', breacher: '破障手', assault: '突击手',
  carrier: '携带员', scout_medic: '侦察/医疗',
};

export class HomeScreen {
  constructor(app){
    this.app = app;
    this.root = null;
    this._tab = 'hall';
    this._selectedChar = null;
    this._deployOffsets = {};
    this._shrineTier = 0;
    this._build();
  }

  _data(){
    const save = this.app && this.app.asakaSave;
    if (!save) return null;
    const d = save.data;
    d.partyGear = d.partyGear || {};
    d.party = d.party || {};
    d.affection = d.affection || {};
    if (typeof d.assee !== 'number') d.assee = 0;
    d.attributes = d.attributes || {};
    d.compatibility = d.compatibility || {};
    d.missions = d.missions || { current: null, active: {}, done: {} };
    d.abilities = d.abilities || [];
    return d;
  }

  _roster(){
    return this.app && typeof this.app.getPartyRoster === 'function' ? this.app.getPartyRoster() : [];
  }

  _char(id){
    return this.app.engine.content.get('characters', id);
  }

  _charName(id){
    const c = this._char(id);
    return c ? this.app.engine.i18n.t(c.name) : id;
  }

  // 按好感档位取一句“语音”台词；与抚摸(_petText)是两套，互不替代。
  _greetFor(id, aff){
    const tiers = AFF_GREET[id] || [];
    for (const t of tiers) {
      if (aff >= t.min) return t.text;
    }
    return '……';
  }

  // 浏览器朗读（同 story.js 的语音兜底）；没有音频文件时让角色“说”出这句。
  _speak(text){
    try {
      const eng = this.app && this.app.engine;
      if (!eng || !eng.profile) return;
      if (eng.profile.get && !eng.profile.get('story.voice', true)) return;
      if (this.app && typeof this.app.speak === 'function') {
        this.app.speak(text, { lang: 'zh-CN', rate: 1.0, pitch: 1.0, volume: 0.8, npcId: 'home' });
        return;
      }
      if (typeof window === 'undefined' || !window.speechSynthesis || typeof SpeechSynthesisUtterance === 'undefined') return;
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'zh-CN';
      u.rate = 1.0;
      u.pitch = 1.0;
      u.volume = 0.8;
      window.speechSynthesis.speak(u);
    } catch (_) {}
  }

  _style(){
    if (document.getElementById('home-style')) return;
    const st = document.createElement('style');
    st.id = 'home-style';
    st.textContent = `
#home-screen{position:fixed;inset:0;z-index:140;display:none;color:#e9eef5;font-family:-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;background:#07090d}
#home-screen.on{display:block}
.home-bg{position:absolute;inset:0;background:linear-gradient(180deg,rgba(5,7,10,.55),rgba(5,7,10,.94)),url('assets/safehouse.png') center/cover no-repeat;filter:saturate(.9) brightness(.55)}
.home-bg:after{content:'';position:absolute;inset:0;background:radial-gradient(circle at 50% 35%,transparent 0%,rgba(2,4,7,.75) 70%)}
.home-shell{position:relative;z-index:2;height:100%;display:flex;flex-direction:column;padding:22px 28px 18px}
.home-head{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:1px solid rgba(216,170,80,.22);padding-bottom:12px}
.home-head .k{font-size:9px;letter-spacing:6px;color:#a78a56;font-family:ui-monospace,monospace}
.home-head h1{margin:3px 0 0;font-size:24px;letter-spacing:7px;color:#ffe0a0;font-weight:800}
.home-head .sub{font-size:10px;color:#8fa3b6;margin-top:4px;letter-spacing:1px}
.home-close{padding:8px 18px;border-radius:6px;border:1px solid rgba(170,190,210,.3);background:rgba(20,30,40,.48);color:#d3e1ee;font-family:inherit;cursor:pointer}
.home-tabs{display:flex;gap:4px;margin:14px 0 12px;flex-wrap:wrap}
.home-tab{padding:7px 16px;border-radius:6px;border:1px solid rgba(150,180,210,.16);background:rgba(15,22,30,.55);color:#9fb3c6;font-size:11px;letter-spacing:2px;font-family:inherit;cursor:pointer}
.home-tab.on{color:#ffe0a0;border-color:rgba(216,170,80,.42);background:rgba(80,55,20,.32)}
.home-body{flex:1;min-height:0;overflow-y:auto;padding-right:4px}
.home-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
.home-card{border:1px solid rgba(150,190,230,.16);border-radius:10px;background:linear-gradient(180deg,rgba(18,26,36,.88),rgba(8,11,16,.9));padding:14px 16px}
.home-card h3{margin:0 0 4px;font-size:14px;letter-spacing:3px;color:#ffd98a}
.home-card p{margin:0;font-size:11px;line-height:1.8;color:#9fb2c5}
.home-card .big{font-size:22px;font-weight:900;color:#ffe7a8;letter-spacing:2px;margin:6px 0}
.home-btn{display:inline-block;margin-top:10px;padding:7px 13px;border-radius:6px;border:1px solid rgba(170,200,230,.28);background:rgba(35,55,75,.38);color:#d8e7f4;font-size:10px;letter-spacing:1px;font-family:inherit;cursor:pointer}
.home-btn:hover{border-color:rgba(255,211,120,.55);color:#ffecc4}
.home-btn.primary{border-color:rgba(255,204,120,.55);background:rgba(120,80,30,.4);color:#ffe8c0}
.home-btn:disabled{opacity:.35;cursor:not-allowed}
.home-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.home-roster{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.party-card{border:1px solid rgba(150,190,230,.2);border-radius:12px;background:linear-gradient(160deg,rgba(24,30,42,.92),rgba(8,10,14,.94));padding:16px 18px}
.party-card .pc-head{display:flex;justify-content:space-between;align-items:baseline}
.party-card h3{margin:0;font-size:18px;letter-spacing:4px;color:#ffe0a0}
.party-card .aff{font-size:10px;color:#9fd4b0;letter-spacing:1px}
.party-card .meta{font-size:10px;line-height:1.9;color:#9cafc2;margin-top:6px}
.party-card .meta b{color:#cfe4f8;font-weight:600}
.party-card .part-row{display:flex;justify-content:space-between;font-size:10px;color:#8fa3b6;padding:2px 0;border-bottom:1px dashed rgba(255,255,255,.05)}
.party-card .skill-row{display:inline-block;margin:3px 4px 0 0;padding:2px 6px;border-radius:4px;background:rgba(80,120,160,.2);font-size:9px;color:#bcd4e8}
.pet-zone{margin-top:10px;border-top:1px solid rgba(255,255,255,.06);padding-top:9px}
.pet-zone .pet-r{font-size:10px;line-height:1.8;color:#e8d9c2;min-height:18px;margin-top:5px}
.gear-row{display:flex;justify-content:space-between;font-size:10px;color:#b9c9d8;padding:4px 0;border-bottom:1px dashed rgba(255,255,255,.06)}
.gear-row b{color:#ffe0a0}
.home-modal{position:absolute;inset:0;z-index:5;display:none;align-items:center;justify-content:center;background:rgba(2,4,7,.7);backdrop-filter:blur(5px)}
.home-modal.on{display:flex}
.home-modal-card{width:min(520px,92vw);max-height:84vh;overflow-y:auto;padding:20px 22px;border-radius:12px;border:1px solid rgba(216,170,80,.34);background:linear-gradient(180deg,rgba(26,22,16,.98),rgba(7,9,12,.98))}
.home-modal-card h3{margin:0 0 8px;font-size:16px;letter-spacing:3px;color:#ffd98a}
.home-modal-card textarea{width:100%;height:76px;margin-top:8px;padding:8px;border-radius:6px;border:1px solid rgba(150,190,230,.25);background:rgba(5,8,12,.8);color:#e8eef5;font-family:inherit;font-size:12px;resize:vertical}
.shrine-prayer{font-size:10px;color:#8f9dab;line-height:1.7}
.deploy-wrap{display:grid;grid-template-columns:1fr 280px;gap:12px}
.deploy-map{position:relative;min-height:430px;border:1px solid rgba(150,190,230,.2);border-radius:10px;background:
  linear-gradient(rgba(120,160,200,.05) 1px,transparent 1px),
  linear-gradient(90deg,rgba(120,160,200,.05) 1px,transparent 1px),
  radial-gradient(circle at 50% 50%,rgba(40,70,100,.25),rgba(8,12,18,.95));
  background-size:40px 40px,40px 40px,auto;overflow:hidden}
.deploy-marker{position:absolute;transform:translate(-50%,-50%);width:34px;height:34px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:10px;color:#071018;font-weight:900;cursor:grab;user-select:none;touch-action:none}
.deploy-marker.player{background:#7fe8ff;box-shadow:0 0 18px rgba(100,220,255,.5);cursor:default}
.deploy-marker.ally{background:#ffd36b;box-shadow:0 0 16px rgba(255,200,90,.4)}
.deploy-marker.objective{background:rgba(200,110,255,.8);border-radius:4px;transform:translate(-50%,-50%) rotate(45deg);color:#1a0b22;cursor:default}
.deploy-hint{position:absolute;left:12px;bottom:10px;font-size:9px;color:#7f95a8;letter-spacing:1px}
.debrief{border:1px solid rgba(120,200,160,.25);background:rgba(20,45,35,.32);border-radius:9px;padding:10px 13px;margin-bottom:12px;font-size:11px;line-height:1.8;color:#cfe8dc}
.home-empty{font-size:11px;color:#7f95a8;padding:16px 0}
.char-panel{display:grid;grid-template-columns:210px 1fr;gap:16px;max-width:920px;margin:0 auto}
.char-portrait{border:1px solid rgba(216,170,80,.22);border-radius:12px;background:linear-gradient(180deg,rgba(26,30,40,.92),rgba(8,10,14,.96));padding:14px;display:flex;flex-direction:column;align-items:center;gap:8px}
.char-frame{position:relative;width:100%;aspect-ratio:3/4;border-radius:9px;overflow:hidden;background:radial-gradient(circle at 50% 35%,rgba(120,160,210,.16),rgba(4,6,10,.9));display:flex;align-items:center;justify-content:center}
.char-frame img{width:100%;height:100%;object-fit:contain;display:block}
.char-initial{align-items:center;justify-content:center;font-size:64px;font-weight:900;letter-spacing:2px;width:100%;height:100%}
.char-portrait .cp-name{font-size:17px;letter-spacing:4px;color:#ffe0a0}
.char-portrait .cp-aff{font-size:10px;color:#9fd4b0;letter-spacing:1px}
.char-main{border:1px solid rgba(150,190,230,.18);border-radius:12px;background:linear-gradient(160deg,rgba(22,28,38,.94),rgba(8,10,14,.96));padding:14px 18px}
.char-tabs{display:flex;gap:5px;flex-wrap:wrap;margin-bottom:11px}
.char-tab{padding:6px 12px;border-radius:6px;border:1px solid rgba(150,190,230,.18);background:rgba(20,30,42,.55);color:#9fb3c6;font-size:10px;letter-spacing:1px;font-family:inherit;cursor:pointer}
.char-tab.on{color:#ffe0a0;border-color:rgba(216,170,80,.5);background:rgba(90,64,26,.35)}
.char-row{display:flex;justify-content:space-between;gap:12px;font-size:11px;color:#9fb3c6;padding:5px 0;border-bottom:1px dashed rgba(255,255,255,.06)}
.char-row b{color:#e7f1fb;font-weight:600}
.char-desc{font-size:11px;line-height:1.9;color:#c9d8e6;margin:8px 0 4px}
.char-bar{height:5px;border-radius:3px;background:rgba(255,255,255,.07);overflow:hidden;margin:7px 0 3px}
.char-bar i{display:block;height:100%;background:linear-gradient(90deg,#5fd4ff,#ffd36b)}
.char-block{margin-top:10px;padding-top:9px;border-top:1px solid rgba(255,255,255,.06)}
@media(max-width:720px){.char-panel{grid-template-columns:1fr}.char-portrait{flex-direction:row;align-items:center;text-align:left}.char-frame{width:110px;aspect-ratio:1/1}}
`;
    document.head.appendChild(st);
  }

  _build(){
    this._style();
    let root = document.getElementById('home-screen');
    if (!root) {
      root = document.createElement('div');
      root.id = 'home-screen';
      root.innerHTML = `
        <div class="home-bg"></div>
        <div class="home-shell">
          <div class="home-head">
            <div>
              <div class="k">ASAKA · HOME BASE</div>
              <h1>据点</h1>
              <div class="sub" id="home-sub">城北 · 旧仓库</div>
            </div>
            <button class="home-close" type="button">关闭</button>
          </div>
          <div class="home-tabs" id="home-tabs"></div>
          <div class="home-body" id="home-body"></div>
        </div>
        <div class="home-modal" id="home-modal"><div class="home-modal-card" id="home-modal-card"></div></div>`;
      document.body.appendChild(root);
      root.querySelector('.home-close')?.addEventListener('click', () => this.close());
      root.querySelector('#home-modal')?.addEventListener('pointerdown', (ev) => {
        if (ev.target && ev.target.id === 'home-modal') this._hideModal();
      });
    }
    this.root = root;
    this.elBody = root.querySelector('#home-body');
    this.elSub = root.querySelector('#home-sub');
    this.elModal = root.querySelector('#home-modal');
    this.elModalCard = root.querySelector('#home-modal-card');
  }

  open(opts = {}){
    const data = this._data();
    if (!data) return;
    this._tab = opts.tab || this._tab || 'terminal';
    this._petChar = opts.charId || this._petChar || null;
    this._debrief = opts.debrief || null;
    this.root.classList.add('on');
    document.body.classList.add('home-active');
    if (document.pointerLockElement) { try { document.exitPointerLock(); } catch (_) {} }
    if (this.app.world && this.app.world.running && !this.app.world.paused) {
      try { this.app.world.pause(); this._pausedWorld = true; } catch (_) {}
    }
    // ★ 休息不是一屏面板：弹结算框，关掉后回到住所。
    if (this._tab === 'rest') {
      this.root.querySelector('#home-body').innerHTML = '';
      this._rest();
      return;
    }
    this.render();
  }

  close(){
    this._rehearsal?.destroy();
    this._rehearsal = null;
    this.root.classList.remove('on');
    document.body.classList.remove('home-active');
    this._hideModal();
    if (this._pausedWorld && this.app.world) {
      try { this.app.world.resume(); } catch (_) {}
      this._pausedWorld = false;
    }
    // ★ 关闭面板只关面板：绝对不能在仓库/角色/终端关闭时把整局送回主菜单。
    //   旧版在这里判断 world.running，据点暂停时会被误判成“战局已结束”。

  }

  isOpen(){ return !!(this.root && this.root.classList.contains('on')); }

  _showModal(html){
    this.elModalCard.innerHTML = html;
    this.elModal.classList.add('on');
  }

  _hideModal(){ this.elModal.classList.remove('on'); this.elModalCard.innerHTML = ''; }

  render(){
    const d = this._data();
    if (!d) return;
    this.root.dataset.tab = this._tab;
    const cur = this.app.engine.content.get('missions', d.missions.current);
    const titles = { team: '队伍', stash: '仓库', terminal: '终端', shrine: '神庙 · 供奉', pet: '靠近' };
    this.elSub.textContent = (titles[this._tab] || '据点') + (cur ? ' · 当前主线：' + this.app.engine.i18n.t(cur.title || cur.id) : '');
    if (this._tab === 'team' || this._tab === 'pet') this._renderTeam(d);
    else if (this._tab === 'stash') this._renderStash(d);
    else if (this._tab === 'shrine') this._renderShrine(d);
    else this._renderTerminal(d);
  }

  _renderHall(d){
    const roster = this._roster();
    const credits = d.credits || 0;
    const debrief = this._debrief;
    this.elBody.innerHTML = `
      ${debrief ? `<div class="debrief">${esc(debrief).replace(/\n/g, '<br>')}</div>` : ''}
      <div class="home-grid">
        <div class="home-card">
          <h3>大厅 · 仓库</h3>
          <p>大厅中央的大箱子。所有出击前的装备、弹药与缴获都在这里整理。</p>
          <div class="big">${this.app.inventory ? this.app.inventory.getContainerValue('stash') : 0} cp</div>
          <button class="home-btn primary" data-h="stash">打开箱子</button>
        </div>
        <div class="home-card">
          <h3>终端</h3>
          <p>屏幕还亮着。账本、任务和外面的消息都从这里进来。</p>
          <div class="big">${credits} <span style="font-size:10px;color:#8fa3b6">CP</span></div>
          <button class="home-btn" data-h="terminal">看看终端</button>
        </div>
        <div class="home-card">
          <h3>房间 · 休息</h3>
          <p>回到据点后先处理伤口。伤口没弄干净的时候，门外的路会变得很长。</p>
          <button class="home-btn" data-h="rest">处理状态</button>
        </div>
        <div class="home-card">
          <h3>队伍</h3>
          <p>${roster.length ? roster.map(r => esc(r.name)).join('、') : '还没有队友。'}</p>
          <div class="big">${roster.length} 人</div>
          <button class="home-btn" data-h="team">看看队伍</button>
        </div>
        <div class="home-card">
          <h3>神庙</h3>
          <p>供奉 Assee，为队里的 Prazer 求一个 Prazing 技巧。祷词没有提示，念错了就是念错了。</p>
          <button class="home-btn" data-h="shrine">前往神庙</button>
        </div>
        <div class="home-card">
          <h3>大门 · 出战</h3>
          <p>门外是城北。先想好怎么走，再开门。</p>
          <button class="home-btn primary" data-h="deploy">出战准备</button>
        </div>
      </div>`;
    this.elBody.querySelectorAll('[data-h]').forEach(btn => {
      btn.addEventListener('click', () => this._hallAction(btn.dataset.h));
    });
  }

  _hallAction(action){
    if (action === 'stash') {
      this.close();
      if (this.app.bagUI) this.app.bagUI.toggle();
      return;
    }
    if (action === 'rest') return this._rest();
    this._tab = action;
    this.render();
  }

  // ★ 休息 = 快速推进到指定钟点，同时处理伤势。
  //   旧版只改存档里的“已休息”标记，玩家看不到时间真的过去，天亮天黑也没变化。
  _rest(){
    const cur = this._currentClock();
    const hours = [0, 5, 6, 8, 12, 18, 21, 23];
    const rows = hours.map(h => {
      const add = minutesUntilHour(cur, h);
      const hh = Math.round(add / 60 * 10) / 10;
      return `<button class="home-btn" data-rest-hour="${h}" style="min-width:104px">`
        + String(h).padStart(2, '0') + ':00'
        + `<span style="display:block;font-size:9px;opacity:.7">+${hh}h</span></button>`;
    }).join('');
    this._showModal(
      '<h3>房间 · 休息</h3>'
      + `<p class="shrine-prayer">现在是 ${clockText(cur)}。\n床单是凉的，窗外的灯还亮着。\n你打算睡到几点？</p>`
      + `<div class="home-row" style="flex-wrap:wrap;gap:6px">${rows}</div>`
      + '<div class="home-row"><button class="home-btn" id="rest-cancel">再坐一会</button></div>'
    );
    this.elModalCard.querySelectorAll('[data-rest-hour]').forEach(btn => {
      btn.addEventListener('click', () => this._doRest(Number(btn.dataset.restHour)));
    });
    this.elModalCard.querySelector('#rest-cancel')?.addEventListener('click', () => {
      this._hideModal();
      this._tab = 'terminal';
      this.render();
    });
  }

  _currentClock(){
    const c = this.app.asakaSave && this.app.asakaSave.data && this.app.asakaSave.data.clock;
    return makeClock(c && c.day, c && c.minutes !== undefined ? c.minutes : 8 * 60 + 20);
  }

  _doRest(targetHour){
    const d = this._data();
    if (!d) return;
    const cur = this._currentClock();
    const add = minutesUntilHour(cur, targetHour);
    const next = advanceClock(cur, add);
    const party = d.party || {};
    for (const key of Object.keys(party)) {
      const snap = party[key];
      if (!snap) continue;
      snap.effects = (snap.effects || []).filter(e => {
        const def = this.app.engine.content.get('effects', e.id);
        return def && def.positive !== false;
      });
      if (snap.parts) {
        for (const k in snap.parts) {
          const p = snap.parts[k];
          if (p) { p.hp = Math.max(p.hp || 0, 60); p.wounds = (p.wounds || []).map(w => ({ ...w, treated: true })); }
        }
      }
    }
    // 如果据点覆盖在运行中的世界上，本体/队友的实时状态也要一起处理，
    // 否则“在据点休息”只改存档，剧情闸门仍然挡住。
    try {
      const world = this.app.world;
      const list = [];
      if (world && world.player) list.push(world.player);
      if (world && Array.isArray(world.allies)) list.push(...world.allies);
      for (const ent of list) {
        if (!ent || !ent.status) continue;
        for (const [id, eff] of Array.from(ent.status.effects.entries())) {
          const def = this.app.engine.content.get('effects', id);
          if (def && def.positive === false) ent.status.removeEffect(id);
        }
        for (const k in ent.status.parts) {
          const p = ent.status.parts[k];
          if (p) p.hp = Math.max(p.hp || 0, (p.maxHp || 100) * 0.6);
        }
        ent.status.updateOverallHealth();
      }
    } catch (_) {}
    // ★ 钟点是单一真相源：存档、当前世界、HUD、天空/灯光同时推进。
    d.clock = { day: next.day, minutes: next.minutes };
    d.flags = d.flags || {};
    d.flags.home_rested = Date.now();
    try {
      const world = this.app.world;
      if (world && world.clock) {
        world.clock = makeClock(next.day, next.minutes);
        world._applyClockLighting(true);
        world._renderClockHud();
        world._syncClockToSave(true);
      }
    } catch (_) {}
    this.app.asakaSave.save();
    const slept = Math.round(add / 60 * 10) / 10;
    this._showModal(
      '<h3>休息</h3>'
      + `<p class="shrine-prayer">你睡了 ${slept} 小时。醒来是 ${clockText(next)}。\n伤口重新包扎过，枪还放在门边。\n至于没能回来的人，休息不会把他们带回来。</p>`
      + '<div class="home-row"><button class="home-btn primary" id="rest-ok">好</button></div>'
    );
    this.elModalCard.querySelector('#rest-ok')?.addEventListener('click', () => {
      this._hideModal();
      this._tab = 'terminal';
      this.render();
    });
  }

  // 角色面板：一次只看一个人，切换角色/栏目看 Aselevel、身体、技能、Prazing、默契。
  // 数据全部来自 AsakaSave + content.characters，不在 UI 里写死数值。
  // 二游式角色面板：左侧 Q 版立绘，右侧只切一个栏目；不把全部数据一次性堆成墙。
  // 数据仍只来自 AsakaSave + content.characters；好感只给定性，默契给数值。
  _renderTeam(d){
    const roster = this._roster();
    if (!roster.length) {
      this.elBody.innerHTML = '<div class="home-empty">屋子里还只有你一个人的脚步声。先去市场口，把信上写的那两个人找回来。</div>';
      return;
    }
    const sel = roster.find(r => r.id === (this._petChar || this._selectedChar)) || roster[0];
    this._selectedChar = sel.id;
    const id = sel.id;
    const char = this._char(id) || {};
    const aff = d.affection[id] || 0;
    const greet = this._greetFor(id, aff);
    const greetKey = id + '@' + Math.floor(aff);
    if (this._greetKey !== greetKey) { this._greetKey = greetKey; this._speak(greet); }
    const compat = d.compatibility[id] || 0;
    const attr = d.attributes[id] || {};
    const ase = attr.aselevel !== undefined ? attr.aselevel : (char.A || 1);
    const snap = d.party['ally:' + id];
    const gear = d.partyGear[id] || {};
    const cat = this._teamCat || (this._tab === 'pet' ? 'bond' : 'base');
    const color = '#' + Number(char.color || 0x8a8a8a).toString(16).padStart(6, '0');
    const CATS = [['base', '基础'], ['body', '身体'], ['skills', '技能'], ['prazing', 'Prazing'], ['bond', '默契']];

    const PART_CN = { head: '头部', thorax: '胸部', abdomen: '腹部', larm: '左臂', rarm: '右臂', lleg: '左腿', rleg: '右腿' };
    const partRows = [];
    if (snap && snap.parts) {
      for (const k of ['head', 'thorax', 'abdomen', 'larm', 'rarm', 'lleg', 'rleg']) {
        const p = snap.parts[k];
        if (!p) continue;
        const partMax = { head: 90, thorax: 800, abdomen: 600, larm: 400, rarm: 400, lleg: 500, rleg: 500 };
        const max = p.maxHp || p.max || partMax[k] || 0;
        const pct = max > 0 ? Math.round((p.hp / max) * 100) : 100;
        partRows.push('<div class="char-row"><span>' + PART_CN[k] + '</span><b style="color:' +
          (pct >= 90 ? '#9fd4b0' : pct >= 60 ? '#ffd36b' : pct >= 30 ? '#ffab66' : '#ff6a6a') + '">' +
          (pct >= 90 ? '正常' : pct >= 60 ? '轻伤 ' + pct + '%' : pct >= 30 ? '重伤 ' + pct + '%' : '危重 ' + pct + '%') + '</b></div>');
      }
    }
    if (!partRows.length) partRows.push('<div class="char-row"><span>身体</span><b>无外伤</b></div>');

    const prazing = (attr.prazing || []).map(pid => {
      const t = this.app.engine.content.get('prazing', pid);
      if (!t) return '<div class="char-row"><span>' + esc(pid) + '</span><b>—</b></div>';
      return '<div class="char-row"><span>' + esc(t.name) + '</span><b>' + esc(t.desc || '') + '</b></div>';
    }).join('');
    const skills = (char.skills || []).map(sid => {
      const sk = this.app.engine.content.get('skills', sid);
      return '<span class="skill-row">' + esc(sk ? this.app.engine.i18n.t(sk.name) : sid) + '</span>';
    }).join('') || '<span class="skill-row">无技能</span>';

    let content = '';
    if (cat === 'body') {
      content = '<div class="char-block" style="border-top:none;margin-top:0;padding-top:0">' + partRows.join('') + '</div>'
        + '<div class="char-desc">部位伤会跨战局保留。回到据点后按床可以处理，但已经坏死的部位不会自己长回来。</div>';
    } else if (cat === 'skills') {
      content = '<div class="char-row"><span>技能</span><b>' + skills + '</b></div>'
        + '<div class="char-row"><span>技能等级</span><b>Lv.' + (attr.skillLevel || 1) + '</b></div>'
        + '<div class="char-row"><span>技能经验</span><b>' + (attr.skillExp || 0) + '</b></div>'
        + '<div class="char-desc">技能经验只在拿到住所之后的战局结算里增长；没有据点之前，所有人都不会成长。</div>';
    } else if (cat === 'prazing') {
      content = '<div class="char-desc" style="margin-top:0">Prazing 技巧只能通过神庙的 Assee 供奉与普勒语祷词获得，不能靠加点。</div>'
        + (prazing || '<div class="char-row"><span>已获得技巧</span><b>无</b></div>');
    } else if (cat === 'bond') {
      content = '<div class="char-row"><span>好感</span><b>' + esc(AFF_WORD(aff)) + '</b></div>'
        + '<div class="char-desc">' + esc(AFF_DESC(aff)) + '</div>'
        + '<div class="char-desc" style="color:#ffe0a0;margin-top:4px">“' + esc(greet) + '”</div>'
        + '<div class="char-row" style="border-top:1px solid rgba(255,255,255,.08);margin-top:8px"><span>默契</span><b>' + compat + ' · ' + esc(COMPAT_WORD(compat)) + '</b></div>'
        + '<div class="char-bar"><i style="width:' + Math.max(0, Math.min(100, compat / 28 * 100)) + '%"></i></div>'
        + '<div class="char-desc">' + (d.flags?.['rehearsed_' + id]
          ? '首次排练的好感奖励已领取。再次完成排练仍可改变默契。'
          : '完成一次双人排练并击中至少一个音符，好感 +1。中途退出不结算。') + '</div>'
        + '<button class="home-btn primary" data-rehearse>双人排练 · 45 秒</button>';
    } else {
      content = '<div class="char-row"><span>Aselevel</span><b>' + (typeof ase === 'number' ? ase.toFixed(2) : '—') + '</b></div>'
        + '<div class="char-row"><span>模板</span><b>' + esc(char.tag ? this.app.engine.i18n.t(char.tag) : '—') + '</b></div>'
        + '<div class="char-row"><span>主武器</span><b>' + esc(this._weaponName(gear.main || char.weapon)) + '</b></div>'
        + '<div class="char-row"><span>副武器</span><b>' + esc(this._weaponName(gear.side || char.sidearm)) + '</b></div>'
        + '<div class="char-row"><span>好感</span><b>' + esc(AFF_WORD(aff)) + '</b></div>'
        + '<div class="char-row"><span>默契</span><b>' + compat + '（' + esc(COMPAT_WORD(compat)) + '）</b></div>'
        + '<div class="char-desc">' + esc(AFF_DESC(aff)) + '</div>'
        + '<div class="char-desc" style="color:#ffe0a0;margin-top:4px">“' + esc(greet) + '”</div>';
    }

    const canPet = aff >= 0;
    const charBtns = roster.map(r => '<button class="char-tab' + (r.id === id ? ' on' : '') + '" data-char-sel="' + esc(r.id) + '"><i class="cast-disc" data-face="' + esc(r.id) + '"></i>' + esc(r.name) + '</button>').join('');
    const catBtns = CATS.map(([k, n]) => '<button class="char-tab' + (cat === k ? ' on' : '') + '" data-cat="' + k + '">' + n + '</button>').join('');
    const petHtml = this._tab === 'pet'
      ? `<div class="pet-zone">
           <div class="home-row">
             <button class="home-btn" data-pet="head" data-char="${id}" ${canPet ? '' : 'disabled'}>摸头</button>
             <button class="home-btn" data-pet="ear" data-char="${id}" ${canPet ? '' : 'disabled'}>摸耳羽</button>
             <button class="home-btn" data-pet="tail" data-char="${id}" ${canPet ? '' : 'disabled'}>摸尾巴</button>
             <button class="home-btn" data-pet="hand" data-char="${id}" ${canPet ? '' : 'disabled'}>握手</button>
           </div>
           <div class="pet-r" id="pet-r-${id}">${canPet ? '她允许你靠近。' : '她侧过身，不让你碰。'}</div>
         </div>`
      : `<div class="pet-zone"><div class="home-row">
           <button class="home-btn" data-gear="${id}">查看 / 更换装备</button>
         </div><div class="pet-r">${canPet ? '想摸她，就到她身边按互动——她会自己回应，不需要在这里点。' : '她对你还没有好脸色，不让你碰。'}</div></div>`;

    const portrait = { buwen: 'BuwenYe', kate: 'Kate', lingna: 'Lingna', yukino: 'NirienYukino' }[id];
    this.elBody.innerHTML = `<div class="char-panel">
      <div class="char-portrait">
        <div class="char-frame">
          <img src="${portrait ? 'imageResourse/' + portrait + '_wm.png' : 'assets/chibi/' + esc(id) + '.svg'}" decoding="async" alt="${esc(sel.name)}" onerror="if(this.src.endsWith('.png') && this.dataset.fallback){this.src=this.dataset.fallback}else{this.style.display='none';this.nextElementSibling.style.display='flex'}" data-fallback="${id === 'yukino' ? '' : 'assets/chibi/' + esc(id) + '.svg'}" >
          <div class="char-initial" style="display:none;color:${color}">${esc(String(sel.name || '?').slice(0, 1))}</div>
        </div>
        <div class="cp-name">${esc(sel.name)}</div>
        <div class="cp-aff">${esc(AFF_WORD(aff))}</div>
      </div>
      <div class="char-main">
        <div class="char-tabs">${charBtns}</div>
        <div class="char-tabs">${catBtns}</div>
        ${content}
        ${petHtml}
      </div>
    </div>`;
    this.elBody.querySelector('[data-rehearse]')?.addEventListener('click', async () => {
      if (this._rehearsal) return;
      const session = new RhythmGame({
        app:this.app, character:id, duration:45, title:'双人排练 · ' + sel.name,
        onFinish:result => {
          if (this._rehearsal !== session) return;
          session.destroy();
          this._rehearsal = null;
          if (!result.interrupted && result.hits > 0) {
            d.flags ||= {};
            const key = 'rehearsed_' + id;
            if (!d.flags[key]) {
              d.affection ||= {};
              d.affection[id] = (d.affection[id] || 0) + 1;
              d.flags[key] = true;
            }
            this.app.applyRhythmResult(result);
          }
          this.render();
        }
      });
      this._rehearsal = session;
      try { await session.start(); }
      catch (error) {
        if (this._rehearsal !== session) return;
        session.destroy();
        this._rehearsal = null;
        console.error('排练启动失败',error);
        const button = this.elBody.querySelector('[data-rehearse]');
        if (button) button.textContent = '启动失败 · 重试';
      }
    });
    this.elBody.querySelectorAll('[data-char-sel]').forEach(btn => {
      btn.addEventListener('click', () => { this._selectedChar = btn.dataset.charSel; this._petChar = btn.dataset.charSel; this.render(); });
    });
    this.elBody.querySelectorAll('[data-cat]').forEach(btn => {
      btn.addEventListener('click', () => { this._teamCat = btn.dataset.cat; this.render(); });
    });
    this.elBody.querySelectorAll('[data-pet]').forEach(btn => {
      btn.addEventListener('click', () => this._pet(btn.dataset.char, btn.dataset.pet));
    });
    this.elBody.querySelectorAll('[data-pet-open]').forEach(btn => {
      btn.addEventListener('click', () => { this._petChar = btn.dataset.petOpen; this._tab = 'pet'; this._teamCat = 'bond'; this.render(); });
    });
    this.elBody.querySelectorAll('[data-gear]').forEach(btn => {
      btn.addEventListener('click', () => this._gearPanel(btn.dataset.gear));
    });
  }

  _pet(id, part){
    const d = this._data();
    const aff = d.affection[id] || 0;
    const out = document.getElementById('pet-r-' + id);
    if (!out) return;
    out.textContent = this._petText(id, part, aff);
  }

  _petText(id, part, aff){
    return petLine(id, part, aff);
  }

  // 3D 住所里靠近队友时，由 GameApp.fieldAction('home.pet') 打开。
  openPet(charId){
    const d = this._data();
    if (!d || !charId) return;
    this._petChar = charId;
    this._tab = 'pet';
    this.open({ tab: 'pet', charId });
  }

  _gearPanel(id){
    const d = this._data();
    const char = this._char(id) || {};
    const gear = d.partyGear[id] || (d.partyGear[id] = { main: char.weapon, side: char.sidearm });
    const inv = this.app.inventory;
    const stashWeapons = [];
    if (inv) {
      for (const it of inv.items.values()) {
        if (!it || it.table !== 'weapons') continue;
        if (inv.parentOf.get(it.uid) !== 'c:stash') continue;
        stashWeapons.push(it);
      }
    }
    const rows = stashWeapons.slice(0, 20).map(it => {
      const def = this.app.engine.content.get('weapons', it.defId);
      const name = def ? this.app.engine.i18n.t(def.name) : it.defId;
      return `<div class="gear-row"><span>${esc(name)}</span><button class="home-btn" data-give="${it.uid}" data-char="${id}">给他/她</button></div>`;
    }).join('') || '<div class="home-empty">仓库里没有多余的枪。</div>';
    let suggest = '';
    if (stashWeapons.length) {
      const currentVal = (() => { const d0 = this.app.engine.content.get('weapons', gear.main); return d0 ? (d0.value || 0) : 0; })();
      const best = stashWeapons.map(it => ({ it, def: this.app.engine.content.get('weapons', it.defId) }))
        .filter(x => x.def).sort((a, b) => (b.def.value || 0) - (a.def.value || 0))[0];
      if (best && (best.def.value || 0) > currentVal * 1.15) {
        suggest = `<div class="gear-row" style="color:#bfe8c8"><span>建议：仓库里的「${esc(this.app.engine.i18n.t(best.def.name))}」更适合当前任务</span><button class="home-btn" data-give="${best.it.uid}" data-char="${id}">接受建议</button></div>`;
      }
    }
    this._showModal(`<h3>${esc(this._charName(id))} · 物品</h3>
      <div class="gear-row"><span>主武器</span><b>${esc(this._weaponName(gear.main))}</b></div>
      <div class="gear-row"><span>副武器</span><b>${esc(this._weaponName(gear.side))}</b></div>
      <div class="home-row" style="margin-top:10px">
        <button class="home-btn" data-take="${id}" data-slot="main">拿回主武器</button>
        <button class="home-btn" data-take="${id}" data-slot="side">拿回副武器</button>
      </div>
      <p class="shrine-prayer" style="margin-top:12px">枪靠在门边。给她一把，她会自己试；从她手里拿回去，她不会忘。</p>
      ${suggest}
      ${rows}
      <div class="home-row" style="justify-content:flex-end"><button class="home-btn" id="gear-close">关闭</button></div>`);
    this.elModalCard.querySelector('#gear-close')?.addEventListener('click', () => this._hideModal());
    this.elModalCard.querySelectorAll('[data-give]').forEach(btn => {
      btn.addEventListener('click', () => this._giveGear(btn.dataset.char, btn.dataset.give));
    });
    this.elModalCard.querySelectorAll('[data-take]').forEach(btn => {
      btn.addEventListener('click', () => this._takeGear(btn.dataset.take, btn.dataset.slot));
    });
  }

  _weaponName(id){
    if (!id) return '空';
    const def = this.app.engine.content.get('weapons', id);
    return def ? this.app.engine.i18n.t(def.name) : id;
  }

  _giveGear(id, uid){
    const inv = this.app.inventory;
    if (!inv || !uid) return;
    const item = inv.items.get(uid);
    if (!item || item.table !== 'weapons') return;
    if (item.belongsTo && item.belongsTo !== id && item.belongsTo !== 'captain') {
      this._hideModal();
      this._showModal('<h3>她不会拿</h3><p class="shrine-prayer">这把枪已经登记在别人名下。先从那个人那里拿回来，或者换一把。</p><div class="home-row"><button class="home-btn" id="gear-busy">好</button></div>');
      this.elModalCard.querySelector('#gear-busy')?.addEventListener('click', () => this._hideModal());
      return;
    }
    const d = this._data();
    const char = this._char(id) || {};
    const gear = d.partyGear[id] || (d.partyGear[id] = { main: char.weapon, side: char.sidearm });
    const _changed = gear.main !== item.defId || item.belongsTo !== id;
    gear.main = item.defId;
    // ★ 不销毁物品：枪留在仓库，但登记到队友名下；仓库会显示“谁的东西”。
    item.belongsTo = id;
    item.looted = false;
    if (_changed) d.affection[id] = (d.affection[id] || 0) + 1;
    this.app.asakaSave.save();
    if (this.app.bagUI) this.app.bagUI.refresh?.();
    this._hideModal();
    this._gearPanel(id);
  }

  _takeGear(id, slot){
    const d = this._data();
    const char = this._char(id) || {};
    const gear = d.partyGear[id] || (d.partyGear[id] = { main: char.weapon, side: char.sidearm });
    const defId = gear[slot];
    if (!defId) { this._hideModal(); return; }
    const inv = this.app.inventory;
    // ★ 她名下的那把枪可能还在仓库里：直接把它拿回来，不能凭空再生成一把（防复制）。
    let uid = null;
    if (inv) {
      for (const it of inv.items.values()) {
        if (!it || it.table !== 'weapons' || it.defId !== defId) continue;
        if (it.belongsTo !== id) continue;
        if (inv.parentOf.get(it.uid) !== 'c:stash') continue;
        uid = it.uid; break;
      }
    }
    if (uid) {
      let placed = false;
      for (const cName of ['bag', 'chest', 'pocket']) {
        if (inv.addToContainer(cName, uid).ok) { placed = true; break; }
      }
      if (!placed) { this._hideModal(); return; }
      const it = inv.items.get(uid);
      if (it) it.belongsTo = 'captain';
    } else {
      uid = inv ? inv.createItem('weapons', defId, { loadedQty: 0 }) : null;
      if (!uid) { this._hideModal(); return; }
      { const _it = inv.items.get(uid); if (_it) _it.belongsTo = 'captain'; }
      let placed = false;
      for (const cName of ['stash', 'bag', 'chest', 'pocket']) {
        if (inv.addToContainer(cName, uid).ok) { placed = true; break; }
      }
      if (!placed) { inv.destroyItem(uid); this._hideModal(); return; }
      const def = this.app.engine.content.get('weapons', defId);
      if (def && def.stdMag) {
        const mag = inv.createItem('attach', def.stdMag, { loadedQueue: [] });
        if (mag) inv.attachTo(uid, 'mag', mag);
      }
    }
    d.affection[id] = (d.affection[id] || 0) - 1;
    gear[slot] = null;
    this.app.asakaSave.save();
    this._hideModal();
    this._gearPanel(id);
  }

  _renderStash(d){
    const inv = this.app.inventory;
    const count = inv ? inv.containers.stash.items.size : 0;
    const value = inv ? inv.getContainerValue('stash') : 0;
    this.elBody.innerHTML = `<div class="home-card">
      <h3>大厅 · 仓库</h3>
      <p>大箱子靠墙放着。里面的东西按重量和大小码过，但没人替你决定该带什么。</p>
      <div class="big">${count} 件 · ${value} CP</div>
      <button class="home-btn primary" data-stash-open="1">打开箱子</button>
    </div>`;
    this.elBody.querySelector('[data-stash-open]')?.addEventListener('click', () => {
      this.close();
      if (this.app.bagUI) this.app.bagUI.toggle();
    });
  }

  _renderTerminal(d){
    const cur = this.app.engine.content.get('missions', d.missions.current);
    const home = d.home || {};
    const debt = Math.max(0, Number((d.flags && d.flags.home_debt) || home.debt || 0));
    this.elBody.innerHTML = `<div class="home-grid">
      <div class="home-card"><h3>流动信用点</h3><div class="big">${d.credits || 0} CP</div><p>买子弹、修门、付下个月的税。每一笔都要记。</p></div>
      <div class="home-card"><h3>Assee</h3><div class="big">${d.assee || 0}</div><p>神庙只认这个。信用点买不到，只能从战场上带回来。</p></div>
      <div class="home-card"><h3>当前主线</h3><h3 style="font-size:12px;letter-spacing:2px;margin-top:6px">${cur ? esc(this.app.engine.i18n.t(cur.title || cur.id)) : '暂无'}</h3><p>${cur ? esc(cur.chapter || '') : ''}</p></div>
      <div class="home-card"><h3>房契</h3><p>城北 · 旧仓库。${d.flags && d.flags.deed_one ? '契上只有你一个人的名字' : '契上写着三个人的名字'}${debt > 0 ? '，还欠 ' + debt + ' CP' : '，钱已经付清'}。</p></div>
      <div class="home-card"><h3>规矩</h3><p>门要锁，枪要拿，人要回来。\n门外的名字，写在门口的牌子上。</p></div>
      <div class="home-card"><h3>手头的事</h3><button class="home-btn" data-open-missions="1">看看手头的事</button></div>
    </div>`;
    this.elBody.querySelector('[data-open-missions]')?.addEventListener('click', () => {
      if (this.app.world && this.app.world.missions) this.app.world.missions.open();
      else this._showModal('<h3>手头的事</h3><p class="shrine-prayer">本子现在翻不开。手头的事：' + (cur ? esc(this.app.engine.i18n.t(cur.title || cur.id)) : '暂无') + '</p><div class="home-row"><button class="home-btn" id="m-close">关闭</button></div>');
      const btn = this.elModalCard.querySelector('#m-close');
      if (btn) btn.addEventListener('click', () => this._hideModal());
    });
  }

  _renderShrine(d){
    const roster = this._roster();
    const prazer = roster.filter(r => { const c = this._char(r.id); return c && c.prazer; });
    if (!prazer.length) {
      this.elBody.innerHTML = '<div class="home-empty">神庙的祭司看了看你的队伍：没有 Prazer，供奉无法生效。</div>';
      return;
    }
    const opts = prazer.map(r => `<option value="${r.id}">${esc(r.name)}</option>`).join('');
    this.elBody.innerHTML = `<div class="home-grid">
      <div class="home-card">
        <h3>神庙 · Assee 供奉</h3>
        <p>供坛只吃 Assee，不收信用点。小声念，祭司听得见；大声念，全城的 Prazer 都会听见——代价也更重。</p>
        <div class="big" style="font-size:16px">${d.assee || 0} <span style="font-size:10px;color:#8fa3b6">ASSEE</span></div>
        <div class="home-row" style="margin-top:8px">祝福对象：<select id="shrine-target" style="padding:5px;border-radius:5px;background:#0b1118;color:#dff0ff;border:1px solid rgba(150,190,230,.3)">${opts}</select></div>
        <div class="home-row" style="margin-top:10px">
          <button class="home-btn" data-offer="1">普通供奉 · ${this._templeCost(1)} Assee</button>
          <button class="home-btn primary" data-offer="2">全图广播 · ${this._templeCost(2)} Assee</button>
        </div>
        <p class="shrine-prayer">供奉之后，你要自己念一段普勒语祷词。庙里不会告诉你哪一句是对的；念对了，供坛下面会有东西回应。</p>
      </div>
      <div class="home-card"><h3>Prazing 技巧</h3><p class="shrine-prayer">${(this.app.engine.content.all('prazing') || []).map(t => '· ' + esc(t.name)).join('<br>')}</p></div>
    </div>`;
    this.elBody.querySelectorAll('[data-offer]').forEach(btn => {
      btn.addEventListener('click', () => this._offer(btn.dataset.offer, this.elBody.querySelector('#shrine-target').value));
    });
  }

  _templeCost(tier){
    const def = this.app.engine.content.get('temple', Number(tier) === 2 ? 'broadcast' : 'normal');
    return (def && def.assee) || (Number(tier) === 2 ? 60 : 20);
  }

  _offer(tier, target){
    const d = this._data();
    const cost = this._templeCost(tier);
    if ((d.assee || 0) < cost) {
      this._showModal('<h3>Assee 不足</h3><p class="shrine-prayer">供奉需要 ' + cost + ' Assee，当前只有 ' + (d.assee || 0) + ' Assee。\nAssee 不靠信用点购买，只能从战场上带回来。</p><div class="home-row"><button class="home-btn" id="o-close">关闭</button></div>');
      this.elModalCard.querySelector('#o-close')?.addEventListener('click', () => this._hideModal());
      return;
    }
    this._shrineTier = Number(tier) || 1;
    this._shrineTarget = target;
    this._showModal(`<h3>献上祷词</h3><p class="shrine-prayer">对象：${esc(this._charName(target))} · ${this._shrineTier === 2 ? '全图广播' : '普通供奉'} · 消耗 ${cost} Assee</p><textarea id="shrine-prayer-input" placeholder="在祭司面前念出祷词……"></textarea><div class="home-row" style="justify-content:flex-end;margin-top:10px"><button class="home-btn" id="p-cancel">取消</button><button class="home-btn primary" id="p-submit">献上</button></div>`);
    this.elModalCard.querySelector('#p-cancel')?.addEventListener('click', () => this._hideModal());
    this.elModalCard.querySelector('#p-submit')?.addEventListener('click', () => this._resolvePrayer());
  }

  _resolvePrayer(){
    const d = this._data();
    const target = this._shrineTarget;
    const tier = this._shrineTier || 1;
    const cost = this._templeCost(tier);
    if ((d.assee || 0) < cost) { this._hideModal(); return; }
    const text = (this.elModalCard.querySelector('#shrine-prayer-input')?.value || '').trim();
    d.assee = Math.max(0, (d.assee || 0) - cost);
    const tdef = this.app.engine.content.get('temple', tier === 2 ? 'broadcast' : 'normal') || {};
    const tricks = this.app.engine.content.all('prazing') || [];
    const hit = tricks.find(t => {
      const words = [t.id, t.name, ...(t.aliases || [])].filter(Boolean);
      return words.some(w => text.includes(w));
    });
    const chance = tdef.chance !== undefined ? tdef.chance : (tier === 2 ? 0.55 : 0.35);
    let result = '';
    if (hit && Math.random() < chance) {
      const attr = d.attributes[target] || (d.attributes[target] = { aselevel: 1, skillExp: 0, compatibility: d.compatibility[target] || 0 });
      attr.prazing = attr.prazing || [];
      if (!attr.prazing.includes(hit.id)) attr.prazing.push(hit.id);
      result = '祭司沉默了很久。你听见供坛下面有东西在回应。\n' + this._charName(target) + '记住了「' + hit.name + '」。';
    } else {
      d.compatibility[target] = (d.compatibility[target] || 0) + (tdef.compat !== undefined ? tdef.compat : (tier === 2 ? 4 : 2));
      result = hit
        ? '祷词对了，但回应只停留在供坛表面。' + this._charName(target) + '记住了你念过的词。'
        : '祭司摇了摇头。祷词没有落在正确的位置。';
    }
    d.affection[target] = (d.affection[target] || 0) + (tier === 2 ? 1 : 0);
    this.app.asakaSave.save();
    this._showModal(`<h3>供奉结束</h3><p class="shrine-prayer">${esc(result).replace(/\n/g, '<br>')}</p><div class="home-row" style="justify-content:flex-end"><button class="home-btn primary" id="o-done">离开</button></div>`);
    this.elModalCard.querySelector('#o-done')?.addEventListener('click', () => { this._hideModal(); this.render(); });
  }

  // 出战准备已迁移到 src/asaka/deploy.js（全屏大地图，可自由拖拽点位）。
}
