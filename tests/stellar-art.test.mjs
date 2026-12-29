import assert from 'node:assert/strict';
import test from 'node:test';
import { SHIPS } from '../fleet.js';
import { shipSprite, smokeOutlet } from '../fleet/pixel-ships.js';
import { drawWater } from '../fleet/waters.js';
import { exchange } from '../fleet/sortie-fx.js';

function fakeDocument(t) {
  const previous = globalThis.document;
  t.after(() => {
    if (previous === undefined) delete globalThis.document;
    else globalThis.document = previous;
  });
  globalThis.document = {
    createElement(tagName) {
      const pixels = new Array(240 * 112).fill('');
      const context = {
        save() {},
        restore() {},
        translate() {},
        scale() {},
        fillRect(x, y, w, h) {
          assert.ok([x, y, w, h].every(Number.isFinite));
          for (let j = y; j < y + h; j++) {
            pixels.fill(this.fillStyle, j * 240 + x, j * 240 + x + w);
          }
        },
      };
      return { tagName, getContext: () => context, pixels, style: {}, setAttribute() {}, animate() {} };
    },
  };
}

test('Every ship and refit has its own miniature and the smoke source stays on the hull', (t) => {
  fakeDocument(t);
  const unique = new Set();
  for (const { id, type } of SHIPS) {
    const stack = smokeOutlet(id);
    if (type === 'CV') assert.equal(stack, null);
    else assert.ok(stack[0] > 0 && stack[0] < 240 && stack[1] > 0 && stack[1] < 90);
    for (let rank = 0; rank <= 5; rank++) {
      const ship = shipSprite(id, rank);
      assert.equal(ship.width, 240);
      assert.equal(ship.height, 112);
      assert.equal(shipSprite(id, rank), ship);
      assert.ok(ship.pixels.filter(Boolean).length > 1400);
      unique.add(ship.pixels.join('|'));
    }
  }
  assert.equal(unique.size, SHIPS.length * 6);
});

test('Each sea is distinct and changes over time, including after a resize and return', () => {
  const ctx = {
    createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: (frame) => {
      ctx.result = frame.data.slice();
    },
  };
  const seas = new Set();
  for (let n = 0; n < 5; n++) {
    drawWater(ctx, 164, 88, 0, n);
    const first = ctx.result;
    assert.ok(first.every((v, i) => i % 4 !== 3 || v === 255));
    seas.add(Buffer.from(first).toString('base64'));
    drawWater(ctx, 164, 88, 1, n);
    assert.notDeepEqual(ctx.result, first);
    drawWater(ctx, 280, 245, 2, n);
    drawWater(ctx, 164, 88, 0, n);
    assert.deepEqual(ctx.result, first);
  }
  assert.equal(seas.size, 5);
});

test('Carriers on both sides launch aircraft, and reduced motion skips the sequence', (t) => {
  fakeDocument(t);
  const actors = [{ id: 'akagi', type: 'CV' }];
  const gear = { akagi: { gear: 'kate' } };
  const effects = [];
  const target = {
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 240, height: 112 }),
    animate() {},
  };
  const field = {
    ...target,
    querySelector: () => target,
    querySelectorAll: () => [target],
    appendChild: (p) => effects.push(p),
  };
  exchange(field, actors, gear, 'kaga', true, 0);
  assert.equal(effects.length, 0);
  exchange(field, actors, gear, 'kaga', true, 1450);
  assert.equal(effects.filter((p) => p.className === 'wing').length, 4);
  assert.ok(!effects.some((p) => p.className.includes('shell')));
});

test('Twelve permanent drydock upgrades remain visible even after full maintenance', (t) => {
  fakeDocument(t);
  for (const id of ['kongo', 'akagi', 'kuma', 'fubuki']) {
    const sprites = new Set();
    for (let rank = 0; rank <= 12; rank++) {
      const ship = shipSprite(id, 5, rank);
      assert.equal(shipSprite(id, 5, rank), ship);
      sprites.add(ship.pixels.join('|'));
    }
    assert.equal(sprites.size, 13);
  }
});
