/* ============================================================
   LaiAsaka · 主模式 3D 现场（街区 / 土地管理部 / 住所 / 神庙）
   ------------------------------------------------------------
   本模块只负责“看得见、走得到、能互动”的实体场景：
     · 城市：路面、路灯、摊位、招牌、平民、剧情 NPC；
     · 室内：住所大厅、土地管理部、神庙，全部用实体网格 + 家具；
     · 交互站点（stations）：靠近后按 Tab / 点「互动」按钮触发；
     · 任务信标：world.pois 的金色任务点 + 3D 光柱。
   流程判断（什么时候播哪一章、买不买房）在 GameApp.fieldAction，
   本模块不写存档、不改任务进度、不播放剧情，只回调 app。

   坐标来源：src/asaka/sites.js（唯一真相源）。
   室内布局：本文件的 INTERIORS 同时生成碰撞（getFieldLayout）与网格，
   禁止在别处再手写一套家具坐标。
   ============================================================ */

import * as THREE from 'three';
import { ASAKA_SITES } from './sites.js';
import { petLine } from '../home.js';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const FONT = '-apple-system,"PingFang SC","Microsoft YaHei",sans-serif';
const HALF = (size) => size / 2;

/* ============================================================
   0. 室内规格（碰撞 + 网格同源）
   ============================================================ */
function wall(x, z, w, d, h = 3.2, color = '#4b4238') {
  return { kind: 'wall', x, z, w, d, h, color };
}
function prop(type, x, z, w, d, h, extra = {}) {
  return Object.assign({ kind: 'prop', type, x, z, w, d, h }, extra);
}

// 住所：40×32 的大厅 + 后半隔出的卧室角落
const HOME = {
  id: 'asaka_home',
  size: 48,
  floor: '#3b332b',
  fog: 0x14100d,
  spawn: ASAKA_SITES.homeSpawn,
  label: '城北 · 旧仓库住所',
  pieces: [
    wall(-20, 0, 0.5, 32), wall(20, 0, 0.5, 32), wall(0, -16, 40, 0.5),
    wall(-11, 16, 18, 0.5), wall(11, 16, 18, 0.5), // 南墙留 4m 门洞
    // 入户门：进门后反锁；这是据点“实体”的一部分，不是菜单入口。
    prop('door', 0, 16, 4, 0.3, 3.0, { solid: true, label: '大门' }),
    wall(-13, -2, 14, 0.4), wall(10, -2, 20, 0.4), // 卧室隔断，中部留 6m 口
    // 家具（solid = 参与碰撞）
    prop('chest', -14, 6, 2.4, 1.6, 1.3, { solid: true, label: '大箱子' }),
    prop('desk', 11, -8, 3.2, 1.2, 0.8, { solid: true, label: '终端桌' }),
    prop('pc', 11, -8, 0.9, 0.5, 0.55, { label: '终端' }),
    prop('board', 16.2, 8, 0.25, 2.4, 2.2, { solid: true, label: '战术板' }),
    prop('bed', -14, -10, 2.4, 4.2, 0.7, { solid: true, label: '床' }),
    prop('sofa', 4, 6, 6, 2.2, 0.9, { solid: true, label: '沙发' }),
    prop('table', 4, 3.2, 3.6, 1.8, 0.75, { solid: true, label: '桌' }),
    prop('shelf', -18.8, -8, 0.8, 5, 2.4, { solid: true, label: '货架' }),
    prop('kitchen', -17.5, 1.5, 0.9, 4.4, 0.9, { solid: true, label: '灶台' }),
    prop('rug', 0, 0, 14, 10, 0.02, { solid: false }),
    prop('crate', -16.5, 11.5, 1.4, 1.4, 1.2, { solid: true }),
    prop('crate', -12, 12.5, 1.2, 1.2, 1, { solid: true }),
    prop('lamp', -8, 10, 0.4, 0.4, 2.1, { solid: false }),
    prop('lamp', 12, 12, 0.4, 0.4, 2.1, { solid: false }),
    prop('lamp', 0, -12, 0.4, 0.4, 2.1, { solid: false }),
    prop('painting', 0, -15.7, 3.2, 0.15, 2, { y: 2.1, solid: false }),
  ],
};

// 土地管理部：32×22 的登记大厅
const OFFICE = {
  id: 'asaka_office',
  size: 36,
  floor: '#4a4339',
  fog: 0x171310,
  spawn: ASAKA_SITES.officeSpawn,
  label: 'Asaka 土地管理部',
  pieces: [
    wall(-16, 0, 0.5, 22), wall(16, 0, 0.5, 22), wall(0, -11, 32, 0.5),
    wall(-9, 11, 14, 0.5), wall(9, 11, 14, 0.5),
    prop('counter', 0, 3.6, 14, 1.4, 1.15, { solid: true, label: '登记窗口' }),
    prop('desk', 0, 0.8, 8, 1.4, 0.8, { solid: true }),
    prop('file', -12, -8, 2.2, 1.2, 1.9, { solid: true }),
    prop('file', -12, -5.4, 2.2, 1.2, 1.9, { solid: true }),
    prop('file', 13, -8, 2, 1.2, 1.9, { solid: true }),
    prop('bench', -9, 7, 4, 1.4, 0.9, { solid: true }),
    prop('bench', 9, 7, 4, 1.4, 0.9, { solid: true }),
    prop('plant', -15, 9.5, 1, 1, 1.6, { solid: true }),
    prop('plant', 15, 9.5, 1, 1, 1.6, { solid: true }),
    prop('signboard', 0, -10.5, 9, 0.2, 1.6, { y: 2.4, text: 'Asaka 土地管理部 · 房屋登记', color: '#c9a45c', solid: false }),
    prop('lamp', -9, 1, 0.4, 0.4, 2.4, { solid: false }),
    prop('lamp', 9, 1, 0.4, 0.4, 2.4, { solid: false }),
  ],
};

// 神庙：34×28 的前厅与祭坛
const TEMPLE = {
  id: 'asaka_temple',
  size: 40,
  floor: '#33291f',
  fog: 0x120e0a,
  spawn: ASAKA_SITES.templeSpawn,
  label: 'Asaka 神庙',
  pieces: [
    wall(-17, 0, 0.5, 28), wall(17, 0, 0.5, 28), wall(0, -14, 34, 0.5),
    wall(-9, 14, 16, 0.5), wall(9, 14, 16, 0.5),
    prop('altar', 0, -9, 9, 2.2, 1.25, { solid: true, label: '供坛' }),
    prop('statue', 0, -12, 4, 2.2, 4.2, { solid: true, label: '神像' }),
    prop('candle', -3.4, -7.2, 0.3, 0.3, 0.9, { solid: false }),
    prop('candle', 3.4, -7.2, 0.3, 0.3, 0.9, { solid: false }),
    prop('bench', -6, -2, 5, 1.2, 0.7, { solid: true }),
    prop('bench', 6, -2, 5, 1.2, 0.7, { solid: true }),
    prop('bench', -6, 4, 5, 1.2, 0.7, { solid: true }),
    prop('bench', 6, 4, 5, 1.2, 0.7, { solid: true }),
    prop('brazier', -12, -8, 1.2, 1.2, 1.4, { solid: true }),
    prop('brazier', 12, -8, 1.2, 1.2, 1.4, { solid: true }),
    prop('banner', -16.4, -4, 0.2, 3.4, 2.6, { y: 1.4, solid: false }),
    prop('banner', 16.4, -4, 0.2, 3.4, 2.6, { y: 1.4, solid: false }),
    prop('lamp', -8, 8, 0.4, 0.4, 2.1, { solid: false }),
    prop('lamp', 8, 8, 0.4, 0.4, 2.1, { solid: false }),
  ],
};

// 大陆银行城北支行：40×30 的暖金色大厅，总经理办公室在里侧（门朝南）
const BANK = {
  id: 'asaka_bank',
  size: 40,
  floor: '#4a3f2e',
  fog: 0x16120c,
  spawn: ASAKA_SITES.bankSpawn,
  label: '大陆银行 · 城北支行',
  pieces: [
    wall(-20, 0, 0.5, 30), wall(20, 0, 0.5, 30), wall(0, -15, 40, 0.5),
    wall(-9, 15, 22, 0.5), wall(9, 15, 22, 0.5), // 南墙留 4m 门洞
    // 柜台 + 柜员办公桌
    prop('counter', 0, 2, 14, 1.4, 1.15, { solid: true, label: '柜台' }),
    prop('desk', 0, -1, 6, 1.2, 0.8, { solid: true }),
    prop('file', -14, -8, 2.2, 1.2, 1.9, { solid: true }),
    prop('file', 14, -8, 2.2, 1.2, 1.9, { solid: true }),
    prop('bench', -8, 7, 4, 1.4, 0.9, { solid: true }),
    prop('bench', 8, 7, 4, 1.4, 0.9, { solid: true }),
    prop('plant', -18, 12, 1, 1, 1.6, { solid: true }),
    prop('plant', 18, 12, 1, 1, 1.6, { solid: true }),
    // 里侧总经理办公室
    prop('desk', 0, -12, 3.2, 1.4, 0.8, { solid: true }),
    prop('signboard', 0, -14.3, 9, 0.2, 1.6, { y: 2.4, text: '总经理室 · 二里缘雪乃', color: '#e0b45c', solid: false }),
    prop('lamp', -10, 0, 0.4, 0.4, 2.4, { solid: false }),
    prop('lamp', 10, 0, 0.4, 0.4, 2.4, { solid: false }),
  ],
};

export const INTERIORS = { asaka_home: HOME, asaka_office: OFFICE, asaka_temple: TEMPLE, asaka_bank: BANK };


/* ============================================================
   0.5 大地图内嵌房间
   ------------------------------------------------------------
   主世界只有一张 asaka_city 地图。住所/土地管理部/银行/神庙不再是
   独立小地图，而是城北街区里的实体建筑：拆掉原来的整块“建筑碰撞盒”，
   用外墙 + 门洞 + 家具碰撞在同一个世界里搭出可走进去的房间。
   本表坐标全部是“房间中心为原点”的局部坐标，挂载时加上地标世界坐标。
   ============================================================ */
export const CITY_ROOMS = {
  asaka_home: {
    id: 'asaka_home', landmark: 'home', x: -72, z: -104, w: 24, d: 22, h: 5.2,
    floor: '#3b332b', door: { side: 'south', width: 4 }, lockedUntilHome: true,
    pieces: [
      wall(-7, 11, 10, 0.4), wall(7, 11, 10, 0.4),
      wall(0, -11, 24, 0.4), wall(-12, 0, 0.4, 22), wall(12, 0, 0.4, 22),
      prop('chest', -8, 7, 2.2, 1.6, 1.25, { solid: true, label: '大箱子' }),
      prop('bed', -8, -7, 2.2, 4.0, 0.65, { solid: true, label: '床' }),
      prop('desk', 7, -6, 3.0, 1.1, 0.8, { solid: true, label: '终端桌' }),
      prop('pc', 7, -6, 0.8, 0.5, 0.55, { label: '终端' }),
      prop('board', 9.5, 5, 0.25, 2.2, 2.2, { solid: true, label: '战术板' }),
      prop('sofa', 3, 6, 5.2, 1.8, 0.85, { solid: true, label: '沙发' }),
      prop('table', 3, 3, 3.4, 1.4, 0.75, { solid: true, label: '桌' }),
      prop('shelf', -10.4, -2, 0.7, 4.2, 2.2, { solid: true, label: '货架' }),
      prop('kitchen', -10.4, 4, 0.8, 3.8, 0.9, { solid: true, label: '灶台' }),
      prop('rug', 0, 0, 12, 9, 0.02),
      prop('lamp', -6, 9, 0.3, 0.3, 2.0), prop('lamp', 6, 9, 0.3, 0.3, 2.0),
    ],
  },
  asaka_office: {
    id: 'asaka_office', landmark: 'office', x: 54, z: 24, w: 20, d: 22, h: 5.6,
    floor: '#4a4339', door: { side: 'south', width: 4 }, lockedUntilHome: false,
    pieces: [
      wall(-6, 11, 8, 0.4), wall(6, 11, 8, 0.4),
      wall(0, -11, 20, 0.4), wall(-10, 0, 0.4, 22), wall(10, 0, 0.4, 22),
      prop('counter', 0, -5, 12, 1.2, 1.15, { solid: true, label: '登记窗口' }),
      prop('desk', 0, -7.2, 6, 1.2, 0.8, { solid: true }),
      prop('file', -8, -7.2, 2, 1.1, 1.9, { solid: true }),
      prop('file', 8, -7.2, 2, 1.1, 1.9, { solid: true }),
      prop('bench', -6, 5, 3.6, 1.2, 0.85, { solid: true }),
      prop('bench', 6, 5, 3.6, 1.2, 0.85, { solid: true }),
      prop('plant', -9, 9, 0.8, 0.8, 1.5, { solid: true }),
      prop('plant', 9, 9, 0.8, 0.8, 1.5, { solid: true }),
      prop('signboard', 0, -10.6, 8, 0.2, 1.5, { y: 2.5, text: 'Asaka 土地管理部 · 房屋登记', color: '#c9a45c' }),
      prop('lamp', -6, 0, 0.3, 0.3, 2.4), prop('lamp', 6, 0, 0.3, 0.3, 2.4),
    ],
  },
  asaka_bank: {
    id: 'asaka_bank', landmark: 'bank', x: 172, z: 21.3, w: 14, d: 18, h: 7.8,
    floor: '#4a3f2e', door: { side: 'south', width: 3.4 }, lockedUntilHome: false,
    pieces: [
      wall(-4.35, 9, 5.3, 0.4), wall(4.35, 9, 5.3, 0.4),
      wall(0, -9, 14, 0.4), wall(-7, 0, 0.4, 18), wall(7, 0, 0.4, 18),
      prop('counter', 0.8, -3, 7.5, 1.2, 1.15, { solid: true, label: '柜台' }),
      prop('desk', 0, -5.8, 5, 1.2, 0.8, { solid: true }),
      prop('desk', 0, -7.6, 3.2, 1.2, 0.8, { solid: true, label: '总经理桌' }),
      prop('file', -5.5, -7, 1.6, 1.0, 1.8, { solid: true }),
      prop('bench', -4.5, 5, 3.2, 1.1, 0.85, { solid: true }),
      prop('bench', 4.5, 5, 3.2, 1.1, 0.85, { solid: true }),
      prop('plant', -6, 7.5, 0.8, 0.8, 1.5, { solid: true }),
      prop('plant', 6, 7.5, 0.8, 0.8, 1.5, { solid: true }),
      prop('signboard', 0, -8.6, 7, 0.2, 1.5, { y: 2.4, text: '总经理室 · 二里缘雪乃', color: '#e0b45c' }),
      prop('lamp', -4, 0, 0.3, 0.3, 2.4), prop('lamp', 4, 0, 0.3, 0.3, 2.4),
    ],
    // Phase 2 · 银行两层：二楼档案室 + 楼梯；一楼金库笼与读卡门。
    upper: {
      x: 0, z: -6, w: 12, d: 6, y: 3.0, thickness: 0.24,
      stairs: { x: -5.0, z0: 1.8, z1: -2.95, w: 1.7, steps: 10, yTop: 3.24 },
      card: { x: -2.0, z: -6.4, y: 3.9 },
    },
    vault: {
      x: 4.15, z: -6.6, w: 3.7, d: 4.8, wallH: 2.85,
      door: { x: 2.7, z: -6.6, w: 0.22, d: 2.2 },
    },
  },
  asaka_temple: {
    id: 'asaka_temple', landmark: 'temple', x: -150, z: -20, w: 26, d: 28, h: 5.4,
    floor: '#33291f', door: { side: 'east', width: 4 }, lockedUntilHome: false,
    pieces: [
      wall(13, -8, 0.4, 12), wall(13, 8, 0.4, 12),
      wall(0, 14, 26, 0.4), wall(0, -14, 26, 0.4),
      wall(-13, 0, 0.4, 28),
      prop('altar', 0, -8, 8.6, 2.0, 1.2, { solid: true, label: '供坛' }),
      prop('statue', 0, -11, 3.8, 2.1, 3.8, { solid: true, label: '神像' }),
      prop('candle', -3, -6.8, 0.3, 0.3, 0.9), prop('candle', 3, -6.8, 0.3, 0.3, 0.9),
      prop('bench', -6, -2, 4.6, 1.1, 0.7, { solid: true }),
      prop('bench', 6, -2, 4.6, 1.1, 0.7, { solid: true }),
      prop('bench', -6, 4, 4.6, 1.1, 0.7, { solid: true }),
      prop('bench', 6, 4, 4.6, 1.1, 0.7, { solid: true }),
      prop('brazier', -10, -8, 1.1, 1.1, 1.3, { solid: true }),
      prop('brazier', 10, -8, 1.1, 1.1, 1.3, { solid: true }),
      prop('lamp', -8, 10, 0.3, 0.3, 2.0), prop('lamp', 8, 10, 0.3, 0.3, 2.0),
    ],
  },
};


// 室内布局同时给 GameWorld 的碰撞与 field 的渲染：只导出一次，避免两套坐标。
export function getFieldLayout(mapId) {
  const spec = INTERIORS[mapId];
  if (!spec) return null;
  const obstacles = [];
  for (const p of spec.pieces) {
    if (p.kind === 'wall' || p.solid) {
      obstacles.push({
        x: p.x, z: p.z, w: p.w, d: p.d,
        yMin: 0, yMax: p.h, type: p.kind === 'wall' ? 'wall' : 'furniture',
        color: p.color || '#5a5045', noMesh: true, noPoi: true,
      });
    }
  }
  // 房间外还有一圈不可见的边界：玩家不能从门缝走进虚空。
  const h = spec.size / 2 - 0.6;
  obstacles.push(
    { x: 0, z: -h, w: spec.size, d: 0.8, yMin: 0, yMax: 4, type: 'wall', noMesh: true, noPoi: true },
    { x: 0, z: h, w: spec.size, d: 0.8, yMin: 0, yMax: 4, type: 'wall', noMesh: true, noPoi: true },
    { x: -h, z: 0, w: 0.8, d: spec.size, yMin: 0, yMax: 4, type: 'wall', noMesh: true, noPoi: true },
    { x: h, z: 0, w: 0.8, d: spec.size, yMin: 0, yMax: 4, type: 'wall', noMesh: true, noPoi: true },
  );
  return {
    id: mapId,
    size: spec.size,
    playerSpawn: Object.assign({}, spec.spawn),
    obstacles,
    containers: [],
    extracts: [],
    enemySpawns: [],
    storyTriggers: [],
    interior: spec.id,
  };
}

/* ============================================================
   1. FieldSystem
   ============================================================ */
export class FieldSystem {
  constructor(app) {
    this.app = app;
    this.world = null;
    this.mapId = null;
    this.spec = null;
    this.stations = [];
    this.npcs = [];
    this.civilians = [];
    this.el = null;
    this.elPrompt = null;
    this.elObjective = null;
    this.elChoice = null;
    this.nearestStation = null;
    this.currentRoom = null;
    this.roomDoors = {};
    this.roomNpcs = {};
    this._lastRoomId = null;
    this._beacon = null;
    this._objective = null;
    this._objectivePoi = null;
    this._t = 0;
    this._promptSig = '';
    this._beatAt = 0;
    this._saveFog = null;
    this._saveClear = 0;
    this._bound = false;
    this._style();
  }

