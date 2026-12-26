// 剧情点：场景里浮着的几个标记，走近就在旁边展开一张小卡，写这里发生过什么。走开就收，不用点。
//   内容由地图给（map.mjs 的 tales）：只有读到了的章节，和地图卡片同一份资料。立在哪里见 spots.mjs。
//   只用网页元素叠在画面上，不进三维场景，所以不影响画面，对手机也轻。
import { Vector3, Quaternion } from 'three';
import { el, icon, pic, read, tr } from '../shared/shell.mjs';
import { SHAPE } from './view.mjs';
import { spots } from './spots.mjs';
const NEAR = 2.6, AWAY = 4.2, NAME = 18, UP = 1.35, READ = 'pgr-level-tales', OFF = 'pgr-level-tales-off'; // 多近展开；多远收起；多近才写标题；离地多高
const load = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* 存不了就只算这一次 */ } };
export function story({ ui, onopen }) {
  const layer = el('div', 'dv-marks'), card = el('aside', 'dv-tale'), done = new Set(load(READ) || []), p = new Vector3(), d = new Vector3(), q = new Quaternion(); card.setAttribute('role', 'status'); card.hidden = layer.hidden = true; ui.prepend(layer); ui.append(card);
  let items = [], find = null, marks = [], now = null, turn = 0, off = !!load(OFF);
  const fill = m => { const t = m.t, link = t.node ? read('dv-read', t.node, el('span', '', '去读这一章的剧情'), el('kbd', '', 'R')) : ''; card.replaceChildren(el('small', '', t.eye), el('b', '', t.title), ...t.text ? [el('p', '', t.text)] : [], ...(t.lines || []).map(([who, say]) => el('p', '', el('i', '', who), say)), t.cast?.length ? el('div', 'dv-cast', t.cast.map(c => { const f = el('span', '', pic(c.face)); f.title = tr(c.name); return f; })) : '', el('footer', '', link, el('em', '', `${marks.filter(x => done.has(x.t.id)).length} / ${marks.length}`))); };
  const open = m => { if (now === m) return; now?.e.classList.remove('dv-now'); now = m; if (m) { m.e.classList.add('dv-now', 'dv-done'); if (!done.has(m.t.id)) { done.add(m.t.id); save(READ, [...done]); } fill(m); onopen(); } card.hidden = !m; };
  const plant = () => { marks = find.list.slice(0, items.length).map((at, i) => { const t = items[i], e = el('div', 'dv-mark' + (done.has(t.id) ? ' dv-done' : ''), icon('book-open'), el('span', '', t.title)); e.insertAdjacentHTML('afterbegin', SHAPE); e.hidden = true; layer.append(e); return { t, e, at: new Vector3(at.x, at.y + UP, at.z), seen: false }; }); };
  const S = { get marks() { return marks; }, get now() { return now?.t || null; }, get ready() { return !!find?.done; }, get off() { return off; },
    toggle() { off = !off; save(OFF, off); if (off) open(null); layer.hidden = off || !items.length; },
    // body 只用来找地方，和走路的那一个不是同一个
    start(list, body, yaw) { S.stop(); items = list; if (!list.length) return; find = spots(body, yaw, list.length); layer.hidden = off; },
    stop() { open(null); for (const m of marks) m.e.remove(); marks = []; items = []; find = null; layer.hidden = true; },
    read() { card.querySelector('a.dv-read')?.click(); },
    frame(eye, quat, fov, w, h, solid) { if (!find || off) return; if (!find.done) { if (find.run()) plant(); return; } if (!marks.length) return; q.copy(quat).invert(); const f = h / 2 / Math.tan(fov * Math.PI / 360); let near = null, nd = NEAR;
      // 每帧只查一个标记有没有被挡住
      const c = marks[turn++ % marks.length]; d.copy(c.at).sub(eye); const l = d.length(); c.seen = l < .5 || !solid.hit(eye, d.divideScalar(l), l - .3);
      for (const m of marks) { const flat = Math.hypot(m.at.x - eye.x, m.at.z - eye.z), high = Math.abs(m.at.y - eye.y); if (flat < nd && high < 2.5) { near = m; nd = flat; } p.copy(m.at).sub(eye).applyQuaternion(q); const z = -p.z, x = w / 2 + p.x / z * f, y = h / 2 - p.y / z * f, show = z > .3 && x > -60 && x < w + 60 && y > -60 && y < h + 60; if (m.e.hidden === show) m.e.hidden = !show; if (!show) continue; const r = p.length(); m.e.classList.toggle('dv-dim', !m.seen); m.e.classList.toggle('dv-name', m.seen && r < NAME && m !== now); const k = Math.max(.5, Math.min(1, 10 / r)); m.e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) scale(${k.toFixed(3)})`; m.e.style.setProperty('--k', (1 / k).toFixed(3)); }
      if (near) open(near); else if (now && (Math.hypot(now.at.x - eye.x, now.at.z - eye.z) > AWAY || Math.abs(now.at.y - eye.y) > 4)) open(null); } };
  return S;
}
