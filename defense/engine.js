// Arcade balance only. Positions, stats and aircraft are fictional.
// Indices 0–2 belong to the original save format. Sort only in the fleet UI.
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
  {
    id: 'fuso',
    name: '扶桑',
    roman: 'FUSŌ',
    at: 3,
    perk: '暴擊時再擊中一架敵機',
    rate: 1,
    power: 1.06,
    armor: 1.15,
  },
  {
    id: 'haruna',
    name: '榛名',
    roman: 'HARUNA',
    at: 8,
    perk: '射速提高 30%，免疫干擾',
    rate: 1.3,
    power: 1,
    armor: 1,
  },
  {
    id: 'musashi',
    name: '武藏',
    roman: 'MUSASHI',
    at: 13,
    perk: '威力提高 20%，擊落時修復 2%',
    rate: 1,
    power: 1.2,
    armor: 1.44,
  },
  {
    id: 'ddg173',
    name: '金剛',
    roman: 'DDG-173',
    at: 16,
    perk: '三重攔截，射速提高 20%',
    rate: 1.2,
    power: 1.04,
    armor: 1.12,
    vls: 3,
    info: 'kongou',
  },
  {
    id: 'atago',
    name: '愛宕',
    roman: 'DDG-177',
    at: 26,
    perk: '四重攔截，耐久提高 60%',
    rate: 1.1,
    power: 1.12,
    armor: 1.6,
    vls: 4,
    info: 'atago',
  },
  {
    id: 'maya',
    name: '摩耶',
    roman: 'DDG-179',
    at: 41,
    perk: '五重攔截，飛彈貫穿護盾',
    rate: 1.15,
    power: 1.16,
    armor: 1.32,
    vls: 5,
    info: 'maya',
  },
];
export const types = {
  fighter: {
    name: '螺旋槳戰鬥機',
    life: 0.92,
    damage: 14,
    loot: 13,
    arrival: 7,
    cycle: 3.7,
    note: '二戰風格的單發戰鬥機，快速掠過甲板。',
  },
  bomber: {
    name: '雙發轟炸機',
    life: 2.12,
    damage: 32,
    loot: 27,
    arrival: 11,
    cycle: 4.7,
    note: '機身大、速度慢，主砲與防空砲都能迎擊。',
  },
  boat: {
    name: '高速無人艇',
    life: 1.55,
    damage: 18,
    loot: 20,
    arrival: 9,
    cycle: 4,
    water: true,
    note: '從水面逼近，主砲和副砲會優先迎擊。',
  },
  sub: {
    name: '無人潛航器',
    life: 2.1,
    damage: 24,
    loot: 27,
    arrival: 12,
    cycle: 4.5,
    water: true,
    note: '水下單位。藍色聲納圈會顯示位置，由反潛裝備和艦載機追擊。',
  },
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
  warden: {
    name: '護盾機',
    life: 1.3,
    damage: 14,
    loot: 20,
    arrival: 10,
    cycle: 4,
    shield: 0.66,
    note: '藍色護盾每 6 秒恢復，集中火力趁空檔擊落。',
  },
  medic: {
    name: '修復機',
    life: 1,
    damage: 6,
    loot: 16,
    arrival: 12,
    cycle: 5,
    note: '每 3 秒為一架受傷的友機修復耐久。',
  },
  splitter: {
    name: '分裂機',
    life: 1.15,
    damage: 12,
    loot: 14,
    arrival: 9,
    cycle: 4,
    note: '擊破機殼後，兩架蜂群機會接著出現。',
  },
  jammer: {
    name: '干擾機',
    life: 1.15,
    damage: 9,
    loot: 21,
    arrival: 9,
    cycle: 3.8,
    note: '紫色脈衝會降低 30% 自動砲擊射速，點選它可優先集火。',
  },
  boss: {
    boss: true,
    name: '空中母艦',
    life: 8,
    damage: 37,
    loot: 100,
    arrival: 12,
    cycle: 4.5,
    note: '第 5、15、25 關等，會連續發動重擊。',
  },
  leviathan: {
    name: '利維坦要塞',
    boss: true,
    life: 9,
    damage: 42,
    loot: 155,
    arrival: 13,
    cycle: 4.8,
    shield: 0.22,
    note: '每 10 關出現的空中要塞。趁護盾消失時發動必殺技。',
  },
};
export const gear = [
  { id: 'gun', name: '防空砲', label: '威力', base: 40, cap: 200 },
  { id: 'loader', name: '裝填機', label: '每秒', base: 50, cap: 32 },
  { id: 'radar', name: '火控雷達', label: '暴擊', base: 60, cap: 19 },
  { id: 'armor', name: '裝甲帶', label: '耐久', base: 45, cap: 160 },
  { id: 'main', name: '主砲', label: '威力', base: 50, cap: 200 },
  { id: 'secondary', name: '副砲', label: '威力', base: 38, cap: 200 },
  { id: 'sub', name: '反潛', label: '威力', base: 42, cap: 200 },
  { id: 'helo', name: '艦載機', label: '威力', base: 45, cap: 200 },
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
  const [gun, load, radar, plate, main, secondary, sub, aircraft] = g.levels.map(
    (v, i) => v + (up === i ? 1 : 0),
  );
  const ship = fleet[g.ship];
  return {
    main: Math.round(51 * 1.24 ** (main - 1) * ship.power),
    secondary: Math.round(13 * 1.24 ** (secondary - 1) * ship.power),
    sub: Math.round(42 * 1.24 ** (sub - 1)),
    aircraft: Math.round(37 * 1.24 ** (aircraft - 1)),
    power: Math.round(10 * 1.24 ** (gun - 1) * ship.power),
    rate: 2 * (1 + 0.14 * (load - 1)) * ship.rate,
    crit: 0.05 * radar,
    vlsDelay: ship.vls ? +(6.4 - 0.18 * radar).toFixed(2) : 0,
    vlsPower: ship.vls ? 2.15 + radar * 0.1 : 0,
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
  if (stage >= 2) sequence[5] = 'warden';
  if (stage >= 3) sequence[9] = 'splitter';
  if (stage >= 4) sequence[1] = 'medic';
  if (stage >= 6) sequence[4] = 'jammer';
  if (stage % 5 === 0) sequence[7] = stage % 10 ? 'boss' : 'leviathan';
  if (stage > 5)
    sequence.splice(
      5,
      0,
      ...['manta', 'swarm', 'swarm', 'armor', 'dart', 'scout'].slice(0, Math.min(6, Math.floor(stage / 4))),
    );
  const extra = ['swarm', 'swarm', 'dart', 'scout', 'manta', 'scout', 'armor', 'dart'];
  for (let i = 0; i < Math.min(28, Math.floor(stage * 0.8)); i++)
    sequence.push(extra[(i + stage) % extra.length]);
  if (stage >= 9) {
    const support = ['warden', 'medic', 'jammer'];
    for (let k = 20; k < sequence.length; k += 5) sequence[k] = support[(stage + k) % 3];
  }
  sequence[0] = 'fighter';
  sequence[2] = 'bomber';
  sequence[3] = 'boat';
  sequence[6] = 'sub';
  if (stage >= 5) {
    const extra = ['fighter', 'sub', 'bomber', 'boat'];
    for (let i = 14; i < sequence.length; i += 3) sequence[i] = extra[(stage + i) % 4];
  }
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
  if (type.shield) {
    e.shield = Math.ceil(max * type.shield);
    e.pulse = 6;
  }
  if (kind === 'medic') e.pulse = 1.5;
  g.enemies.push(e);
  return e;
}
export function newGame() {
  const g = {
    version: 1,
    stage: 1,
    best: 1,
    ship: 0,
    levels: gear.map(() => 1),
    view: 'orbit',
    escort: -1,
    role: 'fire',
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
// A separate practice wave. Calling code retains the campaign while the player tries a ship.
export function trialGame(ship = fleet.findIndex((s) => s.id === 'maya')) {
  const g = newGame();
  Object.assign(g, {
    trial: true,
    ship,
    stage: 20,
    best: 20,
    levels: [14, 10, 9, 11, 14, 14, 14, 14],
    escort: 2,
    coins: 5000,
  });
  start(g);
  return g;
}
function start(g) {
  g.order = g.trial
    ? [
        'warden',
        'medic',
        'boat',
        'jammer',
        'sub',
        'splitter',
        'manta',
        'leviathan',
        'fighter',
        'sub',
        'bomber',
        'armor',
        ...plan(9)
          .slice(0, 10)
          .filter((k) => k !== 'splitter'),
      ]
    : plan(g.stage);
  g.splitAt = 0;
  g.vls = 0.85;
  g.main = 1.48;
  g.secondary = 0.68;
  g.sub = 1.9;
  g.aircraft = 3.3;
  g.support = 5;
  g.launched = 0;
  g.hp = stats(g).hp;
  g.sent = g.done = g.focus = 0;
  g.left = g.boost = g.shot = g.manual = 0;
  g.enemies = [];
  g.phase = 'fight';
  launch(g, 0.73);
  launch(g, 0.51);
  launch(g, 0.34);
  launch(g, 0.13);
  if (g.trial) launch(g, 0.06);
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
  if (g.trial || !fleet[i] || g.best < fleet[i].at || i === g.ship) return false;
  const ratio = g.hp / stats(g).hp;
  if (g.escort === i) g.escort = g.ship;
  g.ship = i;
  g.hp = ratio > 0 ? Math.max(1, Math.round(stats(g).hp * ratio)) : 0;
  post(g, { type: 'ship' });
  return true;
}
export function assignEscort(g, index, role) {
  if (
    g.trial ||
    !['fire', 'repair'].includes(role) ||
    (index !== -1 && (!fleet[index] || index === g.ship || g.best < fleet[index].at))
  )
    return false;
  g.escort = index;
  g.role = role;
  post(g, { type: 'ship' });
  return true;
}
function split(g, index) {
  g.splitAt = index;
  g.order.splice(index, 0, 'swarm', 'swarm');
}
export const jammed = (g) => fleet[g.ship].id !== 'haruna' && g.enemies.some((d) => d.kind === 'jammer');
function hit(g, e, power, special = false, missile = -1, weapon = 'gun') {
  if (!e || e.hp <= 0) return;
  const dmg = Math.round(power);
  const through = missile >= 0 && fleet[g.ship].id === 'maya';
  const absorbed = through ? 0 : Math.min(e.shield || 0, dmg);
  if (absorbed) e.shield -= absorbed;
  e.hp = Math.max(0, e.hp - dmg + absorbed);
  const shot = { type: 'shot', target: { ...e }, dmg, special, missile, absorbed, weapon };
  if (!e.hp) {
    g.kills++;
    g.done++;
    shot.loot = Math.round(types[e.kind].loot * 1.1 ** (g.stage - 1));
    g.coins += shot.loot;
    if (fleet[g.ship].id === 'musashi') {
      const max = stats(g).hp;
      g.hp = Math.min(max, g.hp + Math.ceil(max * 0.02));
    }
    if (g.focus === e.id) g.focus = 0;
    g.enemies.splice(g.enemies.indexOf(e), 1);
    if (e.kind === 'splitter') {
      split(g, g.sent);
      g.spawn = 0.14;
    }
  }
  post(g, shot);
}
export function focus(g, id) {
  const e = g.enemies.find((d) => d.id === id);
  if (g.phase !== 'fight' || !e) return false;
  g.focus = id;
  if (g.manual <= 0) {
    g.manual = 0.32;
    const s = stats(g);
    if (e.kind === 'sub') hit(g, e, s.sub * 0.4, false, -1, 'sub');
    else if (e.kind === 'boat') hit(g, e, s.secondary, false, -1, 'secondary');
    else hit(g, e, s.power);
  }
  return true;
}
export function barrage(g) {
  if (g.phase !== 'fight' || g.cd > 0 || !g.enemies.length) return false;
  g.cd = burstCooldown;
  g.boost = 5;
  const power = stats(g).power;
  post(g, { type: 'burst' });
  const modern = !!fleet[g.ship].vls;
  for (const [i, e] of [...g.enemies].entries()) {
    if (e.kind === 'sub') hit(g, e, stats(g).sub * 2, true, -1, 'sub');
    else hit(g, e, power * (modern ? 4 : 3), true, modern ? i : -1, 'main');
  }
  if (modern) g.vls = stats(g).vlsDelay;
  return true;
}
function autoBuy(g) {
  const priority = [1, 1.36, 1.68, 1.45, 1.64, 1.72, 2.5, 2.7];
  const order = gear.map((_, i) => i).sort((a, b) => cost(g, a) * priority[a] - cost(g, b) * priority[b]);
  if (cost(g, order[0]) <= g.coins) upgrade(g, order[0]);
}
function complete(g) {
  if (g.trial) {
    g.phase = 'finished';
    post(g, { type: 'finished' });
    return;
  }
  const bonus = Math.round(40 * 1.1 ** (g.stage - 1)) * (g.stage % 5 === 0 ? 3 : 1);
  g.coins += bonus;
  g.best = Math.max(g.best, Math.min(maxStage, g.stage + 1));
  g.phase = g.stage >= maxStage ? 'won' : 'clear';
  g.left = g.phase === 'won' ? 0 : 2.6;
  post(g, { type: g.phase, bonus, unlock: fleet.find((s) => s.at === g.stage + 1) });
}
// Independent cooldowns let each battery work on a different threat in the same frame.
function batteries(g, dt, s) {
  const tempo = (g.boost ? 2 : 1) * (jammed(g) ? 0.7 : 1);
  for (const key of ['main', 'secondary', 'sub', 'aircraft', 'support'])
    g[key] = Math.max(0, g[key] - dt * (key === 'main' || key === 'secondary' ? tempo : 1));
  g.launched = Math.min(1, g.launched + dt / 2.25);
  const focus = g.enemies.find((e) => e.id === g.focus);
  const heavy = (e) => e.kind === 'boat' || e.kind === 'bomber' || e.kind === 'armor' || types[e.kind].boss;
  if (!g.main) {
    const target = focus && heavy(focus) ? focus : g.enemies.find(heavy);
    if (target) {
      hit(g, target, s.main, true, -1, 'main');
      g.main = 3.85;
    }
  }
  if (!g.secondary) {
    const target = g.enemies.find((e) => e.kind === 'boat') || g.enemies.find((e) => e.kind !== 'sub');
    if (target) {
      hit(g, target, s.secondary, false, -1, 'secondary');
      g.secondary = 1.17;
    }
  }
  for (const key of ['sub', 'aircraft']) {
    if (g[key]) continue;
    const target =
      g.enemies.find((e) => e.kind === 'sub') ||
      (key === 'aircraft' && g.enemies.find((e) => e.kind === 'boat'));
    if (target) {
      hit(g, target, s[key], false, -1, key);
      g[key] = (key === 'sub' ? 3.3 : 4.8) / (1 + 0.096 * (g.levels[1] - 1));
    }
  }
  if (g.escort >= 0 && !g.support) {
    const wing = fleet[g.escort];
    if (g.role === 'repair') {
      if (g.hp < s.hp) {
        const amount = Math.min(s.hp - g.hp, Math.ceil(s.hp * 0.12 * wing.armor));
        g.hp += amount;
        g.support = 13;
        post(g, { type: 'supply', amount });
      }
    } else {
      const targets = g.enemies.filter((e) => e.kind !== 'sub').slice(0, wing.vls || 3);
      if (targets.length) {
        g.support = 8 / wing.rate;
        for (const e of targets) hit(g, e, s.secondary * 2.2 * wing.power, true, -1, 'escort');
      }
    }
  }
}
export function advance(g, dt) {
  g.time += dt;
  g.cd = Math.max(0, g.cd - dt);
  g.manual = Math.max(0, g.manual - dt);
  g.boost = Math.max(0, g.boost - dt);
  if (g.phase === 'finished') return;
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
    if (types[e.kind].boss) post(g, { type: 'boss', kind: e.kind });
  }
  const s = stats(g);
  for (const e of g.enemies) {
    const kind = types[e.kind];
    e.age += dt;
    if (e.pulse !== undefined && (e.pulse -= dt) <= 0) {
      if (kind.shield) {
        e.shield = Math.ceil(e.max * kind.shield);
        e.pulse = 6;
      } else {
        const ally = g.enemies
          .filter((a) => a !== e && a.hp < a.max)
          .sort((a, b) => a.hp / a.max - b.hp / b.max)[0];
        if (ally) {
          ally.hp = Math.min(ally.max, ally.hp + Math.ceil(ally.max * 0.115));
          post(g, { type: 'heal', from: { ...e }, target: { ...ally } });
        }
        e.pulse = 3;
      }
    }
    e.attack = Math.max(0, e.attack - dt);
    if (e.age >= kind.arrival && e.attack <= 0) {
      const dmg = Math.round(kind.damage * 1.106 ** (g.stage - 1));
      e.attack = kind.cycle;
      g.hp = Math.max(0, g.hp - dmg);
      post(g, { type: 'attack', target: { ...e }, dmg });
      if (!g.hp) {
        if (g.trial) {
          g.phase = 'finished';
          post(g, { type: 'finished' });
          return;
        }
        g.phase = 'repair';
        g.left = 4;
        if (!g.done) g.coins += Math.round(12 * 1.1 ** (g.stage - 1));
        post(g, { type: 'repair' });
        return;
      }
    }
  }
  batteries(g, dt, s);
  const ship = fleet[g.ship];
  g.vls = Math.max(0, g.vls - dt);
  if (ship.vls && !g.vls && g.enemies.some((e) => e.kind !== 'sub')) {
    g.vls = s.vlsDelay;
    const targets = g.enemies
      .filter((e) => e.kind !== 'sub')
      .sort((a, b) => Number(b.id === g.focus) - Number(a.id === g.focus));
    targets.slice(0, ship.vls).forEach((e, i) => hit(g, e, s.power * s.vlsPower, false, i));
  }
  g.shot = Math.max(0, g.shot - dt);
  const air = g.shot <= 0 ? g.enemies.filter((e) => !types[e.kind].water) : null;
  if (air?.length) {
    const eta = (e) => Math.max(0, types[e.kind].arrival - e.age) + e.attack;
    const e = air.find((e) => e.id === g.focus) || air.reduce((a, b) => (eta(b) < eta(a) ? b : a));
    g.shot = 1 / (s.rate * (g.boost > 0 ? 2 : 1) * (jammed(g) ? 0.7 : 1));
    const crit = random(g) < s.crit;
    hit(g, e, s.power * (crit ? 2 : 1), crit);
    if (crit && ship.id === 'fuso')
      hit(
        g,
        air.find((d) => d !== e),
        s.power,
      );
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
  if (g.trial) throw new Error('Practice waves cannot replace the campaign');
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
        (!types[e.kind].shield ||
          (Number.isFinite(e.shield) &&
            e.shield >= 0 &&
            e.shield <= Math.ceil(e.max * types[e.kind].shield))) &&
        (e.pulse === undefined || Number.isFinite(e.pulse)) &&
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
  if (data?.version !== 1 || !Array.isArray(data.levels) || ![4, gear.length].includes(data.levels.length))
    return { g, offline: 0, seconds: 0 };
  g.levels = gear.map((item, i) =>
    num(data.levels[i], 1, item.cap, i >= 4 ? num(data.levels[0], 1, item.cap) : 1),
  );
  g.best = num(data.best, 1, maxStage);
  g.stage = num(data.stage, 1, g.best);
  const ship = num(data.ship, 0, fleet.length - 1);
  g.ship = fleet[ship].at <= g.best ? ship : 0;
  g.view = data.view === 'side' ? 'side' : 'orbit';
  const escort = num(data.escort, -1, fleet.length - 1);
  g.escort = escort !== g.ship && fleet[escort]?.at <= g.best ? escort : -1;
  g.role = data.role === 'repair' ? 'repair' : 'fire';
  g.coins = num(data.coins, 0, Number.MAX_SAFE_INTEGER, 80);
  g.kills = num(data.kills, 0, Number.MAX_SAFE_INTEGER);
  g.speed = [1, 2, 3].includes(data.speed) ? data.speed : 1;
  g.sound = data.sound === true;
  g.auto = data.auto === true;
  start(g);
  if (
    Number.isInteger(data.splitAt) &&
    data.splitAt > 0 &&
    data.splitAt <= g.order.length &&
    g.order.slice(0, data.splitAt).includes('splitter')
  )
    split(g, data.splitAt);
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
      vls: 6.4,
      main: 4,
      secondary: 2,
      sub: 4,
      aircraft: 5,
      support: 13,
      launched: 1,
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
