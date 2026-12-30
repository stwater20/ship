import test from 'node:test';
import assert from 'node:assert/strict';
import { BY_ID } from '../fleet.js';
import { createDuel } from '../duel.js';
import { createEscort } from '../escort.js';
import { canCounter } from '../counter.js';
import { hitNotice, updateDuelHUD } from '../scoreboard.js';

function battle(escort, player = 'kongo', fps = 60) {
  const match = escort
    ? createEscort(0, BY_ID[player], BY_ID.takao, [BY_ID.kongo, BY_ID.mutsuki])
    : createDuel(0, BY_ID[player], BY_ID.kongo);
  const boat = { ...match.rival, ...match.start };
  const step = ({ fire = false, dodge = false, skill = false, auto = false } = {}) =>
    match.update(boat, 1 / fps, auto, fire, dodge, skill);
  const ours = (shot) => shot.side === 'player' && shot.sourceId !== 'ally';
  function evade({ hold = false, timing = 0.2 } = {}) {
    // Launch a salvo just before the enemy shot lands, putting even
    // fast-reloading ships on cooldown for the entire opening exchange.
    while (!match.result && (match.incoming == null || match.incoming > timing + 1e-8)) step();
    assert.ok(!match.result);
    step({ fire: true, dodge: true });
    while (!match.result && match.incoming !== null) step({ fire: hold });
  }
  return { match, boat, step, ours, evade };
}

for (const escort of [false, true]) {
  const mode = escort ? 'escort' : 'duel';
  test(mode + ' awards one early counter on a fresh tap at all refresh rates', () => {
    for (const fps of [15, 60, 144]) {
      const { match, step, ours, evade } = battle(escort, 'kongo', fps);
      evade({ hold: true });
      assert.ok(match.cooldown > 3.8 && canCounter(match));
      assert.ok(!step({ fire: true }).some(ours));
      step();
      const [counter] = step({ fire: true }).filter(ours);
      assert.ok(counter.counter && counter.type === 'fire');
      const shots = match.shots.filter(ours);
      assert.equal(shots.length, 2);
      assert.equal(shots[1].damage, shots[0].damage + 3);
      assert.equal(match.cooldown, match.cooldownMax);
      assert.equal(match.counterLeft, 0);
      step();
      assert.ok(!step({ fire: true }).some(ours));
      assert.equal(match.stats.shots, 2);
      assert.equal(match.stats.skills, 0);
    }
  });
  test(mode + ' ordinary evasion cannot fast-load, and simultaneous orders preserve skill priority', () => {
    const normal = battle(escort);
    normal.evade({ timing: 0.4 });
    assert.equal(normal.match.stats.dodges, 1);
    assert.ok(!normal.step({ fire: true }).some(normal.ours));
    const special = battle(escort);
    special.evade();
    const shots = special.step({ fire: true, skill: true }).filter(special.ours);
    assert.equal(shots.length, 1);
    assert.ok(shots[0].counter && shots[0].special === 'heavy');
    assert.equal(special.match.stats.skills, 1);
  });
  test(mode + ' upgrades the original airborne strike without a second launch or a double bonus', () => {
    const { match, step, ours, evade } = battle(escort, 'akagi');
    evade();
    if (escort) match.selectTarget(1);
    const wing = match.sorties.find(ours);
    const { damage, age, targetId } = wing;
    const [counter] = step({ fire: true }).filter(ours);
    assert.ok(counter.counter && counter.upgrade && !counter.special);
    assert.equal(counter.targetId, targetId);
    assert.equal(wing.damage, damage + 3);
    assert.ok(wing.age > age);
    step({ skill: true });
    assert.equal(wing.damage, 11 + 3);
    assert.equal(match.stats.shots, 1);
    assert.equal(match.stats.skills, 1);
    assert.equal(match.sorties.filter(ours).length, 1);
  });
  test(mode + ' automatic fast reload waits until the final second and reacts just once', () => {
    const { match, step, ours, evade } = battle(escort);
    evade();
    const events = [];
    for (let i = 0; i < 175; i++) events.push(...step({ auto: true }).filter(ours));
    assert.ok(!events.some((e) => e.type === 'fire'));
    for (let i = 0; i < 16; i++) events.push(...step({ auto: true }).filter(ours));
    const fire = events.filter((e) => e.type === 'fire');
    assert.equal(fire.length, 1);
    assert.ok(fire[0].counter && !canCounter(match));
  });
}

test('A blocked angle preserves the counter for a clear line of sight', () => {
  const { match, boat, step, evade, ours } = battle(false);
  evade();
  Object.assign(boat, { x: -226, z: 358 });
  assert.ok(!step({ fire: true }).some(ours));
  assert.ok(match.cover && !canCounter(match) && match.counterLeft > 0);
  Object.assign(boat, match.start);
  step();
  assert.ok(step({ fire: true }).find(ours).counter);
});

test('The fire key advertises a counter through the reload and returns to the normal countdown', (t) => {
  const { match, boat, step, evade, ours } = battle(false);
  evade();
  const prev = globalThis.document;
  const fields = {};
  const get = (id) =>
    (fields[id] ??= {
      classList: {
        toggle(k, v) {
          this[k] = v;
        },
      },
      style: { setProperty() {} },
      dataset: {},
      querySelector: (q) => get(id + q),
    });
  globalThis.document = { getElementById: get };
  t.after(() => {
    if (prev === undefined) delete globalThis.document;
    else globalThis.document = prev;
  });
  updateDuelHUD(match, false, boat);
  assert.equal(fields.fireLabel.textContent, '反擊');
  assert.equal(fields.fire.dataset.left, '');
  assert.ok(fields.fire.classList.ready);
  const [counter] = step({ fire: true }).filter(ours);
  hitNotice(counter, (text) => assert.match(text, /反擊.*\+3/), match);
  updateDuelHUD(match, true, boat);
  assert.equal(fields.fireLabel.textContent, '開砲');
  assert.ok(!fields.fire.classList.ready);
  assert.match(fields.fire.dataset.left, /s$/);
});
