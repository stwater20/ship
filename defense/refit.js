// Each ship has its own illustrated deck. All machinery uses a 1000-unit hull scale.
export function refit(ctx, g, deck, local, sw, motion, aim, glow, effects, time) {
  const [gun, load, radar, plate] = g.levels;
  const unit = sw / 1000,
    modern = !!deck.cells;
  const accent = modern ? '#80faff' : '#ffcd73';
  const tier = (n) => Number(n >= 2) + Number(n >= 5) + Number(n >= 10) + Number(n >= 18);
  const mount = (pt, draw) => {
    ctx.save();
    ctx.translate(...local(pt));
    ctx.scale(unit, unit);
    draw();
    ctx.restore();
  };
  const metal = (top, bottom) => {
    const fill = ctx.createLinearGradient(0, top, 0, bottom);
    for (const [p, c] of [
      [0, '#ffdeae'],
      [0.11, '#869ebe'],
      [0.35, '#56678a'],
      [0.8, '#28364d'],
      [1, '#0b1929'],
    ])
      fill.addColorStop(p, c);
    return fill;
  };
  function box(x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  }
  function path(points, fill, stroke = '#0b1c35', width = 1.5) {
    ctx.beginPath();
    for (const [x, y] of points) ctx.lineTo(x, y);
    ctx.closePath();
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.stroke();
  }
  if (plate > 1)
    mount([0.49, 0.922], () => {
      const n = Math.min(11, 3 + Math.floor(plate / 2)),
        h = 8 + tier(plate) * 1.95;
      for (let j = -n; j <= n; j++) {
        const x = j * 36;
        const v = -(Math.max(0, j - 5) ** 2) * 0.36;
        const edge = j > 6 ? -2 : 0;
        path(
          [
            [x - 18, v],
            [x + 17, v + edge],
            [x + 13, v + h],
            [x - 18, v + h],
          ],
          metal(v, v + h),
        );
        box(x - 16, v + 2, 28, 1, '#cbd3ca');
        box(x - 14, v + h * 0.42, 2, 2, '#121c32');
        box(x + 9, v + h * 0.42, 2, 2, '#121c32');
        if (plate >= 5 && (Math.abs(j) + plate) % 4 === 0)
          path(
            [
              [x - 9, v + 2],
              [x + 1, v + 2],
              [x - 6, v + h - 2],
              [x - 16, v + h - 2],
            ],
            accent,
            '#20304b',
            0.6,
          );
      }
      if (plate >= 10) box(-n * 36 - 18, h - 2, 2 * n * 36 + 31, 2, modern ? '#48b9df' : '#d5934f');
    });
  if (load > 1)
    mount(deck.loader, () => {
      const count = Math.min(7, load + 1),
        height = 10 + tier(load) * 4;
      box(-count * 5, -3, count * 10, 8, metal(-3, 5));
      for (let i = 0; i < count; i++) {
        const x = i * 10 - count * 5;
        const v = -height - (i % 2) * 3;
        path(
          [
            [x, 0],
            [x, v],
            [x + 3, v - 4],
            [x + 7, v - 4],
            [x + 9, v],
            [x + 9, 0],
          ],
          metal(v - 4, 0),
        );
        box(x + 2, v, 2, -v - 2, '#b2bfcc');
        box(x + 1, v + 1, 7, 4, accent);
      }
      box(-count * 5, -8, count * 10, 5, '#1e354d');
      box(-count * 5, -8, count * 10, 1, '#ffeac0');
      box(-count * 5 + 2 + (Math.floor(motion * 9) % count) * 10, -7, 6, 3, accent);
    });
  if (modern) {
    mount([deck.mast, 0], () => {
      box(-1, -31, 2, 34, '#222e44');
      box(-3, -17, 6, 19, metal(-17, 2));
      box(-9, -15, 18, 2, '#172845');
      glow(0, -30, 5, '#ff784a', 0.9);
    });
    for (const [index, pt] of deck.cells.entries())
      mount(pt, () => {
        const lit = effects.some(
          (f) =>
            f.missile >= 0 &&
            f.missile % deck.cells.length === index &&
            time - f.start < 0.32 &&
            time - f.start >= -0.12,
        );
        const count = 3 + tier(radar);
        for (let i = 0; i < count; i++) {
          const x = (i - count / 2) * 7;
          box(x, -7, 7, 11, '#122237');
          box(x, -7, 6, lit ? 2 : 6, metal(-7, 1));
          box(x, -1, 5, 2, lit ? '#fff2b4' : '#46d1f8');
          if (lit) box(x, -17, 1.5, 14, '#ecd7a0');
        }
      });
    mount(deck.radar, () => {
      const r = 18 + tier(radar) * 1.35;
      const frame = Array.from({ length: 8 }, (_, i) => [
        r * Math.cos(((i + 0.5) * Math.PI) / 4),
        r * Math.sin(((i + 0.5) * Math.PI) / 4),
      ]);
      path(frame, '#17517aaa', '#cffaff', 2);
      ctx.clip();
      for (let i = -18; i <= 18; i += 6) {
        box(-r, i, r * 2, 0.9, '#60cdff88');
        box(i, -r, 0.9, r * 2, '#60cdff88');
      }
      const scan = (((motion * 0.74) % 1) - 0.5) * r * 2;
      box(-r, scan, r * 2, 2.5, accent);
      glow(0, scan, r * 1.5, '#29dbff', 0.54);
    });
  }
  if (radar > 1)
    mount(deck.dish, () => {
      const r = 13 + 3 * tier(radar);
      box(-2, -18, 4, 22, metal(-18, 4));
      box(-7, -3, 14, 5, '#24354c');
      ctx.translate(0, -15);
      ctx.rotate(-0.16);
      ctx.scale(0.24 + 0.76 * Math.abs(Math.cos(motion * 1.7)), 1);
      path(
        [
          [-r, -7],
          [r, -11],
          [r, 6],
          [-r, 9],
        ],
        '#284461',
        '#a2c9db',
        2,
      );
      for (let k = -r + 5; k < r; k += 6) box(k, -7, 1, 13, '#86f8ff');
      box(-r, -1, r * 2, 1.3, accent);
      if (radar >= 5) {
        glow(0, 0, 28, '#4ae6fa', 0.3);
        box(-1, -15, 2, 18, '#bbeaff');
        box(-3, -17, 6, 3, '#fce79f');
      }
    });
  for (const [i, pt] of deck.guns.entries()) {
    const [x, y] = local(pt);
    const shot = effects.findLast((f) => f.mount === i && time - f.start < 0.24);
    const target = shot ? { x: shot.u, y: shot.v } : aim;
    const angle = target ? Math.atan2(target.y - y, target.x - x) : -0.54;
    mount(pt, () => {
      const k = tier(gun);
      const tubes = 1 + Math.min(k, 3);
      ctx.save();
      ctx.rotate(angle);
      const back = shot ? Math.max(0, 1 - (time - shot.start) / 0.18) * 6 : 0;
      const length = 28 + k * 5 - back;
      for (let j = 0; j < tubes; j++) {
        const y = (j - (tubes - 1) / 2) * 5;
        box(0, y - 2.1, length, 4.2, '#091b34');
        box(1, y - 1.75, length - 2, 1.35, '#dfd9c8');
        if (k) {
          box(length - 8, y - 2.6, 6, 5.2, metal(y - 3, y + 3));
          box(length - 6, y - 2, 1.5, 4, accent);
        }
      }
      ctx.restore();
      const w = 7 + 2.8 * k;
      path(
        [
          [-w, 5],
          [-w + 2, -w * 0.5],
          [-0.4 * w, -w * 0.8],
          [w * 0.73, -w * 0.7],
          [w, 6],
        ],
        metal(-w * 0.8, 6),
      );
      if (k > 0) {
        box(-w + 1, 2, 2 * w - 2, 2.5, accent);
        box(-w - 2, 5, w * 2 + 4, 5, metal(5, 10));
        for (let n = 0; n < Math.min(gun - 1, 5); n++) box(-w * 0.55 + 4 * n, -4, 2, 3, '#16273f');
      }
    });
  }
  if (g.levels[4] > 1)
    for (const tip of deck.main)
      mount(tip, () => {
        ctx.rotate(-0.49);
        for (let j = 0; j < Math.min(3, Math.ceil(g.levels[4] / 5)); j++) box(-14 - j * 5, -3, 2, 6, accent);
      });
  if (g.levels[6] > 1)
    mount([0.069, 0.855], () => {
      for (let j = 0; j < Math.min(6, g.levels[6]); j++) box(j * 8, -9, 6, 12, metal(-9, 3));
      box(0, -4, Math.min(6, g.levels[6]) * 8, 2, '#6ffff6');
    });
  if (g.levels[5] > 1)
    mount([0.245, 0.806], () => {
      const n = Math.min(6, g.levels[5]);
      for (let j = 0; j < n; j++) box(j * 5, -18, 4, 19, metal(-18, 1));
      box(-3, -8, 6 + n * 5, 10, metal(-8, 2));
    });
  const recent = effects.findLast((f) => f.type === 'upgrade');
  if (recent) {
    const t = (time - recent.start) / 0.94;
    if (t >= 0 && t < 1) {
      const pt = [
        deck.guns[2],
        deck.loader,
        deck.dish,
        [0.5, 0.923],
        deck.main[0],
        deck.guns[0],
        [0.12, 0.84],
        deck.loader,
      ][recent.index];
      const [x, y] = local(pt);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      glow(x, y, sw * 0.099, '#64ffe9', (1 - t) ** 2);
      for (let j = 0; j < 10; j++) {
        const u = x + Math.cos(j * 7.7) * unit * 38,
          v = y - t * unit * (25 + j * 9);
        glow(u, v, 6 * unit, '#7effef', 1 - t);
      }
      ctx.restore();
    }
  }
}
