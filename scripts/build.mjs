// node scripts/build.mjs [--base=/pgr-story-map/] [--out=dist] [--local] [--levels]
// 把 src 和 public 做成一个可以直接放到静态托管上的文件夹。模型放在 public/lm，会一起发布；--local 再叠上 local/ 里还没提交的模型。
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { build } from 'esbuild';

const root = path.resolve(import.meta.dirname, '..'), walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
// 走进去看的关卡有几百兆，不进仓库。scripts/levels.mjs 会下载到 level/，加上 --levels 就一起放进网站；本机没下载时直接读线上的
const ONLINE = 'https://gray-raven-fan-club.github.io/pgr-story-map/level/';
export const ENTRIES = ['home.mjs', 'map/map.mjs', 'docs/docs.mjs'];
export async function make({ base = '/', out = path.join(root, 'dist'), local = false, reader = '', levels = false } = {}) {
  if (!base.startsWith('/') || !base.endsWith('/')) throw Error('--base 要以 / 开头和结尾，例如 /pgr-story-map/');
  if (local && !fs.existsSync(path.join(root, 'local/lm'))) throw Error('没有 local/lm，见 docs/模型.md');
  fs.rmSync(out, { recursive: true, force: true }); fs.cpSync(path.join(root, 'public'), out, { recursive: true });
  if (local) fs.cpSync(path.join(root, 'local'), out, { recursive: true });
  if (levels) fs.cpSync(path.join(root, 'level'), path.join(out, 'level'), { recursive: true });
  const src = path.join(root, 'src'), here = fs.existsSync(path.join(root, 'level/t')), opt = { bundle: true, format: 'esm', minify: true, target: 'es2022', legalComments: 'linked', logLevel: 'warning' };
  for (const f of walk(src)) { if (f.endsWith('.mjs')) continue; const to = path.join(out, path.relative(src, f)); fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.writeFileSync(to, fs.readFileSync(f, 'utf8').replace(/((?:src|href)=")\//g, `$1${base}`).replace(/url\(\//g, `url(${base}`)); }
  await build({ entryPoints: [path.join(src, 'level/worker.mjs')], outfile: path.join(out, 'level/worker.js'), ...opt });
  const ver = crypto.createHash('sha256').update(fs.readFileSync(path.join(out, 'level/worker.js'))).digest('hex').slice(0, 8); // 换了内容网址就变，不会配上浏览器里旧的那份
  await build({ entryPoints: ENTRIES.map(e => path.join(src, e)), outbase: src, outdir: out, entryNames: '[dir]/[name].bundle', chunkNames: 'chunk/[name]-[hash]', splitting: true, ...opt, define: { WORKER: JSON.stringify(base + 'level/worker.js?v=' + ver), LEVELS: JSON.stringify(here ? base + 'level/' : ONLINE), BASE: JSON.stringify(base), GAME: String(fs.existsSync(path.join(out, 'lm'))), READER: JSON.stringify(reader) } });
  fs.writeFileSync(path.join(out, '.nojekyll'), ''); return out;
}
if (process.argv[1] === import.meta.filename) { const arg = (k, d) => process.argv.find(a => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
  const out = await make({ base: arg('base', '/'), out: path.resolve(root, arg('out', 'dist')), local: process.argv.includes('--local'), levels: process.argv.includes('--levels'), reader: arg('reader', '') }), files = walk(out); console.log(`做好了：${out}，${files.length} 个文件，${(files.reduce((s, f) => s + fs.statSync(f).size, 0) / 1e6).toFixed(1)} MB`); }
