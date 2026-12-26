// 标注怎么写成网址、怎么写成能贴到群里的文字、怎么读回来，哪些地点能标。只有计算，不碰页面，网页和 scripts/marks-table.mjs 共用。
// 一处标注是 [编号, 纬度, 经度]，都留两位小数，差不多精确到一公里。标在别的图上的是 [编号, 横, 纵, 哪张图]，横、纵是那张图自己的坐标，取整数，正中间是 0。
// 只有位置、没有编号时叫 at：[纬度, 经度] 或 [横, 纵, 哪张图]。没写哪张图的就是地面，以前存的和发出去的都是这样。
import { MAPS, MARKED } from '../shared/maps.mjs';
export const fix = v => +(+v).toFixed(2) || 0, on = at => at[2] || 'earth';
// 地面之外的图没有边，太远了看不见，也不收
export const inside = ([a, b, k = 'earth']) => k === 'earth' ? Math.abs(a) <= 85 && Math.abs(b) <= 180 : MARKED.includes(k) && Math.abs(a) <= 1000 && Math.abs(b) <= 1000;
// 在哪张图的哪里，收成存下来的样子
export const pin = (a, b, k = 'earth') => k === 'earth' ? [fix(a), fix(b)] : [Math.round(a) || 0, Math.round(b) || 0, k];

// 不投票的地点：正文直接写了经纬度。网页和计票程序都看这一份，要放开哪处就删掉它的编号
export const LOCKED = new Set(['lopratos', 'nellis-spaceport']);
// 能标的地点：数据里有名字的都算，地面上的大区和海除外，再加上路线里没有编号、只有 sid 的站。编号对 { data 资料, at 现在的位置（没有就是 null）, near 大概在哪张图, from 哪一章的 }。
// stops 是 stops.json：写了 same（和别的站是同一处）或 in（在某个地点里面）的不用单独标
export function places({ earth, other, boards, route, stops }) { const info = new Map([...earth, ...other].map(p => [p.id, p])), out = new Map(), wide = p => /region|sea/.test(p.kind);
  for (const [k, b] of Object.entries(boards)) for (const p of b.places) { const data = { ...info.get(p.of || p.id), ...p }; out.set(p.id, { data, at: MARKED.includes(k) ? pin(p.x, p.z, k) : null }); }
  for (const p of info.values()) if (!out.has(p.id) && !wide(p)) out.set(p.id, { data: p, at: p.lat != null ? pin(p.lat, p.lon) : null, near: MARKED.includes(p.map) ? p.map : undefined });
  for (const c of route) for (const g of c.groups) for (const s of g.stops) { if (s.id || !s.sid || out.has(s.sid) || stops[s.sid]?.same || stops[s.sid]?.in) continue; const from = c.book + ' ' + c.name; out.set(s.sid, { data: { id: s.sid, name: stops[s.sid]?.name || s.name, first: c.id, desc: `路线里的一站，在“${from}”。` }, at: null, from }); }
  return out; }
export const full = e => e.from ? `${e.data.name}（${e.from}）` : e.data.name;

// 网址：at-编号_纬度_经度，标在别的图上的是 编号_图_横_纵，几处之间用 ~ 隔开。太长了就把经纬度挤成五个字母数字：编号_xxxxx。几种写法读的时候都认，可以混着用。
const LONG = 800, ABC = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz', WIDE = 36001;
const pack = (la, lo) => { let n = Math.round((la + 90) * 100) * WIDE + Math.round((lo + 180) * 100), s = ''; for (let i = 0; i < 5; i++) { s = ABC[n % 62] + s; n = Math.floor(n / 62); } return s; };
const unpack = s => { let n = 0; for (const c of s) n = n * 62 + ABC.indexOf(c); return [fix(Math.floor(n / WIDE) / 100 - 90), fix(n % WIDE / 100 - 180)]; };
export const write = list => { const put = short => 'at-' + list.map(([id, ...at]) => { const [a, b, k] = pin(...at); return k ? [id, k, a, b].join('_') : short ? id + '_' + pack(a, b) : [id, a, b].join('_'); }).join('~'), s = put(false); return s.length > LONG ? put(true) : s; };
// 网址是别人给的，认不出的编号、不像样的坐标一律丢掉。
export function read(h, known) { const out = new Map(); for (const s of h.replace(/^at-/, '').split('~').slice(0, 2000)) { const [, id, rest] = /^([A-Za-z0-9-]+)_(.+)$/.exec(s) || []; if (!id || !known(id)) continue; let q, at = null;
    if (q = /^(-?\d{1,2}(?:\.\d+)?)_(-?\d{1,3}(?:\.\d+)?)$/.exec(rest)) at = pin(q[1], q[2]); else if (/^[0-9A-Za-z]{5}$/.test(rest)) at = unpack(rest); else if (q = /^([a-z]+)_(-?\d{1,4})_(-?\d{1,4})$/.exec(rest)) at = q[1] === 'earth' ? null : pin(+q[2], +q[3], q[1]); if (at && inside(at)) out.set(id, at); } return [...out].map(([id, at]) => [id, ...at]); }

