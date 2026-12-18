/* ============================================================
   LaiAsaka Engine · 通用动作进程（从 game.js 拆出）
   ------------------------------------------------------------
   职责：需要时间 + 可打断 + 有完成/取消回调的动作统一走这里。
   约束：默认动作独占主通道；命名通道各自互斥，被动效果独立。
   ============================================================ */

export class ActionProcess {
  constructor(world) {
    this.world = world;
    this.current = null;
    // ★ 被动进程：持续治疗/持续暴露等不需要玩家按住的进程。
    //   与 current（主动动作）互不阻塞，可以同时存在多个；UI 只显示主动动作。
    this.passives = [];
    this.channels = new Map();
  }

  isRunning(id) {
    if (!this.current) return false;
    if (id && this.current.id !== id) return false;
    return true;
  }

  hasPassive(id) {
    return this.passives.some(p => p.id === id);
  }

  startPassive(opts) {
    if (!opts || !opts.id) return false;
    // 同 id 被动默认不叠加，避免医疗兵每帧刷新出几十层治疗
    if (opts.unique !== false && this.hasPassive(opts.id)) return false;
    this.passives.push({
      id: opts.id,
      label: opts.label || opts.id,
      duration: Math.max(0.1, opts.duration || 1),
      elapsed: 0,
      onTick: opts.onTick || null,
      onComplete: opts.onComplete || null,
    });
    return true;
  }

  cancelPassive(id) {
    const idx = this.passives.findIndex(p => p.id === id);
    if (idx < 0) return false;
    this.passives.splice(idx, 1);
    return true;
  }

  clearPassives() {
    this.passives.length = 0;
  }

  start(opts) {
    if (opts?.channel) {
      if (this.channels.has(opts.channel) || !opts.id) return false;
      this.channels.set(opts.channel, { ...opts, duration: Math.max(0.01, opts.duration || 1), elapsed: 0 });
      return true;
    }
    if (this.current) return false;
    if (!opts || !opts.id) return false;
    this.current = {
      id: opts.id,
      label: opts.label || opts.id,
      duration: opts.duration || 1,
      elapsed: 0,
      visualKind: opts.visualKind,
      cancelable: opts.cancelable !== false,
      onComplete: opts.onComplete || null,
      onCancel: opts.onCancel || null,
      onTick: opts.onTick || null,
    };
    this.world._updateProgressUI();
    return true;
  }

  cancel(reason, force) {
    if (!this.current) return false;
    if (!this.current.cancelable && !force) return false;
    const proc = this.current;
    const progress = proc.duration > 0 ? Math.min(1, proc.elapsed / proc.duration) : 0;
    this.current = null;
    if (proc.onCancel) {
      try { proc.onCancel(reason, progress); }
      catch (e) { console.warn('[Process] onCancel err', e); }
    }
    this.world._updateProgressUI();
    return true;
  }

  cancelChannel(key, reason = '取消') {
    const job = this.channels.get(key);
    if (!job) return false;
    this.channels.delete(key);
    job.onCancel?.(reason, Math.min(1, job.elapsed / job.duration));
    return true;
  }

  update(dt) {
    if (this.channels.size) {
      for (const [key, job] of [...this.channels]) {
        if (this.channels.get(key) !== job) continue;
        job.elapsed = Math.min(job.duration, job.elapsed + dt);
        job.onTick?.(job.elapsed / job.duration, dt);
        if (this.channels.get(key) === job && job.elapsed >= job.duration) {
          this.channels.delete(key);
          job.onComplete?.();
        }
      }
    }
    // 被动进程先独立推进：即使没有 current，也要继续流血/治疗/暴露计时。
    for (let i = this.passives.length - 1; i >= 0; i--) {
      const pp = this.passives[i];
      pp.elapsed += dt;
      if (pp.onTick) {
        try { pp.onTick(Math.min(1, pp.elapsed / pp.duration), dt); }
        catch (e) { console.warn('[Process] passive onTick err', e); }
      }
      if (pp.elapsed >= pp.duration) {
        this.passives.splice(i, 1);
        if (pp.onComplete) {
          try { pp.onComplete(); }
          catch (e) { console.warn('[Process] passive onComplete err', e); }
        }
      }
    }
    if (!this.current) return;
    const p = this.current;
    p.elapsed += dt;
    // ★ 分段动作：医疗这类“持续注入/持续包扎”的动作每一帧都能产生部分效果，
    //   而不是等整段动作结束才一次性生效。onTick 失败不应打断整个动作。
    if (p.onTick) {
      try { p.onTick(Math.min(1, p.elapsed / Math.max(0.001, p.duration)), dt); }
      catch (e) { console.warn('[Process] onTick err', e); }
    }
    if (this.current !== p) return;
    if (p.elapsed >= p.duration) {
      this.current = null;
      this.world._updateProgressUI();
      if (p.onComplete) {
        try { p.onComplete(); }
        catch (e) { console.warn('[Process] onComplete err', e); }
      }
      return;
    }
    this.world._updateProgressUI();
  }

  getProgress() {
    if (!this.current) return null;
    const p = this.current;
    return {
      id: p.id,
      label: p.label,
      elapsed: p.elapsed,
      duration: p.duration,
      pct: Math.min(1, p.elapsed / p.duration),
      remain: Math.max(0, p.duration - p.elapsed),
    };
  }
}

