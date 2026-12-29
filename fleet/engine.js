import { SHIPS, BY_ID } from '../fleet.js';
import { restorePort } from './requests.js?v=3';
import { blankSea, restoreSea } from './atlas.js?v=4';
import { restoreIndustry, bonuses } from './industry.js?v=4';
import { restoreTrip } from './voyages.js?v=3';
export const SAVE = 'ship.starfleet.v1';
export const hulls = SHIPS;
export const classes = { CV: '航空母艦', BB: '戰艦', DD: '驅逐艦', CL: '巡洋艦' };
export const kit = {
  aa: ['九六式 25 mm 機銃', '防空', 1, 4, 0, '戰時各艦為增強防空而陸續增設，配置隨改裝而不同。'],
  high: ['八九式 12.7 cm 高角砲', '防空', 3, 3, 0, '多種主力艦採用的高角砲，用來補充艦隊防空火力。'],
  torp: ['九三式魚雷', '雷擊', 7, 0, 0, '曾用於日本海軍多型驅逐艦與巡洋艦。'],
  scout: ['零式水上偵察機', '索敵', 1, 0, 6, '以浮筒在海面起降，協助搭載它的艦艇擴大觀測範圍。'],
  zero: ['零式艦上戰鬥機', '制空', 2, 5, 0, '三菱 A6M 系列，曾負責艦隊上空警戒與護航。'],
  dive: ['九九式艦上轟炸機', '航空', 6, 1, 0, '愛知 D3A 系列，太平洋戰爭前期的主力艦爆。'],
  kate: ['九七式艦上攻擊機', '航空', 4, 0, 4, '中島 B5N 系列，分工與艦上戰鬥機、艦上轟炸機不同。'],
  light: ['九三式 13 mm 機槍', '警戒', 1, 1, 3, '早期近程防空裝備之一，後來許多艦艇加裝較大口徑的機銃。'],
  rangefinder: [
    '光學測距儀',
    '觀測',
    5,
    1,
    2,
    '裝在高處的測距儀能協助觀測員判斷距離，霧氣和雨幕則會遮住視線。',
  ],
  f1m: ['零式水上觀測機', '觀測', 2, 2, 7, '三菱 F1M 的機腹下有一具大浮筒，上下兩層機翼讓人一眼就能認出它。'],
  compass: ['電羅經', '導航', 3, 1, 7, '傳統電羅經利用陀螺儀指示真北，船員能在轉向時持續讀取航向。'],
  suisei: [
    '彗星艦上轟炸機',
    '航空',
    9,
    2,
    1,
    'D4Y 彗星早期採用液冷發動機，機鼻修長。後期換裝氣冷星形發動機。',
  ],
  radar: ['對空雷達', '防空', 3, 7, 4, '二戰期間，艦上開始用無線電波的回波偵測來機，搭配瞭望員的目視觀測。'],
  tenzan: [
    '天山艦上攻擊機',
    '航空',
    8,
    1,
    6,
    '中島 B6N 天山是接替九七式艦攻的三座機。早期型用「護」發動機，後期改用「火星」。',
  ],
  zuiun: [
    '瑞雲水上偵察機',
    '索敵',
    6,
    2,
    7,
    '愛知 E16A 瑞雲是雙座水上機，曾編入航空戰艦伊勢與日向所屬的航空隊。',
  ],
  saiun: [
    '彩雲艦上偵察機',
    '索敵',
    3,
    3,
    10,
    '中島 C6N 彩雲採用緊湊的三座布局。它為航母而設計，量產後多從陸上基地起飛。',
  ],
};
export function primary(id) {
  const s = BY_ID[id];
  if (s.type === 'CV') return '飛行甲板';
  if (s.type === 'BB')
    return (
      { nagato: '三年式 41 cm 主砲', musashi: '九四式 46 cm 主砲', yamato: '九四式 46 cm 主砲' }[id] ||
      '四一式 35.6 cm 主砲'
    );
  if (s.type === 'CL') return s.index < 2 ? '三年式 14 cm 主砲' : '三年式 20.3 cm 主砲';
  return { mutsuki: '三年式 12 cm 主砲', akizuki: '九八式 10 cm 高角砲' }[id] || '三年式 12.7 cm 主砲';
}
function standardGear(id) {
  const s = BY_ID[id];
  if (s.type === 'CV') return ['zero', 'dive', 'kate', 'aa'];
  if (s.type === 'BB') return ['high', 'aa', 'scout'];
  if (s.type === 'DD') return ['aa', 'light', ...(s.index >= 2 ? ['torp'] : [])];
  return s.index < 2 ? ['aa', 'light'] : ['scout', 'torp', 'high', 'aa'];
}

