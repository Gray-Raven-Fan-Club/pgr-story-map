// 游戏原版着色器。文本在打包时已经转成浏览器能编译的（tools/glsl.mjs），这里只补引擎运行时才给的参数。
// 整个计算在 Unity 的左手系里做（x 取反），所以镜头矩阵也按左手系给。
import * as T from 'three';
const four = () => Array.from({ length: 4 }, () => new T.Vector4(0, 0, 0, 0)), flip = new T.Matrix4().makeScale(-1, 1, 1), cols = (m, o) => o.forEach((v, i) => v.fromArray(m.elements, i * 4)), val = value => ({ value });
export const game = (L, m, { lit, uv1, color, ps, sky }) => { const s = L.sh[m.sh[lit ? 1 : 0]]; return s ? { vertexShader: s[0], fragmentShader: s[1], defines: { ...(lit || uv1) && { U1: 1 }, ...color && { COL: 1 }, ...ps && { PS: 1 }, ...sky && { SKY: 1 } } } : null; };
export class Engine {
  constructor() { this.vp = four(); this.v = four(); this.p = four(); this.ivp = four(); this.eye = new T.Vector3(); this.proj = new T.Vector4(1, .1, 6000, 1 / 6000); this.screen = new T.Vector4(1, 1, 2, 2); this.V = new T.Matrix4(); this.M = new T.Matrix4();
    this.uniforms = { _WorldSpaceCameraPos: val(this.eye), hlslcc_mtx4x4unity_MatrixVP: val(this.vp), hlslcc_mtx4x4unity_MatrixV: val(this.v), hlslcc_mtx4x4glstate_matrix_projection: val(this.p), hlslcc_mtx4x4unity_MatrixInvVP: val(this.ivp), unity_LightmapST: val(new T.Vector4(1, 1, 0, 0)), unity_WorldTransformParams: val(new T.Vector4(1, 1, 1, 1)), _ProjectionParams: val(this.proj), _ScreenParams: val(this.screen) }; }
  camera(cam, w, h) { this.V.multiplyMatrices(cam.matrixWorldInverse, flip); this.M.multiplyMatrices(cam.projectionMatrix, this.V); cols(this.V, this.v); cols(this.M, this.vp); cols(cam.projectionMatrix, this.p); cols(this.M.invert(), this.ivp); this.eye.setFromMatrixPosition(cam.matrixWorld); this.eye.x *= -1; this.proj.set(1, cam.near, cam.far, 1 / cam.far); this.screen.set(w, h, 1 + 1 / w, 1 + 1 / h); }
}
