import assert from 'node:assert/strict';
import test from 'node:test';
import {
  advance,
  barrage,
  changeShip,
  cost,
  fleet,
  focus,
  gear,
  limit,
  maxStage,
  newGame,
  plan,
  ratePerMin,
  replay,
  restore,
  snapshot,
  stats,
  types,
  upgrade,
} from '../defense/engine.js';
import { createScene } from '../defense/scene.js';

function step(g, seconds) {
  for (let i = 0; i < seconds * 30; i++) advance(g, 1 / 30);
}
test('The first defence clears unattended and later repairs do not erase equipment or coins', () => {
  const g = newGame();
  step(g, 24);
  assert.equal(g.best, 2);
  assert.equal(g.kills, plan(1).length);
  assert.ok(g.coins > 80);
  for (let i = 0; i < 30 * 120 && g.phase !== 'repair'; i++) advance(g, 1 / 30);
  assert.equal(g.phase, 'repair');
  const wave = g.stage;
  assert.ok(upgrade(g, 0));
  const coins = g.coins;
  step(g, 4.2);
  assert.equal(g.phase, 'fight');
  assert.equal(g.hp, stats(g).hp);
  assert.equal(g.stage, wave);
  assert.equal(g.coins, coins);
  assert.equal(g.levels[0], 2);
});
test('Coins fund four distinct improvements without negative balances or level overflow', () => {
  const g = newGame();
  for (const [i, key] of ['power', 'rate', 'crit', 'hp'].entries()) {
    const prev = stats(g)[key];
    g.coins = cost(g, i) - 1;
    assert.equal(upgrade(g, i), false);
    g.coins++;
    assert.ok(upgrade(g, i));
    assert.ok(stats(g)[key] > prev);
    assert.equal(g.coins, 0);
    g.levels[i] = gear[i].cap;
    assert.equal(upgrade(g, i), false);
  }
});
test('Manual targeting, volley and cooldown work independently of idle fire', () => {
  const g = newGame();
  const e = g.enemies[2],
    initial = e.hp;
  assert.ok(focus(g, e.id));
  assert.equal(e.hp, initial - stats(g).power);
  focus(g, e.id);
  assert.equal(e.hp, initial - stats(g).power);
  assert.equal(g.focus, e.id);
  assert.ok(barrage(g));
  assert.equal(barrage(g), false);
  assert.ok(g.boost > 0);
  assert.ok(g.events.filter((f) => f.special).length === 4);
  step(g, 5.5);
  assert.equal(g.boost, 0);
  assert.ok(g.cd > 0);
});
test('Every wave mixes aircraft, including one carrier every fifth wave, and all 100 are reachable', () => {
  const g = newGame();
  g.auto = true;
  const seen = new Set();
  for (let stage = 1; stage <= maxStage; stage++) {
    const order = plan(stage);
    assert.ok(new Set(order).size >= 3);
    for (const k of order) seen.add(k);
    assert.equal(order.filter((k) => k === 'boss').length, Number(stage % 5 === 0));
  }
  assert.deepEqual(seen, new Set(Object.keys(types)));
  assert.equal(changeShip(g, 1), false);
  const sailed = new Set();
  for (let i = 0; i < 30 * 14000 && g.phase !== 'won'; i++) {
    if (g.stage === 6 && g.ship === 0) assert.ok(changeShip(g, 1));
    if (g.stage === 11 && g.ship === 1) assert.ok(changeShip(g, 2));
    advance(g, 1 / 30);
    if (g.events.length) {
      g.events.length = 0;
      sailed.add(g.ship);
      assert.ok(g.hp >= 0 && g.hp <= stats(g).hp);
      assert.equal(g.enemies.length, g.sent - g.done);
      assert.ok(Number.isSafeInteger(g.coins) && g.coins >= 0);
    }
  }
  assert.equal(g.phase, 'won');
  assert.equal(g.stage, maxStage);
  assert.equal(sailed.size, fleet.length);
  const saved = g.levels.slice();
  assert.ok(replay(g));
  assert.deepEqual(g.levels, saved);
  assert.equal(g.stage, 1);
  assert.equal(g.best, maxStage);
});
test('Reload preserves battle data, awards at most eight hours offline and ignores clock rollback', () => {
  const g = newGame();
  step(g, 3);
  g.events = [];
  const time = 2e12;
  const saved = snapshot(g, time);
  assert.deepEqual(restore(saved, time).g, g);
  assert.equal(restore(saved, time - 100).offline, 0);
  assert.equal(restore(saved, time + 59000).offline, 0);
  assert.equal(restore(saved, time + 60000).offline, ratePerMin(g));
  const now = time + limit * 2000;
  const back = restore(saved, now);
  assert.equal(back.offline, ratePerMin(g) * 480);
  assert.equal(back.g.coins, g.coins + back.offline);
  assert.equal(restore(snapshot(back.g, now), now).offline, 0);
  assert.deepEqual(restore('{', now).g, newGame());
});
test('Destroyed drone sprites keep rendering through tracer impact without a lock target', () => {
  const context = new Proxy(
    { globalAlpha: 1 },
    {
      get: (o, k) => {
        if (k in o) return o[k];
        if (k === 'createRadialGradient' || k === 'createLinearGradient')
          return () => ({ addColorStop() {} });
        return () => {};
      },
    },
  );
  const canvas = { getContext: () => context, getBoundingClientRect: () => ({ width: 1024, height: 640 }) };
  const mocks = {
    document: { createElement: () => canvas },
    devicePixelRatio: 1,
    matchMedia: () => ({ matches: false }),
    Image: class {
      naturalWidth = 1;
    },
  };
  const previous = Object.fromEntries(Object.keys(mocks).map((k) => [k, globalThis[k]]));
  Object.assign(globalThis, mocks);
  try {
    const scene = createScene(canvas),
      g = newGame();
    scene.draw(g, 180);
    barrage(g);
    step(g, 1);
    assert.ok(g.events.some((e) => e.loot));
    for (const f of g.events) scene.event(f);
    for (const dt of [0.01, 0.18, 0.32, 1, 2]) {
      g.time = dt;
      scene.draw(g, 180);
    }
  } finally {
    for (const [k, v] of Object.entries(previous))
      if (v === undefined) delete globalThis[k];
      else globalThis[k] = v;
  }
});
