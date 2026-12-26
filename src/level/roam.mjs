// 关卡层：镜头落地以后的一切操作都在这里，和地图无关。
//   每个键做什么写在 shared/keys.mjs；“操作说明”面板也从那里来。
//   电脑：点一下画面锁定鼠标看四周，不想锁的按住拖动也能看。进来时底下淡淡出现一行“点击鼠标，沉浸式查看”，几秒后或一操作就消失，松开鼠标不再弹（Alan 定的，要少打扰）；L 和右上角的锁也能锁。滚轮和 C 放大缩小，只改镜头，不会退出关卡。
//   第一次进来的引导在 guide.mjs，剧情点在 story.mjs，拍照在 photo.mjs。手指还是鼠标，跟着最近一次用的走（shell.mjs 的 input）。
//   触屏：左边摇杆走，右边拖动看，双指张合放大缩小，右下角跳、飞、升、降。
//   触屏的做法照成熟手游，不是自己定的：
//     按键摆在哪、摇杆多大：战双空中花园探索界面 UiBigWorldExplorationControl，按 1080 高的画布换算到手机。
//     按下就算、手指滑出去也不断：Roblox 公开的 PlayerScripts（TouchJump）。
//     景物跟着手指走，横竖一样快；甩得快才多转一点。照搬过 Roblox 的快慢，那是给第三人称用的，第一人称会晕，别改回去。
//     摇杆只认左下角：横屏左边四成、下面三分之二，竖屏左半边、下面四成（Roblox 的 DynamicThumbstick）。别处划都是看四周。
//     按键只画图标，按下发亮，用得上的才出现（Apple 的游戏操控指南）。形状跟着三套样子走，和进关卡的进度环一样。
//     推过头时底盘跟着手指走，往回一拨马上反向：Roblox 的 DynamicThumbstick。
//   空格：点一下跳，350 毫秒（我的世界的 7 刻）内再点一下就飞。飞的时候照《我的世界》：方向键和摇杆只管水平，抬头低头不影响高低，高低只由升、降管。
import { Vector3, Quaternion, Euler } from 'three';
import { steady } from './steady.mjs';
import { Body, EYE } from './body.mjs';
import { guide } from './guide.mjs';
import { story } from './story.mjs';
import { photo } from './photo.mjs';
import { wide, fovOf, SHAPE } from './view.mjs';
import { full, el, btn, icon, keyList, input, tr } from '../shared/shell.mjs';
import { WALK as MOVE, LEVEL, ACT } from '../shared/keys.mjs';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), WALK = 3.6, RUN = 8.5, SOAR = 2.5, DOUBLE = 350, SWIPE = 1.15, FLICK = 1.7, LOOK = 1.553, STICK = 52, NEAR = 5, GLASS = 2.6, REST = 3500; // SOAR：飞比走快几倍；DOUBLE：两下隔多久以内算连按；SWIPE：景物比手指多走一点；FLICK：甩得最快时再多转几倍；STICK：摇杆半径；NEAR：最多放大几倍；GLASS：按住 C 再放大几倍；REST：几毫秒没动，角落的按钮变淡
export function roam({ c, ui, height, exit, sheet: onsheet = () => {}, name = () => '' }) {
  ui.insertAdjacentHTML('beforeend', `<p class="tip"></p><div class="stick" hidden>${SHAPE}<i></i></div><div class="lift" hidden></div>`);
  // 每个键里两种图标都放着，走和飞各露一个
  const key = (c, ...icons) => { const b = el('button', c, ...icons.map(n => icon(n))); b.insertAdjacentHTML('afterbegin', SHAPE); return b; };
  const latch = btn('lock', '锁定鼠标', () => R.locked ? unlock() : lock(), icon('lock-simple-open')), gauge = el('div', 'gauge'); gauge.hidden = latch.hidden = true; ui.append(gauge); // gauge：放大几倍、正在飞，只在变的时候冒一下
  const info = btn('info', '操作说明', () => sheet(!open), icon('info'), '操作'), keys = el('div', 'keys sheet', el('h2', '', '操作说明'), btn('x', '关掉操作说明', () => sheet(false), icon('x')), el('div', 'list'), el('p', 'invite', '想改这座地标，回地图点它的卡片，选“上传模型”。收下以后，卡片上会写你的名字。')), snap = btn('snap', '拍照', () => shot.set(true), icon('camera')); keys.hidden = true; keys.setAttribute('role', 'dialog'); keys.setAttribute('aria-label', tr('操作说明')); info.setAttribute('aria-expanded', 'false'); ui.append(keys); ui.querySelector('.corner').prepend(latch, snap, info);
  const tip = ui.querySelector('.tip'), stick = ui.querySelector('.stick'), knob = stick.lastChild, lift = ui.querySelector('.lift'), hop = key('hop', 'arrow-fat-line-up', 'caret-double-up'), soar = key('soar', 'bird', 'arrow-line-down'), sink = key('sink', 'caret-double-down'), q = new Quaternion(), E = new Euler(0, 0, 0, 'YXZ'), wish = new Vector3(), spot = new Vector3();
  knob.append(icon('person-simple-walk'), icon('person-simple-run')); lift.append(hop, soar, sink); sink.setAttribute('aria-label', tr('下降'));
  const R = { on: false, body: null, yaw: 0, pitch: 0, fov: 55, zoom: 1, q, held: new Set(), lifts: 0, get eye() { return R.body.eye; }, get dip() { return dip; }, get touring() { return tour.on; }, get tale() { return tale; }, get shot() { return shot; }, get open() { return open; }, get fingers() { return pads.size; }, get locked() { return document.pointerLockElement === c; } };
  let pads = new Map(), walk = null, pinch = null, z = 1, open = false, back = false, tipT = 0, tapped = 0, unlocked = -1e9, told = false, stuck = 0, hinted = -1e9, wheelT = 0, carry = true, stir = 0, hopAt = -1e9, sinkAt = -1e9, flew = null, taught = false, dip = 0, sank = 0, fell = 0, locks = 0;
  const tour = guide({ ui, show: (i, t, ok) => { tip.classList.toggle('ok', ok); clearTimeout(tipT); tip.replaceChildren(el('span', '', icon(i), t)); tip.classList.add('on'); }, hide: () => { tip.classList.remove('on', 'ok'); } });
  // 进来时的提示：出现一下就走。收起以后才接着引导，两条不会叠在一起
  const big = el('div', 'dv-call', icon('cursor-click'), el('span', '', '点击鼠标，沉浸式查看')); big.setAttribute('role', 'status'); ui.append(big); let bigT = 0, after = null;
  const call = (s = 5, then = null) => { clearTimeout(bigT); after = then; big.classList.add('on'); bigT = setTimeout(uncall, s * 1000); }, uncall = () => { clearTimeout(bigT); if (!big.classList.contains('on')) return; big.classList.remove('on'); const f = after; after = null; if (R.on) f?.(); };
  const tale = story({ ui, onopen: () => { buzz(8); tour.did('tale'); onsheet(true); } });
  const base = () => wide(c.clientWidth / c.clientHeight);
  const say = (t, s = 6) => { tour.stop(); tip.classList.remove('ok'); tip.replaceChildren(...[t].flat().map(q => Array.isArray(q) ? q : [null, q]).map(([i, w]) => el('span', '', i ? icon(i) : '', w)));  tip.classList.add('on'); clearTimeout(tipT); tipT = setTimeout(() => tip.classList.remove('on'), s * 1000); }, hush = () => { clearTimeout(tipT); tip.classList.remove('on'); };
  // 最小缩到多小看屏幕形状：横着看最多 120 度，再大就变形了
  const least = () => { const v = Math.min(92 * Math.PI / 360, Math.atan(Math.tan(Math.PI / 3) / (c.clientWidth / c.clientHeight))); return base() / Math.max(base(), Math.tan(v)); }, zoomBy = k => { const a = least(), v = clamp(R.zoom * k, a, NEAR); if (k < 1 && R.zoom <= a * 1.001) say(input.touch ? '已经缩到最小了' : '已经缩到最小了，回地图按 Esc', 2); if (v !== R.zoom && !shot.on) read('magnifying-glass', v.toFixed(1) + '×', .9); R.zoom = v; };
  // 按着方向却走不动：说清楚是到边了，还是被挡住了、怎么过去。看半秒里一共挪了多远，贴着墙时原地的细微抖动不算在走
  const nudge = (b, dt, l, rise) => { const want = l > .5 || rise && b.fly; if (!want || b.air || b.eye.distanceTo(spot) > .35) { spot.copy(b.eye); stuck = 0; return; } stuck += dt; if (stuck < .6 || performance.now() - hinted < 6000) return; stuck = 0; hinted = performance.now(); told = true; const up = input.touch ? '升' : '空格', go = input.touch ? '点一下飞' : '连按两下空格';
    say(b.edge ? '到这一关的边上了' : !b.fly ? tr`前面走不过去，${tr(go)}飞过去` : rise > 0 ? '头顶有东西挡着，往后退一点再升' : tr`前面有东西挡着，按住${up}再高一点，或换个方向`, 4); };
  // 锁鼠标的按钮只给电脑；锁着时换成合上的锁
  const beckon = () => { const v = !(R.on && input.mouse && c.requestPointerLock); if (latch.hidden !== v) latch.hidden = v; if (latch.was !== R.locked) { latch.was = R.locked; latch.replaceChildren(icon(R.locked ? 'lock-simple' : 'lock-simple-open')); latch.setAttribute('aria-pressed', R.locked); } const g = R.on && input.mouse && !R.locked ? [...pads.values()].some(p => !p.touch) ? 'grabbing' : 'grab' : ''; if (c.style.cursor !== g) c.style.cursor = g; };
  // 冒一下就走的小读数
  let gaugeT = 0; const read = (i, t, s = 1) => { gauge.replaceChildren(i ? icon(i) : '', el('b', '', t)); gauge.hidden = false; gauge.classList.add('on'); clearTimeout(gaugeT); if (s) gaugeT = setTimeout(() => gauge.classList.remove('on'), s * 1000); };
  // 拍照时松开鼠标，好点快门；拍完接着锁上
  let held = false; const shot = photo({ ui, name, zoom: () => ({ v: R.zoom, a: least(), b: NEAR }), onzoom: v => { R.zoom = v; }, told: (i, t) => read(i, tr(t), 2), onset: v => { if (!R.on) return; if (v) { after = null; uncall(); held = R.locked; tour.stop(); hush(); sheet(false, false); unlock(); } else if (held) lock(); if (R.body.fly && !v) { flew = null; } else gauge.classList.remove('on'); for (const k of [...R.held]) if (ACT.get(k) === 'photo') R.held.delete(k); beckon(); } });
  // 角落里的几个按钮：几秒没动就变淡，动鼠标、点屏幕、用键盘选到时恢复。鼠标锁着时在转视角，点不到按钮，不算在内；开着操作说明时不变淡
  const wake = () => { if (R.on && !R.locked) stir = performance.now(); }, fade = () => ui.classList.toggle('calm', R.on && !open && performance.now() - stir > REST); for (const n of ['pointermove', 'pointerdown', 'focusin']) addEventListener(n, e => { if (n !== 'pointermove' || e.pointerType === 'mouse') wake(); }, { capture: true, passive: true });
  // 松开所有按住的东西。切到后台、失焦、退出时都走这里
  const release = () => { R.held.clear(); pads.clear(); walk = pinch = null; R.lifts = 0; idle(); for (const b of lift.children) b.classList.remove('on'); }, unlock = () => { if (R.locked) document.exitPointerLock(); };
  // 摇杆没按的时候停在老地方，淡淡的，让人知道按哪里
  const idle = () => { stick.hidden = !(R.on && input.touch); stick.className = 'stick idle'; stick.style.left = stick.style.top = knob.style.transform = ''; };
  // 跳和起飞。连按两下，第一下照样马上跳起来，不等第二下
  const fly = v => { const b = R.body; if (!b.soar(v)) { say('下面没有能落脚的地方', 3); soar.classList.remove('no'); void soar.offsetWidth; soar.classList.add('no'); } else { buzz(18); if (v) { tour.did('jump'); tour.did('fly'); } if (!v) { if (taught) hush(); } else if (!taught) { taught = told = true; say(input.touch ? [['caret-double-up', '升'], ['caret-double-down', '降'], ['arrow-line-down', '落下']] : '空格上升，Q 下降，再连按两下空格落下', 5); } else hush(); } }, calm = matchMedia('(prefers-reduced-motion: reduce)'), buzz = n => { try { navigator.vibrate?.(n); } catch {} }, leap = () => { const now = performance.now(); if (now - hopAt < DOUBLE) { hopAt = -1e9; fly(!R.body.fly); } else { hopAt = now; R.body.jump(); tour.did('jump'); } };
  const swipe = (p, dx, dy, t) => { const v = Math.hypot(dx, dy) / clamp(t - (p.at ?? t - 16), 8, 50); p.at = t; p.v = p.v === undefined ? v : p.v + (v - p.v) * .4; turn(dx, dy, SWIPE * clamp(1 + (p.v - 1.2) * .5, 1, FLICK)); };
  const under = (x, y) => innerWidth > innerHeight ? x < innerWidth * .4 && y > innerHeight / 3 : x < innerWidth * .5 && y > innerHeight * .6;
  const turn = (dx, dy, k = 1) => { const f = 2 * Math.tan(R.fov * Math.PI / 360) / height() * k; R.yaw += dx * f; R.pitch = clamp(R.pitch + dy * f, -LOOK, LOOK); };
  const eat = e => { e.stopImmediatePropagation(); if (e.cancelable) e.preventDefault(); }, on = (t, n, f, o = {}) => t.addEventListener(n, e => { if (R.on) f(e); }, { capture: true, ...o });
  // carry：飞进来的路上就一直在滚的，那一下不算数；停过一下再滚就算
  on(c, 'wheel', e => { eat(e); const now = performance.now(); if (now - wheelT > 200) carry = false; wheelT = now; const pad = e.ctrlKey && Math.abs(e.deltaY) < 50 ? 6 : 1; /* 触控板双指张合，浏览器报成带 Ctrl 的小滚轮 */ if (!carry && !open) zoomBy(Math.exp(-clamp(e.deltaY * (e.deltaMode ? 32 : 1) * pad, -240, 240) * .0016)); }, { passive: false });
  on(c, 'dblclick', eat);
  on(c, 'pointerdown', e => { eat(e); if (R.locked) return; try { c.setPointerCapture(e.pointerId); } catch {} const p = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now(), far: 0, touch: e.pointerType === 'touch', dead: false }; pads.set(e.pointerId, p); if (open) { sheet(false, false); p.dead = p.touch; } if (!p.touch) return; lift.hidden = false; if (p.dead || pinch) { p.dead = true; return; } hushSoon();
    const all = [...pads].filter(([, a]) => a.touch && !a.dead); if (all.length === 2 && !pinch) { const [[, a], [, b]] = all, both = !walk && !under(p.x, p.y), quick = p.t - Math.min(a.t, b.t) < 250 && a.far + b.far < 24; if (both || quick) { pinch = { ids: all.map(x => x[0]), d: Math.max(24, Math.hypot(a.x - b.x, a.y - b.y)) }; walk = null; idle(); return; } }
    if (!walk && under(p.x, p.y)) { walk = { id: e.pointerId, x: 0, y: 0, run: false }; p.x0 = clamp(p.x, 66, innerWidth); p.y0 = clamp(p.y, 66, innerHeight - 66); stick.className = 'stick'; seat(p); push(p); stick.hidden = false; } });
  const seat = p => { stick.style.left = p.x0 + 'px'; stick.style.top = p.y0 + 'px'; };
  // 推到头是跑，松回来一点才变回走，免得在边上来回跳。再往外推，底盘跟着手指走
  const push = p => { let x = p.x - p.x0, y = p.y - p.y0, l = Math.hypot(x, y); const far = STICK * 1.35; if (l > far) { p.x0 += x * (1 - far / l); p.y0 += y * (1 - far / l); x *= far / l; y *= far / l; l = far; seat(p); } const k = l > STICK ? STICK / l : 1; walk.run = l > STICK * (walk.run ? .95 : 1.12); stick.classList.toggle('run', walk.run); knob.style.transform = `translate(${x * k}px,${y * k}px)`; const a = clamp((l - 4) / (STICK * .85 - 4), 0, 1); walk.x = l ? x / l * a : 0; walk.y = l ? -y / l * a : 0; };
  const hushSoon = () => { if (told || tour.on) return; told = true; clearTimeout(tipT); tipT = setTimeout(hush, 2500); };
  on(c, 'pointermove', e => { eat(e); if (R.locked) return; const p = pads.get(e.pointerId); if (!p || p.dead) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; p.far += Math.abs(dx) + Math.abs(dy);
    if (pinch?.ids.includes(e.pointerId)) { const [a, b] = pinch.ids.map(i => pads.get(i)), d = Math.max(24, Math.hypot(a.x - b.x, a.y - b.y)); zoomBy(d / pinch.d); pinch.d = d; return; }
    if (walk?.id === e.pointerId) { push(p); return; }
    if (p.touch) swipe(p, dx, dy, e.timeStamp); else { turn(dx, dy, 1.15); if (p.far > 40) uncall(); } });
  // 松手的事件照样传给地图：手指可能是在地图上按下的，地图要知道它抬起来了
  const up = e => { const p = pads.get(e.pointerId); pads.delete(e.pointerId); if (walk?.id === e.pointerId) { walk = null; idle(); } /* 双指总有一根先抬起来，剩下那根不能接着转视角 */ if (pinch?.ids.includes(e.pointerId)) { pinch = null; for (const o of pads.values()) o.dead = true; } if (e.type === 'pointerup' && p && !p.touch && e.button === 0 && p.far < 6 && !input.touch && !shot.on) lock(); };
  on(c, 'pointerup', up); on(c, 'pointercancel', up); on(c, 'lostpointercapture', up);
  // 刚松开鼠标的一秒左右，浏览器不让再锁
  const lock = () => { const no = () => R.on && !R.locked && say('刚松开鼠标，等一下再点', 2); try { c.requestPointerLock()?.catch?.(no); } catch { no(); } };
  // 操作说明：打开时松开鼠标、停住；关掉时，原来锁着鼠标的接着锁上（按 Esc 关的浏览器不让锁，点一下就行）
  const list = () => { const b = btn('dv-switch', '', () => { tale.toggle(); list(); }, tale.off ? '显示剧情点' : '隐藏剧情点'); keys.querySelector('.list').replaceChildren(keyList(LEVEL[input.touch ? 'touch' : 'pc']), ...tales.length ? [b] : []); };
  // 中途换了手指或鼠标：提示、升降按钮、操作说明一起换
  input.on(() => { if (!R.on) return; if (input.touch) { uncall(); unlock(); } lift.hidden = !input.touch; if (!walk) idle(); if (open) list(); else if (tour.on) tour.swap(input.touch ? 'touch' : 'pc'); else hush(); beckon(); });
  const sheet = (v, relock = true) => { if (v === open) return; open = v; onsheet(v); if (v) { after = null; uncall(); back = R.locked; release(); tour.stop(); hush(); list(); unlock(); } keys.hidden = !v; info.setAttribute('aria-expanded', v); document.activeElement?.blur?.(); if (!v && back && relock) lock(); beckon(); };
  const mouse = steady((x, y) => turn(-clamp(x, -400, 400), -clamp(y, -400, 400), 1.15)); on(document, 'mousemove', e => { if (R.locked) mouse.move(e.movementX, e.movementY, e.timeStamp); });
  document.addEventListener('pointerlockchange', () => { mouse.clear(); if (R.locked) { pads.clear(); uncall(); if (!tour.on && !locks++) say([['lock-simple', '鼠标锁定了，按 L 或 Esc 松开']], 2.5); } else if (R.on) { unlocked = performance.now(); if (!tour.on) hush(); } beckon(); });
  addEventListener('keydown', e => { if (!R.on || e.metaKey || e.ctrlKey || e.altKey) return; const k = e.code, own = document.activeElement?.closest?.('#dive button');
    if (k === 'Tab' || /^F\d/.test(k) || own && (k === 'Enter' || k === 'Space')) { e.stopImmediatePropagation(); return; } eat(e); if (e.repeat) return;
    const act = ACT.get(k); if (act === 'esc') { if (shot.on) shot.set(false); else if (open) sheet(false, false); else if (R.locked) unlock(); else if (performance.now() - unlocked > 250) exit(); } else if (act === 'help') { shot.set(false); sheet(!open); } else if (act === 'photo') shot.set(!shot.on); else if (act === 'snap') shot.snap(); else if (act === 'read') tale.read(); else if (act === 'lock') { if (R.locked) unlock(); else if (input.mouse && !open && !shot.on) lock(); } else if (act === 'full') { if (full.can) full.toggle(); } else if (act && !open) { uncall(); R.held.add(k); if (act === 'jump') leap(); } }, { capture: true });
  addEventListener('keyup', e => { R.held.delete(e.code); if (ACT.get(e.code) === 'run') for (const k of [...R.held]) if (ACT.get(k) === 'run') R.held.delete(k); if (R.on) e.stopImmediatePropagation(); }, { capture: true });
  addEventListener('blur', release); addEventListener('pagehide', release); document.addEventListener('visibilitychange', () => { if (document.hidden) release(); });
  // 按下就算，不等抬手。按着的时候手指滑动照样转视角，不用抬起来换地方
  for (const b of lift.children) { let at = null; const off = () => { at = null; b.classList.remove('on'); if (b !== soar) R.lifts = 0; };
    b.addEventListener('pointerdown', e => { e.preventDefault(); if (!R.on || open || at) return; at = { id: e.pointerId, x: e.clientX, y: e.clientY }; buzz(8); try { b.setPointerCapture(e.pointerId); } catch {} b.classList.add('on'); hushSoon(); if (b === soar) fly(!R.body.fly); else if (b === sink) { R.lifts = -1; const now = performance.now(); if (now - sinkAt < DOUBLE) { sinkAt = -1e9; R.lifts = 0; fly(false); } else sinkAt = now; } /* 连点两下降也落下；连点升不算，免得一下一下往上点时掉下去 */ else { if (!R.body.fly) leap(); R.lifts = 1; } });
    b.addEventListener('pointermove', e => { if (at?.id !== e.pointerId) return; swipe(at, e.clientX - at.x, e.clientY - at.y, e.timeStamp); at.x = e.clientX; at.y = e.clientY; });
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, e => { if (at?.id === e.pointerId) off(); }); b.oncontextmenu = e => e.preventDefault(); }
  // 走和飞时按键不一样：走的时候是跳，飞的时候是升、降
  const dress = () => { const f = R.body.fly; if (f === flew) return; flew = f; lift.classList.toggle('fly', f); hop.setAttribute('aria-label', tr(f ? '上升' : '跳')); soar.setAttribute('aria-label', tr(f ? '落下' : '飞')); sink.hidden = !f; if (input.mouse) { if (f) read('bird', tr('飞行中'), 0); else gauge.classList.remove('on'); } };
  let tales = [];
  // list：这里发生过的事，给剧情点用
  R.start = (solid, at, yaw, pitch, spec, list = []) => { release(); shot.set(false); tales = list; tale.start(list, new Body(solid, spec).put(at.x, at.y, at.z), yaw); R.on = true; stir = performance.now(); wheelT = spec.wheel ?? -1e9; carry = true; told = false; open = back = false; keys.hidden = true; info.setAttribute('aria-expanded', 'false'); stuck = 0; hinted = -1e9; R.body = new Body(solid, spec); R.body.put(at.x, at.y, at.z); R.yaw = yaw; R.pitch = pitch; R.fov = fovOf(c.clientWidth / c.clientHeight); R.zoom = z = 1; hopAt = sinkAt = -1e9; flew = null; taught = false; dress(); idle(); lift.hidden = !input.touch; document.activeElement?.blur?.(); dip = sank = fell = 0; const lead = () => tour.start(input.touch ? 'touch' : 'pc', list.length && !tale.off ? [] : ['tale']); if (input.touch) lead(); else call(4, lead); beckon(); };
  R.stop = () => { tour.stop(); R.on = open = false; uncall(); shot.set(false); tale.stop(); held = false; gauge.hidden = true; c.style.cursor = ''; keys.hidden = true; fade(); release(); hush(); unlock(); beckon(); lift.hidden = stick.hidden = true; };
  R.frame = dt => { beckon(); fade(); const b = R.body; let x = 0, y = 0, rise = R.lifts > 0 && !b.fly ? 0 : R.lifts, fast = false, glass = 1; for (const k of R.held) { const a = ACT.get(k); if (a === 'walk') { x += MOVE[k][0]; y += MOVE[k][1]; } else if (a === 'rise' || a === 'jump' && b.fly) rise++; else if (a === 'sink') rise--; else if (a === 'run') fast = true; else if (a === 'zoom') glass = GLASS; } const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } if (walk) { x += walk.x; y += walk.y; fast ||= walk.run; }
    const s = (fast ? RUN : WALK) * (b.fly ? SOAR : 1), sn = Math.sin(R.yaw), cs = Math.cos(R.yaw); wish.set((x * cs - y * sn) * s, 0, (-x * sn - y * cs) * s); b.fast = fast;
    q.setFromEuler(E.set(R.pitch, R.yaw, 0));
    const air = b.air, vy = b.v.y; b.step(dt, wish, clamp(rise, -1, 1)); fell = air ? Math.min(fell, vy) : 0; if (air && !b.air && !b.fly && fell < -3) { sank = calm.matches ? 0 : Math.min(.09, -fell * .009); buzz(10); fell = 0; } sank *= Math.exp(-dt * 9); dip += (sank - dip) * (1 - Math.exp(-dt * 30)); tour.frame(dt, b.eye, R.yaw, R.pitch); if (dt > 0) nudge(b, dt, wish.length(), rise); z *= Math.pow(Math.max(least(), Math.min(R.zoom * glass, NEAR * 1.6)) / z, 1 - Math.exp(-dt * 14)); R.fov = Math.atan(base() / z) * 360 / Math.PI; dress(); tale.frame(b.eye, q, R.fov, c.clientWidth, c.clientHeight, b.solid); shot.frame(); };
  return R;
}
export { EYE };
