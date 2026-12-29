import test from 'node:test';
import assert from 'node:assert/strict';
import { initial, load, enlist, build, dispatch, equip } from '../fleet/engine.js';
import { expand, capacity, remodel, stock } from '../fleet/industry.js';
import {
  W,
  H,
  ports,
  berth,
  water,
  distance,
  course,
  steer,
  nearby,
  arrive,
  atHome,
  captain,
  stamp,
  explore,
  tonnage,
  unlocked,
  knots,
  sighting,
  survey,
  blankSea,
} from '../fleet/atlas.js';

const reload = (g) => load(JSON.stringify(g));
const destinations = ports.map((_, i) => berth(i));

// Sail along computed waypoints, including intermediate passages around land.
// No teleporting to the target and no preloaded resources.
function sail(g, i) {
  const path = course(g.sea, berth(i));
  assert.ok(path.length);
  for (const point of path) {
    if (distance(g.sea, point) === 0) continue;
    assert.ok(steer(g, point.x - g.sea.x, point.y - g.sea.y));
  }
  assert.equal(nearby(g.sea), i);
  return arrive(g, i);
}

test('Every berth and the open sea connect by navigable courses around the islands', () => {
  const starts = [...destinations];
  for (let x = 50; x < W; x += 160) {
    for (let y = 50; y < H; y += 160) if (water({ x, y })) starts.push({ x, y });
  }
  for (const [i, destination] of destinations.entries()) {
    assert.equal(nearby(destination), i);
    assert.ok(water(destination));
    assert.ok(!water(ports[i]));
    assert.deepEqual(course(destination, ports[i]), []);
    for (const from of starts) {
      const path = course(from, destination);
      assert.deepEqual(path.at(-1), destination);
      let a = from;
      for (const b of path) {
        const steps = Math.ceil(distance(a, b) / 3);
        for (let j = 1; j <= steps; j++) {
          const p = { x: a.x + ((b.x - a.x) * j) / steps, y: a.y + ((b.y - a.y) * j) / steps };
          if (!water(p)) assert.fail(JSON.stringify({ from, destination, a, b, p }));
        }
        a = b;
      }
    }
  }
});

test('Manual helm stops at map edges and cannot cross land even if the endpoint is clear', () => {
  const g = initial();
  for (const offset of [
    [0, 0],
    [Infinity, 0],
    [1, NaN],
    [0, -100],
  ]) {
    assert.equal(steer(g, ...offset), false);
  }
  const dest = { x: g.sea.x, y: ports[0].y - 120 };
  assert.ok(water(dest));
  assert.equal(steer(g, 0, dest.y - g.sea.y), false);
  assert.deepEqual(g.sea, blankSea());
  assert.ok(steer(g, -W * 2, 0));
  assert.ok(steer(g, 0, -H * 2));
  assert.equal(steer(g, -1, -1), false);
  assert.ok(water(g.sea));
  assert.equal(nearby(g.sea), -1);
  assert.equal(arrive(g, 0), false);
  assert.equal(atHome(g), false);
  assert.deepEqual(reload(g), g);
  assert.equal(sail(g, 0).xp, 0);
  assert.deepEqual(g.sea, blankSea());
});

test('The first cargo unlocks new destinations and pays for a faster ship only after unloading', () => {
  let g = initial();
  g.steel = 0;
  const id = captain(g),
    speed = knots(g, id);
  assert.equal(arrive(g, 1), false);
  assert.equal(sail(g, 3), false);
  assert.equal(stamp(g, 3), false);
  assert.equal(explore(g, 3, 0), false);
  assert.deepEqual(g.sea.seen, []);
  assert.deepEqual(sail(g, 1), { first: true });
  assert.ok(stamp(g, 1));
  assert.ok(explore(g, 1, 0));
  assert.equal(explore(g, 1, 1), false);
  assert.equal(arrive(g, 0), false);
  assert.equal(expand(g, 'beacon'), false);
  assert.equal(remodel(g, id, 'drive'), false);
  assert.deepEqual(stock(g), { wood: 0, parts: 0, steel: 0 });
  g = reload(g);
  assert.deepEqual(sail(g, 0), { wood: 24, parts: 10, steel: 6, ship: id, xp: 12 });
  assert.ok(expand(g, 'beacon'));
  assert.ok(remodel(g, id, 'drive'));
  assert.deepEqual(stock(g), { wood: 4, parts: 0, steel: 1 });
  assert.equal(knots(g, id), speed + 2);
  assert.ok(unlocked(g, 3) && unlocked(g, 4) && !unlocked(g, 5));
  assert.deepEqual(reload(g), g);
});

