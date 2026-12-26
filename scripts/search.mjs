// 给搜索引擎和分享卡片看的东西：每页每种语言的标题、描述、规范网址、预览图，还有 sitemap.xml 和 robots.txt。构建时写进网页，不改页面上看到的内容。
// 标题里用的是玩家真的会搜的词（时间线、世界观、人物关系图、interactive map），2026-12 从百度和谷歌的搜索提示里查的。
// 描述只说这一页有什么，不写剧情，免得搜索结果里剧透。加了新网页要在 PAGES 里补一条，npm run check 会提醒。
import fs from 'node:fs';
import path from 'node:path';

export const BRAND = { zh: '战双世界地图', en: 'PGR Atlas', ja: 'パニグレ ワールドマップ', ko: '퍼니싱 월드맵', tw: '戰雙世界地圖' };
const TAG = { zh: ['zh-CN', 'zh_CN'], en: ['en', 'en_US'], ja: ['ja', 'ja_JP'], ko: ['ko', 'ko_KR'], tw: ['zh-TW', 'zh_TW'] };
const ALSO = ['战双地图', '战双帕弥什地图', '战双剧情地图', 'PGR Atlas', 'pgr-atlas', 'PGR World Map', 'Punishing: Gray Raven World Map', '戰雙世界地圖', 'パニグレ ワールドマップ', '퍼니싱 월드맵'];
// 每页：[标题, 描述]。键是网页的文件夹，首页是空的
export const PAGES = {
  '': { zh: ['战双帕弥什 3D 剧情地图', '《战双帕弥什》的 3D 世界地图：剧情里的地点在哪、人物走过哪里、世界观时间线和人物关系图，还能走进游戏里的关卡。打开网页就能用，免费，玩家自制，非官方。'],
    en: ['Punishing: Gray Raven Interactive World Map', 'An interactive 3D world map of Punishing: Gray Raven: story locations, character routes, a timeline, relationships, and stages you can walk into. Free, in your browser. Unofficial fan project.'],
    ja: ['パニシング：グレイレイヴン 3Dストーリーマップ', '『パニシング：グレイレイヴン』の3Dワールドマップ。ストーリーの舞台、キャラクターの足取り、年表、人物関係図を見られ、ゲームのステージの中も歩けます。ブラウザで無料。非公式のファンサイトです。'],
    ko: ['퍼니싱: 그레이 레이븐 3D 스토리 지도', '퍼니싱: 그레이 레이븐의 3D 월드맵. 스토리 속 장소, 인물의 이동 경로, 연표, 인물 관계도를 보고 게임 스테이지 안도 걸어 볼 수 있어요. 브라우저에서 무료로 이용하는 비공식 팬 사이트예요.'],
    tw: ['戰雙帕彌什 3D 劇情地圖', '《戰雙帕彌什》的 3D 世界地圖：劇情裡的地點在哪、人物走過哪裡、世界觀時間線和人物關係圖，還能走進遊戲裡的關卡。打開網頁就能用，免費，玩家自製，非官方。'] },
  map: { zh: ['战双帕弥什地图：剧情地点在哪', '在能转动的 3D 地球地形上看《战双帕弥什》的剧情地点，点开看介绍和位置依据，按章节跟着人物走，放大还能走进关卡。'],
    en: ['Punishing: Gray Raven Map of Story Locations', 'Find where the story of Punishing: Gray Raven takes place on a 3D map. Open a landmark to see why it is placed there, follow characters chapter by chapter, or zoom in and walk around.'],
    ja: ['パニシング：グレイレイヴン 地図・ストーリーの舞台', '『パニシング：グレイレイヴン』の舞台を3D地図で探せます。場所の説明と位置の根拠を読み、章ごとに人物の足取りを追い、拡大してステージの中を歩けます。'],
    ko: ['퍼니싱: 그레이 레이븐 지도, 스토리 속 장소', '퍼니싱: 그레이 레이븐의 무대를 3D 지도에서 찾아보세요. 장소 설명과 위치의 근거를 보고, 장마다 인물을 따라가고, 확대해서 스테이지 안을 걸을 수 있어요.'],
    tw: ['戰雙帕彌什地圖：劇情地點在哪', '在能轉動的 3D 地球地形上看《戰雙帕彌什》的劇情地點，點開看介紹和位置依據，按章節跟著人物走，放大還能走進關卡。'] },
  time: { zh: ['战双时间线梳理：世界观年表', '《战双帕弥什》世界观时间线：按年代排好剧情里的每件事，标明出自哪一章，点一件就在地图上看发生在哪里。'],
    en: ['Punishing: Gray Raven Story Timeline', 'The story timeline of Punishing: Gray Raven, with events in order, the chapter each comes from, and where each took place on the map.'],
    ja: ['パニシング：グレイレイヴン 年表・時系列', '『パニシング：グレイレイヴン』の出来事を時系列に並べた年表。どの章の話か、どこで起きたかを地図で確かめられます。'],
    ko: ['퍼니싱: 그레이 레이븐 스토리 연표', '퍼니싱: 그레이 레이븐의 사건을 시간 순서로 정리한 연표. 어느 장에 나오는지, 어디서 일어났는지 지도에서 볼 수 있어요.'],
    tw: ['戰雙時間線梳理：世界觀年表', '《戰雙帕彌什》世界觀時間線：按年代排好劇情裡的每件事，標明出自哪一章，點一件就在地圖上看發生在哪裡。'] },
  kin: { zh: ['战双人物关系图', '《战双帕弥什》人物关系图：同伴、师徒、家人和对手，一张图连起来，点开看两个人是什么关系。'],
    en: ['Punishing: Gray Raven Character Relationships', 'A relationship chart for the characters of Punishing: Gray Raven: teammates, mentors, family, and rivals on one page.'],
    ja: ['パニシング：グレイレイヴン 人物関係図', '『パニシング：グレイレイヴン』の人物関係図。仲間、師弟、家族、ライバルのつながりを一枚で見られます。'],
    ko: ['퍼니싱: 그레이 레이븐 인물 관계도', '퍼니싱: 그레이 레이븐의 인물 관계도. 동료, 사제, 가족, 라이벌의 관계를 한 장에서 볼 수 있어요.'],
    tw: ['戰雙人物關係圖', '《戰雙帕彌什》人物關係圖：同伴、師徒、家人和對手，一張圖連起來，點開看兩個人是什麼關係。'] },
  people: { zh: ['战双人物介绍', '《战双帕弥什》剧情人物：按名字查出身、所属、同伴、走过的地方和说过的话。'],
    en: ['Punishing: Gray Raven Characters', 'Story characters of Punishing: Gray Raven. Look up their background, group, companions, places visited, and quotes.'],
    ja: ['パニシング：グレイレイヴン 登場人物', '『パニシング：グレイレイヴン』の登場人物。出身、所属、仲間、訪れた場所、セリフを名前から調べられます。'],
    ko: ['퍼니싱: 그레이 레이븐 등장인물', '퍼니싱: 그레이 레이븐의 등장인물. 이름으로 출신, 소속, 동료, 다녀간 곳, 대사를 찾아볼 수 있어요.'],
    tw: ['戰雙人物介紹', '《戰雙帕彌什》劇情人物：按名字查出身、所屬、同伴、走過的地方和說過的話。'] },
  orbit: { zh: ['战双近地轨道地图：空中花园和太空设施', '《战双帕弥什》里地球上空的设施，用 3D 模型摆出来，点开看介绍。'],
    en: ['Punishing: Gray Raven Orbit Map: Babylonia and More', 'The facilities above the Earth in Punishing: Gray Raven, shown as 3D models with descriptions.'],
    ja: ['パニシング：グレイレイヴン 軌道上の施設', '『パニシング：グレイレイヴン』に登場する地球上空の施設を3Dモデルと説明で紹介します。'],
    ko: ['퍼니싱: 그레이 레이븐 궤도 시설', '퍼니싱: 그레이 레이븐에 나오는 지구 상공의 시설을 3D 모델과 설명으로 볼 수 있어요.'],
    tw: ['戰雙近地軌道地圖：空中花園和太空設施', '《戰雙帕彌什》裡地球上空的設施，用 3D 模型擺出來，點開看介紹。'] },
  moon: { zh: ['战双月面地图', '《战双帕弥什》剧情里月球上的基地，用 3D 模型摆出来，点开看介绍。'],
    en: ['Punishing: Gray Raven Moon Map', 'The Moon bases in the story of Punishing: Gray Raven, shown as 3D models with descriptions.'],
    ja: ['パニシング：グレイレイヴン 月面', '『パニシング：グレイレイヴン』のストーリーに登場する月の基地を3Dモデルと説明で紹介します。'],
    ko: ['퍼니싱: 그레이 레이븐 달 표면', '퍼니싱: 그레이 레이븐 스토리에 나오는 달 기지를 3D 모델과 설명으로 볼 수 있어요.'],
    tw: ['戰雙月面地圖', '《戰雙帕彌什》劇情裡月球上的基地，用 3D 模型擺出來，點開看介紹。'] },
  worlds: { zh: ['战双别的世界', '《战双帕弥什》剧情里不在现实地球上的地方，用 3D 模型摆出来，点开看介绍。'],
    en: ['Other Worlds in Punishing: Gray Raven', 'Places in Punishing: Gray Raven that are not on the real Earth, shown as 3D models with descriptions.'],
    ja: ['パニシング：グレイレイヴン 別の世界', '『パニシング：グレイレイヴン』の、現実の地球上にはない場所を3Dモデルと説明で紹介します。'],
    ko: ['퍼니싱: 그레이 레이븐 다른 세계', '퍼니싱: 그레이 레이븐에서 현실의 지구에 있지 않은 곳을 3D 모델과 설명으로 볼 수 있어요.'],
    tw: ['戰雙別的世界', '《戰雙帕彌什》劇情裡不在現實地球上的地方，用 3D 模型擺出來，點開看介紹。'] },
  lost: { zh: ['战双位置不详的地点', '《战双帕弥什》剧情里提到、但没写在哪里的地点，用 3D 模型摆出来，点开看介绍。'],
    en: ['Unmapped Places in Punishing: Gray Raven', 'Places the story of Punishing: Gray Raven mentions without saying where they are, shown as 3D models.'],
    ja: ['パニシング：グレイレイヴン 位置不明の場所', '『パニシング：グレイレイヴン』の作中で位置が書かれていない場所を3Dモデルと説明で紹介します。'],
    ko: ['퍼니싱: 그레이 레이븐 위치 미상의 장소', '퍼니싱: 그레이 레이븐 본문에 위치가 나오지 않는 장소를 3D 모델과 설명으로 볼 수 있어요.'],
    tw: ['戰雙位置不詳的地點', '《戰雙帕彌什》劇情裡提到、但沒寫在哪裡的地點，用 3D 模型擺出來，點開看介紹。'] },
  stat: { zh: ['战双剧情统计', '《战双帕弥什》剧情统计：谁话最多，哪一章最长，哪些地方去得最勤，都从剧情正文里数出来。'],
    en: ['Punishing: Gray Raven Story Stats', 'Punishing: Gray Raven by the numbers: who talks most, which chapter is longest, and which places appear most, counted from the story text.'],
    ja: ['パニシング：グレイレイヴン ストーリー統計', '『パニシング：グレイレイヴン』で誰が一番話し、どの章が一番長く、どこがよく登場するか。本文から数えた統計です。'],
    ko: ['퍼니싱: 그레이 레이븐 스토리 통계', '퍼니싱: 그레이 레이븐에서 누가 가장 말이 많고, 어느 장이 가장 길고, 어디가 자주 나오는지 본문에서 센 통계예요.'],
    tw: ['戰雙劇情統計', '《戰雙帕彌什》劇情統計：誰話最多，哪一章最長，哪些地方去得最勤，都從劇情正文裡數出來。'] },
  words: { zh: ['战双台词摘录', '《战双帕弥什》剧情里的台词摘录，写明是谁说的、出自哪一章。'],
    en: ['Punishing: Gray Raven Quotes', 'Selected quotes from the story of Punishing: Gray Raven, with the speaker and chapter.'],
    ja: ['パニシング：グレイレイヴン セリフ集', '『パニシング：グレイレイヴン』のストーリーから選んだセリフ。誰がどの章で言ったかも載せています。'],
    ko: ['퍼니싱: 그레이 레이븐 대사 모음', '퍼니싱: 그레이 레이븐 스토리에서 고른 대사. 누가 어느 장에서 한 말인지 함께 적었어요.'],
    tw: ['戰雙台詞摘錄', '《戰雙帕彌什》劇情裡的台詞摘錄，寫明是誰說的、出自哪一章。'] },
  six: { zh: ['几步之内：战双人物隔几个人', '挑《战双帕弥什》里的两个人，看他们中间隔着几个说过话的人。'],
    en: ['Degrees Apart: Punishing: Gray Raven Characters', 'Pick two characters from Punishing: Gray Raven and see how few conversations connect them.'],
    ja: ['つながりの距離：パニシング：グレイレイヴン', '『パニシング：グレイレイヴン』の二人を選び、会話を何人たどればつながるかを調べます。'],
    ko: ['몇 다리 사이: 퍼니싱: 그레이 레이븐 인물', '퍼니싱: 그레이 레이븐의 두 인물을 골라 대화로 몇 다리를 거쳐 이어지는지 볼 수 있어요.'],
    tw: ['幾步之內：戰雙人物隔幾個人', '挑《戰雙帕彌什》裡的兩個人，看他們中間隔著幾個說過話的人。'] },
  table: { zh: ['战双人物元素表', '把《战双帕弥什》的剧情人物排成一张元素周期表。'],
    en: ['Punishing: Gray Raven Element Table', 'The story characters of Punishing: Gray Raven laid out like a periodic table.'],
    ja: ['パニシング：グレイレイヴン 元素表', '『パニシング：グレイレイヴン』の登場人物を元素周期表のように並べました。'],
    ko: ['퍼니싱: 그레이 레이븐 원소표', '퍼니싱: 그레이 레이븐의 등장인물을 원소 주기율표처럼 늘어놓았어요.'],
    tw: ['戰雙人物元素表', '把《戰雙帕彌什》的劇情人物排成一張元素週期表。'] },
  today: { zh: ['战双剧情里的今天', '《战双帕弥什》剧情里的今天发生过什么，只收正文写明月和日的事。'],
    en: ['Today in Punishing: Gray Raven', 'What happened on this day in the story of Punishing: Gray Raven. Only events with a stated month and day.'],
    ja: ['パニシング：グレイレイヴン 今日の出来事', '『パニシング：グレイレイヴン』の作中で今日何があったか。月日が明記された出来事だけを載せています。'],
    ko: ['퍼니싱: 그레이 레이븐 오늘의 사건', '퍼니싱: 그레이 레이븐 스토리에서 오늘 무슨 일이 있었는지. 본문에 월일이 나온 사건만 모았어요.'],
    tw: ['戰雙劇情裡的今天', '《戰雙帕彌什》劇情裡的今天發生過什麼，只收正文寫明月和日的事。'] },
};
export const HIDE = new Set(['swap']); // 工具页，要带着地点才能用，不让搜索引擎收
const NOJS = { zh: '这一页要打开 JavaScript 才能用。', en: 'This page needs JavaScript.', ja: 'このページを使うには JavaScript を有効にしてください。', ko: '이 페이지를 쓰려면 JavaScript를 켜 주세요.', tw: '這一頁要打開 JavaScript 才能用。' };
const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]), url = (home, g, p) => home + (g === 'zh' ? '' : g + '/') + (p && p + '/');
export const titleOf = (p, g) => p ? `${PAGES[p][g][0]} - ${BRAND[g]}` : `${BRAND[g]} - ${PAGES[p][g][0]}`;

