# Changelog

## 2026-12-19 · 第 37 轮角色与工厂

- 五位角色换用带 UV、独立表情和分层发束的 Blender 模型。背包可旋转并近看。
- NF-17C 扩建至 280 米见方，新增双侧检修廊、北线分拣站、联锁、蒸汽与备用授权。
- 调整外骨骼防护，盾牌可以反弹定时投掷物和削弱正面爆炸。修正车辆爆炸损伤与结构归零后的撤离。
- 验证方法与实机待测项见[第 37 轮交接](../target/37-角色与工厂.md)。

## 2026-12-19 · 第 36 轮角色网格与驾驶

- 接入四名角色与普通守卫的 Blender 模型，沿用关节动作和装备挂点。
- 外骨骼按供电状态助力，盾牌分别显示盾体和观察窗耐久，支持击穿。修复重伤治疗后部位仍显示零值的问题。
- 载具换用第一人称座舱，新增移动端驾驶按键、机枪弹链装填、乘员视窗受击与撞击伤害。

## 2026-12-19 · 第 35 轮日间工厂与战局装备

- Straight 新增日间转运枢纽、区域名、载具、终端和北线撤离。队友寻路和搜刮识别楼层。
- 调整头盔命中、队友死亡回放、弹药拖放、盾牌与头显。修复切后台和离场后的拖拽残影。
- 新增龙息喷流、玻纤落地溅射、低概率枪械故障与排障动作。

## 2026-12-19 · 第 34 轮战局与工厂转运站

- 修复视野变化中断战局更新的问题，持续顶墙不再主动挪位。
- 主模式工厂加入南场转运站、东库横桥、主楼屋顶通路与桥下监控。调整检修梯和巡逻路线，增加金属表面与工业结构细节。
- 市场品名按价值等级着色，补齐贵重物图形和装备预览后备图。护具命中改用分层线稿及破损标记。
- [验证、限制与后续复测](../target/34-战局停帧与转运桥.md)。

## 2026-12-19 · 第 33 轮工厂巡逻与装备交互

- 工厂摄像头可被射击破坏。报警会放出两台巡逻机器犬，EMP 能中止追击或摧毁它们。
- 弹道检查护具模型的实际交点。靶场可开启横移，射击车轮、履带、旋翼传动和雷达会影响靶标行为。
- Straight 失败后可先看结算，再展开战斗明细。小队记录可折叠，回放增加移动和侧倾反馈。
- 修复反向换装和背包收纳后格子归属异常，跨库存保留嵌套位置、已装配件、弹链与物权。
- [验证和已知限制](../target/33-工厂巡逻护具与库存.md)

## 2026-12-19 · 第 32 轮工厂警戒、装备与回放

- 主线工厂调整排水口、二层梯道和检修桥。持续进入摄像头视野会暴露位置并招来增援，断电和电磁干扰能中止扫描。
- 外骨骼和防爆盾使用特殊装备槽，可与护甲同时穿戴。盾窗单独损坏。恢复面罩格，限制近战槽，调整换弹开镜和榴弹装卸。
- 增加开局图像解码进度、商城数量确认、队友战报与回放入口、靶场载具靶标。闪光弹与震撼弹定时引信从 1.8 秒调至 2.8 秒。
- [本轮验证和限制](../target/32-工厂警戒装备与回放.md)

## 2026-12-18 · 第 31 轮手部动作、门禁与图标

- 增加伸手搜取、持卡和医疗动作。拉栓和泵动带动可动零件。
- 工厂和银行检查携带卡片，东门升起途中可以取消。
- 新增三张透明图集和随配件变化的武器缩略图。验证与限制见[第 31 轮交接](../target/31-手部动作门禁与图标.md)。

## 2026-12-18 · 第 30 轮弹药、动作与靶场

- 商城按口径选弹、按盒购买。仓库扩至 800 格，卖出支持全选。枪与弹匣按连续发射顺序合堆。
- 手动枪加入操作循环，半自动响应点按。增加遮眼、拍火、失衡动作和撞击反馈。调整闪光、面罩裂纹、燃烧与 Boss 导弹。
- 行为轮盘与投掷、医疗共用操作。附近物品与 HUD 可以调位置、透明度。靶场可换枪、换弹种并单独设置人偶。
- 验证记录和实机待测项见[第 30 轮交接](../target/30-弹药动作与靶场.md)。

## 2026-12-18 · 第 29 轮操作、交战与弹匣

- 设置中可改键、拖动触控键并调节大小与透明度。默认 B 开关背包，K 灭火或拔除，/ 打开行为轮盘，= 切换倍率。
- 增加三款变倍镜、轻量护具和曳光弹。弹匣网格可点选连续几发，拖入背包或丢弃。
- 调整 Moments 警告期、护具破裂、霰弹分布、屏息与喘息、战局提示排队、热像画幅、手部动作及爆炸火焰。
- 复测、参考资料及未验收范围见[第 29 轮交接](../target/29-操作交战与弹匣.md)。

## 2026-12-14 · 第 28 轮战局交互

- 重装和特种券保证至少一槽携带特殊弹种。修复布雯队友技能误锁玩家装备，换券前恢复遗留拟载。
- 降低 AI 交替转向，热像十字回到画面中心，死亡回放复用实时第一人称模型。重排触屏按键，移除剧情框头像。
- 验证范围与待测项目见 [第 28 轮交接](../target/28-制式券与战局交互.md)。

## 2026-12-13 · 第 27 轮阶段收尾

- 拟载改为临时库存实物，存档保留原装备树。切换配装前检查仓库空间，修复满仓损失和自身堆叠。主模式撤离收益记入据点账户，工厂缺单不再推进，回据点保留剧情。
- 修复回放计时、同帧特效、姿态和面罩显示，以及双人排练的暂停、重试与多指释放。保留原有主模式存档格式。
- 涉及 game、inventory、bagUI、engine、replay、raid、home、story、rhythm、界面和测试。最终 Node 172/172，浏览器模块验证及未验项目见 [第 27 轮](../target/27-阶段收尾与验收.md)。

## 2026-12-13 · 低姿态翻越、城北占领和工厂线索

- 蹲卧、滑铲和翻滚时不再自动登上矮障碍。城北规划板显示占领圈、收益和到最近撤离点的直线参考。修复哨点改名和重复奖励。
- 工厂三条路线统一交代取单与撤离目标。画册去向不影响携单去银行，结算不再断言角色死亡。
- 涉及 game.js、asaka/deploy.js、story/asaka.prologue.js 和 content.js。沿用原存档。测试和未验范围见 [第 26 轮](../target/26-姿态与城北规划板.md)。

> 规则：每次改动都写“日期 · 标题 / 原因 / 文件 / 验证 / 兼容性”。
> 不要只写“修复 bug”，要写清楚**旧行为、新行为、为什么**。

## 2026-12-13 · 手机预览、面罩与姿态

- 背包恢复自身角色预览。贴边拖动自动滚动，横向移到格外空白处松手丢弃。详情格按装填顺序显示弹药，可直接取出下一发。
- 在设备面板或用 F7 掀放面罩。前方受击按面罩状态结算，耐久损失会留下裂纹。F6 翻下头显后开启白热。修正侧瞄方向，更新耦合防御、部分装备音效和护具说明。
- 疾跑按蹲滑铲，按趴翻滚。姿态和子弹命中部位跟随关节。未知势力可混编人类和 Prazer。普通狙击手重新瞄准，熟练队友稳定后缩短点射间隔。
- 涉及 game、engine、ai、bagUI、hud、角色外观与内容表。沿用原库存与存档结构。验证和未完成项见 [第 24 轮交接](../target/24-装备与姿态.md)。

## 2026-12-13 · 人物志与 Assee 对消

标题改用原创场景图，加入可翻阅的人物志、四人对话头像与角色分段动作。以前面罩只能掀起，现在可从装备栏收纳。无人机不再沿用身体倾斜，小队指令可点名，Assee 对消增加可选的脉冲互动。保留旧库存字段。147 项测试通过，完整战局与手机体验仍需实机。详见 [交接 23](../target/23-人物志与对消.md)。

## 2026-12-12 · 小队与画册

- 旧版普通队友接不到设置指令，一声响可能触发两级反应，烧掉画册后仍要求带上画册。
- 本轮加入本地待命与归队、区域报点、绷带交接和归属选择，调整 Moments 重复事件、面罩并行动作、肢体步态、热像与角色页。画册三条路径共用已取出的单据。
- 代码涉及 src/squad.js、ai.js、action.js、game.js、bagUI.js、engine.js、thermal.js、home.js、title.js、story/asaka.prologue.js 与 index.html。沿用既有存档字段。
- 验证范围和实机清单见 [交接 22](../target/22-小队与角色呈现.md)。


---

## 2026-12-12 · 热像黑屏修复

**原因**
- 热像合成 shader 的镜片判别写成了 `smoothstep(uLensR, uLensR*0.975, dist)`（edge0 > edge1），在部分 GPU 上未定义，镜片内被判为黑色；头盔晕影同样写反。
- 环境温度下限 0.10 在有雾的热像通道里接近纯黑，没有热源时什么也看不见。

**新行为**
- 镜片内改为 `1.0 - smoothstep(0.975R, R, dist)`；头盔晕影改为 `1.0 - smoothstep(0.30, 0.92, dist)`。
- 环境温度下限 0.42，浅色/深色材质仍有层次；热像通道异常时保留 10% 主画面亮度兜底；镜片外保留 20% 正常画面。

**文件**
`src/thermal.js`。

**验证**
- `node --input-type=module --check < src/thermal.js` 通过；未实机。

---

## 2026-12-12 · 第十二轮：联机改 3D、真实枪名、制式券分层、AI 卡死

**原因（用户反馈）**
- 联机大厅不应是 2D，要和 Straight 一样进 3D 战斗。
- 有原型的枪全部改回现实名（自己命名的除外）。
- 四档制式券要有明显差异，特种券不能发垃圾枪。
- AI 会挤在一起、犹豫、不开枪，疑似不换弹/没弹匣/不压弹。

**新行为**
- 删除 2D `arena.js`；联机“开始”直接 `startMatch('field')`，`_attachOnlineMatch()` 把房间名单变成 3D 实体（PVP 同队/敌队，PVE 队友），并设 `NetGame.setLocalPose()` / `damagePlayer()`。
- 枪名：Glock 17 / M1911A1 / S&W M686 / MP5A3 / UMP45 / VSS Vintorez / AKM / SVD / M870 / M32 MGL / M107 / M2HB / M240B / Mk18 CQBR；描述与剧情文案同步。
- 制式券四档武器池按定位拆分，特种只发 Zanta-STER/M107/M32/Bricker/M240B。
- AI：同阵营分离、生成时补弹匣/补满弹链、备弹至少 4 个弹匣；弹尽时换副武器→拔刀→脱离。

**影响文件**
`src/game.js`、`src/ai.js`、`src/content.js`、`src/locale/zh-CN.js`、`src/story/asaka.prologue.js`、`src/title.js`、`src/straight/lobby.js`、`src/straight/netgame.js`、`src/straight/arena.js`（删除）、`docs/target/20-联机3D与枪名-制式券-AI卡死.md`（新）、`docs/target/README.md`。

**验证**
- 已发布副本后执行：语法检查 11 个改动文件全过；straight-net 12/12；ai 20/20；content+inventory 8/8。
- 未跑完整 125 条（缺 game.js/Three.js 运行环境）；未实机。

---

## 2026-12-12 · 第十一轮：AI 队友提示词/演出、可选朗读、剧情延展

**原因（用户澄清）**
- 朗读应独立可选：浏览器朗读或自定义语音模型，不属于 AI 队友。
- AI 队友要有初始提示词、能读剧情参数、回复里能给自己安排动作/表情，整体可选。
- 未禁用的剧情里，AI 可读取刚发生的行为/数据并申请/实现延长对话。
- 所有 AI 回复必须带不可消除的“未经审核的 AI 生成内容”警告。

**新行为**
- `GameApp.speak()` 统一朗读；设置拆成独立「朗读（可选）」组，明确“关闭朗读”后不再回退浏览器。
- `NpcDirector.buildInitialPrompt()`：角色档案 + 章节/节点/好感/旗标/角色表/最近行为 + 玩家初始提示词。
- `generateReply()` / `extendStory()`：结构化 JSON（台词 + 动作 + 表情），动作/表情白名单；无 API 时本地模板，无信号时不硬编造。
- 动作作用到头/手臂/蹲伏/后撤；对话输入、AI 队友指令按钮（跟随/守点/掩护/压制/撤退）走同一套 `order()`。
- 剧情延展：默认开启、可关；每章最多 2 次、同节点一次；先申请再显示；章节/节点 `aiNpc:false` / `aiExtend:false` / `noAiNpc:true` 完全跳过。
- 警告：剧情面板固定警告条（无关闭）、小队聊天 `AI·未经审核`、朗读前强制警告句。

**影响文件**
`src/ai/npcDirector.js`、`src/ai/index.js`、`src/story.js`、`src/game.js`、`index.html`、`tests/ai-story-extend.test.mjs`（新）、`docs/target/19-AI队友与剧情延展.md`（新）、`docs/target/README.md`。

**验证**
- `node --test tests/ai-*.test.mjs`：41 条通过（含新增 5 条）。
- 未实机：真实 API、动作/表情观感、剧情延展面板。

---

## 2026-12-12 · 第十轮：热像真实投影、G1 弹道、Straight 联机、AI 队友

**原因（用户反馈）**
- 热成像还是“贴纸”，要真实模型投影。
- Straight 要联机（PVP/PVE），可扩展、有 UI、支持脚本。
- Moments 攻击欲望过高、见人就打，要像北约小队一样交替掩护。
- 枪械数值/射速要仿真，AR556/SR762/LMG-556 改名；改装要有代价；数值改进度条。
- 弹药详情不要“冲压/等级”，要焦耳；初速/下坠没实现就实现。
- 画质/模型精度要可调，移动端太卡。
- 主模式要能通过 API 载入 AI NPC 队友；朗读要可选语音模型。

**新行为**
- `src/thermal.js`：真实网格第二渲染通道 + 深度遮挡 + 按部位温度 + 镜片合成；删除剪影克隆与 canvas 滤镜。
- `src/ballistics.js` + `_raycastBullet`：G1 阻力存速、飞行时间、重力下坠；伤害用到达距离实际存速。
- 弹药/武器详情：焦耳、初速、BC、mm 侵彻、0~500m 弹道表；武器数值改进度条；标题不再打 L0~L5。
- 武器数据：Zanta-16A（M4A1）、Zanta-STER（SV-98）、Bricker（M249）；新增 9×39、7.62×51 弹药与对应弹匣；`docs/dev/real-weapon-data.md` 记录来源。
- `src/straight/`：协议/传输/模式/NetGame/大厅/竞技场/脚本 API；入口在 Straight 大厅「联机」。
- `src/ai/` + 设置组：OpenAI 兼容 AI 队友、本地模板回退、浏览器/远程 TTS。
- Moments：6 秒一轮的交替掩护，最多 2 人推进，其余压制/据守；推进途中不开火；空手目标只警告。
- `src/quality.js` + 设置「模型 / 画面精度」：像素比/阴影/球体细分/装饰件分级。

**影响文件**
`src/game.js`、`src/ai.js`、`src/bagUI.js`、`src/inventory.js`、`src/content.js`、`src/engine.js`、`src/locale/zh-CN.js`、`src/thermal.js`（新）、`src/ballistics.js`（新）、`src/quality.js`（新）、`src/straight/*`（新）、`src/ai/*`（新）、`index.html`、`tests/*`、`docs/target/18-真实弹道-联机-AI-热像.md`（新）、`docs/dev/real-weapon-data.md`（新）。

**验证**
- `node --test tests/ballistics.test.mjs tests/content.test.mjs`：12/12 通过。
- `node --test tests/straight-*.test.mjs tests/ai-*.test.mjs`：66/66 通过。
- `node --test tests/*.test.mjs`：120/120 通过。
- 顺带修正 `tests/staging.test.mjs` 的过期假设（factory_after 已迁移，改测 asaka.opening）。
- 所有改动文件 `node --input-type=module --check` 通过。
- 未实机：热像 GPU 开销、联机大厅布局、AI 队友生成、TTS 在移动端的播放。

---


**原因（用户反馈）**
- 热成像瞄具是固定大圆圈，黑蒙版挡按钮，白热不明显，距离离谱，敌人边缘进出闪烁。
- 武器数值是否合理；物品描述不严肃。
- 一拳能打死全装队长；反器材步枪打胸却只倒地、慢慢流血死。

**新行为**
- 热成像镜片缩到 50vmin，z-index 降到 25（HUD 30 之上仍可见按钮）；头盔层 z24。
- 白热滤镜加强；瞄具热像 42m、头盔 30m；距离 12% 回差；LOS 3/5 分数消除边缘闪烁。
- 武器价格重调（SR762 14000/L4、AM50 42000、HMG50 30000 等）；武器/弹药/护甲/背包/投掷物描述改成装备卡口吻。
- `PART_MAX_HP.head` 60→90；近战对硬质头盔/插板吸收 60%+7%/级（上限94%）。
- `isDead()` 增加胸腔/腹腔结构性摧毁：12.7mm 打胸立即死亡，不再只倒地等流血。

**影响文件**
`src/game.js`、`src/combat-constants.js`、`src/home.js`、`src/content.js`、`src/locale/zh-CN.js`、`docs/target/17-热成像收束与伤害模型.md`（新）、`docs/target/README.md`、`docs/wiki/Combat-And-Health.md`。

**验证**
- esprima 解析 `src/**/*.js`：0 error。
- 未实机；Node 测试在 guest 里仍挂起。

---

## 2026-12-06 · 第八轮：剧情物品不进随机池 / 城北据点占领

**原因（用户反馈）**
- 门禁卡、画册、账本等剧情物品能从随机战利品里刷出来。
- 据点占领基本没实现，区域控制只有“安全区/敌对区”静态层。

**新行为**
- `sketchbook` / `bank_ledger` / 两张 `keycards` 加 `storyOnly`；普通敌人战利品、Boss 战利品、容器价值品、市场列表/购买全部过滤。
- `sites.js` 新增 `outposts`（relay/depot/checkpoint）。清空半径 1.55 倍内守军后，站住 6–7s 自动占领。
- 占领写 `AsakaSave.data.outposts[id]='player'` 与 `flags.outpost_<id>`；所属区域变蓝、safe、非 hostile；站点变“已占领”；奖励 cp。
- 新增 `#outpost-status` 进度条：红色交火、蓝色占领中、金色完成。
- 战区光柱/小地图由 `_refreshOutpostObjective()` 指向下一个未占领点；战术板区域与目标点显示已占领状态。
- `outposts` 进入存档快照：战死读存档点会回滚到出击前控制状态。

**影响文件**
`src/asaka/sites.js`、`src/asakaSave.js`、`src/asaka/field.js`、`src/asaka/deploy.js`、`src/game.js`、`src/content.js`、`src/market.js`、`tests/outposts.test.mjs`（新）、`tests/asaka-save.test.mjs`、`docs/target/16-据点占领与剧情物品隔离.md`（新）、`docs/target/README.md`。

**验证**
- esprima 解析 `src/**/*.js`：0 error。
- 未实机；据点站圈、HUD、规划板颜色、存档回滚需要手机确认。
- Node 测试仍未跑成：guest 里 `node -e` 会挂住。

---

## 2026-12-06 · 第七轮：实机反馈修复（音游升层/热成像/队友换弹/剧情回顾等）

**原因（用户实机反馈）**
- 音游升层时新层音符突然出现，导致连续 miss。
- 暴露提示太吵；激光没电还能开；AI 头顶状态机文字多余；热成像瞄具整屏、能透大部分墙。
- 制式券武器池太窄、改装单调、4 档区分不明显；每把枪侧瞄设置不独立。
- 热成像仪安装入口在装备栏单开一格，不直观。
- 队友打空一匣后不换弹/不压弹，站着只放技能。
- 训练场 DEV 带到战局/主模式。
- 剧情第一人称拖动抖动；没有剧情回顾。
- EMP 在 1km 外引爆仍全屏白。
- 跳跃翻不过差一点的障碍；主模式死亡缺少“回到上一个存档点”。

**新行为**
- 音游：升层时把新层 2 秒内到判定线的音符标为 skipped，不再出现即 miss。
- 暴露 chip 删除；激光/战术灯电量耗尽不能开、自动关；AI 头顶状态牌不再生成。
- 热成像瞄具只在 ADS 镜片内白热；头盔热成像仍全屏；每 0.12s 做物理 LOS，墙会挡住热源轮廓。
- 制式券四档重做武器池/护甲/双主武器/配件数量与硬点；`_rollAttachmentsFor` 支持档位槽过滤。
- 每把枪侧瞄设置写入 `item.sideSightOn`，切枪独立恢复。
- 热成像仪改为 `helmetShell.subSlots.helmetMount`；背包详情显示“已安装头盔配件”，可拖入/拖出；旧槽自动迁移。
- 队友主/副武器补影子备弹；`_allyPrep`/低弹报点/换弹都读 `reserve + _aiReserve`。
- 训练场 `world.devMode` 只服务训练场；正式战局/主菜单只有 `?dev=1` 才显示 DEV；`_asceForce` 不再被 profile 调试开关带进正式局。
- 剧情相机把拖动增量累加成 look offset，不再每帧硬覆盖；新增“回顾”按钮（`L`）显示台词与选择。
- EMP/震撼弹白屏按距离衰减，EMP 有墙时再乘 0.12。
- 普通人攀爬高度 1.05→1.65m；1.5m 以下自动跨，1.5–1.65m 需跳跃。
- 主模式战败结果页新增“回到上一个存档点”，直接恢复 checkpoint 并续玩。

**影响文件**
`src/story/rhythm.js`、`src/game.js`、`src/ai.js`、`src/hud.js`、`src/story.js`、`src/story/staging.js`、`src/content.js`、`src/inventory.js`、`src/bagUI.js`、`index.html`、`tests/inventory.test.mjs`、`docs/target/15-实机反馈修复-第二轮.md`（新）、`docs/target/README.md`。

**验证**
- 全部 `src/**/*.js` esprima module 解析：0 parse error。
- `python3 tools/verify_static.py`：18/18 staging，rhythm 静态标记全 true。
- **未实机**；Node 在 guest 可 `--version` 但 `node -e`/`node --test` 会挂起，完整测试未跑成。

---

## 2026-12-05 · 第六轮：夜间地板/出战冻结/走火/音游验收/审计补课

**原因（用户实机反馈）**
- Straight 测试 raid 图夜里地板/网格像夜光；主模式反而更暗更像烘焙。
- 主模式出战卡在插入点，不能动不能操作，互动键还显示“开门”；加载很久；没有转场。
- 武器不受控制地自己开火/攻击。
- 音游（代 NSFW）是否完成？需要一个验证点。
- 审计/总裁决的剧情演出、体验、游戏性问题没有进入 Phase 0–3 设计。

**新行为**
- **夜间亮度**：世界地面记录 `baseColor`，按亮度 `0.16 + 0.84*light` 压暗；网格线不透明度降到 `0.02 + 0.46*light`，亮度 <0.22 时隐藏；现场换地面材质时同步基准色。
- **出战**：`_beginFieldCombat` 恢复 `world.resume()`；新增 0.6s「进入城北战区」转场；战斗态隐藏和平现场站点（开门/进住所/仓库）。
- **走火**：`InputSystem.releaseAll()` 在 pause/resume/blur 调用；所有按住按钮 `setPointerCapture`；交互键右移消除与开火键重叠。
- **音游**：v3 全屏 Canvas：6 轨、BPM 谱面、WebAudio 合成鼓/贝斯/铺底；固定音符速度；三层自适应难度（核心拍/八分/十六分与和弦）；氛围/默契/FEVER；命中震屏/闪屏/金青绿环/红色虚线 Miss；长按按轨道透视画不等宽四边形、按住脉冲；Q 版桌宠会呼吸/眨眼/跟拍/抬手/脸红/主动说话；设置含判定偏移/判定线/音符大小/音量/镜像/自适应。个人线 75s，DEV 90s。
- **剧情摆位**：`staging.js` 18 个剧本章节全迁，支持房间二楼与街区绝对坐标；`game.js` 旧分支只做旧档/预览兜底；`_gatherPartyForStory` 跳过已摆位的队友。
- **剧情演出**：`staging.js` 的 `shots` 已接进 `_animateStoryCast`，按 wide/close/two 切镜头；相机基准/分镜写到 `GameWorld`（不是 `GameApp`），否则读不到。
- **审计补课**：新增 `docs/target/13-审计缺口与阶段设计.md`；`06-重构路线图.md` 增加 Phase 1.5 体验层、1.6 持久世界、2.5 演出层/游戏性循环、Phase 3 审计回归。

**影响文件**
`src/game.js`、`src/engine.js`、`src/asaka/field.js`、`src/story.js`、`src/story/rhythm.js`、`src/story/rhythm-chart.js`（新）、`src/story/rhythm-audio.js`（新）、`src/story/staging.js`（新）、`src/story/asaka.prologue.js`、`tests/rhythm-chart.test.mjs`（新）、`tests/staging.test.mjs`（新）、`tools/verify_static.py`（新）、`docs/target/13-审计缺口与阶段设计.md`（新）、`docs/target/14-体验修复与音游验收.md`（新）、`docs/target/06-重构路线图.md`、`docs/target/README.md`。

**验证**
- esprima 解析全部 `src/**/*.js` 与地图 JSON：0 parse error。
- 音游验证：`?dev=1` → DEV 控制台 → `rhythm kate`。
- **未实机**；完整 `node --test` 仍因 bash guest QGA 通道失步无法运行。

---

## 2026-12-05 · 第五轮：门禁/破门、世界时钟、热成像、出战并入持久城市、Phase 2 银行账本

**原因（用户实机反馈）**
- 主模式 raid 里“破门没了”；拿到门禁卡后在读卡器前点使用没反应；门后还有缝。
- 需要时间系统：天空盒/照明随钟点变；据点床休息快速推进到指定钟点；枪灯真正有用；AI 视野考虑亮度、枪灯会暴露；高倍镜反光按亮度算；加热成像瞄具 + 头盔硬点热成像仪。
- 上一轮遗留：出战仍是“切一场战斗”，没有并进和平城市持久世界。
- Phase 2 需要大步推进（银行二楼/金库）。

**新行为**
- **门禁卡**：`hasKeycard` / `_hasKeycardOnPerson` 不再把 `c:pocket` 当成“不在身上”；只排除仓库与搜刮网格。捡到卡后读卡门会出现「刷门禁卡」，银行金库卡同样修复。
- **破门/缝隙**：正门补 3.2→6.8m 门楣；破门不再绑定 `breach` 阶段，任何前段路线走到门口都能破；东侧读卡器移到门外；西侧改为排水闸门（排水路线可交互升起，其他路线焊死）。
- **世界时钟**：新增 `src/worldclock.js`；存档 `clock {day,minutes}`；天空/雾/环境光/太阳光/曝光/亮度因子随时段插值；左上角显示时间。
- **休息**：据点床铺选择 00/05/06/08/12/18/21/23 点，跨天推进、同步世界光照与 HUD、再处理伤势。
- **枪灯/AI/反光**：夜里 AI 发现距离缩短；开战术灯/激光会拉长发现距离并加宽视野锥；战术灯亮度随环境变暗而增强；`#exposure-chip` 显示暴露渠道；镜片反光强度/距离/触发频率按亮度缩放，深夜基本不反光。
- **热成像**：新增 `attach.thermal_scope` 与 `helmetMount.thermal_imager`；头盔硬点装备槽、背包 UI、市场、掉落池全部接入；F6/设备面板切换；白热轮廓 + 屏幕滤镜，能穿烟/薄墙，有电池消耗。
- **出战持久世界**：`startAsakaDeployment` 在和平城北时走 `_beginFieldCombat`，同一个 `GameWorld` 就地切成战斗态，不再 destroy/重建；失败才回退旧路径。
- **Phase 2**：银行雪乃站点/生成/剧情摆位搬到二楼；金库账本写入 `bank_ledger_taken` 并接可选章节 `asaka.bank_ledger`。

**影响文件**
`src/worldclock.js`（新）、`src/game.js`、`src/asaka/raid.js`、`src/ai.js`、`src/engine.js`、`src/home.js`、`src/inventory.js`、`src/content.js`、`src/bagUI.js`、`src/market.js`、`src/asakaSave.js`、`src/asaka/field.js`、`src/title.js`、`src/story/asaka.prologue.js`、`tests/raid.test.mjs`、`tests/worldclock.test.mjs`（新）、`docs/target/12-世界时间与热成像-实施记录.md`（新）。

**验证**
- 见 `docs/target/12-世界时间与热成像-实施记录.md` §2。
- 语法/单测结果写入该文档；**未实机**，所有门/热像/二楼/出战切换都需要手机复测。

---

## 2026-12-05 · 第四轮 bug 修复：死亡/仓库/地图/门/搜索/医疗/AI/安全箱/烟雾

**原因（用户实机反馈）**
- 战死不回标题；读存档点后出击前物资丢失；据点仓库打开的是背包。
- 状态提示挡视野；出战落地变成白地板空白地图；小地图白底、无人机抢地图、战局地图不能缩放/标点。
- 区域互动只传送、没有门；住所锁/解锁没有身份识别。
- 双击不能左右转仓、主模式不能丢地上；搜索要逐件点；医疗可一个止血带封十几级、取消仍生效/消失；队友刷在墙外、AI 不翻越、脚底光环；任务页被终端压住；主模式有安全箱且 Straight 能塞 3×3；烟雾稀薄。

**新行为**
- **死亡/存档**：主模式战死整份恢复出击前 `checkpoint`（含当时随身库存），结算页只提供「返回标题」；标题「继续游戏」= 读该存档点。退出标题时不再把死亡状态同步回存档。
- **仓库**：`BagUI.openStash()` 在右侧显示 `stash`，左侧随身，双击在背包/仓库间转移；据点大箱子调用它。
- **状态提示**：左下、横排、透明背景，最多 4 条，超出显示「…」。
- **地图**：小地图深色；删除“点小地图接管无人机”；大地图支持拖动/滚轮/双指缩放；城市地图与大地图点击可放/清用户标点，小地图同步显示。
- **门**：城市房间真实门板（碰撞 + 旋转开启动画），互动只开门不再传送；住所未买房显示“身份识别未通过”，买房后通过。办公室/银行/神庙同样开门。
- **搜索**：打开容器/尸体自动按顺序搜索（含装备栏）；当前项显示转圈；点击其他“?”项抢占当前，完成后继续原顺序。
- **医疗**：`sealBleeding` 不再用 1 级预算封完整处大伤口；血包按 ml、绷带按封堵级数部分消耗；取消立即停止效果与消耗，剩余量留在物品上（卡片显示 ml/耗材）；用完才消失。
- **AI/队友**：队友出生点做空位检测；AI 被低矮可翻越障碍卡住时尝试抬腿上台阶；删除人物脚底光圈；任务页挂到 body，z-index 高于据点终端。
- **安全箱/门卡**：主模式禁用安全箱（旧物品迁仓）；`addToContainer` 精确落点路径增加容器边界校验，3×3 不能进 3×1；工厂东侧卷帘门在任何路线都存在，排水路线改走西侧缺口。
- **烟雾**：三层壳体不透明度提高；玩家在烟内时加屏幕级烟雾覆盖（HUD 之下），离开淡出。
- **出战**：主模式出战挂载同一张 `asaka_city` 的城市视觉层（道路/房间/门，不挂平民与剧情），不再出现白地板空白地图；安全区不索敌；战术板注明“插入区=出生点、阵型=站位、战术=AI、目标=只标记不占领”。

