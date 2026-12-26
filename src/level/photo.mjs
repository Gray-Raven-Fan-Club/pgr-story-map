// 拍照：按键和标记全藏起来，只留底下一条：关掉、远近、快门。走、飞、转视角照常。
//   做法照手游的拍照模式（鸣潮、原神）：先取景，再拍，图直接存下来。
//   苹果手机存图要走系统的“共享”，里面有“存储图像”；别的浏览器直接下载。
import { el, btn, icon, tr } from '../shared/shell.mjs';
import { SHAPE } from './view.mjs';
const IOS = /iPhone|iPod|iPad/.test(navigator.userAgent) || /Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1;
// zoom()：{ v, a, b } 现在几倍、最小、最大；onzoom(v)；told(图标, 字)：画面上冒一下；onset(v)：开了还是关了；name()：图的名字
export function photo({ ui, zoom, onzoom, told, onset, name }) {
  const range = el('input'), shut = btn('dv-shut', '拍一张', () => P.snap(), icon('camera')), bar = el('div', 'dv-photo', btn('dv-close', '退出拍照', () => P.set(false), icon('x')), el('label', '', icon('minus'), range, icon('plus')), shut), flash = el('div', 'dv-flash'); shut.insertAdjacentHTML('afterbegin', SHAPE); range.type = 'range'; range.min = 0; range.max = 1; range.step = .001; range.setAttribute('aria-label', tr('远近')); bar.hidden = true; ui.append(flash, bar);
  range.oninput = () => { const { a, b } = zoom(); onzoom(a * Math.pow(b / a, +range.value)); };
  let on = false, want = false, busy = false; const save = async blob => { const d = new Date(), two = n => String(n).padStart(2, '0'), file = `${name()} ${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}${two(d.getMinutes())}${two(d.getSeconds())}.jpg`.replace(/[\\/:*?"<>|]/g, ' ');
    if (IOS && navigator.canShare) { const f = new File([blob], file, { type: 'image/jpeg' }); if (navigator.canShare({ files: [f] })) try { await navigator.share({ files: [f] }); return; } catch (e) { if (e.name === 'AbortError') return; } }
    const a = el('a'), u = URL.createObjectURL(blob); a.href = u; a.download = file; a.click(); setTimeout(() => URL.revokeObjectURL(u), 60000); told('check', '图存好了'); };
  const P = { get on() { return on; }, get want() { return want; },
    set(v) { if (v === on) return; on = v; want = false; bar.hidden = !v; ui.classList.toggle('dv-shoot', v); document.activeElement?.blur?.(); onset(v); },
    snap() { if (on && !busy) want = true; },
    // 画完这一帧马上取图，晚了画布就空了
    took(canvas) { want = false; busy = true; flash.classList.remove('dv-go'); void flash.offsetWidth; flash.classList.add('dv-go'); canvas.toBlob(async b => { try { if (b) await save(b); else told('x', '没拍成，再试一次'); } finally { busy = false; } }, 'image/jpeg', .93); },
    frame() { if (!on || document.activeElement === range && range.matches(':active')) return; const { v, a, b } = zoom(), t = Math.log(v / a) / Math.log(b / a); if (Math.abs(+range.value - t) > .002) range.value = t; } };
  return P;
}
