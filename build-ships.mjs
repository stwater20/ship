import { mkdirSync, writeFileSync } from 'node:fs';
import { SHIPS, TYPES } from './fleet.js';
import { HISTORY } from './history.js';
import { equipmentFor, EQUIPMENT_SOURCES } from './equipment.js';
import { icon } from './icons.js';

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
const shipIndex = (s) => serial(SHIPS.indexOf(s) + 1);
const typeNotes = {
  DD: '從睦月的命名，到雪風改名丹陽，讀六艘驅逐艦在風浪之間的故事。',
  CL: '從十五萬人見證的下水典禮，到潛水員眼中的玻璃舷窗。',
  BB: '跟著金剛橫渡大洋，再翻到榛名與扶桑駛進馬公的那一頁。',
  CV: '鳳翔曾接送千人返鄉，赤城沉沒八十一年後，研究團隊也在海底拍下她的影像。',
};

function card(ship) {
  const h = HISTORY[ship.id];
  return `<a class="card glass" href="${linkFor(ship)}">
    <img src="../${ship.art}" width="619" height="304" alt="" loading="lazy" decoding="async">
    <div class="caption">
      <span class="card-name ink">${ship.name}</span>
      <span class="card-info"><span class="roman" lang="en">${roman(ship)}</span><span>${h.year} 年服役</span></span>
      ${icon('arrow')}
    </div>
  </a>`;
}

function catalogue() {
  const links = supportedTypes
    .map((type) => `<a href="#${type}">${icon(type)}${TYPES[type].name}</a>`)
    .join('');
  return `<div class="cover">
      <img src="../art/DD.webp" width="1921" height="819" alt="島風駛過富士山前的浪花，蒼海艦誌插畫" fetchpriority="high">
      <div class="cover-copy">
        <span class="eyebrow" lang="en">Fleet Chronicles · 01 – ${SHIPS.length}</span>
        <h1>日本艦艇圖鑑</h1>
        <p>島風兩度駛向基斯卡島，蒼龍也曾停靠澎湖。從這 ${SHIPS.length} 艘船的故事，認識海上的航行裝備與日常。</p>
      </div>
    </div>
    <nav class="classes glass" aria-label="依艦種選讀">${links}</nav>
    <div class="groups">${supportedTypes
      .map(
        (type, i) => `<section id="${type}" class="group">
        <div class="group-title"><h2><span class="stamp">${serial(i + 1)}</span>${TYPES[type].name}</h2><p>${typeNotes[type]}</p></div>
        <div class="grid">${vessels(type).sort(byYear).map(card).join('\n')}</div>
      </section>`,
      )
      .join('\n')}
    </div>`;
}

function equipmentCard({ name, text }, i) {
  const [label, href] = EQUIPMENT_SOURCES[name];
  return `<article class="note">
    <h3><span>${serial(i + 1)}</span>${name}</h3>
    <p>${esc(text)}</p>
    <a class="source" href="${esc(href)}" aria-label="${name}資料來源，${label}">${label}<span aria-hidden="true"> ↗</span></a>
  </article>`;
}

function profile(ship) {
  const h = HISTORY[ship.id];
  const type = TYPES[ship.type].name;
  const [year, month] = h.date.split('.');
  const sisterLinks = vessels(ship.type)
    .filter((other) => other !== ship)
    .sort(byYear)
    .map(card)
    .join('\n');
  return `<nav class="crumbs" aria-label="目前位置"><a href="index.html">艦艇圖鑑</a>${icon('right')}
      <a href="index.html#${ship.type}">${type}</a>${icon('right')}<span aria-current="page">${ship.name}</span>
    </nav>
    <article class="entry glass">
      <div class="intro">
        <div class="facts">${icon(ship.type)}日本${type}<span></span>${h.year} 年服役</div>
        <h1 class="ink">${ship.name} <span class="roman" lang="en">${roman(ship)}</span></h1>
        <p>${esc(h.intro)}</p>
        <a class="primary" href="../index.html?ship=${ship.id}&amp;mode=story">${icon('wheel')}在母港查看${ship.name}${icon('arrow')}</a>
${ship.type === 'CV' ? `        <a class="source trial-link" href="../index.html?ship=${ship.id}&amp;mode=flight&amp;play">${icon('plane')} 免費試飛 3 分鐘 ${icon('arrow')}</a>` : ''}
      </div>
      <figure>
        <img src="../${ship.art}" width="619" height="304" alt="${titleFor(ship)}航行插畫" fetchpriority="high">
        <figcaption><span>圖版 ${shipIndex(ship)} ／ ${SHIPS.length}</span>蒼海艦誌 · 遊戲插畫</figcaption>
      </figure>
      <section class="story">
        <div>
          <time datetime="${year}-${month}">${year} 年 ${Number(month)} 月</time>
          <h2>${esc(h.event)}</h2>
        </div>
        <div>
          <p>${esc(h.story)}</p>
          <a href="${esc(h.source)}" class="source">${icon('book')}查閱史料 · ${esc(h.publisher)}<span aria-hidden="true"> ↗</span></a>
        </div>
      </section>
    </article>
    <section class="notes">
      <div class="group-title">
        <h2>${icon('compass')}船舶裝備與生活</h2>
        <p>依${ship.name}艦歷選讀相關船舶常識，實際配備隨船型與年代而異。</p>
      </div>
      <div class="notebook glass">${equipmentFor(ship).map(equipmentCard).join('\n')}</div>
    </section>
    <section class="related">
      <div class="group-title"><h2>更多${type}</h2><a href="index.html#${ship.type}">回艦艇圖鑑 ${icon('arrow')}</a></div>
      <div class="grid">${sisterLinks}</div>
    </section>`;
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
  const image = site + (ship?.art || 'art/DD.webp');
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
            itemListElement: supportedTypes
              .flatMap((type) => vessels(type).sort(byYear))
              .map((s, i) => ({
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
  <meta name="theme-color" content="#fbf1dc">
  <meta name="robots" content="index,follow,max-image-preview:large">
  <link rel="canonical" href="${url}">
  <link rel="icon" href="../crest.svg">
  <link rel="stylesheet" href="catalogue.css">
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
  <header class="glass">
    <a class="brand ink" href="../index.html"><img src="../crest.svg" width="38" height="38" alt="">蒼海艦誌</a>
    <nav aria-label="主選單">
      <a href="index.html"${ship ? '' : ' aria-current="page"'}>${icon('book')}艦艇圖鑑</a>
      <a href="../index.html">${icon('anchor')}遊戲母港</a>
    </nav>
  </header>
  <main>${ship ? profile(ship) : catalogue()}</main>
  <footer>
    <span>蒼海艦誌 · <a href="https://sectools.tw/">SecTools.tw ↗</a></span>
    <a href="#top">回頁首 ↑</a>
  </footer>
</body>
</html>
`;
}

mkdirSync(out, { recursive: true });
writeFileSync(new URL('index.html', out), documentFor());
for (const ship of SHIPS) writeFileSync(new URL(linkFor(ship), out), documentFor(ship));
