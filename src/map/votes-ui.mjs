// 甲版：在卡片里投。卡片列出大家标的每一处，地图上亮出一样的编号；点一处飞过去看，点“同意”投给它，或者另标一处。
import { el, btn, icon, tr, copy } from '../shared/shell.mjs';
import { MAPS, bid } from '../shared/maps.mjs';
import { on as mapOf, km } from './marks-text.mjs';
import { INK, FONT, spotter, ripples, strings } from './votes.mjs';
const FEW = 5;
export function voting({ m, people, all, spot, dark, begin, take, ui, mine, placing, leaf }) {
  const S = spotter(m), waves = ripples(S), sel = () => { const id = placing() || ui.picked()?.id; return id && all.has(id) && !dark(id) && people.of(id)?.c.length ? id : null; }; let hits = [], hot = 0, node = null, open = false;
  const lead = s => s.c.find(c => c.id === s.lead);
  // 平时：只有票最多的那处。够票的立着模型，不够的由文字层写名字，离得远看不清名字时留一个淡淡的小点
  const paint = x => { const id = sel(); hits = []; x.save(); if (!id) { x.globalAlpha = .55; for (const [id, s] of people.all) { const c = lead(s); if (!c || s.stand || dark(id) || mapOf(c.at) !== bid) continue; const p = (spot(id) || m.cur.dist > 1300) && S.on(c.at); if (!p) continue; x.fillStyle = INK.a; x.strokeStyle = INK.halo; x.lineWidth = 1.5; x.beginPath(); x.arc(p[0], p[1], 3, 0, 7); x.fill(); x.stroke(); } }
    else { const s = people.of(id), here = s.c.filter(c => mapOf(c.at) === bid), old = spot(id), hub = old && mapOf(old) === bid ? old : here[0]?.at; if (hub) strings(x, S, hub, here.filter(c => c.at !== hub).slice(0, 12).map(c => c.at));
      for (const c of [...here].reverse()) { const p = S.on(c.at), i = s.c.indexOf(c), r = i ? 10 : 12, on = hot === c.id; if (!p) continue; x.globalAlpha = 1; x.beginPath(); x.arc(p[0], p[1], r + (on ? 3 : 0), 0, 7); x.fillStyle = i && !on ? INK.bg : INK.a; x.fill(); x.lineWidth = 1.5; x.strokeStyle = i ? INK.a : INK.halo; x.stroke(); x.fillStyle = i && !on ? INK.ink : INK.on; x.font = `13px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(i + 1, p[0], p[1] + .5); hits.push([p[0], p[1], c]); } }
    waves.draw(x); x.restore(); };
  const go = c => { if (mapOf(c.at) !== bid) { leaf(mapOf(c.at), 'votes-' + node.id); return; } hot = c.id; const [x, z] = S.xz(c.at); m.go({ x, z, dist: Math.min(m.goal.dist, 420), pol: Math.max(m.goal.pol, .6) }); };
  const vote = (id, at) => { mine.set(id, at); people.vote(id, at); };
  const side = (v, a, b) => tr`${v < 0 ? b : a} ${Math.abs(v).toFixed(1)}°`, where = at => mapOf(at) === 'earth' ? side(at[0], '北纬', '南纬') + tr('，') + side(at[1], '东经', '西经') : tr(MAPS[mapOf(at)][0]);
  // 卡片里的那一块。票数一变就地换掉，不动卡片别的部分
  const make = id => { const s = people.of(id) || { n: 0, keep: 0, c: [] }, me = people.my(id), old = spot(id), stop = people.closed, part = n => s.n ? Math.round(n / s.n * 100) : 0;
    const agree = (on, at, label) => { const b = btn('pick', '', () => on ? take(id) : vote(id, at), on ? icon('check') : '', on ? '已投' : '同意'); b.setAttribute('aria-pressed', on); b.setAttribute('aria-label', label); b.disabled = stop; return b; };
    const row = (c, i) => { const far = old && mapOf(old) === 'earth' && mapOf(c.at) === 'earth' ? tr`离原位置约 ${Math.round(km(old, c.at))} 公里` : '', on = me?.to === c.id, r = el('div', 'poll' + (on ? ' on' : ''), btn('to', '', () => go(c), el('i', '', String(i + 1)), el('span', '', el('b', '', where(c.at)), el('small', '', tr`${c.n} 票` + (far ? ' · ' + far : '')))), agree(on, c.at, tr`同意第 ${i + 1} 处`)); r.style.setProperty('--p', part(c.n) + '%'); return r; };
    const rows = s.c.map(row), rest = rows.splice(FEW), more = rest.length ? el('details', '', el('summary', '', tr`还有 ${rest.length} 处`), ...rest) : ''; if (more) { more.open = open; more.addEventListener('toggle', () => { open = more.open; }); }
    const stay = old && (s.c.length || me) ? (() => { const on = me?.to === 'keep', r = el('div', 'poll' + (on ? ' on' : ''), el('div', 'to', icon('map-pin'), el('span', '', el('b', '', '原来的位置就对'), el('small', '', tr`${s.keep} 票`))), agree(on, 'keep', tr('原来的位置就对'))); r.style.setProperty('--p', part(s.keep) + '%'); return r; })() : '';
    const e = el('section', 'polls', el('h3', '', s.c.length ? '大家标的位置' : old ? '觉得位置不对？' : '正文没写在哪里'), ...rows, more, stay, me && !me.sent ? el('p', 'why', '你这一票还没发出去，连上以后自动补。') : '', stop ? el('p', 'why', '投票暂时停了，已经投的还在。') : btn(s.c.length ? 'ask quiet' : 'ask', '', () => begin(id), icon('map-pin-plus'), s.c.length ? '都不对？另标一处' : '你觉得它在哪？标到地图上')); e.id = 'polls'; return node = { id, e }, e; };
  return { paint, inCard: id => { hot = 0; open = false; return make(id); },
    pick(id, at) { const p = m.byId.get(id) || m.other.get(id); if (p) ui.place(p); else { const e = all.get(id); ui.put({ id, name: e.data.name }, '路线里的一站', e.data.name, el('p', 'body', e.from ? tr`在“${e.from}”。` : e.data.desc || ''), this.inCard(id), el('div', 'row', btn('', '', () => copy(location.origin + location.pathname + '#votes-' + id), icon('link-simple'), '复制链接'))); ui.hash('votes-' + id); } if (at) hot = 0; node?.e.scrollIntoView({ block: 'nearest' }); },
    fresh(id) { if (dark(id)) return; const s = people.of(id), c = s && (sel() === id ? s.c.reduce((a, c) => c.id > (a?.id || 0) ? c : a, null) : lead(s)); if (c) waves.add(id, c.at); },
    redraw(ids) { if (node?.e.isConnected && ids.has(node.id)) { const was = node.e, act = was.contains(document.activeElement) ? [...was.querySelectorAll('button')].indexOf(document.activeElement) : -1; const now = make(node.id); was.replaceWith(now); if (act >= 0) now.querySelectorAll('button')[act]?.focus({ preventScroll: true }); } },
    // 点地图上的编号：飞过去，卡片里那一行亮一下
    tap(a, b, kind) { const R = kind === 'touch' ? 22 : 15, h = hits.map(h => [Math.hypot(h[0] - a, h[1] - b), h[2]]).filter(h => h[0] < R).sort((a, b) => a[0] - b[0])[0]; if (!h || !node) return false; go(h[1]); const i = people.of(node.id)?.c.findIndex(c => c.id === h[1].id), r = node.e.querySelectorAll('.poll')[i]; r?.scrollIntoView({ block: 'nearest' }); return true; } };
}