  _style() {
    if (document.getElementById('field-style')) return;
    const st = document.createElement('style');
    st.id = 'field-style';
    st.textContent = `
body.field-mode #crosshair{opacity:.65}
body.field-mode.field-combat #crosshair{opacity:1}
body.field-mode #crosshair.pet{opacity:1;transform:translate(-50%,-50%) scale(1.1)}
body.field-mode #crosshair.pet:after{content:'✋';position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:22px;color:#ffd98a;text-shadow:0 0 10px rgba(0,0,0,.9)}
body.field-mode #crosshair.pet .ch-dot{display:none}
body.field-mode #minimap-container{opacity:.92}
#field-ui{position:fixed;inset:0;z-index:58;pointer-events:none;font-family:${FONT}}
#field-objective{position:absolute;left:50%;top:74px;transform:translateX(-50%);display:none;padding:7px 16px 8px;border-radius:7px;background:linear-gradient(180deg,rgba(10,12,16,.85),rgba(6,8,12,.7));border:1px solid rgba(216,170,80,.28);color:#ffe0a0;font-size:12px;letter-spacing:1px;text-align:center;box-shadow:0 8px 24px rgba(0,0,0,.45)}
#field-objective.on{display:block}
#field-objective .fo-k{font-size:8px;letter-spacing:4px;color:#a78a56;margin-bottom:3px}
#field-objective .fo-d{font-size:9px;color:#8fa3b6;margin-top:3px}
#field-prompt{position:absolute;left:50%;bottom:128px;transform:translateX(-50%);display:none;align-items:center;gap:10px;padding:8px 12px 8px 14px;border-radius:9px;background:rgba(7,10,15,.9);border:1px solid rgba(150,190,230,.3);box-shadow:0 10px 30px rgba(0,0,0,.55);pointer-events:auto}
#field-prompt.on{display:flex}
#field-prompt .fp-ico{font-size:18px}
#field-prompt .fp-label{color:#e8f1fa;font-size:12px;letter-spacing:1px}
#field-prompt .fp-key{color:#8fa3b6;font-size:9px;letter-spacing:1px;margin-top:2px}
#field-prompt button{padding:7px 14px;border-radius:6px;border:1px solid rgba(255,204,120,.5);background:rgba(120,80,30,.45);color:#ffe8c0;font-family:inherit;font-size:11px;letter-spacing:2px;cursor:pointer}
#field-choice{position:fixed;inset:0;z-index:150;display:none;align-items:center;justify-content:center;background:rgba(3,5,9,.72);backdrop-filter:blur(5px);pointer-events:auto;font-family:${FONT}}
#field-choice.on{display:flex}
#field-choice .fc-card{width:min(520px,92vw);max-height:84vh;overflow-y:auto;padding:22px 24px;border-radius:13px;border:1px solid rgba(216,170,80,.36);background:linear-gradient(180deg,rgba(28,24,18,.98),rgba(7,9,12,.98));box-shadow:0 30px 100px rgba(0,0,0,.7);color:#e9eef5}
#field-choice h3{margin:0 0 6px;font-size:17px;letter-spacing:4px;color:#ffe0a0}
#field-choice .fc-k{font-size:8px;letter-spacing:4px;color:#a78a56;margin-bottom:4px}
#field-choice p{font-size:12px;line-height:1.9;color:#c3d1de;white-space:pre-wrap;margin:8px 0 14px}
#field-choice .fc-opts{display:flex;flex-direction:column;gap:7px}
#field-choice .fc-opt{text-align:left;padding:10px 13px;border-radius:7px;border:1px solid rgba(150,190,230,.22);background:rgba(20,30,42,.6);color:#dbe8f3;font-family:inherit;font-size:12px;cursor:pointer;transition:.15s}
#field-choice .fc-opt:hover{border-color:rgba(255,204,120,.55);background:rgba(90,64,26,.35);color:#ffecc4}
#field-choice .fc-opt small{display:block;margin-top:3px;color:#8fa3b6;font-size:10px}
#field-choice .fc-opt.close{color:#9fb3c6;text-align:center}
#field-choice .fc-foot{display:flex;justify-content:flex-end;margin-top:12px}
#field-choice .fc-foot button{padding:7px 16px;border-radius:6px;border:1px solid rgba(160,180,200,.3);background:rgba(30,40,50,.5);color:#cfdae6;font-family:inherit;font-size:11px;cursor:pointer}
#field-objective{pointer-events:none}
#field-objective .fo-main{display:flex;align-items:center;gap:10px;justify-content:center}
#field-objective .fo-arrow{display:inline-block;font-size:16px;color:#ffd36b;text-shadow:0 0 10px rgba(255,196,80,.8);transition:transform .12s linear;transform-origin:50% 50%}
#field-objective .fo-actions{display:flex;gap:6px;justify-content:center;margin-top:6px}
#field-objective .fo-actions button{pointer-events:auto;padding:4px 10px;border-radius:5px;border:1px solid rgba(216,170,80,.42);background:rgba(60,44,20,.72);color:#ffe3a6;font-family:inherit;font-size:10px;letter-spacing:1px;cursor:pointer}
#field-objective .fo-actions button:hover{background:rgba(120,84,30,.82);border-color:rgba(255,216,130,.8)}
/* 小地图 = 地图入口：点一下展开大地图 */
body.field-mode #minimap-container{cursor:pointer;pointer-events:auto}
body.field-mode #minimap-container::after{content:'点开地图';position:absolute;left:0;right:0;bottom:0;padding:2px 0;text-align:center;font:9px/1.4 -apple-system,"PingFang SC","Microsoft YaHei",sans-serif;letter-spacing:1px;color:#e8f2ff;background:rgba(15,30,48,.72);pointer-events:none}
#field-map{position:fixed;inset:0;z-index:152;display:none;align-items:center;justify-content:center;padding:max(10px,env(safe-area-inset-top)) 10px max(10px,env(safe-area-inset-bottom));background:rgba(3,5,9,.78);backdrop-filter:blur(5px);pointer-events:auto;font-family:${FONT}}
#field-map.on{display:flex}
#field-map .fm-card{width:min(980px,96vw);max-height:92vh;max-height:92dvh;min-height:0;display:flex;flex-direction:column;gap:10px;padding:14px;border-radius:14px;border:1px solid rgba(216,170,80,.38);background:linear-gradient(180deg,rgba(20,18,14,.98),rgba(6,8,11,.98));box-shadow:0 30px 110px rgba(0,0,0,.8);color:#e8eef6;overflow:hidden}
#field-map .fm-head{display:flex;align-items:flex-start;justify-content:space-between;gap:10px;flex:0 0 auto}
#field-map h3{margin:0 0 2px;font-size:17px;letter-spacing:4px;color:#ffe0a0}
#field-map .fm-sub{font-size:9px;letter-spacing:1.5px;line-height:1.5;color:#8fa3b6}
#field-map .fm-close{flex:none;min-height:38px;padding:6px 14px;border-radius:8px;border:1px solid rgba(255,204,120,.45);background:rgba(60,44,20,.7);color:#ffe3a6;font-family:inherit;font-size:12px;letter-spacing:1px;cursor:pointer;touch-action:manipulation}
#field-map .fm-close:hover{background:rgba(120,84,30,.82)}
#field-map .fm-canvas-wrap{position:relative;flex:0 0 auto;min-height:0;width:min(100%,640px,58vh);margin:0 auto;aspect-ratio:1}
#field-map canvas{display:block;width:100%;height:100%;border-radius:9px;border:1px solid rgba(150,190,230,.2);background:#0d1117;touch-action:none;cursor:grab}
#field-map canvas:active{cursor:grabbing}
#field-map .fm-tools{position:absolute;right:8px;top:8px;display:flex;gap:6px}
#field-map .fm-tools button{min-width:34px;min-height:34px;padding:4px 9px;border-radius:7px;border:1px solid rgba(150,190,230,.35);background:rgba(10,16,24,.82);color:#d9e8f5;font-family:inherit;font-size:13px;cursor:pointer;touch-action:manipulation}
#field-map .fm-tools button:hover{border-color:rgba(255,210,120,.6);color:#ffecc4}
#field-map .fm-side{flex:0 1 auto;min-height:0;display:flex;flex-direction:column;gap:6px;overflow:hidden}
#field-map #field-map-dests{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:6px;overflow-y:auto;min-height:0;padding-right:2px;touch-action:pan-y}
#field-map .fm-dest{text-align:left;padding:8px 10px;border-radius:6px;border:1px solid rgba(150,190,230,.2);background:rgba(24,36,50,.55);color:#d9e8f5;font-family:inherit;font-size:11px;cursor:pointer;line-height:1.4;touch-action:manipulation}
#field-map .fm-dest:hover{border-color:rgba(255,210,120,.55);color:#ffecc4;background:rgba(70,52,22,.45)}
#field-map .fm-dest b{display:block;color:#ffe0a0;font-weight:700}
#field-map .fm-dest small{color:#8fa3b6;font-size:9px}
#field-fade{position:fixed;inset:0;z-index:9998;background:#000;opacity:0;pointer-events:none;transition:opacity .26s ease}
#field-fade.on{opacity:1}
@media (max-width:720px){
  #field-map{padding:6px}
  #field-map .fm-card{width:100%;height:100%;max-height:none;padding:10px}
  #field-map .fm-title .fm-sub{font-size:8px;letter-spacing:1px}
  #field-map h3{font-size:15px;letter-spacing:3px}
  #field-map .fm-canvas-wrap{flex:0 0 auto;width:min(100%,52vh);max-width:none}
  #field-map .fm-side{flex:1 1 auto;overflow:hidden}
  #field-map #field-map-dests{grid-template-columns:1fr 1fr;gap:5px}
  #field-map .fm-dest{padding:7px 8px;font-size:10px}
  #field-map .fm-dest small{font-size:8px}
}
@media (max-width:900px){
  #field-prompt{bottom:19vh;max-width:92vw}
  #field-prompt .fp-key{display:none}
  #field-prompt button{padding:10px 18px;font-size:13px;min-height:42px}
}
`;
    document.head.appendChild(st);
  }

  // ===================== 挂载 / 卸载 =====================
  attach(world, opts = {}) {
    if (!world) return;
    this.detach();
    this._pausedForChoice = false;
    this.world = world;
    this.mapId = world.mapId;
    world.field = this;
    this._combat = !!opts.combat;
    if (!this._combat) world.peaceful = true;
    this._buildUI();
    this.cityDoors = {};
    // ★ 地图入口就是右上角小地图本身；不再有独立“地图 / 引路”按钮。
    document.body.classList.add('field-mode');
    document.body.classList.toggle('field-combat', !!this._combat);
    this._saveFog = world.engine.renderer.scene.fog;
    this._saveClear = world.engine.renderer.getClearColor(new THREE.Color()).getHex();
    const interior = INTERIORS[this.mapId];
    if (interior) {
      this.spec = interior;
      this._attachInterior(interior);
    } else {
      this._attachCity(world.layout && world.layout.city);
    }
    // 战斗态（出战）：城市视觉/房间保留，但不挂剧情目标/任务箭头。
    if (!this._combat && this.app && this.app.refreshFieldObjective) {
      try { this.app.refreshFieldObjective(); } catch (e) { console.warn('[Field] objective', e); }
    }
    if (this._combat && this.elObjective) this.elObjective.classList.remove('on');
  }

  detach() {
    document.body.classList.remove('field-mode');
    document.body.classList.remove('field-combat');
    if (this.elMap) this.elMap.classList.remove('on');
    if (this.elFade) this.elFade.classList.remove('on');
    this._mapPaused = false;
    if (this.world && this.world.player && this.world.player.mesh) this.world.player.mesh.visible = false;
    if (this.el && this.el.parentNode) this.el.parentNode.removeChild(this.el);
    this.el = null; this.elPrompt = null; this.elObjective = null; this.elChoice = null;
    this.elMap = null; this.elMapCanvas = null; this.elMapDests = null; this.elArrow = null; this.elFade = null;
    this._mapView = null; this._mapDrag = null;
    this._combat = false;
    this.bankVaultDoor = null; this.bankRecordCard = null; this.bankRecordGlow = null;
    this.cityDoors = {};
    this.stations = []; this.npcs = []; this.civilians = [];
    this.nearestStation = null;
    this.currentRoom = null; this.roomDoors = {}; this.roomNpcs = {}; this._lastRoomId = null;
    this._objectivePoi = null; this._beacon = null; this._objective = null;
    try {
      const r = this.world && this.world.engine && this.world.engine.renderer;
      if (r) {
        if (this._saveFog) r.scene.fog = this._saveFog;
        else r.scene.fog = null;
        if (this._saveClear) r.setClearColor(this._saveClear);
      }
    } catch (_) {}
    this._pausedForChoice = false;
    this.world = null; this.spec = null; this.mapId = null;
    this.cityData = null;
  }

  isActive() { return !!(this.world && this.el); }

  // ===================== UI =====================
  _buildUI() {
    // 旧页面/热更新可能留下没有地图节点的旧 #field-ui：检测后重建，避免地图按钮失效。
    if (this.el && this.el.isConnected && this.el.querySelector('#field-map')) {
      this.el.style.display = '';
      return;
    }
    let root = document.getElementById('field-ui');
    if (root && (!this.el || !root.querySelector('#field-map'))) {
      try { root.remove(); } catch (_) {}
      root = null;
    }
    if (!root) {
      root = document.createElement('div');
      root.id = 'field-ui';
      root.innerHTML = `
        <div id="field-objective">
          <div class="fo-k">当前目标</div>
          <div class="fo-main"><span class="fo-arrow">➤</span><div><div class="fo-t"></div><div class="fo-d"></div></div></div>
          <div class="fo-actions"><button type="button" data-fo="guide">引路 F7</button></div>
        </div>
        <div id="field-prompt"><div class="fp-ico">◈</div><div><div class="fp-label"></div><div class="fp-key">点这里 / Tab</div></div><button type="button" id="field-action-btn">互动</button></div>
        <div id="field-choice"><div class="fc-card"><div class="fc-k">ASAKA · FIELD</div><h3></h3><p></p><div class="fc-opts"></div><div class="fc-foot"></div></div></div>
        <div id="field-map" aria-label="城北街区地图">
          <div class="fm-card">
            <div class="fm-head">
              <div class="fm-title">
                <h3>城北街区</h3>
                <div class="fm-sub">按住拖动 · 滚轮/双指缩放 · 金色为目标，青色是队友</div>
              </div>
              <button type="button" class="fm-close" id="field-map-close" aria-label="关闭地图">✕ 关闭</button>
            </div>
            <div class="fm-canvas-wrap">
              <canvas id="field-map-canvas" width="640" height="640"></canvas>
              <div class="fm-tools" role="group" aria-label="地图缩放">
                <button type="button" data-fm-view="in" aria-label="放大地图">＋</button>
                <button type="button" data-fm-view="out" aria-label="缩小地图">−</button>
                <button type="button" data-fm-view="fit" aria-label="回到全图">全图</button>
              </div>
            </div>
            <div class="fm-side">
              <div class="fm-sub">点地点即可引路到门口/附近（剧情点会落在门外）</div>
              <div id="field-map-dests"></div>
            </div>
          </div>
        </div>
        <div id="field-fade"></div>`;
      document.body.appendChild(root);
      root.querySelector('#field-action-btn')?.addEventListener('click', (ev) => {
        ev.preventDefault(); ev.stopPropagation();
        if (this.world && this.world._interactNearest) this.world._interactNearest();
      });
      // ★ 移动端没有 Tab：整条提示条都可以点。
      root.querySelector('#field-prompt')?.addEventListener('pointerdown', (ev) => {
        if (ev.target && ev.target.closest && ev.target.closest('#field-action-btn')) return;
        ev.preventDefault(); ev.stopPropagation();
        if (this.world && this.world._interactNearest) this.world._interactNearest();
      });
      root.querySelector('#field-choice')?.addEventListener('pointerdown', (ev) => {
        if (ev.target && ev.target.id === 'field-choice') this.closeChoice();
      });
      root.querySelector('#field-map-close')?.addEventListener('click', (ev) => {
        ev.preventDefault(); ev.stopPropagation(); this.closeMap();
      });
      // 点遮罩关闭：卡片四周留了 padding，手机上也能一键退出。
      root.querySelector('#field-map')?.addEventListener('pointerdown', (ev) => {
        if (ev.target && ev.target.id === 'field-map') this.closeMap();
      });
      for (const btn of root.querySelectorAll('[data-fo]')) {
        btn.addEventListener('click', (ev) => {
          ev.preventDefault(); ev.stopPropagation();
          if (btn.dataset.fo === 'guide') this.guideToObjective();
        });
      }
      this._bindMapGestures(root);
      // ★ PC 在指针锁定状态下点不到 HUD：F3 是地图的键盘入口（手机直接点小地图）。
      if (!this._boundMapKey) {
        this._boundMapKey = true;
        window.addEventListener('keydown', (ev) => {
          if (!ev) return;
          if (ev.key === 'Escape' && this.elMap && this.elMap.classList.contains('on')) {
            ev.preventDefault(); ev.stopPropagation();
            this.closeMap();
            return;
          }
          if (ev.key === 'F7') {
            if (!this.isActive() || !this.world || this.world._storyPlaying) return;
            ev.preventDefault(); ev.stopPropagation();
            this.guideToObjective();
            return;
          }
          if (ev.key !== 'F3') return;
          if (!this.isActive() || !this.world) return;
          if (this.world._storyPlaying) return;
          ev.preventDefault(); ev.stopPropagation();
          if (this.elMap && this.elMap.classList.contains('on')) this.closeMap();
          else this.openMap();
        }, true);
      }
    }
    this.el = root;
    this.elObjective = root.querySelector('#field-objective');
    this.elPrompt = root.querySelector('#field-prompt');
    this.elChoice = root.querySelector('#field-choice');
    this.elMap = root.querySelector('#field-map');
    this.elMapCanvas = root.querySelector('#field-map-canvas');
    this.elMapDests = root.querySelector('#field-map-dests');
    this.elArrow = root.querySelector('.fo-arrow');
    this.elFade = root.querySelector('#field-fade');
  }

  setObjective(target, label, detail) {
    if (this._objectivePoi && this.world) {
      const i = this.world.pois.indexOf(this._objectivePoi);
      if (i >= 0) this.world.pois.splice(i, 1);
    }
    this._objectivePoi = null;
    this._objective = null;
    if (this._beacon) {
      try { this.world.engine.renderer.scene.remove(this._beacon); } catch (_) {}
      this._beacon = null;
    }
    if (!target || !this.world) {
      if (this.elObjective) this.elObjective.classList.remove('on');
      return;
    }
    const p = { x: Number(target.x) || 0, z: Number(target.z) || 0 };
    this._objective = { x: p.x, z: p.z, label: label || target.label || '目标', detail: detail || '' };
    this._objectivePoi = { x: p.x, z: p.z, type: 'mission', color: '#ffd36b' };
    this.world.pois.push(this._objectivePoi);
    this._beacon = this._makeBeacon();
    this._beacon.position.set(p.x, 0, p.z);
    this.world.engine.renderer.scene.add(this._beacon);
    if (this.elObjective) {
      this.elObjective.querySelector('.fo-t').textContent = label || target.label || '目标';
      this.elObjective.querySelector('.fo-d').textContent = detail || '';
      this.elObjective.classList.add('on');
    }
    this.refreshObjectiveDistance();
  }

