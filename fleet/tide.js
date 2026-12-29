import { BY_ID } from '../fleet.js';
import { W, H, ports, berth, clamp, unlocked } from './atlas.js?v=4';
import { drawIsland } from './islands.js?v=4';
import { drawFlagship } from './sea-ship.js?v=4';
import { modRank } from './industry.js?v=4';

const { PI, sin, cos, round, floor } = Math;
const random = (i) => (((sin(i * 424.9 + 54.72) * 7242.9) % 1) + 1) % 1;
const mix = (a, b, t) => a + (b - a) * t;
const curve = (t) => t * t * (3 - 2 * t);
const lattice = Float32Array.from({ length: 8192 }, (_, i) => random(i));
function noise(x, y) {
  const u = floor(x),
    v = floor(y),
    i = u + v * 97,
    a = curve(x - u),
    b = curve(y - v);
  return mix(
    mix(lattice[i & 8191], lattice[(i + 1) & 8191], a),
    mix(lattice[(i + 97) & 8191], lattice[(i + 98) & 8191], a),
    b,
  );
}
// The same height field defines the deep current, submerged shoals and foamy
// rings. Cache the soundings. Only ripples, glitter, wildlife and ships animate.
const colors = [
  [13, 57, 109],
  [14, 79, 141],
  [14, 104, 158],
  [12, 128, 172],
  [19, 154, 182],
  [31, 178, 189],
  [70, 203, 200],
  [128, 224, 211],
  [193, 245, 218],
];
const charts = new Map();
const glints = Array.from({ length: 1640 }, (_, i) => [
  random(i + 19) * W,
  random(i * 8 - 4) * H,
  random(i * 13.26),
]);
function seabed(stretch) {
  const a = document.createElement('canvas');
  a.width = W / 2;
  a.height = H / 2;
  const c = a.getContext('2d'),
    pixels = c.createImageData(a.width, a.height);
  let n = 0;
  for (let y = 0; y < H; y += 2)
    for (let x = 0; x < W; x += 2) {
      const m =
        noise(x / 142, y / 84) * 0.54 +
        noise(x / 55, y / 39) * 0.26 +
        noise(x / 19, y / 15) * 0.13 +
        noise(x / 8, y / 5) * 0.07;
      let d = 30;
      for (const p of ports) {
        const dx = (x - p.x) / p.w,
          dy = ((y - p.y) * 2.07 * stretch) / p.w;
        d = Math.min(d, dx * dx + dy * dy);
      }
      const r = Math.sqrt(d) + 0.31 * (m - 0.5);
      const channel = noise(x / 520 + 0.4 * m, y / 305 + 0.44 * m);
      const wave = noise(x / 18 + 3 * m, y / 3.8);
      const depth =
        1.95 +
        (channel - 0.5) * 4.7 +
        (m - 0.5) * 3 +
        0.64 * (wave - 0.5) +
        4.95 * clamp((0.99 - r) * 1.72, 0, 1);
      const value = clamp(depth, 0, 7.99),
        i = floor(value),
        f = value - i;
      const band = r > 0.5 && r < 0.755 && Math.abs(sin(39 * r + noise(x / 28, y / 14) * 2.2)) > 0.95;
      const light = band ? 0.08 + wave * 0.24 : 0;
      for (let k = 0; k < 3; k++) pixels.data[n++] = mix(mix(colors[i][k], colors[i + 1][k], f), 252, light);
      pixels.data[n++] = 255;
    }
  c.putImageData(pixels, 0, 0);
  return a;
}

