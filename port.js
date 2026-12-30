import {
  SHIPS,
  panorama,
  modelArt,
  ROSTER,
  BY_ID,
  TYPES,
  VOYAGES,
  CHRONICLE,
  totalReward,
  legReward,
  finishReward,
} from './fleet.js';
import { restoreService, recordBattle, honourList, collectHonour, honourDesk } from './honours.js';
import { HISTORY } from './history.js';
import { CHAPTERS } from './chapters.js';
import { icon } from './icons.js';
import {
  operations,
  choosePartner,
  partnerOptions,
  restoreOperations,
  escortReport,
} from './escort-missions.js';
import { passages, paints, canPaint, battlePlan, settleLeg, restoreExpedition } from './expedition.js';
import { expeditionDesk, paintSheet } from './expedition-ui.js';
import { clearEscortHUD } from './escort-hud.js';
import { briefing, roleCopy, debrief, missionPreview } from './escort-briefing.js';
import { STAGES } from './stages.js';
import { SKILLS } from './duel.js';
import { trials, evaluateTrial, readMedals } from './battle-records.js';
import { TOUR_SPOTS } from './geography.js';
import { observeViewport } from './viewport.js';

import { equipmentIcon } from './ships/equipment-icons.mjs';
import { equipmentFor } from './equipment.js';
import { createHarborMotion } from './harbor-motion.js';
import { wireNavigation, chartPreview, berth, wireShipSwitch } from './harbour.js';
observeViewport();
wireNavigation();
const motion = createHarborMotion();
const crosslink =
  '<a class="moreGames" href="https://sectools.tw/tools?utm_source=ship&amp;utm_medium=referral&amp;utm_campaign=voyage_complete" target="_blank" rel="noopener">探索 SecTools.tw 的其他小遊戲</a>';

const $ = (id) => document.getElementById(id);
document.querySelectorAll('[data-icon]').forEach((el) => (el.outerHTML = icon(el.dataset.icon)));
const dialog = $('window'),
  panel = $('panel');
const ids = Object.keys(BY_ID);
const routesList = [CHRONICLE, ...VOYAGES];
const keyFor = (index) => (index === 0 ? current.id : String(index));
const clockTime = (seconds) =>
  Math.floor(seconds / 60) + ' 分 ' + String(Math.floor(seconds % 60)).padStart(2, '0') + ' 秒';
const query = new URLSearchParams(location.search);
let stored;
const saved = (() => {
  try {
    stored = localStorage.getItem('sokai.v1');
    return JSON.parse(stored) || {};
  } catch {
    return {};
  }
})();
const owned = new Set([
  ...SHIPS.filter((s) => s.starter).map((s) => s.id),
  ...ids.filter((id) => Array.isArray(saved.ships) && saved.ships.includes(id)),
]);
let xp = Number.isSafeInteger(saved.xp) && saved.xp >= 0 ? saved.xp : 0;
const book = restoreExpedition(saved.expedition, owned);
const modeNames = ['battle', 'escort', 'expedition', 'tour', 'story'];
const requestedMode = query.get('mode') || saved.mode;
let mode = modeNames.includes(requestedMode) ? requestedMode : 'battle';
const routeNumber = Number(query.get('route') ?? saved.route);
let route = routesList[routeNumber] && routeNumber > 0 ? routeNumber : 1;
const stageNumber =
  mode !== 'escort' && query.has('stage') ? Number(query.get('stage')) - 1 : saved.stageIndex;
let stageIndex = Number.isInteger(stageNumber) && STAGES[stageNumber] ? stageNumber : 0;
const requestedOperation =
  mode === 'escort' && query.has('stage') ? Number(query.get('stage')) - 1 : saved.operation;
let operation =
  Number.isInteger(requestedOperation) && operations[requestedOperation] ? requestedOperation : 0;
const fleetStars = restoreOperations(saved.fleetStars);
let partnerId = query.get('ally') || saved.partner;
const enemies = ['kongo', 'akagi', 'takao', 'yukikaze'].map((id) => BY_ID[id]);
const difficulty = ['入門', '普通', '進階', '挑戰'];
const wins = new Set(
  STAGES.map((_, i) => i).filter((i) => Array.isArray(saved.wins) && saved.wins.includes(i)),
);
const medals = readMedals(wins, saved.medals);
const battleReward = { win: 200, draw: 120, loss: 80 };
let muted = !!saved.muted;
let animateHarbor = saved.animateHarbor !== false;
let auto = query.has('auto') ? query.get('auto') !== '0' : saved.auto !== false;
let quality = saved.quality === 'low' ? 'low' : 'high';
// A borrowed carrier must never become the default for another mode.
const preferred = query.get('ship') || (owned.has(saved.current) ? saved.current : 'shimakaze');
let current = BY_ID[ids.includes(preferred) ? preferred : 'shimakaze'];
const allKeys = [...ids, ...VOYAGES.map((_, i) => String(i + 1))];
const complete = new Set(
  allKeys.filter((id) => Array.isArray(saved.complete) && saved.complete.includes(id)),
);
const best = Object.fromEntries(
  allKeys.filter((k) => Number.isFinite(saved.best?.[k])).map((k) => [k, saved.best[k]]),
);
let filter = 'all',
  busy = false;
