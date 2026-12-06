# 本地 HTTP 部署

> 当前地址：**http://127.0.0.1:8080/**
> 服务脚本：`tools/serve_host.py`
> 启动方式：Agent 的 `python` 工具（**不要在 bash 里跑**）

---

## 1. 为什么不在 bash 里跑

本会话的 `bash` 在 Alpine guest 里，网络是 `10.0.2.15/24`（QEMU NAT）。
在 guest 里起 `python3 -m http.server`，设备浏览器访问不到。

`tools/serve_host.py` 通过 Agent 的 `python` 工具在 **Host 进程**里执行，
绑定 `127.0.0.1:8080`，所以设备浏览器可以直接打开。

---

## 2. 启动 / 查看 / 停止

在 Agent 的 `python` 工具里运行（不是 bash）：

```text
# 启动（默认 127.0.0.1:8080）
tools/serve_host.py

# 换端口
tools/serve_host.py --port 8081

# 查看当前在跑的服务
tools/serve_host.py --status

# 停止 8080
tools/serve_host.py --stop
```

脚本会写 `/.asaka-http.json`，里面是当前 URL、根目录、启动时间、线程名。

---

## 3. 持久性

- 服务是一个 **daemon thread**；只要 DSH 应用进程还在，它就一直在。
- DSH 应用重启后，线程会消失；让 AI 再运行一次 `tools/serve_host.py` 即可。
- 关闭页面/刷新浏览器不会停服务。
- 端口被占用时，脚本会返回 `Address in use`；换 `--port 8081`。

---

## 4. 局域网访问（可选）

默认只绑定 `127.0.0.1`，只有本机浏览器能访问。

要让同一 Wi-Fi 下的手机/电脑访问：

```text
tools/serve_host.py --host 0.0.0.0 --port 8080
```

然后访问 `http://<设备局域网 IP>:8080/`。
设备 IP 在系统设置 → WLAN 里看；不要用 `10.0.2.15`（那是 guest NAT 地址）。

> 这是无鉴权的静态文件服务器。只在可信局域网使用；不要直接暴露到公网。

---

## 5. 排错

| 现象 | 原因 | 处理 |
|---|---|---|
| 打开 `127.0.0.1:8080` 无响应 | 服务没起，或 DSH 重启过 | 重新运行 `tools/serve_host.py` |
| `Address in use` | 8080 被占用 | `--port 8081` |
| 页面 401 | 开成了 DSH GUI 的 3120 | 用 8080 |
| 页面空白/一直“初始化引擎” | Three.js 从 unpkg CDN 加载，设备没网 | 联网；或后续把 Three.js vendor 到本地 |
| 改了文件没生效 | 浏览器缓存 | 服务已发 `Cache-Control: no-store`；强制刷新 |
| 控制台 `Failed to resolve module specifier "three"` | 直接 `file://` 打开 | 必须走 HTTP，`importmap` 才生效 |

---

## 6. 后续可选：完全离线

现在 `index.html` 的 importmap 指向：

```json
"three": "https://unpkg.com/three@0.160.0/build/three.module.js",
"three/addons/": "https://unpkg.com/three@0.160.0/examples/jsm/"
```

如果要做完全离线部署，需要把 `three.module.js` 和 `GLTFLoader.js`（及其依赖）下载到 `vendor/`，再改 importmap。
这属于下一阶段“本地化依赖”任务，不是本轮 HTTP 部署的必需项。
