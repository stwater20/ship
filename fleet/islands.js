// The chart and the landing view share the same handmade 192 px miniatures.
// Waterline (96,116), pier tip (96,161). The light comes from the upper left.
const size = 192,
  cx = 96,
  cy = 116;
const { round, sin, cos, PI } = Math;
const ink = '#18243d',
  shade = '#493142',
  wood = '#88503d',
  oak = '#c57e49';
const sun = '#fff6cb',
  gold = '#ffc759',
  white = '#e9faff',
  sand = '#ffe49c';
const navy = '#304960',
  steel = '#69829a',
  red = '#b33d34';
const tile = ['#a03931', '#dd5034', '#ff9150'];
const slate = ['#293959', '#45547b', '#8192b4'];
const jade = ['#16616b', '#188f91', '#6bd5b9'];
const frost = ['#7689b1', '#bddfee', '#f7fffe'];
const green = ['#194447', '#22694d', '#60a344', '#b8d55c'];
const blossom = ['#512b60', '#993876', '#ef72a0', '#ffd8cc'];
const cache = new Map();

function brush(ctx) {
  let color;
  function r(c, x, y, width = 1, height = 1) {
    if (color !== c) ctx.fillStyle = color = c;
    ctx.fillRect(round(x), round(y), round(width), round(height));
  }
  function line(c, x, y, u, v) {
    const n = Math.max(1, round(Math.max(Math.abs(u - x), Math.abs(v - y))));
    for (let i = 0; i <= n; i++) r(c, x + ((u - x) * i) / n, y + ((v - y) * i) / n);
  }
  function oval(c, x, y, w, h) {
    for (let i = -h; i <= h; i++) {
      const d = round(w * Math.sqrt(1 - (i / (h + 0.2)) ** 2));
      r(c, x - d, y + i, d * 2 + 1);
    }
  }
  // Filled convex facets with no antialiasing.
  function face(c, ...points) {
    const ys = points.filter((_, i) => i % 2);
    for (let y = Math.ceil(Math.min(...ys)); y < Math.max(...ys); y++) {
      const xs = [];
      for (let i = 0, j = points.length - 2; i < points.length; j = i, i += 2) {
        const [a, b] = [points[i + 1], points[j + 1]];
        if (a <= y !== b <= y) xs.push(round(points[i] + ((points[j] - points[i]) * (y - a)) / (b - a)));
      }
      r(c, Math.min(...xs), y, Math.max(...xs) - Math.min(...xs) + 1);
    }
  }
  return { r, line, oval, face };
}

