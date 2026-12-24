// node scripts/model/put.mjs <模型编号> <改好的.glb> [--fit]   把改好的 .glb 变成网页用的文件，换掉 public/lm/ 里的那座。
// 位置和大小照 take.mjs 取出来的不变；--fit 用于整个重做的模型：自动居中、贴地、缩放到一样大。
// 从关卡切的模型带着游戏烘好的光影：没动的地方逐点搬回来，新加的地方取最近处的光影。自己建的重新算遮蔽。
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import sharp from 'sharp';
import { MeshoptSimplifier as MS } from 'meshoptimizer';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { LM, EXT, SIZE, work, args, need, die, readLm2, cells, sheet } from './common.mjs';
import { shade } from './shade.mjs';
await MS.ready;
const { _: [id, file], o: opt } = args(); need(id); const D = work(id), B = path.join(D, 'before'), MAX = 60000;
if (!file || !fs.existsSync(file)) die('没找到要放回去的 .glb：' + (file || '（没写）')); if (!fs.existsSync(path.join(B, id + '.lm2'))) die('先运行 take.mjs 把原来的取出来');
const old = readLm2(path.join(B, id + '.lm2')), h0 = old.h, cell = h0.cell, doc = await new NodeIO().registerExtensions(ALL_EXTENSIONS).read(file).catch(e => die(`读不了 ${file}：${e.message}。导出时关掉“压缩”再试`));
// 一、读出三角形，按材质归到一起
const groups = new Map(), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; let bare = 0, colored = 0;
for (const s of doc.getRoot().listScenes()) s.traverse(n => { if (!n.getMesh()) return; const w = n.getWorldMatrix(), flip = w[0] * (w[5] * w[10] - w[6] * w[9]) - w[4] * (w[1] * w[10] - w[2] * w[9]) + w[8] * (w[1] * w[6] - w[2] * w[5]) < 0;
  for (const p of n.getMesh().listPrimitives()) { if (p.getMode() !== 4) continue; const m = p.getMaterial(), g = groups.get(m) || groups.set(m, { m, P: [], U: [], I: [] }).get(m), a = p.getAttribute('POSITION'), tr = m?.getBaseColorTextureInfo()?.getExtension('KHR_texture_transform'), u = p.getAttribute('TEXCOORD_' + (tr?.getTexCoord() ?? m?.getBaseColorTextureInfo()?.getTexCoord() ?? 0)), ix = p.getIndices(), at = g.P.length / 3, e = []; if (m?.getBaseColorTexture() && !u) bare++; if (p.getAttribute('COLOR_0')) colored++;
    const [ox, oy] = tr?.getOffset() || [0, 0], [sx, sy] = tr?.getScale() || [1, 1], r = tr?.getRotation() || 0, c = Math.cos(r), q = Math.sin(r);
    for (let i = 0; i < a.getCount(); i++) { a.getElement(i, e); for (let k = 0; k < 3; k++) { const v = w[k] * e[0] + w[k + 4] * e[1] + w[k + 8] * e[2] + w[k + 12]; if (!Number.isFinite(v)) die('模型里有坏掉的点（坐标不是数字）'); g.P.push(v); lo[k] = Math.min(lo[k], v); hi[k] = Math.max(hi[k], v); } if (u) { u.getElement(i, e); const x = e[0] * sx, y = e[1] * sy; g.U.push(x * c + y * q + ox, -x * q + y * c + oy); } else g.U.push(0, 0); }
    const N = ix ? ix.getCount() : a.getCount(), J = i => at + (ix ? ix.getScalar(i) : i); for (let i = 0; i + 2 < N; i += 3) g.I.push(...(flip ? [J(i + 1), J(i), J(i + 2)] : [J(i), J(i + 1), J(i + 2)])); } });
