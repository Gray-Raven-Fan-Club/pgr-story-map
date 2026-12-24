// node scripts/model/ready.mjs <模型编号>   提交前核对：只动了这一座的模型、说明和署名，别的地点没被带着改。
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { ROOT, LM, EXT, args, need } from './common.mjs';
const { _: [id] } = args(), p = need(id), bad = [], git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 28 }), files = git('-c', 'core.quotepath=false', 'status', '--porcelain', '-uall').split('\n').filter(Boolean).map(l => l.slice(3).replace(/^"|"$/g, ''));
const lm = files.filter(f => f.startsWith('public/lm/')), own = new Set(EXT.map(e => `public/lm/${id}${e}`)); if (!lm.length) bad.push('模型文件没有变化，运行过 put.mjs 了吗'); for (const f of lm) if (!own.has(f)) bad.push(`动了别的模型：${f}`);
for (const f of files) if (!f.startsWith('public/lm/') && !['public/data/earth.json', 'public/data/boards.json', 'public/data/credits.json', 'docs/地标来源.md'].includes(f)) bad.push(`改了不相干的文件：${f}`);
const flat = x => new Map((Array.isArray(x) ? x : Object.values(x).flatMap(b => b.places)).flatMap(q => [q, ...(q.views || [])]).map(({ views, ...q }) => [q.id, q]));
for (const n of ['earth', 'boards']) { const f = `public/data/${n}.json`; if (!files.includes(f)) continue; const a = flat(JSON.parse(git('show', 'HEAD:' + f))), b = flat(JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'))); for (const [k, q] of new Map([...a, ...b])) if (q.lm !== id && JSON.stringify(a.get(k)) !== JSON.stringify(b.get(k))) bad.push(`改到了别的地点：${k}（${f}）`); }
{ const f = 'public/data/credits.json', a = JSON.parse(git('show', 'HEAD:' + f)).models, b = JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8')).models; if (JSON.stringify(a[id]) === JSON.stringify(b[id])) bad.push('还没写署名，运行 credit.mjs；不想署名也要写一条 --none'); for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) if (k !== id && JSON.stringify(a[k]) !== JSON.stringify(b[k])) bad.push(`改到了别人的署名：${k}`); }
if (bad.length) { console.error(bad.map(t => '✗ ' + t).join('\n') + '\n改错的文件用 git checkout -- 文件名 还原，再改一次'); process.exit(1); } console.log(`核对过了，只动了 ${p.name}：\n${files.join('\n')}`);
