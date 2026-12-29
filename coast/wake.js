// Screen-space water effects for the illustrated chart. Distances are in
// CSS pixels except for the short trail of map positions stored per vessel.
const hulls = {
  // Bow entry and propeller offsets as fractions of beam; steeper waves for broad hulls.
  catamaran: { bow: 0.32, prop: 0.32, slope: 0.25, reach: 1.22 },
  vehicle: { bow: 0.31, prop: 0.24, slope: 0.39, reach: 0.81 },
  launch: { bow: 0.02, prop: 0, slope: 0.28, reach: 1.1 },
  cruise: { bow: 0.08, prop: 0.21, slope: 0.36, reach: 0.94 },
  passenger: { bow: 0.06, prop: 0.18, slope: 0.32, reach: 1 },
  express: { bow: 0.04, prop: 0.23, slope: 0.26, reach: 1.17 },
  sightseeing: { bow: 0.13, prop: 0, slope: 0.33, reach: 0.9 },
};
const sides = [-1, 1];
const single = [0];
const unit = (v) => Math.min(1, Math.max(0, v));
const fract = (v) => v - Math.floor(v);
const radians = Math.PI / 180;
const straight = () => 0;

// A repeating, uneven distribution prevents the spray from flickering when
// zoomed in. Each particle keeps its own drift and size throughout its life.
const spray = Array.from({ length: 160 }, (_, i) => ({
  age: fract(0.618034 * i),
  drift: Math.sin(i * 41.2) * fract(i * 0.397),
  size: 0.24 + 0.76 * fract(i * 0.729),
}));

// Reproject the previous positions into a ship-local frame on every draw.
// Panning, zooming and following a boat therefore do not drag the foam.
function trailOffset(log, point, scale, angle, length) {
  if (!point || !scale) return straight;
  const [x, y] = point;
  const last = log[0];
  const gap = last && Math.hypot(last.x - x, last.y - y) * scale;
  if (!last || gap > length * 2 || Math.cos(angle - last.angle) < -0.2) {
    // Tour boats reverse at their termini. Never connect two separate runs.
    log.length = 0;
    log.push({ x, y, angle });
    return straight;
  }
  if (gap > length / 15) {
    log.unshift({ x, y, angle });
    if (log.length > 48) log.pop();
  }
  const cos = Math.cos(angle),
    sin = Math.sin(angle);
  let previous = 0,
    offset = 0,
    slope = 0;
  const turns = [];
  for (const past of log) {
    const dx = (past.x - x) * scale,
      dy = (past.y - y) * scale;
    const aft = -sin * dx + cos * dy;
    if (aft < previous + 0.01) continue;
    const side = cos * dx + sin * dy;
    const next = Math.max(-0.9, Math.min(0.9, (side - offset) / (aft - previous)));
    if (Math.abs(next - slope) > 0.005) {
      turns.push({ at: previous, change: next - slope });
      slope = next;
    }
    previous = aft;
    offset = side;
    if (aft > 3 * length) break;
  }
  if (!turns.length) return straight;
  return (d) => {
    let displacement = 0;
    // Ease each heading change into the outgoing flow over half a ship length.
    for (const { at, change } of turns) {
      if (d <= at) break;
      const t = d - at;
      displacement += change * (t < length / 2 ? (t * t) / length : t - length / 4);
    }
    return displacement;
  };
}

function fade(ctx, from, to, start, mid) {
  const fill = ctx.createLinearGradient(0, from, 0, to);
  fill.addColorStop(0, start);
  fill.addColorStop(0.42, mid);
  fill.addColorStop(1, mid.slice(0, 7) + '00');
  return fill;
}

