import { worldHTML, mountWorld } from './world.js?v=4';
import { createShipyard } from './shipyard.js?v=4';
import { modRank } from './industry.js?v=4';
import { knots } from './atlas.js?v=4';
import { icon } from '../icons.js';
import { BY_ID } from '../fleet.js';
import { exchange } from './sortie-fx.js?v=2';
import { paintScene, paintShips } from './scenes.js?v=4';
import { townHTML, mountTown } from './town.js?v=4';
import { createFacilities, firstPrize } from './facilities.js?v=4';
import {
  SAVE,
  hulls,
  classes,
  kit,
  dispatch,
  assistance,
  primary,
  choices,
  gearStats,
  prizes,
  zone,
  orders,
  danger,
  counter,
  roster,
  price,
  level,
  initial,
  load,
  equip,
  refit,
  enlist,
  rating,
  sortie,
  act,
} from './engine.js?v=4';
const $ = (id) => document.getElementById(id);
const button = (key, label, cls = '', disabled = false) =>
  '<button class="' +
  cls +
  '" data-act="' +
  key +
  '" ' +
  (disabled ? 'disabled' : '') +
  '>' +
  label +
  '</button>';
const pad = (n) => String(n).padStart(2, '0');
const link = (key) => '<a class="detail" href="../ships/' + key + '.html">閱讀艦歷 ' + icon('book') + '</a>';
let g = initial(),
  tab = location.hash === '#world' ? 'world' : 'home',
  filter = 'all',
  b = null,
  locked = false,
  timer,
  auto = false,
  lastResult,
  finish,
  storage = true;
try {
  g = load(localStorage.getItem(SAVE));
} catch {
  storage = false;
}
function notify(t) {
  clearTimeout(timer);
  $('toast').textContent = t;
  timer = setTimeout(() => ($('toast').textContent = ''), 2500);
}
function save() {
  try {
    localStorage.setItem(SAVE, JSON.stringify(g));
  } catch {
    storage = false;
    notify('瀏覽器無法儲存，這次進度僅保留到關閉頁面。');
  }
}
const categories = [
  ['home', 'anchor', '母港'],
  ['world', 'map', '世界地圖'],
  ['fleet', 'ship', '編隊'],
  ['collection', 'book', '艦艇收藏'],
  ['map', 'compass', '出擊海域'],
];
const next = () => Math.min(g.cleared, prizes.length - 1);
function top() {
  $('steel').innerHTML = '<span class="ingot"></span> 鋼材 <b>' + g.steel + '</b>';
  $('tabs').innerHTML = categories
    .map(([id, name, label]) => button('tab:' + id, icon(name) + label, tab === id ? 'on' : '', !!b))
    .join('');
}
const appearance = (id) => `data-tune="${g.ships[id]?.tune || 0}" data-mods="${modRank(g, id)}"`;
function miniature(id, options = '') {
  return `<canvas aria-hidden="true" width="240" height="132" data-ship="${id}" ${appearance(id)} ${options}></canvas>`;
}
function card(id, pick = 'detail', slot = -1) {
  const s = BY_ID[id],
    h = g.ships[id],
    position = g.team.indexOf(id);
  const badges =
    slot >= 0
      ? slot
        ? '第 ' + (slot + 1) + ' 艦'
        : '旗艦'
      : position >= 0
        ? '編隊中'
        : g.support === id
          ? '支援艦'
          : null;
  return button(
    pick + ':' + id,
    '<span class="art">' +
      miniature(id) +
      (badges ? '<em>' + badges + '</em>' : '') +
      '<span class="legend">' +
      icon(s.type) +
      classes[s.type] +
      '</span></span><span class="line"><strong>' +
      s.name +
      '</strong><b>' +
      (h ? 'Lv. ' + level(h) : icon('lock') + pad(prizes.indexOf(id) + 1) + ' 關') +
      '</b></span><span class="caption">' +
      (h ? kit[h.gear][0] : primary(id)) +
      icon('right') +
      '</span>',
    'shipcard ' + (h ? '' : 'unowned'),
  );
}
function team() {
  return '<div class="cards">' + g.team.map((id, i) => card(id, 'detail', i)).join('') + '</div>';
}
function heading(text, other = '') {
  return '<div class="row"><h2>' + text + '</h2>' + other + '</div>';
}
let preview = 0,
  town,
  world,
  watching = false;
