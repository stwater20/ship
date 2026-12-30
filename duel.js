import { canCounter, counterWindow, playerStrike, quickShot, reinforce } from './counter.js';
import { strikeTime, returnTime, updateLaunch } from './carrier-flight.js';
import { createAutopilot } from './autopilot.js';
import { advanceBoat } from './physics.js';
import { islets, isletSD } from './archipelago.js';
import { WORLD_X, WORLD_Z } from './geography.js';

const world = { islands: islets, landSD: () => -500 };
const chart = { coastSD: isletSD, worldX: WORLD_X, worldZ: WORLD_Z };
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const position = ({ x, z }) => ({ x, z });
const epsilon = 1e-8;
const tick = (timer, dt) => (timer <= dt + epsilon ? 0 : timer - dt);
const dodgeWindow = 0.55;
const dodgeRecovery = 2;
// 1 dodges a salvo, p waits for the last moment to earn a counter.
const playerBeats = '0100100100p00';

// Arcade damage and timers. Skills replace a loaded shot, or interrupt a
// normal reload immediately and start a fresh one.
export const SKILLS = {
  DD: {
    id: 'torpedo',
    name: '魚雷扇射',
    icon: 'torpedo',
    desc: '發射一排高威力魚雷，航行時間比砲彈更長。',
    cooldown: 18,
    damage: 11,
    duration: 2.15,
  },
  CL: {
    id: 'rapid',
    name: '三連速射',
    icon: 'rapid',
    desc: '連續三輪砲擊。首輪可獲得航速、側舷與反擊加成。',
    cooldown: 16,
    damage: 4,
    followUpDamage: 3,
    duration: 0.95,
  },
  BB: {
    id: 'heavy',
    name: '重砲齊射',
    icon: 'heavy',
    desc: '全艦集中火力。以側舷瞄準敵艦可再提高傷害。',
    cooldown: 20,
    damage: 12,
    duration: 1.4,
  },
  CV: {
    id: 'wing',
    name: '精銳機隊',
    icon: 'wing',
    desc: '立即派出精銳機隊，若機隊正在進攻則強化該次空襲。',
    cooldown: 18,
    damage: 11,
    duration: strikeTime,
  },
};
const mainWeapons = {
  DD: { damage: 5, reload: 3.6, duration: 1.1 },
  CL: { damage: 4, reload: 3.3, duration: 0.95 },
  BB: { damage: 6, reload: 4.1, duration: 1.1 },
  CV: { damage: 5, reload: 3.6, duration: strikeTime },
};

function isBroadside(from, target, kind) {
  const dx = target.x - from.x, dz = target.z - from.z;
  // Within 30 degrees of either beam, regardless of how yaw wraps.
  const forward = dx * Math.sin(from.yaw) + dz * Math.cos(from.yaw);
  const gap = Math.hypot(dx, dz);
  return kind !== 'CV' && gap > epsilon && Math.abs(forward) <= gap * 0.5 + epsilon;
}

// Test only islands whose bounding circle crosses the line of sight, then
// sample the actual coast. Ignore shallow grazes and stop just inside land.
function landfall(a, b) {
  const dx = b.x - a.x, dz = b.z - a.z;
  const length2 = dx * dx + dz * dz;
  if (!length2) return null;
  const nearLand = islets.some((island) => {
    const x = island.x - a.x, z = island.z - a.z;
    const t = Math.max(0, Math.min(1, (x * dx + z * dz) / length2));
    return (x - t * dx) ** 2 + (z - t * dz) ** 2 <= (1.23 * island.r) ** 2;
  });
  if (!nearLand) return null;
  const steps = Math.ceil(Math.sqrt(length2) / 6);
  for (let i = 1; i < steps; i++) {
    const px = a.x + dx * (i / steps), pz = a.z + dz * (i / steps);
    if (isletSD(px, pz) >= 2) return { x: px, z: pz };
  }
  return null;
}

function nextImpact(shots, side) {
  let next = null;
  for (const shot of shots) {
    if (shot.cover || shot.side !== side) continue;
    if (!next || shot.duration - shot.age < next.duration - next.age) next = shot;
  }
  return next;
}

function attackFlags(shot) {
  return {
    ...(shot.air && { air: true }),
    ...(shot.cover && { cover: true }),
    ...(shot.special && { special: shot.special }),
    ...(shot.counter && { counter: true }),
    ...(shot.broadside && { broadside: true }),
  };
}

