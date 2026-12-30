import { mkdirSync, writeFileSync } from 'node:fs';
import { SHIPS, TYPES, panorama as illustration, modelArt as model } from './fleet.js';
import { HISTORY } from './history.js';
import { equipmentFor, EQUIPMENT_SOURCES } from './equipment.js';
import { icon } from './icons.js';
import { equipmentIcon } from './ships/equipment-icons.mjs';

const out = new URL('./ships/', import.meta.url);
const site = 'https://ship.sectools.tw/';
const directory = site + 'ships/';
const publisher = { '@type': 'Organization', name: 'SecTools.tw', url: 'https://sectools.tw/' };
const supportedTypes = Object.keys(TYPES);
const vessels = (type) => SHIPS.filter((s) => s.type === type);
const byYear = (a, b) => HISTORY[a.id].year - HISTORY[b.id].year;
const roman = (ship) => ship.id[0].toUpperCase() + ship.id.slice(1);
const titleFor = (ship) => ship.name + TYPES[ship.type].name;
const linkFor = (ship) => ship.id + '.html';
const esc = (value) =>
  String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
const serial = (n) => String(n).padStart(2, '0');
const typeNotes = {
  DD: '從睦月的命名，到雪風改名丹陽，讀六艘驅逐艦在風浪之間的故事。',
  CL: '從十五萬人見證的下水典禮，到潛水員眼中的玻璃舷窗。',
  BB: '跟著金剛橫渡大洋，再翻到榛名與扶桑駛進馬公的那一頁。',
  CV: '鳳翔曾接送千人返鄉，赤城沉沒八十一年後，研究團隊也在海底拍下她的影像。',
};

const sorted = supportedTypes.flatMap((type) => vessels(type).sort(byYear));

function card(ship, compact = false) {
  const h = HISTORY[ship.id];
  const keywords = [TYPES[ship.type].name, ...equipmentFor(ship).map((e) => e.name)];
  return `<a class="card" href="${linkFor(ship)}"${compact ? '' : ` data-keywords="${esc(keywords.join(' '))}"`}>
    <div class="caption">
      <b>${ship.name}</b><span class="roman" lang="en">${roman(ship)}</span>
      <span class="year">${h.year} 年服役</span>
    </div>
    <img src="../${model(ship)}" width="780" height="260" alt="" loading="lazy" decoding="async">
    ${compact ? '' : `<div class="teaser">${icon('book')}${esc(h.event)}${icon('right')}</div>`}
  </a>`;
}

function catalogue() {
  const featured = SHIPS.find((s) => s.id === 'shimakaze');
  const years = SHIPS.map((s) => HISTORY[s.id].year);
  const links = supportedTypes
    .map((type) => `<a href="#${type}">${icon(type)}${TYPES[type].name}<span>${vessels(type).length}</span></a>`)
    .join('');
  return `<div class="cover">
      <div class="wrap">
        <img src="../${illustration(featured)}" width="1672" height="941" alt="驅逐艦島風航行插畫" fetchpriority="high">
        <div class="cover-copy">
          <div class="facts"><span class="tag">${SHIPS.length} 艘</span>服役年代 <span>${Math.min(...years)} – ${Math.max(...years)}</span></div>
          <h1>日本艦艇圖鑑</h1>
          <p>島風兩度駛向基斯卡島，蒼龍也曾停靠澎湖。從艦艇的航程，認識船上的裝備與日常。</p>
          <a class="primary" href="${linkFor(featured)}">${icon('book')}閱讀島風的故事${icon('arrow')}</a>
        </div>
      </div>
    </div>
    <div class="directory">
      <div class="wrap">
        <nav class="classes" aria-label="依艦種選讀">${links}</nav>
        <label class="search" hidden>
          <svg aria-hidden="true" class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg>
          <input type="search" aria-label="搜尋艦名、年份或裝備" placeholder="搜尋艦名、年份或裝備">
        </label>
      </div>
    </div>
    <div class="wrap groups">
      <div class="results" hidden>
        <span role="status"></span>
        <button type="button">${icon('cross')}清除搜尋</button>
      </div>
      ${supportedTypes
        .map(
          (type, i) => `<section id="${type}" class="group" tabindex="-1">
        <div class="group-title"><h2><span class="tag">${serial(i + 1)}</span>${TYPES[type].name}</h2><p>${typeNotes[type]}</p></div>
        <div class="grid">${vessels(type).sort(byYear).map((s) => card(s)).join('\n')}</div>
      </section>`,
        )
        .join('\n')}
    </div>`;
}

