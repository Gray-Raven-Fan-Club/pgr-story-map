// SHA-256 的头 32 位。浏览器自带的只在 https 下能用，局域网预览是 http，所以自己算；投第一票前拿它做一道小题。只收短的 ASCII
const K = [], H0 = []; for (let n = 2; K.length < 64; n++) { let p = true; for (let i = 2; i * i <= n; i++) if (n % i === 0) { p = false; break; } if (!p) continue; const f = x => (x - Math.floor(x)) * 2 ** 32 | 0; if (H0.length < 8) H0.push(f(Math.sqrt(n))); K.push(f(Math.cbrt(n))); }
const W = new Int32Array(64), rot = (x, n) => x >>> n | x << 32 - n;
export function head(s) { const H = [...H0], len = s.length, blocks = (len + 9 + 63) >> 6; for (let b = 0; b < blocks; b++) { for (let i = 0; i < 16; i++) { let w = 0; for (let j = 0; j < 4; j++) { const at = b * 64 + i * 4 + j; w = w << 8 | (at < len ? s.charCodeAt(at) : at === len ? 128 : 0); } W[i] = w; } if (b === blocks - 1) W[15] = len * 8;
  for (let i = 16; i < 64; i++) { const a = W[i - 15], c = W[i - 2]; W[i] = W[i - 16] + (rot(a, 7) ^ rot(a, 18) ^ a >>> 3) + W[i - 7] + (rot(c, 17) ^ rot(c, 19) ^ c >>> 10) | 0; }
  let [a, d, c, e, f, g, h, k] = H; for (let i = 0; i < 64; i++) { const t = k + (rot(f, 6) ^ rot(f, 11) ^ rot(f, 25)) + (f & g ^ ~f & h) + K[i] + W[i] | 0, u = (rot(a, 2) ^ rot(a, 13) ^ rot(a, 22)) + (a & d ^ a & c ^ d & c) | 0; k = h; h = g; g = f; f = e + t | 0; e = c; c = d; d = a; a = t + u | 0; }
  [a, d, c, e, f, g, h, k].forEach((v, i) => { H[i] = H[i] + v | 0; }); } return H[0] >>> 0; }
