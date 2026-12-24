// node scripts/model/take.mjs <模型编号>   把地图上现在的模型取出来，变成 Blender 能打开的 work/<编号>/before.glb。自己建的和从关卡切的都行。
// 每种贴图是一个物体，材质叫 L00、L01……放回去时靠这个名字找回原来的法线和发光，不要改名。
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { Document, NodeIO } from '@gltf-transform/core';
import { LM, EXT, SIZE, work, args, need, die, readLm2, cells } from './common.mjs';
const { _: [id], o: opt } = args(), p = need(id), D = work(id), B = path.join(D, 'before');
if (fs.existsSync(path.join(D, 'before.glb')) && !opt.again) die(`已经取过了：${D}\n  接着改就行。要从头来，加 --again（只换掉 before，不动你改的文件）`);
fs.mkdirSync(B, { recursive: true }); for (const e of EXT) { fs.rmSync(path.join(B, id + e), { force: true }); if (fs.existsSync(path.join(LM, id + e))) fs.copyFileSync(path.join(LM, id + e), path.join(B, id + e)); }
const m = readLm2(path.join(B, id + '.lm2')), { h, pos, uv, layer, ix } = m, pics = await cells(path.join(B, id + '.webp'), h.cell, h.layers), doc = new Document(), buf = doc.createBuffer(), scene = doc.createScene(id), K = h.scale / 32767 * SIZE;
const by = Array.from({ length: h.layers }, () => []); for (let k = 0; k < ix.length; k += 3) by[layer[ix[k]]].push(ix[k], ix[k + 1], ix[k + 2]);
for (const [l, I] of by.entries()) { if (!I.length) continue; const name = 'L' + String(l).padStart(2, '0'), map = new Map(), P = [], U = [], J = I.map(i => { let j = map.get(i); if (j == null) { j = map.size; map.set(i, j); P.push(pos[i * 4] * K, pos[i * 4 + 1] * K, pos[i * 4 + 2] * K); U.push(uv[i * 2], uv[i * 2 + 1]); } return j; });
  let holes = false; for (let i = 3; i < pics[l].length && !holes; i += 4) holes = pics[l][i] < 107;
  const img = sharp(pics[l], { raw: { width: h.cell, height: h.cell, channels: 4 } }), tex = doc.createTexture(name).setMimeType('image/png').setImage(await (holes ? img : img.removeAlpha()).png().toBuffer());
  const mat = doc.createMaterial(name).setBaseColorTexture(tex).setDoubleSided(true).setMetallicFactor(0).setRoughnessFactor(.9); if (holes) mat.setAlphaMode('MASK').setAlphaCutoff(.42);
  const prim = doc.createPrimitive().setMaterial(mat).setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(new Float32Array(P)).setBuffer(buf)).setAttribute('TEXCOORD_0', doc.createAccessor().setType('VEC2').setArray(new Float32Array(U)).setBuffer(buf)).setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(J)).setBuffer(buf));
  scene.addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(prim))); }
await new NodeIO().write(path.join(D, 'before.glb'), doc);
console.log(`取出来了：${path.join(D, 'before.glb')}
地点：${p.name}（${p.id}），${p.own ? '玩家自己建的' : `切自游戏关卡${p.stage ? ' ' + p.stage : ''}`}
${h.i / 3} 个三角形，${h.layers} 种贴图，每张 ${h.cell} 像素；圆盘半径 ${SIZE} 米，地面高度 0，最高 ${(h.top * SIZE).toFixed(0)} 米。Blender 里 Z 朝上。${p.note ? '\n卡片上的说明：' + p.note : ''}`);
