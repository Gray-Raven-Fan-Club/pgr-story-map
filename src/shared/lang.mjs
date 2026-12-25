// 语言。中文是原文，英文版在 en/ 下面，用同一份脚本和数据。
// 代码和数据里照样写中文：显示的那一刻拿原文去词表里找译文，找不到就显示中文。比名字、搜索、网址用的都还是中文原文，不受影响。
// 词表是 data/en/：names 是人名地名（由 docs/英文译名.md 生成），ui 是界面，其余和同名的数据文件一一对应。怎么补见 docs/英文版.md。
// el、btn、link、say 会自己翻译收到的字；中间夹着变量的写成 tr`跟着${名字}走`，直接写进 textContent、title、画布的用 tr('…')。
export const en = document.documentElement.lang === 'en', HAN = /[\u3400-\u9fff]/;
const words = new Map(), WITH = ['earth', 'other', 'boards', 'days', 'people', 'route', 'story', 'words'], MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const missed = new Set(); window.missed = missed; // 没找到译文的，给检查脚本看
const load = async n => { const r = await fetch(`${BASE}data/en/${n}.json`).catch(() => null); if (r?.ok) for (const [k, v] of Object.entries(await r.json())) if (v) words.set(k, v); };
export const wordsFor = n => en && WITH.includes(n) ? load(n) : null; if (en) await Promise.all(['names', 'ui'].map(load));
const one = s => { const v = words.get(s); if (v === undefined && HAN.test(s)) missed.add(s); return v ?? s; };
// 译文里的 {0} 是第几个变量；{0:month} 换成月份名；{0|step|steps} 是数字加单复数
export const tr = (s, ...a) => { if (!Array.isArray(s)) return en && typeof s === 'string' ? one(s) : s; const key = s.reduce((k, x, i) => k + (i ? `{${i - 1}}` : '') + x, '');
  return (en ? one(key) : key).replace(/\{(\d)(?::(month)|\|([^|}]*)\|([^}]*))?\}/g, (_, i, month, single, many) => month ? MONTHS[a[i] - 1] : many ? `${a[i]} ${+a[i] === 1 ? single : many}` : en ? one(String(a[i])) : a[i]); };
export const joined = a => a.map(x => tr(x)).join(en ? ', ' : '、'), joinDots = a => a.filter(Boolean).map(x => tr(x)).join(en ? ' · ' : '　');
export const num = n => n.toLocaleString(en ? 'en-US' : 'zh-CN');
// 搜索：中文、英文写哪个都能找到。v 要先转成小写
export const finds = (s, v) => !!s && (s.toLowerCase().includes(v) || en && tr(s).toLowerCase().includes(v));
// 站内网页的地址换成现在这种语言的；数据、图片和别的网站不动
const PAGE = /^(en\/|data\/|lm\/|looks\/|faces\/|covers\/|ai\/|geo\/|level\/)/;
export const pageUrl = u => en && typeof u === 'string' && u.startsWith(BASE) && !PAGE.test(u.slice(BASE.length)) ? BASE + 'en/' + u.slice(BASE.length) : u;
// 换语言：同一页、同一处。选过的记住，下次打开另一种语言的网址会自动换过来（见 look.js）
export const KEY = 'pgr-map-lang';
export const setLang = v => { const p = location.pathname.slice(BASE.length).replace(/^en\//, ''); try { localStorage.setItem(KEY, v); const h = document.documentElement; sessionStorage.setItem('pgr-map-scroll', h.scrollTop / Math.max(1, h.scrollHeight - innerHeight)); } catch { /* 存不了也照样换 */ } location.replace(BASE + (v === 'en' ? 'en/' : '') + p + location.search + location.hash); };
