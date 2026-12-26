// node scripts/where.mjs <放着两份解压数据的目录>   做出 public/geo/where.bin.gz 和 public/data/where.json：鼠标指着的地方是哪国、哪片海。
// 数据来自 Natural Earth（公有领域）：ne_10m_admin_0_countries_chn（按中国的画法）、ne_10m_geography_marine_polys。
// 每 0.1 度一格，记下那一格中心在哪一块里；一行行按“连着几格、哪一块”存，再压缩。
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
const root = path.resolve(import.meta.dirname, '..'), dir = process.argv[2], W = 3600, H = 1800; if (!dir) { console.error('要给出数据目录'); process.exit(1); }
const open = n => { const f = e => fs.readFileSync(path.join(dir, n, n + e)), b = f('.dbf'), s = f('.shp'), n0 = b.readUInt32LE(4), h = b.readUInt16LE(8), r = b.readUInt16LE(10), F = {}, out = [];
  for (let o = 32, p = 1; b[o] !== 13; o += 32) { F[b.toString('latin1', o, o + 11).replace(/\0.*/s, '').toLowerCase()] = [p, b[o + 16]]; p += b[o + 16]; }
  for (let i = 0, o = 100; i < n0; i++) { const len = s.readInt32BE(o + 4) * 2, q = o + 8, rings = [], row = k => b.toString('utf8', h + i * r + F[k][0], h + i * r + F[k][0] + F[k][1]).replace(/[\0\s]+$/, '').trim();
    if (s.readInt32LE(q) === 5) { const np = s.readInt32LE(q + 36), nt = s.readInt32LE(q + 40), at = q + 44 + np * 4; for (let k = 0; k < np; k++) { const a = s.readInt32LE(q + 44 + k * 4), z = k + 1 < np ? s.readInt32LE(q + 48 + k * 4) : nt, ring = []; for (let j = a; j < z; j++) ring.push([(s.readDoubleLE(at + j * 16) + 180) * 10, (90 - s.readDoubleLE(at + j * 16 + 8)) * 10]); rings.push(ring); } }
    out.push({ row, rings }); o += 8 + len; } return out; };
// 有的海名给的是繁体，换成简体
const TS = Object.fromEntries('灣湾裏里蘭兰倫伦亞亚爾尔聖圣開开愛爱馬马喬乔瓊琼峽峡羅罗臺台灘滩貝贝賴赖賓宾萊莱納纳達达維维諾诺霍霍夫夫赫赫龍龙約约瑟瑟戴戴呂吕瑪玛麗丽藍蓝東东島岛鄂鄂錫锡韋韦蘇苏茲兹戈戈塔塔後后邁迈內内萬万華华哥哥門门恰恰翁翁達达魯鲁灣湾蓋盖緬缅濟济曉晓貢贡紐纽倉仓雲云萬万風风飛飞豐丰興兴廣广韓韩歐欧蒂蒂陽阳靈灵寧宁盧卢帶带鮑鲍傑杰畢毕詩诗當当領领鹽盐撒撒奧奥烏乌尋寻極极岬岬庫库溫温賽赛賀贺鐵铁鎮镇費费塗涂漢汉聯联爭争勞劳倖幸贊赞綠绿賈贾圖图彌弥峇巴薩萨'.match(/../gu).map(s => [...s]));
const simp = s => [...s].map(c => TS[c] || c).join('');
const zh = new Intl.DisplayNames('zh-Hans', { type: 'region' }), en = new Intl.DisplayNames('en', { type: 'region' }), MORE = Object.entries({ ja: 'ja', ko: 'ko', tw: 'zh-Hant-TW' }).map(([g, t]) => [g, new Intl.DisplayNames(t, { type: 'region' })]);
// 日文、韩文、繁中的写法，次序和 MORE 一样；数据里没有的照英文写
const LONG = { HK: ['中国香港', '중국 홍콩', '中國香港'], MO: ['中国マカオ', '중국 마카오', '中國澳門'], PS: ['パレスチナ', '팔레스타인', '巴勒斯坦'], FK: ['フォークランド諸島', '포클랜드 제도', '福克蘭群島'], CG: ['コンゴ共和国', '콩고 공화국', '剛果（布）'], CD: ['コンゴ民主共和国', '콩고 민주 공화국', '剛果（金）'], 'SOUTHERN OCEAN': ['南極海', '남극해', '南冰洋'], 'Bo Hai': ['渤海', '보하이해', '渤海'], 'Hangzhou Bay': ['杭州湾', '항저우만', '杭州灣'], 'Davis Sea': ['デービス海', '데이비스해', '戴維斯海'] };
// 有的繁体海名给的其实是简体，换过来
const ST = Object.fromEntries('湾灣几幾内內亚亞马馬峡峽贝貝宁寧乌烏达達库庫圣聖尔爾岛島丰豐东東鲜鮮兰蘭腊臘麦麥嘠嘎黄黃伦倫兹茲逊遜'.match(/../g).map(p => [...p])), trad = s => [...s].map(c => ST[c] || c).join('');
const OWN = { HK: ['中国香港', 'Hong Kong, China'], MO: ['中国澳门', 'Macao, China'], PS: ['巴勒斯坦', 'Palestine'], FK: ['马尔维纳斯群岛（福克兰群岛）', 'Falkland Islands (Malvinas)'], CG: ['刚果（布）', 'Republic of the Congo'], CD: ['刚果（金）', 'DR Congo'], GB: ['英国', 'United Kingdom'], CN: ['中国', 'China'] }, LIKE = { 'Scarborough Reef': 'CN', 'Dhekelia Sovereign Base Area': 'GB', 'Akrotiri Sovereign Base Area': 'GB' }, SEA = { 'SOUTHERN OCEAN': ['南大洋', 'Southern Ocean'], 'Cook Inlet': ['库克湾', 'Cook Inlet'], 'Bo Hai': ['渤海', 'Bohai Sea'], 'Hangzhou Bay': ['杭州湾', 'Hangzhou Bay'], Bosporus: ['博斯普鲁斯海峡', 'Bosporus'], 'Canal do Sul': ['南海峡', 'Canal do Sul'], 'Canal do Norte': ['北海峡', 'Canal do Norte'] };
const names = [['', '', '', '', '']], ids = new Map(), id = (a, b, rest) => { const k = a + '|' + b; if (!ids.has(k)) { ids.set(k, names.length); names.push([a, b, ...rest().map(v => v || b)]); } return ids.get(k); }, grid = new Uint16Array(W * H);
const fill = (rings, v) => { const cut = Array.from({ length: H }, () => null); for (const r of rings) for (let i = 0; i + 1 < r.length; i++) { let [x0, y0] = r[i], [x1, y1] = r[i + 1]; if (y0 === y1) continue; if (y0 > y1) [x0, y0, x1, y1] = [x1, y1, x0, y0]; for (let y = Math.max(0, Math.ceil(y0 - .5)); y < H && y + .5 < y1; y++) (cut[y] ??= []).push(x0 + (x1 - x0) * (y + .5 - y0) / (y1 - y0)); }
  cut.forEach((c, y) => { if (!c) return; c.sort((a, b) => a - b); for (let i = 0; i + 1 < c.length; i += 2) for (let x = Math.max(0, Math.ceil(c[i] - .5)); x < W && x + .5 < c[i + 1]; x++) grid[y * W + x] = v; }); };
