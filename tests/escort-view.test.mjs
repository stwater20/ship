import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../vendor/three.module.js';
import { BY_ID } from '../fleet.js';
import { buildVessel } from '../fleet-models.js';
import { createDuelFX } from '../duel-fx.js';
import { createEscortView } from '../escort-view.js';

function actor(id, x, z, targetId, maxHP = 100) {
  return { boat: { x, z, yaw: 0, vx: 0, vz: 12, speed: 12 }, spec: BY_ID[id], hp: maxHP, maxHP, targetId };
}

function setup(sea = () => 0) {
  const player = actor('kongo', 0, 0, 'enemy0');
  const { boat } = player;
  const match = {
    escort: true,
    targetIndex: 0,
    playerSpec: player.spec,
    playerHP: 100,
    ally: actor('takao', 0, 65, 'enemy1'),
    enemies: [actor('yamato', 150, 0, 'ally', 54), actor('yamato', 150, 65, 'player', 54)],
    get rival() {
      return this.enemies[this.targetIndex].boat;
    },
    get rivalHP() {
      return this.enemies[this.targetIndex].hp;
    },
    get opponentSpec() {
      return this.enemies[this.targetIndex].spec;
    },
  };
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera();
  const fx = createDuelFX(T, scene, sea);
  const view = createEscortView(T, scene, match, sea);
  const { models } = view;
  const model = buildVessel('kongo', 'BB', 0, true);
  const [{ geometry: shots }, light, { geometry: wake }] = scene.children;
  function frame(inFlight = [], events = [], dt = 0.05) {
    view.update(dt, camera, boat);
    fx.update(
      dt,
      camera,
      inFlight,
      events,
      [],
      0,
      0,
      match,
      boat,
      model,
      models['enemy' + match.targetIndex],
      models,
    );
    for (const geometry of [shots, wake]) {
      const data = geometry.attributes.center.data;
      assert.ok(geometry.instanceCount < data.count);
      assert.ok(data.array.subarray(0, data.stride * geometry.instanceCount).every(Number.isFinite));
    }
  }
  return { match, models, model, view, camera, frame, boat, wake, shots, scene, light };
}

function kind(geometry, type) {
  const { shape, center } = geometry.attributes;
  return Array.from({ length: geometry.instanceCount }, (_, i) => i)
    .filter((i) => shape.getW(i) === type)
    .map((i) => new T.Vector3().fromBufferAttribute(center, i));
}

test('Four independent batteries follow orders, including a hostile ship aiming at the ally', () => {
  const { frame, models, model, match, boat } = setup();
  assert.notEqual(models.enemy0, models.enemy1);
  const aimed = (hull, target) => {
    for (const gun of hull.children.slice(1)) {
      const dir = new T.Vector3(target.x, 0, target.z)
        .sub(gun.getWorldPosition(new T.Vector3()))
        .setY(0)
        .normalize();
      const actual = gun.getWorldDirection(new T.Vector3()).setY(0).normalize();
      assert.ok(dir.dot(actual) > 0.999);
    }
  };
  frame();
  aimed(model, match.rival);
  aimed(models.ally, match.enemies[1].boat);
  aimed(models.enemy0, match.ally.boat);
  aimed(models.enemy1, boat);
  match.targetIndex = 1;
  match.ally.targetId = 'enemy0';
  match.enemies[1].targetId = 'ally';
  for (let i = 0; i < 15; i++) frame();
  aimed(model, match.rival);
  aimed(models.ally, match.enemies[0].boat);
  aimed(models.enemy1, match.ally.boat);
});

