# Phase 1 实施记录 · NF-17C 垂直切片

> 日期：2026-12-05
> 范围：15 分钟工厂切片的第一版可玩骨架
> 目标：从出击、断电/破门、Boss、取货运单到撤离，形成一条完整的可玩闭环。
> 未做：美术资产、配音、音乐、手工关卡美术、真机验证。

---

## 1. 这轮做了什么

### 1.1 切片地图 `maps/factory_slice.json`

- 只服务主模式剧情 raid，**不改 Straight 的 `factory.json`**。
- 玩家出生：南门 `(0, 80)`，面朝厂房。
- 厂房：沿用原工厂的 64×46m 主体，但重排了敌人、容器与目标：
  - 前门 4.4m 缺口 + 可破坏门；
  - 办公室隔断（中间 16m 口）+ 办公桌 + 保险柜；
  - 变电站围栏 + 变压器。
- 敌人 7 个：庭院 3、厂房 2、变电站 1、办公室 Boss 1。
- 撤离点 1 个：南门 `(0, 82)`，**取到货运单前锁定**。
- `raid` 段是数据源：目标坐标/半径、门、过场镜头、时长。

### 1.2 `src/asaka/raid.js` · RaidDirector

只服务 `factory_slice`，没有 `raid` 配置就不启动。

**目标阶段**

| 阶段 | 目标 | 交互 |
|---|---|---|
| `power` | 变电站 `(-45,35)` | Tab 切断电源（2.8s）；之后破门不触发警报 |
| `breach` | 厂房大门 `(0,5)` | Tab 破门（3.2s）；正门/沉默路线触发警报 |
| `entry` | 东侧缺口 `(32,-18)` | 走进厂房即进入 boss 阶段（排水路线） |
| `boss` | 办公室 `(0,-16)` | 击毙谢廖沙顿 |
| `intel` | 保险柜 `(4,-17)` | Tab 取走货运单（2.2s） |
| `extract` | 南门 `(0,82)` | 进入撤离区，等待撤离计时 |

**路线**

- `factory_route === 'cut'`：`power → breach → boss → intel → extract`；破门无警报。
- `factory_route === 'front'`：`breach → boss → intel → extract`；破门触发 2 名增援。
- `factory_route === 'drain'`：`entry → boss → intel → extract`；东侧缺口进入，不破门。
- `silent`（简报超时）：按正门处理，但默认会触发警报。

**HUD**

- 左上角 `#raid-objective`：阶段标题 + 一句话说明 + 距离。
- 底部 `#raid-prompt`：靠近可交互目标时显示 `Tab / 互动 · …`。
- 小地图/POI：当前目标用金色菱形标记。
- 开场过场时 `#hud` 淡出，过场结束恢复。

**门体**

- 在 `(0,5)` 生成 4.4×0.6×3.2m 的实体门，加入 `world.obstacles` 与物理。
- 破门后移除 mesh/body，生成短时烟幕与火花，镜头轻震。
- 不依赖 `factory.json` 里的旧碰撞。

**撤离锁定**

- 进入 raid 时把所有撤离点 `locked = true`。
- `_updateExtracts` 跳过 locked。
- 取到货运单后 `locked = false`，HUD/日志提示南门。

### 1.3 开场 3 镜头过场

- 数据在 `factory_slice.json` 的 `raid.cinema`：
  1. 远景：城西北 / NF-17C；
  2. 侧后景：三个人 / 一条退路；
  3. 大门方向：按计划走。
- 7.6 秒，镜头位置/朝向插值，黑边 + 字幕。
- `Space` / `Tab` 跳过；DOM 按钮兜底。
- 过场期间 `world.update` 只跑相机与 mesh 同步，不推进战斗时间、不接受移动输入。

### 1.4 入口

- 正常流程：`factory_lead` → 回据点 → 终端/大门「按计划出击 · NF-17C」→ `startAsakaRaid('factory')` → `factory_slice`。
- 成功：写 `factory_done`，接 `asaka.factory_after`（画册）。
- 快速测试：`http://127.0.0.1:8080/?dev=1` → DEV 控制台 → `raid`。
  - `raid` 命令只在有主模式存档时可用；会直接进入切片。

---

## 2. 怎么验证（手动）

### 2.1 正常路线（正门）

