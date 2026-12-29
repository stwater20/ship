import { fleet, types } from './engine.js?v=4';
import { drawDrone } from './drones.js';
const pi = Math.PI,
  sin = Math.sin,
  cos = Math.cos;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const mix = (x, y, t) => x + (y - x) * t;
const unit = (v) => clamp(v, 0, 1);
const hash = (i) => Math.abs(Math.sin(i * 67.443) * 8172) % 1;
const homes = [
  {
    height: 352,
    stacks: [
      [0.395, 0.47],
      [0.503, 0.43],
    ],
    guns: [
      [0.317, 0.645],
      [0.58, 0.68],
      [0.632, 0.665],
    ],
    main: [
      [0.779, 0.577],
      [0.86, 0.628],
    ],
  },
  {
    height: 372,
    stacks: [[0.423, 0.425]],
    guns: [
      [0.404, 0.632],
      [0.488, 0.583],
      [0.593, 0.645],
    ],
    main: [
      [0.764, 0.552],
      [0.852, 0.594],
    ],
  },
  {
    height: 406,
    stacks: [[0.392, 0.384]],
    guns: [
      [0.363, 0.613],
      [0.425, 0.575],
      [0.485, 0.61],
      [0.533, 0.522],
    ],
    main: [
      [0.72, 0.438],
      [0.84, 0.512],
    ],
  },
];
const factors = { scout: 1, dart: 0.98, swarm: 0.73, armor: 1.32, manta: 1.23, boss: 2.05 };
const lanes = [0.16, 0.8, 0.41, 0.94, 0.52];
function load(name) {
  const image = new Image();
  image.src = 'art/' + name + '.webp';
  return image;
}
export function createScene(canvas) {
  const ctx = canvas.getContext('2d', { alpha: false });
  const skies = ['sunset', 'storm', 'night'].map(load),
    ships = fleet.map((s) => load(s.id));
  const reduced = matchMedia('(prefers-reduced-motion:reduce)');
  let w, h, dpr, small, top, scale, deck, sw, sh, left, y, sea, skyWidth, skyLeft, mode, active;
  let time = 0,
    motion = 0;
  const effects = [],
    units = new Map();
  const gradients = new Map();
  const drawText = (text, x, y, size, fill, alpha = 1) => {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = fill;
    ctx.textAlign = 'center';
    ctx.font = 'italic 900 ' + size + 'px system-ui,sans-serif';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#0e233edb';
    ctx.strokeText(text, x, y);
    ctx.fillText(text, x, y);
    ctx.restore();
  };
  function glow(x, y, r, color, opacity = 1) {
    if (r < 0.25 || opacity <= 0) return;
    let light = gradients.get(color);
    if (!light) {
      const dot = document.createElement('canvas');
      dot.width = dot.height = 120;
      const brush = dot.getContext('2d');
      const grad = brush.createRadialGradient(60, 60, 1, 60, 60, 60);
      grad.addColorStop(0, color);
      grad.addColorStop(0.38, color + '91');
      grad.addColorStop(1, color + '00');
      brush.fillStyle = grad;
      brush.fillRect(0, 0, 120, 120);
      light = dot;
      gradients.set(color, dot);
    }
    const a = ctx.globalAlpha;
    ctx.globalAlpha = a * unit(opacity);
    ctx.drawImage(light, x - r, y - r, r * 2, r * 2);
    ctx.globalAlpha = a;
  }
  function line(x, y, u, v, tone, width) {
    ctx.beginPath();
    ctx.strokeStyle = tone;
    ctx.lineWidth = width;
    ctx.moveTo(x, y);
    ctx.lineTo(u, v);
    ctx.stroke();
  }
  function dot(x, y, r, tone) {
    ctx.beginPath();
    ctx.fillStyle = tone;
    ctx.arc(x, y, r, 0, pi * 2);
    ctx.fill();
  }
  function ring(x, y, r, tone, width) {
    ctx.strokeStyle = tone;
    ctx.beginPath();
    ctx.lineWidth = width;
    ctx.arc(x, y, r, 0, pi * 2);
    ctx.stroke();
  }
  function resize() {
    const box = canvas.getBoundingClientRect();
    w = Math.max(1, box.width);
    h = Math.max(1, box.height);
    dpr = Math.min(2, devicePixelRatio || 1, Math.sqrt(4400000 / (w * h)));
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    small = (w < 700 && h > 370) || (w < 950 && w / h < 1.05);
    top = Math.min(h * 0.39, small ? 132 : h < 360 ? 53 : 94);
    scale = clamp(Math.min(w / 1140, h / 530), 0.65, 1.48);
    skyWidth = Math.max(w, h * 2.16);
    skyLeft = (w - skyWidth) * 0.747;
    sea = h * 0.74;
    gradients.clear();
    effects.length = 0;
  }
  function water() {
    // Wind ripples, small reflected streaks and a path of sun glitter.
    const sun = skyLeft + skyWidth * [0.741, 0.76, 0.775][mode];
    for (let i = 0; i < 180; i++) {
      const t = hash(i + 10),
        z = t * t;
      const x = i % 2 ? sun + (hash(i + 78) - 0.5) * (0.035 + z * 0.26) * skyWidth : hash(i) * w;
      const dy = sea + (h - sea) * z;
      const flicker = sin(motion * (2.2 + hash(i) * 1.9) + i);
      if (flicker < -0.35) continue;
      const u = x + cos(motion * 0.85 + i) * z * 9;
      const len = (3 + hash(i + 34) * 20) * scale * (z + 0.28);
      ctx.globalAlpha = (flicker + 0.35) * 0.59;
      line(
        u,
        dy,
        u + len,
        dy - 1.7 * scale * z,
        i % 2 && mode !== 2 ? '#ffe392' : '#d9fbff',
        scale * (1 + z * 1.2),
      );
    }
    ctx.globalAlpha = 1;
  }
  function back(g) {
    const sky = skies[mode];
    if (sky.naturalWidth) ctx.drawImage(sky, skyLeft, 0, skyWidth, h);
    else {
      ctx.fillStyle = '#117ac3';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#16426a';
      ctx.fillRect(0, sea, w, h - sea);
    }
    const tone = g.stage % 5 === 0 ? '#3c19414d' : '';
    if (tone) {
      ctx.fillStyle = tone;
      ctx.fillRect(0, 0, w, h);
    }
    water();
    if (!reduced.matches && mode === 1) {
      ctx.globalAlpha = 0.19;
      for (let k = 0; k < 146; k++) {
        const q = (hash(k) + motion * (0.7 + hash(k + 400) * 0.61)) % 1;
        const a = (hash(k + 301) * 1.25 - q * 0.25) * w;
        line(a, q * h, a - 4, q * h + 10, '#bbf4ff', 0.95);
      }
      ctx.globalAlpha = 1;
    }
    if (g.boost > 0) glow(left + sw * 0.6, y - sh * 0.45, sw * 0.56, '#ffbc39', 0.34);
  }
  function smoke(x, y, size, power = 1) {
    for (let j = 0; j < 22; j++) {
      const k = (motion * 0.33 + j / 22) % 1;
      const u = x - size * k * (1 + 0.35 * k) + size * 0.045 * sin(10 * k + motion),
        v = y - size * (0.55 * k + 0.1 * sin(k * 2.8));
      glow(u, v, size * (0.107 + k * 0.33), '#354358', power * 0.62 * (1 - k) ** 1.5);
      if (j % 3 === 0)
        glow(u - size * 0.05, v - size * 0.1, size * (0.07 + k * 0.32), '#d2c2b2', 0.2 * (1 - k));
    }
  }
  const local = ([a, b]) => [left + sw * a, y - sh * (0.975 - b)];
  function foam() {
    ctx.save();
    ctx.translate(left, y);
    ctx.scale(sw / 800, sw / 800);
    ctx.lineCap = 'round';
    for (let row = 0; row < 5; row++) {
      const wide = row === 0;
      ctx.beginPath();
      const n = wide ? 150 : 105;
      for (let j = 0; j < n; j++) {
        const v = j / (n - 1);
        const pos = -74 + v * (row === 4 ? 750 : 866);
        const crest = sin(v * 126 + motion * 3 + row) * sin(v * 64 - motion * 2 + 0.8 * row);
        const swell = 1 + 11 * Math.exp(-((v - 0.965) ** 2) * 730) + 5 * Math.exp(-((v - 0.16) ** 2) * 130);
        const level = 2 + row * 2.65 + sin(v * 12 + motion + row) * 2 + crest * swell;
        ctx.lineTo(pos, level);
      }
      ctx.strokeStyle = ['#042649c9', '#4dd7f4b8', '#bae9fbc9', '#dfffff76', '#009fce6b'][row];
      ctx.lineWidth = wide ? 13 : 5 - row * 0.8;
      ctx.stroke();
    }
    for (let j = 0; j < 112; j++) {
      const phase = (hash(j + 6) + motion * (0.5 + 0.55 * hash(j))) % 1;
      const x = 775 - 47 * phase - 20 * hash(j + 14);
      const z = -4 * phase * (1 - phase) * (8 + hash(j) * 25) + 7;
      const f = j < 68;
      const px = f ? x : 190 * hash(j + 11) - phase * 105;
      const py = f ? z : z * 0.5 + 5 * hash(j + 22);
      ctx.globalAlpha = 0.84 * (1 - phase);
      line(px, py, px - 2 - 8 * hash(j + 22), py + phase * 4, '#d9faff', 1 + 3 * hash(j * 2));
    }
    for (let j = 0; j < 95; j++) {
      const p = (hash(j + 13) + motion * 0.09) % 1;
      const x = 780 - 900 * p,
        z = hash(j) * 18 + 2 * sin(p * 50 + motion);
      ctx.globalAlpha = 0.75 * (1 - z / 28);
      line(x, z, x + hash(j + 7) * 19, z - 1, '#cffbff', hash(j + 1) * 2 + 0.5);
    }
    ctx.restore();
  }
  function battleship(g) {
    for (const pt of deck.stacks) smoke(...local(pt), sw * 0.19);
    const hull = ships[g.ship];
    if (hull.naturalWidth) ctx.drawImage(hull, left, y - sh * 0.975, sw, sh);
    if (mode === 2) {
      for (const x of [0.13, 0.245, 0.33, 0.374, 0.442, 0.56, 0.64, 0.73, 0.78]) {
        const u = left + sw * x,
          v = y - sh * 0.212;
        glow(u, v, sw * 0.01, '#ffc34a', 0.54);
        dot(u, v, sw * 0.0018, '#ffda8f');
      }
    }
    foam();
    const target = g.enemies.find((e) => e.id === g.focus) || g.enemies[0];
    if (target) {
      const dest = position(target);
      for (const pt of deck.guns) {
        const [x, a] = local(pt),
          angle = Math.atan2(dest.y - a, dest.x - x);
        const len = sw * 0.027;
        line(x, a, x + cos(angle) * len, a + sin(angle) * len, '#091c31', sw * 0.0045);
        line(x, a - 1, x + cos(angle) * len, a - 1 + sin(angle) * len, '#b3a79a', sw * 0.0016);
        dot(x, a, sw * 0.006, '#314057');
      }
    }
    if (g.phase === 'repair' || g.hp < active * 0.28) {
      for (const pt of [deck.guns[0], deck.guns[2]]) {
        const [x, a] = local(pt);
        glow(x, a, sw * 0.052, '#ff7012', 0.85 + 0.15 * sin(motion * 12));
        smoke(x, a, sw * 0.22, 1.4);
      }
    }
  }
  function position(e) {
    const p = unit(e.age / types[e.kind].arrival),
      t = e.phase;
    const boss = e.kind === 'boss';
    const size =
      (small ? clamp(w * 0.141, 44, 73) : clamp(scale * 84, 50, 143)) * factors[e.kind] * (0.84 + p * 0.28);
    const bank = sin(t + motion * 1.48) * 0.1;
    const finish = [0.29, 0.53, 0.45, 0.69, 0.36][e.lane];
    const span = Math.max(40, sea - top - h * (small ? 0.19 : 0.14));
    const dest = boss ? 0.51 : finish;
    const origin = boss ? 0.82 : 0.89 - 0.23 * hash(e.id);
    const u = mix(origin, dest, Math.pow(p, 0.85));
    const dx = cos(t + motion * 0.78) * (boss ? 0.045 : 0.042) * w * (0.35 + 0.65 * p);
    const v = (boss ? 0.31 : lanes[e.lane]) * 0.86 + 0.04 + p * 0.06;
    const dy = sin(t + motion * 1.12) * span * (e.kind === 'manta' ? 0.13 : 0.061);
    const rowY = Math.max(top + size * 0.36, top + span * v + dy);
    // Keep the lower-right skill button clear on portrait touch screens.
    const reserve = small ? Math.min(92, w * 0.24) * unit((rowY + size * 0.45 - h * 0.43) / 42) : 0;
    return { x: clamp(u * w + dx, size * 0.53, w - size * 0.53 - reserve), y: rowY, size, bank };
  }
  function enemy(g, e, ghost = false) {
    const { x, y, size, bank } = position(e);
    const selected = !ghost && e.id === g.focus;
    if (!ghost) units.set(e.id, { x, y, size });
    if (['dart', 'manta', 'boss'].includes(e.kind)) {
      ctx.save();
      ctx.globalAlpha = 0.45;
      for (const n of [-1, 1]) {
        const a = x + size * 0.19,
          b = y + n * size * 0.087;
        const trail = ctx.createLinearGradient(a, b, a + size, b - size * 0.22);
        trail.addColorStop(0, '#ffe4c9');
        trail.addColorStop(1, '#fff0e200');
        line(a, b, a + size, b - size * 0.22, trail, size * 0.036);
      }
      ctx.restore();
    }
    const flash = effects.some(
      (f) => f.target?.id === e.id && f.type === 'shot' && time - f.start > 0.16 && time - f.start < 0.28,
    )
      ? 0.7
      : 0;
    drawDrone(ctx, e.kind, x, y, size, motion, bank, flash);
    if (ghost) return;
    if (selected) {
      const r = size * 0.57;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(motion * 0.7);
      for (let j = 0; j < 4; j++) {
        ctx.rotate(pi / 2);
        ctx.beginPath();
        ctx.strokeStyle = '#fff6b3';
        ctx.lineWidth = 2;
        ctx.arc(0, 0, r, -0.3, 0.3);
        ctx.stroke();
        line(r - 4, 0, r + 6, 0, '#ffe395', 2);
      }
      ctx.restore();
    }
    const boss = e.kind === 'boss';
    const width = size * (boss ? 0.87 : 0.65);
    const a = x - width / 2,
      b = y - size * (boss ? 0.46 : 0.4) - 4;
    const thickness = boss ? 7 : 4;
    ctx.fillStyle = '#101d37e0';
    ctx.beginPath();
    ctx.roundRect(a - 2, b - 2, width + 4, thickness + 4, 5);
    ctx.fill();
    ctx.fillStyle = boss ? '#ffac4b' : '#ff655b';
    ctx.beginPath();
    ctx.roundRect(a, b, (width * e.hp) / e.max, thickness, 4);
    ctx.fill();
    if (boss) drawText('空中母艦', x, b - 7, 14, '#ffe6a4');
  }
  function explosion(x, y, t, r, kill) {
    if (t >= 1 || t < 0) return;
    ctx.save();
    if (kill && !reduced.matches) {
      for (let j = 0; j < 11; j++) {
        const a = j * 2.37,
          v = (0.1 + 0.53 * hash(j + 25)) * r * Math.sqrt(t);
        glow(
          x + v * cos(a) - r * t * 0.33,
          y + sin(a) * v - r * t * 0.54,
          r * (0.21 + 0.36 * t),
          '#3f4250',
          (1 - t) * 0.9,
        );
      }
    }
    ctx.globalCompositeOperation = 'lighter';
    glow(x, y, r * (1.46 - t * 0.38), '#ff6821', 1 - t);
    if (kill) glow(x, y, r * 0.86, '#ffb13f', (1 - t) ** 2);
    if (!reduced.matches)
      for (let j = 0; j < (kill ? 24 : 9); j++) {
        const a = j * 2.37,
          dist = r * (0.21 + hash(j + 4) * 1.03) * (1 - (1 - t) ** 3);
        const u = cos(a) * dist,
          v = sin(a) * dist;
        ctx.globalAlpha = (1 - t) ** 1.26;
        line(
          x + u * 0.68,
          y + v * 0.68 + t * t * r * 0.37,
          x + u,
          y + v + t * t * r * 0.37,
          j % 3 ? '#ff9831' : '#fff8d0',
          r * (0.016 + hash(j + 1) * 0.04),
        );
      }
    ctx.globalAlpha = 1 - t;
    if (t < 0.52) dot(x, y, (0.52 - t) * r * 0.92, '#fff2b5');
    if (kill) ring(x, y, r * (0.4 + t), '#ff9649', 2 * scale);
    ctx.restore();
  }
  function shots(f) {
    const attack = f.type === 'attack',
      dt = time - f.start;
    const travel = attack ? 0.36 : 0.18;
    const size = f.size;
    const x = f.x,
      y = f.y,
      u = f.u,
      v = f.v;
    if (dt < travel) {
      if (f.loot) enemy(null, f.target, true);
      const a = unit(dt / travel),
        high = attack ? -12 * scale : 42 * scale;
      const point = (t) => [mix(x, u, t), mix(y, v, t) - 4 * high * t * (1 - t)];
      const [xx, yy] = point(a);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const trail = ctx.createLinearGradient(x, y, xx, yy);
      const hot = attack ? '#ff413a' : '#ff9415';
      trail.addColorStop(0, hot + '22');
      trail.addColorStop(0.69, hot + 'ac');
      trail.addColorStop(1, '#ffe390');
      ctx.beginPath();
      for (let j = 0; j <= 16; j++) ctx.lineTo(...point((a * j) / 16));
      ctx.lineWidth = scale * (attack ? 3 : 2.1);
      ctx.strokeStyle = trail;
      ctx.stroke();
      const [tx, ty] = point(Math.max(0, a - 0.13));
      line(tx, ty, xx, yy, hot, scale * 7);
      line(tx, ty, xx, yy, '#fff5c1', scale * 2.2);
      glow(xx, yy, scale * 16, hot);
      if (!attack) {
        const r = (f.special ? 58 : 34) * scale;
        glow(x, y, r, '#ff6a08', 1 - a);
        glow(x, y, r * 0.62, '#ffb33d', 1 - a);
        const dx = cos(Math.atan2(v - y, u - x)),
          dy = sin(Math.atan2(v - y, u - x));
        ctx.globalAlpha = 1 - a;
        line(x, y, x + dx * r * 0.76, y + dy * r * 0.76, '#ffba34', 5 * scale);
      }
      ctx.restore();
    } else {
      const t = dt - travel;
      explosion(u, v, t / (f.loot ? 0.81 : 0.39), size * (f.loot ? 0.78 : 0.42), !!f.loot);
      const alpha = unit(1 - t / 1.04);
      const s = clamp(scale, 0.86, 1.32);
      if (f.loot) drawText('+' + compact(f.loot), u, v - 18 - t * 48, 21 * s, '#ffdf65', alpha);
      else
        drawText(
          (attack ? '−' : '') + compact(f.dmg),
          u + size * 0.33,
          v - 15 - t * 50,
          (f.special ? 24 : 18) * s,
          attack ? '#ff8875' : f.special ? '#ffe063' : 'white',
          alpha,
        );
    }
  }
  function draw(g, maxHp) {
    deck = homes[g.ship];
    mode = [0, 1, 2, 1, 0, 0, 1, 2, 0, 2][(g.stage - 1) % 10];
    active = maxHp;
    time = g.time;
    motion = reduced.matches ? 0 : time;
    sw = Math.min(w * (small ? 0.924 : 0.594), h * 1.43) * (g.ship === 2 && !small ? 1.05 : 1);
    sh = (sw * deck.height) / 1254;
    left = Math.max(0.012 * w, (w - sw) * 0.112);
    y = (h < 415 ? h - 60 : h * 0.85) + sin(motion * 1.33) * 2.3 * scale;
    units.clear();
    ctx.lineCap = 'round';
    back(g);
    battleship(g);
    for (const e of g.enemies) enemy(g, e);
    for (let i = effects.length - 1; i >= 0; i--) {
      const f = effects[i];
      if (time - f.start > 1.55) {
        effects.splice(i, 1);
        continue;
      }
      shots(f);
    }
  }
  function event(f) {
    if (['start', 'ship'].includes(f.type)) {
      effects.length = 0;
      return;
    }
    if (!f.target || !deck) return;
    const foe = position(f.target);
    const attack = f.type === 'attack';
    const origin = attack
      ? [left + sw * (0.3 + hash(f.target.id) * 0.48), y - sh * 0.2]
      : local(f.special ? deck.main[effects.length % 2] : deck.guns[Math.floor(time * 100) % 3]);
    const [x, y1] = attack ? [foe.x, foe.y] : origin;
    const [u, v] = attack ? origin : [foe.x, foe.y];
    effects.push({ ...f, start: time, x, y: y1, u, v, size: attack ? 92 * scale : foe.size });
  }
  resize();
  return {
    resize,
    draw,
    event,
    select(x, y) {
      let distance = Infinity,
        id = 0;
      for (const [key, pos] of units) {
        const d = Math.hypot(pos.x - x, (pos.y - y) * 1.3);
        if (d <= Math.max(34, pos.size * 0.65) && d < distance) {
          id = key;
          distance = d;
        }
      }
      return id;
    },
  };
}
export function compact(n) {
  return n < 10000
    ? Math.round(n).toLocaleString('en-US')
    : n < 1e8
      ? (n / 1e4).toFixed(1) + '萬'
      : (n / 1e8).toFixed(1) + '億';
}
