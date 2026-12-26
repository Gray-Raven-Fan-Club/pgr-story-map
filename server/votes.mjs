// 计票的程序：收票、把票数实时推给开着地图的人、算出每个地点哪一处领先。规则在 votes-rules.mjs，说明在 docs/联网标注.md。
// 对外只有 PORT；INNER 是给待审页用的，只在容器之间能连到，不能写进反向代理。玩家交来的是地点编号、坐标，还有可以不写的一句原因；原因有链接、联系方式就不收，只收票。
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { LOCKED, places, inside, pin, tidy, advert } from '../src/map/marks-text.mjs';
import { MARKED } from '../src/shared/maps.mjs';
import { Box, RULES } from './votes-rules.mjs';
const E = process.env, PORT = +(E.PORT || 8789), INNER = +(E.INNER || 8790), HOST = E.HOST || '0.0.0.0', INNER_HOST = E.INNER_HOST || HOST, STATE = E.STATE || '/state', MAP = E.MAP || 'https://gray-raven-fan-club.github.io/pgr-story-map/', SITE = (E.SITE || new URL(MAP).origin + ',https://atlas.050818.xyz').split(','), DATA = E.DATA || MAP + 'data/', BITS = +(E.BITS || 16), TICK = +(E.TICK || 30000), R = { ...RULES, ...JSON.parse(E.RULES || '{}') };
const HOUR = 36e5, DAY = 864e5, LIMIT = { votes: 300, spotVotes: 20, netVotes: 600, joins: 20, lives: 20, allLives: 1000, day: 20000, /* 每小时：一个人投几次、同一处改几次、一个网络投几次。一个人在一处始终只算一票，放宽总数是为了连着标很多处的人 */ ...JSON.parse(E.LIMIT || '{}') };
const no = (code, t) => Object.assign(Error(t), { code });
fs.mkdirSync(STATE, { recursive: true });
const KEY = (() => { const f = path.join(STATE, 'key'); if (!fs.existsSync(f)) fs.writeFileSync(f, crypto.randomBytes(32).toString('hex'), { mode: 0o600 }); return fs.readFileSync(f, 'utf8'); })(), mac = (use, s) => crypto.createHmac('sha256', KEY).update(use + ':' + s).digest('hex').slice(0, 32), same = (a, b) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));

// 每一次投、改、撤都记一行，从来不改也不删，作废只是写上是哪一次作废的，所以能退回也能反悔
const db = new DatabaseSync(path.join(STATE, 'votes.db')); db.exec(`PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;
  CREATE TABLE IF NOT EXISTS votes(id INTEGER PRIMARY KEY AUTOINCREMENT, t INTEGER NOT NULL, place TEXT NOT NULL, who TEXT NOT NULL, net TEXT NOT NULL, at TEXT NOT NULL, void INTEGER NOT NULL DEFAULT 0);
  CREATE INDEX IF NOT EXISTS votes_t ON votes(t);
  CREATE TABLE IF NOT EXISTS acts(id INTEGER PRIMARY KEY AUTOINCREMENT, t INTEGER NOT NULL, did TEXT NOT NULL, what TEXT NOT NULL, undone INTEGER NOT NULL DEFAULT 0);
  CREATE TABLE IF NOT EXISTS conf(k TEXT PRIMARY KEY, v TEXT NOT NULL);`);
if (!db.prepare('PRAGMA table_info(votes)').all().some(c => c.name === 'why')) db.exec("ALTER TABLE votes ADD COLUMN why TEXT NOT NULL DEFAULT ''");
const Q = { add: db.prepare('INSERT INTO votes(t,place,who,net,at,why) VALUES(?,?,?,?,?,?)'), all: db.prepare('SELECT * FROM votes WHERE void=0 ORDER BY id'), act: db.prepare('INSERT INTO acts(t,did,what) VALUES(?,?,?)'), acts: db.prepare('SELECT * FROM acts ORDER BY id DESC LIMIT 60'), conf: db.prepare('SELECT v FROM conf WHERE k=?'), set: db.prepare('INSERT OR REPLACE INTO conf VALUES(?,?)') };
// open 正常；hold 不收新票，已有的照样显示；off 全部停掉，网页上什么都不显示
const MODES = ['open', 'hold', 'off']; let mode = Q.conf.get('mode')?.v || 'open';

