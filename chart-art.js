// Chart effects sample the same clock and world positions as the duel.
// Sizes and offsets are in world units and follow the active chart zoom.
import { mulberry32 } from './geography.js';

const tau = Math.PI * 2;
const ink = '#0e2637',
  foam = '#ddffff',
  gold = '#ffc65f',
  coral = '#ff623c';
const sides = [-1, 1];
const smooth = (x) => x * x * (3 - 2 * x);
const clamp01 = (v) => Math.min(1, Math.max(0, v));

function circle(g, x, y, r, color) {
  g.fillStyle = color;
  g.beginPath();
  g.arc(x, y, r, 0, tau);
  g.fill();
}

function glow(g, x, y, radius, color) {
  const gradient = g.createRadialGradient(x, y, 0, x, y, radius);
  gradient.addColorStop(0, color);
  gradient.addColorStop(1, color + '00');
  g.fillStyle = gradient;
  g.fillRect(x - radius, y - radius, 2 * radius, 2 * radius);
}

function line(g, x, y, x1, y1, weight, color) {
  g.strokeStyle = color;
  g.lineWidth = weight;
  g.beginPath();
  g.moveTo(x, y);
  g.lineTo(x1, y1);
  g.stroke();
}

// Bake choppy highlights into a seamless transparent tile just once. The
// underlying daylight, night and storm gradients can change independently.
export function makeSea(g) {
  const rand = mulberry32(45071);
  const size = 384;
  const tile = document.createElement('canvas');
  tile.width = tile.height = size;
  const ctx = tile.getContext('2d');
  const pixels = ctx.createImageData(size, size);
  const relief = new Float32Array(size * size);
  for (const step of [64, 32, 16, 8, 4]) {
    const n = size / step;
    const grid = Float32Array.from({ length: n * n }, rand);
    // Wrap each octave independently so both the current and the wave
    // highlights line up at the edges even as the camera rotates.
    for (let y = 0; y < size; y++) {
      const v = (y / step) * 2,
        j = Math.floor(v),
        f = smooth(v - j);
      const row = (j % n) * n,
        next = ((j + 1) % n) * n;
      const drift = Math.sin((y * tau) / size) * 19 + Math.sin((y * tau * 11) / size) * 2;
      for (let x = 0; x < size; x++) {
        const u = (x + drift + size) / step,
          i = Math.floor(u),
          t = smooth(u - i);
        const a = i % n,
          b = (i + 1) % n;
        const top = grid[row + a] * (1 - t) + grid[row + b] * t;
        const bottom = grid[next + a] * (1 - t) + grid[next + b] * t;
        relief[y * size + x] += (top * (1 - f) + bottom * f - 0.5) * Math.sqrt(step);
      }
    }
  }
  for (let i = 0; i < relief.length; i++) {
    const slope = relief[i] - relief[(i + size) % relief.length];
    const luma = relief[i] * 2 + slope * 31;
    const p = i * 4;
    if (luma > 0) {
      pixels.data[p] = 135;
      pixels.data[p + 1] = 242;
      pixels.data[p + 2] = 255;
    } else pixels.data[p + 2] = 28;
    pixels.data[p + 3] = Math.min(75, Math.abs(luma));
  }
  ctx.putImageData(pixels, 0, 0);
  const pattern = g.createPattern(tile, 'repeat');
  const glints = Array.from({ length: 140 }, () => [rand(), rand(), rand() * tau]);
  return (cx, cy, width, height, scale, angle, boat, time, night, weather) => {
    const sky = g.createRadialGradient(
      cx * 0.68,
      height * 0.36,
      0,
      cx,
      height * 0.5,
      Math.hypot(cx, height * 0.5),
    );
    sky.addColorStop(0, night ? '#145875' : '#248da0');
    sky.addColorStop(0.52, night ? '#0c364f' : '#155979');
    sky.addColorStop(1, night ? '#061529' : '#0a2e4b');
    g.fillStyle = sky;
    g.fillRect(0, 0, width, height);
    g.save();
    g.translate(cx, cy);
    g.scale(scale, scale);
    g.rotate(angle);
    g.translate(-boat.x + time * 2, -boat.z + time * 3);
    const span = Math.hypot(width, height) / scale;
    g.globalAlpha = night ? 0.65 : 0.9;
    g.fillStyle = pattern;
    g.fillRect(boat.x - time * 2 - span, boat.z - time * 3 - span, span * 2, span * 2);
    g.restore();
    // Moonlight and sun-glitter are camera-relative, separate from the current.
    for (const [a, b, phase] of glints) {
      const u = (b + time * (weather ? 0.014 : 0.006)) % 1;
      const x = (0.22 + (a - 0.5) * (0.25 + u * 0.7) + Math.sin(u * 10) * 0.035) * width;
      const fade = Math.sin(phase + time * (3 + a)) ** 4;
      const y = u * height;
      g.globalAlpha = fade * (night ? 0.19 : 0.32) * Math.sin(Math.PI * u);
      line(g, x, y, x + fade * 10 + 2, y - 1, 1.3, foam);
    }
    g.globalAlpha = 1;
  };
}

