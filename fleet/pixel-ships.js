// Miniatures at native resolution. Length is normalized to fit the same berth.
// Stations run aft to forward. Height, stacks and batteries are exaggerated for readability.
import { BY_ID } from '../fleet.js';

const ships = {
  // bridge station, tower levels, stack stations, turret stations with raised mounts marked negative
  mutsuki: [161, 2, [130, 97], [34, 66, 115, 190]],
  fubuki: [161, 3, [135, 104], [35, -55, 191]],
  kagero: [165, 3, [134, 103], [34, -54, 190]],
  yukikaze: [165, 3, [134, 103], [34, 190]],
  akizuki: [148, 3, [115], [35, -55, -172, 193]],
  shimakaze: [166, 3, [140, 116], [33, -51, 193]],
  kuma: [162, 3, [135, 116, 97], [30, -46, 67, -179, 194]],
  sendai: [164, 3, [139, 121, 103, 85], [30, -46, 66, -179, 194]],
  myoko: [131, 4, [106, 85], [34, -52, 150, -168, 189]],
  takao: [131, 5, [104, 82], [33, -53, 151, -169, 189]],
  mogami: [128, 4, [96], [34, -52, -150, 169, 189]],
  tone: [113, 4, [87], [136, 154, -172, 191]],
  kongo: [144, 6, [119, 96], [39, -64, -168, 191]],
  haruna: [145, 6, [119, 97], [38, -62, -168, 191]],
  fuso: [145, 8, [102], [33, -56, 80, 121, -168, 192]],
  nagato: [139, 6, [109], [35, -60, -166, 191]],
  musashi: [131, 6, [106], [46, -161, 190]],
  yamato: [131, 6, [106], [46, -161, 190]],
};
const carriers = {
  // station, island on near or far side, runway half width, exhaust outlets, parked aircraft
  hosho: [0, 0, 10, [103, 115, 127], 3],
  akagi: [127, -1, 14, [94], 5],
  kaga: [161, 1, 14, [85], 5],
  soryu: [157, 1, 12, [90, 112], 4],
  hiryu: [143, -1, 13, [90, 112], 5],
  shokaku: [166, 1, 14, [88, 111], 6],
};
const round = Math.round;
const water = (x) => round(78 + (x - 4) * 0.104);
const center = (id) => ({ DD: 16, CL: 19, BB: 23, CV: 21 })[BY_ID[id].type];
const deck = (id, x) => water(x) - center(id) - round(Math.max(x - 190, 0) ** 2 / 280);
function funnel(id, x) {
  const rake = BY_ID[id].type === 'CL' ? 7 : id === 'fuso' ? 2 : 4;
  const height = center(id) + (BY_ID[id].type === 'DD' ? 6 : 8);
  return [x - rake, deck(id, x) - height];
}
export function smokeOutlet(id) {
  return ships[id] ? funnel(id, ships[id][2][0]) : null;
}

