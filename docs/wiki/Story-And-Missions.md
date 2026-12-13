# 剧情 / 任务 / 结算阶段

> 版本：2026-11-29 第十七轮·补记
> 适用文件：`src/story.js`、`src/story/asaka.prologue.js`、`src/story/rhythm.js`、`src/missions.js`、`src/asakaSave.js`、`src/game.js`

---

## 0. 分层

| 层 | 文件 | 职责 | 禁止 |
|---|---|---|---|
| 播放器 | `src/story.js` | 逐字显示、限时选择、条件、效果分发、总结算、语音三接口 | 🈲 写剧情文本/存档结构 |
| 章节数据 | `src/story/asaka.prologue.js` | 剧情节点、选择、效果、条件、音游触发 | 🈲 调用运行时函数 |
| 结算阶段 | `src/story/rhythm.js` | 音轨音游、氛围/默契、角色节奏偏好、结算框 | 🈲 直接写 AsakaSave |
| 任务系统 | `src/missions.js` | 当前主线、阶段、任务页、小地图点位 | 🈲 直接改进度数值之外的存档 |
| 现场层 | `src/asaka/field.js` | 3D 街道/室内、NPC、平民、交互站点、任务光柱 | 🈲 播剧情 / 写任务进度 |
| 坐标表 | `src/asaka/sites.js` | 剧情门、出生点、插入区、目标的唯一坐标 | 🈲 写逻辑 |
| 出战规划 | `src/asaka/deploy.js` | 大地图、自由站位、角色/战术、落点校验 | 🈲 直接开战或写存档 |
| 长期存档 | `src/asakaSave.js` | 好感/队伍/属性/默契/信用点/任务 | 🈲 由 UI 直接改字段 |

剧情只向 `GameApp` 发“效果”，由 `GameApp.applyStoryEffects / startMission / applyRhythmResult` 落地。

### 0.1 剧情事务（2026-11-29）

- 进入章节：`App.onStoryStart` → `AsakaSave.beginStory(chapterId)`。
  - 保存章节开始前的完整快照（`pendingStory.snapshot`：flags/好感/队伍/任务/住所/库存/flow）；
  - `suspend = true`：演出中所有 `save()` 被挡住，`party`/`mission` 等效果只改内存。
- 正常结束：`App.onStoryEnd` → `AsakaSave.endStory(chapterId)`，随后统一写 flags/队伍/任务/里程碑。
- 中途退出/崩溃：读档时 `continueAsaka` 发现 `pendingStory` → `rollbackStory()` 整份回滚 → 进入现场后自动从本章**开头**重播。
- 禁止“从节点中间恢复”：章节内分支/临时状态多，从中间恢复会产生双重语义；重播是唯一安全解。
- 旧档不一致：`GameApp._repairSaveIntegrity()` 在读档时修正“未看 `asaka.meet` 却已入队 / 两节任务同时进行 / 未买房却 free / 已买房却 to_office”。

### 0.2 剧情摆位与任务衔接（2026-11-29）

- `GameApp._stageStoryCast(chapter)`：章节开始时把本章 NPC 摆到玩家正面（买房=办事员、雪乃线=雪乃、接头=凯特/玲娜），队友由 `_gatherPartyForStory()` 摆到正面左右并面向玩家。
- **演员兜底（2026-11-29 第二十三轮）**：`field.ensureStoryActor(charId,name,x,z)` 按“真实队友 → 街上 NPC → 现场生成”取人；`_ensureStoryNpcs()` 在 attach 末尾再补一次接头/布雯/黑奈契。旧档“已买房但没看接头”或“队伍提前入队”时，市场口不会再对空气演戏。
- **门洞净空**：`FieldSystem._clearRoomFootprint/_clearDoorApproach` 会拆掉地图 JSON 里压住门洞的装饰柱；`_buildDoorFrame` 给每栋房间加门柱/门楣/门牌/暖灯。街区站点是「进入」而不是“提示门开着”。
- 3D 剧情允许转头：`StoryPlayer` 监听方向键/右上角 ◀ ▶，只转 `cameraCtl`，不推进台词。
- 买完房不直接完成任务：`asaka.purchase` 末节点只把 `opening_home` 推进到第 4 阶段；`asaka.firstnight` 的 f08 才 `complete: opening_home` 并 `start: first_deployment`。这样买完房后任务栏仍指向住所。

