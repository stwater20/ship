import { createSternWash } from './stern-wash.js';
import { cloudBanks, coastalGulls, forestLight } from './littoral.js';
import {
  drawBroadside,
  showPoints,
  updateDuelHUD,
  stageSummary,
  battleGuide,
  hitNotice,
} from './scoreboard.js';
import * as THREE from 'three';
import { gameHeight } from './viewport.js';
import { buildVessel } from './fleet-models.js';
import { createAutopilot, voyageStart } from './autopilot.js';
import { advanceBoat } from './physics.js';
import { createFestival } from './festival.js';
import { visibleWings } from './carrier-flight.js';
import { createDuel } from './duel.js';
import { createEscort } from './escort.js';
import { createEscortView } from './escort-view.js';
import { positionEscortMarks } from './escort-hud.js';
import { createDuelFX } from './duel-fx.js';
import { createHelm, gearKeys, gearGuide, configureBridge } from './helm.js';
import { createFlight, deck, flightGuide, flightHUD } from './flight.js';
import { createFlyer } from './plane-model.js';
import { buildLandscape } from './landscape.js';
import { legReward } from './fleet.js';
import { islets, chapterStart, chapterGates, isletSD, buildArchipelago } from './archipelago.js';
import {
  mulberry32,
  rng,
  rand,
  clamp,
  GEO,
  geo,
  START,
  WORLD_X,
  WORLD_Z,
  islands,
  islandByName,
  islandR,
  TW_COAST,
  TW_RIDGE,
  TW_BOX,
  landSD,
  coastSD,
  TOUR_DATA,
  TOUR_SPOTS,
} from './geography.js';

const lerp = (a, b, t) => a + (b - a) * t;
const damp = (a, b, l, dt) => lerp(a, b, 1 - Math.exp(-l * dt));
const smooth = (e0, e1, x) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};
const $ = (id) => document.getElementById(id);
// ---------- renderer / scene ----------
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, gameHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0xbfd8ea, 0.0007);
const camera = new THREE.PerspectiveCamera(55, window.innerWidth / gameHeight, 0.5, 9000);
const duelFX = createDuelFX(THREE, scene, waterHeight);
const helm = createHelm();
let flight, flyer;
const festival = createFestival(THREE, scene);

// Flat per-face lighting for the coastal landmarks
class ToonMat extends THREE.MeshLambertMaterial {
  constructor({ roughness, metalness, flatShading = true, ...p } = {}) {
    super(p);
    this.flatShading = flatShading;
    void roughness;
    void metalness;
  }
}
function resizeRender() {
  renderer.setSize(window.innerWidth, gameHeight);
  camera.aspect = window.innerWidth / gameHeight;
  camera.updateProjectionMatrix();
}
function renderFrame() {
  renderer.render(scene, camera);
}

// ---------- waves (shared CPU / GPU) ----------
const WAVES = [
  [1, 0.25, 0.16, 118],
  [0.9, 0.62, 0.135, 73],
  [1, -0.38, 0.12, 44],
  [0.55, 0.95, 0.09, 29.5],
  [1, 0.07, 0.08, 19.3],
  [-0.22, 1, 0.06, 13.1],
  [0.86, -0.7, 0.05, 9.4],
  [0.38, 0.47, 0.04, 6.7],
].map(([dx, dz, s, L]) => {
  const l = Math.hypot(dx, dz);
  const k = (2 * Math.PI) / L;
  return { dx: dx / l, dz: dz / l, s, L, k, c: Math.sqrt(9.8 / k) };
});
let waveAmp = 0.42;
let time = 0;
const _d = { x: 0, y: 0, z: 0 };
function disp(x, z, out) {
  let ox = 0,
    oy = 0,
    oz = 0;
  for (let i = 0; i < WAVES.length; i++) {
    const w = WAVES[i];
    const f = w.k * (w.dx * x + w.dz * z - w.c * time);
    const a = (w.s * waveAmp) / w.k;
    const cf = Math.cos(f);
    ox += w.dx * a * cf;
    oz += w.dz * a * cf;
    oy += a * Math.sin(f);
  }
  out.x = ox;
  out.y = oy;
  out.z = oz;
  return out;
}
function waterHeight(x, z) {
  let px = x,
    pz = z;
  for (let i = 0; i < 4; i++) {
    disp(px, pz, _d);
    px = x - _d.x;
    pz = z - _d.z;
  }
  disp(px, pz, _d);
  return _d.y;
}
function maxWaveHeight() {
  let h = 0;
  for (const w of WAVES) h += (w.s * waveAmp) / w.k;
  return h;
}

function taiwanHeight(x, z, sd) {
  if (sd <= 0) return Math.max(-14, sd * 0.9) - 0.6;
  let rd = Infinity,
    w = 0;
  for (let i = 0; i < TW_RIDGE.length - 1; i++) {
    const a = TW_RIDGE[i],
      b = TW_RIDGE[i + 1];
    const vx = b.x - a.x,
      vz = b.z - a.z;
    const t = clamp(((x - a.x) * vx + (z - a.z) * vz) / (vx * vx + vz * vz), 0, 1);
    const d = Math.hypot(x - (a.x + vx * t), z - (a.z + vz * t));
    if (d < rd) {
      rd = d;
      w = lerp(a.w, b.w, t);
    }
  }
  const mtn = 140 * w * Math.exp(-(rd * rd) / (170 * 170)) * smooth(2, 90, sd);
  const hill =
    (Math.sin(x * 0.023 + z * 0.007) * Math.sin(z * 0.019 - x * 0.011) +
      0.35 * Math.sin(x * 0.061 + z * 0.047) +
      0.15 * Math.sin(x * 0.13 - z * 0.11)) *
    (5 + mtn * 0.2) *
    smooth(6, 60, sd);
  return smooth(0, 9, sd) * 2.4 + mtn + Math.max(-1.5, hill);
}
// baked signed-distance grid: drives the land mesh and the ocean's shallows / surf
const TW_GRID = (() => {
  const STEP = 6;
  const nx = Math.ceil((TW_BOX.x1 - TW_BOX.x0) / STEP) + 1,
    nz = Math.ceil((TW_BOX.z1 - TW_BOX.z0) / STEP) + 1;
  const sd = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++)
    for (let i = 0; i < nx; i++) sd[j * nx + i] = landSD(TW_BOX.x0 + i * STEP, TW_BOX.z0 + j * STEP);
  const tex8 = new Uint8Array(nx * nz);
  for (let k = 0; k < sd.length; k++) tex8[k] = clamp(Math.round(((sd[k] + 64) / 128) * 255), 0, 255);
  const tex = new THREE.DataTexture(tex8, nx, nz, THREE.RedFormat, THREE.UnsignedByteType);
  tex.magFilter = tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return {
    STEP,
    nx,
    nz,
    sd,
    tex,
    box: new THREE.Vector4(TW_BOX.x0 - STEP / 2, TW_BOX.z0 - STEP / 2, nx * STEP, nz * STEP),
  };
})();

