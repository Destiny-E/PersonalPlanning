#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
serve.py —— 本地开发 / 演示服务器（只用 Python 标准库，不用装任何包）

它做两件事：
  1) 把项目目录当静态网站跑在 http://127.0.0.1:8080
     （有 dist/ 就服务 dist/，没有就服务项目根目录，方便直接看 tests/）
  2) 提供 POST /api/chat 代理：替浏览器把请求转发给大模型，从而绕开浏览器的跨域限制。
     只在 127.0.0.1 上监听，别人访问不到；Key 由页面在请求里带过来，服务器不保存、不落盘。

用法：
    python serve.py          # 默认 8080
    python serve.py 8090     # 换端口
Windows 上也可以双击 run.bat（W1 会加）。
"""

import json
import os
import socket
import sys
import urllib.error
import urllib.parse
import urllib.request
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

# ---------- 让 DNS 优先返回 IPv4 ----------
# 背景：部分域名（如 open.bigmodel.cn）同时有 IPv6 记录，而本机 IPv6 不通时，
# Python 会先等 IPv6 连接超时（15 秒）再退回 IPv4，表现为"代理要 30 秒才返回"。
# 把 IPv4 结果排到前面即可，不改变正常行为。
_orig_getaddrinfo = socket.getaddrinfo


def _prefer_ipv4(host, port, family=0, type=0, proto=0, flags=0):
    infos = _orig_getaddrinfo(host, port, family, type, proto, flags)
    infos.sort(key=lambda i: 0 if i[0] == socket.AF_INET else 1)
    return infos


socket.getaddrinfo = _prefer_ipv4

# ---------- 基本配置 ----------
ARGS = [a for a in sys.argv[1:] if not a.startswith("--")]
LAN = "--lan" in sys.argv          # python serve.py --lan：允许手机通过局域网访问

PORT = int(ARGS[0]) if ARGS else 8080

# 默认只监听本机（最安全）；加 --lan 才监听所有网卡，手机才能连进来。
HOST = "0.0.0.0" if LAN else "127.0.0.1"


def lan_ip():
    """猜一个本机在局域网里的地址：连一下 8.8.8.8（不会真的发包），看系统选了哪张网卡。"""
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(("8.8.8.8", 80))
        return s.getsockname()[0]
    except OSError:
        return "127.0.0.1"
    finally:
        s.close()

# 允许代理转发的大模型域名白名单。
# 为什么要有白名单：代理对任何"本机网页"开放，如果没有白名单，
# 恶意网页就能借它访问你电脑上的其他本地服务（SSRF）。加白名单后只放行模型 API。
ALLOWED_HOSTS = {
    "api.deepseek.com",              # DeepSeek
    "dashscope.aliyuncs.com",        # 通义千问
    "open.bigmodel.cn",              # 智谱 GLM
    "ark.cn-beijing.volces.com",     # 豆包（火山方舟）
    "api.moonshot.cn",               # Kimi，备用
    "api.siliconflow.cn",            # 硅基流动，备用
}
ROOT_DIR = os.path.dirname(os.path.abspath(__file__))
DIST_DIR = os.path.join(ROOT_DIR, "dist")
DOC_ROOT = DIST_DIR if os.path.isdir(DIST_DIR) else ROOT_DIR

# 代理转发的超时与上限：30 秒够一次普通对话，流式输出后续再单独处理
UPSTREAM_TIMEOUT = 30
MAX_BODY_BYTES = 1024 * 1024  # 1 MB，防止误传大文件


class Handler(SimpleHTTPRequestHandler):
    """静态文件 + /api/chat 代理。"""

    # 把静态文件的根目录固定下来（SimpleHTTPRequestHandler 用 directory 参数）
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=DOC_ROOT, **kwargs)

    # ---------- 日志：只打印一行，方便看请求有没有进来 ----------
    def log_message(self, fmt, *args):
        sys.stdout.write("[serve] %s - %s\n" % (self.address_string(), fmt % args))

    # ---------- 静态资源：禁止缓存，改了代码刷新就能看到 ----------
    def end_headers(self):
        self.send_header("Cache-Control", "no-store, must-revalidate")
        # 只有 /api/* 允许跨域：这样双击打开的 file:// 页面（源是 null）
        # 也能调用本机代理，而普通静态页面不会被别的网站读走。
        if self.path.startswith("/api/"):
            self.send_header("Access-Control-Allow-Origin", "*")
            # Chrome 的"私有网络访问"要求：页面从其他源访问本机地址时，
            # 需要显式允许，否则会以 Failed to fetch 失败
            self.send_header("Access-Control-Allow-Private-Network", "true")
        super().end_headers()

    # ---------- POST 分发 ----------
    def do_POST(self):
        if self.path.split("?")[0] == "/api/chat":
            self.handle_proxy()
        else:
            self.send_json(404, {"error": "not found", "path": self.path})

    # ---------- 预检请求：同源时用不到，但先答上，省得以后接托管版踩坑 ----------
    def do_OPTIONS(self):
        # 注意：Access-Control-Allow-Origin 和 Allow-Private-Network 由 end_headers() 统一加，
        # 这里再写一次会出现重复响应头，浏览器会因此判定跨域失败。
        self.send_response(204)
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization")
        self.send_header("Access-Control-Allow-Methods", "POST, OPTIONS")
        self.end_headers()

    # ---------- 代理核心 ----------
    def handle_proxy(self):
        """
        请求体（JSON）：
          {
            "baseUrl": "https://api.deepseek.com",   // 必填，不带 /chat/completions
            "apiKey":  "sk-...",                     // 必填
            "payload": { ... },                      // 必填，原样转发给 /chat/completions
            "timeoutMs": 30000                       // 可选
          }
        返回：上游的状态码 + 上游原始响应体（浏览器拿到后按普通 JSON 处理）
        """
        try:
            length = int(self.headers.get("Content-Length") or 0)
        except ValueError:
            length = 0
        if length <= 0 or length > MAX_BODY_BYTES:
            return self.send_json(400, {"error": "请求体为空或过大"})

        raw = self.rfile.read(length)
        try:
            req = json.loads(raw.decode("utf-8"))
        except Exception as exc:
            return self.send_json(400, {"error": "请求体不是合法 JSON: %s" % exc})

        base_url = (req.get("baseUrl") or "").rstrip("/")
        api_key = req.get("apiKey") or ""
        payload = req.get("payload")
        timeout_ms = req.get("timeoutMs") or UPSTREAM_TIMEOUT * 1000

        if not base_url or not api_key or payload is None:
            return self.send_json(400, {"error": "缺少 baseUrl / apiKey / payload"})
        # 只允许 http(s)，避免被当成 file:// 读取本地文件
        if not (base_url.startswith("http://") or base_url.startswith("https://")):
            return self.send_json(400, {"error": "baseUrl 必须是 http(s) 地址"})

        # 白名单校验：只允许转发到已知的大模型域名
        upstream_host = (urllib.parse.urlsplit(base_url).hostname or "").lower()
        if upstream_host not in ALLOWED_HOSTS:
            return self.send_json(403, {
                "error": "这个域名不在代理白名单里：%s" % upstream_host,
                "hint": "需要新增服务商时，改 serve.py 顶部的 ALLOWED_HOSTS",
            })

        url = base_url + "/chat/completions"
        data = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        upstream_req = urllib.request.Request(
            url,
            data=data,
            method="POST",
            headers={
                "Content-Type": "application/json",
                "Authorization": "Bearer " + api_key,
                "Accept": "application/json",
            },
        )

        try:
            with urllib.request.urlopen(upstream_req, timeout=timeout_ms / 1000.0) as resp:
                body = resp.read()
                self.send_response(resp.status)
                self.send_header("Content-Type", resp.headers.get("Content-Type", "application/json"))
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)
        except urllib.error.HTTPError as exc:
            # 上游返回 4xx/5xx：原样透传状态码和错误体，方便页面显示"Key 无效/额度不足"
            body = exc.read() or b"{}"
            self.send_response(exc.code)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
        except Exception as exc:
            # 超时、DNS 失败、连接被拒等
            self.send_json(504, {"error": "转发失败: %s" % exc, "upstream": url})

    # ---------- 小工具 ----------
    def send_json(self, status, obj):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


def main():
    # Windows 控制台默认是 GBK，中文启动信息会变乱码，这里切到 UTF-8
    # line_buffering：输出被重定向到文件/管道时也能立刻看到启动地址
    try:
        sys.stdout.reconfigure(encoding="utf-8", line_buffering=True)
        sys.stderr.reconfigure(encoding="utf-8", line_buffering=True)
    except Exception:
        pass

    try:
        server = ThreadingHTTPServer((HOST, PORT), Handler)
    except OSError as exc:
        # 常见场景：上次的窗口没关，或者另一个程序占了 8080
        print("启动失败：%s:%d 端口被占用（%s）" % ("127.0.0.1", PORT, exc))
        print("可能已经开着一个服务窗口了，直接浏览器打开 http://%s:%d/ 看看；" % (HOST, PORT))
        print("如果不是，就先把占着这个端口的程序关掉再运行。")
        sys.exit(1)
    print("=" * 56)
    print(" 个人规划 Agent · 本地服务器")
    print(" 静态目录: %s" % DOC_ROOT)
    if LAN:
        ip = lan_ip()
        print(" 本机打开: http://127.0.0.1:%d/" % PORT)
        print(" 手机打开: http://%s:%d/   （同一个 WiFi 才有效）" % (ip, PORT))
        print(" 提示:     第一次运行 Windows 会弹防火墙窗口，要点「允许访问」。")
    else:
        print(" 打开:     http://%s:%d/" % (HOST, PORT))
    print(" 代理:     POST http://%s:%d/api/chat" % ("127.0.0.1", PORT))
    print(" 停止:     Ctrl + C")
    print("=" * 56)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n已停止。")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