function equipmentCard({ name, text }) {
  const [label, href] = EQUIPMENT_SOURCES[name];
  return `<article class="note">
    <h3>${equipmentIcon(name)}${name}</h3>
    <p>${esc(text)}</p>
    <a class="source" href="${esc(href)}" aria-label="${name}資料來源，${label}">${icon('book')}${label}</a>
  </article>`;
}

function gallery(ship) {
  const large = illustration(ship) !== ship.art;
  return `<figure class="gallery" aria-label="${ship.name}遊戲美術">
        <input type="radio" name="view" id="painting" ${large ? 'checked' : ''}>
        <input type="radio" name="view" id="model" ${large ? '' : 'checked'}>
        <div class="plate${large ? '' : ' print'}">
          <img class="painting" src="../${illustration(ship)}" ${large ? 'width="1672" height="941" fetchpriority="high"' : 'width="619" height="304"'} alt="${titleFor(ship)}航行插畫">
          <img class="model" src="../${model(ship)}" width="780" height="260" alt="${titleFor(ship)}遊戲模型" ${large ? '' : 'fetchpriority="high"'}>
        </div>
        <figcaption>
          <label for="painting">${icon('camera')}航行插畫</label>
          <label for="model">${icon('ship')}遊戲模型</label>
        </figcaption>
      </figure>`;
}

function profile(ship) {
  const h = HISTORY[ship.id];
  const type = TYPES[ship.type].name;
  const [year, month] = h.date.split('.');
  const sisterLinks = vessels(ship.type)
    .filter((other) => other !== ship)
    .sort(byYear)
    .map((s) => card(s, true))
    .join('\n');
  const index = sorted.indexOf(ship);
  const previous = sorted[(index + sorted.length - 1) % sorted.length];
  const next = sorted[(index + 1) % sorted.length];
  return `<div class="wrap">
    <div class="path">
      <nav class="crumbs" aria-label="目前位置"><a href="index.html">艦艇圖鑑</a>${icon('right')}
        <a href="index.html#${ship.type}">${type}</a>${icon('right')}<span aria-current="page">${ship.name}</span>
      </nav>
      <nav class="pager" aria-label="逐艦閱讀">
        <a rel="prev" href="${linkFor(previous)}" aria-label="上一艘，${previous.name}">${icon('left')}<span>${previous.name}</span></a>
        ${serial(index + 1)} / ${SHIPS.length}
        <a rel="next" href="${linkFor(next)}" aria-label="下一艘，${next.name}"><span>${next.name}</span>${icon('right')}</a>
      </nav>
    </div>
    <article class="entry">
      <div class="intro">
        <div class="facts"><span class="tag">${icon(ship.type)}</span>日本${type}<span>${h.year} 年服役</span></div>
        <h1>${ship.name} <span class="roman" lang="en">${roman(ship)}</span></h1>
        <p>${esc(h.intro)}</p>
        <div class="actions">
          <a class="primary" href="../index.html?ship=${ship.id}&amp;mode=story">${icon('wheel')}在母港查看${ship.name}</a>
          ${ship.type === 'CV' ? `<a class="trial" href="../index.html?ship=${ship.id}&amp;mode=flight&amp;play">${icon('plane')}免費試飛 3 分鐘</a>` : ''}
        </div>
      </div>
      ${gallery(ship)}
      <section class="story">
        <div>
          <time datetime="${year}-${month}">${icon('history')}${year} 年 ${Number(month)} 月</time>
          <h2>${esc(h.event)}</h2>
        </div>
        <div>
          <p>${esc(h.story)}</p>
          <a href="${esc(h.source)}" class="source">${icon('book')}查閱史料 · ${esc(h.publisher)}</a>
        </div>
      </section>
    </article>
    <section class="notes">
      <div class="group-title">
        <h2>${icon('compass')}船舶裝備與生活</h2>
        <p>依${ship.name}艦歷選讀相關船舶常識，實際配備隨船型與年代而異。</p>
      </div>
      <div class="grid">${equipmentFor(ship).map(equipmentCard).join('\n')}</div>
    </section>
    <section class="related">
      <div class="group-title"><h2>更多${type}</h2><a href="index.html#${ship.type}">回艦艇圖鑑 ${icon('arrow')}</a></div>
      <div class="grid">${sisterLinks}</div>
    </section>
    </div>`;
}

