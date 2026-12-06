# AGENTS.md · Asaka 项目交接与工作守则

> 给所有接手这个项目的 AI / 协作者。**先读这份，再读 `docs/target/README.md`。**
> 最后更新：2026-12-05
> 当前阶段：**Phase 1「NF-17C 垂直切片」**——Phase 0 的反馈/预设/性能已落地，正在做可玩的 15 分钟工厂切片。

---

## 0. 一句话

这是一个 **Three.js + 原生 DOM、无构建、移动端同权** 的浏览器游戏原型。
目标不是“功能更多”，是“**一个 15 分钟的垂直切片达到 3A 方向**”。

先读：

1. `docs/target/README.md`（索引 + 用户原话对照）
2. `docs/target/00-总裁决.md`（总体判决）
3. 与你任务相关的那一本审计（`01` FPS / `02` RPG / `03` 文案 / `04` Wiki）
4. `docs/target/05-historyPromptList对照表.md`（历史要求状态）
5. `docs/target/06-重构路线图.md`（当前排期）

---

## 1. 五条铁律

1. **不加新系统。** 外骨骼、无人机、Moments、音游、第五条个人线已冻结。先把现有的做到能看/能听/能玩。
2. **不用注释当修复。** 每条“★ 修复”必须配可复现步骤或测试；注释描述的行为必须和代码一致。项目里已有 600+ 处 ★ 注释，很多已经和代码矛盾。
3. **不用“关 UI”冒充“仿真”。** 仿真 = 规则一致 + 感官反馈；不是“信息少”。硬核预设可以关血条/弹药，但状态、警告、命中必须有替代反馈。
4. **不在玩家 UI 里写设计说明。** “技能经验来自战局结算”“默契来自音游”这类话属于 `docs/dev/`，不属于角色面板。
5. **不伪造“完成”。** 没实机验证就写“需实机”；没测试就写“未测试”。不要用“已修复”代替证据。

---

## 2. 当前必须守住的架构方向

- **单一进度真相源**：`chapterId / stageId / flags / completed`；不要再往 `flow.stage`、`missions.current`、`node` 里各写一套。
- **单一室内布局**：`INTERIORS` 与 `CITY_ROOMS` 现在有两套同名地点，必须收敛成一套。
- **同名角色同一实体**：雪乃/黑奈契在剧情、据点、战斗中必须是同一个模型、同一套数值；不能再出现“90HP 平民版雪乃”。
- **剧情数据驱动**：`camera / blocking / animation / expression / voice / music` 进剧情数据，禁止在 `game.js` 里按 `chapterId` 硬编码摆位。
- **性能**：禁止每帧 `innerHTML`；HUD 用缓存/增量；粒子用对象池；室内外不 `world.destroy()`。

---

## 3. 代码地图（先看这些）

| 文件 | 职责 | 注意 |
|---|---|---|
| `src/game.js` | 24k 行单体：EntityStatus / Combat / GameWorld / GameApp / HUD 辅助 / 存档 / 剧情 / UI | 改之前先搜函数名；不要在这里加新大类 |
| `src/ai.js` | 敌我 AI、跟随、Boss、Moments | `_updateFieldCompanion`、`_updateAlly`、`_allyUseSkills` |
| `src/asaka/field.js` | 城市、室内、演员、站点 | `INTERIORS` / `CITY_ROOMS` 两套布局是已知债 |
| `src/story.js` | 剧情播放器（机制层） | 不支持镜头/走位/表情；`_stageStoryCast` 在 game.js |
| `src/story/asaka.prologue.js` | 17 章剧本、384 节点 | 设定冲突见 `03-文案与设定审计.md` |
| `src/asakaSave.js` | 主模式存档 | 仍是 `localStorage`；九套进度字段 |
| `src/missions.js` | 主线任务 | 多主线并行；`reconcileCurrent` 按时间戳抢 |
| `src/asaka/raid.js` | NF-17C 切片导演：目标阶段、门、过场、撤离锁定 | 只服务 `factory_slice`；没有 raid 配置就不启动 |
| `maps/factory_slice.json` | 切片地图 + `raid` 元数据（目标/门/过场镜头） | 不要用 `factory.json` 改切片；Straight 仍用原图 |
| `src/hud.js` | HUD | `_renderWeaponBar` 已改缓存；技能栏仍是每帧写文本 |
| `src/content.js` | 数据表：武器/弹药/护甲/敌人/投掷物/预设 | 改数值先看 `docs/dev/`（待建） |
| `index.html` | 1,033 行内联 CSS + HUD DOM | 样式和 DOM id 都在这里 |
| `tools/serve_host.py` | 本地 HTTP（Host Python 线程） | 不要在 bash 里跑；bash 在 NAT guest |

