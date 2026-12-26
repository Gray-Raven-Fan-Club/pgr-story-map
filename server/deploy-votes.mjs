// node server/deploy-votes.mjs [动作]   把已经提交的计票程序发到服务器换上。票不动。
// 动作：look 看现在怎么样；hold 不收新票；off 全部停掉，网页变回没有投票的样子；open 恢复；stop 把程序关掉；start 再开。
//      back <时间> 作废这个时间以后的票；net <网络代号> 作废一个网络的票；undo <编号> 反悔；hush <编号> 删一句原因。代号和编号 look 里有。
// 服务器地址用 ~/.ssh/config 里的名字，默认 pgr-server，换别的写环境变量 PGR_DEPLOY_HOST。
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import path from 'node:path';
const root = path.resolve(import.meta.dirname, '..'), host = process.env.PGR_DEPLOY_HOST || 'pgr-server', at = process.env.PGR_VOTES_ROOT || '/srv/pgr-map-votes', PARTS = ['server', 'src/map/marks-text.mjs', 'src/shared/maps.mjs', ...['earth', 'other', 'boards', 'route', 'stops'].map(n => `public/data/${n}.json`)], [did, what] = process.argv.slice(2);
const far = (cmd, input) => { const r = spawnSync('ssh', ['-o', 'BatchMode=yes', host, cmd], { input, encoding: 'utf8', stdio: ['pipe', 'pipe', 'inherit'] }); if (r.status) process.exit(r.status ?? 1); return r.stdout; }, up = 'sudo -n docker compose -f server/compose.votes.yml';
if (did === 'stop' || did === 'start') { console.log(far(`cd ${at}/code/$(cat ${at}/now) && ${up} ${did === 'stop' ? 'stop' : 'up -d'} 2>&1; ${up} ps`)); process.exit(); }
if (did) { const o = { look: null, hold: ['mode', { to: 'hold' }], off: ['mode', { to: 'off' }], open: ['mode', { to: 'open' }], back: ['back', { t: Date.parse(what) }], net: ['net', { net: what }], undo: ['undo', { id: +what }], hush: ['hush', { id: +what }] }; if (!(did in o)) { console.error('没有这个动作'); process.exit(1); }
  const [p, body] = o[did] || ['']; const js = `const r=await fetch('http://127.0.0.1:8790/${p}',${body ? `{method:'POST',body:${JSON.stringify(JSON.stringify(body))}}` : '{}'});console.log(JSON.stringify(await r.json(),null,1));process.exit(r.ok?0:1)`; console.log(far('sudo -n docker exec -i pgr-map-votes-votes-1 node --input-type=module -', js)); process.exit(); }
if (execFileSync('git', ['status', '--porcelain', '--', ...PARTS], { cwd: root, encoding: 'utf8' }).trim()) { console.error('计票程序还有没提交的改动，先提交'); process.exit(1); }
const sha = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
// 换上以后三十秒还没应声，就退回上一版
const put = `set -e; test -d ${at} || { sudo -n mkdir -p ${at}; sudo -n chown "$(id -u):$(id -g)" ${at}; }; cd ${at}; mkdir -p state code; chmod 700 state; was=$(cat now 2>/dev/null || true); rm -rf code/${sha}.new; mkdir code/${sha}.new; tar x -C code/${sha}.new; if [ "$was" != "${sha}" ]; then rm -rf code/${sha}; mv code/${sha}.new code/${sha}; else rm -rf code/${sha}.new; fi
run() { (cd code/$1 && ${up} up -d --force-recreate 2>&1 | tail -4); for i in $(seq 30); do curl -fsS http://127.0.0.1:8789/ok 2>/dev/null && { echo; return 0; }; sleep 1; done; return 1; }
if run ${sha}; then echo ${sha} > now; echo "换好了：${sha}"; else echo "没开起来"; (cd code/${sha} && ${up} logs --tail 20); if [ -n "$was" ] && [ "$was" != "${sha}" ]; then run "$was" && echo "退回了 $was"; else (cd code/${sha} && ${up} down); fi; exit 1; fi; (cd code/${sha} && ${up} ps)`;
const pack = spawn('git', ['archive', '--format=tar', 'HEAD', ...PARTS], { cwd: root, stdio: ['ignore', 'pipe', 'inherit'] }), send = spawn('ssh', ['-o', 'BatchMode=yes', host, put], { stdio: ['pipe', 'inherit', 'inherit'] }); pack.stdout.pipe(send.stdin); send.on('exit', c => process.exit(c ?? 1));
