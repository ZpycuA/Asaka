# RPG 审计：视觉小说套了个 3D 皮，而且皮和骨头没长在一起

> 覆盖：剧情演出、演员/站位、跟随、室内空间、任务/时间线、存档、RPG 成长、内容量
> 结论：**RPG 板块不是“做得差”，是“还没有成为系统”。它现在是：剧情播放器 + 好感数值 + 五个单间 + 一个计划树。**
> 本文的“现状”均指当前代码；部分历史 bug 已被补丁覆盖，但结构问题仍在。

---

## 0. 总评

| 子项 | 分数 | 判断 |
|---|---:|---|
| 剧情演出（镜头/调度/表演） | 1.5 | 瞬移木偶 + 正弦摆头 |
| 演员与站位 | 2.0 | 全部相对玩家坐标硬编码 |
| 跟随/同伴行为 | 3.0 | 会跟，但会公转、无待命 |
| 室内空间 | 2.0 | 四个单间盒子，两套布局互相打架 |
| 任务系统 | 1.5 | 多条主线并行，当前主线按时间戳抢 |
| 存档/时间线 | 1.0 | 九套状态 + 修补函数 |
| RPG 成长 | 2.0 | 技能等级涨了但不影响任何东西 |
| 内容量/完成度 | 2.5 | 17 章、2.1 万字、无终局 |
| 角色与世界观一致性 | 2.0 | 黑奈契/雪乃两套身份、两套数值 |

**一句话：玩家在 RPG 板块做的所有事，最后都只改了几个 UI 数字，没有改变世界。**

---

## 1. 剧情演出：所谓“3D 演出”是把立绘换成了会摆头的胶囊人

### 1.1 演出流程

`game.js:23859-23980`：

1. `onStoryStart()` 暂停世界；
2. `_stageStoryCast(chapter)`：
   - 根据 `chapter.id` 硬编码决定房间和演员；
   - 把玩家传送到房间南侧；
   - 把 NPC 传送到玩家正前方 2.4m；
   - 把队友传送到左右前侧；
   - 所有人 `angle = atan2(player - actor)`，面向玩家；
3. `StoryPlayer` 显示对话框；
4. 每 60ms 调 `_animateStoryCast(dt)`：
   - 说话人：`head.rotation.x = sin(t*8.5)*0.055`，`head.rotation.y = sin(t*5.2)*0.05`；
   - 手臂：`rotation.x = -0.16 + sin(t*4.2)*0.11`；
   - 非说话人：`sin(t*1.35)*0.012`。

**没有镜头切换，没有景别，没有运镜，没有走位，没有道具交互，没有表情，没有口型，没有音乐。**

### 1.2 角色没有脸

`engine.js:1060-1095`：

```js
const head = new THREE.Mesh(new THREE.SphereGeometry(0.225, 16, 16), skinMat);
const thorax = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.60, 0.28), bodyMat);
const armGeo = new THREE.CapsuleGeometry(0.075, 0.55, 4, 8);
const legGeo = new THREE.CapsuleGeometry(0.095, 0.60, 4, 8);
```

球头、方块胸、胶囊四肢。没有眼睛、嘴、眉毛、耳朵（Prazer 的覆耳羽是额外几何体）、没有形态键、没有面部骨骼。

但 `game.js:23983` 的注释写：

> “他们不会在剧情里乱走（世界已暂停），但至少‘一起进了这间屋子’，看得见表情。”

**没有脸，哪来的表情？** 这是整个项目最典型的“注释描述了一个不存在的功能”。

### 1.3 没有镜头系统

`story.js:235-238` 的“3D 剧情允许转头看人”：

```js
if (ev.key === 'ArrowLeft' || ... ) {
  this._lookCamera(dx, dy);
}
```

`_lookCamera()` 只是 `cameraCtl.rotate(dx, dy)`。玩家能原地转头，但不能移动、不能切镜、不能看导演想让你看的东西。

原神式演出的核心不是“能转头”，是：

- 进剧情时切到导演相机；
- 角色走位到标记点；
- 镜头按分镜切；
- 角色做指定动作/表情；
- 语音与口型同步；
- 音乐随情绪变化。

这些一个都没有。