**影响文件**
`src/game.js`、`src/ai.js`、`src/bagUI.js`、`src/engine.js`、`src/inventory.js`、`src/missions.js`、`src/hud.js`、`src/asaka/field.js`、`src/asaka/raid.js`、`src/asakaSave.js`、`src/asaka/deploy.js`、`maps/factory_slice.json`、`index.html`、`tests/inventory.test.mjs`、`tests/asaka-save.test.mjs`。

**验证**
- `node --check`：`game/ai/bagUI/engine/inventory/missions/field/raid/asakaSave/deploy/hud` 全过。
- `node --test tests/*.test.mjs`：21 pass / 0 fail。
- **未实机**：所有门板/碰撞、出战城市视觉层、银行楼梯、AI 抬腿、自动搜索、医疗部分消耗、烟雾覆盖、返回标题流程都需要手机复测。

---

## 2026-12-05 · 门禁卡 / 银行两层 / 烟雾体积 / 平民实体

**原因**
- 切片里主厂房东侧本来就有一个 4.4m 缺口，破门没意义；用户要求“封死或做门卡系统”。
- 烟雾只有 9 个不封闭的球，站在烟里能从球缝看到外面；撤离点附近的栏门板/半透明体又让烟看起来“透过去”。
- 城市街面还有大量“胶囊 + 球”的装饰平民，不能被命中；用户要求变成能打的人。
- Phase 2 的第一项是“银行两层”，需要开始落地可走的银行二楼与金库。

**新行为**
- **门禁卡系统**
  - 新增 `keycards` 物品表：`factory_master`（NF-17C）、`bank_vault`（银行金库）。
  - 切片东侧卷帘门变成读卡门：没卡时靠近提示「门禁卡 · 需要门禁卡」；有卡可「刷卡开门」，开门后不触发警报，也不要求先破正门。
  - 门禁卡放在院子货箱上（有金色 POI）；取卡动作 1.1s，进随身容器；卡在仓库里不算“带着”。
  - 西侧侧门永久焊死；排水路线仍直接走东侧缺口，不生成读卡门。
- **烟雾**
  - 烟幕改为三层 DoubleSide 封闭壳体 + 9 个外层烟团，从烟内、烟外都会命中壳面；`depthTest:true`，实心栏门板会正常挡住烟。
  - AI 视线遮挡本来就是双向的（`_smokeBlocksLine` 对线段两端都生效），这次主要修玩家看到的“空心烟”。
- **城市平民**
  - 删除装饰胶囊平民的生成；街面与地标门口全部改为真实 `civilian` 实体：人形网格、有血量、可被流弹/玩家命中。
  - 城市平民数量控制在 ~23 个（12 个街面锚点 + 11 个补充点），避免手机端为一个和平街区跑太多 AI。
- **Phase 2 开头：银行两层**
  - `CITY_ROOMS.asaka_bank` 高度 5.8→7.8，加入真实二楼楼板、10 级实心楼梯、栏杆、档案桌、文件柜和二楼标牌；用现有翻越/攀爬逻辑走上去，不是传送。
  - 一楼新增金库笼：金属隔墙 + 金库读卡门；二楼档案桌拿 `bank_vault` 卡，回一楼刷开金库，拿到新的 `bank_ledger`（第七区结算账本）。
  - 站点新增 `minY/maxY` 高度过滤：站在一楼不能隔层按到二楼档案桌。
  - 新增 `fieldAction('bank.records')` / `fieldAction('bank.vault')`；金库门打开后从世界碰撞中移除。
- **测试**
  - `raid.test.mjs` 新增门禁卡回归：无卡不出交互、有卡显示「刷卡开门」、开门后门体移除。

**影响文件**
`src/content.js`、`src/game.js`、`src/asaka/raid.js`、`src/asaka/field.js`、`maps/factory_slice.json`、`tests/raid.test.mjs`。

**验证**
- `node --check`：`game / content / raid / field / asakaSave / engine / bagUI` 全过。
- `node --test tests/content.test.mjs tests/raid.test.mjs tests/raid-dom.test.mjs tests/asaka-save.test.mjs`：15 pass / 0 fail。
- **未实机**：银行楼梯是否能走上去、二楼碰撞、烟雾内视角、门禁卡拾取/刷卡提示都只经过静态检查与单元测试，需要在手机上复测。

---

## 2026-12-05 · 据点不可进 / 天空变黑 / 战死回据点 / 状态提示 / 切片侧门

**原因**
- **据点不可进、没有门、没有交互**：`engine.renderer` 是 `Renderer3D` 包装层，但 `field.js` 与 `startMatch` 一直按原生 `WebGLRenderer` 调 `setClearColor / getClearColor`。包装层没有转发，`field.attach()` 在 `getClearColor` 处直接抛错，`_attachCity()` 根本没执行：
  - `field.stations` 为空 → 门口没有「互动」；
  - `_attachCityRooms()` 没跑 → 住所/银行/管理部没有门洞和墙；
  - `startMatch` 的“每局天空/雾复位”第一行就抛错，之后被 catch 吞掉 → 上一次室内/战场的天空色和雾留到下一局，表现就是“天空突然黑了”。
- **背包里反复 new WebGLRenderer**：`_renderCharPreview()` 每次 refresh 都 `dispose()` + `new` 一个上下文；手机浏览器上下文数量有限，容易被主 3D 上下文顶掉。
- **战死仍回据点、装备保留**：主模式 `_onMatchEnd` 失败时不走 `_clearRaidInventory`，还把当前库存写回存档；结果页只有一个“回据点”。
- **破门没意义、增援凭空出现**：`factory_slice` 主厂房东西两侧各有一个 4.4m 缺口（z≈-18），玩家绕过正门就能进；`_alarm()` 在 `(-6,14)/(6,14)` 直接刷两个突击兵，正好在破门玩家旁边。

**新行为**
- `Renderer3D` 转发 `setClearColor / getClearColor / setClearAlpha / getClearAlpha`，并监听 `webglcontextlost/restored`，恢复时重新应用最近一次天空色。`startMatch`、现场天空/室内雾、退出恢复重新生效。
- 背包角色预览：手机端不再新建 WebGL 上下文，改 2D 卡片；桌面端复用同一个 renderer/scene，只有换角色才重建。Praze 核心预览同样在手机端降级为静态光晕。
- 主模式出击前写 `asakaSave.checkpoint`（`saveCheckpoint`）。战死时：
  - `_clearRaidInventory` 清空随身武器/护甲/胸挂/背包，安全箱与仓库保留；
  - 失败不发放信用点；
  - 结算页按钮改为「读取上一个存档点」，`restoreCheckpoint({ keepInventory: true })` 回滚进度/队友/任务，但保留“已丢失”的库存；死亡记录不被回滚；
  - 读档走 `continueAsaka()`，回到据点/上次现场，不再进“不知道是哪的地图”。
- 新增 `#status-toasts`：获得/升级状态时在准星下方弹一条图标 + 名称（正/负分色），2.6s 自动消失，最多 4 条；开局 1s 内灌档的旧状态不弹。
- 切片侧门：`raid.sideDoors` 数据驱动。西侧永久封死；东侧只有 `factory_route === 'drain'` 保留，其它路线同样封死，破门重新成为正门唯一入口。
- 增援改为 `raid.reinforcements` 数据驱动：从南门岗哨/西南角进入，向厂房推进；警报与日志写明入口和距离，不再在玩家身边刷新。
- 切片增加 5 处掩体/货箱与 3 个容器；地图尺寸仍为 200×200（与 Straight `factory.json` 相同），但仍然是灰盒。

**影响文件**
`src/engine.js`、`src/bagUI.js`、`src/game.js`、`src/asakaSave.js`、`src/asaka/raid.js`、`maps/factory_slice.json`、`index.html`、`tests/asaka-save.test.mjs`（新增）。

**验证**
- `node --input-type=module --check`：`engine/bagUI/game/asakaSave/raid/field/hud` 全部通过。
- `node --test tests/content.test.mjs tests/raid.test.mjs tests/raid-dom.test.mjs tests/asaka-save.test.mjs`：15 pass / 0 fail（含新增的存档点回滚测试）。
- **未实机**：本会话没有浏览器/真机。据点门禁、天空恢复、背包上下文、状态提示、切片侧门与增援入口都需要在手机上复测。

---

## 2026-12-05 · 切片热修：过场不播 / 三份目标 HUD / 手机交互 / 大地图关不掉

**原因**
- 用户实机（手机）反馈：用 dev `raid` 进切片没有过场；屏幕上叠了三份「破开厂房大门」且距离不随移动更新；靠近大门没有任何交互；城北大地图点开后巨大、拖不动也关不掉；到住所门口进不了门。
- 根因 1：`RaidDirector._startCinematic()` 调用了不存在的 `this._updateCinematic(0)`（真实方法名是 `updateCinematic`）。异常被 `startAsakaRaid` 的 catch 吞掉，`world.raidDirector` 被置空：
  - 过场只挂了一个空壳层就抛错，所以“没有过场”；
  - `#raid-objective` 已经建好但再也没人更新 → 距离冻结；
  - 断电/破门/取货运单的交互全部失效；
  - catch 只把引用置空、没有 destroy 旧导演，重试一次就多留一份 HUD → 多次进入后叠成三份。
- 根因 2：移动端只有一颗通用「交互」键，提示文案只写 `Tab / 互动`；城北大地图 `#field-map` 是 96vw 固定大卡片，没有拖动/缩放，关闭按钮在滚动区底部，点遮罩又常被卡片本体吃掉。
- 根因 3：地图入口是独立的「地图 / 引路」按钮，小地图本身不可点。

**新行为**
- `RaidDirector.start()` 单实例接管：新导演先 `destroy()` 旧导演，并清掉所有 `#raid-objective / #raid-prompt / #raid-cinema` 孤儿节点；同一导演重复 `start()` 幂等。
- 修复过场方法调用。跳过改为“按下事件”而不是每帧轮询：键盘 Space/Tab/Esc、点击屏幕任意处、右上「跳过」按钮；起手 0.45s 保护期，避免“点出击按钮那一下”直接跳过。
- 目标距离由 `_hudModel()` 单一数据源计算，每 0.2s 刷新；`#raid-prompt` 改成可点击，文案改为「互动 · 破门」。
- `startAsakaRaid` 增加启动 token + 世界身份校验；catch 中销毁半成品导演并解锁撤离点；地图缺 `raid` 段时给出明确提示，不再静默。
- 移动端「互动」键显示当前对象（进住所/破门/取货运单/交谈…）并在可交互时点亮；现场底部提示条整条可点。
- 小地图点击 = 展开大地图：街区走可拖动/缩放的城北街区图；切片/战区/训练场走新 `#bigmap` 战术图（目标、撤离点、队友、已标记敌人），ESC/右上角/点遮罩关闭。无人机操控中保留“点小地图接管/退出”。
- 移除独立「地图 / 引路」按钮，PC 仍可按 F3；小地图 `title` 提示“点击展开战术地图”。
- 城北大地图重做：常驻右上角关闭按钮、点遮罩/ESC 关闭、单指拖动平移、双指/滚轮以手指为中心缩放、＋/−/全图按钮；手机端地图占 52vh、地点列表两列可滚。
- 住所门口交互半径 6→8m（室内 3.4→4.2m），手机上不用贴着门缝找判定点。

**影响文件**
`src/asaka/raid.js`、`src/game.js`、`src/asaka/field.js`、`src/hud.js`、`index.html`（`#bigmap` 样式）、`tests/raid.test.mjs`、`tests/raid-dom.test.mjs`（新增）。

**验证**
- `node --check`：`raid.js / field.js / game.js / hud.js` 全部通过。
- `node --test tests/raid.test.mjs`：5 pass（新增“距离随移动变化”与“重复 start 不叠 HUD”）。
- `node --test tests/raid-dom.test.mjs`：3 pass。假 DOM 回归会直接抓到 `_startCinematic` 抛错、过场不推进、HUD 叠层和距离冻结。
- **未实机**：本会话没有浏览器/真机。手机端过场点击跳过、破门进度条、地图拖动/双指缩放、住所门口交互的实际触摸手感仍需真机确认。

---

## 2026-12-05 · 靶场人偶不再对激光/反光/爆炸起反应

**原因**
- 用户反馈：训练场假人被激光照到就开始跑/跳。
- 根因不是激光本身，而是人偶在 `AISystem.update` 里的“dummy 早退”排在 `_glintDodgeUntil` 之后；一旦反光/爆炸/击倒写入这些状态，人偶会先走闪避/击退分支，绕过 dummy 逻辑。默认 `dummyMoveMode` 又是 `patrol`，看起来就像被激光“激活”。

**新行为**
- `AISystem.update` 第一行处理 `trainingDummy`：清掉 `_glintDodgeUntil / _knockdownUntil / _hitFlinch / isCrouching / targetEntity / targetPos / awareness`，然后只走 `_trainingDummyMove`，不再进入感知/战斗/闪避。
- `_damageEnemy` 对 dummy 跳过击退、击倒、受击后仰、受击语音；仍然掉血、仍显示命中/伤害数字，方便测护具。
- `_laserSpotted` 与两处反光检测跳过 dummy。
- 靶场默认 `dummyMoveMode = 'still'`，人偶默认站桩；要巡逻/随机走需在靶场设置里手动选。

**影响文件**
`src/ai.js`、`src/game.js`、`tests/training-dummy.test.mjs`、`docs/wiki/Changelog.md`。

**验证**
- `node --test tests/training-dummy.test.mjs tests/content.test.mjs`：6 pass / 0 fail。
- 需实机：训练场默认站桩；开激光照人偶，人偶不移动；用手雷炸人偶，人偶不被击飞；人偶仍可掉血/死亡/复位。

---

## 2026-12-05 · Phase 1：NF-17C 垂直切片（第一版可玩骨架）

**原因**
- Phase 0 已把反馈/预设/性能止血，但主模式工厂 raid 仍是“进图→杀光→撤离”的通用战斗，没有目标、门、过场和剧情闭环。
- 需要一个 15 分钟、能从出击走到剧情钩子的垂直切片，证明方向。

**新行为**
- **切片地图**：新增 `maps/factory_slice.json`，只服务主模式剧情 raid；Straight 仍用 `maps/factory.json`。玩家从南门出生，厂房有可破坏正门、办公室隔断/保险柜、变电站。
- **RaidDirector**：新增 `src/asaka/raid.js`。阶段：断电 → 破门/东侧缺口 → Boss → 货运单 → 撤离；三条路线由 `factory_route` 决定；撤离点在取货前锁定。
- **目标 HUD/交互**：左上角 `#raid-objective` 显示阶段/距离；靠近目标显示 `Tab / 互动 · …`；小地图金色目标点；破门/断电/取货走 `ActionProcess`。
- **开场过场**：3 个镜头（远景/侧后景/大门），黑边+字幕，7.6s，Space/Tab 跳过；过场期间隐藏 HUD、锁输入、不推进战斗时间。
- **入口**：`startAsakaRaid('factory')` 进入 `factory_slice`；成功写 `factory_done` 并接 `asaka.factory_after`。DEV 控制台新增 `raid` 命令（需主模式存档）。

**影响文件**
`maps/factory_slice.json`、`src/asaka/raid.js`、`src/game.js`、`src/content.js`、`tests/raid.test.mjs`、`tests/content.test.mjs`、`docs/target/10-Phase1-实施记录.md`、`docs/wiki/Changelog.md`。

**验证**
- `node --input-type=module --check`（raid/game/content）通过。
- `node --test tests/content.test.mjs tests/raid.test.mjs`：8 pass（含 3 条路线阶段推进、切片地图/Boss 布置）。
- 需实机：正常/断电/排水三条路线；门体、Boss 位置、撤离锁定、过场跳过。
- 未验证：美术、音频、真机、帧率。

**兼容性**
不改 `factory.json` 与 Straight；旧档 `factory_lead` 仍走原入口。`factory_slice` 只在新 raid 入口使用。

---

## 2026-12-05 · Phase 0：反馈三件套 / 硬核预设 / 性能

**原因**
- 审计确认：命中反馈只有 150ms 白 X + 材质闪；投掷警告只有一个 💣，预览圈固定 0.85m，破片不检查墙；硬核预设把状态/警告/命中/技能全关，导致“仿真=失明”；武器栏每帧重建 DOM，点击会丢。
- 目标不是加系统，是先把“打中了/被炸了/在流血”做成立。

**新行为**
- **硬核预设**：关的是血条/弹药数/伤害数字/小地图/敌人轮廓；保留状态、警告、投掷警告、声纹、命中标记、技能与耦合条。旧硬核档做一次性迁移（`feedbackMigration`），不恢复血条/弹药/小地图。
- **命中反馈**：枪械/近战命中喷血点；敌人短促后仰/侧倾；新增 `hit_flesh / hit_fiber / hit_plate / hit_helmet` 四类合成音；爆头从“重叠双 X”改为金色菱形圈 + 金色 X，显示时间 280ms。
- **投掷物**：警告改为按类型图标 + 引信/距离 + 地面真实半径圈（玩家在圈内实线、圈外虚线）；玩家投掷预览使用真实 `def.radius`，同样按“在爆区内/外”切实线/虚线；破片/高爆/温压对每个目标做爆心射线遮挡，墙越近伤害/破片数越低。
- **状态感官**：流血定时滴血声 + 屏幕边缘血色；腿部/手臂骨折走路时跛脚声 + 轻微镜头顿挫。
- **性能**：武器栏只在槽位/当前武器/投掷物/语言变化时重建，不再每帧 `innerHTML` + 重绑 `pointerdown`。
- **交接**：新增根目录 `AGENTS.md`、`PROMPT.md`，以及 `docs/target/` 审计文档；后续 AI 先读这些。

**影响文件**
`src/game.js`、`src/hud.js`、`src/content.js`、`src/asakaSave.js`、`src/locale/zh-CN.js`、`index.html`、`AGENTS.md`、`PROMPT.md`、`docs/wiki/Changelog.md`。

**验证**
- `node --input-type=module --check < src/game.js`（以及 `hud/content/asakaSave`）通过。
- `node --test tests/content.test.mjs`：4 pass / 0 fail（硬核/战术预设、投掷物半径/引信、预设不加血）。
- 需实机：硬核档进战局看状态/投掷警告；墙后 1m 与空地 1m 各炸一枚破片雷对比；连续点武器栏 20 次；中弹/爆头/骨折/流血各看一次。
- 未验证：音频听感、移动端触控、真实帧率；均标“需实机”。

**兼容性**
旧硬核档第一次读档时迁移 `lockedGameplay` 的反馈键；不改血条/弹药/小地图。旧档的 `feedbackMigration` 缺省为 0。

---

## 2026-11-29 · 第二十三轮：门能进了 / 演员必须在场 / 地图引路 / 剧情回廊

**原因**
- 用户反馈主模式卡在买房：走到任务点只看见一堵“实体方块”，没有门；土地管理部门口被地图 JSON 里一根 12m 宽的装饰柱横死，神庙门洞中心也压着立柱。只拆地标主方块不够。
- 接头剧情时凯特/玲娜不可见：旧逻辑用“房子买没买”决定是否在市场口生成两人；旧档一旦出现“已买房/队伍提前入队但接头没看完”，演员就被永久抹掉。队友生成还硬截前 2 人，招募布雯后凯特/玲娜会随机缺一个。
- 城市装饰、NPC、房间共用一个 `_attachCity`，任何一个灯/树/招牌抛错都会中断后面所有内容，观感就是“空城 + 方块”。
- 480m 街区没有大地图，任务栏只给地名；玩家不知道方向，也没法快速验证后面的剧情。
- 用户明确要求能测试“一直延伸到快结尾”的剧情，但正常流程必须从买房一路重打。

**新行为**
- **门洞净空**：`FieldSystem._clearRoomFootprint/_clearDoorApproach/_clearWorldObstacles` 在搭房间前清掉压住房体和门前 8m 的旧碰撞盒（保留可跨越的台阶/矮沿）。土地管理部、神庙现在能真正走进去。
- **门是实体也是入口**：每个内嵌房间新增门柱、门楣、门牌、门口暖灯与地面光斑；街区站点改为「进入 · …」，按 Tab 或点互动会直接把玩家放进大厅/屋里，不再要求对准门缝。买房/银行/雪乃线/第一晚都有“走到门口就自动触发”的兜底。
- **城市构建分段兜底**：`_attachCity` 按地面/道路/招牌/道具/平民/站点/NPC/房间/人群分段 try/catch；地图 JSON 缺 `city` 段时用 `_fallbackCity()` 内置街区。`startMatch` 对现场 attach 增加二次重试与 `[Field]` 现场计数日志。
- **演员兜底**：`_cityNpcs` 改为“接头没演过就必须有演员”，不再看是否买房；新增 `_ensureStoryNpcs` 与 `field.ensureStoryActor`。`_stageStoryCast` 在买房/银行/雪乃/接头/布雯/黑奈契/个人线的摆位前，会按 charId 找真实队友 → 街上 NPC → 现场生成，三者取其一。
- **全队出场**：`_spawnAllies` 从“最多 2 人”改为按名册生成（上限 4），招募布雯后不会再随机挤掉凯特/玲娜。
- **任务导航**：城市场景新增任务方向箭头、距离、详情；右上角常驻「地图 / 引路」（PC 按 F3 / F7，指针锁定时也能用）。地图画出道路、碰撞体、地标、任务菱形、队友、玩家朝向；点地标或当前目标可“引路”，落到目标门外/附近可走地面，不会直接穿进剧情房间。
- **目标单一真相源**：`refreshFieldObjective` 优先读 `MissionSystem` 当前阶段的 waypoint，其次才走旧 flag 分支；任务栏与光柱不再各指一处。第一次出击在任务栏/光柱上都引导回大门。
- **剧情回廊**：主大厅新增「剧情回廊」。17 章按顺序列出，可只读预览任意一章；预览临时切到 `LaiAsaka_AsakaSave_preview` 槽、单独造库存、自动补齐该章所需队伍/好感/flags，并在按下章结算后恢复主存档、删除 preview 槽。主存档、任务、信用点、队伍都不会被改动。
- **预览防抢跑**：预览期间 `onFieldRoomEnter/onFieldBeat` 不自动触发章节；`onStoryStart` 会收起地图与选项框；预览结算后自动回大厅。

**影响文件**
`src/asaka/field.js`、`src/asaka/sites.js`、`src/game.js`、`src/title.js`、`src/story.js`、`docs/wiki/Changelog.md`、`docs/wiki/Story-And-Missions.md`、`docs/wiki/Code-Reference.md`。

**验证**
- 从市场口走到 Asaka 土地管理部：门口现在有门柱/门牌/暖灯；按互动或直接走进门洞，买房章节开始，办事员在正面。
- 买完房后任务栏指向住所；点「引路」落到门外，进门演第一晚；第一晚结束任务切到第一次出战。
- 接头时即使旧档已经买房/队伍提前入队，市场口仍有凯特和玲娜；招募布雯后三人都在现场。
- 按右上角「地图 / 引路」：地图上能看到道路、地标、金色任务点；点目标会淡入淡出后落到门外。
- 主大厅「剧情回廊」预览「银行」或「沙城之前」：演完结算后回到大厅，继续游戏的原进度不变。
- 所有改动的 JS 通过 ES Module 语法解析；`[Field] 现场已建立` 日志应显示 stations > 20、npcs ≥ 2。

**兼容性**
- 旧存档不需要迁移；已买房但没看接头/队伍提前入队的旧档，进入街区会补出演员。
- 旧 `flow.anchor` 仍按城市房间映射。剧情回廊只写 preview 槽，不修改主存档。

---

## 2026-11-29 · 第二十二轮：房间并入大地图 / 剧情自由视角与语音 / 可杀死 NPC

**原因**
- 上一轮仍是“进建筑=切小地图+传送”，和用户要的“城市里一栋能走进去的建筑”冲突；买完房出不去、办事员是空气、平民不存在。
- 剧情一进入就锁定视角；用户要的是鼠标/手指拖动自由转头，且不与点击推进台词冲突。
- 剧情角色是静止木桩；需要像演员一样站位、有动作。
- 主模式队友头顶出现调试状态牌；抚摸被做成了头顶气泡，且可以在非据点使用。
- 需要明确后续剧情/沙城到底有没有做完。

**新行为**
- **房间并入大地图**：`CITY_ROOMS` 在 `asaka_city` 内直接搭出住所/土地管理部/银行/神庙。拆掉原地标整块碰撞盒，换成外墙+门洞+家具碰撞；走进去、走出来都是同一个世界，不再 `startMatch` 小地图、不再传送。
- 土地管理部/银行/神庙门常开；住所门未买房时是实体锁门，买房后 `syncCityDoor` 移除门板与碰撞。
- 办事员/柜员/雪乃/祭司变成**真实平民实体**：有身体和血量，可以被玩家/流弹打死；被打会逃。办事员死亡后，买房剧情开始时会有新的办事员接班，避免主线软锁。
- 城市补了真实平民实体与更多装饰平民；不再是空街。
- **剧情自由视角**：在剧情 UI 上拖动=转头（鼠标/手指），轻点=推进；方向键/◀▶ 也能转。合影/摆位时玩家/NPC/队友固定到房间内正确位置。
- **剧情演员动作**：`StoryPlayer` 每 60ms 驱动 `_animateStoryCast`，说话者点头/抬手，其他人呼吸/微动；离开剧情时恢复。
- **语音**：剧情只朗读括号外的真正台词（`_spokenText` 去掉 `（）`/`()`/`【】`）；旁白不朗读。抚摸改为直接播放语音，不再冒头顶气泡；抚摸只在住所房间内可用。
- **主模式不再显示 AI 状态牌**；Straight 只在敌人头顶显示换弹/没弹/救治/眩晕等状态。

**影响文件**
`src/asaka/field.js`、`src/game.js`、`src/ai.js`、`src/hud.js`、`src/story.js`、`src/title.js`、`src/story/asaka.prologue.js`、`docs/wiki/Changelog.md`、`docs/wiki/Code-Reference.md`、`docs/wiki/Story-And-Missions.md`。

**验证**
- 从街上直接走进土地管理部/银行/神庙，不切图；买房门锁在买房后消失。
- 办事员可被射杀；买完房后杀他不会再触发主线。
- 剧情中拖动鼠标/手指可转头，轻点继续；队友/NPC 在正面有动作。
- 抚摸只在住所；只有语音，没有气泡。
- 沙城与终局章节仍未实现（详见 Story-And-Missions 的当前可玩范围）。

**兼容性**
- 旧存档 `flow.anchor` 若是室内小地图，读档会映射到城市对应房间门内，不再进入嵌套地图。
- 旧任务 `opening_home` 仍可继续。

---

## 2026-11-29 · 第二十一轮：据点回地图 / 剧情镜头 / AI 僵持与状态可读性

**原因**
- 主大厅里的「据点」菜单项和“据点属于地图建筑”的设定冲突，而且点击后没有稳定进入；没买房时地图上的住所也没有可交互的门。
- 买完房后 `opening_home` 被直接 complete，任务栏立刻空了；玩家不知道要回住所，第一晚也容易被卡掉。
- 3D 剧情仍用第一人称固定镜头，队友被摆在身后，买房剧情的办事员藏在柜台后，玩家只能对空气演戏。
- Straight 战局里 AI 面对面站着不开火；玩家看不出是换弹、没弹、救治还是眩晕。

**新行为**
- 主大厅删除「据点」菜单项；据点只作为城北地图建筑存在，门口有实体门扇与暖灯。
- `city_home` 交互站点常驻：没买房时提示门锁着，买房后进入 3D 住所；住所内大门仍反锁。
- 买完房不再直接完成任务：`opening_home` 停在“走到住所门口，进门”，回到住所演完第一晚才 complete 并开 `first_deployment`。
- 剧情摆位：`_stageStoryCast()` 把本章 NPC 放到玩家正面 2.4m（买房=办事员、雪乃线=雪乃、接头=凯特/玲娜），队友放到正面左右；镜头和身体朝向一起转过去。
- 3D 剧情可转头：方向键或右上角 ◀ ▶ 按钮旋转镜头；← → 不会推进台词。
- 剧情总结算支持点击背景收起，避免买完房后“卡在面板里出不去”。
- AI 僵持修复：被友军挡住枪线超过 1.2 秒会侧移拉线，贴脸切近战；超过 5 秒没开火会强制点射/拔刀，绝不对看站桩。
- HUD 新增 24m 内 AI 状态标签：换弹 / 没弹 / 救治 / 包扎 / 眩晕 / 倒地 / 投掷 / 搜索 / 转移 / 后撤 / 整备 / 敌对，队友绿色、敌人黄色。

**影响文件**
`src/title.js`、`src/game.js`、`src/ai.js`、`src/hud.js`、`src/asaka/field.js`、`src/story.js`、`src/story/asaka.prologue.js`、`docs/wiki/Changelog.md`、`docs/wiki/Code-Reference.md`、`docs/wiki/Story-And-Missions.md`。

**验证**
- 主大厅没有「据点」；城北住所门口有门，没买房时提示锁着，买房后可进。
- 买完房后任务栏仍有「城北的房子 · 走到住所门口，进门」；进住所演完第一晚，任务切到「第一次出战准备」。
- 买房剧情镜头正对办事员，凯特/玲娜在左右前侧；方向键能转头。
- Straight 里 AI 不再面对面站桩；靠近时头顶显示换弹/没弹/救治等状态。

**兼容性**
- 旧档买房后若 `opening_home` 已 done、第一晚未看：读档自检会把任务恢复成第 4 阶段并引导回住所。

---

## 2026-11-29 · 第二十轮：剧情事务化 / 存档自检 / 队友现场 AI / 拆分模块

**原因**
- 剧情中途退出再读档：队友已经入队、剧情却没看完、两个任务同时“进行中”，再走接头点已经没反应。
- 买完房后被卡在门里，只能打队友；被队友打死后读档，死亡记录丢失，背叛状态也不留存。
- 剧情演出时 HUD 没收干净；队友在和平现场站着不动，还会堵门。
- Straight 模式：AI 打空第一梭后不换弹、只会近战；狙击镜反光没有形成“发现→躲避”的完整反应；玩家会卡进墙角/门框。
- `game.js` 过长，主逻辑需要拆分。

