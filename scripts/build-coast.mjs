import { mkdirSync, writeFileSync } from 'node:fs';
import { areas } from '../coast/geo.js';
import { guides } from '../coast/guide.js';
import { ferryFacts } from '../coast/ferry.js';
import { tours } from '../coast/voyages.js';

const root = 'https://ship.sectools.tw/coast/';
const entries = Object.entries(areas);
const headline = {
  keelung: '基隆港船舶動態與靠離泊紀錄｜和平島、正濱漁港看船地圖',
  kaohsiung: '高雄港船舶動態與靠離泊紀錄｜旗津渡輪、駁二看船地圖',
  liuqiu: '小琉球船班與客船動態｜東港、鹽埔到白沙與大福的渡輪地圖',
};
const descriptions = {
  keelung:
    '在基隆港地圖看客船最新回報、客貨船靠離泊時間與港灣航線動畫。沿著正濱漁港色彩屋、和平島到海洋廣場，找出適合散步看船的角落。',
  kaohsiung:
    '查看高雄港客船位置與客貨船進出紀錄，跟著旗津渡口航線動畫認識港灣，從旗津海岸走訪駁二、愛河灣和高雄流行音樂中心。',
  liuqiu:
    '看東港、鹽埔與小琉球之間的客船位置、航速和最近回報時間。了解白沙觀光港、大福漁港的船班與航程，探索花瓶岩、東港和大鵬灣。',
  home: '免費探索台灣港口與離島航線。在互動地圖上看基隆港、高雄港、小琉球的客船動態和觀光航線，找渡輪船班、靠離泊紀錄和海邊散步景點。',
};
const paths = {
  up: 'M6 18 18 6M7 6h11v11',
  down: 'M5 9l7 7 7-7',
  right: 'M4 12h16m-7-7 7 7-7 7',
  info: 'M22 12a10 10 0 1 0-20 0 10 10 0 1 0 20 0M12 11v5m0-9v.4',
  reset: 'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0M12 1v5m0 12v5M1 12h5m12 0h5M13 12a1 1 0 1 1-2 0 1 1 0 1 1 2 0',
  plus: 'M5 12h14M12 5v14',
  minus: 'M5 12h14',
  waves: 'M2 8q2-8 10-3 8 5 10-3M2 15q2-8 10-3 8 5 10-3M2 22q2-8 10-3 8 5 10-3',
  signal:
    'M5 5a10 10 0 0 0 0 14M19 5a10 10 0 0 1 0 14M8 8a6 6 0 0 0 0 8M16 8a6 6 0 0 1 0 8M14 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  refresh: 'M20 11A8 8 0 1 0 18 18M20 5v6h-6',
  pin: 'M20 10q0 5-8 12-8-7-8-12a8 8 0 0 1 16 0M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  pause: 'M8 5v14M16 5v14',
  play: 'M6 4v16l13-8z',
};
function icon(id) {
  return `<svg class="icon ${id}" viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[id]}"/></svg>`;
}
function ext(item) {
  return `<a href="${item.url.replaceAll('&', '&amp;')}" target="_blank" rel="noopener">${item.name}${icon('up')}</a>`;
}
function nav(key, base) {
  return `<header class="bar glass">
 <a class="brand" href="${base}"><img src="${base}mark.svg" alt="" width="38" height="38">海港漫遊</a>
 <nav aria-label="切換海域">${entries.map(([k, a]) => `<a href="${base}${k}/"${k === key ? ' aria-current="page"' : ''}>${a.name}</a>`).join('')}</nav>
 <div class="links"><a href="https://sectools.tw/" target="_blank" rel="noopener">SecTools.tw ${icon('up')}</a>${key ? `<a class="help" href="#about" aria-label="關於船位與資料來源">${icon('info')}</a>` : ''}</div>
 </header>`;
}
function cards(base, except) {
  return `<div class="cards">${entries
    .filter(([k]) => k !== except)
    .map(
      ([k, a]) => `<a class="card" href="${base}${k}/">
 <img src="${base}${k}.svg" width="640" height="260" alt="${a.name}港景插畫">
 <div><small>${a.en}</small><h2>${a.name}${icon('right')}</h2><p>${guides[k].about}</p></div>
 </a>`,
    )
    .join('')}</div>`;
}
function landing() {
  return `<main class="landing">
 ${nav('', './')}
 <section class="wrap">
 <small>Taiwan &nbsp; / &nbsp; Harbor Guide</small>
 <h1>今天，去哪裡看船？</h1>
 <p>從港口到離島，在地圖上看客船動態，跟著觀光航線找下一個看海的地方。</p>
 ${cards('./')}
 <p class="explain">船位取自交通部 TDX，涵蓋範圍依客船訊號而定。每個海域另有三條觀光航線動畫，可自由切換。僅供旅遊參考。</p>
 </section>
 </main>`;
}
const osm =
  '<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a>';
