import { modRank, production } from './industry.js?v=4';
import { drawExpansions } from './expansions.js?v=4';
import { icon } from '../icons.js';
import { BY_ID } from '../fleet.js';
import { drawWalker } from './walkers.js?v=3';
import { hull, halo } from './scenes.js?v=4';
import { sites, dist, clamp, locationAt, directions, walk, W, H } from './streets.js?v=3';
import { requests, portRank } from './requests.js?v=3';
import { clock, remaining } from './voyages.js?v=3';

const hero = { actor: 'player', x: 833, y: 506, dx: 0.2, dy: 1, step: 0 };
const cat = { actor: 'cat', x: 761, y: 506, dx: 1, dy: 0, step: 0 };
const citizens = [
  { actor: 'engineer', name: '阿澤', x: 239, y: 483, dx: 1, dy: 0, step: 0, lo: 146, hi: 636, speed: 48 },
  { actor: 'sailor', name: '阿青', x: 593, y: 466, dx: 1, dy: 0, step: 0, lo: 411, hi: 1221, speed: 62 },
  { actor: 'vendor', name: '小杏', x: 1390, y: 493, dx: -1, dy: 0, step: 0, lo: 995, hi: 1550, speed: 42 },
];
const people = [hero, cat, ...citizens];
const still = matchMedia('(prefers-reduced-motion: reduce)');
const shortName = { yard: '造船', office: '委託', factory: '研發', dock: '出擊', expedition: '遠征' };
const byId = (id) => sites.find((s) => s.id === id);

export function townHTML(g) {
  return `<section class="village" aria-label="夕凪港">
    <div class="window" id="walk" tabindex="0" aria-label="母港街道，點擊地面或使用方向鍵移動，靠近設施按 E 進入">
      <div class="world">
        <canvas aria-hidden="true" width="${W}" height="${H}"></canvas>
        ${sites.map((s) => `<button type="button" class="pin ${s.id}" aria-label="${s.name}" data-walk="${s.id}" style="left:${(s.sign[0] / W) * 100}%;top:${(s.sign[1] / H) * 100}%">${icon(s.icon)}${s.name}<i></i></button>`).join('')}
      </div>
      <div class="portname"><h2>夕凪港</h2><span id="rank">${portRank(g)}</span></div>
      <button data-act="showcase" class="vista">${icon('camera')}觀艦</button>
      <div class="port-actions">
        <button data-act="manage">${icon('gear')}母港經營<i id="factory-ready" hidden></i></button>
        <button data-act="tab:world" class="go">${icon('map')}${g.sea.ship ? '繼續航行' : '航海探索'}</button>
      </div>
      <button id="enter" hidden></button>
    </div>
    <div class="travel">
      <div class="walkhelp"><b>港區導覽</b><span>點地面移動、點居民交談、點地標前往</span></div>
      <div class="destinations">${sites.map((s) => `<button data-walk="${s.id}" aria-label="前往${s.name}">${icon(s.icon)}<span>${shortName[s.id]}</span><i></i></button>`).join('')}</div>
      <div class="walkkeys">W A S D　移動　·　E　互動</div>
      <div id="travelHint" role="status"></div>
    </div>
  </section>`;
}

function glowWater(c, t) {
  c.save();
  c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 230; i++) {
    const x = ((i * 557.7 + i * i * 6.823) % W) + Math.sin(i + t) * 7;
    const y = 615 + ((i * 173.09) % 313);
    if ((x > 310 && x < 660 && y < 817) || (x > 1260 && x < 1608 && y < 753)) continue;
    c.globalAlpha = Math.pow((1 + Math.sin(i + t * (1 + (i % 4) * 0.5))) * 0.5, 4) * 0.51;
    c.fillStyle = x < 170 || Math.abs(x - 1270) < 47 || Math.abs(x - 892) < 20 ? '#ffa443' : '#79dbff';
    c.fillRect(x, y, 3 + (i % 17), 1 + (i % 2));
  }
  for (const [x, y] of [
    [44, 492],
    [419, 492],
    [640, 490],
    [1271, 490],
    [1617, 490],
    [337, 688],
    [624, 688],
    [1434, 354],
    [203, 268],
    [920, 332],
    [815, 332],
  ]) {
    c.globalAlpha = 0.54 + 0.14 * Math.sin(4 * t + x) + 0.07 * Math.cos(t * 7 + y);
    halo(c, x, y, x === 1434 ? 90 : 48, '#fff2a5', '#ff8b322e');
  }
  for (let i = 0; i < 50; i++) {
    const f = (i * 0.369 + t * 0.11) % 1;
    c.globalAlpha = 0.54 * Math.sin(f * Math.PI);
    halo(
      c,
      ((i * 773.33) % W) + 25 * Math.sin(i + t * 0.8),
      570 - f * 455,
      3 + (i % 4),
      '#ffe7a2',
      '#ffbf283a',
    );
  }
  c.restore();
}