**新行为**
- **剧情事务**：`AsakaSave.beginStory/endStory/rollbackStory`。章节开始保存完整快照并挂起写盘；正常结束统一落地；中途退出/崩溃读档时先回滚再自动重播本章。`pendingStory` 使“半入队/半任务”不再可能落盘。
- **存档自检**：`GameApp._repairSaveIntegrity()` 修正旧档：未看 `asaka.meet` 却已入队 → 回滚队伍/双任务并回到 `to_meet`；看过后未推进 → 补 `to_office`/`to_home`/`free`。
- **入队判定**：不再用 `partyGear` 猜入队（新档自带配装表，旧逻辑导致第一次读档就凭空多出凯特/玲娜）。
- **死亡/背叛**：主模式日志压成纯数据写 `data.lastReport`，结算页有“战斗记录/死亡回放”，回据点后终端可回看；`data.betrayal` 让幸存背叛者永久离队。玩家在和平现场不再继承上一局倒地状态。
- **主线完整性**：共通线结束前，凯特/玲娜战死按“重伤撤离”处理（不退队、不回档），保证主线不断；背叛击杀不受保护。
- **HUD**：`story-mode` 隐藏整个 `#hud` 与 `#field-ui`，台词不再压在血条/弹药/交互提示上。
- **队友现场 AI**：`AISystem._updateFieldCompanion()` 列队跟随、让路、门口不堵人、落队脱困；剧情开始时 `_gatherPartyForStory()` 把队伍聚到玩家身边。
- **抚摸**：现场按互动只播头顶气泡 + 轻跳 + 台词（`field.petCompanion`），不再打开 DOM 面板；队伍状态仍从据点战术板进入。台词唯一来源 `home.js/petLine`。
- **Straight AI**：AI 换弹增加“真实库存 + 影子备弹”双账本；打空后不再因 reserve 误判切近战，近战一轮后只要有弹就切回枪械。
- **狙击镜反光**：敌我双方狙击手都会产生反光；看到反光的一方（敌兵/队友/玩家）进入 `_glintDodge` 找掩体/侧闪，不再站着对枪。
- **玩家脱困**：物理步进后 `_unstickPlayer()` 检测“有移动输入但速度接近 0”，沿 12 个方向找最近空位挪出，避免永久卡缝。
- **拆分**：`ai.js`、`hud.js`、`action.js`、`tasks.js`、`combat-constants.js` 从 `game.js` 拆出；`game.js` 从 28144 行降到约 23860 行。

**影响文件**
`src/game.js`、`src/ai.js`、`src/hud.js`、`src/action.js`、`src/tasks.js`、`src/combat-constants.js`、`src/asakaSave.js`、`src/story.js`、`src/asaka/field.js`、`src/home.js`、`index.html`、`docs/wiki/Code-Reference.md`、`docs/wiki/Changelog.md`、`docs/wiki/Story-And-Missions.md`。

**验证**
- 所有 27 个 `src/**/*.js` 通过语法解析；新模块无循环依赖（`field → home` 单向）。
- 剧情中途退出→继续：回到章节开头，队伍/任务与章节前一致，自动续播。
- 买完房：队友让路，门口交互优先“离开”，不再被柜台/队友抢提示。
- 主模式死亡：结算页有战斗记录/死亡回放；回据点终端可回看；背叛者不再出现在队伍。
- Straight：AI 打空后换弹/切枪；看到镜片反光会躲；卡缝 0.8 秒后自动脱困。

**兼容性**
- 旧存档自动修复；`pendingStory`/`lastReport` 缺失时按空处理。旧版 `home.pet` 站点仍兼容，但现在只触发即时反应，不再开面板。

---

## 2026-11-29 · 第十九轮：布雯/黑奈契个人线、文风改版

**原因**
- 用户要求“都写”，并指出整体文风太“废土/战术”，AI 味重；描写要用括号、不加引号。

**新行为**
- 新增 `asaka.buwen_route`（布雯线，爱情向，音游个人献礼，门槛 20；特色“甲要脱吗”）与 `asaka.krona_route`（黑奈契线，非恋爱、无音游，复仇真相/不归顺）。
- `rhythm.js` 新增 `buwen` 角色节奏档。
- 计划树新增 `buwen_line` / `krona_line`；`_branchNode`、`home.crew`（布雯）、`city.notice`（黑奈契）接入个人线触发。
- 文风改版：凯特线、玲娜线全部重写为“括号描写 + 无引号对白”的轻风格；[Story-Architecture](Story-Architecture.md) 增加 §6.1 文风硬规则。
- 共通线/攻占线的文本风格转换仍在进行（本轮先落地个人线）。

**影响文件**
`src/story/asaka.prologue.js`、`src/story/rhythm.js`、`src/story/asaka-plan.js`、`src/game.js`、`docs/wiki/Story-Architecture.md`、`docs/wiki/Changelog.md`。

**验证**
- 现在 17 章、384 节点，`next/timeoutNext/nextNode` 无断链；音游只出现在个人线（凯特/玲娜/布雯 `affectionMin≥20`，雪乃 `flags.yukino_paid`），黑奈契线无音游。
- 所有编辑过的 JS 文件语法解析通过。

**兼容性**
- 已有存档无需迁移；布雯线要求 `recruited_buwen`，黑奈契线要求 `krona_ally`。

---

## 2026-11-29 · 第十八轮：个人线/雪乃线/银行区域/分支架构/厌恶分层

**原因**
- 用户要求把剧情真正分成“共通线 + 攻占（FPS 轻）+ 个人线”；音游应是个人献礼，不可能开局就触发。
- 极低好感（厌恶/敌意）需要在剧情、见面语音里体现，而不是只有“敌意”一个词。
- 二里缘雪乃是单独区域（大陆银行），公共剧情结束后要主动去找她，make love 要花钱、待遇差。
- 分支量会很大，需要先部署一张分支架构表，之后只填节点。

**新行为**
- 音游彻底移出共通线：第一晚只到“并肩坐”，沙城之前只到“亲额头/环抱”；音游只剩个人线里的个人献礼（凯特/玲娜，`affectionMin ≥ 20`，先请求再同意）。
- 新增 `asaka.kate_route` / `asaka.lingna_route`：好感 ≥12 从据点战术板进入；`asaka.yukino_route`：`common_route_done` 后主动去大陆银行总经理办公室进入，付费交易制（聊天 500 / 深入 1500 / 献礼 4000，先付后办、按秒计费、结束即逐客）。
- 新增 `asaka_bank` 室内区域（大陆银行城北支行）：大厅/柜台/总经理办公室/大门；`city.bank` 第一次仍播共通章 `asaka.bank`，之后进门。
- 新增 `yukino_job` 任务；计划树 `kate_line`/`lingna_line`；`_branchNode` 增加 `asaka.yukino_route → yukino`。
- 好感分层加入 `<-6 厌恶` 与 `-6~-1 敌意`，`AFF_GREET` 给凯特/玲娜/布雯各补两档冷脸台词（区别于抚摸语音）。
- 新增分支架构表 [Story-Architecture](Story-Architecture.md)，三线结构、每章节点链/选择/效果/flag/填充状态，后续只填节点。
- `rhythm.js` 新增 `yukino` 角色节奏档（“时间到了 / 加钱可以续”）。

**影响文件**
`src/story/asaka.prologue.js`、`src/story/rhythm.js`、`src/story/asaka-plan.js`、`src/home.js`、`src/game.js`、`src/asaka/field.js`、`src/asaka/sites.js`、`src/content.js`、`docs/wiki/Story-Architecture.md`、`docs/wiki/Story-And-Missions.md`、`docs/wiki/Changelog.md`。

**验证**
- 现在 15 章、344 节点，`next/timeoutNext/nextNode` 无断链；音游只剩个人线 3 处（凯特/玲娜/雪乃），且凯特/玲娜 `affectionMin ≥ 20`、雪乃 `flags.yukino_paid`。
- 9 条任务、15 个坐标 key 引用有效；`asaka_bank` 已进 `allowed`/`MAPS`/`INTERIORS`/`getFieldLayout`，语法解析通过。
- 银行室内 `bank_yukino` 坐标与 `refreshFieldObjective` 的目标点一致。

**兼容性**
- 已有存档无需迁移；个人线不影响主线攻占，可在进沙城前反复进入。雪乃线付费制，不靠 `affection`。

---

## 2026-11-29 · 第十八轮：存档连续性、剧情队友实体化、HUD 恢复、据点实体门

**原因**
- 普通“继续游戏”会 restoreLatest；如果 latest 是队友入队前/任务推进前的旧快照，就会出现队伍消失、任务回到旧检查站、位置回原点。
- 剧情里的凯特/玲娜/布雯是胶囊占位 NPC，入队后突然换成战局模型；剧情中也不能像队友一样被打。
- 剧情现场用 `body.field-mode` 把生命/弹药/武器栏全部隐藏，选了高辅助也看不到 HUD。
- 走到土地管理部却没有触发买房章节，任务当前主线还被旧任务占着。
- 据点门口没有实体门，进门不像“回家锁门”；标题大厅还有一个“据点”快捷功能入口。
- Straight 模式的游戏性设置也被主模式的 `lockedGameplay` 回滚。

**新行为**
- **读档改用当前 data，不再 restoreLatest**；latest 只服务计划树/回退展示。退出/切后台/pagehide 仍强制写 latest + anchor。
- `flow.anchor` 记录退出地图与坐标；继续游戏回到离开的街区/室内位置（住所统一从门口 spawn）。
- 入队、任务开始/推进/完成、买房/信用点等硬进度强制落盘；旧档按 `recruited_* / opening_meet_done / storySeen / partyGear` 补回丢失队伍（已阵亡 flag 不复活）。
- 旧 flow/任务修复：入队完成但 stage 仍 to_meet → 修复为 to_office；`MissionSystem.reconcileCurrent()` 以 startedAt 最新的 active 任务作为当前主线，任务栏不再指旧检查站。
- 进入土地管理部自动触发买房章节；门口 7m 内也会自动进入，不再要求点中柜台。
- 剧情队友改为战局同一套 humanoid + EntityStatus/武器/护甲实体；和平现场立即 follow，玩家可以误伤/触发背叛；战死立即从名册移除。
- 剧情现场恢复生命/弹药/武器/HUD 与移动端战斗按钮；连剧情对话层也恢复 HUD（不再被 `.story-mode` 隐藏）。
- 音游界面恢复并强化 NSFW 替代演出标注。
- 住所南墙补实体入户门（反锁）；进家门提示“门在身后锁上”，大门交互写明已反锁。标题“据点”改为“回城北”，回到街上自己走回门口。
- 游戏性锁定按 `settingsContext` 作用域：只有 Asaka 主模式存档锁定；Straight 模式可以正常改自己的游戏性设置。

**影响文件**
`src/game.js`、`src/asaka/field.js`、`src/asakaSave.js`、`src/missions.js`、`src/title.js`、`src/story/rhythm.js`、`index.html`、`docs/wiki/Changelog.md`、`docs/wiki/Home.md`、`docs/wiki/Story-And-Missions.md`。

**验证**
- 在接头后/买房前退出再进：队伍应该还在，任务栏是买房而不是“去旧公路检查线”，位置在离开处附近而不是城南原点。
- 走到土地管理部（或门口 7m）应自动进登记大厅并开始买房章节；章节结束进入 to_home。
- 剧情里凯特/玲娜应显示为战局同款人形、带武器；开枪打她们会有误伤/背叛反馈。
- 剧情街区/室内应正常显示生命、弹药、武器栏和移动端战斗键；对话时才会隐藏 HUD。
- 进住所后门在背后反锁；标题“回城北”应回到街上，而不是直接传进屋里。
- 进 Straight 大厅改游戏性设置：不再被主模式存档回滚；回主模式后再被主模式锁恢复。

**兼容性**
- 旧 latest 不再覆盖当前 data；旧档丢失队伍会按 flags/章节记录补回，已写 `ally_dead_<id>` 的不会复活。
- 旧存档无 anchor 时按 flow.stage 的默认出生点；旧门会按新布局重建。

---
## 2026-11-29 · 第十七轮：个人线、音游改为个人献礼、好感分层语音

**原因**
- 之前的音游挂在第一晚/最后一夜，好感门槛只有 4~7，等于“听个音乐就能玩”，不符合“个人献礼、高好感、双方同意”的定位。
- 没有个人线；凯特/玲娜的爱情只在共通线里零散出现，无法承载“暧昧→恋爱→献礼”的完整弧光。
- 缺少与抚摸不同的“好感分层语音”；角色开口只存在于剧情和抚摸两处。

**新行为**
- 音游从共通线**彻底移除**：第一晚只到“并肩坐着”，沙城之前只到“亲额头/环抱”，不再触发音游。
- 新增个人线 `asaka.kate_route` / `asaka.lingna_route`：好感 ≥12 时从据点战术板进入；线内是多段选择（陪伴→握手→亲吻/拥抱→告白→请求→同意），最后以音游“个人献礼”收束。献礼门槛 `affectionMin ≥ 20`，且必须“先请求、再同意（timeLimit，超时停下）”。
- 个人线结局写 `*_route_done` flag 与 `compatibility`；计划树新增 `kate_line` / `lingna_line` 节点。
- 早期好感通胀下调：接头三个提问的最大加分从 +2 降到 +1，让开局好感基底更低、上升更慢。
- 据点新增 `AFF_GREET` 好感分层语音：打开角色面板/靠近时按好感档位说一句话（区别于 `_petText` 抚摸反应），由 `HomeScreen._speak()` 走浏览器朗读兜底。

**影响文件**
`src/story/asaka.prologue.js`、`src/story/asaka-plan.js`、`src/home.js`、`src/game.js`、`docs/wiki/Story-And-Missions.md`、`docs/wiki/Changelog.md`。

**验证**
- 全项目章节现在 14 章、323 节点，`next/timeoutNext/nextNode` 无断链；音游只剩个人线里的两处 `rhythm`（凯特/玲娜各一处），且都带 `affectionMin ≥ 20`。
- 第一晚/沙城之前的 `rhythm` 字段已全部删除；改为纯台词/亲吻/拥抱。
- 好感分层语音在角色面板 `bond` 与 `base` 两栏显示并朗读；抚摸按钮仍用 `_petText`，两者不串。

**兼容性**
- 已有存档无需迁移；个人线不影响主线攻占，可在进沙城前反复从战术板进入。已看过的个人线不会重播。

---

## 2026-11-29 · 第十六轮：剧情扩容到沙城之前、音游双门槛、用户可见文案去机制化

**原因**
- 序章之后没有可继续的剧情：第一次出击、银行、布雯、黑奈契与沙城之前都只有计划树节点，没有章节、任务或触发点。
- 音游挂在一句“接上电源/听电台”上，好感不到也会开，和“有兴致才发生”的设定不符；界面还直接写“NSFW 替代演出”，属于不该给玩家看的开发说明。
- 据点终端、标题大厅、背包与任务栏里大量文案在解释功能原理（“主模式与 Straight 分开”“这个存档锁定设置”“仓库容量预留”等），破坏角色口吻与世界沉浸。

**新行为**
- 序章四章扩写并加入好感差分：接头多一个试探问题，买房多一个“契上写谁的名字”的收束，第一晚的音游只在“好感≥4 且主动留下”时出现。
- 新增八章：`asaka.first_deployment`、`asaka.after_first`、`asaka.factory_brief`、`asaka.factory_after`、`asaka.bank`、`asaka.buwen`、`asaka.krona`、`asaka.before_sandcity`。任务链为 `first_deployment → factory_job → bank_job → buwen_job → krona_job → before_sandcity`。
- 新触发：据点大门（简报/工厂简报/按计划出击）、首次出战成功回据点（回来的人）、NF-17C raid 成功回据点（画册）、城东银行站点、城东废车场站点、城南检查线告示、据点终端（沙城之前）。
- 工厂 raid：`startAsakaRaid('factory')` 进入正式地图 `factory`，Boss 为 `boss_nipsel_leader`；`raidLimit/enemyCount` 只对主模式这一局生效，不改 Straight 地图定义；只撤离、没打掉 Boss 会被判为行动失败，任务保留可重打。
- 新增坐标 `bankDoor/buwenYard/kronaRoad`、街道地标“大陆银行/废车场”与交互站点；任务点走 `sites.js`，不手写坐标。
- 音游界面去掉“尺度说明/NSFW 替代演出”字样，改为呼吸/节拍氛围文案；结算标题改为“余韵/停在这里”，按钮改为“记住这一拍”。
- 据点终端改为房契/规矩/手头的事；标题大厅、新档设置、关于页、背包与任务栏文案改成世界口吻；`story.js` 的“无法存档”改为“此刻不能离开”。

**影响文件**
`src/story/asaka.prologue.js`、`src/story/asaka-plan.js`、`src/story/rhythm.js`、`src/content.js`、`src/locale/zh-CN.js`、`src/asaka/sites.js`、`src/asaka/field.js`、`src/game.js`、`src/home.js`、`src/title.js`、`src/story.js`、`src/plantree.js`、`src/bagUI.js`、`src/missions.js`、`maps/asaka_city.json`、`docs/wiki/Story-And-Missions.md`、`docs/wiki/Home.md`、`docs/wiki/Changelog.md`。

**验证**
- 新档：独白→接头→买房→第一晚→大门简报→出战→回据点“回来的人”→大门工厂简报→NF-17C raid→回据点“画册”→银行→废车场→检查线→终端“沙城之前”，每章都有有效 `next`，没有断链。
- 好感不足时第一晚的“留下来”选项锁定；好感≥4 时选择后才进入音游，直接听电台/接电源不会触发。
- 银行/废车场/检查线站点在对应 flag 前只给一句世界内提示，不误触发章节。
- 工厂 raid 只刷 `raidLimit` 个布置点；Boss 未死时撤离会显示“目标未确认死亡”，不推进剧情。
- 所有 `nextNode` 均落在 `AsakaSave.KEY_NODES`；`before_sandcity` 结束写入关键节点。

**兼容性**
- 旧存档不需要迁移；已看过的章节不会重播。新章节只写 flags 与 missions，不改 `flow.stage`；`continueAsaka` 会按 flags 补挂缺失任务。
- 本轮包含 NF-17C 工厂可玩 raid；`before_sandcity` 是当前终点，沙城夜营与结局留到下一轮。

---

## 2026-11-29 · 第十七轮·补记：区域控制、战利品入仓与归属、永久阵亡、Q 版角色面板、Prazing 实战

**原因**
- 大世界按组块拼装时，随机容器/Assee 可能落在住所或安全区旁边；早期不该出现这种“突然降临”的情节。
- 敌人没有领地概念：玩家在安全区开一枪，敌方可能跨半张图追过来。
- 缴获物只留在背包，没有回据点自动入仓；仓库物品没有“谁的东西”标记。
- 队友战死只是从本局消失，下一次仍会从名册里复活。
- 角色面板是一整墙数据，没有 Q 版立绘与分栏；好感只有等级词、默契只有定性词。
- Prazing 技巧大部分没有实际战斗效果。

**新行为**
- `src/asaka/sites.js` 新增 `deployRegions`：住所/南门/神庙/东高架为控制区或安全区，城北工业区与旧检查站为 Nipsel 敌对领区。
- `GameWorld.isInSafeZone/isHostileZone/regionAt`；敌方 AI 在 `_aiMoveTo` 不能踏进安全区，`_findTarget` 增加 38m 追击绳（patrolRadius+38），不会跨图追杀；安全区不挡子弹，只挡追击。
- 容器与 Assee 在主模式只生成在 `hostile` 区域，且离玩家插入点 85m 以上；没有合适点位就不生成，不回落到安全区。早期序章没有战区容器。
- 缴获物标记 `looted`，回住所自动进 `stash`（安全箱除外）；物品 `belongsTo` 记录归属（队长/凯特/玲娜/…），BagUI 显示归属徽标与详情。
- 队友/玩家的“东西”分开：AI 出战前从仓库取枪时把枪登记在自己名下，不再销毁；玩家拿走队友名下的枪会走同一件物品，避免复制；队友阵亡后其名下物品转回队长。
- 队友战死永久退队：`_removeDeadAlliesFromRoster` 从 `partyRoster/partyGear/party` 移除并写 `ally_dead_<id>` flag；退出战局也执行，不能靠退出重进复活。
- 出发前急救改为仿真化：只处理濒死/致死状态，拉回 20% 部位/25% 血容量并保留疼痛；回住所只做同样标准的稳定，想恢复要去床边休息。
- 音游界面恢复并强化尺度说明：「本段为音游代替演出，代替原 NSFW 内容；不含露骨描写或画面」；结算框同步标注。
- 角色面板改为二游式：左侧 Q 版立绘（`assets/chibi/*.svg`，缺失时首字占位），右侧基础/身体/技能/Prazing/默契分栏；默契显示具体数值 + 定性词，好感显示定性描述。
- Prazing 实战：`content.prazing[*].combat` 单一数据源；猫步移速、听羽感知、尾守爆炸/近战减伤、空间呼吸负面状态概率抵抗、血回声每 5s 标记 42m 内受伤敌人。

**影响文件**
`src/game.js`、`src/home.js`、`src/bagUI.js`、`src/content.js`、`src/story/rhythm.js`、`src/asaka/sites.js`、`src/asaka/deploy.js`、`assets/chibi/kate.svg`、`assets/chibi/lingna.svg`、`assets/chibi/buwen.svg`、`docs/wiki/Changelog.md`、`docs/wiki/Home.md`、`docs/wiki/Story-And-Missions.md`、`docs/wiki/Code-Reference.md`。

**验证**
- 部署后打开大地图：能看到蓝色控制区、金色中立区、红色敌方领区；容器/Assee 只在红色区域。
- 在安全区边缘对敌方开枪：敌人会还击，但不会越过安全区边界；离开安全区进入敌方领区才会被追击。
- 打完一局回住所：背包里的缴获物自动进大箱子，仓库格子右上角显示“队长/凯特/…”徽标。
- 队友阵亡后回住所/队伍面板：名字消失，下一局不再出现；角色面板显示 Q 版立绘与分栏，默契是数字。
- 神庙给玲娜供奉到 Prazing 后出战：观察移速/感知/尾守减伤/血回声标记是否有实际表现。

**兼容性**
- 旧物品没有 `belongsTo/looted`，不会自动入仓，也不会显示归属；新缴获从下一局开始生效。
- 旧 `party` 快照按翻译名存的键会在回住所时迁移为 `ally:<id>`。
- 旧存档阵亡名单没有记录；本版本起阵亡永久生效。

---
## 2026-11-29 · 第十五轮：存档频率、仓库闪退、出战队友开场倒地、好感/默契与 NSFW 标注

**原因**
- 自动存档仍然太密：新档写两次、每个章节开始和结束各写一次，序章里图标反复亮。
- 在住所里点仓库/打开背包会退回主菜单；`HomeScreen.close()` 里残留了“世界未运行就回大厅”的判断，据点暂停时会被误判。
- 出战开场队友直接倒地/濒死：上一局的部位、失血与负面状态被 `applyParty` 原样灌回本局。
- 角色面板只显示默契的定性词，看不到具体数值；好感也只有等级词。
- 音游没有说明它是 NSFW 的替代演出。

**新行为**
- 自动存档只保留：新档 `prologue_start`、接头完成 `squad_formed`、买房完成 / 第一晚结束 `base_purchased`；章节开始不再写盘，独白结束不再重复写。
- 剧情演出期间 `AsakaSave.suspend=true`：节点 effects 只改内存，章节结束或退出时才落地；`saveLatest` 用 `force:true` 保证中途退出也不丢档。
- `saveLatest` 支持 `notify:false`：切后台/锁屏静默写；关闭页面、主菜单退出、行动结束才亮退出存档图标。
- 关闭据点面板不再调用 `_quitToMenu()`；仓库打开增加运行世界检查与异常兜底。
- 出战开场 `_stabilizeDeploymentParty()`：清负面状态、部位/血容量拉回可行动下限；在 `world.start()` 后与 `applyParty` 后各执行一次，杜绝读档带回来的濒死状态。
- 回到住所时 `_recoverPartyAtHome()`：把队伍存档里的濒死/持续负面状态恢复为据点可生活水平，角色面板不再一直显示危重；玩家自己的伤仍需主动休息。
- 队友实体补上 `charId`，队伍持续状态/角色面板/装备建议使用同一套 `ally:<id>` 键，不再退回翻译名。
- Esc 优先级：背包、据点面板、任务页、设置各自关闭，不再直接弹暂停菜单/主菜单观感；出战规划板自己的 Esc 不会被重复处理。
- 角色面板新增：好感定性描述（AFF_DESC），默契显示“具体数值 + 定性词”。
- 音游界面标注「尺度说明：本段为音游代替演出，代替原 NSFW 内容；不含露骨描写」，结算副标题同步标注；个人线高好感节点接入该音游；第一晚只到并肩坐着，不强制进入音游。

**影响文件**
`src/game.js`、`src/home.js`、`src/asakaSave.js`、`src/story/rhythm.js`、`src/story/asaka.prologue.js`、`docs/wiki/Changelog.md`、`docs/wiki/Story-And-Missions.md`。

**验证**
- 序章全程只在接头完成、买房完成、第一晚结束时亮“已自动保存”；切后台不再闪图标，退出到主菜单亮“退出前状态”。
- 住所里点大箱子能稳定打开仓库，关闭后仍在住所；不会回主菜单。
- 读一个队友濒死的旧档再出战：开场提示“出发前急救”，队友能正常移动/射击，不会一进场就倒地。
- 角色面板能看到默契数字与好感描述；音游界面能看到 NSFW 替代说明。
- 打开仓库后按 Esc 只会关背包；关闭据点面板不会回到主菜单；回到住所后队伍面板不再显示“危重/濒死”。

**兼容性**
- 已有存档无需迁移；只是减少自动存档写入点。
- 旧 `latest` 快照仍可读；`notify` 只是写入参数，不进入存档结构。

---
## 2026-11-28 · 第十四轮：主世界 3D 化（街区/住所/土地管理部/神庙）、真实序章流程、出战大地图、设置锁定

**原因**
- 第十三轮的“据点”是一整屏 DOM HUD：住所、神庙、土地管理部都只是面板，不是玩家能走进去的地方。
- 新档序章在 160m 的 void 空图里自动弹字，没有城市、平民、路线和 3D 建筑；买完房点“继续游戏”会直接进 asaka_city 的 320m 方块图并刷敌人，被当成一场莫名其妙的战局。
- 出战只有楔形/分翼/一线三个按钮，不能按地形自由摆点位；神庙收信用点而不是 Assee。
- 游戏性设置在新档后仍可在大厅修改；4 个预设没有“自定义”入口；存档图标每次写字段都亮。

**新行为**
- `maps/asaka_city.json` 重建为 480×480 城北街区：7 条道路、190 个碰撞体（114 栋建筑）、134 个街景道具、22 个平民锚点、10 个北区敌人点位、2 个撤离点；带 `city.roads/landmarks/props/civilians/districts` 数据。
- 新现场层 `src/asaka/field.js`：城市路面/路缘/广场/路灯/摊位/树/长椅/招牌/3D 建筑招牌；平民只会逃跑；凯特、玲娜、办事员、祭司为实体 NPC 与浮动名牌；室内（住所/土地管理部/神庙）有墙体、天花板、暖光、家具、交互站点。碰撞与网格同源于 `getFieldLayout()`，家具/墙用 `noMesh/noPoi` 交给现场层画。
- 新流程 `GameApp.enterAsakaLocation`：街区/室内一律 `peaceful`（无敌人、无撤离点、不刷 Straight 任务）；`startAsakaDeployment(plan)` 才进入有敌人的城北战区。
- 序章拆为 `asaka.monologue / asaka.meet / asaka.purchase / asaka.firstnight` 四章；买房谈价（付清/首付欠款/私下塞钱）与三人房契；章节播完由 `onStoryEnd` 唯一推进 `flow.stage`，`continueAsaka` 按阶段回到街区/住所，绝不直接开战。
- 3D 交互：Tab / 「互动」按钮统一走 `GameWorld._scanNearby → FieldSystem.interactStation`；住所大门打开“去街区 / 出战准备 / 留下”选择；大门/大箱子/终端/战术板/床/供坛/队友抚摸都是实体站点。
- 出战大地图 `src/asaka/deploy.js`：Canvas 战术图、插入区、目标点、敌情、自由拖拽队员、角色（突击/狙击/支援/侦察/盾卫）与战术（跟随/牵制/绕后/守点/自由猎杀）、阵型一键模板 + 仍可自由拖动、建筑内落点校验；确认后写 `_deploymentPlan`，队友按绝对坐标进场。
- 队友配装：出战前 `_autoEquipAlliesFromStash()` 只从仓库挑更好的枪（优先自己的/无主武器），失去仓库物品；角色/战术写入本局 AI 距离、侵略性、感知与守护点。
- 神庙改收 **Assee**（普通 20 / 全图广播 60），`AsakaSave.data.assee` 入档；祷词/概率/默契仍走 content 的 `prazing/temple` 表。
- 新档设置：4 模板 + 「自定义模板」按钮（打开同一套设置面板自行勾选）；`lockedGameplay` 快照写入存档，之后在大厅/战局/设置页任何入口都被 `_enforceGameplayLock` 回滚，体验性设置不受影响。
- 存档图标只在 `saveKeyframe`（自动存档）与 `saveLatest`（退出前状态）触发；普通字段写入静默。
- 旧 DOM 据点面板保留为“面板”（队伍/仓库/终端/休息/供奉），由 3D 站点打开，不再承担据点主界面；出战 DOM 面板删除。

**影响文件**
`src/game.js`、`src/home.js`、`src/title.js`、`src/content.js`、`src/missions.js`、`src/asakaSave.js`、`src/story/asaka.prologue.js`、`src/asaka/field.js`（新）、`src/asaka/deploy.js`（新）、`src/asaka/sites.js`（新）、`maps/asaka_city.json`、`docs/wiki/Changelog.md`、`docs/wiki/Home.md`、`docs/wiki/Story-And-Missions.md`、`docs/wiki/Code-Reference.md`。

**验证**
- 新档：设置页出现 4 模板 + 自定义；开始后从城南旧公路出生，播完独白任务栏变为“接头”，跟金色光柱走到市场口自动触发与凯特/玲娜的长对话。
- 入队后两人作为跟随 NPC 走在身边；到土地管理部（东城区掉漆三层楼）门口按互动进入登记大厅，柜台谈价买房；出大厅后跟指引走到城北住所，进门播第一晚。
- 在住所里：大箱子打开仓库网格、终端显示 CP/Assee、战术板打开角色面板、靠床休息、走到大门选择“去街区/出战准备”。
- 出战准备打开大地图，可拖动凯特/玲娜并选角色/战术，确认后从选定插入区进入城北战区；敌人只在北区，插入区 170m 外。
- 设置页游戏性项灰掉并显示“已在本存档开局时锁定”；改预设会提示并回滚。退出/自动存档才亮右上角图标。

**兼容性**
- 旧存档：`AsakaSave._read` 补 `flow/assee/lockedGameplay/partyGear`；首次读档按“已独白/已入队/已有住所”推断阶段，并在第一次读档时定格当前游戏性设置。
- 旧 `asaka.opening/prologue` 章节 id 仍指向独白；旧 `asaka_void` 地图保留但新流程不再使用。
- 旧地图 JSON 没有 `city` 段时，Field 只画地面/交互点，不会报错；出战时 `asaka_city` 仍使用同一份地图 JSON。

---
## 2026-11-28 · 第十三轮：无人机/移动/Moments 手感；剧情机制层、结算音游、任务与新序章

**原因**
- 操控无人机时武器枪模仍挂在屏幕；走路与疾跑都太慢、冲刺没有明显速度差。
- Moments 一落地就容易进入屠杀，缺少战术小队式的互相报点；收枪/脱离后仇恨也不降。
- 剧情只有逐字与普通选项，缺少限时问答、长期好感/条件/能力效果、结算回顾、语音接口与音游。
- 主模式新档空手进图；没有初始模板、初始财产与主线任务显示。

