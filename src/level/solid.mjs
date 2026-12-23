// 碰撞：three-mesh-bvh（MIT）。只做两件事：脚下多高、镜头小球不进墙。
import { BufferGeometry, BufferAttribute, Ray, Vector3, Sphere, Box3, Line3, DoubleSide } from 'three';
import { MeshBVH } from 'three-mesh-bvh';
export class Solid {
  constructor({ s, pos }) { const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(pos, 3)); this.bvh = MeshBVH.deserialize(s, g, { setIndex: true }); this.ray = new Ray(); this.t = new Vector3(); this.ball = new Sphere(); }
  // plate：游戏里能站、但没有画出来的地板 [x0, x1, z0, z1, 高度]
  hit(o, d, far = 1e3) { this.ray.origin.copy(o); this.ray.direction.copy(d); const h = this.bvh.raycastFirst(this.ray, DoubleSide, 0, far), p = this.plate; if (p && d.y < -.9 && o.y > p[4]) { const l = (p[4] - o.y) / d.y, x = o.x + d.x * l, z = o.z + d.z * l; if (l <= far && (!h || l < h.distance) && x > p[0] && x < p[1] && z > p[2] && z < p[3]) return { distance: l, point: new Vector3(x, p[4], z), face: { normal: new Vector3(0, 1, 0) } }; } return h; }
  ground(p, up = .5, far = 60) { this.g ??= new Vector3(); this.g.copy(p).y += up; const h = this.hit(this.g, DOWN, far); return h ? h.point.y : null; }
  // 把半径 r 的小球推出墙面，推几次取稳定位置
  push(p, r) { const v = this.t, D = this.d ??= new Vector3(); let any = false; for (let k = 0; k < 4; k++) { this.ball.set(p, r); let deep = 0; this.bvh.shapecast({ intersectsBounds: b => b.intersectsSphere(this.ball), intersectsTriangle: t => { t.closestPointToPoint(p, v); const l = v.distanceTo(p); if (l < r && l > 1e-5 && r - l > deep) { deep = r - l; D.copy(p).sub(v).divideScalar(l); } } }); if (!deep) break; p.addScaledVector(D, deep + 1e-3); any = true; } return any; }
  // 竖直胶囊（两端球心 a、b，半径 r）推出墙面，只水平推。返回推了没有；被上下夹住推不开时返回 null
  capsule(a, b, r) { const box = this.box ??= new Box3(), seg = this.seg ??= new Line3(), v = this.t, w = this.w ??= new Vector3(), D = this.d ??= new Vector3(); let any = false; for (let k = 0; k < 5; k++) { box.min.set(a.x - r, a.y - r, a.z - r); box.max.set(b.x + r, b.y + r, b.z + r); seg.start.copy(a); seg.end.copy(b); let deep = 0, flat = 1; this.bvh.shapecast({ intersectsBounds: q => q.intersectsBox(box), intersectsTriangle: t => { const l = t.closestPointToSegment(seg, v, w); if (l < r - 1e-4 && r - l > deep) { deep = r - l; D.copy(w).sub(v); flat = l > 1e-6 ? Math.hypot(D.x, D.z) / l : 0; } } }); if (!deep) return any; if (flat < .25) return null; const h = Math.hypot(D.x, D.z), m = Math.min(r, deep / flat) + 1e-3; a.x += D.x / h * m; b.x += D.x / h * m; a.z += D.z / h * m; b.z += D.z / h * m; any = true; } return null; }
  // 从 a 走到 b：分小步走，每步推出墙面，碰到就贴着滑
  move(a, b, r) { const p = a.clone(), d = b.clone().sub(a), L = d.length(); if (L < 1e-6) return p; const n = Math.min(80, Math.ceil(L / (r * .6))); d.divideScalar(n); for (let i = 0; i < n; i++) { p.add(d); this.push(p, r); } return p; }
}
const DOWN = new Vector3(0, -1, 0);
