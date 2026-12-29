// Shoreline additions in town.webp's native coordinates. The walkable lanes
// and tenders stay clear; the beacon and freight pier sit out in the water.
const { PI, sin, cos, round } = Math;
const ink = '#241a27',
  umber = '#553126',
  oak = '#9c592f',
  amber = '#df904b',
  honey = '#ffc877',
  sun = '#fff3b3';
const brass = [honey, '#f8b75a', '#a9592a', '#683022', '#371f22', '#ba6f39'];
const stone = ['#ffc58a', '#c98558', '#885949', '#614349', '#422e39', '#61424a'];
const timber = [honey, '#b45a22', '#71361f', '#603124', '#351f23', '#8c4224'];
const redBrown = '#9d3929',
  steelColor = '#81707a';

function gradient(c, x, w, colors) {
  const g = c.createLinearGradient(x, 0, x + w, 0);
  colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
  return g;
}
function rect(c, color, x, y, w, h) {
  c.fillStyle = color;
  c.fillRect(round(x), round(y), round(w), round(h));
}
function path(c, points) {
  c.beginPath();
  c.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
}
function piece(c, color, ...points) {
  path(c, points);
  c.closePath();
  c.fillStyle = color;
  c.fill();
  c.strokeStyle = ink;
  c.lineWidth = 1;
  c.stroke();
}
function line(c, color, width, ...points) {
  path(c, points);
  c.strokeStyle = color;
  c.lineWidth = width;
  c.stroke();
}
function disk(c, color, x, y, rx, ry = rx) {
  c.fillStyle = color;
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, 2 * PI);
  c.fill();
}
function glow(c, x, y, r, warm = 1) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, '#fffad6');
  g.addColorStop(0.15, '#ffbd4eca');
  g.addColorStop(0.5, '#ff893c55');
  g.addColorStop(1, '#ff6c2300');
  c.save();
  c.globalAlpha *= warm;
  c.globalCompositeOperation = 'lighter';
  rect(c, g, x - r, y - r, r * 2, r * 2);
  c.restore();
}
function drum(c, x, y, r, h, colors = brass) {
  const curve = Math.max(1, r * 0.17),
    shade = gradient(c, x - r, r * 2, colors);
  disk(c, ink, x, y, r + 1, curve + 1);
  disk(c, shade, x, y, r, curve);
  rect(c, shade, x - r, y - h, 2 * r, h);
  disk(c, ink, x, y - h, r + 1, curve + 0.5);
  disk(c, colors[1], x, y - h, r, curve);
  line(c, colors[0], 1, x - r, y - h, x - r * 0.6, y - h - curve);
}
function post(c, x, y) {
  drum(c, x, y + 35, 9, 45, timber);
  for (const j of [-5, 1, 25]) drum(c, x, y + j, 10, 4, j === 25 ? stone : brass);
  for (const j of [7, 10, 13]) {
    line(c, umber, 3, x - 10, y + j, x + 1, y + j + 2, x + 10, y + j);
    line(c, honey, 1, x - 10, y + j - 1, x + 1, y + j + 1, x + 10, y + j - 1);
  }
  disk(c, umber, x, y - 10, 6, 1.5);
}
function lamp(c, x, y) {
  drum(c, x, y + 16, 4, 7);
  drum(c, x, y + 11, 8, 4);
  rect(c, ink, x - 8, y - 10, 16, 18);
  rect(c, honey, x - 6, y - 8, 12, 15);
  rect(c, sun, x - 3, y - 7, 6, 14);
  drum(c, x, y - 9, 10, 3);
  drum(c, x, y - 12, 6, 4);
  disk(c, honey, x, y - 18, 2);
}