const classes = {
  DD: { half: 5.2, size: 0.91, turrets: [-19, 16, 24] },
  CL: { half: 6.1, size: 1.0, turrets: [-22, -14, 15, 23] },
  BB: { half: 7.6, size: 1.15, turrets: [-21, -12, 16, 25] },
  CV: { half: 8.7, size: 1.18, turrets: [] },
};

// Preserve the standout deck layouts of the 3D miniatures at chart scale.
const decks = {
  akizuki: { ...classes.DD, turrets: [-21, -13, 15, 23], stacks: [4] },
  kuma: { ...classes.CL, turrets: [-19, 20], stacks: [0, 5, 10] },
  sendai: { ...classes.CL, turrets: [-19, 20], stacks: [-1, 3, 7, 11] },
  kongo: { ...classes.BB, stacks: [1, 8] },
  haruna: { ...classes.BB, stacks: [1, 8] },
  yamato: { ...classes.BB, turrets: [-21, -12, 18], triple: true },
  musashi: { ...classes.BB, turrets: [-21, -12, 18], triple: true },
};

function wake(g, b, half, time) {
  const speed = Math.abs(b.vF);
  if (speed < 0.1) return;
  const length = Math.min(165, speed * (b.boosting ? 7 : 5));
  const strength = Math.min(1, speed / 12);
  const bend = (b.yawRate || 0) * length * 1.8;
  g.save();
  if (b.vF < 0) g.rotate(Math.PI);
  g.lineCap = 'round';
  for (const side of sides) {
    const width = half * side;
    for (let i = 0; i < 3; i++) {
      g.beginPath();
      g.moveTo(0, -36);
      g.quadraticCurveTo(width * 0.83, -25, width + i * side, -9);
      g.quadraticCurveTo(
        width * 1.2 + side * i * 2,
        17,
        width * 1.5 + side * length * (0.19 + i * 0.04) + bend,
        22 + length,
      );
      const wash = g.createLinearGradient(0, -36, 0, 22 + length);
      wash.addColorStop(0, foam);
      wash.addColorStop(0.35, '#85ebf3a0');
      wash.addColorStop(1, '#73d8ff00');
      g.globalAlpha = strength * (i === 0 ? 0.94 : 0.25);
      g.strokeStyle = wash;
      g.lineWidth = 0.8 + 2 * i;
      g.stroke();
    }
    // Stern prop wash curves with the helm and reverses with the telegraph.
    const wash = g.createLinearGradient(0, 20, 0, 30 + length);
    wash.addColorStop(0, '#e0ffffca');
    wash.addColorStop(1, '#51e1ff00');
    g.beginPath();
    g.moveTo(width * 0.35, 23);
    g.quadraticCurveTo(width * 0.45, 30 + length * 0.5, width * 1.7 + bend, 30 + length);
    g.lineWidth = half;
    g.strokeStyle = wash;
    g.globalAlpha = strength;
    g.stroke();
    for (let i = 0; i < 48; i++) {
      const u = (time * (b.boosting ? 0.86 : 0.55) + i * 0.618) % 1;
      const spread = side * (0.5 + Math.sin(i * 41) * 0.38);
      const x = bend * u * u + (i % 3 ? width + spread * u * length * 0.34 : spread * half * (1 + u));
      const y = u * length + (i % 3 ? -16 : 28);
      g.globalAlpha = (1 - u) * strength * 0.76;
      line(g, x, y, x + side * (1 + u * 2), y + 1 + (i % 6), 0.6 + (i % 4) * 0.38, foam);
    }
  }
  g.restore();
}

