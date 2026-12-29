// The archipelago uses a compressed, oblique projection. The ship's position,
// collision ellipses, buoy lines, camera and click targets share these units.
import { BY_ID } from '../fleet.js';
import { bonuses, capacity } from './industry.js?v=4';

export const W = 1760,
  H = 1020;
const load = (wood, parts, steel) => ({ wood, parts, steel });
const work = (place, story, ...cargo) => ({ place, story, cargo: load(...cargo) });
export const ports = [
  { name: '夕凪港', x: 850, y: 542, w: 323, gate: 0, specialty: '母港' },
  {
    name: '杉浦港',
    x: 392,
    y: 353,
    w: 310,
    gate: 0,
    specialty: '木材',
    stamp: '水車印',
    landmark: '溪畔水車',
    story: '阿杉把一截空心竹插進水槽。每轉一圈，水車就吹出一聲長笛，替霧裡的小船指路。',
    jobs: [
      work('製材所', '幫忙把杉木沿著滑道送下山。老師傅另外送了一袋固定甲板的銅釘。', 24, 10, 6),
      work('棧橋', '退潮了，跟船匠一起撿回舊棧橋上還能用的木樁。', 15, 4, 1),
    ],
  },
  {
    name: '赤鐵港',
    x: 1326,
    y: 329,
    w: 304,
    gate: 0,
    specialty: '鋼材',
    stamp: '熔爐印',
    landmark: '爐火台',
    story: '換班鈴響了。山崖上的礦車接連滑下來，爐門一開，整片海都映成橘紅色。',
    jobs: [
      work('鑄造所', '和師傅拆開砂模，剛出爐的鋼錠要先在石板上冷卻才能上船。', 5, 10, 30),
      work('舊船台', '替船匠拆下退役拖船的螺旋槳，帶走修好的軸承。', 3, 13, 6),
    ],
  },
  {
    name: '風車灣',
    x: 299,
    y: 789,
    w: 320,
    gate: 1,
    specialty: '零件',
    stamp: '風翼印',
    landmark: '山坡風車',
    story: '這裡的孩子看風車就知道誰回來了。四片帆停成十字，是在歡迎遠道而來的客人。',
    jobs: [
      work('齒輪間', '風車停下來了。換好主軸後，磨坊主送來一箱大小不一的齒輪。', 8, 27, 9),
      work('帆布行', '替帆布匠收起半山腰的風帆，把新裁的帆桁綁上船。', 19, 5, 1),
    ],
  },
  {
    name: '琉璃礁',
    x: 943,
    y: 844,
    w: 272,
    gate: 1,
    specialty: '木材',
    stamp: '青螺印',
    landmark: '潮池',
    story: '礁池裡的玻璃浮球在陽光下發亮。潛水員說，風浪大的日子，他們就順著這排光點游回家。',
    jobs: [
      work('船屋', '架高船屋的地板，把用剩的防潮木和合頁送回夕凪港。', 33, 9, 3),
      work('潛水站', '幫潛水隊把沉箱吊上岸，裡頭的黃銅螺絲還能再用。', 1, 16, 9),
    ],
  },
  {
    name: '霜鐘港',
    x: 837,
    y: 207,
    w: 245,
    gate: 2,
    specialty: '鋼材',
    stamp: '雪鐘印',
    landmark: '鐘樓',
    story: '初雪會把燈罩蓋住。每到這時，守鐘人就爬上塔頂，為每艘回港的船多敲一下。',
    jobs: [
      work('破冰塢', '替破冰船換下磨損的鋼板。碼頭工人用雪橇把能回收的部分送上船。', 6, 11, 46),
      work('暖爐屋', '修好街坊的鍋爐，帶走一批耐寒閥門。', 4, 24, 14),
    ],
  },
  {
    name: '星見島',
    x: 1475,
    y: 744,
    w: 311,
    gate: 3,
    specialty: '精密零件',
    stamp: '星軌印',
    landmark: '天文台',
    story: '打開圓頂，六盞航燈正好連成星圖上的弧線。原來一路上收集的港印，畫的是同一片天空。',
    jobs: [
      work('鏡片室', '協助校準觀測鏡，技師將精密組件一一包在軟布裡。', 14, 40, 11),
      work('觀星台', '沿步道換下舊燈架，把新一批鋼梁和鏡座運回母港。', 12, 12, 20),
    ],
  },
];
export const berth = (i) => ({ x: ports[i].x, y: ports[i].y + Math.round(ports[i].w * 0.32) });
export const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
export const unlocked = (g, i) =>
  Number.isInteger(i) && !!ports[i] && g.industry.levels.beacon >= ports[i].gate;
