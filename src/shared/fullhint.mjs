// 手机上怎么全屏：上方一条细提示，几秒后收成小按钮，点开是步骤。电脑、已经全屏、从主屏幕图标打开的，都不出现。
//
// 怎么用（样式在 fullhint.css，第一次用到时自己加载，不用在网页里引）：
//   import { fullHint } from '../shared/fullhint.mjs';
//   const hint = fullHint({ host, at: 'level', button });
//   hint.show();     出现那一条。按过关闭的不再出现；已经收起过的直接是小按钮
//   hint.tuck();     马上收起，例如打开操作说明时。步骤开着也一起收
//   hint.open();     打开步骤；能一键全屏的就直接全屏
//   hint.destroy();  拆掉，例如离开关卡时。可以重复调用
// 参数：
//   host    挂在哪个元素里，默认 body。整层只有这一条、小按钮和步骤接手指，其余地方碰得到后面
//   at      'map'（默认）在标题和分图下面；'level' 给关卡：横屏顶上中间，竖屏离顶 70px 加安全区，收起后什么都不留，这一次打开浏览器里只出现一次
//   button  页面上已有的全屏按钮。给了就只说“点右上角”并把它圈出来，不再放一个；没有这个按钮（空字符串）也能直接传进来
//   wait    几毫秒后自己收起，默认 8000
// 不需要提示的设备上照样返回这几个方法，只是什么都不做，调用的地方不用判断。
import { el, btn, icon, say, full, tr } from './shell.mjs';

const ua = navigator.userAgent, touch = navigator.maxTouchPoints || 0;
const ios = /iPhone|iPod|iPad/.test(ua) || /Macintosh/.test(ua) && touch > 1; // iPad 自称 Mac，真的 Mac 没有触屏
const phone = ios || /Android|HarmonyOS|Mobile/i.test(ua);
const inside = /MicroMessenger|\bQQ\/|Weibo|DingTalk|Alipay|aweme|Bytedance|BiliApp|FBA[NV]|Instagram|; wv\)/i.test(ua) || ios && !/Safari\/|CriOS|FxiOS|EdgiOS|MQQBrowser|UCBrowser|Quark/.test(ua); // 开在微信这类应用里
const app = () => navigator.standalone === true || ['standalone', 'fullscreen', 'minimal-ui'].some(m => matchMedia(`(display-mode: ${m})`).matches) && !full.on;
// how：null 不用提示；tap 点一下就能全屏；steps 只能照步骤来。先看能不能，再看是什么系统
export const how = !phone || app() ? null : full.can ? 'tap' : 'steps';
const steps = () => inside ? ['menu', 'browser', 'full'] : !ios ? ['menu', 'install', 'home'] : /CriOS/.test(ua) ? ['chrome', 'add', 'home'] : /FxiOS|EdgiOS|OPT\/|MQQBrowser|UCBrowser|Quark/.test(ua) ? ['other', 'add', 'home'] : ['share', 'add', 'home'];

