// Supply voyages use the harbour's own launch. No player ship is taken out of the active fleet.
export const voyages = [
  { name: '燈塔送信', detail: '送一袋家書給值夜的燈塔員。', seconds: 30, steel: 12, gate: 0 },
  { name: '群島運補', detail: '載著食材和日用品，沿著島鏈逐站補貨。', seconds: 300, steel: 40, gate: 0 },
  { name: '海圖測繪', detail: '沿岸記錄礁石和浮標，替商船更新舊海圖。', seconds: 1800, steel: 95, gate: 2 },
  { name: '北島巡迴', detail: '前往最遠的漁村，送去發電機和備用零件。', seconds: 7200, steel: 175, gate: 5 },
];
export function restoreTrip(value, cleared, now = Date.now()) {
  if (
    !Number.isInteger(value?.route) ||
    !Number.isSafeInteger(value.start) ||
    value.start < 1 ||
    value.start > now
  )
    return null;
  const v = voyages[value.route];
  return v && v.gate <= cleared ? { route: value.route, start: value.start } : null;
}
export function depart(g, route, now = Date.now()) {
  if (g.trip) return false;
  g.trip = restoreTrip({ route, start: now }, g.cleared, now);
  return Boolean(g.trip);
}
export function remaining(g, now = Date.now()) {
  if (!g.trip) return 0;
  return Math.max(0, voyages[g.trip.route].seconds - Math.floor((now - g.trip.start) / 1000));
}
export function unload(g, now = Date.now()) {
  if (!g.trip || remaining(g, now)) return false;
  const route = voyages[g.trip.route];
  g.steel += route.steel;
  g.port.trips++;
  g.trip = null;
  return route;
}
export const clock = (s) =>
  [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map((n) => String(n).padStart(2, '0')).join(':');
