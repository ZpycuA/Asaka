/* ============================================================
   Straight 联机 · 战术视图
   ------------------------------------------------------------
   NetGame 是主机权威的 20Hz 小规模对局；这个视图把它画成可玩的俯视战场：
     · 本地玩家用 WASD/方向键移动，鼠标指向瞄准，左键/空格开火；
     · PVP 打其他玩家，PVE 打波次敌人；
     · 位置/血量/得分全部来自 NetGame 快照，不另造一套状态。
   它不接管 3D 撤离地图：那是“进入战区”按钮的事，两者互不冒充。
   ============================================================ */

const TEAM_COLORS = {
  alpha: '#5fd0ff',
  bravo: '#ff8b6a',
  ffa: '#cfe8ff',
  neutral: '#8fb0c8',
};

const WORLD_R = 42;
const VIEW_W = 960;
const VIEW_H = 540;

export class ArenaView {
  constructor(container, online) {
    this.host = container;
    this.online = online;
    this.active = false;
    this.canvas = null;
    this.ctx = null;
    this._keys = new Set();
    this._aim = { x: 0, y: 0 };
    this._raf = null;
    this._last = 0;
    this._bound = {};
    this._fireHeld = false;
  }

  mount() {
    if (!this.host || this.canvas) return this;
    const doc = this.host.ownerDocument || document;
    const wrap = doc.createElement('div');
    wrap.className = 'sx-arena';
    wrap.style.cssText = 'position:relative;width:100%;aspect-ratio:16/9;background:#060b12;border:1px solid rgba(105,170,235,.35);border-radius:8px;overflow:hidden';
    const canvas = doc.createElement('canvas');
    canvas.width = VIEW_W;
    canvas.height = VIEW_H;
    canvas.style.cssText = 'width:100%;height:100%;display:block;cursor:crosshair;touch-action:none';
    wrap.appendChild(canvas);
    const hint = doc.createElement('div');
    hint.style.cssText = 'position:absolute;left:8px;bottom:6px;color:#6f8fae;font:10px/1.4 ui-monospace,monospace;pointer-events:none';
    hint.textContent = 'WASD 移动 · 鼠标瞄准 · 左键/空格开火 · 数字 1/2 切队（仅脚本）';
    wrap.appendChild(hint);
    this.host.appendChild(wrap);
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this._wrap = wrap;
    this.host.style.display = 'none';

    this._bind(doc);
    this._loop();
    return this;
  }

  unmount() {
    this._unbind();
    if (this._raf) {
      const win = this.canvas?.ownerDocument?.defaultView;
      win?.cancelAnimationFrame?.(this._raf);
      this._raf = null;
    }
    if (this._wrap && this._wrap.parentNode) this._wrap.parentNode.removeChild(this._wrap);
    this.canvas = null;
    this._wrap = null;
    this.active = false;
  }

  setActive(on) {
    this.active = !!on;
    if (this.host) this.host.style.display = on ? 'block' : 'none';
    if (on && !this._last) this._last = performance.now();
  }