// 图示自己画的，粗细和站里别的图标一样
const line = d => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="16" stroke-linecap="round" stroke-linejoin="round"/>`, PIC = {
  share: line('M88 104H56v112h144V104h-32M128 152V32M88 72l40-40 40 40'), dots: '<circle cx="60" cy="128" r="14"/><circle cx="128" cy="128" r="14"/><circle cx="196" cy="128" r="14"/>',
  add: line('M48 48h160v160H48zM128 88v80M88 128h80'), out: line('M112 48H48v160h160v-64M152 48h56v56M208 48l-88 88'), home: line('M48 48h64v64H48zM144 48h64v64h-64zM48 144h64v64H48z') + '<path d="M136 136h80v80h-80z"/>' };
const draw = n => { const s = icon('x'); s.innerHTML = PIC[n]; return s; };
const STEP = {
  share: () => ['share', '点“共享”。没看到的话，先点地址栏旁边的“页面菜单”'], chrome: () => ['share', '点地址栏里的“共享”'], other: () => ['share', '在浏览器菜单里点“共享”。没有的话，用 Safari 打开这一页'],
  add: () => ['add', '往下找，点“添加到主屏幕”。有“作为网页 App 打开”就打开它'], install: () => ['add', '点“添加到主屏幕”，有的写“安装应用”'], home: () => ['home', '点“添加”，以后从桌面图标进来'],
  menu: () => ['dots', inside ? '点右上角的菜单' : '点浏览器的菜单'], browser: () => ['out', '选“在浏览器打开”一类的选项'], full: () => ['home', '打开后，照上方的提示全屏'] };

const KEY = 'pgr-map-full', has = (s, k) => { try { return !!s.getItem(k); } catch { return false; } }, put = (s, k) => { try { s.setItem(k, '1'); } catch { /* 存不了就下次再提示 */ } };
let css; const styled = () => css ||= new Promise(done => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = BASE + 'shared/fullhint.css'; l.onload = l.onerror = done; document.head.append(l); });
const live = [], idle = { show() {}, tuck() {}, open() {}, destroy() {} };
// 请求了全屏却没进去：不能点了没反应，改成给步骤
if (how) full.fail = () => (live.find(h => h.level === document.body.classList.contains('dive')) || live[0])?.open(true); // 在关卡里就用关卡那一条

export function fullHint({ host = document.body, at = 'map', button = null, wait = 8000 } = {}) {
  if (!how) return idle;
  const level = at === 'level', SEEN = `${KEY}-${at}`, box = el('div', `fh fh-${at}`), point = how === 'tap' && button; let mode = 'off', timer = 0, from = null;
  const enter = () => { if (how === 'tap') full.toggle(); else set('steps'); };
  const bar = el('div', 'fh-bar', icon('corners-out'), el('span', '', point ? '点右上角这个图标，全屏看' : how === 'tap' ? '全屏看，画面更大' : inside ? '想全屏看，换浏览器打开' : '想全屏看，放到主屏幕'),
    point ? '' : btn('fh-go', '', enter, how === 'tap' ? '全屏' : '怎么做'), btn('fh-x', '不再提示', () => { put(localStorage, KEY); set('off'); say('收起了，想全屏时到菜单里点“全屏”'); }, icon('x')));
  const mini = btn('fh-mini', '全屏', enter, icon('corners-out')); if (how === 'tap') box.classList.add('fh-tap');
  const list = el('ol', '', steps().map(s => { const [p, t] = STEP[s](); return el('li', '', draw(p), el('span', '', t)); })), card = el('section', 'fh-steps sheet', el('h2', '', '怎么全屏'), btn('x', '关闭', () => set(from), icon('x')), list, !inside && ios ? el('p', '', '从图标进来，要重新选一次读到哪里。') : '');
  card.setAttribute('role', 'dialog'); card.setAttribute('aria-label', tr('怎么全屏')); bar.setAttribute('role', 'status'); box.append(bar, mini, card);
  function set(m) { clearTimeout(timer); if (m === 'steps' && mode !== 'steps') from = mode === 'bar' ? 'mini' : mode; mode = m; const out = full.on; bar.hidden = out || m !== 'bar'; mini.hidden = out || m !== 'mini' || level; card.hidden = m !== 'steps'; if (point) button.classList.toggle('fh-point', !bar.hidden);
    if (m === 'bar') { put(sessionStorage, SEEN); timer = setTimeout(() => set('mini'), wait); } }
  const change = () => { if (full.on) from = 'mini'; set(full.on || mode !== 'steps' ? mode === 'off' ? 'off' : 'mini' : mode); }, away = e => { if (mode === 'steps' && !card.contains(e.target)) set(from); }, esc = e => { if (e.key === 'Escape' && mode === 'steps') { set(from); e.stopImmediatePropagation(); } };
  for (const n of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(n, change); addEventListener('pointerdown', away, true); addEventListener('keydown', esc, true);
  set('off'); let gone = false; styled().then(() => { if (!gone) host.append(box); });
  const self = { level, show() { if (mode === 'off' && !has(localStorage, KEY)) set(has(sessionStorage, SEEN) ? 'mini' : 'bar'); }, tuck() { if (mode === 'steps') set(from); if (mode === 'bar') set('mini'); }, open(failed) { if (failed || how === 'steps') set('steps'); else full.toggle(); },
    destroy() { if (gone) return; gone = true; set('off'); box.remove(); live.splice(live.indexOf(self), 1); for (const n of ['fullscreenchange', 'webkitfullscreenchange']) document.removeEventListener(n, change); removeEventListener('pointerdown', away, true); removeEventListener('keydown', esc, true); } };
  live.push(self); return self;
}

// 菜单里的一行：提示关掉以后，从这里还能全屏。不需要的设备返回空字符串
export const fullRow = (hint, close) => { if (!how) return ''; const b = btn('', '', () => { close(); hint.open(); }), name = () => { b.textContent = tr(how === 'steps' ? '怎么做' : full.on ? '退出全屏' : '进入全屏'); }; b.setAttribute('aria-pressed', 'false'); name(); for (const n of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(n, name); return el('div', 'row', el('span', '', '全屏'), el('div', 'seg', b)); };
