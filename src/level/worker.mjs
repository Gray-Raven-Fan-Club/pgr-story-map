// 后台线程：下载关卡、解压，按“材质 × 区块”合并成世界坐标的大网格，再建碰撞用的 BVH。主线程只管上传显卡。
import { MeshoptDecoder as D } from '../map/meshopt-js.mjs';
import { BufferGeometry, BufferAttribute } from 'three';
import { MeshBVH } from 'three-mesh-bvh';
const GEO = 16, INST = 5;
// 切线按贴图坐标现算，不占下载量。结果在 Unity 的左手系里，着色器直接用
function tangents(p, n, uv, ix) { const N = p.length / 3, A = new Float32Array(N * 3), B = new Float32Array(N * 3), out = new Int8Array(N * 4);
  for (let i = 0; i < ix.length; i += 3) { const a = ix[i], b = ix[i + 1], c = ix[i + 2], x1 = uv[b * 2] - uv[a * 2], x2 = uv[c * 2] - uv[a * 2], y1 = uv[b * 2 + 1] - uv[a * 2 + 1], y2 = uv[c * 2 + 1] - uv[a * 2 + 1], d = x1 * y2 - x2 * y1, r = d < 0 ? -1 : d > 0 ? 1 : 0; for (let k = 0; k < 3; k++) { const g = k ? 1 : -1, e = (p[b * 3 + k] - p[a * 3 + k]) * g, f = (p[c * 3 + k] - p[a * 3 + k]) * g, t = (e * y2 - f * y1) * r, s = (f * x1 - e * x2) * r; A[a * 3 + k] += t; A[b * 3 + k] += t; A[c * 3 + k] += t; B[a * 3 + k] += s; B[b * 3 + k] += s; B[c * 3 + k] += s; } }
  for (let i = 0; i < N; i++) { const nx = -n[i * 4] / 127, ny = n[i * 4 + 1] / 127, nz = n[i * 4 + 2] / 127; let x = A[i * 3], y = A[i * 3 + 1], z = A[i * 3 + 2]; const d = x * nx + y * ny + z * nz; x -= nx * d; y -= ny * d; z -= nz * d; let l = Math.hypot(x, y, z); if (l < 1e-12) { x = 1; y = z = 0; l = 1; } x /= l; y /= l; z /= l; const s = (ny * z - nz * y) * B[i * 3] + (nz * x - nx * z) * B[i * 3 + 1] + (nx * y - ny * x) * B[i * 3 + 2]; out[i * 4] = Math.round(x * 127); out[i * 4 + 1] = Math.round(y * 127); out[i * 4 + 2] = Math.round(z * 127); out[i * 4 + 3] = s < 0 ? -127 : 127; }
  return out; }