### 1.4 没有音乐、没有语音资源

- `engine.js` 有 `playBGM()` API，但 `assets/` 里没有任何音频文件；
- 剧情语音走 `_browserSpeak()`（`story.js:527-541`），用浏览器 `SpeechSynthesis` 朗读；
- 所有角色共用同一个系统音色，没有角色区分、没有情绪、没有停顿；
- 枪声/爆炸是 `_synthSFX` 合成的噪声，没有采样。

**判定：这不是“配音还没接”，是“音频管线还没有”。**

### 1.5 演出数据里没有“演出”

`asaka.prologue.js` 的节点字段只有：

```js
text / speaker / next / choices / end
timeLimit / timeoutNext / timeoutEffects
effects / requires / rhythm / summary
```

没有：

- `camera`（机位/切镜/焦距）；
- `blocking`（角色站位/走位）；
- `animation`（动作/手势）；
- `expression`（表情）；
- `lighting`（灯光）；
- `music`（音乐）；
- `sfx`（音效）；
- `prop`（道具交互）。

所以所有“演出”只能由 `game.js` 按章节 id 硬编码。**这不是数据驱动，是 if-else 驱动。**

---

## 2. 演员与站位：玩家是太阳，所有人绕着你摆

### 2.1 站位全部相对玩家

`game.js:23904-23925`：

```js
const fx = Math.sin(yaw), fz = -Math.cos(yaw);
const rx = Math.cos(yaw), rz = Math.sin(yaw);
...
let nx = p.body.position.x + fx * 2.4;
let nz = p.body.position.z + fz * 2.4;
```

- NPC 永远在玩家正前方 2.4m；
- 队友永远在左右前侧 1.35m / 2.2m；
- 所有人永远面向玩家；
- 玩家被传送到固定点。

这意味着：

- 两个人说话时，永远是一左一右站着，像新闻发布会；
- 三个人说话时，第三个人被挤到后面；
- 没有“坐在桌边”“靠在窗台”“背对玩家看窗外”这种调度；
- 没有“谁挡住谁”“谁在画面外”的构图。

### 2.2 两套布局，同一个地点

`field.js` 里同时存在两套室内布局：

1. `INTERIORS`（`field.js:36-151`）：
   - 住所 48×32m；
   - 土地管理部 32×22m；
   - 神庙 34×28m；
   - 银行 40×30m。
2. `CITY_ROOMS`（`field.js:162-238`）：
   - 住所 24×22m；
   - 土地管理部 20×22m；
   - 神庙 26×28m；
   - 银行 14×18m。

同一个“住所”，一套是 48×32，一套是 24×22；同一个“银行”，一套是 40×30，一套是 14×18。走城市地图进房间用 `CITY_ROOMS`；如果某条剧情调用 `enterAsakaLocation('asaka_home')`，用的是 `INTERIORS`。

**玩家会觉得“怎么换了个地方/换了个建模”，因为确实换了一套关卡。**

### 2.3 同名角色，两套实体

| 角色 | 剧情/主世界 | 战斗 |
|---|---|---|
| 二里缘雪乃 | `field.js:1453-1476` 的 90HP 平民实体，`rank:'civilian'` | `content.js:1344-1361` 的 1400HP Boss |
| 黑奈契 | `field.js:1014-1017` 的 `_spawnPerson` 静态人形，无战斗 body | `content.js:1324-1341` 的 700HP Boss |
| 凯特/玲娜 | 入队后复用真实 ally 实体 | `content.js:1955-1970` 的 Prazer 角色 |

所以：

- 在银行里打“雪乃”，打的是一个 90 血的柜台 NPC，一枪就死；
- 在街上找“黑奈契”，她是一个打不到的静态模型；
- 只有在 Straight 的 lab/desert 地图里，才有真正的 Boss 版本。

**这不是“角色在不同场景有不同状态”，这是“同一个名字下有两个游戏”。**

### 2.4 演员兜底会产生“分身”

`field.js:1434-1451` 的 `ensureStoryActor()`：

1. 优先找真实队友；
2. 其次找街上已有的静态 NPC；
3. 都没有，生成一个新的静态 NPC。

问题：