test('A friendly launch originates on the escort and remains on its old target after switching focus', () => {
  const { frame, models, model, match, shots, light } = setup();
  const shot = {
    sourceId: 'ally',
    targetId: 'enemy1',
    side: 'player',
    kind: 'CL',
    age: 0,
    duration: 1,
    yaw: 0,
    from: { ...match.ally.boat },
    to: { ...match.enemies[1].boat },
  };
  frame([shot]);
  assert.ok(light.position.z > 65);
  assert.ok(models.ally.children[1].userData.fired > 0);
  assert.equal(model.children[1].userData.fired, undefined);
  match.ally.targetId = 'enemy0';
  match.targetIndex = 0;
  for (let i = 1; i <= 19; i++) {
    shot.age = 0.05 * i;
    frame([shot]);
  }
  const heads = kind(shots, 0);
  assert.ok(heads.length > 1);
  assert.ok(heads.every((p) => p.x > 125 && Math.abs(p.z - 65) < 10));
  assert.equal(match.enemies[1].hp, 54);
});

test('Only the wounded hull smokes, sinks and eventually disappears even after a target switch', () => {
  const { frame, match, models, wake, shots } = setup();
  frame();
  assert.equal(shots.instanceCount, 0);
  const other = match.enemies[1];
  other.hp = 13;
  frame();
  assert.ok(kind(shots, 4).every((p) => p.x > 130 && p.z > 42));
  assert.ok(kind(shots, 1).length > 0);
  const original = { ...other.boat };
  other.hp = 0;
  frame(
    [],
    [{ type: 'hit', side: 'player', sourceId: 'ally', targetId: 'enemy1', sunk: true, x: 150, z: 65 }],
  );
  for (let i = 0; i < 27; i++) frame();
  assert.ok(models.enemy1.position.y < -3 && models.enemy1.visible);
  assert.ok(kind(wake, 3).length >= 2);
  for (let i = 0; i < 99; i++) frame();
  assert.equal(models.enemy1.visible, false);
  assert.equal(models.enemy0.visible, true);
  assert.equal(models.ally.visible, true);
  assert.equal(shots.instanceCount, 0);
  assert.deepEqual(other.boat, original);
});

test('Wake foam and funnel smoke stay bounded through a turn, then dispose with the hulls', () => {
  const { frame, match, models, view, scene, wake } = setup(
    (x, z) => Math.cos(z * 0.04) + Math.sin(x * 0.08),
  );
  const ally = match.ally.boat;
  assert.ok(Math.abs(models.ally.rotation.z) > 0.001);
  for (let i = 0; i < 180; i++) {
    ally.z += 0.8;
    ally.yaw = i * 0.013;
    frame();
  }
  assert.equal(models.ally.position.z, ally.z);
  assert.ok(kind(wake, 6).length > 90);
  assert.ok(kind(wake, 1).some((p) => p.y > 10));
  let disposed = 0;
  const watch = (r) => r.addEventListener('dispose', () => disposed++);
  watch(wake);
  watch(scene.children[2].material.uniforms.noiseMap.value);
  for (const hull of Object.values(models)) watch(hull.children[0].geometry);
  view.clear();
  view.clear();
  assert.equal(scene.children.length, 2);
  assert.equal(disposed, 5);
});

test('Guard highlights only the ally, and a rapid-fire order keeps its bearing until the burst ends', () => {
  const { match, models, wake, frame } = setup();
  match.order = 'guard';
  const shot = {
    sourceId: 'ally',
    targetId: 'enemy1',
    side: 'player',
    kind: 'CL',
    age: 0,
    duration: 0.95,
    special: 'rapid',
    yaw: 0,
    from: { ...match.ally.boat },
    to: { ...match.enemies[1].boat },
  };
  frame([shot]);
  assert.deepEqual(
    kind(wake, 3).map((p) => [p.x, p.z]),
    [[0, 65]],
  );
  const gun = models.ally.children[1];
  const aim = gun.rotation.y;
  match.ally.targetId = 'enemy0';
  shot.age = 0.28;
  frame([shot]);
  assert.equal(gun.rotation.y, aim);
  match.order = 'focus';
  shot.age = 0.47;
  frame([shot]);
  assert.notEqual(gun.rotation.y, aim);
  assert.equal(kind(wake, 3).length, 0);
});