export const knots = (g, id) => Math.round(6 + BY_ID[id].speed * 0.303) + bonuses(g, id).speed;
export const tonnage = ({ wood, parts, steel }) => wood + parts + steel;
export const captain = (g) => g.sea.ship || g.team[0];
export const nearby = (pos) => ports.findIndex((_, i) => distance(pos, berth(i)) <= 54);
export const atHome = (g) => !g.sea.ship;
const hazards = ports.map(({ x, y, w }) => ({ x, y, rx: w * 0.47 + 34, ry: w * 0.19 + 24 }));
const margin = 42;
// Test the closest point along the segment after mapping the ellipse to a unit circle.
function clear(a, b) {
  for (const { x, y, rx, ry } of hazards) {
    const ax = (a.x - x) / rx,
      ay = (a.y - y) / ry,
      dx = (b.x - a.x) / rx,
      dy = (b.y - a.y) / ry;
    const t = clamp(-(ax * dx + ay * dy) / (dx * dx + dy * dy || 1), 0, 1);
    if ((ax + dx * t) ** 2 + (ay + dy * t) ** 2 < 1) return false;
  }
  return true;
}
export const water = (p) =>
  p &&
  Number.isFinite(p.x) &&
  Number.isFinite(p.y) &&
  p.x >= margin &&
  p.x <= W - margin &&
  p.y >= margin &&
  p.y <= H - margin &&
  clear(p, p);
const nodes = hazards
  .flatMap(({ x, y, rx, ry }) =>
    Array.from({ length: 16 }, (_, j) => {
      const a = (j * Math.PI) / 8;
      return { x: x + 1.035 * rx * Math.cos(a), y: y + 1.035 * ry * Math.sin(a) };
    }),
  )
  .filter(water);
let lanes;
function connections(p) {
  const edges = [];
  for (let i = 0; i < nodes.length; i++) if (p !== nodes[i] && clear(p, nodes[i])) edges.push(i);
  return edges;
}
// Reuse the visibility graph while the captain changes destination. The first
// and last edges are added dynamically, including when starting near a beach.
export function course(from, to) {
  if (!water(from) || !water(to)) return [];
  if (clear(from, to)) return [to];
  lanes ??= nodes.map(connections);
  const score = nodes.map(() => Infinity),
    previous = [],
    todo = new Set(connections(from));
  for (const i of todo) score[i] = distance(from, nodes[i]);
  const targets = new Set(connections(to));
  while (todo.size) {
    let k,
      best = Infinity;
    for (const i of todo) {
      const cost = score[i] + distance(nodes[i], to);
      if (cost < best) {
        k = i;
        best = cost;
      }
    }
    if (targets.has(k)) {
      const path = [to];
      for (; k !== undefined; k = previous[k]) path.unshift(nodes[k]);
      return path;
    }
    todo.delete(k);
    for (const j of lanes[k]) {
      const cost = score[k] + distance(nodes[k], nodes[j]);
      if (score[j] <= cost) continue;
      score[j] = cost;
      previous[j] = k;
      todo.add(j);
    }
  }
  return [];
}
export function steer(g, dx, dy) {
  const s = g.sea;
  if (!Number.isFinite(dx) || !Number.isFinite(dy) || (!dx && !dy)) return false;
  const end = { x: clamp(s.x + dx, margin, W - margin), y: clamp(s.y + dy, margin, H - margin) };
  if (!clear(s, end) || !distance(s, end)) return false;
  s.ship ||= g.team[0];
  Object.assign(s, end);
  return true;
}

