// 立体地图：镜头、地形、地标、文字层。风格只改颜色和地形的画法，操作和布局都一样。
import * as T from 'three';
import { stage, STAGE } from './boards.mjs';
const ROOT = BASE;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, t) => a + (b - a) * t, smooth = t => (t = clamp(t, 0, 1), t * t * (3 - 2 * t));
const half = h => { const s = h & 0x8000 ? -1 : 1, e = h >> 10 & 31, m = h & 1023; return s * (e ? 2 ** (e - 15) * (1 + m / 1024) : m / 1024 * 2 ** -14); };

const COMMON = /* glsl */`
precision highp float; uniform sampler2D uHgt, uFld, uFld2, uFld3; uniform vec2 uSize; uniform float uRise, uTime; uniform vec3 uFog; uniform vec2 uFogAt; uniform vec3 uEye, uSun;
vec2 toUv(vec2 p){ return p / uSize + .5; }
float hgt(vec2 p){ return texture(uHgt, toUv(p)).r; }
float hash(vec2 p){ uvec2 q = uvec2(ivec2(floor(p)) + 32768); uint h = q.x * 1597334677u ^ q.y * 3812015801u; h = (h ^ (h >> 15)) * 2246822519u; h ^= h >> 13; return float(h & 0xffffffu) / 16777215.; }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float a = .5, s = 0.; for(int i=0;i<5;i++){ s += a*noise(p); p = p*2.03 + 17.; a *= .5; } return s; }
vec3 fogged(vec3 c, vec3 p){ float d = distance(p, uEye), e = max(abs(p.x)/uSize.x, abs(p.z)/uSize.y)*2.; float f = smoothstep(uFogAt.x, uFogAt.y, d); f = max(f, smoothstep(.93, 1., e)); return mix(c, uFog, f); }
`;

const FRAG = COMMON + `float line(float d, float w){ float a = fwidth(d) + 1e-5; return 1. - smoothstep(w*.5 - a*.5, w*.5 + a, abs(d)); }
// uFld2：湖（岸线为 0，水里为负）、海岸（近处的精细版）、海深（0 浅 1 深）
float coast(vec3 f, vec3 g){ float a = (g.g*255. - 128.) / 64.; return mix(a, (f.r - .5) * 32., smoothstep(1.1, 1.8, abs(a))); }
// 河：uFld3 存着到最近河线的向量和半宽。四个角都挨着河时才插值，免得两条河中间冒出假的线。
float stream(vec2 p, float a){ vec2 sz = vec2(textureSize(uFld3, 0)), t = toUv(p) * sz - .5; ivec2 i = ivec2(floor(t)); vec2 f = fract(t); vec2 v = vec2(0.); float w = 0., far = 0.; for(int k=0;k<4;k++){ ivec2 q = ivec2(k & 1, k >> 1); vec3 s = texelFetch(uFld3, i + q, 0).rgb; vec2 u = (s.rg*255. - 128.) / 40.; far = max(far, dot(u,u)); vec2 g = mix(1. - f, f, vec2(q)); float h = g.x*g.y; v += u*h; w += s.b*h; } w *= .425; float d = length(v); return (1. - smoothstep(max(w, a*.45) - a*.5, max(w, a*.45) + a*.5, d)) * clamp(w / a * 1.5 + .12, 0., 1.) * step(far, 3.6); }
float river(vec2 p, vec3 g, float land){ float a = max(length(fwidth(p)) * .6, .02), d = (g.r*255. - 64.) / 32.; return max(1. - smoothstep(-.5*a, .5*a, d), stream(p, a)) * land; }
float isobath(float d, float n){ float v = d*n, a = max(fwidth(v), 1e-5); return (1. - smoothstep(.5*a, 1.6*a, abs(fract(v + .5) - .5))) * (1. - smoothstep(.07, .22, a)); }
float swell(vec2 p){ float t = uTime*.35; return noise(p*.16 + vec2(t, t*.6)*.5) + noise(p*vec2(.5,.9) - vec2(t*.5, t*.8))*.4 - .7; } // 约 -.7 到 .7，很慢地动
`;

/* 三套风格。依据：
   sand  区域战争 UiAreaWar 的六边形沙盘
   paper 第 1 章的灰白关卡图
   night 据点战 BgBfrt / UiStronghold 的夜色海岸线 */
