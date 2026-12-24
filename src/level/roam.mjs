// 关卡层：镜头落地以后的一切操作都在这里，和地图无关。
//   每个键做什么写在 shared/keys.mjs；“操作说明”面板也从那里来。
//   电脑：点一下锁定鼠标看四周，或者按住拖动；滚轮和 C 放大缩小，只改镜头，不会退出关卡。
//   鼠标没锁定时，画面中间有一块“点击鼠标，沉浸式查看”；锁定、按住拖动、走动时让开。触屏没有这块。
//   触屏：左半屏摇杆走，右半屏拖动看，双指张合放大缩小，右下两个按钮升降。
import { Vector3, Quaternion, Euler } from 'three';
import { Body, EYE } from './body.mjs';
import { full, el, btn, icon, keyList } from '../shared/shell.mjs';
import { WALK as MOVE, LEVEL, ACT, NOTE } from '../shared/keys.mjs';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), WALK = 3.6, RUN = 8.5, FOV = 55, LOOK = 1.553, STICK = 52, NEAR = 5, GLASS = 2.6, REST = 3500, T0 = Math.tan(FOV * Math.PI / 360); // NEAR：最多放大几倍；GLASS：按住 C 再放大几倍；REST：几毫秒没动，角落的按钮变淡
export function roam({ c, ui, touch, height, exit }) {
  ui.insertAdjacentHTML('beforeend', '<p class="tip"></p><div class="stick" hidden><i></i></div><div class="lift" hidden><button aria-label="上升">升</button><button aria-label="下降">降</button></div>');
  const call = el('div', 'call', icon('cursor-click'), el('b', '', '点击鼠标，沉浸式查看'), el('small', '', 'WASD 走，H 看全部操作，Esc 回地图')); call.hidden = true; ui.append(call);
  const info = btn('info', '操作说明', () => sheet(!open), icon('info'), '操作'), keys = el('div', 'keys sheet', el('h2', '', '操作说明'), btn('x', '关掉操作说明', () => sheet(false), icon('x')), el('div', 'list')); keys.hidden = true; keys.setAttribute('role', 'dialog'); keys.setAttribute('aria-label', '操作说明'); info.setAttribute('aria-expanded', 'false'); ui.append(keys); ui.querySelector('.corner').prepend(info);
  const tip = ui.querySelector('.tip'), stick = ui.querySelector('.stick'), knob = stick.firstChild, lift = ui.querySelector('.lift'), q = new Quaternion(), E = new Euler(0, 0, 0, 'YXZ'), wish = new Vector3(), spot = new Vector3();
  const R = { on: false, body: null, yaw: 0, pitch: 0, fov: FOV, zoom: 1, q, held: new Set(), lifts: 0, get eye() { return R.body.eye; }, get open() { return open; }, get fingers() { return pads.size; }, get locked() { return document.pointerLockElement === c; } };
  let pads = new Map(), walk = null, pinch = null, z = 1, open = false, back = false, tipT = 0, tapped = 0, unlocked = -1e9, told = false, stuck = 0, hinted = -1e9, wheelT = 0, carry = true, stir = 0, guarded = false;
  const say = (t, s = 6) => { tip.textContent = t; tip.classList.add('on'); clearTimeout(tipT); tipT = setTimeout(() => tip.classList.remove('on'), s * 1000); }, hush = () => { clearTimeout(tipT); tip.classList.remove('on'); };
  // 最小缩到多小看屏幕形状：横着看最多 120 度，再大就变形了
  const least = () => { const v = Math.min(92 * Math.PI / 360, Math.atan(Math.tan(Math.PI / 3) / (c.clientWidth / c.clientHeight))); return T0 / Math.tan(v); }, zoomBy = k => { const a = least(), v = clamp(R.zoom * k, a, NEAR); if (k < 1 && R.zoom <= a * 1.001) say(touch() ? '已经缩到最小了' : '已经缩到最小了，回地图按 Esc', 2); R.zoom = v; };
  // 按着方向却走不动：说清楚是到边了，还是被挡住了、怎么过去。看半秒里一共挪了多远，贴着墙时原地的细微抖动不算在走
  const nudge = (b, dt, l, rise) => { const want = l > .5 || rise && b.fly; if (!want || b.air || b.eye.distanceTo(spot) > .35) { spot.copy(b.eye); stuck = 0; return; } stuck += dt; if (stuck < .6 || performance.now() - hinted < 6000) return; stuck = 0; hinted = performance.now(); told = true; const up = touch() ? '“升”' : '空格';
    say(b.edge ? '到这一关的边上了' : !b.fly ? `前面走不过去，按住${up}飞过去` : rise > 0 ? '头顶有东西挡着，往后退一点再升' : `前面有东西挡着，按住${up}再高一点，或换个方向`, 4); };
  // 中间那块什么时候在：电脑上、落地了、鼠标没锁定。正在拖着看就收起，走动、放大时变淡，别挡路
  const beckon = () => { const v = R.on && !touch() && !R.locked && !open && !!c.requestPointerLock; call.hidden = !v; if (v) { call.classList.toggle('off', [...pads.values()].some(p => p.far > 6)); call.classList.toggle('dim', R.held.size > 0 || !carry && performance.now() - wheelT < 1500); } };
  // 角落里的三个按钮：几秒没动就变淡，动鼠标、点屏幕、用键盘选到时恢复。鼠标锁着时在转视角，点不到按钮，不算在内；开着操作说明时不变淡
  const wake = () => { if (R.on && !R.locked) stir = performance.now(); }, fade = () => ui.classList.toggle('rest', R.on && !open && performance.now() - stir > REST); for (const n of ['pointermove', 'pointerdown', 'focusin']) addEventListener(n, e => { if (n !== 'pointermove' || e.pointerType === 'mouse') wake(); }, { capture: true, passive: true });
  // Ctrl 是下降，手一滑按成 Ctrl+W 浏览器就把标签页关了，网页拦不住这个键。全屏时 full.keys 把它要过来；没全屏就只在 Ctrl 按着的时候请浏览器先问一句，松开马上撤掉，平时关网页不会问
  const leaving = e => { e.preventDefault(); e.returnValue = ''; R.held.clear(); setTimeout(release); /* 当场就撤掉监听的话，Edge 不弹框，直接关 */ }, guard = v => { v &&= R.on && !(full.on && navigator.keyboard?.lock); if (v === guarded) return; guarded = v; (v ? addEventListener : removeEventListener)('beforeunload', leaving); };
  // 松开所有按住的东西。切到后台、失焦、退出时都走这里
  const release = () => { guard(false); R.held.clear(); pads.clear(); walk = pinch = null; R.lifts = 0; stick.hidden = true; for (const b of lift.children) b.classList.remove('on'); }, unlock = () => { if (R.locked) document.exitPointerLock(); };
  const turn = (dx, dy, k = 1) => { const f = 2 * Math.tan(R.fov * Math.PI / 360) / height() * k; R.yaw += dx * f; R.pitch = clamp(R.pitch + dy * f, -LOOK, LOOK); };
  const eat = e => { e.stopImmediatePropagation(); if (e.cancelable) e.preventDefault(); }, on = (t, n, f, o = {}) => t.addEventListener(n, e => { if (R.on) f(e); }, { capture: true, ...o });
  // carry：飞进来的路上就一直在滚的，那一下不算数；停过一下再滚就算
  on(c, 'wheel', e => { eat(e); const now = performance.now(); if (now - wheelT > 200) carry = false; wheelT = now; const pad = e.ctrlKey && !R.held.has('ControlLeft') && !R.held.has('ControlRight') ? 6 : 1; /* 触控板双指张合，浏览器报成带 Ctrl 的小滚轮 */ if (!carry && !open) zoomBy(Math.exp(-clamp(e.deltaY * (e.deltaMode ? 32 : 1) * pad, -240, 240) * .0016)); }, { passive: false });
  on(window, 'wheel', e => { if (e.ctrlKey && e.target !== c) e.preventDefault(); }, { passive: false }); // Ctrl 加滚轮不让整个网页放大
  on(c, 'dblclick', eat);
  on(c, 'pointerdown', e => { eat(e); if (R.locked) return; try { c.setPointerCapture(e.pointerId); } catch {} const p = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now(), far: 0, touch: e.pointerType === 'touch', dead: false }; pads.set(e.pointerId, p); if (open) { sheet(false, false); p.dead = p.touch; } if (!p.touch) return; lift.hidden = false; if (p.dead || pinch) { p.dead = true; return; } hushSoon();
    const all = [...pads].filter(([, a]) => a.touch && !a.dead); if (all.length === 2 && !pinch) { const [[, a], [, b]] = all, half = innerWidth / 2, both = a.x0 > half === b.x0 > half, quick = p.t - Math.min(a.t, b.t) < 250 && a.far + b.far < 24; if (both || quick) { pinch = { ids: all.map(x => x[0]), d: Math.max(24, Math.hypot(a.x - b.x, a.y - b.y)) }; walk = null; stick.hidden = true; return; } }
    if (!walk && p.x < innerWidth * .5) { walk = { id: e.pointerId, x: 0, y: 0, run: false }; stick.style.left = clamp(p.x, 76, innerWidth) + 'px'; stick.style.top = clamp(p.y, 76, innerHeight - 76) + 'px'; p.x0 = clamp(p.x, 76, innerWidth); p.y0 = clamp(p.y, 76, innerHeight - 76); knob.style.transform = ''; stick.hidden = false; } });
  const hushSoon = () => { if (told) return; told = true; clearTimeout(tipT); tipT = setTimeout(hush, 2500); };
  on(c, 'pointermove', e => { eat(e); if (R.locked) return; const p = pads.get(e.pointerId); if (!p || p.dead) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; p.far += Math.abs(dx) + Math.abs(dy);
    if (pinch?.ids.includes(e.pointerId)) { const [a, b] = pinch.ids.map(i => pads.get(i)), d = Math.max(24, Math.hypot(a.x - b.x, a.y - b.y)); zoomBy(d / pinch.d); pinch.d = d; return; }
    if (walk?.id === e.pointerId) { let x = p.x - p.x0, y = p.y - p.y0; const l = Math.hypot(x, y), k = l > STICK ? STICK / l : 1; walk.run = l > STICK * 1.7; stick.classList.toggle('run', walk.run); knob.style.transform = `translate(${x * k}px,${y * k}px)`; const a = clamp((l - 6) / (STICK - 6), 0, 1); walk.x = l ? x / l * a : 0; walk.y = l ? -y / l * a : 0; return; }
    turn(dx, dy, p.touch ? 1.5 : 1.15); });
  // 松手的事件照样传给地图：手指可能是在地图上按下的，地图要知道它抬起来了
  const up = e => { const p = pads.get(e.pointerId); pads.delete(e.pointerId); if (walk?.id === e.pointerId) { walk = null; stick.hidden = true; } /* 双指总有一根先抬起来，剩下那根不能接着转视角 */ if (pinch?.ids.includes(e.pointerId)) { pinch = null; for (const o of pads.values()) o.dead = true; } if (e.type === 'pointerup' && p && !p.touch && e.button === 0 && p.far < 6 && !touch()) lock(); };
  on(c, 'pointerup', up); on(c, 'pointercancel', up); on(c, 'lostpointercapture', up);
  // 刚松开鼠标的一秒左右，浏览器不让再锁
  const lock = () => { const no = () => R.on && !R.locked && say('刚松开鼠标，等一下再点', 2); try { c.requestPointerLock()?.catch?.(no); } catch { no(); } };
  // 操作说明：打开时松开鼠标、停住；关掉时，原来锁着鼠标的接着锁上（按 Esc 关的浏览器不让锁，点一下就行）
  const sheet = (v, relock = true) => { if (v === open) return; open = v; if (v) { back = R.locked; release(); hush(); keys.lastChild.replaceChildren(keyList(LEVEL[touch() ? 'touch' : 'pc']), touch() ? '' : el('p', '', NOTE)); unlock(); } keys.hidden = !v; info.setAttribute('aria-expanded', v); document.activeElement?.blur?.(); if (!v && back && relock) lock(); beckon(); };
  // 漏掉了松开 Ctrl 的那一下（比如切走又回来），鼠标一动就对上
  const sync = e => { guard(e.ctrlKey); if (!e.ctrlKey) { R.held.delete('ControlLeft'); R.held.delete('ControlRight'); } };
  on(document, 'mousemove', e => { if (e.movementX || e.movementY) sync(e); if (R.locked) turn(-clamp(e.movementX, -220, 220), -clamp(e.movementY, -220, 220), 1.15); });
  document.addEventListener('pointerlockchange', () => { if (R.locked) { pads.clear(); if (told) hush(); else { told = true; say('按 H 看全部操作，Esc 松开鼠标', 4); } } else if (R.on) { unlocked = performance.now(); hush(); } beckon(); });
  addEventListener('keydown', e => { if (!R.on || e.metaKey || e.altKey || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return; const k = e.code, ctrl = e.ctrlKey && !/^Control/.test(k); if (ctrl && !ACT.has(k)) return; const own = document.activeElement?.closest?.('#dive button');
    if (k === 'Tab' || /^F\d/.test(k) || own && (k === 'Enter' || k === 'Space')) { e.stopImmediatePropagation(); return; } eat(e); sync(e); if (e.repeat) return;
    const act = ACT.get(k); if (ctrl && /full|zoom|help/.test(act)) return; /* Ctrl+F、Ctrl+C、Ctrl+H 只拦住浏览器，不当成 F、C、H */ if (act === 'esc') { if (open) sheet(false, false); else if (R.locked) unlock(); else if (performance.now() - unlocked > 250) exit(); } else if (act === 'help') sheet(!open); else if (act === 'full') { if (full.can) full.toggle(); } else if (act && !open) R.held.add(k); }, { capture: true });
  addEventListener('keyup', e => { if (R.on) sync(e); R.held.delete(e.code); if (ACT.get(e.code) === 'run') for (const k of [...R.held]) if (ACT.get(k) === 'run') R.held.delete(k); if (R.on) e.stopImmediatePropagation(); }, { capture: true });
  addEventListener('blur', release); addEventListener('pagehide', release); document.addEventListener('visibilitychange', () => { if (document.hidden) release(); });
  [...lift.children].forEach((b, i) => { const set = v => { R.lifts = v ? i ? -1 : 1 : 0; b.classList.toggle('on', v); }; b.onpointerdown = e => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch {} set(true); }; b.onpointerup = b.onpointercancel = b.onlostpointercapture = () => set(false); b.oncontextmenu = e => e.preventDefault(); });
  R.start = (solid, at, yaw, pitch, spec) => { release(); R.on = true; full.keys(['KeyW', 'KeyN', 'KeyT']); stir = performance.now(); wheelT = spec.wheel ?? -1e9; carry = true; told = false; open = back = false; keys.hidden = true; info.setAttribute('aria-expanded', 'false'); stuck = 0; hinted = -1e9; R.body = new Body(solid, spec); R.body.put(at.x, at.y, at.z); R.yaw = yaw; R.pitch = pitch; R.fov = FOV; R.zoom = z = 1; lift.hidden = !touch(); document.activeElement?.blur?.(); if (touch()) say('左边按住走，右边拖动看，两指放大缩小', 6); beckon(); };
  R.stop = () => { if (R.on) full.keys([]); R.on = open = false; keys.hidden = true; fade(); release(); hush(); unlock(); beckon(); lift.hidden = true; };
  R.frame = dt => { beckon(); fade(); const b = R.body; let x = 0, y = 0, rise = R.lifts, fast = false, glass = 1; for (const k of R.held) { const a = ACT.get(k); if (a === 'walk') { x += MOVE[k][0]; y += MOVE[k][1]; } else if (a === 'rise') rise++; else if (a === 'sink') rise--; else if (a === 'run') fast = true; else if (a === 'zoom') glass = GLASS; } const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } if (walk) { x += walk.x; y += walk.y; fast ||= walk.run; }
    const s = (fast ? RUN : WALK) * (b.fly ? 1.7 : 1), sn = Math.sin(R.yaw), cs = Math.cos(R.yaw); wish.set((x * cs - y * sn) * s, 0, (-x * sn - y * cs) * s); b.fast = fast;
    q.setFromEuler(E.set(R.pitch, R.yaw, 0));
    b.step(dt, wish, clamp(rise, -1, 1)); if (dt > 0) nudge(b, dt, Math.hypot(wish.x, wish.z), rise); z *= Math.pow(Math.max(least(), Math.min(R.zoom * glass, NEAR * 1.6)) / z, 1 - Math.exp(-dt * 14)); R.fov = Math.atan(T0 / z) * 360 / Math.PI; };
  return R;
}
export { FOV, EYE };
