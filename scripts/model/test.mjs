// npm run test:model   自己建的、从关卡切的各拿一座，取出来原样放回去，看形状、贴图和光影有没有走样。不碰 public/。先 npm ci --prefix scripts/model
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { execFile } from 'node:child_process';
const T = fs.mkdtempSync(path.join(os.tmpdir(), 'pgr-model-')), env = { ...process.env, WORK_DIR: path.join(T, 'work') }, X = promisify(execFile), src = path.resolve(import.meta.dirname, '../../public/lm'); let bad = 0; const ok = (v, t) => { console.log((v ? '✓ ' : '✗ ') + t); if (!v) bad++; };
const one = async id => { const LM_DIR = path.join(T, id), run = async (f, ...a) => (await X(process.execPath, [path.join(import.meta.dirname, f + '.mjs'), id, ...a], { env: { ...env, LM_DIR } })).stdout; fs.mkdirSync(LM_DIR); for (const e of ['.lm2', '.far', '.webp', '.n.webp']) if (fs.existsSync(path.join(src, id + e))) fs.copyFileSync(path.join(src, id + e), path.join(LM_DIR, id + e));
  await run('take'); const put = await run('put', path.join(env.WORK_DIR, id, 'before.glb')), [, a, b] = /三角形 (\d+) → (\d+)/.exec(put), [, m, n] = /贴图 \d+ → (\d+) 种，其中 (\d+) 种没变/.exec(put), d = +/变了 ([\d.]+)%/.exec(await run('compare'))[1]; ok(a === b, `${id} 三角形 ${a} → ${b}`); ok(m === n, `${id} ${m} 种贴图，${n} 种没变`); ok(d < .3, `${id} 画面差 ${d}%`); };
try { await Promise.all(['hervoya-station', 'subway-015'].map(one)); } catch (e) { ok(false, (e.stderr || e.message).slice(0, 600)); } finally { fs.rmSync(T, { recursive: true, force: true }); } process.exit(bad ? 1 : 0);
