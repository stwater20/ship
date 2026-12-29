import * as THREE from './vendor/three.module.js';

// Miniatures in local space. The bow faces +Z, the sea is at Y=0.
// Bake the painted faces into a single mesh, including rigging and deck fittings.
const sides = [-1, 1];
const ink = 0x1c2937, dark = 0x37495b, steelBlue = 0x71859a, rim = 0xb3c3cb, silver = 0xd2dbd9;
const glass = 0x193447, cream = 0xfff2d6, red = 0xd73736, brass = 0xf3b957;
const swatches = new Map();
function paint(hex) {
  if (!swatches.has(hex)) swatches.set(hex, new THREE.Color(hex));
  return swatches.get(hex);
}

class Model {
  positions = [];
  colors = [];
  indices = [];

  face(color, points, shade) {
    const {r, g, b} = paint(color);
    const base = this.positions.length / 3;
    for (let i = 0; i < points.length; i++) {
      const p = points[i], intensity = shade ? shade[i] : 1;
      this.positions.push(...p);
      this.colors.push(r*intensity, g*intensity, b*intensity);
    }
    for (let k = 2; k < points.length; k++) this.indices.push(base, base + k - 1, base + k);
  }

  loft(color, lower, upper, caps = true) {
    if (caps) {
      this.face(color, lower);
      this.face(color, upper);
    }
    for (let i = 0; i < lower.length; i++) {
      const j = (i + 1) % lower.length;
      this.face(color, [lower[i], lower[j], upper[j], upper[i]]);
    }
  }

  // Chamfered deck houses and sills. y is the bottom of each tier.
  box(c, x, y, z, width, height, length, corner = 0, taper = 1, rake = 0) {
    const w = width / 2, l = length / 2, k = Math.min(corner, w * .95, l * .95);
    const shape = k
      ? [[w-k,l], [w,l-k], [w,-l+k], [w-k,-l], [-w+k,-l], [-w,-l+k], [-w,l-k], [-w+k,l]]
      : [[w,l], [w,-l], [-w,-l], [-w,l]];
    this.loft(c, shape.map(([a,b]) => [x+a, y, z+b]),
      shape.map(([a,b]) => [x+a*taper, y+height, z+b*taper+rake]));
  }

  round(c, x, y, z, radius, height, depth = radius, taper = 1, rake = 0, n = 12) {
    const lower = [], upper = [];
    for (let i = 0; i < n; i++) {
      const a = i * 2 * Math.PI / n;
      const dx = radius * Math.cos(a), dz = depth * Math.sin(a);
      lower.push([x+dx, y, z+dz]);
      upper.push([x+dx*taper, y+height, z+dz*taper+rake]);
    }
    this.loft(c, lower, upper);
  }

  rod(c, a, b, r, end = r, n = 4) {
    const direction = new THREE.Vector3().fromArray(b).sub(new THREE.Vector3().fromArray(a)).normalize();
    const right = new THREE.Vector3(0, 1, 0);
    if (Math.abs(direction.y) > .95) right.set(1, 0, 0);
    right.cross(direction).normalize();
    const up = new THREE.Vector3().crossVectors(right, direction);
    const lower = [], upper = [];
    for (let i = 0; i < n; i++) {
      const t = (i + .5) * Math.PI * 2 / n;
      const v = right.clone().multiplyScalar(Math.sin(t)).addScaledVector(up, Math.cos(t));
      lower.push([a[0]+r*v.x, a[1]+r*v.y, a[2]+r*v.z]);
      upper.push([b[0]+end*v.x, b[1]+end*v.y, b[2]+end*v.z]);
    }
    this.loft(c, lower, upper, n > 4 || r > .05);
  }

  finish() {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    geometry.setIndex(this.indices);
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    const material = new THREE.MeshPhongMaterial({
      vertexColors: true, side: THREE.DoubleSide, flatShading: true,
      specular: 0x20252b, shininess: 22, emissive: 0x080b10,
    });
    const vessel = new THREE.Mesh(geometry, material);
    vessel.castShadow = vessel.receiveShadow = true;
    return vessel;
  }
}

// Width at each station as a fraction of the half-beam.
const stations = [
  [-30,.11], [-29.6,.32], [-28.6,.55], [-26,.72], [-22,.84], [-17,.94],
  [-12,.99], [-6,1], [0,1], [6,.99], [12,.935], [16,.84], [20,.7],
  [23,.55], [26,.34], [28,.18], [30,.012],
];
function widthAt(z) {
  for (let i = 1; i < stations.length; i++) {
    const [end, b] = stations[i];
    if (z <= end) {
      const [start, a] = stations[i-1];
      return a + (b-a)*(z-start)/(end-start);
    }
  }
  return 0;
}

// Cosmetic finishes use the same mesh and lighting as the original paint.
// Split each plate into coloured strips instead of floating decals over a
// curved hull. Adjacent sections use the same seam at their shared station.
const indigo = {
  hull: 0x142e59, steel: 0x31538d, trim: 0xffd067, crown: 0x4267a1,
  planks: [0x253d70,0x1c335e,0x29457e,0x213966],
  bands: [0x132957,0x407caf,0x1a3465,0xffd067,0x203974,0xffd067],
};
const frost = {
  hull: 0xace0e7, steel: 0xd5e9ee, trim: 0x166681, crown: 0x91dce4,
  planks: [0x80b0bf,0x7aa6bb,0x8abaca,0x75a1b3],
  bands: [0xe1f5f7,0x56b4bd,0x166681,0xb0e0ec,0xf0fcff,0x2e899f],
};

