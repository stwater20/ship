import assert from 'node:assert/strict';
import test from 'node:test';
import { arrive, berth, explore, knots } from '../fleet/atlas.js';
import { initial, load, rating, sortie, hulls } from '../fleet/engine.js';
import {
  restoreIndustry,
  plans,
  expand,
  stock,
  capacity,
  remodel,
  bonuses,
  modRank,
  collect,
  production,
  batchLimit,
  batchSeconds,
} from '../fleet/industry.js';

const stocked = () => {
  const g = initial();
  g.steel = g.industry.wood = g.industry.parts = 10000;
  return g;
};
const start = 1700000000000;
const period = batchSeconds * 1000;

test('One cargo from 杉浦港 can open the next sea and improve any first system, even starting with zero steel', () => {
  for (const key of ['hull', 'drive', 'special']) {
    const g = initial();
    g.steel = 6;
    Object.assign(g.industry, { wood: 24, parts: 10 });
    assert.equal(expand(g, 'beacon'), true);
    assert.equal(g.industry.levels.beacon, 1);
    assert.equal(remodel(g, 'kongo', key), true);
    assert.equal(modRank(g, 'kongo'), 1);
    assert.ok(Object.values(stock(g)).every((n) => n >= 0));
    assert.equal(g.ships.kongo.tune, 0);
    assert.deepEqual(load(JSON.stringify(g)), g);
  }
});

test('All 12 expansions are priced, capped and persistent. Invalid actions never charge resources', () => {
  const g = stocked();
  for (const key of ['wharf', 'beacon', 'mill', 'drydock']) {
    for (let n = 0; n < 3; n++) {
      const before = stock(g);
      const p = plans(g).find((p) => p.key === key);
      assert.ok(p.canBuy);
      assert.ok(expand(g, key, start));
      for (const k of Object.keys(before)) assert.equal(before[k] - stock(g)[k], p.price[k]);
      assert.equal(g.industry.levels[key], n + 1);
      assert.equal(capacity(g), 45 + 20 * g.industry.levels.wharf);
      assert.deepEqual(load(JSON.stringify(g)), g);
    }
    const state = structuredClone(g);
    assert.equal(expand(g, key, start), false);
    assert.deepEqual(g, state);
  }
  const fresh = initial();
  for (const key of ['wharf', 'constructor', '__proto__', 1, [], undefined, '']) {
    assert.equal(expand(fresh, key), false);
    assert.equal(remodel(fresh, key, 'hull'), false);
    assert.equal(remodel(fresh, 'akagi', key), false);
  }
  assert.equal(remodel(fresh, 'akagi', 'hull'), false);
  assert.deepEqual(fresh, initial());
});

test('Drydock gates each permanent system independently. Each hull gains the quoted stats in exercises', () => {
  const g = stocked();
  g.cleared = 20;
  for (const { id } of hulls) {
    const prior = load(JSON.stringify(g));
    const before = rating(prior, id);
    prior.team = [id, ...prior.team.filter((slot) => slot !== id)].slice(0, 4);
    for (let n = 1; n <= 4; n++) {
      if (n > 1) assert.ok(expand(prior, 'drydock'));
      for (const plan of plans(prior, id)) {
        const a = bonuses(prior, id);
        assert.ok(remodel(prior, id, plan.key));
        const b = bonuses(prior, id);
        for (const [stat, gain] of Object.entries(plan.gain)) assert.equal(b[stat] - a[stat], gain);
        const funds = stock(prior);
        assert.equal(remodel(prior, id, plan.key), false);
        assert.deepEqual(stock(prior), funds);
      }
      assert.equal(modRank(prior, id), n * 3);
      const saved = load(JSON.stringify(prior));
      const combat = sortie(saved, 0).actors[0];
      const boost = bonuses(saved, id);
      for (const stat of ['hp', 'power', 'guard', 'recon'])
        assert.equal(combat[stat], before[stat] + boost[stat]);
      assert.equal(boost.speed, n * 2);
      assert.equal(modRank(saved, prior.team[1]), 0);
    }
  }
});

test('Workshop accrues through reload, keeps partial work, pays previous rate at upgrade and pauses at cap', () => {
  const g = stocked();
  assert.equal(collect(g, start), false);
  assert.ok(expand(g, 'mill', start));
  const first = stock(g);
  assert.equal(collect(g, start - 1), false);
  assert.equal(collect(g, start + period - 1), false);
  assert.equal(collect(g, start + period + 1000), 1);
  assert.equal(collect(g, start + period + 1000), false);
  for (const k of Object.keys(first)) assert.equal(stock(g)[k], first[k] + 1);
  const saved = load(JSON.stringify(g));
  const cost = plans(saved).find((p) => p.key === 'mill').price;
  assert.ok(expand(saved, 'mill', start + 3 * period + 1000));
  for (const k of Object.keys(first)) assert.equal(stock(saved)[k], first[k] + 3 - cost[k]);
  assert.equal(collect(saved, start + 4 * period), 2);
  const later = start + 3000 * period;
  assert.deepEqual(production(saved, later), { batches: batchLimit, amount: 2 * batchLimit, remaining: 0 });
  assert.equal(collect(saved, later), 2 * batchLimit);
  assert.equal(collect(saved, later + 1), false);
});

test('Legacy and damaged saves cannot create unowned upgrades or invalid workshop timers', () => {
  const { industry, ...legacy } = initial();
  assert.deepEqual(load(JSON.stringify(legacy)).industry, industry);
  const repaired = restoreIndustry(
    {
      wood: -5,
      parts: Infinity,
      levels: { mill: 1, wharf: 5, beacon: '3', drydock: 1 },
      since: start + 1,
      mods: { kongo: { hull: 2, drive: 3, special: '1', spare: 1 }, yamato: { drive: 1 } },
    },
    ['kongo'],
    start,
  );
  assert.deepEqual(repaired, {
    wood: 0,
    parts: 0,
    levels: { wharf: 0, mill: 1, drydock: 1, beacon: 0 },
    mods: { kongo: { hull: 2 } },
    since: start,
  });
});

test('Twelve round trips fund a flagship engine and a fully expanded port without exercises or waiting', () => {
  let g = initial();
  g.steel = 0;
  const route = [
    ['beacon', [1]],
    ['wharf', [1]],
    ['mill', [3], [1, 1]],
    ['wharf', [1], [2, 1]],
    ['beacon', [2], [1]],
    ['wharf', [4], [1]],
    ['drydock', [4], [3]],
    ['beacon', [1], [5]],
    ['mill', [1], [6]],
    ['drydock', [4], [3]],
    ['mill', [1], [5]],
    ['drydock', [4], [3]],
  ];
  for (const [key, ...stops] of route) {
    const bank = stock(g);
    for (const [port, job = 0] of stops) {
      Object.assign(g.sea, berth(port));
      assert.ok(arrive(g, port));
      assert.ok(explore(g, port, job));
      g = load(JSON.stringify(g));
      assert.deepEqual(stock(g), bank);
    }
    Object.assign(g.sea, berth(0));
    assert.ok(arrive(g, 0));
    assert.ok(expand(g, key, start));
    if (g.sea.runs === 1) {
      const speed = knots(g, g.team[0]);
      assert.ok(remodel(g, g.team[0], 'drive'));
      assert.equal(knots(g, g.team[0]), speed + 2);
    }
  }
  assert.equal(g.sea.runs, 12);
  assert.equal(g.sea.seen.length, 6);
  assert.deepEqual(g.industry.levels, { wharf: 3, mill: 3, drydock: 3, beacon: 3 });
});