// Use the same pair of finishes as the 3D miniatures, with fewer, wider
// bands so the motifs still read at tactical chart scale.
const indigo = { hull: '#142e59', deck: '#29457e', edge: '#ffd067', steel: '#4267a1' };
const frost = { hull: '#166681', deck: '#e1f5f7', edge: '#56b4bd', steel: '#9fd9e6' };

function deckInlay(g, half, finish) {
  // The caller leaves either the hull or the flight-deck outline current.
  g.save();
  g.clip();
  for (const side of sides) {
    const x = side * half;
    if (finish === indigo) {
      for (const offset of [0.68, 0.49]) {
        g.beginPath();
        g.moveTo(x * offset, -32);
        for (let y = -32; y < 32; y += 8) {
          const bend = offset + (y % 16 ? -0.25 : 0.25);
          g.bezierCurveTo(x * bend, y + 2, x * bend, y + 6, x * offset, y + 8);
        }
        g.strokeStyle = offset > 0.5 ? finish.edge : '#619dd3';
        g.lineWidth = offset > 0.5 ? 0.9 : 0.52;
        g.stroke();
      }
    } else {
      for (let y = -33; y < 31; y += 16) {
        line(g, x * 0.28, y, x * 1.12, y + 7, 4, finish.edge);
        line(g, x * 1.12, y + 7, x * 0.28, y + 16, 1.8, finish.hull);
      }
    }
  }
  g.restore();
}

function turret(g, y, yaw, type, triple, finish) {
  g.save();
  g.translate(0, y);
  g.rotate(yaw);
  const heavy = type === 'BB';
  const r = heavy ? 3.5 : 2.65;
  circle(g, 0, 0, r + 0.6, ink);
  circle(g, 0, 0, r - 0.15, finish?.edge ?? '#99afbf');
  g.fillStyle = finish?.steel ?? '#586d80';
  g.fillRect(-r * 0.86, -r * 0.72, r * 1.72, r * 1.38);
  line(g, -r * 0.9, -r * 0.6, r * 0.9, -r * 0.6, 1, foam);
  for (const x of triple ? [-1.7, 0, 1.7] : [-1, 1]) {
    line(g, x, -1, x, -3 * r, 1.6, ink);
    line(g, x - 0.22, -1, x - 0.22, -3 * r + 0.2, 0.8, '#fffbea');
  }
  g.restore();
}

function flightDeck(g, half, tint, finish) {
  g.fillStyle = finish?.edge ?? '#304253';
  g.fillRect(-half - 1, -30, half * 2 + 2, 60);
  g.fillStyle = finish === frost ? '#79a8b9' : (finish?.deck ?? '#af9068');
  g.fillRect(-half, -29, half * 2, 57);
  if (finish) {
    g.beginPath();
    g.rect(-half, -29, half * 2, 57);
    deckInlay(g, half, finish);
  }
  for (let x = -half; x < half; x += 2) line(g, x, -29, x, 28, 0.55, finish ? '#183c5b40' : '#674c3b8c');
  for (const side of sides) line(g, side * (half - 1), -28, side * (half - 1), 27, 0.9, foam);
  for (let y = -27; y <= 25; y += 5) line(g, 0, y, 0, y + 2, 0.85, foam);
  g.strokeStyle = finish?.edge ?? '#644738';
  g.lineWidth = 0.65;
  for (const y of [-20, -4, 15]) g.strokeRect(-4.6, y, 9.2, 7);
  for (let y = 14; y < 24; y += 2) line(g, -7, y, 7, y, 0.55, ink);
  for (let x = -7; x <= 7; x += 2) line(g, x, 25, x, 28, 1.1, foam);
  g.fillStyle = ink;
  g.fillRect(half - 2.5, -13, 5, 17);
  g.fillStyle = '#768e9f';
  g.fillRect(half - 2, -12, 4, 12);
  line(g, half - 2, -11, half + 2, -11, 2, tint);
  circle(g, half, -4, 1.6, ink);
}

