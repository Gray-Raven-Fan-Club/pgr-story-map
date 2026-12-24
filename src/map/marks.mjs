// 玩家自己标位置：选一个地点，在地图上点出觉得它该在的位置，它的模型就立到那里。
// 正文没写在哪里的、已经在图上的都能标。已经在图上的，原来那座留在原位，标上“原位置”，两处之间连一条线；新立的只是副本，m.byId 里始终是原来那座。
// 只存在这个浏览器里（localStorage）。要给别人看就复制链接，或者复制成文字贴到群里，两种写法都在 marks-text.mjs。
import { el, btn, icon, copy, say, look, small, tall, GROUP } from '../shared/shell.mjs';
import { clamp } from './engine.mjs';
import { fix, inside, read, write, km, about, degrees, text } from './marks-text.mjs';
const KEY = 'pgr-map-marks', INK = { night: ['#ffd83a', 'rgba(5,9,22,.8)'], sand: ['#fff', 'rgba(9,24,26,.75)'], paper: ['#0a0b0d', 'rgba(255,255,255,.95)'] }[look];
// 副本从原来那座抄这几样；模型、位置、换到了哪一处都是它自己的。
const SAME = ['name', 'full', 'kind', 'desc', 'first', 'lm', 'turn', 'k', 'light', 'dim', 'lift', 'stage', 'note'];