// ---------- canvas textures ----------
function softTexture(size = 64) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.4, 'rgba(255,255,255,0.55)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function puffTexture(seed) {
  const s = 128,
    c = document.createElement('canvas');
  c.width = c.height = s;
  const g = c.getContext('2d');
  const r = mulberry32(seed);
  for (let i = 0; i < 26; i++) {
    const a = r() * Math.PI * 2,
      d = r() * s * 0.25;
    const x = s / 2 + Math.cos(a) * d,
      y = s / 2 + Math.sin(a) * d,
      rad = s * (0.12 + r() * 0.16);
    const grd = g.createRadialGradient(x, y, 0, x, y, rad);
    grd.addColorStop(0, 'rgba(255,255,255,0.5)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd;
    g.beginPath();
    g.arc(x, y, rad, 0, Math.PI * 2);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const softTex = softTexture();
const foamTex = (() => {
  // white foam on transparent: alpha carries the lacy pattern
  const s = 256,
    c = document.createElement('canvas');
  c.width = c.height = s;
  const g = c.getContext('2d'),
    r = mulberry32(7);
  const base = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  base.addColorStop(0, 'rgba(255,255,255,0.45)');
  base.addColorStop(0.5, 'rgba(255,255,255,0.25)');
  base.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = base;
  g.fillRect(0, 0, s, s);
  for (let i = 0; i < 1100; i++) {
    const a = r() * Math.PI * 2,
      d = Math.sqrt(r()) * s * 0.46;
    const fall = Math.pow(1 - d / (s * 0.48), 1.4);
    const x = s / 2 + Math.cos(a) * d,
      y = s / 2 + Math.sin(a) * d,
      rad = 1.5 + r() * 6 * fall;
    const grd = g.createRadialGradient(x, y, 0, x, y, rad);
    grd.addColorStop(0, `rgba(255,255,255,${(0.35 + r() * 0.6) * fall})`);
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd;
    g.beginPath();
    g.arc(x, y, rad, 0, Math.PI * 2);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
})();
const smokeTex = puffTexture(11);

// ---------- shared GLSL ----------
const NOISE_GLSL = /* glsl */ `
float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float hash3(vec3 p){ p = fract(p*0.3183099 + 0.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }
// value noise + analytic gradient: vec3(value, d/dx, d/dy)
vec3 noised(vec2 p){ vec2 i=floor(p), f=fract(p); vec2 u=f*f*(3.0-2.0*f), du=6.0*f*(1.0-f);
  float a=hash(i), b=hash(i+vec2(1,0)), c=hash(i+vec2(0,1)), d=hash(i+vec2(1,1));
  float k=a-b-c+d;
  return vec3(a+(b-a)*u.x+(c-a)*u.y+k*u.x*u.y, du*(vec2(b-a,c-a)+k*u.yx)); }
float fbm(vec2 p){ float v=0.0, a=0.5; for(int i=0;i<5;i++){ v+=a*vnoise(p); p=p*2.03+vec2(1.7,9.2); a*=0.5; } return v; }
`;

// ---------- sky dome ----------
const skyUniforms = {
  uBanks: { value: cloudBanks(THREE) },
  uStorm: { value: 0 },
  uDusk: { value: 0 },
  uBattle: { value: 0 },
  uTop: { value: new THREE.Color() },
  uHor: { value: new THREE.Color() },
  uSunDir: { value: new THREE.Vector3(0, 1, 0) },
  uSunCol: { value: new THREE.Color() },
  uTime: { value: 0 },
  uNight: { value: 0 },
  uCloud: { value: 0.35 },
  uCloudCol: { value: new THREE.Color(1, 1, 1) },
  uFlash: { value: 0 },
};
const sky = new THREE.Mesh(
  new THREE.SphereGeometry(4000, 48, 24),
  new THREE.ShaderMaterial({
    uniforms: skyUniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main(){ vDir = position; vec4 p = projectionMatrix*modelViewMatrix*vec4(position,1.0); gl_Position = p.xyww; }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uBanks;
      uniform float uStorm, uDusk;
      uniform vec3 uTop, uHor, uSunDir, uSunCol, uCloudCol; uniform float uTime, uNight, uCloud, uFlash, uBattle;
      varying vec3 vDir;
      ${NOISE_GLSL}
      void main(){
        vec3 d = normalize(vDir); float h = d.y;
        float el = pow(smoothstep(-0.005, 0.30, h), 0.22);
        float sunset = uDusk;
        vec3 col = mix(uHor, uTop, el*(1.0-sunset*0.27));
        float sd = max(dot(d, uSunDir), 0.0);
        float above = smoothstep(-0.06, 0.035, uSunDir.y)*(1.0-uStorm*0.88);
        // The edge and aureole stay circular even when the camera pitches.
        float radius = 0.034 + 0.016*sunset;
        float angle = length(d - uSunDir);
        float flare = pow(sd, 28.0)*0.17 + pow(sd, 184.0)*0.34 + pow(sd, 575.0)*0.44;
        col += uSunCol * flare * above;
        vec3 disc = mix(vec3(3.4,3.0,2.55), vec3(4.2,1.9,0.63), sunset);
        col = mix(col, disc, (1.0-smoothstep(radius-0.0012,radius+0.0012,angle))*above);
        float md = max(dot(d, -uSunDir), 0.0);
        if (uNight > 0.01) {
          float size = 0.024 + uBattle*0.016;
          float r = length(d+uSunDir)/size;
          if (r < 1.04) {
            vec3 east = normalize(cross(uSunDir, vec3(0.001,1.0,0.0)));
            vec2 coord = vec2(dot(d,east),dot(d,cross(east,uSunDir)))/size;
            float mare = smoothstep(0.38,0.69,fbm(coord*3.35));
            vec3 moon = vec3(0.78,0.91,1.0)*(1.3 - 0.78*mare + r*r*0.48);
            col = mix(col,moon,uNight * (1.0-smoothstep(0.96,1.02,r)));
          }
          col += vec3(0.44,0.72,1.0)*(pow(md,37.)*0.09 + pow(md,424.)*0.27)*uNight;
        }
        if (h > 0.0) {
          vec3 p = d*220.0;
          float seed = hash3(floor(p));
          if (seed>0.984) {
            float sparkle = 1.0-smoothstep(0.035,0.38,length(fract(p)-0.5));
            col += vec3(sparkle)*uNight*(0.66+0.34*sin(uTime*2.1 + seed*400.))*smoothstep(0.0,0.10,h);
          }
          // Wind moves a thin high veil and the painted cumulus at different speeds.
          vec2 uv = d.xz/(h+0.12)*0.9 + vec2(uTime*0.006, 0.0);
          float c = fbm(uv*1.4);
          float cov = smoothstep(0.92-uCloud, 1.18-uCloud, c);
          vec3 bright = uCloudCol*(1.65-uStorm*0.88) + uSunCol*pow(sd,5.)*0.42*above;
          vec3 shade = mix(uTop,uCloudCol,0.22)*(0.66+0.34*c);
          vec3 cc = mix(shade, bright, smoothstep(0.41, 0.76, c));
          col = mix(col, cc, cov*smoothstep(0.0,0.13,h)*(0.37+uStorm*0.52));
          if (h < 0.4) {
            vec2 at = vec2(atan(d.z,d.x)*0.159155+0.5+0.00055*uTime,h*2.54);
            at += (c-0.5)*vec2(0.003,0.031);
            vec4 bank = texture2D(uBanks,at);
            float light = smoothstep(0.12,0.97,bank.r);
            vec3 cumulus = mix(shade, bright,light);
            float rim = smoothstep(0.63,1.0,bank.r);
            cumulus += uSunCol*above*(rim*0.37+0.25)*pow(sd,6.);
            cumulus += vec3(0.11,0.22,0.37)*pow(md,12.)*uNight*(0.1+rim);
            float opacity = bank.a*smoothstep(0.006,0.045,h)*(1.0-smoothstep(0.33,0.39,h));
            float through = 1.0 - pow(max(sd,md),128.)*0.72;
            col = mix(col,cumulus,opacity*through*(0.95-uStorm*0.26));
          }
        }
        col += vec3(uFlash);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }),
);
// Let opaque land and hulls reject ocean and sky fragments before shading.
// Transparent wakes, navigation lights and spray still draw over both.
sky.renderOrder = 2;
sky.frustumCulled = false;
scene.add(sky);

// ---------- lights ----------
const hemi = new THREE.HemisphereLight(0xbfe3ff, 0x2a4a5a, 0.9);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffffff, 2.5);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
const sc = sun.shadow.camera;
sc.left = -110;
sc.right = 110;
sc.top = 110;
sc.bottom = -110;
sc.near = 1;
sc.far = 700;
sun.shadow.bias = -0.0006;
scene.add(sun, sun.target);

// ---------- ocean ----------
const MAX_ISL = 36;
const islUniform = [],
  islParam = [];
for (let i = 0; i < MAX_ISL; i++) {
  islUniform.push(new THREE.Vector4(0, 0, 0, 0));
  islParam.push(new THREE.Vector4(0, 0, 0, 0));
}
function setShallows(world) {
  const count = Math.min(MAX_ISL, world.islands.length);
  oceanUniforms.uLandOn.value = world === taiwan ? 1 : 0;
  oceanUniforms.uIslN.value = count;
  world.islands.slice(0, count).forEach((is, i) => {
    islUniform[i].set(is.x, is.z, is.r, is.rock ? 10 : 45);
    islParam[i].set(is.s1, is.s2, is.s3, is.rock ? 0 : 1);
  });
}
const oceanUniforms = {
  uBattle: skyUniforms.uBattle,
  uFlare: { value: new THREE.Vector3() },
  uFlareColor: { value: new THREE.Color(0, 0, 0) },
  uShip: { value: new THREE.Vector4() },
  uRival: { value: new THREE.Vector4() },
  uBeamSpeed: { value: new THREE.Vector4() },
  uTime: { value: 0 },
  uAmp: { value: waveAmp },
  uWaves: { value: WAVES.map((w) => new THREE.Vector4(w.dx, w.dz, w.s, w.L)) },
  uCam: { value: new THREE.Vector3() },
  uSunDir: { value: new THREE.Vector3(0, 1, 0) },
  uSpecCol: { value: new THREE.Color() },
  uTop: skyUniforms.uTop,
  uHor: skyUniforms.uHor,
  uDeep: { value: new THREE.Color() },
  uShallow: { value: new THREE.Color() },
  uFogCol: { value: new THREE.Color() },
  uFogDen: { value: 0.0007 },
  uRippleLayers: { value: 5 },
  uIsl: { value: islUniform },
  uIslP: { value: islParam },
  uIslN: { value: Math.min(MAX_ISL, islands.length) },
  uMaxH: { value: 1 },
  uLight: { value: 1 },
  uHeadPos: { value: new THREE.Vector3() },
  uHeadDir: { value: new THREE.Vector3(0, 0, 1) },
  uHeadOn: { value: 0 },
  uLand: { value: TW_GRID.tex },
  uLandBox: { value: TW_GRID.box },
  uLandOn: { value: 1 },
};
const WAVE_GLSL = /* glsl */ `
  uniform float uTime, uAmp; uniform vec4 uWaves[8]; uniform vec3 uCam;
  float waveFade(vec4 w, float dist){ return 1.0 - smoothstep(w.w * 12.0, w.w * 32.0, dist); }
`;
const oceanMat = new THREE.ShaderMaterial({
  uniforms: oceanUniforms,
  vertexShader: /* glsl */ `
    ${WAVE_GLSL}
    varying vec3 vWorld; varying vec2 vOrig; varying float vH;
    void main(){
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vec2 p = wp.xz; float dist = length(p - uCam.xz);
      vec3 d = vec3(0.0);
      for (int i = 0; i < 8; i++) {
        vec4 w = uWaves[i]; float k = 6.2831853 / w.w; float c = sqrt(9.8 / k);
        float a = w.z * uAmp / k * waveFade(w, dist);
        float f = k * (dot(w.xy, p) - c * uTime);
        d.x += w.x * a * cos(f); d.z += w.y * a * cos(f); d.y += a * sin(f);
      }
      wp.xyz += d; vWorld = wp.xyz; vOrig = p; vH = d.y;
      gl_Position = projectionMatrix * viewMatrix * wp;
    }`,
  fragmentShader: /* glsl */ `
    ${WAVE_GLSL}
    uniform float uBattle;
    uniform int uRippleLayers;
    uniform vec4 uShip, uRival, uBeamSpeed;
    uniform vec3 uFlare, uFlareColor;
    uniform vec3 uSunDir, uSpecCol, uTop, uHor, uDeep, uShallow, uFogCol, uHeadPos, uHeadDir;
    uniform sampler2D uLand; uniform vec4 uLandBox; uniform float uLandOn;
    uniform float uFogDen, uMaxH, uLight, uHeadOn; uniform vec4 uIsl[${MAX_ISL}]; uniform vec4 uIslP[${MAX_ISL}]; uniform int uIslN;
    varying vec3 vWorld; varying vec2 vOrig; varying float vH;
    ${NOISE_GLSL}
    // Local hull coordinates keep the bow wave attached as ships turn.
    vec2 wash(vec4 hull, float beam, float sp, float noise) {
      vec2 delta = vWorld.xz - hull.xy;
      if (dot(delta,delta) > 12500.) return vec2(0.);
      float fwd = dot(delta,hull.zw);
      float athwart = abs(dot(delta,vec2(-hull.w,hull.z)));
      float side = athwart - beam * (1.0 - smoothstep(7.,32.,abs(fwd))*0.83);
      float shadow = (1.-smoothstep(0.,7.,side))*(1.-smoothstep(26.,34.,abs(fwd)));
      float motion = smoothstep(0.,10.,sp);
      float aft = 32.-fwd;
      float ridge = abs(athwart - max(aft,0.)*0.27 - 0.7*beam - (noise-0.5)*2.);
      float bow = (1.-smoothstep(0.,1.2+max(aft,0.)*0.067,ridge))*smoothstep(0.,10.,aft)*(1.-smoothstep(12.,80.,aft));
      float prop = (1.-smoothstep(1.,4.+0.052*aft,athwart))*smoothstep(53.,61.,aft)*(1.-smoothstep(61.,105.,aft));
      float rail = (1.-smoothstep(0.,1.85,side))*(1.-smoothstep(26.,30.,abs(fwd)));
      // The bow sheds a pair of curved crests followed by scalloped wavelets.
      float trail = max(0., aft);
      float curl = beam * (1.-exp(-trail*.10)) + trail*.19;
      float crest = athwart - curl + (noise-.5)*2.6;
      float run = smoothstep(-2.,5.,aft)*(1.-smoothstep(34.,76.,aft));
      float bowLip = 1.-smoothstep(.4,2.6+trail*.04,abs(crest));
      float echo = 1.-smoothstep(.15,1.8,abs(crest+3.9+trail*.055));
      float lace = smoothstep(.29,.75,noise);
      float foam = motion*((bowLip+.49*echo)*run*(.18+lace) + .22*bow*lace + .49*prop*lace)
                 + (.26+motion)*rail*lace;
      return vec2(shadow, foam);
    }
    void main(){
      float dist = length(vOrig - uCam.xz);
      vec3 T = vec3(1.0, 0.0, 0.0), B = vec3(0.0, 0.0, 1.0);
      for (int i = 0; i < 8; i++) {
        vec4 w = uWaves[i]; float k = 6.2831853 / w.w; float c = sqrt(9.8 / k);
        float st = w.z * uAmp * waveFade(w, dist);
        float f = k * (dot(w.xy, vOrig) - c * uTime); float sf = sin(f), cf = cos(f);
        T += vec3(-w.x*w.x*st*sf, w.x*st*cf, -w.x*w.y*st*sf);
        B += vec3(-w.x*w.y*st*sf, w.y*st*cf, -w.y*w.y*st*sf);
      }
      vec3 n = normalize(cross(B, T));
      float jac = T.x * B.z - T.z * B.x;
      // small-scale chop: 5 octaves of rotated value noise, each scrolling with the wind
      // and faded out before it gets smaller than a pixel (no moire / shimmering)
      vec2 g = vec2(0.0); float amp = 1.0, fr = 0.085;
      mat2 M = mat2(1.0, 0.0, 0.0, 1.0);
      const mat2 ROT = mat2(0.80, -0.60, 0.60, 0.80);
      for (int i = 0; i < 5; i++) {
        if (i >= uRippleLayers) break;
        float fi = float(i);
        vec2 drift = vec2(0.9, 0.3 - 0.25 * fi) * uTime * (0.9 + 0.35 * fi);
        vec2 qp = M * (vOrig + drift) * fr + vec2(fi * 17.3, fi * 5.1);
        vec3 nd = noised(qp);
        float lod = 1.0 - smoothstep(18.0 / fr, 60.0 / fr, dist);
        g += (nd.yz * M) * fr * amp * lod;
        amp *= 0.58; fr *= 1.93; M = ROT * M;
      }
      n.xz -= g * (0.55 + 0.35 * uAmp);
      n = normalize(n);

      vec3 v = normalize(cameraPosition - vWorld);
      float fres = 0.02 + 0.98 * pow(1.0 - max(dot(n, v), 0.0), 5.0);
      vec3 r = reflect(-v, n); r.y = abs(r.y);
      vec3 skyc = mix(uHor, uTop, pow(clamp(r.y, 0.0, 1.0), 0.27)) * 0.84;
      fres = min(fres, 0.72);

      float shallow = 0.0, coast = 100.0;
      for (int i = 0; i < ${MAX_ISL}; i++) {
        if (i >= uIslN) break;
        vec4 is = uIsl[i]; vec4 ip = uIslP[i];
        vec2 dv = vWorld.xz - is.xy;
        float l = length(dv);
        if (l > is.z * 1.3 + is.w) continue;
        float a = atan(dv.y, dv.x);
        float R = is.z * (1.0 + ip.w*(0.12*sin(3.0*a+ip.x) + 0.07*sin(5.0*a+ip.y) + 0.04*sin(9.0*a+ip.z)));
        float dd = l - R;
        shallow = max(shallow, 1.0 - smoothstep(-2.0, is.w, dd));
        coast = min(coast, dd);
      }

      if (uLandOn > 0.5) {
        vec2 luv = (vWorld.xz - uLandBox.xy) / uLandBox.zw;
        if (luv.x > 0.0 && luv.x < 1.0 && luv.y > 0.0 && luv.y < 1.0) {
          float dd = -(texture2D(uLand, luv).r * 2.0 - 1.0) * 64.0;
          shallow = max(shallow, 1.0 - smoothstep(-2.0, 55.0, dd));
          coast = min(coast, dd);
        }
      }

      float hgt = clamp(vH / max(uMaxH, 0.01) * 0.5 + 0.5, 0.0, 1.0);
      float shoal = clamp(shallow*0.93 + hgt*hgt*0.16, 0.0, 1.0);
      vec3 body = mix(uDeep, uShallow, shoal);
      body = mix(body,vec3(0.28,0.88,0.66),smoothstep(0.74,1.0,shoal)*0.65);
      body *= 0.69 + hgt*0.5;
      // light through thin wave crests, seen against the sun
      float sss = pow(max(dot(v, -vec3(uSunDir.x, 0.0, uSunDir.z)), 0.0), 4.0) * smoothstep(0.55, 1.0, hgt);
      body += uShallow * sss * 0.45;
      body *= uLight;
      vec3 col = mix(body, skyc, fres);

      vec3 hv = normalize(uSunDir + v);
      float shin = mix(720.0, 270.0, smoothstep(50.0, 700.0, dist));
      float spec = pow(max(dot(n, hv), 0.0), shin) * mix(3.6, 0.78, smoothstep(50.0, 700.0, dist)) + pow(max(dot(n, hv), 0.0), 60.0) * 0.12;
      col += uSpecCol * spec * smoothstep(-0.05, 0.05, uSunDir.y + 0.1);

      vec2 wq = vec2(dot(vOrig, vec2(0.97, 0.24)), dot(vOrig, vec2(-0.24, 0.97)));
      float fn = vnoise(wq * vec2(0.22, 0.6) + vec2(uTime * 0.25, 0.0)) * 0.6 + vnoise(wq * vec2(0.7, 1.6) - vec2(uTime * 0.4, uTime * 0.1)) * 0.4;
      float crest = (1.0 - smoothstep(0.45, 0.9, jac)) * smoothstep(0.6, 0.95, hgt);
      float foam = crest * smoothstep(0.3, 0.8, fn) * 0.9;
      vec2 churn = wash(uShip,uBeamSpeed.x,uBeamSpeed.y,fn);
      if (uBattle > 0.5) churn += wash(uRival,uBeamSpeed.z,uBeamSpeed.w,fn);
      col *= 1.0 - min(0.65, churn.x*0.57);
      foam += churn.y;
      col += vec3(.035,.39,.43) * churn.y * uLight;
      foam += smoothstep(0.68,0.87,fn)*smoothstep(0.57,0.85,hgt)*0.46;
      // Rosy ripples along the solar arc and glints on the nearest crests.
      float streak = pow(max(dot(r,uSunDir),0.0), 44.0);
      col += uSpecCol * streak * (0.072 + 0.41*smoothstep(0.5,0.73,fn)) * (1.0-fres*0.62);
      col += uShallow * smoothstep(0.51,0.88,hgt) * (0.04 + fn * 0.18) * uLight;
      if (coast < 23.0) {
        // Successive shore breaks are offset by the shoal noise, then dissolve into lace.
        float ripple = coast + fn * 4.0 + 1.25 * sin(uTime*1.7 + coast*0.32);
        float swash = 1.0 - smoothstep(1.0, 8.0, ripple);
        float comb = smoothstep(0.58,1.0,cos(ripple*0.76 + uTime*1.74));
        float edge = 1.0 - smoothstep(2.0,20.0,coast);
        foam += (swash + comb*edge*0.72) * smoothstep(0.14,0.56,fn);
        col += uShallow*edge*0.19*uLight;
      }
      foam = clamp(foam, 0.0, 1.0) * (1.0 - smoothstep(400.0, 1100.0, dist));
      col = mix(col, vec3(0.92, 0.96, 1.0) * (uLight*0.9 + 0.1), foam * 0.85);

      // Break the strongest flash over the actual moving wave normals.
      if (dot(uFlareColor,uFlareColor) > .0001) {
        vec3 delta = uFlare-vWorld;
        float attenuation = 1./(1.+dot(delta,delta)*.00087);
        vec3 lightRay = normalize(delta);
        float path = max(dot(lightRay,r),0.);
        float glitter = pow(path,48.)+pow(path,8.)*.42;
        float pool = .069*max(dot(n,lightRay),0.);
        col += uFlareColor*attenuation*(pool+glitter*(.16+1.17*fn));
      }
      if (uHeadOn > 0.001) {
        vec3 L = uHeadPos - vWorld; float ld = length(L); vec3 Ln = L / ld;
        float cone = smoothstep(0.965, 0.99, dot(-Ln, uHeadDir));
        col += vec3(1.0, 0.94, 0.8) * cone * (0.25 + max(dot(n, Ln), 0.0)) * 6.0 / (1.0 + ld*ld*0.0012) * uHeadOn;
      }

      float fd = length(cameraPosition - vWorld);
      col = mix(col, uFogCol, 1.0 - exp(-fd*fd*uFogDen*uFogDen));
      gl_FragColor = vec4(col, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});
function oceanGrid(divisions) {
  // Keep the same vertex spacing by the hull. Economy mode spends fewer
  // vertices in the distance, where waveFade already suppresses short waves.
  const R = 3200;
  const near = 0.1 * (divisions / 310);
  const g = new THREE.PlaneGeometry(2, 2, divisions, divisions);
  g.rotateX(-Math.PI / 2);
  const p = g.attributes.position;
  const f = (u) => (near * u + (1 - near) * u ** 3) * R;
  for (let i = 0; i < p.count; i++) p.setXYZ(i, f(p.getX(i)), 0, f(p.getZ(i)));
  g.computeBoundingSphere();
  return g;
}
const ocean = new THREE.Mesh(undefined, oceanMat);
ocean.renderOrder = 1;
ocean.frustumCulled = false;
scene.add(ocean);
const sternWash = createSternWash(THREE, scene, oceanUniforms, WAVE_GLSL, NOISE_GLSL);

const VX = {
  cyl: (...args) => new THREE.CylinderGeometry(...args),
  cone: (...args) => new THREE.ConeGeometry(...args),
  sphere: (...args) => new THREE.SphereGeometry(...args),
  blob: (...args) => new THREE.DodecahedronGeometry(...args),
  capsule: (...args) => new THREE.CapsuleGeometry(...args),
  arch: (...args) => new THREE.TorusGeometry(...args),
  lathe: (...args) => new THREE.LatheGeometry(...args),
};

function islandSurface(is, f, a) {
  const h = is.h,
    prof = [
      [1.0, 0],
      [0.9, 1.0],
      [0.77, 1.8],
      [0.58, h * 0.42],
      [0.35, h * 0.82],
      [0.13, h],
      [0, h * 1.02],
    ];
  let y = 0;
  for (let i = 0; i < prof.length - 1; i++) {
    const [f0, y0] = prof[i],
      [f1, y1] = prof[i + 1];
    if (f <= f0 && f >= f1) {
      y = lerp(y0, y1, (f0 - f) / (f0 - f1));
      break;
    }
  }
  return y + (y > 2.2 ? Math.sin(a * 7 + is.s1) * Math.sin(f * 11 + is.s2) * h * 0.07 : 0);
}
function contHeight(x, z) {
  let best = null;
  const sd = landSD(x, z);
  if (sd > 0) best = taiwanHeight(x, z, sd);
  for (const is of islands) {
    const dx = x - is.x,
      dz = z - is.z;
    if (Math.abs(dx) > is.r * 1.3 || Math.abs(dz) > is.r * 1.3) continue;
    const a = Math.atan2(dz, dx),
      f = Math.hypot(dx, dz) / islandR(is, a);
    if (f < 1) best = Math.max(best ?? -1e9, islandSurface(is, f, a));
  }
  return best;
}
const towns = [],
  animated = [],
  beacons = [];
const taiwan = { group: new THREE.Group(), islands, landSD, coastSD, stops: TOUR_SPOTS };
const storyWorld = { group: new THREE.Group(), islands: islets, landSD: () => -500, coastSD: isletSD };
let world;
scene.add(taiwan.group, storyWorld.group);
const mesh = (g, mat, parent, x = 0, y = 0, z = 0) => {
  const m = new THREE.Mesh(g, mat);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
};
function loadTaiwan() {
  const terrainHeight = buildLandscape({
    scene: taiwan.group,
    THREE,
    contHeight,
    islands,
    TW_BOX,
    landSD,
    coastSD,
    rand,
    towns,
  });

  function coastGrad(x, z) {
    const e = 3,
      gx = coastSD(x + e, z) - coastSD(x - e, z),
      gz = coastSD(x, z + e) - coastSD(x, z - e),
      l = Math.hypot(gx, gz) || 1;
    return { x: gx / l, z: gz / l }; // points inland
  }
  // slide a point along the coast normal until it sits `d` units inland (negative = offshore)
  function shore(p, d = 6) {
    let x = p.x,
      z = p.z;
    for (let k = 0; k < 80; k++) {
      const sd = coastSD(x, z),
        err = d - sd;
      if (Math.abs(err) < 0.5) break;
      const g = coastGrad(x, z),
        s = clamp(err * 0.7, -8, 8);
      x += g.x * s;
      z += g.z * s;
    }
    const g = coastGrad(x, z);
    return { x, z, nx: -g.x, nz: -g.z }; // n = toward the sea
  }
  const spotGeo = (id) => {
    const d = TOUR_DATA.find((t) => t[0] === id);
    return geo(d[3], d[4]);
  };
  const groundY = (x, z) => Math.max(terrainHeight(x, z), 0.3);
  const LMM = (color, extra = {}) => new ToonMat({ color, roughness: 0.75, ...extra });
  const MAT = {
    white: LMM('#f4f1ea', { roughness: 0.55 }),
    red: LMM('#c8412f', { roughness: 0.6 }),
    black: LMM('#2b2d31'),
    rock: LMM('#8f897c', { flatShading: true, roughness: 1 }),
    rockD: LMM('#6f6a60', { flatShading: true, roughness: 1 }),
    sandstone: LMM('#c9a46a', { flatShading: true, roughness: 1 }),
    grass: LMM('#5f9b45', { flatShading: true }),
    brick: LMM('#a5502f', { roughness: 0.9 }),
    concrete: LMM('#d8d4ca'),
    salt: LMM('#fbfaf6', { roughness: 0.9 }),
    steel: LMM('#eef1f3', { roughness: 0.35 }),
    coral: LMM('#e76f51'),
    ink: LMM('#1f2a37'),
  };

  function placeGroup(g, x, z, yaw = 0, y = groundY(x, z)) {
    g.position.set(x, y, z);
    g.rotation.y = yaw;
    taiwan.group.add(g);
    return g;
  }
  // local +X → world direction (nx, nz)
  const yawTo = (nx, nz) => Math.atan2(-nz, nx);
  // rocky plinth so a landmark never floats where the coarse coastline puts it offshore
  const plinth = (g, r, depth = 16) =>
    mesh(VX.cyl(r, r * 1.35, depth, 9), MAT.rock, g, 0, -depth / 2 + 0.3, 0);

  function lighthouse(
    p,
    { h = 22, r = 2.6, body = MAT.white, band = MAT.red, bands = 0, seg = 16, cap = MAT.red } = {},
  ) {
    const g = new THREE.Group();
    plinth(g, r * 2.4);
    mesh(VX.cyl(r * 2, r * 2.2, 1.2, seg), MAT.concrete, g, 0, 0.6, 0);
    mesh(new THREE.BoxGeometry(r * 2.4, 3, r * 2.4), MAT.white, g, r * 2.2, 1.5, 0); // keeper's house
    mesh(new THREE.BoxGeometry(r * 2.6, 0.4, r * 2.6), cap, g, r * 2.2, 3.2, 0);
    const R = (y) => lerp(r, r * 0.72, y / h);
    mesh(VX.cyl(R(h), R(0), h, seg), body, g, 0, 1.2 + h / 2, 0);
    for (let i = 0; i < bands; i++) {
      const y0 = (h / bands) * i + h / bands / 2,
        bh = h / bands / 2;
      mesh(VX.cyl(R(y0 + bh) + 0.06, R(y0) + 0.06, bh, seg), band, g, 0, 1.2 + y0 + bh / 2, 0);
    }
    const top = 1.2 + h;
    mesh(VX.cyl(r * 1.05, r * 1.05, 0.5, seg), cap, g, 0, top + 0.25, 0);
    const lampMat = new ToonMat({ color: '#fff7d0', emissive: '#ffe9a0', emissiveIntensity: 1 });
    mesh(VX.cyl(r * 0.6, r * 0.6, 2.6, 12), lampMat, g, 0, top + 1.8, 0);
    mesh(VX.cone(r * 0.85, 2, seg), cap, g, 0, top + 4.1, 0);
    const beamGeo = new THREE.ConeGeometry(12, 180, 4, 1, true);
    beamGeo.translate(0, -90, 0);
    beamGeo.rotateZ(Math.PI / 2);
    const beamMat = new THREE.MeshBasicMaterial({
      color: '#fff1b8',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
    });
    const beam = new THREE.Group();
    beam.position.y = top + 1.8;
    const b2 = new THREE.Mesh(beamGeo, beamMat);
    b2.rotation.y = Math.PI;
    beam.add(new THREE.Mesh(beamGeo, beamMat), b2);
    g.add(beam);
    beacons.push({ beam, beamMat, lampMat, ph: rand(0, 6) });
    return placeGroup(g, p.x, p.z, rand(0, 6));
  }

  {
    // lighthouses
    lighthouse(shore(spotGeo('fugui'), 4), {
      h: 16,
      seg: 8,
      body: MAT.white,
      band: MAT.black,
      bands: 4,
      cap: MAT.black,
    });
    lighthouse(shore(spotGeo('sandiao'), 6), { h: 18 });
    lighthouse(shore(spotGeo('bitou'), 5), { h: 12, r: 2.2 });
    lighthouse(shore(spotGeo('eluanbi'), 6), { h: 24, r: 3.2 });
    lighthouse(shore(spotGeo('cijin'), 4), { h: 12, seg: 6, r: 2.2 });
    {
      const is = islandByName('綠島');
      lighthouse({ x: is.x - is.r * 0.15, z: is.z - is.r * 0.72 }, { h: 15, r: 2.2 });
    }

    // 三仙台: eight-arch footbridge out to the islet
    {
      const p = shore(spotGeo('sanxiantai'), 2),
        g = new THREE.Group();
      const archGeo = VX.arch(4.2, 0.55, 6, 18, Math.PI);
      for (let i = 0; i < 8; i++) {
        mesh(archGeo, MAT.concrete, g, 4.2 + i * 8.4, 0, 0);
        mesh(VX.cyl(0.9, 1.2, 4, 8), MAT.rockD, g, i * 8.4, -1.6, 0);
      }
      const islet = mesh(VX.blob(13, 1), MAT.rock, g, 8 * 8.4 + 11, -2, 0);
      islet.scale.set(1, 0.6, 0.8);
      mesh(
        VX.sphere(10, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2),
        MAT.grass,
        g,
        8 * 8.4 + 11,
        3.4,
        0,
      ).scale.set(1, 0.45, 0.75);
      [
        [-3, 0],
        [3, 3],
        [6, -3],
      ].forEach(([dx, dz], k) => {
        const s = mesh(VX.blob(2.6 + k * 0.4, 0), MAT.rockD, g, 8 * 8.4 + 14 + dx, 7 + k, dz);
        s.scale.y = 1.8;
      });
      placeGroup(g, p.x, p.z, yawTo(p.nx, p.nz), 0.4);
    }

    // 高美濕地: a row of wind turbines along the tidal flats
    {
      const p = shore(spotGeo('gaomei'), 0),
        tx = -p.nz,
        tz = p.nx;
      const bladeGeo = new THREE.BoxGeometry(0.9, 14, 0.25);
      bladeGeo.translate(0, 7.4, 0);
      for (let i = 0; i < 7; i++) {
        const x = p.x + tx * (i - 3) * 24 - p.nx * 2,
          z = p.z + tz * (i - 3) * 24 - p.nz * 2;
        const g = new THREE.Group();
        mesh(VX.cyl(0.45, 0.85, 30, 10), MAT.steel, g, 0, 15, 0);
        mesh(new THREE.BoxGeometry(1.4, 1.4, 3.2), MAT.steel, g, 0, 30.4, 0);
        const rotor = new THREE.Group();
        rotor.position.set(0, 30.4, 1.8);
        g.add(rotor);
        mesh(VX.sphere(0.8, 10, 8), MAT.steel, rotor);
        for (let k = 0; k < 3; k++) mesh(bladeGeo, MAT.steel, rotor).rotation.z = (k / 3) * Math.PI * 2;
        const sp = rand(0.9, 1.3),
          ph = rand(0, 6);
        animated.push(() => {
          rotor.rotation.z = -time * sp + ph;
        });
        placeGroup(g, x, z, Math.atan2(p.nx, p.nz), Math.max(groundY(x, z), 0) - 0.5);
      }
    }

    // 安平古堡: brick bastion with the white lookout tower
    {
      const p = shore(spotGeo('anping'), 16),
        g = new THREE.Group();
      plinth(g, 15, 6);
      mesh(new THREE.BoxGeometry(24, 5, 24), MAT.brick, g, 0, 2.5, 0);
      for (let i = -5; i <= 5; i++)
        for (const s of [-1, 1]) {
          mesh(new THREE.BoxGeometry(1.2, 1, 1.2), MAT.brick, g, i * 2.2, 5.5, s * 11.4);
          mesh(new THREE.BoxGeometry(1.2, 1, 1.2), MAT.brick, g, s * 11.4, 5.5, i * 2.2);
        }
      mesh(new THREE.BoxGeometry(14, 3, 14), MAT.brick, g, 0, 6.5, 0);
      mesh(new THREE.BoxGeometry(6, 8, 6), MAT.white, g, 0, 12, 0);
      mesh(VX.cyl(2.4, 2.4, 3, 12), MAT.white, g, 0, 17.5, 0);
      mesh(VX.cone(3.4, 3.2, 12), MAT.red, g, 0, 20.6, 0);
      mesh(VX.cone(5.4, 2.2, 4), MAT.red, g, 0, 17.1, 0).rotation.y = Math.PI / 4;
      placeGroup(g, p.x, p.z, yawTo(p.nx, p.nz));
    }

    // 七股鹽山: salt mountains and salt pans
    {
      const p = shore(spotGeo('qigu'), 12),
        g = new THREE.Group();
      const cone = (r, h, x, z) => {
        const c = VX.cone(r, h, 14, 3);
        const a = c.attributes.position;
        for (let i = 0; i < a.count; i++)
          if (a.getY(i) < h / 2 - 0.1) {
            a.setX(i, a.getX(i) * (1 + Math.sin(i * 1.7) * 0.06));
            a.setZ(i, a.getZ(i) * (1 + Math.cos(i * 2.3) * 0.06));
          }
        c.computeVertexNormals();
        mesh(c, MAT.salt, g, x, h / 2, z);
      };
      cone(17, 15, 0, 0);
      cone(9, 7, -20, 8);
      cone(7, 5, 14, -14);
      const pan = new ToonMat({ color: '#cfe8ef', roughness: 0.15, metalness: 0.1 });
      for (let i = 0; i < 4; i++)
        for (let j = 0; j < 3; j++)
          mesh(new THREE.BoxGeometry(9, 0.3, 7), pan, g, -30 + i * 10.5, 0.2, 18 + j * 8.5);
      placeGroup(g, p.x, p.z, yawTo(p.nx, p.nz));
    }

    // 淡水: white cable-stayed footbridge over the river mouth
    {
      const p = shore(spotGeo('tamsui'), -4),
        g = new THREE.Group();
      mesh(new THREE.BoxGeometry(0.8, 1.2, 50), MAT.steel, g, 0, 5, 0);
      mesh(new THREE.BoxGeometry(4, 0.5, 50), MAT.white, g, 0, 4.6, 0);
      for (const z of [-24, 24]) mesh(VX.cyl(1, 1.3, 7, 8), MAT.concrete, g, 0, 1, z);
      const mast = mesh(VX.cyl(0.5, 0.9, 30, 10), MAT.white, g, 0, 17, -14);
      mast.rotation.x = -0.32;
      const topP = new THREE.Vector3(0, 31, -9.3);
      for (const z of [-22, -16, -4, 4, 12, 20]) {
        const a = new THREE.Vector3(0, 5.2, z),
          d = topP.clone().sub(a),
          L = d.length();
        const c = mesh(VX.cyl(0.08, 0.08, L, 4), MAT.steel, g, 0, 0, 0);
        c.position.copy(a).addScaledVector(d, 0.5);
        c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
      }
      placeGroup(g, p.x, p.z, Math.atan2(-p.nz, p.nx) + Math.PI / 2, 0);
    }

    // 澎湖跨海大橋: 白沙 ↔ 西嶼, with a raised navigation span in the middle
    {
      const A = islandByName('白沙'),
        Bi = islandByName('西嶼');
      let dx = Bi.x - A.x,
        dz = Bi.z - A.z;
      const D = Math.hypot(dx, dz);
      dx /= D;
      dz /= D;
      const a = { x: A.x + dx * A.r * 0.8, z: A.z + dz * A.r * 0.8 },
        b = { x: Bi.x - dx * Bi.r * 0.8, z: Bi.z - dz * Bi.r * 0.8 };
      const L = Math.hypot(b.x - a.x, b.z - a.z),
        g = new THREE.Group();
      const N = 28,
        Y = (t) => 5 + 22 * Math.pow(Math.sin(Math.PI * t), 4);
      for (let i = 0; i < N; i++) {
        const t0 = i / N,
          t1 = (i + 1) / N,
          y0 = Y(t0),
          y1 = Y(t1),
          seg = Math.hypot(L / N, y1 - y0);
        const d = mesh(
          new THREE.BoxGeometry(seg + 0.3, 0.8, 4.2),
          MAT.concrete,
          g,
          ((t0 + t1) / 2) * L,
          (y0 + y1) / 2,
          0,
        );
        d.rotation.z = Math.atan2(y1 - y0, L / N);
        for (const s of [-1, 1])
          mesh(
            new THREE.BoxGeometry(seg + 0.3, 0.7, 0.2),
            MAT.coral,
            g,
            ((t0 + t1) / 2) * L,
            (y0 + y1) / 2 + 0.7,
            s * 2,
          ).rotation.z = d.rotation.z;
        if (y0 < 9) mesh(VX.cyl(0.7, 0.9, y0 + 4, 8), MAT.concrete, g, t0 * L, (y0 - 4) / 2, 0);
      }
      placeGroup(g, a.x, a.z, yawTo(dx, dz), 0);
    }

    // 小琉球: 花瓶岩 (vase rock) just offshore
    {
      const is = islandByName('小琉球'),
        g = new THREE.Group();
      const prof = [
        [0, -6],
        [3.2, -6],
        [2.2, 0],
        [1.5, 3],
        [2.4, 6],
        [4.4, 9],
        [4.8, 10.5],
        [3.6, 11.6],
        [0, 12],
      ].map(([r, y]) => new THREE.Vector2(r, y));
      mesh(VX.lathe(prof, 9), MAT.rock, g);
      mesh(VX.sphere(4, 9, 6, 0, Math.PI * 2, 0, Math.PI / 2), MAT.grass, g, 0, 11.2, 0).scale.y = 0.5;
      placeGroup(g, is.x + is.r * 0.95, is.z - is.r * 0.75, 0, 0);
    }

    // 野柳: mushroom (hoodoo) rocks and the Queen's Head
    {
      const p = shore(spotGeo('yehliu'), -3),
        g = new THREE.Group();
      mesh(VX.cyl(16, 19, 3, 10), MAT.sandstone, g, 0, 0, 0);
      [
        [-8, -6, 4.5],
        [-2, 5, 5.5],
        [6, -4, 4],
        [9, 7, 3.5],
        [-10, 6, 3],
      ].forEach(([x, z, h]) => {
        mesh(VX.cyl(0.9, 1.4, h, 7), MAT.sandstone, g, x, 1.5 + h / 2, z);
        mesh(VX.sphere(2.4, 8, 6), MAT.sandstone, g, x, 1.5 + h + 0.8, z).scale.set(1, 0.65, 1);
      });
      const neck = mesh(VX.cyl(0.7, 1.6, 7, 7), MAT.sandstone, g, 2, 5, -10);
      neck.rotation.z = 0.15;
      const head = mesh(VX.sphere(2, 8, 6), MAT.sandstone, g, 2.8, 9.4, -10);
      head.scale.set(1.5, 1.1, 1);
      placeGroup(g, p.x, p.z, rand(0, 6), 0.3);
    }

    // 蘭嶼: Tao plank boats pulled up on the beach
    {
      const is = islandByName('蘭嶼');
      const hull = VX.sphere(1, 12, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
      hull.scale(1.3, 1.1, 5);
      const redM = LMM('#b3261e'),
        blackM = LMM('#1b1b1b');
      for (let k = 0; k < 3; k++) {
        const a = Math.PI * 0.9 + k * 0.16,
          R = islandR(is, a) * 0.98;
        const x = is.x + Math.cos(a) * R,
          z = is.z + Math.sin(a) * R,
          g = new THREE.Group();
        mesh(hull, MAT.white, g, 0, 1.1, 0);
        for (const s of [-1, 1]) {
          mesh(new THREE.BoxGeometry(0.12, 0.35, 8), redM, g, s * 1.3, 0.75, 0);
          mesh(new THREE.BoxGeometry(0.12, 0.2, 8), blackM, g, s * 1.32, 0.45, 0);
          const prow = mesh(new THREE.BoxGeometry(0.3, 3.2, 0.8), MAT.white, g, 0, 2, s * 4.8);
          prow.rotation.x = s * 0.35;
        }
        g.scale.setScalar(1.8);
        placeGroup(g, x, z, a, groundY(x, z) + 0.2);
      }
    }

    // 和平島: tofu-block rock platform; 石梯坪: wave-cut terraces; 貓鼻頭: the crouching-cat rock
    {
      const p = shore(spotGeo('heping'), -3),
        g = new THREE.Group();
      for (let i = 0; i < 6; i++)
        for (let j = 0; j < 4; j++)
          mesh(
            new THREE.BoxGeometry(3.6, 1.2 + rng() * 0.6, 3.6),
            MAT.rock,
            g,
            (i - 2.5) * 4.2,
            0.3,
            (j - 1.5) * 4.2,
          );
      placeGroup(g, p.x, p.z, rand(0, 6), 0.2);
    }
    {
      const p = shore(spotGeo('shitiping'), -2),
        g = new THREE.Group();
      [
        [16, 1.6, 0],
        [11, 3, 3],
        [6, 4.4, 5],
      ].forEach(([r, y, o]) => mesh(VX.cyl(r, r + 1, 1.6, 7), MAT.rock, g, o, y - 0.6, -o));
      placeGroup(g, p.x, p.z, rand(0, 6), 0);
    }
    {
      const p = shore(spotGeo('maobitou'), -6),
        g = new THREE.Group();
      const body = mesh(VX.blob(7, 1), MAT.rockD, g, 0, 2, 0);
      body.scale.set(1.3, 0.8, 1);
      mesh(VX.blob(3.6, 0), MAT.rockD, g, 7, 6.5, 0);
      for (const s of [-1, 1]) mesh(VX.cone(1.1, 2.6, 4), MAT.rockD, g, 7.6, 10, s * 1.6);
      placeGroup(g, p.x, p.z, yawTo(-p.nz, p.nx), 0);
    }
  }

  return terrainHeight;
}

const ship = new THREE.Group();
ship.rotation.order = 'YXZ';
scene.add(ship);
const light = new THREE.SpotLight(0xffe1a3, 0, 240, 0.3, 0.4, 1.5);
light.target.position.set(0, 0, 120);
ship.add(light, light.target);
let model, rivalModel, match, escortView;
function disposeVessel(group) {
  if (!group) return;
  group.removeFromParent();
  group.traverse((m) => {
    m.geometry?.dispose();
    m.material?.dispose();
  });
}
function selectShip(spec) {
  disposeVessel(model);
  model = buildVessel(
    spec.id,
    spec.type,
    spec.index,
    !!session.voyage.flight || !!session.voyage.battle,
    session.livery,
  );
  ship.add(model);
  light.position.copy(model.userData.bridgeCam);
}

// ---------- particles: wake (instanced foam decals) ----------
const WAKE_N = 1100;
const wakeMesh = new THREE.InstancedMesh(
  (() => {
    const g = new THREE.PlaneGeometry(1, 1);
    g.rotateX(-Math.PI / 2);
    return g;
  })(),
  (() => {
    // instance colour r = opacity, g = brightness (so overlapping decals settle at white, never blow out)
    const m = new THREE.MeshBasicMaterial({
      map: foamTex,
      transparent: true,
      depthWrite: false,
      fog: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    m.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace(
        '#include <color_fragment>',
        `
        #include <color_fragment>
        #if defined( USE_INSTANCING_COLOR ) || defined( USE_COLOR )
          diffuseColor = vec4(vec3(0.93, 0.96, 1.0) * vColor.g, sampledDiffuseColor.a * vColor.r);
        #endif`,
      );
    };
    return m;
  })(),
  WAKE_N,
);
wakeMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
wakeMesh.frustumCulled = false;
const wake = [];
const _m = new THREE.Matrix4(),
  _q = new THREE.Quaternion(),
  _s = new THREE.Vector3(),
  _p = new THREE.Vector3(),
  _c = new THREE.Color(),
  _up = new THREE.Vector3(0, 1, 0);
