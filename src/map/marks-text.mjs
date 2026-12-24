// 标注怎么写成网址、怎么读回来，两处隔着多远。只有计算，不碰页面，测试也用它。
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
