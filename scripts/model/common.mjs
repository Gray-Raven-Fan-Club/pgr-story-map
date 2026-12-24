// 几个模型工具共用：文件放哪、读 .lm2、切贴图格子。
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { MeshoptDecoder as MD } from 'meshoptimizer';
import { UVK } from './lmfile.mjs';
await MD.ready;
export const ROOT = path.resolve(import.meta.dirname, '../..'), LM = process.env.LM_DIR || path.join(ROOT, 'public/lm'), EXT = ['.lm2', '.far', '.webp', '.n.webp'];
export const SIZE = 100; // 取出来的 .glb 里，圆盘半径是 100 米
export const WORK = process.env.WORK_DIR || path.join(ROOT, 'work'), work = id => path.join(WORK, id), die = t => { console.error('✗ ' + t); process.exit(1); };
export const args = () => { const a = process.argv.slice(2), o = {}, _ = []; for (let i = 0; i < a.length; i++) if (a[i].startsWith('--')) o[a[i].slice(2)] = a[i + 1] == null || a[i + 1].startsWith('--') ? true : a[++i]; else _.push(a[i]); return { _, o }; };
const J = n => JSON.parse(fs.readFileSync(path.join(ROOT, 'public/data', n + '.json'), 'utf8'));
// 用到这个模型的地点；一座里有几处的，也算上
export const placeOf = id => { const all = [...J('earth'), ...J('other')], find = p => all.find(o => o.id === (p.of || p.id)) || {}; for (const p of [...J('earth'), ...Object.values(J('boards')).flatMap(b => b.places)]) for (const q of [p, ...(p.views || [])]) if (q.lm === id) { const o = find(p), name = p.name || o.name || p.id; return { ...o, ...p, ...q, name: q === p ? name : `${name} · ${q.name}`, own: /自己建的模型/.test(q.note || '') }; } };
export const need = id => { if (!/^[a-z0-9-]+$/.test(id || '')) die('要写模型编号，例如 hervoya-station'); return placeOf(id) || die(`地图上没有哪个地点在用 ${id}`); };
// 读网页用的精细版，还原成一个个点
export function readLm2(file) { const b = fs.readFileSync(file); if (b.toString('latin1', 0, 4) !== 'LM2 ') die(`${file} 不是 .lm2 文件`); const l = b.readUInt32LE(4), h = JSON.parse(b.subarray(8, 8 + l)), part = k => new Uint8Array(b.subarray(8 + l + h.parts[k][0], 8 + l + h.parts[k][0] + h.parts[k][1])), get = (k, n, w, mode) => { const o = new Uint8Array(n * w); MD.decodeGltfBuffer(o, n, w, part(k), mode); return o.buffer; };
  const pos = new Int16Array(get('p', h.n, 8, 'ATTRIBUTES')), t = new Uint16Array(get('c', h.n, 4, 'ATTRIBUTES')), uv = new Float32Array(h.n * 2), layer = new Uint8Array(h.n), lit = h.lit ? new Uint8Array(get('l', h.n, 4, 'ATTRIBUTES')) : null, x = get('x', h.i, h.wide ? 4 : 2, 'TRIANGLES');
  for (let i = 0; i < h.n; i++) { const w = pos[i * 4 + 3] & 65535, k = UVK[w >> 14] / 65535; layer[i] = w >> 8 & 63; pos[i * 4 + 3] = w & 0x3fff; uv[i * 2] = t[i * 2] * k; uv[i * 2 + 1] = t[i * 2 + 1] * k; }
  return { h, pos, uv, lit, layer, ix: h.wide ? new Uint32Array(x) : Uint32Array.from(new Uint16Array(x)) }; }
// 贴图文件横着 8 格，切成一格一张 RGBA
export async function cells(file, cell, n) { const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true }), W = info.width * 4; return Array.from({ length: n }, (_, i) => { const o = Buffer.alloc(cell * cell * 4); for (let y = 0; y < cell; y++) data.copy(o, y * cell * 4, ((i >> 3) * cell + y) * W + i % 8 * cell * 4, ((i >> 3) * cell + y) * W + (i % 8 + 1) * cell * 4); return o; }); }
export async function sheet(list, cell, file, opt) { const H = Math.max(1, Math.ceil(list.length / 8)) * cell, o = Buffer.alloc(8 * cell * H * 4, 255); list.forEach((c, i) => { for (let y = 0; y < cell; y++) c.copy(o, (((i >> 3) * cell + y) * 8 * cell + i % 8 * cell) * 4, y * cell * 4, (y + 1) * cell * 4); }); await sharp(o, { raw: { width: 8 * cell, height: H, channels: 4 } }).webp({ effort: 5, exact: true, ...opt }).toFile(file); }
