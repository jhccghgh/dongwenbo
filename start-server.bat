@echo off
rem 24002120307 董文博：一键启动后端（在当前窗口运行，Ctrl+C 停止）
cd /d "%~dp0backend"
node server.js
pause
