// The duel clock owns contact and recovery. Both views sample the same deck roll,
// climbing formation, low pass and turn back onto the moving flight deck.
export const strikeTime = 2.85;
export const returnTime = 3.45;
const rollTime = 0.5;
const split = 0.115;
const turnTime = 0.88;
const landing = 0.46;
const clamp = (x) => Math.max(0, Math.min(x, 1));
const smooth = (x) => {
  const t = clamp(x);
  return t * t * (3 - 2 * t);
};
const offset = (p, yaw, forward, side = 0) => ({
  x: p.x + forward * Math.sin(yaw) + side * Math.cos(yaw),
  z: p.z + forward * Math.cos(yaw) - side * Math.sin(yaw),
});
function curve(a, b, c, d, t) {
  const s = 1 - t;
  const mix = (p, q, r, u) => s * s * s * p + 3 * s * t * (s * q + t * r) + t * t * t * u;
  return { x: mix(a.x, b.x, c.x, d.x), z: mix(a.z, b.z, c.z, d.z) };
}

// Keep the deck occupied while waiting for the first launch or after recovery.
export function visibleWings(match, boat) {
  const { sorties, playerSpec, opponentSpec } = match;
  if (match.result || (playerSpec.type !== 'CV' && opponentSpec.type !== 'CV')) return sorties;
  const wings = sorties.slice();
  function standby(side, home) {
    if (!sorties.some((s) => s.side === side))
      wings.push({ side, home, age: 0, duration: strikeTime, runway: [home, home, home] });
  }
  if (playerSpec.type === 'CV') standby('player', boat);
  if (opponentSpec.type === 'CV') standby('rival', match.rival);
  return wings;
}

// Bow outward in mid-flight and align with the runway at each end.
function arc(a, b, c, d, t, yaw, bend) {
  return offset(curve(a, b, c, d, t), yaw, 0, bend * (4 * t * (1 - t)) ** 2);
}

export function updateLaunch(s) {
  // Only a rolling aircraft follows the bow as the carrier turns.
  for (let i = 0; i < 3; i++) {
    if (s.runway[i] && s.age > rollTime + split * i) continue;
    const { x, y, z, yaw } = s.home;
    s.runway[i] = { x, y, z, yaw };
  }
}

function point(s, index, age, deckY) {
  const home = s.home,
    start = s.runway[index];
  const wing = [0, -1, 1][index],
    slot = -2 - 9 * index;
  const deck = deckY + 1.25;
  const takeoff = rollTime + split * index;
  const t = age - s.duration;
  const stop = returnTime - (2 - index) * split;
  const touch = stop - landing;
  if (age <= takeoff || t >= touch) {
    const rolling = age <= takeoff;
    const p = rolling ? start : home;
    const u = rolling ? clamp((age - index * split) / rollTime) : clamp((t - touch) / landing);
    const along = rolling ? slot + (26 - slot) * u * u : slot - (slot + 25) * (1 - u) ** 2;
    return { ...offset(p, p.yaw, along), y: deck + (p.y || 0), yaw: p.yaw, scale: 1, roll: 0 };
  }
  const yaw = Math.atan2(s.to.x - start.x, s.to.z - start.z);
  const side = s.side === 'player' ? 1 : -1;
  const pass = offset(s.to, yaw, wing ? -9 : 0, wing * 20);
  const low = 19 + Math.abs(wing) * 4;
  if (t <= 0) {
    const u = (age - takeoff) / (s.duration - takeoff);
    const bow = offset(start, start.yaw, 26);
    const high = deck + (start.y || 0);
    const bend = 18 * side * (1 - Math.cos(yaw - start.yaw));
    return {
      ...arc(bow, offset(bow, start.yaw, 42), offset(pass, yaw, -49), pass, u, yaw, bend),
      y: high + (low - high) * smooth(u) + 26 * Math.sin(Math.PI * u),
      scale: 1 + smooth(u * 3),
      roll: Math.sin(u * Math.PI) * (0.36 * side * Math.sin(2 * Math.PI * u) - wing * 0.22),
    };
  }
  const exit = offset(pass, yaw, -8, 52 * side);
  if (t < turnTime) {
    const u = t / turnTime;
    return {
      ...curve(pass, offset(pass, yaw, 45), offset(exit, yaw, 48), exit, u),
      y: low + 21 * smooth(u),
      scale: 2,
      roll: -side * 0.93 * Math.sin(Math.PI * u),
    };
  }
  const u = (t - turnTime) / (touch - turnTime);
  const stern = offset(home, home.yaw, -25);
  return {
    ...arc(
      exit,
      offset(exit, yaw, -60),
      offset(stern, home.yaw, -70),
      stern,
      u,
      home.yaw,
      side * 33 + wing * 12,
    ),
    y: low + 21 + (deck + (home.y || 0) - low - 21) * smooth(u),
    scale: 2 - smooth((u - 0.57) / 0.43),
    roll: side * 0.67 * Math.sin(2 * Math.PI * u),
  };
}

export function aircraftPose(s, index, deckY = 8, age = s.age) {
  const p = point(s, index, age, deckY);
  if (p.yaw != null) return { ...p, pitch: 0 };
  const before = point(s, index, age - 0.015, deckY),
    after = point(s, index, age + 0.015, deckY);
  const dx = after.x - before.x,
    dz = after.z - before.z;
  p.yaw = Math.atan2(dx, dz);
  p.pitch = Math.atan2(after.y - before.y, Math.max(1.7, Math.hypot(dx, dz)));
  return p;
}

// A brief line of light connects each aircraft to the contact point.
export function strikeFlash(s, index) {
  return clamp((s.age - s.duration + 0.36 - index * 0.05) / 0.21);
}
