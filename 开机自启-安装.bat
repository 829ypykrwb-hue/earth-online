@echo off
chcp 65001 >nul
title 安装开机自启
cd /d "%~dp0"

echo.
echo   把「后台服务器」加进开机启动项（开机自动跑，窗口隐藏）
echo.

rem 生成隐藏启动脚本
set "VBS=%~dp0_hidden-start.vbs"
> "%VBS%" echo Set ws = CreateObject("WScript.Shell")
>>"%VBS%" echo ws.CurrentDirectory = "%~dp0"
>>"%VBS%" echo ws.Run "cmd /c node server.cjs", 0, False

rem 放进启动文件夹
set "STARTUP=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup"
copy /y "%VBS%" "%STARTUP%\地球Online服务器.vbs" >nul

if errorlevel 1 (
  echo   [X] 安装失败，请右键「以管理员身份运行」再试
  pause
  exit /b 1
)

echo   [OK] 已安装。下次开机自动在后台启动，不弹窗口。
echo.
echo   想取消：双击同目录下的「卸载开机自启.bat」
echo.
pause