if (!groups.size) die('这个文件里没有模型'); if (groups.size > 64) die(`用了 ${groups.size} 种材质，最多 64 种，合并一些再导出`);
// 二、对齐到网页的坐标：圆盘半径是 1
let cx = 0, cz = 0, floor = 0, R = SIZE; if (opt.fit) { cx = (lo[0] + hi[0]) / 2; cz = (lo[2] + hi[2]) / 2; floor = lo[1]; R = 0; for (const g of groups.values()) for (let i = 0; i < g.P.length; i += 3) R = Math.max(R, Math.hypot(g.P[i] - cx, g.P[i + 2] - cz)); R = Math.max(R, (hi[1] - lo[1]) / 2.2, 1e-6); }
let far = 0, top = 0; for (const g of groups.values()) for (let i = 0; i < g.P.length; i += 3) { g.P[i] = (g.P[i] - cx) / R; g.P[i + 1] = (g.P[i + 1] - floor) / R; g.P[i + 2] = (g.P[i + 2] - cz) / R; far = Math.max(far, Math.hypot(g.P[i], g.P[i + 2])); top = Math.max(top, g.P[i + 1]); }
let oldFar = 0; for (let i = 0; i < h0.n; i++) oldFar = Math.max(oldFar, Math.hypot(old.pos[i * 4], old.pos[i * 4 + 2]) * h0.scale / 32767);
if (!opt.fit && (far > oldFar * 1.25 || far < oldFar * .6)) die(`大小和原来差太多：原来半径 ${(oldFar * SIZE).toFixed(0)} 米，现在 ${(far * SIZE).toFixed(0)} 米。\n  不小心缩放了就改回去；整个重做的，加 --fit`); if (top > h0.scale * .98) die(`太高了：${(top * SIZE).toFixed(0)} 米，最多 ${(h0.scale * 98).toFixed(0)} 米`);
// 三、三角形太多就精简
const count = () => [...groups.values()].reduce((s, g) => s + g.I.length / 3, 0), raw = count(), cap = Math.max(MAX, h0.i / 3); if (raw > cap) { const G = [...groups.values()].map(g => ({ g, I: new Uint32Array(g.I), P: new Float32Array(g.P), U: new Float32Array(g.U) })), cut = (x, e) => x.I.length <= 12 ? x.I : MS.simplifyWithAttributes(x.I, x.P, 3, x.U, 2, [.02, .02], null, 12, e, ['ErrorAbsolute', 'Prune'])[0]; let a = 0, b = .1; for (let i = 0; i < 11; i++) { const e = (a + b) / 2; if (G.reduce((s, x) => s + cut(x, e).length / 3, 0) > cap) a = e; else b = e; } for (const x of G) x.g.I = Array.from(cut(x, b)); if (count() > cap * 1.1) die(`三角形太多：${raw} 个，自动精简后还有 ${count()} 个。请减到 ${cap} 以下`); }
// 四、贴图：一种材质一格。L00 这样的名字对应原来那一格
const list = [...groups.values()].filter(g => g.I.length), pics = [], from = [], oldPics = await cells(path.join(B, id + '.webp'), cell, h0.layers); let clear = 0, same = 0;
for (const g of list) { const m = g.m, t = m?.getBaseColorTexture(), f = m?.getBaseColorFactor() || [.8, .8, .8, 1], k = /^L(\d\d)(\.\d+)?$/.exec(m?.getName() || ''), src = k && +k[1] < h0.layers ? +k[1] : -1; from.push(src); const gain = f.slice(0, 3).map(v => Math.min(1, Math.max(0, v)) ** (1 / 2.2)), mode = m?.getAlphaMode() || 'OPAQUE'; if (mode === 'BLEND') clear++;
  let o = Buffer.alloc(cell * cell * 4, 255); if (t) { const img = sharp(Buffer.from(t.getImage()), { limitInputPixels: 8192 * 8192 }), rgb = await img.clone().removeAlpha().toColourspace('srgb').resize(cell, cell, { fit: 'fill' }).raw().toBuffer(), a = mode === 'OPAQUE' ? null : await img.clone().ensureAlpha().extractChannel(3).resize(cell, cell, { fit: 'fill' }).raw().toBuffer(), A = mode === 'MASK' ? .42 / Math.max(.02, m.getAlphaCutoff()) : 1; for (let i = 0; i < cell * cell; i++) { o[i * 4] = rgb[i * 3]; o[i * 4 + 1] = rgb[i * 3 + 1]; o[i * 4 + 2] = rgb[i * 3 + 2]; if (a) o[i * 4 + 3] = Math.min(255, a[i] * A); } }
  if (src >= 0) { let d = 0; for (let i = 0; i < o.length; i++) d = Math.max(d, i % 4 === 3 ? 0 : Math.abs(o[i] - oldPics[src][i]) * (oldPics[src][i | 3] > 106)); if (d <= 3) { o = oldPics[src]; same++; } }
  if (gain.some(v => v < .999)) { o = Buffer.from(o); for (let i = 0; i < o.length; i++) if (i % 4 < 3) o[i] *= gain[i % 4]; } pics.push(o); }
