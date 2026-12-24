// node scripts/test-marks.mjs   标注的写法和 marks-table.mjs 自己的测试
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { write, read, parse, text, km, about, fix } from '../src/map/marks-text.mjs';
import { places, person, table, decode } from './marks-table.mjs';
const all = places(), known = id => all.has(id), ids = [...all.keys()], url = 'https://example.com/map/#';
for (const id of ids) assert.match(id, /^[A-Za-z0-9-]+$/, `编号里有链接用到的符号：${id}`);

// 链接：少的写得明白，多的写得短，所有地点一起标也写得下、读得回；旧链接照样能读
const some = n => ids.slice(0, n).map((id, i) => [id, fix(-85 + i * 170 / n), fix(180 - i * 360.7 / n + (i ? .37 : 0))]); assert.equal(write([['kowloon', 22.3, 114.2]]), 'at-kowloon_22.3_114.2');
for (const n of [1, 2, 60, 61, ids.length]) { const list = some(n); assert.deepEqual(read(write(list), known), list, `${n} 处写了读不回来`); } assert.ok(ids.length > 60); const full = write(some(ids.length)); assert.ok(full.length < ids.length * 20, '长链接没有变短'); assert.match(full, /^[\w~-]+$/, '链接里有要转义的符号');
const rand = Array.from({ length: 140 }, (_, i) => [ids[i], fix(Math.sin(i * 7.3) * 85), fix(Math.cos(i * 3.1) * 180)]); assert.deepEqual(read(write(rand), known), rand);
assert.deepEqual(read('at-constanze_48_20~sophia-city_40.5_-100.25', known), [['constanze', 48, 20], ['sophia-city', 40.5, -100.25]]);
assert.deepEqual(read('at-没有_1_1~nobody_1_1~drake_1_1~kowloon_86_1~kowloon_1_181~kowloon_zzzzz~kowloon_00000~kowloon_1~kowloon_1_1_x~cradle_1e1_2~', known), [], '认不出的编号、范围外的坐标要丢掉');

// 文字：写出来再读回去一样，被聊天软件改过也认得
const rows = [{ id: 'kowloon', name: '九龙', old: [22.3, 114.2], at: [25.04, 120.1] }, { id: 'constanze', name: '康斯塔雷耶', old: null, at: [-5, -60.25] }], t = text(rows, url + 'at-x');
assert.equal(t, `【战双剧情地图 位置标注】共 2 处\n九龙｜编号 kowloon｜原位置 北纬 22.30° 东经 114.20°（22.3,114.2）｜新位置 北纬 25.04° 东经 120.10°（25.04,120.1）\n康斯塔雷耶｜编号 constanze｜原位置 没有｜新位置 南纬 5.00° 西经 60.25°（-5,-60.25）\n链接：${url}at-x`);
const [head, one, two] = t.split('\n'); assert.deepEqual(parse(head), { head: 2 }); assert.deepEqual(parse(one), { id: 'kowloon', at: [25.04, 120.1] }); assert.deepEqual(parse(two), { id: 'constanze', at: [-5, -60.25] });
for (const s of [one.replace(/\s/g, ''), one.replace(/｜/g, ' | ').replace(/（/g, '(').replace(/）/g, ')'), one.replace(/\d/g, d => String.fromCharCode(0xff10 + +d)).replace(/\./g, '．').replace(/,/g, '，'), '小明 21:03： ' + one.replace(/ /g, '\u3000'), one.replace(/（[^（）]*）/g, ''), one.replace(/[｜（）]/g, ' '), one.replace(/北纬 25.*?°（/, '（')]) assert.deepEqual(parse(s), { id: 'kowloon', at: [25.04, 120.1] }, s);
assert.deepEqual(parse(two.replace(/-/g, '－')), { id: 'constanze', at: [-5, -60.25] }); assert.deepEqual(parse(two.replace(/-/g, '−')), { id: 'constanze', at: [-5, -60.25] }); assert.deepEqual(parse(two.replace(/（.*/, '')), { id: 'constanze', at: [-5, -60.25] });
assert.equal(parse('我觉得九龙放得太靠南了'), null); assert.ok(parse(one.replace('25.04,', '52.04,')).bad, '两种写法对不上要说出来'); assert.ok(parse(one.split('｜新位置')[0]).bad); assert.ok(parse(one.replace('编号 kowloon', '')).bad); assert.ok(parse('编号 kowloon 新位置 （88,20）').bad);
assert.ok(Math.abs(km([0, 0], [0, 180]) - 20015) < 5 && Math.abs(km([22.3, 114.2], [25.04, 121.5]) - 805) < 10); assert.equal(about(.2), '不到 1 公里'); assert.equal(about(12.4), '约 12 公里');

// 对比表：聊天、改过的空格、重复贴、单独的链接、没贴全、认不出的行
const a = person(`大家看看这个\n${t}\n改一下\n${one.replace('25.04°', '26.04°').replace('25.04', '26.04')}`, all), b = person(`${url}at-kowloon_22_113~cradle_1_2\n${head.replace('2', '9')}\n${two}\n不存在｜编号 abc｜新位置（1,2）`, all);
assert.deepEqual([...a.marks], [['kowloon', [26.04, 120.1]], ['constanze', [-5, -60.25]]]); assert.deepEqual(a.odd.map(o => o.n), [1, 6]); assert.equal(a.notes.length, 0); assert.deepEqual([...b.marks.keys()], ['kowloon', 'cradle', 'constanze']); assert.match(b.odd[0].why, /abc/); assert.match(b.notes[0], /9 处，只认出 1 处/);
const md = table([{ who: '小|明', ...a }, { who: '小红', ...b }], all); assert.match(md, /\| 九龙（kowloon） \| 北纬 22\.30° 东经 114\.20°（22\.3, 114\.2） \| 小\\\|明：.*离现在约 \d+ 公里<br>小红：.* \| 最多约 \d+ 公里 \| 2 人 \|/); assert.match(md, /康斯塔雷耶（constanze） \| 没有 \| .* \| 最多不到 1 公里 \| 2 人/); assert.match(md, /只有一个人 \| 1 人/); assert.match(md, /第 6 行/);
assert.equal(decode(Buffer.from('\ufeff九龙', 'utf16le')), '九龙'); assert.equal(decode(Buffer.from([0xbe, 0xc5, 0xc1, 0xfa])), '九龙'); assert.equal(decode(Buffer.from('\ufeff九龙')), '九龙');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pgr-marks-')), run = path.join(import.meta.dirname, 'marks-table.mjs'); try { const f = path.join(dir, '小明.txt'); fs.writeFileSync(f, t.replace(/\n/g, '\r\n')); assert.match(execFileSync(process.execPath, [run, f], { encoding: 'utf8' }), /^\| 地点 [\s\S]*小明：北纬 25\.04°/); assert.equal(spawnSync(process.execPath, [run]).status, 1); } finally { fs.rmSync(dir, { recursive: true, force: true }); }
console.log(`标注的测试通过，${ids.length} 个能标的地点一起写成链接是 ${full.length} 个字符`);
