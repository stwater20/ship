import { areas } from './geo.js';
import { guides } from './guide.js';

// Stable IDs keep old shared trips valid if the walking order changes.
const slugs = {
  keelung: ['zhengbin', 'heping', 'plaza'],
  kaohsiung: ['cijin', 'pier2', 'bay'],
  liuqiu: ['vase', 'donggang', 'bridge'],
};
export const stops = Object.entries(guides).flatMap(([key, g]) =>
  g.stops.map((p, i) => ({
    ...p,
    key,
    index: i,
    id: slugs[key][i],
    port: areas[key].name,
  })),
);
export const findStop = (id) => stops.find((s) => s.id === id);
export const stopAt = (key, i) => stops.find((s) => s.key === key && s.index === i);
export const spotUrl = (s) => s.key + '/#spot=' + s.id;
export const mapLink = (s) => 'https://www.google.com/maps/search/?api=1&query=' + s.lat + '%2C' + s.lon;
export function cleanIds(list) {
  if (!Array.isArray(list)) return [];
  return [...new Set(list.filter((id) => typeof id === 'string' && findStop(id)))];
}
export function sharedIds(hash) {
  if (!hash.startsWith('#trip=') || hash.length > 300) return [];
  return cleanIds(hash.slice(6).split(','));
}
export function move(ids, id, delta) {
  const copy = [...ids];
  const i = copy.indexOf(id);
  if (i >= 0 && i + delta >= 0 && i + delta < copy.length) {
    [copy[i], copy[i + delta]] = [copy[i + delta], copy[i]];
  }
  return copy;
}
export function containsText(row, query) {
  const normalize = (s) =>
    String(s ?? '')
      .normalize('NFKC')
      .toLowerCase()
      .replace(/臺/g, '台')
      .replace(/\s/g, '');
  return [row.name, row.nameEn, row.otherPort, row.type].some((t) => normalize(t).includes(normalize(query)));
}
