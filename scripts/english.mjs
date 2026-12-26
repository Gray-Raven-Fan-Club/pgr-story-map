// node scripts/english.mjs [--fill] [--prune] [--strict]   查英文版缺哪些译文。怎么补见 docs/英文版.md
// 不带参数：列出缺的、多出来的。--fill 把缺的原文写进对应的词表，译文留空等着填；--prune 删掉原文已经不在了的；--strict 有缺的就算没通过。
import fs from 'node:fs';
import path from 'node:path';
import { transformSync } from 'esbuild';
const root = path.resolve(import.meta.dirname, '..'), HAN = /[\u3400-\u9fff]/, ZH = /[\u3400-\u9fff\u3000-\u303f\uff00-\uffef]/ /* 连中文标点一起算 */, at = (...p) => path.join(root, ...p), text = f => fs.readFileSync(f, 'utf8'), dir = at('public/data/en'), TABLE = at('docs/英文译名.md');
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);

// 一、译名表。每行：| 中文 | 英文 | 官方 或 非官方 | 出处 |
export function table(s = text(TABLE)) { return s.split('\n').map(l => l.trim().match(/^\|(.+)\|$/)?.[1].split('|').map(c => c.trim())).filter(c => c?.length === 4 && HAN.test(c[0]) && c[0] !== '中文').map(([zh, en, sure, from]) => ({ zh, en, sure, from })); }
export const names = () => Object.fromEntries(table().map(r => [r.zh, r.en]));
export const word = n => fs.existsSync(path.join(dir, n + '.json')) ? JSON.parse(text(path.join(dir, n + '.json'))) : {};

// 二、网页里会显示的中文，按词表分开。数据里没列出来的字段不显示，不用翻。
const each = (a, f) => (Array.isArray(a) ? a : Object.values(a || {})).flatMap(f), spot = p => [p.name, p.desc, p.why, p.stage, p.note, p.here, ...each(p.views, spot)];
export const DATA = {
  earth: d => each(d, spot), other: d => each(d, spot), boards: d => each(d, b => [...each(b.zones, z => z[0]), ...each(b.places, spot)]), days: d => each(d, x => [x.title, x.text, x.note, x.year]),
  people: d => [...each(d.groups, g => g.name), ...each(d.people, p => [p.name, ...(p.aka || []), p.desc, p.born, p.fate]), ...each(d.links, l => l.label)],
  route: d => each(d, c => [c.name, c.book, ...each(c.groups, g => [g.who, g.note, ...each(g.stops, s => [s.name, s.say])])]),
  stops: d => each(d, s => [s.name, s.why]),
  story: d => [...each(d.eras, e => [e.name, e.span]), ...each(d.nodes, n => [n.name, n.kind, ...(n.cast || [])]), ...each(d.events, e => [e.when, e.title, e.text, e.note, ...e.who]), ...Object.keys(d.faces)],
  words: d => each(d, w => [w.text, w.who, w.theme, w.where]), count: d => [...each(d.people, p => p.name), ...each(d.places, p => p.name)], dust: d => each(d.shapes, s => s.name),
};
const ONLY = new Set(['count', 'dust']); // 没有自己的词表，里面的名字都要在译名表里