const size = rings => Math.abs(rings.reduce((t, r) => t + r.reduce((a, [x, y], i) => { const [p, q] = r[(i + 1) % r.length]; return a + x * q - p * y; }, 0), 0));
// 先画海，大的在前，小的海湾盖在上面；陆地最后画
for (const { row, rings } of open('ne_10m_geography_marine_polys').sort((a, b) => size(b.rings) - size(a.rings))) { const k = row('name'); if (!k && !row('name_zh')) continue; const [a, b] = SEA[k] || [simp(row('name_zh')), row('name_en') || k]; fill(rings, id(a, b, () => LONG[k] || [row('name_ja'), row('name_ko').replace(/ 씨스?$/, '해'), trad(row('name_zht'))].map(v => v.replaceAll('’', "'")))); }
const seas = names.length;
for (const { row, rings } of open('ne_10m_admin_0_countries_chn')) { const c = LIKE[row('admin')] || row('iso_a2_eh'), [a, b] = OWN[c] || (/^[A-Z]{2}$/.test(c) ? [zh.of(c), en.of(c)] : [row('name_zh'), row('name_en')]); fill(rings, id(a, b, () => LONG[c] || (/^[A-Z]{2}$/.test(c) ? MORE.map(([, n]) => n.of(c)) : ['name_ja', 'name_ko', 'name_zht'].map(row)))); }
// 两边都没画到的水面，归给最近的那片海
let edge = []; grid.forEach((v, i) => { if (v && v < seas) edge.push(i); }); while (edge.length) { const next = []; for (const i of edge) { const x = i % W, y = (i - x) / W; for (const [a, b] of [[(x + 1) % W, y], [(x + W - 1) % W, y], [x, y - 1], [x, y + 1]]) { const j = b * W + a; if (b >= 0 && b < H && !grid[j]) { grid[j] = grid[i]; next.push(j); } } } edge = next; }
const out = [], num = n => { while (n > 127) { out.push(n & 127 | 128); n >>= 7; } out.push(n); }; for (let y = 0; y < H; y++) for (let x = 0; x < W;) { const v = grid[y * W + x]; let n = 1; while (x + n < W && grid[y * W + x + n] === v) n++; num(n); num(v); x += n; }
const gz = zlib.gzipSync(Uint8Array.from(out), { level: 9 }); fs.writeFileSync(path.join(root, 'public/geo/where.bin.gz'), gz); fs.writeFileSync(path.join(root, 'public/data/where.json'), JSON.stringify({ seas, zh: names.map(n => n[0]), en: names.map(n => n[1]), ...Object.fromEntries(MORE.map(([g], i) => [g, names.map(n => n[i + 2])])) }) + '\n');
console.log(`${names.length - 1} 块，${(gz.length / 1024).toFixed(0)} KB`); for (const [la, lo, t] of [[39.9, 116.4, '北京'], [25, 121.4, '台北'], [22.35, 114.15, '香港'], [48.8, 2.3, '巴黎'], [0, -30, '大西洋'], [15, 114, '南海'], [36, -115, '拉斯维加斯'], [-80, 0, '南极'], [80, 170, '北冰洋'], [23.8, 121.0, '台湾中部'], [28.0, 94.5, '藏南'], [-51.8, -59, '马岛'], [42, 51, '里海'], [45, 34.3, '克里米亚']]) console.log(t, names[grid[Math.floor((90 - la) * 10) * W + Math.floor((lo + 180) * 10)]].join(' / '));