验证语法：

```bash
node --input-type=module --check < src/game.js
# 或临时复制成 .mjs 再 node --check
node --test tests/*.test.mjs
```

浏览器验证：起一个静态服务器（`python3 -m http.server`），打开 `index.html`；Three.js 从 unpkg CDN 加载，必须联网。

> **本会话的实际预览地址：`http://127.0.0.1:8080/`**
> 启动方式：Agent 的 `python` 工具运行 `tools/serve_host.py`（不要在 bash 里跑；bash 在 NAT guest 里，设备浏览器访问不到）。
> 查看/停止：`tools/serve_host.py --status` / `--stop`。详见 `docs/target/09-本地HTTP部署.md`。

---

## 4. 阶段目标

### Phase 0（已完成，保留作回归清单）

1. **硬核预设重做**：`content.js` 的 `hardcore` 从“全关”改成“低 UI + 强反馈”；旧存档做一次迁移。
2. **命中反馈**：血点/敌人受击反应/四类命中音/爆头独立标记。
3. **投掷物**：类型图标/真实半径实线虚线/引信/破片遮挡。
4. **性能**：`_renderWeaponBar` 缓存。
5. **状态感官**：滴血、跛脚、呼吸、耳鸣。

### Phase 1（当前）

目标：**15 分钟 NF-17C 工厂切片**，从进门、断电/破门、Boss、取货运单到撤离。

- `maps/factory_slice.json`：只服务主模式剧情 raid 的工厂图；`raid` 段是目标/门/过场镜头的数据源。
- `src/asaka/raid.js`：`RaidDirector` 管阶段、目标 HUD、交互、门体、撤离锁定、开场 3 镜头。
- 入口：`startAsakaRaid('factory')` → `factory_slice`；成功写 `factory_done` 并接 `asaka.factory_after`。
- 三条路线来自 `factory_route` 旗标：
  - `cut`：先断电，再破门（无警报）；
  - `front`：直接破门（触发警报增援）；
  - `drain`：东侧缺口进入，不破门。
- 验收：能从出击一路走到“货运单到手 → 南门撤离 → 回据点触发画册”；开场过场可跳过；目标 HUD 不挡核心 UI。

不要改 `maps/factory.json` 来服务切片；Straight 仍用原图。

---

## 5. 需要美术/音频资源时

**不要继续用几何体假装资产，也不要偷偷用 emoji 当最终方案。**

当你判断某个任务需要外部资源时，先向用户明确列出：

- 需要什么（角色模型/武器模型/动画/贴图/音效/音乐/配音/图标）；
- 规格（glTF 2.0、骨骼数量、面数、贴图尺寸、音频格式/时长/采样率）；
- 用途（哪个场景/系统）；
- 可接受的临时替代（占位/免费素材/程序化）；
- 如果没有它，任务能完成到什么程度。

用户会通过其他 AI / 素材站 / 外包解决。**不要自己编造资源路径，也不要把占位资源说成最终品质。**

---

## 6. 工作流

1. 一次只做一个可验收目标（不是“优化 AI”，是“队友能在工厂破门并救一次人”）。
2. 先读相关代码，再改；改完跑语法检查。
3. 每项必须给出：改了什么、为什么、怎么验、还有什么没验。
4. 不合并“顺便改”的代码。
5. 每周五必须有一个可玩版本；做不完砍范围，不延期。
6. 更新 `docs/changelog/`（待建）或 `docs/wiki/Changelog.md`，写清“旧行为/新行为/验证”。

---

## 7. 不要做（高频踩坑）

- ❌ 在 `hardcore` 里把 `statusIcons / warnings / warnNade` 全关，然后说“仿真”。
- ❌ 用 `if (chapterId === 'asaka.bank')` 摆演员。
- ❌ 用 90HP 平民实体冒充雪乃/黑奈契。
- ❌ 在 `home.js` 角色面板里解释“默契来自音游”。
- ❌ 用 `world.destroy()` + `startMatch()` 实现“进门”。
- ❌ 用 `innerHTML` 每帧重建武器栏/技能栏。
- ❌ 在 `game.js` 里再加 1000 行新系统。
- ❌ 把“代码在”说成“功能好”。

---

## 8. 交接格式

每次交接，在 `docs/target/` 或 PR 描述里写：

```
## 本轮做了什么
- ...

## 怎么验证
- ...

## 没做什么/没验什么
- ...

## 下一轮建议
- ...
```

**下一轮 AI 先读这份 + `docs/target/README.md`，不要从 `game.js` 第一行开始读。**
