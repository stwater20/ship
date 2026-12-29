// Arcade balance only. Positions, stats and aircraft are fictional.
export const fleet = [
  { id: 'kongo', name: '金剛', roman: 'KONGŌ', at: 1, perk: '射速提高 15%', rate: 1.15, power: 1, armor: 1 },
  {
    id: 'nagato',
    name: '長門',
    roman: 'NAGATO',
    at: 6,
    perk: '艦體耐久提高 60%',
    rate: 1,
    power: 1,
    armor: 1.6,
  },
  {
    id: 'yamato',
    name: '大和',
    roman: 'YAMATO',
    at: 11,
    perk: '砲擊威力提高 35%，耐久提高 20%',
    rate: 1,
    power: 1.35,
    armor: 1.2,
  },
];
export const types = {
  scout: {
    name: '斥候機',
    life: 1,
    damage: 10,
    loot: 9,
    arrival: 10,
    cycle: 4,
    note: '四軸機群接近後會反覆投彈。',
  },
  dart: {
    name: '疾風機',
    life: 0.73,
    damage: 12,
    loot: 10,
    arrival: 6,
    cycle: 3.6,
    note: '突進速度快，點選可優先攔截。',
  },
  swarm: {
    name: '蜂群機',
    life: 0.54,
    damage: 8,
    loot: 6,
    arrival: 8,
    cycle: 3.4,
    note: '小型機常成對出現，適合用齊射清除。',
  },
  armor: {
    name: '重甲機',
    life: 2.48,
    damage: 26,
    loot: 23,
    arrival: 12,
    cycle: 4.8,
    note: '外殼厚重，提升高射砲威力更有效。',
  },
  manta: {
    name: '夜翼機',
    life: 1.6,
    damage: 17,
    loot: 18,
    arrival: 8,
    cycle: 3.1,
    note: '橫向迂迴的飛翼機，接近後攻勢密集。',
  },
  boss: {
    name: '空中母艦',
    life: 8,
    damage: 37,
    loot: 100,
    arrival: 12,
    cycle: 4.5,
    note: '每五關出現，會連續發動重擊。',
  },
};
export const gear = [
  { id: 'gun', name: '高射砲', label: '威力', base: 40, cap: 200 },
  { id: 'loader', name: '裝填機', label: '每秒', base: 50, cap: 32 },
  { id: 'radar', name: '火控雷達', label: '暴擊', base: 60, cap: 19 },
  { id: 'armor', name: '裝甲帶', label: '耐久', base: 45, cap: 160 },
];
export const zones = [
  '晨曦海峽',
  '潮汐群島',
  '蒼藍外海',
  '霞光水道',
  '落日防線',
  '珊瑚灣',
  '風暴前線',
  '北境海岬',
  '暮色海溝',
  '星火要塞',
];
export function zone(stage) {
  return zones[(stage - 1) % zones.length];
}
export const limit = 8 * 3600;
export const burstCooldown = 24;
export const SAVE_KEY = 'ship.skyguard.v1';
export const maxStage = 100;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const num = (v, lo, hi, fallback = lo) => (Number.isFinite(v) ? clamp(Math.trunc(v), lo, hi) : fallback);
export const cost = (g, i) =>
  g.levels[i] >= gear[i].cap ? Infinity : Math.round(gear[i].base * 1.3 ** (g.levels[i] - 1));
