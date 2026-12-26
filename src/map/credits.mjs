// 卡片上“这座模型是谁做的”，请人来改（收下就署名），“上传模型”和用 AI 帮忙的入口；上传页也用这里的 DID 和 ask。数据是 public/data/credits.json。
import { el, btn, link, icon, copy, GROUP, tr } from '../shared/shell.mjs';
export const DID = { make: '建模', cut: '从关卡切出', better: '优化', fix: '修补' };
const out = (c, href, ...k) => { const a = link(c, href, ...k); a.target = '_blank'; a.rel = 'noreferrer'; return a; };
const who = p => p.github ? out('', 'https://github.com/' + p.github, p.name) : el('b', '', p.name);
// 复制给 AI 的话。收到的 AI 可能什么都不知道，所以写全：要做成什么、步骤在哪、什么时候问人。步骤放在网站自己的 ai/ 下，能打开地图就拿得到。
export const ask = (name, lm, t, url) => { const own = /自己建的模型/.test(t.note || ''), at = new URL(BASE + 'ai/', location.href).href; return tr`请在这台电脑上帮我改好一座 3D 模型，从装软件到做出成果都由你来，我不会敲命令。

【哪一座】战双帕弥什剧情地图上的“${name}”，模型编号 ${lm}。
现在的样子：${url}
它是${own ? '玩家自己建的，不是游戏原模型。照剧情改，查不到依据的地方写明是补的' : '从游戏关卡里切出来的。可以修补破面、优化贴图和面数，不要加游戏里没有的东西'}。

【我想改的】（在这里写。没写的话，先问我）
【署名】（写昵称或 GitHub 用户名，收下以后会写在这座的地图卡片上。不想署名就写“不署名”。没写的话，和上一条一起问我）

【怎么做】
1. 新建一个空文件夹，所有东西都放在里面。要留 3 GB 空位。
2. 下载步骤 ${at}model.md ，从头读完，照着做。它会带你装好软件、取出模型、改、出前后对比图。
3. 打不开这个网址，就告诉我，不要自己猜着做。

【怎样算做完】
- 有一张前后对比图，左边现在的，右边改过的，我要的改动看得出来，别的地方没坏。
- npm run check 通过，署名写好了。

【什么时候找我】只有三种情况：上面两条没写；电脑弹出权限窗口要我点；做完了，把对比图给我看。中间别停下来问，自己决定，最后告诉我。
我看过对比图、说可以之前，不要上传，也不要提 PR。不要问我要邮箱、手机号、QQ 号和密码。`; };
export function credit(data, name, lm, t, url) {
  if (!lm) return '';
  const by = (data.models[lm] || []).filter(c => c.who);
  const own = /自己建的模型/.test(t.note || '');
  return el('div', 'made', by.length ? el('p', 'by', by.map(c => el('span', '', tr`${DID[c.did]}：`, who(data.people[c.who])))) : '',
    el('p', 'invite', own ? '改好它，收下以后这里会写上你的名字。' : '可以优化、修补这座模型，收下以后这里会写上你的名字。'),
    link('up', `${BASE}swap/?lm=${lm}`, '上传模型', icon('arrow-right')), link('up', `${BASE}swap/?lm=${lm}#own`, '下载模型'), el('details', 'help', el('summary', '', '使用AI来帮助完善这座模型'), el('div', '', btn('', '', () => copy(ask(name, lm, t, url), '已复制，粘贴给你用的 AI'), '复制给 AI 的说明', icon('link-simple')), btn('', '复制 QQ 群号', () => copy(GROUP, '群号已复制'), 'QQ 群', icon('link-simple')))));
}
