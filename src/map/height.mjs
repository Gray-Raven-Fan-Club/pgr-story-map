// 高度图的压缩格式。每个点是 16 位半精度浮点；先换成大小有序的整数，再只存“和左、上、左上三个邻居推出来的值”差多少，
// 低位和高位分开放，最后整个 gzip。解出来和原来逐位相同，体积约为直接 gzip 的一半。
const order = v => v & 0x8000 ? 0x7fff - (v & 0x7fff) : v | 0x8000, back = v => v & 0x8000 ? v & 0x7fff : 0x8000 | (0x7fff - v);

export function unpackHeight(bytes, w, h) {
  const n = w * h, out = new Uint16Array(n); if (bytes.length !== n * 2) throw new Error('高度图大小不对');
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    const z = bytes[i] | bytes[n + i] << 8, d = z >> 1 ^ -(z & 1);
    out[i] = d + (x ? out[i - 1] : 0) + (y ? out[i - w] : 0) - (x && y ? out[i - w - 1] : 0);
  }
  for (let i = 0; i < n; i++) out[i] = back(out[i]);
  return out;
}

export function packHeight(raw, w, h) {
  const n = w * h, a = Uint16Array.from(raw, order), out = new Uint8Array(n * 2);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    const d = (a[i] - (x ? a[i - 1] : 0) - (y ? a[i - w] : 0) + (x && y ? a[i - w - 1] : 0)) << 16 >> 16, z = (d << 1 ^ d >> 31) & 0xffff;
    out[i] = z & 255; out[n + i] = z >> 8;
  }
  return out;
}