function build(index, levels) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = 162;
  const ctx = canvas.getContext('2d');
  const { r, line, oval, face } = brush(ctx);
  let seed = index * 782 + 312;
  const rand = (n) => {
    seed = (seed * 16807) % 2147483647;
    return Math.floor((seed * n) / 2147483647);
  };
  const { wharf = 0, mill = 0, drydock = 0, beacon = 0 } = index ? {} : levels;
  const icy = index === 5,
    reef = index === 4,
    iron = index === 2;
  const coast = icy
    ? ['#56799c', '#88bada', '#edfcfe', '#b9dceb']
    : reef
      ? ['#c49769', '#ffce84', '#ffefaf', '#ffe195']
      : iron
        ? ['#713544', '#a34a32', '#ed8f46', '#c06338']
        : ['#266147', '#49944b', '#b8d35a', '#89b849'];
  const rock = icy
    ? ['#334a72', '#546c96', '#a6c4e3']
    : iron
      ? ['#503046', '#903947', '#d46639']
      : ['#353951', '#736068', '#c39273'];
  const surf = [];

  // Striated columns of rock around a scalloped, grass-covered plateau.
  for (let x = 8; x <= 184; x++) {
    const h = Math.sqrt(1 - ((x - cx) / 88) ** 2);
    const rim = h * (32 + 2 * sin(x / 8 + index) + sin(x / 3) + rand(2));
    const bottom = round(cy + rim);
    const top = round(cy - h * 36);
    const lip = round(bottom - (reef ? 4 : 13 + 4 * sin(x / 16 + index) + 3 * cos(x / 5)) * h);
    const shadeAt = (x + round(4 * cos(x / 11))) % 10;
    r(reef ? '#6affe958' : '#4be1c144', x, top, 1, bottom - top + 7 + rand(3));
    r(reef ? '#67eedbbc' : '#60dfce87', x, bottom - 1, 1, 6 + rand(2));
    r('#e4fff3', x, bottom, 1, 1 + rand(3));
    if (x % 4 === 0) surf.push([x, bottom + 2 + rand(4)]);
    r('#15384d', x, top, 1, bottom - top + 1);
    if (lip >= bottom) continue;
    r(rock[shadeAt < 3 ? 2 : shadeAt < 7 ? 1 : 0], x, lip, 1, bottom - lip - 1);
    r(rock[0], x, bottom - 2 - rand(3), 1, 3);
    if (shadeAt < 3) r(sand, x, lip, 1, rand(6));
    r(coast[0], x, top, 1, lip - top + 3 + rand(4));
    r(coast[1], x, top, 1, lip - top + 3);
    r(coast[2], x, top, 1, lip - top + 1);
    r(coast[3], x, top, 1, lip - top - 1 - rand(3));
    if (h > 0.4) {
      r(coast[2], x, lip - 6 - rand(14), 2 + rand(4));
      r(coast[1], x, lip - 3 - rand(8), 2);
    }
  }

  function mountain(x, y, w, h) {
    const colors = iron
      ? ['#4a2940', '#742e3a', '#973738', '#c54f32', '#ef7940', '#ffc15d']
      : ['#243358', '#314d6c', '#486b7d', '#648a8b', '#97a7a2', '#ccd6b2'];
    for (let i = -w; i <= w; i++) {
      const ridge = i + round(sin(i / 7) * 3);
      const z = Math.max(
        1,
        round(h * (1 - Math.abs(i / w) ** (iron ? 3.5 : 1.3)) + sin(ridge * 0.45) * 2 - rand(3)),
      );
      const top = y - z,
        phase = (ridge + 100) % 13;
      const lit = phase < 5 ? 2 : phase < 9 ? 1 : 0;
      const d = i < 1 ? 2 : 0;
      r(colors[d + lit], x + i, top, 1, z);
      r(colors[d + lit + 1], x + i, top, 1, 1 + rand(4));
      for (let n = 0; n < 4; n++) {
        const offset = round((z * (n + 0.9)) / 4);
        if (offset > 2) r(colors[Math.max(0, d + lit - 1)], x + i, top + offset - rand(3), 1, 1 + rand(3));
      }
      if (iron && z > 15) {
        r(colors[1 + lit], x + i, top + 8 + round(sin(i / 6) * 2), 1, 2);
        r(colors[1], x + i, y - 6 + round(cos(i / 7) * 2), 1, 2);
      }
      if (icy && z > h * 0.5) {
        const depth = Math.min(z, round(z - h * 0.49 + 4 * sin(i / 2)));
        r(i < 0 ? frost[2] : frost[Math.min(lit, 1)], x + i, top, 1, Math.max(1, depth));
        if (depth > 6) r(i < 0 ? frost[1] : frost[0], x + i, top + round(depth / 3) + rand(3), 1, rand(6));
        if (i < 0 && depth > -1) r(white, x + i, top, 1, 2);
      }
    }
  }
  function bush(x, y, w, colors = green) {
    oval(colors[0], x, y, w, round(w * 0.65));
    for (let i = 0; i < 16; i++) {
      const a = i * 2.4;
      const u = x + round(w * 0.69 * cos(a)),
        v = y + round(w * 0.46 * sin(a));
      const light = u + 2 * v < x + y * 2;
      const d = 2 + rand(round(w / 3));
      oval(colors[light ? 1 : 0], u, v, d, d);
      oval(colors[light ? 2 : 1], u - 1, v - 1, d, d - 1);
      r(colors[light ? 3 : 2], u - 2, v - d, d);
      r(colors[2], u, v - d + 1, d);
    }
  }
  function pine(x, y, h) {
    oval('#18233d46', x + 4, y, 7, 2);
    r(shade, x - 1, y - h / 2, 3, h / 2);
    for (let i = 0; i < 3; i++) {
      const z = y - 4 - i * round(h / 4);
      const w = round(h / 4) - i;
      const t = z - round(h / 2);
      face('#13374a', x - w, z - 2, x, t, x + w, z - 2, x + 1, z + 1);
      face(icy ? '#4582a3' : '#247354', x - w, z - 3, x, t, x + w - 2, z - 4, x - 2, z - 1);
      face(icy ? '#cedff1' : '#589c52', x - w, z - 3, x, t, x + 1, z - 5, x - 3, z - 2);
      line(icy ? white : '#bde276', x - w, z - 4, x, t);
      for (let j = t + 4; j < z - 2; j += 3) {
        const a = Math.round((w * (j - t)) / (z - t));
        line(icy ? frost[2] : '#88be56', x - a - 1, j, x - 1, j - 3);
        line(icy ? '#80a8c7' : '#216045', x + 1, j - 1, x + a + 1, j + 1);
        r(icy ? frost[1] : green[0], x - 1, j - 1, 2, 2);
      }
    }
  }
  function window(x, y, w = 4, h = 5) {
    r(shade, x - 1, y - 1, w + 2, h + 2);
    r('#ff922e', x, y, w, h);
    r(gold, x, y + 1, w - 1, h - 1);
    r(sun, x, y + 2, 1, h - 2);
    if (w > 3) r(wood, x + Math.floor(w / 2), y, 1, h);
  }

  // Small gabled houses, viewed from the front and a little to the right.
  function house(x, y, roof = tile, floors = 1, w = 10, factory = false) {
    const t = y - floors * 11 - 2;
    oval('#27303a5e', x + 5, y - 1, w + 8, 4);
    r(ink, x - w, t, w * 2 + 8, y - t + 1);
    r(factory ? wood : '#f2cd95', x - w + 1, t, w * 2 - 2, y - t - 1);
    r(factory ? shade : '#a46a51', x + w, t, 7, y - t - 2);
    for (let n = t; n < y - 3; n += 11) {
      r(shade, x - w, n, w * 2, 2);
      if (factory && n + 13 >= y) {
        if (iron) {
          oval(ink, x, n + 12, w - 5, 9);
          oval('#fb541f', x, n + 12, w - 7, 7);
          oval('#ffbe2c', x, n + 12, w - 8, 5);
          oval(sun, x, n + 12, w - 10, 3);
          r(wood, x - w + 1, y, 2 * w - 1, 9);
          r(shade, x - w, y + 2, 2 * w + 1, 7);
          r(gold, x - w + 6, y, w * 2 - 10, 2);
        } else {
          r(shade, x - w + 2, n + 1, 2 * w - 3, 10);
          for (let j = 4; j < w * 2 - 2; j += 5) window(x - w + j, n + 3, 3, 7);
        }
      } else for (let i = x - w + 3; i <= x + w - 4; i += 7) window(i, n + 4);
      window(x + w + 2, n + 4, 2, 4);
    }
    if (!factory) r(shade, x - 2, y - 7, 5, 7);
    const peak = t - 10;
    face(wood, x - w, t, x, peak, x + w, t);
    face('#ffe6b6', x - w + 4, t, x, peak + 2, x + w - 4, t);
    r(wood, x - 1, peak + 2, 2, 8);
    face(roof[0], x, peak - 2, x + 9, peak - 4, x + w + 10, t - 1, x + w + 2, t + 2);
    line(roof[0], x - w - 2, t + 1, x, peak - 1);
    face(roof[1], x, peak - 1, x + 8, peak - 4, x + w + 10, t - 2, x + w + 2, t);
    for (let i = 0; i < 9; i += 3) line(roof[2], x + i, peak - i / 3 - 1, x + w + i + 1, t - i / 3 - 1);
    line(roof[2], x - w - 2, t, x, peak - 2);
    line(sun, x - w - 2, t - 1, x, peak - 3);
    line(sun, x, peak - 3, x + 8, peak - 5);
    if (icy) {
      for (let i = 0; i < 5; i++) r(white, x + w + 1 + i * 2, t - Math.floor(i / 2), 1, 1 + rand(4));
    }
  }
  function crane(x, y, h) {
    for (let i = 0; i < h; i += 6) {
      line(shade, x - 4, y - i, x + 4, y - i - 6);
      line(oak, x + 4, y - i, x - 4, y - i - 6);
    }
    for (const j of [-4, 4]) {
      r(wood, x + j, y - h, 3, h);
      r(gold, x + j, y - h, 1, h);
    }
    const t = y - h;
    r(ink, x - 7, t - 5, 16, 9);
    r(oak, x - 6, t - 4, 14, 7);
    window(x - 4, t - 3, 6, 4);
    line(ink, x + 4, t - 3, x + 22, t - 16);
    line(ink, x - 4, t - 5, x + 22, t - 16);
    line(gold, x + 3, t, x + 22, t - 15);
    line(wood, x + 4, t + 1, x + 23, t - 14);
    r(ink, x + 22, t - 15, 1, 23);
    r(ink, x + 21, t + 8, 3, 2);
  }
  function chimney(x, y, h) {
    r(ink, x - 5, y - h, 11, h);
    r('#883a36', x - 4, y - h, 8, h);
    r('#d56634', x - 4, y - h, 4, h);
    for (let i = 3; i < h; i += 10) {
      r(shade, x - 5, y - h + i, 10, 2);
      r(oak, x - 4, y - h + i, 6);
    }
    r(ink, x - 6, y - h - 1, 13, 5);
    r(steel, x - 6, y - h - 1, 6, 2);
    r('#ff9236', x - 3, y - h - 1, 7);
  }
  function tower(x, y, h, clock = false) {
    const t = y - h;
    oval('#32334a73', x + 4, y, 15, 4);
    for (let i = 0; i < h; i++) {
      const d = 7 + round((4 * i) / h);
      const band = !clock && Math.floor((i + 3) / 10) % 2;
      r(ink, x - d, t + i, 2 * d + 1);
      r(band ? red : '#9195af', x - d + 1, t + i, 2 * d - 2);
      r(band ? '#ed5c32' : '#fff1ca', x - d + 1, t + i, d + 1);
      r(band ? '#ffb350' : white, x - d + 1, t + i, 2);
      if (i % 12 >= 3 && i % 12 <= 6) {
        r(ink, x - 4, t + i, 3);
        if (clock && i % 12 > 3) r(gold, x - 3, t + i);
      }
    }
    r(ink, x - 13, t - 2, 27, 4);
    r(gold, x - 13, t - 2, 24);
    if (clock) {
      r(wood, x - 10, t - 22, 21, 20);
      oval(ink, x, t - 12, 9, 9);
      oval(sand, x, t - 12, 7, 7);
      line(ink, x, t - 12, x + 1, t - 18);
      line(ink, x, t - 12, x + 4, t - 10);
    } else window(x - 6, t - 13, 13, 10);
    const e = t - (clock ? 22 : 14);
    const top = e - (clock ? 24 : 10);
    face(clock ? navy : red, x - 13, e, x, top, x + 13, e);
    face(clock ? frost[1] : '#ff8042', x - 13, e, x, top, x + 1, e);
    line(sun, x - 13, e, x, top);
    r(ink, x - 13, e, 27, 2);
    r(ink, x, top - 7, 1, 8);
    r(gold, x - 1, top - 7, 3, 3);
  }
  function palm(x, y, h, lean) {
    const u = x + lean,
      v = y - h;
    oval('#c97e4866', x + 5, y, 11, 3);
    for (let i = 0; i < h; i++) {
      const d = x + lean * (1 - (1 - i / h) ** 2);
      r(wood, d - 2, y - i, 5);
      r(i % 4 ? oak : gold, d - 2, y - i, 2);
    }
    for (const side of [-1, 1]) {
      for (let j = -1; j <= 1; j++) {
        const length = j ? 14 : 23;
        for (let i = length; i >= 0; i--) {
          const a = u + side * i,
            b = v + j * i - 9 * sin((PI * i) / length);
          const w = 3 + round(sin((PI * i) / length) * 6);
          r(green[0], a + 1, b, 2, w - (i % 3));
          r('#38a45b', a, b - 1, 2, w - (i % 3) - 1);
          r('#aedf5a', a, b - 1, 1, i % 3 ? 2 : 4);
          if (j < 0) r(sand, a, b - 1);
        }
      }
    }
    oval(wood, u + 3, v + 1, 3, 3);
    oval(oak, u - 2, v + 3, 2, 2);
  }
  function dome(x, y) {
    oval(navy, x, y, 33, 8);
    r(navy, x - 30, y - 24, 61, 25);
    r('#84669d', x - 29, y - 24, 43, 26);
    r('#ffc799', x - 25, y - 24, 30, 26);
    for (let i = -24; i < 28; i += 8) window(x + i, y - 18, 4, 13);
    const t = y - 24;
    for (let i = -31; i <= 31; i++) {
      const h = Math.sqrt(31 ** 2 - i ** 2);
      r(ink, x + i, t - h, 1, h + 2);
      r(i < -15 ? '#f2cb95' : i < 0 ? '#b38291' : i < 18 ? '#866198' : '#4e4a87', x + i, t - h, 1, h - 1);
      r(i < -10 ? sun : '#ffd495', x + i, t - h, 1, 2);
    }
    face(ink, x - 12, t, x - 8, t - 28, x + 4, t - 30, x + 1, t);
    for (let i = 0; i < 29; i++) {
      const offset = Math.sqrt(1 - (i / 31) ** 2);
      for (const ridge of [-25, 12, 24]) {
        r('#402b67', x + ridge * offset, t - i);
        r('#ffc69d', x + ridge * offset + 1, t - i);
      }
    }
    r(gold, x - 31, t - 1, 57, 2);
    face(ink, x, t - 16, x - 9, t - 4, x - 54, t - 36, x - 45, t - 49);
    face(oak, x - 3, t - 15, x - 9, t - 6, x - 52, t - 36, x - 45, t - 47);
    for (const i of [0, 10, 28, 39]) {
      line(sand, x - 45 + i, t - 49 + i * 0.7, x - 54 + i, t - 36 + i * 0.7);
    }
    oval(ink, x - 50, t - 43, 7, 8);
    oval('#368597', x - 51, t - 43, 4, 6);
    r(sun, x - 53, t - 47, 3, 4);
  }
  function pier(x, y, w) {
    for (let i = y; i < 155; i++) {
      const d = w + Math.floor((i - y) / 7);
      r(ink, x - d - 1, i, 2 * d + 2);
      r([wood, oak, '#e9a35b'][i % 3], x - d, i, 2 * d);
      if (i % 3) r(sand, x - d + rand(d), i, 4);
      if (i % 10 === 4) {
        for (const side of [-1, 1]) {
          const u = x + side * (d + 2);
          r(ink, u - 2, i - 6, 5, 13);
          r(wood, u - 1, i - 5, 2, 10);
          r(sand, u - 2, i - 6, 5, 2);
        }
      }
    }
    r(shade, x - w - 4, 155, 2 * w + 7, 3);
    r(ink, x - w - 4, 158, 2 * w + 7, 2);
    for (const side of [-1, 1]) {
      const u = x + side * (w + 4);
      r(ink, u - 2, 141, 5, 20);
      r(wood, u - 1, 141, 2, 20);
      window(u - 2, 140, 4, 5);
      r(sand, u - 3, 139, 6);
    }
  }
  function lamp(x, y) {
    oval('#29304480', x + 2, y, 4, 1);
    r(shade, x - 1, y - 9, 3, 9);
    r(oak, x - 1, y - 9, 1, 7);
    r(ink, x - 2, y - 2, 5, 2);
    r(ink, x - 1, y - 15, 3, 2);
    window(x - 1, y - 13, 3, 4);
    r(gold, x - 2, y - 14, 3);
    oval('#ffbc3924', x, y - 11, 7, 7);
  }

  // Stepping stones and a few wildflowers connect the jetty to the village.
  face(icy ? '#aac4d2' : reef ? '#ffd783' : '#d79962', 91, 111, 103, 111, 105, 131, 87, 131);
  for (let j = 0; j < 40; j++) {
    const x = 46 + rand(90),
      y = 120 + rand(9);
    if (x > 86 && x < 104) r(sand, x, y, 3);
    else if (index === 6 || index === 3 || index === 0) {
      r(green[1], x, y - 2, 1, 3);
      r([sun, '#f37760', gold, '#fde86b'][rand(4)], x, y - 3, 2, 2);
    }
  }
  if (index === 0) {
    mountain(82, 94, 46, 57);
    mountain(127, 97, 31, 36);
    for (let x = 31; x < 162; x += 11) bush(x, 86 + rand(12), 10);
    for (let i = 0; i < 5; i++) house(61 + i * 17, 100 + rand(9), i % 2 ? slate : tile, 1, 8);
    tower(61, 105, 50 + 7 * beacon);
    house(98, 115, tile, 2 + Number(mill >= 2), 15);
    house(65, 122, tile);
    house(34, 117, slate, 1 + Number(drydock > 1), 9);
    house(129, 124, mill ? jade : slate, 1 + Number(mill > 0), 12);
    if (mill > 2) chimney(143, 121, 34);
    if (drydock) house(150, 111, tile, 1 + Number(drydock > 2), 8);
    crane(143, 117, 36 + drydock * 6);
    bush(49, 123, 6);
    bush(159, 119, 7);
    lamp(80, 128);
    lamp(112, 128);
    if (wharf)
      for (let i = 0; i < wharf; i++) {
        r(wood, 117 + i * 10, 130, 9, 9);
        r(gold, 117 + i * 10, 130, 9, 2);
        line(oak, 117 + i * 10, 132, 125 + i * 10, 138);
      }
  } else if (index === 1) {
    mountain(121, 98, 44, 64);
    mountain(71, 99, 39, 80);
    for (let x = 26; x < 165; x += 7) pine(x, 95 + rand(13), 28 + rand(29));
    house(70, 105, slate, 2, 12, true);
    house(110, 116, tile, 2, 19, true);
    for (const x of [23, 33, 48, 135, 147, 160]) pine(x, 117, 41 + rand(24));
    oval('#29183c50', 67, 126, 16, 4);
    for (let i = 5; i >= 0; i--) {
      const x = 53 + (i % 3) * 8,
        y = 126 - Math.floor(i / 3) * 7;
      for (let j = -3; j < 4; j++) line(j === -3 ? oak : wood, x, y + j, x + 15, y + j - 5);
      oval(shade, x, y, 4, 4);
      oval(sand, x, y, 3, 3);
      r(oak, x - 1, y - 1, 3, 3);
    }
    for (let x = 110; x < 131; x++) {
      const y = round(144 + Math.cos(x / 8) * 2);
      r(jade[rand(3)], x, 119, 1, y - 119);
      r('#96f0e5', x, y - 10 - rand(8), 1, 12);
      r(white, x, y - rand(4), 1, 3 + rand(3));
    }
    oval(ink, 125, 117, 15, 15);
    oval(oak, 125, 117, 13, 13);
    oval(shade, 125, 117, 11, 11);
  } else if (index === 2) {
    mountain(121, 94, 44, 59);
    mountain(63, 93, 36, 45);
    mountain(83, 81, 32, 61);
    chimney(122, 95, 71);
    chimney(141, 104, 65);
    house(128, 109, slate, 2, 18, true);
    house(85, 119, slate, 3, 16, true);
    house(117, 126, tile, 1, 12, true);
    chimney(64, 122, 58);
    crane(34, 118, 42);
    mountain(155, 123, 15, 21);
    mountain(51, 128, 15, 14);
    lamp(72, 129);
  } else if (index === 3) {
    for (let x = 35; x < 165; x += 11) bush(x, 90 + rand(10), 11);
    for (let x = 25; x < 160; x += 6) {
      const y = 102 + round(sin(x / 12) * 5);
      line('#c88632', x, y, x + 9, y + 14);
      line(sand, x + 1, y, x + 10, y + 14);
      line(gold, x + 2, y, x + 11, y + 14);
    }
    house(125, 103, tile, 2);
    house(147, 116, tile);
    face(navy, 52, 110, 64, 41, 84, 41, 95, 110);
    face('#bd9290', 54, 108, 65, 42, 83, 42, 93, 108);
    face(sun, 54, 108, 65, 42, 76, 42, 75, 108);
    face(red, 54, 52, 73, 28, 95, 52);
    face('#fc843a', 54, 52, 73, 28, 73, 52);
    r(wood, 54, 51, 41, 3);
    window(64, 78);
    window(79, 78);
    r(wood, 70, 99, 9, 12);
    for (let x = 51; x < 98; x += 5) {
      r(wood, x, 82, 2, 7);
      r(gold, x, 82, 1, 7);
    }
    r(wood, 51, 82, 48, 2);
    r(sand, 51, 82, 48);
    r(wood, 51, 88, 48, 3);
    r(sand, 51, 88, 48);
    house(108, 125, tile, 1, 11);
    for (const x of [29, 47, 63, 143, 164]) {
      bush(x, 119, 6);
      for (let i = 0; i < 5; i++) {
        const u = x + rand(14) - 7,
          v = 119 - rand(9);
        oval(gold, u, v, 2, 2);
        r(wood, u - 1, v, 2, 2);
      }
    }
  } else if (reef) {
    for (let x = 47; x < 150; x += 10) bush(x, 89, 11, ['#105756', '#11795a', '#41b76d', '#c2ec63']);
    house(88, 102, jade, 2, 12);
    house(118, 115, jade);
    house(62, 121, tile);
    palm(55, 104, 54, -14);
    palm(65, 98, 61, 9);
    palm(129, 103, 44, 12);
    palm(146, 119, 37, 11);
    palm(37, 121, 32, -6);
    bush(45, 121, 7, blossom);
    bush(129, 119, 7, blossom);
    for (const x of [76, 116]) {
      oval('#db915c96', x + 4, 134, 9, 2);
      r(wood, x, 123, 2, 12);
      oval(red, x, 123, 10, 4);
      face(sun, x - 4, 126, x, 118, x + 4, 126);
    }
  } else if (icy) {
    mountain(73, 95, 46, 84);
    mountain(116, 98, 40, 57);
    for (let x = 28; x < 150; x += 10) pine(x, 98 + rand(7), 22 + rand(22));
    house(71, 105, frost, 2, 11, true);
    house(135, 112, frost, 2, 12, true);
    tower(106, 113, 54, true);
    house(64, 122, frost, 1, 12, true);
    house(118, 127, frost, 1, 10, true);
    for (const x of [25, 36, 48, 141, 156, 164]) pine(x, 116 + rand(5), 30 + rand(19));
    lamp(79, 132);
    lamp(135, 130);
  } else {
    mountain(103, 94, 55, 49);
    for (let x = 34; x < 163; x += 14) bush(x, 86 + rand(11), 14, blossom);
    house(58, 109, slate, 1, 12);
    dome(113, 108);
    house(78, 120, slate);
    for (const [x, y] of [
      [31, 109],
      [51, 119],
      [150, 112],
      [128, 123],
    ]) {
      line(wood, x + 1, y, x, y - 21);
      line(shade, x + 3, y, x + 1, y - 21);
      bush(x, y - 20, 13, blossom);
      bush(x + 3, y, 8, blossom);
    }
    lamp(69, 129);
    lamp(113, 129);
  }
  pier(cx, 126, 7 + wharf * 2);

  // A warm crest and cool shaded base tie the different roof and stone palettes together.
  const light = ctx.createLinearGradient(43, 23, 116, 145);
  light.addColorStop(0, '#ffdc7840');
  light.addColorStop(0.55, '#f8954408');
  light.addColorStop(1, '#14246033');
  ctx.globalCompositeOperation = 'source-atop';
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, size, 162);
  const frame = document.createElement('canvas');
  frame.width = canvas.width;
  frame.height = canvas.height;
  return { canvas, surf, frame };
}

