// 操作说明只写在这里：关卡里真正认哪些键、“操作说明”面板、地图的“说明”面板都从这一份来。docs/关卡.md 里那张表由 scripts/check.mjs 核对。
// codes：这一行管哪些键；act：按下去做什么。改键位只改这里。
export const WALK = { KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };
export const LEVEL = {
  pc: [
    { key: '点画面、L', text: '锁定鼠标，看四周', act: 'lock', codes: ['KeyL'] }, { key: '按住拖动', text: '不锁定也能看四周' },
    { key: 'WASD、方向键', text: '走', act: 'walk', codes: Object.keys(WALK) }, { key: 'Shift', text: '跑', act: 'run', codes: ['ShiftLeft', 'ShiftRight'] },
    { key: '空格', text: '跳', act: 'jump', codes: ['Space'] }, { key: '连按两下空格', text: '飞，再连按两下落下' }, { key: '飞的时候', text: 'WASD 平着飞，按住空格上升' },
    { key: 'E', text: '上升', act: 'rise', codes: ['KeyE'] }, { key: 'Q', text: '下降', act: 'sink', codes: ['KeyQ'] },
    { key: '滚轮', text: '放大、缩小' }, { key: '按住 C', text: '放大，松开还原', act: 'zoom', codes: ['KeyC'] },
    { key: 'R', text: '走近剧情点时，去读那一章', act: 'read', codes: ['KeyR'] }, { key: 'P', text: '拍照，回车是快门', act: 'photo', codes: ['KeyP'] },
    { key: 'F', text: '全屏', act: 'full', codes: ['KeyF'] }, { key: 'H', text: '打开、关掉操作说明', act: 'help', codes: ['KeyH'] }, { key: 'Esc', text: '松开鼠标，再按一次回地图', act: 'esc', codes: ['Escape'] }],
  touch: [
    { key: '左下摇杆', text: '走，推到头是跑；飞的时候平着飞' }, { key: '别处拖', text: '看四周' }, { key: '两指张合', text: '放大、缩小' }, { key: '跳', text: '连点两下也能飞', icons: ['arrow-fat-line-up'] }, { key: '飞', text: '飞起来，停在空中', icons: ['bird'] }, { key: '升、降', text: '飞的时候按住，降到地面就站住', icons: ['caret-double-up', 'caret-double-down'] }, { key: '落下', text: '不飞了，掉到地面', icons: ['arrow-line-down'] }, { key: '右上角相机', text: '拍照', icons: ['camera'] }, { key: '右上角“操作”', text: '打开、关掉操作说明' }, { key: '左上角', text: '回地图' }] };
export const MAP = {
  pc: [{ key: '拖动', text: '移动' }, { key: '滚轮', text: '放大、缩小' }, { key: '右键拖、Shift 拖', text: '转动和倾斜' }, { key: '点地名或模型', text: '看介绍' }, { key: '对着地标一直滚', text: '走进关卡', act: 'enter' }, { key: '/', text: '搜索' }, { key: 'N', text: '朝北' }, { key: 'H', text: '看全图' }, { key: 'F', text: '全屏', act: 'full' }, { key: 'Esc', text: '关掉卡片和面板' }],
  touch: [{ key: '一指拖', text: '移动' }, { key: '两指张合', text: '放大、缩小' }, { key: '两指转', text: '转方向' }, { key: '两指上下', text: '倾斜' }, { key: '点地名或模型', text: '看介绍' }, { key: '对着地标一直张开', text: '走进关卡', act: 'enter' }] };
export const ACT = new Map([...LEVEL.pc.flatMap(k => (k.codes || []).map(c => [c, k.act])), ['Enter', 'snap'], ['NumpadEnter', 'snap']]);
