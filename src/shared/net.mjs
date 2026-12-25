// 下载：没下来就隔一会儿再试，一共三次；还不行才报错，写明是哪一个。as 是要什么：json、blob、arrayBuffer
export const grab = async (url, as = 'json') => { for (let n = 0; ; n++) try { const r = await fetch(url); if (!r.ok) throw Error('HTTP ' + r.status); return await r[as](); } catch (e) { if (n > 1) throw Error(`没下来：${url}（${e.message}）`); await new Promise(r => setTimeout(r, 500 * 3 ** n)); } };