- 如果真实队友存在，静态 NPC 不会删除；
- 如果先走过一次剧情生成了静态 NPC，后来队友入队，下一次剧情优先返回队友，静态 NPC 仍在原地；
- 于是街上/房间里同时出现“真队友”和“旧静态演员”。

用户说“俩人怎么又换建模了”，很可能看到的就是这个：真队友在左边，旧的静态演员在右边。

---

## 3. 跟随：玩家一转身，全队公转

### 3.1 和平现场

`ai.js:2490-2510`：

```js
const yaw = (p.angle !== undefined ? p.angle : 0);
const fx = Math.sin(yaw), fz = -Math.cos(yaw);
const rx = Math.cos(yaw), rz = Math.sin(yaw);
let tx = px - fx * back + rx * side * lateral;
let tz = pz - fz * back + rz * side * lateral;
```

目标点是**玩家朝向的左右后方**。玩家原地转身 180°，目标点绕玩家转半圈，队友就绕着你跑半圈。

### 3.2 战斗跟随

`ai.js:3139-3159`：

```js
const side = (enemy.allyIndex % 2 === 0) ? -1 : 1;
const yaw = p.angle || 0;
const rightX = Math.cos(yaw), rightZ = Math.sin(yaw);
const backX = -Math.sin(yaw) * 2.2, backZ = Math.cos(yaw) * 2.2;
const tx = p.body.position.x + rightX * side * 3.4 + backX;
```

同样的逻辑：左右后方 3.4m，按玩家 yaw 旋转。

### 3.3 没有“待命”

- `_updateFieldCompanion` 只有 `follow`、`flee`、被抚摸、让路、脱困；
- 没有 `stay` / `guard` / `hold position`；
- 没有“离玩家 2m 内就停下”的死区（`dTarget > 0.42` 就继续走）；
- 没有“玩家不动时回到一个固定编队点，而不是追着 yaw 转”。

所以“无限跟随”是真的：只要玩家在动/转身，队友永远在追一个移动的目标点。

### 3.4 该怎么改

1. **编队锚点用世界方向，不用玩家朝向。** 玩家转身不应该改变队友的站位；只有玩家移动时，编队才平移。
2. **加死区 + 迟滞。** 目标点变化小于 0.8m 不重新寻路；队友在 1.5m 内停下。
3. **加命令轮盘**：跟随 / 待命 / 守住这里 / 自由开火 / 撤退。
4. **加“玩家不动 3 秒后，队友回到最近的可站编队点”**，而不是继续追 yaw。
5. **门口/狭窄处用“让路”而不是“绕圈”**：当前 1.55m 让路逻辑是好的，但会让队友在门口来回横跳。

---

## 4. 空间：四个单间盒子，进门等于重载世界

### 4.1 尺寸

| 地点 | `CITY_ROOMS` 尺寸 | 实际内容 |
|---|---:|---|
| 住所 | 24×22m | 一张床、一张桌、一个沙发、一个货架、一个灶台 |
| 土地管理部 | 20×22m | 一个柜台、两张桌子、两个文件柜 |
| 银行 | 14×18m | 一个柜台、两张桌子、两个文件柜 |
| 神庙 | 26×28m | 一个供坛、一个神像、四张长椅 |

银行只有 252m²，却要容纳“大厅 + 柜台 + 总经理办公室 + 二楼”。实际只有一层，总经理办公室是一张桌子和一块招牌（`field.js:208-215`）。

### 4.2 进门 = 销毁世界 + 重建

`game.js:22093-22135` 的 `enterAsakaLocation()`：

```js
if (this.world) {
  this.world.destroy();
  this.world = null;
}
...
this.menuState.map = locationId;
...
await this.startMatch('field');
```

即使 `locationId` 还是 `asaka_city`，只要不是同一个 `mapId`，就会整局重载。进入银行/住所/土地管理部，都会重建 480m 城市。

所以：

- 没有无缝进门；
- 没有“推门进去，外面还在”；
- 没有室内外同一场景的声场过渡；
- 读条/黑屏/加载遮罩会打断沉浸。

### 4.3 剧情里的“空间”是文本，不是关卡

