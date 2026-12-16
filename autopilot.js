// World coordinates match the helm: +z points south, positive yaw turns left.
const distance = (a, b) => Math.hypot(b.x - a.x, b.z - a.z);
const wrap = angle => Math.atan2(Math.sin(angle), Math.cos(angle));
const limit = value => Math.max(-1, Math.min(1, value));

// Choose an offshore approach to each short voyage, facing the first buoy
// and roughly aligned with the following leg. Yaw is measured from +z.
const approaches = { qingshui: -50, lyudao: -20, xiaoliuqiu: -155, gaomei: 135 };
export function voyageStart(goal, coastSD) {
  const sea = goal.sea ?? goal;
  const preferred = approaches[goal.id] ?? 0;
  for (let i = 0; i < 24; i++) {
    const offset = Math.ceil(i / 2) * (i % 2 ? 15 : -15);
    const yaw = wrap((preferred + offset) * Math.PI / 180);
    const dx = Math.sin(yaw), dz = Math.cos(yaw);
    let d = 20;
    while (d <= 200 && coastSD(sea.x - dx * d, sea.z - dz * d) < -45) d += 20;
    if (d > 200) return { x: sea.x - dx * 200, z: sea.z - dz * 200, yaw };
  }
  throw new Error('No open water for voyage start');
}

// Keep the route in open water, with extra room for the hull to swing through turns.
// Only evaluate coastline clearance at the grid points actually explored by A*.
function makePlanner(coastSD, worldX, worldZ) {
  // Keep the cell margin under 60. Outside the detailed coast grid the game
  // approximates open water by distance to its padded bounding box, starting at 60.
  const step = 40;
  const nx = Math.floor(worldX / step), nz = Math.floor(worldZ / step);
  const cells = new Map();
  function cell(i, j) {
    if (Math.abs(i) > nx || Math.abs(j) > nz) return null;
    const id = i + (2 * nx + 1) * j;
    if (!cells.has(id)) {
      const x = i * step, z = j * step;
      cells.set(id, coastSD(x, z) < -59 ? { i, j, x, z } : null);
    }
    return cells.get(id);
  }

  function nearest(p) {
    const i = Math.round(p.x / step), j = Math.round(p.z / step);
    let best = null;
    for (let r = 0; !best && r <= nx + nz; r++) {
      for (let x = -r; x <= r; x++) for (let z = -r; z <= r; z++) {
        if (Math.max(Math.abs(x), Math.abs(z)) !== r) continue;
        const n = cell(i + x, j + z);
        if (n && (!best || distance(p, n) < distance(p, best))) best = n;
      }
    }
    return best;
  }

  function clear(a, b) {
    const length = distance(a, b);
    const from = -coastSD(a.x, a.z), to = -coastSD(b.x, b.z);
    for (let d = 8; d < length; d += 14) {
      // The buoys themselves sit closer to shore than the cruising lanes.
      const margin = Math.min(54, from + d * 0.22, to + (length - d) * 0.22);
      if (-coastSD(a.x + (b.x - a.x) * d / length, a.z + (b.z - a.z) * d / length) < margin) return false;
    }
    return true;
  }

  return function plan(start, goal) {
    if (clear(start, goal)) return [goal];
    const source = nearest(start), end = nearest(goal);
    if (!source || !end) return [];
    const open = new Set([source]);
    const cost = new Map([[source, 0]]), rank = new Map([[source, 0]]), prev = new Map();
    while (open.size) {
      let cur;
      for (const n of open) if (!cur || rank.get(n) < rank.get(cur)) cur = n;
      open.delete(cur);
      if (cur === end) {
        // Remove intermediate points only if the shortcut keeps the same clearance.
        const path = [goal];
        for (let n = end; n; n = prev.get(n)) path.push(n);
        const route = [];
        let from = start;
        for (let i = path.length - 1; i >= 0; i--) {
          if (i && clear(from, path[i - 1])) continue;
          from = path[i];
          route.push({ x: from.x, z: from.z });
        }
        return route;
      }
      for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
        const n = cell(cur.i + di, cur.j + dj);
        if (!n) continue;
        const g = cost.get(cur) + distance(cur, n);
        if (g >= (cost.get(n) ?? Infinity)) continue;
        cost.set(n, g);
        rank.set(n, g + distance(n, end));
        prev.set(n, cur);
        open.add(n);
      }
    }
    return [];
  };
}

