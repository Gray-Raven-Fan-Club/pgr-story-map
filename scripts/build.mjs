// node scripts/build.mjs [--base=/pgr-story-map/] [--out=dist] [--reader=https://…] [--local]
// 把 src 和 public 做成一个可以直接放到静态托管上的文件夹。模型放在 public/lm，会一起发布；--local 再叠上 local/ 里还没提交的模型。
import fs from 'node:fs';
import path from 'node:path';
import { build } from 'esbuild';

const root = path.resolve(import.meta.dirname, '..'), walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
// 章节名点开后去哪里读正文。传 --reader= 留空就不放链接。
export const READER = 'https://pgr.050818.xyz';
export const ENTRIES = ['home.mjs', 'map/map.mjs', 'docs/docs.mjs'];
export async function make({ base = '/', out = path.join(root, 'dist'), local = false, reader = READER } = {}) {
  if (!base.startsWith('/') || !base.endsWith('/')) throw Error('--base 要以 / 开头和结尾，例如 /pgr-story-map/');
  if (local && !fs.existsSync(path.join(root, 'local/lm'))) throw Error('没有 local/lm，见 docs/模型.md');
  fs.rmSync(out, { recursive: true, force: true }); fs.cpSync(path.join(root, 'public'), out, { recursive: true });
  if (local) fs.cpSync(path.join(root, 'local'), out, { recursive: true });
  const src = path.join(root, 'src');
  for (const f of walk(src)) { if (f.endsWith('.mjs')) continue; const to = path.join(out, path.relative(src, f)); fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.writeFileSync(to, fs.readFileSync(f, 'utf8').replace(/((?:src|href)=")\//g, `$1${base}`).replace(/url\(\//g, `url(${base}`)); }
  await build({ entryPoints: ENTRIES.map(e => path.join(src, e)), outbase: src, outdir: out, entryNames: '[dir]/[name].bundle', bundle: true, format: 'esm', minify: true, target: 'es2022', legalComments: 'linked', define: { BASE: JSON.stringify(base), GAME: String(fs.existsSync(path.join(out, 'lm'))), READER: JSON.stringify(reader) }, logLevel: 'warning' });
  fs.writeFileSync(path.join(out, '.nojekyll'), ''); return out;
}
if (process.argv[1] === import.meta.filename) { const arg = (k, d) => process.argv.find(a => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
  const out = await make({ base: arg('base', '/'), out: path.resolve(root, arg('out', 'dist')), local: process.argv.includes('--local'), reader: arg('reader', READER) }), files = walk(out); console.log(`做好了：${out}，${files.length} 个文件，${(files.reduce((s, f) => s + fs.statSync(f).size, 0) / 1e6).toFixed(1)} MB`); }