const lightY = (n) => 584 - 24 * (n - 1);
function beacon(c, n) {
  const y = lightY(n);
  disk(c, '#03213975', 148, 732, 103, 13);
  piece(c, umber, 157, 584, 215, 584, 190, 700, 95, 700);
  for (let i = 0; i < 15; i++) {
    const x = 154 - i * 4;
    rect(c, i % 3 === 1 ? oak : amber, x, 582 + i * 8, 59 + 2 * i, 6);
    rect(c, honey, x + 2, 582 + i * 8, 54 + i * 2, 1);
  }
  line(c, umber, 6, 214, 583, 183, 697);
  line(c, amber, 2, 212, 583, 181, 697);
  for (let i = 0; i < 3; i++)
    for (const side of [0, 1]) post(c, 153 - i * 15 + side * (60 + 8 * i), 581 + i * 39);
  drum(c, 137, 723, 81, 32, stone);
  for (let j = 0; j < 3; j++) {
    for (let i = 0; i < 12; i++) {
      const a = ((i + 0.5 * (j % 2)) * PI) / 12;
      const x = 137 - 81 * cos(a),
        y = 695 + j * 10 + 14 * sin(a);
      line(c, '#281b28af', 1, x, y, x, y + 9);
      line(
        c,
        '#2c1b26aa',
        1,
        x,
        y + 9,
        137 - 81 * cos(a + PI / 12),
        695 + j * 10 + 14 * sin(a + PI / 12) + 9,
      );
      rect(c, '#fcbe8661', x + 1, y + 1, 2 + 10 * sin(a), 1);
    }
  }
  drum(c, 137, 694, 85, 6, stone);
  disk(c, '#392533a0', 147, 689, 57, 9);
  for (const x of [74, 201]) post(c, x, 704);
  drum(c, 137, 685, 48, 10, stone);
  // Flared masonry tower with vermilion day marks.
  const white = ['#fffad8', '#ffe0aa', '#efba88', '#b58a71', '#816672', '#765262'];
  const red = ['#ffc170', '#ea6735', '#be4528', '#842e29', '#532133', '#842e29'];
  const radius = (j) => 26 + (13 * (j - y - 26)) / (675 - y - 26);
  const body = gradient(c, 99, 76, white),
    band = gradient(c, 99, 76, red);
  for (let j = y + 26; j <= 676; j++) {
    const r = radius(j);
    const stripe = (j - y - 40) % 49;
    const color = stripe >= 0 && stripe < 18 ? band : body;
    rect(c, color, 137 - r, j, 2 * r, 1);
    if (j % 6 === 0) {
      rect(c, '#54344736', 137 - r, j, 2 * r, 1);
      for (let x = 137 - r + (j % 12) + 6; x < 136 + r; x += 17) rect(c, '#54344734', x, j - 5, 1, 5);
    }
  }
  for (let j = y + 38; j < 646; j += 43) {
    disk(c, ink, 140, j, 5);
    rect(c, ink, 135, j, 10, 10);
    rect(c, amber, 137, j, 6, 8);
    rect(c, sun, 138, j, 2, 7);
    rect(c, umber, 133, j + 9, 13, 2);
  }
  drum(c, 137, 676, 41, 5, stone);
  disk(c, umber, 135, 654, 11);
  rect(c, umber, 124, 654, 22, 21);
  for (let x = 126; x < 145; x += 5) rect(c, timber[1], x, 652, 4, 22);
  for (const j of [657, 669]) rect(c, ink, 125, j, 20, 2);
  disk(c, honey, 141, 663, 2);
  drum(c, 137, y + 29, 29, 8, stone);
  drum(c, 137, y + 21, 38, 6);
  drum(c, 137, y + 14, 24, 30, brass);
  rect(c, gradient(c, 118, 38, ['#f59837', sun, '#fffecc', '#ffbb52']), 118, y - 15, 38, 27);
  for (let x = 117; x <= 157; x += 10) rect(c, umber, x, y - 16, 2, 29);
  for (let x = 100; x < 176; x += 9) rect(c, ink, x, y + 6, 2, 14);
  rect(c, ink, 99, y + 5, 76, 2);
  rect(c, honey, 99, y + 4, 76, 1);
  drum(c, 137, y - 16, 29, 3, stone);
  piece(
    c,
    gradient(c, 112, 50, red),
    108,
    y - 20,
    122,
    y - 29,
    131,
    y - 36,
    143,
    y - 36,
    153,
    y - 29,
    166,
    y - 20,
  );
  line(c, honey, 1.5, 110, y - 21, 123, y - 29, 132, y - 36);
  drum(c, 137, y - 35, 6, 4);
  drum(c, 137, y - 39, 2, 10);
  if (n === 3) for (const x of [74, 201]) lamp(c, x, 680);
}