**新行为**
- 无人机分支在 return 前隐藏 `weaponGroup`，退出后由正常视口逻辑恢复。
- `content.movement`：行走 ×1.20、冲刺 ×1.80/1.85、冲刺 FOV +16、加速度与地面摩擦重调；玩家不再“黏在地上”。
- Moments：警告期 14s；新增战术电台（按职责报方向/距离/动作）；玩家收枪 8s 或脱离 45m 12s 后降级回容器警戒；再次持械靠近会重新升级。
- 剧情机制：限时选择 + 超时沉默分支、选择/节点条件、好感和 flags/属性/物品/队伍/信用点/任务/计划节点/函数命令效果、负面状态闸门（带继续口）、总结算框（定性好感 + 选择回览）、语音三接口（本地音频/远端 TTS/浏览器朗读，不提供重听）。
- 结算音游：四轨、氛围值实时提高谱面速度/复杂度、默契值长期写入角色属性、玲娜偏快/凯特偏慢、过低会中断、结束弹结算框。
- 任务系统：`content.missions` + `AsakaSave.data.missions`；左上角只显示当前主线（带章节阴影），点击进入任务页；小地图任务点。
- 新档：4 个玩法模板选择、初始 AR-556/P9/护甲/背包/弹药、4200 信用点；新序章「沙尘里的第一间房」包含政治自白、接头、限时问答、入队、买房、据点第一晚与可选音游。入队后本局直接生成凯特/玲娜队友，使用角色初始配装，后续战局继续随队。
- 存档：主模式新增队伍、属性、默契、信用点、住所、任务字段；退出保存沿用 `saveLatest`。两者仍是 localStorage 固定槽位本地存档，没有运行时导入/导出。
- 据点：DOM 大厅（仓库/终端/任务/休息）、队伍角色面板与抚摸、队友装备交给/拿回与建议、神庙供奉/Prazing 祷词、可拖动队伍站位的出战准备；城北战区复用工厂大布局并加入逃跑平民；战后回据点短对白与技能经验。

**影响文件**
`src/game.js`、`src/content.js`、`src/story.js`、`src/story/asaka.prologue.js`、`src/story/asaka-plan.js`、`src/story/rhythm.js`、`src/missions.js`、`src/home.js`、`src/title.js`、`src/asakaSave.js`、`maps/void.json`、`maps/asaka_city.json`、`docs/wiki/Story-And-Missions.md`、`docs/wiki/Home.md`、`docs/wiki/_Sidebar.md`、`docs/wiki/Code-Reference.md`、`docs/wiki/Data-Driven.md`、`docs/wiki/Changelog.md`。

**验证**
- 无人机操控时枪模消失，退出恢复；走路/疾跑速度差明显。
- Moments 落地先警告，并能在电台里听到互相报点；收枪或跑远后他们回到容器警戒。
- 新档可选 4 模板，进图有枪有甲；序章限时问答会走沉默分支，结束有结算框；选择“和玲娜听收音机”进入音游。
- 左上角显示当前主线与阶段，点击可打开任务页并标点；退出重进主模式存档保留队伍/信用点/任务。

**兼容性**
- 旧 `asaka.prologue` id 作为 `asaka.opening` 别名保留；旧地图触发点仍可用。
- 旧存档缺的新字段由 `AsakaSave._read` 自动补默认值。

---

## 2026-11-28 · 第十二轮：无人机体力/仇恨、AI 真实弹匣与配装、镜面反光与遮光罩、狙击小兵削弱

**原因**
- 操控无人机时 `_updatePlayer` 在体力结算前 `return`，本体永远不回体力。
- AI 武器由 `_buildWeapon` 直接塞满弹链，既没有实体弹匣，也不会掉落弹匣/配件；所有人端同一块方盒，像全员裸枪。
- 狙击镜反光只有 0.075m 小球 + “反光：约 xx m”文字警告，玩家在视野里几乎看不到白色光源。
- 玩家自己的倍镜也会反光，但没有消除手段。
- 无人机对 AI 的“嘲讽”权重过高，玩家贴脸时 AI 仍优先抬头打飞机。
- 小兵狙击在架枪稳定后仍过于致命。

**新行为**
- 无人机操控期间按静止速率回体力，复用 `_regenPlayerStamina`（体力恢复唯一入口）。
- AI 武器先在 `lootInv` 生成真实武器 item，再装 `stdMag` 标准弹匣和 `aiLoadout` 配件，最后从 item 重建运行时；没弹匣的枪玩家与 AI 都不能开火。弹匣/配件随尸体掉落。
- AI 外观按实际武器与配件重建（机匣、枪管、弹匣、倍镜、遮光罩、枪口件、枪托、握把），替换 engine 占位方盒。
- 敌方狙击反光改为白色核心 + 添加混合光晕，持续约 1.1s、更亮更大；删除原文字警告。
- 新增 `lensHood` 硬点与 `lens_hood` 遮光罩：只在装 2 倍及以上倍镜时出现，`glintMul=0` 消除反光；玩家开镜反光会被视野锥内且有视线的 AI 注意到。
- 无人机仇恨按 `aiRules.drone*` 加权：玩家近距可见/刚命中敌人时大幅降低抬头兴趣；无人机状态中玩家进入 `droneBreakRange` 立刻转火活人；打无人机也消耗真实弹药。
- 小兵狙击只对非 Boss/Moments 生效：`enemySpreadMul 3.4`、架枪稳定 2.6s、未稳定再 ×2、锁头率 1%，点射冷却 1.4~2.6s。数值在 `weaponRules.sniper`。

**影响文件**
`src/game.js`、`src/content.js`、`src/inventory.js`、`src/bagUI.js`、`src/engine.js`、`docs/wiki/Changelog.md`、`docs/wiki/Home.md`、`docs/wiki/Code-Reference.md`、`docs/wiki/Data-Driven.md`。

**验证**
- 操控无人机 10s 后退出，体力应明显回升；正常移动/冲刺恢复速度不变。
- 敌人尸体上的枪能搜到弹匣和瞄具/枪口等配件；AI 弹匣打空后会换弹，不会凭空连射；狙击手手里的枪有倍镜，近距离枪不再全是方盒。
- 与敌方狙击对枪：应能看到明显的白色反光点，不再弹距离警告；给玩家 4 倍/6 倍镜装上遮光罩后开镜不再被 AI 因反光发现。
- 玩家站到无人机附近/贴脸时，敌人应优先打玩家；无人机不再把整队仇恨吸走。
- 中远距离被小兵狙击命中的频率应下降，第一枪（未架稳）明显更飘；Boss 狙击不变。

**兼容性**
- `WEAPON_ATTACH_SLOTS` 从 8 项扩到 9 项；旧存档武器在 `normalizeLoaded` 时自动补 `lensHood: null`，无需迁移。
- AI 运行时改为从真实 item 构建；`reserve` 是 Inventory getter，旧的直接赋值已改为 `consumeReserve`/实物补弹。

---

## 2026-11-28 · 第十一轮（补记）：开火方式归位 / 屏息开关 / 自动开镜与自动屏息

- 移动端与桌面 HUD：开火方式按钮移到弹药数字下面，和侧瞄同一行；屏息按钮回到移动端左侧原位。
- 屏息改为移动端点按切换（PC 的 H 仍可按住）；新增体验性设置「开火自动开镜」「开镜自动屏息」，随分模式设置持久化。
- 主模式/Straight 双库存与仓库多选卖出沿用第十轮。

**影响文件**
`index.html`、`src/game.js`、`src/engine.js`、`docs/wiki/Changelog.md`。

---

## 2026-11-28 · 第十轮：主模式 / Straight 双库存、主模式队伍状态、仓库多选卖出

**原因**
- 主模式与 Straight 共用 `GameApp.inventory`，开主模式会读到 Straight 仓库，退出还会写回 Straight。
- 主模式应当是持续存档（含队伍身体状态），Straight 应当是一过性；主模式仓库只应在游戏内管理。
- Straight 仓库需要批量卖出，而不是逐个打开详情。

**新行为**
- 双库存：`straightInventory` 与 `asakaInventory` 各自持久化，`activeMode` 决定 BagUI/GameWorld 使用哪套。
- 主模式新档新建空 Asaka 库存；继续/回档从 `AsakaSave.data.inventory` 反序列化；Straight 不再被读写。
- 主模式大厅禁止打开 Straight 仓库（B 键与 BagUI.show 双重拦截）；主模式详情隐藏卖出/丢弃。
- `AsakaSave.data.party` 保存玩家/队友部位、伤口、失血、封堵与效果；`GameWorld.serializeParty/applyParty` 在关键节点/退出/继续时同步；Straight 不写。
- Straight 仓库新增「多选卖出」：点选多件、按 0.8 估值卖出；容器有内部物品时禁止直接卖。
- 主模式战斗/剧情仍不结算 Straight 掉落；主模式死亡路径后续再接“回关键节点”。

**影响文件**
`src/game.js`、`src/bagUI.js`、`src/asakaSave.js`、`docs/wiki/Inventory-And-Ammo.md`、`docs/wiki/Changelog.md`、`docs/wiki/Home.md`。

**验证**
- 开主模式新档不应看到 Straight 仓库物品；B 键在大厅无效，战局内只显示主模式背包。
- 主模式退出再继续，装备/部位/伤口/效果保留；Straight 仓库不受影响。
- Straight 仓库多选卖出：选中几件、一次结算，仓库与 credits 正确；容器内部有物时不能直接卖。
- 切换主模式/Straight 后背包内容立刻切换，不串仓。

---

## 2026-11-28 · 第九轮：大厅清理 / 两类存档 / 计划树长图 / AI 脱困与反群聚

**原因**
- 主大厅已有背景图后，代码再渲染 ASAKA 标题/LA/协议水印会重复；设置入口也应在大厅菜单里。
- 计划树会剧透未来节点，且只有单个 autosave；用户明确存档分两类：退出前最新状态 + 所有重要节点。
- 移动端屏息/侧瞄应回到弹药下方；左/右倾按钮与开火重叠；上方按钮需要上移。
- Straight 中 Assee 几乎每局都出（旧调试 localStorage 残留）；Moments 落地即仇恨；AI 群聚/站桩/卡墙。
- 投掷物提示过于精确；大厅/页面切换缺少过渡。

**新行为**
- 主大厅：移除 ASAKA 大字、左上 LA、右下协议水印；背景图接 `assets/lobby-bg.jpg`，缺失时用渐变。设置移到「关于」下方。
- 计划树：从根到当前节点点亮；未来节点只留无字拟态枝、不可点。支持随节点增加自动变高并上下滚动；金色粒子/光晕。重要节点显示三环结存档点。
- 存档：`AsakaSave` v2 分 `latest`（退出/切后台/行动结束时写）与 `keyframes`（每个重要节点一份，可回档）；计划树可读取任一重要节点或最新状态。
- 移动端：屏息/侧瞄移到弹药下；左倾/右倾改名左/右并上移；投掷/医疗/模式按钮上移。
- AI：交火名额最多 4 人，其余在 16m 外待命；小队警报 13m、最多 3 人；枪声 30m 内才调查。
- AI 脱困：卡墙 1.6s 强制侧向绕行点；A* 进度检测、同阵营分离、换枪冷却，减少站桩。
- Assee：默认概率 0.6→0.22；`LaiAsaka_AsceDebug` 旧键清除，且只有开发模式才允许强制。
- Moments：召唤后 8 秒警告保护期，贴脸 2.8m 内也先警告；之后才按持械逼近/逗留判定。
- 投掷物提示：只显示图标与大致方向，不报距离/引信/类型。
- 过场：主大厅/计划树/关于/剧情/弹窗/按钮增加淡入与位移动画。
- 授权：代码改为 Apache-2.0，资产仍 CC BY-NC 4.0。

**影响文件**
`index.html`、`src/game.js`、`src/plantree.js`、`src/title.js`、`src/asakaSave.js`、`src/content.js`、`src/locale/zh-CN.js`。

**验证**
- 大厅无重复 ASAKA/LA/水印，设置位于关于下方；背景图放 `assets/lobby-bg.jpg` 后显示。
- 计划树未来节点无文字且点不到；退出后重开可读最新状态，重要节点可逐个回档；长树可滚动。
- 移动端屏息/侧瞄在弹药下、左/右不再压开火；Straight 中 Assee 不因旧调试每局必出。
- 工厂横墙附近队友能绕行；Moments 落地先警告；投掷物提示只有图标与方向。

---

## 2026-11-28 · 第八轮：主大厅 / 计划树 / 剧情系统 / 分模式设置 / AI 识别

**原因**
- 主模式进入整体设计阶段：需要正式大厅、计划树存档与 3D 剧情，而不是继续用 Straight 测试界面。
- 设置共用一份快照且不持久化；敌人远近识别差距不足；队友不会锁定真正攻击者；AI 投掷不考虑弹墙。
- 移动端开火键压住开火模式/侧瞄；脚本散在根目录。

**新行为**
- 主大厅：背景占位、左下菜单（开始/继续/计划树/Straight/关于）；继续按钮按存档禁用。
- 计划树：黑底金色 SVG，带唯一自动存档三环结图标；关键节点才落盘，只能回关键节点。
- 主模式存档 `AsakaSave` 独立；剧情 flag、选择轨迹、好感度、autosave 同源。序章结束写 `prologue_end`。
- 剧情 `story.js`：3D 场景内 UI，点击/空格推进、选项、打字机；演出暂停世界、隐藏 HUD/控件，不许存档/背包。序章 `src/story/asaka.prologue.js`，空图 `maps/void.json`。
- 设置 `ModeSettings` 按 asaka/straight 存 localStorage；旧 `flags.profileConfig` 迁移到 Straight。
- AI：4m 内不吃视野锥；警觉度/反应随距离缩放；受击按弹道找攻击者；队友被击后朝来源搜索；近距离不频繁换枪。
- AI 投掷：抛物线采样，命中墙/容器/顶板不扔。
- 移动端：开火键上移；开火模式/侧瞄改为 ACTION_MAP 独立按钮。
- 文件：脚本移入 `src/`，文案 `src/locale/`，剧情 `src/story/`；地图仍根 `maps/`，按 `../maps/` 解析。
- 授权：代码 Apache-2.0，资产 CC BY-NC 4.0。

**影响文件**
`index.html`、`src/*.js`、`src/locale/zh-CN.js`、`src/story/*.js`、`src/{asakaSave,settings,title,plantree,story}.js`、`maps/void.json`、`assets/game-icon.svg`。

**验证**
- 大厅→开始游戏→空图序章可点击/选项/无 HUD；结束回大厅，计划树亮枝且有自动存档。
- 主模式与 Straight 设置互不覆盖，刷新仍保留。
- 4m 内敌人能立刻发现；队友被背后打中会转向来源。
- 移动端开火键不挡开火模式/侧瞄。

---

## 2026-11-28 · 第七轮：多设备独立 / 侧瞄 / 狙击 AI / 无人机 / 尸体搜索 / 持械重量 / 开局整备

**原因**
- 两件战术灯同时装时，只有第一件有实际照明，看起来像互相顶掉；激光同类问题。
- 侧瞄具只有数据，没有切换键/按钮，等于摆设。
- 敌方狙击 AI 在远距离过于精准、锁头概率高，且没有镜片反光；玩家缺少发现/反制线索。
- 玩家/队友缺少对敌方侦察无人机的处理；队友尤其不会主动打无人机。
- Moments 未仇恨时仍可能投伤害性投掷物；用户要求只让无人机观察位置。
- 负重只看总重，不看当前手持武器重量；端着机枪和步枪走路没有区别。
- 尸体一打开就显示所有战利品，没有搜索过程。
- 开局队友没有整备/观察阶段，直接进入跟随/交战。
- 近战和投掷物仍能右键开镜。

**新行为**
- 多设备：`activeLasers/activeLights` 全部独立；最多同时渲染两束激光、两盏聚光灯，电量分别扣除；关闭一件不会影响另一件。
- 侧瞄：新增 `sideSight` 动作（PC `F4`、移动端按钮、HUD「侧瞄」按钮）；开镜时枪身侧倾 45°、FOV 保持 1x、散布按侧瞄修正；未装侧瞄会提示。
- 狙击 AI：增加 1.2s 架枪/索敌时间，敌方狙击散布 ×2.6，刚索敌 1.8s 内再 ×2，锁头概率从 5% 降到 2%；有视线且持续瞄准时周期性出现镜片反光（3D 高光 + 屏幕方向距离提示）。
- 无人机：玩家原有击落逻辑保留；队友新增 `_allyAttackEnemyDrone`，有枪线时主动射击敌方侦察无人机。
- Moments：未仇恨阶段 `_considerGrenade` 直接拒绝、无人机不投伤害载荷、被动队员 `targetEntity=null`；只保留侦察标记与观察。
- 持械重量：`p.heldWeight` 每 0.25s 从当前手持武器（含配件）计算；`_heldWeightMul` 降低移速（重枪最多 -22%），并提高疾跑体力消耗。
- 尸体：死亡时所有 `lootInv` 物品 `searched=false`；尸体装备槽也显示 `?`；可逐件点击搜索，也可一键「搜索尸体」读条（1.2~6.5s），中途打断保留已翻出的物品。
- 开局整备：队友出生进入 `prep` 状态 7~12s，蹲在玩家侧后掩体、检查弹匣/扫视，不主动散开；看到敌人才转战斗。
- 近战/投掷物：右键 ADS 被强制关闭，不再产生开镜 FOV/散布收束。

**文件**
- `game.js`
- `bagUI.js`
- `index.html`
- `docs/wiki/Changelog.md`
- `docs/wiki/Home.md`
- `docs/wiki/Code-Reference.md`

**验证**
- 装握把灯 + 侧轨灯，分别打开：应有两盏灯同时照亮不同方向；关一件另一件不灭。
- 装侧瞄后按 F4 / HUD 侧瞄按钮：开镜不放大、枪身侧倾；再按关闭。
- 远处敌方狙击手：先看到镜片反光，命中明显比以前散；不应再被 100m 外连续爆头。
- 让 Moments 在未仇恨状态靠近：只看到侦察无人机标记，不应吃伤害性投掷物。
- 尸体：打开后装备与物品均为 `?`；点「搜索尸体」读条，打断后已翻出的保留。
- 开局 10s 内队友应蹲守观察；端机枪走路应比步枪更慢、疾跑更费体力。
- 拿刀/空手/手持投掷物时右键不应开镜。

**兼容性**
- 旧武器的多设备 `deviceOn` 缺省关闭；侧瞄没有额外存档字段（按武器实时判断）。
- 狙击反光只影响表现与提示，不改变伤害/弹道。
- 尸体搜索只改 `searched` 表现，不改变物品归属、重量或 AI 库存。

---

## 2026-11-28 · 第六轮：战局内设置 / 备用弹匣 / 队友导弹与烟雾 / Moments 被动 / 烟雾弹

**原因**
- 设置按钮只在主菜单，战局里无法调灵敏度/陀螺仪；用户明确要求战局中可调体验性设置。
- 上一轮虽然做了实体弹匣，但默认只发一个弹匣，R 键在无备用匣时逐发压弹，30 发步枪要压十几秒；用户要的是“进战局前压好多个满匣，换弹只换匣”。
- 队友仍然：遇到导弹不躲、不尝试枪击拦截；满血少掩体、枪线保守不足；烟雾/新机制不会用；HP/护甲/命中偏弱。
- Moments 仍会因为“进入警告距离 + 警告时间到”自动开战，玩家只是路过/观察也会被打。
- 游戏里没有烟雾弹，缺少切断枪线、撤退救人的基础战术道具。

**新行为**
- 战局内 HUD 新增 ⚙ 设置按钮：打开时暂停世界并释放鼠标；只显示体验性设置（灵敏度/陀螺仪/瞄准方式等），关闭后恢复。游戏性 HUD/辅助/调试仍只能在菜单改。
- 弹匣：制式券按档位附带备用满弹匣（轻 1 / 标准 2 / 重装 3 / 特种 4，副武器 0~2），从随身散弹逐发压满；HUD 显示“备用弹匣 N”。R 键优先换已压好的匣；没有满匣时才逐发压当前匣，并明确提示“备用弹匣已用尽”。菜单新增“整备弹匣”一键把所有弹匣从散弹压满（仅战局外）。
- 队友：HP 165 起、护甲下限 Lv4、命中率提升；对友军枪线余量加大；新增烟雾战术（重伤/挨打/后撤时在敌我之间拉烟）、导弹防御（横移规避 + 有枪线时尝试用子弹打爆来袭导弹）、保留原有掩体/蹲趴/近战/躲雷。
- Moments：移除“进入 22m + 警告时间到”自动开战；只有贴脸 4.5m、持械在 8m 内停留 4.5s、开火且视线可见、持核心、主动攻击等明确挑衅才转战斗。
- 烟雾弹：新增 `nade.smoke`，定时发烟 20s、半径 8.5m；烟幕遮挡 AI 视线（`_smokeBlocksLine`）但不阻挡子弹；玩家投掷轮盘、制式券标准及以上、AI 队友均可使用。

**文件**
- `game.js`
- `content.js`
- `bagUI.js`
- `index.html`
- `locale.zh-CN.js`
- `docs/wiki/Changelog.md`
- `docs/wiki/Home.md`
- `docs/wiki/Code-Reference.md`
- `docs/wiki/Inventory-And-Ammo.md`
- `docs/wiki/Game-Design.md`

**验证**
- 战局中按右上角 ⚙：世界暂停，只能改体验性设置；关闭后恢复并重新锁定鼠标。
- 制式券标准档进战局：HUD 显示备用弹匣 2；打空一个匣按 R 应直接换匣，不再逐发压弹；菜单里“整备弹匣”可一键压满所有弹匣。
- 队友遇导弹应横移并出现枪击曳光；低血/挨打时应拉烟；友军不应再频繁被队友枪线误伤。
- Moments 不主动攻击路过的玩家；只有贴脸/持械久留/开火被发现/持核心才开战。
- 投掷轮盘出现烟雾弹，落地后烟幕遮挡 AI 视线但仍可穿烟射击。

**兼容性**
- 旧存档没有 `spareMags` 时按 0 处理；现有弹匣/枪内子弹不迁移、不重置。
- 新烟雾弹只追加内容表；旧投掷轮盘/医疗轮盘自动列出。
- HUD 新增 `#ammo-spares`，旧 DOM 缺失时 `_setText` 安全跳过。

---

## 2026-11-28 · 第五轮：跳跃惯性 / 全硬点配件 / 实体弹匣压弹 / 队友战术 / 稳定性与击倒

**原因**
- `Body.friction` 在空中也生效，起跳后水平速度被地面摩擦迅速刹停；更严重的是物理睡眠只看水平速度，垂直起跳会在半空“睡着”并跳过重力积分，表现为定在空中/平地跳。相机 bob 幅度 6cm、频率偏高，走路像坐船。
- 配件详情写死 `['muzzle','sight','mag','grip']`，后加的枪托/侧瞄/侧面战术具/枪口贴片看不到；同类设备共用 `p.laserOn/p.lightOn`，两件激光/灯只能同开同关。
- 弹匣虽然独立存弹，但战局内不能逐发压弹；R 键没有备用弹匣时瞬间装满；转轮/管式/内置弹仓也被要求装弹匣，导致 `.357` 转轮、`sr762`、`sg12` 无法开火/换弹。
- 制式券配件按数量随机抽取，常出现同槽重复而被丢弃，主武器只有 0~3 件且副武器无改装。
- 大厅预设点击后不重绘，`menuState` 与 `ProfileSystem.currentProfileId` 可能脱节；设置页把灵敏度、HUD、调试混在一起。
- 敌兵 TTS 在“speak 成功但没声音”的 WebView 中没有兜底；声纹把图形投影到声源世界坐标，方向容易跑到人物背后。
- 队友 `_updateAlly` 绕过主状态机，不躲雷、不切近战、满血不找掩体、模型蹲/趴不变化；没有可选的剧情向小队保护。
- 没有身体稳定性/失稳/爆炸击倒：尾击、拳击、冲击波只扣血，不限制操作。

**新行为**
- 跳跃：摩擦只在接地时生效，空中仅保留 0.04 空气阻力；物理睡眠改为“接地 + 三轴速度都很小”才允许，空中不会睡死；人类/Prazer 起跳初速 7.0/8.4m/s；空中控制 3.6m/s²；跳跃改为按键沿触发，不能按住连跳。步行 bob 降到最高约 2.4cm，频率降低。
- 配件：详情从 `WEAPON_ATTACH_SLOTS` 单一真相源渲染 8 个硬点；每件激光/灯有独立 `item.deviceOn`，HUD 与背包详情都能单独开关；侧轨设备有独立出射点。
- 弹匣：`Inventory.normalizeMagazine/loadOneRoundIntoMagazine/unloadOneRoundFromMagazine/loadOneRoundIntoWeapon`；战局内拖弹药到弹匣/枪或点“压 1/装满”会启动 `ActionProcess(id='loadmag')`，按 0.42~0.85s/发逐发压入，移动/开火/受伤可中断，已压入子弹保留；进程锁定弹匣、武器与当前弹药堆。`feed: 'cylinder'|'internal'|'tube'|'belt'` 的武器不再需要弹匣，转轮/管式/内置弹仓逐发装填；12.7mm 与各枪专用制式弹匣补齐（SMG9 不再被 15 发手枪匣砍半）。
- 制式券：按硬点去重生成 3/4/5 件主武器改装 + 1/2 件副武器改装，不再互相抢槽。
- 大厅：预设选项改为专用渲染，点击后以 `ProfileSystem` 为准重绘并持久化，始终只有一个“当前”；游戏性设置与体验性设置分区，体验性设置跨预设/重启保留；陀螺仪灵敏度持久化、双事件源、无数据提示、基准重置与 pitch 方向修正。
- 队友/敌人：`_setProne` 与模型蹲/趴缩放；队友脚边有爆炸物立即散开、贴脸自动拔刀近战、满血遇到多敌/刚挨打也会主动找掩体；狙击型 AI 远距离趴下据枪。
- 小队完整性保护（游戏性设置，默认关闭）：队友受伤 ×0.35~0.45，致命伤转为半血重伤，医疗读条 ×0.7、医疗量提升，敌人对其散布 ×1.35。
- 稳定性：新增 `_stability`，拳/尾击/枪托按力量差造成失稳（散布/后坐/移速惩罚，<28% 禁止开镜）；爆炸冲击波按剩余能量击倒玩家/AI，击倒期间无法移动/开火/换弹/技能，起身有 0.65s 踉跄。
- 声纹：改为屏幕中心方向环，正前方=上、右侧=右，距离越近环越小、竖线越高；不再投影到声源坐标。
- 语音：敌兵 TTS 始终叠加一层可定位的 `voice_radio` 兜底，首次交互解锁 TTS，降低全局/单位播报节流。
- 快速近战：新增 `quickMelee`（PC F2 / 鼠标中键，移动端按钮），靠近 2.9m 自动提示；优先随身刀、无刀拳击，不切换当前枪械。

**文件**
- `game.js`
- `engine.js`
- `inventory.js`
- `content.js`
- `bagUI.js`
- `index.html`
- `docs/wiki/Changelog.md`
- `docs/wiki/Home.md`

**验证**
- 跑动中跳跃应保留水平惯性，落地不再“平地跳”；步行/疾跑镜头晃动明显收敛。
- 枪械详情能看到 8 个硬点；装握把激光 + 侧轨激光后可分别开关；制式券主/副武器都有多件改装。
- 转轮手枪/`sr762`/`sg12` 无弹匣可开火；打空后 R 逐发装填；可拆弹匣枪没弹匣无法开火；拖散弹到弹匣会进入“压弹”进度，移动可中断且已压子弹保留。
- 大厅切换四个预设只有一个高亮；返回菜单/重启后仍是上次预设；灵敏度/陀螺仪设置不再被预设重置。
- 队友遇雷散开、贴脸拔刀、满血也会进掩体并蹲下；开启小队完整性保护后致命伤变半血重伤。
- 靠墙/贴掩体开镜出现“依托”；敌兵语音能听到方向性无线电底噪；声纹在屏幕方向环上而不是贴在敌人身上。
- 被尾击/拳击连续重击会“失衡”，爆炸近距离会“击倒”并短暂无法操作。

**兼容性**
- 旧存档的 `.357`/`sr762`/`sg12` 若被补过弹匣，会在启动时拆回背包并保留枪内子弹；旧弹匣首次加载按 `loaded.queue` 迁移。
- 旧武器缺 `feed/stdMag` 时按 `mag` + 口径兜底；旧配件 `deviceOn` 缺省关闭。
- 旧设置没有 `world.squadProtect` 时按关闭处理；`profileConfig` 缺省为空，不影响预设默认值。

---

## 2026-11-28 · 第四轮：落地/ADS、Moments、紫色声纹、Assee、弹匣、配件硬点、背包落点

**原因**
- 普通起跳落地镜头下沉/震动过大；按住瞄准时冲刺 FOV 与开镜 FOV 互相争夺，画面抽动。
- Moments 会被容器每 16 秒的被动 P 空间脉冲触发 Cat Cat Catch；仅开镜靠近也会被判定挑衅。
- 紫色声纹只存在于破碎瞬间，周期性 P 空间波动没有进入声纹系统。
- 核心丢在锚定阵内后，对消进度依赖玩家站锚柱，离开就衰减；对消完成后 Moments 取消事件；位置暴露重复两条但只有 Moments 收到标记。
- 弹匣只是可选扩容，武器没有弹匣也能开火/换弹；弹匣不独立存弹。
- 配件槽只有 4 个，详情每个槽占 2×2，无法表达枪托/侧瞄/侧面战术具。
- 跨尸体/玩家拖物品时 `transferItem` 自动补左上角，不能落到鼠标所在格。
- 上一轮的“剧情队友保护”不符合永久死亡设定，需要移除，改为降低 AI 送死概率。

**新行为**
- 落地：常规跳跃落地 `_landDip` 降到 0.02~0.05m，镜头震动大幅降低；ADS 时禁止冲刺，FOV 插值放缓。
- Moments：容器/裂口周期脉冲只触发调查；只有技能/核心/对消等主动事件才 Cat Cat Catch；移除仅开镜挑衅。
- 紫色声纹：`_spawnPspaceWave` 写入 `pspace` 声纹，范围 55×power、寿命 1.6s。
- Assee：核心丢阵内按 0.65 倍继续对消；对消后 35s 若核心仍在场 Moments 仍会来；位置暴露只一条并 `_markEntity(...,'all')` 全阵营共享；`_asceAggro` 驱动其他阵营向核心/携带者推进。
- 弹匣：新增 `mag_std_*` 与 `capacity`；**弹匣物品独立保存 `loaded` 队列**，换弹匣保留剩余子弹，装上新弹匣读取自己的子弹；无弹匣不能开火/换弹；旧存档自动补制式弹匣。
- 配件：硬点扩为 `muzzle/muzzlePatch/sight/sideSight/grip/stock/mag/sideTactical` 8 个；新增轻/重/折叠枪托、侧瞄、侧激光/战术灯、枪口配重贴片；枪托/侧瞄/侧战术具进入枪模；详情每个硬点固定单格显示。
- 背包：`addToContainer` / `transferItem` 支持精确 `{x,y,rotated}`；尸体↔玩家、玩家↔容器拖拽按落点放置，不再自动补左上角；落点被占用则失败保留原位。
- 队友：移除剧情保护；队友后撤优先去 `_findCover` 掩体点、跟队改为左右后方错位、附近有敌人视线时不主动散开探索。
- 状态：`EntityStatus.onEffect` + `_onStatusGained` 给新状态一次提示并写日志，状态栏继续只做持续显示。