// 源码：esbuild 去掉注释，再把字符串和模板认出来。写给开发者看的报错、着色器里的注释不算。
const INSIDE = [/^后台线程/, /^已经离开$/, /^特效出错$/, /^整片粒子出错$/, /^关卡没打开$/, /^下载失败 $/, /^不是 LM2 文件$/, /^精细版没下来/, /^地标没读出来$/, /^做一座地标\.md$/, /^(\.md)?#自己用-blender-建的模型$/, /^精细的地形图没下来/, /^没下来：/, /^高度图大小不对$/, /^(六边沙盘|白色关卡图|夜色战区)$/, /^(系统|批次|粒子|上限| ?泛光|星空|九)$/, /^阿八嚓/, /^一二三$/, /^零一二三四五六七八九$/, /^十$/, /^修女$/, /^自己建的模型$/, /^<(circle|path) /, /^[、\u3000]$/];
export function strings(code) {
  const s = transformSync(code, { charset: 'utf8', minifyWhitespace: true }).code, out = [], bare = []; let i = 0, last = '';
  const template = tagged => { let key = '', n = 0; for (i++; i < s.length && s[i] !== '`'; i++) { if (s[i] === '\\') { key += s[i + 1] === 'n' ? '\n' : s[i + 1]; i++; } else if (s[i] === '$' && s[i + 1] === '{') { i += 2; scan('}'); i--; key += `{${n++}}`; } else key += s[i]; } i++; (tagged ? out : bare).push(key); };
  const scan = end => { let deep = 0; last = ''; for (; i < s.length;) { const c = s[i];
    if (c === '"' || c === "'") { let v = ''; for (i++; i < s.length && s[i] !== c; i++) { if (s[i] === '\\') { i++; v += { n: '\n', t: '\t' }[s[i]] ?? s[i]; } else v += s[i]; } i++; out.push(v); last = '"'; }
    else if (c === '`') { template(/(^|[^\w$])tr$/.test(s.slice(Math.max(0, i - 3), i))); last = '`'; }
    else if (c === '/' && (/^$|[=(,:;!&|?{}\[\n+>~%*-]/.test(last) || /\b(return|typeof|case|in|of)\s*$/.test(s.slice(Math.max(0, i - 8), i)))) { let set = false; for (i++; i < s.length && (set || s[i] !== '/'); i++) { if (s[i] === '\\') i++; else if (s[i] === '[') set = true; else if (s[i] === ']') set = false; } i++; last = '/'; }
    else { if (c === '{') deep++; if (c === '}' && !deep--) { i++; return; } if (c !== ' ') last = c; i++; } } };
  scan(''); return { out: out.filter(v => ZH.test(v) && !INSIDE.some(r => r.test(v))), bare: bare.map(v => v.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '')).filter(v => HAN.test(v)) };
}
// 网页文件里写死的字：标题、按钮、读屏用的说明
const HTML = /(<title>|>)([^<>]*[\u3400-\u9fff][^<>]*)(?=<)|((?:aria-label|title|alt)=")([^"]*[\u3400-\u9fff][^"]*)(?=")/g;
export function ui() { const need = new Set(), bare = []; for (const f of walk(at('src'))) { if (/\.html$/.test(f)) for (const m of text(f).matchAll(HTML)) need.add((m[2] || m[4]).trim()); if (/\.mjs$/.test(f) && !/marks-text\.mjs$/.test(f) /* 贴到群里、再由脚本读回来的格式，两种语言都一样 */) { const q = strings(text(f)); for (const v of q.out) need.add(v); for (const v of q.bare) if (!INSIDE.some(r => r.test(v))) bare.push([path.relative(root, f).replaceAll('\\', '/'), v]); } } return { need, bare }; }

// 三、把一个中文网页变成英文版：换掉写死的字，站内链接指到 en/ 下面
export function english(html, base, words) { return html.replace(/<html lang="[^"]*"/, '<html lang="en"').replaceAll('<wbr>', ' ').replace(HTML, (_, a, b, c, d) => a ? a + b.replace(/\S[\s\S]*\S|\S/, v => words[v] || v) : c + (words[d] || d)).replace(new RegExp(`(<a[^>]* href="${base})(?!en/)`, 'g'), '$1en/').replaceAll('\u3000', ' &nbsp; '); }

// 四、查。bad 一定要改；lack 是缺的，网页上会先显示中文；spare 是原文已经改掉或删掉的
export function look() {
  const bad = [], lack = {}, spare = {}, N = table(), known = names(), U = word('ui'), seen = new Set(), miss = (n, k) => (lack[n] ||= new Set()).add(k), holes = s => [...s.matchAll(/\{(\d)[^}]*\}/g)].map(m => m[1]).sort().join();
  for (const r of N) { if (seen.has(r.zh)) bad.push(`docs/英文译名.md 里“${r.zh}”写了两遍`); seen.add(r.zh); if (!/^(官方|非官方)$/.test(r.sure)) bad.push(`docs/英文译名.md 里“${r.zh}”要写“官方”或“非官方”`); }
  const { need, bare } = ui(); for (const [f, v] of bare) bad.push(`${f} 里带变量的字要写成 tr\`…\`，不然英文版里是中文：${v.trim().slice(0, 40)}`); for (const k of need) if (!U[k] && !known[k]) miss('ui', k);
  const used = new Map(); for (const [n, pick] of Object.entries(DATA)) { const W = ONLY.has(n) ? {} : word(n), all = new Set(pick(JSON.parse(text(at('public/data', n + '.json')))).filter(v => typeof v === 'string' && HAN.test(v))); used.set(n, all); for (const k of all) if (!W[k] && !known[k] && !U[k]) miss(ONLY.has(n) ? 'names' : n, k); }
  const server = fs.existsSync(at('server/door.mjs')) ? ['door', 'work'].map(n => text(at('server', n + '.mjs'))).join() : '';
  for (const n of ['ui', ...Object.keys(DATA).filter(n => !ONLY.has(n))]) { const W = word(n); for (const [k, v] of Object.entries(W)) { if (n === 'ui' ? !need.has(k) && !server.includes(k) && ![...used.values()].some(s => s.has(k)) : !used.get(n).has(k)) (spare[n] ||= new Set()).add(k);
    if (!v) continue; if (holes(k) !== holes(v) && n === 'ui') bad.push(`${n}.json 里译文的 {0}、{1} 和原文对不上：${k.slice(0, 40)}`); if (HAN.test(v.replace(/@\S+/g, ''))) bad.push(`${n}.json 的译文里还有中文：${v.slice(0, 50)}`); if (/[\u2018\u2019\u201c\u201d\u3000-\u303f\uff00-\uffef]/.test(v)) bad.push(`${n}.json 的译文里有中文标点或弯引号，换成英文的直引号：${v.slice(0, 50)}`); } }
  for (const r of N) if (HAN.test(r.en) || /[\u2018\u2019\u201c\u201d\u3000-\u303f\uff00-\uffef]/.test(r.en)) bad.push(`docs/英文译名.md 的译名里有中文或中文标点：${r.en}`);
  return { bad, lack, spare };
}
const save = (n, o) => { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, n + '.json'), '{\n' + Object.entries(o).map(([k, v]) => `${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n') + '\n}\n'); };
if (process.argv[1] === import.meta.filename) { const on = k => process.argv.includes('--' + k), { bad, lack, spare } = look(); let n = 0;
  if (on('prune')) for (const [f, s] of Object.entries(spare)) { const W = word(f); for (const k of s) delete W[k]; save(f, W); console.log(`${f}.json 删掉 ${s.size} 条`); }
  for (const [f, s] of Object.entries(lack)) { n += s.size; if (on('fill') && f !== 'names') { const W = word(f); for (const k of s) W[k] ??= ''; save(f, W); console.log(`${f}.json 添了 ${s.size} 条，译文还空着`); } else { console.log(`${f === 'names' ? 'docs/英文译名.md' : f + '.json'} 缺 ${s.size} 条：`); for (const k of [...s].slice(0, on('all') ? 1e9 : 20)) console.log('  ' + k.replaceAll('\n', '⏎').slice(0, 100)); } }
  if (!on('prune')) for (const [f, s] of Object.entries(spare)) { console.log(`${f}.json 里有 ${s.size} 条的原文已经不在了，可以用 --prune 删掉：`); for (const k of [...s].slice(0, 10)) console.log('  ' + k.slice(0, 100)); }
  for (const b of bad) console.error('✗ ' + b); if (bad.length || on('strict') && n) process.exit(1); if (!n) console.log('英文版没有缺的译文'); }