for (let i = 0; i < WAKE_N; i++) {
  wake.push({ x: 0, z: 0, vx: 0, vz: 0, age: 1e10, life: 1, s0: 1, grow: 1, a: 0, rot: 0 });
  wakeMesh.setMatrixAt(i, _m.makeScale(0, 0, 0));
  wakeMesh.setColorAt(i, _c.setRGB(0, 0, 0));
}
scene.add(wakeMesh);
let wakeIdx = 0;
function spawnWake(x, z, vx, vz, s0, grow, life, a) {
  const w = wake[wakeIdx];
  wakeIdx = (wakeIdx + 1) % WAKE_N;
  w.x = x;
  w.z = z;
  w.vx = vx;
  w.vz = vz;
  w.age = 0;
  w.life = life;
  w.s0 = s0;
  w.grow = grow;
  w.a = a;
  w.rot = rng() * 6.28;
}

// ---------- particles: spray (points) ----------
const SPRAY_N = 3200;
const sprayPos = new Float32Array(SPRAY_N * 3),
  sprayCol = new Float32Array(SPRAY_N * 3);
const sprayGeo = new THREE.BufferGeometry();
sprayGeo.setAttribute('position', new THREE.BufferAttribute(sprayPos, 3).setUsage(THREE.DynamicDrawUsage));
sprayGeo.setAttribute('color', new THREE.BufferAttribute(sprayCol, 3).setUsage(THREE.DynamicDrawUsage));
const spray = new THREE.Points(
  sprayGeo,
  new THREE.PointsMaterial({
    size: 0.94,
    map: softTex,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
  }),
);
spray.frustumCulled = false;
scene.add(spray);
const sprayP = [];
for (let i = 0; i < SPRAY_N; i++)
  sprayP.push({ x: 0, y: -999, z: 0, vx: 0, vy: 0, vz: 0, age: 1, life: 1, r: 1, g: 1, b: 1, drag: 0 });
