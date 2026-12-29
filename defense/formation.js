// Local illustration coordinates. The centre of the DDG deck sits below the protruding mast.
import { fleet, types } from './engine.js?v=7';
const { cos, sin, PI, atan2 } = Math,
  tau = PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const mix = (a, b, t) => a + (b - a) * t;
const hash = (n) => Math.abs(sin(n * 759.1) * 4243) % 1;
const stations = [
  [0.142, 0.245, 0.682, 0.79],
  [0.145, 0.256, 0.679, 0.788],
  [0.219, 0.633, 0.76],
  [0.148, 0.231, 0.385, 0.514, 0.728, 0.809],
  [0.152, 0.25, 0.705, 0.798],
  [0.234, 0.636, 0.77],
  [0.812],
  [0.815],
  [0.807],
];
const art = new Map();
export function loadArt(name) {
  if (!art.has(name)) {
    const img = new Image();
    img.src = 'art/' + name + '.webp';
    art.set(name, img);
  }
  return art.get(name);
}
export function isVehicle(kind) {
  return ['sub', 'boat', 'bomber', 'fighter'].includes(kind);
}
function sprite(c, kind, width, ratio, cy = 0.5) {
  const img = loadArt(kind);
  if (img.naturalWidth) c.drawImage(img, -width * 0.5, -width * ratio * cy, width, width * ratio);
}
function stroke(c, x, y, u, v, color, width = 1) {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(u, v);
  c.stroke();
}
function arc(c, x, y, r, color, width = 1, start = 0, end = tau) {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.beginPath();
  c.arc(x, y, r, start, end);
  c.stroke();
}
export function drawVehicle(c, kind, x, y, size, angle, time, side = false) {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  const boat = kind === 'boat',
    under = kind === 'sub';
  if (under || boat) {
    if (side) c.scale(1, 0.88);
    if (under) {
      const t = (time * 0.66) % 1;
      c.globalAlpha = 0.94 - t * 0.7;
      arc(c, 0, 0, size * (0.25 + 0.48 * t), '#70faff', 1.7);
      c.globalAlpha = 0.78;
      arc(c, 0, 0, size * 0.52, '#68d5ff', 1);
    } else {
      for (const side of [-1, 1]) {
        for (let i = 0; i < 10; i++) {
          const q = (i * 0.1 + time * 1.6) % 1;
          c.globalAlpha = (1 - q) * 0.68;
          const u = size * (-0.37 - q * 0.6),
            v = side * size * (0.079 + q * 0.12);
          stroke(c, u, v, u - size * 0.13, v + size * 0.03 * side, '#d4fcff', size * (0.03 + q * 0.04));
        }
      }
      c.globalAlpha = 1;
    }
    sprite(c, kind, size, boat ? 0.36 : 0.29);
  } else {
    const bomber = kind === 'bomber';
    c.rotate(PI / 2);
    const ratio = bomber ? 0.7 : 0.95;
    sprite(c, kind, size, ratio);
    for (const dx of bomber ? [-0.14, 0.14] : [0]) {
      c.save();
      c.translate(dx * size, size * (bomber ? -0.22 : -0.44));
      c.scale(1, 0.23);
      c.globalAlpha = 0.69;
      arc(c, 0, 0, size * 0.14, '#eafcff86', 2);
      const t = time * 32;
      stroke(
        c,
        -size * 0.16 * cos(t),
        -size * 0.16 * sin(t),
        size * 0.16 * cos(t),
        size * 0.16 * sin(t),
        '#fff4bf',
        2,
      );
      c.restore();
    }
  }
  c.restore();
}
export function formation(ctx, glow) {
  const ocean = loadArt('ocean');
  let w, h, top, scale, motion, small, g, mode, time, effects, head, cx, cy, length, escort, plane, orbit;
  function configure(game, frame) {
    g = game;
    ({ w, h, top, scale, motion, small, mode, time, effects } = frame);
    orbit = g.view === 'orbit';
    head = (small ? -0.96 : -0.36) + 0.09 * sin(motion * 0.25);
    cx = w * (small ? 0.455 : 0.486);
    cy = (h + top) / 2 - h * 0.028;
    length = Math.min(w * (small ? 0.64 : 0.4), h * 0.81);
    const { left, y, sw, sh } = frame;
    if (orbit) escort = { x: cx - length * 0.29, y: cy - length * 0.245, size: length * 0.46 };
    else escort = { x: left + sw * 0.23, y: h * 0.765, size: sw * 0.49 };
    const t = motion * 0.45,
      lift = g.launched;
    const aft = orbit ? project(-0.39, 0) : [left + sw * 0.12, y - sh * 0.28];
    const patrol = orbit
      ? [cx + length * 0.68 * cos(t + PI), cy + Math.min(length * 0.4, h * 0.245) * sin(t + PI)]
      : [left + sw * (0.32 + 0.23 * cos(t)), y - sh * (1 + 0.22 * sin(t))];
    plane = {
      x: mix(aft[0], patrol[0], lift),
      y: mix(aft[1], patrol[1], lift),
      angle: orbit ? t - PI / 2 : sin(t) > 0.1 ? PI : 0,
      size: clamp(length * 0.2, 39, 122) * (0.54 + 0.46 * lift),
    };
  }
  function project(x, y) {
    return [cx + length * (x * cos(head) - y * sin(head)), cy + length * (x * sin(head) + y * cos(head))];
  }
  function contact(e, p, size) {
    const boss = types[e.kind].boss;
    const angle = head + (e.id - 1) * 2.4 + 0.25 * sin(e.phase + motion * 0.52) + p * 0.36;
    const range = (boss ? 0.88 : 1.03) - p * 0.32;
    const x = cx + w * 0.48 * cos(angle) * range;
    const y = cy + (h - top) * 0.49 * sin(angle) * range;
    return { x, y, size, bank: atan2(cy - y, cx - x) };
  }
  function water() {
    ctx.fillStyle = '#084470';
    ctx.fillRect(0, 0, w, h);
    if (ocean.naturalWidth) {
      ctx.save();
      const a = w + 32,
        b = h + 28;
      ctx.drawImage(ocean, -16 + sin(motion * 0.18) * 14, -14 + cos(motion * 0.25) * 10, a, b);
      ctx.restore();
    }
    if (mode) {
      ctx.fillStyle = mode === 1 ? '#031a2b45' : '#07092985';
      ctx.fillRect(0, 0, w, h);
    }
    for (let j = 0; j < 155; j++) {
      const q = hash(j + 94);
      const x = ((hash(j) + 10 - ((motion * 0.038) % 1)) % 1) * w;
      const y = ((hash(j + 80) + motion * 0.026) % 1) * h;
      ctx.globalAlpha = (0.14 + 0.13 * sin(motion * 2 + j)) * q;
      stroke(ctx, x, y, x + 4 + q * 19, y - 3, '#bbfaff', q * 1.9);
    }
    ctx.globalAlpha = 1;
    const r = Math.min(h * 0.335, w * 0.403);
    ctx.save();
    ctx.translate(cx, cy);
    arc(ctx, 0, 0, r, '#a6ecff26');
    arc(ctx, 0, 0, r * 0.72, '#a6ecff18');
    for (let i = 0; i < 72; i++) {
      ctx.rotate(PI / 36);
      stroke(ctx, r, 0, r - (i % 6 === 0 ? 8 : 3), 0, '#d0ffff51', 1);
    }
    ctx.rotate(motion * 0.74);
    for (let i = 0; i < 12; i++) {
      ctx.globalAlpha = 0.06 * (1 - i / 12);
      ctx.fillStyle = '#5fffff';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, r, -i * 0.041 - 0.042, -i * 0.041);
      ctx.fill();
    }
    ctx.restore();
  }
  function wake(l) {
    ctx.save();
    ctx.scale(l / 1000, l / 1000);
    for (const s of [-1, 1]) {
      for (let j = 0; j < 6; j++) {
        ctx.beginPath();
        for (let i = 0; i <= 140; i++) {
          const q = i / 140,
            x = 466 - 1340 * q;
          ctx.lineTo(
            x,
            s *
              (29 +
                34 * sin(q * 4.2) +
                q * (128 + j * 14) +
                (5 + 9 * q) * sin(q * 42 + motion * 4 + j) * sin(q * 72 - motion * 4) +
                5 * hash(i + j)),
          );
        }
        ctx.strokeStyle = ['#1cb7d658', '#88edff65', '#8eb4ea3a', '#d6faff50', '#c3faff4a', '#b0e2ff20'][j];
        ctx.lineWidth = 24 - j * 3;
        ctx.stroke();
      }
    }
    for (let j = 0; j < 174; j++) {
      const q = (hash(j) + motion * (0.37 + 0.28 * hash(j + 21))) % 1;
      const x = 465 - q * 1360;
      const v = (j % 2 ? 1 : -1) * (31 + q * (250 * hash(j + 8)) + 39 * sin(q * 3.6));
      ctx.globalAlpha = (1 - q) * 0.89;
      stroke(ctx, x, v, x - 25 * hash(j + 3), v + sin(j) * 8, '#eaffff', 2 + hash(j + 46) * 8);
      const p = hash(j + 703) - 0.5;
      ctx.globalAlpha = 0.143 * (1 - q);
      stroke(ctx, -432 - q * 730, p * (98 + 110 * q), -467 - q * 730, p * (98 + 110 * q), '#8fffff', 18);
    }
    ctx.restore();
  }
  function ship(i, x, y, l, main, aim) {
    const ship = fleet[i],
      ddg = !!ship.vls;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(head);
    wake(l);
    ctx.save();
    ctx.scale(1, 0.25);
    glow(0, 15, l * 0.6, '#001025', 0.95);
    ctx.restore();
    sprite(ctx, ship.id + '-air', l, ddg ? 0.212 : 0.204, ddg ? 0.64 : 0.5);
    if (main) {
      const [aa, loader, radar, armor, gun, secondary, asw] = g.levels;
      ctx.scale(l / 1000, l / 1000);
      const gold = ddg ? '#7afaff' : '#ffe18b';
      for (const s of [-1, 1]) {
        if (armor > 1) {
          const n = Math.min(12, 3 + Math.floor(armor / 2));
          for (let j = -n; j <= n; j++) {
            const dy = s * ((ddg ? 58 : 72) - Math.max(0, j - 6) * 3);
            stroke(ctx, j * 22, dy, j * 22 + 17, dy, '#09213e', 8);
            stroke(ctx, j * 22, dy, j * 22 + 17, dy, j % 5 ? '#a3b7c7' : gold, 5);
          }
        }
        if (asw > 1)
          for (let j = 0; j < Math.min(6, asw); j++)
            stroke(ctx, -388 + j * 11, s * 25, -392 + j * 11, s * 43, '#91eee8', 6);
        if (loader > 1)
          for (let j = 0; j < Math.min(7, loader); j++)
            stroke(ctx, -173 + j * 10, s * 38, -173 + j * 10, s * 51, '#f2c180', 6);
      }
      if (radar > 1 || ddg) {
        const r = 15 + Math.min(radar, 19);
        glow(68, 0, r * 1.8, '#00dafa', 0.71);
        arc(ctx, 68, 0, r, '#6ce7ff', 2);
        stroke(ctx, 68, 0, 68 + r * cos(motion * 3), r * sin(motion * 3), '#e7ffff', 4);
      }
      for (const t of mounts()) {
        const { x, y, key, level } = t;
        const last = effects.findLast((f) => f.turret === t.id && time - f.start < 0.73);
        const target = last ? { x: last.u, y: last.v } : aim;
        const [a, b] = project(x, y);
        const angle = target ? atan2(target.y - b, target.x - a) - head : x < 0 ? PI : 0;
        const main = key === 'main';
        const r = main ? 26 : 13;
        ctx.save();
        ctx.translate(x * 1000, y * 1000);
        ctx.rotate(angle);
        const barrels = Math.min(3, 1 + Number(level >= 2) + Number(level >= 7));
        for (let j = 0; j < barrels; j++) {
          const y = (j - (barrels - 1) * 0.5) * r * 0.46;
          const len = r * 2.69 - (last ? Math.max(0, 1 - (time - last.start) / 0.21) * 14 : 0);
          stroke(ctx, 0, y, len, y, '#081628', r * 0.43);
          stroke(ctx, 0, y - 1, len, y - 1, '#b5b9c1', r * 0.22);
          if (level >= 4) stroke(ctx, len - 8, y, len - 5, y, gold, r * 0.33);
        }
        const fill = ctx.createLinearGradient(0, -r, 0, r);
        fill.addColorStop(0, '#f1dcc2');
        fill.addColorStop(0.36, '#929caf');
        fill.addColorStop(1, '#253350');
        ctx.fillStyle = fill;
        ctx.beginPath();
        ctx.roundRect(-r, -r, r * 2.1, r * 2, r * 0.48);
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#15243d';
        ctx.stroke();
        if (level >= 2) stroke(ctx, -r * 0.55, -r * 0.7, -r * 0.55, r * 0.7, gold, r * 0.18);
        ctx.restore();
      }
      if (ddg)
        for (const x of [0.239, -0.267]) {
          const active = effects.some(
            (f) => f.missile >= 0 && time - f.start < 0.32 && (f.missile % 2 === 0) === x > 0,
          );
          for (let j = -2; j < 3; j++)
            stroke(ctx, x * 1000 - 13, j * 10, x * 1000 + 13, j * 10, active ? '#ffc776' : '#1f5672', 6);
        }
      if (effects.some((f) => f.type === 'upgrade' && time - f.start < 0.35))
        arc(ctx, 0, 0, 136, '#83e5ffbb', 4);
    } else glow(0, 0, l * 0.12, g.role === 'repair' ? '#5afed4' : '#ffd966', 0.66);
    ctx.restore();
  }
  function mounts() {
    const points = [];
    const add = (x, y, key, level) => points.push({ x, y, key, level, id: points.length });
    for (const x of stations[g.ship]) add(x - 0.5, 0, 'main', g.levels[4]);
    for (const s of [-1, 1]) {
      add(0.112, s * 0.05, 'gun', g.levels[0]);
      add(-0.064, s * 0.05, 'secondary', g.levels[5]);
    }
    return points;
  }
  function drawShips(units) {
    if (g.escort >= 0) {
      if (orbit) ship(g.escort, escort.x, escort.y, escort.size, false);
      else {
        const img = loadArt(fleet[g.escort].id),
          l = escort.size;
        if (img.naturalWidth) {
          ctx.save();
          ctx.globalAlpha = 0.82;
          ctx.drawImage(img, escort.x - l * 0.5, escort.y - l * 0.28, l, l * 0.28);
          ctx.restore();
        }
      }
    }
    if (orbit) ship(g.ship, cx, cy, length, true, units.get(g.focus) || units.values().next().value);
  }
  function drawPlane() {
    const { x, y, angle, size } = plane;
    const modern = fleet[g.ship].vls;
    ctx.save();
    ctx.translate(x, y);
    glow(0, size * 0.42, size * 0.58, '#04112a', 0.47);
    ctx.rotate(angle);
    if (modern) {
      sprite(ctx, 'helo', size, 0.345);
      ctx.translate(size * 0.13, 0);
      const r = size * 0.45;
      for (let j = 0; j < 4; j++) {
        const a = motion * 22 + (j * PI) / 2;
        arc(ctx, 0, 0, r * 0.63, '#eafaff24', r * 0.66, a - 0.88, a);
        stroke(ctx, 0, 0, r * cos(a), r * sin(a), '#081830bf', size * 0.036);
        stroke(ctx, r * 0.86 * cos(a), r * 0.86 * sin(a), r * cos(a), r * sin(a), '#ffe898cc', size * 0.03);
      }
    } else drawVehicle(ctx, 'scoutplane', 0, 0, size * 0.86, 0, motion);
    const green = '#62ffcf';
    for (let j = 0; j < Math.min(3, Math.ceil(g.levels[7] / 5)); j++)
      stroke(ctx, -size * 0.47 - j * 4, -3, -size * 0.47 - j * 4, 3, green, 1.8);
    ctx.restore();
  }
  function origin(f, foe) {
    if (f.type === 'supply') return [escort.x, escort.y];
    if (f.weapon === 'aircraft') return [plane.x, plane.y];
    if (f.weapon === 'escort') return [escort.x, escort.y];
    if (!orbit) return null;
    if (f.type === 'attack') return project((hash(f.target.id) - 0.5) * 0.65, 0);
    if (f.missile >= 0) return project(f.missile % 2 === 0 ? 0.239 : -0.267, ((f.missile % 4) - 1.5) * 0.018);
    if (f.weapon === 'sub') return project(-0.37, 0);
    const distance = (p) => {
      const [a, b] = project(p.x, p.y);
      return Math.hypot(foe.x - a, foe.y - b);
    };
    const t = mounts()
      .filter((t) => t.key === f.weapon)
      .sort((a, b) => distance(a) - distance(b))[0];
    if (!t) return [cx, cy];
    const [x, y] = project(t.x, t.y);
    const angle = atan2(foe.y - y, foe.x - x),
      l = length * (t.key === 'main' ? 0.07 : 0.035);
    f.turret = t.id;
    return [x + cos(angle) * l, y + sin(angle) * l];
  }
  return { configure, contact, water, drawShips, drawPlane, origin, center: () => [cx, cy] };
}
