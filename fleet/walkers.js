// Dockside residents on a 40-pixel grid. (0, 40) is the point between the feet.
const ink = '#161a35';
const gold = '#ffca57';
const cream = '#fff5c8';
const skin = '#ffcf91';
const blush = '#f68460';
const shade = '#d5825e';
const roles = {
  player: {
    jacket: ['#6f97bc', '#355380', '#222e56'],
    hair: ['#bb5b36', '#773737', '#40253b'],
    cap: [cream, '#f3dcba', '#bcadb2'],
    scarf: ['#ffd359', '#ff772c', '#b83a2a'],
    delay: 0,
  },
  engineer: {
    jacket: ['#df9c4d', '#a45436', '#5f3443'],
    hair: ['#e7c192', '#9a7963', '#583b41'],
    cap: ['#ffe695', '#e4993b', '#a1442e'],
    scarf: ['#80f0d1', '#308881', '#175063'],
    delay: 1.1,
  },
  sailor: {
    jacket: ['#fff3c9', '#dfdece', '#9498af'],
    hair: ['#65537a', '#42345c', '#292342'],
    cap: [cream, '#e3dddb', '#989aba'],
    scarf: ['#ffa675', '#dc4652', '#992447'],
    delay: 2.3,
  },
  vendor: {
    jacket: ['#a9ebb6', '#409886', '#235276'],
    hair: ['#ff9152', '#af4137', '#5d273b'],
    cap: ['#fcbb68', '#d76144', '#8f3441'],
    scarf: ['#ffcf95', '#ff7c6b', '#982947'],
    delay: 3.1,
  },
};
const { abs, sin, cos, round, PI } = Math;

function brush(ctx) {
  let previous;
  return (color, x, y, w = 1, h = 1) => {
    if (previous !== color) ctx.fillStyle = previous = color;
    ctx.fillRect(round(x), round(y), w, h);
  };
}

