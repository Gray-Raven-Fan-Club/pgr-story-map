// node scripts/moved.mjs [--to=https://atlas.050818.xyz/] [--out=moved]   做一套只管跳转的网页，推到 gray-raven-fan-club.github.io 这个仓库。
// 仓库改名以后，旧网址 /pgr-story-map/ 就归它管。千万别新建一个叫 pgr-story-map 的仓库来放：那样 GitHub 就不再把旧的仓库链接转到新仓库了。
// 每个旧网页的地址都留一页：带着 ? 和 # 后面的东西跳到新网址的同一页，再把这个浏览器里存的进度、标注和设置一起带过去（新网址的 shared/look.js 收）。
// 只有网页，没有模型和数据。怎么用见 docs/自己的服务器.md。
import fs from 'node:fs';
import path from 'node:path';
const root = path.resolve(import.meta.dirname, '..'), arg = (k, d) => process.argv.find(a => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d, to = arg('to', 'https://atlas.050818.xyz/'), out = path.resolve(root, arg('out', 'moved')), src = path.join(root, 'src'), OLD_NAME = 'pgr-story-map', TONGUES = ['', 'en/', 'ja/', 'ko/', 'tw/'];
// 上次收到的票新网址会重新下载，不带；太长的先丢最长的，免得网址放不下
const go = (at, rest) => { let h = location.hash; try { const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (/^pgr-[a-z0-9-]+$/.test(k) && k !== 'pgr-map-votes-last') o[k] = localStorage.getItem(k); } let s; while ((s = encodeURIComponent(JSON.stringify(o))).length > 3e5) delete o[Object.keys(o).sort((a, b) => o[b].length - o[a].length)[0]]; if (s !== '%7B%7D') h = (h || '#') + '~old=' + s; } catch { /* 读不了就只跳转 */ } location.replace(at + rest + location.search + h); };
const page = (at, js) => `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="origin"><title>地图搬家了</title><link rel="canonical" href="${at}"><script>(${go})(${js})</script><noscript><meta http-equiv="refresh" content="0;url=${at}"></noscript></head><body><p>地图搬到了 <a href="${at}">${at}</a></p></body></html>\n`;
fs.rmSync(out, { recursive: true, force: true }); let n = 0; for (const f of fs.readdirSync(src, { recursive: true })) if (/(^|[\\/])index\.html$/.test(f)) for (const g of TONGUES) { const at = g + path.dirname(f).replaceAll('\\', '/').replace(/^\.$/, '').replace(/(.)$/, '$1/'), p = path.join(out, OLD_NAME, at, 'index.html'); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, page(to + at, `${JSON.stringify(to + at)},''`)); n++; }
fs.writeFileSync(path.join(out, 'index.html'), page(to, `${JSON.stringify(to)},''`));
// 旧网址下面别的地址：是旧地图的就去新网址的同一个地方，不是的去首页
fs.writeFileSync(path.join(out, '404.html'), page(to, `${JSON.stringify(to)},(/^\\/${OLD_NAME}\\/(.*)/.exec(location.pathname)||[])[1]||''`)); fs.writeFileSync(path.join(out, '.nojekyll'), ''); console.log(`做好了：${out}，${n} 页`);
