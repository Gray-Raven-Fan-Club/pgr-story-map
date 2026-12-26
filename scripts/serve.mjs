// node scripts/serve.mjs [--port=4173] [--local]   本机预览，只监听 127.0.0.1；改了 src 或 public 会自动重做，刷新页面就能看到。
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { make } from './build.mjs';

const root = path.resolve(import.meta.dirname, '..'), arg = (k, d) => process.argv.find(a => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d, port = +arg('port', 4173), out = path.join(root, '.preview-' + port), base = arg('base', '/'), local = process.argv.includes('--local'), here = fs.existsSync(path.join(root, 'level/list.json')); // 本机有关卡仓库的克隆就读本机的，没有就读线上的
const types = { '.md': 'text/markdown; charset=utf-8', '.ps1': 'text/plain; charset=utf-8', '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json; charset=utf-8', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2' };
let busy = Promise.resolve(), timer; const redo = () => busy = busy.then(() => make({ base, out, local, here })).catch(e => console.error('没做成：', e.message)); await redo();
for (const d of ['src', 'public', 'docs/英文译名.md']) fs.watch(path.join(root, d), { recursive: !d.endsWith('.md') }, () => { clearTimeout(timer); timer = setTimeout(redo, 150); });
http.createServer(async (req, res) => { await busy; let name; try { name = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400); return res.end(); }
  if (!name.startsWith(base)) { res.writeHead(302, { Location: base }); return res.end(); }
  const top = name.startsWith(base + 'level/') && !name.endsWith('.js') ? path.join(root, 'level') : out; /* 关卡数据太大，不复制，直接从克隆读 */ let file = path.resolve(top === out ? out : root, name.slice(base.length)); if (file !== out && !file.startsWith(top + path.sep)) { res.writeHead(403); return res.end(); }
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) { if (!name.endsWith('/')) { res.writeHead(302, { Location: encodeURI(name) + '/' }); return res.end(); } file = path.join(file, 'index.html'); }
  if (!fs.existsSync(file)) { res.writeHead(404); return res.end('404'); }
  res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream', 'Content-Length': fs.statSync(file).size, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }); fs.createReadStream(file).on('error', () => res.destroy()).pipe(res); // 正好赶上重做，文件被换掉了
}).listen(port, '127.0.0.1', function () { console.log(`http://127.0.0.1:${port}${base}`); rest(this); });
// 没人用就自己关：连着 4 小时没有人打开、也没有页面还连着，就退出。--idle=小时 改时长，--idle=0 一直开着。
// 按分钟数着走，不看钟：电脑睡眠的时间不算，不会一醒来就关
function rest(server) { const hours = +arg('idle', 4), step = Math.min(6e4, hours * 9e5); if (!(hours > 0)) return; let quiet = 0; server.on('request', () => { quiet = 0; });
  setInterval(() => server.getConnections((e, n) => { quiet = n ? 0 : quiet + step; if (quiet >= hours * 36e5) { console.log(`${hours} 小时没人用，关了。再开：node scripts/serve.mjs ${process.argv.slice(2).join(' ')}`); process.exit(); } }), step); }
