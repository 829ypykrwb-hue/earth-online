#!/usr/bin/env bash
# 地球Online 一键部署脚本（Ubuntu / Debian / CentOS / Rocky 通用）
# 用法：把整个文件夹传到服务器，然后 bash deploy.sh
set -euo pipefail

APP_DIR="/opt/earth-online"
SERVICE="earth-online"
PORT="${PORT:-8848}"
SRC_DIR="$(cd "$(dirname "$0")" && pwd)"

say(){ printf '\n\033[36m%s\033[0m\n' "$*"; }

if [ "$(id -u)" -ne 0 ]; then
  echo "请用 root 运行：sudo bash deploy.sh"
  exit 1
fi

# ── 1. Node.js ──
if ! command -v node >/dev/null 2>&1; then
  say "未检测到 Node.js，开始安装 20.x ..."
  if command -v apt-get >/dev/null 2>&1; then
    curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
    apt-get install -y nodejs
  elif command -v dnf >/dev/null 2>&1; then
    curl -fsSL https://rpm.nodesource.com/setup_20.x | bash -
    dnf install -y nodejs
  elif command -v yum >/dev/null 2>&1; then
    curl -fsSL https://rpm.nodesource.com/setup_20.x | bash -
    yum install -y nodejs
  else
    echo "无法自动安装，请手动装 Node.js 18+ 后重跑本脚本"
    exit 1
  fi
fi
say "Node 版本：$(node -v)"

# ── 2. 拷贝程序 ──
say "拷贝到 ${APP_DIR} ..."
mkdir -p "$APP_DIR"
cp -rf "$SRC_DIR/." "$APP_DIR/"
rm -f "$APP_DIR/deploy.sh"   # 部署脚本不用留在目标目录

# ── 3. systemd 服务 ──
say "创建 systemd 服务 ..."
cat > "/etc/systemd/system/${SERVICE}.service" <<EOF
[Unit]
Description=Earth Online board game server
After=network.target

[Service]
Type=simple
WorkingDirectory=${APP_DIR}
Environment=PORT=${PORT}
ExecStart=$(command -v node) ${APP_DIR}/server.cjs
Restart=always
RestartSec=3
LimitNOFILE=65535

[Install]
WantedBy=multi-user.target
EOF

systemctl daemon-reload
systemctl enable "$SERVICE" >/dev/null 2>&1
systemctl restart "$SERVICE"
sleep 1

# ── 4. 防火墙 ──
if command -v ufw >/dev/null 2>&1 && ufw status 2>/dev/null | grep -q "Status: active"; then
  ufw allow "${PORT}/tcp" >/dev/null 2>&1 || true
  say "已放行 ufw 端口 ${PORT}"
elif command -v firewall-cmd >/dev/null 2>&1 && firewall-cmd --state >/dev/null 2>&1; then
  firewall-cmd --permanent --add-port="${PORT}/tcp" >/dev/null 2>&1 || true
  firewall-cmd --reload >/dev/null 2>&1 || true
  say "已放行 firewalld 端口 ${PORT}"
fi

# ── 5. 自检 ──
say "服务状态："
systemctl is-active "$SERVICE" && echo "  ✓ 运行中" || echo "  ✗ 未运行，查看日志：journalctl -u ${SERVICE} -n 50"

say "本机自检："
if command -v curl >/dev/null 2>&1; then
  curl -s "http://127.0.0.1:${PORT}/healthz" || echo "  （自检失败）"
  echo
fi

PUBIP="$(curl -s --max-time 3 https://api.ipify.org 2>/dev/null || true)"
say "部署完成"
echo "  访问地址：http://${PUBIP:-<服务器公网IP>}:${PORT}/"
echo "  健康检查：http://${PUBIP:-<服务器公网IP>}:${PORT}/healthz"
echo ""
echo "  ⚠ 记得在云厂商控制台的「安全组 / 防火墙」里放行 ${PORT} 端口，"
echo "     否则外网仍然打不开。"
echo ""
echo "  常用命令："
echo "    systemctl status ${SERVICE}     查看状态"
echo "    journalctl -u ${SERVICE} -f     看实时日志"
echo "    systemctl restart ${SERVICE}    重启"
