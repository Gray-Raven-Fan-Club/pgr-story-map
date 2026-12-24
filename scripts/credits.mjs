// 查 public/data/credits.json 写得对不对，check.mjs 会用。怎么填见 docs/数据格式.md。
// used 是地图上在用的模型：编号 → 地点（或“另外几处”里的一处）那条数据。
export function credits({ people = {}, models = {}, todo = [] }, used) {
  const bad = [], ok = (v, t) => { if (!v) bad.push(t); }, own = p => /自己建的模型/.test(p.note || ''), wait = new Set(todo), seen = new Set();
  for (const [k, p] of Object.entries(people)) {
    ok(p.name?.trim() && [...p.name].length <= 20, `署名 ${k} 没写名字，或者超过 20 个字`);
    ok(!p.github || /^[A-Za-z0-9_-]{1,39}$/.test(p.github), `署名 ${k} 的 github 只写用户名，不要写网址和 @`);
    ok(!/\S@\S+\.\w|\d{5,}/.test(k + ' ' + p.name), `署名 ${k} 里像是有邮箱、QQ 号或手机号，换成昵称`);
    ok(Object.keys(p).every(f => f === 'name' || f === 'github'), `署名 ${k} 只能写 name 和 github`);
  }
  for (const [lm, list] of Object.entries(models)) { const p = used.get(lm);
    ok(p, `署名写给了没有的模型 ${lm}`); ok(list.length, `${lm} 的署名是空的，不想署名就写 "who":null`); ok(!wait.has(lm), `${lm} 已经写了署名，把它从 todo 里删掉`);
    for (const c of list) { seen.add(c.who); ok(c.who === null || people[c.who], `${lm} 署了没登记的人 ${c.who}，先在 people 里加上`); ok(['make', 'cut', 'better', 'fix'].includes(c.did), `${lm} 的 did 只能写 make、cut、better、fix，现在是 ${c.did}`);
      if (p) { ok(c.did !== 'make' || own(p), `${lm} 不是自己建的模型，不能写 make；真是自己建的，先在 note 里写明“自己建的模型”`); ok(c.did !== 'cut' || !own(p), `${lm} 是自己建的模型，写 make，不写 cut`); }
      ok(!['better', 'fix'].includes(c.did) || c.what?.trim(), `${lm} 写了 ${c.did}，还要在 what 里写改了哪里`); } }
  for (const k in people) ok(seen.has(k), `署名 ${k} 没有哪座模型用到`);
  for (const lm of todo) ok(used.has(lm), `todo 里有没有的模型 ${lm}`);
  for (const [lm, p] of used) if (own(p)) ok(models[lm] || wait.has(lm), `自己建的模型 ${lm} 没写署名，在 credits.json 的 models 里加一行`);
  return bad;
}
// 给一座模型加一条署名，返回新的 credits.json 内容；写得不对就抛错。place 是用这座模型的地点。
export function sign(text, id, place, { did, what = '', name = '', github = '' }) {
  const data = JSON.parse(text); let who = null; if (name || github) { who = Object.keys(data.people).find(k => github ? data.people[k].github === github : data.people[k].name === name && !data.people[k].github) ; if (!who) { const k = (github || name).toLowerCase(); who = k; for (let i = 2; who in data.people; i++) who = `${k}-${i}`; data.people[who] = { name: name || github, ...(github ? { github } : {}) }; } }
  const row = { did, who, ...(what ? { what } : {}) }, list = data.models[id] ||= []; if (!list.some(c => c.did === row.did && c.who === row.who && c.what === row.what)) list.push(row); data.todo = data.todo.filter(x => x !== id);
  const used = Object.fromEntries(list.filter(c => c.who !== null).map(c => [c.who, data.people[c.who]])), bad = credits({ people: used, models: { [id]: list } }, new Map([[id, place]])); if (bad.length) throw Error(bad.join('\n✗ '));
  const rows = o => Object.entries(o).map(([k, v]) => `${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n'); return `{\n"people": {\n${rows(data.people)}\n},\n"models": {\n${rows(data.models)}\n},\n"todo": ${JSON.stringify(data.todo)}\n}\n`;
}
