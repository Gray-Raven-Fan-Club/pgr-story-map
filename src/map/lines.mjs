// 人物线：横着是剧情先后，每拨人一条彩线，站是线上的点，碰面时线靠到一起。地点在不在图上都是一样的画法。
// 头像骑在线上，停在他现在的那一站；手指按住拖，就跳到那一站。
import { el, btn, tr } from '../shared/shell.mjs';
import { COLORS } from './trail.mjs';
const NS = 'http://www.w3.org/2000/svg', svg = (t, o = {}, ...k) => { const n = document.createElementNS(NS, t); for (const a in o) n.setAttribute(a, o[a]); n.append(...k); return n; }, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
// 往事、推演出来的未来、另一个世界：和别人不在同一段时间里，到过同一处也不算碰面，线画成虚的
export const apart = g => /往事|过去|旧事|的未来|另一世界/.test(g.who);

// pic(i) 第几拨人的头像；key(s) 这一站是哪一处；jump(s) 跳到这一站
export function lines({ pic, key, jump }) {
  const tag = el('p', 'where'), node = el('div', 'lines'), belt = node.appendChild(el('div', 'belt')); node.setAttribute('role', 'slider'); node.setAttribute('aria-label', tr('剧情先后，拖动跳到别的站')); node.tabIndex = 0;
  let groups = [], cols = [], W = 0, cw = 0, ys = [], heads = [], clip = null, dots = [], shift = 0, only = null, row = 0, posed = null;
  const PAD = 24, X = c => PAD + c * cw, at = (i, c) => { const a = clamp(Math.floor(c), 0, cols.length - 1), b = Math.min(cols.length - 1, a + 1), u = c - a, e = u * u * (3 - 2 * u); return ys[i][a] + (ys[i][b] - ys[i][a]) * e; };
  // 每一列上，同在一处的几拨人靠到最上面那条线旁边
  const spread = () => { const now = groups.map(() => null); ys = groups.map(() => []); const first = groups.map((_, i) => cols.findIndex(s => s.i === i)), last = groups.map((_, i) => cols.findLastIndex(s => s.i === i)); cols.forEach((s, c) => { now[s.i] = s; const by = new Map(); groups.forEach((g, i) => { ys[i][c] = 16 + i * row; if (now[i] && !apart(g) && c >= first[i] && c <= last[i]) { const k = key(now[i].stops[0]); by.set(k, [...by.get(k) || [], i]); } }); for (const is of by.values()) is.forEach((i, n) => { ys[i][c] = 16 + is[0] * row + n * 7; }); }); return [first, last]; };
  const api = { node, tag, // tag：拖的时候手会挡住卡片，在画面上写明拖到了谁、哪一站
     get cols() { return cols; },
    // 重新排：all 是按先后排好的所有站
    set(gs, all, solo) { groups = gs; cols = all; only = solo; clip = posed = null; },
    lay() { W = node.clientWidth; if (!W || !cols.length) return; row = groups.length > 1 ? innerHeight < 380 ? 18 : innerHeight < 560 ? 23 : 19 : 0; cw = clamp((W - PAD * 2) / Math.max(1, cols.length - 1), 17, 60); const [first, last] = spread(), H = 34 + (groups.length - 1) * row, w = Math.ceil(PAD * 2 + cw * (cols.length - 1)); node.style.height = H + 'px'; belt.style.width = w + 'px';
      const road = i => { let p = `M${X(first[i]) - .1},${ys[i][first[i]]}`; for (let c = first[i]; c < Math.max(last[i], first[i] + .1); c++) { const a = X(c), b = X(Math.min(c + 1, last[i])), y0 = ys[i][c], y1 = ys[i][Math.min(c + 1, last[i])], m = (a + b) / 2; p += `C${m},${y0} ${m},${y1} ${b},${y1}`; } return p; };
      const draw = cls => svg('g', { class: cls }, ...groups.map((g, i) => svg('path', { d: road(i), stroke: COLORS[i % 4], class: (apart(g) ? 'apart ' : '') + (only != null && only !== i ? 'dim' : '') })));
      clip = svg('rect', { x: 0, y: 0, width: 0, height: H }); dots = cols.map((s, c) => svg('circle', { cx: X(c), cy: ys[s.i][c], r: 4.5, stroke: COLORS[s.i % 4], fill: COLORS[s.i % 4], class: only != null && only !== s.i ? 'dim' : '' }));
      heads = groups.map((g, i) => { const f = pic(i); f.style.setProperty('--c', COLORS[i % 4]); f.classList.toggle('dim', only != null && only !== i); return f; }); belt.replaceChildren(svg('svg', { style: `width:${w}px;height:${H}px` }, svg('clipPath', { id: 'gone' }, clip), draw('ahead'), svg('g', { 'clip-path': 'url(#gone)' }, draw('past')), ...dots), ...heads); if (posed) api.pose(...posed); }, // 重排以后头像当场归位，不等下一帧
    // a、b：从哪一站往哪一站走，u 走了几成；T：每拨人现在在第几步
    pose(a, b, u, T) { posed = [a, b, u, T]; if (!clip) return; const ca = cols.indexOf(a), cb = b ? cols.indexOf(b) : ca, c = ca + (cb - ca) * u, who = b && u > .5 ? b.i : a.i; clip.setAttribute('width', X(c) + 1); dots.forEach((d, j) => d.classList.toggle('to', j > c + .02));
      groups.forEach((g, i) => { const t = only == null || i === only ? T[i] : cols.reduce((n, s, j) => n + (s.i === i && j <= c + .01), -1), mine = cols.filter(s => s.i === i), k0 = clamp(Math.floor(t), 0, mine.length - 1), k1 = Math.min(mine.length - 1, k0 + 1), v = Math.max(0, t) - k0, h = cols.indexOf(mine[k0]) + (cols.indexOf(mine[k1]) - cols.indexOf(mine[k0])) * v, f = heads[i]; f.style.transform = `translate(${X(h).toFixed(1)}px,${at(i, h).toFixed(1)}px)`; f.classList.toggle('live', i === who); f.classList.toggle('idle', t < 0); });
      const w = belt.offsetWidth; shift = w > W ? clamp(X(c) - W / 2, 0, w - W) : 0; belt.style.transform = `translateX(${-shift}px)`; node.setAttribute('aria-valuetext', tr((b && u > .5 ? b : a).name)); } };
  // 手指按住拖：先看横的位置。只看一拨人时，点到别人的线就换成看他
  let id = null, was = null, held = 0, gone = 0; const near = e => { const r = node.getBoundingClientRect(), x = e.clientX - r.left + held, y = e.clientY - r.top; let c = clamp(Math.round((x - PAD) / cw), 0, cols.length - 1), s = cols[c]; if (only != null && s?.i !== only) { const mine = cols.map((q, j) => [q, Math.abs(X(j) - x) + (q.i === only ? 0 : Math.abs(ys[q.i][j] - y) < row / 2 && was == null ? 8 : 1e4)]); s = mine.sort((a, b) => a[1] - b[1])[0][0]; } return s; };
  const to = e => { const s = near(e); if (s && s !== was) { was = s; tag.replaceChildren(el('span', '', s.who), el('b', '', s.name)); jump(s); } };
  node.addEventListener('pointerdown', e => { if (e.button) return; id = e.pointerId; node.setPointerCapture(id); was = null; held = shift; to(e); clearTimeout(gone); }); node.addEventListener('pointermove', e => { if (id === e.pointerId) { to(e); tag.classList.add('in'); } }); for (const n of ['pointerup', 'pointercancel']) node.addEventListener(n, e => { if (id === e.pointerId) { id = null; gone = setTimeout(() => tag.classList.remove('in'), 500); } });
  return api;
}