export function drawVessel(g, spec, b, tint, time, target, hp = 100, finale = 0, livery = 'standard') {
  const finish = livery === 'indigo' ? indigo : livery === 'frost' ? frost : null;
  const type = spec.type;
  const { half, size, turrets, stacks, triple } = decks[spec.id] || classes[type];
  g.save();
  g.translate(b.x, b.z);
  g.rotate(Math.PI - b.yaw);
  g.scale(size, size);
  if (hp) wake(g, b, half, time);
  else {
    const fall = Math.max(0, Math.min(1, (finale - 0.3) / 2));
    g.globalAlpha = 1 - 0.85 * fall;
    g.scale(Math.cos(fall * 0.72), 1);
  }

  g.beginPath();
  g.moveTo(0, -36);
  g.bezierCurveTo(half, -24, half, -13, half, 1);
  g.quadraticCurveTo(half, 25, half * 0.57, 30);
  g.quadraticCurveTo(0, 33, -half * 0.57, 30);
  g.quadraticCurveTo(-half, 25, -half, 1);
  g.bezierCurveTo(-half, -13, -half, -24, 0, -36);
  g.closePath();
  g.save();
  g.shadowColor = '#001125df';
  g.shadowBlur = 5;
  g.shadowOffsetY = 3;
  g.strokeStyle = ink;
  g.lineWidth = 3.2;
  g.stroke();
  g.restore();
  const deck = g.createLinearGradient(-half, 0, half, 0);
  deck.addColorStop(0, finish?.hull ?? '#72899a');
  deck.addColorStop(0.24, finish?.deck ?? (type === 'DD' ? '#9eb3bb' : '#e5c59c'));
  deck.addColorStop(1, finish?.hull ?? (type === 'DD' ? '#607685' : '#93744f'));
  g.fillStyle = deck;
  g.fill();
  g.lineWidth = 1.2;
  g.strokeStyle = finish?.edge ?? '#e5f8f8';
  g.stroke();
  if (type === 'CV') {
    g.save();
    if (spec.id === 'akagi' || spec.id === 'hiryu') g.scale(-1, 1);
    flightDeck(g, half, tint, finish);
    g.restore();
  } else {
    if (finish) deckInlay(g, half, finish);
    const w = half * 0.62;
    g.fillStyle = ink;
    g.fillRect(-w, -9, 2 * w, 21);
    g.fillStyle = finish?.steel ?? '#7191a4';
    g.fillRect(-w, -8, 2 * w, 19);
    for (const side of sides) {
      for (let y = -9; y <= 10; y += 5) circle(g, side * (half - 1.5), y, 1.25, ink);
      line(g, side * 0.7, -31, side * 1.6, -26, 0.65, ink);
    }
    for (const y of stacks || (type === 'BB' ? [4] : [1, 8])) {
      const r = type === 'BB' ? 3.3 : stacks?.length > 2 ? 1.9 : 2.4;
      circle(g, 0, y, r, finish?.edge ?? '#c8dbe3');
      circle(g, 0, y, r - 0.75, '#142437');
    }
    if (triple) {
      // Scout on its stern catapult.
      line(g, -3, 26, 3, 26, 1.5, '#44675e');
      line(g, 0, 23, 0, 29, 1.5, ink);
      line(g, -1.5, 28, 1.5, 28, 1, '#44675e');
    }
    if (type === 'DD') {
      for (let y = 3.5; y < 6.5; y += 1.2) line(g, -2.7, y, 2.7, y, 0.7, ink);
    }
    const aim = target ? b.yaw - Math.atan2(target.x - b.x, target.z - b.z) : 0;
    for (const y of turrets) {
      const rest = y > 0 ? Math.PI : 0;
      // Avoid training barrels through the bridge when chasing bow-on.
      turret(g, y, target && canBear(aim, y) ? aim : rest, type, triple, finish);
    }
    g.fillStyle = '#324555';
    g.fillRect(-w, -9, w * 2, 6);
    line(g, -w, -8, w, -8, 1.3, tint);
    circle(g, 0, -5, 2.4, '#f0f2ea');
    circle(g, 0, -5, 1.5, ink);
    line(g, -half - 1, -5, half + 1, -5, 0.7, '#c8e0e2');
  }
  line(g, -half * 0.47, 29.4, half * 0.47, 29.4, 2, tint);
  g.beginPath();
  g.moveTo(-4, -40);
  g.lineTo(0, -45);
  g.lineTo(4, -40);
  g.strokeStyle = tint;
  g.lineWidth = 1.8;
  g.stroke();
  if (hp < 45) {
    const opacity = g.globalAlpha;
    for (let i = 0; i < 9; i++) {
      const u = (time * 0.82 + i / 9) % 1;
      g.globalAlpha = opacity * (1 - u) * 0.7;
      circle(g, Math.sin(u * 7) * 3 + u * 8, 8 + u * 28, 2 + u * 9, '#192133');
    }
    g.globalAlpha = opacity;
    glow(g, 0, 8, 10 + Math.sin(time * 23) * 2, coral);
    circle(g, 0, 8, 1.9, gold);
  }
  g.restore();
}