let sprayIdx = 0;
function spawnSpray(x, y, z, vx, vy, vz, life = 1, r = 0.9, g = 0.95, b = 1, drag = 0) {
  const p = sprayP[sprayIdx];
  sprayIdx = (sprayIdx + 1) % SPRAY_N;
  p.x = x;
  p.y = y;
  p.z = z;
  p.vx = vx;
  p.vy = vy;
  p.vz = vz;
  p.age = 0;
  p.life = life;
  p.r = r;
  p.g = g;
  p.b = b;
  p.drag = drag;
}
function splashBurst(x, z, n, power, ring = 5) {
  const y = waterHeight(x, z);
  for (let i = 0; i < n; i++) {
    const a = rand(0, Math.PI * 2),
      s = rand(0.3, 1) * power;
    spawnSpray(
      x + rand(-1.5, 1.5),
      y + 0.3,
      z + rand(-1.5, 1.5),
      Math.cos(a) * s * 0.5,
      rand(0.6, 1.2) * power,
      Math.sin(a) * s * 0.5,
      rand(0.8, 1.6),
    );
  }
  for (let i = 0; i < ring; i++)
    spawnWake(x + rand(-3, 3), z + rand(-3, 3), rand(-2, 2), rand(-2, 2), 6, 6, 4, 0.7);
}

// ---------- smoke / fire sprites ----------
const SMOKE_N = 260;
const smoke = [];
for (let i = 0; i < SMOKE_N; i++) {
  const mat = new THREE.SpriteMaterial({
    map: smokeTex,
    color: '#555',
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const s = new THREE.Sprite(mat);
  s.visible = false;
  scene.add(s);
  smoke.push({ s, mat, age: 1, life: 1, vx: 0, vy: 0, vz: 0, s0: 1, grow: 1, op: 0.5, add: false });
}
let smokeIdx = 0;
function spawnSmoke(x, y, z, vx, vy, vz, s0, grow, life, op, color = '#555', additive = false) {
  const p = smoke[smokeIdx];
  smokeIdx = (smokeIdx + 1) % SMOKE_N;
  p.s.position.set(x, y, z);
  p.vx = vx;
  p.vy = vy;
  p.vz = vz;
  p.s0 = s0;
  p.grow = grow;
  p.life = life;
  p.age = 0;
  p.op = op;
  p.mat.color.set(color);
  p.mat.blending = additive ? THREE.AdditiveBlending : THREE.NormalBlending;
  p.mat.rotation = rng() * 6.28;
  p.s.visible = true;
}

// ---------- rain ----------
const RAIN_N = 2200;
const rainPos = new Float32Array(RAIN_N * 6);
const rainGeo = new THREE.BufferGeometry();
rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3).setUsage(THREE.DynamicDrawUsage));
const rainMat = new THREE.LineBasicMaterial({ color: '#b8c8d8', transparent: true, opacity: 0, fog: false });
const rain = new THREE.LineSegments(rainGeo, rainMat);
rain.frustumCulled = false;
scene.add(rain);
const rainDrops = [];
for (let i = 0; i < RAIN_N; i++)
  rainDrops.push({ x: rand(-80, 80), y: rand(-20, 50), z: rand(-80, 80), v: rand(30, 42) });

// ---------- dolphins ----------
function makeDolphin() {
  const g = new THREE.Group();
  const mat = new ToonMat({ color: '#5f7c96', roughness: 0.35 });
  const belly = new ToonMat({ color: '#c9d6df', roughness: 0.5 });
  const body = new THREE.Mesh(VX.sphere(1, 14, 10), mat);
  body.scale.set(0.42, 0.42, 1.55);
  g.add(body);
  const bel = new THREE.Mesh(VX.sphere(1, 12, 8), belly);
  bel.scale.set(0.36, 0.3, 1.3);
  bel.position.y = -0.14;
  g.add(bel);
  const fin = new THREE.Mesh(VX.cone(0.22, 0.7, 4), mat);
  fin.position.set(0, 0.5, -0.1);
  fin.rotation.x = -0.5;
  g.add(fin);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.06, 0.35), mat);
  tail.position.set(0, 0, -1.6);
  g.add(tail);
  const snout = new THREE.Mesh(VX.cone(0.13, 0.5, 6), mat);
  snout.rotation.x = Math.PI / 2;
  snout.position.set(0, -0.08, 1.7);
  g.add(snout);
  g.rotation.order = 'YXZ';
  g.visible = false;
  g.scale.setScalar(1.3);
  scene.add(g);
  return g;
}
const pod = { active: false, t: 0, x: 0, z: 0, dx: 0, dz: 1, speed: 12, members: [] };
for (let i = 0; i < 5; i++)
  pod.members.push({
    mesh: makeDolphin(),
    lat: (i - 2) * 3.5,
    fwd: rand(-5, 5),
    phase: rand(0, 6),
    prevUp: false,
  });
let podTimer = 8;

// ---------- gulls ----------
const gulls = Array.from({ length: 16 }, () => ({
  reach: rand(17, 42),
  rise: rand(7, 18),
  speed: rand(7.8, 12.5) * (rng() < 0.5 ? -1 : 1),
  a: rand(0, 6.28),
  ph: rand(0, 6),
}));
const poseGull = coastalGulls(THREE, scene, gulls.length);

// ---------- audio ----------
const sfx = {
  ctx: null,
  muted: false,
  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return;
    const c = (this.ctx = new C());
    this.master = c.createGain();
    this.master.gain.value = this.muted ? 0 : 0.6;
    this.master.connect(c.destination);
    const comp = c.createDynamicsCompressor();
    comp.connect(this.master);
    this.out = comp;
    // engine: low diesel rumble
    this.elp = c.createBiquadFilter();
    this.elp.type = 'lowpass';
    this.elp.frequency.value = 200;
    this.elp.Q.value = 1.5;
    this.eg = c.createGain();
    this.eg.gain.value = 0;
    this.o1 = c.createOscillator();
    this.o1.type = 'sawtooth';
    this.o2 = c.createOscillator();
    this.o2.type = 'triangle';
    const g2 = c.createGain();
    g2.gain.value = 0.6;
    this.o1.connect(this.elp);
    this.o2.connect(g2).connect(this.elp);
    this.elp.connect(this.eg).connect(this.out);
    this.o1.start();
    this.o2.start();
    const len = c.sampleRate * 2,
      buf = c.createBuffer(1, len, c.sampleRate),
      d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noise = buf;
    const mkLoop = (type, f, gain) => {
      const s = c.createBufferSource();
      s.buffer = buf;
      s.loop = true;
      const fl = c.createBiquadFilter();
      fl.type = type;
      fl.frequency.value = f;
      const g = c.createGain();
      g.gain.value = gain;
      s.connect(fl).connect(g).connect(this.out);
      s.start();
      return { fl, g };
    };
    this.sea = mkLoop('lowpass', 420, 0.08);
    this.rain = mkLoop('highpass', 2500, 0);
    this.hiss = mkLoop('bandpass', 900, 0);
  },
  update(speed, throttle, boost, storm) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const f = 26 + speed * 1.4 + Math.abs(throttle) * 10 + boost * 10;
    this.o1.frequency.setTargetAtTime(f, t, 0.3);
    this.o2.frequency.setTargetAtTime(f * 0.5, t, 0.3);
    this.eg.gain.setTargetAtTime(0.08 + Math.abs(throttle) * 0.1 + boost * 0.06, t, 0.3);
    this.elp.frequency.setTargetAtTime(140 + speed * 12 + boost * 300 + Math.abs(throttle) * 80, t, 0.3);
    this.sea.g.gain.setTargetAtTime(0.07 + storm * 0.22, t, 0.5);
    this.sea.fl.frequency.setTargetAtTime(380 + storm * 600, t, 0.5);
    this.hiss.g.gain.setTargetAtTime(Math.min(speed / 22, 1) * 0.1, t, 0.3);
    this.rain.g.gain.setTargetAtTime(storm > 0.5 ? (storm - 0.5) * 0.25 : 0, t, 0.6);
  },
  burst(dur, freq, vol, type = 'lowpass', delay = 0) {
    if (!this.ctx || vol < 0.005) return;
    const c = this.ctx,
      t = c.currentTime + delay;
    const s = c.createBufferSource();
    s.buffer = this.noise;
    const fl = c.createBiquadFilter();
    fl.type = type;
    fl.frequency.value = freq;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(fl).connect(g).connect(this.out);
    s.start(t, Math.random());
    s.stop(t + dur + 0.05);
  },
  tone(freq, dur, vol, type = 'sine', delay = 0, slide = 0) {
    if (!this.ctx) return;
    const c = this.ctx,
      t = c.currentTime + delay;
    const o = c.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(freq * slide, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.out);
    o.start(t);
    o.stop(t + dur + 0.05);
  },
  splash(v) {
    this.burst(0.6 + v * 0.6, 500 + v * 500, 0.15 + v * 0.35);
  },
  crash() {
    this.burst(1.2, 200, 0.9);
    this.tone(40, 0.8, 0.7, 'sine', 0, 0.5);
    this.burst(0.6, 1500, 0.3, 'bandpass');
  },
  chime() {
    [523, 659, 784].forEach((f, i) => this.tone(f, 0.25, 0.18, 'triangle', i * 0.06));
  },
  stamp() {
    [523, 659, 784, 1046, 784, 1046].forEach((f, i) => this.tone(f, 0.3, 0.2, 'triangle', i * 0.1));
  },
  horn() {
    this.tone(110, 1.6, 0.35, 'sawtooth');
    this.tone(165, 1.6, 0.2, 'sawtooth');
  },
  thunder(delay) {
    this.burst(3.5, 160, 0.9, 'lowpass', delay);
    this.burst(1.2, 600, 0.3, 'lowpass', delay);
  },
  setMute(value) {
    this.muted = value;
    if (this.master) this.master.gain.setTargetAtTime(value ? 0 : 0.6, this.ctx.currentTime, 0.05);
  },
  toggle() {
    this.setMute(!this.muted);
    session.onAudio(this.muted);
  },
};

