import { mkdirSync, writeFileSync } from 'node:fs';
import { areas } from '../coast/geo.js';
import { guides } from '../coast/guide.js';
import { ferryFacts } from '../coast/ferry.js';
import { tours } from '../coast/voyages.js';
import { walks } from '../coast/walks.js';
import { stopAt, spotUrl, mapLink } from '../coast/trip.js';
import { paintings } from '../coast/paintings.js';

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
  left: 'm14 5-7 7 7 7',
  next: 'm10 5 7 7-7 7',
  mail: 'M2 5h20v14H2ZM2 6l10 7L22 6M2 19l7-8m6 0 7 8',
  save: 'M6 4q0-2 2-2h8q2 0 2 2v17l-6-4-6 4z',
  sun: 'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 1v2m0 18v2M1 12h2m18 0h2M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2',
  moon: 'M20.8 14A9 9 0 0 1 10 3.2a9.25 9.25 0 1 0 10.8 10.8z',
  close: 'm6 6 12 12m0-12L6 18',
  photo: 'M2 9q0-2 2-2h3l2-3h6l2 3h3q2 0 2 2v9q0 2-2 2H4q-2 0-2-2ZM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  book: 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
  link: 'm10 14 4-4m-1-4 2-2a4.2 4.2 0 1 1 6 6l-4 4q-2 2-5 1M11 18l-2 2a4.2 4.2 0 1 1-6-6l4-4q2-2 5-1',
  download: 'M12 2v13m-5-5 5 5 5-5M3 15v5h18v-5',
  ship: 'M5 12V6h14v6M9 6V3h6v3M5 18l-3-5 10-4 10 4-3 5M2 20q2 2 5 0 2 2 5 0 2 2 5 0 3 2 5 0',
  search: 'M17 10A7 7 0 1 1 3 10a7 7 0 1 1 14 0m-2 5 6 6',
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
  return `<a href="${item.url.replaceAll('&', '&amp;')}" target="_blank" rel="noopener">${item.name}</a>`;
}
function nav(key, base, walk = false) {
  return `<header class="bar glass">
 <a class="brand" href="${base}"><img src="${base}mark.svg?v=4" alt="" width="38" height="38">海港漫遊</a>
 <nav aria-label="切換海域">${entries.map(([k, a]) => `<a href="${base}${k}/"${k === key ? ' aria-current="page"' : ''}>${a.name}</a>`).join('')}</nav>
 <div class="links"><button id="myPlan" aria-haspopup="dialog">${icon('save')}<span>我的行程</span><b id="planCount"></b></button><a href="https://sectools.tw/" target="_blank" rel="noopener">SecTools.tw</a>${key && !walk ? `<a class="help" href="#about" aria-label="關於船位與資料來源">${icon('info')}</a>` : ''}</div>
 </header>`;
}
function cards(base, except) {
  return `<div class="cards">${entries
    .filter(([k]) => k !== except)
    .map(
      ([k, a]) => `<a class="card" href="${base}${k}/">
 <img src="${base}scenes/${k}-shore.webp" loading="lazy" width="1120" height="591" alt="${a.name}港景插畫">
 <div><small>${a.en}</small><h2>${a.name}${icon('right')}</h2><p>${guides[k].about}</p></div>
 </a>`,
    )
    .join('')}</div>`;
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
 <button id="dusk" title="黃昏地圖" aria-pressed="false" aria-label="黃昏地圖">${icon('moon')}${icon('sun')}</button>
 <button id="pins" title="顯示景點" aria-pressed="true" aria-label="顯示景點">${icon('pin')}</button>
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
 <div class="hero"><img src="../scenes/${key}-shore.webp" width="1120" height="591" alt="">
 <div><small>${area.en} &nbsp; / &nbsp; TW</small><h1>${area.name}</h1></div>
 <a class="jump" href="#guide">${ferry ? '船班' : '靠離泊'}與景點 ${icon('down')}</a></div>
 <div role="group" aria-label="地圖模式" class="segments">
 <button id="live" aria-pressed="false">${icon('signal')}客船船位<span id="count"></span></button>
 <button id="tour" aria-pressed="false">${icon('waves')}航線漫遊</button>
 <button id="places" aria-pressed="false">${icon('pin')}景點</button>
 </div>
 <div class="status"><span id="message" role="status">正在查詢交通部 TDX…</span><button id="retry" title="重新查詢客船" aria-label="重新查詢客船">${icon('refresh')}</button></div>
 <div id="list"></div>
 <div id="sights" hidden>
 ${guides[key].stops.map((p, i) => `<button class="item sight" data-spot="${i}" aria-pressed="false"><span>${i + 1}</span><div><strong>${p.name}</strong><span>${p.text}</span></div><i>›</i></button>`).join('')}
 </div>
 <div id="selection" hidden>
 <div class="vesselDetails">
 <div class="routeName"><strong id="boatName"></strong><b id="shipKind"></b></div>
 <span id="report"></span>
 <div class="hullInfo"><span id="hullNote"></span><a id="profileSource" target="_blank" rel="noopener" hidden>來源</a></div>
 </div>
 <div class="vesselActions">
 <button id="inspect" title="放大並跟隨這艘船">${icon('search')}<span>近看</span></button>
 <button id="follow" aria-pressed="false">${icon('reset')}<span>跟船</span></button>
 </div>
 </div>
 <section id="spotCard" hidden>
 <button id="closeSpot" aria-label="關閉景點介紹">${icon('close')}</button>
 <img id="spotArt" width="450" height="220" alt="">
 <strong id="spotName"></strong><p id="spotText"></p>
 <div class="spotActions"><a id="spotWalk">閱讀攻略 ${icon('right')}</a>${bookmark('')}</div>
 </section>
 <a class="walkJump" href="walk/">${icon('book')}${area.name}一日遊攻略 ${icon('right')}</a>
 </aside>
 </section>`;
}
function schedule(key) {
  if (key === 'liuqiu')
    return `<section class="sheet">
 <small>Ferry guide</small><h2>小琉球船班與航程</h2>
 <div class="ferries">${ferryFacts.lines.map((l, i) => `<div><h3>${l.from.name} ⇄ ${l.to.name}</h3><p>${l.name} · 約 ${l.minutes} 分鐘</p><button data-route="${i}">${icon('play')} 看航線示意</button></div>`).join('')}</div>
 <p>${ferryFacts.notes.join('')}</p><div class="resources">${ferryFacts.sources.slice(0, 2).map(ext).join('')}</div>
 </section>`;
  return `<section class="sheet">
 <small>Port calls</small><h2>${areas[key].name}客貨船靠離泊紀錄</h2>
 <p>臺灣港務公司提供收錄當時往前 24 小時的靠妥與離泊時間。紀錄無座標，僅列在下表。</p>
 <div class="rec-head"><div class="segments" id="filter" role="group" aria-label="篩選靠離泊紀錄">
 <button data-filter="" aria-pressed="true">全部</button><button data-filter="arrival" aria-pressed="false">靠泊</button><button data-filter="departure" aria-pressed="false">離泊</button></div>
 <span id="updated" role="status">讀取紀錄中…</span></div>
 <div class="findCalls"><label>${icon('search')}<input type="search" id="query" autocomplete="off" aria-label="搜尋船名、船種或港口" placeholder="搜尋船名、船種或港口"></label><output id="found" for="query"></output></div>
 <div class="records"><table><thead><tr><th>台灣時間</th><th>動態</th><th>船名</th><th>種類</th><th>前港 / 次港</th></tr></thead><tbody id="records"></tbody></table></div>
 <p class="fine" id="attribution"></p>
 <div class="resources">${ext({ name: areas[key].name + '開放資料', url: 'https://data.gov.tw/dataset/' + (key === 'keelung' ? '17017' : '16826') })} ${ext({ name: '政府資料開放授權條款第 1 版', url: 'https://data.gov.tw/license' })}</div></section>`;
}
function guide(key, area) {
  const g = guides[key];
  return `<div class="wrap" id="guide">
 ${crumbs(key, false, '../')}
 ${schedule(key)}
 <section class="stops"><small>Along the coast</small><h2>${area.name}看海散步</h2><p>${g.about}</p>
 <div class="cards">${g.stops.map((p, i) => `<article class="sheet"><img src="../spots/${stopAt(key, i).id}.svg" loading="lazy" alt="${p.name}插畫" width="450" height="220"><span>0${i + 1}</span><h3>${ext(p)}</h3><p>${p.text}</p><div class="spotActions"><button data-stop="${i}">${icon('pin')}在地圖上看</button>${bookmark(stopAt(key, i).id)}</div></article>`).join('')}</div>
 <a class="itinerary" href="walk/"><div><small>一日遊路線</small><h3>${walks[key].title}</h3></div><span>交通與拍照攻略 ${icon('right')}</span></a>
 </section>
 <section class="sheet info" id="about">
 <small>About the map</small><h2>船是怎麼移動的？</h2>
 <h3>客船船位</h3>
 <p>顯示交通部航港局經 <a href="https://tdx.transportdata.tw/api-service/swagger/basic/38e6a4c2-5111-4449-8f37-6347caf4a7fc">交通部 TDX 船舶即時位置</a> 提供的部分客船。點船可看回報時間與航速，1 節約為每小時 1.852 公里。時間均為台灣時間。未收到回報時，附近仍可能有船。</p>
 <p>白點是最近回報位置。虛線接到依航速、航向推估的位置，最多推算 2 分鐘。停泊、航向不明或回報超過 5 分鐘時顯示原位，超過 30 分鐘就移除。關閉推估可只看回報位置。</p>
 <h3>怎麼看船型和尾浪？</h3>
 <p>船隻密集時可點船數展開。選一艘船，按「近看」放大甲板、艙窗和尾浪。停泊或航向不明時，放大的船型會顯示在定位點上方。近看時，觀光動畫會放慢，方便觀察船身。「跟船」會讓鏡頭隨船移動，拖曳地圖可停止跟隨。黃昏配色可以隨時切換，與當地天色無關。</p>
 <p>船型依中英文船名比對<a href="https://www.motcmpb.gov.tw/PassengerShip?NodeId=610&amp;SiteId=1" target="_blank" rel="noopener">航港局客船名錄</a>和船公司資料，比對不到時顯示一般客船。船身為放大示意，顏色用來區分航線或船隻。航行時船頭依對地航向顯示，停泊或缺少航向時僅展示外觀。浪花隨航速和船型變化，無法用來判斷實際海況。</p>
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
function bookmark(id) {
  return `<button class="bookmark" data-save="${id}" aria-pressed="false">${icon('save')}<span>加入行程</span></button>`;
}
function plan(base) {
  return `<dialog id="plan" aria-labelledby="planTitle" class="glass">
 <button id="planClose" aria-label="關閉行程">${icon('close')}</button>
 <small>My itinerary</small><h2 id="planTitle">我的海港行程</h2><p id="planHint"></p>
 <div id="planEmpty">${entries.map(([k, a]) => `<a href="${base}${k}/walk/"><img src="${base}scenes/${k}-shore.webp" width="1120" height="591" alt="" loading="lazy">${a.name}一日遊 ${icon('right')}</a>`).join('')}</div>
 <ol id="planList"></ol>
 <button id="addShared" class="primary" hidden>${icon('plus')}加入我的行程</button>
 <div id="tripActions"><button id="copyPlan" class="primary">${icon('link')}複製行程連結</button><button id="downloadPlan" class="secondary">${icon('download')}下載行程圖</button></div>
 <p id="planMsg" role="status"></p>
 <input aria-label="行程連結" id="shareUrl" readonly hidden>
 </dialog><div id="savedNotice" class="sr-only" role="status"></div>`;
}
function travelTools(base, area = 'home') {
  const choices = [
    ['photo', '出發前看海景', '用即時影像看看各地的天空與海面。', '2894'],
    ['calendar', '查下一個連假', '對照放假日期，安排適合的旅行天數。', '1815'],
    ['fare', '估算計程車費', '從車站到碼頭，先估算一趟的交通費。', '1896'],
  ];
  return `<section class="travelTools wrap"><small>SecTools.tw &nbsp; / &nbsp; Travel tools</small>
 <h2>出發前的旅行工具</h2><div>${choices.map(([ic, title, text, id]) => `<a href="https://sectools.tw/archives/${id}?utm_source=ship&amp;utm_medium=referral&amp;utm_campaign=coast&amp;utm_content=${area}" target="_blank" rel="noopener"><img src="${base}stickers/${ic}.svg" alt="" loading="lazy" width="120" height="120"><div><strong>${title}</strong><p>${text}</p></div></a>`).join('')}</div></section>`;
}
const nicknames = { keelung: '山城與漁港', kaohsiung: '渡輪與燈海', liuqiu: '珊瑚島之旅' };
function seal(key, base) {
  return `<img class="postmark" src="${base}seals/${key}.svg" width="480" height="480" alt="">`;
}
function switcher() {
  return `<div class="switcher">
 <button data-step="-1" aria-label="上一幅海景">${icon('left')}</button>
 <span class="paintingName" aria-live="polite">${paintings[0].caption}</span>
 <button data-step="1" aria-label="下一幅海景">${icon('next')}</button></div>`;
}
function landing() {
  const first = paintings[0];
  return `<main class="landing">
 <section class="panorama" data-port="${first.key}">
 <div class="bay">
 <img id="painting" width="2041" height="770" fetchpriority="high" src="./scenes/${first.key}.webp" alt="${first.alt}">
 <canvas id="surf" width="2041" height="770" aria-hidden="true"></canvas>
 </div>
 ${nav('', './')}
 <div class="wrap welcome">
 <small>${icon('waves')} Taiwan Harbor Guide</small>
 <h1>今天，去哪裡<em>看船</em>？</h1>
 <p>看渡輪穿過港灣，沿著海岸慢慢走。<br>打開台灣看船地圖，安排一趟海邊小旅行。</p>
 <div class="introActions"><a id="portLink" class="primary" href="./${first.key}/">${icon('ship')} <span>${first.link}</span></a><a class="secondary" href="#explore">挑選海域 ${icon('down')}</a></div>
 </div>
 <div class="artControls" hidden>${switcher()}<button id="viewPrint" aria-haspopup="dialog">${icon('mail')}明信片</button></div>
 </section>
 <dialog id="gallery" aria-label="港灣明信片">
 <button id="closePrint" aria-label="關閉明信片">${icon('close')}</button>
 <div class="printFrame"></div>
 <div class="artControls">${switcher()}<button id="savePrint">${icon('download')}下載明信片</button></div>
 <p id="printStatus" role="status"></p>
 </dialog>
 <section id="explore" class="wrap">
 <div class="portsTitle"><h2>探索海域</h2><p>點選港口看船，或從一日遊開始規劃。</p></div>
 <div class="destinations">${entries
   .map(
     ([k, a]) => `<article>
 <a class="cover" href="${k}/"><img class="placeView" src="scenes/${k}-shore.webp" alt="${a.name}的海岸風景" width="1120" height="591">
 <div class="titleRow"><div><small>${a.en}</small><h3>${a.name}${icon('right')}</h3></div>${seal(k, '')}</div>
 <p>${guides[k].about}</p></a>
 <a class="readWalk" href="${k}/walk/">${icon('book')}${nicknames[k]} · 一日遊攻略 ${icon('right')}</a>
 </article>`,
   )
   .join('')}</div>
 <div class="learn sheet"><div><small>Map guide</small><h2>船在哪裡？</h2></div>
 <div><h3>看客船動態</h3><p>點船可看交通部 TDX 提供的回報時間與航速。虛線表示最多兩分鐘的推估路徑，按「跟船」可讓鏡頭跟著移動。</p></div>
 <div><h3>漫遊九條航線</h3><p>沒有近期航行回報時，先欣賞觀光示意動畫。切換黃昏海景，再把想去的景點存進行程，分享給同行的朋友。</p></div></div>
 </section></main>`;
}
function crumbs(key, walk, base) {
  return `<div class="trail"><a href="${base}">海港漫遊</a><span>›</span>${walk ? `<a href="../">${areas[key].name}地圖</a><span>›</span>一日遊攻略` : areas[key].name + '地圖'}</div>`;
}
function itinerary(key, area) {
  const w = walks[key];
  const spots = w.legs.map((_, i) => stopAt(key, i));
  return `<main class="walk">
 ${nav(key, '../../', true)}
 <div class="wrap">
 ${crumbs(key, true, '../../')}
 <section class="walkCover"><div class="walkPicture"><img src="../../scenes/${key}-shore.webp" alt="${area.name}海岸插畫" fetchpriority="high" width="1120" height="591">${seal(key, '../../')}</div>
 <div class="walkIntro"><small>${area.en} &nbsp; / &nbsp; 一日遊</small><h1>${w.title.replace('，', '，<wbr>')}</h1>
 <p>${w.intro}</p>
 <div class="introActions"><button class="primary" data-add-area="${key}">${icon('save')}<span>整條路線加入行程</span></button><a class="secondary" href="../">${icon('ship')} 看船地圖</a></div></div>
 </section>
 <div class="ribbon">${spots.map((s, i) => `<a href="#${s.id}"><b>0${i + 1}</b><span>${s.name}</span></a>`).join('')}</div>
 <div class="notebook">
 <aside><small>Getting there</small><h2>交通與出發點</h2><p>${w.access}</p>
 <a class="back" href="../#guide">${key === 'liuqiu' ? '查東港與鹽埔船班' : '看' + area.name + '靠離泊紀錄'} ${icon('right')}</a>
 </aside>
 <div class="chapters">${w.legs
   .map((leg, i) => {
     const p = spots[i];
     return `<section class="leg sheet" id="${p.id}">
   <img class="vignette" loading="lazy" src="../../spots/${p.id}.svg" alt="${p.name}風景插畫" width="450" height="220">
   <div class="legHeader"><small>0${i + 1} &nbsp; / &nbsp; ${leg.period}</small>${bookmark(p.id)}</div>
   <h2>${p.name}</h2><p>${leg.story}</p>
   <div class="lens">${icon('photo')}<p><strong>拍照角度</strong> ${leg.tip}</p></div>
   <h3>${i === 2 ? '回程安排' : '前往' + spots[i + 1].name}</h3><p>${leg.next}</p>
   <div class="resources">
   <a href="../../${spotUrl(p)}">${icon('pin')}在看船地圖上找</a>${ext({ name: 'Google 地圖', url: mapLink(p) })}${ext({ name: '景點資訊', url: p.url })}
   </div></section>`;
   })
   .join('')}
 <section class="questions"><h2>常見問題</h2>
 ${w.faq.map((f) => `<details><summary>${f.q}</summary><p>${f.a}</p></details>`).join('')}
 </section>
 <section class="sources"><h3>出發前再確認</h3><p>班次、開放時間和入園安排可能調整，行前請以各單位公告為準。</p>
 <div class="resources">${w.sources.map(ext).join('')}</div></section>
 </div></div>
 <div class="otherWalks">${entries
   .filter(([k]) => key !== k)
   .map(
     ([k, a]) =>
       `<a href="../../${k}/walk/"><img loading="lazy" src="../../scenes/${k}-shore.webp" width="1120" height="591" alt=""><span>${a.name}一日遊</span>${icon('right')}</a>`,
   )
   .join('')}</div>
 </div>
 </main>`;
}
function page(key = '', area, walk = false) {
  const section = key ? key + '/' : '';
  const path = section + (walk ? 'walk/' : '');
  const url = root + path,
    base = walk ? '../../' : key ? '../' : './';
  const title =
    (walk ? walks[key].seoTitle : headline[key] || '台灣看船地圖｜基隆港、高雄港與小琉球客船動態') +
    '｜海港漫遊 · SecTools.tw';
  const description = walk ? walks[key].description : descriptions[key || 'home'];
  const image = root + (key || 'taiwan') + (walk ? '-walk' : '') + '.jpg';
  const ld = {
    '@context': 'https://schema.org',
    '@type': walk ? 'Article' : key ? 'WebPage' : 'CollectionPage',
    url,
    name: title,
    description,
    image,
    inLanguage: 'zh-Hant-TW',
    publisher: { '@type': 'Organization', name: 'SecTools.tw', url: 'https://sectools.tw/' },
    isPartOf: { '@type': 'WebSite', name: '海港漫遊', url: root },
  };
  if (key) {
    const trail = [
      ['海港漫遊', root],
      [area.name + '地圖', root + section],
    ];
    if (walk) trail.push(['一日遊攻略', url]);
    ld.breadcrumb = {
      '@type': 'BreadcrumbList',
      itemListElement: trail.map(([name, item], i) => ({ '@type': 'ListItem', position: i + 1, name, item })),
    };
    const attractions = guides[key].stops.map((p, i) => ({
      '@type': 'TouristAttraction',
      name: p.name,
      url: root + section + 'walk/#' + stopAt(key, i).id,
      geo: { '@type': 'GeoCoordinates', latitude: p.lat, longitude: p.lon },
    }));
    if (walk) {
      ld.headline = walks[key].title;
      ld.author = ld.publisher;
      ld.about = attractions;
      ld.mainEntityOfPage = { '@type': 'WebPage', url, '@id': url, breadcrumb: ld.breadcrumb };
      delete ld.breadcrumb;
    } else {
      ld.mainEntity = { '@type': 'Map', name: area.name + '客船動態與景點地圖', url, about: attractions };
      ld.relatedLink = root + section + 'walk/';
    }
  } else
    ld.mainEntity = {
      '@type': 'ItemList',
      itemListElement: entries.map(([k, a], i) => ({
        '@type': 'ListItem',
        position: i + 1,
        name: a.name,
        url: root + k + '/',
      })),
    };
  const dir = new URL('../coast/' + path, import.meta.url);
  mkdirSync(dir, { recursive: true });
  const body = walk
    ? itinerary(key, area)
    : key
      ? '<main>' + stage(key, area) + guide(key, area) + '</main>'
      : landing();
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
<link rel="icon" href="${base}mark.svg?v=4">
<link rel="stylesheet" href="${base}style.css?v=5">
<link rel="stylesheet" href="${base}travel.css?v=5">
<link rel="stylesheet" href="${base}ticket.css?v=4">
${key ? '' : '<link rel="stylesheet" href="./gallery.css?v=4">'}
<meta property="og:locale" content="zh_TW">
<meta property="og:type" content="${walk ? 'article' : 'website'}">
<meta property="og:site_name" content="海港漫遊 · SecTools.tw">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${description}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${image}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${area?.name || '台灣'}${walk ? '一日遊景點插畫' : '海岸與客輪插畫'}">
<meta name="twitter:card" content="summary_large_image">
<script type="application/ld+json">${JSON.stringify(ld).replaceAll('<', '\\u003c')}</script>
<script type="module" src="${base}app.js?v=5"></script>
${key ? '' : '<script type="module" src="./gallery.js?v=5"></script>'}
</head>
<body data-area="${key}" data-view="${walk ? 'walk' : key ? 'map' : 'home'}">
${body}
${travelTools(base, key || 'home')}
<footer class="wrap"><div><a href="${base}">海港漫遊</a> &nbsp; × &nbsp; <a href="https://sectools.tw/">SecTools.tw</a></div>
<a href="https://sectools.tw/tools?utm_source=ship&amp;utm_medium=referral&amp;utm_campaign=coast">探索 SecTools.tw 的免費線上工具</a></footer>
${plan(base)}
</body>
</html>
`,
  );
}
page();
for (const [key, area] of entries) {
  page(key, area);
  page(key, area, true);
}
