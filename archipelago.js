import { coastalForest, coastMaterial, coastUVs } from './littoral.js';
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

export function buildArchipelago(THREE, group, towns = []) {
  const canopy = coastalForest(THREE, group), slope = coastMaterial(THREE);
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
      const col = p[3];
      rgb.push((col?.r ?? r) * gain, (col?.g ?? g) * gain, (col?.b ?? blue) * gain);
    }
  }
  function quad(a, b, c, d, color, gain) {
    tri(a, b, c, color, gain);
    tri(a, c, d, color, gain);
  }
  function batch(name, cast = false, mat = material) {
    if (!pos.length) return;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(rgb, 3));
    geo.computeVertexNormals();
    if (mat === slope) coastUVs(THREE, geo);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = name;
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    group.add(mesh);
    pos.length = rgb.length = 0;
  }

  // A summit with broken snow fingers following the radial folds of the cone.
  const sand = new THREE.Color('#ffe09f'), slate = new THREE.Color('#596256');
  const lichen = new THREE.Color('#91a949'), umber = new THREE.Color('#31403d');
  const grove = new THREE.Color('#376d3e'), highPine = new THREE.Color('#245956');
  function coastTone(island, u, a, y) {
    const drape = Math.sin(a*5 + 3*u)*0.09 + Math.cos(a*13 + u*6)*0.044;
    const ledge = 0.80 + drape + Math.sin(a*6 + island.s1)*0.08;
    const col = grove.clone().lerp(highPine, smooth(27,77,y));
    col.lerp(lichen, 1 - smooth(5,32,y));
    col.lerp(umber, 0.47 * smooth(0.06,0.15,drape));
    if (!flat.has(island)) col.lerp(slate, smooth(ledge-0.14,ledge+0.01,u));
    return col.lerp(sand, 1 - smooth(0,6.4,y));
  }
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
        const tint = mountain ? undefined : coastTone(island, u, a, y);
        row.push([x + Math.cos(a) * d, y, z + Math.sin(a) * d, tint]);
      }
      if (last) for (let k = 0; k < n; k++) {
        const i = (k + 1) % n, a = k * tau / n;
        let tint = '#ffffff';
        if (mountain) {
          const f = Math.sin(a * 5 + u * 3) * 0.04;
          const line = 0.316 + 0.041 * Math.cos(a * 13) + 0.044 * Math.sin(a * 23) + 0.029 * Math.sin(a * 33);
          tint = u < line ? '#fff9e8' : u < line + 0.065 ? '#b9d3dc' :
            u < 0.62 + f ? '#345784' : u < 0.85 + f ? '#426d83' : '#527f7c';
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
  // Cleaved shelves of stone, with a darker wet band at the waterline.
  function outcrop(x, z, radius) {
    const h = radius * rng(0.34, 0.93), base = [], ridge = [], top = [];
    for (let i = 0; i < 6; i++) {
      const a = i * tau / 6, d = radius * rng(0.72, 1.12);
      const u = Math.cos(a) * d, v = Math.sin(a) * d * 0.74;
      base.push([x + u, -2.5, z + v]);
      ridge.push([x + u, h * rng(0.24, 0.51), z + v]);
      top.push([x + u*0.68, h + u*0.19, z + v*0.56]);
    }
    for (let i = 0; i < 6; i++) {
      const j = (i + 1) % 6;
      quad(base[i], ridge[i], ridge[j], base[j], '#364447');
      quad(ridge[i], top[i], top[j], ridge[j], '#7b796e');
      tri(top[j], top[i], [x, h + 0.13, z], '#ccb991');
    }
  }
  // Tile-roof houses cluster on sheltered terrain. All corners need land
  // under them, and no building extends beyond the navigable shoreline.
  const terraces = [], panes = [];
  function village(id, bearing) {
    const island = islets[id];
    for (let i = -6; i <= 6; i++) {
      const a = bearing + i * 15.5 / island.r;
      const u = Math.cos(a), v = Math.sin(a);
      const w = rng(4.5,6.4), d = rng(2.8,4), h = rng(5.2,7.3);
      for (const inset of [8,15,20,26]) {
        const l = islandR(island,a) - inset;
        const x = island.x + u*l, z = island.z + v*l;
        if (terraces.some(p => Math.hypot(p.x-x,p.z-z) < 14)) continue;
        const floor = (s,t) => heightAt(x + s*v + t*u, z - s*u + t*v);
        const corners = [floor(-w,d),floor(w,d),floor(-w,-d),floor(w,-d)];
        const y = Math.max(...corners), lo = Math.min(...corners);
        if (lo < 0 || y > 24 || y-lo > 8) continue;
        terraces.push({x,z});
        const at = (s,r,t) => [x + s*v + t*u, y + r, z - s*u + t*v];
        const wall = ['#fff0d3','#e6c59d','#dde5de'][Math.floor(random()*3)];
        const tile = random() > 0.29 ? '#274355' : '#c44927';
        for (const side of [-1,1]) {
          const b = side*d, f = side*w;
          quad(at(-f,-12,b),at(f,-12,b),at(f,0,b),at(-f,0,b),'#596568');
          quad(at(f,-12,b),at(f,-12,-b),at(f,0,-b),at(f,0,b),'#596568');
          quad(at(-f,0,b),at(f,0,b),at(f,h,b),at(-f,h,b),wall);
          quad(at(f,0,b),at(f,0,-b),at(f,h,-b),at(f,h,b),wall);
          tri(at(f,h,b),at(f,h,-b),at(f,h+2.9,0),wall);
          quad(at(-f*1.14,h-0.3,b*1.24),at(f*1.14,h-0.3,b*1.24),
            at(f*1.14,h+3.1,0),at(-f*1.14,h+3.1,0),tile);
          quad(at(-f,0.7,b*1.03),at(f,0.7,b*1.03),at(f,1.4,b*1.03),at(-f,1.4,b*1.03),'#906441');
          for (const s of [-0.62,0,0.62]) {
            const m = s*w, t = b*1.02;
            panes.push([at(m-1.2,1.7,t),at(m+1.2,1.7,t),at(m+1.2,4.2,t),at(m-1.2,4.2,t)]);
          }
        }
        break;
      }
    }
  }
  village(24,4.31);
  village(7,1.04);
  village(24,5.35);
  village(21,2.51);
  village(20,2.17);
  village(22,1.79);
  batch('Hillside fishing villages');
  const glass = new THREE.MeshLambertMaterial({
    color:'#2a4351', emissive:new THREE.Color('#ffbd5a').multiplyScalar(23),
    emissiveIntensity:0, side:THREE.DoubleSide,
  });
  towns.push(glass);
  for (const pane of panes) quad(...pane,'#ffffff');
  batch('Village lights',false,glass);

  for (const island of islets) {
    surface(island);
    const { r, s1 } = island, shrine = flat.has(island);
    // Leave a path clear in front of temples and preserve the open volcanic cone.
    const density = island === fuji ? 0.009 : 0.029;
    for (let i = 0; i < r*r*density; i++) {
      const a = random() * tau, u = Math.sqrt(rng(0.0001, 0.84));
      if ((shrine && u < 0.46) || (island === fuji && u < 0.74)) continue;
      const d = u * islandR(island, a);
      const x = island.x + Math.cos(a) * d, z = island.z + Math.sin(a) * d;
      if (shrine && z > island.z && Math.abs(x - island.x) < 11) continue;
      const y = heightAt(x, z);
      if (y < 1.75 || (y < 36 && terraces.some(p => (p.x-x)**2+(p.z-z)**2 < 100))) continue;
      const grove = Math.cos(a * 8 + u * 5 + s1) * Math.sin(x * 0.12 - z * 0.06);
      if (grove < -0.68 || (u > 0.77 && grove < -0.14 && !shrine)) continue;
      const kind = shrine && grove > 0.13 ? 3 : u > 0.71 ? 0 : y > 61 && random() > 0.32 ? 2 : 1;
      const size = rng(9, 18) * (u > 0.8 ? 0.65 : 1) * (r < 55 ? 0.75 : 1) * (kind === 2 ? 1.26 : 1);
      const shade = 0.94 + grove * 0.22 - Math.sin(a - 0.42) * 0.22;
      canopy.plant(x, y, z, size, kind, shade);
    }
    for (let i = 0; i < r * 0.17; i++) {
      const a = random() * tau, d = islandR(island, a) * 0.98;
      outcrop(island.x + Math.cos(a) * d, island.z + Math.sin(a) * d, rng(2, 7.2));
    }
    batch(island === fuji ? 'Fuji' : 'Headland', false, slope);
  }
  canopy.finish();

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
  // Stairway down to the beach, framed by vermilion posts.
  for (let i = 0; i < 23; i++) {
    const z = 474+i*1.95, y = Math.max(0,heightAt(155,z));
    box(155,y-1.8,z,11.2,5.9,2,i%2 ? '#989589' : '#b8b3a3');
    for (const x of [149,161]) {
      if (i%3 === 0) box(x,y+1.1,z,0.82,6,0.82,red);
      const h = Math.max(0,heightAt(155,z+1.95));
      beam([x,y+3.5,z],[x,h+3.5,z+1.95],0.39,red,0.39,5);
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
  // Painted navigation marks and tiny lantern rooms on the outer headlands.
  function lighthouse(x, z, height, stripe) {
    const y = heightAt(x, z);
    const at = (h, u = 0, v = 0) => [x + u, y + h * height, z + v];
    beam(at(-0.18),at(0.055),8.5,'#575456',7.9,10);
    beam(at(0.055),at(0.74),6.2,white,3.6,14);
    for (const t of [0.16,0.41]) beam(at(t),at(t+0.11),6.52-t*3.77,stripe,6.1-t*3.77,14);
    beam(at(0.74),at(0.78),5.7,ink,5.7,14);
    beam(at(0.88),at(0.97),4.8,stripe,0.55,14);
    beam(at(0.97),at(1.04),0.27,ink);
    for (let i = 0; i < 8; i++) {
      const a = i * tau/8, u = 3.45*Math.cos(a), v = 3.45*Math.sin(a);
      beam(at(0.78,u,v),at(0.88,u,v),0.22,ink,0.22,4);
    }
    batch('Coastal beacon',true);
    beam(at(0.78),at(0.88),3.45,gold,3.45,12);
  }
  batch('Mountain bridge',true);

  for (const tower of [[805,-443,46,red],[251,623,39,red],[-702,534,42,ink]]) {
    lighthouse(...tower);
    batch('Lantern',false,glass);
  }
  return heightAt;
}
