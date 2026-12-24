// node scripts/model/credit.mjs <模型编号> --name 昵称 [--github 用户名] --did better|fix|make|cut --what "改了哪里"   把署名写进 public/data/credits.json。
// 不想署名：--none，仍要写 --did 和 --what。make 是整个自己做的，cut 是从关卡切的，better 是优化，fix 是修补。
import fs from 'node:fs';
import path from 'node:path';
import { sign } from '../credits.mjs';
import { ROOT, args, need, die } from './common.mjs';
const F = process.env.CREDITS || path.join(ROOT, 'public/data/credits.json'), { _: [id], o } = args(), p = need(id), text = k => typeof o[k] === 'string' ? o[k].trim() : ''; if (!o.none && !text('name') && !text('github')) die('写 --name 昵称，或者 --github 用户名；不想署名写 --none');
let next; try { next = sign(fs.readFileSync(F, 'utf8'), id, p, { did: text('did'), what: text('what'), ...(o.none ? {} : { name: text('name'), github: text('github') }) }); } catch (e) { die(e.message); } fs.writeFileSync(F, next); const data = JSON.parse(next), list = data.models[id];
console.log(`署名写好了：${p.name} — ${list.map(c => `${{ make: '建模', cut: '从关卡切出', better: '优化', fix: '修补' }[c.did]}：${c.who === null ? '（不署名）' : data.people[c.who].name}`).join('　')}`);