test('Two stops share the hold, survive reload and pay out once to the ship that left port', () => {
  let g = initial();
  assert.ok(enlist(g, 'akagi', 0));
  assert.ok(sail(g, 1));
  assert.ok(steer(g, -15, 8));
  assert.equal(stamp(g, 1), false);
  assert.equal(explore(g, 1, 1), false);
  assert.ok(arrive(g, 1));
  assert.ok(stamp(g, 1));
  assert.ok(explore(g, 1, 1));
  assert.ok(tonnage(g.sea.cargo) * 2 <= capacity(g));
  assert.equal(explore(g, 1, 1), false);
  assert.ok(steer(g, -15, 8));
  assert.equal(stamp(g, 2), false);
  assert.equal(explore(g, 2, 0), false);
  assert.deepEqual(reload(g), g);
  g = reload(g);
  assert.ok(sail(g, 2));
  assert.ok(stamp(g, 2));
  assert.ok(tonnage(g.sea.cargo) + tonnage(ports[2].jobs[0].cargo) > capacity(g));
  assert.equal(explore(g, 2, 0), false);
  assert.ok(explore(g, 2, 1));
  assert.deepEqual(g.sea.cargo, { wood: 18, parts: 17, steel: 7 });
  assert.deepEqual(sail(g, 1), { first: false });
  assert.equal(stamp(g, 1), false);
  assert.equal(explore(g, 1, 1), false);
  assert.deepEqual(reload(g), g);
  g = reload(g);
  const report = sail(g, 0);
  assert.deepEqual(report, { ship: 'akagi', wood: 18, parts: 17, steel: 7, xp: 24 });
  assert.deepEqual(stock(g), { wood: 18, parts: 17, steel: 127 });
  assert.equal(g.ships.akagi.xp, 24);
  assert.equal(g.ships.kongo.xp, 0);
  assert.deepEqual(g.sea, { ...blankSea(), seen: [1, 2], stamps: [1, 2], runs: 1 });
  const paid = reload(g);
  arrive(paid, 0);
  assert.deepEqual(paid, g);
  assert.deepEqual(sail(paid, 1), { first: false });
  assert.equal(stamp(paid, 1), false);
  assert.ok(explore(paid, 1, 1));
});

test('Repeat voyages alone can open every harbor and carry the heaviest cargo', () => {
  const g = initial();
  function delivery(i, job = 0) {
    const first = !g.sea.seen.includes(i);
    assert.deepEqual(sail(g, i), { first });
    assert.equal(stamp(g, i), first);
    assert.ok(explore(g, i, job));
    assert.ok(sail(g, 0).xp);
  }
  delivery(1);
  assert.ok(expand(g, 'beacon'));
  delivery(4);
  assert.ok(expand(g, 'beacon'));
  assert.ok(unlocked(g, 5) && !unlocked(g, 6));
  assert.ok(sail(g, 5));
  assert.ok(stamp(g, 5));
  assert.equal(explore(g, 5, 0), false);
  assert.ok(explore(g, 5, 1));
  assert.ok(sail(g, 0));
  delivery(2);
  delivery(3);
  delivery(1);
  assert.ok(expand(g, 'beacon'));
  assert.ok(expand(g, 'wharf'));
  delivery(5);
  delivery(6);
  assert.deepEqual(new Set(g.sea.stamps), new Set([1, 2, 3, 4, 5, 6]));
  assert.equal(g.cleared, 0);
  assert.deepEqual(reload(g), g);
});

test('Legacy fleets keep their loadout. Damaged saves only restore valid stops, cargo and discoveries', () => {
  const g = initial();
  assert.ok(build(g, 'yukikaze'));
  assert.ok(equip(g, 'yukikaze', 'torp'));
  assert.ok(dispatch(g, 'yukikaze'));
  const { sea, industry, ...legacy } = g;
  assert.deepEqual(reload(legacy), g);
  const bad = {
    ...berth(2),
    angle: 20,
    ship: 'akagi',
    runs: -3,
    seen: [2, 2, 1, 0, 3, -1, '1', 9, null, { toString: null }],
    stamps: [1, 1, 3, 0],
    stops: [
      null,
      { port: 1, job: -1 },
      { port: 1, job: '0' },
      { port: 1, job: 0 },
      { port: 1, job: 1 },
      { port: 2, job: 1 },
      { port: 3, job: 0 },
    ],
    cargo: { wood: 1000000, parts: 5000, steel: 99999 },
  };
  const repaired = reload({ ...g, sea: bad });
  assert.deepEqual(repaired.sea, {
    ...sea,
    ...berth(2),
    ship: 'akagi',
    seen: [2, 1],
    stamps: [1],
    stops: [{ port: 1, job: 0 }],
    cargo: ports[1].jobs[0].cargo,
  });
  for (const patch of [ports[2], { x: -100 }, { y: null }, { ship: 'yamato' }, { ship: '__proto__' }]) {
    const restored = reload({ ...g, sea: { ...bad, ...patch } });
    assert.deepEqual(restored, { ...g, sea: { ...sea, seen: [2, 1], stamps: [1] } });
  }
});

test('A sea sighting awards experience once, survives an empty return and moves with the next delivery', () => {
  let g = initial();
  assert.equal(sighting(g.sea), null);
  assert.equal(survey(g), false);
  for (let r = 0; r < 4; r++) {
    assert.ok(sail(g, 1));
    assert.ok(explore(g, 1, 0));
    sail(g, 0);
    const event = sighting(g.sea),
      xp = g.ships.kongo.xp;
    assert.ok(water(event));
    assert.equal(survey(g), false);
    for (const p of course(g.sea, event)) assert.ok(steer(g, p.x - g.sea.x, p.y - g.sea.y));
    assert.equal(survey(g), event);
    assert.equal(survey(g), false);
    g = reload(g);
    assert.equal(sighting(g.sea), null);
    assert.equal(g.ships.kongo.xp, xp + 18);
    sail(g, 0);
    assert.equal(sighting(reload(g).sea), null);
  }
});
