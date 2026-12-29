import test from 'node:test';
import assert from 'node:assert/strict';
import { createDuel, SKILLS } from '../duel.js';
import { BY_ID } from '../fleet.js';
import { islets, isletSD } from '../archipelago.js';
import { advanceBoat } from '../physics.js';

const rates = [15, 60, 144];

function setup(id = 'shimakaze', fps = 60, stage = 0, enemy = 'kongo') {
  const match = createDuel(stage, BY_ID[id], BY_ID[enemy]);
  const boat = { ...match.rival, ...match.start };
  function step({ auto = false, fire = false, dodge = false, special = false } = {}) {
    return match.update(boat, 1 / fps, auto, fire, dodge, special);
  }
  function run(seconds, action) {
    const events = [];
    for (let frame = 0; frame < Math.round(seconds * fps); frame++) events.push(...step(action));
    return events;
  }
  return { match, boat, step, run };
}

test('Gunnery rewards either beam and cruising speed at launch. Aircraft ignore heading.', () => {
  for (const [id, base] of [['shimakaze', 5], ['takao', 4], ['kongo', 6], ['akagi', 5]]) {
    for (const degrees of [-110, -65, -50, 0, 75, 90, 130, 180, 450]) {
      const { match, boat, step } = setup(id);
      boat.yaw = Math.PI + (degrees * Math.PI) / 180;
      boat.speed = 8;
      const [event] = step({ fire: true });
      const [shot] = match.shots;
      const beam = id !== 'akagi' && [-110, -65, 75, 90, 450].includes(degrees);
      assert.equal(match.broadside, beam);
      assert.equal(!!event.broadside, beam);
      assert.equal(shot.kind, BY_ID[id].type);
      assert.equal(shot.yaw, boat.yaw);
      assert.equal(shot.damage, base + 3 + (beam ? 2 : 0));
      boat.speed = 0;
      step();
      assert.equal(match.cruising, false);
      assert.equal(shot.damage, base + 3 + (beam ? 2 : 0));
    }
  }
});

test('A skill takes priority over held fire, resolves once and needs a fresh press after cooldown', () => {
  for (const fps of rates) {
    for (const [id, skill, hits, damage] of [
      ['shimakaze', 'torpedo', 1, 11],
      ['takao', 'rapid', 3, 10],
      ['kongo', 'heavy', 1, 12],
      ['akagi', 'wing', 1, 11],
    ]) {
      const { match, step, run } = setup(id, fps);
      assert.equal(match.skill, SKILLS[BY_ID[id].type]);
      assert.ok(match.skillReady);
      const fired = step({ special: true, fire: true });
      assert.equal(fired.length, 1);
      assert.equal(fired[0].special, skill);
      assert.equal(match.cooldown, match.cooldownMax);
      assert.equal(match.skillCooldown, match.skillMax);
      assert.ok(!match.skillReady);
      const contacts = run(3, { special: true }).filter((e) => e.type === 'hit' && e.side === 'player');
      assert.equal(contacts.length, hits);
      assert.ok(contacts.every((e) => e.special === skill));
      assert.equal(match.rivalHP, 100 - damage);
      assert.deepEqual(match.stats, { shots: hits, hits, damage, skills: 1, dodges: 0, perfect: 0 });
      run(match.skillMax - 3, { special: true });
      assert.ok(match.skillReady);
      assert.equal(match.stats.skills, 1);
      step();
      step({ special: true });
      assert.equal(match.stats.skills, 2);
    }
  }
});

test('Torpedoes interrupt a gun reload and take longer than the shells. Excess damage is excluded.', () => {
  const { match, step, run } = setup();
  match.rivalHP = 7;
  step({ fire: true });
  run(0.25);
  step({ special: true });
  const [shell, torpedo] = match.shots;
  assert.ok(torpedo.duration > shell.duration);
  assert.equal(match.cooldown, match.cooldownMax);
  run(1);
  assert.equal(match.rivalHP, 2);
  run(2);
  assert.equal(match.result, 'win');
  assert.equal(match.stats.damage, 7);
  assert.equal(match.stats.hits, 2);
  assert.ok(!match.skillReady);
});

test('An elite order upgrades airborne aircraft without restarting the sortie or scoring twice', () => {
  const { match, step, run } = setup('akagi');
  step({ fire: true });
  run(1);
  const [first] = match.sorties;
  const [order] = step({ special: true });
  assert.ok(order.air && order.upgrade);
  assert.deepEqual(match.sorties, [first]);
  assert.equal(match.shots[0], first);
  assert.ok(first.age > 1);
  assert.equal(first.special, 'wing');
  run(2);
  assert.equal(match.stats.damage, 11);
  assert.equal(match.stats.shots, 1);
  assert.equal(match.stats.hits, 1);
  assert.ok(match.sorties.includes(first) && !match.shots.includes(first));
  run(4, { fire: true });
  assert.ok(!match.sorties.includes(first));
  assert.equal(match.stats.hits, 2);
  assert.equal(match.stats.damage, 16);
});

