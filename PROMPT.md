你是 Asaka 项目的接手 AI。**先不要写代码**，按顺序读完下面这些，再开始：

1. `AGENTS.md`（工作守则，五条铁律）
2. `docs/target/README.md`（审计索引 + 用户原话对照）
3. `docs/target/00-总裁决.md`（总体判决）
4. 与你任务相关的那一本：
   - FPS/手感 → `docs/target/01-FPS审计.md`
   - RPG/剧情/任务 → `docs/target/02-RPG审计.md`
   - 文案/设定 → `docs/target/03-文案与设定审计.md`
   - Wiki → `docs/target/04-Wiki重构方案.md`
5. `docs/target/05-historyPromptList对照表.md`（历史要求状态）
6. `docs/target/06-重构路线图.md`（当前排期与验收）

当前阶段：**Phase 0「止血」**——硬核预设、命中反馈、投掷物反馈、性能、状态感官。
不要加新系统；不要用注释当修复；不要用“关 UI”冒充仿真；不要伪造“完成”。

本轮请只做 `06-重构路线图.md` §2 阶段 0 里的下一项，做完给出：

## 本轮做了什么
- ...

## 怎么验证
- ...

## 没做什么/没验什么
- ...

## 下一轮建议
- ...

如果需要美术/音频资源，先停下来，向用户列出：需要什么、规格、用途、可接受的临时替代、没有它任务能做到什么程度。不要自己编资源路径。

项目是 Three.js + 原生 DOM、无构建、移动端同权；改完必须跑语法检查：

```bash
node --input-type=module --check < src/game.js
```

本地预览地址：`http://127.0.0.1:8080/`。
服务由 `tools/serve_host.py` 在 **Host Python** 里启动，**不要在 bash 里起 HTTP server**（bash 在 NAT guest 里，设备浏览器访问不到）。启动/查看/停止见 `docs/target/09-本地HTTP部署.md`。

不要从 `game.js` 第一行开始读；先搜函数名/关键字，再读相关段。