let disposeViewer, backAction;
const unlocked = (s) => owned.has(s.id);
const service = restoreService(saved.service);
const records = { wins, fleetStars, book, complete, owned };
const achievements = () => honourList(service, records);
const claimable = () => achievements().filter((a) => a.done && !a.paid);
function refreshHonours() {
  const list = achievements();
  const ready = list.filter((a) => a.done && !a.paid);
  const total = list.filter((a) => a.done).length;
  $('honours').classList.toggle('unpaid', ready.length > 0);
  $('honours').setAttribute('aria-label', '航海勳章，已獲得 ' + total + ' 枚，' + ready.length + ' 枚待領');
  $('honourCount').textContent = ready.length ? ready.length + ' 待領' : total + ' / ' + list.length;
  $('honours').querySelector('img').src = 'art/badges/' + (ready[0]?.id || 'collection') + '.svg';
}
function showHonours(receipt = '') {
  const scroll = receipt ? panel.scrollTop : 0;
  open('航海勳章', honourDesk(achievements(), service, receipt), 'honourWindow');
  if (receipt) {
    panel.querySelector('.receipt').classList.add('paid');
    panel.scrollTop = scroll;
  }
  panel.onclick = (e) => {
    const btn = e.target.closest('[data-badge]');
    if (!btn || btn.disabled || !btn.isConnected) return;
    const id = btn.dataset.badge;
    const row = achievements().find((a) => a.id === id);
    if (!row || row.paid) return;
    if (row.done) {
      const reward = collectHonour(service, records, id);
      if (!reward) return;
      xp += reward;
      save();
      updateFeature();
      showHonours(row.name + '　已領取 ' + reward + ' 研發點');
      return;
    }
    if (id === 'collection') return tree();
    if (id === 'wing') return chooseCarrier(current);
    if (!unlocked(current)) {
      filter = 'all';
      current = BY_ID.shimakaze;
      renderCards(true);
    }
    mode = {
      duel: 'battle',
      counter: 'battle',
      coast: 'tour',
      story: 'story',
      escort: 'escort',
      expedition: 'expedition',
    }[id];
    if (id === 'counter') stageIndex = 0;
    save();
    updateFeature();
    window.scrollTo(0, 0);
    routes();
  };
}
$('honours').onclick = () => showHonours();
function reportHonours(before) {
  const earned = claimable().filter((a) => !before.has(a.id));
  if (!earned.length || !dialog.open) return;
  const notice = document.createElement('button');
  notice.id = 'awardNotice';
  notice.innerHTML =
    icon('medal') +
    '獲得「' +
    earned[0].name +
    '」' +
    (earned.length > 1 ? '等 ' + earned.length + ' 枚勳章' : '') +
    '　領取獎勵';
  notice.onclick = (ev) => {
    ev.stopPropagation();
    showHonours();
  };
  const bonus = panel.querySelector('.report .bonus');
  if (bonus) bonus.after(notice);
  else panel.prepend(notice);
}

function storageNotice(conflict) {
  const notice = $('saveNotice');
  if (!notice.hidden && notice.dataset.conflict === String(conflict)) return;
  notice.dataset.conflict = String(conflict);
  notice.hidden = false;
  notice.querySelector('span').textContent = conflict
    ? '另一個分頁已更新進度，這一頁已停止儲存。'
    : '無法寫入瀏覽器，進度只保留到關閉此頁。';
  $('reloadSave').hidden = !conflict;
}
$('reloadSave').onclick = () => location.reload();
$('hideNotice').onclick = () => ($('saveNotice').hidden = true);
function save() {
  try {
    // Another tab can be several battles ahead. Don't replace its save with
    // stale in-memory progress when the player changes a preference here.
    if (localStorage.getItem('sokai.v1') !== stored) return storageNotice(true);
    const value = JSON.stringify({
      current: unlocked(current) ? current.id : owned.has(saved.current) ? saved.current : 'shimakaze',
      ships: [...owned],
      service,
      xp,
      mode,
      route,
      stageIndex,
      wins: [...wins],
      medals,
      operation,
      fleetStars,
      expedition: book,
      partner: choosePartner(current, owned, partnerId).id,
      auto,
      muted,
      animateHarbor,
      quality,
      complete: [...complete],
      best,
    });
    localStorage.setItem('sokai.v1', value);
    stored = value;
    $('saveNotice').hidden = true;
  } catch {
    storageNotice(false);
  }
}
function soundIcon() {
  for (const btn of [$('sound'), $('soundBtn')]) {
    btn.innerHTML = icon(muted ? 'mute' : 'sound');
    btn.title = muted ? '開啟音效' : '關閉音效';
    btn.setAttribute('aria-label', btn.title);
  }
}
function updateFeature() {
  const s = current,
    data = HISTORY[s.id];
  const image = panorama(s);
  if ($('painting').getAttribute('src') !== image) $('painting').src = image;
  $('harbor').classList.toggle('alternate', image === s.art);
  $('harbor').dataset.hull = s.type;
  $('pennant').textContent = s.type + '　' + s.tier;
  $('stampYear').textContent = data.year;
  $('motionToggle').innerHTML = icon(animateHarbor ? 'pause' : 'play');
  $('motionToggle').setAttribute('aria-label', animateHarbor ? '暫停母港動畫' : '播放母港動畫');
  $('painting').alt = TYPES[s.type].name + s.name + '航行插畫';
  motion(s, mode === 'escort' || mode === 'expedition' ? 'battle' : mode, animateHarbor);
  $('name').textContent = s.name;
  $('roman').textContent = s.id.toUpperCase();
  $('intro').textContent = data.intro;
  $('kind').textContent = TYPES[s.type].name;
  $('year').textContent = data.year;
  $('xp').textContent = xp.toLocaleString();
  $('points').setAttribute('aria-label', xp.toLocaleString() + ' 研發點，前往科技樹');
  const selected = $('cards').querySelector('[data-id="' + s.id + '"]');
  const index = Array.from($('cards').children).indexOf(selected);
  $('shipCounter').textContent = index + 1 + ' / ' + $('cards').childElementCount;
  $('shipCounter').parentElement.hidden = index < 0;
  refreshHonours();
  $('owned').innerHTML = `<b>${owned.size}</b> / ${SHIPS.length}`;
  $('auto').setAttribute('aria-checked', auto);
  const escort = mode === 'escort';
  const expedition = mode === 'expedition';
  const battle = mode === 'battle' || escort || expedition;
  if (escort) {
    const ally = choosePartner(s, owned, partnerId);
    $('intro').textContent = '與' + ally.name + '並肩出擊。兩艦存活 75 秒，或提前擊沉兩艘敵艦。';
  }
  if (expedition) {
    const run = book.run;
    $('intro').textContent =
      run && run.phase !== 'won'
        ? BY_ID[run.flag].name +
          '與' +
          BY_ID[run.ally].name +
          '正在遠征。已通過 ' +
          run.route.length +
          ' / 4 戰，返回海圖繼續。'
        : '選擇雙艦航線，經歷四場演習。戰間維修、改裝，通關獲得專屬塗裝。';
  }
  const cv = s.type === 'CV';
  if (!battle) {
    $('signature').innerHTML = icon('festival') + '海上煙火';
    $('signature').title = '按 F 或煙火按鈕施放煙火';
    if (mode === 'tour') $('intro').textContent = routesList[route].desc;
  } else {
    const skill = SKILLS[s.type];
    $('signature').innerHTML = icon(skill.id) + skill.name;
    $('signature').title = skill.desc;
  }
  document.querySelector('[data-mode="battle"]').innerHTML = icon(cv ? 'plane' : 'duel') + '單艦戰';
  document
    .querySelectorAll('[data-mode]')
    .forEach((btn) => btn.setAttribute('aria-pressed', btn.dataset.mode === mode));
  chartPreview({
    mode,
    stage: stageIndex,
    operation,
    route,
    ship: s,
    ally: choosePartner(s, owned, partnerId),
    run: book.run,
  });
  $('routes').title = expedition
    ? '檢視海圖與編隊'
    : escort
      ? '選擇僚艦與護航演習'
      : battle
        ? '選擇關卡與電腦對手'
        : mode === 'story'
          ? '查看艦歷航程'
          : '選擇臺灣航線';
  $('autoLabel').textContent = $('autoLabelSea').textContent = battle ? '自動戰鬥' : '自動航行';
  $('auto').title = battle ? (cv ? '自動操艦、閃避與派機' : '自動操艦、閃避與開砲') : '自動前往每一個航點';
  const launch = expedition
    ? book.run
      ? book.run.phase === 'won'
        ? '遠征戰果'
        : '繼續遠征'
      : '規劃遠征'
    : unlocked(s)
      ? escort
        ? '編隊出擊'
        : battle
          ? cv
            ? '航母出擊'
            : '開始對戰'
          : '開始航行'
      : cv
        ? battle
          ? '免費體驗'
          : '免費試飛'
        : '研發艦艇';
  $('startBtn').innerHTML = '<img src="art/helm.svg" alt="">' + launch;
  document
    .querySelectorAll('#cards button')
    .forEach((el) => el.setAttribute('aria-pressed', el.dataset.id === s.id));
  soundIcon();
}
function card(s, action = 'select') {
  if (action === 'select') return berth(s, unlocked(s), complete.has(s.id));
  return `<button class="card ${unlocked(s) ? '' : 'locked'}" data-id="${s.id}" data-do="${action}" aria-label="${s.name} ${TYPES[s.type].name}${unlocked(s) ? '' : ' 未研發'}">
    <img src="${modelArt(s)}" alt="" draggable="false" loading="lazy">
    <span class="rank">${s.tier} ${icon(s.type)}</span>${!unlocked(s) ? icon('lock') : complete.has(s.id) ? icon('medal') : ''}
    <span class="caption"><strong>${s.name}</strong><span>${TYPES[s.type].name}</span></span>
  </button>`;
}
function scrollArrows() {
  const box = $('cards');
  $('prev').disabled = box.scrollLeft < 2;
  $('next').disabled = Math.ceil(box.scrollLeft + box.clientWidth) >= box.scrollWidth - 1;
}
function filters(active) {
  return ['all', ...Object.keys(TYPES)]
    .map(
      (t) =>
        `<button data-type="${t}" aria-pressed="${t === active}">${TYPES[t] ? icon(t) + TYPES[t].name : '全部'}</button>`,
    )
    .join('');
}
function renderCards(reveal = false) {
  $('filters').innerHTML = filters(filter);
  $('cards').innerHTML = ROSTER.filter((s) => filter === 'all' || s.type === filter)
    .map((s) => card(s))
    .join('');
  updateFeature();
  const active = $('cards').querySelector('[aria-pressed=true]');
  $('cards').scrollLeft =
    reveal && active
      ? Math.max(0, active.offsetLeft - $('cards').clientWidth / 2 + active.clientWidth / 2)
      : 0;
  scrollArrows();
}
$('filters').onclick = (e) => {
  const t = e.target.closest('[data-type]')?.dataset.type;
  if (!t) return;
  filter = t;
  if (filter !== 'all' && current.type !== t) current = ROSTER.find((s) => s.type === t);
  renderCards();
  save();
};
$('cards').onclick = (e) => {
  const btn = e.target.closest('button');
  if (!btn) return;
  selectBerth(btn);
  if (
    matchMedia('(max-width:875px), (max-width:1050px) and (max-aspect-ratio:1/1)').matches &&
    $('harbor').getBoundingClientRect().top < -60
  )
    $('harbor').scrollIntoView({ behavior: motionPreference(), block: 'start' });
};
const motionPreference = () =>
  matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth';
