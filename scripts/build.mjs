// node scripts/build.mjs [--base=/pgr-story-map/] [--out=dist] [--local] [--site=https://…] [--votes=https://…]
// 把 src 和 public 做成一个可以直接放到静态托管上的文件夹。模型放在 public/lm，会一起发布；--local 再叠上 local/ 里还没提交的模型。
// --votes 是联网标注的计票程序的地址，不写就没有这个功能。
// 每个网页做两份：中文在原来的地址，英文在 en/ 下面，脚本、数据和图片共用。英文见 docs/英文版.md。
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { build } from 'esbuild';
import { LEVELS } from './levels.mjs';
import { english, names, word } from './english.mjs';
import { app, icons } from './app.mjs';

const root = path.resolve(import.meta.dirname, '..'), walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
export const ENTRIES = ['home.mjs', 'map/map.mjs', 'docs/docs.mjs', 'swap/swap.mjs'];
export async function make({ base = '/', out = path.join(root, 'dist'), local = false, reader = 'https://pgr.050818.xyz', here = false, site = 'https://gray-raven-fan-club.github.io', votes = '' } = {}) {
  if (!base.startsWith('/') || !base.endsWith('/')) throw Error('--base 要以 / 开头和结尾，例如 /pgr-story-map/');
  if (local && !fs.existsSync(path.join(root, 'local/lm'))) throw Error('没有 local/lm，见 docs/模型.md');
  fs.rmSync(out, { recursive: true, force: true }); fs.cpSync(path.join(root, 'public'), out, { recursive: true });
  if (local) fs.cpSync(path.join(root, 'local'), out, { recursive: true });
  const src = path.join(root, 'src'), opt = { bundle: true, format: 'esm', minify: true, target: 'es2022', legalComments: 'linked', logLevel: 'warning' };
  icons(out); const N = names(), W = { ...word('ui'), ...N }; fs.writeFileSync(path.join(out, 'data/en/names.json'), JSON.stringify(N));
  for (const f of walk(src)) { if (f.endsWith('.mjs')) continue; const to = path.join(out, path.relative(src, f)); fs.mkdirSync(path.dirname(to), { recursive: true });
    let s = fs.readFileSync(f, 'utf8').replace(/((?:src|href)=")\//g, `$1${base}`).replace(/url\(\//g, `url(${base}`);
    if (f.endsWith('.html')) { const at = path.relative(src, f).replaceAll('\\', '/').replace(/index\.html$/, ''), alt = (l, u) => `<link rel="alternate" hreflang="${l}" href="${site}${base}${u}${at}">`, en = path.join(out, 'en', path.relative(src, f)); // 告诉搜索引擎这两页是同一页的两种语言
      s = s.replace(/<title>/, alt('zh-CN', '') + alt('en', 'en/') + alt('x-default', '') + '<title>'); fs.mkdirSync(path.dirname(en), { recursive: true }); fs.writeFileSync(en, english(s, base, W).replace('<title>', app(out, base, 'en/' + at, 'en') + '<title>')); s = s.replace('<title>', app(out, base, at, 'zh') + '<title>'); }
    fs.writeFileSync(to, s); }
  await build({ entryPoints: [path.join(src, 'level/worker.mjs')], outfile: path.join(out, 'level/worker.js'), ...opt });
  const ver = crypto.createHash('sha256').update(fs.readFileSync(path.join(out, 'level/worker.js'))).digest('hex').slice(0, 8); // 换了内容网址就变，不会配上浏览器里旧的那份
  await build({ entryPoints: ENTRIES.map(e => path.join(src, e)), outbase: src, outdir: out, entryNames: '[dir]/[name].bundle', chunkNames: 'chunk/[name]-[hash]', splitting: true, ...opt, define: { WORKER: JSON.stringify(base + 'level/worker.js?v=' + ver), LEVELS: JSON.stringify(here ? base + 'level/' : LEVELS), BASE: JSON.stringify(base), GAME: String(fs.existsSync(path.join(out, 'lm'))), READER: JSON.stringify(reader), VOTES: JSON.stringify(votes) } });
  fs.writeFileSync(path.join(out, '.nojekyll'), ''); return out;
}
if (process.argv[1] === import.meta.filename) { const arg = (k, d) => process.argv.find(a => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
  const out = await make({ base: arg('base', '/'), out: path.resolve(root, arg('out', 'dist')), local: process.argv.includes('--local'), reader: arg('reader'), site: arg('site'), votes: arg('votes') }), files = walk(out); console.log(`做好了：${out}，${files.length} 个文件，${(files.reduce((s, f) => s + fs.statSync(f).size, 0) / 1e6).toFixed(1)} MB`); }