function inlay(m, finish, i, a, b, c, d, z0, z1) {
  const mix = (p,q,t) => p.map((v,k) => v+(q[k]-v)*t);
  const steps = finish === indigo ? Math.ceil(z1-z0) : 1;
  let previous;
  for (let n = 0; n <= steps; n++) {
    const t = n/steps;
    const lo = mix(a,b,t), hi = mix(c,d,t);
    const angle = (z0+(z1-z0)*t)*Math.PI/5;
    const wave = .45+.19*Math.sin(angle)+.07*Math.sin(2*angle+.7);
    const cuts = finish === indigo
      ? [0,wave-.17,wave-.105,wave,wave+.092,.90,1]
      : (i+n)%2 ? [0,.1,.16,.33,.75,.91,1] : [0,.49,.76,.84,.88,.91,1];
    const row = cuts.map(k => mix(lo,hi,k));
    if (previous) for (let j = 0; j < finish.bands.length; j++)
      m.face(finish.bands[j], [previous[j],row[j],row[j+1],previous[j+1]]);
    previous = row;
  }
}

// Clip each run of deck boards to the flared bow and rounded transom.
function planks(m, profile, timber, step, finish) {
  let seed = 893;
  const light = timber === 'light';
  const colors = finish?.planks ?? (light
    ? [0xd5a76e,0xe1bb82,0xdbae78,0xdeb57d] : [0xae7d54,0xc19064,0xba865b,0xc4976f]);
  for (let i = 1; i < profile.length; i++) {
    const [z0,full0,y0] = profile[i-1], [z1,full1,y1] = profile[i];
    const w0 = finish ? full0*.4 : full0, w1 = finish ? full1*.4 : full1;
    if (finish) for (const s of sides)
      inlay(m,finish,i,[s*w0,y0,z0],[s*w1,y1,z1],[s*full0,y0,z0],[s*full1,y1,z1],z0,z1);
    for (const s of sides) for (let x = 0; x < Math.max(w0,w1); x += step) {
      const a = Math.min(x,w0), b = Math.min(x,w1);
      const c = Math.min(x+step,w0), d = Math.min(x+step,w1);
      seed = (seed*16807) % 2147483647;
      const points = [[s*a,y0,z0], [s*b,y1,z1]];
      if (d > b) points.push([s*d,y1,z1]);
      if (c > a) points.push([s*c,y0,z0]);
      m.face(colors[seed % 4], points);
    }
  }
}

// A tiny stroke alphabet for painted hull names on the six destroyers.
// Digits in each pair are the column and row on a ten-unit grid.
const kana = {
  ム: ['41 17 86','64 88'], ツ: ['12 24','42 54','82 76 48'], キ: ['13 82','16 85','41 58'],
  フ: ['12 82 65 38'], カ: ['13 83 78 58','51 46 28'], ケ: ['31 14','23 83','63 56 38'],
  ロ: ['12 17 87 82 12'], ウ: ['41 43','15 13 83 76 48'], ユ: ['22 72 67','17 87'],
  セ: ['14 83 65','31 37 87'], ア: ['12 82 64','44 46 28'], シ: ['21 42','13 34','18 56 83'],
  マ: ['12 82 56','34 68'], ゛: ['70 81','80 91'],
};
const destroyers = {
  mutsuki: 'ムツキ', fubuki: 'フブキ', kagero: 'カゲロウ',
  yukikaze: 'ユキカゼ', akizuki: 'アキヅキ', shimakaze: 'シマカゼ',
};
function inscription(m, id, beam, sheer, s) {
  const word = destroyers[id];
  if (!word) return;
  const scale = (sheer-1.17)/10;
  [...word].forEach((letter,i) => {
    const z = ((word.length-1)/2-i)*2.38*s;
    const [main, accent] = letter.normalize('NFD');
    for (const path of [...kana[main], ...(accent ? kana['゛'] : [])]) {
      const pts = path.split(' ').map(pair => {
        const t = z - (Number(pair[0])-4.5)*scale*s;
        return [s*(beam*widthAt(t)+.015), sheer-.48-scale*Number(pair[1]), t];
      });
      for (let j = 1; j < pts.length; j++) m.rod(silver,pts[j-1],pts[j],.095);
    }
  });
}

