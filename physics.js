import { clamp, WORLD_X, WORLD_Z, islands, islandR, landSD } from './geography.js';

const lerp = (a, b, t) => a + (b - a) * t;
const damp = (a, b, l, dt) => lerp(a, b, 1 - Math.exp(-l * dt));
const wrapAngle = (a) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };

const DRAG = 0.0094, LIN = 0.05;
const taiwan = {islands, landSD};
const HULL_CIRCLES = [[-28, 4.2], [-14, 5.4], [0, 5.6], [14, 5.2], [27, 3.6]];

// Shared manual and automatic helm. Rendering, sound and camera shake live in main.
export function advanceBoat(B, input, shipSpec, dt, onCollision, onEdge, world = taiwan) {
  const { islands, landSD } = world;
  const { thr, steer, boost } = input;
  const acceleration = 4 * (0.45 + shipSpec.speed / 140);
  const turnRate = 0.2 * (0.64 + shipSpec.agility / 180);
  // engine telegraph is slow on a big ship
  B.throttle = damp(B.throttle, thr, 1.3, dt);
  B.steer = damp(B.steer, steer, 1.6, dt);

  const sy = Math.sin(B.yaw), cy = Math.cos(B.yaw);
  const fx = sy, fz = cy, rx = -cy, rz = sy;
  let vF = B.vx * fx + B.vz * fz;
  let vR = B.vx * rx + B.vz * rz;

  B.boosting = boost && B.nitro > 0.02 && B.throttle > 0.2;
  if (B.boosting) B.nitro = Math.max(0, B.nitro - dt * 0.12 * (shipSpec.type === 'DD' ? 0.75 : 1));
  else B.nitro = Math.min(1, B.nitro + dt * 0.035 * (shipSpec.type === 'CL' ? 1.5 : 1));

  const thrust = B.throttle > 0 ? B.throttle * acceleration * (B.boosting ? 1.65 : 1) : B.throttle * acceleration * 0.5;
  vF += thrust * dt;
  vF -= (DRAG * vF * Math.abs(vF) + LIN * vF) * dt;
  vR *= Math.exp(-1.4 * dt);
  B.vx = fx * vF + rx * vR; B.vz = fz * vF + rz * vR;
  const turnScale = clamp(vF / 7, -0.6, 1) * (1 - 0.25 * clamp(vF / 22, 0, 1));
  B.yawRate = damp(B.yawRate, -B.steer * turnRate * turnScale, 1.1, dt);
  B.yaw = wrapAngle(B.yaw + B.yawRate * dt);
  B.x += B.vx * dt; B.z += B.vz * dt;
  // edge of the operational area: a current pushes you back in
  {
    const ex = Math.max(0, Math.abs(B.x) - WORLD_X * 1.02), ez = Math.max(0, Math.abs(B.z) - WORLD_Z * 1.02);
    if (ex > 0 || ez > 0) {
      B.vx -= Math.sign(B.x) * ex * 0.06 * dt * 60 * dt; B.vz -= Math.sign(B.z) * ez * 0.06 * dt * 60 * dt;
      B.x -= Math.sign(B.x) * Math.min(ex, 6 * dt); B.z -= Math.sign(B.z) * Math.min(ez, 6 * dt);
      onEdge?.();
    }
  }
  B.speed = Math.hypot(B.vx, B.vz); B.vF = vF;

  // collisions: hull approximated by circles along the keel
  for (const [oz, rad] of HULL_CIRCLES) {
    const px = B.x + fx * oz, pz = B.z + fz * oz;
    const solve = (cx, cz, R) => {
      const dx = px - cx, dz = pz - cz, d = Math.hypot(dx, dz);
      if (d >= R || d < 0.001) return;
      const nx = dx / d, nz = dz / d, pen = R - d;
      B.x += nx * pen; B.z += nz * pen;
      const vn = B.vx * nx + B.vz * nz;
      if (vn < 0) {
        B.vx -= nx * vn * 1.2; B.vz -= nz * vn * 1.2;
        B.vx *= 0.8; B.vz *= 0.8;
        B.yawRate += (oz > 0 ? 1 : -1) * (nx * rx + nz * rz) * vn * 0.004;
        if (vn < -1.5) onCollision?.(px, pz, nx, nz, vn);
      }
    };
    for (const is of islands) {
      const dx = px - is.x, dz = pz - is.z;
      if (Math.abs(dx) > is.r * 1.4 + 10 || Math.abs(dz) > is.r * 1.4 + 10) continue;
      solve(is.x, is.z, islandR(is, Math.atan2(dz, dx)) * 0.98 + rad);
    }
    {
      const sd = landSD(px, pz);
      if (sd > -rad) {
        // treat the coast locally as a huge circle whose edge passes through the contact point
        const e = 2, gx = landSD(px + e, pz) - landSD(px - e, pz), gz = landSD(px, pz + e) - landSD(px, pz - e), gl = Math.hypot(gx, gz) || 1;
        const nx = -gx / gl, nz = -gz / gl, pen = sd + rad, Rv = 400;
        solve(px - nx * (Rv - pen), pz - nz * (Rv - pen), Rv);
      }
    }
  }
  return { fx, fz, rx, rz, vF };
}
