import { observeViewport } from '../viewport.js';
import { icon } from '../icons.js';
import {
  SAVE_KEY,
  fleet,
  types,
  gear,
  zone,
  trialGame,
  jammed,
  stats,
  ratePerMin,
  cost,
  advance,
  upgrade,
  changeShip,
  assignEscort,
  barrage,
  focus,
  replay,
  restore,
  snapshot,
  burstCooldown,
  maxStage,
} from './engine.js?v=7';
import { createScene, compact } from './scene.js?v=7';
import { drawVehicle, isVehicle, loadArt } from './formation.js?v=7';
import { drawDrone, preloadDrones } from './drones.js?v=7';
import { createCutin } from './cutin.js?v=7';
observeViewport();
const imagesReady = Promise.all([
  preloadDrones(),
  ...['fighter', 'bomber', 'boat', 'sub'].map((name) =>
    loadArt(name)
      .decode()
      .catch(() => {}),
  ),
]);
let equipment = false;
const $ = (id) => document.getElementById(id);
const shapes = {
  scan: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5" opacity=".6"/><path d="M12 12V3a9 9 0 0 1 8 5Z" fill="currentColor"/><circle cx="8" cy="16" r="1" fill="currentColor"/>',
  swap: '<path d="M3 7h17l-4-4m5 14H4l4 4"/>',
  shield:
    '<path d="M12 2 3 6v6q0 6 9 10 9-4 9-10V6Z" fill="currentColor" fill-opacity=".25"/><path d="M12 6v12q5-3 5-6V9Z" fill="currentColor" stroke="none"/>',
  up: '<path d="m5 12 7-7 7 7M5 19l7-7 7 7" stroke-width="2.7"/>',
};
const mark = (id) =>
  shapes[id]
    ? '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none">' +
      shapes[id] +
      '</svg>'
    : icon(id);
for (const el of document.querySelectorAll('[data-icon]')) el.innerHTML = mark(el.dataset.icon);
const slots = [...document.querySelectorAll('[data-slot]')];
for (const button of slots)
  button.insertAdjacentHTML(
    'beforeend',
    '<span class="level"></span><span class="price"><img src="art/coin.svg" alt=""><b></b></span><span class="arrow">' +
      mark('up') +
      '</span><span class="note"></span>',
  );
const scene = createScene($('battle'));
const modal = $('modal');
const num = (v) => Math.round(v).toLocaleString('en-US');
const pad = (v) => String(v).padStart(2, '0');
const write = (el, text) => {
  if (el.textContent !== text) el.textContent = text;
};
let storage = true;
function read() {
  try {
    return localStorage.getItem(SAVE_KEY);
  } catch {
    storage = false;
    return null;
  }
}
const state = restore(read(), Date.now());
let g = state.g,
  campaign = null,
  finishAt = 0;
const cutin = createCutin($('cutin'), () => {
  $('console').inert = false;
  document.querySelector('header').inert = false;
  $('trial').inert = false;
  $('camera').inert = false;
  previous = 0;
  redraw();
  schedule();
});
const currentGear = (i) =>
  i === 7
    ? { ...gear[7], name: fleet[g.ship].vls ? '反潛直升機' : '水上偵察機' }
    : i === 2 && fleet[g.ship].vls
      ? { ...gear[i], name: '神盾雷達', label: '間隔' }
      : gear[i];
const skill = () => (fleet[g.ship].vls ? '垂直齊射' : '彈幕齊射');

let previous = 0,
  savedAt = 0,
  dirty = true,
  away = 0,
  lastDraw = 0,
  frame = 0,
  claimed = state.offline,
  toastTimer,
  noteTimer,
  phaseText = '';
