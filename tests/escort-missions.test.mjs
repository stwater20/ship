import test from 'node:test';
import assert from 'node:assert/strict';
import { BY_ID, ROSTER } from '../fleet.js';
import {
  operations,
  partnerOptions,
  choosePartner,
  restoreOperations,
  escortReport,
} from '../escort-missions.js';

test('a starter can always sail with a different owned surface ship', () => {
  const owned = new Set(ROSTER.filter((s) => s.starter).map((s) => s.id));
  for (const ship of ROSTER) {
    const valid = partnerOptions(ship, owned);
    assert.ok(valid.length > 0);
    assert.ok(valid.every((s) => owned.has(s.id) && s.type !== 'CV' && s !== ship));
    for (const id of [ship.id, 'akagi', 'yamato', 'unknown', undefined]) {
      assert.ok(valid.includes(choosePartner(ship, owned, id)));
    }
  }
  assert.equal(choosePartner(BY_ID.akagi, owned).id, 'takao');
  assert.equal(choosePartner(BY_ID.akagi, owned, 'kongo').id, 'kongo');
  owned.add('yamato');
  assert.equal(choosePartner(BY_ID.akagi, owned, 'yamato').id, 'yamato');
});

test('each exercise has two distinct opponents and an independent save slot', () => {
  assert.equal(operations.length, 4);
  for (const { enemies } of operations) {
    assert.equal(new Set(enemies.map((s) => s.id)).size, 2);
  }
  assert.deepEqual(restoreOperations(), [0, 0, 0, 0]);
  assert.deepEqual(restoreOperations([1, 3, 5, 7, 7]), [1, 3, 5, 7]);
  assert.deepEqual(restoreOperations([2, 8, 4, '7']), [0, 0, 0, 0]);
});

test('victory goals accumulate across attempts without repeating research bonuses', () => {
  const report = (sunk, hp, best = 0, result = 'win') =>
    escortReport({ result, stats: { sunk }, ally: { hp } }, best);
  assert.deepEqual(report(1, 49), { earned: 1, best: 1, bonus: 0, reward: 260 });
  assert.deepEqual(report(1, 50), { earned: 5, best: 5, bonus: 50, reward: 310 });
  assert.deepEqual(report(2, 49, 5), { earned: 3, best: 7, bonus: 50, reward: 310 });
  assert.deepEqual(report(2, 50, 7), { earned: 7, best: 7, bonus: 0, reward: 260 });
  assert.deepEqual(report(2, 50), { earned: 7, best: 7, bonus: 100, reward: 360 });
  assert.deepEqual(report(2, 50, 3, 'loss'), { earned: 0, best: 3, bonus: 0, reward: 100 });
});
