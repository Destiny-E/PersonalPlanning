@echo off
rem ============================================================
rem  run.bat —— 双击启动"形态②"：本地服务器 127.0.0.1:8080
rem  作用：让浏览器以 http:// 而不是 file:// 打开应用，
rem        规避 file:// 下的一批限制，也方便手机在同一局域网访问
rem  注意：这里的 8080 端口是固定的，换端口等于换了一个数据库
rem ============================================================
chcp 65001 >nul
cd /d "%~dp0"

where python >nul 2>nul
if errorlevel 1 (
  echo 没有找到 python，请先安装 Python 3.9 以上版本并勾选 "Add to PATH"
  pause
  exit /b 1
)

echo 正在启动本地服务 http://127.0.0.1:8080 ...
start "" http://127.0.0.1:8080
python serve.py
pause
