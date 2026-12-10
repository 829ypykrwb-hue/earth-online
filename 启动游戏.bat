@echo off
chcp 65001 >nul
title 地球Online · 房间服务器
cd /d "%~dp0"
color 0B

echo.
echo   ╔══════════════════════════════════════════╗
echo   ║        地 球 Online · 房间服务器          ║
echo   ╚══════════════════════════════════════════╝
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo   [!] 没有检测到 Node.js
  echo.
  echo       请先安装一次 Node.js 18 或更新版本：
  echo       https://nodejs.org/zh-cn
  echo.
  echo       装完再双击本文件就行，以后都不用管了。
  echo.
  pause
  exit /b 1
)

echo   正在启动…  启动后会自动打开浏览器
echo   关闭这个窗口 = 停止服务器
echo.

rem 等服务器起来再开浏览器
start "" /b powershell -NoProfile -Command "Start-Sleep -Milliseconds 1800; Start-Process 'http://127.0.0.1:8848/'"

node server.cjs

echo.
echo   服务器已停止。
pause
