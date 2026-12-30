import { canCounter, counterWindow, playerStrike, quickShot, reinforce } from './counter.js';
import {
  SKILLS,
  attackFlags,
  distance,
  dodger,
  helm,
  isBroadside,
  landfall,
  mainWeapons,
  position,
  tick,
  world,
} from './duel.js';
import { returnTime, updateLaunch } from './carrier-flight.js';
import { advanceBoat } from './physics.js';
import { isletSD } from './archipelago.js';

// Two adjacent sailing lanes through the fictional archipelago. Start,
// heading in degrees, enemy reload and frequency of the heavier attacks.
const scenarios = [
  [0, 850, 100, 4.6, 7],
  [-900, 950, -160, 4.2, 6],
  [1190, 1299, -150, 3.8, 5],
  [1000, 750, -85, 3.4, 4],
];

function hull(at, yaw) {
  return {
    ...at,
    yaw,
    y: 0,
    vy: 0,
    vx: 0,
    vz: 0,
    speed: 0,
    vF: 0,
    yawRate: 0,
    steer: 0,
    throttle: 0,
    nitro: 1,
    boosting: false,
    pitch: 0,
    roll: 0,
    rollKick: 0,
  };
}

function vessel(id, spec, boat, targetId, cooldown) {
  return {
    id,
    spec,
    boat,
    targetId,
    cooldown,
    hp: 100,
    maxHP: 100,
    dodge: dodger(),
    volleys: 0,
    threats: 0,
  };
}

function incoming(shots, targetId) {
  let next = null;
  for (const shot of shots) {
    if (shot.targetId !== targetId || shot.cover) continue;
    if (!next || shot.duration - shot.age < next.duration - next.age) next = shot;
  }
  return next;
}

function evade(actor, threat, stage) {
  if (!threat) return false;
  const beat = threat.beat;
  const left = threat.duration - threat.age;
  if (actor.id === 'player') {
    if (beat % 7 === 4) return left <= 0.19;
    return left <= 0.32 && (beat % 3 === 1 || !!threat.special);
  }
  const period = actor.id === 'ally' ? 5 : 8 - stage;
  return beat % period === 2 && left <= 0.32;
}

function flags(shot) {
  const { sourceId, targetId, side } = shot;
  return { sourceId, targetId, side, ...attackFlags(shot) };
}

