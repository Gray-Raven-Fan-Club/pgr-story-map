// node scripts/test-find.mjs   搜索的规则对不对，再拿正式数据数一遍：每个站名、书名、别名都要搜得到
import fs from 'node:fs';
import path from 'node:path';
globalThis.window = globalThis; globalThis.document = { documentElement: { lang: 'zh-CN' } };
const { terms, has, grade, chapterNo } = await import('../src/map/find.mjs'), root = path.resolve(import.meta.dirname, '..'), get = n => JSON.parse(fs.readFileSync(path.join(root, 'public/data', n + '.json'), 'utf8')), bad = []; let n = 0;
const is = (a, b, t) => { n++; if (JSON.stringify(a) !== JSON.stringify(b)) bad.push(`${t}：得到 ${JSON.stringify(a)}，应是 ${JSON.stringify(b)}`); }, finds = (q, ...s) => has(terms(q), ...s);
is(finds('露娜 露西亚', '露娜升格，露西亚成为构造体'), true, '几个词不论先后'); is(finds('露娜 里', '露娜升格'), false, '少一个词就不算'); is(finds('', '随便'), false, '没打字');
is(finds('015号城市', '015 号城市与升格者'), true, '空格不算'); is(finds('015 号城市', '015号城市'), true, '多打空格'); is(finds('09', '107至109号保育区'), false, '数字从头找'); is(finds('09', '09号医疗区'), true, '数字开头');
is(finds('lee', 'He was asleep'), false, '英文从词头找'); is(finds('no.21', 'No. 21'), true, '英文标点不算'); is(finds('kowl', 'Kowloong City'), true, '打一半也行'); is(finds('冯内古特', '冯·内古特'), true, '中间的点不算');
for (const [q, no] of [['第9章', '09'], ['第九章', '09'], ['第十章', '10'], ['第二十三章', '23'], ['十二章', '12'], ['chapter 9', '09'], ['09', '09'], ['9', ''], ['九龙', ''], ['第一次', '']]) is(chapterNo(q), no, q);
is([grade('里', '里'), grade('九龙', '九龙领海'), grade('九龙', '再临九龙'), grade('九龙', '列车'), grade('黑星坠落', '09 黑星坠落'), grade('指挥官', '灰鸦指挥官', '指挥官')], [0, 1, 2, 3, 0, 0], '排先后');
const route = get('route'), all = [...new Set([...route.flatMap(c => [c.book, ...c.groups.flatMap(g => g.stops.map(s => s.name))]), ...get('people').people.flatMap(p => [p.name, ...p.aka || []])])]; for (const s of all) is([finds(s, s), grade(s, s)], [true, 0], s); is(route.some(c => c.groups.some(g => g.stops.some(s => finds('手臂被刺穿', s.name, s.say)))), true, '搜得到一站里的剧情');
for (const b of bad) console.log('✗', b); console.log(`搜索 ${n} 项，没过 ${bad.length}`); process.exit(bad.length ? 1 : 0);
