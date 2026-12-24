// node scripts/marks-table.mjs 小明.txt 小红.txt [> 对比.md]   把几个人贴来的地图标注按地点排成一张 Markdown 表。
// 一个文件算一个人，文件名就是名字。里面夹着聊天、贴了好几段都行，同一处写了几次以最后一次为准。只打印，不改 public/data。
import fs from 'node:fs';
import path from 'node:path';
import * as T from '../src/map/marks-text.mjs';
const { parse, read, km, about, where, full, on } = T;
const root = path.resolve(import.meta.dirname, '..'), J = n => JSON.parse(fs.readFileSync(path.join(root, 'public/data', n + '.json'), 'utf8'));

// 能标的地点，和网页上是同一批
export const places = () => T.places({ earth: J('earth'), other: J('other'), boards: J('boards'), route: J('route'), stops: fs.existsSync(path.join(root, 'public/data/stops.json')) ? J('stops') : {} });
// 记事本存的可能是 UTF-8、UTF-16 或 GBK
export function decode(buf) { if (buf[0] === 0xff && buf[1] === 0xfe) return new TextDecoder('utf-16le').decode(buf); try { return new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch { return new TextDecoder('gb18030').decode(buf); } }

// 读一个人的文字。marks 编号对位置；odd 没认出来的行；notes 要人看一眼的事
export function person(text, all) { const marks = new Map(), odd = [], notes = []; let block = null; const known = id => all.has(id);
  const close = () => { if (block && block.head > block.got) notes.push(`开头写着 ${block.head} 处，只认出 ${block.got} 处，可能没贴全`); block = null; };
  text.split(/\r\n|\r|\n/).forEach((line, i) => { if (!line.trim()) return; const n = i + 1, bad = why => odd.push({ n, why, line: line.trim() }), url = /#at-([\w~.%-]+)/.exec(line.normalize('NFKC'))?.[1];
    // 链接跟在一段文字后面时只是同一份内容，不重复算；单独贴来的链接才从里面读
    if (url) { if (block) { close(); return; } let h = url; try { h = decodeURIComponent(url); } catch { /* 照原样认 */ } const got = read('at-' + h, known), all0 = h.split('~').filter(Boolean).length; for (const [id, ...at] of got) marks.set(id, at); if (got.length < all0) bad(`链接里有 ${all0} 处，只认出 ${got.length} 处`); return; }
    const r = parse(line); if (!r) { bad('不是标注'); return; } if (r.head !== undefined) { close(); block = { head: r.head, got: 0 }; return; } if (r.bad) { bad(r.bad); return; } if (!known(r.id)) { bad(`没有编号是 ${r.id} 的地点`); return; } if (block) block.got++; marks.set(r.id, r.at); });
  close(); return { marks, odd, notes }; }

const cell = s => String(s).replace(/\|/g, '\\|');
export function table(people, all) { const by = new Map(), out = []; for (const { who, marks } of people) for (const [id, at] of marks) by.set(id, [...by.get(id) || [], { who, at }]);
  const spot = at => `${where(at)}（${at[0]}, ${at[1]}）`, gap = (old, at) => !old ? '' : on(old) !== on(at) ? '，和现在不在同一张图上' : on(at) === 'earth' ? `，离现在${about(km(old, at))}` : '';
  // 只有都标在地面上才算公里，别的图上的摆放不代表真实远近
  const apart = ms => { const ks = new Set(ms.map(m => on(m.at))); if (ms.length < 2) return '只有一个人'; if (ks.size > 1) return '标在不同的图上'; if (!ks.has('earth')) return '标在同一张图上'; return '最多' + about(Math.max(...ms.flatMap(a => ms.map(b => km(a.at, b.at))))); };
  const rows = [...by].map(([id, ms]) => { const e = all.get(id); return { n: ms.length, id, cells: [`${full(e)}（${id}）`, e.at ? spot(e.at) : '没有', ms.map(m => `${cell(m.who)}：${spot(m.at)}${gap(e.at, m.at)}`).join('<br>'), apart(ms), `${ms.length} 人`] }; }).sort((a, b) => b.n - a.n || (a.id < b.id ? -1 : 1));
  out.push('| 地点 | 现在位置 | 各人标的位置 | 互相差多远 | 几个人标了 |', '| --- | --- | --- | --- | --- |', ...rows.map(r => `| ${r.cells.join(' | ')} |`)); if (!rows.length) out.push('', '一处标注都没认出来。');
  const notes = people.flatMap(p => p.notes.map(t => `- ${p.who}：${t}`)), odd = people.flatMap(p => p.odd.map(o => `- ${p.who} 第 ${o.n} 行，${o.why}：\`${o.line.replace(/`/g, "'").slice(0, 160)}\``));
  if (notes.length) out.push('', '要看一眼的：', '', ...notes); if (odd.length) out.push('', '没认出来的行：', '', ...odd); return out.join('\n'); }

if (process.argv[1] === import.meta.filename) { const files = process.argv.slice(2); if (!files.length) { console.error('用法：node scripts/marks-table.mjs 小明.txt 小红.txt'); process.exit(1); }
  const all = places(), names = files.map(f => path.basename(f, path.extname(f))), people = []; files.forEach((f, i) => { let buf; try { buf = fs.readFileSync(f); } catch { console.error('打不开这个文件：' + f); process.exit(1); } people.push({ who: names.filter(n => n === names[i]).length > 1 ? f : names[i], ...person(decode(buf), all) }); }); console.log(table(people, all)); }
