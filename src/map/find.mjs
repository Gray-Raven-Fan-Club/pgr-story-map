// 搜索怎么算“对得上”。panels.mjs 的搜索面板用，scripts/test-find.mjs 单独测。
// 打几个词就要几个词都有，不论先后；空格和标点不算。中文按字找，英文和数字从词头、数头找起，免得搜 Lee 出来一堆 asleep，搜 09 出来 109。
import { away, tr } from '../shared/lang.mjs';
const MARKS = /[\s·・.,:;!?'"“”‘’()（）《》「」，。、：；！？\-—~]+/g, LATIN = /^[a-z0-9]/;
export const terms = q => q.toLowerCase().replace(/[a-z0-9]+/g, ' $& ').split(MARKS).filter(Boolean);
const flat = s => s.toLowerCase().replace(MARKS, ''), spaced = s => ' ' + s.toLowerCase().replace(MARKS, ' ') + ' ';
const inside = (s, w) => { if (!LATIN.test(w)) return flat(s).includes(w); const t = spaced(s); for (let i = t.indexOf(w); i >= 0; i = t.indexOf(w, i + 1)) if (!(/\d/.test(w[0]) ? /\d/ : /[a-z0-9]/).test(t[i - 1])) return true; return false; };
// ws 是 terms() 拆好的词，strs 是要在里面找的几段字。别的语言里原文和译文都找
export const has = (ws, ...strs) => { const a = strs.filter(Boolean).flatMap(s => away ? [s, tr(s)] : [s]); return !!ws.length && ws.every(w => a.some(s => inside(s, w))); };
// 名字对得多准：0 一模一样，1 名字开头就是，2 名字里有，3 只在别的字里有
export const grade = (q, ...names) => Math.min(3, ...names.filter(Boolean).flatMap(s => away ? [s, tr(s)] : [s])
  // 章名前面的“09 ”不算在名字里
  .flatMap(s => /^\d\d /.test(s) ? [s, s.slice(3)] : [s]).map(s => { const n = flat(s), v = flat(q); return n === v ? 0 : n.startsWith(v) ? 1 : has(terms(q), s) ? 2 : 3; }));
// “第9章”“第九章”“chapter 9”“09”都是第 09 章；不是在找章号就返回空
const NUM = '零一二三四五六七八九';
export const chapterNo = q => { const m = /^(?:第\s*)?(\d{1,2}|[零一二三四五六七八九十]{1,3})\s*章$|^ch(?:apter|\.)?\s*(\d{1,2})$|^(\d{2})$/i.exec(q.trim()), v = m && (m[1] || m[2] || m[3]); if (!v) return ''; if (/\d/.test(v)) return v.padStart(2, '0'); const [a, b] = v.includes('十') ? v.split('十') : ['', v]; return String((v.includes('十') ? (a ? NUM.indexOf(a) : 1) * 10 : 0) + (b ? NUM.indexOf(b) : 0)).padStart(2, '0'); };
