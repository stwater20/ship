import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { SHIPS } from '../fleet.js';
import { equipmentFor, EQUIPMENT_SOURCES } from '../equipment.js';

const site = 'https://ship.sectools.tw/';
const local = (path) => new URL('../' + path, import.meta.url);
const read = (path) => readFileSync(local(path), 'utf8');
const pages = [
  '',
  'ships/',
  'defense/',
  'defense/history/',
  'defense/air/',
  'fleet/',
  'coast/',
  'coast/keelung/',
  'coast/kaohsiung/',
  'coast/liuqiu/',
  'coast/keelung/walk/',
  'coast/kaohsiung/walk/',
  'coast/liuqiu/walk/',
  ...SHIPS.map((s) => 'ships/' + s.id + '.html'),
];
const htmlFor = (path) => read(path.endsWith('/') || !path ? path + 'index.html' : path);

test('Sitemap includes every canonical game, catalogue, ship and coast page', () => {
  assert.ok(read('robots.txt').includes('Sitemap: ' + site + 'sitemap.xml'));
  const links = [...read('sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  assert.deepEqual(links.sort(), pages.map((path) => site + path).sort());
  const titles = new Set(),
    descriptions = new Set();
  for (const path of pages) {
    const html = htmlFor(path);
    const url = site + path;
    assert.ok(html.includes('rel="canonical" href="' + url + '"'), url);
    assert.ok(html.includes('property="og:url" content="' + url + '"'), url);
    assert.ok(html.includes('href="https://sectools.tw/"'), url);
    assert.equal(html.match(/<h1\b/g)?.length, 1, url);
    titles.add(html.match(/<title>([^<]+)<\/title>/)[1]);
    descriptions.add(html.match(/name="description"\s+content="([^"]+)"/)[1]);
    const ld = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
    assert.equal(ld.url, url);
    assert.equal(ld.publisher.url, 'https://sectools.tw/');
    if (!path) assert.equal(ld['@type'], 'VideoGame');
  }
  assert.equal(titles.size, pages.length);
  assert.equal(descriptions.size, pages.length);
});

test('All local assets and links resolve and ships are discoverable without JavaScript', () => {
  assert.ok(htmlFor('').includes('href="ships/index.html"'));
  assert.ok(htmlFor('').includes('href="defense/"'));
  assert.ok(htmlFor('').includes('href="fleet/"'));
  for (const path of ['defense/', 'defense/history/', 'defense/air/', 'fleet/']) {
    assert.doesNotMatch(htmlFor(path), /↗/);
  }
  assert.doesNotMatch(read('defense/air/archive.css'), /↗/);
  const index = htmlFor('ships/');
  for (const path of pages) {
    for (const [, link] of htmlFor(path).matchAll(/\b(?:href|src)="([^"]+)"/g)) {
      const url = new URL(link.replaceAll('&amp;', '&'), site + path);
      if (url.origin !== new URL(site).origin) continue;
      const file = url.pathname.slice(1) + (url.pathname.endsWith('/') ? 'index.html' : '');
      assert.ok(existsSync(local(file)), path + ' → ' + file);
    }
  }
  for (const ship of SHIPS) {
    assert.ok(index.includes('href="' + ship.id + '.html"'), ship.id);
    const html = htmlFor('ships/' + ship.id + '.html');
    assert.ok(html.includes('?ship=' + ship.id + '&amp;mode=story'));
    assert.equal(html.includes('mode=flight&amp;play'), ship.type === 'CV');
    const notes = equipmentFor(ship);
    assert.equal(notes.length, 3);
    for (const { name, text } of notes) {
      assert.ok(html.includes(text), name);
      assert.ok(html.includes(EQUIPMENT_SOURCES[name][1]), name);
    }
  }
});
