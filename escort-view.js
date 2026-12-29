import { buildVessel } from './fleet-models.js';
import { createDuelLayer } from './duel-fx.js';

const water = [0.88, 0.96, 1];
const guard = [0.26, 0.93, 1];
const froth = [0.63, 0.87, 0.96];
const soot = [0.27, 0.28, 0.32];
const clip = (n) => Math.min(1, Math.max(0, n));
const smooth = (n) => clip(n) ** 2 * (3 - 2 * clip(n));

// Keep the three hulls independent of the selected target. The simulation
// owns heading and position. Only the rendered group bobs, heels or sinks.
export function createEscortView(THREE, scene, match, waterHeight = () => 0) {
  const models = {};
  const ships = [];
  const reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  const particles = Array.from({ length: 480 }, () => ({ life: 0 }));
  const layer = createDuelLayer(THREE, scene, 640);
  const point = new THREE.Vector3();
  let cursor = 0,
    time = 0,
    cleared = false;

  function spawn(id, actor, heel) {
    const { spec } = actor;
    const model = buildVessel(spec.id, spec.type, spec.index, true);
    model.userData.escortId = id;
    models[id] = model;
    scene.add(model);
    ships.push({ actor, model, heel, age: 0, sink: 0, roll: 0, pitch: 0, exhaust: 0, wake: 0 });
  }
  spawn('ally', match.ally, 1);
  spawn('enemy0', match.enemies[0], -1);
  spawn('enemy1', match.enemies[1], 1);

  // Detached world-space patches follow the ship's actual path through a
  // turn. Reuse a bounded pool even when all three captains are boosting.
  function emit(x, y, z, vx, vz, radius, alpha, life, angle, smoke = false) {
    const p = particles[cursor];
    cursor = (cursor + 1) % particles.length;
    Object.assign(p, { x, y, z, vx, vz, radius, alpha, life, angle, smoke, age: 0, sample: 0 });
  }
  function trails(ship, dt, fx, fz, speed) {
    const {
      model,
      actor: { boat },
    } = ship;
    const { x, z, yaw } = boat;
    const beam = model.userData.halfBeam;
    const power = clip(speed / 17);
    ship.exhaust -= dt;
    if (ship.exhaust <= 0) {
      ship.exhaust = boat.boosting ? 0.12 : 0.21;
      point.copy(model.userData.funnelTop).applyQuaternion(model.quaternion).add(model.position);
      emit(
        point.x,
        point.y + 0.4,
        point.z,
        4 + (boat.vx || 0) * 0.42,
        1.2 + (boat.vz || 0) * 0.42,
        boat.boosting ? 2.9 : 1.85,
        0.16 + 0.16 * power,
        2.7,
        time * 3.3,
        true,
      );
    }
    if (speed < 1) return;
    // A low, narrow crest connects the detached wake to both bows.
    for (const side of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        const along = 29 - i * 3.7,
          lateral = side * (beam * (0.23 + i * 0.23) + power * i * 0.6);
        const u = x + fx * along + fz * lateral,
          v = z + fz * along - fx * lateral;
        const r = 1 + power * (1 + 0.36 * Math.sin(time * 6 + i));
        const y = waterHeight(u, v) + 0.43;
        layer.put(u, y, v, water, power * 0.83, r, 4, yaw - side * 0.31, 6);
        layer.put(u, y + 0.45, v, water, power * 0.47, r * 1.23, r * 0.88, time + side * i, 1);
      }
    }
    ship.wake -= dt;
    if (ship.wake > 0) return;
    ship.wake = Math.max(0.12, Math.min(0.3, 2.4 / speed));
    const foam = 0.28 + 0.67 * power;
    emit(x - fx * 29, 0, z - fz * 29, -fx * 2, -fz * 2, beam * 0.91, foam, 5, yaw);
    for (const side of [-1, 1]) {
      const offset = side * beam * 0.92;
      const drift = side * (1.3 + speed * 0.17);
      emit(
        x + fx * 18 + fz * offset,
        0,
        z + fz * 18 - fx * offset,
        fz * drift,
        -fx * drift,
        2.1,
        foam * 0.83,
        4.5,
        yaw - side * 0.28,
      );
    }
  }
  function floatHull(ship, dt) {
    const {
      model,
      actor: { boat, spec, hp },
    } = ship;
    if (!model.visible) return;
    const { x, z, yaw } = boat;
    const fx = Math.sin(yaw),
      fz = Math.cos(yaw);
    const speed = boat.speed ?? Math.hypot(boat.vx || 0, boat.vz || 0);
    const beam = model.userData.halfBeam;
    const bow = waterHeight(x + fx * 26, z + fz * 26);
    const stern = waterHeight(x - fx * 26, z - fz * 26);
    const right = waterHeight(x + fz * beam, z - fx * beam);
    const left = waterHeight(x - fz * beam, z + fx * beam);
    const level = waterHeight(x, z);
    const height = (bow + stern + left + right + 2 * level) / 6 - 0.4;
    const motion = reduced ? 0.32 : 1;
    const pitch = motion * (Math.atan2(bow - stern, 52) + 0.008 * clip(speed / 20));
    const roll =
      motion *
      (Math.atan2(right - left, 2 * beam) * (spec.type === 'BB' ? 0.44 : 0.73) -
        (boat.steer || 0) * 0.037 * clip(speed / 16));
    const ease = ship.age === 0 ? 1 : 1 - Math.exp(-2.25 * dt);
    ship.height = ship.age === 0 ? height : ship.height + (height - ship.height) * ease;
    ship.pitch += (pitch - ship.pitch) * ease;
    ship.roll += (roll - ship.roll) * ease;
    ship.age += dt;
    if (hp <= 0) ship.sink += dt;
    const fall = smooth((ship.sink - 0.23) / 4.65);
    const list = smooth((ship.sink - 0.12) / 3.05);
    model.position.set(x, ship.height - fall * 27, z);
    model.rotation.set(
      -ship.pitch + motion * 0.21 * list,
      yaw,
      ship.roll + motion * ship.heel * 1.15 * list,
      'YXZ',
    );
    if (hp > 0) {
      if (ship.actor === match.ally && match.order === 'guard') {
        // A low tactical ellipse follows the ally's current orientation.
        const pulse = reduced ? 0 : 0.1 * Math.sin(3 * time);
        layer.put(x, level + 0.56, z, guard, 0.66 + pulse, beam + 8, 39, yaw, 3);
      }
      trails(ship, dt, fx, fz, speed);
      return;
    }
    if (fall >= 1) {
      model.visible = false;
      return;
    }
    // A sinking hull leaves disturbed water in place of engine wash.
    for (let i = 0; i < 3; i++) {
      const t = clip((ship.sink - 0.2 - i * 0.55) / 3.65);
      if (!t || t >= 1) continue;
      const r = 6 + 31 * Math.sqrt(t);
      layer.put(x, level + 0.52, z, froth, 0.74 * (1 - t), r, r + 15, yaw, 3);
    }
    for (let i = -3; i <= 3; i++) {
      const a = i * 7,
        z1 = z + fz * a,
        x1 = x + fx * a;
      layer.put(
        x1,
        waterHeight(x1, z1) + 0.46,
        z1,
        water,
        0.94 * Math.sin(Math.PI * fall),
        beam + 5,
        8,
        yaw + time * 0.27 + i,
        6,
      );
    }
  }
  function update(dt, camera, B) {
    if (cleared) return;
    time += dt;
    for (const ship of ships) floatHull(ship, dt);
    const eye = camera?.position || B;
    for (const p of particles) {
      if (!p.life) continue;
      p.age += dt;
      const f = p.age / p.life;
      if (f >= 1) {
        p.life = 0;
        continue;
      }
      const x = p.x + p.vx * p.age,
        z = p.z + p.vz * p.age;
      const alpha = p.alpha * (1 - f);
      if (p.smoke) {
        const r = p.radius + f * 4.5;
        layer.put(x, p.y + p.age * 4.3, z, soot, alpha, r, r, p.angle + f, 1);
      } else {
        // Far wakes sample the sea less often than a nearby bow crest.
        p.sample -= dt;
        if (p.sample <= 0) {
          p.y = waterHeight(x, z) + 0.31;
          p.sample = eye && Math.hypot(x - eye.x, z - eye.z) > 240 ? 0.14 : 0.063;
        }
        const r = p.radius + f * 4.9;
        layer.put(x, p.y, z, water, alpha, r, r + 1.3, p.angle + f * 0.33, 6);
      }
    }
    layer.flush();
  }
  function clear() {
    if (cleared) return;
    cleared = true;
    for (const { model } of ships) {
      model.removeFromParent();
      model.traverse((m) => {
        m.geometry?.dispose();
        m.material?.dispose();
      });
    }
    layer.dispose();
  }
  update(0);
  return { models, update, clear };
}
