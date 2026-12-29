import test from 'node:test';
import assert from 'node:assert/strict';
import { configureBridge, createHelm, gearKeys, knots, nearestOrder } from '../helm.js';
import { clockLabel, createFlight, deck, flightHUD, TRIAL_SECONDS } from '../flight.js';

const neutral = { thr: 0, steer: 0, boost: false };
function takeoff(limited = true, deckY = 9) {
  const flight = createFlight(limited, deckY);
  const boat = {};
  flight.restart(boat);
  return { flight, boat };
}

test('Engine orders step through all eight positions, clamp, and stop from either direction', () => {
  const helm = createHelm();
  const values = [-1, -0.52, -0.2, 0, 0.16, 0.34, 0.6, 1];
  assert.equal(helm.name, '停車');
  for (let i = 0; i < 6; i++) helm.step(gearKeys.KeyS);
  for (const [i, value] of values.entries()) {
    assert.equal(helm.thr, value);
    assert.equal(nearestOrder(value), i);
    helm.step(gearKeys.ArrowUp);
  }
  assert.equal(helm.thr, 1);
  helm.step(gearKeys.KeyX);
  assert.equal(helm.thr, 0);
  helm.step(gearKeys.ArrowDown);
  assert.ok(helm.thr < 0);
  helm.step(gearKeys.KeyX);
  helm.step(gearKeys.KeyW);
  assert.equal(helm.thr, 0.16);
  helm.set(-0.54);
  assert.equal(helm.thr, -0.52);
  helm.set(0.75);
  assert.equal(helm.thr, 0.6);
  assert.equal(knots(-1852 / 3600).toFixed(1), '1.0');
});

test('A deck launch accelerates forward before handing over steering, climb and boost', () => {
  const { flight, boat } = takeoff(false, 12);
  const controls = { thr: 1, steer: 1, boost: true };
  const step = (seconds, input) => {
    for (let i = 0; i < seconds * 60; i++) flight.step(boat, 1 / 60, false, input);
  };
  assert.ok(boat.y > 12);
  assert.equal(boat.yaw, deck.yaw);
  step(1, controls);
  assert.equal(boat.x, deck.x);
  assert.ok(boat.z < flight.start.z && boat.speed > 0);
  assert.equal(boat.roll, 0);
  assert.equal(boat.nitro, 1);
  step(2.5, controls);
  assert.ok(boat.x > deck.x && boat.roll > 0);
  assert.ok(boat.y > 25 && boat.pitch > 0);
  assert.ok(boat.boosting && boat.speed > 42);
  const used = boat.nitro;
  step(2, { ...neutral, thr: -1 });
  assert.ok(boat.pitch < 0 && boat.y >= 13);
  assert.ok(!boat.boosting && boat.nitro > used);
  step(18, { ...neutral, thr: 1 });
  assert.ok(boat.y <= 375 && boat.y > 370);
});

test('Automatic flight loops through all rings consistently across frame rates', () => {
  for (const fps of [[15], [30], [60], [144], [20, 30, 60]]) {
    const { flight, boat } = takeoff();
    const passed = new Set();
    let elapsed = 0,
      frame = 0;
    while (elapsed < TRIAL_SECONDS + 1) {
      const dt = 1 / fps[frame++ % fps.length];
      const goal = flight.goal;
      const event = flight.step(boat, dt, true, neutral);
      elapsed += dt;
      if (event === 'finished') break;
      assert.notEqual(event, 'edge');
      assert.ok(boat.y > 0 && boat.y <= 375);
      if (event === 'pass') {
        passed.add(goal.name);
        assert.ok(Math.hypot(boat.x - goal.x, boat.y - goal.y, boat.z - goal.z) < 30);
        assert.notEqual(flight.goal, goal);
      }
    }
    assert.ok(Math.abs(elapsed - TRIAL_SECONDS) < 1 / Math.min(...fps) + 1e-7);
    assert.ok(flight.remaining < 1e-7);
    assert.equal(passed.size, 18);
    assert.equal(flight.score, 20);
    assert.equal(flight.index, 2);
  }
});

