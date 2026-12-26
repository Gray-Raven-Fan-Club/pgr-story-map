// 沿着路线走。几个人的头像像棋子一样立在同一张图上，按剧情里的先后一个一个往前走；点一个人，就只跟着他走。
//   打开就自动播放；点了上一站、下一站、头像、小图，或者动了地图，就停下来由人自己点。人先走，走到了再出那里发生的事；走到一半再点一下，就直接走到。
//   地图一直占满屏幕。文字是底下的一两行字幕（#tale），没有底板；电脑上操作条（#walk）在字幕下面，手机上缩在右上角。
//   图上没有的地方，是贴着屏幕四边的小图（#dock），虚线从那里接到地图上，人就站在小图旁边。小图不跟着地图动，免得让人以为它就在底下那个位置。
//   电脑上放左右两边和上边，天上的放上边；手机横着放左右，竖着放上下。一次放不下的，只放眼下用得着的几处。
// 分镜：打开时先看整章的线，然后一段路一个镜头。先把这段路的两头都让进画面，人再动身，镜头跟着往他要去的地方慢慢挪；两头本来就看得清，镜头就不先动。
//   飞的弧线见 engine.mjs 的 arc（van Wijk 和 Nuij），快慢两头加减速、中间匀速。
import { el, btn, icon, face, small, tall, tr } from '../shared/shell.mjs';
import { COLORS } from './trail.mjs';
import { clamp } from './engine.mjs';
const mix = (a, b, t) => a + (b - a) * t, soft = t => t * t * (3 - 2 * t), glide = t => { const r = .22, v = 1 / (1 - r); return t < r ? v * t * t / 2 / r : t > 1 - r ? 1 - v * (1 - t) ** 2 / 2 / r : v * (t - r / 2); };
const FAR = 2600, WALK = [3, 6]; // 镜头最远退到哪；一段路走几秒

