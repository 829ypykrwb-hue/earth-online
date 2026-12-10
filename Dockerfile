# 地球Online · 容器镜像（可选）
# 构建：docker build -t earth-online .
# 运行：docker run -d -p 8848:8848 --name earth-online --restart unless-stopped earth-online
FROM node:20-alpine

WORKDIR /app
COPY package.json server.cjs ./
COPY public ./public

ENV PORT=8848
EXPOSE 8848

# 用非 root 用户跑
USER node

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s \
  CMD wget -qO- http://127.0.0.1:8848/healthz || exit 1

CMD ["node", "server.cjs"]
