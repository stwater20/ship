import { showPoints, updateDuelHUD, stageSummary, battleGuide, hitNotice } from './scoreboard.js';
// Heading-up nautical chart for devices without a WebGL context.
// The same helm, shorelines, scoring and route planner run in both renderers.
import { createAutopilot, voyageStart } from './autopilot.js';
import { advanceBoat } from './physics.js';
import { aircraftPose, strikeFlash, visibleWings } from './carrier-flight.js';
import { createDuel } from './duel.js';
import { createHelm, gearKeys, gearGuide, configureBridge } from './helm.js';
import { createFlight, deck, flightGuide, flightHUD } from './flight.js';
import { gameHeight } from './viewport.js';
import { legReward } from './fleet.js';
import { islets, isletSD, chapterGates, chapterStart } from './archipelago.js';
import {
  START,
  WORLD_X,
  WORLD_Z,
  GEO,
  TOUR_SPOTS,
  TW_COAST,
  islands,
  islandR,
  landSD,
  coastSD,
  clamp,
  mulberry32,
} from './geography.js';

const $ = (id) => document.getElementById(id);
const tau = Math.PI * 2;
const gold = '#ffd270',
  red = '#ff7961',
  ivory = '#fff4d5';
const distance = (p, q) => Math.hypot(p.x - q.x, p.z - q.z);
const archipelago = { islands: islets, landSD: () => -500, coastSD: isletSD };
const taiwan = { islands, landSD, coastSD };
const helm = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight'];
const actions = {
  KeyC: 'cam',
  KeyT: 'weather',
  KeyN: 'time',
  KeyM: 'sound',
  KeyP: 'pause',
  Escape: 'pause',
  KeyG: 'auto',
  KeyH: 'horn',
  KeyF: 'fire',
  Space: 'fire',
};

function disk(g, x, y, r, fill) {
  g.fillStyle = fill;
  g.beginPath();
  g.arc(x, y, r, 0, tau);
  g.fill();
}

function polygon(g, pairs, fill) {
  g.beginPath();
  for (const [x, y] of pairs) g.lineTo(x, y);
  g.closePath();
  g.fillStyle = fill;
  g.fill();
}

function label(g, x, y, text, color = ivory) {
  g.font = 'bold 14px "PingFang TC", sans-serif';
  g.textAlign = 'center';
  g.lineWidth = 4;
  g.strokeStyle = '#10293b';
  g.strokeText(text, x, y);
  g.fillStyle = color;
  g.fillText(text, x, y);
}

// Bake the contour lines and small engraved marks once per chart.
function makeChart(world) {
  const land = new Path2D(),
    hills = new Path2D(),
    forest = new Path2D(),
    waves = new Path2D();
  const rand = mulberry32(1947);
  if (world === taiwan) {
    // Follow the same coastal irregularities that the hull encounters.
    TW_COAST.forEach((p, i) => {
      const q = TW_COAST[(i + 1) % TW_COAST.length];
      const d = distance(p, q),
        dx = (q.x - p.x) / d,
        dz = (q.z - p.z) / d;
      for (let s = 0; s < d; s += 6) {
        const x = p.x + dx * s,
          z = p.z + dz * s,
          offset = landSD(x, z);
        land.lineTo(x + dz * offset, z - dx * offset);
      }
    });
    land.closePath();
  }
  for (const is of world.islands) {
    for (let j = 0; j < 3; j++) {
      const path = j ? hills : land;
      for (let i = 0; i < 84; i++) {
        const a = (tau * i) / 84,
          r = islandR(is, a) * (1 - j * 0.26);
        const x = is.x + r * Math.cos(a),
          z = is.z + r * Math.sin(a);
        if (!i) path.moveTo(x, z);
        else path.lineTo(x, z);
      }
      path.closePath();
    }
  }
  for (let i = 0; i < 4800; i++) {
    const x = rand() * 3600 - 1800,
      z = rand() * 4200 - 2100;
    if (world.coastSD(x, z) > 12) {
      for (let j = 0; j < 4; j++) {
        const h = 3 + rand() * 9,
          u = x + rand() * 18 - 9,
          v = z + rand() * 15 - 8;
        forest.moveTo(u - h * 0.55, v);
        forest.lineTo(u, v - h);
        forest.lineTo(u + h * 0.55, v);
        forest.closePath();
      }
    } else {
      waves.moveTo(x, z);
      for (let j = 0; j < 3; j++) waves.quadraticCurveTo(x + j * 7 + 3.5, z + 4, x + j * 7 + 7, z);
    }
  }
  return { land, hills, forest, waves };
}

