import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { restoreService, recordBattle, collectHonour, honourList } from '../honours.js';
import { SHIPS, panorama } from '../fleet.js';

const records = () => ({
  wins: new Set(),
  fleetStars: [0, 0, 0, 0],
  book: { clears: 0, run: null },
  complete: new Set(),
  owned: new Set(SHIPS.filter((s) => s.starter).map((s) => s.id)),
});
test('Legacy records qualify on first visit; payments are idempotent after a reload', () => {
  const s = restoreService();
  const r = records();
  r.wins.add(2);
  r.fleetStars[2] = 3;
  r.book.clears = 1;
  r.complete.add('1');
  r.complete.add('shimakaze');
  assert.deepEqual(
    honourList(s, r)
      .filter((a) => a.done)
      .map((a) => a.id),
    ['duel', 'escort', 'coast', 'story', 'expedition'],
  );
  assert.equal(collectHonour(s, r, 'duel'), 60);
  assert.equal(collectHonour(s, r, 'duel'), 0);
  assert.equal(collectHonour(restoreService(JSON.parse(JSON.stringify(s))), r, 'duel'), 0);
  assert.equal(collectHonour(s, r, 'counter'), 0);
  assert.equal(collectHonour(s, r, 'bogus'), 0);
});
test('Only completed matches count towards battles, successful counters and wins', () => {
  const s = restoreService({ paid: ['wrong', 'wing', 'wing'], counters: -5, rings: '3', victories: 900 });
  assert.deepEqual(s.paid, ['wing']);
  assert.equal(s.rings, 0);
  recordBattle(s, { counterHits: 10 });
  assert.equal(s.battles + s.counters + s.victories, 0);
  recordBattle(s, { result: 'loss', counterHits: 2 });
  recordBattle(s, { result: 'win' });
  assert.deepEqual([s.battles, s.counters, s.victories], [2, 2, 1]);
  assert.equal(collectHonour(s, records(), 'counter'), 100);
});
test('Partial passages and two flight rings do not pay; threshold feats do', () => {
  const s = restoreService({ rings: 2 });
  const r = records();
  r.book.run = { route: [0, 1, 3] };
  assert.equal(collectHonour(s, r, 'expedition'), 0);
  assert.equal(collectHonour(s, r, 'wing'), 0);
  assert.equal(collectHonour(s, r, 'collection'), 0);
  s.rings++;
  r.owned = new Set(SHIPS.slice(0, 12).map((s) => s.id));
  assert.equal(collectHonour(s, r, 'wing'), 80);
  assert.equal(collectHonour(s, r, 'collection'), 120);
});
test('Every honour has a medal and every sailing panorama is 1672 × 941', () => {
  for (const a of honourList(restoreService(), records())) {
    const svg = readFileSync(new URL('../art/badges/' + a.id + '.svg', import.meta.url), 'utf8');
    assert.match(svg, /viewBox="0 0 180 180"/);
  }
  for (const ship of SHIPS) {
    const bytes = readFileSync(new URL('../' + panorama(ship), import.meta.url));
    const off = bytes.indexOf('VP8 ');
    assert.ok(off >= 12, ship.id);
    assert.equal(bytes.readUInt16LE(off + 14) & 0x3fff, 1672, ship.id);
    assert.equal(bytes.readUInt16LE(off + 16) & 0x3fff, 941, ship.id);
  }
});
