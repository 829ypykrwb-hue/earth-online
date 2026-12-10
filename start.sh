#!/usr/bin/env bash
# 地球Online 房间服务器启动脚本
set -e
cd "$(dirname "$0")"

if ! command -v node >/dev/null 2>&1; then
  echo ""
  echo "  [!] 没有检测到 Node.js"
  echo "      请先安装 Node.js 18 或更新版本：https://nodejs.org/"
  echo ""
  exit 1
fi

echo ""
echo "  正在启动地球Online 房间服务器..."
echo "  按 Ctrl+C 停止"
echo ""
# 起服务后自动开浏览器
( sleep 2
  if command -v xdg-open >/dev/null 2>&1; then xdg-open http://127.0.0.1:8848/ >/dev/null 2>&1
  elif command -v open >/dev/null 2>&1; then open http://127.0.0.1:8848/ >/dev/null 2>&1
  fi ) &

exec node server.cjs
