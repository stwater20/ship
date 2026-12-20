// Small ODbL extracts for the three observation areas; no map requests at runtime.
import { writeFile } from 'node:fs/promises';
import Pbf from 'pbf';
import { VectorTile } from '@mapbox/vector-tile';
import { areas } from '../coast/geo.js';
const z = 12,
  n = 2 ** z;
const get = async (url) => {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(24000) });
      if (!response.ok) throw Error(response.status + ' ' + url);
      return new Uint8Array(await response.arrayBuffer());
    } catch (e) {
      if (attempt === 2) throw e;
    }
  }
};
const src = JSON.parse(new TextDecoder().decode(await get('https://tiles.openfreemap.org/planet'))).tiles[0];
const loaded = new Map();
async function read(x, y) {
  const url = src.replace('{x}', x).replace('{y}', y).replace('{z}', z);
  if (!loaded.has(url)) loaded.set(url, new VectorTile(new Pbf(await get(url))).layers);
  return loaded.get(url);
}
for (const [key, area] of Object.entries(areas)) {
  const phi = (area.lat * Math.PI) / 180;
  const midX = ((area.lon + 180) / 360) * n,
    midY = ((1 - Math.asinh(Math.tan(phi)) / Math.PI) / 2) * n;
  const size = (6378137 * Math.cos(phi) * Math.PI * 2) / n;
  const extentX = (area.width * 500) / size,
    extentY = (area.height * 500) / size;
  const tiles = [];
  for (let x = Math.floor(midX - extentX); x <= midX + extentX; x++)
    for (let y = Math.floor(midY - extentY); y <= midY + extentY; y++) {
      const layers = await read(x, y);
      const left = (x - midX) * size,
        top = (y - midY) * size;
      const b = [Math.round(left), Math.round(top), Math.round(left + size), Math.round(top + size)];
      const shapes = {};
      const tile = { b, shapes };
      for (const layerName of ['landuse', 'landcover', 'park', 'water', 'waterway', 'transportation']) {
        const layer = layers[layerName];
        if (!layer) continue;
        for (let i = 0; i < layer.length; i++) {
          const f = layer.feature(i),
            c = f.properties.class;
          let type;
          if (layerName === 'water') type = 'water';
          else if (layerName === 'waterway') type = 'river';
          else if (layerName === 'landuse' && c === 'industrial') type = 'port';
          else if (
            layerName === 'park' ||
            (layerName === 'landuse' && ['cemetery', 'park', 'grass'].includes(c))
          )
            type = 'park';
          else if (layerName === 'landcover') type = c === 'wood' ? 'wood' : c === 'sand' ? 'sand' : 'park';
          else if (layerName === 'transportation') {
            if (['trunk', 'motorway', 'primary'].includes(c)) type = 'main';
            else if (['secondary', 'tertiary'].includes(c)) type = 'road';
            else if (['minor', 'service', 'residential'].includes(c)) type = 'street';
            else if (c === 'pier') type = 'pier';
          }
          if (!type || f.type === 1) continue;
          const lines = f
            .loadGeometry()
            .map((line) =>
              line.flatMap((p) => [
                Math.round(left + (p.x / f.extent) * size),
                Math.round(top + (p.y / f.extent) * size),
              ]),
            );
          if (!lines.length) continue;
          (shapes[type] ??= []).push(lines);
        }
      }
      tiles.push(tile);
    }
  const data = JSON.stringify({
    source: '© OpenStreetMap contributors via OpenFreeMap and OpenMapTiles, ODbL 1.0',
    url: src,
    tiles,
  });
  await writeFile(new URL('../coast/data/' + key + '.json', import.meta.url), data + '\n');
  console.log(key, tiles.length, data.length, Object.keys(tiles[0].shapes));
}
