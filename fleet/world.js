import { BY_ID } from '../fleet.js';
import { icon } from '../icons.js';
import { capacity } from './industry.js?v=4';
import {
  W,
  H,
  ports,
  berth,
  clamp,
  course,
  knots,
  distance,
  sighting,
  survey,
  captain,
  steer,
  nearby,
  tonnage,
  arrive,
  unlocked,
} from './atlas.js?v=4';
import { drawChart } from './tide.js?v=4';
import { freight, landing, receipt, logbook } from './outports.js?v=4';

export function worldHTML(g) {
  const id = captain(g);
  return `<section class="atlas" aria-label="世界地圖">
    <div class="chart-window">
      <canvas tabindex="0" aria-label="星潮群島，點選港口自動領航，或以方向鍵移動，靠港按 E。"></canvas>
      <div class="chart-head">
        <div><h2>星潮群島</h2>
        <button data-act="journal">${icon('book')}<span></span>${icon('right')}</button></div>
        <div><button data-act="zoom"></button><button data-act="routes">${icon('compass')}航線</button></div>
      </div>
      ${ports.map((p, i) => `<button data-act="pilot:${i}" class="land-label ${i === 0 ? 'haven' : ''} ${unlocked(g, i) ? '' : 'fog'}">${icon(!unlocked(g, i) ? 'lock' : i ? 'anchor' : 'ship')}${p.name}<small>${unlocked(g, i) ? p.specialty : 'Lv.' + p.gate}</small></button>`).join('')}
      <button data-act="inspect" class="signal" hidden></button>
      <div class="arrow-pad" hidden></div>
    </div>
    <div class="helm">
      <div class="helm-speed"><span>${icon(BY_ID[id].type)}${BY_ID[id].name}</span><b>0 節</b></div>
      <button data-act="hold" class="hold"><span></span><div class="track"><i></i></div></button>
      <div class="helm-message" role="status"></div>
      <button class="secondary" data-act="manage">${icon('gear')}母港經營</button>
      <button class="go" id="helm-main"></button>
    </div>
  </section>
  <div class="sea-keys"><span>點港口自動領航，點海面改變航向。按住拖曳或用方向鍵操船，靠近棧橋按 E 靠港。</span>${icon('anchor')}<span>物資帶回夕凪港才會入庫</span></div>`;
}

