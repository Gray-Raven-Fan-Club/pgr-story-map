// 语言。中文是原文，英文、日文、韩文、繁体中文在 en/、ja/、ko/、tw/ 下面，用同一份脚本和数据。
// 代码和数据里照样写中文：显示的那一刻拿原文去词表里找译文，找不到就显示中文。比名字、搜索、网址用的都还是中文原文，不受影响。
// 词表是 data/<语言>/：names 是人名地名（由 docs/ 里那种语言的译名表生成），ui 是界面，其余和同名的数据文件一一对应。怎么补见 docs/多语言.md。
// lang 是现在的语言，away 是“不是中文原文”，en 只管英文自己的写法。
// el、btn、link、say 会自己翻译收到的字；中间夹着变量的写成 tr`跟着${名字}走`，直接写进 textContent、title、画布的用 tr('…')。
import { grab } from './net.mjs';
// 加一种语言：这里加一行，look.js 和 scripts/english.mjs 里各加一处
export const TAGS = { zh: 'zh-CN', tw: 'zh-TW', ja: 'ja', ko: 'ko', en: 'en' }, NAMES = { zh: '简体中文', tw: '繁體中文', ja: '日本語', ko: '한국어', en: 'English' };
export const lang = Object.keys(TAGS).find(k => TAGS[k] === document.documentElement.lang) || 'zh', en = lang === 'en', away = lang !== 'zh', DIR = away ? lang + '/' : '', HAN = /[\u3400-\u9fff]/;
const words = new Map(), WITH = ['earth', 'other', 'boards', 'days', 'people', 'route', 'stops', 'story', 'words'], MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const missed = new Set(); window.missed = missed; // 没找到译文的，给检查脚本看
const load = async n => { for (const [k, v] of Object.entries(await grab(`${BASE}data/${lang}/${n}.json`).catch(() => ({})))) if (v) words.set(k, v); };
export const wordsFor = n => away && WITH.includes(n) ? load(n) : null; if (away) await Promise.all(['names', 'ui'].map(load));
const one = s => { const v = words.get(s); if (v === undefined && HAN.test(s)) missed.add(s); return v ?? s; };
// 译文里的 {0} 是第几个变量；{0:month} 换成月份名；{0|step|steps} 是数字加单复数
export const tr = (s, ...a) => { if (!Array.isArray(s)) return away && typeof s === 'string' ? one(s) : s; const key = s.reduce((k, x, i) => k + (i ? `{${i - 1}}` : '') + x, '');
  return (away ? one(key) : key).replace(/\{(\d)(?::(month)|\|([^|}]*)\|([^}]*))?\}/g, (_, i, month, single, many) => month ? MONTHS[a[i] - 1] : many ? `${a[i]} ${+a[i] === 1 ? single : many}` : away ? one(String(a[i])) : a[i]); };
export const joined = a => a.map(x => tr(x)).join(en || lang === 'ko' ? ', ' : '、'), joinDots = a => a.filter(Boolean).map(x => tr(x)).join(en || lang === 'ko' ? ' · ' : '　');
export const num = n => n.toLocaleString(TAGS[lang]);
// 搜索：中文原文、译文写哪个都能找到。v 要先转成小写
export const finds = (s, v) => !!s && (s.toLowerCase().includes(v) || away && tr(s).toLowerCase().includes(v));
// 站内网页的地址换成现在这种语言的；数据、图片和别的网站不动
const PAGE = /^((en|ja|ko|tw)\/|data\/|lm\/|looks\/|faces\/|covers\/|ai\/|geo\/|level\/)/;
export const pageUrl = u => away && typeof u === 'string' && u.startsWith(BASE) && !PAGE.test(u.slice(BASE.length)) ? BASE + DIR + u.slice(BASE.length) : u;
// 换语言：同一页、同一处。选过的记住，没选过的按浏览器的语言（见 look.js）
const KEY = 'pgr-map-lang';
export const setLang = v => { const p = location.pathname.slice(BASE.length).replace(/^(en|ja|ko|tw)\//, ''); try { localStorage.setItem(KEY, v); const h = document.documentElement; sessionStorage.setItem('pgr-map-scroll', h.scrollTop / Math.max(1, h.scrollHeight - innerHeight)); } catch { /* 存不了也照样换 */ } location.replace(BASE + (v === 'zh' ? '' : v + '/') + p + location.search + location.hash); };
