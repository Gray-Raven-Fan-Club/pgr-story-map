// 下载：没下来就隔一会儿再试，一共三次；还不行才报错，写明是哪一个。as 是要什么：json、blob
// 连上了却一直没动静，也算没下来。只看“多久没收到东西”，不限总时长，网慢不会被误断；几个一起下时，别的还在收就说明网是通的，接着等
let heard = 0;
const once = async (url, as, quiet) => { const c = new AbortController(), hear = () => { heard = Date.now(); }, from = Date.now(), dog = setInterval(() => { if (Date.now() - Math.max(heard, from) > quiet) c.abort(Error('一直没有动静')); }, Math.min(1000, quiet / 4));
  try { const r = await fetch(url, { signal: c.signal }); hear(); if (!r.ok) throw Error('HTTP ' + r.status); const got = [], body = r.body.getReader(); for (let v; !(v = await body.read()).done;) { hear(); got.push(v.value); } const b = new Blob(got, { type: r.headers.get('content-type') || '' }); return as === 'json' ? JSON.parse(await b.text()) : b; } finally { clearInterval(dog); } };
export const grab = async (url, as = 'json', { quiet = 30000, pause = 500 } = {}) => { for (let n = 0; ; n++) try { return await once(url, as, quiet); } catch (e) { if (n > 1) throw Error(`没下来：${url}（${e.message}）`); await new Promise(r => setTimeout(r, pause * 3 ** n)); } };