function cargo(c, x, y, side) {
  disk(c, '#170e22ae', x + 8, y, side * 0.8, 5);
  const l = x - side / 2,
    r = x + side / 2,
    top = y - side * 0.8;
  piece(c, umber, r, top, r + 10, top - 6, r + 10, y - 6, r, y);
  piece(c, amber, l, top, l + 10, top - 6, r + 10, top - 6, r, top);
  piece(c, oak, l, top, r, top, r, y, l, y);
  for (let i = l + 3; i < r; i += 5) line(c, '#5f3526', 1, i, top + 1, i, y - 1);
  for (const path of [
    [l + 2, y - 2, r - 2, top + 2],
    [l + 2, top + 2, r - 2, y - 2],
    [l + 1, top, l + 1, y, r, y, r, top, l, top],
  ]) {
    line(c, umber, 5, ...path);
    line(c, honey, 2, ...path);
  }
}
function wharf(c, n) {
  rect(c, '#0217299e', 1518, 793, 154, 33);
  piece(c, umber, 1595, 575, 1663, 575, 1700, 765, 1623, 765);
  for (let j = 0; j < 19; j++) {
    const x = 1596 + j * 1.7;
    rect(c, j % 4 === 0 ? oak : '#904928', x, 575 + 10 * j, 68 + j, 9);
    rect(c, amber, x, 575 + 10 * j, 65 + j, 1);
  }
  line(c, umber, 8, 1596, 575, 1626, 752);
  line(c, honey, 2, 1594, 575, 1624, 752);
  for (let j = 0; j < 3; j++) post(c, 1598 + j * 11, 580 + j * 63);
  rect(c, umber, 1503, 769, 169, 40);
  for (let j = 0; j < 6; j++) {
    rect(c, j % 2 === 0 ? oak : '#8e4625', 1515 - j * 2, 747 + 8 * j, 169, 7);
    rect(c, j % 2 === 0 ? amber : '#c77731', 1515 - j * 2, 747 + 8 * j, 169, 1);
  }
  for (const x of [1511, 1584, 1657]) post(c, x, 795);
  cargo(c, 1541, 779, 36);
  cargo(c, 1582, 775, 29);
  drum(c, 1622, 778, 15, 34, timber);
  for (const j of [3, 14, 30]) drum(c, 1622, 778 - j, 16, 3);
  if (n > 1) {
    cargo(c, 1630, 622, 34);
    cargo(c, 1547, 745, 26);
    cargo(c, 1650, 735, 39);
    cargo(c, 1656, 697, 30);
    lamp(c, 1511, 767);
  }
  if (n > 2) {
    drum(c, 1645, 663, 24, 12, stone);
    drum(c, 1645, 652, 11, 112, timber);
    for (const j of [551, 567, 630, 646]) drum(c, 1645, j, 13, 5);
    for (const p of [
      [1645, 542, 1515, 572],
      [1645, 625, 1573, 559],
    ]) {
      line(c, ink, 13, ...p);
      line(c, oak, 10, ...p);
      line(c, honey, 2, ...p);
    }
    line(c, ink, 2, 1645, 519, 1517, 564);
    drum(c, 1645, 541, 4, 22);
    disk(c, ink, 1515, 570, 8);
    disk(c, honey, 1515, 570, 4);
    lamp(c, 1645, 503);
  }
}

