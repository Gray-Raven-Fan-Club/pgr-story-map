// 从地图一直放大到关卡里：一条连续的镜头路线。这里只管地图和落地之前；落地以后全部交给 roam.mjs。
//   s = 0  还在地图上，距离正好是地图能放到的最近处
//   0→.25 沙盘原地换成同一块关卡；.25→.6 关卡铺开、天空出来，地图退出画面；.6→1 降到人的高度
//   s = 1  关卡层：地图的滚轮、拖动、按键、按钮都不起作用，只有“回地图”和 Esc 能退出
// levels.json 按沙盘编号写着：scene 关卡，mid、R、y0、yaw 沙盘是从关卡哪里切的，eye、look 落地点，c、r、low、top、roof 能走能飞的范围。
import * as T from 'three';
import { fullBtn } from '../shared/shell.mjs';
const FOV = 55, D = Math.PI / 180, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, t) => a + (b - a) * t, smooth = (a, b, t) => (t = clamp((t - a) / (b - a), 0, 1), t * t * (3 - 2 * t)), near0 = (a, b) => b + Math.atan2(Math.sin(a - b), Math.cos(a - b));
export function enter(m, c, { levels, url, tex, worker, still = false, body = document.body, code = () => import('./inside.mjs') }) {
  const NEAR = m.board ? 45 : 60, UP = new T.Vector3(0, 1, 0), M4 = new T.Matrix4(), quiet = matchMedia('(prefers-reduced-motion: reduce)'), V = a => new T.Vector3(...a);
  const S = { s: 0, goal: 0, walk: false, want: 0, ready: false, fail: '', on: false, leaving: 0, p: null }; let idle = 0, L = null, kit = null, lv = null, solid = null, R = null, saveOff = null, t0 = 0, home = null, homeT = 0, cutting = false, stall = 0, seen = -1, drop = 0, heading = null;
  const ui = document.createElement('div'); ui.id = 'dive'; ui.innerHTML = '<div class="veil"></div><div class="wait" role="status" hidden><i></i><span></span></div><button class="back" hidden>回地图</button>'; body.append(ui); const [veil, wait, back] = ui.children, wideBtn = fullBtn('full') || document.createElement('i'); ui.append(wideBtn); const bar = wait.firstChild, txt = wait.lastChild;
  // 正在换到另一处的，等换完再进，免得进错关卡
  const spec = p => p && !p.turning && p.show !== false && p.mesh && levels[p.lm], hot = g => { let best = null, bd = 1.8; for (const p of m.places) if (spec(p)) { const d = Math.hypot(g[0] - p.x, g[1] - p.z) / p.r; if (d < bd) { bd = d; best = p; } } return best; };
  let look, land, mid, endD, pol1, az1; const free = { p: new T.Vector3(), q: new T.Quaternion(), fov: FOV }, aim = (a, b) => { const d = b.clone().sub(a).normalize(); return [Math.atan2(-d.x, -d.z), Math.asin(d.y)]; }, rest = () => { free.p.copy(land); free.q.setFromRotationMatrix(M4.lookAt(land, look, UP)); free.fov = FOV; };
  const forget = () => { clearTimeout(drop); lv?.dispose(); lv = solid = null; S.ready = false; S.fail = ''; };
  const aimAt = p => { if (S.p === p && L === levels[p.lm]) return; forget(); S.p = p; L = levels[p.lm]; mid = new T.Vector3(L.mid[0], L.y0, L.mid[1]); look = V(L.look); land = V(L.eye); endD = land.distanceTo(look); pol1 = Math.acos(clamp((land.y - look.y) / endD, -1, 1)); az1 = Math.atan2(land.x - look.x, land.z - look.z); rest(); };
  // 下载：走到这里说明真的放大到底了。失败以后再放大一次就重来
  const load = async () => { clearTimeout(drop); if (lv || S.busy) return; S.fail = ''; stall = 0; seen = -1; S.busy = true; const p = S.p, l = L; t0 = performance.now(); let me; try { kit ??= await code(); if (S.p !== p || L !== l) return;
      R ??= kit.roam({ c, ui, touch: () => m.touch, height: () => m.vw.h, exit: leave }); me = lv = new kit.Level(m.gl, { url: url(l), tex, worker, small: m.small, mid: [mid.x, 0, mid.z] }); me.onbvh = b => { if (lv === me) { solid = new kit.Solid(b); solid.plate = l.plate; } }; if (m.small) me.post.samples = 2; me.warm = { size: () => [m.vw.w, m.vw.h, m.gl.getPixelRatio()], eye: land, look, fov: FOV }; S.busy = false; await me.load(); if (lv !== me) return; S.ready = true; api.ms = performance.now() - t0; if (S.want) { S.goal = Math.max(S.goal, S.want); S.want = 0; if (quiet.matches) jumpIn(); } }
    catch (e) { if (me ? lv === me : S.p === p) { S.fail = e.message || '下载失败'; lv?.dispose(); lv = solid = null; console.error('关卡没打开', e); } } finally { S.busy = false; if (L !== l && (S.on || heading)) load(); } };
  // 沙盘和关卡的换算：同一个点，两边只差平移、转角和大小
  const k = () => S.p.mesh.scale.x / L.R, turn = () => S.p.mesh.rotation.y + (L.yaw || 0) * D, toLevel = v => v.clone().sub(S.p.mesh.position).divideScalar(k()).applyAxisAngle(UP, -turn()).add(mid), toMap = v => v.clone().sub(mid).applyAxisAngle(UP, turn()).multiplyScalar(k()).add(S.p.mesh.position), TQ = new T.Quaternion();
  const LEN = () => Math.max(1, Math.log((S.d0 || NEAR) / k() / endD));
  // 路线上的镜头，坐标用关卡的米
  const path = (s, out) => { const cur = m.cur, d0 = (S.d0 || NEAR) / k(), d = d0 * Math.pow(endD / d0, s), tg = toLevel(m.center()).lerp(look, smooth(0, .42, s)), pol = mix(mix(cur.pol, .92, smooth(0, .3, s)), pol1, smooth(.5, 1, s)), az = mix(near0(cur.az - turn(), az1), az1, smooth(.04, .5, s)), sn = Math.sin(pol); out.p.set(tg.x + Math.sin(az) * sn * d, tg.y + Math.cos(pol) * d, tg.z + Math.cos(az) * sn * d); M4.lookAt(out.p, tg, UP); out.q.setFromRotationMatrix(M4); return out; };
  const A = { p: new T.Vector3(), q: new T.Quaternion(), fov: FOV }, P = { p: new T.Vector3(), q: new T.Quaternion() };
  // 进入时地图的界面整个停用，按 Tab 也走不到；退出时恢复
  const shut = v => { for (const e of body.children) if (e !== ui && !/^(gl|ink)$/.test(e.id) && !/SCRIPT|STYLE/.test(e.tagName)) { if (v && !e.inert) { e.inert = true; e.dataset.dive = '1'; } else if (!v && e.dataset.dive) { e.inert = false; delete e.dataset.dive; } } };
  const begin = () => { if (S.on) return; S.on = true; S.d0 = Math.max(20, m.cur.dist); saveOff = { ...m.view }; body.classList.add('dive'); shut(true); };
  const end = () => { const p = S.p; S.on = false; S.s = S.goal = S.want = S.leaving = 0; S.walk = false; body.classList.remove('dive', 'inside'); shut(false); if (saveOff) Object.assign(m.view, saveOff); m.goal.dist = Math.max(m.goal.dist, NEAR); if (home) { Object.assign(m.goal, home); home = null; m.move(quiet.matches ? 60 : 3); } if (p?.mesh) p.mesh.visible = p.show !== false; if (p?.base) p.base.visible = p.show !== false; rest(); clearTimeout(drop); drop = setTimeout(forget, m.small ? 0 : 20000); };
  // 减少动态效果：不飞，淡出、换地方、再淡入
  const swap = f => { if (cutting) return; cutting = true; veil.classList.add('on'); setTimeout(() => { f(); setTimeout(() => { veil.classList.remove('on'); cutting = false; }, 80); }, 220); }, jumpIn = () => swap(() => { if (S.on) S.s = S.goal = 1; }), keep = () => { home = { x: m.goal.x, z: m.goal.z, dist: clamp(m.goal.dist, NEAR * 1.5, 900), az: m.goal.az, pol: m.goal.pol }; };
  // 滚轮和双指都走这里。q<1 是放大。返回 true 表示这次由关卡接手，地图不用管
  const zoom = (q, x, y) => { const step = -Math.log(q);
    // 正在飞过去时继续放大：别取消，失败了就趁这次重下
    if (heading && !S.on && step > 0) { if (S.fail) load(); return true; } heading = null;
    if (S.walk || S.leaving || cutting) return true;
    if (S.on) { if (S.goal === 1) return true; S.goal = clamp(S.goal + step / LEN(), 0, 1); if (S.goal > .8 && step > 0) S.goal = 1; if (!S.ready) { S.goal = 0; if (step > 0) { S.want ||= .22; load(); } else S.want = 0; } if (S.goal <= 0 && step < 0 && S.s < .02) { home = null; end(); m.goal.dist *= q; m.move(); } return true; }
    // 记下这一次连续放大之前地图停在哪里，退出时回到那里
    const now = performance.now(); if (now - homeT > 900) keep(); homeT = now;
    if (step <= 0) return false; const g = m.plane(x, y) || [m.goal.x, m.goal.z], p = hot(g) || hot([m.goal.x, m.goal.z]); if (!p) return false;
    if (m.goal.dist < 150) { const t = clamp(step * 2, 0, .5); m.goal.x += (p.x - m.goal.x) * t; m.goal.z += (p.z - m.goal.z) * t; }
    if (m.goal.dist * q > NEAR) return false; m.goal.dist = NEAR; m.move(); if (m.cur.dist > NEAR * 1.12) return true; aimAt(p); load(); begin(); if (S.ready) { S.goal = clamp(S.goal + step / LEN(), .02, 1); if (quiet.matches) jumpIn(); } else S.want = .22; return true; };
  // 卡片上的按钮：先飞到地标跟前，再一路进去
  const go = p => { if (S.on || !spec(p)) return; keep(); heading = p; m.go({ x: p.x, z: p.z, dist: NEAR, pol: Math.max(m.goal.pol, .9) }, 3.2); aimAt(p); load(); };
  // 离开：从人在的地方升起来，沿来路退回沙盘，再回到进入前的地图位置
  const leave = () => { if (!S.on || S.leaving || cutting) return; const go = () => { if (S.walk) { free.p.copy(R.eye); free.q.copy(R.q); free.fov = R.fov; R.stop(); } S.walk = false; }; if (quiet.matches) { swap(() => { go(); S.s = S.goal = 0; if (!S.ready) end(); }); return; } go(); if (!S.ready || S.s < .05) { S.goal = S.want = 0; if (!S.ready) end(); return; } S.leaving = S.s; S.goal = 0; S.t = 0; };
  back.onclick = leave;
  const pts = new Map(); let two = null; const eat = e => { e.stopImmediatePropagation(); if (e.cancelable) e.preventDefault(); };
  // 落地以后这几样都归 roam.mjs，它的监听排在后面，这里不能拦
  c.addEventListener('wheel', e => { if (S.walk) return; const q = Math.exp(clamp(e.deltaY * (e.deltaMode ? 32 : 1), -240, 240) * .0014); if (zoom(q, e.clientX, e.clientY)) eat(e); }, { capture: true, passive: false });
  c.addEventListener('dblclick', e => { if (!S.walk && zoom(.5, e.clientX, e.clientY)) eat(e); }, { capture: true });
  c.addEventListener('pointerdown', e => { if (S.walk) return; heading = null; pts.set(e.pointerId, [e.clientX, e.clientY]); two = null; if (S.on) { eat(e); try { c.setPointerCapture(e.pointerId); } catch {} } }, { capture: true });
  c.addEventListener('pointermove', e => { if (S.walk) return; const a = pts.get(e.pointerId); if (!a) { if (S.on) eat(e); return; } const dx = e.clientX - a[0], dy = e.clientY - a[1]; pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (pts.size === 2) { const [u, v] = [...pts.values()], d = Math.max(20, Math.hypot(u[0] - v[0], u[1] - v[1])), cx = (u[0] + v[0]) / 2, cy = (u[1] + v[1]) / 2; if (two && (S.on || d > two.d)) { if (zoom(two.d / d, cx, cy)) { eat(e); two = { d }; return; } } two = { d }; if (S.on) eat(e); return; }
    if (!S.on) return; eat(e); if (S.s < .5 && !S.leaving) { m.goal.az -= dx * .005; m.goal.pol = clamp(m.goal.pol - dy * .004, .05, 1.35); m.move(12); } }, { capture: true });
  for (const n of ['pointerup', 'pointercancel']) c.addEventListener(n, e => { pts.delete(e.pointerId); two = null; }, { capture: true });
  addEventListener('keydown', e => { if (!S.on || R?.on || e.metaKey || e.ctrlKey || e.altKey || e.key === 'Tab' || /^F\d/.test(e.key) || /^(Enter| )$/.test(e.key) && document.activeElement === back) return; const n = e.key; if (n === 'Escape') leave(); else if (n === '+' || n === '=') zoom(.6, m.vw.w / 2, m.vw.h / 2); else if (n === '-') zoom(1.65, m.vw.w / 2, m.vw.h / 2); eat(e); }, { capture: true });
  // 帧率不够就降一点清晰度
  const pace = { t: 0, n: 0, slow: 0, scale: 1, age: 0 }, govern = dt => { if (still || (pace.age += dt) < 3) return; pace.t += dt; pace.n++; if (pace.t < 1) return; const ms = pace.t / pace.n * 1000; pace.t = pace.n = 0; if (ms > 24) { if (++pace.slow > 2) { pace.slow = 0; if (pace.scale > .55) pace.scale *= .85; } } else pace.slow = 0; };
  // 每帧由地图引擎调用：先摆镜头，再决定画什么。返回 true 表示地图这帧不用画
  const pose = (cam, dt) => { if (!S.on) return; if (!S.ready) { S.s = 0; return; }
    if (S.leaving) { S.t += dt / 2.6; S.s = S.leaving * (1 - smooth(0, 1, S.t)); } else { S.s += (S.goal - S.s) * (1 - Math.exp(-dt * (S.goal === 1 ? 3 : 5))); if (Math.abs(S.goal - S.s) < 2e-3) S.s = S.goal; }
    if (S.s === 1 && !S.walk) { S.walk = true; pts.clear(); R.start(solid, land, ...aim(land, look), { mid: [L.c[0], 0, L.c[1]], dome: [[L.deep ?? L.low, L.r], [L.top, L.r]], top: L.top, low: L.deep ?? L.low, deep: (L.deep ?? L.low) + 1, drop: 30, lift: 5 }); } if (S.s <= 0 && S.goal === 0) { end(); return; }
    m.view.off = m.view.down = 0;
    if (S.walk) { R.frame(dt); A.p.copy(R.eye); A.q.copy(R.q); A.fov = R.fov; }
    else { path(S.s, P); const b = smooth(S.leaving ? .5 : .7, 1, S.s); A.p.copy(P.p).lerp(free.p, b); if (S.leaving) A.p.y += 4 * b * (1 - b) * Math.min(10, L.roof ?? 10); A.q.copy(P.q).slerp(free.q, b); A.fov = mix(cam.fov, free.fov, b); }
    const v = lv.cam, h = A.p.distanceTo(look); v.position.copy(A.p); v.quaternion.copy(A.q); v.fov = A.fov; v.aspect = cam.aspect; v.view = cam.view ? { ...cam.view } : null; v.near = S.walk ? .08 : clamp(h * .02, .08, 4); v.far = Math.max(1200, lv.reach * 2.5 + h); v.updateProjectionMatrix();
    cam.position.copy(toMap(A.p)); cam.quaternion.copy(TQ.setFromAxisAngle(UP, turn())).multiply(A.q); cam.near = Math.max(.02, v.near * k()); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); };
  const draw = dt => { const w = S.on && !S.ready || heading && !S.ready; wait.hidden = !w; if (w) { const q = lv ? lv.progress() : 0; bar.style.setProperty('--p', q); txt.textContent = S.fail ? '没打开，再放大一次重试' : q < 1 ? `正在打开关卡 ${Math.round(q * 100)}%` : '正在布置场景'; }
    const inside = S.on && S.s > .45; body.classList.toggle('inside', inside); back.hidden = !S.on || !!S.leaving || S.ready && !inside; wideBtn.hidden = back.hidden;
    if (!S.on || !S.ready || S.s <= 0) return false; const p = S.p;
    govern(dt); lv.size(m.vw.w, m.vw.h, m.gl.getPixelRatio() * pace.scale); const s = S.s, show = smooth(.0, .2, s), sky = S.walk ? 1 : smooth(.32, .5, s), open = smooth(.24, .5, s);
    lv.skyShow.value = sky; lv.post.fin.uniforms.alone.value = sky; lv.clipR.value = open >= 1 ? 1e6 : mix(L.R, lv.reach, open * open); lv.clipY.value = open >= 1 ? -1e6 : L.y0 - .03 * L.R - open * lv.reach;
    // 有屋顶的关卡：镜头在屋顶上面时把屋顶掀开，降到里面再盖回去。落地以后永远盖着
    const lid = L.roof && !S.walk ? Math.max(L.low + .3 + L.roof, L.eye[1] + 1.2) : 1e6; lv.clipT.value = A.p.y > lid ? lid : 1e6; lv.fogD.value = smooth(.3, .75, s) * lv.noFogD; lv.fogT.value = smooth(.2, .6, s) * lv.noFogH; lv.mir.on = s > .6;
    p.mesh.visible = show < .97 && p.show !== false; if (p.base) p.base.visible = show < .97; const full = sky > .999; if (!full) m.gl.render(m.scene, m.cam); else { m.gl.setRenderTarget(null); m.gl.setClearColor(0x05060c, 1); m.gl.clear(); } lv.render(lv.cam, show, dt); return true; };
  const api = { S, free, load, zoom, go, leave, pose, draw, path, has: p => !!levels[p?.lm], aimAt, get roam() { return R; }, get spec() { return L; }, get level() { return lv; }, get solid() { return solid; }, get home() { return home; }, pace, jump(s) { begin(); S.leaving = 0; S.s = S.goal = s; if (s < 1) { S.walk = false; R.stop(); } } };
  m.frame.push(dt => { if (heading && !heading.turning && !S.on && m.cur.dist < NEAR * 1.15 && Math.hypot(m.cur.x - heading.x, m.cur.z - heading.z) < heading.r * .4) { const p = heading; heading = null; if (S.p === p) { aimAt(p); begin(); S.want = 1; if (S.ready) { S.goal = 1; S.want = 0; if (quiet.matches) jumpIn(); } else load(); } }
    // 中途改主意没进去：已经下好的留 20 秒就清掉
    if (lv && !S.on && !heading) { if ((idle += dt) > 20) forget(); } else idle = 0;
    if (lv && !S.ready) { const q = lv.progress(); if (q !== seen) { seen = q; stall = 0; } else if ((stall += dt) > (q < 1 ? 25 : 90)) { S.fail = '太久没有进展'; lv.dispose(); lv = solid = null; } } });
  return api;
}