// A shot in the simulation is a single contact. Its shell group shares that
// contact time and damage, even if several turrets bear on the target.
export function drawSalvo(g, s, spec) {
  if (s.air) return;
  const { from, to, yaw, kind, special } = s;
  const { size, turrets } = decks[spec.id] || classes[kind];
  const bearing = Math.atan2(to.x - from.x, to.z - from.z);
  const u = clamp01(s.age / s.duration);
  const distance = Math.hypot(to.x - from.x, to.z - from.z);
  g.save();
  g.translate(from.x, from.z);
  g.rotate(Math.PI - bearing);
  g.lineCap = 'round';
  if (special === 'torpedo') {
    for (const side of [-1, 0, 1]) {
      g.save();
      g.translate(side * distance * 0.09 * u, -distance * u);
      g.rotate(side * 0.09);
      const length = Math.min(55, distance * u);
      const wash = g.createLinearGradient(0, 0, 0, length + 1);
      wash.addColorStop(0, foam);
      wash.addColorStop(1, '#6eedff00');
      for (const x of sides) line(g, 0, 0, x * length * 0.16, length, 2.2, wash);
      glow(g, 0, 0, 10, '#21faf9');
      line(g, 0, 2, 0, -6, 3, ink);
      line(g, 0, 2, 0, -6, 1, foam);
      for (let i = 0; i < 10; i++) {
        const v = (i / 10 + s.age * 3) % 1;
        g.globalAlpha = 1 - v;
        circle(g, Math.sin(i * 6.8) * v * 6, length * v, 0.78, foam);
      }
      g.restore();
    }
  } else {
    const bonus = special === 'heavy' || s.counter;
    const tint =
      s.sourceId === 'ally' ? '#8fdfff' : s.side === 'player' ? (s.counter ? '#46fbff' : gold) : coral;
    const angle = yaw - bearing;
    const barrel = kind === 'BB' ? 10.5 : 7.95;
    const count = special === 'heavy' ? 3 : s.broadside || kind === 'DD' ? 2 : 1;
    let n = 0;
    for (const y of turrets) {
      if (!canBear(angle, y)) continue;
      const x0 = size * y * Math.sin(angle),
        y0 = size * (y * Math.cos(angle) - barrel);
      if (s.age < 0.6) {
        const smoke = s.age / 0.6;
        g.globalAlpha = (1 - smoke) * 0.62;
        for (let i = 0; i < 5; i++) {
          const spread = (i - 2) * 4 * smoke;
          circle(g, x0 + spread, y0 - (18 + Math.cos(i * 5) * 6) * smoke, 3 + smoke * 5, '#d8e3e6');
        }
        g.globalAlpha = 1;
      }
      const muzzle = clamp01(1 - s.age / 0.26);
      if (muzzle > 0) {
        g.globalAlpha = muzzle;
        glow(g, x0, y0, bonus ? 22 : 14, tint);
        line(g, x0, y0, x0, y0 - 10 * muzzle, 3.4, '#fffee2');
        g.globalAlpha = 1;
      }
      for (let i = 0; i < count; i++) {
        const side = n++ % 2 ? -1 : 1;
        const spread = ((n % 4) + 1) * side;
        // Slightly stagger the trajectories but land all shells together.
        const point = (v) => {
          const arc = 4 * v * (1 - v);
          const x = x0 * (1 - v) + spread * (2 + arc * 2.9) * v;
          const y = y0 * (1 - v) - distance * v + arc * spread * 4;
          return [x, y];
        };
        const [x, y] = point(u);
        const [tx, ty] = point(Math.max(0, u - 0.24));
        const trail = g.createLinearGradient(x, y, tx, ty);
        trail.addColorStop(0, tint);
        trail.addColorStop(1, tint + '00');
        line(g, tx, ty, x, y, bonus ? 3.5 : 2.4, trail);
        glow(g, x, y, bonus ? 10 : 7, tint);
        const [px, py] = point(Math.max(0, u - 0.05));
        line(g, px, py, x, y, bonus ? 2.1 : 1.6, '#fffdea');
      }
    }
  }
  g.restore();
}

