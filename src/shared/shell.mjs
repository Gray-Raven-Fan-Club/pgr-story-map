// 每页共用：左栏、总菜单、换主题、剧情数据、读到哪里。
import { MORE } from './icons.mjs'; import { grab } from './net.mjs';
import { en, lang, away, TAGS, NAMES, tr, joined, joinDots, num, finds, pageUrl, setLang, wordsFor } from './lang.mjs';
export { en, lang, away, TAGS, tr, joined, joinDots, num, finds, pageUrl } from './lang.mjs';
const tr1 = x => tr(x); // 收到的字按现在的语言显示
export const el = (t, c, ...k) => { const n = document.createElement(t); if (c) n.className = c; n.append(...k.flat().filter(x => x != null && x !== false).map(tr1)); return n; };
export const $ = s => document.querySelector(s), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const look = document.documentElement.dataset.look;
// small：手机横着拿；tall：手机竖着拿。转动手机时会跟着变。
const upright = matchMedia('(max-width:600px) and (orientation:portrait)'); export let small = innerHeight < 560, tall = upright.matches; addEventListener('resize', () => { tall = upright.matches; small = !tall && innerHeight < 560; });
export const LOOKS = [['paper', '白图'], ['night', '夜图'], ['sand', '沙盘']];
export const get = async n => (await Promise.all([grab(`${BASE}data/${n}.json`), wordsFor(n)]))[0];
const icons = { ...await get('icons'), ...MORE };
export const pic = (src, c = '') => { if (!src) return ''; const i = el('img', c); i.src = src; i.alt = ''; i.loading = 'lazy'; i.onerror = () => i.remove(); return i; };
export const icon = n => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 256 256'); s.setAttribute('fill', 'currentColor'); s.setAttribute('aria-hidden', 'true'); s.innerHTML = icons[n]; return s; };
export const btn = (c, label, run, ...k) => { const b = el('button', c, ...k); b.type = 'button'; if (label) { b.title = tr(label); b.setAttribute('aria-label', b.title); } b.onclick = run; return b; };
export const link = (c, href, ...k) => { const a = el('a', c, ...k); a.href = pageUrl(href); return a; };
// 搜名字：完全一样的排最前，其次是名字开头对得上的，再次是名字里有的，最后才是别名。
export const rank = (p, v) => Math.min(...[p.name, tr(p.name)].map(s => { const n = s.toLowerCase(); return n === v ? 0 : n.startsWith(v) ? 1 : n.includes(v) ? 2 : 3; }));
// 剧情站里这一章的封面。没对上的章节返回空，页面上就不放链接；整张表没下来也一样。别的语言带上 lang=，那边就用同一种语言打开
const inReader = await get('read').catch(() => ({})); export const readUrl = n => READER && inReader[n?.id] ? `${READER}/book/${inReader[n.id]}?view=cover${away ? '&lang=' + lang : ''}` : null;
// 反过来，剧情站的编号是这里的哪一章
export const chapterOf = no => Object.keys(inReader).find(k => inReader[k] === no);
// 去剧情站要留着 opener：那边的“返回世界地图”关掉自己那一页，露出这一页。这一页要是已经关了，就按 map 里写的地址重新打开，所以点的那一刻才写上现在看到哪里
const toReader = a => { a.rel = 'opener'; return a; }, stamp = (a, u) => { const f = () => { a.href = u + '&map=' + encodeURIComponent(location.pathname.slice(BASE.length) + location.hash); }; for (const n of ['click', 'auxclick', 'contextmenu']) a.addEventListener(n, f, true); return a; };
// 去剧情站读这一章：书本图标，带离开本站的箭头。k 是链接上写什么，不给就只写“去读这一章的剧情”
export const read = (c, n, ...k) => { const u = readUrl(n); if (!u) return ''; const a = stamp(toReader(off(c, u, icon('book-open'), ...k.length ? k : [el('span', '', '去读这一章的剧情')], icon('arrow-square-out'))), u); a.title = tr`去读这一章的剧情：${n.name}（剧情站，新标签页打开）`; a.setAttribute('aria-label', a.title); return a; };
export const readHome = c => READER ? toReader(off(c, READER + (away ? '/?lang=' + lang : '/'), icon('book-open'), el('span', '', '去剧情站读剧情'), icon('arrow-square-out'))) : '';