| 剧本写的 | 实际 |
|---|---|
| “银行二楼，总经理办公室的门半掩着”（`asaka.prologue.js:2565`） | 14×18 单间，没有二楼，没有门 |
| “钟楼顶层，一个狼族女人坐在窗台上”（`asaka.prologue.js:1811`） | 城南告示牌旁，静态人形 |
| “往南走了两天……陲延镇”（`asaka.prologue.js:1803`） | 没有陲延镇地图，触发点在城里 |
| “沙城”（`before_sandcity` 之后） | 没有关卡，没有终局 |

**叙事承诺的空间，关卡一个都没有兑现。**

### 4.4 该怎么改

1. **先做一张真正的“室内”关卡**：银行，两层，大厅 + 柜台 + 后室 + 二楼办公室 + 金库。用楼梯连接，不用传送。
2. **再做一张“城镇”关卡**：陲延镇，钟楼 + 街道 + 废屋，黑奈契在钟楼顶层，玩家可以走上去。
3. **室内外同一场景**：门是实体，推开后外面仍在渲染；不要 `world.destroy()`。
4. **用 glTF 或编辑器导出**，不要继续用 `wall()` + `prop()` 手写坐标。

---

## 5. 任务与时间线：九套进度表示互相打架

### 5.1 九套状态

`asakaSave.js:32-85`：

```
node           计划树节点
unlocked       已解锁节点
storySeen      已看章节
flags          剧情 flag
flow.stage     intro/to_meet/to_office/to_home/free/deploy
missions       current / active / done
home           purchased / node
partyRoster    队伍
latest/keyframes 快照
pendingStory   剧情事务
```

这九套没有单一真相源。`node` 说你在 `prologue_start`，`flow.stage` 说你在 `free`，`missions.current` 说你在 `opening_meet`，`home.purchased` 说你有房，`storySeen` 说你看过 `asaka.purchase`。**哪一个是对的？代码自己也不知道。**

### 5.2 修补函数

`game.js:23640-23691` 的 `_repairSaveIntegrity()` 是一连串“如果……就补……”：

```js
if (d.missions.done.opening_home) { delete d.missions.done.opening_home; touch(); }
if (!d.missions.active.opening_home && !d.missions.done.opening_home) {
  d.missions.active.opening_home = { stage: 0, startedAt: Date.now() };
  ...
}
if (d.missions.active.first_deployment) { delete d.missions.active.first_deployment; touch(); }
...
if (seen('asaka.purchase') && !(d.home && d.home.purchased)) { ... }
if (!firstNightDone) { ... stage = 3 ... }
```

这不是“兼容旧档”，这是**在读档时重新猜一遍玩家玩到哪了**。猜错的后果就是用户遇到的“任务回到检查站、队友消失、位置回原点”。

代码注释自己承认：

> “旧版把 latest 快照覆盖回 data；一旦 latest 是队友入队前/任务推进前的旧快照，就会出现‘任务回到检查站、队友消失、位置回原点’。”（`game.js:23712-23714`）

### 5.3 多条主线并行

`game.js:23811-23818`：

```js
if (stage === 'free') {
  this.startMissionIfMissing('first_deployment');
  if (fl.factory_lead && !fl.factory_done) this.startMissionIfMissing('factory_job');
  if (fl.bank_lead && !fl.bank_met) this.startMissionIfMissing('bank_job');
  if (fl.buwen_lead && !fl.buwen_done) this.startMissionIfMissing('buwen_job');
  if (fl.krona_lead && !fl.krona_done) this.startMissionIfMissing('krona_job');
  if (fl.before_sandcity_ready && !fl.before_sandcity_done) this.startMissionIfMissing('before_sandcity');
}
```

只要 flag 在，所有任务同时挂上。当前主线由 `reconcileCurrent()` 选“`startedAt` 最新的主线”（`missions.js:147-161`）。

而 `yukino_job` 这种个人线也被标成 `category:'main'`（`content.js:2351`），可以抢主线任务栏。

**于是任务栏显示的不是“你正在做的事”，而是“最近被 startMission 调用的那条”。**

### 5.4 时间线是假的

