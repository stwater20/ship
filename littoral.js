// Small, seeded paint atlases for both the Taiwan coast and the fictional islands.
// They remain in world space and mipmap down to the distant ridges.
import { mulberry32 } from './geography.js';

const tau = Math.PI * 2;
const paper = new WeakMap();
function rockTexture(THREE) {
  if (paper.has(THREE)) return paper.get(THREE);
  const n = 256,
    pixels = new Uint8Array(n * n * 4);
  const random = mulberry32(15291);
  const grain = Float32Array.from({ length: n * n }, random);
  function noise(x, z, unit) {
    x /= unit;
    z /= unit;
    const i = Math.floor(x),
      j = Math.floor(z);
    const dx = x - i,
      dz = z - j;
    const sample = (u, v) => grain[((u * unit) & 255) + n * ((v * unit) & 255)];
    return (
      (sample(i, j) * (1 - dx) + sample(i + 1, j) * dx) * (1 - dz) +
      (sample(i, j + 1) * (1 - dx) + sample(i + 1, j + 1) * dx) * dz
    );
  }
  for (let z = 0, p = 0; z < n; z++)
    for (let x = 0; x < n; x++) {
      const bend = noise(x, z, 32) * 9 + noise(x, z, 8) * 3;
      const edge = noise(x + bend, z, 4);
      const light =
        noise(x, z, 64) * 0.31 + noise(x, z, 16) * 0.25 + edge * 0.2 + noise(x, z, 2) * 0.14 + random() * 0.1;
      const shade = Math.min(255, Math.max(60, 23 + light * 287 + (edge > 0.6 ? 22 : -11)));
      pixels[p++] = shade;
      pixels[p++] = Math.min(255, shade + 9);
      pixels[p++] = Math.min(255, shade + 15);
      pixels[p++] = 255;
    }
  const texture = new THREE.DataTexture(pixels, n, n);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  paper.set(THREE, texture);
  return texture;
}

export function coastMaterial(THREE) {
  return new THREE.MeshLambertMaterial({
    vertexColors: true,
    map: rockTexture(THREE),
    color: new THREE.Color(1.46, 1.39, 1.33),
    side: THREE.DoubleSide,
  });
}

