@echo off
chcp 65001 >nul
title 地球Online · 后台服务器
cd /d "%~dp0"
color 0A

echo.
echo   ╔═══════════════════════════════════════════════╗
echo   ║   地 球 Online · 后台服务器（不参与游戏）      ║
echo   ╚═══════════════════════════════════════════════╝
echo.
echo   这个窗口只负责开房间，不用在上面玩。
echo   大家用手机进游戏就行。
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo   [!] 没有检测到 Node.js，请先安装：https://nodejs.org/zh-cn
  echo.
  pause
  exit /b 1
)

node server.cjs

echo.
echo   服务器已停止。
pause