- 没有游戏内日历/时间；
- 章节靠“走进半径”触发（`game.js:1298-1314`）；
- “过了两天”“晚上”“半夜”都是文本，没有时间系统；
- 玩家可以先去银行、再去工厂、再回银行，剧情不会因为顺序变化；
- 没有“任务失败/超时/错过”的状态；
- 没有“世界在你不玩的时候继续运转”。

**这不是“时间线错乱”，是“没有时间线”。**

### 5.5 没有终局

- 章节：17 个（`asaka.prologue.js`）；
- 计划树结局节点：`end_te / end_se / end_he / end_lonely`（`asaka-plan.js:92-105`）；
- 实现结局的章节/任务/战斗：**0 个**；
- `Story-Architecture.md:125` 自己写：“⛔ 沙城夜营/夜袭/四结局（主线终局，另起一表）”。

玩家走到“沙城之前”就断了。所谓“可以玩到结局”没有实现。

### 5.6 该怎么改

1. **一个状态机，不是九套字段。**
   ```js
   progress = {
     chapter: 'ch2',
     stage: 'bank_met',
     flags: new Set([...]),
     completed: new Set([...]),
   }
   ```
   所有 UI/任务/剧情/存档只读这一个对象。
2. **每个章节有显式 `entry` / `exit` / `next`，不靠 flag 猜。**
3. **任务有依赖图**：`factory_job -> bank_job -> buwen_job -> krona_job -> before_sandcity`，不是所有都 active。
4. **任务有失败/错过/放弃**，不是只能 `start/advance/complete`。
5. **存档只存状态机 + 角色/库存**，不存九套快照。
6. **先做终局**：哪怕是一个 10 分钟的沙城夜袭，也要让玩家“通关”。

---

## 6. RPG 成长：数字涨了，世界没变

### 6.1 技能等级

`game.js:23433-23443`：

```js
attr.skillExp += xp;
const lv = 1 + Math.floor(attr.skillExp / 100);
if (lv > (attr.skillLevel || 1)) {
  attr.skillLevel = lv;
  this.world._log('技能熟练度提升（Lv.' + lv + '）', 'p');
}
```

`skillLevel` 只在两处出现：

- `game.js:23440-23441` 写入；
- `home.js:518` 显示。

**没有任何战斗/技能/冷却/伤害/治疗公式读取 `skillLevel`。** 它只是一个会涨的数字。

### 6.2 Aselevel

`data.attributes[id].aselevel` 初始化为 1（`game.js:21806`），之后只有 `if (k === 'aselevel') data.attributes.aselevel = ...` 这种写全局的怪逻辑（`game.js:21875`），角色本身永远 1 级。

### 6.3 好感/默契

- 好感：只用于剧情 `requires.affectionMin`、角色面板定性、见面语音、战后 +1；
- 默契：只用于音游结果、角色面板、神庙供奉；
- 没有“好感高 → 战斗中触发支援/对话/技能”；
- 没有“默契高 → 协同射击/换弹/救援更快”。

**判定：RPG 数值是“展示型数值”，不是“系统型数值”。**

### 6.4 没有 RPG 该有的东西

- 没有角色等级/属性点/技能树；
- 没有装备品质/词条/强化；
- 没有队友编队/战术分工（除了出战规划板）；
- 没有阵营声望/势力关系；
- 没有基地建设/资源生产；
- 没有世界状态（占领区、巡逻、补给线）；
- 没有任务奖励驱动（只有 credits/assee）。

**“RPG 板块”现在等于：视觉小说 + 背包 + 角色面板。**

---

## 7. 内容量：17 章、2.1 万字、五条个人线、零终局

### 7.1 量级

- 17 章；
- 约 384 个节点；
- 约 21,078 个汉字（`asaka.prologue.js`）；
- 纯文本约 96KB；
- 5 条个人线：凯特、玲娜、布雯、雪乃、黑奈契。

按每分钟 200 字阅读，约 105 分钟；算上分支/重复，实际一周目可能 60–90 分钟。对于“3A RPG 的序章”，这个量不算多；对于“可以玩到结局”，远远不够。

### 7.2 结构失衡

- 序章 4 章：独白、接头、买房、第一晚；
- 攻占线 8 章：第一次出击、回来的人、工厂简报、工厂之后、银行、废车场、陲延镇、沙城之前；
- 个人线 5 章：每条 15–30 分钟。