// 把一页已经换好语言的网页补全。home 是正式网址的首页，p 是网页的文件夹，places 是地图页要列出来的地名
export function search(html, { home, base, g, p, places = [] }) {
  if (HIDE.has(p)) return html.replace('<title>', '<meta name="robots" content="noindex"><title>');
  if (!PAGES[p]) throw Error(`scripts/search.mjs 的 PAGES 里没有 ${p || '首页'} 这一页的标题和描述`);
  const [, desc] = PAGES[p][g], title = titleOf(p, g), at = url(home, g, p), pic = home + 'share.jpg', prop = (k, v) => `<meta property="og:${k}" content="${esc(v)}">`;
  // 谷歌按首页的 WebSite 认网站叫什么
  const site = p ? '' : `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@type': 'WebSite', name: BRAND[g], alternateName: ALSO.filter(n => n !== BRAND[g]), url: at, inLanguage: TAG[g][0], description: desc }).replaceAll('<', '\\u003c')}</script>`;
  const head = `<meta name="description" content="${esc(desc)}"><link rel="canonical" href="${at}">${prop('type', 'website')}${prop('site_name', BRAND[g])}${prop('title', title)}${prop('description', desc)}${prop('url', at)}${prop('locale', TAG[g][1])}${prop('image', pic)}${prop('image:width', '1200')}${prop('image:height', '630')}<meta name="twitter:card" content="summary_large_image">${site}<title>${esc(title)}</title>`;
  // 多数网页的内容要靠脚本画出来，不跑脚本的搜索引擎（和关了脚本的人）至少能看到这一页是什么、别的页在哪
  const links = Object.keys(PAGES).map(q => `<li><a href="${url(base, g, q)}">${esc(PAGES[q][g][0])}</a></li>`).join(''), spots = places.map(([id, name]) => `<li><a href="${url(base, g, p)}#${id}">${esc(name)}</a></li>`).join('');
  const plain = `<noscript><section><h2>${esc(title)}</h2><p>${esc(desc)}</p><p>${NOJS[g]}</p><ul>${links}</ul>${spots && `<ul>${spots}</ul>`}</section></noscript>`;
  return html.replace(/<title>[^<]*<\/title>/, () => head).replace('<link rel="icon" href="data:,">', `<link rel="icon" type="image/png" sizes="192x192" href="${base}app/icon-192.png">`).replace(/<script type="module"/, () => plain + '<script type="module"');
}
// 所有网页的清单，和告诉搜索引擎清单在哪的 robots.txt。robots.txt 只有放在域名最上层才有用
export function lists(out, home) {
  const alt = p => Object.keys(BRAND).map(g => `<xhtml:link rel="alternate" hreflang="${TAG[g][0]}" href="${url(home, g, p)}"/>`).join('') + `<xhtml:link rel="alternate" hreflang="x-default" href="${url(home, 'zh', p)}"/>`;
  fs.writeFileSync(path.join(out, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${Object.keys(PAGES).flatMap(p => Object.keys(BRAND).map(g => `<url><loc>${url(home, g, p)}</loc>${alt(p)}</url>`)).join('\n')}\n</urlset>\n`);
  fs.writeFileSync(path.join(out, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${home}sitemap.xml\n`);
}
