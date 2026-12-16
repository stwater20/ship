import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getPlayArea } from '../viewport.js';

const box = (top, height) => ({ top, height, bottom: top + height, width: 1005 });
test('Expanded and collapsed host anchors leave room for the handle', () => {
  assert.deepEqual(getPlayArea(720, [box(499, 221)]), { top: 0, bottom: 249, available: 471 });
  assert.deepEqual(getPlayArea(720, [box(720, 221)]), { top: 0, bottom: 28, available: 692 });
  assert.deepEqual(getPlayArea(720, []), { top: 0, bottom: 0, available: 720 });
});
test('Only visible edge overlays reserve space, once per edge', () => {
  assert.deepEqual(getPlayArea(720, [box(0, 50), box(620, 100), box(670, 50), box(200, 100), box(730, 50)]), {
    top: 78,
    bottom: 128,
    available: 514,
  });
  assert.equal(getPlayArea(390, [box(0, 195), box(195, 195)]).available, 390);
});
