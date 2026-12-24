// 沿着路线走。几个人的头像像棋子一样立在同一张图上，按剧情里的先后一个一个往前走；点一个人，就只跟着他走。
//   默认自己点“下一站”，也能换成自动播放。人先走，走到了再出文字。
//   电脑：说明（#tale）贴在人旁边，操作条（#walk）在底下。手机：说明是屏幕最底下的字幕，点字幕就走下一站，其余按钮缩在右上角。
//   图上没有的地方，在屏幕边上摆一排小图（#dock），人直接站到小图上。这一排不跟着地图动，免得让人以为它就在底下那个位置。
// 分镜：一起看时镜头停在全景不动，让人自己走；跟着一个人时，下一站还在画面里也不动，出了画面才跟着人飞过去。镜头的算法见 engine.mjs 的 fly。
import { el, btn, icon, face, small, tall } from '../shared/shell.mjs';
import { COLORS } from './trail.mjs';

// ui：faces 头像；shot(s) 小图；where(s) 不在图上时怎么说；peek(s, close) 点小图开的卡片里放什么；whole() 看整章；next() 下一章；stop() 不走了；moved() 重新算画面让出多少；at() 换了一站；label(s) 小图上的地名
export function walk({ m, line, ui, calm }) {
  const body = document.body, put = (t, id, c = '') => { const e = body.appendChild(el(t, c)); e.id = id; e.hidden = true; return e; }, box = put('section', 'walk', 'sheet'), tale = put('div', 'tale', 'sheet'), dock = put('div', 'dock'), peek = put('aside', 'peek', 'sheet'), all4 = [box, tale, dock, peek]; box.setAttribute('aria-label', '沿路线走'); tale.setAttribute('aria-live', 'polite'); peek.setAttribute('role', 'dialog');
  // stations 是所有的站，一拨人挨着一拨人；order 是按剧情先后排的次序；list 是现在这种看法要走的站；only 是只跟着第几拨，null 是一起看；T 是每一拨走到了第几步
  let groups = [], stations = [], order = [], list = [], only = null, at = -1, T = [], playing = false, timer = 0, moving = false, tiles = new Map(), run = 0, names = new Set();
  const hand = () => small || tall, main = s => line.placed(s.stops[0]) || s.stops.map(line.placed).find(Boolean) || null, spots = s => s.stops.map(line.placed).filter(Boolean), lost = s => s.stops.filter(q => !line.placed(q)), key = q => line.keyOf(q);
  const rest = () => { clearTimeout(timer); timer = 0; };
  const again = () => { rest(); if (playing && !moving) timer = setTimeout(() => { if (document.hidden || !peek.hidden || body.classList.contains('open')) again(); else if (at < list.length - 1) go(at + 1); else pause(); }, 2600 + Math.min(5200, list[at].text.length * 95)); };

  // 镜头
  const edge = () => { const [l, r] = m.sides(); return { l: l + 60, r: innerWidth - r - 60, t: hand() ? 96 : 150, b: innerHeight - room() - 30 }; }, xy = p => m.project(p.x, p.mesh ? p.y : Math.max(0, m.ground(p.x, p.z)) + 1, p.z);
  const seen = p => { const [x, y, z] = xy(p), e = edge(); return z < 1 && x > e.l && x < e.r && y > e.t && y < e.b; };
  const frame = (ps, least) => { const f = k => { const v = ps.map(p => p[k]); return [Math.min(...v), Math.max(...v)]; }, [x0, x1] = f('x'), [z0, z1] = f('z'), e = edge(), w = Math.max(160, e.r - e.l), h = Math.max(120, e.b - e.t), far = Math.max(x1 - x0, z1 - z0), pol = far > 900 ? .55 : .75; return { x: (x0 + x1) / 2, z: (z0 + z1) / 2, dist: Math.min(2600, Math.max(least, (x1 - x0) * innerHeight / (.689 * w), (z1 - z0) * innerHeight / (.689 * h)) * 1.1), pol, az: 0 }; };
  const base = p => /region|sea/.test(p.kind) ? 560 : Math.max(320, (p.r || 13) * 9), one = ps => ps.length > 1 ? frame(ps, 320) : { x: ps[0].x, z: ps[0].z, dist: base(ps[0]), pol: .85, az: 0 };
  const whole = () => { const ps = stations.flatMap(spots); return ps.length ? frame(ps, 520) : null; };
  // 从 a 站走到 b 站要不要动镜头，动就返回要去的地方
  const shot = (a, b) => { const ps = spots(b), p = ps[0]; if (!p) return null; const q = a && main(a);
    if (only == null) { if (!ps.every(seen)) return whole(); if (!q || q === p) return null; const [x, y] = xy(q), [u, v] = xy(p); return Math.hypot(x - u, y - v) < 70 ? frame([q, ...ps], 420) : null; } // 全景里两处挤在一起，看不出走没走，才凑近一次
    const k = m.cur.dist / base(p); return ps.every(seen) && k < 1.7 && k > .5 ? null : one(ps); };
  const aim = () => { const s = list[at]; if (!s) return; const to = only == null ? whole() : spots(s).length ? one(spots(s)) : null; if (to) m.fly(to); };

  // 小图
  const thumb = q => { const src = ui.shot(q); if (!src) return el('div', 'shot none', icon('question')); const i = el('img', 'shot'); i.src = src; i.alt = ''; i.onerror = () => i.replaceWith(icon('cube')); return i; };
  const lay = () => { names = new Set(list.flatMap(s => s.stops.flatMap(q => [q.id, q.at])).filter(Boolean)); tiles = new Map(); for (const s of list) for (const q of lost(s)) if (!q.none && !tiles.has(key(q))) { const b = btn('tile', `${ui.label(q)}，${ui.where(q)}`, () => open(q), thumb(q), el('span', '', ui.label(q))); tiles.set(key(q), b); } dock.replaceChildren(...tiles.values()); dock.hidden = !tiles.size; body.classList.toggle('docked', tiles.size > 0); };
  const light = s => { const on = new Set(lost(s).map(key)); for (const [k, b] of tiles) b.classList.toggle('now', on.has(k)); const b = tiles.get(key(s.stops[0])) || [...on].map(k => tiles.get(k)).find(Boolean); if (b) dock.scrollTo({ left: b.offsetLeft + b.offsetWidth / 2 - dock.clientWidth / 2, top: b.offsetTop + b.offsetHeight / 2 - dock.clientHeight / 2, behavior: calm ? 'auto' : 'smooth' }); };

  // 文字和按钮
  const no = s => el('i', 'no', String(s.n)), who = s => groups[s.i], pic = i => { const g = groups[i], n = g.chars?.find(n => ui.faces[n]) || g.who; return face(n, ui.faces[n]); };
  const draw = () => { const s = list[at]; if (!s) return; const c = COLORS[s.i % 4], end = at === list.length - 1, q = s.stops[0], off = !main(s), note = off ? q.none ? '' : ui.where(q) : ui.mine(s), more = s.stops.slice(1); for (const e of all4) e.style.setProperty('--c', c);
    const k = (c, label, ico, run, ...w) => btn(c, label, run, icon(ico), ...w), prev = k('prev', '上一站', 'caret-left', () => go(at - 1)); prev.disabled = at < 1;
    const [label, ico, act] = !end ? ['下一站', 'caret-right', () => go(at + 1)] : ui.next() && only == null ? ['下一章', 'caret-double-right', ui.next()] : groups.length > 1 ? ['回到一起看', 'users-three', () => view(null)] : ['从头再走', 'arrow-counter-clockwise', () => go(0)], next = k('main', label, ico, act, el('span', '', label));
    const words = el('div', 'words', el('p', 'at', no(s), el('b', '', s.name), el('span', 'who', s.who)), el('p', 'text', s.text), note || more.length ? el('p', 'rest', note ? btn('note', '', () => open(q), icon('map-pin'), note) : '', ...more.map(q => btn('', '', () => open(q), icon('map-pin'), '还有' + ui.label(q)))) : '');
    const people = groups.length > 1 ? el('div', 'who', k('together', '大家一起看', 'users-three', () => view(null)), ...groups.map((g, i) => { const b = btn('', '只跟着' + g.who, () => view(i), pic(i)); b.style.setProperty('--c', COLORS[i % 4]); b.setAttribute('aria-pressed', i === only); return b; })) : ''; people && people.firstChild.setAttribute('aria-pressed', only == null);
    const tools = [playing ? k('', '停下', 'pause', pause) : k('', '自动播放', 'play', play), k('', ui.name(), 'list-dashes', ui.whole), k('', '不走了', 'x', ui.stop)];
    if (hand()) { box.replaceChildren(people, ...tools); tale.replaceChildren(prev, words, next); } else { box.replaceChildren(people, prev, next, ...tools); tale.replaceChildren(words); } body.classList.toggle('hand', hand()); body.style.setProperty('--say', tale.offsetHeight + 'px'); light(s); };

  const open = q => { pause(); peek.replaceChildren(btn('x', '关闭', close, icon('x')), ...ui.peek(q, close)); peek.hidden = false; body.classList.add('peeking'); peek.querySelector('button')?.focus({ preventScroll: true }); }, close = () => { peek.hidden = true; body.classList.remove('peeking'); };
  const steps = k => groups.map((_, i) => { let t = -1; for (let j = 0; j <= k; j++) if (list[j].i === i) t = list[j].k; return t; });
  const go = (k, cut) => { if (!list[k]) return; close(); rest(); const from = list[at], s = list[k], me = ++run, step = !cut && !calm && k === at + 1 && T[s.i] === s.k - 1; m.land(); at = k; T = steps(k); line.pose(only, T, s); draw(); ui.moved(); ui.at();
    const done = () => { if (me !== run) return; moving = false; T[s.i] = s.k; tale.classList.remove('away'); again(); }, prev = step && s.k > 0 ? stations.find(q => q.i === s.i && q.k === s.k - 1) : only == null ? null : from;
    if (cut === 'still') { const to = only == null ? whole() : spots(s).length ? one(spots(s)) : null; if (to) m.go(to); m.settle(); done(); return; }
    const to = k === 0 || !from ? only == null ? whole() : spots(s).length ? one(spots(s)) : null : shot(prev, s); if (!step) { done(); if (to) m.fly(to, { least: 1.4 }); return; }
    moving = true; if (s.k > 0) T[s.i] = s.k - 1; tale.classList.add('away'); m.fly(to, { least: s.k > 0 ? 1.7 : .5, each: (u, end) => { if (me !== run) return; if (s.k > 0) T[s.i] = s.k - 1 + u; if (end) done(); } }); };
  // 换看法：i 是只跟着第几拨，null 是一起看。尽量停在同一站
  const view = (i, n) => { const s = n ?? list[at]; only = i; list = i == null ? order.map(j => stations[j]) : stations.filter(s => s.i === i); at = -1; T = groups.map(() => -1); lay(); let k = list.indexOf(s); if (k < 0) { const seenAt = order.indexOf(stations.indexOf(s)); k = Math.max(0, list.findLastIndex(q => order.indexOf(stations.indexOf(q)) <= seenAt)); } go(k, true); };
  const pause = () => { if (!playing) return; playing = false; rest(); draw(); }, play = () => { playing = true; go(at === list.length - 1 ? 0 : at + 1); };
  tale.onclick = e => { if (e.target.closest('button')) return; if (hand()) tale.querySelector('.main').click(); else aim(); }; addEventListener('resize', () => { if (at >= 0) { draw(); ui.moved(); } });
  m.pickPawn = i => { if (at < 0) return; view(only === i && groups.length > 1 ? null : i); };
  m.tile = q => { const b = tiles.get(key(q)); if (!b || dock.hidden) return null; const r = b.getBoundingClientRect(), d = dock.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2; return { left: small ? r.left - 26 : r.left, width: small ? 0 : r.width, top: small ? r.top + r.height / 2 + 32 : r.top + 6, out: x < d.left || x > d.right || y < d.top || y > d.bottom }; };
  const room = () => hand() ? tale.offsetHeight + (tall && !dock.hidden ? dock.offsetHeight : 0) : box.offsetHeight + 12 + (dock.hidden ? 0 : dock.offsetHeight + 8);
  return { get on() { return at >= 0; }, get playing() { return playing; }, get moving() { return moving; }, get now() { return list[at]; }, get at() { return at; }, get only() { return only; }, get count() { return list.length; }, get places() { return at < 0 ? null : names; }, get peeking() { return !peek.hidden; }, go, view, play, pause, open, close, redraw: draw, aim, room, side: () => small && !dock.hidden ? dock.offsetWidth + 8 : 0,
    // 现在停在第几站：mark 写进网址，一起看是“~第几个”，只跟一拨人是“@第几站”，编号都从 1 开始
    get mark() { return at < 0 ? '' : only == null ? at ? '~' + (at + 1) : '' : '@' + (stations.indexOf(list[at]) + 1); },
    // gs：[{who, chars, stops}]，all：每一站 {i 第几拨, k 第几步, n 写在图上的序号, stops 这一站的几个地方, who, name, text}，seq：按剧情先后的次序，mark：从哪一站开始
    start(gs, all, seq, mark = '', still = false) { groups = gs; stations = all; order = seq || all.map((_, i) => i); playing = false; moving = false; if (!all.length) return; for (const e of [box, tale]) e.hidden = false; body.classList.add('walking'); const [, kind, n] = /^([@~])(\d+)$/.exec(mark) || [], j = clampTo(+n - 1 || 0, all.length), first = kind === '@' || gs.length < 2 ? all[j] : all[order[j]]; only = kind === '@' || gs.length < 2 ? first.i : null; list = only == null ? order.map(i => all[i]) : all.filter(s => s.i === only); at = -1; T = gs.map(() => -1); lay(); go(list.indexOf(first), still ? 'still' : true); },
    stop() { run++; rest(); m.land(); at = -1; list = []; playing = moving = false; for (const e of all4) e.hidden = true; tale.classList.remove('away'); body.classList.remove('walking', 'docked', 'peeking', 'hand'); },
    // 自己动了地图：自动播放停下，镜头交给他，人照样走完
    free() { if (at >= 0) pause(); },
    // 电脑上说明贴着人走，走出画面就停在边上
    frame() { if (at < 0 || hand()) { tale.style.transform = ''; return; } const s = list[at], p = main(s), t = p ? null : m.tile(s.stops[0]), w = tale.offsetWidth, h = tale.offsetHeight, L = m.sides()[0] + 10, wide = innerWidth - 10, foot = box.getBoundingClientRect().top - 10; let X, Y; if (p) { const [a, b] = xy(p), R = p.mesh ? Math.abs(m.project(p.x + p.mesh.scale.x, p.y, p.z)[0] - a) : 18, off = Math.max(R, 30) + 12, right = a + off + w < wide; X = right ? a + off : a - off - w; Y = b - h / 2 - 20; } else if (t) { X = t.left + t.width / 2 - w / 2; Y = t.top - 78 - h; } else { X = (L + wide - w) / 2; Y = foot - h; } tale.style.transform = `translate(${Math.round(Math.max(L, Math.min(wide - w, X)))}px,${Math.round(Math.max(100, Math.min(foot - h, Y)))}px)`; } };
}
const clampTo = (v, n) => Math.min(Math.max(0, v), n - 1);