// ui：faces 头像；shot(s) 小图；where(s) 不在图上时怎么说；peek(s, close) 点小图开的卡片里放什么；whole() 看整章；next() 下一章；stop() 不走了；moved() 重新算画面让出多少；pic(s) 这一站的剧情画面；share() 复制这一站的链接；at() 换了一站；label(s) 小图上的地名
export function walk({ m, line, ui }) {
  const body = document.body, put = (t, id, c = '') => { const e = body.appendChild(el(t, c)); e.id = id; e.hidden = true; return e; }, box = put('section', 'walk', 'sheet'), tale = put('div', 'tale'), dock = put('div', 'dock'), peek = put('aside', 'peek', 'sheet'), all4 = [box, tale, dock, peek]; box.setAttribute('aria-label', tr('沿路线走')); tale.setAttribute('aria-live', 'polite'); peek.setAttribute('role', 'dialog');
  // stations 是所有的站，一拨人挨着一拨人；order 是按剧情先后排的次序；list 是现在这种看法要走的站；only 是只跟着第几拨，null 是一起看；T 是每一拨走到了第几步
  let groups = [], stations = [], order = [], list = [], only = null, at = -1, T = [], playing = false, timer = 0, moving = false, tiles = new Map(), seats = new Map(), full = false, plan = '', held = null, run = 0, names = new Set();
  const hand = () => small || tall, main = s => line.placed(s.stops[0]) || s.stops.map(line.placed).find(Boolean) || null, spots = s => s.stops.map(line.placed).filter(Boolean), lost = s => s.stops.filter(q => !line.placed(q)), key = q => line.keyOf(q), of = (i, k) => stations.find(s => s.i === i && s.k === k);
  const rest = () => { clearTimeout(timer); timer = 0; };
  // 自动播放：走到了，留够读完这段字的时间再走
  const again = () => { rest(); if (playing && !moving) timer = setTimeout(() => { if (document.hidden || !peek.hidden || body.classList.contains('open')) again(); else if (at < list.length - 1) go(at + 1); else pause(); }, 3600 + Math.min(8000, list[at].text.length * 150)); };

  // 镜头
  const edge = () => { const [l, r] = m.sides(); return { l: l + 60, r: innerWidth - r - 60, t: many('top') ? Math.max(...[...seats].filter(([, s]) => s.side === 'top').map(([k]) => tiles.get(k).getBoundingClientRect().bottom)) + 76 : hand() ? 96 : 150, b: innerHeight - room() - 30 }; }, xy = p => m.project(p.x, p.mesh ? p.y : Math.max(0, m.ground(p.x, p.z)) + 1, p.z);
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
  const lay = () => { names = new Set(list.flatMap(s => s.stops.flatMap(q => [q.id, q.at])).filter(Boolean)); tiles = new Map(); for (const s of list) for (const q of lost(s)) if (!q.none && !tiles.has(key(q))) { const b = btn('tile', tr(ui.label(q)) + tr('，') + tr(ui.where(q)), () => open(q), thumb(q), el('span', '', ui.label(q))); b.sky = q; tiles.set(key(q), b); } dock.replaceChildren(...tiles.values()); dock.hidden = !tiles.size; body.classList.toggle('docked', tiles.size > 0); seats = new Map(); plan = ''; seat(); };
  // 四边各放得下几个，第 j 个（一共 n 个）放在哪。同一边的匀着排开
  const many = side => { let n = 0; for (const s of seats.values()) n += s.side === side; return n; };
  const sides = () => { const W = innerWidth, H = innerHeight, t = [...tiles.values()], w = Math.max(...t.map(b => b.offsetWidth), 78), h = Math.max(...t.map(b => b.offsetHeight), 60), gap = hand() ? 6 : 22, say = tale.offsetHeight, fit = (a, z, s) => Math.max(0, Math.floor((z - a + gap) / (s + gap))), even = (a, z, s, j, n) => { const step = Math.min((z - a - s * n) / n, s * 1.4) + s; return (a + z) / 2 + (j - (n - 1) / 2) * step - s / 2; };
    const row = (side, a, z, y, most) => ({ side, n: Math.min(most, fit(a, z, w)), put: (b, j, n) => { b.style.left = even(a, z, w, j, n) + 'px'; b.style.top = side === 'top' ? y + 'px' : ''; b.style.bottom = side === 'top' ? '' : y; } }), col = (side, x, a, z) => ({ side, n: Math.min(3, fit(a, z, h)), put: (b, j, n) => { b.style.left = x + 'px'; b.style.top = even(a, z, h, j, n) + (h - b.offsetHeight) / 2 + 'px'; b.style.bottom = ''; } });
    if (tall) return [row('top', 8, W - 8, 88, 3), row('bottom', 8, W - 8, 'calc(var(--say) + 4px)', 3)];
    if (hand()) return [col('left', 12, 50, H - say), col('right', W - 12 - w, 50, H - say)];
    const g = document.createRange(), l = ui.left(), side = (W - l - tale.offsetWidth) / 2 > w + 90, z = side ? H - 24 : H - say - box.offsetHeight - 40; g.selectNodeContents(document.querySelector('#head h1'));
    return [row('top', l + 28 + g.getBoundingClientRect().width + 40, W - 150, 18, 3), col('left', l + 22, 110, z), col('right', W - 22 - w, 130, z)]; };
  // 一次放不下时先放哪些：每个人现在在的、刚离开的，再是接下来要去的，最后是走过的
  const near4 = n => { const out = new Set(), add = s => { for (const q of s ? lost(s) : []) if (!q.none && out.size < n) out.add(key(q)); }, s = list[Math.max(0, at)]; add(s); add(of(s.i, s.k - 1)); groups.forEach((g, i) => { if (only == null || only === i) add(of(i, Math.max(0, T[i]))); }); for (let j = at + 1; j < list.length; j++) add(list[j]); for (let j = at - 1; j >= 0; j--) add(list[j]); return out; };
  // 谁坐哪边：天上的放上边；其余按他前后去的地方在东在西分到两边，同一边从北往南排，虚线少交叉
  const seat = () => { if (!tiles.size) return; const S = sides(), cap = S.reduce((a, s) => a + s.n, 0), sign = S.map(s => s.side + s.n).join(); full = tiles.size > cap; const want = full ? near4(cap) : new Set(tiles.keys());
    if (sign !== plan) { plan = sign; seats = new Map(); const at0 = new Map(), all = []; for (const s of list) { const ps = [-1, 1].map(d => of(s.i, s.k + d)).map(q => q && main(q)).filter(Boolean); all.push(...spots(s)); for (const q of lost(s)) if (want.has(key(q))) at0.set(key(q), [...at0.get(key(q)) || [], ...ps]); }
      const mean = (ps, k) => ps.length ? ps.reduce((a, p) => a + p[k], 0) / ps.length : null, mid = { x: mean(all, 'x') || 0, z: mean(all, 'z') || 0 }, seated = [...want].map(k => ({ k, x: mean(at0.get(k) || [], 'x') ?? mid.x, z: mean(at0.get(k) || [], 'z') ?? mid.z, sky: aloft(tiles.get(k).sky) })), by = {}; for (const s of S) by[s.side] = []; const room = Object.fromEntries(S.map(s => [s.side, s.n]));
      const rest = seated.filter(t => !(t.sky && by.top && by.top.length < room.top && by.top.push(t))), [a, b] = tall ? ['top', 'bottom'] : ['left', 'right'], ax = tall ? 'z' : 'x'; rest.sort((p, q) => p[ax] - q[ax]);
      let na = rest.length === 1 && !tall ? +(rest[0].x <= mid.x) : tall ? Math.floor(seated.length / 2) - by.top.length : Math.round(rest.length / 2); na = clamp(na, Math.max(0, Math.min(rest.length - room[b], room[a] - by[a].length)), room[a] - by[a].length); by[a].push(...rest.splice(0, na)); by[b].push(...rest.splice(0, room[b])); if (by.top) by.top.push(...rest);
      for (const s of S) by[s.side].sort((p, q) => /top|bottom/.test(s.side) ? p.x - q.x : p.z - q.z).forEach((t, j) => seats.set(t.k, { side: s.side, j })); }
    else if (full) { for (const k of seats.keys()) if (!want.has(k)) seats.delete(k); const free = S.flatMap(s => Array.from({ length: s.n }, (_, j) => ({ side: s.side, j }))).filter(q => ![...seats.values()].some(s => s.side === q.side && s.j === q.j)); for (const k of want) if (!seats.has(k)) seats.set(k, free.shift()); }
    const n = Object.fromEntries(S.map(s => [s.side, full ? s.n : many(s.side)])); for (const [k, b] of tiles) { const q = seats.get(k); b.hidden = !q; if (q) S.find(s => s.side === q.side).put(b, q.j, n[q.side]); } };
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
  const go = (k, cut) => { const s = list[k]; if (!s) return; close(); rest(); const me = ++run, ahead = !cut && k === at + 1; m.land(); at = k; T = steps(k); line.pose(only, T, s); draw(); if (full) seat(); ui.moved(); ui.at();
    const done = () => { if (me !== run) return; moving = false; T[s.i] = s.k; tale.classList.remove('away'); again(); };
    if (cut === 'still') { const to = still(); if (to) m.go(to); m.settle(); done(); return; }
    if (!ahead) { done(); const to = still(); if (to) m.fly(to, { least: 1.4 }); return; }
    const f = film(s); moving = true; if (s.k > 0) T[s.i] = s.k - 1; tale.classList.add('away'); m.fly(f.to, { sec: f.sec, track: f.track || (() => ({})), each: (t, end) => { if (me !== run) return; if (s.k > 0) T[s.i] = s.k - 1 + f.who(t); if (end) done(); } }); };
  // 往前往后一站。人还在走时再点“下一站”，就直接走到
  const step = d => { pause(true); if (d > 0 && moving) m.land(); else go(at + d); };
  // 换看法：i 是只跟着第几拨，null 是一起看。尽量停在同一站
  const view = (i, n) => { pause(true); const s = n ?? list[at]; only = i; list = i == null ? order.map(j => stations[j]) : stations.filter(s => s.i === i); at = -1; T = groups.map(() => -1); lay(); let k = list.indexOf(s); if (k < 0) { const seenAt = order.indexOf(stations.indexOf(s)); k = Math.max(0, list.findLastIndex(q => order.indexOf(stations.indexOf(q)) <= seenAt)); } go(k, true); };
  // hand 是人自己停的：记住，标完位置回到同一章时不接着放
  const pause = hand => { if (hand) held = groups; if (!playing) return; playing = false; rest(); draw(); }, play = () => { held = null; playing = true; if (moving) draw(); else if (at === list.length - 1) go(0, true); else go(at + 1); };
  tale.onclick = e => { if (hand() && !e.target.closest('button')) tale.querySelector('.main').click(); }; addEventListener('resize', () => { if (at >= 0) { draw(); seat(); ui.moved(); } });
  m.pickPawn = i => { if (at < 0) return; view(only === i && groups.length > 1 ? null : i); };
  // 小图在屏幕上的哪里：x、y 是虚线接上去的那一点，dx、dy 是人站的地方离那一点多远，dir 是几个人往哪边排
  m.tile = q => { const s = seats.get(key(q)), b = s && tiles.get(key(q)); if (!b || dock.hidden) return null; const r = b.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, half = hand() ? 22 : 26, c = [x, y, r.height / 2 + 4]; return s.side === 'left' ? { c, x: r.right, y, dx: half + 6, dy: half + 12, dir: 1 } : s.side === 'right' ? { c, x: r.left, y, dx: -half - 6, dy: half + 12, dir: -1 } : s.side === 'top' ? { c, x, y: r.bottom, dx: 0, dy: half * 2 + 16, dir: 0 } : { c, x, y: r.top + 4, dx: 0, dy: 0, dir: 0, on: true }; };
  const room = () => tale.offsetHeight + (hand() ? many('bottom') ? 138 : 0 : box.offsetHeight + 20);
  return { get on() { return at >= 0; }, get playing() { return playing; }, get moving() { return moving; }, get now() { return list[at]; }, get at() { return at; }, get only() { return only; }, get count() { return list.length; }, get places() { return at < 0 ? null : names; }, get peeking() { return !peek.hidden; }, go, step, view, play, pause, open, close, redraw: draw, aim, room, seat, top: () => many('top') ? 76 : 0, side: d => { const s = ['left', 'right'][d]; return many(s) ? Math.max(...[...seats].filter(([, q]) => q.side === s).map(([k]) => tiles.get(k).offsetWidth)) + (hand() ? 12 : 22) : 0; },
    // 现在停在第几站：mark 写进网址，一起看是“~第几个”，只跟一拨人是“@第几站”，编号都从 1 开始
    get mark() { return at < 0 ? '' : only == null ? at ? '~' + (at + 1) : '' : '@' + (stations.indexOf(list[at]) + 1); },
    // gs：[{who, chars, stops}]，all：每一站 {i 第几拨, k 第几步, stops 这一站的几个地方, who, name, text}，seq：按剧情先后的次序，mark：从哪一站开始
    start(gs, all, seq, mark = '', fixed = false) { groups = gs; stations = all; order = seq || all.map((_, i) => i); moving = false; if (!all.length) return; for (const e of [box, tale]) e.hidden = false; body.classList.add('walking'); const [, kind, n] = /^([@~])(\d+)$/.exec(mark) || [], j = clamp(+n - 1 || 0, 0, all.length - 1), first = kind === '@' || gs.length < 2 ? all[j] : all[order[j]]; only = kind === '@' || gs.length < 2 ? first.i : null; /* 指定了某个人的某一站，是要看那一站，不往下放 */ playing = !fixed && kind !== '@' && held !== gs; list = only == null ? order.map(i => all[i]) : all.filter(s => s.i === only); at = -1; T = gs.map(() => -1); lay(); m.far = tall ? 4300 : 0; /* 竖屏窄，横跨半个地球的几章要退得比平时更远才装得下 */ go(list.indexOf(first), fixed ? 'still' : true); },
    // fresh 是读者自己不走了：下次打开同一章，照样自动播放
    stop(fresh) { if (fresh) held = null; run++; rest(); m.land(); at = -1; list = []; playing = moving = false; m.far = 0; for (const e of all4) e.hidden = true; tale.classList.remove('away'); body.classList.remove('walking', 'docked', 'peeking', 'hand'); },
    // 自己动了地图：自动播放停下，镜头交给他，人照样走完
    free() { if (at >= 0) pause(true); } };
}
