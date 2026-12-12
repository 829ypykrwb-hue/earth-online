// 地球Online · 房间服务器
// 零依赖：只用到 Node 内置模块（http / fs / path / crypto / os）
// 用法：node server.cjs        （默认端口 8848，可用环境变量 PORT 覆盖）
const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const os = require('os');

const ROOT = path.join(__dirname, 'public');
const PORT = Number(process.env.PORT || 8848);
const ROOT_RESOLVED = path.resolve(ROOT);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8',
};

/* ───────── WebSocket（RFC6455 最小实现） ───────── */
const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const wsAccept = (key) => crypto.createHash('sha1').update(key + GUID).digest('base64');

function frameEncode(str){
  const payload = Buffer.from(str, 'utf8');
  const len = payload.length;
  let header;
  if (len < 126){
    header = Buffer.from([0x81, len]);
  } else if (len < 65536){
    header = Buffer.alloc(4);
    header[0] = 0x81; header[1] = 126; header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x81; header[1] = 127;
    header.writeUInt32BE(0, 2); header.writeUInt32BE(len, 6);
  }
  return Buffer.concat([header, payload]);
}

function makeParser(onMessage, onClose){
  let buf = Buffer.alloc(0);
  return (chunk) => {
    buf = Buffer.concat([buf, chunk]);
    while (true){
      if (buf.length < 2) return;
      const opcode = buf[0] & 0x0f;
      const masked = (buf[1] & 0x80) !== 0;
      let len = buf[1] & 0x7f;
      let off = 2;
      if (len === 126){
        if (buf.length < 4) return;
        len = buf.readUInt16BE(2); off = 4;
      } else if (len === 127){
        if (buf.length < 10) return;
        len = Number(buf.readBigUInt64BE(2)); off = 10;
      }
      const maskLen = masked ? 4 : 0;
      if (buf.length < off + maskLen + len) return;
      const mask = masked ? buf.slice(off, off + 4) : null;
      const data = Buffer.from(buf.slice(off + maskLen, off + maskLen + len));
      if (mask) for (let i = 0; i < data.length; i++) data[i] ^= mask[i % 4];
      buf = buf.slice(off + maskLen + len);

      if (opcode === 0x8){ onClose(); return; }
      if (opcode === 0x1 || opcode === 0x0){
        try { onMessage(data.toString('utf8')); } catch (e) {}
      }
    }
  };
}

/* ───────── 房间管理 ───────── */
const rooms = new Map();

function roomCode(){
  let c;
  do { c = String(1000 + Math.floor(Math.random() * 9000)); } while (rooms.has(c));
  return c;
}

function send(ws, obj){
  if (!ws || ws.destroyed) return;
  try { ws.write(frameEncode(JSON.stringify(obj))); } catch (e) {}
}

function broadcast(room, obj, except){
  for (const c of room.clients) if (c !== except) send(c.socket, obj);
}

/* ───────── 持久化：GitHub 仓库当数据库 ─────────
   环境变量：
     GH_TOKEN  有 repo 权限的 token
     GH_REPO   owner/repo（例如 829ypykrwb-hue/earth-online）
     GH_PATH   仓库里的文件路径，默认 board.json
   不设置就用本地 board.json（Render 免费实例是临时磁盘，重启会丢） */
const GH_TOKEN = process.env.GH_TOKEN || '';
const GH_REPO  = process.env.GH_REPO || '';
const GH_PATH  = process.env.GH_PATH || 'board.json';
const GH_ON    = !!(GH_TOKEN && GH_REPO);

function ghApi(method, urlPath, body){
  return new Promise((resolve) => {
    const data = body ? JSON.stringify(body) : null;
    const req = https.request({
      hostname: 'api.github.com',
      path: urlPath,
      method,
      headers: Object.assign({
        'Authorization': 'token ' + GH_TOKEN,
        'Accept': 'application/vnd.github+json',
        'User-Agent': 'earth-online-server',
        'Content-Type': 'application/json',
      }, data ? { 'Content-Length': Buffer.byteLength(data) } : {}),
      timeout: 15000,
    }, (res) => {
      let buf = '';
      res.on('data', (c) => buf += c);
      res.on('end', () => {
        let json = null;
        try { json = JSON.parse(buf); } catch (e) {}
        resolve({ status: res.statusCode, json });
      });
    });
    req.on('error', (e) => resolve({ status: 0, error: e.message }));
    req.on('timeout', () => { req.destroy(); resolve({ status: 0, error: 'timeout' }); });
    if (data) req.write(data);
    req.end();
  });
}

