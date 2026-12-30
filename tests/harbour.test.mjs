import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { modelArt, panorama, ROSTER } from '../fleet.js';
import { berth } from '../harbour.js';
import { equipmentFor } from '../equipment.js';
import { equipmentIcon } from '../ships/equipment-icons.mjs';

const asset = (path) => readFileSync(new URL('../' + path, import.meta.url));
const html = (path) => asset(path).toString('utf8');

test('Each berth and ship page use the same transparent model and ship-specific illustration', () => {
  const images = new Set();
  for (const ship of ROSTER) {
    const name = modelArt(ship);
    const data = asset(name);
    // The model renderer writes extended WebP with an alpha channel.
    assert.equal(data.toString('ascii', 8, 16), 'WEBPVP8X', name);
    assert.ok(data[20] & 0x10, name);
    assert.equal(data.readUIntLE(24, 3) + 1, 780, name);
    assert.equal(data.readUIntLE(27, 3) + 1, 260, name);
    const page = html('ships/' + ship.id + '.html');
    assert.ok(page.includes('../' + name), ship.id);
    const art = panorama(ship);
    assert.ok(page.includes('../' + art), ship.id);
    assert.ok(art.endsWith('/' + ship.id + '.webp'));
    assert.equal(asset(art).toString('ascii', 8, 12), 'WEBP');
    const locked = berth(ship, false, false);
    assert.ok(locked.includes('src="' + name + '"'));
    assert.match(locked, /未研發/);
    assert.doesNotMatch(berth(ship, true, false), /未研發/);
    images.add(name);
  }
  assert.equal(images.size, ROSTER.length);
});

test('The pictorial equipment index covers every entry shown in the ship log', () => {
  for (const ship of ROSTER) {
    const page = html('ships/' + ship.id + '.html');
    for (const entry of equipmentFor(ship)) {
      assert.ok(page.includes(entry.name), ship.id);
      assert.match(equipmentIcon(entry.name), /<svg class="instrument"/);
    }
  }
});

test('Harbour shares its first image with the social card and exposes the other three stations in HTML', () => {
  const page = html('index.html');
  const image = panorama(ROSTER[0]);
  assert.ok(page.includes('id="painting" src="' + image + '"'));
  assert.ok(page.includes('rel="preload" href="' + image + '"'));
  assert.ok(page.includes('property="og:image" content="https://ship.sectools.tw/' + image + '"'));
  for (const domain of ['train', 'airplane', 'car']) {
    assert.ok(page.includes('href="https://' + domain + '.sectools.tw/"'));
  }
  assert.doesNotMatch(page, /↗/);
});
