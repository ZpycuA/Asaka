# Asaka 协作守则

更新于 2026-12-12。项目由 ZpycuA 主导，基于 Praze 的 Three.js + 原生 DOM 浏览器游戏。保持免构建，桌面和触屏都要能完成主流程。

## 先定位，再动手

1. 读本页与 [目标索引](docs/target/README.md) 顶部的最新交接。检查 `git status --short`，保留已有改动和未跟踪素材。旧审计中的行号、排期和完成状态需要对照现有代码。
2. 按需查阅 `docs/target/`。00 总体裁决，01 FPS，02 RPG，03 设定，04 Wiki，05 历史要求，06 路线图。08 起为分轮记录。改角色前查 [Praze](Praze.md) 的 Asaka 与角色条目。分支与原作冲突时记录差异，交由作者裁决。
3. 每次选一个能复现和验收的玩家行为，查找入口、状态来源、调用方与退出逻辑。修复要能说明旧行为和验证步骤。不要顺手覆盖其他人的改动。
4. 先打磨已有功能。外骨骼、无人机、Moments、音游和第五条个人线暂缓扩张。当前用户明确要求的改动按本次任务执行。

## 当前验收主线

主模式从 `startAsakaRaid('factory')` 进 `maps/factory_slice.json`。目标、门、镜头读 raid 数据，逻辑在 `src/asaka/raid.js`。保持 Straight 的 `maps/factory.json` 独立。

- 开场能跳过。cut 先断电，front 直接走正门触发警报，drain 走西侧排水闸。东侧卷帘门单独刷卡。
- 走到办公室、拿货运单、从南门撤离，回据点确认 `factory_done` 和 `asaka.factory_after`。检验死亡、重试、读档与回据点。
- 保留 Phase 0 的硬核警告、受伤感官、命中反馈、投掷提示和 HUD 缓存。减少界面后仍要有可感知的状态变化。

## 改动边界

| 范围 | 入口与约束 |
|---|---|
| 世界与进度 | `src/game.js` 先搜函数，避免新增大类。主进度收敛到 chapterId、stageId、flags、completed。检查 asakaSave、missions 的旧档兼容，避免新增并行进度。 |
| 城市与剧情 | `src/asaka/field.js` 同名室内只维护一套布局，过门不销毁世界。角色共用身份、模型与状态。镜头、走位、动作、表情、声乐写入剧情数据，禁止按章节在 game.js 摆位。 |
| 队友与物品 | `src/ai.js` 负责行为，`src/squad.js` 负责本地报点和分享。断网或关闭模型也要能用。外部生成内容保留警告。库存走 Inventory 和 parentOf，转移失败要守恒。物品归属与实际持有分开检查。 |
| 动作 | `src/action.js` 的 current 是传统独占动作，命名通道负责独立动作，被动效果另算。验证中断、重复输入、途中换装和销毁。 |
| 画面 | 角色在 engine，热像在 thermal，质量档在 quality。HUD 增量更新，禁止每帧重建 DOM。粒子用对象池。性能结论写明设备、档位和测量方法。 |
| 美术与文案 | `helpmeGPT/` 为作者提供的原图，保留水印和署名。新增外部资产先列用途、格式、面数或采样率、替代方案和缺失影响。临时模型明确标注，不编路径，不拿 emoji 充当成品。设计说明留在开发文档。 |

## 验证和交接

- 改动的 JS 逐个运行 `node --input-type=module --check < src/game.js`，替换相应路径。运行 `node --test tests/*.test.mjs`。受限环境可用 Node 22 的 `node --test --experimental-test-isolation=none tests/*.test.mjs`，报告实际选项。
- 浏览器预览按 [本地部署](docs/target/09-本地HTTP部署.md)。宿主 Python 启动 tools/serve_host.py，默认地址 http://127.0.0.1:8080/ 。不要在 NAT guest 的 bash 运行该脚本。检查 Three.js CDN 和素材响应。
- 周五保留可玩版本，超时缩减范围。更新 docs/wiki/Changelog.md 和 docs/target/ 最新交接，分列本轮做了什么、怎么验证、没做什么或没验什么、下一轮建议。区分测试通过、浏览器验证与真机验收。
