// node scripts/model/edit.mjs <模型编号> <改模型的脚本.py> [--again]   在后台打开 Blender，读进模型，跑你的脚本，存成 work/<编号>/after.glb。
// 默认每次都从 before.glb 重来，所以脚本要写全；--again 接着上一次的 after.glb 改。
// node scripts/model/edit.mjs --where   只看 Blender 装在哪
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { WORK, work, args, need, die } from './common.mjs';
const list = d => { try { return fs.readdirSync(d); } catch { return []; } }, win = process.platform === 'win32', ver = f => { const r = spawnSync(f, ['--version'], { encoding: 'utf8', timeout: 60000 }), m = /^Blender (\d+)\.(\d+)/m.exec(r.stdout || ''); return m && +m[1] * 100 + +m[2]; };
const F = process.env.ProgramFiles + '\\Blender Foundation', NOTE = path.join(WORK, 'blender.txt'), all = [process.env.BLENDER, fs.existsSync(NOTE) && fs.readFileSync(NOTE, 'utf8').trim(), ...(win ? list(F).sort().reverse().map(d => `${F}\\${d}\\blender.exe`) : ['/Applications/Blender.app/Contents/MacOS/Blender']), win ? 'blender.exe' : 'blender'].filter(f => f && (!/[\\/]/.test(f) || fs.existsSync(f)));
const exe = all.find(f => ver(f) >= 402); const { _: [id, script], o } = args();
if (!exe) die('没找到 Blender 4.2 或更新的版本。装好以后再来；装在别处的，用环境变量 BLENDER 写明 blender 程序的完整路径'); if (process.env.BLENDER === exe) { fs.mkdirSync(WORK, { recursive: true }); fs.writeFileSync(NOTE, exe); } /* 写过一次位置就记住 */ if (o.where) { console.log(exe); process.exit(0); }
need(id); const D = work(id), from = path.join(D, o.again ? 'after.glb' : 'before.glb'), to = path.join(D, 'after.glb'); if (!script || !fs.existsSync(script)) die('没找到改模型的脚本：' + (script || '（没写）')); if (!fs.existsSync(from)) die(`没有 ${from}，先运行 take.mjs`);
const was = fs.existsSync(to) ? fs.statSync(to).mtimeMs : 0, r = spawnSync(exe, ['--background', '--factory-startup', '--python-exit-code', '1', '--python', path.join(import.meta.dirname, 'blender.py'), '--', from, to, path.resolve(script)], { encoding: 'utf8', maxBuffer: 1 << 28, env: { ...process.env, PYTHONUTF8: '1' } }), log = (r.stdout || '') + (r.stderr || ''); fs.writeFileSync(path.join(D, 'blender.log'), log);
const said = log.split(/\r?\n/).filter(l => l.startsWith('» ')).map(l => l.slice(2)); if (said.length) console.log(said.join('\n')); if (r.status !== 0 || !fs.existsSync(to) || fs.statSync(to).mtimeMs === was) die(`Blender 没跑成，全部输出在 ${path.join(D, 'blender.log')}\n` + log.trim().split(/\r?\n/).slice(-25).join('\n'));
console.log(`存好了：${to}\n接着放回去：node scripts/model/put.mjs ${id} work/${id}/after.glb`);
