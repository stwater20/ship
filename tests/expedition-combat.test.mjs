import assert from 'node:assert/strict';
import test from 'node:test';
import { world } from '../duel.js';
import { createEscort } from '../escort.js';
import {
  battlePlan,
  choosePassage,
  newRun,
  passages,
  restoreExpedition,
  resupply,
  settleLeg,
} from '../expedition.js';
import { BY_ID, SHIPS } from '../fleet.js';
import { advanceBoat } from '../physics.js';

const pair = (leader, wing) => [BY_ID[leader], BY_ID[wing]];
const opening = pair('kongo', 'mutsuki');
const finale = pair('yamato', 'yukikaze');

function setup(settings, stage = 0, enemies = opening) {
  const expedition = Object.freeze({
    goal: 'survive',
    seconds: 40,
    playerHP: 100,
    allyHP: 100,
    mods: [],
    ...settings,
  });
  const match = createEscort(stage, BY_ID.shimakaze, BY_ID.takao, enemies, expedition);
  const boat = { ...match.start };
  const run = (seconds, fire = false, auto = false) => {
    const events = [];
    for (let i = 0; i < Math.round(seconds * 60); i++) {
      events.push(...match.update(boat, 1 / 60, auto, fire, false));
    }
    return events;
  };
  return { match, run, expedition };
}

test('A retry starts from the saved hulls without mutating the original checkpoint', () => {
  const first = setup({ allyHP: 43, playerHP: 62, seconds: 50, goal: 'leader' });
  assert.equal(first.match.expedition, first.expedition);
  first.run(5, true);
  assert.ok(first.match.ally.hp < 43 && first.match.playerHP < 62);
  const retry = setup(first.expedition).match;
  assert.equal(retry.timeLeft, 50);
  assert.equal(retry.playerHP, 62);
  assert.equal(retry.ally.hp, 43);
  assert.equal(retry.stats.shots, 0);
  assert.equal(retry.cooldown, 0);
});

test('Survival, flagship and elimination differ at timeout, with a friendly loss taking precedence', () => {
  for (const goal of ['survive', 'leader', 'clear']) {
    const trial = setup({ goal, seconds: 1 });
    trial.run(1);
    assert.equal(trial.match.timeLeft, 0);
    assert.equal(trial.match.result, goal === 'survive' ? 'win' : 'loss');
    assert.equal(trial.match.shots.length, 0);
    assert.deepEqual(trial.run(1, true), []);

    const last = setup({ goal });
    last.match.enemies[0].hp = last.match.enemies[1].hp = last.match.ally.hp = 0;
    last.run(0.1);
    assert.equal(last.match.result, 'loss');

    const early = setup({ goal });
    early.match.enemies[0].hp = early.match.enemies[1].hp = 1;
    early.run(6, true);
    assert.equal(early.match.result, 'win');
    assert.equal(early.match.stats.sunk, goal === 'leader' ? 1 : 2);
    assert.ok(early.match.timeLeft > 0);
  }
});

test('A flagship mission follows the designated hull, even after a target switch or on the final tick', () => {
  const trial = setup({ goal: 'leader' });
  trial.match.rivalHP = 1;
  trial.run(1 / 60, true);
  trial.match.selectTarget(1);
  trial.match.timeLeft = trial.match.shots[0].duration;
  trial.run(1.1);
  assert.equal(trial.match.result, 'win');
  assert.equal(trial.match.rivalHP, 100);
  assert.equal(trial.match.timeLeft, 0);

  const decoy = setup({ goal: 'leader' });
  decoy.match.selectTarget(1);
  decoy.match.rivalHP = 1;
  decoy.run(1.2, true);
  assert.equal(decoy.match.stats.sunk, 1);
  assert.equal(decoy.match.targetIndex, 0);
  assert.equal(decoy.match.result, null);
});

