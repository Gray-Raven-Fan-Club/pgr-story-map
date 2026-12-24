// 沿着路线一站一站走。默认自己点“下一站”，也能换成自动播放。
//   图上有的站：镜头飞过去，这一站发生了什么写在地点旁边（#tale）。
//   图上没有的站：屏幕底边摆一排缩略图，上一站、这一站、下一站（#strip）。这一排不跟着地图动，免得让人以为它就在底下那个位置；从图上最后一处连一条虚线过来。
//   操作条（#walk）只有头像和几个按钮，不写剧情。
import { el, btn, icon, face, small, tall } from '../shared/shell.mjs';
import { COLORS } from './trail.mjs';

// ui：faces 头像；shot(s) 缩略图；where(s) 不在图上时角落写什么；peek(s) 点缩略图开的小卡片里放什么；whole() 看整章；next() 下一章；stop() 不走了；moved() 重新算画面让出多少；at(n) 走到第几站，写进网址
export function walk({ m, line, ui, calm }) {
  const body = document.body, put = (t, id, c = '') => { const e = body.appendChild(el(t, c)); e.id = id; e.hidden = true; return e; }, box = put('section', 'walk', 'sheet'), tale = put('div', 'tale', 'sheet'), strip = put('div', 'strip'), peek = put('aside', 'peek', 'sheet'); box.setAttribute('aria-label', '沿路线走'); tale.setAttribute('aria-live', 'polite'); peek.setAttribute('role', 'dialog');
  let list = [], groups = [], at = -1, playing = false, timer = 0, zoom = 0, seen = '';
  const spots = s => s.stops.map(line.placed).filter(Boolean), main = s => line.placed(s.stops[0]) || spots(s)[0] || null, out = s => !main(s), lost = s => s.stops.filter(q => !line.placed(q));
  const rest = () => { clearTimeout(timer); timer = 0; };
  const again = () => { rest(); if (playing) timer = setTimeout(() => { if (document.hidden || !peek.hidden || body.classList.contains('open')) again(); else if (at < list.length - 1) go(at + 1); else pause(); }, 2800 + Math.min(4600, list[at].text.length * 85)); };

  // 镜头：图上有的飞到跟前，几处一起的都框进来；离得远先抬高看着两头，再落下去。图上没有的，停在图上最后一处，抬高一点；一处都没有就不动。
  const near = ps => { const p = ps[0]; if (ps.length < 2) return { x: p.x, z: p.z, dist: p.lm ? Math.max(130, (p.r || 13) * 7) : /region|sea/.test(p.kind) ? 520 : 230, pol: .92, az: 0 }; const f = k => { const v = ps.map(p => p[k]); return [Math.min(...v), Math.max(...v)]; }, [x0, x1] = f('x'), [z0, z1] = f('z'), r = box.getBoundingClientRect(), w = Math.max(200, innerWidth - 220), h = Math.max(140, (r.top || innerHeight) - 160); return { x: (x0 + x1) / 2, z: (z0 + z1) / 2, dist: Math.min(2600, Math.max(230, (x1 - x0 + 60) * innerHeight / (.689 * w), (z1 - z0 + 60) * innerHeight / (.689 * h))), pol: .7, az: 0 }; };
  const last = () => { for (let j = at; j >= 0 && list[j].i === list[at].i; j--) if (!out(list[j])) return main(list[j]); return null; };
  const aim = () => { clearTimeout(zoom); const s = list[at]; if (!s) return; if (out(s)) { const q = last(); if (q) m.go({ x: q.x, z: q.z, dist: 620, pol: .8, az: 0 }, 2.2); else if (seen !== s.i + 'none') m.go({ ...m.HOME, az: 0 }, 2); seen = s.i + 'none'; return; } seen = '';
    const to = near(spots(s)), leg = Math.hypot(to.x - m.cur.x, to.z - m.cur.z); if (leg > 420 && !calm) { m.go({ x: (to.x + m.cur.x) / 2, z: (to.z + m.cur.z) / 2, dist: Math.min(1900, Math.max(600, to.dist, leg * 1.15)), pol: .6, az: 0 }, 2.6); zoom = setTimeout(() => m.go(to, 2.6), 1000); } else m.go(to, 2.6); };

  const no = s => el('i', 'no', String(s.n)), tag = q => { const w = ui.where(q); return w ? el('small', 'tag', w) : ''; };
  const thumb = (q, small) => { const src = ui.shot(q); if (!src) return el('div', 'shot none', small ? el('span', '', '提供模型') : icon('question')); const i = el('img', 'shot'); i.src = src; i.alt = ''; i.onerror = () => i.replaceWith(icon('cube')); return i; };
  const story = s => [el('p', 'at', no(s), el('b', '', s.name)), el('p', 'who', s.who), el('p', 'text', s.text)];
  // 这一站另外几处不在图上的地方，写成小按钮
  const rests = s => { const a = lost(s); return a.length && !out(s) ? el('p', 'rest', '还有', ...a.map(q => btn('', '', () => open(q), icon('map-pin'), q.name))) : ''; };
  const card = (j, big) => { const s = list[j]; if (!s || s.i !== list[at].i) return el('div', 'gap'); const q = s.stops[0], away = out(s); if (!big) return btn('side' + (away ? '' : ' here'), (j < at ? '上一站：' : '下一站：') + s.name, () => go(j), away ? thumb(q) : el('div', 'shot none', icon('map-pin')), no(s), el('span', '', s.name)); return el('div', 'cur', q.none ? '' : btn('look', '看看“' + q.name + '”', () => open(q), thumb(q, true), tag(q)), el('div', 'words', ...story(s), s.stops.length > 1 ? el('p', 'rest', '还有', ...s.stops.slice(1).map(q => btn('', '', () => open(q), icon('map-pin'), q.name))) : '')); };

  const draw = () => { const s = list[at]; if (!s) return; const c = COLORS[s.i % 4], end = at === list.length - 1, away = out(s); for (const e of [box, tale, strip, peek]) e.style.setProperty('--c', c);
    const key = (c, label, ico, run, ...k) => { const b = btn(c, label, run, icon(ico), ...k); return b; }, prev = key('', '上一站', 'caret-left', () => go(at - 1)); prev.disabled = at < 1;
    const step = end ? ui.next() ? key('main', '下一章', 'caret-double-right', ui.next(), el('span', '', '下一章')) : key('main', '从头再走', 'arrow-counter-clockwise', () => go(0), el('span', '', '从头再走')) : key('main', '下一站', 'caret-right', () => go(at + 1), el('span', '', '下一站'));
    box.replaceChildren(groups.length > 1 ? el('div', 'who', groups.map((g, i) => { const n = g.chars?.find(n => ui.faces[n]) || g.who, b = btn('', '看' + g.who + '走的路', () => go(list.findIndex(q => q.i === i)), face(n, ui.faces[n])); b.style.setProperty('--c', COLORS[i % 4]); b.setAttribute('aria-pressed', i === s.i); return b; })) : '', prev, step, playing ? key('', '停下', 'pause', pause) : key('', '自动播放', 'play', play), key('', ui.name(), 'list-dashes', ui.whole), key('', '不走了', 'x', ui.stop));
    body.classList.toggle('adrift', away); strip.hidden = !away; tale.hidden = away; if (away) { strip.replaceChildren(list.some(q => !out(q)) ? '' : el('p', 'all', ui.none(list)), el('div', 'row', card(at - 1), card(at, true), card(at + 1))); } else tale.replaceChildren(...story(s), rests(s), ui.mine(s) ? el('p', 'mark', ui.mine(s)) : ''); };

  const open = q => { pauseQuiet(); const k = ui.peek(q, close); peek.replaceChildren(btn('x', '关闭', close, icon('x')), ...k); peek.hidden = false; body.classList.add('peeking'); peek.querySelector('button')?.focus({ preventScroll: true }); }, close = () => { peek.hidden = true; body.classList.remove('peeking'); };
  const go = (k, cut) => { if (!list[k]) return; close(); const from = list[at]; at = k; const s = list[k]; line.step(s.i, s.k, cut || !from || from.i !== s.i || from.k > s.k); draw(); ui.moved(); aim(); ui.at(k); again(); };
  const pauseQuiet = () => { if (!playing) return; playing = false; rest(); draw(); }, pause = pauseQuiet, play = () => { playing = true; if (at === list.length - 1) go(0); else go(at + 1); };
  tale.onclick = e => { if (!e.target.closest('button')) aim(); };
  return { get on() { return at >= 0; }, get playing() { return playing; }, get now() { return list[at]; }, get at() { return at; }, get count() { return list.length; }, get peeking() { return !peek.hidden; }, go, play, pause, open, close, redraw: draw,
    // gs：[{who, chars, stops}]，stations：每一站 {i 第几拨, k 第几步, n 写在图上的序号, stops 这一站的几个地方, who, name, text}
    start(gs, stations, k = 0, still = false) { groups = gs; list = stations; at = -1; seen = ''; playing = false; if (!list.length) return; box.hidden = false; body.classList.add('walking'); go(Math.min(Math.max(0, k), list.length - 1), true); if (still) { clearTimeout(zoom); if (!out(list[at])) m.go(near(spots(list[at]))); m.settle(); } },
    stop() { rest(); clearTimeout(zoom); at = -1; list = []; playing = false; for (const e of [box, tale, strip, peek]) e.hidden = true; body.classList.remove('walking', 'adrift', 'peeking'); },
    // 自己动了地图：自动播放停下，镜头不再往回拉
    free() { if (at < 0) return; clearTimeout(zoom); pauseQuiet(); },
    aim: () => at >= 0 && aim(),
    // 底下占去多高
    room: () => (strip.hidden ? 0 : strip.offsetHeight + 8) + box.offsetHeight + 12,
    // 说明贴着站点走，走出画面就停在边上；缩略图用虚线连着图上最后一处
    frame(x) { if (at < 0) return; const s = list[at], p = main(s), to2 = p => m.project(p.x, p.mesh ? p.y : Math.max(0, m.ground(p.x, p.z)) + 1, p.z);
      if (p) { const [a, b, z] = to2(p), w = tale.offsetWidth, h = tale.offsetHeight, L = m.sides()[0] + 10, R = p.mesh ? Math.abs(m.project(p.x + p.mesh.scale.x, p.y, p.z)[0] - a) : 18, wide = innerWidth - 10, foot = box.getBoundingClientRect().top - 10, top = small || tall ? 50 : 100, right = a + R + 12 + w < wide, left = a - R - 12 - w > L, X = !tall && right ? a + R + 12 : !tall && left ? a - R - 12 - w : a - w / 2, Y = !tall && (right || left) ? b - h / 2 : b + R * .62 + 26; tale.style.transform = `translate(${Math.round(Math.max(L, Math.min(wide - w, X)))}px,${Math.round(Math.max(top, Math.min(foot - h, Y)))}px)`; tale.style.opacity = z < 1 ? 1 : 0; return; }
      const q = last(), r = strip.querySelector('.cur')?.getBoundingClientRect(); if (!q || !r || strip.hidden) return; const [a, b, z] = to2(q); if (z >= 1) return; const tx = r.left + 40, ty = r.top; x.save(); x.lineCap = 'round'; x.beginPath(); x.moveTo(a, b); x.quadraticCurveTo(a + (tx - a) * .1, ty - Math.abs(ty - b) * .15, tx, ty); x.setLineDash([2, 9]); x.strokeStyle = COLORS[s.i % 4]; x.lineWidth = 3; x.stroke(); x.restore(); } };
}
