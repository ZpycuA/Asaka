/* ============================================================
   LaiAsaka · 热成像投影（真实模型第二渲染通道）
   ------------------------------------------------------------
   旧实现是给每个热源克隆一套白色剪影，再叠一张全屏滤镜；
   那是“贴纸”，不是热像。这里改成：
     1. 主场景先渲到 RT；
     2. 同一批**真实网格**（同一套几何、同一套骨骼姿态）
        临时换上按部位温度着色材质，渲到热像 RT；
     3. 全屏合成：镜片内采样热像、镜片外压黑，头盔模式整屏。
   墙、树、尸体、枪械都参与深度测试，所以热像会被真实遮挡，
   也会因为自身材料/部位得到不同温度，而不是一团白。
   ============================================================ */

import * as THREE from 'three';
import { modelQuality } from './quality.js';

const HEAT_STOPS = [
  [0.00, 0x05070a],
  [0.12, 0x14181c],
  [0.26, 0x2c3238],
  [0.42, 0x5b626a],
  [0.58, 0x9aa0a6],
  [0.72, 0xd9d2c3],
  [0.86, 0xfff1cf],
  [1.00, 0xffffff],
];

function heatColor(h) {
  const v = Math.max(0, Math.min(1, h));
  for (let i = 1; i < HEAT_STOPS.length; i++) {
    const [p1, c1] = HEAT_STOPS[i - 1];
    const [p2, c2] = HEAT_STOPS[i];
    if (v <= p2) {
      const t = (v - p1) / Math.max(1e-6, p2 - p1);
      const r1 = (c1 >> 16) & 255, g1 = (c1 >> 8) & 255, b1 = c1 & 255;
      const r2 = (c2 >> 16) & 255, g2 = (c2 >> 8) & 255, b2 = c2 & 255;
      return (Math.round(r1 + (r2 - r1) * t) << 16)
        | (Math.round(g1 + (g2 - g1) * t) << 8)
        | Math.round(b1 + (b2 - b1) * t);
    }
  }
  return 0xffffff;
}

// 人形部位温度：脸/头最热，躯干其次，四肢再低，护具/枪械接近环境。
const PART_HEAT = {
  head: 0.99,
  thorax: 0.84,
  abdomen: 0.80,
  larm: 0.68, rarm: 0.68,
  lleg: 0.64, rleg: 0.64,
};

export class ThermalProjector {
  constructor(renderer3d) {
    this.r3d = renderer3d;
    this.renderer = renderer3d.renderer;
    this.active = false;
    this.mode = 'scope'; // 'scope' | 'mount'
    this.range = 42;
    this._rtMain = null;
    this._rtThermal = null;
    this._w = 1; this._h = 1;
    this._swapped = [];
    this._heatMats = new Map();
    this._origFog = undefined;
    this._origClear = new THREE.Color();
    this._savedClearSet = false;
    this._time = 0;
    this._buildComposite();
  }

