import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { shoreline } from '../coast/clearance.js';
import { vesselSize, fitToShore, paintModel } from '../coast/models.js';
import { createWakePainter } from '../coast/wake.js';
import { journey, tours, tourProfiles } from '../coast/voyages.js';
import { waterAt } from '../coast/water.js';

const kinds = [
  ...new Set(
    Object.values(tourProfiles)
      .flat()
      .map((ship) => ship.kind),
  ),
];
test('Zoom adds detail within a phone viewport and preserves published proportions', () => {
  for (const kind of kinds) {
    const [overview, mid, close] = [1, 4, 30].map((z) => vesselSize({ kind }, z, 240, true));
    assert.ok(overview.length < mid.length && mid.length < close.length);
    assert.ok(close.length >= 142 && close.length <= 156);
  }
  const boat = { kind: 'catamaran', length: 30.95, beam: 10 };
  const { length, beam } = vesselSize(boat, 90, 600);
  assert.ok(Math.abs(beam / length - boat.beam / boat.length) < 0.005);
});

for (const [key, routes] of Object.entries(tours)) {
  test(key + ' · the four hull corners remain in charted water while inspecting every scenic route', () => {
    const { tiles } = JSON.parse(readFileSync(new URL('../coast/data/' + key + '.json', import.meta.url)));
    const coast = shoreline(tiles);
    const scale = 2.25;
    for (const [i, route] of routes.entries()) {
      const ship = journey(route, i);
      const size = vesselSize(ship, 40, 600, true);
      for (let time = 0; time < 112; time += 0.5) {
        const { point, course, hullCourse } = ship.at(time);
        const { length, beam } = fitToShore(size, point, scale, coast);
        const a = ((hullCourse ?? course) * Math.PI) / 180;
        for (const side of [-1, 1])
          for (const end of [-1, 1]) {
            const x = point[0] + (Math.sin(a) * end * length + Math.cos(a) * side * beam) / (2 * scale);
            const y = point[1] + (-Math.cos(a) * end * length + Math.sin(a) * side * beam) / (2 * scale);
            assert.ok(waterAt(tiles, x, y), ship.name + ' at ' + time);
          }
      }
    }
  });
}

test('A double-ended ferry keeps the same physical orientation while changing direction at a terminal', () => {
  const ferry = journey(tours.kaohsiung[0], 0);
  const fixed = new Set();
  for (let t = 0; t < 112; t += 0.25) {
    const sample = ferry.at(t);
    if (sample.progress === 1) fixed.add(sample.hullCourse);
  }
  assert.equal(fixed.size, 1);
});

function drawing() {
  const operations = [];
  const ctx = { globalAlpha: 1, createLinearGradient: () => ({ addColorStop() {} }) };
  for (const op of [
    'arc',
    'lineTo',
    'moveTo',
    'setTransform',
    'quadraticCurveTo',
    'rotate',
    'translate',
    'save',
    'restore',
    'setLineDash',
    'fill',
    'stroke',
    'beginPath',
    'closePath',
  ]) {
    ctx[op] = (...args) => {
      assert.ok(args.flat().every(Number.isFinite), op);
      operations.push(op);
    };
  }
  return { ctx, operations, canvas: { style: {}, dataset: {}, getContext: () => ctx } };
}

test('All hulls render in day and dusk, cache identical poses and reveal more geometry up close', () => {
  for (const kind of kinds) {
    const { canvas, operations } = drawing();
    const opts = { kind, color: '#1177cc', course: 65, ...vesselSize({ kind }, 1, 500) };
    paintModel(canvas, opts);
    const small = operations.length;
    paintModel(canvas, opts);
    assert.equal(operations.length, small);
    paintModel(canvas, { ...opts, dusk: true, course: 216, ...vesselSize({ kind }, 18, 500) });
    assert.ok(operations.length > small * 2, kind);
  }
});

test('Stationary reports have no wake and the spray gains detail at close range', () => {
  const draw = createWakePainter();
  for (const kind of kinds) {
    const { ctx, operations } = drawing();
    const boat = {
      x: 200,
      y: 300,
      id: kind,
      kind,
      course: 27,
      stamp: 0,
      point: [11, 20],
      scale: 1,
      ...vesselSize({ kind }, 1, 500),
    };
    draw(ctx, { ...boat, speed: 0 });
    assert.equal(operations.length, 0);
    draw(ctx, { ...boat, speed: 12 });
    const small = operations.length;
    assert.ok(small > 0);
    draw(ctx, {
      ...boat,
      speed: 14,
      stamp: 0.2,
      point: [25, 8],
      course: 51,
      ...vesselSize({ kind }, 18, 500),
    });
    assert.ok(operations.length > small * 2);
    draw.clear(kind);
  }
});