function landmark(g, kind) {
  g.fillStyle = '#294945';
  g.fillRect(-16, -3, 32, 5);
  if (kind === 'gate') {
    g.fillStyle = '#d95434';
    for (const side of [-1, 1]) g.fillRect(side * 10 - 2, -27, 4, 26);
    g.fillRect(-14, -19, 28, 4);
    g.fillRect(-17, -27, 34, 4);
    polygon(
      g,
      [
        [-19, -31],
        [0, -29],
        [19, -31],
        [16, -26],
        [-16, -26],
      ],
      '#1c3546',
    );
  } else if (kind === 'pagoda') {
    g.fillRect(-1, -46, 2, 45);
    for (let i = 0; i < 4; i++) {
      const w = 16 - i * 2,
        top = -8 * i - 10;
      g.fillStyle = '#d95434';
      g.fillRect(-w + 4, top, 2 * w - 8, 7);
      g.fillStyle = ivory;
      g.fillRect(-w + 4, top, 2 * w - 8, 3);
      polygon(
        g,
        [
          [-w - 3, top],
          [0, top - 9],
          [w + 3, top],
          [w, top + 2],
          [-w, top + 2],
        ],
        '#1c3546',
      );
    }
  } else {
    polygon(
      g,
      [
        [-8, -3],
        [-5, -29],
        [5, -29],
        [8, -3],
      ],
      ivory,
    );
    g.fillStyle = '#bf3e2d';
    g.fillRect(-6, -21, 12, 6);
    g.fillRect(-7, -30, 14, 4);
    disk(g, 0, -34, 4, gold);
    polygon(
      g,
      [
        [-7, -37],
        [0, -43],
        [7, -37],
      ],
      '#b93524',
    );
  }
}

function coastline(g, chart, night, time) {
  g.lineJoin = 'round';
  g.lineWidth = 1;
  g.strokeStyle = '#c2ffff22';
  g.stroke(chart.waves);
  for (const [width, ink] of [
    [75, '#4fd8c41c'],
    [42, '#66e4d544'],
    [19 + 3 * Math.sin(time * 1.6), '#a7ffff68'],
    [10, '#f6dfac'],
  ]) {
    g.lineWidth = width;
    g.strokeStyle = ink;
    g.stroke(chart.land);
  }
  g.fillStyle = night ? '#465e60' : '#99b990';
  g.fill(chart.land);
  g.fillStyle = night ? '#384e50' : '#78a786';
  g.fill(chart.hills);
  g.fillStyle = night ? '#203b3c99' : '#34705d85';
  g.fill(chart.forest);
  g.strokeStyle = '#364b4366';
  g.lineWidth = 1.4;
  g.stroke(chart.land);
  g.stroke(chart.hills);
}

function drawSortie(g, s) {
  const tint = s.side === 'player' ? '#40e6ec' : red;
  for (let i = 0; i < 3; i++) {
    const p = aircraftPose(s, i);
    g.save();
    g.strokeStyle = tint;
    g.lineWidth = 1.7;
    if (p.scale > 1.2) {
      g.beginPath();
      for (let k = 0; k < 11; k++) {
        const q = aircraftPose(s, i, 8, s.age - 0.021 * k);
        g.lineTo(q.x, q.z);
      }
      g.globalAlpha = 0.65;
      g.stroke();
      g.globalAlpha = 1;
    }
    const flash = strikeFlash(s, i);
    if (flash > 0 && flash < 1) {
      g.strokeStyle = gold;
      g.lineWidth = 3;
      g.beginPath();
      for (const u of [Math.max(0, flash - 0.42), flash])
        g.lineTo(p.x + (s.to.x - p.x) * u, p.z + (s.to.z - p.z) * u);
      g.stroke();
    }
    g.translate(p.x, p.z);
    g.rotate(Math.PI - p.yaw);
    g.scale(p.scale * (1 - 0.22 * Math.abs(p.roll)), p.scale);
    g.strokeStyle = '#132941';
    g.lineWidth = 1.1;
    polygon(
      g,
      [
        [0, -5],
        [1, -4],
        [1, -2],
        [6, 0],
        [6, 1.4],
        [1, 0.8],
        [0.6, 3.5],
        [2, 4.4],
        [2, 5],
        [-2, 5],
        [-2, 4.4],
        [-0.6, 3.5],
        [-1, 0.8],
        [-6, 1.4],
        [-6, 0],
        [-1, -2],
        [-1, -4],
      ],
      ivory,
    );
    g.stroke();
    g.fillStyle = tint;
    for (const x of [-5, 4]) g.fillRect(x, 0, 1, 1.3);
    g.fillRect(-0.7, -2, 1.4, 4);
    g.restore();
  }
}

