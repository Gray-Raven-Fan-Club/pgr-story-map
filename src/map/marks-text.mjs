// 标注怎么写成网址、怎么写成能贴到群里的文字、怎么读回来。只有计算，不碰页面，网页和 scripts/marks-table.mjs 共用。
// 一处标注是 [编号, 纬度, 经度]，都留两位小数，差不多精确到一公里。
export const fix = v => +(+v).toFixed(2) || 0, inside = (la, lo) => Math.abs(la) <= 85 && Math.abs(lo) <= 180;

// 网址：at-编号_纬度_经度，几处之间用 ~ 隔开。太长了就把经纬度挤成五个字母数字：编号_xxxxx。两种写法读的时候都认，可以混着用。
const LONG = 800, ABC = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz', WIDE = 36001;
const pack = (la, lo) => { let n = Math.round((la + 90) * 100) * WIDE + Math.round((lo + 180) * 100), s = ''; for (let i = 0; i < 5; i++) { s = ABC[n % 62] + s; n = Math.floor(n / 62); } return s; };
const unpack = s => { let n = 0; for (const c of s) n = n * 62 + ABC.indexOf(c); return [fix(Math.floor(n / WIDE) / 100 - 90), fix(n % WIDE / 100 - 180)]; };
export const write = list => { const s = 'at-' + list.map(([id, la, lo]) => `${id}_${fix(la)}_${fix(lo)}`).join('~'); return s.length > LONG ? 'at-' + list.map(([id, la, lo]) => `${id}_${pack(la, lo)}`).join('~') : s; };
// 网址是别人给的，认不出的编号、不像样的坐标一律丢掉。
export function read(h, known) { const out = new Map(); for (const s of h.replace(/^at-/, '').split('~').slice(0, 2000)) { const q = /^([\w-]+)_(-?\d{1,2}(?:\.\d+)?)_(-?\d{1,3}(?:\.\d+)?)$/.exec(s), z = !q && /^([\w-]+)_([0-9A-Za-z]{5})$/.exec(s), id = (q || z)?.[1]; if (!id || !known(id)) continue; const at = q ? [fix(q[2]), fix(q[3])] : unpack(z[2]); if (inside(...at)) out.set(id, at); } return [...out].map(([id, at]) => [id, ...at]); }

// 两处隔着多远：地球当成球，沿球面量
export const km = ([a, b], [c, d]) => { const r = Math.PI / 180, h = Math.sin((c - a) * r / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin((d - b) * r / 2) ** 2; return 12742 * Math.asin(Math.min(1, Math.sqrt(h))); };
export const about = n => n < 1 ? '不到 1 公里' : `约 ${Math.round(n)} 公里`;
const side = (v, a, b) => `${v < 0 ? b : a} ${Math.abs(v).toFixed(2)}°`;
export const degrees = (la, lo, gap = ' ') => side(la, '北纬', '南纬') + gap + side(lo, '东经', '西经');

// 贴到群里的文字。第一行说有几处，每处一行，最后一行是链接。改格式要连 parse 和 docs/代码结构.md 一起改。
export const HEAD = '【战双剧情地图 位置标注】', spot = at => `${degrees(...at)}（${at.join(',')}）`;
export const text = (rows, url) => [`${HEAD}共 ${rows.length} 处`, ...rows.map(r => `${r.name}｜编号 ${r.id}｜原位置 ${r.old ? spot(r.old.map(fix)) : '没有'}｜新位置 ${spot(r.at)}`), '链接：' + url].join('\n');
// 读回一行。空格、全角半角在聊天软件里常被改掉，先抹平再认。返回：null 不是标注；{ head: 几处 } 开头那行；{ id, at }；{ bad: 哪里没看懂 }
const flat = s => s.normalize('NFKC').replace(/[\s\u200b-\u200f\u2060]+/g, '').replace(/[\u2010-\u2015\u2212]/g, '-');
export function parse(line) { const s = flat(line); if (s.includes(flat(HEAD).slice(1, -1))) return { head: +(/共(\d+)处/.exec(s)?.[1] ?? NaN) }; if (!/编号|新位置|[北南]纬/.test(s)) return null;
  const id = /编号:?([\w-]+)/.exec(s)?.[1].toLowerCase(), to = s.split('新位置')[1]; if (!id) return { bad: '没有编号' }; if (!to) return { bad: '没有新位置' };
  const n = /(-?\d+(?:\.\d+)?)[,、;](-?\d+(?:\.\d+)?)/.exec(to), w = /([北南])纬:?(\d+(?:\.\d+)?)[°度]?[,、;]?([东西])经:?(\d+(?:\.\d+)?)/.exec(to), a = n && [fix(n[1]), fix(n[2])], b = w && [fix(w[1] === '南' ? -w[2] : w[2]), fix(w[3] === '西' ? -w[4] : w[4])], at = a || b;
  if (!at) return { bad: '新位置没看懂' }; if (a && b && (Math.abs(a[0] - b[0]) > .02 || Math.abs(a[1] - b[1]) > .02)) return { bad: '新位置的两种写法对不上' }; if (!inside(...at)) return { bad: '新位置不在地图范围里' }; return { id, at }; }