let audio;
function audioOn() {
  try {
    if (!g.sound) return;
    audio ??= new AudioContext();
    if (audio.state === 'suspended') audio.resume().catch(() => {});
  } catch {
    g.sound = false;
  }
}
function effect(kind) {
  if (!g.sound || audio?.state !== 'running') return;
  const t = audio.currentTime;
  const bell = kind === 'clear' || kind === 'upgrade' || kind === 'ship';
  const boom = kind === 'burst' || kind === 'attack' || kind === 'repair';
  const osc = audio.createOscillator(),
    level = audio.createGain();
  osc.type = bell ? 'sine' : 'triangle';
  const duration = bell ? 0.21 : boom ? 0.32 : 0.1;
  osc.frequency.setValueAtTime(bell ? 640 : boom ? 144 : 260, t);
  osc.frequency.exponentialRampToValueAtTime(bell ? 980 : boom ? 23 : 34, t + duration);
  level.gain.setValueAtTime(0, t);
  level.gain.linearRampToValueAtTime(bell ? 0.048 : boom ? 0.17 : 0.069, t + 0.008);
  level.gain.exponentialRampToValueAtTime(0.0001, t + duration);
  osc.connect(level).connect(audio.destination);
  osc.start(t);
  osc.stop(t + duration);
}
for (const type of ['pointerdown', 'keydown']) document.addEventListener(type, audioOn, { capture: true });
function notify(message) {
  clearTimeout(toastTimer);
  write($('toasts'), message);
  toastTimer = setTimeout(() => write($('toasts'), ''), 1850);
}
function warn(message) {
  clearTimeout(noteTimer);
  write($('alert'), message);
  noteTimer = setTimeout(() => write($('alert'), ''), 3200);
}
function save() {
  if (!storage) return;
  try {
    const stamp = Date.now();
    localStorage.setItem(SAVE_KEY, snapshot(campaign ?? g, stamp));
    savedAt = stamp;
  } catch {
    storage = false;
    warn('瀏覽器無法保存進度，離開前請留意。');
  }
}
function statLabel(s, i) {
  if (i === 2 && s.vlsDelay) return s.vlsDelay.toFixed(1) + 's';
  if (i >= 4) return compact([s.main, s.secondary, s.sub, s.aircraft][i - 4]);
  return [compact(s.power), s.rate.toFixed(1) + ' 發', Math.round(s.crit * 100) + '%', compact(s.hp)][i];
}
function refresh() {
  const s = stats(g);
  write($('balance'), compact(g.coins));
  const ship = fleet[g.ship];
  const modern = !!ship.vls;
  $('game').classList.toggle('modern', modern);
  write($('trial').querySelector('span'), g.trial ? '結束試航' : '神盾試航');
  $('trial').title = g.trial ? '結束試航，回到原本的關卡' : '免費試航摩耶神盾艦，保留原本的戰鬥進度';
  $('trial').classList.toggle('active', !!g.trial);
  $('burst').setAttribute('aria-label', skill() + '必殺技');
  $('burst').title = skill() + '，命中所有目標、射速加倍 5 秒 · 空白鍵';
  if ($('burst').dataset.modern !== String(modern)) {
    $('burst').dataset.modern = String(modern);
    $('burst').querySelector('img').src = modern ? 'art/vls.svg' : 'art/salvo.svg';
    slots[2].querySelector('img').src = modern ? 'art/aegis.svg' : 'art/radar.svg';
    write(slots[2].querySelector('.part'), currentGear(2).name);
    slots[7].querySelector('img').src = modern ? 'art/helo.webp' : 'art/scoutplane.webp';
    write(slots[7].querySelector('.part'), currentGear(7).name);
  }
  write($('wave'), g.trial ? '神盾試航' : '第 ' + pad(g.stage) + ' 關');
  write($('location'), g.trial ? ship.name + '演習' : zone(g.stage));
  write($('score'), g.done + ' / ' + g.order.length);
  $('progress').style.transform = 'scaleX(' + g.done / g.order.length + ')';
  write($('shipName'), ship.id === 'ddg173' ? '金剛 173' : ship.name);
  write($('health'), compact(g.hp) + ' / ' + compact(s.hp));
  $('hull').style.transform = 'scaleX(' + g.hp / s.hp + ')';
  $('hull').classList.toggle('low', g.hp / s.hp < 0.32);
  $('switch').setAttribute(
    'aria-label',
    '更換防衛艦，目前為' + ship.name + (modern ? '神盾艦 ' + ship.roman : '戰列艦'),
  );
  $('coins').title = g.trial ? '試航專用金幣' : '金幣 ' + num(g.coins) + '，查看掛機收益';
  $('speed').textContent = g.speed + '×';
  $('speed').setAttribute('aria-label', '切換速度，目前 ' + g.speed + ' 倍');
  $('sound').title = g.sound ? '關閉音效' : '開啟音效';
  $('sound').setAttribute('aria-label', $('sound').title);
  if ($('sound').dataset.on !== String(g.sound)) {
    $('sound').innerHTML = mark(g.sound ? 'sound' : 'mute');
    $('sound').dataset.on = String(g.sound);
  }
  write($('camera'), g.view === 'orbit' ? '舷側視角' : '環艦視角');
  write($('deck'), equipment ? '看武器' : '看艦裝');
  $('deck').setAttribute('aria-label', equipment ? '切到武器升級' : '切到艦裝升級');
  $('auto').setAttribute('aria-checked', String(g.auto));
  for (const [i, b] of slots.entries()) {
    b.hidden = equipment ? ![1, 2, 3, 7].includes(i) : ![4, 5, 0, 6].includes(i);
    const item = currentGear(i),
      price = cost(g, i),
      ready = price <= g.coins;
    const line =
      item.label + ' ' + statLabel(s, i) + (price < Infinity ? ' → ' + statLabel(stats(g, i), i) : '');
    b.classList.toggle('ready', ready);
    b.disabled = price === Infinity;
    write(b.querySelector('.level'), 'Lv.' + g.levels[i]);
    write(b.querySelector('.price b'), price === Infinity ? '滿級' : compact(price));
    write(b.querySelector('.note'), line);
    b.setAttribute(
      'aria-label',
      item.name +
        '，等級 ' +
        g.levels[i] +
        '，' +
        line +
        (price === Infinity ? '，已滿級' : '，花費 ' + num(price) + ' 金幣升級'),
    );
  }
  dirty = false;
}
function dynamic() {
  const busy = g.cd > 0;
  const ship = fleet[g.ship];
  const slow = jammed(g);
  write(
    $('fire'),
    slow
      ? '干擾中　射速 −30%'
      : ship.vls
        ? 'VLS ×' + ship.vls + '　' + (g.vls > 0 ? g.vls.toFixed(1) + 's' : '就緒')
        : '自動迎擊',
  );
  $('fire').classList.toggle('slow', slow);
  if (g.phase === 'finished' && g.time >= finishAt && !modal.open) show('finished');
  $('burst').disabled = busy || g.phase !== 'fight' || !g.enemies.length;
  write($('burst').querySelector('b'), busy ? Math.ceil(g.cd) + 's' : '');
  write($('burst').querySelector('strong'), g.boost > 0 ? '射速加倍' : skill());
  $('burst')
    .querySelector('.disc')
    .style.setProperty('--fill', ((1 - g.cd / burstCooldown) * 100).toFixed(1) + '%');
  $('phase').hidden = !['repair', 'clear'].includes(g.phase);
  if (!$('phase').hidden) {
    write($('phaseName'), g.phase === 'repair' ? '整修中' : '第 ' + pad(g.stage) + ' 關守住了');
    const unlock = fleet.find((s) => s.at === g.stage + 1);
    const copy =
      g.phase === 'repair'
        ? '保留金幣與裝備，' + Math.ceil(g.left) + ' 秒後重試'
        : (phaseText || '準備下一關') +
          (unlock ? '　' + unlock.name + (unlock.vls ? '神盾艦' : '') + ' 已解鎖' : '');
    write($('phaseBody'), copy);
  }
}
function events() {
  if (!g.events.length) return;
  let noisy = false,
    store = false;
  for (const f of g.events) {
    scene.event(f);
    if (f.type !== 'shot' || !noisy) {
      effect(f.type);
      noisy = true;
    }
    if (f.type === 'supply') notify(fleet[g.escort].name + ' 補給　耐久 +' + compact(f.amount));
    if (f.type === 'boss') warn(types[f.kind].name + '來襲');
    if (f.type === 'finished') finishAt = g.time + 1.55;
    if (f.type === 'clear') phaseText = '過關獎勵　+' + compact(f.bonus) + ' 金幣';
    if (f.type === 'won') show('won');
    if (f.type === 'upgrade') {
      const item = currentGear(f.index);
      const button = slots[f.index];
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
        button.animate(
          [{ boxShadow: '0 0 20px #49ffcfb8, inset 0 0 25px #49ffcf68' }, { boxShadow: '0 0 0 transparent' }],
          { duration: 580 },
        );
      if (!g.auto)
        notify(
          item.name + ' Lv.' + g.levels[f.index] + '　' + item.label + ' ' + statLabel(stats(g), f.index),
        );
    }
    if (f.type !== 'shot' || f.loot) dirty = true;
    if (['upgrade', 'clear', 'won', 'ship', 'repair', 'burst'].includes(f.type)) store = true;
  }
  g.events.length = 0;
  if (store) save();
}
function redraw() {
  events();
  if (dirty) refresh();
  dynamic();
  scene.draw(g, stats(g).hp);
}
function schedule() {
  if (!frame && !document.hidden && !modal.open && $('cutin').hidden) frame = requestAnimationFrame(run);
}
function run(t) {
  frame = 0;
  if (document.hidden || modal.open || !$('cutin').hidden) return;
  if (t - lastDraw >= 1000 / 60 - 1) {
    let dt = previous ? Math.min(0.25, (t - previous) / 1000) * g.speed : 0;
    previous = lastDraw = t;
    while (dt > 0) {
      const slice = Math.min(dt, 1 / 30);
      advance(g, slice);
      dt -= slice;
    }
    redraw();
    if (Date.now() - savedAt > 4000) save();
  }
  schedule();
}
const statsBlock = () =>
  '<div class="metrics"><div>最高關卡<b>' +
  g.best +
  '</b></div><div>累積擊破<b>' +
  num(g.kills) +
  '</b></div><div>金幣<b>' +
  compact(g.coins) +
  '</b></div></div>';