async function ghLoadBoard(){
  if (!GH_ON) return false;
  const r = await ghApi('GET', `/repos/${GH_REPO}/contents/${GH_PATH}`);
  if (r.status === 200 && r.json && r.json.content){
    try {
      const arr = JSON.parse(Buffer.from(r.json.content, 'base64').toString('utf8'));
      if (Array.isArray(arr)){
        boardData = arr;
        boardSha = r.json.sha;
        console.log(`  已从 GitHub 恢复排行榜：${boardData.length} 条`);
        return true;
      }
    } catch (e) {}
  } else if (r.status === 404){
    console.log('  GitHub 上还没有榜单文件，将从空开始');
  } else {
    console.log('  读取 GitHub 榜单失败：', r.status, r.error || '');
  }
  return false;
}

async function ghSaveBoard(){
  if (!GH_ON) return false;
  if (!boardSha){
    const r = await ghApi('GET', `/repos/${GH_REPO}/contents/${GH_PATH}`);
    if (r.status === 200 && r.json) boardSha = r.json.sha;
  }
  const payload = {
    message: `排行榜更新 · ${boardData.length} 条 · ${new Date().toISOString().slice(0, 16).replace('T', ' ')}`,
    content: Buffer.from(JSON.stringify(boardData)).toString('base64'),
  };
  if (boardSha) payload.sha = boardSha;
  const r = await ghApi('PUT', `/repos/${GH_REPO}/contents/${GH_PATH}`, payload);
  if (r.status === 200 || r.status === 201){
    boardSha = r.json && r.json.content ? r.json.content.sha : boardSha;
    boardDirty = false;
    console.log(`  排行榜已同步到 GitHub（${boardData.length} 条）`);
    return true;
  }
  console.log('  同步 GitHub 失败：', r.status, (r.json && r.json.message) || r.error || '');
  return false;
}

/* ───────── 共享排行榜（内存 + 持久化） ───────── */
const BOARD_FILE = path.join(__dirname, 'board.json');
const BOARD_MAX = 200;      // 最多存 200 条
const BOARD_SHOW = 20;      // 只返回前 20
let boardData = [];
try {
  const raw = fs.readFileSync(BOARD_FILE, 'utf8');
  const arr = JSON.parse(raw);
  if (Array.isArray(arr)) boardData = arr;
} catch (e) { boardData = []; }
let boardDirty = false;
let boardSha = null;
let boardTimer = setInterval(() => {
  if (!boardDirty) return;
  if (GH_ON){ ghSaveBoard().catch(() => {}); return; }
  try { fs.writeFileSync(BOARD_FILE, JSON.stringify(boardData)); boardDirty = false; } catch (e) {}
}, 30000);
if (boardTimer.unref) boardTimer.unref();

function boardTop(){
  return boardData
    .slice()
    .sort((a, b) => b.score - a.score)
    .slice(0, BOARD_SHOW);
}

function cleanStr(v, max){
  if (typeof v !== 'string') return '';
  return v.replace(/[\u0000-\u001f]/g, '').trim().slice(0, max);
}

function addBoardEntry(body){
  const name = cleanStr(body.name, 16) || '无名玩家';
  const score = Number(body.score);
  if (!Number.isFinite(score) || score < 0 || score > 2000) return { error: '分数不合法' };
  const entry = {
    name,
    score: Math.round(score * 10) / 10,
    title: cleanStr(body.title, 24),
    talent: cleanStr(body.talent, 12),
    grade: ['S', 'A', 'B', 'C'].includes(body.grade) ? body.grade : 'C',
    win: !!body.win,
    at: Date.now(),
  };
  // 3 秒内同名同分视作重复提交
  const dup = boardData.some((b) => b.name === entry.name && b.score === entry.score && Date.now() - b.at < 3000);
  if (dup) return { dup: true };
  boardData.push(entry);
  boardData.sort((a, b) => b.score - a.score);
  if (boardData.length > BOARD_MAX) boardData.length = BOARD_MAX;
  boardDirty = true;
  return { entry };
}

