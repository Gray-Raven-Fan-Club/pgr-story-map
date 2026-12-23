// node scripts/make-globe.mjs   用公开的地形数据算出首页粒子聚成的地球，写到 public/data/dust.*
import fs from 'node:fs';
import zlib from 'node:zlib';
import { unpackHeight } from '../src/map/height.mjs';
const root = new URL('../public/', import.meta.url), geo = JSON.parse(fs.readFileSync(new URL('geo/geo.json', root))), { NX, NY, W, H, LON0, TOP } = geo, raw = unpackHeight(zlib.gunzipSync(fs.readFileSync(new URL('geo/height.bin.gz', root))), NX, NY), D = Math.PI / 180, N = 9000;
const land = (lat, lon) => { const x = ((lon - LON0 + 360) % 360) * 10 / W, z = (TOP - 1.25 * Math.asinh(Math.tan(.8 * lat * D)) / D * 10) / H; if (z < 0 || z >= 1) return lat < -60; const v = raw[Math.min(NY - 1, z * NY | 0) * NX + Math.min(NX - 1, x * NX | 0)]; return !(v & 0x8000) && v > 0; };
let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, out = new Int16Array(N * 4), R = .78, tilt = 20 * D; let i = 0;
while (i < N) { const u = rnd() * 2 - 1, lat = Math.asin(u) / D, lon = rnd() * 360 - 180, on = land(lat, lon), grid = Math.abs((lat + 90) % 30 - 15) > 14.5 || Math.abs((lon + 180) % 30 - 15) > 14.5; if (!on && !(grid && rnd() < .5)) continue; const c = Math.cos(lat * D), X = c * Math.sin(lon * D), Y = u, Z = c * Math.cos(lon * D), y = Y * Math.cos(tilt) - Z * Math.sin(tilt), z = Y * Math.sin(tilt) + Z * Math.cos(tilt); out.set([X * R * 16383, (y * R + R) * 16383, z * R * 16383, (on ? .55 + .45 * rnd() : .12) * 32767].map(Math.round), i++ * 4); }
fs.writeFileSync(new URL('data/dust.bin', root), Buffer.from(out.buffer)); fs.writeFileSync(new URL('data/dust.json', root), JSON.stringify({ n: N, shapes: [{ id: '', name: '打开地图', top: +(R * 2).toFixed(2) }] })); console.log(N, '个点');