1. 读一个 `factory_lead && !factory_done` 的档。
2. 回据点，终端/大门选择「按计划出击 · NF-17C」。
3. 看开场 3 镜头；按 Space 跳过。
4. 目标 HUD 应显示「破开厂房大门」，距离约 75m。
5. 走到大门，靠近后出现 `Tab / 互动 · 破门`；按 Tab，等待 3.2s。
6. 门消失，烟幕/火花；如果路线是 front/silent，应出现 2 名增援与警报。
7. 进厂房，目标变「找到谢廖沙顿」；到办公室击毙 Boss。
8. Boss 死后目标变「取走货运单」；到保险柜按 Tab。
9. 目标变「从南门撤离」；回南门进入撤离区，等待计时。
10. 结算成功；回据点触发 `asaka.factory_after` 画册剧情。

### 2.2 断电路线

1. 简报选「先断电源和通讯」。
2. 进 raid 后目标应是「切断变电站电源」，距离约 70m。
3. 到变电站围栏外按 Tab；2.8s 后提示断电，目标变「破开厂房大门」。
4. 破门时不应出现警报增援。

### 2.3 排水路线

1. 简报选「走排水渠」。
2. 进 raid 后目标应是「从东侧缺口进入」，标记在厂房东墙 `(32,-18)`。
3. 走到缺口、进入厂房（x<30,|z|<20）后，目标变「找到谢廖沙顿」。
4. 前门应仍是关闭的；不要从正门进。

### 2.4 边界

- 取货运单前，南门撤离点不应计时。
- 取货运单后，南门应开始计时；如果先杀 Boss 不取货运单，仍不能撤离。
- 开场过场跳过，不应把玩家卡在相机/输入锁里。
- 退出 raid 回据点，左上角 `#raid-objective` 和底部提示应消失。

---

## 3. 已知问题 / 未验证

- **未实机**：所有逻辑只经过语法检查 + 3 条 `RaidDirector` 单元测试；相机/门体/敌人布置没有浏览器验证。
- **关卡是灰盒**：门、变压器、办公室都是 AABB/箱子；没有美术资产。
- **过场是 3 个机位**：没有角色走位、表情、口型、音乐；只是“不是定格的定格”。
- **Boss 没有专属战斗场**：谢廖沙顿在办公室，可能被引到厂房/庭院；Boss AI 仍走通用状态机。
- **增援是通用兵**：警报只刷 2 名 `nipsel_assault`，没有脚本化冲锋/破门。
- **撤离点在南门出生点旁**：取货后要原路返回；如果觉得太长，下一轮可加东侧撤离点。
- **没有检查点**：死亡 = 失败，从头再来；切片阶段可接受，但 15 分钟一局会疼。
- **剧情队友保护**：切片 raid 里队友致命伤会转重伤（`world._storyCritical`），避免“凯特/玲娜死了 → `factory_after` 的 party 条件永远不满足 → 主线卡死”。这是切片的安全绳，不是最终规则。
- **音频/音乐/语音**：仍为合成音 + 浏览器 TTS；切片没有专属氛围。

---

## 4. 下一轮建议

1. **先实机跑 3 条路线**，重点看：
   - 门能不能破、破完能不能过；
   - Boss 是否在办公室、是否被卡住；
   - 南门撤离是否只在取货后计时；
   - 过场是否卡输入/相机。
2. 修完阻断问题后，再考虑：
   - 给门/变压器/办公室换简单美术资产；
   - 加 1 段破门后的队友语音；
   - 加 1 个东侧撤离点，减少回头路；
   - 给 Boss 一个办公室内的固定战斗起点（不追出房间）。
3. 资源需求见 `08-Phase0-实施记录.md` §4；下一轮如果需要，我会按清单向你要。

---

## 5. 本轮文件

| 文件 | 作用 |
|---|---|
| `maps/factory_slice.json` | 切片地图 + raid 目标/门/过场数据 |
| `src/asaka/raid.js` | RaidDirector：阶段/交互/HUD/门/撤离/过场 |
| `src/game.js` | 接入 `startAsakaRaid`、`raidDirector.update`、撤离锁定、`raid` dev 命令 |
| `src/content.js` | 注册 `factory_slice` 地图（`raid: true`） |
| `tests/raid.test.mjs` | 三条路线的阶段推进测试 |
| `tests/content.test.mjs` | 切片地图/目标/ Boss 布置校验 |

---

## 6. 2026-12-05 手机实机反馈热修（第二轮）

> 用户原话：用 `raid` 进没有过场；出现三个同样的「破开大门」行动；目标距离不随靠近大门变化；手机上没有任何交互环节；剧情里点地图指路后出现巨大地图、拖不动也关不掉；到住所进不了房。

### 6.1 根因

**A. 切片导演启动即抛错（最关键）**