function advance(p, x, y, dt) {
  const dx = x - p.x,
    dy = y - p.y,
    d = Math.hypot(dx, dy);
  p.moving = d > 0.001;
  if (p.moving) {
    p.dx = dx / d;
    p.dy = dy / d;
    p.x = x;
    p.y = y;
    p.step += Math.min(dt * 4, d / (p.actor === 'cat' ? 54 : 82));
  }
}
const keys = {
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  KeyW: [0, -1],
  KeyS: [0, 1],
  KeyA: [-1, 0],
  KeyD: [1, 0],
};
export function mountTown(root, g, onVisit) {
  const panel = root.querySelector('.window'),
    world = root.querySelector('.world'),
    canvas = world.querySelector('canvas'),
    c = canvas.getContext('2d');
  const hint = root.querySelector('#travelHint'),
    enter = root.querySelector('#enter');
  const down = new Set(),
    abort = new AbortController(),
    options = { signal: abort.signal };
  const modal = document.getElementById('modal');
  let route = [],
    pending = '',
    talking = null,
    nearby,
    last = 0,
    frame = 0,
    paused = false,
    zoom = 1,
    stopAt = 0;
  const listen = (el, event, fn) => el.addEventListener(event, fn, options);
  const markers = [...root.querySelectorAll('[data-walk]')];
  const pins = sites.map((s) => ({ pin: root.querySelector('.pin.' + s.id), site: s }));
  let width, height, cameraKey;
  function badges() {
    const ready = requests(g).filter((r) => r.ready).length;
    const secs = remaining(g);
    root.querySelector('#factory-ready').hidden = !production(g).batches;
    for (const marker of markers) {
      const value =
        marker.dataset.walk === 'office' && ready
          ? String(ready)
          : marker.dataset.walk === 'expedition' && g.trip
            ? secs
              ? '…'
              : '!'
            : '';
      const badge = marker.querySelector('i');
      if (badge.textContent !== value) badge.textContent = value;
    }
    root.querySelector('#rank').textContent = portRank(g);
    const timer = modal.querySelector('#away');
    if (timer && g.trip) {
      timer.textContent = secs ? clock(secs) : '已返航';
      const collect = modal.querySelector('[data-act="unload"]');
      collect.disabled = secs > 0;
      collect.textContent = secs ? '等待返航' : '領取物資';
    }
  }
  const ticker = setInterval(badges, 1000);
  badges();
  function aim(id) {
    markers.forEach((m) => m.classList.toggle('target', m.dataset.walk === id));
    hint.textContent = id ? '前往' + (byId(id)?.name || talking?.name || '') + '…' : '';
  }
  function camera() {
    const x = clamp(width / 2 - hero.x * zoom, width - W * zoom, 0);
    const centerY = H * 0.526 + clamp((hero.y - 495) * 0.64, -62, 129);
    const y = clamp(height / 2 - centerY * zoom, height - H * zoom, 0);
    const transform = 'translate3d(' + Math.round(x) + 'px,' + Math.round(y) + 'px,0)';
    if (cameraKey === transform) return;
    cameraKey = transform;
    world.style.transform = transform;
    for (const { pin, site, edge } of pins) {
      const sx = site.sign[0] * zoom + x;
      pin.style.visibility = sx < edge || sx > width - edge ? 'hidden' : '';
      const sy = site.sign[1] * zoom + y;
      pin.style.top = clamp(sy, 32, height - 34) - y + 'px';
    }
  }
  function size() {
    width = panel.clientWidth;
    height = panel.clientHeight;
    zoom = Math.max(width / W, height / H);
    cameraKey = null;
    for (const item of pins) item.edge = item.pin.offsetWidth / 2 + 9;
    world.style.width = W * zoom + 'px';
    world.style.height = H * zoom + 'px';
    camera();
  }
  function travel(target, id = '', resident = null) {
    down.clear();
    talking = resident;
    pending = id;
    route = directions(hero, target);
    aim(id);
    if (still.matches) {
      Object.assign(hero, { x: route.at(-1).x, y: route.at(-1).y });
      Object.assign(cat, directions(hero, { x: hero.x - 53, y: hero.y }).at(-1));
    }
    panel.focus({ preventScroll: true });
  }
  function go(id) {
    const place = byId(id);
    if (!place) return;
    if (panel.getBoundingClientRect().top < 0) window.scrollTo(0, 0);
    travel(place, id);
  }
  function cancel() {
    pending = '';
    route = [];
    talking = null;
    aim('');
    down.clear();
  }
  function arrive() {
    const id = pending;
    if (!id) return;
    cancel();
    hero.dx = 0;
    hero.dy = id === 'dock' || id === 'expedition' ? 1 : -1;
    onVisit(id);
    badges();
  }
  function move(dt, t) {
    let vx = 0,
      vy = 0;
    for (const key of down) {
      vx += keys[key][0];
      vy += keys[key][1];
    }
    const target = route[0],
      speed = dt * (pending ? 465 : 354);
    hero.moving = false;
    if (target) {
      const d = dist(hero, target),
        f = d > speed ? speed / d : 1;
      advance(hero, hero.x + (target.x - hero.x) * f, hero.y + (target.y - hero.y) * f, dt);
      if (f === 1) route.shift();
      if (!route.length && pending) stopAt = t + 0.09;
    } else if (pending) {
      if (t >= stopAt) arrive();
    } else if (vx || vy) {
      const step = speed / Math.hypot(vx, vy);
      const q = walk(hero, vx * step, vy * step);
      advance(hero, q.x, q.y, dt);
    }
    const resting = !hero.moving && !route.length && dist(cat, hero) < 90;
    const side = hero.x > 1250 && hero.y > 520 ? 1 : -1;
    const follow = directions(cat, resting ? { x: hero.x + side * 61, y: hero.y + 8 } : hero);
    const waypoint = follow[0],
      gap = dist(cat, waypoint);
    const step = Math.min(gap - (follow.length === 1 && !resting ? 55 : 0), dt * (resting ? 170 : 515));
    cat.moving = false;
    if (step > 0)
      advance(
        cat,
        cat.x + ((waypoint.x - cat.x) * step) / gap,
        cat.y + ((waypoint.y - cat.y) * step) / gap,
        dt,
      );
    for (const p of citizens) {
      p.moving = false;
      if (p === talking || still.matches) continue;
      if (
        Math.abs(p.y - hero.y) < 65 &&
        Math.abs(p.x - hero.x) < 92 &&
        (hero.x - p.x) * p.dx > 0 &&
        p.x > p.lo + 4 &&
        p.x < p.hi - 4
      )
        p.dx *= -1;
      if (p.x <= p.lo || p.x >= p.hi) p.dx = p.x <= p.lo ? 1 : -1;
      advance(p, p.x + p.dx * p.speed * dt, p.y, dt);
    }
    const closest = sites.find((s) => dist(hero, s) < 77);
    if (nearby !== closest) {
      nearby = closest;
      for (const { pin, site } of pins) pin.classList.toggle('nearby', site === nearby);
      if (nearby) enter.innerHTML = icon(nearby.icon) + '進入' + nearby.name + ' <kbd>E</kbd>';
    }
    enter.hidden = !nearby || !!pending || !!route.length;
  }
  function draw(t) {
    c.clearRect(0, 0, W, H);
    glowWater(c, t);
    drawExpansions(c, g.industry.levels, t);
    const ship = g.team[0];
    if (g.sea.ship !== ship)
      hull(
        c,
        ship,
        g.ships[ship].tune,
        948,
        799 + Math.sin(t * 1.75) * 2,
        BY_ID[ship].type === 'DD' ? 459 : 561,
        t,
        false,
        modRank(g, ship),
      );
    if (route.length) {
      c.save();
      c.beginPath();
      c.moveTo(hero.x, hero.y);
      for (const p of route) c.lineTo(p.x, p.y);
      c.strokeStyle = '#ffedaae0';
      c.setLineDash([3, 15]);
      c.lineDashOffset = -t * 62;
      c.lineCap = 'round';
      c.lineWidth = 5;
      c.stroke();
      c.setLineDash([]);
      const dest = route.at(-1);
      c.beginPath();
      c.ellipse(dest.x, dest.y, 20 + 4 * Math.sin(t * 6), 10, 0, 0, 2 * Math.PI);
      c.stroke();
      c.restore();
    }
    c.save();
    c.beginPath();
    c.ellipse(hero.x, hero.y, 39, 12, 0, 0, Math.PI * 2);
    c.fillStyle = '#ffcd5438';
    c.fill();
    c.strokeStyle = '#fff1b9';
    c.lineWidth = 2.5;
    c.stroke();
    c.restore();
    for (const p of [...people].sort((a, b) => a.y - b.y)) {
      const h = (p === hero ? 109 : p === cat ? 100 : 86) * (1 + (p.y - 500) / 1700);
      drawWalker(c, p.actor, p.x, p.y, h, p.dx, p.dy, p.moving ? p.step : -1, t);
      if (p === hero) {
        c.save();
        c.translate(p.x, p.y - h - 13 + 4 * Math.cos(t * 3));
        c.beginPath();
        c.moveTo(-11, -11);
        c.lineTo(11, -11);
        c.lineTo(0, 1);
        c.closePath();
        c.fillStyle = '#ffdb78';
        c.shadowBlur = 6;
        c.shadowColor = '#361200';
        c.fill();
        c.restore();
      }
    }
  }
  function loop(now) {
    if (!root.isConnected) return;
    const active = route.length || pending || down.size;
    if (!paused && !modal.open && !document.hidden && now - last >= (active ? 15 : 39)) {
      const dt = Math.min(0.055, (now - last) / 1000);
      last = now;
      move(dt, now / 1000);
      camera();
      draw(still.matches ? 1 : now / 1000);
    }
    frame = requestAnimationFrame(loop);
  }
  const obs = new ResizeObserver(size);
  obs.observe(panel);
  size();
  draw(1);
  const visible = new IntersectionObserver((entries) => {
    paused = !entries[0].isIntersecting;
    if (paused) cancel();
  });
  visible.observe(panel);
  listen(window, 'blur', () => down.clear());
  listen(window, 'keydown', (e) => {
    if (modal.open || paused || e.altKey || e.ctrlKey || e.metaKey) return;
    if (keys[e.code]) {
      e.preventDefault();
      if (pending || route.length) cancel();
      down.add(e.code);
    } else if (e.code === 'Escape') cancel();
    else if (
      (e.code === 'KeyE' || (e.code === 'Enter' && e.target.tagName !== 'BUTTON')) &&
      nearby &&
      !e.repeat
    ) {
      e.preventDefault();
      go(nearby.id);
    }
  });
  listen(window, 'keyup', (e) => down.delete(e.code));
  listen(enter, 'click', () => {
    if (nearby) go(nearby.id);
  });
  for (const pin of markers) listen(pin, 'click', () => go(pin.dataset.walk));
  listen(panel, 'click', (e) => {
    if (e.target.closest('button')) return;
    const rect = world.getBoundingClientRect();
    const x = (e.clientX - rect.left) / zoom,
      y = (e.clientY - rect.top) / zoom;
    const resident = citizens.find((p) => Math.abs(x - p.x) < 34 && y > p.y - 82 && y <= p.y);
    if (resident) {
      travel({ x: resident.x + (hero.x > resident.x ? 61 : -61), y: resident.y }, resident.actor, resident);
      return;
    }
    const place = locationAt(x, y);
    if (place) go(place.id);
    else if (g.sea.ship !== g.team[0] && y > 632 && x > 657 && x < 1240) onVisit('flagship');
    else travel({ x, y });
  });
  listen(modal, 'close', () => {
    down.clear();
    badges();
  });
  listen(modal, 'beforetoggle', () => cancel());
  frame = requestAnimationFrame(loop);
  return {
    go,
    badges,
    destroy() {
      clearInterval(ticker);
      cancelAnimationFrame(frame);
      obs.disconnect();
      visible.disconnect();
      abort.abort();
    },
  };
}
