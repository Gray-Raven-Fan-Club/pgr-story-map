// 立体地图：镜头、地形、地标、文字层。风格只改颜色和地形的画法，操作和布局都一样。
import * as T from 'three';
import { streamer, strike, bitmap } from './lm.mjs';
import { unpackHeight } from './height.mjs'; import { grab } from '../shared/net.mjs';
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
uniform float uPale; vec3 paled(vec3 c){ return mix(c, uFog, uPale); } /* 标地点时模型褪淡，地形不褪 */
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
    lm: { sat: .92, gain: [1.25, 1.25, 1.25], sky: [.74, .82, .85], sun: [1.1, 1.06, .98], shade: [.5, .57, .6] }, lit: { key: 1, sat: .95, tint: [.98, 1.01, 1.02], glow: 1 },
    ink: { name: '#0e1719', halo: 'rgba(222,232,233,.92)', faint: '#24434a', sea: '#a9cfd1' }, base: 'hex' },
  paper: { name: '白色关卡图', bg: [.865, .885, .89], fog: [900, 4200],
    lm: { sat: .78, gain: [1.12, 1.12, 1.12], sky: [.86, .88, .9], sun: [.78, .76, .72], shade: [.44, .46, .49] }, lit: { key: 1.15, sat: .6, tint: [1, 1.005, 1.015], glow: .9 },
    ink: { name: '#08090b', halo: 'rgba(243,246,246,.95)', faint: '#59646a', sea: '#7b8b92' }, base: 'slab' },
  night: { name: '夜色战区', bg: [.028, .042, .085], fog: [800, 3800],
    lm: { sat: .8, gain: [1.4, 1.48, 1.65], sky: [.42, .55, .9], sun: [1.15, .92, .5], shade: [.1, .15, .32] }, lit: { key: .8, sat: 1, tint: [.95, .98, 1.08], glow: 1.6 },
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
  const S = STYLES[styleId], geo = await grab(ROOT + 'geo/geo.json');
  const { NX, NY, LON0, TOP } = geo, W = board ? 5200 : geo.W, H = board ? 5200 : geo.H, D = Math.PI / 180;
  const Y = lat => 1.25 * Math.asinh(Math.tan(.8 * lat * D)) / D * 10;
  const at = (lat, lon) => [((lon - LON0 + 360) % 360) * 10 - W / 2, TOP - Y(lat) - H / 2];
  const back = (x, z) => [Math.atan(Math.sinh((TOP - z - H / 2) / 10 * D / 1.25)) / .8 / D, ((x + W / 2) / 10 + LON0 + 540) % 360 - 180];
  // 高度和第一张地形图同时下，有了就能开图。湖、河、近处的海岸和海深在另外两张里，开图以后再下，不和前面的抢网速，下好就换上；没下来地图也能用。图片交给浏览器在后台解码，不卡住页面。
  const field = (n, near) => grab(ROOT + `geo/field${n}.webp`, 'blob').then(bitmap).then(img => { const t = new T.Texture(img); t.needsUpdate = true; t.flipY = false; t.minFilter = t.magFilter = near ? T.NearestFilter : T.LinearFilter; t.generateMipmaps = false; t.colorSpace = T.NoColorSpace; return t; });
  const main = field(''); main.catch(() => {});
  const raw = board ? new Uint16Array(NX * NY) : unpackHeight(new Uint8Array(await new Response((await grab(ROOT + 'geo/height.bin.gz', 'blob')).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()), NX, NY);
  onProgress(1);
  const height = board ? () => 0 : (x, z) => { const u = clamp((x / W + .5) * NX - .5, 0, NX - 1.01), v = clamp((z / H + .5) * NY - .5, 0, NY - 1.01), i = u | 0, j = v | 0, a = u - i, b = v - j, g = (p, q) => half(raw[q * NX + p]); return mix(mix(g(i, j), g(i + 1, j), a), mix(g(i, j + 1), g(i + 1, j + 1), a), b); };

  const gl = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: true });
  gl.outputColorSpace = T.LinearSRGBColorSpace; // 颜色在着色器里已经是屏幕上的值
  let dpr = Math.min(devicePixelRatio || 1, small ? 1.5 : 1.75); gl.setPixelRatio(dpr);
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(38, 1, 1, 9000), bg = new T.Color(...S.bg); scene.background = bg;
  const hTex = new T.DataTexture(raw, NX, NY, T.RedFormat, T.HalfFloatType); hTex.internalFormat = 'R16F'; hTex.magFilter = hTex.minFilter = T.LinearFilter; hTex.needsUpdate = true;
  const fTex = await main; onProgress(2); const blank = (...v) => { const t = new T.DataTexture(new Uint8Array(v), 1, 1, T.RGBAFormat); t.needsUpdate = true; return t; }; // 占位：没有湖、没有河，海岸用粗的那份，海深取中间
  const U = { uHgt: { value: hTex }, uFld: { value: fTex }, uFld2: { value: board ? fTex : blank(255, 255, 128, 255) }, uFld3: { value: board ? fTex : blank(255, 255, 0, 255) }, uSize: { value: new T.Vector2(W, H) }, uRise: { value: 1 }, uPale: { value: 0 }, uTime: { value: 0 }, uFog: { value: bg }, uFogAt: { value: new T.Vector2(...S.fog) }, uEye: { value: cam.position }, uSun: { value: new T.Vector3(-.62, .58, -.45).normalize() } };

  const sharpen = () => Promise.all((board ? [] : [['2', false, U.uFld2], ['3', true, U.uFld3]]).map(([n, near, u]) => field(n, near).then(t => { gl.initTexture(t); const was = u.value; u.value = t; was.dispose(); }).catch(e => console.warn('精细的地形图没下来，先用粗的', e.message))));

  // 有地标的地方先压平，免得模型半截埋在山里。
  const spots = board ? places : places.filter(p => p.lat != null).map(p => { const [x, z] = at(p.lat, p.lon); return Object.assign(p, { x: x + (p.dx || 0), z: z + (p.dz || 0), r: p.r || 13 }); }); // dx、dz：几处挤在同一座城里，摆开一点才看得清
  // 挨得近的地标按比例收小，最多长到碰着邻居为止。
  if (!board) for (const p of spots) if (p.lm) { p.r0 = p.r; p.cap = Math.min(p.r * 1.95, ...spots.filter(o => o !== p && o.lm).map(o => Math.hypot(o.x - p.x, o.z - p.z) * p.r / (p.r + (o.r0 || o.r)) * 1.02)); } for (const p of spots) if (p.cap) p.r = Math.max(7, Math.min(p.r, p.cap));
  const flat = spots.filter(p => p.lm), stand0 = p => { const hs = Array.from({ length: 12 }, (_, a) => Math.max(0, height(p.x + Math.cos(a * .5236) * p.r * .7, p.z + Math.sin(a * .5236) * p.r * .7))), c = height(p.x, p.z); p.y = Math.max(c > 1 ? Math.max(...hs, c) : hs.reduce((a, b) => a + b) / 12, .2) + .5; /* 陆上取最高处，海上取平均，免得埋进山或架在半空 */ }; for (const p of flat) if (board) p.y = p.alt || .06; else stand0(p);
  const stood = [...flat]; // 站在图上的地标；玩家后来标上去的也在里面，但不压平它脚下的地形
  // 压平只管到 1.66 倍半径，更远的不用算。这个函数每帧要问几百次
  const SPAN = 1.66, reach2 = flat.map(p => (p.r * SPAN) ** 2), ground = (x, z) => { let h = height(x, z); for (let i = 0; i < flat.length; i++) { const p = flat[i], dx = x - p.x, dz = z - p.z; if (dx * dx + dz * dz >= reach2[i]) continue; const k = 1 - smooth((Math.hypot(dx, dz) - p.r * 1.16) / (p.r * .5)); if (k > 0) h = mix(h, p.y, k); } return h; };
  // 地面分成几十块，每块只算碰得到它的那几座地标。原来每个像素都把全部地标算四遍
  const LIFT = n => `uniform vec4 uFlat[${n}]; uniform int uN; float grd(vec2 p){ float h = hgt(p); for(int i=0;i<uN;i++){ vec4 q = uFlat[i]; float k = 1. - smoothstep(0., 1., (distance(p, q.xy) - q.z*1.16) / (q.z*.5)); h = mix(h, q.w, k); } return h * uRise; }`;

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
    const near = (x, z) => flat.filter(p => Math.hypot(Math.max(0, Math.abs(p.x - x) - cw / 2), Math.max(0, Math.abs(p.z - z) - ch / 2)) < p.r * SPAN + 12 /* 算坡度时往旁边探的那一点 */), spot = (i, j) => [(i + .5) * cw - W / 2, (j + .5) * ch - H / 2], NF = Math.max(1, ...Array.from({ length: CX * CZ }, (_, k) => near(...spot(k % CX, k / CX | 0)).length)), lift = LIFT(NF);
    const mat = ps => new T.ShaderMaterial({ glslVersion: T.GLSL3, uniforms: { ...U, uN: { value: ps.length }, uFlat: { value: Array.from({ length: NF }, (_, k) => { const p = ps[k]; return p ? new T.Vector4(p.x, p.z, p.r, p.y) : new T.Vector4(1e6, 1e6, 1, 0); }) } }, vertexShader: COMMON + lift + `out vec3 vP; void main(){ vec4 w = modelMatrix * vec4(position, 1.); w.y = grd(w.xz); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: FRAG + lift + `in vec3 vP; out vec4 o;` + LOOK[styleId] + `void main(){ float e = max(1.1, distance(vP, uEye) * .0012); vec2 p = vP.xz; vec3 n = normalize(vec3(grd(p - vec2(e,0.)) - grd(p + vec2(e,0.)), 2.*e / 1.5, grd(p - vec2(0.,e)) - grd(p + vec2(0.,e)))); o = vec4(fogged(look(vP, n, 0., vec2(0.), 0.).rgb, vP), 1.); }` });
    const bare = mat([]); for (let j = 0; j < CZ; j++) for (let i = 0; i < CX; i++) { const [x, z] = spot(i, j), ps = near(x, z), m = new T.Mesh(g, ps.length ? mat(ps) : bare); m.position.set(x, 0, z); world.add(m); }
  }
  onProgress(3);

  // 地标：一座一个网格，贴图装进数组贴图，一次画完。
  const tint = (base, h, k = .6) => new T.Vector3(...base.map((v, i) => { const l = base[0] * .3 + base[1] * .59 + base[2] * .11; return h ? v * (1 - k) + l * h[i] * k : v; }));
  // 层号（低 6 位）、贴图坐标的量程（高 2 位）和遮蔽挤在 aP.w 里，格式见 docs/模型.md。材质表固定 64 格，所有模型就共用一个着色器，不用每座编译一次。
  const CELL = `vec3 cell(float w, vec2 t, out float l, out float a){ l = floor(w / 256.); a = (w - l*256.) / 255.; if(l < 0.) l += 256.; float k = floor(l / 64.); l -= k * 64.; return vec3(t * (k < .5 ? 2. : k < 1.5 ? 16. : k < 2.5 ? 256. : 8192.), l); }`;
  const lmMat = (tex, n, light, lift = 1) => new T.ShaderMaterial({ glslVersion: T.GLSL3, side: T.DoubleSide, uniforms: { ...U, uTex: { value: tex }, uK: { value: n }, uSat: { value: S.lm.sat }, uGain: { value: new T.Vector3(...S.lm.gain).multiplyScalar(lift) }, uSky: { value: tint(S.lm.sky, light?.[1], .3) }, uSunC: { value: tint(S.lm.sun, light?.[0]) }, uShade: { value: new T.Vector3(...S.lm.shade) }, uOn: { value: 1 }, uHot: { value: 0 } },
    vertexShader: `precision highp float; in vec4 aP; in vec2 aT; uniform float uK, uOn; out vec3 vP; out vec3 vT; out float vA; out float vH; ${CELL} void main(){ float l; vT = cell(aP.w, aT, l, vA); vec3 q = aP.xyz / 32767. * uK; q.y *= uOn; vH = q.y; vec4 w = modelMatrix * vec4(q, 1.); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: FRAG + `precision highp sampler2DArray; uniform sampler2DArray uTex; uniform float uSat, uHot, uOn; uniform vec3 uGain, uSky, uSunC, uShade; in vec3 vP; in vec3 vT; in float vA; in float vH; out vec4 o; void main(){ vec4 t = texture(uTex, vT); if(t.a < .42 || uOn < .02) discard; vec3 n = normalize(cross(dFdx(vP), dFdy(vP))); if(dot(n, uEye - vP) < 0.) n = -n; float ao = pow(vA, 1.35); vec3 c = t.rgb; float g = dot(c, vec3(.3,.59,.11)); c = mix(vec3(g), c, uSat) * uGain; vec3 L = mix(uShade, uSky, ao * (.66 + .34 * n.y)) + uSunC * max(dot(n, uSun), 0.) * smoothstep(.25, .8, vA); c *= L; c *= mix(.72, 1., smoothstep(0., .12, vH)); c += uHot * vec3(.10); o = vec4(paled(fogged(c, vP)), 1.); }` });
  // 有关卡光影的地标，按客户端 XScenePBR 的算式画（依据：客户端着色器里的 GLSL，不是目测）：
  //   漫反射 = 底色 ×（1 - 金属）×（主光 × n·l + 环境光与光影图按关卡给的比例混合）；高光用 GGX；反射取关卡自己的环境立方体图（压成二阶球谐）；
  //   阴影不是把主光去掉，而是整体乘 mix(阴影色, 1, …)；自发光最后加；曲线是后处理里的 (1 - e^(-3.25·s))^1.81，s 是伽马值。
  // light.json：关卡的主光、环境光、阴影色、球谐；模型的转角和材质底色修正。old 是早期关卡，材质只有 底色 × 光影图。
  const lightData = fetch(ROOT + 'data/light.json').then(r => r.ok ? r.json() : null).catch(() => null);
  const GREY = [.9, 0, 0, 0, 0, 0, 0, 0, 0].flatMap(v => [v, v, v]);
  const lightOf = async (p, h) => { const A = await lightData, m = A?.models[p.lm] || {}, s = A?.scenes[h.scene] || { sun: h.sunC }, dark = s.dark || [0, 0, 0, s.old ? 0 : .55];
    return { sun: s.old ? [0, 0, 0] : s.sun, amb: s.amb || [0, 0, 0, 0], dark, spec: s.old ? [0, 0, 0] : s.spec || [1, 1, 1], sh: s.sh || GREY, yaw: (m.yaw || 0) * D, mat: m.mat || {} }; };
  // 曝光：先算这座在游戏里大概多亮（按面积取中位），只补一部分差距，夜景仍比白天暗。albedo 是每格贴图的平均底色。
  const exposure = (h, L, albedo, pos, aL, ix) => { const lum = (r, g, b) => r * .3 + g * .59 + b * .11, a = [], n = ix.length / 3, step = Math.max(1, n / 5000 | 0), sun = lum(...L.sun), ld = Math.hypot(...h.sun), amb = lum(...L.amb), dk = lum(...L.dark), env = lum(...L.sh) * .2 * lum(...L.spec); let W = 0;
    for (let t = 0; t < n; t += step) { const [i, j, k] = [ix[t * 3] * 4, ix[t * 3 + 1] * 4, ix[t * 3 + 2] * 4], ux = pos[j] - pos[i], uy = pos[j + 1] - pos[i + 1], uz = pos[j + 2] - pos[i + 2], vx = pos[k] - pos[i], vy = pos[k + 1] - pos[i + 1], vz = pos[k + 2] - pos[i + 2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, w = Math.hypot(nx, ny, nz) || 1, nl = Math.max(0, (nx * h.sun[0] + ny * h.sun[1] + nz * h.sun[2]) / w / ld);
      const lb = lum(aL[i] ** 2, aL[i + 1] ** 2, aL[i + 2] ** 2) / 65025 * h.max, sm = aL[i + 3] / 255, vA = (pos[i + 3] & 255) / 255, none = (1 - smooth((lb - .004) / .026)) * (1 - smooth((sm - .02) / .1)), b = lb + none * vA * .6 * lum(L.sh[0], L.sh[1], L.sh[2]) * .282, s = 1 - L.dark[3] * (1 - mix(sm, smooth((vA - .35) / .55), none)), l = pos[i + 3] >> 8 & 63, al = albedo[l], me = h.mats[l]?.[3] || 0; a.push([(al * (.96 - .96 * me) * (sun * nl + b * (1 - L.amb[3]) + amb * L.amb[3]) + mix(.04, al, me) * env) * (dk + (1 - dk) * s), w]); W += w; }
    a.sort((x, y) => x[0] - y[0]); const at = f => { let q = W * f; for (const [v, w] of a) if ((q -= w) <= 0) return Math.max(v, 1e-4); return .1; }; const k = Math.pow(.085 / at(.5), .7); return clamp(Math.max(Math.min(k, .45 / at(.93)), k * .5), .5, 90); }; // 亮部快到顶时少补一点，最多少补一半
  const litMat = (tex, nrm, h, n, L, k, turn) => { const G = S.lit, a = turn + L.yaw, V3 = v => new T.Vector3(...v), col = [], sp = []; for (let i = 0; i < 64; i++) { const m = L.mat[i] || [1, 1, 1, 1, 1]; col.push(V3(m)); sp.push(new T.Vector2(m[3], m[4])); }
    return new T.ShaderMaterial({ glslVersion: T.GLSL3, side: T.DoubleSide, uniforms: { ...U, uTex: { value: tex }, uNrm: { value: nrm }, uK: { value: n }, uMax: { value: h.max }, uExp: { value: G.key * k }, uLd: { value: V3(h.sun).normalize() }, uSunC: { value: V3(L.sun) }, uAmb: { value: new T.Vector4(...L.amb) }, uDark: { value: new T.Vector4(...L.dark) }, uSpec: { value: V3(L.spec) }, uSh: { value: Array.from({ length: 9 }, (_, i) => V3(L.sh.slice(i * 3, i * 3 + 3))) }, uTurnE: { value: new T.Vector2(Math.cos(a), Math.sin(a)) }, uMat: { value: Array.from({ length: 64 }, (_, i) => new T.Vector4(...h.mats[i] || [0, 0, 0, 0])) }, uCol: { value: col }, uSp: { value: sp }, uSat: { value: G.sat }, uTint: { value: V3(G.tint) }, uGlow: { value: G.glow }, uOn: { value: 1 }, uHot: { value: 0 } },
    vertexShader: `precision highp float; in vec4 aP; in vec2 aT; in vec4 aL; uniform float uK, uOn, uMax; uniform vec3 uLd; uniform vec4 uMat[64]; uniform vec3 uCol[64]; uniform vec2 uSp[64]; out vec3 vP; out vec3 vT; out float vA; out vec4 vL; flat out vec3 vD; flat out vec4 vM; flat out vec3 vC; flat out vec2 vS; ${CELL} void main(){ float l; vT = cell(aP.w, aT, l, vA); int i = int(l); vL = vec4(aL.rgb * aL.rgb * uMax, aL.a); vM = uMat[i]; vC = uCol[i]; vS = uSp[i]; vec3 q = aP.xyz / 32767. * uK; q.y *= uOn; vD = normalize(mat3(modelMatrix) * uLd); vec4 w = modelMatrix * vec4(q, 1.); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: FRAG + `precision highp sampler2DArray; uniform sampler2DArray uTex, uNrm; uniform float uSat, uHot, uOn, uExp, uGlow; uniform vec3 uTint, uSunC, uSpec, uSh[9]; uniform vec4 uAmb, uDark; uniform vec2 uTurnE; in vec3 vP; in vec3 vT; in float vA; in vec4 vL; flat in vec3 vD; flat in vec4 vM; flat in vec3 vC; flat in vec2 vS; out vec4 o;
vec3 sky(vec3 d, float b1, float b2){ d = vec3(uTurnE.y*d.z - uTurnE.x*d.x, d.y, uTurnE.y*d.x + uTurnE.x*d.z); return max(uSh[0]*.282 + b1*.4886*(uSh[1]*d.y + uSh[2]*d.z + uSh[3]*d.x) + b2*(1.0925*(uSh[4]*d.x*d.y + uSh[5]*d.y*d.z + uSh[7]*d.x*d.z) + .3154*uSh[6]*(3.*d.z*d.z - 1.) + .5463*uSh[8]*(d.x*d.x - d.y*d.y)), 0.); }
void main(){ vec4 t = texture(uTex, vT); if(t.a < .42 || uOn < .02) discard; vec4 m = texture(uNrm, vT);
  vec3 dx = dFdx(vP), dy = dFdy(vP), g = normalize(cross(dx, dy)), v = normalize(uEye - vP); if(dot(g, v) < 0.) g = -g;
  vec2 tx = dFdx(vT.xy), ty = dFdy(vT.xy); vec3 a = cross(dy, g), b = cross(g, dx), tu = a*tx.x + b*ty.x, tv = a*tx.y + b*ty.y; float s = inversesqrt(max(max(dot(tu,tu), dot(tv,tv)), 1e-20)); vec2 q = m.xy*2. - 1.; vec3 n = normalize(tu*s*q.x - tv*s*q.y + g * sqrt(max(.08, 1. - dot(q,q))));
  vec3 c = pow(t.rgb, vec3(2.2)) * vC; float ro = clamp(m.z, .05, 1.), me = vM.w, em = clamp((1. - m.a) * 1.25 - .02, 0., 1.), nl = max(dot(n, vD), 0.), nv = max(dot(n, v), 0.);
  // 游戏镜头到不了的面（屋顶、外墙背面）烘焙值和阴影都是 0，等于没有数据：拿同一张环境图当天光补，遮挡用切模型时算的 vA。
  float none = (1. - smoothstep(.004, .03, dot(vL.rgb, vec3(.3,.59,.11)))) * (1. - smoothstep(.02, .12, vL.a)), sh = mix(vL.a, smoothstep(.35, .9, vA), none); vec3 bake = vL.rgb + none * vA * .6 * sky(n, .667, .25);
  vec3 amb = mix(bake, uAmb.rgb, uAmb.a), f0 = mix(vec3(.04), c, me) * vS.x, h = normalize(v + vD);
  vec4 r = ro * vec4(-1., -.0275, -.572, .022) + vec4(1., .0425, 1.04, -.04); float e = min(r.x*r.x, exp2(-9.28*nv)) * r.x + r.y; vec3 F = f0 * (r.z - 1.04*e) + (r.w + 1.04*e) * clamp(f0.g*50., 0., 1.);
  float a2 = max(ro*ro, .002); a2 *= a2; float nh = max(dot(n, h), 0.), dd = (nh*a2 - nh)*nh + 1.00001, sp = min(a2 * .3183 / (dd*dd), 24.);
  vec3 lit = c * (.96 - .96*me) * (uSunC*nl + amb) + F * (sp*nl*uSunC*step(.001, uSpec.g) + sky(reflect(-v, n), mix(1., .667, ro), mix(1., .25, ro)) * uSpec * vS.y * mix(.4, 1., vA));
  lit *= mix(uDark.rgb, vec3(1.), 1. - uDark.a * (1. - sh)); lit += c * vM.rgb * em * uGlow; lit *= uExp * (1. + uHot * .25);
  vec3 k = pow(1. - exp(-3.25 * pow(lit, vec3(1./2.2))), vec3(1.81)); k = mix(vec3(dot(k, vec3(.3,.59,.11))), k, uSat) * uTint; o = vec4(paled(fogged(min(k, 1.), vP)), 1.); }` }); };
  // 曝光只在远处小模型上算一次，精细版沿用，换档时亮度不会跳。
  // 贴图本来就亮的压暗一点，免得在强光下变成一片白
  const dimmer = (mean, pos, ix) => { let w = 0, v = 0; const step = Math.max(1, ix.length / 9000 | 0) * 3; for (let i = 0; i < ix.length; i += step) { const p = ix[i] * 4, q = ix[i + 1] * 4, r = ix[i + 2] * 4, a = [0, 1, 2].map(k => pos[q + k] - pos[p + k]), b = [0, 1, 2].map(k => pos[r + k] - pos[p + k]), A = Math.hypot(a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]); w += A; v += A * mean[(pos[p + 3] >> 8) & 63]; } return clamp(.42 / Math.max(v / w, .01), .78, 1); };
  const make = async (h, tex, nrm, p, g) => { if (!nrm) { p.dim ??= dimmer(tex.userData.mean, g.getAttribute('aP').array, g.index.array); return lmMat(tex, h.scale, p.light, (p.lift || 1) * p.dim); } /* 自己建的模型没有烘好的光影 */ const L = await lightOf(p, h); p.expo ??= exposure(h, L, tex.userData.mean.map((v, i) => v * (L.mat[i]?.[1] ?? 1)), g.getAttribute('aP').array, g.getAttribute('aL').array, g.index.array) * (p.dim || 1); return litMat(tex, nrm, h, h.scale, L, p.expo, (p.turn || 0) * D); };
  const pose = (p, h, foot) => { const m = p.mesh, k = p.k || 1; m.scale.setScalar(p.r * k); m.position.set(p.x, p.y + (p.up || 0) + (styleId === 'sand' && !board ? p.y * .2 + .72 : .05), p.z); m.rotation.y = (p.turn || 0) * D; p.tall = Math.min(h.top, 1.6);
      if (p.base && foot) { const n = 64, d = new Uint8Array(n * n * 4); for (let i = 0; i < n * n; i++) d[i * 4] = foot[i]; const t = new T.DataTexture(d, n, n, T.RGBAFormat); t.minFilter = t.magFilter = T.LinearFilter; t.needsUpdate = true; const u = p.base.material.uniforms; if (u.uFoot.value !== none) u.uFoot.value.dispose(); u.uFoot.value = t; u.uTurn.value.set(Math.cos(m.rotation.y) / k, Math.sin(m.rotation.y) / k); } };
  const rough = { x: 0, z: 0, dist: 1, az: 0, pol: 1 }, lms = streamer({ gl, root: ROOT + 'lm/', small, make, view: () => vw, eye: c => stand(c, Object.assign(rough, goal)),
    put(p, g, mat, h, foot) { const m = new T.Mesh(g, mat); p.mesh = m; pose(p, h, foot); p.born = performance.now(); m.visible = p.show !== false; if (p.own) { let was; /* 标地点时别的模型褪淡，自己标的不褪 */ m.onBeforeRender = () => { was = U.uPale.value; U.uPale.value = 0; mat.uniformsNeedUpdate = true; }; m.onAfterRender = () => { U.uPale.value = was; mat.uniformsNeedUpdate = true; }; } world.add(m); } });
  // 地标直接站在地面上：一圈线标出范围，模型贴地的地方有一片影子。影子按模型贴地部分的轮廓算（foot），太阳方向和地形一致。
  const none = new T.DataTexture(new Uint8Array(4), 1, 1, T.RGBAFormat); none.needsUpdate = true;
  const RING = { night: `float e = fwidth(d) + 1e-4; ring = 1. - smoothstep(.012, .012 + e, abs(d - 1.1)); float t = abs(fract(atan(vL.y, vL.x) / 1.5708) - .5); ring = max(ring, (1. - smoothstep(.02, .02 + e, abs(d - 1.15))) * step(.44, t)); line = vec3(1., .84, .2); fill = vec3(.03,.045,.10); k = .42 * (1. - smoothstep(1.08, 1.1, d));`,
    paper: `vec2 q = abs(vL.yx); float h = max(q.x, q.x*.5 + q.y*.8660254), e = fwidth(h) + 1e-4; ring = 1. - smoothstep(.011, .011 + e, abs(h - 1.02)); line = vec3(.05,.055,.065); fill = vec3(.97,.98,.98); k = .5 * (1. - smoothstep(1.01, 1.02, h));`, sand: '' }[styleId];
  const ring = p => { const t = (p.turn || 0) * D; const m = new T.Mesh(new T.PlaneGeometry(p.r * 2.7, p.r * 2.7).rotateX(-Math.PI / 2), new T.ShaderMaterial({ glslVersion: T.GLSL3, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: board ? 0 : -2, polygonOffsetUnits: -4, uniforms: { ...U, uFoot: { value: none }, uR: { value: p.r }, uTurn: { value: new T.Vector2(Math.cos(t), Math.sin(t)) } }, vertexShader: `uniform float uR; out vec3 vP; out vec2 vL; void main(){ vL = position.xz / uR; vec4 w = modelMatrix * vec4(position, 1.); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: FRAG + `uniform sampler2D uFoot; uniform vec2 uTurn; in vec3 vP; in vec2 vL; out vec4 o; float foot(vec2 p){ p = vec2(p.x*uTurn.x - p.y*uTurn.y, p.x*uTurn.y + p.y*uTurn.x); return texture(uFoot, p / 2.7 + .5).r; }
void main(){ float d = length(vL), ring = 0., k = 0.; vec3 line = vec3(0.), fill = vec3(0.); ${RING}
  float sh = max(foot(vL) * ${styleId === 'paper' ? '.42' : '.62'}, foot(vL + uSun.xz * .13) * ${styleId === 'paper' ? '.30' : '.45'}) * (1. - smoothstep(1.2, 1.34, d));
  vec3 c = fill; float a = k; c = mix(c, ${styleId === 'paper' ? 'vec3(.16,.20,.23)' : 'vec3(.0,.008,.02)'}, a > 0. ? sh / (sh + a*(1.-sh) + 1e-4) : 1.); a = sh + a*(1. - sh); c = mix(c, line, ring); a = max(a, ring); if(a < .004) discard; o = vec4(fogged(c, vP), a * (1. - uPale)); }` }));
    m.position.set(p.x, p.y + (styleId === 'sand' && !board ? p.y * .2 + .72 : .05) + .03, p.z); m.renderOrder = 1; p.base = m; world.add(m); }; if (STAGE[board] !== 'space') flat.forEach(ring);
  // 开图要的 14 座一次全要，离服务器远的人不用等三个来回。
  // 离开场视野近的先搭好就开图，其余的在后台一座座立起来。
  const [hx, hz] = board ? [home[0], home[1]] : at(home[0], home[1]), queue = [...flat].sort((a, b) => Math.hypot(a.x - hx, a.z - hz) - Math.hypot(b.x - hx, b.z - hz)), first = Math.min(queue.length, 14); let got = 0, opened; const ready = new Promise(r => opened = r); if (!first) opened();
  const rest = Promise.all([ready.then(sharpen), ...Array.from({ length: 16 }, async () => { for (let p; p = queue.shift();) { try { await lms.far(p); } catch (e) { console.error('地标没读出来', p.lm, e.message); } onProgress(3 + Math.min(1, ++got / first)); if (got === first) opened(); } })]); const warm = () => gl.compileAsync(scene, cam); /* 着色器在后台编译好再画第一帧，不然第一帧会卡住 */ await Promise.all([warm(), ready]); await warm();

  // 镜头：goal 是要去的地方，cur 每帧追过去。
  const HOME = { x: hx, z: hz, dist: home[2], az: 0, pol: home[3] || .58 }, cur = { ...HOME, dist: HOME.dist * 1.12, pol: .05, up: 0 }, goal = { ...HOME, up: 0 }; let rate = .9, gy = 0, off = 0, down = 0; const view = { off: 0, down: 0 };
  // 走不进去的地标（X.close 说了算）可以一直凑到墙跟前，离它越远最近距离越大。up：看着的那一点比地面高多少，凑近了才有
  const MIN = board ? 45 : 60, FAR = board ? 2100 : 2900; let MAX = FAR; /* 路线太长时会放宽，见 walk.mjs */ const TIGHT = 5, near1 = g => { let best = null, bd = 3; for (const p of stood) if (p.mesh?.visible && X.close?.(p)) { const d = Math.hypot(g.x - p.x, g.z - p.z) / p.r; if (d < bd) { bd = d; best = p; } } return [best, bd]; }, least = g => mix(TIGHT, MIN, smooth((near1(g)[1] - 1.3) / 1.5)), lift = g => (g.up || 0) * smooth((110 - g.dist) / 50);
  // 鼠标指着模型的哪一点。只查能凑近看的，凑近以后才查
  // 从一处飞到另一处：远近和平移连成一条弧，时间按“走过几个屏幕”算，不分两段冲。
  // 算法是 van Wijk 和 Nuij 的 Smooth and efficient zooming and panning，d3 的 interpolateZoom、Mapbox 的 flyTo 用的也是它。
  // RHO 越小越少拉远。each(u, 完了没有) 每帧报告走了几成，路线上的人照它走，和镜头同步。
  const RHO = 1, wide = d => d * .689 * Math.min(1.5, vw.w / vw.h); let leg = null;
  const arc = (a, b) => { const w0 = wide(a.dist), w1 = wide(b.dist), dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz), r2 = RHO * RHO; if (d < 1e-3 * w0) return { S: Math.abs(Math.log(w1 / w0)) / RHO, at: t => [t, Math.pow(w1 / w0, t)] }; const b0 = (w1 * w1 - w0 * w0 + r2 * r2 * d * d) / (2 * w0 * r2 * d), b1 = (w1 * w1 - w0 * w0 - r2 * r2 * d * d) / (2 * w1 * r2 * d), r0 = Math.log(Math.sqrt(b0 * b0 + 1) - b0), r1 = Math.log(Math.sqrt(b1 * b1 + 1) - b1), S = (r1 - r0) / RHO, c = Math.cosh(r0); return { S, at: t => { const s = RHO * t * S + r0; return [w0 / (r2 * d) * (c * Math.tanh(s) - Math.sinh(r0)) , c / Math.cosh(s)]; } }; };
  // track：自己给每一刻的镜头（t 从 0 到 1），sec 是一共几秒。给了它就不走默认的弧线
  const fly = (to, { least = 1.6, most = 5.5, each, track, sec } = {}) => { land(); const from = { ...cur }, end = { ...cur, up: 0, ...to || {} }; end.az = from.az + ((end.az - from.az + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI; if (to) { Object.assign(goal, end); keep(goal); Object.assign(end, goal); } const way = to && arc(from, end); leg = { from, end, way, t: 0, sec: sec || Math.min(most, Math.max(least, way ? way.S * 1.9 : 0)), each, track, cam: !!to }; return leg.sec; };
  // 飞到一半被别的动作接手：镜头从现在的地方接着走，路线上的人照样走完
  const drop = () => { if (!leg?.cam) return; const { end } = leg; for (const n of ['x', 'z', 'az', 'pol', 'up']) goal[n] += cur[n] - end[n]; goal.dist *= cur.dist / end.dist; leg.cam = false; }, land = () => { const l = leg; leg = null; l?.each?.(1, true); };
  const along = dt => { if (!leg) return; const l = leg; l.t = Math.min(1, l.t + dt / l.sec); const e = .5 - .5 * Math.cos(Math.PI * l.t), [u, z] = l.way ? l.way.at(e) : [e, 1]; if (l.cam && l.track) Object.assign(cur, l.track(l.t)); else if (l.cam) { cur.x = l.from.x + (l.end.x - l.from.x) * u; cur.z = l.from.z + (l.end.z - l.from.z) * u; cur.dist = l.from.dist * z; for (const n of ['az', 'pol', 'up']) cur[n] = l.from[n] + (l.end[n] - l.from[n]) * e; } if (l.t >= 1) { if (l.cam) Object.assign(cur, l.end); land(); } else l.each?.(l.track ? l.t : l.cam ? u : e, false); };
  const surface = (px, py) => { if (cur.dist > 170) return null; const [p] = near1(goal); if (!p) return null; ray.setFromCamera({ x: px / vw.w * 2 - 1, y: 1 - py / vw.h * 2 }, cam); const M = p.mesh, inv = M.matrixWorld.clone().invert(), o = ray.ray.origin.clone().applyMatrix4(inv), d = ray.ray.direction.clone().transformDirection(inv), t = strike(M.geometry, M.material.uniforms.uK.value, o, d); return t < Infinity ? o.addScaledVector(d, t).applyMatrix4(M.matrixWorld) : null; };
  const keep = g => { g.dist = clamp(g.dist, g.dist < MIN ? least(g) : MIN, MAX); g.up = g.dist > 110 ? 0 : clamp(g.up || 0, 0, 80); g.pol = clamp(g.pol, .03, 1.46); g.x = clamp(g.x, -W / 2, W / 2); g.z = clamp(g.z, -H / 2, H / 2); };
  const stand = (c, g) => { const s = Math.sin(g.pol), y = Math.max(0, ground(g.x, g.z)) + lift(g); c.fov = cam.fov; c.aspect = cam.aspect; c.near = cam.near; c.far = cam.far; c.position.set(g.x + Math.sin(g.az) * s * g.dist, y + Math.cos(g.pol) * g.dist, g.z + Math.cos(g.az) * s * g.dist); c.lookAt(g.x, y, g.z); c.updateProjectionMatrix(); c.updateMatrixWorld(); };
  const place = () => { const s = Math.sin(cur.pol), y = gy + lift(cur); cam.position.set(cur.x + Math.sin(cur.az) * s * cur.dist, y + Math.cos(cur.pol) * cur.dist, cur.z + Math.cos(cur.az) * s * cur.dist); const g = ground(cam.position.x, cam.position.z) + clamp(cur.dist * .06, .5, 3.5); if (cam.position.y < g) cam.position.y = g; cam.near = board ? Math.max(Math.min(.8, cur.dist * .03), cur.dist * .05) : Math.min(1500, Math.max(clamp(cur.dist * .03, .15, .8), (cam.position.y - 90) * .25)); cam.updateProjectionMatrix(); cam.up.set(0, 1, 0); if (cur.pol < .06) { cam.up.set(-Math.sin(cur.az), 0, -Math.cos(cur.az)); } cam.lookAt(cur.x, y, cur.z); cam.updateMatrixWorld(); const far = board ? 0 : .95 * smooth((cur.dist - 350) / 1300); for (const p of stood) { const grow = Math.min(1 + far, Math.max(1, (p.cap || 1e9) / p.r)); if (p.mesh) { const up = still ? 1 : smooth((performance.now() - p.born) / 700); p.mesh.scale.set(p.r * grow, p.r * grow * Math.max(.02, up), p.r * grow); p.top = p.mesh.position.y + p.tall * p.r * grow * up; } else p.top = p.y + p.r * .4; if (p.base) p.base.scale.set(grow, 1, grow); } };
  const v = new T.Vector3(), vw = { w: 1, h: 1 }, project = (x, y, z) => { v.set(x, y, z).project(cam); return [(v.x * .5 + .5) * vw.w, (-v.y * .5 + .5) * vw.h, v.z]; };
  // 镜头停在 g 时，某一点会在屏幕哪里。排小图用：人还没走到，先按走到以后的画面排
  const spare = new T.PerspectiveCamera(), foresee = g => { stand(spare, g); if (Math.abs(view.off) + Math.abs(view.down) > .5) spare.setViewOffset(vw.w, vw.h, view.off, view.down, vw.w, vw.h); else spare.clearViewOffset(); return (x, y, z) => { v.set(x, y, z).project(spare); return [(v.x * .5 + .5) * vw.w, (-v.y * .5 + .5) * vw.h, v.z]; }; };
  const ray = new T.Raycaster(), pick = (px, py) => { ray.setFromCamera({ x: px / vw.w * 2 - 1, y: 1 - py / vw.h * 2 }, cam); const o = ray.ray.origin, d = ray.ray.direction; if (d.y >= -1e-3) return null; let t = Math.max(0, (o.y - 40) / -d.y); for (let i = 0; i < 90; i++) { const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t, g = Math.max(0, ground(x, z)); if (y - g < .4) return [x, z]; t += Math.max(.3, (y - g) * .55); } return null; };
  // 鼠标指着的地方，在高度为 h 的水平面上是哪一点。拖动时用。
  const aim = (px, py, h) => { ray.setFromCamera({ x: px / vw.w * 2 - 1, y: 1 - py / vw.h * 2 }, cam); const o = ray.ray.origin, d = ray.ray.direction; if (d.y > -.02) return null; const t = (h - o.y) / d.y; return t > 0 ? [o.x + d.x * t, o.z + d.z * t] : null; };
  const resize = () => { vw.w = canvas.clientWidth; vw.h = canvas.clientHeight; gl.setSize(vw.w, vw.h, false); cam.aspect = vw.w / vw.h; cam.updateProjectionMatrix(); }; resize(); addEventListener('resize', resize);
  // 玩家一次标了很多处时，模型排着队下，同时最多六座
  const line = []; let going = 0; const inTurn = f => new Promise((ok, no) => { line.push(async () => { try { ok(await f()); } catch (e) { no(e); } }); const next = async () => { if (going > 5 || !line.length) return; going++; await line.shift()(); going--; next(); }; next(); });
  const X = {}; // 进关卡时镜头和画面由那边接管，见 src/level/enter.mjs
  const frame = []; let since = 0; frame.push(dt => { if ((since += dt) > .2) { since = 0; lms.tick(); } }); let last = performance.now(), slow = 0; const intro = { t: 0, on: false };
  const tick = now => { const dt = Math.min(.1, (now - last) / 1000); last = now; U.uTime.value += dt; if (board) U.uFogAt.value.set(cur.dist * 1.6 + 200, cur.dist * 3 + 700); else U.uFogAt.value.set(cur.dist * 1.25 + 200, cur.dist * 2.5 + 1500); if (intro.on) { intro.t = Math.min(1, intro.t + dt / 3.4); U.uRise.value = smooth(intro.t); }
    along(dt); const k = leg?.cam ? 0 : 1 - Math.exp(-dt * rate); for (const n of ['x', 'z', 'az', 'pol', 'up']) cur[n] += (goal[n] - cur[n]) * k; cur.dist *= Math.pow(goal.dist / cur.dist, k); /* 远近按倍数追，拉近拉远一样匀 */ off += (view.off - off) * (1 - Math.exp(-dt * 4)); down += (view.down - down) * (1 - Math.exp(-dt * 4)); if (Math.abs(off) + Math.abs(down) > .5) cam.setViewOffset(vw.w, vw.h, off, down, vw.w, vw.h); else cam.clearViewOffset(); gy += (Math.max(0, ground(cur.x, cur.z)) * U.uRise.value - gy) * (1 - Math.exp(-dt * 4)); place(); X.pose?.(cam, dt); if (!X.draw?.(dt)) gl.render(scene, cam);
    if (dt > .036 && ++slow > 40 && dpr > .85) { slow = 0; dpr = Math.max(.85, dpr * .85); gl.setPixelRatio(dpr); resize(); } else if (dt < .03) slow = Math.max(0, slow - 1);
    for (const f of frame) f(dt); };
  // 手机走进关卡时画得更细，出来还原。地图已经因为太慢降过清晰度的，说明这台手机吃不消，不加
  const DPR = dpr; let fine = false; const crisp = v => { if (!small || v === fine || v && dpr < DPR) return; fine = v; dpr = v ? Math.min(devicePixelRatio || 1, 2) : DPR; gl.setPixelRatio(dpr); resize(); };
  let run = requestAnimationFrame(function loop(t) { run = requestAnimationFrame(loop); tick(t); });
  return { X, gl, small, crisp, span: [W, H], get far() { return MAX; }, set far(v) { MAX = Math.max(FAR, v || 0); }, surface, center: () => new T.Vector3(cur.x, gy + lift(cur), cur.z), S, geo, board, rest, lms, sharp: lms.sharp, cam, cur, goal, HOME, vw, places: spots, U, scene, world, height, ground, at, back, project, foresee, pick, aim, frame, resize, keep, view,
    fly, land, arc, hold(o) { leg = null; Object.assign(goal, o); keep(goal); Object.assign(cur, goal); }, get flying() { return !!leg; },
    go(to, r = 2.2) { drop(); Object.assign(goal, 'x' in to ? { up: 0 } : {}, to); goal.az = cur.az + ((goal.az - cur.az + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI; keep(goal); rate = r; }, move(r = 9) { drop(); keep(goal); rate = r; }, 
    start() { intro.on = true; intro.t = 0; U.uRise.value = 0; Object.assign(cur, HOME, { dist: HOME.dist * 1.12, pol: .05 }); Object.assign(goal, HOME); rate = .9; }, settle() { if (leg) leg.cam = false; land(); intro.on = false; intro.t = 1; U.uRise.value = 1; Object.assign(cur, goal); off = view.off; down = view.down; gy = Math.max(0, ground(cur.x, cur.z)); place(); tick(performance.now()); }, async change(p, o) { const n = await lms.change(p, o); if (n) pose(p, n.h, n.foot); return !!n; }, info: () => gl.info.render,
    // 玩家标上去的地标：放上、撤掉。p 要有 r，地面上的写 lat、lon，别的图上的写 x、z；没有 lm 的只占个位置，标记由文字层画
    async add(p) { if (!board) [p.x, p.z] = at(p.lat, p.lon); p.cap = p.r * 1.5; const y = Math.max(0, ground(p.x, p.z)); if (!p.lm) { p.y = y; spots.push(p); return; } if (board) p.y = y || .06; else stand0(p); if (STAGE[board] !== 'space') ring(p); spots.push(p); stood.push(p); try { await inTurn(() => p.gone || lms.far(p)); } catch (e) { this.remove(p); throw e; } if (p.gone) this.remove(p); },
    remove(p) { p.gone = true; for (const a of [spots, stood]) { const i = a.indexOf(p); if (i >= 0) a.splice(i, 1); } if (p.base) { world.remove(p.base); p.base.geometry.dispose(); if (p.base.material.uniforms.uFoot.value !== none) p.base.material.uniforms.uFoot.value.dispose(); p.base.material.dispose(); p.base = null; } if (p.mesh) world.remove(p.mesh); lms.remove(p); p.mesh = null; }, dispose() { cancelAnimationFrame(run); lms.stop(); gl.dispose(); } };
}
