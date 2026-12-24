// node scripts/test-credits.mjs   credits.mjs 自己的测试
import assert from 'node:assert/strict';
import { credits } from './credits.mjs';
const used = new Map([['temple', { note: '这是玩家自己建的模型，不是游戏原模型。' }], ['tower', { note: '玩家自己建的模型。' }], ['arena', { stage: '角斗场' }]]);
const good = () => ({ people: { a: { name: '阿木', github: 'example-amu' }, b: { name: '小禾' } }, models: { temple: [{ did: 'make', who: 'a' }, { did: 'fix', who: 'b', what: '补上背面' }], arena: [{ did: 'cut', who: 'a' }] }, todo: ['tower'] });
const no = (change, w) => { const c = good(); change(c); const r = credits(c, used); assert.ok(r.some(x => x.includes(w)), `应该提示“${w}”，实际是 ${JSON.stringify(r)}`); };
assert.deepEqual(credits(good(), used), []);
{ const c = good(); c.models.tower = [{ did: 'make', who: null }]; c.todo = []; assert.deepEqual(credits(c, used), [], '不想署名也算写过'); }
no(c => { c.todo = []; }, 'tower 没写署名'); no(c => { c.todo.push('temple'); }, '从 todo 里删掉'); no(c => { c.todo.push('none'); }, 'todo 里有没有的模型'); no(c => { c.models.none = [{ did: 'make', who: 'a' }]; }, '没有的模型 none'); no(c => { c.models.temple = []; }, '是空的');
no(c => { c.models.arena[0].did = 'make'; }, '不是自己建的'); no(c => { c.models.temple[0].did = 'cut'; }, '写 make，不写 cut'); no(c => { c.models.temple[0].did = 'made'; }, 'did 只能写'); no(c => { c.models.temple[1].what = ''; }, '改了哪里'); no(c => { c.models.temple[1].who = 'z'; }, '没登记的人 z'); no(c => { c.models.temple.pop(); }, '没有哪座模型用到');
no(c => { c.people.a.github = 'https://github.com/x'; }, '只写用户名'); no(c => { c.people.a.name = ''; }, '没写名字'); no(c => { c.people.b.name = 'x@example.com'; }, '邮箱'); no(c => { c.people.b.name = '小禾12345678'; }, 'QQ 号'); no(c => { c.people.b.email = 'x'; }, '只能写 name 和 github');
console.log('credits 的测试通过');