function hull(m, {id, beam, deck, sheer, hullColor, steel, carrier, small, finish}) {
  const profile = stations.map(([z,w]) => [z,w*beam,deck(z)]);
  const edges = [
    // Baseline, breadth, length, amount to follow sheer, paint, optional patterned plate
    [-2.6,.48,.80,0,0x862f2d], [-2.35,.68,.865,0,0x832c2d], [-1.8,.86,.923,0,0x9d3430],
    [.46,.97,.952,0,0xcd4534], [.72,.985,.957,0,ink],
    [1,.993,.96,.06,dark], [sheer-.48,1,.993,.92,hullColor,finish],
    [sheer-.36,1.016,.995,.95,finish?.trim ?? steel], [sheer-.16,1,.998,1,hullColor],
    [sheer-.05,1.006,1,1,rim], [sheer,1,1,1,dark],
  ];
  for (const s of sides) {
    let previous;
    for (const [base, ratio, len, rise, c, panelFinish] of edges) {
      const points = profile.map(([z,w,y]) => [s*w*ratio,base+(y-sheer)*rise,z*len]);
      if (previous) {
        for (let i = 1; i < points.length; i++) {
          if (panelFinish) {
            const z0 = profile[i-1][0], z1 = profile[i][0];
            // Keep a plain, dark nameplate behind the silver lettering.
            if (small && z0 >= -6 && z1 <= 6)
              m.face(ink,[previous[i-1],previous[i],points[i],points[i-1]]);
            else inlay(m,panelFinish,i,previous[i-1],previous[i],points[i-1],points[i],z0,z1);
            continue;
          }
          // Slight variations in plate paint and a soft contact shadow at the water.
          const light = 1 - (i*7 % 5)*.024;
          const tint = c === hullColor ? [.61*light,.61*light,light,light] : null;
          m.face(c,[previous[i-1],previous[i],points[i],points[i-1]],tint);
        }
        for (const j of [0,points.length-1]) {
          const u = previous[j], v = points[j];
          m.face(c, [u,v,[0,v[1],v[2]],[0,u[1],u[2]]]);
        }
      } else {
        for (let i = 1; i < points.length; i++) {
          const a = points[i-1], b = points[i];
          m.face(c, [a,b,[0,b[1],b[2]],[0,a[1],a[2]]]);
        }
      }
      previous = points;
    }
    // Portholes, fairleads and a fine two-level rail.
    const rail = (z,h) => [s*widthAt(z)*beam*.978, deck(z)+h, z];
    for (let z = -25; z <= 25; z += 1.25) {
      if (Math.abs(z) > 12 || (!small && z > -8 && z < 5)) {
        const x = s*widthAt(z/.99)*beam, y = deck(z)-.78;
        m.rod(ink,[x-s*.12,y,z],[x+s*.05,y,z],.122,.122,7);
      }
    }
    if (small) inscription(m,id,beam,sheer,s);
    for (let i = 0; i < profile.length - 1; i++) {
      const a = profile[i][0], b = profile[i+1][0];
      const count = Math.ceil((b-a)/1.72);
      for (let j = 0; j < count; j++) {
        const z = a+(b-a)*j/count;
        m.rod(steel, rail(z,-.035), rail(z,.52),.045);
      }
      for (const h of [.25,.51]) m.rod(h>.4 ? silver : steel,rail(a,h),rail(b,h),.034);
    }
    const x = s*widthAt(25.5)*beam;
    m.rod(dark,[x-s*.42,deck(25)-1,25.3],[x,deck(25)-1,25.3],.34,.34,8);
    m.rod(ink,[x,deck(25)-1,25.3],[x+s*.06,deck(25)-1,25.3],.21,.21,8);
    for (const z of [-26,-24,22.5,24,25.5]) {
      const bx = s*widthAt(z)*beam*.73;
      m.round(dark,bx,deck(z)-.06,z,.14,.32,.14,1,0,7);
      m.round(rim,bx,deck(z)+.26,z,.17,.06,.17,1,0,7);
    }
    m.rod(dark,[s*.39,deck(23)+.085,23],[s*.3,deck(28)+.1,28],.068);
  }
  planks(m,profile,small || carrier ? 'dark' : 'light',.32,finish);
  m.rod(brass,[0,deck(30)-.56,29.44],[0,deck(30)-.56,30.04],.29,.29,12);
  m.rod(dark,[0,deck(29),29.1],[0,deck(29)+1.64,29.22],.074,.049);
  m.rod(rim,[0,deck(-29),-29.1],[0,deck(-29)+3.6,-29.36],.088,.048);
  flag(m,0,deck(-29)+3.5,-29.36,1.7);
}

function flag(m, x, y, z, length) {
  const cloth = (u,v,k=0) => [x + u*.36 + k, y - length*(v*.62 + u*.12), z-u*length];
  m.face(cream,[cloth(0,0),cloth(1,0),cloth(1,1),cloth(0,1)]);
  for (const sign of sides) {
    const disc = [];
    for (let i = 0; i < 16; i++) {
      const t = Math.PI*2*i/16;
      disc.push(cloth(.5+.18*Math.cos(t),.5+.29*Math.sin(t),sign*.012));
    }
    m.face(red,disc);
  }
}

