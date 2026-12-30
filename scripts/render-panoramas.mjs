// Offline asset task. Use a local Playwright + Chromium installation, or
// point PLAYWRIGHT_MODULE at playwright/index.mjs and use MODEL_BROWSER=chrome.
// Run node scripts/render-panoramas.mjs [ship IDs] after changing fleet-models.js.
// Copy the printed rows to the generated section of harbor-motion.js when
// hull dimensions, gun layout, stack positions or camera angles change.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { ROSTER } from '../fleet.js';

const root = new URL('../', import.meta.url);
const output = new URL('art/panorama/', root);
const original = ['shimakaze', 'kongo', 'takao', 'akagi'];
const ships =
  process.argv.length > 2
    ? process.argv.slice(2)
    : ROSTER.map((s) => s.id).filter((id) => !original.includes(id));
for (const id of ships) {
  if (original.includes(id)) throw Error('Reserved original panorama ' + id);
  if (!ROSTER.some((s) => s.id === id)) throw Error('Unknown ship ID ' + id);
}

// Bundle only the model generator and its local Three.js dependency. No
// server, remote sources, or game save are involved in a production render.
const code = await build({
  stdin: {
    contents:
      "export * as THREE from './vendor/three.module.js'; export {buildVessel,batteryLayout} from './fleet-models.js';",
    resolveDir: fileURLToPath(root),
  },
  platform: 'browser',
  format: 'iife',
  globalName: 'studio',
  bundle: true,
  write: false,
});

