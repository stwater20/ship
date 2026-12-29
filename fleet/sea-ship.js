import { BY_ID } from '../fleet.js';

// Plan view in miniature ship units. Bow is +X, starboard +Y. A short model
// exaggerates the beam, gun spacing and bridge height for use on the chart.
// [bridge station, pagoda tiers, funnels, main battery, torpedo racks]
const layouts = {
  mutsuki: [33, 2, [13, -13], [-71, -45, 60], [-31, 1]],
  fubuki: [34, 3, [14, -14], [-71, -52, 61], [-35, -2, 24]],
  kagero: [38, 3, [15, -12], [-69, -50, 63], [-31, 1]],
  yukikaze: [38, 3, [15, -12], [-69, 63], [-31, 1]],
  akizuki: [26, 3, [-4], [-69, -46, 49, 69], [-26]],
  shimakaze: [37, 3, [17, -3], [-73, -57, 64], [-42, -25, 6]],
  kuma: [33, 3, [13, -3, -19], [-72, -54, -36, 52, 69]],
  sendai: [35, 3, [18, 3, -12, -27], [-74, -57, -40, 53, 70]],
  myoko: [9, 4, [-12, -31], [-71, -51, 28, 47, 68]],
  takao: [12, 5, [-12, -32], [-70, -51, 31, 48, 68]],
  mogami: [6, 4, [-22], [-71, -49, 26, 45, 66]],
  tone: [-4, 4, [-29], [16, 32, 50, 68]],
  kongo: [21, 6, [-1, -22], [-68, -44, 44, 67]],
  haruna: [23, 6, [1, -22], [-69, -43, 46, 69]],
  fuso: [21, 8, [-13], [-73, -53, -33, 2, 43, 64]],
  nagato: [15, 6, [-12], [-68, -43, 42, 66]],
  musashi: [8, 6, [-17], [-61, 38, 64]],
  yamato: [8, 6, [-17], [-61, 38, 64]],
};
// Carrier island station, side, flight deck half width, parked aircraft.
const carriers = {
  hosho: [0, 0, 16, 3],
  akagi: [7, -1, 21, 5],
  kaga: [33, 1, 21, 5],
  soryu: [27, 1, 18, 4],
  hiryu: [18, -1, 19, 5],
  shokaku: [38, 1, 21, 6],
};

const { abs, sin, cos, round, PI } = Math;
const aspect = 0.6;
const ink = 1,
  deep = 2,
  iron = 3,
  steel = 4,
  silver = 5,
  white = 6,
  red = 7,
  gold = 8,
  blue = 9;
const palette = [
  0, 0x0a1e36, 0x21314b, 0x385674, 0x7195aa, 0xbbd1d1, 0xfff5d8, 0xc75039, 0xffbf4f, 0x56defa, 0x95583a,
  0xbb7846, 0xd49a5e, 0xe6b676, 0xfbd49a, 0x2d7067, 0x8ec4af,
];
const length = 192,
  beam = 64;

