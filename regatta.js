import { createAutopilot } from './autopilot.js';
import { advanceBoat } from './physics.js';
import { islets, isletSD } from './archipelago.js';
import { WORLD_X, WORLD_Z } from './geography.js';

const world = { islands: islets, landSD: () => -500 };
const chart = { coastSD: isletSD, worldX: WORLD_X, worldZ: WORLD_Z };
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const radius = 75;
const targetScore = 4;
const timeLimit = 95;
const autoDelay = 0.3;
const epsilon = 1e-8;

// Start line followed by seven lanterns. A four-point winner is guaranteed by
// the seventh claim. The paths approach the islands from different directions.
const courses = [
  {
    points: [
      [0, 720],
      [0, 534],
      [44, 274],
      [114, 18],
      [365, -94],
      [540, -133],
      [625, -360],
      [494, -477],
    ],
    lane: 16,
    opening: 0.45,
    throttle: 0.76,
    reaction: 1.4,
  },
  {
    points: [
      [-767, 902],
      [-595, 820],
      [-356, 746],
      [-63, 746],
      [3, 506],
      [80, 286],
      [120, 14],
      [375, -66],
    ],
    lane: 22,
    opening: 0.56,
    throttle: 0.8,
    reaction: 0.95,
  },
  {
    points: [
      [636, -435],
      [564, -242],
      [374, -67],
      [120, -125],
      [74, 169],
      [0, 402],
      [0, 654],
      [242, 821],
    ],
    lane: -36,
    opening: 0.6,
    throttle: 0.84,
    reaction: 0.55,
  },
  {
    points: [
      [1010, -55],
      [858, -244],
      [625, -247],
      [406, -44],
      [140, -102],
      [80, 109],
      [14, 326],
      [0, 610],
    ],
    lane: 28,
    opening: 0.7,
    throttle: 0.86,
    reaction: 0.24,
  },
];

// Parallel approaches leave space for the rival in the chase camera.
function approach(from, to, side, forward = 0) {
  const yaw = Math.atan2(to.x - from.x, to.z - from.z);
  const dx = Math.sin(yaw),
    dz = Math.cos(yaw);
  return { x: from.x + forward * dx - side * dz, z: from.z + forward * dz + side * dx, yaw };
}

export function createRegatta(stageIndex, playerSpec, opponentSpec) {
  const course = courses[stageIndex];
  const legs = course.points.map(([x, z]) => ({ x, z }));
  const playerPilot = createAutopilot(chart),
    rivalPilot = createAutopilot(chart);
  const lane = 16 * Math.sign(course.lane);
  const start = approach(legs[0], legs[1], -lane);
  const rival = {
    ...approach(legs[0], legs[1], lane, 25),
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
  let index = 1;
  let playerInside = 0,
    rivalInside = 0;
  let playerAim, rivalAim;
  const race = {
    start,
    rival,
    playerSpec,
    opponentSpec,
    radius,
    targetScore,
    goal: legs[1],
    playerScore: 0,
    rivalScore: 0,
    timeLeft: timeLimit,
    cooldown: 0,
    result: null,
    autoInput,
    update,
    resetPilot,
    route: playerPilot.route,
  };

  function resetPilot() {
    playerPilot.reset();
    playerInside = 0;
  }

  function setGoal() {
    resetPilot();
    rivalPilot.reset();
    rivalInside = 0;
    race.goal = legs[index];
    const from = legs[index - 1],
      d = distance(from, race.goal);
    const gap = index === 1 ? lane : course.lane;
    playerAim = approach(from, race.goal, -gap, d);
    rivalAim = approach(from, race.goal, gap, d);
  }

  function autoInput(boat, dt) {
    if (race.result) return { thr: 0, steer: 0, boost: false };
    return playerPilot.steer(boat, playerAim, dt);
  }

  function rivalInput(dt) {
    const input = rivalPilot.steer(rival, rivalAim, dt);
    // Put the first lantern within reach of a captain learning the controls.
    const cap = index === 1 ? course.opening : course.throttle;
    input.thr = Math.min(cap, input.thr);
    if (stageIndex === 0 || index === 1) input.boost = false;
    return input;
  }

  function update(boat, dt, auto, pressed) {
    if (race.result || dt <= 0) return [];
    dt = Math.min(dt, race.timeLeft);
    advanceBoat(rival, rivalInput(dt), opponentSpec, dt, null, null, world);
    race.timeLeft = Math.max(0, race.timeLeft - dt);
    if (race.timeLeft < epsilon) race.timeLeft = 0;
    race.cooldown = race.cooldown <= dt + epsilon ? 0 : race.cooldown - dt;
    const events = [];
    const inZone = distance(boat, race.goal) <= radius;
    playerInside = inZone ? playerInside + dt : 0;
    rivalInside = distance(rival, race.goal) <= radius ? rivalInside + dt : 0;
    const manual = pressed && !race.cooldown;
    const automatic = auto && !race.cooldown && playerInside + epsilon >= autoDelay;
    const reaction = course.reaction;
    const playerReady = inZone && (manual || automatic);
    const rivalReady = rivalInside + epsilon >= reaction;
    const event = (type, side, p) => events.push({ type, side, x: p.x, z: p.z });
    if (manual && !inZone) {
      event('launch', 'player', boat);
      event('miss', 'player', boat);
      race.cooldown = 0.65;
    }
    if (playerReady || rivalReady) {
      // Compare the two activation times if both fall in the same simulation step.
      const playerFirst =
        playerReady && (!rivalReady || manual || playerInside - autoDelay >= rivalInside - reaction);
      const side = playerFirst ? 'player' : 'rival';
      event('launch', side, playerFirst ? boat : rival);
      event('score', side, race.goal);
      if (playerFirst) {
        race.playerScore++;
        race.cooldown = 1;
      } else race.rivalScore++;
    }
    if (race.timeLeft === 0 || Math.max(race.playerScore, race.rivalScore) >= targetScore) {
      race.result =
        race.playerScore === race.rivalScore ? 'draw' : race.playerScore > race.rivalScore ? 'win' : 'loss';
    } else if (playerReady || rivalReady) {
      index++;
      setGoal();
    }
    return events;
  }

  setGoal();
  return race;
}