export const STYLES = {
  sand: { name: '六边沙盘', bg: [.145, .235, .245], fog: [700, 3600], hex: 15,
    lm: { sat: .72, gain: [1.62, 1.62, 1.62], sky: [.74, .82, .85], sun: [1.1, 1.06, .98], shade: [.4, .48, .52] }, lit: { key: .95, sat: .95, tint: [.97, 1.02, 1.03], env: [.42, .55, .58], low: [.05, .08, .085], glow: 1.4 },
    ink: { name: '#0e1719', halo: 'rgba(222,232,233,.92)', faint: '#24434a', sea: '#a9cfd1' }, base: 'hex' },
  paper: { name: '白色关卡图', bg: [.865, .885, .89], fog: [900, 4200],
    lm: { sat: .32, gain: [1.5, 1.52, 1.54], sky: [.74, .77, .8], sun: [.82, .82, .8], shade: [.5, .53, .56] }, lit: { key: 1.15, sat: .55, tint: [1, 1.01, 1.03], env: [.7, .74, .78], low: [.12, .13, .14], glow: 1.2 },
    ink: { name: '#08090b', halo: 'rgba(243,246,246,.95)', faint: '#59646a', sea: '#7b8b92' }, base: 'slab' },
  night: { name: '夜色战区', bg: [.028, .042, .085], fog: [800, 3800],
    lm: { sat: .55, gain: [1.5, 1.6, 1.85], sky: [.42, .55, .9], sun: [1.15, .92, .5], shade: [.1, .15, .32] }, lit: { key: .8, sat: 1, tint: [.93, .98, 1.14], env: [.16, .23, .44], low: [.022, .034, .075], glow: 2.4 },
    ink: { name: '#f2f6ff', halo: 'rgba(5,9,22,.9)', faint: '#8fa9dd', sea: '#5f7fc4' }, base: 'ring' },
};
const LOOK = {
  sand: /* glsl */`
vec4 look(vec3 p, vec3 n, float side, vec2 cell, float edge){
  vec3 f = texture(uFld, toUv(p.xz)).rgb, g2 = texture(uFld2, toUv(p.xz)).rgb; float sd = coast(f, g2), r = hash(cell), deep = texture(uFld2, toUv(cell)).b;
  float land = smoothstep(-.12, .12, sd);
  float grit = fbm(p.xz * .22) * .13;
  vec3 top = mix(vec3(.60,.665,.68), vec3(.93,.96,.965), clamp(.12 + r*.5 + p.y*.045, 0., 1.)) - grit * .8;
  top *= .84 + .32 * f.b;
  vec3 sea = mix(vec3(.245,.50,.50), vec3(.075,.195,.215), smoothstep(.08, .85, deep)) * (.86 + .3*r) - grit*.3; sea *= 1. + .10 * swell(p.xz) * (1. - side);
  float ripple = line(sd + 1.6, .10) * .5 + line(sd + 3.4, .08) * .28;
  sea += vec3(.16,.42,.42) * ripple;
  top = mix(top, vec3(.19,.42,.46), river(p.xz, g2, smoothstep(.0, .12, sd)) * .8 * (1. - side));
  vec3 c = mix(sea, top, land);
  c = mix(c, vec3(.05,.12,.13), line(sd, min(.16, 2.2*fwidth(sd))) * .85);
  float lit = .55 + .55 * max(dot(n, uSun), 0.);
  c *= mix(lit, .42 + .4 * max(dot(n, uSun), 0.), side);
  c = mix(c, c * .52, smoothstep(.93, .985, edge) * (1.-side)); c += vec3(.10,.13,.13) * smoothstep(.86,.93,edge) * (1.-smoothstep(.93,.95,edge)) * (1.-side) * (.3 + land);
  return vec4(c, 1.);
}`,
  paper: /* glsl */`
vec4 look(vec3 p, vec3 n, float side, vec2 cell, float edge){
  vec3 f = texture(uFld, toUv(p.xz)).rgb, g2 = texture(uFld2, toUv(p.xz)).rgb; float sd = coast(f, g2), land = smoothstep(-.03, .03, sd);
  float stain = fbm(p.xz * .021 + 3.) , grit = fbm(p.xz * .9);
  float lit = clamp(dot(n, uSun), 0., 1.);
  vec3 c = mix(vec3(.80,.83,.845), vec3(.965,.975,.975), lit * 1.15) - (1. - f.b * 1.6) * .10;
  c -= stain * .07 + (grit - .5) * .035;
  vec3 sea = mix(vec3(.845,.873,.885), vec3(.665,.715,.745), smoothstep(.12, .95, g2.b)) - stain * .06 - (grit-.5)*.02; sea -= vec3(.10,.08,.07) * exp(sd * .5); sea = mix(sea, vec3(.50,.57,.61), isobath(g2.b, 7.) * .28); sea += .012 * swell(p.xz);
  sea = mix(sea, vec3(.60,.66,.69), line(sd + 1.5, .07) * .7 + line(sd + 3.6, .06) * .4 + line(sd+6.5, .05)*.22);
  float cd = p.y / 1.15, ca = max(fwidth(cd), 1e-5); float con = (1. - smoothstep(.5*ca, 1.5*ca, abs(fract(cd + .5) - .5))) * smoothstep(.2, .8, p.y) * smoothstep(.0008, .004, ca) * (1. - smoothstep(.25,.5,ca)); c = mix(c, vec3(.36,.41,.44), con * .30);
  c = mix(c, vec3(.42,.50,.55), river(p.xz, g2, land) * .85);
  c = mix(sea, c, land); c = mix(c, vec3(.03,.035,.04), line(sd, min(.17, 2.4*fwidth(sd))) * .95);
  vec2 g = p.xz / 100.; float grid = max(line(fract(g.x+.5)-.5, .003), line(fract(g.y+.5)-.5, .003)); c = mix(c, vec3(.45,.52,.55), grid * .22);
  vec2 q = abs(fract(g + .5) - .5) * 100.; float plus = step(min(q.x,q.y), .28) * step(max(q.x,q.y), 3.); c = mix(c, vec3(.12), plus * .55);
  return vec4(c, 1.);
}`,
  night: /* glsl */`
vec4 look(vec3 p, vec3 n, float side, vec2 cell, float edge){
  vec3 f = texture(uFld, toUv(p.xz)).rgb, g2 = texture(uFld2, toUv(p.xz)).rgb; float sd = coast(f, g2), land = smoothstep(-.03, .03, sd);
  float lit = max(dot(n, uSun), 0.); float grit = fbm(p.xz * .06);
  vec3 sea = mix(vec3(.095,.165,.37), vec3(.024,.040,.105), smoothstep(.1, .85, g2.b)) * (.8 + .4*grit); sea += vec3(.10,.17,.40) * isobath(g2.b, 7.) * .30; sea *= 1. + .16 * swell(p.xz);
  vec3 c = mix(vec3(.11,.095,.085), vec3(.44,.33,.13), lit * .75 + f.b * .35 - .12) * (.55 + .7 * grit);
  c += vec3(.75,.50,.08) * exp(-max(sd,0.) * .55) * .42;
  float cd = p.y / 1.3, ca = max(fwidth(cd), 1e-5), con = (1. - smoothstep(.5*ca, 1.5*ca, abs(fract(cd + .5) - .5))) * smoothstep(.3, 1., p.y) * smoothstep(.0008, .004, ca) * (1. - smoothstep(.25,.5,ca)); c += vec3(.55,.40,.12) * con * .20;
  sea += vec3(.10,.17,.40) * exp(sd * .35) * .6;
  float gr = max(line(fract(p.x/25.+.5)-.5,.006), line(fract(p.z/25.+.5)-.5,.006)); sea += vec3(.06,.10,.22) * gr * .5; c += vec3(.25,.17,.03) * gr * .3;
  float rv = river(p.xz, g2, land); c = mix(c, vec3(.13,.25,.60), rv * .9) + vec3(.02,.05,.14) * rv * land;
  c = mix(sea, c, land);
  c += vec3(1.,.90,.22) * line(sd - .02, min(.13, 3.*fwidth(sd))) + vec3(1.,.66,.10) * line(sd - .85, .09) * .55 + vec3(.9,.7,.1) * exp(-abs(sd) * 2.6) * .16;
  vec2 q = abs(fract(p.xz / 50. + .5) - .5) * 50.; float plus = step(min(q.x,q.y), .16) * step(max(q.x,q.y), 1.7); c += mix(vec3(.24,.40,.85), vec3(.35,.45,.8), land) * plus * .55;
  return vec4(c, 1.);
}` };
const HEAD = { fragment: `in vec3 vP; in vec3 vN; in float vS; flat in vec2 vC; in float vE; out vec4 o;` };

