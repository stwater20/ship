// Local coordinates run from -100 at the bow to +100 at the stern. Beams
// and heights are illustrative. The waterline centre is always the map point.
const forms = {
  cruise: { half: 17, size: 1.4, feature: '多層客艙、兩側救生艇與露天泳池' },
  catamaran: { half: 34, size: 1.1, feature: '兩個細長的船艏，中間由寬甲板相連' },
  vehicle: { half: 39, size: 1.08, feature: '平直的船端和供車輛上下的跳板' },
  express: { half: 23, size: 1.06, feature: '尖削的船艏、低矮的流線型客艙' },
  passenger: { half: 26, size: 1, feature: '單體船身、前方駕駛室和後甲板' },
  sightseeing: { half: 29, size: 0.96, feature: '露天座椅與遮陽棚' },
  launch: { half: 25, size: 0.83, feature: '流線船身、日光墊和船尾親水平台' },
};
const clamp = (n, lo, hi) => Math.max(lo, Math.min(n, hi));
export function hullForm(kind) {
  return forms[kind] || forms.passenger;
}

// At overview scale, these are enlarged symbols. The detail view has a
// screen-space cap so a ship never takes over the whole map on a phone.
export function vesselSize(boat, zoom, space, selected = false) {
  const { half, size } = hullForm(boat.kind);
  const ratio = boat.length > 0 && boat.beam > 0 ? clamp(boat.beam / boat.length, 0.12, 0.44) : half / 100;
  const limit = clamp(space * 0.65, 108, boat.kind === 'cruise' ? 298 : 246);
  const length = Math.round(clamp(45 * size * zoom ** 0.56 * (selected ? 1.1 : 1), 34, limit));
  const beam = Math.max(15, Math.round(length * ratio));
  return { length, beam };
}

export function fitToShore({ length, beam }, point, scale, clearance) {
  if (length <= 50) return { length, beam };
  // Keep a small symbol on the overview even where a port is sub-pixel.
  const radius = length / (1.8 * scale);
  const fit = Math.max(50, Math.round(clearance(point, radius) * scale * 1.8));
  return fit < length
    ? { length: fit, beam: Math.max(13, Math.round((beam * fit) / length)) }
    : { length, beam };
}