**文件**
- `game.js`
- `inventory.js`
- `content.js`
- `bagUI.js`
- `docs/wiki/Changelog.md`
- `docs/wiki/Home.md`
- `docs/wiki/Code-Reference.md`

**验证**
- 跑跳落地不再地震；跑步按住右键 FOV 稳定。
- 不打 Moments 不会因容器脉冲/单纯开镜开战；紫色声纹可见；核心丢阵内继续对消；对消后 Moments 仍会来。
- 拆下弹匣后枪内子弹随弹匣带走，换另一个弹匣会读取该弹匣子弹；无弹匣不能开火。
- 8 个硬点单格显示；枪托/侧瞄/侧战术具有模型；配件兼容按硬点校验。
- 拖物品到背包指定格会落在那格，不再自动补左上角。

**兼容性**
- 旧武器自动补齐新硬点空槽与制式弹匣；旧弹匣首次加载时从武器弹链迁移。
- 旧存档队友不再有不死保护；队友生存依赖 AI 行为改进。

---

## 2026-11-27 · 第三轮：落地/ADS、Moments 挑衅、声纹、Assee、弹匣、队友保护、状态提示

**原因**
- 普通起跳落地镜头下沉/震动过大；按住瞄准时冲刺 FOV 与开镜 FOV 互相争夺，画面抽动。
- Moments 会被容器每 16 秒的被动 P 空间脉冲触发 Cat Cat Catch，玩家没动手也被追杀；仅开镜靠近也会被判定挑衅。
- 紫色声纹只存在于破碎瞬间，周期性 P 空间波动没有进入声纹系统。
- 核心丢在锚定阵内后，对消进度依赖玩家站在锚柱旁，离开就衰减到零；对消完成后 Moments 直接取消事件；位置暴露警告重复两条但除了 Moment 外没人真正响应。
- 弹匣只是可选扩容，武器没有弹匣也能开火/换弹。
- 队友永久死亡，剧情长线无法保证出勤。
- 新状态只刷新状态栏，没有“新状态产生”的提示。

**新行为**
- 落地：常规跳跃落地 `_landDip` 从 0.15m 级降到 0.02~0.05m，镜头震动 0.035~0.09；只有高处坠落才明显。ADS 时 `wantsAds` 禁止冲刺，FOV 插值从 `dt*10` 降到 `dt*6`，不再与冲刺 FOV 抢。
- Moments：`_pspacePulse` 只有“技能/Prazer/核心/对消/吸收/丢弃/带走”等主动事件才触发猫抓；容器/裂口周期脉冲只把他们推向大致方向。移除“仅开镜”自动挑衅，保留贴脸、持械停留、开火、持核心、超时警告。
- 紫色声纹：`_spawnPspaceWave` 现在写入 `emitSound('pspace', ..., pspace:true)`，范围 55×power、寿命 1.6s，雷达显示紫色竖线。
- Assee：核心丢在阵内时自动按 0.65 倍速率继续对消，玩家站锚柱仍全速；对消完成后 35 秒若核心仍在场，Moments 会因 P 空间回声重新入场（`_breachAsce(true)`）。位置暴露只发一条警告，`_markEntity(...,'all')` 让所有敌对阵营共享标记；新增 `_asceAggro` 让其他阵营主动向核心/携带者推进。
- 弹匣：新增 `mag_std_*` 标准弹匣与 `capacity` 字段；没有弹匣不能开火/换弹；旧存档/新武器由 `_ensureWeaponMagazines` 补制式弹匣；扩容弹匣改为容量 40/60/7/22/12/9，而不再只是 `magMul`。
- 剧情保护：`world.essentialAllies`（默认开）让队友致命伤转为倒地，45 秒未救起自动后送撤离，不永久死亡/不掉装备。
- 状态提示：`EntityStatus.onEffect` 在新增/升级状态时回调 `GameWorld._onStatusGained`，重要状态弹短提示，全部写入战斗日志；状态栏仍只做持续显示。

**文件**
- `engine.js`
- `game.js`
- `content.js`
- `inventory.js`
- `docs/wiki/Changelog.md`
- `docs/wiki/Home.md`
- `docs/wiki/Code-Reference.md`

**验证**
- 普通跑跳落地不再“地震”；跑步按住右键不再 FOV 抽动。
- 不打 Moments 时他们不会因容器脉冲/单纯开镜主动开火；核心丢在阵内能继续对消，对消后 35s 仍会来人。
- 远处 P 空间波动能看到紫色声纹；位置暴露只一条警告且敌人会向核心/玩家移动。
- 拆掉弹匣后枪不能开火/换弹；标准/扩容弹匣容量正确；队友倒地 45s 后自动后送；新流血/骨折会弹一次状态提示。

**兼容性**
- 旧存档武器自动补制式弹匣；已存在的扩容弹匣按 `capacity` 解释。
- `world.essentialAllies` 缺省开启；旧设置没有该键时按开启处理。
- 只改运行时与数据，不改变存档版本号。

---

## 2026-11-27 · 第二轮：预设持久化 / 敌兵语音 / 救援与姿态 / 地图 / 喷气

**原因**
- 大厅“玩法预设”点击无效：`ProfileSystem.list()` 只返回配置对象、没有 `id`，`_renderOptions` 拿到的 `i.id` 全是 `undefined`，所以一直回落到 `tactical`；切换后也没有持久化。
- 敌兵语音被写进玩家小队字幕频道；玩家听到/看到的应是“从那个方向传来的说话声”，不是队友通讯。
- 一名敌人倒地后全队围上去救，甚至读条时被玩家射击也不还手；队友同样会在枪口下读条。
- 蹲伏只有视觉/速度变化，命中框与 AI 发现距离没有被明确验证；没有趴下；没有靠墙据枪。
- 激光指示器只影响画面，AI 不会因为红点/光束反推玩家位置。
- 队友伤情面板直接显示血量百分比与 ml；`ActionProcess` 只能有一个动作，医疗兵的被动治疗也要占据主进程。
- 工厂出生点 60m 内仍有敌人布置点，开局队友容易立刻接敌；其他地图出生点缺少掩体。
- 外骨骼喷气背包的推力会被同帧走位加速覆盖，表现像“只震一下”。

**新行为**
- `ProfileSystem.list()` 返回 `{ id, ...profile }`；大厅选择会写入 `flags.profile`，下次回大厅保持上次预设。
- 敌兵语音：`_unitBark` 不再调用 `_squadSay`；`_unitVoice` 优先用 `SpeechSynthesisUtterance` 真正说话，按 58m 距离衰减音量，语音不可用时退回 `voice_radio` 方位合成音。Moments 的 6 处 `_squadSay` 也改为 `_asceVoice`，不再进入小队频道。
- 救援：`_abortAid` + `_lastDamageAt` + `_aidBy`；只有“没有可见敌人 + 4s 内没挨打 + 未被认领”才救，被击中立即中断并还击；Boss 不救人；同一伤员只派一人。
- 姿态：新增 `prone`（` 键/移动端趴下按钮），卧姿碰撞高 0.65m、视高 0.32m、移速 0.32×、散布 0.45×；蹲伏/卧姿降低 AI 发现距离至 0.72/0.5 倍；靠墙开镜时 `p.bracing` 提供 0.72 散布与 0.7 后坐，并显示“依托”状态。
- 激光：`_laserSpotted` 从敌人眼睛分别向激光落点/玩家躯干做遮挡检测，命中则把最后位置设为 2~4m 误差的推测点并进入调查。
- 伤情面板：去掉百分比/ml，只显示“良好/轻伤/重伤/危重、出血、骨折”；`ActionProcess` 新增 `startPassive/hasPassive/cancelPassive`，医疗兵治疗改为 2.2s 被动进程，玩家可同时换弹/观察，多个被动可并存。
- 地图：出生点 60m 安全区过滤（含补位）；工厂增加出生点矮墙/箱体、西仓库接敌掩体、北侧检查站与隔断高墙；沙漠/实验室出生点增加基础掩体。
- 喷气：`_exoJet` 写入 `_jetpackUntil` 与 `_jetpackVX/VZ`，0.34s 内优先于走位加速，水平 11m/s、垂直 8.4m/s；二段跳/喷气仍走真实物理速度。

**文件**
- `engine.js`
- `game.js`
- `maps/factory.json`
- `maps/desert.json`
- `maps/lab.json`
- `docs/wiki/Changelog.md`
- `docs/wiki/Home.md`
- `docs/wiki/Code-Reference.md`

**验证**
- 大厅切四个预设：选中高亮与 `profile current` 一致；返回菜单再进仍是上次预设。
- 敌兵不开小队字幕；靠近能听到方向性语音，远离只剩模糊声。
- 打倒一名敌人后只来一个救援者，其他人保持火力；射击救援者会立刻中断并还击。
- 趴下/蹲下后敌人发现距离和命中明显下降；靠墙开镜出现“依托”；激光开启后敌人会朝大致方向搜索。
- 工厂开局 60m 内无敌人，队友跟队 30s 后才散开。

**兼容性**
- 旧存档 `flags.profile` 不存在时回退 `tactical`；旧地图 JSON 没有新增字段时不受影响（只追加障碍）。
- `ActionProcess.startPassive` 为新增 API，未改 `start` 的单主动动作语义。

---

## 2026-11-27 · 预设去难度化 / 声纹与听觉 / 医疗分段 / 配件口径 / 队友与 Moments

**原因**
- 旧版把 `profile.assess()` 的评分乘进敌人血量（`0.5 + score`），又把 `diffId` 当另一套倍率；玩家选“硬核”只是让敌人更肉，和仿真体质无关。四个档位应当只是 HUD/提示等游戏性设置的打包。
- 声纹用全屏同心圆/边缘阴影表达，像受伤流血；没有耳机时几乎不可读，脚步声也缺少可听的反馈。
- 医疗品整段读完才一次性生效，中途打断等于白用；血包没有“输了多少毫升”的过程。
- 配件对枪口只校验槽位不校验口径，5.56 制退器可以拧到 AK762 上；配件种类也太少。
- 队友虽然有 `skillDefs`，但只实现了一半技能，猫跃的速度会被同帧走位覆盖，看起来原地起跳；人数/命中率也偏弱。
- 敌兵只有字幕没有可听的语音；Moments 失去视野就直接 Cat Cat Catch，跳过了“狩猎本能→听到声音才升级”的两段式。
- 投掷快速键要求先按 J 拔销，出手没有镜头/音效重量；PC 缺少外骨骼加速、喷气、交互等移动端已有能力的键位。

**新行为**
- 难度/预设：`_spawnEnemy` 不再读取 `profile.assess()`，血量恒为 `spec.hp`；`_spawnEnemies` 的 `diffMul` 固定 1，Assee 降临概率不再乘难度。四个 `PROFILES` 增加 `hud.statusIcons / warnings / warnNade / soundRadar`，主菜单只展示“这个预设改哪些 HUD”，结果页只显示预设名与撤离收益。
- 声纹：`_renderSoundRadar` 重写为“录音器式”4 根抖动竖线，白=良性、红=恶性、紫=P 空间；视野外贴边并带方向小三角，不再画全屏阴影/同心圆。P 空间破碎增加紫色闪屏、空间碎片爆发、低频巨响与 Moments 凝实出场；Assee HUD 去掉精确倒计时，只保留“稳定/波动/临界”三阶段。
- 医疗：`ActionProcess` 新增 `onTick`；血包/手术按毫升线性注入，包扎按封堵等级分阶段，维修按耐久分阶段；中途打断保留已生效部分並消耗已开封物品。
- 配件：`_genericAttachAllowed` 对 `muzzle` 增加口径硬校验；content 新增 5.56/7.62/762x54/9mm 抑制器与制退器、1x/3x/6x 瞄具、垂直/短/手挡/两脚架、弹鼓与各口径扩容弹匣。
- 队友：命中率按角色提升（0.82~0.92）、体质 145+、技能补上 Srdispte / Hate / 拟载护甲；猫跃改为向目标侧翼真实位移并锁速 0.34s。
- 敌兵语音：`_unitBark` 增加 raw/trained/veteran 三档回退文本（`enemy.*`），`_unitVoice` 用 `voice_radio` 合成音按距离/声像/训练度播放；Moments 队长（Monk）使用冷静汇报短句。
- Moments：新增 `_momentHuntingStart/_End` 狩猎本能阶段（只知道最后目击点、26s 超时回容器）；听到声音才升级 Cat Cat Catch；无人机/补给/警告/夺取容器逻辑复用既有实现。
- 投掷：G 快速投掷自动拔销；出手加镜头冲击、甩臂风声 `throw_whoosh`、弹体拖尾；新增蓄力/引信 HUD。
- PC 键位：`exoBoost`=Shift、`exoJet`=Ctrl、`exoAuto`=Insert（与 I 检视拆分）、`interact`=Tab；新增 F1 键位速查面板，直接遍历 `ACTION_MAP`。

**文件**
- `game.js`
- `content.js`
- `inventory.js`
- `index.html`
- `locale.zh-CN.js`
- `docs/wiki/Changelog.md`
- `docs/wiki/Home.md`

**验证**
- `content.js / inventory.js / locale.zh-CN.js / bagUI.js / engine.js / game.js` 全部通过 ES Module 语法解析（`game.js` 的 `?.`、`??`、`import.meta` 先按等价写法预处理）。
- 进游戏后重点看：菜单预设只剩游戏性说明；AK762 不能装 5.56 制退器；血包打断保留部分血量；声纹为竖线；Moments 先搜索后猎杀。

**兼容性**
- 旧存档中的配件仍保留安装状态，但再次安装/替换时按新口径规则校验；`comp_rifle` 已从 content 移除，旧存档里的该配件会因找不到定义而不显示（建议在仓库中拆下），不影响存档结构。
- HUD/语音新增设置项缺省为开启；旧预设 JSON 未写这些键时回退 `true`。

---

## 2026-11-22 · 难度评测文档 / 文档与实现对齐

**原因**
- 需要一份按“玩家阶层 / 角色 / 人机敌人 / Boss / 玩法”拆开的难度评估，同时把 Wiki 里与 `content.js`、`game.js` 现状不一致的数值先对齐，否则评估本身就站不住。

**新行为（仅文档）**
- 新增 `docs/wiki/Difficulty-Review.md`：T0~T5 玩家阶层难度面板、四角色上手/上限、全兵种与三 Boss 评语、各玩法难度拆解、地图难度排序、生存建议。
- `Game-Design.md`：
  - §6.1 `sr762` 弹药改标 **7.62×54R（`762x54`）**；标注 `sg12` 的 `pump` 与“半自动”描述不一致；补充玩家不能正常用的枪（p45/rev357/smg9/lmg556/dmr762/am50/hmg50/saw762 + moment 双枪）。
  - §7 新增“实际穿透 = `pen + impulse`”换算表。
  - §8.1 更正护甲耐久换算（`absorbed/40`，Lv3 约 77J/点）。
  - §8.2 补 Lv5 壳/面罩/纤维、耳机电子属性、重量与插板子槽约束。
  - §10 修掉 Boss 表格粘连；补 `acc → accMul`、感知半径、反应时间公式；注明 `spec.hp` 不参与部位生死。
  - §12.3 说明菜单“实时难度”= `ProfileSystem.assess()`，并指出 `profileMul = 0.5 + score` 会反向加敌人血量、`menuState.diff` 固定 `'normal'`。
  - 新增 §16.1 “失真点台账”（10 条，含“三阵营互不敌对”“`hp` 不参与生死”“普通战局不自动发初始装备”）。
- `Combat-And-Health.md`：更正 `ARMOR_J_PER_DUR` 的语义、`RANGE_DECAY` 指数衰减含义、近战吸收比例、5.56/7.62 护具示例（按 `pen+impulse` 重算）、补充秒杀线速查与 Boss 部位倍率未接入的说明。
- `Home.md` / `_Sidebar.md`：加入 “难度评测” 入口与“最近更新”条目。

**文件**
- `docs/wiki/Difficulty-Review.md`（新增）
- `docs/wiki/Game-Design.md`
- `docs/wiki/Combat-And-Health.md`
- `docs/wiki/Home.md`
- `docs/wiki/_Sidebar.md`
- `docs/wiki/Changelog.md`

**验证**
- 本条目涉及的每个数字都能在 `content.js` / `game.js` / `engine.js` 里找到出处（行号见各条正文）。
- 未改动任何运行时代码，不需要重跑战斗回归。

**兼容性**
- 纯文档改动，不影响存档、内容表与对局。

---

## 2026-11-22 · 命中提示 / AI 切枪 / Praze 核心物品化 / Assee 锚定

**旧行为**
- 爆头命中只把 X 放大，没有双线；闪光/震撼/燃烧给敌人挂状态时没有命中提示。
- AI 切枪只按“距离 + 当前枪惯性”评分，远距离可能抱着霰弹枪，面对 Lv5 插板也不会换高穿透弹种。
- 尸体 Praze 栏点击后直接耗时吸收，不产出物品，无法作为战利品保存/转移。
- Assee 流程曾用旧称，耗时 240s；未锚定直接撤离与完成锚定差别不够明显。

**新行为**
- 爆头命中显示双线 X；命中耦合防护时所有线（含双线）切成虚线；闪光/震撼/燃烧瓶给敌人挂上效果时也会触发命中提示。
- AI 切枪改为综合评分：交战距离、武器类别、目标护甲等级与弹种穿透、弹匣/备弹、当前枪切换惯性；敌人和队友共用同一套逻辑。
- 尸体核心改为“提取为物品”：生成 `praze_core`，物品等级 `L1~L5/INC` 由原主 Aselevel 决定；物品可在背包详情里选择吸收，消耗后提升耦合。
- Assee 流程更名为“锚定”，默认 `anchorTime` 缩短到 90s；锚定站/锚定进度/已锚定状态全部改名。
- 未锚定核心直接撤离会在撤离舱内崩解：只拿 15% 残值、不保留核心物品；已锚定核心保留为完整电子资产（INC、已锚定）。
- 背包/详情/物品格显示 Assee 核心的“未锚定/已锚定”状态。

**文件**
- `game.js`
- `bagUI.js`
- `content.js`
- `locale.zh-CN.js`
- `docs/wiki/Game-Design.md`
- `docs/wiki/Code-Reference.md`
- `docs/wiki/Changelog.md`

**验证**
- 爆头打敌人：命中 X 应为双线；如果耦合防护吸收，线应为虚线；扔闪光/震撼/燃烧瓶染上状态也应出现命中提示。
- 让 AI 在近距离拿霰弹/远距离拿步枪，或对 Lv5 护甲目标：AI 应主动切换到更合适的枪。
- 击杀 Prazer 后点 Praze 栏：应得到 `Lx 级 Praze 核心` 物品；打开物品详情可吸收。
- 拿未锚定核心直接撤离：提示核心崩解、只给残值、背包里没有核心；在锚定站完成 90s 锚定后再撤离，核心保留并显示“已锚定”。

**兼容性**
- `decode*` 内部字段统一改名为 `anchor*`；旧存档中的 Assee 核心没有 `anchored` 字段时按未锚定处理。
- 新增 `praze_core` 物品表项与 locale 文案；旧尸体数据没有 `taken` 字段时仍可提取。

---

## 2026-11-22 · Moments 战术状态 / Cat Cat Catch / 实体无人机 / 容器崩塌

**旧行为**
- 核心拿到身上后，原地的 Assee 晶体模型仍留在原地发光。
- Moments 从裂口出场后容易停在容器/裂口附近“自己说话”，不追携带核心的玩家；被防区 home 限制拉回。
- Moments 没有“声音/ Prazer / P空间波动”触发的猎杀状态，辅助兵无人机只是文字描述，不是实体。

**新行为**
- 核心被拿走时立即 `_collapseAsceContainer`：移除晶体模型、容器刚体、POI，保留锚定站与 HUD；丢下装着核心的背包同样会触发。
- 核心持有者无论距离多远都会触发 `Cat Cat Catch`；Moments 跳过普通防区 home 限制，`home` 不再把它们拉回裂口。
- 新增 `Cat Cat Catch`：声音、附近 Prazer、Prazer 使用技能、P空间波动/容器状态改变、失去视野都会触发；全队移速/侵略性/射击稳定性上升，共享目标；Prazer 收到“位置暴露：被遡踪”。
- 新增 P空间补给：缺弹/重伤 Moments 在附近撕开紫色补给口，2.2s 后补弹药/药品/破片；玩家在 12m 内时不会当面补给。
- 新增侦查医疗兵实体无人机：每 5s 标记玩家并共享位置、24m 内投掷破片，可被子弹击落；凯特获得额外方位直觉。
- Moments 携带员现在会真正从容器/地面拿走核心，并向裂口撤退；击杀携带员后核心掉回地面，事件继续；进入裂口则 Moments 得手、事件失败。
- 容器搜索网格中核心消失会自动识别为“被拿走”，即使编号因转移丢失也能进入持有/锚定流程。

**文件**
- `game.js`
- `content.js`
- `docs/wiki/Game-Design.md`
- `docs/wiki/Code-Reference.md`
- `docs/wiki/Changelog.md`

**验证**
- 拿走核心后原地晶体应立即崩塌；小地图紫色菱形消失，锚定站青色环保留。
- 在锚定站等：Moments 应在 Cat Cat Catch 后持续向玩家推进，而不是停在裂口聊天。
- 听到枪声/靠近 Prazer/使用技能/核心状态改变时，应出现 `Cat Cat Catch.` 语音与“位置暴露：被遡踪”（Prazer 角色）。
- 侦查无人机应在空中盘旋、标记玩家并丢破片；用步枪可击落，凯特会收到方位提示。

**兼容性**
- 新增 `enemyDrones` / `_momentPortals` 运行时数组，不写入存档；旧存档不受影响。

---

## 2026-11-22 · Assee 重构 / Praze 尸体核心 / 检视与 DEV 修复

**旧行为**
- 检视武器时枪模只往屏幕右侧偏 7cm，大部分视角直接出画；检视期间激光/战术灯仍朝准星发射。
- 主菜单 DEV 按钮没有绑定点击；战局内 DEV 按钮无条件常驻，点开控制台也不显示（`display:none` 内联样式没被覆盖）。
- `_spawnContainers()` 在地图 JSON 已有容器时提前 return，正式战局永远走不到 Assee 概率判定。
- P 空间撕裂点与 Assee 容器同坐标，Moments 6 人贴脸刷在容器脚下；Moments 只有文字、没有语音。
- Assee 容器复用物资箱模型；没有锚定站/全图暴露；Prazer 尸体没有可回收的 Assee 核心。

**新行为**
- 检视改为：抬到画面中心、绕竖轴转一整圈、轻微俯仰/侧倾、FOV 轻微聚焦；检视期间自动收起激光/战术灯。
- DEV 控制台修复 display 切换；主菜单 DEV 绑定控制台；正式战局默认隐藏 DEV，训练场 / `world.devMode` / `?dev=1` 才显示。
- Assee 调度移到容器早退之前，默认概率 0.6 并乘难度系数；容器改为悬浮双层多面体结晶 + 内部核心 + 碎片 + 三环法阵。
- 新增独立锚定站（40~65m）与独立撕裂口（45~75m）；核心拾取后全图暴露，需在站内锚定 90s 再撤离；未锚定撤离只拿 15% 且不保留核心。
- P 空间波动改为可见扩张环 + `pspace_echo`（移速/操控/近战/体力恢复上升）+ `nausea`；容器和裂口周期触发，Prazer 收到字幕与浏览器语音。
- 撕裂特效改为黑色狭长裂缝 + 三层反向环 + 碎片 + 电弧 + 点光；Moments 从裂口逐个出场，新增警告/挑衅/战斗语音。
- Moments 增强：警告时限、开火挑衅、携带核心挑衅、共享目标、盾兵前沿盾位、携带员直取容器。
- Prazer 尸体（敌方/友方/Boss/Moments）新增 Praze 栏：3D 濒碎核心、A 等级与 L1~L5/INC 评级；人类点击显示 `Kaprz,haispelo` 红字，等级不足拒绝，满足条件可耗时吸收并引发 P 空间波动。

**文件**
- `game.js`
- `bagUI.js`
- `engine.js`
- `content.js`
- `locale.zh-CN.js`
- `docs/wiki/Game-Design.md`
- `docs/wiki/Changelog.md`

**验证**
- 正式战局进入后按 `?dev=1` 或设置开启调试，输入 `asce`，应看到悬浮结晶而不是木箱。
- 拾取核心后 HUD 出现锚定倒计时；到锚定站站位，进度上涨；锚定完成后撤离提示完整到手。
- 不拾取核心等待 3 分钟，裂口应在离容器 45m 外出现，Moments 从裂口逐个入场并推进。
- 击杀 Prazer 后打开尸体：出现 Praze 栏；人类角色点击应出现红字 `Kaprz,haispelo`。
- 检视武器：枪抬到画面中心旋转，激光/灯自动熄灭。

**兼容性**
- 新增 `pspace_echo` 效果；旧存档无该效果不受影响。
- 常规敌人中部分低阶单位标记为 Prazer；A<3 不铺 L2 弹道场，避免常规兵变成“人形坦克”。

---

## 2026-11-22 · Assee 降临修复 / Moments 入场 / 镜筒通视 / 数值

**旧行为**
- Assee 调试勾选后仍可能不生成；正式战局没有移动端可用的调试入口。
- Moments 在 P 空间破坏瞬间一次性刷出，没有“裂口先响、几秒后逐个出来”的过程。
- 镜筒/镜片仍可能形成黑色实心遮挡；激光/灯在开镜后从相机而非枪模附件出射。
- `hmg50` 420 RPM/INC；12.7mm 武器定位与稀有度不匹配。

**新行为**
- Assee 强制设置写入 `localStorage`；调试强制降临改为玩家前方 8m，确保可见；生成失败自动重试并给保底落点。
- 战局新增 `DEV` 浮动按钮，移动端可打开命令控制台；新增 `asce` / `moments` 命令。
- P 空间破坏后先播巨响/紫色裂缝，4 秒后 Moments 以 1.1 秒间隔逐个从裂口生成；新增 6 条出场语音与战斗语音。
- 镜筒改为开口圆柱、镜片半透明；激光/战术灯从视图武器附件本地坐标出射并朝准星汇聚。
- `hmg50` 850 RPM/L5；`am50` 20 RPM；新增 `SAW-762`、`12.7×99mm`；Moments 机枪改用 `moment_hv` 高压弹，激光器视觉改为瞬时紫色光束。
- 倒地目标近战横扫兜底；投掷物手持时收起枪模。

**文件**
- `game.js`
- `content.js`
- `locale.zh-CN.js`
- `docs/wiki/Changelog.md`

**验证**
- 训练场/常规战局点右下 `DEV` → `asce` 应立即在面前生成；`moments` 应只触发裂口与逐个入场。
- 裂口出现后先听到巨响，约 4 秒后第一名 Moments 出现，之后每 1.1 秒一个。
- 2x/4x 开镜无黑色实心遮挡；激光/灯从枪头附件出射。
- HM-50 850 RPM/L5，AM-50/SAW-762/12.7mm 可在掉落/市场找到。

**兼容性**
- `world.asceDebug` 同时写 profile 与 localStorage；旧存档不受影响。

---

## 2026-11-22 · 倍镜通视 / 配件光位 / 大口径平衡 / Assee 调试

**旧行为**
- 2x/4x 镜筒是闭口圆柱，从后方看就是实心黑块；激光/战术灯从相机而不是枪模附件出射，开镜后错位。
- `hmg50` 射速 420、稀有度 INC；12.7mm 武器数值与定位不匹配。
- Assee 调试勾选后不一定生成；降临警告只给玩家，队友/AI 没反应。
- 倒地目标碰撞体半米高，刀从头顶掠过。
- 投掷物选中后枪模仍显示。

**新行为**
- 镜筒改为两端开口，镜片半透明；2x/4x 开镜把枪模与镜筒居中，关闭全屏蒙版。
- 激光/战术灯从视图武器上的真实附件本地坐标出射；开镜时随枪模移动，朝向准星汇聚。
- 新增 `AM-50` 12.7mm 反器材步枪、`HM-50` 12.7mm 重机枪、`SAW-762` 班用机枪；`hmg50` 射速 850、稀有度 L5；`am50` 20 RPM；12.7mm 全威力弹进入掉落池。
- Assee 强制降临支持 localStorage 持久化；降临即全队警告、队友台词、周围 AI 向容器聚集；DevConsole/训练台新增 `moments` 立即触发 Moments。
- 近战对倒地目标增加横扫命中兜底。
- 手持投掷物时收起枪模，取消后恢复。
- Moments 机枪改用 `moment_hv` 高压弹，激光器改为瞬时紫色光束。

**文件**
- `game.js`
- `content.js`
- `locale.zh-CN.js`
- `docs/wiki/Changelog.md`

**验证**
- 2x/4x 开镜：镜筒应通透，无实心黑块；激光/灯从枪口附件出射，不照到枪后。
- `hmg50` 应 850 RPM、L5；新 12.7mm 武器/弹药可在市场或掉落中出现。
- 勾选 Assee 调试后开常规局：0.5s 后全队警告；或控制台 `asce` / `moments` 强制。
- 倒地敌人可被刀命中；手持手雷时枪模隐藏。

**兼容性**
- `world.asceDebug` 同时写入 localStorage，刷新后仍保留。
- 新武器/弹药沿用 content/weaponRules，不改存档结构。

---

## 2026-11-22 · 倍镜重做 / 温压 / HUD 点击 / 刀术 / 训练台 / Assee 调试

**旧行为**
- 开镜用全屏黑色蒙版模拟镜筒，2 倍镜也会变成黑疙瘩；蒙版元素还可能残留到菜单/大厅。
- 温压弹初始超压与持续伤害偏低，室内云爆不够致命。
- 战术灯/外骨骼按钮在 Pointer Lock 下点不到；`nearby-list` 用 `pointerdown` 且位于屏幕中部。
- 榴弹炮详情里改弹种会重建武器运行时，开火模式跳回默认。
- 刀术只有同一个姿态，黑奈·夜切没有轻快感。
- 训练场调试是下拉框；召唤物仍可能被当作人偶。
- Moments 只有 5 个错误职责；Assee 名称写成 Assee。

**新行为**
- **倍镜**：删除 `#scope-overlay`；有瞄具开镜时把枪模/镜筒移到屏幕中心，2x/4x 都走同一逻辑，镜片半透明；不再隐藏枪模。
- **温压**：`gl_thermo.damage` 1800→3600、半径/持续时间提高；室内持续超压与缺氧显著增强。
- **HUD**：设备/外骨骼面板改用 `click`；新增 `Alt` 释放/重新锁定鼠标，Pointer Lock 下可点击 HUD；`nearby-list` 移到左上（top:120px）并改 `click`。
- **刀术**：视图武器按 moveset 播放更大开合的刺/横劈/竖劈/斜劈/反手/转刀/收刀，并给每次挥刀镜头冲击；夜切改为更长更亮的刀身。
- **训练台**：`_spawnTrainingAI` 强制解除 `trainingDummy`；调试下拉框改为命令输入：`enemy/boss/ally/item/asce/god`。
- **Moments**：改为 6 人编制：队长、盾兵、破门/爆破手、突击队员、携带员、侦查/医疗兵；辅助标记与医疗职责按 `momentRole` 分配。
- **Assee**：统一命名；设置新增“下一局必出 Assee 容器（调试）”，下一局 0.5s 后强制降临；Assee 仍按地图随机点生成并排除碰撞点。

