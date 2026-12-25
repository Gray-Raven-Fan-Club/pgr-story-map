(()=>{const ok=['night','sand','paper'],q=new URLSearchParams(location.search).get('look');let v=ok.includes(q)?q:null;try{if(v)localStorage.setItem('pgr-map-look',v);else v=localStorage.getItem('pgr-map-look')}catch{}document.documentElement.dataset.look=ok.includes(v)?v:'paper'
// 选过语言的人打开另一种语言的网址，换成选过的那种：中文在 /，英文在 /en/，后面都一样
const s=document.currentScript?.src||'',b=s&&new URL(s).pathname.replace(/shared\/look\.js$/,''),e=document.documentElement.lang==='en';let w=null;try{w=localStorage.getItem('pgr-map-lang')}catch{}
if(b&&(w==='en'||w==='zh')&&(w==='en')!==e)location.replace(b+(e?'':'en/')+location.pathname.slice(b.length+(e?3:0))+location.search+location.hash)})()
