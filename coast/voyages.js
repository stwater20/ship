// Scenic animation paths in local map metres. Not recorded tracks or sailing instructions.
export const tours = {
  keelung: [
    [
      '港口巡遊',
      '沿著狹長港灣向北，尋找西岸的燈塔。',
      [
        [-150, 2180],
        [-75, 1980],
        [120, 1610],
        [390, 1390],
        [770, 1150],
        [1150, 880],
        [1170, 655],
        [1080, 180],
        [1130, -400],
        [950, -885],
        [500, -1760],
        [-600, -2770],
      ],
    ],
    [
      '外港看山',
      '從海上回望基隆的山城與港灣。',
      [
        [3300, -2400],
        [2150, -2110],
        [1360, -1690],
        [710, -1320],
        [-520, -955],
        [-1290, -1340],
        [-2300, -1730],
        [-3310, -1770],
      ],
    ],
    [
      '和平島海岸',
      '從北海岸望向和平島外的岩岸。',
      [
        [-2480, -3020],
        [-1360, -2610],
        [280, -2100],
        [1390, -1670],
        [1950, -1600],
        [3100, -1890],
      ],
    ],
  ],
  kaohsiung: [
    [
      '旗津渡口',
      '隔著港灣，眺望鼓山與旗津兩岸。',
      [
        [-1230, -1940],
        [-1140, -1740],
        [-900, -1535],
        [-730, -1280],
      ],
    ],
    [
      '港灣巡遊',
      '跟著船影，從旗津旁的水道看高雄市景。',
      [
        [-100, -570],
        [130, -120],
        [400, 430],
        [770, 960],
        [1040, 1430],
        [1370, 1840],
      ],
    ],
    [
      '西岸晚風',
      '沿著旗津西側外海，欣賞狹長的沙洲。',
      [
        [-3820, -2230],
        [-2790, -1100],
        [-1530, 380],
        [-720, 1260],
        [840, 3300],
      ],
    ],
  ],
  liuqiu: [
    [
      '東港 ⇄ 白沙',
      '從東港出發，向南看見小琉球。',
      [
        [3830, -7730],
        [3200, -7660],
        [2610, -7470],
        [2310, -6450],
        [790, -3510],
        [-1690, 2790],
        [-2210, 4940],
        [-2230, 5010],
      ],
    ],
    [
      '鹽埔 ⇄ 大福',
      '從東港溪北岸，前往小琉球東側的大福漁港。',
      [
        [2750, -7540],
        [2690, -7490],
        [2600, -7370],
        [2450, -5900],
        [2290, -3150],
        [480, 3100],
        [-760, 5850],
        [-1920, 6910],
        [-2770, 7120],
      ],
    ],
    [
      '白沙 ⇄ 鹽埔',
      '從白沙外海回望大鵬灣一帶的海岸線。',
      [
        [-2360, 4970],
        [-3500, 3620],
        [-3250, 0],
        [-1050, -4340],
        [1740, -7000],
        [2690, -7490],
        [2750, -7540],
      ],
    ],
  ],
};
export const places = {
  keelung: [
    ['基隆市', -30, 2850],
    ['外木山', -2610, -680],
    ['和平島', 1870, -675],
    ['中山區', -1360, 920],
    ['海科館', 5600, 880],
    ['基隆嶼', 4450, -4660],
    ['基 隆 港', 620, 610, 1],
  ],
  kaohsiung: [
    ['旗津', -720, 125],
    ['鼓山區', -950, -3750],
    ['鹽埕區', 315, -2760],
    ['苓雅區', 3110, -1940],
    ['高雄市', 4010, -3330],
    ['前鎮區', 3700, 1350],
    ['小港區', 7650, 5340],
    ['高 雄 港', 1250, 2000, 1],
  ],
  liuqiu: [
    ['東港鎮', 6620, -9570],
    ['新園鄉', 2560, -12340],
    ['大鵬灣', 8580, -7280, 1],
    ['林邊鄉', 12630, -4340],
    ['小 琉 球', -4080, 8410],
    ['琉 球 嶼 海 域', -7130, -830, 1],
    ['枋寮', 18540, 3370],
  ],
};
export const colors = ['#0068eb', '#e55a22', '#7643d6'];

