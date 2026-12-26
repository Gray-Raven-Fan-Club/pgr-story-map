// 小图放哪：图上没有位置的地方，挨着它前后相连的地方放，不甩到屏幕边上，也不压着别的东西。
// 照外部标注的通行办法（Bekos、Niedermann、Nöllenburg 的综述，2019，arXiv 1902.01454）：在相连的地方周围列一圈候选，每处算一个代价，挑最省的。
// 代价里引线要短、不交叉、不压东西，几乎每篇都这么算；离上次的位置远也要算钱，免得跳来跳去（Stein 和 Décoret，2008）。
// 一个镜头只排一次，中间跟着地图一起动：比起每帧重排，人找得更快、也更喜欢（Madsen 等，2016）。
const DIRS = Array.from({ length: 16 }, (_, i) => [Math.cos(i * Math.PI / 8), Math.sin(i * Math.PI / 8)]), GAPS = [14, 34, 64, 104, 160], clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const gap = (r, x, y) => Math.hypot(Math.max(r[0] - x, 0, x - r[2]), Math.max(r[1] - y, 0, y - r[3])); // 一点到方块边上多远，在里面是 0
const over = (a, b, pad) => { const w = Math.min(a[2], b[2]) - Math.max(a[0], b[0]) + pad, h = Math.min(a[3], b[3]) - Math.max(a[1], b[1]) + pad; return w > 0 && h > 0 ? w * h : 0; };
const crosses = (a, b, c, d) => { const f = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]); return f(a, b, c) * f(a, b, d) < 0 && f(c, d, a) * f(c, d, b) < 0; };
// 从方块中心往外走，几步出边
const out = (it, dx, dy) => Math.min(it.w / 2 / Math.max(1e-6, Math.abs(dx)), (it.h / 2 + (dy > 0 ? it.head || 0 : 0)) / Math.max(1e-6, Math.abs(dy)));
// items：[{key, w, h, head, links: [{x, y, r, w}|{key, w}], up, was}]，x、y 都是中心；head 是上沿站着人、要多留多高；links 是它连着的地方，或者另一张小图；up 是天上的，放在上面
// box：放得下的范围 [左, 上, 右, 下]；hard：绝不能压的方块；things：地标，[{x, y, r}]；lines：地图上的路线，一串点。返回 key → [x, y]
export function place(items, { box, hard = [], things = [], lines = [] }) {
  const at = new Map(), rect = (it, [x, y]) => [x - it.w / 2, y - it.h / 2 - (it.head || 0), x + it.w / 2, y + it.h / 2], fit = (it, x, y) => [clamp(x, box[0] + it.w / 2, Math.max(box[0] + it.w / 2, box[2] - it.w / 2)), clamp(y, box[1] + it.h / 2 + (it.head || 0), Math.max(box[1] + it.h / 2 + (it.head || 0), box[3] - it.h / 2))];
  const by = new Map(items.map(it => [it.key, it])), pts = lines.flat(), ends = it => it.links.map(l => { if (l.key == null) return { ...l, x: clamp(l.x, box[0], box[2]), y: clamp(l.y, box[1], box[3]) }; const p = at.get(l.key); return p && { x: p[0], y: p[1], r: Math.min(by.get(l.key).w, by.get(l.key).h) / 2, w: l.w, key: l.key }; }).filter(Boolean);
  const cost = (it, p, es, most = Infinity) => { const r = rect(it, p), area = it.w * it.h; let c = it.was ? Math.hypot(p[0] - it.was[0], p[1] - it.was[1]) * .0022 : 0;
    for (const e of es) c += Math.max(0, gap(r, e.x, e.y) - (e.key == null ? 0 : e.r)) * .01 * e.w; if (c >= most) return c; // 已经比挑好的贵了，后面不用再算
    for (const h of hard) c += over(r, h, 10) / area * 24; for (const [k, q] of at) if (k !== it.key) c += over(r, rect(by.get(k), q), 14) / area * 24; if (c >= most) return c;
    for (const o of things) { const d = gap(r, o.x, o.y); if (d < o.r) c += (1 - d / o.r) * (o.dot ? 4 : 1.6); } let n = 0; for (const [x, y] of pts) if (gap(r, x, y) < 5) n++; c += Math.min(2.5, n * .14); if (c >= most) return c;
    for (const e of es) { const d = Math.max(0, gap(r, e.x, e.y) - (e.key == null ? 0 : e.r)); if (it.up && p[1] > e.y - 20) c += .5 + (p[1] - e.y + 20) * .004;
      const m = Math.ceil(d / 14); for (let j = 1; j < m; j++) { const x = p[0] + (e.x - p[0]) * j / m, y = p[1] + (e.y - p[1]) * j / m; if (gap(r, x, y)) for (const o of things) if (!o.dot && Math.hypot(o.x - x, o.y - y) < o.r * .8 && Math.hypot(o.x - e.x, o.y - e.y) > 3) c += .05; for (const [k, q] of at) if (k !== it.key && k !== e.key && !gap(rect(by.get(k), q), x, y)) c += .12; }
      for (const [k, q] of at) if (k !== it.key) for (const f of ends(by.get(k))) if (k !== e.key && f.key !== it.key && Math.hypot(e.x - f.x, e.y - f.y) > 4 && crosses(p, [e.x, e.y], q, [f.x, f.y])) c += .35; }
    return c; };
  // 先放连得最紧的；连着的都是小图时，等那张放好了再挨着它放
  const order = [...items].sort((a, b) => b.links.reduce((s, l) => s + (l.key == null ? l.w : 0), 0) - a.links.reduce((s, l) => s + (l.key == null ? l.w : 0), 0)), mid = { x: (box[0] + box[2]) / 2, y: (box[1] + box[3]) / 2, r: 0, w: .4 };
  const settle = it => { let es = ends(it); if (!es.length) es = [mid]; const round = es.length > 1 ? [...es, { x: es.reduce((s, e) => s + e.x, 0) / es.length, y: es.reduce((s, e) => s + e.y, 0) / es.length, r: 0 }] : es, tries = it.was ? [fit(it, ...it.was)] : []; if (es[0] === mid) tries.push(fit(it, mid.x, mid.y));
    for (const e of round) for (const [dx, dy] of DIRS) for (const g of GAPS) { const d = out(it, dx, dy) + (e.key == null ? e.r : e.r * 1.3) + g; tries.push(fit(it, e.x + dx * d, e.y + dy * d)); }
    for (let i = 0; i < 8; i++) for (let j = 0; j < 6; j++) tries.push(fit(it, box[0] + (box[2] - box[0]) * i / 7, box[1] + (box[3] - box[1]) * j / 5));
    let best = null, low = Infinity; for (const p of tries) { const c = cost(it, p, es, low); if (c < low - 1e-9) { low = c; best = p; } } at.set(it.key, best); return low; };
  let left = [...order]; while (left.length) { const it = left.find(i => i.links.some(l => l.key == null || at.has(l.key))) || left[0]; settle(it); left = left.filter(i => i !== it); }
  for (let n = 0; n < 2; n++) for (const it of order) settle(it);
  return at;
}
