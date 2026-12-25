(()=>{const ok=['night','sand','paper'],q=new URLSearchParams(location.search).get('look');let v=ok.includes(q)?q:null;try{if(v)localStorage.setItem('pgr-map-look',v);else v=localStorage.getItem('pgr-map-look')}catch{}document.documentElement.dataset.look=ok.includes(v)?v:'paper'
// 语言：自己选过的照选的来；没选过的看浏览器。浏览器里一种中文都没有，中文网址换成英文；浏览器首选中文，英文网址换成中文；两种都读的，打开什么就是什么。
// 中文在 /，英文在 /en/，后面都一样。搜索引擎不换，不然收录不到中文页；存不了选择的浏览器也不换，不然选了又会被换回去
const s=document.currentScript?.src||'',b=s&&new URL(s).pathname.replace(/shared\/look\.js$/,''),e=document.documentElement.lang==='en',zh=l=>/^zh/i.test(l);let to=e;try{const w=localStorage.getItem('pgr-map-lang'),l=navigator.languages?.length?navigator.languages:[navigator.language||''];if(w==='en'||w==='zh')to=w==='en';else if(!/bot|crawl|spider|slurp/i.test(navigator.userAgent))to=e?!zh(l[0]):!l.some(zh)}catch{}
if(b&&to!==e)location.replace(b+(e?'':'en/')+location.pathname.slice(b.length+(e?3:0))+location.search+location.hash)})()
