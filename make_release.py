#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
make_release.py —— 生成"发给别人"的分发包

做三件事：
1. 重新构建 dist/index.html（保证发出去的是最新代码）
2. 复制成 release/personal-planner.html，并生成使用说明
3. 打成 zip，文件名和里面的文件都用 ASCII，避免 Windows 解压时中文乱码

用法：
    python make_release.py
产物：
    release/personal-planner.html
    release/HOW-TO-USE.txt
    release/personal-planner.zip
"""

import io
import shutil
import subprocess
import sys
import zipfile
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DIST = ROOT / "dist" / "index.html"
OUT_DIR = ROOT / "release"
APP_NAME = "personal-planner"

GUIDE = """个人规划 Agent · 使用说明
========================================

这是一个单文件网页应用：所有样式和脚本都在这一个 HTML 里，
不需要安装、不需要联网（除了 AI 功能），也不会上传你的记录。


一、怎么打开
----------------------------------------
1. 双击 personal-planner.html，用 Chrome 或 Edge 打开。
   （浏览器要求：Chrome / Edge 90 以上；IE 不行）
2. 第一次打开会带几条示例数据，用来让界面不空。
   在「设置 → 数据管理 → 清除示例数据」可以一键清掉，不影响你自己录的。

提示：建议把它放在一个固定的文件夹里，别每次从下载目录直接打开，
      否则容易找不到"同一个页面"，浏览器是按文件地址记数据的。


二、数据存在哪
----------------------------------------
记录存在浏览器自己的 localStorage 里，不在这个 HTML 文件里。
所以：

- 把 HTML 拷给别人，你的记录不会跟着过去；
- 清浏览器缓存、换浏览器、换电脑，记录都看不到；
- 换设备要用「设置 → 导出全部数据」得到 JSON，再在新设备「从备份导入」。

重要数据请定期点右上角「备份」导出一份。


三、AI 功能怎么开
----------------------------------------
九个模块不填 Key 也能用；只有 AI 需要你自己的 API Key。

1. 打开「设置 → AI 助手」；
2. 服务商选 DeepSeek，把 Key 粘进「API Key」；
3. 想下次不用重填就勾「记住」（会存在你本机的浏览器里）；
4. 点「测试连接」，显示"通了"就好了。

Key 只保存在你自己的浏览器里，不会发给任何人，也不会写进导出的备份。
如果不想留下痕迹：别勾「记住」，用完在设置里点清除本机 Key。


四、手机上怎么用
----------------------------------------
手机不能直接双击打开本地 HTML，这条文件只适合电脑。
想在手机上看，需要把页面放到一个网址上（静态托管），再用手机浏览器访问。
具体步骤见项目里的 docs/W4-部署与演示.md。


五、出问题了怎么办
----------------------------------------
- 打开是白屏：确认用的是 Chrome/Edge，且文件没有被杀毒软件隔离；
- AI 报"Key 不对"：Key 复制时多了空格，或额度用完了；
- AI 报"连不上/被拦住"：DeepSeek 一般可以直接连，换个网络再试；
  智谱、豆包不支持浏览器直连，需要本地代理（普通使用者可以不管这两个）；
- 数据没了：先别清缓存，用之前导出的 JSON 恢复。


生成时间：{today}
版本：{version}
"""


def build() -> None:
    print("[1/3] 构建 dist/index.html ...")
    r = subprocess.run([sys.executable, str(ROOT / "build.py")], cwd=str(ROOT))
    if r.returncode != 0:
        sys.exit("构建失败，已停止")
    if not DIST.exists():
        sys.exit("没有找到 dist/index.html")


def copy_app() -> Path:
    print("[2/3] 复制到 release/ ...")
    OUT_DIR.mkdir(exist_ok=True)
    target = OUT_DIR / (APP_NAME + ".html")
    shutil.copyfile(DIST, target)

    # 托管用：一个只有 index.html 的文件夹，直接拖到 Cloudflare Pages 就能上线
    deploy_dir = ROOT / "deploy"
    deploy_dir.mkdir(exist_ok=True)
    shutil.copyfile(DIST, deploy_dir / "index.html")

    version = "v1.0"
    guide = OUT_DIR / "HOW-TO-USE.txt"
    # 带 BOM 的 UTF-8：Windows 记事本打开中文不乱码
    guide.write_bytes(
        ("\ufeff" + GUIDE.format(today=date.today().isoformat(), version=version))
        .replace("\n", "\r\n")
        .encode("utf-8")
    )
    print("      %s  (%.1f KB)" % (target.name, target.stat().st_size / 1024))
    print("      %s" % guide.name)
    return target


def zip_release(html: Path) -> Path:
    print("[3/3] 打包 zip ...")
    zip_path = OUT_DIR / (APP_NAME + ".zip")
    with zipfile.ZipFile(zip_path, "w", zipfile.ZIP_DEFLATED) as z:
        z.write(html, arcname=html.name)
        z.write(OUT_DIR / "HOW-TO-USE.txt", arcname="HOW-TO-USE.txt")
    print("      %s  (%.1f KB)" % (zip_path.name, zip_path.stat().st_size / 1024))
    return zip_path


def main() -> None:
    # Windows 控制台默认 GBK，中文日志会变乱码
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except Exception:
        pass

    build()
    html = copy_app()
    z = zip_release(html)
    print("\n完成：%s" % z)
    print("把这个 zip 发给别人，解压后双击 %s 即可。" % html.name)


if __name__ == "__main__":
    main()
