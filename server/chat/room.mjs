// 开聊天室：第一次先下载 Ergo、填好设置，再把它和管理员程序 keeper.mjs 一起开起来。只监听本机。
//   node server/chat/room.mjs [--port=4298] [--state=.preview-chat] [--origins=https://…]
// 数据、设置和两个密码都在 --state 里。人用的密码在 admin.txt，在聊天框里输入 /admin 密码 就能删话、禁言。
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn, execFileSync } from 'node:child_process';
import { keep } from './keeper.mjs';
const V = '2.19.1', SUMS = { 'win32-x64': ['windows-x86_64.zip', '5397fac56f7110839aac2d8ab436279eb2a00dddfcc07032605b423e85ea40b6'] }; // 别的系统：补上发布页上写的 sha256
const here = import.meta.dirname, root = path.resolve(here, '../..');

export async function open({ port = 4298, state = path.join(root, '.preview-chat'), origins = [], say = console.log } = {}) {
  fs.mkdirSync(state, { recursive: true }); const at = f => path.join(state, f), exe = at(process.platform === 'win32' ? 'ergo.exe' : 'ergo'), inner = port + 1;
  if (!fs.existsSync(exe)) { const [file, sum] = SUMS[`${process.platform}-${process.arch}`] || []; if (!file) throw Error('这个系统还没写下载哪一份 Ergo，见 server/chat/room.mjs'); say(`下载聊天室程序 Ergo ${V}…`);
    const r = await fetch(`https://github.com/ergochat/ergo/releases/download/v${V}/ergo-${V}-${file}`); if (!r.ok) throw Error('Ergo 没下来：HTTP ' + r.status); const b = Buffer.from(await r.arrayBuffer()); if (crypto.createHash('sha256').update(b).digest('hex') !== sum) throw Error('下来的 Ergo 和发布页写的对不上');
    fs.writeFileSync(at('ergo.zip'), b); execFileSync(path.join(process.env.SystemRoot, 'System32/tar.exe'), ['-xf', 'ergo.zip', '--strip-components=1', '*/ergo.exe', '*/LICENSE*'], { cwd: state }); fs.rmSync(at('ergo.zip')); }
  if (!fs.existsSync(at('keys.json'))) { const k = {}; for (const who of ['keeper', 'admin']) { const p = crypto.randomBytes(12).toString('hex'); k[who] = [p, execFileSync(exe, ['genpasswd'], { cwd: state, input: p + '\n', stdio: ['pipe', 'pipe', 'ignore'] }).toString().trim().split(/\s/).at(-1)]; } fs.writeFileSync(at('keys.json'), JSON.stringify(k), { mode: 0o600 }); fs.writeFileSync(at('admin.txt'), k.admin[0] + '\n', { mode: 0o600 }); }
  const k = JSON.parse(fs.readFileSync(at('keys.json'))), list = a => a.map(x => JSON.stringify(x)).join(', '), fill = { WEB: '127.0.0.1:' + port, INNER: '127.0.0.1:' + inner, ORIGINS: list(origins), PROXIES: list(['localhost']), KEEPER: k.keeper[1], ADMIN: k.admin[1] };
  fs.writeFileSync(at('ircd.yaml'), fs.readFileSync(path.join(here, 'ircd.yaml'), 'utf8').replace(/\{\{(\w+)\}\}/g, (_, n) => fill[n]));
  if (!fs.existsSync(at('ircd.db'))) execFileSync(exe, ['initdb', '--conf', 'ircd.yaml', '--quiet'], { cwd: state });
  const p = spawn(exe, ['run', '--conf', 'ircd.yaml'], { cwd: state, stdio: ['ignore', 'ignore', 'inherit'] }), gone = new Promise(r => p.once('exit', r));
  const guard = await Promise.race([keep({ port: inner, oper: k.keeper[0] }), gone.then(c => { throw Error(`Ergo 停了（${c}）`); })]).catch(e => { p.kill(); throw e; });
  return { port, state, gone, close() { guard.close(); p.kill(); return gone; } };
}
if (process.argv[1] === import.meta.filename) { const arg = (k, d) => process.argv.find(a => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d, r = await open({ port: +arg('port', 4298), state: path.resolve(root, arg('state', '.preview-chat')), origins: arg('origins', '').split(',').filter(Boolean) });
  for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => r.close().then(() => process.exit(0))); r.gone.then(() => process.exit(1)); console.log(`聊天室开好了：127.0.0.1:${r.port}，管理密码在 ${path.join(r.state, 'admin.txt')}`); }
