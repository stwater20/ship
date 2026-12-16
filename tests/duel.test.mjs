import test from 'node:test';
import assert from 'node:assert/strict';
import { createDuel } from '../duel.js';
import { advanceBoat } from '../physics.js';
import { isletSD, islets } from '../archipelago.js';
import { BY_ID, SHIPS } from '../fleet.js';

const opponents = ['kongo', 'akagi', 'takao', 'yukikaze'].map((id) => BY_ID[id]);
const world = { islands: islets, landSD: () => -500 };
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
function setup(stage = 0, ship = BY_ID.shimakaze) {
  const duel = createDuel(stage, ship, opponents[stage]);
  const boat = { ...duel.rival, ...duel.start };
  return { duel, boat };
}

test('Immediate manual release, delayed contact and recovery use independent clocks', () => {
  for (const speed of [0, 7.9, 8, 17]) {
    const { duel, boat } = setup();
    boat.speed = speed;
    const { x, z } = boat;
    assert.equal(duel.cooldown, 0);
    assert.equal(duel.incoming, null);
    assert.equal(duel.goal, duel.rival);
    assert.deepEqual(duel.update(boat, 0.05, false, true), [{ type: 'fire', side: 'player', x, z }]);
    const [orb] = duel.shots;
    assert.deepEqual(orb.from, { x, z });
    assert.equal(orb.duration, 1.1);
    assert.equal(orb.age, 0);
    assert.equal(duel.cooldown, duel.cooldownMax);
    boat.speed = 0;
    boat.x++;
    for (let i = 0; i < 21; i++) {
      assert.deepEqual(duel.update(boat, 0.05, false, true), []);
      assert.equal(duel.rivalHP, 100);
    }
    const damage = speed >= 8 ? 8 : 5;
    assert.deepEqual(duel.update(boat, 0.05, false, true), [
      { type: 'hit', side: 'player', x: duel.rival.x, z: duel.rival.z, damage },
    ]);
    assert.equal(duel.rivalHP, 100 - damage);
    assert.equal(orb.from.x, x);
    assert.equal(duel.shots.length, 0);
    for (let i = 0; i < 49; i++)
      assert.ok(!duel.update(boat, 0.05, false, true).some((e) => e.side === 'player'));
    assert.equal(duel.update(boat, 0.05, false, true)[0].type, 'fire');
    assert.notEqual(duel.shots[0].id, orb.id);
  }
});

test('A fresh boost can dodge from rest, holding, pressing early or empty boost cannot', () => {
  for (const mode of ['timed', 'held', 'early', 'empty']) {
    const { duel, boat } = setup();
    if (mode === 'empty') boat.nitro = 0;
    const contacts = [];
    for (let frame = 1; frame <= 150; frame++) {
      const boost = mode === 'held' || frame === (mode === 'early' ? 44 : 57);
      const events = duel.update(boat, 0.05, false, false, boost);
      if (frame === 40) assert.equal(duel.incoming, 1.1);
      if (frame === 57 && mode === 'timed') {
        assert.equal(duel.dodgeLeft, 0.55);
        assert.equal(duel.dodgeCooldown, 2);
      }
      contacts.push(...events.filter((e) => e.type !== 'fire').map((e) => e.type));
    }
    assert.deepEqual(contacts, [mode === 'timed' ? 'miss' : 'hit', 'hit']);
    assert.equal(duel.incoming, null);
  }
});

test('Simultaneous last contacts draw and the finished state remains frozen', () => {
  const { duel, boat } = setup();
  duel.playerHP = duel.rivalHP = 1;
  for (let i = 1; i <= 40; i++) duel.update(boat, 0.05, false, i === 40);
  assert.equal(duel.shots.length, 2);
  for (let i = 0; i < 21; i++) duel.update(boat, 0.05, false, false);
  const hits = duel.update(boat, 0.05, false, false);
  assert.equal(hits.filter((event) => event.type === 'hit').length, 2);
  assert.equal(duel.result, 'draw');
  assert.equal(duel.playerHP + duel.rivalHP, 0);
  assert.equal(duel.shots.length, 0);
  const time = duel.timeLeft;
  assert.deepEqual(duel.update(boat, 0.05, true, true), []);
  assert.deepEqual(duel.autoInput(boat, 0.05), { thr: 0, steer: 0, boost: false });
  assert.equal(duel.timeLeft, time);
});

