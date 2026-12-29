import { BY_ID } from '../fleet.js';

// Every row is one expansion. The ship's own equipment and steel-only
// maintenance remain separate from these permanent drydock improvements.
const cost = (wood, parts, steel) => ({ wood, parts, steel });
const buildings = {
  beacon: ['引航燈塔', cost(14, 5, 2), cost(24, 14, 12), cost(38, 26, 18)],
  wharf: ['貨運碼頭', cost(16, 6, 4), cost(29, 14, 12), cost(44, 22, 20)],
  mill: ['物資工坊', cost(12, 8, 5), cost(23, 18, 14), cost(38, 24, 24)],
  drydock: ['乾船塢', cost(14, 9, 5), cost(25, 20, 12), cost(40, 29, 24)],
};
const systems = {
  hull: [cost(8, 4, 3), cost(10, 7, 10), cost(14, 11, 16), cost(20, 15, 25)],
  drive: [cost(6, 5, 3), cost(9, 9, 9), cost(12, 13, 15), cost(15, 18, 23)],
  special: [cost(8, 5, 4), cost(10, 9, 12), cost(14, 14, 19), cost(18, 18, 28)],
};
const upgrades = {
  hull: ['水密艙壁', { hp: 9, guard: 1 }],
  drive: ['推進機組', { speed: 2 }],
  BB: ['主砲射控', { power: 4 }],
  CV: ['飛行甲板', { power: 2, guard: 2 }],
  CL: ['水上機彈射器', { power: 1, recon: 3 }],
  DD: ['魚雷指揮所', { power: 2, recon: 2 }],
};
const valid = (n, max = 1e10) => Number.isSafeInteger(n) && n >= 0 && n <= max;
const owned = (g, id) => typeof id === 'string' && Object.hasOwn(BY_ID, id) && Object.hasOwn(g.ships, id);
export function restoreIndustry(data, shipIds = [], now = Date.now()) {
  const levels = {},
    mods = {};
  for (const key of Object.keys(buildings)) {
    const n = data?.levels?.[key];
    levels[key] = valid(n, 3) ? n : 0;
  }
  for (const id of shipIds) {
    if (!Object.hasOwn(BY_ID, id)) continue;
    for (const key of Object.keys(systems)) {
      const n = data?.mods?.[id]?.[key];
      if (n && valid(n, levels.drydock + 1)) (mods[id] ??= {})[key] = n;
    }
  }
  const start = data?.since;
  return {
    wood: valid(data?.wood) ? data.wood : 0,
    parts: valid(data?.parts) ? data.parts : 0,
    levels,
    mods,
    since: levels.mill ? (start && valid(start, now) ? start : now) : 0,
  };
}

export const stock = (g) => cost(g.industry.wood, g.industry.parts, g.steel);
export const capacity = (g) => 45 + g.industry.levels.wharf * 20;
export const modRank = (g, id) =>
  owned(g, id) ? Object.values(g.industry.mods[id] || {}).reduce((n, l) => n + l, 0) : 0;
export function bonuses(g, id) {
  const result = { hp: 0, power: 0, guard: 0, recon: 0, speed: 0 };
  if (!owned(g, id)) return result;
  for (const [key, rank] of Object.entries(g.industry.mods[id] || {})) {
    const [, gain] = upgrades[key === 'special' ? BY_ID[id].type : key];
    for (const [stat, n] of Object.entries(gain)) result[stat] += n * rank;
  }
  return result;
}

// Generate both the visible quote and the actual charge from current state.
export function plans(g, id = '') {
  if (id !== '' && !owned(g, id)) return [];
  const bank = stock(g);
  return Object.keys(id ? systems : buildings).map((key) => {
    const rank = id ? g.industry.mods[id]?.[key] || 0 : g.industry.levels[key];
    const cap = id ? g.industry.levels.drydock + 1 : 3;
    const [name, gain] = id ? upgrades[key === 'special' ? BY_ID[id].type : key] : [buildings[key][0]];
    const price = id ? systems[key][rank] : buildings[key][rank + 1];
    const canBuy = rank < cap && !!price && Object.entries(price).every(([k, n]) => bank[k] >= n);
    return { key, name, rank, cap, gain, price, canBuy };
  });
}
function spend(g, price) {
  g.industry.wood -= price.wood;
  g.industry.parts -= price.parts;
  g.steel -= price.steel;
}
export function remodel(g, id, key) {
  if (!owned(g, id)) return false;
  const plan = plans(g, id).find((p) => p.key === key);
  if (!plan?.canBuy) return false;
  spend(g, plan.price);
  (g.industry.mods[id] ??= {})[key] = plan.rank + 1;
  return true;
}

export const batchSeconds = 120;
export const batchLimit = 30;
const period = batchSeconds * 1000;
export function production(g, now = Date.now()) {
  const { levels, since } = g.industry;
  const elapsed = levels.mill && valid(now, Number.MAX_SAFE_INTEGER) ? Math.max(0, now - since) : 0;
  const batches = Math.min(batchLimit, Math.floor(elapsed / period));
  const remaining =
    !levels.mill || batches === batchLimit ? 0 : Math.ceil((period - (elapsed % period)) / 1000);
  return { batches, amount: batches * levels.mill, remaining };
}
export function collect(g, now = Date.now()) {
  const { amount, batches } = production(g, now);
  if (!amount) return false;
  g.industry.wood += amount;
  g.industry.parts += amount;
  g.steel += amount;
  // Keep the unfinished batch unless the workshop had stopped at capacity.
  g.industry.since = batches === batchLimit ? now : g.industry.since + batches * period;
  return amount;
}
export function expand(g, key, now = Date.now()) {
  const plan = plans(g).find((p) => p.key === key);
  if (!plan?.canBuy || !now || !valid(now, Number.MAX_SAFE_INTEGER)) return false;
  spend(g, plan.price);
  if (key === 'mill') {
    // Settle completed batches at the old rate before changing it.
    if (plan.rank) collect(g, now);
    else g.industry.since = now;
  }
  g.industry.levels[key]++;
  return true;
}
