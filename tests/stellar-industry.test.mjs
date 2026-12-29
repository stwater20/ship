import test from 'node:test';
import assert from 'node:assert/strict';
import {
  act,
  build,
  choices,
  compensation,
  counter,
  designs,
  develop,
  dispatch,
  enlist,
  equip,
  gearStats,
  hulls,
  initial,
  kit,
  load,
  prizes,
  projects,
  rating,
  refit,
  roster,
  sortie,
} from '../fleet/engine.js';

function finish(g, n) {
  const battle = sortie(g, n);
  let result;
  while (!battle.done) result = act(g, battle, counter[battle.threat]);
  return result;
}
const restore = (g) => load(JSON.stringify(g));

test('A new player can build, develop equipment, form a squadron and sail in one visit', () => {
  const g = initial();
  const early = designs(g).filter((p) => p.required === 0 && p.cost <= g.steel);
  assert.ok(early.length >= 2);
  assert.ok(build(g, 'sendai'));
  assert.ok(develop(g, 'f1m'));
  assert.ok(equip(g, 'sendai', 'f1m'));
  assert.ok(enlist(g, 'sendai', 0));
  assert.ok(dispatch(g, 'kongo'));
  assert.equal(g.port.built, 1);
  assert.equal(g.port.developed, 1);
  assert.equal(g.steel, 16);
  assert.equal(g.cleared, 0);
  assert.equal(sortie(g, 1), null);
  assert.ok(designs(g).find((p) => p.id === 'sendai').owned);
  assert.deepEqual(restore(g), g);
  assert.equal(finish(g, 0).prize, 'yukikaze');
  assert.deepEqual(restore(g), g);
});

test('Every ship can be built ahead of its prize, without bypassing the chart or paying twice', () => {
  const g = initial();
  const plans = designs(g);
  assert.deepEqual(new Set(plans.map((p) => p.id)), new Set(prizes));
  for (const p of plans) {
    const fresh = initial();
    fresh.steel = p.cost;
    assert.ok(p.required < prizes.indexOf(p.id) + 1);
    if (p.required) {
      fresh.cleared = p.required - 1;
      assert.equal(build(fresh, p.id), false);
    }
    fresh.cleared = p.required;
    assert.ok(build(fresh, p.id));
    assert.equal(fresh.steel, 0);
    fresh.steel = p.cost;
    assert.equal(build(fresh, p.id), false);
    assert.equal(fresh.steel, p.cost);
    assert.equal(fresh.port.built, 1);
    assert.equal(fresh.cleared, p.required);
  }
  for (const key of ['kongo', 'not-a-ship', 'constructor', '__proto__', null]) {
    assert.equal(build(g, key), false);
    assert.equal(develop(g, key), false);
  }
  g.steel = 0;
  assert.equal(build(g, 'mutsuki'), false);
  assert.equal(develop(g, 'rangefinder'), false);
  assert.deepEqual(g, { ...initial(), steel: 0 });
});

test('First-clear compensation preserves the trained ship, loadout and refits and pays only once', () => {
  const g = initial();
  g.steel = 300;
  assert.ok(build(g, 'yukikaze'));
  assert.ok(refit(g, 'yukikaze'));
  assert.ok(equip(g, 'yukikaze', 'torp'));
  assert.ok(enlist(g, 'yukikaze', 0));
  const ship = g.ships.yukikaze;
  const old = g.steel;
  const result = finish(g, 0);
  assert.ok(result.won);
  assert.equal(result.prize, undefined);
  assert.equal(result.compensation, compensation('yukikaze'));
  assert.equal(result.reward, 90 + result.compensation);
  assert.equal(g.steel, old + result.reward);
  assert.equal(g.ships.yukikaze, ship);
  assert.deepEqual(ship, { xp: result.xp, tune: 1, gear: 'torp' });
  assert.equal(roster(g).length, 5);
  assert.deepEqual(restore(g), g);
  const replay = finish(g, 0);
  assert.equal(replay.compensation, undefined);
  assert.equal(replay.reward, 42);
});

test('Every workshop design has a class restriction, a stat gain per rank and a final cap', () => {
  const g = initial();
  g.steel = 100000;
  assert.ok(projects(g).length >= 6);
  for (const { key, types, max } of projects(g)) {
    assert.ok(kit[key][0] && kit[key][5] && types.length);
    assert.equal(equip(g, 'kongo', key), false);
    let previous;
    for (let rank = 1; rank <= max; rank++) {
      const plan = projects(g).find((p) => p.key === key);
      assert.equal(plan.rank, rank - 1);
      const old = g.steel;
      if (plan.required) {
        g.cleared = plan.required - 1;
        assert.equal(develop(g, key), false);
      }
      g.cleared = plan.required;
      const expected = gearStats(g, key, rank);
      assert.ok(develop(g, key));
      assert.equal(g.steel, old - plan.cost);
      assert.deepEqual(gearStats(g, key), expected);
      if (previous) assert.ok(expected.some((n, i) => n > previous[i]));
      previous = expected;
      for (const { id, type } of hulls) {
        assert.equal(choices(id).includes(key), false);
        assert.equal(choices(id, g).includes(key), types.includes(type));
        if (g.ships[id]) assert.equal(equip(g, id, key), types.includes(type));
      }
    }
    const done = g.steel;
    assert.equal(develop(g, key), false);
    assert.equal(g.steel, done);
  }
  assert.equal(
    g.port.developed,
    projects(g).reduce((sum, p) => sum + p.max, 0),
  );
});

test('Upgrading a fitted design changes the active fleet without re-equipping it', () => {
  const g = initial();
  for (let n = 0; n < 3; n++) finish(g, n);
  assert.ok(develop(g, 'rangefinder'));
  assert.ok(equip(g, 'kongo', 'rangefinder'));
  const before = rating(g, 'kongo');
  const a = act(g, sortie(g, 0), 0);
  assert.ok(develop(g, 'rangefinder'));
  const b = act(g, sortie(g, 0), 0);
  assert.ok(rating(g, 'kongo').power > before.power);
  assert.ok(b.hits[0] > a.hits[0] && b.output > a.output);
  assert.deepEqual(restore(g), g);
});

test('Legacy fleets and malformed industry data cannot bypass design gates', () => {
  const g = initial();
  finish(g, 0);
  assert.ok(equip(g, 'akagi', 'kate'));
  const { built, research, port, ...legacy } = g;
  assert.deepEqual(restore(legacy), g);
  const fixed = restore({
    ...legacy,
    built: ['yamato', 'mutsuki', 'mutsuki', 'constructor', 'akagi', null],
    research: { bad: 2, suisei: 1, compass: -2, f1m: 1, rangefinder: 3 },
    ships: { ...legacy.ships, mutsuki: { gear: 'f1m' }, yamato: { gear: 'suisei' } },
    team: ['yamato', 'mutsuki', 'fubuki', 'akagi'],
  });
  assert.deepEqual(fixed.built, ['mutsuki']);
  assert.deepEqual(fixed.research, { f1m: 1 });
  assert.equal(fixed.ships.mutsuki.gear, choices('mutsuki')[0]);
  assert.equal(fixed.ships.yamato, undefined);
  assert.deepEqual(fixed.team, initial().team);
});