// ---------- input ----------
const keys = {};
const touch = { active: false, steer: 0, thr: 0, boost: false };
let pilot;
function selectWorld(session) {
  const story = session.voyage.story || session.voyage.battle || session.voyage.flight;
  world = story ? storyWorld : taiwan;
  taiwan.group.visible = !story;
  storyWorld.group.visible = !!story;
  if (!world.terrainHeight) {
    world.terrainHeight = story ? buildArchipelago(THREE, world.group, towns) : loadTaiwan();
  }
  if (session.voyage.story) {
    world.stops = chapterGates.map((sea, i) => ({
      name: session.chapters[i][0],
      description: session.chapters[i][1],
      region: session.date,
      sea,
    }));
  }
  for (const [i, bird] of gulls.entries()) {
    const islet = world.islands[i % world.islands.length];
    // Small groups follow the coast and circle above the sightseeing channel.
    const channel = i < 6 ? (story ? chapterGates[i % 2] : TOUR_SPOTS[i % 2].sea) : null;
    const center = channel || islet;
    const rad = (channel ? 0 : islet.r) + bird.reach;
    const h = (channel ? 20 : Math.min(islet.h, 46)) + bird.rise;
    Object.assign(bird, { cx: center.x, cz: center.z, rad, h });
  }
  setShallows(world);
  pilot = createAutopilot({ coastSD: world.coastSD, worldX: WORLD_X, worldZ: WORLD_Z });
}
let session, frameId, guideTimer;
const state = {
  mode: 'port',
  camMode: 0,
  weather: 0,
  auto: true,
  target: 0,
  tod: 15.5,
  todSpeed: 24 / 640,
  skip: 0,
  storm: 0,
  cloud: 0.35,
  shake: 0,
  flash: 0,
  nextLightning: 6,
};
const WEATHERS = [
  { name: '晴朗', amp: 0.42, cloud: 0.32, storm: 0 },
  { name: '起風', amp: 0.8, cloud: 0.6, storm: 0.25 },
  { name: '颱風天', amp: 1.2, cloud: 0.98, storm: 1 },
];
const B = {};
const tourTarget = () =>
  flight
    ? { sea: flight.goal, name: flight.goal.name }
    : match
      ? { sea: match.rival, name: session.opponent.name }
      : world.stops[state.target];
const isTouch = navigator.maxTouchPoints > 0;
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const helmKeys = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];
function clearInputs() {
  state.special = state.tapDodge = state.holdFire = false;
  state.fire = false;
  for (const k in keys) keys[k] = false;
  Object.assign(touch, { active: false, steer: 0, thr: 0, boost: false });
  $('knob').style.transform = '';
  $('tBoost').classList.remove('on');
}
function setAuto(value, notify = true) {
  pilot.reset();
  match?.resetPilot();
  if (!value && !flight) helm.set(B.throttle);
  state.auto = value;
  if (value) state.manual = false;
  $('autoSea').setAttribute('aria-checked', value);
  $('autoSea').title = value ? '切換手動駕駛 (G)' : match ? '切換自動戰鬥 (G)' : '切換自動航行 (G)';
  if (value) clearInputs();
  if (notify) {
    session.onMode(value);
    toast(
      flight
        ? value
          ? '自動飛行'
          : '手動飛行'
        : value
          ? match
            ? '已開啟自動戰鬥'
            : '已開啟自動航行'
          : '已切換手動駕駛',
    );
  }
  $('guide').textContent = value
    ? isTouch
      ? '拖曳船舵即可接手'
      : '按 WASD 接手　·　拖曳環顧　·　C 切換視角'
    : isTouch
      ? '拖曳左下方船舵，駛向金色浮標'
      : gearGuide;
  if (flight) {
    $('guide').textContent = flightGuide(value, isTouch);
    $('autoSea').title = '切換自動飛行 (G)';
  }
  if (match) $('guide').textContent = battleGuide(value, isTouch, match);
  $('guide').hidden = false;
  clearTimeout(guideTimer);
  guideTimer = setTimeout(() => ($('guide').hidden = true), 6000);
}
function changeOrder(change) {
  if (flight) return;
  if (state.auto) setAuto(false, false);
  session.onMode(false);
  helm.step(change);
  sfx.tone(860, 0.19, 0.11, 'sine');
  toast('車鐘 · ' + helm.name, '', '', 720);
}
const actions = {
  ahead: () => changeOrder(1),
  astern: () => changeOrder(-1),
  stop: () => changeOrder(0),
  fire: () => {
    state.fire = true;
  },
  skill: () => {
    if (match) state.special = true;
  },
  target: () => {
    if (match?.escort && match.selectTarget()) sfx.tone(720, 0.15, 0.09, 'sine');
  },
  order: () => {
    if (!match?.escort || match.result) return;
    const guard = match.toggleOrder() === 'guard';
    toast(guard ? '僚艦防守 · 承傷與火力減半' : '僚艦集火 · 同步攻擊目標', '', 'cyan', 1200);
  },
  cam: cycleCam,
  weather: cycleWeather,
  time: skipTime,
  sound: () => sfx.toggle(),
  pause: togglePause,
  port: () => endVoyage(false),
  auto: () => setAuto(!state.auto),
};
document.querySelectorAll('[data-act]').forEach(
  (btn) =>
    (btn.onclick = () => {
      btn.blur();
      if (state.mode === 'play' || btn.dataset.act === 'port') actions[btn.dataset.act]();
    }),
);
window.addEventListener('keydown', (e) => {
  if (state.mode === 'port' || e.altKey || e.ctrlKey || e.metaKey) return;
  const key = e.code;
  if (key === 'Escape' || key === 'KeyP') {
    if (!e.repeat) togglePause();
    return;
  }
  if (state.mode !== 'play') return;
  if (key === 'Space' || key === 'KeyF') {
    e.preventDefault();
    if (!e.repeat) actions.fire();
  }
  if (match && !e.repeat) {
    if (key === 'KeyE' || key === 'KeyQ') actions.skill();
    if (key === 'KeyR') actions.target();
    if (key === 'KeyV') actions.order();
    if (key === 'ShiftLeft' || key === 'ShiftRight') state.tapDodge = true;
  }
  if (!flight && key in gearKeys) {
    e.preventDefault();
    if (!e.repeat) changeOrder(gearKeys[key]);
    return;
  }
  if (helmKeys.includes(key)) {
    e.preventDefault();
    if (state.auto) setAuto(false);
  }
  keys[key] = true;
  if (e.repeat) return;
  const name = { KeyC: 'cam', KeyT: 'weather', KeyN: 'time', KeyM: 'sound', KeyG: 'auto' }[key];
  if (name) actions[name]();
  if (key === 'KeyH') sfx.horn();
});
window.addEventListener('keyup', (e) => (keys[e.code] = false));
window.addEventListener('blur', clearInputs);
let drag,
  swing = 0,
  tilt = 0;
canvas.addEventListener('pointerdown', (e) => {
  if (state.mode !== 'play') return;
  canvas.setPointerCapture(e.pointerId);
  drag = { x: e.clientX, y: e.clientY, id: e.pointerId };
});
canvas.addEventListener('pointermove', (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  swing += (e.clientX - drag.x) * 0.008;
  tilt = clamp(tilt + (e.clientY - drag.y) * 0.005, -0.16, 0.6);
  drag.x = e.clientX;
  drag.y = e.clientY;
});
canvas.addEventListener('lostpointercapture', () => (drag = null));
$('fire').addEventListener('pointerdown', (e) => {
  if (!match || state.mode !== 'play' || e.button !== 0) return;
  $('fire').setPointerCapture(e.pointerId);
  state.holdFire = true;
  actions.fire();
});
$('fire').addEventListener('lostpointercapture', () => (state.holdFire = false));
{
  const stick = $('stick'),
    knob = $('knob');
  let id = null,
    cx = 0,
    cy = 0;
  const move = (e) => {
    if (e.pointerId !== id) return;
    let dx = (e.clientX - cx) / 55,
      dy = (e.clientY - cy) / 55;
    const l = Math.hypot(dx, dy);
    if (l > 1) {
      dx /= l;
      dy /= l;
    }
    if (state.auto) setAuto(false);
    touch.active = true;
    touch.steer = dx;
    touch.thr = -dy;
    if (!flight && Math.abs(dy) > 0.18) helm.set(-dy * 1.15);
    knob.style.transform = `translate(${dx * 40}px, ${dy * 40}px)`;
  };
  stick.addEventListener('pointerdown', (e) => {
    id = e.pointerId;
    const r = stick.getBoundingClientRect();
    cx = r.left + r.width / 2;
    cy = r.top + r.height / 2;
    stick.setPointerCapture(id);
    move(e);
  });
  stick.addEventListener('pointermove', move);
  const end = (e) => {
    if (e.pointerId !== id) return;
    id = null;
    touch.active = false;
    touch.steer = 0;
    touch.thr = 0;
    knob.style.transform = '';
  };
  stick.addEventListener('pointerup', end);
  stick.addEventListener('pointercancel', end);
  const hold = (el, k) => {
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (match && state.mode === 'play') state.tapDodge = true;
      touch[k] = true;
      el.classList.add('on');
    });
    const off = () => {
      touch[k] = false;
      el.classList.remove('on');
    };
    el.addEventListener('pointerup', off);
    el.addEventListener('pointercancel', off);
    el.addEventListener('pointerleave', off);
  };
  hold($('tBoost'), 'boost');
  $('tBoost').addEventListener('click', (e) => {
    if (e.detail === 0 && match && state.mode === 'play') state.tapDodge = true;
  });
}
function togglePause() {
  if (state.mode === 'play') {
    state.mode = 'pause';
    $('summary').textContent = flight
      ? session.ship.name +
        ' · ' +
        session.voyage.name +
        ' · 通過 ' +
        flight.score +
        ' 環。W / S 升降，A / D 轉向，G 自動飛行。'
      : match
        ? stageSummary(session, match)
        : `${session.ship.name}　·　${session.voyage.name}　·　下一站 ${tourTarget().name}`;
    $('pause').hidden = false;
    $('resume').focus();
    clearInputs();
    sfx.ctx?.suspend();
  } else if (state.mode === 'pause') {
    state.mode = 'play';
    $('pause').hidden = true;
    sfx.ctx?.resume();
    clock.getDelta();
  }
}
$('resume').onclick = togglePause;
function cycleCam() {
  swing = tilt = 0;
  if (flight) {
    state.camMode = (state.camMode + 1) % 3;
    toast(['追蹤視角', '遠景視角', '飛行員視角'][state.camMode]);
    return;
  }
  state.camMode = (state.camMode + 1) % 4;
  toast(
    [match ? '對戰視角' : '跟隨視角', '近距離', '駕駛台視角', '環繞鏡頭'][state.camMode],
    '',
    'cyan',
    900,
  );
}
function cycleWeather() {
  state.weather = (state.weather + 1) % 3;
  toast(
    WEATHERS[state.weather].name,
    state.weather === 2 ? '浪很大，慢慢開' : '',
    state.weather === 2 ? 'hot' : 'cyan',
    1400,
  );
}
function skipTime() {
  state.skip = 3;
  toast('時間快轉', '', 'cyan', 900);
}

let toastTimer = 0;
function toast(text, sub = '', cls = '', ms = 1500) {
  const t = $('toast');
  t.className = cls;
  t.innerHTML = text + (sub ? `<small>${sub}</small>` : '');
  void t.offsetWidth;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), ms);
}

// ---------- environment ----------
const C = (h) => new THREE.Color(h);
const PAL = {
  dayTop: C('#0064bb'),
  dayHor: C('#a3eafa'),
  setTop: C('#2d3f78'),
  setHor: C('#ff9e5e'),
  nightTop: C('#071638'),
  nightHor: C('#226485'),
  stormTop: C('#353c44'),
  stormHor: C('#69737c'),
  sunDay: C('#fff3dc'),
  sunSet: C('#ff8a3d'),
  moon: C('#9fb8ff'),
  deep: C('#04496b'),
  shallow: C('#08beac'),
  stormDeep: C('#17262e'),
  stormShallow: C('#355e62'),
};
const sunDir = new THREE.Vector3();
const tmpC = new THREE.Color(),
  tmpC2 = new THREE.Color(),
  tmpV = new THREE.Vector3();
let dayF = 1,
  nightF = 0;