其中大量节点是“站着说话 + 选项 + 好感 ±1”。真正的可玩段落只有：

- 第一次出击（一次 raid）；
- 工厂（一次 raid，需确认）；
- 银行/废车场/陲延镇（主要是对话）。

**“攻占线”没有攻占：没有区域控制、没有据点占领、没有敌人反攻、没有补给线。**

### 7.3 个人线的方向问题

五条个人线里：

- 凯特/玲娜/布雯：好感 → 陪伴 → 亲吻 → 请求 → 同意 → 音游“献礼”；
- 雪乃：付费 R18 替代（`Story-Architecture.md:83-85`）；
- 黑奈契：非恋爱、复仇真相。

这套结构更像“Galgame 个人线”，不是“3A RPG 的同伴任务”。它的问题不是“不能有恋爱”，而是：

- 个人线和主线几乎没有系统耦合；
- 个人线的奖励只有好感/默契/几个 Prazing；
- 个人线的选择不改变主线、结局、队伍构成；
- 五条线共用同一套“陪伴→亲吻→请求→音游”模板，角色差异只体现在台词。

**判定：这是“五个恋爱小剧场”，不是“五个同伴”。**

---

## 8. 优先级

### P0

1. **统一实体**：雪乃/黑奈契在剧情里必须是可战斗的真实实体，属性和 Boss 版本一致；不再用 90HP 平民/静态人形代替。
2. **统一布局**：删掉 `INTERIORS` 或 `CITY_ROOMS` 其中一套，只保留一套真相源。
3. **统一进度**：一个状态机，删掉九套字段和 `_repairSaveIntegrity()`。
4. **先做终局**：一个 10 分钟的沙城夜袭，让游戏可以“通关”。

### P1

5. **剧情数据加演出字段**：`camera / blocking / animation / expression / voice / music`。
6. **做一个真正的室内关卡**：银行两层，可走楼梯，不传送。
7. **跟随改世界锚点 + 待命命令**。
8. **RPG 数值接系统**：技能等级影响冷却/伤害/治疗；好感影响战斗支援；默契影响协同。

### P2

9. **角色模型升级**：glTF + 骨骼 + 表情 + 口型。
10. **过场相机**：至少 3 种镜头（中景/近景/过肩），支持切镜。
11. **音乐/语音管线**：先做 1 首主城音乐 + 1 段战斗音乐 + 4 个角色语音包。

### 验收标准

- 同一角色在剧情/据点/战斗中，模型、血量、装备、行为一致。
- 同一个地点只有一套布局，走进/走出不重载世界。
- 任意时刻只有一个“当前任务”，任务栏与玩家实际进度一致。
- 读档 20 次，任务/队伍/位置不漂移。
- 玩家可以从新档走到一个结局，不需要开发者手动跳章。
- 角色面板里的每个数字，都能在战斗/剧情中找到对应效果。

---

## 9. 附：用户原话与代码证据对照

| 用户说 | 代码证据 | 判定 |
|---|---|---|
| “剧情演出全是定格” | `game.js:1259-1279` 只有正弦摆头 | 成立 |
| “人物站位啥都不确定” | `game.js:23904-23925` 全部相对玩家硬编码 | 成立 |
| “跟随无限，离得近就公转” | `ai.js:2490-2510`、`3139-3159` yaw 相对编队 | 成立 |
| “进不了地点建模，只能小地图传送” | `game.js:22107-22135` 销毁重建；`field.js` 四个单间 | 成立（房间存在，但仍是重载传送） |
| “任务系统崩溃” | 多主线并行 + `reconcileCurrent` 按时间戳 | 成立 |
| “时间线错乱” | 无时间系统，章节靠半径触发 | 成立 |
| “队友换建模” | `ensureStoryActor` 静态兜底 + 两套布局 + 两套实体 | 成立 |
| “二里缘血量少” | 银行 NPC 是 90HP 平民（`field.js:1461`），不是 1400HP Boss | 成立（打错对象） |
| “黑奈契能说话，我们是敌对” | 主线可结盟 + 个人线（`asaka.prologue.js:1846`、`2920`） | 成立（与 `Praze.md:1003` 冲突） |
