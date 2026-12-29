import { observeViewport } from '../viewport.js';
import { icon } from '../icons.js';
import {
  SAVE_KEY,
  fleet,
  types,
  gear,
  zone,
  plan,
  stats,
  ratePerMin,
  cost,
  advance,
  upgrade,
  changeShip,
  barrage,
  focus,
  replay,
  restore,
  snapshot,
  burstCooldown,
  maxStage,
} from './engine.js?v=4';
import { createScene, compact } from './scene.js?v=4';
import { drawDrone } from './drones.js';
observeViewport();
const $ = (id) => document.getElementById(id);
const shapes = {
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
let g = state.g;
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
    localStorage.setItem(SAVE_KEY, snapshot(g, stamp));
    savedAt = stamp;
  } catch {
    storage = false;
    warn('瀏覽器無法保存進度，離開前請留意。');
  }
}
function statLabel(s, i) {
  return [compact(s.power), s.rate.toFixed(1) + ' 發', Math.round(s.crit * 100) + '%', compact(s.hp)][i];
}
function refresh() {
  const s = stats(g);
  write($('balance'), compact(g.coins));
  write($('wave'), '第 ' + pad(g.stage) + ' 關');
  write($('location'), zone(g.stage));
  write($('score'), g.done + ' / ' + g.order.length);
  $('progress').style.transform = 'scaleX(' + g.done / g.order.length + ')';
  write($('shipName'), fleet[g.ship].name);
  write($('health'), compact(g.hp) + ' / ' + compact(s.hp));
  $('hull').style.transform = 'scaleX(' + g.hp / s.hp + ')';
  $('hull').classList.toggle('low', g.hp / s.hp < 0.32);
  $('switch').setAttribute('aria-label', '更換防衛艦，目前為' + fleet[g.ship].name);
  $('coins').title = '金幣 ' + num(g.coins) + '，查看掛機收益';
  $('speed').textContent = g.speed + '×';
  $('speed').setAttribute('aria-label', '切換速度，目前 ' + g.speed + ' 倍');
  $('sound').title = g.sound ? '關閉音效' : '開啟音效';
  $('sound').setAttribute('aria-label', $('sound').title);
  if ($('sound').dataset.on !== String(g.sound)) {
    $('sound').innerHTML = mark(g.sound ? 'sound' : 'mute');
    $('sound').dataset.on = String(g.sound);
  }
  $('auto').setAttribute('aria-checked', String(g.auto));
  for (const [i, b] of slots.entries()) {
    const item = gear[i],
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
  $('burst').disabled = busy || g.phase !== 'fight' || !g.enemies.length;
  write($('burst').querySelector('b'), busy ? Math.ceil(g.cd) + 's' : '');
  write($('burst').querySelector('strong'), g.boost > 0 ? '射速加倍' : '彈幕齊射');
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
        : (phaseText || '準備下一關') + (unlock ? '　' + unlock.name + ' 已解鎖' : '');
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
    if (f.type === 'boss') warn('空中母艦來襲');
    if (f.type === 'clear') phaseText = '過關獎勵　+' + compact(f.bonus) + ' 金幣';
    if (f.type === 'won') show('won');
    if (f.type === 'upgrade') {
      const item = gear[f.index];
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
  if (!frame && !document.hidden && !modal.open) frame = requestAnimationFrame(run);
}
function run(t) {
  frame = 0;
  if (document.hidden || modal.open) return;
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
  '</b></div><div>累積擊落<b>' +
  num(g.kills) +
  '</b></div><div>金幣<b>' +
  compact(g.coins) +
  '</b></div></div>';
const links =
  '<nav><a href="../">返回母港</a><a href="../ships/">艦艇圖鑑</a><a href="https://sectools.tw/?utm_source=ship&amp;utm_medium=referral&amp;utm_campaign=defense">SecTools.tw</a></nav>';
const action = (label, key = 'play', cls = 'primary') =>
  '<button class="' + cls + '" data-do="' + key + '">' + label + '</button>';
function show(which) {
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
      html =
        statsBlock() +
        '<p>第 ' +
        g.stage +
        ' 關・' +
        zone(g.stage) +
        '，共 ' +
        plan(g.stage).length +
        ' 架。每五關迎戰空中母艦，' +
        (g.stage === boss ? '本關有母艦出沒。' : '下次出現在第 ' + boss + ' 關。') +
        '</p><h3>無人機圖鑑</h3>';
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
      html = '<p>裝備等級由全艦隊共用。換艦時保留目前的耐久比例，點艦名可查看真實艦歷。</p>';
      for (const [i, s] of fleet.entries()) {
        const locked = g.best < s.at;
        html +=
          '<div class="sheetRow"><img alt="" src="art/' +
          s.id +
          '.webp"><div><a href="../ships/' +
          s.id +
          '.html" target="_blank" rel="noopener"><strong>' +
          s.name +
          '</strong>' +
          s.roman +
          '</a><small>' +
          s.perk +
          '</small></div><button data-ship="' +
          i +
          '" ' +
          (locked || g.ship === i ? 'disabled' : '') +
          '>' +
          (g.ship === i ? '出戰中' : locked ? '通過第 ' + (s.at - 1) + ' 關' : '出戰') +
          '</button></div>';
      }
      html += resume;
      break;
    case 'coins':
      title = '掛機收益';
      html = statsBlock() + cash + '<p>' + local + '</p>' + resume;
      break;
    case 'help':
      title = '防衛手冊';
      html =
        '<h3>守住 100 關</h3><p>戰艦會自動迎擊。點選無人機可指定集火並追加一發砲擊。按「彈幕齊射」或空白鍵攻擊所有目標，再獲得 5 秒雙倍射速。技能冷卻 24 秒。</p><h3>擊落賺金幣，點裝備升級</h3><p>高射砲提高威力，裝填機增加射速，雷達提高雙倍暴擊機率，裝甲帶提升耐久。開啟「自動升級」會持續消費金幣，優先強化火力。</p><h3>換艦與整修</h3><p>每關開始補滿耐久，失守後保留裝備和金幣，自動整修重試。通過第 5、10 關可換上長門和大和。</p>' +
        cash +
        '<p>本作取材自二戰日本戰列艦。無人機來襲屬架空情節，艦艇能力及裝備數值為遊戲設定。</p>' +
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
  for (const el of $('content').querySelectorAll('[data-drone]'))
    drawDrone(el.getContext('2d'), el.dataset.drone, 82, 62, 145, 0);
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
  if (barrage(g)) redraw();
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
      g = back.g;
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
