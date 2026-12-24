// 沿着路线一站一站走：镜头跟着，底下只写这一站。样子有三版，网址里 ?route=a|b|c 切换，挑定以后只留一版。
//   a 底部小条：图上没有的站，地图变淡，站点画面排成一串
//   b 站牌：站名竖着排在边上，说明贴着站点；图上没有的站，地图照常，画面浮在旁边
//   c 字幕：只有底下几行字；图上没有的站，画面铺满
// 手指或鼠标一动地图就不再跟，按“跟着走”接着来。
import { el, btn, icon, face, small, tall } from '../shared/shell.mjs';
import { COLORS } from './trail.mjs';
const pick = new URLSearchParams(location.search).get('route'); try { if (/^[abc]$/.test(pick)) sessionStorage.setItem('pgr-map-route', pick); } catch { /* 只管这一次 */ }
export const kind = (() => { if (/^[abc]$/.test(pick)) return pick; try { return sessionStorage.getItem('pgr-map-route') || 'a'; } catch { return 'a'; } })();

// ui：faces 头像，about(s) 这一站不在图上时怎么说、能做什么，text() 看全文，next() 下一章，stop() 不看了，moved() 重新算画面让出多少
export function walk({ m, line, ui, calm }) {
  const body = document.body.classList, box = document.body.appendChild(el('section', 'sheet walk-' + kind)), isle = document.body.appendChild(el('div', 'isle-' + kind)); box.id = 'walk'; isle.id = 'isle'; box.hidden = isle.hidden = true; box.setAttribute('aria-label', '沿路线走');
  let list = [], groups = [], at = -1, playing = false, follow = true, timer = 0, zoom = 0;
  const who = el('div', 'who'), now = el('div', 'now'), ctl = el('div', 'ctl'), side = el('div', 'side'), list0 = el('ol', 'stations'); now.setAttribute('aria-live', 'polite'); box.append(who, list0, now, ctl, side);
  const on = s => line.placed(s.stop.id), rest = () => { clearTimeout(timer); timer = 0; };
  const wait = s => 2600 + Math.min(4200, s.text.length * 75) + (on(s) ? 900 : 0);
  const again = () => { rest(); if (playing && follow) timer = setTimeout(() => { if (document.hidden) again(); else if (at < list.length - 1) go(at + 1); else { playing = false; draw(); } }, wait(list[at])); };
  const same = i => list.map((s, j) => [s, j]).filter(([s]) => s.i === i);

  // 镜头：图上有的就飞到跟前，离得远先抬高看着两头，再落下去；图上没有的停在上一处，抬高一点
  const aim = () => { clearTimeout(zoom); const s = list[at], p = on(s); if (!p) { const last = list.slice(0, at).reverse().find(q => q.i === s.i && on(q)), q = last && on(last); m.go(q ? { x: q.x, z: q.z, dist: 900, pol: .75, az: 0 } : { ...m.HOME, az: 0 }, 2); return; }
    const near = { x: p.x, z: p.z, dist: p.lm ? Math.max(130, (p.r || 13) * 7) : /region|sea/.test(p.kind) ? 520 : 230, pol: .92, az: 0 }, leg = Math.hypot(p.x - m.cur.x, p.z - m.cur.z); if (leg > 420 && !calm) { m.go({ x: (p.x + m.cur.x) / 2, z: (p.z + m.cur.z) / 2, dist: Math.min(1900, Math.max(600, leg * 1.15)), pol: .6, az: 0 }, 2.6); zoom = setTimeout(() => m.go(near, 2.6), 1000); } else m.go(near, 2.6); };

  const say = s => [el('p', 'at', el('b', '', s.name), el('span', '', s.who)), el('p', 'text', s.text)];
  const shot = s => { const src = ui.shot(s.stop.id); if (!src) return el('div', 'shot none', icon('question')); const i = el('img', 'shot'); i.src = src; i.alt = ''; return i; };
  const note = ab => el('p', 'note', ab.text, ab.run ? btn('', '', ab.run, icon(ab.icon), ab.label) : ''), draw = () => { const s = list[at]; if (!s) return; const c = COLORS[s.i % 4], out = !on(s), ab = ui.about(s.stop, out), end = at === list.length - 1; for (const e of [box, isle]) e.style.setProperty('--c', c);
    who.replaceChildren(...groups.length > 1 ? groups.map((g, i) => { const n = g.chars?.find(n => ui.faces[n]) || g.who, b = btn('', '看' + g.who + '走的路', () => go(list.findIndex(q => q.i === i)), face(n, ui.faces[n])); b.style.setProperty('--c', COLORS[i % 4]); b.setAttribute('aria-pressed', i === s.i); return b; }) : []);
    const mine = same(s.i); list0.replaceChildren(...mine.map(([q, j]) => { const li = el('li', on(q) ? '' : 'out', btn('', '', () => go(j), el('i', ''), el('span', '', q.name))); if (j === at) li.firstChild.setAttribute('aria-current', 'step'); return li; }));
    now.replaceChildren(...say(s), ab ? note(ab) : '');
    const prev = btn('', '上一站', () => go(at - 1), icon('caret-left')), nxt = btn('', '下一站', () => go(at + 1), icon('caret-right')); prev.disabled = at < 1; nxt.disabled = end;
    const main = !follow ? btn('play held', '跟着走', resume, icon('navigation-arrow'), el('span', '', '跟着走')) : playing ? btn('play', '停一下', hold, icon('pause')) : end ? btn('play', '从头再走', () => { playing = true; go(0); }, icon('arrow-counter-clockwise')) : btn('play', '接着走', resume, icon('play')); ctl.replaceChildren(prev, main, nxt);
    side.replaceChildren(btn('', '看全文', () => { hold(); ui.text(); }, icon('list-dashes')), end && ui.next() ? btn('', '下一章', ui.next(), icon('caret-double-right')) : '', btn('', '不看路线了', ui.stop, icon('x')));
    isle.hidden = !out || kind === 'a' && !mine.length; body.toggle('adrift', out); if (out) { if (kind === 'a') isle.replaceChildren(el('div', 'belt', mine.map(([q, j]) => { const b = btn('', '', () => go(j), on(q) ? el('div', 'shot none', icon('map-pin')) : shot(q), el('span', '', q.name)); if (j === at) b.setAttribute('aria-current', 'step'); return b; }))); else isle.replaceChildren(ui.shot(s.stop.id) || kind === 'c' ? shot(s) : '', kind === 'b' ? el('div', 'cap', el('b', '', s.name), el('p', '', s.text), ab ? note(ab) : '') : ui.shot(s.stop.id) ? '' : el('p', 'big', s.name)); if (kind === 'a') slide(); } document.body.style.setProperty('--bar', box.offsetHeight + 'px'); };
  const slide = () => { const belt = isle.firstChild, cur = belt?.querySelector('[aria-current]'); if (cur) belt.style.transform = `translateX(${isle.clientWidth / 2 - cur.offsetLeft - cur.offsetWidth / 2}px)`; };
  addEventListener('resize', () => { if (!isle.hidden) slide(); });
  // 站点画面排成一串时，左右划就是换站；划过以后那一下不算点
  let sx = null; isle.addEventListener('pointerdown', e => { sx = e.clientX; }); isle.addEventListener('click', e => { if (sx !== null && Math.abs(e.clientX - sx) > 24) { e.stopPropagation(); go(at + (e.clientX < sx ? 1 : -1)); } sx = null; }, true); addEventListener('pointerup', e => { if (sx === null || isle.contains(e.target) && e.pointerType === 'mouse') return; const d = e.clientX - sx; if (Math.abs(d) > 24) { sx = null; go(at + (d < 0 ? 1 : -1)); } });

  const go = (k, still) => { if (!list[k]) return; const from = list[at]; at = k; follow = true; const s = list[k]; line.step(s.i, s.k, still || !from || from.i !== s.i || from.k > s.k); draw(); ui.moved(); aim(); again(); };
  const hold = () => { playing = false; rest(); draw(); };
  const resume = () => { playing = !calm; if (!follow || at === list.length - 1) { follow = true; draw(); aim(); again(); } else go(at + 1); };
  const api = { get on() { return at >= 0; }, get playing() { return playing; }, get follow() { return follow; }, get now() { return list[at]; }, get kind() { return kind; }, go, resume, hold,
    // gs：[{who, chars, stops}]，stations：每一站 {i 第几拨, k 第几步, stop, who, name, text}
    start(gs, stations, still) { groups = gs; list = stations; at = -1; if (!list.length) return; playing = !still && !calm; box.hidden = false; body.add('walking', 'walk-' + kind); go(0, true); if (still) m.settle(); },
    stop() { rest(); clearTimeout(zoom); at = -1; list = []; playing = false; box.hidden = isle.hidden = true; body.remove('walking', 'walk-' + kind, 'adrift', 'texted'); },
    // 自己动了地图：停下来，不再拉着走
    free() { if (at < 0 || !follow) return; follow = playing = false; rest(); clearTimeout(zoom); draw(); },
    aim: () => at >= 0 && follow && aim(),
    // 左、上、下各占去多少
    room() { const r = box.getBoundingClientRect(); return tall ? { left: 0, right: 0, foot: r.height + 10 } : { left: kind === 'b' ? r.width : 0, right: kind === 'b' && !isle.hidden ? isle.offsetWidth + 14 : 0, foot: kind === 'b' ? 0 : r.height + 10 }; },
    // b 版：说明贴着站点走
    frame(x) { if (at < 0 || kind !== 'b') return; const s = list[at], p = on(s); if (p) { const y = Math.max(0, m.ground(p.x, p.z)) + 1, [a, b, z] = m.project(p.x, p.mesh ? p.y : y, p.z), w = now.offsetWidth, h = now.offsetHeight, L = tall ? 10 : box.getBoundingClientRect().right + 12, R = p.mesh ? Math.abs(m.project(p.x + p.mesh.scale.x, p.y, p.z)[0] - a) : 20, side = a + R + 12 + w < innerWidth - 10, X = tall ? Math.max(10, Math.min(innerWidth - w - 10, a - w / 2)) : side ? a + R + 12 : Math.max(L, a - R - 12 - w), end = tall ? box.getBoundingClientRect().top : innerHeight, Y = Math.max(tall ? 74 : 12, Math.min(end - h - 12, tall ? b + R * .75 + 14 : b - h / 2)); now.style.transform = `translate(${Math.round(X)}px,${Math.round(Y)}px)`; now.style.opacity = z < 1 ? 1 : 0; return; }
      now.style.opacity = 0; const last = list.slice(0, at).reverse().find(q => q.i === s.i && on(q)), q = last && on(last); if (!q || isle.hidden) return; const [a, b] = m.project(q.x, q.mesh ? q.y : Math.max(0, m.ground(q.x, q.z)) + 1, q.z), r = isle.getBoundingClientRect(); x.save(); x.strokeStyle = COLORS[s.i % 4]; x.lineWidth = 2.2; x.setLineDash([3, 8]); x.lineCap = 'round'; x.beginPath(); x.moveTo(a, b); x.quadraticCurveTo((a + r.left) / 2, Math.min(b, r.top + r.height / 2) - 40, r.left, r.top + r.height / 2); x.stroke(); x.restore(); } };
  return api;
}

// 样片用的切换条，挑定以后去掉
{ const u = k => { const v = new URL(location); v.searchParams.set('route', k); return v; }, s = document.body.appendChild(el('div', '', '只用来比较')); s.id = 'styles'; for (const [k, n] of [['a', '甲'], ['b', '乙'], ['c', '丙']]) { const a = el('a', '', n); a.href = u(k); a.onclick = e => { e.preventDefault(); location.href = u(k); }; if (k === kind) a.setAttribute('aria-current', 'true'); s.append(a); } }
