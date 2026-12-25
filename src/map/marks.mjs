// 玩家自己标位置：正文没写在哪里的地方，选一个，在地图上点出觉得它该在的位置，它的模型就立到那里。
// 只存在这个浏览器里（localStorage）。要给别人看就复制链接，位置都写在网址里：#at-编号_纬度_经度，几处之间用 ~ 隔开。
import { el, btn, icon, copy, say, small, tall, tr, finds } from '../shared/shell.mjs';
const KEY = 'pgr-map-marks', MOST = 60, fix = v => +v.toFixed(2);

export const write = list => 'at-' + list.map(([id, la, lo]) => `${id}_${fix(la)}_${fix(lo)}`).join('~');
// 网址是别人给的，认不出的编号、不像样的坐标一律丢掉。
export function read(h, known) { const out = new Map(); for (const s of h.replace(/^at-/, '').split('~').slice(0, MOST)) { const q = /^([\w-]+)_(-?\d{1,2}(?:\.\d+)?)_(-?\d{1,3}(?:\.\d+)?)$/.exec(s); if (q && known(q[1]) && Math.abs(q[2]) <= 85 && Math.abs(q[3]) <= 180) out.set(q[1], [fix(+q[2]), fix(+q[3])]); } return [...out].map(([id, [la, lo]]) => [id, la, lo]); }

