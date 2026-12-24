// 卡片上“这座模型是谁做的”，和请人用 AI 帮忙完善的入口。数据是 public/data/credits.json。
import { el, btn, link, icon, copy } from '../shared/shell.mjs';
const REPO = 'https://github.com/Gray-Raven-Fan-Club/pgr-story-map', GROUP = '1141312257', DID = { make: '建模', cut: '从关卡切出', better: '优化', fix: '修补' };
const out = (c, href, ...k) => { const a = link(c, href, ...k); a.target = '_blank'; a.rel = 'noreferrer'; return a; };
const who = p => p.github ? out('', 'https://github.com/' + p.github, p.name) : el('b', '', p.name);
// 复制给 AI 的话。自己建的和从关卡切的，能改的东西不一样，分开说。
const ask = (name, lm, t, url) => `请帮我完善战双剧情地图里的一座地标模型：${name}（模型编号 ${lm}）。
现在的样子：${url}
仓库：${REPO}
先读仓库里的 CONTRIBUTING.md、docs/内容规则.md、docs/模型.md 和 docs/做一座地标.md，照里面的步骤做。
${/自己建的模型/.test(t.note || '') ? '这座是玩家自己建的，不是游戏原模型。照剧情正文和剧情画面改，查不到的写明是补的，不要编。想接着改原件，先看开发资源包里有没有它的 Blender 文件，没有就到 issue 里要。' : `这座切自游戏关卡${t.stage ? `“${t.stage}”` : ''}，要改就从关卡里重新切，不要自己补游戏里没有的东西。`}${t.note ? `
卡片上的说明：${t.note}` : ''}
我想改的地方：（在这里写）
署名写：（昵称，或者 GitHub 用户名）
改好后在 public/data/credits.json 里加上我的署名，跑 npm run check，再把前后对比给我看。我看过之前不要推送，也不要提 PR。`;
export function credit(data, name, lm, t, url) {
  if (!lm) return [];
  const by = (data.models[lm] || []).filter(c => c.who), full = `${name}（${lm}）`, issue = `${REPO}/issues/new?${new URLSearchParams({ template: 'model.yml', title: `模型：${name}`, where: full })}`;
  return [by.length ? el('p', 'by', by.map(c => el('span', '', DID[c.did] + '：', who(data.people[c.who])))) : '',
    el('details', 'help', el('summary', '', '使用AI来帮助完善这座模型'), el('div', '', btn('', '', () => copy(ask(name, lm, t, url), '已复制，粘贴给你用的 AI'), '复制给 AI 的说明', icon('link-simple')), out('', issue, 'GitHub', icon('arrow-right')), btn('', '复制 QQ 群号', () => copy(GROUP, '群号已复制'), 'QQ 群', icon('link-simple'))))];
}
