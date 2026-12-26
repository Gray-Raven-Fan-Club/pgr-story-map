// node scripts/build.mjs [--base=/pgr-story-map/] [--out=dist] [--local] [--site=https://…] [--votes=https://…] [--chat=/map-chat] [--upload=/map-upload/]
// 把 src 和 public 做成一个可以直接放到静态托管上的文件夹。模型放在 public/lm，会一起发布；--local 再叠上 local/ 里还没提交的模型。
// --votes 是联网标注的计票程序的地址，--chat 是聊天室的地址，不写就没有这个功能。--upload 是收模型的程序的地址，不写就用原来那个。
// 每个网页每种语言做一份：中文在原来的地址，别的在 en/、ja/、ko/、tw/ 下面，脚本、数据和图片共用。见 docs/多语言.md。
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { build } from 'esbuild';
import { LEVELS } from './levels.mjs';
import { english, names, word, LANGS as TONGUES } from './english.mjs';
import { app, icons } from './app.mjs';
import { REPO, OLD, READER } from './names.mjs';

// 日文、韩文、繁中不下载简体字体（字形不对，字也不全），把同一个字体名指到系统里那种语言的字体；系统里没有就用浏览器替这种语言选的
const FACES = { ja: { Mid: ['Hiragino Sans W4', 'HiraginoSans-W4', 'Yu Gothic Medium', 'YuGothic-Medium', 'Noto Sans CJK JP Medium', 'Meiryo'], Bold: ['Hiragino Sans W7', 'HiraginoSans-W7', 'Yu Gothic Bold', 'YuGothic-Bold', 'Noto Sans CJK JP Bold', 'Meiryo Bold'], Light: ['Hiragino Sans W3', 'HiraginoSans-W3', 'Yu Gothic Regular', 'YuGothic-Regular', 'Noto Sans CJK JP Regular', 'Meiryo'] },
  ko: { Mid: ['Apple SD Gothic Neo Medium', 'AppleSDGothicNeo-Medium', 'Malgun Gothic', 'MalgunGothic', 'Noto Sans CJK KR Medium'], Bold: ['Apple SD Gothic Neo Bold', 'AppleSDGothicNeo-Bold', 'Malgun Gothic Bold', 'MalgunGothicBold', 'Noto Sans CJK KR Bold'], Light: ['Apple SD Gothic Neo Regular', 'AppleSDGothicNeo-Regular', 'Malgun Gothic', 'MalgunGothic', 'Noto Sans CJK KR Regular'] },
  tw: { Mid: ['PingFang TC Medium', 'PingFangTC-Medium', 'Microsoft JhengHei', 'MicrosoftJhengHeiRegular', 'Noto Sans CJK TC Medium'], Bold: ['PingFang TC Semibold', 'PingFangTC-Semibold', 'Microsoft JhengHei Bold', 'MicrosoftJhengHeiBold', 'Noto Sans CJK TC Bold'], Light: ['PingFang TC Regular', 'PingFangTC-Regular', 'Microsoft JhengHei', 'MicrosoftJhengHeiRegular', 'Noto Sans CJK TC Regular'] } };
const faces = (css, g) => css.replace(/(@font-face\{font-family:"PGR (Mid|Bold|Light)";src:)[^;]*/g, (_, a, w) => a + FACES[g][w].map(n => `local("${n}")`).join());
const root = path.resolve(import.meta.dirname, '..'), walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
// 脚本要一层层读完才知道还要哪些脚本和数据，离服务器远的人每层都多等一个来回。先在网页里列出来，浏览器一次全要
const FIRST = ['data/icons.json', 'data/read.json', 'data/story.json'], ON_MAP = [...['earth', 'other', 'art', 'route', 'boards', 'levels', 'stops'].map(n => `data/${n}.json`), 'geo/geo.json'];
function early(out, base, meta) { const of = new Map(Object.entries(meta.outputs).map(([f, o]) => [path.relative(out, path.resolve(f)).replaceAll('\\', '/'), o])), all = (f, had = new Set()) => { for (const i of of.get(f)?.imports || []) { const n = path.relative(out, path.resolve(i.path)).replaceAll('\\', '/'); if (i.kind === 'import-statement' && !had.has(n)) { had.add(n); all(n, had); } } return had; };
  for (const f of walk(out)) { if (!f.endsWith('.html')) continue; const s = fs.readFileSync(f, 'utf8'), js = /<script type="module" src="([^"]+)"/.exec(s)?.[1].slice(base.length); if (!js) continue; const map = js.startsWith('map/'), data = [...js.startsWith('swap/') ? [] : FIRST, ...map ? ON_MAP : [], ...map && !/data-map=/.test(s) ? ['geo/height.bin.gz'] : []].filter(n => fs.existsSync(path.join(out, n)));
    fs.writeFileSync(f, s.replace('</head>', () => [...all(js)].map(n => `<link rel="modulepreload" href="${base}${n}">`).join('') + data.map(n => `<link rel="preload" as="fetch" crossorigin href="${base}${n}">`).join('') + '</head>')); } }
