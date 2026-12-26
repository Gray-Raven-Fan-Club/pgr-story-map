// 玩家自己标位置：选一个地点，选好在哪张图，在图上点出觉得它该在的位置，它的模型就立到那里。
// 正文没写在哪里的、已经在图上的、路线里只有名字的站都能标。已经在图上的，原来那座留在原位，标上“原位置”，标在同一张图上时两处之间连一条线；新立的只是副本，m.byId 里始终是原来那座。
// 每张图是单独的网页，标在哪张图上的就由那张图立出来，这里 on 里只有这一张图上的。换图就是跳到那一页接着标。
// 接上了计票程序（VOTES，构建时给）就是大家一起标：点下去算一票，大家马上看到，地图上立的是票最多的那处，见 crowd.mjs 和 votes.mjs。没接上就和下面说的一样。
// 只存在这个浏览器里（localStorage）。要给别人看就复制链接，或者复制成文字贴到群里，写法都在 marks-text.mjs。
import { el, btn, icon, copy, say, look, small, tall, GROUP, tr, finds } from '../shared/shell.mjs';
import { MAPS, MARKED, bid } from '../shared/maps.mjs';
import { clamp } from './engine.mjs';
import { LOCKED, pin, inside, read, write, km, near, full, text, on as mapOf } from './marks-text.mjs';
import { crowd } from './crowd.mjs';
import { voting } from './votes-ui.mjs';
const KEY = 'pgr-map-marks', INK = { night: ['#ffd83a', 'rgba(5,9,22,.8)'], sand: ['#fff', 'rgba(9,24,26,.75)'], paper: ['#0a0b0d', 'rgba(255,255,255,.95)'] }[look];
const page = (k, h) => location.origin + MAPS[k][1] + '#' + h, leaf = (k, h) => { location.href = page(k, h); };
// 副本从原来那座抄这几样；模型、位置、换到了哪一处都是它自己的。
const SAME = ['name', 'full', 'kind', 'desc', 'first', 'lm', 'turn', 'k', 'light', 'dim', 'lift', 'stage', 'note'];