// 能标的地点从网站上的数据里取，一小时看一次；取不到就用上次存下的
let known = new Map(); const NAMES = ['earth', 'other', 'boards', 'route', 'stops'];
const learn = d => { const next = new Map(); for (const [id, e] of places(d)) if (!LOCKED.has(id)) next.set(id, e.data.name); if (next.size < 50) throw Error('地点少得不对劲'); known = next; };
async function refresh() { const keep = path.join(STATE, 'places.json'); try { const d = Object.fromEntries(await Promise.all(NAMES.map(async n => { if (!/^https?:/.test(DATA)) return [n, JSON.parse(fs.readFileSync(path.join(DATA, n + '.json'), 'utf8'))]; const r = await fetch(DATA + n + '.json', { signal: AbortSignal.timeout(30000) }); if (!r.ok) throw Error(`${n}.json 回了 ${r.status}`); return [n, await r.json()]; }))); learn(d); fs.writeFileSync(keep + '.tmp', JSON.stringify(d)); fs.renameSync(keep + '.tmp', keep); } catch (e) { console.error('地点没取到：' + e.message); if (!known.size && fs.existsSync(keep)) learn(JSON.parse(fs.readFileSync(keep, 'utf8'))); } }
await refresh(); if (!known.size) { console.error('没有地点名单，开不了'); process.exit(1); }

let boxes = new Map(); const boxOf = id => { let b = boxes.get(id); if (!b) boxes.set(id, b = new Box(R)); return b; };
const replay = () => { boxes = new Map(); for (const v of Q.all.iterate()) boxOf(v.place).put({ ...v, at: JSON.parse(v.at) }); };
replay();

const one = (id, now) => boxOf(id).view(now);
const whole = () => { const now = Date.now(), p = {}; if (mode !== 'off') for (const id of boxes.keys()) if (known.has(id)) { const s = one(id, now); if (s[0]) p[id] = s; } return { all: 1, mode, p }; };
const lives = new Map(), dirty = new Set(); let timer = 0;
const push = o => { const s = `data: ${JSON.stringify(o)}\n\n`; for (const [res] of lives) { if (res.writableLength > 1e6) { res.destroy(); continue; } res.write(s); } };
const changed = id => { dirty.add(id); timer ||= setTimeout(() => { timer = 0; const now = Date.now(), p = {}; for (const id of dirty) if (known.has(id)) p[id] = one(id, now); dirty.clear(); if (mode !== 'off') push({ p }); }, 150); }; // 一瞬间来的几票合成一次推
setInterval(() => { for (const [res] of lives) res.write(':\n\n'); }, 20000).unref();

// 冻住的到时候了，重新看谁领先
const thaw = () => { const now = Date.now(); for (const [id, b] of boxes) if (b.frozen && b.frozen <= now) { b.frozen = 0; changed(id); } };
let backed = ''; function daily() { const now = Date.now(), d = new Date(now).toISOString().slice(0, 10); if (d === backed) return; backed = d; for (const v of db.prepare('SELECT DISTINCT place, net FROM votes WHERE t<? AND length(net)=32').all(now - 30 * DAY)) db.prepare('UPDATE votes SET net=? WHERE place=? AND net=? AND t<?').run('x' + crypto.randomBytes(8).toString('hex'), v.place, v.net, now - 30 * DAY); // 网络代号只留三十天，之后换成随机的，只看得出同一处哪几票来自同一个网络
  const dir = path.join(STATE, 'backup'), f = path.join(dir, d + '.db'); fs.mkdirSync(dir, { recursive: true }); if (!fs.existsSync(f)) db.exec(`VACUUM INTO '${f.replaceAll("'", "''")}'`); for (const n of fs.readdirSync(dir).filter(n => /^\d{4}-\d\d-\d\d\.db$/.test(n)).sort().slice(0, -14)) fs.rmSync(path.join(dir, n)); }
const chore = () => { try { thaw(); daily(); } catch (e) { console.error(e); } }; chore(); setInterval(chore, TICK); setInterval(refresh, HOUR);

