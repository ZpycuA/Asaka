/* ============================================================
   LaiAsaka · 主模式世界坐标表（唯一真相源）
   ------------------------------------------------------------
   城北街区里所有“剧情地点 / 交互门 / 出战插入区”的坐标只写在这里：
     · content.js 的任务 waypoint 引用这里的 key，不再手写一份坐标；
     · field.js 用它摆放 NPC、门、目标信标；
     · 出战规划板用它给出可插入区域。
   坐标为米：x 向东，z 向南（z 越小越靠北），地图中心 (0,0)。
   ============================================================ */

export const ASAKA_SITES = {
  // 玩家新档出生：城南检查线外的旧公路
  spawn: { x: 0, z: 206, angle: 0, label: '城南旧公路' },

  // 与凯特、玲娜接头：旧公路检查线旁的市集口
  meet: { x: -46, z: 126, r: 13, label: '旧公路检查线 · 市集口' },

  // Asaka 土地管理部：东城区一栋掉漆的三层楼，门朝南。
  // ★ 坐标贴着 CITY_ROOMS 的实际门洞（z=35），不是在建筑外七米的“任务点”。
  officeDoor: { x: 54, z: 36.5, r: 6, label: 'Asaka 土地管理部' },
  officeSpawn: { x: 0, z: 7.5, angle: 0, label: '土地管理部 · 门厅' },

  // 城北那间偏僻的旧仓库住所，门朝南（实际门洞 z=-93）
  homeDoor: { x: -72, z: -92, r: 6, label: '住所大门' },
  homeSpawn: { x: 0, z: 14.5, angle: 0, label: '住所 · 大厅' },

  // 神庙：西城区一座矮而宽的旧庙，门朝东（实际门洞 x=-137）
  templeDoor: { x: -135.5, z: -20, r: 6, label: 'Asaka 神庙' },
  templeSpawn: { x: 0, z: 13, angle: 0, label: '神庙 · 前厅' },

  // 大陆银行城北支行：东城区一栋太新的玻璃楼，门朝南（实际门洞 z=30.3）
  bankDoor: { x: 172, z: 31.5, r: 6, label: '大陆银行 · 城北支行' },
  bankSpawn: { x: 0, z: 13, angle: 0, label: '大陆银行 · 大厅' },

  // 城东废车场：两条高架之间的旧修车棚，门朝南
  buwenYard: { x: 69, z: -14, r: 5.5, label: '城东废车场' },

  // 城南检查线的旧告示牌：去陲延镇前会在这里停一次
  kronaRoad: { x: 0, z: 218, r: 4.5, label: '城南检查线 · 告示牌' },

  // 出战插入区：从住所大门出去后，队伍能选择的进城方向
  deployZones: [
    { id: 'south_gate', label: '城南旧检查线', x: 0, z: 198, r: 14 },
    { id: 'east_underpass', label: '东区高架下', x: 148, z: 96, r: 12 },
    { id: 'west_alley', label: '西区排水巷', x: -122, z: -2, r: 11 },
  ],

  // ★ 区域控制：大世界不是一整块“进图就全图仇恨”，而是有控制区与敌对领地。
  //   rect: {x,z,w,d}；safe:true 的区域内，敌方 AI 不会跨进来追击。
  //   hostile:true 的区域才是物资箱 / Assee 容器 / 敌情所在，安全区与住宅旁不刷。
  deployRegions: [
    { id: 'home_safe', label: '住所周边 · 控制区', x: -72, z: -100, w: 56, d: 52, owner: 'player', safe: true, color: '#5fd4ff' },
    { id: 'south_safe', label: '城南检查线 · 控制区', x: 0, z: 198, w: 260, d: 84, owner: 'player', safe: true, color: '#5fd4ff' },
    { id: 'temple_safe', label: '西庙区 · 神庙中立', x: -150, z: -20, w: 160, d: 120, owner: 'neutral', safe: true, color: '#c9a45c' },
    { id: 'east_safe', label: '东区高架下 · 中立', x: 150, z: 100, w: 150, d: 130, owner: 'neutral', safe: true, color: '#c9a45c' },
    { id: 'market_neutral', label: '旧货市场 · 中立', x: -30, z: 130, w: 200, d: 64, owner: 'neutral', safe: false, color: '#d8c98a' },
    { id: 'north_nipsel', label: '城北工业区 · Nipsel 控制', x: 120, z: -130, w: 280, d: 220, owner: 'nipsel', hostile: true, color: '#ff6a6a' },
    { id: 'checkpoint_nipsel', label: '旧检查站 · Nipsel 控制', x: -90, z: -150, w: 120, d: 90, owner: 'nipsel', hostile: true, color: '#ff6a6a' },
    // ★ 两个可占领点各自的局部控制区：占领一个只把附近变安全，不会一口吞掉整个北区。
    { id: 'relay_nipsel', label: '中继塔 · Nipsel 哨点', x: 8, z: -150, w: 46, d: 46, owner: 'nipsel', hostile: true, color: '#ff8a6a' },
    { id: 'depot_nipsel', label: '北区仓库 · Nipsel 哨点', x: 96, z: -96, w: 52, d: 52, owner: 'nipsel', hostile: true, color: '#ff8a6a' },
  ],

  // 城北战区（出战）的三个可争夺点位；出战规划板与任务共用
  deployObjectives: [
    { id: 'relay', label: '中继塔', x: 8, z: -150, kind: 'objective' },
    { id: 'depot', label: '北区仓库', x: 96, z: -96, kind: 'objective' },
    { id: 'checkpoint', label: '旧检查站', x: -84, z: -142, kind: 'objective' },
  ],

  // ★ 据点占领：三个可争夺控制点。清空半径内守军后站住 hold 秒，
  //   控制点归玩家，所属区域变安全区，存档 outposts[id]='player'。
  outposts: [
    { id: 'relay', label: '中继塔', region: 'relay_nipsel', x: 8, z: -150, radius: 11, hold: 6.0, reward: 900 },
    { id: 'depot', label: '北区仓库', region: 'depot_nipsel', x: 96, z: -96, radius: 12, hold: 6.5, reward: 1200 },
    { id: 'checkpoint', label: '旧检查站', region: 'checkpoint_nipsel', x: -84, z: -142, radius: 11, hold: 7.0, reward: 1500 },
  ],
};

// 按 key 取地点；取不到时返回 null，调用方不要用默认坐标硬补。
export function site(key){
  return ASAKA_SITES[key] || null;
}

// 任务点：优先 site，其次手写 {x,z}
export function waypointOf(source){
  if (!source) return null;
  if (typeof source === 'string') return site(source);
  if (source.site) return site(source.site) || null;
  if (typeof source.x === 'number' && typeof source.z === 'number') return source;
  return null;
}