test('Restart resets flight controls and ring order while preserving trial time and score', () => {
  for (const limited of [true, false]) {
    const { flight, boat } = takeoff(limited);
    const first = flight.goal;
    for (let i = 0; i < 600; i++) flight.step(boat, 1 / 30, true, neutral);
    assert.ok(flight.index > 0);
    const { remaining, score } = flight;
    flight.restart(boat);
    assert.equal(flight.remaining, remaining);
    assert.equal(flight.score, score);
    assert.equal(flight.goal, first);
    assert.equal(flight.age, 0);
    assert.equal(boat.speed, 0);
    assert.equal(boat.nitro, 1);
    assert.equal(boat.z, flight.start.z);
    if (!limited) {
      for (let i = 0; i < 200 * 30; i++)
        assert.notEqual(flight.step(boat, 1 / 30, true, neutral), 'finished');
      assert.equal(flight.remaining, Infinity);
      assert.ok(flight.score > 20);
    }
  }
});

test('An excursion beyond the flight area gives one warning and guides the plane back', () => {
  const { flight, boat } = takeoff(false);
  for (let i = 0; i < 100; i++) flight.step(boat, 1 / 30, false, neutral);
  Object.assign(boat, { x: 1350, y: 125, z: 0, yaw: Math.PI / 2 });
  let warnings = 0;
  for (let i = 0; i < 300; i++) if (flight.step(boat, 1 / 30, false, neutral) === 'edge') warnings++;
  assert.equal(warnings, 1);
  assert.ok(boat.x < 1340 && !flight.outside);
});

test('Switching modes restores the right controls, speed, timer, altitude and action label', (t) => {
  const nodes = {};
  const element = () => {
    const classes = new Set();
    const style = {
      setProperty(k, v) {
        this[k] = v;
      },
      removeProperty(k) {
        delete this[k];
      },
    };
    const classList = {
      toggle(k, on) {
        if (on) classes.add(k);
        else classes.delete(k);
      },
      remove(...keys) {
        keys.forEach((k) => classes.delete(k));
      },
      contains(k) {
        return classes.has(k);
      },
    };
    return {
      classList,
      style,
      parentElement: { classList },
      querySelector: () => ({}),
      append(child) {
        child.parentElement = this;
      },
      prepend(child) {
        child.parentElement = this;
      },
    };
  };
  const previous = globalThis.document;
  globalThis.document = { getElementById: (id) => (nodes[id] ??= element()) };
  t.after(() => {
    if (previous === undefined) delete globalThis.document;
    else globalThis.document = previous;
  });
  const helm = createHelm();
  configureBridge({ voyage: { battle: true }, stage: { short: '中途島' } }, null);
  assert.match(nodes.tBoost.innerHTML, /閃避/);
  assert.equal(nodes.tBoost.parentElement, nodes.armament);
  assert.ok(nodes.hud.classList.contains('battle'));
  helm.render({ speed: 8, throttle: -0.5, nitro: 0.6 }, true, null);
  assert.equal(nodes.spd.textContent, '15.6');
  assert.equal(nodes.thr.style.width, '50%');
  assert.equal(nodes.nit.style.width, '60%');
  assert.ok(nodes.thr.classList.contains('rev'));
  const { flight, boat } = takeoff();
  configureBridge({ voyage: {} }, flight);
  helm.render(boat, false, flight);
  flightHUD(flight, boat, { name: '赤城' });
  assert.ok(nodes.telegraph.hidden && !nodes.altimeter.hidden);
  assert.equal(nodes.altitude.textContent, '10 m');
  assert.equal(nodes.fireLabel.textContent, '重新起飛');
  assert.equal(nodes.tourCount.textContent, clockLabel(TRIAL_SECONDS));
  assert.equal(nodes.tourTarget.textContent, '甲板起飛');
  assert.equal(nodes.progress.style['--at'], '100%');
  assert.equal(clockLabel(59.1), '1∶00');
  assert.equal(clockLabel(-1), '0∶00');
  configureBridge({ voyage: {} }, null);
  assert.ok(!nodes.telegraph.hidden && nodes.altimeter.hidden);
  assert.ok(nodes.hud.classList.contains('story') && !nodes.hud.classList.contains('flight'));
  assert.equal(nodes.fireLabel.textContent, '放煙火');
  assert.equal(nodes.tBoost.textContent, '加速');
  assert.equal(nodes.tBoost.parentElement, nodes.touch);
});
