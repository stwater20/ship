import assert from 'node:assert/strict';
import test from 'node:test';
import { SHIPS } from '../fleet.js';
import { claim, portRank, requests, restorePort } from '../fleet/requests.js';

function newPort() {
  const team = ['kongo', 'akagi', 'fubuki', 'kuma'];
  const ships = Object.fromEntries(team.map((id) => [id, { tune: 0 }]));
  return { ships, team, steel: 120, support: '', port: restorePort(), sorties: 0, cleared: 0 };
}

const find = (g, id) => requests(g).find((job) => job.id === id);

test('Older and corrupted port logs cannot invent visits, credits, or titles', () => {
  const blank = { claimed: [], built: 0, developed: 0, trips: 0, visited: [] };
  assert.deepEqual(restorePort(), blank);
  assert.deepEqual(restorePort(null), blank);
  assert.deepEqual(
    restorePort({
      claimed: true,
      built: -1,
      developed: '5',
      trips: 1.5,
      visited: ['fort', null],
    }),
    blank,
  );
  const data = {
    claimed: ['keel', 'keel', 'fake', 'keel'],
    built: 1,
    developed: 2,
    trips: Number.MAX_SAFE_INTEGER + 1,
    visited: ['dock', 'yard', 'dock', 'office', 'unknown', 'factory', 'expedition'],
  };
  const port = restorePort(data);
  assert.deepEqual(port.claimed, ['keel']);
  assert.equal(portRank({ port: data }), '見習港務員');
  assert.deepEqual(port.visited, ['dock', 'yard', 'office', 'factory', 'expedition']);
  assert.equal(port.trips, 0);
  port.claimed.push('paws');
  assert.equal(data.claimed.at(-1), 'keel');
});

test('Independent jobs pay once across reloads, with progress capped at the target', () => {
  const g = newPort();
  assert.ok(requests(g).every((job) => !job.ready && !job.claimed));
  g.port.visited.push('office', 'office', 'unknown', 'dock');
  assert.equal(find(g, 'paws').progress, 2);
  assert.equal(claim(g, 'paws'), false);
  assert.equal(claim(g, 'missing'), false);
  assert.equal(g.steel, 120);
  g.port.developed = 2;
  const job = find(g, 'stamp');
  assert.equal(job.progress, 1);
  assert.ok(job.ready && claim(g, job.id));
  assert.equal(g.steel, 120 + job.steel);
  g.port = restorePort(JSON.parse(JSON.stringify(g.port)));
  assert.equal(claim(g, job.id), false);
  assert.equal(g.steel, 120 + job.steel);
  assert.ok(find(g, job.id).claimed && !find(g, job.id).ready);
  g.port.visited.push('yard');
  g.port.trips = 1;
  assert.ok(claim(g, 'paws') && claim(g, 'post'));
  assert.equal(portRank(g), '碼頭熟客');
});

test('New construction and veteran fleets both qualify, and formations can change after claiming', () => {
  const g = newPort();
  g.port.built = 1;
  assert.equal(claim(g, 'keel'), true);
  assert.equal(claim(g, 'whistle'), false);
  g.port.built = 3;
  assert.equal(claim(g, 'whistle'), true);
  g.team[0] = 'kaga';
  assert.equal(claim(g, 'deck'), false);
  g.ships.kaga = { tune: 0 };
  assert.equal(claim(g, 'deck'), true);
  g.team[0] = 'kongo';
  assert.equal(find(g, 'deck').progress, 2);
  assert.equal(claim(g, 'deck'), false);
  const veteran = newPort();
  delete veteran.port;
  veteran.ships = Object.fromEntries(SHIPS.map(({ id }) => [id, {}]));
  assert.ok(claim(veteran, 'keel') && claim(veteran, 'whistle'));
  assert.deepEqual(veteran.port.claimed, ['keel', 'whistle']);
});

test('All harbor stories can be completed and the final title counts only collected rewards', () => {
  const g = newPort();
  for (const { id } of SHIPS) g.ships[id] = { tune: 1 };
  g.team[0] = 'kaga';
  g.support = 'kongo';
  g.cleared = g.sorties = 20;
  g.port.developed = 5;
  g.port.trips = 8;
  g.port.visited = ['yard', 'factory', 'office'];
  const jobs = requests(g);
  assert.equal(new Set(jobs.map((job) => job.id)).size, 16);
  assert.equal(portRank(g), '見習港務員');
  for (const job of jobs.reverse()) {
    assert.ok(job.title && job.story && job.goal && job.who && job.steel > 0);
    assert.ok(job.ready && claim(g, job.id), job.id);
    if (g.port.claimed.length === 7) assert.equal(portRank(g), '潮汐領航員');
    if (g.port.claimed.length === 12) assert.equal(portRank(g), '母港大管家');
  }
  assert.equal(portRank(g), '星潮港長');
  assert.equal(g.steel, 120 + jobs.reduce((sum, job) => sum + job.steel, 0));
  assert.ok(requests(g).every((job) => job.claimed && !job.ready && !claim(g, job.id)));
});
