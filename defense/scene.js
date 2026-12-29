import { formation, isVehicle, drawVehicle, loadArt } from './formation.js?v=7';
import { fleet, types } from './engine.js?v=7';
import { drawDrone } from './drones.js?v=7';
import { refit } from './refit.js?v=7';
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
    loader: [0.191, 0.786],
    dish: [0.286, 0.17],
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
    loader: [0.181, 0.8],
    dish: [0.56, 0.065],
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
    loader: [0.145, 0.77],
    dish: [0.532, 0.064],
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
  {
    height: 408,
    line: 0.983,
    stacks: [[0.422, 0.542]],
    guns: [
      [0.307, 0.781],
      [0.484, 0.738],
      [0.656, 0.752],
    ],
    main: [
      [0.778, 0.62],
      [0.872, 0.669],
    ],
    loader: [0.198, 0.817],
    dish: [0.269, 0.24],
  },
  {
    height: 348,
    line: 0.98,
    stacks: [
      [0.387, 0.468],
      [0.496, 0.466],
    ],
    guns: [
      [0.301, 0.667],
      [0.442, 0.695],
      [0.65, 0.69],
    ],
    main: [
      [0.77, 0.56],
      [0.867, 0.606],
    ],
    loader: [0.196, 0.77],
    dish: [0.254, 0.109],
  },
  {
    height: 364,
    line: 0.978,
    stacks: [[0.401, 0.401]],
    guns: [
      [0.309, 0.643],
      [0.482, 0.566],
      [0.632, 0.665],
    ],
    main: [
      [0.77, 0.527],
      [0.884, 0.58],
    ],
    loader: [0.18, 0.763],
    dish: [0.25, 0.11],
  },
  {
    height: 418,
    line: 0.995,
    stacks: [
      [0.361, 0.564],
      [0.475, 0.543],
    ],
    guns: [
      [0.22, 0.72],
      [0.409, 0.697],
      [0.707, 0.75],
    ],
    main: [[0.9, 0.718]],
    loader: [0.117, 0.76],
    dish: [0.305, 0.66],
    mast: 0.543,
    radar: [0.619, 0.645],
    cells: [
      [0.777, 0.802],
      [0.269, 0.704],
    ],
  },
  {
    height: 406,
    line: 0.995,
    stacks: [
      [0.357, 0.515],
      [0.462, 0.512],
    ],
    guns: [
      [0.21, 0.693],
      [0.406, 0.685],
      [0.707, 0.71],
    ],
    main: [[0.914, 0.68]],
    loader: [0.122, 0.72],
    dish: [0.299, 0.64],
    mast: 0.559,
    radar: [0.625, 0.606],
    cells: [
      [0.778, 0.78],
      [0.25, 0.69],
    ],
  },
  {
    height: 414,
    line: 0.995,
    stacks: [
      [0.356, 0.544],
      [0.462, 0.544],
    ],
    guns: [
      [0.194, 0.711],
      [0.409, 0.681],
      [0.706, 0.715],
    ],
    main: [[0.908, 0.657]],
    loader: [0.117, 0.738],
    dish: [0.295, 0.657],
    mast: 0.576,
    radar: [0.613, 0.627],
    cells: [
      [0.773, 0.75],
      [0.259, 0.694],
    ],
  },
];
const factors = {
  fighter: 1.04,
  bomber: 1.36,
  boat: 1.18,
  sub: 1.31,
  scout: 1,
  dart: 0.98,
  swarm: 0.73,
  armor: 1.32,
  manta: 1.23,
  boss: 2.05,
  warden: 1.17,
  medic: 1.15,
  jammer: 1.22,
  splitter: 1.33,
  leviathan: 2.36,
};
const lanes = [0.16, 0.8, 0.41, 0.94, 0.52];
const load = loadArt;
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
  const view = formation(ctx, glow);
  let orbit = false;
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
    units.clear();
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
  const local = ([a, b]) => [left + sw * a, y - sh * ((deck.line ?? 0.975) - b)];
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
    for (const pt of deck.stacks)
      smoke(...local(pt), sw * (deck.cells?.length ? 0.09 : 0.19), deck.cells ? 0.29 : 1);
    const hull = ships[g.ship];
    if (hull.naturalWidth) ctx.drawImage(hull, left, y - sh * (deck.line ?? 0.975), sw, sh);
    if (mode === 2) {
      for (const x of [0.13, 0.245, 0.33, 0.374, 0.442, 0.56, 0.64, 0.73, 0.78]) {
        const u = left + sw * x,
          v = y - sh * 0.212;
        glow(u, v, sw * 0.01, '#ffc34a', 0.54);
        dot(u, v, sw * 0.0018, '#ffda8f');
      }
    }
    const target = g.enemies.find((e) => e.id === g.focus) || g.enemies[0];
    refit(ctx, g, deck, local, sw, motion, target && position(target), glow, effects, time);
    foam();
    if (g.phase === 'repair' || g.hp < active * 0.28) {
      for (const pt of [deck.guns[0], deck.guns[2]]) {
        const [x, a] = local(pt);
        glow(x, a, sw * 0.052, '#ff7012', 0.85 + 0.15 * sin(motion * 12));
        smoke(x, a, sw * 0.22, 1.4);
      }
    }
  }
  const position = (e) => units.get(e.id) ?? projected(e);
  function projected(e) {
    const p = unit(e.age / types[e.kind].arrival),
      t = e.phase;
    const boss = types[e.kind].boss;
    const size =
      (small ? clamp(w * 0.141, 44, 73) : clamp(scale * 84, 50, 143)) * factors[e.kind] * (0.84 + p * 0.28);
    if (orbit) return view.contact(e, p, size * (small ? 0.87 : 0.94));
    if (types[e.kind].water)
      return {
        x: w * (0.93 - 0.217 * p),
        y: h * (e.kind === 'sub' ? 0.84 : 0.757),
        size: size * 0.88,
        bank: pi,
      };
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
  // Push adjacent markers apart, then follow the result smoothly to avoid jumps on kills.
  function layout(g) {
    const items = g.enemies.map((e) => ({ e, ...projected(e), boss: types[e.kind].boss }));
    const prev = new Map(units);
    units.clear();
    const bound = (p) => {
      const r = p.size * 0.51;
      const low = small ? h * 0.69 : h * 0.77;
      const minY = top + r * 0.83 + (p.boss ? 18 : 1);
      p.y = clamp(p.y, minY, Math.max(minY, low - r * 0.49));
      const reserve = small ? Math.min(95, w * 0.24) * unit((p.y + r - h * 0.43) / 36) : 0;
      p.x = clamp(p.x, r + 4, w - r - reserve - 4);
    };
    const pts = items.filter((p) => orbit || !types[p.e.kind].water);
    for (let pass = 0; pass < 7; pass++) {
      for (const [i, a] of pts.entries()) {
        for (let j = i + 1; j < pts.length; j++) {
          const b = pts[j],
            dx = a.x - b.x || 0.1,
            dy = (a.y - b.y) * 1.12;
          const dist = Math.hypot(dx, dy),
            space = (a.size + b.size) * 0.51 + 6;
          if (dist >= space) continue;
          const move = ((space - dist) / dist) * 0.53;
          a.x += dx * move;
          b.x -= dx * move;
          a.y += dy * move;
          b.y -= dy * move;
        }
        bound(a);
      }
    }
    for (const p of items) {
      const old = prev.get(p.e.id);
      if (old) {
        const smooth = unit((time - old.time) * 11);
        p.x = mix(old.x, p.x, smooth);
        p.y = mix(old.y, p.y, smooth);
      }
      units.set(p.e.id, { x: p.x, y: p.y, size: p.size, bank: p.bank, time });
    }
  }
  function enemy(g, e, ghost = false, anchor) {
    const { x, y, size, bank } = anchor ?? position(e);
    const selected = !ghost && e.id === g.focus;

    if (!orbit && ['dart', 'manta', 'boss'].includes(e.kind)) {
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
      (f) =>
        f.target?.id === e.id &&
        f.type === 'shot' &&
        time - f.start > f.travel - 0.015 &&
        time - f.start < f.travel + 0.1,
    )
      ? 0.7
      : 0;
    if (isVehicle(e.kind))
      drawVehicle(ctx, e.kind, x, y, size, orbit ? bank : pi + sin(motion) * 0.06, motion, !orbit);
    else if (orbit) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(bank + pi);
      drawDrone(ctx, e.kind, 0, 0, size, motion, 0, flash);
      ctx.restore();
    } else drawDrone(ctx, e.kind, x, y, size, motion, bank, flash);
    if (ghost) return;
    if (e.shield > 0) {
      const fill = e.shield / Math.ceil(e.max * types[e.kind].shield);
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(1, 0.774);
      ring(0, 0, size * 0.54, '#b9f7ffbd', 1.3);
      dot(0, 0, size * 0.54, '#35b7ff29');
      ctx.rotate(motion * 0.52);
      ctx.beginPath();
      ctx.arc(0, 0, size * 0.54, 0, pi * 2 * fill);
      ctx.strokeStyle = '#49eaff';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.restore();
    }
    if (e.kind === 'jammer') {
      ctx.save();
      ctx.translate(x, y + size * 0.1);
      ctx.scale(1, 0.45);
      const t = (motion * 1.4) % 1;
      ctx.globalAlpha = (1 - t) * 0.82;
      ring(0, 0, size * (0.19 + t * 0.66), '#dd8aff', 3);
      ctx.restore();
    }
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
    const boss = types[e.kind].boss;
    const width = size * (boss ? 0.87 : 0.65);
    const a = x - width / 2,
      b = y - size * (types[e.kind].water ? 0.24 : boss ? 0.5 : 0.45) - 4;
    const thickness = boss ? 7 : 4;
    ctx.fillStyle = '#101d37e0';
    ctx.beginPath();
    ctx.roundRect(a - 2, b - 2, width + 4, thickness + 4, 5);
    ctx.fill();
    ctx.fillStyle = boss ? '#ffac4b' : '#ff655b';
    ctx.beginPath();
    ctx.roundRect(a, b, (width * e.hp) / e.max, thickness, 4);
    ctx.fill();
    if (boss) drawText(types[e.kind].name, x, b - 7, 14, '#ffe6a4');
  }
  function explosion(x, y, t, r, kill, big) {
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
    if ((kill || big) && !reduced.matches) {
      for (let j = 0; j < (kill ? 14 : 6); j++) {
        const a = j * 2.38,
          dist = (0.19 + 0.54 * hash(j + 43)) * r * Math.sqrt(t);
        const dx = x + cos(a) * dist,
          dy = y + sin(a) * dist - r * t * 0.22;
        const radius = r * (0.21 + hash(j + 8) * 0.24) * Math.pow(1 - t, 1.5);
        glow(dx, dy, radius * 2.1, '#ed4810', 1 - t);
        glow(dx, dy, radius * 1.25, '#ffbb27', unit(1 - t * 1.5));
        glow(dx + radius * 0.08, dy + radius * 0.08, radius * 0.6, '#fffbaf', unit(1 - t * 2));
      }
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(1, 0.42);
      ctx.globalAlpha = (1 - t) ** 2;
      ring(0, 0, r * (0.45 + 1.25 * Math.sqrt(t)), '#fff8d1', 3 * scale);
      ctx.restore();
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
  function muzzle(f, dt) {
    const { x, y, u, v, special } = f;
    const t = dt / 0.53,
      r = scale * (special ? 69 : 39);
    if (!reduced.matches) {
      for (let j = 0; j < 6; j++) {
        const a = Math.atan2(v - y, u - x) + (hash(j + 3) - 0.5) * 1.3;
        const d = r * (0.22 + t * (0.5 + hash(j) * 0.72));
        glow(
          x + d * cos(a) - r * 0.43 * t,
          y + d * sin(a) - r * 0.28 * t,
          r * (0.19 + 0.38 * t),
          '#d7ccd1',
          0.5 * (1 - t),
        );
      }
    }
    const life = unit(1 - dt / 0.19);
    if (!life) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.atan2(v - y, u - x));
    ctx.globalCompositeOperation = 'lighter';
    glow(0, 0, r * 1.35, '#ff7923', life * 0.86);
    glow(r * 0.27, 0, r * 0.6, '#ffcb35', life);
    ctx.globalAlpha = life;
    ctx.scale(r * life, r * life);
    for (const k of [1, 0.55]) {
      ctx.beginPath();
      ctx.fillStyle = k === 1 ? '#ff9a27' : '#ffffd6';
      for (const [i, z] of [
        1.7, 0.2, 0.59, 0.15, 0.66, 0.21, 0.55, 0.09, 0.18, 0.12, 0.5, 0.15, 0.79, 0.17, 0.53, 0.2,
      ].entries()) {
        const a = (i * pi) / 8;
        ctx.lineTo(cos(a) * z * k, sin(a) * z * k * 0.72);
      }
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
  function missile(f, p) {
    const { x, y, u, v } = f;
    const peak = Math.max(42, Math.min(y * 0.42, v - 64 * scale) - (f.missile % 3) * 32 * scale);
    // A vertical lift, then a smooth turn ending at the locked sprite.
    const point = (t) => {
      const q = 1 - t;
      return [
        x + (u - x) * t * t * (3 - 2 * t),
        y * q * q * q + 3 * t * q * q * peak + 3 * t * t * q * (peak - (v - peak) * 0.48) + t * t * t * v,
      ];
    };
    const [a, b] = point(p),
      [c, d] = point(Math.max(0, p - 0.02));
    ctx.save();
    ctx.translate(u, v);
    ctx.rotate(p * 1.6);
    ctx.globalAlpha = 0.9;
    for (let j = 0; j < 4; j++) {
      ctx.rotate(pi / 2);
      const r = f.size * (0.46 + 0.3 * (1 - p) ** 4);
      ctx.beginPath();
      ctx.arc(0, 0, r, -0.38, 0.38);
      ctx.lineWidth = 2 * scale;
      ctx.strokeStyle = '#98fbff';
      ctx.stroke();
      line(r - 5 * scale, 0, r + 7 * scale, 0, '#c9faff', 2 * scale);
    }
    ctx.restore();
    ctx.save();
    const ignition = unit(1 - p * 2);
    glow(x, y, 65 * scale, '#ffac38', ignition);
    if (!reduced.matches)
      for (let j = 0; j < 10; j++) {
        const sign = j % 2 ? 1 : -1;
        glow(
          x + sign * (p * 53 + 6) * scale * hash(j + 22),
          y - p * 62 * scale * hash(j + 52),
          scale * (9 + p * 22),
          '#f6decc',
          (1 - p) * 0.77,
        );
      }
    const trail = ctx.createLinearGradient(x, y, a, b);
    trail.addColorStop(0, '#cbf7ff21');
    trail.addColorStop(0.62, '#92dbffaa');
    trail.addColorStop(1, '#fff6cf');
    ctx.beginPath();
    for (let j = 0; j <= 32; j++) {
      const t = (j / 32) * p,
        [xx, yy] = point(t);
      ctx.lineTo(xx, yy);
      if (!reduced.matches && j % 2 === 0) glow(xx, yy, scale * (5 + 12 * (p - t)), '#c8eeff', 0.33);
    }
    ctx.lineWidth = 4.5 * scale;
    ctx.strokeStyle = trail;
    ctx.stroke();
    ctx.translate(a, b);
    ctx.rotate(Math.atan2(b - d, a - c));
    ctx.scale(scale, scale);
    glow(-9, 0, 24, '#51daff');
    glow(-12, 0, 17, '#ff8f24');
    line(-25, 0, -5, 0, '#ffb740', 4.5);
    line(-18, 0, -3, 0, '#fff8de', 2.5);
    line(-5, 0, 9, 0, '#0c395f', 5);
    line(-5, -0.5, 9, -0.5, '#f5fbff', 2.7);
    line(9, 0, 12, 0, '#ff8d32', 2);
    ctx.restore();
  }
  function shots(f) {
    const attack = f.type === 'attack',
      dt = time - f.start;
    const travel = f.travel;
    if (!attack && dt < travel && units.has(f.target.id)) {
      const point = units.get(f.target.id);
      f.u = point.x;
      f.v = point.y;
    }
    const size = f.size;
    const x = f.x,
      y = f.y,
      u = f.u,
      v = f.v;
    if (f.type === 'heal' || f.type === 'supply') {
      const t = dt / 0.68;
      if (t < 1) {
        ctx.save();
        ctx.globalAlpha = 1 - t;
        line(x, y, u, v, '#2decb899', 6 * scale);
        line(x, y, u, v, '#ddfffa', 1.6 * scale);
        glow(mix(x, u, t), mix(y, v, t), 21 * scale, '#38ffaf');
        ring(u, v, size * (0.3 + t * 0.25), '#59ffae', 2 * scale);
        ctx.restore();
      }
      return;
    }
    if (dt < travel && f.loot) enemy(null, f.target, true, { x: u, y: v, size, bank: f.bank });
    const sonar = f.weapon === 'sub' || f.weapon === 'aircraft';
    if (dt < 0) return;
    if (!attack && !sonar && f.missile < 0 && dt < 0.53) muzzle(f, dt);
    if (dt < travel && f.missile >= 0) {
      missile(f, dt / travel);
    } else if (dt < travel) {
      const a = unit(dt / travel),
        high = sonar || orbit ? 0 : attack ? -12 * scale : 42 * scale;
      const point = (t) => [mix(x, u, t), mix(y, v, t) - 4 * high * t * (1 - t)];
      const [xx, yy] = point(a);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const trail = ctx.createLinearGradient(x, y, xx, yy);
      const hot = sonar ? '#20cbf2' : attack ? '#ff413a' : '#ff9415';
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
      ctx.restore();
    } else {
      const t = dt - travel;
      const boss = types[f.target.kind].boss && f.loot;
      const big = f.special || f.missile >= 0;
      explosion(u, v, t / (f.loot ? 0.9 : 0.38), size * (f.loot ? 0.84 : big ? 0.55 : 0.36), !!f.loot, big);
      if (sonar && t < 0.86) {
        ctx.save();
        ctx.globalAlpha = 1 - t / 0.86;
        ring(u, v, size * (0.25 + t), '#80fcff', 2);
        ring(u, v, size * (0.12 + t * 0.72), '#a1f2ff', 1.4);
        ctx.restore();
      }
      if (boss && !reduced.matches) {
        for (let j = 1; j <= 4; j++)
          explosion(
            u + size * 0.38 * cos(j * 2.45),
            v + size * 0.23 * sin(j * 2.45),
            (t - j * 0.118) / 0.84,
            size * 0.57,
            true,
            true,
          );
      }
      const alpha = unit(1 - t / (f.loot ? 1.04 : 0.58));
      const s = clamp(scale, 0.86, 1.32);
      if (f.loot) drawText('+' + compact(f.loot), u, v - 18 - t * 48, 21 * s, '#ffdf65', alpha);
      else
        drawText(
          (attack ? '−' : '') + compact(f.dmg),
          u + size * 0.33,
          v - 15 - t * 50,
          (f.special ? 24 : 18) * s,
          attack ? '#ff8875' : f.absorbed || f.missile >= 0 ? '#89fbff' : f.special ? '#ffe063' : 'white',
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
    orbit = g.view === 'orbit';
    view.configure(g, { w, h, top, scale, motion, small, mode, time, effects, left, y, sw, sh });
    layout(g);
    ctx.lineCap = 'round';
    ctx.save();
    if (!reduced.matches) {
      const blast = effects.findLast(
        (f) => f.loot && types[f.target.kind].boss && time >= f.start + f.travel,
      );
      if (blast) {
        const t = time - blast.start - blast.travel;
        const amount = scale * 4 * unit(1 - t / 0.6);
        ctx.translate(amount * sin(t * 89), amount * cos(t * 132));
      }
    }
    if (orbit) view.water();
    else back(g);
    view.drawShips(units);
    if (!orbit) battleship(g);
    view.drawPlane();
    for (const e of g.enemies) enemy(g, e);
    for (let i = effects.length - 1; i >= 0; i--) {
      const f = effects[i];
      if (time - f.start > (f.travel || 0) + 1.55) {
        effects.splice(i, 1);
        continue;
      }
      if (f.type !== 'upgrade') shots(f);
    }
    ctx.restore();
  }
  function event(f) {
    if (['start', 'ship'].includes(f.type)) {
      units.clear();
      effects.length = 0;
      return;
    }
    if (!deck) return;
    if (f.type === 'upgrade') {
      const old = effects.findIndex((e) => e.type === 'upgrade');
      if (old !== -1) effects.splice(old, 1);
      effects.push({ ...f, start: time });
      return;
    }
    if (f.type === 'supply') {
      const [x, v0] = view.origin(f);
      const [u, v] = orbit ? view.center() : [left + sw * 0.56, y - sh * 0.3];
      effects.push({ ...f, start: time, x, y: v0, u, v, size: sw * 0.25 });
      return;
    }
    if (!f.target) return;
    const foe = position(f.target);
    const attack = f.type === 'attack';
    if (f.type === 'heal') {
      const from = position(f.from);
      effects.push({ ...f, start: time, x: from.x, y: from.y, u: foe.x, v: foe.y, size: foe.size });
      return;
    }
    const vls = f.missile >= 0 && deck.cells;
    let mount = -1;
    let origin = view.origin(f, foe);
    if (!origin) {
      if (attack) origin = [left + sw * (0.3 + hash(f.target.id) * 0.48), y - sh * 0.2];
      else if (vls) {
        origin = local(deck.cells[f.missile % deck.cells.length]);
        origin[0] += sw * (Math.floor(f.missile / 2) - 1) * 0.012;
      } else if (f.weapon === 'sub') origin = local([0.12, 0.84]);
      else if (f.weapon === 'main') origin = local(deck.main[f.target.id % deck.main.length]);
      else {
        // Critical hits still leave from a gun. Only their flash and damage differ.
        mount = (f.target.id + Math.floor(time * 13)) % deck.guns.length;
        origin = local(deck.guns[mount]);
        const angle = Math.atan2(foe.y - origin[1], foe.x - origin[0]);
        origin[0] += sw * 0.029 * cos(angle);
        origin[1] += sw * 0.029 * sin(angle);
      }
    }
    const [x, y1] = attack ? [foe.x, foe.y] : origin;
    const [u, v] = attack ? origin : [foe.x, foe.y];
    const travel = attack ? 0.36 : vls ? 0.73 : f.weapon === 'sub' ? 0.45 : 0.18;
    const delay = vls ? f.missile * 0.074 : 0;
    effects.push({
      ...f,
      start: time + delay,
      travel,
      mount,
      bank: foe.bank,
      x,
      y: y1,
      u,
      v,
      size: attack ? 92 * scale : foe.size,
    });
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
