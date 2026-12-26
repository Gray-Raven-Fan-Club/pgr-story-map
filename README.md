# 战双世界地图

可视化《战双帕弥什》剧情里的地点、3D建模、年代和人物放到一张能转动的地图上。

**在线看：<https://gray-raven-fan-club.github.io/pgr-story-map/>**　[English](https://gray-raven-fan-club.github.io/pgr-story-map/en/) · [日本語](https://gray-raven-fan-club.github.io/pgr-story-map/ja/) · [한국어](https://gray-raven-fan-club.github.io/pgr-story-map/ko/) · [繁體中文](https://gray-raven-fan-club.github.io/pgr-story-map/tw/)

> 全文剧透。没读完的话，先在左下角“菜单 → 读到哪里”选好进度，后面的内容会自动收起。

| 页面 | 能做什么 |
| --- | --- |
| 地图 | 五张图：地面、近地轨道、月面、别的世界、位置不详。点地名看介绍和依据 |
| 年表 | 从大低谷到二周目，点一件事，地图飞过去 |
| 跟着读 | 一章章翻，看各拨人从哪里走到哪里 |
| 关系、人物 | 谁和谁有关，走过哪些地方，说过什么话 |
| 台词 | 单拎出来也站得住的话，按主题、哪本书、谁说的来挑 |
| 统计、几步之内、元素表、今天 | 几种换个角度看剧情的小玩法 |

有简体中文、英文、日文、韩文、繁体中文五种语言。三套样子可以换：白图（默认）、夜图、沙盘。电脑、手机横屏和竖屏都有专门的排版。

## 构建

需要 [Node.js](https://nodejs.org/) 22 以上。

```
npm ci --ignore-scripts
node node_modules/esbuild/install.js
npm run dev
```

然后打开 <http://127.0.0.1:4173/>。改了 `src` 或 `public` 里的文件，刷新页面就能看到。

提交前跑一遍 `npm run check`。它会查数据编号对不对得上、有没有混进密钥和没登记的文件、能不能构建。

## 加入

会写代码、会画图、熟剧情，或者只是愿意挑错，都可以来。具体有哪些事、怎么做，看 **[参与说明](CONTRIBUTING.md)**。

- QQ 群：1141312257
- [报错或提建议](https://github.com/Gray-Raven-Fan-Club/pgr-story-map/issues/new/choose)

## 文件在哪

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

模型收下以后，你的名字会写在那座的卡片上，不想署名也行。

想改现在的模型，在地图上点开那座，卡片上有“上传模型”和给 AI 的说明，不用账号，步骤见[模型](docs/模型.md#改现在的一座)。

想从头做一座的，跟着 **[做一座地标](docs/做一座地标.md)** 从头走一遍：怎么找到游戏里的场景、怎么切、怎么补光影、怎么放到地图上。要用的工具和关卡场景在[开发资源包](https://github.com/Gray-Raven-Fan-Club/pgr-story-map/releases/tag/models-20261223)（国内可以用[夸克网盘](https://pan.quark.cn/s/d4e688324bd0)，内容一样，要登录夸克），不用自己解包客户端。每座地标取自哪一关、哪些地点还缺模型，见[地标来源](docs/地标来源.md)。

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