**文件**
- `game.js`
- `content.js`
- `bagUI.js`
- `market.js`
- `locale.zh-CN.js`
- `index.html`
- `docs/wiki/Changelog.md`
- `docs/wiki/Code-Reference.md`
- `docs/wiki/Data-Driven.md`
- `docs/wiki/Game-Design.md`
- `docs/wiki/UI-Training-Replay.md`

**验证**
- 装 2 倍/4 倍镜开镜：枪模和镜筒应移到屏幕中心，不再有全屏黑蒙版；退出后菜单/大厅不应残留蒙版。
- 室内打温压弹：应出现明显云爆、持续超压与缺氧，室内比室外强得多。
- Pointer Lock 下按 Alt：鼠标释放，点击战术灯/外骨骼自动火力按钮应生效；再按 Alt 锁回。
- 走到地面武器/尸体旁：左上列表可点击打开搜刮；近战连击应看到不同挥刀动作，夜切应更快更亮。
- 训练台输入 `enemy nipsel_elite` / `item weapons ar556 2` / `asce`：应召唤、发物品、强制降临，且召唤物会主动行动。
- 等到 Assee 破坏：应出现 6 名 Moments 各职责单位，而不是旧版 5 人。

**兼容性**
- `#scope-overlay` 旧 DOM 会在 `destroy()` 中移除；旧存档不受影响。
- 新增 `world.asceDebug` 设置项只影响下一局生成概率。
- 训练台命令仅训练场可用；`asce` 命令可在训练场强制测试事件。

---

## 2026-11-22 · 侧身/配件/倍镜/检视/刀术/Assee 与 Moment

**旧行为**
- 右倾时相机 roll 符号写反，画面看起来向左倾。
- 装/卸配件会重建武器运行时，`fireMode` 被重置为 `def.fireModes[0]`。
- 4 倍镜只是把 FOV 拉近：枪模不隐藏，镜片是不透明黑块；`_updateSpeedFeedback` 与 `_updateAimFovAndLaser` 同时写 FOV。
- 敌人/玩家碰撞半径 1.2m（直径 2.4m），贴身会隔空推开；激光会在模型旁边的“空气墙”上停住。
- 没有检视动作；刀术逻辑虽有多段 moveset，但视图武器只有同一个刺击姿态。
- 榴弹炮“设为首选”存的是 `nade` 表的 `id`，但换弹和详情读取的是 `ammo` 表，所以首选永远失效；战局内也不能逐发压弹。
- 没有 Assee 异常容器与 Moment『初等』小队；没有按动能计算的击退/失衡。

**新行为**
- **侧身**：`leanRoll = -leanAmount * 0.18`，右倾时地平线向反方向倾斜。
- **开火模式**：`item.fireMode` 持久化，`_cycleFireMode` 写回 item；换配件/重新同步不再回到默认。
- **倍镜**：4 倍镜开镜隐藏枪模；新增 `#scope-overlay` 黑色渐晕 + 透明圆孔 + 十字分划；镜片材质改为半透明。
- **碰撞体**：玩家 0.5m、普通敌人 0.5m、Boss 0.85m、Moment 0.6m；不再隔空推人/打空气。
- **检视**：`I`（无外骨骼头显时）播放 2.4s 抬枪翻转；有外骨骼时 `I` 仍是自动火力。
- **刀术**：`_meleeAttack` 把 moveset 招式写入 `_meleeAnim`，视图武器按刺/横劈/竖劈/反手/下劈/转刀/收刀播放不同姿态。
- **榴弹炮**：`loadedPreference` 统一存 `nade:<id>`；详情显示 4 个弹膛格；战局内点“装 1”可逐发压入任意投掷物。
- **Assee**：`content.asce` 配置概率/延迟/180s 破坏/奖励；容器带独立编号、紫色信标、P 空间脉冲（Prazer 恶心但移速 +18%）；周围 AI 向信标聚集。
- **Moment『初等』**：超时后 P 空间破坏（紫色旋转环/裂缝 + 巨响），生成指挥官/突击手/狙击手/辅助兵/医疗兵；高部位倍率、低伤害系数、高护甲耐久、数百公斤专属武器、肘击 12000J；先语音警告，玩家持械逼近/开镜/开火才转战斗；辅助兵每 8s 标记玩家。
- **击退**：`_applyKnockback` 按实际动能与质量计算速度变化；≥3000J 进入失衡，玩家 0.45~1.5s 无法移动/开火，AI 短暂硬直；地图边界夹取防止被打飞几千米。

**文件**
- `game.js`
- `content.js`
- `bagUI.js`
- `locale.zh-CN.js`
- `docs/wiki/Changelog.md`
- `docs/wiki/Code-Reference.md`
- `docs/wiki/Data-Driven.md`
- `docs/wiki/Game-Design.md`
- `docs/wiki/UI-Training-Replay.md`

**验证**
- 按 Z/X 左右倾：相机偏移与地平线倾斜方向应相反且符合直觉。
- 切半自动/全自动后装消音器/瞄具：开火模式不应跳回默认。
- 装 4 倍镜开镜：枪模隐藏，出现圆形镜筒遮罩与十字分划；2 倍镜镜片应半透明。
- 贴脸敌人：不再隔空推开；激光应停在模型/墙的实际位置。
- 按 I：无外骨骼时检视武器；切刀连续攻击应看到不同挥砍姿态。
- 榴弹炮详情：4 个弹膛格；设首选后按 R 应优先装该弹种；战局内“装 1”可逐发装填。
- 等到 Assee 降临/超时：紫色信标、P 空间脉冲、Moment 警告与精英小队、击退/失衡应依次出现。

**兼容性**
- `fireMode`/`loadedPreference` 写入 item，旧存档缺省时回退默认。
- Assee 只在实际战局生成，训练场不触发。
- Moment 武器重量 180~240kg，正常负重无法携行。

---

## 2026-11-22 · 枪械手感 / 视图武器 / 激光灯光 / 取消按钮

**旧行为**
- 第一人称武器是一把所有人共用的方盒子枪，装瞄具/消音器/扩容弹匣/激光/战术灯外观完全不变。
- 激光是半径 2~3cm 的圆柱，像一根红色光棒；战术灯额外套了一个 10m 长的可见圆锥，转身/贴墙时像弹簧一样伸缩。
- 无人机视角仍显示玩家第一人称枪模，枪上的激光/灯也继续从无人机镜头前方发出，看起来“粘在无人机上”。
- 动作取消按钮的监听器只在第一次绑定时绑定到当时的 `GameWorld`；退出战局再进新局后，按钮仍在调用已销毁的旧世界，点取消无效。
- 开镜 FOV 同时由 `_updateSpeedFeedback` 和 `_updateAimFovAndLaser` 写入，4 倍镜会被 45° 反复覆盖；点射后坐只有一次很小的 pitch 增量。
- 玩家子弹从相机右下方 0.25m 的“枪口”发出，5~10m 内准星与落点有明显偏移。

**新行为**
- **视图武器**：`GameWorld._ensureViewmodel()` 按手枪/冲锋枪/步枪/机枪/狙击/霰弹/榴弹炮/近战分别建模，并按 `w.mods.list` 生成瞄具、消音器/制退器、扩容弹匣、前握把、激光、战术灯；切枪/换配件时自动重建，附枪口焰与短促点光。
- **手感**：后坐力改为“垂直上抬 + 随机水平偏移 + 短促镜头震动 + 只回正约 32%”，开镜/蹲下降低后坐；枪模后坐独立衰减；屏息/开镜降低武器摆动。
- **FOV**：只由 `_updateSpeedFeedback` 写入，按 `mods.zoom` 计算开镜倍率；无人机进入固定 72°、退出恢复 60°。
- **命中**：玩家射线从相机中心发出，枪模只负责表现，不再有枪口视差。
- **激光/灯光**：激光改为毫米级细束 + 小光点；删除战术灯的可见圆锥，只保留真实 `SpotLight`，提高照度与范围。
- **无人机**：进入时隐藏玩家枪模/激光/灯，退出时按当前武器重建枪模；无人机视角不再继承配件外观。
- **取消**：按钮按 `GameWorld` 重绑并解绑旧监听；新增 Backspace 取消热键；`_cancelCurrentAction()` 统一处理换弹防自动重开。
- **销毁清理**：`GameWorld.destroy()` 移除并释放激光/灯光/视图武器几何与材质。

**文件**
- `game.js`
- `content.js`
- `docs/wiki/Changelog.md`
- `docs/wiki/Code-Reference.md`
- `docs/wiki/Data-Driven.md`
- `docs/wiki/UI-Training-Replay.md`

**验证**
- 装/卸瞄具、消音器、扩容弹匣、激光、战术灯：第一人称枪模应立刻变化。
- 开 2 倍/4 倍镜：FOV 应真正拉近，且不会在 45° 与倍率之间跳动。
- 开激光：应是细束；开战术灯：不应出现会伸缩的巨大光锥。
- 进无人机：不应看到玩家枪模/激光/灯光；退出后枪模恢复。
- 换弹/包扎/拔纤时按 Backspace 或点取消：动作应立即停止；跨局后仍然有效。
- 近距离对墙射击：弹孔应落在准星位置，而不是偏右。

**兼容性**
- 纯表现层改动，不改存档结构。
- 后坐力/散布参数在 `content.weaponRules`，旧武器没有配置时回退 `default`。
- 无人机、激光、灯光的清理只影响当前战局。

---

## 2026-11-22 · 智能 AI / Boss 阶段 / 软编码规范

**旧行为**
- 交火时 AI 只按固定距离停机：近身会一路顶进玩家碰撞体，把玩家推着走；机会主义者蹲下时直接改 `body.height/halfH`，模型会瞬移/弹跳。
- 绕障 `_avoidObstacles` 直接改写 `enemy.angle`，与“面向目标开火”每帧互抢，贴墙时模型原地打转。
- Boss 只有一套普通兵移动逻辑；导弹是 `_combat` 里写死的 26s 冷却，`bossAbility: 'melee'/'heavy'` 没有对应行为；不会召唤增援，也不会在换弹/低电时找掩体。
- 外骨骼 Boss 电池耗尽后 `_applyArmorLayers` 直接 `return`，连头盔/插板一起跳过，Boss 瞬间裸奔。
- 枪械后坐力、AI 点射/换弹、友方全部台词硬编码在 `game.js`，改数值/改台词要全局搜索。

**新行为**
- **普通 AI**：`_combatMove` 保持 `双方碰撞半径 + spacingMargin` 的间距，贴脸主动后退；舒适距离内持续侧移并定期换向；推进时按 `_flankSlot` 做小队包抄；换弹/重伤会去找掩体。近战停止距离改为大于碰撞半径和，不再顶着玩家挥刀。
- **Boss**：新增 `bossProfiles` 数据档与 `_bossMove` / `_bossAbilities`：血量阶段、导弹 CD、召唤增援、黑奈契冲刺、换弹/低电找掩体全部按表执行；Boss 不逃跑、不自救，阶段 2 提高侵略性与移速。
- **Boss 体质**：`bossPartScale` / `damageResist` / `headArmor` / `armorDurMul` / `headHpMul` 写入 `enemies` 表；外骨骼电池耗尽后仍结算普通头盔/插板，不再裸奔。
- **模型表现**：`_syncMeshes` 对脚底高度与朝向做限速平滑；`_setCrouch` 保持脚底高度；绕障不再改瞄准角。
- **软编码**：新增 `weaponRules`（枪械逻辑参数）、`aiRules`（AI 手感）、`bossProfiles`（Boss 行为）、`dialogue`（全部友方台词）。`game.js` 只读表；新增规范页 `Data-Driven.md`。
- **台词**：`_allyCombatTalk` / `_allyIdleChat` / `_allySupport` / 救援 / 背叛 / 阵亡 / 小队计划等全部改走 `_dlg()`。

**文件**
- `game.js`
- `content.js`
- `docs/wiki/Data-Driven.md`（新增）
- `docs/wiki/Code-Reference.md`
- `docs/wiki/Home.md`
- `docs/wiki/_Sidebar.md`
- `docs/wiki/Changelog.md`

**验证**
- 让近战兵/黑奈契贴身：玩家应能被攻击，但不会被持续推着滑走；模型不应上下弹跳或原地打转。
- 训练场召唤三名 Boss：应会侧移/找掩体/召增援；黑奈契会中距离冲刺；尼珀斯尔领导导弹节奏随血量加快。
- 用 5.56 连续爆头 Boss：外骨骼电池未空时不应一枪秒；电池空后仍应吃头盔/插板减伤。
- 观察普通兵交战：应分散包抄而不是排成一条线；换弹时会后退找掩体。
- 全局搜索 `game.js`：不应再出现成段的中文友方台词或新增枪械魔法数字。

**兼容性**
- 新增数据表只读，不写入存档；旧存档无需迁移。
- Boss 数值/护甲耐久只影响新开局（训练场召唤立即生效）。
- 未新增 npm 依赖或构建步骤，仍是纯 ES Modules。

---

## 2026-11-22 · 外骨骼防火 / 激光灯开关 / AI 技能与救援 / Boss 强化

**旧行为**
- 外骨骼单位仍会被点燃，着火后和普通单位一样被烧。
- 使用无人机时外骨骼自动火力直接停摆；自动火力不会连续射击，也不优先使用接管的硬点枪，枪口还从玩家手里发出。
- 激光/战术灯装上就常亮，没有开关；人视角只看到红点，灯光几乎不可见。
- 队友 AI 不会用技能；受伤且没有合适药品时会进入“自救—失败—再自救”的空转；着火后所有 AI 一律停下灭火，不会边打边灭或判断先打。
- 敌人很少互救、很少打药；Boss 血量偏低、无体质抗性，龙息几秒就能烧死。

**新行为**
- **外骨骼防火**：`EntityStatus.immuneBurn` 在穿外骨骼时置位，`ignite` 直接返回；换装/启动时清除已有燃烧。Boss 外骨骼同样免疫。
- **自动火力**：优先接管硬点、按 RPM 连发、从肩背硬点出膛；操控无人机时仍由本体硬点自行防卫。
- **激光/战术灯开关**：新增 `laserToggle`/`lightToggle`（Home/End + 移动端按钮 + HUD 按钮），默认关闭；关闭不耗电、无光束。激光束加粗，战术灯增加可见体积光柱与更高照度。
- **队友技能**：队友按角色技能释放 `catleap/suppress/inspire/mimicArmor/backflash`，有冷却与队内播报。
- **AI 状态机**：着火/玻纤先判断“先打还是先灭”；近距离优先继续交火，灭火时仍可射击。自救阈值放宽到 45% 并只在有对症药品时停下；敌人也会在倒地队友靠近或目标较远时去救；所有 AI 在贴脸时更积极切近战。
- **Boss**：尼珀斯尔领导 850 HP、黑奈契 700 HP、二里缘雪乃 1400 HP；Boss 受伤 ×0.65、燃烧 ×0.35；Prazer Boss 主动开 L2 耦合防护并在脱离交战时回充；Boss 药包增加血浆袋。
- **台词修正**：人类队友叶不再说“尾巴痒”，只有 Prazer 队友才会说。
- **Boss 语音**：三名 Boss 新增 spawn/combat/low/death 台词，字幕显示在屏幕下方，并使用浏览器语音合成播报（`SpeechSynthesisUtterance`，中文，按阵营/Boss 调整音高）。
- **训练场 Dev**：训练设置新增「按 content id 召唤敌兵 / 指定队友 / 随机 Boss」与「调试无敌」；召唤单位是真实 AI（不变成人偶），无敌关闭伤害与全部负面状态，并在开启时清空伤口/燃烧/失血。
- **命令召唤**：DevConsole 新增 `summon enemy <id>` / `summon boss <id>` / `summon ally <charId>` / `summon item <table> <id>`，以及 `spawnally`、`giveitem`、`god`；训练场 `spawn` 也改为真实 AI，不再是随机人偶。
- **AI 翻越**：`_tryAIVault` 让敌我 AI 能翻越矮墙/箱子；避免被可翻越物挡住后在 `_avoidObstacles` 里原地打转。
- **布克尔·谢廖沙顿**：尼珀斯尔领导正式更名为设定名；外骨骼模型改为全身动力骨架 + 封闭头盔/头显面罩 + 肩部动力包/背电池，并标记 `exoVisor`。
- **召唤稳定性**：训练场召唤点会在多个方向搜索无碰撞落点，召唤后立即进入战斗警戒，减少生成在墙里/原地像死模的情况。
- **背包旋转修复**：补齐旧存档/异常物品缺失的 `w/h`，避免拖入 1×2 竖格时按 NaN 占格导致物品“卡没”。

**文件**
- `game.js`
- `bagUI.js`
- `inventory.js`
- `content.js`
- `engine.js`
- `locale.zh-CN.js`
- `docs/wiki/Changelog.md`
- `docs/wiki/Game-Design.md`
- `docs/wiki/Code-Reference.md`

**验证**
- 穿外骨骼踩火/被燃烧弹命中：不应着火；脱掉外骨骼后再试应正常着火。
- 装激光/战术灯：默认不亮；按 Home/End 或点 HUD 按钮后才出现光束/灯柱并开始耗电，再按关闭。
- 操控无人机时让外骨骼自动火力保持开启：本体应继续对附近敌人射击。
- 队友应有技能播报；着火时会边还击边灭火或先打完再灭；倒地队友在附近时应被救起。
- 用龙息喷 Boss：不应几秒烧死；Boss 应开耦合防护/找药/近战。
- 训练设置里召唤敌兵/Boss/队友：他们应按真实 AI 行动；开启调试无敌后玩家不再掉血/着火/流血，关闭后恢复。
- 把黑奈·夜切拖进 1×2 竖格：应旋转放入，不应消失。
- Boss 交战时应有字幕，语音合成可用的浏览器会朗读台词。

**兼容性**
- 新增按键 Home/End 与移动端激光/灯按钮；旧存档的激光/灯默认关闭。
- 训练场调试无敌、召唤 AI 只存在于训练场，不写入正式存档。
- Boss 数值调整只影响新开局。

---

## 2026-11-21 · EMP 抗磁层 / 硬点网格 / 地面拾取 / 榴弹弹链 / Boss 识别

**旧行为**
- EMP 对电磁加固物品先过一次“击穿判定”，失败后又直接掉进 100% 损坏分支：抗磁设备一次 EMP 就可能直接坏，外骨骼/头显随即失效。
- 新电池装上后没有立刻同步 `player.exo`，头显提示“未激活”。
- 外骨骼硬点只是文字槽，不能按枪械尺寸拖放；大枪也没有对应的格子。
- 地面丢弃物带 `searched:false`，双击拿取会被“搜索”流程挡住；从背包内部网格/配件槽丢地也会失败。
- GL-4 旧弹链里残留 `40mm` 假弹，卸不下、也装不了新投掷物；“设为首选”对榴弹炮无效；弹道接近直线。
- 不同等级纤维/插板混装时，战斗护甲运行时可能仍停留在旧等级。
- 取消换弹后，空弹匣下一帧又自动开始换弹，按钮看起来无效。
- 所有兵种共用同一套人形模型；Boss 没有小地图/顶部状态提示，很难找到。

**新行为**
- **EMP 抗磁层**：`empShieldMax/empShield` 先扣抗磁耐久；抗磁层未耗尽时只记录电磁冲刷，不损坏设备；耗尽后才进入概率损坏。外骨骼纤维 240、电池 160，详情显示抗磁层百分比。新电池/头显可正常激活。
- **外骨骼离线不耗电**：只有戴头显且疾跑时才计算喷气冲刺耗电；未戴头显显示“待机（未戴头显）”，电池不下降。
- **硬点网格**：6 个硬点各为 5×3 格，枪械按实际尺寸占格（LMG 5×3 也能放），可拖入/拖出；配件槽继续为 2×2 同构网格；每个槽只允许一件。
- **HUD 可点**：头显/自动火力按钮改为固定层（z-index 65）、`pointerdown` 与更大触控面积；移动端新增自动火力按钮。
- **自动火力修正**：优先使用玩家当前接管的硬点枪；按武器 RPM 连续射击（全自动枪真的全自动）；枪口/曳光从肩背硬点发出，不再从玩家手里的枪口发出。
- **外骨骼特效**：头显叠层提升到 z-index 80，冷启动黑屏会真正盖住 HUD；`_exoActive` 不再依赖可能过期的缓存，换新电池后立即生效。
- **移动端外骨骼按钮**：新增「外骨骼加速」（按住）与「喷气背包」（点击）按钮，跟随外骨骼激活状态显示/隐藏。
- **地面拾取**：地面丢弃物直接 `searched:true`；搜刮工具栏新增「拾取全部」；支持从背包内部网格与配件/子槽直接丢地。
- **GL-4**：旧 `40mm` 队列自动迁移为 `nade:gl_he`；卸弹可生成真实投掷物；`设为首选` 对榴弹炮生效（先装首选弹种再补其他）；初速降到 38m/s、增加抬升，形成可见抛物线；AI 会按距离补偿下坠。
- **护甲同步**：`bagUI.refresh()` 统一同步 `_syncWeaponsFromInventory/_syncArmorFromInventory`，换不同等级纤维/插板后战斗护甲立即更新；详情显示当前物品真实 `armorLv` 与内嵌插板等级。
- **换弹取消**：取消后 1s 内禁止自动重开，并锁定该武器直到手动按 R 或切枪。
- **兵种建模**：按 rank 增加头盔/胸甲/肩甲/披风/狙击长管/盾牌/背包/兽耳尾巴；Boss 整体放大并带红色光环、披风、外骨骼导管、地面光柱。小地图常显 Boss 红点，屏幕顶部新增 Boss 名称/血量/距离状态条。
- **Boss 标记改为调试选项**：`visual.bossMarkers` 默认 `false`；只有设置里显式开启，才显示小地图 Boss 红点、红色光柱、顶部 Boss 血条与出生提示。正式游戏默认不提供 Boss 定位。

**文件**
- `game.js`
- `bagUI.js`
- `inventory.js`
- `content.js`
- `engine.js`
- `docs/wiki/Changelog.md`
- `docs/wiki/Game-Design.md`
- `docs/wiki/Code-Reference.md`
- `docs/wiki/Home.md`
- `docs/wiki/Combat-And-Health.md`

**验证**
- 用 EMP 连续炸外骨骼：应只掉抗磁层，不立即损坏；抗磁层耗尽后才可能损坏。换新电池后头显能立刻开启。
- 在详情里把 LMG 拖进外骨骼硬点：5×3 格内显示，拖出后回到背包；同一硬点不能放第二把枪。
- 丢一件物品到地上，按附近列表打开后点「拾取全部」，应立即回到背包。
- 旧存档 GL-4 打开详情：原 `40mm` 假弹应变成 40mm 高爆弹并可卸下；对 30m 目标射击应看到明显弧线。
- 换装不同等级纤维/插板：详情护甲等级与顶部护甲 HUD 应同步变化。
- 进工厂/沙漠/B1：小地图应常显 Boss 红点，屏幕顶部有 Boss 血条，远处能看到红色光柱。

**兼容性**
- 抗磁层字段会自动补齐；旧存档已损坏的外骨骼/电池不会自动修复。
- 旧 GL-4 弹链会迁移为 `nade:gl_he`。
- 新增移动端自动火力按钮；HUD 面板位置改为 fixed。

---

## 2026-11-21 · 外骨骼重做 / 配件网格 / 四联榴弹炮 / 刀术与地图 Boss

**旧行为**
- 队友会拿到一件降级版外骨骼 `exo_nipsel_mk1`，与外骨骼应是唯一一件的设定冲突。
- 配件详情是四个名字槽，不能像背包格子一样拖拽；把配件拖到背包空格会被提示“必须拖到枪里”，背包内无法整理。
- 外骨骼可以错误塞入插板，点击插板详情显示成宿主纤维。
- 头显只能靠按键切换、没有可选状态；不戴也仍被当作在线；自动火力只是替玩家按住手里那把枪的扳机，仍需玩家瞄准。
- 没有四联发榴弹炮，也没有温压气体聚集/扩散仿真。
- 只有一把战术匕首；所有刀共用同一距离与伤害。
- 三张正式地图都没有 Boss。

**新行为**
- **删除队友版外骨骼**：`exo_nipsel_mk1` 从 content/locale 完全移除；玩家穿外骨骼时队友只按常规 4 级复合护甲生成。
- **配件详情同构背包**：每个配件槽是 2×2 网格，已装配件作为真实物品渲染，可拖出拆下、拖入安装；点击配件看详情，拆下改由「拆下」按钮触发。
- **背包内自由挪位**：配件拖到普通格子走普通放置，不再被“必须拖到枪里”拦截。
- **禁止外骨骼插板**：`attachToSubSlot/installPlate` 双入口拒绝；旧存档里错误塞入的插板在启动时退回背包；外骨骼护具槽只会是 battery。
- **外骨骼**：
  - 头显可选；`L`/详情按钮戴上/取下。戴上才显示 NIPsel 冷启动（黑屏、NIPsel 标志、TACTICAL EXOSKELETON、载入条）→ 蓝色扫描/暗角叠层；不戴不耗头显电，只保留能量层与机动辅助。
  - 空中再按跳跃触发喷气背包，向后 + 向上（类似猫跃），电池 -7。
  - 6 个挂载硬点（详情里拖枪），计入负重；头显在线时 `4~9` 接管，或交给自动火力。
  - 自动火力只操纵硬点上的枪，由外骨骼自己计算枪口指向；不再替玩家扣手里枪的扳机。
  - 冲刺 1.32× 并额外耗电；能量层/EMP/电池规则不变。
- **GL-4 四联发榴弹炮**：4 个独立弹膛，按装填顺序发射；普通手雷/闪光/震撼/燃烧瓶与 40mm HE/TB 都能装。`loaded.queue` 用 `nade:<defId>` 前缀，弹链唯一真相源不变。
- **40mm 高爆弹 / 温压弹**：新增 `gl_he` / `gl_thermo`，`launchOnly` 不进投掷轮盘。温压用 8 方向射线估算封闭度：开阔地气体快速稀释、室内聚集，持续超压/缺氧伤害；护甲与插板不参与温压减伤。
- **近战体系**：新增军队战术刀、开山刀、黑奈·夜切（FAN）。每把刀有独立 `moveset`（倍率/距离/出刀间隔/出血），连续出刀循环；夜切前三刀 0.3s，转刀 0.1s 内 6 次伤口，收刀斜劈 2.35×，`bleedMul 2.6`。详情显示攻击距离与刀术循环。
- **地图 Boss**：工厂 `boss_nipsel_leader`（外骨骼 + 4 枚半追踪导弹巢）、沙漠 `boss_krona`（夜切近战）、B1 `boss_yukino`（榴弹炮 + 轻机枪）。Boss 取最远防区生成；尸体额外掉 5~7 件高稀有度价值品，外骨骼 Boss 掉本体与电池。普通敌人 55% 概率随机带 1~2 件价值品。

**文件**
- `game.js`
- `bagUI.js`
- `inventory.js`
- `content.js`
- `locale.zh-CN.js`
- `docs/wiki/Changelog.md`
- `docs/wiki/Game-Design.md`
- `docs/wiki/Code-Reference.md`
- `docs/wiki/Home.md`
- `docs/wiki/Inventory-And-Ammo.md`
- `docs/wiki/Combat-And-Health.md`

**验证**
- 触发外骨骼头显：先黑屏显示 NIPsel/TACTICAL EXOSKELETON，再进入蓝屏；取下后黑屏一瞬再恢复正常。
- 背包里拖配件到空格不再提示“必须拖到枪里”；武器详情里配件是可拖拽格子，拖出到背包即拆下，点击可看详情。
- 把 4 级插板拖到外骨骼：提示无插板槽；旧存档外骨骼里的插板会回到背包。
- 外骨骼装 2 把枪，头显在线按 4/5 接管；开自动火力后不转动镜头也会由硬点枪射击。
- GL-4 装 4 发（手雷 + HE + TB），按 R 逐发装填；室内打 TB 明显比室外持续更久、伤害更高。
- 用夜切连续出刀：前三刀快、第四刀一圈多段伤口、第五刀高伤害；沙漠 Boss 黑奈契会贴身连刀。

**兼容性**
- 新增按键 4~9（外骨骼挂载）；空中二段跳喷气。
- 旧存档外骨骼的 `mounts` 字段为空，首次进入会补 6 个空硬点。
- `exo_nipsel_mk1` 从内容表移除；旧存档里的该物品在 `_hydrateItem` 时自动降级为 `lv4` 纤维护甲，避免幽灵物品。

---

## 2026-11-21 · 自动翻越手感 / 移动端救治 / 智能外骨骼 / 甲修头修 / 激光与强光灯

**旧行为**
- 自动翻越直接按“障碍厚度 + 身体半径”瞬移，看起来像往前飞很远。
- 移动端没有 `U` 救治按钮，队友伤情面板只能看不能操作。
- 没有外骨骼；没有可更换的科技电池；没有甲修/头修；激光只有 1px 线，暗处几乎看不见；强光灯没有实现。
- 护甲维修、电池、外骨骼 EMP 损坏没有统一入口。

**新行为**
- **翻越**：落点只比障碍近侧多 0.35m，先站上顶面再靠惯性走下/落下；不再一次瞬移数米。
- **移动端救治**：`allyCare` 增加移动端按钮，点击打开/关闭队友伤情面板。
- **「执政官」智能外骨骼**（Incredible，`rarity:'INC'`）：
  - 占 `vestFiber` 槽，`armorLv 6`，重 18.5kg，价值 68000，完全不可修补。
  - 全身能量抵消：每点电池电量抵消 50J，最多吸收 78% 伤害；对枪弹/破片/爆炸/钝击都生效，头部同样覆盖。
  - 电池在 `subSlots.battery`，电量=电池耐久（300，约 15000J 抵消余量）；耗尽或 EMP 损坏后外骨骼只剩死重，不再提供 lv6 护甲。
  - `L` 切换头戴目镜：全屏 NIPsel 接入选单、扫描线、电量显示；目镜每 0.5s 标记 70m 内可见敌人。
  - `I` / 面板按钮切换自动火力：优先当前武器，空枪时自动从主/副武器挑一把有弹的，对 55m 内可见敌人开火；有队友挡线则停火。
  - 外骨骼冲刺提供 1.18× 速度并额外耗电；声纹范围 85m，并在声源旁标出敌我/威胁等级。
- **科技电池**：新增 `battery` 表「尼珀斯尔高密度科技电池」，可在外骨骼详情中拖入/取下，EMP 加固但仍会被击穿。
- **队友降级型**：`exo_nipsel_mk1` 5 级复合装甲 + 插板，无能量层/头显/自动火力；玩家穿外骨骼时队友使用它。
- **甲修/头修**：新增「护甲维修套件」「头盔维修套件」，走医疗轮盘；分别修复 fiber/plate 与 shell/visor 耐久，不能修外骨骼。
- **激光/强光灯**：激光改为有厚度的红色圆柱光束 + 落点光点；激光和强光灯都消耗配件内置小电池，EMP 损坏后失效。
- **背包/详情**：外骨骼详情显示电池百分比并可取下；创意物品库/市场新增电池与配件分类。

