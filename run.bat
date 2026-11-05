@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"

rem Personal Planner - start local server at http://127.0.0.1:8080
rem This file is kept ASCII-only on purpose: cmd.exe mis-parses UTF-8 Chinese
rem in .bat files and would print "is not recognized as a command".

where python >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Python not found. Install Python 3.9+ and tick "Add to PATH".
  pause
  exit /b 1
)

echo Starting Personal Planner at http://127.0.0.1:8080 ...
echo Keep this window open. Close it to stop the server.
echo.
start "" http://127.0.0.1:8080
python serve.py
echo.
echo Server stopped.
pause
