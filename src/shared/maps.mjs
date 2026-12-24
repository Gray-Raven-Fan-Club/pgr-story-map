// 五张图：世界地图和另外四张。地点归哪张图，由数据里的 on 决定。scripts/marks-table.mjs 也读这里的名字，那边没有 BASE 和页面。
const ROOT = typeof BASE === 'undefined' ? '/' : BASE;
export const MAPS = { earth: ['地面', ROOT + 'map/', '故事发生过的地方'], orbit: ['近地轨道', ROOT + 'orbit/', '地球上空的设施，高低远近没有按比例'], moon: ['月面', ROOT + 'moon/', '月球上的两处基地，方位正文没写'], worlds: ['别的世界', ROOT + 'worlds/', '塔内、梦里、别的时间线，摆放不代表方位'], lost: ['位置不详', ROOT + 'lost/', '正文没写在哪里，这里只摆出模样'] };
export const bid = globalThis.document?.documentElement.dataset.map || 'earth';
// 玩家能往哪几张图上标：“位置不详”那张只摆模样，标在上面没有意义。以后加图自动算进来
export const MARKED = Object.keys(MAPS).filter(k => k !== 'lost');
