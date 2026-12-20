import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { areas, inside, project } from '../coast/geo.js';
import {
  budget,
  byArea,
  cached,
  getPassengers,
  passengerReadings,
  portRecord,
  predicted,
} from '../coast/traffic.js';
import { journey, tours } from '../coast/voyages.js';
import { waterAt } from '../coast/water.js';

const now = Date.parse('2026-12-20T10:00:00+08:00');
const minute = 60_000;
const day = 1440 * minute;
const position = ({ lat, lon }) => ({ PositionLat: lat, PositionLon: lon });
const stamp = (age) => new Date(now - age).toISOString();
function reading(changes = {}) {
  return {
    MMSI: '000000001',
    VesselType: 60,
    VesselName: { Zh_tw: ' 海星 ', En: 'Star' },
    VesselPosition: position(areas.keelung),
    GPSTime: stamp(minute),
    SOG: 12,
    COG: 90,
    NAVSTAT: 0,
    ...changes,
  };
}
const parse = (...LivePositions) => passengerReadings({ LivePositions }, now);

test('Only named passenger vessels in the three views with valid, recent GPS reports survive', () => {
  assert.throws(() => passengerReadings({}, now));
  assert.deepEqual(parse(), []);
  for (const invalid of [
    { VesselType: 59 },
    { VesselType: '70' },
    { VesselType: undefined },
    { MMSI: '12345678' },
    { MMSI: 'A00000001' },
    { VesselName: { En: '  ' } },
    { VesselPosition: null },
    { VesselPosition: position({ lat: NaN, lon: 121.744 }) },
    { VesselPosition: position({ lat: 24, lon: 121 }) },
    { GPSTime: 'unknown' },
    { GPSTime: stamp(30 * minute + 1) },
    { GPSTime: stamp(-minute - 1) },
  ])
    assert.deepEqual(parse(null, reading(invalid)), [], JSON.stringify(invalid));
  const results = parse(
    reading(),
    reading({
      VesselType: '69',
      MMSI: null,
      VesselID: '000000002',
      VesselName: { ZhTw: '暖陽' },
      VesselPosition: position(areas.kaohsiung),
    }),
    reading({
      VesselType: 63,
      MMSI: 123456789,
      VesselName: { En: 'Coral' },
      VesselPosition: position(areas.liuqiu),
      GPSTime: stamp(30 * minute),
    }),
  );
  for (const [key, id, name] of [
    ['keelung', '000000001', '海星'],
    ['kaohsiung', '000000002', '暖陽'],
    ['liuqiu', '123456789', 'Coral'],
  ]) {
    const boats = byArea(results, areas[key], now);
    assert.equal(boats.length, 1);
    assert.equal(boats[0].id, id);
    assert.equal(boats[0].name, name);
    assert.deepEqual(boats[0].point, [0, 0]);
  }
  assert.deepEqual(byArea(results, areas.liuqiu, now + 1), []);
});

test('GPS timestamp wins over input order, fresh moving boats sort ahead of moored ones', () => {
  const reports = parse(
    reading({ GPSTime: stamp(7 * minute), SOG: 0 }),
    reading({ GPSTime: stamp(2 * minute) }),
    reading({ GPSTime: stamp(3 * minute), SOG: 1 }),
    reading({ MMSI: '000000002', GPSTime: stamp(0), NAVSTAT: '5' }),
    reading({ MMSI: '000000003', GPSTime: stamp(6 * minute) }),
    reading({ MMSI: '000000004', GPSTime: stamp(minute) }),
  );
  const boats = byArea(reports, areas.keelung, now);
  assert.deepEqual(
    boats.map((b) => b.id),
    ['000000004', '000000001', '000000002', '000000003'],
  );
  assert.equal(boats[1].stamp, now - 2 * minute);
  assert.equal(boats[1].speed, 12);
  for (const mode of [{ SOG: 1 }, { NAVSTAT: 1 }, { NAVSTAT: 5 }, { NAVSTAT: 6 }])
    assert.equal(parse(reading(mode))[0].moving, false);
  const [invalid] = parse(reading({ SOG: 102.3, COG: 360 }));
  assert.equal(invalid.speed, null);
  assert.equal(invalid.course, null);
  assert.equal(invalid.moving, false);
});

const box = (l, t, r, b) => [l, t, r, t, r, b, l, b];
const sea = (...islands) => [
  {
    b: [-1000, -1000, 1000, 1000],
    shapes: { water: [[box(-1000, -1000, 1000, 1000), ...islands]] },
  },
];

test('Prediction uses knots and projected north, caps displacement at two minutes, then expires', () => {
  const [boat] = byArea(parse(reading()), areas.keelung, now);
  const water = sea();
  const metres = (12 * 1852) / 60;
  const [east, y] = predicted(boat, now, water);
  assert.ok(Math.abs(east - metres) < 1e-6 && Math.abs(y) < 1e-6);
  const [x, north] = predicted({ ...boat, course: 0 }, now + 3 * minute, water);
  assert.ok(Math.abs(x) < 1e-6 && Math.abs(north + 2 * metres) < 1e-6);
  assert.ok(project(areas.keelung, boat.lon, boat.lat + 0.001)[1] < 0);
  for (const change of [
    { course: null },
    { moving: false },
    { stamp: now },
    { stamp: now + 1 },
    { stamp: now - 5 * minute - 1 },
  ])
    assert.deepEqual(predicted({ ...boat, ...change }, now, water), [0, 0]);
  assert.deepEqual(predicted(boat, now, water, false), [0, 0]);
  assert.deepEqual(boat.point, [0, 0]);
});

