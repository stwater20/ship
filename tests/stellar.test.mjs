import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SAVE,
  initial,
  load,
  choices,
  kit,
  hulls,
  primary,
  roster,
  prizes,
  rating,
  enlist,
  dispatch,
  refit,
  equip,
  sortie,
  act,
  counter,
} from '../fleet/engine.js';
import { SAVE_KEY } from '../defense/engine.js';
import * as navy from '../defense/air/navy.js';
import * as extra from '../defense/air/extra.js';
function sail(g, n, order) {
  const b = sortie(g, n);
  assert.ok(b);
  let result;
  for (let k = 0; k < 6 && !b.done; k++) result = act(g, b, order ?? counter[b.threat]);
  assert.ok(result.done);
  const copy = JSON.stringify(g);
  assert.equal(act(g, b, 0), null);
  assert.equal(JSON.stringify(g), copy);
  return result;
}
test('The independent fleet campaign unlocks 20 unique historical hulls and respects replay rewards', () => {
  const g = initial();
  assert.notEqual(SAVE, SAVE_KEY);
  assert.equal(roster(g).length, 4);
  assert.equal(sortie(g, 1), null);
  assert.equal(enlist(g, 'yamato', 0), false);
  for (const [n, id] of prizes.entries()) {
    const result = sail(g, n);
    assert.equal(result.prize, id);
    assert.equal(g.cleared, n + 1);
    assert.equal(sail(g, n).prize, undefined);
    assert.equal(g.cleared, n + 1);
    assert.deepEqual(load(JSON.stringify(g)), g);
  }
  assert.deepEqual(new Set(roster(g)), new Set(hulls.map((s) => s.id)));
  for (const { id } of hulls) {
    assert.ok(primary(id));
    for (const k of choices(id)) assert.ok(kit[k] && equip(g, id, k));
  }
});
test('Refits, equipment and support depend on ownership, steel and formation', () => {
  const g = initial();
  assert.equal(equip(g, 'akagi', 'torp'), false);
  assert.ok(equip(g, 'akagi', 'kate'));
  const old = rating(g, 'akagi');
  assert.ok(refit(g, 'akagi'));
  assert.equal(refit(g, 'akagi'), false);
  assert.equal(g.steel, 65);
  assert.equal(rating(g, 'akagi').hp, old.hp + 7);
  assert.equal(dispatch(g, 'fubuki'), false);
  assert.equal(dispatch(g, 'yukikaze'), false);
  sail(g, 0);
  assert.ok(dispatch(g, 'yukikaze'));
  assert.ok(enlist(g, 'yukikaze', 2));
  assert.equal(g.support, 'fubuki');
  assert.ok(enlist(g, 'akagi', 0));
  assert.equal(new Set(g.team).size, 4);
  assert.ok(!g.team.includes(g.support));
  const b = sortie(g, 1);
  assert.equal(act(g, b, 0).support, '');
  assert.equal(act(g, b, 2).support, 'fubuki');
  assert.deepEqual(load(JSON.stringify(g)), g);
});
test('A lost exercise preserves ships and gives experience, without unlocking the next ship', () => {
  const g = initial();
  g.cleared = 18;
  const old = g.steel;
  assert.equal(sail(g, 18, 1).won, false);
  assert.equal(g.cleared, 18);
  assert.ok(g.steel > old && g.ships.akagi.xp > 0);
  assert.deepEqual(load('broken'), initial());
  assert.deepEqual(
    load('{"team":["akagi","akagi","akagi","akagi"],"support":"akagi","steel":-1}'),
    initial(),
  );
});
test('Aircraft records have unique designations and individual, valid source references', () => {
  const codes = new Set();
  for (const { planes, sources } of [navy, extra]) {
    for (const [code, name, maker, role, status, note, key] of planes) {
      assert.ok(!codes.has(code), code);
      codes.add(code);
      assert.ok(name && maker && role && status && note);
      assert.equal(new URL(sources[key][1]).protocol, 'https:');
    }
  }
  for (const code of ['A7M', 'A6M', 'E13A', 'B5N', 'D3A']) assert.ok(codes.has(code), code);
  assert.equal(navy.planes.find((p) => p[0] === 'A7M')[4], '試作');
});
