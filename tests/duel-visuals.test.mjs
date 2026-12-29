import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../vendor/three.module.js';
import { BY_ID, SHIPS } from '../fleet.js';
import { buildVessel } from '../fleet-models.js';
import { createDuel } from '../duel.js';
import { createDuelFX } from '../duel-fx.js';
import { visibleWings } from '../carrier-flight.js';

const wave = (x, z) => 1.5 * Math.cos(x * 0.1 + z * 0.043);
function fixture(id = 'yamato', opponent = 'kongo') {
  const match = createDuel(0, BY_ID[id], BY_ID[opponent]);
  const boat = { ...match.rival, ...match.start };
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera();
  const fx = createDuelFX(T, scene, wave);
  const [{ geometry }, light] = scene.children;
  const { center, shape, tip } = geometry.attributes;
  function draw(events = [], dt = 0.05, model, rivalModel) {
    fx.update(
      dt,
      camera,
      match.shots,
      events,
      visibleWings(match, boat),
      8,
      8,
      match,
      boat,
      model,
      rivalModel,
    );
    assert.ok(geometry.instanceCount < center.count);
    const data = center.data;
    assert.ok(data.array.subarray(0, geometry.instanceCount * data.stride).every(Number.isFinite));
  }
  const ofKind = (kind) =>
    Array.from({ length: geometry.instanceCount }, (_, i) => i).filter((i) => shape.getW(i) === kind);
  return { match, boat, fx, draw, ofKind, center, tip, geometry, light, scene };
}

test('Bow, beam and stern salvos use only the turrets on the model and keep a single damage clock', () => {
  for (const [id, turn, rounds] of [
    ['mutsuki', 0, 2],
    ['yamato', 0, 6],
    ['yamato', 0.5, 9],
    ['yamato', 1, 3],
    ['kongo', 0.5, 8],
    ['tone', 0.5, 4],
  ]) {
    const { boat, match, draw, ofKind, center, light } = fixture(id);
    boat.yaw = Math.atan2(match.rival.x - boat.x, match.rival.z - boat.z) + turn * Math.PI;
    const events = match.update(boat, 0.05, false, true);
    draw(events);
    assert.ok(light.intensity > 0);
    const [shot] = match.shots;
    shot.age = 0.55;
    Object.freeze(shot);
    draw([], 0);
    // A glow and a hot core per round; measure unique heads at the apex.
    const positions = ofKind(0)
      .filter((i) => center.getY(i) > 12)
      .map((i) => center.getX(i) + ',' + center.getZ(i));
    assert.equal(new Set(positions).size, rounds, id);
    assert.equal(match.shots.length, 1);
    assert.equal(match.rivalHP, 100);
  }
});

test('Destroyer special draws five wave-following wakes, without a cannon flash or high arc', () => {
  const { boat, match, draw, ofKind, center, light } = fixture('shimakaze');
  const events = match.update(boat, 0.05, false, true, false, true);
  const [shot] = match.shots;
  assert.equal(shot.special, 'torpedo');
  shot.age = shot.duration / 2;
  draw(events);
  const heads = ofKind(0);
  assert.equal(new Set(heads.map((i) => center.getX(i))).size, 5);
  for (const i of heads) assert.ok(Math.abs(center.getY(i) - wave(center.getX(i), center.getZ(i))) < 1.2);
  assert.ok(ofKind(2).length > heads.length * 2);
  assert.equal(light.intensity, 0);
});

test('Miss plumes lift clear of a stationary ship, while damage smoke follows a wounded hull', () => {
  const { boat, match, draw, ofKind, center, tip, light, fx, geometry } = fixture();
  draw([{ type: 'miss', side: 'rival', x: boat.x, z: boat.z }], 0.32);
  draw();
  assert.ok(ofKind(5).some((i) => tip.getY(i) - center.getY(i) > 23));
  assert.ok(
    ofKind(5).every(
      (i) =>
        Math.abs(
          (center.getX(i) - boat.x) * Math.cos(boat.yaw) - (center.getZ(i) - boat.z) * Math.sin(boat.yaw),
        ) > 8,
    ),
  );
  assert.equal(ofKind(4).length, 0);
  assert.equal(light.intensity, 0);
  assert.ok(ofKind(3).length >= 2);
  fx.clear();
  assert.equal(geometry.instanceCount, 0);
  match.playerHP = 20;
  draw();
  assert.ok(ofKind(4).length > 0);
  boat.x += 90;
  draw();
  assert.ok(ofKind(1).every((i) => Math.abs(center.getX(i) - boat.x) < 20));
});