export function createEscort(stageIndex, playerSpec, allySpec, enemySpecs, expedition = undefined) {
  // Every leg starts from a snapshot. No damage or elapsed time is written
  // back to the checkpoint unless the expedition controller commits a win.
  const mods = new Set(expedition?.mods);
  const goal = expedition?.goal ?? 'survive';
  const playerReload = mainWeapons[playerSpec.type].reload * (mods.has('reload') ? 0.8 : 1);
  const defense = mods.has('armor') ? 0.8 : 1;
  const allyPower = mods.has('wing') ? 1.3 : 1;
  const [x, z, course, reload, specialEvery] = scenarios[stageIndex];
  const yaw = (course * Math.PI) / 180;
  const dx = Math.sin(yaw),
    dz = Math.cos(yaw);
  const lane = (along, across) => ({ x: x + along * dx + across * dz, z: z + along * dz - across * dx });
  const progress = (b) => (b.x - x) * dx + (b.z - z) * dz;
  const start = hull(lane(0, -18), yaw + 0.48);
  const player = vessel('player', playerSpec, { ...start }, 'enemy0', 0);
  const ally = vessel('ally', allySpec, hull(lane(80, 40), yaw - 0.35), 'enemy0', 1);
  player.hp = expedition?.playerHP ?? 100;
  ally.hp = expedition?.allyHP ?? 100;
  const enemies = [
    vessel('enemy0', enemySpecs[0], hull(lane(183, -44), yaw + 0.55), 'player', 2),
    vessel('enemy1', enemySpecs[1], hull(lane(212, 42), yaw - 0.52), 'ally', 3.85),
  ];
  const fleet = [player, ally, ...enemies];
  const byId = Object.fromEntries(fleet.map((v) => [v.id, v]));
  const stations = [
    [0, -18],
    [80, 40],
    [183, -44],
    [212, 42],
  ];
  for (const [i, v] of fleet.entries()) {
    const [ahead, side] = stations[i];
    v.ahead = ahead;
    v.side = side;
    v.pilot = helm([lane(ahead + 310, side + 9), lane(ahead + 555, side - 9), lane(980, side)], 0);
  }

  const shots = [],
    sorties = [],
    bursts = [];
  let counterPending = false;
  let assistOrder = !!expedition;
  let serial = 0,
    held = false,
    fireHeld = false;
  const stats = { shots: 0, hits: 0, dodges: 0, skills: 0, damage: 0, perfect: 0, sunk: 0 };
  const skill = SKILLS[playerSpec.type];
  const match = {
    escort: true,
    expedition,
    counterattack: false,
    start,
    openingBearing: yaw,
    ally,
    enemies,
    playerSpec,
    shots,
    sorties,
    stats,
    targetIndex: 0,
    order: 'focus',
    autoGuard: false,
    timeLeft: expedition?.seconds ?? 75,
    result: null,
    skill,
    skillMax: skill.cooldown,
    skillCooldown: 0,
    cooldown: 0,
    cooldownMax: playerReload,
    counterLeft: 0,
    counterHits: 0,
    broadside: false,
    cover: false,
    cruising: false,
    get skillReady() {
      return !match.result && !match.skillCooldown;
    },
    get playerHP() {
      return player.hp;
    },
    set playerHP(value) {
      player.hp = value;
    },
    get rival() {
      return enemies[match.targetIndex].boat;
    },
    get goal() {
      return match.rival;
    },
    get opponentSpec() {
      return enemies[match.targetIndex].spec;
    },
    get rivalHP() {
      return enemies[match.targetIndex].hp;
    },
    set rivalHP(value) {
      enemies[match.targetIndex].hp = value;
    },
    get dodgeLeft() {
      return player.dodge.left;
    },
    get dodgeCooldown() {
      return player.dodge.cooldown;
    },
    get incomingShot() {
      return incoming(shots, 'player');
    },
    get incoming() {
      const next = match.incomingShot;
      return next ? next.duration - next.age : null;
    },
    selectTarget,
    toggleOrder,
    autoInput,
    update,
    resetPilot: player.pilot.reset,
    route: player.pilot.route,
  };

  function sight() {
    match.cover = !!landfall(player.boat, match.rival);
    match.broadside = isBroadside(player.boat, match.rival, playerSpec.type);
  }

  function selectTarget(index = 1 - match.targetIndex) {
    if (match.result || (index !== 0 && index !== 1) || index === match.targetIndex) return false;
    if (!enemies[index].hp) return false;
    match.targetIndex = index;
    player.targetId = ally.targetId = enemies[index].id;
    sight();
    return true;
  }

  function toggleOrder() {
    if (match.result) return match.order;
    // A direct command overrides assistance for this battle, even if the
    // player later switches the helm back to autopilot.
    assistOrder = match.autoGuard = false;
    match.order = match.order === 'focus' ? 'guard' : 'focus';
    return match.order;
  }

  function assistWing(auto) {
    if (!assistOrder) return;
    match.autoGuard = !!(auto && ally.hp < 50 && incoming(shots, 'ally'));
    match.order = match.autoGuard ? 'guard' : 'focus';
  }

  function autoInput(boat, dt) {
    if (match.result) return { thr: 0, steer: 0, boost: false };
    const input = player.pilot.drive(boat, dt, 9.7);
    input.boost = !!evade(player, match.incomingShot, stageIndex);
    return input;
  }

  function move(v, dt, boost) {
    const lead = player.boat;
    const boat = v.boat;
    const along = progress(lead);
    const offset = along + v.ahead - progress(boat);
    const speed = lead.vx * dx + lead.vz * dz;
    // If the player turns out of the shipping lane, regroup on an offset
    // station. Hold each waypoint long enough for the island planner to turn.
    const across = (lead.x - x) * dz - (lead.z - z) * dx;
    const away = Math.abs(across) > 85 || along < -65 || along > 750;
    const gap = distance(boat, lead);
    if (gap > 250) v.regroup = true;
    if (gap < v.ahead + 15) v.regroup = false;
    if (!away && !v.regroup) v.detour = null;
    else {
      const goal = v.regroup ? position(lead) : lane(along + v.ahead, v.side + across + 18);
      if (!v.detour || distance(v.detour, goal) > 50) v.detour = goal;
    }
    const cap = v.detour ? distance(boat, v.detour) * 0.16 : speed + offset * 0.28;
    const input = v.pilot.drive(boat, dt, Math.min(20, Math.max(0, cap)), v.detour);
    input.boost = boost || (!!v.regroup && boat.nitro > 0.3);
    // Follow a reversing player stern-first if the lane is clear.
    if (speed < -2 && gap > v.ahead + 15) {
      const angle = Math.atan2(boat.x - lead.x, boat.z - lead.z) - boat.yaw;
      const error = Math.atan2(Math.sin(angle), Math.cos(angle));
      if (Math.abs(error) < 1.1 && !landfall(boat, lead)) {
        input.thr = -1;
        input.steer = Math.max(-1, Math.min(1, (error - boat.yawRate) * 3));
      }
    }
    advanceBoat(boat, input, v.spec, dt, null, null, world);
    // Resolve close approaches in priority order without moving the player.
    for (const other of fleet) {
      if (v === other) break;
      if (!other.hp) continue;
      const gap = distance(boat, other.boat);
      if (gap >= 68 || !gap) continue;
      const px = other.boat.x + ((boat.x - other.boat.x) * 68) / gap;
      const pz = other.boat.z + ((boat.z - other.boat.z) * 68) / gap;
      if (isletSD(px, pz) < -32) Object.assign(boat, { x: px, z: pz });
    }
  }

  function launch(from, events, special = false, salvo = null) {
    const mine = from === player;
    const kind = from.spec.type;
    const targetId = salvo?.targetId ?? from.targetId;
    const target = byId[targetId];
    if (!from.hp || !target.hp) return;
    const gun = mainWeapons[kind];
    const weapon = special ? SKILLS[kind] : gun;
    const counter = mine && !salvo && canCounter(match);
    const wing =
      kind === 'CV' &&
      (special || counter) &&
      (mine ? playerStrike(match) : shots.find((shot) => shot.air && shot.sourceId === from.id));
    if (counter) match.counterLeft = 0;
    // An airborne strike keeps its original target even after a switch.
    if (wing) {
      reinforce(wing, counter, special && weapon.id, weapon.damage - gun.damage);
      events.push({ type: 'fire', upgrade: true, ...flags(wing), ...position(from.boat) });
      return;
    }
    const blocked = kind !== 'CV' && landfall(from.boat, target.boat);
    const broadside = !salvo && isBroadside(from.boat, target.boat, kind);
    const bonus = (from.boat.speed >= 8 ? 3 : 0) + (broadside ? 2 : 0) + (counter ? 3 : 0);
    let damage = salvo ? weapon.followUpDamage : weapon.damage + bonus;
    // Stationary escorts are easy targets. Later fleets carry heavier shells.
    if (!salvo && (target === player || target === ally)) {
      if (target.boat.speed < 5) damage += 2;
      damage += [0, 1, 1, 2][stageIndex];
      if (from === enemies[0] && counterPending) damage += 4;
    }
    if (from === ally) damage = Math.round(damage * allyPower * (match.order === 'guard' ? 0.5 : 1));
    const shot = {
      id: ++serial,
      kind,
      yaw: from.boat.yaw,
      age: 0,
      duration: weapon.duration,
      damage,
      side: mine || from === ally ? 'player' : 'rival',
      sourceId: from.id,
      targetId,
      from: position(from.boat),
      to: blocked || position(target.boat),
      beat: salvo?.beat ?? target.threats++,
      broadside,
      counter,
      ...(special && { special: weapon.id }),
      ...(blocked && { cover: true }),
    };
    if (kind === 'CV') {
      Object.assign(shot, { air: true, home: from.boat, runway: [] });
      updateLaunch(shot);
      sorties.push(shot);
    }
    if (special && !salvo && kind === 'CL') {
      const gap = shot.side === 'player' ? 0.32 : 0.1;
      bursts.push({ shot, left: gap }, { shot, left: 2 * gap });
    }
    if (mine) stats.shots++;
    if (!salvo) {
      from.volleys++;
      if (mine) match.cooldown = playerReload;
      else from.cooldown = from === ally ? gun.reload : reload;
    }
    shots.push(shot);
    events.push({ type: 'fire', ...flags(shot), ...shot.from });
  }

  function resolve(dt, events) {
    for (let i = sorties.length - 1; i >= 0; i--) {
      const wing = sorties[i];
      if (wing.age >= wing.duration) wing.age += dt;
      if (wing.age >= wing.duration + returnTime) sorties.splice(i, 1);
    }
    for (let i = shots.length - 1; i >= 0; i--) {
      const shot = shots[i];
      const target = byId[shot.targetId];
      shot.age = Math.min(shot.duration, shot.age + dt);
      if (shot.air) updateLaunch(shot);
      if (target.hp && !shot.cover && !target.dodge.left) Object.assign(shot.to, position(target.boat));
      if (shot.age + 1e-8 < shot.duration) continue;
      shot.age = shot.duration;
      shots.splice(i, 1);
      const event = { ...flags(shot), ...shot.to };
      if (!target.hp || shot.cover || target.dodge.left) {
        if (!target.hp) event.lost = true;
        else if (!shot.cover && target === player) {
          stats.dodges++;
          if (shot.id === player.dodge.perfectId) {
            stats.perfect++;
            event.perfect = true;
            match.counterLeft = counterWindow;
            player.boat.nitro = Math.min(1, player.boat.nitro + 0.2);
          }
        }
        events.push({ type: 'miss', ...event });
        continue;
      }
      const guard = target === ally && match.order === 'guard';
      const armor = shot.side === 'rival' ? defense : 1;
      const damage = Math.min(target.hp, Math.round(shot.damage * armor * (guard ? 0.5 : 1)));
      target.hp -= damage;
      if (shot.sourceId === 'player') {
        stats.hits++;
        if (shot.counter) match.counterHits++;
        stats.damage += damage;
      }
      if (!target.hp) {
        event.sunk = true;
        if (shot.side === 'player') stats.sunk++;
      }
      events.push({ type: 'hit', damage, ...event });
    }
  }

  function update(boat, dt, auto, pressed, boostHeld = boat.boosting, specialPressed = false) {
    if (match.result || dt <= 0) return [];
    player.boat = boat;
    dt = Math.min(dt, match.timeLeft);
    match.timeLeft = tick(match.timeLeft, dt);
    match.cooldown = tick(match.cooldown, dt);
    match.skillCooldown = tick(match.skillCooldown, dt);
    match.counterLeft = tick(match.counterLeft, dt);
    match.cruising = boat.speed >= 8;
    if (!auto) player.pilot.track(boat);
    for (const v of fleet) {
      if (!v.hp) continue;
      const threat = incoming(shots, v.id);
      const pulse = !!evade(v, threat, stageIndex);
      const dodge = v === player ? boostHeld || (auto && pulse) : pulse;
      if (v !== player) move(v, dt, dodge);
      v.dodge.step(dodge, v.boat, dt, threat);
      v.cooldown = tick(v.cooldown, dt);
    }
    const events = [];
    assistWing(auto);
    resolve(dt, events);
    // Resolve every hit first. A lost friendly takes precedence even on
    // the final tick or if the final hostile has also been sunk.
    if (!player.hp || !ally.hp) match.result = 'loss';
    else if (enemies.every((v) => !v.hp) || (goal === 'leader' && !enemies[0].hp)) match.result = 'win';
    else if (!match.timeLeft) match.result = goal === 'survive' ? 'win' : 'loss';
    if (match.result) {
      shots.length = sorties.length = bursts.length = 0;
      assistWing(false);
      return events;
    }
    // At half durability the elite flagship brings its next salvo forward
    // once. This replaces a volley in its cycle, never doubles an attack.
    const leader = enemies[0];
    if (expedition?.elite && !match.counterattack && leader.hp > 0 && leader.hp <= 50) {
      counterPending = match.counterattack = true;
      leader.cooldown = Math.min(leader.cooldown, 1);
    }
    if (!match.rivalHP) selectTarget();
    sight();
    for (let i = bursts.length - 1; i >= 0; i--) {
      const burst = bursts[i];
      burst.left = tick(burst.left, dt);
      if (burst.left) continue;
      bursts.splice(i, 1);
      launch(byId[burst.shot.sourceId], events, true, burst.shot);
    }
    const tap = specialPressed && !held;
    const quick = quickShot(match, pressed && !fireHeld, auto);
    held = specialPressed;
    fireHeld = pressed;
    const autoFire = auto && !match.cooldown && (!match.cover || playerSpec.type === 'CV');
    if (match.skillReady && (tap || (autoFire && player.volleys >= 3))) {
      launch(player, events, true);
      match.skillCooldown = match.skillMax;
      stats.skills++;
    } else if (quick || autoFire || (pressed && !match.cooldown)) launch(player, events);

    if (!ally.cooldown) launch(ally, events, (ally.volleys + 1) % 5 === 0);
    for (const [index, v] of enemies.entries()) {
      if (!v.hp) continue;
      const counter = v === leader && counterPending;
      if (counter) v.targetId = 'player';
      else if (v.cooldown < 1.5) {
        v.targetId = (Math.floor(v.volleys / 3) + index) % 2 ? 'ally' : 'player';
      }
      if (!v.cooldown) {
        launch(v, events, counter || (v.volleys + 1) % specialEvery === 0);
        if (counter) counterPending = false;
      }
    }
    assistWing(auto);
    return events;
  }

  return match;
}