// 看整章：同样的彩线竖过来，一站一行，从上往下就是剧情先后，每拨人一条直的竖线。走到别人正待着的地方，用一道横线连上。点哪一行就从哪一站走起。
// note(q) 不在图上时怎么说；now 刚才走到的那一站；run(s) 从这一站走；hot(i) 指着第几拨人
export function graph({ groups, cols, key, pic, note, now, run, hot }) {
  const first = groups.map((_, i) => cols.findIndex(s => s.i === i)), last = groups.map((_, i) => cols.findLastIndex(s => s.i === i)), T = groups.map(() => null), box = el('ol', 'graph'); box.style.setProperty('--lanes', groups.length);
  const color = (n, i) => { n.style.setProperty('--c', COLORS[i % 4]); n.style.setProperty('--n', i); return n; };
  box.append(...cols.map((s, c) => { T[s.i] = s; const q = s.stops[0], k = key(q), with1 = apart(groups[s.i]) ? [] : groups.map((_, i) => i).filter(i => i !== s.i && T[i] && c <= last[i] && !apart(groups[i]) && key(T[i].stops[0]) === k), all = [s.i, ...with1], far = note(q);
    const lanes = el('span', 'tracks', ...groups.map((g, i) => c < first[i] || c > last[i] || first[i] === last[i] ? '' : color(el('i', 'lane' + (c === first[i] ? ' from' : '') + (c === last[i] ? ' till' : '') + (apart(g) ? ' apart' : '')), i)), with1.length ? el('i', 'tie') : '', ...with1.map(i => color(el('i', 'met'), i)), color(el('i', 'no', String(s.n)), s.i));
    lanes.style.setProperty('--a', Math.min(...all)); lanes.style.setProperty('--b', Math.max(...all));
    const b = btn('', '', () => run(s), lanes, color(pic(s.i), s.i), el('span', 'what', el('b', '', s.name), el('small', '', s.who, far ? el('span', '', far) : ''))); if (s === now) b.setAttribute('aria-current', 'step'); b.onpointerenter = e => { if (e.pointerType === 'mouse') hot(s.i); }; b.onpointerleave = () => hot(-1); return el('li', '', b); }));
  return box;
}
