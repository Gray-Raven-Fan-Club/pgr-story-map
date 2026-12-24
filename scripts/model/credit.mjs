// node scripts/model/credit.mjs <模型编号> --name 昵称 [--github 用户名] --did better|fix|make|cut --what "改了哪里"   把署名写进 public/data/credits.json。
// 不想署名：--none，仍要写 --did 和 --what。make 是整个自己做的，cut 是从关卡切的，better 是优化，fix 是修补。
import fs from 'node:fs';
import path from 'node:path';
import { credits } from '../credits.mjs';
import { ROOT, args, need, die } from './common.mjs';
const F = process.env.CREDITS || path.join(ROOT, 'public/data/credits.json'), { _: [id], o } = args(), p = need(id), data = JSON.parse(fs.readFileSync(F, 'utf8')), text = k => typeof o[k] === 'string' ? o[k].trim() : '', name = text('name') || text('github'); if (!o.none && !name) die('写 --name 昵称，或者 --github 用户名；不想署名写 --none');
let who = null; if (!o.none) { const g = text('github'); who = Object.keys(data.people).find(k => g ? data.people[k].github === g : data.people[k].name === name) || (g || name).toLowerCase(); data.people[who] ||= { name, ...(g ? { github: g } : {}) }; }
const row = { did: text('did'), who, ...(text('what') ? { what: text('what') } : {}) }, list = data.models[id] ||= []; if (!list.some(c => c.did === row.did && c.who === row.who && c.what === row.what)) list.push(row); data.todo = data.todo.filter(x => x !== id);
const used = Object.fromEntries(list.filter(c => c.who !== null).map(c => [c.who, data.people[c.who]])), bad = credits({ people: used, models: { [id]: list } }, new Map([[id, p]])); if (bad.length) die(bad.join('\n✗ '));
const rows = o => Object.entries(o).map(([k, v]) => `${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n'); fs.writeFileSync(F, `{\n"people": {\n${rows(data.people)}\n},\n"models": {\n${rows(data.models)}\n},\n"todo": ${JSON.stringify(data.todo)}\n}\n`);
console.log(`署名写好了：${p.name} — ${list.map(c => `${{ make: '建模', cut: '从关卡切出', better: '优化', fix: '修补' }[c.did]}：${c.who === null ? '（不署名）' : data.people[c.who].name}`).join('　')}`);