test('Refits shorten only flagship reload, strengthen only friendly wing fire and protect both hulls once', () => {
  const baseline = setup();
  const refit = setup({ mods: ['reload', 'wing', 'armor', 'reload', 'wing', 'armor'] });
  const base = baseline.run(5, true);
  const tuned = refit.run(5, true);
  const damage = (events, id) => events.find((e) => e.type === 'hit' && e.sourceId === id).damage;
  assert.equal(refit.match.cooldownMax, baseline.match.cooldownMax * 0.8);
  assert.equal(refit.match.skillMax, baseline.match.skillMax);
  assert.ok(refit.match.cooldown < baseline.match.cooldown);
  assert.equal(refit.match.ally.cooldown, baseline.match.ally.cooldown);
  assert.equal(damage(tuned, 'player'), damage(base, 'player'));
  assert.equal(damage(tuned, 'ally'), Math.round(1.3 * damage(base, 'ally')));
  for (const id of ['enemy0', 'enemy1']) {
    assert.equal(damage(tuned, id), Math.round(0.8 * damage(base, id)));
  }
});

test('The elite flagship brings its next volley forward only once at half durability', () => {
  const { match, run } = setup({ elite: true, goal: 'clear' }, 3, finale);
  match.rivalHP = 51;
  run(0.1);
  assert.equal(match.counterattack, false);
  match.rivalHP = 50;
  const first = run(1.1).filter((e) => e.type === 'fire' && e.sourceId === 'enemy0');
  assert.equal(match.counterattack, true);
  assert.equal(first.length, 1);
  assert.equal(first[0].special, 'heavy');
  assert.equal(first[0].targetId, 'player');
  match.rivalHP = 30;
  const next = run(3.5).filter((e) => e.type === 'fire' && e.sourceId === 'enemy0');
  assert.equal(next.length, 1);
  assert.equal(next[0].special, undefined);
  const normal = setup({}, 3, finale);
  normal.match.rivalHP = 50;
  normal.run(1.2);
  assert.equal(normal.match.counterattack, false);
  assert.equal(normal.match.enemies[0].volleys, 0);
});

test('Auto guard covers only a threatened wing under 50 HP and yields to the helm or explicit orders', () => {
  const { match, run } = setup({ allyHP: 50 });
  run(3.9, false, true);
  assert.equal(match.autoGuard, false);
  match.ally.hp = 49;
  run(0.1, false, true);
  assert.equal(match.autoGuard, true);
  assert.equal(match.order, 'guard');
  run(0.1);
  assert.equal(match.autoGuard, false);
  assert.equal(match.order, 'focus');
  run(0.1, false, true);
  assert.equal(match.autoGuard, true);
  assert.equal(match.toggleOrder(), 'focus');
  run(0.1, false, true);
  assert.equal(match.autoGuard, false);
  assert.equal(match.order, 'focus');
  run(1, false, true);

  const assisted = setup({ allyHP: 49 });
  assisted.run(5.3, false, true);
  assert.equal(assisted.match.autoGuard, false);
  assert.equal(assisted.match.order, 'focus');
  assert.equal(49 - assisted.match.ally.hp, Math.ceil((49 - match.ally.hp) / 2));
  assisted.match.toggleOrder();
  assisted.run(0.1, false, true);
  assisted.run(0.1);
  assert.equal(assisted.match.order, 'guard');
  assert.equal(assisted.match.autoGuard, false);
});

test('All 24 flagships can complete the longer branches with refits and carried damage', () => {
  const owned = new Set(SHIPS.map((s) => s.id));
  for (const ship of SHIPS) {
    const wing = ship === BY_ID.takao ? BY_ID.shimakaze : BY_ID.takao;
    const book = restoreExpedition(null, owned);
    book.run = newRun(ship.id, wing.id);
    for (const [id, upgrade] of [[0, 'armor'], [2, 'wing'], [4, 'reload'], [5]]) {
      assert.ok(choosePassage(book.run, id));
      const { stage, enemies, seconds, goal } = passages[id];
      const match = createEscort(stage, ship, wing, enemies, battlePlan(book.run));
      const boat = { ...match.start };
      const dt = 1 / 20;
      for (let i = 0; i <= seconds * 20 && !match.result; i++) {
        const input = match.autoInput(boat, dt);
        advanceBoat(boat, input, ship, dt, assert.fail, assert.fail, world);
        match.update(boat, dt, true, false, input.boost);
      }
      assert.equal(match.result, 'win', ship.id + ' / ' + stage);
      assert.equal(match.counterattack, stage === 3);
      if (goal === 'clear') assert.equal(match.stats.sunk, 2);
      assert.equal(settleLeg(book, match), passages[id].reward);
      if (upgrade) assert.ok(resupply(book.run, upgrade));
    }
    assert.equal(book.clears, 1);
    assert.equal(book.run.phase, 'won');
  }
});
