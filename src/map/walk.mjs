// 沿着路线走。几个人的头像像棋子一样立在同一张图上，按剧情里的先后一个一个往前走；点一个人，就只跟着他走。
//   打开就自动播放；点了上一站、下一站、头像、小图，或者动了地图，就停下来由人自己点。人先走，走到了再出那里发生的事；走到一半再点一下，就直接走到。
//   地图一直占满屏幕。文字是底下的一两行字幕（#tale），没有底板；电脑上操作条（#walk）在字幕下面，手机上缩在右上角。
//   图上没有的地方，是一张张小图（#dock），挨着它前后相连的地方放，虚线接过去，人就站在小图上。怎么挑位置见 near.mjs：一个镜头排一次，中间跟着地图一起动。
//   一次放不下的，只放眼下用得着的几处。
// 分镜：打开时先看整章的线，然后一段路一个镜头。先把这段路的两头都让进画面，人再动身，镜头跟着往他要去的地方慢慢挪；两头本来就看得清，镜头就不先动。
//   飞的弧线见 engine.mjs 的 arc（van Wijk 和 Nuij），快慢两头加减速、中间匀速。
import { el, btn, icon, face, small, tall, tr } from '../shared/shell.mjs';
import { COLORS } from './trail.mjs';
import { clamp } from './engine.mjs';
import { place } from './near.mjs';
const mix = (a, b, t) => a + (b - a) * t, soft = t => t * t * (3 - 2 * t), glide = t => { const r = .22, v = 1 / (1 - r); return t < r ? v * t * t / 2 / r : t > 1 - r ? 1 - v * (1 - t) ** 2 / 2 / r : v * (t - r / 2); };
const FAR = 2600, WALK = [3, 6]; // 镜头最远退到哪；一段路走几秒