  _buildComposite() {
    this._quadScene = new THREE.Scene();
    this._quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this._quadCam.position.z = 1;
    this._mat = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tMain: { value: null },
        tThermal: { value: null },
        uRes: { value: new THREE.Vector2(1, 1) },
        uTime: { value: 0 },
        uLens: { value: 1 },
        uLensR: { value: 0.24 },
        uGain: { value: 1.0 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
      `,
      fragmentShader: `
        precision highp float;
        varying vec2 vUv;
        uniform sampler2D tMain;
        uniform sampler2D tThermal;
        uniform vec2 uRes;
        uniform float uTime;
        uniform float uLens;
        uniform float uLensR;
        uniform float uGain;
        float hash(vec2 p){
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }
        void main(){
          vec2 uv = vUv;
          vec2 c = vec2(0.5, 0.5);
          float aspect = uRes.x / max(1.0, uRes.y);
          vec2 d = (uv - c) * vec2(aspect, 1.0);
          float dist = length(d);
          // 注意：smoothstep 的 edge0 必须小于 edge1；反过来在部分 GPU 上是未定义行为，
          // 会直接把镜片内判成黑色。这里用 1 - smoothstep 表示“内部为 1”。
          float inside = uLens > 0.5 ? (1.0 - smoothstep(uLensR * 0.975, uLensR, dist)) : 1.0;

          vec2 tuv = uv;
          if (uLens > 0.5) {
            float r = dist / max(0.0001, uLensR);
            tuv = c + (uv - c) * (1.0 + 0.075 * r * r);
          }
          vec3 th = texture2D(tThermal, clamp(tuv, 0.001, 0.999)).rgb * uGain;
          vec3 mainCol = texture2D(tMain, clamp(uv, 0.001, 0.999)).rgb;
          // 兜底：热像通道异常（材质/RT/驱动）时，至少保留 10% 的正常画面亮度，
          // 避免整个镜片变成纯黑不可用；正常时这层几乎看不见。
          th = max(th, mainCol * 0.10);
          th = pow(max(th, vec3(0.0)), vec3(1.12));
          float scan = 0.955 + 0.045 * sin(uv.y * uRes.y * 1.6 + uTime * 9.0);
          float grain = (hash(uv * uRes + uTime * 37.0) - 0.5) * 0.045;
          th = th * scan + grain;

          vec3 col;
          if (uLens > 0.5) {
            // 镜片外不再纯黑：保留 20% 正常画面，避免开热像后完全失去周边视野。
            col = mix(mainCol * 0.20, th, inside);
            float ring = 1.0 - smoothstep(0.0, 0.0035, abs(dist - uLensR));
            col += vec3(0.46, 0.38, 0.22) * ring * 0.45;
          } else {
            float vig = 1.0 - smoothstep(0.30, 0.92, dist);
            col = mix(vec3(0.0), th, clamp(vig, 0.0, 1.0));
          }
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this._mat);
    quad.frustumCulled = false;
    this._quadScene.add(quad);
  }

  resize(w, h) {
    if (w === this._w && h === this._h) return;
    this._w = Math.max(1, w | 0);
    this._h = Math.max(1, h | 0);
    const scaleBase = this.mode === 'mount' ? 0.7 : 0.85;
    const q = modelQuality();
    const scale = Math.max(0.35, scaleBase * (q.thermalScale || 1));
    const tw = Math.max(2, Math.round(this._w * scale));
    const th = Math.max(2, Math.round(this._h * scale));
    for (const key of ['_rtMain', '_rtThermal']) {
      const old = this[key];
      if (old) old.dispose();
      this[key] = new THREE.WebGLRenderTarget(tw, th, {
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        format: THREE.RGBAFormat,
        type: THREE.UnsignedByteType,
        depthBuffer: true,
        stencilBuffer: false,
      });
    }
    this._mat.uniforms.uRes.value.set(this._w, this._h);
    this._mat.uniforms.uLensR.value = Math.max(0.08, 0.25 * Math.min(this._w, this._h) / this._h);
  }

  _thermalMat(heat) {
    const key = Math.round(heat * 50) / 50;
    let m = this._heatMats.get(key);
    if (!m) {
      m = new THREE.MeshBasicMaterial({
        color: heatColor(key),
        fog: true,
        toneMapped: false,
      });
      this._heatMats.set(key, m);
    }
    return m;
  }

  // 由 game.js 每帧/切换时传入热源根节点：{ root, kind }
  setActive(active, opts = {}) {
    if (!active) {
      this.active = false;
      return;
    }
    this.mode = opts.mode || 'scope';
    this.range = opts.range || (this.mode === 'mount' ? 30 : 42);
    this._hotRoots = (opts.hotRoots || []).filter(h => h && h.root);
    // 画质档位/模式变化时强制重算 RT 尺寸（低画质热像按比例降分辨率）。
    const qid = modelQuality().level + ':' + this.mode;
    if (this._rtQuality !== qid) { this._rtQuality = qid; this._w = 0; this._h = 0; }
    const win = typeof window !== 'undefined' ? window : null;
    this.resize(win ? win.innerWidth : this._w, win ? win.innerHeight : this._h);
    this.active = true;
  }

  _heatForMesh(o, rootKind) {
    if (!o || !o.isMesh) return 0;
    const ud = o.userData || {};
    if (typeof ud.thermalHeat === 'number') return ud.thermalHeat;
    if (rootKind) {
      if (ud.part && PART_HEAT[ud.part] !== undefined) return PART_HEAT[ud.part];
      // 头盔/护甲/枪械：比皮肤冷，但仍有体温传导
      return rootKind === 'enemy' ? 0.5 : (rootKind === 'ally' ? 0.58 : 0.55);
    }
    const mat = o.material;
    if (mat && mat.emissive && mat.emissiveIntensity > 0) {
      const e = mat.emissive;
      const l = 0.2126 * e.r + 0.7152 * e.g + 0.0722 * e.b;
      if (l > 0.25) return 0.95;
    }
    if (mat && mat.color) {
      const c = mat.color;
      const lum = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
      // 环境温度跟着材质明度走：深色金属/沥青更冷，浅色墙面稍暖。
      // Three 的颜色管理会把 sRGB 十六进制转成线性，0.30 实际显示仍偏黑；
      // 这里把下限抬到 0.42，保证没有热源时也能看清地形轮廓。
      return 0.42 + lum * 0.20;
    }
    return 0.12;
  }

  // 只在热源集合变化时重建“材质计划”；每帧只做一次数组赋值，不再全场景 traverse。
  _buildPlan() {
    const scene = this.r3d.scene;
    const rootKinds = new Map();
    for (const h of (this._hotRoots || [])) {
      if (!h || !h.root) continue;
      rootKinds.set(h.root, h.kind || 'enemy');
      h.root.userData.__thermalKind = h.kind || 'enemy';
    }
    const plan = [];
    scene.traverse(o => {
      if (!o.isMesh || !o.geometry) return;
      if (o.userData && o.userData.isBossBeacon) return;
      if (o.isSprite || o.isLine) return;
      let rootKind = null;
      let p = o;
      while (p) {
        if (rootKinds.has(p)) { rootKind = rootKinds.get(p); break; }
        p = p.parent;
      }
      if (!rootKind && o.userData && o.userData.__thermalKind) rootKind = o.userData.__thermalKind;
      const heat = this._heatForMesh(o, rootKind);
      const mat = this._thermalMat(heat);
      plan.push({ mesh: o, mat: o.material, heatMat: mat, renderOrder: o.renderOrder });
    });
    this._plan = plan;
  }

  _applyPlan() {
    for (const s of (this._plan || [])) {
      if (!s || !s.mesh) continue;
      s.mesh.material = s.heatMat;
      s.mesh.renderOrder = 0;
    }
  }

  _restorePlan() {
    for (const s of (this._plan || [])) {
      if (!s || !s.mesh) continue;
      s.mesh.material = s.mat;
      s.mesh.renderOrder = s.renderOrder;
    }
  }

  render(dt) {
    if (!this.active) return false;
    if (!this._rtMain || !this._rtThermal) this.resize(this._w, this._h);
    const r3d = this.r3d;
    const scene = r3d.scene;
    const camera = r3d.camera;
    const renderer = this.renderer;
    this._time += dt || 0.016;
    this._mat.uniforms.uTime.value = this._time;

    const prevTarget = renderer.getRenderTarget();
    const prevAutoClear = renderer.autoClear;
    renderer.autoClear = true;

    const sig = (this._hotRoots || []).map(h => h.root.uuid + ':' + h.kind).join('|');
    this._planAge = (this._planAge || 0) + (dt || 0.016);
    // 热源变化时立刻重建；否则每 1.5 秒重建一次，把新刷出的弹道/火焰/掉落物也纳入温度表。
    if (!this._plan || this._planSig !== sig || this._planAge > 1.5) {
      this._buildPlan();
      this._planSig = sig;
      this._planAge = 0;
    }

    // 1) 热像通道：同一批真实网格、真实深度
    this._applyPlan();
    const fogColor = 0x05070a;
    this._origFog = scene.fog;
    scene.fog = new THREE.Fog(fogColor, this.range * 0.45, this.range * 1.05);
    this._savedClear = renderer.getClearColor(new THREE.Color());
    this._savedClearAlpha = renderer.getClearAlpha();
    renderer.setClearColor(fogColor, 1);
    renderer.setRenderTarget(this._rtThermal);
    renderer.render(scene, camera);

    // 2) 还原场景设置与原始材质
    scene.fog = this._origFog;
    renderer.setClearColor(this._savedClear, this._savedClearAlpha);
    this._restorePlan();

    // 3) 正常画面（主画面在镜片外仍要正确，不是拿热像冒充）
    renderer.setRenderTarget(this._rtMain);
    renderer.render(scene, camera);
    renderer.setRenderTarget(prevTarget);

    // 4) 合成
    this._mat.uniforms.tMain.value = this._rtMain.texture;
    this._mat.uniforms.tThermal.value = this._rtThermal.texture;
    this._mat.uniforms.uLens.value = this.mode === 'scope' ? 1 : 0;
    this._mat.uniforms.uGain.value = this.mode === 'scope' ? 1.2 : 1.05;
    renderer.render(this._quadScene, this._quadCam);
    renderer.autoClear = prevAutoClear;
    return true;
  }
}
