@echo off
chcp 65001 >nul
title 卸载开机自启
cd /d "%~dp0"

set "STARTUP=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup"

if exist "%STARTUP%\地球Online服务器.vbs" (
  del /q "%STARTUP%\地球Online服务器.vbs"
  echo   [OK] 已取消开机自启
) else (
  echo   没有找到开机自启项，可能本来就没装
)

if exist "%~dp0_hidden-start.vbs" del /q "%~dp0_hidden-start.vbs"

echo.
echo   注意：已经在跑的后台服务器不会自己停。
echo   要停的话，在任务管理器里结束 node.exe。
echo.
pause
