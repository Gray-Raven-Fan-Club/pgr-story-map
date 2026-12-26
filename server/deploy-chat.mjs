// node server/deploy-chat.mjs [动作]   把已经提交的聊天室发到服务器换上。聊天记录和密码不动。
// 动作：look 看现在怎么样；stop 把聊天室关掉；start 再开；use <版本> 换回以前的版本（look 里有）；
//      key <文件> 把管理密码存到自己电脑的一个文件里，不显示出来；wipe 清空聊天记录和封禁名单，旧的挪到服务器上的 cleared-时间 文件夹。
// 服务器地址用 ~/.ssh/config 里的名字，默认 pgr-server，换别的写环境变量 PGR_DEPLOY_HOST。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { build } from 'esbuild';
const root = path.resolve(import.meta.dirname, '..'), host = process.env.PGR_DEPLOY_HOST || 'pgr-server', at = process.env.PGR_CHAT_ROOT || '/srv/pgr-map-chat', PARTS = ['server/chat', 'server/compose.chat.yml', 'src/shared/chat-rules.mjs', 'src/map/marks-text.mjs', 'package-lock.json'], [did, what] = process.argv.slice(2), up = 'sudo -n docker compose -f server/compose.chat.yml';
const far = (cmd, input, show = true) => { const r = spawnSync('ssh', ['-o', 'BatchMode=yes', host, cmd], { input, stdio: ['pipe', show ? 'inherit' : 'pipe', 'inherit'] }); if (r.status) process.exit(r.status ?? 1); return r.stdout; }, here = `cd ${at}/code/$(cat ${at}/now)`;
// 开起来的标准：管理员程序进了聊天室，网页那个口也肯接长连接。三十秒还没好，就退回上一版
const run = `run() { (cd code/$1 && ${up} up -d --force-recreate 2>&1 | tail -4); for i in $(seq 30); do if (cd code/$1 && ${up} logs 2>&1 | grep -q 聊天室开好了) && [ "$(curl -s -o /dev/null -w '%{http_code}' -m 1 -H 'Connection: Upgrade' -H 'Upgrade: websocket' -H 'Sec-WebSocket-Version: 13' -H 'Sec-WebSocket-Key: MDEyMzQ1Njc4OWFiY2RlZg==' -H 'Sec-WebSocket-Protocol: text.ircv3.net' -H 'Origin: https://pgr.050818.xyz' http://127.0.0.1:8791/)" = 101 ]; then return 0; fi; sleep 1; done; return 1; }
swap() { was=$(cat now 2>/dev/null || true); if run $1; then echo $1 > now; echo "换好了：$1"; else echo "没开起来"; (cd code/$1 && ${up} logs --tail 20); if [ -n "$was" ] && [ "$was" != $1 ]; then run "$was" && echo "退回了 $was"; else (cd code/$1 && ${up} down); fi; exit 1; fi; }`;
const acts = {
  look: `${here} && ${up} ps && sudo -n docker stats --no-stream pgr-map-chat-chat-1; echo "在用 $(cat ${at}/now)，有这些版本：$(ls ${at}/code | tr '\\n' ' ')"; du -sh ${at}/state`,
  stop: `${here} && ${up} stop 2>&1 && ${up} ps`, start: `${here} && ${up} up -d 2>&1 && ${up} ps`,
  use: `cd ${at}; test -d code/${what} || { echo 没有这个版本; exit 1; }; ${run}\nswap ${what}`,
  wipe: `set -e; ${here}; ${up} stop 2>&1; d=${at}/state/cleared-$(date +%Y%m%d-%H%M%S); mkdir $d; for f in ${at}/state/history.db* ${at}/state/ircd.db*; do test -e $f && mv $f $d/; done; ${up} start 2>&1; echo "清空了，旧的在 $d"`,
};
if (did === 'key') { if (!what) { console.error('写上要存到哪个文件'); process.exit(1); } fs.writeFileSync(what, far(`cat ${at}/state/admin.txt`, '', false), { mode: 0o600 }); console.log('存到了 ' + path.resolve(what)); process.exit(); }
if (did) { if (!acts[did] || did === 'use' && !/^[0-9a-f]{7,40}$/.test(what)) { console.error('没有这个动作'); process.exit(1); } far(acts[did]); process.exit(); }
if (execFileSync('git', ['status', '--porcelain', '--', ...PARTS], { cwd: root, encoding: 'utf8' }).trim()) { console.error('聊天室还有没提交的改动，先提交'); process.exit(1); }
const sha = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim(), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'map-chat-')), to = f => path.join(tmp, f);
// 连同用到的 irc-framework 打成一个文件再发，服务器上不用装东西
fs.mkdirSync(to('server/chat'), { recursive: true }); await build({ entryPoints: [path.join(root, 'server/chat/room.mjs')], outfile: to('server/chat/room.mjs'), bundle: true, platform: 'node', format: 'esm', target: 'node24', legalComments: 'inline', logLevel: 'warning', banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" } });
for (const f of ['server/chat/ircd.yaml', 'server/compose.chat.yml']) fs.copyFileSync(path.join(root, f), to(f));
const pack = spawnSync(process.platform === 'win32' ? path.join(process.env.SystemRoot, 'System32/tar.exe') : 'tar', ['-cf', '-', '-C', tmp, 'server'], { maxBuffer: 1e8, stdio: ['ignore', 'pipe', 'inherit'] }).stdout; fs.rmSync(tmp, { recursive: true, force: true });
far(`set -e; test -d ${at} || { sudo -n mkdir -p ${at}; sudo -n chown "$(id -u):$(id -g)" ${at}; }; cd ${at}; mkdir -p state code; chmod 700 state; rm -rf code/${sha}.new; mkdir code/${sha}.new; tar x -C code/${sha}.new; if [ "$(cat now 2>/dev/null)" != ${sha} ]; then rm -rf code/${sha}; mv code/${sha}.new code/${sha}; else rm -rf code/${sha}.new; fi\n${run}\nswap ${sha}`, pack);
