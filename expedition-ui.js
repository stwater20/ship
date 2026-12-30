import { BY_ID, ROSTER, TYPES, modelArt } from './fleet.js';
import { SKILLS } from './duel.js';
import { icon } from './icons.js';
import { choosePartner, partnerOptions } from './escort-missions.js';
import {
  passages,
  legs,
  upgrades,
  paints,
  ribbons,
  canPaint,
  newRun,
  choosePassage,
  resupply,
  runReward,
} from './expedition.js';

const time = (s) => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
const coordinates = [
  [15, 51],
  [34, 25],
  [38, 69],
  [62, 24],
  [64, 60],
  [85, 40],
];
const weather = ['夕照', '晴日', '風暴', '月夜'];
const nodeIcon = (node) =>
  node.id === 5 ? 'heavy' : node.goal === 'survive' ? 'shield' : node.goal === 'leader' ? 'reticle' : 'duel';
const validNext = (run, id) => run.phase === 'ready' && legs[run.route.length].includes(id);

function mapArt(run, book, focus) {
  const course = [...run.route, ...(run.phase === 'ready' ? [run.target] : [])];
  const route = [
    [-1, 0],
    [0, 1],
    [0, 2],
    [1, 3],
    [1, 4],
    [2, 3],
    [2, 4],
    [3, 5],
    [4, 5],
  ]
    .map(([from, to]) => {
      const [x, y] = coordinates[from] || [17, 80];
      const [a, b] = coordinates[to];
      const active = course.includes(to) && (from < 0 || course.includes(from));
      const style = active ? (run.route.includes(to) ? 'done' : 'next') : '';
      const mid = (x + a) / 2;
      const d =
        from === -1
          ? 'M 17 80 Q 27 65 15 51'
          : from === 1 && to === 4
            ? 'M34 25 C34 60 46 60 64 60'
            : from === 2 && to === 3
              ? 'M38 69 C32 35 48 26 62 24'
              : 'M ' + x + ' ' + y + ' C ' + mid + ' ' + y + ' ' + mid + ' ' + b + ' ' + a + ' ' + b;
      return '<path class="' + style + '" d="' + d + '"/>';
    })
    .join('');
  return `<div class="exChart" role="group" aria-label="遠征路線">
    <svg class="exRoutes" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${route}</svg>
    <div class="exCompass" aria-hidden="true">${icon('compass')}</div>
    ${passages
      .map((p, i) => {
        const done = run.route.includes(i);
        const available = validNext(run, i);
        const [x, y] = coordinates[i];
        const state = done ? '已完成' : available ? '可以前往' : '航線預覽';
        return `<button class="exPin ${done ? 'done' : available ? 'available' : ''} ${i === 5 ? 'final' : ''}" data-pin="${i}" aria-label="${p.name}，${state}" aria-pressed="${i === focus}" style="left:${x}%;top:${y}%">
        <i>${icon(done ? 'check' : nodeIcon(p))}</i><b>${p.name}</b>${book.records[i] && !done ? '<em></em>' : ''}</button>`;
      })
      .join('')}
    <div class="exProgress">${legs.map((_, i) => `<i class="${i < run.route.length ? 'filled' : i === run.route.length ? 'now' : ''}"></i>`).join('')}<b>${run.route.length} / 4</b></div>
  </div>`;
}

function hullCard(spec, hp, i, fixed) {
  return `<button class="exHull" data-slot="${i}" ${fixed ? 'disabled' : ''} aria-label="${fixed ? '' : '更換'}${i ? '僚艦' : '旗艦'} ${spec.name} 耐久 ${hp}">
    <img alt="" src="${modelArt(spec)}"><span><small>${i ? '僚艦' : '旗艦'} · ${TYPES[spec.type].name}</small>
    <b>${spec.name} <em>${hp}</em></b><i class="exMeter"><i style="width:${hp}%"></i></i></span>${fixed ? '' : icon('down')}</button>`;
}
const pair = (run, fixed = true) =>
  `<div class="exPair">${[run.flag, run.ally].map((id, i) => hullCard(BY_ID[id], run.hp[i], i, fixed)).join('')}</div>`;
const modList = (run) =>
  run.mods
    .map((id) => `<span title="${upgrades[id].detail}">${icon(upgrades[id].icon)}${upgrades[id].name}</span>`)
    .join('');
