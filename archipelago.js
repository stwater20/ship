import { islandR, mulberry32 } from './geography.js';

// A fictional, compressed passage through a Japanese island chain.
export const chapterStart = { x: 0, z: 720, yaw: Math.PI };
export const chapterGates = [
  { x: 0, z: 490 }, { x: 110, z: 135 }, { x: 421, z: -95 }, { x: 640, z: -432 },
];

const seed = mulberry32(1036);
const tau = Math.PI * 2;
export const islets = [
  // Shrine approach and five-storey pagoda.
  [-113, 456, 33, 9], [155, 459, 60, 26],
  [-249, 600, 85, 48], [251, 623, 73, 39], [-468, 307, 157, 106],
  [-119, 283, 38, 41], [-221, 65, 129, 94], [437, 477, 134, 104],
  [323, 229, 96, 60], [526, 179, 75, 89], [432, 93, 25, 19],
  // Fuji, two ends of the lacquer bridge and the lighthouse cape.
  [-153, -567, 438, 245], [317, -249, 35, 14], [423, -253, 36, 15],
  [805, -443, 80, 40], [726, -25, 94, 67], [835, 231, 119, 138],
  [584, -788, 165, 82], [341, -581, 69, 71], [963, -826, 175, 141],
  // Headlands across the bay and a sheltered anchorage behind the departure.
  [-856, -172, 263, 209], [-702, 534, 161, 123], [1092, 382, 173, 105],
  [-292, 1040, 181, 119], [342, 1060, 142, 82], [1153, -275, 168, 136],
  [417, -975, 103, 176], [-901, -856, 196, 178],
  [-64, -56, 52, 37], [243, -377, 48, 73],
].map(([x, z, r, h]) => ({ x, z, r, h, s1: seed() * tau, s2: seed() * tau, s3: seed() * tau, rock: false }));
const fuji = islets[11];
const flat = new Set([0, 1, 12, 13, 14, 17].map(i => islets[i]));
const smooth = (lo, hi, v) => {
  const t = Math.max(0, Math.min(1, (v - lo) / (hi - lo)));
  return t * t * (3 - 2 * t);
};
export function isletSD(x, z) {
  let sd = -Infinity;
  for (const island of islets) {
    const dx = x - island.x, dz = z - island.z, d = Math.hypot(dx, dz);
    if (island.r * 1.23 - d > sd) sd = Math.max(sd, islandR(island, Math.atan2(dz, dx)) - d);
  }
  return sd;
}

function elevation(island, u, a) {
  const { h, s1, s2 } = island;
  if (u >= 1) return 0;
  if (island === fuji) {
    const ridge = Math.sin(a * 13 + 2 * u) * 0.043 + Math.sin(a * 29 - u * 5) * 0.027;
    const cone = (1 - Math.max(0, u - 0.069) / 0.931) ** 1.48;
    return h * cone * (1 + ridge * smooth(0.06, 0.4, u));
  }
  if (flat.has(island)) return h * (1 - smooth(0.28, 1, u)) ** 0.72;
  const folds = Math.sin(5 * a + s1 + 3 * u) * 0.18 + Math.cos(9 * a + s2) * 0.11;
  const spine = Math.sin(2 * a + s1) * 0.38 + Math.cos(a - s2) * 0.26;
  return h * (1 - smooth(0, 1, u)) ** (0.68 + 0.22 * Math.cos(s2))
    * (1 + (folds + spine) * smooth(0, 0.58, u));
}
function heightAt(x, z) {
  let y = -3;
  for (const island of islets) {
    const dx = x - island.x, dz = z - island.z;
    if (Math.max(Math.abs(dx), Math.abs(dz)) > island.r * 1.23) continue;
    const a = Math.atan2(dz, dx), u = Math.hypot(dx, dz) / islandR(island, a);
    if (u < 1) {
      let t = u;
      if (island === fuji) {
        // Invert the blend between the round summit and the irregular waterline.
        const scale = islandR(island,a) / island.r;
        for (let i = 0; i < 5; i++) t = u * scale / (1 + (scale - 1) * smooth(0.15, 1, t));
      }
      y = Math.max(y, elevation(island, t, a));
    }
  }
  return y;
}