// The first two points frame the opening view. Each automatic helm then
// follows the same scenic course at its own pace. Ones mark dodge beats.
const stages = [
  {
    points: [
      [0, 720],
      [0, 554],
      [44, 274],
      [114, 18],
      [365, -94],
      [540, -133],
      [625, -360],
      [494, -477],
      [620, -335],
      [491, -80],
    ],
    pause: 0.7,
    specialEvery: 7,
    dodge: '00100',
  },
  {
    points: [
      [-767, 902],
      [-609, 829],
      [-356, 746],
      [-63, 746],
      [3, 506],
      [80, 286],
      [120, 14],
      [375, -66],
      [540, -133],
      [625, -360],
    ],
    pause: 0.4,
    specialEvery: 6,
    dodge: '0010',
  },
  {
    points: [
      [636, -435],
      [576, -257],
      [374, -67],
      [120, -125],
      [74, 169],
      [0, 402],
      [0, 654],
      [242, 821],
      [555, 825],
      [855, 736],
    ],
    pause: 0.2,
    specialEvery: 5,
    dodge: '010',
  },
  {
    points: [
      [1010, -55],
      [896, -198],
      [625, -247],
      [406, -44],
      [140, -102],
      [80, 109],
      [14, 326],
      [0, 610],
      [-139, 772],
      [-454, 792],
    ],
    pause: 0,
    specialEvery: 4,
    dodge: '01001010',
  },
];

function helm(legs, first) {
  const pilot = createAutopilot(chart);
  let index = first;
  function track(boat) {
    if (index + 1 < legs.length && distance(boat, legs[index]) < 78) index++;
  }
  function drive(boat, dt, speedLimit, detour) {
    track(boat);
    const input = pilot.steer(boat, detour ?? legs[index], dt);
    // Let the trailing boat catch up instead of sailing out of the camera view.
    const cap = (speedLimit - boat.vF) * 0.5 + speedLimit * speedLimit * 0.0026;
    input.thr = Math.min(input.thr, Math.max(-1, cap));
    return input;
  }
  return { drive, track, reset: pilot.reset, route: pilot.route };
}

function dodger() {
  let held = false;
  const state = { left: 0, cooldown: 0, perfectId: null };
  state.step = (pressed, boat, dt, incoming) => {
    state.left = tick(state.left, dt);
    state.cooldown = tick(state.cooldown, dt);
    if (pressed && !held && !state.cooldown && boat.nitro > 0.02) {
      state.left = dodgeWindow;
      state.cooldown = dodgeRecovery;
      state.perfectId = incoming && incoming.duration - incoming.age <= 0.2 + epsilon ? incoming.id : null;
    }
    held = pressed;
  };
  return state;
}