const autoButton = (auto) =>
  `<button class="auto" id="exAuto" role="switch" aria-checked="${auto}"><span class="switch"></span>自動戰鬥</button>`;
function briefing(book, run, focus, auto) {
  const p = passages[focus];
  const canSail = validNext(run, focus);
  const chapter = p.stage + 1;
  const foe = p.enemies.map((s) => s.name).join('、');
  const info = run.route.includes(focus)
    ? '本輪已通過'
    : p.stage < run.route.length
      ? '本輪未選擇'
      : '抵達第 ' + chapter + ' 戰後可選';
  const unlocked = legs[run.route.length].length > 1;
  return `<div class="exTop"><div><b>${icon('map')} 第 ${run.route.length + 1} 戰</b><small>${unlocked ? '點海圖選航線' : '四戰通關 · 自動儲存'}</small></div>
    <div><button id="exLog">${icon('book')} 紀錄</button><button id="exPaint">${icon('medal')} 塗裝</button></div></div>
    <div class="exPlan">
      ${mapArt(run, book, focus)}
      <div class="exIntel">
        <div class="exIntelBody">
          <div class="exKicker">${canSail ? '航線 0' + chapter : '海域預覽'}　/　${weather[p.stage]}　·　${p.seconds} 秒</div>
          <h3>${p.name}</h3>
          <strong>${icon(nodeIcon(p))}${p.short}<span>${icon('star')} ${p.reward}</span></strong>
          <p>${p.story}</p>
          <div class="exFoes" aria-label="敵艦"><div class="exEnemyCards">${p.enemies.map((s) => `<div><img src="${s.art}" alt=""><b>${s.name} <small>${TYPES[s.type].name}</small></b></div>`).join('')}</div><div class="exFoesSmall">${p.enemies.map((s) => `<img src="${s.art}" alt="">`).join('')}<span>敵艦　${foe}</span></div></div>
        </div>
        <div class="exPlanNote">${canSail ? '雙艦皆須存活。戰後可維修或改裝。' : info + (book.records[focus] ? ' · 最快 ' + time(book.records[focus]) : '')}</div>
      </div>
    </div>
    <div class="exUnder">
      <div class="exSetup">
        ${pair(run, !!book.run)}
        <div class="exMods">${run.mods.length ? modList(run) : book.run ? '本次遠征沿用出航編隊' : '點選艦艇調整編隊，出航後固定'}${book.run ? '<button id="exReset">結束本輪</button>' : ''}</div>
      </div>
      <div class="exLaunch">${autoButton(auto)}${canSail ? `<button id="exGo" class="primary">${icon('formation')}${run.route.length ? '繼續遠征' : '開始遠征'}${icon('right')}</button>` : `<button id="exLocate" class="outline">${icon('compass')} 回目前航線</button>`}</div>
    </div>`;
}

function roster(run, slot, owned, flags) {
  const list = slot ? partnerOptions(BY_ID[run.flag], owned) : ROSTER.filter((s) => owned.has(s.id));
  const current = slot ? run.ally : run.flag;
  return `<p class="exHelp">${slot ? '僚艦限水面艦，每五輪自動使用一次艦種戰技。' : '可選擇任何已入列的艦艇。旗艦和僚艦不能相同。'}</p>
   <div class="exRoster">${list.map((s) => `<button data-hull="${s.id}" aria-pressed="${s.id === current}"><img src="${modelArt(s)}" alt=""><div><b>${s.name}</b><small>${TYPES[s.type].name}</small></div><span>${SKILLS[s.type].name}${!slot && flags.includes(s.id) ? icon('medal') : ''}</span></button>`).join('')}</div>`;
}

