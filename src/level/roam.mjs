// 关卡层：镜头落地以后的一切操作都在这里，和地图无关。
//   电脑：点一下锁定鼠标看四周，或者按住拖动；WASD 走，Shift 跑，空格/E 升，Q/C 降，滚轮拉近，往回滚到头再滚一次就回地图。
//   鼠标没锁定时，画面中间有一块“点击鼠标，沉浸式查看”；锁定、按住拖动、走动时让开。触屏没有这块。
//   触屏：左半屏摇杆走，右半屏拖动看，双指张合沿视线前后移动，右下两个按钮升降。
import { Vector3, Quaternion, Euler } from 'three';
import { Body, EYE } from './body.mjs';
import { full, el, icon } from '../shared/shell.mjs';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), WALK = 3.6, RUN = 8.5, FOV = 55, LOOK = 1.553, STICK = 52, WIDE = 72;
const MOVE = { KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] }, RISE = { Space: 1, KeyE: 1, KeyQ: -1, KeyC: -1 };
export function roam({ c, ui, touch, height, exit }) {
  ui.insertAdjacentHTML('beforeend', '<p class="tip"></p><div class="stick" hidden><i></i></div><div class="lift" hidden><button aria-label="上升">升</button><button aria-label="下降">降</button></div>');
  const call = el('div', 'call', icon('cursor-click'), el('b', '', '点击鼠标，沉浸式查看'), el('small', '', 'WASD 走　Shift 跑　空格升　Q 降　滚轮拉近'), el('small', '', 'Esc 回地图')); call.hidden = true; ui.append(call);
  const tip = ui.querySelector('.tip'), stick = ui.querySelector('.stick'), knob = stick.firstChild, lift = ui.querySelector('.lift'), q = new Quaternion(), E = new Euler(0, 0, 0, 'YXZ'), wish = new Vector3(), shove = new Vector3(), way = new Vector3(), spot = new Vector3();
  const R = { on: false, body: null, yaw: 0, pitch: 0, fov: FOV, wide: FOV, q, held: new Set(), lifts: 0, get eye() { return R.body.eye; }, get fingers() { return pads.size; }, get locked() { return document.pointerLockElement === c; } };
  let pads = new Map(), walk = null, pinch = null, push = 0, tipT = 0, tapped = 0, unlocked = -1e9, born = 0, told = false, stuck = 0, hinted = -1e9, wheelT = 0, carry = true, far = false, out = 0;
  const say = (t, s = 6) => { tip.textContent = t; tip.classList.add('on'); clearTimeout(tipT); tipT = setTimeout(() => tip.classList.remove('on'), s * 1000); }, hush = () => { clearTimeout(tipT); tip.classList.remove('on'); };
  const help = s => say(touch() ? '左边按住走，右边拖动看，双指张合前后移动' : `WASD 走，Shift 跑，空格升 Q 降，滚轮拉近，${full.can ? 'F 全屏，' : ''}Esc 松开鼠标，H 再看提示`, s);
  // 按着方向却走不动：说清楚是到边了，还是被挡住了、怎么过去。看半秒里一共挪了多远，贴着墙时原地的细微抖动不算在走
  const nudge = (b, dt, l, rise) => { const want = l > .5 || rise && b.fly; if (!want || b.air || b.eye.distanceTo(spot) > .35) { spot.copy(b.eye); stuck = 0; return; } stuck += dt; if (stuck < .6 || performance.now() - hinted < 6000) return; stuck = 0; hinted = performance.now(); told = true; const up = touch() ? '“升”' : '空格';
    say(b.edge ? '到这一关的边上了' : !b.fly ? `前面走不过去，按住${up}飞过去` : rise > 0 ? '头顶有东西挡着，往后退一点再升' : `前面有东西挡着，按住${up}再高一点，或换个方向`, 4); };
  // 中间那块什么时候在：电脑上、落地了、鼠标没锁定。正在拖着看就收起，走着的时候变淡，别挡路
  const beckon = () => { const v = R.on && !touch() && !R.locked && !!c.requestPointerLock; call.hidden = !v; if (v) { call.classList.toggle('off', [...pads.values()].some(p => p.far > 6)); call.classList.toggle('dim', [...R.held].some(k => MOVE[k] || RISE[k])); } };
  // 松开所有按住的东西。切到后台、失焦、退出时都走这里
  const release = () => { R.held.clear(); pads.clear(); walk = pinch = null; push = 0; R.lifts = 0; stick.hidden = true; for (const b of lift.children) b.classList.remove('on'); }, unlock = () => { if (R.locked) document.exitPointerLock(); };
  const turn = (dx, dy, k = 1) => { const f = 2 * Math.tan(R.fov * Math.PI / 360) / height() * k; R.yaw += dx * f; R.pitch = clamp(R.pitch + dy * f, -LOOK, LOOK); };
  const eat = e => { e.stopImmediatePropagation(); if (e.cancelable) e.preventDefault(); }, on = (t, n, f, o = {}) => t.addEventListener(n, e => { if (R.on) f(e); }, { capture: true, ...o });
  // carry：进来之前就在滚的那一下，不算数。拉到最远以后要停一下再滚，才算想出去，免得一下滚过头就出去了
  on(c, 'wheel', e => { eat(e); const now = performance.now(), fresh = now - wheelT > 250, d = clamp(e.deltaY * (e.deltaMode ? 32 : 1), -240, 240) * .0011; if (now - wheelT > 1500) out = 0; wheelT = now; if (fresh) carry = false; if (carry || now - born < 700) return;
    if (d > 0 && R.wide >= WIDE) { if (far && !fresh) return; far = false; if ((out += d) > .3) { out = 0; exit(); } else say('再往回滚就回地图', 2); return; } out = 0; R.wide = clamp(R.wide * Math.exp(d), 14, WIDE); far = R.wide >= WIDE; }, { passive: false });
  on(c, 'dblclick', eat);
  on(c, 'pointerdown', e => { eat(e); if (R.locked) return; try { c.setPointerCapture(e.pointerId); } catch {} const p = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now(), far: 0, touch: e.pointerType === 'touch' }; pads.set(e.pointerId, p); if (!p.touch) return; lift.hidden = false; hushSoon();
    const all = [...pads].filter(([, a]) => a.touch); if (all.length === 2 && !pinch) { const [[, a], [, b]] = all, half = innerWidth / 2, both = a.x0 > half && b.x0 > half, quick = p.t - Math.min(a.t, b.t) < 160 && a.far + b.far < 12; if (both || quick) { pinch = { ids: all.map(x => x[0]), d: Math.hypot(a.x - b.x, a.y - b.y) }; walk = null; stick.hidden = true; return; } }
    if (!walk && p.x < innerWidth * .5) { walk = { id: e.pointerId, x: 0, y: 0, run: false }; stick.style.left = clamp(p.x, 76, innerWidth) + 'px'; stick.style.top = clamp(p.y, 76, innerHeight - 76) + 'px'; p.x0 = clamp(p.x, 76, innerWidth); p.y0 = clamp(p.y, 76, innerHeight - 76); knob.style.transform = ''; stick.hidden = false; } });
  const hushSoon = () => { if (told) return; told = true; clearTimeout(tipT); tipT = setTimeout(hush, 2500); };
  on(c, 'pointermove', e => { eat(e); if (R.locked) return; const p = pads.get(e.pointerId); if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; p.far += Math.abs(dx) + Math.abs(dy);
    if (pinch?.ids.includes(e.pointerId)) { const [a, b] = pinch.ids.map(i => pads.get(i)), d = Math.max(24, Math.hypot(a.x - b.x, a.y - b.y)); push += Math.log(d / Math.max(24, pinch.d)) * 7; pinch.d = d; return; }
    if (walk?.id === e.pointerId) { let x = p.x - p.x0, y = p.y - p.y0; const l = Math.hypot(x, y), k = l > STICK ? STICK / l : 1; walk.run = l > STICK * 1.7; stick.classList.toggle('run', walk.run); knob.style.transform = `translate(${x * k}px,${y * k}px)`; const a = clamp((l - 6) / (STICK - 6), 0, 1); walk.x = l ? x / l * a : 0; walk.y = l ? -y / l * a : 0; return; }
    turn(dx, dy, p.touch ? 1.5 : 1.15); });
  // 松手的事件照样传给地图：手指可能是在地图上按下的，地图要知道它抬起来了
  const up = e => { const p = pads.get(e.pointerId); pads.delete(e.pointerId); if (walk?.id === e.pointerId) { walk = null; stick.hidden = true; } if (pinch?.ids.includes(e.pointerId)) pinch = null; if (e.type === 'pointerup' && p && !p.touch && e.button === 0 && p.far < 6 && !touch()) lock(); };
  on(c, 'pointerup', up); on(c, 'pointercancel', up); on(c, 'lostpointercapture', up);
  // 刚松开鼠标的一秒左右，浏览器不让再锁
  const lock = () => { const no = () => R.on && !R.locked && say('刚松开鼠标，等一下再点', 2); try { c.requestPointerLock()?.catch?.(no); } catch { no(); } };
  on(document, 'mousemove', e => { if (R.locked) turn(-clamp(e.movementX, -220, 220), -clamp(e.movementY, -220, 220), 1.15); });
  document.addEventListener('pointerlockchange', () => { if (R.locked) { pads.clear(); if (told) hush(); else { told = true; help(5); } } else if (R.on) { unlocked = performance.now(); hush(); } beckon(); });
  addEventListener('keydown', e => { if (!R.on || e.metaKey || e.ctrlKey || e.altKey) return; const k = e.code, own = document.activeElement?.closest?.('#dive button');
    if (k === 'Tab' || /^F\d/.test(k) || own && (k === 'Enter' || k === 'Space')) { e.stopImmediatePropagation(); return; } eat(e); if (e.repeat) return;
    if (k === 'Escape') { if (R.locked) unlock(); else if (performance.now() - unlocked > 250) exit(); } else if (k === 'KeyH') { if (tip.classList.contains('on')) hush(); else help(8); } else if (k === 'KeyF') { if (full.can) full.toggle(); } else R.held.add(k); }, { capture: true });
  addEventListener('keyup', e => { R.held.delete(e.code); if (/^Shift/.test(e.code)) { R.held.delete('ShiftLeft'); R.held.delete('ShiftRight'); } if (R.on) e.stopImmediatePropagation(); }, { capture: true });
  addEventListener('blur', release); addEventListener('pagehide', release); document.addEventListener('visibilitychange', () => { if (document.hidden) release(); });
  [...lift.children].forEach((b, i) => { const set = v => { R.lifts = v ? i ? -1 : 1 : 0; b.classList.toggle('on', v); }; b.onpointerdown = e => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch {} set(true); }; b.onpointerup = b.onpointercancel = b.onlostpointercapture = () => set(false); b.oncontextmenu = e => e.preventDefault(); });
  R.start = (solid, at, yaw, pitch, spec) => { release(); R.on = true; born = wheelT = performance.now(); carry = true; far = false; out = 0; told = false; stuck = 0; hinted = -1e9; R.body = new Body(solid, spec); R.body.put(at.x, at.y, at.z); R.yaw = yaw; R.pitch = pitch; R.fov = R.wide = FOV; lift.hidden = !touch(); document.activeElement?.blur?.(); if (touch()) help(7); beckon(); };
  R.stop = () => { R.on = false; release(); hush(); unlock(); beckon(); lift.hidden = true; };
  R.frame = dt => { beckon(); const b = R.body; let x = 0, y = 0, rise = R.lifts, fast = R.held.has('ShiftLeft') || R.held.has('ShiftRight'); for (const k of R.held) { if (MOVE[k]) { x += MOVE[k][0]; y += MOVE[k][1]; } if (RISE[k]) rise += RISE[k]; } const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } if (walk) { x += walk.x; y += walk.y; fast ||= walk.run; }
    const s = (fast ? RUN : WALK) * (b.fly ? 1.7 : 1), sn = Math.sin(R.yaw), cs = Math.cos(R.yaw); wish.set((x * cs - y * sn) * s, 0, (-x * sn - y * cs) * s); b.fast = fast;
    q.setFromEuler(E.set(R.pitch, R.yaw, 0)); let mv = null; if (Math.abs(push) > 1e-3) { const g = push * (1 - Math.exp(-dt * 10)); push -= g; way.set(0, 0, -1).applyQuaternion(q); if (!b.fly && Math.abs(way.y) < .55) way.setY(0).normalize(); mv = shove.copy(way).multiplyScalar(clamp(g, -.6, .6)); }
    b.step(dt, wish, clamp(rise, -1, 1), mv); if (dt > 0) nudge(b, dt, Math.hypot(wish.x, wish.z), rise); R.fov += (R.wide - R.fov) * (1 - Math.exp(-dt * 12)); };
  return R;
}
export { FOV, EYE };