  _bind(doc) {
    const win = doc.defaultView || window;
    this._bound.keydown = (e) => {
      if (!this.active) return;
      const tag = e.target && e.target.tagName ? String(e.target.tagName).toLowerCase() : '';
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      const k = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) {
        e.preventDefault();
        this._keys.add(k);
        if (k === ' ') this._fire();
      }
    };
    this._bound.keyup = (e) => {
      this._keys.delete(e.key.toLowerCase());
    };
    this._bound.blur = () => this._keys.clear();
    this._bound.move = (e) => {
      const r = this.canvas.getBoundingClientRect();
      this._aim.x = (e.clientX - r.left) / Math.max(1, r.width) * VIEW_W;
      this._aim.y = (e.clientY - r.top) / Math.max(1, r.height) * VIEW_H;
    };
    this._bound.down = (e) => {
      if (!this.active) return;
      if (e.button !== undefined && e.button !== 0) return;
      e.preventDefault();
      this._fire();
    };
    win.addEventListener('keydown', this._bound.keydown);
    win.addEventListener('keyup', this._bound.keyup);
    win.addEventListener('blur', this._bound.blur);
    this.canvas.addEventListener('pointermove', this._bound.move);
    this.canvas.addEventListener('pointerdown', this._bound.down);
  }

  _unbind() {
    const win = this.canvas?.ownerDocument?.defaultView;
    if (!win) return;
    win.removeEventListener('keydown', this._bound.keydown);
    win.removeEventListener('keyup', this._bound.keyup);
    win.removeEventListener('blur', this._bound.blur);
    this.canvas.removeEventListener('pointermove', this._bound.move);
    this.canvas.removeEventListener('pointerdown', this._bound.down);
  }

  _self() {
    const net = this.online?.net;
    return net?.getSelf?.() || null;
  }

  _yawToAim(self) {
    if (!self) return 0;
    const p = this._worldToScreen(self.x ?? self.pos?.x ?? 0, self.z ?? self.pos?.z ?? 0);
    const dx = this._aim.x - p.x;
    const dy = this._aim.y - p.y;
    // 屏幕 y 向下，世界 z 向前：yaw 以 +z 为 0、向 +x 旋转
    return Math.atan2(dx, -dy);
  }

  _fire() {
    const net = this.online?.net;
    if (!net || net.role === 'idle') return;
    const self = this._self();
    if (!self) return;
    const yaw = this._yawToAim(self);
    const isPve = net.mode && net.mode.type === 'pve';
    try {
      net.command('fire', { yaw, pitch: 0, targetKind: isPve ? 'enemy' : 'player' });
    } catch (err) {
      // 未开始/已结束：不弹窗，避免大厅被异常打断
    }
  }

  _loop() {
    const win = this.canvas?.ownerDocument?.defaultView || window;
    const tick = (now) => {
      if (!this.canvas) return;
      const dt = Math.min(0.1, (now - (this._last || now)) / 1000);
      this._last = now;
      if (this.active) {
        this._input(dt);
        this._draw();
      }
      this._raf = win.requestAnimationFrame(tick);
    };
    this._raf = win.requestAnimationFrame(tick);
  }

  _input() {
    const net = this.online?.net;
    if (!net || net.role === 'idle') return;
    let fx = 0, fz = 0;
    const k = this._keys;
    if (k.has('w') || k.has('arrowup')) fz -= 1;
    if (k.has('s') || k.has('arrowdown')) fz += 1;
    if (k.has('a') || k.has('arrowleft')) fx -= 1;
    if (k.has('d') || k.has('arrowright')) fx += 1;
    const len = Math.hypot(fx, fz) || 1;
    const self = this._self();
    const yaw = self ? this._yawToAim(self) : 0;
    try {
      net.command('input', { moveX: fx / len, moveZ: fz / len, yaw, pitch: 0 });
    } catch (_) {}
  }

  _worldToScreen(x, z) {
    const s = Math.min(VIEW_W, VIEW_H) / (WORLD_R * 2);
    return { x: VIEW_W / 2 + x * s, y: VIEW_H / 2 + z * s, s };
  }

  _draw() {
    const ctx = this.ctx;
    if (!ctx) return;
    const net = this.online?.net;
    ctx.clearRect(0, 0, VIEW_W, VIEW_H);
    // 网格
    ctx.strokeStyle = 'rgba(90,140,190,.14)';
    ctx.lineWidth = 1;
    for (let g = -WORLD_R; g <= WORLD_R; g += 6) {
      const a = this._worldToScreen(g, -WORLD_R);
      const b = this._worldToScreen(g, WORLD_R);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      const c = this._worldToScreen(-WORLD_R, g);
      const d = this._worldToScreen(WORLD_R, g);
      ctx.beginPath(); ctx.moveTo(c.x, c.y); ctx.lineTo(d.x, d.y); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(105,170,235,.35)';
    const o = this._worldToScreen(-WORLD_R, -WORLD_R);
    ctx.strokeRect(o.x, o.y, WORLD_R * 2 * o.s, WORLD_R * 2 * o.s);

    if (!net) {
      ctx.fillStyle = '#8fb0c8';
      ctx.font = '16px ui-monospace,monospace';
      ctx.fillText('未连接：创建本地房间后开始', 24, 32);
      return;
    }
    const self = this._self();
    const players = (net.getInterpolatedPlayers ? net.getInterpolatedPlayers() : net.getPlayers()) || [];
    const enemies = (net.state && Array.isArray(net.state.enemies)) ? net.state.enemies : [];

    // PVE 敌人
    for (const e of enemies) {
      if (!e || !e.alive) continue;
      const p = this._worldToScreen(e.pos ? e.pos.x : e.x, e.pos ? e.pos.z : e.z);
      ctx.fillStyle = '#ff6a5a';
      ctx.beginPath(); ctx.arc(p.x, p.y, 8, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,140,120,.9)';
      ctx.font = '10px ui-monospace,monospace';
      ctx.fillText(e.name || e.id, p.x + 10, p.y + 3);
    }

    // 玩家
    const selfId = net.selfId;
    for (const pl of players) {
      if (!pl || pl.id === selfId || !pl.alive) continue;
      const x = pl.x ?? pl.pos?.x ?? 0;
      const z = pl.z ?? pl.pos?.z ?? 0;
      const p = this._worldToScreen(x, z);
      const color = pl.team === 'alpha' ? TEAM_COLORS.alpha
        : pl.team === 'bravo' ? TEAM_COLORS.bravo : TEAM_COLORS.ffa;
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.arc(p.x, p.y, 9, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#dce9f5';
      ctx.font = '11px ui-monospace,monospace';
      ctx.fillText(pl.name || pl.id, p.x + 11, p.y + 4);
      // 朝向
      ctx.strokeStyle = color;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x + Math.sin(pl.yaw || 0) * 16, p.y - Math.cos(pl.yaw || 0) * 16);
      ctx.stroke();
      // 血条
      ctx.fillStyle = 'rgba(0,0,0,.6)';
      ctx.fillRect(p.x - 12, p.y - 18, 24, 4);
      ctx.fillStyle = pl.hp > 40 ? '#7fe0a0' : '#ff8b6a';
      ctx.fillRect(p.x - 12, p.y - 18, 24 * Math.max(0, Math.min(1, pl.hp / (pl.maxHp || 100))), 4);
    }

    // 自己
    if (self) {
      const p = this._worldToScreen(self.x ?? self.pos?.x ?? 0, self.z ?? self.pos?.z ?? 0);
      ctx.fillStyle = '#ffe08a';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - 11);
      ctx.lineTo(p.x - 8, p.y + 8);
      ctx.lineTo(p.x + 8, p.y + 8);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(255,224,138,.5)';
      ctx.beginPath(); ctx.arc(p.x, p.y, 18, 0, Math.PI * 2); ctx.stroke();
      if (!self.alive) {
        ctx.fillStyle = 'rgba(255,90,90,.9)';
        ctx.font = 'bold 20px ui-monospace,monospace';
        ctx.fillText('倒地 · ' + Math.ceil(self.respawnIn || 0) + 's', VIEW_W / 2 - 70, VIEW_H - 24);
      }
    }

    // HUD
    const mode = net.mode;
    ctx.fillStyle = 'rgba(8,14,22,.78)';
    ctx.fillRect(0, 0, VIEW_W, 34);
    ctx.fillStyle = '#a8d8ff';
    ctx.font = 'bold 14px ui-monospace,monospace';
    ctx.fillText(`${(mode && mode.name) || '对局'} · ${(mode && mode.type === 'pve') ? 'PVE' : 'PVP'} · ${players.length} 人`, 14, 22);
    if (self) {
      ctx.fillStyle = '#ffe08a';
      ctx.textAlign = 'right';
      ctx.fillText(`HP ${Math.round(self.hp)} · 击杀 ${self.kills || 0} · 得分 ${self.score || 0}`, VIEW_W - 14, 22);
      ctx.textAlign = 'left';
    }
    if (net.ended) {
      ctx.fillStyle = 'rgba(0,0,0,.6)';
      ctx.fillRect(0, VIEW_H / 2 - 40, VIEW_W, 80);
      ctx.fillStyle = '#ffd36a';
      ctx.font = 'bold 28px ui-monospace,monospace';
      ctx.textAlign = 'center';
      ctx.fillText('对局结束', VIEW_W / 2, VIEW_H / 2 + 4);
      ctx.textAlign = 'left';
    }
  }
}