const shipyard = createShipyard(g, { button, miniature, show, save, render, notify, details });
const facilities = createFacilities(g, {
  button,
  miniature,
  show,
  save,
  render,
  details,
  go(id) {
    modal.close();
    if (!town) {
      tab = 'home';
      watching = false;
      render();
    }
    window.scrollTo(0, 0);
    town.go(id);
  },
});
function vesselLabel() {
  const id = g.team[preview];
  return (
    (preview ? '第 ' + (preview + 1) + ' 艦' : '旗艦') + '　' + BY_ID[id].name + '　Lv.' + level(g.ships[id])
  );
}
function berth() {
  const id = g.team[preview];
  return `<div class="berth">
      <canvas aria-hidden="true" class="scenery" data-id="${id}" ${appearance(id)}></canvas>
      <canvas aria-hidden="true" class="pier" width="130" height="86"></canvas>
      <div class="berth-controls">
        <button data-act="preview:-1" aria-label="展示上一艘">${icon('left')}</button>
        <button id="vessel" data-act="detail:${id}" aria-live="polite">${vesselLabel()}</button>
        <button data-act="preview:1" aria-label="展示下一艘">${icon('right')}</button>
      </div>
    </div>`;
}
function home() {
  const n = next();
  const port = watching
    ? '<section class="harbor">' +
      berth() +
      '<button class="vista" data-act="showcase">返回街道</button><div class="frame"><div class="hero"><div class="eyebrow"><i></i> 第 ' +
      pad(n + 1) +
      ' 海域　/　20</div><h2>' +
      zone(n).split('・')[0] +
      '</h2><p>' +
      zone(n).split('・')[1] +
      '　<span>·</span>　' +
      (g.cleared === 20 ? '全艦已集結' : firstPrize(g, n)) +
      '</p>' +
      button('sail:' + n, icon('compass') + '艦隊出擊' + icon('arrow'), 'go') +
      '</div></div></section>'
    : townHTML(g);
  return (
    port +
    '<section class="frame dock">' +
    heading(
      '第一艦隊',
      '<span class="tally">收藏　<b>' +
        roster(g).length +
        '</b> / 24</span>' +
        button('tab:fleet', '調整編隊 ' + icon('right'), 'muted'),
    ) +
    team() +
    support() +
    '</section>'
  );
}
function collection() {
  const filterBar = [['all', '全艦'], ['own', '已入列'], ...Object.entries(classes)]
    .map(([key, label]) => button('filter:' + key, label, key === filter ? 'on' : ''))
    .join('');
  return (
    heading('艦艇收藏', '<span class="tally">已入列 <b>' + roster(g).length + '</b> / 24</span>') +
    '<div class="filters">' +
    filterBar +
    '</div><div class="cards">' +
    hulls
      .filter((s) => filter === 'all' || filter === s.type || (filter === 'own' && g.ships[s.id]))
      .map((s) => card(s.id))
      .join('') +
    '</div>'
  );
}
function support() {
  if (roster(g).length === 4) return '';
  const s = BY_ID[g.support];
  return (
    '<div class="support"><span>' +
    icon('anchor') +
    ' 支援艦</span><b>' +
    (s ? s.name + '・' + assistance[s.type] : '尚未編入') +
    '</b>' +
    button('assign', s ? '更換支援' : '派遣支援', 'muted') +
    '</div>'
  );
}
function organize() {
  return (
    heading('第一艦隊', button('tab:map', '出擊海域 ' + icon('right'), 'muted')) +
    '<p>左起第一艘是旗艦，攻擊提高 12%。選擇艦艇更換裝備或整備。</p>' +
    team() +
    '<div class="slots">' +
    g.team
      .map((id, i) => button('pick:' + i, icon('tree') + ' 更換' + (i ? '第 ' + (i + 1) + ' 艦' : '旗艦')))
      .join('') +
    '</div>' +
    support() +
    heading('待命艦艇') +
    (roster(g).length > 4
      ? '<div class="cards">' +
        roster(g)
          .filter((id) => !g.team.includes(id))
          .map((id) => card(id))
          .join('') +
        '</div>'
      : '<p>可到造船廠建造新艦，或通過第一場演習招募雪風。</p>')
  );
}
function map() {
  return (
    heading('出擊海域', '<span class="tally">演習通過 <b>' + g.cleared + '</b> / 20</span>') +
    '<p>勝利可招募新艦，重返已通過的海域可累積經驗和鋼材。</p><div class="missions">' +
    prizes
      .map((id, n) =>
        button(
          'sail:' + n,
          miniature(id, 'data-region="' + Math.floor(n / 4) + '"') +
            '<span><small>' +
            pad(n + 1) +
            '　' +
            (n < g.cleared ? '已通過' : n > g.cleared ? '未開放' : '可出擊') +
            '</small><b>' +
            zone(n) +
            '</b><small>' +
            firstPrize(g, n) +
            '</small></span>' +
            icon(n > g.cleared ? 'lock' : 'right'),
          n === g.cleared ? 'selected' : '',
          n > g.cleared,
        ),
      )
      .join('') +
    '</div>'
  );
}
function teardown() {
  town?.destroy();
  town = null;
  world?.destroy();
  world = null;
}
function render() {
  teardown();
  if (tab === 'world' && location.hash !== '#world') history.replaceState(null, '', '#world');
  if (tab !== 'world' && location.hash === '#world')
    history.replaceState(null, '', location.pathname + location.search);
  if (tab !== 'home') preview = 0;
  top();
  $('page').className = tab === 'home' || tab === 'world' ? '' : 'frame sub';
  $('page').innerHTML = { home, collection, fleet: organize, map, world: () => worldHTML(g) }[tab]();
  paintScene($('page'));
  if (tab === 'world')
    world = mountWorld($('page'), g, { show, save, top, notify, modal, button, miniature, render });
  if (tab === 'home' && !watching) town = mountTown(document.querySelector('.village'), g, facilities.visit);
}
const modal = $('modal');
function show(html, wide = false) {
  $('sheet').innerHTML = html;
  paintShips($('sheet'));
  modal.classList.toggle('wide', wide);
  if (!modal.open) modal.showModal();
  modal.scrollTop = 0;
  $('sheet').scrollTop = 0;
}
function details(id) {
  const s = BY_ID[id],
    h = g.ships[id];
  const intro =
    '<div class="portrait"><img src="../' +
    s.art +
    '" alt="' +
    s.name +
    '插畫"><div><small>' +
    classes[s.type] +
    '　/　' +
    id.toUpperCase() +
    '</small><h2>' +
    s.name +
    '</h2></div></div>';
  const ref = '<div class="row"><span>' + primary(id) + '</span>' + link(id) + '</div>';
  if (!h)
    return show(
      intro +
        '<div class="body">' +
        ref +
        '<p>通過第 ' +
        (prizes.indexOf(id) + 1) +
        ' 海域「' +
        zone(prizes.indexOf(id)) +
        '」即可招募。</p>' +
        '<div class="actions">' +
        button('walk:yard', '前往造船廠', 'secondary') +
        button('tab:map', '查看出擊海域', 'go') +
        '</div>' +
        '</div>',
    );
  const r = rating(g, id),
    cost = price(h);
  const chips = choices(id, g)
    .map((k) =>
      button(
        'gear:' + id + ':' + k,
        '<span>' +
          kit[k][0] +
          '</span><small>' +
          kit[k][1] +
          (g.research[k] ? ' Lv.' + g.research[k] : '') +
          (h.gear === k ? '　裝備中' : '') +
          '</small>',
        h.gear === k ? 'on' : '',
      ),
    )
    .join('');
  show(
    intro +
      '<div class="body">' +
      ref +
      '<div class="stats"><span>等級 <b>' +
      level(h) +
      '</b></span><span>耐久 <b>' +
      r.hp +
      '</b></span><span>火力 <b>' +
      r.power +
      '</b></span><span>防空 <b>' +
      r.guard +
      '</b></span></div>' +
      button(
        'remodel:' + id,
        icon('gear') +
          ' 乾船塢改造　' +
          knots(g, id) +
          ' 節　' +
          (modRank(g, id) ? '改 +' + modRank(g, id) : '未改造') +
          icon('right'),
        'secondary refit-link',
      ) +
      '<h3>選擇搭載裝備</h3><div class="gear">' +
      chips +
      '</div><p>' +
      kit[h.gear][5] +
      '<br>演習加成　火力 +' +
      gearStats(g, h.gear)[0] +
      '　防空 +' +
      gearStats(g, h.gear)[1] +
      '　索敵 +' +
      gearStats(g, h.gear)[2] +
      '</p><div class="actions">' +
      button(
        'tune:' + id,
        cost === Infinity ? '整備滿級' : '整備 +' + (h.tune + 1) + '　鋼材 ' + cost,
        'secondary',
        cost > g.steel,
      ) +
      button('place:' + id, g.team.includes(id) ? '調整順位' : '編入艦隊', 'go') +
      '</div><small class="notice">整備每級增加 3 點火力、7 點耐久。搭配與數值為架空演習設定。</small></div>',
  );
}
function guide() {
  show(
    '<div class="body manual"><h2>指揮手冊</h2><h3>散步探索夕凪港</h3><p>點地面移動，點建築、居民或下方地標，港務員就會走過去互動。鍵盤可用方向鍵或 WASD 移動，到門口按 E 進入。按 Esc 取消目的地。</p><p>到造船廠花鋼材建造軍艦，到裝備工廠研發全隊共用的裝備。港務所可領委託獎勵。左側大碼頭出擊，右側小碼頭派補給船遠征，離線期間也會計時。點水面旗艦可換裝，點觀艦可欣賞編隊。</p><h3>世界地圖與外港探索</h3><p>點港口或選航線自動領航，點海面改變目的地。用方向鍵或 WASD 接手，放開停船，靠近棧橋按 E 靠港。手機也能按住海面拖曳操船。航速用節表示，航程依遊戲比例縮短。離開地圖會暫停航行，原船留在海上。</p><p>每趟航程在各外港可選一份貨物，還能到地標收集港印。回到夕凪港卸貨後，外港才會補貨。首趟運輸完成後，可繞道調查海上的星號，獲得額外經驗。第一趟建議到杉浦港製材所，返航後升級引航燈塔與推進機組。</p><h3>母港經營</h3><p>引航燈塔開放新港口，貨運碼頭擴充貨艙，物資工坊能離線生產，乾船塢解鎖更高階改造。艦艇可分別強化水密艙壁、推進機組及艦種專屬設備。星潮群島及航速皆為遊戲設定。</p><h3>編隊與整備</h3><p>四艘艦組成一隊，旗艦獲得 12% 攻擊加成。點艦卡換裝，或用鋼材整備。每 60 點經驗升一級，最高 30 級。有待命艦後可從中選一艘，在第二回合提供支援，獲得一半經驗。</p><h3>六回合內完成演習</h3><p>每回合依對方動作選擇命令。對方重砲射擊時機動迴避、機群來襲時航空掩護、高速接近時艦隊齊射。判斷正確可降低受損並提高傷害，重複同一指令會降低火力。</p><h3>收集 24 艘歷史艦艇</h3><p>各海域首勝可得新艦，已在造船廠建造的艦艇改發半額鋼材。未通過也能累積經驗與鋼材。沒有永久沉艦或付費抽選。' +
      (storage ? '進度儲存在此瀏覽器。' : '目前無法儲存進度。') +
      '</p><h3>史實與演習</h3><p>艦艇與裝備採用歷史名稱。編組、相容性和戰鬥數值為遊戲設計，與特定年份的實艦配置有別。</p><div class="sources"><a href="../defense/history/">艦艇與航空史</a><a href="../defense/air/">海軍機圖鑑</a><a href="https://www.navweaps.com/Weapons/WNJAP_Main.php">艦砲史料</a><a href="https://www.navweaps.com/Weapons/WTJAP_WWII.php">魚雷史料</a></div></div>',
  );
}
function meter(name, n, max) {
  return (
    '<div><b>' +
    name +
    '　' +
    n +
    ' / ' +
    max +
    '</b><div class="track"><i style="width:' +
    (n / max) * 100 +
    '%"></i></div></div>'
  );
}
function drawBattle(message = '') {
  teardown();
  top();
  $('page').className = 'frame sub exercise';
  $('page').innerHTML =
    heading(
      zone(b.n),
      '<span class="tally">回合 <b>' +
        b.round +
        '</b> / 6</span>' +
        button('leave', '撤回母港', 'muted', locked),
    ) +
    '<div class="board"><div class="meters">' +
    meter('第一艦隊', b.hp, b.max) +
    meter('演習對手', b.hull, b.target) +
    '</div><div class="duel"><canvas aria-hidden="true" class="scenery" data-region="' +
    Math.floor(b.n / 4) +
    '"></canvas>' +
    b.actors
      .map(
        (a, i) =>
          '<div class="unit vessel-' +
          i +
          '" style="--i:' +
          i +
          '">' +
          miniature(a.id, 'data-open') +
          '<span>' +
          BY_ID[a.id].name +
          '</span><small>' +
          kit[g.ships[a.id].gear][0] +
          '</small></div>',
      )
      .join('') +
    '<div class="rival">' +
    miniature(prizes[b.n], 'data-open data-flip') +
    '<span>' +
    BY_ID[prizes[b.n]].name +
    '演習隊</span></div></div><div class="broadcast" role="status">' +
    (message || '下一波　' + danger[b.threat]) +
    '</div></div><div class="row command"><h3>艦隊指令</h3>' +
    button('auto', auto ? '停止自動' : '自動指揮', auto ? 'on' : '') +
    '</div><div class="orders">' +
    orders
      .map(([name, , note], i) =>
        button(
          'order:' + i,
          icon(['duel', 'plane', 'wheel'][i]) + '<b>' + name + '</b><small>' + note + '</small>',
          counter[b.threat] === i ? 'hint' : '',
          locked,
        ),
      )
      .join('') +
    '</div><p>金框為建議指令。六回合內讓對方耐久歸零，完成演習。</p>';
  paintScene($('page'));
}
let autoTimer;
function choose(i) {
  if (locked || !b) return;
  clearTimeout(autoTimer);
  locked = true;
  const turn = b.round;
  const result = act(g, b, i);
  if (result.done) save();
  const round = b.round;
  b.round = turn;
  drawBattle(
    (result.support
      ? BY_ID[result.support].name + ' ' + assistance[BY_ID[result.support].type] + '　'
      : result.match
        ? '判斷成功　'
        : '') +
      orders[i][0] +
      '　命中 ' +
      result.output +
      '　受損 ' +
      result.incoming,
  );
  b.round = round;
  const speed = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : auto ? 830 : 1450;
  const field = document.querySelector('.duel');
  exchange(field, b.actors, g.ships, prizes[b.n], result.incoming, speed);
  if (result.support) {
    field.insertAdjacentHTML(
      'beforeend',
      '<div class="reinforce">' + miniature(result.support, 'data-open') + '</div>',
    );
    const img = field.querySelector('.reinforce');
    paintShips(img);
    img.animate(
      [
        { transform: 'translateY(50%)', opacity: 0 },
        { transform: 'translateY(0)', opacity: 1, offset: 0.23 },
        { opacity: 1, offset: 0.81 },
        { opacity: 0 },
      ],
      { duration: speed },
    );
  }
  finish = () => {
    locked = false;
    finish = null;
    if (result.done) {
      lastResult = { ...result, n: b.n };
      b = null;
      auto = false;
      tab = 'home';
      render();
      outcome();
    } else {
      drawBattle();
      scheduleAuto();
    }
  };
  setTimeout(() => finish?.(), speed || 240);
}
function scheduleAuto() {
  clearTimeout(autoTimer);
  if (b && auto && !locked) autoTimer = setTimeout(() => choose(counter[b.threat]), 590);
}
function outcome() {
  const { won, prize, reward, xp, n } = lastResult;
  show(
    (prize
      ? '<div class="portrait"><img src="../' +
        BY_ID[prize].art +
        '" alt=""><div><small>新艦入列　/　' +
        classes[BY_ID[prize].type] +
        '</small><h2>' +
        BY_ID[prize].name +
        '</h2></div></div>'
      : '') +
      '<div class="body"><h2>' +
      (won ? (g.cleared === 20 && prize ? '全艦集結' : '演習勝利') : '演習結束') +
      '</h2><p>' +
      zone(n) +
      '　·　鋼材 +' +
      reward +
      '　·　每艦經驗 +' +
      xp +
      (lastResult.compensation
        ? '<br>' + BY_ID[prizes[n]].name + ' 已入列，獎勵已含 ' + lastResult.compensation + ' 鋼材補償。'
        : '') +
      '</p><div class="actions">' +
      (prize
        ? button('detail:' + prize, '查看新艦', 'secondary')
        : button('sail:' + n, '再次出擊', 'secondary')) +
      button('close', '返回母港', 'go') +
      '</div></div>',
  );
}
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled) return;
  const [key, id, extra] = el.dataset.act.split(':');
  if (key === 'close') return modal.close();
  if (key === 'help' && locked) return;
  if (key === 'help') {
    if (auto) {
      auto = false;
      clearTimeout(autoTimer);
      if (!locked) drawBattle();
    }
    return guide();
  }
  if (b) {
    if (key === 'auto') {
      auto = !auto;
      el.textContent = auto ? '停止自動' : '自動指揮';
      el.classList.toggle('on', auto);
      scheduleAuto();
    }
    if (!locked && key === 'order') choose(Number(id));
    if (!locked && key === 'leave') {
      clearTimeout(autoTimer);
      auto = false;
      b = null;
      tab = 'home';
      render();
    }
    return;
  }
  if (world?.use(key, id, extra)) return;
  if (shipyard.use(key, id, extra)) return;
  if (facilities.use(key, id, extra)) return;
  if (key === 'showcase') {
    watching = !watching;
    render();
    return;
  }
  if (key === 'tab') {
    modal.close();
    watching = false;
    tab = id;
    filter = 'all';
    render();
    window.scrollTo(0, 0);
  }
  if (key === 'filter') {
    filter = id;
    render();
  }
  if (key === 'detail') details(id);
  if (key === 'preview') {
    preview = (preview + Number(id) + g.team.length) % g.team.length;
    const shown = g.team[preview];
    const canvas = document.querySelector('.berth .scenery');
    canvas.dataset.id = shown;
    canvas.dataset.tune = g.ships[shown].tune;
    canvas.dataset.mods = modRank(g, shown);
    canvas.dispatchEvent(new Event('preview'));
    $('vessel').textContent = vesselLabel();
    $('vessel').dataset.act = 'detail:' + shown;
  }
  if (key === 'gear' || key === 'tune') {
    if (key === 'gear' ? equip(g, id, extra) : refit(g, id)) {
      save();
      render();
      details(id);
    }
  }
  if (key === 'assign')
    show(
      '<div class="body"><h2>派遣支援艦</h2><p>選一艘待命艦，第二回合自動加入。戰艦提供砲擊，驅逐艦用煙幕減少受損。巡洋艦與航母則兼顧攻守。</p><div class="cards">' +
        roster(g)
          .filter((id) => !g.team.includes(id))
          .map((id) => card(id, 'support'))
          .join('') +
        '</div>' +
        (g.support ? button('support:', '解除支援', 'muted') : '') +
        '</div>',
      true,
    );
  if (key === 'support' && dispatch(g, id)) {
    modal.close();
    render();
    save();
    notify(id ? BY_ID[id].name + ' 將在第二回合支援' : '已解除支援');
  }
  if (key === 'pick')
    show(
      '<div class="body"><h2>選擇' +
        (id === '0' ? '旗艦' : '第 ' + (+id + 1) + ' 艦') +
        '</h2><p>選取已在編隊的艦艇會交換位置。</p><div class="cards">' +
        roster(g)
          .map((s) => card(s, 'join' + ':' + id))
          .join('') +
        '</div></div>',
      true,
    );
  if (key === 'place')
    show(
      '<div class="body"><h2>' +
        BY_ID[id].name +
        '・選擇位置</h2><p>已編入的艦艇會交換位置。</p><div class="cards">' +
        g.team.map((s, i) => card(s, 'placeAt:' + i + ':' + id, i)).join('') +
        '</div></div>',
      true,
    );
  if (['join', 'placeAt'].includes(key) && enlist(g, extra, Number(id))) {
    save();
    modal.close();
    tab = 'fleet';
    render();
    notify(BY_ID[extra].name + ' 已編入第一艦隊');
  }
  if (key === 'sail') {
    watching = false;
    preview = 0;
    b = sortie(g, Number(id));
    if (!b) return;
    modal.close();
    tab = 'map';
    auto = false;
    drawBattle();
    window.scrollTo(0, 0);
  }
});
render();
if (!storage) notify('無法使用瀏覽器存檔');
