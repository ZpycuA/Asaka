# Phase 0 实施记录 · 反馈三件套

> 日期：2026-12-05
> 范围：硬核预设、命中反馈、投掷物反馈、状态感官、武器栏性能、AI 交接文档
> 未做：实机运行、真机触控、音频听感、性能 profiling
>
> 自动化验证：`node --input-type=module --check`（game/hud/content/asakaSave）通过；
> `node --test tests/content.test.mjs` 4 pass / 0 fail（数据层）。

---

## 1. 改了什么

### 1.1 硬核预设（`src/content.js`、`src/locale/zh-CN.js`）

**旧行为**

```js
hud: { hpBar:false, cpBar:false, ammoCounter:false, taskList:true,
       statusIcons:false, warnings:false, warnNade:false, soundRadar:false }
visual: { damageNumbers:false, hitMarkers:false, minimap:false,
          enemyOutline:false, extractGuide:false, bossMarkers:false }
skills: { enabled:false }
```

**新行为**

```js
hud: { hpBar:false, cpBar:true, ammoCounter:false, taskList:true,
       statusIcons:true, warnings:true, warnNade:true, soundRadar:true }
visual: { damageNumbers:false, hitMarkers:true, minimap:false,
          enemyOutline:false, extractGuide:true, bossMarkers:false }
skills: { enabled:true }
```

- 关掉的是“读数”：血条、弹药数、伤害数字、小地图、敌人轮廓。
- 保留的是“判断依据”：状态、警告、投掷警告、声纹、命中标记、技能、耦合条。
- `profile.hardcore.desc` 同步改为：“没有血条与弹药数；靠状态、声音和伤口判断。战斗规则全仿真。”

**旧档迁移**（`src/game.js: _migrateHardcoreFeedback`）

- 只对旧硬核档（`statusIcons/warnNade/hitMarkers` 全 false）生效一次；
- 打开状态/警告/投掷警告/声纹/命中/技能/耦合条；
- 不恢复血条/弹药/小地图；
- 写入 `feedbackMigration: 1`，之后不再改。

### 1.2 命中反馈（`src/game.js`）

| 层 | 实现 |
|---|---|
| 血肉 | `_spawnBloodBurst()`：沿弹道方向喷 5–14 个血点，0.52s 淡出；枪械/近战命中敌人或玩家时触发 |
| 角色 | `_hitFlinch`：0.12–0.30s 后仰 + 侧倾；在敌人视觉更新里应用 |
| 听觉 | `hit_flesh / hit_fiber / hit_plate / hit_helmet` 四种合成音；按 `armorSnapshot.layer` 选择 |
| UI | 爆头改为金色菱形圈 + 金色 X，280ms；普通命中 200ms；不再用重叠双 X |

### 1.3 投掷物（`src/game.js`）

**警告**（`_updateNadeWarning`）

- 每种效果独立图标/颜色：破片 💥 橙、闪光 ⚡ 白、震撼 💫 蓝紫、EMP 📡 青、燃烧 🔥 橙、烟雾 🌫 灰、温压 🔥 橙红。
- 图标下方显示 `引信 · 距离 · 爆区半径`。
- 地面画出真实半径圆：玩家在圈内 = 实线；圈外 = 虚线。

**玩家投掷预览**（`_updateThrowPreview`）

- 落点圈使用 `nadeDef.radius`，不再是固定 0.85m。
- 玩家在爆区内 = 实线；爆区外 = 虚线。
- 弹道点颜色跟随投掷物类型。

**破片/高爆/温压遮挡**（`_explodeProjectile`）

- 从爆心到每个目标胶囊最近点做一次 `physics.raycast`；
- 墙越近，`cover` 越低：
  - 中心能量 `*= cover`；
  - 破片数量 `*= cover`；
  - 单枚破片能量 `*= (0.35 + 0.65 * cover)`。
- 墙后 1m 与空地 1m 的伤害差目标 ≥70%。

### 1.4 状态感官（`src/game.js`、`src/hud.js`、`index.html`）

- 流血：每 1.0–3.8s 一声 `blood_drip`；屏幕边缘血色 overlay（`#hazard-overlay.bleeding`），强度随流血等级。
- 骨折：走路时每 0.7s 一声 `step_limp` + 0.022 镜头顿挫。
- 疼痛/耳鸣：已有 `_updateEntityVoice` 和 `tinnitus` 音效，未改。

### 1.5 性能（`src/hud.js`）

- `_renderWeaponBar` 增加 `_weaponBarSig`：
  - 只有槽位、当前武器、投掷物、语言变化时才重建 `innerHTML` + 重绑 `pointerdown`；
  - 容器被清空时自动失效缓存。
- 不再每帧重建武器栏。

### 1.6 交接文档

- `AGENTS.md`：五条铁律、代码地图、Phase 0 目标、资源请求格式、交接格式。
- `PROMPT.md`：可直接粘贴给下一个 AI 的启动 Prompt。
- `docs/target/`：完整审计 + 路线图。

### 1.7 靶场人偶热修（用户反馈）