// Facing is one of the five views from front (0) to back (4). Left-facing
// poses share the same grid and are mirrored at draw time.
function person(p, actor, face, motion, breeze, blink, breath) {
  const { jacket: coat, hair, cap, scarf } = roles[actor];
  const engineer = actor === 'engineer',
    vendor = actor === 'vendor',
    sailor = actor === 'sailor';
  const side = face === 2,
    away = face >= 3,
    angled = face % 2;
  const swing = sin(motion * 2 * PI);
  const lift = abs(swing) > 0.55 ? -1 : 0;
  const lean = side ? 1 : 0;
  const head = lift + breath;
  const nose = [0, 3, 6, 5, 0][face];

  // The scarf lies behind the coat and flutters at its narrow end.
  if (actor === 'player') {
    for (let i = 0; i < 15; i++) {
      const y = 20 + lift + round((sin(breeze - i * 0.4) * i) / 6 - i * 0.19);
      const x = -4 - i;
      p(ink, x, y, 1, 5);
      p(scarf[2], x, y + 1, 1, 3);
      p(scarf[1], x, y + 1, 1, 2);
      p(scarf[0], x, y);
    }
  }

  function boot(s) {
    const stride = swing * s;
    const out = side ? 1 : 3;
    const x = round(s * out + stride * (side ? 5 : angled ? 3 : 0));
    const foot = 39 - (stride < -0.38 ? 2 : 0) - (side && s === 1 ? 1 : 0);
    const start = s * out;
    for (let i = 0; i < 6; i++) {
      const k = round(start + ((x - start) * i) / 5);
      p(ink, k - 3, 30 + i + lift, 6);
      p('#343a59', k - 2, 30 + i + lift, 4);
      p(coat[0], k - 2, 30 + i + lift);
    }
    p(ink, x - 3, foot - 4, 6, 4);
    p('#693947', x - 2, foot - 3, 4, 3);
    const toe = x - 3 + (side || angled ? 1 : 0);
    p(ink, toe, foot - 2, 6, 3);
    p('#8b4940', toe + 1, foot - 2, 4);
    p('#d78a4a', toe + 1, foot - 2, 2);
    p('#44283d', toe + 1, foot - 1, 4);
  }
  boot(1);
  boot(-1);

  function arm(s) {
    const reach = round(swing * s * (side ? 4 : angled ? 3 : 1));
    const x = s * (side ? 1 : 8);
    const y = 23 + lift;
    const hand = x - reach;
    const cuff = y + 6 - round(abs(reach) * 0.4) - (swing * s > 0.42 ? 1 : 0);
    for (let i = 0; i <= cuff - y; i++) {
      const armX = round(x - (reach * i) / (cuff - y));
      p(ink, armX - 3, y + i, 6);
      p(coat[2], armX - 2, y + i, 4);
      p(coat[1], armX - 2, y + i, 3);
      p(coat[0], armX - 2, y + i);
    }
    p(ink, hand - 3, cuff, 6, 4);
    p(engineer ? '#aa5832' : shade, hand - 2, cuff, 4, 3);
    p(engineer ? '#d89a48' : skin, hand - 2, cuff, 3, 2);
    p(cream, hand - 2, cuff, 2);
    p(actor === 'player' ? gold : coat[0], hand - 2, cuff - 2, 4);
    p(coat[0], x - 2, y - 1, 3);
    p(cream, x - 2, y, 1, 1);
    p(coat[1], x - 1, y + 1, 2, 1);
    p(ink, hand - 2, cuff + 3, 4);
    p(coat[0], hand - 2, cuff - 4, 2);
    if (engineer && s === -1) {
      p(ink, hand - 4, cuff - 6, 3, 11);
      p('#acb7b7', hand - 3, cuff - 5, 1, 9);
      p(ink, hand - 5, cuff - 8, 5, 4);
      p('#8ba5b9', hand - 5, cuff - 8, 1, 3);
      p(cream, hand - 1, cuff - 8, 1, 3);
      p('#adc8cf', hand - 4, cuff - 6, 3);
      p('#fdac49', hand - 3, cuff + 1, 3, 2);
      p('#fef1a6', hand - 3, cuff + 1);
    }
  }
  const nearArm = away && !angled ? 1 : -1;
  arm(-nearArm);
  const y = 21 + lift,
    width = side ? 6 : 7;
  p(ink, -width, y, width * 2, 12);
  p(coat[2], 1 - width, y, 2 * width - 2, 11);
  p(coat[1], 1 - width, y + 1, 2 * width - 5, 9);
  p(coat[0], 2 - width, y + 2, 2, 6);
  p(coat[0], 1 - width, y + 9, width - 1);
  if (vendor) {
    p(ink, -8, y + 9, 16, 4);
    p(coat[2], -7, y + 8, 14, 4);
    p(coat[1], -7, y + 9, 11, 3);
    p(coat[0], -7, y + 11, 13);
    if (!away) {
      const left = nose - 5;
      p('#e6b787', left, y + 3, side ? 4 : 8, 10);
      p('#ffeabd', left, y + 3, side ? 3 : 6, 9);
      p(scarf[1], left, y + 6, side ? 4 : 8, 1);
      p(ink, left + 1, y + 8, 2);
    }
  } else if (engineer) {
    p('#55303a', -width + 1, y + 8, width * 2 - 2, 2);
    p(gold, -3, y + 8, 3);
    p(ink, -5, y + 7, 4, 4);
    p('#b66c34', -4, y + 8, 2, 2);
    for (let j = 0; j < 7; j++) p('#4c303b', j - 4, y + 7 - j, 2, 1);
  } else if (away || sailor) {
    p(sailor ? '#375078' : '#b5bfd0', -width + 1, y + 2, 2 * width - 2, 4);
    p('#31557b', 2 - width, y + 2, width * 2 - 4, 3);
    p(cream, 2 - width, y + 2, 2 * width - 4);
    p(cream, -2, y + 4, 4);
    if (sailor) p('#48658a', 1 - width, y + 8, 2 * width - 2);
  } else {
    p('#f7dbac', nose - 5, y + 2, side ? 4 : 10);
    p('#aababf', nose - 4, y + 3, side ? 3 : 8);
    p(ink, nose - 1, y + 3, 2, 7);
    for (const v of [5, 8]) {
      p(gold, nose - 3, y + v, 2);
      if (nose < 3) p('#df9448', nose + 2, y + v, 2);
    }
    p(cream, nose - 3, y + 5);
  }
  arm(nearArm);
  const collar = 19 + lift;
  p(ink, -7, collar, 14, 5);
  p(scarf[2], -6, collar + 1, 12, 3);
  p(scarf[1], -6, collar + 1, 11, 2);
  p(scarf[0], -5, collar + 2, 6);
  p(scarf[1], -3, collar + 3, 5);
  p('#fff3b7', -4, collar + 2, 2);
  if (away || sailor) {
    p(scarf[2], -2, collar + 3, 4, 3);
    p(scarf[1], -2, collar + 3, 2, 2);
  }

  // Cheeks, ears, fringe and hair. The side and rear views occlude the far eye.
  const H = (color, x, y, w, h) => p(color, x + lean, y + head, w, h);
  H(ink, -8, 6, 16, 14);
  H(ink, -9, 9, 18, 9);
  H(ink, -6, 19, 13, 2);
  H(hair[2], -8, 9, 16, 8);
  H(hair[1], -7, 10, 14, 8);
  H(hair[2], -7, 17, 14, 2);
  if (!away) {
    const left = -7 + nose;
    H(shade, left, 10, 15 - nose, 9);
    H(skin, left + 1, 12, 14 - nose, 6);
    H(skin, left + 2, 18, 11 - nose, 2);
    H(cream, left + 2, 18, 3);
    H(shade, left - 1, 14, 3, 4);
    H(skin, left - 1, 14, 2, 2);
    H(hair[2], left, 10, 3, 4);
    H(hair[2], left + 2, 10, 4, 2);
    H(hair[1], left + 4, 10, 2, 1);
    if (side) H(skin, 8, 15, 1, 2);
    else H(hair[2], 7, 10, 1, 4);
    const eye = (x) => {
      if (blink) H(ink, x, 15, 3, 1);
      else {
        H(ink, x, 13, 3, 4);
        H('#695474', x + 1, 16, 2, 1);
        H('#fffced', x + 1, 13);
      }
      H(blush, x, 17, 2);
    };
    eye(side ? 4 : left + 2);
    if (!side) eye(nose ? 5 : 2);
    if (!engineer) H('#aa5849', side ? 7 : nose - 1, 18, 2);
    else {
      H('#a18e81', nose - 3, 17, side ? 5 : 6, 2);
      H(cream, nose - 2, 17, side ? 3 : 4);
    }
  } else {
    for (let j = -7; j < 6; j += 3) {
      const offset = j % 2;
      H(hair[0], j, 11, 2, 2 + offset);
      H(hair[2], j + 1, 14 + offset, 2, 4);
      H(hair[1], j, 16 + offset, 1, 3);
    }
    if (angled) {
      H(ink, 5, 11, 4, 8);
      H(shade, 5, 13, 3, 5);
      H(skin, 6, 13, 2, 4);
      H(skin, 4, 14, 2, 3);
      H(cream, 5, 14);
      H(shade, 4, 16);
      H(hair[2], 5, 10, 2, 3);
      H(hair[0], 5, 11);
    }
  }
  if (side || away || vendor) {
    H(ink, -9, 10, 3, 9);
    H(hair[1], -8, 12, 2, 6);
    H(hair[0], -8, 12, 1, 3);
    H(hair[0], -7, 13, 2);
    H(hair[2], -7, 17, 3, 2);
  }
  if (vendor) {
    H(ink, -10, 5, 20, 7);
    H(ink, -8, 3, 16, 9);
    H(hair[1], -9, 6, 18, 5);
    H(hair[0], -7, 4, 14, 4);
    H(hair[2], -7, 9, 15, 2);
    H(ink, -6, 0, 9, 5);
    H(ink, -7, 1, 11, 3);
    H(hair[1], -6, 2, 9, 3);
    H(hair[0], -5, 1, 6, 2);
    H(cream, -4, 1, 3);
    H(cream, -5, 4, 8);
    H(hair[1], -5, 7, 7, 2);
    H('#ffce72', -6, 6, 4);
    H('#ffce72', -8, 7, 2);
    H(ink, -10, 8, 7, 4);
    H(ink, -9, 7, 5, 6);
    H('#ff7b65', -8, 7, 3, 6);
    H('#fe6658', -10, 9, 7, 2);
    H(gold, -8, 9, 3, 2);
    H(cream, -8, 9);
  } else {
    // Ivory officer's peaked cap, broad sailor's cap or copper goggles.
    const brim = sailor ? 9 : 10;
    H(ink, -5, 0, 10);
    H(ink, -7, 1, 14, 3);
    H(ink, -9, 2, 18, 5);
    H(ink, -brim, 3, brim * 2, 5);
    H(ink, -8, 8, 16, 3);
    H(cap[2], -brim + 1, 3, brim * 2 - 2, 5);
    H(cap[1], -8, 2, 16, 4);
    H(cap[0], -5, 1, 10, 3);
    H(cap[0], -7, 2, 13, 2);
    H(cream, -5, 1, 7);
    H(cap[0], -brim + 1, 4, 9, 2);
    H(cap[2], -6, 6, 14);
    H(cap[2], brim - 2, 4, 1, 3);
    H(cap[2], brim - 4, 5, 2, 2);
    H(cap[1], -8, 5, 2);
    H(cap[1], -5, 6, 4);
    H(cream, -7, 3, 4);
    H(ink, -8, 7, 16, 2);
    H('#354365', -7, 8, 14);
    if (angled && away) {
      H(ink, 8, 8, 4, 3);
      H(cap[2], 8, 8, 3);
      H('#425475', 8, 9, 3);
      H(gold, 6, 7, 2);
    }
    if (engineer) {
      for (const x of [-6 + nose, 1 + nose]) {
        if (x > 5 || away) continue;
        H(ink, x, 5, 6, 5);
        H('#ffc565', x + 1, 5, 4, 5);
        H('#195374', x + 1, 6, 4, 3);
        H('#5fbbce', x + 1, 6, 2, 3);
        H(cream, x + 1, 6, 2);
      }
    } else if (!sailor && !away) {
      H(ink, -8 + nose, 9, 16, 2);
      H(ink, -6 + nose, 11, 13, 1);
      H('#65768d', -7 + nose, 9, 12, 1);
      H('#293453', -5 + nose, 10, 12);
      H(ink, nose - 2, 5, 5, 4);
      H(ink, nose - 3, 6, 7, 2);
      H(gold, nose - 1, 5, 3, 4);
      H(cream, nose - 1, 5, 2);
      H(gold, nose - 2, 7, 5);
      H('#bd6432', nose, 7);
      H(ink, nose - 2, 10, 6);
    } else if (sailor) {
      H('#304872', -8, 6, 16, 3);
      H(cream, -8, 7, 16);
      H('#ffa24c', -7, 6, 2, 3);
    } else {
      H(gold, -2, 8, 4);
    }
  }
}

