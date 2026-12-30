import { icon } from './icons.js';
import { TYPES, VOYAGES, modelArt } from './fleet.js';
import { operations } from './escort-missions.js';
import { STAGES } from './stages.js';
import { trials } from './battle-records.js';

const $ = (id) => document.getElementById(id);
export function wireNavigation() {
  const menu = $('harbourNav'),
    trigger = $('openNav');
  function setOpen(value) {
    trigger.setAttribute('aria-expanded', value);
    menu.classList.toggle('expanded', value);
  }
  trigger.onclick = () => {
    setOpen(!menu.classList.contains('expanded'));
    if (menu.classList.contains('expanded')) menu.firstElementChild.focus();
  };
  document.addEventListener('click', (e) => {
    if (!trigger.contains(e.target)) setOpen(false);
  });
  document.addEventListener('focusin', (e) => {
    if (!trigger.contains(e.target) && !menu.contains(e.target)) setOpen(false);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && menu.classList.contains('expanded')) {
      setOpen(false);
      trigger.focus();
    }
  });
}

export function chartPreview({ mode, stage, operation, route, ship, ally, run }) {
  const voyage = VOYAGES[route - 1];
  const rows = {
    battle: [STAGES[stage].name, trials[stage].sky + ' · 90 秒', '選擇關卡', 'art/sea-trials.webp', stage],
    escort: [
      operations[operation].name,
      '僚艦 ' + ally.name + ' · 75 秒',
      '調整編隊',
      'art/escort.webp',
      operation,
    ],
    expedition: [
      '群島遠征',
      run ? '已通過 ' + run.route.length + ' / 4 戰' : '雙艦編隊 · 4 戰',
      '查看海圖',
      'art/expedition.webp',
    ],
    tour: [
      voyage.name,
      voyage.end - voyage.start + 1 + ' 個航點 · 臺灣',
      '選擇航線',
      'coast/scenes/keelung-shore.webp',
    ],
    story: [ship.name + '艦歷', '歷史航程 · 四章', '閱讀章節', ship.art],
  };
  const [name, meta, action, art, strip] = rows[mode];
  $('routeName').textContent = name;
  $('chartNote').textContent = meta;
  $('chartChange').textContent = action;
  $('chartThumb').style.background =
    'url("' +
    art +
    '") center ' +
    (strip == null ? 'center / cover' : strip * 33 + 0.5 + '% / auto 404%') +
    ' no-repeat';
}

export function berth(ship, available, completed) {
  const label = TYPES[ship.type].name;
  return `<button class="berth" data-id="${ship.id}" data-do="select" aria-label="${ship.name} ${label}${available ? '' : ' 未研發'}">
    <span class="hull"><span>${ship.tier}</span>
      ${!available ? icon('lock') : completed ? icon('medal') : ''}
      <img src="${modelArt(ship)}" alt="" draggable="false" loading="lazy" width="780" height="260"/>
    </span>
    <strong>${ship.name}</strong><span>${label}</span>
  </button>`;
}

// The art is also a touch surface. Leave vertical scrolling and pinch zoom
// to the browser, and ignore gestures beginning on the navigation controls.
export function wireShipSwitch(advance) {
  $('nextShip').onclick = () => advance(1);
  $('prevShip').onclick = () => advance(-1);
  let start = null;
  const image = $('painting');
  image.addEventListener(
    'touchstart',
    (e) => {
      start = e.touches.length === 1 ? e.touches[0] : null;
    },
    { passive: true },
  );
  image.addEventListener('touchcancel', () => (start = null));
  image.addEventListener('touchend', (e) => {
    if (!start) return;
    const dx = e.changedTouches[0].clientX - start.clientX;
    const dy = e.changedTouches[0].clientY - start.clientY;
    start = null;
    if (Math.abs(dx) > Math.max(42, 1.6 * Math.abs(dy))) advance(dx > 0 ? -1 : 1);
  });
}