// Spars with guy lines, signal flags and a red masthead pennant.
function mast(m, x, y, z, height, spread, signals, rake = .45) {
  const top = y + height, tip = z - rake;
  m.rod(dark,[x,y,z],[x,top,tip],.15,.068,6);
  for (const side of sides) {
    const leg = [x+side*spread*.39,y,z-.8];
    m.rod(dark,leg,[x,y+height*.68,z-rake*.68],.11,.06);
    m.rod(ink,leg,[x+side*spread*.78,y+height*.79,z-rake*.79],.024);
    m.rod(ink,[x+side*spread*.78,y+height*.79,z-rake*.79],[x,top,tip],.025);
  }
  for (const t of [.55,.79]) {
    const arm = spread*(t>.6 ? .8 : 1);
    m.rod(steelBlue,[x-arm,y+height*t,z-rake*t],[x+arm,y+height*t,z-rake*t],.094);
  }
  if (signals) {
    const line = i => [x+spread*(1-i*.15), y+height*.55-i*.69, z-rake*.55];
    m.rod(ink,line(0),line(4),.029);
    for (let i = 0; i < 4; i++) {
      const [u,v,a] = line(i), [p,q] = line(i+.86);
      m.face([red,cream,brass,0x4798bd][i],[line(i),[u+.62,v,a-.2],[p+.62,q,a-.2],line(i+.86)]);
    }
  }
  m.face(red,[[x,top,tip],[x+.08,top-.72,tip],[x+.39,top-.5,tip-2.72]]);
  m.round(brass,x,top-.03,tip,.105,.16,.105,1,0,6);
  return [x,top-.08,tip];
}

function stack(m, x, y, z, w, height, lean, band, steel) {
  // Swept funnels with a black lip, a painted cuff and a ladder.
  const layers = [[0,1.14,dark],[.1,1.14,dark],[.68,1,steel],[.79,1,band],[.96,1.01,ink],[1,1.06,dark]];
  for (let i = 1; i < layers.length; i++) {
    const [from, width] = layers[i-1], [to, end, color] = layers[i];
    m.round(color,x,y+from*height,z-lean*from,w*width,(to-from)*height,w*width*1.38,end/width,-lean*(to-from));
  }
  m.round(0x121b25,x,y+height,z-lean,w*.92,.04,w*1.28);
  for (const side of sides) {
    const edge = x+side*w*.8;
    m.rod(rim,[edge,y,z+w],[edge,y+height*.92,z-lean*.92+w],.065);
    for (let i = .16; i < .91; i += .12) {
      m.rod(rim,[edge,y+height*i,z-lean*i+w*.73],[edge,y+height*i,z-lean*i+w*1.06],.034);
    }
  }
  return new THREE.Vector3(x,y+height+.08,z-lean);
}

function gallery(m, x, y, z, w, d, steel, windows = true) {
  m.box(dark,x,y,z,w,.13,d,.45);
  m.box(steel,x,y+.13,z,w*.9,.53,d*.92,.45,.94);
  m.box(windows ? glass : dark,x,y+.65,z,w*.87,.41,d*.9,.45);
  if (windows) {
    for (let i = -2; i <= 2; i++) m.box(rim,x+i*w*.135,y+.65,z+d*.45,.066,.41,.09);
    for (const s of sides) for (let j = -1; j < 2; j++)
      m.box(rim,x+s*w*.434,y+.65,z+j*d*.19,.09,.41,.08);
  }
  m.box(rim,x,y+1.06,z,w+.16,.14,d+.16,.45);
  m.box(steel,x,y+1.2,z,w,.08,d,.4);
}

function tender(m, x, y, z, size, side) {
  const w = size*.14;
  for (const s of sides) {
    const a = z + s*size*.3;
    m.rod(dark,[x-side*w,y-.9,a],[x-side*w,y+1,a],.075);
    m.rod(rim,[x-side*w,y+1,a],[x+side*w*.34,y+1,a],.074);
    m.rod(ink,[x,y+.98,a],[x,y+.45,a],.04);
  }
  m.round(dark,x,y-.25,z,w*.7,.4,size*.4,1.4);
  m.round(cream,x,y+.15,z,w,.28,size*.55,1.05);
  m.round(0xb67742,x,y+.43,z,w*.83,.045,size*.48);
  for (let j = -1; j <= 1; j++) m.box(silver,x,y+.48,z+j*size*.22,w*1.48,.055,.18);
}

function bollardPair(m,x,y,z) {
  m.box(dark,x,y,z,.67,.09,1.37,.16);
  for (const s of sides) {
    m.round(ink,x,y+.09,z+s*.34,.18,.29,.18,1,0,8);
    m.round(steelBlue,x,y+.38,z+s*.34,.23,.06,.23,1,0,8);
  }
}

function skylight(m, x, y, z, w, d, steel) {
  m.box(dark,x,y,z,w,.21,d,.12);
  m.box(steel,x,y+.21,z,w,.62,d,.17,.83);
  m.box(rim,x,y+.83,z,w*.87,.1,d*.86,.11);
  for (let i = -1; i <= 1; i++) m.box(dark,x,y+.93,z+i*d*.19,w*.62,.06,.12);
}

