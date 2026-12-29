import test from 'node:test';
import assert from 'node:assert/strict';
import { createEscort } from '../escort.js';
import { advanceBoat } from '../physics.js';
import { BY_ID, SHIPS } from '../fleet.js';
import { isletSD } from '../archipelago.js';
import { distance, world } from '../duel.js';

const opponents = [
  ['kongo', 'mutsuki'],
  ['akizuki', 'takao'],
  ['fuso', 'mogami'],
  ['yamato', 'yukikaze'],
].map((pair) => pair.map((id) => BY_ID[id]));

function setup(stage = 0, id = 'shimakaze', partner = id === 'takao' ? 'shimakaze' : 'takao') {
  const match = createEscort(stage, BY_ID[id], BY_ID[partner], opponents[stage]);
  const boat = { ...match.rival, ...match.start };
  const run = (seconds, fire = false, dodge = false, special = false) => {
    const events = [];
    for (let i = 0; i < Math.round(seconds * 60); i++) {
      events.push(...match.update(boat, 1 / 60, false, fire, dodge, special));
    }
    return events;
  };
  return { match, boat, run };
}

test('Changing focus redirects future salvos, including the ally, while in-flight shells keep their target', () => {
  const { match, run } = setup();
  assert.ok(match.escort);
  assert.equal(match.order, 'focus');
  assert.equal(match.timeLeft, 75);
  const [fire] = run(0.1, true);
  assert.equal(fire.sourceId, 'player');
  assert.equal(fire.targetId, 'enemy0');
  assert.equal(match.selectTarget(2), false);
  assert.equal(match.selectTarget(), true);
  assert.equal(match.rival, match.enemies[1].boat);
  assert.equal(match.opponentSpec, match.enemies[1].spec);
  assert.equal(match.ally.targetId, 'enemy1');
  const events = run(2);
  assert.ok(events.some((e) => e.sourceId === 'ally' && e.targetId === 'enemy1' && e.type === 'hit'));
  assert.ok(events.some((e) => e.sourceId === 'player' && e.targetId === 'enemy0' && e.type === 'hit'));
  assert.equal(match.rivalHP, match.enemies[1].hp);
  assert.equal(match.stats.damage, 100 - match.enemies[0].hp);
  assert.equal(match.stats.hits, 1);
  assert.equal(match.stats.shots, 1);
});

test('Carrier upgrades retain the airborne target. A sunken target cannot absorb more damage.', () => {
  const { match, run } = setup(0, 'akagi');
  match.rivalHP = 1;
  run(1.2, true);
  const [wing] = match.sorties;
  assert.ok(match.selectTarget(1));
  const [elite] = run(0.1, false, false, true);
  assert.ok(elite.air && elite.upgrade);
  assert.equal(elite.targetId, 'enemy0');
  assert.equal(match.sorties[0], wing);
  assert.equal(wing.targetId, 'enemy0');
  const contacts = run(2);
  assert.ok(contacts.some((e) => e.sourceId === 'ally' && e.sunk));
  assert.ok(contacts.some((e) => e.sourceId === 'player' && e.lost));
  assert.equal(match.stats.sunk, 1);
  assert.equal(match.stats.damage, 0);
  assert.equal(match.rivalHP, 100);
  assert.equal(match.selectTarget(), false);
});

test('Guard halves outgoing fire at launch and incoming damage on contact. Ally threats do not trigger player evasion.', () => {
  const focus = setup();
  const guard = setup();
  assert.equal(guard.match.toggleOrder(), 'guard');
  const shots = [focus, guard].map(({ run, match }) => {
    const events = run(4);
    assert.ok(match.shots.some((shot) => shot.targetId === 'ally'));
    assert.equal(match.incoming, null);
    assert.equal(match.incomingShot, null);
    return events.find((e) => e.sourceId === 'ally' && e.type === 'hit');
  });
  assert.equal(shots[1].damage, Math.ceil(shots[0].damage / 2));
  focus.run(1);
  guard.run(1, false, true);
  assert.equal(100 - guard.match.ally.hp, Math.ceil((100 - focus.match.ally.hp) / 2));
  assert.equal(guard.match.stats.dodges, 0);
  assert.equal(guard.match.toggleOrder(), 'focus');
  assert.equal(guard.match.toggleOrder(), 'guard');
});

