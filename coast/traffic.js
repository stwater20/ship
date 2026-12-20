import { areas, project, inside } from './geo.js';
import { waterAt } from './water.js';

// One browser request covers all three harbours. No account or credentials.
const endpoint = 'https://tdx.transportdata.tw/api/basic/v3/Ship/LivePosition?%24format=JSON';
export const period = 120000;
const day = 86400000;
export const fresh = 5 * 60000;
export function passengerReadings(data, now) {
  if (!Array.isArray(data?.LivePositions)) throw Error('no data');
  const boats = new Map();
  for (const row of data.LivePositions) {
    const type = Number(row?.VesselType);
    if (!(type >= 60 && type < 70)) continue;
    const id = String(row.MMSI || row.VesselID || '');
    const name = String(row.VesselName?.Zh_tw || row.VesselName?.ZhTw || row.VesselName?.En || '')
      .trim()
      .slice(0, 50);
    const { PositionLat: lat, PositionLon: lon } = row.VesselPosition || {};
    const stamp = Date.parse(row.GPSTime);
    if (
      !name ||
      !/^\d{9}$/.test(id) ||
      ![lat, lon, stamp].every(Number.isFinite) ||
      lat < 21 ||
      lat > 26 ||
      lon < 119 ||
      lon > 123 ||
      stamp > now + 60000 ||
      now - stamp > 1800000 ||
      !Object.values(areas).some((area) => inside(area, project(area, lon, lat)))
    )
      continue;
    const speed = Number.isFinite(row.SOG) && row.SOG >= 0 && row.SOG < 70 ? row.SOG : null;
    const course = Number.isFinite(row.COG) && row.COG >= 0 && row.COG < 360 ? row.COG : null;
    const moving = speed > 1 && ![1, 5, 6].includes(Number(row.NAVSTAT));
    if (!boats.has(id) || boats.get(id).stamp < stamp)
      boats.set(id, { id, name, lon, lat, stamp, speed, course, moving });
  }
  return [...boats.values()];
}
export function byArea(boats, area, now) {
  return boats
    .filter((b) => now - b.stamp <= 1800000 && inside(area, project(area, b.lon, b.lat)))
    .map((b) => ({ ...b, point: project(area, b.lon, b.lat) }))
    .sort(
      (a, b) =>
        Number(b.moving && now - b.stamp < fresh) - Number(a.moving && now - a.stamp < fresh) ||
        b.stamp - a.stamp,
    );
}
// Show a short dotted extension only for a recent report in clear water.
// Never carry a marker through the coast or continue indefinitely on lost signal.
export function predicted(boat, now, tiles, allowMotion = true) {
  const [x, y] = boat.point;
  const age = (now - boat.stamp) / 1000;
  if (
    !allowMotion ||
    !boat.moving ||
    boat.course == null ||
    age <= 0 ||
    age > fresh / 1000 ||
    !waterAt(tiles, x, y)
  )
    return boat.point;
  const distance = (Math.min(age, 120) * boat.speed * 1852) / 3600;
  const dx = Math.sin((boat.course * Math.PI) / 180),
    dy = -Math.cos((boat.course * Math.PI) / 180);
  for (let metres = 0; metres < distance; metres += 15) {
    if (!waterAt(tiles, x + metres * dx, y + metres * dy)) return boat.point;
  }
  const end = [x + distance * dx, y + distance * dy];
  return waterAt(tiles, ...end) ? end : boat.point;
}

const memory = new Map();
function read(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem('harbor.' + key)) ?? memory.get(key) ?? fallback;
  } catch {
    return memory.get(key) ?? fallback;
  }
}
function save(key, value) {
  memory.set(key, value);
  try {
    localStorage.setItem('harbor.' + key, JSON.stringify(value));
  } catch {
    /* private mode */
  }
}
export function budget(attempts, now, manual = false) {
  const recent = attempts.filter((t) => Number.isFinite(t) && now - t < day);
  if (recent.length >= (manual ? 20 : 14)) return 'limit';
  if (now - recent.at(-1) < (manual ? 60000 : period)) return 'cached';
  return 'fetch';
}
export function cached() {
  const snapshot = read('passenger', null);
  return Array.isArray(snapshot?.boats) && Date.now() - snapshot.at < 1800000
    ? snapshot
    : { at: 0, boats: [] };
}
export async function getPassengers(manual = false) {
  const now = Date.now(),
    last = cached();
  const times = read('attempts', []).filter((t) => now - t < day);
  const status = budget(times, now, manual);
  if (status !== 'fetch') return { ...last, status };
  save('attempts', [...times, now]);
  try {
    const res = await fetch(endpoint, {
      credentials: 'omit',
      cache: 'no-store',
      signal: AbortSignal.timeout(11000),
    });
    if (!res.ok) return { ...last, status: res.status === 429 ? 'limit' : 'unavailable' };
    const boats = passengerReadings(await res.json(), now);
    const snapshot = { at: now, boats };
    save('passenger', snapshot);
    return { ...snapshot, status: 'ok' };
  } catch {
    return { ...last, status: 'unavailable' };
  }
}

export async function portRecord(code) {
  const urls = [
    'https://raw.githubusercontent.com/stwater20/ship/codex/coast-data/ports.json',
    new URL('data/ports.json', import.meta.url),
  ];
  const snapshots = await Promise.allSettled(
    urls.map(async (url) => {
      const response = await fetch(url, { signal: AbortSignal.timeout(7000), credentials: 'omit' });
      if (!response.ok) throw Error('unavailable');
      const data = await response.json();
      const port = data.ports.find((p) => p.code === code);
      if (!Array.isArray(port?.events) || !Number.isFinite(Date.parse(port.updatedAt)))
        throw Error('invalid');
      return { ...port, attribution: data.attribution };
    }),
  );
  return snapshots
    .filter((r) => r.status === 'fulfilled')
    .map((r) => r.value)
    .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))[0];
}
