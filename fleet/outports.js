import { BY_ID } from '../fleet.js';
import { icon } from '../icons.js';
import { capacity } from './industry.js?v=4';
import { ports, tonnage, explore, stamp, unlocked } from './atlas.js?v=4';
import { resources } from './shipyard.js?v=4';
import { drawWalker } from './walkers.js?v=3';

// Positions along each waterfront, ordered as two jobs and the local landmark.
const positions = [
  [0.45, 0.16, 0.7],
  [0.63, 0.27, 0.81],
  [0.58, 0.76, 0.29],
  [0.48, 0.22, 0.68],
  [0.17, 0.75, 0.39],
  [0.57, 0.76, 0.34],
];
const marks = ['', 'wheel', 'gear', 'sun', 'festival', 'history', 'star'];

export const freight = (cargo) => '<div class="freight">' + resources(cargo) + '</div>';

export function logbook(g, { show, button }) {
  const s = g.sea;
  show(
    `<section class="body sea-log">
    <h2>星潮航海誌</h2>
    <p>靠港 ${s.seen.length} / 6　·　港印 ${s.stamps.length} / 6　·　運輸 ${s.runs} 趟</p>
    <div class="log-ports">${ports
      .slice(1)
      .map((port, j) => {
        const i = j + 1,
          open = unlocked(g, i),
          visited = s.seen.includes(i),
          imprint = s.stamps.includes(i);
        const status = imprint
          ? port.stamp
          : visited
            ? '未蓋港印'
            : open
              ? '尚未靠港'
              : '燈塔 Lv.' + port.gate;
        return `<article class="${open ? '' : 'muted-port'}">
        <div class="quay-view" style="--col:${j % 2};--row:${Math.floor(j / 2)}">
        ${imprint ? '<span class="port-seal">' + icon(marks[i]) + '</span>' : ''}</div>
        <div class="log-title"><h3>${port.name}</h3><span>${status}</span></div>
        <p>${imprint ? port.story : '特產　' + port.specialty + '<br>在' + port.landmark + '蓋下港印。'}</p>
        ${button(open ? 'pilot:' + i : 'manage', open ? '領航至' + port.name : '擴建引航燈塔', open ? 'secondary' : 'muted')}</article>`;
      })
      .join('')}</div>
    ${s.stamps.length === 6 ? '<p class="sea-complete">六港巡禮完成　·　星潮領航員</p>' : ''}
    </section>`,
    true,
  );
}