function drawVessel(g, spec, b, tint, time) {
  const half = { DD: 5.3, CL: 6.5, BB: 8.3, CV: 9.4 }[spec.type];
  const size = 0.9 + spec.index * 0.02;
  g.save();
  g.translate(b.x, b.z);
  g.rotate(Math.PI - b.yaw);
  g.scale(size, size);
  const wake = Math.abs(b.vF) * (b.boosting ? 6 : 4);
  for (let i = 0; i < 9 && wake > 0; i++) {
    const f = (time * 0.85 + i / 9) % 1,
      w = half + f * wake * 0.32;
    const y = (b.vF >= 0 ? 1 : -1) * (f * wake + 10);
    g.strokeStyle = 'rgba(238,255,248,' + 0.65 * (1 - f) + ')';
    g.lineWidth = 1 + (1 - f) * 4;
    g.beginPath();
    g.moveTo(-w, y);
    g.quadraticCurveTo(0, y + 16, w, y);
    g.stroke();
  }
  g.shadowColor = '#041f36bd';
  g.shadowBlur = 5;
  g.shadowOffsetY = 2;
  polygon(
    g,
    [
      [0, -35],
      [half, -19],
      [half, 18],
      [half * 0.6, 31],
      [-half * 0.6, 31],
      [-half, 18],
      [-half, -19],
    ],
    '#132940',
  );
  g.lineWidth = 1.7;
  g.strokeStyle = ivory;
  g.stroke();
  g.shadowBlur = g.shadowOffsetY = 0;
  g.fillStyle = '#cfa978';
  g.fillRect(-half + 1, -19, 2 * half - 2, 43);
  g.fillStyle = tint;
  if (spec.type === 'CV') {
    g.fillRect(-half, -28, 2 * half, 56);
    g.fillStyle = ivory;
    for (let j = -25; j <= 23; j += 7) g.fillRect(-1, j, 2, 4);
    g.fillStyle = '#30465a';
    g.fillRect(half - 3, -10, 5, 15);
  } else {
    g.fillRect(1 - half, -11, 2 * half - 2, 24);
    for (const y of [-17, 0, 9, 19]) disk(g, 0, y, half * 0.52, '#344658');
    g.fillStyle = ivory;
    g.fillRect(-half + 1, -10, 2 * half - 2, 6);
  }
  polygon(
    g,
    [
      [0, -48],
      [6, -39],
      [0, -42],
      [-6, -39],
    ],
    tint,
  );
  g.restore();
}

function burst(g, event, age) {
  const tint = event.side === 'rival' ? red : gold;
  g.save();
  g.translate(event.x, event.z);
  g.globalCompositeOperation = 'lighter';
  g.globalAlpha = clamp(1.6 - age, 0, 1);
  g.lineCap = 'round';
  for (let i = 0; i < 54; i++) {
    const a = (i * tau) / 54,
      r = (1 - Math.exp(-age * 3)) * (50 + (i % 5) * 14);
    const x = Math.cos(a) * r,
      y = Math.sin(a) * r;
    g.beginPath();
    g.moveTo(x * 0.82, y * 0.82 + age * age * 20);
    g.lineTo(x, y + age * age * 20);
    g.lineWidth = (i % 3) + 1;
    g.strokeStyle = i % 4 ? tint : '#68dee0';
    g.stroke();
  }
  g.restore();
}

function miniChart(g, chart, b, goal, match, spec) {
  g.save();
  g.setTransform(g.canvas.width / 180, 0, 0, g.canvas.height / 180, 0, 0);
  g.fillStyle = '#102b3f';
  g.fillRect(0, 0, 180, 180);
  g.translate(90, 90);
  for (const r of [30, 60, 86]) {
    g.strokeStyle = '#d8faf328';
    g.beginPath();
    g.arc(0, 0, r, 0, tau);
    g.stroke();
  }
  const scale = spec.type === 'CV' ? 0.053 : 0.08;
  g.save();
  g.scale(scale, scale);
  g.translate(-b.x, -b.z);
  g.fillStyle = '#57887b';
  g.fill(chart.land);
  g.restore();
  for (const p of [goal]) {
    if (!p) continue;
    const k = Math.min(scale, 78 / Math.max(distance(p, b), 1));
    disk(g, (p.x - b.x) * k, (p.z - b.z) * k, 5, match ? red : gold);
  }
  label(g, 0, -69, '北');
  g.rotate(Math.PI - b.yaw);
  polygon(
    g,
    [
      [0, -13],
      [7, 8],
      [0, 5],
      [-7, 8],
    ],
    ivory,
  );
  g.restore();
}

