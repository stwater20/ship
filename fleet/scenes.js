import { BY_ID } from '../fleet.js';
import { drawWater } from './waters.js?v=2';
import { shipSprite, smokeOutlet } from './pixel-ships.js?v=4';
import { drawPier } from './pier.js?v=2';

const { sin, cos, PI } = Math;
const still = matchMedia('(prefers-reduced-motion: reduce)');
const vesselScale = { BB: 1, CV: 0.99, CL: 0.88, DD: 0.78 };
const sky = { BB: 1, CV: 0, DD: 2, CL: 4 };
const rand = (i) => (((Math.sin(i * 319.847 + 7) * 891.32) % 1) + 1) % 1;
const create = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
const smear = new Map();
const cards = new Map();

// Reflect about each column's waterline. The bow is closer to the camera than the stern.
function mirror(image) {
  if (smear.has(image)) return smear.get(image);
  const canvas = create(240, 144),
    c = canvas.getContext('2d');
  // Bake the sloping waterline into the reflected sprite once per hull.
  for (let x = 0; x < 240; x++) {
    const line = 78 + Math.round((x - 4) * 0.104);
    c.setTransform(1, 0, 0, -1, 0, 2 * line - 78);
    c.drawImage(image, x, 0, 1, line, x, 0, 1, line);
  }
  c.resetTransform();
  c.globalCompositeOperation = 'source-atop';
  c.fillStyle = '#04163666';
  c.fillRect(0, 0, 240, 144);
  c.globalCompositeOperation = 'destination-in';
  const haze = c.createLinearGradient(119, 12, 112, 71);
  haze.addColorStop(0, '#ffffff');
  haze.addColorStop(1, '#ffffff00');
  c.fillStyle = haze;
  c.fillRect(0, 0, 240, 144);
  smear.set(image, canvas);
  return canvas;
}

