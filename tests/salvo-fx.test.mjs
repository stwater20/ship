import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../vendor/three.module.js';
import { createEscort } from '../escort.js';
import { createDuelFX } from '../duel-fx.js';
import { BY_ID } from '../fleet.js';

function sceneWithEffects(id) {
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera();
  const fx = createDuelFX(T, scene, () => 1);
  const [{ geometry, material }, light] = scene.children;
  const { center, shape, tip } = geometry.attributes;
  const match = createEscort(0, BY_ID[id], BY_ID.takao, [BY_ID.kongo, BY_ID.mutsuki]);
  const boat = { ...match.start };
  const frame = (dt, shots = [], events = [], wings = []) => {
    fx.update(dt, camera, shots, events, wings, 8, 8, match, boat);
    const data = center.data;
    assert.ok(geometry.instanceCount < data.count);
    assert.ok(data.array.subarray(0, data.stride * geometry.instanceCount).every(Number.isFinite));
  };
  function particles(type) {
    const result = [];
    for (let i = 0; i < geometry.instanceCount; i++) {
      if (shape.getW(i) === type) result.push(new T.Vector3().fromBufferAttribute(center, i));
    }
    return result;
  }
  return { scene, fx, geometry, material, light, boat, match, tip, frame, particles };
}

test('Air defence belongs to the original target and a flak burst stays put after the hull turns', () => {
  const { frame, match, boat, particles } = sceneWithEffects('akagi');
  match.update(boat, 0.05, false, true);
  const [wing] = match.sorties;
  match.selectTarget(1);
  const defender = match.enemies[0].boat;
  wing.age = wing.duration - 1.46;
  frame(0.02, [], [], [wing]);
  const deck = particles(0);
  assert.equal(deck.length, 1);
  assert.ok(Math.hypot(deck[0].x - defender.x, deck[0].z - defender.z) < 15);
  wing.age = wing.duration - 1.12;
  frame(0.34, [], [], [wing]);
  const smoke = particles(1);
  assert.ok(smoke.length && smoke.every((p) => p.y > 20));
  defender.x += 100;
  defender.yaw += 1;
  frame(0, [], [], [wing]);
  assert.deepEqual(particles(1), smoke);
  assert.equal(match.stats.hits, 0);
  assert.ok(match.enemies.every((e) => e.hp === 100));
  wing.age = wing.duration + 1.2;
  frame(0.05, [], [], [wing]);
  assert.equal(particles(1).length, 0);
});

test('Muzzle flare reflects on the sea, while the shock wash outlives the flash', () => {
  const { match, boat, frame, particles } = sceneWithEffects('yamato');
  match.update(boat, 0.05, false, false, false, true);
  const [shot] = match.shots;
  frame(0.51, [shot]);
  const highlights = particles(7);
  assert.ok(highlights.length && highlights.every((p) => Math.abs(p.y - 1.54) < 0.001));
  shot.age = 0.51;
  frame(0.05, [shot]);
  assert.equal(particles(7).length, 0);
  assert.ok(particles(6).length);
  assert.ok(particles(1).some((p) => p.y > 20));
});

test('The attack pass detonates along the target deck, while a miss only churns the water', () => {
  const { match, frame, fx, particles } = sceneWithEffects('akagi');
  const { x, z, yaw } = match.rival;
  const event = { type: 'hit', side: 'player', x, z, air: true, targetId: 'enemy0' };
  frame(0.27, [], [event]);
  frame(0.05);
  const glints = particles(7);
  const offsets = glints.map((p) => (p.x - x) * Math.sin(yaw) + (p.z - z) * Math.cos(yaw));
  assert.equal(offsets.length, 3);
  assert.ok(offsets.every((n, i) => Math.abs(n - (i - 1) * 11) < 0.01));
  fx.clear();
  frame(0.8, [], [{ ...event, type: 'miss' }]);
  frame(0.05);
  assert.equal(particles(7).length, 0);
  assert.equal(particles(4).length, 0);
  assert.ok(particles(6).length > 1);
});

test('The shared batch handles concurrent sinkings and can be reset or permanently disposed', () => {
  const { scene, match, boat, frame, fx, geometry, material, light } = sceneWithEffects('akagi');
  match.update(boat, 0.05, false, true);
  const events = match.enemies.map((actor, i) => ({
    type: 'hit',
    side: 'player',
    special: 'heavy',
    sunk: true,
    x: actor.boat.x,
    z: actor.boat.z,
    targetId: 'enemy' + i,
  }));
  frame(0.05, [], events, match.sorties);
  for (let i = 1; i < 70; i++) frame(0.05, [], [], match.sorties);
  const watched = [geometry, material, material.uniforms.noiseMap.value, scene.children[2].geometry];
  const released = [];
  for (const resource of watched) resource.addEventListener('dispose', () => released.push(resource));
  fx.clear();
  assert.equal(scene.children.length, 2);
  assert.equal(geometry.instanceCount, 0);
  assert.equal(light.visible, false);
  assert.deepEqual(released, [watched[3]]);
  fx.dispose();
  fx.dispose();
  frame(0, [], events, match.sorties);
  assert.equal(scene.children.length, 0);
  assert.equal(released.length, watched.length);
  assert.equal(new Set(released).size, watched.length);
});