function canBear(angle, y) {
  return Math.cos(angle) * (y < 0 ? 1 : -1) > Math.cos(2.45);
}

export function drawImpact(g, event, age) {
  const miss = event.type === 'miss';
  const u = age / (miss ? 0.87 : 1.15);
  if (u >= 1) return;
  const power = 1 - (1 - u) ** 3;
  const heavy = event.special === 'heavy' || event.special === 'wing';
  const intensity = heavy ? 1.4 : event.special === 'rapid' ? 0.72 : 1;
  g.save();
  g.translate(event.x, event.z);
  g.scale(intensity, intensity);
  g.lineCap = 'round';
  for (let i = 0; i < 2; i++) {
    g.beginPath();
    g.arc(0, 0, (43 + i * 12) * power, 0, tau);
    g.lineWidth = (i ? 0.85 : 2.4) * (1 - u);
    g.globalAlpha = (1 - u) * (i ? 0.4 : 0.76);
    g.strokeStyle = miss ? foam : '#ffda9f';
    g.stroke();
  }
  for (let i = 0; i < 12; i++) {
    const a = i * 2.4;
    const r = (7 + (i % 5) * 4) * power;
    const x = Math.cos(a) * r + u * 8;
    const y = Math.sin(a) * r - u * 17;
    g.globalAlpha = (1 - u) * 0.63;
    circle(g, x, y, 3 + power * 8, miss ? '#bbfaff' : '#192738');
    if (!miss && u < 0.52) {
      g.globalAlpha = 1 - u / 0.52;
      circle(g, x, y, 2 + power * 7, i % 2 ? coral : '#ff9425');
    }
  }
  g.globalAlpha = (1 - u) ** 2;
  glow(g, 0, 0, 46, miss ? '#76edff' : '#ffbf32');
  if (!miss) glow(g, 0, 0, 29, '#fffbe0');
  for (let i = 0; i < 32; i++) {
    const a = i * 2.4;
    const radius = (14 + (i % 7) * 6) * power;
    const x = Math.cos(a) * radius,
      y = Math.sin(a) * radius;
    g.globalAlpha = ((1 - u) * ((i % 4) + 2)) / 5;
    line(
      g,
      x,
      y,
      x * (0.58 + 0.4 * u),
      y * (0.58 + 0.4 * u),
      miss ? 1.9 : 1.1,
      miss ? foam : i % 3 ? '#ffb237' : '#ffffcc',
    );
  }
  g.restore();
}

