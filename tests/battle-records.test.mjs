import test from 'node:test';
import assert from 'node:assert/strict';
import { readMedals, evaluateTrial, trials } from '../battle-records.js';

test('Legacy wins and invalid medal fields never award undeserved stars', () => {
  assert.deepEqual(readMedals(new Set([0, 2, 3]), [null, 7, 5, '7']), [1, 0, 5, 1]);
  assert.deepEqual(readMedals(new Set([1])), [0, 1, 0, 0]);
});
test('A stage can be mastered across wins, without rewards for duplicate achievements', () => {
  const win = { result: 'win', stats: { skills: 2, perfect: 0 } };
  assert.deepEqual(evaluateTrial(0, win, 0), { earned: 3, best: 3, bonus: 50 });
  win.stats = { skills: 1, perfect: 1 };
  assert.deepEqual(evaluateTrial(0, win, 3), { earned: 5, best: 7, bonus: 50 });
  assert.deepEqual(evaluateTrial(0, win, 7), { earned: 5, best: 7, bonus: 0 });
});
test('Every challenge needs a victory, and accuracy needs a shot', () => {
  const trial = { stats: { perfect: 1, skills: 2, dodges: 3, shots: 4, hits: 3 }, playerHP: 50 };
  trials.forEach((_, i) => {
    assert.deepEqual(evaluateTrial(i, { ...trial, result: 'win' }, 0), { earned: 7, best: 7, bonus: 100 });
    for (const result of ['draw', 'loss'])
      assert.deepEqual(evaluateTrial(i, { ...trial, result }, 3), { earned: 0, best: 3, bonus: 0 });
  });
  assert.equal(trials[2].test({ stats: { shots: 0, hits: 0 } }), false);
});