function wheel(p, x, y, t, mill) {
  const { r, oval, line } = p;
  const count = mill ? 4 : 8;
  for (let i = 0; i < count; i++) {
    const a = (i * 2 * PI) / count + t * 0.39 + 0.42;
    const u = cos(a),
      v = sin(a);
    if (mill) {
      for (let k = 0; k < 9; k++) {
        const paint = k === 0 || k === 8 ? wood : k < 3 ? '#c29a6b' : sun;
        line(paint, x + 11 * u - k * v, y + 11 * v + k * u, x + 43 * u - k * v, y + 43 * v + k * u);
      }
      for (let d = 11; d < 44; d += 8) line(oak, x + d * u, y + d * v, x + d * u - 8 * v, y + d * v + 8 * u);
    }
    const len = mill ? 44 : 15;
    line(shade, x, y, x + len * u, y + len * v);
    line(gold, x + 1, y, x + 1 + len * u, y + len * v);
    if (!mill) r(sand, x + len * u - 1, y + len * v - 1, 3, 2);
  }
  oval(ink, x, y, 4, 4);
  oval(gold, x - 1, y - 1, 2, 2);
}

function animate({ canvas, surf, frame }, index, time, levels) {
  const ctx = frame.getContext('2d');
  ctx.globalAlpha = 1;
  ctx.clearRect(0, 0, size, 162);
  ctx.drawImage(canvas, 0, 0);
  const p = brush(ctx);
  const { r, oval } = p;
  for (const [u, v] of surf) {
    const wave = sin(time * 3 + u);
    if (wave > 0.25 && Math.abs(u - cx) > 21) r('#c3fffcdf', u, v, 1 + wave * 4);
  }
  if (index === 0) {
    const v = 47 - (levels.beacon || 0) * 7;
    ctx.globalAlpha = 0.36 + 0.3 * sin(time * 2.2);
    oval('#ffdd7399', 61, v, 11, 11);
    oval(sun, 61, v, 4, 4);
  }
  if (index === 1) {
    for (let i = 0; i < 7; i++) r(white, 111 + i * 3, 124 + ((i * 3.9 + time * 25) % 15), 1, 5);
    wheel(p, 125, 117, time, false);
  }
  if (index === 2) {
    for (let i = 0; i < 24; i++) {
      const [u, v] = i % 2 ? [122, 24] : [141, 39];
      const f = (time * 0.4 + i * 0.263) % 1;
      ctx.globalAlpha = 0.35 * (1 - f);
      oval('#ffd2ac', u + f * 18 + 2 * sin(i), v - f * 15, 3 + round(f * 6), 3 + round(f * 4));
    }
  }
  if (index === 3) wheel(p, 74, 57, time, true);
  if (index === 5 || index === 6) {
    for (let i = 0; i < 42; i++) {
      const f = (time * 0.15 + i * 0.391) % 1;
      ctx.globalAlpha = sin(f * PI);
      r(index === 5 ? white : '#ffb8cc', 12 + ((i * 59) % 163) + 8 * cos(f * 6 + i), 14 + f * 117, 2, 2);
    }
  }
}

export function drawIsland(ctx, index, x, y, width, time, levels = {}) {
  const revision = index === 0 ? [levels.wharf, levels.mill, levels.drydock, levels.beacon].join('/') : '';
  if (cache.get(index)?.revision !== revision) cache.set(index, { ...build(index, levels), revision });
  const sprite = cache.get(index);
  // Composite on the integer grid, even when the camera is zoomed or moving.
  const tick = Math.floor(time * 16);
  if (sprite.tick !== tick) {
    animate(sprite, index, tick / 16, levels);
    sprite.tick = tick;
  }
  const scale = width / size;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(sprite.frame, x - cx * scale, y - cy * scale, width, sprite.frame.height * scale);
  ctx.restore();
}