function documentFor(ship) {
  const h = ship && HISTORY[ship.id];
  const name = ship ? titleFor(ship) : '日本艦艇圖鑑';
  const title = ship
    ? `${name}（${roman(ship)}）｜${h.event}、船舶裝備與艦歷｜蒼海艦誌`
    : `日本艦艇圖鑑｜${SHIPS.length} 艘驅逐艦、巡洋艦、戰艦與航空母艦｜蒼海艦誌`;
  const description = ship
    ? `${h.intro}讀「${h.event}」，認識${equipmentFor(ship)
        .map(({ name }) => name)
        .join('、')}，也可以回到蒼海艦誌的遊戲母港查看${ship.name}。`
    : `蒼海艦誌收錄 ${SHIPS.length} 艘日本艦艇的插畫、服役年份、艦歷故事和船舶裝備介紹。依艦種選讀島風、雪風、金剛、大和、赤城等艦的歷史，附史料和博物館連結。`;
  const url = directory + (ship ? linkFor(ship) : '');
  const image = site + (ship ? illustration(ship) : 'art/panorama/shimakaze.webp');
  const crumbs = [
    ['蒼海艦誌', site],
    ['艦艇圖鑑', directory],
  ];
  if (ship) crumbs.push([TYPES[ship.type].name, directory + '#' + ship.type], [ship.name, url]);
  const data = {
    '@context': 'https://schema.org',
    '@type': ship ? 'WebPage' : 'CollectionPage',
    name,
    url,
    description,
    image,
    inLanguage: 'zh-Hant-TW',
    publisher,
    breadcrumb: {
      '@type': 'BreadcrumbList',
      itemListElement: crumbs.map(([name, item], i) => ({
        '@type': 'ListItem',
        position: i + 1,
        name,
        item,
      })),
    },
    ...(ship
      ? { citation: [h.source, ...new Set(equipmentFor(ship).map((e) => EQUIPMENT_SOURCES[e.name][1]))] }
      : {
          mainEntity: {
            '@type': 'ItemList',
            itemListElement: sorted.map((s, i) => ({
              '@type': 'ListItem',
              position: i + 1,
              name: titleFor(s),
              url: directory + linkFor(s),
            })),
          },
        }),
  };
  return `<!DOCTYPE html>
<html lang="zh-Hant-TW">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}">
  <meta name="theme-color" content="#f3f8fc">
  <meta name="robots" content="index,follow,max-image-preview:large">
  <link rel="canonical" href="${url}">
  <link rel="icon" href="../art/marque.svg">
  <link rel="stylesheet" href="catalogue.css?v=sea2">
  ${ship ? '' : '<script defer src="search.js"></script>'}
  <meta property="og:locale" content="zh_TW">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="蒼海艦誌 · SecTools.tw">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(description)}">
  <meta property="og:url" content="${url}">
  <meta property="og:image" content="${image}">
  <meta property="og:image:alt" content="${ship ? name : '島風'}航行插畫">
  <meta name="twitter:card" content="summary_large_image">
  <script type="application/ld+json">${JSON.stringify(data).replaceAll('<', '\\u003c')}</script>
</head>
<body id="top">
  <header>
    <div class="wrap">
      <a class="brand" href="../index.html">
        <img src="../art/marque.svg" width="52" height="52" alt="">
        <span>蒼海艦誌<small lang="en">FLEET CHRONICLES</small></span>
      </a>
      <nav aria-label="主選單">
        <a href="../index.html">母港</a>
        <a href="index.html" aria-current="${ship ? 'location' : 'page'}">艦艇圖鑑</a>
        <a href="../defense/air/">海軍航空史</a>
        <a href="../coast/">港灣看船</a>
      </nav>
      <a class="publisher" href="https://sectools.tw/">SecTools.tw</a>
    </div>
  </header>
  <main>${ship ? profile(ship) : catalogue()}</main>
  <footer>
    <div class="wrap">
      <span>蒼海艦誌 · <a href="https://sectools.tw/">SecTools.tw</a></span>
      <a href="../defense/air/">海軍航空史</a>
      <a href="../coast/">港灣看船</a>
      <a href="#top">回頁首 ${icon('down')}</a>
    </div>
  </footer>
</body>
</html>
`.replace(/^ +\n/gm, '');
}

mkdirSync(out, { recursive: true });
writeFileSync(new URL('index.html', out), documentFor());
for (const ship of SHIPS) writeFileSync(new URL(linkFor(ship), out), documentFor(ship));
