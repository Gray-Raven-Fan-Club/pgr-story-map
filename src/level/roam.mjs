// 关卡层：镜头落地以后的一切操作都在这里，和地图无关。
//   每个键做什么写在 shared/keys.mjs；“操作说明”面板也从那里来。
//   电脑：点一下锁定鼠标看四周，或者按住拖动；滚轮和 C 放大缩小，只改镜头，不会退出关卡。
//   鼠标没锁定时，画面中间有一块“点击鼠标，沉浸式查看”；锁定、按住拖动、走动时让开。触屏没有这块；手指还是鼠标，跟着最近一次用的走（shell.mjs 的 input）。
//   触屏：左边摇杆走，右边拖动看，双指张合放大缩小，右下角跳、飞、升、降。
//   触屏的做法照成熟手游，不是自己定的：
//     按键摆在哪、摇杆多大：战双空中花园探索界面 UiBigWorldExplorationControl，按 1080 高的画布换算到手机。
//     手指划过多少转多少、按下就算、手指滑出去也不断：Roblox 公开的 PlayerScripts（BaseCamera、TouchJump）。
//     推过头时底盘跟着手指走，往回一拨马上反向：Roblox 的 DynamicThumbstick。
//   空格：点一下跳，350 毫秒（我的世界的 7 刻）内再点一下就飞；飞的时候朝哪看就往哪飞。
import { Vector3, Quaternion, Euler } from 'three';
import { steady } from './steady.mjs';
import { Body, EYE } from './body.mjs';
import { wide, fovOf } from './view.mjs';
import { full, el, btn, icon, keyList, input, tr } from '../shared/shell.mjs';
import { WALK as MOVE, LEVEL, ACT } from '../shared/keys.mjs';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), WALK = 3.6, RUN = 8.5, SOAR = 2.5, DOUBLE = 350, SWIPE = [.002 * Math.PI, .0015 * Math.PI], LOOK = 1.553, STICK = 52, NEAR = 5, GLASS = 2.6, REST = 3500; // SOAR：飞比走快几倍；DOUBLE：两下隔多久以内算连按；SWIPE：手指划一个像素转多少，左右和上下；STICK：摇杆半径；NEAR：最多放大几倍；GLASS：按住 C 再放大几倍；REST：几毫秒没动，角落的按钮变淡
export function roam({ c, ui, height, exit }) {
  ui.insertAdjacentHTML('beforeend', `<p class="tip"></p><div class="stick" hidden><i></i></div><div class="lift" hidden><button class="hop"></button><button class="soar" aria-label="${tr('飞')}">${tr('飞')}</button><button class="sink" aria-label="${tr('下降')}">${tr('降')}</button></div>`);
  const call = el('div', 'call', icon('cursor-click'), el('b', '', '点击鼠标，沉浸式查看'), el('small', '', 'WASD 走，H 看全部操作，Esc 回地图')); call.hidden = true; ui.append(call);
  const info = btn('info', '操作说明', () => sheet(!open), icon('info'), '操作'), keys = el('div', 'keys sheet', el('h2', '', '操作说明'), btn('x', '关掉操作说明', () => sheet(false), icon('x')), el('div', 'list')); keys.hidden = true; keys.setAttribute('role', 'dialog'); keys.setAttribute('aria-label', tr('操作说明')); info.setAttribute('aria-expanded', 'false'); ui.append(keys); ui.querySelector('.corner').prepend(info);
  const tip = ui.querySelector('.tip'), stick = ui.querySelector('.stick'), knob = stick.firstChild, lift = ui.querySelector('.lift'), [hop, soar, sink] = lift.children, q = new Quaternion(), E = new Euler(0, 0, 0, 'YXZ'), wish = new Vector3(), spot = new Vector3();
  const R = { on: false, body: null, yaw: 0, pitch: 0, fov: 55, zoom: 1, q, held: new Set(), lifts: 0, get eye() { return R.body.eye; }, get open() { return open; }, get fingers() { return pads.size; }, get locked() { return document.pointerLockElement === c; } };
  let pads = new Map(), walk = null, pinch = null, z = 1, open = false, back = false, tipT = 0, tapped = 0, unlocked = -1e9, told = false, stuck = 0, hinted = -1e9, wheelT = 0, carry = true, stir = 0, hopAt = -1e9, flew = null;
  const base = () => wide(c.clientWidth / c.clientHeight);
  const say = (t, s = 6) => { tip.textContent = tr(t); tip.classList.add('on'); clearTimeout(tipT); tipT = setTimeout(() => tip.classList.remove('on'), s * 1000); }, hush = () => { clearTimeout(tipT); tip.classList.remove('on'); };
  // 最小缩到多小看屏幕形状：横着看最多 120 度，再大就变形了
  const least = () => { const v = Math.min(92 * Math.PI / 360, Math.atan(Math.tan(Math.PI / 3) / (c.clientWidth / c.clientHeight))); return base() / Math.max(base(), Math.tan(v)); }, zoomBy = k => { const a = least(), v = clamp(R.zoom * k, a, NEAR); if (k < 1 && R.zoom <= a * 1.001) say(input.touch ? '已经缩到最小了' : '已经缩到最小了，回地图按 Esc', 2); R.zoom = v; };
  // 按着方向却走不动：说清楚是到边了，还是被挡住了、怎么过去。看半秒里一共挪了多远，贴着墙时原地的细微抖动不算在走
  const nudge = (b, dt, l, rise) => { const want = l > .5 || rise && b.fly; if (!want || b.air || b.eye.distanceTo(spot) > .35) { spot.copy(b.eye); stuck = 0; return; } stuck += dt; if (stuck < .6 || performance.now() - hinted < 6000) return; stuck = 0; hinted = performance.now(); told = true; const up = input.touch ? '“升”' : '空格', go = input.touch ? '点一下“飞”' : '连按两下空格';
    say(b.edge ? '到这一关的边上了' : !b.fly ? tr`前面走不过去，${tr(go)}飞过去` : rise > 0 ? '头顶有东西挡着，往后退一点再升' : tr`前面有东西挡着，按住${up}再高一点，或换个方向`, 4); };
  // 中间那块什么时候在：电脑上、落地了、鼠标没锁定。正在拖着看就收起，走动、放大时变淡，别挡路
  const beckon = () => { const v = R.on && input.mouse && !R.locked && !open && !!c.requestPointerLock; call.hidden = !v; if (v) { call.classList.toggle('off', [...pads.values()].some(p => p.far > 6)); call.classList.toggle('dim', R.held.size > 0 || !carry && performance.now() - wheelT < 1500); } };
  // 角落里的三个按钮：几秒没动就变淡，动鼠标、点屏幕、用键盘选到时恢复。鼠标锁着时在转视角，点不到按钮，不算在内；开着操作说明时不变淡
  const wake = () => { if (R.on && !R.locked) stir = performance.now(); }, fade = () => ui.classList.toggle('rest', R.on && !open && performance.now() - stir > REST); for (const n of ['pointermove', 'pointerdown', 'focusin']) addEventListener(n, e => { if (n !== 'pointermove' || e.pointerType === 'mouse') wake(); }, { capture: true, passive: true });
  // 松开所有按住的东西。切到后台、失焦、退出时都走这里
  const release = () => { R.held.clear(); pads.clear(); walk = pinch = null; R.lifts = 0; idle(); for (const b of lift.children) b.classList.remove('on'); }, unlock = () => { if (R.locked) document.exitPointerLock(); };
  // 摇杆没按的时候停在老地方，淡淡的，让人知道按哪里
  const idle = () => { stick.hidden = !(R.on && input.touch); stick.className = 'stick idle'; stick.style.left = stick.style.top = knob.style.transform = ''; };
  // 跳和起飞。连按两下，第一下照样马上跳起来，不等第二下
  const fly = v => { const b = R.body; if (!b.soar(v)) say('下面没有能落脚的地方', 3); else if (v && !told) { told = true; say(input.touch ? '朝哪看就往哪飞，再点“飞”落下' : '朝哪看，W 就往哪飞，再连按两下空格落下', 4); } }, leap = () => { const now = performance.now(); if (now - hopAt < DOUBLE) { hopAt = -1e9; fly(!R.body.fly); } else { hopAt = now; R.body.jump(); } };
  const swipe = (dx, dy) => { const k = Math.tan(R.fov * Math.PI / 360) / base(); R.yaw += dx * SWIPE[0] * k; R.pitch = clamp(R.pitch + dy * SWIPE[1] * k, -LOOK, LOOK); };
  const turn = (dx, dy, k = 1) => { const f = 2 * Math.tan(R.fov * Math.PI / 360) / height() * k; R.yaw += dx * f; R.pitch = clamp(R.pitch + dy * f, -LOOK, LOOK); };
  const eat = e => { e.stopImmediatePropagation(); if (e.cancelable) e.preventDefault(); }, on = (t, n, f, o = {}) => t.addEventListener(n, e => { if (R.on) f(e); }, { capture: true, ...o });
  // carry：飞进来的路上就一直在滚的，那一下不算数；停过一下再滚就算
  on(c, 'wheel', e => { eat(e); const now = performance.now(); if (now - wheelT > 200) carry = false; wheelT = now; const pad = e.ctrlKey && Math.abs(e.deltaY) < 50 ? 6 : 1; /* 触控板双指张合，浏览器报成带 Ctrl 的小滚轮 */ if (!carry && !open) zoomBy(Math.exp(-clamp(e.deltaY * (e.deltaMode ? 32 : 1) * pad, -240, 240) * .0016)); }, { passive: false });
  on(c, 'dblclick', eat);
  on(c, 'pointerdown', e => { eat(e); if (R.locked) return; try { c.setPointerCapture(e.pointerId); } catch {} const p = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now(), far: 0, touch: e.pointerType === 'touch', dead: false }; pads.set(e.pointerId, p); if (open) { sheet(false, false); p.dead = p.touch; } if (!p.touch) return; lift.hidden = false; if (p.dead || pinch) { p.dead = true; return; } hushSoon();
    const all = [...pads].filter(([, a]) => a.touch && !a.dead); if (all.length === 2 && !pinch) { const [[, a], [, b]] = all, half = innerWidth / 2, both = a.x0 > half === b.x0 > half, quick = p.t - Math.min(a.t, b.t) < 250 && a.far + b.far < 24; if (both || quick) { pinch = { ids: all.map(x => x[0]), d: Math.max(24, Math.hypot(a.x - b.x, a.y - b.y)) }; walk = null; idle(); return; } }
    if (!walk && p.x < innerWidth * .5) { walk = { id: e.pointerId, x: 0, y: 0, run: false }; p.x0 = clamp(p.x, 66, innerWidth); p.y0 = clamp(p.y, 66, innerHeight - 66); stick.className = 'stick'; seat(p); push(p); stick.hidden = false; } });
  const seat = p => { stick.style.left = p.x0 + 'px'; stick.style.top = p.y0 + 'px'; };
  // 推到头是跑，松回来一点才变回走，免得在边上来回跳。再往外推，底盘跟着手指走
  const push = p => { let x = p.x - p.x0, y = p.y - p.y0, l = Math.hypot(x, y); const far = STICK * 1.35; if (l > far) { p.x0 += x * (1 - far / l); p.y0 += y * (1 - far / l); x *= far / l; y *= far / l; l = far; seat(p); } const k = l > STICK ? STICK / l : 1; walk.run = l > STICK * (walk.run ? .95 : 1.12); stick.classList.toggle('run', walk.run); knob.style.transform = `translate(${x * k}px,${y * k}px)`; const a = clamp((l - 4) / (STICK * .85 - 4), 0, 1); walk.x = l ? x / l * a : 0; walk.y = l ? -y / l * a : 0; };
  const hushSoon = () => { if (told) return; told = true; clearTimeout(tipT); tipT = setTimeout(hush, 2500); };
  on(c, 'pointermove', e => { eat(e); if (R.locked) return; const p = pads.get(e.pointerId); if (!p || p.dead) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; p.far += Math.abs(dx) + Math.abs(dy);
    if (pinch?.ids.includes(e.pointerId)) { const [a, b] = pinch.ids.map(i => pads.get(i)), d = Math.max(24, Math.hypot(a.x - b.x, a.y - b.y)); zoomBy(d / pinch.d); pinch.d = d; return; }
    if (walk?.id === e.pointerId) { push(p); return; }
    if (p.touch) swipe(dx, dy); else turn(dx, dy, 1.15); });
  // 松手的事件照样传给地图：手指可能是在地图上按下的，地图要知道它抬起来了
  const up = e => { const p = pads.get(e.pointerId); pads.delete(e.pointerId); if (walk?.id === e.pointerId) { walk = null; idle(); } /* 双指总有一根先抬起来，剩下那根不能接着转视角 */ if (pinch?.ids.includes(e.pointerId)) { pinch = null; for (const o of pads.values()) o.dead = true; } if (e.type === 'pointerup' && p && !p.touch && e.button === 0 && p.far < 6 && !input.touch) lock(); };
  on(c, 'pointerup', up); on(c, 'pointercancel', up); on(c, 'lostpointercapture', up);
  // 刚松开鼠标的一秒左右，浏览器不让再锁
  const lock = () => { const no = () => R.on && !R.locked && say('刚松开鼠标，等一下再点', 2); try { c.requestPointerLock()?.catch?.(no); } catch { no(); } };
  // 操作说明：打开时松开鼠标、停住；关掉时，原来锁着鼠标的接着锁上（按 Esc 关的浏览器不让锁，点一下就行）
  const list = () => keys.lastChild.replaceChildren(keyList(LEVEL[input.touch ? 'touch' : 'pc']));
  // 中途换了手指或鼠标：提示、升降按钮、操作说明一起换
  input.on(() => { if (!R.on) return; if (input.touch) unlock(); lift.hidden = !input.touch; if (!walk) idle(); if (open) list(); else hush(); beckon(); });
  const sheet = (v, relock = true) => { if (v === open) return; open = v; if (v) { back = R.locked; release(); hush(); list(); unlock(); } keys.hidden = !v; info.setAttribute('aria-expanded', v); document.activeElement?.blur?.(); if (!v && back && relock) lock(); beckon(); };
  const mouse = steady((x, y) => turn(-clamp(x, -400, 400), -clamp(y, -400, 400), 1.15)); on(document, 'mousemove', e => { if (R.locked) mouse.move(e.movementX, e.movementY, e.timeStamp); });
  document.addEventListener('pointerlockchange', () => { mouse.clear(); if (R.locked) { pads.clear(); if (told) hush(); else { told = true; say('按 H 看全部操作，Esc 松开鼠标', 4); } } else if (R.on) { unlocked = performance.now(); hush(); } beckon(); });
  addEventListener('keydown', e => { if (!R.on || e.metaKey || e.ctrlKey || e.altKey) return; const k = e.code, own = document.activeElement?.closest?.('#dive button');
    if (k === 'Tab' || /^F\d/.test(k) || own && (k === 'Enter' || k === 'Space')) { e.stopImmediatePropagation(); return; } eat(e); if (e.repeat) return;
    const act = ACT.get(k); if (act === 'esc') { if (open) sheet(false, false); else if (R.locked) unlock(); else if (performance.now() - unlocked > 250) exit(); } else if (act === 'help') sheet(!open); else if (act === 'full') { if (full.can) full.toggle(); } else if (act && !open) { R.held.add(k); if (act === 'jump') leap(); } }, { capture: true });
  addEventListener('keyup', e => { R.held.delete(e.code); if (ACT.get(e.code) === 'run') for (const k of [...R.held]) if (ACT.get(k) === 'run') R.held.delete(k); if (R.on) e.stopImmediatePropagation(); }, { capture: true });
  addEventListener('blur', release); addEventListener('pagehide', release); document.addEventListener('visibilitychange', () => { if (document.hidden) release(); });
  // 按下就算，不等抬手。按着的时候手指滑动照样转视角，不用抬起来换地方
  for (const b of lift.children) { let at = null; const off = () => { at = null; b.classList.remove('on'); if (b !== soar) R.lifts = 0; };
    b.addEventListener('pointerdown', e => { e.preventDefault(); if (!R.on || open || at) return; at = { id: e.pointerId, x: e.clientX, y: e.clientY }; try { b.setPointerCapture(e.pointerId); } catch {} b.classList.add('on'); hushSoon(); if (b === soar) fly(!R.body.fly); else if (b === sink) R.lifts = -1; else { leap(); R.lifts = 1; } });
    b.addEventListener('pointermove', e => { if (at?.id !== e.pointerId) return; swipe(e.clientX - at.x, e.clientY - at.y); at.x = e.clientX; at.y = e.clientY; });
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, e => { if (at?.id === e.pointerId) off(); }); b.oncontextmenu = e => e.preventDefault(); }
  // 走和飞时按键不一样：走的时候是跳，飞的时候是升、降
  const dress = () => { const f = R.body.fly; if (f === flew) return; flew = f; hop.textContent = tr(f ? '升' : '跳'); hop.setAttribute('aria-label', tr(f ? '上升' : '跳')); soar.setAttribute('aria-pressed', f); sink.hidden = !f; };
  R.start = (solid, at, yaw, pitch, spec) => { release(); R.on = true; stir = performance.now(); wheelT = spec.wheel ?? -1e9; carry = true; told = false; open = back = false; keys.hidden = true; info.setAttribute('aria-expanded', 'false'); stuck = 0; hinted = -1e9; R.body = new Body(solid, spec); R.body.put(at.x, at.y, at.z); R.yaw = yaw; R.pitch = pitch; R.fov = fovOf(c.clientWidth / c.clientHeight); R.zoom = z = 1; hopAt = -1e9; flew = null; dress(); idle(); lift.hidden = !input.touch; document.activeElement?.blur?.(); if (input.touch) say('左边摇杆走，右边拖动看，右下角跳和飞', 6); beckon(); };
  R.stop = () => { R.on = open = false; keys.hidden = true; fade(); release(); hush(); unlock(); beckon(); lift.hidden = stick.hidden = true; };
  R.frame = dt => { beckon(); fade(); const b = R.body; let x = 0, y = 0, rise = R.lifts > 0 && !b.fly ? 0 : R.lifts, fast = false, glass = 1; for (const k of R.held) { const a = ACT.get(k); if (a === 'walk') { x += MOVE[k][0]; y += MOVE[k][1]; } else if (a === 'rise' || a === 'jump' && b.fly) rise++; else if (a === 'sink') rise--; else if (a === 'run') fast = true; else if (a === 'zoom') glass = GLASS; } const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } if (walk) { x += walk.x; y += walk.y; fast ||= walk.run; }
    const s = (fast ? RUN : WALK) * (b.fly ? SOAR : 1), sn = Math.sin(R.yaw), cs = Math.cos(R.yaw), up = b.fly ? Math.sin(R.pitch) : 0, on = b.fly ? Math.cos(R.pitch) : 1; wish.set((x * cs - y * sn * on) * s, y * up * s, (-x * sn - y * cs * on) * s); b.fast = fast;
    q.setFromEuler(E.set(R.pitch, R.yaw, 0));
    b.step(dt, wish, clamp(rise, -1, 1)); if (dt > 0) nudge(b, dt, wish.length(), rise); z *= Math.pow(Math.max(least(), Math.min(R.zoom * glass, NEAR * 1.6)) / z, 1 - Math.exp(-dt * 14)); R.fov = Math.atan(base() / z) * 360 / Math.PI; dress(); };
  return R;
}
export { EYE };
