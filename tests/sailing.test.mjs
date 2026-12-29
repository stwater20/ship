import test from 'node:test';
import assert from 'node:assert/strict';
import { journey, tourProfiles, tours } from '../coast/voyages.js';

const headingChange = (a, b) => Math.abs(((a - b + 540) % 360) - 180);

test('The illustrated fleet spans all seven styles, with a distinct ship for each local route', () => {
  const styles = Object.values(tourProfiles)
    .flat()
    .map((p) => p.kind);
  assert.equal(new Set(styles).size, 7);
  assert.equal(tourProfiles.kaohsiung[0].kind, 'vehicle');
  assert.equal(tourProfiles.keelung[0].kind, 'cruise');
  for (const [area, routes] of Object.entries(tours)) {
    assert.equal(new Set(tourProfiles[area].map((p) => p.kind)).size, routes.length);
    for (const [index, route] of routes.entries()) {
      const model = tourProfiles[area][index];
      const ship = journey(route, index, model);
      assert.equal(ship.kind, model.kind);
      assert.equal(ship.label, model.label);
      assert.deepEqual(ship.points[0], route[2][0]);
      assert.deepEqual(ship.points.at(-1), route[2].at(-1));
    }
  }
});

for (const [area, routes] of Object.entries(tours)) {
  test(area + ' · smooth turns, stationary layovers and staggered crossings', () => {
    const fleet = routes.map((route, i) => journey(route, i, tourProfiles[area][i]));
    const previous = fleet.map((ship) => ship.at(0));
    const stopped = fleet.map(() => [0, 0]);
    // Distances in local projected metres, tuned to each map's overview scale.
    const separation = { keelung: 650, kaohsiung: 1200, liuqiu: 1500 }[area];
    for (let frame = 1; frame <= 120 * 30; frame++) {
      const boats = fleet.map((ship) => ship.at(frame / 30));
      for (const [i, boat] of boats.entries()) {
        const { speed, progress, course, point } = boat;
        const { speed: cruise } = tourProfiles[area][i];
        assert.ok(speed >= 0 && speed <= cruise);
        assert.ok(Math.abs(speed - previous[i].speed) < cruise / 100);
        assert.ok(headingChange(course, previous[i].course) < 4);
        if (speed === 0) {
          assert.ok(progress === 0 || progress === 1);
          assert.deepEqual(point, progress === 0 ? fleet[i].points[0] : fleet[i].points.at(-1));
          stopped[i][progress]++;
        }
        for (let j = 0; j < i; j++) {
          const [x, y] = boats[j].point;
          assert.ok(Math.hypot(x - point[0], y - point[1]) > separation, fleet[i].name);
        }
        previous[i] = boat;
      }
    }
    assert.ok(stopped.flat().every((frames) => frames >= 60));
  });
}
