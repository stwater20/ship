import { BY_ID } from '../fleet.js';
import { icon } from '../icons.js';
import { rating, classes, roster } from './engine.js?v=4';
import { knots, ports } from './atlas.js?v=4';
import {
  stock,
  plans,
  expand,
  remodel,
  modRank,
  capacity,
  production,
  batchLimit,
  batchSeconds,
  collect,
} from './industry.js?v=4';

const materials = { wood: '木材', parts: '零件', steel: '鋼材' };
const largeCount = new Intl.NumberFormat('zh-TW', { notation: 'compact', maximumFractionDigits: 1 });
const statNames = { power: '火力', hp: '耐久', guard: '防空', recon: '索敵', speed: '航速' };
const art = {
  wood: '<path fill="#924636" d="M1 8h4V6h3V4h4V2h5v2h2v7h-2v2h-4v2H9v2H7v1H2v-2H1z"/><path fill="#d08142" d="M3 9h3V7h5V5h3V3h3v3h-2v2h-3v2H9v2H6V9z"/><path fill="#ffd684" d="M2 10h4v1h1v5H2zM5 7h3v1H5zm4-2h3v1H9zm4-2h3v1h-3z"/><path fill="#be7347" d="M3 12h2v3H3z"/>',
  parts:
    '<path fill="#a15e42" d="M8 2h4v3h3V4h2v3h-1v3h3v4h-3v3h-3v2H7v-2H4v-3H1v-4h3V6h4z"/><path fill="#f6ab54" d="M8 1h4v3h2V3h2v2h2v2h-2v1h3v4h-3v2h1v2h-3v-1h-2v3H8v-3H6v1H3v-2h1v-2H1V8h3V6H2V4h2V3h2v1h2z"/><path fill="#ffed99" d="M8 1h4v2H8zM1 8h3v2H1zm3-5h2v2H4zm10 0h2v2h-2zM6 6h8v7H6z"/><path fill="#5e4138" d="M7 7h6v5H7z"/><path fill="#152c3b" d="M8 9h4v3H8z"/>',
  steel:
    '<path fill="#637ea5" d="M1 12h4V9h6V7h7v7h-2v1h-3v1H9v1H1z"/><path fill="#accae3" d="M1 12h2v-2h7v2H8v4H1zM10 10h5V8h3v3h-4v2h-4z"/><path fill="#eef9ff" d="M2 10h2V8h4V6h4V4h5v2h-3v2h-3v2z"/>',
};
export function resources(values, bank) {
  return Object.entries(values)
    .map(([key, count]) => {
      const short = bank && bank[key] < count;
      const label = materials[key];
      return `<span class="${short ? 'short' : ''}" title="${label} ${count}${short ? '，還差 ' + (count - bank[key]) : ''}">
      <svg viewBox="0 0 20 20" aria-hidden="true" shape-rendering="crispEdges">${art[key]}</svg>
      ${bank ? '<span class="sr">' + label + '</span>' : label}<b>${count > 99999 ? largeCount.format(count) : count}</b></span>`;
    })
    .join('');
}
function effect(g, p) {
  const rank = p.rank,
    next = p.price ? rank + 1 : rank;
  switch (p.key) {
    case 'beacon':
      return p.price
        ? '開放' +
            ports
              .filter((port) => port.gate === next)
              .map((port) => port.name)
              .join('、')
        : '全數 ' + (ports.length - 1) + ' 座外港已開放';
    case 'wharf':
      return '載貨上限 ' + capacity(g) + (p.price ? ' → ' + (capacity(g) + 20) : '');
    case 'mill':
      return `每 ${batchSeconds / 60} 分鐘各產 ${next} 份物資`;
    case 'drydock':
      return '各項改造上限 Lv.' + (next + 1);
  }
}
function stats(g, id, p) {
  const values = { ...rating(g, id), speed: knots(g, id) };
  return Object.entries(p.gain)
    .map(
      ([k, gain]) =>
        `<span>${statNames[k]} ${values[k]}${p.price ? ' → <b>' + (values[k] + gain) + '</b>' : ''}${k === 'speed' ? ' 節' : ''}</span>`,
    )
    .join('');
}
function advice(g, id) {
  if (id) return '改造效果只限本艦。改良推進機組可提高航速。';
  if (!g.industry.levels.beacon)
    return plans(g).find((plan) => plan.key === 'beacon').canBuy
      ? '擴建引航燈塔，就能去風車灣和琉璃礁。'
      : '先到杉浦港的製材所裝貨，回港卸貨後擴建引航燈塔。';
  return '木材到杉浦港，零件到風車灣，鋼材到赤鐵港。';
}