test('The clock closes the round at 90 seconds even if an orb is still in flight', () => {
  for (const [p, r, result] of [
    [9, 8, 'win'],
    [8, 9, 'loss'],
    [8, 8, 'draw'],
  ]) {
    const { duel, boat } = setup();
    assert.equal(duel.timeLeft, 90);
    duel.update(boat, 0.05, false, true);
    duel.timeLeft = 0.01;
    duel.playerHP = p;
    duel.rivalHP = r;
    duel.update(boat, 0.05, false, true);
    assert.equal(duel.result, result);
    assert.equal(duel.timeLeft, 0);
    assert.equal(duel.shots.length, 0);
  }
});

test('After a manual detour the other boat returns to the same bay without jumping', () => {
  const { duel, boat } = setup();
  boat.z = 1000;
  assert.ok(distance(boat, duel.rival) > 400);
  let closest = Infinity;
  for (let frame = 0; frame < 55 * 30; frame++) {
    const previous = { ...duel.rival };
    duel.update(boat, 1 / 30, false, false, false);
    assert.ok(distance(previous, duel.rival) < 1);
    assert.ok(isletSD(duel.rival.x, duel.rival.z) < 0);
    closest = Math.min(closest, distance(boat, duel.rival));
  }
  assert.ok(closest > 80 && closest < 165);
});

function play(stage, ship, mode, frameTimes) {
  const { duel, boat } = setup(stage, ship);
  const auto = mode === 'auto' || mode === 'assist';
  const sailing = mode !== 'idle';
  let frames = 0,
    elapsed = 0,
    shots = 0,
    misses = 0;
  while (!duel.result) {
    const dt = frameTimes[frames++ % frameTimes.length];
    const input = sailing ? duel.autoInput(boat, dt) : { thr: 0, steer: 0, boost: true };
    if (mode === 'assist' || mode === 'manual') input.boost = duel.incoming !== null && duel.incoming < 0.3;
    advanceBoat(boat, input, ship, dt, assert.fail, assert.fail, world);
    const events = duel.update(boat, dt, auto, mode === 'manual', input.boost);
    shots += events.filter((e) => e.type === 'fire' && e.side === 'player').length;
    misses += events.filter((e) => e.type === 'miss' && e.side === 'rival').length;
    elapsed += dt;
    assert.ok(elapsed <= 90 + dt + 1e-7);
    if (frames % 12 === 0) {
      const rival = duel.rival;
      const gap = distance(boat, rival);
      assert.ok(gap > 80 && gap < 255, 'keep the rival in view');
      for (let i = 0; i <= 6; i++) {
        const x = boat.x + ((rival.x - boat.x) * i) / 6;
        const z = boat.z + ((rival.z - boat.z) * i) / 6;
        assert.ok(isletSD(x, z) < 0, 'no island between the ships');
      }
    }
  }
  assert.ok(elapsed > 50);
  if (sailing) {
    assert.ok(shots >= 14 && misses > 0);
    assert.ok(distance(boat, duel.start) > 450);
  }
  return duel;
}

test('All hulls and same-ship pairs finish every automatic stage with both boats in view', () => {
  for (let stage = 0; stage < 4; stage++) {
    for (const ship of SHIPS) {
      const duel = play(stage, ship, 'auto', [1 / 30, 1 / 60, 1 / 20]);
      if (stage === 0) assert.equal(duel.result, 'win');
    }
    for (const fps of [15, 60, 144]) {
      const duel = play(stage, opponents[stage], 'auto', [1 / fps]);
      assert.ok(['win', 'loss', 'draw'].includes(duel.result));
    }
  }
});

test('Manual timing can beat every stage, idle loses, boost assist also works during auto', () => {
  for (let stage = 0; stage < 4; stage++) {
    const manual = play(stage, BY_ID.shimakaze, 'manual', [1 / 60]);
    assert.equal(manual.result, 'win');
    assert.equal(manual.playerHP, 100);
    assert.equal(play(stage, opponents[stage], 'idle', [1 / 30]).result, 'loss');
  }
  const assisted = play(3, BY_ID.shimakaze, 'assist', [1 / 30, 1 / 60, 1 / 20]);
  assert.equal(assisted.result, 'win');
  assert.equal(assisted.playerHP, 100);
});