**文件**
- `game.js`
- `bagUI.js`
- `inventory.js`
- `content.js`
- `locale.zh-CN.js`
- `index.html`
- `docs/wiki/Changelog.md`
- `docs/wiki/Home.md`
- `docs/wiki/Code-Reference.md`
- `docs/wiki/Game-Design.md`
- `docs/wiki/Combat-And-Health.md`
- `docs/wiki/Inventory-And-Ammo.md`
- `docs/wiki/UI-Training-Replay.md`

**验证**
- 跑向矮墙：应只前进约半个身位并站上顶面，不再像瞬移。
- 移动端点「救治」：能打开/关闭队友伤情面板并点药品。
- 创意物品库发「执政官」外骨骼 + 科技电池：装备后按 `L` 出现全屏接入选单，按 `I` 自动开火，冲刺耗电；拆掉电池后外骨骼失效。
- 用护甲维修套件修 fiber/plate、头盔维修套件修 shell/visor；外骨骼应提示不可修补。
- 装激光指示器/强光灯：激光可见、两件都持续耗电；EMP 后失效。

**兼容性**
- 新增按键 `L` 目镜、`I` 自动火力；移动端新增「救治」「外骨骼目镜」按钮。
- 旧存档没有 `battery` 表物品；外骨骼不会自动出现在旧配装里。

---

## 2026-11-21 · 力量负重 / 尾击 / 自动跨越与攀爬 / 背刺判定 / 队友随机与消息

**旧行为**
- 所有角色负重都是 24kg，Prazer 的 Aselevel 力量完全没体现；拳击/近战伤害也不随力量变化。
- 没有尾击；Prazer 的尾巴只是模型部件。
- 体力在低体力时恢复反而更快（`recoveryMul = 1~3`），越跑越不累；负重也不影响冲刺消耗。
- 移动只能直线，低矮障碍不会自动跨越，较高障碍没有攀爬；低矮屋内跳跃时头部会撞屋顶，然后被物理水平挤飞。
- 敌方被击倒的 `downed` 记录被归到战斗记录的“承受”栏。
- 队友固定为凯特 + 玲娜。
- AI 开枪不检查枪线，队友/同派系单位在弹道上也会照打；玩家误伤队友没有明确后果。
- 死亡回放仍可能显示队内聊天/建议标记，也能在回放里点建议按钮。
- 队内消息只有少数固定句。

**新行为**
- **负重**：人类基准 34kg（军人战斗负重）；Prazer 按 `140·ln(A)` 硬拉力折算 `34 × (pull/80)^0.6`，A3 约 50kg、A4 约 58kg、A10 约 78kg；Buwen 的 `carryBonus` 继续叠加。
- **近战**：拳/近战能量乘以 `_meleeStrengthMul()`（Prazer 按硬拉力，封顶 4.5×）。新增 `M` 尾击 / 移动端「尾击」：Prazer 专属，2.8m、约 2.2 倍拳击能量、消耗 24 体力、1.1s 冷却；人类按 M 会提示没有尾巴。
- **体力**：冲刺消耗随疲劳上升（1~2.2×），并乘负重系数；恢复速度改为随体力降低而变慢（0.55~1.45×），低体力不能再无限冲刺。Prazer 最大体力略高（110+2A）。
- **自动跨越/攀爬**：新增 `_tryMantle`。只有 `climbable`（矮墙/箱子/台阶/平台）可翻；低矮障碍移动时自动越过，超过 1m 需跳跃；Prazer 可翻高度按力量计算（约 2.1~2.3m），建筑/屋顶/高墙不可爬。
- **低顶跳跃**：起跳前用头顶射线限制初速；净空不足时不起跳并提示，避免头穿屋顶后被挤飞。
- **战斗记录**：`downed` 只有在 `self=true` 时归入“承受”，敌方被击倒归入“造成”。
- **队友随机**：从凯特/玲娜/布雯中排除玩家本人后随机抽 2 名，每局重新洗牌。
- **友伤**：AI 开火前检查枪线，玩家/队友/同派系单位挡线时停火；只有判定玩家为叛徒后才越线。
- **背刺判定**：玩家对队友的枪/近战伤害累计——第一次非致命只警告；同一帧霰弹算一次；6 秒内第二次、单次掉 >60% 或直接击倒/击杀才判定背叛。背叛后队友立刻脱离队伍、以 1.35× 速度拉开到 26m 外，并把玩家当敌人还击。
- **死亡回放**：清空队内建议标记、隐藏 `#squad-chat`/建议按钮/队友面板，回放内禁止 P/O；结束后恢复。
- **队友消息**：新增低弹量、交火、计划、闲聊、治疗、撤离、被误伤等更多台词。

**文件**
- `game.js`
- `combatlog.js`
- `index.html`
- `docs/wiki/Changelog.md`
- `docs/wiki/Home.md`
- `docs/wiki/Code-Reference.md`
- `docs/wiki/Game-Design.md`
- `docs/wiki/Combat-And-Health.md`
- `docs/wiki/Inventory-And-Ammo.md`
- `docs/wiki/UI-Training-Replay.md`

**验证**
- 用凯特/玲娜/布雯分别开局：负重金属显示约 50kg；空手拳击伤害随 A 提高；M 尾击造成更高伤害并扣体力。
- 在低矮屋内按空格：不应再被挤到屋外；跑向矮墙应自动翻越，高墙/建筑不应触发。
- 战斗记录中敌方被击倒应出现在“造成”，玩家自己倒地才在“承受”。
- 让队友站到枪线上：AI 应停火；连续两次打中队友后，队友应逃离并还击。
- 进入死亡回放：不应看到聊天/建议按钮，也不能在回放里标点。

**兼容性**
- 新增按键 `M` 与移动端「尾击」按钮；人类角色会提示不可用。
- `carryLimit` 改为运行时按角色计算，旧存档不保存该值。

---

## 2026-11-21 · 人偶硬复位 / 医疗轮盘同构 / 内嵌网格 / A* 寻路 / 队友撤离计划

**旧行为**
- 训练人偶“应用设置”后仍可能带伤：`_dummyBase` 只在第一次配置时缓存，部位 `wound` 旧字段未清，详情面板还有签名缓存。
- 医疗轮盘会强制退出 Pointer Lock，手感与投掷轮盘完全不同；且只扫描顶层容器，药放在背包 `innerGrid` 里会被判定为“没有医疗用品”。
- 队友伤情面板固定左侧、300px 宽、44vh 高、带底板，站在队友旁边严重挡视野。
- 配件/插板拆下时只尝试背包/胸挂/口袋/安全箱；格子被临时占满就提示“没有空间”，而且重新放回时会被负重硬上限重复计重；详情里内嵌物品只能靠“打开内部网格/取出插板”按钮。
- AI 只有直线移动 + 卡住侧移，没有寻路；巡逻也会朝随机方向顶墙。队友寻路失败后无法及时救起倒地玩家/队友。
- 队友没有撤离概念，不会根据时间/撤离区制定计划；小地图只显示玩家、无人机和标记敌人，不显示队友位置。

**新行为**
- **人偶硬复位**：每次应用设置都从固定 `PART_MAX_HP` 重建基准，清 `wound/wounds/fracture/effects/bleeding/burning` 与 `healthQuality`，并清 HUD 的 `_dummyInfoSig` 强制重绘。
- **医疗轮盘同构**：与投掷轮盘共用同一套 Pointer Lock + 鼠标位移/拖拽 + 松手/点击确认；`_getMedicalWheelList` 递归扫描胸挂/背包/口袋/安全箱及嵌套 `innerGrid`。投掷物列表与扣弹也递归。
- **队友伤情面板**：默认只显示一行“名字 · 状态 · 血量 · 按 U 查看”，按 U 才展开部位/药品；底板改为透明，移动端仍在左下。
- **配件/插板**：
  - 安装时记录 `_storedFrom` 原格；拆下优先回原格，失败再按 `bag/chest/pocket/safe/stash` 兜底。
  - 重新放回已携带的配件/插板使用 `ignoreWeight: true`，不再被负重硬上限误拦。
  - 背包/胸挂内部网格直接嵌在详情里，与主网格同构，可拖进拖出；护甲插板也渲染成 1×1 网格格，拖出即可取出。
- **A\* 寻路**：新增 2m 导航网格、A*、视线直达判断与 `_aiMoveTo` 统一入口；调查/搜刮/互救/逃跑/巡逻/队友跟随/探索/建议/撤退全部优先走路径，不再直线撞墙。
- **队友救援**：队友搜索倒地同伴的范围从 16m 提升到 24m，靠近时会喊话；A* 保证能绕过墙体。
- **撤离计划**：`_updateSquadPlan` 在玩家进入撤离区、撤离开始或剩余时间 <75s 时让全队进入 `extract`，优先向撤离点靠拢；到点后原地防守。计划变化会由队内领袖报点。
- **小地图共享**：`_renderMinimap` 绘制所有存活队友的绿点，倒地队友为红点 + 白色叉。

**文件**
- `game.js`
- `bagUI.js`
- `index.html`
- `docs/wiki/Changelog.md`
- `docs/wiki/Home.md`
- `docs/wiki/Code-Reference.md`
- `docs/wiki/Game-Design.md`
- `docs/wiki/Inventory-And-Ammo.md`
- `docs/wiki/UI-Training-Replay.md`

**验证**
- 靶场打伤人偶后点“应用设置”：人偶站直、满血、无伤口/无异常状态，详情不再残留上一轮。
- 把药放进背包内部网格后按 N：医疗轮盘应列出该药并与投掷轮盘一样用鼠标位移选择。
- 安装配件再拆下：应回到原格；背包满时至少进仓库，不再提示“巨大背包没有空间”。
- 用墙体隔开队友与倒地玩家：队友应绕行来救，而不是顶墙；小地图应显示队友绿点。
- 进入撤离区或剩余时间 <75s：队友应主动向撤离点靠拢，并在队内频道报计划。

**兼容性**
- 无新增按键/依赖；`_storedFrom` 会随物品序列化，但恢复/回格时会校验目标格是否可放。
- 医疗轮盘改为保持 Pointer Lock；移动端触摸逻辑不变。

---

## 2026-11-21 · 爆炸三维判定 / AI 自愈 / 队友探索与无人机指挥 / 队内字幕 / 移除标记信标

**旧行为**
- 破片手雷只按水平距离结算，扔到 30m 高空仍能炸到正下方的人；爆炸范围实际是无限高的圆柱。
- 只有玩家侧医疗兵在 `_allySupport` 里瞬间自愈；普通敌人、敌方医疗兵自己不会用药，队友自愈也没有动作表现。
- 队友清完视野内敌人后只会在玩家附近跟随/调查旧点，不会主动去地图上没探索过的区域；无人机标记的远处敌人超出 `_findMarkedTarget` 的 70m 距离，队友不会去。
- 无人机操控分支在 `_updatePlayer` 里提前 `return`，`P/O` 建议按键被吞掉，鸟瞰视角下无法给队友标前进/撤退点。
- 队内对话固定在左下 196px，`pointer-events:auto` 且可滚动；移动/转身时手指容易扫到滚动条，也挡住左侧操作区。
- 无人机 HUD 有「标记信标」按钮，实际只是落地后标记 18m 内的敌人，和无人机每隔几秒自动标记的功能重复。

**新行为**
- **爆炸三维判定**：破片/冲击波按“爆心到身体胶囊最近点”的三维距离衰减；高空爆炸对正下方目标不再造成伤害，贴脚爆炸仍是 0m。
- **AI 自愈**：新增 `selfaid` 状态。敌我 AI 在无视线（或撤退到 16m 外）且健康 <68 / 有出血时，会停步蹲下 2.6~3.6s，按伤情选择绷带、血浆或手术包，再回到战斗。医疗兵同样会先处理自己的伤。
- **队友探索**：新增 `_updateExplorationMemory` / `_pickAllyExplorePoint` / `_allyExplore`。玩家与队友每 0.5s 记录 10m 网格；队友空闲时优先去未探索、视线可达、离队长不超过 48m 的区域，到达后换下一个点。队长超过 50m 时优先归队。
- **共享标记追击**：队友读取 120m 内的无人机/队友标记，记住最后位置并追击 18s；不再因为目标在 70m 外而无视标记。
- **队友投掷**：队友携带 2 枚破片、`grenade` 意愿 0.68；出手时报“吃颗手雷”，并检查玩家不在爆区，避免炸到队长。
- **无人机指挥**：无人机操控中也能用 `P` 前进 / `O` 撤退，标记点取无人机准星落点；无人机 HUD 新增「前进点 P / 撤退点 O」按钮给移动端。无人机 HUD 提示同步更新。
- **队内字幕**：`#squad-chat` 桌面移到顶部中央、移动端移到小地图下方右侧；`pointer-events:none`，最多 4 行、单行省略，不再产生可误触的滚动条。
- **移除标记信标**：删除无人机 HUD 的「标记信标」按钮、`_droneDropBeacon()`、`marker` 爆炸分支与相关绑定；无人机保留手雷 ×2 / EMP ×2 和光学标记。

**文件**
- `game.js`
- `index.html`
- `docs/wiki/Changelog.md`
- `docs/wiki/Home.md`
- `docs/wiki/Code-Reference.md`
- `docs/wiki/Game-Design.md`
- `docs/wiki/Combat-And-Health.md`
- `docs/wiki/UI-Training-Replay.md`

**验证**
- 把手雷扔到 20m 以上高空，站在正下方：不应掉血；贴脚爆炸仍应正常受伤。
- 把敌人/队友打到 50% 血并脱离视线：应看到其停步蹲下，2~4s 后恢复；没有药品时不会空转。
- 清空附近敌人后停住不动：队友应散开去未探索区域，队长走远后归队。
- 用无人机标记 60m 外敌人：队友应主动向标记位置移动，而不是原地跟随。
- 操控无人机时按 P/O：应在鸟瞰落点出现 3D 标记，队友回话并移动。
- 移动端扫过屏幕顶部字幕：不应滚动/误触；无人机 HUD 不再出现「标记信标」。

**兼容性**
- 无新增按键/依赖；`selfaid` 只是 AI 内部状态。
- 无人机投掷物只剩手雷/EMP；旧存档不受影响。

---

## 2026-11-21 · 医疗轮盘修复 / 队友撤退与互救 / 玩家救治队友 / 队内建议 / 敌方互救 / 疼痛喘气 / 配件清理

**旧行为**
- 医疗轮盘在 Pointer Lock 下只能靠拖拽；卡片 `pointer-events:none`，直接点卡片没有反应；数字键在医疗模式还误走投掷物选择。
- 友方 AI 受伤后仍继续前顶，撤退门槛形同虚设；没有互救、没有自愈。
- 玩家无法查看队友伤情，也不能对队友使用自己的医疗用品。
- 没有“前进/撤退”建议系统，也没有准星标记点。
- 敌方 AI 不会救治倒下的同伴，也没有基础药品。
- 疼痛只有偶发呻吟，没有持续喘息。
- 拆掉扩容弹匣时，弹链超出的子弹会被 `normalizeLoaded` 静默截断；替换配件时若背包/胸挂/口袋/安全箱都满，旧配件可能变成无归属幽灵。
- `_spawnEnemy` 用 `weaponIds` 下标去索引过滤后的 `built`，武器定义缺失时会错位。

**新行为**
- **医疗轮盘**：打开时释放 Pointer Lock（关闭恢复），卡片可点击；document 捕获层记录按下卡片，滑出也按按下卡片结算；数字键 1~9 / 方向键 + Enter 均可用；投掷轮盘保持锁定。
- **友方 AI 撤退**：血量 <55% 进入 `retreat`，>68% 才回到进攻；撤退中会自我急救（每 22s 消耗自带药品）；医疗兵仍会优先包扎队友。
- **友方 AI 互救**：同阵营倒地者（含玩家）16m 内优先进入 `aid`，靠近 2.3m 持续 3.2s 后消耗药品救起（`_reviveByAI`）。玩家被救起会恢复相机与行动。
- **玩家救治队友**：靠近 4.5m 显示 `#ally-care`：队友名称/健康/血液/部位伤口/骨折/状态 + 玩家医疗用品按钮。按 `U` 释放鼠标后点击使用；手术/血浆可把倒地队友扶起。
- **队内建议**：按 `P` 前进建议、`O` 撤退建议，准星指向地面生成 3D 标记点；也可以点 HUD 的“前进建议/撤退建议”按钮。建议持续 8s，AI 会根据自身血量判断是否执行（撤退建议在血量 <80% 或没有视线时更可能被采纳）。
- **敌方 AI 互救**：敌人也带基础药品（普通兵绷带，精锐/队长/机动/警卫额外手术包），无可见目标时会去救同阵营倒地者；友方 AI 也复用同一 `aid` 状态机。
- **疼痛喘气**：疼痛等级 ≥1 时持续播放 `voice_breath` 喘息，3~4 级更急促并偶尔惨叫；着火仍是独立剧烈惨叫。
- **配件修复**：
  - 拆扩容弹匣时，旧弹链超出的子弹按弹种退回背包/胸挂/口袋/安全箱/仓库，不再静默消失。
  - 安装新配件前先检查“被换下的旧配件”是否有空间；没有空间直接取消安装，不再产生幽灵物品。
  - 配件/插板安装失败回滚路径补上 `stash` 与地面掉落兜底。
- **鲁棒性**：
  - `_spawnAllies` 失败不再中断整局（try/catch + console.warn）。
  - `_spawnEnemy` 武器 id 与运行时配对，缺失定义不会错位。
  - `#ally-care` / 建议按钮用 `onclick + world` 标记覆盖绑定，换局不会调用上一局 world。
  - 友方 AI 位置做地图边界 clamp，避免被推图外。

**文件**
- `game.js`
- `bagUI.js`
- `index.html`
- `docs/wiki/Changelog.md`
- `docs/wiki/Combat-And-Health.md`
- `docs/wiki/Code-Reference.md`
- `docs/wiki/Game-Design.md`
- `docs/wiki/Inventory-And-Ammo.md`
- `docs/wiki/UI-Training-Replay.md`
- `docs/wiki/Home.md`

**验证**
- 打开医疗轮盘（N）：直接点卡片、按方向键+Enter、按数字键都能使用；关闭后鼠标恢复锁定。
- 把队友打到 50% 血：确认他撤退、自己包扎，而不是继续前顶；倒地后另一名队友会来救。
- 靠近队友按 U：鼠标释放，面板显示伤情；点手术包/血浆能救起倒地队友。
- 按 P/O 对准地面：出现 3D 标记点，队友按建议前进/撤退并回话。
- 用玻纤弹/燃烧制造疼痛：能持续听到喘息，3~4 级偶尔惨叫；着火是更尖锐的惨叫。
- 给枪装扩容弹匣装满 40 发，再拆掉：应退回 10 发子弹而不是消失；替换配件时背包全满应取消安装而不是丢配件。

**兼容性**
- 新增按键 `P/O/U`；移动端仍可通过 HUD 按钮/队友面板操作。
- 无新增 npm 依赖。

---

## 2026-11-21 · 无人机殉爆 / 玻纤剧痛 / 敌我叫唤 / 友方 AI 小队 / 烧伤休克滞留 / 医疗轮盘 / 人偶复位 / 独头弹

**旧行为**
- 无人机被击毁后，剩余投掷物被塞进一个“无人机残骸（可搜刮）”地面盒子。
- 玻纤急性期只 +26ml/s 失血、疼痛只有 2 级；疼痛 1~3 级对视野/操控的区分不够明显。
- 敌我受伤、疼痛、着火都没有喊叫；只有玩家自己中弹的 `hurt` 音效。
- 战局没有友方 AI；没有匹配开关、没有队内文字对话、也没有同阵营共享标记。
- 灭火后若火势等级未到 3，烧伤休克不会留下；自然熄火/清空 `burningParts` 还会顺手删掉 `burnShock`。
- 医疗轮盘的卡片是 `pointer-events:none`，只能拖拽选择；数字键在医疗模式下还会误选投掷物。
- 训练人偶复活只清了部分字段，仍可能带着上一轮的 `state`、倒地姿势、空武器槽或 `painkillerDoses`。
- 独头弹（`12ga_slug`）仍按霰弹枪 `def.pellets=9` 发射 9 颗弹丸。

**新行为**
- **无人机殉爆**：`_destroyDrone()` 把机上剩余 `payload`（破片/EMP）从坠毁点抛出为真实 `projectiles`，0.55~1.4s 引信后在落点爆炸；不再生成可搜刮盒子。
- **玻纤失血/疼痛**：急性期失血改为 `50 / 64 / 78 ml/s`（按强度），慢性 +10ml/s；疼痛新增 4 级“剧痛”，急性玻纤固定 4 级，视野惩罚 `0.10 + 0.09×等级`（4 级 0.46），移速/操控/散布同步加重。
- **敌我叫唤**：新增 `voice_hurt / voice_hurt_ally / voice_pain / voice_scream / voice_death` 合成音；`_updateEntityVoice()` 每 0.35s 扫描，疼痛/着火周期性叫唤，着火使用更频繁、更长、更破的 `voice_scream`；受击、死亡即时触发。
- **友方 AI 小队**：菜单新增“匹配友方 AI 小队”开关（写入 `flags.matchAllies`，默认关闭）。开启后生成 2 名友方 AI（kate/lingna），武器与护甲等级按玩家当前装备生成，装备价值尽量贴近我方。
  - 复用敌人的感知/射击/换弹/投掷状态机，新增 `_updateAlly()`：跟随玩家、交战、调查共享标记、使用投掷物。
  - 支援：医疗兵每 16s 给 10m 内重伤队员/玩家包扎（补血、封堵 2 级出血、修复最伤部位）；队内第一名负责共享标记；会报告发现敌人、计划、低血量、玩家重伤/倒地。
  - 对话显示：`#squad-chat` 纯文字、无框；2026-11-21 后续补丁已移到顶部中央、最多 4 行且不可滚动；上一局在 `destroy()` 清空。
  - 共享标记：新增 `_markEntity(target,duration,by,faction)`；`markedFaction` 区分阵营，`AISystem._findMarkedTarget()` 让同阵营 AI 在无视线时也去最后已知位置。敌方无人机/侦察技能今后调用同一方法即可让敌方 AI 共享情报。
- **烧伤休克滞留**：`burnShock` 不再随火灭/自然熄灭被删除；主动灭火按火势等级补挂 40s+ 的休克，AI 灭火同样保留。
- **医疗轮盘**：卡片改为可点击；document 捕获层识别 `.nw-slot` 直接选中；数字键在医疗模式走 `_wheelPick()` 使用医疗物品；已在投掷轮盘时按医疗键会直接切换到医疗轮盘。
- **训练人偶完整复位**：复活/应用设置时重置 `state/stateT/isCrouching/hitFlash/fireCd/burst/currentSlot/weapon/倒地姿态/空武器槽/painkillerDoses/mesh.rotation/scale`，并清空随机移动目标。
- **独头弹**：`content` 给 `12ga_slug` 加 `pellets:1`，`_fireWeapon` 改为 `ammo.pellets || def.pellets || 1`，霰弹枪装独头弹只发射 1 颗。

**文件**
- `content.js`
- `game.js`
- `index.html`
- `docs/wiki/Changelog.md`
- `docs/wiki/Combat-And-Health.md`
- `docs/wiki/Code-Reference.md`
- `docs/wiki/Game-Design.md`
- `docs/wiki/Inventory-And-Ammo.md`
- `docs/wiki/UI-Training-Replay.md`
- `docs/wiki/Home.md`

**验证**
- 打爆无人机：空中/落点出现多枚弹体殉爆，不再出现残骸盒子。
- 用玻纤弹打自己/人偶：失血明显加快，出现“疼痛 Lv4”，视野/操控显著变差。
- 点燃敌人或队友：能听到尖锐惨叫；普通受伤是短促闷哼。
- 菜单勾选“匹配友方 AI 小队”后进战局：2 名队友跟随、交战、报点、共享标记、医疗兵包扎；顶部出现不可滚动的纯文字战术字幕。
- 点燃自己后按灭火：火灭后“烧伤休克”仍留在状态栏并继续失血。
- 打开医疗轮盘：点击卡片或按数字键都能使用；不会误选投掷物。
- 靶场打死人偶后点“应用设置/重开靶场”：人偶完整站起、满状态、不会保留上一轮战斗状态。
- 霰弹枪装独头弹：一次只出一颗弹丸、单发高伤。

**兼容性**
- 友方 AI 是可选功能，默认关闭；存档只新增 `flags.matchAllies`。
- 无新增 npm 依赖。

---

## 2026-11-21 · 疼痛持续化 / 止痛药过量 / 负重硬上限补漏 / 插板可取 / 机动兵特种配装 / AI 投掷物

**旧行为**
- `pain` 每次受击只给 10 秒，时间一到再重的伤也“无痛”；止痛药在生效期间被禁止再吃。
- 背包遮罩的 z-index 高于 HUD，医疗预检只写 HUD 日志；玩家在背包里点“输血/包扎”失败时看不到任何提示。
- 负重硬上限只拦“跨 Inventory 转移”：从世界容器（`c:loot`）、背包内部网格（`inner:`）、或直接拖到装备槽都能绕过，导致 1.35× 上限形同虚设。
- 纤维护甲的内嵌插板详情只在战局内渲染；大厅/仓库里看不到插板，也没有“取出”入口，插板等于被永久锁死。
- 战术机动人员与普通兵使用同一套基础配装，不会携带特殊弹药。
- AI 完全没有投掷物状态，也没有投掷物库存。

**新行为**
- **疼痛持续化**：只要伤口、急性玻纤或燃烧仍在，`EntityStatus.tick()` 每帧按伤势刷新 `pain`（强度 1~3，持续 20s 刷新），不再“到点自愈”；止痛药只压制惩罚，不删除疼痛。
- **止痛药副作用**：允许在药效内继续服用。150 秒窗口内累计 2 剂 → `nausea`，3 剂 → `sedation`，4 剂以上 → `overdose`，分别惩罚移动/操控/视野；兴奋剂药效结束后追加 `stim_crash`（药效反噬，独立 id，避免被技能系统的 `weakness` 清理逻辑覆盖）。
- **医疗提示**：新增 `GameWorld._hint()`，同时写 HUD 横幅与背包内 toast；包扎/夹板/输血/手术的“没有对应伤情”都会明确说明原因，输血提示会显示当前血容量。
- **负重硬上限补漏**：新增 `Inventory.isCarried()` / `_isCarryTarget()` / `wouldExceedCarryWeight()`；从 `c:loot`、`c:stash`、随身背包 `inner:`、以及直接装备/装插板都必须过承重检查。HUD 在超重时同时显示硬上限数值。
- **插板可取**：`vestFiber` 详情在所有场景显示内嵌插板；大厅取出时若随身容器关闭则退回仓库；旧存档在 `boot()` 时自动把 `equipped.vestPlate` 迁入 `fiber.subSlots.plate`。
- **战术机动人员特种配装**：`nipsel_mobile` 新增 `special` 档，72% 概率抽取双持特种武器组合（sg12 + smg45 / 单持），弹链与备用弹换成龙息弹或玻纤弹，护甲提升到 Lv4/4/4/5，并携带破片/闪光/震撼。
- **AI 投掷物状态机**：新增 `nade` 状态与 `_considerGrenade/_throwEnemyGrenade`。强 AI（elite/mobile/bank_guard/leader 等）按 `ai.grenade` 概率在 7~34m 内投掷，检查冷却、队友爆区安全与自身安全距离；投掷前有 0.7~1.2s 前摇与拉环声。投掷物是 `lootInv` 中的真实物品，扔一枚少一枚，尸体可搜；AI 搜刮时会补充最多 2 枚。闪光/震撼豁免投掷者本人。

**文件**
- `content.js`
- `game.js`
- `inventory.js`
- `bagUI.js`
- `docs/wiki/Changelog.md`
- `docs/wiki/Combat-And-Health.md`
- `docs/wiki/Code-Reference.md`
- `docs/wiki/Game-Design.md`
- `docs/wiki/Inventory-And-Ammo.md`
- `docs/wiki/Home.md`

**验证**
- 受伤后长时间不处理：疼痛图标持续存在；吃止痛药后惩罚消失但疼痛图标仍在；连续吃 4 次出现恶心/镇静/过量。
- 打开背包后在医疗详情里点输血/包扎：无伤情时背包顶部出现黄色提示。
- 从世界容器/尸体/背包内部网格拿重物：达到硬上限后被拒绝并提示；HUD 显示硬上限。
- 大厅仓库查看纤维护甲详情：能看到插板并可取出到仓库。
- 遇到战术机动人员：可能被龙息/玻纤弹命中；强 AI 会扔破片/闪光，扔完后尸体上仍能搜到剩余投掷物。

**兼容性**
- 旧存档：`vestPlate` 槽会在启动时自动迁移；`painkillerDoses` 为运行时字段，不写入存档。
- 无新增 npm 依赖；纯 ES Modules。

---

## 2026-11-21 · 大厅暂停键 / 键位重排 / 压感震撼·闪光 / 燃烧重调 / 人偶复位 / 靶场武器架 / 背包实时刷新 / 配件倍镜·激光 / 地面掉落

**旧行为**
- 启动脚本直接给菜单加 `.on`，没有走 `_showScreen`，导致大厅也显示暂停键。
- 移动端医疗轮盘与技能按钮重叠，右侧投掷/医疗入口与切枪/背包按钮挤在一起。
- 压感破片雷与破片雷功能重叠；压感只有破片一种。
- 燃烧曾经过强，后来又过弱：局部伤害低、长时间不掉血，缺少烧伤休克。
- 训练人偶复活只清 `effects`，受伤部位/焦痕/玻纤 VFX 仍可能残留。
- 训练场只能通过创造模式物品库拿枪，枪械体积大放不进背包。
- 背包内状态/负重/耐久文字只在重新打开时刷新；骨折效果会倒计时结束。
- 配件拖到枪上不会安装；倍镜没有 FOV 放大，激光指示器没有可见激光；机瞄 ADS 无缩放。
- 地面丢弃物在附近列表里可能被多个容器挤掉；无人机残骸投放不够明确。

**新行为**
- 大厅启动时显式隐藏 `#pause-btn`；只有 `_showScreen('game')` 才显示。
- 移动端重排：
  - 技能按钮移到右侧 `bottom:340px`（两枚），不再与医疗轮盘重叠；
  - 医疗轮盘移到左侧 `72px / bottom:246px`，投掷轮盘 20px，屏息 128px；
  - 右侧 HUD 投掷/医疗入口上移到 404px/436px，避开切枪与背包。
- 删除 `frag_impact`，新增 `stun_impact`（压感震撼）与 `flash_impact`（压感闪光）；闪光近距附带震撼。
- 燃烧重调：`lv × 22 J/s` 局部伤害、`lv × 4 ml/s` 失血；每 4 秒升温一级、4.5 秒向相邻部位扩散；大面积烧伤叠加 `burnShock`（最大血量 0.8%×等级/秒），约 30~60 秒循环崩溃死亡；骨折效果不再自然过期。
- 训练人偶复位时显式重置部位 HP/伤口/骨折、燃烧/玻纤/耳鸣等状态、AI 目标与 VFX。
- 训练场出生点旁新增“靶场武器架”，靠近交互后可直接选主/副武器替换，不依赖创造模式。
- 背包打开期间每 500ms 刷新负重、状态、部位与详情文字；骨折改为持续效果。
- 纤维护甲双耐久排版：百分比加半透明底、名称左移，避免重叠。
- 配件拖到武器本体/装备槽即可安装或替换；2 倍镜/4 倍镜真正缩放 FOV（机瞄 1.2x，2x/4x 对应 30°/15°），激光指示器显示红色激光线；ADS 基础散布从 0.2 调为 0.4，避免机瞄过于激光。
- 地面掉落物改为面前生成、附近列表优先展示尸体/地面物品并扩大到 8 条；无人机残骸标签改为“可搜刮”。