// 现在用的是手指还是鼠标，跟着最近一次用的走，全站只问这里。有的手机浏览器自称是鼠标设备，光看 (pointer: coarse) 会认错。
// 既像能触屏又像有鼠标、还没动过的，两边都不算：touch 和 mouse 都是 false，只给鼠标用的提示先不出现
export const input = (() => { const KEY = 'pgr-map-input', run = new Set(); let kind = '', at = -1e9, keys = false; addEventListener('keydown', e => { keys = !/^(Shift|Control|Alt|Meta)/.test(e.key) || keys; }, true); addEventListener('pointerdown', () => { keys = false; }, true); try { kind = sessionStorage.getItem(KEY) || ''; } catch { /* 存不了就重新认 */ }
  kind ||= matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0 && !matchMedia('(any-pointer: fine)').matches ? 'touch' : navigator.maxTouchPoints > 0 ? '' : 'mouse';
  const to = k => { if (k === kind) return; kind = k; try { sessionStorage.setItem(KEY, k); } catch { /* 同上 */ } for (const f of run) f(); };
  const see = e => { if (e.pointerType === 'touch') { at = e.timeStamp; to('touch'); } /* 手指点过以后，浏览器会补发一次假的鼠标事件，一秒内的不算 */ else if ((e.type === 'wheel' || e.pointerType === 'mouse') && e.timeStamp - at > 1000) to('mouse'); };
  for (const n of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'wheel']) addEventListener(n, see, { capture: true, passive: true });
  return { get touch() { return kind === 'touch'; }, get mouse() { return kind === 'mouse'; }, /* 最近一下按的是键盘 */ get keys() { return keys; }, on(f) { run.add(f); } }; })();
// 手机上长按：画布、按钮、地名、卡片都不弹系统菜单；能选中的正文照常。电脑右键不管。
addEventListener('contextmenu', e => { if (e.pointerType !== 'mouse' && e.target instanceof Element && input.touch && !/INPUT|TEXTAREA/.test(e.target.tagName) && getComputedStyle(e.target).userSelect !== 'text') e.preventDefault(); });

let snack; export const say = text => { snack ||= document.body.appendChild(el('div', '')); snack.id = 'snack'; snack.setAttribute('role', 'status'); snack.textContent = tr(text); snack.hidden = false; clearTimeout(say.t); say.t = setTimeout(() => snack.hidden = true, 2600); };
export const copy = (url, text = '链接已复制') => navigator.clipboard?.writeText(url).then(() => say(text), () => say('没能复制'));
// 去别的网站的链接都走这里：新标签页打开，不告诉对方从哪里来。只有剧情站例外，见 toReader
export const off = (c, href, ...k) => { const a = link(c, href, ...k); a.target = '_blank'; a.rel = 'noreferrer'; return a; };
export const REPO = 'https://github.com/Gray-Raven-Fan-Club/pgr-story-map', LOTR = 'https://lotrproject.com/', STATION = 'https://pgr-story-931206.bolt.host/', AUTHOR = '1691914478', GROUP = '1141312257';
// 致谢和权利，说明面板和各页页脚共用一份
export const thanks = () => [el('p', '', '项目灵感：', off('', LOTR, 'LotrProject'), '。与它和它的作者无关，没有用它的图片和文字。'), el('p', '', '阅读顺序参考了', off('', STATION, '战双帕弥什剧情小站'), '（B 站 @冬凌寒冰雪）。几处年份参考了民间年表，卡片上写明了是哪几处。'), el('p', '', '《战双帕弥什》及相关内容的权利归原权利人所有。这里是玩家自制，与库洛游戏没有隶属或合作关系。')];