// Knots are illustrative. Each accelerated leg shares a clock so crossing
// routes keep their staggered departures, even after many round trips.
export const tourProfiles = {
  keelung: [
    { kind: 'cruise', label: '郵輪', speed: 7 },
    { kind: 'sightseeing', label: '觀光船', speed: 12 },
    { kind: 'launch', label: '遊艇', speed: 17 },
  ],
  kaohsiung: [
    { kind: 'vehicle', label: '車客渡輪', speed: 6 },
    { kind: 'passenger', label: '客船', speed: 9 },
    { kind: 'launch', label: '遊艇', speed: 16 },
  ],
  liuqiu: [
    { kind: 'catamaran', label: '雙體客輪', speed: 24 },
    { kind: 'express', label: '快速客輪', speed: 21 },
    { kind: 'passenger', label: '客船', speed: 17 },
  ],
};
const offsets = { keelung: [20, 63, 69], kaohsiung: [24, 37, 102], liuqiu: [23, 71, 43] };
const leg = 56,
  sailing = 53,
  ramp = 5;
const mix = ([x, y], [u, v], t) => [x + (u - x) * t, y + (v - y) * t];

// Round each bend with a quadratic Bézier. The route stroke and the
// distance table use the same samples, including the exact two termini.
function rounded(nodes) {
  const points = [nodes[0]];
  for (let k = 1; k < nodes.length - 1; k++) {
    const via = nodes[k];
    const a = mix(via, nodes[k - 1], 0.32);
    const b = mix(via, nodes[k + 1], 0.32);
    for (let j = 0; j <= 12; j++) {
      const t = j / 12;
      points.push(mix(mix(a, via, t), mix(via, b, t), t));
    }
  }
  points.push(nodes.at(-1));
  return points;
}

export function journey(spec, i, profile) {
  const [name, note, nodes] = spec;
  const key = Object.keys(tours).find((k) => tours[k][i] === spec);
  const model = profile?.kind ? profile : (tourProfiles[key]?.[i] ?? tourProfiles.keelung[i]);
  const offset = offsets[key]?.[i] ?? 0;
  const points = rounded(nodes);
  const lengths = [0];
  points
    .slice(1)
    .forEach(([x, y], j) => lengths.push(lengths[j] + Math.hypot(x - points[j][0], y - points[j][1])));
  const total = lengths.at(-1);
  function pointAt(distance) {
    if (distance <= 0) return points[0];
    if (distance >= total) return points.at(-1);
    const end = lengths.findIndex((l) => l >= distance);
    const start = end - 1;
    return mix(points[start], points[end], (distance - lengths[start]) / (lengths[end] - lengths[start]));
  }
  return {
    name,
    note,
    points,
    total,
    kind: model.kind,
    label: model.label,
    color: colors[i],
    id: 'tour' + i,
    at(time) {
      const phase = (time + offset) % (2 * leg);
      const reverse = phase >= leg;
      const t = phase % leg;
      // Integrate linear acceleration and braking for a continuous stop.
      const edge = Math.max(0, Math.min(t, sailing - t));
      const nearEnd = (edge < ramp ? edge ** 2 / (2 * ramp) : edge - ramp / 2) / (sailing - ramp);
      const travelled = t < sailing / 2 ? nearEnd : 1 - nearEnd;
      const progress = reverse ? 1 - travelled : travelled;
      const pos = progress * total;
      // Look slightly ahead and astern to avoid heading steps at sample boundaries.
      const [x, y] = pointAt(pos - total * 0.015);
      const [u, v] = pointAt(pos + total * 0.015);
      const heading = (Math.atan2(u - x, y - v) * 180) / Math.PI;
      const turn = Math.max(0, Math.min(1, (t - sailing - 0.25) / 2.5));
      const course = heading + (reverse ? 180 : 0) + 180 * turn ** 2 * (3 - 2 * turn);
      return {
        point: pointAt(pos),
        course: (course + 360) % 360,
        // A double-ended ferry changes which ramp leads without spinning at the pier.
        hullCourse: model.kind === 'vehicle' ? (heading + 360) % 360 : undefined,
        progress,
        reverse,
        speed: model.speed * Math.min(1, edge / ramp),
        metresPerSecond: (total / (sailing - ramp)) * Math.min(1, edge / ramp),
      };
    },
  };
}