function cat(p, face, motion, breeze, blink) {
  const side = face === 2,
    away = face >= 3;
  const swing = sin(motion * 2 * PI);
  const back = side ? -4 : face % 2 ? -2 : 0;
  const light = '#ffcb58',
    fur = '#fa8e2d',
    shadow = '#b74a28';
  function tail() {
    const points = [];
    for (let i = 0; i < 12; i++) {
      const x = back - 3 - round(sin(i * 0.24) * 4 + i * 0.21 + cos(breeze + i * 0.1) * i * 0.22);
      const y = 36 - round(i * 0.84);
      p(ink, x - 1, y - 1, 4, 4);
      points.push([i, x, y]);
    }
    for (const [i, x, y] of points) p(i > 9 ? cream : i % 5 > 2 ? shadow : fur, x, y, 2, 2);
  }
  if (!away) tail();
  for (let i = 0; i < 4; i++) {
    const x = (i > 1 ? back - 1 : -back + 1) + (i % 2 ? 2 : -2) + round(swing * (i % 2 ? 1 : -1));
    const y = 39 - ((i % 2 ? 1 : -1) * swing > 0.36 ? 1 : 0);
    p(ink, x - 2, 35, 4, y - 34);
    p(i % 2 ? cream : '#ddac79', x - 1, y - 2, 2, 2);
  }
  p(ink, back - 5, 29, 10 - 2 * back, 8);
  p(shadow, back - 4, 30, 8 - 2 * back, 6);
  p(fur, back - 4, 30, 8 - 2 * back, 5);
  p(light, back - 4, 30, 6 - 2 * back, 2);
  p(cream, -back, 33, 3, 4);
  p(shadow, back - 2, 30, 2, 4);
  p(shadow, back + 1, 30, 2, 3);
  const h = -back + (side ? 2 : 0);
  const v = abs(swing) > 0.55 ? -1 : 0;
  const H = (col, x, y, w, height) => p(col, h + x, v + y, w, height);
  H(ink, -6, 26, 12, 7);
  H(ink, -5, 25, 10, 9);
  for (const x of [-5, 2]) {
    H(ink, x, 22, 3, 5);
    H(light, x + 1, 23, 1, 3);
    H(blush, x + 1, 24, 2, 2);
  }
  H(shadow, -5, 26, 10, 6);
  H(fur, -4, 26, 9, 5);
  H(light, -4, 25, 7, 4);
  for (const x of [-2, 0, 2]) H(shadow, x, 25, 1, x === 0 ? 3 : 2);
  if (!away) {
    const n = side ? 2 : face ? 1 : 0;
    H(cream, -4 + n, 30, 8 - n, 3);
    const eye = (x) => {
      H(ink, x, blink ? 30 : 28, 2, blink ? 1 : 3);
      if (!blink) H(cream, x + 1, 28);
    };
    eye(side ? 1 : -4 + n);
    if (!side) eye(2 + n);
    H('#96403c', side ? 4 : n - 1, 31, 2);
    H('#ec563a', n - 4, 33, 8 - n, 1);
    H(gold, n - 1, 34, 2);
  } else tail();
}

