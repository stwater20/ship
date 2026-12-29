// Angles in degrees. Pose = left-facing alignment, pivot x/y and projected
// bounds in source pixels. The aircraft bank around their airframe, not the
// centre of the image margin. All lights and moving parts share that frame.
const red = '#ff3d1b',
  amber = '#ff921f',
  green = '#2efeaf',
  cyan = '#13c8ff',
  violet = '#c963ff';
const models = {
  scout: {
    pose: [44, 246, 199, 464, 463],
    rotors: [
      [153, 46, 117, 67, 0],
      [462, 107, 96, 55, 0],
      [57, 211, 112, 71, 0],
      [386, 274, 118, 69, 0],
    ],
    lights: [
      [37, 266, red],
      [398, 330, red],
      [208, 298, amber],
    ],
  },
  dart: {
    pose: [20, 240, 200, 498, 388],
    jet: [443, 113, -21],
    lights: [
      [129, 45, red],
      [459, 305, red],
    ],
  },
  swarm: {
    pose: [44, 266, 212, 438, 417],
    rotors: [
      [190, 86, 74, 43, -4, 3],
      [423, 157, 72, 44, 8, 3],
      [96, 218, 75, 53, -6, 3],
      [349, 296, 76, 52, 7, 3],
    ],
    lights: [
      [179, 302, red],
      [337, 106, red],
      [365, 17, amber],
    ],
  },
  armor: {
    pose: [29, 253, 163, 568, 408],
    rotors: [
      [90, 69, 64, 32, -6, 8],
      [391, 184, 76, 43, -3, 8],
    ],
    lights: [
      [83, 168, red],
      [463, 272, red],
      [498, 50, amber],
      [35, 325, red],
    ],
  },
  manta: {
    pose: [34, 204, 200, 436, 499],
    lights: [
      [484, 304, red],
      [76, 11, red],
      [49, 320, red],
    ],
  },
  boss: {
    pose: [21, 268, 204, 528, 529],
    rotors: [[452, 132, 55, 15, 66, 3]],
    lights: [
      [18, 20, red],
      [503, 394, red],
      [58, 304, red],
      [200, 203, amber],
    ],
  },
  warden: {
    pose: [51, 248, 195, 434, 453],
    rotors: [
      [182, 42, 103, 54, 0],
      [423, 76, 94, 51, 0],
      [46, 161, 94, 61, 0],
      [460, 233, 98, 64, 0],
      [118, 309, 108, 66, 0],
      [318, 342, 109, 66, 0],
    ],
    lights: [
      [241, 262, red],
      [214, 256, red],
      [182, 68, cyan],
      [461, 254, cyan],
      [317, 365, cyan],
      [110, 335, cyan],
    ],
  },
  medic: {
    pose: [34, 233, 122, 441, 387],
    rotors: [
      [79, 46, 57, 30, -7, 8],
      [427, 128, 59, 38, 2, 8],
    ],
    lights: [
      [73, 117, green],
      [466, 192, green],
      [206, 178, amber],
      [173, 225, green],
    ],
  },
  splitter: {
    pose: [45, 276, 177, 494, 478],
    rotors: [
      [114, 234, 82, 25, 63],
      [261, 287, 91, 28, 65],
    ],
    lights: [
      [82, 307, red],
      [213, 367, red],
      [13, 106, amber],
      [511, 252, amber],
    ],
  },
  jammer: {
    pose: [21, 271, 181, 539, 401],
    rotors: [
      [102, 185, 53, 23, 61, 3],
      [258, 260, 57, 26, 67, 3],
    ],
    lights: [
      [17, 74, violet],
      [488, 308, violet],
      [180, 275, red],
      [63, 342, red],
    ],
  },
  leviathan: {
    pose: [32, 261, 197, 513, 512],
    rotors: [
      [69, 157, 17, 12, 65, 10],
      [116, 193, 16, 12, 65, 10],
      [286, 294, 16, 12, 65, 10],
      [364, 326, 16, 12, 65, 10],
    ],
    lights: [
      [12, 54, red],
      [519, 331, red],
      [90, 345, red],
      [313, 109, amber],
      [389, 143, amber],
    ],
  },
};

let loading;
export function preloadDrones() {
  if (typeof globalThis.Image !== 'function') return Promise.resolve();
  return (loading ??= Promise.all(
    Object.entries(models).map(
      ([name, model]) =>
        new Promise((resolve) => {
          const sprite = new Image();
          sprite.onload = () => {
            model.sprite = sprite;
            resolve();
          };
          // A missing image must not prevent the rest of the fleet from drawing.
          sprite.onerror = () => resolve();
          sprite.src = new URL('./art/drone-' + name + '.webp', import.meta.url).href;
        }),
    ),
  ));
}