// The tour owns arrival and advancement. Pass the active buoy's sea coordinates
// every frame; call reset on manual takeover or teleporting back to port.
export function createAutopilot({ coastSD, worldX, worldZ }) {
  const plan = makePlanner(coastSD, worldX, worldZ);
  const route = [];
  let destination, origin, turning, reverse, boost;
  let closest, stalled, stuck, recovery;
  function reset() {
    route.length = 0;
    destination = null;
    closest = Infinity;
    turning = stalled = stuck = recovery = 0;
    boost = reverse = false;
  }

  function steer(boat, goal, dt) {
    if (!destination || destination.x !== goal.x || destination.z !== goal.z || (stalled > 22 && !reverse)) {
      reset();
      origin = { x: boat.x, z: boat.z };
      destination = { x: goal.x, z: goal.z };
      route.push(...plan(boat, destination));
    }
    if (!route.length) return { steer: 0, thr: 0, boost: false };
    const speed = boat.vF;
    while (route.length > 1 && distance(boat, route[0]) < 55) {
      origin = route.shift();
      closest = Infinity;
    }
    const next = route[0];
    const d = distance(boat, next);
    // Replan if a reversing turn put an island between us and the next waypoint.
    if (d < closest) { closest = d; stalled = 0; }
    else stalled += dt;
    // Track the lane after a wide turn instead of cutting across a headland.
    const dx = next.x - origin.x, dz = next.z - origin.z, length = Math.max(1, distance(origin, next));
    const along = ((boat.x - origin.x) * dx + (boat.z - origin.z) * dz) / length;
    const t = Math.min(1, Math.max(0, along + 48) / length);
    const bearing = Math.atan2(origin.x + t * dx - boat.x, origin.z + t * dz - boat.z);
    let error = wrap(bearing - boat.yaw);
    if (Math.abs(error) > 2.5 && turning) error = turning * Math.abs(error);
    turning = Math.sign(error);

    // Leave space for the bow to pivot. Back out first if facing the beach.
    const sin = Math.sin(boat.yaw), cos = Math.cos(boat.yaw);
    const clearance = offset => -coastSD(boat.x + sin * offset, boat.z + cos * offset);
    const bow = clearance(32), stern = clearance(-32);
    stuck = Math.abs(speed) < 0.8 ? stuck + dt : 0;
    if (recovery > 0) recovery -= dt;
    else if (stuck > 3) {
      reverse = !reverse;
      recovery = 3;
      stuck = 0;
    } else if (reverse) {
      if (bow > 52 || stern < 12 || (bow > 20 && Math.abs(error) < 0.4)) reverse = false;
    } else if ((bow < 18 || (bow < 33 && Math.abs(error) > 0.55)) && stern > Math.max(16, bow)) reverse = true;
    // Cap speed by turn size, remaining braking distance and bow clearance.
    const approach = route.length > 1 && distance(next, goal) > 80 ? 11 : 7;
    const desired = reverse ? -5 : Math.min(
      Math.max(6, 22 - Math.abs(error) * 19),
      Math.max(approach, (d - 34) * 0.16),
      Math.max(6, bow * 0.3),
    );
    // Counter the quadratic drag in updateShip and anticipate the rudder's lag.
    const thr = limit((desired - speed) * 0.52 + desired * Math.abs(desired) * 0.0026);
    const steer = limit((error - boat.yawRate * 1.3) * (reverse && speed <= 3 ? 3.5 : -3.5));
    // Avoid pulsing the boost button every time the tank trickle-charges.
    boost = desired > 19 && boat.nitro > (boost ? 0.06 : 0.65);
    return { steer, thr, boost };
  }
  return { route, steer, reset };
}