function readJsonBody(req, cb){
  let buf = '';
  let tooBig = false;
  req.on('data', (c) => {
    if (tooBig) return;
    buf += c;
    if (buf.length > 8192){ tooBig = true; buf = ''; }
  });
  req.on('end', () => {
    if (tooBig) return cb(new Error('请求体过大'));
    try { cb(null, buf ? JSON.parse(buf) : {}); }
    catch (e) { cb(new Error('JSON 解析失败')); }
  });
}

/* ───────── HTTP：静态文件 ───────── */
// 启动后异步恢复榜单
if (GH_ON){
  ghLoadBoard().catch(() => {});
  console.log('  排行榜持久化：GitHub 仓库 ' + GH_REPO + ' / ' + GH_PATH);
} else {
  console.log('  排行榜持久化：本地 board.json（Render 免费实例是临时磁盘，重启会丢）');
}

const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);

  if (url === '/healthz'){
    res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ ok: true, rooms: rooms.size, uptime: Math.floor(process.uptime()) }));
    return;
  }

  // 共享排行榜
  if (url === '/api/board'){
    if (req.method === 'GET'){
      res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
      res.end(JSON.stringify({ ok: true, total: boardData.length, list: boardTop() }));
      return;
    }
    if (req.method === 'POST'){
      readJsonBody(req, (err, body) => {
        if (err){
          res.writeHead(400, { 'content-type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: false, error: err.message }));
          return;
        }
        const r = addBoardEntry(body || {});
        if (r.error){
          res.writeHead(400, { 'content-type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: false, error: r.error }));
          return;
        }
        res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
        res.end(JSON.stringify({ ok: true, dup: !!r.dup, total: boardData.length, list: boardTop() }));
      });
      return;
    }
    res.writeHead(405, { 'content-type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ ok: false, error: 'method not allowed' }));
    return;
  }

  // 只读的房间看板：电脑当纯服务器时，用手机打开 /admin 就能看状态
  if (url === '/admin'){
    const rows = [...rooms.values()].map((r) => {
      const st = r.state;
      const cur = st && st.players ? st.players[st.cur] : null;
      return `<tr>
        <td class="code">${r.code}</td>
        <td>${r.clients.size}</td>
        <td>${st && st.players ? st.players.length : '—'}</td>
        <td>${cur ? cur.name + '（第 ' + (cur.pos + 1) + ' 格）' : '未开始'}</td>
        <td>${r.state ? '进行中' : '等待中'}</td>
      </tr>`;
    }).join('') || '<tr><td colspan="5" class="empty">当前没有房间</td></tr>';

    const ups = Math.floor(process.uptime());
    const html = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>房间看板 · 地球Online</title>
<style>
  body{margin:0;padding:18px;background:#0f1419;color:#e8edf2;
       font-family:"PingFang SC","Microsoft YaHei",system-ui,sans-serif}
  h1{font-size:17px;margin:0 0 4px;letter-spacing:2px;color:#cfe3ea}
  .meta{font-size:12px;color:#8b9aa8;margin-bottom:14px}
  table{width:100%;border-collapse:collapse;font-size:13px}
  th,td{border-bottom:1px solid #22303a;padding:9px 6px;text-align:left}
  th{color:#9fc0cf;font-weight:600;font-size:12px}
  .code{font-family:ui-monospace,monospace;font-size:16px;color:#e0b84f;letter-spacing:2px}
  .empty{text-align:center;color:#5c6b78;padding:24px}
  .foot{margin-top:16px;font-size:11.5px;color:#5c6b78}
  a{color:#5ec8d8}
</style></head><body>
<h1>房间看板</h1>
<div class="meta">已运行 ${Math.floor(ups/3600)} 小时 ${Math.floor(ups%3600/60)} 分 · 当前 ${rooms.size} 个房间</div>
<table><tr><th>房号</th><th>在线</th><th>玩家</th><th>当前回合</th><th>状态</th></tr>${rows}</table>
<div class="foot">这是只读页面，刷新即可更新 · <a href="/">回到游戏</a></div>
</body></html>`;
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
    res.end(html);
    return;
  }

  let p = url === '/' ? '/index.html' : url;
  const rel = path.normalize(p).replace(/^([/\\])+/, '');
  const file = path.resolve(ROOT_RESOLVED, rel);
  if (!file.startsWith(ROOT_RESOLVED)){ res.writeHead(403); res.end('forbidden'); return; }

  fs.readFile(file, (err, buf) => {
    if (err){
      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('404 Not Found');
      return;
    }
    res.writeHead(200, {
      'content-type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
      'cache-control': 'no-cache',
    });
    res.end(buf);
  });
});

/* ───────── WebSocket：房间协议 ───────── */
server.on('upgrade', (req, socket) => {
  const key = req.headers['sec-websocket-key'];
  if (!key){ socket.destroy(); return; }

  socket.write(
    'HTTP/1.1 101 Switching Protocols\r\n' +
    'Upgrade: websocket\r\n' +
    'Connection: Upgrade\r\n' +
    'Sec-WebSocket-Accept: ' + wsAccept(key) + '\r\n\r\n'
  );
  socket.setNoDelay(true);
  socket.setKeepAlive(true, 20000);

  const client = { socket, room: null, seat: -1, name: '' };
  let closed = false;

  const cleanup = () => {
    if (closed) return;
    closed = true;
    const room = client.room;
    if (room){
      room.clients.delete(client);
      if (room.host === client){
        broadcast(room, { t: 'host-gone' });
        rooms.delete(room.code);
        console.log(`[room] ${room.code} 房主离开，房间关闭`);
      } else {
        broadcast(room, { t: 'peer-gone', seat: client.seat, name: client.name });
        console.log(`[room] ${room.code} 座位 ${client.seat} 离开`);
      }
    }
    try { socket.destroy(); } catch (e) {}
  };

  const parser = makeParser((text) => {
    let msg;
    try { msg = JSON.parse(text); } catch { return; }

    if (msg.t === 'create'){
      const code = roomCode();
      const room = { code, host: client, clients: new Set([client]), state: null };
      rooms.set(code, room);
      client.room = room; client.seat = 0; client.name = msg.name || '房主';
      send(socket, { t: 'created', code, seat: 0 });
      console.log(`[room] 建房 ${code}（当前 ${rooms.size} 间）`);
      return;
    }

    if (msg.t === 'join'){
      const room = rooms.get(String(msg.code || '').trim());
      if (!room){ send(socket, { t: 'error', msg: '房间不存在或已结束' }); return; }
      if (room.clients.size >= 4){ send(socket, { t: 'error', msg: '房间满了（最多 4 人）' }); return; }
      const used = new Set([...room.clients].map((c) => c.seat));
      let seat = 1;
      while (used.has(seat)) seat++;
      client.room = room; client.seat = seat; client.name = msg.name || ('玩家' + seat);
      room.clients.add(client);
      send(socket, { t: 'joined', code: room.code, seat });
      send(room.host.socket, { t: 'peer-joined', seat, name: client.name });
      if (room.state) send(socket, { t: 'sync', state: room.state });
      console.log(`[room] ${room.code} 座位 ${seat} 加入（共 ${room.clients.size} 人）`);
      return;
    }

    if (msg.t === 'sync'){
      const room = client.room;
      if (!room || room.host !== client) return;
      room.state = msg.state;
      broadcast(room, { t: 'sync', state: msg.state }, client);
      return;
    }

    if (msg.t === 'act'){
      const room = client.room;
      if (!room) return;
      send(room.host.socket, { t: 'act', seat: client.seat, idx: msg.idx });
      return;
    }
  }, cleanup);

  socket.on('data', (chunk) => { try { parser(chunk); } catch (e) { cleanup(); } });
  socket.on('error', cleanup);
  socket.on('end', cleanup);
  socket.on('close', cleanup);
});

/* ───────── 启动并打印可访问地址 ───────── */
function lanAddresses(){
  const out = [];
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)){
    for (const ni of nets[name] || []){
      if (ni.family === 'IPv4' && !ni.internal) out.push(ni.address);
    }
  }
  return out;
}

server.listen(PORT, '0.0.0.0', () => {
  const ips = lanAddresses();
  console.log('');
  console.log('  地球Online · 房间服务器已启动');
  console.log('  ─────────────────────────────');
  console.log(`  本机：  http://127.0.0.1:${PORT}/`);
  ips.forEach((ip) => console.log(`  局域网：http://${ip}:${PORT}/   ← 同一 WiFi 的家人/朋友用这个`));
  console.log('');
  console.log('  公网部署：把本文件夹放到有公网 IP 的机器，开放端口即可；');
  console.log('  若前面套了 HTTPS 反向代理，网页会自动改用 wss，无需改代码。');
  console.log('  健康检查：/healthz');
  console.log('');
});