export function paintModel(canvas, { kind, course, length, beam, color, dusk, selected, thumbnail = false }) {
  const bearing = Math.round(course * 2) / 2;
  const density = Math.min(2, globalThis.devicePixelRatio || 1);
  const key = [kind, bearing, length, beam, color, dusk, selected, density, thumbnail].join('/');
  if (canvas.dataset.model === key) return;
  canvas.dataset.model = key;
  const angle = (bearing * Math.PI) / 180,
    s = Math.sin(angle),
    c = Math.cos(angle);
  const b = (100 * beam) / length;
  const detail = length >= 85,
    fine = length >= 142;
  const width = thumbnail ? 226 : 280,
    height = thumbnail ? 136 : 280;
  const factor = length / 200;
  canvas.width = Math.ceil(width * factor * density);
  canvas.height = Math.ceil(height * factor * density);
  canvas.style.width = width * factor + 'px';
  canvas.style.height = height * factor + 'px';
  const g = canvas.getContext('2d');
  g.setTransform(
    density * factor,
    0,
    0,
    density * factor,
    canvas.width / 2,
    canvas.height / 2 + (thumbnail ? 19 * density * factor : 0),
  );
  g.lineCap = g.lineJoin = 'round';
  // Oblique projection keeps the waterline aligned with the course over ground.
  // Only the superstructure rises towards the top of the screen.
  const pt = (x, y, z = 0) => [
    x * c - y * s,
    (x * s + y * c) * (thumbnail ? 0.6 : 1) - z * (thumbnail ? 0.93 : 0.65),
  ];
  const sides = [-1, 1];
  const white = dusk ? '#d1dff2' : '#fffefa';
  const steel = dusk ? '#7d99b6' : '#b9d5e2';
  const glass = dusk ? '#ffc056' : '#0c4263';
  const navy = '#062948',
    deck = dusk ? '#998477' : '#f3cf93';
  const orange = '#ff712b',
    safety = '#ffbe43';
  const lit = dusk ? '#ffec92' : '#78d1e2';

  function face(points, fill, edge, thickness = 1) {
    g.beginPath();
    for (const p of points) g.lineTo(...p);
    if (fill) {
      g.closePath();
      g.fillStyle = fill;
      g.fill();
    }
    if (edge) {
      g.strokeStyle = edge;
      g.lineWidth = thickness;
      g.stroke();
    }
  }
  const line = (pts, tone, w = 1) =>
    face(
      pts.map((p) => pt(...p)),
      null,
      tone,
      w,
    );
  function disc(x, y, z, r, tone, edge, thickness = 1) {
    g.beginPath();
    g.arc(...pt(x, y, z), r, 0, 2 * Math.PI);
    g.fillStyle = tone;
    g.fill();
    if (edge) {
      g.lineWidth = thickness;
      g.strokeStyle = edge;
      g.stroke();
    }
  }
  // Extrude a clockwise deck plan, drawing only sides visible from the south.
  function layer(outline, base, top, paint, roof = white) {
    const upper = outline.map(([x, y]) => pt(x, y, top));
    const drop = pt(0, 0, base - top)[1];
    for (let i = 0; i < upper.length; i++) {
      const a = upper[i],
        d = upper[(i + 1) % upper.length];
      if (a[0] <= d[0]) continue;
      const wall = [a, d, [d[0], d[1] + drop], [a[0], a[1] + drop]];
      face(wall, paint, paint, 0.6);
      const slope = (d[1] - a[1]) / Math.hypot(d[0] - a[0], d[1] - a[1]);
      face(wall, slope > 0.3 ? '#ffecbc25' : slope < -0.3 ? '#031c483f' : '#0616351a');
    }
    face(upper, roof, '#10385540', 0.65);
  }
  const rect = (x, y, w, h) => [
    [x - w / 2, y - h / 2],
    [x + w / 2, y - h / 2],
    [x + w / 2, y + h / 2],
    [x - w / 2, y + h / 2],
  ];
  const slab = (x, y, w, h, z, tone) =>
    face(
      rect(x, y, w, h).map((p) => pt(...p, z)),
      tone,
    );
  function cabin(w, front, back, z, h, tint = white) {
    const cut = Math.min(9, w * 0.37);
    const shell = [
      [-w + cut, front],
      [w - cut, front],
      [w, front + cut],
      [w, back - 3],
      [w - 3, back],
      [-w + 3, back],
      [-w, back - 3],
      [-w, front + cut],
    ];
    layer(shell, z, z + h, steel, tint);
    // Wraparound windscreen, mullions on the side glazing and a sun visor.
    const n = Math.max(3, Math.round((back - front) / 10));
    const start = front + cut + 1,
      end = back - 4;
    const pane = (end - start) / n;
    const glazing = (ax, ay, bx, by, tone) => {
      const low = z + h * 0.28,
        high = z + h * 0.82;
      face([pt(ax, ay, low), pt(bx, by, low), pt(bx, by, high), pt(ax, ay, high)], tone);
      if (fine && h >= 10)
        line(
          [
            [ax, ay, high],
            [bx, by, high],
          ],
          dusk ? '#fff2bc' : '#61aec9',
          0.85,
        );
    };
    for (const k of sides) {
      if (k * s <= 0) continue;
      for (let j = 0; j < n; j++) {
        const y = start + j * pane;
        glazing(k * w, y, k * w, y + 0.83 * pane, j % 4 === 1 && fine ? lit : glass);
      }
    }
    const f = c > 0 ? back : front;
    const span = w - (c > 0 ? 3 : cut);
    if (detail) {
      const panes = span >= 12 ? 5 : 3;
      for (let j = 0; j < panes; j++) {
        const x = -span + (2 * span * j) / panes;
        glazing(x, f, x + (1.82 * span) / panes, f, glass);
      }
      if (c < 0)
        for (const k of sides)
          glazing(k * (span + 0.5), front + 0.5, k * (w - 0.4), front + cut - 0.4, glass);
    } else glazing(-span, f, span, f, glass);
    face(
      shell.map((p) => pt(...p, z + h)),
      tint,
      white,
      detail ? 1.25 : 2.2,
    );
  }
  function rail(pts, z) {
    if (!detail) return;
    line(
      pts.map((p) => [...p, z]),
      '#477093',
      1.1,
    );
    if (fine)
      for (let j = 1; j < pts.length; j++) {
        const [ax, ay] = pts[j - 1],
          [bx, by] = pts[j];
        const count = Math.ceil(Math.hypot(bx - ax, by - ay) / 10);
        for (let i = 0; i < count; i++) {
          const x = ax + ((bx - ax) * i) / count,
            y = ay + ((by - ay) * i) / count;
          line(
            [
              [x, y, z],
              [x, y, z + 5],
            ],
            '#365b70',
            0.9,
          );
        }
      }
    line(
      pts.map((p) => [...p, z + 5]),
      white,
      1.4,
    );
  }
  function vent(x, y, z, r) {
    if (!detail) return;
    layer(rect(x, y, r, r * 1.6), z, z + 2, '#54718d', steel);
    for (let i = -2; i <= 2; i++)
      line(
        [
          [x - r * 0.34, y + i * r * 0.23, z + 2],
          [x + r * 0.34, y + i * r * 0.23, z + 2],
        ],
        '#477085',
        0.88,
      );
  }
  function mast(y, z) {
    if (!detail) return;
    line(
      [
        [0, y, z],
        [0, y, z + 18],
      ],
      navy,
      2.6,
    );
    line(
      [
        [0, y, z],
        [0, y, z + 19],
      ],
      white,
      1.25,
    );
    line(
      [
        [-7, y, z + 10],
        [7, y, z + 10],
      ],
      navy,
      3,
    );
    line(
      [
        [-7, y, z + 11],
        [7, y, z + 11],
      ],
      white,
      1.6,
    );
    disc(0, y, z + 19, 1.65, '#fffde5', '#8e6353', 0.8);
    for (const side of sides) disc(side * 7, y, z + 10, 1.25, side < 0 ? '#fc483b' : '#0ed49b');
  }
  // Strapped liferaft canisters, mounted in pairs beside the upper deck.
  function rafts(x, y, z) {
    if (!fine) return;
    for (const p of [y - 6, y + 6]) {
      layer(rect(x, p, 4.3, 10), z, z + 2, '#637892', white);
      for (const k of sides) slab(x, p + 2.5 * k, 4.4, 1, z + 2, steel);
    }
  }
  function ring(x, y, z, r = 3) {
    disc(x, y, z, r, white, orange, 1.8);
    disc(x, y, z, r * 0.48, '#4b6c82');
  }
  function hull(plan, paint, surface, freeboard = 10) {
    const shadow = plan.map(([x, y]) => pt(x + 1, y + 1, -3));
    face(shadow, '#07284285', '#06325166', 5);
    face(
      plan.map((p) => pt(...p)),
      navy,
      selected ? '#ffffe7' : '#e2fffb',
      clamp(290 / length, 1.6, 7) + (selected ? 2 : 0),
    );
    layer(plan, 0, freeboard * 0.36, navy, navy);
    layer(plan, freeboard * 0.36, freeboard, paint, surface);
    face(
      plan.map((p) => pt(...p, freeboard)),
      null,
      paint,
      detail ? 2 : 4,
    );
  }
  function bowGear(z) {
    if (!detail) return;
    line(
      [
        [0, -95, z],
        [0, -75, z],
      ],
      '#755439',
      1.4,
    );
    disc(0, -78, z, 3.5, steel, navy);
    for (const k of sides) disc(k * b * 0.31, -75, z, 1.9, navy);
  }
  const near = s < 0 ? -1 : 1;
  const ordered = [-near, near];
  if (kind === 'vehicle') {
    // Double-ended harbor ferry, two exposed ramps and transverse wheelhouses.
    const outline = [
      [-b * 0.72, -92],
      [b * 0.72, -92],
      [b, -72],
      [b, 72],
      [b * 0.72, 92],
      [-b * 0.72, 92],
      [-b, 72],
      [-b, -72],
    ];
    hull(outline, orange, '#75879a', 12);
    for (const k of sides) {
      layer(rect(0, k * 92, b * 1.32, 16), 7, 13, navy, '#46586a');
      for (let i = -2; i <= 2; i++) slab(i * b * 0.245, k * 92, 2, 15, 13, steel);
      for (const j of sides) {
        line(
          [
            [j * b * 0.51, k * 70, 13],
            [j * b * 0.51, k * 88, 13],
          ],
          safety,
          2,
        );
        disc(j * b * 0.88, k * 75, 10, 4, navy);
      }
    }
    cabin(b * 0.91, -66, 66, 12, 18, orange);
    cabin(b * 0.88, -62, 62, 30, 16);
    slab(0, 0, b * 1.37, 77, 46, color);
    if (detail) for (let y = -31; y <= 31; y += 10) slab(0, y, b * 1.35, 1, 46, steel);
    for (const k of sides) {
      cabin(b * 0.58, k * 48 - 10, k * 48 + 10, 46, 10);
      if (detail) for (const j of sides) ring(j * b * 0.8, k * 30, 46);
      rail(
        [
          [k * b * 0.86, -27],
          [k * b * 0.86, 27],
        ],
        46,
      );
    }
    mast(0, 46);
  } else if (kind === 'catamaran') {
    // Separate fine entries below the bridge deck, with two stern waterjets.
    for (const k of ordered) {
      const x = k * b * 0.72,
        w = b * 0.27;
      hull(
        [
          [x, -100],
          [x + w * 0.75, -79],
          [x + w, -46],
          [x + w, 98],
          [x - w, 98],
          [x - w, -46],
          [x - w * 0.75, -79],
        ],
        color,
        white,
        11,
      );
      slab(x, -69, 5, 21, 11, safety);
    }
    const bridge = [
      [-b * 0.89, -63],
      [b * 0.89, -63],
      [b, 30],
      [b * 0.94, 94],
      [-b * 0.94, 94],
      [-b, 30],
    ];
    layer(bridge, 7, 13, color, deck);
    cabin(b * 0.94, -55, 81, 13, 16);
    cabin(b * 0.78, -44, 56, 29, 13);
    slab(0, 15, b * 1.18, 68, 42, color);
    for (const k of sides) {
      slab(k * b * 0.69, 7, 3, 88, 42, safety);
      vent(k * b * 0.28, 28, 42, 10);
      rafts(k * b * 0.45, -3, 42);
      rail(
        [
          [k * b * 0.94, 57],
          [k * b * 0.9, 92],
          [k * b * 0.5, 92],
        ],
        14,
      );
      if (detail) ring(k * b * 0.71, 70, 29);
    }
    cabin(b * 0.56, -44, -19, 42, 10);
    mast(-23, 52);
  } else {
    const slender = kind === 'express' || kind === 'launch';
    const cruise = kind === 'cruise';
    const fore = slender ? -31 : -59;
    const outline = [
      [0, -100],
      [b * 0.41, -91],
      [b * 0.74, -79],
      [b * 0.93, fore - 4],
      [b, fore + 15],
      [b, 65],
      [b * 0.91, 94],
      [b * 0.69, 100],
      [-b * 0.69, 100],
      [-b * 0.91, 94],
      [-b, 65],
      [-b, fore + 15],
      [-b * 0.93, fore - 4],
      [-b * 0.74, -79],
      [-b * 0.41, -91],
    ];
    hull(outline, kind === 'sightseeing' ? orange : color, deck, 10);
    bowGear(10);
    for (const k of sides)
      rail(
        [
          [0, -99],
          [k * b * 0.4, -91],
          [k * b * 0.72, -79],
          [k * b * 0.9, fore - 4],
        ],
        10,
      );
    if (cruise) {
      // Terraced decks, two banks of enclosed lifeboats and a lido.
      cabin(b * 0.98, -77, 93, 10, 9);
      for (let i = 0; i < 3; i++) cabin(b * (0.9 - i * 0.04), -69 + i * 3, 83 - i * 6, 19 + i * 7, 7);
      for (const k of ordered)
        for (let i = 0; i < 6; i++) {
          const y = -49 + i * 21;
          layer(rect(k * b * 0.93, y, 4.5, 15), 18, 22, '#a63b23', orange);
          if (fine) slab(k * b * 0.93, y, 2, 10, 22, '#ffcf72');
        }
      cabin(b * 0.94, -66, -47, 40, 7);
      slab(0, -8, b * 1.35, 57, 40, deck);
      layer(rect(0, -10, b * 0.82, 32), 40, 42, white, '#049cc4');
      slab(0, -9, b * 0.59, 23, 42, '#6af5f5');
      for (const k of sides) {
        if (detail) for (let j = 0; j < 5; j++) slab(k * b * 0.57, -29 + j * 10, 3, 6, 41, white);
        disc(k * b * 0.51, -37, 43, 3.3, white, steel);
      }
      layer(rect(0, 36, b * 0.84, 24), 40, 54, color, orange);
      slab(0, 36, b * 0.65, 18, 54, navy);
      mast(-49, 47);
    } else if (kind === 'launch') {
      slab(0, 91, b * 1.35, 13, 10, '#b78253');
      slab(0, -62, b * 0.9, 28, 10, white);
      cabin(b * 0.89, -43, 57, 10, 12, glass);
      cabin(b * 0.72, -25, 45, 22, 9);
      slab(0, 2, b * 1.03, 33, 31, '#5e8292');
      for (const k of sides) slab(k * b * 0.42, 69, b * 0.56, 16, 10, white);
      mast(34, 31);
    } else if (kind === 'sightseeing') {
      cabin(b * 0.92, -61, 80, 10, 16, deck);
      for (let j = 0; j < 6; j++)
        for (const k of sides) {
          slab(k * b * 0.46, -12 + j * 14, b * 0.61, 9, 26, color);
          slab(k * b * 0.46, -9 + j * 14, b * 0.62, 3, 26, white);
        }
      cabin(b * 0.7, -58, -24, 26, 12);
      for (const k of sides)
        rail(
          [
            [k * b * 0.87, -29],
            [k * b * 0.87, 77],
            [0, 77],
          ],
          26,
        );
      layer(rect(0, 46, b * 1.59, 46), 31, 36, steel, safety);
      for (let j = -2; j <= 2; j++) slab(j * b * 0.33, 46, b * 0.17, 45, 36, white);
      mast(-32, 38);
    } else {
      const fast = kind === 'express';
      cabin(b * 0.92, fast ? -46 : -62, 77, 10, 16);
      cabin(b * 0.72, fast ? -37 : -54, fast ? 51 : 27, 26, 13);
      slab(0, fast ? 9 : -10, b * 1.08, fast ? 69 : 44, 39, color);
      for (const k of sides) {
        rail(
          [
            [k * b * 0.95, 53],
            [k * b * 0.86, 91],
            [0, 97],
          ],
          11,
        );
        vent(k * b * 0.27, fast ? 22 : 0, 39, 9);
        if (fast) rafts(k * b * 0.36, -3, 39);
        if (detail) ring(k * b * 0.72, 65, 26);
      }
      if (!fast) {
        layer(rect(0, 47, b * 0.57, 19), 26, 45, orange, safety);
        slab(0, 47, b * 0.43, 13, 45, navy);
      } else {
        slab(0, 36, b * 1.08, 7, 39, safety);
      }
      mast(fast ? -29 : -43, 39);
    }
  }
}