`RaidDirector._startCinematic()` 里调用的是 `this._updateCinematic(0)`，但类里只定义了 `updateCinematic(dt)`。`startAsakaRaid` 的 try/catch 把这个 TypeError 吞了：

- 过场层只挂了个空壳就中断 → “没有过场”；
- `world.raidDirector` 被置空 → 目标距离不再刷新、TAB/移动端互动全部失效；
- catch 里只置空引用、没有 destroy 旧导演 → 每进一次就多留一份 `#raid-objective`，三次就是三份「破开厂房大门」。

**B. 手机没有可点的交互入口**

- 切片提示只写 `Tab / 互动 · 破门`，是纯文字，`pointer-events:none`；
- 移动端通用「交互」键不显示当前能交互什么；
- 现场（field）提示条本身不可点，只有里面一个小按钮。

**C. 城北大地图**

- `#field-map` 卡片 96vw、无拖动/缩放；
- 关闭按钮在右侧滚动区最底部；
- 点遮罩关闭依赖 `ev.target.id === 'field-map'`，手机上手指落点基本都在卡片上；
- 地图入口是独立的 `#field-map-btn`，小地图不可点。

### 6.2 本轮改动

| 问题 | 改动 |
|---|---|
| 没有过场 | 修正方法调用；跳过改为按下事件（Space/Tab/Esc、点屏幕、跳过按钮），起手 0.45s 保护期；不再每帧 `isActive` 轮询 |
| 三份目标 HUD | 导演单实例：新导演 destroy 旧导演；`_cleanStaleDom()` 清所有同名孤儿节点；同一导演 `start()` 幂等 |
| 距离冻结 | `_hudModel()` 单一数据源，0.2s 刷新；DOM 回归测试直接断言 75m→35m |
| 没有交互 | `#raid-prompt` 可点；移动「互动」键显示「破门/进住所/取货运单」并点亮；field 提示条整条可点 |
| 重复出击 | `startAsakaRaid` 加 token + `this.world` 身份校验；catch 中 destroy 半成品导演并解锁撤离点 |
| 大地图关不掉 | 常驻右上角关闭、ESC、点遮罩；卡片改为 flex 列 |
| 大地图拖不动 | 单指拖动平移、双指/滚轮以手指为中心缩放、＋/−/全图 |
| 小地图入口 | 点小地图 = 展开地图：街区走城北城市图，切片/战区走 `#bigmap` 战术图（目标/撤离/队友/已标记敌人）；移除独立「地图 / 引路」按钮（PC 仍 F3） |
| 进不了住所 | 门口交互半径 6→8m；室内 3.4→4.2m；移动键显示「进住所」 |

### 6.3 怎么验证（真机优先）

1. `?dev=1` → DEV 控制台 `raid`：
   - 应立刻出现黑边 + 字幕 + 运镜（7.6s），HUD 淡出；
   - 点屏幕/空格应能跳过；跳过后面朝厂房，HUD 恢复；
   - 左上只有**一个**「NF-17C · 行动目标」。
2. 往前走，HUD 距离应从 ~75m 连续下降；到 5m 内底部出现「互动 · 破门」，点它或手机「互动」键，出现 3.2s 破门进度，门消失。
3. 手机进街区：点右上小地图 → 地图全屏；单指拖、双指缩放、右上「✕ 关闭」/点暗处/ESC 都能关。
4. 走到住所门口 8m 内：底部出现「进入 · 城北旧仓库住所」，「互动」键变「进住所」；点任一处应进门。

### 6.4 没做/没验

- **仍然没有浏览器/真机**：所有触摸手感、双指缩放、破门进度条位置只经过假 DOM 单测与静态检查；需要在手机上复测。
- 新的 `#bigmap` 战术图（切片/战区小地图点开）只有静态代码检查：没验证暂停/恢复、ESC 关闭、跨局重绑、手机 52vh 版式。
- 旧导演的 `setTimeout` 移除过场层是 380ms 后才执行，极端情况下（<380ms 内连续进出）可能短暂看到两层；`_cleanStaleDom()` 已兜底移除。
- 住所进门的根本前提仍是 `home.purchased === true`；没买房时门口只会提示“先去土地管理部”，这次没有绕过这个剧情门槛。
- 大地图缩放是 1x–4x；没有做平移惯性、地点搜索和路线绘制。

---

## 7. 2026-12-05 第二轮实机反馈（据点 / 天空 / 死亡 / 状态提示 / 切片门）