function stage(key, area) {
  const ferry = key === 'liuqiu';
  return `<section class="stage" aria-label="${area.name}看船地圖" id="map">
 <div class="scene">
 <div id="chart" role="region" aria-label="互動地圖，拖曳或用方向鍵平移，加減號縮放，Home 還原" tabindex="0">
 <canvas id="cartography"></canvas><canvas id="motion"></canvas><div id="vessels"></div><div id="clearArea"></div>
 </div>
 ${nav(key, '../')}
 <div class="tools glass">
 <button id="closer" title="放大" aria-label="放大">${icon('plus')}</button>
 <button id="wider" title="縮小" aria-label="縮小">${icon('minus')}</button>
 <button id="center" title="還原地圖" aria-label="還原地圖">${icon('reset')}</button>
 </div>
 <div class="transport glass">
 <button id="toggle" aria-label="暫停動畫">${icon('pause')}${icon('play')}</button>
 <div><strong id="modeLabel">準備地圖中</strong><span id="modeInfo">讀取客船回報</span></div>
 <button id="speed" aria-label="變更動畫速度" hidden>1×</button>
 <button id="update" aria-label="重新整理船位" title="重新整理船位" hidden>${icon('refresh')}</button>
 </div>
 <span id="scale"></span><div class="credit">${osm} · <a href="#about">圖資</a></div>
 <p id="notice" role="status" hidden></p>
 <noscript>請開啟 JavaScript 查看互動地圖。<a href="#guide">查看旅遊指南</a></noscript>
 </div>
 <aside class="panel glass" aria-label="船隻與航線">
 <div class="hero"><img src="../${key}.svg" width="640" height="260" alt="">
 <div><small>${area.en} &nbsp; / &nbsp; TW</small><h1>${area.name}</h1></div>
 <a class="jump" href="#guide">${ferry ? '船班' : '靠離泊'}與景點 ${icon('down')}</a></div>
 <div role="group" aria-label="地圖模式" class="segments">
 <button id="live" aria-pressed="false">${icon('signal')}客船船位<span id="count"></span></button>
 <button id="tour" aria-pressed="false">${icon('waves')}航線漫遊</button>
 </div>
 <div class="status"><span id="message" role="status">正在查詢交通部 TDX…</span><button id="retry" title="重新查詢客船" aria-label="重新查詢客船">${icon('refresh')}</button></div>
 <div id="list"></div>
 <div id="selection" hidden></div>
 </aside>
 </section>`;
}
function schedule(key) {
  if (key === 'liuqiu')
    return `<section class="sheet">
 <small>Ferry guide</small><h2>小琉球船班與航程</h2>
 <div class="ferries">${ferryFacts.lines.map((l) => `<div><h3>${l.from.name} ⇄ ${l.to.name}</h3><p>${l.name} · 約 ${l.minutes} 分鐘</p></div>`).join('')}</div>
 <p>${ferryFacts.notes.join('')}</p><div class="resources">${ferryFacts.sources.slice(0, 2).map(ext).join('')}</div>
 </section>`;
  return `<section class="sheet">
 <small>Port calls</small><h2>${areas[key].name}客貨船靠離泊紀錄</h2>
 <p>臺灣港務公司提供收錄當時往前 24 小時的靠妥與離泊時間。紀錄無座標，僅列在下表。</p>
 <div class="rec-head"><div class="segments" id="filter" role="group" aria-label="篩選靠離泊紀錄">
 <button data-filter="" aria-pressed="true">全部</button><button data-filter="arrival" aria-pressed="false">靠泊</button><button data-filter="departure" aria-pressed="false">離泊</button></div>
 <span id="updated" role="status">讀取紀錄中…</span></div>
 <div class="records"><table><thead><tr><th>台灣時間</th><th>動態</th><th>船名</th><th>種類</th><th>前港 / 次港</th></tr></thead><tbody id="records"></tbody></table></div>
 <p class="fine" id="attribution"></p>
 <div class="resources">${ext({ name: areas[key].name + '開放資料', url: 'https://data.gov.tw/dataset/' + (key === 'keelung' ? '17017' : '16826') })} ${ext({ name: '政府資料開放授權條款第 1 版', url: 'https://data.gov.tw/license' })}</div></section>`;
}
function guide(key, area) {
  const g = guides[key];
  return `<div class="wrap" id="guide">
 ${schedule(key)}
 <section class="stops"><small>Along the coast</small><h2>${area.name}看海散步</h2><p>${g.about}</p>
 <div class="cards">${g.stops.map((p, i) => `<article class="sheet"><span>0${i + 1}</span><h3>${ext(p)}</h3><p>${p.text}</p><button data-stop="${i}">${icon('pin')}在地圖上看</button></article>`).join('')}</div>
 </section>
 <section class="sheet info" id="about">
 <small>About the map</small><h2>船是怎麼移動的？</h2>
 <h3>客船船位</h3>
 <p>顯示交通部航港局經 <a href="https://tdx.transportdata.tw/api-service/swagger/basic/38e6a4c2-5111-4449-8f37-6347caf4a7fc">交通部 TDX 船舶即時位置</a> 提供的部分客船。點船可看回報時間與航速，1 節約為每小時 1.852 公里。時間均為台灣時間。未收到回報時，附近仍可能有船。</p>
 <p>白點是最近回報位置。虛線接到依航速、航向推估的位置，最多推算 2 分鐘。停泊、航向不明或回報超過 5 分鐘時顯示原位，超過 30 分鐘就移除。關閉推估可只看回報位置。</p>
 <p>船位模式開啟時，每兩分鐘嘗試更新。三地共用瀏覽器快取，接近<a href="https://tdx.transportdata.tw/api-service/swagger/">訪客查詢上限</a>時會停止自動查詢。地圖僅供觀光，請勿用於航行或判斷是否趕得上船。</p>
 <h3>航線漫遊</h3>
 <p>${tours[key].map(([name]) => name).join('、')}是加速的觀光示意動畫，路徑與速度皆為設計效果。沒有近期航行回報時會先播放動畫，可隨時切換回客船船位。</p>
 <h3>地圖與旅遊資料</h3>
 <p>${osm} · <a href="https://openfreemap.org/">OpenFreeMap</a> · <a href="https://openmaptiles.org/">© OpenMapTiles</a> · <a href="../data/${key}.json" download>下載本站圖資</a>（<a href="https://opendatacommons.org/licenses/odbl/1-0/">ODbL 1.0</a>）</p>
 <div class="resources">${ext(g.official)}${key === 'liuqiu' ? ferryFacts.sources.slice(2, 5).map(ext).join('') : ''}</div>
 <a class="back" href="#map">回到${area.name}地圖 ↑</a>
 </section>
 <h2>繼續沿海旅行</h2>
 ${cards('../', key)}
 </div>`;
}
function page(key = '', area) {
  const url = root + (key ? key + '/' : ''),
    base = key ? '../' : './';
  const title =
    (headline[key] || '台灣看船地圖｜基隆港、高雄港與小琉球客船動態') + '｜海港漫遊 · SecTools.tw';
  const description = descriptions[key || 'home'];
  const image = root + (key || 'taiwan') + '.jpg';
  const ld = {
    '@context': 'https://schema.org',
    '@type': key ? 'WebPage' : 'CollectionPage',
    url,
    name: title,
    description,
    image,
    inLanguage: 'zh-Hant-TW',
    publisher: { '@type': 'Organization', name: 'SecTools.tw', url: 'https://sectools.tw/' },
    mainEntity: {
      '@type': 'ItemList',
      itemListElement: (key
        ? guides[key].stops
        : entries.map(([k, a]) => ({ name: a.name, url: root + k + '/' }))
      ).map(({ name, url }, i) => ({ '@type': 'ListItem', position: i + 1, name, url })),
    },
  };
  const dir = new URL('../coast/' + (key ? key + '/' : ''), import.meta.url);
  mkdirSync(dir, { recursive: true });
  writeFileSync(
    new URL('index.html', dir),
    `<!doctype html>
<html lang="zh-Hant-TW">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<meta name="description" content="${description}">
<meta name="theme-color" content="#bce6f5">
<link rel="canonical" href="${url}">
<link rel="icon" href="${base}mark.svg">
<link rel="stylesheet" href="${base}style.css?v=2">
<meta property="og:locale" content="zh_TW">
<meta property="og:type" content="website">
<meta property="og:site_name" content="海港漫遊 · SecTools.tw">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${description}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${image}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${area?.name || '台灣'}海岸與客輪插畫">
<meta name="twitter:card" content="summary_large_image">
<script type="application/ld+json">${JSON.stringify(ld)}</script>
<script type="module" src="${base}app.js"></script>
</head>
<body data-area="${key}">
${key ? '<main>' + stage(key, area) + guide(key, area) + '</main>' : landing()}
<footer class="wrap"><div><a href="${base}">海港漫遊</a> &nbsp; × &nbsp; <a href="https://sectools.tw/">SecTools.tw</a></div>
<a href="https://sectools.tw/tools?utm_source=ship&amp;utm_medium=referral&amp;utm_campaign=coast">探索 SecTools.tw 的免費線上工具 ${icon('up')}</a></footer>
</body>
</html>
`,
  );
}
page();
for (const [key, area] of entries) page(key, area);
