// 落地以后竖着能看多少度。横屏 55 度，左右约 97 度；竖屏照搬 55 度的话左右只剩 27 度，像从门缝里看，所以屏幕越窄越往上加，让左右尽量有 40 度，最多到竖着 75 度，再大就变形了。
const D = Math.PI / 360, LOW = Math.tan(55 * D), HIGH = Math.tan(75 * D), SIDE = Math.tan(40 * D);
export const FOV = 55, wide = a => Math.max(LOW, Math.min(HIGH, SIDE / a)), fovOf = a => Math.atan(wide(a)) / D; // a 是宽除以高；wide 是半张画面的正切，放大缩小按它算
// 进关卡的进度环、摇杆和按键的外形，跟着三套样子走：浅色和沙色是六边形，深色是圆
const night = document.documentElement.dataset.look === 'night';
export const RING = night ? 'M50 8A42 42 0 1 1 49.900 8Z' : 'M50 6 88 28V72L50 94 12 72V28Z', SHAPE = `<svg class="shape" viewBox="0 0 100 100" aria-hidden="true"><path d="${night ? 'M50 3A47 47 0 1 1 49.900 3Z' : 'M50 3 91 26.500V73.500L50 97 9 73.500V26.500Z'}"/></svg>`;