export const ratePerMin = (g) => Math.round(12 * (1 + 0.2 * (g.best - 1)) * 1.053 ** (g.best - 1));
export function stats(g, up = -1) {
  const [gun, load, radar, plate] = g.levels.map((v, i) => v + (up === i ? 1 : 0));
  const ship = fleet[g.ship];
  return {
    power: Math.round(10 * 1.24 ** (gun - 1) * ship.power),
    rate: 2 * (1 + 0.14 * (load - 1)) * ship.rate,
    crit: 0.05 * radar,
    hp: Math.round(180 * 1.22 ** (plate - 1) * ship.armor),
  };
}
export function plan(stage) {
  const sequence = [
    'scout',
    'dart',
    'armor',
    'scout',
    'dart',
    'scout',
    'scout',
    'dart',
    'scout',
    'scout',
    'dart',
    'scout',
  ];
  if (stage >= 2) sequence.splice(3, 1, 'swarm', 'swarm');
  if (stage >= 3) sequence.splice(6, 1, 'armor');
  if (stage >= 4) sequence.splice(8, 1, 'manta');
  if (stage % 5 === 0) sequence.splice(7, 1, 'boss');
  if (stage > 5)
    sequence.splice(
      5,
      0,
      ...['manta', 'swarm', 'swarm', 'armor', 'dart', 'scout'].slice(0, Math.min(6, Math.floor(stage / 4))),
    );
  const extra = ['swarm', 'swarm', 'dart', 'scout', 'manta', 'scout', 'armor', 'dart'];
  for (let i = 0; i < Math.min(28, Math.floor(stage * 0.8)); i++)
    sequence.push(extra[(i + stage) % extra.length]);
  if (stage % 3 === 2) sequence.unshift(sequence.pop());
  return sequence;
}
function random(g) {
  g.seed = (Math.imul(1664525, g.seed) + 1013904223) >>> 0;
  return g.seed / 4294967296;
}
function launch(g, progress = 0) {
  const kind = g.order[g.sent++],
    type = types[kind];
  // Fire rate and critical chance grow fastest in the middle chapters.
  // Keep mechanical upgrades visible before the final endurance stages.
  const scale = 1 + 2.35 * Math.sin((Math.PI * Math.min(70, g.stage - 1)) / 70) ** 1.15;
  const max = Math.round(34 * type.life * scale * 1.144 ** (g.stage - 1));
  const id = ++g.next;
  // Stagger the approach so newly arriving drones don't all use one lane.
  let lane = (g.sent * 3 + 1) % 5;
  const taken = new Set(g.enemies.map((e) => e.lane));
  for (let n = 0; n < 5 && taken.has(lane); n++) lane = (lane + 1) % 5;
  const e = {
    id,
    kind,
    max,
    hp: max,
    lane,
    age: progress * type.arrival,
    attack: 0,
    phase: random(g) * 6.28,
  };
  g.enemies.push(e);
  return e;
}
export function newGame() {
  const g = {
    version: 1,
    stage: 1,
    best: 1,
    ship: 0,
    levels: [1, 1, 1, 1],
    coins: 80,
    kills: 0,
    auto: false,
    speed: 1,
    sound: false,
    time: 0,
    next: 0,
    seed: 377,
    cd: 0,
    boost: 0,
    events: [],
    phase: 'fight',
    left: 0,
    done: 0,
    sent: 0,
    spawn: 0,
    shot: 0,
    manual: 0,
    focus: 0,
    enemies: [],
  };
  start(g);
  return g;
}
function start(g) {
  g.order = plan(g.stage);
  g.hp = stats(g).hp;
  g.sent = g.done = g.focus = 0;
  g.left = g.boost = g.shot = g.manual = 0;
  g.enemies = [];
  g.phase = 'fight';
  launch(g, 0.73);
  launch(g, 0.51);
  launch(g, 0.34);
  launch(g, 0.13);
  g.spawn = 1.65;
}
function post(g, event) {
  g.events.push(event);
}
export function upgrade(g, i) {
  if (!gear[i] || cost(g, i) > g.coins || g.levels[i] >= gear[i].cap) return false;
  const before = stats(g).hp;
  g.coins -= cost(g, i);
  g.levels[i]++;
  if (g.hp > 0) g.hp += stats(g).hp - before;
  post(g, { type: 'upgrade', index: i });
  return true;
}
export function changeShip(g, i) {
  if (!fleet[i] || g.best < fleet[i].at || i === g.ship) return false;
  const ratio = g.hp / stats(g).hp;
  g.ship = i;
  g.hp = ratio > 0 ? Math.max(1, Math.round(stats(g).hp * ratio)) : 0;
  post(g, { type: 'ship' });
  return true;
}
function hit(g, e, power, special = false) {
  if (!e || e.hp <= 0) return;
  const dmg = Math.round(power);
  e.hp = Math.max(0, e.hp - dmg);
  const shot = { type: 'shot', target: { ...e }, dmg, special };
  if (!e.hp) {
    g.kills++;
    g.done++;
    shot.loot = Math.round(types[e.kind].loot * 1.1 ** (g.stage - 1));
    g.coins += shot.loot;
    if (g.focus === e.id) g.focus = 0;
    g.enemies.splice(g.enemies.indexOf(e), 1);
  }
  post(g, shot);
}
export function focus(g, id) {
  const e = g.enemies.find((d) => d.id === id);
  if (g.phase !== 'fight' || !e) return false;
  g.focus = id;
  if (g.manual <= 0) {
    g.manual = 0.32;
    hit(g, e, stats(g).power);
  }
  return true;
}
export function barrage(g) {
  if (g.phase !== 'fight' || g.cd > 0 || !g.enemies.length) return false;
  g.cd = burstCooldown;
  g.boost = 5;
  const power = stats(g).power;
  post(g, { type: 'burst' });
  for (const e of [...g.enemies]) hit(g, e, power * 3, true);
  return true;
}
function autoBuy(g) {
  const priority = [1, 1.38, 1.75, 1.48];
  const order = [0, 1, 2, 3].sort((a, b) => cost(g, a) * priority[a] - cost(g, b) * priority[b]);
  if (cost(g, order[0]) <= g.coins) upgrade(g, order[0]);
}
function complete(g) {
  const bonus = Math.round(40 * 1.1 ** (g.stage - 1)) * (g.stage % 5 === 0 ? 3 : 1);
  g.coins += bonus;
  g.best = Math.max(g.best, Math.min(maxStage, g.stage + 1));
  g.phase = g.stage >= maxStage ? 'won' : 'clear';
  g.left = g.phase === 'won' ? 0 : 2.6;
  post(g, { type: g.phase, bonus, unlock: fleet.find((s) => s.at === g.stage + 1) });
}
export function advance(g, dt) {
  g.time += dt;
  g.cd = Math.max(0, g.cd - dt);
  g.manual = Math.max(0, g.manual - dt);
  g.boost = Math.max(0, g.boost - dt);
  if (g.auto && g.phase !== 'won') autoBuy(g);
  if (g.phase !== 'fight') {
    if (g.phase === 'won') return;
    g.left = Math.max(0, g.left - dt);
    if (!g.left) {
      if (g.phase === 'clear') g.stage++;
      start(g);
      post(g, { type: 'start' });
    }
    return;
  }
  if (g.done === g.order.length) {
    complete(g);
    return;
  }
  g.spawn -= dt * (g.enemies.length < 2 ? 5 : g.enemies.length === 2 ? 3 : 1);
  if (g.spawn <= 0 && g.sent < g.order.length && g.enemies.length < 7) {
    const e = launch(g);
    g.spawn = e.kind === 'swarm' ? 0.46 : Math.max(1.14, 1.63 - 0.021 * g.stage);
    if (e.kind === 'boss') post(g, { type: 'boss' });
  }
  const s = stats(g);
  for (const e of g.enemies) {
    const kind = types[e.kind];
    e.age += dt;
    e.attack = Math.max(0, e.attack - dt);
    if (e.age >= kind.arrival && e.attack <= 0) {
      const dmg = Math.round(kind.damage * 1.106 ** (g.stage - 1));
      e.attack = kind.cycle;
      g.hp = Math.max(0, g.hp - dmg);
      post(g, { type: 'attack', target: { ...e }, dmg });
      if (!g.hp) {
        g.phase = 'repair';
        g.left = 4;
        if (!g.done) g.coins += Math.round(12 * 1.1 ** (g.stage - 1));
        post(g, { type: 'repair' });
        return;
      }
    }
  }
  g.shot = Math.max(0, g.shot - dt);
  if (g.shot <= 0 && g.enemies.length) {
    const eta = (e) => Math.max(0, types[e.kind].arrival - e.age) + e.attack;
    const e =
      g.enemies.find((e) => e.id === g.focus) || g.enemies.reduce((a, b) => (eta(b) < eta(a) ? b : a));
    g.shot = 1 / (s.rate * (g.boost > 0 ? 2 : 1));
    const crit = random(g) < s.crit;
    hit(g, e, s.power * (crit ? 2 : 1), crit);
  }
  if (g.done === g.order.length) complete(g);
}
export function replay(g) {
  if (g.phase !== 'won') return false;
  g.stage = 1;
  start(g);
  return true;
}
export function snapshot(g, now) {
  const { events, order, ...saved } = g;
  return JSON.stringify({ ...saved, stamp: now });
}
function validEnemies(data, g) {
  return (
    Array.isArray(data.enemies) &&
    data.enemies.length === g.sent - g.done &&
    data.enemies.length <= 7 &&
    data.enemies.every(
      (e) =>
        e &&
        Object.hasOwn(types, e.kind) &&
        Number.isSafeInteger(e.id) &&
        e.id > 0 &&
        e.id <= g.next &&
        [e.lane, e.age, e.attack, e.phase, e.hp, e.max].every(Number.isFinite) &&
        e.lane >= 0 &&
        e.lane < 5 &&
        e.hp > 0 &&
        e.hp <= e.max &&
        e.age >= 0,
    )
  );
}
export function restore(json, now) {
  const g = newGame();
  let data;
  try {
    data = JSON.parse(json);
  } catch {}
  if (data?.version !== 1 || !Array.isArray(data.levels) || data.levels.length !== 4)
    return { g, offline: 0, seconds: 0 };
  g.levels = gear.map((item, i) => num(data.levels[i], 1, item.cap));
  g.best = num(data.best, 1, maxStage);
  g.stage = num(data.stage, 1, g.best);
  g.ship = fleet[num(data.ship, 0, 2)].at <= g.best ? num(data.ship, 0, 2) : 0;
  g.coins = num(data.coins, 0, Number.MAX_SAFE_INTEGER, 80);
  g.kills = num(data.kills, 0, Number.MAX_SAFE_INTEGER);
  g.speed = [1, 2, 3].includes(data.speed) ? data.speed : 1;
  g.sound = data.sound === true;
  g.auto = data.auto === true;
  start(g);
  g.done = num(data.done, 0, g.order.length);
  g.sent = num(data.sent, g.done, g.order.length);
  g.next = num(data.next, 0, Number.MAX_SAFE_INTEGER);
  if (validEnemies(data, g)) {
    g.enemies = data.enemies;
    g.phase = ['repair', 'clear', 'won'].includes(data.phase) ? data.phase : 'fight';
    g.hp = num(data.hp, g.phase === 'repair' ? 0 : 1, stats(g).hp);
    g.seed = num(data.seed, 0, 4294967295);
    g.focus = num(data.focus, 0, g.next);
    for (const [key, maximum] of Object.entries({
      left: 4,
      shot: 1,
      spawn: 2,
      manual: 0.32,
      boost: 5,
      cd: burstCooldown,
      time: 1e10,
    })) {
      g[key] = Number.isFinite(data[key]) ? clamp(data[key], 0, maximum) : 0;
    }
  } else start(g);
  const seconds = num((now - data.stamp) / 1000, 0, limit);
  const offline = seconds >= 60 ? Math.floor((ratePerMin(g) * seconds) / 60) : 0;
  g.coins += offline;
  return { g, offline, seconds };
}
