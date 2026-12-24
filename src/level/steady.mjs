// 锁着鼠标转视角时，浏览器偶尔报来一个凭空的大位移（多见于 Windows 上的 Chrome、Edge），视角会一下甩到别处。
// 比刚才快出好几倍的那一下先扣着：下一下还是同一个方向、差不多快，就是真的在甩鼠标，两下一起转；不是就丢掉。
// 按速度比，不按大小比：画面慢了，几下并成一下报来，不会当成乱跳。
const LEAST = 50, TIMES = 4, SPAN = 120, WAIT = 80;
export function steady(turn) {
  let past = [], held = null;
  const take = e => { past.push(e); turn(e.x, e.y); };
  return {
    move(x, y, t) {
      const d = Math.hypot(x, y); if (!d) return; past = past.filter(e => t - e.t < SPAN); const last = held || past.at(-1), e = { x, y, t, v: d / Math.min(50, Math.max(4, last ? t - last.t : 16)) };
      if (held) { const h = held; held = null; if (t - h.t < WAIT && x * h.x + y * h.y > .7 * d * Math.hypot(h.x, h.y) && e.v > h.v * .3) { take(h); take(e); return; } }
      if (d > LEAST && e.v > TIMES * Math.max(.3, ...past.map(e => e.v))) held = e; else take(e);
    },
    clear() { past = []; held = null; },
  };
}