// Compact lattice cranes for lowering the tenders.
function davit(m, x, y, z, reach, steel) {
  const a = [x,y+1,z], b = [x,y+2.45,z-reach], c = [x,y+3.4,z];
  m.round(dark,x,y,z,.53,.36);
  m.round(steel,x,y+.36,z,.31,3.1,.31,.62);
  m.rod(ink,c,b,.033);
  m.rod(ink,b,[x,y+.92,z-reach],.034);
  const point = (t,u) => [x,a[1]+(b[1]-a[1])*t+u*.46*(1-.73*t),z-t*reach];
  for (const s of sides) m.rod(steelBlue,point(0,s),point(1,s),.092,.058);
  for (let i = 0; i < 8; i++) {
    const s = i%2 ? 1 : -1;
    m.rod(steelBlue,point(i/8,s),point((i+1)/8,-s),.049);
  }
  m.round(brass,x,y+.76,z-reach,.1,.22,.1,.7,0,6);
}

// Positions, barrel offsets and scale shared with the live fire renderer.
export function batteryLayout(id, type) {
  const large = id === 'yamato' || id === 'musashi';
  const early = id === 'kuma' || id === 'sendai';
  const scale = large ? 1.15 : type === 'BB' ? 1.03 : type === 'DD' ? .73 : .83;
  const barrels = large || id === 'mogami' ? [-1,0,1] : [-.68,.68];
  const stations = [[17.4,0]];
  if (type === 'BB' || (type === 'CL' && !early) || id === 'akizuki') stations.push([11.9,1.87]);
  if (id !== 'tone') {
    stations.push([-19.8,0]);
    if (!large && !early && id !== 'mutsuki') stations.push([-14.99,1.84]);
  }
  return {scale, barrels, stations};
}

function deckPod(m,z,y,s,lift,steel,barrels,mounts,finish) {
  const f = mounts ? 1 : Math.sign(z);
  m.round(dark,0,y-.23,z,2.03*s,.53,2.03*s,.97);
  if (lift) {
    m.round(steelBlue,0,y+.3,z,1.96*s,lift,1.96*s,.93);
    m.round(dark,0,y+.3+lift*.73,z,1.95*s,.13,1.95*s,.97);
  }
  y += .3+lift;
  // The viewer and cruising modes retain a single baked silhouette.
  // In duels only the rotating portion lifts off its fixed barbette.
  const station = z, height = y;
  if (mounts) {
    m = new Model();
    z = y = 0;
  }
  m.round(finish?.trim ?? rim,0,y,z,1.91*s,.18,1.91*s,.99);
  m.box(steel,0,y+.18,z,s*4,s*1.68,s*4.36,s*.79,.81,-f*s*.36);
  m.box(finish?.crown ?? rim,0,y+.18+s*1.68,z-f*s*.36,s*3.26,.12,s*3.58,s*.62);
  m.box(finish?.trim ?? dark,0,y+.3+s*1.68,z-f*s*1.25,s*2.17,.16,s*.43,.09);
  for (const n of barrels) {
    const a = [n*s,y+.18+s*.72,z+f*s*1.54];
    const b = [n*s,y+.18+s*1.62,z+f*s*7.4];
    m.rod(dark,a,b,.22*s,.135*s,6);
  }
  if (mounts) {
    const mesh = m.finish();
    mesh.name = 'main-gun';
    mesh.userData.station = station;
    mesh.position.set(0,height,station);
    mesh.rotation.y = station < 0 ? Math.PI : 0;
    mounts.push(mesh);
  }
}

// Each profile changes the actual silhouette. Dimensions are intentionally
// exaggerated to keep the miniature readable from a distance.
const designs = {
  // half-beam, freeboard, bridge position, floors, funnel stations, mast height
  mutsuki:   [2.68,2.38, 8, 1,[ 2,-5],    12.8],
  fubuki:    [2.85,2.44, 9, 2,[ 4,-4],    13.9],
  kagero:    [2.96,2.58, 9, 2,[ 3,-3],    14.3],
  yukikaze:  [2.91,2.58, 9, 2,[ 3,-3],    14.6],
  akizuki:   [3.04,2.65, 7, 3,[-1],       14.8],
  shimakaze: [3.11,2.68, 9, 2,[ 3,-3.3],  15.3],
  kuma:      [3.21,2.78,10, 2,[ 5, 0,-5], 14.4],
  sendai:    [3.3, 2.78,10, 2,[ 5, 1,-3,-7],15],
  myoko:     [3.57,2.98, 6, 3,[ 0,-5.8],  15.6],
  takao:     [3.75,3.06, 6, 4,[ 0,-6],    16.3],
  mogami:    [3.72,3.1,  6, 3,[-1.3],     15.9],
  tone:      [3.84,3.06, 4, 3,[-3],       16.2],
  kongo:     [4.12,3.22, 6, 4,[ 0,-6],    17.4],
  haruna:    [4.19,3.34, 6, 5,[ 0,-5.8],  17.7],
  fuso:      [4.36,3.38, 7, 6,[-1],       19.9],
  nagato:    [4.54,3.57, 5, 4,[-2.3],     17.6],
  musashi:   [4.98,3.67, 5, 5,[-2],       18.2],
  yamato:    [5.11,3.73, 5, 4,[-2],       18.5],
  hosho:     [3.43,3.27,10, 1,[ 2,-1,-4], 12.8],
  akagi:     [4.28,3.55, 1, 2,[-4.5],     15],
  kaga:      [4.48,3.78, 8, 2,[-5.5],     15.7],
  soryu:     [3.83,3.36, 8, 2,[-1,-6],    14.3],
  hiryu:     [3.92,3.45, 4, 2,[-1,-6],    14.6],
  shokaku:   [4.42,3.58, 8, 3,[-1,-6],    16.9],
};