// The workshop unlocks a design for the whole fleet. Its three engineering
// ranks and class restrictions are for the game, not historical specifications.
const workshop = {
  rangefinder: { cost: 32, required: 0, types: ['BB', 'CL', 'DD'], gain: [2, 0, 1] },
  f1m: { cost: 40, required: 0, types: ['BB', 'CL'], gain: [1, 1, 1] },
  compass: { cost: 48, required: 1, types: ['DD', 'CL', 'BB', 'CV'], gain: [1, 0, 2] },
  suisei: { cost: 60, required: 2, types: ['CV'], gain: [2, 1, 0] },
  radar: { cost: 72, required: 4, types: ['DD', 'CL', 'BB', 'CV'], gain: [0, 2, 1] },
  tenzan: { cost: 84, required: 6, types: ['CV'], gain: [2, 0, 1] },
  zuiun: { cost: 96, required: 8, types: ['CL', 'BB'], gain: [1, 0, 2] },
  saiun: { cost: 112, required: 12, types: ['CV'], gain: [0, 1, 2] },
};
const milestones = [0, 3, 7];
const maxRank = milestones.length;
const gate = (key, rank) => workshop[key].required + milestones[rank - 1];
export function choices(id, g) {
  const options = standardGear(id);
  if (g) {
    for (const [key, plan] of Object.entries(workshop)) {
      if (g.research[key] && plan.types.includes(BY_ID[id].type)) options.push(key);
    }
  }
  return options;
}
export function projects(g) {
  return Object.entries(workshop).map(([key, plan]) => {
    const rank = g.research[key] || 0;
    return {
      key,
      cost: rank === maxRank ? 0 : plan.cost * (1 + rank / 2),
      required: gate(key, Math.min(rank + 1, maxRank)),
      rank,
      max: maxRank,
      types: plan.types,
    };
  });
}
export function develop(g, key) {
  const plan = projects(g).find((p) => p.key === key);
  if (!plan || plan.rank >= plan.max || g.cleared < plan.required || g.steel < plan.cost) return false;
  g.steel -= plan.cost;
  g.research[key] = plan.rank + 1;
  g.port.developed++;
  return true;
}
export function gearStats(g, key, rank = g.research[key] || 1) {
  const stats = kit[key].slice(2, 5);
  const plan = workshop[key];
  if (!plan) return stats;
  const improvements = Math.min(maxRank, Math.max(1, rank)) - 1;
  return stats.map((n, i) => n + plan.gain[i] * improvements);
}
const start = ['kongo', 'akagi', 'fubuki', 'kuma'];
export const prizes = [
  'yukikaze',
  'kaga',
  'myoko',
  'haruna',
  'akizuki',
  'soryu',
  'sendai',
  'fuso',
  'mutsuki',
  'takao',
  'hosho',
  'kagero',
  'nagato',
  'mogami',
  'hiryu',
  'shimakaze',
  'tone',
  'shokaku',
  'musashi',
  'yamato',
];
const regions = ['朝霧群島', '潮汐海峽', '遠洋航路', '星夜外海', '歸港航道'];
const lessons = ['先遣巡邏', '空中警戒', '護航演習', '聯合驗收'];
export const zone = (n) => regions[Math.floor(n / 4)] + '・' + lessons[n % 4];
export const orders = [
  ['艦隊齊射', '砲擊', '戰艦與巡洋艦加成'],
  ['航空掩護', '制空', '航母與防空裝備加成'],
  ['機動迴避', '機動', '驅逐艦與偵察機加成'],
];
export const danger = ['對方展開重砲射擊', '對方派出機群', '對方高速接近'];
export const counter = [2, 1, 0];
export const roster = (g) => [...start, ...prizes.filter((id) => Object.hasOwn(g.ships, id))];
export const price = (h) => (h.tune >= 5 ? Infinity : (h.tune + 1) * 55);
export const level = (h) => Math.min(30, 1 + Math.floor(h.xp / 60));
const makeHull = (id) => ({ xp: 0, tune: 0, gear: choices(id)[0] });

