// 上次看到哪：沿着一章章的路线走时，记下走到第几站，下次从那里接着看。只存在这个浏览器里，和“读到哪里”（防剧透）是两回事。
// 一本书留一条，新的在前，最多三条：点开别人发来的另一本书，不会冲掉自己看到的地方。
const KEY = 'pgr-map-last', all = () => { try { const a = JSON.parse(localStorage.getItem(KEY)); return Array.isArray(a) ? a.filter(x => typeof x?.id === 'string' && x.n > 0) : []; } catch { return []; } };
export const keep = (book, id, n, name) => { try { localStorage.setItem(KEY, JSON.stringify([{ book, id, n, name }, ...all().filter(x => x.book !== book)].slice(0, 3))); } catch { /* 存不了就下次从头看 */ } };
// 还能接着看的。这一章已经走到最后一站就接下一章；路线改过、站名对不上了，就从这一章开头
export const resume = (follow, done) => all().map(x => { let i = follow.findIndex(c => c.id === x.id), n = x.n; if (i < 0 || !done(x.id)) return null; const at = k => { const c = follow[i]; return c.groups.flatMap(g => g.stops)[c.order[k - 1]]; }; if (at(n)?.name !== x.name) n = 1; else if (n === follow[i].order.length && n > 1 && follow[i + 1] && done(follow[i + 1].id)) { i++; n = 1; } const c = follow[i]; return { c, n, stop: at(n)?.name || '', mark: n > 1 ? '~' + n : '' }; }).filter(Boolean);
