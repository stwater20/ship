import assert from 'node:assert/strict';
import test from 'node:test';
import {
  advance,
  assignEscort,
  barrage,
  changeShip,
  cost,
  fleet,
  focus,
  gear,
  jammed,
  limit,
  maxStage,
  newGame,
  plan,
  ratePerMin,
  replay,
  restore,
  snapshot,
  stats,
  trialGame,
  types,
  upgrade,
} from '../defense/engine.js';
import { createScene } from '../defense/scene.js';

function step(g, seconds, until) {
  for (let i = 0; i < seconds * 30 && !until?.(); i++) advance(g, 1 / 30);
}

// Keep the normal spawn logic and enemy stats, but choose the targets for an isolated exchange.
function encounter(...kinds) {
  const g = newGame();
  Object.assign(g, { order: kinds, sent: 0, enemies: [], shot: 1 });
  for (const kind of kinds) {
    g.spawn = 0;
    advance(g, 1 / 30);
    assert.equal(g.enemies.at(-1).kind, kind);
  }
  return g;
}

const shots = (g) => g.events.filter((e) => e.type === 'shot');
const shipIndex = (id) => fleet.findIndex((s) => s.id === id);

test('The first defence clears unattended and later repairs do not erase equipment or coins', () => {
  const g = newGame();
  step(g, 24, () => g.phase !== 'fight');
  assert.equal(g.phase, 'clear');
  assert.equal(g.stage, 1);
  assert.equal(g.best, 2);
  assert.equal(g.kills, plan(1).length);
  assert.equal(g.enemies.length, 0);
  assert.ok(g.coins > 80);
  step(g, 120, () => g.phase === 'repair');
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
test('Coins fund all eight upgrades without negative balances or level overflow', () => {
  const g = newGame();
  const keys = ['power', 'rate', 'crit', 'hp', 'main', 'secondary', 'sub', 'aircraft'];
  assert.equal(gear.length, keys.length);
  assert.deepEqual(g.levels, Array(8).fill(1));
  for (const [i, key] of keys.entries()) {
    const prev = stats(g)[key];
    g.coins = cost(g, i) - 1;
    assert.equal(upgrade(g, i), false);
    g.coins++;
    assert.ok(upgrade(g, i));
    assert.ok(stats(g)[key] > prev);
    assert.equal(g.coins, 0);
    g.levels[i] = gear[i].cap;
    g.coins = Number.MAX_SAFE_INTEGER;
    assert.equal(cost(g, i), Infinity);
    assert.equal(upgrade(g, i), false);
    assert.equal(g.levels[i], gear[i].cap);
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

test('Independent batteries select airborne, heavy, surface and submerged targets in the same frame', () => {
  const g = encounter('fighter', 'bomber', 'boat', 'sub');
  Object.assign(g, { shot: 0, main: 0, secondary: 0, sub: 0, aircraft: 0 });
  advance(g, 1 / 30);
  const targets = Object.fromEntries(shots(g).map((e) => [e.weapon, e.target.kind]));
  assert.deepEqual(targets, { gun: 'fighter', main: 'bomber', secondary: 'boat', sub: 'sub', aircraft: 'sub' });
  for (const e of shots(g)) {
    if (e.weapon !== 'gun') assert.equal(e.dmg, stats(g)[e.weapon]);
  }
  assert.equal(g.enemies.some((e) => e.kind === 'sub'), false);
  step(g, 0.5);
  assert.equal(shots(g).filter((e) => e.weapon !== 'gun').length, 4);
});

test('The helicopter takes off and engages boats when no sub remains, while depth charges hold fire', () => {
  const g = encounter('boat');
  g.main = g.secondary = 4;
  assert.ok(g.launched < 1);
  step(g, 2.3);
  assert.equal(g.launched, 1);
  assert.equal(shots(g).length, 0);
  step(g, 1);
  assert.deepEqual(shots(g).map((e) => [e.weapon, e.target.kind]), [['aircraft', 'boat']]);
  assert.equal(g.sub, 0);
  const air = encounter('fighter');
  air.sub = air.aircraft = air.main = air.secondary = 0;
  advance(air, 1 / 30);
  assert.deepEqual(shots(air).map((e) => e.weapon), ['secondary']);
});

test('Escorts must be unlocked and distinct, can swap with the flagship and support surface fire', () => {
  const g = encounter('sub', 'boat', 'bomber');
  const wing = shipIndex('nagato');
  assert.equal(assignEscort(g, wing, 'fire'), false);
  g.best = fleet[wing].at;
  assert.equal(assignEscort(g, g.ship, 'fire'), false);
  assert.equal(assignEscort(g, wing, 'unknown'), false);
  assert.equal(g.escort, -1);
  assert.ok(assignEscort(g, wing, 'fire'));
  g.support = 0;
  advance(g, 1 / 30);
  assert.deepEqual(shots(g).map((e) => [e.weapon, e.target.kind]), [
    ['escort', 'boat'],
    ['escort', 'bomber'],
  ]);
  assert.ok(g.support > 0);
  const previous = g.ship;
  assert.ok(changeShip(g, wing));
  assert.equal(g.escort, previous);
  assert.ok(assignEscort(g, -1, 'fire'));
  assert.equal(g.escort, -1);
});

test('Supply ships wait for damage, cap repairs at full health and retain their cooldown on reload', () => {
  const g = newGame();
  const wing = shipIndex('nagato');
  g.best = fleet[wing].at;
  assert.ok(assignEscort(g, wing, 'repair'));
  g.support = 0;
  advance(g, 1 / 30);
  assert.equal(g.support, 0);
  g.hp -= 5;
  advance(g, 1 / 30);
  assert.equal(g.hp, stats(g).hp);
  assert.deepEqual(g.events.filter((e) => e.type === 'supply'), [{ type: 'supply', amount: 5 }]);
  assert.ok(g.support > 0);
  const back = restore(snapshot(g, 0), 0).g;
  assert.equal(back.role, 'repair');
  assert.equal(back.escort, wing);
  assert.equal(back.support, g.support);
  back.hp -= 10;
  step(back, 1);
  assert.equal(back.hp, stats(back).hp - 10);
});

test('Aegis missile salvos skip subs and only Maya penetrates shields', () => {
  for (const [id, count] of [['ddg173', 3], ['atago', 4], ['maya', 5]]) {
    const g = encounter('sub', 'warden', 'boat', 'fighter', 'bomber', 'armor');
    g.best = maxStage;
    assert.ok(changeShip(g, shipIndex(id)));
    const [sub, warden] = g.enemies;
    g.vls = 0;
    advance(g, 1 / 30);
    const missiles = shots(g).filter((e) => e.missile >= 0);
    assert.equal(missiles.length, count);
    assert.equal(new Set(missiles.map((e) => e.target.id)).size, count);
    assert.ok(missiles.every((e) => e.target.kind !== 'sub'));
    assert.equal(sub.hp, sub.max);
    assert.equal(warden.hp < warden.max, id === 'maya');
    assert.equal(g.vls, stats(g).vlsDelay);
    assert.ok(barrage(g));
    const underwater = shots(g).filter((e) => e.target.id === sub.id);
    assert.deepEqual(underwater.map((e) => [e.weapon, e.missile]), [['sub', -1]]);
  }
});

test('A broken splitter queues exactly two swarm drones and preserves their arrival across reloads', () => {
  const save = JSON.stringify({ version: 1, stage: 3, best: 3, levels: Array(8).fill(1) });
  const g = restore(save, 0).g;
  const splitter = () => g.enemies.find((e) => e.kind === 'splitter');
  step(g, 24, splitter);
  const shell = splitter();
  assert.ok(shell);
  shell.hp = 1;
  const next = g.sent;
  const expected = g.order.slice();
  expected.splice(next, 0, 'swarm', 'swarm');
  assert.ok(focus(g, shell.id));
  assert.deepEqual(g.order, expected);
  const back = restore(snapshot(g, 0), 0).g;
  assert.deepEqual(back.order, expected);
  assert.deepEqual(back.enemies, g.enemies);
  step(back, 2, () => back.sent === next + 2);
  assert.equal(back.sent, next + 2);
  assert.deepEqual(back.enemies.slice(-2).map((e) => e.kind), ['swarm', 'swarm']);
});

test('Warden shields absorb hits before hull damage and recharge after six seconds', () => {
  const g = encounter('warden');
  const [warden] = g.enemies;
  const initial = warden.shield;
  assert.ok(focus(g, warden.id));
  assert.equal(warden.shield, initial - stats(g).power);
  assert.equal(warden.hp, warden.max);
  g.shot = g.secondary = 7;
  step(g, 5.9);
  assert.ok(warden.shield < initial);
  step(g, 0.2);
  assert.equal(warden.shield, initial);
});

test('Jammers reduce automatic fire rate by 30% except on Haruna', () => {
  const g = encounter('jammer');
  assert.ok(jammed(g));
  g.shot = 0;
  advance(g, 1 / 30);
  assert.equal(g.shot, 1 / (stats(g).rate * 0.7));
  g.best = fleet[shipIndex('haruna')].at;
  assert.ok(changeShip(g, shipIndex('haruna')));
  assert.equal(jammed(g), false);
  g.shot = 0;
  advance(g, 1 / 30);
  assert.equal(g.shot, 1 / stats(g).rate);
});

test('Fuso critical hits strike a second aircraft and Musashi repairs damage on a kill', () => {
  const g = encounter('fighter', 'boat', 'bomber');
  g.best = maxStage;
  assert.ok(changeShip(g, shipIndex('fuso')));
  g.levels[2] = gear[2].cap;
  g.seed = 0;
  g.shot = 0;
  advance(g, 1 / 30);
  assert.deepEqual(shots(g).map((e) => [e.target.kind, e.dmg]), [
    ['fighter', stats(g).power * 2],
    ['bomber', stats(g).power],
  ]);
  assert.ok(changeShip(g, shipIndex('musashi')));
  g.hp -= 10;
  const before = g.hp;
  const target = g.enemies.find((e) => e.kind === 'bomber');
  target.hp = 1;
  assert.ok(focus(g, target.id));
  assert.equal(g.kills, 1);
  assert.equal(g.hp, before + Math.ceil(stats(g).hp * 0.02));
});

test('A medic heals the weakest ally every three seconds without exceeding maximum health', () => {
  const g = encounter('medic', 'fighter', 'scout');
  const [medic, fighter, scout] = g.enemies;
  g.shot = g.secondary = 6;
  fighter.hp = 1;
  scout.hp--;
  step(g, 1.5);
  assert.ok(fighter.hp > 1);
  assert.equal(scout.hp, scout.max - 1);
  const heals = () => g.events.filter((e) => e.type === 'heal');
  assert.equal(heals()[0].from.id, medic.id);
  assert.equal(heals()[0].target.id, fighter.id);
  fighter.hp = fighter.max;
  step(g, 2.8);
  assert.equal(heals().length, 1);
  step(g, 0.3);
  assert.equal(heals().length, 2);
  assert.equal(scout.hp, scout.max);
});

test('Every wave mixes air, surface and underwater threats with alternating fifth-wave bosses', () => {
  assert.equal(maxStage, 100);
  const seen = new Set();
  for (let stage = 1; stage <= maxStage; stage++) {
    const order = plan(stage);
    for (const kind of ['fighter', 'bomber', 'boat', 'sub'])
      assert.ok(order.includes(kind), `${kind} in wave ${stage}`);
    for (const k of order) seen.add(k);
    const bosses = stage % 5 ? [] : [stage % 10 ? 'boss' : 'leviathan'];
    assert.deepEqual(order.filter((k) => types[k].boss), bosses, `wave ${stage}`);
  }
  assert.deepEqual(seen, new Set(Object.keys(types)));
});

test('Automatic upgrades clear all 100 waves within 14,000 seconds using all nine flagships and no escort', () => {
  const g = newGame();
  g.auto = true;
  assert.equal(fleet.length, 9);
  for (let i = 1; i < fleet.length; i++) assert.equal(changeShip(g, i), false);
  let stage = 0;
  const sailed = new Set();
  for (let i = 0; i < 30 * 14000 && g.phase !== 'won'; i++) {
    if (g.stage !== stage) {
      assert.equal(g.stage, stage + 1);
      stage = g.stage;
      const next = fleet.findIndex((s) => s.at === stage);
      if (next > 0) assert.ok(changeShip(g, next), `unlock ${fleet[next].id} on wave ${stage}`);
    }
    assert.equal(g.escort, -1);
    advance(g, 1 / 30);
    if (g.events.length) {
      if (g.events.some((e) => e.type === 'shot')) sailed.add(fleet[g.ship].id);
      g.events.length = 0;
      assert.ok(g.hp >= 0 && g.hp <= stats(g).hp);
      assert.equal(g.enemies.length, g.sent - g.done);
      assert.ok(Number.isSafeInteger(g.coins) && g.coins >= 0);
    }
  }
  assert.equal(g.phase, 'won', `Reached wave ${g.stage} after ${Math.round(g.time)} seconds`);
  assert.equal(g.stage, 100);
  assert.equal(g.done, g.order.length);
  assert.deepEqual(
    sailed,
    new Set(['kongo', 'nagato', 'yamato', 'fuso', 'haruna', 'musashi', 'ddg173', 'atago', 'maya']),
  );
  assert.ok(g.levels.every((level) => level > 1));
  const saved = g.levels.slice();
  assert.ok(replay(g));
  assert.deepEqual(g.levels, saved);
  assert.equal(g.stage, 1);
  assert.equal(g.best, maxStage);
});

test('Practice stays separate from the campaign and cannot be saved before or after completion', () => {
  const g = trialGame();
  assert.equal(fleet[g.ship].id, 'maya');
  assert.equal(changeShip(g, 0), false);
  assert.equal(assignEscort(g, -1, 'repair'), false);
  assert.throws(() => snapshot(g, 0), /practice/i);
  step(g, 120, () => g.phase === 'finished');
  assert.equal(g.phase, 'finished');
  assert.equal(g.events.filter((e) => e.type === 'finished').length, 1);
  assert.equal(replay(g), false);
  assert.throws(() => snapshot(g, 0), /practice/i);
});

test('Four-slot saves keep original ships and progress and initialize new weapons from gun level', () => {
  for (const [ship, id] of ['kongo', 'nagato', 'yamato'].entries()) {
    const old = { version: 1, stage: 11, best: 13, ship, coins: 314, levels: [7, 3, 4, 2], stamp: 1000 };
    const g = restore(JSON.stringify(old), 1000).g;
    assert.equal(fleet[g.ship].id, id);
    assert.equal(g.stage, old.stage);
    assert.equal(g.best, old.best);
    assert.equal(g.coins, old.coins);
    assert.equal(g.escort, -1);
    assert.deepEqual(g.levels, [7, 3, 4, 2, 7, 7, 7, 7]);
    assert.deepEqual(restore(snapshot(g, 1000), 1000).g, g);
  }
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
function withScene(check) {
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
    check(createScene(canvas));
  } finally {
    for (const [k, v] of Object.entries(previous))
      if (v === undefined) delete globalThis[k];
      else globalThis[k] = v;
  }
}

test('Destroyed drone sprites keep rendering through tracer impact without a lock target', () => {
  withScene((scene) => {
    const g = newGame();
    scene.draw(g, 180);
    barrage(g);
    step(g, 1);
    assert.ok(g.events.some((e) => e.loot));
    for (const f of g.events) scene.event(f);
    for (const dt of [0.01, 0.18, 0.32, 1, 2]) {
      g.time = dt;
      scene.draw(g, 180);
    }
  });
});

test('A critical anti-air hit has a gun position on every ship in both views', () => {
  withScene((scene) => {
    for (const ship of fleet.keys()) {
      const g = newGame();
      g.ship = ship;
      const target = g.enemies[0];
      for (const view of ['side', 'orbit']) {
        g.view = view;
        scene.event({ type: 'ship' });
        scene.draw(g, stats(g).hp);
        scene.event({ type: 'shot', target, weapon: 'gun', missile: -1, special: true, dmg: 42 });
        g.time += 0.1;
        scene.draw(g, stats(g).hp);
      }
    }
  });
});