// Every prize can be commissioned before its home exercise. Paying early
// gives the player time to train it, but never advances the campaign.
const yard = [
  // Ship, steel cost, number of cleared exercises.
  ['mutsuki', 48, 0],
  ['sendai', 64, 0],
  ['hosho', 72, 0],
  ['yukikaze', 80, 0],
  ['haruna', 100, 0],
  ['kaga', 112, 1],
  ['myoko', 96, 1],
  ['kagero', 88, 2],
  ['akizuki', 104, 2],
  ['soryu', 136, 3],
  ['fuso', 148, 4],
  ['takao', 124, 4],
  ['mogami', 144, 5],
  ['hiryu', 168, 6],
  ['nagato', 188, 7],
  ['shimakaze', 152, 8],
  ['tone', 168, 9],
  ['shokaku', 204, 10],
  ['musashi', 256, 12],
  ['yamato', 320, 14],
].map(([id, cost, required]) => ({ id, cost, required }));
export const designs = (g) => yard.map((p) => ({ ...p, owned: Object.hasOwn(g.ships, p.id) }));
export const compensation = (id) => (yard.find((p) => p.id === id)?.cost || 0) / 2;
export function build(g, id) {
  const plan = yard.find((p) => p.id === id);
  if (!plan || Object.hasOwn(g.ships, id) || g.cleared < plan.required || g.steel < plan.cost) return false;
  g.steel -= plan.cost;
  g.ships[id] = makeHull(id);
  g.built.push(id);
  g.port.built++;
  return true;
}
export function initial() {
  return {
    support: '',
    cleared: 0,
    steel: 120,
    built: [],
    research: {},
    port: restorePort(),
    trip: null,
    industry: restoreIndustry(),
    sea: blankSea(),
    team: [...start],
    ships: Object.fromEntries(start.map((id) => [id, makeHull(id)])),
    sorties: 0,
  };
}
export function load(json) {
  const g = initial();
  try {
    const data = JSON.parse(json);
    const sane = (x, max, fallback = 0) => (Number.isSafeInteger(x) && x >= 0 && x <= max ? x : fallback);
    g.cleared = sane(data.cleared, prizes.length);
    g.trip = restoreTrip(data.trip, g.cleared);
    g.steel = sane(data.steel, 1e10, 120);
    g.sorties = sane(data.sorties, 1e9);
    g.port = restorePort(data.port);
    // Old saves only have campaign prizes. Restore all unlocks before
    // validating the active equipment, team and support selection.
    if (Array.isArray(data.built)) {
      const allowed = new Set(yard.filter((p) => p.required <= g.cleared).map((p) => p.id));
      g.built = [...new Set(data.built.filter((id) => allowed.has(id)))];
    }
    for (const key of Object.keys(workshop)) {
      const rank = sane(data.research?.[key], maxRank);
      if (rank && gate(key, rank) <= g.cleared) g.research[key] = rank;
    }
    const ids = new Set([...start, ...prizes.slice(0, g.cleared), ...g.built]);
    for (const id of ids) {
      const h = data.ships?.[id];
      g.ships[id] = {
        xp: sane(h?.xp, 1e9),
        tune: sane(h?.tune, 5),
        gear: choices(id, g).includes(h?.gear) ? h.gear : standardGear(id)[0],
      };
    }
    if (
      Array.isArray(data.team) &&
      data.team.length === 4 &&
      new Set(data.team).size === 4 &&
      data.team.every((id) => ids.has(id))
    )
      g.team = data.team;
    g.industry = restoreIndustry(data.industry, ids);
    g.sea = restoreSea(data.sea, g);
    if (ids.has(data.support) && !g.team.includes(data.support)) g.support = data.support;
  } catch {}
  return g;
}
export function equip(g, id, key) {
  if (!Object.hasOwn(g.ships, id) || !choices(id, g).includes(key)) return false;
  g.ships[id].gear = key;
  return true;
}
export function refit(g, id) {
  if (!Object.hasOwn(g.ships, id)) return false;
  const h = g.ships[id];
  if (g.steel < price(h)) return false;
  g.steel -= price(h);
  h.tune++;
  return true;
}
export function enlist(g, id, slot) {
  if (!Object.hasOwn(g.ships, id) || !Number.isInteger(slot) || slot < 0 || slot > 3) return false;
  const i = g.team.indexOf(id);
  if (id === g.support) g.support = g.team[slot];
  if (i >= 0) g.team[i] = g.team[slot];
  g.team[slot] = id;
  return true;
}
export const assistance = { DD: '煙幕掩護', CL: '水上偵察', BB: '遠距砲援', CV: '艦載機隊' };
export function dispatch(g, id) {
  if (id !== '' && (!Object.hasOwn(g.ships, id) || g.team.includes(id))) return false;
  g.support = id;
  return true;
}
export function rating(g, id) {
  const { arms, armor, type } = BY_ID[id],
    h = g.ships[id],
    bonus = bonuses(g, id),
    [firepower, guard, recon] = gearStats(g, h.gear);
  return {
    hp: Math.floor(59 + armor * 0.55 + level(h) * 3 + h.tune * 7) + bonus.hp,
    power: Math.floor(12 + arms * 0.125 + level(h) * 1.25 + h.tune * 3 + firepower) + bonus.power,
    guard: guard + bonus.guard,
    recon: recon + bonus.recon,
    type,
  };
}
export function sortie(g, n) {
  if (!Number.isInteger(n) || n < 0 || n > g.cleared || n >= prizes.length) return null;
  const actors = g.team.map((id) => ({ id, ...rating(g, id) }));
  const max = actors.reduce((n, a) => n + a.hp, 0);
  const target = 300 + 34 * n + (n % 4 === 3 ? 76 : 0);
  return {
    support: g.support,
    actors,
    n,
    hp: max,
    max,
    hull: target,
    target,
    round: 1,
    threat: (n + 2) % 3,
    streak: 0,
    last: -1,
    done: false,
  };
}
export function act(g, b, action) {
  if (!b || b.done || !Number.isInteger(action) || !orders[action]) return null;
  const match = counter[b.threat] === action;
  const same = b.last === action;
  const hits = b.actors.map((a, i) => {
    const focus =
      action === 0 ? ['BB', 'CL'].includes(a.type) : action === 1 ? a.type === 'CV' : a.type === 'DD';
    const mod = action === 1 ? a.guard * 2 : action === 2 ? a.recon * 1.8 : 0;
    const force = a.power * (i === 0 ? 1.12 : 1) * (focus ? 1.33 : 1) + mod;
    return Math.round(force * (match ? 1.17 : 1) * (same ? 0.83 : 1));
  });
  const support = b.round === 2 && b.support ? rating(g, b.support) : null;
  const bonus = support
    ? Math.round(support.power * { DD: 0.52, CL: 1.15, BB: 2, CV: 1.55 }[support.type])
    : 0;
  const output = hits.reduce((n, a) => n + a, bonus);
  const guard = b.actors.reduce((n, a) => n + a.guard, 0);
  b.hull = Math.max(0, b.hull - output);
  const cover = support ? { DD: 0.24, CL: 0.69, BB: 1, CV: 0.73 }[support.type] : 1;
  const incoming = b.hull
    ? Math.max(
        8,
        Math.round(
          (93 + b.n * 9 + b.round * 4 - guard * 1.6) * cover * (match ? 0.57 : 1) * (action === 2 ? 0.8 : 1),
        ),
      )
    : 0;
  b.hp = Math.max(0, b.hp - incoming);
  b.streak += Number(match);
  b.last = action;
  const won = !b.hull;
  b.done = won || !b.hp || b.round === 6;
  const result = { hits, output, incoming, match, won, done: b.done, support: support ? b.support : '' };
  if (!b.done) {
    b.threat = (b.threat + 1 + ((b.n + b.round) % 2)) % 3;
    b.round++;
    return result;
  }
  const fresh = won && g.cleared === b.n;
  if (fresh) {
    const id = prizes[b.n];
    g.cleared++;
    if (Object.hasOwn(g.ships, id)) result.compensation = compensation(id);
    else {
      result.prize = id;
      g.ships[id] = makeHull(id);
    }
  }
  const reward = fresh ? 90 + b.n * 8 + (result.compensation || 0) : won ? 42 : 25;
  g.steel += reward;
  g.sorties++;
  const xp = won ? 45 + b.streak * 5 : 24;
  for (const a of b.actors) g.ships[a.id].xp += xp;
  if (b.support) g.ships[b.support].xp += Math.floor(xp / 2);
  return { ...result, xp, reward };
}
