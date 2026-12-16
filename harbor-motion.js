// All motion lives on the transparent canvas. The print itself is never
// resampled or displaced. Coordinates follow the composition of each print.
// [bow foam x/y, aft waterline y, deck glint x/y, smoke sources x/y ...]
const hero = {
  DD: [708, 738, 600, 1004, 385, 1512, 366, 1615, 408],
  BB: [720, 733, 598, 954, 400, 1573, 351, 1647, 388],
  CL: [707, 727, 570, 982, 432, 1547, 321, 1626, 347],
  CV: [712, 747, 474, 1075, 430, 1558, 363],
};
const cards = {
  mutsuki: [64, 269, 234, 171, 169, 352, 117],
  fubuki: [47, 273, 229, 139, 155, 338, 102, 415, 126],
  kagero: [61, 264, 229, 174, 167, 378, 135, 453, 154],
  yukikaze: [63, 269, 237, 170, 168, 379, 125],
  akizuki: [61, 274, 232, 141, 169, 364, 125],
  kuma: [61, 271, 236, 146, 173, 347, 125, 401, 132, 450, 141],
  sendai: [59, 271, 232, 140, 169, 317, 126, 365, 131, 411, 138, 447, 144],
  myoko: [59, 272, 223, 144, 161, 368, 104, 433, 120],
  mogami: [53, 267, 228, 132, 166, 385, 109, 430, 126],
  tone: [60, 265, 217, 141, 167, 365, 114, 424, 132],
  haruna: [43, 274, 230, 141, 163, 407, 112],
  fuso: [54, 285, 255, 174, 184, 407, 132, 438, 140],
  nagato: [62, 289, 258, 188, 186, 415, 121, 442, 130],
  musashi: [56, 281, 242, 163, 147, 443, 91, 465, 100],
  yamato: [44, 267, 239, 176, 144, 438, 58],
  hosho: [54, 277, 247, 131, 154, 275, 137],
  kaga: [54, 283, 242, 146, 133, 333, 124],
  soryu: [62, 275, 236, 141, 146, 286, 114],
  hiryu: [64, 263, 227, 138, 138, 293, 122],
  shokaku: [63, 255, 220, 142, 148, 305, 117],
};
const tau = Math.PI * 2;
const ivory = '#fff5d6';

// Curls of foam sweeping across the front wave and the following swells.
const swells = [
  [287, 816, 418, 754, 532, 630, 674, 683],
  [410, 848, 603, 768, 600, 711, 683, 712],
  [667, 789, 841, 746, 886, 618, 1076, 660],
  [819, 844, 867, 782, 1069, 693, 1220, 751],
  [952, 820, 1113, 669, 1227, 720, 1319, 772],
  [1270, 835, 1458, 767, 1583, 643, 1765, 686],
  [1504, 841, 1663, 779, 1748, 612, 1914, 763],
  [1728, 796, 1833, 699, 1891, 754, 1962, 779],
];
function curve(a, b, c, d, t) {
  const v = 1 - t;
  return a * v * v * v + 3 * b * v * v * t + 3 * c * v * t * t + d * t * t * t;
}

function puffBrush(warm) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 112;
  const g = canvas.getContext('2d');
  const color = warm ? '249,216,163' : '55,66,84';
  for (let i = 0; i < 12; i++) {
    const r = 18 + (i % 5) * 3,
      x = 56 + Math.cos(i * 2.4) * i * 2,
      y = 56 + Math.sin(i * 2.4) * i * 1.7;
    const shade = g.createRadialGradient(x, y, 0, x, y, r);
    shade.addColorStop(0, 'rgba(' + color + ',.55)');
    shade.addColorStop(0.5, 'rgba(' + color + ',.32)');
    shade.addColorStop(1, 'rgba(' + color + ',0)');
    g.fillStyle = shade;
    g.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  return canvas;
}

