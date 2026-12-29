// Five coastlines, from the morning mist to the return voyage.
// Sky, horizon, clouds, sun, distant ridge, headland, shallows, sea, deep water, reflected light.
const skies = [
  [0x597eb7, 0xffc391, 0xf2b5a8, 0xfff4be, 0x957f9a, 0x304967, 0x74b8c8, 0x246c94, 0x142f54, 0xffcb91],
  [0x675887, 0xf58658, 0xef7c68, 0xffeb97, 0x975769, 0x373354, 0xbc7e7e, 0x494878, 0x232347, 0xff914b],
  [0x2878ba, 0x9eddef, 0xf3f9fb, 0xffffe9, 0x618aad, 0x205269, 0x41c1cc, 0x166d99, 0x0d385e, 0xbbf4ed],
  [0x102249, 0x6969a2, 0x525c94, 0xedfaff, 0x46427b, 0x141e49, 0x424d87, 0x162d5e, 0x090f30, 0xa2dfff],
  [0x625a9e, 0xf49898, 0xef92af, 0xffe9b7, 0x925985, 0x3d3861, 0xa880a7, 0x435587, 0x192b54, 0xffaaa0],
];
const limit = (v) => Math.max(0, Math.min(1, v));
function mix(a, b, v) {
  const k = limit(v);
  const r = (a >> 16) + ((b >> 16) - (a >> 16)) * k;
  const g = ((a >> 8) & 255) + (((b >> 8) & 255) - ((a >> 8) & 255)) * k;
  const blue = (a & 255) + ((b & 255) - (a & 255)) * k;
  return (r << 16) | (g << 8) | blue;
}
const random = (i) => {
  const n = Math.sin(i * 19.337 + 35.67) * 6854;
  return n - Math.floor(n);
};
// Reuse a wraparound noise table instead of hashing four lattice points per pixel, per frame.
const lattice = Float32Array.from({ length: 4096 }, (_, i) => random(i));
function noise(x, seed) {
  const i = Math.floor(x);
  const a = lattice[(i + seed) & 4095];
  return a + (lattice[(i + 1 + seed) & 4095] - a) * (x - i);
}
const cache = new Map();
function paint(ctx, w, h, region) {
  const [sky, mist, cloud, sun, far, near, shore, sea, deep, gold] = skies[region];
  const moon = region === 3;
  const base = Math.round(h * 0.26);
  const sx = Math.round(w * [0.59, 0.51, 0.67, 0.55, 0.63][region]);
  const sy = Math.round(base * [0.58, 0.75, 0.38, 0.51, 0.7][region]);
  const scale = Math.min(w * 0.018, base * 0.21);
  const seed = region * 143;
  const bg = new Uint32Array(w * h);
  const frame = ctx.createImageData(w, h);
  const rowWidth = new Float32Array(h);
  // Positive values store the strength of reflected light. Shoreline pixels are masked out.
  const land = -1, fringe = -2;
  const glare = new Float32Array(w * h);
  const px = (x, y, color) => {
    if (x >= 0 && x < w && y >= 0 && y < h) bg[y * w + x] = color;
  };
  const rect = (x, y, width, height, color) => {
    for (let j = y; j < y + height; j++)
      for (let i = x; i < x + width; i++) px(i, j, color);
  };
  // Wispy upper cloud edges catch the sun. Quantized tones keep the cloud banks legible on small cards.
  for (let y = 0; y < base; y++) {
    const v = y / base;
    const air = mix(sky, mist, Math.pow(v, 0.74));
    for (let x = 0; x < w; x++) {
      const u = x / w;
      const d = Math.hypot(x - sx, y - sy) / scale;
      const light = Math.exp(-d * 0.16);
      let c = mix(air, gold, light * (moon ? 0.42 : 1.14));
      if (moon && random(x + y * w) > 0.987) c = mix(c, sun, random(x * y));
      const mask = noise(u * 9 + v * 2, seed) * 0.52 + noise(u * 26 + v * 4, 300 + seed) * 0.27;
      const band = (v * 2.7 + mask + u * 0.43) % 1;
      const cover = mask - Math.abs(band - 0.51) * 1.1 + random(x + y * 107) * 0.075;
      if (cover > 0.32) {
        const ink = mix(cloud, sky, limit((cover - 0.4) * 2 + 0.2 - v * 0.4));
        c = mix(c, ink, cover > 0.4 ? 0.86 : 0.43);
        if (band > 0.54 && cover < 0.395) c = mix(c, sun, moon ? 0.13 : 0.5);
      }
      c = mix(c, sun, d <= 1 ? 1 : Math.exp(-(d - 1) * 0.94) * 0.62);
      px(x, y, c);
    }
  }
  // Successive mountain planes fade into illuminated sea mist.
  for (let layer = 0; layer < 4; layer++) {
    const z = seed + layer * 77;
    for (let x = 0; x < w; x++) {
      const u = x / w;
      const side = Math.abs(x - sx) / (x > sx ? w - sx : sx);
      const folds = noise(u * 8, z) * 0.26 + noise(u * 21, z + 10) * 0.13 + noise(u * 74, z) * 0.07;
      const rise = side * (0.35 + 0.075 * layer) + folds - 0.15 - layer * 0.135;
      const height = Math.round(base * rise * (region === 2 ? 0.74 : 1));
      const top = base - height;
      const tint = mix(far, near, layer / 3);
      const lit = mix(tint, mist, (layer === 0 ? 0.44 : 0.05) + 0.22 * (1 - side));
      for (let y = top; y < base; y++) {
        const facet = noise((x + (x < sx ? -y : y) * 0.79) / 6, z) > 0.6;
        const haze = (y - top) / height * (layer === 3 ? 0.12 : 0.37);
        px(x, y, mix(lit, mist, haze + (facet ? 0.07 : 0)));
      }
    }
  }
  function pine(x, y, height, shade, rim) {
    rect(x, y - height, 1, height, shade);
    for (let k = 1; k < height - 1; k++) {
      const span = Math.floor(k * 0.36 * (0.62 + random(x + k) * 0.58));
      rect(x - span, y - height + k, span * 2 + 1, 1, shade);
      if (span && k % 3) px(x + (x < sx ? span : -span), y - height + k, rim);
    }
  }
  const lampX = Math.round(w * 0.845);
  const ground = Math.round(base * 0.88);
  const brush = mix(near, 0x061d34, 0.55);
  // Forest and an outlying light station. Its slope runs into the strait on the right.
  for (let x = 0; x < w; x++) {
    const side = Math.max(0, 1 - x / (w * 0.24), 1 - (w - x) / (w * 0.213));
    if (!side) continue;
    const high = Math.floor((0.3 + noise(x * 0.08, seed) * 0.37) * base * side);
    const top = Math.min(base - high, x >= lampX ? ground : ground + Math.floor((lampX - x) * 0.58));
    rect(x, top, 1, base - top, near);
    if (random(x) > 0.7 && high > 2)
      pine(x, top + 1, Math.floor((0.8 + random(x + 40)) * high * 0.59), brush, near);
    if (random(x * 11) > 0.87) px(x, base - 2, mix(sun, gold, 0.23));
    if (x % 11 < 8) px(x, base - 1, mix(near, gold, 0.31));
  }
  const a = Math.max(1, Math.round(scale / 5));
  const top = ground - 8 * a;
  rect(lampX - a, top, 2 * a, 8 * a, mix(sun, near, 0.16));
  rect(lampX, top, a, 8 * a, mix(near, sun, 0.33));
  rect(lampX - a, top + 3 * a, 2 * a, 2 * a, 0xad473f);
  rect(lampX - 2 * a, top, 4 * a, a, brush);
  rect(lampX - a, top - 2 * a, 2 * a, 2 * a, sun);
  rect(lampX - 2 * a, top - 3 * a, 4 * a, a, 0xa34b47);
  rect(lampX - a, top - 4 * a, 2 * a, a, brush);
  const halo = 6 * a;
  for (let y = Math.max(0, top - a - halo); y < Math.min(base, top + halo); y++) {
    for (let x = Math.max(0, lampX - halo); x < Math.min(w, lampX + halo); x++) {
      const fade = limit(1 - Math.hypot(x - lampX + 0.5, y - top + a) / halo);
      const i = y * w + x;
      bg[i] = mix(bg[i], 0xffdd87, fade * fade * (moon ? 0.9 : 0.4));
    }
  }
  for (let i = 0; i < 4 && w > 210; i++) {
    const x = Math.floor(w * (0.33 + i * 0.022));
    const y = Math.floor(base * (0.16 + random(i) * 0.24));
    px(x, y, near);
    px(x - 1, y - 1, near);
    px(x + 1, y - 1, near);
  }

  // Dark, near-camera spits of rock and cedar silhouettes frame the lower corners.
  const stone = mix(deep, 0x061022, 0.63);
  for (let x = 0; x < w; x++) {
    const edge = Math.max(0, 1 - x / (w * 0.117), 1 - (w - x) / (w * 0.147));
    const head = h - Math.floor((0.075 + noise(x / 7, 118) * 0.13) * h * edge);
    if (head === h) continue;
    rect(x, head, 1, h - head, stone);
    rect(x, head, 1, 1, mix(near, gold, 0.44));
    if (edge > 0.26 && random(x * 0.7) > 0.56)
      pine(x, head + 2, Math.round(edge * h * (0.07 + random(x) * 0.13)), stone, mix(near, gold, 0.2));
  }
  for (let y = base; y < h; y++) {
    const v = (y - base) / (h - base);
    const depth = Math.sqrt(v);
    rowWidth[y] = 1.7 + depth * w * 0.024;
    const col = mix(mix(shore, sea, depth * 1.36), deep, v * v * 0.87);
    const gleamWidth = scale * (1.35 + v * 7);
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (bg[i]) {
        glare[i] = land;
        continue;
      }
      const offset = (noise(x / 2, 73 * y) - 0.5) * 2;
      const mirrored = Math.max(0, base - 1 - Math.floor((y - base) * (0.65 + offset * 0.25)));
      const ref = bg[mirrored * w + x];
      const shimmer = Math.abs((x - sx) / gleamWidth);
      const lamp = limit(1 - Math.abs(x - lampX + 0.5) / (scale * 1.5)) * limit(1 - v * 2.9);
      const gleam = Math.exp(-shimmer * shimmer * 0.72) * (1 - v * 0.72) + lamp * (moon ? 0.68 : 0.36);
      glare[i] = gleam;
      let c = mix(col, ref, (1 - limit(v * 3.9)) * 0.55);
      c = mix(c, gold, gleam * 0.46);
      const vignette = Math.abs(x / w - 0.5) ** 2 * 1.36;
      bg[i] = mix(c, deep, vignette * (0.32 + depth * 0.68));
    }
  }
  // Keep the middle distance sharp while softening the foreground branches.
  const soft = bg.slice();
  for (let y = Math.floor(h * 0.55); y < h; y++) {
    for (let x = 1; x < w - 1; x++) {
      if (x > w * 0.16 && x < w * 0.81) continue;
      const i = y * w + x;
      if (glare[i] !== land && glare[i - 1] !== land && glare[i + 1] !== land) continue;
      const side = mix(soft[i - 1], soft[i + 1], 0.5);
      const ends = mix(soft[i - w], soft[i + w] || soft[i], 0.5);
      bg[i] = mix(soft[i], mix(side, ends, 0.4), 0.58);
      if (glare[i] !== land) glare[i] = fringe;
    }
  }
  return { bg, frame, glare, base, rowWidth };
}

