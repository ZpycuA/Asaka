/* ============================================================
   Asaka · 剧情摆位数据（staging）
   ------------------------------------------------------------
   目的：把“这一章谁站哪、镜头从哪看、说话时怎么动”从
   game.js 的 if (chapterId === ...) 里搬出来。

   当前已迁 18 章：银行两章、工厂简报、第一夜、接头、废车场、陲延镇两章、
   凯特/玲娜/布雯/黑奈契个人线。其余章节仍走 game.js 的兼容分支。
   ============================================================ */

export const STAGING = {
  'asaka.meet': {
    space: 'city',
    location: 'asaka_city',
    floor: 'ground',
    player: { x: -46, z: 136, yaw: 0 },
    actors: [
      { id: 'kate', name: '凯特', x: -48.5, z: 132.5, color: 0x8a3f38, prazer: true, tall: true, angle: 0.5 },
      { id: 'lingna', name: '玲娜', x: -43.0, z: 132.0, color: 0x3d6a6a, prazer: true, small: true, angle: -0.5 },
    ],
    camera: { pitch: -0.03, push: 0.24, breathe: true },
    shots: [
      { type: 'wide', from: 'player', lookAt: 'kate', duration: 2.2 },
      { type: 'two', from: 'player', lookAt: 'lingna', duration: 2.4 },
    ],
  },
  'asaka.buwen': {
    space: 'city',
    location: 'asaka_city',
    floor: 'ground',
    player: { x: 69, z: -6.5, yaw: 0 },
    actors: [
      { id: 'buwen', name: '布雯', x: 66, z: -10, color: 0x9aa04a, prazer: false, angle: 0.4 },
    ],
    camera: { pitch: -0.03, push: 0.28, breathe: true },
    shots: [
      { type: 'wide', from: 'player', lookAt: 'buwen', duration: 2.4 },
      { type: 'close', from: 'buwen', lookAt: 'buwen', duration: 2.6 },
    ],
  },
  'asaka.krona': {
    space: 'city',
    location: 'asaka_city',
    floor: 'ground',
    player: { x: 0, z: 210, yaw: Math.PI },
    actors: [
      { id: 'krona', name: '黑奈契', x: 2.0, z: 214.5, color: 0x6a4a6a, prazer: true, tall: true, angle: Math.PI },
    ],
    camera: { pitch: -0.03, push: 0.30, breathe: true },
    shots: [
      { type: 'wide', from: 'player', lookAt: 'krona', duration: 2.4 },
      { type: 'close', from: 'krona', lookAt: 'krona', duration: 2.6 },
    ],
  },
  'asaka.first_deployment': {
    location: 'asaka_home',
    floor: 'ground',
    player: { x: 0, z: 6.4, yaw: 0 },
    actors: [
      { id: 'kate', name: '凯特', x: -1.6, z: 3.0, color: 0x8a3f38, prazer: true, tall: true, angle: 0.4 },
      { id: 'lingna', name: '玲娜', x: 2.0, z: 2.4, color: 0x3d6a6a, prazer: true, small: true, angle: -0.4 },
    ],
    camera: { pitch: -0.03, push: 0.24, breathe: true },
    shots: [
      { type: 'wide', from: 'player', lookAt: 'lingna', duration: 2.2 },
      { type: 'two', from: 'player', lookAt: 'kate', duration: 2.4 },
    ],
  },
  'asaka.after_first': {
    location: 'asaka_home',
    floor: 'ground',
    player: { x: 0, z: 6.6, yaw: 0 },
    actors: [
      { id: 'kate', name: '凯特', x: -1.8, z: 3.4, color: 0x8a3f38, prazer: true, tall: true, angle: 0.5 },
      { id: 'lingna', name: '玲娜', x: 1.8, z: 2.8, color: 0x3d6a6a, prazer: true, small: true, angle: -0.5 },
    ],
    camera: { pitch: -0.03, push: 0.26, breathe: true },
    shots: [
      { type: 'wide', from: 'player', lookAt: 'kate', duration: 2.2 },
      { type: 'two', from: 'player', lookAt: 'lingna', duration: 2.4 },
    ],
  },
  'asaka.factory_after': {
    location: 'asaka_home',
    floor: 'ground',
    player: { x: 0, z: 6.4, yaw: 0 },
    actors: [
      { id: 'kate', name: '凯特', x: -1.6, z: 3.0, color: 0x8a3f38, prazer: true, tall: true, angle: 0.4 },
      { id: 'lingna', name: '玲娜', x: 2.0, z: 2.6, color: 0x3d6a6a, prazer: true, small: true, angle: -0.4 },
    ],
    camera: { pitch: -0.04, push: 0.30, breathe: true },
    shots: [
      { type: 'close', from: 'lingna', lookAt: 'lingna', duration: 2.8 },
      { type: 'two', from: 'player', lookAt: 'kate', duration: 2.4 },
    ],
  },
  'asaka.before_sandcity': {
    location: 'asaka_home',
    floor: 'ground',
    player: { x: 0, z: 6.2, yaw: 0 },
    actors: [
      { id: 'kate', name: '凯特', x: -1.8, z: 2.8, color: 0x8a3f38, prazer: true, tall: true, angle: 0.4 },
      { id: 'lingna', name: '玲娜', x: 2.2, z: 2.6, color: 0x3d6a6a, prazer: true, small: true, angle: -0.4 },
    ],
    camera: { pitch: -0.04, push: 0.34, breathe: true },
    shots: [
      { type: 'wide', from: 'player', lookAt: 'lingna', duration: 2.4 },
      { type: 'two', from: 'player', lookAt: 'kate', duration: 2.4 },
    ],
  },
  'asaka.krona_route': {
    space: 'city',
    location: 'asaka_city',
    floor: 'ground',
    player: { x: 0, z: 210, yaw: Math.PI },
    actors: [
      { id: 'krona', name: '黑奈契', x: 2.0, z: 214.5, color: 0x6a4a6a, prazer: true, tall: true, angle: Math.PI },
    ],
    camera: { pitch: -0.04, push: 0.38, breathe: true },
    shots: [
      { type: 'close', from: 'krona', lookAt: 'krona', duration: 3.0 },
      { type: 'two', from: 'player', lookAt: 'krona', duration: 2.4 },
    ],
  },
  'asaka.kate_route': {
    location: 'asaka_home',
    floor: 'ground',
    player: { x: 0, z: 5.2, yaw: 0 },
    actors: [
      { id: 'kate', name: '凯特', x: -1.5, z: 1.8, color: 0x8a3f38, prazer: true, tall: true, angle: 0.5 },
    ],
    camera: { pitch: -0.04, push: 0.36, breathe: true },
    shots: [
      { type: 'close', from: 'kate', lookAt: 'kate', duration: 3.0 },
      { type: 'two', from: 'player', lookAt: 'kate', duration: 2.4 },
    ],
  },
  'asaka.lingna_route': {
    location: 'asaka_home',
    floor: 'ground',
    player: { x: 0, z: 5.2, yaw: 0 },
    actors: [
      { id: 'lingna', name: '玲娜', x: 1.5, z: 1.8, color: 0x3d6a6a, prazer: true, small: true, angle: -0.5 },
    ],
    camera: { pitch: -0.04, push: 0.36, breathe: true },
    shots: [
      { type: 'close', from: 'lingna', lookAt: 'lingna', duration: 3.0 },
      { type: 'two', from: 'player', lookAt: 'lingna', duration: 2.4 },
    ],
  },
  'asaka.buwen_route': {
    location: 'asaka_home',
    floor: 'ground',
    player: { x: 0, z: 5.2, yaw: 0 },
    actors: [
      { id: 'buwen', name: '布雯', x: 0.8, z: 1.8, color: 0x9aa04a, prazer: false, angle: -0.3 },
    ],
    camera: { pitch: -0.04, push: 0.36, breathe: true },
    shots: [
      { type: 'close', from: 'buwen', lookAt: 'buwen', duration: 3.0 },
      { type: 'two', from: 'player', lookAt: 'buwen', duration: 2.4 },
    ],
  },
  'asaka.monologue': {
    space: 'city',
    location: 'asaka_city',
    floor: 'ground',
    player: { x: 0, z: 206, yaw: 0 },
    actors: [],
    camera: { pitch: -0.02, push: 0.18, breathe: true },
    shots: [
      { type: 'wide', from: 'player', lookAt: 'room', duration: 2.4 },
      { type: 'two', from: 'player', lookAt: 'player', duration: 2.4 },
    ],
  },
  'asaka.purchase': {
    location: 'asaka_office',
    floor: 'ground',
    player: { x: 0, z: 7.0, yaw: 0 },
    actors: [
      { id: 'clerk', name: '办事员', x: 0, z: 2.0, color: 0x55514a, angle: Math.PI },
    ],
    camera: { pitch: -0.03, push: 0.24, breathe: true },
    shots: [
      { type: 'wide', from: 'player', lookAt: 'clerk', duration: 2.2 },
      { type: 'close', from: 'clerk', lookAt: 'clerk', duration: 2.6 },
    ],
  },
  'asaka.bank_ledger': {
    location: 'asaka_bank',
    floor: 'ground',
    player: { x: 3.4, z: -1.8, yaw: 0 },
    actors: [],
    camera: { pitch: -0.03, push: 0.22, breathe: true },
    shots: [
      { type: 'wide', from: 'player', lookAt: 'room', duration: 2.2 },
      { type: 'close', from: 'player', lookAt: 'room', duration: 2.6 },
    ],
  },
  'asaka.bank': {
    location: 'asaka_bank',
    floor: 'upper',
    player: { x: -2.2, z: -3.6, yaw: 1.0 },
    actor: {
      id: 'yukino', name: '二里缘雪乃',
      x: 2.0, z: -6.2, color: 0x4a5a6a, prazer: true, angle: Math.PI,
    },
    camera: { pitch: -0.04, push: 0.34, breathe: true },
    shots: [
      { type: 'wide', from: 'player', lookAt: 'yukino', duration: 2.4 },
      { type: 'close', from: 'yukino', lookAt: 'yukino', duration: 2.8 },
      { type: 'two', from: 'player', lookAt: 'yukino', duration: 2.2 },
    ],
  },
  'asaka.yukino_route': {
    location: 'asaka_bank',
    floor: 'upper',
    player: { x: -2.2, z: -3.6, yaw: 1.0 },
    actor: {
      id: 'yukino', name: '二里缘雪乃',
      x: 2.0, z: -6.2, color: 0x4a5a6a, prazer: true, angle: Math.PI,
    },
    camera: { pitch: -0.04, push: 0.42, breathe: true },
    shots: [
      { type: 'close', from: 'yukino', lookAt: 'yukino', duration: 3.0 },
      { type: 'two', from: 'player', lookAt: 'yukino', duration: 2.4 },
    ],
  },
  'asaka.factory_brief': {
    location: 'asaka_home',
    floor: 'ground',
    player: { x: 0, z: 7.0, yaw: 0 },
    actors: [
      { id: 'kate', name: '凯特', x: -1.2, z: 3.6, color: 0x8a3f38, prazer: true, tall: true, angle: 0.4 },
      { id: 'lingna', name: '玲娜', x: 4.2, z: 4.0, color: 0x3d6a6a, prazer: true, small: true, angle: -0.5 },
    ],
    camera: { pitch: -0.03, push: 0.26, breathe: true },
    shots: [
      { type: 'wide', from: 'player', lookAt: 'table', duration: 2.2 },
      { type: 'two', from: 'player', lookAt: 'kate', duration: 2.4 },
      { type: 'close', from: 'lingna', lookAt: 'lingna', duration: 2.4 },
    ],
  },
  'asaka.firstnight': {
    location: 'asaka_home',
    floor: 'ground',
    player: { x: 0, z: 4.8, yaw: 0 },
    actors: [
      { id: 'kate', name: '凯特', x: -2.4, z: 1.4, color: 0x8a3f38, prazer: true, tall: true, angle: 0.6 },
      { id: 'lingna', name: '玲娜', x: 2.4, z: 1.8, color: 0x3d6a6a, prazer: true, small: true, angle: -0.6 },
    ],
    camera: { pitch: -0.04, push: 0.20, breathe: true },
    shots: [
      { type: 'wide', from: 'player', lookAt: 'room', duration: 2.4 },
      { type: 'two', from: 'player', lookAt: 'kate', duration: 2.2 },
    ],
  },
};

export function getStaging(chapterId) {
  return STAGING[chapterId] || null;
}
