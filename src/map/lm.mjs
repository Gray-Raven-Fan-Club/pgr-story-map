// 地标文件（.lm2 / .far）的读取，以及“先小模型、走近再换精细版”的调度。格式见 docs/模型.md。
import * as T from 'three';
import { MeshoptDecoder as D } from './meshopt-js.mjs'; // meshoptimizer 官方的纯 JS 解码器（MIT）。WebAssembly 版更快，但网站的安全策略不许跑它
const wait = ms => new Promise(r => setTimeout(r, ms));

export function parse(buf) {
  const v = new DataView(buf); if (v.getUint32(0, true) !== 0x20324d4c) throw new Error('不是 LM2 文件');
  const hl = v.getUint32(4, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, hl))), part = k => h.parts[k] && new Uint8Array(buf, 8 + hl + h.parts[k][0], h.parts[k][1]);
  const get = (k, n, w, mode) => { const o = new Uint8Array(n * w); D.decodeGltfBuffer(o, n, w, part(k), mode); return o.buffer; }, z = h.wide ? 4 : 2, g = new T.BufferGeometry();
  g.setAttribute('aP', new T.BufferAttribute(new Int16Array(get('p', h.n, 8, 'ATTRIBUTES')), 4)); g.setAttribute('aT', new T.BufferAttribute(new Uint16Array(get('c', h.n, 4, 'ATTRIBUTES')), 2, true)); if (h.lit) g.setAttribute('aL', new T.BufferAttribute(new Uint8Array(get('l', h.n, 4, 'ATTRIBUTES')), 4, true));
  const ix = get('x', h.i, z, 'TRIANGLES'); g.setIndex(new T.BufferAttribute(h.wide ? new Uint32Array(ix) : new Uint16Array(ix), 1)); g.boundingSphere = new T.Sphere(new T.Vector3(0, h.top / 2, 0), 1.3 + h.top / 2);
  return { h, g, part };
}
// 一条射线打在模型的哪里：o 起点、d 方向，都在模型自己的坐标里。返回走多远，没打中是无穷大
export function strike(g, k, o, d) {
  const P = g.getAttribute('aP').array, I = g.index.array, s = k / 32767, ox = o.x / s, oy = o.y / s, oz = o.z / s, { x: dx, y: dy, z: dz } = d; let best = Infinity;
  for (let i = 0; i < I.length; i += 3) { const a = I[i] * 4, b = I[i + 1] * 4, c = I[i + 2] * 4, ax = P[a], ay = P[a + 1], az = P[a + 2], ux = P[b] - ax, uy = P[b + 1] - ay, uz = P[b + 2] - az, vx = P[c] - ax, vy = P[c + 1] - ay, vz = P[c + 2] - az;
    const hx = dy * vz - dz * vy, hy = dz * vx - dx * vz, hz = dx * vy - dy * vx, det = ux * hx + uy * hy + uz * hz; if (det === 0) continue; const sx = ox - ax, sy = oy - ay, sz = oz - az, u = (sx * hx + sy * hy + sz * hz) / det; if (u < 0 || u > 1) continue;
    const qx = sy * uz - sz * uy, qy = sz * ux - sx * uz, qz = sx * uy - sy * ux, v = (dx * qx + dy * qy + dz * qz) / det; if (v < 0 || u + v > 1) continue; const t = (vx * qx + vy * qy + vz * qz) / det; if (t > 0 && t < best) best = t; }
  return best * s;
}
export const bitmap = blob => createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
// 贴图格子切成数组贴图。每做几毫秒就让一次路，免得转镜头时卡一下。
export async function cells(img, cell, from, n) {
  const c = new OffscreenCanvas(cell, cell), x = c.getContext('2d', { willReadFrequently: true }), data = new Uint8Array(cell * cell * 4 * n); let t = performance.now();
  for (let i = 0; i < n; i++) { x.clearRect(0, 0, cell, cell); x.drawImage(img, i % 8 * from, (i >> 3) * from, from, from, 0, 0, cell, cell); data.set(x.getImageData(0, 0, cell, cell).data, i * cell * cell * 4); if (performance.now() - t > 5) { await wait(0); t = performance.now(); } } img.close();
  const tex = new T.DataArrayTexture(data, cell, cell, n); tex.format = T.RGBAFormat; tex.wrapS = tex.wrapT = T.RepeatWrapping; tex.minFilter = T.LinearMipmapLinearFilter; tex.magFilter = T.LinearFilter; tex.generateMipmaps = true; tex.anisotropy = 4; tex.needsUpdate = true;
  // 每格贴图的平均底色，算曝光用
  tex.userData = { mean: Array.from({ length: n }, (_, i) => { let s = 0, w = 0; for (let j = 0; j < 256; j++) { const o = (i * cell * cell + ((j >> 4) + .5) / 16 * cell * cell + (((j & 15) + .5) / 16 * cell | 0) | 0) * 4; if (data[o + 3] > 100) { s += Math.pow((data[o] * .3 + data[o + 1] * .59 + data[o + 2] * .11) / 255, 2.2); w++; } } return w ? s / w : .2; }) }; return tex;
}
const read = async (url, signal) => { const r = await fetch(url, { signal }); if (!r.ok) throw new Error(r.status + ' ' + url); return r; };