test('No prediction across an island, from land, onto land or outside the known map', () => {
  const [boat] = byArea(parse(reading()), areas.keelung, now);
  const island = sea(box(100, -50, 150, 50));
  assert.equal(waterAt(island, 0, 0), true);
  assert.equal(waterAt(island, 120, 0), false);
  assert.equal(waterAt(island, 370, 0), true);
  for (const tiles of [island, sea(box(-10, -10, 10, 10)), sea(box(368, -15, 380, 15)), []])
    assert.deepEqual(predicted(boat, now, tiles), boat.point);
  const nearEdge = { ...boat, point: [900, 0] };
  assert.deepEqual(predicted(nearEdge, now, sea()), nearEdge.point);
});

test('Rolling daily allowance reserves six manual refreshes and enforces independent minimum intervals', () => {
  const attempts = Array.from({ length: 20 }, (_, i) => now - (20 - i) * 2 * minute);
  assert.equal(budget([], now), 'fetch');
  assert.equal(budget([now - minute + 1], now, true), 'cached');
  assert.equal(budget([now - minute], now, true), 'fetch');
  assert.equal(budget([now - 2 * minute + 1], now), 'cached');
  assert.equal(budget([now - 2 * minute], now), 'fetch');
  assert.equal(budget(attempts.slice(0, 13), now), 'fetch');
  assert.equal(budget(attempts.slice(0, 14), now), 'limit');
  assert.equal(budget(attempts.slice(0, 19), now, true), 'fetch');
  assert.equal(budget(attempts, now, true), 'limit');
  assert.equal(budget(attempts, attempts[0] + day - 1, true), 'limit');
  assert.equal(budget(attempts, attempts[0] + day, true), 'fetch');
});

test('One anonymous request serves all views, including cached fallback on errors and 429', async (t) => {
  let clock = now;
  const storage = new Map();
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: (k) => storage.get(k) ?? null, setItem: (k, value) => storage.set(k, value) },
  });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else delete globalThis.localStorage;
  });
  t.mock.method(Date, 'now', () => clock);
  const LivePositions = Object.values(areas).map((area, i) =>
    reading({ MMSI: String(i + 1).padStart(9, '0'), VesselPosition: position(area) }),
  );
  const fetchMock = t.mock.method(globalThis, 'fetch', async () => ({
    ok: true,
    json: async () => ({ LivePositions }),
  }));
  const first = await getPassengers();
  assert.equal(first.status, 'ok');
  assert.equal(first.boats.length, 3);
  assert.equal(fetchMock.mock.calls[0].arguments[1].credentials, 'omit');
  assert.equal((await getPassengers(true)).status, 'cached');
  assert.equal(fetchMock.mock.callCount(), 1);
  clock += minute;
  fetchMock.mock.mockImplementation(async () => ({ ok: false, status: 429 }));
  assert.deepEqual(await getPassengers(true), { ...first, status: 'limit' });
  clock += 2 * minute;
  fetchMock.mock.mockImplementation(async () => {
    throw new Error('offline');
  });
  assert.deepEqual(await getPassengers(), { ...first, status: 'unavailable' });
  assert.equal((await getPassengers()).status, 'cached');
  assert.equal(fetchMock.mock.callCount(), 3);
  assert.equal(JSON.parse(storage.get('harbor.attempts')).length, 3);
  clock = now + 30 * minute;
  assert.deepEqual(cached(), { at: 0, boats: [] });
});

test('Port view picks the newest valid matching snapshot and tolerates missing upstream data', async (t) => {
  const recent = { code: 'KEL', events: [], updatedAt: stamp(0) };
  const older = { ...recent, updatedAt: stamp(minute) };
  let remote = recent;
  t.mock.method(globalThis, 'fetch', async (url) => {
    const bundled = url instanceof URL;
    if (!bundled && !remote) throw new Error('offline');
    const data = { ports: [bundled ? older : remote], attribution: bundled ? 'local' : 'remote' };
    return { ok: true, json: async () => data };
  });
  assert.deepEqual(await portRecord('KEL'), { ...recent, attribution: 'remote' });
  for (remote of [{ ...recent, updatedAt: stamp(5 * minute) }, { ...recent, events: null }, null])
    assert.deepEqual(await portRecord('KEL'), { ...older, attribution: 'local' });
  assert.equal(await portRecord('KHH'), undefined);
});

for (const [key, area] of Object.entries(areas)) {
  test(key + ' · three animated return trips remain on the drawn water', () => {
    const { tiles } = JSON.parse(
      readFileSync(new URL('../coast/data/' + key + '.json', import.meta.url), 'utf8'),
    );
    assert.equal(tours[key].length, 3);
    for (const [index, spec] of tours[key].entries()) {
      const route = journey(spec, index);
      assert.ok(route.total > 0);
      // At 360 samples/sec we also visit every 60 fps frame, with <1 m
      // between positions even on the fastest trip. Check both turns.
      let previous,
        min = 1,
        max = 0,
        reversals = 0;
      for (let frame = 0; frame <= 120 * 360; frame++) {
        const at = route.at(frame / 360);
        const [x, y] = at.point;
        if (!inside(area, at.point) || !waterAt(tiles, x, y))
          assert.fail(route.name + ' leaves the water at ' + frame / 360 + 's, ' + at.point);
        assert.ok(Number.isFinite(at.course) && at.progress >= 0 && at.progress <= 1);
        if (previous) {
          assert.ok(Math.hypot(x - previous.point[0], y - previous.point[1]) < 1, route.name);
          if (previous.reverse !== at.reverse) reversals++;
        }
        min = Math.min(min, at.progress);
        max = Math.max(max, at.progress);
        previous = at;
      }
      assert.ok(reversals >= 2 && min < 0.0001 && max > 0.9999, route.name);
    }
  });
}
