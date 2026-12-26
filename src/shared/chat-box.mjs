// 聊天框。聊天室是 Ergo（server/chat/），收发用 irc-framework，这里只管样子：大家在同一个框里说话，不用注册，名字随便改。
// 别人写的字一律当文字放上去，不认链接，也不认格式。
import './chat-env.mjs'; import IRC from 'irc-framework/dist/browser/static/browser.js';
import { el, btn, icon, tr, num, input, TAGS, lang } from './shell.mjs';
import { ROOM, KEEPER, LONG, NAME, neat, nameOf, wrong } from './chat-rules.mjs';
const KEY = 'pgr-map-chat-name', GAP = 6e5, PAGE = 40, CAPS = ['draft/message-redaction', 'draft/chathistory'], low = s => s.toLowerCase();
const own = () => { let n = ''; try { n = nameOf(localStorage.getItem(KEY) || ''); } catch { /* 每次换一个 */ } return n || keepName(nameOf(tr('指挥官')) + (1000 + Math.floor(Math.random() * 9000))); }, keepName = n => { try { localStorage.setItem(KEY, n); } catch { /* 同上 */ } return n; };

export function make(root, { close, news }) {
  let name = own(), state = 'wait', boss = false, more = false, asking = '', shown = false, tries = 0, timer, kicked = false; const all = []; // all：{ id, who, text, t, node }，早的在前
  const count = el('small', ''), list = el('div', 'msgs'), bar = el('p', 'state'), field = el('input'), send = btn('send', '发送', () => tell(), icon('paper-plane-tilt')), who = btn('who', '改名字', () => rename(true)), as = el('input'), ok = btn('', '', () => rename(false), '好');
  const foot = el('form', 'say', field, send), naming = el('form', 'naming', as, ok), box = el('section', 'sheet chat-box', el('header', '', el('h2', '', '聊天'), count, btn('x', '收起', close, icon('x'))), list, bar, naming, el('p', 'me', who), foot);
  box.setAttribute('aria-label', tr('聊天')); list.setAttribute('role', 'log'); list.tabIndex = 0; list.setAttribute('aria-label', tr('大家说的话')); bar.setAttribute('role', 'status'); bar.hidden = naming.hidden = true;
  Object.assign(field, { type: 'text', maxLength: LONG, autocomplete: 'off', enterKeyHint: 'send', placeholder: tr('随便聊聊') }); field.setAttribute('aria-label', field.placeholder); Object.assign(as, { type: 'text', maxLength: NAME, autocomplete: 'off', enterKeyHint: 'done' }); as.setAttribute('aria-label', tr('你的名字'));
  foot.onsubmit = naming.onsubmit = e => e.preventDefault(); ok.type = send.type = 'submit'; ok.onclick = send.onclick = null; foot.addEventListener('submit', () => tell()); naming.addEventListener('submit', () => rename(false));
  // 在框里打字，地图和别的快捷键不跟着动；Esc 收起
  box.addEventListener('keydown', e => { e.stopPropagation(); if (e.key !== 'Escape' || e.isComposing) return; e.preventDefault(); if (!naming.hidden) { naming.hidden = true; who.focus(); } else close(); });
  root.prepend(box);

  let barT; const note = (text, stay) => { clearTimeout(barT); bar.textContent = tr(text); bar.hidden = !text; if (text && !stay) barT = setTimeout(() => { bar.hidden = true; }, 5000); };
  const me = () => { who.textContent = tr`你是 ${raw(name)}，点这里改名`; };
  const raw = s => ({ toString: () => s }); // 名字是人起的，不拿去查译文
  const clock = t => new Date(t).toLocaleString(TAGS[lang], { ...new Date(t).toDateString() !== new Date().toDateString() && { month: 'numeric', day: 'numeric' }, hour: '2-digit', minute: '2-digit', hour12: false });
  const bottom = () => list.scrollHeight - list.scrollTop - list.clientHeight < 60;
  function draw(stick) { // 同一个人连着说的只写一次名字，隔了十分钟写一次时间
    const kids = []; if (!more) kids.push(el('p', 'hint', all.length ? '聊天记录留 30 天，谁都能看到' : '还没有人说话，来开个头吧。聊天记录留 30 天，谁都能看到'));
    all.forEach((m, i) => { const p = all[i - 1], late = !p || m.t - p.t > GAP; if (late) { const t = el('time'); t.textContent = clock(m.t); kids.push(t); } m.node.classList.toggle('same', !late && low(p.who) === low(m.who)); kids.push(m.node); });
    const h = list.scrollHeight - list.scrollTop; list.replaceChildren(...kids); list.scrollTop = stick ? list.scrollHeight : list.scrollHeight - h; }
  const line = m => { const b = el('b'), p = el('p'), mine = low(m.who) === low(name), n = el('div', 'msg' + (mine ? ' mine' : '') + (m.who === KEEPER ? ' boss' : ''), b, p); b.textContent = m.who === KEEPER ? tr(KEEPER) : m.who; p.textContent = m.text;
    if (boss) n.append(btn('act', '删掉这句', () => c.raw('REDACT', ROOM, m.id), icon('trash')), btn('act', '请出去，不让再来', () => { c.raw('MODE', ROOM, '+b', '*!*@' + m.host); c.raw('KICK', ROOM, m.who); }, icon('prohibit'))); return n; };
  const take = e => ({ id: e.tags.msgid, who: e.nick, host: e.hostname, text: neat(e.message, 400), t: +e.time || Date.now() });
  const put = ms => { const have = new Set(all.map(m => m.id)); for (const m of ms) if (m.id && m.text && m.who !== 'HistServ' /* 聊天室自己记的“谁来了、谁改了设置” */ && !have.has(m.id)) { have.add(m.id); m.node = line(m); all.push(m); } all.sort((a, b) => a.t - b.t); };
  const drop = id => { const i = all.findIndex(m => m.id === id); if (i >= 0) { all.splice(i, 1); draw(bottom()); } };

  const c = new IRC.Client(), at = new URL(CHAT, location); c.requestCap(CAPS); const old = new Map(); // 历史记录是成批来的，收齐了一起放
  const connect = () => { clearTimeout(timer); state = 'wait'; note('正在连上聊天室…', true); c.connect({ host: at.hostname, port: at.port || (at.protocol === 'https:' ? 443 : 80), tls: at.protocol === 'https:', path: at.pathname, nick: name, username: 'web', gecos: 'web', enable_echomessage: true, auto_reconnect: false, version: '' }); };
  c.on('registered', e => { name = e.nick; me(); c.join(ROOM); });
  c.on('join', e => { if (e.nick !== c.user.nick) return; state = 'on'; tries = 0; note(''); boss = false; asking = 'new'; c.raw('CHATHISTORY', 'LATEST', ROOM, '*', String(PAGE)); howMany(); });
  c.on('batch start chathistory', e => { old.set(e.id, []); });
  c.on('batch end chathistory', e => { const got = old.get(e.id) || [], first = asking === 'new'; old.delete(e.id); asking = ''; if (first) all.length = 0; more = got.length >= PAGE; put(got); draw(first); });
  c.on('message', e => { if (e.type === 'notice') { if (e.nick === KEEPER && e.target !== ROOM) note(e.message); return; } if (e.type !== 'privmsg' || e.target !== ROOM) return; if (e.batch) { const id = e.batch.id; if (!old.has(id)) old.set(id, []); old.get(id).push(take(e)); return; }
    const m = take(e), mine = low(m.who) === low(name), stick = mine || bottom(); put([m]); if (all.length > 400) all.splice(0, all.length - 400), more = true; draw(stick); if (!mine) news(); });
  c.on('unknown command', e => { if (e.command === 'REDACT') drop(e.params[1]); if (e.command === '381') { boss = true; c.raw('SAMODE', ROOM, '+o', name); for (const m of all) m.node = line(m); draw(true); note('可以管理了：每句后面能删、能请人出去'); } if (e.command === '491' || e.command === '464') note('密码不对，十秒以后才能再试'); });
  c.on('channel list', a => { const r = a.find(x => x.channel === ROOM); if (r) count.textContent = tr`${num(Math.max(1, r.num_users - 1))} 人在线`; });
  c.on('nick', e => { if (e.nick === name || e.new_nick === c.user.nick) { name = keepName(e.new_nick); me(); naming.hidden = true; note(tr`好，现在叫 ${raw(name)}`); } });
  c.on('nick in use', () => { if (state === 'on') return note('这个名字有人在用，换一个'); name = name.slice(0, NAME - 2).replace(/\d$/, '') + (10 + Math.floor(Math.random() * 90)); c.changeNick(name); }); // 同一个人开了两页，第二页临时加个尾数
  c.on('nick invalid', () => { if (state === 'on') return note('这个名字用不了，换一个'); name = nameOf(tr('指挥官')) + (1000 + Math.floor(Math.random() * 9000)); c.changeNick(name); });
  c.on('kick', e => { if (e.kicked !== c.user.nick) return; kicked = true; c.quit(); });
  c.on('irc error', e => { if (e.error === 'banned_from_channel') { kicked = true; c.quit(); } });
  c.on('close', () => { count.textContent = ''; old.clear(); if (kicked) { kicked = false; state = 'out'; return note('你被请出去了，暂时进不来', true); } state = 'off'; tries++; note('断开了，正在重新连…', true); clearTimeout(timer); timer = setTimeout(connect, Math.min(3e4, 1500 * 2 ** Math.min(tries, 5)) + Math.random() * 1000); });
  const howMany = () => { if (state === 'on') c.raw('LIST', ROOM); }; setInterval(() => { if (shown && !document.hidden) howMany(); }, 6e4);
  list.addEventListener('scroll', () => { if (list.scrollTop < 40 && more && !asking && state === 'on' && all.length) { asking = 'old'; c.raw('CHATHISTORY', 'BEFORE', ROOM, 'msgid=' + all[0].id, String(PAGE)); } }, { passive: true });

  function tell() { const text = neat(field.value); if (!text) return; const admin = /^\/admin\s+(\S+)$/.exec(text); if (admin) { field.value = ''; return c.raw('OPER', 'admin', admin[1]); } if (text[0] === '/') return note('不能用斜杠开头'); // 不然打错的管理密码会发给所有人
    if (state !== 'on') return note(state === 'out' ? '你被请出去了，暂时进不来' : '还没连上，等一下再发', true); const no = wrong(text); if (no) return note(no); c.say(ROOM, text); field.value = ''; }
  function rename(ask) { if (ask) { naming.hidden = !naming.hidden; as.value = name; if (!naming.hidden) { as.focus(); as.select(); } return; } const n = nameOf(as.value); if (!n) return note('名字里要有字'); if (advertName(n)) return note('这个名字用不了，换一个'); if (n === name) { naming.hidden = true; return; } if (state === 'on') c.changeNick(n); else { name = keepName(n); me(); naming.hidden = true; } }
  const advertName = n => !!wrong(n) || low(n) === low(KEEPER);
  // 手机上弹出键盘时，框缩到键盘上面
  const vv = window.visualViewport, fit = () => { const k = vv ? Math.max(0, innerHeight - vv.height - vv.offsetTop) : 0; root.classList.toggle('keys', k > 120); root.style.setProperty('--keys', k + 'px'); root.style.setProperty('--room', (vv?.height ?? innerHeight) + 'px'); if (shown) list.scrollTop = list.scrollHeight; }; vv?.addEventListener('resize', fit); fit();
  me(); draw(true); connect();
  return { show(v, quiet) { shown = v; if (!v) { field.blur(); as.blur(); return; } howMany(); requestAnimationFrame(() => { list.scrollTop = list.scrollHeight; if (!quiet && input.mouse) field.focus(); }); } };
}
