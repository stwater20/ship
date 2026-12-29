import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../vendor/three.module.js';
import { BY_ID } from '../fleet.js';
import { createDuel } from '../duel.js';
import { createDuelFX } from '../duel-fx.js';
import { battleGuide } from '../scoreboard.js';
import { aircraftPose, visibleWings, strikeTime, returnTime, strikeFlash } from '../carrier-flight.js';

function setup(player = 'akagi', rival = 'kongo') {
  const m = createDuel(0, BY_ID[player], BY_ID[rival]);
  const boat = { ...m.rival, ...m.start };
  return { m, boat };
}

test('A carrier launches three planes, resolves damage once and recovers on a moving deck', () => {
  const { m, boat } = setup();
  assert.match(battleGuide(false, false, m), /F 派機/);
  const [ready] = visibleWings(m, boat);
  const [launch] = m.update(boat, 0.05, false, true);
  assert.ok(launch.air);
  const [s] = m.sorties;
  assert.equal(s.duration, strikeTime);
  for (let i = 0; i < 3; i++) assert.deepEqual(aircraftPose(ready, i), aircraftPose(s, i));
  assert.ok(aircraftPose(s, 0, 8, 0.55).y > aircraftPose(s, 1, 8, 0.55).y);
  const hits = [];
  for (let frame = 1; frame <= 128; frame++) {
    boat.x += 0.12;
    const events = m.update(boat, 0.05, false, false);
    hits.push(...events.filter((e) => e.type === 'hit' && e.side === 'player'));
    if (frame === 29) {
      const [l, r] = [1, 2].map((i) => aircraftPose(s, i));
      assert.ok(l.y > 28 && Math.hypot(l.x - r.x, l.z - r.z) > 12);
    }
    if (frame === 54) assert.ok(strikeFlash(s, 0) > 0 && strikeFlash(s, 2) < 1);
    if (frame === 57) {
      assert.equal(m.rivalHP, 95);
      assert.equal(aircraftPose(s, 0).x, s.to.x);
      assert.equal(aircraftPose(s, 0).z, s.to.z);
      assert.ok(!m.shots.includes(s) && m.sorties.includes(s));
    }
    if (frame === 66) assert.ok(Math.abs(aircraftPose(s, 0).roll) > 0.6);
  }
  assert.equal(hits.length, 1);
  assert.ok(hits[0].air);
  assert.equal(m.sorties.length, 0);
  for (let i = 0; i < 3; i++)
    assert.deepEqual(
      aircraftPose(s, i, 8, strikeTime + returnTime),
      aircraftPose(visibleWings(m, boat)[0], i),
    );
});

test('Computer aircraft use their own warning clock, allow a timed dodge and never deal return damage', () => {
  const { m, boat } = setup('kongo', 'akagi');
  const contacts = [];
  for (let i = 1; i <= 175; i++) {
    const events = m.update(boat, 0.05, false, false, m.incoming !== null && m.incoming < 0.25);
    if (i === 40) assert.equal(m.incoming, strikeTime);
    contacts.push(...events.filter((e) => e.type !== 'fire'));
  }
  assert.deepEqual(
    contacts.map((e) => [e.type, e.air]),
    [['miss', true]],
  );
  assert.equal(m.playerHP, 100);
});

test('Both carrier squadrons use real meshes without launch marbles and bounded shared geometry', () => {
  const { m, boat } = setup('akagi', 'akagi');
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera();
  const fx = createDuelFX(T, scene);
  const planes = () => scene.children.filter((node) => node.name.startsWith('carrier-'));
  for (let i = 0; i < 260; i++) {
    const events = m.update(boat, 0.05, true, false);
    fx.update(0.05, camera, m.shots, events, visibleWings(m, boat), 8, 9);
    if (i === 0) {
      assert.equal(planes().length, 6);
      assert.ok(planes().every((p) => p.getObjectByName('propeller')));
      assert.equal(scene.children[0].geometry.instanceCount, 0);
    }
    assert.ok(planes().length <= 12);
    assert.ok(planes().every((p) => p.position.toArray().every(Number.isFinite)));
  }
  assert.equal(new Set(planes().map((p) => p.geometry)).size, 2);
  fx.clear();
  assert.equal(planes().length, 0);
});