const cache = new Map();
export function shipSprite(id, tune = 0, upgrades = 0) {
  const mods = Math.min(12, Math.max(0, Math.floor(upgrades) || 0));
  const rank = Math.min(5, Math.max(0, Math.floor(tune) || 0));
  const key = id + ':' + rank + ':' + mods;
  if (cache.has(key)) return cache.get(key);
  const { type, index } = BY_ID[id];
  const battleship = type === 'BB',
    destroyer = type === 'DD',
    carrier = type === 'CV';
  const light = type === 'CL' && index < 2;
  const heavy = battleship && index >= 4;
  const beam = destroyer ? 6 : battleship ? 10 : 8;
  const canvas = document.createElement('canvas');
  canvas.width = 240;
  canvas.height = 112;
  const ctx = canvas.getContext('2d');
  // All edges are rasterized with integer runs, including thin rigging and bevels.
  let color;
  function rect(c, x, y, w = 1, h = 1) {
    if (color !== c) ctx.fillStyle = color = c;
    ctx.fillRect(round(x), round(y), round(w), round(h));
  }
  function line(c, x, y, u, v) {
    const n = Math.max(1, round(Math.max(Math.abs(x - u), Math.abs(y - v))));
    for (let i = 0; i <= n; i++) rect(c, x + ((u - x) * i) / n, y + ((v - y) * i) / n);
  }
  function poly(c, ...points) {
    const ys = points.map((p) => p[1]);
    for (let y = Math.ceil(Math.min(...ys)); y < Math.max(...ys); y++) {
      const xs = [];
      let [u, v] = points.at(-1);
      for (const [x, z] of points) {
        if (z <= y !== v <= y) xs.push(round(x + ((y - z) * (u - x)) / (v - z)));
        u = x;
        v = z;
      }
      xs.sort((a, b) => a - b);
      for (let i = 0; i < xs.length; i += 2) rect(c, xs[i], y, xs[i + 1] - xs[i] + 1);
    }
  }
  const ink = '#101d34',
    abyss = '#1a2c43',
    depth = '#233b52',
    gunmetal = '#365269';
  const steel = ['#527184', '#567789', '#5b7884', '#617482', '#4a687c', '#496578'][index];
  const edge = '#869bac',
    silver = '#b1babb',
    ivory = '#ffe0a4',
    sun = '#fff2c4';
  const sky = '#86d8e0',
    brass = '#f3b55c',
    glow = '#ffdb75',
    rust = '#b35342';
  const wood = ['#cf9357', '#de9f5d', '#bd8454', '#c88753', '#ab7553', '#da9958'][index];
  const tread = '#8c563f',
    shade = '#593d3e',
    wire = '#24344fbe';
  const top = (x) => deck(id, x);
  const width = (x) => round(beam * Math.min(1, 0.22 + (x - 4) * 0.023, (236 - x) / 63));
  const near = (x) => top(x) + width(x);
  // Riveted belt, cutwater, upper deck and wooden planks. The waterline is
  // independent of the deck taper so the water shader can reflect a single line.
  function hull() {
    for (let x = 4; x <= 236; x++) {
      const z = water(x),
        n = near(x),
        f = top(x) - width(x);
      const bottom = Math.min(z, n + 1 + 2 * (x - 4), n + 1 + 3 * (236 - x));
      const panel = x < 26 ? steel : x < 65 ? gunmetal : x < 164 ? depth : x < 211 ? gunmetal : steel;
      rect(ink, x, f, 1, bottom - f + 1);
      if (bottom - n > 2) {
        rect(panel, x, n, 1, bottom - n - 2);
        rect(abyss, x, bottom - 5, 1, 3);
        if (x > 209 && x < 231) {
          const distance = x - 209;
          rect(gunmetal, x, n, 1, Math.max(1, Math.min(bottom - n - 4, round(distance * 0.64))));
          if (distance > 10) rect(depth, x, n, 1, round((distance - 10) * 0.77));
        }
        rect(x < 65 || x > 175 ? rust : '#783841', x, bottom - 2, 1, 2);
        if (x % 13 === 3) rect(depth, x, n + 1, 1, bottom - n - 4);
        if (x % 13 === 4) rect(steel, x, n + 1, 1, 3);
        if (x > 18 && x < 222 && x % 6 === 2) {
          rect(ink, x, n + 3, 2, 2);
          rect((x + index) % 5 < 2 ? glow : edge, x, n + 3);
          if ((x + index) % 5 < 2) rect(brass, x + 1, n + 3);
        }
      }
      rect(x < 41 || x > 205 ? edge : gunmetal, x, n, 1, 2);
      rect(ivory, x, f, 1, 2);
      rect((x + index) % 23 < 3 ? '#d9a268' : wood, x, f + 2, 1, n - f - 2);
      for (let y = f + 2; y < n - 1; y++) {
        const k = (y - z) * 31 + x;
        if (k % 19 === 0 || k % 23 === 1) rect(k % 2 ? tread : ivory, x, y);
      }
      rect(x % 7 === 0 ? sun : silver, x, n);
      if (x % 5 === 0 && x < 230) rect(edge, x, n - 2, 1, 2);
    }
    for (const x of [25, 29, 183, 218, 222]) {
      rect(ink, x, near(x) - 2, 2, 2);
      rect(sun, x, near(x) - 3, 2);
    }
    for (const x of [105, 118, 159]) line(gunmetal, x, near(x) + 2, x + 6, water(x) - 5);
    for (const x of [32, 88, 152, 199]) {
      line(abyss, x, near(x) + 6, x + 7, near(x) + 7);
      rect(edge, x + 1, near(x) + 6, 4);
    }
    line(depth, 225, near(225) + 3, 233, near(233) + 1);
    rect(ink, 224, near(225) + 3, 3, 3);
    rect(ivory, 224, near(225) + 2, 2);
    rect(brass, 232, near(233) + 2, 3, 3);
    rect(sun, 232, near(233) + 2, 2);
    line(ink, 9, top(9) - 1, 8, top(9) - 10);
    line(wire, 8, top(9) - 10, 17, top(17));
  }

  // Chamfered fittings with a warm back-left rim and blue shadow planes.
  function block(x, y, w, h, d = 3, windows = false) {
    const l = x - Math.floor(w / 2),
      r = l + w,
      t = y - h;
    poly(ink, [l - 1, t], [r - 3, t - d - 1], [r + 1, t - d + 1], [r + 1, y - 1], [r - 2, y + 1], [l - 1, y]);
    poly(gunmetal, [l, t], [r - 2, t + 1], [r - 2, y], [l, y - 1]);
    rect(steel, l, t, Math.max(w - 5, 2), h - 1);
    rect(edge, l, t, 2, h - 1);
    rect(abyss, r - 3, t + 1, 3, h - 1);
    poly(silver, [l, t], [l + 3, t - d], [r, t - d + 1], [r - 3, t + 1]);
    line(ivory, l, t, l + 3, t - d);
    line(edge, l + 2, t + 1, r - 4, t + 2);
    if (h > 8) {
      rect(depth, r - 7, t + 5, 4, h - 6);
      rect(edge, r - 7, t + 5, 1, h - 6);
      for (let i = t + 6; i < y - 1; i += 3) rect(ink, l + 3, i, 2, 2);
    }
    if (windows) {
      rect(ink, l + 1, t + 1, w - 2, 2);
      for (let a = l + 2; a < r - 2; a += 3) rect((a + y) % 3 === 0 ? glow : sky, a, t + 1, 2);
    }
  }
  function mast(x, y, h, radar) {
    const t = y - h;
    line(ink, x - 7, y, x, t + 7);
    line(ink, x + 5, y, x, t + 7);
    line(silver, x - 8, y, x - 1, t + 8);
    rect(ink, x - 1, t, 2, h);
    rect(edge, x - 1, t, 1, h - 8);
    for (const [a, w] of [
      [5, 6],
      [12, 10],
      [16, 7],
    ]) {
      rect(ink, x - w, t + a, w * 2);
      rect(ivory, x - w, t + a - 1, w);
      line(ink, x - w, t + a, x, t + a + 4);
    }
    if (radar) {
      rect(abyss, x - 5, t - 2, 11, 5);
      for (let i = -4; i <= 4; i += 2) rect(edge, x + i, t - 2, 1, 4);
      rect(ivory, x - 5, t - 3, 10);
    }
    rect(brass, x - 1, t - 1, 2, 2);
  }
  function stack(x, w) {
    const [a, b] = funnel(id, x),
      z = top(x) + 1,
      l = a - Math.floor(w / 2),
      lean = x - a;
    for (let i = -1; i <= w; i++) {
      const c =
        i < 0 || i === w
          ? ink
          : i < 2
            ? ivory
            : i < 4
              ? silver
              : i < w * 0.55
                ? steel
                : i < w * 0.8
                  ? gunmetal
                  : depth;
      line(c, l + i, b, l + i + lean, z);
    }
    rect(ink, l - 1, b - 1, w + 2, 6);
    rect(depth, l, b, w, 3);
    rect(gunmetal, l, b, 3, 3);
    rect(ink, l + 2, b, w - 4, 2);
    rect(silver, l, b - 2, w);
    rect(sun, l, b - 2, 4);
    for (const off of [5, 11, 16]) {
      const left = l + round((off * lean) / (z - b));
      rect(abyss, left - 1, b + off, w + 2);
      rect(off === 5 && rank >= 2 ? brass : edge, left, b + off, w - 3);
    }
    if (id === 'yukikaze' || id === 'kuma') rect(ivory, l + 1, b + 7, w - 1, 2);
    if (id === 'fubuki' || id === 'haruna') {
      rect(ink, l + 1, b + 5, w);
      rect(id === 'fubuki' ? ivory : silver, l + 1, b + 6, w, 2);
    }
    line(ink, l - 3, b + 6, l + lean - 3, z);
    line(brass, l - 4, b + 6, l + lean - 4, z);
  }
  function bridge(x, levels, y = top(x)) {
    const scale = battleship ? 1 : carrier ? 0.65 : 0.8;
    const main = round((id === 'takao' ? 31 : 26) * scale);
    block(x, y + 3, main + 2, 9, 4);
    for (let j = 0; j < levels; j++) {
      const w = round((main - (battleship ? j * 1.5 : j)) * (j % 2 ? 0.78 : 1));
      const a = x + Math.floor(j / 3),
        b = y - 4 - j * 5;
      block(a, b, w, 6, 3);
      const l = a - Math.floor(w / 2) - 2;
      rect(ink, l, b - 1, w + 4, 2);
      rect(j === levels - 1 && rank >= 1 ? brass : edge, l, b - 2, w + 2);
      rect(sun, l, b - 2, 5);
      if (j === levels - 1 || j % 3 === 1) {
        rect(ink, l + 2, b - 5, w, 3);
        for (let p = l + 3; p < l + w; p += 3) rect((p + j) % 4 < 2 ? glow : sky, p, b - 4, 2);
      } else {
        rect(steel, l + 2, b - 5, w - 4, 3);
        rect(ivory, l + 2, b - 5, 2, 3);
        for (let p = l + 5; p < l + w - 3; p += 4) rect(abyss, p, b - 4, 2, 2);
      }
      if (j % 2 === 1 || j === levels - 1) {
        rect(silver, l + 1, b - 5, 2, 3);
        rect(glow, l + 1, b - 6, 2);
        rect(ink, l + w, b - 6, 2, 5);
        rect(sky, l + w, b - 6, 2);
      }
    }
    const b = y - 5 * levels - 6;
    block(x + 1, b, 9, 5, 2);
    if (!destroyer) {
      rect(ink, x - 9, b - 5, 21, 3);
      rect(silver, x - 8, b - 5, 17);
      rect(ivory, x - 9, b - 6, 6);
      rect(gunmetal, x + 6, b - 5, 4, 2);
      rect(brass, x + 8, b - 5);
    }
  }
  function turret(x, raised, dir, size, tubes) {
    const y = top(x) + 2;
    const step = raised ? round(size * 0.36) : 0;
    line(shade, x - Math.floor(size * 0.4), y, x + Math.floor(size * 0.7), y + 2);
    line(tread, x - Math.floor(size * 0.4), y + 1, x + Math.floor(size * 0.6), y + 3);
    if (raised) block(x, y, size, step + 3);
    const base = y - step;
    const h = round(size * 0.36);
    block(x, base, size - 3, h, 3);
    const t = base - h - 4;
    const p = (i, j) => [x + i * dir, t + j];
    const a = round(size / 2);
    poly(ink, p(-a, 0), p(-a + 4, -3), p(a - 2, -2), p(a + 1, 2), p(a, 6), p(-a, 6));
    poly(steel, p(1 - a, 1), p(a - 3, 1), p(a - 1, 5), p(1 - a, 5));
    poly(silver, p(1 - a, 0), p(4 - a, -2), p(a - 2, -1), p(a - 4, 2));
    line(ivory, x - a + 1, t, x + a - 3, t + 1);
    rect(gunmetal, x - a + 2, t + 3, 3, 2);
    if (size > 12) {
      rect(depth, x - 4 * dir - 2, t - 4, 5, 3);
      rect(ivory, x - 4 * dir - 2, t - 4, 4);
      rect(ink, x, t + 3, 2, 2);
      rect(brass, x, t + 3, 2);
    }
    for (let i = 0; i < tubes; i++) {
      const u = x + (a - i) * dir,
        v = t + 1 + i * 3;
      const tip = x + (a + round(size * 0.97) - i) * dir;
      const dy = dir > 0 ? -1 : -4;
      line(ink, u, v, tip, v + dy);
      line(ink, u, v + 1, tip, v + dy + 1);
      line(i === 0 ? ivory : edge, u, v - 1, tip, v + dy - 1);
      rect(ink, tip - 1, v + dy - 1, 2, 3);
      rect(steel, u - 2, v - 1, 3, 2);
    }
  }
  function battery(x, y, dir) {
    rect(ink, x - 4, y - 3, 9, 5);
    rect(steel, x - 4, y - 3, 7, 3);
    rect(silver, x - 4, y - 4, 7);
    for (const a of [0, 2]) {
      line(ink, x + a, y - 3, x + a + 4 * dir, y - 8);
      rect(ivory, x + a + 4 * dir, y - 8);
    }
    rect(rank >= 1 ? brass : ivory, x - 4, y - 3, 2);
  }
  function launch(x, y) {
    line(ink, x - 7, y - 5, x - 7, y + 1);
    line(ink, x + 6, y - 4, x + 6, y + 2);
    poly(ink, [x - 9, y - 3], [x + 9, y - 2], [x + 5, y + 2], [x - 6, y + 1]);
    line(ivory, x - 8, y - 3, x + 8, y - 2);
    line(tread, x - 5, y - 2, x + 5, y - 1);
    rect(brass, x - 2, y - 3, 3);
  }
  function aircraft(x, y, variant) {
    const coat = variant ? '#276360' : '#c7d7ca';
    const light = variant ? '#65b194' : sun;
    line(shade, x - 7, y + 2, x + 6, y + 3);
    line(shade, x - 2, y + 7, x + 6, y - 3);
    poly(ink, [x - 3, y + 5], [x + 4, y - 5], [x + 7, y - 5], [x + 3, y + 6]);
    poly(coat, [x - 2, y + 5], [x + 4, y - 5], [x + 6, y - 5], [x + 2, y + 5]);
    line(light, x - 2, y + 4, x + 4, y - 5);
    line(ink, x - 8, y - 1, x + 6, y + 1);
    line(ink, x - 7, y - 2, x + 6, y);
    line(coat, x - 7, y - 2, x + 4, y - 1);
    line(light, x - 6, y - 3, x + 4, y - 2);
    rect(ink, x - 7, y - 5, 3, 4);
    rect(rust, x - 7, y - 5, 2, 3);
    rect(ink, x, y - 4, 4, 2);
    rect(sky, x, y - 4, 2);
    rect(ink, x + 6, y - 3, 1, 6);
    rect(brass, x + 7, y - 1);
    rect(rust, x, y + 3, 2);
  }
  function cruiser() {
    const [x, levels, stacks, mounts] = ships[id];
    const b = top(x),
      mastX = x - (battleship ? 6 : 3),
      rear = id === 'fuso' ? 67 : light ? 69 : id === 'tone' ? 61 : destroyer ? 65 : 76;
    const mastY = Math.max(6, b - levels * 5 - 23);
    const afterY = top(rear) - (destroyer ? 33 : heavy ? 38 : 44);
    // Standing rigging is set behind the layered fire control platforms.
    for (const dy of [0, 6]) {
      line(wire, rear, afterY + dy, mastX, mastY + dy + 2);
      line(wire, rear, afterY + dy, 22 + dy, top(22));
    }
    line(wire, mastX, mastY + 2, x + 42, top(x + 42));
    line(wire, mastX, mastY + 8, x + 28, top(x + 28));
    line(wire, rear, afterY, x - 15, b);
    for (let i = rear - 8; i <= x + 4; i += 12) block(i, top(i) + 2, 15, 7, 3);
    mast(rear, top(rear), top(rear) - afterY, rank >= 4);
    block(rear, top(rear) + 1, 15, 14, 3, true);
    if (!destroyer) {
      line(ink, rear - 4, afterY + 11, rear - 26, afterY + 22);
      line(ink, rear - 4, afterY + 16, rear - 26, afterY + 22);
      line(wire, rear, afterY + 3, rear - 26, afterY + 22);
      line(wire, rear - 26, afterY + 22, rear - 26, afterY + 26);
      rect(brass, rear - 27, afterY + 26, 3);
    }
    for (const [i, s] of stacks.entries()) {
      const w = stacks.length === 1 ? 18 : light ? 10 : destroyer ? (i ? 9 : 12) : 14;
      stack(s, w);
    }
    mast(mastX, b, b - mastY, rank >= 3 || heavy || id === 'akizuki' || id === 'haruna');
    bridge(x, levels);
    if (heavy) {
      block(86, top(86) - 4, 18, 19, 4, true);
      block(87, top(86) - 23, 8, 5, 2);
      block(145, top(145) - 1, 12, 8, 3);
    }
    if (id === 'tone' || id === 'mogami' || heavy) {
      block(21, top(21), 18, 3, 2);
      aircraft(21, top(21) - 5, true);
      if (id === 'tone') aircraft(42, top(42) - 5, false);
    }
    const size = heavy ? 21 : battleship ? 18 : light || id === 'mutsuki' ? 10 : destroyer ? 12 : 15;
    const tubes = heavy ? 3 : light || id === 'mutsuki' ? 1 : 2;
    for (const point of mounts) {
      const station = Math.abs(point);
      const aft = station < x || ((id === 'myoko' || id === 'takao' || id === 'tone') && station < 160);
      turret(station, point < 0, aft ? -1 : 1, size, tubes);
    }
    if (destroyer) {
      const racks =
        id === 'shimakaze'
          ? [75, 94, 113]
          : id === 'fubuki'
            ? [74, 95, 121]
            : id === 'akizuki'
              ? [83]
              : [83, 120];
      for (const a of racks) {
        const h = top(a) + 3;
        block(a, h, 11, 5, 2);
        for (let k = 0; k < 3; k++) {
          line(k === 0 ? ivory : abyss, a - 7, h - 5 + 2 * k, a + 7, h - 4 + 2 * k);
          rect(ink, a + 6, h - 5 + 2 * k, 2, 2);
        }
        rect(steel, a, h - 5, 2, 6);
      }
      if (id === 'yukikaze') battery(55, top(55) - 5, -1);
    }
    if (!destroyer || id === 'mutsuki') launch(rear + 8, near(rear + 8) - 3);
    launch(x - 15, near(x - 15) - 3);
    const guns = battleship ? [68, 93, 107, 128, 148] : destroyer ? [98, 146] : [78, 110, 133];
    for (const a of guns) battery(a, near(a) - 1, a < 110 ? -1 : 1);
    if (battleship) {
      for (const a of [72, 85, 98, 111, 124, 137, 150]) {
        const z = near(a) + 3;
        block(a, z, 8, 4, 2);
        line(ink, a, z - 2, a + 5, z + 1);
        line(silver, a, z - 3, a + 5, z);
      }
    }
    if (id === 'musashi') {
      for (const a of [92, 133]) turret(a, false, a < 110 ? -1 : 1, 12, 3);
    } else if (id === 'yamato') {
      for (const a of [74, 86, 98, 110, 122, 134, 146]) battery(a, near(a) - 6, a < 110 ? -1 : 1);
    }
    if (rank > 1) battery(55, near(55) - 1, -1);
    if (rank > 3) battery(164, near(164) - 1, 1);
  }

  function flightDeck() {
    const [tower, side, w, outlets, count] = carriers[id];
    const y = (x) => top(120) + round((x - 120) * 0.104) - (id === 'hosho' ? 9 : 14);
    const half = (x) => Math.min(w, 6 + Math.floor((x - 4) / 3), 8 + Math.floor((233 - x) / 3));
    const stripe = (c, a, b, d) => line(c, a, y(a) + d, b, y(b) + d);
    for (let x = 16; x < 222; x++) {
      const lo = y(x) + w,
        height = near(x) - lo + 2;
      rect(abyss, x, lo, 1, height);
      if ((x - 22) % 24 < 16) rect(gunmetal, x, lo + 1, 1, height - 3);
      if (x % 18 < 3) rect(steel, x, lo, 1, height - 1);
      if (x % 5 === 1) rect(x % 3 ? edge : glow, x, lo + 4, 2);
    }
    for (let x = 5; x < 233; x++) {
      const z = y(x),
        h = half(x),
        end = x < 24 || x > 215;
      rect(ink, x, z - h - 1, 1, 2 * h + 4);
      rect(end ? steel : wood, x, z - h, 1, h * 2);
      rect(sun, x, z - h);
      rect(edge, x, z + h);
      if (x < 24 && x % 6 < 3) rect(ivory, x, z - h + 1, 1, 2 * h - 2);
      if (!end) {
        for (let i = -h + 1; i < h; i++) {
          const a = (x + i * 7) % 21;
          if (a === 1 || a === 5) rect(a === 1 ? brass : tread, x, z + i);
        }
      }
    }
    for (const s of [-1, 1]) {
      stripe(ivory, 23, 214, (w - 2) * s);
      stripe(tread, 27, 210, (w - 3) * s);
    }
    for (let a = 26; a < 210; a += 12) stripe(sun, a, a + 7, 0);
    for (const a of [48, 111, 172]) {
      stripe(tread, a - 7, a + 7, -6);
      stripe(tread, a - 7, a + 7, 6);
      line(tread, a - 7, y(a - 7) - 6, a - 7, y(a - 7) + 6);
      line(tread, a + 7, y(a + 7) - 6, a + 7, y(a + 7) + 6);
    }
    for (const a of outlets) {
      const b = y(a) + w + 3,
        n = outlets.length === 1 ? 17 : outlets.length === 2 ? 11 : 7;
      block(a, b + 7, n, 6, 2);
      rect(ink, a - Math.floor(n / 2), b + 3, n, 5);
      rect(depth, a - Math.floor(n / 2) + 1, b + 4, n - 3, 2);
      rect(brass, a - Math.floor(n / 2), b + 2, 4);
    }
    for (let k = 0; k < Math.min(7, count + Math.floor(rank / 2)); k++) {
      const a = 38 + 18 * k;
      aircraft(a, y(a) + (k % 2 ? 4 : -3), k % 3 === 0);
    }
    for (const a of [31, 60, 136, 184, 205]) battery(a, y(a) + w + 5, a < 120 ? -1 : 1);
    if (tower) {
      const z = y(tower) + side * w;
      const floors = id === 'shokaku' || id === 'kaga' ? 3 : 2;
      const h = Math.min(z - 5, 34 + floors * 3);
      line(wire, tower - 4, z - h + 5, tower - 48, y(tower - 48) + side * w);
      line(wire, tower - 4, z - h + 5, tower + 30, y(tower + 30) + side * w);
      mast(tower - 4, z, h, rank >= 3 || id === 'shokaku');
      bridge(tower, floors, z);
    }
    launch(48, y(48) + w + 8);
    launch(169, y(169) + w + 7);
  }
  hull();
  if (carrier) flightDeck();
  else cruiser();
  // Each refit earns a small brass hash on the prow, including flat-tops
  // carrying a full complement of aircraft.
  for (let k = 0; k < rank; k++) {
    const x = 216 - k * 3;
    line(brass, x, water(x) - 9, x - 1, water(x) - 6);
    rect(ivory, x, water(x) - 9);
  }
  if (rank >= 5) {
    for (let x = 44; x < 202; x++) rect(x % 15 < 2 ? sun : brass, x, water(x) - 4);
  }
  // The drydock fits blue-and-white identification stripes to the armor
  // belt. Keep the old brass maintenance marks visible independently.
  if (mods) {
    for (let x = 32; x < 202; x++) {
      const y = water(x);
      rect(x % 19 < 3 ? '#deffff' : '#59c5de', x, y - 6);
      if (mods >= 4) rect('#376da2', x, y - 7);
      if (mods >= 8) rect(x % 7 ? '#f4edc9' : '#cf7454', x, y - 8);
    }
    for (let k = 0; k < mods; k++) {
      const x = 44 + k * 5;
      line('#ffe3a5', x, water(x) - 11, x - 2, water(x) - 7);
      line('#f5a753', x + 1, water(x) - 11, x - 1, water(x) - 7);
    }
  }
  cache.set(key, canvas);
  return canvas;
}
