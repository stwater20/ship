import { project } from './geo.js';
import { places } from './voyages.js?v=5';
import { createWakePainter } from './wake.js';
import { paintModel, vesselSize, fitToShore } from './models.js';

import { shoreline } from './clearance.js';
import { ferryFacts } from './ferry.js';
import { guides } from './guide.js';

const clamp = (x, min, max) => Math.min(max, Math.max(min, x));
const $ = (id) => document.getElementById(id);
const gradient = (g, w, h, dusk) => {
  const ink = g.createLinearGradient(0, h, w, 0);
  ink.addColorStop(0, dusk ? '#0a2046' : '#197ec3');
  ink.addColorStop(0.32, dusk ? '#103b64' : '#299ed1');
  ink.addColorStop(0.55, dusk ? '#125476' : '#32bbd2');
  ink.addColorStop(0.78, dusk ? '#595887' : '#66d7d8');
  ink.addColorStop(1, dusk ? '#b3738e' : '#a9e9de');
  return ink;
};
const shallow = [
  [60, '#65fce42b', '#35cdd526'],
  [31, '#74fbe15c', '#38e2e039'],
  [14, '#bafbe783', '#77f5ef57'],
  [4, '#fffef2e6', '#c3ffff9c'],
];
const seeded = (i) => (((Math.sin(i * 1237.7) * 871.1) % 1) + 1) % 1;

// Paint a seamless swatch once. The pattern moves with the map through a pan
// or a camera follow, including the frame where the backing canvas is recached.
function seaPattern(g, dusk, dpr) {
  const tile = document.createElement('canvas');
  tile.width = Math.round(512 * dpr);
  tile.height = Math.round(384 * dpr);
  const brush = tile.getContext('2d');
  brush.scale(tile.width / 512, tile.height / 384);
  const swell = new Path2D('M-97 8Q-50 3 0-9T109-11Q49-12 16-2T-97 8');
  const crest = new Path2D('M-18 1Q-9 1-3-1T18-2Q7-2 0 .3T-18 1M-5 5Q-1 3 9 4L3 5Z');
  for (let i = 0; i < 112; i++) {
    const broad = i < 19;
    const x = seeded(i + 812) * 512,
      y = seeded(i + 113) * 384;
    const size = 0.35 + seeded(i + 201) * 0.85;
    brush.fillStyle = i % 4 ? '#d9ffff' : '#004284';
    brush.globalAlpha = (0.4 + seeded(i)) * (broad ? 0.085 : 0.26) * (dusk ? 0.65 : 1);
    // Wrap the ends of a brush stroke if they cross the swatch edge.
    for (const dx of [0, x < 256 ? 512 : -512]) {
      for (const dy of [0, y < 192 ? 384 : -384]) {
        brush.save();
        brush.translate(x + dx, y + dy);
        brush.scale(size, 0.6 + seeded(i + 71));
        brush.fill(broad ? swell : crest);
        brush.restore();
      }
    }
  }
  const pattern = g.createPattern(tile, 'repeat');
  return (x, y) => {
    pattern.setTransform(new DOMMatrix([512 / tile.width, 0, 0, 384 / tile.height, x, y]));
    return pattern;
  };
}

const hits = ([x, y, width, height], [u, v, breadth, depth]) =>
  Math.abs(x - u) < (width + breadth) / 2 && Math.abs(y - v) < (height + depth) / 2;