> 用户原话：Straight 开背包时天空突然变黑；据点进不去、没门也没交互；点回据点会卡进一个不知道哪的地图、还动不了；死后不该回据点、装备也不该保留；Raid 主厂房旁边本来就有门，破门没意义，破门后旁边还凭空刷突击兵。

### 7.1 根因

**A. `engine.renderer` 是包装层，现场代码却按原生渲染器调用**

`engine.renderer` 是 `Renderer3D`，不是 `THREE.WebGLRenderer`；`field.js` 和 `startMatch` 调用的 `setClearColor / getClearColor` 在包装层上不存在。

- `field.attach()` 第一步 `getClearColor(...)` 就抛错，`_attachCity()` 完全没执行：
  - 没有 `field.stations` → 门口没有互动；
  - 没有 `_attachCityRooms()` → 住所/银行/管理部没有门洞与墙体。
- `startMatch` 的“每局天空/雾复位”在 `setClearColor` 处抛错并被 catch 吞掉 → 上一局室内/战场的天空色与雾保留，表现为“天空突然黑了”。

**B. 背包角色预览反复创建 WebGL 上下文**

`_renderCharPreview()` 每次 `refresh()` 都 `dispose()` + `new WebGLRenderer`；手机浏览器上下文有限，容易顶掉主 3D 上下文。

**C. 主模式战死流程**

失败分支不清空随身装备，还把当前库存写回存档；结算页只有「回据点」，没有“上一个存档点”。

**D. 切片正门**

主厂房东西侧各有一个 4.4m 缺口（z≈-18），玩家绕过去就能进；警报增援在破门点旁边 `(-6,14)/(6,14)` 凭空生成。

### 7.2 本轮改动

| 问题 | 改动 |
|---|---|
| 天空变黑 | `Renderer3D` 转发 `setClearColor/getClearColor/setClearAlpha/getClearAlpha`；监听 `webglcontextlost/restored` 并恢复最近天空色；`startMatch` 的天空/雾复位重新生效 |
| 背包导致上下文丢失 | 手机端角色预览改 2D 卡片、Praze 预览改静态光晕；桌面端复用同一 renderer/scene，只有换角色才重建 |
| 据点没门/没交互 | 随 A 修复：`field.attach` 不再中断，`_attachCity/_attachCityRooms/_cityStations` 恢复执行 |
| 死亡仍保留装备 | 主模式战死走 `_clearRaidInventory`（安全箱/仓库保留），失败不发收益 |
| 死亡回据点 | 出击前写 `asakaSave.checkpoint`；结算按钮改「读取上一个存档点」；`restoreCheckpoint({keepInventory:true})` 回滚进度/队友/任务，保留“已丢失”的库存与死亡记录 |
| 回据点进错地图 | 死亡不再调用 `enterAsakaLocation` 的临时 spawn；读档统一走 `continueAsaka()` |
| 新状态没提示 | 新增 `#status-toasts`：图标 + 名称 + 正/负分色，2.6s 消失，最多 4 条；开局 1s 内旧状态不弹 |
| 侧门绕过正门 | `raid.sideDoors` 数据驱动：西侧永久封死；东侧仅 `drain` 路线保留 |
| 增援凭空刷新 | `raid.reinforcements` 数据驱动：从南门岗哨/西南角进入并向厂房推进，警报/日志写入口与距离 |
| 地图简单 | 新增 5 处掩体与 3 个容器；尺寸仍 200×200（与 Straight `factory.json` 相同），仍是灰盒 |

### 7.3 验证

- `node --check`：`engine / bagUI / game / asakaSave / raid / field / hud` 全过。
- `node --test tests/content.test.mjs tests/raid.test.mjs tests/raid-dom.test.mjs tests/asaka-save.test.mjs`：15 pass（新增存档点回滚测试）。
- 未实机：据点门禁、天空恢复、背包预览、状态提示、侧门封闭、增援入口都需要手机复测。

### 7.4 没做/下一轮

- `asaka_city` 的室内仍是“嵌在大地图里的房间”，不是完整的室内场景；这是下一 Phase 的内容。
- 侧门选择了“封死”，没有做钥匙卡/房卡。若要让侧门成为可选路线，需要物品 + 读卡交互 + 门状态。
- 切片地图仍是灰盒；正式版需要把 Straight 的厂房细节、掩体、灯光、物资点继承过来。
- 主模式中途退出（非死亡）仍可保留装备；这一轮只处理了“战死”结算。

---

## 8. 2026-12-05 Phase 2 开头：门禁卡 / 银行两层 / 烟雾 / 平民实体