function superstructure(m, cfg, anchor) {
  const {id, beam, deck, sheer, bridge, floors, stacks, top, small, heavy, steel, band} = cfg;
  const broad = id === 'yamato' || id === 'musashi';
  const early = id === 'kuma' || id === 'sendai';
  const longForedeck = id === 'tone';
  const section = heavy ? 1 : small ? .79 : .91;
  const base = sheer+(heavy ? 2 : 1.55);
  const half = beam*(small ? .6 : .69);
  const aft = longForedeck ? -10 : -13;
  const front = bridge+3;
  m.box(steel,0,sheer-.06,(aft+front)/2,half*2,base-sheer,front-aft,1,.95);
  m.box(rim,0,base-.12,(aft+front)/2,half*2+.36,.18,front-aft+.3,1);
  m.box(steelBlue,0,base+.06,(aft+front)/2,half*2,.07,front-aft,1);
  for (const side of sides) {
    for (let z = aft+1; z < front-1; z += 1.23) {
      m.box(glass,side*half*.985,base-.92,z,.1,.29,.57);
    }
    for (const z of [-8.8, ...(heavy || early || id==='yukikaze' ? [2.9] : [])]) {
      tender(m,side*beam*.82,base-.09,z,heavy ? 4.62 : 3.66,side);
    }
    for (const z of [-14.5,20]) bollardPair(m,side*beam*.53,deck(z),z);
    if (small) {
      // Ladder up the side of the bridge.
      for (const n of [-.31,.31]) {
        m.rod(rim,[side*half,sheer,bridge-1+n],[side*half,base,bridge-1+n],.051);
      }
      for (let i=1; i<6; i++) m.box(rim,side*half,sheer+i*.26,bridge-1,.08,.055,.65);
    }
    if (!small) {
      for (const z of [-11,-4,1,6]) {
        m.rod(dark,[side*half,sheer+.3,z],[side*beam*.96,base+.12,z],.15);
        m.round(rim,side*beam*.86,base,z,.78,.26,.89,.98,0,8);
        m.round(steel,side*beam*.86,base+.25,z,.61,.45,.62,.84,0,8);
        m.round(dark,side*beam*.86,base+.68,z,.48,.1,.5,1,0,8);
      }
    }
  }

  const width = half*(id==='takao' || small ? 2.02 : 1.74);
  const offset = id === 'fuso' ? .26 : id==='nagato' ? -.21 : .08;
  let y = base+.13;
  for (let i = 0; i < floors; i++) {
    const w = width*(1-i*.094)+(i===floors-1 ? .6 : 0);
    const long = section*5-i*.34;
    if (i===1 && (broad || id==='nagato')) {
      m.round(steel,0,y,bridge-i*offset,w*.46,1.29,long*.45,.94);
      m.round(rim,0,y+.97,bridge-i*offset,w*.49,.13,long*.48,.99);
    } else {
      gallery(m,0,y,bridge-i*offset,w,long,steel,i===0 || i===floors-1);
    }
    if (i===0 || (heavy && i===floors-2)) {
      const span = w*.51+.51;
      for (const side of sides) {
        const x = side*span;
        m.rod(dark,[side*w*.37,y+.11,bridge],[x,y+1,bridge],.128);
        m.box(rim,x,y+1,bridge-i*offset,1.21,.16,1.51,.2);
        m.box(steelBlue,x,y+1.16,bridge-i*offset,1.06,.47,1.29,.16);
        m.round(side>0 ? red : 0x30b296,x,y+1.63,bridge-i*offset,.14,.21);
      }
    }
    y += 1.28;
  }
  const wheel = bridge-(floors-1)*offset;
  anchor.bridgeCam = new THREE.Vector3(0,y+.64,bridge+2.42);
  if (heavy) {
    m.round(steel,0,y,wheel,1.42,1.26,1.53,.76);
    m.box(steelBlue,0,y+1,wheel,5.7,.56,1,.31);
    m.round(rim,0,y+1.26,wheel,1.12,.2);
    m.round(steel,0,y+1.45,wheel,.86,.6,.84,.72);
    for (const s of sides) m.box(silver,s*2.64,y+1.5,wheel,.63,.28,1.12,.1);
  } else {
    m.round(steel,0,y,wheel,.9,.72,.88,.89);
    m.round(rim,0,y+.72,wheel,.87,.2);
  }
  const peak = mast(m,0,y-.25,wheel-1.19,top-y+.25,beam*.82,true,id==='shimakaze' ? 1.37 : .45);
  const sternBridge = longForedeck ? -8 : early ? -11 : -10.8;
  if (!small || id === 'shimakaze') gallery(m,0,base+.13,sternBridge,width*.79,2.58,steel);
  const low = ['mutsuki','yukikaze','fuso','tone','yamato'].includes(id);
  const rear = mast(m,0,base+.22,sternBridge,top*(low ? .67 : .78)-base,beam*.69,false,.15);
  for (const side of sides) {
    const cable = (p) => [p[0]+side*.31,p[1]-.9,p[2]];
    m.rod(ink,cable(peak),cable(rear),.027);
    m.rod(ink,cable(rear),[side*beam*.37,deck(-26)+.3,-26],.023);
    m.rod(ink,cable(peak),[side*beam*.6,deck(16)+.22,16],.024);
  }
  const w = stacks.length > 2 ? .89 : stacks.length === 1 ? beam*.355 : beam*.285;
  for (let i = 0; i < stacks.length; i++) {
    const h = (heavy ? 5.84 : small ? 4.36 : 5.08)+(i===0 ? .56 : 0);
    const lean = early || id==='mutsuki' || id==='haruna' ? .09 : heavy ? 1.32 : 1.03;
    const slim = i===1 && (id==='shimakaze' || id==='fubuki');
    anchor.funnelTop = stack(m,0,base+.11,stacks[i],w*(slim ? .77 : 1),h*(slim ? .81 : 1),lean,band,steel);
  }
  if (small) {
    for (const z of stacks.length===1 ? [-6.2,3.04] : [-7.1,0]) {
      skylight(m,0,base+.13,z,1.63,2.04,steel);
    }
    if (id==='mutsuki' || id==='yukikaze') davit(m,0,base+.13,-11,3.9,steel);
    if (id==='shimakaze' || id==='akizuki') skylight(m,0,deck(-26),-26,1.38,2.86,steel);
  } else {
    davit(m,beam*.61,sheer,-18,4.7,steel);
    if (id==='musashi' || id==='haruna' || id==='takao') davit(m,-beam*.61,sheer,-18,4.7,steel);
    if (!early) skylight(m,0,base+.13,bridge-3.58,2.06,1.42,steel);
  }
  const {scale,barrels,stations} = batteryLayout(id,cfg.type);
  for (const [z,lift] of stations) deckPod(m,z,deck(z),scale,scale*lift,steel,barrels,cfg.mounts,cfg.finish);
  if (broad || longForedeck || id === 'mogami') {
    const z = longForedeck ? -16 : -25;
    m.box(dark,0,deck(z),z,2,.21,4.8,.12);
    airplane(m,0,deck(z)+.2,z,1.07);
    if (longForedeck) airplane(m,0,deck(-23),-23,1.03);
  }
}

