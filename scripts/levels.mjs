// node scripts/levels.mjs   下载“走进去看”用的整关模型，解到 level/。
// 这些数据有几百兆，不放进仓库，放在本仓库的 Release 里；要下载哪几包写在 levels.lock.json。上线时 GitHub 自动跑这一步，本机预览不下载也行，会直接读线上的。
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
const root = path.resolve(import.meta.dirname, '..'), out = path.join(root, 'level'), tmp = path.join(root, 'level', '.tmp'), J = f => JSON.parse(fs.readFileSync(path.join(root, f), 'utf8')), LIMIT = 950e6;
const size = d => fs.readdirSync(d, { withFileTypes: true }).reduce((s, e) => s + (e.isDirectory() ? size(path.join(d, e.name)) : fs.statSync(path.join(d, e.name)).size), 0);
// 一关用到的贴图写在它自己的文件头里
export const uses = f => { const b = zlib.gunzipSync(fs.readFileSync(f)), n = b.readUInt32LE(0), h = JSON.parse(b.subarray(4, 4 + n)); return [...h.tex.map(t => t[0]), ...h.cube.map(c => c.id)]; };
if (process.argv[1] === import.meta.filename) {
  const lock = J('levels.lock.json'), levels = J('public/data/levels.json');
  if (fs.existsSync(out) && fs.lstatSync(out).isSymbolicLink()) throw Error('level 是指向别处的链接，这个脚本会删旧文件，先把链接去掉');
  fs.mkdirSync(tmp, { recursive: true });
  for (const p of lock.files) { const to = path.join(tmp, p.name), url = `https://github.com/${lock.repo}/releases/download/${lock.release}/${p.name}`; for (let k = 0; ; k++) { try { const r = await fetch(url); if (!r.ok) throw Error(`${r.status} ${url}`); const b = Buffer.from(await r.arrayBuffer()), h = crypto.createHash('sha256').update(b).digest('hex'); if (h !== p.sha256) throw Error(`${p.name} 内容不对，应为 ${p.sha256}，下到的是 ${h}`); fs.writeFileSync(to, b); break; } catch (e) { if (k >= 3) throw e; console.log('重试', e.message); await new Promise(r => setTimeout(r, 2000 * 3 ** k)); } }
    execFileSync('tar', ['-xf', path.join('.tmp', p.name)], { cwd: out, stdio: 'inherit' }); fs.rmSync(to); console.log('下好了', p.name, (p.bytes / 1e6).toFixed(0) + ' MB'); }
  fs.rmSync(tmp, { recursive: true, force: true });
  // 用不到的旧文件删掉，缺文件就停下
  const scenes = new Set(Object.values(levels).map(l => l.scene + '.lvl')), tex = new Set(); for (const s of scenes) { const f = path.join(out, 'l', s); if (!fs.existsSync(f)) throw Error('缺少关卡 ' + s); for (const t of uses(f)) tex.add(t + '.avif'); }
  for (const [d, keep] of [['l', scenes], ['t', tex]]) for (const f of fs.readdirSync(path.join(out, d))) if (!keep.has(f)) fs.rmSync(path.join(out, d, f)); for (const t of tex) if (!fs.existsSync(path.join(out, 't', t))) throw Error('缺少贴图 ' + t);
  const all = size(out) + size(path.join(root, 'public')); console.log(`${scenes.size} 关，${tex.size} 张贴图，${(size(out) / 1e6).toFixed(0)} MB；连同网站共 ${(all / 1e6).toFixed(0)} MB`); if (all > LIMIT) throw Error('离 GitHub Pages 的 1 GB 上限太近，先别发布');
}
