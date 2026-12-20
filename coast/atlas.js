import { project } from './geo.js';
import { places } from './voyages.js';
import { ferryFacts } from './ferry.js';
import { guides } from './guide.js';

const clamp = (x, min, max) => Math.min(max, Math.max(min, x));
const $ = (id) => document.getElementById(id);
const gradient = (g, w, h) => {
  const ink = g.createLinearGradient(0, h, w, 0);
  ink.addColorStop(0, '#468fca');
  ink.addColorStop(0.52, '#66bfdf');
  ink.addColorStop(1, '#99e2e3');
  return ink;
};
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
export function createMap(area, key, tiles) {
  const map = $('chart'),
    bg = $('cartography'),
    ocean = $('motion'),
    markers = $('vessels');
  const g = bg.getContext('2d'),
    m = ocean.getContext('2d');
  const features = paths(tiles);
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
  function drawBase() {
    dirty = false;
    const minX = Math.min(...tiles.map((t) => t.b[0])),
      maxX = Math.max(...tiles.map((t) => t.b[2]));
    const minY = Math.min(...tiles.map((t) => t.b[1])),
      maxY = Math.max(...tiles.map((t) => t.b[3]));
    scale = Math.max(zoom * base, w / (maxX - minX), h / (maxY - minY));
    cx = clamp(cx, minX + fx / scale, maxX - (w - fx) / scale);
    cy = clamp(cy, minY + fy / scale, maxY - (h - fy) / scale);
    const tx = fx - cx * scale,
      ty = fy - cy * scale;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const sea = gradient(g, w, h);
    g.fillStyle = '#f4f2e8';
    g.fillRect(0, 0, w, h);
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
      if (l > w * dpr || right < 0 || t > h * dpr || bottom < 0) continue;
      g.save();
      g.resetTransform();
      g.beginPath();
      g.rect(l, t, right - l, bottom - t);
      g.clip();
      g.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * tx, dpr * ty);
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
      ink('port', '#e1e5e8');
      ink('park', '#cae6c3');
      ink('wood', '#b4dcb9');
      ink('sand', '#fbe7bd');
      g.lineCap = g.lineJoin = 'round';
      stroke('river', '#97d8e6', 1.7);
      if (art.water) {
        const mask = new Path2D();
        mask.addPath(art.water, transform);
        motionClip.addPath(mask);
        g.save();
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        g.fillStyle = sea;
        g.fill(mask);
        g.clip(mask);
        const coast = new Path2D();
        coast.addPath(art.shore, transform);
        for (const [width, col] of [
          [52, '#adfaf529'],
          [26, '#b2fcf647'],
          [10, '#caf8ea8a'],
          [3, '#fffdf4ce'],
        ]) {
          g.lineWidth = width;
          g.strokeStyle = col;
          g.stroke(coast);
        }
        g.restore();
      }
      if (art.pier) {
        ink('pier', '#eeefec');
        stroke('pier', '#f4f3ed', 1.4);
      }
      const size = clamp(scale * 14, 0.74, 2.9);
      stroke('street', '#ffffffc2', size * 0.84);
      stroke('road', '#dbdcd3', 2.85 * size);
      stroke('road', '#ffffff', 2.15 * size);
      stroke('main', '#fffefa', size * 4);
      stroke('main', '#f7c980', size * 2.3);
      g.restore();
    }
    g.save();
    g.clip(motionClip);
    g.lineWidth = 1;
    g.strokeStyle = '#e4fcff25';
    const step = 10 ** Math.floor(Math.log10(200 / scale));
    for (let x = tx % (step * scale); x < w; x += step * scale) {
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x, h);
      g.stroke();
    }
    for (let y = ty % (step * scale); y < h; y += step * scale) {
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(w, y);
      g.stroke();
    }
    const seeded = (i) => (((Math.sin(i * 1237.7) * 871.1) % 1) + 1) % 1;
    for (let i = 1; i < 500; i++) {
      const x = seeded(i) * w,
        y = seeded(i + 812) * h;
      g.strokeStyle = 'rgba(243,255,255,' + (0.08 + seeded(i + 144) * 0.24) + ')';
      g.lineWidth = 1 + seeded(i + 41);
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + seeded(i + 111) * 14 + 3, y - 1);
      g.stroke();
    }
    g.restore();
    const labelBounds = [];
    function text(name, x, y, kind) {
      g.save();
      g.font =
        (kind === 'city' ? '650 16px' : kind === 'bay' ? '500 14px' : '600 13px') +
        ' "PingFang TC", "Microsoft JhengHei",sans-serif';
      const lw = g.measureText(name).width + 10;
      if (
        x < 15 ||
        x > w - 15 ||
        y < 30 ||
        y > h - 20 ||
        labelBounds.some(([px, py, pw]) => Math.abs(py - y) < 22 && Math.abs(px - x) < (pw + lw) / 2)
      ) {
        g.restore();
        return;
      }
      labelBounds.push([x, y, lw]);
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.lineJoin = 'round';
      g.strokeStyle = kind === 'bay' ? '#d3f3ff99' : '#ffffffea';
      g.lineWidth = 3;
      g.strokeText(name, x, y);
      g.fillStyle = kind === 'bay' ? '#286b91' : kind === 'stop' ? '#21614d' : '#455761';
      g.fillText(name, x, y);
      g.restore();
    }
    const dots = (item, kind, index) => {
      const [x, y] = screen(project(area, item.lon, item.lat));
      if (x < 0 || y < 0 || x > w || y > h) return;
      g.save();
      g.beginPath();
      g.arc(x, y, kind === 'port' ? 5 : 9, 0, Math.PI * 2);
      g.fillStyle = kind === 'port' ? '#1c6389' : '#16956e';
      g.strokeStyle = '#fff';
      g.lineWidth = 2;
      g.fill();
      g.stroke();
      if (kind !== 'port') {
        g.font = 'bold 11px system-ui';
        g.fillStyle = 'white';
        g.textAlign = 'center';
        g.fillText(String(index + 1), x, y + 4);
      }
      g.restore();
      text(item.name, x, y + (kind === 'port' ? -16 : 18), kind);
    };
    if (key === 'liuqiu') {
      const { lines } = ferryFacts;
      [lines[0].from, lines[0].to, ...(scale > 0.054 ? [lines[1].from, lines[1].to] : [])].forEach((p) =>
        dots(p, 'port'),
      );
    }
    guides[key].stops.forEach((p, i) => {
      if (scale > 0.055 || key !== 'liuqiu' || i === 2) dots(p, 'stop', i);
    });
    for (const [name, x, y, bay] of places[key]) text(name, ...screen([x, y]), bay ? 'bay' : 'city');
    const length =
      [10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000].filter((v) => v * scale <= 88).at(-1) || 10;
    $('scale').style.width = length * scale + 'px';
    $('scale').textContent = length >= 1000 ? length / 1000 + ' km' : length + ' m';
    $('closer').disabled = zoom >= 6;
    $('wider').disabled = zoom <= 0.85;
  }
  function resize() {
    const box = map.getBoundingClientRect(),
      frame = $('clearArea').getBoundingClientRect();
    w = box.width;
    h = box.height;
    fx = frame.left - box.left + frame.width / 2;
    fy = frame.top - box.top + frame.height / 2;
    base =
      Math.min(
        frame.width / (area.span * (key === 'liuqiu' ? 0.56 : 0.94)),
        frame.height / (area.span * (key === 'liuqiu' ? 0.94 : 0.84)),
      ) / 1000;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    for (const c of [bg, ocean]) {
      c.width = Math.round(w * dpr);
      c.height = Math.round(h * dpr);
    }
    m.setTransform(dpr, 0, 0, dpr, 0, 0);
    dirty = true;
  }
  const observer = new ResizeObserver(resize);
  observer.observe(map);
  observer.observe($('clearArea'));
  resize();
  function focus(point, level = zoom) {
    [cx, cy] = point;
    zoom = clamp(level, 0.85, 6);
    dirty = true;
  }
  function reset() {
    focus([0, 0], 1);
  }
  function frameGroup(points) {
    const xs = points.map((p) => p[0]),
      ys = points.map((p) => p[1]);
    const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const view = $('clearArea').getBoundingClientRect();
    const fit = Math.min(view.width / (right - left + 900), view.height / (bottom - top + 1000)) / base;
    focus([(left + right) / 2, (top + bottom) / 2], Math.min(4.25, fit));
  }
  function magnify(by, x = fx, y = fy) {
    const z = clamp(zoom * by, 0.85, 6),
      diff = 1 - zoom / z;
    focus([cx + (diff * (x - fx)) / scale, cy + (diff * (y - fy)) / scale], z);
  }
  $('closer').onclick = () => magnify(1.45);
  $('wider').onclick = () => magnify(1 / 1.45);
  $('center').onclick = reset;
  map.addEventListener(
    'wheel',
    (e) => {
      if (w < 760 && !e.ctrlKey) return;
      if (Math.abs(e.deltaY) < 1) return;
      if (e.ctrlKey || e.shiftKey) {
        e.preventDefault();
        magnify(Math.exp(-e.deltaY * 0.006), e.offsetX, e.offsetY);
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
  function display(boats, selected, choose, stamp) {
    if (dirty) drawBase();
    m.clearRect(0, 0, w, h);
    m.save();
    m.clip(motionClip);
    for (const item of boats) {
      if (item.points) {
        m.lineJoin = 'round';
        m.beginPath();
        for (const pt of item.points) m.lineTo(...screen(pt));
        m.strokeStyle = '#fff9';
        m.lineWidth = 4;
        m.stroke();
        m.setLineDash([7, 6]);
        m.lineDashOffset = -stamp * 7;
        m.strokeStyle = item.color;
        m.lineWidth = 2;
        m.stroke();
        m.setLineDash([]);
      }
      if (item.observed && item.observed !== item.point) {
        const [x, y] = screen(item.observed);
        m.beginPath();
        m.moveTo(x, y);
        m.lineTo(...screen(item.point));
        m.lineWidth = 2;
        m.strokeStyle = '#195776';
        m.setLineDash([3, 4]);
        m.stroke();
        m.setLineDash([]);
        m.beginPath();
        m.arc(x, y, 3, 0, Math.PI * 2);
        m.fillStyle = '#fff';
        m.fill();
        m.stroke();
      }
      if (item.underway) {
        m.save();
        m.translate(...screen(item.point));
        m.rotate(((item.course || 0) * Math.PI) / 180);
        for (let k = 0; k < 16; k++) {
          const angle = (k / 16 + stamp * 0.6) % 1;
          m.beginPath();
          m.moveTo(-2 - angle * 10, 12 + angle * 31);
          m.quadraticCurveTo(0, 22 + angle * 36, 2 + angle * 10, 12 + angle * 31);
          m.strokeStyle = 'rgba(255,255,255,' + 0.75 * (1 - angle) + ')';
          m.lineWidth = 1.8;
          m.stroke();
        }
        m.restore();
      }
    }
    m.restore();
    for (const [id, btn] of markersById)
      if (!boats.some((b) => b.id === id)) {
        btn.remove();
        markersById.delete(id);
      }
    const claimed = [];
    for (const b of [...boats].sort((a, b) => Number(b.id === selected) - Number(a.id === selected))) {
      const [x, y] = screen(b.point);
      let btn = markersById.get(b.id);
      if (!btn) {
        btn = document.createElement('button');
        btn.className = 'vessel';
        btn.innerHTML =
          '<svg viewBox="0 0 24 42" aria-hidden="true"><path d="M12 1 Q19 6 21 13 L20 36 Q12 42 4 36 L3 13 Q5 6 12 1Z" fill="currentColor" stroke="white" stroke-width="2.2"/><path fill="white" d="M12 8 17 16H7Z M7 19H17V30L12 33 7 30Z"/><path fill="currentColor" d="M8 21H16V24H8Z"/></svg><span></span>';
        btn.onclick = () => choose(b.id);
        markers.append(btn);
        markersById.set(b.id, btn);
      }
      btn.style.transform = `translate3d(${x - 21}px,${y - 21}px,0)`;
      btn.style.color = b.color;
      btn.classList.toggle('active', b.id === selected);
      btn.firstChild.style.transform = 'rotate(' + (b.course || 0) + 'deg)';
      btn.setAttribute('aria-label', '查看 ' + b.name);
      const label = btn.lastChild;
      if (label.textContent !== b.name) label.textContent = b.name;
      const covered = boats.some((other) => {
        if (other.id === b.id) return false;
        const [ox, oy] = screen(other.point);
        return Math.abs(x - ox) < 64 && Math.abs(y + 33 - oy) < 24;
      });
      label.hidden =
        (covered && b.id !== selected) ||
        claimed.some(([px, py]) => Math.abs(x - px) < 126 && Math.abs(y - py) < 57) ||
        y > h - 57;
      if (!label.hidden) claimed.push([x, y]);
    }
  }
  return {
    display,
    focus,
    frameGroup,
    reset,
    visible: (point) => {
      const [x, y] = screen(point);
      return Math.abs(x - fx) < (w - fx) * 0.93 && Math.abs(y - fy) < h * 0.38;
    },
  };
}