function airplane(m, x, y, z, s) {
  const green = 0x405e55;
  const pt = (u,v,a) => [x+s*u,y+s*v,z+s*a];
  m.rod(green,pt(0,.68,-1.8),pt(0,.7,.96),s*.14,s*.34,8);
  m.rod(ink,pt(0,.7,.94),pt(0,.7,1.36),s*.34,s*.31,8);
  m.rod(brass,pt(0,.7,1.36),pt(0,.7,1.57),s*.13,.03,6);
  m.rod(ink,pt(.44,1.17,1.43),pt(-.44,.23,1.43),.053);
  m.round(0x7ea0af,x,y+.88*s,z,.24*s,.24*s,.58*s,.51);
  m.box(green,x,y+.62*s,z-1.54*s,s*.12,s*.72,s*.69,0,.48,-.12);
  for (const side of sides) {
    const tip = 2.36*side;
    const wing = [[0,-.41],[tip*.91,-.21],[tip,.06],[tip,.48],[tip*.91,.68],[0,.81]]
      .map(([u,a]) => pt(u,.58,a));
    m.loft(green,wing,wing.map(([u,v,a]) => [u,v+.13,a]));
    m.round(red,x+1.48*s*side,y+.58*s+.14,z+.22*s,.265*s,.023);
    m.box(green,x+side*s*.41,y+.58*s,z-1.46*s,s*.99,.13,s*.57,.14);
    m.box(ink,x+side*s*.55,y,z+.17*s,.1,.61*s,.24);
  }
}