export async function open(canvas, { style: styleId = 'sand', small = false, places = [], board = null, home = [45, 12, 2050], still = false, onProgress = () => {} }) {
  const S = STYLES[styleId], geo = await (await fetch(ROOT + 'geo/geo.json')).json();
  const { NX, NY, LON0, TOP } = geo, W = board ? 5200 : geo.W, H = board ? 5200 : geo.H, D = Math.PI / 180;
  const Y = lat => 1.25 * Math.asinh(Math.tan(.8 * lat * D)) / D * 10;
  const at = (lat, lon) => [((lon - LON0 + 360) % 360) * 10 - W / 2, TOP - Y(lat) - H / 2];
  const back = (x, z) => [Math.atan(Math.sinh((TOP - z - H / 2) / 10 * D / 1.25)) / .8 / D, ((x + W / 2) / 10 + LON0 + 540) % 360 - 180];
  const raw = board ? new Uint16Array(NX * NY) : new Uint16Array(await new Response((await fetch(ROOT + 'geo/height.bin.gz')).body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  onProgress(1);
  const height = board ? () => 0 : (x, z) => { const u = clamp((x / W + .5) * NX - .5, 0, NX - 1.01), v = clamp((z / H + .5) * NY - .5, 0, NY - 1.01), i = u | 0, j = v | 0, a = u - i, b = v - j, g = (p, q) => half(raw[q * NX + p]); return mix(mix(g(i, j), g(i + 1, j), a), mix(g(i, j + 1), g(i + 1, j + 1), a), b); };

  const gl = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: true });
  gl.outputColorSpace = T.LinearSRGBColorSpace; // 颜色在着色器里已经是屏幕上的值
  let dpr = Math.min(devicePixelRatio || 1, small ? 1.5 : 1.75); gl.setPixelRatio(dpr);
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(38, 1, 1, 9000), bg = new T.Color(...S.bg); scene.background = bg;
  const hTex = new T.DataTexture(raw, NX, NY, T.RedFormat, T.HalfFloatType); hTex.internalFormat = 'R16F'; hTex.magFilter = hTex.minFilter = T.LinearFilter; hTex.needsUpdate = true;
  const fTex = await new T.TextureLoader().loadAsync(ROOT + 'geo/field.png'); fTex.flipY = false; fTex.minFilter = fTex.magFilter = T.LinearFilter; fTex.generateMipmaps = false; fTex.colorSpace = T.NoColorSpace; const f2Tex = board ? fTex : await new T.TextureLoader().loadAsync(ROOT + 'geo/field2.png'); f2Tex.flipY = false; f2Tex.minFilter = f2Tex.magFilter = T.LinearFilter; f2Tex.generateMipmaps = false; f2Tex.colorSpace = T.NoColorSpace; const f3Tex = board ? fTex : await new T.TextureLoader().loadAsync(ROOT + 'geo/field3.png'); f3Tex.flipY = false; if (!board) f3Tex.minFilter = f3Tex.magFilter = T.NearestFilter; f3Tex.generateMipmaps = false; f3Tex.colorSpace = T.NoColorSpace; onProgress(2);
  const U = { uHgt: { value: hTex }, uFld: { value: fTex }, uFld2: { value: f2Tex }, uFld3: { value: f3Tex }, uSize: { value: new T.Vector2(W, H) }, uRise: { value: 1 }, uTime: { value: 0 }, uFog: { value: bg }, uFogAt: { value: new T.Vector2(...S.fog) }, uEye: { value: cam.position }, uSun: { value: new T.Vector3(-.62, .58, -.45).normalize() } };

  // 有地标的地方先压平，免得模型半截埋在山里。
  const spots = board ? places : places.filter(p => p.lat != null).map(p => { const [x, z] = at(p.lat, p.lon); return Object.assign(p, { x: x + (p.dx || 0), z: z + (p.dz || 0), r: p.r || 13 }); }); // dx、dz：几处挤在同一座城里，摆开一点才看得清
  // 挨得近的地标按比例收小，最多长到碰着邻居为止。
  if (!board) for (const p of spots) if (p.lm) { p.r0 = p.r; p.cap = Math.min(p.r * 1.95, ...spots.filter(o => o !== p && o.lm).map(o => Math.hypot(o.x - p.x, o.z - p.z) * p.r / (p.r + (o.r0 || o.r)) * 1.02)); } for (const p of spots) if (p.cap) p.r = Math.max(7, Math.min(p.r, p.cap));
  const flat = spots.filter(p => p.lm); for (const p of flat) { if (board) { p.y = p.alt || .06; continue; } const hs = Array.from({ length: 12 }, (_, a) => Math.max(0, height(p.x + Math.cos(a * .5236) * p.r * .7, p.z + Math.sin(a * .5236) * p.r * .7))), c = height(p.x, p.z); p.y = Math.max(c > 1 ? Math.max(...hs, c) : hs.reduce((a, b) => a + b) / 12, .2) + .5; /* 陆上取最高处，海上取平均，免得埋进山或架在半空 */ }
  const ground = (x, z) => { let h = height(x, z); for (const p of flat) { const k = 1 - smooth((Math.hypot(x - p.x, z - p.z) - p.r * 1.16) / (p.r * .5)); if (k > 0) h = mix(h, p.y, k); } return h; };
  const NF = Math.max(1, flat.length); U.uFlat = { value: flat.length ? flat.map(p => new T.Vector4(p.x, p.z, p.r, p.y)) : [new T.Vector4(1e6, 1e6, 1, 0)] };
  const LIFT = `uniform vec4 uFlat[${NF}]; float grd(vec2 p){ float h = hgt(p); for(int i=0;i<${NF};i++){ vec4 q = uFlat[i]; float k = 1. - smoothstep(0., 1., (distance(p, q.xy) - q.z*1.16) / (q.z*.5)); h = mix(h, q.w, k); } return h * uRise; }`;

  const world = new T.Group(); scene.add(world);
  if (board) world.add(await stage(STAGE[board], styleId, { U, COMMON, FRAG, ROOT, geo, small }));
  else if (styleId === 'sand') {
    const r = S.hex, dx = r * Math.sqrt(3), dz = r * 1.5, nx = Math.ceil(W / dx) + 1, nz = Math.ceil(H / dz) + 1, off = [];
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = (i + (j & 1) / 2) * dx - W / 2, z = j * dz - H / 2; let h = 0, sea = 0; for (let a = 0; a < 7; a++) { const g = height(clamp(x + (a < 6 ? Math.cos(a * 1.0472) * r * .6 : 0), -W / 2, W / 2), clamp(z + (a < 6 ? Math.sin(a * 1.0472) * r * .6 : 0), -H / 2, H / 2)); h += g; if (g < 0) sea++; } h /= 7;
      for (const p of flat) if (Math.hypot(x - p.x, z - p.z) < p.r + r * .8) { h = p.y; sea = -1; }
      const n = sea < 0 ? 0 : Math.abs(Math.sin(i * 127.1 + j * 311.7) * 43758.5453) % 1; off.push(x, sea > 5 ? -1.2 + h * 1.3 - n * 1.1 : h * 1.2 + .7 + n * n * 2.1, z, n); }
    const g = new T.InstancedBufferGeometry(), P = [], N = [], E = [], I = [], bev = .955, ring = (rad, y, n, e) => { const k = P.length / 3; for (let a = 0; a < 6; a++) { const t = a * Math.PI / 3 + Math.PI / 6; P.push(Math.cos(t) * r * rad, y, Math.sin(t) * r * rad); N.push(...n(t)); E.push(e); } return k; };
    const c = P.length / 3; P.push(0, 0, 0); N.push(0, 1, 0); E.push(0); const t0 = ring(bev, 0, () => [0, 1, 0], 1); for (let a = 0; a < 6; a++) I.push(c, t0 + (a + 1) % 6, t0 + a);
    for (let a = 0; a < 6; a++) { const p = [a, a + 1].map(k => k * Math.PI / 3 + Math.PI / 6), m = (p[0] + p[1]) / 2; for (const [r0, y0, r1, y1, nn] of [[bev, 0, .985, -.32, .7], [.985, -.32, .985, -26, 0]]) { const k = P.length / 3; for (const [rr, yy] of [[r0, y0], [r1, y1]]) for (const t of p) { P.push(Math.cos(t) * r * rr, yy, Math.sin(t) * r * rr); const l = Math.hypot(1, nn); N.push(Math.cos(m) / l, nn / l, Math.sin(m) / l); E.push(nn ? 1 : 2); } I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } }
    g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('aE', new T.Float32BufferAttribute(E, 1)); g.setIndex(I); g.setAttribute('aO', new T.InstancedBufferAttribute(new Float32Array(off), 4)); g.instanceCount = off.length / 4;
    const m = new T.Mesh(g, new T.ShaderMaterial({ glslVersion: T.GLSL3, uniforms: U, side: T.DoubleSide, vertexShader: COMMON + `in float aE; in vec4 aO; out vec3 vP; out vec3 vN; out float vS; flat out vec2 vC; out float vE; void main(){ vec3 p = position; float y = aO.y > 0. ? aO.y * uRise : mix(-1.8, aO.y, uRise); vP = vec3(p.x + aO.x, p.y + y, p.z + aO.z); vN = normal; vS = aE > 1.5 ? 1. : 0.; vC = aO.xz; vec2 q = abs(p.xz); vE = max(q.x, q.x*.5 + q.y*.866) / ${(r * .866).toFixed(3)}; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`, fragmentShader: FRAG + HEAD.fragment + LOOK.sand + `void main(){ vec4 c = look(vP, normalize(vN), vS, vC, vE); c.rgb *= mix(1., smoothstep(-7., 1., vP.y)*.8+.2, vS); o = vec4(fogged(c.rgb, vP), 1.); }` }));
    m.frustumCulled = false; world.add(m);
  } else {
    const CX = 12, CZ = 6, seg = small ? 60 : 110, cw = W / CX, ch = H / CZ, g = new T.PlaneGeometry(cw, ch, seg, seg).rotateX(-Math.PI / 2); g.boundingSphere = new T.Sphere(new T.Vector3(0, 6, 0), Math.hypot(cw, ch) / 2 + 40);
    const mat = new T.ShaderMaterial({ glslVersion: T.GLSL3, uniforms: U, vertexShader: COMMON + LIFT + `out vec3 vP; void main(){ vec4 w = modelMatrix * vec4(position, 1.); w.y = grd(w.xz); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: FRAG + LIFT + `in vec3 vP; out vec4 o;` + LOOK[styleId] + `void main(){ float e = max(1.1, distance(vP, uEye) * .0012); vec2 p = vP.xz; vec3 n = normalize(vec3(grd(p - vec2(e,0.)) - grd(p + vec2(e,0.)), 2.*e / 1.5, grd(p - vec2(0.,e)) - grd(p + vec2(0.,e)))); o = vec4(fogged(look(vP, n, 0., vec2(0.), 0.).rgb, vP), 1.); }` });
    for (let j = 0; j < CZ; j++) for (let i = 0; i < CX; i++) { const m = new T.Mesh(g, mat); m.position.set((i + .5) * cw - W / 2, 0, (j + .5) * ch - H / 2); world.add(m); }
  }
  onProgress(3);

  // 地标：一座一个网格，贴图装进数组贴图，一次画完。
  const tint = (base, h, k = .6) => new T.Vector3(...base.map((v, i) => { const l = base[0] * .3 + base[1] * .59 + base[2] * .11; return h ? v * (1 - k) + l * h[i] * k : v; }));
  const lmMat = (tex, n, light, lift = 1) => new T.ShaderMaterial({ glslVersion: T.GLSL3, side: T.DoubleSide, uniforms: { ...U, uTex: { value: tex }, uK: { value: n }, uSat: { value: S.lm.sat }, uGain: { value: new T.Vector3(...S.lm.gain).multiplyScalar(lift) }, uSky: { value: tint(S.lm.sky, light?.[1], .3) }, uSunC: { value: tint(S.lm.sun, light?.[0]) }, uShade: { value: new T.Vector3(...S.lm.shade) }, uOn: { value: 1 }, uHot: { value: 0 } },
    vertexShader: `precision highp float; in vec4 aP; in vec2 aT; uniform float uK, uOn; out vec3 vP; out vec3 vT; out float vA; out float vH; void main(){ float l = floor(aP.w / 256.); vA = (aP.w - l*256.) / 255.; vT = vec3(aT, l); vec3 q = aP.xyz / 32767. * uK; q.y *= uOn; vH = q.y; vec4 w = modelMatrix * vec4(q, 1.); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: FRAG + `precision highp sampler2DArray; uniform sampler2DArray uTex; uniform float uSat, uHot, uOn; uniform vec3 uGain, uSky, uSunC, uShade; in vec3 vP; in vec3 vT; in float vA; in float vH; out vec4 o; void main(){ vec4 t = texture(uTex, vT); if(t.a < .42 || uOn < .02) discard; vec3 n = normalize(cross(dFdx(vP), dFdy(vP))); if(dot(n, uEye - vP) < 0.) n = -n; float ao = pow(vA, 1.35); vec3 c = t.rgb; float g = dot(c, vec3(.3,.59,.11)); c = mix(vec3(g), c, uSat) * uGain; vec3 L = mix(uShade, uSky, ao * (.55 + .45 * n.y)) + uSunC * max(dot(n, uSun), 0.) * smoothstep(.25, .8, vA); c *= L; c *= mix(.72, 1., smoothstep(0., .12, vH)); c += uHot * vec3(.10); o = vec4(fogged(c, vP), 1.); }` });
  // 有关卡光影的地标：底色 ×（烘好的光 + 主光 × 阴影），再加法线、反光和自发光；颜色先换到线性里算，最后按风格收一下。
  const litMat = (tex, nrm, h, n, lift = 1) => { const G = S.lit, k = G.key * Math.pow(Math.max(.02, h.mid), -.82) * Math.sqrt(lift); return new T.ShaderMaterial({ glslVersion: T.GLSL3, side: T.DoubleSide, uniforms: { ...U, uTex: { value: tex }, uNrm: { value: nrm }, uK: { value: n }, uMax: { value: h.max }, uExp: { value: k }, uLd: { value: new T.Vector3(...h.sun).normalize() }, uSunC: { value: new T.Vector3(...h.sunC) }, uMat: { value: h.mats.map(m => new T.Vector4(...m)) }, uSat: { value: G.sat }, uTint: { value: new T.Vector3(...G.tint) }, uEnv: { value: new T.Vector3(...G.env) }, uLow: { value: new T.Vector3(...G.low) }, uGlow: { value: G.glow }, uOn: { value: 1 }, uHot: { value: 0 } },
    vertexShader: `precision highp float; in vec4 aP; in vec2 aT; in vec4 aL; uniform float uK, uOn, uMax; uniform vec3 uLd; uniform vec4 uMat[${h.layers}]; out vec3 vP; out vec3 vT; out float vA; out float vH; out vec4 vL; flat out vec3 vD; flat out vec4 vM; void main(){ float l = floor(aP.w / 256.); vA = (aP.w - l*256.) / 255.; if(l < 0.) l += 256.; vT = vec3(aT, l); vL = vec4(aL.rgb * aL.rgb * uMax, aL.a); vM = uMat[int(l)]; vec3 q = aP.xyz / 32767. * uK; q.y *= uOn; vH = q.y; vD = normalize(mat3(modelMatrix) * uLd); vec4 w = modelMatrix * vec4(q, 1.); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: FRAG + `precision highp sampler2DArray; uniform sampler2DArray uTex, uNrm; uniform float uSat, uHot, uOn, uExp, uGlow; uniform vec3 uTint, uEnv, uLow, uSunC; in vec3 vP; in vec3 vT; in float vA; in float vH; in vec4 vL; flat in vec3 vD; flat in vec4 vM; out vec4 o;
void main(){ vec4 t = texture(uTex, vT); if(t.a < .42 || uOn < .02) discard; vec4 m = texture(uNrm, vT);
  vec3 dx = dFdx(vP), dy = dFdy(vP), g = normalize(cross(dx, dy)), v = normalize(uEye - vP); if(dot(g, v) < 0.) g = -g;
  vec2 tx = dFdx(vT.xy), ty = dFdy(vT.xy); vec3 a = cross(dy, g), b = cross(g, dx), tu = a*tx.x + b*ty.x, tv = a*tx.y + b*ty.y; float s = inversesqrt(max(max(dot(tu,tu), dot(tv,tv)), 1e-20)); vec2 q = m.xy*2. - 1.; vec3 n = normalize(tu*s*q.x - tv*s*q.y + g * sqrt(max(.08, 1. - dot(q,q))));
  vec3 c = pow(t.rgb, vec3(2.2)); float l = dot(c, vec3(.3,.59,.11)); c = mix(vec3(l), c, uSat); float ro = clamp(m.z, .12, 1.), me = vM.w, em = clamp((1. - m.a) * 1.25 - .02, 0., 1.);
  float nl = max(dot(n, vD), 0.) * vL.a, bend = clamp(1. + (dot(n, vD) - dot(g, vD)) * .55 + (n.y - g.y) * .35, .35, 1.7); vec3 sun = uSunC * nl, ind = vL.rgb * bend * mix(.6, 1., vA);
  vec3 h = normalize(v + vD); float a2 = ro*ro*ro*ro + .002, dh = max(dot(n, h), 0.), dd = dh*dh*(a2 - 1.) + 1., sp = a2 / (3.14*dd*dd) * .25; vec3 f0 = mix(vec3(.04), c, me); vec3 re = reflect(-v, n); vec3 env = mix(uLow, uEnv, smoothstep(-.3, .7, re.y)) * (1. - ro*.75) * mix(.35, 1., vA);
  vec3 lit = (c * (1. - me*.6) * (sun + ind) + f0 * min(sp, 6.) * sun) * uExp + mix(f0, vec3(1.), pow(1. - max(dot(n, v), 0.), 5.) * .35 * (1. - ro)) * env;
  lit += uLow * c * .5; lit *= uTint * (1. + uHot * .25); lit = lit * (1. + lit * .16) / (1. + lit * .62); lit += c * vM.rgb * em * uGlow; 
  vec3 k = pow(clamp(lit, 0., 1.), vec3(1./2.2)); o = vec4(fogged(k, vP), 1.); }` }); };
  const cells = (img, cell, from, n) => { const c = new OffscreenCanvas(cell, cell), x = c.getContext('2d', { willReadFrequently: true }), data = new Uint8Array(cell * cell * 4 * n); for (let i = 0; i < n; i++) { x.clearRect(0, 0, cell, cell); x.drawImage(img, i % 8 * from, (i >> 3) * from, from, from, 0, 0, cell, cell); data.set(x.getImageData(0, 0, cell, cell).data, i * cell * cell * 4); } img.close();
    const tex = new T.DataArrayTexture(data, cell, cell, n); tex.format = T.RGBAFormat; tex.wrapS = tex.wrapT = T.RepeatWrapping; tex.minFilter = T.LinearMipmapLinearFilter; tex.magFilter = T.LinearFilter; tex.generateMipmaps = true; tex.anisotropy = 4; tex.needsUpdate = true; return tex; };
  const pic = async f => createImageBitmap(await (await fetch(f)).blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  // 模型贴地部分从上往下看的轮廓，糊开成一张 64 格的小图。
  const foot = (pos, k, ix) => { const n = 64, a = new Float32Array(n * n), at = v => (v * k / 2.7 + .5) * n; for (let i = 0; i < ix.length; i += 3) { const p = ix[i] * 4, q = ix[i + 1] * 4, r = ix[i + 2] * 4; if (Math.min(pos[p + 1], pos[q + 1], pos[r + 1]) * k > .07) continue; for (let s = 0; s < 6; s++) { const u = [.33, .6, .2, .2, .05, .48][s], v = [.33, .2, .6, .2, .48, .05][s], w = 1 - u - v, x = at(pos[p] * u + pos[q] * v + pos[r] * w) | 0, y = at(pos[p + 2] * u + pos[q + 2] * v + pos[r + 2] * w) | 0; if (x >= 0 && y >= 0 && x < n && y < n) a[y * n + x] = 1; } }
    for (let t = 0; t < 3; t++) for (const [dx, dy] of [[1, 0], [0, 1]]) { const b = a.slice(); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let s = 0; for (let e = -1; e < 2; e++) { const X = x + e * dx, Y = y + e * dy; if (X >= 0 && Y >= 0 && X < n && Y < n) s += b[Y * n + X]; } a[y * n + x] = s / 3; } }
    const d = new Uint8Array(n * n * 4); for (let i = 0; i < n * n; i++) d[i * 4] = a[i] * 255; const t = new T.DataTexture(d, n, n, T.RGBAFormat); t.minFilter = t.magFilter = T.LinearFilter; t.needsUpdate = true; return t; };
  const loadLm = async p => { const [buf, img] = await Promise.all([fetch(`${ROOT}lm/${p.lm}.lm.gz`).then(r => { if (!r.ok) throw Error(r.status); return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); }), pic(`${ROOT}lm/${p.lm}.webp`)]);
    const hl = new DataView(buf).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hl))); let o = 4 + hl; const pos = new Int16Array(buf, o, h.n * 4); o += h.n * 8; const uv = new Float32Array(buf, o, h.n * 2); o += h.n * 8; const lit = h.lit && new Uint8Array(buf, o, h.n * 4); if (lit) o += h.n * 4; const ix = h.wide ? new Uint32Array(buf, o, h.i) : new Uint16Array(buf, o, h.i);
    const g = new T.BufferGeometry(); g.setAttribute('aP', new T.BufferAttribute(pos, 4)); g.setAttribute('aT', new T.BufferAttribute(uv, 2)); if (lit) g.setAttribute('aL', new T.BufferAttribute(lit, 4, true)); g.setIndex(new T.BufferAttribute(ix, 1)); g.boundingSphere = new T.Sphere(new T.Vector3(0, h.top / 2, 0), 1.3 + h.top / 2);
    const tex = cells(img, small ? 128 : h.cell, h.cell, h.layers), nrm = lit && cells(await pic(`${ROOT}lm/${p.lm}.n.webp`), 128, h.ncell, h.layers);
    const m = new T.Mesh(g, lit ? litMat(tex, nrm, h, h.scale, p.lift) : lmMat(tex, h.scale, p.light, p.lift)); m.scale.setScalar(p.r * (p.k || 1)); m.position.set(p.x, p.y + (p.up || 0) + (styleId === 'sand' && !board ? p.y * .2 + .72 : .05), p.z); m.rotation.y = (p.turn || 0) * D; if (p.base) p.base.material.uniforms.uFoot.value = foot(pos, h.scale / 32767, ix); p.tall = Math.min(h.top, 1.6); p.mesh = m; p.born = performance.now(); m.visible = p.show !== false; world.add(m); return m; };
  // 地标直接站在地面上：一圈线标出范围，模型贴地的地方有一片影子。影子按模型贴地部分的轮廓算（foot），太阳方向和地形一致。
  const none = new T.DataTexture(new Uint8Array(4), 1, 1, T.RGBAFormat); none.needsUpdate = true;
  const RING = { night: `float e = fwidth(d) + 1e-4; ring = 1. - smoothstep(.012, .012 + e, abs(d - 1.1)); float t = abs(fract(atan(vL.y, vL.x) / 1.5708) - .5); ring = max(ring, (1. - smoothstep(.02, .02 + e, abs(d - 1.15))) * step(.44, t)); line = vec3(1., .84, .2); fill = vec3(.03,.045,.10); k = .42 * (1. - smoothstep(1.08, 1.1, d));`,
    paper: `vec2 q = abs(vL.yx); float h = max(q.x, q.x*.5 + q.y*.8660254), e = fwidth(h) + 1e-4; ring = 1. - smoothstep(.011, .011 + e, abs(h - 1.02)); line = vec3(.05,.055,.065); fill = vec3(.97,.98,.98); k = .5 * (1. - smoothstep(1.01, 1.02, h));`, sand: '' }[styleId];
  if (STAGE[board] !== 'space') for (const p of flat) { const t = (p.turn || 0) * D; const m = new T.Mesh(new T.PlaneGeometry(p.r * 2.7, p.r * 2.7).rotateX(-Math.PI / 2), new T.ShaderMaterial({ glslVersion: T.GLSL3, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: board ? 0 : -2, polygonOffsetUnits: -4, uniforms: { ...U, uFoot: { value: none }, uR: { value: p.r }, uTurn: { value: new T.Vector2(Math.cos(t), Math.sin(t)) } }, vertexShader: `uniform float uR; out vec3 vP; out vec2 vL; void main(){ vL = position.xz / uR; vec4 w = modelMatrix * vec4(position, 1.); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: FRAG + `uniform sampler2D uFoot; uniform vec2 uTurn; in vec3 vP; in vec2 vL; out vec4 o; float foot(vec2 p){ p = vec2(p.x*uTurn.x - p.y*uTurn.y, p.x*uTurn.y + p.y*uTurn.x); return texture(uFoot, p / 2.7 + .5).r; }
void main(){ float d = length(vL), ring = 0., k = 0.; vec3 line = vec3(0.), fill = vec3(0.); ${RING}
  float sh = max(foot(vL) * ${styleId === 'paper' ? '.42' : '.62'}, foot(vL + uSun.xz * .13) * ${styleId === 'paper' ? '.30' : '.45'}) * (1. - smoothstep(1.2, 1.34, d));
  vec3 c = fill; float a = k; c = mix(c, ${styleId === 'paper' ? 'vec3(.16,.20,.23)' : 'vec3(.0,.008,.02)'}, a > 0. ? sh / (sh + a*(1.-sh) + 1e-4) : 1.); a = sh + a*(1. - sh); c = mix(c, line, ring); a = max(a, ring); if(a < .004) discard; o = vec4(fogged(c, vP), a); }` }));
    m.position.set(p.x, p.y + (styleId === 'sand' && !board ? p.y * .2 + .72 : .05) + .03, p.z); m.renderOrder = 1; p.base = m; world.add(m); }
  // 离开场视野近的先搭好就开图，其余的在后台一座座立起来。
  const [hx, hz] = board ? [home[0], home[1]] : at(home[0], home[1]), queue = [...flat].sort((a, b) => Math.hypot(a.x - hx, a.z - hz) - Math.hypot(b.x - hx, b.z - hz)), first = Math.min(queue.length, 14); let got = 0, opened; const ready = new Promise(r => opened = r);
  const rest = Promise.all(Array.from({ length: 6 }, async () => { for (let p; p = queue.shift();) { try { await loadLm(p); } catch (e) { console.error('地标没读出来', p.lm, e.message); } onProgress(3 + Math.min(1, ++got / first)); if (got === first) opened(); } })); if (first) await ready;

  // 镜头：goal 是要去的地方，cur 每帧追过去。
  const HOME = { x: hx, z: hz, dist: home[2], az: 0, pol: home[3] || .58 }, cur = { ...HOME, dist: HOME.dist * 1.12, pol: .05 }, goal = { ...HOME }; let rate = .9, gy = 0, off = 0, down = 0; const view = { off: 0, down: 0 };
  const MIN = board ? 45 : 60, MAX = board ? 2100 : 2900; const keep = g => { g.dist = clamp(g.dist, MIN, MAX); g.pol = clamp(g.pol, .03, 1.46); g.x = clamp(g.x, -W / 2, W / 2); g.z = clamp(g.z, -H / 2, H / 2); };
  const place = () => { const s = Math.sin(cur.pol), y = gy; cam.position.set(cur.x + Math.sin(cur.az) * s * cur.dist, y + Math.cos(cur.pol) * cur.dist, cur.z + Math.cos(cur.az) * s * cur.dist); const g = ground(cam.position.x, cam.position.z) + 3.5; if (cam.position.y < g) cam.position.y = g; cam.near = board ? Math.max(.8, cur.dist * .05) : Math.min(1500, Math.max(.8, (cam.position.y - 90) * .25)); cam.updateProjectionMatrix(); cam.up.set(0, 1, 0); if (cur.pol < .06) { cam.up.set(-Math.sin(cur.az), 0, -Math.cos(cur.az)); } cam.lookAt(cur.x, y, cur.z); cam.updateMatrixWorld(); const far = board ? 0 : .95 * smooth((cur.dist - 350) / 1300); for (const p of flat) { const grow = Math.min(1 + far, Math.max(1, (p.cap || 1e9) / p.r)); if (p.mesh) { const up = still ? 1 : smooth((performance.now() - p.born) / 700); p.mesh.scale.set(p.r * grow, p.r * grow * Math.max(.02, up), p.r * grow); p.top = p.mesh.position.y + p.tall * p.r * grow * up; } else p.top = p.y + p.r * .4; if (p.base) p.base.scale.set(grow, 1, grow); } };
  const v = new T.Vector3(), vw = { w: 1, h: 1 }, project = (x, y, z) => { v.set(x, y, z).project(cam); return [(v.x * .5 + .5) * vw.w, (-v.y * .5 + .5) * vw.h, v.z]; };
  const ray = new T.Raycaster(), pick = (px, py) => { ray.setFromCamera({ x: px / vw.w * 2 - 1, y: 1 - py / vw.h * 2 }, cam); const o = ray.ray.origin, d = ray.ray.direction; if (d.y >= -1e-3) return null; let t = Math.max(0, (o.y - 40) / -d.y); for (let i = 0; i < 90; i++) { const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t, g = Math.max(0, ground(x, z)); if (y - g < .4) return [x, z]; t += Math.max(.3, (y - g) * .55); } return null; };
  // 鼠标指着的地方，在高度为 h 的水平面上是哪一点。拖动时用。
  const aim = (px, py, h) => { ray.setFromCamera({ x: px / vw.w * 2 - 1, y: 1 - py / vw.h * 2 }, cam); const o = ray.ray.origin, d = ray.ray.direction; if (d.y > -.02) return null; const t = (h - o.y) / d.y; return t > 0 ? [o.x + d.x * t, o.z + d.z * t] : null; };
  const resize = () => { vw.w = canvas.clientWidth; vw.h = canvas.clientHeight; gl.setSize(vw.w, vw.h, false); cam.aspect = vw.w / vw.h; cam.updateProjectionMatrix(); }; resize(); addEventListener('resize', resize);
  const frame = []; let last = performance.now(), slow = 0; const intro = { t: 0, on: false };
  const tick = now => { const dt = Math.min(.1, (now - last) / 1000); last = now; U.uTime.value += dt; if (board) U.uFogAt.value.set(cur.dist * 1.6 + 200, cur.dist * 3 + 700); else U.uFogAt.value.set(cur.dist * 1.25 + 200, cur.dist * 2.5 + 1500); if (intro.on) { intro.t = Math.min(1, intro.t + dt / 3.4); U.uRise.value = smooth(intro.t); }
    const k = 1 - Math.exp(-dt * rate); for (const n of ['x', 'z', 'dist', 'az', 'pol']) cur[n] += (goal[n] - cur[n]) * (n === 'dist' ? k : k); off += (view.off - off) * (1 - Math.exp(-dt * 4)); down += (view.down - down) * (1 - Math.exp(-dt * 4)); if (Math.abs(off) + Math.abs(down) > .5) cam.setViewOffset(vw.w, vw.h, off, down, vw.w, vw.h); else cam.clearViewOffset(); gy += (Math.max(0, ground(cur.x, cur.z)) * U.uRise.value - gy) * (1 - Math.exp(-dt * 4)); place(); gl.render(scene, cam);
    if (dt > .036 && ++slow > 40 && dpr > .85) { slow = 0; dpr = Math.max(.85, dpr * .85); gl.setPixelRatio(dpr); resize(); } else if (dt < .03) slow = Math.max(0, slow - 1);
    for (const f of frame) f(dt); };
  let run = requestAnimationFrame(function loop(t) { run = requestAnimationFrame(loop); tick(t); });
  return { S, geo, board, rest, cam, cur, goal, HOME, vw, places: spots, U, scene, world, height, ground, at, back, project, pick, aim, frame, resize, keep, view,
    go(to, r = 2.3) { Object.assign(goal, to); goal.az = cur.az + ((goal.az - cur.az + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI; keep(goal); rate = r; }, move(r = 9) { keep(goal); rate = r; },
    start() { intro.on = true; intro.t = 0; U.uRise.value = 0; Object.assign(cur, HOME, { dist: HOME.dist * 1.12, pol: .05 }); Object.assign(goal, HOME); rate = .9; }, settle() { intro.on = false; intro.t = 1; U.uRise.value = 1; Object.assign(cur, goal); off = view.off; down = view.down; gy = Math.max(0, ground(cur.x, cur.z)); place(); tick(performance.now()); }, info: () => gl.info.render, dispose() { cancelAnimationFrame(run); gl.dispose(); } };
}
