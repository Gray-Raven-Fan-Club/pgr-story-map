// 按模型编号找到用它的地点；一座里有几处的，也算上。data 是 { earth, other, boards } 三份数据。
export function placeIn({ earth, other, boards }, id) {
  const all = [...earth, ...other], find = p => all.find(o => o.id === (p.of || p.id)) || {};
  for (const p of [...earth, ...Object.values(boards).flatMap(b => b.places)]) for (const q of [p, ...(p.views || [])]) if (q.lm === id) { const o = find(p), name = p.name || o.name || p.id; return { ...o, ...p, ...q, name: q === p ? name : `${name} · ${q.name}`, own: /自己建的模型/.test(q.note || '') }; }
}