function mill(c, n) {
  // Fit a steam boiler below the west window of the original workshop.
  disk(c, '#321622a5', 1290, 415, 63, 14);
  for (let i = n - 1; i >= 0; i--) {
    const x = 1251 + i * 34;
    line(c, ink, 10, x, 379, x, 331, 1234, 331, 1234, 257);
    line(c, oak, 7, x, 379, x, 331, 1234, 331, 1234, 257);
    line(c, honey, 2, x - 1, 379, x - 1, 329, 1233, 329, 1233, 257);
    drum(c, x, 419, 17, 54, brass);
    drum(c, x, 365, 10, 14, stone);
    for (const j of [411, 371]) drum(c, x, j, 18, 6, stone);
    disk(c, ink, x - 2, 383, 9);
    disk(c, sun, x - 2, 383, 7);
    line(c, redBrown, 1.5, x - 2, 384, x + 2, 379);
    rect(c, ink, x - 11, 395, 19, 9);
    for (let k = 0; k < 4; k++) rect(c, honey, x - 9 + k * 4, 397, 2, 5);
    for (let k = -1; k < 2; k++) {
      disk(c, ink, x + k * 10, 413, 1.5);
      disk(c, honey, x + k * 10, 412, 1);
    }
  }
  for (const y of [263, 310, 332]) drum(c, 1234, y, 7, 5);
}
function drydock(c, n) {
  for (const side of [-1, 1]) {
    const x = 303 + side * 95;
    disk(c, '#21122580', x + 10, 399, 28, 5);
    line(c, ink, 3, x - 4, 383, x + 7, 422);
    line(c, ink, 11, x, 384, x - 17, 426);
    line(c, steelColor, 8, x, 384, x - 17, 426);
    line(c, honey, 2, x - 3, 384, x - 20, 426);
    drum(c, x, 397, 13, 24, stone);
    drum(c, x, 399, 14, 4, stone);
    drum(c, x, 391, 13, 3);
    drum(c, x, 377, 14, 6);
    if (n > 1) {
      line(c, ink, 5, x, 389, x - side * 43, 335);
      line(c, amber, 3, x, 389, x - side * 43, 335);
      drum(c, x, 371, 6, 38, timber);
      lamp(c, x, 319);
    }
  }
}
function flywheel(c, x, y, r, t) {
  c.save();
  c.translate(x, y);
  c.rotate(t);
  disk(c, ink, 0, 0, r + 1);
  disk(c, brass[2], 0, 0, r);
  disk(c, honey, 0, 0, r - 1);
  disk(c, amber, 0, 0, r - 2);
  disk(c, ink, 0, 0, r - 6);
  disk(c, umber, 0, 0, r - 8);
  const count = r > 20 ? 24 : 12;
  for (let j = 0; j < count; j++) {
    c.rotate((2 * PI) / count);
    if (j % 3 === 0) {
      rect(c, oak, 0, -3, r - 2, 6);
      rect(c, amber, 0, -2, r - 2, 4);
      rect(c, honey, 0, -2, r - 2, 1);
      disk(c, umber, r - 4, 0, 1.5);
    }
    rect(c, brass[2], r - 1, -3, 5, 6);
    rect(c, honey, r, -3, 3, 2);
  }
  disk(c, ink, 0, 0, r * 0.32);
  disk(c, honey, 0, 0, r * 0.24);
  disk(c, oak, 0, 0, r * 0.2);
  disk(c, ink, 0, 0, r * 0.11);
  c.restore();
}
function motion(c, { beacon: n, wharf: w, mill: m, drydock: d }, t) {
  if (n) {
    const y = lightY(n);
    const ray = 0.23 + 0.66 * (0.5 + 0.5 * sin(t * 1.5));
    const light = gradient(c, 137, 313, ['#fff7be5e', '#ffcf6a30', '#ffd77500']);
    path(c, [137, y - 9, 450, y + 310 * ray - 58, 450, y + 310 * ray + 58, 137, y + 9]);
    c.fillStyle = light;
    c.fill();
    glow(c, 137, y, 45 + n * 11, 0.63 + 0.18 * sin(t * 4));
    if (n === 3) for (const x of [74, 201]) glow(c, x, 680, 43, 0.75);
    for (let i = 0; i < 44; i++) {
      const f = i / 44;
      const x = 133 + sin(t * 1.2 + i) * 32 * f + cos(i * 5) * 16;
      rect(c, i % 4 ? '#ffbc615e' : '#ffce8598', x, 740 + 113 * f, 3 + 12 * (1 - f), 1 + (i % 2));
    }
  }
  if (w > 1) {
    glow(c, 1511, 767, 48, 0.81);
    for (let i = 0; i < 24; i++) {
      const f = i / 24;
      rect(
        c,
        i % 3 ? '#ffbc613d' : '#ffce8563',
        1510 + cos(i * 4) * 19 + sin(i + 2 * t) * 8,
        819 + 60 * f,
        2 + (i % 8),
        2,
      );
    }
  }
  if (w === 3) {
    glow(c, 1645, 503, 42, 0.9);
    const y = 599 + sin(t * 0.9) * 9;
    line(c, ink, 2, 1515, 574, 1515, y);
    drum(c, 1515, y + 4, 5, 6);
    disk(c, ink, 1515, y + 8, 4);
  }
  if (m) {
    flywheel(c, 1445, 242, 33, t * 0.4 * m);
    if (m > 1) flywheel(c, 1394, 257, 14, -t * 0.8 * m);
    if (m === 3) flywheel(c, 1498, 257, 14, -t * 0.8 * m);
    glow(c, 1435, 353, 50 + 10 * m, 0.56 + 0.13 * sin(7 * t));
    for (let i = 0; i < m * 8; i++) {
      const f = (t * 0.57 + i * 0.158) % 1;
      const x = 1251 + (i % m) * 34 + f * 15 * sin(i * 2 + t);
      disk(c, 'rgba(253,218,184,' + 0.22 * (1 - f) + ')', x, 347 - f * 53, 3 + f * 8, 3 + f * 11);
    }
  }
  if (d) {
    const y = 316 + sin(t * 0.82) * 12;
    for (const x of [229, 300]) {
      line(c, ink, 3, 264, 278, 264, 293, x, y);
      line(c, amber, 1, 263, 278, 263, 293, x - 1, y);
    }
    for (let i = 0; i < d; i++) {
      const yy = y + i * 7;
      rect(c, ink, 217, yy, 98, 8);
      rect(c, oak, 218, yy, 96, 6);
      rect(c, honey, 218, yy, 96, 1);
      for (const x of [229, 300]) rect(c, ink, x, yy, 4, 7);
    }
    if (d > 1) for (const x of [208, 398]) glow(c, x, 319, 38, 0.82);
    if (d === 3) {
      const x = 321 + sin(t * 0.79) * 26;
      glow(c, x, 381, 24, 0.56 + 0.33 * sin(39 * t));
      for (let i = 0; i < 22; i++) {
        const f = (i * 0.618 + t * 2) % 1;
        rect(c, i % 2 ? sun : amber, x + sin(i * 8) * f * 27, 381 - 60 * f * (1 - f) + 24 * f * f, 2, 2);
      }
    }
  }
}
// Fine grain on the timber and masonry only. Keep it stable as the scene moves.
function patina(c, x, y, w, h) {
  c.save();
  c.globalCompositeOperation = 'source-atop';
  for (let i = 0; i < (w * h) / 17; i++) {
    const u = x + ((i * 61.7 + i * i * 1.32) % w),
      v = y + ((i * 119.3 + i * i * 0.864) % h);
    rect(c, i % 3 ? '#3a191820' : '#fff4cb30', u, v, 1 + (i % 4), 1);
  }
  c.restore();
}
let layer, key;
export function drawExpansions(ctx, levels, time) {
  const { beacon: b, wharf: w, mill: m, drydock: d } = levels;
  if (!b && !w && !m && !d) return;
  const next = b + 4 * w + 16 * m + 64 * d;
  if (next !== key) {
    layer ??= document.createElement('canvas');
    layer.width = 1672;
    layer.height = 941;
    const c = layer.getContext('2d');
    if (b) {
      beacon(c, b);
      patina(c, 46, 486, 175, 251);
    }
    if (w) {
      wharf(c, w);
      patina(c, 1500, 471, 172, 364);
    }
    if (m) {
      mill(c, m);
      patina(c, 1226, 256, 110, 172);
    }
    if (d) {
      drydock(c, d);
      patina(c, 186, 306, 228, 125);
    }
    key = next;
  }
  ctx.save();
  ctx.drawImage(layer, 0, 0);
  motion(ctx, levels, time);
  ctx.restore();
}