const rad = Math.PI / 180,
  full = 2 * Math.PI;
function glow(g, x, y, size, color) {
  const grad = g.createRadialGradient(x, y, 0, x, y, size);
  grad.addColorStop(0, '#fffde5');
  grad.addColorStop(0.18, color);
  grad.addColorStop(1, color + '00');
  g.fillStyle = grad;
  g.fillRect(x - size, y - size, 2 * size, 2 * size);
}

// The original blade tips form a sharp shutter sample. Counter-rotating
// translucent tracks over the hubs add continuous motion between frames.
function rotor(g, [x, y, rx, ry, angle, blades = 2], t) {
  g.save();
  g.translate(x, y);
  g.rotate(angle * rad);
  g.scale(rx, ry);
  g.rotate(t * (blades >= 8 ? 9 : 28) + x);
  g.beginPath();
  g.arc(0, 0, 1, 0, full);
  g.fillStyle = blades === 2 ? '#10142026' : '#0d111848';
  g.fill();
  for (let i = 0; i < blades; i++) {
    g.rotate(full / blades);
    g.beginPath();
    g.moveTo(0.16, 0);
    g.lineTo(0.86, -0.16);
    g.lineTo(0.99, -0.06);
    g.lineTo(0.98, 0.05);
    g.closePath();
    g.fillStyle = blades === 2 ? '#0a101970' : '#0a101998';
    g.fill();
    g.beginPath();
    g.arc(0, 0, 0.94, (-0.79 * full) / blades, -0.08);
    g.lineWidth = 0.045;
    g.strokeStyle = i % 2 === 0 ? '#fff1c59a' : '#a2afb991';
    g.stroke();
  }
  g.restore();
}

function exhaust(g, [x, y, angle], t) {
  g.save();
  g.translate(x, y);
  g.rotate(angle * rad);
  const length = 76 + 9 * Math.sin(t * 33) + 5 * Math.sin(t * 71);
  const flame = g.createLinearGradient(0, 0, length, 0);
  flame.addColorStop(0, '#fff5ab');
  flame.addColorStop(0.3, '#ff912bc4');
  flame.addColorStop(1, '#f73d1800');
  g.fillStyle = flame;
  g.beginPath();
  g.moveTo(0, -8);
  g.lineTo(length, 0);
  g.lineTo(0, 8);
  g.fill();
  g.restore();
}

function radome(g, t) {
  g.save();
  g.translate(278, 57);
  g.scale(79, 29);
  g.rotate(t * 3);
  g.beginPath();
  g.moveTo(0, 0);
  g.arc(0, 0, 1, -1.2, 0);
  g.fillStyle = '#6d309147';
  g.fill();
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(1, 0);
  g.lineWidth = 0.07;
  g.strokeStyle = '#f9eaffc9';
  g.stroke();
  g.restore();
  glow(g, 278 + 79 * Math.cos(t * 3), 57 + 29 * Math.sin(t * 3), 25, violet);
}

export function drawDrone(ctx, kind, x, y, width, time, bank = 0, flash = 0) {
  if (!(width > 0)) return;
  if (!loading) preloadDrones();
  const model = Object.hasOwn(models, kind) ? models[kind] : models.scout;
  const [angle, cx, cy, w, h] = model.pose;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(bank);
  ctx.scale(width / w, Math.min(width / w, (width * 0.73) / h));
  ctx.rotate(angle * rad);
  ctx.translate(-cx, -cy);
  if (model.sprite) {
    if (model.jet) exhaust(ctx, model.jet, time);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'medium';
    ctx.drawImage(model.sprite, 0, 0);
    if (model.rotors)
      for (let i = 0; i < model.rotors.length; i++) {
        rotor(ctx, model.rotors[i], i % 2 ? -time : time);
      }
    if (kind === 'jammer') radome(ctx, time);
    const opacity = ctx.globalAlpha;
    for (const [a, b, color] of model.lights) {
      const pulse = 0.5 + 0.5 * Math.sin(time * 6 + a * 0.03);
      ctx.globalAlpha = opacity * (0.62 + 0.38 * pulse);
      glow(ctx, a, b, 17 + 14 * pulse, color);
    }
    ctx.globalAlpha = opacity;
  } else {
    // Keep the target point visible while loading on slow connections.
    ctx.fillStyle = '#162438';
    ctx.beginPath();
    ctx.arc(cx, cy, 36, 0, full);
    ctx.fill();
    glow(ctx, cx, cy, 32, red);
  }
  if (flash > 0) {
    ctx.globalAlpha *= Math.min(1, flash);
    glow(ctx, cx, cy, 0.47 * w, '#fff9bb');
  }
  ctx.restore();
}