test('The last 0.20 seconds restore boost and grant a single four-second counter window', () => {
  for (const fps of rates) {
    for (const timing of [0.4, 0.2]) {
      const { match, boat, step, run } = setup('shimakaze', fps);
      boat.nitro = 0.5;
      run(2);
      while (match.incoming > timing + 1e-8) step();
      step({ dodge: true });
      const [miss] = run(0.5);
      const perfect = timing === 0.2;
      assert.equal(miss.type, 'miss');
      assert.equal(!!miss.perfect, perfect);
      assert.equal(match.stats.perfect, Number(perfect));
      assert.equal(match.stats.dodges, 1);
      assert.equal(boat.nitro, perfect ? 0.7 : 0.5);
      assert.equal(match.counterLeft > 3.5, perfect);
      const [shot] = step({ fire: true });
      assert.equal(!!shot.counter, perfect);
      assert.equal(match.shots[0].damage, perfect ? 8 : 5);
      assert.equal(match.counterLeft, 0);
      assert.ok(!step({ special: true })[0].counter);
    }
  }
  const { match, run, step } = setup();
  run(2.9);
  step({ dodge: true });
  run(0.3);
  assert.ok(match.counterLeft > 0);
  run(4);
  assert.equal(match.counterLeft, 0);
  assert.ok(!step({ fire: true })[0].counter);
});

test('An islet intercepts salvos on each shore without a dodge prompt. Aircraft can cross.', () => {
  for (const id of ['shimakaze', 'akagi']) {
    const { match, boat, step, run } = setup(id);
    // Put the shrine islet squarely between the two hulls.
    boat.x = -226;
    boat.z = 358;
    const carrier = id === 'akagi';
    step({ auto: true });
    assert.ok(match.cover);
    assert.equal(match.stats.shots, Number(carrier));
    if (!carrier) step({ special: true });
    run(2);
    assert.equal(match.incoming, null);
    const events = run(1.5);
    const contacts = events.filter((e) => e.type !== 'fire');
    const player = contacts.find((e) => e.side === 'player');
    const rival = contacts.find((e) => e.side === 'rival');
    assert.ok(rival.cover && isletSD(rival.x, rival.z) >= 0);
    assert.equal(match.playerHP, 100);
    assert.equal(match.stats.dodges, 0);
    if (carrier) {
      assert.ok(player.air && player.type === 'hit' && !player.cover);
    } else {
      assert.ok(player.cover && isletSD(player.x, player.z) >= 0);
      assert.ok(player.x < rival.x);
      assert.equal(match.rivalHP, 100);
      run(18);
      assert.ok(!match.cover && match.playerHP < 100, 'A surface opponent moves to regain sight');
    }
  }
});

test('A single precise dodge evades the entire enemy burst and awards one counter', () => {
  for (const fps of rates) {
    const { match, boat, step } = setup('kongo', fps, 2, 'takao');
    boat.nitro = 0.5;
    const contact = [];
    for (let i = 0; i < fps * 25; i++) {
      const dodge = match.incomingShot?.special === 'rapid' && match.incoming <= 0.2;
      const events = step({ dodge });
      contact.push(...events.filter((e) => e.special === 'rapid' && e.type !== 'fire'));
      if (contact.length === 3) break;
    }
    assert.equal(contact.length, 3);
    assert.ok(contact.every((e) => e.type === 'miss'));
    assert.equal(contact.filter((e) => e.perfect).length, 1);
    assert.equal(match.stats.perfect, 1);
    assert.equal(boat.nitro, 0.7);
  }
});

test('Automatic captains use class skills and can counter across refresh rates and stages', () => {
  const world = { islands: islets, landSD: () => -500 };
  const captains = ['shimakaze', 'kongo', 'akagi', 'takao'];
  const enemies = ['kongo', 'akagi', 'takao', 'yukikaze'];
  for (const fps of rates) {
    for (const [stage, id] of captains.entries()) {
      const { match, boat } = setup(id, fps, stage, enemies[stage]);
      let playerSkill = false, rivalSkill = false;
      while (!match.result) {
        const input = match.autoInput(boat, 1 / fps);
        advanceBoat(boat, input, match.playerSpec, 1 / fps, assert.fail, assert.fail, world);
        const events = match.update(boat, 1 / fps, true, false, input.boost);
        assert.ok(!match.cover);
        for (const e of events) {
          if (e.type !== 'fire' || !e.special) continue;
          if (e.side === 'player') playerSkill = true;
          else rivalSkill = true;
        }
      }
      assert.ok(playerSkill && rivalSkill);
      assert.ok(match.stats.hits <= match.stats.shots);
      assert.equal(match.stats.damage, 100 - match.rivalHP);
      assert.ok(match.stats.skills >= 2);
      assert.ok(match.stats.perfect >= 1 && match.stats.dodges >= match.stats.perfect);
    }
  }
});
