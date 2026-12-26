// 剧情点立在哪里。从落地的地方往外一格格走，走得到的地方才立，所以每个都能走过去看。
//   正文没写事情发生在场景里的哪一步，所以位置只是摆放：第一个在眼前，后面的一个接一个往远处去。
//   一次只算一小会儿，分在很多帧里算完，不卡画面。只有计算，不碰画面，能在 node 里直接测。
import { Vector3 } from 'three';
import { STEP, EYE } from './body.mjs';
const FAR = 46, MOST = 2600, GAP = 9, TIGHT = 2.4, DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]]; // 最远走多少米；最多看多少格；两个点最好隔几米；实在小的屋子最少隔几米
export function spots(body, yaw, n) {
  const { solid, spec } = body, o = new Vector3(), d = new Vector3(), f = new Vector3(), key = (i, k) => i * 4096 + k, from = body.feet.clone(), seen = new Map(), line = []; let head = 0, out = null;
  const inside = (x, z, y) => Math.hypot(x - spec.mid[0], z - spec.mid[2]) < body.dome(y) - 1.5;
  // 从一格走到旁边一格：中间没有墙，脚下每半米高低不超过一级台阶，站得下
  const step = (c, [dx, dz]) => { d.set(dx, 0, dz); for (const h of [STEP + .1, 1.2]) if (solid.hit(o.set(c.x, c.y + h, c.z), d, 1.35)) return null; let y = c.y; for (const t of [.5, 1]) { const g = body.floor(f.set(c.x + dx * t, y, c.z + dz * t), STEP, 1); if (g === null || Math.abs(g - y) > STEP) return null; y = g; } const p = { x: c.x + dx, y, z: c.z + dz, d: c.d + 1, open: 0 }; return inside(p.x, p.z, y) && !body.wedged(p, y) ? p : null; };
  if (n && !body.fly) { const c = { x: from.x, y: from.y, z: from.z, d: 0, open: 0, i: 0, k: 0 }; seen.set(key(2048, 2048), c); line.push(c); }
  // 落地就在半空的关卡，下面没有地面：立在眼前看得见的空中
  const air = () => { const res = []; for (const r of [9, 15, 22, 30]) for (const a of [0, .5, -.5, 1, -1, 1.6, -1.6, 2.4, -2.4, 3.1]) { d.set(-Math.sin(yaw + a), 0, -Math.cos(yaw + a)); const x = body.eye.x + d.x * r, z = body.eye.z + d.z * r; if (inside(x, z, body.eye.y) && !solid.hit(o.copy(body.eye), d, r + 1)) res.push({ x, y: body.eye.y - EYE, z, d: r, open: 4 }); } return res; };
  // 挑：四面都走得到的空地优先；第一个在眼前六七米，后面的挑离上一个最近、又和别的隔得开的
  const pick = () => { let all = [...seen.values()].filter(c => c.d >= 4 && c.open === 4); if (all.length < n * 3) all = [...seen.values()].filter(c => c.d >= 2); if (!all.length) all = air(); if (!all.length) return [];
    for (const c of all) c.r = Math.abs(Math.sin(c.x * 12.9 + c.z * 78.2) * 43758.5) % 1; /* 每格一个固定的零头，免得摆成整齐的方格 */ const ahead = c => { const x = c.x - from.x, z = c.z - from.z, l = Math.hypot(x, z) || 1; return (-Math.sin(yaw) * x - Math.cos(yaw) * z) / l; }, first = all.reduce((a, c) => { const s = Math.abs(c.d - 7) + (1 - ahead(c)) * 8; return !a || s < a[1] ? [c, s] : a; }, null)[0]; let best = [first];
    for (let gap = GAP; gap >= TIGHT; gap *= .8) { const got = [first]; while (got.length < n) { const last = got.at(-1); let to = null, w = 1e9; for (const c of all) { const l = Math.hypot(c.x - last.x, c.z - last.z) + c.r * 6; if (l < w && got.every(g => Math.hypot(c.x - g.x, c.z - g.z) >= gap)) { w = l; to = c; } } if (!to) break; got.push(to); } if (got.length > best.length) best = got; if (best.length >= n) break; } return best; };
  return { get done() { return !!out; }, get list() { return out || []; }, get cells() { return seen.size; },
    // ms：这一帧最多算多久
    run(ms = 2) { if (out) return true; const end = performance.now() + ms; while (head < line.length && seen.size < MOST) { const c = line[head++]; for (const v of DIRS) { const i = c.i + v[0], k = c.k + v[1], id = key(i + 2048, k + 2048), was = seen.get(id); if (was) { if (Math.abs(was.y - c.y) < 1) c.open++; continue; } if (c.d >= FAR) continue; const p = step(c, v); if (!p) continue; p.i = i; p.k = k; c.open++; seen.set(id, p); line.push(p); } if (performance.now() > end) return false; } out = pick(); return true; } };
}