export function createWakePainter() {
  const trails = new Map();
  // Reuse the two banks of each ribbon across every boat and animation frame.
  const outer = new Float32Array(65),
    inner = new Float32Array(65);
  function drawWake(
    ctx,
    { x, y, course, length, beam, speed, kind, dusk, stamp, reduced, id, point, scale },
  ) {
    if (!(speed > 0 && beam > 0 && length > 0)) {
      trails.delete(id);
      return;
    }
    const hull = hulls[kind] || hulls.passenger;
    const angle = (course || 0) * radians;
    const power = Math.sqrt(unit(speed / 32));
    // Integrate speed over each frame. Multiplying absolute elapsed time by
    // the current speed would make the foam run backwards when slowing down.
    let trail = trails.get(id);
    if (!trail || stamp < trail.stamp) {
      if (!trail && trails.size >= 64) trails.delete(trails.keys().next().value);
      trail = { samples: [], phase: fract(length * 0.17 + beam * 0.04), stamp };
      trails.set(id, trail);
    }
    trail.phase += Math.min(0.65, stamp - trail.stamp) * (0.19 + 0.27 * power);
    trail.stamp = stamp;
    const clock = reduced ? 0 : trail.phase;
    const bend = trailOffset(trail.samples, point, scale, angle, length);
    const bow = -length * 0.47,
      stern = length * 0.42;
    const reach = length * hull.reach * (0.73 + 1.52 * power);
    const fan = stern - bow + reach;
    const spread = hull.slope * (1.08 - 0.24 * power);
    const detail = unit((length - 34) / 146);
    const steps = 22 + Math.round(42 * detail);
    const width = 0.86 + detail * 1.45;
    const alpha = ctx.globalAlpha * unit(speed / 2) * (0.24 + 0.76 * power);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.lineCap = ctx.lineJoin = 'round';
    ctx.setLineDash([]);
    const trough = fade(ctx, bow, stern + reach, '#064e8160', '#04568435');
    const sideWash = fade(ctx, bow, stern + reach, '#f3ffffdf', dusk ? '#61f4ed56' : '#9fffea90');
    const crest = fade(ctx, bow, stern + reach, '#ffffff', dusk ? '#d4fbffad' : '#ffffffd4');
    const churn = fade(ctx, stern, stern + reach, '#f7ffffed', dusk ? '#5de8e76b' : '#84ffe4ab');
    const bubbles = fade(ctx, stern, stern + reach, '#ffffff', '#efffffba');

    function ribbon(start, len, wash, flank) {
      const dy = len / steps;
      ctx.fillStyle = wash;
      // Offset translucent layers soften the banks without a canvas blur.
      for (let layer = 0; layer < 4; layer++) {
        const half = 0.89 - layer * 0.24;
        const from = flank ? (layer - 1) * 0.072 : 0.5 - half;
        const to = flank ? half * 1.65 : 0.5 + half;
        ctx.beginPath();
        for (let i = 0; i <= steps; i++) ctx.lineTo(outer[i] + (inner[i] - outer[i]) * from, start + i * dy);
        if (flank && layer === 1) {
          ctx.globalAlpha = alpha * 0.75;
          ctx.strokeStyle = trough;
          ctx.lineWidth = width * 3.7;
          ctx.stroke();
          ctx.strokeStyle = crest;
          ctx.lineWidth = width * 0.82;
          ctx.stroke();
        }
        for (let i = steps; i >= 0; i--) ctx.lineTo(outer[i] + (inner[i] - outer[i]) * to, start + i * dy);
        ctx.globalAlpha = alpha * (0.12 + layer * 0.12);
        ctx.fill();
      }
      ctx.globalAlpha = alpha;
    }

    // Port and starboard bow waves. The narrowing entry wraps the hull
    // before breaking out into two long, diverging trains of curved crests.
    const edge = (d) => beam * (0.52 - (0.52 - hull.bow) * Math.exp((-7 * d) / length)) + d * spread;
    for (const side of sides) {
      for (let i = 0; i <= steps; i++) {
        const t = i / steps,
          d = fan * t;
        const phase = t * 54 - clock * 12 + side;
        const ripple = (Math.sin(phase) + 0.52 * Math.sin(phase * 2.33)) * (0.5 + t * 3.3) * width;
        const radius = edge(d) + ripple;
        outer[i] = bend(bow + d - stern) + side * radius;
        inner[i] = outer[i] - side * (beam * 0.14 + d * 0.095) * (1 + 0.34 * Math.sin(phase * 1.27));
      }
      ribbon(bow, fan, sideWash, true);
      ctx.strokeStyle = crest;
      ctx.lineWidth = width * 0.83;
      ctx.beginPath();
      const count = 10 + Math.round(detail * 16);
      for (let i = 0; i < count; i++) {
        const t = fract((i + 0.46 * Math.sin(i * 11)) / count + clock * 0.26 + side * 0.04);
        const d = t * fan,
          v = bow + d;
        const u = bend(v - stern) + side * (edge(d) + width * (2.7 * Math.sin(23 * t + i)));
        const curl = (fan / count) * (0.37 + spray[i].size) * (0.65 + t);
        ctx.moveTo(u, v);
        ctx.quadraticCurveTo(u + side * curl * 0.14, v + curl * 0.5, u - side * curl * 0.47, v + curl);
        ctx.moveTo(u + side * width * 1.5, v);
        ctx.lineTo(u + side * width * 1.9, v + curl * 0.34);
      }
      ctx.stroke();
    }

    // Separate screw streams open into a wider, turbulent patch behind the stern.
    const screws = hull.prop ? sides : single;
    const flow = (d, side) => bend(d) + side * (beam * hull.prop + d * 0.055);
    const radius = (d) => beam * (hull.prop ? 0.095 : 0.18) + d * (hull.prop ? 0.094 : 0.15);
    for (const side of screws) {
      for (let i = 0; i <= steps; i++) {
        const t = i / steps,
          d = reach * t;
        const phase = t * 48 - clock * 24 + side * 2;
        const r = radius(d);
        const center = flow(d, side) + r * 0.28 * Math.sin(phase * 0.47);
        outer[i] = center + r * (1 + 0.25 * Math.sin(phase));
        inner[i] = center - r * (1 + 0.23 * Math.cos(phase * 1.68));
      }
      ribbon(stern, reach, churn, false);
      ctx.strokeStyle = bubbles;
      ctx.lineWidth = width;
      ctx.beginPath();
      const wisps = 9 + Math.round(detail * 25);
      for (let i = 0; i < wisps; i++) {
        const p = spray[i + (side === 1 ? 57 : 0)];
        const t = fract(p.age + clock * (0.64 + p.size * 0.18));
        const d = t * reach,
          u = flow(d, side) + radius(d) * p.drift * 1.38;
        const v = stern + d,
          len = (0.025 + 0.065 * p.size) * reach;
        ctx.moveTo(u, v);
        ctx.quadraticCurveTo(u + p.drift * len, v + len * 0.74, u + p.drift * len * 0.58, v + len);
      }
      ctx.stroke();
    }

    // Scatter short trails of spray. Batching by material keeps the draw-call
    // count fixed when the user zooms all the way into a ship.
    const count = Math.round(30 + detail * 130);
    ctx.beginPath();
    for (let i = 0; i < count; i++) {
      const p = spray[i];
      const t = fract(p.age + clock * (0.77 + p.size * 0.38));
      const d = t * reach,
        side = screws[i % screws.length];
      const drift = 1.65 * p.drift + 0.32 * Math.sin(t * 33 + i);
      const u = flow(d, side) + radius(d) * drift,
        v = stern + d;
      const r = width * p.size * (1.24 - t * 0.75);
      ctx.moveTo(u + r, v);
      ctx.arc(u, v, r, 0, 2 * Math.PI);
      ctx.moveTo(u - r, v + 3 * r);
      ctx.arc(u - 1.5 * r, v + 3 * r, 0.5 * r, 0, 2 * Math.PI);
    }
    ctx.fillStyle = bubbles;
    ctx.fill();
    ctx.beginPath();
    for (let i = 0; i < count / 2; i++) {
      const p = spray[i],
        t = fract(p.age + clock * 1.48);
      const d = t * length * 0.81;
      const u = sides[i % 2] * (edge(d) + p.drift * width * 4);
      const r = width * p.size * (1 - t);
      ctx.moveTo(u + r, bow + d);
      ctx.arc(u, bow + d, r, 0, 2 * Math.PI);
    }
    ctx.fillStyle = crest;
    ctx.fill();
    ctx.restore();
  }
  drawWake.clear = (id) => (id == null ? trails.clear() : trails.delete(id));
  return drawWake;
}