// Oblique projection keeps the striations visible on slopes as well as beaches.
export function coastUVs(THREE, geometry) {
  const pos = geometry.attributes.position;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    uv[i * 2] = (pos.getX(i) - 0.43 * y) / 87;
    uv[i * 2 + 1] = (pos.getZ(i) + 0.76 * y) / 87;
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

// Two rows of alternates: wind-bent black pine, broadleaf, cedar and cherry.
// Dark stems, each branch's cast shade and dappled paint flecks are baked once.
function foliageAtlas(THREE) {
  const tile = 160;
  const canvas = document.createElement('canvas');
  canvas.width = tile * 4;
  canvas.height = tile * 2;
  const g = canvas.getContext('2d');
  const r = mulberry32(7215);
  const tones = [
    ['#122f36', '#1c5044', '#337052', '#558c50', '#99af5b', '#d5cd79'],
    ['#12343a', '#185647', '#367254', '#6b994f', '#a6bd5b', '#dce284'],
    ['#132e3c', '#194748', '#245e52', '#46795b', '#79a457', '#c3bf6a'],
    ['#652f4c', '#9c5163', '#c27283', '#f49aa1', '#ffb9b5', '#ffefe1'],
  ];
  function dab(x, y, w, h, tint) {
    g.fillStyle = tint;
    g.beginPath();
    g.ellipse(x, y, w, h, 0, 0, tau);
    g.fill();
  }
  function crown(x, y, w, h, palette) {
    // A penumbra under each tier, an uneven rim, then flecks on the sunward side.
    dab(x, y + h * 0.13, w * 0.83, h * 0.85, palette[0]);
    for (let i = 0; i < 29; i++) {
      const a = i * 0.56;
      const d = 0.5 + r() * 0.33;
      const u = Math.cos(a) * d,
        v = Math.sin(a) * d;
      const size = 0.13 + r() * 0.27;
      dab(x + u * w, y + v * h, w * size, h * size, palette[Math.max(0, Math.floor(2 - v * 1.8 - u * 0.4))]);
    }
    for (let i = 0; i < 125; i++) {
      const a = r() * tau,
        d = Math.sqrt(r()) * 1.07;
      const u = Math.cos(a) * d,
        v = Math.sin(a) * d;
      const size = 0.3 + r() * 1.75;
      const c = Math.max(0, Math.min(5, Math.floor(1.7 - 2 * v - 0.58 * u + r() * 1.8)));
      dab(x + u * w, y + v * h, size * 1.25, size * 0.77, palette[c]);
    }
  }
  for (let i = 0; i < 8; i++) {
    g.save();
    g.translate((i % 4) * tile, Math.floor(i / 4) * tile);
    g.beginPath();
    g.rect(2, 2, tile - 4, tile - 4);
    g.clip();
    const kind = i % 4;
    const bend = (i < 4 ? -1 : 1) * (kind === 0 ? 18 : 5);
    g.lineCap = 'round';
    function limb(x, y, X, Y, width, tint) {
      g.strokeStyle = tint;
      g.lineWidth = width;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(X, Y);
      g.stroke();
    }
    limb(80, 156, 80 + bend, 60, 6, '#3d342a');
    limb(78, 156, 78 + bend, 60, 1.3, '#a28859');
    const count = kind === 2 ? 18 : kind === 0 ? 9 : 16;
    const branches = [];
    for (let j = 0; j < count; j++) {
      const t = j / (count - 1),
        side = j % 2 ? 1 : -1;
      const width =
        kind === 2 ? 37 * (1 - t * 0.87) : kind === 0 ? 51 * (1 - t * 0.46) : 52 * Math.sin(1.04 + t * 2.06);
      const x = 80 + bend * (0.54 + t * 0.46) + side * width * r() * 0.87;
      const y = (kind === 0 ? 95 : 119) * (1 - t) + (kind === 2 ? 14 : 34) * t + r() * 9;
      limb(80 + bend * 0.59, Math.min(y + 25, 125), x, y, 2.8, '#55422e');
      const w = kind === 2 ? 8 + width * 0.52 : 19 + r() * 13;
      branches.push([x, y, w, w * (kind === 0 ? 0.34 : kind === 2 ? 0.59 : 0.77), tones[kind]]);
    }
    branches.forEach((a) => crown(...a));
    g.restore();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

const foliage = new WeakMap();
export function forestLight(THREE, day, dusk, storm, night) {
  const mat = foliage.get(THREE);
  if (!mat) return;
  const factor = 1 - storm * 0.61;
  mat.color.setRGB(
    (0.071 + day * 1.13 + dusk * 0.23) * factor,
    (0.12 + day * 0.96 - dusk * day * 0.62) * factor,
    (0.17 + day * 0.83 + night * 0.25 - dusk * day * 0.44) * factor,
  );
}

// Individual crossed cutouts follow the actual ground. Each sector is a
// single draw call and can be culled even on an extended coastal voyage.
export function coastalForest(THREE, scene) {
  const rand = mulberry32(10233);
  const sectors = new Map();
  function plant(x, y, z, size, kind, light = 1) {
    const key = Math.floor(x / 560) + 32 * Math.floor(z / 560);
    if (!sectors.has(key)) sectors.set(key, { xyz: [], uv: [], rgb: [], indices: [] });
    const { xyz, uv, rgb, indices } = sectors.get(key);
    const u = kind * 0.25,
      v = rand() < 0.5 ? 0 : 0.5;
    const shade = light * (0.8 + rand() * 0.35);
    const warm = rand();
    const r = size * (kind === 2 ? 0.38 : 0.54);
    const angle = rand() * Math.PI;
    for (const rot of [angle, angle + Math.PI / 2]) {
      const base = xyz.length / 3;
      const dx = r * Math.cos(rot),
        dz = r * Math.sin(rot);
      const lo = y - size * 0.24,
        hi = y + size * 0.86;
      xyz.push(x - dx, lo, z - dz, x + dx, lo, z + dz, x + dx, hi, z + dz, x - dx, hi, z - dz);
      uv.push(u, v, u + 0.25, v, u + 0.25, v + 0.5, u, v + 0.5);
      for (const k of [0.48, 0.48, 1.22, 1.22]) {
        const q = shade * k * 187;
        rgb.push(q * (0.76 + 0.35 * warm), q, q * (1.24 - 0.39 * warm));
      }
      indices.push(base, base + 1, base + 2, base + 2, base + 3, base);
    }
  }
  function finish() {
    if (!foliage.has(THREE))
      foliage.set(
        THREE,
        new THREE.MeshBasicMaterial({
          map: foliageAtlas(THREE),
          vertexColors: true,
          alphaTest: 0.33,
          side: THREE.DoubleSide,
        }),
      );
    for (const { xyz, rgb, uv, indices } of sectors.values()) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3));
      g.setAttribute('color', new THREE.BufferAttribute(new Uint8ClampedArray(rgb), 3, true));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(indices);
      const mesh = new THREE.Mesh(g, foliage.get(THREE));
      mesh.name = 'Coastal canopy';
      scene.add(mesh);
    }
    sectors.clear();
  }
  return { plant, finish };
}