function resultBanner(run, subtitle) {
  const p = passages[run.target];
  return `<div class="opPanorama op${p.stage} exBanner"><div><small>群島遠征　/　0${p.stage + 1}</small><strong>${p.name}</strong><span>${subtitle}</span></div></div>`;
}
function supplies(run) {
  const p = passages[run.target];
  const left = Object.keys(upgrades).filter((key) => !run.mods.includes(key));
  const boosted = run.hp.map((n) => Math.min(100, n + 35));
  return `${resultBanner(run, '通過海域　·　獲得 ' + p.reward + ' 研發點')}
    ${pair(run)}
    <div class="exSupplyTitle"><h3>選一項整備</h3><small>改裝效果保留到本輪結束</small></div>
    <p class="exHelp">選改裝時兩艦各修復 35 點，耐久將為 ${boosted[0]} 和 ${boosted[1]}。也可以放棄改裝，完全修復兩艦。</p>
    <div class="exChoices">${[...left, 'repair']
      .map((id) => {
        const item = upgrades[id] || { name: '進塢大修', icon: 'anchor', detail: '兩艦耐久都回復到 100' };
        return `<button data-supply="${id}"><i>${icon(item.icon)}</i><span><b>${item.name}</b><small>${item.detail}</small></span>${icon('right')}</button>`;
      })
      .join('')}</div>`;
}
function honours(earned, compact = false) {
  return `<div class="exHonours ${compact ? 'compact' : ''}">${ribbons
    .filter((r) => !compact || earned.includes(r.id))
    .map((r, i) => {
      const active = earned.includes(r.id);
      return `<div class="${active ? 'earned' : ''}" style="--ribbon:${['#1b716e', '#22618a', '#a8331e', '#366093', '#2f6958', '#7f4522'][i]}">
      <i>${icon(r.icon)}</i><span><b>${r.name}</b>${compact ? '' : '<small>' + (active ? '已獲得' : '未達成') + ' · ' + r.desc + '</small>'}</span></div>`;
    })
    .join('')}</div>`;
}
function logbook(book) {
  return `<div class="exStats"><div><b>${book.clears}</b>通關次數</div><div><b>${book.records.filter(Boolean).length} / 6</b>已通過海域</div><div><b>${book.best ? time(book.best) : '—'}</b>最快通關</div></div>
    <div class="exJournal">${passages.map((node, i) => `<div>${icon(book.records[i] ? 'medal' : nodeIcon(node))}<b>${node.name}</b><small>${node.short}</small><strong>${book.records[i] ? time(book.records[i]) : '未通過'}</strong></div>`).join('')}</div>
    <div class="exSupplyTitle"><h3>遠征勳章　${book.awards.length} / 6</h3><small>通關旗艦　${book.flags.length} / 24</small></div>
    ${honours(book.awards)}
    <p class="exHelp">海域紀錄取最快勝場。通關時間合計四場勝利的作戰時間。</p>
    <div class="exActions"><button id="exPaint" class="outline">${icon('medal')} 查看塗裝</button><button class="primary" id="exMap">返回航線</button></div>`;
}
function victory(book, run) {
  const msg = book.records.every(Boolean)
    ? '已集齊兩款遠征塗裝。'
    : '已解鎖「紺海金浪」。換一條路線，攻克六個海域即可取得「白潮」。';
  return `<div class="exAward">${icon('medal')}<h3>雙艦凱旋</h3><p>${BY_ID[run.flag].name}與${BY_ID[run.ally].name}完成四場演習</p></div>
    <div class="exStats"><div><b>${time(run.elapsed)}</b>作戰時間</div><div><b>${run.sunk}</b>擊沉敵艦</div><div><b>+${runReward(run)}</b>本輪研發點</div></div>
    <div class="exTrack">${run.route.map((id) => '<span>' + passages[id].name + '</span>').join(icon('right'))}</div>
    ${run.awarded?.length ? '<div class="exNewAwards">新獲勳章' + honours(run.awarded, true) + '</div>' : ''}
    <p class="exHelp">${msg}</p>
    <div class="exActions"><button class="outline" id="exLog">航程紀錄</button><button class="outline" id="exNew">重新編隊</button><button class="primary" id="exPaint">${icon('medal')} 選擇塗裝</button></div>`;
}
function defeat(run, match) {
  const p = passages[run.target];
  const reason = match
    ? match.playerHP === 0
      ? '旗艦失守'
      : !match.ally.hp
        ? '僚艦失守'
        : '未在時限內' + p.short
    : '未完成任務';
  return `${resultBanner(run, reason)}
    <p class="exHelp">修理艦已將兩艦耐久恢復到 100。之前的改裝與戰果都還在，可從本關重試。</p>
    ${pair(run)}<p class="exHelp">${p.story}</p>
    <div class="exActions"><button class="outline" id="exReturn">返回海圖</button><button class="primary" id="exRetry">再次出擊${icon('right')}</button></div>`;
}

