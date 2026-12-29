import { icon } from '../icons.js';
import { BY_ID } from '../fleet.js';
import {
  classes,
  designs,
  build,
  projects,
  gearStats,
  develop,
  choices,
  kit,
  roster,
  prizes,
  zone,
  compensation,
  equip,
} from './engine.js?v=4';
import { requests, claim, portRank } from './requests.js?v=3';
import { voyages, depart, remaining, unload, clock } from './voyages.js?v=3';
import { sites } from './streets.js?v=3';
import { drawWalker } from './walkers.js?v=3';

export function firstPrize(g, n) {
  const id = prizes[n];
  if (n < g.cleared) return '已通過　' + BY_ID[id].name;
  return g.ships[id] ? '首通補償　鋼材 +' + compensation(id) : '首通獲得　' + BY_ID[id].name;
}
const talk = {
  engineer: [
    '阿澤',
    '新船要下水了，記得先到造船廠看看船台。出航前，可以來工廠挑一件適合它的裝備。',
    'factory',
  ],
  sailor: ['阿青', '大碼頭停的是第一艦隊。準備好就來找我，我會告訴你下一趟演習去哪裡。', 'dock'],
  vendor: ['小杏', '我在小碼頭等補給船。只要半分鐘，去燈塔送信的小船就會帶著鋼材回來。', 'expedition'],
};
const facility = (id) => sites.find((s) => s.id === id);
const numbers = (stats) => ['火力', '防空', '索敵'].map((label, j) => `${label} +${stats[j]}`).join('　');

