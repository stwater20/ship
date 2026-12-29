import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { areas, inside, project } from '../coast/geo.js';
import { guides } from '../coast/guide.js';
import { walks } from '../coast/walks.js';
import {
  stops,
  stopAt,
  findStop,
  cleanIds,
  sharedIds,
  move,
  mapLink,
  spotUrl,
  containsText,
} from '../coast/trip.js';

// These names and IDs are public bookmarks. Reordering a walk must not retarget old shares.
const bookmarks = {
  zhengbin: '正濱漁港色彩屋',
  heping: '和平島地質公園',
  plaza: '海洋廣場',
  cijin: '旗津海水浴場',
  pier2: '駁二藝術特區',
  bay: '高雄流行音樂中心',
  vase: '花瓶岩',
  donggang: '東港華僑市場',
  bridge: '鵬灣跨海大橋',
};

test('Shared trips retain the first occurrence of each known stop in the requested order', () => {
  const ids = stops.map((s) => s.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const [id, name] of Object.entries(bookmarks)) assert.equal(findStop(id).name, name);
  assert.deepEqual(sharedIds('#trip=' + ids.join(',')), ids);
  assert.deepEqual(sharedIds('#trip=vase,,unknown,pier2,vase,heping'), ['vase', 'pier2', 'heping']);
  for (const hash of ['#spot=bay', '#trip=', '#trip=../vase,<script>,constructor', '#trip=bay,'.repeat(40)]) {
    assert.deepEqual(sharedIds(hash), []);
  }
  const saved = Object.freeze(['plaza', 'cijin']);
  const merged = cleanIds([...saved, false, ['bay'], null, ...sharedIds('#trip=cijin,bridge,plaza')]);
  assert.deepEqual(merged, ['plaza', 'cijin', 'bridge']);
  for (const invalid of ['bay', null, { id: 'bay' }]) assert.deepEqual(cleanIds(invalid), []);
});

test('Moving a saved stop respects the list boundaries and leaves the original intact', () => {
  const ids = Object.freeze(['bay', 'bridge', 'vase']);
  assert.deepEqual(move(ids, 'bridge', -1), ['bridge', 'bay', 'vase']);
  assert.deepEqual(move(ids, 'bridge', 1), ['bay', 'vase', 'bridge']);
  for (const [id, step] of [
    ['unknown', 1],
    ['bay', -1],
    ['vase', 1],
  ]) {
    assert.deepEqual(move(ids, id, step), ids);
  }
});

test('Search handles Chinese variants, whitespace, mixed width letters and missing port fields', () => {
  const row = { name: '臺灣之星', nameEn: 'SEA STAR 2', otherPort: '東港', type: '客輪' };
  for (const q of ['台 灣', 'ｓｅａＳｔａｒ２', '東港', '客輪', '']) assert.ok(containsText(row, q), q);
  assert.ok(containsText({ name: '台灣' }, '臺灣'));
  assert.ok(!containsText({ nameEn: 'SEA STAR' }, 'undefined'));
  assert.ok(!containsText(row, '.*'));
});

const root = 'https://ship.sectools.tw/coast/';
const local = (path) => new URL('../coast/' + path, import.meta.url);
function page(path) {
  const html = readFileSync(local(path + 'index.html'), 'utf8');
  const body = html.slice(html.indexOf('<body'));
  const ld = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  const links = Array.from(
    body.matchAll(/<a\b[^>]* href="([^"]+)"/g),
    ([, href]) => new URL(href.replaceAll('&amp;', '&'), root + path).href,
  );
  return { html, body, ld, links };
}

test('The harbor index links directly to every map and travel article', () => {
  const { links, ld } = page('');
  const maps = Object.keys(areas).map((key) => root + key + '/');
  assert.deepEqual(
    ld.mainEntity.itemListElement.map((s) => s.url),
    maps,
  );
  for (const url of maps) {
    assert.ok(links.includes(url));
    assert.ok(links.includes(url + 'walk/'));
  }
});