// 来自哪个网络。IPv6 一户有一整段，按前四节算。反向代理必须只放 Cloudflare 进来，不然 cf-connecting-ip 能伪造
const netOf = req => { const ip = String(req.headers['cf-connecting-ip'] || req.headers['x-real-ip'] || req.socket.remoteAddress).replace(/^::ffff:/i, ''); if (!ip.includes(':')) return mac('net', ip); const [a, b = ''] = ip.split('::'), A = a.split(':').filter(Boolean), B = b.split(':').filter(Boolean); return mac('net', (ip.includes('::') ? [...A, ...Array(Math.max(0, 8 - A.length - B.length)).fill('0'), ...B] : A).slice(0, 4).map(x => parseInt(x, 16).toString(16)).join(':')); };
const hits = new Map(), many = (k, max, ms = HOUR) => { const now = Date.now(), a = (hits.get(k) || []).filter(t => now - t < ms); if (a.length >= max) return true; a.push(now); hits.set(k, a); return false; }; setInterval(() => { const now = Date.now(); for (const [k, a] of hits) if (now - a.at(-1) > DAY) hits.delete(k); }, HOUR).unref();
// 身份：网页先做一道小计算才领得到，之后凭它投票。服务器只认自己签过名的
const spent = new Map(), zero = (b, n) => { for (let i = 0; i < n; i++) if (b[i >> 3] >> 7 - (i & 7) & 1) return false; return true; };
const start = () => { const s = crypto.randomBytes(8).toString('hex') + '.' + (Date.now() + 6e5).toString(36); return { salt: s + '.' + mac('salt', s), bits: BITS }; };
function join(o, net) { const m = /^([0-9a-f]{16}\.([0-9a-z]+))\.([0-9a-f]{32})$/.exec(o.salt), now = Date.now(); for (const [k, t] of spent) if (t < now) spent.delete(k); if (!m || !same(m[3], mac('salt', m[1])) || parseInt(m[2], 36) < now || spent.has(m[1])) throw no(400, '等太久了，再试一次'); if (!Number.isSafeInteger(o.n) || !zero(crypto.createHash('sha256').update(o.salt + ':' + o.n).digest(), BITS)) throw no(400, '没算对'); if (many('j' + net, LIMIT.joins)) throw no(429, '这个网络上来的人太多了，过会儿再试'); spent.set(m[1], parseInt(m[2], 36)); const id = crypto.randomBytes(12).toString('hex'); return { me: id + '.' + mac('me', id) }; }
function vote(o, net) {
  if (mode !== 'open') throw no(503, '投票暂时停了'); const m = /^([0-9a-f]{24})\.([0-9a-f]{32})$/.exec(o.me); if (!m || !same(m[2], mac('me', m[1]))) throw no(401, '要重新领一次身份'); if (LOCKED.has(o.id)) throw no(400, '正文写明了经纬度，这里不投票'); if (typeof o.id !== 'string' || !known.has(o.id)) throw no(400, '没有这个地点');
  let at = o.at; if (at !== null && at !== 'keep') { if (!Array.isArray(at) || at.length < 2 || at.length > 3 || !Number.isFinite(at[0]) || !Number.isFinite(at[1]) || at[2] !== undefined && (at[2] === 'earth' || !MARKED.includes(at[2])) || !inside(at)) throw no(400, '位置不对'); at = pin(...at); }
  let why = Array.isArray(at) ? tidy(o.why) : ''; if (advert(why)) why = '';
  const who = mac('who', m[1]), b = boxOf(o.id), had = b.votes.get(who); if (at === null && !had) return { ok: 1, to: null };
  if (many('s' + who + o.id, LIMIT.spotVotes) || many('v' + who, LIMIT.votes) || many('n' + net, LIMIT.netVotes)) throw no(429, '投得太快了，过会儿再来'); if (many('day', LIMIT.day, DAY)) throw no(503, '今天投票的人太多了，明天再来');
  const t = Date.now(), id = Number(Q.add.run(t, o.id, who, net, JSON.stringify(at), why).lastInsertRowid), to = b.put({ id, t, place: o.id, who, net, at, why }); changed(o.id); return { ok: 1, to, why, counted: !to || b.tally().counted.has(who) };
}