// root：模型目录，换成别的网址就能挪到对象存储。make(h, tex, nrm, p, g) 返回材质，可以是 Promise。put(p, g, mat, h, foot) 第一次放进场景。
export function streamer({ gl, root, small, make, put, eye, view }) {
  // 模型在屏幕上的直径（实际像素）超过 SHARP 才下精细版；小于七成就允许收回。
  const SHARP = 150, BUDGET = (small ? 96 : 320) * 1048576, AT_ONCE = small ? 1 : 3, live = new Set(), busy = new Map(), fail = new Map(), cam = new T.PerspectiveCamera(), fr = new T.Frustum(), ball = new T.Sphere(), mat4 = new T.Matrix4();
  const seen = []; let list = [], calls = [], off = false;
  const build = async (p, far, signal) => { const base = root + p.lm, [{ h, g, part }, a, b] = await Promise.all([read(base + (far ? '.far' : '.lm2'), signal).then(r => r.arrayBuffer()).then(parse), ...far ? [] : [read(base + '.webp', signal).then(r => r.blob()).then(bitmap), p.far.h.lit && read(base + '.n.webp', signal).then(r => r.blob()).then(bitmap)]]);
    const img = far ? await bitmap(new Blob([part('t')])) : a, nim = h.lit && (far ? await bitmap(new Blob([part('b')])) : b), size = far ? h.cell : small ? 128 : h.cell, ns = far ? h.ncell : 128;
    const tex = await cells(img, size, h.cell, h.layers), nrm = nim && await cells(nim, ns, h.ncell, h.layers), bytes = (h.layers * (size * size + (nim ? ns * ns : 0)) * 4 * 4 / 3) + h.n * 16 + h.i * (h.wide ? 4 : 2); return { h, g, mat: await make(h, tex, nrm, p, g), tex, nrm, bytes, foot: far && part('f') }; };
  const drop = m => { m.g.dispose(); m.mat.dispose(); m.tex.dispose(); m.nrm?.dispose(); };
  const swap = (p, m) => { p.mesh.geometry = m.g; p.mesh.material = m.mat; };
  const far = async p => { for (let n = 0; ; n++) try { const m = await build(p, true); p.far = m; put(p, m.g, m.mat, m.h, m.foot); list.push(p); return p.mesh; } catch (e) { if (n >= 2 || off) throw e; await wait(800 * 3 ** n); } };
  const near = async p => { const c = new AbortController(); busy.set(p, c); try { const m = await build(p, false, c.signal); if (off || c.signal.aborted || p.gone) return drop(m); gl.initTexture(m.tex); if (m.nrm) gl.initTexture(m.nrm); p.near = m; p.used = performance.now(); live.add(p); swap(p, m); fail.delete(p); } catch (e) { if (e.name !== 'AbortError') { const f = fail.get(p) || { n: 0 }; f.n++; f.at = performance.now() + 4000 * f.n; fail.set(p, f); if (f.n === 1) console.warn('精细版没下来，先用小模型', p.lm, e.message); } } finally { if (busy.get(p) === c) busy.delete(p); } };
  // 原地换成同一处的另一座：小模型先下好再换，中间不空着；只认最后一次点的。
  const change = async (p, o) => { p.next = o; for (let i = 0; !p.far; i++) { if (off || i > 100) return false; await wait(200); } const q = { ...o, r: p.r }, m = await build(q, true); if (off || p.next !== o) return drop(m), false; busy.get(p)?.abort(); busy.delete(p); fail.delete(p); if (p.near) { live.delete(p); drop(p.near); p.near = null; } drop(p.far); p.far = m; for (const k of ['lm', 'turn', 'k', 'light', 'dim', 'lift', 'up', 'expo']) p[k] = q[k]; swap(p, m); return m; };
  const remove = p => { const i = list.indexOf(p); if (i >= 0) list.splice(i, 1); p.next = null; busy.get(p)?.abort(); busy.delete(p); fail.delete(p); live.delete(p); if (p.near) drop(p.near); if (p.far) drop(p.far); p.near = p.far = null; };
  const shed = keep => { let sum = 0; for (const p of live) sum += p.near.bytes; for (const p of [...live].sort((a, b) => a.used - b.used)) { if (sum <= BUDGET) break; if (keep.has(p)) continue; sum -= p.near.bytes; swap(p, p.far); drop(p.near); p.near = null; live.delete(p); } };
  // 按镜头要去的地方算，不按飞过的地方算：一起飞就开始下终点那几座，路过的不下。
  const want = () => { eye(cam); fr.setFromProjectionMatrix(mat4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); const k = view().h * gl.getPixelRatio() / Math.tan(cam.fov * Math.PI / 360), out = []; for (const p of list) { if (!p.mesh?.visible) continue; const r = p.r * (p.k || 1); ball.center.set(p.mesh.position.x, p.mesh.position.y + r * p.tall * .5, p.mesh.position.z); ball.radius = r * (1 + p.tall * .5); if (!fr.intersectsSphere(ball)) continue; const px = r * k / Math.max(1, ball.center.distanceTo(cam.position)); if (px > SHARP * (p.near ? .7 : 1)) out.push([p, px]); } return out.sort((a, b) => b[1] - a[1]).map(q => q[0]); };
  const tick = () => { if (off) return; const now = performance.now(), W = want(), keep = new Set(W); for (const p of W) if (p.near) p.used = now; for (const [p, c] of busy) if (!keep.has(p)) c.abort(); shed(keep);
    let sum = 0; for (const p of live) sum += p.near.bytes; for (const p of W) { if (busy.size >= AT_ONCE || sum > BUDGET) break; const f = fail.get(p); if (!p.near && !busy.has(p) && !(f && (f.n > 3 || now < f.at))) near(p); }
    seen.length = 0; seen.push(...W); if (!busy.size && !W.some(p => !p.near && !(fail.get(p)?.n > 0) && sum <= BUDGET)) { for (const f of calls) f(); calls = []; } };
  return { far, change, remove, tick, live, busy, seen, sharp: () => new Promise(r => { tick(); calls.push(r); }), state: () => ({ 小模型: list.length, 精细: live.size, 在下: busy.size, 显存MB: +([...live].reduce((a, p) => a + p.near.bytes, 0) / 1048576).toFixed(1) }), stop() { off = true; for (const c of busy.values()) c.abort(); } };
}