export function blankSea() {
  return {
    ...berth(0),
    angle: 0,
    ship: '',
    cargo: load(0, 0, 0),
    stops: [],
    seen: [],
    stamps: [],
    runs: 0,
    surveyed: false,
  };
}
export function restoreSea(data, g) {
  const s = blankSea();
  if (!data) return s;
  const valid = (list) =>
    Array.isArray(list) ? [...new Set(list.filter((i) => unlocked(g, i) && i > 0))] : [];
  s.runs = Number.isSafeInteger(data.runs) && data.runs > 0 ? data.runs : 0;
  s.surveyed = !!s.runs && data.surveyed === true;
  s.seen = valid(data.seen);
  s.stamps = valid(data.stamps).filter((i) => s.seen.includes(i));
  if (typeof data.ship !== 'string' || !Object.hasOwn(g.ships, data.ship) || !water(data)) return s;
  s.x = data.x;
  s.y = data.y;
  s.ship = data.ship;
  s.angle = Number.isFinite(data.angle) && Math.abs(data.angle) <= Math.PI ? data.angle : 0;
  // Reconstruct the hold from signed-off jobs rather than trusting saved totals.
  if (Array.isArray(data.stops))
    for (const stop of data.stops) {
      if (!stop || !s.seen.includes(stop.port)) continue;
      stow(s, capacity(g), stop.port, stop.job);
    }
  return s;
}
export function arrive(g, i) {
  const s = g.sea;
  if (!unlocked(g, i) || nearby(s) !== i) return false;
  Object.assign(s, berth(i), { angle: 0 });
  if (i === 0) {
    const ship = captain(g);
    const { wood, parts, steel } = s.cargo;
    const xp = s.stops.length * 12;
    if (xp) {
      g.industry.wood += wood;
      g.industry.parts += parts;
      g.steel += steel;
      g.ships[ship].xp += xp;
      s.runs++;
      s.surveyed = false;
    }
    s.cargo = load(0, 0, 0);
    s.stops = [];
    s.ship = '';
    return { wood, parts, steel, ship, xp };
  }
  s.ship ||= g.team[0];
  const first = !s.seen.includes(i);
  if (first) s.seen.push(i);
  return { first };
}
const alongside = (g, i) =>
  unlocked(g, i) && i > 0 && g.sea.ship && g.sea.seen.includes(i) && distance(g.sea, berth(i)) < 0.01;
export function stamp(g, i) {
  if (!alongside(g, i) || g.sea.stamps.includes(i)) return false;
  g.sea.stamps.push(i);
  return true;
}
function stow(s, limit, port, job) {
  if (!Number.isInteger(job) || !ports[port].jobs?.[job] || s.stops.some((o) => o.port === port))
    return false;
  const { cargo } = ports[port].jobs[job];
  if (tonnage(s.cargo) + tonnage(cargo) > limit) return false;
  for (const key of Object.keys(cargo)) s.cargo[key] += cargo[key];
  s.stops.push({ port, job });
  return true;
}
export function explore(g, i, job) {
  return !!alongside(g, i) && stow(g.sea, capacity(g), i, job);
}

// A side trip is optional. Keep the same sighting through a reload or an
// empty return, then rotate it when the next cargo run has been completed.
const sightings = [
  {
    x: 1190,
    y: 559,
    name: '鯨群出沒',
    icon: 'camera',
    text: '海面上冒出兩道白煙。你停下主機，等小鯨跟著母鯨穿過航道，才讓船員重新起錨。',
  },
  {
    x: 610,
    y: 778,
    name: '漂流瓶',
    icon: 'book',
    text: '瓶中是一張褪色的手繪海圖。圖上的小星星標著夕凪港，旁邊只有一行字，「下次換我掌舵，帶你去看風車。」',
  },
  {
    x: 634,
    y: 182,
    name: '迷途帆船',
    icon: 'sun',
    text: '一艘小帆船的羅盤卡住了。你用燈號指向杉浦港。風吹起白帆時，小船也閃了兩下燈。',
  },
];
export const sighting = (s) => (s.runs && !s.surveyed ? sightings[(s.runs - 1) % sightings.length] : null);
export function survey(g) {
  const e = sighting(g.sea);
  if (!e || !g.sea.ship || distance(g.sea, e) > 50) return false;
  g.ships[g.sea.ship].xp += 18;
  g.sea.surveyed = true;
  return e;
}
