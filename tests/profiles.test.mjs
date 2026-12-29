import test from 'node:test';
import assert from 'node:assert/strict';
import { vesselProfile } from '../coast/profiles.js';

test('Donggang and Yanpu profiles accept the MPB English names and AIS spacing', () => {
  const ferry = vesselProfile({ name: 'FEIMA 3' });
  assert.equal(ferry.kind, 'catamaran');
  assert.deepEqual([ferry.length, ferry.beam], [30.95, 10]);
  assert.equal(ferry.source, 'https://www.tungliu.com/3');
  for (const name of ['飛馬３號', 'FEI MA 3', ' feima 3@@ ', '飛馬三號']) {
    assert.deepEqual(vesselProfile({ name }), ferry);
  }
  assert.equal(vesselProfile({ name: 'SHIANG SHIN' }).kind, 'catamaran');
  for (const name of ['GUANG HUI', 'CHERNG SHYANG', '群益輪', 'DONG SHENG 11', 'Taifu No.2']) {
    const result = vesselProfile({ name, speed: 0 });
    assert.equal(result.kind, 'express', name);
    assert.equal(result.length, undefined);
    assert.equal(result.beam, undefined);
  }
  for (const [en, zh] of [
    ['DAFU NO. 3', '大福3號'],
    ['LEUCO SAPPHIRE NO.1', '藍白１號'],
  ]) {
    const result = vesselProfile({ name: en });
    assert.deepEqual(result, vesselProfile({ name: zh }));
    assert.equal(result.label, '交通船');
  }
});

test('Harbour routes distinguish commuter ferries, tours, yachts, liners and island services', () => {
  for (const [name, alias, kind] of [
    ['旗福一號', 'CHI FU NO.1', 'vehicle'],
    ['旗福二號', 'CHI FU NO.2', 'vehicle'],
    ['旗鼓2號', 'chi gu 2', 'vehicle'],
    ['真愛輪', 'JEN AY', 'sightseeing'],
    ['海汕號', 'HAI SAN', 'launch'],
    ['新台馬輪', 'NEW TAIMA', 'passenger'],
    ['澎湖輪', 'PENGHU', 'passenger'],
    ['南北之星', 'south-north star', 'express'],
    ['地中海榮耀', 'MSC BELLISSIMA', 'cruise'],
    ['探索星號', 'STAR NAVIGATOR', 'cruise'],
    ['鑽石公主', 'DIAMOND PRINCESS', 'cruise'],
  ]) {
    const profile = vesselProfile({ name });
    assert.equal(profile.kind, kind, name);
    assert.equal(new URL(profile.source).protocol, 'https:');
    assert.deepEqual(profile, vesselProfile({ name: alias }), alias);
  }
  assert.equal(vesselProfile({ name: '南北之星2號' }).length, undefined);
  assert.equal(vesselProfile({ name: '南北之星' }).length, 50);
});

test('No guessing by speed, size, partial matches or numbering patterns', () => {
  const fallback = { kind: 'passenger', label: '客船' };
  for (const name of [null, {}, '', 'constructor', 'FEIMA 30', 'LUCKY GUANG HUI', 'MSC', '旗福9號', '遊艇']) {
    assert.deepEqual(vesselProfile({ name, speed: 38, length: 300, beam: 42 }), fallback);
  }
  assert.deepEqual(vesselProfile(null), fallback);
});