async function setup(scenes) {
  const { THREE, buildVessel } = window.studio;
  const width = 1672,
    height = 941,
    ss = 2;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingQuality = 'high';
  const renderer = new THREE.WebGLRenderer({ alpha: true, preserveDrawingBuffer: true });
  renderer.setSize(ss * width, ss * height, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  const scene = new THREE.Scene();
  const sun = new THREE.DirectionalLight(0xffddac, 3.9);
  sun.position.set(13, 47, 35);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -32, right: 32, top: 32, bottom: -32, near: 20, far: 108 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.mapSize.set(3072, 3072);
  sun.shadow.bias = -0.00062;
  const rim = new THREE.DirectionalLight(0xb6e9ff, 1.75);
  rim.position.set(-50, 10, -22);
  const fill = new THREE.HemisphereLight(0xe1efff, 0x94a2ac, 0.94);
  const bounce = new THREE.DirectionalLight(0xc6dfff, 1.88);
  bounce.position.set(48, 4, -15);
  scene.add(sun, fill, rim, bounce);
  const camera = new THREE.PerspectiveCamera(42, width / height, 12, 150);
  renderer.clippingPlanes = [new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.2)];
  // Soft contact occlusion between the deck, boats, guns and rigging.
  // Recover local view-space normals after linearizing perspective depths.
  const image = new THREE.WebGLRenderTarget(ss * width, ss * height, {
    type: THREE.HalfFloatType,
    samples: 4,
    depthTexture: new THREE.DepthTexture(ss * width, ss * height),
  });
  const pass = new THREE.Scene();
  const quad = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      uniforms: {
        source: { value: image.texture },
        depths: { value: image.depthTexture },
        extent: { value: new THREE.Vector3() },
      },
      vertexShader: `
      varying vec2 st;
      void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}`,
      fragmentShader: `
      uniform sampler2D source,depths;
      uniform vec3 extent;
      varying vec2 st;
      float viewZ(vec2 p){return 1800./(138.*texture2D(depths,p).x-150.);}
      void main(){
        vec4 paint=texture2D(source,st);
        vec3 here=vec3(st*extent.xy,viewZ(st));
        vec3 normal=normalize(cross(dFdx(here),dFdy(here)));
        if(paint.a==0.)discard;
        vec2 spin=vec2(1.,0.);
        float ao=0.;
        for(int i=0;i<16;i++){
          spin=mat2(-.737369,.67549,-.67549,-.737369)*spin;
          vec2 delta=spin*(.045+float(i)*.052);
          vec2 at=st+delta/extent.xy;
          vec3 d=vec3(delta,viewZ(at)-here.z);
          float len=length(d);
          ao+=max(0.,dot(normal,d/len)-.03)*(1.-smoothstep(.38,2.,len));
        }
        gl_FragColor=vec4(paint.rgb/paint.a*clamp(1.-ao*.19,.31,1.),paint.a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        float grain=fract(sin(dot(st,vec2(3811.37,5821.11)))*5181.);
        float panel=fract(sin(dot(floor(vec2(st.x*97.,st.y*43.)),vec2(135.22,51.83)))*1731.);
        gl_FragColor.rgb+=.017*(panel-.5);
        gl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(.61,.81,.99),.055+.12*smoothstep(45.,85.,-here.z));
        gl_FragColor.rgb=(gl_FragColor.rgb+.075*(grain-.5))*paint.a;
      }`,
    }),
  );
  quad.frustumCulled = false;
  pass.add(quad);
  const point = new THREE.Vector3();

  const textures = await Promise.all(
    scenes.map(async (source) => {
      const img = new Image();
      img.src = source;
      await img.decode();
      return img;
    }),
  );

  // Each skybox quadrant and wave texture uses only open scenery on the
  // original four panoramas. The hull itself always comes from buildVessel.
  let state;
  const random = () => (state = (state * 16807) % 2147483647) / 2147483647;
  const project = (x, y, z) => {
    point.set(x, y, z).project(camera);
    return [((1 + point.x) * width) / 2, ((1 - point.y) * height) / 2];
  };
  function frame(mesh, type) {
    const azimuth = (type === 'BB' ? 0.84 : type === 'CV' ? 0.69 : 0.65) + 0.085 * random();
    const radius = (type === 'CV' ? 61 : 54) + random() * 6;
    camera.position.set(radius * Math.sin(azimuth), type === 'CV' ? 13 : 8.8, radius * Math.cos(azimuth));
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    camera.updateProjectionMatrix();
    const v = mesh.geometry.attributes.position;
    const bounds = new THREE.Box3();
    for (let i = 0; i < v.count; i++)
      if (v.getY(i) >= 0) bounds.expandByPoint(point.fromBufferAttribute(v, i).project(camera));
    const size = bounds.getSize(new THREE.Vector3());
    const k = Math.min((type === 'DD' ? 1.53 : 1.6) / size.x, 1.47 / size.y);
    const matrix = camera.projectionMatrix.elements;
    matrix[0] *= k;
    matrix[5] *= k;
    matrix[8] = bounds.max.x * k - 0.936;
    matrix[9] = bounds.min.y * k + 0.618;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    const span = (2 * radius) / matrix[5];
    quad.material.uniforms.extent.value.set((span * width) / height, span, 1);
    return project(0, 0, -100000)[1];
  }

  const layer = document.createElement('canvas');
  layer.width = width;
  layer.height = height;
  const bg = layer.getContext('2d');
  function horizon(h, index, cv) {
    const sky = [
      [0, 0, 684, 420],
      [1, 0, 727, 410],
      [2, 235, 582, 418],
      [3, 0, 903, 408],
    ];
    const left = cv && index % 2 === 0 ? 3 : index % 3;
    const right = left === 2 ? 0 : (left + 1 + (index % 2)) % 3;
    const flip = 840 + 160 * random();
    for (let side = 0; side < 2; side++) {
      const [key, x, w, y] = sky[side ? right : left];
      bg.clearRect(0, 0, width, height);
      bg.save();
      if (side) {
        bg.translate(width, 0);
        bg.scale(-1, 1);
      }
      const span = side ? width - flip + 230 : flip + 15;
      // Keep the glare on only one side of the panorama.
      const crop = side && left !== 2 && key !== 2 ? 180 : 0;
      bg.drawImage(textures[key], x + crop, 0, w - crop, y, 0, 0, span, h + 4);
      if (side) {
        bg.globalCompositeOperation = 'destination-in';
        const grad = bg.createLinearGradient(span - 228, 0, span, 0);
        grad.addColorStop(0, '#fff');
        grad.addColorStop(1, '#fff0');
        bg.fillStyle = grad;
        bg.fillRect(0, 0, span, h + 5);
      }
      bg.restore();
      ctx.drawImage(layer, 0, 0);
    }
  }
  function sea(h, index) {
    // Perspective bands of sunlit water, with a feathered join on the far rim.
    let y = height;
    for (let i = 0; y > h && i < 24; i++) {
      const size = Math.max(28, Math.min(i === 0 ? 111 : 95, (y - h) * 0.28));
      const edge = Math.max(h, y - size);
      const overlap = Math.min(40, size * 0.37);
      bg.clearRect(0, 0, width, height);
      bg.save();
      if ((i + index) % 2) {
        bg.translate(width, 0);
        bg.scale(-1, 1);
      }
      const src = i === 0 ? (index % 2 === 0 ? 0 : 2) : [3, 0, 2][(i + index) % 3];
      const dy = src === 0 ? 148 : src === 2 ? 104 : 94;
      const trim = 120 + random() * 245;
      bg.drawImage(
        textures[src],
        random() * trim,
        941 - dy,
        width - trim,
        dy,
        0,
        edge - overlap,
        width,
        y - edge + overlap + 0.5,
      );
      if (edge > h) {
        bg.globalCompositeOperation = 'destination-in';
        const g = bg.createLinearGradient(0, edge - overlap, 0, edge);
        g.addColorStop(0, '#fff0');
        g.addColorStop(1, '#fff');
        bg.fillStyle = g;
        bg.fillRect(0, 0, width, height);
      }
      bg.restore();
      ctx.drawImage(layer, 0, 0);
      y = edge;
    }
    const grad = ctx.createLinearGradient(0, h, 0, height);
    grad.addColorStop(0, '#98daffce');
    grad.addColorStop(0.15, '#187fc555');
    grad.addColorStop(0.6, '#0069b126');
    grad.addColorStop(1, '#00659711');
    ctx.fillStyle = grad;
    ctx.fillRect(0, h, width, height - h);
    for (let i = 0; i < 4000; i++) {
      const x = random() * width,
        d = random() ** 1.6;
      const r = random() ** 3;
      ctx.fillStyle = 'rgba(255,252,239,' + (0.12 + r * 0.77) + ')';
      ctx.fillRect(x, h + (height - h) * d, 1 + r * (3 + 5 * d), 0.4 + r * (0.7 + 1.1 * d));
    }
  }
  function trail(beam) {
    const outline = [
      [28.5, 0],
      [26, 0.28],
      [23, 0.48],
      [20, 0.62],
      [16, 0.81],
      [10, 0.93],
      [0, 0.97],
      [-13, 0.94],
      [-20, 0.86],
      [-26, 0.67],
      [-29, 0.36],
      [-31, 0],
      [-54, 0],
    ];
    return outline.map(([z, a]) => project(beam * a, 0.2, z));
  }
  function shadow(wake) {
    ctx.save();
    ctx.filter = 'blur(18px)';
    ctx.fillStyle = '#042038a6';
    ctx.beginPath();
    wake.forEach(([x, y]) => ctx.lineTo(x, y - 28));
    wake
      .slice()
      .reverse()
      .forEach(([x, y]) => ctx.lineTo(x + 40, y + 76));
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  function foam(wake) {
    const [bx, by] = wake[0];
    function sample(t) {
      const i = Math.min(wake.length - 2, Math.floor(t));
      return [0, 1].map((k) => wake[i][k] + (t - i) * (wake[i + 1][k] - wake[i][k]));
    }
    // Dense aerated wake at the waterline, drifting outward to a broken edge.
    const strength = 0.8 + random() * 0.25;
    const phase = random() * 20;
    function fleck(x, y, r, stretch, color) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(x, y, r * stretch, r, -0.17, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 4600; i++) {
      const t = random() * (wake.length - 1);
      const [x, y] = sample(t);
      const q = t * 0.74 + phase;
      const spread = 1.24 + 0.31 * Math.sin(q * 2.6) + 0.25 * Math.sin(q * 5.4) + 0.12 * Math.sin(q * 9.3);
      const rise = 46 * Math.exp(-t * 0.62) + spread * 4;
      const v = random() ** 3 * spread * strength * 40;
      const px = x + random() * 14,
        py = y + v - rise * random() + 5 * Math.sin(t * 4 + phase) + 3 * Math.cos(t * 9) - 1;
      const tone = py - y;
      fleck(px, py + 3, random() * 4.5, 3.7, tone > 16 ? '#54d0fd27' : '#a6e0ff51');
      for (let j = 0; j < 11; j++) {
        const r = random() ** 3 * 2.4 + 0.35;
        const tint = tone > 25 ? '#e7fcff4d' : tone > 14 ? '#b9f3ff73' : j < 3 ? '#b4dcff87' : '#faffffb6';
        fleck(px + random() * 24, py + random() * 18 - 10, r, random() * 1.45 + 1, tint);
      }
    }
    // Separate plumes follow ballistic arcs along and across the bow.
    for (let n = 0; n < 500; n++) {
      const sign = n % 4 === 0 ? -1 : 1;
      const span = (36 + 230 * random()) * (sign === 1 ? 1 : 0.43);
      const peak = (14 + 131 * random() ** 2) * strength * (sign === 1 ? 1 : 0.72);
      for (let j = 0; j < 74; j++) {
        const u = random();
        const x = bx + sign * span * u + random() * 21 - 7;
        const y = by - 4 * peak * u * (1 - u) + random() * 27 - 13 + u * 12;
        const r = 0.42 + (1.32 + 2.48 * (1 - peak / 154)) * random() ** 3;
        fleck(x, y, r, random() * 0.46 + 0.78, j % 3 ? '#f6ffffb8' : '#abd9f2a1');
      }
    }
    // Thin ribbons fan out from the bow into the foreground swells.
    for (let n = 0; n < 26; n++) {
      const reach = 260 + random() * 1380;
      const b = by + random() * 39;
      const slope = 0.015 + random() * 0.07;
      const start = bx + random() * 226;
      for (let j = 0; j < 460; j++) {
        const t = random() ** 1.55;
        const x = start + t * reach;
        const y = b + (Math.sin(t * 14 + phase) + Math.sin(t * 7)) * 6 + 12 * random() - slope * t * reach;
        fleck(x, y, 0.4 + 1.5 * random(), 1 + 3 * random(), '#ccfaff47');
      }
    }
  }
  window.renderShip = ({ id, type, index }) => {
    state = 1037 * (1 + index) * type.charCodeAt(0);
    const vessel = buildVessel(id, type, index, type !== 'CV'),
      mesh = vessel.children[0];
    scene.add(vessel);
    const h = Math.min(465, Math.max(342, frame(mesh, type)));
    renderer.setRenderTarget(image);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    renderer.render(pass, camera);
    ctx.clearRect(0, 0, width, height);
    const route = trail(vessel.userData.halfBeam);
    horizon(h, index, type === 'CV');
    sea(h, index);
    shadow(route);
    ctx.drawImage(renderer.domElement, 0, 0, width, height);
    foam(route);
    const { scale } = window.studio.batteryLayout(id, type);
    // The exact projected muzzle and stack coordinates drive harbor-motion.js.
    const gun = vessel.children.find((m) => m.name === 'main-gun');
    const flame = gun
      ? project(0, gun.position.y + 0.18 + scale * 1.62, gun.position.z + 7.4 * scale)
      : project(0, vessel.userData.deckY, 9);
    const anchors = [...route[0], route[11][1], ...flame];
    if (type !== 'CV') {
      // Average each black funnel opening rather than sharing a generic offset.
      const caps = [],
        lip = new THREE.Color(0x121b25);
      const { position, color } = mesh.geometry.attributes;
      let cap;
      for (let i = 0; i < position.count; i++) {
        if (
          Math.abs(color.getX(i) - lip.r) +
            Math.abs(color.getY(i) - lip.g) +
            Math.abs(color.getZ(i) - lip.b) >
          1e-6
        ) {
          cap = undefined;
          continue;
        }
        const y = position.getY(i),
          z = position.getZ(i);
        if (!cap) {
          cap = { y, z, n: 0 };
          caps.push(cap);
        }
        cap.z = (cap.n * cap.z + z) / (cap.n + 1);
        cap.y = Math.max(cap.y, y);
        cap.n++;
      }
      for (const cap of caps) anchors.push(...project(0, cap.y, cap.z));
    }
    if (!gun && type !== 'CV') throw Error('Missing battery for ' + id);
    if (anchors.length === 5 && type !== 'CV') throw Error('Missing stacks for ' + id);
    for (let i = 0; i < anchors.length; i++) {
      const limit = i === 0 || (i > 2 && i % 2 === 1) ? width : height;
      if (!(anchors[i] > 0 && anchors[i] < limit)) throw Error('Invalid projection for ' + id);
    }
    const url = canvas.toDataURL('image/webp', 0.92);
    if (!url.startsWith('data:image/webp;')) throw Error('WebP encoding unavailable');
    scene.remove(vessel);
    for (const child of vessel.children) {
      child.material.dispose();
      child.geometry.dispose();
    }
    return { data: url.split(',')[1], anchors: anchors.map(Math.round) };
  };
}

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({
  headless: true,
  channel: process.env.MODEL_BROWSER,
  args: ['--enable-unsafe-swiftshader'],
});
try {
  await mkdir(output, { recursive: true });
  const page = await browser.newPage();
  await page.addScriptTag({ content: code.outputFiles[0].text });
  const scenes = await Promise.all(
    original.map(
      async (id) =>
        'data:image/webp;base64,' + (await readFile(new URL(id + '.webp', output))).toString('base64'),
    ),
  );
  await page.evaluate(setup, scenes);
  for (const id of ships) {
    const { data, anchors } = await page.evaluate(
      (s) => window.renderShip(s),
      ROSTER.find((s) => s.id === id),
    );
    const bytes = Buffer.from(data, 'base64');
    await writeFile(new URL(id + '.webp', output), bytes);
    console.log('  ' + id + ': [' + anchors.join(', ') + '], // ' + bytes.length);
  }
} finally {
  await browser.close();
}