### 0.3 当前可玩范围（2026-11-29 第二十三轮后）

- 已打通：序章 → 接头 → 买房 → 第一晚 → 第一次出战准备 → 第一次出战 → 回据点 → 工厂简报/工厂突袭/工厂之后 → 银行 → 废车场 → 陲延镇 → 沙城之前；以及凯特/玲娜/布雯个人线、雪乃线、黑奈契线。
- **导航**：城市目标优先取任务当前阶段的 waypoint；顶部有方向箭头/距离，右上角「地图 / 引路」可看整张街区并落到目标门外。买房/银行/雪乃/第一晚都有“门口自动触发”的兜底。
- **剧情回廊**：主大厅可只读预览 17 章中的任意一章；预览使用独立的 `LaiAsaka_AsakaSave_preview` 存档槽，不写主档。它是“看后段剧情”的入口，不代替正常推进。
- **未完成**：沙城本身的地图、沙城夜袭 FPS 关卡、TE/SE/HE/独行四个结局章节。计划树里的 `end_te/end_se/end_he/end_lonely` 目前只是节点占位，不会进入剧情。
- 因此“能玩到结局”这一条尚未达成；下一步必须先做沙城大区/夜袭与结局章节，再谈终局。

---

## 1. 章节节点字段

```js
{
  speaker, text, next, end,
  effects,              // 进入节点时结算一次
  choices: [{
    text, next, tone,
    requires,           // 条件，不满足时显示锁定与原因
    effects,
  }],
  timeLimit: 9,          // 秒；选择出现后开始计时
  timeoutNext: '...',    // 沉默/没回答分支
  timeoutEffects,        // 超时也要写入的好感/flag/物品
  rhythm: { character, title, duration, requires },
  summaryText,
}
```

章节级字段：`requires`、`summary`、`autoSaveNode`、`voice`。

---

## 2. 效果（effects）

| 字段 | 语义 | 落地位置 |
|---|---|---|
| `flags` | 剧情分支标记 | `AsakaSave.data.flags` |
| `affection` | 好感增量；玩家只看到定性词 | `AsakaSave.data.affection` |
| `party` / `leaveParty` | 入队/离队 | `partyRoster` |
| `credits` | 主模式信用点增减 | `AsakaSave.data.credits` |
| `home` | `{purchased, price, debt, node}` 住所状态 | `AsakaSave.data.home` |
| `planNode` | 点亮计划树节点 | `AsakaSave.setNode` |
| `stats` | 长期属性（Aselevel/技能经验） | `AsakaSave.data.attributes` |
| `compatibility` | 角色默契值 | `AsakaSave.data.compatibility` |
| `abilities` | 技能/技巧解锁 | `AsakaSave.data.abilities` |
| `items` | `[{table,id,qty}]` 实物 | `giveStoryItems` |
| `mission` | `'id'` 或 `{start,advance,complete}` | `MissionSystem` |
| `rhythm` | 音游配置 | `RhythmGame` |
| `command` | `{name,args}` 显式函数调用 | `GameApp.storyCommand` 白名单 |

> 好感永远不在 UI 显示具体数值；结算只显示“稍微在意 / 好感上升 / 有点疏远”等定性词。

---

## 3. 条件（requires）

```js
requires: {
  flags: { recruited_kate: true },
  notFlags: { ... },
  affectionMin: { lingna: 1 },
  affectionMax: { ... },
  party: ['kate', 'lingna'],
  items: ['asaka_deed'],
}
```

不满足时选择按钮显示锁定与原因；章节级 `requires` 不满足会弹出“继续口”，不会硬跳剧情。

---

## 4. 负面状态闸门

进入剧情前 `GameApp.canStartStory(chapter)` 检查：

- 是否倒地/重伤；
- `status.effects` 中 `content.effects.*.positive === false` 的持续状态（流血、骨折、疼痛、失明、玻纤等）。

被挡下时世界暂停，弹窗提示具体状态，并提供：

- **状态已处理，继续** → 重新检查并接上同一章节；
- **暂时离开** → 恢复世界，剧情入口不消耗。

---

## 5. 语音三接口

`story.js → _speak()` 固定优先级：

1. `node.voice.audio` / `node.audio`：本地音频文件；
2. `app.storyTtsEndpoint`：远端 TTS（POST `{text,speaker,voice,lang}`，返回 `{url}`）；
3. 浏览器 `SpeechSynthesis`（当前默认）。