- **问题**：训练场假人被激光照到后开始跑/跳。
- **根因**：`AISystem.update` 的 dummy 分支排在 `_glintDodgeUntil` / `_knockdownUntil` 之后；反光/爆炸/击倒写入这些状态后，人偶先走了闪避/击退分支。默认移动模式又是 `patrol`，看起来像被激光“激活”。
- **修复**：
  - `AISystem.update` 第一行处理 `trainingDummy`：清掉闪避/击倒/后仰/蹲姿/目标/警戒，只走 `_trainingDummyMove`。
  - `_damageEnemy` 对 dummy 跳过击退、击倒、受击后仰、受击语音；仍掉血、仍显示命中。
  - `_laserSpotted` 与两处反光检测跳过 dummy。
  - 靶场默认 `dummyMoveMode = 'still'`，要巡逻/随机走需手动选。
- **测试**：`tests/training-dummy.test.mjs` 2 条，覆盖“不被状态带跑”和“静止模式回出生点”。

---

## 2. 怎么验证（手动）

### 2.1 硬核预设

1. 新档选“硬核”。
2. 进战局，故意被划伤/中弹。
3. 看屏幕下方状态条是否出现流血/疼痛；看屏幕边缘是否有血色。
4. 让敌人扔雷，看是否出现类型图标 + 距离 + 地面圈。
5. 确认血条/弹药数/小地图仍然不可见。

### 2.2 命中

1. 打敌人胸部：应有血点、后仰、肉体闷响。
2. 打头盔：应有金属叮声 + 头盔图标。
3. 打插板：应有陶瓷脆响 + 插板图标。
4. 爆头：金色菱形圈 + 金色 X，不再重叠双 X。
5. 打墙：火花，不应喷血。

### 2.3 投掷物

1. 长按投掷键：预览圈大小应随投掷物变化（破片 7.5m、闪光 20m、烟雾 8.5m）。
2. 站在落点圈内：实线；走出圈：虚线。
3. 墙后 1m 与空地 1m 各炸一枚破片雷：墙后伤害应明显更低。
4. 敌方扔雷：图标类型/颜色正确，地面圈与真实半径一致。

### 2.4 状态感官

1. 流血：听到滴血声、屏幕边缘血色。
2. 腿/臂骨折：走路听到跛脚声、镜头轻微顿挫。

### 2.5 性能

1. 连续点武器栏 20 次，20 次都响应。
2. 观察帧率，武器栏不应每秒重建 60 次 DOM。

---

## 3. 已知问题 / 未验证

- **未实机**：所有表现只经过语法检查，没有浏览器运行；音频听感、移动端触控、真实帧率都未验证。
- **血点没有贴花/液体**：目前是 Points 粒子；后续需要血迹贴花/液体材质。
- **命中音是合成音**：没有采样；后续需要 `hit_flesh.wav` 等资源。
- **破片遮挡是单射线**：只判断爆心到目标一条线；复杂掩体（多个缺口）会偏保守。
- **温压持续伤害仍只判距离/Y**：这轮只修了破片/高爆/温压的初始爆炸；持续场没有逐目标遮挡。
- **状态图标仍可能被自定义预设关闭**：迁移只处理旧硬核档；玩家自定义关闭仍尊重。
- **硬核档开了技能**：这是有意为之（AI 仍会用技能，玩家不该被单方面缴械）；如果要做“无技能硬核”，应做成独立预设。

---

## 4. 下一阶段需要的美术/音频资源

不是现在就要，但下一轮做“15 分钟工厂切片”时会需要。到时候我会按 `AGENTS.md` §5 的格式向你列清单。

提前列出方向，方便你找资源：

| 类型 | 用途 | 规格建议 |
|---|---|---|
| 血肉命中音效 | 命中反馈 | 3–5 个变体，44.1kHz/16bit，0.2–0.5s |
| 头盔/插板命中音效 | 护甲反馈 | 金属叮/陶瓷碎，3 个变体 |
| 滴血/跛脚音效 | 状态感官 | 2–3 个变体，可循环 |
| 血迹贴花 | 地面/墙面 | 512×512 PNG，透明 |
| 角色模型 | 凯特/玲娜/雪乃/黑奈契 | glTF 2.0，骨骼 ≤80，面数 ≤30k，含表情 morph |
| 第一人称手/枪动画 | 开火/换弹/拉栓/投掷 | glTF 或 FBX，30fps |
| 工厂场景资产 | 垂直切片 | 模块化墙体/门/管道，PBR 贴图 2K |
| 主城/战斗音乐 | 氛围 | 2 首，无缝循环，60–120s |

---

## 5. 下一轮建议

1. 先实机验证本轮的 5 项，修掉明显不对的地方。
2. 再做 `06-重构路线图.md` 阶段 0 的剩余项：
   - 状态图标/警告的布局与遮挡；
   - 近战/投掷的 ADS 禁用检查；
   - 训练场/移动端按钮复测。
3. 然后进入阶段 1：NF-17C 工厂垂直切片。

**不要在本轮验证前继续加新系统。**
