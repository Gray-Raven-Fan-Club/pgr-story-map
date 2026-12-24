// 在关卡里走和飞。只有物理，不管画面和输入，所以能在 node 里直接测。
//   走：身体是一根竖直的胶囊，膝盖以下不算墙，所以能上台阶；脚的高度由往下的射线决定。
//   飞：镜头是一个小球。两种都贴墙滑，都出不了穹顶。
import { Vector3 } from 'three';
export const EYE = 1.62, R = .3, STEP = .48, SLOPE = .4;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export class Body {
  constructor(solid, spec) { Object.assign(this, { solid, spec, eye: new Vector3(), feet: new Vector3(), v: new Vector3(), fly: false, air: false, safe: new Vector3(), a: new Vector3(), b: new Vector3(), t: new Vector3(), o: new Vector3() }); }
  put(x, y, z) { this.v.set(0, 0, 0); this.eye.set(x, y, z); this.air = false; this.feet.set(x, y - EYE, z); const g = this.floor(this.feet, EYE - .1, 60); this.fly = g === null || y - g > EYE + .7; if (!this.fly) this.feet.y = g; this.safe.copy(this.feet); return this; }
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
  // wish：想要的速度（米每秒，世界坐标）；rise：-1 降、0、1 升；shove：这一帧额外的位移（双指张合用）
  step(dt, wish, rise = 0, shove = null) { this.edge = false; const v = this.v, moving = wish.x || wish.z || rise, k = 1 - Math.exp(-dt * (moving ? 9 : 12));
    if (rise > 0 && !this.fly) { this.fly = true; v.y = 0; } if (shove && Math.abs(shove.y) > .55 * shove.length() && shove.y > 0) this.fly = true;
    v.x += (wish.x - v.x) * k; v.z += (wish.z - v.z) * k; if (!moving && Math.hypot(v.x, v.z) < .02) v.x = v.z = 0;
    if (this.fly) { v.y += (rise * this.spec.lift * (this.fast ? 2 : 1) - v.y) * k; if (Math.abs(v.y) < .01 && !rise) v.y = 0; const a = this.eye, was = a.clone(), to = a.clone().addScaledVector(v, dt); if (shove) to.add(shove); this.edge = this.fence(to); const n = this.solid.move(a, to, R + .05); this.fence(n);
      this.feet.set(n.x, n.y - EYE, n.z); const g = this.floor(this.feet, EYE - .05, this.spec.drop + 200), down = n.y < was.y - 1e-5 || rise < 0;
      if (g === null) n.y = Math.max(n.y, Math.min(was.y, this.spec.deep)); else if (n.y < g + EYE) { const head = this.t.set(n.x, g + EYE, n.z), free = head.y < this.spec.top && Math.hypot(n.x - this.spec.mid[0], n.z - this.spec.mid[2]) < this.dome(head.y) && !this.solid.hit(n, UP, g + EYE - n.y + R); if (down && free && !this.#cross(was, n) && !this.wedged(n, g)) { this.fly = false; this.air = false; v.y = 0; this.feet.y = g; this.safe.set(n.x, g, n.z); a.x = n.x; a.z = n.z; a.y = n.y; return this.#settle(dt); } if (free) n.y += (g + EYE - n.y) * (1 - Math.exp(-dt * 14)); }
      // 最后的位置要在穹顶里，而且和原来的在墙的同一侧，否则这一帧不动
      this.fence(n); if (this.#cross(was, n)) n.copy(was);
      if (dt > 0) { for (const c of 'xz') { const real = (n[c] - was[c] - (shove?.[c] || 0)) / dt; if (Math.abs(real) < Math.abs(v[c])) v[c] = v[c] * .5 + real * .5; } } a.copy(n); this.feet.y = n.y - EYE; return; }
    let dx = v.x * dt + (shove?.x || 0), dz = v.z * dt + (shove?.z || 0); const L = Math.hypot(dx, dz), n = Math.max(1, Math.ceil(L / .14)); this.g = undefined;
    if (L > 1e-5) { dx /= n; dz /= n; let stuck = 0; for (let i = 0; i < n; i++) { let ok = this.#try(dx, dz); if (!ok) for (const w of SLIDE) { const c = Math.cos(w), s = Math.sin(w); if (ok = this.#try((dx * c - dz * s) * c, (dx * s + dz * c) * c)) break; } if (ok) this.#drop(0); else stuck++; } if (stuck === n) { v.x *= .5; v.z *= .5; if (!this.air && this.wedged(this.feet)) this.feet.copy(this.safe); } else if (!this.air && !this.wedged(this.feet)) this.safe.copy(this.feet); }
    this.#drop(dt); this.eye.x = this.feet.x; this.eye.z = this.feet.z; this.#settle(dt); }
  #cross(a, b) { const d = this.t.copy(b).sub(a), l = d.length(); return l > 1e-6 && !!this.solid.hit(a, d.divideScalar(l), l); }
  // 落脚：小落差直接踩下去，大落差掉下去
  #drop(dt) { const g = this.floor(this.feet, STEP, 80); if (g === null) return; const h = this.feet.y - g; if (h < STEP && !(this.air && h > .02)) { this.feet.y = g; this.air = false; this.v.y = 0; } else if (dt) { this.air = true; this.v.y = Math.max(-16, this.v.y - 20 * dt); this.feet.y = Math.max(g, this.feet.y + this.v.y * dt); if (this.feet.y <= g + 1e-4) { this.air = false; this.v.y = 0; } } }
  // 眼睛的高度跟着脚走，上下台阶时抹平
  #settle(dt) { const y = this.feet.y + EYE; this.eye.y = this.air ? y : this.eye.y + (y - this.eye.y) * (1 - Math.exp(-dt * 13)); this.eye.y = clamp(this.eye.y, y - .75, y + .9 + (this.air ? 9 : 0)); }
}
const DOWN = new Vector3(0, -1, 0), UP = new Vector3(0, 1, 0), FEET = [[0, 0], [.75, 0], [-.75, 0], [0, .75], [0, -.75]], SLIDE = [.35, -.35, .8, -.8, 1.2, -1.2, 1.45, -1.45];