// 全屏。苹果手机的浏览器不支持网页全屏，那里 fullBtn 什么都不给。
// 全屏时请浏览器把 Esc 交给网页（只有 Edge、Chrome 一类支持），先后就由网页定：先松开鼠标，再回地图，再关卡片和面板，都没有了才退出全屏。不支持的浏览器按一下 Esc 会先退出全屏并松开鼠标。
const root = document.documentElement, ask = root.requestFullscreen || root.webkitRequestFullscreen, quit = document.exitFullscreen || document.webkitExitFullscreen;
export const full = { can: !!ask && !!(document.fullscreenEnabled || document.webkitFullscreenEnabled), get on() { return !!(document.fullscreenElement || document.webkitFullscreenElement); },
  // 真的进去了才算。有的浏览器请求了不报错也不进去，等一秒半还没有就当没成
  async enter() { try { await ask.call(root); for (let i = 0; i < 15 && !full.on; i++) await new Promise(f => setTimeout(f, 100)); if (full.on) navigator.keyboard?.lock?.(['Escape'])?.catch(() => {}); } catch { /* 没让 */ } return full.on; },
  async toggle() { if (full.on) await Promise.resolve(quit.call(document)).catch(() => {}); else if (!await full.enter()) full.fail ? full.fail() : say('这个浏览器没让全屏'); } };