function currents(c, t, ratio) {
  c.imageSmoothingEnabled = false;
  const stretch = ratio > 2 ? 2.35 : ratio > 1.3 ? 1.4 : ratio < 0.8 ? 0.74 : 1;
  if (!charts.has(stretch)) charts.set(stretch, seabed(stretch));
  c.drawImage(charts.get(stretch), 0, 0, W, H);
  for (let i = 0; i < glints.length; i++) {
    const [x, y, r] = glints[i],
      phase = i + t * (1 + r * 1.5),
      br = (1 + sin(phase)) / 2;
    const u = round(x + sin(phase * 0.48) * 9),
      v = round(y + cos(phase * 0.8) * 2);
    c.fillStyle = i % 3 ? '#c6fffb' : '#063a7d';
    c.globalAlpha = (0.14 + 0.28 * r) * br * br;
    const w = 4 + round(r * 14);
    c.fillRect(u, v, w, 2);
    if (i % 3 === 0) c.fillRect(u + w - 1, v - 2, w * 0.68, 2);
    if (i % 11 === 0 && br > 0.72) {
      c.globalAlpha = (br - 0.72) * 3;
      c.fillStyle = i % 5 ? '#eefffa' : '#ffe8a0';
      c.fillRect(u - 1, v - 4, 2, 10);
      c.fillRect(u - 6, v, 12, 2);
      c.fillRect(u - 2, v - 1, 4, 4);
    }
  }
  c.globalAlpha = 1;
}
function gulls(c, t) {
  for (let j = 0; j < 4; j++)
    for (let i = 0; i < 4; i++) {
      const x = (j % 2 === 0 ? 42 * t : -33 * t) + j * 521 - i * 20;
      const y = 151 + j * 213 + sin(x * 0.006) * 52 + cos(i + j * 0.45) * 16;
      c.save();
      c.translate((((x % 1900) + 1900) % 1900) - 80, y);
      const d = sin(t * 5.5 + i * 23 + j) * 4;
      for (let k = 1; k >= 0; k--) {
        c.strokeStyle = k ? '#06355d77' : '#fbfff4';
        c.lineWidth = k ? 3 : 2.5;
        c.beginPath();
        c.moveTo(-10, d + k * 5);
        c.quadraticCurveTo(-5, k * 5 - 5, 0, k * 5 + 1);
        c.quadraticCurveTo(5, k * 5 - 5, 10, d + k * 5);
        c.stroke();
      }
      c.restore();
    }
}
function guideLine(c, from, waypoints, t, focus = false) {
  c.save();
  c.beginPath();
  c.moveTo(from.x, from.y);
  for (const p of waypoints) c.lineTo(p.x, p.y);
  if (focus) {
    c.strokeStyle = '#06426275';
    c.lineWidth = 6;
    c.stroke();
  }
  c.setLineDash(focus ? [10, 13] : [2, 12]);
  c.lineDashOffset = focus ? -t * 41 : 0;
  c.lineCap = 'round';
  c.strokeStyle = focus ? '#ffeb9b' : '#dbfffb75';
  c.lineWidth = focus ? 3.5 : 3;
  c.stroke();
  c.restore();
}
function buoy(c, p, t) {
  c.save();
  c.translate(p.x, p.y);
  for (let k = 0; k < 2; k++) {
    const f = (t * 0.53 + k * 0.5) % 1;
    c.globalAlpha = 1 - f;
    c.lineWidth = 3;
    c.strokeStyle = '#ffe18c';
    c.beginPath();
    c.ellipse(0, 0, 16 + 36 * f, 9 + 18 * f, 0, 0, 2 * PI);
    c.stroke();
  }
  c.restore();
}
function rose(c, x, y) {
  c.save();
  c.translate(x, y);
  c.strokeStyle = '#cefcff55';
  c.lineWidth = 1.4;
  for (const r of [42, 47, 59]) {
    c.beginPath();
    c.arc(0, 0, r, 0, 2 * PI);
    c.stroke();
  }
  for (let i = 0; i < 32; i++) {
    if (i % 4 === 0) {
      for (const side of [-1, 1]) {
        c.beginPath();
        c.moveTo(0, 0);
        c.lineTo(7 * side, -8);
        c.lineTo(0, i % 8 ? -34 : -65);
        c.fillStyle = side === 1 ? '#d4fbff66' : '#d4fbff22';
        c.fill();
      }
    }
    c.beginPath();
    c.moveTo(0, 49);
    c.lineTo(0, i % 2 ? 52 : 57);
    c.stroke();
    c.rotate(PI / 16);
  }
  c.font = '20px Georgia';
  c.textAlign = 'center';
  c.fillStyle = '#e8fffcac';
  c.fillText('N', 0, -74);
  c.restore();
}
export function drawChart(c, g, id, t, speed, path, aspectX = 1, aspectY = 1) {
  c.save();
  currents(c, t, aspectX / aspectY);
  c.save();
  c.translate(108, 527);
  c.scale(aspectX, aspectY);
  rose(c, 0, 0);
  c.restore();
  // Routes between moorings are only sketched in open water. Actual pilotage
  // is calculated separately for the selected destination.
  for (const [a, b] of [
    [0, 1],
    [0, 2],
    [0, 3],
    [0, 4],
    [1, 3],
    [1, 5],
    [2, 5],
    [2, 6],
    [4, 6],
    [3, 4],
  ]) {
    if (unlocked(g, a) && unlocked(g, b)) guideLine(c, berth(a), [berth(b)], t);
  }
  if (path.length) {
    guideLine(c, g.sea, path, t, true);
    buoy(c, path.at(-1), t);
  }
  const paintShip = () => {
    const size = { DD: 103, CL: 116, CV: 139, BB: 143 }[BY_ID[id].type];
    const s = g.sea;
    c.save();
    c.translate(s.x, s.y);
    c.scale(aspectX, aspectY);
    const angle = Math.atan2(sin(s.angle) / aspectY, cos(s.angle) / aspectX);
    drawFlagship(c, id, 0, 0, size, angle, speed, t, g.ships[id].tune, modRank(g, id));
    c.restore();
  };
  let shipDrawn = false;
  for (const i of [5, 2, 1, 0, 6, 3, 4]) {
    const p = ports[i];
    if (!shipDrawn && p.y > g.sea.y) {
      paintShip();
      shipDrawn = true;
    }
    c.save();
    c.globalAlpha = unlocked(g, i) ? 1 : 0.77;
    c.translate(p.x, p.y);
    c.scale(aspectX, aspectY);
    drawIsland(c, i, 0, 0, p.w, t, g.industry.levels);
    c.restore();
  }
  if (!shipDrawn) paintShip();
  gulls(c, t);
  c.restore();
}