同一个节点只自动播一次；**不提供“重新听”**。旁白默认不朗读，角色台词默认朗读。

**据点里的好感分层语音**：`home.js` 的 `AFF_GREET` 是另一套“见面/靠近”台词，按好感档位变化，由 `HomeScreen._speak()` 走浏览器朗读兜底（受 `story.voice` 开关控制）。它**不是**抚摸语音（`_petText`），两者互不替代：`AFF_GREET` 是打开角色面板时的问候，`_petText` 是摸头/摸耳羽/摸尾巴/握手时的反应。

---

## 6. 结算阶段（音游）

- 入口：节点 `rhythm: { character: 'lingna'|'kate'|..., duration }`。
- `RhythmGame`：四轨 D/F/J/K（移动端可点按键），音符速度与复杂度随**氛围值**实时上升。
- **默契值**是长期属性，写入 `AsakaSave.data.compatibility[角色]`。
- 角色舒适区不同：
  - 玲娜：偏好快节奏；氛围过低会掉默契，慢太久可中断；
  - 凯特：先慢后快；氛围过快去点她收益下降、失误惩罚更重。
- 默契/氛围过低会提前中断；结算框显示命中/失误/连击/本次默契/氛围/评价词与一句话。
- Q 版图依赖：`assets/chibi/<角色>.png`，缺失时用首字占位，不影响逻辑。
- **触发原则（硬规则）**：音游 = **个人献礼**，不是音乐播放器，也不是好感到了就自动播。它只能由**个人线**里的 `rhythm` 字段在以下三个条件同时成立时触发：
  1. **高好感**：`affectionMin` ≥ 20（个人线进入门槛是 12，献礼门槛是 20）；
  2. **先提出请求**：节点前必须有一段“愿不愿意把今晚交给我/如果你不愿意，我们就到这里”的台词，不能由环境或第三方代提；
  3. **双方同意**：请求之后要有一个明确的同意选择（带 `timeLimit` 的“继续 / 停下”，超时视作停下）。
  - 门槛写在**选项的 `requires`** 与 **`rhythm.requires`** 两处，缺一不可；
  - 选项文本是“牵她回屋，把门关好”这类明确的献礼请求，不是“听她说话”“接上电源”；
  - 场景必须是个人线里、私密、没有战斗与第三人在场的收束时刻；共通线、战斗前夜、公共街头、任务途中不放音游。
  - 不满足时选项锁定，章节走“停下/就到这里”分支，不弹音游。
- **个人线（当前实现）**：`asaka.kate_route` / `asaka.lingna_route`（`affectionMin ≥ 12`，从据点战术板进入）；`asaka.yukino_route`（`common_route_done` 后主动去大陆银行总经理办公室进入，付费交易制，不靠好感）。线内是暧昧→爱情（或交易）的多段选择，最终以音游收束。
- **尺度**：这是健康向的爱情描写，不是色情。音游在设定上代替最亲密的演出；界面必须明确标注「本段为音游代替演出，代替原 NSFW 内容；不含露骨描写或画面」，只保留呼吸/节拍文案。露骨描写与画面不出现。

---

## 7. 任务

- 定义表：`content.missions`（`title/chapter/desc/stages/waypoint/category`）。
- 状态：`AsakaSave.data.missions = { current, active:{id:{stage}}, done:{id} }`。
- 左上角只显示当前主线：所在章 + 标题 + 当前阶段；点击进入任务页。
- 任务页：只列**已接到 / 已完成**的任务、阶段勾选、描述、小地图标记；未开始的主线留在计划树，不在任务页剧透；**没有二游式奖励**。
- 主模式的 `TaskSystem` 不再显示 Straight 的击杀/搜刮任务。

---

## 8. 存盘