let surface;
const W = 44,
  H = 46;
function shadow(p, pet) {
  const width = pet ? 10 : 12;
  for (let y = -3; y <= 3; y++) {
    const a = round(Math.sqrt(1 - (y * y) / 10) * width);
    p('#130f2b46', -a + 2, 40 + y, 2 * a);
  }
  p('#110d2866', -width + 3, 39, 2 * width - 4, 2);
}

// step counts complete gait cycles, with -1 for idle. The actor's feet stay
// anchored while the head, arms, stride, scarf and tabby tail move independently.
export function drawWalker(ctx, actor, x, y, size, dx = 0, dy = 1, step = -1, t = 0) {
  const pet = actor === 'cat';
  if (!pet && !Object.hasOwn(roles, actor)) return;
  const time = t + (roles[actor]?.delay ?? 0.6);
  const angle = Math.atan2(abs(dx), dy);
  const face = round((angle * 4) / PI);
  const blink = time % 3.95 > 3.78;
  const breath = step < 0 && sin(time * 2.8) > 0.55 ? 1 : 0;
  const scale = size / 40;

  // Compose before scaling to keep seams out of the pixel grid on retina screens.
  if (!surface && ctx.canvas?.ownerDocument) {
    surface = ctx.canvas.ownerDocument.createElement('canvas');
    surface.width = W;
    surface.height = H;
  }
  const c = surface ? surface.getContext('2d') : ctx;
  ctx.save();
  ctx.translate(round(x), round(y));
  ctx.scale((dx < 0 ? -1 : 1) * scale, scale);
  c.save();
  if (surface) {
    c.clearRect(0, 0, W, H);
    c.translate(22, 2);
  } else c.translate(0, -40);
  const p = brush(c);
  shadow(p, pet);
  if (pet) cat(p, face, Math.max(0, step), time * 3, blink);
  else person(p, actor, face, Math.max(0, step), time * 4, blink, breath);
  c.restore();
  if (surface) {
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(surface, -22, -42);
  }
  ctx.restore();
}
