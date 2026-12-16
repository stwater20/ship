// Run with node --test tests/autopilot.test.mjs (Node 22.7+). No browser or dependencies.
import assert from 'node:assert/strict';
import test from 'node:test';
import { createAutopilot, voyageStart } from '../autopilot.js';
import { SHIPS, VOYAGES } from '../fleet.js';
import { START, TOUR_SPOTS, WORLD_X, WORLD_Z, coastSD } from '../geography.js';
import { advanceBoat } from '../physics.js';

const distance = (a, b) => Math.hypot(b.x - a.x, b.z - a.z);
const pilot = () => createAutopilot({ coastSD, worldX: WORLD_X, worldZ: WORLD_Z });
const atRest = pos => ({
  ...pos, vx: 0, vz: 0, vF: 0, yawRate: 0, speed: 0, steer: 0, throttle: 0, nitro: 1,
});
const start = index => index ? voyageStart(TOUR_SPOTS[index], coastSD) : START;
const dt = 1 / (Number(process.env.AUTOPILOT_HZ) || 20);

test('Starts face their buoy with room to get under way', () => {
  for (const voyage of VOYAGES) {
    const goal = TOUR_SPOTS[voyage.start].sea;
    const p = start(voyage.start);
    const d = distance(p, goal);
    assert.ok(d > 75);
    if (voyage.start) assert.ok(Math.abs(d - 200) < 0.001);
    const end = { x: p.x + d * Math.sin(p.yaw), z: p.z + d * Math.cos(p.yaw) };
    assert.ok(distance(end, goal) < 1);
    for (let i = 0; i <= d; i += 5) {
      assert.ok(coastSD(p.x + i * Math.sin(p.yaw), p.z + i * Math.cos(p.yaw)) < -44);
    }
  }
});

test('Replanning around Taiwan, changing destination, then taking manual control', () => {
  const auto = pilot(), boat = atRest(START);
  const west = TOUR_SPOTS[15].sea;
  auto.steer(boat, west, dt);
  assert.ok(auto.route.length > 1);
  assert.deepEqual(auto.route.at(-1), west);
  auto.steer(boat, TOUR_SPOTS[0].sea, dt);
  assert.deepEqual(auto.route, [TOUR_SPOTS[0].sea]);
  auto.reset();
  assert.equal(auto.route.length, 0);
});

function sail(auto, boat, spec, index) {
  const stop = TOUR_SPOTS[index];
  const label = spec.id + ' → ' + stop.id;
  const onCollision = () => assert.fail(label + ' hit the coast');
  const onEdge = () => assert.fail(label + ' left the map');
  const deadline = distance(boat, stop.sea) / 8 + 90;
  for (let elapsed = 0; elapsed < deadline; elapsed += dt) {
    if (distance(boat, stop.sea) < 75) return;
    const input = auto.steer(boat, stop.sea, dt);
    advanceBoat(boat, input, spec, dt, onCollision, onEdge);
  }
  assert.fail(label + ' missed the buoy');
}

test('Taking the helm facing Guishan backs away from land and then reaches Qingshui', () => {
  const auto = pilot();
  const boat = atRest({ ...TOUR_SPOTS[4].sea, yaw: -Math.PI / 2 });
  assert.ok(auto.steer(boat, TOUR_SPOTS[5].sea, dt).thr < 0);
  sail(auto, boat, SHIPS[0], 5);
});

test('Boost consumption and recovery follow the selected ship class', () => {
  for (const spec of SHIPS) {
    const boat = { ...atRest(START), throttle: 1, nitro: 0.5 };
    advanceBoat(boat, { thr: 1, steer: 0, boost: true }, spec, dt);
    const used = 0.5 - boat.nitro;
    assert.ok(Math.abs(used / dt - (spec.type === 'DD' ? 0.09 : 0.12)) < 1e-9);
    advanceBoat(boat, { thr: 1, steer: 0, boost: false }, spec, dt);
    const restored = boat.nitro - (0.5 - used);
    assert.ok(Math.abs(restored / dt - (spec.type === 'CL' ? 0.0525 : 0.035)) < 1e-9);
  }
});

for (const voyage of VOYAGES) {
  test(voyage.name + ' • all ships reach each stop in sequence', () => {
    for (const spec of SHIPS) {
      const auto = pilot(), boat = atRest(start(voyage.start));
      for (let i = voyage.start; i <= voyage.end; i++) sail(auto, boat, spec, i);
    }
  });
}