function updateEnvironment(dt) {
  const skipRate = state.skip > 0 ? 3.2 : 0;
  if (state.skip > 0) state.skip -= skipRate * dt;
  state.tod = (state.tod + (state.todSpeed + skipRate) * dt) % 24;
  const a = ((state.tod - 6) / 12) * Math.PI;
  sunDir.set(Math.cos(a) * 0.82, Math.sin(a), 0.42).normalize();

  const W = WEATHERS[state.weather];
  waveAmp = damp(waveAmp, W.amp, 0.35, dt);
  state.cloud = damp(state.cloud, W.cloud, 0.4, dt);
  state.storm = damp(state.storm, W.storm, 0.4, dt);
  const st = state.storm;

  const e = sunDir.y;
  dayF = smooth(-0.12, 0.22, e);
  nightF = 1 - smooth(-0.2, 0.02, e);
  const setF = (1 - smooth(0.0, 0.32, Math.abs(e + 0.03))) * (1 - st * 0.8);

  const top = skyUniforms.uTop.value,
    hor = skyUniforms.uHor.value;
  top
    .copy(PAL.nightTop)
    .lerp(PAL.dayTop, dayF)
    .lerp(PAL.setTop, setF * 0.7);
  hor.copy(PAL.nightHor).lerp(PAL.dayHor, dayF).lerp(PAL.setHor, setF);
  tmpC.copy(PAL.stormTop).multiplyScalar(0.15 + 0.85 * dayF);
  top.lerp(tmpC, st * 0.9);
  tmpC.copy(PAL.stormHor).multiplyScalar(0.12 + 0.88 * dayF);
  hor.lerp(tmpC, st * 0.9);

  const dusk = 1 - smooth(0.0, 0.54, Math.abs(e));
  if (match) {
    top.lerp(tmpC.set('#0060af'), dayF * (1 - st) * 0.85);
    hor.lerp(tmpC.set('#9edff7'), dayF * (1 - st));
    top.lerp(tmpC.set('#483f82'), dusk * 0.95);
    hor.lerp(tmpC.set('#ff893b'), Math.min(1, dusk * 1.32));
    top.lerp(tmpC.set('#08183f'), nightF);
    hor.lerp(tmpC.set('#3688a5'), nightF * 0.85);
    top.lerp(tmpC.set('#192849'), st);
    hor.lerp(tmpC.set('#98aebb'), st * 0.81);
  }
  const sunCol = skyUniforms.uSunCol.value.copy(PAL.sunDay).lerp(PAL.sunSet, smooth(0.35, 0.0, e));
  // The painted sky uses a low solar arc to frame the island silhouettes.
  if (match) {
    // Place the sun or moon in the opening vista, then leave it fixed in world space.
    const yawOffset = (0.438 + 0.24 * Math.max(0, Math.cos(a))) * Math.cos(a);
    const az = match.openingBearing + yawOffset + nightF * 0.787;
    const sign = e < -0.05 ? -1 : 1;
    skyUniforms.uSunDir.value
      .set(sign * Math.sin(az), 0.091 * sign + 0.038 * Math.sin(a), sign * Math.cos(az))
      .normalize();
  } else if (world === storyWorld)
    skyUniforms.uSunDir.value.set(-0.21 * Math.cos(a), 0.187 * Math.sin(a), -1).normalize();
  else skyUniforms.uSunDir.value.copy(sunDir);
  skyUniforms.uNight.value = nightF * (1 - st);
  skyUniforms.uCloud.value = state.cloud;
  skyUniforms.uCloudCol.value
    .setRGB(1, 1, 1)
    .lerp(PAL.setHor, setF * 0.6)
    .multiplyScalar(0.06 + 0.94 * dayF)
    .lerp(tmpC2.setRGB(0.25, 0.27, 0.3).multiplyScalar(0.12 + 0.88 * dayF), st);
  if (match) {
    skyUniforms.uCloudCol.value.lerp(tmpC.set('#ff9163'), dusk * 0.91 * dayF);
    skyUniforms.uCloudCol.value.lerp(tmpC.set('#255478'), nightF);
    skyUniforms.uCloudCol.value.lerp(tmpC.set('#47576d'), st * 0.84);
    skyUniforms.uCloud.value = Math.min(0.77, state.cloud);
  }
  if (!match) skyUniforms.uCloudCol.value.lerp(tmpC.set('#31577d'), nightF * 0.92);
  skyUniforms.uStorm.value = st;
  skyUniforms.uDusk.value = dusk;
  skyUniforms.uTime.value = time;
  forestLight(THREE, dayF, dusk, st, nightF);

  scene.fog.color.copy(hor);
  scene.fog.density = lerp(world === taiwan ? 0.0008 : 0.00062, 0.00149, st);
  oceanUniforms.uFogCol.value.copy(hor);
  oceanUniforms.uFogDen.value = scene.fog.density;

  const useMoon = e < -0.05;
  const lightDir = useMoon ? tmpV.copy(sunDir).negate() : tmpV.copy(sunDir);
  oceanUniforms.uSunDir.value.copy(skyUniforms.uSunDir.value);
  if (useMoon) oceanUniforms.uSunDir.value.negate();
  oceanUniforms.uSpecCol.value
    .copy(useMoon ? PAL.moon : sunCol)
    .multiplyScalar((useMoon ? 0.35 * nightF : 1) * (1 - st * 0.85));
  oceanUniforms.uDeep.value.copy(PAL.deep).lerp(PAL.stormDeep, st);
  oceanUniforms.uShallow.value.copy(PAL.shallow).lerp(PAL.stormShallow, st);
  oceanUniforms.uLight.value = (0.07 + 0.93 * dayF) * (1 - st * 0.35) + state.flash * 2;
  if (match) {
    oceanUniforms.uLight.value += 0.18 * nightF;
    oceanUniforms.uDeep.value.lerp(tmpC.set('#005780'), dayF * (1 - st) * (1 - dusk) * 0.78);
    oceanUniforms.uShallow.value.lerp(tmpC.set('#19d1bd'), dayF * (1 - st) * (1 - dusk));
    oceanUniforms.uSpecCol.value.lerp(tmpC.set('#ff9945'), dusk * dayF).lerp(PAL.moon, nightF * 0.5);
  }
  if (!match) oceanUniforms.uLight.value += 0.14 * nightF;
  const twilight = dusk * dayF * (1 - st);
  oceanUniforms.uDeep.value.lerp(tmpC.set('#172e58'), twilight);
  oceanUniforms.uShallow.value.lerp(tmpC.set('#21758d'), twilight);
  oceanUniforms.uMaxH.value = maxWaveHeight();

  sun.position.set(B.x + lightDir.x * 300, lightDir.y * 300, B.z + lightDir.z * 300);
  sun.target.position.set(B.x, 0, B.z);
  sun.color.copy(useMoon ? PAL.moon : sunCol);
  sun.intensity = useMoon ? 0.35 * nightF * (1 - st) : 2.8 * smooth(-0.05, 0.12, e) * (1 - st * 0.7);
  hemi.color.copy(top).lerp(hor, 0.5);
  hemi.groundColor.set('#6f8a99').multiplyScalar(0.25 + 0.75 * dayF);
  hemi.intensity = (0.35 + 1.25 * dayF) * (1 - st * 0.1) + state.flash * 6;
  if (match) {
    hemi.intensity += 0.85 * nightF + 0.5 * st;
    sun.intensity += 1.2 * nightF + 0.55 * st;
  }
  if (!match) {
    hemi.intensity += 1.12 * nightF;
    sun.intensity += 1.36 * nightF;
  }
  skyUniforms.uFlash.value = state.flash * 1.4;

  const lights = 1 - smooth(0.05, 0.3, dayF - st * 0.5);
  light.intensity = lights * 12000;
  oceanUniforms.uHeadOn.value = lights;
  for (const b of beacons) {
    b.beamMat.opacity = lights * 0.08;
    b.lampMat.emissiveIntensity = 0.3 + lights * 3;
    b.beam.rotation.y = time * 0.7 + b.ph;
  }
  for (const m of towns) m.emissiveIntensity = lights * 0.07;
  renderer.toneMappingExposure = lerp(0.95, 1.15, nightF);

  rainMat.opacity = smooth(0.5, 1, st) * 0.55;
  if (st > 0.7) {
    state.nextLightning -= dt;
    if (state.nextLightning <= 0) {
      state.nextLightning = rand(5, 14);
      state.flash = reducedMotion.matches ? 0 : match ? 0.33 : 1;
      sfx.thunder(rand(0.3, 1.6));
    }
  }
  state.flash = Math.max(0, state.flash - dt * (state.flash > 0.5 ? 3 : 1.6));

  const hh = Math.floor(state.tod),
    mm = Math.floor((state.tod - hh) * 60);
  $('weatherLabel').textContent = `${W.name} · ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

// ---------- ship physics ----------
function collision(px, pz, nx, nz, vn) {
  state.clear = false;
  state.shake = Math.min(1, -vn / 8);
  sfx.crash();
  splashBurst(px - nx * 3, pz - nz * 3, 50, 7);
  toast('接觸海岸', '倒車離岸，再調整方向', 'hot');
}
function edge() {
  if (time > state.edgeWarning) {
    state.edgeWarning = time + 3;
    toast('已到航行邊界', '請轉向海岸', 'hot');
  }
}
let wakeTimer = 0,
  sprayTimer = 0,
  smokeTimer = 0;
function updateShip(dt) {
  const input = state.auto
    ? match
      ? match.autoInput(B, dt)
      : pilot.steer(B, tourTarget().sea, dt)
    : {
        thr: helm.thr,
        steer: touch.active
          ? clamp(touch.steer * 1.2, -1, 1)
          : Number(!!(keys.KeyD || keys.ArrowRight)) - Number(!!(keys.KeyA || keys.ArrowLeft)),
        boost: !!(keys.ShiftLeft || keys.ShiftRight || touch.boost),
      };
  state.boost = !!(input.boost || keys.ShiftLeft || keys.ShiftRight || touch.boost);
  const { fx, fz, rx, rz, vF } = advanceBoat(B, input, session.ship, dt, collision, edge, world);
  // buoyancy & orientation (long hull averages the short chop)
  const hb = waterHeight(B.x + fx * 26, B.z + fz * 26);
  const hs = waterHeight(B.x - fx * 26, B.z - fz * 26);
  const hp = waterHeight(B.x - rx * 5, B.z - rz * 5);
  const hr = waterHeight(B.x + rx * 5, B.z + rz * 5);
  const hc = waterHeight(B.x, B.z);
  const H = (hb + hs + hp + hr + hc * 2) / 6 - 0.4;
  B.vy += ((H - B.y) * 6 - B.vy * 3.2) * dt;
  B.y += B.vy * dt;

  const wavePitch = Math.atan2(hb - hs, 52);
  const waveRoll = Math.atan2(hp - hr, 10);
  B.rollKick *= Math.exp(-1.5 * dt);
  B.pitch = damp(B.pitch, wavePitch + clamp(vF / 20, 0, 1.3) * 0.008, 1.4, dt);
  B.roll = damp(
    B.roll,
    waveRoll * (session.ship.type === 'BB' ? 0.48 : 0.8) -
      B.steer * 0.035 * clamp(vF / 16, 0, 1.2) +
      B.rollKick * Math.cos(time * 3.2),
    1.3,
    dt,
  );

  ship.position.set(B.x, B.y, B.z);
  ship.rotation.set(-B.pitch, B.yaw, B.roll);

  // wake, bow wave, spray, funnel smoke
  const sp = B.speed;
  if (sp > 1) {
    wakeTimer -= dt;
    while (wakeTimer <= 0) {
      wakeTimer += clamp(2.6 / sp, 0.06, 0.25);
      const a = clamp(sp / 12, 0.3, 1);
      const sxp = B.x - fx * 29,
        szp = B.z - fz * 29;
      // propeller wash (4 screws)
      spawnWake(sxp + rx * rand(-2, 2), szp + rz * rand(-2, 2), -fx * 1.5, -fz * 1.5, 6, 3.2, rand(6, 9), a);
      for (const s of [-1, 1]) {
        spawnWake(
          sxp + rx * s * 4,
          szp + rz * s * 4,
          rx * s * (0.8 + sp * 0.05),
          rz * s * (0.8 + sp * 0.05),
          5,
          2.2,
          rand(7, 10),
          a * 0.7,
        );
        // bow wave: the classic V
        spawnWake(
          B.x + fx * 30 + rx * s * 3.5,
          B.z + fz * 30 + rz * s * 3.5,
          rx * s * (1.5 + sp * 0.18),
          rz * s * (1.5 + sp * 0.18),
          3.5,
          2.6,
          rand(6, 9),
          a * 0.8,
        );
        spawnWake(
          B.x + fx * 10 + rx * s * 5.6,
          B.z + fz * 10 + rz * s * 5.6,
          rx * s * (0.6 + sp * 0.06),
          rz * s * (0.6 + sp * 0.06),
          3,
          1.6,
          rand(4, 6),
          a * 0.45,
        );
      }
    }
    sprayTimer -= dt;
    while (sprayTimer <= 0) {
      sprayTimer += oceanUniforms.uRippleLayers.value < 5 ? 0.023 : 0.011;
      if (sp > 4) {
        const s = rng() < 0.5 ? -1 : 1,
          k = sp / 16;
        const off = rand(20, 31);
        const hw = (model.userData.halfBeam ?? 4) * (32 - off) / 12 + 0.58;
        const px = B.x + fx * off + rx * s * hw;
        const pz = B.z + fz * off + rz * s * hw;
        spawnSpray(
          px,
          waterHeight(px, pz) + rand(0.15, 1),
          pz,
          rx * s * rand(2, 6) * k + B.vx * 0.8,
          rand(2.8, 7.2) * k * (1 + waveAmp * 0.42),
          rz * s * rand(2, 6) * k + B.vz * 0.8,
          rand(0.6, 1.2),
        );
      }
      spawnSpray(
        B.x - fx * 30 + rx * rand(-3, 3),
        B.y + 0.2,
        B.z - fz * 30 + rz * rand(-3, 3),
        -fx * rand(1, 4),
        rand(0.5, 3) * clamp(sp / 10, 0.3, 1.4),
        -fz * rand(1, 4),
        rand(0.5, 1),
      );
    }
  }
  smokeTimer -= dt;
  if (smokeTimer <= 0) {
    smokeTimer = B.boosting ? 0.07 : 0.16;
    _p.copy(model.userData.funnelTop).applyEuler(ship.rotation).add(ship.position);
    const dark = B.boosting ? '#434548' : '#5b5d60';
    spawnSmoke(
      _p.x,
      _p.y + 1,
      _p.z,
      B.vx * 0.85 + 4,
      rand(4, 6),
      B.vz * 0.85 + 1.2,
      2.5,
      B.boosting ? 3 : 2,
      rand(4, 6),
      B.boosting ? 0.21 : 0.095,
      dark,
    );
  }
  sfx.update(sp, B.throttle, B.boosting ? 1 : 0, state.storm);
}

// One active marker keeps the horizon clear, including when two stops are close.
const PIN_COL = { todo: '#f0b23a' };
const TOUR_RING_GEO = (() => {
  const g = new THREE.RingGeometry(0.97, 1, 64);
  g.rotateX(-Math.PI / 2);
  return g;
})();
const BUOY_GEO = {
  base: VX.cyl(2.2, 2.8, 2.4, 14),
  band: VX.cyl(1.7, 2.1, 2.2, 14),
  top: VX.cone(1.6, 3, 14),
  mast: VX.cyl(0.12, 0.12, 6, 5),
  flag: (() => {
    const g = new THREE.PlaneGeometry(3, 1.8);
    g.translate(1.5, 0, 0);
    return g;
  })(),
};
const buoyMarker = (() => {
  const g = new THREE.Group(),
    buoy = new THREE.Group();
  const colMat = new ToonMat({ color: PIN_COL.todo, roughness: 0.5 });
  const flagMat = new ToonMat({ color: '#da4423', side: THREE.DoubleSide, roughness: 0.8 });
  mesh(BUOY_GEO.base, colMat, buoy, 0, 0.6, 0);
  mesh(BUOY_GEO.band, new ToonMat({ color: 0xfff7d6 }), buoy, 0, 2.9, 0);
  mesh(BUOY_GEO.top, colMat, buoy, 0, 5.5, 0);
  mesh(BUOY_GEO.mast, new ToonMat({ color: 0x1d2837 }), buoy, 0, 9, 0);
  const flag = mesh(BUOY_GEO.flag, flagMat, buoy, 0, 11, 0);
  buoy.scale.setScalar(1.5);
  g.add(buoy);
  const ringMat = new THREE.MeshBasicMaterial({
    color: PIN_COL.todo,
    transparent: true,
    opacity: 0.3,
    depthWrite: false,
    fog: false,
  });
  const ring = new THREE.Mesh(TOUR_RING_GEO, ringMat);
  ring.scale.setScalar(70);
  ring.position.y = 0.4;
  g.add(ring);

  scene.add(g);
  return { g, buoy, flag, ringMat, ring };
})();
const marker = $('markers');
const projected = new THREE.Vector3();
function showTarget() {
  buoyMarker.g.visible = !match && !flight;
  marker.innerHTML = '<span></span><i></i>';
  marker.hidden = !!match;
  if (flight) {
    $('chapter').hidden = true;
    flightHUD(flight, B, session.ship);
    return;
  }
  if (match) {
    $('mission').textContent = `0${session.stageIndex + 1} · ${session.stage.short}`;
    $('chapter').hidden = true;
    showPoints(match);
    return;
  }
  const goal = tourTarget(),
    v = session.voyage;
  const at = state.target - v.start,
    total = v.end - v.start + 1;
  $('tourTarget').textContent = goal.name;
  $('tourRegion').textContent = goal.region;
  $('tourCount').textContent = `${at + 1} / ${total}`;
  $('progress').style.setProperty('--at', `${(at / total) * 100}%`);
  buoyMarker.g.position.set(goal.sea.x, 0, goal.sea.z);
  $('chapter').textContent = goal.description || goal.desc || '';
  $('chapter').hidden = false;
}
function updateTour() {
  const { sea, name } = tourTarget();
  const b = buoyMarker;
  const distance = Math.hypot(sea.x - B.x, sea.z - B.z);
  if (distance < 75) {
    session.onWaypoint();
    if (state.target === session.voyage.end) {
      endVoyage(true);
      return;
    }
    sfx.stamp();
    state.target++;
    showTarget();
    toast(
      session.voyage.story
        ? `第 ${state.target} 章完成　+${legReward} 研發點`
        : `通過 ${name}　+${legReward} 研發點`,
      session.voyage.story ? '' : `下一站　${tourTarget().name}`,
      'gold',
      2000,
    );
    return;
  }
  const km = session.voyage.story ? Math.round(distance) + ' m' : (distance / GEO.S).toFixed(1) + ' km';
  $('tourDist').textContent = km;
  b.g.position.y = waterHeight(sea.x, sea.z);
  b.buoy.rotation.z = Math.sin(time * 1.1) * 0.08;
  b.flag.rotation.y = Math.sin(time * 3) * 0.3;
  b.ring.scale.setScalar(75 + Math.sin(time * 2) * 1.2);
  b.ringMat.opacity = 0.64;
  positionMarker(sea, b.g.position.y + 22, session.voyage.story ? '航點 0' + (state.target + 1) : name);
}
function positionMarker(sea, elevation, label) {
  projected.set(sea.x, elevation, sea.z).project(camera);
  const behind = projected.z > 1;
  const off = behind || Math.abs(projected.x) > 0.85;
  const direction = projected.x * (behind ? -1 : 1) > 0 ? 1 : -1;
  const x = off ? 0.5 + direction * 0.375 : clamp((1 + projected.x) * 0.5, 0.12, 0.88);
  const y = off ? 0.45 : clamp((1 - projected.y) * 0.5, innerWidth < 600 ? 0.33 : 0.25, 0.58);
  marker.style.transform = `translate(${x * innerWidth}px,${y * gameHeight}px)`;
  marker.className = off ? 'off' : '';
  marker.firstChild.textContent = off ? (direction > 0 ? '右轉 ↗' : '↖ 左轉') : label;
}

function lightSky(boat) {
  const dx = Math.sin(boat.yaw),
    dz = Math.cos(boat.yaw);
  const offset = (Math.random() - 0.5) * 55;
  const x = boat.x + dx * 74 + dz * offset,
    z = boat.z + dz * 74 - dx * offset;
  festival.burst(x, 2, z, 'show');
  state.bloom = 2.5;
  sfx.tone(405, 0.66, 0.065, 'sine', 0, 2.6);
  sfx.burst(0.8, 2800, 0.32, 'bandpass', 0.72);
  [659, 988, 1318].forEach((pitch, i) => sfx.tone(pitch, 0.42, 0.08, 'sine', 0.74 + i * 0.08));
}
function updateRival(dt) {
  const r = match.rival;
  const y = waterHeight(r.x, r.z) - 0.4;
  rivalModel.position.set(r.x, y, r.z);
  rivalModel.rotation.set(0.007 * Math.sin(time), r.yaw, 0.019 * Math.sin(time * 1.6), 'YXZ');
  state.wakeRival -= dt;
  if (r.speed > 1 && state.wakeRival <= 0 && !match.result) {
    state.wakeRival = 0.13;
    const dx = Math.sin(r.yaw),
      dz = Math.cos(r.yaw);
    for (const side of [-1, 1])
      spawnWake(
        r.x - dx * 27 + side * dz * 4,
        r.z - dz * 27 - side * dx * 4,
        -dx + side * dz * 1.8,
        -dz - side * dx * 1.8,
        5,
        2.1,
        5,
        0.76,
      );
  }
  projected.set(r.x, y + 21, r.z).project(camera);
  const el = $('opponentMark');
  el.hidden =
    !!match.result || projected.z > 1 || Math.abs(projected.x) > 0.9 || Math.abs(projected.y) > 0.65;
  if (!el.hidden) {
    const x = clamp(((projected.x + 1) * innerWidth) / 2, 49, innerWidth - 49);
    const y = ((1 - projected.y) * gameHeight) / 2;
    el.style.transform = `translate(${x}px,${y}px) translate(-50%,-100%)`;
  }
}
// List the disabled hull into the water during the final blast. Only the
// render group moves, so camera tracking and the recorded hit stay stable.
function settleHull(group, boat, heel, elapsed) {
  const fall = smooth(0.3, 2.65, elapsed);
  group.position.y = waterHeight(boat.x, boat.z) - 0.4 - 6.5 * fall;
  group.rotation.set(-0.1 * fall, boat.yaw, heel * fall * (reducedMotion.matches ? 0.15 : 0.7), 'YXZ');
}
function projectEscort(boat) {
  projected.set(boat.x, waterHeight(boat.x, boat.z) + 18, boat.z).project(camera);
  if (projected.z > 1) return null;
  return { x: ((projected.x + 1) * innerWidth) / 2, y: ((1 - projected.y) * gameHeight) / 2 - 6 };
}
function updateActions(dt) {
  const pressed = !!(state.fire || keys.Space || keys.KeyF);
  state.fire = false;
  if (match) {
    const active = !match.result;
    const events = match.update(
      B,
      dt,
      state.auto,
      pressed || state.holdFire,
      state.boost || state.tapDodge,
      state.special,
    );
    if (active && match.result) session.onBattleEnd?.(match);
    state.tapDodge = state.special = false;
    if (escortView) {
      escortView.update(dt, camera, B);
      rivalModel = escortView.models['enemy' + match.targetIndex];
      positionEscortMarks(match, projectEscort);
    } else updateRival(dt);
    const r = match.rival;
    if (!match.playerHP) settleHull(ship, B, 1, 2.3 - state.finishDelay);
    if (!escortView && !match.rivalHP) settleHull(rivalModel, r, -1, 2.3 - state.finishDelay);
    oceanUniforms.uShip.value.set(B.x, B.z, Math.sin(B.yaw), Math.cos(B.yaw));
    oceanUniforms.uRival.value.set(r.x, r.z, Math.sin(r.yaw), Math.cos(r.yaw));
    oceanUniforms.uBeamSpeed.value.set(
      model.userData.halfBeam ?? 4,
      B.speed,
      rivalModel.userData.halfBeam ?? 4,
      r.speed,
    );
    duelFX.update(
      dt,
      camera,
      match.shots,
      events,
      visibleWings(match, B),
      model.userData.deckY,
      (rivalModel.userData.deckY ?? 0) + rivalModel.position.y,
      match,
      B,
      model,
      rivalModel,
      escortView?.models,
    );
    for (const e of events) {
      if (e.type === 'fire') {
        hitNotice(e, toast, match);
        const ours = e.side === 'player' && e.sourceId !== 'ally';
        if (e.special === 'torpedo') {
          sfx.splash(ours ? 1 : 0.6);
          sfx.burst(0.83, 690, ours ? 0.32 : 0.15, 'bandpass');
          continue;
        }
        if (e.special === 'heavy') {
          sfx.tone(85, 0.8, ours ? 0.43 : 0.24, 'sine', 0.09, 0.33);
          sfx.burst(1.05, 240, ours ? 0.5 : 0.26);
        }
        if (e.air) {
          for (let i = 0; i < 3; i++)
            sfx.tone(84 + i * 5, 0.89, ours ? 0.075 : 0.032, 'triangle', i * 0.115, 2.3);
          sfx.burst(0.76, 780, ours ? 0.17 : 0.08, 'bandpass');
          continue;
        }
        sfx.burst(0.54, 470, ours ? 0.55 : 0.32);
        sfx.tone(ours ? 128 : 95, 0.48, 0.34, 'triangle', 0, 0.22);
        sfx.burst(0.21, 1800, 0.2, 'bandpass');
        if (ours) state.shake = e.special === 'heavy' ? 0.95 : 0.4;
      } else {
        if (e.type === 'hit') {
          showPoints(match);
          state.shake = e.side === 'player' || e.targetId === 'ally' ? 0.25 : 0.95;
          sfx.burst(0.7, 300, 0.52);
          sfx.tone(80, 0.4, 0.35, 'sine', 0, 0.5);
        } else sfx.splash(0.8);
        hitNotice(e, toast, match);
      }
    }
    updateDuelHUD(match, isTouch, B);
    if (match.result) {
      state.finishDelay -= dt;
      if (state.finishDelay <= 0) endVoyage(true);
    }
    return;
  }
  state.bloom = Math.max(0, state.bloom - dt);
  state.showDelay = Math.max(0, state.showDelay - dt);
  if (pressed && !state.showDelay) {
    lightSky(B);
    state.showDelay = 0.45;
  }
  $('fire').classList.toggle('cooling', state.showDelay > 0);
  festival.update(dt, camera);
  updateTour();
}
function fly(dt) {
  if (state.fire) {
    state.fire = false;
    flight.restart(B);
    state.camMode = 0;
    swing = tilt = 0;
    snapCamera();
  }
  const action = flight.step(B, dt, state.auto, {
    steer: touch.active
      ? touch.steer
      : Number(!!(keys.KeyD || keys.ArrowRight)) - Number(!!(keys.KeyA || keys.ArrowLeft)),
    thr: touch.active
      ? touch.thr
      : Number(!!(keys.KeyW || keys.ArrowUp)) - Number(!!(keys.KeyS || keys.ArrowDown)),
    boost: touch.boost || keys.ShiftLeft || keys.ShiftRight,
  });
  if (action === 'finished') return endVoyage(true);
  if (action === 'pass') {
    toast('穿環成功 · ' + flight.score, '', 'cyan', 920);
    sfx.stamp();
  }
  if (action === 'edge') toast('回轉至群島上空');
  ship.position.y = waterHeight(deck.x, deck.z) * 0.45;
  if (flight.age < 2.4) B.y += ship.position.y;
  flyer.update(B, flight.goal, dt);
  flightHUD(flight, B, session.ship);
  sfx.update(B.speed * 0.47, 0.76, B.boosting ? 1 : 0, state.storm);
}
function updateWorldObjects(dt) {
  for (const f of animated) f(dt);

  // dolphins riding the bow wave
  podTimer -= dt;
  if (!pod.active && podTimer <= 0) {
    const sy = Math.sin(B.yaw),
      cy = Math.cos(B.yaw),
      side = rng() < 0.5 ? -1 : 1;
    pod.active = true;
    pod.t = 0;
    pod.dx = sy;
    pod.dz = cy;
    pod.x = B.x + sy * 70 - cy * side * 22;
    pod.z = B.z + cy * 70 + sy * side * 22;
    pod.speed = clamp(B.speed, 8, 25);
    pod.members.forEach((m) => {
      m.mesh.visible = true;
    });
  }
  if (pod.active) {
    pod.t += dt;
    const rel = (B.x - pod.x) * pod.dx + (B.z - pod.z) * pod.dz + 40;
    pod.speed = damp(pod.speed, clamp(B.speed + rel * 0.08, 7, 28), 0.5, dt);
    pod.x += pod.dx * pod.speed * dt;
    pod.z += pod.dz * pod.speed * dt;
    const blocked =
      world.islands.some((o) => Math.hypot(o.x - pod.x, o.z - pod.z) < o.r * 1.4 + 10) ||
      world.landSD(pod.x, pod.z) > -15;
    for (const m of pod.members) {
      const px = pod.x - pod.dz * m.lat + pod.dx * m.fwd,
        pz = pod.z + pod.dx * m.lat + pod.dz * m.fwd;
      const ph = pod.t * 1.7 + m.phase,
        s = Math.sin(ph);
      const fade = pod.t > 22 || blocked ? -4 : 0;
      m.mesh.position.set(px, waterHeight(px, pz) + s * 2.4 - 0.8 + fade, pz);
      m.mesh.rotation.set(-Math.cos(ph) * 0.75, Math.atan2(pod.dx, pod.dz), 0);
      const up = s > 0.35;
      if (up !== m.prevUp && fade === 0) splashBurst(px, pz, 10, 3, 2);
      m.prevUp = up;
    }
    if (pod.t > 23 || (blocked && pod.t > 1)) {
      pod.active = false;
      podTimer = rand(20, 40);
      pod.members.forEach((m) => (m.mesh.visible = false));
    }
  }
  for (let i = 0; i < gulls.length; i++) {
    const gl = gulls[i];
    gl.a += (gl.speed / gl.rad) * dt;
    const bank = Math.sign(gl.speed) * (0.21 + Math.sin(time * 0.63 + gl.ph) * 0.12);
    const beat = smooth(-0.2, 0.6, Math.sin(time * 1.5 + gl.ph));
    poseGull(
      i,
      gl.cx + Math.cos(gl.a) * gl.rad,
      gl.h + Math.sin(time * 0.7 + gl.ph) * 2,
      gl.cz + Math.sin(gl.a) * gl.rad,
      -gl.a + (gl.speed < 0 ? Math.PI : 0),
      -bank,
      Math.sin(time * 10 + gl.ph) * 0.53 * beat,
    );
  }
}

function updateParticles(dt) {
  for (let i = 0; i < WAKE_N; i++) {
    const w = wake[i];
    if (w.age >= w.life) {
      if (w.age < 1e9) {
        wakeMesh.setMatrixAt(i, _m.makeScale(0, 0, 0));
        w.age = 1e10;
      }
      continue;
    }
    w.age += dt;
    w.x += w.vx * dt;
    w.z += w.vz * dt;
    const k = Math.exp(-0.6 * dt);
    w.vx *= k;
    w.vz *= k;
    const t = w.age / w.life;
    const s = w.s0 + w.grow * w.age;
    _p.set(w.x, waterHeight(w.x, w.z) + 0.15, w.z);
    _q.setFromAxisAngle(_up, w.rot + w.age * 0.1);
    _s.set(s, 1, s);
    wakeMesh.setMatrixAt(i, _m.compose(_p, _q, _s));
    const camD = Math.hypot(w.x - camera.position.x, w.z - camera.position.z);
    const a = w.a * (1 - t) * (1 - t) * Math.min(1, w.age * 5) * 0.58 * (1 - smooth(350, 900, camD));
    wakeMesh.setColorAt(i, _c.setRGB(a, 0.15 + 0.8 * dayF, 0));
  }
  wakeMesh.instanceMatrix.needsUpdate = true;
  wakeMesh.instanceColor.needsUpdate = true;

  for (let i = 0; i < SPRAY_N; i++) {
    const p = sprayP[i];
    if (p.age >= p.life) {
      if (sprayPos[i * 3 + 1] !== -999) sprayPos[i * 3 + 1] = -999;
      continue;
    }
    p.age += dt;
    p.vy -= 9.8 * dt;
    if (p.drag) {
      const k = Math.exp(-p.drag * dt);
      p.vx *= k;
      p.vy *= k;
      p.vz *= k;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.z += p.vz * dt;
    const f = Math.max(0, 1 - p.age / p.life) * (0.25 + 0.75 * dayF);
    sprayPos[i * 3] = p.x;
    sprayPos[i * 3 + 1] = p.y;
    sprayPos[i * 3 + 2] = p.z;
    sprayCol[i * 3] = p.r * f;
    sprayCol[i * 3 + 1] = p.g * f;
    sprayCol[i * 3 + 2] = p.b * f;
  }
  sprayGeo.attributes.position.needsUpdate = true;
  sprayGeo.attributes.color.needsUpdate = true;

  for (const p of smoke) {
    if (!p.s.visible) continue;
    p.age += dt;
    if (p.age >= p.life) {
      p.s.visible = false;
      continue;
    }
    const t = p.age / p.life;
    p.s.position.x += p.vx * dt;
    p.s.position.y += p.vy * dt;
    p.s.position.z += p.vz * dt;
    const k = Math.exp(-1.2 * dt);
    p.vx *= k;
    p.vz *= k;
    p.vy = p.vy * k + 0.4 * dt;
    p.s.scale.setScalar(p.s0 + p.grow * Math.sqrt(p.age) * 2);
    const op = p.op * (1 - t) * Math.min(1, p.age * 6);
    p.mat.opacity = op;
  }

  if (rainMat.opacity > 0.01) {
    rain.visible = true;
    const cx = camera.position.x,
      cy = camera.position.y,
      cz = camera.position.z;
    const wx = 6,
      wz = 3;
    for (let i = 0; i < RAIN_N; i++) {
      const d = rainDrops[i];
      d.y -= d.v * dt;
      d.x += wx * dt;
      d.z += wz * dt;
      if (d.y < -20) {
        d.y = rand(30, 50);
        d.x = rand(-80, 80);
        d.z = rand(-80, 80);
      }
      if (d.x > 80) d.x -= 160;
      if (d.z > 80) d.z -= 160;
      const o = i * 6;
      rainPos[o] = cx + d.x;
      rainPos[o + 1] = cy + d.y;
      rainPos[o + 2] = cz + d.z;
      rainPos[o + 3] = cx + d.x - wx * 0.03;
      rainPos[o + 4] = cy + d.y + d.v * 0.035;
      rainPos[o + 5] = cz + d.z - wz * 0.03;
    }
    rainGeo.attributes.position.needsUpdate = true;
  } else rain.visible = false;
}

// ---------- camera ----------
const camTarget = new THREE.Vector3(),
  camLook = new THREE.Vector3(),
  _look = new THREE.Vector3();
let orbit = 0.6;
function desiredCam(out, look) {
  const mode = state.camMode,
    portrait = camera.aspect < 1;
  if (flight) {
    const angle = B.yaw + swing,
      dx = Math.sin(angle),
      dz = Math.cos(angle);
    const cockpit = mode === 2;
    const offset = cockpit ? -4 : mode === 1 ? 45 : portrait ? 25 : 18;
    const altitude = cockpit ? 1 : mode === 1 ? 14 : 6;
    out.set(B.x - dx * offset, B.y + altitude - (B.pitch - tilt) * offset * 0.68, B.z - dz * offset);
    look.set(B.x + dx * 22, B.y + 1 + (B.pitch - tilt) * 18, B.z + dz * 22);
    return cockpit ? 38 : 8;
  }
  if (escortView && mode === 0) {
    // Pivot around a point between the selected target and the other hostile.
    // On a phone, give the formation extra sea room on either beam.
    const other = match.enemies[1 - match.targetIndex];
    const spread = other.hp ? 0.35 : 0;
    const targetX = lerp(match.rival.x, other.boat.x, spread);
    const targetZ = lerp(match.rival.z, other.boat.z, spread);
    const aim = Math.atan2(targetX - B.x, targetZ - B.z) + swing;
    const dx = Math.sin(aim),
      dz = Math.cos(aim);
    const ally = match.ally.boat;
    const offset = clamp((ally.x - B.x) * dz - (ally.z - B.z) * dx, -72, 72);
    const side = offset * (portrait ? 0.32 : 0.18);
    const dist = portrait ? clamp(74 / camera.aspect, 125, 195) : 108;
    out.set(
      B.x - dx * dist + dz * side,
      B.y + (portrait ? 0.56 * dist : 56) + tilt * dist,
      B.z - dz * dist - dx * side,
    );
    const pan = portrait ? side * 0.9 : 0;
    look.set(B.x + dx * 65 + dz * pan, B.y + 2, B.z + dz * 65 - dx * pan);
    return 3.8;
  }
  if (match && mode === 0) {
    const aim = Math.atan2(match.rival.x - B.x, match.rival.z - B.z) + swing;
    const dx = Math.sin(aim),
      dz = Math.cos(aim),
      dist = portrait ? 121 : 97;
    out.set(B.x - dx * dist, B.y + (portrait ? 45 : 38) + tilt * dist, B.z - dz * dist);
    look.set(B.x + dx * 55, B.y + 3, B.z + dz * 55);
    return 5;
  }
  const normal = B.yaw + swing;
  if (mode === 2) {
    out.copy(model.userData.bridgeCam).applyEuler(ship.rotation).add(ship.position);
    look
      .set(Math.sin(swing) * 100, -4 - tilt * 100, Math.cos(swing) * 100)
      .applyEuler(ship.rotation)
      .add(out);
    return 40;
  }
  const orbiting = mode === 3;
  const angle = orbiting ? orbit + swing : normal;
  const height = orbiting ? 22 : mode === 1 ? 16 : portrait ? 23 : 30;
  const dist = (orbiting ? 80 : mode === 1 ? 59 : 88) + B.speed * 0.55 + (portrait ? 24 : 0);
  const reach = orbiting ? 0 : mode === 1 ? 26 : 46;
  const dx = Math.sin(angle),
    dz = Math.cos(angle);
  out.set(B.x - dx * dist, B.y + height + tilt * dist, B.z - dz * dist);
  look.set(B.x + dx * reach, B.y + (orbiting ? 5 : 2) + 21 * Math.min(1, state.bloom), B.z + dz * reach);
  return 3.6;
}
function snapCamera() {
  desiredCam(camTarget, camLook);
  camera.position.copy(camTarget);
  camera.lookAt(camLook);
}
function updateCamera(dt) {
  if (!drag) {
    orbit += dt * 0.11;
    if (state.camMode !== 3) {
      swing = damp(swing, 0, 2, dt);
      tilt = damp(tilt, 0, 2, dt);
    }
  }
  const rate = desiredCam(camTarget, _look);
  camera.position.x = damp(camera.position.x, camTarget.x, rate, dt);
  camera.position.z = damp(camera.position.z, camTarget.z, rate, dt);
  camera.position.y = damp(camera.position.y, camTarget.y, rate * 0.8, dt);
  camLook.x = damp(camLook.x, _look.x, rate * 1.5, dt);
  camLook.y = damp(camLook.y, _look.y, rate * 1.5, dt);
  camLook.z = damp(camLook.z, _look.z, rate * 1.5, dt);
  const minY =
    Math.max(
      waterHeight(camera.position.x, camera.position.z),
      world.terrainHeight(camera.position.x, camera.position.z) + 2,
    ) + 2;
  if (camera.position.y < minY) camera.position.y = minY;
  camera.lookAt(camLook);
  if (state.shake > 0) {
    const s = reducedMotion.matches ? 0 : state.shake * 0.8;
    camera.position.x += rand(-s, s);
    camera.position.y += rand(-s, s);
    camera.position.z += rand(-s, s);
    state.shake = Math.max(0, state.shake - dt * 1.5);
  }
  const fov = (camera.aspect < 1 ? 63 : 55) + clamp(B.speed, 0, 25) * 0.14 + (B.boosting ? 3 : 0);
  camera.fov = damp(camera.fov, fov, 2, dt);
  camera.updateProjectionMatrix();
}

// ---------- HUD ----------
const mm = $('minimap'),
  mctx = mm.getContext('2d');
function updateHUD(dt) {
  if (state.mode !== 'play') return;
  helm.render(B, state.auto, flight);
  let hdg = ((Math.PI - B.yaw) * 180) / Math.PI;
  hdg = ((hdg % 360) + 360) % 360;
  const dirs = ['北', '東北', '東', '東南', '南', '西南', '西', '西北'];
  $('heading').textContent = `${dirs[Math.round(hdg / 45) % 8]} ${String(Math.round(hdg)).padStart(3, '0')}°`;

  // round chart, heading-up
  const W = 180,
    cx = 90,
    cy = 90,
    S = 90 / (escortView ? 355 : session.ship.type === 'CV' ? 660 : 440);
  mctx.setTransform(mm.width / W, 0, 0, mm.width / W, 0, 0);
  const sy = Math.sin(B.yaw),
    cyw = Math.cos(B.yaw);
  const proj = (x, z) => {
    const dx = x - B.x,
      dz = z - B.z;
    const f = dx * sy + dz * cyw,
      r = -dx * cyw + dz * sy;
    return [cx + r * S, cy - f * S];
  };
  mctx.clearRect(0, 0, W, W);
  mctx.save();
  mctx.beginPath();
  mctx.arc(cx, cy, W / 2 - 1, 0, Math.PI * 2);
  mctx.clip();
  mctx.fillStyle = '#162f44';
  mctx.fillRect(0, 0, W, W);
  mctx.strokeStyle = 'rgba(190,220,225,0.28)';
  mctx.lineWidth = 1;
  for (const r of [0.33, 0.66]) {
    mctx.beginPath();
    mctx.arc(cx, cy, (W / 2) * r, 0, Math.PI * 2);
    mctx.stroke();
  }
  mctx.fillStyle = '#5a847d';
  mctx.strokeStyle = '#b2b08c';
  mctx.lineWidth = 1.2;
  if (world === taiwan) {
    mctx.beginPath();
    TW_COAST.forEach((p, i) => {
      const [x, y] = proj(p.x, p.z);
      i ? mctx.lineTo(x, y) : mctx.moveTo(x, y);
    });
    mctx.closePath();
    mctx.fill();
    mctx.stroke();
  }
  for (const is of world.islands) {
    const [x, y] = proj(is.x, is.z);
    mctx.beginPath();
    mctx.arc(x, y, Math.max(2, is.r * S * 1.05), 0, Math.PI * 2);
    mctx.fill();
    mctx.stroke();
  }
  if (match) drawBroadside(mctx, match, cx, cy, 0);
  // dashed course line to the next stop
  const tg = tourTarget().sea,
    [tx, ty] = proj(tg.x, tg.z);
  mctx.strokeStyle = match ? (match.cover ? '#ffc578' : '#fff9') : '#ffce66';
  mctx.lineWidth = 1.8;
  mctx.setLineDash([4, 3]);
  mctx.beginPath();
  mctx.moveTo(cx, cy);
  const path = match || flight ? [] : pilot.route;
  if (state.auto) for (const p of path) mctx.lineTo(...proj(p.x, p.z));
  mctx.lineTo(tx, ty);
  mctx.stroke();
  mctx.setLineDash([]);
  if (match) {
    function arrow(boat, fill, selected) {
      const [x, y] = proj(boat.x, boat.z);
      const scale = Math.min(1, 79 / (Math.hypot(x - cx, y - cy) || 1));
      mctx.save();
      mctx.translate(cx + (x - cx) * scale, cy + (y - cy) * scale);
      mctx.rotate(B.yaw - boat.yaw);
      mctx.fillStyle = fill;
      mctx.strokeStyle = '#fff1e4';
      mctx.lineWidth = 1;
      if (selected) {
        mctx.beginPath();
        mctx.arc(0, 0, 13, 0, Math.PI * 2);
        mctx.stroke();
      }
      mctx.beginPath();
      mctx.moveTo(0, -10);
      mctx.lineTo(6, 7);
      mctx.lineTo(0, 5);
      mctx.lineTo(-6, 7);
      mctx.closePath();
      mctx.fill();
      mctx.stroke();
      mctx.restore();
    }
    if (escortView) {
      if (match.ally.hp) arrow(match.ally.boat, '#55f6d6', false);
      match.enemies.forEach((enemy, i) => {
        if (enemy.hp) arrow(enemy.boat, '#ff847e', i === match.targetIndex);
      });
    } else arrow(match.rival, '#ff847e', false);
  } else {
    mctx.fillStyle = '#ffd775';
    mctx.beginPath();
    mctx.arc(tx, ty, 5, 0, Math.PI * 2);
    mctx.fill();
  }
  mctx.restore();
  const nAng = Math.PI - B.yaw;
  const nxp = cx + Math.sin(-nAng) * (W / 2 - 13),
    nyp = cy - Math.cos(-nAng) * (W / 2 - 13);
  mctx.fillStyle = '#fff0c9';
  mctx.font = 'bold 16px sans-serif';
  mctx.textAlign = 'center';
  mctx.textBaseline = 'middle';
  mctx.fillText('北', nxp, nyp);
  // ship
  mctx.fillStyle = '#f8f3e3';
  mctx.beginPath();
  mctx.moveTo(cx, cy - 9);
  mctx.lineTo(cx + 3.5, cy - 2);
  mctx.lineTo(cx + 3, cy + 8);
  mctx.lineTo(cx - 3, cy + 8);
  mctx.lineTo(cx - 3.5, cy - 2);
  mctx.closePath();
  mctx.fill();
}

// ---------- main loop ----------
const clock = new THREE.Clock();
function endVoyage(finished) {
  if (state.mode === 'port') return;
  state.mode = 'port';
  cancelAnimationFrame(frameId);
  clearInputs();
  sfx.ctx?.suspend();
  $('hud').hidden = true;
  canvas.hidden = true;
  festival.clear();
  if (escortView) {
    escortView.clear();
    escortView = null;
  } else disposeVessel(rivalModel);
  rivalModel = null;
  $('opponentMark').hidden = true;
  const result = match || flight;
  duelFX.clear();
  flyer?.clear();
  flyer = null;
  flight = null;
  match = null;
  session.onReturn(finished, state.elapsed, state.clear, state.manual, result);
}

function tick(dt) {
  if (!match?.result) state.elapsed += dt;
  time += dt;
  updateEnvironment(dt);
  if (flight) fly(dt);
  else if (!match?.result) updateShip(dt);
  if (state.mode !== 'play') return;
  updateWorldObjects(dt);
  updateCamera(dt);
  camera.updateMatrixWorld();
  if (flight) positionMarker(flight.goal, flight.goal.y + 33, flight.goal.name);
  else updateActions(dt);
  if (state.mode !== 'play') return;
  updateParticles(dt);
  updateHUD(dt);
}
function frame() {
  if (state.mode === 'port') return;
  frameId = requestAnimationFrame(frame);
  if (state.mode === 'pause') return;
  // Keep steering stable when running on a slower GPU.
  let remaining = Math.min(clock.getDelta(), 0.2);
  do {
    const dt = Math.min(remaining, 0.05);
    tick(dt);
    remaining -= dt;
  } while (remaining > 0 && state.mode === 'play');
  if (state.mode !== 'play') return;
  if (!flight) {
    const beam = model.userData.halfBeam ?? 4;
    if (!match) {
      const dir = B.vF < 0 ? -1 : 1;
      oceanUniforms.uShip.value.set(B.x, B.z, dir * Math.sin(B.yaw), dir * Math.cos(B.yaw));
      oceanUniforms.uBeamSpeed.value.set(beam, B.speed, 0, 0);
    }
    sternWash.update(B, beam, time);
  }
  const flash = match ? duelFX.light : festival.reflection;
  const glint = oceanUniforms.uFlareColor.value;
  if (flash?.intensity && !reducedMotion.matches) {
    oceanUniforms.uFlare.value.copy(flash.position);
    glint.copy(flash.color).multiplyScalar(Math.min(5, flash.intensity / 150));
  } else glint.setRGB(0, 0, 0);
  oceanUniforms.uTime.value = time;
  oceanUniforms.uAmp.value = waveAmp;
  oceanUniforms.uCam.value.copy(camera.position);
  ocean.position.set(camera.position.x, 0, camera.position.z);
  sky.position.copy(camera.position);
  light.getWorldPosition(oceanUniforms.uHeadPos.value);
  light.target.getWorldPosition(tmpV);
  oceanUniforms.uHeadDir.value.copy(tmpV).sub(oceanUniforms.uHeadPos.value).normalize();
  renderFrame();
}

window.addEventListener('resize', resizeRender);
window.addEventListener('playresize', resizeRender);
document.addEventListener('visibilitychange', () => {
  if (document.hidden && state.mode === 'play') togglePause();
});
export function startGame(options) {
  session = options;
  const { ship: spec, voyage, auto, muted, quality } = options;
  const q = new URLSearchParams(location.search);
  selectWorld(session);
  selectShip(spec);
  if (voyage.flight) {
    flight = createFlight(voyage.limited, model.userData.deckY);
    flyer = createFlyer(THREE, scene);
  }
  configureBridge(options, flight);
  skyUniforms.uBattle.value = voyage.battle ? 1 : 0;
  if (voyage.escort) {
    match = createEscort(options.stageIndex, spec, options.ally, options.enemies, options.expedition);
    escortView = createEscortView(THREE, scene, match, waterHeight);
    rivalModel = escortView.models.enemy0;
  } else if (voyage.battle) {
    const opponent = options.opponent;
    match = createDuel(options.stageIndex, spec, opponent);
    rivalModel = buildVessel(opponent.id, opponent.type, opponent.index, true);
    scene.add(rivalModel);
  }
  clearInputs();
  pilot.reset();
  helm.set(0);
  const target = voyage.start;
  const pos = flight
    ? deck
    : match
      ? match.start
      : voyage.story
        ? chapterStart
        : target
          ? voyageStart(TOUR_SPOTS[target], coastSD)
          : START;
  Object.assign(B, pos, {
    y: waterHeight(pos.x, pos.z),
    vy: 0,
    vx: 0,
    vz: 0,
    vF: 0,
    speed: 0,
    yawRate: 0,
    roll: 0,
    rollKick: 0,
    pitch: 0,
    throttle: 0,
    steer: 0,
    nitro: 1,
    boosting: false,
  });
  Object.assign(state, {
    mode: 'play',
    elapsed: 0,
    bloom: 0,
    showDelay: 0,
    wakeRival: 0,
    finishDelay: 2.3,
    clear: true,
    manual: true,
    target,
    shake: 0,
    skip: 0,
    flash: 0,
    edgeWarning: 0,
    camMode: clamp(parseInt(q.get('cam')) || 0, 0, 3),
    weather: clamp(Number(q.get('weather') ?? (match && options.stageIndex === 2 ? 2 : 0)) || 0, 0, 2),
    todSpeed: match ? 0.006 : 24 / 640,
    tod: clamp(
      Number(
        q.get('tod') ?? (match ? [17.36, 9.5, 16.1, 19.3][options.stageIndex] : voyage.story ? 14.4 : 12.9),
      ) || 0,
      0,
      23.99,
    ),
  });
  const weather = WEATHERS[state.weather];
  state.cloud = weather.cloud;
  state.storm = weather.storm;
  waveAmp = weather.amp;
  for (const p of smoke) p.s.visible = false;
  for (const p of sprayP) p.age = p.life;
  for (const p of wake) p.age = p.life;
  for (const m of pod.members) m.mesh.visible = false;
  pod.active = false;
  podTimer = 8;
  swing = tilt = 0;
  drag = null;
  ship.position.set(B.x, B.y, B.z);
  ship.rotation.set(0, B.yaw, 0);
  if (flight) flight.restart(B);
  sternWash.reset();
  oceanUniforms.uShip.value.set(1e5, 1e5, 0, 0);
  const economy = quality === 'low';
  const divisions = economy ? 224 : 310;
  if (ocean.geometry.parameters?.widthSegments !== divisions) {
    ocean.geometry.dispose();
    ocean.geometry = oceanGrid(divisions);
  }
  oceanUniforms.uRippleLayers.value = economy ? 3 : 5;
  renderer.setPixelRatio(economy ? 0.8 : Math.min(devicePixelRatio, 1.5));
  renderer.shadowMap.enabled = !economy;
  resizeRender();
  $('mission').textContent = spec.name + '　/　' + voyage.name;
  $('hud').hidden = false;
  canvas.hidden = false;
  $('pause').hidden = true;
  $('touch').hidden = !isTouch;
  $('toast').className = '';
  setAuto(auto, false);
  showTarget();
  sfx.init();
  sfx.setMute(muted);
  updateEnvironment(0);
  snapCamera();
  clock.start();
  frame();
}