const links =
  '<nav><a href="../">返回母港</a><a href="../fleet/">星潮艦隊</a><a href="air/">日本海軍機</a><a href="history/">海軍史</a><a href="https://sectools.tw/?utm_source=ship&amp;utm_medium=referral&amp;utm_campaign=defense">SecTools.tw</a></nav>';
const action = (label, key = 'play', cls = 'primary') =>
  '<button class="' + cls + '" data-do="' + key + '">' + label + '</button>';
function hangar() {
  const ships = Array.from(fleet.entries()).sort((a, b) => a[1].at - b[1].at);
  const grid = (modern) =>
    '<div class="hangar">' +
    ships
      .filter(([, s]) => !!s.vls === modern)
      .map(([i, s]) => {
        const locked = g.best < s.at;
        const url = modern
          ? 'https://www.mod.go.jp/msdf/equipment/ships/ddg/' + s.info + '/'
          : '../ships/' + s.id + '.html';
        const active = g.ship === i;
        return (
          '<article class="berth ' +
          (active ? 'selected' : '') +
          '"><div class="port"><a href="' +
          url +
          '" target="_blank" rel="noopener" title="查看' +
          s.name +
          '艦艇資料"><b>' +
          s.name +
          '</b> ' +
          s.roman +
          '</a><img alt="" src="art/' +
          s.id +
          '.webp"></div><small>' +
          s.perk +
          '</small><div><button data-ship="' +
          i +
          '" ' +
          (locked || active ? 'disabled' : '') +
          '>' +
          (active ? '出戰中' : locked ? '通過 ' + (s.at - 1) + ' 關' : '出戰') +
          '</button>' +
          (modern ? '<button data-trial="' + i + '">試航</button>' : '') +
          '</div></article>'
        );
      })
      .join('') +
    '</div>';
  const choice = ships.filter(([i, s]) => i !== g.ship && s.at <= g.best);
  const support = choice.length
    ? '<div class="escort"><label>支援艦 <select id="escort"><option value="-1">未編入</option>' +
      choice
        .map(
          ([i, s]) =>
            '<option value="' +
            i +
            '" ' +
            (i === g.escort ? 'selected' : '') +
            '>' +
            s.name +
            (s.vls ? ' ' + s.roman : '') +
            '</option>',
        )
        .join('') +
      '</select></label><select aria-label="支援方式" id="role"><option value="fire">火力支援</option><option value="repair" ' +
      (g.role === 'repair' ? 'selected' : '') +
      '>補給維修</option></select><button data-do="assign">編入</button></div>'
    : '<p>通過第 2 關後可編入首艘支援艦。</p>';
  return (
    support +
    '<p>共用裝備等級，換艦保留耐久比例。點艦名可查看艦艇資料。</p><h3>二戰戰列艦</h3>' +
    grid(false) +
    '<h3>現代神盾護衛艦</h3><p>垂直發射系統（VLS）會自動攔截多個海面與空中目標。升級神盾雷達可縮短發射間隔並提高飛彈威力。</p>' +
    grid(true)
  );
}
function practice(ship) {
  if (!campaign) {
    save();
    campaign = g;
  }
  g = ship === null ? campaign : trialGame(ship);
  if (ship === null) campaign = null;
  else {
    g.sound = campaign.sound;
    g.view = campaign.view;
  }
  if (modal.open) modal.close();
  scene.event({ type: 'ship' });
  phaseText = '';
  previous = 0;
  dirty = true;
  notify('');
  warn(g.trial ? '試航限定金幣與裝備，原進度已保留' : '已回到原本的關卡');
  redraw();
  schedule();
}
function show(which) {
  if (g.phase === 'finished') which = 'finished';
  if (g.trial && ['coins', 'fleet', 'pause'].includes(which)) which = 'trial';
  modal.classList.toggle('wide', which === 'fleet');
  const resume = action('繼續戰鬥');
  const cash =
    '<p>離開頁面或切到背景滿 1 分鐘後，按最高關卡每分鐘累積 <strong>' +
    num(ratePerMin(g)) +
    ' 金幣</strong>，最多計算 8 小時。回來時自動入帳，關卡從離開時繼續。</p>';
  const local = storage
    ? '進度自動保存在這個瀏覽器。清除網站資料會一併移除存檔。'
    : '目前無法保存進度，請允許瀏覽器儲存網站資料。';
  let title, html;
  switch (which) {
    case 'stage': {
      title = '防衛記錄';
      const boss = Math.ceil(g.stage / 5) * 5;
      const head = types[boss % 10 ? 'boss' : 'leviathan'].name;
      html =
        (g.trial
          ? '<p>神盾試航演習，由利維坦要塞率領海空編隊。</p>'
          : statsBlock() +
            '<p>第 ' +
            g.stage +
            ' 關・' +
            zone(g.stage) +
            '，已擊破 ' +
            g.done +
            ' 個目標。每五關出現頭目，' +
            (g.stage === boss ? '本關迎戰' + head : '下一場是第 ' + boss + ' 關的' + head) +
            '。</p>') + '<h3>海空目標圖鑑</h3>';
      for (const [kind, type] of Object.entries(types))
        html +=
          '<div class="sheetRow"><canvas aria-hidden="true" width="164" height="120" data-drone="' +
          kind +
          '"></canvas><div><b>' +
          type.name +
          '</b><small>' +
          type.note +
          '</small></div></div>';
      html += resume;
      break;
    }
    case 'fleet':
      title = '更換防衛艦';
      html = hangar() + resume;
      break;
    case 'trial':
    case 'finished': {
      const finished = which === 'finished';
      title = finished ? (g.hp ? '試航成功' : '試航結束') : '神盾試航';
      html =
        '<p>' +
        fleet[g.ship].name +
        '　' +
        fleet[g.ship].roman +
        '　·　擊破 ' +
        g.kills +
        ' 個目標</p><p>本次試航的金幣與升級只在演習中生效。結束後會回到原本的關卡。</p>' +
        (finished ? action('返回原關卡', 'return') : action('繼續試航')) +
        '<h3>重新試航</h3><div class="practiceList">' +
        fleet
          .map((s, i) =>
            s.vls
              ? '<button data-trial="' +
                i +
                '"><img alt="" src="art/' +
                s.id +
                '.webp">' +
                s.name +
                '　VLS ×' +
                s.vls +
                '</button>'
              : '',
          )
          .join('') +
        '</div>' +
        (finished ? '' : action('結束試航', 'return', 'secondary'));
      break;
    }
    case 'coins':
      title = '掛機收益';
      html = statsBlock() + cash + '<p>' + local + '</p>' + resume;
      break;
    case 'help':
      title = '防衛手冊';
      html =
        '<h3>守住 100 關</h3><p>戰艦會自動迎擊。點選目標可指定集火，並追加一次攻擊。按右側必殺技或空白鍵攻擊所有目標，再獲得 5 秒雙倍射速。技能冷卻 24 秒。點一下畫面即可略過演出。</p><h3>擊破賺金幣，點裝備升級</h3><p>主砲對付大目標，副砲優先攔截無人艇，防空砲追蹤空中威脅，反潛裝備對付水下目標。點「看艦裝」可強化艦載機與其他裝備。二戰艦帶水上偵察機，現代艦帶反潛直升機。裝填機增加射速，雷達提高雙倍暴擊機率，裝甲帶提升耐久。砲管、彈架、雷達與裝甲會隨等級逐步改裝。開啟「自動升級」會持續消費金幣，優先強化火力。</p><h3>換艦與整修</h3><p>每關開始補滿耐久，失守後保留裝備和金幣，自動整修重試。點左下艦名可更換旗艦，並選一艘已解鎖的僚艦提供砲火或維修。</p><h3>神盾艦與垂直發射系統</h3><p>通過第 15、25、40 關，依序解鎖金剛 DDG-173、愛宕及摩耶。神盾雷達會自動鎖定多個海面與空中目標，以垂直發射系統（VLS）攔截。升級雷達可提高暴擊率和飛彈威力，縮短發射間隔。想先體驗可選「神盾試航」。</p>' +
        cash +
        '<p>本作取材自二戰日本戰列艦與現代神盾護衛艦。跨年代演習屬架空情節，艦艇能力及裝備數值為遊戲設定。</p>' +
        resume +
        links;
      break;
    case 'won':
      title = '全線守住了';
      html =
        statsBlock() +
        '<p>你已完成全部 ' +
        maxStage +
        ' 關。可以保留裝備、金幣與防衛艦，再次從第 1 關出發。</p>' +
        action('保留裝備，再次出航', 'replay') +
        links;
      break;
    default:
      title = '戰鬥暫停';
      html = statsBlock() + resume + action('防衛手冊', 'help', 'secondary') + '<p>' + local + '</p>' + links;
  }
  $('heading').textContent = title;
  $('content').innerHTML = html;
  $('close').hidden = which === 'won';
  if (which === 'stage')
    imagesReady.then(() => {
      for (const el of $('content').querySelectorAll('[data-drone]')) {
        const kind = el.dataset.drone,
          ctx = el.getContext('2d');
        if (isVehicle(kind)) drawVehicle(ctx, kind, 82, 60, 120, Math.PI, 0);
        else drawDrone(ctx, kind, 82, 62, 145, 0);
      }
    });
  if (!modal.open) modal.showModal();
  modal.scrollTop = 0;
  previous = 0;
  save();
}
function dismiss() {
  if (g.phase === 'won') return;
  modal.close();
}
modal.oncancel = (e) => {
  if (g.phase === 'won') e.preventDefault();
};
modal.onclose = () => {
  if (g.phase === 'finished') return practice(null);
  previous = 0;
  dirty = true;
  redraw();
  schedule();
};
modal.onclick = (e) => {
  if (e.target === modal) {
    const box = modal.getBoundingClientRect();
    if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom)
      dismiss();
  }
  const button = e.target.closest('button');
  if (!button) return;
  if (button.dataset.trial !== undefined) return practice(Number(button.dataset.trial));
  if (button.dataset.do === 'assign') {
    if (assignEscort(g, Number($('escort').value), $('role').value)) {
      notify(g.escort >= 0 ? fleet[g.escort].name + ' 支援就位' : '已解除支援');
      dismiss();
    }
    return;
  }
  if (button.dataset.do === 'return') return practice(null);
  if (button.dataset.ship !== undefined) {
    if (changeShip(g, Number(button.dataset.ship))) notify(fleet[g.ship].name + ' 出戰');
    dismiss();
  }
  if (button.dataset.do === 'replay') {
    replay(g);
    save();
    dismiss();
  }
  if (button.dataset.do === 'help') show('help');
  if (button.dataset.do === 'play' || button.id === 'close') dismiss();
};
for (const id of ['pause', 'stage', 'help', 'coins', 'switch'])
  $(id).onclick = () => show(id === 'switch' ? 'fleet' : id);