const offsets = [
  [0, 0],
  [37, 0],
  [-37, 0],
  [0, -37],
  [0, 37],
  [-32, -24],
  [32, -24],
  [32, 24],
  [-32, 24],
];
function paths(tiles) {
  return tiles.map(({ b, shapes }) => {
    const art = {};
    for (const [k, groups] of Object.entries(shapes)) {
      const path = new Path2D();
      // Vector tiles clip water at the edge of a small tile buffer.
      // Draw the shallows along real coasts only, never along a tile seam.
      const shore = k === 'water' ? (art.shore = new Path2D()) : null;
      for (const lines of groups)
        for (const line of lines) {
          path.moveTo(line[0], line[1]);
          shore?.moveTo(line[0], line[1]);
          for (let i = 2; i < line.length; i += 2) {
            const x = line[i],
              y = line[i + 1];
            path.lineTo(x, y);
            if (!shore) continue;
            const seam =
              (x === line[i - 2] && (x <= b[0] || x >= b[2])) ||
              (y === line[i - 1] && (y <= b[1] || y >= b[3]));
            if (seam) shore.moveTo(x, y);
            else shore.lineTo(x, y);
          }
          if (line[0] === line.at(-2) && line[1] === line.at(-1)) path.closePath();
        }
      art[k] = path;
    }
    return { b, art };
  });
}
export function createMap(area, key, tiles, onSpot, onTrackEnd) {
  const map = $('chart'),
    bg = $('cartography'),
    ocean = $('motion'),
    markers = $('vessels');
  const g = bg.getContext('2d'),
    m = ocean.getContext('2d');
  const features = paths(tiles);
  const clearance = shoreline(tiles);
  let maxZoom, closeZoom;
  const minX = Math.min(...tiles.map((t) => t.b[0])),
    maxX = Math.max(...tiles.map((t) => t.b[2]));
  const minY = Math.min(...tiles.map((t) => t.b[1])),
    maxY = Math.max(...tiles.map((t) => t.b[3]));
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const glint = new Path2D('M0-5Q.5-.5 7 0Q.5 .5 0 5Q-.5 .5-7 0Q-.5-.5 0-5Z');
  const drawWake = createWakePainter();
  let space = 0;
  const highlights = Array.from({ length: 180 }, (_, i) => ({
    x: seeded(i + 551),
    y: seeded(i + 205),
    rate: 0.5 + seeded(i + 723) * 0.52,
    phase: i * 1.9,
  }));
  let texture;
  const landmarks = document.createElement('div');
  landmarks.id = 'landmarks';
  map.insertBefore(landmarks, markers);
  const stops = guides[key].stops.map(({ lon, lat, name }, index) => {
    const button = document.createElement('button');
    const label = document.createElement('span');
    const number = document.createElement('b');
    const point = project(area, lon, lat);
    number.textContent = String(index + 1);
    label.textContent = name;
    button.className = 'map-stop';
    button.type = 'button';
    button.hidden = true;
    button.setAttribute('aria-label', '查看景點 ' + (index + 1) + ' ' + name);
    button.append(number, label);
    button.onclick = () => {
      selectStop(index);
      if (onSpot) onSpot(index);
      else focus(point, key === 'liuqiu' ? 5 : 2.5);
    };
    landmarks.append(button);
    return { button, label, point, index, width: name.length * 13 + 20 };
  });
  let selectedStop = -1,
    tracked = '',
    dusk = document.documentElement.dataset.theme === 'dusk';
  let pad = 0,
    originX = 0,
    originY = 0,
    previousSlide = '';
  let controls = [],
    pins = [];
  const pointers = new Map(),
    markersById = new Map();
  let cx = 0,
    cy = 0,
    w,
    h,
    base,
    scale,
    zoom = 1,
    fx,
    fy,
    dpr,
    dirty = true;
  let motionClip;
  const screen = ([x, y]) => [fx + (x - cx) * scale, fy + (y - cy) * scale];
  function clampView() {
    scale = Math.max(zoom * base, w / (maxX - minX), h / (maxY - minY));
    cx = clamp(cx, minX + fx / scale, maxX - (w - fx) / scale);
    cy = clamp(cy, minY + fy / scale, maxY - (h - fy) / scale);
  }
  function drawBase() {
    dirty = false;
    originX = cx;
    originY = cy;
    // Keep a little extra cartography on all sides while tracking. CSS can
    // translate the cached base between redraws without moving any GPS points.
    const margin = pad * dpr;
    const tx = fx - cx * scale,
      ty = fy - cy * scale;
    g.setTransform(dpr, 0, 0, dpr, margin, margin);
    const sea = gradient(g, w, h, dusk);
    if (!texture) {
      texture = seaPattern(g, dusk, dpr);
      markers.style.setProperty('--cabin', dusk ? '#ffc35c' : '#0d476c');
    }
    g.fillStyle = dusk ? '#343c59' : '#f4f2e8';
    g.fillRect(-pad, -pad, w + 2 * pad, h + 2 * pad);
    motionClip = new Path2D();
    const transform = new DOMMatrix([scale, 0, 0, scale, tx, ty]);
    for (const {
      b: [x, y, r, b],
      art,
    } of features) {
      const l = Math.round((tx + x * scale) * dpr),
        t = Math.round((ty + y * scale) * dpr);
      const right = Math.round((tx + r * scale) * dpr),
        bottom = Math.round((ty + b * scale) * dpr);
      if (l > w * dpr + margin || right < -margin || t > h * dpr + margin || bottom < -margin) continue;
      g.save();
      g.resetTransform();
      g.beginPath();
      g.rect(l + margin, t + margin, right - l, bottom - t);
      g.clip();
      g.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * tx + margin, dpr * ty + margin);
      const ink = (k, c) => {
        if (art[k]) {
          g.fillStyle = c;
          g.fill(art[k]);
        }
      };
      const stroke = (k, c, size) => {
        if (art[k]) {
          g.strokeStyle = c;
          g.lineWidth = size / scale;
          g.stroke(art[k]);
        }
      };
      ink('port', dusk ? '#43435f' : '#e1e5e8');
      ink('park', dusk ? '#25505b' : '#cae6c3');
      ink('wood', dusk ? '#173c4c' : '#b4dcb9');
      ink('sand', dusk ? '#986e6e' : '#fbe7bd');
      g.lineCap = g.lineJoin = 'round';
      stroke('river', dusk ? '#327f9b' : '#97d8e6', 1.7);
      if (art.water) {
        const mask = new Path2D();
        mask.addPath(art.water, transform);
        motionClip.addPath(mask);
        g.save();
        g.setTransform(dpr, 0, 0, dpr, margin, margin);
        g.fillStyle = sea;
        g.fill(mask);
        g.clip(mask);
        const coast = new Path2D();
        coast.addPath(art.shore, transform);
        for (const [width, col, twilight] of shallow) {
          g.lineWidth = width;
          g.strokeStyle = dusk ? twilight : col;
          g.stroke(coast);
        }
        g.restore();
      }
      if (art.pier) {
        ink('pier', dusk ? '#b19289' : '#eeefec');
        stroke('pier', dusk ? '#ffdeaf' : '#f4f3ed', 1.4);
      }
      const size = clamp(scale * 14, 0.74, 2.9);
      stroke('street', dusk ? '#b5a1ab54' : '#ffffffc2', size * 0.84);
      stroke('road', dusk ? '#fc9a6a2e' : '#dbdcd3', 2.85 * size);
      stroke('road', dusk ? '#ffcc8d94' : '#ffffff', (dusk ? 1.1 : 2.15) * size);
      stroke('main', dusk ? '#fd94733d' : '#fffefa', size * 4);
      stroke('main', dusk ? '#f7ac78' : '#f7c980', size * (dusk ? 1.5 : 2.3));
      if (dusk) {
        // Street-lamp pools stay on the road centrelines at any zoom.
        g.setLineDash([0.2 / scale, 16 / scale]);
        stroke('road', '#ffdfa575', 2.5 * size);
        stroke('road', '#fff4be', 1.3 * size);
        g.setLineDash([0.2 / scale, 24 / scale]);
        stroke('main', '#ffb65e57', 5 * size);
        stroke('main', '#ffebae', 2 * size);
      }
      g.restore();
    }
    g.save();
    g.clip(motionClip);
    g.lineWidth = 1;
    g.strokeStyle = dusk ? '#b4e3ff12' : '#e4fcff1a';
    const step = 10 ** Math.floor(Math.log10(200 / scale));
    for (let x = ((tx + pad) % (step * scale)) - pad; x < w + pad; x += step * scale) {
      g.beginPath();
      g.moveTo(x, -pad);
      g.lineTo(x, h + pad);
      g.stroke();
    }
    for (let y = ((ty + pad) % (step * scale)) - pad; y < h + pad; y += step * scale) {
      g.beginPath();
      g.moveTo(-pad, y);
      g.lineTo(w + pad, y);
      g.stroke();
    }
    g.fillStyle = texture(tx, ty);
    g.fillRect(-pad, -pad, w + 2 * pad, h + 2 * pad);
    g.restore();
    const labelBounds = [];
    const crowded = (box) => labelBounds.some((b) => hits(b, box)) || controls.some((b) => hits(b, box));
    function text(name, x, y, kind) {
      g.save();
      g.font =
        (kind === 'city' ? '600 16px' : kind === 'bay' ? '500 14px' : '600 13px') +
        ' "PingFang TC", "Microsoft JhengHei",sans-serif';
      const lw = g.measureText(name).width + 10;
      const bounds = [x, y, lw, 22];
      if (x < lw / 2 - pad || x > w + pad - lw / 2 || y < 20 - pad || y > h + pad - 20 || crowded(bounds)) {
        g.restore();
        return;
      }
      labelBounds.push(bounds);
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.lineJoin = 'round';
      g.strokeStyle = dusk ? '#121e38ee' : kind === 'bay' ? '#d3f3ff99' : '#ffffffea';
      g.lineWidth = 3;
      g.strokeText(name, x, y);
      g.fillStyle = kind === 'bay' ? (dusk ? '#92d8e7' : '#286b91') : dusk ? '#fae7d0' : '#455761';
      g.fillText(name, x, y);
      g.restore();
    }
    const ports = [];
    if (key === 'liuqiu') {
      const { lines } = ferryFacts;
      for (const p of [lines[0].from, lines[0].to, ...(scale > 0.054 ? [lines[1].from, lines[1].to] : [])]) {
        const [x, y] = screen(project(area, p.lon, p.lat));
        ports.push({ x, y, name: p.name });
      }
    }
    // Place the actual HTML buttons first so canvas text leaves them room.
    // If a stop nearly coincides with a pier, tether it to its exact position.
    pins = [];
    if (!landmarks.hidden) {
      for (const stop of [...stops].sort(
        (a, b) => Number(b.index === selectedStop) - Number(a.index === selectedStop),
      )) {
        const { button, point, width, index } = stop;
        const selected = index === selectedStop;
        const [x, y] = screen(point);
        button.classList.toggle('active', selected);
        button.setAttribute('aria-pressed', String(selected));
        if (x < -pad || x > w + pad || y < -pad || y > h + pad) {
          button.hidden = true;
          continue;
        }
        let best;
        for (const [dx, dy] of offsets) {
          const u = x + dx,
            v = y + dy;
          const box = [u, v, 32, 32];
          if (crowded(box) || u < 15 - pad || u > w + pad - 15 || v < 15 - pad || v > h + pad - 15) continue;
          if (ports.some((p) => Math.hypot(p.x - u, p.y - v) < 34)) continue;
          const name = [v + 28, v - 28]
            .map((t) => [u, t, width, 24])
            .find(
              (b) =>
                !crowded(b) &&
                u >= width / 2 &&
                u <= w - width / 2 &&
                b[1] > 15 &&
                b[1] < h - 15 &&
                !ports.some((p) => hits([p.x, p.y, 36, 44], b)),
            );
          if (!best || name) best = { box, name };
          if (name || (!selected && dx === 0 && dy === 0)) break;
        }
        if (!best && !selected) {
          button.hidden = true;
          continue;
        }
        const { box, name } = best ?? { box: [x, y, 32, 32] };
        const [u, v] = box;
        if (u !== x || v !== y) {
          g.save();
          g.beginPath();
          g.moveTo(u, v);
          g.lineTo(x, y);
          g.strokeStyle = dusk ? '#98f7de' : '#167f67';
          g.lineWidth = 1.25;
          g.stroke();
          g.beginPath();
          g.arc(x, y, 2.5, 0, Math.PI * 2);
          g.fillStyle = g.strokeStyle;
          g.fill();
          g.restore();
        }
        button.style.transform = 'translate3d(calc(' + u + 'px - 50%), calc(' + v + 'px - 50%),0)';
        button.classList.toggle('above', name?.[1] < v);
        const caption = name || (selected ? [u, v + 28, width, 24] : null);
        labelBounds.push(box);
        if (caption) labelBounds.push(caption);
        pins.push({ stop, box, caption });
      }
    }
    for (const { x, y, name } of ports) {
      g.save();
      g.beginPath();
      g.arc(x, y, 5, 0, Math.PI * 2);
      g.fillStyle = dusk ? '#e9b266' : '#1c6389';
      g.strokeStyle = '#fff';
      g.lineWidth = 2;
      g.fill();
      g.stroke();
      g.restore();
      text(name, x, y - 16, 'port');
    }
    for (const [name, x, y, bay] of places[key]) text(name, ...screen([x, y]), bay ? 'bay' : 'city');
    const length =
      [10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000].filter((v) => v * scale <= 88).at(-1) || 10;
    $('scale').style.width = length * scale + 'px';
    $('scale').textContent = length >= 1000 ? length / 1000 + ' km' : length + ' m';
    $('closer').disabled = zoom >= maxZoom;
    $('wider').disabled = zoom <= 0.85;
  }
  function sizeGround() {
    pad = tracked ? (w < 700 ? 60 : 100) : 0;
    const width = w + 2 * pad,
      height = h + 2 * pad;
    bg.width = Math.round(width * dpr);
    bg.height = Math.round(height * dpr);
    bg.style.width = width + 'px';
    bg.style.height = height + 'px';
    bg.style.left = bg.style.top = -pad + 'px';
    dirty = true;
  }
  function resize() {
    const box = map.getBoundingClientRect(),
      frame = $('clearArea').getBoundingClientRect();
    space = Math.min(frame.width, frame.height);
    w = box.width;
    h = box.height;
    controls = [
      ...map.parentElement.parentElement.querySelectorAll(
        '.bar, .tools, .transport, .panel, #selection:not([hidden])',
      ),
    ].map((el) => {
      const r = el.getBoundingClientRect();
      return [r.left - box.left + r.width / 2, r.top - box.top + r.height / 2, r.width + 6, r.height + 6];
    });
    fx = frame.left - box.left + frame.width / 2;
    fy = frame.top - box.top + frame.height / 2;
    const previousBase = base;
    base =
      Math.min(
        frame.width / (area.span * (key === 'liuqiu' ? 0.56 : 0.94)),
        frame.height / (area.span * (key === 'liuqiu' ? 0.94 : 0.84)),
      ) / 1000;
    // With the camera close, use metres instead of the overview's viewport
    // fit. Otherwise a ferry in a 20 km area can span an entire port on mobile.
    closeZoom = Math.max(14, 2.25 / base);
    maxZoom = Math.max(18, 4 / base);
    if (previousBase && zoom >= 10) zoom = Math.min(maxZoom, (zoom * previousBase) / base);
    const density = Math.min(window.devicePixelRatio || 1, 2);
    if (density !== dpr) texture = null;
    dpr = density;
    sizeGround();
    ocean.width = Math.round(w * dpr);
    ocean.height = Math.round(h * dpr);
    m.setTransform(dpr, 0, 0, dpr, 0, 0);
    clampView();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(map);
  observer.observe($('clearArea'));
  resize();
  function track(id) {
    if (tracked === id) return;
    const changePadding = !!tracked !== !!id;
    tracked = id;
    if (changePadding) sizeGround();
    dirty = true;
  }
  function stopTracking() {
    if (!tracked) return;
    track('');
    onTrackEnd?.();
  }
  function setDusk(value) {
    if (dusk === value) return;
    dusk = value;
    texture = null;
    dirty = true;
  }
  function setSpots(show) {
    landmarks.hidden = !show;
    if (!show) selectedStop = -1;
    dirty = true;
  }
  function selectStop(index) {
    if (index !== -1) {
      stopTracking();
      setSpots(true);
    }
    selectedStop = index;
    dirty = true;
  }
  function focus(point, level = zoom) {
    stopTracking();
    [cx, cy] = point;
    zoom = clamp(level, 0.85, maxZoom);
    dirty = true;
  }
  function reset() {
    focus([0, 0], 1);
  }
  function frameGroup(points) {
    if (tracked || !points.length) return;
    const xs = points.map((p) => p[0]),
      ys = points.map((p) => p[1]);
    const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const view = $('clearArea').getBoundingClientRect();
    const fit = Math.min(view.width / (right - left + 900), view.height / (bottom - top + 1000)) / base;
    focus([(left + right) / 2, (top + bottom) / 2], Math.min(4.25, fit));
  }
  function magnify(by, x = fx, y = fy) {
    const z = clamp(zoom * by, 0.85, maxZoom),
      diff = 1 - zoom / z;
    if (!tracked) {
      cx += (diff * (x - fx)) / scale;
      cy += (diff * (y - fy)) / scale;
    }
    zoom = z;
    dirty = true;
  }
  $('closer').onclick = () => magnify(1.55);
  $('wider').onclick = () => magnify(1 / 1.55);
  $('center').onclick = reset;
  map.addEventListener(
    'wheel',
    (e) => {
      if (w < 760 && !e.ctrlKey) return;
      if (Math.abs(e.deltaY) < 1) return;
      if (e.ctrlKey || e.shiftKey) {
        e.preventDefault();
        const box = map.getBoundingClientRect();
        magnify(Math.exp(-e.deltaY * 0.006), e.clientX - box.left, e.clientY - box.top);
      }
    },
    { passive: false },
  );
  map.onkeydown = (e) => {
    if (e.target !== map) return;
    const action = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
    if (action) {
      e.preventDefault();
      focus([cx + (action[0] * 50) / scale, cy + (action[1] * 50) / scale]);
    }
    if (e.key === '+' || e.key === '=') magnify(1.45);
    if (e.key === '-') magnify(1 / 1.45);
    if (e.key === 'Home') reset();
  };
  const dist = () => {
    const [a, b] = pointers.values();
    return Math.hypot(a.x - b.x, a.y - b.y);
  };
  map.onpointerdown = (e) => {
    if (e.target.closest('button,a')) return;
    map.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    map.classList.add('drag');
  };
  map.onpointermove = (e) => {
    const prior = pointers.get(e.pointerId);
    if (!prior || !scale) return;
    stopTracking();
    const count = pointers.size;
    const span = count === 2 ? dist() : 0;
    cx -= (e.clientX - prior.x) / scale / count;
    cy -= (e.clientY - prior.y) / scale / count;
    prior.x = e.clientX;
    prior.y = e.clientY;
    if (span > 5) magnify(dist() / span);
    dirty = true;
  };
  map.onlostpointercapture = (e) => {
    pointers.delete(e.pointerId);
    if (!pointers.size) map.classList.remove('drag');
  };
  function sunlight(stamp) {
    const count = clamp(Math.round((w * h) / 6200), 24, highlights.length);
    for (let i = 0; i < count; i++) {
      const light = highlights[i];
      const phase = stamp * light.rate + light.phase;
      const pulse = Math.sin(phase);
      if (pulse < 0.1) continue;
      const x = light.x * w + 6 * Math.cos(phase),
        y = light.y * h;
      m.fillStyle = dusk ? (light.x > light.y ? '#ffe7ab' : '#a5eeff') : '#f6fffb';
      m.globalAlpha = pulse ** 3 * 0.69;
      if (i % 5 === 0) {
        m.save();
        m.translate(x, y);
        m.scale(pulse, pulse);
        m.fill(glint);
        m.restore();
      } else {
        m.fillRect(x, y, 2 + pulse * 9, 1.4);
        m.fillRect(x - 3, y + 3, 4, 0.9);
      }
    }
    m.globalAlpha = 1;
  }
  function layout(b, selected) {
    const active = b.id === selected;
    const [x, y] = screen(b.point);
    let { length, beam } = vesselSize(b, zoom, space, active);
    const inset =
      active && tracked === b.id && !b.points && (!b.moving || b.course == null) && zoom >= closeZoom * 0.85;
    if (inset) {
      // In port the GPS antenna can be only metres from the quay. Keep
      // a dot on the report and show the enlarged model above it.
      const room = Math.min(length, Math.max(90, Math.floor((space * 0.5 - 17) / 0.68)));
      return {
        b,
        active,
        x,
        y,
        length: room,
        beam: (beam * room) / length,
        course: 75,
        inset,
        box: [x, y - room * 0.34 - 8, room * 1.13, room * 0.68 + 22],
      };
    }
    if (x >= -length && x <= w + length && y >= -length && y <= h + length) {
      ({ length, beam } = fitToShore({ length, beam }, b.point, scale, clearance));
    }
    // No heading is inferred from a stationary report. Draw a neutral
    // three-quarter view, as in the list, until a course is available.
    const course = !b.points && (!b.moving || b.course == null) ? 67 : b.course;
    const angle = ((b.hullCourse ?? course) * Math.PI) / 180;
    const sin = Math.abs(Math.sin(angle)),
      cos = Math.abs(Math.cos(angle));
    const width = sin * length + cos * beam;
    const height = cos * length + sin * beam;
    const box = [x, y - length * 0.06, width + 6, height + length * 0.16 + 5];
    return { b, active, x, y, course, length, beam, box };
  }

  // Try the flanks first for tall ships so labels do not sit over the wake.
  function nameBox(v, occupied, hulls) {
    const { b, box, active } = v;
    const [x, y, bw, bh] = box;
    const textWidth = [...b.name].reduce((n, c) => n + (c.charCodeAt(0) < 128 ? 8 : 13), 20);
    const width =
      v.count > 1 ? 84 : Math.min(165, textWidth + (v.length >= 82 ? b.label.length * 12 + 15 : 0));
    const horizontal = [
      [x + (bw + width) / 2 + 5, y],
      [x - (bw + width) / 2 - 5, y],
    ];
    const vertical = [
      [x, y + bh / 2 + 16],
      [x, y - bh / 2 - 16],
    ];
    const candidates = (bh > bw && v.length > 58 ? horizontal.concat(vertical) : vertical.concat(horizontal))
      .map(([u, t]) => [u, t, width, 25])
      .filter(([u, t]) => u - width / 2 > 2 && u + width / 2 < w - 2 && t > 12 && t < h - 12);
    return (
      candidates.find(
        (r) =>
          !controls.some((c) => hits(c, r)) &&
          !occupied.some((c) => hits(c, r)) &&
          !hulls.some((c) => hits(c, r)),
      ) ||
      (active && candidates.find((r) => !controls.some((c) => hits(c, r))))
    );
  }
  function display(boats, selected, choose, stamp) {
    if (!w || !h) return;
    if (tracked) {
      const target = boats.find((b) => b.id === tracked);
      if (!target) stopTracking();
      else [cx, cy] = target.point;
    }
    if (dirty || tracked) clampView();
    if (Math.max(Math.abs(cx - originX), Math.abs(cy - originY)) * scale > pad) dirty = true;
    if (dirty) drawBase();
    const dx = (originX - cx) * scale,
      dy = (originY - cy) * scale;
    const slide = dx || dy ? 'translate3d(' + dx + 'px,' + dy + 'px,0)' : 'none';
    if (slide !== previousSlide) {
      previousSlide = slide;
      bg.style.transform = landmarks.style.transform = slide;
    }
    const fleet = boats.map((b) => layout(b, selected)).sort((a, b) => Number(b.active) - Number(a.active));
    const visible = [];
    for (const v of fleet) {
      // Co-located reports share one marker until the visitor zooms in.
      const group =
        !v.b.points &&
        zoom < closeZoom * 0.85 &&
        visible.find((a) => Math.hypot(a.x - v.x, a.y - v.y) < Math.max(35, (a.length + v.length) * 0.35));
      if (group) {
        group.count = (group.count || 1) + 1;
        v.grouped = true;
      } else visible.push(v);
    }
    const hulls = visible.map((v) => v.box);
    m.clearRect(0, 0, w, h);
    m.save();
    const shimmer = !reduced.matches;
    if (shimmer || boats.some((b) => b.points || b.underway || (b.observed && b.observed !== b.point))) {
      m.translate(dx, dy);
      m.clip(motionClip);
      m.translate(-dx, -dy);
    }
    if (shimmer) sunlight(stamp);
    // Route strokes go below the wake. GPS estimates remain on top.
    for (const item of boats) {
      if (item.points) {
        m.save();
        if (zoom > 6) m.globalAlpha = 0.46;
        m.lineJoin = 'round';
        m.beginPath();
        for (const pt of item.points) m.lineTo(...screen(pt));
        m.strokeStyle = '#fff9';
        m.lineWidth = 4;
        m.stroke();
        m.setLineDash([7, 6]);
        m.lineDashOffset = reduced.matches ? 0 : stamp * (item.reverse ? 7 : -7);
        m.strokeStyle = item.color;
        m.lineWidth = 2;
        m.stroke();
        m.restore();
      }
    }
    for (const { b, x, y, length, beam, course } of visible) {
      if (!b.underway || !b.speed) {
        drawWake.clear(b.id);
        continue;
      }
      if (x < -length * 3 || y < -length * 3 || x > w + length * 3 || y > h + length * 3) continue;
      drawWake(m, {
        x,
        y,
        length,
        beam,
        course,
        speed: b.speed,
        kind: b.kind,
        dusk,
        stamp,
        reduced: reduced.matches,
        id: b.id,
        point: b.point,
        scale,
      });
    }
    for (const item of boats) {
      if (item.observed && item.observed !== item.point) {
        const [x, y] = screen(item.observed);
        m.beginPath();
        m.moveTo(x, y);
        m.lineTo(...screen(item.point));
        m.lineWidth = 2;
        m.strokeStyle = dusk ? '#baf2ff' : '#195776';
        m.setLineDash([3, 4]);
        m.stroke();
        m.setLineDash([]);
        m.beginPath();
        m.arc(x, y, 3, 0, Math.PI * 2);
        m.fillStyle = '#fff';
        m.fill();
        m.stroke();
      }
    }
    m.restore();
    const occupied = [];

    for (const { stop, box, caption } of pins) {
      const pin = [box[0] + dx, box[1] + dy, box[2], box[3]];
      const [x, y] = pin;
      const active = stop.index === selectedStop;
      const hidden =
        x < 8 || x > w - 8 || y < 8 || y > h - 8 || (!active && controls.some((c) => hits(c, pin)));
      if (stop.button.hidden !== hidden) stop.button.hidden = hidden;
      if (hidden) continue;
      occupied.push(pin);
      const label = caption && [caption[0] + dx, caption[1] + dy, caption[2], caption[3]];
      const muted =
        !label || (!active && (hulls.some((b) => hits(b, label)) || controls.some((c) => hits(c, label))));
      if (stop.label.hidden !== muted) stop.label.hidden = muted;
      if (!muted) occupied.push(label);
    }
    for (const [id, btn] of markersById)
      if (!boats.some((b) => b.id === id)) {
        btn.remove();
        markersById.delete(id);
        drawWake.clear(id);
      }
    for (const v of fleet) {
      const { b, x, y, course, length, beam, active, inset = false, count = 1 } = v;
      let btn = markersById.get(b.id);
      if (!btn) {
        btn = document.createElement('button');
        btn.className = 'vessel';
        btn.type = 'button';
        const art = document.createElement('canvas');
        art.setAttribute('aria-hidden', 'true');
        btn.append(art, document.createElement('span'));
        btn.onclick = () => {
          if (btn.groupPoint) focus(btn.groupPoint, Math.min(closeZoom, Math.max(zoom * 3, 0.42 / base)));
          else choose(b.id);
        };
        markers.append(btn);
        markersById.set(b.id, btn);
      }
      const outside = !!v.grouped || x < -length || x > w + length || y < -length || y > h + length;
      if (btn.hidden !== outside) btn.hidden = outside;
      if (outside) continue;
      btn.style.transform = 'translate3d(' + (x - 22) + 'px,' + (y - 22) + 'px,0)';
      btn.classList.toggle('active', active);
      const hit =
        'translate(-50%,-50%) rotate(' +
        Math.round(b.hullCourse ?? course) +
        'deg) scale(' +
        Math.max(1, beam / 36) +
        ',' +
        Math.max(1, length / 44) +
        ')';
      if (btn.style.getPropertyValue('--hit') !== hit) btn.style.setProperty('--hit', hit);
      btn.classList.toggle('inset', inset);
      btn.classList.toggle('group', count > 1);
      btn.groupPoint = count > 1 ? b.point : null;
      const title = count > 1 ? '放大查看附近 ' + count + ' 艘客船' : '查看 ' + b.name + '，' + b.label;
      if (btn.title !== title) {
        btn.title = title;
        btn.setAttribute('aria-label', title);
        btn.dataset.kind = b.kind;
      }
      if (btn.getAttribute('aria-pressed') !== String(active))
        btn.setAttribute('aria-pressed', String(active));
      paintModel(btn.firstChild, {
        kind: b.kind,
        course: b.hullCourse ?? course,
        length,
        beam,
        color: b.color,
        dusk,
        selected: active,
        thumbnail: inset,
      });
      const label = btn.lastChild;
      const text = count > 1 ? count + ' 艘 · 放大' : b.name + (length >= 82 ? ' · ' + b.label : '');
      if (label.textContent !== text) label.textContent = text;
      const rect = inset ? [x, y + 22, 165, 25] : nameBox(v, occupied, hulls);
      if (label.hidden !== !rect) label.hidden = !rect;
      if (rect) {
        label.style.transform =
          'translate(-50%,-50%) translate(' + (rect[0] - x) + 'px,' + (rect[1] - y) + 'px)';
        occupied.push(rect);
      }
    }
  }
  return {
    display,
    focus,
    zoomLevel: () => zoom,
    inspect: (point) => focus(point, closeZoom),
    inspecting: () => zoom >= closeZoom * 0.85,
    pixelsPerMetre: () => scale,
    frameGroup,
    setDusk,
    setSpots,
    selectStop,
    track,
    reset,
    visible: (point) => {
      const [x, y] = screen(point);
      return Math.abs(x - fx) < (w - fx) * 0.93 && Math.abs(y - fy) < h * 0.38;
    },
  };
}