test('Both friends must survive the last frame, and a disabled enemy immediately leaves targeting', () => {
  const { match, run } = setup();
  match.rivalHP = 1;
  run(1.3, true);
  assert.equal(match.targetIndex, 1);
  assert.equal(match.ally.targetId, 'enemy1');
  assert.equal(match.selectTarget(0), false);
  match.rivalHP = 1;
  run(4, true);
  assert.equal(match.result, 'win');
  assert.equal(match.stats.sunk, 2);
  assert.equal(match.shots.length, 0);
  assert.equal(match.selectTarget(), false);
  assert.equal(match.toggleOrder(), 'focus');
  assert.deepEqual(run(1, true), []);

  const clock = setup();
  clock.match.timeLeft = 0.01;
  clock.run(0.1);
  assert.equal(clock.match.result, 'win');
  for (const ally of [false, true]) {
    const trial = setup();
    trial.run(ally ? 4.91 : 3.06);
    if (ally) trial.match.ally.hp = 1;
    else trial.match.playerHP = 1;
    trial.match.timeLeft = 0.05;
    trial.run(0.1);
    assert.equal(trial.match.result, 'loss');
  }
});

test('Perfect defense and rapid-fire orders share the duel clock without leaking to other actors', () => {
  const { match, run } = setup(0, 'takao');
  run(2.95);
  assert.equal(match.incomingShot.targetId, 'player');
  const [miss] = run(0.2, false, true);
  assert.ok(miss.perfect);
  const salvo = run(1, false, false, true).filter((e) => e.sourceId === 'player' && e.type === 'fire');
  assert.equal(salvo.length, 3);
  assert.equal(salvo.filter((e) => e.counter).length, 1);
  assert.ok(salvo.every((e) => e.special === 'rapid'));
  assert.equal(match.stats.skills, 1);
  assert.equal(match.counterLeft, 0);
});

test('Direct fire falls short on the shore while the same target remains accessible to aircraft', () => {
  for (const id of ['shimakaze', 'akagi']) {
    const { match, boat, run } = setup(0, id);
    boat.x = 314;
    boat.z = 385;
    run(0.05, true);
    assert.ok(match.cover);
    const contact = run(3).find((e) => e.sourceId === 'player');
    if (id === 'akagi') assert.ok(contact.air && contact.type === 'hit');
    else assert.ok(contact.cover && contact.type === 'miss' && isletSD(contact.x, contact.z) >= 0);
  }
});

test('The formation can reverse course with a manually controlled escort', () => {
  const { match, boat } = setup(2);
  const initial = { ...boat };
  for (let frame = 0; frame < 600; frame++) {
    const input = { thr: -1, steer: 0, boost: false };
    advanceBoat(boat, input, match.playerSpec, 1 / 30, assert.fail, assert.fail, world);
    match.update(boat, 1 / 30, false, false);
    for (const v of [match.ally, ...match.enemies]) assert.ok(distance(boat, v.boat) < 335);
  }
  assert.ok(distance(boat, initial) > 160);
});

function autoplay(stage, ship, fps, guard) {
  const { match, boat } = setup(stage, ship.id);
  if (guard) match.toggleOrder();
  const dt = 1 / fps;
  const ids = new Set(['player', 'ally', 'enemy0', 'enemy1']);
  let frame = 0;
  while (!match.result) {
    assert.ok(frame++ < fps * 76);
    const input = match.autoInput(boat, dt);
    advanceBoat(boat, input, ship, dt, assert.fail, assert.fail, world);
    const events = match.update(boat, dt, true, false, input.boost);
    for (const event of events) {
      assert.ok(ids.has(event.sourceId) && ids.has(event.targetId));
      assert.notEqual(event.sourceId, event.targetId);
      assert.equal(event.side, event.sourceId.startsWith('enemy') ? 'rival' : 'player');
      if (event.air) assert.equal(event.sourceId, 'player');
    }
    if (frame % 10) continue;
    const fleet = [boat, match.ally.boat, ...match.enemies.filter((e) => e.hp).map((e) => e.boat)];
    for (const [index, member] of fleet.entries()) {
      assert.ok(isletSD(member.x, member.z) < -30);
      for (const other of fleet.slice(index + 1)) {
        const gap = distance(member, other);
        assert.ok(gap >= 67 && gap <= 260);
      }
    }
  }
  assert.ok(match.stats.skills > 0 && match.stats.dodges > 0);
  assert.equal(match.stats.sunk, match.enemies.filter((v) => !v.hp).length);
  if (match.result === 'win') {
    assert.ok(match.playerHP > 0 && match.ally.hp > 0);
    assert.ok(match.stats.sunk === 2 || !match.timeLeft);
  }
  return match;
}

test('All hulls and stages navigate in formation, with guard offering protection on the last stage', () => {
  for (const stage of [0, 1, 2, 3]) {
    for (const ship of SHIPS) {
      const match = autoplay(stage, ship, 20, false);
      if (stage === 0) assert.equal(match.result, 'win');
    }
    const idle = setup(stage);
    idle.run(75);
    assert.equal(idle.match.result, 'loss');
  }
  for (const fps of [15, 60, 144]) {
    for (const id of ['shimakaze', 'takao', 'kongo', 'akagi']) {
      assert.equal(autoplay(3, BY_ID[id], fps, true).result, 'win');
    }
  }
});
