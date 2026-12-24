// 转格式的那一半：断网、没有密钥，只看得到 /jobs。来一份转一份，结果放回那一份的 out/ 里。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
const X = promisify(execFile), JOBS = process.env.JOBS || '/jobs', tools = path.resolve(import.meta.dirname, '../scripts/model'), EXT = ['.lm2', '.far', '.webp', '.n.webp'], wait = ms => new Promise(r => setTimeout(r, ms));
async function convert(dir) {
  const { lm, fit } = JSON.parse(fs.readFileSync(path.join(dir, 'job.json'), 'utf8')), T = fs.mkdtempSync(path.join(os.tmpdir(), 'pgr-')), LM = path.join(T, 'lm'), out = path.join(dir, 'out');
  const env = { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, TEMP: T, TMP: T, TMPDIR: T, LM_DIR: LM, WORK_DIR: path.join(T, 'work'), DATA_DIR: path.join(dir, 'data') };
  const run = (s, ...a) => X(process.execPath, ['--max-old-space-size=1200', path.join(tools, s + '.mjs'), lm, ...a], { env, timeout: 90000, killSignal: 'SIGKILL', maxBuffer: 1 << 22 }).catch(e => { console.error(s, e.stderr || e.message); throw Error(/✗ (.+)/.exec(e.stderr || '')?.[1].replaceAll(path.join(dir, 'in.glb'), '这个文件').replace(/：[^：]*[A-Za-z]{4}[^。]*。/, '。') || '处理这个模型时出错了，换一种方式导出再试'); });
  try { fs.cpSync(path.join(dir, 'lm'), LM, { recursive: true }); await run('take'); const said = (await run('put', path.join(dir, 'in.glb'), ...(fit ? ['--fit'] : []))).stdout.split('\n')[1] || ''; const seen = /画面变了 [\d.]+%/.exec((await run('compare', '--out', path.join(T, 'compare.jpg'))).stdout)?.[0] || '';
    for (const e of EXT) if (fs.existsSync(path.join(LM, lm + e))) fs.copyFileSync(path.join(LM, lm + e), path.join(out, lm + e)); fs.copyFileSync(path.join(T, 'compare.jpg'), path.join(out, 'compare.jpg')); return { said: said + (seen && '；' + seen) }; } finally { fs.rmSync(T, { recursive: true, force: true }); }
}
for (;;) { const list = fs.readdirSync(JOBS).filter(n => /^[0-9a-f]{10}$/.test(n) && !fs.existsSync(path.join(JOBS, n, 'out/result.json'))).map(n => [n, fs.statSync(path.join(JOBS, n)).mtimeMs]).sort((a, b) => a[1] - b[1]); if (!list.length) { await wait(1000); continue; }
  const dir = path.join(JOBS, list[0][0]); let r; try { r = await convert(dir); } catch (e) { r = { error: e.message }; } try { fs.writeFileSync(path.join(dir, 'out/result.tmp'), JSON.stringify(r)); fs.renameSync(path.join(dir, 'out/result.tmp'), path.join(dir, 'out/result.json')); } catch (e) { console.error(e.message); await wait(1000); } }