- 两类：`latest`（退出前最新状态）与 `keyframes`（关键节点）。
- 存储介质：浏览器 `localStorage`（`LaiAsaka_AsakaSave_v2`），不是服务器。
- 剧情演出中途不写盘：`AsakaSave.suspend=true`，节点 effects 只改内存；章节结束 `onStoryEnd` 先解除挂起，再写 flags/队伍/关键节点。
- 章节开始不写盘，只有里程碑章节结束（接头/买房/第一晚/沙城之前）写关键节点。
- 退出（关闭页面 / 回主菜单 / 行动结束）→ `saveLatest({notify:true, force:true})`，即使演出中途也强制落盘，右上角亮退出存档图标；
- 切后台/锁屏 → `saveLatest({notify:false})` 静默写，不刷新图标；
- 新档只在 `prologue_start` 写一次，序章中途不再每个章节都写。
- 普通继续游戏**直接使用当前 data**，不再 restoreLatest；每次进入现场/章节结束/退出仍写 latest 与 `flow.anchor`（地图 + 坐标）。
- 入队/任务/买房等硬进度 `save({force:true})`；旧档丢失队伍按 flags/章节记录补回，已写 `ally_dead_<id>` 的不复活。

---

## 9. 当前边界（后续内容层）

已实现：

- 剧情机制、任务、结算音游、语音三接口；
- **主世界 3D 现场**：480m 城北街区（道路/建筑/招牌/路灯/摊位/平民）、可进入的住所/土地管理部/神庙/**大陆银行城北支行**室内、实体家具与交互站点、跟随入队的凯特/玲娜；
- **序章四章 + 第一章至沙城之前**：
  - `asaka.monologue → asaka.meet → asaka.purchase → asaka.firstnight`（序章）；
  - `asaka.first_deployment`（据点大门首次触发：第一次出击简报）；
  - `asaka.after_first`（首次出战成功回据点触发：第一次回来的违和与工厂线索）；
  - `asaka.factory_brief`（据点大门触发：NF-17C 工厂突袭计划，选择潜入/强攻/断电）；
  - `asaka.factory_after`（工厂 raid 成功回据点触发：女儿的画册、货运单与银行编号）；
  - `asaka.bank`（城东大陆银行站点触发：雪乃、主人电话、画册编号交易）；
  - `asaka.buwen`（城东废车场站点触发：布雯·叶的杀/放/收编）；
  - `asaka.krona`（城南检查线告示触发：陲延镇、黑奈契、沙城雪夜）；
  - `asaka.before_sandcity`（据点终端触发：最后一夜、强攻/回头/先探再打）。
  - **个人线**：`asaka.kate_route` / `asaka.lingna_route`（好感 ≥12 时，从据点战术板进入；暧昧→爱情的多段选择，最终以音游“个人献礼”收束）；`asaka.yukino_route`（公共剧情结束后，主动去大陆银行找雪乃，付费交易制）。
  阶段仍由 `AsakaSave.data.flow.stage` 记录，新章节只写 flags/任务，不改 `flow.stage`；
- 住所：大箱子（仓库网格）、终端（CP/Assee/任务/存档）、战术板（角色面板）、床（休息）、大门（去街区 / 出战准备）；
- 出战大地图：插入区、目标点、敌情、自由拖拽队友、角色/战术、阵型模板、建筑内落点校验；AI 从仓库自行挑枪；
- 神庙：Assee 供奉（普通/全图广播）、Prazer 选择、普勒语祷词、概率 Prazing 技巧；技巧的实战数值在 `content.prazing[*].combat`；
- 区域控制：`ASAKA_SITES.deployRegions` 定义控制区/中立区/敌方领区；容器与 Assee 只生成在敌对领区，安全区只阻止追击不挡子弹；
- 缴获物回住所自动入仓（安全箱除外），物品 `belongsTo` 记录归属，BagUI 显示归属；
- 队友战死永久退队（`partyRoster/partyGear/party` 移除）；
- 角色面板：Q 版立绘 + 基础/身体/技能/Prazing/默契分栏，默契显示数值，好感只给定性；
- 新档：4 模板 + 自定义，开局锁定游戏性设置（`lockedGameplay`）；
- 抚摸（好感为负时禁止；不改变好感）；
- 队友装备交给/拿回与仓库武器建议（物品保持 single instance，不复制）；
- 出战准备：480×480 城北街区地图 `maps/asaka_city.json`，插入区/目标点/敌情/区域控制/自由站位；
- 城北战区平民：无武器、非敌对、靠近会逃跑；
- 战后回据点短对白、技能经验小幅成长。

### 9.1 新章节触发点（当前实现）

| 章节 | 入口 | 前置 | 结束落点 |
|---|---|---|---|
| `asaka.first_deployment` | 据点大门（第一次交互） | 任务 `first_deployment` 阶段 0 | 任务推进到阶段 1 |
| `asaka.after_first` | 首次出战成功、回据点 | `missions.done.first_deployment` | 开启 `factory_job` |
| `asaka.factory_brief` | 据点大门（工厂线索出现后） | `flags.factory_lead` 且未见本章 | 任务推进到阶段 1；大门出现“按计划出击” |
| `asaka.factory_after` | NF-17C raid 成功、回据点 | `flags.factory_done` | 开启 `bank_job` |
| `asaka.bank` | 城东「大陆银行 · 城北支行」站点 | `flags.bank_lead` | 开启 `buwen_job` |
| `asaka.buwen` | 城东「废车场」站点 | `flags.buwen_lead` | 开启 `krona_job` |
| `asaka.krona` | 城南检查线告示牌 | `flags.krona_lead` | 开启 `before_sandcity` |
| `asaka.before_sandcity` | 据点终端 | `flags.before_sandcity_ready` | 写 `before_sandcity` 关键节点 |
| `asaka.kate_route` | 据点战术板（好感够时） | `affectionMin.kate ≥ 12` 且未见本章 | 写 `kate_line` 节点 |
| `asaka.lingna_route` | 据点战术板（好感够时） | `affectionMin.lingna ≥ 12` 且未见本章 | 写 `lingna_line` 节点 |
| `asaka.yukino_route` | 大陆银行室内「总经理」站点 | `common_route_done` 且未见本章 | 写 `yukino` 节点 |

> 新章节只写 flags 与任务，不改 `AsakaSave.data.flow.stage`；读档时 `continueAsaka` 按 flags 补挂缺失任务。工厂 raid 由 `GameApp.startAsakaRaid('factory')` 进入主线地图 `factory_slice`，Boss 为 `boss_nipsel_leader`；办公室目标完成后需取货运单，从南门撤离才写入 factory_done。个人线不影响主线攻占进度，可在进入沙城之前反复从战术板/银行进入。雪乃线是付费交易，不靠 `affection`。

仍是后续：

- **沙城夜营 / 夜袭 / 四结局**：`before_sandcity` 之后的内容尚未写；当前主线停在“去不去沙城”的决定。
- 动态占点/夺取控制区、AI 之间换装协商；
- 手绘城市/室内美术资产（当前是程序化街区 + SVG Q 版占位）；
- 角色语音文件（当前为浏览器 TTS）；
- Prazing 技巧的更多情境触发与祈祷语分支。

---

## 10. 给内容创作者 / 其他模型的编写契约

> 写剧情、任务时只改**数据文件**，不要改播放器逻辑。  
> 数据文件：`src/story/asaka.prologue.js`（章节）、`src/content.js` 的 `MISSIONS` / `PRAZING`、`src/story/asaka-plan.js`（计划树节点）。

### 10.1 一章剧情的最小骨架

```js
'asaka.chapter_xxx': {
  id: 'asaka.chapter_xxx',
  title: '第 X 章 · 标题',
  start: 'n01',
  autoSaveNode: 'base_purchased',       // 必须是 AsakaSave.KEY_NODES 里的节点
  requires: { party: ['kate', 'lingna'] }, // 可选，进入条件
  summary: { title: '结算标题', text: '结算回览文字' },
  nodes: {
    n01: {
      speaker: '凯特',
      text: '台词。',
      next: 'q01',
      effects: {
        flags: { chapter_x_started: true },
        mission: { start: 'chapter_x_main' },
      },
    },
    q01: {
      prompt: '限时问题。',
      timeLimit: 8,
      timeoutNext: 'q01_silent',
      timeoutEffects: { affection: { kate: -1 } },
      choices: [
        {
          text: '回答。',
          next: 'n02',
          tone: '坚定',
          requires: { affectionMin: { kate: 2 } },
          effects: { affection: { kate: 1 }, flags: { answer_a: true } },
        },
      ],
    },
    end: { text: '结束。', end: true, nextNode: 'base_purchased', summaryText: '回览。' },
  },
},
```

硬规则：

1. 所有 `next` / `timeoutNext` / `nextNode` 必须指向存在的节点或计划树节点。
2. `end:true` 的节点必须写 `nextNode`，且 `nextNode` 要在 `AsakaSave.KEY_NODES` 白名单里。
3. 好感变化只写 `affection`，**不要在文本里写具体数值**；UI 只显示定性词。
4. 需要“沉默/没回答”的分支就写 `timeLimit + timeoutNext + timeoutEffects`，不要用假的选项。
5. 不要在一个节点里同时写 `rhythm` 和 `choices`；音游节点应单独放，节点后接 `next`。音游是**个人献礼**：只能放在个人线里，`requires.affectionMin` ≥ 20，且必须由“请求 → 同意”两级选择到达（同意用 `timeLimit`，超时视作停下）；禁止把音游挂到共通线、第一晚、“接电源/听音乐/普通交谈”上。
6. 语音字段：`voice: { audio:'assets/voice/xxx.ogg', tts:'browser', rate, pitch }`；没有文件就用浏览器朗读，不要写“重新听”按钮。
7. 章节文本只写 **Asaka**，不要写“阿萨卡”。

### 10.2 效果白名单

| 效果 | 写法 | 落地 |
|---|---|---|
| flag | `flags:{k:v}` | 存档 flags |
| 好感 | `affection:{kate:1}` | 存档 affection |
| 入队 | `party:['kate','lingna']` | partyRoster |
| 离队 | `leaveParty:'buwen'` | 移除 |
| 物品 | `items:[{table:'weapons',id:'ar556',qty:1}]` | giveStoryItems |
| 属性 | `stats:{aselevel:1.2, skillExp:10}` | attributes |
| 默契 | `compatibility:{lingna:2}` | compatibility |
| 能力 | `abilities:['prazing:cat_step']` | abilities |
| 信用点 | `credits:-2600` | credits |
| 住所 | `home:{purchased:true, price:2600}` | home + base_purchased |
| 计划树 | `planNode:'base_purchased'` | setNode |
| 任务 | `mission:'opening_meet'` 或 `{start,advance,complete}` | MissionSystem |
| 音游 | 节点字段 `rhythm:{character:'lingna',duration:28}` | RhythmGame |
| 函数 | `command:{name:'giveStoryItems',args:[...]}` | GameApp.storyCommand 白名单 |

`command` 只允许：`setPlanNode/addCredits/startMission/advanceMission/completeMission/giveStoryItems/setStoryFlag/openHome/startMatch`。  
不要在剧情数据里写任意函数名；不在白名单会被拒绝并警告。

### 10.3 条件写法

```js
requires: {
  flags: { recruited_kate: true },
  notFlags: { betrayed: true },
  affectionMin: { kate: 2 },
  affectionMax: { kate: 10 },
  party: ['kate'],
  items: ['asce_core'],
}
```

条件不满足时：
- 选择支显示锁定与原因；
- 章节级条件走 `story-gate` 弹窗，玩家可以在处理后点“继续”，不会消耗剧情。

### 10.4 任务定义

```js
chapter_x_main: {
  title: '任务名',
  chapter: '第 X 章 · 标题',
  category: 'main',
  desc: '任务描述。',
  stages: [{ text: '第一步' }, { text: '第二步' }],
  waypoint: { x: 0, z: 44 },   // 可选
},
```

- 任务阶段由 `startMission / advanceMission / completeMission` 推进；
- 左上角只显示 `missions.current`；任务页显示 all；
- 任务没有二游奖励；需要发物品/信用点就在剧情 `effects` 里写。
- 主模式任务不要用 `TASKS`（那是 Straight 的击杀/搜刮任务）。

### 10.5 角色资源路径

- 标题大厅背景：`assets/lobby-bg.jpg`（优先），缺失时尝试 `.png`，再缺失走 CSS 渐变。
- 据点背景：`assets/home-bg.jpg`。
- Q 版立绘：`assets/chibi/kate.png`、`assets/chibi/lingna.png`、`assets/chibi/buwen.png`；缺失时用首字占位。
- 语音：`assets/voice/<chapter>/<node>.ogg`（可选）；未放文件时自动走浏览器 TTS。
- 所有路径都是相对 `index.html` 的站点根路径。

### 10.6 存档位置

- 浏览器固定槽：`localStorage['LaiAsaka_AsakaSave_v2']`（主模式）与 engine 的 Straight 存档键。
- 不提供运行时“导入/导出”按钮；读写在固定键上完成。
- 自动保存只在里程碑由 `AsakaSave.saveKeyframe` 写；退出存档由 `GameApp` 写 `latest`。
- 主菜单退出/行动结束/关闭页面会点亮右上角“退出前状态”图标；切后台/锁屏使用 `notify:false` 静默写，不刷图标。
