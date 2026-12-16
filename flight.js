import { clamp } from './geography.js';
import { islets } from './archipelago.js';

export const TRIAL_SECONDS = 180;
export const deck = { x: 0, z: 720, yaw: Math.PI };
const rings = [
  [0, 43, 475, '鳥居水道'],
  [52, 80, 153, '櫻島上空'],
  [305, 102, -85, '朱橋'],
  [655, 129, -130, '燈塔海岬'],
  [957, 193, 104, '東灣雲海'],
  [866, 151, 508, '青松岬'],
  [528, 86, 806, '南灣'],
  [119, 108, 969, '錨地'],
  [-322, 140, 884, '歸帆'],
  [-540, 165, 585, '群山'],
  [-406, 149, 300, '西山雲徑'],
  [-97, 109, 254, '塔影'],
  [33, 80, 648, '飛行甲板'],
  [0, 117, 1054, '外海'],
  [-398, 174, 1198, '雲上岬'],
  [-671, 142, 928, '西南灣'],
  [-361, 89, 683, '港外'],
  [-112, 76, 722, '歸航'],
].map(([x, y, z, name]) => ({ x, y, z, name }));
const smooth = (now, to, k, dt) => now + (to - now) * (1 - Math.exp(-k * dt));
const heading = (x) => Math.atan2(Math.sin(x), Math.cos(x));
const floorAt = (x, z) => {
  let min = 13;
  for (const i of islets) {
    const d = Math.hypot(i.x - x, i.z - z);
    if (d < i.r * 1.4 + 60) min = Math.max(min, 17 + i.h * clamp(1.38 - d / (i.r + 36), 0, 1.08));
  }
  return min;
};
export function createFlight(limited = true, deckY = 9) {
  const start = { x: 0, z: 740, y: deckY + 1.25, yaw: Math.PI };
  const f = {
    start,
    limited,
    score: 0,
    age: 0,
    remaining: limited ? TRIAL_SECONDS : Infinity,
    index: 0,
    goal: rings[0],
    restart,
    step,
  };
  function restart(b) {
    Object.assign(b, start, { roll: 0, pitch: 0, speed: 0, nitro: 1, steer: 0, vF: 0, boosting: false });
    f.age = 0;
    f.index = 0;
    f.goal = rings[0];
  }
  function step(b, dt, auto, input) {
    f.remaining = Math.max(0, f.remaining - dt);
    if (f.remaining < 1e-7) {
      f.remaining = 0;
      return 'finished';
    }
    f.age += dt;
    if (f.age <= 2.4) {
      const u = f.age / 2.4;
      b.speed = 42 * u;
      b.vF = b.speed;
      b.z = start.z - 50.4 * u * u;
      b.y = start.y + Math.max(0, u - 0.7) ** 2 * 47;
      b.pitch = Math.max(0, u - 0.64) * 0.6;
      return;
    }
    const goal = f.goal;
    const dist = Math.hypot(goal.x - b.x, goal.z - b.z);
    const outside = Math.max(Math.abs(b.x), Math.abs(b.z)) > 1340;
    const target = Math.atan2(goal.x - b.x, goal.z - b.z);
    const steer = auto || outside ? clamp(-heading(target - b.yaw) * 2.65, -1, 1) : input.steer;
    const pitch =
      auto || outside ? clamp(Math.atan2(goal.y - b.y, Math.max(dist, 28)), -0.53, 0.53) : input.thr * 0.54;
    b.boosting = !auto && input.boost && b.nitro > 0.03;
    b.nitro = clamp(b.nitro + dt * (b.boosting ? -0.15 : 0.055), 0, 1);
    b.speed = smooth(b.speed, b.boosting ? 65 : 42, 1.6, dt);
    b.roll = smooth(b.roll, steer * 0.83, 5, dt);
    b.pitch = smooth(b.pitch, pitch, 4, dt);
    b.yaw = heading(b.yaw - Math.sin(b.roll) * 1.32 * dt);
    b.vF = b.speed * Math.cos(b.pitch);
    b.x += Math.sin(b.yaw) * b.vF * dt;
    b.z += Math.cos(b.yaw) * b.vF * dt;
    const floor = floorAt(b.x, b.z);
    b.y = clamp(b.y + Math.sin(b.pitch) * b.speed * dt, floor, 375);
    if (outside && !f.outside) {
      f.outside = true;
      return 'edge';
    }
    f.outside = outside;
    if (Math.hypot(goal.x - b.x, goal.y - b.y, goal.z - b.z) < 30) {
      f.index = (f.index + 1) % rings.length;
      f.score++;
      f.goal = rings[f.index];
      return 'pass';
    }
  }
  return f;
}
export function flightGuide(auto, touch) {
  if (auto) return '自動飛行 · 操作即可接手';
  return touch ? '左右轉向 · 上下調整高度 · 加速穿環' : 'A / D 轉向 · W 爬升 · S 下降 · G 自動飛行';
}
export function clockLabel(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return Math.floor(s / 60) + '∶' + String(s % 60).padStart(2, '0');
}
export function flightHUD(f, b, ship) {
  const $ = (id) => document.getElementById(id);
  $('mission').textContent = ship.name + ' · ' + (f.limited ? '限時試飛' : '自由飛行');
  $('tourCount').textContent = f.limited ? clockLabel(f.remaining) : '∞';
  $('tourTarget').textContent = f.age < 2.4 ? '甲板起飛' : f.goal.name;
  const diff = Math.round(f.goal.y - b.y);
  $('tourRegion').textContent = '通過 ' + f.score + ' 環';
  $('tourDist').textContent =
    Math.abs(diff) < 10 ? '高度適中' : (diff > 0 ? '爬升 ' : '下降 ') + Math.abs(diff) + ' m';
  $('progress').style.setProperty(
    '--at',
    (f.limited ? f.remaining / TRIAL_SECONDS : f.index / rings.length) * 100 + '%',
  );
}