export const ENTRIES = ['home.mjs', 'map/map.mjs', 'docs/docs.mjs', 'swap/swap.mjs'];
export async function make({ base = '/', out = path.join(root, 'dist'), local = false, reader = READER, here = false, site = OLD, votes = '', chat = '', upload = READER + '/map-upload/' } = {}) {
  if (!base.startsWith('/') || !base.endsWith('/')) throw Error('--base 要以 / 开头和结尾，例如 /pgr-story-map/');
  if (local && !fs.existsSync(path.join(root, 'local/lm'))) throw Error('没有 local/lm，见 docs/模型.md');
  fs.rmSync(out, { recursive: true, force: true }); fs.cpSync(path.join(root, 'public'), out, { recursive: true });
  if (local) fs.cpSync(path.join(root, 'local'), out, { recursive: true });
  const src = path.join(root, 'src'), opt = { bundle: true, format: 'esm', minify: true, target: 'es2022', legalComments: 'linked', logLevel: 'warning' };
  icons(out); const W = {}; for (const g in TONGUES) { const N = names(g); W[g] = { ...word('ui', g), ...N }; fs.mkdirSync(path.join(out, 'data', g), { recursive: true }); fs.writeFileSync(path.join(out, 'data', g, 'names.json'), JSON.stringify(N)); }
  for (const f of walk(src)) { if (f.endsWith('.mjs')) continue; const to = path.join(out, path.relative(src, f)); fs.mkdirSync(path.dirname(to), { recursive: true });
    let s = fs.readFileSync(f, 'utf8').replace(/((?:src|href)=")\//g, `$1${base}`).replace(/url\(\//g, `url(${base}`).replaceAll('https://github.com/REPO', 'https://github.com/' + REPO);
    if (f.endsWith('.html')) { const at = path.relative(src, f).replaceAll('\\', '/').replace(/index\.html$/, ''), alt = (l, u) => `<link rel="alternate" hreflang="${l}" href="${site}${base}${u}${at}">`; // 告诉搜索引擎这几页是同一页的几种语言
      s = s.replace(/<title>/, alt('zh-CN', '') + Object.entries(TONGUES).map(([g, t]) => alt(t.tag, g + '/')).join('') + alt('x-default', '') + '<title>'); for (const [g, t] of Object.entries(TONGUES)) { const page = path.join(out, g, path.relative(src, f)); fs.mkdirSync(path.dirname(page), { recursive: true }); fs.writeFileSync(page, english(FACES[g] ? s.replaceAll('shared/shell.css', `shared/shell.${g}.css`) : s, base, W[g], g).replace('<title>', app(out, base, `${g}/${at}`, g, t.tag) + '<title>')); } s = s.replace('<title>', app(out, base, at, 'zh', 'zh-CN') + '<title>'); }
    if (/shared[\\/]shell\.css$/.test(f)) for (const g in FACES) fs.writeFileSync(to.replace(/\.css$/, `.${g}.css`), faces(s, g));
    fs.writeFileSync(to, s); }
  await build({ entryPoints: [path.join(src, 'level/worker.mjs')], outfile: path.join(out, 'level/worker.js'), ...opt });
  const ver = crypto.createHash('sha256').update(fs.readFileSync(path.join(out, 'level/worker.js'))).digest('hex').slice(0, 8); // 换了内容网址就变，不会配上浏览器里旧的那份
  const { metafile } = await build({ metafile: true, entryPoints: ENTRIES.map(e => path.join(src, e)), outbase: src, outdir: out, entryNames: '[dir]/[name].bundle', chunkNames: 'chunk/[name]-[hash]', splitting: true, ...opt, define: { WORKER: JSON.stringify(base + 'level/worker.js?v=' + ver), LEVELS: JSON.stringify(here ? base + 'level/' : LEVELS), BASE: JSON.stringify(base), GAME: String(fs.existsSync(path.join(out, 'lm'))), READER: JSON.stringify(reader), VOTES: JSON.stringify(votes), CHAT: JSON.stringify(chat), REPO_AT: JSON.stringify('https://github.com/' + REPO), UPLOAD: JSON.stringify(upload), HOME: JSON.stringify(site + base) } });
  early(out, base, metafile);
  fs.writeFileSync(path.join(out, '.nojekyll'), ''); return out;
}
if (process.argv[1] === import.meta.filename) { const arg = (k, d) => process.argv.find(a => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
  const out = await make({ base: arg('base', '/'), out: path.resolve(root, arg('out', 'dist')), local: process.argv.includes('--local'), reader: arg('reader'), site: arg('site'), votes: arg('votes'), chat: arg('chat'), upload: arg('upload') }), files = walk(out); console.log(`做好了：${out}，${files.length} 个文件，${(files.reduce((s, f) => s + fs.statSync(f).size, 0) / 1e6).toFixed(1)} MB`); }
