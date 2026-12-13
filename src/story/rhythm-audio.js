/* ============================================================
   Asaka · 音游的程序化音乐（WebAudio）
   ------------------------------------------------------------
   没有音频资产时，也不能用“静音音游”糊弄：
     · 用 WebAudio 现场合成鼓/贝斯/铺底/琶音；
     · 谱面时间以同一个 AudioContext 时钟为准，音画同源；
     · 所有节点在 start/stop 时统一断开，不把振荡器留给下一局。
   真正的音乐 assets 到位后，只需把 _scheduleBeat 换成 playBGM。
   ============================================================ */

const SCALE = [0, 2, 3, 5, 7, 8, 10]; // 自然小调
const PROG = [
  { root: 45, chord: [0, 3, 7] },   // Am
  { root: 41, chord: [0, 4, 7] },   // F
  { root: 48, chord: [0, 4, 7] },   // C
  { root: 43, chord: [0, 4, 7] },   // G
];

function midiToHz(m) { return 440 * Math.pow(2, (m - 69) / 12); }

export class RhythmAudio {
  constructor(settings = {}) {
    this.settings = settings || {};
    this.ctx = null;
    this.master = null;
    this.musicGain = null;
    this.sfxGain = null;
    this.startAt = 0;
    this.bpm = 128;
    this.duration = 90;
    this._nextBeat = 0;
    this._nextEighth = 0;
    this._noise = null;
    this._stopped = false;
    this._fallbackStart = 0;
    this._usingFallback = false;
  }

  get volume() {
    return typeof this.settings.musicVolume === 'number' ? this.settings.musicVolume : 0.62;
  }

  get sfxVolume() {
    return typeof this.settings.sfxVolume === 'number' ? this.settings.sfxVolume : 0.8;
  }

  async start({ bpm = 128, duration = 90 } = {}) {
    this.bpm = bpm;
    this.duration = duration;
    this._stopped = false;
    const AC = (typeof window !== 'undefined') && (window.AudioContext || window.webkitAudioContext);
    if (!AC) {
      this._usingFallback = true;
      this._fallbackStart = performance.now() / 1000;
      return false;
    }
    try {
      this.ctx = new AC();
      const ctx = this.ctx;
      let timer;
      try {
        await Promise.race([ctx.resume(), new Promise((_,reject) => {
          timer = setTimeout(() => reject(new Error('audio start timed out')), 1200);
        })]);
        if (ctx !== this.ctx || this._stopped) return false;
        if (ctx.state === 'suspended') throw new Error('audio suspended');
      } finally { clearTimeout(timer); }
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.9;
      this.master.connect(this.ctx.destination);
      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = this.volume;
      this.musicGain.connect(this.master);
      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.sfxVolume;
      this.sfxGain.connect(this.master);
      this._noise = this._makeNoiseBuffer();
      // 0.18s 的准备时间，避免第一拍被浏览器调度吞掉。
      this.startAt = this.ctx.currentTime + 0.18;
      this._nextBeat = 0;
      this._nextEighth = 0;
      this._usingFallback = false;
      return true;
    } catch (e) {
      try { this.ctx?.close()?.catch(()=>{}); } catch (_) {}
      this.ctx = null;
      console.warn('[RhythmAudio] WebAudio 不可用，回退到静音时钟', e);
      this._usingFallback = true;
      this._fallbackStart = performance.now() / 1000;
      return false;
    }
  }

  // 以 AudioContext 为准；没有音频时退回 performance，音游仍然可玩。
  time() {
    if (this.ctx && !this._usingFallback) return this.ctx.currentTime - this.startAt;
    return performance.now() / 1000 - this._fallbackStart;
  }

  beat() {
    return this.time() * this.bpm / 60;
  }

  setVolumes({ musicVolume, sfxVolume } = {}) {
    if (typeof musicVolume === 'number' && this.musicGain) this.musicGain.gain.value = musicVolume;
    if (typeof sfxVolume === 'number' && this.sfxGain) this.sfxGain.gain.value = sfxVolume;
  }

  // 暂停用 AudioContext.suspend()，不要 stop/restart：时钟停住，谱面不会回到开头。
  suspend() {
    if (!this.ctx) return;
    try { this.ctx.suspend().catch(() => {}); } catch (_) {}
  }

  resume() {
    if (!this.ctx) return;
    try { this.ctx.resume().catch(() => {}); } catch (_) {}
  }

  // 没有 WebAudio 时，暂停必须手动把 fallback 起点往后推，否则恢复后音符会集体过期。
  shiftClock(seconds) {
    if (!this._usingFallback) return;
    this._fallbackStart += Math.max(0, Number(seconds) || 0);
  }