export function hull(c, id, tune, cx, y, w, t, flip = false, mods = 0) {
  const image = shipSprite(id, tune, mods);
  const reflection = mirror(image);
  const s = w / 240;
  c.save();
  c.imageSmoothingEnabled = false;
  c.translate(Math.round(cx), Math.round(y));
  c.scale(flip ? -s : s, s);
  c.translate(-120, -90);
  // Slices of the reflection drift independently at increasing distance from the hull.
  for (let d = 0; d < 80; d += 2) {
    const offset = Math.round(sin(d * 1.7 + t * 2) * (0.7 + d * 0.072) + cos(d * 1.1 - t * 1.4));
    c.globalAlpha = 0.54 + 0.15 * sin(d + t * 2);
    c.drawImage(reflection, 0, d, 240, 2, offset, 78 + d, 240, 2);
  }
  c.globalAlpha = 1;
  c.drawImage(image, 0, 0);
  for (let k = 0; k < 50; k++) {
    const x = 8 + 222 * rand(k + 22) + 2 * sin(k + t);
    c.fillStyle = k % 4 ? '#bde5ff' : '#ffe6b3';
    c.globalAlpha = 0.09 + 0.39 * rand(k + 18) * (0.5 + 0.5 * sin(t * 2.1 + k));
    c.fillRect(Math.floor(x), Math.floor(79 + x * 0.1 + rand(k + 4) * 5), Math.ceil(rand(k + 8) * 6), 1);
  }
  c.restore();
}
export function halo(c, x, y, size, core, mid) {
  const air = c.createRadialGradient(x, y, 0, x, y, size);
  air.addColorStop(0, core);
  air.addColorStop(0.47, mid);
  air.addColorStop(1, '#ffa25700');
  c.fillStyle = air;
  c.fillRect(x - size, y - size, 2 * size, 2 * size);
}
function steam(c, x, y, w, t) {
  c.save();
  for (let i = 0; i < 28; i++) {
    const f = (t * 0.21 + i / 28) % 1;
    const radius = w * (0.009 + f * 0.055);
    const u = x - w * (f * 0.17 + sin(2.8 * f + t) * 0.015 * f);
    const v = y - w * (0.124 * f + sin(12 * f + t * 0.99) * 0.01 * f);
    c.globalAlpha = (1 - f) ** 1.65 * 0.27;
    halo(c, u, v, radius, '#212c42', '#4c5269');
    c.globalAlpha *= 0.35;
    halo(c, u - radius * 0.4, v - radius * 0.5, radius, '#ffe7bb', '#ffbf90');
  }
  c.restore();
}
function harbor(c, w, h, t, id, tune, mods) {
  const mobile = matchMedia('(max-width:730px)').matches;
  const ratio = 2061 / 763,
    fullW = Math.max(w, h * ratio),
    fullH = Math.max(h, w / ratio);
  const sx = (w - fullW) * (mobile ? 0.64 : 0.5);
  const sy = 0;
  const cx = (mobile ? 0.46 : 0.616) * w,
    water = h * (mobile ? 0.643 : 0.69);
  const width = Math.min(w * (mobile ? 0.78 : 0.485), h * 1.38) * vesselScale[BY_ID[id].type];
  const scale = width / 240;
  c.clearRect(0, 0, w, h);
  c.save();
  c.globalCompositeOperation = 'lighter';
  // Lights have independent phases and corresponding highlights below the quay.
  const lamps = [
    [0.09, 0.469],
    [0.403, 0.27],
    [0.511, 0.293],
    [0.57, 0.32],
    [0.67, 0.326],
    [0.73, 0.275],
    [0.776, 0.29],
    [0.849, 0.31],
    [0.958, 0.161],
  ];
  for (const [i, [a, b]] of lamps.entries()) {
    const x = sx + a * fullW,
      y = sy + b * fullH;
    const lighthouse = i === lamps.length - 1;
    const flash = lighthouse ? Math.pow(0.5 + 0.5 * cos(t * 1.1), 14) : 0.11 * sin(t * 2 + i);
    c.globalAlpha = 0.32 + 0.55 * flash;
    halo(c, x, y, fullH * (lighthouse ? 0.18 : 0.085), '#fff6c7', '#ff9b412e');
  }
  for (let k = 0; k < 310; k++) {
    const sparkle = k % 3 === 0;
    const col = sparkle ? lamps[(k / 3) % lamps.length][0] + (rand(k + 2) - 0.5) * 0.044 : rand(k + 2);
    const f = rand(k);
    const y0 = col < 0.14 ? 0.79 : col < 0.266 ? 0.357 : 0.46;
    const y = (y0 + f * (1 - y0)) * fullH;
    const x = sx + fullW * (col + 0.004 * sin(k + t * (0.5 + f)));
    c.globalAlpha = (0.28 + 0.5 * f) * (0.5 + 0.5 * sin(k * 1.79 + t * (0.8 + rand(k + 11) * 2))) ** 3;
    c.fillStyle = sparkle || Math.abs(col - 0.17) < 0.025 ? '#ffae59' : '#98e2ff';
    c.fillRect(
      Math.floor(x),
      Math.floor(y),
      Math.ceil((0.0012 + 0.013 * rand(k + 8) * f) * fullW),
      Math.max(0.8, f * 1.8),
    );
  }
  c.restore();
  // Gulls trace separate paths above the water.
  c.save();
  for (let j = 0; j < 5; j++) {
    const x = ((t * 0.025 + 0.13 + j * 0.024) % 1) * w;
    const y = h * (0.147 + (j % 3) * 0.027 + 0.04 * cos(t * 0.63 + j));
    const span = 3 + h * 0.006;
    c.strokeStyle = '#30304cdf';
    c.lineWidth = 1.5;
    c.beginPath();
    c.moveTo(x - span, y - 1.2 - 1.8 * sin(t * 5 + j));
    c.lineTo(x, y + 1);
    c.lineTo(x + span, y - 1.2 - 1.8 * sin(t * 5 + j));
    c.stroke();
  }
  c.restore();
  const y = water + sin(t * 1.57) * scale;
  const stack = smokeOutlet(id);
  if (stack) steam(c, cx + (stack[0] - 120) * scale, y + (stack[1] - 90) * scale, width, t);
  hull(c, id, tune, cx, y, width, t, false, mods);
  c.save();
  c.globalCompositeOperation = 'lighter';
  // Reflected sunset and lit portholes tie the miniature to the quay.
  for (let k = 0; k < 6; k++) {
    const u = cx + scale * (-85 + k * 31);
    const v = y + scale * (-16 + k * 3.2);
    c.globalAlpha = 0.22 + 0.07 * sin(k + 1.2 * t);
    halo(c, u, v, scale * 7, '#ffda62', '#ff9d3833');
  }
  c.globalAlpha = 0.16;
  halo(c, cx - width * 0.31, y - width * 0.16, width * 0.31, '#ffb452', '#ff83404f');
  for (let k = 0; k < 18; k++) {
    const f = (t * 0.074 + rand(k + 42)) % 1;
    const x = w * (rand(k + 77) + sin(k + t * 0.57) * 0.014);
    const y = h * (1.05 - f * 0.71);
    c.globalAlpha = sin(f * PI) ** 2 * 0.66;
    halo(c, x, y, 3 + rand(k) * 4, '#ffcf7a', '#ffb85226');
  }
  c.restore();
}