// Assemble thin horizontal slices once per ship. Rendering lower slices
// first keeps the near guns, masts and flight deck correctly occluded
// through an entire turn, including when seen head-on.
function makeShip(id, tune, mods) {
  const { type, index } = BY_ID[id];
  const cv = type === 'CV',
    dd = type === 'DD',
    bb = type === 'BB';
  const broad = bb && index > 3;
  const half = cv ? 18 : broad ? 23 : bb ? 20 : dd ? 12 : 15;
  const deck = cv ? 18 : bb ? 14 : dd ? 9 : 11;
  const slices = [],
    smoke = [];
  function block(x, y, z, w, d, h, side, top = side) {
    const l = round(x - w / 2),
      b = round(y - d / 2);
    for (let j = z; j < z + h; j++) {
      const s = (slices[j] ??= { pixels: new Uint8Array(length * beam), radius: 0 });
      s.radius = Math.max(s.radius, abs(l), abs(l + w), abs(b), abs(b + d));
      for (let k = b; k < b + d; k++) {
        const offset = (k + beam / 2) * length + length / 2 + l;
        s.pixels.fill(j === z + h - 1 ? top : side, offset, offset + w);
      }
    }
  }
  const sides = [-1, 1];
  for (let x = -95; x < 96; x++) {
    const r = Math.max(1, round(half * Math.min(1, 0.33 + (x + 95) / 50, (96 - x) / 51)));
    block(x, 0, 0, 1, r * 2, 3, ink, red);
    block(x, 0, 3, 1, r * 2, deck - 3, x % 17 === 0 || x > 72 ? iron : deep, silver);
    if (r > 2) {
      const plank = 11 + (index % 3) + (x % 11 === 0 ? -1 : 0);
      block(x, 0, deck, 1, r * 2 - 4, 1, dd ? steel : plank);
    }
    if (x % 7 === 0)
      for (const side of sides) block(x, side * (r - 1), deck - 4, 2, 2, 2, x % 3 ? steel : gold);
  }
  function bridge(x, y, z, tiers) {
    let w = bb ? 16 : cv ? 10 : 13;
    for (let i = 0; i < tiers; i++) {
      const d = w + (i % 2 ? 2 : -2);
      block(x, y, z, w - 2, d - 2, 4, i % 2 ? iron : deep);
      block(x, y, z + 3, w, d, 2, steel, i % 2 ? white : silver);
      if (i === tiers - 1 || i === 1) {
        block(x, y, z + 1, w, d, 2, tune >= 2 ? gold : blue);
        block(x, y, z + 1, w + 1, 2, 2, deep);
      }
      z += 5;
      if (w > 10) w--;
    }
    block(x, y, z, 3, 3, 14, ink, white);
    block(x, y, z + 4, 2, 18, 2, iron, silver);
    if (mods > 0) {
      block(x, y, z + 8, 4, 10 + mods, 5, deep, gold);
      block(x, y, z + 9, 5, 8 + mods, 2, blue);
    }
    block(x, y, z + 14, 3, 3, 3, gold, white);
  }
  if (cv) {
    const [bridgeX, side, r, count] = carriers[id];
    block(0, 0, deck, 182, r * 2, 3, iron, white);
    for (let j = -r + 2; j < r - 1; j += 2)
      block(0, j, deck + 3, 176, 2, 1, 11 + ((j * 7 + 162 + index) % 4));
    for (const x of [-51, 13, 65]) block(x, 0, deck + 3, 14, 17, 1, steel);
    for (let x = -73; x < 83; x += 12) block(x, 0, deck + 3, 8, 2, 1, white);
    for (const s of sides) {
      block(0, s * (r - 4), deck + 3, 170, 2, 1, white);
      for (let x = -87; x < -72; x += 5) block(x, s * 8, deck + 3, 2, 16, 1, ink);
    }
    for (let i = 0; i < count; i++) {
      const x = 72 - Math.floor(i / 2) * 17,
        y = i % 2 ? -8 : 8;
      block(x, y, deck + 4, 11, 4, 2, deep, 15);
      block(x + 1, y, deck + 4, 4, 14, 2, iron, 16);
      block(x - 5, y, deck + 4, 2, 7, 2, 15);
      block(x + 5, y, deck + 5, 2, 3, 1, gold);
    }
    if (side) bridge(bridgeX, side * (r - 2), deck + 4, 3);
    else if (mods) bridge(25, r - 2, deck + 4, 1);
    for (let i = 0; i < (side ? 2 : 3); i++) block(-22 + 12 * i, r + 1, deck - 4, 8, 8, 5, deep, steel);
  } else {
    const [station, levels, funnels, guns, racks] = layouts[id];
    const base = deck + 1;
    block(station - 4, 0, base, 29, half + 1, 4, iron, steel);
    bridge(station, 0, base + 4, levels);
    if (bb || id === 'tone') {
      const pole = id === 'fuso' ? -24 : -33;
      block(pole, 0, base, 4, 4, 29, deep, silver);
      block(pole, 0, base + 20, 3, 13, 2, steel, white);
      block(pole, 0, base + 28, 3, 4, 2, gold);
      const rise = base + 5 * levels + 11;
      for (let x = pole; x < station; x++) {
        const u = (x - pole) / (station - pole);
        const h = round(28 + (rise - base - 28) * u - 19 * u * (1 - u));
        block(x, 0, base + h, 2, 2, 2, iron);
      }
    }
    if (id === 'tone' || broad) {
      const aft = id === 'tone' ? -51 : -80;
      // A stowed floatplane with folded wings on the aft catapult.
      block(aft, 0, base, 20, 4, 3, iron, silver);
      block(aft, 0, base + 3, 16, 4, 4, 15, 16);
      block(aft + 2, 0, base + 3, 5, 15, 3, 15, 16);
      block(aft - 6, 0, base + 3, 4, 6, 5, 15, gold);
    }
    for (const x of funnels) {
      const w = funnels.length === 1 ? 15 : dd ? 9 : 11;
      const z = base + (bb ? 23 : 17);
      block(x, 0, base, w, w, z - base - 9, iron);
      block(x - 2, 0, z - 9, w, w, 4, tune >= 3 ? gold : silver);
      block(x - 3, 0, z - 5, w + 1, w + 1, 5, deep, steel);
      block(x - 3, 0, z, w - 3, w - 3, 1, ink);
      smoke.push([x - 3, z]);
    }
    for (const x of guns) {
      const dir = Math.sign(x);
      const w = broad ? 18 : bb ? 15 : dd ? 9 : 12;
      const z = base + (abs(x) < 55 && abs(x) > 31 ? 5 : 0);
      block(x, 0, base, w - 1, w - 2, z - base + 5, deep, iron);
      block(x, 0, z + 4, w, w + 2, 6, iron, silver);
      block(x - dir * 2, 0, z + 10, w - 6, w - 1, 1, tune ? white : steel);
      for (const y of broad ? [-6, 0, 6] : dd && !index ? [0] : [-3, 3]) {
        const l = w + (tune >= 4 ? 5 : 2);
        const p = x + dir * (w - 2);
        block(p, y, z + 6, l, 3, 4, deep, silver);
        block(p + dir * (l / 2 - 1), y, z + 6, 3, 3, 4, ink, tune >= 4 ? gold : white);
      }
    }
    for (const x of racks || []) {
      block(x, 0, base, 11, 10, 4, deep, silver);
      for (let y = -4; y <= 4; y += 4) block(x, y, base + 4, 13, 2, 3, ink, steel);
    }
  }
  // Additional gun tubs and brass rail caps mark upgrades at chart scale.
  for (const side of sides) {
    const r = (cv ? carriers[id][2] : half) - 2;
    for (let i = 0; i < (bb ? 3 : 1) + Math.ceil((tune + mods) / 4); i++) {
      const x = -33 + i * 12;
      block(x, side * r, deck, 7, 6, 4, deep, i >= 3 || mods ? gold : silver);
      block(x, side * r, deck + 4, 3, 4, 3, iron, white);
    }
    if (mods) block(0, side * (r + 1), deck - 2, 35 + 5 * mods, 2, 2, gold);
    if (!cv) block(88, side * 2, deck + 1, 6, 2, 2, steel, gold);
  }
  return { slices, smoke, half };
}