test('Every coast page has a local social card and measurable links to the three SecTools travel tools', () => {
  for (const key of ['', ...Object.keys(areas)]) {
    for (const path of key ? [key + '/', key + '/walk/'] : ['']) {
      const { ld, html, links } = page(path);
      const image = (key || 'taiwan') + (path.endsWith('walk/') ? '-walk' : '') + '.jpg';
      const jpg = readFileSync(local(image));
      assert.equal(jpg.readUInt16BE(0), 0xffd8, image);
      assert.doesNotMatch(html, /\u2197|class="icon up"|&#(?:8599|x2197);/i);
      assert.equal(ld.image, root + image);
      assert.ok(html.includes(`property="og:image" content="${ld.image}"`));
      assert.match(html, /property="og:image:alt" content="[^"]+"/);
      const tools = links
        .filter((href) => href.startsWith('https://sectools.tw/archives/'))
        .map((href) => new URL(href));
      assert.deepEqual(tools.map((u) => u.pathname).sort(), [
        '/archives/1815',
        '/archives/1896',
        '/archives/2894',
      ]);
      for (const { searchParams } of tools) {
        assert.equal(searchParams.get('utm_source'), 'ship');
        assert.equal(searchParams.get('utm_medium'), 'referral');
        assert.equal(searchParams.get('utm_campaign'), 'coast');
        assert.equal(searchParams.get('utm_content'), key || 'home');
      }
    }
  }
});

for (const [key, area] of Object.entries(areas)) {
  const guide = guides[key],
    walk = walks[key];
  const mapUrl = root + key + '/',
    walkUrl = mapUrl + 'walk/';

  test(key + ' · pin links, article anchors, structured attractions and trip order agree', () => {
    const map = page(key + '/'),
      article = page(key + '/walk/');
    const pins = guide.stops.map((_, i) => stopAt(key, i));
    assert.equal(pins.length, 3);
    assert.equal(walk.legs.length, pins.length);
    assert.equal(map.ld.mainEntity['@type'], 'Map');
    assert.equal(map.ld.relatedLink, walkUrl);
    assert.ok(map.links.includes(walkUrl));
    assert.equal(article.ld['@type'], 'Article');
    assert.equal(article.ld.headline, walk.title);
    assert.equal(article.ld.description, walk.description);
    assert.ok(article.html.includes(walk.seoTitle));
    for (const [page, crumb, urls] of [
      [map, map.ld.breadcrumb, [root, mapUrl]],
      [article, article.ld.mainEntityOfPage.breadcrumb, [root, mapUrl, walkUrl]],
    ]) {
      assert.deepEqual(
        crumb.itemListElement.map((c) => [c.position, c.item]),
        urls.map((u, i) => [i + 1, u]),
      );
      assert.deepEqual(
        Array.from(page.body.matchAll(/data-save="([^"]+)"/g), (m) => m[1]),
        pins.map((s) => s.id),
      );
    }
    assert.deepEqual(article.ld.about, map.ld.mainEntity.about);
    assert.equal(article.ld.about.length, pins.length);
    for (const [i, p] of pins.entries()) {
      assert.equal(findStop(p.id), p);
      assert.equal(p.name, guide.stops[i].name);
      assert.equal(p.port, area.name);
      assert.ok(inside(area, project(area, p.lon, p.lat)));
      const attraction = article.ld.about[i];
      assert.equal(attraction['@type'], 'TouristAttraction');
      assert.equal(attraction.name, p.name);
      assert.equal(attraction.url, walkUrl + '#' + p.id);
      assert.deepEqual([attraction.geo.latitude, attraction.geo.longitude], [p.lat, p.lon]);
      assert.ok(article.links.includes(attraction.url));
      assert.ok(article.body.includes(`id="${p.id}"`));
      assert.equal(root + spotUrl(p), mapUrl + '#spot=' + p.id);
      assert.ok(article.links.includes(root + spotUrl(p)));
      const google = new URL(mapLink(p));
      assert.equal(google.origin, 'https://www.google.com');
      assert.equal(google.searchParams.get('query'), p.lat + ',' + p.lon);
      assert.ok(article.links.includes(google.href));
      for (const { body } of [map, article]) assert.ok(body.includes('spots/' + p.id + '.svg'));
      const art = readFileSync(local('spots/' + p.id + '.svg'), 'utf8');
      assert.match(art, /<svg\b[^>]*viewBox="0 0 450 220"/);
    }
  });

  test(key + ' · guide copy, photography tips, FAQs and citations are in the static article', () => {
    const { body, links } = page(key + '/walk/');
    assert.ok(body.includes(walk.access));
    for (const { story, tip, next } of walk.legs) {
      for (const line of [story, tip, next]) assert.ok(line && body.includes(line), line);
    }
    assert.equal(walk.faq.length, 3);
    for (const { q, a } of walk.faq) assert.ok(body.includes(q) && body.includes(a), q);
    assert.ok(walk.sources.length >= guide.stops.length);
    for (const { name, url } of walk.sources) {
      assert.equal(new URL(url).protocol, 'https:');
      assert.ok(links.includes(new URL(url).href) && body.includes(name), name);
    }
  });
}

test('The harbor gallery keeps the destination, wake coordinates, print and artwork together', async () => {
  const { paintings } = await import('../coast/paintings.js');
  assert.deepEqual(paintings.map((s) => s.key).sort(), Object.keys(areas).sort());
  const { body } = page('');
  const first = paintings[0];
  assert.ok(body.includes('src="./scenes/' + first.key + '.webp"'));
  assert.ok(body.includes('href="./' + first.key + '/"'));
  assert.ok(body.includes(first.caption) && body.includes(first.alt) && body.includes(first.link));
  for (const { key, caption, link, bow, stern } of paintings) {
    assert.ok(caption.includes(areas[key].name) && link.includes(areas[key].name));
    assert.ok(bow[0] < stern[0]);
    for (const [x, y] of [bow, stern]) assert.ok(x >= 0 && x < 2041 && y > 420 && y < 770);
    const seal = readFileSync(local('seals/' + key + '.svg'), 'utf8');
    assert.match(seal, /<svg\b/);
    assert.doesNotMatch(seal, /<script|<image|<foreignObject/);
    for (const [suffix, width, height] of [
      ['', 2041, 770],
      ['-shore', 1120, 591],
    ]) {
      const bytes = readFileSync(local('scenes/' + key + suffix + '.webp'));
      assert.equal(bytes.toString('ascii', 8, 16), 'WEBPVP8 ');
      assert.equal(bytes.readUInt16LE(26) & 16383, width);
      assert.equal(bytes.readUInt16LE(28) & 16383, height);
    }
    const article = page(key + '/walk/').body;
    assert.ok(article.includes('seals/' + key + '.svg'));
    for (const html of [body, article, page(key + '/').body])
      assert.ok(html.includes('scenes/' + key + '-shore.webp'));
  }
});