// Incoming reticle follows the enemy's shot. Brightening in the final
// window puts the dodge cue over the water as well as in the HUD.
export function drawWarning(g, match, b) {
  const remaining = match.incoming;
  if (match.result || (remaining == null && !match.dodgeLeft)) return;
  const dodging = match.dodgeLeft > 0;
  const ready = !match.dodgeCooldown && b.nitro > 0.02 && remaining <= 0.55;
  const color = dodging ? '#53f1f8' : ready ? '#ffe6ac' : '#ff765b';
  const r = 45 + (dodging ? 25 * (1 - match.dodgeLeft / 0.55) : 24 * clamp01(remaining));
  g.save();
  g.translate(b.x, b.z);
  g.globalAlpha = dodging ? clamp01(match.dodgeLeft * 2) : ready ? 1 : 0.65;
  g.lineWidth = ready ? 2.4 : 1.6;
  g.strokeStyle = color;
  for (let i = 0; i < 4; i++) {
    g.rotate(tau / 4);
    g.beginPath();
    g.arc(0, 0, r, -0.57, 0.57);
    g.stroke();
    line(g, r - 4, 0, r + 4, 0, 1.5, color);
  }
  g.restore();
}

// Use the bearing between formations, independent of the currently selected
// enemy. Switching targets must not spin the chart or move a second tap.
export function createEscortView(match, player) {
  const { ally, enemies } = match;
  const units = [ally, ...enemies];
  const fleet = { player: { boat: player, spec: match.playerSpec } };
  for (const unit of units) fleet[unit.id] = unit;
  const lost = new Map();
  let previous = 0,
    heading,
    camera;

  function frame(width, top, bottom, zoom, time) {
    const active = [player];
    let dx = 0,
      dz = 0,
      enemiesLeft = 0;
    for (const unit of units) {
      if (!unit.hp) {
        if (!lost.has(unit)) lost.set(unit, time);
        // Ease a wreck out of the camera bounds after its sinking animation.
        const weight = 1 - smooth(clamp01(time - lost.get(unit) - 2.3));
        if (weight)
          active.push({
            x: player.x + (unit.boat.x - player.x) * weight,
            z: player.z + (unit.boat.z - player.z) * weight,
          });
        continue;
      }
      active.push(unit.boat);
      if (unit === ally) continue;
      const origin = ally.hp ? 0.5 : 0;
      dx += unit.boat.x - player.x - origin * (ally.boat.x - player.x);
      dz += unit.boat.z - player.z - origin * (ally.boat.z - player.z);
      enemiesLeft++;
    }
    const bearing = Math.atan2(dx, dz) - Math.PI;
    if (heading == null) heading = bearing;
    const dt = time - previous;
    previous = time;
    if (enemiesLeft && Math.hypot(dx, dz) > 25) {
      const delta = bearing - heading;
      heading += Math.atan2(Math.sin(delta), Math.cos(delta)) * (1 - Math.exp(-2.6 * dt));
    }
    // In letterbox views use the long axis for the longest separation.
    const angle = heading + (width > 2.45 * (bottom - top) ? Math.PI / 2 : 0);
    const co = Math.cos(angle),
      si = Math.sin(angle);
    let minX = 0,
      maxX = 0,
      minY = 0,
      maxY = 0;
    for (const boat of active) {
      const x = (boat.x - player.x) * co - (boat.z - player.z) * si;
      const y = (boat.x - player.x) * si + (boat.z - player.z) * co;
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    }
    // Reserve a fixed number of CSS pixels for labels at every zoom.
    const pad = [136, 108, 224][zoom];
    const label = 32;
    const scale = Math.min(
      [2.1, 2.85, 1.25][zoom],
      (width - 40) / (maxX - minX + pad),
      Math.max(60, bottom - top - label) / (maxY - minY + pad),
    );
    camera = {
      angle,
      scale,
      co,
      si,
      cx: (width - (minX + maxX) * scale) / 2,
      cy: (top + bottom + label - (minY + maxY) * scale) / 2,
    };
    return camera;
  }

  function screen(boat) {
    const { cx, cy, scale, co, si } = camera;
    const x = boat.x - player.x,
      z = boat.z - player.z;
    return { x: cx + (x * co - z * si) * scale, y: cy + (x * si + z * co) * scale };
  }

  function marker(boat) {
    const { x, y } = screen(boat);
    const extent = 12 + 38 * Math.abs(Math.cos(boat.yaw - camera.angle));
    return { x, y: y - extent * camera.scale - 6 };
  }

  // Distance to the projected keel, instead of an oversized circle, keeps
  // two ships sailing abreast separately selectable even on a phone.
  function pick(x, y) {
    if (!camera) return -1;
    let index = -1;
    let nearest = Math.max(20, 15 * camera.scale);
    for (let i = 0; i < enemies.length; i++) {
      const { boat, hp } = enemies[i];
      if (!hp) continue;
      const center = screen(boat);
      const dx = x - center.x,
        dy = y - center.y;
      const yaw = boat.yaw - camera.angle;
      const side = dx * Math.cos(yaw) - dy * Math.sin(yaw);
      const along = dx * Math.sin(yaw) + dy * Math.cos(yaw);
      const d = Math.hypot(side, Math.max(0, Math.abs(along) - 29 * camera.scale));
      if (d < nearest) {
        nearest = d;
        index = i;
      }
    }
    return index;
  }

  function draw(g, time) {
    const focus = match.order === 'focus';
    const target = match.rival;
    if (!match.result) {
      g.save();
      g.globalAlpha = 0.6;
      g.setLineDash([2, 6]);
      g.lineDashOffset = -time * 10;
      if (ally.hp && focus) line(g, ally.boat.x, ally.boat.z, target.x, target.z, 1.25, '#68dbff');
      const threat = match.shots.some((s) => s.targetId === 'ally' && !s.cover);
      if (ally.hp && (!focus || threat)) {
        g.setLineDash(focus ? [4, 4] : [16, 3]);
        g.beginPath();
        g.ellipse(ally.boat.x, ally.boat.z, 24, 46, Math.PI - ally.boat.yaw, 0, tau);
        g.strokeStyle = focus ? coral : '#78f2ff';
        g.lineWidth = threat ? 2.7 : 1.6;
        g.stroke();
      }
      g.setLineDash([8, 10]);
      line(
        g,
        player.x,
        player.z,
        target.x,
        target.z,
        1.1,
        match.cover && match.playerSpec.type !== 'CV' ? coral : gold,
      );
      g.restore();
      // Four short gilded arcs frame the active enemy. The player warning
      // deliberately keeps its own red/white timing indicator.
      g.save();
      g.translate(target.x, target.z);
      g.strokeStyle = gold;
      g.lineWidth = 2.1;
      const radius = 43 + 1.6 * Math.sin(time * 3.5);
      for (let i = 0; i < 4; i++) {
        g.rotate(Math.PI / 2);
        g.beginPath();
        g.arc(0, 0, radius, 0.48, 1.09);
        g.stroke();
      }
      g.restore();
    }
    for (const unit of units) {
      const age = unit.hp ? 0 : time - lost.get(unit);
      if (age >= 2.3) continue;
      const aim = fleet[unit.targetId]?.boat;
      drawVessel(
        g,
        unit.spec,
        unit.boat,
        unit === ally ? '#70ceff' : '#ff7961',
        time,
        aim,
        (unit.hp * 100) / unit.maxHP,
        age,
      );
    }
  }

  return { frame, marker, pick, draw, spec: (id) => fleet[id].spec };
}