// all：能标的地点，编号对资料。ui 是地图那边给的几样东西：names 文字层，card 开卡片，closed 关掉现在开着的，hash 改网址，here 拼网址。
export function marking({ m, all, dark, visible, ui }) {
  const mine = new Map(), on = new Map(), known = id => all.has(id); let theirs = null, placing = null, want = 0;
  try { for (const [id, la, lo] of read(localStorage.getItem(KEY) || '', known)) mine.set(id, [la, lo]); } catch { /* 存不了就只管这一次 */ }
  const save = () => { try { mine.size ? localStorage.setItem(KEY, write(rows(mine))) : localStorage.removeItem(KEY); } catch { say('这个浏览器不让存，关掉网页就没了'); } }, rows = of => [...of].map(([id, a]) => [id, ...a]);
  const bar = document.body.appendChild(el('div', 'sheet')); bar.id = 'marking'; bar.hidden = true; bar.setAttribute('role', 'status');
  const tell = (...k) => { bar.replaceChildren(...k); bar.hidden = !k.length; };
  const calm = () => { if (placing) return; if (theirs) tell(el('span', '', '这是别人标的位置'), btn('main', '', keep, '存成我的'), btn('', '', drop, '关掉')); else tell(); };

  // 该立着哪些：别人的盖过自己的。已经立对的不动，挪了位置的重新立。
  const sync = () => { const need = new Map(mine); if (theirs) for (const [id, a] of theirs) need.set(id, a);
    for (const [id, p] of on) { const a = need.get(id); if (a && a[0] === p.lat && a[1] === p.lon && p.their === !!theirs?.has(id) && !dark(p)) continue; ui.names.remove(p); m.remove(p); on.delete(id); }
    for (const [id, [lat, lon]] of need) { const src = all.get(id); if (on.has(id) || dark(src)) continue; const their = !!theirs?.has(id), p = { ...src, id, lat, lon, r: Math.min(16, src.r || 16), views: null, view: null, on: 'earth', sure: 'guess', guess: true, their, tag: their ? '（别人标的）' : '（你标的）', show: visible() };
      for (const k of ['mesh', 'base', 'far', 'near', 'x', 'z', 'dx', 'dz', 'alt', 'up']) delete p[k]; on.set(id, p); m.add(p).catch(() => { if (on.get(id) !== p) return; on.delete(id); ui.names.remove(p); say('模型没下来，刷新一下再试'); }); ui.names.add(p); } };

  const begin = id => { const src = all.get(id); if (!src || dark(src)) return; ui.closed(); placing = id; document.body.classList.add('placing'); tell(el('span', '', tr`在地图上点一下“${src.name}”该在的位置`), btn('', '', cancel, '不标了')); };
  const cancel = () => { placing = null; document.body.classList.remove('placing'); calm(); };
  // 点到地图上：正在标就落在这里，返回 true，地图那边就不再当成普通的点。
  const tap = (x, y) => { if (!placing) return false; const g = m.pick(x, y), [la, lo] = g ? m.back(...g) : [99, 0]; if (!(Math.abs(la) <= 85 && Math.abs(lo) <= 180)) { say('点在地图里面才行'); return true; }
    const id = placing; if (theirs?.delete(id) && !theirs.size) theirs = null; mine.set(id, [fix(la), fix(lo)]); save(); cancel(); sync(); card(id, false); ui.reveal(on.get(id)); return true; };
  const take = id => { mine.delete(id); save(); ui.closed(); sync(); say('撤掉了'); };
  const keep = () => { for (const [id, a] of theirs) mine.set(id, a); theirs = null; save(); calm(); ui.closed(); sync(); say('存好了，只在这个浏览器里'); };
  const drop = () => { theirs = null; calm(); ui.closed(); sync(); };

  const deg = (v, a, b) => tr`${v >= 0 ? a : b} ${Math.abs(v).toFixed(1)}°`, link = list => ui.here(write(list));
  const card = (id, fly = true) => { const p = on.get(id); if (!p) return; const t = [[id, p.lat, p.lon]];
    ui.card(p, fly, [el('p', 'body', p.desc), el('p', 'sure', p.their ? '别人标的位置' : '你标的位置'), el('p', 'why', tr`${deg(p.lat, '北纬', '南纬')}，${deg(p.lon, '东经', '西经')}。正文没写在哪里，这是玩家的猜测。`), p.their ? '' : el('div', 'views', btn('', '', () => begin(id), '换个位置'), btn('', '', () => take(id), '撤掉'))], () => copy(link(t), '链接已复制，发给别人就能看到你标的位置'), write(t)); };

  // 网址里带着标注：和自己标的一模一样就当是自己的，不然先只给看。
  const shared = h => { const list = read(h, known).filter(([id]) => !dark(all.get(id))); if (!list.length) { say('这个链接里没有能看的标注'); return false; } const same = ([id, la, lo]) => { const a = mine.get(id); return a && a[0] === la && a[1] === lo; }; theirs = list.every(same) ? null : new Map(list.map(([id, ...a]) => [id, a])); cancel(); sync();
    if (list.length === 1) card(list[0][0]); else { const at = list.map(([id]) => on.get(id)).filter(p => p?.x != null), mid = k => (Math.min(...at.map(p => p[k])) + Math.max(...at.map(p => p[k]))) / 2, wide = Math.max(...['x', 'z'].map(k => Math.max(...at.map(p => p[k])) - Math.min(...at.map(p => p[k])))); /* 一屏装得下就全装下，装不下先看第一处 */ const far = wide * 1.35 / (.69 * Math.min(1.5, m.vw.w / m.vw.h)), fits = far < 2700; m.go({ x: fits ? mid('x') : at[0].x, z: fits ? mid('z') : at[0].z, dist: fits ? Math.max(420, far) : m.HOME.dist }); } return true; };

  // 左边“标注”面板的内容
  const panel = () => { const q = el('input', 'field'), out = el('div', 'evs'); q.type = 'search'; q.placeholder = tr('找一个地方'); q.setAttribute('aria-label', q.placeholder); q.autocomplete = 'off';
    const row = (id, p) => btn('hit', '', () => mine.has(id) && on.has(id) ? card(id) : begin(id), icon(mine.has(id) ? 'map-pin' : 'map-pin-plus'), el('span', '', el('b', '', p.name), el('small', '', p.desc || ''))), part = (t, a) => a.length ? [el('section', '', el('h3', '', t), ...a)] : [];
    const fill = () => { const v = q.value.trim().toLowerCase(), ps = [...all].filter(([, p]) => !dark(p) && (!v || finds(p.name, v))), got = ps.filter(([id]) => mine.has(id)); out.replaceChildren(...part('你标过的', [...got.map(a => row(...a)), ...got.length && !v ? [el('div', 'views send', btn('', '', () => copy(link(rows(mine)), '链接已复制，发给别人就能看到你标的位置'), icon('link-simple'), '复制我标的全部'))] : []]), ...part('还没标的', ps.filter(([id]) => !mine.has(id)).map(a => row(...a)))); if (!out.children.length) out.append(el('p', 'none', '没找到。换个短一点的词试试。')); };
    q.oninput = fill; fill(); return [q, out]; };

  return { begin, cancel, tap, card, shared, panel, sync, has: id => mine.has(id), can: id => all.has(id) && !dark(all.get(id)), get placing() { return placing; }, get list() { return [...on.values()]; }, redraw() { for (const p of on.values()) { p.show = visible(); for (const o of [p.mesh, p.base]) if (o) o.visible = p.show; } sync(); }, drop };
}
