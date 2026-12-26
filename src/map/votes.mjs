// 大家一起标位置、投票时地图上画的东西：平时只有票最多的那一处，选中一个地点才亮出别人标的各处，编上号、用细虚线连着。怎么投写在下面的 ui 里。
import { el, btn, icon, say, look, small, tall, tr, input } from '../shared/shell.mjs';
import { MAPS, bid } from '../shared/maps.mjs';
import { on as mapOf, km, near } from './marks-text.mjs';
export const INK = { night: { a: '#ffd83a', on: '#10142a', bg: 'rgba(9,13,30,.86)', ink: '#ffeaa0', halo: 'rgba(5,9,22,.8)' }, sand: { a: '#36c5c0', on: '#06201f', bg: 'rgba(14,24,27,.88)', ink: '#f4f8f8', halo: 'rgba(9,24,26,.75)' }, paper: { a: '#0a0b0d', on: '#fff', bg: 'rgba(255,255,255,.95)', ink: '#0a0b0d', halo: 'rgba(255,255,255,.95)' } }[look];
export const FONT = '"PGR Mid","PingFang SC","Microsoft YaHei","Noto Sans SC",sans-serif', calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
// 这一张图上的一处在屏幕哪里
export const spotter = m => { const xz = at => bid === 'earth' ? m.at(at[0], at[1]) : [at[0], at[1]], high = (x, z) => m.board ? 1.5 : Math.max(0, m.ground(x, z)) * m.U.uRise.value + 1.5; return { xz, on(at) { if (mapOf(at) !== bid) return null; const [x, z] = xz(at), [a, b, d] = m.project(x, high(x, z), z); return d < 1 ? [a, b] : null; },
  // 从一处到另一处，贴着地面走
  line(from, to) { const [x0, z0] = xz(from), [x1, z1] = xz(to), n = Math.min(40, Math.max(2, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 25))), out = []; for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, z = z0 + (z1 - z0) * i / n, [a, b, d] = m.project(x, high(x, z), z); if (d >= 1) return []; out.push([a, b]); } return out; } }; };
// 刚推来的那一处，圆圈散开一次，看得出是有人刚标的
export const ripples = S => { const now = new Map(); return { add(id, at) { if (!calm) now.set(id, { at, t: performance.now() }); }, draw(x) { for (const [id, r] of now) { const k = (performance.now() - r.t) / 1400, p = S.on(r.at); if (k >= 1) { now.delete(id); continue; } if (!p) continue; x.globalAlpha = (1 - k) * .7; x.strokeStyle = INK.a; x.lineWidth = 2; x.beginPath(); x.ellipse(p[0], p[1], 5 + 26 * k, (5 + 26 * k) * .72, 0, 0, 7); x.stroke(); } x.globalAlpha = 1; } }; };
// 细虚线：从原来的位置，没有就从票最多的那处，连到其余各处
export const strings = (x, S, hub, ats) => { x.save(); x.setLineDash([2, 5]); x.lineCap = 'round'; for (const at of ats) { const ps = S.line(hub, at); if (!ps.length) continue; x.beginPath(); ps.forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](...p)); x.globalAlpha = .5; x.strokeStyle = INK.halo; x.lineWidth = 4; x.stroke(); x.globalAlpha = .75; x.strokeStyle = INK.a; x.lineWidth = 1.4; x.stroke(); } x.restore(); };
