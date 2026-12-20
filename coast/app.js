import { observeViewport } from '../viewport.js';
import { areas, project } from './geo.js';
import { tours, journey, colors } from './voyages.js';
import { guides } from './guide.js';
import { getPassengers, cached, period, byArea, predicted, fresh, portRecord } from './traffic.js';
import { createMap } from './atlas.js';

const $ = (id) => document.getElementById(id);
const pad = (n) => String(n).padStart(2, '0');
function taipei(value, withDate = false) {
  const date = new Date(new Date(value).getTime() + 8 * 3600000);
  const day = withDate ? pad(date.getUTCMonth() + 1) + '/' + pad(date.getUTCDate()) + ' ' : '';
  return day + pad(date.getUTCHours()) + ':' + pad(date.getUTCMinutes());
}
function node(tag, text) {
  const el = document.createElement(tag);
  el.textContent = text;
  return el;
}
async function showRecord(code) {
  const data = await portRecord(code);
  if (!data) {
    $('updated').textContent = '暫無紀錄，請查看下方開放資料。';
    $('filter').hidden = true;
    return;
  }
  const stale = Date.now() - Date.parse(data.updatedAt) > 7200000;
  $('updated').textContent =
    (stale ? '歷史紀錄' : '收錄時間') +
    ' · ' +
    new Date(data.updatedAt).getUTCFullYear() +
    '/' +
    taipei(data.updatedAt, true);
  $('attribution').textContent = data.attribution;
  function filter(kind) {
    const body = $('records');
    body.replaceChildren();
    for (const btn of $('filter').children)
      btn.setAttribute('aria-pressed', String(btn.dataset.filter === kind));
    for (const row of data.events) {
      if (kind && row.direction !== kind) continue;
      const tr = node('tr', '');
      const arrival = row.direction === 'arrival';
      tr.className = arrival ? 'arrive' : 'depart';
      for (const text of [
        taipei(row.time, true),
        arrival ? '靠泊' : '離泊',
        row.name,
        row.type,
        row.otherPort || '—',
      ])
        tr.append(node('td', text));
      body.append(tr);
    }
    if (!body.childElementCount) {
      const td = node('td', '這段期間無符合紀錄');
      td.colSpan = 5;
      body.insertRow().append(td);
    }
    body.parentNode.parentNode.scrollTop = 0;
  }
  for (const btn of $('filter').children) btn.onclick = () => filter(btn.dataset.filter);
  filter('');
}
async function harbor(key) {
  const area = areas[key];
  if (key !== 'liuqiu') showRecord(area.code);
  const trips = tours[key].map(journey);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let paused = reduced,
    estimate = !reduced,
    live = false,
    chosen = false,
    selected = '',
    speed = 1,
    elapsed = 0;
  let snapshot = cached(),
    readings = [],
    nowShown = [],
    pending = false,
    framed = false,
    tiles = [],
    map,
    cycle;
  let inView = true,
    prev = 0,
    drawn = 0,
    lastCheck = 0,
    lastPrediction = 0;
  const stage = $('map');
  const goUp = () => stage.scrollIntoView({ block: 'start', behavior: reduced ? 'instant' : 'smooth' });
  const observer = new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting;
    prev = 0;
    if (inView) start();
  });
  observer.observe(stage);
  function controls() {
    $('tour').setAttribute('aria-pressed', String(!live));
    $('live').setAttribute('aria-pressed', String(live));
    $('toggle').classList.toggle('off', live ? !estimate : paused);
    const action = live ? (estimate ? '關閉船位推估' : '開啟船位推估') : paused ? '播放動畫' : '暫停動畫';
    $('toggle').setAttribute('aria-label', action);
    $('toggle').title = action;
    $('toggle').disabled = live && !readings.length;
    $('update').hidden = !live;
    $('speed').hidden = live;
    $('retry').hidden = live;
    $('modeLabel').textContent = live ? 'TDX 客船船位' : '觀光航線動畫';
    $('modeInfo').textContent = live
      ? estimate
        ? '虛線為推估 · 最多 2 分鐘'
        : '只顯示回報位置'
      : '示意動畫 · 非即時船位';
  }
  function status() {
    const count = readings.length;
    $('count').textContent = count ? String(count) : '';
    const recent = readings.some((b) => b.moving && Date.now() - b.stamp < fresh);
    let msg;
    if (pending) msg = '正在查詢交通部 TDX…';
    else if (snapshot.status === 'unavailable') msg = 'TDX 暫時無法連線' + (count ? '，顯示前次回報' : '');
    else if (snapshot.status === 'limit') msg = '已暫停自動查詢' + (count ? '，顯示前次回報' : '');
    else if (!snapshot.at) msg = '稍後可再查詢客船船位';
    else if (!count) msg = '近 30 分鐘無客船回報';
    else if (!live && !recent) msg = '目前無近期航行回報';
    else
      msg =
        (snapshot.status === 'cached' ? '上次查詢' : '查詢時間') +
        ' ' +
        taipei(snapshot.at) +
        ' · ' +
        count +
        ' 艘客船';
    if (!pending && !live && !chosen && !recent) msg += '，先看動畫';
    $('message').textContent = msg;
    for (const id of ['retry', 'update']) $(id).disabled = pending;
  }
  function detail(b) {
    if (!b) return '';
    if (!live) return b.note;
    const stale = Date.now() - b.stamp >= fresh;
    const label = stale ? '較早回報' : b.point !== b.observed ? '推估位置' : '回報位置';
    return (
      label +
      ' · ' +
      taipei(b.stamp) +
      ' 回報 · ' +
      (b.speed == null ? '航速未知' : b.speed.toFixed(1) + ' 節')
    );
  }
  function describe(b) {
    const selection = $('selection');
    selection.hidden = !b;
    if (!b) return;
    const line = detail(b);
    if (selection.firstChild?.textContent === b.name && selection.lastChild?.textContent === line) return;
    selection.replaceChildren(node('strong', b.name), node('span', line));
  }
  function list() {
    const el = $('list');
    const previous = el.scrollTop;
    el.replaceChildren();
    if (!nowShown.length) {
      el.append(
        node(
          'p',
          '此區暫無可顯示的客船位置。可切換到航線漫遊，或往下看' +
            (key === 'liuqiu' ? '船班。' : '靠離泊紀錄。'),
        ),
      );
      const btn = node('button', '播放觀光航線 →');
      btn.className = 'showTours';
      btn.onclick = () => switchMode(false);
      el.append(btn);
    }
    for (const b of nowShown) {
      const btn = node('button', '');
      btn.className = 'item';
      btn.dataset.id = b.id;
      btn.style.setProperty('--color', b.color);
      const labels = node('div', '');
      labels.append(node('strong', b.name), node('span', live ? detail(b) : b.note));
      const arrow = node('span', '');
      arrow.innerHTML =
        '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m5 19 6-14q1-2 2 0l6 14-7-3-7 3Z"/></svg>';
      btn.append(arrow, labels, node('i', '›'));
      btn.onclick = () => choose(b.id, true);
      el.append(btn);
    }
    el.scrollTop = previous;
    highlight();
  }
  function highlight() {
    const b = nowShown.find((b) => b.id === selected);
    for (const btn of $('list').querySelectorAll('.item'))
      btn.setAttribute('aria-pressed', String(btn.dataset.id === selected));
    describe(b);
  }
  function choose(id, focus) {
    const boat = nowShown.find((b) => b.id === id);
    if (!boat) return;
    chosen = true;
    selected = id === selected && !focus ? '' : id;
    if (selected) {
      if (focus || !map?.visible(boat.point)) map?.focus(boat.point, live ? 4.5 : 1.55);
      if (focus && stage.getBoundingClientRect().top < -15) goUp();
      if (!focus) {
        const btn = [...$('list').children].find((n) => n.dataset.id === id);
        if (btn) $('list').scrollTop = btn.offsetTop - $('list').offsetTop - 3;
      }
    }
    highlight();
    paint(performance.now(), true);
  }
  function positions(now) {
    if (!live) return trips.map((t) => ({ ...t, ...t.at(elapsed), underway: !paused }));
    return readings.map((b, i) => {
      const point = predicted(b, now, tiles, estimate);
      return {
        ...b,
        observed: b.point,
        point,
        underway: point !== b.point && now - b.stamp < period,
        color: colors[i % colors.length],
      };
    });
  }
  function paint(t, force = false) {
    const now = Date.now();
    if (!live || force || now - lastPrediction >= 500) {
      nowShown = positions(now);
      lastPrediction = now;
      if (live) {
        for (const [i, btn] of $('list').querySelectorAll('.item').entries()) {
          const label = btn.querySelector(':scope > div > span'),
            line = detail(nowShown[i]);
          if (label.textContent !== line) label.textContent = line;
        }
        describe(nowShown.find((b) => b.id === selected));
      }
    }
    map?.display(nowShown, selected, (id) => choose(id, false), live ? t / 1000 : elapsed);
  }
  function render(reset = false) {
    readings = byArea(snapshot.boats, area, Date.now());
    if (live && selected && !readings.some((b) => b.id === selected)) selected = '';
    if (reset) {
      map?.reset();
      selected = '';
      framed = false;
      $('list').scrollTop = 0;
    }
    if (live && map && !framed && readings.length) {
      // Around the ferry terminals most boats are just a few hundred metres apart.
      // Frame the active group once, preserving the visitor's pan on future updates.
      const active = readings.filter((b) => b.moving && Date.now() - b.stamp < fresh);
      if (active.length && key !== 'liuqiu') map.frameGroup(active.map((b) => b.point));
      framed = true;
    }
    controls();
    status();
    paint(performance.now(), true);
    list();
  }
  function switchMode(real) {
    chosen = true;
    live = real;
    if (!real) paused = false;
    render(true);
    if (real && !pending && Date.now() - snapshot.at >= period) update();
  }
  async function update(manual = false) {
    if (pending) return;
    pending = true;
    status();
    snapshot = await getPassengers(manual);
    pending = false;
    if (!chosen) {
      const at = Date.now();
      live = byArea(snapshot.boats, area, at).some((b) => b.moving && at - b.stamp < fresh);
      if (live) chosen = true;
    }
    render();
    if (manual && snapshot.status === 'cached') $('message').textContent = '一分鐘內已查詢，保留上次結果';
  }
  $('retry').onclick = $('update').onclick = () => update(true);
  $('tour').onclick = () => switchMode(false);
  $('live').onclick = () => switchMode(true);
  $('toggle').onclick = () => {
    chosen = true;
    if (live) estimate = !estimate;
    else paused = !paused;
    controls();
    paint(performance.now(), true);
  };
  $('speed').onclick = () => {
    chosen = true;
    speed = speed === 1 ? 2 : speed === 2 ? 4 : 1;
    $('speed').textContent = speed + '×';
    if (paused) {
      paused = false;
      controls();
    }
  };
  for (const button of document.querySelectorAll('[data-stop]'))
    button.onclick = () => {
      const stop = guides[key].stops[Number(button.dataset.stop)];
      framed = true;
      selected = '';
      highlight();
      map?.focus(project(area, stop.lon, stop.lat), key === 'liuqiu' ? 5 : 2.5);
      goUp();
    };
  function start() {
    if (map && !cycle && !document.hidden && inView) cycle = requestAnimationFrame(frame);
  }
  function frame(t) {
    cycle = 0;
    if (document.hidden || !inView) return;
    const now = Date.now();
    if (now - lastCheck >= 10000) {
      lastCheck = now;
      if (readings.some((b) => now - b.stamp > 1800000)) render();
      if (
        live &&
        !pending &&
        now - snapshot.at >= period &&
        snapshot.status !== 'limit' &&
        snapshot.status !== 'unavailable'
      )
        update();
    }
    if (!paused && !live && prev) elapsed += speed * Math.min(0.15, (t - prev) / 1000);
    prev = t;
    if (t - drawn >= 32) {
      paint(t);
      drawn = t;
    }
    start();
  }
  document.addEventListener('visibilitychange', () => {
    prev = 0;
    start();
  });
  render();
  update();
  try {
    const result = await fetch(new URL('data/' + key + '.json', import.meta.url));
    if (!result.ok) throw Error('map');
    tiles = (await result.json()).tiles;
    map = createMap(area, key, tiles);
    render();
    start();
  } catch (error) {
    console.error(error);
    $('notice').hidden = false;
    $('notice').textContent = '地圖讀取失敗，請重新載入。下方仍可查看旅遊資訊。';
  }
}
observeViewport();
if (areas[document.body.dataset.area]) harbor(document.body.dataset.area);