const body = async (req, max = 2000) => { let s = ''; for await (const c of req) { s += c; if (s.length > max) throw no(413, '太长了'); } let o; try { o = JSON.parse(s); } catch { throw no(400, '没看懂'); } if (!o || typeof o !== 'object') throw no(400, '没看懂'); return o; };
http.createServer({ requestTimeout: 2e4, headersTimeout: 1e4 }, async (req, res) => {
  const P = req.url.split('?')[0], from = req.headers.origin, ok = SITE.includes(from), head = { 'Access-Control-Allow-Origin': ok ? from : SITE[0], Vary: 'Origin', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' }, json = (c, o) => { res.writeHead(c, { ...head, 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
  try {
    if (req.method === 'GET' && P === '/ok') return json(200, { ok: 1, mode });
    if (req.method === 'GET' && P === '/now') return json(200, whole());
    if (req.method === 'GET' && P === '/start') return json(200, start());
    if (req.method === 'GET' && P === '/live') { const net = netOf(req); if (lives.size >= LIMIT.allLives || [...lives.values()].filter(n => n === net).length >= LIMIT.lives) throw no(503, '连着的人太多'); res.writeHead(200, { ...head, 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-transform', 'X-Accel-Buffering': 'no' }); lives.set(res, net); res.on('error', () => {}); res.on('close', () => lives.delete(res)); res.write(`retry: 3000\ndata: ${JSON.stringify(whole())}\n\n`); return; }
    if (req.method === 'POST' && (P === '/join' || P === '/vote')) { if (!ok) throw no(403, '要从地图网页来'); const o = await body(req); return json(200, (P === '/join' ? join : vote)(o, netOf(req))); }
    json(404, { error: '没有这一页' });
  } catch (e) { const mine = Number.isInteger(e.code); if (!mine) console.error(e); if (!res.headersSent) json(mine ? e.code : 500, { error: mine ? e.message : '计票的程序出错了，过会儿再试' }); req.resume(); }
}).listen(PORT, HOST, () => console.log(`计票开着，端口 ${PORT}，${mode}`));

// 给待审页用的几个动作
const act = { mode(o) { if (!MODES.includes(o.to)) throw no(400, '没有这一档'); const was = mode; mode = o.to; Q.set.run('mode', mode); Q.act.run(Date.now(), 'mode', JSON.stringify([was, mode])); },
  back(o) { if (!Number.isFinite(o.t)) throw no(400, '没写时间'); wipe('back', o.t, 'void=0 AND t>?', o.t); }, net(o) { if (!/^[0-9a-f]{32}$/.test(o.net)) throw no(400, '没有这个网络'); wipe('net', o.net, 'void=0 AND net=?', o.net); },
  hush(o) { const v = db.prepare("SELECT * FROM votes WHERE id=? AND why!=''").get(+o.id || 0); if (!v) throw no(409, '这句已经没有了'); db.prepare("UPDATE votes SET why='' WHERE place=? AND who=? AND why=?").run(v.place, v.who, v.why); Q.act.run(Date.now(), 'hush', v.place); replay(); }, // 删掉一句原因，票还在
  undo(o) { const a = db.prepare("SELECT * FROM acts WHERE id=? AND undone=0 AND did IN('back','net')").get(+o.id || 0); if (!a) throw no(409, '已经恢复过了'); db.exec('BEGIN'); try { db.prepare('UPDATE votes SET void=0 WHERE void=?').run(a.id); db.prepare('UPDATE acts SET undone=1 WHERE id=?').run(a.id); db.exec('COMMIT'); } catch (e) { db.exec('ROLLBACK'); throw e; } replay(); } };
const wipe = (did, what, where, v) => { db.exec('BEGIN'); try { const id = Number(Q.act.run(Date.now(), did, String(what)).lastInsertRowid); db.prepare(`UPDATE votes SET void=? WHERE ${where}`).run(id, v); db.exec('COMMIT'); } catch (e) { db.exec('ROLLBACK'); throw e; } replay(); };
const look = () => { const now = Date.now(), name = id => known.get(id) || id, day = db.prepare('SELECT count(*) n, count(DISTINCT who) p FROM votes WHERE void=0 AND t>?').get(now - DAY); return { mode, watching: lives.size, votes: day.n, people: day.p, places: boxes.size, frozen: [...boxes].filter(([, b]) => b.frozen > now).map(([id, b]) => ({ id, name: name(id), until: b.frozen })), nets: db.prepare("SELECT net, count(*) n, count(DISTINCT who) p, max(t) t FROM votes WHERE void=0 AND length(net)=32 AND t>? GROUP BY net ORDER BY n DESC LIMIT 5").all(now - 7 * DAY), whys: db.prepare("SELECT id, t, place, why FROM votes WHERE void=0 AND why!='' ORDER BY id DESC LIMIT 40").all().map(v => ({ ...v, name: name(v.place) })), acts: Q.acts.all() }; };
http.createServer(async (req, res) => { const json = (c, o) => { res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); }, P = req.url.slice(1); try { if (req.method === 'POST') { if (!Object.hasOwn(act, P)) throw no(404, '没有这个动作'); act[P](await body(req)); push(mode === 'off' ? { all: 1, mode, p: {} } : whole()); } json(200, look()); } catch (e) { if (!Number.isInteger(e.code)) console.error(e); json(Number.isInteger(e.code) ? e.code : 500, { error: e.message }); } }).listen(INNER, INNER_HOST);