// ui：faces 头像；shot(s) 小图；where(s) 不在图上时怎么说；peek(s, close) 点小图开的卡片里放什么；whole() 看整章；next() 下一章；stop() 不走了；moved() 重新算画面让出多少；pic(s) 这一站的剧情画面；share() 复制这一站的链接；at() 换了一站；label(s) 小图上的地名
export function walk({ m, line, ui }) {
  const body = document.body, put = (t, id, c = '') => { const e = body.appendChild(el(t, c)); e.id = id; e.hidden = true; return e; }, box = put('section', 'walk', 'sheet'), tale = put('div', 'tale'), dock = put('div', 'dock'), peek = put('aside', 'peek', 'sheet'), all4 = [box, tale, dock, peek]; box.setAttribute('aria-label', tr('沿路线走')); tale.setAttribute('aria-live', 'polite'); peek.setAttribute('role', 'dialog');
  // stations 是所有的站，一拨人挨着一拨人；order 是按剧情先后排的次序；list 是现在这种看法要走的站；only 是只跟着第几拨，null 是一起看；T 是每一拨走到了第几步
  let groups = [], stations = [], order = [], list = [], only = null, at = -1, T = [], playing = false, timer = 0, moving = false, tiles = new Map(), seats = new Map(), adrift = 0, north = null, held = null, run = 0, names = new Set();
  const hand = () => small || tall, main = s => line.placed(s.stops[0]) || s.stops.map(line.placed).find(Boolean) || null, spots = s => s.stops.map(line.placed).filter(Boolean), lost = s => s.stops.filter(q => !line.placed(q)), key = q => line.keyOf(q), of = (i, k) => stations.find(s => s.i === i && s.k === k);
  const rest = () => { clearTimeout(timer); timer = 0; };
  // 自动播放：走到了，留够读完这段字的时间再走
  const again = () => { rest(); if (playing && !moving) timer = setTimeout(() => { if (document.hidden || !peek.hidden || body.classList.contains('open')) again(); else if (at < list.length - 1) go(at + 1); else pause(); }, 3600 + Math.min(8000, list[at].text.length * 150)); };

  // 镜头
  const edge = () => { const [l, r] = m.sides(); const pad = tiles.size && !tall ? 100 : 60; /* 旁边留点地方给小图 */ return { l: l + pad, r: innerWidth - r - pad, t: hand() ? 110 : 150, b: innerHeight - room() - 30 }; }, xy = p => m.project(p.x, p.mesh ? p.y : Math.max(0, m.ground(p.x, p.z)) + 1, p.z);
  const seen = p => { const [x, y, z] = xy(p), e = edge(); return z < 1 && x > e.l && x < e.r && y > e.t && y < e.b; };
  // 把几处一起放进画面，不比 least 更近。over 是最远也装不下时差几倍
  const frame = (ps, least, most = FAR) => { const f = k => { const v = ps.map(p => p[k]); return [Math.min(...v), Math.max(...v)]; }, [x0, x1] = f('x'), [z0, z1] = f('z'), e = edge(), w = Math.max(160, e.r - e.l), h = Math.max(120, e.b - e.t), far = Math.max(x1 - x0, z1 - z0), pol = far > 900 ? .55 : .75, need = Math.max(least, (x1 - x0) * innerHeight / (.689 * w), (z1 - z0) * innerHeight / (.689 * h)) * 1.1; return { x: (x0 + x1) / 2, z: (z0 + z1) / 2, dist: Math.min(most, need), pol, az: 0, up: 0, over: need / most }; };
  const base = p => /region|sea/.test(p.kind) ? 560 : Math.max(380, (p.r || 13) * 10), one = ps => ps.length > 1 ? frame(ps, 380) : { x: ps[0].x, z: ps[0].z, dist: base(ps[0]), pol: .8, az: 0, up: 0 };
  const whole = () => { const ps = list.flatMap(spots); return ps.length ? frame(ps, 520, m.far) : null; };
  // 这一站走的是哪段路：从哪到哪。没挪地方、有一头不在图上就是 null
  const legOf = s => { const a = s.k > 0 && main(of(s.i, s.k - 1)), b = main(s); return a && b && a !== b ? [a, b] : null; };
  // 这段路的画面。线弯出去的那一截也装下；近处不凑太近，前后几段看着才连得上
  const scene = s => { const l = legOf(s); if (!l) return spots(s).length ? near(s) : null; const way = line.bend(...l, s.i, s.k); return frame([...l, ...[.25, .5, .75].map(t => { const [x, , z] = way(t); return { x, z }; })], Math.max(420, base(l[1]) * .9)); };
  // 从小图上下来、刚出场：没有来路可看，就推近他到的这一带
  const near = s => { const ps = spots(s); return ps.length > 1 ? one(ps) : { ...one(ps), dist: Math.max(800, base(ps[0]) * 1.8), pol: .75 }; };
  // 停下来看这一站时的镜头：从头打开是整章，别处是这一段路走完的样子
  const still = () => { const s = list[at]; return at === 0 ? whole() : settle(scene(s), s); }, settle = (c, s) => { const b = main(s); if (!c || !b) return c; const k = c.over > 1 ? 1 : .3; return { ...c, x: mix(c.x, b.x, k), z: mix(c.z, b.z, k) }; };
  const wide = d => d * .689 * Math.min(1.5, m.vw.w / m.vw.h), V = () => (tall ? .9 : .68) * .6;
  // 一段路怎么拍：先去 from（t0 秒），人在 lag 秒动身，走 go 秒，镜头同时从 from 挪到 to。to 是 null 就是镜头不动
  const film = s => { const l = legOf(s), now = { ...m.cur }, b = main(s), a = s.k > 0 ? main(of(s.i, s.k - 1)) : null; let from = null, to = null, go = 0;
    if (l) { const c = scene(s), k = now.dist / c.dist, ok = l.every(seen) && k > .62 && k < 1.6 && c.over <= 1; from = c.over > 1 ? { ...c, x: l[0].x, z: l[0].z } : ok ? now : c; to = c.over > 1 ? { ...c, x: l[1].x, z: l[1].z } : settle({ ...from, over: 0 }, s); go = clamp(Math.hypot(l[1].x - l[0].x, l[1].z - l[0].z) / wide(from.dist) / .1, ...WALK); }
    else { const c = b ? near(s) : a && one([a]), k = c && now.dist / c.dist; if (c && (b ? !spots(s).every(seen) || k > 1.6 || k < .5 : !seen(a))) from = to = c; go = s.k > 0 && a !== b ? WALK[0] : 0; /* 往小图上走、从小图上下来 */ if (s.k > 0 && !a && !b) go = key(s.stops[0]) === key(of(s.i, s.k - 1).stops[0]) ? 0 : WALK[0]; }
    const arc = from && from !== now ? m.arc(now, from) : null, S = arc ? arc.S * 1.42 : 0, t0 = S < .02 ? 0 : clamp(S / V(), 1, 3.4), lag = t0 * (go ? .75 : 0), sec = Math.max(t0, lag + go, .6);
    const trip = t => { const e = glide(t), [u, z] = arc.at(e); return { x: mix(now.x, from.x, u), z: mix(now.z, from.z, u), dist: now.dist * z, pol: mix(now.pol, from.pol, e), az: mix(now.az, from.az, e), up: 0 }; };
    const track = t => { const q = t * sec, u = go ? soft(clamp((q - lag) / go, 0, 1)) : 1, c = q < t0 ? trip(q / t0) : from; return go ? { ...c, x: c.x + (to.x - from.x) * u, z: c.z + (to.z - from.z) * u, up: 0 } : c; };
    return { to, sec, track: to && track, who: t => go ? soft(clamp((t * sec - lag) / go, 0, 1)) : 1 }; };
  const aim = () => { if (at < 0 || moving) return; const to = still(); if (to) m.fly(to); };

  // 小图
  const thumb = q => { const src = ui.shot(q); if (!src) return el('div', 'shot none', icon('question')); const i = el('img', 'shot'); i.src = src; i.alt = ''; i.onerror = () => i.replaceWith(icon('cube')); return i; };
  const lay = () => { names = new Set(list.flatMap(s => s.stops.flatMap(q => [q.id, q.at])).filter(Boolean)); tiles = new Map(); for (const s of list) for (const q of lost(s)) if (!q.none && !tiles.has(key(q))) { const b = btn('tile', tr(ui.label(q)) + tr('，') + tr(ui.where(q)), () => open(q), thumb(q), el('span', '', ui.label(q))); b.sky = aloft(q); tiles.set(key(q), b); } dock.replaceChildren(...tiles.values()); dock.hidden = !tiles.size; body.classList.toggle('docked', tiles.size > 0); seats = new Map(); for (const b of tiles.values()) { b.w = b.offsetWidth; b.h = b.offsetHeight; b.hidden = true; } };
  // 一次最多放几张。先放每个人现在在的、刚离开的，再是接下来要去的，最后是走过的
  const near4 = n => { const out = new Set(), add = s => { for (const q of s ? lost(s) : []) if (!q.none && out.size < n) out.add(key(q)); }, s = list[Math.max(0, at)]; add(s); add(of(s.i, s.k - 1)); groups.forEach((g, i) => { if (only == null || only === i) add(of(i, Math.max(0, T[i]))); }); for (let j = at + 1; j < list.length; j++) add(list[j]); for (let j = at - 1; j >= 0; j--) add(list[j]); return out; };
  const field = () => [tall ? 6 : ui.left() + 12, hand() ? 46 : 14, innerWidth - (tall ? 6 : 12), innerHeight - (hand() ? tale.offsetHeight : 20)], high = p => p.mesh ? p.y : Math.max(0, m.ground(p.x, p.z)) + 1, box4 = e => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; };
  // 按镜头停下来以后的画面排一次。seats 记的是离哪个地方（p）多远：地图动，小图跟着动；o 慢慢变成 to
  const seat = cut => { if (at < 0 || !tiles.size) return; adrift = 0; const now = list[at], want = near4(hand() ? 4 : 7), see = m.foresee(m.goal), spot = p => see(p.x, high(p), p.z), T2 = steps(at), here = new Map(), W = innerWidth, H = innerHeight, on = ([x, y, z], e = 0) => z < 1 && x > -e && x < W + e && y > -e && y < H + e;
    const g = document.createRange(); g.selectNodeContents(document.querySelector('#head h1')); const nc = document.querySelector('#compass'); north = nc?.checkVisibility() ? box4(nc) : null; const hard = [box4(g), ...[box, tale.querySelector('.words'), nc].filter(e => e?.checkVisibility()).map(box4)], things = [], lines = [];
    groups.forEach((g, i) => { if (only != null && only !== i) return; const s = of(i, Math.max(0, T2[i])), p = main(s); if (!p) { const k = key(s.stops[0]); here.set(k, (here.get(k) || 0) + 1); return; } const [x, y, z] = spot(p); if (z < 1) hard.push([x - 26, y - 66, x + 26, y + 10]); });
    for (const p of m.places) if (p.lm && p.x != null && !p.dark) { const q = spot(p); if (on(q, 90)) { things.push({ x: q[0], y: q[1], r: Math.min(90, Math.abs(see(p.x + p.r, high(p), p.z)[0] - q[0]) * .9) }); if (names.has(p.id)) { const y = see(p.x, p.top || high(p), p.z)[1] - 15, w = tr(p.name).length * 8 + 8; things.push({ x: q[0] - w / 2, y, r: 14 }, { x: q[0] + w / 2, y, r: 14 }); } } }
    const items = new Map(); for (const k of want) { const b = tiles.get(k), w = seats.get(k), n = here.get(k) || 0, from = w && (w.p ? spot(w.p) : [W / 2, H / 2, 0]); items.set(k, { key: k, w: Math.max(b.w, n > 1 ? n * 40 + 12 : 0), h: b.h, head: n ? hand() ? 38 : 46 : 0, up: b.sky, links: [], was: from && from[2] < 1 ? [from[0] + w.to[0], from[1] + w.to[1]] : null }); }
    for (const s of list) { const p = main(s), a = of(s.i, s.k - 1); if (!a) continue; const q = main(a), hot = s === now ? 1.6 : 1; if (p && q) { if (p !== q) { const way = line.bend(q, p, s.i, s.k); lines.push(Array.from({ length: 33 }, (_, j) => see(...way(j / 32))).filter(v => on(v))); } continue; }
      const link = (s, p, o) => { const it = !main(s) && items.get(key(s.stops[0])); if (!it) return; if (p) { const v = spot(p); if (v[2] < 1) it.links.push({ x: v[0], y: v[1], r: 10, w: on(v) ? hot : hot * .3, p }); } else if (key(o.stops[0]) !== it.key && items.has(key(o.stops[0]))) it.links.push({ key: key(o.stops[0]), w: hot }); }; link(s, q, a); link(a, p, s); }
    const got = place([...items.values()], { box: field(), hard, things, lines });
    // 记成离最近那个相连的地方多远；只连着别的小图的，就跟着那张小图的地方
    const root = (k, seen = new Set()) => { seen.add(k); const it = items.get(k), [x, y] = got.get(k), ps = it.links.filter(l => l.p).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y)); if (ps.length) return ps[0].p; for (const l of it.links) if (l.key != null && !seen.has(l.key)) { const p = root(l.key, seen); if (p) return p; } return null; };
    for (const [k, b] of tiles) { const c = got.get(k), was = seats.get(k); b.hidden = !c; if (!c) { seats.delete(k); continue; } const p = root(k), v = p ? spot(p) : [W / 2, H / 2], to = [c[0] - v[0], c[1] - v[1]]; let o = [...to]; if (!cut && was?.x != null) { const n = p ? m.project(p.x, high(p), p.z) : [W / 2, H / 2, 0]; if (n[2] < 1) o = [was.x - n[0], was.y - n[1]]; } seats.set(k, { p, to, o, x: was?.x, y: was?.y, head: items.get(k).head }); } ride(0); };
  // 每一帧：小图跟着它挨着的地方走，出了画面就停在边上
  const ride = dt => { if (at < 0 || !seats.size) return; if (adrift && !m.flying && (adrift += dt) > .5) { seat(); return; } const f = 1 - Math.exp(-dt * 4), z = field(); for (const [k, s] of seats) { const b = tiles.get(k), v = s.p ? m.project(s.p.x, high(s.p), s.p.z) : [innerWidth / 2, innerHeight / 2, 0]; for (const i of [0, 1]) s.o[i] += (s.to[i] - s.o[i]) * f; if (v[2] < 1) { s.x = clamp(v[0] + s.o[0], z[0] + b.w / 2, z[2] - b.w / 2); s.y = clamp(v[1] + s.o[1], z[1] + b.h / 2 + s.head, z[3] - b.h / 2); /* 跟着镜头走的半路上，也别钻到指南针底下 */ if (north && s.x + b.w / 2 > north[0] - 6 && s.y - b.h / 2 - s.head < north[3] + 6) s.x = north[0] - 6 - b.w / 2; } if (s.x == null) continue; b.style.transform = `translate(${(s.x - b.w / 2).toFixed(1)}px,${(s.y - b.h / 2).toFixed(1)}px)`; } };
  const aloft = q => { const p = m.other.get(q.id) || m.other.get(q.at); return !!p?.on && p.on !== 'lost'; };
  const light = s => { const on = new Set(lost(s).map(key)); for (const [k, b] of tiles) b.classList.toggle('now', on.has(k)); };

  // 文字和按钮。去哪里先写出来，发生了什么等人走到再出
  const pic = i => { const g = groups[i], n = g.chars?.find(n => ui.faces[n]) || g.who; return face(n, ui.faces[n]); };
  const draw = () => { const s = list[at]; if (!s) return; const c = COLORS[s.i % 4], end = at === list.length - 1, q = s.stops[0], off = !main(s), note = off ? q.none ? '' : ui.where(q) : ui.mine(s), more = s.stops.slice(1); for (const e of all4) { e.style.setProperty('--c', c); e.style.setProperty('--p', (at + 1) / list.length); }
    const k = (c, label, ico, run, ...w) => btn(c, label, run, icon(ico), ...w), prev = k('prev', '上一站', 'caret-left', () => step(-1)); prev.disabled = at < 1;
    const [label, ico, act] = !end ? ['下一站', 'caret-right', () => step(1)] : ui.next() && only == null ? ['下一章', 'caret-double-right', ui.next()] : groups.length > 1 ? ['回到一起看', 'users-three', () => view(null)] : ['从头再走', 'arrow-counter-clockwise', () => { held = null; playing = true; go(0, true); }], next = k('main', label, ico, act, el('span', '', label));
    const words = el('div', 'words', el('p', 'at', el('i', 'dot'), q.none ? el('b', 'name', s.name) : btn('name', '', () => open(q), s.name), el('span', 'who', s.who), note ? btn('note', '', () => open(q), icon('map-pin'), note) : '', ...more.map(q => btn('note', '', () => open(q), icon('map-pin'), tr`还有${ui.label(q)}`))), el('p', 'text', s.text));
    const people = groups.length > 1 ? el('div', 'who', k('together', '大家一起看', 'users-three', () => view(null)), ...groups.map((g, i) => { const b = btn('', tr`只跟着${g.who}`, () => view(i), pic(i)); b.style.setProperty('--c', COLORS[i % 4]); b.setAttribute('aria-pressed', i === only); return b; })) : ''; people && people.firstChild.setAttribute('aria-pressed', only == null);
    const auto = playing ? k('auto', '暂停', 'pause', () => pause(true), el('span', '', '暂停')) : k('auto', '自动播放', 'play', play, el('span', '', '自动播放')), tools = [k('', '复制这一站的链接', 'link-simple', () => { pause(true); ui.share(); }), k('', ui.name(), 'list-dashes', ui.whole), k('', '不走了', 'x', ui.stop)], was = document.activeElement?.title;
    if (hand()) { box.replaceChildren(people, auto, ...tools); tale.replaceChildren(prev, words, next); } else { box.replaceChildren(people, auto, prev, next, ...tools); tale.replaceChildren(words); } body.classList.toggle('hand', hand()); body.style.setProperty('--say', tale.offsetHeight + 'px'); light(s);
    if (was && document.activeElement === body) [...box.querySelectorAll('button'), ...tale.querySelectorAll('button')].find(b => b.title === was && !b.disabled)?.focus({ preventScroll: true }); }; // 按钮每换一站重做一次，键盘的焦点留在同一个按钮上

  // 点地名或小图：这是哪里，这一站的剧情画面也放在这里，不点就不出来
  const scenery = q => { const s = list[at], src = s?.stops.includes(q) && ui.pic(s); if (!src) return ''; const i = el('img', 'scene'); i.src = src; i.alt = ''; i.onerror = () => i.remove(); return i; };
  const open = q => { pause(true); peek.replaceChildren(btn('x', '关闭', close, icon('x')), scenery(q), ...ui.peek(q, close)); peek.hidden = false; body.classList.add('peeking'); peek.querySelector('button')?.focus({ preventScroll: true }); }, close = () => { peek.hidden = true; body.classList.remove('peeking'); };
  const steps = k => groups.map((_, i) => { let t = -1; for (let j = 0; j <= k; j++) if (list[j].i === i) t = list[j].k; return t; });
  const go = (k, cut) => { const s = list[k]; if (!s) return; close(); rest(); const me = ++run, ahead = !cut && k === at + 1; m.land(); at = k; T = steps(k); line.pose(only, T, s); draw(); ui.moved(); ui.at();
    const done = () => { if (me !== run) return; moving = false; T[s.i] = s.k; tale.classList.remove('away'); again(); };
    if (cut === 'still') { const to = still(); if (to) m.go(to); m.settle(); done(); seat(true); return; }
    if (!ahead) { done(); const to = still(); if (to) m.fly(to, { least: 1.4 }); seat(cut); return; }
    const f = film(s); moving = true; if (s.k > 0) T[s.i] = s.k - 1; tale.classList.add('away'); m.fly(f.to, { sec: f.sec, track: f.track || (() => ({})), each: (t, end) => { if (me !== run) return; if (s.k > 0) T[s.i] = s.k - 1 + f.who(t); if (end) done(); } }); seat(); };
  // 往前往后一站。人还在走时再点“下一站”，就直接走到
  const step = d => { pause(true); if (d > 0 && moving) m.land(); else go(at + d); };
  // 换看法：i 是只跟着第几拨，null 是一起看。尽量停在同一站
  const view = (i, n) => { pause(true); const s = n ?? list[at]; only = i; list = i == null ? order.map(j => stations[j]) : stations.filter(s => s.i === i); at = -1; T = groups.map(() => -1); lay(); let k = list.indexOf(s); if (k < 0) { const seenAt = order.indexOf(stations.indexOf(s)); k = Math.max(0, list.findLastIndex(q => order.indexOf(stations.indexOf(q)) <= seenAt)); } go(k, true); };
  // hand 是人自己停的：记住，标完位置回到同一章时不接着放
  const pause = hand => { if (hand) held = groups; if (!playing) return; playing = false; rest(); draw(); }, play = () => { held = null; playing = true; if (moving) draw(); else if (at === list.length - 1) go(0, true); else go(at + 1); };
  tale.onclick = e => { if (hand() && !e.target.closest('button')) tale.querySelector('.main').click(); }; addEventListener('resize', () => { if (at >= 0) { draw(); for (const b of tiles.values()) { const h = b.hidden; b.hidden = false; b.w = b.offsetWidth; b.h = b.offsetHeight; b.hidden = h; } ui.moved(); seat(); } });
  m.pickPawn = i => { if (at < 0) return; view(only === i && groups.length > 1 ? null : i); };
  // 小图在屏幕上的哪里：虚线从正中间接出去，被小图盖住一截，看着就是从边上出来的；dx、dy 是人站的地方，在小图上沿
  m.tile = q => { const k = key(q), s = seats.get(k), b = s && tiles.get(k); return !b || dock.hidden || s.x == null ? null : { c: [s.x, s.y, b.h / 2 + 4], x: s.x, y: s.y, dx: 0, dy: 14 - b.h / 2, dir: 0, on: true }; };
  const room = () => tale.offsetHeight + (hand() ? 0 : box.offsetHeight + 20);
  return { get on() { return at >= 0; }, get playing() { return playing; }, get moving() { return moving; }, get now() { return list[at]; }, get at() { return at; }, get only() { return only; }, get count() { return list.length; }, get places() { return at < 0 ? null : names; }, get peeking() { return !peek.hidden; }, go, step, view, play, pause, open, close, redraw: draw, aim, room, seat, ride,
    // 现在停在第几站：mark 写进网址，一起看是“~第几个”，只跟一拨人是“@第几站”，编号都从 1 开始
    get mark() { return at < 0 ? '' : only == null ? at ? '~' + (at + 1) : '' : '@' + (stations.indexOf(list[at]) + 1); },
    // gs：[{who, chars, stops}]，all：每一站 {i 第几拨, k 第几步, stops 这一站的几个地方, who, name, text}，seq：按剧情先后的次序，mark：从哪一站开始
    start(gs, all, seq, mark = '', fixed = false) { groups = gs; stations = all; order = seq || all.map((_, i) => i); moving = false; if (!all.length) return; for (const e of [box, tale]) e.hidden = false; body.classList.add('walking'); const [, kind, n] = /^([@~])(\d+)$/.exec(mark) || [], j = clamp(+n - 1 || 0, 0, all.length - 1), first = kind === '@' || gs.length < 2 ? all[j] : all[order[j]]; only = kind === '@' || gs.length < 2 ? first.i : null; /* 指定了某个人的某一站，是要看那一站，不往下放 */ playing = !fixed && kind !== '@' && held !== gs; list = only == null ? order.map(i => all[i]) : all.filter(s => s.i === only); at = -1; T = gs.map(() => -1); lay(); m.far = tall ? 4300 : 0; /* 竖屏窄，横跨半个地球的几章要退得比平时更远才装得下 */ go(list.indexOf(first), fixed ? 'still' : true); },
    // fresh 是读者自己不走了：下次打开同一章，照样自动播放
    stop(fresh) { if (fresh) held = null; run++; rest(); m.land(); at = -1; list = []; playing = moving = false; m.far = 0; for (const e of all4) e.hidden = true; tale.classList.remove('away'); body.classList.remove('walking', 'docked', 'peeking', 'hand'); },
    // 自己动了地图：自动播放停下，镜头交给他，人照样走完
    free() { if (at >= 0) { pause(true); adrift = 1e-3; } } };
}
