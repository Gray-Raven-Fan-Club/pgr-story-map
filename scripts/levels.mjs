// node scripts/levels.mjs   上线前核对：levels.json 里要用的每一关，关卡网站上都已经有了，而且是同一个版本。
// “走进去看”用的整关模型有几百兆，放在单独的仓库 pgr-story-levels，由它自己的网页发布。要换地方只改下面这一行。
import fs from 'node:fs';
import path from 'node:path';
export const LEVELS = 'https://gray-raven-fan-club.github.io/pgr-story-levels/';
if (process.argv[1] === import.meta.filename) {
  const L = JSON.parse(fs.readFileSync(path.resolve(import.meta.dirname, '../public/data/levels.json'), 'utf8')); let list;
  for (let k = 0; ; k++) { try { const r = await fetch(LEVELS + 'list.json?t=' + Date.now()); if (!r.ok) throw Error(`${r.status} ${LEVELS}list.json`); list = await r.json(); break; } catch (e) { if (k >= 3) throw e; console.log('重试', e.message); await new Promise(r => setTimeout(r, 2000 * 3 ** k)); } }
  const lost = [...new Set(Object.values(L).filter(l => list.l[l.scene] !== l.v).map(l => `${l.scene}.${l.v}`))];
  if (lost.length) { console.error(`关卡网站上还没有：${lost.join('、')}\n先把关卡文件推到 pgr-story-levels，等网址能下载了再合并这边`); process.exit(1); }
  console.log(`${new Set(Object.values(L).map(l => l.scene)).size} 关都在 ${LEVELS}`);
}
