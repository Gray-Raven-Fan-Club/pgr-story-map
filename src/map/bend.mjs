// 路线怎么弯：几条线互相让开，绕过别的地标，少交叉。
// 每段路是一条二次曲线，只挪中间那个控制点，曲线总是顺的。做法取自流向图的排法（Jenny 等，2017，https://github.com/OSUCartography/Flox，MIT）：控制点只在一个框里挪，压着地标就换地方，几条线一轮一轮互相让。
// 那边有几百条线，用力慢慢推；这里一章最多二十来段，就直接把框里的位置都试一遍，挑最省的，不会卡在半路。算一次用到底，镜头怎么动线都不晃。
const N = 20, ACROSS = [0, .06, -.06, .12, -.12, .19, -.19, .27, -.27, .36, -.36, .46, -.46], ALONG = [0, -.16, .16, -.3, .3];
export const curve = (a, c, b) => { const p = new Float64Array(N * 2 + 2); for (let j = 0; j <= N; j++) { const s = j / N, t = 1 - s; p[j * 2] = t * t * a.x + 2 * t * s * c[0] + s * s * b.x; p[j * 2 + 1] = t * t * a.z + 2 * t * s * c[1] + s * s * b.z; } return p; };
const cross = (p, i, q, j) => { const ax = p[i], ay = p[i + 1], bx = p[i + 2] - ax, by = p[i + 3] - ay, cx = q[j] - ax, cy = q[j + 1] - ay, dx = q[j + 2] - q[j], dy = q[j + 3] - q[j + 1], k = bx * dy - by * dx; if (!k) return false; const s = (cx * dy - cy * dx) / k, t = (cx * by - cy * bx) / k; return s > 0 && s < 1 && t > 0 && t < 1; };
// legs：[{a, b, was}]，a、b 有 x、z，共用一头的要是同一个对象，was 是上次挑的（差不多好就不换，免得来回跳）；things：要绕开的，[{x, z, r}]
// fixed：已经画定的线，[{a, b, p}]；box：[左, 上, 右, 下]，线不要出去。返回每段路的 {u, v}：控制点往旁边、往前后挪了几成，用 at 换成位置
export const at = (a, b, { u, v }) => { const dx = b.x - a.x, dz = b.z - a.z; return [(a.x + b.x) / 2 + dx * v - dz * u, (a.z + b.z) / 2 + dz * v + dx * u]; };
export function layout(legs, things, { fixed = [], box = null, sweeps = 4 } = {}) {
  const L = legs.map(({ a, b }) => { const dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz) || 1, mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2; return { a, b, len, near: things.filter(o => Math.hypot(o.x - mx, o.z - mz) < len * .8 + o.r + 10 && Math.hypot(o.x - a.x, o.z - a.z) > o.r * .7 && Math.hypot(o.x - b.x, o.z - b.z) > o.r * .7) }; });
  // 自己的代价：压着地标多长、多深，弯得多厉害
  const solo = (l, p, u, v) => { let hit = 0; if (box) for (let j = 1; j < N; j++) if (p[j * 2] < box[0] || p[j * 2] > box[2] || p[j * 2 + 1] < box[1] || p[j * 2 + 1] > box[3]) hit += .8; for (const o of l.near) { const R = o.r + Math.min(8, l.len * .04); for (let j = 1; j < N; j++) { const d = Math.hypot(p[j * 2] - o.x, p[j * 2 + 1] - o.z); if (d < R) hit += (1.15 - d / R) * Math.min(1, Math.min(j, N - j) / 3); } } return hit * 1.6 / N + u * u * 1.1 + v * v * .5 + (Math.abs(u) < .03 ? .008 : 0); };
  // 和另一条线：挨得太近的有多长，叉了几次。共用一头时，那一头附近本来就挨着，算得轻
  const pair = (l, p, m, q) => { const D = Math.min(34, Math.max(6, Math.min(l.len, m.len) * .11)); let c = 0, x = 0; const ends = [l.a, l.b].filter(e => e === m.a || e === m.b); for (let j = 1; j < N; j++) { const X = p[j * 2], Z = p[j * 2 + 1]; let d = 1e9; for (let k = 0; k <= N; k++) { const e = (q[k * 2] - X) ** 2 + (q[k * 2 + 1] - Z) ** 2; if (e < d) d = e; } d = Math.sqrt(d); if (d < D) { let w = 1; for (const e of ends) w = Math.min(w, Math.hypot(X - e.x, Z - e.z) / (D * 2.2)); c += (1 - d / D) * w; } } for (let j = ends.includes(l.a) ? 1 : 0; j < (ends.includes(l.b) ? N - 1 : N); j++) for (let k = 0; k < N; k++) if (cross(p, j * 2, q, k * 2)) x++; return c * 1.5 / N + x * .16; };
  const still = fixed.map(f => ({ ...f, len: Math.hypot(f.b.x - f.a.x, f.b.z - f.a.z) || 1 }));
  const many = legs.length > 8, across = many ? ACROSS.slice(0, 9) : ACROSS, along = many ? [0] : ALONG; // 按人物走有二十来段，手机上算细了会卡一下
  const tries = L.map((l, i) => across.flatMap(u => (u ? along : [0]).map(v => { const p = curve(l.a, at(l.a, l.b, { u, v }), l.b); let own = solo(l, p, u, v) - (legs[i].was?.u === u && legs[i].was.v === v ? .04 : 0); for (const f of still) own += pair(l, p, f, f.p) + pair(f, f.p, l, p); return { p, u, v, own }; })).sort((a, b) => a.own - b.own));
  const pick = tries.map(t => t[0]), order = L.map((_, i) => i).sort((a, b) => L[b].len - L[a].len);
  for (let n = 0; n < sweeps; n++) { let moved = false; for (const i of order) { let best = null, low = Infinity; for (const t of tries[i]) { if (t.own >= low) break; let c = t.own; for (const j of order) { if (j === i || !n && order.indexOf(j) > order.indexOf(i)) continue; c += pair(L[i], t.p, L[j], pick[j].p) + pair(L[j], pick[j].p, L[i], t.p); if (c >= low) break; } if (c < low) { low = c; best = t; } } if (best !== pick[i]) { pick[i] = best; moved = true; } } if (!moved && n) break; }
  return pick.map(({ u, v }) => ({ u, v }));
}