// 两处隔着多远：地球当成球，沿球面量。只有都在地面上才算得出公里
export const km = ([a, b], [c, d]) => { const r = Math.PI / 180, h = Math.sin((c - a) * r / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin((d - b) * r / 2) ** 2; return 12742 * Math.asin(Math.min(1, Math.sqrt(h))); };
// 联网投票时，隔多远以内算标的是同一处：地面上 150 公里，差不多是图上一座模型那么宽；别的图没有公里数，用那张图自己的单位，画面上差不多大。网页和 server/votes-rules.mjs 共用
export const apart = (a, b) => on(a) === 'earth' ? km(a, b) : Math.hypot(a[0] - b[0], a[1] - b[1]), near = (a, b) => on(a) === on(b) && apart(a, b) <= (on(a) === 'earth' ? 150 : 14);
export const about = n => n < 1 ? '不到 1 公里' : `约 ${Math.round(n)} 公里`;
const side = (v, a, b) => `${v < 0 ? b : a} ${Math.abs(v).toFixed(2)}°`;
export const degrees = (la, lo, gap = ' ') => side(la, '北纬', '南纬') + gap + side(lo, '东经', '西经');
export const where = (at, gap = ' ') => MAPS[on(at)][0] + gap + (at[2] ? `横 ${at[0]}${gap}纵 ${at[1]}` : degrees(at[0], at[1], gap));

// 贴到群里的文字。第一行说有几处，每处一行，最后一行是链接。改格式要连 parse 和 docs/代码结构.md 一起改。
export const HEAD = '【战双剧情地图 位置标注】', spot = at => `${where(at)}（${at[0]},${at[1]}）`;
export const text = (rows, url) => [`${HEAD}共 ${rows.length} 处`, ...rows.map(r => `${r.name}｜编号 ${r.id}｜原位置 ${r.old ? spot(r.old) : '没有'}｜新位置 ${spot(r.at)}`), '链接：' + url].join('\n');
// 读回一行。空格、全角半角在聊天软件里常被改掉，先抹平再认。返回：null 不是标注；{ head: 几处 } 开头那行；{ id, at }；{ bad: 哪里没看懂 }
const flat = s => s.normalize('NFKC').replace(/[\s\u200b-\u200f\u2060]+/g, '').replace(/[\u2010-\u2015\u2212]/g, '-');
export function parse(line) { const s = flat(line); if (s.includes(flat(HEAD).slice(1, -1))) return { head: +(/共(\d+)处/.exec(s)?.[1] ?? NaN) }; if (!/编号|新位置|[北南]纬/.test(s)) return null;
  const id = /编号:?([\w-]+)/.exec(s)?.[1].toLowerCase(), to = s.split('新位置')[1]; if (!id) return { bad: '没有编号' }; if (!to) return { bad: '没有新位置' };
  // 新位置先写是哪张图，没写就是地面
  const map = /^[^\d北南横(-]*/.exec(to)[0].replace(/[^\p{L}\p{N}]/gu, ''), k = map ? MARKED.find(k => flat(MAPS[k][0]) === map) : 'earth'; if (!k) return { bad: `没有叫“${map}”的图` };
  const n = /(-?\d+(?:\.\d+)?)[,、;](-?\d+(?:\.\d+)?)/.exec(to), w = k === 'earth' ? /([北南])纬:?(\d+(?:\.\d+)?)[°度]?[,、;]?([东西])经:?(\d+(?:\.\d+)?)/.exec(to) : /横:?(-?\d+(?:\.\d+)?)[,、;]?纵:?(-?\d+(?:\.\d+)?)/.exec(to), a = n && pin(+n[1], +n[2], k), b = w && (k === 'earth' ? pin(w[1] === '南' ? -w[2] : w[2], w[3] === '西' ? -w[4] : w[4]) : pin(+w[1], +w[2], k)), at = a || b;
  if (!at) return { bad: '新位置没看懂' }; if (a && b && (Math.abs(a[0] - b[0]) > .02 || Math.abs(a[1] - b[1]) > .02)) return { bad: '新位置的两种写法对不上' }; if (!inside(at)) return { bad: '新位置不在地图范围里' }; return { id, at }; }
// 标的时候可以写的一句原因。没有人审，所以只收短短一行，链接和联系方式不收；网页和计票程序用同一套
export const WHY = 60, tidy = s => typeof s === 'string' ? [...s.normalize('NFC').replace(/[\p{C}\p{Z}\s]+/gu, ' ').replace(/\p{M}{3,}/gu, '').trim()].slice(0, WHY).join('').trim() : '';
export const advert = s => /https?:|www\.|[a-z0-9]\.(com|cn|net|org|top|xyz|cc|io|me|vip|shop|club|site|info|link|app)(?![a-z])|\S@\S+\.|\d[\d\s-]{4,}\d|(加|\+)\s*(v|q|微|群)|微信|薇信|qq|群号|telegram|discord/i.test(s.normalize('NFKC'));