// A repeating strip of painted cumulus. Alpha holds coverage, red carries
// sunward shading so the very same bank can catch gold, blue or storm light.
export function cloudBanks(THREE) {
  const canvas = document.createElement('canvas');
  const width = (canvas.width = 3072),
    height = (canvas.height = 192);
  const g = canvas.getContext('2d'),
    rand = mulberry32(82825);
  const value = (n) => `rgb(${n},${n},${n})`;
  function puff(x, y, w, h, shading) {
    g.fillStyle = shading;
    g.beginPath();
    g.ellipse(x, height - y, w, h, 0, 0, tau);
    g.fill();
  }
  // Angular width and elevation stored at the same scale. Repaint any banks
  // straddling north from the same seed to avoid a seam in the panorama.
  for (let i = 0; i < 19; i++) {
    const x = (i * width) / 19 + rand() * 128,
      y = 16 + rand() * 23;
    const scale = 0.4 + rand() * 0.85;
    const lobes = [];
    for (let k = -6; k <= 6; k++) {
      const v = 1 - Math.abs(k) / 7;
      const w = (15 + v * 24) * scale * (0.6 + rand() * 0.7);
      lobes.push([
        x + k * 17 * scale,
        y + (v * v * (8 + rand() * 30) + 8) * scale,
        w,
        w * (0.56 + rand() * 0.55),
      ]);
    }
    lobes.sort((a, b) => b[1] - a[1]);
    for (const offset of [0, x > width / 2 ? -width : width]) {
      if (offset && x > 270 && x < width - 270) continue;
      const r = mulberry32(834 + i * 7);
      for (const [cx, cy, w, h] of lobes) {
        const xx = cx + offset;
        const light = 118 + Math.min(1, (cy - y) / 55) * 115;
        const ramp = g.createLinearGradient(0, height - cy - h, 0, height - cy + h * 0.7);
        ramp.addColorStop(0, value(252));
        ramp.addColorStop(0.23, value(light));
        ramp.addColorStop(1, value(50));
        puff(xx, cy, w, h, ramp);
        for (let j = 0; j < 28; j++) {
          const a = r() * Math.PI * 1.3 - 0.41,
            d = 0.65 + r() * 0.32;
          const rad = w * (0.09 + r() * 0.28);
          const u = xx + Math.cos(a) * w * d,
            v = cy + Math.sin(a) * h * d;
          puff(u, v, rad, rad * 0.78, ramp);
        }
        for (let j = 0; j < 16; j++) {
          const rad = w * (0.15 + r() * 0.45);
          puff(xx + (r() - 0.5) * w * 2, cy - h * (0.35 + r() * 0.47), rad, rad * 0.43, value(32 + r() * 57));
        }
      }
      for (let j = 0; j < 44; j++) {
        const w = scale * (6 + r() * 64);
        puff(
          x + offset + (r() - 0.5) * 298 * scale,
          y + (r() - 0.27) * 14 * scale,
          w,
          w * 0.057,
          value(40 + r() * 64),
        );
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  // The longitude wraps from one to zero. Disable derivative-based LOD to
  // prevent the vertical seam where those adjacent pixels have distant UVs.
  tex.minFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  return tex;
}

// Three dynamic batches cover the entire flock. Mirrored wing geometry
// avoids a negative instance scale while each gull glides and banks.
export function coastalGulls(THREE, scene, count) {
  const moonstone = '#fffcf0',
    mantle = '#aebfcd',
    ink = '#283945';
  const xyz = [],
    rgb = [];
  function tri(a, b, c, tint) {
    const col = new THREE.Color(tint);
    for (const p of [a, b, c]) {
      xyz.push(...p);
      rgb.push(col.r, col.g, col.b);
    }
  }
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  function batch(label) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(rgb, 3));
    geo.computeVertexNormals();
    const mesh = new THREE.InstancedMesh(geo, mat, count);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.name = label;
    scene.add(mesh);
    xyz.length = rgb.length = 0;
    return mesh;
  }
  // Body sections run from the tail toward the bill.
  let previous;
  for (const [z, y, w] of [
    [-0.62, 0.03, 0.03],
    [-0.2, 0, 0.15],
    [0.22, 0.03, 0.155],
    [0.38, 0.13, 0.115],
    [0.48, 0.12, 0.07],
  ]) {
    const ring = [
      [0, y + w, z],
      [-w, y, z],
      [0, y - w, z],
      [w, y, z],
    ];
    if (previous)
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4;
        const tint = (i === 0 || i === 3) && z < 0.3 ? mantle : moonstone;
        tri(previous[i], ring[i], ring[j], tint);
        tri(previous[i], ring[j], previous[j], tint);
      }
    previous = ring;
  }
  for (let i = 0; i < 4; i++) tri(previous[i], previous[(i + 1) % 4], [0, 0.11, 0.69], '#f4b941');
  tri([0, 0.07, -0.21], [-0.24, 0.02, -0.72], [0.24, 0.02, -0.72], moonstone);
  const body = batch('Gulls');
  const wings = [-1, 1].map((sign) => {
    let front = [0, 0.05, 0.24],
      back = [0, 0.05, -0.29];
    for (const [span, y, z, chord, tint] of [
      [0.57, 0.2, 0.22, 0.48, moonstone],
      [0.96, 0.23, 0.2, 0.41, moonstone],
      [1.33, 0.16, 0.065, 0.29, mantle],
      [1.76, 0.05, -0.17, 0.008, ink],
    ]) {
      const a = [span * sign, y, z],
        b = [span * sign, y, z - chord];
      tri(front, back, a, tint);
      tri(back, b, a, tint);
      front = a;
      back = b;
    }
    return batch('Gull wings');
  });
  const pose = new THREE.Object3D(),
    hinge = new THREE.Matrix4(),
    rotated = new THREE.Matrix4();
  pose.scale.setScalar(1.27);
  return (i, x, y, z, heading, bank, flap) => {
    pose.position.set(x, y, z);
    pose.rotation.set(0, heading, bank);
    pose.updateMatrix();
    body.setMatrixAt(i, pose.matrix);
    for (let k = 0; k < 2; k++) {
      hinge.makeRotationZ(k ? flap : -flap);
      wings[k].setMatrixAt(i, rotated.multiplyMatrices(pose.matrix, hinge));
    }
    if (i === count - 1) {
      body.instanceMatrix.needsUpdate = true;
      for (const wing of wings) wing.instanceMatrix.needsUpdate = true;
    }
  };
}