function tile(canvas) {
  const { ship: id, tune, mods, flip, open, region } = canvas.dataset;
  const c = canvas.getContext('2d');
  const { width: w, height: h } = canvas;
  c.clearRect(0, 0, w, h);
  if (open === undefined) {
    const which = Number(region ?? sky[BY_ID[id].type]);
    const key = [w, h, which].join('-');
    if (!cards.has(key)) {
      const surface = create(w, h);
      drawWater(surface.getContext('2d'), w, h, 2, which);
      cards.set(key, surface);
    }
    c.drawImage(cards.get(key), 0, 0);
    hull(
      c,
      id,
      Number(tune),
      w * 0.5,
      h * 0.724,
      w * 0.89 * vesselScale[BY_ID[id].type],
      1,
      false,
      Number(mods),
    );
  } else {
    hull(c, id, Number(tune), w / 2, 91, 240, 1, flip !== undefined, Number(mods));
  }
}
export function paintShips(root) {
  root.querySelectorAll('canvas[data-ship]').forEach(tile);
}

let stop;
export function paintScene(root) {
  stop?.();
  stop = undefined;
  paintShips(root);
  const surface = root.querySelector('.scenery');
  if (!surface) return;
  const pier = root.querySelector('.pier');
  const ctx = surface.getContext('2d');
  const dim = pier ? 1 : 2;
  let last = -Infinity,
    frame = 0,
    visible = true;
  function update(now) {
    if (!visible || document.hidden || !surface.isConnected) return;
    if (now - last >= 1000 / 20) {
      last = now;
      const t = still.matches ? 1.15 : now / 1000;
      const { width, height, dataset } = surface;
      if (pier) {
        harbor(ctx, width, height, t, dataset.id, Number(dataset.tune), Number(dataset.mods));
        const pc = pier.getContext('2d');
        pc.clearRect(0, 0, pier.width, pier.height);
        pc.save();
        drawPier(pc, t);
        pc.restore();
      } else drawWater(ctx, width, height, t, Number(dataset.region));
    }
    if (!still.matches) frame = requestAnimationFrame(update);
  }
  function restart() {
    cancelAnimationFrame(frame);
    const factor = Math.max(dim, surface.clientWidth / (pier ? 1650 : 600));
    const w = Math.max(1, Math.round(surface.clientWidth / factor)),
      h = Math.max(1, Math.round(surface.clientHeight / factor));
    if (surface.width !== w || surface.height !== h) {
      surface.width = w;
      surface.height = h;
    }
    last = -Infinity;
    update(performance.now());
  }
  const resize = new ResizeObserver(restart);
  resize.observe(surface);
  const observer = new IntersectionObserver((entries) => {
    visible = entries[0].isIntersecting;
    restart();
  });
  observer.observe(surface);
  document.addEventListener('visibilitychange', restart);
  still.addEventListener('change', restart);
  surface.addEventListener('preview', restart);
  stop = () => {
    cancelAnimationFrame(frame);
    resize.disconnect();
    observer.disconnect();
    still.removeEventListener('change', restart);
    document.removeEventListener('visibilitychange', restart);
    surface.removeEventListener('preview', restart);
  };
  restart();
}
