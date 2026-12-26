// 开聊天室：第一次先下载 Ergo、填好设置，再把它和管理员程序 keeper.mjs 一起开起来。只监听本机。
//   node server/chat/room.mjs [--port=4298] [--state=.preview-chat] [--origins=https://…] [--host=127.0.0.1]
// 在容器里 --host=0.0.0.0：网页那个口从容器外面能进来，只信容器的网关写的来源地址；管理员程序那个口还是只在里面。
// 数据、设置和两个密码都在 --state 里。人用的密码在 admin.txt，在聊天框里输入 /admin 密码 就能删话、禁言。
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn, execFileSync } from 'node:child_process';
import { keep } from './keeper.mjs';
const V = '2.19.1', SUMS = { 'win32-x64': ['windows-x86_64.zip', '5397fac56f7110839aac2d8ab436279eb2a00dddfcc07032605b423e85ea40b6'], 'linux-arm64': ['linux-arm64.tar.gz', '3f68fee0ede09eeeb205a553fe9727b409c686752e1cc2fea34ae2f9d64517fb'], 'linux-x64': ['linux-x86_64.tar.gz', 'c275f2de8e8eb074c38707136392290172400b5b78616cb9f660351527924b47'] }; // 别的系统：补上发布页上写的 sha256
const here = import.meta.dirname, root = path.resolve(here, '../..'), win = process.platform === 'win32';
const gate = () => { const h = fs.readFileSync('/proc/net/route', 'utf8').split('\n').map(l => l.split('\t')).find(l => l[1] === '00000000')?.[2]; if (!h) throw Error('找不到容器的网关'); return h.match(/../g).reverse().map(x => parseInt(x, 16)).join('.'); };

export async function open({ port = 4298, state = path.join(root, '.preview-chat'), origins = [], host = '127.0.0.1', say = console.log } = {}) {
  fs.mkdirSync(state, { recursive: true }); const at = f => path.join(state, f), exe = at(win ? 'ergo.exe' : 'ergo'), inner = port + 1;
  if (!fs.existsSync(exe)) { const [file, sum] = SUMS[`${process.platform}-${process.arch}`] || []; if (!file) throw Error('这个系统还没写下载哪一份 Ergo，见 server/chat/room.mjs'); say(`下载聊天室程序 Ergo ${V}…`);
    const r = await fetch(`https://github.com/ergochat/ergo/releases/download/v${V}/ergo-${V}-${file}`); if (!r.ok) throw Error('Ergo 没下来：HTTP ' + r.status); const b = Buffer.from(await r.arrayBuffer()); if (crypto.createHash('sha256').update(b).digest('hex') !== sum) throw Error('下来的 Ergo 和发布页写的对不上');
    fs.writeFileSync(at('ergo.pack'), b); execFileSync(win ? path.join(process.env.SystemRoot, 'System32/tar.exe') : 'tar', ['-xf', 'ergo.pack', '--strip-components=1', ...win ? [] : ['--no-same-owner', '--wildcards'], '*/' + path.basename(exe), '*/LICENSE*'], { cwd: state }); fs.rmSync(at('ergo.pack')); }
  if (!fs.existsSync(at('keys.json'))) { const k = {}; for (const who of ['keeper', 'admin']) { const p = crypto.randomBytes(12).toString('hex'); k[who] = [p, execFileSync(exe, ['genpasswd'], { cwd: state, input: p + '\n', stdio: ['pipe', 'pipe', 'ignore'] }).toString().trim().split(/\s/).at(-1)]; } fs.writeFileSync(at('keys.json'), JSON.stringify(k), { mode: 0o600 }); fs.writeFileSync(at('admin.txt'), k.admin[0] + '\n', { mode: 0o600 }); }
  const k = JSON.parse(fs.readFileSync(at('keys.json'))), list = a => a.map(x => JSON.stringify(x)).join(', '), fill = { WEB: host + ':' + port, INNER: '127.0.0.1:' + inner, ORIGINS: list(origins), PROXIES: list(host === '127.0.0.1' ? ['localhost'] : ['localhost', gate()]), KEEPER: k.keeper[1], ADMIN: k.admin[1] };
  fs.writeFileSync(at('ircd.yaml'), fs.readFileSync(path.join(here, 'ircd.yaml'), 'utf8').replace(/\{\{(\w+)\}\}/g, (_, n) => fill[n]));
  if (!fs.existsSync(at('ircd.db'))) execFileSync(exe, ['initdb', '--conf', 'ircd.yaml', '--quiet'], { cwd: state });
  const p = spawn(exe, ['run', '--conf', 'ircd.yaml'], { cwd: state, stdio: ['ignore', 'ignore', 'inherit'] }), gone = new Promise(r => p.once('exit', r));
  const guard = await Promise.race([keep({ port: inner, oper: k.keeper[0] }), gone.then(c => { throw Error(`Ergo 停了（${c}）`); })]).catch(e => { p.kill(); throw e; });
  return { port, state, gone, close() { guard.close(); p.kill(); return gone; } };
}
if (process.argv[1] === import.meta.filename) { const arg = (k, d) => process.argv.find(a => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d, r = await open({ port: +arg('port', 4298), state: path.resolve(root, arg('state', '.preview-chat')), origins: arg('origins', '').split(',').filter(Boolean), host: arg('host', '127.0.0.1') });
  for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => r.close().then(() => process.exit(0))); r.gone.then(() => process.exit(1)); console.log(`聊天室开好了：127.0.0.1:${r.port}，管理密码在 ${path.join(r.state, 'admin.txt')}`); }
