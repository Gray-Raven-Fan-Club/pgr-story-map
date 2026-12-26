// 从地图走进关卡：一条连续的镜头路线。这里只管地图和落地之前；落地以后全部交给 roam.mjs。
//   对着能进的地标一直放大：到底以后再多放大一小段就触发，后面镜头自己走完，不用再滚，也不用点。没到那一段就停手，退回原位。点“走进某地”或卡片上的“走进去”也一样。
//   下载时镜头先慢慢往前推，下完接着飞进去，中间不停顿、不跳。往回滚、双指捏合、点“不进了”、按 Esc 都能退回地图。
//   s = 0  还在地图上
//   0→PEEK 等下载时慢慢推近，画的还是地图；0→.25 沙盘原地换成同一块关卡；.25→.6 关卡铺开、天空出来，地图退出画面；.6→1 降到人的高度
//   s = 1  关卡层：地图的滚轮、拖动、按键、按钮都不起作用
// levels.json 按沙盘编号写着：scene 关卡，mid、R、y0、yaw 沙盘是从关卡哪里切的，eye、look 落地点，c、r、low、top、roof 能走能飞的范围。
import * as T from 'three';
import { el, btn, icon, fullBtn, input, tr } from '../shared/shell.mjs';
import { FOV, fovOf, RING } from './view.mjs';
import { fullHint } from '../shared/fullhint.mjs';
const D = Math.PI / 180, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, t) => a + (b - a) * t, smooth = (a, b, t) => (t = clamp((t - a) / (b - a), 0, 1), t * t * (3 - 2 * t)), near0 = (a, b) => b + Math.atan2(Math.sin(a - b), Math.cos(a - b));
// 手感都在这里调。放大多少按“倍数的对数”累计，和一次滚多少、分几次滚没有关系：普通滚轮一格约 .14 到 .17
const PUSH = .66, // 到底以后再放大这么多就进去，滚轮约四五格，双指约 1.9 倍
  LEAN = .15, // 快要进去时镜头跟着往前探多少
  HOLD = 350, // 停手多少毫秒算不滚了，退回原位
  PULL = .3, // 路上往回滚这么多就算反悔，滚轮约两格
  PAUSE = 250, // 隔多少毫秒没动静，才把下一下当成新的动作，不算上一次的余势
  PEEK = .16, CREEP = .5, // 等下载时最多推到路线的哪里、推得多快
  FLY = 3.4, BACK = 2.4; // 飞进去、退回来各几秒
