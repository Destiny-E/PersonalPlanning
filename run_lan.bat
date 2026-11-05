@echo off
chcp 65001 >nul
cd /d %~dp0

rem LAN mode: your phone can open this page on the same WiFi.
rem Read the printed  phone: http://192.168.x.x:8080/  line.

where python >nul 2>nul
if errorlevel 1 (
  echo Python not found. Install Python 3 first from python.org
  echo Remember to tick: Add python.exe to PATH
  pause
  exit /b 1
)

echo Starting server in LAN mode...
echo Keep this window open while you use the page on your phone.
echo.
python serve.py 8080 --lan
pause
