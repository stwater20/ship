import { waterAt } from './water.js';

// Boat symbols are deliberately oversized. Limit the enlargement near a quay
// without moving either the reported point or the illustrated route. Index the
// shore in 500 m cells so an animation frame only visits a few local edges.
export function shoreline(tiles) {
  const cells = new Map();
  const cell = (n) => Math.floor(n / 500);
  for (const { b, shapes } of tiles) {
    for (const line of (shapes.water || []).flat()) {
      for (let i = 2; i < line.length; i += 2) {
        const x = line[i - 2],
          y = line[i - 1],
          u = line[i],
          v = line[i + 1];
        if ((x === u && (x <= b[0] || x >= b[2])) || (y === v && (y <= b[1] || y >= b[3]))) continue;
        const dx = u - x,
          dy = v - y,
          den = dx * dx + dy * dy;
        if (!den) continue;
        const edge = { x, y, dx, dy, den };
        for (let c = cell(Math.min(x, u)); c <= cell(Math.max(x, u)); c++)
          for (let r = cell(Math.min(y, v)); r <= cell(Math.max(y, v)); r++) {
            const key = c + ',' + r;
            if (!cells.has(key)) cells.set(key, []);
            cells.get(key).push(edge);
          }
      }
    }
  }
  return ([u, v], radius) => {
    let nearest = radius * radius;
    for (let c = cell(u - radius); c <= cell(u + radius); c++)
      for (let r = cell(v - radius); r <= cell(v + radius); r++) {
        const edges = cells.get(c + ',' + r);
        if (!edges) continue;
        for (const e of edges) {
          const t = Math.max(0, Math.min(1, ((u - e.x) * e.dx + (v - e.y) * e.dy) / e.den));
          const x = e.x + t * e.dx - u,
            y = e.y + t * e.dy - v;
          const d = x * x + y * y;
          if (d >= nearest) continue;
          // In port, adjacent water polygons can overlap. Ignore internal edges.
          if (e.shore == null) {
            const midX = e.x + e.dx / 2,
              midY = e.y + e.dy / 2;
            const nx = e.dy / Math.sqrt(e.den),
              ny = -e.dx / Math.sqrt(e.den);
            e.shore = !waterAt(tiles, midX + nx, midY + ny) || !waterAt(tiles, midX - nx, midY - ny);
          }
          if (e.shore) nearest = d;
        }
      }
    return Math.sqrt(nearest);
  };
}
