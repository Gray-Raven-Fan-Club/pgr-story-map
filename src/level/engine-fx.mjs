// 特效和角色的原版着色器要引擎给的全局量。fxGlobals(L) 的 L 是关卡头；step(关卡, 镜头) 每帧调用一次，只有用到背景画面的关卡才会多画一遍。
import * as T from 'three';
const val = value => ({ value }), W1 = [1, 1, 1, 1], lin = v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4, rgb = (c = W1, k = 1) => new T.Vector3(lin(c[0]) * k, lin(c[1]) * k, lin(c[2]) * k), dot = (...c) => { const t = new T.DataTexture(new Uint8Array(c), 1, 1); t.needsUpdate = true; return t; };
export function fxGlobals(L) {
  const I = L.info || {}, C = n => val(rgb(I['XGlobalCharacter' + n])), F = I.FogLinear || { LinearFogColor: [0, 0, 0, 0], LinearFogStart: 0, LinearFogEnd: 1e6 }, d = F.LinearFogEnd - F.LinearFogStart, w = Math.abs(d) < 1e-4 ? 1e-4 : d, sun = L.sun ? new T.Vector3(-L.sun[0], L.sun[1], L.sun[2]).normalize() : new T.Vector3(0, 1, 0);
  return {
    // 角色的光：颜色照场景参数。方向在游戏里由脚本按镜头算，场景里没有存，这里用主光方向
    _XGlobalCharacterLightDir: val(sun), _GlobalRimLightDir: val(sun), _XGlobalCharacterLightColor: val(rgb(I.XGlobalCharacterLightColor, I.XGlobalCharacterLightIntensity ?? 1)), _XGlobalCharacterAmbientColor: C('AmbientColor'), _XGlobalCharSpecularColor: val(rgb(I.XGlobalCharSpecularColor, I.XGlobalCharSpecularIntensity ?? 1)),
    ...Object.fromEntries(['NoShadowColor', 'OneShadowColor', 'TwoShadowColor', 'RimColor', 'SkinNoShadowColor', 'SkinOneShadowColor', 'SkinTwoShadowColor', 'SkinRimColor'].map(n => ['_XGlobalCharacter' + n, C(n)])), _XGlobalCharacterShadowIntensity: val(I.XGlobalCharacterShadowIntensity ?? 1), _XGlobalCharacterSkinShadowIntensity: val(I.XGlobalCharacterSkinShadowIntensity ?? 1), _XGlobalCharacterNoShadowBloomAdd: val(I.XGlobalCharacterNoShadowBloomAdd ?? 0),
    hlslcc_mtx4x4_XCubemapRot: val([[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]].map(v => new T.Vector4(...v))),
    // 特效和角色的雾用场景的远近雾
    _LinearFogColor: val(new T.Vector4(...rgb(F.LinearFogColor).toArray(), F.LinearFogColor[3])), _LinearFogParams: val(new T.Vector4(-1 / w, F.LinearFogEnd / w, 0, 0)), _CharDistanceFogIntensity: val(I.DistanceFogIntensity ?? 0),
    // 材质自己的“额外曝光”开关要全局也开着才算数
    _AdditionalExposureSwitch: val(1),
    // 没指定流动贴图时客户端默认是灰的，也就是不流动
    _FlowTex: val(dot(128, 128, 128, 255)),
    // 背景的颜色，由 step 画；深度用 engine-water.mjs 的读法
    _GlobalOffScreenColorBuffer: val(dot(0, 0, 0, 0)) };
}
const seen = new WeakMap();
export function step(L, cam) {
  let s = seen.get(L); if (!s) { const need = L.meshes.filter(m => /_GlobalOffScreenColorBuffer/.test(m.material.fragmentShader)); seen.set(L, s = { need }); }
  if (!s.need.length) return;
  const gl = L.gl, W = Math.max(2, L.post.w >> 1), H = Math.max(2, L.post.h >> 1);
  if (!s.a) { s.a = new T.WebGLRenderTarget(W, H, { type: T.HalfFloatType, depthTexture: new T.DepthTexture(W, H, T.UnsignedIntType) }); L.U._GlobalOffScreenColorBuffer.value = s.a.texture; L.abort.signal.addEventListener('abort', () => { s.a.depthTexture.dispose(); s.a.dispose(); });
    // 这些材质有的排在不透明队列里，画到它时深度还不全，所以用这一遍的深度
    for (const m of s.need) m.material.uniforms._XGlobalDepthTex = val(s.a.depthTexture); }
  if (s.a.width !== W || s.a.height !== H) s.a.setSize(W, H);
  const hid = L.meshes.filter(m => m.visible && (m.userData.ps || m.material.transparent || s.need.includes(m))), cc = gl.getClearColor(new T.Color()), ca = gl.getClearAlpha(), ac = gl.autoClear; hid.forEach(m => m.visible = false);
  gl.autoClear = false; gl.setClearColor(0, 0); gl.setRenderTarget(s.a); gl.clear(); gl.render(L.scene, cam); hid.forEach(m => m.visible = true); gl.setRenderTarget(null); gl.autoClear = ac; gl.setClearColor(cc, ca);
}
