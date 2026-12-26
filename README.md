<div align="center">

[<picture><source media="(prefers-color-scheme: dark)" srcset="docs/img/readme/banner-dark.webp"><img src="docs/img/readme/banner-light.webp" width="100%" alt="战双世界地图：《战双帕弥什》的剧情，放到一张能转动的 3D 地图上"></picture>][site]

# 最强的战双地图

**战双世界地图（PGR Atlas）是一套跑在网页端的 3D 地图系统，用 three.js 和 WebGL2 实时渲染《战双帕弥什》（Punishing: Gray Raven，PGR）的剧情世界。**

337 座 3D 地标，从真实地形、近地轨道一直铺到月面和别的世界，其中 207 座一路放大就能走进去。<br>关卡里跑的是游戏原版着色器，能走、能跑、能飞，打开浏览器就能玩。

`战双 地图` `网页端 3D 地图` `WebGL2` `three.js` `实时渲染` `游戏原版着色器` `真实地形高程`<br>
`LOD 流式加载` `meshopt 压缩` `Web Worker 多线程` `BVH 碰撞` `泛光与调色后期`<br>
`剧情路线自动分镜` `剧情时间线` `人物关系图` `多人标注投票` `实时聊天` `五种语言`

[![打开地图][badge-open]][site] [![进群一起做][badge-join]](#一起来做)

**简体中文**（[打开][site]） · [English](README.en.md)（[open][site-en]） · [日本語][site-ja] · [한국어][site-ko] · [繁體中文][site-tw]

[![最近更新][badge-commit]][commits] [![检查][badge-check]][check] [![代码许可 MIT][badge-license]](LICENSE)

</div>

<img src="docs/img/readme/tour.webp" width="100%" alt="从整张世界地图一路放大到九龙，落进关卡">

<div align="center">

| 337 座 | 121 座 | 207 座 | 46 章 | 139 位 | 5 种 |
| :---: | :---: | :---: | :---: | :---: | :---: |
| 3D 地标模型 | 玩家自建 | 能走进去 | 人物行踪 | 人物 | 语言 |

不用下载，不用注册，电脑和手机的浏览器都能打开。

</div>

## 剧情里的地方，立在地图上

点开一座，看它的介绍，也看它为什么放在这里。216 座模型取自游戏关卡，121 座是玩家自己建的。

<table>
<tr>
<td width="25%"><img src="docs/img/readme/mark-winter-fort.webp" alt="凛冬堡"><br><b>凛冬堡</b></td>
<td width="25%"><img src="docs/img/readme/mark-ziolkovsky.webp" alt="齐奥尔科夫斯基航天城"><br><b>齐奥尔科夫斯基航天城</b></td>
<td width="25%"><img src="docs/img/readme/mark-lopratos.webp" alt="洛普拉多斯"><br><b>洛普拉多斯</b></td>
<td width="25%"><img src="docs/img/readme/mark-atlantis.webp" alt="亚特兰蒂斯"><br><b>亚特兰蒂斯</b></td>
</tr>
<tr>
<td width="25%"><img src="docs/img/readme/mark-rainbow-base.webp" alt="彩虹桥基地"><br><b>彩虹桥基地</b></td>
<td width="25%"><img src="docs/img/readme/mark-citong-port.webp" alt="刺桐港"><br><b>刺桐港</b></td>
<td width="25%"><img src="docs/img/readme/mark-hydrangea-island.webp" alt="绣球花岛"><br><b>绣球花岛</b></td>
<td width="25%"><img src="docs/img/readme/mark-atlantic-eye.webp" alt="大西洋之眼"><br><b>大西洋之眼</b></td>
</tr>
</table>

## 走进游戏里的场景

对着一座地标一直放大，镜头就会落进它在游戏里的关卡。能走、能跑、能跳，连按两下空格还能飞。走到剧情发生过的地方，会告诉你那里出过什么事。按 P 拍照。

<img src="docs/img/readme/walk.webp" width="100%" alt="在关卡里边走边看，再飞到半空">

**[去九龙走走 →][go-walk]**

## 跟着人物走完一章

按战双剧情顺序，从序章到第 45 章，每章都能自己播放：人物的头像沿着路线走，走到哪，镜头跟到哪，底下是一两句剧情。想停下来看，点一下就停。

<img src="docs/img/readme/follow.webp" width="100%" alt="人物头像沿路线移动，镜头一段一段跟过去">

**[从序章开始 →][go-follow]**

## 和大家一起玩

<table>
<tr>
<td width="50%"><img src="docs/img/readme/vote.webp" alt="地图上同一个地点的几处标注，各自带着票数"></td>
<td width="50%"><img src="docs/img/readme/chat.webp" alt="地图右下角的聊天框"></td>
</tr>
<tr>
<td valign="top">

**地点在哪，一起投票**

有些地方剧情没写清在哪。觉得应该在哪，就在地图上标出来，也可以投给别人标的位置。平时地图上显示票数最多的那一处。图里是试玩时的票。

</td>
<td valign="top">

**边看边聊**

右下角点开就能说话，不用注册，名字随便取。图里是演示用的对话。

</td>
</tr>
</table>

## 你做的模型，写你的名字

<table>
<tr>
<td width="56%"><img src="docs/img/readme/model.webp" alt="玩家自己建的彩虹桥基地，卡片上写着作者的名字"></td>
<td>

游戏里没有的地方，玩家照着剧情建了出来，现在已经有 **121 座**。你也可以来建一座，或者把现在的改得更好。

1. 在地图上点开一座地标
2. 点卡片上的“上传模型”，选 `.glb`
3. 收下以后，卡片上写你的名字

不用 GitHub 账号，不想署名也行。不会建模的话，卡片上有一份能直接复制给 AI 的说明。

**[从头学做一座 →](docs/做一座地标.md)**

</td>
</tr>
</table>

## 还能看什么

想补战双世界观，除了战双帕弥什地图，还可以看时间线梳理和人物关系图。

<table>
<tr>
<td width="33%"><a href="docs/img/readme/time.webp"><img src="docs/img/readme/time.webp" alt="战双时间线"></a><br><b>战双时间线（年表）</b><br>从大低谷到二周目，点一件事，地图飞过去</td>
<td width="33%"><a href="docs/img/readme/kin.webp"><img src="docs/img/readme/kin.webp" alt="战双人物关系图"></a><br><b>战双人物关系图</b><br>姐妹、师徒、队友和对手，一张图连起来</td>
<td width="33%"><a href="docs/img/readme/people.webp"><img src="docs/img/readme/people.webp" alt="人物列表"></a><br><b>人物</b><br>出身、同伴、走过的地方、说过的话</td>
</tr>
<tr>
<td><a href="docs/img/readme/moon.webp"><img src="docs/img/readme/moon.webp" alt="月面地图"></a><br><b>不只有地面</b><br>还有近地轨道、月面、别的世界和位置不详的地方</td>
<td><a href="docs/img/readme/stat.webp"><img src="docs/img/readme/stat.webp" alt="统计图表"></a><br><b>统计</b><br>谁话最多，哪一章最长，哪里去得最勤</td>
<td><a href="docs/img/readme/words.webp"><img src="docs/img/readme/words.webp" alt="台词页"></a><br><b>台词和小玩法</b><br>台词、几步之内、元素表、今天</td>
</tr>
</table>

## 三套样子，随时换

<table>
<tr>
<td width="33%"><img src="docs/img/readme/look-paper.webp" alt="白图"></td>
<td width="33%"><img src="docs/img/readme/look-night.webp" alt="夜图"></td>
<td width="33%"><img src="docs/img/readme/look-sand.webp" alt="沙盘"></td>
</tr>
<tr>
<td align="center"><b>白图</b></td>
<td align="center"><b>夜图</b></td>
<td align="center"><b>沙盘</b></td>
</tr>
</table>

手机横屏、竖屏都单独排过版：

<div align="center">
<img src="docs/img/readme/phone-map.webp" width="24%" alt="手机上的地图">
<img src="docs/img/readme/phone-card.webp" width="24%" alt="手机上的地点卡片">
<img src="docs/img/readme/phone-follow.webp" width="24%" alt="手机上跟着人物走">
<img src="docs/img/readme/phone-walk.webp" width="24%" alt="手机上走进关卡">
</div>

## 一起来做

熟剧情、会画图、会建模、会写代码，或者只是愿意挑错，都可以来。

| 想做什么 | 从这里开始 |
| --- | --- |
| 发现哪里不对 | [告诉我们][issues-new]，或者在 QQ 群 **1141312257** 说一声 |
| 改模型、建新的一座 | [做一座地标](docs/做一座地标.md) · [哪些地点还缺模型](docs/地标来源.md) · [开发资源包][kit]（[夸克网盘][kit-cn]，要登录夸克） |
| 校对剧情或翻译 | [数据格式](docs/数据格式.md) · [多语言](docs/多语言.md) |
| 写代码 | 先看[参与说明](CONTRIBUTING.md) |

## 在自己电脑上跑

需要 [Node.js](https://nodejs.org/) 22 以上。

```
npm ci --ignore-scripts
node node_modules/esbuild/install.js
npm run dev
```

然后打开 <http://127.0.0.1:4173/>。改了 `src` 或 `public` 里的文件，刷新页面就能看到。提交前跑一遍 `npm run check`，它会查数据编号对不对得上、有没有混进密钥和没登记的文件、能不能构建。

<details>
<summary><b>文件在哪、更细的说明</b></summary>

| 位置 | 内容 |
| --- | --- |
| `public/data/` | 剧情数据：地点、事件、路线、人物、日子。改内容主要改这里 |
| `public/faces/`、`public/covers/` | 人物头像、章节封面 |
| `public/geo/` | 地形和海岸线，由公开地理数据算出 |
| `public/fonts/` | 开源字体，只留了用得到的字，许可证放在一起 |
| `src/map/` | 地图：地形、镜头、地名、面板、路线 |
| `src/docs/` | 人物、关系、统计等页面 |
| `src/shared/` | 左栏、菜单、换样子、阅读进度 |
| `scripts/` | 构建、预览、检查 |

更细的说明：[代码结构](docs/代码结构.md)、[数据格式](docs/数据格式.md)、[多语言](docs/多语言.md)、[内容规则](docs/内容规则.md)、[模型](docs/模型.md)、[关卡](docs/关卡.md)。

</details>

## 许可证

本项目自己写的代码（`src/`、`scripts/` 和各项配置）用 [MIT 许可证](LICENSE)：可以自由使用、修改和再发布，保留版权声明即可。

MIT 不包括《战双帕弥什》的名称、人物、剧情设定等游戏相关内容，也不包括 `public/lm/`、`public/faces/`、`public/covers/` 里取自游戏的模型和图片，以及 `public/data/` 里整理的剧情数据和引用的台词。第三方的库、图标和地理数据按各自的许可。

## 来源和权利

- 项目灵感：[LotrProject](https://lotrproject.com/)。与它和它的作者无关，没有用它的图片和文字。
- 阅读顺序参考了[战双帕弥什剧情小站](https://pgr-story-931206.bolt.host/)（作者 B 站 @冬凌寒冰雪），几处年份参考了民间年表，用到的地方在卡片上写明。
- 地形用 NOAA 的 ETOPO5，海岸线、湖泊、河流、国界和海域名用 [Natural Earth](https://www.naturalearthdata.com/)（公有领域）。
- [three.js](https://threejs.org/)（MIT）、[three-mesh-bvh](https://github.com/gkjohnson/three-mesh-bvh)（MIT）、[Phosphor Icons](https://phosphoricons.com/)（MIT）、[driver.js](https://driverjs.com/)（MIT，第一次进地图的引导）、[esbuild](https://esbuild.github.io/)（MIT）。
- 添加到桌面的部分步骤和图示改自 [pwa-add-to-homescreen](https://github.com/philfung/add-to-homescreen)（MIT，Philip Fung），许可全文在 `src/shared/browsers.mjs` 开头。
- 字体：[Noto Sans SC](https://fonts.google.com/noto/specimen/Noto+Sans+SC) 和 [Chakra Petch](https://fonts.google.com/specimen/Chakra+Petch)，都是 SIL OFL 1.1。
- 《战双帕弥什》及相关内容的权利归原权利人所有。本项目由玩家自发制作，与库洛游戏没有隶属或合作关系。`public/lm/` 里的地标大部分切自游戏关卡，另一部分是玩家自己建的（卡片上有注明，见[地标来源](docs/地标来源.md)）。切自游戏的地标模型和贴图、走进关卡用的整关模型、贴图和着色器、人物头像、章节封面、剧情画面和引用的台词都取自游戏，权利不属于本项目，不能当作 MIT 内容再授权。仓库和网站里没有游戏的语音和游戏自带的字体，也请不要提交这些内容。

<!-- 网站和仓库的网址都在下面这一段，上面不直接写。换域名时把 https://atlas.050818.xyz/ 整段替换掉就行。 -->

[site]: https://atlas.050818.xyz/
[site-en]: https://atlas.050818.xyz/en/
[site-ja]: https://atlas.050818.xyz/ja/
[site-ko]: https://atlas.050818.xyz/ko/
[site-tw]: https://atlas.050818.xyz/tw/
[go-walk]: https://atlas.050818.xyz/map/#in-kowloon
[go-follow]: https://atlas.050818.xyz/map/#follow-shengge-1
[issues-new]: https://github.com/Gray-Raven-Fan-Club/pgr-atlas/issues/new/choose
[kit]: https://github.com/Gray-Raven-Fan-Club/pgr-atlas/releases/tag/models-20261223
[kit-cn]: https://pan.quark.cn/s/d4e688324bd0
[commits]: https://github.com/Gray-Raven-Fan-Club/pgr-atlas/commits/main
[check]: https://github.com/Gray-Raven-Fan-Club/pgr-atlas/actions/workflows/check.yml
[badge-open]: https://img.shields.io/badge/%E6%89%93%E5%BC%80%E5%9C%B0%E5%9B%BE-0b8f8a?style=for-the-badge
[badge-join]: https://img.shields.io/badge/%E4%B8%80%E8%B5%B7%E6%9D%A5%E5%81%9A-41494e?style=for-the-badge
[badge-commit]: https://img.shields.io/github/last-commit/Gray-Raven-Fan-Club/pgr-atlas?style=flat-square&label=%E6%9C%80%E8%BF%91%E6%9B%B4%E6%96%B0&labelColor=0a0b0d&color=0b8f8a
[badge-check]: https://img.shields.io/github/actions/workflow/status/Gray-Raven-Fan-Club/pgr-atlas/check.yml?branch=main&style=flat-square&label=%E6%A3%80%E6%9F%A5&labelColor=0a0b0d&color=0b8f8a
[badge-license]: https://img.shields.io/badge/%E4%BB%A3%E7%A0%81-MIT-0b8f8a?style=flat-square&labelColor=0a0b0d
