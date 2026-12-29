// World coordinates match the cobbles and the two piers in town.webp.
export const W = 1672,
  H = 941;
export const sites = [
  { id: 'yard', name: '造船廠', icon: 'ship', x: 298, y: 449, sign: [316, 237], bounds: [47, 107, 582, 428] },
  {
    id: 'office',
    name: '港務所',
    icon: 'book',
    x: 871,
    y: 414,
    sign: [871, 248],
    bounds: [691, 80, 1079, 427],
  },
  {
    id: 'factory',
    name: '裝備工廠',
    icon: 'gear',
    x: 1431,
    y: 449,
    sign: [1442, 283],
    bounds: [1191, 87, 1647, 430],
  },
  {
    id: 'dock',
    name: '出擊碼頭',
    icon: 'compass',
    x: 491,
    y: 700,
    sign: [491, 823],
    bounds: [373, 555, 625, 759],
  },
  {
    id: 'expedition',
    name: '遠征碼頭',
    icon: 'anchor',
    x: 1383,
    y: 664,
    sign: [1405, 775],
    bounds: [1273, 554, 1579, 722],
  },
];
export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
export const locationAt = (x, y) =>
  sites.find(({ bounds: [l, t, r, b] }) => x >= l && y >= t && x <= r && y <= b);

// Each entry describes the free space between obstacles at the top and bottom of a lane.
const lanes = [
  [444, 520, 35, 1634, 35, 1634],
  [394, 446, 830, 911, 820, 923],
  [333, 445, 625, 649, 583, 660],
  [331, 445, 1103, 1136, 1127, 1205],
  [516, 651, 470, 547, 460, 553],
  [650, 733, 410, 558, 398, 568],
  [516, 673, 1299, 1346, 1364, 1403],
];
export function walkable(x, y) {
  return lanes.some(([a, b, l, r, l2, r2]) => {
    if (y < a || y > b) return false;
    const t = (y - a) / (b - a);
    return x >= l + (l2 - l) * t && x <= r + (r2 - r) * t;
  });
}
export function nearest(x, y) {
  const p = { x, y };
  if (walkable(x, y)) return p;
  let best,
    d = Infinity;
  for (const [a, b, l, r, l2, r2] of lanes) {
    const v = clamp(y, a, b),
      t = (v - a) / (b - a);
    const point = { x: clamp(x, l + (l2 - l) * t, r + (r2 - r) * t), y: v };
    if (dist(point, p) < d) {
      best = point;
      d = dist(point, p);
    }
  }
  return best;
}
function clear(a, b) {
  // Find the portion of the line inside each trapezoid, then check their union.
  // Sampling at fixed intervals can miss a corner of a crate on a diagonal.
  const intervals = [];
  for (const [top, bottom, l, r, l2, r2] of lanes) {
    let lo = 0,
      hi = 1;
    const inside = (u, v) => {
      if (u < 0 && v < 0) hi = -1;
      else if (u < 0) lo = Math.max(lo, u / (u - v));
      else if (v < 0) hi = Math.min(hi, u / (u - v));
    };
    const edge = (p, x, z) => x + ((z - x) * (p.y - top)) / (bottom - top);
    inside(a.y - top, b.y - top);
    inside(bottom - a.y, bottom - b.y);
    inside(a.x - edge(a, l, l2), b.x - edge(b, l, l2));
    inside(edge(a, r, r2) - a.x, edge(b, r, r2) - b.x);
    if (lo <= hi) intervals.push([lo, hi]);
  }
  let last = 0;
  for (const [lo, hi] of intervals.sort((a, b) => a[0] - b[0])) {
    if (lo > last + 1e-8) break;
    last = Math.max(last, hi);
  }
  return last >= 1 - 1e-8;
}
// Waypoints run through the entrances of each convex lane. Skip intermediate points on clear lines.
function outside(p) {
  if (p.y > 520) {
    if (p.x > 1000) return [{ x: 1323, y: 518 }];
    return [...(p.y >= 650 ? [{ x: 500, y: 650.5 }] : []), { x: 503, y: 518 }];
  }
  if (p.y < 444) return [{ x: p.x < 800 ? 620 : p.x < 1000 ? 870 : 1163, y: 445 }];
  return [];
}
export function directions(from, to) {
  const end = nearest(to.x, to.y);
  const route = [...outside(from), ...outside(end).reverse(), end];
  const result = [];
  let point = from;
  while (route.length) {
    let i = route.length - 1;
    while (i && !clear(point, route[i])) i--;
    point = route[i];
    route.splice(0, i + 1);
    result.push(point);
  }
  return result;
}
export function walk(p, dx, dy) {
  // Slide along walls and along the angled eastern jetty.
  if (walkable(p.x + dx, p.y + dy)) return { x: p.x + dx, y: p.y + dy };
  if (p.x > 1250 && dy && p.y + dy >= 516) {
    const q = nearest(p.x + dx, p.y + dy);
    if (Math.abs(q.y - p.y - dy) < 0.1 && dist(p, q) < Math.hypot(dx, dy) * 1.25) return q;
  }
  if (walkable(p.x + dx, p.y)) return { x: p.x + dx, y: p.y };
  if (dx && !dy && p.y < 444) return { x: p.x, y: p.y + Math.abs(dx) };
  if (walkable(p.x, p.y + dy)) return { x: p.x, y: p.y + dy };
  return p;
}
