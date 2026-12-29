import { observeViewport } from '../viewport.js';
import { areas, project } from './geo.js';
import { tours, tourProfiles, journey, colors } from './voyages.js?v=5';
import { planner } from './planner.js?v=5';
import { vesselProfile } from './profiles.js';
import { paintModel, hullForm } from './models.js';
import { containsText, stopAt, findStop } from './trip.js';
import { getPassengers, cached, period, byArea, predicted, fresh, portRecord } from './traffic.js';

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
    $('query').parentElement.parentElement.hidden = true;
    return;
  }
  const stale = Date.now() - Date.parse(data.updatedAt) > 7200000;
  $('updated').textContent =
    (stale ? '歷史紀錄' : '收錄時間') +
    ' · ' +
    new Date(Date.parse(data.updatedAt) + 8 * 3600000).getUTCFullYear() +
    '/' +
    taipei(data.updatedAt, true);
  $('attribution').textContent = data.attribution;
  let kind = '';
  function filter() {
    const body = $('records');
    body.replaceChildren();
    for (const btn of $('filter').children)
      btn.setAttribute('aria-pressed', String(btn.dataset.filter === kind));
    for (const row of data.events) {
      if ((kind && row.direction !== kind) || !containsText(row, $('query').value)) continue;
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
      if (row.nameEn && row.nameEn !== row.name) tr.children[2].append(node('small', row.nameEn));
      tr.children[2].append(node('span', [row.type, row.otherPort].filter(Boolean).join(' · ')));
      body.append(tr);
    }
    $('found').textContent = body.childElementCount + ' 筆';
    if (!body.childElementCount) {
      const td = node('td', '這段期間無符合紀錄');
      td.colSpan = 5;
      body.insertRow().append(td);
    }
    body.parentNode.parentNode.scrollTop = 0;
  }
  for (const btn of $('filter').children)
    btn.onclick = () => {
      kind = btn.dataset.filter;
      filter();
    };
  $('query').oninput = filter;
  filter();
}
async function harbor(key) {
  const area = areas[key];
  if (key !== 'liuqiu') showRecord(area.code);
  const trips = tours[key].map((route, i) => journey(route, i, tourProfiles[key][i]));
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let paused = reduced,
    estimate = !reduced,
    live = false,
    chosen = false,
    selected = '',
    speed = 1,
    waterTime = 0,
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
  let following = false,
    browsing = false,
    spot = -1,
    showPins = true,
    dusk = false;
  const stage = $('map');
  try {
    dusk = localStorage.getItem('harbor.theme') === 'dusk';
  } catch {}
  function theme() {
    document.documentElement.dataset.theme = dusk ? 'dusk' : 'day';
    $('dusk').setAttribute('aria-pressed', String(dusk));
    $('dusk').title = dusk ? '切換日間地圖' : '切換黃昏地圖';
    map?.setDusk(dusk);
    if (map) list();
  }
  theme();
  $('dusk').onclick = () => {
    dusk = !dusk;
    theme();
    try {
      localStorage.setItem('harbor.theme', dusk ? 'dusk' : 'day');
    } catch {}
  };
  const goUp = () => stage.scrollIntoView({ block: 'start', behavior: reduced ? 'instant' : 'smooth' });
  const observer = new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting;
    prev = 0;
    if (inView) start();
  });
  observer.observe(stage);
  function controls() {
    $('tour').setAttribute('aria-pressed', String(!browsing && !live));
    $('live').setAttribute('aria-pressed', String(!browsing && live));
    $('places').setAttribute('aria-pressed', String(browsing));
    $('pins').setAttribute('aria-pressed', String(showPins));
    $('pins').title = showPins ? '隱藏景點' : '顯示景點';
    $('list').hidden = browsing;
    $('sights').hidden = !browsing || spot !== -1;
    $('spotCard').hidden = spot === -1;
    $('message').parentElement.hidden = browsing;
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
    if (selection.hidden !== !b) selection.hidden = !b;
    if (!b) return;
    const course =
      b.speed > 0 && b.course != null && (!live || b.moving)
        ? ' · 航向 ' + String(Math.round(b.course) % 360).padStart(3, '0') + '°'
        : '';
    const line = live ? detail(b) : b.speed ? '示意 ' + b.speed.toFixed(1) + ' 節' + course : '到站停留';
    if ($('shipKind').textContent !== b.label) $('shipKind').textContent = b.label;
    const feature = live
      ? (b.length && b.beam
          ? '長 ' + b.length + ' m · 寬 ' + b.beam + ' m'
          : b.source
            ? '依船名比對'
            : '船型未確認') + (course || ' · 朝向示意')
      : hullForm(b.kind).feature;
    if ($('hullNote').textContent !== feature) $('hullNote').textContent = feature;
    if ($('profileSource').hidden !== !b.source) $('profileSource').hidden = !b.source;
    if (b.source && $('profileSource').getAttribute('href') !== b.source) $('profileSource').href = b.source;
    if ($('boatName').textContent !== b.name) $('boatName').textContent = b.name;
    if ($('report').textContent !== line) $('report').textContent = line;
  }
  function follow(value) {
    following = !!(value && selected);
    map?.track(following ? selected : '');
    $('follow').setAttribute('aria-pressed', String(following));
    $('follow').querySelector('span').textContent = following ? '跟隨中' : '跟船';
    $('follow').title = following ? '停止跟隨' : '跟隨這艘船';
  }
  $('follow').onclick = () => follow(!following);
  $('inspect').onclick = () => {
    const boat = nowShown.find((b) => b.id === selected);
    if (!boat || !map) return;
    if (map.inspecting() && following) {
      map.reset();
    } else {
      map.inspect(boat.point);
      follow(true);
    }
    paint(performance.now(), true);
  };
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
      const heading = node('div', '');
      heading.className = 'routeName';
      heading.append(node('strong', b.name), node('b', b.label));
      labels.append(heading, node('span', live ? detail(b) : b.note));
      const boat = node('canvas', '');
      boat.setAttribute('aria-hidden', 'true');
      paintModel(boat, {
        kind: b.kind,
        course: 66,
        color: b.color,
        dusk,
        length: 52,
        beam: (52 * hullForm(b.kind).half) / 100,
        thumbnail: true,
      });
      btn.append(boat, labels, node('i', '›'));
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
    follow(false);
    if (browsing) browse(false);
    chosen = true;
    selected = id === selected && !focus ? '' : id;
    if (selected) {
      if (focus || !map?.visible(boat.point)) {
        map?.focus(boat.point, Math.max(map?.zoomLevel() || 1, live ? 4.5 : 3.5));
        follow(true);
      }
      if (focus && stage.getBoundingClientRect().top < -15) goUp();
      if (!focus) {
        const btn = [...$('list').children].find((n) => n.dataset.id === id);
        if (btn) $('list').scrollTop = btn.offsetTop - 3;
      }
    }
    highlight();
    paint(performance.now(), true);
  }
  function positions(now) {
    if (!live)
      return trips.map((t) => {
        const state = t.at(elapsed);
        return { ...t, ...state, underway: state.speed > 0 };
      });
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
    if (!live || force || now - lastPrediction >= (map?.pixelsPerMetre() > 0.35 ? 50 : 500)) {
      nowShown = positions(now);
      lastPrediction = now;
      if (live) {
        for (const [i, btn] of $('list').querySelectorAll('.item').entries()) {
          const label = btn.querySelector(':scope > div > span'),
            line = detail(nowShown[i]);
          if (label.textContent !== line) label.textContent = line;
        }
      }
      if (selected) describe(nowShown.find((b) => b.id === selected));
    }
    if (selected && map) {
      const close = following && map.inspecting();
      const inspect = $('inspect');
      if (inspect.getAttribute('aria-pressed') !== String(close)) {
        inspect.setAttribute('aria-pressed', String(close));
        inspect.querySelector('span').textContent = close ? '全覽' : '近看';
        inspect.title = close ? '回到海域全覽' : '放大並跟隨這艘船';
      }
    }
    map?.display(nowShown, selected, (id) => choose(id, false), live ? t / 1000 : waterTime);
  }
  function render(reset = false) {
    readings = byArea(snapshot.boats, area, Date.now()).map((b) => ({ ...b, ...vesselProfile(b) }));
    if (live && selected && !readings.some((b) => b.id === selected)) {
      selected = '';
      follow(false);
    }
    if (reset) {
      follow(false);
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
    browse(false);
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
  function browse(open, index = -1, writeHash = true) {
    browsing = open;
    spot = index;
    if (open) {
      follow(false);
      selected = '';
      framed = true;
      highlight();
      showPins = true;
      map?.setSpots(true);
    }
    const stop = stopAt(key, index);
    if (stop) {
      $('spotName').textContent = stop.name;
      $('spotText').textContent = stop.text;
      $('spotWalk').href = 'walk/#' + stop.id;
      $('spotCard').querySelector('[data-save]').dataset.save = stop.id;
      $('spotArt').src = '../spots/' + stop.id + '.svg';
      syncPlan();
      map?.focus(project(area, stop.lon, stop.lat), key === 'liuqiu' ? 5 : 2.5);
      goUp();
    }
    if (writeHash && (stop || location.hash.startsWith('#spot='))) {
      history.replaceState(null, '', location.pathname + location.search + (stop ? '#spot=' + stop.id : ''));
    }
    map?.selectStop(index);
    controls();
  }
  function fromLink() {
    const target = location.hash.startsWith('#spot=') && findStop(location.hash.slice(6));
    if (target && target.key === key) browse(true, target.index, false);
    else if (spot !== -1) browse(false, -1, false);
  }
  window.addEventListener('hashchange', fromLink);
  $('places').onclick = () => {
    browse(true);
    map?.reset();
  };
  $('pins').onclick = () => {
    if (showPins && browsing) browse(false);
    showPins = !showPins;
    map?.setSpots(showPins);
    controls();
  };
  $('closeSpot').onclick = () => {
    browse(true);
    map?.reset();
    $('places').focus({ preventScroll: true });
  };
  for (const button of document.querySelectorAll('[data-stop],[data-spot]'))
    button.onclick = () => browse(true, Number(button.dataset.stop ?? button.dataset.spot));
  for (const button of document.querySelectorAll('[data-route]')) {
    button.onclick = () => {
      switchMode(false);
      choose('tour' + button.dataset.route, true);
      follow(true);
      goUp();
    };
  }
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
    if (!paused && !live && prev) {
      // Ease the accelerated scenic clock at close range. All three boats
      // keep the same clock, including the stagger at route crossings.
      const ship = following && nowShown.find((b) => b.id === selected);
      const pixelSpeed = ship?.metresPerSecond * map?.pixelsPerMetre();
      const pace = pixelSpeed > 115 ? 115 / pixelSpeed : 1;
      const step = speed * Math.min(0.15, (t - prev) / 1000);
      elapsed += pace * step;
      waterTime += step;
    }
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
    const [result, { createMap }] = await Promise.all([
      fetch(new URL('data/' + key + '.json', import.meta.url)),
      import('./atlas.js?v=5'),
    ]);
    if (!result.ok) throw Error('map');
    tiles = (await result.json()).tiles;
    map = createMap(
      area,
      key,
      tiles,
      (i) => browse(true, i),
      () => follow(false),
    );
    map.setSpots(showPins);
    if (following) map.track(selected);
    fromLink();
    render();
    start();
  } catch (error) {
    console.error(error);
    $('notice').hidden = false;
    $('notice').textContent = '地圖讀取失敗，請重新載入。下方仍可查看旅遊資訊。';
  }
}
observeViewport();
const syncPlan = planner();
if (document.body.dataset.view === 'map') harbor(document.body.dataset.area);