const size = 208,
  center = 104;
function sprite(model, a, b) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d'),
    image = ctx.createImageData(size, size);
  const screen = new Uint8Array(size * size);
  // Inverse sample each slice, so diagonal deck planks never leave holes.
  model.slices.forEach(({ pixels, radius }, z) => {
    const r = Math.ceil(Math.hypot(radius, beam / 2));
    const h = Math.ceil(r * aspect);
    for (let y = -h; y <= h; y++) {
      let k = (center + y - z) * size + center - r;
      const u = (b * y) / aspect,
        v = (a * y) / aspect;
      for (let x = -r; x <= r; x++, k++) {
        const j = Math.floor(v - b * x) + beam / 2;
        if (j < 0 || j >= beam) continue;
        const i = Math.floor(u + a * x) + length / 2;
        if (i < 0 || i >= length) continue;
        const color = pixels[j * length + i];
        if (color) screen[k] = color;
      }
    }
  });
  for (let k = 0; k < screen.length; k++) {
    if (!screen[k] && !(screen[k - 1] || screen[k + 1] || screen[k - size] || screen[k + size])) continue;
    const color = palette[screen[k] || ink];
    image.data[4 * k] = color >> 16;
    image.data[4 * k + 1] = (color >> 8) & 255;
    image.data[4 * k + 2] = color & 255;
    image.data[4 * k + 3] = 255;
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

// Keep only the current flagship and a bounded set of headings.
let active;
export function drawFlagship(ctx, id, x, y, width, angle, speed, time, tune = 0, mods = 0) {
  if (!Object.hasOwn(BY_ID, id) || width <= 0) return;
  if (!active || active.id !== id || active.tune !== tune || active.mods !== mods)
    active = { ...makeShip(id, tune, mods), id, tune, mods, frames: new Map() };
  const step = PI / 56;
  const turn = round(Math.atan2(sin(angle), aspect * cos(angle)) / step);
  const a = cos(turn * step),
    b = sin(turn * step);
  const { frames, half, smoke } = active;
  if (!frames.has(turn)) {
    if (frames.size >= 24) frames.delete(frames.keys().next().value);
    frames.set(turn, sprite(active, a, b));
  }
  const s = width / length,
    v = Math.min(1, Math.max(0, speed / 32));
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.imageSmoothingEnabled = false;
  ctx.save();
  ctx.scale(1, aspect);
  ctx.rotate(turn * step);
  ctx.fillStyle = '#0533527a';
  ctx.beginPath();
  ctx.ellipse(0, 0, 97, half * 1.37, 0, 0, PI * 2);
  ctx.fill();
  for (const side of [-1, 1]) {
    // Stern wash, feathering outboard as the propellers accelerate.
    if (v > 0)
      for (let i = 0; i < 84; i++) {
        const t = (time * (0.5 + v * 0.4) + i * 0.382) % 1;
        const d = side * (half * 0.29 + t * 33 * v + sin(i * 51) * (4 + 12 * t));
        ctx.globalAlpha = (1 - t) * v * 0.8;
        ctx.fillStyle = i % 3 ? '#c3fdff' : '#74e7ec';
        ctx.fillRect(round(-89 - t * (41 + 110 * v)), round(d), 6 + (i % 9), 3 + (i % 4));
      }
    // Paired bow waves, transitioning to a gentle ripple at anchor.
    for (let i = 0; i < 100; i++) {
      const f = (i / 100 + time * (0.04 + v * 0.66)) % 1;
      const d = (186 + 99 * v) * f;
      const offset = Math.min(half, (d * half) / 48) + 3 + sin(d * 0.22 - time * 4) * 2;
      const falloff = 1 - f;
      ctx.globalAlpha = falloff * (0.24 + v * 0.52);
      ctx.fillStyle = i % 3 ? '#bdffff' : '#fff9de';
      ctx.fillRect(round(96 - d), round(side * (offset + v * d * 0.21)), 5, 3 + (i % 5));
      if (d < 185) {
        ctx.globalAlpha = 0.25 + v * 0.52;
        ctx.fillRect(round(96 - d), round(side * (offset + sin(i * 14) * 3)), 3 + (i % 6), 3);
      }
    }
  }
  ctx.restore();
  const bob = sin(time * 2.4) * 1.1;
  ctx.drawImage(frames.get(turn), -center, -center + bob);
  for (const [station, z] of smoke)
    for (let i = 0; i < 12; i++) {
      const f = (time * 0.72 + i / 12) % 1,
        r = 2 + round(f * 8);
      const p = station - 58 * f * v;
      ctx.globalAlpha = (1 - f) ** 1.6 * 0.52;
      ctx.fillStyle = i % 3 ? '#223957' : '#91adbf';
      ctx.fillRect(
        round(a * p + f * 9 + sin(i) * 2) - r,
        round(b * p * aspect - z - f * 28) - r,
        2 * r,
        2 * r,
      );
    }
  ctx.restore();
}
