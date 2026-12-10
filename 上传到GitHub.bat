@echo off
chcp 65001 >nul
title 上传到 GitHub
cd /d "%~dp0"
color 0B

echo.
echo   ╔══════════════════════════════════════════════╗
echo   ║        把本项目上传到你的 GitHub 仓库         ║
echo   ╚══════════════════════════════════════════════╝
echo.

where git >nul 2>nul
if errorlevel 1 (
  echo   [!] 没有检测到 Git。
  echo       请先安装：https://git-scm.com/download/win
  echo.
  pause
  exit /b 1
)

echo   请先在 GitHub 建一个空仓库（不要勾 README）：
echo   https://github.com/new
echo.
set /p REPO=粘贴仓库地址（形如 https://github.com/你的用户名/earth-online.git）： 

if "%REPO%"=="" (
  echo   没有输入地址，已取消。
  pause
  exit /b 1
)

echo.
echo   正在检查本地仓库...

if not exist ".git" (
  git init -q
  git config user.name  >nul 2>nul || git config user.name  "earth-online"
  git config user.email >nul 2>nul || git config user.email "game@example.com"
)

git add -A
git commit -m "地球Online 桌游联机版" >nul 2>nul
git branch -M main

echo   正在配置远程仓库...
git remote remove origin >nul 2>nul
git remote add origin %REPO%

echo.
echo   正在推送（第一次可能弹窗要你登录 GitHub）...
echo.
git push -u origin main

if errorlevel 1 (
  echo.
  echo   [X] 推送失败。常见原因：
  echo       1. 仓库地址抄错了
  echo       2. 仓库里已经有文件（先删掉或换新仓库）
  echo       3. 没登录 GitHub（再跑一次，按弹窗提示登录）
  echo.
  pause
  exit /b 1
)

echo.
echo   [OK] 上传成功！
echo.
echo   接下来去 Render 部署：
echo     1. https://dashboard.render.com/  （用 GitHub 登录）
echo     2. New  -^>  Web Service
echo     3. 选刚才的仓库  -^>  Connect
echo     4. Name: earth-online / Region: Singapore / Runtime: Node
echo        Build: npm install --omit=dev
echo        Start: node server.cjs
echo        Instance Type: Free
echo     5. Create Web Service
echo.
echo   详细步骤见同目录的「部署到Render.md」
echo.
pause
