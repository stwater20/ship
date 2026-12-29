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
const flight = 1.1;
const recovery = 3.6;
const dodgeWindow = 0.55;
const dodgeRecovery = 2;
const playerBeats = '010';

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
    dodge: '00010',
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
    dodge: '01001',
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
  const state = { left: 0, cooldown: 0 };
  state.step = (pressed, boat, dt) => {
    state.left = tick(state.left, dt);
    state.cooldown = tick(state.cooldown, dt);
    if (pressed && !held && !state.cooldown && boat.nitro > 0.02) {
      state.left = dodgeWindow;
      state.cooldown = dodgeRecovery;
    }
    held = pressed;
  };
  return state;
}

export function createDuel(stageIndex, playerSpec, opponentSpec) {
  const stage = stages[stageIndex];
  const legs = stage.points.map(([x, z]) => ({ x, z }));
  const yaw = Math.atan2(legs[1].x - legs[0].x, legs[1].z - legs[0].z);
  const start = { ...legs[0], yaw };
  const rival = {
    ...legs[1],
    yaw: yaw - 0.75,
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
  const duel = {
    start,
    rival,
    goal: rival,
    playerSpec,
    opponentSpec,
    shots,
    sorties,
    playerHP: 100,
    rivalHP: 100,
    timeLeft: 90,
    cooldown: 0,
    cooldownMax: recovery,
    result: null,
    get incoming() {
      const orb = shots.find((s) => s.side === 'rival');
      return orb ? orb.duration - orb.age : null;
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
    const orb = shots.find((s) => s.side === side);
    return (
      !!orb && beats[(counts[side] - 1) % beats.length] === '1' && orb.duration - orb.age <= 0.32 + epsilon
    );
  }

  function autoInput(boat, dt) {
    if (duel.result) return { thr: 0, steer: 0, boost: false };
    const cap = Math.max(0, Math.min(19, (distance(boat, rival) - 65) * 0.2));
    const input = playerPilot.drive(boat, dt, cap);
    input.boost = pulse('rival', playerBeats);
    return input;
  }

  function update(boat, dt, auto, pressed, boostHeld = boat.boosting) {
    if (duel.result || dt <= 0) return [];
    dt = Math.min(dt, duel.timeLeft);
    if (!auto) playerPilot.track(boat);
    // Manual helm can leave the route entirely. Let the other boat rejoin
    // the same patch of sea; keep the detour fixed between substantial moves
    // so the island navigator does not have to re-plan on every frame.
    const gap = distance(boat, rival);
    if (gap < 165) detour = null;
    if ((gap > 270 || detour) && (!detour || distance(boat, detour) > 90)) detour = position(boat);
    const cap = detour ? Math.min(19, (gap - 110) * 0.2) : Math.max(0, Math.min(17, (235 - gap) * 0.28));
    const input = rivalPilot.drive(rival, dt, cap, detour);
    input.boost = pulse('player', stage.dodge);
    advanceBoat(rival, input, opponentSpec, dt, null, null, world);
    playerDodge.step(boostHeld || (auto && pulse('rival', playerBeats)), boat, dt);
    rivalDodge.step(input.boost, rival, dt);
    duel.timeLeft = tick(duel.timeLeft, dt);
    duel.cooldown = tick(duel.cooldown, dt);
    rivalCooldown = tick(rivalCooldown, dt);
    const events = [];

    // After contact, aircraft remain visible but are no longer a threat.
    for (let i = sorties.length - 1; i >= 0; i--) {
      const s = sorties[i];
      if (s.age >= s.duration) s.age += dt;
      if (s.age >= s.duration + returnTime) sorties.splice(i, 1);
    }
    for (let i = shots.length - 1; i >= 0; i--) {
      const orb = shots[i];
      const fromPlayer = orb.side === 'player';
      const receiver = fromPlayer ? rival : boat;
      const dodge = fromPlayer ? rivalDodge : playerDodge;
      orb.age = Math.min(orb.duration, orb.age + dt);
      if (orb.air) updateLaunch(orb);
      if (!dodge.left) Object.assign(orb.to, position(receiver));
      if (orb.age + epsilon < orb.duration) continue;
      orb.age = orb.duration;
      shots.splice(i, 1);
      if (dodge.left) {
        events.push({ type: 'miss', side: orb.side, ...(orb.air && { air: true }), ...orb.to });
      } else {
        const hp = fromPlayer ? 'rivalHP' : 'playerHP';
        duel[hp] = Math.max(0, duel[hp] - orb.damage);
        events.push({
          type: 'hit',
          side: orb.side,
          ...(orb.air && { air: true }),
          ...orb.to,
          damage: orb.damage,
        });
      }
    }
    // Process all contacts in a frame before deciding a simultaneous finish.
    if (!duel.timeLeft || !duel.playerHP || !duel.rivalHP) {
      duel.result = duel.playerHP === duel.rivalHP ? 'draw' : duel.playerHP > duel.rivalHP ? 'win' : 'loss';
      shots.length = sorties.length = 0;
      return events;
    }

    function launch(side, from, to) {
      counts[side]++;
      const air = (side === 'player' ? playerSpec : opponentSpec).type === 'CV';
      const attack = {
        id: ++serial,
        side,
        from: position(from),
        to: position(to),
        age: 0,
        duration: air ? strikeTime : flight,
        damage: from.speed >= 8 ? 8 : 5,
      };
      if (air) {
        Object.assign(attack, { air: true, home: from, runway: [] });
        updateLaunch(attack);
        sorties.push(attack);
      }
      shots.push(attack);
      events.push({ type: 'fire', side, ...(air && { air: true }), ...position(from) });
    }
    if (!duel.cooldown && (pressed || auto)) {
      launch('player', boat, rival);
      duel.cooldown = recovery;
    }
    if (!rivalCooldown) {
      launch('rival', rival, boat);
      rivalCooldown = recovery + stage.pause;
    }
    return events;
  }

  return duel;
}
