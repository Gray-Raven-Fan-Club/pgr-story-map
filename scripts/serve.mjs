// node scripts/serve.mjs [--port=4173] [--local] [--votes=4299]   本机预览，只监听 127.0.0.1；改了 src 或 public 会自动重做，刷新页面就能看到。
// --chat=端口 接上本机的聊天室（server/chat/room.mjs），网页从同源的 /map-chat 连它。写网址（https://pgr.050818.xyz/map-chat）就接上服务器上那个，说的话别人真能看到。
// --votes=端口 接上本机的计票程序（server/votes.mjs），网页从同源的 /map-marks 访问它。写网址（https://pgr.050818.xyz/map-marks）就接上服务器上那个，投的是真的票，一家人算同一个网络。一条命令全开好用 scripts/play.mjs。
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import path from 'node:path';
import crypto from 'node:crypto';
import { make } from './build.mjs';

const root = path.resolve(import.meta.dirname, '..'), arg = (k, d) => process.argv.find(a => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d, port = +arg('port', 4173), out = path.join(root, '.preview-' + port), base = arg('base', '/'), local = process.argv.includes('--local'), votes = arg('votes', ''), live = /^https:/.test(votes) ? new URL(votes) : null, chat = arg('chat', '0') === '0' ? '' : arg('chat'), room = /^https:/.test(chat) ? new URL(chat) : null, here = fs.existsSync(path.join(root, 'level/list.json')); // 本机有关卡仓库的克隆就读本机的，没有就读线上的
const types = { '.md': 'text/markdown; charset=utf-8', '.ps1': 'text/plain; charset=utf-8', '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json; charset=utf-8', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2' };
let busy = Promise.resolve(), timer; const redo = () => busy = busy.then(() => make({ base, out, local, here, votes: votes ? '/map-marks' : '', chat: chat ? '/map-chat' : '' })).catch(e => console.error('没做成：', e.message)); await redo();
for (const d of ['src', 'public', 'docs/英文译名.md']) fs.watch(path.join(root, d), { recursive: !d.endsWith('.md') }, () => { clearTimeout(timer); timer = setTimeout(redo, 150); });
// 转给计票程序。只在本机预览里：一家人、一台电脑上开的几个浏览器都算同一个网络，票会被限住，试不出多人，所以给每个浏览器发一个 cookie，当成一个假的网络地址。正式的网站上绝不能这样做
const SITE = process.env.SITE || (live ? 'https://gray-raven-fan-club.github.io' : 'http://preview.test'); function relay(req, res) { let me = /(?:^|; *)preview-net=(\d+\.\d+\.\d+)/.exec(req.headers.cookie || '')?.[1], set = {}; if (!me) { me = [...crypto.randomBytes(3)].join('.'); set = { 'set-cookie': `preview-net=${me}; Path=/; Max-Age=2592000; SameSite=Lax` }; } const same = !req.headers.origin || new URL(req.headers.origin).host === (req.headers['x-forwarded-host'] || req.headers.host);
  const to = req.url.slice('/map-marks'.length) || '/', up = (live ? https : http).request({ ...live ? { host: live.hostname, port: live.port || 443, path: live.pathname.replace(/\/$/, '') + to } : { host: '127.0.0.1', port: +votes, path: to }, method: req.method, headers: { 'content-type': req.headers['content-type'] || 'text/plain', ...req.headers['content-length'] && { 'content-length': req.headers['content-length'] }, origin: same ? SITE : req.headers.origin, ...!live && { 'cf-connecting-ip': '10.' + me } } }, r => { res.writeHead(r.statusCode, { ...r.headers, ...set }); res.flushHeaders(); r.on('error', () => res.destroy()); r.pipe(res); });
  up.on('error', () => { if (res.headersSent) return res.destroy(); res.writeHead(502, { 'content-type': 'application/json' }); res.end('{"error":"计票程序没开"}'); }); res.on('close', () => up.destroy()); req.pipe(up); }
http.createServer(async (req, res) => { if (votes && req.url.startsWith('/map-marks/')) return relay(req, res); await busy; let name; try { name = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400); return res.end(); }
  if (!name.startsWith(base)) { res.writeHead(302, { Location: base }); return res.end(); }
  const top = name.startsWith(base + 'level/') && !name.endsWith('.js') ? path.join(root, 'level') : out; /* 关卡数据太大，不复制，直接从克隆读 */ let file = path.resolve(top === out ? out : root, name.slice(base.length)); if (file !== out && !file.startsWith(top + path.sep)) { res.writeHead(403); return res.end(); }
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) { if (!name.endsWith('/')) { res.writeHead(302, { Location: encodeURI(name) + '/' }); return res.end(); } file = path.join(file, 'index.html'); }
  if (!fs.existsSync(file)) { res.writeHead(404); return res.end('404'); }
  if (chat && file.endsWith('.html') && !/preview-net=/.test(req.headers.cookie || '')) res.setHeader('Set-Cookie', `preview-net=${[...crypto.randomBytes(3)].join('.')}; Path=/; Max-Age=2592000; SameSite=Lax`);
  res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream', 'Content-Length': fs.statSync(file).size, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }); fs.createReadStream(file).on('error', () => res.destroy()).pipe(res); // 正好赶上重做，文件被换掉了
}).on('upgrade', (req, sock, head) => { // 聊天的长连接。和投票一样，给每个浏览器一个假的来源地址，好在一台电脑上试多个人
  sock.on('error', () => {}); if (!chat || !/^\/map-chat\/?$/.test(req.url)) return sock.destroy(); const me = /(?:^|; *)preview-net=(\d+\.\d+\.\d+)/.exec(req.headers.cookie || '')?.[1] || [...crypto.randomBytes(3)].join('.');
  const h = { ...req.headers }; if (room) { delete h.cookie; h.host = room.host; if (req.headers.origin && new URL(req.headers.origin).host === req.headers.host) h.origin = 'https://gray-raven-fan-club.github.io'; } else h['x-forwarded-for'] = '10.' + me; // 接服务器上的就用自己真的来源地址
  const up = (room ? https : http).request(room ? { host: room.hostname, port: room.port || 443, path: room.pathname, headers: h } : { host: '127.0.0.1', port: +chat, path: '/', headers: h }).on('error', () => sock.destroy()).on('response', () => sock.destroy()).on('upgrade', (r, s, first) => { s.on('error', () => sock.destroy()); s.on('close', () => sock.destroy()); sock.on('close', () => s.destroy()); const lines = ['HTTP/1.1 101 Switching Protocols']; for (let i = 0; i < r.rawHeaders.length; i += 2) lines.push(r.rawHeaders[i] + ': ' + r.rawHeaders[i + 1]); sock.write(lines.join('\r\n') + '\r\n\r\n'); if (first.length) sock.write(first); if (head.length) s.write(head); s.pipe(sock); sock.pipe(s); }); up.end();
}).listen(port, '127.0.0.1', function () { console.log(`http://127.0.0.1:${port}${base}`); rest(this); });
// 没人用就自己关：连着 4 小时没有人打开、也没有页面还连着，就退出。--idle=小时 改时长，--idle=0 一直开着。
// 按分钟数着走，不看钟：电脑睡眠的时间不算，不会一醒来就关
function rest(server) { const hours = +arg('idle', 4), step = Math.min(6e4, hours * 9e5); if (!(hours > 0)) return; let quiet = 0; server.on('request', () => { quiet = 0; });
  setInterval(() => server.getConnections((e, n) => { quiet = n ? 0 : quiet + step; if (quiet >= hours * 36e5) { console.log(`${hours} 小时没人用，关了。再开：node scripts/serve.mjs ${process.argv.slice(2).join(' ')}`); process.exit(); } }), step); }