> 用户原话：把胶囊体变成能打的人；修烟雾遮挡（栏门板会透、烟里能看到外面）；完成门卡系统并开始推进下一轮和 Phase 2 开头。

### 8.1 本轮做了什么

**A. 门禁卡系统（切片）**

- `content.js` 新增 `keycards` 表：`factory_master` / `bank_vault`。
- `factory_slice.json`：
  - `raid.sideDoors` 东侧增加 `requires: factory_master`；西侧保持无 `requires`（永久封死）。
  - 新增 `raid.keycard`：院子货箱 `(18,54.2)` 上的 NF-17C 门禁卡。
- `raid.js`：
  - `_addCardDoor()` 生成卷帘门 + 读卡器 + 地图标记；`_sealSideDoors()` 区分“焊死”和“读卡门”。
  - `_spawnKeycard()` / `_pickupKeycard()`：取卡动作 1.1s，进随身容器；仓库里的卡不算。
  - `_currentAction()` / `_renderPrompt()`：没卡显示「门禁卡 · 需要门禁卡」，有卡显示「互动 · 刷门禁卡」。
  - `_openCardDoor()`：移除门体、烟幕/火花，不触发警报；从东侧进入后自动进入 `boss` 阶段。
  - 排水路线仍走东侧缺口，不生成读卡门。

**B. 烟雾遮挡**

- `_spawnSmokeField()` 改为：
  - 三层 DoubleSide 封闭壳体（0.98/0.84/0.66 半径）+ 9 个外层烟团；
  - 材质 `depthTest:true`、`depthWrite:false`、`renderOrder:4`；
  - 从烟内看会命中壳体内表面，不再“空心看到外面”。
- `_updateSmokeFields()` 统一更新所有材质透明度；`World.destroy()` 释放所有新材质。
- AI 视线遮挡 `_smokeBlocksLine()` 本来就是双向的；这次修的是玩家看到的体积。

**C. 平民实体**

- `_attachCity()` 的街面锚点、`_spawnCityCrowd()` 的补充点全部改为 `_spawnCivilianEntity()`：人形网格、90HP、`civilian` 阵营，可被玩家/流弹命中。
- 删除装饰 `_spawnCivilian()` 的调用（方法保留但不再使用）；城市平民总数约 23。

**D. Phase 2 · 银行两层**

- `CITY_ROOMS.asaka_bank`：
  - 高度 5.8→7.8；
  - `upper` 楼板（y=3.0，厚 0.24）+ 10 级实心楼梯 + 栏杆 + 档案桌/文件柜 + 二楼标牌；
  - `vault` 金库笼：西侧/南侧金属隔墙 + 读卡门 + 读卡器 + 账本桌。
- `_buildRoomUpper()` / `_buildRoomVault()`：生成网格与真实碰撞；楼梯用现有 `_tryMantle` 翻越逻辑走上去，不是传送。
- 站点：
  - `bank_records`（minY 2.7，二楼档案桌）→ 给 `bank_vault` 卡；
  - `bank_vault`（maxY 2.6，一楼金库门）→ 检查随身 `bank_vault` 卡，开门后给 `bank_ledger`。
- `stationAvailable()` 新增 `minY/maxY` 高度过滤；一楼不能隔层按二楼。
- 新物品：`bank_vault`（金库卡）、`bank_ledger`（第七区结算账本）。

### 8.2 验证

- `node --check`：`game / content / raid / field / asakaSave / engine / bagUI` 全过。
- `node --test tests/content.test.mjs tests/raid.test.mjs tests/raid-dom.test.mjs tests/asaka-save.test.mjs`：**16 pass / 0 fail**（含新增门禁卡测试）。
- **未实机**：
  - 银行楼梯能否用翻越逻辑连续走上二楼；
  - 二楼楼板/栏杆/金库笼的碰撞是否卡人；
  - 烟内视角是否真的被壳体挡住；
  - 门禁卡在手机上是否容易发现/拾取/刷卡；
  - 银行故事（雪乃）在加高/加楼板后是否仍正常摆位。

### 8.3 没做/下一轮

- 银行二楼目前只有档案桌与金库卡，没有新剧情节点；下一步把 `asaka.bank` 的总经理室搬到二楼，并在金库账本上接一段新对话。
- 金库账本只是物品，还没有接入主线 flag/后续章节。
- 门禁卡只做了 NF-17C 与银行金库两把；没有做通用门禁/权限等级 UI。
- 银行楼梯的手感、烟内视角、手机拾取都需要真机确认；如果楼梯卡人，下一轮改成 `kind:'stair'` 的专用自动上台阶逻辑。


