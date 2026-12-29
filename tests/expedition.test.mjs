import test from 'node:test';
import assert from 'node:assert/strict';
import { BY_ID, ROSTER } from '../fleet.js';
import {
  battlePlan,
  canPaint,
  choosePassage,
  legs,
  newRun,
  passages,
  restoreExpedition,
  resupply,
  runReward,
  settleLeg,
} from '../expedition.js';

const owned = new Set(ROSTER.filter((s) => s.starter).map((s) => s.id));
const bookWithPair = () => ({ ...restoreExpedition(null, owned), run: newRun('akagi', 'takao') });
const win = { result: 'win', playerHP: 63, ally: { hp: 37 }, stats: { sunk: 2 }, timeLeft: 10 };
const reload = (book) => restoreExpedition(JSON.parse(JSON.stringify(book)), owned);

test('both branches have unique opponents and a stable four-leg route', () => {
  assert.deepEqual(
    legs.flat(),
    passages.map((n) => n.id),
  );
  for (const ids of legs) {
    for (const id of ids) {
      assert.equal(passages[id].stage, legs.indexOf(ids));
      assert.equal(new Set(passages[id].enemies.map((s) => s.id)).size, 2);
    }
  }
  const book = bookWithPair();
  assert.equal(choosePassage(book.run, 5), false);
  assert.equal(resupply(book.run, 'armor'), false);
  assert.equal(settleLeg(book, { result: null }), 0);
  assert.equal(book.run.phase, 'ready');
  assert.deepEqual(reload(book), book);
});

test('a settled win persists before debrief and cannot be collected twice', () => {
  const book = bookWithPair();
  assert.equal(settleLeg(book, win), 120);
  assert.deepEqual(book.run.hp, [63, 37]);
  assert.equal(settleLeg(book, win), 0);
  assert.equal(battlePlan(book.run), null);
  assert.deepEqual(reload(book), book);
  assert.equal(resupply(book.run, 'armor'), true);
  assert.equal(resupply(book.run, 'wing'), false);
  assert.deepEqual(book.run.hp, [98, 72]);
  assert.equal(choosePassage(book.run, 2), true);
  assert.equal(choosePassage(book.run, 3), false);
  assert.equal(battlePlan(book.run).goal, 'clear');
  assert.deepEqual(reload(book), book);
  assert.equal(settleLeg(book, { result: 'loss' }), 0);
  assert.equal(book.run.phase, 'lost');
  assert.deepEqual(reload(book), book);
  assert.deepEqual(book.run.hp, [100, 100]);
  assert.deepEqual(book.run.mods, ['armor']);
  assert.equal(settleLeg(book, win), 0);
  book.run.phase = 'ready';
  assert.equal(settleLeg(book, win), 210);
  assert.equal(resupply(book.run, 'armor'), false);
  assert.ok(resupply(book.run, 'repair'));
  assert.deepEqual(book.run.hp, [100, 100]);
  assert.equal(runReward(book.run), 330);
});

test('skins and medals unlock across routes, class clears use distinct flagships', () => {
  let book = bookWithPair();
  assert.ok(!canPaint(book, 'indigo'));
  for (const [i, flag] of ['akagi', 'shimakaze', 'kongo', 'takao', 'takao'].entries()) {
    book.run = newRun(flag, flag === 'takao' ? 'kongo' : 'takao');
    const route = i === 0 ? [0, 1, 3, 5] : [0, 2, 4, 5];
    for (const id of route) {
      assert.ok(choosePassage(book.run, id));
      assert.equal(settleLeg(book, { ...win, ally: { hp: 60 } }), passages[id].reward);
      if (id !== 5) assert.ok(resupply(book.run, 'repair'));
      book = reload(book);
    }
    assert.equal(book.clears, i + 1);
    assert.equal(book.run.phase, 'won');
    assert.equal(settleLeg(book, win), 0);
    assert.ok(canPaint(book, 'indigo'));
    assert.equal(canPaint(book, 'frost'), i > 0);
    assert.equal(book.awards.includes('fleet'), i >= 3);
    if (i === 4) assert.deepEqual(book.run.awarded, []);
    book.paint = 'indigo';
    assert.deepEqual(reload(book), book);
    assert.equal(runReward(book.run), i ? 970 : 850);
  }
  assert.equal(book.awards.length, 6);
  assert.equal(new Set(book.awards).size, 6);
  assert.equal(book.flags.length, 4);
  assert.equal(book.best, 180);
});

test('invalid or stale checkpoint data never spawns a locked vessel or duplicate refit', () => {
  const old = bookWithPair();
  for (const fields of [
    { phase: 'won' },
    { route: [5] },
    { route: [0, 1], target: 5 },
    { hp: [1, 105] },
    { hp: [0, 9] },
    { flag: BY_ID.yamato.id },
    { ally: 'akagi' },
    { ally: 'hosho' },
    { mods: ['unknown'] },
    { route: [0, 1], target: 4, mods: ['armor', 'armor'] },
    { phase: 'supply', route: [] },
    { phase: 'invalid' },
    { target: '0' },
  ]) {
    assert.equal(reload({ ...old, run: { ...old.run, ...fields } }).run, null);
  }
  const book = restoreExpedition(
    { paint: 'frost', awards: ['atlas', 'atlas', 'bad'], records: ['4', null, -1] },
    owned,
  );
  assert.equal(book.paint, 'standard');
  assert.deepEqual(book.awards, ['atlas']);
  assert.deepEqual(book.records, [0, 0, 0, 0, 0, 0]);
});