export const fullBtn = c => { if (!full.can) return ''; const b = btn(c, '全屏', full.toggle), draw = () => { const t = tr(full.on ? '退出全屏' : '全屏'); b.title = t; b.setAttribute('aria-label', t); b.setAttribute('aria-pressed', full.on); b.replaceChildren(icon(full.on ? 'corners-in' : 'corners-out')); }; for (const n of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(n, () => { if (!full.on) navigator.keyboard?.unlock?.(); draw(); }); draw(); return b; };

// 操作表：一行一个键。没有关卡、不支持全屏时，那一行不写
export const keyList = rows => el('dl', 'keylist', ...rows.filter(k => (k.act !== 'full' || full.can) && (k.act !== 'enter' || GAME)).flatMap(k => [el('dt', '', ...(k.icons || []).map(icon), k.key), el('dd', '', k.text)]));

// 换主题要重搭地图，所以重新打开这一页；离开前由各页把位置记下。
export const leave = [];
export function setLook(v) { if (v === look) return; for (const f of leave) f(); try { localStorage.setItem('pgr-map-look', v); } catch { /* 只影响这一次 */ } const u = new URL(location); u.searchParams.delete('look'); u.searchParams.delete('still'); history.replaceState(null, '', u); location.reload(); }

// 换语言：每种语言有自己的网址，换过去还是这一页、这一处。名字用各自的文字写，看不懂现在这种的人才认得出来
export const switchLang = v => { if (v === lang) return; for (const f of leave) f(); setLang(v); }, raw = s => { const x = el('span'); x.textContent = s; return x; };
const tongueTitle = tr('语言') + (en ? '' : ' / Language');
// 手机上用系统自带的选单：首页右上角和菜单里
export const langPick = () => { const s = el('select'); s.setAttribute('aria-label', tongueTitle); for (const k in NAMES) { const o = el('option'); o.value = k; o.lang = TAGS[k]; o.textContent = NAMES[k]; s.append(o); } s.value = lang; s.onchange = () => switchLang(s.value); return s; };
export const langTop = c => { const b = el('label', c, icon('translate'), raw(NAMES[lang])); b.append(langPick()); return b; };
// 换过来以后回到原来滑到的地方。两种文字长短不一样，按滑了几成算
const settle = () => { let v = null; try { v = sessionStorage.getItem('pgr-map-scroll'); sessionStorage.removeItem('pgr-map-scroll'); } catch { /* 同上 */ } if (+v) requestAnimationFrame(() => requestAnimationFrame(() => { const h = document.documentElement; h.scrollTop = v * (h.scrollHeight - innerHeight); })); };

export async function story() {
  const raw = await get('story'); for (const n of raw.nodes) if (n.cover) n.cover = BASE + n.cover; for (const n in raw.faces) raw.faces[n] = BASE + raw.faces[n];
  const nodes = new Map(raw.nodes.map(n => [n.id, n])), eraOf = new Map(raw.eras.map(e => [e.id, e])), run = new Set();
  const events = raw.events.map((e, i) => ({ ...e, i, era: eraOf.get(e.era), now: e.now.map(id => nodes.get(id)), from: e.from.map(id => nodes.get(id)) }));
  let choice = 'all', upto = Infinity, picked = false; const set = v => { choice = v; upto = v === 'all' ? Infinity : v === 'none' ? -1 : nodes.get(v)?.order ?? -1; }; try { const v = localStorage.getItem('pgr-samples-read'); picked = !!v; set(v || 'all'); } catch { /* 同上 */ }
  // 剧透规则和年表一致：读过相关的一章才显示标题，全读过才显示经过。
  const done = n => upto === Infinity || n?.order != null && n.order <= upto, src = e => [...e.now, ...e.from], told = e => src(e).some(done), whole = e => src(e).every(done);
  const names = Object.keys(raw.faces).filter(n => n.length > 1 && n !== '修女'), named = new Map(events.map(e => [e, names.filter(n => e.text.includes(n) && !names.some(m => m !== n && m.includes(n) && e.text.includes(m)))]));
  const cast = e => [...new Set([...e.now.filter(done).flatMap(n => n.cast), ...whole(e) ? [...e.who, ...named.get(e)] : []])];
  return { eras: raw.eras, events, nodes, faces: raw.faces, main: raw.nodes.filter(n => n.main && n.order != null).sort((a, b) => a.order - b.order), all: raw.nodes, done, told, whole, cast, src,
    get choice() { return choice; }, /* 自己选过没有 */ get picked() { return picked; }, read(v) { picked = true; set(v); try { localStorage.setItem('pgr-samples-read', v); } catch { /* 同上 */ } for (const f of run) f(); }, onRead(f) { run.add(f); },
    text: e => whole(e) ? e.text : told(e) ? '还有章节没读完，经过先收起。' : '还没读到。',
    chapter: e => e.now.filter(done).find(n => n.main) || e.now.find(done) || e.from.find(done) || null,
    people() { const c = new Map(); for (const e of events) if (told(e)) for (const n of cast(e)) c.set(n, (c.get(n) || 0) + 1); return [...c].sort((a, b) => b[1] - a[1]).map(([name, n]) => ({ name, n, face: raw.faces[name] })); } };
}
export function face(name, src, c = '') { const b = el('span', 'face ' + c); if (src) { const i = el('img'); i.src = src; i.alt = ''; i.loading = 'lazy'; i.onerror = () => { i.remove(); b.textContent = tr(name)[0]; }; b.append(i); } else b.textContent = tr(name)[0]; return b; }

// 选读到哪里的框：菜单里、首页第一屏、第一次打开地图时的说明里都用。从没选过的人，菜单以外的框写明“还没选”，免得以为已经收起了
export function upto(data, id) { const s = el('select'), add = (to, v, t) => { const o = el('option', '', t); o.value = v; to.append(o); return o; }; if (id) s.id = id; s.setAttribute('aria-label', tr('读到哪里')); const none = id || data.picked ? null : add(s, '', '还没选，现在全都显示');
  add(s, 'all', '全部读完了'); add(s, 'none', '还没开始读'); for (const c of [1, 2]) { const g = el('optgroup'); g.label = tr(c === 1 ? '一周目' : '二周目'); for (const n of data.main) if (n.cycle === c) add(g, n.id, n.name); s.append(g); } const sync = () => { if (data.picked) none?.remove(); s.value = none?.parentNode ? '' : data.choice; }; sync(); data.onRead(sync);
  s.onchange = () => { if (!s.value) return; data.read(s.value); say(data.choice === 'all' ? '好，全部显示' : '后面的内容已按读到的地方收起'); }; return s; }
export const PAGES = [['home', '首页', 'house', BASE], ['map', '地图', 'map-trifold', BASE + 'map/'], ['time', '年表', 'clock-counter-clockwise', BASE + 'time/'], ['follow', '跟着读', 'book-open', BASE + 'map/#follow'], ['kin', '关系', 'tree-structure', BASE + 'kin/'], ['people', '人物', 'users-three', BASE + 'people/'], ['stat', '统计', 'chart-bar', BASE + 'stat/'], ['words', '台词', 'quotes', BASE + 'words/'], ['six', '几步之内', 'share-network', BASE + 'six/'], ['table', '元素表', 'hexagon', BASE + 'table/'], ['today', '今天', 'calendar-dots', BASE + 'today/']];
export const READY = new Set(PAGES.map(p => p[0]));
export function shell(page, { tools = [], data = null } = {}) {
  const rail = $('#rail') || document.body.appendChild(el('nav')); rail.id = 'rail'; rail.classList.toggle('has-tools', !!tools.length); rail.setAttribute('aria-label', tr('主导航'));
  const go = id => { const p = PAGES.find(p => p[0] === id), a = link('item page' + (id === page ? ' now' : ''), p[3], icon(p[2]), el('span', '', p[1])); if (id === page) a.setAttribute('aria-current', 'page'); return a; };
  const home = link('logo', BASE); home.title = tr('首页'); home.setAttribute('aria-label', home.title);
  // 左栏上点开的小窗：菜单、主题、语言。开一个就收起另一个，点别处、按 Esc 都收起
  const pops = [], pop = (id, c, sign, name) => { const box = el('div', 'menu sheet'), open = btn('item' + c, '', () => p.toggle(), icon(sign), el('span', '', name)), p = { box, open, toggle(v = box.hidden) { if (v) for (const q of pops) if (q !== p) q.toggle(false); box.hidden = !v; open.setAttribute('aria-expanded', v); open.classList.toggle('on', v); } }; box.id = id; box.hidden = true; open.setAttribute('aria-expanded', 'false'); open.setAttribute('aria-controls', id); pops.push(p); return p; };
  const { box: menu, open, toggle } = pop('menu', '', 'list', '菜单'), themes = pop('themes', ' skin', 'palette', '主题'), tongues = pop('tongues', ' tongue', 'translate', '语言');
  const choose = () => LOOKS.map(([v, n]) => { const s = el('i', 'swatch'), b = btn('', '', () => setLook(v), s, el('span', '', n)); s.dataset.look = v; b.setAttribute('aria-pressed', v === look); return b; });
  rail.replaceChildren(home, ...['map', 'time', 'kin', 'stat'].filter(p => READY.has(p)).map(go), tools.length ? el('hr') : '', ...tools.map(t => { const b = btn('item', '', t.run, icon(t.icon), el('span', '', t.name)); b.dataset.n = t.id; b.setAttribute('aria-pressed', 'false'); return b; }), el('div', 'gap'), open, themes.open);
  // 换语言单独占左栏最下面一格
  rail.append(tongues.open); tongues.open.title = tongueTitle; tongues.box.append(...Object.keys(NAMES).map(k => { const b = btn('', '', () => switchLang(k), raw(NAMES[k])); b.lang = TAGS[k]; b.setAttribute('aria-pressed', k === lang); return b; }));
  menu.append(el('nav', 'pages', PAGES.filter(p => READY.has(p[0])).map(p => { const a = link(p[0] === page ? 'now' : '', p[3], icon(p[2]), el('span', '', p[1])); a.addEventListener('click', () => toggle(false)); return a; })));
  if (data) menu.append(el('label', 'row', el('span', '', '读到哪里'), upto(data, 'upto')));
  // 手机上左栏、底栏放不下“主题”，写在菜单里；看得见那个按钮时这一行不出现
  const row = menu.appendChild(el('div', 'row', el('span', '', '主题'), el('div', 'seg', choose()))); open.addEventListener('click', () => row.hidden = !!themes.open.offsetWidth); themes.box.append(...choose());
  menu.append(el('label', 'row', el('span', '', '语言'), langPick()));
  document.body.append(menu, themes.box, tongues.box); settle(); if (CHAT) import('./chat.mjs').then(m => m.chat(page)); // 右下角的聊天框，没接聊天室的不出现
  addEventListener('pointerdown', e => { for (const p of pops) if (!p.box.hidden && !p.box.contains(e.target) && !p.open.contains(e.target)) p.toggle(false); }, true);
  addEventListener('keydown', e => { const p = e.key === 'Escape' && pops.find(p => !p.box.hidden); if (p) { p.toggle(false); p.open.focus(); e.stopImmediatePropagation(); } }, true);
  return { rail, toggle };
}

