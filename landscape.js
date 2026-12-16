import { geo, islandR, TOUR_SPOTS } from './geography.js';

// A staggered triangle lattice gives the headlands irregular facets. The height
// sampler below follows those same triangles so buildings sit on the visible land.
export function buildLandscape({ scene, THREE, contHeight, islands, TW_BOX, landSD, coastSD, rand, towns }) {
  const palette = new Map();
  function color(hex) {
    if (!palette.has(hex)) palette.set(hex, new THREE.Color(hex));
    return palette.get(hex);
  }
  const mix = (a, b, t) => a + (b - a) * t;
  const ramp = (a, b, x) => Math.max(0, Math.min(1, (x - a) / (b - a)));
  const choose = list => list[Math.floor(rand(0, list.length))];
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  const panes = new THREE.MeshLambertMaterial({
    color: '#314958', emissive: color('#ffb85c').clone().multiplyScalar(16), emissiveIntensity: 0,
  });
  towns.push(panes);

  // All facets in a batch share a material and have independent face normals.
  class Batch {
    xyz = [];
    rgb = [];
    tri(a, b, c, tint) {
      this.xyz.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
      if (!tint) return;
      const { r, g, b: blue } = typeof tint === 'string' ? color(tint) : tint;
      for (const p of [a, b, c]) {
        const shade = p[4] ?? 1;
        this.rgb.push(r * shade, g * shade, blue * shade);
      }
    }
    quad(a, b, c, d, tint) {
      this.tri(a, b, c, tint);
      this.tri(a, c, d, tint);
    }
    geometry() {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(this.xyz, 3));
      if (this.rgb.length) g.setAttribute('color', new THREE.Float32BufferAttribute(this.rgb, 3));
      g.computeVertexNormals();
      return g;
    }
    add(name, mat = material, cast = true) {
      if (!this.xyz.length) return;
      const mesh = new THREE.Mesh(this.geometry(), mat);
      mesh.name = name;
      mesh.receiveShadow = true;
      mesh.castShadow = cast;
      scene.add(mesh);
    }
  }

  const patches = [], groves = [], strand = [];
  const paint = new THREE.Color();
  function surface(bounds, step, distance, islet) {
    const { x0, z0, x1, z1 } = bounds;
    const rows = [];
    const nx = Math.ceil((x1 - x0) / step) + 1, nz = Math.ceil((z1 - z0) / step);
    let rock = new Batch();
    function face(a, b, c) {
      if (a[3] <= 0 && b[3] <= 0 && c[3] <= 0) return;
      const h = (a[1] + b[1] + c[1]) / 3, shore = (a[3] + b[3] + c[3]) / 3;
      const slope = (Math.max(a[1], b[1], c[1]) - Math.min(a[1], b[1], c[1])) / step;
      const fold = Math.sin(a[0] * 0.024 + b[2] * 0.012) * Math.cos(a[2] * 0.03);
      // Dark forests separate the bands of limestone, mist and pale summits.
      paint.copy(color('#a8b795')).lerp(color('#639486'), ramp(1, 19, h + fold * 6));
      paint.lerp(color('#366975'), ramp(14, 68, h + fold * 11));
      paint.lerp(color('#78929e'), ramp(50, 125, h));
      paint.lerp(color('#99acb0'), ramp(0.6, 1.7, slope) * 0.86);
      paint.lerp(color('#dbe5dd'), ramp(126, 170, h + fold * 9));
      paint.lerp(color('#f1dfb9'), (1 - ramp(islet ? 2 : 6, islet ? 6 : 14, shore)) * (1 - ramp(2, 7, h)));
      paint.multiplyScalar(rand(0.95, 1.04));
      rock.tri(a, b, c, paint);
    }
    for (let j = 0; j <= nz; j++) {
      const z = z0 + j * step, row = [];
      const shift = (j % 2 ? 0.5 : 0) + rand(-0.12, 0.12);
      for (let i = 0; i <= nx; i++) {
        const x = x0 + (i + shift) * step, sd = distance(x, z);
        const h = sd > 0 ? (contHeight(x, z) ?? 0) : Math.max(-5, sd * 0.4);
        const y = Math.max(Math.min(sd * 0.32, 2.5), h + Math.max(0, h - 30) * 0.22);
        const p = [x, y, z, sd];
        row.push(p);
        if (sd > 0 && sd < 8 && y < 4) strand.push(p);
        if (sd < (islet ? 4 : 11) || y > 115 || y < 1.6) continue;
        const group = Math.sin(x * 0.048 + z * 0.016) * Math.cos(z * 0.05 - x * 0.022);
        const density = islet ? 0.085 : group > 0.22 ? 0.37 : 0.045;
        if (rand(0, 1) < density) {
          p[4] = 0.63; // baked canopy shade extends beyond the camera's shadow map
          groves.push([x + rand(-0.32, 0.32) * step, z + rand(-0.32, 0.32) * step, islet]);
        }
      }
      rows.push(row);
      if (!j) continue;
      const prev = rows[j - 1];
      for (let i = 0; i < nx; i++) {
        const a = prev[i], b = prev[i + 1], c = row[i], d = row[i + 1];
        if (j % 2) { face(a, c, b); face(b, c, d); }
        else { face(a, c, d); face(a, d, b); }
      }
      if (j === nz || j % 45 === 0) {
        rock.add('Coast', material, false);
        rock = new Batch();
      }
    }
    patches.push((x, z) => {
      const v = (z - z0) / step, j = Math.floor(v), t = v - j;
      if (j < 0 || j >= nz || x < x0 || x > x1) return -5;
      const top = rows[j], bottom = rows[j + 1];
      const u = (x - mix(top[0][0], bottom[0][0], t)) / step, i = Math.floor(u), s = u - i;
      if (i < 0 || i >= nx) return -5;
      const a = top[i][1], b = top[i + 1][1], c = bottom[i][1], d = bottom[i + 1][1];
      if (j % 2 === 0) return s + t <= 1 ? a + s * (b - a) + t * (c - a) : d + (1 - s) * (c - d) + (1 - t) * (b - d);
      return s > t ? a + s * (b - a) + t * (d - b) : a + t * (c - a) + s * (d - c);
    });
  }
  surface(TW_BOX, 9, landSD, false);
  for (const island of islands) {
    const { x, z, r } = island, margin = r * 1.3 + 6;
    surface({ x0: x - margin, z0: z - margin, x1: x + margin, z1: z + margin }, 2.6,
      (px, pz) => islandR(island, Math.atan2(pz - z, px - x)) - Math.hypot(px - x, pz - z), true);
  }
  function terrainHeight(x, z) {
    let top = -3;
    for (const sample of patches) top = Math.max(top, sample(x, z));
    return top;
  }

  // Keep the sight lines around the lighthouses, arch bridges and other landmarks open.
  const occupied = TOUR_SPOTS.map(({ lm }) => ({ ...lm, r: 11 }));
  const free = (x, z, margin) => !occupied.some(p => (p.x - x) ** 2 + (p.z - z) ** 2 < (p.r + margin) ** 2);
  const houses = new Batch(), windows = new Batch();
  function house(x, y, z, yaw, floors) {
    const w = rand(2.65, 4.15), d = rand(1.9, 2.7), h = floors * 3.1;
    const cs = Math.cos(yaw), sn = Math.sin(yaw);
    const at = (u, v, t) => [x + u * cs + t * sn, y + v, z - u * sn + t * cs];
    const plaster = choose(['#efe5d1', '#eac799', '#bacfca', '#fbefd6']);
    const tile = choose(['#294557', '#34556b', '#486072', '#984437', '#c35136']);
    for (const side of [-1, 1]) {
      const a = w * side, b = d * side;
      houses.quad(at(-a, -2, b), at(a, -2, b), at(a, h, b), at(-a, h, b), plaster);
      houses.quad(at(a, -2, b), at(a, -2, -b), at(a, h, -b), at(a, h, b), plaster);
      const strip = (x0, x1, y0, y1, shade) => {
        const t = b + side * 0.05;
        houses.quad(at(x0, y0, t), at(x1, y0, t), at(x1, y1, t), at(x0, y1, t), shade);
      };
      strip(-a, a, -1.2, 0.43, '#716759');
      strip(-side * 0.56, side * 0.56, 0.43, 2.4, '#543e32');
      if (floors > 1) strip(-a, a, 2.88, 3.17, '#674937');
      for (let f = 0; f < floors; f++) for (const u of [-w * 0.52, w * 0.52]) {
        const t = b + side * 0.04, v = f * 3.1 + 1;
        windows.quad(at(u - side * 0.68, v, t), at(u + side * 0.68, v, t), at(u + side * 0.68, v + 1.2, t), at(u - side * 0.68, v + 1.2, t));
      }
      // Hipped roof with low overhanging eaves and a taller ridge.
      const e = (w + 0.58) * side, t = (d + 0.58) * side, ridge = a * 0.73;
      houses.quad(at(-e, h - 0.24, t), at(e, h - 0.24, t), at(e, h, t), at(-e, h, t), '#392d28');
      houses.quad(at(-e, h, t), at(e, h, t), at(ridge, h + d * 0.77, 0), at(-ridge, h + d * 0.77, 0), tile);
      houses.tri(at(e, h, t), at(e, h, -t), at(ridge, h + d * 0.77, 0), tile);
    }
    occupied.push({ x, z, r: Math.max(w, d) + 0.5 });
  }

  // Rows of fishing houses follow the local tangent to the coast.
  const ports = [
    [121.74,25.13,12], [121.44,25.17,8], [120.97,24.80,8], [120.56,24.25,8],
    [120.16,23.00,10], [120.30,22.63,12], [120.75,22.00,6], [121.14,22.76,7],
    [121.60,23.98,8], [121.80,24.86,7], [121.86,24.59,5], [121.37,23.10,5],
    [119.57,23.56,7], [120.37,22.34,4], [121.48,22.66,4], [121.56,22.06,4],
  ];
  for (const [lon, lat, width] of ports) {
    const center = geo(lon, lat);
    let { x, z } = center, yaw = 0;
    for (let n = 0; n < 14; n++) {
      yaw = Math.atan2(coastSD(x - 3, z) - coastSD(x + 3, z), coastSD(x, z - 3) - coastSD(x, z + 3));
      const delta = Math.max(-6, Math.min(6, coastSD(x, z) - 14));
      if (Math.abs(delta) < 1) break;
      x += Math.sin(yaw) * delta;
      z += Math.cos(yaw) * delta;
    }
    for (let j = 0; j < 4; j++) for (let i = 0; i < width; i++) {
      const u = (i - width / 2 + j % 2 * 0.5) * 10 + rand(-1, 1), v = j * 9 + rand(-1, 1);
      const px = x + Math.cos(yaw) * u - Math.sin(yaw) * v, pz = z - Math.sin(yaw) * u - Math.cos(yaw) * v;
      const y = terrainHeight(px, pz);
      if (y < 1.6 || y > 25 || coastSD(px, pz) < 6 || !free(px, pz, 4)) continue;
      if (Math.abs(terrainHeight(px + 3, pz) - terrainHeight(px - 3, pz)) > 3 ||
          Math.abs(terrainHeight(px, pz + 3) - terrainHeight(px, pz - 3)) > 3) continue;
      house(px, y, pz, yaw + rand(-0.16, 0.16), rand(0, 1) > 0.7 ? 2 : 1);
    }
  }
  houses.add('Fishing villages');
  windows.add('Port lights', panes, false);

  // Low clusters of weathered stones mark the transition to the surf.
  const shingle = new Batch();
  for (const [x, , z] of strand) {
    if (rand(0, 1) > 0.11 || !free(x, z, 3)) continue;
    const base = rand(1.3, 4.5);
    for (let k = 0; k < 4; k++) {
      const px = x + rand(-4, 4), pz = z + rand(-4, 4), y = terrainHeight(px, pz);
      if (y < 0 || y > 4) continue;
      const r = base * (1 - k * 0.18), h = r * rand(0.44, 1.15);
      const tint = choose(['#797f7b', '#838e8f', '#98988b', '#60747b']);
      const top = [px + 0.19 * r, y + h, pz - 0.15 * r], bottom = [px, y - r, pz];
      const ring = [];
      for (let i = 0; i < 6; i++) {
        const a = i * Math.PI / 3 + x;
        ring.push([px + r * Math.cos(a), y + h * rand(-0.3, 0.6), pz + r * Math.sin(a) * 0.8]);
      }
      for (let i = 0; i < 6; i++) {
        const a = ring[i], b = ring[(i + 1) % 6];
        shingle.tri(a, top, b, tint);
        shingle.tri(a, b, bottom, '#596866');
      }
    }
  }
  shingle.add('Shoreline stones');

  // Two reusable silhouettes: wind-bent black pines near the sea, upright cedars on the ridges.
  function pine(lean) {
    const tree = new Batch();
    function ring(x, y, radius, n) {
      return Array.from({ length: n }, (_, i) => {
        const a = i * Math.PI * 2 / n;
        return [x + Math.cos(a) * radius, y, Math.sin(a) * radius];
      });
    }
    const foot = ring(0, -1.1, 0.45, 4), trunk = ring(lean, 6.6, 0.25, 4);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      tree.quad(foot[i], trunk[i], trunk[j], foot[j], '#564b3b');
    }
    for (let k = 0; k < 3; k++) {
      const x = lean * [0.82, 0.35, 1.02][k], y = 3 + k * 1.72;
      const branch = ring(x, y, (lean ? 4 : 2.9) - k * 0.44, 6);
      const top = [x + lean * 0.2, y + (lean ? 3 : 4.18), 0];
      branch.forEach((p, i) => { p[1] += 0.32 * Math.cos(k + i * 3); });
      for (let i = 0; i < 6; i++) {
        const a = branch[i], b = branch[(i + 1) % 6];
        tree.tri(a, top, b, ['#245659', '#2e6762', '#478277'][k]);
        tree.tri(a, b, [x, y - 0.62, 0], '#1e4a50');
      }
    }
    return tree.geometry();
  }
  const pines = [pine(2.75), pine(0)];
  const groups = new Map();
  for (const [x, z, islet] of groves) {
    const y = terrainHeight(x, z);
    if (y < 1.4 || !free(x, z, 2.6)) continue;
    if (Math.abs(terrainHeight(x - 1, z) - terrainHeight(x + 1, z)) > 2.25 ||
        Math.abs(terrainHeight(x, z - 1) - terrainHeight(x, z + 1)) > 2.25) continue;
    const kind = y > 39 || rand(0, 1) < 0.3 ? 1 : 0;
    // Split the much longer north–south axis so offscreen forests can be culled.
    const key = Math.floor(z / 490) * 2 + kind;
    if (!groups.has(key)) groups.set(key, { kind, trees: [] });
    groups.get(key).trees.push({ x, z, y, scale: rand(0.65, 1.3) * (islet ? 0.67 : 1) });
  }
  const pose = new THREE.Object3D(), tint = new THREE.Color();
  groups.forEach(({ trees: group, kind }) => {
    const trees = new THREE.InstancedMesh(pines[kind], material, group.length);
    group.forEach(({ x, z, y, scale }, i) => {
      pose.position.set(x, y, z);
      pose.rotation.y = rand(-1, 1);
      pose.scale.setScalar(scale);
      pose.updateMatrix();
      trees.setMatrixAt(i, pose.matrix);
      trees.setColorAt(i, tint.setRGB(rand(0.75, 1.2), rand(0.78, 1.16), rand(0.75, 1.08)));
    });
    trees.name = kind ? 'Mountain cedars' : 'Maritime pines';
    trees.castShadow = trees.receiveShadow = true;
    scene.add(trees);
  });
  return terrainHeight;
}
