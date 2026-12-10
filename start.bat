@echo off
chcp 65001 >nul
title 地球Online 房间服务器
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo   [!] 没有检测到 Node.js
  echo       请先安装 Node.js 18 或更新版本：https://nodejs.org/
  echo.
  pause
  exit /b 1
)

echo.
echo   正在启动地球Online 房间服务器...
echo   关闭这个窗口 = 停止服务器
echo.
node server.cjs
pause
