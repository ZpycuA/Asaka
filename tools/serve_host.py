#!/usr/bin/env python3
"""
Asaka 本地静态 HTTP 服务（Host 进程内）。

为什么不在 bash 里跑：
  - 本会话的 bash 在 Alpine guest 里，网络是 10.0.2.15 NAT，设备浏览器访问不到。
  - 这个脚本通过 Agent 的 `python` 工具在 Host 进程里执行，绑定 127.0.0.1，
    设备浏览器可以直接打开 http://127.0.0.1:8080/。

用法（在 Agent 的 python 工具里运行，不要在 bash 里跑）：
    python tools/serve_host.py
    python tools/serve_host.py --port 8080 --host 127.0.0.1
    python tools/serve_host.py --status
    python tools/serve_host.py --stop

注意：
  - 服务是一个 daemon thread；只要 DSH 应用进程还在，它就一直在。
  - DSH 应用重启后需要再运行一次。
  - 默认只绑定 127.0.0.1；要让局域网其他设备访问，用 --host 0.0.0.0。
"""

import argparse
import json
import os
import socket
import threading
import time
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

DEFAULT_ROOT = "/storage/Users/currentUser/dsh/Asaka"
ROOT = os.environ.get("ASAKA_ROOT", DEFAULT_ROOT)
INFO = os.path.join(ROOT, ".asaka-http.json")


class Server(ThreadingHTTPServer):
    allow_reuse_address = True
    daemon_threads = True

    def handle_error(self, request, client_address):
        # 浏览器/抓取器提前断开是常态，不要把 BrokenPipe 刷到日志里。
        import sys
        if sys.exc_info()[0] in (BrokenPipeError, ConnectionResetError):
            return
        super().handle_error(request, client_address)


class Handler(SimpleHTTPRequestHandler):
    # 开发服务器用 HTTP/1.0：每个请求独立连接，避免 keep-alive 半关闭导致的 BrokenPipe。
    protocol_version = "HTTP/1.0"
    extensions_map = dict(SimpleHTTPRequestHandler.extensions_map)
    extensions_map.update({
        ".js": "text/javascript; charset=utf-8",
        ".mjs": "text/javascript; charset=utf-8",
        ".json": "application/json; charset=utf-8",
        ".svg": "image/svg+xml",
        ".wasm": "application/wasm",
    })

    def end_headers(self):
        # 开发期不缓存：改完文件刷新就能看到。
        self.send_header("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0")
        self.send_header("Pragma", "no-cache")
        self.send_header("Expires", "0")
        self.send_header("Access-Control-Allow-Origin", "*")
        super().end_headers()

    def log_message(self, fmt, *args):
        # 不刷屏；需要排错时再打开。
        pass


def _servers():
    out = []
    for t in threading.enumerate():
        tgt = getattr(t, "_target", None)
        srv = getattr(tgt, "__self__", None) if tgt else None
        addr = getattr(srv, "server_address", None)
        if addr and isinstance(addr, tuple) and len(addr) >= 2:
            out.append((t.name, srv, addr))
    return out


def status():
    items = []
    for name, srv, addr in _servers():
        items.append({"thread": name, "host": addr[0], "port": addr[1]})
    print(json.dumps({"servers": items, "root": ROOT}, ensure_ascii=False, indent=2))
    return 0


def stop(port):
    stopped = 0
    for name, srv, addr in _servers():
        if port and addr[1] != port:
            continue
        try:
            srv.shutdown()
            srv.server_close()
            stopped += 1
            print("stopped", name, addr)
        except Exception as e:
            print("stop failed", name, addr, e)
    try:
        if os.path.exists(INFO):
            os.remove(INFO)
    except OSError:
        pass
    if not stopped:
        print("no matching server")
    return 0


def main():
    global ROOT, INFO
    ap = argparse.ArgumentParser()
    ap.add_argument("--host", default="127.0.0.1")
    ap.add_argument("--port", type=int, default=8080)
    ap.add_argument("--root", default=ROOT)
    ap.add_argument("--status", action="store_true")
    ap.add_argument("--stop", action="store_true")
    args, _unknown = ap.parse_known_args()
    ROOT = os.path.abspath(args.root)
    INFO = os.path.join(ROOT, ".asaka-http.json")

    if args.status:
        return status()
    if args.stop:
        return stop(args.port)

    for name, srv, addr in _servers():
        if addr[1] == args.port:
            print(json.dumps({
                "ok": True,
                "already": True,
                "url": "http://%s:%d/" % (addr[0], addr[1]),
                "root": ROOT,
                "thread": name,
            }, ensure_ascii=False, indent=2))
            return 0

    handler = partial(Handler, directory=ROOT)
    try:
        srv = Server((args.host, args.port), handler)
    except OSError as e:
        print(json.dumps({"ok": False, "error": str(e), "host": args.host, "port": args.port}, ensure_ascii=False))
        return 1

    srv.daemon_threads = True
    t = threading.Thread(target=srv.serve_forever, name="asaka-http-%d" % args.port, daemon=True)
    t.start()

    info = {
        "ok": True,
        "url": "http://%s:%d/" % (args.host, args.port),
        "root": ROOT,
        "startedAt": time.strftime("%Y-%m-%dT%H:%M:%S%z"),
        "thread": t.name,
    }
    try:
        with open(INFO, "w", encoding="utf-8") as f:
            json.dump(info, f, ensure_ascii=False, indent=2)
    except OSError:
        pass
    print(json.dumps(info, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