function flightDeck(m, cfg, anchor) {
  const {id,beam,sheer,bridge,floors,stacks,steel,band,top} = cfg;
  const side = id === 'akagi' || id === 'hiryu' ? 1 : -1;
  const d = beam*1.38, h = sheer+3.65, x = side*(d-.16);
  anchor.deckY = h+.089;
  m.box(steel,0,sheer-.08,0,beam*1.8,3.14,43,1.35,.98);
  m.box(dark,0,h-.65,0,beam*2.06,.44,47,1.55);
  for (const s of sides) {
    m.box(rim,s*beam*.94,sheer+1.3,0,.81,.17,39);
    for (let z = -18; z < 20; z+=3.4) {
      m.box(dark,s*beam*.891,sheer+.34,z,.11,.8,2.1);
      m.rod(steelBlue,[s*beam*.86,sheer+1.33,z],[s*(d-.23),h-.21,z],.15);
      m.rod(steelBlue,[s*beam*.87,sheer+1.33,z+1.17],[s*(d-.23),h-.21,z],.13);
    }
    for (const end of sides) {
      for (const a of [21,24,26.5]) {
        const u = s*widthAt(a*end)*beam*.83;
        m.rod(steel,[u,cfg.deck(a*end),a*end],[u,h-.34,a*end],.19);
        m.rod(dark,[u,sheer+.45,a*end],[u,h-.34,(a+2)*end],.1);
      }
    }
    for (const z of [-15,15]) tender(m,s*beam*1.09,sheer+.79,z,4,s);
  }
  const early = id==='hosho' || id==='akagi';
  const edge = [[-29,.89],[-28,1],[-22,1],[-16,1],[-8,1],[0,1],[8,1],[16,1],
    [23,early ? .95 : 1],[28,early ? .82 : .93],[29,early ? .74 : .86]];
  const profile = edge.map(([z,w]) => [z,w*d,h]);
  const outline = y => profile.map(([z,w])=>[w,y,z]).concat(profile.map(([z,w])=>[-w,y,z]).reverse());
  const underside = outline(h-.39);
  m.loft(steel,underside,outline(h),false);
  m.face(dark,underside);
  planks(m,profile,id==='kaga' || id==='hiryu' ? 'dark' : 'light',.31,cfg.finish);
  for (const s of sides) {
    m.box(cream,s*d*.73,h+.01,0,.12,.04,56);
    m.box(cfg.finish?.trim ?? rim,s*d,h-.36,-4,.23,.35,46);
    for (let z=-22; z<=24;z+=2)
      m.box(silver,s*d*.91,h+.015,z,.42,.04,.12);
  }
  for (let i = -22; i < 20; i+=2) m.box(cream,0,h+.018,i,.14,.04,1.21);
  for (const z of [-15,3,16]) {
    for (const s of sides) {
      m.box(dark,s*d*.44,h+.012,z,.083,.035,3.98);
      m.box(dark,0,h+.012,z+s*2,d*.9,.035,.077);
    }
  }
  for (let i = -6; i<=6;i++) m.box(i%2 ? cream : red,i*d*.13,h+.03,-27.1,d*.13,.04,3.43);
  if (id==='hosho' || id==='soryu') {
    for (let i = -2; i <= 2; i++) m.box(cream,i*d*.23,h+.035,23.3,.31,.04,6.1);
  } else {
    m.round(cream,0,h+.035,23.3,d*.63,.035,d*.63,1,0,36);
    m.round(red,0,h+.077,23.3,d*.59,.035,d*.59,1,0,36);
  }
  m.box(steel,x,h-.67,bridge,2.85,.86,6.6,.4);
  for (let i = 0; i < floors; i++)
    gallery(m,x,h+.19+1.28*i,bridge,2.65-i*.29,5-i*.7,steel);
  const y = h+.19+1.28*floors;
  const peak = mast(m,x,y,bridge-.34,top-y,2.14,true);
  anchor.bridgeCam = new THREE.Vector3(x,y+.4,bridge+2.4);
  for (const z of stacks) {
    const a = [-beam*.8,h-2.06,z], b = [-d-.68,h-1.7,z-.52];
    m.rod(steel,a,b,.89,.82,10);
    m.rod(band,b,[-d-.97,h-1.8,z-.63],.83,.79,10);
    m.rod(ink,[-d-.97,h-1.8,z-.63],[-d-1.45,h-2,z-.82],.79,.76,10);
    anchor.funnelTop = new THREE.Vector3(-d-1.45,h-2,z-.82);
  }
  const rear = mast(m,x,h,-18,3.16,1,false);
  m.rod(ink,rear,peak,.031);
  if (cfg.launching) return;
  for (const s of sides) {
    for (let i = 0; i < (id === 'hosho' ? 2 : 3); i++)
      airplane(m,s*d*.476,h+.089,-21+i*4.81+(s>0 ? .96 : 0),Math.min(1,d*.18));
  }
  airplane(m,0,h+.089,10,1.09);
}

export function buildVessel(id, type, index = 0, active = false, livery = 'standard') {
  const m = new Model();
  const group = new THREE.Group();
  group.name = id;
  const [beam,sheer,bridge,floors,stacks,top] = designs[id] || designs.shimakaze;
  const small = type === 'DD', heavy = type === 'BB', carrier = type === 'CV';
  const finish = livery === 'indigo' ? indigo : livery === 'frost' ? frost : null;
  const hullColor = finish?.hull ?? [0x56687a,0x647689,0x54677a,0x718187,0x506475,0x516678][index % 6];
  const steel = finish?.steel ?? [0x899ba6,0x93a1aa,0x8699a5,0x95a6ac,0x7f919e,0x8a9eae][index % 6];
  const band = finish?.trim ?? [cream,red,ink,cream,brass,red][index % 6];
  const deck = z => sheer + Math.max(0,z-16)*.04 + Math.max(0,z-23)*.086
    + (small ? Math.max(0,Math.min(1,(z-6)/6))*.48 : 0);
  const mounts = active && !carrier ? [] : null;
  group.userData.halfBeam = beam;
  const cfg = {id,type,mounts,finish,beam,deck,sheer,bridge,floors,stacks,top,small,heavy,carrier,steel,hullColor,band};
  hull(m,cfg);
  if (carrier) flightDeck(m,{...cfg, launching: active},group.userData);
  else superstructure(m,cfg,group.userData);
  group.add(m.finish());
  if (mounts) group.add(...mounts);
  return group;
}
