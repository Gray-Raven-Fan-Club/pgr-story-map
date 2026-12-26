// node scripts/play.mjs [--port=4173] [--votes-port=4299] [--chat-port=4298] [--state=.preview-votes] [--bots=24] [--live] [--base=/]
// 联网标注的试玩：一条命令开好计票程序和网页，再放几个模拟玩家进来投票。--live 让他们一直投，隔几秒一次，看得到票数在变。
// 聊天室一起开，话存在 .preview-chat 里，管理密码在它的 admin.txt；--chat-port=0 不开；--chat=https://pgr.050818.xyz/map-chat 改接服务器上的，本机就不另开。
// 票存在 --state 里，下次开还在；模拟玩家只在里面还没有票的时候投第一轮。按 Ctrl+C 一起关掉。只监听本机。
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { LOCKED } from '../src/map/marks-text.mjs';
import { places } from './marks-table.mjs';
import { open } from '../server/chat/room.mjs';
const root = path.resolve(import.meta.dirname, '..'), arg = (k, d) => process.argv.find(a => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d, port = +arg('port', 4173), vp = +arg('votes-port', 4299), state = path.resolve(root, arg('state', '.preview-votes')), N = +arg('bots', 24), SITE = 'http://preview.test', url = `http://127.0.0.1:${vp}`, wait = ms => new Promise(r => setTimeout(r, ms));
const kids = [], quit = c => { for (const k of kids) k.kill(); process.exit(c); }; for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => quit(0)); process.on('exit', () => { for (const k of kids) k.kill(); });
const run = (args, env) => new Promise(done => { const k = spawn(process.execPath, args, { cwd: root, env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'inherit'] }); kids.push(k); k.stdout.once('data', done); k.stdout.on('data', d => process.stdout.write(d)); k.once('exit', c => { console.error(`${args[0]} 停了（${c}）`); quit(1); }); });
// 模拟玩家多，把每小时的上限放宽；算题也放简单，手机上开着更快。规则（同一网络几票、多少票立模型）照旧
await run(['server/votes.mjs'], { PORT: vp, INNER: vp + 1, HOST: '127.0.0.1', STATE: state, SITE, DATA: path.join(root, 'public/data'), BITS: '10', LIMIT: '{"votes":2000,"netVotes":4000,"joins":60,"day":200000,"lives":60}', RULES: '{"rush":200}' });
const live = arg('chat', ''), cp = live ? 0 : +arg('chat-port', 4298); if (cp) { const r = await open({ port: cp, state: path.resolve(root, arg('chat-state', '.preview-chat')) }); kids.push({ kill: () => r.close() }); r.gone.then(() => { console.error('聊天室停了'); quit(1); }); }
await run(['scripts/serve.mjs', `--port=${port}`, `--votes=${vp}`, ...live || cp ? [`--chat=${live || cp}`] : [], `--base=${arg('base', '/')}`, ...process.argv.includes('--local') ? ['--local'] : []], { SITE });

const post = async (p, o, ip) => { const r = await fetch(url + p, { method: 'POST', headers: { origin: SITE, 'content-type': 'text/plain', 'cf-connecting-ip': ip }, body: JSON.stringify(o) }), j = await r.json(); if (!r.ok) throw Error(`${p}：${j.error}`); return j; };
const bot = async i => { const ip = `172.16.${i >> 8}.${i & 255}`, { salt, bits } = await (await fetch(url + '/start')).json(); let n = 0; while (crypto.createHash('sha256').update(salt + ':' + n).digest().readUInt32BE() >>> 32 - bits) n++; const { me } = await post('/join', { salt, n }, ip); return (id, at, why) => post('/vote', { me, id, at, why }, ip); };
// 每次都投成同样的样子，好对比：用固定的种子
let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, any = a => a[Math.floor(rnd() * a.length)], near = at => at[2] ? at : [at[0] + rnd() * .6 - .3, at[1] + rnd() * .6 - .3];
if (N > 0) { const all = new Map([...places()].filter(([id]) => !LOCKED.has(id))), had = Object.keys((await (await fetch(url + '/now')).json()).p).length, bots = await Promise.all(Array.from({ length: N }, (_, i) => bot(i)));
  // 正文没写在哪里的 17 处，已经在图上的 7 处。康斯塔雷耶固定有三处，票数 6、3、1
  const none = [...all].filter(([id, e]) => !e.at && !e.from && id !== 'constanze'), put = [...all].filter(([, e]) => e.at && !e.at[2]), pick = (a, n) => a.filter((_, i) => i % Math.max(1, Math.floor(a.length / n)) === 0).slice(0, n), LAND = [[48, 11], [36, 104], [54, 38], [40, -100], [-15, -52], [6, 20], [24, 78], [-25, 134], [60, 95], [34, 44], [52, -108], [30, 6], [45, 127], [19, 100], [-28, 24], [64, 28]];
  const spots = new Map([['constanze', [[[48, 20], 6], [[41, -4], 3], [[56, 44], 1]]]]); pick(none, 17).forEach(([id, e], i) => { const moon = e.near === 'moon' || i % 8 === 3, n = 1 + i % 4, first = 1 + i % 7; spots.set(id, Array.from({ length: n }, (_, k) => { const [a, b] = LAND[(i * 5 + k * 3) % LAND.length]; return [moon && !k ? [(i * 13) % 90 - 40, (i * 29) % 80 - 40, 'moon'] : [a + i % 5 - 2, b + i % 7 - 3], Math.max(1, first - k * 2)]; })); });
  pick(put, 7).forEach(([id, e], i) => spots.set(id, Array.from({ length: 1 + i % 3 }, (_, k) => [[Math.max(-80, Math.min(80, e.at[0] + (k % 2 ? -9 : 7))), (e.at[1] + 12 + k * 9 + 540) % 360 - 180], 4 - k])));
  if (!had) for (const [id, list] of spots) { let i = Math.floor(rnd() * N); for (const [at, n] of list) for (let k = 0; k < n; k++) await bots[i++ % N](id, k ? near(at) : at).catch(e => console.error(id, e.message)); }
  const whys = [[[48, 20], '试玩的原因：平原上，离几条大河都近'], [[48, 20], '试玩的原因：同意楼上，这里交通方便，周围也没有别的地标挤着'], [[41, -4], '试玩的原因：感觉在南边']]; if (!Object.values((await (await fetch(url + '/now')).json()).p).some(p => Object.keys(p[5] || {}).length)) for (const [i, [at, why]] of whys.entries()) await bots[i]('constanze', at, why).catch(e => console.error(e.message));
  const s = (await (await fetch(url + '/now')).json()).p, v = Object.values(s); console.log(`模拟玩家 ${N} 个；${v.length} 个地点有人标，共 ${v.reduce((a, x) => a + x[0], 0)} 票${had ? '（上次留下的）' : ''}`);
  if (process.argv.includes('--live')) (async () => { const ids = [...spots.keys()]; for (;;) { await wait(2500 + Math.random() * 3500); const id = rnd() < .3 ? 'constanze' : any(ids); await any(bots)(id, near(any(spots.get(id))[0])).catch(e => console.error(id, e.message)); } })(); }
console.log(`开好了：http://127.0.0.1:${port}${arg('base', '/')}map/`);
