// 从手机主屏幕打开时用的东西：图标和每一页的说明文件（app.webmanifest）。构建时生成，不进仓库。
// 从哪一页添加，再打开就回到哪一页，所以每页各有一份。苹果没有地址栏，安卓装到桌面后全屏；都不锁横竖。
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const crc = b => { let c = ~0; for (const v of b) { c ^= v; for (let k = 0; k < 8; k++) c = c >>> 1 ^ (c & 1 ? 0xedb88320 : 0); } return ~c >>> 0; };
const chunk = (t, d) => { const b = Buffer.concat([Buffer.from(t), d]), n = Buffer.alloc(4), e = Buffer.alloc(4); n.writeUInt32BE(d.length); e.writeUInt32BE(crc(b)); return Buffer.concat([n, b, e]); };
// 左栏上白图那一套的标志：黑底、三道白线、右下角一块青色。四边铺满，手机自己裁圆角
const LINES = [[13, 33, 33, 13], [13, 23, 23, 13], [23, 33, 33, 23]], near = (x, y, [a, b, c, d]) => { const u = c - a, v = d - b, t = ((x - a) * u + (y - b) * v) / (u * u + v * v); return t >= 0 && t <= 1 && Math.abs((x - a) * v - (y - b) * u) / Math.hypot(u, v) <= 1.5; };
const color = (x, y) => LINES.some(l => near(x, y, l)) ? [255, 255, 255] : x + y > 72 && x < 41 && y < 41 ? [18, 207, 200] : [10, 11, 13];
export function png(size) { const raw = Buffer.alloc(size * (size * 3 + 1)), S = 4; let at = 0;
  for (let j = 0; j < size; j++) { raw[at++] = 0; for (let i = 0; i < size; i++) { const sum = [0, 0, 0]; for (let q = 0; q < S * S; q++) { const c = color(((i + (q % S + .5) / S) / size - .5) * 64 + 23, ((j + ((q / S | 0) + .5) / S) / size - .5) * 64 + 23); for (let k = 0; k < 3; k++) sum[k] += c[k]; } for (const v of sum) raw[at++] = Math.round(v / S / S); } }
  const head = Buffer.alloc(13); head.writeUInt32BE(size, 0); head.writeUInt32BE(size, 4); head.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]); }

const SIZES = [180, 192, 512], NAME = { zh: ['战双剧情地图', '剧情地图'], en: ['PGR Story Map', 'Story Map'], ja: ['パニグレ ストーリーマップ', 'ストーリーマップ'], ko: ['퍼니싱 스토리 지도', '스토리 지도'], tw: ['戰雙劇情地圖', '劇情地圖'] };
export function icons(out) { fs.mkdirSync(path.join(out, 'app'), { recursive: true }); for (const s of SIZES) fs.writeFileSync(path.join(out, `app/icon-${s}.png`), png(s)); }
// 写好这一页的说明文件，返回要放进网页里的几行。at 是这一页在站里的位置，例如 en/map/
export function app(out, base, at, lang, tag) { const [name, short_name] = NAME[lang], url = base + at;
  fs.writeFileSync(path.join(out, at, 'app.webmanifest'), JSON.stringify({ id: url, name, short_name, lang: tag, start_url: url, scope: base, display: 'standalone', display_override: ['fullscreen', 'standalone'], background_color: '#e2e7e8', theme_color: '#e2e7e8', icons: [192, 512].flatMap(s => ['any', 'maskable'].map(purpose => ({ src: `${base}app/icon-${s}.png`, sizes: `${s}x${s}`, type: 'image/png', purpose }))) }));
  return `<link rel="manifest" href="${url}app.webmanifest"><link rel="apple-touch-icon" href="${base}app/icon-180.png"><meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="${short_name}">`; }
