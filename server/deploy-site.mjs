// node server/deploy-site.mjs [动作]   把已经提交的地图网站做好，发到服务器换上。只传变过的文件；打不开就自动退回。
// 动作：look 看在用哪版、有哪些版；back 换回上一版；use <版本> 换到某一版；conf 装 nginx 配置（先备份，不对就不装）；加 --open 允许搜索引擎收录。
// 服务器地址用 ~/.ssh/config 里的名字，默认 pgr-server，换别的写环境变量 PGR_DEPLOY_HOST。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { promisify } from 'node:util';
import { execFileSync, spawnSync } from 'node:child_process';
import { OWN } from '../scripts/names.mjs';
const root = path.resolve(import.meta.dirname, '..'), host = process.env.PGR_DEPLOY_HOST || 'pgr-server', AT = '/opt/1panel/www/sites/atlas.050818.xyz', SITE = OWN, [did, what] = process.argv.slice(2);
const far = (cmd, input, show = true) => { const r = spawnSync('ssh', ['-o', 'BatchMode=yes', host, cmd], { input, maxBuffer: 1e9, stdio: ['pipe', show ? 'inherit' : 'pipe', 'inherit'] }); if (r.status !== 0) process.exit(r.status || 1); return r.stdout?.toString(); };
// 程序本身当参数传过去，标准输入留给数据
const py = fs.readFileSync(path.join(root, 'server/site/put.py')).toString('base64'), put = (args, input, show) => far(`python3 -c "import base64;exec(base64.b64decode('${py}'))" ${args}`, input, show);
if (did === 'conf') { let c = fs.readFileSync(path.join(root, 'server/site/nginx.site.conf'), 'utf8').replaceAll('\r', ''); c = c.replace('#QUIET ', process.argv.includes('--open') ? '# ' : '');
  far(`set -e; test -d ${AT} || { sudo -n mkdir -p ${AT}; sudo -n chown "$(id -u):$(id -g)" ${AT}; }; mkdir -p ${AT}/backup; cat > ${AT}/new.conf; C=/opt/1panel/www/conf.d; sudo -n cp -a $C ${AT}/backup/conf.d-$(date +%Y%m%d-%H%M%S); O=$(sudo -n docker ps --format '{{.Names}}' | grep -i openresty | head -1); F=$C/atlas.050818.xyz.conf; test ! -f $F || sudo -n cp $F ${AT}/old.conf; sudo -n cp ${AT}/new.conf $F
if sudo -n docker exec $O nginx -t; then sudo -n docker exec $O nginx -s reload; echo 装好了; else if test -f ${AT}/old.conf; then sudo -n cp ${AT}/old.conf $F; else sudo -n rm $F; fi; echo 配置不对，没装; exit 1; fi`, c); process.exit(); }
if (did && !did.startsWith('--')) { if (!['look', 'back', 'use'].includes(did) || did === 'use' && !/^[\w-]+$/.test(what)) { console.error('没有这个动作'); process.exit(1); } put(`${did} ${what || ''}`); process.exit(); }
const git = (...a) => execFileSync('git', a, { cwd: root, encoding: 'utf8' }).trim(); if (git('status', '--porcelain')) { console.error('还有没提交的改动，先提交'); process.exit(1); }
const { make } = await import('../scripts/build.mjs'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'map-site-')), out = path.join(tmp, 'dist'); process.on('exit', () => fs.rmSync(tmp, { recursive: true, force: true }));
await make({ base: '/', out, site: SITE, votes: '/map-marks', chat: '/map-chat', upload: '/map-upload/' });
const sum = b => crypto.createHash('sha256').update(b).digest('hex'), files = fs.readdirSync(out, { recursive: true, withFileTypes: true }).filter(e => e.isFile()).map(e => path.join(e.parentPath, e.name)), name = f => path.relative(out, f).replaceAll('\\', '/');
// 网页里引用的脚本和样式带上内容的代号，浏览器可以一直存着，更新以后又马上是新的
const code = f => sum(fs.readFileSync(f)).slice(0, 8);
for (const f of files) if (f.endsWith('.html')) fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace(/((?:src|href)=")(\/(?!chunk\/)[^"?#]+\.(?:js|css))"/g, (a, b, u) => fs.existsSync(path.join(out, u)) ? `${b}${u}?v=${code(path.join(out, u))}"` : a));
const list = files.map(f => [name(f), sum(fs.readFileSync(f)), f]), from = new Map(list.map(([, h, f]) => [h, f])), need = JSON.parse(put('need', JSON.stringify([...from.keys()]), false)); console.log(`${list.length} 个文件，要传 ${need.length} 个`);
// 能压小一成以上的，连同压好的一起传
const gzip = promisify(zlib.gzip), box = path.join(tmp, 'box'); fs.mkdirSync(box); let left = [...need], sent = 0;
await Promise.all(Array.from({ length: 4 }, async () => { for (let h; h = left.pop();) { const f = from.get(h), b = fs.readFileSync(f); fs.writeFileSync(path.join(box, h), b); sent += b.length; if (/\.(html|css|js|json|webmanifest|md|txt|lm2|far|bin|svg)$/.test(f) && b.length > 500) { const z = await gzip(b, { level: 9 }); if (z.length < b.length * .9) { fs.writeFileSync(path.join(box, h + '.gz'), z); sent += z.length; } } } }));
const tar = process.platform === 'win32' ? path.join(process.env.SystemRoot, 'System32/tar.exe') : 'tar'; if (need.length) { const pack = path.join(tmp, 'pack.tar'); execFileSync(tar, ['-cf', pack, '-C', box, '.']); console.log(`传 ${(sent / 1e6).toFixed(1)} MB`); const fd = fs.openSync(pack), r = spawnSync('ssh', ['-o', 'BatchMode=yes', host, `mkdir -p ${AT}/store && python3 -c "import base64;exec(base64.b64decode('${py}'))" add`], { stdio: [fd, 'inherit', 'inherit'] }); fs.closeSync(fd); if (r.status) process.exit(1); }
const t = new Date().toISOString().replace(/\D/g, ''); put(`make ${t.slice(0, 8)}-${t.slice(8, 14)}-${git('rev-parse', '--short', 'HEAD')}`, JSON.stringify(list.map(([p, h]) => [p, h])));