// all：能标的地点，编号对资料；已经在图上的，资料就是图上那座。ui 是地图那边给的几样东西：names 文字层，card 开卡片，closed 关掉现在开着的，room 给卡片让位，here 拼网址。
export function marking({ m, all, dark, visible, ui }) {
  const mine = new Map(), on = new Map(), known = id => all.has(id), placed = id => all.get(id).lat != null; let theirs = null, placing = null, want = 0;
  try { for (const [id, la, lo] of read(localStorage.getItem(KEY) || '', known)) mine.set(id, [la, lo]); } catch { /* 存不了就只管这一次 */ }
  const save = () => { try { mine.size ? localStorage.setItem(KEY, write(rows(mine))) : localStorage.removeItem(KEY); } catch { say('这个浏览器不让存，关掉网页就没了'); } }, rows = of => [...of].map(([id, a]) => [id, ...a]);
  const bar = document.body.appendChild(el('div', 'sheet')); bar.id = 'marking'; bar.hidden = true; bar.setAttribute('role', 'status');
  const tell = (...k) => { bar.replaceChildren(...k); bar.hidden = !k.length; };
  const calm = () => { if (placing) return; if (theirs) tell(el('span', '', '这是别人标的位置'), btn('main', '', keep, '存成我的'), btn('', '', drop, '关掉')); else tell(); };

  // 该立着哪些：别人的盖过自己的。已经立对的不动，挪了位置的重新立。
  const sync = () => { const need = new Map(mine); if (theirs) for (const [id, a] of theirs) need.set(id, a);
    for (const [id, p] of on) { const a = need.get(id); if (a && a[0] === p.lat && a[1] === p.lon && p.their === !!theirs?.has(id) && !dark(p)) continue; ui.names.remove(p); m.remove(p); on.delete(id); }
    for (const [id, [lat, lon]] of need) { const src = all.get(id), old = placed(id) ? src : null; if (on.has(id) || dark(src)) continue; const their = !!theirs?.has(id), own = { ...src, ...src.home }, p = { ...Object.fromEntries(SAME.filter(k => own[k] != null).map(k => [k, own[k]])), id, lat, lon, old, r: old ? src.r : Math.min(16, src.r || 16), up: old ? own.up : 0, on: 'earth', sure: 'guess', guess: true, their, tag: their ? '（别人标的）' : '（你标的）' };
      p.show = visible(p); on.set(id, p); m.add(p).catch(() => { if (on.get(id) !== p) return; on.delete(id); ui.names.remove(p); say('模型没下来，刷新一下再试'); }); ui.names.add(p); if (old) p.way = way(old, p); }
    for (const [id, src] of all) if (placed(id)) { if (on.has(id)) src.tag = '（原位置）'; else delete src.tag; } };

  // 原位置到新位置的连线，画在地名底下。沿途的高低先量好，每帧只投影；两头停在底圈外面，不压着模型。
  const step = (a, b, t) => { const x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t; return [t, x, Math.max(0, m.ground(x, z)) + 1.5, z]; }, way = (a, b) => { const n = clamp(Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 12), 2, 60); return Array.from({ length: n + 1 }, (_, i) => step(a, b, i / n)); }, edge = p => p.base ? p.r * p.base.scale.x * 1.2 : 0;
  ui.names.under = x => { const W = m.vw.w, H = m.vw.h, rise = m.U.uRise.value; x.lineCap = x.lineJoin = 'round';
    for (const p of on.values()) { const a = p.old; if (!a || !visible(p)) continue; const L = Math.hypot(p.x - a.x, p.z - a.z), t0 = edge(a) / L, t1 = 1 - edge(p) / L; if (!(t0 < t1)) continue; const line = new Path2D(); let last = null, tip = null, from = null;
      for (const [, wx, y, wz] of [step(a, p, t0), ...p.way.filter(q => q[0] > t0 && q[0] < t1), step(a, p, t1)]) { const [px, py, z] = m.project(wx, y * rise, wz), q = z < 1 ? [px, py] : null; if (last && q && !(last[0] < 0 && px < 0 || last[0] > W && px > W || last[1] < 0 && py < 0 || last[1] > H && py > H)) { line.moveTo(...last); line.lineTo(...q); } from = last; last = tip = q; }
      if (tip && from) { const u = Math.atan2(tip[1] - from[1], tip[0] - from[0]); if (!p.lm) tip = [tip[0] - Math.cos(u) * 15, tip[1] - Math.sin(u) * 15]; /* 没有模型的，箭头别藏在标记底下 */ for (const d of [2.6, -2.6]) { line.moveTo(...tip); line.lineTo(tip[0] + Math.cos(u + d) * 11, tip[1] + Math.sin(u + d) * 11); } }
      x.strokeStyle = INK[1]; x.lineWidth = 6; x.stroke(line); x.strokeStyle = INK[0]; x.lineWidth = 2.2; x.stroke(line); } };
  // 把几处都放进画面。装不下时先看第一处
  const fit = (ps, least = 420) => { const { w, h } = m.vw, [l, r] = m.sides(), T = .6887, ca = Math.cos(m.goal.az), sa = Math.sin(m.goal.az), span = f => { const v = ps.map(f); return [Math.min(...v), Math.max(...v)]; }, [u0, u1] = span(p => p.x * ca - p.z * sa), [v0, v1] = span(p => p.x * sa + p.z * ca), rim = Math.max(...ps.map(p => p.lm ? p.r * 3 : 30)) * 2, tallest = Math.max(140, tall ? h - m.cover() - 130 : small ? h - 90 : h - 260);
    const dist = Math.max(least, (u1 - u0 + rim) * h / (T * Math.max(160, w - l - r - 60)), (v1 - v0 + rim) * h / (T * tallest)), u = (u0 + u1) / 2, v = (v0 + v1) / 2; m.go(dist < 2700 ? { x: u * ca + v * sa, z: v * ca - u * sa, dist } : { x: ps[0].x, z: ps[0].z, dist: m.HOME.dist }); };
  const both = p => { ui.room(); fit([p, p.old], 300); };

  const begin = id => { const src = all.get(id); if (!src || dark(src)) return; ui.closed(); placing = id; document.body.classList.add('placing'); tell(el('span', '', `在地图上点一下“${src.name}”该在的位置`), btn('', '', cancel, '不标了')); };
  const cancel = () => { placing = null; document.body.classList.remove('placing'); calm(); };
  // 点到地图上：正在标就落在这里，返回 true，地图那边就不再当成普通的点。
  const tap = (x, y) => { if (!placing) return false; const g = m.pick(x, y), [la, lo] = g ? m.back(...g) : [99, 0]; if (!inside(la, lo)) { say('点在地图里面才行'); return true; }
    const id = placing; if (theirs?.delete(id) && !theirs.size) theirs = null; mine.set(id, [fix(la), fix(lo)]); save(); cancel(); sync(); card(id, false); ui.reveal(on.get(id)); return true; };
  const take = id => { mine.delete(id); save(); ui.closed(); sync(); say('撤掉了'); };
  const keep = () => { for (const [id, a] of theirs) mine.set(id, a); theirs = null; save(); calm(); ui.closed(); sync(); say('存好了，只在这个浏览器里'); };
  const drop = () => { theirs = null; calm(); ui.closed(); sync(); };

  const link = list => ui.here(write(list)), spots = p => el('dl', 'spots', el('dt', '', '原位置'), el('dd', '', degrees(p.old.lat, p.old.lon, '，')), el('dt', '', p.their ? '别人标的' : '你标的'), el('dd', '', degrees(p.lat, p.lon, '，')), el('dt', '', '差多远'), el('dd', '', about(km([p.old.lat, p.old.lon], [p.lat, p.lon]))));
  const card = (id, fly = true) => { const p = on.get(id); if (!p) return; const t = [[id, p.lat, p.lon]], todo = el('div', 'views', ...p.their ? [] : [btn('', '', () => begin(id), '换个位置'), btn('', '', () => take(id), '撤掉')], p.old ? btn('', '', () => both(p), '两处一起看') : '');
    ui.card(p, fly && !p.old, [el('p', 'body', p.desc), el('p', 'sure', p.their ? '别人标的位置' : '你标的位置'), ...p.old ? [spots(p), todo, el('p', 'why', '原来那座没动，地图上写着“原位置”。这里立的是玩家的猜测。')] : [el('p', 'why', degrees(p.lat, p.lon, '，') + '。正文没写在哪里，这是玩家的猜测。'), todo]], () => copy(link(t), '链接已复制，发给别人就能看到你标的位置'), write(t)); if (fly && p.old) both(p); };

  // 网址里带着标注：和自己标的一模一样就当是自己的，不然先只给看。
  const shared = h => { const list = read(h, known).filter(([id]) => !dark(all.get(id))); if (!list.length) { say('这个链接里没有能看的标注'); return false; } const same = ([id, la, lo]) => { const a = mine.get(id); return a && a[0] === la && a[1] === lo; }; theirs = list.every(same) ? null : new Map(list.map(([id, ...a]) => [id, a])); cancel(); sync();
    if (list.length === 1) card(list[0][0]); else { const at = list.map(([id]) => on.get(id)).filter(p => p?.x != null); if (at.length) fit(at); } return true; };

  // 整张地图的标注写成一段文字，贴到群里，scripts/marks-table.mjs 能读回来
  const whole = () => text([...mine].map(([id, at]) => { const src = all.get(id); return { id, name: src.name, old: placed(id) ? [src.lat, src.lon] : null, at }; }), link(rows(mine)));

  // 左边“标注”面板的内容
  const panel = () => { const q = el('input', 'field'), out = el('div', 'evs'); q.type = 'search'; q.placeholder = '找一个地方'; q.setAttribute('aria-label', '找一个地方'); q.autocomplete = 'off';
    const row = (id, p) => btn('hit', '', () => mine.has(id) && on.has(id) ? card(id) : begin(id), icon(mine.has(id) ? 'map-pin' : 'map-pin-plus'), el('span', '', el('b', '', p.name), el('small', '', p.desc || ''))), part = (t, a) => a.length ? [el('section', '', el('h3', '', t), ...a)] : [];
    const fill = () => { const v = q.value.trim().toLowerCase(), ps = [...all].filter(([, p]) => !dark(p) && (!v || p.name.toLowerCase().includes(v))), got = ps.filter(([id]) => mine.has(id)), rest = ps.filter(([id]) => !mine.has(id)); out.replaceChildren(...part('你标过的', [...got.length && !v ? [el('div', 'views send', btn('', '', () => copy(whole(), '标注已复制，可以直接贴到群里'), icon('copy'), '复制整张地图的标注'), btn('', '', () => copy(link(rows(mine)), '链接已复制，发给别人就能看到你标的位置'), icon('link-simple'), '复制链接')), el('p', 'hint', `想让地图照着改，就把整张地图的标注贴到 QQ 群 ${GROUP}。`)] : [], ...got.map(a => row(...a))]), ...part('正文没写在哪里', rest.filter(([id]) => !placed(id)).map(a => row(...a))), ...part('已经在图上，觉得位置不对', rest.filter(([id]) => placed(id)).map(a => row(...a)))); if (!out.children.length) out.append(el('p', 'none', '没找到。换个短一点的词试试。')); };
    q.oninput = fill; fill(); return [q, out]; };

  return { begin, cancel, tap, card, shared, panel, sync, has: id => mine.has(id), ids: () => [...all.keys()], can: id => all.has(id) && !dark(all.get(id)), get placing() { return placing; }, get list() { return [...on.values()]; }, redraw() { for (const p of on.values()) { p.show = visible(p); for (const o of [p.mesh, p.base]) if (o) o.visible = p.show; } sync(); }, drop };
}