test('Simultaneous special attacks stay within the shared pool and clear between duels', () => {
  for (const pair of [
    ['mogami', 'mogami'],
    ['yamato', 'akagi'],
    ['akagi', 'akagi'],
  ]) {
    const { boat, match, draw, fx, geometry, light, scene } = fixture(...pair);
    for (let i = 0; i < 360; i++) {
      const events = match.update(boat, 0.05, true, false, false, i === 0);
      draw(events);
    }
    fx.clear();
    assert.equal(scene.children.length, 2);
    assert.equal(geometry.instanceCount, 0);
    assert.equal(light.visible, false);
  }
});

test('Heavy impacts flash across the deck and leave drifting smoke before clearing completely', () => {
  const { match, draw, ofKind, light, geometry } = fixture();
  const { x, z } = match.rival;
  draw([{ type: 'hit', special: 'heavy', side: 'player', x, z }], 0.45);
  assert.ok(light.intensity > 0);
  draw([], 1.8);
  assert.ok(ofKind(4).length > 20);
  assert.ok(ofKind(3).length >= 2);
  draw([], 1.2);
  assert.equal(light.intensity, 0);
  assert.equal(ofKind(4).length, 0);
  assert.ok(ofKind(1).length > 0);
  draw();
  assert.equal(geometry.instanceCount, 0);
});

test('Island cover produces a single harmless column at the recorded shoreline', () => {
  const { boat, draw, ofKind, center, light } = fixture();
  draw([{ type: 'miss', cover: true, side: 'rival', x: boat.x, z: boat.z }], 0.4);
  draw();
  const water = ofKind(5);
  assert.ok(water.length > 0);
  assert.ok(water.every((i) => center.getX(i) === boat.x && center.getZ(i) === boat.z));
  assert.equal(light.intensity, 0);
});

test('All viewer ships keep a single mesh and each active gunship preserves the original silhouette', () => {
  const vertices = (group) =>
    group.children.reduce((sum, m) => sum + m.geometry.attributes.position.count, 0);
  for (const { id, type, index } of SHIPS) {
    const still = buildVessel(id, type, index);
    const live = buildVessel(id, type, index, true);
    assert.equal(still.children.length, 1);
    assert.ok(live.userData.halfBeam > 2);
    if (type === 'CV') {
      assert.equal(live.children.length, 1);
      assert.ok(live.userData.deckY > 6);
      continue;
    }
    assert.ok(live.children.length >= 3 && live.children.length <= 5, id);
    assert.equal(vertices(live), vertices(still));
    const a = new T.Box3().setFromObject(still),
      b = new T.Box3().setFromObject(live);
    assert.ok(a.min.distanceTo(b.min) < 0.001 && a.max.distanceTo(b.max) < 0.001, id);
  }
});

test('Both broadsides track the target at each pivot, flash from the muzzle and recoil', () => {
  const { match, boat, draw, light } = fixture();
  const model = buildVessel('yamato', 'BB', 5, true);
  const player = new T.Group();
  player.add(model);
  const rival = buildVessel('kongo', 'BB', 0, true);
  const bearing = Math.atan2(match.rival.x - boat.x, match.rival.z - boat.z);
  player.rotation.y = boat.yaw = bearing + Math.PI / 2;
  rival.rotation.y = match.rival.yaw = bearing - Math.PI / 2;
  player.position.set(boat.x, 1, boat.z);
  const events = match.update(boat, 0.05, false, true);
  rival.rotation.y = match.rival.yaw;
  rival.position.set(match.rival.x, 2, match.rival.z);
  draw(events, 0.05, model, rival);
  for (const [hull, target] of [
    [model, rival],
    [rival, player],
  ]) {
    for (const gun of hull.children.slice(1)) {
      const position = gun.getWorldPosition(new T.Vector3());
      const aim = target.position.clone().sub(position).setY(0).normalize();
      assert.ok(aim.dot(gun.getWorldDirection(new T.Vector3())) > 0.999);
    }
  }
  const first = model.children[1];
  const tip = first.localToWorld(new T.Vector3(0, 0.18 + 1.62 * 1.15, 7.4 * 1.15));
  tip.y += 3;
  assert.ok(light.position.distanceTo(tip) < 0.001);
  draw([], 0.05, model, rival);
  assert.ok(Math.abs(first.position.x) > 0.18);
  draw([], 0.4, model, rival);
  assert.equal(Math.abs(first.position.x), 0);
});
