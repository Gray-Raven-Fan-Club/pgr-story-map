// 两份模型差在哪几处。a、b 是三角形三个角连着排的坐标（圆盘半径是 1）。返回 [{ x, y, z, r }]，改动最大的在前，最多三处；差太多（整个重做）就返回空的。
export function where(a, b) {
  const Q = .003, mid = (p, i, k) => (p[i + k] + p[i + 3 + k] + p[i + 6 + k]) / 3, key = (x, y, z) => (x + 2000) * 16777216 + (y + 2000) * 4096 + z + 2000, set = p => { const s = new Set(); for (let i = 0; i < p.length; i += 9) s.add(key(...[0, 1, 2].map(k => Math.round(mid(p, i, k) / Q)))); return s; };
  const lost = (p, s) => { const o = []; for (let i = 0; i < p.length; i += 9) { const c = [0, 1, 2].map(k => mid(p, i, k)), [x, y, z] = c.map(v => Math.round(v / Q)); let hit = false; for (let d = 0; d < 27 && !hit; d++) hit = s.has(key(x + d % 3 - 1, y + (d / 3 | 0) % 3 - 1, z + (d / 9 | 0) - 1)); if (!hit) { const u = [0, 1, 2].map(k => p[i + 3 + k] - p[i + k]), v = [0, 1, 2].map(k => p[i + 6 + k] - p[i + k]); o.push([...c, Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0])]); } } return o; };
  const diff = [...lost(b, set(a)), ...lost(a, set(b))]; if (!diff.length || diff.length > (a.length + b.length) / 9 * .4) return [];
  // 按 8 米一格归堆，挨着的格子算一处
  const G = .08, cell = new Map(); for (const d of diff) { const k = Math.floor(d[0] / G) + ',' + Math.floor(d[2] / G); (cell.get(k) || cell.set(k, []).get(k)).push(d); } const out = [];
  while (cell.size) { const [first] = cell.keys(), todo = [first], got = [...cell.get(first)]; cell.delete(first); while (todo.length) { const [x, z] = todo.pop().split(',').map(Number); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { const k = (x + i) + ',' + (z + j); if (cell.has(k)) { got.push(...cell.get(k)); cell.delete(k); todo.push(k); } } }
    const lo = [0, 1, 2].map(k => Math.min(...got.map(d => d[k]))), hi = [0, 1, 2].map(k => Math.max(...got.map(d => d[k]))); out.push({ x: (lo[0] + hi[0]) / 2, y: (lo[1] + hi[1]) / 2, z: (lo[2] + hi[2]) / 2, r: Math.min(.8, Math.max(.1, Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) * .8)), area: got.reduce((s, d) => s + d[3], 0) }); }
  return out.sort((p, q) => q.area - p.area).slice(0, 3);
}
