import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3, Color } from '../vendor/three.module.js';
import { SHIPS } from '../fleet.js';
import { buildVessel } from '../fleet-models.js';
import { drawVessel } from '../chart-art.js';

const finishes = { indigo: '#ffd067', frost: '#56b4bd' };

test('Both expedition paints reach the stern and hull without changing movement, guns or silhouettes', () => {
  for (const { id, type, index } of SHIPS) {
    const plain = buildVessel(id, type, index, true);
    const bounds = new Box3().setFromObject(plain, true);
    for (const [livery, accent] of Object.entries(finishes)) {
      const ship = buildVessel(id, type, index, true, livery);
      assert.deepEqual(ship.userData, plain.userData, id);
      assert.deepEqual(new Box3().setFromObject(ship, true), bounds, id);
      assert.deepEqual(
        ship.children.map((mesh) => [mesh.name, mesh.position, mesh.userData.station]),
        plain.children.map((mesh) => [mesh.name, mesh.position, mesh.userData.station]),
      );
      const { color, position } = ship.children[0].geometry.attributes;
      assert.equal(color.count, position.count);
      const { r, g, b } = new Color(accent);
      let onHull = false,
        onDeck = false;
      for (let i = 0; i < color.count; i++) {
        if (
          position.getZ(i) > -12 ||
          Math.abs(color.getX(i) - r) + Math.abs(color.getY(i) - g) + Math.abs(color.getZ(i) - b) > 1e-5
        )
          continue;
        const y = position.getY(i);
        if (y >= 1 && y < 2) onHull = true;
        if (type === 'CV' ? Math.abs(y - ship.userData.deckY + 0.089) < 0.001 : y > 2.3) onDeck = true;
      }
      assert.ok(onHull && onDeck, id + ' ' + livery);
    }
  }
});

test('An unknown livery and a subsequent unpainted actor retain standard paint', () => {
  const paint = (livery) =>
    buildVessel('akagi', 'CV', 1, false, livery).children[0].geometry.attributes.color.array;
  const baseline = paint('standard');
  assert.notDeepEqual(paint('indigo'), baseline);
  assert.deepEqual(paint('unavailable'), baseline);
  assert.deepEqual(paint(), baseline);
});

function chartColors(ship, livery) {
  const colors = new Set();
  let depth = 0;
  const ctx = {
    createLinearGradient: () => ({ addColorStop: (_, c) => colors.add(c) }),
    save: () => depth++,
    restore: () => depth--,
    set fillStyle(c) {
      colors.add(c);
    },
    set strokeStyle(c) {
      colors.add(c);
    },
  };
  for (const op of [
    'arc',
    'clip',
    'rect',
    'strokeRect',
    'fillRect',
    'bezierCurveTo',
    'quadraticCurveTo',
    'lineTo',
    'moveTo',
    'rotate',
    'translate',
    'scale',
    'fill',
    'stroke',
    'beginPath',
    'closePath',
  ])
    ctx[op] = (...args) => assert.ok(args.every(Number.isFinite), op);
  drawVessel(ctx, ship, { x: 2, z: 4, yaw: 0, vF: 0 }, '#abcdef', 1, null, 100, 0, livery);
  assert.equal(depth, 0);
  assert.ok(colors.has('#abcdef'), 'preserve friendly marking');
  return colors;
}

test('The chart paints each hull while retaining player markings and restoring clipping', () => {
  for (const ship of SHIPS) {
    const plain = chartColors(ship);
    for (const [livery, accent] of Object.entries(finishes)) {
      assert.ok(chartColors(ship, livery).has(accent), ship.id);
      assert.ok(!plain.has(accent), ship.id);
    }
  }
});