  _makeNoiseBuffer() {
    const len = Math.floor(this.ctx.sampleRate * 0.5);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  _gainAt(t, value, attack, decay, dest) {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, value), t + Math.max(0.002, attack));
    g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(attack + 0.01, attack + decay));
    g.connect(dest || this.musicGain);
    return g;
  }

  _tone(t, hz, dur, opts = {}) {
    if (!this.ctx) return;
    const g = this._gainAt(t, opts.gain || 0.12, opts.attack || 0.005, dur, opts.dest);
    const o = this.ctx.createOscillator();
    o.type = opts.type || 'sine';
    o.frequency.setValueAtTime(hz, t);
    if (opts.toHz) o.frequency.exponentialRampToValueAtTime(Math.max(20, opts.toHz), t + dur);
    o.connect(g);
    o.start(t);
    o.stop(t + dur + 0.03);
    o.onended = () => { try { o.disconnect(); g.disconnect(); } catch (_) {} };
  }

  _kick(t) {
    this._tone(t, 150, 0.20, { toHz: 46, gain: 0.9, type: 'sine', attack: 0.003 });
  }

  _snare(t) {
    if (!this.ctx || !this._noise) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this._noise;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 1800; bp.Q.value = 0.8;
    const g = this._gainAt(t, 0.28, 0.002, 0.16);
    src.connect(bp).connect(g);
    src.start(t); src.stop(t + 0.22);
    src.onended = () => { try { src.disconnect(); bp.disconnect(); g.disconnect(); } catch (_) {} };
    this._tone(t, 190, 0.09, { gain: 0.18, type: 'triangle' });
  }

  _hat(t, open = false) {
    if (!this.ctx || !this._noise) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this._noise;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass'; hp.frequency.value = 7000;
    const g = this._gainAt(t, open ? 0.10 : 0.055, 0.001, open ? 0.12 : 0.035);
    src.connect(hp).connect(g);
    src.start(t); src.stop(t + (open ? 0.16 : 0.06));
    src.onended = () => { try { src.disconnect(); hp.disconnect(); g.disconnect(); } catch (_) {} };
  }

  _bass(t, midi, dur) {
    this._tone(t, midiToHz(midi), dur, { gain: 0.13, type: 'triangle', attack: 0.01 });
  }

  _pad(t, midis, dur) {
    if (!this.ctx) return;
    const g = this._gainAt(t, 0.035, 0.12, dur);
    for (const midi of midis) {
      const o = this.ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = midiToHz(midi);
      o.connect(g);
      o.start(t); o.stop(t + dur + 0.1);
      o.onended = () => { try { o.disconnect(); } catch (_) {} };
    }
    setTimeout(() => { try { g.disconnect(); } catch (_) {} }, Math.max(500, (dur + 0.3) * 1000));
  }

  _lead(t, midi, dur) {
    this._tone(t, midiToHz(midi), dur, { gain: 0.055, type: 'square', attack: 0.004 });
  }

  _scheduleBeat(beat, t) {
    const bar = Math.floor(beat / 4);
    const prog = PROG[bar % PROG.length];
    if (beat % 4 === 0) this._pad(t, prog.chord.map(n => prog.root + 12 + n), (60 / this.bpm) * 3.8);
    if (beat % 2 === 0) this._kick(t);
    if (beat % 4 === 1 || beat % 4 === 3) this._snare(t);
    this._bass(t, prog.root - 12 + (beat % 4 === 3 ? 7 : 0), (60 / this.bpm) * 0.85);
    // 副歌加琶音：和谱面的密集段对齐。
    if (beat >= 32) {
      const n = SCALE[(beat * 2) % SCALE.length];
      this._lead(t + (60 / this.bpm) * 0.5, prog.root + 24 + n, (60 / this.bpm) * 0.38);
    }
  }

  update() {
    if (!this.ctx || this._stopped || this._usingFallback) return;
    const ahead = this.ctx.currentTime + 0.30;
    const beatSec = 60 / this.bpm;
    const maxBeat = Math.floor(this.duration / beatSec) + 4;
    while (this._nextBeat <= maxBeat) {
      const t = this.startAt + this._nextBeat * beatSec;
      if (t > ahead) break;
      if (t >= this.ctx.currentTime) this._scheduleBeat(this._nextBeat, t);
      this._nextBeat++;
    }
    while (this._nextEighth <= maxBeat * 2) {
      const t = this.startAt + this._nextEighth * beatSec * 0.5;
      if (t > ahead) break;
      if (t >= this.ctx.currentTime) this._hat(t, this._nextEighth % 8 === 0);
      this._nextEighth++;
    }
  }

  // 结算/命中反馈：短促、分层，不靠文字。
  playHit(grade) {
    if (!this.ctx || this._stopped || !this.sfxGain) return;
    const t = this.ctx.currentTime + 0.005;
    if (grade === 'perfect') {
      this._tone(t, 1320, 0.08, { gain: 0.10, type: 'sine', dest: this.sfxGain });
      this._tone(t + 0.02, 1980, 0.10, { gain: 0.06, type: 'sine', dest: this.sfxGain });
    } else if (grade === 'excellent') {
      this._tone(t, 980, 0.07, { gain: 0.07, type: 'sine', dest: this.sfxGain });
    } else if (grade === 'good') {
      this._tone(t, 620, 0.06, { gain: 0.05, type: 'triangle', dest: this.sfxGain });
    }
  }

  playMiss() {
    if (!this.ctx || this._stopped || !this.sfxGain) return;
    const t = this.ctx.currentTime + 0.005;
    this._tone(t, 160, 0.12, { toHz: 90, gain: 0.08, type: 'sawtooth', dest: this.sfxGain });
  }

  stop() {
    this._stopped = true;
    if (!this.ctx) return;
    try {
      if (this.musicGain) this.musicGain.gain.linearRampToValueAtTime(0, this.ctx.currentTime + 0.18);
    } catch (_) {}
    const ctx = this.ctx;
    setTimeout(() => { try { ctx.close(); } catch (_) {} }, 320);
    this.ctx = null;
    this.master = null;
    this.musicGain = null;
    this.sfxGain = null;
  }
}