export function createDuel(stageIndex, playerSpec, opponentSpec) {
  const stage = stages[stageIndex];
  const legs = stage.points.map(([x, z]) => ({ x, z }));
  const yaw = Math.atan2(legs[1].x - legs[0].x, legs[1].z - legs[0].z);
  // Cross at an angle so both silhouettes and the first enemy broadside read clearly.
  const start = { ...legs[0], yaw: yaw + 0.83 };
  const rival = {
    ...legs[1],
    yaw: yaw - 1.38,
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
  const playerPilot = helm(legs, 1);
  const rivalPilot = helm(legs, 2);
  const playerDodge = dodger(),
    rivalDodge = dodger();
  const shots = [];
  const sorties = [];
  let serial = 0,
    rivalCooldown = 2,
    detour = null;
  const counts = { player: 0, rival: 0 };
  const bursts = [];
  let skillHeld = false,
    fireHeld = false;
  const stats = { shots: 0, hits: 0, dodges: 0, skills: 0, damage: 0, perfect: 0 };
  const skill = SKILLS[playerSpec.type];
  const duel = {
    start,
    rival,
    goal: rival,
    openingBearing: yaw,
    playerSpec,
    opponentSpec,
    shots,
    sorties,
    playerHP: 100,
    rivalHP: 100,
    timeLeft: 90,
    cooldown: 0,
    cooldownMax: mainWeapons[playerSpec.type].reload,
    stats,
    skill,
    skillCooldown: 0,
    skillMax: skill.cooldown,
    counterLeft: 0,
    counterHits: 0,
    broadside: false,
    cruising: false,
    cover: false,
    get skillReady() {
      return !duel.skillCooldown && !duel.result;
    },
    get incomingShot() {
      return nextImpact(shots, 'rival');
    },
    result: null,
    get incoming() {
      const shot = duel.incomingShot;
      return shot ? shot.duration - shot.age : null;
    },
    get dodgeLeft() {
      return playerDodge.left;
    },
    get dodgeCooldown() {
      return playerDodge.cooldown;
    },
    autoInput,
    update,
    resetPilot: playerPilot.reset,
    route: playerPilot.route,
  };

  function pulse(side, beats) {
    const shot = nextImpact(shots, side);
    if (!shot) return false;
    const beat = beats[shot.beat % beats.length];
    return beat !== '0' && shot.duration - shot.age <= (beat === 'p' ? 0.2 : 0.32) + epsilon;
  }

  function autoInput(boat, dt) {
    if (duel.result) return { thr: 0, steer: 0, boost: false };
    const cap = Math.max(0, Math.min(19, (distance(boat, rival) - 65) * 0.2));
    const input = playerPilot.drive(boat, dt, cap);
    input.boost = pulse('rival', playerBeats);
    return input;
  }

  function advanceAttacks(boat, dt, events) {
    // After contact, aircraft remain visible but are no longer a threat.
    for (let i = sorties.length - 1; i >= 0; i--) {
      const s = sorties[i];
      if (s.age >= s.duration) s.age += dt;
      if (s.age >= s.duration + returnTime) sorties.splice(i, 1);
    }
    for (let i = shots.length - 1; i >= 0; i--) {
      const shot = shots[i];
      const mine = shot.side === 'player';
      const receiver = mine ? rival : boat;
      const dodge = mine ? rivalDodge : playerDodge;
      shot.age = Math.min(shot.duration, shot.age + dt);
      if (shot.air) updateLaunch(shot);
      if (!shot.cover && !dodge.left) Object.assign(shot.to, position(receiver));
      if (shot.age + epsilon < shot.duration) continue;
      shot.age = shot.duration;
      shots.splice(i, 1);
      const contact = { side: shot.side, ...attackFlags(shot), ...shot.to };
      if (shot.cover || dodge.left) {
        if (!mine && !shot.cover) {
          stats.dodges++;
          // Score only the shot the player reacted to, even in a burst.
          if (dodge.perfectId === shot.id) {
            stats.perfect++;
            contact.perfect = true;
            duel.counterLeft = counterWindow;
            boat.nitro = Math.min(1, boat.nitro + 0.2);
          }
        }
        events.push({ type: 'miss', ...contact });
      } else {
        const hp = mine ? 'rivalHP' : 'playerHP';
        if (mine) {
          stats.hits++;
          if (shot.counter) duel.counterHits++;
          stats.damage += Math.min(duel[hp], shot.damage);
        }
        duel[hp] = Math.max(0, duel[hp] - shot.damage);
        events.push({ type: 'hit', ...contact, damage: shot.damage });
      }
    }
  }

  function launch(side, boat, events, special = false, followUp = false) {
    const mine = side === 'player';
    const kind = (mine ? playerSpec : opponentSpec).type;
    const from = mine ? boat : rival;
    const to = mine ? rival : boat;
    const weapon = special ? SKILLS[kind] : mainWeapons[kind];
    const counter = mine && !followUp && canCounter(duel);
    const airborne =
      kind === 'CV' && (special || counter) && (mine ? playerStrike(duel) : nextImpact(shots, side));
    if (counter) duel.counterLeft = 0;
    // The same three aircraft continue on their original path. Never put
    // another wing on top of a rolling or airborne squadron.
    if (airborne) {
      reinforce(airborne, counter, special && weapon.id, weapon.damage - mainWeapons.CV.damage);
      events.push({ type: 'fire', side, upgrade: true, ...attackFlags(airborne), ...position(from) });
      return;
    }
    if (!followUp) {
      counts[side]++;
      if (mine) duel.cooldown = duel.cooldownMax;
      else rivalCooldown = 3.6 + stage.pause + (special ? 1.2 : 0);
    }
    const broadside = !followUp && (mine ? duel.broadside : isBroadside(from, to, kind));
    const bonus = (from.speed >= 8 ? 3 : 0) + (broadside ? 2 : 0) + (counter ? 3 : 0);
    // Resolve cover at launch, then leave the blocked impact pinned to the shore.
    const blocked = kind !== 'CV' && duel.cover && landfall(from, to);
    const shot = {
      id: ++serial,
      side,
      kind,
      beat: counts[side] - 1,
      yaw: from.yaw,
      from: position(from),
      to: blocked || position(to),
      ...(blocked && { cover: true }),
      age: 0,
      duration: weapon.duration,
      damage: followUp ? weapon.followUpDamage : weapon.damage + bonus,
      ...(special && { special: weapon.id }),
      broadside,
      counter,
    };
    if (kind === 'CV') {
      Object.assign(shot, { air: true, home: from, runway: [] });
      updateLaunch(shot);
      sorties.push(shot);
    }
    if (special && kind === 'CL' && !followUp) {
      // The tighter computer grouping can be evaded with one timed tap.
      const spacing = mine ? 0.32 : 0.1;
      bursts.push({ side, left: spacing }, { side, left: spacing * 2 });
    }
    if (mine) stats.shots++;
    shots.push(shot);
    events.push({ type: 'fire', side, ...attackFlags(shot), ...position(from) });
  }

  function update(boat, dt, auto, pressed, boostHeld = boat.boosting, specialPressed = false) {
    if (duel.result || dt <= 0) return [];
    dt = Math.min(dt, duel.timeLeft);
    if (!auto) playerPilot.track(boat);
    // Manual helm can leave the route entirely. Let the other boat rejoin
    // the same patch of sea; keep the detour fixed between substantial moves
    // so the island navigator does not have to re-plan on every frame.
    const gap = distance(boat, rival);
    // Shelter breaks direct pursuit. Steer along the open channel to find
    // a fresh firing angle instead of waiting behind the same island.
    const flanking = duel.cover && opponentSpec.type !== 'CV';
    if (flanking || gap < 165) detour = null;
    if (!flanking && (gap > 270 || detour) && (!detour || distance(boat, detour) > 90)) {
      detour = position(boat);
    }
    const cap = flanking
      ? 16
      : detour
        ? Math.min(19, (gap - 110) * 0.2)
        : Math.max(0, Math.min(17, (235 - gap) * 0.28));
    const input = rivalPilot.drive(rival, dt, cap, detour);
    input.boost = pulse('player', stage.dodge);
    advanceBoat(rival, input, opponentSpec, dt, null, null, world);
    playerDodge.step(boostHeld || (auto && pulse('rival', playerBeats)), boat, dt, duel.incomingShot);
    rivalDodge.step(input.boost, rival, dt);
    duel.timeLeft = tick(duel.timeLeft, dt);
    duel.cooldown = tick(duel.cooldown, dt);
    duel.skillCooldown = tick(duel.skillCooldown, dt);
    duel.counterLeft = tick(duel.counterLeft, dt);
    duel.broadside = isBroadside(boat, rival, playerSpec.type);
    duel.cruising = boat.speed >= 8;
    duel.cover = !!landfall(boat, rival);
    rivalCooldown = tick(rivalCooldown, dt);
    const events = [];

    advanceAttacks(boat, dt, events);
    // Process all contacts in a frame before deciding a simultaneous finish.
    if (!duel.timeLeft || !duel.playerHP || !duel.rivalHP) {
      duel.result = duel.playerHP === duel.rivalHP ? 'draw' : duel.playerHP > duel.rivalHP ? 'win' : 'loss';
      shots.length = sorties.length = bursts.length = 0;
      return events;
    }

    for (let i = bursts.length - 1; i >= 0; i--) {
      const burst = bursts[i];
      burst.left = tick(burst.left, dt);
      if (burst.left) continue;
      bursts.splice(i, 1);
      launch(burst.side, boat, events, true, true);
    }
    const specialTap = specialPressed && !skillHeld;
    const quick = quickShot(duel, pressed && !fireHeld, auto);
    skillHeld = specialPressed;
    fireHeld = pressed;
    const ready = !duel.cooldown;
    const autoFire = auto && ready && (!duel.cover || playerSpec.type === 'CV');
    const autoSkill = autoFire && counts.player >= 5;
    if (duel.skillReady && (specialTap || autoSkill)) {
      launch('player', boat, events, true);
      duel.skillCooldown = duel.skillMax;
      stats.skills++;
    } else if (quick || autoFire || (ready && pressed)) launch('player', boat, events);
    if (!rivalCooldown) {
      const special = (counts.rival + 1) % stage.specialEvery === 0;
      // Save the special while seeking a new angle around cover.
      if (!special || !duel.cover || opponentSpec.type === 'CV') launch('rival', boat, events, special);
    }
    return events;
  }

  return duel;
}

// Shared navigation and combat rules for the escort scenario.
export { attackFlags, distance, dodger, helm, isBroadside, landfall, mainWeapons, position, tick, world };