globalThis.onmessage = async ({ data: { url, fold = {}, small = false } }) => { try {
  // 断了自动再试两次，已经报上去的进度退回来
  const grab = async () => { let got = 0; try { const r = await fetch(url); if (!r.ok) throw Error('下载失败 ' + r.status); postMessage({ size: +r.headers.get('content-length') || 0 }); const count = new TransformStream({ transform(c, k) { got += c.length; postMessage({ got: c.length }); k.enqueue(c); } }); return await new Response(r.body.pipeThrough(count).pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); } catch (e) { if (got) postMessage({ got: -got }); throw e; } };
  let buf; for (let k = 0; ; k++) try { buf = await grab(); break; } catch (e) { if (k >= 2) throw e; await new Promise(r => setTimeout(r, 500 * 3 ** k)); }
  const n0 = new DataView(buf).getUint32(0, true), L = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n0))), base = 4 + n0; postMessage({ head: L });
  const S = L.parts, src = k => new Uint8Array(buf, base + S[k].o, S[k].b), vert = k => { if (!S[k]) return null; const o = new Uint8Array(S[k].n * S[k].st); D.decodeVertexBuffer(o, S[k].n, S[k].st, src(k)); return o; };
  const own = new Map(); for (let k = 0; k < (L.obj || []).length; k += 13) own.set(L.obj[k], L.obj.slice(k + 1, k + 13)); const V = vert('v').buffer, P = new Uint16Array(V), N = new Int8Array(V), UV = new Uint16Array(vert('uv').buffer), U1 = S.u1 && new Uint16Array(vert('u1').buffer), COL = vert('col'), X = new Float32Array(vert('x').buffer), ib = new Uint8Array(S.ix.n * 4); D.decodeIndexBuffer(ib, S.ix.n, 4, src('ix')); const IX = new Uint32Array(ib.buffer);
  const n = L.inst.length / INST, G = L.geo, all = new Float32Array(6).fill(1e9); all.fill(-1e9, 3);
  // 先量范围，区块大小按关卡大小定
  let it = Array.from({ length: n }, (_, i) => { const [g, mat, lm, flag, so] = L.inst.slice(i * INST, i * INST + INST), q = g * GEO, m = X.subarray(i * 16, i * 16 + 16), s = G[q + 7]; return { q, w: own.get(i), mat, lm, solid: flag & 1, sky: flag & 2, two: flag & 4, so, m, st: m.subarray(12, 16), vb: G[q], vn: G[q + 1], io: G[q + 2], in: G[q + 3], lo: [G[q + 4], G[q + 5], G[q + 6]], s, ul: [G[q + 8], G[q + 9]], us: G[q + 10], l1: [G[q + 11], G[q + 12]], ls: G[q + 13], lb: G[q + 14], cb: G[q + 15] }; });
  // 手机上，草木多到一种就有六十万个顶点的，隔一棵种一棵，省一半内存
  if (small) { const N = {}, seen = {}; for (const i of it) if (i.w && !i.solid) N[i.mat] = (N[i.mat] || 0) + i.vn; it = it.filter(i => !i.w || i.solid || N[i.mat] < 6e5 || (seen[i.mat] = (seen[i.mat] || 0) + 1) % 2); }
  for (const i of it) { const hi = [0, 0, 0]; for (let v = 0; v < i.vn; v++) for (let a = 0; a < 3; a++) hi[a] = Math.max(hi[a], P[(i.vb + v) * 4 + a]); i.c = [0, 1, 2].map(a => i.m[a] * (i.lo[0] + hi[0] * i.s / 2) + i.m[3 + a] * (i.lo[1] + hi[1] * i.s / 2) + i.m[6 + a] * (i.lo[2] + hi[2] * i.s / 2) + i.m[9 + a]); i.r = Math.max(...hi) * i.s * Math.max(Math.hypot(i.m[0], i.m[1], i.m[2]), Math.hypot(i.m[3], i.m[4], i.m[5]), Math.hypot(i.m[6], i.m[7], i.m[8])); }
  const CELL = 40, groups = new Map(); let cv = 0, ci = 0;
  for (const i of it) { const M = L.mat[i.mat], solo = fold[i.mat] || i.r > 70, key = [i.mat, i.lm, i.sky, i.so, solo ? 'x' + i.q + '_' + i.c.map(Math.round) : Math.floor(i.c[0] / CELL) + ',' + Math.floor(i.c[2] / CELL)].join('|');
    let q = groups.get(key); if (!q) groups.set(key, q = { mat: i.mat, lm: i.lm, sky: i.sky, so: i.so, n: 0, i: 0, list: [], col: false }); q.n += i.vn; q.i += i.in; q.list.push(i); if (i.cb >= 0) q.col = true; if (i.solid) { cv += i.vn; ci += i.in; } }
  const CP = new Float32Array(cv * 3), CI = new Uint32Array(ci); let co = 0, cio = 0;
  for (const q of groups.values()) {
    const pos = new Float32Array(q.n * 3), nor = new Int8Array(q.n * 4), uv = new Float32Array(q.n * 2), uv1 = q.lm >= 0 ? new Uint16Array(q.n * 2) : q.list[0].two ? new Float32Array(q.n * 2) : null, col = q.col ? new Uint8Array(q.n * 4).fill(255) : null, obj = q.list[0].w ? new Float32Array(q.n * 12) : null, ix = q.n > 65535 ? new Uint32Array(q.i) : new Uint16Array(q.i); let vo = 0, io = 0; const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (const i of q.list) { const m = i.m, c = [m[4] * m[8] - m[5] * m[7], m[5] * m[6] - m[3] * m[8], m[3] * m[7] - m[4] * m[6], m[2] * m[7] - m[1] * m[8], m[0] * m[8] - m[2] * m[6], m[1] * m[6] - m[0] * m[7], m[1] * m[5] - m[2] * m[4], m[2] * m[3] - m[0] * m[5], m[0] * m[4] - m[1] * m[3]], det = m[0] * c[0] + m[1] * c[1] + m[2] * c[2], sg = det < 0 ? -1 : 1;
      for (let v = 0; v < i.vn; v++) { const s = i.vb + v, d = vo + v, x = i.lo[0] + P[s * 4] * i.s, y = i.lo[1] + P[s * 4 + 1] * i.s, z = i.lo[2] + P[s * 4 + 2] * i.s;
        for (let a = 0; a < 3; a++) { const w = m[a] * x + m[3 + a] * y + m[6 + a] * z + m[9 + a]; pos[d * 3 + a] = w; if (w < lo[a]) lo[a] = w; if (w > hi[a]) hi[a] = w; }
        let nx = N[s * 8 + 6] / 127, ny = N[s * 8 + 7] / 127; const nz = 1 - Math.abs(nx) - Math.abs(ny); if (nz < 0) { const a = (1 - Math.abs(ny)) * (nx >= 0 ? 1 : -1); ny = (1 - Math.abs(nx)) * (ny >= 0 ? 1 : -1); nx = a; }
        const ax = (c[0] * nx + c[3] * ny + c[6] * nz) * sg, ay = (c[1] * nx + c[4] * ny + c[7] * nz) * sg, az = (c[2] * nx + c[5] * ny + c[8] * nz) * sg, l = 127 / (Math.hypot(ax, ay, az) || 1); nor[d * 4] = Math.round(ax * l); nor[d * 4 + 1] = Math.round(ay * l); nor[d * 4 + 2] = Math.round(az * l);
        uv[d * 2] = i.ul[0] + UV[s * 2] * i.us; uv[d * 2 + 1] = i.ul[1] + UV[s * 2 + 1] * i.us;
        if (uv1 && i.lb >= 0 && i.two) { const e = (i.lb + v) * 2; uv1[d * 2] = (i.l1[0] + U1[e] * i.ls) * i.st[0] + i.st[2]; uv1[d * 2 + 1] = (i.l1[1] + U1[e + 1] * i.ls) * i.st[1] + i.st[3]; }
        else if (uv1 && i.lb >= 0) { const e = (i.lb + v) * 2; uv1[d * 2] = Math.round(65535 * Math.min(1, Math.max(0, (i.l1[0] + U1[e] * i.ls) * i.st[0] + i.st[2]))); uv1[d * 2 + 1] = Math.round(65535 * Math.min(1, Math.max(0, (i.l1[1] + U1[e + 1] * i.ls) * i.st[1] + i.st[3]))); }
        if (obj && i.w) obj.set(i.w, d * 12);
        if (col && i.cb >= 0) for (let a = 0; a < 4; a++) col[d * 4 + a] = COL[(i.cb + v) * 4 + a]; }
      for (let e = 0; e < i.in; e += 3) { ix[io + e] = IX[i.io + e] + vo; ix[io + e + 1] = IX[i.io + e + 1] + vo; ix[io + e + 2] = IX[i.io + e + 2] + vo; }
      if (i.solid) { CP.set(pos.subarray(vo * 3, (vo + i.vn) * 3), co * 3); for (let e = 0; e < i.in; e++) CI[cio + e] = IX[i.io + e] + co; co += i.vn; cio += i.in; }
      vo += i.vn; io += i.in; }
    const M = L.mat[q.mat], tan = /in vec4 tangent/.test(L.sh[M.sh[q.lm >= 0 ? 1 : 0]]?.[0]) ? tangents(pos, nor, uv, ix) : null;
    const tr = [pos, nor, uv, uv1, col, obj, tan, ix].filter(Boolean).map(a => a.buffer); postMessage({ part: { mat: q.mat, lm: q.lm, sky: q.sky, so: q.so, pos, nor, uv, uv1, col, obj, tan, ix, lo, hi } }, tr); }
  postMessage({ parts: groups.size });
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(CP, 3)); g.setIndex(new BufferAttribute(CI, 1)); const bvh = new MeshBVH(g, { targetLeafSize: 12 }), s = MeshBVH.serialize(bvh, { cloneBuffers: false }); postMessage({ bvh: { s, pos: CP, tris: ci / 3 } }, [CP.buffer, ...new Set([...s.roots, s.index?.buffer].filter(b => b instanceof ArrayBuffer))]);
} catch (e) { postMessage({ error: e.message + '\n' + e.stack }); } };
