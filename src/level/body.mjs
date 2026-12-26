// 在关卡里走和飞。只有物理，不管画面和输入，所以能在 node 里直接测。
//   走：身体是一根竖直的胶囊，膝盖以下不算墙，所以能上台阶；脚的高度由往下的射线决定。
//   跳：高 1.2 米，数值和做法照 Unity 官方的 Starter Assets（JumpHeight 1.2、Gravity -15、FallTimeout .15）：刚走出边缘的一小会儿还能跳，落地前一点点按下的也算数。
//   飞：镜头是一个小球。都贴墙滑，都出不了穹顶。
import { Vector3 } from 'three';
export const EYE = 1.62, R = .3, STEP = .48, SLOPE = .4;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), HOP = 1.2, PULL = 15, FALL = 20, LATE = .15, EARLY = .12, FAST = 40; // 跳多高；上升、下落时的重力；离地多久以内还能跳；提前多久按下也算；最快掉多快
export class Body {
  constructor(solid, spec) { Object.assign(this, { solid, spec, eye: new Vector3(), feet: new Vector3(), v: new Vector3(), fly: false, air: false, hopped: false, late: 0, want: 0, off: 0, safe: new Vector3(), a: new Vector3(), b: new Vector3(), t: new Vector3(), o: new Vector3() }); }
  put(x, y, z) { this.v.set(0, 0, 0); this.eye.set(x, y, z); this.air = this.hopped = false; this.late = this.want = this.off = 0; this.feet.set(x, y - EYE, z); const g = this.floor(this.feet, EYE - .1, 60); this.fly = g === null || y - g > EYE + .7; if (!this.fly) this.feet.y = g; this.safe.copy(this.feet); return this; }
  // 站在 p 会不会被夹住：头顶太矮、两边太窄，推也推不开
  wedged(p, y = p.y) { this.a.set(p.x, y + STEP + R, p.z); this.b.set(p.x, y + EYE - .12, p.z); return this.solid.capsule(this.a, this.b, R) === null || Math.hypot(this.a.x - p.x, this.a.z - p.z) > .12; }
  // 穹顶内侧的半径随高度变，按模型量出来的表查
  dome(y) { const T = this.spec.dome; let i = 1; while (i < T.length - 1 && y > T[i][0]) i++; const [a, ra] = T[i - 1], [b, rb] = T[i]; return ra + (rb - ra) * clamp((y - a) / (b - a), 0, 1); }
  fence(p) { const { mid, top } = this.spec, y = p.y; p.y = Math.min(p.y, top); const m = this.dome(p.y), dx = p.x - mid[0], dz = p.z - mid[2], r = Math.hypot(dx, dz); if (r > m) { p.x = mid[0] + dx * m / r; p.z = mid[2] + dz * m / r; } return r > m || y > top; }
  // p 下方能站的地面。太陡的跳过继续往下找；低于关卡底的不算地面
  floor(p, up, far) { let top = null; for (const [x, z] of FEET) { this.o.set(p.x + x * R, p.y + up, p.z + z * R); let left = far + up; for (let k = 0; k < 6 && left > 0; k++) { const h = this.solid.hit(this.o, DOWN, left); if (!h || h.point.y < this.spec.low) break; if (Math.abs(h.face.normal.y) > SLOPE) { if (top === null || h.point.y > top) top = h.point.y; break; } left -= h.distance + .01; this.o.y = h.point.y - .01; } if (x === 0 && z === 0 && top !== null && p.y - top < STEP) break; } return top; }
  // 一小步水平移动；走不了返回 false。edge 记下是不是被最外圈挡住的
  #try(dx, dz) { const f = this.t.copy(this.feet); f.x += dx; f.z += dz; for (let i = 0; i < 2; i++) { this.a.set(f.x, f.y + STEP + R, f.z); this.b.set(f.x, f.y + EYE - .12, f.z); const r = this.solid.capsule(this.a, this.b, R, true); if (r === null) return false; f.x = this.a.x; f.z = this.a.z; if (!r) break; }
    if (this.fence(f)) this.edge = true; const mx = f.x - this.feet.x, mz = f.z - this.feet.z, l = Math.hypot(mx, mz); if (l < 1e-5) return false; if (l > .4) return false;
    this.o.set(mx / l, 0, mz / l); for (const h of [STEP + .1, 1, EYE]) { this.a.set(this.feet.x, this.feet.y + h, this.feet.z); if (this.solid.hit(this.a, this.o, l + .05)) return false; }
    const g = this.floor(f, STEP, this.spec.drop); if (g === null) return false; if (g > f.y && this.solid.hit(this.a.set(f.x, f.y + STEP, f.z), UP, EYE - STEP + .1 + g - f.y)) return false;
    if (Math.abs(g - f.y) > .01 && this.wedged(f, g)) return false; // 换了高度，那里也得站得下，不然进去就动不了
    this.feet.x = f.x; this.feet.z = f.z; this.g = g; return true; }
  jump() { if (!this.fly) this.want = EARLY; }
  // 起飞：先往上带一下，离开地面。收起：从这里掉下去；下面没有站得下的地方就不收，返回 false
  soar(on) { if (on === this.fly) return true; if (on) { this.fly = true; this.air = this.hopped = false; this.want = 0; this.v.y = Math.max(0, this.v.y) + 4; return true; }
    const g = this.floor(this.feet, EYE - .05, this.spec.drop + 200); if (g === null || this.wedged(this.feet, g)) return false; this.fly = false; this.air = this.hopped = true; this.v.y = this.off = 0; return true; }
  // wish：想要的速度（米每秒，世界坐标），飞的时候 y 也算；rise：-1 降、0、1 升
  step(dt, wish, rise = 0) { this.edge = false; const v = this.v, moving = wish.x || wish.z || this.fly && wish.y || rise, k = 1 - Math.exp(-dt * (moving ? 9 : 12));
    if (rise > 0 && !this.fly) this.soar(true);
    this.late = this.air ? this.late + dt : 0; if (this.want > 0 && !this.fly) { if (!this.hopped && this.late < LATE) { v.y = Math.sqrt(2 * PULL * HOP); this.air = this.hopped = true; this.want = 0; } else this.want -= dt; }
    v.x += (wish.x - v.x) * k; v.z += (wish.z - v.z) * k; if (!moving && Math.hypot(v.x, v.z) < .02) v.x = v.z = 0;
    if (this.fly) { v.y += ((wish.y || 0) + rise * this.spec.lift * (this.fast ? 2 : 1) - v.y) * k; if (Math.abs(v.y) < .01 && !rise) v.y = 0; const a = this.eye, was = a.clone(), to = a.clone().addScaledVector(v, dt); this.edge = this.fence(to); const n = this.solid.move(a, to, R + .05); this.fence(n);
      this.feet.set(n.x, n.y - EYE, n.z); const g = this.floor(this.feet, EYE - .05, this.spec.drop + 200), down = rise < 0 || wish.y < -.35 * Math.hypot(wish.x, wish.y, wish.z); /* 往下看着飞才落地，平着贴地飞不算 */
      if (g === null) n.y = Math.max(n.y, Math.min(was.y, this.spec.deep)); else if (n.y < g + EYE) { const head = this.t.set(n.x, g + EYE, n.z), free = head.y < this.spec.top && Math.hypot(n.x - this.spec.mid[0], n.z - this.spec.mid[2]) < this.dome(head.y) && !this.solid.hit(n, UP, g + EYE - n.y + R); if (down && free && !this.#cross(was, n) && !this.wedged(n, g)) { this.fly = this.air = this.hopped = false; v.y = 0; this.feet.y = g; this.safe.set(n.x, g, n.z); a.x = n.x; a.z = n.z; a.y = n.y; return this.#settle(dt); } if (free) n.y += (g + EYE - n.y) * (1 - Math.exp(-dt * 14)); }
      // 最后的位置要在穹顶里，而且和原来的在墙的同一侧，否则这一帧不动
      this.fence(n); if (this.#cross(was, n)) n.copy(was);
      if (dt > 0) { for (const c of 'xz') { const real = (n[c] - was[c]) / dt; if (Math.abs(real) < Math.abs(v[c])) v[c] = v[c] * .5 + real * .5; } } a.copy(n); this.feet.y = n.y - EYE; return; }
    let dx = v.x * dt, dz = v.z * dt; const L = Math.hypot(dx, dz), n = Math.max(1, Math.ceil(L / .14)); this.g = undefined;
    if (L > 1e-5) { dx /= n; dz /= n; let stuck = 0; for (let i = 0; i < n; i++) { let ok = this.#try(dx, dz); if (!ok) for (const w of SLIDE) { const c = Math.cos(w), s = Math.sin(w); if (ok = this.#try((dx * c - dz * s) * c, (dx * s + dz * c) * c)) break; } if (ok) this.#drop(0); else stuck++; } if (stuck === n) { v.x *= .5; v.z *= .5; if (!this.air && this.wedged(this.feet)) this.feet.copy(this.safe); } else if (!this.air && !this.wedged(this.feet)) this.safe.copy(this.feet); }
    this.#drop(dt); this.eye.x = this.feet.x; this.eye.z = this.feet.z; this.#settle(dt); }
  #cross(a, b) { const d = this.t.copy(b).sub(a), l = d.length(); return l > 1e-6 && !!this.solid.hit(a, d.divideScalar(l), l); }
  // 落脚：小落差直接踩下去，大落差掉下去。往上跳的时候不落脚，碰到头就停
  #drop(dt) { const f = this.feet, v = this.v, g = this.floor(f, STEP, this.spec.drop + 200);
    if (this.air && v.y > 0) { if (dt) { const top = Math.max(f.y + EYE, this.eye.y), to = Math.max(f.y + v.y * dt - PULL * dt * dt / 2, g ?? -1e9), h = this.solid.hit(this.a.set(f.x, top, f.z), UP, to - f.y + .15); v.y -= PULL * dt; if (h) v.y = 0; f.y = h ? Math.min(to, f.y + Math.max(0, h.distance - .15)) : to; } return; }
    if (g === null) return; const h = f.y - g; if (h < STEP && !(this.air && h > .02)) { this.#land(g); return; } if (!dt) return;
    this.air = true; v.y = Math.max(-FAST, v.y - FALL * dt); let y = Math.max(g, f.y + v.y * dt); const s = this.solid.hit(this.a.set(f.x, f.y + EYE, f.z), DOWN, f.y + EYE - y);
    // 半空碰到很陡的坡：站不住，顺着坡往外滑；夹在里面滑不动，就改成飞，免得困住
    if (s && s.point.y > g + .02 && Math.abs(s.face.normal.y) <= SLOPE) { const n = s.face.normal, k = Math.sign(n.y) || 1, l = Math.hypot(n.x, n.z) || 1, d = Math.min(.3, 5 * dt); y = Math.min(f.y, Math.max(y, s.point.y)); v.y = Math.max(v.y, -4); if (this.#try(n.x * k / l * d, n.z * k / l * d)) this.jam = 0; else if ((this.jam = (this.jam || 0) + dt) > .5) { this.jam = 0; this.soar(true); return; } }
    f.y = y; if (f.y <= g + 1e-4) this.#land(g); }
  #land(g) { this.feet.y = g; this.air = this.hopped = false; this.v.y = 0; }
  // 眼睛的高度跟着脚走，上下台阶时抹平。off：起跳那一刻还没抹平的那一点，在空中接着抹，不会一下跳过去
  #settle(dt) { const y = this.feet.y + EYE; if (this.air) { this.off *= Math.exp(-dt * 13); this.eye.y = y + this.off; return; } this.eye.y = clamp(this.eye.y + (y - this.eye.y) * (1 - Math.exp(-dt * 13)), y - .75, y + .9); this.off = this.eye.y - y; }
}
const DOWN = new Vector3(0, -1, 0), UP = new Vector3(0, 1, 0), FEET = [[0, 0], [.75, 0], [-.75, 0], [0, .75], [0, -.75]], SLIDE = [.35, -.35, .8, -.8, 1.2, -1.2, 1.45, -1.45];