export function landing(g, i, first, { button, show, modal, save }, refresh) {
  const p = ports[i],
    s = g.sea;
  const xMarks = positions[i - 1];
  const present = () => s.stops.find((o) => o.port === i);
  const sealed = () => s.stamps.includes(i);
  const places = [...p.jobs.map((j) => j.place), p.landmark];
  show(
    `<section class="landing">
      <div class="quay-view" style="--col:${(i - 1) % 2};--row:${Math.floor((i - 1) / 2)}">
        <canvas width="768" height="340" aria-label="沿岸散步"></canvas>
        ${places.map((name, n) => `<button style="left:${xMarks[n] * 100}%" data-stroll="${n}">${icon(n === 2 ? marks[i] : 'anchor')}${name}</button>`).join('')}
      </div>
      <div class="body">
        <div class="quay-title"><h2>${p.name}</h2><b></b><span></span></div>
        <p class="dock-note" role="status"></p>
        <div class="offers"></div>
        <div class="actions">${button('routes', '前往別港', 'secondary')}${button('pilot:0', icon('anchor') + '返航夕凪港', 'go')}</div>
      </div></section>`,
    true,
  );
  const root = modal.querySelector('.landing');
  const canvas = root.querySelector('canvas'),
    c = canvas.getContext('2d');
  let x = 384,
    target = x,
    stop = null,
    previous = 0,
    gait = 0,
    frame = 0;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  function blockSailing(walking) {
    for (const button of root.querySelectorAll('.actions button')) button.disabled = walking;
  }
  function update(note) {
    blockSailing(false);
    const current = present();
    root.querySelector('.quay-title span').textContent = '貨艙 ' + tonnage(s.cargo) + ' / ' + capacity(g);
    root.querySelector('.quay-title b').textContent = sealed() ? p.stamp : first ? '初次靠港' : '再訪';
    root.querySelector('.dock-note').textContent =
      note ||
      (current
        ? '貨物已上船，返航入庫後這裡會再備貨。'
        : '點選一處裝貨，每趟在這裡可選一份。到' + p.landmark + '還能蓋港印。');
    root.querySelector('.offers').innerHTML = current
      ? `<div class="loaded">${icon('check')}已裝船　${p.jobs[current.job].place}${freight(p.jobs[current.job].cargo)}</div>`
      : p.jobs
          .map((offer, j) => {
            const lack = tonnage(s.cargo) + tonnage(offer.cargo) - capacity(g);
            return `<button data-stroll="${j}" ${lack > 0 ? 'disabled' : ''}><span>${offer.place}<b>${lack > 0 ? '還差 ' + lack + ' 格' : '裝貨'}</b></span>${freight(offer.cargo)}</button>`;
          })
          .join('');
    for (const node of root.querySelectorAll('.quay-view button')) {
      const j = +node.dataset.stroll;
      node.classList.toggle('signed', j === 2 ? sealed() : j === current?.job);
    }
  }
  function visit(n) {
    if (n === 2) {
      const fresh = stamp(g, i);
      update((fresh ? '蓋下「' + p.stamp + '」！' : '') + p.story);
    } else if (explore(g, i, n)) {
      update(p.jobs[n].story + (sealed() ? '' : '　還可以到' + p.landmark + '蓋港印。'));
    } else
      update(
        present()
          ? '這趟已經裝過貨。回到夕凪港後，這裡會備好下一批。'
          : '貨艙空間不足，換一批較小的貨，或先回母港卸貨。',
      );
    save();
    refresh();
  }
  function loop(now) {
    if (!modal.open || !root.isConnected) return;
    const stride = still ? 800 : Math.min(28, (now - previous) * 0.585);
    previous = now;
    const dx = target - x;
    x += Math.sign(dx) * Math.min(Math.abs(dx), stride);
    gait += Math.min(Math.abs(dx), stride) / 79;
    if (Math.abs(dx) <= stride && stop !== null) {
      const n = stop;
      stop = null;

      visit(n);
    }
    const t = still ? 0 : now * 0.001,
      y = i === 4 ? 260 - x * 0.02 : 258;
    c.clearRect(0, 0, 768, 340);
    for (let j = 0; j < 95; j++) {
      c.fillStyle = j % 4 ? '#dcfffe' : '#ffe3ab';
      c.globalAlpha = (1 + Math.sin(j + t * 3)) * 0.26;
      c.fillRect((j * 171.84 + Math.sin(t + j) * 4) % 768, 288 + ((j * 13.75) % 51), 2 + (j % 17), 1.45);
    }
    c.globalAlpha = 1;
    drawWalker(c, 'cat', x - 43, y + 4, 73, Math.sign(dx) || 1, 1, dx ? gait : -1, t);
    drawWalker(c, 'player', x, y, 81, Math.sign(dx), dx ? 0 : 1, dx ? gait : -1, t);
    if (!still || dx) frame = requestAnimationFrame(loop);
  }
  root.addEventListener('click', (e) => {
    const node = e.target.closest('button[data-stroll]');
    if (node && !node.disabled) {
      stop = +node.dataset.stroll;
      target = 768 * xMarks[stop];
      blockSailing(true);
      root.querySelector('.dock-note').textContent = '前往' + places[stop] + '…';
    } else if (e.target === canvas) {
      const r = canvas.getBoundingClientRect();
      target = Math.max(51, Math.min(i === 4 ? 535 : 716, (768 * (e.clientX - r.left)) / r.width));
      stop = null;
      update();
    } else return;
    if (still) {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(loop);
    }
  });
  update();
  frame = requestAnimationFrame(loop);
}
export function receipt(g, result, { show, button, miniature }) {
  const { wood, parts, steel, ship, xp } = result;
  show(`<section class="body cargo-receipt">
    <small>夕凪港　·　第 ${g.sea.runs} 趟運輸</small>
    <h2>物資已入庫</h2>
    ${miniature(ship)}
    <b>${BY_ID[ship].name}　經驗 +${xp}</b>
    ${freight({ wood, parts, steel })}
    <p>${g.industry.levels.beacon ? '碼頭已重新備好貨物，可以再次出航。' : '引航燈塔升至 Lv.1 後，就能前往風車灣和琉璃礁。'}</p>
    <div class="actions">${button('remodel:' + ship, '軍艦改造', 'secondary')}${button('manage', '母港經營', 'go')}</div>
    <div class="actions">${button('tab:home', '回到街道', 'muted')}${button('close', '繼續航海', 'muted')}</div>
  </section>`);
}
