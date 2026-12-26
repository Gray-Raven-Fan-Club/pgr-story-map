// node scripts/check.mjs   提交前的检查：数据对不对得上、有没有混进密钥和没登记的文件、能不能构建。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { make, ENTRIES } from './build.mjs';
import { credits } from './credits.mjs';
import { look, LANGS } from './english.mjs';
import { PAGES, HIDE, BRAND } from './search.mjs';
const root = path.resolve(import.meta.dirname, '..'), bad = [], ok = (v, t) => { if (!v) bad.push(t); }, J = n => JSON.parse(fs.readFileSync(path.join(root, 'public/data', n + '.json'), 'utf8'));
const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard', '-z'], { cwd: root }).toString().split('\0').filter(f => f && fs.existsSync(path.join(root, f)));

// 一、文件。游戏模型和它的贴图、人物头像、章节封面可以提交，登记过的开源字体也可以；语音、别的字体、视频、压缩包、密钥和本机路径不行。
const MODEL = /\.(glb|gltf|fbx|obj|mtl|dae|blend|stl|ply|lm2?|far|lm\.gz)$/i, MAPS = /^public\/lm\/[\w.-]+\.(png|jpe?g|webp|ktx2|bin)$/i;
const PICS = new Set(['public/geo/field.webp', 'public/geo/field2.webp', 'public/geo/field3.webp', 'public/data/art.webp', 'public/share.jpg']), BINS = new Set(['public/geo/height.bin.gz', 'public/geo/where.bin.gz', 'public/data/dust.bin', ...['noto-sans-sc-light', 'noto-sans-sc-mid', 'noto-sans-sc-bold', 'chakra-petch'].map(n => `public/fonts/${n}.woff2`)]);
for (const f of files) { if (MODEL.test(f) || MAPS.test(f)) ok(fs.statSync(path.join(root, f)).size < 95e6, `单个文件超过 95 MB，GitHub 不收：${f}`);
  else if (/\.(png|jpe?g|gif|webp|bmp|psd)$/i.test(f)) ok(PICS.has(f) || /^public\/(faces|covers)\/[\w-]+\.webp$/.test(f) || /^public\/looks\/((night|sand|paper)-[a-z]+|inside)\.webp$/.test(f) || /^public\/stops\/(paper|night|sand)\/[\w-]+\.webp$/.test(f) || /^public\/scenes\/[0-9a-f]{10}\.webp$/.test(f) || f.startsWith('docs/img/'), `图片要先登记来源：${f}`);
  else if (/\.(ttf|otf|woff2?|mp3|ogg|wav|mp4|webm|bin|gz|zip|7z|rar|bundle|ab)$/i.test(f)) ok(BINS.has(f), `这类文件不能进仓库：${f}`);
  ok(!/\.(lvl|avif|tar)$/i.test(f), `整关模型不进仓库，见 docs/关卡.md：${f}`);
  if (/^(local|private)\//.test(f)) bad.push(`local 和 private 只放在本机，模型要公开请放 public/lm：${f}`);
  if (/\.(mjs|js|json|md|html|css|yml|gltf|mtl)$/.test(f)) { const s = fs.readFileSync(path.join(root, f), 'utf8'); ok(!/[A-Z]:[\\/](Users|0-Project|Game|pgr)/i.test(s), `写了自己电脑上的路径：${f}`); ok(!/-----BEGIN [A-Z ]*PRIVATE KEY|\bgh[pousr]_[A-Za-z0-9]{30,}|github_pat_\w{40,}|\bsk-[A-Za-z0-9_-]{32,}/.test(s), `像是密钥：${f}`); } }

// 二、数据互相对得上
const story = J('story'), earth = J('earth'), other = J('other'), people = J('people'), route = J('route'), days = J('days'), boards = J('boards'), nodes = new Set(story.nodes.map(n => n.id)), eras = new Set(story.eras.map(e => e.id)), places = new Set([...earth, ...other].map(p => p.id)), who = new Set(people.people.map(p => p.id)), groups = new Set(people.groups.map(g => g.id));
const once = (a, t) => { const s = new Set(); for (const x of a) { ok(!s.has(x.id), `${t}编号重复：${x.id}`); s.add(x.id); } }; once(story.nodes, '章节'); once(story.events, '事件'); once([...earth, ...other], '地点'); once(people.people, '人物');
for (const e of story.events) { ok(eras.has(e.era), `事件 ${e.id} 的年代不存在`); for (const n of [...e.now, ...e.from]) ok(nodes.has(n), `事件 ${e.id} 指向没有的章节 ${n}`); ok(e.now.length + e.from.length, `事件 ${e.id} 没写出自哪一章`); for (const p of e.places) ok(places.has(p), `事件 ${e.id} 指向没有的地点 ${p}`); }
for (const p of earth) { ok(['stated', 'inferred', 'region'].includes(p.sure) || p.lat == null, `地点 ${p.id} 没写位置有多确定`); ok(p.lat == null || Math.abs(p.lat) <= 85 && Math.abs(p.lon) <= 180, `地点 ${p.id} 的坐标不对`); ok(p.why, `地点 ${p.id} 没写依据`); ok(!p.first || nodes.has(p.first), `地点 ${p.id} 指向没有的章节`); }
for (const p of people.people) { ok(nodes.has(p.first), `人物 ${p.name} 指向没有的章节`); ok(!p.group || groups.has(p.group), `人物 ${p.name} 的组织不存在`); }
for (const l of people.links) { ok(who.has(l.a) && who.has(l.b), `关系 ${l.a}–${l.b} 有一头不存在`); ok(nodes.has(l.from), `关系 ${l.a}–${l.b} 指向没有的章节`); }
{ const S = JSON.parse(fs.readFileSync('public/data/stops.json', 'utf8')), all = new Map(route.flatMap(c => c.groups.flatMap(g => g.stops)).filter(s => s.sid).map(s => [s.sid, s.name])); for (const [id, name] of all) ok(S[id]?.name === name, `stops.json 缺少或写错了 ${id}（${name}）`); for (const id in S) { ok(all.has(id), `stops.json 里的 ${id} 没有路线用到`); for (const k of ['same', 'in']) if (S[id][k]) { ok(places.has(S[id][k]) || k === 'in' && S[S[id][k]], `stops.json 的 ${id} 指向没有的地点 ${S[id][k]}`); ok(S[id].cite && S[id].why, `stops.json 的 ${id} 要写依据`); } } }
for (const c of route) { const n = c.groups.flatMap(g => g.stops).length, seen = new Set(c.order); ok(c.order?.length === n && seen.size === n && c.order.every(i => i >= 0 && i < n), `${c.name} 的 order 要把每一站写一次`); ok(nodes.has(c.id), `路线指向没有的章节 ${c.id}`); for (const g of c.groups) for (const s of g.stops) ok(!s.id || places.has(s.id), `${c.name} 的路线指向没有的地点 ${s.id}`); }
for (const p of [...earth, ...Object.values(boards).flatMap(b => b.places)]) for (const v of p.views || []) { ok(v.id && v.name && v.lm, `${p.id} 的“另外几处”缺 id、name 或 lm`); ok(!places.has(v.id), `${p.id} 的 ${v.id} 和已有地点重名`); ok(!v.first || nodes.has(v.first), `${v.id} 指向没有的章节 ${v.first}`); }
for (const d of days) ok(nodes.has(d.node), `日子“${d.title}”指向没有的章节`); for (const [k, b] of Object.entries(boards)) for (const p of b.places) ok(places.has(p.of || p.id), `${k} 图上有没登记的地点 ${p.id}`);
{ const r = J('read'); for (const k in r) { ok(nodes.has(k), `read.json 里的 ${k} 不是哪一章的编号`); ok(/^pgr-\d+$/.test(r[k]), `read.json 里 ${k} 对应的剧情站编号不对：${r[k]}`); } ok(new Set(Object.values(r)).size === Object.keys(r).length, 'read.json 里有两章对到了剧情站的同一章'); }
const words = J('words'), art = J('art'), pic = new Set(files.map(f => f.replace(/^public\//, ''))); for (const [n, f] of Object.entries(story.faces)) ok(pic.has(f), `${n} 的头像文件不在：${f}`); for (const n of story.nodes) ok(!n.cover || pic.has(n.cover), `${n.name} 的封面文件不在：${n.cover}`);
for (const w of words) ok(nodes.has(w.node) && w.text && w.who, `台词“${(w.text || '').slice(0, 12)}”没写出自哪一章或谁说的`); for (const k in art.items) ok(places.has(k), `剧情画面指向没有的地点 ${k}`);

{ const has = new Set(files.filter(f => f.startsWith('public/lm/')).map(f => f.slice(10))), use = new Set([...earth, ...Object.values(boards).flatMap(b => b.places)].flatMap(p => [p.lm, ...(p.views || []).map(v => v.lm)]).filter(Boolean)); if (has.size) for (const u of use) for (const x of ['.lm2', '.far', '.webp']) ok(has.has(u + x), `缺少模型文件：public/lm/${u}${x}`); }

bad.push(...credits(J('credits'), new Map([...earth, ...Object.values(boards).flatMap(b => b.places)].flatMap(p => [p, ...(p.views || [])]).filter(p => p.lm).map(p => [p.lm, p]))));

{ const L = J('levels'), use = new Map([...earth, ...Object.values(boards).flatMap(b => b.places)].flatMap(p => [p, ...(p.views || [])]).filter(p => p.lm).map(p => [p.lm, p])), num = a => Array.isArray(a) && a.every(Number.isFinite);
  for (const [k, l] of Object.entries(L)) { ok(use.has(k), `levels.json 里的 ${k} 没有哪个地点在用`); ok(/^\w+$/.test(l.scene) && /^[0-9a-f]{8}$/.test(l.v) && num(l.mid) && num(l.eye) && num(l.look) && num(l.c) && num([l.R, l.y0, l.r, l.low, l.top]), `levels.json 里的 ${k} 缺数据`); ok(l.deep == null || l.deep < l.low, `${k} 的 deep 要比 low 低`); ok(l.low < l.eye?.[1] && l.eye?.[1] <= l.top && Math.hypot(l.eye?.[0] - l.c?.[0], l.eye?.[2] - l.c?.[1]) <= l.r, `${k} 的落地点在边界外面`); } }

{ const { LEVEL } = await import('../src/shared/keys.mjs'), doc = fs.readFileSync(path.join(root, 'docs/关卡.md'), 'utf8'), codes = LEVEL.pc.flatMap(k => k.codes || []); for (const k of [...LEVEL.pc, ...LEVEL.touch]) ok(doc.includes(`| ${k.key} | ${k.text} |`), `docs/关卡.md 的操作表和 keys.mjs 对不上：${k.key}`); ok(new Set(codes).size === codes.length, 'keys.mjs 里有一个键管了两件事'); }

// 别的语言：写错了算没通过。还没翻的只提醒，网页上先显示中文，不耽误加内容
for (const g in LANGS) { const EN = look(g); bad.push(...EN.bad); const n = o => Object.values(o).reduce((s, x) => s + x.size, 0); if (n(EN.lack) || n(EN.spare)) console.log(`${LANGS[g].name}版：缺 ${n(EN.lack)} 条译文，有 ${n(EN.spare)} 条的原文已经改掉了。用 npm run english -- --lang=${g} 看是哪些，补法见 docs/多语言.md`); }

// 三、能构建，网页引用的文件都在
const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'pgr-map-')), 'dist'); try { await make({ base: '/x/', out }); for (const e of ENTRIES) ok(fs.existsSync(path.join(out, e.replace(/\.mjs$/, '.bundle.js'))), `没做出 ${e}`);
  for (const f of files.filter(f => /^src\/.*\.html$/.test(f)).flatMap(f => ['', ...Object.keys(LANGS).map(g => g + '/')].map(g => g + f.slice(4)))) { const s = fs.readFileSync(path.join(out, f), 'utf8'); ok(s.includes(`<html lang="${LANGS[f.split('/')[0]]?.tag || 'zh-CN'}"`), `${f} 的语言没写对`); ok((s.match(/hreflang="/g) || []).length === Object.keys(LANGS).length + 2, `${f} 没写别的语言的网址`); ok(s.includes('<meta name="darkreader-lock">'), `${f} 没写 darkreader-lock，深色扩展会改颜色`); { const p = f.replace(/^(en|ja|ko|tw)\//, '').replace(/\/?index\.html$/, ''), n = r => (s.match(r) || []).length; if (HIDE.has(p)) ok(s.includes('content="noindex"'), `${f} 是工具页，要写 noindex`); else ok(n(/<title>/g) === 1 && n(/<meta name="description"/g) === 1 && n(/<link rel="canonical"/g) === 1 && n(/og:image"/g) === 1, `${f} 给搜索引擎看的标题、描述、规范网址或预览图不对，见 scripts/search.mjs`); } for (const [, u] of s.matchAll(/(?:src|href)="(\/[^"#?]*)/g)) { ok(u.startsWith('/x/'), `${f} 的地址没换开头：${u}`); const t = path.join(out, u.slice(3)); ok(fs.existsSync(t), `${f} 引用了没有的文件：${u}`); } } const map = fs.readFileSync(path.join(out, 'sitemap.xml'), 'utf8'), want = Object.keys(PAGES).length * Object.keys(BRAND).length; ok((map.match(/<loc>/g) || []).length === want, 'sitemap.xml 少了网页'); for (const [, u] of map.matchAll(/<loc>https:\/\/[^/]+\/x\/([^<]*)/g)) ok(fs.existsSync(path.join(out, u, 'index.html')), `sitemap.xml 里有没有的网页：${u}`); ok(fs.readFileSync(path.join(out, 'robots.txt'), 'utf8').includes('/x/sitemap.xml'), 'robots.txt 没写 sitemap'); ok(fs.existsSync(path.join(out, 'share.jpg')), '没有分享用的预览图 share.jpg'); } catch (e) { bad.push('没做成：' + e.message); } finally { fs.rmSync(path.dirname(out), { recursive: true, force: true }); }
if (bad.length) { console.error(bad.slice(0, 40).map(t => '✗ ' + t).join('\n')); console.error(`共 ${bad.length} 处要改`); process.exit(1); } console.log(`检查通过：${files.length} 个文件，${story.events.length} 件事，${earth.length + other.length} 个地点，${people.people.length} 个人物`);