export function createShipyard(g, { button, miniature, show, save, render }) {
  let selected, ticker;
  function project(id, p, last) {
    const { key, name, rank, price, cap, canBuy } = p;
    const label = id ? '改造' : '擴建';
    const symbol = { hull: 'ship', drive: 'wheel', special: id && BY_ID[id].type };
    const action = id ? 'modify:' + id + ':' + key : 'expand:' + key;
    const full = id && rank === cap;
    const control = !price
      ? '<strong>' + icon('check') + '已達最高級</strong>'
      : full
        ? button('manage', '需乾船塢 Lv.' + rank, 'secondary')
        : button(
            action,
            canBuy ? label + ' Lv.' + (rank + 1) : '物資不足',
            canBuy ? 'go' : 'secondary',
            !canBuy,
          );
    return `<article class="${key}${key === last ? ' finished' : ''}">
      <div class="yard-photo">${id ? icon(symbol[key]) : ''}<h3>${name}</h3><b>Lv.${rank}</b></div>
      <div class="yard-benefit">${id ? stats(g, id, p) : effect(g, p)}</div>
      ${price ? '<div class="quote">' + resources(price, stock(g)) + '</div>' : ''}
      ${control}</article>`;
  }
  function vessel(id) {
    const options = roster(g).map(
      (key) => `<option value="${key}" ${key === id ? 'selected' : ''}>${BY_ID[key].name}</option>`,
    );
    return `<div class="yard-berth"><div>
      <small>${id === g.team[0] ? '旗艦' : classes[BY_ID[id].type]}　·　改造 ${modRank(g, id)} / 12</small>
      <label><select aria-label="選擇要改造的艦艇">${options.join('')}</select>${icon('down')}</label>
      ${button('detail:' + id, '查看艦艇' + icon('right'))}
    </div>${miniature(id, 'data-open')}</div>`;
  }
  function mill() {
    return `<div class="batches"><div><b>物資工坊</b><small></small></div><span></span>${button('collect', '收取物資', 'secondary')}</div>`;
  }
  function watchMill() {
    const row = document.querySelector('.shipyard .batches');
    if (!row) return;
    const small = row.querySelector('small'),
      amount = row.querySelector('span'),
      take = row.querySelector('button');
    function update() {
      if (!row.isConnected || !row.closest('dialog[open]')) {
        clearInterval(ticker);
        return;
      }
      const p = production(g);
      const next = Math.floor(p.remaining / 60) + ':' + String(p.remaining % 60).padStart(2, '0');
      small.textContent = p.remaining
        ? '下批 ' + next + '　·　離線可累積 ' + batchLimit + ' 批'
        : '已滿倉，領取後恢復生產';
      amount.textContent = `${p.batches} 批　各 +${p.amount}`;
      take.disabled = !p.batches;
      take.className = p.batches ? 'go' : 'secondary';
    }
    ticker = setInterval(update, 1000);
    update();
  }
  function open(id = '', message = '', last = '') {
    const list = plans(g, id);
    if (!list.length) return;
    clearInterval(ticker);
    if (id) selected = id;
    const rank = Object.values(g.industry.levels).reduce((a, n) => a + n, 0);
    show(
      `<section class="shipyard">
      <div class="yard-title"><h2>夕凪港 <small>建設 ${rank} / 12</small></h2>
      <div>${button('manage', '母港擴建', id ? '' : 'active')}${button('remodel:' + (selected || g.team[0]), '軍艦改造', id ? 'active' : '')}</div></div>
      <div class="bins">${resources(stock(g))}${button('tab:world', icon('map') + '世界地圖', 'secondary')}</div>
      ${id ? vessel(id) : ''}
      <p role="status" class="${message ? 'receipt' : ''}">${message || advice(g, id)}</p>
      ${!id && g.industry.levels.mill ? mill() : ''}
      <div class="estimates ${id ? 'systems' : ''}">${list.map((p) => project(id, p, last)).join('')}</div>
    </section>`,
      true,
    );
    if (id) document.querySelector('.shipyard select').onchange = (e) => open(e.target.value);
    else watchMill();
  }
  function use(key, id, extra) {
    if (key === 'manage') open();
    else if (key === 'remodel') open(id || g.team[0]);
    else if (key === 'expand' || key === 'modify' || key === 'collect') {
      const ship = key === 'modify' ? id : '';
      const which = ship ? extra : id;
      const now = Date.now();
      let text;
      if (key === 'collect') {
        const n = collect(g, now);
        if (!n) return true;
        text = `木材、零件與鋼材各 ${n} 份已入庫。`;
      } else {
        const p = plans(g, ship).find((it) => it.key === which);
        if (!p?.canBuy) return true;
        const benefit = ship ? '' : effect(g, p) + '。';
        const payout = key === 'expand' && id === 'mill' ? production(g, now).amount : 0;
        if (!(ship ? remodel(g, ship, which) : expand(g, which, now))) return true;
        text = (ship ? BY_ID[ship].name + '的' : '') + p.name + '已升至 Lv.' + (p.rank + 1) + '。';
        text += benefit;
        if (payout) text += `工坊物資各 ${payout} 份已入庫。`;
      }
      save();
      render();
      open(ship, text, which);
    } else return false;
    return true;
  }
  return { open, use };
}