// A pair of moving ripple fields modulates the ocean only. Share immutable scenery across cards.
export function drawWater(ctx, width, height, t, region = 0) {
  const w = Math.floor(width), h = Math.floor(height);
  if (w < 1 || h < 4) return;
  if (!skies[region]) region = 0;
  const key = w + '/' + h + '/' + region;
  if (!cache.has(key)) {
    if (cache.size >= 10) cache.delete(cache.keys().next().value);
    cache.set(key, paint(ctx, w, h, region));
  }
  const { frame, bg, base, glare, rowWidth } = cache.get(key);
  const [, , , sun, , , shore, , deep, gold] = skies[region];
  const surf = mix(shore, 0xf6fcff, region === 3 ? 0.34 : 0.62);
  const data = frame.data;
  for (let y = 0; y < h; y++) {
    const v = (y - base) / (h - base);
    const size = rowWidth[y];
    const flow = Math.sin(t * 1.34 + y * 8.69) + Math.sin(t * 1.68 + y * 0.67) * 0.43;
    const offset = size * flow * 0.74;
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      let c = bg[i];
      if (v >= 0 && glare[i] >= 0) {
        const xx = x + offset;
        const ripple = noise(xx / size, y * 100) * 0.63 + noise((x - offset) * 2.31 / size, y * 49) * 0.37;
        const glint = glare[i];
        if (ripple > 0.64) c = mix(c, surf, ripple > 0.76 ? 0.35 : 0.12);
        if (ripple < 0.38) c = mix(c, deep, ripple < 0.24 ? 0.25 : 0.14);
        if (glint > 0.03) {
          const high = ripple + glint * 0.54;
          if (high > 0.67) c = mix(c, high > 0.98 ? sun : gold, (high - 0.67) * 2.9);
        }
        if (ripple > 0.86 && v > 0.11) c = mix(c, surf, 0.75);
      }
      data[i * 4] = c >> 16;
      data[i * 4 + 1] = (c >> 8) & 255;
      data[i * 4 + 2] = c & 255;
      data[i * 4 + 3] = 255;
    }
  }
  ctx.putImageData(frame, 0, 0);
}