// 从 a 出发、起步速度 v，t 从 0 到 1 时停在 b。接在哪里都不顿一下
const glide = (a, v, b, t) => { const u = t * t, w = u * t; return a * (2 * w - 3 * u + 1) + v * (w - 2 * u + t) + b * (3 * u - 2 * w); };
const STEPS = ['下载关卡', '下载贴图', '搭建场景'], MB = n => (n / 1e6).toFixed(1);
// 进度环：三步各占一段，每段只按那一步真的进度填。形状跟着三套样子走
const seg = i => `<path d="${RING}" pathLength="300" stroke-dasharray="0 300" stroke-dashoffset="${-100 * i - 3}"/>`;
export function enter(m, c, { levels, url, tex, worker, tales = () => [], still = false, body = document.body, foot = () => 84, code = () => import('./inside.mjs') }) {
  const NEAR = m.board ? 45 : 60, UP = new T.Vector3(0, 1, 0), M4 = new T.Matrix4(), quiet = matchMedia('(prefers-reduced-motion: reduce)'), V = a => new T.Vector3(...a);
  // near：已经到地标跟前，开始沿路线走；going：关卡好了，正在飞进去；v：眼下走多快；bend：退回来时从人在的地方拐上原路，要多早拐
  const S = { s: 0, v: 0, t: 0, near: false, going: false, lap: 0, from: null, still: null, bend: .7, walk: false, ready: false, fail: '', on: false, leaving: 0, p: null }; let idle = 0, L = null, kit = null, lv = null, solid = null, R = null, saveOff = null, home = null, homeT = 0, cutting = false, stall = 0, seen = -1, drop = 0;
  const ui = el('div'), veil = el('div', 'veil'), back = btn('back', '', () => leave(), icon('caret-left'), '回地图'), corner = el('div', 'corner', fullBtn('full')); ui.id = 'dive';
  const askName = el('b'), askHow = el('small'), ask = btn('go sheet', '', () => askFor && go(askFor), icon('person-simple-walk'), el('span', '', askName, askHow), el('i'));
  const ring = el('div', 'ring', el('div', 'turn'), el('div', 'logo')), who = el('b'), step = el('p', 'step'), size = el('small'), again = btn('again', '', () => load(), '重试'), wait = el('div', 'wait sheet', ring, who, step, size, el('div', 'do', again, btn('', '', () => leave(), '不进了')));
  ring.insertAdjacentHTML('beforeend', `<svg viewBox="0 0 100 100" aria-hidden="true"><g class="bed">${[0, 1, 2].map(seg).join('')}</g><g class="done">${[0, 1, 2].map(seg).join('')}</g></svg>`); for (const e of ring.querySelectorAll('.bed path')) e.setAttribute('stroke-dasharray', '94 300'); const arcs = [...ring.querySelectorAll('.done path')];
  step.setAttribute('role', 'status'); size.setAttribute('aria-hidden', 'true'); for (const e of [wait, ask, back, corner]) e.hidden = true; ui.append(veil, ask, wait, back, corner); body.append(ui); const wide = fullHint({ host: ui, at: 'level', button: corner.querySelector('.full') }); // 手机上怎么全屏
  // 正在换到另一处的，等换完再进，免得进错关卡
  // 已经在图上的地点，玩家标到别处的那座副本（带 moved）不能进，免得顶掉原来那座
  const spec = p => p && !p.moved && !p.turning && p.show !== false && p.mesh && levels[p.lm], hot = g => { let best = null, bd = 1.8; for (const p of m.places) if (spec(p)) { const d = Math.hypot(g[0] - p.x, g[1] - p.z) / p.r; if (d < bd) { bd = d; best = p; } } return best; }, nameOf = p => p.view?.name || p.name;
  let look, land, mid, endD, pol1, az1, askFor = null; const free = { p: new T.Vector3(), q: new T.Quaternion(), fov: FOV }, aim = (a, b) => { const d = b.clone().sub(a).normalize(); return [Math.atan2(-d.x, -d.z), Math.asin(d.y)]; }, rest = () => { free.p.copy(land); free.q.setFromRotationMatrix(M4.lookAt(land, look, UP)); free.fov = fovOf(m.vw.w / m.vw.h); };
  const forget = () => { clearTimeout(drop); lv?.dispose(); lv = solid = null; S.ready = false; S.fail = ''; };
  const aimAt = p => { if (S.p === p && L === levels[p.lm]) return; forget(); S.p = p; L = levels[p.lm]; mid = new T.Vector3(L.mid[0], L.y0, L.mid[1]); look = V(L.look); land = V(L.eye); endD = land.distanceTo(look); pol1 = Math.acos(clamp((land.y - look.y) / endD, -1, 1)); az1 = Math.atan2(land.x - look.x, land.z - look.z); rest(); };
  // 下载：走到这里说明真的要进去了。失败以后再放大一次或点“重试”就重来；中途不进了，由 end 里的 forget 停掉下载
  const load = async () => { clearTimeout(drop); if (lv || S.busy) return; S.fail = ''; stall = 0; seen = -1; S.busy = true; const p = S.p, l = L, t0 = performance.now(); let me; try { kit ??= await code(); if (S.p !== p || L !== l || !S.on) return;
      R ??= kit.roam({ c, ui, height: () => m.vw.h, exit: leave, name: () => tr(nameOf(S.p)), sheet: v => { if (v) wide.tuck(); } }); m.crisp?.(true); me = lv = new kit.Level(m.gl, { url: url(l), tex, worker, small: m.small, mid: [mid.x, 0, mid.z] }); me.onbvh = b => { if (lv === me) { solid = new kit.Solid(b); solid.plate = l.plate; } }; if (m.small) { me.post.samples = 2; me.post.smooth = true; } me.warm = { size: () => [m.vw.w, m.vw.h, m.gl.getPixelRatio()], eye: land, look, fov: free.fov }; S.busy = false; await me.load(); if (lv !== me) return; S.ready = true; api.ms = performance.now() - t0; }
    catch (e) { if (me ? lv === me : S.p === p && S.on) { S.fail = e.message || '下载失败'; lv?.dispose(); lv = solid = null; console.error('关卡没打开', e); } } finally { if (!me) S.busy = false; if (L !== l && S.on) load(); } };
  // 沙盘和关卡的换算：同一个点，两边只差平移、转角和大小
  const k = () => S.p.mesh.scale.x / L.R, turn = () => S.p.mesh.rotation.y + (L.yaw || 0) * D, toLevel = v => v.clone().sub(S.p.mesh.position).divideScalar(k()).applyAxisAngle(UP, -turn()).add(mid), toMap = v => v.clone().sub(mid).applyAxisAngle(UP, turn()).multiplyScalar(k()).add(S.p.mesh.position), TQ = new T.Quaternion();
  // 路线上的镜头，坐标用关卡的米。s = 0 就是地图镜头眼下的位置，所以接上去、退回来都不跳
  // lap：绕哪一边转到落地的方向。开始时定下来，等下载时慢慢转过正对面也不会突然换边
  const side = () => { const a = m.cur.az - turn(); S.lap = near0(a, az1) - a; };
  const path = (s, out) => { const cur = m.cur, d0 = m.cur.dist / k(), d = d0 * Math.pow(endD / d0, s), tg = toLevel(m.center()).lerp(look, smooth(0, .42, s)), pol = mix(mix(cur.pol, .92, smooth(0, .3, s)), pol1, smooth(.5, 1, s)), az = mix(cur.az - turn() + S.lap, az1, smooth(.04, .5, s)), sn = Math.sin(pol); out.p.set(tg.x + Math.sin(az) * sn * d, tg.y + Math.cos(pol) * d, tg.z + Math.cos(az) * sn * d); M4.lookAt(out.p, tg, UP); out.q.setFromRotationMatrix(M4); return out; };
  const A = { p: new T.Vector3(), q: new T.Quaternion(), fov: FOV }, P = { p: new T.Vector3(), q: new T.Quaternion() };
  // 等下载时推到哪里为止：不能钻进沙盘里。沿路线一点点试，碰到模型那一圈就停在前面
  const reach = () => { const p = S.p, q = { p: new T.Vector3(), q: new T.Quaternion() }; let ok = 0; for (let s = .02; s <= PEEK + 1e-6; s += .02) { const at = toMap(path(s, q).p); if (at.y < p.top + 6 && Math.hypot(at.x - p.x, at.z - p.z) < p.r * 1.15) break; ok = s; } return ok; };
  // 进入时地图的界面整个停用，按 Tab 也走不到；退出时恢复
  const shut = v => { for (const e of body.children) if (e !== ui && !/^(gl|ink)$/.test(e.id) && !/SCRIPT|STYLE/.test(e.tagName)) { if (v && !e.inert) { e.inert = true; e.dataset.dive = '1'; } else if (!v && e.dataset.dive) { e.inert = false; delete e.dataset.dive; } } };
  const begin = () => { if (S.on) return; S.on = true; S.near = S.going = false; S.s = S.v = S.t = 0; S.still = null; saveOff = { ...m.view }; m.view.off = m.view.down = 0; body.classList.add('dive'); shut(true); history.pushState({ ...history.state, dive: 1 }, ''); }; // 多记一笔历史：在关卡里按后退是回地图，不是离开网站
  addEventListener('popstate', () => { if (S.on && !history.state?.dive) leave(); });
  const end = () => { const p = S.p; m.crisp?.(false); S.on = S.near = S.going = S.walk = false; S.s = S.v = S.t = S.leaving = 0; S.still = null; body.classList.remove('dive', 'inside'); shut(false); if (saveOff) Object.assign(m.view, saveOff); m.goal.dist = Math.max(m.goal.dist, NEAR); if (home) { Object.assign(m.goal, home); home = null; m.move(quiet.matches ? 60 : 3); } if (p?.mesh) p.mesh.visible = p.show !== false; if (p?.base) p.base.visible = p.show !== false; rest(); push = 0; lean = NEAR; mute = true; clearTimeout(drop); if (S.ready && !m.small) drop = setTimeout(forget, 20000); else forget(); };
  // 减少动态效果：不飞，淡出、换地方、再淡入
  const swap = f => { if (cutting) return; cutting = true; veil.classList.add('on'); setTimeout(() => { f(); setTimeout(() => { veil.classList.remove('on'); cutting = false; }, 80); }, 220); };
  // 退出时回到哪里：进去之前地图停着的地方。已经贴得很近的，退远一点，看得见这座地标
  const keep = () => { home = { x: m.goal.x, z: m.goal.z, dist: Math.max(m.goal.dist, NEAR * 2.5), az: m.goal.az, pol: m.goal.pol }; };
  // 进去：先飞到地标跟前，同时下载。kept：回去的位置在滚轮那边已经记好了
  const go = (p, kept) => { if (S.on || !spec(p)) return; if (!kept) keep(); push = pull = 0; aimAt(p); begin(); m.go({ x: p.x, z: p.z, dist: Math.min(NEAR, m.goal.dist), pol: clamp(m.goal.pol, .9, 1.2) }, 2.4); m.goal.dist = Math.min(NEAR, lean); load(); }, there = () => m.cur.dist < NEAR * 1.15 && Math.hypot(m.cur.x - S.p.x, m.cur.z - S.p.z) < S.p.r * .4 && Math.abs(m.cur.pol - m.goal.pol) < .2;
  // 滚轮和双指都走这里。q<1 是放大；coast：触控板松手以后的惯性，不算在往里走。返回 true 表示这次由关卡接手，地图不用管
  let last = -1e9, push = 0, pull = 0, lean = NEAR, mute = false; // push：到底以后又放大了多少；pull：路上往回滚了多少；mute：刚退回来，剩下的余势不理
  const relax = () => { push = 0; if (lean < NEAR) { lean = NEAR; m.move(5); m.goal.dist = Math.max(NEAR, m.goal.dist); } };
  const probe = () => { m.move(); m.goal.dist = lean = quiet.matches ? NEAR : NEAR * (1 - LEAN * Math.min(1, push / PUSH)); };
  const zoom = (q, x, y, coast = false) => { const step = -Math.log(q), now = performance.now(), gap = now - last; last = now;
    if (mute) { if (gap < PAUSE) return true; mute = false; } if (S.walk || S.leaving || cutting) return true;
    if (S.on) { pull = Math.max(0, (gap > PAUSE ? 0 : pull) - step); if (pull > PULL) leave(); else if (step > 0 && S.fail && gap > PAUSE) load(); return true; }
    // 记下这一次连续放大之前地图停在哪里，退出时回到那里
    if (now - homeT > 900) keep(); homeT = now;
    if (step <= 0) { if (push + step <= 0) { relax(); return false; } push += step; probe(); return true; } const g = m.plane(x, y) || [m.goal.x, m.goal.z], p = askFor || hot(g) || hot([m.goal.x, m.goal.z]); if (!p) return false;
    if (m.goal.dist < 150) { const t = clamp(step * 2, 0, .5); m.goal.x += (p.x - m.goal.x) * t; m.goal.z += (p.z - m.goal.z) * t; }
    const room = Math.max(0, Math.log(m.goal.dist / NEAR)); if (step < room) return false; if (!coast) push += step - room;
    probe(); if (push >= PUSH) go(p, true); return true; };
  // 离开：从人在的地方升起来，沿来路退回沙盘，再回到进入前的地图位置。还在下载的马上停
  const leave = () => { if (!S.on || S.leaving || cutting) return; wide.tuck(); if (history.state?.dive) history.back(); pull = 0; if (!S.going) forget(); if (!S.s) { end(); return; } const away = () => { if (S.walk) { free.p.copy(R.eye); free.q.copy(R.q); free.fov = R.fov; R.stop(); S.bend = .5; S.v = 0; } else S.bend = .7; S.walk = false; }; if (quiet.matches) { swap(() => { away(); end(); }); return; } away(); S.leaving = S.s; S.from = [S.s, S.v]; S.still = null; S.t = 0; };
  const pts = new Map(); let two = null; const eat = e => { e.stopImmediatePropagation(); if (e.cancelable) e.preventDefault(); };
  // 触控板松手以后还会自己滚一阵：很密，而且一下比一下小。连着五下不见涨、比刚才最大的小了一成，就当是惯性。普通滚轮每格一样大，不会这样
  let was = 0, top = 0, down = 0, wheelAt = 0; const coasting = e => { const d = Math.abs(e.deltaY), now = e.timeStamp; if (e.deltaMode || now - wheelAt > 60) { was = top = d; down = 0; wheelAt = now; return false; } wheelAt = now; if (d > was * 1.05) { down = 0; top = d; } else down++; was = d; return down >= 5 && d < top * .9; };
  // 落地以后这几样都归 roam.mjs，它的监听排在后面，这里不能拦
  c.addEventListener('wheel', e => { if (S.walk) return; const q = Math.exp(clamp(e.deltaY * (e.deltaMode ? 32 : 1), -240, 240) * .0014); if (zoom(q, e.clientX, e.clientY, coasting(e))) eat(e); }, { capture: true, passive: false });
  c.addEventListener('dblclick', e => { if (!S.walk && zoom(.5, e.clientX, e.clientY)) eat(e); }, { capture: true });
  c.addEventListener('pointerdown', e => { if (S.walk) return; pts.set(e.pointerId, [e.clientX, e.clientY]); two = null; if (!S.on && pts.size === 2 && performance.now() - homeT > 900) { keep(); homeT = performance.now(); } if (S.on) { eat(e); try { c.setPointerCapture(e.pointerId); } catch {} } }, { capture: true });
  c.addEventListener('pointermove', e => { if (S.walk) return; const a = pts.get(e.pointerId); if (!a) { if (S.on) eat(e); return; } const dx = e.clientX - a[0], dy = e.clientY - a[1]; pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (pts.size === 2) { const [u, v] = [...pts.values()], d = Math.max(20, Math.hypot(u[0] - v[0], u[1] - v[1])), cx = (u[0] + v[0]) / 2, cy = (u[1] + v[1]) / 2; if (two && (S.on || push || d > two.d)) { if (zoom(two.d / d, cx, cy)) { eat(e); two = { d }; return; } } two = { d }; if (S.on) eat(e); return; }
    if (!S.on) return; eat(e); if (!S.going && !S.leaving) { m.goal.az -= dx * .005; m.goal.pol = clamp(m.goal.pol - dy * .004, .05, 1.35); } }, { capture: true });
  for (const n of ['pointerup', 'pointercancel']) c.addEventListener(n, e => { pts.delete(e.pointerId); two = null; }, { capture: true });
  addEventListener('keydown', e => { if (!S.on || R?.on || e.metaKey || e.ctrlKey || e.altKey || e.key === 'Tab' || /^F\d/.test(e.key) || /^(Enter| )$/.test(e.key) && ui.contains(document.activeElement)) return; if (e.key === 'Escape') leave(); eat(e); }, { capture: true });
  // 帧率不够就降一点清晰度
  const pace = { t: 0, n: 0, slow: 0, scale: 1, age: 0 }, govern = dt => { if (still || (pace.age += dt) < 3) return; pace.t += dt; pace.n++; if (pace.t < 1) return; const ms = pace.t / pace.n * 1000; pace.t = pace.n = 0; if (ms > 24) { if (++pace.slow > 1) { pace.slow = 0; pace.scale = Math.max(.5, pace.scale * clamp(Math.sqrt(18 / ms), .7, .88)); } } else pace.slow = 0; };
  // 每帧由地图引擎调用：先摆镜头，再决定画什么。返回 true 表示地图这帧不用画
  const pose = (cam, dt) => { if (!S.on) return; dt = Math.min(dt, .05);
    if (S.still != null) S.s = S.still;
    else if (S.leaving) { const T = BACK * clamp(Math.sqrt(S.leaving), .4, 1); S.t += dt / T; S.s = S.t >= 1 ? 0 : clamp(glide(S.from[0], S.from[1] * T, 0, S.t), 0, 1); }
    else if (!S.going) { if (!S.near) { if (!there()) return; S.near = true; side(); S.reach = quiet.matches ? 0 : reach(); }
      // 关卡还没好：往前慢慢推，越来越慢，同时绕着它转一点，不让画面僵住
      if (!quiet.matches) { S.v += ((S.reach - S.s) * CREEP - S.v) * (1 - Math.exp(-dt * 3)); S.s = clamp(S.s + S.v * dt, 0, S.reach); if (!still) m.goal.az += dt * .05; }
      if (S.ready) { if (quiet.matches) swap(() => { if (S.on && !S.leaving) { S.going = true; S.s = 1; } }); else { S.going = true; S.from = [S.s, S.v]; S.t = 0; m.goal.az = m.cur.az; } } }
    else if (S.s < 1) { S.t += dt / FLY; const s = S.t >= 1 ? 1 : clamp(glide(S.from[0], S.from[1] * FLY, 1, S.t), 0, 1); S.v = dt ? (s - S.s) / dt : S.v; S.s = s; }
    if (S.s === 1 && !S.walk) { S.walk = true; pts.clear(); wide.show(); R.start(solid, land, ...aim(land, look), { wheel: last, mid: [L.c[0], 0, L.c[1]], dome: [[L.deep ?? L.low, L.r], [L.top, L.r]], top: L.top, low: L.deep ?? L.low, deep: (L.deep ?? L.low) + 1, drop: 30, lift: 5 }, tales(S.p)); } if (S.leaving && S.t >= 1) { end(); return; } if (!S.s) return;
    if (S.walk) { R.frame(dt); A.p.copy(R.eye); A.p.y -= R.dip; A.q.copy(R.q); A.fov = R.fov; }
    else { path(S.s, P); const b = smooth(S.leaving ? S.bend : .7, 1, S.s); A.p.copy(P.p).lerp(free.p, b); if (S.leaving && S.bend < .7) A.p.y += 4 * b * (1 - b) * Math.min(10, L.roof ?? 10); A.q.copy(P.q).slerp(free.q, b); A.fov = mix(cam.fov, free.fov, b); }
    cam.position.copy(toMap(A.p)); cam.quaternion.copy(TQ.setFromAxisAngle(UP, turn())).multiply(A.q); if (!S.going) { cam.updateMatrixWorld(); return; }
    const v = lv.cam, h = A.p.distanceTo(look); v.position.copy(A.p); v.quaternion.copy(A.q); v.fov = A.fov; v.aspect = cam.aspect; v.view = cam.view ? { ...cam.view } : null; v.near = S.walk ? .08 : clamp(h * .02, .08, 4); v.far = Math.max(1200, lv.reach * 2.5 + h); v.updateProjectionMatrix();
    cam.near = Math.max(.02, v.near * k()); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); };
  const put = (e, zh) => { const t = tr(zh); if (e.textContent !== t) e.textContent = t; };
  // 下载时中间的进度。数字都是真的；还不知道总数时只写已经下了多少
  const report = () => { const q = lv?.stage() || { n: 0, got: 0, all: 0 }, slow = stall > 6 && q.n < 2; put(who, nameOf(S.p)); wait.classList.toggle('bad', !!S.fail); again.hidden = !S.fail;
    if (S.fail) { put(step, '没打开，可能是网断了'); put(size, '点“重试”，或再放大一次'); return; } arcs.forEach((a, i) => a.setAttribute('stroke-dasharray', `${i < q.n ? 94 : i > q.n || !q.all ? 0 : clamp(q.got / q.all, 0, 1) * 94} 300`));
    put(step, slow ? '网有点慢，还在下' : S.ready ? '准备好了' : STEPS[q.n]); put(size, q.n === 2 ? q.all ? `${Math.round(clamp(q.got / q.all, 0, 1) * 100)}%` : '' : q.all ? `${MB(Math.min(q.got, q.all))} / ${MB(q.all)} MB` : q.got ? MB(q.got) + ' MB' : ''); };
  const draw = dt => { const w = S.on && !S.going && !S.leaving; if (wait.hidden === w) wait.hidden = !w; if (w) report();
    askFor = !S.on && m.goal.dist <= NEAR * 1.02 && m.cur.dist < NEAR * 1.15 ? hot([m.cur.x, m.cur.z]) : null; ask.hidden = !askFor; if (askFor) { put(askName, tr`走进${nameOf(askFor)}`); put(askHow, input.touch ? '继续张开就进去，点这里也行' : '继续滚就进去，点这里也行'); ask.style.bottom = foot() + 'px'; ask.style.setProperty('--x', -m.view.off + 'px'); ask.style.setProperty('--p', clamp(push / PUSH, 0, 1)); }
    const inside = S.on && S.s > .45; body.classList.toggle('inside', inside); back.hidden = !inside || !!S.leaving; corner.hidden = back.hidden;
    if (!S.going || S.s <= 0) return false; const p = S.p;
    govern(dt); lv.size(m.vw.w, m.vw.h, m.gl.getPixelRatio() * pace.scale); const s = S.s, show = smooth(.0, .2, s), sky = S.walk ? 1 : smooth(.32, .5, s), open = smooth(.24, .5, s);
    lv.skyShow.value = sky; lv.post.fin.uniforms.alone.value = sky; lv.clipR.value = open >= 1 ? 1e6 : mix(L.R, lv.reach, open * open); lv.clipY.value = open >= 1 ? -1e6 : L.y0 - .03 * L.R - open * lv.reach;
    // 有屋顶的关卡：镜头在屋顶上面时把屋顶掀开，降到里面再盖回去。落地以后永远盖着
    const lid = L.roof && !S.walk ? Math.max(L.low + .3 + L.roof, L.eye[1] + 1.2) : 1e6; lv.clipT.value = A.p.y > lid ? lid : 1e6; lv.fogD.value = smooth(.3, .75, s) * lv.noFogD; lv.fogT.value = smooth(.2, .6, s) * lv.noFogH; lv.mir.on = s > .6;
    p.mesh.visible = show < .97 && p.show !== false; if (p.base) p.base.visible = show < .97; const full = sky > .999; if (!full) m.gl.render(m.scene, m.cam); else { m.gl.setRenderTarget(null); m.gl.setClearColor(0x05060c, 1); m.gl.clear(); } lv.render(lv.cam, show, dt); if (R?.shot.want) R.shot.took(m.gl.domElement); return true; };
  const api = { S, free, load, zoom, go, leave, pose, draw, path, has: p => !!levels[p?.lm], aimAt, get roam() { return R; }, get spec() { return L; }, get level() { return lv; }, get solid() { return solid; }, get home() { return home; }, pace, jump(s) { begin(); if (!S.near) side(); S.leaving = 0; S.near = S.going = true; S.s = s; S.still = s < 1 ? s : null; if (s < 1) { S.walk = false; R.stop(); } } };
  // 中途改主意没进去：已经下好的留 20 秒就清掉。很久没有一点进展的算失败
  m.frame.push(dt => { if (!S.on && lean < NEAR && pts.size < 2 && performance.now() - last > HOLD) relax(); if (lv && !S.on) { if ((idle += dt) > 20) forget(); } else idle = 0;
    if (lv && !S.ready) { const q = lv.got + lv.did; if (q !== seen) { seen = q; stall = 0; } else if ((stall += dt) > (lv.stage().n < 2 ? 25 : 90)) { S.fail = '太久没有进展'; lv.dispose(); lv = solid = null; } } });
  return api;
}