  // ===================== 地图 / 引路 =====================
  // ★ 一张城北街区大地图：金色任务点、青色队友、可点地标。
  //   “引路”是给不想在 480m 街区里迷路的玩家用的，不是战斗位移：
  //   只会落在目标附近的可走地面，不会直接穿进剧情房间。
  _mapDestinations() {
    const out = [];
    if (this._objective) {
      out.push({ id: 'objective', label: '当前目标 · ' + (this._objective.label || '任务点'), x: this._objective.x, z: this._objective.z, note: '金色任务点' });
    }
    const marks = [
      { id: 'office', label: 'Asaka 土地管理部', site: ASAKA_SITES.officeDoor, note: '买房 / 登记' },
      { id: 'home', label: '城北 · 旧仓库住所', site: ASAKA_SITES.homeDoor, note: '据点' },
      { id: 'bank', label: '大陆银行 · 城北支行', site: ASAKA_SITES.bankDoor, note: '银行 / 雪乃' },
      { id: 'temple', label: 'Asaka 神庙', site: ASAKA_SITES.templeDoor, note: '供奉 / Prazing' },
      { id: 'buwen', label: '城东废车场', site: ASAKA_SITES.buwenYard, note: '布雯' },
      { id: 'krona', label: '城南检查线 · 告示牌', site: ASAKA_SITES.kronaRoad, note: '黑奈契 / 沙城方向' },
      { id: 'meet', label: '旧公路检查线 · 市集口', site: ASAKA_SITES.meet, note: '序章接头' },
    ];
    for (const m of marks) {
      if (!m.site) continue;
      out.push({ id: m.id, label: m.label, x: m.site.x, z: m.site.z, note: m.note });
    }
    return out;
  }

  _mapViewState() {
    if (!this._mapView) this._mapView = { zoom: 1, panX: 0, panY: 0 };
    return this._mapView;
  }

  _mapScale(size, pad) {
    const mapSize = this.world && this.world.mapSpec ? (this.world.mapSpec.size || 480) : 480;
    return ((size - pad * 2) / mapSize) * this._mapViewState().zoom;
  }

  _mapPoint(x, z, size, pad) {
    const v = this._mapViewState();
    const s = this._mapScale(size, pad);
    return { x: size / 2 + v.panX + x * s, y: size / 2 + v.panY + z * s, s };
  }

  _clampMapPan() {
    const cv = this.elMapCanvas;
    if (!cv) return;
    const v = this._mapViewState();
    const size = cv.width || 640;
    const pad = 16;
    const lim = Math.max(0, (size / 2 - pad) * (v.zoom - 1));
    v.panX = Math.max(-lim, Math.min(lim, v.panX));
    v.panY = Math.max(-lim, Math.min(lim, v.panY));
  }

  _setMapZoom(next, ax, ay) {
    const v = this._mapViewState();
    const z0 = v.zoom;
    v.zoom = Math.max(1, Math.min(4, Number(next) || 1));
    const cv = this.elMapCanvas;
    if (cv && Number.isFinite(ax) && Number.isFinite(ay)) {
      // 以手指/鼠标位置为缩放中心：先按旧比例求该点世界坐标，再反推新 pan。
      const size = cv.width || 640;
      const pad = 16;
      const mapSize = this.world && this.world.mapSpec ? (this.world.mapSpec.size || 480) : 480;
      const s0 = (size - pad * 2) / mapSize * z0;
      const wx = (ax - size / 2 - v.panX) / s0;
      const wy = (ay - size / 2 - v.panY) / s0;
      const s1 = (size - pad * 2) / mapSize * v.zoom;
      v.panX = ax - size / 2 - wx * s1;
      v.panY = ay - size / 2 - wy * s1;
    }
    this._clampMapPan();
    this._drawMap();
  }

  _mapWorldAt(clientX, clientY) {
    const cv = this.elMapCanvas;
    if (!cv) return null;
    const rect = cv.getBoundingClientRect();
    const x = (clientX - rect.left) * (cv.width / (rect.width || 1));
    const y = (clientY - rect.top) * (cv.height / (rect.height || 1));
    const size = cv.width;
    const pad = 16;
    const mapSize = (this.world && this.world.mapSpec && this.world.mapSpec.size) || 480;
    const v = this._mapViewState();
    const s = (size - pad * 2) / mapSize * v.zoom;
    return { x: (x - size / 2 - v.panX) / s, z: (y - size / 2 - v.panY) / s };
  }

  _bindMapGestures(root) {
    const cv = root.querySelector('#field-map-canvas');
    if (!cv || cv._fmGestures) return;
    cv._fmGestures = true;
    const pointers = new Map();
    let drag = null;
    let pinch = null;

    const toCanvas = (dx, dy) => {
      const rect = cv.getBoundingClientRect();
      const kx = rect && rect.width ? cv.width / rect.width : 1;
      const ky = rect && rect.height ? cv.height / rect.height : 1;
      return { dx: dx * kx, dy: dy * ky, kx, ky };
    };

    cv.addEventListener('pointerdown', (ev) => {
      ev.preventDefault(); ev.stopPropagation();
      try { cv.setPointerCapture(ev.pointerId); } catch (_) {}
      pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      if (pointers.size === 1) {
        const v = this._mapViewState();
        drag = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, panX: v.panX, panY: v.panY, moved: 0 };
        pinch = null;
      } else if (pointers.size === 2) {
        drag = null;
        const [a, b] = [...pointers.values()];
        const v = this._mapViewState();
        pinch = {
          d: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
          zoom: v.zoom,
          cx: (a.x + b.x) / 2,
          cy: (a.y + b.y) / 2,
        };
      }
    });

    cv.addEventListener('pointermove', (ev) => {
      if (!pointers.has(ev.pointerId)) return;
      ev.preventDefault();
      pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      const v = this._mapViewState();
      if (pointers.size >= 2 && pinch) {
        const [a, b] = [...pointers.values()];
        const d = Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
        const rect = cv.getBoundingClientRect();
        const cx = ((a.x + b.x) / 2 - rect.left) * (cv.width / (rect.width || 1));
        const cy = ((a.y + b.y) / 2 - rect.top) * (cv.height / (rect.height || 1));
        this._setMapZoom(pinch.zoom * (d / pinch.d), cx, cy);
        return;
      }
      if (drag && drag.id === ev.pointerId) {
        const p = toCanvas(ev.clientX - drag.x, ev.clientY - drag.y);
        v.panX = drag.panX + p.dx;
        v.panY = drag.panY + p.dy;
        drag.moved = Math.max(drag.moved || 0, Math.abs(p.dx) + Math.abs(p.dy));
        this._clampMapPan();
        this._drawMap();
      }
    });

    const release = (ev) => {
      const wasDrag = drag && drag.id === ev.pointerId ? drag : null;
      pointers.delete(ev.pointerId);
      if (pointers.size === 0) {
        drag = null; pinch = null;
        // 轻点地图 = 放/清标点；拖动/双指不触发。
        if (wasDrag && (wasDrag.moved || 0) < 6 && this.world) {
          const p = this._mapWorldAt(ev.clientX, ev.clientY);
          if (p) {
            const old = this.world._userWaypoint;
            if (old && Math.hypot(old.x - p.x, old.z - p.z) < 2) this.world._userWaypoint = null;
            else this.world._userWaypoint = { x: p.x, z: p.z };
            this._drawMap();
          }
        }
      } else if (pointers.size === 1) {
        const [id, pt] = [...pointers.entries()][0];
        const v = this._mapViewState();
        drag = { id, x: pt.x, y: pt.y, panX: v.panX, panY: v.panY, moved: 0 };
        pinch = null;
      }
    };
    cv.addEventListener('pointerup', release);
    cv.addEventListener('pointercancel', release);

    cv.addEventListener('wheel', (ev) => {
      ev.preventDefault(); ev.stopPropagation();
      const rect = cv.getBoundingClientRect();
      const cx = (ev.clientX - rect.left) * (cv.width / (rect.width || 1));
      const cy = (ev.clientY - rect.top) * (cv.height / (rect.height || 1));
      this._setMapZoom(this._mapViewState().zoom * (ev.deltaY < 0 ? 1.18 : 0.85), cx, cy);
    }, { passive: false });