const moves = {
  KeyW: [0, -1],
  ArrowUp: [0, -1],
  KeyA: [-1, 0],
  ArrowLeft: [-1, 0],
  KeyS: [0, 1],
  ArrowDown: [0, 1],
  KeyD: [1, 0],
  ArrowRight: [1, 0],
};
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export function mountWorld(root, g, ui) {
  const { modal, show, button, save, top, notify } = ui;
  const query = (sel) => root.querySelector(sel);
  const panel = query('.chart-window'),
    canvas = query('canvas'),
    ctx = canvas.getContext('2d', { alpha: false }),
    cues = Array.from(root.querySelectorAll('.land-label')),
    main = query('#helm-main'),
    msg = query('.helm-message'),
    dial = query('.helm-speed b'),
    pad = query('.arrow-pad');
  const s = g.sea,
    id = captain(g),
    max = knots(g, id),
    keys = new Set();
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const abort = new AbortController();
  const on = (target, type, fn) => target.addEventListener(type, fn, { signal: abort.signal });
  let to = -1,
    path = [],
    speed = 0,
    prev = 0,
    frame = 0,
    lastSave = 0,
    changed = false,
    lastState = '',
    status = '';
  let width,
    height,
    sx,
    sy,
    unit,
    ox,
    oy,
    dpr,
    follow = false,
    touch = null,
    stick = null;
  const signal = query('.signal');
  function refresh() {
    const e = sighting(s);
    signal.hidden = !e;
    if (e) {
      signal.innerHTML = icon('star') + '<span>' + e.name + '</span>';
      signal.setAttribute('aria-label', '航向' + e.name);
      signal.title = e.name + '　·　調查經驗 +18';
    }
    query('[data-act="journal"] span').textContent = '港印 ' + s.stamps.length + ' / 6';
    const full = tonnage(s.cargo);
    query('.hold span').textContent = '貨艙 ' + full + ' / ' + capacity(g);
    query('.hold i').style.width = (100 * full) / capacity(g) + '%';
    cues.forEach((node, i) => node.classList.toggle('found', s.stamps.includes(i)));
    lastState = '';
    controls();
  }
  function controls() {
    const near = nearby(s),
      loaded = tonnage(s.cargo) > 0;
    const event = sighting(s);
    const close = event && distance(s, event) <= 50;
    const state = [near, !!close, to, path.length > 0, s.ship, !!speed, loaded, status].join(',');
    const reading = Math.round(speed) + ' 節';
    if (dial.textContent !== reading) dial.textContent = reading;
    if (state === lastState) return;
    lastState = state;
    let act = 'pilot:1',
      action = '前往杉浦港',
      line = '第一站建議去杉浦港製材所',
      symbol = 'compass';
    if (path.length) {
      act = 'stop';
      action = '停船';
      symbol = 'pause';
      line =
        to === -2
          ? '前往調查　·　' + event.name
          : to >= 0
            ? '自動領航　·　' + ports[to].name
            : '正在前往指定海面';
    } else if (close && !speed) {
      act = 'inspect';
      action = '調查';
      symbol = 'star';
      line = event.name + '　·　經驗 +18';
    } else if (near > 0 && unlocked(g, near) && !speed && !s.stops.some((o) => o.port === near)) {
      act = 'pilot:' + near;
      action = '靠港探索';
      symbol = 'anchor';
      line = '已接近' + ports[near].name;
    } else if (loaded || s.ship) {
      act = 'pilot:0';
      action = loaded ? '返航卸貨' : '返回夕凪港';
      symbol = 'anchor';
      line = speed
        ? '手動操船　·　放開停船'
        : loaded
          ? '貨物待卸　·　可繼續造訪別港'
          : '選擇航線或點港口繼續航行';
    } else if (s.runs) {
      act = 'routes';
      action = '選擇目的地';
      line = '引航燈塔 Lv.' + g.industry.levels.beacon + '　·　探索 ' + s.seen.length + ' / 6';
    }
    if (status) line = status;
    main.dataset.act = act;
    main.innerHTML = icon(symbol) + action;
    msg.textContent = line;
    cues.forEach((node, i) => node.classList.toggle('bound', to === i));
  }
  function release() {
    touch = null;
    stick = null;
    pad.hidden = true;
    keys.clear();
  }
  function persist() {
    if (changed) {
      save();
      changed = false;
    }
  }
  function stop() {
    release();
    path = [];
    to = -1;
    speed = 0;
    status = '';
    controls();
    persist();
  }
  function dock(i) {
    stop();
    const result = arrive(g, i);
    if (!result) return;
    save();
    top();
    refresh();
    if (i === 0) {
      if (id !== captain(g)) ui.render();
      if (result.xp) receipt(g, result, ui);
      else
        show(
          `<section class="body at-anchor"><h2>夕凪港</h2><p>已靠岸。點選外港，或從航線表選擇下一站。</p><div class="actions">${button('tab:home', '回到街道', 'secondary')}${button('manage', '母港經營', 'go')}</div></section>`,
        );
      return;
    }
    landing(g, i, result.first, ui, refresh);
  }
  function pilot(i, point) {
    release();
    if (i >= 0) {
      if (!ports[i]) return;
      if (!unlocked(g, i)) {
        show(
          `<section class="body at-anchor"><h2>${ports[i].name}</h2><p>需要引航燈塔 Lv.${ports[i].gate}。先運回木材、零件和鋼材，再到母港經營升級燈塔。</p><div class="actions">${button('routes', '其他航線', 'secondary')}${button('manage', '母港經營', 'go')}</div></section>`,
        );
        return;
      }
      point = berth(i);
    }
    if (modal.open) modal.close();
    if (i === -2 && distance(s, point) <= 50) return investigate();
    // The small-screen overview is a route planner. Switch to the ship
    // for the crossing so the harbor and the ship are large enough to see.
    if (width < 680 && !follow && i >= 0 && nearby(s) !== i) {
      follow = true;
      resize();
    }
    if (i >= 0 && nearby(s) === i) return dock(i);
    const plan = course(s, point);
    if (!plan.length) return notify('請選擇海面或港口');
    path = plan;
    to = i;
    status = '';
    controls();
    canvas.focus({ preventScroll: true });
  }
  function investigate() {
    stop();
    const e = survey(g);
    if (!e) return;
    save();
    refresh();
    show(`<section class="body discovery"><div>${icon(e.icon)}</div><small>星潮群島　·　海上見聞</small>
      <h2>${e.name}</h2><p>${e.text}</p>
      <b>${BY_ID[id].name}　經驗 +18</b>
      <div class="actions">${button('close', '繼續航行', 'secondary')}${button('routes', '選擇航線', 'go')}</div>
    </section>`);
  }
  function routes() {
    const hold = tonnage(s.cargo);
    show(`<section class="body routes">
      <h2>選擇航線</h2>
      <p>${BY_ID[id].name}　${max} 節　·　貨艙 ${hold} / ${capacity(g)}</p>
      ${ports
        .map((p, i) => {
          const available = unlocked(g, i),
            loaded = s.stops.some((o) => o.port === i);
          const note = !available
            ? '需燈塔 Lv.' + p.gate
            : loaded
              ? '已裝貨'
              : nearby(s) === i
                ? '靠港'
                : i
                  ? '出發'
                  : hold
                    ? '返航卸貨'
                    : '返回母港';
          return button(
            available ? 'pilot:' + i : 'manage',
            icon(available ? 'anchor' : 'lock') +
              '<span>' +
              p.name +
              '<small>' +
              p.specialty +
              '</small></span><b>' +
              note +
              '</b>' +
              icon('right'),
            available ? 'port-row' : 'port-row fog',
          );
        })
        .join('')}
      ${sighting(s) ? button('inspect', icon('star') + '<span>' + sighting(s).name + '</span><b>調查經驗 +18</b>' + icon('right'), 'port-row') : ''}
      <p>到外港可選擇一份貨，擴建貨運碼頭可增加載量。</p>
    </section>`);
  }
  function hold() {
    show(`<section class="body routes"><h2>船上物資</h2>
      <p>貨艙 ${tonnage(s.cargo)} / ${capacity(g)}　·　返航後才會入庫</p>
      ${freight(s.cargo)}
      ${s.stops.map(({ port, job }) => '<p>' + ports[port].name + '　·　' + ports[port].jobs[job].place + '</p>').join('')}
      <div class="actions">${button('routes', '選擇航線', 'secondary')}${button(s.ship ? 'pilot:0' : 'manage', s.ship ? '返回夕凪港' : '母港經營', 'go')}</div></section>`);
  }
  function use(key, param) {
    switch (key) {
      case 'inspect':
        if (sighting(s)) pilot(-2, sighting(s));
        break;
      case 'routes':
        routes();
        break;
      case 'pilot':
        pilot(Number(param));
        break;
      case 'stop':
        stop();
        break;
      case 'zoom':
        follow = !follow;
        resize();
        break;
      case 'journal':
        logbook(g, ui);
        break;
      case 'hold':
        hold();
        break;
      default:
        return false;
    }
    return true;
  }
  function camera() {
    ox = clamp(width * 0.5 - s.x * sx, Math.min(0, width - W * sx), 0);
    oy = clamp(height * 0.59 - s.y * sy, Math.min(0, height - H * sy), 0);
    const event = sighting(s);
    if (event) {
      const x = ox + event.x * sx,
        y = oy + event.y * sy;
      signal.hidden = x < 15 || x > width - 15 || y < 28 || y > height - 20 || to === -2;
      signal.style.left = x + 'px';
      signal.style.top = y + 'px';
    }
    for (const [i, node] of cues.entries()) {
      const p = ports[i],
        px = ox + p.x * sx,
        py = oy + p.y * sy;
      let x = px,
        y = py - p.w * unit * 0.55 - 16;
      if (!follow && width < 730 && i === 5 && y < 64) {
        y = py + 0.27 * p.w * unit + 12;
      } else if (!follow && sx > sy * 0.82 && (i === 0 || i === 4)) {
        x = px + (i === 0 ? -1 : 1) * (p.w * 0.5 * unit + 70);
        y = py;
      } else if (!follow && i === 4) {
        y = py + 0.28 * p.w * unit + 19;
      } else if (!follow && i === 0 && sy > sx * 1.4 && height > 470) {
        y = py - p.w * unit * 0.57 - 14;
      } else if (i === 0 || i === 4) {
        y = py + 0.04 * unit * p.w;
      }
      const tooClose = Math.abs(ox + s.x * sx - x) < 73 && Math.abs(oy + s.y * sy - y) < 29;
      node.hidden = x < 21 || x > width - 21 || y < -30 || y > height - 12 || (tooClose && speed > 0);
      if (node.hidden) continue;
      const head = x < 147 || x > width - (width < 530 ? 167 : 268);
      const edge = unit < 0.48 ? 35 : width < 960 ? 50 : 78;
      node.style.left = clamp(x, edge, width - edge) + 'px';
      node.style.top =
        clamp(y, head ? (width < 411 && height < 488 ? 61 : height < 380 ? 67 : 86) : 23, height - 21) + 'px';
    }
  }
  function draw(t) {
    camera();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#104b79';
    ctx.fillRect(0, 0, width, height);
    ctx.translate(ox, oy);
    ctx.scale(sx, sy);
    drawChart(ctx, g, id, still ? 1.6 : t, speed, path, unit / sx, unit / sy);
  }
  function resize() {
    width = panel.clientWidth;
    height = panel.clientHeight;
    dpr = Math.min(devicePixelRatio || 1, 2);
    canvas.width = round(width * dpr);
    canvas.height = round(height * dpr);
    const fit = Math.min(width / W, height / H);
    if (follow) sx = sy = unit = Math.max(fit * 1.66, 0.77, height / H, width / W);
    else {
      // Let the chart fill the viewport while preserving island proportions.
      sx = width / W;
      sy = height / H;
      unit = Math.min(Math.sqrt(sx * sy), sx * 1.42, sy * 1.08);
    }
    panel.classList.toggle('compact-sea', unit < 0.48);
    query('[data-act="zoom"]').innerHTML = icon(follow ? 'map' : 'ship') + (follow ? '全圖' : '跟船');
    draw(performance.now() / 1000);
  }
  const round = Math.round;
  function step(dt) {
    let dx = stick?.x || 0,
      dy = stick?.y || 0;
    for (const k of keys) {
      dx += moves[k][0];
      dy += moves[k][1];
    }
    const point = path[0];
    if (point) {
      dx = point.x - s.x;
      dy = point.y - s.y;
    }
    const len = Math.hypot(dx, dy);
    if (!point && !len) {
      if (speed) {
        speed = 0;
        persist();
      }
      return;
    }
    const target = Math.atan2(dy, dx);
    const turn = wrap(target - s.angle);
    s.angle = wrap(s.angle + clamp(turn, -dt * 5.7, dt * 5.7));
    const limit = max * clamp(1.25 - Math.abs(turn) * 0.72, 0.03, 1);
    speed = Math.min(limit, speed + dt * max * 1.95);
    const stride = speed * dt * 5.6;
    const ratio = len ? (point ? Math.min(1, stride / len) : stride / len) : 0;
    if (len > 0.001 && !steer(g, dx * ratio, dy * ratio)) {
      stop();
      status = '前方無法通行，請轉向或點選港口';
      return;
    }
    changed = true;
    status = '';
    if (point && len <= stride + 0.001) {
      path.shift();
      if (!path.length) {
        if (to === -2) investigate();
        else if (to >= 0) dock(to);
        else stop();
      }
    }
  }
  function loop(now) {
    if (abort.signal.aborted) return;
    const dt = Math.min(0.085, (now - prev) / 1000);
    if (!document.hidden && !modal.open && (dt > 0.033 || speed || path.length || keys.size || stick)) {
      prev = now;
      step(dt);
      controls();
      if (now - lastSave > 1400) {
        persist();
        lastSave = now;
      }
      if (!still || speed || path.length || keys.size || lastDraw !== s.x + ',' + s.y) draw(now / 1000);
      lastDraw = s.x + ',' + s.y;
    } else if (modal.open || document.hidden) prev = now;
    if (!abort.signal.aborted) frame = requestAnimationFrame(loop);
  }
  let lastDraw = '';
  function clickSea(e) {
    const r = canvas.getBoundingClientRect();
    const p = { x: (e.clientX - r.left - ox) / sx, y: (e.clientY - r.top - oy) / sy };
    const i = ports.findIndex(
      (a) =>
        Math.abs(a.x - p.x) * sx < a.w * 0.49 * unit &&
        p.y > a.y - (a.w * 0.55 * unit) / sy &&
        p.y < a.y + (a.w * 0.31 * unit) / sy,
    );
    const by = nearby(p);
    pilot(i >= 0 ? i : by, p);
  }
  on(canvas, 'pointerdown', (e) => {
    if (e.button !== 0 || !e.isPrimary) return;
    canvas.setPointerCapture(e.pointerId);
    touch = { id: e.pointerId, x: e.clientX, y: e.clientY };
  });
  on(canvas, 'pointermove', (e) => {
    if (!touch || touch.id !== e.pointerId) return;
    const x = e.clientX - touch.x,
      y = e.clientY - touch.y,
      len = Math.hypot(x, y);
    if (len < 9 && !stick) return;
    path = [];
    to = -1;
    stick = len < 9 ? { x: 0, y: 0 } : { x: x / len, y: y / len };
    const r = canvas.getBoundingClientRect();
    pad.hidden = false;
    pad.style.left = touch.x - r.left + 'px';
    pad.style.top = touch.y - r.top + 'px';
    pad.style.transform = 'translate(-50%,-50%) rotate(' + Math.atan2(y, x) + 'rad)';
  });
  on(canvas, 'pointerup', (e) => {
    if (!touch || touch.id !== e.pointerId) return;
    const moved = !!stick;
    release();
    if (!moved) clickSea(e);
  });
  on(canvas, 'pointercancel', release);
  on(window, 'keydown', (e) => {
    if (modal.open || e.altKey || e.metaKey || e.ctrlKey || e.shiftKey) return;
    if (moves[e.code]) {
      e.preventDefault();
      path = [];
      to = -1;
      keys.add(e.code);
    } else if (e.code === 'Escape') stop();
    else if (e.code === 'KeyE' && !e.repeat) {
      const i = nearby(s);
      if (sighting(s) && distance(s, sighting(s)) <= 50) investigate();
      else if (i >= 0) pilot(i);
      else notify('請先駛近港口下方的棧橋');
    }
  });
  on(window, 'keyup', (e) => keys.delete(e.code));
  on(window, 'blur', () => {
    release();
    persist();
  });
  on(window, 'pagehide', persist);
  on(document, 'visibilitychange', () => {
    if (document.hidden) {
      release();
      persist();
    }
  });
  on(modal, 'beforetoggle', release);
  const observer = new ResizeObserver(resize);
  observer.observe(panel);
  resize();
  refresh();
  frame = requestAnimationFrame(loop);
  return {
    use,
    destroy() {
      persist();
      abort.abort();
      observer.disconnect();
      cancelAnimationFrame(frame);
    },
  };
}
