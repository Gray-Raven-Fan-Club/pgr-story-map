// 鼠标指到哪里，旁边淡淡地写出那是哪国、哪片海和经纬度。只管鼠标，手指点的不显示。数据由 scripts/where.mjs 做出来，鼠标第一次移到地图上才下载。
import { el, tr, en } from '../shared/shell.mjs';
import { grab } from '../shared/net.mjs';
const W = 3600, H = 1800;
const load = async () => { const [d, b] = await Promise.all([grab(BASE + 'data/where.json'), grab(BASE + 'geo/where.bin.gz', 'blob')]), a = new Uint8Array(await new Response(b.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()), g = new Uint16Array(W * H); let i = 0, o = 0; const num = () => { let v = 0, k = 0, c; do { c = a[i++]; v |= (c & 127) << k; k += 7; } while (c > 127); return v; }; while (i < a.length) { const n = num(); g.fill(num(), o, o += n); }
  return (la, lo) => (en ? d.en : d.zh)[g[Math.max(0, Math.min(H - 1, Math.floor((90 - la) * 10))) * W + Math.max(0, Math.min(W - 1, Math.floor((lo + 180) * 10)))]]; };
// on：画地图的那一层。at(x, y)：屏幕上这一点的经纬度，不在地图上就是 null。hush()：这会儿该不该收起来
export function pointer(on, { at, dms, hush }) {
  const box = document.body.appendChild(el('p', '')); box.id = 'point'; box.hidden = true; box.setAttribute('aria-hidden', 'true'); let find = null, want = null, xy = null, ask = 0, was = '';
  const draw = () => { ask = 0; const p = xy && !hush() && at(...xy); box.hidden = !p; if (!p) return; const name = find?.(...p) || '', [la, lo] = p, spot = tr`${dms(la, '北纬', '南纬')}　${dms(lo, '东经', '西经')}`; if (was !== name + spot) { was = name + spot; box.replaceChildren(...name ? [el('b', '', name)] : [], el('span', '', spot)); } const w = box.offsetWidth, h = box.offsetHeight, [x, y] = xy; box.style.transform = `translate(${Math.round(x + 18 + w > innerWidth - 8 ? x - 14 - w : x + 18)}px,${Math.round(y + 20 + h > innerHeight - 8 ? y - 12 - h : y + 20)}px)`; }, later = () => ask ||= requestAnimationFrame(draw);
  on.addEventListener('pointermove', e => { if (e.pointerType !== 'mouse') return; xy = [e.clientX, e.clientY]; want ??= load().then(f => { find = f; later(); }).catch(() => { setTimeout(() => want = null, 30000); }); later(); });
  on.addEventListener('pointerleave', () => { xy = null; later(); }); return { again: () => { if (xy) later(); } };
}