export function createFacilities(g, ui) {
  const { button, miniature, show, save, render, go, details } = ui;
  function title(id, sub) {
    const place = facility(id);
    return `<div class="place-title"><div>${icon(place.icon)}<h2>${place.name}</h2></div><b>鋼材 ${g.steel}</b></div><p>${sub}</p>`;
  }
  function work(id, label, click, plan) {
    const gated = plan.required > g.cleared,
      poor = plan.cost > g.steel;
    const info = gated
      ? '通過第 ' + plan.required + ' 關開放'
      : poor
        ? '還差 ' + (plan.cost - g.steel) + ' 鋼材'
        : label;
    return button(click + ':' + id, info, 'go', gated || poor);
  }
  function yard() {
    const plans = designs(g).sort((a, b) => Number(a.owned) - Number(b.owned));
    show(
      `<div class="body place">${title('yard', '挑一艘艦艇查看圖紙。建造後立即入列，之後首通同艦關卡可領回一半造價。')}
      ${button('remodel:' + g.team[0], icon('gear') + ' 乾船塢・改造軍艦', 'secondary')}
      <div class="yard-grid">${plans
        .map((p) => {
          const locked = p.required > g.cleared;
          const note = p.owned ? '已入列' : locked ? '通過第 ' + p.required + ' 關' : '鋼材 ' + p.cost;
          return button(
            (p.owned ? 'detail:' : 'design:') + p.id,
            miniature(p.id) +
              `<span><small>${classes[BY_ID[p.id].type]}</small><strong>${BY_ID[p.id].name}</strong><b>${note}</b></span>`,
            locked ? 'locked' : '',
          );
        })
        .join('')}</div></div>`,
      true,
    );
  }
  function design(id, built = false) {
    const p = designs(g).find((d) => d.id === id);
    if (!p) return;
    const ship = BY_ID[id];
    show(`<div class="body place">
      ${title('yard', built ? '新艦下水，已加入待命艦艇。' : '船塢內有一座空船台。')}
      <div class="plan-art ${built ? 'launch' : ''}">${miniature(id)}<h2>${ship.name}</h2><small>${classes[ship.type]}</small></div>
      <p>${built ? '從「編入艦隊」選擇位置，或到編隊中指派為支援艦。' : '建造需 ' + p.cost + ' 鋼材。也可通過第 ' + (prizes.indexOf(id) + 1) + ' 關免費取得。'}</p>
      <div class="actions">${button('visit:yard', '返回船廠', 'secondary')}${p.owned ? button('place:' + id, '編入艦隊', 'go') : work(id, '建造 ' + ship.name, 'build', p)}</div></div>`);
  }
  function factory() {
    show(
      `<div class="body place">${title('factory', '開發一次，全艦隊共用。每種裝備可研發至第 3 級，升級後已配裝的艦艇也會受益。')}
      <div class="projects">${projects(g)
        .map((p) => {
          const item = kit[p.key],
            next = Math.min(p.rank + 1, p.max);
          const emblem = ['compass', 'radar', 'rangefinder'].includes(p.key)
            ? p.key === 'compass'
              ? 'compass'
              : 'gear'
            : 'plane';
          return `<article><div class="toolname">${icon(emblem)}<strong>${item[0]}</strong><b>${p.rank ? 'Lv.' + p.rank : '未開發'}</b></div>
          <p>${item[5]}</p><small>${p.types.map((t) => classes[t]).join('・')}</small>
          <span class="boost">Lv.${next}　${numbers(gearStats(g, p.key, next))}</span>
          <div class="controls">${p.rank ? button('fit:' + p.key, '配裝', 'secondary') : ''}
          ${p.rank < p.max ? work(p.key, (p.rank ? '升級' : '開發') + ' · ' + p.cost + ' 鋼材', 'develop', p) : '<b>研發完成</b>'}</div></article>`;
        })
        .join('')}</div></div>`,
      true,
    );
  }
  function fit(key, message = '') {
    const list = roster(g).filter((id) => choices(id, g).includes(key));
    show(`<div class="body place">${title('factory', message || '挑選要換裝的艦艇，原有裝備仍可換回。')}
      <h3>${kit[key][0]}　Lv.${g.research[key]}</h3>
      <p>${numbers(gearStats(g, key))}</p><div class="roster">${list
        .map((id) => {
          const equipped = g.ships[id].gear === key;
          return button(
            'fitOn:' + id + ':' + key,
            miniature(id) +
              `<span>${BY_ID[id].name}<small>${kit[g.ships[id].gear][0]}</small></span>
          <b>${equipped ? '裝備中' : '換裝'}</b>`,
            equipped ? 'worn' : '',
            equipped,
          );
        })
        .join('')}</div>
      ${button('visit:factory', '返回工廠', 'secondary')}</div>`);
  }
  function office(message = '') {
    const jobs = requests(g);
    const sorted = jobs.sort(
      (a, b) => Number(b.ready) - Number(a.ready) || Number(a.claimed) - Number(b.claimed),
    );
    show(
      `<div class="body place">${title('office', portRank(g) + '　·　完成 ' + g.port.claimed.length + ' / ' + jobs.length + ' 件委託')}
      ${button('manage', icon('anchor') + ' 母港經營・擴建設施', 'secondary')}
      ${message ? '<h3 role="status">' + message + '</h3>' : ''}
      <div class="projects">${sorted
        .map(
          (j) => `<article class="${j.ready ? 'ready' : ''}">
        <small>${j.who}</small><h3>${j.title}</h3><p>${j.story}</p>
        <strong>${j.goal}</strong><div class="track"><i style="width:${(100 * j.progress) / j.target}%"></i></div>
        <div class="controls"><small>${j.progress} / ${j.target}</small>
        ${j.ready ? button('claim:' + j.id, '領取 ' + j.steel + ' 鋼材', 'go') : '<b>' + (j.claimed ? '已領取' : '鋼材 +' + j.steel) + '</b>'}</div>
      </article>`,
        )
        .join('')}</div></div>`,
      true,
    );
  }
  function dock() {
    const n = Math.min(g.cleared, prizes.length - 1);
    show(`<div class="body place">${title('dock', '第 ' + String(n + 1).padStart(2, '0') + ' 海域　·　' + zone(n))}
      <h3>第一艦隊</h3><div class="lineup">${g.team.map((id) => `<div>${miniature(id)}${BY_ID[id].name}</div>`).join('')}</div>
      <p>${g.support ? '支援艦　' + BY_ID[g.support].name + '<br>' : ''}${firstPrize(g, n)}</p>
      ${button('sail:' + n, icon('compass') + '艦隊出擊', 'go full')}
      ${button('tab:world', icon('map') + ' 世界地圖・航海探索', 'secondary full')}
      <div class="actions">${button('tab:fleet', '調整編隊', 'secondary')}${button('tab:map', '選擇海域', 'secondary')}</div></div>`);
  }
  function expedition(message = '') {
    let list = '';
    if (g.trip) {
      const left = remaining(g),
        route = voyages[g.trip.route];
      list = `<article class="trip"><h3>${route.name}</h3><p>${route.detail}　鋼材 +${route.steel}</p>
        <strong id="away">${left ? clock(left) : '已返航'}</strong>
        ${button('unload', left ? '等待返航' : '領取物資', 'go full', !!left)}</article>`;
    } else
      list = voyages
        .map(
          (v, i) => `<article><h3>${v.name}</h3><p>${v.detail}</p>
      <div class="controls"><small>${clock(v.seconds)}　鋼材 +${v.steel}</small>
      ${button('depart:' + i, v.gate > g.cleared ? '通過第 ' + v.gate + ' 關' : '派船', 'go', v.gate > g.cleared)}</div></article>`,
        )
        .join('');
    show(`<div class="body place">${title('expedition', '港口補給船單獨遠征，不占用艦隊。離線也會計時，返航後回這裡領取鋼材。')}
      ${button('tab:world', icon('map') + ' 親自駕駛旗艦探索外港', 'secondary')}
      ${message ? '<h3 role="status">' + message + '</h3>' : ''}<div class="voyages">${list}</div></div>`);
  }
  function visit(id) {
    if (id === 'flagship') return details(g.team[0]);
    if (Object.hasOwn(talk, id)) {
      const [name, text, where] = talk[id];
      const job = requests(g).find((j) => j.who.includes(name) && !j.claimed);
      show(`<div class="body place"><div class="conversation"><canvas width="104" height="120" aria-hidden="true"></canvas><div><h2>${name}</h2><p>${text}</p></div></div>
      ${job ? '<h3>' + job.title + '</h3><p>' + job.story + '</p>' : ''}
      <div class="actions">${button('walk:office', '查看委託', 'secondary')}${button('walk:' + where, '前往' + facility(where).name, 'go')}</div></div>`);
      drawWalker(
        document.querySelector('.conversation canvas').getContext('2d'),
        id,
        50,
        108,
        94,
        0,
        1,
        -1,
        0.5,
      );
      return;
    }
    if (!facility(id)) return;
    if (!g.port.visited.includes(id)) {
      g.port.visited.push(id);
      save();
    }
    ({ yard, office, factory, dock, expedition })[id]();
  }
  function use(key, id, extra) {
    const refresh = () => {
      save();
      render();
    };
    switch (key) {
      case 'visit':
        visit(id);
        break;
      case 'walk':
        go(id);
        break;
      case 'design':
        design(id);
        break;
      case 'build':
        if (build(g, id)) {
          refresh();
          design(id, true);
        }
        break;
      case 'develop':
        if (develop(g, id)) {
          refresh();
          fit(id, '研發完成，現在就能配裝。');
        }
        break;
      case 'fit':
        fit(id);
        break;
      case 'fitOn':
        if (equip(g, id, extra)) {
          refresh();
          fit(extra, BY_ID[id].name + ' 已換裝。');
        }
        break;
      case 'claim': {
        const job = requests(g).find((j) => j.id === id);
        if (claim(g, id)) {
          refresh();
          office('「' + job.title + '」完成，獲得 ' + job.steel + ' 鋼材。');
        }
        break;
      }
      case 'depart':
        if (depart(g, Number(id))) {
          refresh();
          expedition();
        }
        break;
      case 'unload': {
        const v = unload(g);
        if (v) {
          refresh();
          expedition(v.name + ' 完成，鋼材 +' + v.steel);
        }
        break;
      }
      default:
        return false;
    }
    return true;
  }
  return { visit, use };
}
