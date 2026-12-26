/*! 引导用 driver.js 1.14.0（https://driverjs.com），MIT License，Copyright (c) Kamran Ahmed。
Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:
The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.
THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE. */
// 第一次进地图的引导：最多五步，指着真的按钮说能做什么。看过、跳过都不再出现，菜单里能重看。
// 弹框和挖洞的遮罩用 driver.js（MIT），真要引导时才下载；样子在 first.css，全是本站的，没用它自带的样式。
// 用到的功能不在、按钮这时候看不见，那一步就跳过，步数跟着少。
import { el, btn, icon, tr } from '../shared/shell.mjs';
const KEY = 'pgr-map-tour', seen = () => { try { return !!localStorage.getItem(KEY); } catch { return true; /* 存不了就别每次都来 */ } }, done = () => { try { localStorage.setItem(KEY, '1'); } catch { /* 同上 */ } };
const tall = e => !!e && e.offsetHeight > e.offsetWidth, wait = ms => new Promise(f => setTimeout(f, ms)), shown = e => !!e?.checkVisibility?.({ visibilityProperty: true, opacityProperty: true }) && e.offsetWidth > 0;

// m 地图，at(x, y) 说屏幕上这一点能点开哪个地点，votes 能不能投票，models 有没有模型，clear 把开着的东西都收起来，idle 现在是不是什么都没开
export function first({ m, at, votes, models, clear, idle }) {
  let tour = null, busy = false;
  // 地点画在画布上，没有元素可指：找一座露在外面、点得到、离画面中间近的，在它身上放一个看不见的框。不写名字，免得剧透
  const spot = () => { const e = document.querySelector('#rail').getBoundingClientRect(), side = e.width < e.height, x0 = side ? e.right : 0, y1 = side ? innerHeight : e.top, X = (x0 + innerWidth) / 2, Y = (90 + y1) / 2; let best = null, near = 1e9;
    for (const p of m.places) { if (!p.mesh || p.show === false || p.dark) continue; const [x, y, z] = m.project(p.x, p.y, p.z), top = m.project(p.x, p.top ?? p.y, p.z)[1], r = Math.max(22, Math.abs(m.project(p.x + p.mesh.scale.x, p.y, p.z)[0] - x)); if (z >= 1 || x - r < x0 + 20 || x + r > innerWidth - 20 || top < 100 || y + 22 > y1 - 90) continue;
      const cy = (Math.min(top, y - 22) + y + 10) / 2, d = Math.hypot(x - X, cy - Y) + 90 * m.places.filter(o => o !== p && o.show !== false && o.x != null && Math.hypot(...m.project(o.x, o.y, o.z).slice(0, 2).map((v, i) => v - (i ? y : x))) < r + 34).length /* 挤在一起的靠后，亮的那块里只有它 */; if (d < near && at(x, y) === p) { near = d; best = { x: x - r, y: Math.min(top, y - 22), w: 2 * r, h: y + 10 - Math.min(top, y - 22) }; } }
    if (!best) return null; const box = document.body.appendChild(el('div', '')); box.id = 'first-spot'; box.style.cssText = `left:${best.x}px;top:${best.y}px;width:${best.w}px;height:${best.h}px`; return box; };
  const tool = n => document.querySelector(`#rail [data-n=${n}]`);
  const list = () => [
    [spot(), '点一个地点', models ? '看这里发生过什么。想改模型，也从这里交，收下会署名' : '看这里发生过什么'],
    [tool('route'), '走一条路线', '按剧情先后，一站一站看'],
    [tool('marks'), votes() ? '标地点，投票' : '标地点', votes() ? '觉得哪里不对，点出你认为的位置，大家一起投' : '觉得哪里不对，点出你认为的位置'],
    [document.querySelector('.chat-open'), '和大家聊天', '不用注册，点开就能说话'],
    [document.querySelector('#rail [aria-controls=menu]'), '其他都在菜单里', '全屏、添加成 App、换主题，也能重看引导'],
  ].filter(s => shown(s[0]));

  async function start(again) {
    if (busy) return; busy = true; let css, over = () => {}; const end = new Promise(f => { over = f; });
    try { const [{ driver }] = await Promise.all([import('driver.js'), new Promise((f, no) => { css = document.createElement('link'); css.rel = 'stylesheet'; css.href = BASE + 'map/first.css'; css.onload = f; css.onerror = no; document.head.append(css); })]);
      const steps = again || idle() ? list() : []; if (!steps.length) { css.remove(); return false; } // 下载的时候已经点开别的了，就不打断，下次再说
      // 框里的字直接写进去，不走它的 innerHTML；“跳过”从右上角挪到按钮那一排
      const fill = (p, { index }) => { const [, name, text] = steps[index], last = index === steps.length - 1; p.title.textContent = tr(name); p.description.textContent = tr(text); p.title.style.display = p.description.style.display = 'block'; p.closeButton.textContent = tr('跳过'); p.closeButton.hidden = last; p.footerButtons.prepend(p.closeButton); p.previousButton.hidden = !index; p.wrapper.classList.add('sheet'); };
      tour = driver({ steps: steps.map(([element]) => ({ element, popover: { title: ' ', description: ' ', ...tall(element.closest('#rail')) && { side: 'right', align: 'center' } /* 左栏的放右边，不压住别的按钮 */ } })), animate: true, duration: 250, overlayColor: '#05070c', overlayOpacity: .32, stagePadding: 6, stageRadius: 0, popoverOffset: 10, smoothScroll: false, disableActiveInteraction: true, showProgress: true, progressText: '{{current}} / {{total}}', nextBtnText: tr('下一步'), prevBtnText: tr('上一步'), doneBtnText: tr('知道了'), closeBtnLabel: tr('跳过引导'), onPopoverRender: fill, onDestroyed: () => { done(); over(true); } });
      tour.drive(); return await end;
    } catch (e) { console.error(e); css?.remove(); return false; } // 没下来就算了，不耽误看地图
    finally { tour = null; busy = false; document.getElementById('first-spot')?.remove(); }
  }
  return { get on() { return !!tour; }, seen,
    // 第一次来：等地图铺好、镜头停稳再出。这段时间里已经动手点开东西的，不打断
    async greet() { await wait(1600); return idle() && !seen() ? start() : false; },
    row(close, before) { const r = el('div', 'row', el('span', '', '引导'), el('div', 'seg', btn('', '', async () => { close(); before(); clear(); await wait(400); start(true); }, '重看引导'))); r.id = 'again'; return r; } };
}
