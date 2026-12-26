// 鼠标指到哪里，旁边淡淡地写出那是哪国、哪片海和经纬度；手指点一下，就在点的那里写，留一个小圈。数据由 scripts/where.mjs 做出来，第一次用到才下载。
import { el, tr, en } from '../shared/shell.mjs';
import { grab } from '../shared/net.mjs';
const W = 3600, H = 1800;
const load = async () => { const [d, b] = await Promise.all([grab(BASE + 'data/where.json'), grab(BASE + 'geo/where.bin.gz', 'blob')]), a = new Uint8Array(await new Response(b.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()), g = new Uint16Array(W * H); let i = 0, o = 0; const num = () => { let v = 0, k = 0, c; do { c = a[i++]; v |= (c & 127) << k; k += 7; } while (c > 127); return v; }; while (i < a.length) { const n = num(); g.fill(num(), o, o += n); }
  return (la, lo) => (en ? d.en : d.zh)[g[Math.max(0, Math.min(H - 1, Math.floor((90 - la) * 10))) * W + Math.max(0, Math.min(W - 1, Math.floor((lo + 180) * 10)))]]; };
// on：画地图的那一层。at(x, y)：屏幕上这一点落在地图的哪里 [横, 纵]，不在地图上就是 null。where(横, 纵)：{ geo 经纬度, name 名字, spot 位置 }，地面那张图给 geo，别的图给 name。
// to(横, 纵)：画到屏幕哪里。hush()：这会儿该不该收起来，busy()：正在拖
export function pointer(on, { at, where, to, hush, busy }) {
  const box = document.body.appendChild(el('p', '')), ring = document.body.appendChild(el('i', '')); box.id = 'point'; ring.id = 'point-at'; box.hidden = ring.hidden = true; box.setAttribute('aria-hidden', 'true'); let find = null, want = null, told = null, xy = null, pin = null, was = '';
  const need = () => { want ??= load().then(f => { find = f; told?.(); }).catch(() => { setTimeout(() => want = null, 30000); }); };
  const draw = () => { const off = hush(), g = pin && !off ? pin.g : xy && !off && !busy() && at(...xy), p = g && (pin ? to(...g) : xy); box.hidden = !p; ring.hidden = !p || !pin; if (!p) return; box.classList.toggle('pin', !!pin); const { geo, name = geo && find?.(...geo) || '', spot } = where(...g), tip = pin?.tip || ''; if (was !== name + spot + tip) { was = name + spot + tip; box.replaceChildren(...name ? [el('b', '', name)] : [], el('span', '', spot), ...tip ? [el('em', '', tip)] : []); }
    const w = box.offsetWidth, h = box.offsetHeight, [x, y] = p; if (pin) ring.style.transform = `translate(${x}px,${y}px)`; box.style.transform = `translate(${Math.round(x + 18 + w > innerWidth - 8 ? x - 14 - w : x + 18)}px,${Math.round(y + 20 + h > innerHeight - 8 ? y - 12 - h : y + (pin ? -h / 2 : 20))}px)`; };
  on.addEventListener('pointermove', e => { if (e.pointerType !== 'mouse') return; if (!pin?.tip) pin = null; xy = [e.clientX, e.clientY]; if (at(...xy)) need(); });
  on.addEventListener('pointerleave', () => { xy = null; }); let when = 0; on.addEventListener('pointerup', e => { when = e.timeStamp; }, true); /* 按手指真正抬起的时刻算两下隔了多久，画面卡住时也准 */
  return { draw,
    // 这一处叫什么；名单还没下来先给空的，下来了叫一声 then
    name(la, lo, then) { if (!find) { told = then; need(); } return find?.(la, lo) || ''; },
    // 手指点一下：写出那里是哪。不在地图上就收起来。tap 是平时点的，点回同一处就收
    show(x, y, tip = '') { const g = at(x, y); xy = null; pin = g && { g, tip }; if (g) need(); return !!g; }, hide() { pin = null; }, tap(x, y) { const p = pin && to(...pin.g); if (p && Math.hypot(p[0] - x, p[1] - y) < 26) pin = null; else this.show(x, y); },
    // 标地点时手指要点两下：第一下看清是哪里，点回同一处才算数。返回 true 就是第二下；点得太快不算，免得手抖
    sure(x, y) { const p = pin?.tip && to(...pin.g), t = when; if (p && Math.hypot(p[0] - x, p[1] - y) < 26) { if (t - pin.t < 350) return false; pin = null; return true; } if (this.show(x, y, '再点一下就标在这里')) pin.t = t; return false; }, get when() { return when; }, get asking() { return !!pin?.tip; } };
}