// 五、排成一串点；贴图坐标挪到 0 以上
const V = [], UV = [], L = [], IX = []; list.forEach((g, l) => { const map = new Map(); for (let k = 0; k < g.I.length; k += 3) { const t = [g.I[k], g.I[k + 1], g.I[k + 2]], u0 = Math.floor(Math.min(...t.map(i => g.U[i * 2])) + 1e-5), v0 = Math.floor(Math.min(...t.map(i => g.U[i * 2 + 1])) + 1e-5); for (const i of t) { const key = h0.lit ? k + '|' + i : i + '|' + u0 + '|' + v0; let j = map.get(key); if (j == null) { j = L.length; map.set(key, j); V.push(g.P[i * 3], g.P[i * 3 + 1], g.P[i * 3 + 2]); UV.push(Math.max(0, g.U[i * 2] - u0), Math.max(0, g.U[i * 2 + 1] - v0)); L.push(l); } IX.push(j); } } });
const n = L.length, sc = h0.scale, { ao, lit, kept } = shade({ V, UV, L, IX, from, old });
const pos = new Int16Array(n * 4); for (let i = 0; i < n; i++) { for (let a = 0; a < 3; a++) pos[i * 4 + a] = Math.max(-32767, Math.min(32767, Math.round(V[i * 3 + a] / sc * 32767))); pos[i * 4 + 3] = L[i] << 8 | ao[i]; }
// 六、写成旧格式，再用 lm2.mjs 压成网页用的四个文件
const T = path.join(D, 'tmp'), OUT = path.join(D, 'after'); for (const d of [T, OUT]) { fs.rmSync(d, { recursive: true, force: true }); fs.mkdirSync(d, { recursive: true }); }
const { parts: _p, uvk: _u, n: _n, i: _i, wide: _w, ...keep } = h0, wide = n >= 65536, idx = wide ? Uint32Array.from(IX) : Uint16Array.from(IX), head = { ...keep, n, i: idx.length, wide, top: +top.toFixed(3), layers: list.length }; if (h0.lit) head.mats = from.map(l => l < 0 ? [0, 0, 0, 0] : h0.mats[l]);
const js = Buffer.from(JSON.stringify(head)), pad = Buffer.alloc((4 - js.length % 4) % 4, 32), len = Buffer.alloc(4); len.writeUInt32LE(js.length + pad.length); fs.writeFileSync(path.join(T, id + '.lm'), Buffer.concat([len, js, pad, Buffer.from(pos.buffer), Buffer.from(new Float32Array(UV).buffer), ...(lit ? [Buffer.from(lit.buffer)] : []), Buffer.from(idx.buffer)]));
await sheet(pics, cell, path.join(T, id + '.webp'), { quality: 90, alphaQuality: 90 });
if (h0.lit) { const N = await cells(path.join(B, id + '.n.webp'), h0.ncell, h0.layers), flat = Buffer.alloc(h0.ncell ** 2 * 4); for (let i = 0; i < flat.length; i += 4) flat.set([128, 128, 215, 255], i); await sheet(from.map(l => l < 0 ? flat : N[l]), h0.ncell, path.join(T, id + '.n.webp'), { quality: 92, alphaQuality: 92 }); }
execFileSync(process.execPath, [path.join(import.meta.dirname, 'lm2.mjs'), T, OUT, id]); fs.rmSync(T, { recursive: true, force: true });
const made = EXT.filter(e => fs.existsSync(path.join(OUT, id + e))), mb = d => (EXT.reduce((s, e) => s + (fs.existsSync(path.join(d, id + e)) ? fs.statSync(path.join(d, id + e)).size : 0), 0) / 1e6).toFixed(2); for (const e of made) fs.copyFileSync(path.join(OUT, id + e), path.join(LM, id + e));
console.log(`放回去了：${made.map(e => 'public/lm/' + id + e).join('、')}
三角形 ${h0.i / 3} → ${IX.length / 3}${raw > cap ? `（你的文件有 ${raw} 个，已自动精简）` : ''}；贴图 ${h0.layers} → ${list.length} 种，其中 ${same} 种没变；大小 ${mb(B)} → ${mb(OUT)} MB${lit ? `；${(kept * 100).toFixed(0)}% 的点沿用原来的游戏光影，其余取最近处的` : ''}`);
for (const [v, t] of [[bare, `${bare} 块有贴图却没展 UV，颜色会不对`], [clear, `${clear} 种半透明材质：网页只分“看得见”和“镂空”，会变成其中一种`], [colored, `${colored} 块带顶点颜色，网页不认，要画进贴图`]]) if (v) console.log('注意：' + t); console.log(`接着看前后对比：node scripts/model/compare.mjs ${id}`);
