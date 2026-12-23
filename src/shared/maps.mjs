// 五张图：世界地图和另外四张。地点归哪张图，由数据里的 on 决定。
export const MAPS = { earth: ['地面', BASE + 'map/', '故事发生过的地方'], orbit: ['近地轨道', BASE + 'orbit/', '地球上空的设施，高低远近没有按比例'], moon: ['月面', BASE + 'moon/', '月球上的两处基地，方位正文没写'], worlds: ['别的世界', BASE + 'worlds/', '塔内、梦里、别的时间线，摆放不代表方位'], lost: ['位置不详', BASE + 'lost/', '正文没写在哪里，这里只摆出模样'] };
export const bid = document.documentElement.dataset.map || 'earth';
