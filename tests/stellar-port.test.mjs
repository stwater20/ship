import test from 'node:test';
import assert from 'node:assert/strict';
import { initial, load, build, develop, equip, enlist, sortie, act, counter } from '../fleet/engine.js';
import { claim, requests } from '../fleet/requests.js';
import { sites, walkable, directions, dist, nearest, walk, locationAt } from '../fleet/streets.js';
import { depart, unload, remaining, clock, voyages } from '../fleet/voyages.js';

test('The five destinations and irregular pier edges are connected by dry routes', () => {
  const starts = [...sites, { x: 833, y: 506 }, { x: 410, y: 650 }];
  for (let x = 0; x < 1672; x += 31) for (let y = 328; y <= 760; y += 49) starts.push(nearest(x, y));
  for (const s of sites) {
    const [left, top, right, bottom] = s.bounds;
    assert.equal(locationAt((left + right) / 2, (top + bottom) / 2)?.id, s.id);
    assert.ok(walkable(s.x, s.y));
    for (const from of starts) {
      let a = from;
      for (const b of directions(from, s)) {
        const steps = Math.ceil(dist(a, b) / 2);
        for (let i = 1; i < steps; i++) {
          const t = i / steps;
          if (!walkable(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t))
            assert.fail(JSON.stringify({ from, a, b, t }));
        }
        a = b;
      }
      assert.equal(dist(a, s), 0);
    }
  }
});

test('Keyboard movement follows the slanted jetty and stops at open water', () => {
  let p = { x: 1324, y: 503 };
  for (let i = 0; i < 52; i++) p = walk(p, 0, 6);
  assert.ok(
    dist(
      p,
      sites.find((s) => s.id === 'expedition'),
    ) < 44,
  );
  assert.ok(walkable(p.x, p.y));
  p = { x: 900, y: 516 };
  assert.equal(walk(p, 0, 7).y, 516);
});

test('A voyage continues across reload and its payout cannot be claimed twice', () => {
  const g = initial(),
    now = Date.now() - 60000;
  assert.equal(depart(g, 3, now), false);
  assert.equal(depart(g, 0, now), true);
  assert.equal(depart(g, 1, now + 1), false);
  assert.equal(unload(g, now + 29999), false);
  const back = load(JSON.stringify(g));
  assert.equal(clock(remaining(back, now + 2000)), '00:00:28');
  assert.equal(unload(back, now + 30000), voyages[0]);
  assert.equal(unload(back, now + 30000), false);
  assert.equal(back.steel, 132);
  assert.equal(back.port.trips, 1);
  for (const route of [-1, 2.5, 3, 999, 'nope']) {
    const invalid = load(JSON.stringify({ ...g, trip: { route, start: now } }));
    assert.equal(invalid.trip, null);
  }
});

test('A fresh port has enough steel for shipbuilding and research before the first exercise', () => {
  const g = initial();
  g.port.visited = ['yard', 'factory', 'dock'];
  assert.ok(build(g, 'yukikaze'));
  assert.ok(develop(g, 'rangefinder'));
  assert.ok(equip(g, 'yukikaze', 'rangefinder'));
  assert.ok(enlist(g, 'yukikaze', 2));
  const b = sortie(g, 0);
  let result;
  while (!b.done) result = act(g, b, counter[b.threat]);
  assert.ok(result.won);
  assert.equal(result.compensation, 40);
  const saved = load(JSON.stringify(g));
  assert.equal(saved.ships.yukikaze.gear, 'rangefinder');
  assert.ok(saved.ships.yukikaze.xp);
  for (const id of ['keel', 'stamp', 'paws', 'wake']) {
    assert.ok(requests(saved).find((j) => j.id === id).ready);
    assert.ok(claim(saved, id));
  }
});