export function buildArchipelago(THREE, group) {
  const random = mulberry32(31045);
  const rng = (a, b) => a + random() * (b - a);
  const palette = new Map();
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const pos = [], rgb = [];
  function tri(a, b, c, tone, gain = 1) {
    if (!palette.has(tone)) palette.set(tone, new THREE.Color(tone));
    const { r, g, b: blue } = palette.get(tone);
    for (const p of [a, b, c]) {
      pos.push(p[0], p[1], p[2]);
      rgb.push(r * gain, g * gain, blue * gain);
    }
  }
  function quad(a, b, c, d, color, gain) {
    tri(a, b, c, color, gain);
    tri(a, c, d, color, gain);
  }
  function batch(name, cast = false) {
    if (!pos.length) return;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(rgb, 3));
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, material);
    mesh.name = name;
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    group.add(mesh);
    pos.length = rgb.length = 0;
  }

  // A summit with broken snow fingers following the radial folds of the cone.
  function surface(island) {
    const { x, z, r } = island;
    const mountain = island === fuji;
    const n = mountain ? 112 : r > 120 ? 54 : 34;
    const rings = mountain ? 36 : r > 120 ? 19 : 13;
    let last;
    for (let j = 0; j <= rings + 1; j++) {
      const row = [];
      const u = Math.min(1, j / rings);
      for (let k = 0; k < n; k++) {
        const a = (k + 0.42 * (j % 2)) * tau / n;
        const R = islandR(island, a);
        // Preserve the exact outer coastline, but keep the summit symmetrical.
        const radial = mountain ? r + (R - r) * smooth(0.15, 1, u) : R;
        const d = j > rings ? R + 1.3 : u * radial;
        const y = j > rings ? -5 : elevation(island, u, a);
        row.push([x + Math.cos(a) * d, y, z + Math.sin(a) * d]);
      }
      if (last) for (let k = 0; k < n; k++) {
        const i = (k + 1) % n, a = k * tau / n;
        const h = row[k][1], f = Math.sin(a * 5 + u * 3) * 0.04;
        let tint;
        if (mountain) {
          const line = 0.316 + 0.041 * Math.cos(a * 13) + 0.044 * Math.sin(a * 23) + 0.029 * Math.sin(a * 33);
          tint = u < line ? '#fff9e8' : u < line + 0.065 ? '#b9d3dc' :
            u < 0.62 + f ? '#345784' : u < 0.85 + f ? '#426d83' : '#527f7c';
        } else {
          const treeLine = 0.76 + 0.095 * Math.sin(a * 6 + island.s1) + f;
          tint = u > 0.99 && last[k][1] < 7 ? '#e9d6ae' : u > 0.91 + f ? '#718183' : u > treeLine && !flat.has(island) ?
            '#577077' : h > 100 ? '#6f909c' : h > 50 ? '#386c79' : h > 23 ? '#41776a' : '#77966e';
        }
        const gain = rng(0.92, 1.06);
        tri(last[k], row[i], row[k], tint, gain);
        if (j > 1) tri(last[k], last[i], row[i], tint, gain);
      }
      last = row;
    }
  }

  // Faceted stems and crossbars. The first and last radii can differ.
  function beam(start, end, r, tint, tip = r, count = 7) {
    const axis = new THREE.Vector3().fromArray(end).sub(new THREE.Vector3().fromArray(start)).normalize();
    const u = new THREE.Vector3(0, 0, 1);
    if (Math.abs(axis.z) > 0.9) u.set(1, 0, 0);
    u.cross(axis).normalize();
    const v = new THREE.Vector3().crossVectors(axis, u);
    let a, b;
    for (let i = 0; i <= count; i++) {
      const angle = i * tau / count;
      const dx = Math.cos(angle), dz = Math.sin(angle);
      const p = u.clone().multiplyScalar(dx).addScaledVector(v, dz);
      const c = [start[0] + r * p.x, start[1] + r * p.y, start[2] + r * p.z];
      const d = [end[0] + tip * p.x, end[1] + tip * p.y, end[2] + tip * p.z];
      if (i) {
        quad(a, c, d, b, tint);
        tri(b, d, end, tint);
      }
      a = c; b = d;
    }
  }
  function box(x, y, z, w, h, d, tint) {
    const a = x - w / 2, b = x + w / 2, c = z - d / 2, e = z + d / 2;
    const lo = y - h / 2, hi = y + h / 2;
    const base = [[a,lo,c],[a,lo,e],[b,lo,e],[b,lo,c]];
    const top = base.map(([x, , z]) => [x,hi,z]);
    for (let i = 0; i < 4; i++) quad(base[i],base[(i+1)%4],top[(i+1)%4],top[i],tint);
    quad(...top, tint);
    quad(...base.reverse(), tint);
  }
  function crown(x, y, z, size, tint, height = size * 0.6) {
    const points = [];
    for (let k = 0; k < 7; k++) {
      const a = k * tau / 7, d = size * rng(0.83, 1.19);
      points.push([x + Math.sin(a) * d, y + height * rng(-0.14, 0.24), z + Math.cos(a) * d]);
    }
    for (let k = 0; k < 7; k++) {
      const p = points[k], q = points[(k + 1) % 7];
      tri(p, q, [x + size * 0.18, y + height, z], tint);
      tri(q, p, [x, y - height * 0.48, z], tint, 0.67);
    }
  }
  function pine(x, z, scale, cherry = false) {
    const y = heightAt(x, z);
    if (y < 0) return;
    const bend = scale * rng(1.4, 3.7);
    beam([x,y - scale,z],[x + bend,y + 7 * scale,z],0.47 * scale,'#463d34',0.24 * scale,4);
    const canopy = cherry ? ['#d68a93','#f3b1b8','#f9ceca'] : ['#174859','#206055','#347567'];
    for (let tier = 0; tier < 3; tier++) {
      const cx = x + bend * [0.95, 0.2, 1.15][tier], cy = y + (3.6 + 1.81 * tier) * scale;
      crown(cx, cy, z, (4.3 - tier * 0.44) * scale, canopy[tier], (cherry ? 3.7 : 2.55) * scale);
    }
  }
  for (const island of islets) {
    surface(island);
    if (island === fuji) { batch('Fuji'); continue; }
    for (let i = 0; i < island.r * 0.57; i++) {
      const a = random() * tau;
      const u = flat.has(island) ? rng(0.46,0.83) : rng(0.1,0.82);
      const d = u * islandR(island, a);
      const x = island.x + Math.cos(a) * d, z = island.z + Math.sin(a) * d;
      if (flat.has(island) && z > island.z && Math.abs(x - island.x) < 20) continue;
      pine(x, z, rng(0.72,1.66), flat.has(island) && i % 3 === 0);
    }
    for (let i = 0; i < island.r * 0.16; i++) {
      const a = random() * tau, d = islandR(island, a) * 0.98;
      crown(island.x + Math.cos(a) * d, 0.4, island.z + Math.sin(a) * d, rng(2,7), '#64747a');
    }
    batch('Headland');
  }

  const red = '#d53c1c', gold = '#f5b34c', ink = '#162c3c', white = '#fff3d9';
  // Tide gate, projecting from the rocky shore.
  function torii(x, z) {
    for (const s of [-1,1]) {
      const u = x + s * 15;
      beam([u,-5,z],[x + s * 13,35,z],2.05,red,1.72,12);
      beam([u,-5,z],[u,4,z],2.35,ink,2.35,12);
      beam([u,4,z],[u,4.7,z],2.14,gold,2.14,12);
      for (const d of [-8,8]) {
        beam([u,-4,z+d],[u,13,z+d],0.92,red);
        beam([u,-4,z+d],[u,3,z+d],1.05,ink);
      }
      box(u,11,z,2.1,1.9,21,red);
      box(x + s * 13,33,z,5.6,1.6,6.2,ink);
    }
    box(x,25.5,z,47,2.3,2.7,red);
    box(x,29.6,z,6,6.8,2.8,red);
    box(x,29.6,z+1.55,4.6,6.2,0.55,gold);
    box(x,29.6,z+1.9,3.9,5.5,0.46,ink);
    beam([x,29.6,z+2.1],[x,29.6,z+2.3],1.26,gold,1.26,8);
    const y = u => 35 + 2.85 * (u / 30) ** 4;
    for (let u = -30; u < 30; u += 3) {
      beam([x+u,y(u),z],[x+u+3,y(u+3),z],2.12,red,2.12,8);
      beam([x+u,y(u)+2,z],[x+u+3,y(u+3)+2,z],1.56,ink,1.56,6);
    }
    for (let u = -12; u < 12; u += 2) {
      const h = v => 21 + 2.6 * (v / 12) ** 2;
      beam([x+u,h(u),z],[x+u+2,h(u+2),z],0.24,gold);
      if (u % 4 === 0) box(x+u,h(u)-1.1,z,0.73,2.1,0.45,white);
    }
  }
  torii(-79,490);
  batch('Tidal torii', true);

  // Curved, upswept eaves built as concentric square rings.
  function roof(x,y,z,r) {
    function rim(i, s, lift) {
      const a = i * tau / 24, u = Math.sin(a), v = Math.cos(a);
      const k = 1 / Math.max(Math.abs(u),Math.abs(v));
      const curl = (1 - Math.abs(u * u - v * v)) ** 3 * 0.15 * s;
      return [x + r * s * k * u, y + r * (lift + curl), z + r * s * k * v];
    }
    const layers = [[1,-0.06],[1,0],[0.72,0.04],[0.37,0.21],[0,0.65]];
    for (let i = 0; i < 24; i++) for (let k = 1; k < layers.length; k++) {
      const a = layers[k-1], b = layers[k];
      const p = rim(i,...a), q = rim(i+1,...a), t = rim(i,...b);
      tri(p,q,t,k === 1 ? gold : ink);
      if (b[0]) tri(t,q,rim(i+1,...b),k === 1 ? gold : ink);
      if (k === 1 && i % 2 === 0) beam(p,rim(i,0.57,-0.16),0.32,red);
    }
  }
  function pagoda(x,z,levels) {
    const base = heightAt(x,z);
    const w = levels > 1 ? 1 : 0.65;
    box(x,base - 3,z,30*w,8,30*w,'#727c78');
    let y = base + 1;
    for (let i = 0; i < levels; i++) {
      const r = (18.7 - i * 1.87) * w, span = r * 0.59;
      box(x,y+4*w,z,span*2,8*w,span*2,white);
      for (const s of [-1,1]) {
        for (let j = -2; j <= 2; j++) {
          box(x + j*span/2,y+4*w,z+s*span,0.95*w,8*w,1.1*w,red);
          box(x+s*span,y+4*w,z+j*span/2,1.1*w,8*w,0.95*w,red);
        }
        box(x,y+3.7*w,z+s*span,span*1.95,2.3*w,0.81*w,ink);
        box(x+s*span,y+3.7*w,z,0.81*w,2.3*w,span*1.95,ink);
      }
      box(x,y+6.5*w,z,span*2.34,1.6*w,span*2.34,red);
      roof(x,y+8*w,z,r);
      y += 10.7 * w;
    }
    beam([x,y,z],[x,y+19*w,z],0.85*w,ink,0.15*w);
    for (let i = 0; i < 7; i++) {
      const h = y + (5+i*1.46)*w;
      beam([x,h,z],[x,h+0.6*w,z],(2.2-i*0.17)*w,gold);
    }
  }
  pagoda(155,459,5);
  pagoda(-113,456,1);
  batch('Shrines',true);

  // White hilltop keep at the far end of the strait, with two flanking turrets.
  function keep(x,z,levels,radius) {
    const h = heightAt(x,z);
    box(x,h-5,z,radius*1.87,24,radius*1.87,'#69767b');
    let y = h + 7;
    for (let i = 0; i < levels; i++) {
      const r = radius * (1 - i * 0.17);
      box(x,y+5.4,z,r*1.58,10.8,r*1.58,white);
      for (const sign of [-1,1]) {
        for (let k = -2; k <= 2; k++) {
          box(x+k*r*0.27,y+5.6,z+sign*r*0.79,1.45,3.7,0.35,ink);
          box(x+sign*r*0.79,y+5.6,z+k*r*0.27,0.35,3.7,1.45,ink);
        }
      }
      roof(x,y+10.5,z,r);
      y += 12.3;
    }
  }
  box(584,82,-788,124,8,12,white);
  box(584,87,-788,126,2,15,ink);
  keep(584,-788,4,32);
  keep(532,-788,2,16);
  keep(636,-788,2,16);
  batch('Hilltop keep',true);

  // Arched footbridge with two lacquer handrails.
  const path = i => [317 + i * 5.3, 14 + Math.sin(Math.PI*i/20)*15, -250];
  for (let i = 0; i < 20; i++) {
    const [x,y,z] = path(i), [u,v] = path(i+1);
    quad([x,y,z-5],[x,y,z+5],[u,v,z+5],[u,v,z-5],'#9a6941');
    for (const side of [-5,5]) {
      const a = z + side;
      beam([x,y-1,a],[u,v-1,a],1.4,red);
      beam([x,y,a],[x,y+4,a],0.48,red);
      beam([x,y+3.4,a],[u,v+3.4,a],0.52,red);
    }
  }
  const [x,z] = [805,-443], y = heightAt(x,z);
  beam([x,y-1,z],[x,y+33,z],6.4,white,3.7,14);
  for (let i = 0; i < 3; i++) beam([x,y+6+i*10,z],[x,y+10+i*10,z],6.1-i*0.8,red,5.8-i*0.8,14);
  beam([x,y+33,z],[x,y+35,z],6.2,ink);
  beam([x,y+35,z],[x,y+40,z],3.6,gold);
  beam([x,y+40,z],[x,y+45,z],5,red,0.1,12);
  batch('Bridge and lighthouse',true);
  return heightAt;
}
