import { writeFileSync } from 'node:fs';
import { SHIPS } from './fleet.js';

const root = 'https://ship.sectools.tw/';
const paths = [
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
writeFileSync(
  new URL('sitemap.xml', import.meta.url),
  `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${paths.map((path) => `  <url><loc>${root + path}</loc></url>`).join('\n')}
</urlset>
`,
);