let dispose, audio;
export function startGame(options) {
  dispose?.();
  const { ship, voyage, stage, opponent } = options;
  const match = voyage.battle ? createDuel(options.stageIndex, ship, opponent) : null;
  const flight = voyage.flight ? createFlight(voyage.limited) : null;
  const engine = createHelm();
  const world = voyage.story || flight || match ? archipelago : taiwan;
  const pilot = createAutopilot({ coastSD: world.coastSD, worldX: WORLD_X, worldZ: WORLD_Z });
  const stops = voyage.story
    ? chapterGates.map((sea, i) => ({
        sea,
        name: options.chapters[i][0],
        desc: options.chapters[i][1],
        region: options.date,
      }))
    : TOUR_SPOTS;
  let index = voyage.start;
  const first = flight
    ? deck
    : match
      ? match.start
      : voyage.story
        ? chapterStart
        : index
          ? voyageStart(stops[index], coastSD)
          : START;
  const b = { ...first, vx: 0, vz: 0, vF: 0, speed: 0, yawRate: 0, throttle: 0, steer: 0, nitro: 1 };
  if (flight) flight.restart(b);
  const chart = makeChart(world);
  let impacts = [];
  let canvas = $('c');
  // A failed WebGL setup may already have claimed the original canvas.
  if (!canvas.getContext('2d')) {
    const fresh = canvas.cloneNode(false);
    canvas.replaceWith(fresh);
    canvas = fresh;
  }
  const g = canvas.getContext('2d'),
    mini = $('minimap').getContext('2d');
  const hud = $('hud'),
    stick = $('stick'),
    boost = $('tBoost');
  const controller = new AbortController();
  const listen = (el, name, fn) => el.addEventListener(name, fn, { signal: controller.signal });
  const keys = new Set(),
    fireworks = [];
  const touch = navigator.maxTouchPoints > 0;
  let pointer,
    joy,
    paused = false,
    auto,
    manual = true,
    clear = true,
    fire = false;
  let elapsed = 0,
    cooldown = 0,
    warning = -5,
    toastUntil = 0,
    guideUntil = 0;
  let muted = options.muted,
    night = match && (options.stageIndex === 0 || options.stageIndex === 3),
    weather = match && options.stageIndex === 2 ? 1 : 0,
    zoom = 0;
  let frameId,
    last,
    width,
    height,
    pixelRatio,
    finale = 0,
    shown;
  const goal = () => (flight ? flight.goal : match ? match.rival : stops[index].sea);

  function resize() {
    width = window.innerWidth;
    height = gameHeight;
    pixelRatio = options.quality === 'low' ? 1 : Math.min(2, devicePixelRatio);
    canvas.width = Math.round(width * pixelRatio);
    canvas.height = Math.round(height * pixelRatio);
    canvas.style.width = canvas.style.height = '100%';
  }
  function toast(message) {
    $('toast').textContent = message;
    $('toast').classList.add('show');
    toastUntil = elapsed + 1.65;
  }
  function sound(freq, duration = 0.35) {
    if (muted || !window.AudioContext) return;
    audio ??= new AudioContext();
    if (audio.state === 'suspended') audio.resume();
    const note = audio.createOscillator(),
      gain = audio.createGain(),
      start = audio.currentTime;
    note.frequency.value = freq;
    note.type = 'triangle';
    gain.gain.setValueAtTime(0.12, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
    note.connect(gain).connect(audio.destination);
    note.start();
    note.stop(start + duration);
  }
  function clearInputs() {
    keys.clear();
    pointer = joy = null;
    fire = false;
    $('knob').style.transform = '';
    boost.classList.remove('on');
  }
  function setAuto(value, notify = true) {
    pilot.reset();
    match?.resetPilot();
    if (!value && !flight) engine.set(b.throttle);
    auto = value;
    if (auto) {
      manual = false;
      clearInputs();
    }
    $('autoSea').setAttribute('aria-checked', String(auto));
    $('autoSea').title = auto ? '切換手動駕駛 (G)' : match ? '切換自動戰鬥 (G)' : '切換自動航行 (G)';
    if (flight) $('autoSea').title = '切換自動飛行 (G)';
    if (notify) {
      options.onMode(auto);
      toast(auto ? '已開啟自動模式' : '已接手駕駛');
    }
    $('guide').textContent = flight
      ? flightGuide(auto, touch)
      : match
        ? battleGuide(auto, touch, match)
        : touch
          ? '拖曳船舵即可接手'
          : auto
            ? 'WASD 接手 · C 海圖縮放 · 空白鍵 煙火'
            : gearGuide;
    $('guide').hidden = false;
    guideUntil = elapsed + 5;
  }
  function finish(ok) {
    dispose();
    options.onReturn(ok, elapsed - finale, clear, manual, match || flight);
  }
  dispose = () => {
    controller.abort();
    cancelAnimationFrame(frameId);
    clearInputs();
    hud.hidden = canvas.hidden = $('pause').hidden = true;
    $('markers').hidden = false;
    dispose = null;
  };
  function changeOrder(change) {
    if (flight) return;
    if (auto) setAuto(false, false);
    options.onMode(false);
    engine.step(change);
    toast('車鐘 · ' + engine.name);
    sound(865);
  }
  function act(action) {
    if (action === 'port') return finish(false);
    if (action === 'pause') {
      paused = !paused;
      $('pause').hidden = !paused;
      if (paused) {
        clearInputs();
        $('summary').textContent = flight
          ? ship.name + ' · ' + voyage.name + ' · 通過 ' + flight.score + ' 環'
          : match
            ? stageSummary(options, match)
            : ship.name + '　·　' + stops[index].name;
        $('resume').focus();
      }
      last = null;
      return;
    }
    if (paused || match?.result) return;
    if (action === 'ahead') changeOrder(1);
    if (action === 'astern') changeOrder(-1);
    if (action === 'stop') changeOrder(0);
    if (action === 'auto') setAuto(!auto);
    if (action === 'fire') fire = true;
    if (action === 'cam') {
      zoom = (zoom + 1) % 3;
      toast(['沿岸海圖', '近距海圖', '遠洋海圖'][zoom]);
    }
    if (action === 'weather') {
      weather = (weather + 1) % 3;
      toast(['晴朗', '起風', '雨天'][weather]);
    }
    if (action === 'time') {
      night = !night;
      toast(night ? '夜間海圖' : '日間海圖');
    }
    if (action === 'sound') {
      muted = !muted;
      options.onAudio(muted);
      sound(550);
    }
    if (action === 'horn') {
      sound(110, 1.5);
      sound(165, 1.5);
    }
  }

  listen(hud, 'click', (e) => {
    const button = e.target.closest('[data-act],#resume');
    if (!button) return;
    button.blur();
    act(button.id === 'resume' ? 'pause' : button.dataset.act);
  });
  listen(window, 'keydown', (e) => {
    if (e.altKey || e.metaKey || e.ctrlKey) return;
    if (paused && actions[e.code] !== 'pause') return;
    if (!flight && e.code in gearKeys) {
      e.preventDefault();
      if (!e.repeat) changeOrder(gearKeys[e.code]);
      return;
    }
    if (helm.includes(e.code) || actions[e.code]) e.preventDefault();
    if (auto && helm.includes(e.code)) setAuto(false);
    keys.add(e.code);
    if (!e.repeat && actions[e.code]) act(actions[e.code]);
  });
  listen(window, 'keyup', (e) => keys.delete(e.code));
  listen(window, 'blur', clearInputs);
  listen(window, 'resize', resize);
  listen(window, 'playresize', resize);
  listen(document, 'visibilitychange', () => {
    if (document.hidden && !paused) act('pause');
  });
  if (!flight) listen(canvas, 'pointerdown', () => act('fire'));

  function moveStick(e) {
    if (pointer !== e.pointerId || paused) return;
    const rect = stick.getBoundingClientRect();
    const x = ((e.clientX - rect.left) * 2) / rect.width - 1,
      y = ((e.clientY - rect.top) * 2) / rect.height - 1;
    const length = Math.max(1, Math.hypot(x, y));
    joy = { steer: x / length, thr: -y / length };
    if (!flight && Math.abs(joy.thr) > 0.18) engine.set(joy.thr * 1.15);
    $('knob').style.transform = 'translate(' + joy.steer * 34 + 'px,' + -joy.thr * 34 + 'px)';
  }
  listen(stick, 'pointerdown', (e) => {
    if (auto) setAuto(false);
    pointer = e.pointerId;
    stick.setPointerCapture(pointer);
    moveStick(e);
  });
  listen(stick, 'pointermove', moveStick);
  listen(stick, 'lostpointercapture', () => {
    pointer = joy = null;
    $('knob').style.transform = '';
  });
  listen(boost, 'pointerdown', (e) => {
    boost.setPointerCapture(e.pointerId);
    boost.classList.add('on');
  });
  listen(boost, 'lostpointercapture', () => boost.classList.remove('on'));

  const down = (a, b) => Number(keys.has(a) || keys.has(b));
  function warn(hit) {
    if (hit) clear = false;
    if (elapsed - warning < 2) return;
    warning = elapsed;
    toast(hit ? '接觸海岸，倒車後調整方向' : '已到航行邊界，請轉向');
  }
  function light(p) {
    fireworks.push({ x: p.x, z: p.z, side: p.side, at: elapsed });
    sound(p.side === 'rival' ? 330 : 660);
  }
  function tick(dt) {
    elapsed += dt;
    if (match?.result) {
      finale += dt;
      if (finale >= 2.3) finish(true);
      return;
    }
    const held = !!down('ShiftLeft', 'ShiftRight') || boost.classList.contains('on');
    if (flight) {
      if (fire) flight.restart(b);
      fire = false;
      const action = flight.step(b, dt, auto, {
        steer: joy?.steer ?? down('KeyD', 'ArrowRight') - down('KeyA', 'ArrowLeft'),
        thr: joy?.thr ?? down('KeyW', 'ArrowUp') - down('KeyS', 'ArrowDown'),
        boost: held,
      });
      if (action === 'finished') return finish(true);
      if (action === 'edge') toast('回轉至群島上空');
      if (action === 'pass') {
        sound(965);
        toast('穿環成功 · ' + flight.score);
      }
      return;
    }
    fire ||= keys.has('KeyF') || keys.has('Space');
    const input = auto
      ? match
        ? match.autoInput(b, dt)
        : pilot.steer(b, goal(), dt)
      : {
          thr: engine.thr,
          steer: joy?.steer ?? down('KeyD', 'ArrowRight') - down('KeyA', 'ArrowLeft'),
          boost: held,
        };
    advanceBoat(
      b,
      input,
      ship,
      dt,
      () => warn(true),
      () => warn(false),
      world,
    );
    if (match) {
      for (const e of match.update(b, dt, auto, fire, input.boost || held)) {
        if (e.air && e.type === 'fire') {
          sound(235, 0.55);
          continue;
        }
        impacts.push({ ...e, at: elapsed });
        if (e.type === 'fire') sound(125, 0.3);
        else {
          hitNotice(e, toast);
          if (e.type === 'hit') {
            showPoints(match);
            sound(75, 0.45);
          }
        }
      }
    } else {
      cooldown = Math.max(0, cooldown - dt);
      if (fire && !cooldown) {
        light(b);
        cooldown = 0.45;
      }
      if (distance(b, goal()) < 75) {
        options.onWaypoint();
        if (index === voyage.end) return finish(true);
        light(goal());
        toast('通過 ' + stops[index].name + '　+' + legReward + ' 研發點');
        index++;
      }
    }
    fire = false;
  }

  // The large chart rotates with the ship, while the small one stays north-up.
  function render() {
    const target = goal(),
      d = distance(b, target);
    const cx = width / 2,
      cy = height * (width < 600 ? 0.535 : 0.58);
    const scale =
      (flight ? 0.7 : 1) * clamp(Math.min(height, width * 1.55) / 615, 0.58, 1.65) * [1, 1.45, 0.68][zoom];
    const angle = (match ? Math.atan2(match.rival.x - b.x, match.rival.z - b.z) : b.yaw) - Math.PI,
      co = Math.cos(angle),
      si = Math.sin(angle);
    const project = (p) => [
      scale * ((p.x - b.x) * co - (p.z - b.z) * si),
      scale * ((p.x - b.x) * si + (p.z - b.z) * co),
    ];
    g.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    const water = g.createRadialGradient(cx, cy, 0, cx, cy, Math.hypot(cx, cy) * 1.25);
    water.addColorStop(0, night ? '#17556a' : '#338f9f');
    water.addColorStop(1, night ? '#081e34' : '#154665');
    g.fillStyle = water;
    g.fillRect(0, 0, width, height);
    g.save();
    g.translate(cx, cy);
    g.scale(scale, scale);
    g.rotate(angle);
    g.translate(-b.x, -b.z);
    g.lineWidth = 0.8 / scale;
    g.strokeStyle = '#e6f9ec23';
    g.beginPath();
    for (let i = -3200; i <= 3200; i += 100) {
      g.moveTo(i, -3200);
      g.lineTo(i, 3200);
      g.moveTo(-3200, i);
      g.lineTo(3200, i);
    }
    g.stroke();
    coastline(g, chart, night, elapsed);
    for (const [p, kind] of symbols) {
      const [x, y] = project(p);
      if (Math.abs(x) > cx + 50 || Math.abs(y) > height) continue;
      g.save();
      g.translate(p.x, p.z);
      g.rotate(-angle);
      landmark(g, kind);
      g.restore();
    }
    if (!match) {
      g.strokeStyle = '#fee7a8cc';
      g.setLineDash([8, 8]);
      g.lineDashOffset = -elapsed * 15;
      g.lineWidth = 2 / scale;
      g.beginPath();
      g.moveTo(b.x, b.z);
      for (const p of flight ? [] : pilot.route) g.lineTo(p.x, p.z);
      g.lineTo(target.x, target.z);
      g.stroke();
      g.setLineDash([]);
      if (!flight) {
        for (let i = voyage.start; i <= voyage.end; i++) {
          const p = stops[i].sea;
          if (i !== index) disk(g, p.x, p.z, 6, i < index ? '#9ce5cc' : '#e4f4ee9a');
        }
      }
      const radius = flight ? 30 : 75;
      disk(g, target.x, target.z, radius, d <= radius ? '#ffd97655' : '#ecc55f22');
      g.strokeStyle = gold;
      g.lineWidth = 2.4 / scale;
      g.stroke();
      disk(g, target.x, target.z, 16 + 4 * Math.sin(elapsed * 4), '#ffd5756e');
      disk(g, target.x, target.z, 10, '#19384d');
      disk(g, target.x, target.z, 6, gold);
    }
    if (flight) {
      drawVessel(g, ship, { ...deck, vF: 0, speed: 0 }, '#6ee8ff', elapsed);
      g.save();
      g.translate(b.x, b.z);
      g.rotate(-angle);
      g.scale(1 + b.y / 430, 1 + b.y / 430);
      polygon(
        g,
        [
          [0, -21],
          [4, -6],
          [22, 1],
          [22, 5],
          [4, 3],
          [2, 14],
          [8, 19],
          [-8, 19],
          [-2, 14],
          [-4, 3],
          [-22, 5],
          [-22, 1],
          [-4, -6],
        ],
        ivory,
      );
      disk(g, 0, -5, 3, '#e85332');
      g.restore();
    } else drawVessel(g, ship, b, '#6de2ce', elapsed);
    if (match) {
      drawVessel(g, opponent, match.rival, red, elapsed);
      for (const s of visibleWings(match, b)) drawSortie(g, s);
      for (const s of match.shots) {
        if (s.air) continue;
        const k = s.age / s.duration;
        for (let i = 10; i >= 0; i--) {
          const u = Math.max(0, k - i * 0.015);
          disk(
            g,
            s.from.x + (s.to.x - s.from.x) * u,
            s.from.z + (s.to.z - s.from.z) * u,
            6 - i * 0.5,
            s.side === 'player' ? gold : red,
          );
        }
      }
      impacts = impacts.filter((e) => elapsed - e.at < 0.65);
      for (const e of impacts) {
        const u = (elapsed - e.at) / 0.65;
        g.globalAlpha = 1 - u;
        disk(g, e.x, e.z, (e.type === 'hit' ? 40 : 21) * u, e.type === 'miss' ? '#afedff88' : '#ff772470');
        g.strokeStyle = e.type === 'miss' ? ivory : gold;
        g.lineWidth = 3;
        g.stroke();
      }
      g.globalAlpha = 1;
    }
    while (fireworks.length && elapsed - fireworks[0].at > 1.6) fireworks.shift();
    for (const f of fireworks) burst(g, f, elapsed - f.at);
    g.restore();

    if (weather) {
      g.strokeStyle = '#e9ffff62';
      g.lineWidth = 1;
      g.beginPath();
      for (let i = 0; i < 130 * weather; i++) {
        const x = (61 * i + elapsed * 86) % width,
          y = (37 * i * i + elapsed * (weather === 2 ? 365 : 9)) % height;
        g.moveTo(x, y);
        g.lineTo(x + 5, y + (weather === 2 ? 15 : 0));
      }
      g.stroke();
    }
    const [dx, dy] = project(target);
    const inset = width < 600 ? 235 : 90;
    const room = Math.min(
      1,
      (cx - 55) / (Math.abs(dx) || 1),
      Math.max(60, dy < 0 ? cy - inset : height - cy - 140) / (Math.abs(dy) || 1),
    );
    const tx = cx + dx * room,
      ty = cy + dy * room;
    if (room < 1) {
      g.save();
      g.translate(tx, ty);
      g.rotate(Math.atan2(dx, -dy));
      polygon(
        g,
        [
          [0, -12],
          [9, 8],
          [0, 4],
          [-9, 8],
        ],
        gold,
      );
      g.restore();
    }
    if (match) {
      const [x, y] = project(match.rival);
      const labelY = Math.abs(x) < 60 && y < 0 && y > -90 * scale ? 0 : y;
      label(g, cx + x, cy + labelY + 46 * scale + 14, '電腦 · ' + opponent.name, red);
    }
    if (match) updateDuelHUD(match, touch);
    else {
      const beacon = flight ? flight.goal.name : voyage.story ? '航點 0' + (index + 1) : stops[index].name;
      label(g, tx, ty + (dy > 0 ? 32 : -24), beacon, gold);
    }
    miniChart(mini, chart, b, target, match, ship);
    const hdg = (Math.round(((Math.PI - b.yaw) * 360) / tau) + 360) % 360;
    $('heading').textContent =
      ['北', '東北', '東', '東南', '南', '西南', '西', '西北'][Math.round(hdg / 45) % 8] +
      ' ' +
      String(hdg).padStart(3, '0') +
      '°';
    engine.render(b, auto, flight);
    $('weatherLabel').textContent = (night ? '夜間' : '日間') + '海圖 · ' + ['晴朗', '起風', '雨天'][weather];
    if (!match) $('fire').classList.remove('ready');
    $('fire').classList.toggle('cooling', (match?.cooldown ?? cooldown) > 0);
    if (flight) flightHUD(flight, b, ship);
    else if (!match && shown !== index) {
      shown = index;
      const stop = stops[index],
        count = voyage.end - voyage.start + 1;
      $('tourTarget').textContent = stop.name;
      $('tourCount').textContent = index - voyage.start + 1 + ' / ' + count;
      $('tourRegion').textContent = stop.region;
      $('chapter').textContent = stop.desc;
      $('progress').style.setProperty('--at', ((index - voyage.start) * 100) / count + '%');
    }
    if (!match && !flight)
      $('tourDist').textContent = world === taiwan ? (d / GEO.S).toFixed(1) + ' km' : Math.round(d) + ' m';
    if (elapsed >= toastUntil) $('toast').classList.remove('show');
    $('guide').hidden = elapsed >= guideUntil;
  }

  function frame(now) {
    frameId = requestAnimationFrame(frame);
    if (paused) return;
    let remaining = Math.min(0.2, (now - (last ?? now)) / 1000);
    last = now;
    while (remaining > 0) {
      const dt = Math.min(0.05, remaining);
      tick(dt);
      if (controller.signal.aborted) return;
      remaining -= dt;
    }
    render();
  }

  configureBridge(options, flight);
  for (const [act, title] of [
    ['cam', '海圖縮放 (C)'],
    ['time', '切換日夜 (N)'],
  ]) {
    const btn = hud.querySelector('[data-act="' + act + '"]');
    btn.title = title;
    btn.setAttribute('aria-label', title);
  }
  const symbols =
    world === archipelago
      ? [
          [islets[0], 'gate'],
          [islets[1], 'pagoda'],
          [islets[14], 'tower'],
        ]
      : stops.filter((p) => p.name.includes('燈塔') || p.id === 'bitou').map((p) => [p.lm, 'tower']);
  if (match) showPoints(match);
  $('mission').textContent = match
    ? '0' + (options.stageIndex + 1) + ' · ' + stage.short
    : ship.name + '　/　' + voyage.name;
  $('chapter').hidden = !!(match || flight);
  $('markers').hidden = $('opponentMark').hidden = $('pause').hidden = true;
  $('touch').hidden = !touch;
  $('toast').className = '';
  hud.hidden = canvas.hidden = false;
  setAuto(options.auto, false);
  resize();
  render();
  frameId = requestAnimationFrame(frame);
}
