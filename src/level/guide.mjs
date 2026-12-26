// 第一次走进关卡时的引导。一次只提一件事，做到了打个勾换下一件，没做也自己过去；不挡操作，也不用点掉。
//   先做到后面那件的，那件就不再提。连着两件没理会，说明不想看，就停。看完一遍记在这台设备上，以后不再出来；想看随时有“操作”。
const SEEN = 'pgr-level-guide-2', LAST = 8, GAP = 1.2; // 每件最多留几秒；打勾后隔几秒换下一件
const TALE = ['tale', 'book-open', '走近浮着的标记，看这里发生过什么'], STEPS = {
  touch: [['look', 'hand-swipe-right', '拖动画面看四周'], ['walk', 'person-simple-walk', '左下摇杆走，推到头是跑', '.stick'], ['jump', 'arrow-fat-line-up', '跳', '.hop'], ['fly', 'bird', '飞', '.soar'], TALE],
  pc: [['walk', 'person-simple-walk', 'WASD 走，按住 Shift 跑'], ['jump', 'arrow-fat-line-up', '空格跳，连按两下飞'], TALE],
};
const seen = () => { try { return !!localStorage.getItem(SEEN); } catch { return false; } }, keep = () => { try { localStorage.setItem(SEEN, 1); } catch {} };
// 电脑上看四周由 roam.mjs 的大提示说，这里从走开始
// show(图标, 文字, 做到了没有)、hide() 画在屏幕上；ui 是关卡层，用来让对应的按键轻轻亮一下
export function guide({ ui, show, hide }) {
  let on = false, way = 'pc', i = 0, t = 0, done = new Set(), skipped = 0, tick = 0, moved = 0, turned = 0, last = null; const spot = v => { ui.querySelector('.point')?.classList.remove('point'); if (v) ui.querySelector(v)?.classList.add('point'); };
  const draw = () => { const s = STEPS[way][i]; show(s[1], s[2], false); spot(s[3]); }, stop = () => { if (!on) return; on = false; spot(); hide(); };
  const next = () => { do i++; while (STEPS[way][i] && done.has(STEPS[way][i][0])); t = tick = 0; if (!STEPS[way][i] || skipped > 1) { keep(); stop(); } else draw(); };
  return {
    get on() { return on; }, stop,
    start(w, skip = []) { way = w; i = t = tick = skipped = moved = turned = 0; last = null; done = new Set(skip); if (seen()) return false; on = true; draw(); return true; },
    swap(w) { if (on && w !== way) { way = w; i = -1; next(); } },
    did(n) { if (!on || done.has(n)) return; done.add(n); const s = STEPS[way][i]; if (s?.[0] === n) { skipped = 0; tick = GAP; spot(); show('check', s[2], true); } },
    // 每帧看一眼转了多少、走了多远
    frame(dt, eye, yaw, pitch) { if (!on) return; if (last) { const go = Math.hypot(eye.x - last[0], eye.z - last[1]); if (go < 3) moved += go; turned += Math.abs(yaw - last[2]) + Math.abs(pitch - last[3]); } last = [eye.x, eye.z, yaw, pitch]; if (turned > .3) this.did('look'); if (moved > 1.5) this.did('walk');
      if (tick) { if ((tick -= dt) <= 0) next(); } else if ((t += dt) > LAST) { skipped++; next(); } },
  };
}