export function paintSheet(book, ship, id) {
  const can = canPaint(book, id);
  return `<div class="exModel" id="exModel"></div>
    <div class="exSwatches">${Object.entries(paints)
      .map(
        ([key, paint]) =>
          `<button aria-pressed="${id === key}" data-paint="${key}"><i></i><b>${paint.name}</b><small>${!canPaint(book, key) ? icon('lock') + paint.hint : book.paint === key ? '使用中' : '已解鎖'}</small></button>`,
      )
      .join('')}</div>
    <p class="exHelp">${ship.name} · 可拖曳旋轉，捲動或雙指縮放。這是遊戲塗裝，套用到所有玩家出航艦，不改變性能。</p>
    <div class="exActions"><button class="outline" id="exPaintBack">返回</button><button class="primary" id="exApply" ${!can || book.paint === id ? 'disabled' : ''}>${can ? (book.paint === id ? '使用中' : '套用塗裝') : paints[id].hint}</button></div>`;
}

// The active checkpoint is independent of the ship selected in the harbour.
// A draft is only committed when the player launches their first battle.
export function expeditionDesk({ book, owned, open, panel, save, depart, getAuto, toggleAuto, paint }) {
  let draft;
  function launch() {
    if (!book.run) book.run = draft;
    save();
    depart();
  }
  function show(focus, match) {
    const run = book.run || draft;
    const mode = run.phase;
    const ready = mode === 'ready';
    if (ready) open('群島遠征', briefing(book, run, focus ?? run.target, getAuto()), 'exDialog exWide');
    if (mode === 'won') open('遠征完成', victory(book, run), 'exDialog');
    if (mode === 'supply') open('補給泊地', supplies(run), 'exDialog');
    if (mode === 'lost') open('遠征受阻', defeat(run, match), 'exDialog');
    panel.onclick = (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      const { pin, slot, supply } = b.dataset;
      if (pin !== undefined) {
        if (choosePassage(run, +pin)) save();
        show(+pin);
        panel.querySelector('[data-pin="' + pin + '"]').focus({ preventScroll: true });
      } else if (slot !== undefined && !book.run) {
        open(+slot ? '選擇僚艦' : '選擇旗艦', roster(run, +slot, owned, book.flags), 'exDialog', () =>
          show(),
        );
        panel.onclick = (e) => {
          const id = e.target.closest('[data-hull]')?.dataset.hull;
          if (!id) return;
          if (+slot) run.ally = id;
          else {
            run.flag = id;
            run.ally = choosePartner(BY_ID[id], owned, run.ally).id;
          }
          show();
        };
      } else if (supply && resupply(run, supply)) {
        save();
        show();
      } else if (b.id === 'exLocate') show();
      else if (b.id === 'exGo') launch();
      else if (b.id === 'exAuto') {
        toggleAuto();
        b.setAttribute('aria-checked', getAuto());
      } else if (b.id === 'exPaint') paint(BY_ID[run.flag], () => show());
      else if (b.id === 'exLog') {
        open('遠征紀錄', logbook(book), 'exDialog', () => show());
        panel.onclick = (e) => {
          const key = e.target.closest('button')?.id;
          if (key === 'exPaint') paint(BY_ID[run.flag], () => show());
          if (key === 'exMap') show();
        };
      } else if (b.id === 'exReset') {
        open(
          '結束本輪遠征？',
          '<p class="exHelp">本輪的航線、耐久和改裝將重設。已取得的研發點、海域紀錄與塗裝都會保留。</p><div class="exActions"><button class="outline" id="exCancel">繼續本輪</button><button class="primary" id="exConfirm">結束本輪</button></div>',
          'exDialog',
          () => show(),
        );
        panel.onclick = null;
        panel.querySelector('#exCancel').onclick = () => show();
        panel.querySelector('#exConfirm').onclick = restart;
      } else if (b.id === 'exNew') restart();
      else if (b.id === 'exRetry' || b.id === 'exReturn') {
        run.phase = 'ready';
        save();
        if (b.id === 'exRetry') launch();
        else show();
      }
    };
  }
  function restart() {
    const { flag, ally } = book.run;
    draft = newRun(flag, ally);
    book.run = null;
    save();
    show();
  }
  return (ship, partner, play = false, match = null) => {
    const flag = owned.has(ship.id) ? ship : BY_ID.shimakaze;
    draft = newRun(flag.id, choosePartner(flag, owned, partner).id);
    if (play && (!book.run || book.run.phase === 'ready')) launch();
    else show(undefined, match);
  };
}