**文件**
- `game.js`
- `bagUI.js`
- `inventory.js`
- `content.js`
- `index.html`
- `locale.zh-CN.js`
- `docs/wiki/Changelog.md`

---

## 2026-11-21 · 震撼三维判定 / 闪光附带震撼 / 耳鸣听力 / 纤维+插板双耐久 / 医疗记录 / 投掷归类

**旧行为**
- 震撼弹/闪光弹只用水平 `x/z` 距离判定：扔到百米高空，只要水平投影在半径内就会被震到/闪到；墙体只对闪光有部分遮挡。
- 闪光弹只有失明/刺眼，没有震撼效果。
- 被爆炸/震撼命中没有耳鸣、听力下降的反馈，背景音效音量不变。
- 纤维护甲只显示一个耐久百分比，内嵌插板的耐久只能打开详情看。
- 使用医疗物品不会写入战斗记录，也没有统计。
- 战斗记录把 `nade_throw` 归进“技能”筛选组。

**新行为**
- `_applyStun` 与闪光判定改为**三维距离**（含高度）+ 墙体遮挡衰减；高空爆炸不再影响地面目标。
- 闪光弹在近距/高照度时附带震撼：眩晕 0.8~2s 量级，按距离衰减。
- 新增 `tinnitus` / `deafened` 状态：
  - 爆炸/破片按能量施加耳鸣，近距离爆炸额外短时耳聋；
  - `_playSFXAt` 按 `Status.getHearingMul()` 削弱外界声音（耳鸣 ~42%，耳聋 ~20%，震撼 ~70%）；
  - 耳鸣时播放 3.9k/6.1k 高频铃声，1.2s 内不重复叠加。
- 背包格与装备槽对纤维护甲显示两行耐久：下面纤维、上面 `🛡插板`；详情仍只显示百分比。
- 使用医疗物品会写入 `medical_use` 战斗记录，并在战斗报告摘要中统计“医疗使用”。
- 战斗记录筛选新增「投掷」组，`nade_throw` 不再归入技能；`medical_use` 归入「物品」。
- `FILTER_GROUPS.items` 增加 `medical_use`，`skills` 只保留 `skill_use`。

**文件**
- `game.js`
- `bagUI.js`
- `content.js`
- `combatlog.js`
- `docs/wiki/Changelog.md`
- `docs/wiki/Combat-And-Health.md`

---

## 2026-11-21 · 医疗轮盘 / 制式券配装页 / 货币显示

**旧行为**
- 医疗物品只能打开背包、找到物品、点详情再使用，战斗中操作链路过长。
- 只有一个“领取制式券”按钮，固定发放角色默认枪械/护甲/弹药，没有档位、随机与刷新。
- 进入战局时自动补发初始装备，玩家无法选择“什么都不带”。
- 菜单没有显示当前 cp（货币）。

**新行为**
- 新增医疗便携轮盘：
  - PC 按 `N`，移动端左侧新增绿色“医疗轮盘”按钮，HUD 右侧出现“🩹 医疗轮盘”入口。
  - 与投掷轮盘共用同一套径向 UI；列出胸挂/口袋/背包/安全箱中所有 `medical` 且带 `use` 的物品。
  - 选中后直接调用 `_useMedical(uid)`，走动作进程与取消逻辑，不需要打开背包。
- 新增“制式券 / 配装”页面（`#loadout-page`）：
  - 四个档位：轻装、标准、重装、特种；每档有独立武器池、护甲等级区间、背包/胸挂、弹药量、医疗/投掷物/配件数量与特殊装备。
  - 每次进入/刷新都会重新随机；高档位有概率双主武器（主 + 副槽两把长枪）和特殊装备。
  - 预览显示武器关键手感数值（口径、弹匣、rpm、射程、后坐、价值）与配装估值。
  - “领取并装备”会清空随身装备与胸挂/口袋/背包后写入新配装；“空装进入”只清空随身装备，保留仓库与安全箱，玩家可自己从仓库配装。
  - 数据来自 `content.loadoutTiers`，新增档位只改数据。
- 进入普通战局不再自动发放初始装备/投掷物；训练场仍自动补测试配装。
- 菜单顶部与配装页显示实时 `cp`；市场购买、背包出售、战局结算后都会刷新。
- `_stripInventoryForLoadout()` 不再清空安全箱，避免配装误删贵重品。

**文件**
- `game.js`
- `bagUI.js`
- `content.js`
- `index.html`
- `docs/wiki/Changelog.md`
- `docs/wiki/Game-Design.md`
---

## 2026-11-21 · AI 交战距离 / 程序化音效 / 插板嵌套 / 容器类型 / 投掷物碰撞

**旧行为**
- AI 进入 combat 后只按侵略性无脑贴近，进入射程也不一定停下开枪；远距离感知被固定 18~46m 卡死。
- 游戏几乎静默：只有少量合成音效，没有脚步/搜刮/远距离枪声，也没有距离衰减与左右声像。
- 蹲下仍可疾跑；AI 脚步声不进声纹。
- 背包只有一条 3px 耐久条，没有百分比；详情直接给出精确耐久数值。
- 插板可以单独穿在 `vestPlate` 槽，现实中不存在；替换插板时经常因为空间不足失败。
- 双击拿取会先弹出详情、再移走物品，面板闪烁且显示已不存在的物品。
- SR762 使用 7.62×39 中威力弹，与“狙击枪”定位不符。
- 破片/EMP 只影响玩家和敌人，无人机悬停在空中完全免疫爆炸。
- EMP 的“抗磁”等于免疫；无人机图传干扰是绑定在屏幕上的全屏特效，退出操控后仍可能残留。
- 所有容器共用同一个箱子模型，名字都叫“物资容器”，掉落表也是全局随机。
- 定时引信投掷物只判断地面，会直接穿过墙/箱子；落地/撞墙没有声音，AI 也不会躲手雷。
- AI 打无人机 75% 命中、每秒一枪，几秒就能把 70 耐久无人机打爆。

**新行为**
- AI 按武器有效射程与 `keepDistance` 保持交火距离：太远推进、太近后撤、进入射程站定/侧移射击；移动中射击散布增加。
- `_findTarget` 视野距离改为 `max(感知距离, 武器 range × 0.8)`（上限 140m），狙击手/精确射手能更早发现目标。
- 程序化 WebAudio 音效：手枪/步枪/狙击/霰弹枪声、走/跑/蹲脚步、搜刮、爆炸、换弹、切枪、命中、护甲跳弹、空仓、投掷物碰撞。
- `_playSFXAt` 按距离衰减音量并按相机朝向做左右声像；AI 通过 `emitSound` 听到脚步与更远的枪声。
- 蹲姿禁止疾跑；AudioContext 首次交互后自动 `resume`。
- 背包格左下角显示耐久百分比；详情只显示百分比，不显示精确耐久值。
- 插板并入纤维护甲的 `subSlots.plate`：
  - 不能单独穿插板；旧存档 `vestPlate` 槽自动迁移。
  - 拖插板到护甲即装入；被换下的旧插板优先放回新插板腾出的格子，空间不足则撤销替换。
  - 护甲详情可取出插板；搜刮尸体时可单独拿走内嵌插板；跨 Inventory 转移会一起迁移。
- 双击/双触改为 200ms 单击延迟 + 双击判定，快速拿取后关闭详情；搜刮详情新增“拿取”按钮。
- SR762 改为 7.62×54mmR 全威力弹（`762x54`，含 GF 变体）；新增 DMR-54、LMG-556、SMG-9、P-45、R-357 及 `.357` 弹。
- 新增 5 级头盔/面罩/纤维护甲、重型背囊/胸挂、止血带/止血粉/吗啡/肾上腺素/生理盐水、金条/钻石/军功章/笔记本/野战电台/银锭。
- 无人机现在受破片/爆炸伤害；EMP 对无人机按 `empResist` 折算耐久损失。
- “抗磁”统一改称“电磁加固”：只降低 EMP 损坏概率并非免疫；加固物品仍会掉耐久/留下 `empSurge`。
- EMP 警告拆分为“电子物品已损坏”与“强电磁干扰（加固设备被冲刷）”；`emp_silence` 显示名改为“强电磁干扰”。
- 无人机图传干扰改为仅在操控无人机时显示：雪花噪点 + 马赛克 + 扫描线；退出/坠毁/战局结束立即清空。
- 容器类型进 `content.containers`：物资箱/弹药箱/医疗箱/工具箱/保险柜/冷藏柜，各自有模型尺寸、颜色、显示名、物品件数与分类权重。
- 定时引信投掷物加入逐帧线段碰撞：撞墙/箱子按法线反弹，落地/撞墙发出 `nade_bounce` 声并写入声纹。
- AI 检测到 9.5m 内的爆炸投掷物会进入 flee 并向反方向跑，威胁消失后回到战斗。
- AI 打无人机命中率降为约 2%~30%（随距离/感知变化），伤害 4~9，射击间隔 0.95~2.05s，并放大脱靶曳光散布。
- `transferItem`/拆分/掉落现在保留 `damaged`、`empSurge`、`loaded.disabled`，损坏物品不会因为换背包“一秒修好”。

**文件**
- `game.js`
- `bagUI.js`
- `inventory.js`
- `content.js`
- `engine.js`
- `locale.zh-CN.js`
- `docs/wiki/Changelog.md`
- `docs/wiki/Inventory-And-Ammo.md`
- `docs/wiki/Combat-And-Health.md`
- `docs/wiki/Game-Design.md`

---

## 2026-11-21 · 倒地穿模 / 压感自爆 / 局部燃烧 / 闪光增强 / 独立保险 / 背包状态

**旧行为**
- 倒地相机下沉 0.8m，眼高又被压到 0.55m，镜头能看到地面以下。
- 压感投掷物仍走 `fuse` 倒计时，出手 0.02s 就在面前爆炸。
- 燃烧每帧随机挑一个部位、按 `42J/s` 结算，可能两秒内连续烧到头；HUD 是全身「燃烧」。
- 闪光衰减过快、阈值过高，几米外只剩强光刺眼甚至无效。
- 保险式投掷物长按攻击键自动拔销，瞄准时引信已经在烧。
- 背包只有部位标签，没有全身状态列表、等级、说明；燃烧等状态看不出部位。
- 龙息弹/玻纤弹命名过短，玻纤只有 5.56 一种口径。
- EMP 空爆或范围内没有电子物品时仍发全图警告。
- 死亡人偶被复位后继承上次状态；死亡还会生成搜刮箱，遮挡靶场。
- 详情页在换弹动作中仍可能重复触发装填/卸下。

**新行为**
- 倒地相机改为小幅下沉 0.12m，眼高 0.55m，镜头保持在地面以上。
- 压感式不再递减时间引信，只在撞墙/地面/人时引爆；8 秒未命中才自毁。
- 燃烧改为 `status.burningParts`：
  - Dragon’s Breath 只点燃命中部位；燃烧瓶从腿部开始。
  - 每部位 `level * 8 J/s`、`level * 1.6 ml/s`，不再随机烧头。
  - 每 4 秒才向相邻部位扩散 1 级；HUD、3D 火焰、背包面板都只显示实际着火部位。
- 闪光弹半径 20m、失明基准 7s；照度阈值 0.35，5m 内基本必盲，10m 左右才转为刺眼。
- 保险式新增独立「解除保险」按钮与 `J` 键；长按攻击键只瞄准，不会自动拔销。
- 背包角色预览新增全身状态面板：所有状态显示 `Lv`/剩余时间，点击展开描述；部位逐项显示生命%、骨折、伤口、燃烧等级。
- 龙息弹显示名改为“12 号龙息燃烧弹（Dragon’s Breath）”；新增 `9mm_gf / 762_gf / 45acp_gf / 12ga_gf`，5.56 的 `glassfiber` 显示为“5.56×45mm GF 玻纤弹”。
- EMP 只有实际干扰到目标/电子设备时才发警告。
- 训练人偶死亡不再生成搜刮箱；复位时清空状态/着火/伤口。
- 装填/卸下在换弹动作进行中被拒绝，避免一个动作完成两项变化。

**文件**
- `game.js`
- `bagUI.js`
- `content.js`
- `locale.zh-CN.js`
- `index.html`
- `docs/wiki/*`

---

## 2026-11-21 · 枪伤出血 / 护甲同步 / 详情丢弃 / 回放击杀者修复

**旧行为**
- 中枪瞬间失血系数只有 `0.08`，5.56 胸部约 211ml（4%），看起来像“先只造成伤口再慢慢流血”；持续流血 `24ml/s/级`，高级伤口也慢。
- 武器详情里的“取 1 / 全取 / 装 1 / 装满”在战局内仍可能瞬间改弹链。
- 所有枪械被标成 `electronics`，EMP 会把 AR-556 等机械枪也判损坏。
- 详情页没有战局内“丢弃到地面”按钮；旧丢弃逻辑在战局外直接 `destroyItem`。
- `player.armor` 只在出生时构建一次：脱甲后仍承伤、背包里的甲仍掉耐久、换甲仍消耗旧甲。
- 死亡结算读取 `player._lastDamageSource`，但旧代码只写了 `world._lastDamageSource`，导致死亡回放固定显示“未知”。
- 技能持续期间的斜向流动条纹一直划过屏幕。

**新行为**
- 即时失血改为 `energy * 0.18 * vascularity + woundLevel * 35`；5.56 胸部 1700J ≈507ml，命中瞬间就掉约 10%。
- 持续流血 `40ml/s/级`；4 级伤口约 160ml/s。纤维/燃烧附加失血仍保留。
- 战局内（含靶场）详情隐藏直接装卸按钮，只保留“设为首选”，按 R 走换弹动作；战局外仍可整理。
- 所有基础枪械改为机械/抗磁（`electronics:false, empShielded:true`）；EMP 只损坏耳机、硬盘等非抗磁电子物品。
- 详情新增“丢弃到地面”：支持装备槽、背包/胸挂，内部物品一并掉出，生成可搜刮地面物品。
- `_syncArmorFromInventory()` 在换甲/脱甲/背包关闭/负重刷新时重建 `player.armor`；背包里的甲不再承伤。
- `_damagePlayer` 同时写 `player._lastDamageSource`；死亡回放能显示真实敌人/破片来源；击杀者已死亡也能记录。
- 删除 `fx-skill-lines` DOM/CSS 与斜纹动画。

**文件**
- `game.js`
- `bagUI.js`
- `content.js`
- `inventory.js`
- `index.html`
- `docs/wiki/*`

**验证**
- 5.56 打胸：命中帧血液明显下降，随后持续流血；不做处理会较快死亡。
- 战局内详情没有“装/取”按钮；按 R 才有换弹动作。
- EMP 后 AR-556 仍可开火；耳机/硬盘显示[损坏]。
- 脱掉护甲后受击不再吃甲；换敌人甲后耐久扣在新甲上。
- 详情“丢弃到地面”后附近列表出现该物品，可再次搜刮。
- 被敌人击杀/被手雷炸死时，死亡回放显示对应来源，不再固定“未知”。

---

## 2026-11-21 · 生死同步 / 投掷与光场 / 负重与战利品 / 状态反馈

### 1. 伤害显示与生死判定

**旧行为**
- 击倒/击杀提示显示的是“最后一发”的伤害，却写着“累计造成”。
- 伤害数值/状态强度可能带多位小数。
- 死亡/击倒只在 `_damageEnemy/_damagePlayer` 的受击瞬间检查；流血、燃烧、玻纤、失血造成的血液归零不会触发死亡，人偶会“血量 0 还站着”。
- 倒地后仍可跳跃、翻背包，身体高度会被恢复为站立，出现“自己站起来”的假活人观感。
- 训练人偶死亡后没有统一状态，设置面板一应用又会复活，观感像“隔几秒自动恢复”。

**新行为**
- `_syncEntityLifecycle()` 每帧对玩家/所有敌人检查 `status.isDead()/isDowned()`，持续伤害也能正确触发击倒/死亡/倒地姿态。
- 敌人累计玩家造成的有效伤害 `_damageFromPlayer`；击倒/击杀提示与战斗记录的 `damageContributed` 使用累计值，并统一 `Math.round`。
- 死亡时把 `blood` 归零并刷新健康度，状态条在死亡帧恰好为 0；`getHealthText()` 先判死亡/击倒。
- 倒地玩家锁定为 0.9m 碰撞高度、禁止跳跃/疾跑/开背包，镜头降到低位；覆柔/主动复位才恢复站立。
- 只有“应用靶场设置/重开靶场”会复活人偶，正常战斗不会自动复活；死亡人偶保持倒地可见。
- 烧伤/流血中的实体每帧同步生死，不再依赖下一发子弹。

**文件**
- `game.js`
- `bagUI.js`
- `content.js`
- `locale.zh-CN.js`

**验证**
- 用龙息弹/玻纤弹打人偶，血液归零的同一帧显示死亡并倒地，不需要补一枪。
- 只靠流血把血液耗尽，玩家/敌人会死亡；HUD 血量条为 0。
- 倒地时按空格/B 无效；覆柔触发后恢复站立。

---

### 2. 投掷物：轮盘灵敏度、抛掷物理、压感/保险

**旧行为**
- 轮盘鼠标位移 1:1 推动，半径 140px，实际几乎转不动。
- 投掷固定 20m/s + 2.5m/s 上抛，稍远就要把视角抬到天上。
- 所有投掷物都是“选中→直接扔→落地引信”，没有压感式，也没有拔销后手里倒计时。
- 破片固定 3 片；爆炸伤害日志会继承当前武器，看起来像 5.56 打的。

**新行为**
- 新增 `input.wheelSensitivity`（默认 2.4，设置可调 0.8~4.0）与 `input.throwPower`（0.7~1.6）。
- 投掷改用蓄力：长按攻击键蓄力，速度 24→38m/s，上抛 3.0→4.8m/s，重力 14；预览轨迹同步。
- `nade.trigger` 区分 `timed`（保险式）与 `impact`（压感式）。保险式按住攻击键先拔销，引信在手里倒计时；松手投出，手里到点会自爆。压感式撞到墙/地面/人立即引爆。
- 新增 `frag_impact`、`molotov`；破片雷数据写 120 枚预制破片，实际按 8~12 枚抽样结算，每片独立伤害/失血。
- 爆炸/破片/燃烧伤害的日志使用 `source`（破片/爆炸冲击波/燃烧），不再冒充当前武器。

**文件**
- `content.js`
- `game.js`
- `locale.zh-CN.js`

**验证**
- 轮盘默认一拖就能选到扇区；设置滑到最低仍可用。
- 平视投掷能落到 25~40m；长按蓄力更远。
- 拿着已拔销手雷不扔，会在手中爆炸；压感雷撞墙即爆。
- 破片击杀提示不再显示 5.56。

---

### 3. 闪光/EMP 光场与强光失明

**旧行为**
- 闪光只按半径给范围内所有人生成 `blind`，没有距离/视线衰减，也没有真实光源。
- 玩家在半径内几乎必定全白失明；没有“很亮但不致盲”的中间状态，也不禁止开镜。
- EMP 只是眩晕 AI，没有电子物品损坏。

**新行为**
- 新增 `_spawnLightField()`：真实 `PointLight` + 扩散球，亮度随距离衰减。
- `_applyFlash()` 用距离平方衰减 + 墙体射线遮挡计算照度：
  - 照度 ≥0.55 才失明；
  - 0.10~0.55 进入 `dazzle`（强光刺眼），强制退出开镜并显示抬手遮眼遮罩。
- 玩家与 AI 共用该规则；背闪复用同一套光场/衰减逻辑，自身免疫。
- 新增 EMP 电磁场：`_applyEmpField()` 按距离衰减，范围内所有非抗磁电子物品损坏，`[损坏]` 名称、价值 ×0.12、电子枪械无法开火；EMP 同时损坏无人机并发出级别 0 警告“所有非抗磁电子物品已损坏”。
- 新增 `dazzle / emp_disrupted / emp_silence` 效果定义。

**文件**
- `game.js`
- `content.js`
- `index.html`
- `locale.zh-CN.js`

**验证**
- 闪光弹在墙后不生效；近处失明、远处只刺眼且不能开镜。
- EMP 后 AR/SMG/狙击无法开火，耳机失效，硬驱变成[损坏]；AK/P9 仍可用。

---

### 4. 技能与角色对齐

- 凯特 `Srdispte`：门槛 60%、启动消耗 20%、每秒 2%；被击中的滑步锁定攻击者开火时的原位置（使用真实弹道起点与高度，不再朝空气），滑步路径三条射线截断防穿模。
- 猫跃：消耗 5%、2 槽、10 秒回充；方向键决定跃迁方向，平滑滑越并防穿墙。
- 玲娜 `Hate`：门槛 60%、消耗 20%、每秒 3%；结束扣除 12% 当前血液并延长负面 6 秒。
- 压制：射击直接消耗备弹，无需换弹动作。
- 叶 `闪耀回归`：BYinC Lv7 / 520 耐久，按 40J/点估算约 20.8kJ 吸收上限，重量 18.4kg 并降低移速；稀有度 INC。
- 队长无人机：升空高度 10m；操控时恢复玩家模型，退出/失联再隐藏。
- 队长 `直觉与回忆`：标记攻击者及周围目标，闪回增加失血、视野惩罚、移速/据枪惩罚。
- 覆柔：触发后 5 秒减负抗性/移速加成，并短时压制。
- 耦合防护：L2/L3 热兵器吸收提升到 86%/80%，并新增对破片 42%/58%、对爆炸超压 22%/32% 的吸收；L1 仍为近战 100%。

**文件**
- `content.js`
- `game.js`
- `locale.zh-CN.js`

---

### 5. 负重、物品与战利品

- 所有护具/背包/胸挂补 `weight`；`bagUI` 详情无论物品类型都显示单件/合计重量。
- 新增 `valuables`（15 种：金链、腕表、债券、情报、硬盘等）与 `medical`（绷带、止痛药、夹板、血浆、手术包、兴奋剂）；容器战利品、市场、创造模式都能出现。
- 新增 `ap556` 钨芯穿甲弹、`12ga_slug` 独头弹。
- 物品详情补分类、电子属性/抗磁、损坏状态、武器操控/稳定/后坐/开镜散布。
- 背包条显示当前负重/上限与普通/负重/超重状态。

**文件**
- `content.js`
- `inventory.js`
- `bagUI.js`
- `game.js`
- `market.js`
- `locale.zh-CN.js`

---

### 6. 玻纤/燃烧表现与 AI

- 敌人身上新增玻纤碎片/火焰 3D 挂件；玩家屏幕新增玻纤/燃烧遮罩。
- 玩家可按 K 或点按钮「拔除玻纤 / 灭火」，分别耗时 4s / 3.2s；AI 也会在安全时进入 `remove` 状态处理。
- AI 受击方向改用真实弹道起点，不再随机转半圈；同阵营听到/看到队友死亡会警戒。
- 所有 AI 移动增加障碍规避：前方三条高度射线 + 卡住侧移，减少顶墙。
- 状态图标透明度按剩余时间占比衰减；新增“蹲伏/疾跑/开镜/屏息/左倾/右倾/投掷蓄力/无人机”战术状态条。
- 侧身增加相机 roll，按键是否生效可直接看到。

**文件**
- `game.js`
- `index.html`
- `content.js`

---

## 2026-11-20 · 弹链/弹药详情 + 靶场 UI + 伤害校准 + Wiki

### 1. 弹药与弹链

**旧行为**
- 武器详情只显示 `loaded.ammoType` 和 `qty`；混合弹链只显示一个弹种，数量是假的。
- 详情“装填/扣下”按容器顺序抓弹，无法指定弹种。
- 靶场无限子弹在 `_fireWeapon` / `_finishReload` 里用默认弹种覆盖整条弹链，玩家排好的特殊弹会消失。
- `reserve` 只统计默认弹种；有玻璃纤维弹但显示 0，导致无法换弹。
- 扣弹按弹种汇总后清空 queue，可能与实际剩余不一致。

**新行为**
- `inventory.js` 新增弹链 API：`normalizeLoaded / getLoadedGroups / isAmmoCompatible / listCompatibleAmmo / loadAmmoFromItem / unloadAmmo / countCompatibleAmmo / consumeCompatibleAmmo`。
- `loaded.queue` 是唯一真相源；`qty` 只做缓存；`loadedPreference` 记录首选弹种。
- `bagUI` 详情显示真实弹链分组（按顺序）、下一发、首选弹种；支持 `装 1 / 装满 / 取 1 / 全取 / 全部扣下`。
- 正常战局内改为“设为首选 + R 换弹”；靶场/仓库可直接整理弹链。
- 靶场无限弹药只补足队列，不覆盖已有顺序；优先补 `loadedPreference`。
- `reserve` 按兼容口径统计随身容器（不含仓库）。
- 旧存档 V1/V2 反序列化、`createItem`、`transferItem` 都调用 `normalizeLoaded` 修复弹链。

**文件**
- `inventory.js`
- `bagUI.js`
- `game.js`

**验证**
- 混合弹链显示顺序正确；取 1 不改变其余顺序。
- 5.56 武器装玻璃纤维弹后 `reserve` 非 0，换弹优先装它。
- 靶场射击后已排好的弹链顺序不被整体覆盖；特殊弹会按队列顺序逐发消耗，补弹从队尾加入。
- 背包满时扣弹整体回滚，不丢子弹。

---

### 2. 伤害/健康模型校准

**旧行为**
- 护具吸收硬编码等级表，与 `content.armor.red` 不一致。
- 头部壳+面罩双层叠加；腹部也吃插板。
- 未击穿统一 `remaining *= 0.25` 钝击。
- 护具耐久 `absorbed / 25`。
- 即时失血固定 `energy * 0.4`；低血容量 50% 才触发。
- 健康度只看组织，不看失血。

**新行为**
- 护具吸收以 `content.armor.red` 为单一来源。
- 分层钝击：插板 0.08、头盔壳 0.10、面罩 0.12、纤维 0.28；只有未击穿才乘。
- 头部只走一层；胸部先插板后纤维；腹部只走纤维。
- 耐久按 `absorbed / 40J` 消耗。
- 即时失血 = `energy * 0.08 * 部位血管密度 + 伤口等级 * 12`。
- 低血容量阈值 35%。
- `healthQuality = min(组织健康, 血液比例)`。
- `CombatSystem.applyArmor` 删除隐藏的全局 ×0.25。

**文件**
- `game.js`

**验证**
- Lv3 插板吃 5.56 不致命，护具耐久按 40J/点下降。
- 头部不再双重护具；腹部不吃插板。
- 受伤后 HUD 健康度随失血下降；35% 触发低血容量。

---

### 3. 靶场

**旧行为**
- 人偶移动只有布尔开关，且默认关闭。
- 人偶护甲只能选统一等级。
- 没有靠近人偶的详情面板。
- 没有创造物品库。

**新行为**
- 三档移动：静止 / 左右巡逻 / 随机游走，默认左右巡逻。
- 四个护具槽独立选择 content 中任意防具。
- 靠近 6.5m 显示详情：状态、健康度、血液、异常状态、护具等级/耐久。
- 创造模式物品库：所有武器/弹药/近战/投掷物/防具/背包/胸挂。
- 应用设置时扶正倒地人偶、重置伤口/血液/护甲。

**文件**
- `game.js`
- `index.html`

**验证**
- 切换移动模式，人偶按模式移动。
- 四槽护具分别选择不同装备，详情显示正确。
- 创造模式发放武器/护具进入背包。

---

### 4. HUD/键位

**旧行为**
- 开火模式按钮只有多模式枪才显示。
- 训练场攻击面板/详情面板在左侧，被防护/技能/移动端按钮覆盖。
- 移动端开火/换弹/开镜/跳/蹲位置拥挤。

**新行为**
- 所有枪显示开火模式；单模式只展示默认值。
- 训练场面板移到右侧竖列（小地图下方），隐藏训练场附近物品列表，提升 z-index。
- 移动端右侧主战斗区重排：开火/开镜/换弹/蹲/跳形成拇指扇区；切枪/背包上移。

**文件**
- `game.js`
- `index.html`

**验证**
- 单模式枪也能看到“半自动/全自动”等默认模式。
- 训练场面板不再被左侧按钮挡住。
- 移动端按钮不互相重叠、不开镜误触。

---

### 5. Wiki

- 新建 `docs/wiki/`：
  - `Home.md`
  - `Game-Design.md`
  - `Combat-And-Health.md`
  - `Inventory-And-Ammo.md`
  - `UI-Training-Replay.md`
  - `Code-Reference.md`
  - `Changelog.md`
  - `_Sidebar.md`

---

## 2026-11-15 · 死亡回放 / 径向轮盘 / 训练场地图保底

### 死亡回放
- 旧：回放带着玩家死亡时的 `fx-filter` 暗红蒙版、眼皮、技能滤镜；敌人致盲等状态看不到。
- 新：
  - `_resetScreenFx()` 统一清全屏效果。
  - 快照记录 `status.effects`；回放给实体加状态图标 + 身体发光。
  - 记录爆炸/闪光/技能光环事件，回放重放。
  - 无击杀者时 HUD 中性显示，不残留濒死面板。
  - `replay-hud` 隐藏 `fx-filter/fx-coupling/fx-skill/dmg-indicator`。
- 文件：`game.js`、`index.html`。

### 投掷轮盘
- 旧：纵向按钮列表，点空/闪屏。
- 新：中心圆 + 四/八向扇区；PC 保持 Pointer Lock；鼠标位移推动虚拟摇杆；触屏拖动/点击；中心取消。
- 文件：`game.js`。

### 训练场地图
- 旧：点击训练场报“地图不存在”。
- 新：
  - `startMatch('training')` 有内置 `mapSpec` 兜底。
  - 地图 JSON 加载失败使用内置靶场布局。
  - 相对路径按 `import.meta.url` 解析。
- 文件：`game.js`。

---

## 2026-11-15 之前 · v3.2.0 / v3.1.0

### v3.2.0 · Grid & Loot Edition
- 二维网格背包、嵌套背包 `innerGrid`、容器/尸体搜刮。
- `transferItem` 跨 Inventory。
- 重量/价值/掉落/市场。
- 训练场独立配置与攻击数据面板。

### v3.1.0
- 战斗重构：动能、护甲穿透、部位 HP、失血/状态。
- 武器三态、开火模式、换弹动作。
- HUD/技能/Profile/存档。
- AI 多阵营战术状态机。

---

## 已知问题 / 下一步

- [ ] 可拆卸弹匣物品尚未实现；当前弹链在武器 item 内。
- [ ] AI 换弹已同步补 `loaded.queue`，但 AI 仍使用独立的 `reserve` 数字，没有接 Inventory 兼容口径统计；后续可统一到 `normalizeLoaded`。
- [ ] `helmetEar` 目前不参与弹道护甲分层。
- [ ] 爆头是否“擦边即死”仍由 `head.hp<=0` 决定，没有独立的颅骨/脑组织分层。
- [ ] 旧存档中极旧的 `loaded` 结构仍需更多异常样本验证。
- [ ] Wiki 与代码需持续同步；改数值必须同时改 `Combat-And-Health` / `Game-Design`。