export function createHarborMotion() {
  const canvas = document.getElementById('seaBreeze');
  const painting = document.getElementById('painting');
  const harbor = document.getElementById('harbor');
  const port = document.getElementById('port');
  const dialog = document.getElementById('window');
  Object.assign(canvas.style, { position: 'absolute', pointerEvents: 'none', zIndex: '-2' });
  const g = canvas.getContext('2d');
  if (!g) return () => {};
  const quiet = matchMedia('(prefers-reduced-motion: reduce)');
  const smoke = puffBrush(false),
    light = puffBrush(true);
  // Fixed phases keep the droplets coherent across camera/layout changes.
  const seeds = Array.from({ length: 240 }, () => [
    Math.random(),
    Math.random(),
    Math.random(),
    Math.random(),
  ]);
  let ship,
    mode,
    anchors,
    big,
    clock = 0,
    request = 0,
    last = 0,
    visible = true;
  let width, height, unit, lines;

  function erase() {
    g.save();
    g.resetTransform();
    g.clearRect(0, 0, canvas.width, canvas.height);
    g.restore();
  }

  // Reproduce the image's object-fit crop (including offscreen mobile edges).
  function measure() {
    const rect = painting.getBoundingClientRect(),
      outer = harbor.getBoundingClientRect();
    const w = rect.width,
      h = rect.height;
    if (!w || !h || !painting.naturalWidth) return false;
    const style = getComputedStyle(painting);
    const mask = style.maskImage || style.webkitMaskImage;
    Object.assign(canvas.style, {
      width: w + 'px',
      height: h + 'px',
      left: rect.left - outer.left + 'px',
      top: rect.top - outer.top + 'px',
      maskImage: mask,
      webkitMaskImage: mask,
    });
    const scale = Math.min(devicePixelRatio || 1, 1.7, 2048 / w, 1060 / h);
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    let drawW = w,
      drawH = h;
    if (style.objectFit === 'cover' || style.objectFit === 'contain') {
      const fit = style.objectFit === 'cover' ? Math.max : Math.min;
      const factor = fit(w / painting.naturalWidth, h / painting.naturalHeight);
      drawW = painting.naturalWidth * factor;
      drawH = painting.naturalHeight * factor;
    }
    const [px, py] = style.objectPosition
      .split(' ')
      .map((s) => (s.endsWith('%') ? parseFloat(s) / 100 : 0.5));
    const sx = canvas.width / w,
      sy = canvas.height / h;
    g.setTransform(
      (sx * drawW) / width,
      0,
      0,
      (sy * drawH) / height,
      sx * (w - drawW) * px,
      sy * (h - drawH) * py,
    );
    g.lineCap = 'round';
    return true;
  }

  function gleam(x, y, r, alpha) {
    g.globalAlpha = alpha;
    g.fillStyle = '#fffbed';
    g.beginPath();
    g.moveTo(x - r, y);
    g.quadraticCurveTo(x, y, x, y - r * 0.7);
    g.quadraticCurveTo(x, y, x + r, y);
    g.quadraticCurveTo(x, y, x, y + r * 0.7);
    g.quadraticCurveTo(x, y, x - r, y);
    g.fill();
  }

  function currents() {
    for (let i = 0; i < 156; i++) {
      const [phase, size, drift, pace] = seeds[i];
      const [x0, y0, x1, y1, x2, y2, x3, y3] = lines[i % lines.length];
      const a = (phase + clock * (0.07 + 0.12 * pace)) % 1;
      const intensity = Math.sin(Math.PI * a);
      const offset = unit * (drift * 35 - 6 + 6 * Math.sin(phase * tau + clock * 1.65));
      g.strokeStyle = i % 4 === 0 ? '#60b4c1' : ivory;
      g.globalAlpha = (0.26 + 0.42 * pace) * intensity;
      g.lineWidth = (1.25 + 3.65 * size) * unit;
      g.beginPath();
      let x, y;
      for (let j = 0; j <= 5; j++) {
        const t = Math.min(a + j * (0.004 + size * 0.016), 1);
        x = curve(x0, x1, x2, x3, t);
        y = curve(y0, y1, y2, y3, t) + offset + unit * 2 * Math.sin(t * 36 + phase * 24 + clock * 2.3);
        g.lineTo(x, y);
      }
      g.stroke();
      if (i % 4 === 1) {
        // A curling tip breaks into a handful of smaller beads as it passes.
        g.fillStyle = ivory;
        for (let j = 0; j < 5; j++) {
          const dx = (2.1 + j * 3.4) * unit;
          const dy = Math.sin(phase * 12 + clock * 3.2 + j * 0.68) * 9 * unit;
          g.beginPath();
          g.arc(x + dx, y + dy, (0.95 + size * 2.1) * unit, 0, tau);
          g.fill();
        }
      }
      const flash = Math.sin(phase * 28 + clock * (1.7 + size * 2.1));
      if (i % 3 === 0 && flash > 0.76)
        gleam(x, y, unit * (8 + size * 13), intensity * ((flash - 0.76) / 0.24) ** 2);
    }
  }

  function spray() {
    const [x0, y0] = anchors;
    const strength = 0.85 + 0.17 * Math.sin(3.28 * clock) + 0.13 * Math.cos(5.2 * clock);
    g.fillStyle = ivory;
    for (let i = 0; i < 213; i++) {
      const [phase, size, drift, pace] = seeds[i];
      const age = (phase + clock * (0.67 + pace * 0.57)) % 1;
      const left = big && i % 5 === 0;
      const offset = left ? -1 : 1;
      const distance = unit * (67 + drift * 338) * (left ? 0.46 : 1);
      const h = unit * (48 + pace * 135) * (left ? 0.76 : 1) * strength * (big ? 1 : 0.55);
      const x = x0 + offset * (distance * (age + 0.14) + 9 * unit * Math.sin(phase * 7 + age));
      const y = y0 - h * 4 * age * (1 - age) - distance * age * 0.23;
      const radius = unit * (1.15 + size ** 3 * 4.3);
      g.globalAlpha = Math.min(1, Math.sin(Math.PI * age) * 1.4) * (0.5 + 0.45 * size);
      g.beginPath();
      g.ellipse(
        x,
        y,
        radius * 0.88,
        radius * (1.1 + 1.16 * Math.abs(0.5 - age)),
        offset * (1.1 - age * 1.7),
        0,
        tau,
      );
      g.fill();
    }
  }

  function vapor() {
    for (let k = 5; k < anchors.length; k += 2) {
      for (let i = 0; i < 19; i++) {
        const u = (clock * 0.215 + i / 19) % 1,
          angle = i * 2.4 + clock * 1.14;
        const r = unit * (36 + 128 * u);
        const x = anchors[k] + unit * (469 * u + 6 * Math.sin(angle));
        const y = anchors[k + 1] + unit * (-122 * Math.pow(u, 0.74) + Math.cos(angle) * u * 27);
        g.globalAlpha = (big ? 0.29 : 0.18) * Math.sin(Math.PI * Math.sqrt(u));
        g.drawImage(smoke, x - r / 2, y - r / 2, r, r);
        g.globalAlpha *= 0.33;
        g.drawImage(light, x - r * 0.42, y - r * 0.56, r * 0.8, r * 0.65);
      }
    }
  }

  function deckLight() {
    const t = (clock + 5) % 7.6;
    if (t > 1.83) return;
    const x = anchors[3],
      y = anchors[4];
    const flash = Math.exp(-t * 6.7) * Math.min(1, t * 17);
    const r = unit * (77 + 44 * flash);
    if (flash > 0.01) {
      const glow = g.createRadialGradient(x, y, 0, x, y, r);
      glow.addColorStop(0, '#fffde6');
      glow.addColorStop(0.23, '#ffda77eb');
      glow.addColorStop(0.55, '#ff932d97');
      glow.addColorStop(1, '#ff882400');
      g.globalAlpha = flash * 1.39;
      g.fillStyle = glow;
      g.fillRect(x - r, y - r, r * 2, r * 2);
      gleam(x, y, r * 0.88, flash * 1.46);
    }
    for (let i = 0; i < 12; i++) {
      const [p, q] = seeds[i];
      const f = t / (1.14 + q * 0.68);
      if (f >= 1) continue;
      const size = unit * (25 + 118 * f);
      const px = x - unit * (Math.sqrt(f) * (61 + p * 136));
      const py = y + unit * (-f * 94 + Math.sin(i * 2.4) * f * 65);
      g.globalAlpha = Math.sin(Math.PI * Math.sqrt(f)) * 0.41;
      g.drawImage(i % 3 === 0 ? smoke : light, px - size / 2, py - size / 2, size, size);
    }
  }

  function frame(now) {
    request = requestAnimationFrame(frame);
    if (now - last < 31) return;
    clock += last ? Math.min((now - last) / 1000, 0.085) : 0;
    last = now;
    erase();
    vapor();
    currents();
    spray();
    if (mode === 'battle') deckLight();
  }

  function sync() {
    cancelAnimationFrame(request);
    request = last = 0;
    erase();
    if (
      !ship ||
      quiet.matches ||
      !visible ||
      document.hidden ||
      port.hidden ||
      dialog.open ||
      !painting.complete ||
      !measure()
    )
      return;
    request = requestAnimationFrame(frame);
  }
  const resize = new ResizeObserver(sync);
  resize.observe(harbor);
  resize.observe(painting);
  const states = new MutationObserver(sync);
  states.observe(dialog, { attributes: true, attributeFilter: ['open'] });
  states.observe(port, { attributes: true, attributeFilter: ['hidden'] });
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
  }).observe(harbor);
  painting.addEventListener('load', sync);
  document.addEventListener('visibilitychange', sync);
  quiet.addEventListener('change', sync);
  window.addEventListener('resize', sync);
  return function changeMotion(next, nextMode, enabled = true) {
    if (!enabled) {
      ship = null;
      return sync();
    }
    if (ship !== next || mode !== nextMode) clock = 0;
    ship = next;
    mode = nextMode;
    big = !harbor.classList.contains('alternate');
    width = big ? 1921 : 620;
    height = big ? 819 : 304;
    unit = height / 819;
    anchors = big ? hero[ship.type] : cards[ship.id];
    const [x, y, end] = anchors;
    lines = big
      ? [
          ...swells,
          [x, y, x + 135, y - 107, x + 239, y - 192, x + 399, y - 160],
          [x + 334, y - 83, x + 575, y - 74, 1624, end + 24, 1912, end + 9],
        ]
      : [
          [x, y, x + 58, y - 61, 139, y - 26, 204, y + 2],
          [174, y + 8, 290, y - 15, 395, end + 4, 620, end + 5],
          [0, y + 26, 170, y - 13, 224, 309, 395, 281],
          [203, 315, 336, 265, 463, 307, 498, end + 26],
          [364, 308, 474, 252, 524, 293, 630, end + 12],
        ];
    sync();
  };
}
