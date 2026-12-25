// 下载会不会自己再试：断了、挂着不动、只是慢。不用浏览器
import http from 'node:http'; import assert from 'node:assert/strict'; import { grab } from '../src/shared/net.mjs';
const seen = {}, drip = async (r, n, ms) => { for (let i = 0; i < n; i++) { r.write(i ? ' ' : '[1]'); await new Promise(k => setTimeout(k, ms)); } r.end(); };
const s = http.createServer((q, r) => { const u = q.url, n = seen[u] = (seen[u] || 0) + 1, good = () => r.end('{"a":1}');
  if (u === '/hang1') return n > 1 ? good() : undefined; // 第一次连上了，什么也不回
  if (u === '/half1') { if (n > 1) return good(); r.writeHead(200, { 'content-length': 100 }); r.write('{'); return; } // 第一次只回一点就不动
  if (u === '/hang') return; if (u === '/404') { r.writeHead(404); return r.end(); } if (u === '/cut1') return n > 1 ? good() : q.socket.destroy();
  if (u === '/slow') return drip(r, 12, 60); // 一直在收，总时长远超没动静的时限
  if (u === '/late') return setTimeout(good, 500); if (u === '/busy') return drip(r, 12, 60); good(); }).listen(0, '127.0.0.1');
await new Promise(k => s.once('listening', k)); const at = u => `http://127.0.0.1:${s.address().port}${u}`, o = { quiet: 250, pause: 5 }, one = { a: 1 };
assert.deepEqual(await grab(at('/ok')), one); assert.equal((await grab(at('/ok'), 'blob')).size, 7);
for (const u of ['/hang1', '/half1', '/cut1']) { assert.deepEqual(await grab(at(u), 'json', o), one, u); assert.equal(seen[u], 2, u + ' 再试一次就好'); }
assert.deepEqual(await grab(at('/slow'), 'json', o), [1]); assert.equal(seen['/slow'], 1, '只是慢的不能断开重来');
assert.deepEqual(await Promise.all([grab(at('/busy'), 'json', o), grab(at('/late'), 'json', o)]), [[1], one]); assert.equal(seen['/late'], 1, '别的还在收，就接着等');
for (const [u, why] of [['/hang', /没有动静/], ['/404', /HTTP 404/]]) { await assert.rejects(grab(at(u), 'json', o), why); assert.equal(seen[u], 3, u + ' 试三次才报错'); }
s.closeAllConnections(); s.close(); console.log('下载重试的测试通过');
