/*! 各浏览器添加到桌面的步骤和图示，部分改自 pwa-add-to-homescreen 4.6.0（https://github.com/philfung/add-to-homescreen），图示重新画过。
MIT License. Copyright (c) 2023 Philip Fung
Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:
The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.
THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE. */
// 这是哪种浏览器，在它里面怎么把网页添加成 App。只有认和写，不碰页面，node 里也能跑（scripts/test-install.mjs）。
// 浏览器改了菜单，改下面的 WAYS；认错了，改 KINDS。引号里的菜单名要有出处，查不到的写通用说法，不编。出处见 docs/代码结构.md。

// 从上往下认，先认到的算。套在微信、QQ 里的最先，各家自己的牌子其次，Chrome、Safari 最后，因为多数浏览器都自称是它们
const ANDROID = [['huawei', /HuaweiBrowser/i], ['plain', /HonorBrowser|MiuiBrowser|HeyTapBrowser|VivoBrowser|UCBrowser|UCWEB|MQQBrowser|Quark|baidu/i], ['samsung', /SamsungBrowser/], ['edge', /EdgA\//], ['plain', /OP[RX]\//], ['firefox', /Firefox\//], ['chrome', /Chrome\/[\d.]+ (Mobile )?Safari\/[\d.]+$/]];
const IOS = [['iosChrome', /CriOS/], ['iosFirefox', /FxiOS/], ['iosOther', /EdgiOS|OPT\/|MQQBrowser|UCBrowser|Quark|baidu/i], ['safari', /Version\/\d/]];
const PC = [['pcEdge', /Edg\//], ['pcOther', /OPR\/|QQBrowser|Quark|360|MetaSr|LBBROWSER|Huawei/i], ['pcFirefox', /Firefox\//], ['pcChrome', /Chrome\//], ['macSafari', /Macintosh.*Version\/\d+.*Safari\//]];
const APPS = /MicroMessenger|\bQQ\/|Weibo|DingTalk|Alipay|aweme|Bytedance|BiliApp|FBA[NV]|Instagram|; wv\)/i;
const find = (list, ua) => list.find(k => k[1].test(ua))?.[0], major = (ua, r) => +(r.exec(ua)?.[1] || 0);

// touch 是能同时按几根手指，side 是屏幕窄的那一边有多宽。返回 { kind, os, phone, inside }：kind 是 WAYS 里的哪一种，空字符串就是没有办法添加
export function browser(ua, touch = 0, side = 0) {
  const pad = /iPad/.test(ua) || /Macintosh/.test(ua) && touch > 1 && side >= 600, ios = pad || /iPhone|iPod/.test(ua) || /Macintosh/.test(ua) && touch > 1; // iPad 自称 Mac，真的 Mac 没有触屏
  const next = /OpenHarmony/.test(ua), phone = ios || !/\(PC;/.test(ua) && /Android|HarmonyOS|OpenHarmony|Mobile/i.test(ua), os = ios ? pad ? 'ipad' : 'iphone' : next ? 'harmony' : phone ? 'android' : /Macintosh/.test(ua) ? 'mac' : /Windows/.test(ua) ? 'windows' : 'linux';
  const inside = APPS.test(ua) || ios && !/Safari\/|CriOS|FxiOS|EdgiOS|MQQBrowser|UCBrowser|Quark/.test(ua); // 开在微信这类应用里
  let kind = inside ? 'inside' : ios ? find(IOS, ua) || 'iosOther' : next ? /HuaweiBrowser/.test(ua) || !find(ANDROID.slice(1, -1), ua) ? 'harmony' : 'plain' : phone ? find(ANDROID, ua) || 'plain' : find(PC, ua) || '';
  if (kind === 'safari') { const v = major(ua, /Version\/(\d+)/); kind = v < 26 ? 'safari' : (pad ? 'pad' : 'safari') + Math.min(v, 27); }
  if (kind === 'macSafari' && major(ua, /Version\/(\d+)/) < 17) kind = '';
  if (kind === 'pcFirefox' && (os !== 'windows' || major(ua, /Firefox\/(\d+)/) < 143)) kind = ''; // 只有 Windows 上较新的能加到任务栏
  return { kind, os, phone, inside };
}

const home = ['home', '以后从桌面图标打开'], add = ['home', '点“添加”，以后从桌面图标进来'], find26 = ['add', '往下滑，点“添加到主屏幕”。没看到就先点“查看更多”'], open26 = ['toggle', '打开“作为网页 App 打开”，再点“添加”'], bar = ['install', '地址栏右侧有“安装”图标，就点它'];
// 每种浏览器一套步骤，一步是 [图示, 说明]
export const WAYS = {
  safari27: [['page', '点地址栏旁的“页面菜单”，再点“共享”。看得到共享按钮就直接点它'], find26, open26],
  safari26: [['dots', '点地址栏旁的“更多”，再点“共享”。看得到共享按钮就直接点它'], find26, open26],
  safari: [['share', '点“共享”'], ['add', '往下滑，点“添加到主屏幕”'], add],
  pad27: [['share', '点“共享”，再点“查看更多”'], ['add', '点“添加到主屏幕”'], open26],
  pad26: [['share', '点“共享”，再点“更多”'], ['add', '点“添加到主屏幕”'], open26],
  iosChrome: [['share', '点地址栏右侧的“共享”'], ['add', '往下滑，点“添加到主屏幕”'], add],
  iosFirefox: [['share', '点地址栏里的共享按钮'], ['add', '往下滑，点“添加到主屏幕”'], add],
  iosOther: [['share', '在浏览器菜单里点“共享”。没有的话，用 Safari 打开这一页'], ['add', '往下滑，点“添加到主屏幕”'], add],
  chrome: [['dotsv', '点右上角三个点的菜单'], ['install', '点“安装并创建快捷方式”，再点“安装”。旧版写的是“添加到主屏幕”'], home],
  edge: [['dots', '点底部三个点的菜单'], ['install', '找“安装”或“添加到手机”一类的选项'], home],
  firefox: [['dotsv', '点三个点的菜单'], ['add', '点“添加应用到主屏幕”。没看到就先点“更多”'], home],
  samsung: [['lines', '点右下角三条线的菜单'], ['add', '找“添加页面”一类的选项，再选主屏幕'], home],
  harmony: [['grid', '点右下角四个点的菜单'], ['add', '点“添加至桌面”，再点对勾'], home],
  huawei: [['grid', '点右下角四个点的菜单'], ['add', '点“添加至”，再选“桌面”'], home],
  plain: [['lines', '打开浏览器的菜单'], ['add', '找“添加到桌面”或“桌面快捷方式”'], ['out', '没有的话，用 Chrome 或手机自带的浏览器打开这一页']],
  inside: [['dots', '点右上角的菜单'], ['out', '选带“浏览器”或“Safari”的那一项'], ['home', '打开后，照那里的提示做']],
  pcChrome: [bar, ['dotsv', '没有就点右上角三个点，选“投放、保存和分享”，再点“将网页安装为应用”']],
  pcEdge: [bar, ['dots', '没有就点右上角三个点，依次选“更多工具”“应用”“将此站点安装为应用”']],
  pcOther: [bar, ['out', '没有的话，用 Chrome 或 Edge 打开这一页']],
  pcFirefox: [['dock', '点地址栏里的“将标签页添加到任务栏”'], ['home', '以后从任务栏打开']],
  macSafari: [['dock', '点屏幕顶上的“文件”，选“添加到程序坞”'], ['home', '点“添加”，以后从程序坞打开']],
};
// 加出来的多半只是快捷方式，不能说打开后没有地址栏
export const LOOSE = new Set(['plain', 'huawei', 'harmony']);

// 图示，256 见方，粗细和站里别的图标一样
const line = d => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="16" stroke-linecap="round" stroke-linejoin="round"/>`, dot = a => a.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="15"/>`).join('');
export const PIC = {
  share: line('M88 104H56v112h144V104h-32M128 152V32M88 72l40-40 40 40'), page: line('M40 72h176M40 128h176M40 184h112'), lines: line('M40 72h176M40 128h176M40 184h176'),
  dots: dot([[60, 128], [128, 128], [196, 128]]), dotsv: dot([[128, 60], [128, 128], [128, 196]]), grid: dot([[88, 88], [168, 88], [88, 168], [168, 168]]),
  add: line('M48 48h160v160H48zM128 88v80M88 128h80'), out: line('M112 48H48v160h160v-64M152 48h56v56M208 48l-88 88'), home: line('M48 48h64v64H48zM144 48h64v64h-64zM48 144h64v64H48z') + '<path d="M136 136h80v80h-80z"/>',
  install: line('M120 48H32v128h192v-48M88 216h80M176 32v80M144 84l32 32 32-32'), toggle: line('M80 72h96a56 56 0 0 1 0 112H80a56 56 0 0 1 0-112z') + '<circle cx="176" cy="128" r="32"/>', dock: line('M32 48h192v160H32zM32 88h192') + '<path d="M64 152h128v32H64z"/>',
};
