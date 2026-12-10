# 部署到 Render（免费公网，10 分钟）

目标：拿到一个 `https://earth-online-xxxx.onrender.com` 的网址，任何人任何网络都能打开。

---

## 第 0 步：准备账号（各 2 分钟）

- **GitHub 账号**：https://github.com/signup （没有才需要注册）
- **Render 账号**：https://dashboard.render.com/register （可以直接用 GitHub 登录，不用另设密码）

---

## 第 1 步：在 GitHub 建一个空仓库

1. 打开 https://github.com/new
2. **Repository name** 填：`earth-online`
3. 选 **Public**（私有也行，但 Render 免费层读私有仓库要授权，Public 最省事）
4. **不要**勾选 "Add a README file"（留空仓库）
5. 点绿色 **Create repository**

建完页面会显示一段命令，形如：

```
https://github.com/你的用户名/earth-online.git
```

**把这个地址复制下来**（第 2 步要用）。

---

## 第 2 步：把本机代码推上去

### 方法 A：双击现成的脚本（推荐）

双击本目录里的 **`上传到GitHub.bat`**，粘贴刚才复制的仓库地址，按回车即可。

### 方法 B：自己敲命令

在本目录打开终端（地址栏输入 `cmd` 回车），执行：

```bash
git remote add origin https://github.com/你的用户名/earth-online.git
git push -u origin main
```

第一次推送会弹出登录窗口，按提示授权即可。

### 方法 C：完全不用命令行

1. 浏览器打开你的新仓库
2. 点 **uploading an existing file**
3. 把本文件夹里的文件**全选拖进去**（不用拖 `.git` 文件夹）
4. 点 **Commit changes**

---

## 第 3 步：在 Render 部署

1. 打开 https://dashboard.render.com/
2. 点右上角 **New** → 选 **Web Service**
3. 选 **Build and deploy from a Git repository** → **Next**
4. 找到刚才的 `earth-online` 仓库 → **Connect**
5. 按下面填：

| 字段 | 填什么 |
| --- | --- |
| **Name** | `earth-online`（最终网址就是这个名字） |
| **Region** | **Singapore**（离国内最近） |
| **Branch** | `main` |
| **Runtime** | `Node` |
| **Build Command** | `npm install --omit=dev` |
| **Start Command** | `node server.cjs` |
| **Instance Type** | **Free** |

6. 可选：点 **Advanced** → **Add Environment Variable** → `NODE_VERSION` = `20`
7. 点 **Create Web Service**

然后开始自动构建，日志滚动。**大约 1–3 分钟**，出现 `地球Online · 房间服务器已启动` 就成功了。

---

## 第 4 步：拿到网址

页面顶部会显示：

```
https://earth-online-xxxx.onrender.com
```

（xxxx 是随机后缀，去 **Settings** 可以改名字，改完网址也会变）

**打开它** → 右上角 🌐 联机 → 创建房间 → 复制邀请链接。

这个链接**发谁都能开**——不用同一 WiFi，微信里直接点。

---

## 要记住的几件事

| 情况 | 说明 |
| --- | --- |
| **15 分钟没人来会休眠** | 下一个人打开要等约 1 分钟（页面会显示加载动画） |
| **有人连着玩就不会睡** | 游戏期间 WebSocket 有流量，算作"活动" |
| **服务器重启后房间清空** | 房间本来就存在内存里，重开房即可 |
| **改了代码要重新部署** | 推到 GitHub 后 Render 会自动重新构建 |
| **按月 750 小时额度** | 免费层，正常玩完全够 |

---

## 出问题怎么办

| 现象 | 原因 | 解决 |
| --- | --- | --- |
| 构建失败 | 没找到 `package.json` | 确认推上去的是**这个文件夹的内容**，不是外层文件夹 |
| 部署成功但打不开 | 还在冷启动 | 等 60 秒再刷 |
| 打开是空白 | `public/index.html` 没传上去 | 检查仓库里有没有 `public/` 目录 |
| 联机连不上 | 打开的是 http 页面？ | Render 自动给 https，用它的网址 |

---

## 部署完之后

本机那份还可以继续用（局域网、速度快、不休眠）。
**同一份代码，两个环境**：家里用本机，出门用 Render。
