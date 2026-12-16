import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { TYPES, SHIPS, ROSTER, BY_ID, CHRONICLE, totalReward } from '../fleet.js';
import { HISTORY } from '../history.js';
import { CHAPTERS } from '../chapters.js';
import { WORLD_X, WORLD_Z } from '../geography.js';
import { createAutopilot } from '../autopilot.js';
import { advanceBoat } from '../physics.js';
import { chapterStart, chapterGates, isletSD, islets } from '../archipelago.js';

test('Each ship has artwork and four sourced chapter entries', async () => {
  const ids = SHIPS.map((s) => s.id);
  assert.equal(new Set(ids).size, 24);
  assert.deepEqual(new Set(ROSTER.map((s) => s.id)), new Set(ids));
  assert.deepEqual(new Set(Object.keys(HISTORY)), new Set(ids));
  assert.deepEqual(new Set(Object.keys(CHAPTERS)), new Set(ids));
  for (const s of SHIPS) {
    const h = HISTORY[s.id];
    assert.ok(h.year && h.intro && h.story && h.event && h.publisher);
    assert.match(h.date, /^\d{4}\.(0[1-9]|1[0-2])$/);
    assert.equal(new URL(h.source).protocol, 'https:');
    const chapters = CHAPTERS[s.id];
    assert.equal(chapters.length, chapterGates.length);
    for (const [name, description] of chapters) assert.ok(name && description);
    const art = await readFile(new URL('../' + s.art, import.meta.url));
    assert.equal(art.toString('ascii', 8, 12), 'WEBP');
  }
});

test('All research lines have a starting ship and no unreachable nodes', () => {
  for (const type of Object.keys(TYPES)) {
    const line = SHIPS.filter((s) => s.type === type);
    assert.equal(line.length, 6);
    assert.equal(line[0].starter, true);
    line.forEach((s, i) => {
      assert.equal(s.index, i);
      assert.equal(s.prev, line[i - 1]?.id);
      if (!s.starter) assert.ok(s.cost > 0);
    });
  }
  for (const id of ['shimakaze', 'kongo', 'akagi']) assert.ok(BY_ID[id].starter);
  assert.equal(totalReward(CHRONICLE), 260);
});

test('All ships clear the chapter course with variable frame times', () => {
  const world = { islands: islets, landSD: () => -500 };
  assert.equal(CHRONICLE.end + 1, chapterGates.length);
  for (const ship of SHIPS) {
    const pilot = createAutopilot({ coastSD: isletSD, worldX: WORLD_X, worldZ: WORLD_Z });
    const boat = {
      ...chapterStart,
      vx: 0,
      vz: 0,
      vF: 0,
      yawRate: 0,
      speed: 0,
      steer: 0,
      throttle: 0,
      nitro: 1,
    };
    const collision = () => assert.fail(ship.id + ' hit land or map edge');
    let elapsed = 0,
      frame = 0;
    for (const goal of chapterGates) {
      while (Math.hypot(boat.x - goal.x, boat.z - goal.z) >= 75) {
        const dt = [1 / 20, 1 / 30, 1 / 60, 1 / 48][frame++ % 4];
        const input = pilot.steer(boat, goal, dt);
        advanceBoat(boat, input, ship, dt, collision, collision, world);
        elapsed += dt;
        assert.ok(Number.isFinite(boat.x + boat.z) && elapsed < 150, ship.id);
      }
    }
    assert.ok(elapsed > 60);
  }
});
