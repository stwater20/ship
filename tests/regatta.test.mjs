import test from 'node:test';
import assert from 'node:assert/strict';
import { createRegatta } from '../regatta.js';
import { advanceBoat } from '../physics.js';
import { isletSD, islets } from '../archipelago.js';
import { BY_ID, SHIPS } from '../fleet.js';

const opponents = ['kongo', 'akagi', 'takao', 'yukikaze'].map((id) => BY_ID[id]);
const world = { islands: islets, landSD: () => -500 };
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const boatAt = (start) => ({
  ...start,
  vx: 0,
  vz: 0,
  vF: 0,
  yawRate: 0,
  speed: 0,
  throttle: 0,
  steer: 0,
  nitro: 1,
});
const makeRace = (stage = 0) => createRegatta(stage, BY_ID.shimakaze, opponents[stage]);

test('One manual release claims the active lantern, with a cooldown for early presses', () => {
  const race = makeRace();
  const old = race.goal;
  const early = race.update(race.start, 0.05, false, true);
  assert.deepEqual(
    early.map((e) => e.type),
    ['launch', 'miss'],
  );
  assert.deepEqual(race.update(old, 0.05, false, true), []);
  for (let i = 0; i < 16; i++) race.update(old, 0.05, false, false);
  assert.equal(race.playerScore, 0);
  const boundary = { x: old.x + race.radius, z: old.z };
  assert.deepEqual(race.update(boundary, 0.05, false, true), [
    { type: 'launch', side: 'player', ...boundary },
    { type: 'score', side: 'player', ...old },
  ]);
  assert.equal(race.playerScore, 1);
  assert.ok(distance(race.goal, old) > 2 * race.radius);
  assert.deepEqual(race.update(boundary, 0.05, false, true), []);
});

test('Both captains cannot claim the same lantern in one frame', () => {
  const race = makeRace(3);
  Object.assign(race.rival, race.goal);
  for (let i = 0; i < 4; i++) race.update(race.goal, 0.05, false, false);
  const events = race.update(race.goal, 0.05, false, true);
  assert.equal(events.filter((e) => e.type === 'score').length, 1);
  assert.equal(race.playerScore + race.rivalScore, 1);
});

test('Auto releases inside the zone, and a manual takeover clears its route', () => {
  const race = makeRace();
  const boat = boatAt(race.start);
  race.autoInput(boat, 0.05);
  assert.ok(race.route.length > 0);
  race.resetPilot();
  assert.equal(race.route.length, 0);
  for (let i = 0; i < 8 && !race.playerScore; i++) race.update(race.goal, 0.05, true, false);
  assert.equal(race.playerScore, 1);
});

test('The time limit resolves a tie and freezes the result', () => {
  const race = makeRace();
  race.timeLeft = 0.02;
  race.playerScore = race.rivalScore = 2;
  race.update(race.start, 0.05, false, false);
  assert.equal(race.timeLeft, 0);
  assert.equal(race.result, 'draw');
  const rival = { ...race.rival };
  assert.deepEqual(race.update(race.goal, 0.05, true, true), []);
  assert.deepEqual(race.rival, rival);
  assert.equal(race.playerScore, 2);
});

test('An idle player loses against the computer on every course', () => {
  for (let stage = 0; stage < 4; stage++) {
    const race = makeRace(stage);
    for (let i = 0; i < 2000 && !race.result; i++) race.update(race.start, 0.05, false, false);
    assert.equal(race.result, 'loss');
    assert.equal(race.playerScore, 0);
    assert.equal(race.rivalScore, race.targetScore);
  }
});

for (const [stage, opponent] of opponents.entries()) {
  test('Stage ' + (stage + 1) + ' • all ships vs ' + opponent.name + ' and a matching ship', () => {
    for (const ship of SHIPS)
      for (const spec of [opponent, ship]) {
        const race = createRegatta(stage, ship, spec);
        const label = ship.id + ' / ' + spec.id;
        const player = boatAt(race.start);
        const elapsedLimit = race.timeLeft;
        const forward =
          (race.rival.x - player.x) * Math.sin(player.yaw) + (race.rival.z - player.z) * Math.cos(player.yaw);
        assert.ok(forward > 0 && forward < 50);
        const collision = () => assert.fail(label + ' grounded or reached the map edge');
        let time = 0,
          frame = 0,
          claims = 0,
          nearest = Infinity,
          clearance = Infinity;
        while (!race.result && time <= elapsedLimit) {
          const dt = [1 / 20, 1 / 30, 1 / 60][frame++ % 3];
          const goal = race.goal;
          const input = race.autoInput(player, dt);
          advanceBoat(player, input, ship, dt, collision, collision, world);
          for (const e of race.update(player, dt, true, false)) {
            if (e.type !== 'score') continue;
            assert.equal(distance(e, goal), 0);
            assert.ok(distance(e.side === 'player' ? player : race.rival, goal) <= race.radius);
            claims++;
            if (claims === 1) assert.equal(e.side, 'player', label);
          }
          time += dt;
          nearest = Math.min(nearest, distance(player, race.rival));
          clearance = Math.min(clearance, -isletSD(race.rival.x, race.rival.z));
        }
        assert.ok(time > 60 && time <= elapsedLimit + 0.05, label);
        assert.ok(nearest > 12 && clearance > 32, label);
        assert.ok(claims >= 4 && claims <= 7);
        assert.equal(race.playerScore + race.rivalScore, claims);
        assert.ok(race.timeLeft === 0 || Math.max(race.playerScore, race.rivalScore) === race.targetScore);
        assert.equal(
          race.result,
          race.playerScore === race.rivalScore ? 'draw' : race.playerScore > race.rivalScore ? 'win' : 'loss',
        );
      }
  });
}
