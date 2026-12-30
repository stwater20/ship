import { clamp } from './geography.js';
import { icon } from './icons.js';
import { mountInstruments, updateInstruments } from './instruments.js';

const orders = [
  ['全速後退', -1],
  ['半速後退', -0.52],
  ['微速後退', -0.2],
  ['停車', 0],
  ['微速前進', 0.16],
  ['慢速前進', 0.34],
  ['半速前進', 0.6],
  ['全速前進', 1],
];
const $ = (id) => document.getElementById(id);
export const knots = (speed) => (Math.abs(speed) * 3600) / 1852;
export function nearestOrder(thr) {
  let i = 3;
  orders.forEach((o, j) => {
    if (Math.abs(thr - o[1]) < Math.abs(thr - orders[i][1])) i = j;
  });
  return i;
}
export function createHelm() {
  let order = 3;
  return {
    set(thr) {
      order = nearestOrder(thr);
    },
    step(change) {
      order = change ? clamp(order + change, 0, orders.length - 1) : 3;
    },
    get thr() {
      return orders[order][1];
    },
    get name() {
      return orders[order][0];
    },
    render(b, auto, flight) {
      const speed = knots(b.speed);
      $('spd').textContent = speed.toFixed(1);
      updateInstruments(speed, b.yaw, flight);
      if (flight) {
        $('altitude').textContent = Math.round(b.y) + ' m';
      } else {
        const active = auto ? nearestOrder(b.throttle) : order;
        $('gear').textContent = orders[active][0];
        $('order').style.setProperty('--step', active);
        $('thr').style.width = Math.abs(b.throttle) * 100 + '%';
        $('thr').parentElement.classList.toggle('rev', b.throttle < -0.02);
      }
      $('nit').style.width = (b.nitro ?? 1) * 100 + '%';
    },
  };
}
export const gearKeys = { KeyW: 1, ArrowUp: 1, KeyS: -1, ArrowDown: -1, KeyX: 0 };
export function configureBridge({ voyage, ship, stage }, flight) {
  const carrier = voyage.battle && ship?.type === 'CV';
  const battle = !!voyage.battle;
  const hud = $('hud');
  hud.classList.toggle('flight', !!flight);
  hud.classList.toggle('battle', battle);
  hud.classList.toggle('escort', !!voyage.escort);
  hud.classList.toggle('story', !flight && !battle);
  mountInstruments(flight, ship);
  $('telegraph').hidden = !!flight;
  $('altimeter').hidden = !flight;
  $('autoLabelSea').textContent = battle ? '自動戰鬥' : flight ? '自動飛行' : '自動航行';
  $('skillBanner').hidden = true;
  $('incoming').hidden = true;
  $('tBoost').className = '';
  if (battle) {
    $('armament').prepend($('tBoost'));
    $('tBoost').innerHTML = icon('wheel') + '<span>閃避</span><kbd>Shift</kbd>';
    $('tBoost').title = '攻擊抵達前 0.55 秒內閃避 (Shift)';
    $('battleTime').querySelector('small').textContent = stage.short;
  } else {
    $('touch').append($('tBoost'));
    $('tBoost').title = '加速 (Shift)';
    $('tBoost').textContent = '加速';
  }
  $('fire').classList.remove('ready', 'cooling');
  $('fire').querySelector('svg').outerHTML = icon(carrier || flight ? 'plane' : battle ? 'duel' : 'festival');
  const action = carrier ? '派機' : battle ? '開砲' : flight ? '重新起飛' : '放煙火';
  $('fireLabel').textContent = action;
  $('fire').title = action + ' (F 或空白鍵)';
  $('fire').style.removeProperty('--charge');
  hud.classList.remove('danger');
}
export const gearGuide = 'W / S 車鐘換檔 · X 停車 · A / D 轉舵 · Shift 加速';
