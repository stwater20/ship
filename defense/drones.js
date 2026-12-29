// Original aircraft silhouettes, drawn in a 120-unit wide local frame.
// The nose points down and to the left. The caller supplies movement and banking.
const tau = Math.PI * 2;
const ink = '#0a1223',
  dark = '#142139',
  steel = '#2d415d',
  light = '#617a96';
const silver = '#a1b9cc',
  sun = '#ffdaa2',
  red = '#f44129',
  hot = '#ff9e39';

function path(g, p) {
  g.beginPath();
  g.moveTo(p[0], p[1]);
  for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]);
}
function panel(g, color, p, outline = 0) {
  path(g, p);
  g.closePath();
  if (outline) {
    g.strokeStyle = ink;
    g.lineWidth = outline;
    g.stroke();
  }
  g.fillStyle = color;
  g.fill();
}
function edge(g, color, w, p) {
  path(g, p);
  g.lineWidth = w;
  g.strokeStyle = color;
  g.stroke();
}
function oval(g, color, x, y, w, h = w) {
  g.beginPath();
  g.ellipse(x, y, w, h, 0, 0, tau);
  g.fillStyle = color;
  g.fill();
}
function glow(g, x, y, radius, white = false) {
  const grad = g.createRadialGradient(x, y, 0, x, y, radius);
  grad.addColorStop(0, white ? '#ffffff' : '#ffed86');
  grad.addColorStop(0.32, white ? '#fff9cccd' : '#ff4021cb');
  grad.addColorStop(1, white ? '#fff7c600' : '#fc210000');
  oval(g, grad, x, y, radius);
}
function optic(g, x, y, r, t) {
  oval(g, ink, x, y, r * 1.45, r * 1.2);
  oval(g, red, x, y, r, r * 0.86);
  glow(g, x, y, r * (2.6 + Math.sin(t * 5) * 0.25));
  oval(g, '#fff5b4', x, y, r * 0.49, r * 0.42);
  oval(g, '#fff', x - 0.22 * r, y - 0.23 * r, r * 0.23);
}
// Hot cores recede into translucent exhaust cones behind the engine nozzles.
function jet(g, x, y, r, t, angle = -0.32) {
  const len = r * (4.2 + 0.55 * Math.sin(t * 41 + x) + 0.25 * Math.sin(t * 64));
  g.save();
  g.translate(x, y);
  g.rotate(angle);
  panel(g, '#ff4b274d', [-r, -1.16 * r, len, 0, -r, 1.16 * r]);
  panel(g, '#ff6b29ed', [-r, -0.92 * r, 0.4 * len, -0.4 * r, 0.78 * len, 0, -r, 0.92 * r]);
  panel(g, '#fff6af', [-r, -0.8 * r, 0.46 * len, 0, -r, 0.8 * r]);
  g.restore();
}
function rotor(g, x, y, r, t) {
  g.save();
  g.translate(x, y);
  g.rotate(0.08);
  g.scale(1, 0.24);
  oval(g, '#10182f65', 0, 0, r);
  g.strokeStyle = '#222d47ac';
  g.lineWidth = 1.6;
  g.stroke();
  g.rotate(t * 47);
  for (let i = 0; i < 3; i++) {
    g.rotate(tau / 3);
    panel(g, '#182238bf', [0, -2, r, -4, r, 1, 0, 3]);
    edge(g, '#fdd9aaac', 2.5, [r - 3, -1, r - 1, -1]);
    g.beginPath();
    g.arc(0, 0, r - 1, -0.9, 0.02);
    g.strokeStyle = '#ffc78d8c';
    g.lineWidth = 2;
    g.stroke();
  }
  g.restore();
  oval(g, ink, x, y, 3, 2.2);
}
function scout(g, t) {
  // Far pair, landing skids, angular sensor body, then the near pair.
  for (const [x, y] of [
    [-20, -19],
    [41, -12],
    [-40, 4],
    [20, 14],
  ]) {
    edge(g, ink, 7, [0, 0, x, y + 5, x, y]);
    edge(g, light, 2, [0, -2, x, y + 3]);
    panel(g, dark, [x - 5, y, x + 5, y, x + 4, y + 10, x - 3, y + 9], 2);
    edge(g, hot, 2, [x - 4, y + 3, x + 4, y + 4]);
    rotor(g, x, y, 18, x < 0 ? t : -t);
  }
  edge(g, ink, 3, [-13, 5, -19, 16, -14, 18]);
  edge(g, ink, 3, [7, 10, 10, 22, 17, 20]);
  panel(g, dark, [-24, 0, -13, -10, 12, -9, 23, -4, 15, 9, -3, 14, -19, 10], 3);
  panel(g, light, [-24, 0, -13, -10, 12, -9, 23, -4, 10, 2, -9, 3]);
  panel(g, steel, [-9, 3, 10, 2, 23, -4, 15, 9, -3, 14]);
  panel(g, ink, [-19, -2, -10, -7, 8, -6, 2, -2]);
  panel(g, red, [-5, -9, 6, -9, -4, 1, -10, 1]);
  edge(g, sun, 1.6, [-11, -10, 12, -9, 22, -4]);
  edge(g, silver, 1.2, [18, 0, 9, 4, 3, 4]);
  optic(g, -10, 6, 6.8, t);
  edge(g, red, 2, [5, 8, 11, 6]);
}
function dart(g, t) {
  jet(g, 29, -10, 7, t);
  panel(g, dark, [-31, 10, -3, -31, 10, -34, 8, -13, 37, -16, 36, -4, 55, 13, 41, 16, -37, 23, -59, 19], 2.7);
  panel(g, steel, [-36, 11, -3, -31, 10, -34, -5, -6]);
  panel(g, light, [-33, 8, -3, -31, 8, -33, -9, -20]);
  panel(g, red, [-17, -13, -10, -23, 0, -25, -5, -18]);
  panel(g, ink, [5, -9, 17, -29, 25, -31, 22, -10]);
  edge(g, sun, 1.5, [5, -9, 17, -29, 24, -31]);
  panel(g, ink, [-57, 19, -28, 8, 20, -1, 55, 12, 29, 18, -33, 24]);
  panel(g, light, [-51, 18, 10, -4, 54, 12, 14, 10, -21, 19]);
  panel(g, steel, [-39, 21, 8, 7, 53, 12, 40, 15, -24, 23]);
  panel(g, red, [10, 9, 23, 9, 14, 18, 4, 19]);
  edge(g, silver, 1, [24, 12, 40, 13]);
  panel(g, dark, [-54, 18, -5, -6, 22, -16, 36, -13, 29, -5, -10, 11, -37, 20], 2);
  panel(g, light, [-53, 18, -5, -6, 22, -16, 32, -14, -3, 2]);
  panel(g, ink, [-36, 10, -17, -2, -3, -3, -7, 3]);
  edge(g, sun, 1.6, [-39, 11, -17, -2, -3, -3]);
  edge(g, red, 3.6, [-33, 10, -13, 3]);
  glow(g, -23, 7, 11);
  edge(g, '#fff2af', 1.4, [-28, 9, -20, 6]);
  edge(g, hot, 2, [5, 3, 21, -4]);
}
function turbine(g, x, y, r, t) {
  g.save();
  g.translate(x, y);
  g.rotate(0.23);
  g.scale(0.8, 1);
  oval(g, ink, 0, 0, r);
  oval(g, light, 0, 0, r * 0.88);
  oval(g, dark, 0, 0, r * 0.78);
  g.save();
  g.rotate(t * 15);
  for (let j = 0; j < 8; j++) {
    g.rotate(tau / 8);
    panel(g, steel, [0, 0, r * 0.7, 0, r * 0.67, r * 0.29]);
  }
  g.restore();
  optic(g, 0, 0, r * 0.48, t);
  g.restore();
}
function armor(g, t) {
  // Armoured freighter with two oversized nacelles.
  jet(g, -6, -22, 6, t);
  jet(g, 47, -2, 6, t);
  panel(g, steel, [-59, -4, -54, -19, -21, -30, -5, -26, 2, -10, -17, 3, -52, 8], 3);
  panel(g, light, [-56, -16, -25, -29, -9, -27, -40, -12]);
  edge(g, sun, 1.6, [-54, -19, -21, -30, -6, -26]);
  turbine(g, -46, -4, 14, t);
  panel(g, dark, [-36, 4, -17, -18, 12, -25, 28, -17, 34, 0, 9, 17, -19, 19], 3);
  panel(g, light, [-34, 1, -16, -18, 13, -25, 29, -15, -4, 3]);
  panel(g, steel, [-33, 0, -15, -16, 10, -8, -4, 4]);
  panel(g, ink, [-31, 2, -19, -8, -5, -5, -9, 7, -23, 11]);
  edge(g, red, 3.5, [-26, 2, -11, 0]);
  edge(g, sun, 1.5, [-16, -18, 13, -25, 27, -17]);
  panel(g, dark, [-17, -15, -7, -22, 8, -21, -1, -13]);
  edge(g, silver, 2, [-11, -16, -6, -19, 1, -19]);
  optic(g, -14, 13, 5.5, t);
  panel(g, dark, [-4, 17, 2, 3, 34, -12, 50, -9, 54, 7, 47, 15, 18, 29, 3, 28], 3);
  panel(g, steel, [6, 4, 32, -10, 50, -8, 54, 6, 22, 21]);
  panel(g, light, [4, 4, 34, -12, 51, -8, 18, 9]);
  edge(g, sun, 1.7, [4, 4, 34, -12, 50, -9]);
  panel(g, red, [24, -6, 32, -10, 42, -6, 46, 10, 39, 13, 35, -2]);
  for (let i = 0; i < 3; i++) edge(g, ink, 2.4, [23 + i * 4, 9 - i * 2, 24 + i * 4, 15 - i * 2]);
  turbine(g, 9, 16, 16, t);
}
function swarm(g, t) {
  jet(g, 28, -13, 7, t);
  panel(
    g,
    ink,
    [-47, 12, -58, 0, -47, -23, -12, -11, 12, -29, 41, -24, 45, -1, 57, 17, 32, 29, 5, 16, -38, 26],
    3,
  );
  panel(g, light, [-56, -2, -47, -22, -13, -10, -29, 1]);
  panel(g, hot, [-54, -5, -48, -19, -40, -16, -41, -5]);
  panel(g, steel, [-42, 6, -15, -12, 13, -29, 40, -23, 43, 0, -7, 17, -38, 22]);
  panel(g, light, [-40, 4, -12, -13, 13, -29, 41, -23, 2, -1]);
  panel(g, hot, [-20, -9, -10, -16, 14, -9, 20, 8, 10, 11, 5, -2]);
  edge(g, sun, 2.5, [-11, -15, 12, -29, 40, -24]);
  panel(g, ink, [-43, 7, -35, -5, -3, -5, 5, 10, -15, 22, -41, 21]);
  panel(g, light, [3, 12, 30, -4, 56, 15, 33, 23]);
  panel(g, hot, [15, 5, 24, 0, 46, 14, 38, 19]);
  optic(g, -23, 9, 11, t);
  panel(g, ink, [-37, 19, -54, 32, -20, 24]);
}
function manta(g, t) {
  jet(g, 3, -18, 4.2, t);
  jet(g, 29, -3, 4.2, t);
  // Broad swept crescent and deep trailing-edge cuts.
  panel(
    g,
    ink,
    [
      -58, -4, -37, -6, -18, -22, 2, -35, -6, -20, 12, -24, 6, -13, 32, -12, 22, -3, 41, -1, 31, 8, 58, 19,
      21, 20, -10, 13, -28, 21, -41, 9,
    ],
    2.4,
  );
  panel(g, '#504c71', [-57, -4, -37, -6, -18, -22, 1, -34, -14, -11, -3, -4, -37, 6]);
  panel(g, '#8984a5', [-57, -4, -37, -6, -18, -22, 1, -34, -28, -7, -34, -3]);
  panel(g, '#312f51', [-23, -6, 10, -23, 4, -12, 31, -11, 18, -2, 31, 9, -18, 11]);
  panel(g, '#514c75', [-35, 3, 2, -6, 31, 8, 56, 19, 20, 15]);
  panel(g, '#7f84a7', [-38, 4, -4, 1, 56, 19, 19, 15]);
  edge(g, sun, 1.5, [-54, -3, -37, -6, -18, -22, 0, -34]);
  edge(g, red, 3.2, [-29, -4, -19, -13, -13, -15]);
  edge(g, red, 3, [5, 7, 24, 12, 33, 16]);
  panel(g, ink, [-45, 1, -18, -4, 2, -12, -6, 1, -19, 9, -32, 9]);
  edge(g, silver, 1.4, [-45, 1, -18, -4, 2, -12]);
  edge(g, red, 3.2, [-43, 4, -29, 10, -16, 4]);
  glow(g, -30, 6, 13);
  edge(g, '#fff9ac', 1.7, [-35, 6, -29, 9, -24, 7]);
  edge(g, sun, 1.5, [-3, 1, 56, 19]);
  panel(g, '#433f60', [-33, 14, -26, 21, -19, 10]);
}
function boss(g, t) {
  // Flying carrier. The command tower rises between two stepped flight decks.
  for (const [x, y] of [
    [4, -16],
    [37, -12],
    [51, 4],
  ])
    jet(g, x, y, 5, t);
  function deck(x, y) {
    g.save();
    g.translate(x, y);
    panel(g, dark, [-30, 0, 9, -17, 27, -14, 30, -3, -5, 15, -25, 12], 2.4);
    panel(g, light, [-30, 0, 9, -17, 27, -14, -9, 4]);
    panel(g, steel, [-10, 4, 27, -14, 30, -4, -5, 12]);
    panel(g, ink, [-27, 0, 8, -15, 22, -13, -9, 2]);
    edge(g, sun, 1.1, [-29, 0, 9, -17, 27, -14]);
    for (let i = 0; i < 4; i++) {
      const u = i * 5;
      edge(g, silver, 0.85, [-12 + u, -4 - u * 0.44, -10 + u, -5 - u * 0.44]);
      edge(g, ink, 2, [10 + u, -3 - u * 0.5, 11 + u, 1 - u * 0.5]);
    }
    panel(g, red, [-6, -10, 0, -13, 19, -10, 12, -7]);
    edge(g, red, 1.8, [-3, 8, 7, 3]);
    turbine(g, -19, 6, 8, t);
    turbine(g, -7, 8, 7, t);
    g.restore();
  }
  deck(-28, -10);
  panel(g, dark, [-39, 5, -19, -13, 12, -23, 36, -16, 35, -1, 7, 22, -21, 21, -35, 16], 2);
  panel(g, light, [-39, 5, -19, -13, 12, -23, 36, -16, 1, 7, -21, 10]);
  panel(g, steel, [-39, 5, -19, -13, 3, -9, -20, 7]);
  panel(g, ink, [-27, 0, -11, -12, 10, -10, 9, 4, -12, 10]);
  edge(g, sun, 1.4, [-19, -13, 12, -23, 36, -16]);
  edge(g, red, 2, [-37, 6, -19, 10, -4, 7]);
  edge(g, hot, 1, [-34, 8, -20, 12]);
  panel(g, steel, [-13, -8, -8, -20, 1, -24, 13, -23, 18, -10, 3, -3], 2);
  panel(g, dark, [-17, -18, -19, -24, -7, -29, 15, -26, 17, -21, 4, -15], 2);
  panel(g, light, [-19, -24, -7, -29, 15, -26, 4, -21]);
  edge(g, sun, 1.2, [-18, -24, -7, -29, 14, -26]);
  edge(g, red, 2, [-16, -21, 3, -18, 12, -22]);
  edge(g, ink, 1.7, [-3, -27, -3, -38]);
  edge(g, ink, 1.6, [7, -26, 10, -35]);
  edge(g, ink, 1.4, [-10, -33, 5, -32]);
  oval(g, red, -3, -38, 1.7);
  for (let i = 0; i < 4; i++) edge(g, hot, 1.4, [-10 + i * 4, -10 + i * 0.55, -8 + i * 4, -9.7 + i * 0.55]);
  panel(g, steel, [-34, 9, -21, 1, -5, 5, 0, 17, -10, 28, -27, 26], 2);
  panel(g, ink, [-32, 11, -22, 4, -8, 7, -4, 18, -12, 26, -25, 24]);
  optic(g, -18, 15, 8.4, t);
  edge(g, sun, 1.5, [-29, 7, -21, 1, -6, 5]);
  deck(28, 10);
  panel(g, dark, [6, 21, 26, 24, 21, 30, 12, 34, 0, 30], 2);
  panel(g, steel, [5, 22, 25, 25, 18, 28, -1, 29]);
  optic(g, 9, 28, 3.4, t);
}
const kinds = { scout, dart, armor, swarm, manta, boss };

export function drawDrone(ctx, kind, x, y, width, time, bank = 0, flash = 0) {
  if (!(width > 0)) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(bank);
  ctx.scale(width / 120, width / 120);
  ctx.lineCap = ctx.lineJoin = 'round';
  const paint = Object.hasOwn(kinds, kind) ? kinds[kind] : scout;
  paint(ctx, time);
  if (flash > 0) {
    ctx.globalAlpha *= Math.min(1, flash);
    glow(ctx, -5, 0, 63, true);
  }
  ctx.restore();
}
