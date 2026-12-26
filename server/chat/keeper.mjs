// 聊天室里的“管理员”：保证聊天室一直在，删广告和刷屏。规则在 src/shared/chat-rules.mjs，网页发出去之前也用同一份先查一遍。
// 十分钟里被删 3 次，请出去一小时。认的是打乱后的来源地址，看不到真的地址。
import IRC from 'irc-framework';
import { ROOM, KEEPER, TWICE, ONLY, REST, wrong } from '../../src/shared/chat-rules.mjs';
const OUT = 36e5, wait = ms => new Promise(r => setTimeout(r, ms));
export async function keep({ port, oper, host = '127.0.0.1' }) {
  const c = new IRC.Client(), said = new Map(), bad = new Map(), timers = new Set(); let ready; const done = new Promise(r => { ready = r; });
  c.requestCap(['draft/message-redaction', 'message-tags']);
  const free = mask => { const t = setTimeout(() => { timers.delete(t); c.raw('MODE', ROOM, '-b', mask); }, OUT); t.unref(); timers.add(t); };
  c.on('registered', async () => { c.raw('OPER', 'keeper', oper); c.raw('NS', 'SAREGISTER', KEEPER, oper); await wait(600); c.raw('NS', 'IDENTIFY', KEEPER, oper); await wait(600); c.changeNick(KEEPER); c.join(ROOM); });
  c.on('join', async e => { if (e.nick !== c.user.nick) return; c.raw('CS', 'REGISTER', ROOM); await wait(300); c.raw('CS', 'SET', ROOM, 'store-events', 'none'); c.raw('CS', 'OP', ROOM); c.raw('MODE', ROOM, '+ntCu'); c.raw('MODE', ROOM, '+b'); await wait(300); ready(); });
  c.on('banlist', e => { for (const b of e.bans) if (b.banned_by?.startsWith(KEEPER)) free(b.banned); }); // 重开以后，它自己请出去的也只再关一小时；人请出去的一直算数
  c.on('message', e => { if (e.target !== ROOM || e.nick === c.user.nick || e.batch || e.type === 'notice' && !e.nick) return; const now = Date.now(), id = e.tags.msgid, who = e.hostname, mine = (said.get(who) || []).filter(x => now - x.t < 6e4); mine.push({ t: now, text: e.message }); said.set(who, mine);
    const why = e.type === 'privmsg' ? wrong(e.message) || (mine.filter(x => x.text === e.message).length > 2 ? TWICE : '') : ONLY; if (!why) return;
    if (id) c.raw('REDACT', ROOM, id, why); c.notice(e.nick, why); const n = (bad.get(who) || []).filter(t => now - t < 6e5); n.push(now); bad.set(who, n);
    if (n.length > 2) { bad.delete(who); const mask = '*!*@' + who; c.raw('MODE', ROOM, '+b', mask); c.raw('KICK', ROOM, e.nick, REST); free(mask); } });
  setInterval(() => { const now = Date.now(); for (const [m, age] of [[said, 6e4], [bad, 6e5]]) for (const [k, v] of m) if (now - (v.at(-1).t ?? v.at(-1)) > age) m.delete(k); }, 6e4).unref();
  // 聊天室没开好、重开、断线，都隔一秒再连，一直连到连上
  let over = false; const go = () => c.connect({ host, port, nick: 'keeper' + Math.floor(Math.random() * 1e4), username: 'keeper', gecos: 'keeper', auto_reconnect: false }); c.on('close', () => { if (!over) setTimeout(() => { if (!over) go(); }, 1000).unref(); }); go();
  if (!await Promise.race([done.then(() => 1), wait(15000)])) { over = true; c.quit(); throw Error('管理员十五秒还没进聊天室'); }
  return { client: c, close() { for (const t of timers) clearTimeout(t); over = true; c.quit(); } };
}
