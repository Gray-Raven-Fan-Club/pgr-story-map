// node scripts/model/note.mjs <模型编号> --add "补一句"    在卡片的说明末尾加一句。整段重写用 --set "……"。只改这一座，别的地点一个字不动。
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, args, need, die } from './common.mjs';
const { _: [id], o } = args(), p = need(id), was = p.note || '', add = typeof o.add === 'string' ? o.add.trim() : '', now = typeof o.set === 'string' ? o.set.trim() : add && !was.includes(add) ? was + (was && !/[。！？]$/.test(was) ? '。' : '') + add : was; if (!add && typeof o.set !== 'string') die('写 --add "补一句"，或者 --set "整段说明"');
if (p.own && !/自己建的模型/.test(now)) die('自己建的模型，说明里要留着“自己建的模型”这几个字'); if (!was) die('这座还没有说明，请在 earth.json 或 boards.json 里这个地点那一行加上 note');
const mine = x => [...(Array.isArray(x) ? x : Object.values(x).flatMap(b => b.places))].flatMap(q => [q, ...(q.views || [])]), rest = x => JSON.stringify(mine(x).filter(q => q.lm !== id).map(({ views, ...q }) => q)); let done = false;
for (const n of ['earth', 'boards']) { const f = path.join(ROOT, 'public/data', n + '.json'), t = fs.readFileSync(f, 'utf8'), old = JSON.parse(t); if (!mine(old).some(q => q.lm === id)) continue;
  const at = t.indexOf(`"lm":${JSON.stringify(id)}`), key = `"note":${JSON.stringify(was)}`, spots = []; for (let i = t.indexOf(key); i >= 0; i = t.indexOf(key, i + 1)) spots.push(i); spots.sort((a, b) => Math.abs(a - at) - Math.abs(b - at)); if (at < 0 || !spots.length) die(`在 ${n}.json 里没对上原来的说明，请手工改`);
  const s = t.slice(0, spots[0]) + `"note":${JSON.stringify(now)}` + t.slice(spots[0] + key.length), next = JSON.parse(s); if (rest(next) !== rest(old) || !mine(next).some(q => q.lm === id && q.note === now)) die('差点改到别的地点，没有保存。请手工改'); fs.writeFileSync(f, s); done = true; }
if (!done) die('没找到这座的说明'); console.log(`${p.name} 的说明现在是：${now}`);
