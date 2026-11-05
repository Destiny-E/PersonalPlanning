#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
build.py —— 把 src/ 里的多文件项目打包成一个独立的 HTML

为什么需要它：
    开发时把代码拆成很多文件更好读，但交付时希望"双击一个文件就能用、发给同学也不会缺文件"。
    这个脚本做三件事：
      1. 把 <link rel="stylesheet" href="..."> 换成内联 <style>
      2. 把 <script src="..."></script> 换成内联 <script>
      3. 检查产物里有没有不小心打进去的 API Key

用法：
    python build.py
产物：
    dist/index.html
"""

import re
import sys
import time
from pathlib import Path

# Windows 控制台默认是 GBK，这里统一切到 UTF-8，避免中文变成乱码
try:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
except Exception:
    pass

ROOT = Path(__file__).resolve().parent
SRC = ROOT / "src"
DIST = ROOT / "dist"
ENTRY = SRC / "index.html"
OUT = DIST / "index.html"

# 这些字样不该出现在前端产物里（真 Key 只应存在于用户自己的浏览器或 .env）
SECRET_PATTERNS = [
    (re.compile(r"sk-[A-Za-z0-9]{16,}"), "疑似真实 API Key（sk- 开头）"),
    (re.compile(r"api[_-]?key\s*[:=]\s*['\"][A-Za-z0-9]{16,}"), "疑似硬编码的 api_key"),
]


def read_text(path: Path) -> str:
    return path.read_text(encoding="utf-8")


def indent_report(name: str, size: int) -> str:
    return f"  {name:<28} {size / 1024:6.1f} KB"


def build() -> int:
    if not ENTRY.exists():
        print(f"[错误] 找不到入口文件：{ENTRY}")
        return 1

    html = read_text(ENTRY)
    parts = []

    # ---------- 1. 内联样式 ----------
    css_pattern = re.compile(r'<link\s+rel="stylesheet"\s+href="([^"]+)"\s*/?>')

    def repl_css(m: re.Match) -> str:
        rel = m.group(1)
        path = (SRC / rel).resolve()
        if not path.exists():
            raise FileNotFoundError(f"样式文件不存在：{path}")
        content = read_text(path)
        parts.append(indent_report(rel, len(content.encode("utf-8"))))
        # 用注释标出这段来自哪个文件，方便交付后对照阅读
        return f"<style>\n/* ==== {rel} ==== */\n{content}\n</style>"

    html = css_pattern.sub(repl_css, html)

    # ---------- 2. 内联脚本 ----------
    js_pattern = re.compile(r'<script\s+src="([^"]+)"\s*>\s*</script>')

    def repl_js(m: re.Match) -> str:
        rel = m.group(1)
        path = (SRC / rel).resolve()
        if not path.exists():
            raise FileNotFoundError(f"脚本文件不存在：{path}")
        content = read_text(path)
        if "</script" in content.lower():
            # 极少数情况：代码里出现了 </script> 字面量，会提前结束标签
            content = content.replace("</script", "<\\/script")
        parts.append(indent_report(rel, len(content.encode("utf-8"))))
        return f"<script>\n/* ==== {rel} ==== */\n{content}\n</script>"

    html = js_pattern.sub(repl_js, html)

    # ---------- 3. 加上构建标记 ----------
    stamp = time.strftime("%Y-%m-%d %H:%M:%S")
    html = html.replace(
        "<head>",
        f"<head>\n<!-- 由 build.py 于 {stamp} 生成：单文件版本，源码见 src/ -->",
        1,
    )

    # ---------- 4. 安全检查 ----------
    problems = []
    for pattern, label in SECRET_PATTERNS:
        for hit in pattern.finditer(html):
            problems.append(f"{label}：{hit.group(0)[:12]}…")
    if problems:
        print("[错误] 产物里发现疑似密钥，已中止：")
        for p in problems:
            print("   -", p)
        return 2

    # ---------- 5. 写文件 ----------
    DIST.mkdir(exist_ok=True)
    OUT.write_text(html, encoding="utf-8", newline="\n")

    total = len(html.encode("utf-8"))
    print("打包完成：")
    for line in parts:
        print(line)
    print(f"  {'合计':<28} {total / 1024:6.1f} KB")
    print(f"  产物：{OUT}")
    if total > 500 * 1024:
        print("  [提醒] 单文件已超过 500 KB，注意首屏加载时间（设计文档 §11 R6）")
    return 0


if __name__ == "__main__":
    try:
        sys.exit(build())
    except Exception as exc:  # 让错误信息一眼能看懂
        print(f"[错误] {exc}")
        sys.exit(1)
