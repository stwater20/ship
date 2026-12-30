import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../vendor/three.module.js';
import { createSternWash } from '../stern-wash.js';
import { createFestival } from '../festival.js';

test('A turn leaves the previous course in the water, then the trail disperses', () => {
  const scene = new T.Scene();
  const wake = createSternWash(T, scene, {}, '', '');
  const boat = { x: 0, z: 0, yaw: 0, speed: 15, vF: 15 };
  const [mesh] = scene.children;
  const geo = mesh.geometry;
  for (let i = 0; i < 120; i++) {
    boat.z = 3 * i;
    wake.update(boat, 4, i * 0.2);
  }
  assert.ok(mesh.visible);
  const { position, wash } = geo.attributes;
  assert.ok(geo.drawRange.count <= geo.index.count);
  const center = Array.from(wash.array).findIndex((n, i) => i % 3 === 0 && n === 0) / 3;
  const columns = 2 * center + 1;
  const oldX = position.getX(center);
  boat.yaw = 0.38;
  boat.z += 3;
  wake.update(boat, 4, 24);
  assert.ok(Math.abs(position.getX(center) - oldX) > 5);
  assert.equal(position.getX(center + columns), oldX);
  assert.ok(position.array.every(Number.isFinite));
  assert.equal(scene.children.length, 1);
  boat.speed = 0;
  wake.update(boat, 4, 35);
  assert.equal(mesh.visible, false);
  wake.reset();
  boat.speed = 12;
  wake.update(boat, 4, 0);
  assert.equal(mesh.visible, false);
});

test('The strongest firework illuminates the water only while the blossom is lit', () => {
  const scene = new T.Scene();
  const festival = createFestival(T, scene);
  const camera = new T.PerspectiveCamera();
  festival.burst(5, 2, -100, 'show');
  festival.update(0.32, camera);
  assert.equal(festival.reflection.intensity, 0);
  festival.update(0.48, camera);
  assert.ok(festival.reflection.intensity > 0);
  assert.equal(festival.reflection.position.x, 5);
  assert.equal(festival.reflection.position.z, -100);
  for (let i = 0; i < 120; i++) {
    if (i % 9 === 0) festival.burst(i, 1, -50, 'show');
    festival.update(0.035, camera);
    for (const mesh of scene.children)
      assert.ok(mesh.geometry.drawRange.count <= mesh.geometry.attributes.position.count);
  }
  festival.clear();
  assert.equal(festival.reflection.intensity, 0);
  assert.ok(scene.children.every((o) => !o.visible));
});