function selectBerth(btn) {
  current = BY_ID[btn.dataset.id];
  updateFeature();
  const rail = $('cards');
  const left = btn.offsetLeft - rail.scrollLeft;
  const excess = left + btn.offsetWidth - rail.clientWidth;
  if (left < 4 || excess > -4)
    rail.scrollBy({ left: left < 4 ? left - 4 : excess + 4, behavior: motionPreference() });
  save();
}
wireShipSwitch((step) => {
  const rail = $('cards');
  const selected = rail.querySelector('[aria-pressed=true]');
  selectBerth(
    step > 0
      ? selected?.nextElementSibling || rail.firstElementChild
      : selected?.previousElementSibling || rail.lastElementChild,
  );
});
$('cards').onscroll = scrollArrows;
window.addEventListener('resize', scrollArrows);
for (const [id, sign] of [
  ['prev', -1],
  ['next', 1],
]) {
  $(id).onclick = () =>
    $('cards').scrollBy({ left: sign * $('cards').clientWidth, behavior: motionPreference() });
}
$('sound').onclick = () => {
  muted = !muted;
  soundIcon();
  save();
};
$('auto').onclick = () => {
  auto = !auto;
  updateFeature();
  save();
};
$('home').onclick = () => {
  filter = 'all';
  renderCards(true);
};
$('playModes').onclick = (e) => {
  const button = e.target.closest('button');
  if (!button) return;
  mode = button.dataset.mode;
  updateFeature();
  save();
  if (mode === 'escort') prepareEscort();
  if (mode === 'expedition') expeditionMap(current, partnerId);
};
function closeViewer() {
  disposeViewer?.();
  disposeViewer = undefined;
}
function open(title, content, name = '', back = null) {
  closeViewer();
  backAction = back;
  $('back').hidden = !back;
  dialog.className = name;
  $('windowTitle').textContent = title;
  document.querySelector('.windowXp').innerHTML = icon('star') + ' ' + xp.toLocaleString();
  panel.innerHTML = content;
  dialog.insertBefore($('saveNotice'), panel);
  if (!dialog.open) dialog.showModal();
  $('close').focus({ preventScroll: true });
  panel.scrollTop = 0;
}
$('close').onclick = () => dialog.close();
$('back').onclick = () => backAction?.();
dialog.addEventListener('close', () => {
  if (!dialog.open) {
    closeViewer();
    document.body.append($('saveNotice'));
  }
});
dialog.addEventListener('click', (e) => {
  if (e.target !== dialog) return;
  const r = dialog.getBoundingClientRect();
  if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dialog.close();
});
function tree() {
  open(
    '日本科技樹',
    `<p class="lead">單艦戰每場獲得 80–200 研發點，遠征每場勝利獲得 120–400 點。觀光或艦歷每個航點獲得 ${legReward} 點，完航再得 ${finishReward} 點。</p>
    <div class="tree">${Object.entries(TYPES)
      .map(
        ([key, t]) =>
          `<div class="line"><h3>${icon(key)}${t.name}</h3>${SHIPS.filter((s) => s.type === key)
            .map(
              (s) =>
                `<button class="node ${unlocked(s) ? 'ready' : ''}" data-id="${s.id}">
         <img src="${modelArt(s)}" alt=""><b>${s.tier}　${s.name}</b>
         <span>${unlocked(s) ? icon('check') + ' 已入列' : icon('star') + ' ' + s.cost}</span>
        </button>`,
            )
            .join('')}</div>`,
      )
      .join('')}</div>
    <small>各線依遊戲階級排列。島風、高雄、赤城為初始贈艦，可直接使用。</small>`,
    'wide',
  );
  panel.onclick = (e) => {
    const btn = e.target.closest('[data-id]');
    if (btn) detail(BY_ID[btn.dataset.id], tree);
  };
}
function gallery(type = 'all') {
  open(
    '艦艇圖鑑',
    `<div class="catalogueBar"><div class="tabbar">${filters(type)}</div>
    <a href="ships/">${icon('book')} 搜尋艦名、年份與裝備 ${icon('right')}</a></div>
    <div class="gallery">${SHIPS.filter((s) => type === 'all' || s.type === type)
      .map((s) => card(s, 'read'))
      .join('')}</div>`,
    'wide',
  );
  panel.onclick = (e) => {
    const btn = e.target.closest('button');
    if (btn?.dataset.type) gallery(btn.dataset.type);
    if (btn?.dataset.id) detail(BY_ID[btn.dataset.id], () => gallery(type));
  };
}
function timeline() {
  const sorted = [...SHIPS].sort((a, b) => HISTORY[a.id].date.localeCompare(HISTORY[b.id].date));
  open(
    '歷史年表',
    `<div class="timeline">${sorted
      .map((s) => {
        const h = HISTORY[s.id];
        return `<button data-id="${s.id}"><time>${h.date}</time><img src="${s.art}" alt="">
      <div><small>${s.name}　/　${TYPES[s.type].name}</small><b>${h.event}</b></div>${icon('right')}</button>`;
      })
      .join('')}</div>`,
  );
  panel.onclick = (e) => {
    const btn = e.target.closest('button');
    const scroll = panel.scrollTop;
    if (btn)
      detail(BY_ID[btn.dataset.id], () => {
        timeline();
        panel.scrollTop = scroll;
      });
  };
}
function chronicle(h) {
  return `<article><small>${h.date}　／　史實紀事</small><h3>${h.event}</h3><p>${h.story}</p>
    <a href="${h.source}" target="_blank" rel="noopener noreferrer">史料來源 · ${h.publisher}</a></article>`;
}
function detail(s, back = null) {
  const h = HISTORY[s.id],
    t = TYPES[s.type],
    prev = BY_ID[s.prev];
  const needPrev = !unlocked(s) && !unlocked(prev);
  const action = unlocked(s)
    ? '設為出航艦'
    : needPrev
      ? '查看前置艦 ' + prev.name
      : xp < s.cost
        ? '尚缺 ' + (s.cost - xp) + ' 研發點'
        : '研發 ' + s.name + ' · ' + s.cost + ' 點';
  open(
    s.name + '　/　艦艇詳情',
    `<div class="dossier">
    <div>
      <div id="vessel"><img src="${panorama(s)}" alt="${s.name}插畫"><button id="view">${icon('compass')} 3D 賞艦</button></div>
      <button id="openPaint" class="exOpenPaint">${icon('medal')} 艦艇塗裝 · ${paints[book.paint].name} ${icon('right')}</button>
      <h3>${s.tier}　${s.name} <small>${s.id.toUpperCase()}</small></h3>
      <b>日本　·　${t.name}　·　${h.year} 年</b><p>${h.intro}</p>
      <div class="stats">${[
        ['航速', s.speed],
        ['機動', s.agility],
        ['武備', s.arms],
        ['裝甲', s.armor],
      ]
        .map(
          ([label, value]) => `<div>${label}<div><i style="width:${value}%"></i></div><b>${value}</b></div>`,
        )
        .join('')}</div>
      <small>遊戲評級 0–100。武備與裝甲供收藏比較，插畫與模型為藝術詮釋。</small>
      ${s.type === 'CV' ? `<button id="deckTrial" class="outline">${icon('plane')} 從${s.name}甲板起飛</button>` : ''}
    </div>
    <div><h3>${t.kit} · ${t.protection}裝甲</h3><p>${t.role}</p><b class="bonus">${icon('wheel')} ${t.bonus}</b>
      <div class="equipment">
      <h3>艦上裝備</h3><small>依艦歷選讀船舶常識，實際配備隨年代而異。</small>
      ${equipmentFor(s)
        .map(({ name, text }) => `<div><b>${equipmentIcon(name)}${name}</b><span>${text}</span></div>`)
        .join('')}
      <a href="ships/${s.id}.html" target="_blank" rel="noopener">閱讀${s.name}完整圖鑑與裝備出處</a></div>
      ${chronicle(h)}
    </div></div>
    <div class="dialogActions">
      <span>${unlocked(s) ? (complete.has(s.id) ? '艦歷航程已完成' : '已入列') : `前置艦 ${prev.name}　·　${s.cost} 研發點`}</span>
      <button id="select" class="primary" ${!unlocked(s) && !needPrev && xp < s.cost ? 'disabled' : ''}>${action}</button>
    </div>`,
    'detail',
    back,
  );
  panel.onclick = null;
  $('select').onclick = () => {
    if (needPrev) return detail(prev, () => detail(s, back));
    if (!unlocked(s)) {
      if (xp < s.cost) return;
      xp -= s.cost;
      owned.add(s.id);
      save();
      renderCards(true);
      return detail(s, back);
    }
    current = s;
    save();
    filter = 'all';
    renderCards(true);
    dialog.close();
  };
  if ($('deckTrial')) $('deckTrial').onclick = () => chooseCarrier(s);
  $('openPaint').onclick = () => paintShop(s, () => detail(s, back));
  $('view').onclick = async () => {
    const box = $('vessel');
    box.textContent = '載入模型中…';
    try {
      const { openViewer } = await import('./vessel-viewer.js');
      if (!box.isConnected || !dialog.open) return;
      box.textContent = '';
      disposeViewer = openViewer(box, s, book.paint);
    } catch (e) {
      console.error(e);
      box.textContent = '無法載入模型，請檢查瀏覽器的 WebGL 設定。';
    }
  };
}
async function paintShop(ship, back, choice = book.paint) {
  open('艦艇塗裝', paintSheet(book, ship, choice), 'exDialog', back);
  const box = $('exModel');
  panel.onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.paint && b.dataset.paint !== choice) paintShop(ship, back, b.dataset.paint);
    if (b.id === 'exPaintBack') back();
    if (b.id === 'exApply' && canPaint(book, choice)) {
      book.paint = choice;
      save();
      back();
    }
  };
  try {
    const { openViewer } = await import('./vessel-viewer.js');
    if (box.isConnected && dialog.open) disposeViewer = openViewer(box, ship, choice);
  } catch {
    box.textContent = '3D 預覽無法載入，仍可選擇塗裝。';
  }
}
const expeditionMap = expeditionDesk({
  book,
  owned,
  open,
  panel,
  save: () => {
    save();
    updateFeature();
  },
  depart: () => {
    dialog.close();
    sail({ expedition: true });
  },
  getAuto: () => auto,
  toggleAuto: () => {
    auto = !auto;
    save();
    updateFeature();
  },
  paint: paintShop,
});
function stars(mask) {
  const marks = [1, 2, 4];
  const count = marks.filter((bit) => mask & bit).length;
  return `<span class="trialStars" aria-label="累計 ${count} 星">${marks
    .map((bit) => `<i class="${mask & bit ? 'lit' : ''}">${icon('star')}</i>`)
    .join('')}</span>`;
}
function stages() {
  const skill = SKILLS[current.type];
  open(
    '選擇海戰',
    `<div class="briefing">${icon(skill.id)}<div><strong>${current.name} · ${skill.name}</strong>
    <span>冷卻 ${skill.cooldown} 秒</span><p>${skill.desc}</p></div></div>
    <div class="trialList">${STAGES.map(
      (stage, i) => `
      <button data-stage="${i}" aria-pressed="${stageIndex === i}">
        <div class="trialArt art${i}"><b>0${i + 1} / ${trials[i].sky}</b>${stars(medals[i])}</div>
        <div class="trialDetails"><strong>${stage.name}</strong><span>${difficulty[i]} · ${enemies[i].name}</span>
        <p>${icon('medal')}${trials[i].goal}</p></div>
      </button>`,
    ).join('')}</div>
      <p class="rules">90 秒內擊沉對手或在時間到時耐久領先，即可獲得第一星。獲勝時達成關卡目標、完成一次完美閃避，各可再拿一星。額外兩星可以分場取得，首次各得 50 研發點。</p>
      <small>演習設於虛構群島，艦艇配對與天候為遊戲設計。戰後可閱讀史實與出處。</small>`,
    'trialDialog',
  );
  panel.onclick = (e) => {
    const button = e.target.closest('[data-stage]');
    if (!button) return;
    stageIndex = Number(button.dataset.stage);
    save();
    updateFeature();
    dialog.close();
  };
}
function prepareEscort() {
  const selected = choosePartner(current, owned, partnerId);
  open(
    '艦隊戰 · 護航演習',
    briefing({
      flagship: current,
      candidates: partnerOptions(current, owned),
      selected,
      index: operation,
      marks: fleetStars,
      stars,
      auto,
      unlocked: unlocked(current),
    }),
    'opDialog',
  );
  const roster = panel.querySelector('.opRoster');
  const active = roster.querySelector('[aria-pressed=true]');
  roster.scrollLeft = Math.max(0, active.offsetLeft - roster.offsetLeft - roster.clientWidth / 3);
  panel.onclick = (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;
    if (btn.dataset.operation !== undefined) {
      operation = Number(btn.dataset.operation);
      panel.querySelectorAll('[data-operation]').forEach((b) => b.setAttribute('aria-pressed', b === btn));
      panel.querySelector('.opPanorama').outerHTML = missionPreview(operation, stars(fleetStars[operation]));
      panel.querySelector('.opStory').textContent = operations[operation].story;
    } else if (btn.dataset.partner) {
      partnerId = btn.dataset.partner;
      panel.querySelectorAll('[data-partner]').forEach((b) => b.setAttribute('aria-pressed', b === btn));
      panel.querySelector('.opRole span').textContent = roleCopy(BY_ID[partnerId]);
      btn.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    } else if (btn.id === 'escortAuto') {
      auto = !auto;
      btn.setAttribute('aria-checked', auto);
    } else if (btn.id === 'sailEscort') {
      dialog.close();
      return sail();
    } else return;
    updateFeature();
    save();
  };
}
function escortResults(match, elapsed, report, carrier) {
  open(
    match.result === 'win' ? '護航成功' : '護航失敗',
    debrief(match, operation, report, stars, clockTime(elapsed)),
    'opDialog',
  );
  panel.onclick = null;
  $('redoEscort').onclick = () => {
    dialog.close();
    sail({ carrier });
  };
  $('chooseOperation').onclick = () => {
    if (match.result === 'win' && operation < operations.length - 1) operation++;
    save();
    updateFeature();
    prepareEscort();
  };
}
function routes() {
  if (mode === 'expedition') return expeditionMap(current, partnerId);
  if (mode === 'escort') return prepareEscort();
  if (mode === 'battle') return stages();
  if (mode === 'story') {
    open(
      current.name + ' · 艦歷航程',
      `<p class="lead">航行至群島間的四處浮標，依序閱讀${current.name}的故事。</p>
    <div class="logbook">${CHAPTERS[current.id].map(([name, story], i) => `<h3>0${i + 1}　${name}</h3><p>${story}</p>`).join('')}</div>
    <div class="dialogActions"><span>${complete.has(current.id) ? '已完成' : '4 航點'} · ${totalReward(CHRONICLE)} 研發點</span><button class="primary" id="ready">確認</button></div>`,
    );
    panel.onclick = null;
    $('ready').onclick = () => dialog.close();
    return;
  }
  open(
    '臺灣觀光 · 選擇航線',
    `<p class="lead">從基隆外海到澎湖，沿途有 22 個景點。隨時都可以放煙火，或按 C 切換視角賞景。</p>
    <div class="routeList">${VOYAGES.map((v, index) => {
      const i = index + 1;
      return `<button data-route="${i}" aria-pressed="${route === i}">
    <div><strong>${String(i).padStart(2, '0')}　${v.name} ${complete.has(keyFor(i)) ? icon('check') : ''}</strong>
      <p>${v.desc}</p>
      ${best[keyFor(i)] ? `<small>手動最佳　${clockTime(best[keyFor(i)])}</small>` : ''}</div>
    <div>${v.end - v.start + 1} 航點<b>${icon('star')} ${totalReward(v)}</b></div>
  </button>`;
    }).join('')}</div>`,
  );
  panel.onclick = (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;
    route = Number(btn.dataset.route);
    save();
    updateFeature();
    dialog.close();
  };
}
function settings() {
  open(
    '設定與操作',
    `<div class="options">
    <label>海面畫質<select id="quality"><option value="high">高畫質</option><option value="low">省電</option></select></label>
    <label>母港動畫<button id="ambient">${animateHarbor ? '已開啟' : '已關閉'}</button></label>
    <label>音效<button id="audio">${muted ? '已關閉' : '已開啟'}</button></label>
    <h3>群島遠征</h3>
    <p>每輪四戰，出航後編隊固定。雙艦都要存活，再依海域要求守到倒數結束、擊沉敵方旗艦或全殲敵隊。守備戰可提早全殲獲勝。戰後兩艦各修復 35 點並加裝一件裝備，或選擇完全修復。失敗可整補重試，回港保留出戰前進度。</p>
    <p>開啟自動戰鬥時，僚艦耐久低於 50 且遭攻擊會自動防守。使用 V 或按下僚艦命令後，這場由你指揮。完成一輪解鎖「紺海金浪」，累計通過六個海域可獲得「白潮」。可在海圖或艦艇詳情中預覽及套用塗裝。</p>
    <h3>雙艦護航演習</h3>
    <p>從已入列的驅逐艦、巡洋艦和戰艦挑一艘擔任僚艦。按 R 或點敵艦標記鎖定目標，按 V 切換僚艦集火或防守。兩艦存活 75 秒或擊沉全部敵艦就能獲勝。勝利得 260 點，落敗得 100 點。四場護航演習都是虛構任務，星級和單艦戰分開記錄。</p>
    <h3>單艦戰</h3>
    <p>90 秒內讓對方耐久歸零，或時間到時保有更多耐久。勝利獲 200 點、平手 120 點、落敗 80 點。按 G 切換自動戰鬥，隨時可以手動接手。</p>
    <p>按住 F 持續開砲，航母會派出三架艦載機。按 E 發動艦種戰技，裝填時也能用。島嶼可以擋住砲彈與魚雷，機隊仍可飛越。</p>
    <p>航速約 16 節時傷害加 3。敵艦在左舷或右舷 60° 到 120° 之間，水面艦攻擊再加 2。看小地圖上的扇形區，轉舵讓敵人進入射界。</p>
    <p>命中前 0.55 秒內按一下 Shift 閃避。最後 0.2 秒完成完美閃避，回復 20% 加速能量。4 秒內再按 F 或點「反擊」可跳過一次裝填，傷害加 3。航母會強化已起飛的機隊。自動模式會留 3 秒讓你手動反擊。</p>
    <h3>航母試飛</h3>
    <p>每趟可借用一艘航母試飛 3 分鐘，完成後可以再玩。W / S 控制升降，A / D 轉向，G 切換自動飛行。已入列的航母也可不限時間自由飛行。</p>
    <h3>車鐘與航速</h3>
    <p>用 ＋／− 或 W / S 逐檔改變車令，鬆手後仍保持檔位。點車令或按 X 停車，船會依慣性滑行。航速以節顯示，1 節等於每小時 1 海里，約 1.852 公里／小時。同一檔位的實際速度會隨船型而變。</p>
    <h3>航行操作</h3>
    <p>依序穿越金色浮標。自動航行會連續前往下一站，手動掌舵即可接手。手機可拖曳左下角的船舵，按住加速。靠岸前先減速，高速切換仍可能觸礁。全程手動完航即可挑戰航線最佳時間。</p>
    <div class="keys">${[
      ['W / S', '車鐘升、降檔'],
      ['X', '停車'],
      ['A / D', '左、右轉舵'],
      ['Shift', '加速／閃避'],
      ['F / 空白鍵', '開砲或派機／煙火／重新起飛'],
      ['E / Q', '發動海戰戰技'],
      ['R / V', '切換敵艦／切換僚艦命令'],
      ['G', '切換自動戰鬥或自動航行'],
      ['C', '切換視角'],
      ['H', '汽笛'],
      ['T / N', '天氣、時間'],
      ['P / Esc', '暫停'],
      ['M', '靜音'],
      ['拖曳', '轉動跟隨鏡頭'],
    ]
      .map(([key, desc]) => `<span><kbd>${key}</kbd>${desc}</span>`)
      .join('')}</div>
    <small>進度儲存在此瀏覽器。艦歷航程使用虛構群島，臺灣航線採比例縮圖。各艦史實與文獻可在圖鑑查閱。</small>
    <a href="https://sectools.tw/tools" target="_blank" rel="noopener">SecTools.tw　更多小遊戲</a>
  </div>`,
  );
  panel.onclick = null;
  $('quality').value = quality;
  $('quality').onchange = (e) => {
    quality = e.target.value;
    save();
  };
  $('ambient').onclick = (e) => {
    toggleMotion();
    e.currentTarget.textContent = animateHarbor ? '已開啟' : '已關閉';
  };
  $('audio').onclick = (e) => {
    $('sound').click();
    e.currentTarget.textContent = muted ? '已關閉' : '已開啟';
  };
}
function toggleMotion() {
  animateHarbor = !animateHarbor;
  updateFeature();
  save();
}
$('motionToggle').onclick = toggleMotion;
$('inspect').onclick = () => inspect(current);
async function inspect(s) {
  const h = HISTORY[s.id];
  open(
    s.name + '　/　3D 賞艦',
    `<div id="inspection">載入模型中…</div>
    <div class="sightLines" role="group" aria-label="模型視角">
      <button data-view="home">斜前方</button><button data-view="side">側舷</button>
      <button data-view="bow">艦艏</button><button data-view="deck">甲板</button>
      <button data-view="out" aria-label="縮小">−</button><button data-view="in" aria-label="放大">＋</button>
    </div>
    <div class="surveyNote">
      <div><b>${TYPES[s.type].name}　·　${h.year} 年</b>
      <p>拖曳旋轉，捲動或雙指縮放，雙擊復位。</p></div>
      <button id="surveyDetail" class="outline">${icon('book')}裝備與艦歷</button>
    </div>`,
    'survey',
  );
  const box = $('inspection');
  panel.onclick = (e) => {
    const view = e.target.closest('[data-view]')?.dataset.view;
    if (view) disposeViewer?.view?.(view);
  };
  $('surveyDetail').onclick = () => detail(s, () => inspect(s));
  try {
    const { openViewer } = await import('./vessel-viewer.js');
    if (!box.isConnected || !dialog.open) return;
    box.textContent = '';
    disposeViewer = openViewer(box, s, book.paint);
    if (!disposeViewer.view) panel.querySelector('.sightLines').hidden = true;
  } catch (e) {
    console.error(e);
    box.textContent = '無法載入模型，請檢查瀏覽器的 WebGL 設定。';
  }
}
$('research').onclick = tree;
$('points').onclick = tree;
$('archive').onclick = () => gallery();
$('details').onclick = () => detail(current);
$('history').onclick = timeline;
$('routes').onclick = routes;
$('settings').onclick = settings;
function results(s, voyage, elapsed, clear, record) {
  open(
    '航程完成',
    `<div class="report">
    <h3>${s.name}　·　${voyage.name}</h3>
    <p>用時 ${clockTime(elapsed)}　／　${clear ? '全程無碰撞' : '全程抵達'}${record ? '　·　手動新紀錄' : ''}</p>
    <b class="bonus">${icon('star')} 本趟獲得 ${totalReward(voyage)} 研發點</b>
    ${
      voyage.story
        ? chronicle(HISTORY[s.id])
        : `<div class="logbook">${TOUR_SPOTS.slice(voyage.start, voyage.end + 1)
            .map(
              (p) =>
                `<h3>${p.name}　<a href="${p.maps}" target="_blank" rel="noopener">地圖</a></h3><p>${p.desc}</p>`,
            )
            .join('')}</div>`
    }
    ${crosslink}<div class="dialogActions"><button id="toTree" class="outline">前往科技樹</button><button class="primary" id="nextRoute">下一條航線</button></div>
  </div>`,
  );
  panel.onclick = null;
  $('toTree').onclick = tree;
  $('nextRoute').onclick = () => {
    route = voyage.story ? 1 : (route % VOYAGES.length) + 1;
    mode = 'tour';
    save();
    updateFeature();
    routes();
  };
}
function battleResults(s, match, elapsed, carrier, record) {
  const { hits, shots, dodges, perfect, skills } = match.stats;
  const goals = ['勝利', trials[stageIndex].goal, '完美閃避'];
  const stage = STAGES[stageIndex];
  const result = { win: '對戰勝利', draw: '雙方平手', loss: '電腦勝出' }[match.result];
  open(
    result,
    `<div class="report">
    <div class="trialArt endArt art${stageIndex}">${stars(record.best)}<b>${stage.short}　/　${clockTime(elapsed)}</b></div>
    <div class="scoreLine"><span>${s.name} · 你</span><strong>${match.playerHP}  :  ${match.rivalHP}</strong><span>電腦 · ${enemies[stageIndex].name}</span></div>
    <div class="battleStats">
      <span><b>${hits} / ${shots}</b>命中 / 攻擊</span>
      <span><b>${dodges}</b>閃避</span>
      <span><b>${perfect}</b>完美閃避</span>
      <span><b>${skills}</b>${match.skill.name}</span>
    </div>
    <div class="goals">${goals.map((goal, i) => `<span class="${record.earned & (1 << i) ? 'earned' : ''}">${icon('star')}${goal}</span>`).join('')}</div>
    <b class="bonus">${icon('star')} 獲得 ${battleReward[match.result] + record.bonus} 研發點${record.bonus ? '（含新星獎勵 ' + record.bonus + ' 點）' : ''}</b>
    <p class="afterAction">${match.counterHits ? '反擊命中 ' + match.counterHits + ' 次。' : perfect ? '完美閃避後，4 秒內再按一次攻擊就能直接反擊。' : '砲彈即將命中時再閃避，最後 0.2 秒可觸發反擊。'} ${record.best === 7 ? '本關三星全數達成。' : '下一顆星　' + goals.find((goal, i) => !(record.best & (1 << i)))}</p>
    <h3>${stage.name}　<small>${stage.date}</small></h3>
    <p>${stage.story}</p><a href="${stage.source}" target="_blank" rel="noopener">史料來源 · ${stage.publisher}</a>
    ${crosslink}<div class="dialogActions"><button class="outline" id="retry">再玩一次</button><button class="primary" id="nextStage">${stageIndex === STAGES.length - 1 ? '選擇關卡' : '下一關 · ' + STAGES[stageIndex + 1].short}</button></div>
    </div>`,
  );
  panel.onclick = null;
  $('retry').onclick = () => {
    dialog.close();
    sail({ carrier });
  };
  $('nextStage').onclick = () => {
    if (stageIndex === STAGES.length - 1) return stages();
    stageIndex++;
    save();
    updateFeature();
    dialog.close();
    sail({ carrier });
  };
}
function chooseCarrier(preferred) {
  const selected = preferred.type === 'CV' ? preferred : BY_ID.akagi;
  const ships = SHIPS.filter((s) => s.type === 'CV');
  open(
    '航母體驗',
    `<p class="lead">選一艘航空母艦，從甲板起飛，穿越群島上空的光環。未研發也能試飛 3 分鐘，或試玩一場航母對戰。對戰時操控母艦，按 F 或點「派機」讓三架艦載機起飛、攻擊並返航。</p>
 <div class="hangar">${ships.map((s) => `<button data-cv="${s.id}" aria-pressed="${s === selected}"><img src="${modelArt(s)}" alt=""><strong>${s.name}</strong><small>${unlocked(s) ? '已入列' : '免費試飛'}</small></button>`).join('')}</div>
 <div class="flyHelp">${icon('plane')} 自動滑跑起飛 · W / S 升降 · A / D 轉向 · G 自動飛行</div>
 <div class="dialogActions">
 <button id="unlimited" class="outline">${unlocked(selected) ? '自由飛行' : '試玩航母對戰'}</button>
 <button id="flyNow" class="primary">${selected.name} · 試飛 3 分鐘</button>
 </div>`,
  );
  let chosen = selected;
  panel.onclick = (e) => {
    const btn = e.target.closest('[data-cv]');
    if (!btn) return;
    chosen = BY_ID[btn.dataset.cv];
    panel.querySelectorAll('[data-cv]').forEach((b) => b.setAttribute('aria-pressed', b === btn));
    $('unlimited').textContent = unlocked(chosen) ? '自由飛行' : '試玩航母對戰';
    $('flyNow').textContent = chosen.name + ' · 試飛 3 分鐘';
  };
  $('flyNow').onclick = () => {
    dialog.close();
    sail({ carrier: chosen, flight: true, limited: true });
  };
  $('unlimited').onclick = () => {
    dialog.close();
    sail({ carrier: chosen, flight: unlocked(chosen), limited: false });
  };
}
$('tryFlight').onclick = () => chooseCarrier(current);
function flightResults(ship, flight, finished) {
  open(
    finished ? '試飛完成' : '試飛新紀錄',
    `<div class="report">
 <h3>${ship.name} · 本趟穿越 ${flight.score} 環</h3><b class="bonus">${icon('wing')} 個人最佳 ${service.rings} 環</b>
 <p>${unlocked(ship) ? '這艘航母已入列，選擇「自由飛行」即可不限時間賞景。' : '試飛不消耗研發點，可隨時回來再玩。'}</p>
 <a href="ships/${ship.id}.html" target="_blank" rel="noopener">查看${ship.name}的艦上裝備與歷史</a>
 ${crosslink}
 <div class="dialogActions"><button id="pickFlight" class="outline">更換航母</button><button id="flyAgain" class="primary">再飛一次</button></div></div>`,
  );
  panel.onclick = null;
  $('pickFlight').onclick = () => chooseCarrier(ship);
  $('flyAgain').onclick = () => {
    dialog.close();
    sail({ carrier: ship, flight: true, limited: true });
  };
}
let game;
async function sail({ carrier, flight = false, limited = false, expedition = false } = {}) {
  if (busy) return;
  if (!expedition && !carrier && mode === 'expedition') return expeditionMap(current, partnerId);
  if (!expedition && !carrier && !unlocked(current))
    return current.type === 'CV' ? chooseCarrier(current) : detail(current, tree);
  busy = true;
  $('loading').hidden = false;
  const before = new Set(claimable().map((a) => a.id));
  const run = expedition ? book.run : null;
  const node = run ? passages[run.target] : null;
  const s = run ? BY_ID[run.flag] : carrier || current,
    escort = !!run || (!flight && mode === 'escort'),
    battle = !flight && (!!carrier || mode === 'battle' || escort),
    voyage = flight
      ? { flight: true, limited, name: limited ? '限時試飛' : '自由飛行', start: 0 }
      : battle
        ? {
            battle: true,
            escort,
            name: run ? '群島遠征' : escort ? '雙艦護航' : s.type === 'CV' ? '航母對戰' : '艦砲對戰',
            start: 0,
          }
        : mode === 'story'
          ? CHRONICLE
          : routesList[route],
    key = keyFor(voyage.story ? 0 : route);
  try {
    if (!game) {
      const useChart =
        query.has('chart') ||
        !$('c').getContext('webgl2', { antialias: true, powerPreference: 'high-performance' });
      game = useChart ? await import('./chart-game.js') : await import('./main.js');
    }
    $('port').hidden = true;
    // Persist the result before the sinking animation. The player may
    // return to port or reload while the last shot is still on screen.
    let report;
    function settleBattle(match) {
      if (report || !match?.result) return;
      recordBattle(service, match);
      if (run) {
        report = { reward: settleLeg(book, match) };
      } else if (escort) {
        report = escortReport(match, fleetStars[operation]);
        fleetStars[operation] = report.best;
      } else {
        report = evaluateTrial(stageIndex, match, medals[stageIndex]);
        medals[stageIndex] = report.best;
        if (match.result === 'win') wins.add(stageIndex);
      }
      xp += escort ? report.reward : battleReward[match.result] + report.bonus;
      save();
    }
    game.startGame({
      onBattleEnd: settleBattle,
      ship: s,
      voyage,
      livery: book.paint,
      expedition: run ? battlePlan(run) : undefined,
      stage: node || (escort ? operations[operation] : battle ? STAGES[stageIndex] : null),
      stageIndex: node?.stage ?? (escort ? operation : stageIndex),
      opponent: node ? node.enemies[0] : escort ? operations[operation].enemies[0] : enemies[stageIndex],
      ally: run ? BY_ID[run.ally] : escort ? choosePartner(s, owned, partnerId) : undefined,
      enemies: node ? node.enemies : escort ? operations[operation].enemies : undefined,
      auto: flight ? query.get('mode') === 'flight' && query.get('auto') === '1' : auto,
      quality,
      muted,
      chapters: CHAPTERS[s.id],
      date: HISTORY[s.id].date,
      onAudio(value) {
        muted = value;
        save();
        soundIcon();
      },
      onMode(value) {
        if (flight) return;
        auto = value;
        save();
      },
      onWaypoint() {
        xp += legReward;
        save();
      },
      onReturn(finished, elapsed, clear, manual, match) {
        if (flight) {
          const previous = service.rings;
          service.rings = Math.max(previous, match?.score || 0);
          if (service.rings > previous) save();
          $('port').hidden = false;
          renderCards(true);
          if (finished || service.rings > previous) {
            flightResults(s, match, finished);
            reportHonours(before);
          }
          return;
        }
        if (battle) {
          if (escort) clearEscortHUD();
          settleBattle(match);
          $('port').hidden = false;
          renderCards(true);
          if (!report) return;
          if (run) expeditionMap(s, run.ally, false, match);
          else if (escort) escortResults(match, elapsed, report, carrier);
          else battleResults(s, match, elapsed, carrier, report);
          if (!run) reportHonours(before);
          return;
        }
        const record = finished && manual && (!best[key] || elapsed < best[key]);
        if (record) best[key] = elapsed;
        if (finished) {
          xp += finishReward;
          complete.add(key);
        }
        save();
        $('port').hidden = false;
        renderCards(true);
        if (finished) {
          results(s, voyage, elapsed, clear, record);
          reportHonours(before);
        }
      },
    });
  } catch (e) {
    console.error(e);
    $('port').hidden = false;
    $('hud').hidden = true;
    $('c').hidden = true;
    open(
      '無法出航',
      '<p class="lead">場景載入失敗，請重新整理，或改用海圖模式。</p><button class="primary" id="tryChart">使用海圖模式</button>',
    );
    panel.onclick = null;
    $('tryChart').onclick = () => {
      const url = new URL(location.href);
      url.searchParams.set(
        'mode',
        run ? 'expedition' : flight ? 'flight' : escort ? 'escort' : battle ? 'battle' : mode,
      );
      url.searchParams.set('ship', s.id);
      url.searchParams.set('route', String(route));
      url.searchParams.set('stage', String((escort ? operation : stageIndex) + 1));
      if (escort) url.searchParams.set('ally', choosePartner(s, owned, partnerId).id);
      url.searchParams.set('chart', '1');
      url.searchParams.set('play', '1');
      location.href = url;
    };
  } finally {
    busy = false;
    $('loading').hidden = true;
  }
}
$('startBtn').onclick = () => sail();
renderCards(true);
if (query.get('mode') === 'flight') {
  const carrier = current.type === 'CV' ? current : BY_ID.akagi;
  if (query.has('play')) sail({ carrier, flight: true, limited: true });
  else chooseCarrier(carrier);
} else if (query.get('mode') === 'expedition') expeditionMap(current, partnerId, query.has('play'));
else if (query.has('play')) sail();
else if (mode === 'escort' && query.has('brief')) prepareEscort();