$('trial').onclick = () => practice(g.trial ? null : undefined);
$('camera').onclick = () => {
  g.view = g.view === 'orbit' ? 'side' : 'orbit';
  scene.event({ type: 'ship' });
  dirty = true;
  redraw();
  save();
};
$('deck').onclick = () => {
  equipment = !equipment;
  dirty = true;
  redraw();
};
$('speed').onclick = () => {
  g.speed = g.speed === 3 ? 1 : g.speed + 1;
  dirty = true;
  save();
};
$('sound').onclick = () => {
  g.sound = !g.sound;
  audioOn();
  dirty = true;
  effect('upgrade');
  save();
};
$('auto').onclick = () => {
  g.auto = !g.auto;
  dirty = true;
  save();
  notify(g.auto ? '自動升級已開啟，優先強化火力' : '已切換為手動升級');
};
$('burst').onclick = () => {
  const count = g.enemies.length;
  if (!barrage(g)) return;
  save();
  if (!cutin.play(fleet[g.ship], count)) return redraw();
  $('console').inert = true;
  document.querySelector('header').inert = true;
  $('trial').inert = true;
  $('camera').inert = true;
};
for (const [i, b] of slots.entries())
  b.onclick = () => {
    if (upgrade(g, i)) redraw();
    else notify('還差 ' + compact(cost(g, i) - g.coins) + ' 金幣');
  };