    // 缩放按钮
    const tools = root.querySelector('.fm-tools');
    if (tools) {
      tools.addEventListener('pointerdown', (ev) => ev.stopPropagation());
      tools.querySelectorAll('button').forEach(btn => {
        btn.addEventListener('click', (ev) => {
          ev.preventDefault(); ev.stopPropagation();
          const act = btn.dataset.fmView;
          if (act === 'fit') {
            this._mapView = { zoom: 1, panX: 0, panY: 0 };
            this._drawMap();
          } else {
            const cv2 = this.elMapCanvas;
            const cx = cv2 ? cv2.width / 2 : 0;
            this._setMapZoom(this._mapViewState().zoom * (act === 'in' ? 1.3 : 0.77), cx, cx);
          }
        });
      });
    }
  }

  _drawMap() {
    const canvas = this.elMapCanvas;
    const w = this.world;
    if (!canvas || !w) return;
    const ctx = canvas.getContext('2d');
    const size = canvas.width;
    const pad = 16;
    const mapSize = w.mapSpec ? (w.mapSpec.size || 480) : 480;
    const scale = this._mapScale(size, pad);
    // 地图外面压暗，缩放到 2x 以上时明确“这是放大后的局部”。
    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = '#07090c';
    ctx.fillRect(0, 0, size, size);
    const v = this._mapViewState();
    const origin = this._mapPoint(-mapSize / 2, -mapSize / 2, size, pad);
    ctx.fillStyle = '#0d1117';
    ctx.fillRect(origin.x, origin.y, mapSize * scale, mapSize * scale);
    // 网格
    ctx.strokeStyle = 'rgba(120,150,180,.08)';
    ctx.lineWidth = 1;
    for (let g = -240; g <= 240; g += 60) {
      const a = this._mapPoint(g, -mapSize / 2, size, pad);
      const b = this._mapPoint(g, mapSize / 2, size, pad);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      const c = this._mapPoint(-mapSize / 2, g, size, pad);
      const d = this._mapPoint(mapSize / 2, g, size, pad);
      ctx.beginPath(); ctx.moveTo(c.x, c.y); ctx.lineTo(d.x, d.y); ctx.stroke();
    }
    // 道路
    const city = (w.layout && w.layout.city) || this.cityData;
    if (city && Array.isArray(city.roads)) {
      ctx.fillStyle = 'rgba(90,98,108,.55)';
      for (const rd of city.roads) {
        const ww = rd.dir === 'v' ? rd.w : rd.d;
        const dd = rd.dir === 'v' ? rd.d : rd.w;
        const a = this._mapPoint(rd.dir === 'v' ? rd.x : 0, rd.dir === 'v' ? 0 : rd.z, size, pad);
        ctx.fillRect(a.x - (ww * scale) / 2, a.y - (dd * scale) / 2, ww * scale, dd * scale);
      }
    }
    // 街区建筑/家具碰撞
    ctx.fillStyle = 'rgba(150,165,182,.32)';
    for (const o of (w.obstacles || [])) {
      const b = o && o.body;
      if (!b) continue;
      const halfW = b.halfW || 0, halfD = b.halfD || 0;
      if (halfW <= 0 || halfD <= 0) continue;
      const px = b.position.x, pz = b.position.z;
      const a = this._mapPoint(px - halfW, pz - halfD, size, pad);
      ctx.fillRect(a.x, a.y, halfW * 2 * scale, halfD * 2 * scale);
    }
    // 地标
    if (city && Array.isArray(city.landmarks)) {
      for (const lm of city.landmarks) {
        const a = this._mapPoint(lm.x - lm.w / 2, lm.z - lm.d / 2, size, pad);
        ctx.fillStyle = 'rgba(216,170,80,.20)';
        ctx.fillRect(a.x, a.y, lm.w * scale, lm.d * scale);
        ctx.strokeStyle = 'rgba(255,220,140,.55)';
        ctx.lineWidth = 1.2;
        ctx.strokeRect(a.x, a.y, lm.w * scale, lm.d * scale);
        ctx.fillStyle = 'rgba(255,225,160,.88)';
        ctx.font = '11px -apple-system,"PingFang SC","Microsoft YaHei",sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(lm.label || lm.id, a.x + (lm.w * scale) / 2, a.y - 4);
      }
    }
    // 任务菱形
    if (this._objective) {
      const o = this._mapPoint(this._objective.x, this._objective.z, size, pad);
      ctx.save();
      ctx.translate(o.x, o.y);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = 'rgba(255,211,107,.95)';
      ctx.fillRect(-7, -7, 14, 14);
      ctx.strokeStyle = '#fff1c0';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(-7, -7, 14, 14);
      ctx.restore();
      ctx.beginPath();
      ctx.arc(o.x, o.y, 14, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255,211,107,.4)';
      ctx.stroke();
    }
    // 队友
    for (const a of (w.allies || [])) {
      if (!a || !a.body) continue;
      const q = this._mapPoint(a.body.position.x, a.body.position.z, size, pad);
      ctx.beginPath(); ctx.arc(q.x, q.y, 4, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(100,225,255,.95)'; ctx.fill();
      ctx.strokeStyle = 'rgba(220,250,255,.9)'; ctx.lineWidth = 1; ctx.stroke();
    }
    // 玩家
    const p = w.player;
    if (p && p.body) {
      const q = this._mapPoint(p.body.position.x, p.body.position.z, size, pad);
      ctx.save();
      ctx.translate(q.x, q.y);
      ctx.rotate(p.angle || 0);
      ctx.beginPath();
      ctx.moveTo(0, -9); ctx.lineTo(6, 7); ctx.lineTo(0, 3); ctx.lineTo(-6, 7);
      ctx.closePath();
      ctx.fillStyle = '#ffffff'; ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,.85)'; ctx.lineWidth = 1.4; ctx.stroke();
      ctx.restore();
    }
    // 用户标点
    if (w._userWaypoint) {
      const q = this._mapPoint(w._userWaypoint.x, w._userWaypoint.z, size, pad);
      ctx.strokeStyle = '#ffe08a'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(q.x, q.y, 9, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(q.x, q.y - 14); ctx.lineTo(q.x, q.y + 14);
      ctx.moveTo(q.x - 14, q.y); ctx.lineTo(q.x + 14, q.y); ctx.stroke();
    }

    // 北
    ctx.fillStyle = '#8fa3b6';
    ctx.font = '12px ui-monospace,monospace';
    ctx.textAlign = 'center';
    ctx.fillText('N', size / 2, 18);
  }

  _renderMapDestinations() {
    if (!this.elMapDests) return;
    this.elMapDests.innerHTML = '';
    for (const d of this._mapDestinations()) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'fm-dest';
      const p = this.world && this.world.player;
      const dist = p && p.body ? Math.round(Math.hypot(p.body.position.x - d.x, p.body.position.z - d.z)) : null;
      btn.innerHTML = '<b>' + esc(d.label) + '</b><small>' + esc(d.note || '') + (dist !== null ? ' · 约 ' + dist + 'm' : '') + '</small>';
      btn.addEventListener('click', (ev) => {
        ev.preventDefault(); ev.stopPropagation();
        this.closeMap();
        this.guideTo(d);
      });
      this.elMapDests.appendChild(btn);
    }
  }

  openMap() {
    if (!this.world || !this.elMap) return false;
    if (this._combat) return false; // 战斗态走 HUD 战术地图
    if (this.world._storyPlaying) return false;
    if (this.mapId !== 'asaka_city') {
      if (this.world._hint) this.world._hint('这间屋子里没有街区地图。出去再看。', 'y');
      return false;
    }
    if (this.world.running && !this.world.paused) {
      try { this.world.pause(); this._mapPaused = true; } catch (_) { this._mapPaused = false; }
    }
    // 每次打开回到全图：缩小/拖动状态不跨次保留，避免“打开就是一张糊脸的大图”。
    this._mapView = { zoom: 1, panX: 0, panY: 0 };
    this._renderMapDestinations();
    this.elMap.classList.add('on');
    this._drawMap();
    if (document.pointerLockElement) { try { document.exitPointerLock(); } catch (_) {} }
    return true;
  }

  closeMap() {
    if (this.elMap) this.elMap.classList.remove('on');
    this._mapDrag = null;
    if (this._mapPaused && this.world) {
      this._mapPaused = false;
      try { this.world.resume(); } catch (_) {}
    }
    // 关掉地图后如果世界是暂停的（例如选项框），不要抢指针锁。
    if (this.world && !this.world.paused && !this.world._storyPlaying
        && this.app && this.app.platform !== 'mobile') {
      try { this.world.engine.input.requestPointerLock?.(); } catch (_) {}
    }
  }

  guideToObjective() {
    if (!this._objective) {
      if (this.world && this.world._hint) this.world._hint('现在没有标出来的目标。先去街上走走。', 'y');
      return;
    }
    this.guideTo(this._objective);
  }

  guideTo(target) {
    if (!target || !this.world) return;
    if (this.world._storyPlaying) return;
    const spot = this._findTeleportSpot(Number(target.x), Number(target.z));
    if (!spot) {
      if (this.world._hint) this.world._hint('目标附近没有能落脚的地方。', 'r');
      return;
    }
    const p = this.world.player;
    if (!p || !p.body) return;
    if (this.elFade) this.elFade.classList.add('on');
    setTimeout(() => {
      if (!this.world) return;
      p.body.position.x = spot.x;
      p.body.position.z = spot.z;
      p.body.velocity.x = 0; p.body.velocity.z = 0;
      p.body.wake();
      const dx = Number(target.x) - spot.x;
      const dz = Number(target.z) - spot.z;
      if (dx || dz) p.angle = Math.atan2(dx, -dz);
      const ctl = this.world.engine.cameraCtl;
      if (ctl) {
        ctl.yaw = p.angle;
        const footY = p.body.position.y - (p.body.halfH || 0.9);
        ctl.follow(p.body.position.x, footY + (p.camHeight || 1.55), p.body.position.z);
      }
      if (this.world._hint) this.world._hint('已到附近：' + (target.label || '目标'), 'y');
      this.refreshObjectiveDistance();
      setTimeout(() => { if (this.elFade) this.elFade.classList.remove('on'); }, 140);
    }, 280);
  }

  _findTeleportSpot(tx, tz) {
    if (!Number.isFinite(tx) || !Number.isFinite(tz)) return null;
    // 先试门外/目标南侧，再绕一圈；不选房内点，避免直接跳过门禁/剧情触发。
    const angles = [Math.PI / 2, Math.PI / 2 - 0.7, Math.PI / 2 + 0.7, 0, Math.PI, -0.7, 0.7];
    for (const r of [3.2, 4.8, 6.5, 9]) {
      for (const a of angles) {
        const x = tx + Math.sin(a) * r;
        const z = tz + Math.cos(a) * r;
        if (!this._walkable(x, z)) continue;
        if (this.roomAt(x, z)) continue;
        return { x, z };
      }
    }
    for (const r of [3.2, 4.8]) {
      for (let i = 0; i < 16; i++) {
        const a = i / 16 * Math.PI * 2;
        const x = tx + Math.sin(a) * r;
        const z = tz + Math.cos(a) * r;
        if (this._walkable(x, z)) return { x, z };
      }
    }
    return null;
  }

  _makeBeacon() {
    const g = new THREE.Group();
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xffd36b, transparent: true, opacity: 0.55, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(new THREE.RingGeometry(1.6, 2.2, 32), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.08;
    g.add(ring);
    const colMat = new THREE.MeshBasicMaterial({ color: 0xffd36b, transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false });
    const col = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 1.9, 34, 20, 1, true), colMat);
    col.position.y = 17;
    g.add(col);
    // 抬头就能看见的“目标”牌，避免光柱被建筑完全挡住时找不到方向。
    const tag = this._textSprite('◈ 目标', { color: '#ffe7a8', bg: 'rgba(10,12,16,.72)', size: 40 });
    tag.position.set(0, 4.2, 0);
    tag.scale.set(2.6, 0.72, 1);
    g.add(tag);
    g.userData = { ring, col, tag };
    return g;
  }

  // ===================== 城市 =====================
  // 地图 JSON 不可用时的最低城市骨架：道路、广场、四栋地标、路灯、平民点。
  _fallbackCity() {
    const landmarks = [];
    const names = { asaka_home: '城北 · 旧仓库', asaka_office: 'Asaka 土地管理部', asaka_bank: '大陆银行', asaka_temple: '神庙' };
    for (const room of Object.values(CITY_ROOMS)) {
      landmarks.push({
        id: room.landmark, x: room.x, z: room.z, w: room.w, d: room.d, h: room.h,
        sign: names[room.id] || room.id, signSide: room.door.side === 'east' ? 'east' : 'south',
        signColor: '#c9a45c', label: names[room.id] || room.id,
      });
    }
    const props = [];
    for (const x of [-150, -110, -60, 0, 60, 110, 150]) {
      for (const z of [-190, -120, -50, 20, 90, 160, 210]) {
        if (Math.abs(x) === 110 && Math.abs(z) % 2 === 0) props.push({ type: 'lamp', x, z: z + 5, rot: 0 });
      }
    }
    for (const [x, z] of [[-62, 137], [-29, 112], [-35, 140], [-50, 141], [-61, 119]]) {
      props.push({ type: 'tree', x, z, rot: 0 });
    }
    props.push({ type: 'stall', x: -52, z: 132, rot: 0 }, { type: 'stall', x: -44, z: 120, rot: 0 });
    const civilians = [];
    for (const [x, z] of [[-4, 180], [5, 164], [-8, 150], [-16, 142], [-28, 148], [38, 58], [58, 46], [-52, 128], [2, 104], [164, 38], [-64, -86], [-138, -8]]) {
      civilians.push({ x, z });
    }
    return {
      name: 'Asaka 城北街区',
      roads: [
        { x: 0, z: 0, w: 20, d: 480, dir: 'v' },
        { x: -110, z: 0, w: 12, d: 480, dir: 'v' },
        { x: 110, z: 0, w: 12, d: 480, dir: 'v' },
        { x: 0, z: 140, w: 480, d: 14, dir: 'h' },
        { x: 0, z: 64, w: 480, d: 18, dir: 'h' },
        { x: 0, z: -64, w: 480, d: 16, dir: 'h' },
        { x: 0, z: -170, w: 480, d: 12, dir: 'h' },
      ],
      plaza: { x: ASAKA_SITES.meet.x, z: ASAKA_SITES.meet.z, r: 18 },
      landmarks, props, civilians,
    };
  }

  _attachCity(city) {
    const r = this.world.engine.renderer;
    const scene = r.scene;
    // ★ 地图 JSON 读不到/旧缓存没有 city 段时，用内置的简化街区兜底：
    //   宁可少几条装饰，也不能让玩家看到一块纯灰地 + 一堆方块。
    if (!city || !Array.isArray(city.roads)) {
      city = this._fallbackCity();
      console.warn('[Field] city 数据缺失，使用内置街区兜底');
    }
    this.cityData = city;
    // ★ 每一层都单独兜底：城市装饰（灯/树/招牌）失败，不能连累房间、门和剧情演员。
    //   旧版任何一个道具抛错都会中断整个 attach，玩家看到的就是“空城 + 方块”。
    const safe = (label, fn) => {
      try { fn(); } catch (e) { console.error('[Field] 城市场景构建失败：' + label, e); }
    };
    safe('地面/天空', () => this._baseVisuals('#3a3d40', city && city.name));
    // 路面与路缘：只做视觉，不参与碰撞。
    safe('路面', () => {
      const roads = (city && Array.isArray(city.roads)) ? city.roads : [];
      for (const rd of roads) {
        const w = rd.dir === 'v' ? rd.w : rd.d;
        const d = rd.dir === 'v' ? rd.d : rd.w;
        const plane = new THREE.Mesh(
          new THREE.PlaneGeometry(w, d),
          new THREE.MeshStandardMaterial({ color: 0x22252a, roughness: 0.95 })
        );
        plane.rotation.x = -Math.PI / 2;
        plane.position.set(rd.dir === 'v' ? rd.x : 0, 0.035, rd.dir === 'v' ? 0 : rd.z);
        if (rd.dir === 'h') plane.position.x = 0;
        scene.add(plane);
        // 中线虚线：用 InstancedMesh 合成一次 draw call，避免几百个小平面拖慢手机。
        const dashMat = new THREE.MeshBasicMaterial({ color: 0xd8cba8, transparent: true, opacity: 0.4 });
        const along = rd.dir === 'v' ? rd.d : rd.w;
        const step = 14;
        const dashCount = Math.max(0, Math.floor((along - 6) / step));
        if (dashCount > 0) {
          const dashGeo = new THREE.PlaneGeometry(rd.dir === 'v' ? 0.18 : 3.2, rd.dir === 'v' ? 3.2 : 0.18);
          const inst = new THREE.InstancedMesh(dashGeo, dashMat, dashCount);
          const m4 = new THREE.Matrix4();
          const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
          const sc = new THREE.Vector3(1, 1, 1);
          for (let i = 0; i < dashCount; i++) {
            const s = -along / 2 + 3 + i * step;
            const pos = rd.dir === 'v' ? new THREE.Vector3(rd.x, 0.05, s) : new THREE.Vector3(s, 0.05, rd.z);
            m4.compose(pos, q, sc);
            inst.setMatrixAt(i, m4);
          }
          inst.instanceMatrix.needsUpdate = true;
          scene.add(inst);
        }
      }
      // 人行道
      const walkMat = new THREE.MeshStandardMaterial({ color: 0x55565a, roughness: 0.9 });
      for (const rd of roads) {
        if (rd.dir !== 'v') continue;
        for (const sx of [-1, 1]) {
          const walk = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.14, rd.d), walkMat);
          walk.position.set(rd.x + sx * (rd.w / 2 + 1.3), 0.07, 0);
          scene.add(walk);
        }
      }
    });
    // 中央广场地砖
    safe('广场', () => {
      if (city && city.plaza) {
        const pl = new THREE.Mesh(new THREE.CircleGeometry(city.plaza.r, 40), new THREE.MeshStandardMaterial({ color: 0x5c554a, roughness: 0.95 }));
        pl.rotation.x = -Math.PI / 2;
        pl.position.set(city.plaza.x, 0.04, city.plaza.z);
        scene.add(pl);
      }
    });
    // 建筑招牌 + 门廊
    safe('地标招牌', () => {
      // ★ 有内嵌房间的地标不再画旧立面招牌/雨棚/窗光：它们按旧地标尺寸挂在
      //   更大的盒子上，房间缩小后会悬在门前，看起来像“空气方块”。
      const roomLandmarks = new Set(Object.values(CITY_ROOMS).map(r => r.landmark));
      for (const lm of (city && city.landmarks) || []) {
        if (roomLandmarks.has(lm.id)) continue;
        this._landmarkSign(lm);
      }
    });
    // 街景小物件
    safe('街景道具', () => {
      for (const p of (city && city.props) || []) {
        try {
          const obj = this._propMesh(p.type, p);
          if (obj) scene.add(obj);
        } catch (e) { console.warn('[Field] 道具跳过', p && p.type, e); }
      }
    });
    // 区域路牌：让玩家知道自己在城南/市场/中央/城北/西庙哪一块。
    safe('区域路牌', () => {
      const labels = [
        ['南门 · 旧检查线', 0, 196, '#d8c98a'],
        ['旧货市场街', -30, 120, '#e0b877'],
        ['中央广场', 0, 56, '#d8c98a'],
        ['城北工业区', 40, -118, '#ff9a7a'],
        ['西庙区', -140, -4, '#c9a45c'],
      ];
      for (const [text, x, z, color] of labels) {
        try {
          const sp = this._textSprite(text, { color, bg: 'rgba(8,10,14,.66)', size: 44 });
          sp.position.set(x, 5.2, z);
          sp.scale.set(7.2, 1.8, 1);
          scene.add(sp);
        } catch (e) { console.warn('[Field] 路牌跳过', text, e); }
      }
    });
    // 装饰平民
    safe('街面平民', () => {
      const anchors = (city && city.civilians) || [];
      // ★ 全部用真实可命中的平民实体，不再放“胶囊+球”的装饰人。
      for (const a of anchors) {
        try { this._spawnCivilianEntity('路人', a.x, a.z); } catch (e) { console.warn('[Field] 平民跳过', e); }
      }
    });
    // 剧情 NPC 与交互站点：必须比装饰更早、更独立地建立。
    safe('交互站点', () => this._cityStations());
    if (!this._combat) safe('剧情NPC', () => this._cityNpcs());
    // ★ 大地图内嵌房间：拆掉地标整块盒子，换成可走进去的外墙 + 门洞 + 家具。
    safe('房间', () => this._attachCityRooms(city));
    // 房间里的常驻 NPC / 平民
    if (!this._combat) {
      safe('室内NPC', () => this._spawnRoomNpcs());
      safe('城市人群', () => this._spawnCityCrowd(city));
    }
    safe('住所门锁', () => this.syncCityDoor('asaka_home'));
    // 最后再兜一次底：任何条件下，接头/后续剧情需要的演员都必须存在。
    if (!this._combat) safe('剧情演员兜底', () => this._ensureStoryNpcs());
  }

  // ★ 演员兜底：旧存档可能“队伍已入队但剧情没看完”或“房子已买但接头未完成”。
  //   这种状态下不能把凯特/玲娜从街上抹掉，否则剧情直接演给空气看。
  _ensureStoryNpcs() {
    const save = this.app && this.app.asakaSave ? this.app.asakaSave.data : null;
    if (!save) return;
    const seen = save.storySeen || {};
    const flags = save.flags || {};
    const roster = save.partyRoster || [];
    const hasNpc = (id) => this.npcs.some(n => n && n.charId === id);
    const ensure = (id, name, x, z, opts) => {
      if (hasNpc(id) || this._hasRealAlly(id)) return;
      try { this.npcs.push(this._spawnPerson(x, z, Object.assign({ name, charId: id }, opts))); } catch (e) { console.warn('[Field] 演员生成失败', id, e); }
    };
    // 接头未完成：不论房子买没买，人必须在市集口。
    if (!seen['asaka.meet']) {
      ensure('kate', '凯特', ASAKA_SITES.meet.x - 3.2, ASAKA_SITES.meet.z + 1.6, { color: 0x8a3f38, prazer: true, tall: true });
      ensure('lingna', '玲娜', ASAKA_SITES.meet.x + 2.4, ASAKA_SITES.meet.z - 1.2, { color: 0x3d6a6a, prazer: true, small: true });
      if (!this.stations.some(s => s.id === 'city_meet')) {
        this.stations.push({ id: 'city_meet', x: ASAKA_SITES.meet.x, z: ASAKA_SITES.meet.z, r: 8, label: '与凯特、玲娜交谈', icon: '💬', action: 'city.meet' });
      }
    }
    // 后续剧情的街头演员：条件满足但没被 _cityNpcs 生成时补上。
    if (flags.buwen_lead && !seen['asaka.buwen'] && !roster.includes('buwen')) {
      ensure('buwen', '布雯', ASAKA_SITES.buwenYard.x + 2.2, ASAKA_SITES.buwenYard.z + 1.4, { color: 0x9aa04a });
    }
    if ((flags.krona_lead && !seen['asaka.krona'])
      || (flags.krona_ally && flags.common_route_done && !seen['asaka.krona_route'])) {
      ensure('krona', '黑奈契', ASAKA_SITES.kronaRoad.x + 2.4, ASAKA_SITES.kronaRoad.z - 2.0, { color: 0x6a4a6a, prazer: true, tall: true });
    }
  }

  _baseVisuals(groundColor, name) {
    const r = this.world.engine.renderer;
    const scene = r.scene;
    r.setClearColor(0x9a8f7f);
    scene.fog = new THREE.Fog(0xb0a28c, 50, 300);
    // 城市地面：把世界默认地板的灰色换成沥青；网格隐藏。
    scene.traverse(o => {
      if (o.isGridHelper || o.type === 'GridHelper') o.visible = false;
      if (o.isMesh && o.geometry && o.geometry.type === 'PlaneGeometry' && o.rotation.x < -1.4) {
        if (o.material && o.material.color) o.material.color.set(groundColor);
        // ★ 世界时钟会用 baseColor 重新乘亮度；现场换地面材质时必须同步基准色，
        //   否则时钟会拿“默认灰地板”的旧基准把沥青压暗成另一种颜色。
        if (o.userData) o.userData.baseColor = new THREE.Color(groundColor);
        if (o.material) { o.material.roughness = 0.95; o.material.metalness = 0.02; }
      }
    });
  }

  _cityDoorMeshes(city) {
    const scene = this.world.engine.renderer.scene;
    const lms = (city && city.landmarks) || [];
    const byId = (id) => lms.find(l => l.id === id);
    const add = (lm, x, z, rot) => {
      if (!lm) return;
      const door = this._propMesh('door', {
        x, z, w: 3.4, d: 0.22, h: 2.8, rot, color: '#3a2f24',
      });
      if (door) scene.add(door);
      // 门口一盏暖灯：夜里能看见“这里能进”。
      const lamp = new THREE.PointLight(0xffc87a, 5, 8, 2);
      lamp.position.set(x, 2.8, z);
      scene.add(lamp);
    };
    const home = byId('home');
    if (home) add(home, home.x, home.z + home.d / 2 + 0.12, 0);
    const office = byId('office');
    if (office) add(office, office.x, office.z + office.d / 2 + 0.12, 0);
    const bank = byId('bank');
    if (bank) add(bank, bank.x, bank.z + bank.d / 2 + 0.12, 0);
    const temple = byId('temple');
    if (temple) add(temple, temple.x + temple.w / 2 + 0.12, temple.z, Math.PI / 2);
  }

  _landmarkSign(lm) {
    const scene = this.world.engine.renderer.scene;
    const tex = this._textTexture(lm.sign || lm.label || '', { w: 512, h: 128, bg: 'rgba(12,14,17,.92)', color: lm.signColor || '#d8b26a', size: 54 });
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true });
    const w = Math.min(lm.w * 0.85, 14);
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(w, w / 4), mat);
    if (lm.signSide === 'east') {
      plane.position.set(lm.x + lm.w / 2 + 0.08, Math.min(5, lm.h * 0.55), lm.z);
      plane.rotation.y = Math.PI / 2;
    } else {
      plane.position.set(lm.x, Math.min(5, lm.h * 0.55), lm.z + lm.d / 2 + 0.08);
    }
    scene.add(plane);
    // 门口雨棚
    const awn = new THREE.Mesh(
      new THREE.BoxGeometry(Math.min(lm.w * 0.7, 12), 0.18, 2.6),
      new THREE.MeshStandardMaterial({ color: 0x4a3f33, roughness: 0.85 })
    );
    if (lm.signSide === 'east') awn.position.set(lm.x + lm.w / 2 + 1.3, 3.1, lm.z);
    else awn.position.set(lm.x, 3.1, lm.z + lm.d / 2 + 1.3);
    scene.add(awn);
    // 窗光：给每栋地标楼加几排暖色窗
    const winMat = new THREE.MeshBasicMaterial({ color: 0xffca7a, transparent: true, opacity: 0.5 });
    const rows = Math.max(2, Math.floor(lm.h / 4));
    for (let i = 0; i < rows; i++) {
      for (const sx of [-0.3, 0, 0.3]) {
        const wm = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.1), winMat);
        wm.position.set(lm.x + sx * lm.w, 2.5 + i * 3.4, lm.z + lm.d / 2 + 0.06);
        scene.add(wm);
      }
    }
  }

  _cityStations() {
    const st = [];
    st.push({ id: 'city_office', x: ASAKA_SITES.officeDoor.x, z: ASAKA_SITES.officeDoor.z, r: 6, label: '开门 · Asaka 土地管理部', icon: '🚪', action: 'city.office' });
    st.push({ id: 'city_temple', x: ASAKA_SITES.templeDoor.x, z: ASAKA_SITES.templeDoor.z, r: 6, label: '开门 · Asaka 神庙', icon: '⛩', action: 'city.temple' });
    st.push({ id: 'city_bank', x: ASAKA_SITES.bankDoor.x, z: ASAKA_SITES.bankDoor.z, r: 5.6, label: '开门 · 大陆银行 城北支行', icon: '🏦', action: 'city.bank' });
    st.push({ id: 'city_buwen', x: ASAKA_SITES.buwenYard.x, z: ASAKA_SITES.buwenYard.z, r: 5, label: '城东废车场', icon: '🔧', action: 'city.buwen' });
    // ★ 住所是地图里的一栋建筑，不是大厅菜单项：没买房时门锁着，买了就能进。
    //   半径给到 8m：手机端不需要贴着门缝找 6m 判定点。
    st.push({ id: 'city_home', x: ASAKA_SITES.homeDoor.x, z: ASAKA_SITES.homeDoor.z, r: 8, label: '开门 · 城北旧仓库住所', icon: '🚪', action: 'city.home' });
    // 城南检查线：可读的告示，给玩家一个“这是主世界”的锚点
    st.push({ id: 'city_gate', x: 0, z: 214, r: 4, label: '城南检查线告示', icon: '📜', action: 'city.notice' });
    // ★ 室内设施站点：直接挂到大地图房间的世界坐标，不再靠传送进小地图。
    const R = CITY_ROOMS;
    const home = R.asaka_home;
    st.push({ id: 'home_door', x: home.x, z: home.z + home.d / 2 - 0.6, r: 4.2, label: '大门 · 已反锁', icon: '🚪', action: 'home.door' });
    st.push({ id: 'home_stash', x: home.x - 8, z: home.z + 7, r: 2.6, label: '大箱子 · 仓库', icon: '🧰', action: 'home.stash' });
    st.push({ id: 'home_terminal', x: home.x + 7, z: home.z - 5.6, r: 2.6, label: '终端', icon: '💻', action: 'home.terminal' });
    st.push({ id: 'home_crew', x: home.x + 9.5, z: home.z + 5, r: 2.6, label: '战术板 · 队伍', icon: '📋', action: 'home.crew' });
    st.push({ id: 'home_bed', x: home.x - 8, z: home.z - 6, r: 2.6, label: '床 · 休息', icon: '🛏', action: 'home.rest' });
    const office = R.asaka_office;
    st.push({ id: 'office_clerk', x: office.x, z: office.z - 3.6, r: 3.2, label: '办事窗口', icon: '🖋', action: 'office.clerk' });
    const bank = R.asaka_bank;
    st.push({ id: 'bank_teller', x: bank.x, z: bank.z - 1.2, r: 2.8, maxY: 2.8, label: '柜台 · 业务', icon: '💰', action: 'bank.teller' });
    st.push({ id: 'bank_yukino', x: bank.x + 2.0, z: bank.z - 6.2, r: 3.0, minY: 2.7, label: '二楼 · 总经理 · 二里缘雪乃', icon: '👤', action: 'bank.yukino' });
    // Phase 2 · 银行二楼档案室 / 一楼金库读卡门。
    st.push({
      id: 'bank_records', x: bank.x + bank.upper.card.x, z: bank.z + bank.upper.card.z,
      r: 2.9, minY: 2.7, label: '二楼 · 档案桌', icon: '🗄', action: 'bank.records',
    });
    st.push({
      id: 'bank_vault', x: bank.x + bank.vault.door.x, z: bank.z + bank.vault.door.z,
      r: 2.8, maxY: 2.6, label: '金库门 · 读卡器', icon: '🔐', action: 'bank.vault',
    });
    const temple = R.asaka_temple;
    st.push({ id: 'temple_altar', x: temple.x, z: temple.z - 6.4, r: 3.2, label: '供坛 · 献上 Assee', icon: '🕯', action: 'temple.altar' });
    // ★ 据点占领：三个可争夺控制点。清空守军后站在圈内自动占领。
    const caps = (this.app && this.app.asakaSave && this.app.asakaSave.data && this.app.asakaSave.data.outposts) || {};
    for (const o of (ASAKA_SITES.outposts || [])) {
      const owned = caps[o.id] === 'player';
      st.push({
        id: 'outpost_' + o.id, x: o.x, z: o.z, r: 5.2,
        label: owned ? ('已占领 · ' + o.label) : ('争夺据点 · ' + o.label),
        icon: owned ? '🏴' : '⚑', action: 'outpost.' + o.id,
      });
    }
    this.stations = st;
  }

  _cityNpcs() {
    const save = this.app && this.app.asakaSave ? this.app.asakaSave.data : null;
    const roster = (save && save.partyRoster) || [];
    const recruited = roster.includes('kate') && roster.includes('lingna');
    const meetSeen = !!(save && save.storySeen && save.storySeen['asaka.meet']);
    // ★ 接头没演过 → 演员必须在场，和“房子买没买”无关。
    //   旧逻辑用 homeOwned 当门槛，旧档一旦出现“已买房但没看接头”，
    //   凯特/玲娜就永远不会出现在市场口，剧情直接死锁。
    if (!meetSeen) {
      try {
        if (!this._hasRealAlly('kate')) {
          this.npcs.push(this._spawnPerson(ASAKA_SITES.meet.x - 3.2, ASAKA_SITES.meet.z + 1.6, { name: '凯特', color: 0x8a3f38, prazer: true, tall: true, charId: 'kate' }));
        }
        if (!this._hasRealAlly('lingna')) {
          this.npcs.push(this._spawnPerson(ASAKA_SITES.meet.x + 2.4, ASAKA_SITES.meet.z - 1.2, { name: '玲娜', color: 0x3d6a6a, prazer: true, small: true, charId: 'lingna' }));
        }
        if (!this.stations.some(s => s.id === 'city_meet')) {
          this.stations.push({ id: 'city_meet', x: ASAKA_SITES.meet.x, z: ASAKA_SITES.meet.z, r: 8, label: '与凯特、玲娜交谈', icon: '💬', action: 'city.meet' });
        }
      } catch (e) { console.warn('[Field] 接头演员生成失败', e); }
    } else if (recruited) {
      // 已经入队：真实队友实体由 GameWorld._spawnAllies 生成，这里不再放胶囊 NPC。
      this.addCompanions();
    }
    // ★ 后续剧情的关键 NPC 也要有实体站位，不能对着空气演。
    const flags = (save && save.flags) || {};
    const seen = (save && save.storySeen) || {};
    if (flags.buwen_lead && !seen['asaka.buwen'] && !roster.includes('buwen') && !this._hasRealAlly('buwen')) {
      try { this.npcs.push(this._spawnPerson(ASAKA_SITES.buwenYard.x + 2.2, ASAKA_SITES.buwenYard.z + 1.4, { name: '布雯', color: 0x9aa04a, charId: 'buwen' })); } catch (e) { console.warn('[Field] 布雯生成失败', e); }
    }
    if (((flags.krona_lead && !seen['asaka.krona'])
        || (flags.krona_ally && flags.common_route_done && !seen['asaka.krona_route']))
        && !this._hasRealAlly('krona')) {
      try { this.npcs.push(this._spawnPerson(ASAKA_SITES.kronaRoad.x + 2.4, ASAKA_SITES.kronaRoad.z - 2.0, { name: '黑奈契', color: 0x6a4a6a, prazer: true, tall: true, charId: 'krona' })); } catch (e) { console.warn('[Field] 黑奈契生成失败', e); }
    }
  }

  /* ===================== 大地图内嵌房间 =====================
     一张 asaka_city 里直接搭出可走进去的住所/土地管理部/银行/神庙。
     不再 startMatch 到小地图，也不再传送：拆掉地标整块碰撞盒，换成
     外墙 + 门洞 + 家具碰撞，全部加进当前世界的 physics。
     ======================================================== */
  _attachCityRooms(city) {
    if (!this.world) return;
    for (const room of Object.values(CITY_ROOMS)) {
      // 单间失败不拖累其他房间；门/演员仍然保留。
      try { this._buildCityRoom(room, city); } catch (e) { console.error('[Field] 房间构建失败', room && room.id, e); }
    }
  }

  _removeLandmarkObstacle(lm) {
    if (!lm || !this.world) return;
    const w = this.world;
    const scene = w.engine.renderer.scene;
    for (let i = w.obstacles.length - 1; i >= 0; i--) {
      const o = w.obstacles[i];
      const b = o && o.body;
      if (!b || b.shape !== 'aabb') continue;
      if (Math.abs(b.position.x - lm.x) > 1.2 || Math.abs(b.position.z - lm.z) > 1.2) continue;
      if (Math.abs((b.halfW || 0) - lm.w / 2) > 1.2 || Math.abs((b.halfD || 0) - lm.d / 2) > 1.2) continue;
      try { if (o.mesh) scene.remove(o.mesh); } catch (_) {}
      try { w.physics.remove(b); } catch (_) {}
      w.obstacles.splice(i, 1);
    }
    w.pois = (w.pois || []).filter(p => !(p && p.type === 'obstacle' && Math.abs(p.x - lm.x) < 1.5 && Math.abs(p.z - lm.z) < 1.5));
  }

  _doorGeom(room) {
    const halfD = room.d / 2, halfW = room.w / 2;
    if (room.door.side === 'east') {
      return { x: room.x + halfW, z: room.z, rot: Math.PI / 2, width: room.door.width };
    }
    return { x: room.x, z: room.z + halfD, rot: 0, width: room.door.width };
  }

  // ★ 房间落位前，先把地图 JSON 里与门洞/房体冲突的旧碰撞盒清掉。
  //   历史 bug：土地管理部门口有一根 12m 宽的装饰柱，正好横在门洞前；
  //   神庙门口的立柱也压在门洞中心。只拆“地标主方块”不够，玩家会被空气墙挡在门外。
  _clearWorldObstacles(predicate) {
    const w = this.world;
    if (!w) return 0;
    const scene = w.engine.renderer.scene;
    let removed = 0;
    for (let i = (w.obstacles || []).length - 1; i >= 0; i--) {
      const o = w.obstacles[i];
      const b = o && o.body;
      if (!b) continue;
      // 台阶/矮沿保留：它们能跨过去，也是门廊的一部分。
      const yMax = b.yMax !== undefined ? b.yMax : (b.height || 3);
      if (yMax <= 1.2) continue;
      if (!predicate(o, b)) continue;
      try { if (o.mesh) scene.remove(o.mesh); } catch (_) {}
      try { w.physics.remove(b); } catch (_) {}
      w.obstacles.splice(i, 1);
      if (Array.isArray(w.pois)) {
        w.pois = w.pois.filter(p => !(p && p.type === 'obstacle'
          && Math.abs(p.x - b.position.x) < 0.6 && Math.abs(p.z - b.position.z) < 0.6));
      }
      removed++;
    }
    return removed;
  }

  _clearRoomFootprint(room) {
    if (!room) return;
    const margin = 0.6;
    this._clearWorldObstacles((o, b) => (
      Math.abs(b.position.x - room.x) <= room.w / 2 + (b.halfW || 0) + margin
      && Math.abs(b.position.z - room.z) <= room.d / 2 + (b.halfD || 0) + margin
    ));
  }

  _clearDoorApproach(room) {
    if (!room) return;
    const dg = this._doorGeom(room);
    const width = dg.width;
    const isEast = room.door.side === 'east';
    // 门内 2m、门外 8m、两侧各留 1.5m 的净空。只清高于 1.2m 的实体。
    const cx = isEast ? dg.x + 3 : dg.x;
    const cz = isEast ? dg.z : dg.z + 3;
    const hw = isEast ? 5 : width / 2 + 1.5;
    const hd = isEast ? width / 2 + 1.5 : 5;
    this._clearWorldObstacles((o, b) => (
      Math.abs(b.position.x - cx) <= hw + (b.halfW || 0)
      && Math.abs(b.position.z - cz) <= hd + (b.halfD || 0)
    ));
  }

  // 门框/门楣/门牌是“这里能进”的视觉承诺：即使门开着，也要看见门。
  _buildDoorFrame(room) {
    const w = this.world;
    if (!w || !room) return;
    const dg = this._doorGeom(room);
    const scene = w.engine.renderer.scene;
    const g = new THREE.Group();
    const wood = new THREE.MeshStandardMaterial({ color: 0x3a2c20, roughness: 0.86 });
    const trim = new THREE.MeshStandardMaterial({ color: 0x7a5a36, roughness: 0.7, metalness: 0.25 });
    const isEast = room.door.side === 'east';
    const half = dg.width / 2 + 0.24;
    const postH = 3.25;
    // 两侧门柱
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.34, postH, 0.34), wood);
      if (isEast) post.position.set(dg.x, postH / 2, dg.z + side * half);
      else post.position.set(dg.x + side * half, postH / 2, dg.z);
      g.add(post);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.12, 0.46), trim);
      cap.position.copy(post.position);
      cap.position.y = postH;
      g.add(cap);
    }
    // 门楣
    const lintel = new THREE.Mesh(
      new THREE.BoxGeometry(isEast ? 0.38 : dg.width + 1.1, 0.26, isEast ? dg.width + 1.1 : 0.38),
      trim
    );
    lintel.position.set(dg.x, postH - 0.12, dg.z);
    g.add(lintel);
    // 门牌：从远处也能看出这栋楼是什么
    const labels = {
      asaka_home: '城北 · 旧仓库',
      asaka_office: 'Asaka 土地管理部',
      asaka_bank: '大陆银行 · 城北支行',
      asaka_temple: 'Asaka 神庙',
    };
    const tex = this._textTexture(labels[room.id] || room.id, {
      w: 512, h: 128, bg: 'rgba(12,14,17,.92)', color: '#e6c98a', size: 48,
    });
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(Math.min(dg.width + 2.4, 7.2), 1.1),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide })
    );
    if (isEast) {
      sign.position.set(dg.x + 0.06, postH + 0.72, dg.z);
      sign.rotation.y = Math.PI / 2;
    } else {
      sign.position.set(dg.x, postH + 0.72, dg.z + 0.06);
    }
    g.add(sign);
    // 门口暖灯 + 地面光斑：夜里/雾里也能认路
    const light = new THREE.PointLight(0xffc87a, 8, 12, 2);
    light.position.set(isEast ? dg.x + 1.1 : dg.x, 3.0, isEast ? dg.z : dg.z + 1.1);
    g.add(light);
    const mat = new THREE.Mesh(
      new THREE.PlaneGeometry(dg.width + 1.6, isEast ? 3.2 : 2.4),
      new THREE.MeshBasicMaterial({ color: 0xffcf8a, transparent: true, opacity: 0.07, depthWrite: false })
    );
    mat.rotation.x = -Math.PI / 2;
    mat.position.set(isEast ? dg.x + 1.2 : dg.x, 0.06, isEast ? dg.z : dg.z + 1.2);
    g.add(mat);
    scene.add(g);
    this._doorFrames = this._doorFrames || {};
    this._doorFrames[room.id] = g;
  }

  _buildCityRoom(room, city) {
    const w = this.world;
    if (!w) return;
    const scene = w.engine.renderer.scene;
    const lm = (city && city.landmarks || []).find(l => l.id === room.landmark);
    this._removeLandmarkObstacle(lm);
    // ★ 旧地图里的门廊柱/雨棚/残留方块会挡住真实门洞：先清房体，再清门前净空。
    this._clearRoomFootprint(room);
    this._clearDoorApproach(room);
    // 地板
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(room.w, room.d),
      new THREE.MeshStandardMaterial({ color: new THREE.Color(room.floor || '#3b332b'), roughness: 0.95 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(room.x, 0.04, room.z);
    scene.add(floor);
    // 天花板与屋顶
    const ceil = new THREE.Mesh(
      new THREE.PlaneGeometry(room.w, room.d),
      new THREE.MeshStandardMaterial({ color: 0x1b1713, roughness: 1, side: THREE.DoubleSide })
    );
    ceil.rotation.x = Math.PI / 2;
    ceil.position.set(room.x, room.h - 0.08, room.z);
    scene.add(ceil);
    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(room.w + 0.4, 0.3, room.d + 0.4),
      new THREE.MeshStandardMaterial({ color: lm && lm.color ? new THREE.Color(lm.color) : 0x5a5148, roughness: 0.95 })
    );
    roof.position.set(room.x, room.h + 0.15, room.z);
    scene.add(roof);
    // 墙 / 家具：视觉网格 + 同一份碰撞盒
    const collision = [];
    for (const p of room.pieces) {
      const wp = Object.assign({}, p, { x: room.x + p.x, z: room.z + p.z });
      if (p.kind === 'wall') {
        wp.h = room.h;
        wp.color = p.color || '#4b4238';
        this._wallMesh(wp);
        this._wallTrim(wp);
        collision.push({ x: wp.x, z: wp.z, w: p.w, d: p.d, yMin: 0, yMax: room.h, type: 'wall', noMesh: true, noPoi: true });
      } else {
        const mesh = this._propMesh(p.type, wp);
        if (mesh) scene.add(mesh);
        if (p.solid) {
          collision.push({
            x: wp.x, z: wp.z, w: p.w || 1, d: p.d || 1,
            yMin: 0, yMax: (p.y || 0) + (p.h || 1), type: 'furniture', noMesh: true, noPoi: true,
          });
        }
      }
    }
    if (collision.length) w._buildFromLayout({ obstacles: collision });
    // Phase 2：银行二楼 + 一楼金库笼。
    if (room.upper) { try { this._buildRoomUpper(room); } catch (e) { console.error('[Field] 银行二楼构建失败', e); } }
    if (room.vault) { try { this._buildRoomVault(room); } catch (e) { console.error('[Field] 银行金库构建失败', e); } }
    // 顶灯：室内必须有暖光，否则走进去像掉进黑盒
    const lamp = new THREE.PointLight(room.id === 'asaka_temple' ? 0xffb56a : 0xffd9a0, 26, Math.max(room.w, room.d) * 1.1, 2);
    lamp.position.set(room.x, room.h - 0.7, room.z);
    scene.add(lamp);
    // 门洞位置
    this.roomDoors[room.id] = Object.assign(this.roomDoors[room.id] || {}, this._doorGeom(room));
    // ★ 门框/门楣/门牌：开口不等于“门”，玩家需要看见一扇真的门。
    this._buildDoorFrame(room);
    // ★ 真实门板：关闭时挡路，互动后旋转打开；不是传送。
    try { this._buildRoomDoor(room); } catch (e) { console.error('[Field] 门板构建失败', room.id, e); }
  }

  _buildRoomDoor(room) {
    const w = this.world;
    if (!w) return;
    const dg = this.roomDoors[room.id] || this._doorGeom(room);
    const isEast = room.door.side === 'east';
    const width = Math.max(2.2, room.door.width || 3);
    const group = new THREE.Group();
    let hingeX, hingeZ, panelW, panelD;
    if (isEast) {
      hingeX = dg.x; hingeZ = dg.z - width / 2;
      panelW = 0.14; panelD = width;
    } else {
      hingeX = dg.x - width / 2; hingeZ = dg.z;
      panelW = width; panelD = 0.14;
    }
    group.position.set(hingeX, 0, hingeZ);
    const panel = new THREE.Mesh(
      new THREE.BoxGeometry(panelW, 2.55, panelD),
      new THREE.MeshStandardMaterial({ color: room.id === 'asaka_home' ? 0x4a3a2c : 0x3f3a33, roughness: 0.82, metalness: 0.08 })
    );
    panel.position.set(isEast ? 0 : width / 2, 1.275, isEast ? width / 2 : 0);
    group.add(panel);
    // 门把手/横杆
    const handle = new THREE.Mesh(
      new THREE.BoxGeometry(isEast ? 0.08 : 0.5, 0.08, isEast ? 0.5 : 0.08),
      new THREE.MeshStandardMaterial({ color: 0xc9a45c, roughness: 0.4, metalness: 0.8 })
    );
    handle.position.set(
      isEast ? 0.08 : width * 0.82,
      1.15,
      isEast ? width * 0.82 : 0.08
    );
    group.add(handle);
    w.engine.renderer.scene.add(group);
    const before = w.obstacles.length;
    const block = isEast
      ? { x: dg.x, z: dg.z, w: 0.24, d: width, yMin: 0, yMax: 2.55 }
      : { x: dg.x, z: dg.z, w: width, d: 0.24, yMin: 0, yMax: 2.55 };
    w._buildFromLayout({ obstacles: [Object.assign(block, { type: 'building', noMesh: true, noPoi: true })] });
    const obs = w.obstacles[before] || null;
    this.cityDoors[room.id] = {
      group, panel, obs,
      open: false,
      target: 0,
      openAngle: isEast ? -Math.PI / 2 : Math.PI / 2,
      locked: false,
      room,
    };
  }

  // 由 fieldAction 调用：开门/身份识别失败。返回 true 表示门已经开。
  openRoomDoor(roomId) {
    const d = this.cityDoors && this.cityDoors[roomId];
    if (!d) return false;
    if (d.open) return true;
    if (d.locked) {
      if (this.world && this.world._hint) this.world._hint('身份识别未通过。', 'r');
      return false;
    }
    d.open = true;
    d.target = d.openAngle;
    try {
      if (d.obs) {
        if (d.obs.body) this.world.physics.remove(d.obs.body);
        this.world.obstacles = this.world.obstacles.filter(o => o !== d.obs);
        d.obs = null;
      }
    } catch (_) {}
    if (this.world && this.world._log) this.world._log('门开了。', 'y');
    return true;
  }


  // Phase 2 · 银行二楼：楼板 + 楼梯 + 档案桌 + 栏杆。
  // 楼梯是真实阶梯（0.32m/级），玩家用现有翻越/攀爬逻辑走上去，不是传送。
  _buildRoomUpper(room) {
    const w = this.world;
    const scene = w.engine.renderer.scene;
    const u = room.upper;
    const top = u.y + u.thickness;
    const slabMat = new THREE.MeshStandardMaterial({ color: 0x4b3d2d, roughness: 0.9 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x2a2420, roughness: 0.85 });
    const slab = new THREE.Mesh(new THREE.BoxGeometry(u.w, u.thickness, u.d), slabMat);
    slab.position.set(room.x + u.x, u.y + u.thickness / 2, room.z + u.z);
    scene.add(slab);
    const collision = [{
      x: room.x + u.x, z: room.z + u.z, w: u.w, d: u.d,
      yMin: u.y, yMax: top, type: 'platform', noMesh: true, noPoi: true,
    }];
    // 楼梯：从 z0 到 z1，每级一块实心台阶，顶面从 0 升到 yTop。
    const st = u.stairs;
    const steps = Math.max(4, st.steps || 10);
    const dz = (st.z1 - st.z0) / steps;
    const rise = (st.yTop || top) / steps;
    for (let i = 0; i < steps; i++) {
      const h = rise * (i + 1);
      const z = room.z + st.z0 + dz * (i + 0.5);
      const x = room.x + st.x;
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(st.w, h, Math.abs(dz) + 0.02), slabMat);
      mesh.position.set(x, h / 2, z);
      scene.add(mesh);
      collision.push({ x, z, w: st.w, d: Math.abs(dz) + 0.02, yMin: 0, yMax: h, type: 'step', noMesh: true, noPoi: true });
    }
    // 栏杆：只在楼板南缘，楼梯口留开。
    const railY = top + 0.5;
    for (const r of [
      { x: 1.0, z: -3.0, w: 10.0 },
      { x: -5.95, z: -3.0, w: 0.12 },
    ]) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(r.w, 1.0, 0.12), trimMat);
      mesh.position.set(room.x + r.x, railY, room.z + r.z);
      scene.add(mesh);
      collision.push({ x: room.x + r.x, z: room.z + r.z, w: r.w, d: 0.12, yMin: top, yMax: top + 1.0, type: 'lowWall', noMesh: true, noPoi: true });
    }
    // 档案桌 + 文件柜（真实碰撞，避免“看得见穿得过”）。
    const deskY = top + 0.4;
    const desk = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.8, 1.3), slabMat);
    desk.position.set(room.x + u.card.x, deskY, room.z + u.card.z);
    scene.add(desk);
    collision.push({ x: room.x + u.card.x, z: room.z + u.card.z, w: 2.6, d: 1.3, yMin: top, yMax: top + 0.8, type: 'furniture', noMesh: true, noPoi: true });
    const file = new THREE.Mesh(new THREE.BoxGeometry(1.2, 2.0, 0.8), trimMat);
    file.position.set(room.x + 4.6, top + 1.0, room.z - 8.2);
    scene.add(file);
    collision.push({ x: room.x + 4.6, z: room.z - 8.2, w: 1.2, d: 0.8, yMin: top, yMax: top + 2.0, type: 'furniture', noMesh: true, noPoi: true });
    // 档案桌上的金库卡：有实体、有光，一眼能看见；已取走就不再摆。
    const flags = (this.app && this.app.asakaSave && this.app.asakaSave.data.flags) || {};
    if (!flags.bank_vault_card_taken) {
      const card = new THREE.Mesh(
        new THREE.BoxGeometry(0.34, 0.04, 0.22),
        new THREE.MeshBasicMaterial({ color: 0x8fe0ff })
      );
      card.position.set(room.x + u.card.x, top + 0.86, room.z + u.card.z);
      scene.add(card);
      this.bankRecordCard = card;
      const glow = this._textSprite('金库卡', { color: '#bfefff', bg: 'rgba(8,16,24,.72)', size: 40 });
      glow.position.set(room.x + u.card.x, top + 1.35, room.z + u.card.z);
      glow.scale.set(1.8, 0.5, 1);
      scene.add(glow);
      this.bankRecordGlow = glow;
    }
    w._buildFromLayout({ obstacles: collision });
    const lamp = new THREE.PointLight(0xffd9a0, 18, 12, 2);
    lamp.position.set(room.x + u.x, top + 2.2, room.z + u.z);
    scene.add(lamp);
    // 二楼标牌
    const sign = this._textSprite('二楼 · 档案室', { color: '#ffe0a0', bg: 'rgba(12,14,17,.82)', size: 44 });
    sign.position.set(room.x, top + 2.8, room.z - 8.6);
    sign.scale.set(3.6, 0.9, 1);
    scene.add(sign);
  }

  // Phase 2 · 银行一楼金库笼：三面金属墙 + 读卡门；门体存到 field.bankVaultDoor。
  _buildRoomVault(room) {
    const w = this.world;
    const scene = w.engine.renderer.scene;
    const v = room.vault;
    const wx = room.x + v.x;
    const wz = room.z + v.z;
    const west = wx - v.w / 2;
    const collision = [];
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x34383d, roughness: 0.72, metalness: 0.45 });
    const addWall = (x, z, ww, dd) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(ww, v.wallH, dd), wallMat);
      mesh.position.set(x, v.wallH / 2, z);
      scene.add(mesh);
      collision.push({ x, z, w: ww, d: dd, yMin: 0, yMax: v.wallH, type: 'wall', noMesh: true, noPoi: true });
    };
    // 西侧隔墙：门洞在 z=-6.6 附近，留 2.2m 口。
    const seg = (v.d - 2.2) / 2;
    addWall(west, room.z + v.z - (1.1 + seg / 2), 0.22, seg);
    addWall(west, room.z + v.z + (1.1 + seg / 2), 0.22, seg);
    // 南侧隔墙（北侧借用银行外墙 z=-9）
    addWall(wx, room.z + v.z + v.d / 2, v.w, 0.22);
    w._buildFromLayout({ obstacles: collision });
    // 金库门：实体 + 碰撞；已经开过的存档不再生成门。
    const vaultFlags = (this.app && this.app.asakaSave && this.app.asakaSave.data.flags) || {};
    const doorX = room.x + v.door.x;
    const doorZ = room.z + v.door.z;
    if (!vaultFlags.bank_vault_open) {
      const doorMesh = new THREE.Mesh(new THREE.BoxGeometry(v.door.w, 2.6, v.door.d), new THREE.MeshStandardMaterial({ color: 0x20252a, roughness: 0.55, metalness: 0.7 }));
      doorMesh.position.set(doorX, 1.3, doorZ);
      scene.add(doorMesh);
      const before = w.obstacles.length;
      w._buildFromLayout({ obstacles: [{
        x: doorX, z: doorZ, w: v.door.w, d: v.door.d,
        yMin: 0, yMax: 2.6, type: 'building', noMesh: true, noPoi: true,
      }] });
      const doorObs = w.obstacles[before] || null;
      // 读卡器：门边的绿色小盒 + 灯。
      const reader = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.0, 0.16), new THREE.MeshStandardMaterial({ color: 0x2d6a5a, roughness: 0.7 }));
      reader.position.set(doorX - 0.55, 1.25, doorZ);
      scene.add(reader);
      const led = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), new THREE.MeshBasicMaterial({ color: 0x8fe0ff }));
      led.position.set(doorX - 0.55, 1.8, doorZ);
      scene.add(led);
      this.bankVaultDoor = { mesh: doorMesh, obs: doorObs, x: doorX, z: doorZ };
    } else {
      this.bankVaultDoor = null;
    }
    // 金库里的账本桌
    const table = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.8, 1.2), new THREE.MeshStandardMaterial({ color: 0x2a2420, roughness: 0.9 }));
    table.position.set(wx + 0.4, 0.4, room.z - 7.6);
    scene.add(table);
    const ledger = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.08, 0.4), new THREE.MeshBasicMaterial({ color: 0xd8b26a }));
    ledger.position.set(wx + 0.4, 0.86, room.z - 7.6);
    scene.add(ledger);
    const lamp = new THREE.PointLight(0x9fd8ff, 10, 7, 2);
    lamp.position.set(wx, 2.4, wz);
    scene.add(lamp);
  }

  syncCityDoor(roomId) {
    const room = CITY_ROOMS[roomId];
    if (!room || !this.world) return;
    const d = this.app && this.app.asakaSave ? this.app.asakaSave.data : null;
    const owned = !!(d && d.home && d.home.purchased);
    const locked = !!room.lockedUntilHome && !owned;
    // ★ 身份识别：没买房时住所门板锁死，互动只给“未通过”，不传送也不开锁。
    const cd = this.cityDoors && this.cityDoors[roomId];
    if (cd) cd.locked = locked;
    const st = this.stations.find(s => s.id === 'home_door');
    if (st) st.label = locked ? '大门 · 身份识别未通过' : '大门 · 开门';
    const citySt = this.stations.find(s => s.id === 'city_home');
    if (citySt) citySt.label = locked ? '住所大门 · 身份识别未通过' : '开门 · 城北旧仓库住所';
  }

  roomAt(x, z) {
    for (const room of Object.values(CITY_ROOMS)) {
      if (Math.abs(x - room.x) <= room.w / 2 && Math.abs(z - room.z) <= room.d / 2) return room;
    }
    return null;
  }

  getRoom(id) { return CITY_ROOMS[id] || null; }
  // 室内设施站点只在玩家真的进入该房间时可用，避免隔着墙按到仓库/终端。
  stationAvailable(st) {
    if (!st) return false;
    const id = st.id || '';
    // ★ 二楼/高架站点按玩家脚底高度过滤：站在一楼不能隔层按到二楼档案桌。
    if (st.minY !== undefined || st.maxY !== undefined) {
      const p = this.world && this.world.player;
      const foot = p && p.body ? (p.body.position.y - (p.body.halfH || 0.9)) : 0;
      if (st.minY !== undefined && foot < st.minY) return false;
      if (st.maxY !== undefined && foot > st.maxY) return false;
    }
    if (id.startsWith('home_')) return this.currentRoom === 'asaka_home' || this.mapId === 'asaka_home';
    if (id.startsWith('office_')) return this.currentRoom === 'asaka_office' || this.mapId === 'asaka_office';
    if (id.startsWith('bank_')) return this.currentRoom === 'asaka_bank' || this.mapId === 'asaka_bank';
    if (id.startsWith('temple_')) return this.currentRoom === 'asaka_temple' || this.mapId === 'asaka_temple';
    // 据点只在战斗态的主模式城北出现；和平街区不显示“争夺据点”。
    if (id.startsWith('outpost_')) {
      return !!(this.world && this.world.modeId === 'asaka' && this.world.running && !this.world.peaceful);
    }
    return true;
  }
  roomCenter(id) { const r = CITY_ROOMS[id]; return r ? { x: r.x, z: r.z } : null; }
  isAtHomeRoom() { return this.currentRoom === 'asaka_home'; }

  findRoomNpc(nameOrId) {
    const list = (this.world && this.world.enemies) || [];
    return list.find(e => e && e.alive && (e._roomNpcName === nameOrId || e.charId === nameOrId)) || null;
  }

  // ★ 剧情演员兜底：优先复用真实队友实体，其次复用街上已有 NPC，
  //   都没有时才现场生成一个 static NPC。返回的对象可能是“有 body 的实体”，
  //   也可能是“只有 group 的静态人形”，调用方按 body/group 区分摆位。
  ensureStoryActor(charId, name, x, z, opts = {}) {
    if (!charId || !this.world) return null;
    const ally = (this.world.allies || []).find(a => a && a.alive && a.charId === charId && a.body);
    if (ally) return ally;
    const old = this.npcs.find(n => n && n.charId === charId);
    if (old) return old;
    try {
      const npc = this._spawnPerson(x, z, Object.assign({ name, charId }, opts));
      this.npcs.push(npc);
      return npc;
    } catch (e) {
      console.warn('[Field] 剧情演员生成失败', charId, e);
      return null;
    }
  }

  ensureRoomNpc(roomId, name, opts = {}) {
    const room = CITY_ROOMS[roomId];
    if (!room || !this.world) return null;
    const key = roomId + '|' + name;
    const old = this.roomNpcs[key];
    if (old && old.alive) return old;
    const pos = opts.pos || { x: room.x, z: room.z - room.d / 4 };
    const spec = {
      name, tag: '平民', faction: 'civilian', group: 'civilian', rank: 'civilian',
      hp: 90, speed: 1.0, radius: 0.5, color: opts.color || 0x6a6f74,
      weapons: [], melee: '__none', civilian: true,
      ai: { aggression: 0.1, composure: 0.5, perception: 0.4, opportunism: 0.2 },
    };
    this.world._spawnEnemy(spec, pos.x, pos.z, 1, { faction: 'civilian', squad: 'civilian', angle: opts.angle !== undefined ? opts.angle : 0 });
    const e = this.world.enemies[this.world.enemies.length - 1];
    if (!e) return null;
    // ★ 二楼 NPC：pos.y 是脚底楼层高度；碰撞体中心要加上半高。
    if (e.body && Number.isFinite(Number(pos.y))) {
      e.body.position.y = Number(pos.y) + (e.body.halfH || 0.9);
    }
    e.isCivilian = true;
    e._roomNpcName = name;
    e._roomId = roomId;
    e.state = 'idle';
    e.home = { x: pos.x, z: pos.z };
    e.patrolRadius = 1.2;
    this.roomNpcs[key] = e;
    return e;
  }

  _spawnRoomNpcs() {
    const office = CITY_ROOMS.asaka_office;
    const bank = CITY_ROOMS.asaka_bank;
    const temple = CITY_ROOMS.asaka_temple;
    const want = [
      ['asaka_office', '办事员', { pos: { x: office.x, z: office.z - 6.1 }, color: 0x55514a, angle: Math.PI / 2 }],
      ['asaka_bank', '柜员', { pos: { x: bank.x - 2.4, z: bank.z - 4.4 }, color: 0x55514a, angle: Math.PI / 2 }],
      ['asaka_bank', '二里缘雪乃', { pos: { x: bank.x + 2.0, z: bank.z - 6.2, y: bank.upper.y + bank.upper.thickness }, color: 0x4a5a6a, angle: Math.PI / 2 }],
      ['asaka_temple', '祭司', { pos: { x: temple.x + 2.2, z: temple.z - 6.4 }, color: 0x6b4f3a, angle: Math.PI / 2 }],
    ];
    for (const [roomId, name, opts] of want) {
      try { this.ensureRoomNpc(roomId, name, opts); } catch (e) { console.warn('[Field] 房间 NPC 失败', roomId, name, e); }
    }
    // 买房后把门锁去掉
    this.syncCityDoor('asaka_home');
  }

  // 城市里额外补几个能看见、能被打的平民；原来的装饰平民仍保留。
  _spawnCityCrowd(city) {
    const spots = [
      { x: -28, z: 176 }, { x: -10, z: 154 }, { x: 38, z: 58 },
      { x: 58, z: 46 }, { x: -52, z: 128 }, { x: 2, z: 104 },
      { x: -6, z: 196 }, { x: 12, z: 188 }, { x: -20, z: 202 },
      // ★ 地标门口也要有人气：旧版从南门走到土地管理部，一路只有空盒子。
      { x: 48, z: 42 }, { x: 60, z: 38 }, { x: 164, z: 38 },
      { x: 178, z: 36 }, { x: -64, z: -86 }, { x: -80, z: -84 },
      { x: -138, z: -8 }, { x: -142, z: -32 }, { x: 62, z: -18 },
      { x: 76, z: -22 }, { x: -38, z: 120 }, { x: -54, z: 132 },
    ];
    // ★ 街面上的每一个人都是真实平民实体：有人形、有血量，可以被流弹/玩家打死。
    //   人数控制在 ~11 个，避免手机端为一个和平街区跑三十多套 AI。
    for (let i = 0; i < spots.length; i += 2) {
      const s = spots[i];
      try { this._spawnCivilianEntity('路人', s.x, s.z); } catch (_) {}
    }
  }

  _spawnCivilianEntity(name, x, z) {
    const w = this.world;
    if (!w) return null;
    const spec = {
      name, tag: '平民', faction: 'civilian', group: 'civilian', rank: 'civilian',
      hp: 90, speed: 1.2, radius: 0.5, color: 0x7a6a58,
      weapons: [], melee: '__none', civilian: true,
      ai: { aggression: 0.1, composure: 0.5, perception: 0.4, opportunism: 0.2 },
    };
    w._spawnEnemy(spec, x, z, 1, { faction: 'civilian', squad: 'civilian', angle: Math.random() * Math.PI * 2 });
    const e = w.enemies[w.enemies.length - 1];
    if (!e) return null;
    e.isCivilian = true;
    e.state = 'idle';
    e._roomNpcName = name;
    e.home = { x, z };
    e.patrolRadius = 2.5;
    return e;
  }

  placePlayerInRoom(roomId, side = 'inside') {
    const room = CITY_ROOMS[roomId];
    const w = this.world;
    if (!room || !w || !w.player) return false;
    const p = w.player;
    const inside = side === 'inside';
    if (room.door.side === 'east') {
      p.body.position.x = room.x + room.w / 2 + (inside ? -2.2 : 2.6);
      p.body.position.z = room.z;
      p.angle = inside ? -Math.PI / 2 : Math.PI / 2;
    } else {
      p.body.position.x = room.x;
      p.body.position.z = room.z + room.d / 2 + (inside ? -2.2 : 2.6);
      p.angle = inside ? 0 : Math.PI;
    }
    p.body.velocity.x = 0; p.body.velocity.z = 0; p.body.wake();
    if (w.engine.cameraCtl) {
      w.engine.cameraCtl.yaw = p.angle;
      w.engine.cameraCtl.follow(p.body.position.x, p.body.position.y + 0.6, p.body.position.z);
    }
    return true;
  }

  placePlayerOutside(roomId) { return this.placePlayerInRoom(roomId, 'outside'); }

  // 入队后清理市场口的待机 NPC 与接头站点；真正的队友实体由 GameApp 调 _spawnAllies 生成，
  // 模型/生命/护甲/武器与战局里完全一致，玩家误伤会走友方 AI 的背叛判定。
  addCompanions(){
    if (!this.world) return;
    this.npcs = this.npcs.filter(n => {
      if (n.charId === 'kate' || n.charId === 'lingna' || n.charId === 'buwen') {
        if (n.group) { try { this.world.engine.renderer.scene.remove(n.group); } catch (_) {} }
        return false;
      }
      return true;
    });
    this.stations = this.stations.filter(st => st.id !== 'city_meet');
  }

  _hasRealAlly(id){
    return !!(this.world && Array.isArray(this.world.allies)
      && this.world.allies.some(a => a && a.alive && a.charId === id));
  }

  // 室内静态 NPC 的兜底：只有该角色没有真实队友实体时才放胶囊占位。
  _rosterNpc(id, x, z, opts = {}){
    if (this._hasRealAlly(id)) return;
    this.npcs.push(this._spawnPerson(x, z, Object.assign({ charId: id }, opts)));
  }

  _spawnCivilian(x, z) {
    const group = new THREE.Group();
    const colors = [0x8a7a68, 0x6a6f74, 0x7a5f4a, 0x5f6a5a, 0x80706a, 0x6d5f62];
    const col = colors[Math.floor(Math.random() * colors.length)];
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.26, 0.86, 3, 8), new THREE.MeshStandardMaterial({ color: col, roughness: 0.9 }));
    body.position.y = 1.0;
    group.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), new THREE.MeshStandardMaterial({ color: 0xd8b39a, roughness: 0.85 }));
    head.position.y = 1.62;
    group.add(head);
    group.position.set(x, 0, z);
    this.world.engine.renderer.scene.add(group);
    this.civilians.push({ group, body, head, x, z, heading: Math.random() * Math.PI * 2, speed: 1.2, state: 'idle', timer: Math.random() * 3, legs: 0 });
  }

  _spawnPerson(x, z, opts = {}) {
    // ★ 用与战局相同的人形骨架（engine.meshes humanoid），不再用“胶囊+球”。
    //   入队后的队友由 GameWorld 生成同一套实体；这里只服务尚未入队的静态 NPC。
    const scale = opts.small ? 0.9 : (opts.tall ? 1.08 : 1);
    const group = this.world.engine.meshes.build('humanoid', {
      color: opts.color || 0x6a6f74,
      skinColor: opts.skinColor || 0xe0bda6,
      rank: opts.rank || '',
    });
    if (scale !== 1) group.scale.setScalar(scale);
    const head = group.children.find(o => o.userData && o.userData.part === 'head') || group.children[0];
    const body = group.children.find(o => o.userData && o.userData.part === 'thorax') || group.children[0];
    if (opts.prazer) {
      const fur = new THREE.MeshStandardMaterial({ color: opts.color || 0x6a6f74, roughness: 0.8 });
      for (const sx of [-1, 1]) {
        const ear = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.26, 6), fur);
        ear.position.set(sx * 0.15, 2.33, 0);
        ear.rotation.z = sx * 0.18;
        group.add(ear);
      }
      const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.06, 0.9, 6), fur);
      tail.position.set(0, 0.95, 0.34);
      tail.rotation.x = -0.5;
      group.add(tail);
    }
    if (opts.name) {
      const sprite = this._textSprite(opts.name, { color: '#ffe0a0', bg: 'rgba(8,10,14,.72)', size: 42 });
      sprite.position.set(0, 2.55, 0);
      sprite.scale.set(2.2, 0.62, 1);
      group.add(sprite);
      // 剧情演员脚下加一圈极淡的金环：雾里/夜里也能认出“这个人能说话”。
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.55, 0.72, 24),
        new THREE.MeshBasicMaterial({ color: 0xffd36b, transparent: true, opacity: 0.42, side: THREE.DoubleSide, depthWrite: false })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.035;
      group.add(ring);
    }
    group.position.set(x, 0, z);
    this.world.engine.renderer.scene.add(group);
    const npc = { group, body, head, humanoid: true, name: opts.name || '', x, z, baseAngle: Math.random() * Math.PI * 2, charId: opts.charId || null, pet: !!opts.pet };
    group.rotation.y = npc.baseAngle;
    return npc;
  }

  // ===================== 室内 =====================
  _attachInterior(spec) {
    const r = this.world.engine.renderer;
    const scene = r.scene;
    r.setClearColor(0x0b0a09);
    scene.fog = new THREE.Fog(spec.fog || 0x15110d, 14, 46);
    scene.traverse(o => {
      if (o.isGridHelper || o.type === 'GridHelper') o.visible = false;
      if (o.isMesh && o.geometry && o.geometry.type === 'PlaneGeometry' && o.rotation.x < -1.4) {
        if (o.material && o.material.color) o.material.color.set(spec.floor || '#3b332b');
        if (o.userData) o.userData.baseColor = new THREE.Color(spec.floor || '#3b332b');
        if (o.material) { o.material.roughness = 0.92; o.material.metalness = 0.03; }
      }
    });
    // 室内顶灯：暖色点光 + 天花板压暗，营造“有屋顶”的错觉。
    const lampColor = spec.id === 'asaka_temple' ? 0xffb56a : 0xffd9a0;
    for (const [lx, lz, inten] of [[0, 4, 26], [-10, -6, 16], [10, -6, 16]]) {
      const light = new THREE.PointLight(lampColor, inten, 26, 2);
      light.position.set(lx, 3.1, lz);
      scene.add(light);
    }
    // 地面木纹/地砖：程序化条纹，不依赖贴图。
    const floorMat = new THREE.MeshStandardMaterial({ color: spec.floor || '#3b332b', roughness: 0.94 });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(spec.size, spec.size), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0.02;
    scene.add(floor);
    // 天花板：让室内真的是“室内”，也挡住从墙头看出去的虚空。
    const ceil = new THREE.Mesh(
      new THREE.PlaneGeometry(spec.size, spec.size),
      new THREE.MeshStandardMaterial({ color: spec.id === 'asaka_temple' ? 0x211a14 : 0x1b1713, roughness: 1, side: THREE.DoubleSide })
    );
    ceil.rotation.x = Math.PI / 2;
    ceil.position.y = 3.28;
    scene.add(ceil);
    for (const p of spec.pieces) {
      if (p.kind === 'wall') { this._wallMesh(p); this._wallTrim(p); }
      else {
        const obj = this._propMesh(p.type, p);
        if (obj) scene.add(obj);
      }
    }
    // 交互站点与室内 NPC
    this._interiorStations(spec);
    this._interiorNpcs(spec);
  }

  _wallMesh(p) {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(p.w, p.h, p.d),
      new THREE.MeshStandardMaterial({ color: new THREE.Color(p.color || '#4b4238'), roughness: 0.95 })
    );
    mesh.position.set(p.x, p.h / 2, p.z);
    this.world.engine.renderer.scene.add(mesh);
  }

  _wallTrim(p) {
    const trim = new THREE.Mesh(new THREE.BoxGeometry(p.w + 0.04, 0.16, p.d + 0.04), new THREE.MeshStandardMaterial({ color: 0x2a241e, roughness: 0.9 }));
    trim.position.set(p.x, 0.08, p.z);
    this.world.engine.renderer.scene.add(trim);
  }

  _interiorStations(spec) {
    const st = [];
    if (spec.id === 'asaka_home') {
      st.push({ id: 'home_door', x: 0, z: 14.6, r: 4.2, label: '大门 · 已反锁', icon: '🚪', action: 'home.door' });
      st.push({ id: 'home_stash', x: -14, z: 7.6, r: 2.6, label: '大箱子 · 仓库', icon: '🧰', action: 'home.stash' });
      st.push({ id: 'home_terminal', x: 11, z: -6.6, r: 2.6, label: '终端', icon: '💻', action: 'home.terminal' });
      st.push({ id: 'home_crew', x: 15.6, z: 8, r: 2.6, label: '战术板 · 队伍', icon: '📋', action: 'home.crew' });
      st.push({ id: 'home_bed', x: -14, z: -7.2, r: 2.6, label: '床 · 休息', icon: '🛏', action: 'home.rest' });
    } else if (spec.id === 'asaka_office') {
      st.push({ id: 'office_exit', x: 0, z: 9.8, r: 3.4, label: '离开土地管理部', icon: '🚪', action: 'office.exit' });
      st.push({ id: 'office_clerk', x: 0, z: 5.8, r: 3.2, label: '办事窗口', icon: '🖋', action: 'office.clerk' });
    } else if (spec.id === 'asaka_temple') {
      st.push({ id: 'temple_exit', x: 0, z: 12.4, r: 3.4, label: '离开神庙', icon: '🚪', action: 'temple.exit' });
      st.push({ id: 'temple_altar', x: 0, z: -6.4, r: 3.4, label: '供坛 · 献上 Assee', icon: '🕯', action: 'temple.altar' });
    } else if (spec.id === 'asaka_bank') {
      st.push({ id: 'bank_exit', x: 0, z: 14.2, r: 3.4, label: '离开银行', icon: '🚪', action: 'bank.exit' });
      st.push({ id: 'bank_teller', x: 0, z: 4.2, r: 3.2, label: '柜台 · 业务', icon: '💰', action: 'bank.teller' });
      st.push({ id: 'bank_yukino', x: 0, z: -11, r: 3.4, label: '总经理 · 二里缘雪乃', icon: '👤', action: 'bank.yukino' });
    }
    this.stations = st;
  }

  _interiorNpcs(spec) {
    const save = this.app && this.app.asakaSave ? this.app.asakaSave.data : null;
    const roster = (save && save.partyRoster) || [];
    if (spec.id === 'asaka_home') {
      this._rosterNpc('kate', -7, -4, { name: '凯特', color: 0x8a3f38, prazer: true, tall: true, charId: 'kate', pet: true });
      this._rosterNpc('lingna', 7, 1, { name: '玲娜', color: 0x3d6a6a, prazer: true, small: true, charId: 'lingna', pet: true });
      this._rosterNpc('buwen', 1, 6, { name: '布雯', color: 0x9aa04a, prazer: false, charId: 'buwen' });
    } else if (spec.id === 'asaka_office') {
      // 三人一起进的登记大厅：她们站在门口等你谈完。
      this._rosterNpc('kate', -6.5, 8.2, { name: '凯特', color: 0x8a3f38, prazer: true, tall: true, charId: 'kate' });
      this._rosterNpc('lingna', 6.5, 8.6, { name: '玲娜', color: 0x3d6a6a, prazer: true, small: true, charId: 'lingna' });
      this.npcs.push(this._spawnPerson(0.6, -0.6, { name: '办事员', color: 0x55514a, charId: null }));
    } else if (spec.id === 'asaka_temple') {
      this.npcs.push(this._spawnPerson(2.2, -6.4, { name: '祭司', color: 0x6b4f3a, prazer: true, charId: null }));
      this._rosterNpc('kate', -5, 10, { name: '凯特', color: 0x8a3f38, prazer: true, tall: true, charId: 'kate' });
      this._rosterNpc('lingna', 5, 10, { name: '玲娜', color: 0x3d6a6a, prazer: true, small: true, charId: 'lingna' });
    } else if (spec.id === 'asaka_bank') {
      this.npcs.push(this._spawnPerson(0.4, -0.6, { name: '柜员', color: 0x55514a, charId: null }));
      this.npcs.push(this._spawnPerson(0, -13.2, { name: '二里缘雪乃', color: 0x4a5a6a, prazer: true, charId: 'yukino' }));
      this._rosterNpc('kate', -6.5, 12, { name: '凯特', color: 0x8a3f38, prazer: true, tall: true, charId: 'kate' });
      this._rosterNpc('lingna', 6.5, 12, { name: '玲娜', color: 0x3d6a6a, prazer: true, small: true, charId: 'lingna' });
    }
  }

  // ===================== 通用小物件 =====================
  _propMesh(type, p) {
    const scene = this.world.engine.renderer.scene;
    const g = new THREE.Group();
    const col = p.color ? new THREE.Color(p.color) : 0x6a6157;
    const mat = () => new THREE.MeshStandardMaterial({ color: col, roughness: 0.9 });
    const y0 = p.y || 0;
    const box = (w, h, d, x, y, z, color) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), color !== undefined ? new THREE.MeshStandardMaterial({ color, roughness: 0.9 }) : mat());
      m.position.set(x, y, z);
      g.add(m);
      return m;
    };
    switch (type) {
      case 'lamp': {
        box(0.12, 3.1, 0.12, 0, 1.55, 0, 0x2e3136);
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.17, 8, 8), new THREE.MeshBasicMaterial({ color: 0xffd9a0 }));
        bulb.position.set(0, 3.1, 0);
        g.add(bulb);
        // 街区有几十盏灯：只用自发光灯头做视觉，实时点光源只给室内（性能）。
        if (this.mapId !== 'asaka_city') {
          const glow = new THREE.PointLight(0xffc87a, 8, 14, 2);
          glow.position.set(0, 3.0, 0);
          g.add(glow);
        }
        break;
      }
      case 'tree': {
        box(0.28, 2.2, 0.28, 0, 1.1, 0, 0x4a3a2a);
        const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(1.7, 0), new THREE.MeshStandardMaterial({ color: 0x4f6247, roughness: 1 }));
        crown.position.set(0, 3.1, 0);
        crown.scale.set(1, 0.9, 1);
        g.add(crown);
        break;
      }
      case 'bush': {
        const b = new THREE.Mesh(new THREE.IcosahedronGeometry(0.9, 0), new THREE.MeshStandardMaterial({ color: 0x47553f, roughness: 1 }));
        b.position.y = 0.7;
        g.add(b);
        break;
      }
      case 'bench': {
        box(1.8, 0.12, 0.5, 0, 0.48, 0, 0x6b5a44);
        box(1.8, 0.4, 0.12, 0, 0.7, -0.2, 0x6b5a44);
        box(0.12, 0.5, 0.5, -0.75, 0.25, 0, 0x3a3733);
        box(0.12, 0.5, 0.5, 0.75, 0.25, 0, 0x3a3733);
        break;
      }
      case 'stall': {
        box(2.4, 1.0, 1.2, 0, 0.5, 0, 0x6b5a44);
        for (const sx of [-1, 1]) for (const sz of [-0.5, 0.5]) box(0.08, 2.2, 0.08, sx * 1.1, 1.1, sz, 0x4a3a2a);
        break;
      }
      case 'awning': {
        const a = box(2.8, 0.08, 1.6, 0, 2.1, 0, col);
        a.rotation.x = 0.18;
        break;
      }
      case 'signboard': {
        const tex = this._textTexture(p.text || '', { w: 512, h: 128, bg: 'rgba(10,12,16,.9)', color: p.color || '#d8b26a', size: 52 });
        const plane = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 1.05), new THREE.MeshBasicMaterial({ map: tex, transparent: true }));
        plane.position.set(0, p.y || 2.6, 0);
        g.add(plane);
        box(0.12, 2.2, 0.12, -1.8, 1.1, 0, 0x3a3733);
        box(0.12, 2.2, 0.12, 1.8, 1.1, 0, 0x3a3733);
        break;
      }
      case 'rubble': {
        for (let i = 0; i < 4; i++) {
          const s = 0.3 + Math.random() * 0.7;
          box(s, s * 0.6, s, (Math.random() - 0.5) * 1.2, s * 0.3, (Math.random() - 0.5) * 1.2, 0x55504a);
        }
        break;
      }
      case 'crate': {
        box(1.3, 0.9, 1.1, 0, 0.45, 0, 0x7a5f3f);
        box(1.34, 0.08, 1.14, 0, 0.9, 0, 0x5a452f);
        break;
      }
      case 'lantern': {
        box(0.18, 2.4, 0.18, 0, 1.2, 0, 0x4a4038);
        const b = box(0.42, 0.5, 0.42, 0, 2.55, 0, 0xffca7a);
        const l = new THREE.PointLight(0xffb56a, 6, 10, 2);
        l.position.set(0, 2.6, 0);
        g.add(l);
        break;
      }
      case 'statue': {
        box(2.2, 1.0, 2.2, 0, 0.5, 0, 0x5f544a);
        const body = new THREE.Mesh(new THREE.ConeGeometry(0.8, 1.7, 8), new THREE.MeshStandardMaterial({ color: 0x7a6a58, roughness: 0.95 }));
        body.position.y = 1.85;
        g.add(body);
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8), new THREE.MeshStandardMaterial({ color: 0x7a6a58, roughness: 0.95 }));
        head.position.y = 2.95;
        g.add(head);
        break;
      }
      // ---- 室内家具 ----
      case 'chest': {
        box(2.2, 1.1, 1.5, 0, 0.55, 0, 0x6a4a2a);
        box(2.26, 0.16, 1.56, 0, 1.16, 0, 0x8a6438);
        box(0.24, 0.3, 0.1, 0, 0.95, 0.79, 0xc9a45c);
        break;
      }
      case 'desk': {
        box(3.0, 0.12, 1.1, 0, 0.78, 0, 0x5a4632);
        for (const sx of [-1.3, 1.3]) for (const sz of [-0.4, 0.4]) box(0.1, 0.76, 0.1, sx, 0.38, sz, 0x3a2f24);
        break;
      }
      case 'pc': {
        box(0.8, 0.5, 0.12, 0, 0.88, 0, 0x1a1d22);
        const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.38), new THREE.MeshBasicMaterial({ color: 0x6fd8ff }));
        scr.position.set(0, 0.9, 0.07);
        g.add(scr);
        box(0.12, 0.22, 0.1, 0, 0.78, 0, 0x2a2d32);
        break;
      }
      case 'board': {
        box(0.12, 2.0, 2.2, 0, 1.1, 0, 0x2f3a44);
        box(0.16, 2.1, 2.3, 0, 1.1, 0, 0x5a4a32);
        const glow = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.7), new THREE.MeshBasicMaterial({ color: 0x2c6a86, transparent: true, opacity: 0.55 }));
        glow.rotation.y = Math.PI / 2;
        glow.position.set(0.09, 1.1, 0);
        g.add(glow);
        break;
      }
      case 'bed': {
        box(2.2, 0.4, 4.0, 0, 0.3, 0, 0x4a3a2a);
        box(2.1, 0.24, 3.8, 0, 0.56, 0, 0x8f8578);
        box(1.6, 0.16, 0.9, 0, 0.72, -1.3, 0xc8b9a2);
        break;
      }
      case 'sofa': {
        box(5.6, 0.5, 1.8, 0, 0.35, 0, 0x4f5a4a);
        box(5.6, 0.7, 0.4, 0, 0.75, -0.7, 0x44503f);
        break;
      }
      case 'table': {
        box(3.2, 0.1, 1.5, 0, 0.72, 0, 0x6a563e);
        box(0.16, 0.7, 0.16, -1.4, 0.35, 0, 0x3a2f24);
        box(0.16, 0.7, 0.16, 1.4, 0.35, 0, 0x3a2f24);
        break;
      }
      case 'shelf': {
        box(0.8, 2.3, 2.2, 0, 1.15, 0, 0x4a3f32);
        for (let i = 0; i < 3; i++) box(0.82, 0.06, 2.0, 0, 0.5 + i * 0.7, 0, 0x6a5a44);
        break;
      }
      case 'kitchen': {
        box(0.9, 0.85, 4.2, 0, 0.43, 0, 0x555a5f);
        box(0.86, 0.06, 4.1, 0, 0.89, 0, 0x8d939a);
        box(0.6, 0.3, 0.6, 0, 1.05, -1.2, 0x2e3238);
        break;
      }
      case 'rug': {
        const rug = new THREE.Mesh(new THREE.PlaneGeometry(p.w || 10, p.d || 8), new THREE.MeshStandardMaterial({ color: 0x5a3f37, roughness: 1 }));
        rug.rotation.x = -Math.PI / 2;
        rug.position.y = 0.03;
        g.add(rug);
        break;
      }
      case 'painting': {
        box(3.0, 1.8, 0.08, 0, 0, 0, 0x2a2622);
        break;
      }
      case 'counter': {
        box(13.6, 1.05, 1.3, 0, 0.55, 0, 0x5a4632);
        box(14.0, 0.08, 1.5, 0, 1.12, 0, 0x7a5f3f);
        box(14.0, 0.5, 0.08, 0, 0.4, -0.72, 0x4a3a2a);
        break;
      }
      case 'file': {
        box(1.8, 1.9, 1.1, 0, 0.95, 0, 0x55606a);
        for (let i = 0; i < 4; i++) box(1.6, 0.06, 1.14, 0, 0.35 + i * 0.42, 0, 0x8a949e);
        break;
      }
      case 'plant': {
        box(0.7, 0.5, 0.7, 0, 0.25, 0, 0x5a452f);
        const b = new THREE.Mesh(new THREE.IcosahedronGeometry(0.55, 0), new THREE.MeshStandardMaterial({ color: 0x4f6247, roughness: 1 }));
        b.position.y = 0.95;
        g.add(b);
        break;
      }
      case 'altar': {
        box(8.6, 1.1, 2.0, 0, 0.55, 0, 0x4a3f36);
        box(9.0, 0.12, 2.2, 0, 1.16, 0, 0x6a5a48);
        box(1.2, 0.5, 1.2, 0, 1.3, 0, 0xc9a45c);
        break;
      }
      case 'candle': {
        box(0.16, 0.7, 0.16, 0, 0.35, 0, 0xd8cdb8);
        const f = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 6), new THREE.MeshBasicMaterial({ color: 0xffd08a }));
        f.position.y = 0.75;
        g.add(f);
        break;
      }
      case 'brazier': {
        box(0.8, 0.5, 0.8, 0, 0.25, 0, 0x3a3733);
        const fire = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.8, 6), new THREE.MeshBasicMaterial({ color: 0xff9a4a }));
        fire.position.y = 0.9;
        g.add(fire);
        const l = new THREE.PointLight(0xff8a3a, 9, 12, 2);
        l.position.y = 1.0;
        g.add(l);
        break;
      }
      case 'door': {
        box(p.w || 4, p.h || 3, p.d || 0.3, 0, (p.h || 3) / 2, 0, 0x3a2f24);
        box((p.w || 4) * 0.42, (p.h || 3) * 0.38, 0.06, -(p.w || 4) * 0.23, (p.h || 3) * 0.58, 0.18, 0x4a3b2b);
        box((p.w || 4) * 0.42, (p.h || 3) * 0.38, 0.06, (p.w || 4) * 0.23, (p.h || 3) * 0.58, 0.18, 0x4a3b2b);
        box(0.1, 0.32, 0.1, (p.w || 4) * 0.34, (p.h || 3) * 0.48, 0.22, 0xc9a45c);
        break;
      }
      case 'banner': {
        box(p.w || 0.06, p.h || 2.6, p.d || 3.4, 0, 0, 0, 0x6a3a2a);
        break;
      }
      default: {
        box(p.w || 1, p.h || 1, p.d || 1, 0, (p.h || 1) / 2, 0);
      }
    }
    if (type === 'signboard') g.position.set(p.x, 0, p.z);
    else g.position.set(p.x, y0, p.z);
    if (p.rot) g.rotation.y = p.rot;
    return g;
  }

  // ===================== 文本贴图 =====================
  _textTexture(text, opts = {}) {
    const w = opts.w || 512, h = opts.h || 128;
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    if (opts.bg) { ctx.fillStyle = opts.bg; ctx.fillRect(0, 0, w, h); }
    ctx.fillStyle = opts.color || '#d8b26a';
    ctx.font = '700 ' + (opts.size || 52) + 'px ' + FONT;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(text || ''), w / 2, h / 2 + 2);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  _textSprite(text, opts = {}) {
    const tex = this._textTexture(text, { w: 256, h: 64, bg: opts.bg || 'rgba(8,10,14,.72)', color: opts.color || '#ffe0a0', size: opts.size || 38 });
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
    const sp = new THREE.Sprite(mat);
    return sp;
  }

  // ===================== 每帧 =====================
  update(dt) {
    const w = this.world;
    const p = w && w.player;
    if (!w || !p || !p.body) return;
    this._t += dt;
    const px = p.body.position.x, pz = p.body.position.z;
    // ★ 真实门板：开/关是旋转动画，不是瞬移。
    if (this.cityDoors) {
      for (const d of Object.values(this.cityDoors)) {
        if (!d || !d.group) continue;
        const cur = d.group.rotation.y;
        const tgt = d.target || 0;
        if (Math.abs(cur - tgt) > 0.005) d.group.rotation.y = cur + (tgt - cur) * Math.min(1, dt * 7);
      }
    }
    // ★ 房间感知：进门/出门只切 currentRoom，不切地图、不传送。
    const room = this.roomAt(px, pz);
    const roomId = room ? room.id : null;
    if (roomId !== this._lastRoomId) {
      const prev = this._lastRoomId;
      this._lastRoomId = roomId;
      this.currentRoom = roomId;
      try {
        if (this.app && typeof this.app.onFieldRoomEnter === 'function') this.app.onFieldRoomEnter(roomId, prev);
      } catch (e) { console.warn('[Field] room enter failed', e); }
    }
    // 买房后门锁状态可能变化：低频同步，不需要每帧查存档。
    this._doorSyncT = (this._doorSyncT || 0) - dt;
    if (this._doorSyncT <= 0) { this._doorSyncT = 1.5; this.syncCityDoor('asaka_home'); }
    // 选项/对话打开时让世界停住：这是界面，不是“边跑边点”的 HUD。
    if (this._pausedForChoice) return;
    // 平民：靠近就跑，跑远继续游荡；没有武器、也不参与战斗。
    for (const c of this.civilians) {
      const d = Math.hypot(px - c.x, pz - c.z);
      if (d < 8.5) { c.state = 'flee'; c.timer = 4.5; c.heading = Math.atan2(c.x - px, c.z - pz); }
      else if (c.timer > 0 && c.state === 'flee') { c.timer -= dt; if (c.timer <= 0) c.state = 'idle'; }
      if (c.state === 'flee') {
        c.speed = 4.2;
        const nx = c.x + Math.sin(c.heading) * c.speed * dt;
        const nz = c.z + Math.cos(c.heading) * c.speed * dt;
        if (this._walkable(nx, nz)) { c.x = nx; c.z = nz; }
        else c.heading += 1.4;
        c.legs += dt * 15;
      } else {
        c.timer -= dt;
        if (c.timer <= 0) {
          c.timer = 2 + Math.random() * 4;
          c.state = Math.random() < 0.55 ? 'walk' : 'idle';
          c.heading = Math.random() * Math.PI * 2;
          c.speed = 0.9 + Math.random() * 0.5;
        }
        if (c.state === 'walk') {
          const nx = c.x + Math.sin(c.heading) * c.speed * dt;
          const nz = c.z + Math.cos(c.heading) * c.speed * dt;
          if (this._walkable(nx, nz)) { c.x = nx; c.z = nz; }
          else c.heading += 1.2;
          c.legs += dt * 6;
        }
      }
      c.group.position.set(c.x, 0, c.z);
      c.group.rotation.y = c.heading;
      c.body.position.y = 1.0 + Math.sin(c.legs) * 0.03;
      c.head.position.y = 1.62 + Math.sin(c.legs) * 0.03;
    }
    // NPC：看向玩家，轻微呼吸；同伴会跟在身后（被墙挡住时不硬挤）。
    for (const n of this.npcs) {
      const d = Math.hypot(px - n.x, pz - n.z);
      if (n.follow) {
        if (d > 3.6) {
          const sp = Math.min(4.6, (d - 2.2) * 1.6);
          const nx = n.x + (px - n.x) / Math.max(0.01, d) * sp * dt;
          const nz = n.z + (pz - n.z) / Math.max(0.01, d) * sp * dt;
          if (this._walkable(nx, nz)) { n.x = nx; n.z = nz; }
        }
        n.group.position.set(n.x, 0, n.z);
      }
      if (d < 7) {
        const ang = Math.atan2(px - n.x, pz - n.z);
        n.group.rotation.y += (ang - n.group.rotation.y) * Math.min(1, dt * 4);
      }
      if (n.humanoid) n.group.position.y = Math.sin(this._t * 1.4 + n.x) * 0.012;
      else n.body.position.y = 1.02 + Math.sin(this._t * 1.4 + n.x) * 0.012;
    }
    // 接头自动触发：走进市场口范围就通知 GameApp（是否播章节由它判断）。
    if (this.mapId === 'asaka_city' && !this._combat) {
      const md = Math.hypot(px - ASAKA_SITES.meet.x, pz - ASAKA_SITES.meet.z);
      if (md < (ASAKA_SITES.meet.r || 12)) {
        if (!this._meetBeat) { this._meetBeat = true; this.onProximityBeat('meet'); }
      } else if (md > (ASAKA_SITES.meet.r || 12) + 8) {
        this._meetBeat = false;
      }
      // 土地管理部门口：走到门口就通知 GameApp 启动买房章节，不再要求精确点柜台。
      const od = Math.hypot(px - ASAKA_SITES.officeDoor.x, pz - ASAKA_SITES.officeDoor.z);
      if (od < 7) {
        if (!this._officeBeat) { this._officeBeat = true; this.onProximityBeat('office'); }
      } else if (od > 15) {
        this._officeBeat = false;
      }
    }
    // 剧情现场里队友被打死：立即从名册里划掉（不是等退出才生效）。
    this._deadCheckT = (this._deadCheckT || 0) - dt;
    if (this._deadCheckT <= 0) {
      this._deadCheckT = 1.2;
      const dead = (this.world.allies || []).filter(a => a && a.charId && a.alive === false);
      if (dead.length && this.app && typeof this.app._removeDeadAlliesFromRoster === 'function') {
        try { this.app._removeDeadAlliesFromRoster(); } catch (_) {}
      }
    }
    // 交互提示：每 0.12s 算一次最近站点，避免每帧重建 DOM
    this._promptT = (this._promptT || 0) - dt;
    if (this._promptT <= 0) {
      this._promptT = 0.12;
      this._updateNearest(px, pz);
    }
    // 剧情 NPC 也是交互对象（抚摸/交谈）：动态站点
    this._objT = (this._objT || 0) - dt;
    if (this._objT <= 0) { this._objT = 0.25; this.refreshObjectiveDistance(); }
    // 信标呼吸
    if (this._beacon) {
      const { ring, col } = this._beacon.userData || {};
      const s = 1 + Math.sin(this._t * 2.4) * 0.08;
      if (ring) { ring.scale.set(s, s, s); ring.material.opacity = 0.35 + 0.25 * (0.5 + 0.5 * Math.sin(this._t * 3.2)); }
      if (col) col.material.opacity = 0.08 + 0.05 * (0.5 + 0.5 * Math.sin(this._t * 2.2));
    }
  }

  _walkable(x, z) {
    const w = this.world;
    const half = (w.mapSpec.size || 480) / 2 - 2;
    if (x < -half || x > half || z < -half || z > half) return false;
    for (const o of w.obstacles) {
      const hw = (o.body && o.body.halfW) || 0, hd = (o.body && o.body.halfD) || 0;
      if (hw <= 0 || hd <= 0) continue;
      const ox = o.body.position ? o.body.position.x : o.mesh.position.x;
      const oz = o.body.position ? o.body.position.z : o.mesh.position.z;
      if (Math.abs(x - ox) < hw + 0.4 && Math.abs(z - oz) < hd + 0.4) return false;
    }
    return true;
  }

  _updateNearest(px, pz) {
    let best = null, bestD = Infinity, bestEff = Infinity;
    for (const s of this.stations) {
      if (!this.stationAvailable(s)) continue;
      const d = Math.hypot(px - s.x, pz - s.z);
      if (d >= (s.r || 4)) continue;
      // ★ 门/出口优先：站在门口时，交互提示必须是“离开”，不能被柜台/队友抢走。
      const isExit = /(exit|door)$/.test(s.id || '');
      const eff = d - (isExit ? 2.0 : 0);
      if (eff < bestEff) { best = s; bestD = d; bestEff = eff; }
    }
    // 队友：抚摸提示（好感为负时仍靠近，但只给拒绝反应）
    let pet = null;
    const bestIsExit = !!(best && /(exit|door)$/.test(best.id || ''));
    const petAllowed = this.isAtHomeRoom() || this.mapId === 'asaka_home';
    // ★ 只允许在据点的住所里抚摸；街上/土地管理部/银行/神庙里不给提示。
    for (const a of (this.world.allies || [])) {
      if (!petAllowed) break;
      if (!a || !a.alive || !a.charId || !a.body || !a.isAlly || a.isBetrayed) continue;
      if (a.status && typeof a.status.isDowned === 'function' && a.status.isDowned()) continue;
      const d = Math.hypot(px - a.body.position.x, pz - a.body.position.z);
      if (d < 3.2 && d < bestD - 0.4 && !bestIsExit) {
        const aff = this.app && this.app.asakaSave ? (this.app.asakaSave.data.affection[a.charId] || 0) : 0;
        const nm = a.allyName || a.charId;
        pet = {
          id: 'pet_' + a.charId,
          x: a.body.position.x, z: a.body.position.z, r: 3.2,
          label: aff < 0 ? nm + '（不愿靠近）' : '抚摸 ' + nm,
          icon: '✋', action: 'field.pet', charId: a.charId,
        };
        best = pet; bestD = d;
      }
    }
    this.nearestStation = best;
    const ch = document.getElementById('crosshair');
    if (ch) ch.classList.toggle('pet', !!(best && best.action === 'field.pet'));
    this._showPrompt(best);
  }

  _showPrompt(s) {
    if (!this.elPrompt) return;
    const sig = s ? (s.id + '|' + s.label) : '';
    if (sig === this._promptSig) return;
    this._promptSig = sig;
    if (!s) { this.elPrompt.classList.remove('on'); return; }
    this.elPrompt.querySelector('.fp-ico').textContent = s.icon || '◈';
    this.elPrompt.querySelector('.fp-label').textContent = s.label || '互动';
    this.elPrompt.classList.add('on');
  }

  // ===================== 互动 =====================
  // ★ 抚摸 = 即时反应：她停下、转向你、头顶冒出这一句，而不是打开一个文字面板。
  //   队伍状态/装备/好感面板只从据点的战术板进入（home.crew）。
  petCompanion(charId) {
    const w = this.world;
    if (!w || !charId) return false;
    // ★ 抚摸是据点住所里的私密互动，不在街上/办事大厅里开放。
    if (!this.isAtHomeRoom() && this.mapId !== 'asaka_home') {
      if (w._hint) w._hint('这里不方便。回住所再靠近她。', 'y');
      return false;
    }
    const ally = (w.allies || []).find(a => a && a.charId === charId && a.alive && a.body);
    if (!ally) return false;
    if (ally.isBetrayed || w._betrayedByPlayer) {
      this._speakCompanionLine('别过来。', charId);
      return true;
    }
    const now = performance.now();
    if (now - (ally._lastPetAt || 0) < 2200) return true; // 防连点刷台词
    ally._lastPetAt = now;
    const aff = this.app && this.app.asakaSave ? (this.app.asakaSave.data.affection[charId] || 0) : 0;
    const p = w.player;
    if (p && p.body) {
      ally.angle = Math.atan2(p.body.position.z - ally.body.position.z, p.body.position.x - ally.body.position.x);
    }
    if (aff < 0) {
      this._speakCompanionLine('……别碰我。', charId);
      ally._petReactT = 0;
      return true;
    }
    const parts = ['head', 'ear', 'tail', 'hand'];
    const part = parts[Math.floor(Math.random() * parts.length)];
    ally._petReactT = 1.35;
    this._speakCompanionLine(petLine(charId, part, aff), charId);
    return true;
  }

  // 直接播语音：不做头顶气泡、不弹文字面板。
  _speakCompanionLine(text, charId) {
    if (!text) return;
    const clean = String(text).replace(/（[^）]*）/g, '').replace(/\([^)]*\)/g, '').trim();
    if (!clean) return;
    try {
      if (this.app && typeof this.app.speak === 'function') {
        this.app.speak(clean, {
          lang: 'zh-CN',
          rate: 0.95,
          pitch: charId === 'lingna' ? 1.18 : (charId === 'kate' ? 0.92 : 1.0),
          volume: 0.9,
          npcId: charId || 'companion',
        });
        return;
      }
      if (typeof window === 'undefined' || !window.speechSynthesis || typeof SpeechSynthesisUtterance === 'undefined') return;
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(clean);
      u.lang = 'zh-CN';
      u.rate = 0.95;
      u.pitch = charId === 'lingna' ? 1.18 : (charId === 'kate' ? 0.92 : 1.0);
      u.volume = 0.9;
      window.speechSynthesis.speak(u);
    } catch (_) {}
  }

  // 3D 世界里的头顶气泡：不抢 HUD、不暂停世界，说完自己消失。
  _bark3d(ent, text) {
    if (!ent || !ent.mesh || !text) return;
    const tex = this._barkTexture(text);
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false, toneMapped: false });
    const sp = new THREE.Sprite(mat);
    sp.position.set(0, 2.85, 0);
    sp.scale.set(4.4, 1.1, 1);
    sp.renderOrder = 999;
    ent.mesh.add(sp);
    setTimeout(() => {
      try { ent.mesh && ent.mesh.remove(sp); } catch (_) {}
      try { mat.dispose(); } catch (_) {}
      try { tex.dispose(); } catch (_) {}
    }, 3200);
  }

  _barkTexture(text) {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 128;
    const g = c.getContext('2d');
    g.clearRect(0, 0, 512, 128);
    // 圆角深色底，保证在浅色室内/户外都读得清
    const r = 18;
    g.fillStyle = 'rgba(8,10,14,.86)';
    g.strokeStyle = 'rgba(216,170,80,.55)';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(10 + r, 8); g.lineTo(502 - r, 8); g.quadraticCurveTo(502, 8, 502, 8 + r);
    g.lineTo(502, 120 - r); g.quadraticCurveTo(502, 120, 502 - r, 120);
    g.lineTo(10 + r, 120); g.quadraticCurveTo(10, 120, 10, 120 - r);
    g.lineTo(10, 8 + r); g.quadraticCurveTo(10, 8, 10 + r, 8);
    g.closePath(); g.fill(); g.stroke();
    // 自动换行：中文按字宽，最多两行
    g.fillStyle = '#f2e6cf';
    g.font = '700 34px ' + FONT;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const max = 15;
    const lines = [];
    let cur = '';
    for (const ch of String(text)) {
      cur += ch;
      if (cur.length >= max) { lines.push(cur); cur = ''; }
    }
    if (cur) lines.push(cur);
    const shown = lines.slice(0, 2);
    const lh = 40;
    const y0 = 64 - (shown.length - 1) * lh / 2;
    shown.forEach((line, i) => g.fillText(line, 256, y0 + i * lh));
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  // 由 GameWorld._interactNearest 调用；返回 true 表示已消费这次交互。
  interactStation(st) {
    const s = st || this.nearestStation;
    if (!s) return false;
    if (!s.action) {
      if (this.world && this.world._hint) this.world._hint(s.label || '现在还不能这样做', 'y');
      return true;
    }
    try {
      if (this.app && typeof this.app.fieldAction === 'function') this.app.fieldAction(s.action, s);
    } catch (e) { console.warn('[Field] action failed', s.action, e); }
    return true;
  }

  // 剧情 NPC 自动触发：由 Field 检测位置，GameApp 决定是否播放。
  onProximityBeat(key) {
    const app = this.app;
    if (!app || typeof app.onFieldBeat !== 'function') return;
    try { app.onFieldBeat(key); } catch (e) { console.warn('[Field] beat failed', e); }
  }

  // 通用对话/选项框；options: [{label, hint, close, run}]
  showChoice(opts = {}) {
    if (!this.elChoice) return;
    this._pausedForChoice = false;
    if (this.world && this.world.running && !this.world.paused && !this.world._storyPlaying) {
      try { this.world.pause(); this._pausedForChoice = true; } catch (_) {}
    }
    const card = this.elChoice.querySelector('.fc-card');
    card.querySelector('h3').textContent = opts.title || '';
    card.querySelector('p').textContent = opts.text || '';
    card.querySelector('p').style.display = opts.text ? 'block' : 'none';
    const box = card.querySelector('.fc-opts');
    box.innerHTML = '';
    const list = (opts.options || []).slice();
    if (!opts.hideClose) list.push({ label: opts.closeLabel || '离开', close: true });
    for (const o of list) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'fc-opt' + (o.close ? ' close' : '');
      btn.innerHTML = esc(o.label || '') + (o.hint ? '<small>' + esc(o.hint) + '</small>' : '');
      btn.disabled = !!o.disabled;
      btn.addEventListener('click', () => {
        if (o.close) { this.closeChoice(); return; }
        if (o.disabled) return;
        this.closeChoice();
        try { if (typeof o.run === 'function') o.run(); } catch (e) { console.warn('[Field] choice failed', e); }
      });
      box.appendChild(btn);
    }
    const foot = card.querySelector('.fc-foot');
    foot.innerHTML = '';
    this.elChoice.classList.add('on');
    if (document.pointerLockElement) { try { document.exitPointerLock(); } catch (_) {} }
  }

  closeChoice() {
    if (this.elChoice) this.elChoice.classList.remove('on');
    const w = this.world;
    if (this._pausedForChoice && w) {
      this._pausedForChoice = false;
      try { w.resume(); } catch (_) {}
    }
    if (w && w.player && w.player.alive && w.running && !w.paused && !(this.app.story && this.app.story.isPlaying && this.app.story.isPlaying())) {
      try { if (!this.app.platform || this.app.platform !== 'mobile') w.engine.input.requestPointerLock && w.engine.input.requestPointerLock(); } catch (_) {}
    }
  }

  // 给 GameApp 用：根据当前目标刷新距离文字 + 方向箭头
  refreshObjectiveDistance() {
    if (!this._objective || !this.elObjective) return;
    const p = this.world && this.world.player;
    if (!p || !p.body) return;
    const dx = this._objective.x - p.body.position.x;
    const dz = this._objective.z - p.body.position.z;
    const d = Math.round(Math.hypot(dx, dz));
    const el = this.elObjective.querySelector('.fo-d');
    if (el) {
      const detail = this._objective.detail ? this._objective.detail + ' · ' : '';
      el.textContent = detail + '距离约 ' + d + ' m · 点「引路」自动前往';
    }
    // ★ 方向箭头：以相机朝向为基准，把“目标在世界里的方位”转成屏幕上的旋转角。
    if (this.elArrow) {
      const ctl = this.world && this.world.engine && this.world.engine.cameraCtl;
      const camYaw = ctl && Number.isFinite(ctl.yaw) ? ctl.yaw : (p.angle || 0);
      let rel = Math.atan2(dx, -dz) - camYaw;
      while (rel > Math.PI) rel -= Math.PI * 2;
      while (rel < -Math.PI) rel += Math.PI * 2;
      this.elArrow.style.transform = 'rotate(' + (rel - Math.PI / 2) + 'rad)';
      this.elArrow.style.opacity = d < 4 ? '0.35' : '1';
    }
  }
}

/* ============================================================
   2. 对外工具
   ============================================================ */
export function isFieldMap(mapId) {
  return mapId === 'asaka_city' || !!INTERIORS[mapId];
}

export function fieldSpawn(mapId) {
  if (INTERIORS[mapId]) return Object.assign({}, INTERIORS[mapId].spawn);
  return Object.assign({}, ASAKA_SITES.spawn);
}