// all：能标的地点，见 marks-text.mjs 的 places。ui 是地图那边给的几样东西：names 文字层，card 开卡片，closed 关掉现在开着的，room 给卡片让位，back 回到路线的那一站。
export function marking({ m, all, dark: hidden, visible, ui }) {
  const mine = new Map(), on = new Map(), known = id => all.has(id), spot = id => all.get(id).at, here = id => spot(id) && mapOf(spot(id)) === bid ? m.byId.get(id) : null, dark = id => hidden(all.get(id).data); let theirs = null, placing = null, back = '';
  const load = () => { try { const got = read(localStorage.getItem(KEY) || '', known); mine.clear(); for (const [id, ...at] of got) mine.set(id, at); } catch { /* 存不了就只管这一次 */ } }; load();
  // 别的标签页里标了、或者按后退回到这一页时，这里记着的可能是旧的
  const fresh = () => { load(); sync(); }; addEventListener('storage', e => { if (e.key === KEY || e.key === null) fresh(); }); addEventListener('pageshow', e => { if (e.persisted) fresh(); });
  const save = () => { try { mine.size ? localStorage.setItem(KEY, write(rows(mine))) : localStorage.removeItem(KEY); } catch { say('这个浏览器不让存，关掉网页就没了'); } }, rows = of => [...of].map(([id, a]) => [id, ...a]);
  const bar = document.body.appendChild(el('div', 'sheet')); bar.id = 'marking'; bar.hidden = true; bar.setAttribute('role', 'status');
  const tell = (...k) => { bar.replaceChildren(...k); bar.hidden = !k.length; };
  const calm = () => { if (placing || polls?.on) { if (!placing) tell(); return; } if (theirs) tell(el('span', '', '这是别人标的位置'), ...others([...theirs.values()]).map(k => btn('', '', () => leaf(k, write(rows(theirs))), tr`去看${MAPS[k][0]}上的`)), btn('main', '', keep, '存成我的'), btn('', '', drop, '关掉')); else tell(); }, others = list => MARKED.filter(k => k !== bid && list.some(at => mapOf(at) === k));

  // 大家一起投的。自己投过的，图上就只看大家的结果；连不上、投票停了、以前标了还没投的，照旧立自己标的
  const FIXED = '正文写明了经纬度，这里不投票'; let polls = null; const people = VOTES ? crowd(VOTES, { known: id => known(id) && !LOCKED.has(id), fail: say, changed: (ids, now) => { if (!polls) return; if (now) for (const id of ids) polls.fresh(id); sync(); polls.redraw(ids); } }) : null, lead = id => { const s = people?.of(id), c = s && s.c.find(c => c.id === s.lead); return c ? { ...c, stand: s.stand } : null; };
  // 该立着哪些：别人的盖过自己的。已经立对的不动，挪了位置的重新立。
  const sync = () => { const need = new Map(), won = new Map(); for (const id of all.keys()) { const o = here(id); if (o) delete o.tally; } if (people) for (const id of people.all.keys()) { const c = lead(id); if (!c || mapOf(c.at) !== bid || dark(id)) continue; const o = here(id); if (o && near(spot(id), c.at)) { o.tally = tr` · ${c.n} 票`; continue; } if (spot(id) && !c.stand) continue; /* 票还不够，原来的位置先不动，新标的由 polls 画一个小点。原来就没位置的，一票就立过去 */ need.set(id, c.at); won.set(id, c); }
    // 自己投过的，自己这里就立在自己投的那处，不等票数；撤了又照大家的来。别人看不到这个差别
    own.clear(); if (people && !people.off) for (const id of all.keys()) { const v = people.my(id); if (!v || dark(id) || LOCKED.has(id)) continue; const o = here(id); own.add(id); if (v.at === 'keep' || spot(id) && near(spot(id), v.at)) { need.delete(id); won.delete(id); continue; } if (o) delete o.tally; need.set(id, v.at); won.set(id, { at: v.at, n: 0, stand: true, own: true }); }
    for (const [id, at] of mine) if (!own.has(id)) { need.set(id, at); won.delete(id); } if (theirs) for (const [id, at] of theirs) { need.set(id, at); won.delete(id); } const moved = new Set([...need.keys()].filter(id => !won.has(id))); for (const [id, at] of need) if (mapOf(at) !== bid) need.delete(id);
    for (const [id, p] of on) { const at = need.get(id); if (at && at[0] === p.at[0] && at[1] === p.at[1] && p.their === !!theirs?.has(id) && p.crowd === won.has(id) && p.stand === !!won.get(id)?.stand && p.own === !!won.get(id)?.own && !dark(id)) { if (p.crowd) p.tally = tr` · ${won.get(id).n} 票`; continue; } ui.names.remove(p); m.remove(p); on.delete(id); }
    for (const [id, at] of need) { if (on.has(id) || dark(id)) continue; const old = here(id), src = old || all.get(id).data, their = !!theirs?.has(id), win = won.get(id), own = { ...src, ...src.home }, home = spot(id), [x, z] = at, ground = bid === 'earth';
      // 大小：原来就在这张图上的照原来，别处来的收小一点，免得一座占掉半张图。up 是模型垫高多少，地面和另外几张图量法不一样，不能混用
      const p = { ...Object.fromEntries(SAME.filter(k => own[k] != null).map(k => [k, own[k]])), id, at, ...ground ? { lat: x, lon: z } : { x, z }, old, moved: !!home, r: old ? src.r : Math.min(ground ? 16 : 26, src.r || 16), up: ground === (!!home && mapOf(home) === 'earth') ? own.up : 0, on: bid, sure: 'guess', guess: true, their, crowd: !!win, stand: !!win?.stand, own: !!win?.own, ...win && !win.own ? { tally: tr` · ${win.n} 票` } : { tag: their ? '（别人标的）' : '（你标的）' } };
      p.show = visible(p); on.set(id, p); m.add(p).catch(() => { if (on.get(id) !== p) return; on.delete(id); ui.names.remove(p); say('模型没下来，刷新一下再试'); }); ui.names.add(p); if (old) p.way = way(old, p); }
    for (const id of all.keys()) { const p = here(id); if (p) if (moved.has(id)) p.tag = '（原位置）'; else delete p.tag; }
    // 大家把它投到了别处：平时只留票最多的那处，原来的收起来。点开它，或者正在看路线（路线按正文走）时，原来的还在
    swapped.clear(); if (people) for (const id of people.all.keys()) { const o = here(id), c = lead(id); if (o && c?.stand && !own.has(id) && !dark(id) && !moved.has(id) && !near(spot(id), c.at)) swapped.add(o); } for (const id of own) if (won.get(id)?.own && here(id)) swapped.add(here(id)); };
  const own = new Set(), swapped = new Set(), away = new Set(), seen = (o, v) => { for (const k of [o.mesh, o.base]) if (k) k.visible = v; };
  ui.names.each = () => { for (const o of new Set([...swapped, ...away])) { if (o.gone = swapped.has(o) && !ui.quiet() && (own.has(o.id) || ui.picked()?.id !== o.id && placing !== o.id && polls?.at !== o.id)) { away.add(o); seen(o, false); } /* 模型可能刚下载完，每次都收一遍 */ else if (away.delete(o)) seen(o, o.show !== false); } };

  // 原位置到新位置的连线，画在地名底下。沿途的高低先量好，每帧只投影；两头停在底圈外面，不压着模型。
  const step = (a, b, t) => { const x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t; return [t, x, (m.board ? a.y + (b.y - a.y) * t : Math.max(0, m.ground(x, z))) + 1.5, z]; }, way = (a, b) => { const n = clamp(Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 12), 2, 60); return Array.from({ length: n + 1 }, (_, i) => step(a, b, i / n)); }, edge = p => p.base ? p.r * p.base.scale.x * 1.2 : p.lm ? p.r * .9 : 0;
  ui.names.under = x => { const W = m.vw.w, H = m.vw.h, rise = m.U.uRise.value; x.lineCap = x.lineJoin = 'round';
    polls?.paint(x); for (const p of on.values()) { const a = p.old; if (!a || p.crowd || !visible(p)) continue; const L = Math.hypot(p.x - a.x, p.z - a.z), t0 = edge(a) / L, t1 = 1 - edge(p) / L; if (!(t0 < t1)) continue; const line = new Path2D(); let last = null, tip = null, from = null;
      for (const [, wx, y, wz] of [step(a, p, t0), ...p.way.filter(q => q[0] > t0 && q[0] < t1), step(a, p, t1)]) { const [px, py, z] = m.project(wx, y * rise, wz), q = z < 1 ? [px, py] : null; if (last && q && !(last[0] < 0 && px < 0 || last[0] > W && px > W || last[1] < 0 && py < 0 || last[1] > H && py > H)) { line.moveTo(...last); line.lineTo(...q); } from = last; last = tip = q; }
      if (tip && from) { const u = Math.atan2(tip[1] - from[1], tip[0] - from[0]); if (!p.lm) tip = [tip[0] - Math.cos(u) * 15, tip[1] - Math.sin(u) * 15]; /* 没有模型的，箭头别藏在标记底下 */ for (const d of [2.6, -2.6]) { line.moveTo(...tip); line.lineTo(tip[0] + Math.cos(u + d) * 11, tip[1] + Math.sin(u + d) * 11); } }
      x.strokeStyle = INK[1]; x.lineWidth = 6; x.stroke(line); x.strokeStyle = INK[0]; x.lineWidth = 2.2; x.stroke(line); } };
  // 把几处都放进画面。装不下时先看第一处
  const fit = (ps, least = 420) => { const { w, h } = m.vw, [l, r] = m.sides(), T = .6887, ca = Math.cos(m.goal.az), sa = Math.sin(m.goal.az), span = f => { const v = ps.map(f); return [Math.min(...v), Math.max(...v)]; }, [u0, u1] = span(p => p.x * ca - p.z * sa), [v0, v1] = span(p => p.x * sa + p.z * ca), rim = Math.max(...ps.map(p => p.lm ? p.r * 3 : 30)) * 2, tallest = Math.max(140, tall ? h - m.cover() - 130 : small ? h - 90 : h - 260);
    const dist = Math.max(least, (u1 - u0 + rim) * h / (T * Math.max(160, w - l - r - 60)), (v1 - v0 + rim) * h / (T * tallest)), u = (u0 + u1) / 2, v = (v0 + v1) / 2; m.go(dist < 2700 ? { x: u * ca + v * sa, z: v * ca - u * sa, dist } : { x: ps[0].x, z: ps[0].z, dist: m.HOME.dist }); };
  const both = p => { ui.room(); fit([p, p.old], 300); };

  // 开始标一处。先选在哪张图：标过的、已经在图上的、资料里写了大概的，替人选好；不知道的就是眼前这张。选别的图就跳到那一页接着标，stay 是已经选过了，不再替人换。
  // from：标完或者不标了，直接回到地面那一页的这个 hash，不开卡片。
  const locked = id => !!people && !people.off && LOCKED.has(id), begin = (id, { back: from = '', stay = false } = {}) => { if (!known(id) || dark(id)) return; if (locked(id)) { say(FIXED); return; } if (voted() && !from) { polls.visit(id); return; } const go = k => leaf(k, 'mark-' + id + '/' + encodeURIComponent(from)), at = mine.get(id) || spot(id), k = at ? mapOf(at) : all.get(id).near || bid; if (!stay && k !== bid) { go(k); return; }
    ui.closed(); placing = id; back = from; people?.ready(); document.body.classList.add('placing'); const seg = el('div', 'seg', MARKED.map(k => { const b = btn('', '', () => { if (k !== bid) go(k); }, MAPS[k][0]); b.setAttribute('aria-pressed', k === bid); return b; })); seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', tr('在哪张图上'));
    tell(seg, el('span', '', tr`选好图，点一下“${all.get(id).data.name}”该在的位置`), btn('', '', cancel, '不标了')); };
  const end = () => { placing = null; back = ''; document.body.classList.remove('placing'); calm(); }, home = h => { if (bid === 'earth') ui.back(h); else leaf('earth', h); };
  const cancel = () => { const h = back; end(); if (h) home(h); };
  // 点到地图上：正在标就落在这里，返回 true，地图那边就不再当成普通的点。
  const tap = (x, y, kind) => { if (!placing) return false; const g = m.board ? m.aim(x, y, 0) /* 别的图上标的都立在底面，按底面算，不然挨着高处的地标会偏 */ : m.pick(x, y), at = g && pin(...bid === 'earth' ? m.back(...g) : g, bid); if (!at || !inside(at)) { say(bid === 'earth' ? '点在地图里面才行' : '离得太远了，靠近中间一点'); return true; }
    if (!ui.sure(x, y, kind)) return true; /* 手指要点两下，第一下先看清是哪里 */
    const id = placing, h = back; load(); if (theirs?.delete(id) && !theirs.size) theirs = null; mine.set(id, at); save(); if (voted()) people.vote(id, at); end(); sync(); if (h) { say('标好了'); home(h); return true; } if (voted()) { polls.pick(id, at); return true; } card(id, false); ui.reveal(on.get(id)); return true; };
  const voted = () => !!people && !people.closed;
  const take = id => { load(); mine.delete(id); save(); people?.my(id) && people.vote(id, null); if (!polls || people.off) ui.closed(); sync(); say('撤掉了'); };
  const keep = () => { load(); for (const [id, a] of theirs) mine.set(id, a); theirs = null; save(); calm(); ui.closed(); sync(); say('存好了，只在这个浏览器里'); };
  const drop = () => { theirs = null; calm(); ui.closed(); sync(); };

  const link = list => { const ks = MARKED.filter(k => list.some(([, ...at]) => mapOf(at) === k)); return page(ks[0] || 'earth', write(list)); };
  // 卡片上写的位置，跟着现在的语言走。贴到群里的那段文字不翻，marks-table.mjs 要读回来
  const side = (v, a, b) => tr`${v < 0 ? b : a} ${Math.abs(v).toFixed(2)}°`, place = at => tr(MAPS[mapOf(at)][0]) + tr('，') + (at[2] ? tr`横 ${at[0]}，纵 ${at[1]}` : side(at[0], '北纬', '南纬') + tr('，') + side(at[1], '东经', '西经')), far = n => n < 1 ? '不到 1 公里' : tr`约 ${Math.round(n)} 公里`;
  // 路线里只有名字的站，出自哪一章
  const from = e => e.from ? e.from.split(' ').length > 1 ? tr(e.from.slice(0, e.from.indexOf(' '))) + ' ' + tr(e.from.slice(e.from.indexOf(' ') + 1)) : tr(e.from) : '', mean = e => e.from ? tr`路线里的一站，在“${from(e)}”。` : e.data.desc;
  const spots = (old, p) => { const a = mapOf(old), b = mapOf(p.at); return el('dl', 'spots', el('dt', '', '原位置'), el('dd', '', place(old)), el('dt', '', p.their ? '别人标的' : '你标的'), el('dd', '', place(p.at)), ...a !== b ? [el('dt', '', '差多远'), el('dd', '', '不在同一张图上')] : a === 'earth' ? [el('dt', '', '差多远'), el('dd', '', far(km(old, p.at)))] : []); };
  const card = (id, fly = true) => { const p = on.get(id); if (polls && !people.off && (p ? p.crowd : people.my(id)?.sent)) { polls.show(id); return; } if (!p) { const at = mine.get(id); if (at && mapOf(at) !== bid) leaf(mapOf(at), write([[id, ...at]])); return; } const t = [[id, ...p.at]], old = spot(id), todo = el('div', 'views', ...p.their ? [] : [btn('', '', () => begin(id), '换个位置'), btn('', '', () => take(id), '撤掉')], p.old ? btn('', '', () => both(p), '两处一起看') : '');
    ui.card(p, fly && !p.old, [el('p', 'body', mean(all.get(id))), el('p', 'sure', p.their ? '别人标的位置' : '你标的位置'), ...old ? [spots(old, p), todo, el('p', 'why', p.old ? '原来那座没动，地图上写着“原位置”。这里立的是玩家的猜测。' : tr`原来那座没动，还在“${MAPS[mapOf(old)][0]}”那张图上。这里立的是玩家的猜测。`)] : [el('p', 'why', tr`${place(p.at)}。正文没写在哪里，这是玩家的猜测。`), todo]], () => copy(link(t), '链接已复制，发给别人就能看到你标的位置'), write(t)); if (fly && p.old) both(p); };

  // 网址里带着标注：和自己标的一模一样就当是自己的，不然先只给看。这一张图上一处都没有，就去有的那张。
  const shared = h => { const list = read(h, known).filter(([id]) => !dark(id)); if (!list.length) { say('这个链接里没有能看的标注'); return false; } const [k] = others(list.map(([, ...at]) => at)); if (k && !list.some(([, ...at]) => mapOf(at) === bid)) { location.replace(page(k, write(list))); return true; }
    const same = ([id, ...at]) => mine.get(id)?.join() === at.join(); theirs = list.every(same) ? null : new Map(list.map(([id, ...at]) => [id, at])); end(); sync();
    if (list.length === 1) card(list[0][0]); else { const ps = list.map(([id]) => on.get(id)).filter(p => p?.x != null); if (ps.length) fit(ps); } return true; };

  // 所有标注写成一段文字，贴到群里，scripts/marks-table.mjs 能读回来
  const whole = () => text([...mine].map(([id, at]) => ({ id, name: full(all.get(id)), old: spot(id), at })), link(rows(mine)));

  // 左边“标注”面板的内容
  const panel = () => { const q = el('input', 'field'), out = el('div', 'evs'), panelAgain = () => fill(), more = rest => { const d = el('details', '', el('summary', '', tr`还有 ${rest.length} 个地方`)); d.addEventListener('toggle', () => { if (d.open && d.children.length < 2) d.append(...rest.map(a => poll(...a))); }); return [d]; }; q.type = 'search'; q.placeholder = tr('找一个地方'); q.setAttribute('aria-label', q.placeholder); q.autocomplete = 'off';
    const row = (id, e) => btn('hit', '', () => polls && !people.off && (people.of(id) || !mine.has(id)) ? polls.pick(id) : mine.has(id) ? card(id) : begin(id), icon(mine.has(id) ? 'map-pin' : 'map-pin-plus'), el('span', '', el('b', '', e.data.name), el('small', '', mine.has(id) ? tr`标在“${MAPS[mapOf(mine.get(id))][0]}”` + (e.from ? tr('，') + from(e) : '') : from(e) || e.data.desc || ''))), part = (t, a) => a.length ? [el('section', '', el('h3', '', t), ...a)] : [];
    // 折起来的，展开那一下才生成里面的行；正在找的直接展开
    const fold = (t, es, open) => { if (!es.length) return []; const d = el('details', '', el('summary', '', t)), put = () => { if (d.open && d.children.length < 2) d.append(...es.map(a => row(...a))); }; d.open = open; put(); d.addEventListener('toggle', put); return [d]; };
    const got0 = es => es.filter(([id]) => mine.has(id)), poll = (id, e) => { const s = people.of(id); return btn('hit', '', () => polls.pick(id), icon('map-pin'), el('span', '', el('b', '', e.data.name), el('small', '', tr`${s.c.length} 个位置，${s.n} 票`))); };
    const fill = () => { const v = q.value.trim().toLowerCase(), es = [...all].filter(([id, e]) => !dark(id) && (!locked(id) || mine.has(id)) && (!v || finds(e.data.name, v) || finds(e.from, v))), busy = polls && !people.off ? es.filter(([id]) => people.of(id)?.c.length).sort((a, b) => people.of(b[0]).n - people.of(a[0]).n) : [], old = voted() ? got0(es).filter(([id]) => !people.my(id) && !locked(id)) : [], got = es.filter(([id]) => mine.has(id)), rest = es.filter(([id]) => !mine.has(id)), at = k => rest.filter(([, e]) => e.at && mapOf(e.at) === k), left = voted() && !v ? polls.left() : 0, send = got.length && !v ? [el('div', 'views send', btn('', '', () => copy(whole(), '标注已复制，可以直接贴到群里'), icon('copy'), '复制整张地图的标注'), btn('', '', () => copy(link(rows(mine)), '链接已复制，发给别人就能看到你标的位置'), icon('link-simple'), '复制链接')), voted() ? '' : el('p', 'hint', tr`想让地图照着改，就把整张地图的标注贴到 QQ 群 ${GROUP}。`)] : [];
      out.replaceChildren(...old.length ? [el('div', 'views send', btn('', '', () => { for (const [id] of old) people.vote(id, mine.get(id)); say('投出去了，大家都能看到'); panelAgain(); }, icon('map-pin-plus'), tr`把我以前标的 ${old.length} 处也投出去`))] : [], ...busy.length ? [el('section', '', el('h3', '', '大家正在标'), ...busy.slice(0, 6).map(a => poll(...a))), ...busy.length > 6 ? more(busy.slice(6)) : []] : [], ...part('你标过的', [...send, ...got.map(a => row(...a))]), ...part('正文没写在哪里', [...left ? [el('div', 'views send', btn('ask', '', () => polls.start(), icon('map-pin-plus'), el('span', '', el('b', '', '连着标'), el('small', '', tr`还有 ${left} 个没标，随时能停`))))] : [], ...rest.filter(([, e]) => !e.at && !e.from).map(a => row(...a))]), ...part('已经在图上，觉得位置不对', [bid, ...MARKED.filter(k => k !== bid)].flatMap(k => fold(MAPS[k][0], at(k), !!v))), ...part('路线里只有名字的站', fold('展开看是哪些', rest.filter(([, e]) => e.from), !!v))); if (!out.children.length) out.append(el('p', 'none', '没找到。换个短一点的词试试。')); };
    q.oninput = fill; fill(); return [q, out]; };

  if (people) polls = voting({ m, people, all, spot, dark, begin, take, ui, mine: { set(id, at) { load(); at && at !== 'keep' ? mine.set(id, at) : mine.delete(id); save(); }, has: id => mine.has(id) }, placing: () => placing, leaf, sync, fit, calm: () => calm() });
  // at(id)：自己标的这一处在哪张图 board、在那张图的什么位置 at，立在眼前这张图上的是 p（在别的图上就是 null）。没标过返回 null
  return { begin, locked, cancel, polls, people, now: p => swapped.has(p) && on.get(p.id) || p /* 飞过去时去大家投的那处 */, pick: id => { if (locked(id) && !dark(id)) { const p = m.byId.get(id) || m.other.get(id); say(FIXED); if (p) ui.place(p); } else if (polls && !people.off && known(id) && !dark(id)) polls.pick(id, null, true); else if (known(id)) begin(id); }, quit() { if (placing) end(); polls?.quit?.(); } /* 标到一半去了别处 */, tap, card, shared, panel, sync, at: id => { const at = mine.get(id), p = on.get(id); return at && !dark(id) ? { board: mapOf(at), at, p: p && !p.their && p.x != null ? p : null } : null; }, has: id => mine.has(id), ids: () => [...all.keys()], placed: id => !!all.get(id)?.at, can: id => all.has(id) && !dark(id), get placing() { return placing; }, get marking() { return !!placing || !!polls?.on; }, get list() { return [...on.values()]; }, redraw() { for (const p of on.values()) { p.show = visible(p); for (const o of [p.mesh, p.base]) if (o) o.visible = p.show; } sync(); }, drop };
}