$('battle').onclick = (e) => {
  const rect = $('battle').getBoundingClientRect(),
    id = scene.select(e.clientX - rect.left, e.clientY - rect.top);
  if (id && focus(g, id)) redraw();
};
document.addEventListener('keydown', (e) => {
  if (modal.open || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  if (!$('cutin').hidden) {
    if (['Escape', 'Space', 'Enter'].includes(e.code)) {
      e.preventDefault();
      cutin.skip();
    }
    return;
  }
  if (e.key === 'Escape' || e.code === 'KeyP') show('pause');
  if (e.code === 'Space' && !e.target.closest('a,button:focus-visible')) {
    e.preventDefault();
    $('burst').click();
  }
});
function reportOffline() {
  if (claimed) {
    warn('離線收益　+' + num(claimed) + ' 金幣，已入帳');
    claimed = 0;
  }
}
function leave() {
  if (away) return;
  away = Date.now();
  save();
  if (frame) cancelAnimationFrame(frame);
  frame = 0;
  previous = 0;
}
function enter() {
  if (away) {
    const now = Date.now();
    const fromDisk = read();
    if (fromDisk) {
      const back = restore(fromDisk, now);
      if (campaign) campaign = back.g;
      else g = back.g;
      claimed = back.offline;
      dirty = true;
    }
    away = 0;
    save();
    reportOffline();
  }
  if (g.phase === 'won') show('won');
  previous = 0;
  redraw();
  schedule();
}
window.addEventListener('pagehide', leave);
window.addEventListener('pageshow', (e) => {
  if (e.persisted) enter();
});
document.addEventListener('visibilitychange', () => (document.hidden ? leave() : enter()));
new ResizeObserver(() => {
  scene.resize();
  redraw();
}).observe($('battle'));
if (!storage) warn('瀏覽器無法儲存進度');
reportOffline();
save();
enter();
