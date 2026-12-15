import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/* =========================================================
   藍色公路 — 台灣環島遊輪 · a Taiwan coastal sightseeing cruise
   ========================================================= */

// ---------- helpers ----------
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rng = mulberry32(20261107);
const rand = (a, b) => a + (b - a) * rng();
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const damp = (a, b, l, dt) => lerp(a, b, 1 - Math.exp(-l * dt));
const smooth = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };
const wrapAngle = (a) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* ignore */ } },
};
const $ = (id) => document.getElementById(id);
// lon/lat → world units (x = east, -z = north); 8 units per km
const GEO = { lon0: 120.95, lat0: 23.7, S: 8 };
const geo = (lon, lat) => ({ x: (lon - GEO.lon0) * 101.9 * GEO.S, z: -(lat - GEO.lat0) * 110.8 * GEO.S });

// ---------- renderer / scene ----------
const canvas = $('c');
// block-world look: textured cubes with crisp 16×16 pixel textures
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0xbfd8ea, 0.0007);
const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.5, 9000);

// flat per-face lighting everywhere (blocky look); roughness / metalness are ignored
class ToonMat extends THREE.MeshLambertMaterial {
  constructor({ roughness, metalness, flatShading = true, ...p } = {}) {
    super(p);
    this.flatShading = flatShading;
    void roughness; void metalness;
  }
}
const BlockMat = ToonMat;
function resizeRender() {
  renderer.setSize(window.innerWidth, window.innerHeight);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
}
function renderFrame() { renderer.render(scene, camera); }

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
  let ox = 0, oy = 0, oz = 0;
  for (let i = 0; i < WAVES.length; i++) {
    const w = WAVES[i];
    const f = w.k * (w.dx * x + w.dz * z - w.c * time);
    const a = (w.s * waveAmp) / w.k;
    const cf = Math.cos(f);
    ox += w.dx * a * cf; oz += w.dz * a * cf; oy += a * Math.sin(f);
  }
  out.x = ox; out.y = oy; out.z = oz;
  return out;
}
function waterHeight(x, z) {
  let px = x, pz = z;
  for (let i = 0; i < 4; i++) { disp(px, pz, _d); px = x - _d.x; pz = z - _d.z; }
  disp(px, pz, _d);
  return _d.y;
}
function maxWaveHeight() { let h = 0; for (const w of WAVES) h += (w.s * waveAmp) / w.k; return h; }

// ---------- world layout ----------
function distToSeg(px, pz, a, b) {
  const vx = b.x - a.x, vz = b.z - a.z;
  const t = clamp(((px - a.x) * vx + (pz - a.z) * vz) / (vx * vx + vz * vz), 0, 1);
  return Math.hypot(px - (a.x + vx * t), pz - (a.z + vz * t));
}
// home port: off Keelung
const START = { ...geo(121.735, 25.225), yaw: -Math.PI * 0.72 }; // north-west, clear of the Yehliu cape
const WORLD_X = 1500, WORLD_Z = 1800;
// outlying islands (sizes exaggerated so they read at ship scale)
const islands = [];
{
  const add = (lon, lat, r, h, name) => { const p = geo(lon, lat); islands.push({ x: p.x, z: p.z, r, h, s1: rand(0, 6), s2: rand(0, 6), s3: rand(0, 6), name }); };
  add(119.60, 23.57, 55, 14, '澎湖本島');
  add(119.60, 23.68, 34, 10, '白沙');
  add(119.47, 23.60, 30, 12, '西嶼');
  add(120.37, 22.34, 22, 10, '小琉球');
  add(121.49, 22.66, 30, 22, '綠島');
  add(121.55, 22.05, 38, 40, '蘭嶼');
  add(121.951, 24.843, 22, 32, '龜山島');
}
const islandByName = (n) => islands.find((i) => i.name === n);
function islandR(is, a) {
  return is.r * (1 + 0.12 * Math.sin(3 * a + is.s1) + 0.07 * Math.sin(5 * a + is.s2) + 0.04 * Math.sin(9 * a + is.s3));
}

// ---------- tour stops ----------
const SITE = {
  necoast: 'https://www.necoast-nsa.gov.tw/',
  northguan: 'https://www.northguan-nsa.gov.tw/',
  eastcoast: 'https://www.eastcoast-nsa.gov.tw/',
  swcoast: 'https://www.swcoast-nsa.gov.tw/',
  penghu: 'https://www.penghu-nsa.gov.tw/',
  dapeng: 'https://www.dbnsa.gov.tw/',
  kenting: 'https://www.ktnp.gov.tw/',
  taroko: 'https://www.taroko.gov.tw/',
  keelung: 'https://tour.klcg.gov.tw/',
  newtaipei: 'https://newtaipei.travel/',
  hualien: 'https://tour-hualien.hl.gov.tw/',
  kaohsiung: 'https://khh.travel/',
  tainan: 'https://www.twtainan.net/',
  taichung: 'https://travel.taichung.gov.tw/',
};
// id, name, region, lon, lat, description, official site, Google Maps query
const TOUR_DATA = [
  ['heping', '和平島公園', '基隆市', 121.763, 25.160, '海蝕平台、豆腐岩與萬人堆奇岩，還有面向大海的天然海水泳池。', SITE.keelung, '和平島地質公園'],
  ['bitou', '鼻頭角步道', '新北市瑞芳區', 121.920, 25.128, '東北角最突出的岬角，步道沿著海崖而行，可眺望鼻頭角燈塔與太平洋。', SITE.necoast, '鼻頭角步道'],
  ['sandiao', '三貂角燈塔', '新北市貢寮區', 122.003, 25.007, '臺灣本島最東端的燈塔，有「臺灣的眼睛」之稱。', SITE.necoast, '三貂角燈塔'],
  ['waiao', '外澳・烏石港', '宜蘭縣頭城鎮', 121.842, 24.873, '衝浪勝地外澳沙灘與烏石港，也是出海賞鯨、登龜山島的港口。', SITE.necoast, '烏石港'],
  ['guishan', '龜山島', '宜蘭縣頭城鎮', 121.951, 24.843, '宜蘭外海的火山島，形似浮龜，周邊海域是熱門的賞鯨地點。', SITE.necoast, '龜山島'],
  ['qingshui', '清水斷崖', '花蓮縣秀林鄉', 121.689, 24.215, '太魯閣國家公園的海岸絕壁，高聳山壁直落太平洋。', SITE.taroko, '清水斷崖'],
  ['qixing', '七星潭', '花蓮縣新城鄉', 121.627, 24.030, '新月形的礫石海灣，可以看日出、看星空，海水湛藍。', SITE.hualien, '七星潭風景區'],
  ['shitiping', '石梯坪', '花蓮縣豐濱鄉', 121.512, 23.486, '海蝕平台與壺穴地形，岩岸潮間帶生態豐富。', SITE.eastcoast, '石梯坪'],
  ['sanxiantai', '三仙台', '臺東縣成功鎮', 121.414, 23.123, '八拱跨海步橋連接離岸小島，是東海岸的代表地景。', SITE.eastcoast, '三仙台'],
  ['lyudao', '綠島', '臺東縣綠島鄉', 121.490, 22.660, '朝日溫泉的海底溫泉、珊瑚礁浮潛與哈巴狗岩。', SITE.eastcoast, '綠島'],
  ['lanyu', '蘭嶼', '臺東縣蘭嶼鄉', 121.550, 22.050, '達悟族的島嶼，有拼板舟、飛魚季與壯闊的海岸。', SITE.eastcoast, '蘭嶼'],
  ['eluanbi', '鵝鑾鼻燈塔', '屏東縣恆春鎮', 120.853, 21.902, '臺灣最南端的燈塔，被譽為「東亞之光」。', SITE.kenting, '鵝鑾鼻燈塔'],
  ['maobitou', '貓鼻頭', '屏東縣恆春鎮', 120.732, 21.922, '臺灣海峽與巴士海峽的分界點，珊瑚礁海蝕地形。', SITE.kenting, '貓鼻頭公園'],
  ['xiaoliuqiu', '小琉球', '屏東縣琉球鄉', 120.370, 22.340, '臺灣唯一的珊瑚礁島，花瓶岩與海龜是招牌。', SITE.dapeng, '小琉球'],
  ['cijin', '旗津', '高雄市旗津區', 120.265, 22.610, '搭渡輪抵達的海港小島，有海水浴場、燈塔與海產街。', SITE.kaohsiung, '旗津海岸公園'],
  ['anping', '安平古堡', '臺南市安平區', 120.161, 23.001, '建於 1624 年的熱蘭遮城遺址，臺灣歷史的起點之一。', SITE.tainan, '安平古堡'],
  ['qigu', '七股鹽山', '臺南市七股區', 120.100, 23.153, '白色鹽山與鹽田景觀，訴說臺灣曬鹽產業的歷史。', SITE.swcoast, '七股鹽山'],
  ['penghu', '澎湖馬公', '澎湖縣馬公市', 119.565, 23.565, '玄武岩地形、天后宮與跨海大橋，夏天還有海上花火節。', SITE.penghu, '馬公市 澎湖'],
  ['gaomei', '高美濕地', '臺中市清水區', 120.549, 24.312, '潮間帶濕地與成排風車，以夕陽倒影聞名。', SITE.taichung, '高美濕地'],
  ['tamsui', '淡水漁人碼頭', '新北市淡水區', 121.410, 25.183, '情人橋與淡水河口夕陽，北臺灣經典的看海景點。', SITE.newtaipei, '淡水漁人碼頭'],
  ['fugui', '富貴角燈塔', '新北市石門區', 121.536, 25.298, '臺灣本島最北端，八角形黑白相間的燈塔。', SITE.northguan, '富貴角燈塔'],
  ['yehliu', '野柳地質公園', '新北市萬里區', 121.690, 25.206, '女王頭與蕈狀岩，世界知名的海蝕奇景。', SITE.northguan, '野柳地質公園'],
];

// ---------- Taiwan main island ----------
// coastline, clockwise from Fuguijiao (north tip)
const TW_COAST = [
  [121.537, 25.297], [121.64, 25.23], [121.74, 25.15], [121.84, 25.13], [121.92, 25.13], [122.00, 25.01],
  [121.90, 24.95], [121.84, 24.86], [121.83, 24.72], [121.87, 24.59], [121.80, 24.45], [121.73, 24.30],
  [121.68, 24.20], [121.62, 23.98], [121.57, 23.78], [121.52, 23.60], [121.51, 23.48], [121.45, 23.30],
  [121.38, 23.10], [121.27, 22.92], [121.16, 22.76], [121.00, 22.60], [120.90, 22.34], [120.88, 22.20],
  [120.86, 22.03], [120.85, 21.90], [120.80, 21.94], [120.73, 21.92], [120.74, 21.97], [120.71, 22.07],
  [120.65, 22.26], [120.59, 22.37], [120.45, 22.46], [120.40, 22.50], [120.27, 22.61], [120.22, 22.75],
  [120.18, 22.90], [120.15, 23.00], [120.09, 23.15], [120.11, 23.27], [120.15, 23.46], [120.19, 23.70],
  [120.25, 23.80], [120.32, 23.93], [120.40, 24.10], [120.50, 24.27], [120.56, 24.40], [120.63, 24.45],
  [120.75, 24.62], [120.85, 24.70], [120.93, 24.85], [121.00, 24.95], [121.10, 25.05], [121.20, 25.10],
  [121.30, 25.13], [121.41, 25.18], [121.50, 25.28],
].map(([lo, la]) => geo(lo, la));
// Central Mountain Range spine: [lon, lat, relative height]
const TW_RIDGE = [
  [121.62, 24.82, 0.45], [121.33, 24.42, 0.95], [121.22, 23.95, 1], [120.98, 23.47, 1], [120.88, 22.95, 0.8], [120.84, 22.45, 0.55], [120.82, 22.02, 0.3],
].map(([lo, la, w]) => ({ ...geo(lo, la), w }));
const TW_BOX = (() => {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const p of TW_COAST) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); }
  return { x0: x0 - 60, x1: x1 + 60, z0: z0 - 60, z1: z1 + 60 };
})();
// signed distance to the coastline polygon: + inside (land), − at sea
function polySD(x, z) {
  let dmin = Infinity, inside = false;
  for (let i = 0, j = TW_COAST.length - 1; i < TW_COAST.length; j = i++) {
    const a = TW_COAST[j], b = TW_COAST[i];
    dmin = Math.min(dmin, distToSeg(x, z, a, b));
    if ((a.z > z) !== (b.z > z) && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x) inside = !inside;
  }
  return inside ? dmin : -dmin;
}
const coastWiggle = (x, z) => Math.sin(x * 0.031 + z * 0.012) * 5 + Math.sin(z * 0.057 - x * 0.02) * 3 + Math.sin(x * 0.11 + z * 0.09) * 1.5;
function landSD(x, z) {
  if (x < TW_BOX.x0 || x > TW_BOX.x1 || z < TW_BOX.z0 || z > TW_BOX.z1) {
    const dx = Math.max(TW_BOX.x0 - x, 0, x - TW_BOX.x1), dz = Math.max(TW_BOX.z0 - z, 0, z - TW_BOX.z1);
    return -60 - Math.hypot(dx, dz);
  }
  return polySD(x, z) + coastWiggle(x, z);
}
function taiwanHeight(x, z, sd) {
  if (sd <= 0) return Math.max(-14, sd * 0.9) - 0.6;
  let rd = Infinity, w = 0;
  for (let i = 0; i < TW_RIDGE.length - 1; i++) {
    const a = TW_RIDGE[i], b = TW_RIDGE[i + 1];
    const vx = b.x - a.x, vz = b.z - a.z;
    const t = clamp(((x - a.x) * vx + (z - a.z) * vz) / (vx * vx + vz * vz), 0, 1);
    const d = Math.hypot(x - (a.x + vx * t), z - (a.z + vz * t));
    if (d < rd) { rd = d; w = lerp(a.w, b.w, t); }
  }
  const mtn = 140 * w * Math.exp(-(rd * rd) / (170 * 170)) * smooth(2, 90, sd);
  const hill = (Math.sin(x * 0.023 + z * 0.007) * Math.sin(z * 0.019 - x * 0.011) + 0.35 * Math.sin(x * 0.061 + z * 0.047) + 0.15 * Math.sin(x * 0.13 - z * 0.11)) * (5 + mtn * 0.2) * smooth(6, 60, sd);
  return smooth(0, 9, sd) * 2.4 + mtn + Math.max(-1.5, hill);
}
// baked signed-distance grid: drives the land mesh and the ocean's shallows / surf
const TW_GRID = (() => {
  const STEP = 6;
  const nx = Math.ceil((TW_BOX.x1 - TW_BOX.x0) / STEP) + 1, nz = Math.ceil((TW_BOX.z1 - TW_BOX.z0) / STEP) + 1;
  const sd = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) sd[j * nx + i] = landSD(TW_BOX.x0 + i * STEP, TW_BOX.z0 + j * STEP);
  const tex8 = new Uint8Array(nx * nz);
  for (let k = 0; k < sd.length; k++) tex8[k] = clamp(Math.round(((sd[k] + 64) / 128) * 255), 0, 255);
  const tex = new THREE.DataTexture(tex8, nx, nz, THREE.RedFormat, THREE.UnsignedByteType);
  tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true;
  return { STEP, nx, nz, sd, tex, box: new THREE.Vector4(TW_BOX.x0 - STEP / 2, TW_BOX.z0 - STEP / 2, nx * STEP, nz * STEP) };
})();

// ---------- canvas textures ----------
function softTexture(size = 64) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.4, 'rgba(255,255,255,0.55)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function puffTexture(seed) {
  const s = 128, c = document.createElement('canvas'); c.width = c.height = s;
  const g = c.getContext('2d');
  const r = mulberry32(seed);
  for (let i = 0; i < 26; i++) {
    const a = r() * Math.PI * 2, d = r() * s * 0.25;
    const x = s / 2 + Math.cos(a) * d, y = s / 2 + Math.sin(a) * d, rad = s * (0.12 + r() * 0.16);
    const grd = g.createRadialGradient(x, y, 0, x, y, rad);
    grd.addColorStop(0, 'rgba(255,255,255,0.5)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd; g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const softTex = softTexture();
const foamTex = (() => {
  // white foam on transparent: alpha carries the lacy pattern
  const s = 256, c = document.createElement('canvas'); c.width = c.height = s;
  const g = c.getContext('2d'), r = mulberry32(7);
  const base = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  base.addColorStop(0, 'rgba(255,255,255,0.45)'); base.addColorStop(0.5, 'rgba(255,255,255,0.25)'); base.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = base; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 1100; i++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * s * 0.46;
    const fall = Math.pow(1 - d / (s * 0.48), 1.4);
    const x = s / 2 + Math.cos(a) * d, y = s / 2 + Math.sin(a) * d, rad = 1.5 + r() * 6 * fall;
    const grd = g.createRadialGradient(x, y, 0, x, y, rad);
    grd.addColorStop(0, `rgba(255,255,255,${(0.35 + r() * 0.6) * fall})`); grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd; g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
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
  uTop: { value: new THREE.Color() }, uHor: { value: new THREE.Color() },
  uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color() },
  uTime: { value: 0 }, uNight: { value: 0 }, uCloud: { value: 0.35 }, uCloudCol: { value: new THREE.Color(1, 1, 1) }, uFlash: { value: 0 },
};
const sky = new THREE.Mesh(
  new THREE.SphereGeometry(4000, 48, 24),
  new THREE.ShaderMaterial({
    uniforms: skyUniforms, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main(){ vDir = position; vec4 p = projectionMatrix*modelViewMatrix*vec4(position,1.0); gl_Position = p.xyww; }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uTop, uHor, uSunDir, uSunCol, uCloudCol; uniform float uTime, uNight, uCloud, uFlash;
      varying vec3 vDir;
      ${NOISE_GLSL}
      void main(){
        vec3 d = normalize(vDir); float h = d.y;
        vec3 col = mix(uHor, uTop, pow(smoothstep(0.0, 1.0, max(h, 0.0)), 0.55));
        float sd = max(dot(d, uSunDir), 0.0);
        float above = smoothstep(-0.08, 0.02, uSunDir.y);
        col += uSunCol * (pow(sd, 6.0)*0.22 + pow(sd, 120.0)*0.9) * above;
        // square sun and moon
        vec3 st = normalize(cross(uSunDir, vec3(0.0, 1.0, 0.001))), sb = cross(st, uSunDir);
        vec2 sq = abs(vec2(dot(d, st), dot(d, sb)));
        float sunSq = step(0.0, dot(d, uSunDir)) * step(max(sq.x, sq.y), 0.032);
        col += uSunCol * (sunSq * 6.0 + step(max(sq.x, sq.y), 0.04) * step(0.0, dot(d, uSunDir)) * 0.5) * above;
        float md = max(dot(d, -uSunDir), 0.0);
        float moonSq = step(0.0, -dot(d, uSunDir)) * step(max(sq.x, sq.y), 0.026);
        float crater = step(0.5, hash3(floor(vec3(sq*120.0, 1.0))));
        col += vec3(0.85,0.9,1.0) * (moonSq*(1.6 - crater*0.4) + pow(md, 40.0)*0.08) * uNight;
        if (h > 0.0) {
          vec3 p = d*260.0; vec3 id = floor(p); float r = hash3(id);
          if (r > 0.9965) { vec2 fq = abs(fract(p.xz)-0.5); float s = step(max(fq.x, fq.y), 0.2);
            col += vec3(s) * uNight * (0.55 + 0.45*sin(uTime*2.5 + r*400.0)) * smoothstep(0.0, 0.2, h); }
          // flat block clouds: a coarse grid of on/off cells drifting overhead
          vec2 uv = d.xz/(h+0.12)*0.9 + vec2(uTime*0.006, 0.0);
          vec2 cell = floor(uv*5.0);
          float c = fbm(cell/5.0*1.4);
          float cov = step(1.0-uCloud+0.12, c);
          float shade = 0.9 + 0.1*step(0.5, fract(uv.y*5.0));
          vec3 cc = uCloudCol*shade + uSunCol*pow(sd, 4.0)*0.35*above;
          col = mix(col, cc, cov*smoothstep(0.0, 0.12, h)*0.92);
        }
        col += vec3(uFlash);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
);
sky.renderOrder = -10;
sky.frustumCulled = false;
scene.add(sky);

// ---------- lights ----------
const hemi = new THREE.HemisphereLight(0xbfe3ff, 0x2a4a5a, 0.9);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffffff, 2.5);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
const sc = sun.shadow.camera; sc.left = -110; sc.right = 110; sc.top = 110; sc.bottom = -110; sc.near = 1; sc.far = 700;
sun.shadow.bias = -0.0006;
scene.add(sun, sun.target);
const flashLight = new THREE.PointLight(0xffa040, 0, 260, 1.2);
scene.add(flashLight);

// ---------- ocean ----------
const MAX_ISL = 36;
const islUniform = [], islParam = [];
for (let i = 0; i < MAX_ISL; i++) { islUniform.push(new THREE.Vector4(0, 0, 0, 0)); islParam.push(new THREE.Vector4(0, 0, 0, 0)); }
islands.slice(0, MAX_ISL).forEach((is, i) => {
  islUniform[i].set(is.x, is.z, is.r, is.rock ? 10 : 45);
  islParam[i].set(is.s1, is.s2, is.s3, is.rock ? 0 : 1);
});
const oceanUniforms = {
  uTime: { value: 0 }, uAmp: { value: waveAmp },
  uWaves: { value: WAVES.map((w) => new THREE.Vector4(w.dx, w.dz, w.s, w.L)) },
  uCam: { value: new THREE.Vector3() },
  uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSpecCol: { value: new THREE.Color() },
  uTop: skyUniforms.uTop, uHor: skyUniforms.uHor,
  uDeep: { value: new THREE.Color() }, uShallow: { value: new THREE.Color() },
  uFogCol: { value: new THREE.Color() }, uFogDen: { value: 0.0007 },
  uIsl: { value: islUniform }, uIslP: { value: islParam }, uIslN: { value: Math.min(MAX_ISL, islands.length) },
  uMaxH: { value: 1 }, uLight: { value: 1 },
  uHeadPos: { value: new THREE.Vector3() }, uHeadDir: { value: new THREE.Vector3(0, 0, 1) }, uHeadOn: { value: 0 },
  uLand: { value: TW_GRID.tex },
  uLandBox: { value: TW_GRID.box }, uLandOn: { value: 1 },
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
    uniform vec3 uSunDir, uSpecCol, uTop, uHor, uDeep, uShallow, uFogCol, uHeadPos, uHeadDir;
    uniform sampler2D uLand; uniform vec4 uLandBox; uniform float uLandOn;
    uniform float uFogDen, uMaxH, uLight, uHeadOn; uniform vec4 uIsl[${MAX_ISL}]; uniform vec4 uIslP[${MAX_ISL}]; uniform int uIslN;
    varying vec3 vWorld; varying vec2 vOrig; varying float vH;
    ${NOISE_GLSL}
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
      vec3 skyc = mix(uHor, uTop, pow(clamp(r.y, 0.0, 1.0), 0.45)) * 0.92;
      fres = min(fres, 0.82);

      float shallow = 0.0, shore = 0.0;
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
        float nz = vnoise(vWorld.xz*0.25 + uTime*0.4);
        shore = max(shore, (1.0 - smoothstep(0.0, 8.0, dd + nz*5.0 - 1.5 + 2.0*sin(uTime*1.3 + l*0.35))) * step(-6.0, dd));
      }

      if (uLandOn > 0.5) {
        vec2 luv = (vWorld.xz - uLandBox.xy) / uLandBox.zw;
        if (luv.x > 0.0 && luv.x < 1.0 && luv.y > 0.0 && luv.y < 1.0) {
          float dd = -(texture2D(uLand, luv).r * 2.0 - 1.0) * 64.0;
          shallow = max(shallow, 1.0 - smoothstep(-2.0, 55.0, dd));
          float nz = vnoise(vWorld.xz*0.25 + uTime*0.4);
          shore = max(shore, (1.0 - smoothstep(0.0, 8.0, dd + nz*5.0 - 1.5 + 2.0*sin(uTime*1.3 + dd*0.35))) * step(-6.0, dd));
        }
      }

      float hgt = clamp(vH / max(uMaxH, 0.01) * 0.5 + 0.5, 0.0, 1.0);
      vec3 body = mix(uDeep, uShallow, clamp(shallow*0.85 + hgt*0.12, 0.0, 1.0));
      // light through thin wave crests, seen against the sun
      float sss = pow(max(dot(v, -vec3(uSunDir.x, 0.0, uSunDir.z)), 0.0), 4.0) * smoothstep(0.55, 1.0, hgt);
      body += uShallow * sss * 0.45;
      body *= uLight;
      vec3 col = mix(body, skyc, fres);

      vec3 hv = normalize(uSunDir + v);
      float shin = mix(700.0, 160.0, smoothstep(50.0, 700.0, dist));
      float spec = pow(max(dot(n, hv), 0.0), shin) * mix(4.0, 1.4, smoothstep(50.0, 700.0, dist)) + pow(max(dot(n, hv), 0.0), 60.0) * 0.12;
      col += uSpecCol * spec * smoothstep(-0.05, 0.05, uSunDir.y + 0.1);

      vec2 wq = vec2(dot(vOrig, vec2(0.97, 0.24)), dot(vOrig, vec2(-0.24, 0.97)));
      float fn = vnoise(wq * vec2(0.22, 0.6) + vec2(uTime * 0.25, 0.0)) * 0.6 + vnoise(wq * vec2(0.7, 1.6) - vec2(uTime * 0.4, uTime * 0.1)) * 0.4;
      float crest = smoothstep(0.9, 0.45, jac) * smoothstep(0.6, 0.95, hgt);
      float foam = crest * smoothstep(0.3, 0.8, fn) * 0.9;
      foam += shore * smoothstep(0.1, 0.55, fn + 0.25);
      foam = clamp(foam, 0.0, 1.0) * (1.0 - smoothstep(400.0, 1100.0, dist));
      col = mix(col, vec3(0.92, 0.96, 1.0) * (uLight*0.9 + 0.1), foam * 0.85);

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
const oceanGeo = (() => {
  const SEG = 460, R = 3200;
  const g = new THREE.PlaneGeometry(2, 2, SEG, SEG);
  g.rotateX(-Math.PI / 2);
  const p = g.attributes.position;
  const f = (u) => Math.sign(u) * (0.1 * Math.abs(u) + 0.9 * Math.abs(u) ** 3) * R;
  for (let i = 0; i < p.count; i++) p.setXYZ(i, f(p.getX(i)), 0, f(p.getZ(i)));
  g.computeBoundingSphere();
  return g;
})();
const ocean = new THREE.Mesh(oceanGeo, oceanMat);
ocean.frustumCulled = false;
scene.add(ocean);

// ---------- block textures (16×16, drawn procedurally) ----------
function blockTex(paint, size = 16) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'), r = mulberry32(size * 977 + paint.length * 31 + (blockTex.n = (blockTex.n || 0) + 1));
  const px = (x, y, col) => { g.fillStyle = col; g.fillRect(x, y, 1, 1); };
  paint(g, px, r, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestMipmapLinearFilter;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
const pick = (r, cols) => cols[Math.floor(r() * cols.length)];
const speckle = (cols) => (g, px, r, s) => { for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) px(x, y, pick(r, cols)); };
const GRASS = ['#6dbb45', '#63b03e', '#78c44f', '#5aa538', '#6dbb45', '#82c95a'];
const DIRT = ['#8a5a36', '#7b4f2f', '#966640', '#6f4529', '#8a5a36'];
const STONE = ['#8e8e8e', '#858585', '#9a9a9a', '#7a7a7a', '#8e8e8e', '#a3a3a3'];
const BT = {
  grassTop: blockTex(speckle(GRASS)),
  grassSide: blockTex((g, px, r, s) => {
    speckle(DIRT)(g, px, r, s);
    for (let x = 0; x < s; x++) { const d = 3 + Math.floor(r() * 3); for (let y = 0; y < d; y++) px(x, y, pick(r, GRASS)); }
  }),
  dirt: blockTex(speckle(DIRT)),
  sand: blockTex(speckle(['#ecd9a0', '#e4cf92', '#f2e2b0', '#dcc588', '#ecd9a0'])),
  stone: blockTex((g, px, r, s) => {
    speckle(STONE)(g, px, r, s);
    for (let k = 0; k < 4; k++) { let x = Math.floor(r() * s), y = Math.floor(r() * s); for (let n = 0; n < 5; n++) { px(x, y, '#6a6a6a'); x = (x + (r() < 0.5 ? 1 : 0)) % s; y = (y + 1) % s; } }
  }),
  snowTop: blockTex(speckle(['#ffffff', '#f2f6fb', '#e8eef6', '#ffffff'])),
  snowSide: blockTex((g, px, r, s) => {
    speckle(STONE)(g, px, r, s);
    for (let x = 0; x < s; x++) { const d = 3 + Math.floor(r() * 3); for (let y = 0; y < d; y++) px(x, y, pick(r, ['#ffffff', '#eef3f9'])); }
  }),
  leaves: blockTex(speckle(['#3f8f2f', '#357d28', '#4ea33a', '#2c6b22', '#3f8f2f', '#5bb244'])),
  pine: blockTex(speckle(['#2f6b3a', '#285d32', '#377a43', '#21502a'])),
  log: blockTex((g, px, r, s) => { for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) px(x, y, x % 4 === 0 ? '#5a3c22' : pick(r, ['#7a5230', '#6e4a2b', '#82583a'])); }),
  planks: blockTex((g, px, r, s) => { for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) px(x, y, y % 4 === 3 ? '#8a6438' : (x + (Math.floor(y / 4) % 2) * 8) % 16 === 0 ? '#93693c' : pick(r, ['#c49a5c', '#b88f52', '#cda464'])); }),
  wall: blockTex((g, px, r, s) => {
    speckle(['#f4efe2', '#ece5d4', '#f8f4ea'])(g, px, r, s);
    for (const wx of [2, 9]) for (let y = 5; y < 11; y++) for (let x = wx; x < wx + 5; x++) px(x, y, x === wx || x === wx + 4 || y === 5 || y === 10 ? '#7a6a55' : y < 8 ? '#5d8fc4' : '#4a78ad');
  }),
  wallGlow: blockTex((g, px, r, s) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, s, s);
    for (const wx of [2, 9]) for (let y = 6; y < 10; y++) for (let x = wx + 1; x < wx + 4; x++) px(x, y, '#ffc870');
  }),
  roof: blockTex((g, px, r, s) => { for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) px(x, y, y % 4 === 3 ? '#8f8f8f' : (x + (Math.floor(y / 4) % 2) * 2) % 4 === 0 ? '#b5b5b5' : pick(r, ['#e2e2e2', '#d8d8d8', '#ececec'])); }),
};

// ---------- blocky geometry: round shapes become stacks of boxes ----------
const VX = {
  box(w, h, d, x = 0, y = 0, z = 0) { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z); return g; },
  merge: (gs) => (gs.length === 1 ? gs[0] : mergeGeometries(gs)),
  // stand-in for CylinderGeometry(rt, rb, h): a square prism, stepped when tapered
  cyl(rt = 1, rb = 1, h = 1) {
    const r = Math.max(rt, rb);
    if (Math.abs(rt - rb) < 0.08 * r || r < 0.4) return VX.box(rt + rb, h, rt + rb);
    const n = clamp(Math.round(h / Math.max(0.6, r * 0.7)), 2, 8), gs = [];
    for (let k = 0; k < n; k++) { const rr = lerp(rb, rt, (k + 0.5) / n); gs.push(VX.box(rr * 2, h / n, rr * 2, 0, -h / 2 + (k + 0.5) * (h / n))); }
    return VX.merge(gs);
  },
  // stand-in for ConeGeometry(r, h): a stepped pyramid
  cone(r = 1, h = 1) {
    const n = clamp(Math.round(h / Math.max(0.5, r * 0.45)), 2, 6), gs = [];
    for (let k = 0; k < n; k++) { const rr = r * (1 - k / n); gs.push(VX.box(rr * 1.8, h / n, rr * 1.8, 0, -h / 2 + (k + 0.5) * (h / n))); }
    return VX.merge(gs);
  },
  // stand-in for SphereGeometry (incl. partial theta ranges for domes / hulls)
  sphere(r = 1, ...o) {
    const thetaStart = o[4] ?? 0, thetaLen = o[5] ?? Math.PI;
    const y1 = r * Math.cos(thetaStart), y0 = r * Math.cos(thetaStart + thetaLen);
    const n = clamp(Math.round((y1 - y0) / Math.max(0.4, r * 0.45)), 2, 5), gs = [], dh = (y1 - y0) / n;
    for (let k = 0; k < n; k++) { const yc = y0 + (k + 0.5) * dh, rr = Math.max(r * 0.4, Math.sqrt(Math.max(0, r * r - yc * yc))); gs.push(VX.box(rr * 1.8, dh, rr * 1.8, 0, yc)); }
    return VX.merge(gs);
  },
  blob: (r = 1) => VX.sphere(r),
  capsule: (r = 1, len = 1) => VX.box(r * 2, len + r * 2, r * 2),
  // stand-in for TorusGeometry(R, tube, …, arc): an arch of boxes in the XY plane
  arch(R = 1, tube = 0.3, rs, ts, arc = Math.PI * 2) {
    const n = Math.max(4, Math.round(arc / 0.45)), gs = [], len = 2 * R * Math.sin(arc / n / 2) + tube;
    for (let k = 0; k < n; k++) {
      const a = ((k + 0.5) / n) * arc, g = new THREE.BoxGeometry(tube * 2, len, tube * 2);
      g.rotateZ(a); g.translate(R * Math.cos(a), R * Math.sin(a), 0); gs.push(g);
    }
    return VX.merge(gs);
  },
  // stand-in for LatheGeometry(points): stacked boxes following the profile
  lathe(pts) {
    const gs = [];
    for (let k = 0; k < pts.length - 1; k++) {
      const a = pts[k], b = pts[k + 1], dy = b.y - a.y, r = (a.x + b.x) / 2;
      if (dy > 0.05 && r > 0.05) gs.push(VX.box(r * 1.8, dy, r * 1.8, 0, (a.y + b.y) / 2));
    }
    return VX.merge(gs);
  },
};
// hull of a ship outline (Shape in x / z) as slices of boxes along the keel
function slabHull(shape, y0, depth, { step = 1.5, scaleX = 1, sheer = null, ride = false } = {}) {
  const pts = shape.getSpacedPoints(240);
  let z0 = Infinity, z1 = -Infinity; for (const p of pts) { z0 = Math.min(z0, p.y); z1 = Math.max(z1, p.y); }
  const halfW = (z) => {
    let w = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      if ((a.y - z) * (b.y - z) <= 0 && a.y !== b.y) w = Math.max(w, Math.abs(lerp(a.x, b.x, (z - a.y) / (b.y - a.y))));
    }
    return w;
  };
  const gs = [];
  for (let z = z0; z < z1 - 0.2; z += step) {
    const zc = Math.min(z + step / 2, z1 - 0.1), w = halfW(zc) * scaleX, s = Math.min(step, z1 - z);
    if (w < 0.3) continue;
    const sh = sheer ? sheer(zc) : 0, h = ride ? depth : Math.max(0.1, depth + sh), yb = ride ? y0 + sh : y0;
    gs.push(VX.box(w * 2, h, s, 0, yb + h / 2, z + s / 2));
  }
  return VX.merge(gs);
}

// ---------- voxel terrain: Taiwan + islands ----------
const VB = 6; // block size in world units
function islandSurface(is, f, a) {
  const h = is.h, prof = [[1.0, 0], [0.9, 1.0], [0.77, 1.8], [0.58, h * 0.42], [0.35, h * 0.82], [0.13, h], [0, h * 1.02]];
  let y = 0;
  for (let i = 0; i < prof.length - 1; i++) { const [f0, y0] = prof[i], [f1, y1] = prof[i + 1]; if (f <= f0 && f >= f1) { y = lerp(y0, y1, (f0 - f) / (f0 - f1)); break; } }
  return y + (y > 2.2 ? Math.sin(a * 7 + is.s1) * Math.sin(f * 11 + is.s2) * h * 0.07 : 0);
}
function contHeight(x, z) {
  let best = null;
  const sd = landSD(x, z);
  if (sd > 0) best = taiwanHeight(x, z, sd);
  for (const is of islands) {
    const dx = x - is.x, dz = z - is.z;
    if (Math.abs(dx) > is.r * 1.3 || Math.abs(dz) > is.r * 1.3) continue;
    const a = Math.atan2(dz, dx), f = Math.hypot(dx, dz) / islandR(is, a);
    if (f < 1) best = Math.max(best ?? -1e9, islandSurface(is, f, a));
  }
  return best;
}
const vCache = new Map();
// top of the block column in cell (i, j), or null for open sea
function voxTop(i, j) {
  const k = (i + 40000) * 80000 + (j + 40000);
  let v = vCache.get(k);
  if (v !== undefined) return v;
  const h = contHeight((i + 0.5) * VB, (j + 0.5) * VB);
  v = h === null ? null : Math.max(1, Math.round((h + 4) / VB)) * VB - 4;
  vCache.set(k, v);
  return v;
}
const cellOf = (x, z) => [Math.floor(x / VB), Math.floor(z / VB)];
const cellCenter = (i, j) => ({ x: (i + 0.5) * VB, z: (j + 0.5) * VB });
// height of terrain at a world point (open sea → just below the surface)
function terrainHeight(x, z) {
  const [i, j] = cellOf(x, z), v = voxTop(i, j);
  return v === null ? -3 : v;
}
const landCells = [];
{
  const B = {}; // per-texture quad buffers
  const buf = (name) => (B[name] ||= { pos: [], nor: [], uv: [], col: [], idx: [] });
  const quad = (name, bx, by, bz, ux, uy, uz, vx, vy, vz, v1, shade, tint) => {
    const b = buf(name), n = b.pos.length / 3;
    b.pos.push(bx, by, bz, bx + ux, by + uy, bz + uz, bx + ux + vx, by + uy + vy, bz + uz + vz, bx + vx, by + vy, bz + vz);
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz);
    for (let k = 0; k < 4; k++) { b.nor.push(nx / l, ny / l, nz / l); b.col.push(tint.r * shade, tint.g * shade, tint.b * shade); }
    b.uv.push(0, 0, 1, 0, 1, v1, 0, v1);
    b.idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
  };
  const SIDE = { grass: ['grassSide', 'dirt'], snow: ['snowSide', 'stone'], sand: ['sand', 'sand'], stone: ['stone', 'stone'] };
  const TOP = { grass: 'grassTop', snow: 'snowTop', sand: 'sand', stone: 'stone' };
  const white = new THREE.Color(1, 1, 1), tint = new THREE.Color(), seen = new Set();
  const visit = (i0, i1, j0, j1) => {
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const key = i * 100003 + j;
      if (seen.has(key)) continue; seen.add(key);
      const top = voxTop(i, j);
      if (top === null) continue;
      const x0 = i * VB, z0 = j * VB, x1 = x0 + VB, z1 = z0 + VB;
      const nb = [voxTop(i + 1, j), voxTop(i - 1, j), voxTop(i, j + 1), voxTop(i, j - 1)];
      const drop = Math.max(...nb.map((v) => top - (v ?? -3)));
      const c = cellCenter(i, j);
      let kind = 'grass';
      if (top > 118) kind = 'snow';
      else if (top > 84 || (drop >= VB * 3 && top > 20)) kind = 'stone';
      else if (top <= VB + 2 && coastSD(c.x, c.z) < 10) kind = 'sand';
      landCells.push({ i, j, top, kind });
      // biome tint: greener lowlands, darker forest uphill
      const n = Math.sin(c.x * 0.013 + c.z * 0.007) * Math.sin(c.z * 0.011 - c.x * 0.004);
      if (kind === 'grass') tint.setRGB(1, 1, 1).lerp(new THREE.Color('#9fd47a'), smooth(-0.6, 0.6, n) * 0.25).lerp(new THREE.Color('#5d8a5a'), smooth(20, 80, top) * 0.45);
      else tint.copy(white);
      quad(TOP[kind], x0, top, z0, 0, 0, VB, VB, 0, 0, 1, 1, tint);
      const sides = [
        [nb[0], x1, z1, 0, 0, -VB, 0.8], [nb[1], x0, z0, 0, 0, VB, 0.8],
        [nb[2], x0, z1, VB, 0, 0, 0.66], [nb[3], x1, z0, -VB, 0, 0, 0.66],
      ];
      for (const [nv, bx, bz, ux, , uz, shade] of sides) {
        const yb = nv ?? -3;
        if (yb >= top) continue;
        const [upper, lower] = SIDE[kind];
        const ub = Math.max(yb, top - VB);
        quad(upper, bx, ub, bz, ux, 0, uz, 0, top - ub, 0, (top - ub) / VB, shade, kind === 'grass' ? tint : white);
        if (ub > yb) quad(lower, bx, yb, bz, ux, 0, uz, 0, ub - yb, 0, (ub - yb) / VB, shade, white);
      }
    }
  };
  visit(Math.floor(TW_BOX.x0 / VB), Math.ceil(TW_BOX.x1 / VB), Math.floor(TW_BOX.z0 / VB), Math.ceil(TW_BOX.z1 / VB));
  for (const is of islands) visit(Math.floor((is.x - is.r * 1.3) / VB), Math.ceil((is.x + is.r * 1.3) / VB), Math.floor((is.z - is.r * 1.3) / VB), Math.ceil((is.z + is.r * 1.3) / VB));
  for (const name in B) {
    const b = B[name], g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(b.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3));
    g.setIndex(b.idx);
    const m = new THREE.Mesh(g, new BlockMat({ map: BT[name], vertexColors: true }));
    m.receiveShadow = true; m.castShadow = name !== 'grassTop' && name !== 'sand';
    scene.add(m);
  }
}

// voxel palms on the sandy islands
{
  const trunks = [], fronds = [];
  for (const is of islands) {
    const n = Math.floor(is.r / 6) + 2;
    for (let k = 0; k < n; k++) {
      const a = rand(-Math.PI, Math.PI), f = rand(0.4, 0.8), R = islandR(is, a);
      const [i, j] = cellOf(is.x + Math.cos(a) * f * R, is.z + Math.sin(a) * f * R), top = voxTop(i, j), c = cellCenter(i, j);
      if (top === null || top > 30) continue;
      const s = rand(1, 1.4), L = 7 * s, lean = rand(0, Math.PI * 2);
      for (let q = 0; q < 5; q++) trunks.push(VX.box(0.9, L / 5, 0.9, c.x + Math.cos(lean) * q * 0.35, top + (q + 0.5) * (L / 5), c.z + Math.sin(lean) * q * 0.35));
      const tx = c.x + Math.cos(lean) * 1.75, tz = c.z + Math.sin(lean) * 1.75, ty = top + L;
      fronds.push(VX.box(2, 1, 2, tx, ty + 0.3, tz));
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        fronds.push(VX.box(dx ? 3 : 1, 0.6, dz ? 3 : 1, tx + dx * 2.2, ty, tz + dz * 2.2));
        fronds.push(VX.box(dx ? 1.4 : 1, 0.6, dz ? 1.4 : 1, tx + dx * 4, ty - 0.8, tz + dz * 4));
      }
    }
  }
  if (trunks.length) {
    const tm = new THREE.Mesh(mergeGeometries(trunks), new BlockMat({ map: BT.log }));
    const lm = new THREE.Mesh(mergeGeometries(fronds), new BlockMat({ map: BT.leaves }));
    tm.castShadow = lm.castShadow = true;
    scene.add(tm, lm);
  }
}

// ---------- landmarks, towns & trees ----------
// coast incl. outlying islands: + on land
function coastSD(x, z) {
  let s = landSD(x, z);
  for (const is of islands) {
    const dx = x - is.x, dz = z - is.z;
    s = Math.max(s, islandR(is, Math.atan2(dz, dx)) - Math.hypot(dx, dz));
  }
  return s;
}
function coastGrad(x, z) {
  const e = 3, gx = coastSD(x + e, z) - coastSD(x - e, z), gz = coastSD(x, z + e) - coastSD(x, z - e), l = Math.hypot(gx, gz) || 1;
  return { x: gx / l, z: gz / l }; // points inland
}
// slide a point along the coast normal until it sits `d` units inland (negative = offshore)
function shore(p, d = 6) {
  let x = p.x, z = p.z;
  for (let k = 0; k < 80; k++) {
    const sd = coastSD(x, z), err = d - sd;
    if (Math.abs(err) < 0.5) break;
    const g = coastGrad(x, z), s = clamp(err * 0.7, -8, 8);
    x += g.x * s; z += g.z * s;
  }
  const g = coastGrad(x, z);
  return { x, z, nx: -g.x, nz: -g.z }; // n = toward the sea
}
const spotGeo = (id) => { const d = TOUR_DATA.find((t) => t[0] === id); return geo(d[3], d[4]); };
const groundY = (x, z) => Math.max(terrainHeight(x, z), 0.3);
const LMM = (color, extra = {}) => new ToonMat({ color, roughness: 0.75, ...extra });
const MAT = {
  white: LMM('#f4f1ea', { roughness: 0.55 }), red: LMM('#c8412f', { roughness: 0.6 }), black: LMM('#2b2d31'),
  rock: LMM('#8f897c', { flatShading: true, roughness: 1 }), rockD: LMM('#6f6a60', { flatShading: true, roughness: 1 }),
  sandstone: LMM('#c9a46a', { flatShading: true, roughness: 1 }), grass: LMM('#5f9b45', { flatShading: true }),
  brick: LMM('#a5502f', { roughness: 0.9 }), concrete: LMM('#d8d4ca'), salt: LMM('#fbfaf6', { roughness: 0.9 }),
  steel: LMM('#eef1f3', { roughness: 0.35 }), coral: LMM('#e76f51'), ink: LMM('#1f2a37'),
};
const animated = []; // per-frame callbacks (turbine blades …)
const beacons = []; // lighthouse lamps / beams, dimmed by updateEnvironment
const mesh = (g, mat, parent, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(g, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; parent.add(m); return m; };
function placeGroup(g, x, z, yaw = 0, y = groundY(x, z)) { g.position.set(x, y, z); g.rotation.y = yaw; scene.add(g); return g; }
// local +X → world direction (nx, nz)
const yawTo = (nx, nz) => Math.atan2(-nz, nx);
// rocky plinth so a landmark never floats where the coarse coastline puts it offshore
const plinth = (g, r, depth = 16) => mesh(VX.cyl(r, r * 1.35, depth, 9), MAT.rock, g, 0, -depth / 2 + 0.3, 0);

function lighthouse(p, { h = 22, r = 2.6, body = MAT.white, band = MAT.red, bands = 0, seg = 16, cap = MAT.red } = {}) {
  const g = new THREE.Group();
  plinth(g, r * 2.4);
  mesh(VX.cyl(r * 2, r * 2.2, 1.2, seg), MAT.concrete, g, 0, 0.6, 0);
  mesh(new THREE.BoxGeometry(r * 2.4, 3, r * 2.4), MAT.white, g, r * 2.2, 1.5, 0); // keeper's house
  mesh(new THREE.BoxGeometry(r * 2.6, 0.4, r * 2.6), cap, g, r * 2.2, 3.2, 0);
  const R = (y) => lerp(r, r * 0.72, y / h);
  mesh(VX.cyl(R(h), R(0), h, seg), body, g, 0, 1.2 + h / 2, 0);
  for (let i = 0; i < bands; i++) {
    const y0 = (h / bands) * i + h / bands / 2, bh = h / bands / 2;
    mesh(VX.cyl(R(y0 + bh) + 0.06, R(y0) + 0.06, bh, seg), band, g, 0, 1.2 + y0 + bh / 2, 0);
  }
  const top = 1.2 + h;
  mesh(VX.cyl(r * 1.05, r * 1.05, 0.5, seg), cap, g, 0, top + 0.25, 0);
  const lampMat = new ToonMat({ color: '#fff7d0', emissive: '#ffe9a0', emissiveIntensity: 1 });
  mesh(VX.cyl(r * 0.6, r * 0.6, 2.6, 12), lampMat, g, 0, top + 1.8, 0);
  mesh(VX.cone(r * 0.85, 2, seg), cap, g, 0, top + 4.1, 0);
  const beamGeo = new THREE.ConeGeometry(12, 180, 4, 1, true); beamGeo.translate(0, -90, 0); beamGeo.rotateZ(Math.PI / 2);
  const beamMat = new THREE.MeshBasicMaterial({ color: '#fff1b8', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const beam = new THREE.Group(); beam.position.y = top + 1.8;
  const b2 = new THREE.Mesh(beamGeo, beamMat); b2.rotation.y = Math.PI;
  beam.add(new THREE.Mesh(beamGeo, beamMat), b2); g.add(beam);
  beacons.push({ beam, beamMat, lampMat, ph: rand(0, 6) });
  return placeGroup(g, p.x, p.z, rand(0, 6));
}

{
  // lighthouses
  lighthouse(shore(spotGeo('fugui'), 4), { h: 16, seg: 8, body: MAT.white, band: MAT.black, bands: 4, cap: MAT.black });
  lighthouse(shore(spotGeo('sandiao'), 6), { h: 18 });
  lighthouse(shore(spotGeo('bitou'), 5), { h: 12, r: 2.2 });
  lighthouse(shore(spotGeo('eluanbi'), 6), { h: 24, r: 3.2 });
  lighthouse(shore(spotGeo('cijin'), 4), { h: 12, seg: 6, r: 2.2 });
  { const is = islandByName('綠島'); lighthouse({ x: is.x - is.r * 0.15, z: is.z - is.r * 0.72 }, { h: 15, r: 2.2 }); }

  // 三仙台: eight-arch footbridge out to the islet
  {
    const p = shore(spotGeo('sanxiantai'), 2), g = new THREE.Group();
    const archGeo = VX.arch(4.2, 0.55, 6, 18, Math.PI);
    for (let i = 0; i < 8; i++) {
      mesh(archGeo, MAT.concrete, g, 4.2 + i * 8.4, 0, 0);
      mesh(VX.cyl(0.9, 1.2, 4, 8), MAT.rockD, g, i * 8.4, -1.6, 0);
    }
    const islet = mesh(VX.blob(13, 1), MAT.rock, g, 8 * 8.4 + 11, -2, 0); islet.scale.set(1, 0.6, 0.8);
    mesh(VX.sphere(10, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), MAT.grass, g, 8 * 8.4 + 11, 3.4, 0).scale.set(1, 0.45, 0.75);
    [[-3, 0], [3, 3], [6, -3]].forEach(([dx, dz], k) => { const s = mesh(VX.blob(2.6 + k * 0.4, 0), MAT.rockD, g, 8 * 8.4 + 14 + dx, 7 + k, dz); s.scale.y = 1.8; });
    placeGroup(g, p.x, p.z, yawTo(p.nx, p.nz), 0.4);
  }

  // 高美濕地: a row of wind turbines along the tidal flats
  {
    const p = shore(spotGeo('gaomei'), 0), tx = -p.nz, tz = p.nx;
    const bladeGeo = new THREE.BoxGeometry(0.9, 14, 0.25); bladeGeo.translate(0, 7.4, 0);
    for (let i = 0; i < 7; i++) {
      const x = p.x + tx * (i - 3) * 24 - p.nx * 2, z = p.z + tz * (i - 3) * 24 - p.nz * 2;
      const g = new THREE.Group();
      mesh(VX.cyl(0.45, 0.85, 30, 10), MAT.steel, g, 0, 15, 0);
      mesh(new THREE.BoxGeometry(1.4, 1.4, 3.2), MAT.steel, g, 0, 30.4, 0);
      const rotor = new THREE.Group(); rotor.position.set(0, 30.4, 1.8); g.add(rotor);
      mesh(VX.sphere(0.8, 10, 8), MAT.steel, rotor);
      for (let k = 0; k < 3; k++) mesh(bladeGeo, MAT.steel, rotor).rotation.z = (k / 3) * Math.PI * 2;
      const sp = rand(0.9, 1.3), ph = rand(0, 6);
      animated.push(() => { rotor.rotation.z = -time * sp + ph; });
      placeGroup(g, x, z, Math.atan2(p.nx, p.nz), Math.max(groundY(x, z), 0) - 0.5);
    }
  }

  // 安平古堡: brick bastion with the white lookout tower
  {
    const p = shore(spotGeo('anping'), 16), g = new THREE.Group();
    plinth(g, 15, 6);
    mesh(new THREE.BoxGeometry(24, 5, 24), MAT.brick, g, 0, 2.5, 0);
    for (let i = -5; i <= 5; i++) for (const s of [-1, 1]) {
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
    const p = shore(spotGeo('qigu'), 12), g = new THREE.Group();
    const cone = (r, h, x, z) => { const c = VX.cone(r, h, 14, 3); const a = c.attributes.position; for (let i = 0; i < a.count; i++) if (a.getY(i) < h / 2 - 0.1) { a.setX(i, a.getX(i) * (1 + Math.sin(i * 1.7) * 0.06)); a.setZ(i, a.getZ(i) * (1 + Math.cos(i * 2.3) * 0.06)); } c.computeVertexNormals(); mesh(c, MAT.salt, g, x, h / 2, z); };
    cone(17, 15, 0, 0); cone(9, 7, -20, 8); cone(7, 5, 14, -14);
    const pan = new ToonMat({ color: '#cfe8ef', roughness: 0.15, metalness: 0.1 });
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) mesh(new THREE.BoxGeometry(9, 0.3, 7), pan, g, -30 + i * 10.5, 0.2, 18 + j * 8.5);
    placeGroup(g, p.x, p.z, yawTo(p.nx, p.nz));
  }

  // 淡水: white cable-stayed footbridge over the river mouth
  {
    const p = shore(spotGeo('tamsui'), -4), g = new THREE.Group();
    mesh(new THREE.BoxGeometry(0.8, 1.2, 50), MAT.steel, g, 0, 5, 0);
    mesh(new THREE.BoxGeometry(4, 0.5, 50), MAT.white, g, 0, 4.6, 0);
    for (const z of [-24, 24]) mesh(VX.cyl(1, 1.3, 7, 8), MAT.concrete, g, 0, 1, z);
    const mast = mesh(VX.cyl(0.5, 0.9, 30, 10), MAT.white, g, 0, 17, -14); mast.rotation.x = -0.32;
    const topP = new THREE.Vector3(0, 31, -9.3);
    for (const z of [-22, -16, -4, 4, 12, 20]) {
      const a = new THREE.Vector3(0, 5.2, z), d = topP.clone().sub(a), L = d.length();
      const c = mesh(VX.cyl(0.08, 0.08, L, 4), MAT.steel, g, 0, 0, 0);
      c.position.copy(a).addScaledVector(d, 0.5); c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    }
    placeGroup(g, p.x, p.z, Math.atan2(-p.nz, p.nx) + Math.PI / 2, 0);
  }

  // 澎湖跨海大橋: 白沙 ↔ 西嶼, with a raised navigation span in the middle
  {
    const A = islandByName('白沙'), Bi = islandByName('西嶼');
    let dx = Bi.x - A.x, dz = Bi.z - A.z; const D = Math.hypot(dx, dz); dx /= D; dz /= D;
    const a = { x: A.x + dx * A.r * 0.8, z: A.z + dz * A.r * 0.8 }, b = { x: Bi.x - dx * Bi.r * 0.8, z: Bi.z - dz * Bi.r * 0.8 };
    const L = Math.hypot(b.x - a.x, b.z - a.z), g = new THREE.Group();
    const N = 28, Y = (t) => 5 + 22 * Math.pow(Math.sin(Math.PI * t), 4);
    for (let i = 0; i < N; i++) {
      const t0 = i / N, t1 = (i + 1) / N, y0 = Y(t0), y1 = Y(t1), seg = Math.hypot(L / N, y1 - y0);
      const d = mesh(new THREE.BoxGeometry(seg + 0.3, 0.8, 4.2), MAT.concrete, g, (t0 + t1) / 2 * L, (y0 + y1) / 2, 0);
      d.rotation.z = Math.atan2(y1 - y0, L / N);
      for (const s of [-1, 1]) mesh(new THREE.BoxGeometry(seg + 0.3, 0.7, 0.2), MAT.coral, g, (t0 + t1) / 2 * L, (y0 + y1) / 2 + 0.7, s * 2).rotation.z = d.rotation.z;
      if (y0 < 9) mesh(VX.cyl(0.7, 0.9, y0 + 4, 8), MAT.concrete, g, t0 * L, (y0 - 4) / 2, 0);
    }
    placeGroup(g, a.x, a.z, yawTo(dx, dz), 0);
  }

  // 小琉球: 花瓶岩 (vase rock) just offshore
  {
    const is = islandByName('小琉球'), g = new THREE.Group();
    const prof = [[0, -6], [3.2, -6], [2.2, 0], [1.5, 3], [2.4, 6], [4.4, 9], [4.8, 10.5], [3.6, 11.6], [0, 12]].map(([r, y]) => new THREE.Vector2(r, y));
    mesh(VX.lathe(prof, 9), MAT.rock, g);
    mesh(VX.sphere(4, 9, 6, 0, Math.PI * 2, 0, Math.PI / 2), MAT.grass, g, 0, 11.2, 0).scale.y = 0.5;
    placeGroup(g, is.x + is.r * 0.95, is.z - is.r * 0.75, 0, 0);
  }

  // 野柳: mushroom (hoodoo) rocks and the Queen's Head
  {
    const p = shore(spotGeo('yehliu'), -3), g = new THREE.Group();
    mesh(VX.cyl(16, 19, 3, 10), MAT.sandstone, g, 0, 0, 0);
    [[-8, -6, 4.5], [-2, 5, 5.5], [6, -4, 4], [9, 7, 3.5], [-10, 6, 3]].forEach(([x, z, h]) => {
      mesh(VX.cyl(0.9, 1.4, h, 7), MAT.sandstone, g, x, 1.5 + h / 2, z);
      mesh(VX.sphere(2.4, 8, 6), MAT.sandstone, g, x, 1.5 + h + 0.8, z).scale.set(1, 0.65, 1);
    });
    const neck = mesh(VX.cyl(0.7, 1.6, 7, 7), MAT.sandstone, g, 2, 5, -10); neck.rotation.z = 0.15;
    const head = mesh(VX.sphere(2, 8, 6), MAT.sandstone, g, 2.8, 9.4, -10); head.scale.set(1.5, 1.1, 1);
    placeGroup(g, p.x, p.z, rand(0, 6), 0.3);
  }

  // 蘭嶼: Tao plank boats pulled up on the beach
  {
    const is = islandByName('蘭嶼');
    const hull = VX.sphere(1, 12, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2); hull.scale(1.3, 1.1, 5);
    const redM = LMM('#b3261e'), blackM = LMM('#1b1b1b');
    for (let k = 0; k < 3; k++) {
      const a = Math.PI * 0.9 + k * 0.16, R = islandR(is, a) * 0.98;
      const x = is.x + Math.cos(a) * R, z = is.z + Math.sin(a) * R, g = new THREE.Group();
      mesh(hull, MAT.white, g, 0, 1.1, 0);
      for (const s of [-1, 1]) {
        mesh(new THREE.BoxGeometry(0.12, 0.35, 8), redM, g, s * 1.3, 0.75, 0);
        mesh(new THREE.BoxGeometry(0.12, 0.2, 8), blackM, g, s * 1.32, 0.45, 0);
        const prow = mesh(new THREE.BoxGeometry(0.3, 3.2, 0.8), MAT.white, g, 0, 2, s * 4.8); prow.rotation.x = s * 0.35;
      }
      g.scale.setScalar(1.8);
      placeGroup(g, x, z, a, groundY(x, z) + 0.2);
    }
  }

  // 和平島: tofu-block rock platform; 石梯坪: wave-cut terraces; 貓鼻頭: the crouching-cat rock
  {
    const p = shore(spotGeo('heping'), -3), g = new THREE.Group();
    for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) mesh(new THREE.BoxGeometry(3.6, 1.2 + rng() * 0.6, 3.6), MAT.rock, g, (i - 2.5) * 4.2, 0.3, (j - 1.5) * 4.2);
    placeGroup(g, p.x, p.z, rand(0, 6), 0.2);
  }
  {
    const p = shore(spotGeo('shitiping'), -2), g = new THREE.Group();
    [[16, 1.6, 0], [11, 3, 3], [6, 4.4, 5]].forEach(([r, y, o]) => mesh(VX.cyl(r, r + 1, 1.6, 7), MAT.rock, g, o, y - 0.6, -o));
    placeGroup(g, p.x, p.z, rand(0, 6), 0);
  }
  {
    const p = shore(spotGeo('maobitou'), -6), g = new THREE.Group();
    const body = mesh(VX.blob(7, 1), MAT.rockD, g, 0, 2, 0); body.scale.set(1.3, 0.8, 1);
    mesh(VX.blob(3.6, 0), MAT.rockD, g, 7, 6.5, 0);
    for (const s of [-1, 1]) mesh(VX.cone(1.1, 2.6, 4), MAT.rockD, g, 7.6, 10, s * 1.6);
    placeGroup(g, p.x, p.z, yawTo(-p.nz, p.nx), 0);
  }
}

// towns: instanced houses with tiled roofs, clustered around coastal cities
const towns = [];
{
  const CITIES = [
    [121.74, 25.13, 80, 2.2], [121.44, 25.17, 55, 1.6], [120.97, 24.80, 40, 1.4], [120.56, 24.25, 45, 1.3],
    [120.22, 23.00, 80, 1.6], [120.30, 22.63, 100, 2.4], [120.75, 22.00, 30, 1], [121.14, 22.76, 50, 1.3],
    [121.60, 23.98, 60, 1.4], [121.80, 24.86, 40, 1.1], [121.86, 24.59, 25, 1], [121.37, 23.10, 20, 0.8],
    [119.57, 23.56, 40, 1], [120.37, 22.34, 16, 0.7], [121.48, 22.66, 12, 0.6], [121.56, 22.06, 10, 0.6], [120.27, 22.60, 22, 1],
  ];
  const WALLS = ['#f4efe4', '#ebdcc3', '#f8f5ee', '#dfe7ea', '#efe0c6', '#f1d7c4', '#e4ebe0'].map((h) => new THREE.Color(h));
  const ROOFS = ['#b8432f', '#c96a3b', '#3f6f8f', '#8d4b3a', '#5e7f62', '#9aa1a8'].map((h) => new THREE.Color(h));
  const houses = [], taken = new Set();
  for (const [lon, lat, n, tall] of CITIES) {
    const c = geo(lon, lat);
    for (let k = 0, tries = 0; k < n && tries < n * 30; tries++) {
      const a = rand(0, Math.PI * 2), d = Math.sqrt(rng()) * 32 * Math.sqrt(n / 30);
      const [i, j] = cellOf(c.x + Math.cos(a) * d, c.z + Math.sin(a) * d), key = i * 100003 + j;
      const { x, z } = cellCenter(i, j), y = voxTop(i, j);
      if (taken.has(key) || y === null || y > 30) continue;
      const sd = coastSD(x, z);
      if (sd < 5 || sd > 70) continue;
      const floors = rng() < 0.18 * tall ? Math.round(rand(2, 4) * (0.6 + 0.4 * tall)) : 1;
      taken.add(key);
      houses.push({ x, z, y, w: rng() < 0.5 ? 5 : 4, d: rng() < 0.5 ? 5 : 4, h: floors * 3.6, flat: floors > 1 });
      k++;
    }
  }
  // merged block houses: window-textured walls (uv repeats per storey) and stepped slab roofs
  const wallG = [], roofG = [], col = new THREE.Color();
  const tintGeo = (g, c) => { const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let k = 0; k < n; k++) a.set([c.r, c.g, c.b], k * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
  houses.forEach((h, k) => {
    const g = new THREE.BoxGeometry(h.w, h.h, h.d), uv = g.attributes.uv;
    for (let q = 0; q < uv.count; q++) {
      const face = Math.floor(q / 4);
      if (face === 2 || face === 3) uv.setXY(q, 0.1, 0.1); // top / bottom: plain plaster
      else uv.setY(q, uv.getY(q) * (h.h / 3.6));
    }
    g.translate(h.x, h.y + h.h / 2, h.z);
    wallG.push(tintGeo(g, WALLS[k % WALLS.length]));
    col.copy(ROOFS[Math.floor(rng() * ROOFS.length)]);
    if (h.flat) roofG.push(tintGeo(VX.box(h.w + 0.4, 0.5, h.d + 0.4, h.x, h.y + h.h + 0.25, h.z), col));
    else {
      const alongX = h.w >= h.d;
      for (let st = 0; st < 3; st++) {
        const f = 1 - st * 0.34, w = alongX ? h.w + 0.6 : (h.w + 0.6) * f, d = alongX ? (h.d + 0.6) * f : h.d + 0.6;
        roofG.push(tintGeo(VX.box(w, 0.8, d, h.x, h.y + h.h + 0.4 + st * 0.8, h.z), col));
      }
    }
  });
  const wallMat = new BlockMat({ map: BT.wall, vertexColors: true, emissive: '#ffc070', emissiveMap: BT.wallGlow, emissiveIntensity: 0 });
  const roofMat = new BlockMat({ map: BT.roof, vertexColors: true });
  if (houses.length) {
    const walls = new THREE.Mesh(mergeGeometries(wallG), wallMat), roofs = new THREE.Mesh(mergeGeometries(roofG), roofMat);
    walls.castShadow = roofs.castShadow = true; walls.receiveShadow = roofs.receiveShadow = true;
    scene.add(walls, roofs);
  }
  towns.push(wallMat);
}

// trees: block trees (log trunk + leaf cubes), one per cell, on Taiwan and the islands
{
  const trunkG = [], leafG = [], pineG = [], used = new Set();
  const GREENS = ['#ffffff', '#e6f2dc', '#d4e8c4', '#f0f7e6'].map((h) => new THREE.Color(h));
  const tint = (g, c) => { const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let k = 0; k < n; k++) a.set([c.r, c.g, c.b], k * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
  let count = 0;
  for (const cell of landCells) {
    if (count > 7000 || cell.kind !== 'grass' || cell.top < 2 || cell.top > 112) continue;
    const { x, z } = cellCenter(cell.i, cell.j);
    const clump = Math.sin(x * 0.045 + z * 0.02) * Math.sin(z * 0.05 - x * 0.015);
    const dens = cell.top > 40 ? 0.5 : clump > 0.1 ? 0.35 : 0.06;
    if (rng() > dens || coastSD(x, z) < 8 || used.has(cell.i * 100003 + cell.j)) continue;
    used.add(cell.i * 100003 + cell.j); count++;
    const ox = rand(-1, 1), oz = rand(-1, 1), y = cell.top, c = GREENS[Math.floor(rng() * GREENS.length)];
    if (cell.top > 55 || rng() < 0.2) {
      // spruce-like: tall log, three shrinking leaf slabs
      const L = 6 + Math.floor(rng() * 3);
      trunkG.push(VX.box(1, L, 1, x + ox, y + L / 2, z + oz));
      [[4.2, 2, 0.4], [3, 2, 0.62], [1.8, 1.6, 0.85]].forEach(([w, hh, f]) => pineG.push(tint(VX.box(w, hh, w, x + ox, y + L * f + hh / 2, z + oz), c)));
    } else {
      const L = 4 + Math.floor(rng() * 2);
      trunkG.push(VX.box(1, L, 1, x + ox, y + L / 2, z + oz));
      leafG.push(tint(VX.box(5, 2, 5, x + ox, y + L - 0.5, z + oz), c));
      leafG.push(tint(VX.box(3, 1.5, 3, x + ox, y + L + 1.25, z + oz), c));
    }
  }
  const add = (gs, map, color) => { if (!gs.length) return; const m = new THREE.Mesh(mergeGeometries(gs), new BlockMat({ map, vertexColors: color })); m.castShadow = m.receiveShadow = true; scene.add(m); };
  add(trunkG, BT.log, false); add(leafG, BT.leaves, true); add(pineG, BT.pine, true);
}

// ---------- ships: sightseeing cruise ship / battleship Yamato ----------
const ship = new THREE.Group();
function buildCruise(ship, parts) {
  const M = (color, extra = {}) => new ToonMat({ color, roughness: 0.5, metalness: 0, ...extra });
  const white = M('#f3f5f7'), whiteD = M('#dfe4e8'), navy = M('#1d3557', { roughness: 0.7 }), teal = M('#18a3a8');
  const glass = M('#22344a', { roughness: 0.2, emissive: '#ffcf80', emissiveIntensity: 0.12 });
  const wood = M('#c9a77a', { roughness: 0.85 }), orange = M('#ff8a3d'), dark = M('#2a2e33');
  const add = (geo, mat, x, y, z, parent = ship) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m; };
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const cyl = (rt, rb, h) => VX.cyl(rt, rb, h);

  const outline = new THREE.Shape();
  outline.moveTo(0, 36);
  outline.quadraticCurveTo(4.2, 26, 5.3, 12);
  outline.lineTo(5.4, -20);
  outline.quadraticCurveTo(5.3, -33, 3.2, -35.5);
  outline.lineTo(-3.2, -35.5);
  outline.quadraticCurveTo(-5.3, -33, -5.4, -20);
  outline.lineTo(-5.3, 12);
  outline.quadraticCurveTo(-4.2, 26, 0, 36);
  const sheer = (z) => (z > 10 ? Math.pow((z - 10) / 26, 2) * 1.8 : 0);
  // blocky hull: slices of boxes along the keel
  add(slabHull(outline, -0.1, 3.0, { scaleX: 0.85 }), navy, 0, 0, 0);            // below the waterline
  add(slabHull(outline, 2.6, 0.5, { scaleX: 1.01 }), teal, 0, 0, 0);             // teal stripe
  add(slabHull(outline, 2.9, 1.6, { sheer }), white, 0, 0, 0);                    // topsides
  add(slabHull(outline, 4.5, 0.2, { scaleX: 0.95, sheer, ride: true }), wood, 0, 0.02, 0);   // open deck
  // stacked passenger decks with window bands
  const deck = (w, h, d, y, z, win = true) => {
    add(box(w, h, d), white, 0, y, z);
    if (win) add(box(w + 0.06, h * 0.38, d - 1.2), glass, 0, y + h * 0.08, z);
    add(box(w + 0.6, 0.18, d + 0.6), whiteD, 0, y + h / 2 + 0.09, z); // overhang
  };
  deck(10, 3, 48, 6.3, -5);
  deck(9, 2.8, 40, 9.2, -7);
  deck(7.6, 2.6, 28, 11.9, -5);
  // bridge with wraparound windows
  add(box(10.4, 2.4, 5), white, 0, 14.4, 6.5);
  add(box(10.46, 1.0, 5.06), glass, 0, 14.6, 6.5);
  add(box(10.8, 0.2, 5.6), whiteD, 0, 15.7, 6.5);
  // mast + radar + pennant
  add(cyl(0.12, 0.16, 7, 6), dark, 0, 19.2, 5.5);
  const radar = add(box(3.2, 0.25, 0.5), dark, 0, 18.2, 5.5); parts.radar = radar;
  // funnel (company-free teal/white livery)
  const funnel = add(cyl(1.6, 2.1, 5.5, 18), teal, 0, 15.8, -14);
  funnel.scale.set(0.75, 1, 1.3); funnel.rotation.x = -0.18;
  const fband = add(cyl(1.65, 1.75, 1.0, 18), white, 0, 16.5, -14.2); fband.scale.set(0.76, 1, 1.31); fband.rotation.x = -0.18;
  parts.funnelTop = new THREE.Object3D(); parts.funnelTop.position.set(0, 18.8, -14.6); ship.add(parts.funnelTop);
  // lifeboats
  for (const sx of [-1, 1]) for (const z of [-16, -6, 4]) {
    const b = add(VX.capsule(0.75, 3.2, 3, 8), orange, sx * 4.9, 11.4, z);
    b.rotation.x = Math.PI / 2;
  }
  // sun deck at the stern: pool + parasols
  add(box(5, 0.12, 6), M('#4fc3e8', { roughness: 0.1, emissive: '#1a6f8a', emissiveIntensity: 0.3 }), 0, 4.88, -27);
  ['#ff5a5f', '#ffcf4a', '#3ddc97', '#4ea8ff'].forEach((c, i) => {
    const x = (i % 2 ? 1 : -1) * 3.6, z = -23 - Math.floor(i / 2) * 7;
    add(cyl(0.05, 0.05, 2.2, 5), dark, x, 5.9, z);
    add(VX.cone(1.4, 0.6, 10), M(c), x, 7.1, z);
  });
  // railings
  for (const sx of [-1, 1]) add(box(0.08, 0.6, 62), whiteD, sx * 5.0, 5.15, -2);
  // pennant (plain colours, no emblem)
  {
    const fg = new THREE.PlaneGeometry(2.6, 1.2, 8, 1); fg.translate(-1.3, 0, 0);
    const p = fg.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) * (0.2 + 0.8 * (1 + p.getX(i) / 2.6)));
    const flag = new THREE.Mesh(fg, M('#18a3a8', { side: THREE.DoubleSide, roughness: 0.9 }));
    flag.position.set(0, 22.2, 5.5); flag.rotation.y = Math.PI / 2;
    ship.add(flag); parts.flag = flag;
  }
  // fireworks launch rack on the foredeck
  add(box(3, 0.8, 2), dark, 0, 5.2, 24);
  parts.launcher = new THREE.Object3D(); parts.launcher.position.set(0, 6, 24); ship.add(parts.launcher);
  // nav lights + searchlight
  const navMat = (c) => new THREE.SpriteMaterial({ map: softTex, color: c, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 });
  parts.navGlow = [navMat('#ff4040'), navMat('#40ff80'), navMat('#ffffff')];
  [[5.4, 14.5, 6.5], [-5.4, 14.5, 6.5], [0, 22.8, 5.5]].forEach((p, i) => { const s = new THREE.Sprite(parts.navGlow[i]); s.scale.setScalar(3); s.position.set(...p); ship.add(s); });
  const spot = new THREE.SpotLight(0xfff1d0, 0, 500, 0.28, 0.5, 1.0);
  spot.position.set(0, 15.8, 9.2); spot.target.position.set(0, -6, 120);
  ship.add(spot, spot.target); parts.searchlight = spot;
  parts.bridgeCam = new THREE.Vector3(0, 16.2, 9.4);
}
// Yamato as a sightseeing ship: no ensign, the guns fire fireworks
function buildYamato(ship, parts) {
  const M = (color, extra = {}) => new ToonMat({ color, roughness: 0.55, metalness: 0, ...extra });
  const gray = M('#8e979f'), grayD = M('#737b83'), grayL = M('#a4acb3');
  const deckM = M('#a68b5f', { roughness: 0.9, metalness: 0 });
  const redM = M('#7d2b23', { roughness: 0.8 });
  const black = M('#1b1e22', { roughness: 0.7 });
  const add = (geo, mat, x, y, z, parent = ship) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m; };
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const cyl = (rt, rb, h) => VX.cyl(rt, rb, h);

  // planform — Yamato's wide beam and long, flared bow
  const outline = new THREE.Shape();
  outline.moveTo(0, 36);
  outline.quadraticCurveTo(3.6, 27, 5.0, 14);
  outline.lineTo(5.4, 2);
  outline.lineTo(5.2, -16);
  outline.quadraticCurveTo(4.9, -30, 2.6, -35);
  outline.quadraticCurveTo(0, -36.6, -2.6, -35);
  outline.quadraticCurveTo(-4.9, -30, -5.2, -16);
  outline.lineTo(-5.4, 2);
  outline.lineTo(-5.0, 14);
  outline.quadraticCurveTo(-3.6, 27, 0, 36);
  const sheer = (z) => (z > 6 ? Math.pow((z - 6) / 30, 2) * 2.6 : 0) + (z < -24 ? -0.6 * ((-24 - z) / 12) : 0);

  // blocky hull: slices of boxes along the keel
  add(slabHull(outline, 0, 4.6, { sheer }), gray, 0, 0, 0);                     // upper hull with bow sheer
  add(slabHull(outline, -3.8, 3.85, { scaleX: 0.78 }), redM, 0, 0, 0);          // anti-fouling red
  add(slabHull(outline, 4.5, 0.15, { scaleX: 0.96, sheer, ride: true }), deckM, 0, 0.02, 0); // teak deck
  // breakwater + anchor chain area
  add(box(7.2, 0.8, 0.3), gray, 0, 5.2 + sheer(24), 24);

  // 46cm triple turrets — refitted as fireworks launchers
  function turret(z, y, base, scale = 1, main = true) {
    const grp = new THREE.Group(); grp.position.set(0, y, z); ship.add(grp);
    const s = scale;
    add(cyl(3.3 * s, 3.4 * s, (y - 4.6) + 0.9, 20), grayD, 0, -((y - 4.6) + 0.9) / 2 + 0.45, 0, grp);
    const yawG = new THREE.Group(); yawG.rotation.y = base; grp.add(yawG);
    // turret house with sloped front
    const shape = new THREE.Shape();
    shape.moveTo(-3.6 * s, 0); shape.lineTo(3.0 * s, 0); shape.lineTo(3.9 * s, 1.0 * s); shape.lineTo(3.9 * s, 1.5 * s); shape.lineTo(2.0 * s, 2.5 * s); shape.lineTo(-3.6 * s, 2.5 * s); shape.closePath();
    const hg = new THREE.ExtrudeGeometry(shape, { depth: 5.8 * s, bevelEnabled: true, bevelThickness: 0.12, bevelSize: 0.12, bevelSegments: 1 });
    hg.translate(0, 0, -2.9 * s); hg.rotateY(-Math.PI / 2);
    add(hg, gray, 0, 0.5, 0, yawG);
    if (main) add(box(7.5 * s, 0.35, 0.8), grayL, 0, 2.6 * s + 0.6, -2.4 * s, yawG); // rangefinder arms
    const pitch = new THREE.Group(); pitch.position.set(0, 1.3 * s + 0.5, 3.2 * s); yawG.add(pitch);
    const bl = main ? 11 : 6;
    const bgeo = VX.cyl(0.2 * s + 0.04, 0.34 * s + 0.04, bl, 10); bgeo.rotateX(Math.PI / 2); bgeo.translate(0, 0, bl / 2);
    const muzzles = [];
    for (const bx of [-1.6, 0, 1.6]) {
      add(bgeo, grayD, bx * s, 0, 0, pitch);
      const mz = new THREE.Object3D(); mz.position.set(bx * s, 0, bl + 0.3); pitch.add(mz); muzzles.push(mz);
    }
    const t = { grp, yawG, pitch, base, yaw: 0, elev: 0.05, main, muzzles };
    parts.turrets.push(t);
    return t;
  }
  turret(19.5, 4.6 + sheer(19.5) * 0.9, 0);
  turret(11.5, 7.0, 0);
  turret(-20.5, 4.6, Math.PI);
  turret(4.8, 9.6, 0, 0.55, false);
  turret(-13.8, 8.4, Math.PI, 0.55, false);

  // central superstructure
  add(box(9.5, 3.6, 26), gray, 0, 6.4, -4);
  add(box(8, 1.0, 22), grayL, 0, 8.6, -4.5);
  // AA platforms + guns along the sides
  for (const sx of [-1, 1]) {
    add(box(2.2, 0.4, 24), grayL, sx * 5.3, 8.4, -4.5);
    for (let z = -15; z <= 6; z += 3) {
      const tub = add(cyl(0.6, 0.7, 0.6, 8), grayD, sx * 5.6, 8.9, z);
      for (const bz of [-0.18, 0.18]) {
        const b = add(cyl(0.05, 0.06, 1.6, 5), black, sx * 5.6 + bz, 9.5, z + 0.5, ship);
        b.rotation.x = Math.PI / 2 - 0.6;
      }
      void tub;
    }
    // 12.7cm twin AA mounts
    for (const z of [-9, -3, 3]) {
      const m = add(box(1.6, 1.0, 1.8), gray, sx * 4.6, 9.6, z);
      for (const bz of [-0.3, 0.3]) { const b = add(cyl(0.08, 0.1, 2.2, 6), grayD, sx * 4.6 + bz, 9.9, z + 1.6); b.rotation.x = Math.PI / 2 - 0.25; }
      void m;
    }
  }
  // pagoda tower
  add(box(6.2, 3.0, 6.0), gray, 0, 10.6, 2.4);
  add(box(5.0, 3.0, 4.6), gray, 0, 13.6, 2.6);
  add(box(4.0, 2.6, 3.8), grayL, 0, 16.4, 2.8);
  add(box(4.6, 1.5, 3.2), gray, 0, 18.4, 3.0);
  add(box(4.65, 0.45, 3.25), black, 0, 18.6, 3.0); // bridge windows
  add(box(3.0, 1.4, 2.4), gray, 0, 19.9, 2.6);
  add(box(10.5, 0.8, 1.0), grayL, 0, 21.0, 2.4); // 15m rangefinder
  add(cyl(1.3, 1.4, 1.4, 12), gray, 0, 21.0, 2.4);
  add(cyl(0.12, 0.18, 6, 6), black, 0, 24.5, 1.8); // mast
  add(box(3.4, 0.08, 0.08), black, 0, 25.6, 1.8);
  // funnel, raked aft
  const funnel = add(cyl(1.7, 2.3, 8.5, 18), gray, 0, 12.0, -5.6);
  funnel.scale.set(0.82, 1, 1); funnel.rotation.x = -0.32;
  const cap = add(cyl(1.75, 1.75, 0.6, 18), black, 0, 16.0, -7.0);
  cap.scale.set(0.82, 1, 1); cap.rotation.x = -0.32;
  parts.funnelTop = new THREE.Object3D(); parts.funnelTop.position.set(0, 16.6, -7.3); ship.add(parts.funnelTop);
  // aft tripod mast + secondary bridge
  add(box(4.2, 2.2, 4), gray, 0, 9.6, -16.4);
  add(cyl(0.18, 0.28, 13, 6), black, 0, 15.0, -11.5);
  for (const sx of [-1, 1]) { const leg = add(cyl(0.1, 0.16, 11, 6), black, sx * 1.4, 13.4, -12.6); leg.rotation.z = sx * 0.13; leg.rotation.x = 0.1; }
  add(box(4.2, 0.08, 0.08), black, 0, 19.5, -11.5);
  // ship's boats
  for (const sx of [-1, 1]) {
    const b = add(VX.capsule(0.6, 3.0, 3, 8), M('#e8e6de'), sx * 3.6, 9.4, -9.5);
    b.rotation.x = Math.PI / 2;
  }
  // stern: catapults + crane
  for (const sx of [-1, 1]) {
    const cat = add(box(0.6, 0.35, 9), black, sx * 2.8, 4.7, -31);
    cat.rotation.y = sx * 0.35;
  }
  const crane = add(cyl(0.18, 0.25, 6.5, 6), black, 0, 7.6, -33.4); crane.rotation.x = 0.5;
  // small floatplane on the catapult
  {
    const pl = new THREE.Group(); pl.position.set(2.8, 5.4, -31); pl.rotation.y = 0.35; ship.add(pl);
    const pm = M('#6a8a5a');
    add(VX.capsule(0.35, 2.4, 3, 8), pm, 0, 0.3, 0, pl).rotation.x = Math.PI / 2;
    add(box(5.6, 0.08, 0.9), pm, 0, 0.55, 0.2, pl);
    add(box(0.25, 0.5, 2.6), M('#d0d0c8'), 0, -0.3, 0.2, pl);
  }
  // plain pennant at the stern (no national ensign)
  {
    add(cyl(0.06, 0.08, 4.5, 6), black, 0, 6.6, -35.6);
    const fg = new THREE.PlaneGeometry(2.6, 1.2, 8, 1); fg.translate(-1.3, 0, 0);
    const p = fg.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) * (0.2 + 0.8 * (1 + p.getX(i) / 2.6)));
    const flag = new THREE.Mesh(fg, M('#18a3a8', { side: THREE.DoubleSide, roughness: 0.9 }));
    flag.position.set(0, 8.1, -35.6); flag.rotation.y = Math.PI / 2;
    ship.add(flag); parts.flag = flag;
  }
  // nav lights + searchlight
  const navMat = (c) => new THREE.SpriteMaterial({ map: softTex, color: c, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 });
  parts.navGlow = [navMat('#ff4040'), navMat('#40ff80'), navMat('#ffffff')];
  [[5.2, 9.0, 3.5], [-5.2, 9.0, 3.5], [0, 26.0, 1.8]].forEach((p, i) => { const s = new THREE.Sprite(parts.navGlow[i]); s.scale.setScalar(3); s.position.set(...p); ship.add(s); });
  const spot = new THREE.SpotLight(0xfff1d0, 0, 500, 0.28, 0.5, 1.0);
  spot.position.set(0, 17.2, 5.2); spot.target.position.set(0, -6, 120);
  ship.add(spot, spot.target); parts.searchlight = spot;
  parts.bridgeCam = new THREE.Vector3(0, 19.6, 4.9);
}
const SHIPS = {};
for (const [kind, build, name] of [['cruise', buildCruise, '觀光遊輪'], ['yamato', buildYamato, '戰艦大和']]) {
  const g = new THREE.Group(), p = { turrets: [] };
  build(g, p);
  ship.add(g);
  SHIPS[kind] = { g, parts: p, name };
}
let shipKind = 'cruise', parts = SHIPS.cruise.parts;
function setShip(kind, announce = false) {
  if (!SHIPS[kind]) kind = 'cruise';
  shipKind = kind; parts = SHIPS[kind].parts;
  for (const k in SHIPS) SHIPS[k].g.visible = k === kind;
  store.set('tb_ship', kind);
  document.querySelectorAll('[data-ship]').forEach((b) => b.classList.toggle('on', b.dataset.ship === kind));
  if (announce) toast(`換搭 ${SHIPS[kind].name}`, kind === 'yamato' ? '主砲改裝成煙火發射器，一樣是來觀光的' : '悠閒的白色觀光遊輪', 'cyan', 1800);
}
ship.rotation.order = 'YXZ';
scene.add(ship);

// aim reticle on the water
const reticle = new THREE.Mesh(
  (() => { const g = new THREE.RingGeometry(7, 9, 40); g.rotateX(-Math.PI / 2); return g; })(),
  new THREE.MeshBasicMaterial({ color: '#ffd166', transparent: true, opacity: 0.85, depthWrite: false, fog: false })
);
const reticleIn = new THREE.Mesh(
  (() => { const g = new THREE.RingGeometry(0.8, 1.8, 20); g.rotateX(-Math.PI / 2); return g; })(),
  reticle.material
);
reticle.add(reticleIn);
scene.add(reticle);

// arrow pointing at the next stop
const arrow = new THREE.Mesh(
  (() => { const g = new THREE.ConeGeometry(2.2, 6, 4); g.rotateX(Math.PI / 2); return g; })(),
  new THREE.MeshBasicMaterial({ color: '#ff7a59', transparent: true, opacity: 0.9, fog: false })
);
scene.add(arrow);


// ---------- particles: wake (instanced foam decals) ----------
const WAKE_N = 1100;
const wakeMesh = new THREE.InstancedMesh(
  (() => { const g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2); return g; })(),
  (() => {
    // instance colour r = opacity, g = brightness (so overlapping decals settle at white, never blow out)
    const m = new THREE.MeshBasicMaterial({ map: foamTex, transparent: true, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2 });
    m.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', `
        #include <color_fragment>
        #if defined( USE_INSTANCING_COLOR ) || defined( USE_COLOR )
          diffuseColor = vec4(vec3(0.93, 0.96, 1.0) * vColor.g, sampledDiffuseColor.a * vColor.r);
        #endif`);
    };
    return m;
  })(),
  WAKE_N
);
wakeMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
wakeMesh.frustumCulled = false;
const wake = [];
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _c = new THREE.Color(), _up = new THREE.Vector3(0, 1, 0);
for (let i = 0; i < WAKE_N; i++) {
  wake.push({ x: 0, z: 0, vx: 0, vz: 0, age: 1e10, life: 1, s0: 1, grow: 1, a: 0, rot: 0 });
  wakeMesh.setMatrixAt(i, _m.makeScale(0, 0, 0));
  wakeMesh.setColorAt(i, _c.setRGB(0, 0, 0));
}
scene.add(wakeMesh);
let wakeIdx = 0;
function spawnWake(x, z, vx, vz, s0, grow, life, a) {
  const w = wake[wakeIdx]; wakeIdx = (wakeIdx + 1) % WAKE_N;
  w.x = x; w.z = z; w.vx = vx; w.vz = vz; w.age = 0; w.life = life; w.s0 = s0; w.grow = grow; w.a = a; w.rot = rng() * 6.28;
}

// ---------- particles: spray (points) ----------
const SPRAY_N = 3200;
const sprayPos = new Float32Array(SPRAY_N * 3), sprayCol = new Float32Array(SPRAY_N * 3);
const sprayGeo = new THREE.BufferGeometry();
sprayGeo.setAttribute('position', new THREE.BufferAttribute(sprayPos, 3).setUsage(THREE.DynamicDrawUsage));
sprayGeo.setAttribute('color', new THREE.BufferAttribute(sprayCol, 3).setUsage(THREE.DynamicDrawUsage));
const spray = new THREE.Points(sprayGeo, new THREE.PointsMaterial({ size: 1.8, map: softTex, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true }));
spray.frustumCulled = false;
scene.add(spray);
const sprayP = [];
for (let i = 0; i < SPRAY_N; i++) sprayP.push({ x: 0, y: -999, z: 0, vx: 0, vy: 0, vz: 0, age: 1, life: 1, r: 1, g: 1, b: 1, drag: 0 });
let sprayIdx = 0;
function spawnSpray(x, y, z, vx, vy, vz, life = 1, r = 0.9, g = 0.95, b = 1, drag = 0) {
  const p = sprayP[sprayIdx]; sprayIdx = (sprayIdx + 1) % SPRAY_N;
  p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz; p.age = 0; p.life = life; p.r = r; p.g = g; p.b = b; p.drag = drag;
}
function splashBurst(x, z, n, power, ring = 5) {
  const y = waterHeight(x, z);
  for (let i = 0; i < n; i++) {
    const a = rand(0, Math.PI * 2), s = rand(0.3, 1) * power;
    spawnSpray(x + rand(-1.5, 1.5), y + 0.3, z + rand(-1.5, 1.5), Math.cos(a) * s * 0.5, rand(0.6, 1.2) * power, Math.sin(a) * s * 0.5, rand(0.8, 1.6));
  }
  for (let i = 0; i < ring; i++) spawnWake(x + rand(-3, 3), z + rand(-3, 3), rand(-2, 2), rand(-2, 2), 6, 6, 4, 0.7);
}

// ---------- smoke / fire sprites ----------
const SMOKE_N = 260;
const smoke = [];
for (let i = 0; i < SMOKE_N; i++) {
  const mat = new THREE.SpriteMaterial({ map: smokeTex, color: '#555', transparent: true, opacity: 0, depthWrite: false });
  const s = new THREE.Sprite(mat); s.visible = false; scene.add(s);
  smoke.push({ s, mat, age: 1, life: 1, vx: 0, vy: 0, vz: 0, s0: 1, grow: 1, op: 0.5, add: false });
}
let smokeIdx = 0;
function spawnSmoke(x, y, z, vx, vy, vz, s0, grow, life, op, color = '#555', additive = false) {
  const p = smoke[smokeIdx]; smokeIdx = (smokeIdx + 1) % SMOKE_N;
  p.s.position.set(x, y, z); p.vx = vx; p.vy = vy; p.vz = vz; p.s0 = s0; p.grow = grow; p.life = life; p.age = 0; p.op = op;
  p.mat.color.set(color); p.mat.blending = additive ? THREE.AdditiveBlending : THREE.NormalBlending; p.mat.rotation = rng() * 6.28;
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
for (let i = 0; i < RAIN_N; i++) rainDrops.push({ x: rand(-80, 80), y: rand(-20, 50), z: rand(-80, 80), v: rand(30, 42) });

// ---------- dolphins ----------
function makeDolphin() {
  const g = new THREE.Group();
  const mat = new ToonMat({ color: '#5f7c96', roughness: 0.35 });
  const belly = new ToonMat({ color: '#c9d6df', roughness: 0.5 });
  const body = new THREE.Mesh(VX.sphere(1, 14, 10), mat); body.scale.set(0.42, 0.42, 1.55); g.add(body);
  const bel = new THREE.Mesh(VX.sphere(1, 12, 8), belly); bel.scale.set(0.36, 0.3, 1.3); bel.position.y = -0.14; g.add(bel);
  const fin = new THREE.Mesh(VX.cone(0.22, 0.7, 4), mat); fin.position.set(0, 0.5, -0.1); fin.rotation.x = -0.5; g.add(fin);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.06, 0.35), mat); tail.position.set(0, 0, -1.6); g.add(tail);
  const snout = new THREE.Mesh(VX.cone(0.13, 0.5, 6), mat); snout.rotation.x = Math.PI / 2; snout.position.set(0, -0.08, 1.7); g.add(snout);
  g.rotation.order = 'YXZ'; g.visible = false; g.scale.setScalar(1.3);
  scene.add(g);
  return g;
}
const pod = { active: false, t: 0, x: 0, z: 0, dx: 0, dz: 1, speed: 12, members: [] };
for (let i = 0; i < 5; i++) pod.members.push({ mesh: makeDolphin(), lat: (i - 2) * 3.5, fwd: rand(-5, 5), phase: rand(0, 6), prevUp: false });
let podTimer = 8;

// ---------- gulls ----------
const gulls = [];
{
  const wingGeo = new THREE.BufferGeometry();
  wingGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.25, 1.3, 0, -0.1, 0, 0, -0.35], 3));
  wingGeo.computeVertexNormals();
  const wm = new ToonMat({ color: '#ffffff', side: THREE.DoubleSide, roughness: 0.9 });
  for (let i = 0; i < 16; i++) {
    const is = islands[i % islands.length];
    const g = new THREE.Group();
    const body = new THREE.Mesh(VX.capsule(0.12, 0.5, 2, 6), wm); body.rotation.x = Math.PI / 2; g.add(body);
    const l = new THREE.Mesh(wingGeo, wm), r = new THREE.Mesh(wingGeo, wm); r.scale.x = -1;
    g.add(l, r); g.scale.setScalar(1.5); scene.add(g);
    gulls.push({ g, l, r, cx: is.x, cz: is.z, rad: is.r + rand(10, 50), h: is.h + rand(8, 28), sp: rand(0.12, 0.3) * (rng() < 0.5 ? -1 : 1), a: rand(0, 6.28), ph: rand(0, 6) });
  }
}

// ---------- audio ----------
const sfx = {
  ctx: null, muted: store.get('tb_muted', false),
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    const c = (this.ctx = new C());
    this.master = c.createGain(); this.master.gain.value = this.muted ? 0 : 0.6; this.master.connect(c.destination);
    const comp = c.createDynamicsCompressor(); comp.connect(this.master); this.out = comp;
    // engine: low diesel rumble
    this.elp = c.createBiquadFilter(); this.elp.type = 'lowpass'; this.elp.frequency.value = 200; this.elp.Q.value = 1.5;
    this.eg = c.createGain(); this.eg.gain.value = 0;
    this.o1 = c.createOscillator(); this.o1.type = 'sawtooth';
    this.o2 = c.createOscillator(); this.o2.type = 'triangle';
    const g2 = c.createGain(); g2.gain.value = 0.6;
    this.o1.connect(this.elp); this.o2.connect(g2).connect(this.elp);
    this.elp.connect(this.eg).connect(this.out);
    this.o1.start(); this.o2.start();
    const len = c.sampleRate * 2, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noise = buf;
    const mkLoop = (type, f, gain) => {
      const s = c.createBufferSource(); s.buffer = buf; s.loop = true;
      const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f;
      const g = c.createGain(); g.gain.value = gain;
      s.connect(fl).connect(g).connect(this.out); s.start();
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
    const c = this.ctx, t = c.currentTime + delay;
    const s = c.createBufferSource(); s.buffer = this.noise;
    const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = freq;
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(fl).connect(g).connect(this.out); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  },
  tone(freq, dur, vol, type = 'sine', delay = 0, slide = 0) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime + delay;
    const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(freq * slide, t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.out); o.start(t); o.stop(t + dur + 0.05);
  },
  splash(v) { this.burst(0.6 + v * 0.6, 500 + v * 500, 0.15 + v * 0.35); },
  crash() { this.burst(1.2, 200, 0.9); this.tone(40, 0.8, 0.7, 'sine', 0, 0.5); this.burst(0.6, 1500, 0.3, 'bandpass'); },
  chime() { [523, 659, 784].forEach((f, i) => this.tone(f, 0.25, 0.18, 'triangle', i * 0.06)); },
  stamp() { [523, 659, 784, 1046, 784, 1046].forEach((f, i) => this.tone(f, 0.3, 0.2, 'triangle', i * 0.1)); },
  horn() { this.tone(110, 1.6, 0.35, 'sawtooth'); this.tone(165, 1.6, 0.2, 'sawtooth'); },
  fwLaunch(small) { this.tone(small ? 900 : 500, small ? 0.8 : 1.6, 0.05, 'sine', 0, small ? 2.2 : 3.2); this.burst(0.3, 1500, 0.15, 'bandpass'); },
  fwBoom(dist, small) {
    const d = (dist / 340) * 0.6, v = clamp((small ? 0.5 : 0.9) - dist / 2500, 0.05, 0.9);
    this.burst(small ? 0.8 : 1.6, 260, v, 'lowpass', d); this.burst(0.25, 2500, v * 0.5, 'highpass', d);
    for (let i = 0; i < (small ? 4 : 10); i++) this.burst(0.06, 3500 + Math.random() * 2000, v * 0.25, 'highpass', d + 0.35 + Math.random() * 1.0);
  },
  thunder(delay) { this.burst(3.5, 160, 0.9, 'lowpass', delay); this.burst(1.2, 600, 0.3, 'lowpass', delay); },
  toggle() {
    this.muted = !this.muted; store.set('tb_muted', this.muted);
    if (this.master) this.master.gain.setTargetAtTime(this.muted ? 0 : 0.6, this.ctx.currentTime, 0.05);
    $('soundBtn').classList.toggle('off', this.muted);
  },
};
$('soundBtn').classList.toggle('off', sfx.muted);

// ---------- input ----------
const keys = {};
const touch = { active: false, steer: 0, thr: 0, boost: false };
const mouse = { x: 0, y: 0.15, has: false };
window.addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  keys[e.code] = true;
  if (e.repeat) return;
  if (state.mode === 'menu' && e.code === 'Enter') { startGame(); return; }
  if (state.mode === 'play') {
    if (e.code === 'KeyL') { toggleTourList(); return; }
    if (e.code === 'Escape' && closeTourUI()) return;
  }
  if (state.mode !== 'play' && state.mode !== 'pause') return;
  switch (e.code) {
    case 'KeyC': cycleCam(); break;
    case 'KeyT': cycleWeather(); break;
    case 'KeyN': skipTime(); break;
    case 'KeyM': sfx.toggle(); break;
    case 'KeyR': returnToPort(); break;
    case 'KeyH': sfx.horn(); break;
    case 'KeyV': setShip(shipKind === 'cruise' ? 'yamato' : 'cruise', true); break;
    case 'KeyP': case 'Escape': togglePause(); break;
  }
});
window.addEventListener('keyup', (e) => { keys[e.code] = false; });
window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
canvas.addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'mouse') return;
  mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
  mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
  mouse.has = true;
});
canvas.addEventListener('pointerdown', (e) => {
  if (e.pointerType !== 'mouse' || state.mode !== 'play') return;
  if (e.button === 0) fireBig();
  if (e.button === 2) fireSmall();
});
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

document.querySelectorAll('#toolbar button').forEach((b) => b.addEventListener('click', (e) => {
  e.currentTarget.blur();
  ({ cam: cycleCam, weather: cycleWeather, time: skipTime, sound: () => sfx.toggle(), reset: returnToPort, pause: togglePause, ship: () => setShip(shipKind === 'cruise' ? 'yamato' : 'cruise', true) })[b.dataset.act]();
}));

const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
if (isTouch) {
  const stick = $('stick'), knob = $('knob');
  let id = null, cx = 0, cy = 0;
  const move = (e) => {
    if (e.pointerId !== id) return;
    let dx = (e.clientX - cx) / 55, dy = (e.clientY - cy) / 55;
    const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; }
    touch.active = true; touch.steer = dx; touch.thr = -dy;
    knob.style.transform = `translate(${dx * 40}px, ${dy * 40}px)`;
  };
  stick.addEventListener('pointerdown', (e) => { id = e.pointerId; const r = stick.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2; stick.setPointerCapture(id); move(e); });
  stick.addEventListener('pointermove', move);
  const end = (e) => { if (e.pointerId !== id) return; id = null; touch.active = false; touch.steer = 0; touch.thr = 0; knob.style.transform = ''; };
  stick.addEventListener('pointerup', end); stick.addEventListener('pointercancel', end);
  const hold = (el, k) => {
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); touch[k] = true; el.classList.add('on'); });
    const off = () => { touch[k] = false; el.classList.remove('on'); };
    el.addEventListener('pointerup', off); el.addEventListener('pointercancel', off); el.addEventListener('pointerleave', off);
  };
  hold($('tBoost'), 'boost');
  $('tFire').addEventListener('pointerdown', (e) => { e.preventDefault(); fireBig(); });
}

// ---------- voyage state ----------
const state = {
  mode: 'menu', camMode: 0, weather: 0,
  tod: 16.4, todSpeed: 24 / 480, skip: 0,
  storm: 0, cloud: 0.35, shake: 0, flash: 0, nextLightning: 6,
  reload: 1, reload2: 1,
};
const WEATHERS = [
  { name: '晴朗', amp: 0.42, cloud: 0.32, storm: 0 },
  { name: '起風', amp: 0.8, cloud: 0.6, storm: 0.25 },
  { name: '颱風天', amp: 1.2, cloud: 0.98, storm: 1 },
];
const B = {
  x: START.x, z: START.z, y: 0, vy: 0, yaw: START.yaw, yawRate: 0,
  vx: 0, vz: 0, pitch: 0, roll: 0, rollKick: 0,
  throttle: 0, steer: 0, nitro: 1, boosting: false, speed: 0, vF: 0,
};
const aim = new THREE.Vector3(0, 0, 0);
let aimValid = false;

function resetShip() {
  Object.assign(B, { x: START.x, z: START.z, y: waterHeight(START.x, START.z) - 0.4, vy: 0, yaw: START.yaw, yawRate: 0, vx: 0, vz: 0, pitch: 0, roll: 0 });
  snapCamera();
}
function returnToPort() { resetShip(); toast('回到基隆港', '從頭出發也沒關係，集章紀錄都還在', 'cyan', 1600); }
function cycleCam() { state.camMode = (state.camMode + 1) % 4; toast(['跟隨視角', '近距離', '駕駛台視角', '環繞鏡頭'][state.camMode], '', 'cyan', 900); }
function cycleWeather() { state.weather = (state.weather + 1) % 3; toast(WEATHERS[state.weather].name, state.weather === 2 ? '浪很大，慢慢開' : '', state.weather === 2 ? 'hot' : 'cyan', 1400); }
function skipTime() { state.skip = 3; toast('時間快轉', '', 'cyan', 900); }
function togglePause() {
  if (state.mode === 'play') { state.mode = 'pause'; $('pause').classList.remove('hidden'); if (sfx.ctx) sfx.ctx.suspend(); }
  else if (state.mode === 'pause') { state.mode = 'play'; $('pause').classList.add('hidden'); if (sfx.ctx) sfx.ctx.resume(); }
}
function startGame() {
  sfx.init();
  state.mode = 'play';
  $('menu').classList.add('hidden');
  $('hud').classList.remove('hidden');
  $('pause').classList.add('hidden');
  if (isTouch) $('touch').classList.remove('hidden');
  resetShip();
  startTour();
  sfx.horn();
}
$('startBtn').addEventListener('click', () => startGame());
$('passportBtn').addEventListener('click', () => { startGame(); toggleTourList(true); });
$('pause').addEventListener('click', togglePause);
document.querySelectorAll('#menu [data-ship]').forEach((b) => b.addEventListener('click', () => setShip(b.dataset.ship)));

let toastTimer = 0;
function toast(text, sub = '', cls = '', ms = 1500) {
  const t = $('toast');
  t.className = cls; t.innerHTML = text + (sub ? `<small>${sub}</small>` : '');
  void t.offsetWidth; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), ms);
}

// ---------- environment ----------
const C = (h) => new THREE.Color(h);
const PAL = {
  dayTop: C('#1f6fd1'), dayHor: C('#bcdcf2'), setTop: C('#2d3f78'), setHor: C('#ff9e5e'),
  nightTop: C('#02050d'), nightHor: C('#0a1830'), stormTop: C('#353c44'), stormHor: C('#69737c'),
  sunDay: C('#fff3dc'), sunSet: C('#ff8a3d'), moon: C('#9fb8ff'),
  deep: C('#05263f'), shallow: C('#1d7f8a'), stormDeep: C('#17262e'), stormShallow: C('#355e62'),
};
const sunDir = new THREE.Vector3();
const tmpC = new THREE.Color(), tmpC2 = new THREE.Color(), tmpV = new THREE.Vector3();
let dayF = 1, nightF = 0;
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

  const top = skyUniforms.uTop.value, hor = skyUniforms.uHor.value;
  top.copy(PAL.nightTop).lerp(PAL.dayTop, dayF).lerp(PAL.setTop, setF * 0.7);
  hor.copy(PAL.nightHor).lerp(PAL.dayHor, dayF).lerp(PAL.setHor, setF);
  tmpC.copy(PAL.stormTop).multiplyScalar(0.15 + 0.85 * dayF); top.lerp(tmpC, st * 0.9);
  tmpC.copy(PAL.stormHor).multiplyScalar(0.12 + 0.88 * dayF); hor.lerp(tmpC, st * 0.9);

  const sunCol = skyUniforms.uSunCol.value.copy(PAL.sunDay).lerp(PAL.sunSet, smooth(0.35, 0.0, e));
  skyUniforms.uSunDir.value.copy(sunDir);
  skyUniforms.uNight.value = nightF * (1 - st);
  skyUniforms.uCloud.value = state.cloud;
  skyUniforms.uCloudCol.value.setRGB(1, 1, 1).lerp(PAL.setHor, setF * 0.6).multiplyScalar(0.06 + 0.94 * dayF).lerp(tmpC2.setRGB(0.25, 0.27, 0.3).multiplyScalar(0.12 + 0.88 * dayF), st);
  skyUniforms.uTime.value = time;

  scene.fog.color.copy(hor);
  scene.fog.density = lerp(0.00062, 0.0019, st);
  oceanUniforms.uFogCol.value.copy(hor);
  oceanUniforms.uFogDen.value = scene.fog.density;

  const useMoon = e < -0.05;
  const lightDir = useMoon ? tmpV.copy(sunDir).negate() : tmpV.copy(sunDir);
  oceanUniforms.uSunDir.value.copy(lightDir);
  oceanUniforms.uSpecCol.value.copy(useMoon ? PAL.moon : sunCol).multiplyScalar((useMoon ? 0.35 * nightF : 1) * (1 - st * 0.85));
  oceanUniforms.uDeep.value.copy(PAL.deep).lerp(PAL.stormDeep, st);
  oceanUniforms.uShallow.value.copy(PAL.shallow).lerp(PAL.stormShallow, st);
  oceanUniforms.uLight.value = (0.07 + 0.93 * dayF) * (1 - st * 0.35) + state.flash * 2;
  oceanUniforms.uMaxH.value = maxWaveHeight();

  sun.position.set(B.x + lightDir.x * 300, lightDir.y * 300, B.z + lightDir.z * 300);
  sun.target.position.set(B.x, 0, B.z);
  sun.color.copy(useMoon ? PAL.moon : sunCol);
  sun.intensity = useMoon ? 0.35 * nightF * (1 - st) : 2.8 * smooth(-0.05, 0.12, e) * (1 - st * 0.7);
  hemi.color.copy(top).lerp(hor, 0.5);
  hemi.groundColor.set('#6f8a99').multiplyScalar(0.25 + 0.75 * dayF);
  hemi.intensity = (0.35 + 1.25 * dayF) * (1 - st * 0.1) + state.flash * 6;
  skyUniforms.uFlash.value = state.flash * 1.4;

  const lights = 1 - smooth(0.05, 0.3, dayF - st * 0.5);
  parts.searchlight.intensity = lights * 12000;
  parts.navGlow.forEach((m) => (m.opacity = lights));
  oceanUniforms.uHeadOn.value = lights;
  for (const b of beacons) { b.beamMat.opacity = lights * 0.08; b.lampMat.emissiveIntensity = 0.3 + lights * 3; b.beam.rotation.y = time * 0.7 + b.ph; }
  for (const m of towns) m.emissiveIntensity = lights * 0.07;
  renderer.toneMappingExposure = lerp(0.95, 1.15, nightF);

  rainMat.opacity = smooth(0.5, 1, st) * 0.55;
  if (st > 0.7) {
    state.nextLightning -= dt;
    if (state.nextLightning <= 0) { state.nextLightning = rand(5, 14); state.flash = 1; sfx.thunder(rand(0.3, 1.6)); }
  }
  state.flash = Math.max(0, state.flash - dt * (state.flash > 0.5 ? 3 : 1.6));

  const hh = Math.floor(state.tod), mm = Math.floor((state.tod - hh) * 60);
  $('weatherLabel').textContent = `${W.name} · ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

// ---------- ship physics ----------
// a big, unhurried cruise ship: ~27 kn flank, ~40 kn with the boost
const ACC = 4.0, DRAG = 0.0094, LIN = 0.05;
const HULL_CIRCLES = [[-28, 4.2], [-14, 5.4], [0, 5.6], [14, 5.2], [27, 3.6]];
let wakeTimer = 0, sprayTimer = 0, smokeTimer = 0;
function updateShip(dt) {
  const playing = state.mode === 'play';
  let thrIn = 0, steerIn = 0, boostIn = false;
  if (playing) {
    thrIn = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
    steerIn = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
    boostIn = !!(keys.ShiftLeft || keys.ShiftRight || touch.boost);
    if (touch.active) { thrIn = clamp(touch.thr * 1.3, -1, 1); steerIn = clamp(touch.steer * 1.2, -1, 1); }
    if (keys.KeyF || keys.Space) fireBig();
  } else if (!playing) { thrIn = 0.6; steerIn = 0.35; }
  // engine telegraph is slow on a big ship
  B.throttle = damp(B.throttle, thrIn, 1.3, dt);
  B.steer = damp(B.steer, steerIn, 1.6, dt);

  const sy = Math.sin(B.yaw), cy = Math.cos(B.yaw);
  const fx = sy, fz = cy, rx = -cy, rz = sy;
  let vF = B.vx * fx + B.vz * fz;
  let vR = B.vx * rx + B.vz * rz;

  B.boosting = boostIn && B.nitro > 0.02 && B.throttle > 0.2;
  if (B.boosting) B.nitro = Math.max(0, B.nitro - dt * 0.12);
  else B.nitro = Math.min(1, B.nitro + dt * 0.035);

  const thrust = B.throttle > 0 ? B.throttle * ACC * (B.boosting ? 1.65 : 1) : B.throttle * ACC * 0.5;
  vF += thrust * dt;
  vF -= (DRAG * vF * Math.abs(vF) + LIN * vF) * dt;
  vR *= Math.exp(-1.4 * dt);
  B.vx = fx * vF + rx * vR; B.vz = fz * vF + rz * vR;
  const turnScale = clamp(vF / 7, -0.6, 1) * (1 - 0.25 * clamp(vF / 22, 0, 1));
  B.yawRate = damp(B.yawRate, -B.steer * 0.2 * turnScale, 1.1, dt);
  B.yaw = wrapAngle(B.yaw + B.yawRate * dt);
  B.x += B.vx * dt; B.z += B.vz * dt;
  // edge of the operational area: a current pushes you back in
  {
    const ex = Math.max(0, Math.abs(B.x) - WORLD_X * 1.02), ez = Math.max(0, Math.abs(B.z) - WORLD_Z * 1.02);
    if (ex > 0 || ez > 0) {
      B.vx -= Math.sign(B.x) * ex * 0.06 * dt * 60 * dt; B.vz -= Math.sign(B.z) * ez * 0.06 * dt * 60 * dt;
      B.x -= Math.sign(B.x) * Math.min(ex, 6 * dt); B.z -= Math.sign(B.z) * Math.min(ez, 6 * dt);
      if (playing && !state._edgeWarned) { state._edgeWarned = true; toast('已到航行範圍邊界', '洋流把船推回來了', 'hot', 1200); setTimeout(() => (state._edgeWarned = false), 3000); }
    }
  }
  B.speed = Math.hypot(B.vx, B.vz); B.vF = vF;

  // collisions: hull approximated by circles along the keel
  for (const [oz, rad] of HULL_CIRCLES) {
    const px = B.x + fx * oz, pz = B.z + fz * oz;
    const solve = (cx, cz, R) => {
      const dx = px - cx, dz = pz - cz, d = Math.hypot(dx, dz);
      if (d >= R || d < 0.001) return;
      const nx = dx / d, nz = dz / d, pen = R - d;
      B.x += nx * pen; B.z += nz * pen;
      const vn = B.vx * nx + B.vz * nz;
      if (vn < 0) {
        B.vx -= nx * vn * 1.2; B.vz -= nz * vn * 1.2;
        B.vx *= 0.8; B.vz *= 0.8;
        B.yawRate += (oz > 0 ? 1 : -1) * (nx * rx + nz * rz) * vn * 0.004;
        if (-vn > 1.5) { state.shake = Math.min(1, -vn / 8); sfx.crash(); splashBurst(px - nx * 3, pz - nz * 3, 50, 7); if (playing) toast('小心觸礁！', '離岸邊遠一點', 'hot', 900); }
      }
    };
    for (const is of islands) {
      const dx = px - is.x, dz = pz - is.z;
      if (Math.abs(dx) > is.r * 1.4 + 10 || Math.abs(dz) > is.r * 1.4 + 10) continue;
      solve(is.x, is.z, islandR(is, Math.atan2(dz, dx)) * 0.98 + rad);
    }
    {
      const sd = landSD(px, pz);
      if (sd > -rad) {
        // treat the coast locally as a huge circle whose edge passes through the contact point
        const e = 2, gx = landSD(px + e, pz) - landSD(px - e, pz), gz = landSD(px, pz + e) - landSD(px, pz - e), gl = Math.hypot(gx, gz) || 1;
        const nx = -gx / gl, nz = -gz / gl, pen = sd + rad, Rv = 400;
        solve(px - nx * (Rv - pen), pz - nz * (Rv - pen), Rv);
      }
    }
  }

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
  B.roll = damp(B.roll, waveRoll * 0.8 - B.steer * 0.035 * clamp(vF / 16, 0, 1.2) + B.rollKick * Math.cos(time * 3.2), 1.3, dt);

  ship.position.set(B.x, B.y, B.z);
  ship.rotation.set(-B.pitch, B.yaw, B.roll);

  // pennant flutter
  const fp = parts.flag.geometry.attributes.position;
  for (let i = 0; i < fp.count; i++) { const x = fp.getX(i); fp.setZ(i, Math.sin(x * 3 + time * (6 + B.speed * 0.3)) * 0.15 * x); }
  fp.needsUpdate = true;

  // wake, bow wave, spray, funnel smoke
  const sp = B.speed;
  if (sp > 1) {
    wakeTimer -= dt;
    while (wakeTimer <= 0) {
      wakeTimer += clamp(2.6 / sp, 0.06, 0.25);
      const a = clamp(sp / 12, 0.3, 1);
      const sxp = B.x - fx * 35, szp = B.z - fz * 35;
      // propeller wash (4 screws)
      spawnWake(sxp + rx * rand(-2, 2), szp + rz * rand(-2, 2), -fx * 1.5, -fz * 1.5, 6, 3.2, rand(6, 9), a);
      for (const s of [-1, 1]) {
        spawnWake(sxp + rx * s * 4, szp + rz * s * 4, rx * s * (0.8 + sp * 0.05), rz * s * (0.8 + sp * 0.05), 5, 2.2, rand(7, 10), a * 0.7);
        // bow wave: the classic V
        spawnWake(B.x + fx * 30 + rx * s * 3.5, B.z + fz * 30 + rz * s * 3.5, rx * s * (1.5 + sp * 0.18), rz * s * (1.5 + sp * 0.18), 3.5, 2.6, rand(6, 9), a * 0.8);
        spawnWake(B.x + fx * 10 + rx * s * 5.6, B.z + fz * 10 + rz * s * 5.6, rx * s * (0.6 + sp * 0.06), rz * s * (0.6 + sp * 0.06), 3, 1.6, rand(4, 6), a * 0.45);
      }
    }
    sprayTimer -= dt;
    while (sprayTimer <= 0) {
      sprayTimer += 0.02;
      if (sp > 4) {
        const s = rng() < 0.5 ? -1 : 1, k = sp / 16;
        const off = rand(26, 33);
        const hw = (36 - off) * 0.42 + 0.4;
        spawnSpray(B.x + fx * off + rx * s * hw, B.y + rand(0, 1.5), B.z + fz * off + rz * s * hw,
          rx * s * rand(2, 6) * k + B.vx * 0.8, rand(2, 6) * k * (1 + waveAmp * 0.6), rz * s * rand(2, 6) * k + B.vz * 0.8, rand(0.6, 1.2));
      }
      spawnSpray(B.x - fx * 36 + rx * rand(-3, 3), B.y + 0.2, B.z - fz * 36 + rz * rand(-3, 3), -fx * rand(1, 4), rand(0.5, 3) * clamp(sp / 10, 0.3, 1.4), -fz * rand(1, 4), rand(0.5, 1));
    }
  }
  smokeTimer -= dt;
  if (smokeTimer <= 0) {
    smokeTimer = B.boosting ? 0.07 : 0.16;
    parts.funnelTop.getWorldPosition(_p);
    const dark = B.boosting ? '#2a2a2a' : '#5b5d60';
    spawnSmoke(_p.x, _p.y + 1, _p.z, B.vx * 0.85 + 2.5, rand(4, 6), B.vz * 0.85 + 1.2, 2.5, B.boosting ? 3 : 2, rand(4, 6), B.boosting ? 0.6 : 0.3, dark);
  }
  sfx.update(sp, B.throttle, B.boosting ? 1 : 0, state.storm);
}

// ---------- fireworks aiming ----------
const raycaster = new THREE.Raycaster();
const waterPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const _ndc = new THREE.Vector2();
const AIM_MIN = 80, AIM_MAX = 350;
function updateAim(dt) {
  aimValid = false;
  if (state.mode !== 'play') { reticle.visible = false; return; }
  if (mouse.has && !isTouch) _ndc.set(mouse.x, mouse.y); else _ndc.set(0, 0.12);
  raycaster.setFromCamera(_ndc, camera);
  const hit = raycaster.ray.intersectPlane(waterPlane, tmpV);
  let dx, dz;
  if (hit) { dx = tmpV.x - B.x; dz = tmpV.z - B.z; }
  else { dx = raycaster.ray.direction.x; dz = raycaster.ray.direction.z; const l = Math.hypot(dx, dz) || 1; dx = dx / l * AIM_MAX; dz = dz / l * AIM_MAX; }
  let dist = Math.hypot(dx, dz);
  if (dist > AIM_MAX) { dx *= AIM_MAX / dist; dz *= AIM_MAX / dist; dist = AIM_MAX; }
  if (dist < AIM_MIN) { const l = dist || 1; dx = dx / l * AIM_MIN; dz = dz / l * AIM_MIN; dist = AIM_MIN; }
  aim.set(B.x + dx, 0, B.z + dz);
  aim.y = waterHeight(aim.x, aim.z) + 0.3;
  reticle.visible = state.camMode !== 3;
  reticle.position.copy(aim);
  reticle.scale.setScalar(1 + dist / 300);
  reticle.rotation.y += dt * 0.8;
  aimValid = true;
  for (const t of parts.turrets) {
    t.grp.getWorldPosition(_p);
    const rel = clamp(wrapAngle(Math.atan2(aim.x - _p.x, aim.z - _p.z) - B.yaw - t.base), -2.55, 2.55);
    const stepA = (t.main ? 0.9 : 1.4) * dt;
    t.yaw += clamp(wrapAngle(rel - t.yaw), -stepA, stepA);
    t.yawG.rotation.y = t.base + t.yaw;
    t.elev = damp(t.elev, 0.7, 3, dt); t.pitch.rotation.x = -t.elev;
  }
  $('aimInfo').textContent = `煙火落點 ${Math.round(dist)} m`;
}
function fireBig() {
  if (state.mode !== 'play' || state.reload < 1 || !aimValid) return;
  state.reload = 0; launchFirework(false);
}
function fireSmall() {
  if (state.mode !== 'play' || state.reload2 < 1 || !aimValid) return;
  state.reload2 = 0; launchFirework(true);
}
function updateReload(dt) {
  state.reload = Math.min(1, state.reload + dt / 1.1);
  state.reload2 = Math.min(1, state.reload2 + dt / 0.45);
}

// ---------- Taiwan coast tour ----------
// walk from the landmark out to sea so the marker floats in navigable water
function seaPointFor(lm) {
  let x = lm.x + 0.7, z = lm.z + 0.4;
  for (let k = 0; k < 400; k++) {
    const sd = coastSD(x, z);
    if (sd < -48) break;
    const e = 2, gx = coastSD(x + e, z) - coastSD(x - e, z), gz = coastSD(x, z + e) - coastSD(x, z - e), gl = Math.hypot(gx, gz);
    if (gl < 1e-4) break;
    x -= (gx / gl) * 5; z -= (gz / gl) * 5;
  }
  return { x, z };
}
const TOUR_SPOTS = TOUR_DATA.map(([id, name, region, lon, lat, desc, url, q]) => {
  const lm = geo(lon, lat);
  return { id, name, region, desc, url, maps: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`, lm, sea: seaPointFor(lm) };
});
const TOUR_KM = (u) => u / GEO.S;
const tourState = {
  target: 0, visited: new Set(store.get('tb_tour_visited', [])), here: -1, listOpen: false, done: false,
};
const tourTarget = () => TOUR_SPOTS[tourState.target];
const saveVisited = () => store.set('tb_tour_visited', [...tourState.visited]);

// DOM labels (map-pin tags) for the stops
const markerRoot = $('markers');
function makeMarker() {
  const d = document.createElement('div'); d.className = 'mk';
  d.innerHTML = '<div class="arr"></div><div class="tag"><span class="nm"></span><span class="ds"></span></div><div class="stem"></div>';
  markerRoot.appendChild(d);
  return { el: d, nm: d.querySelector('.nm'), ds: d.querySelector('.ds'), arr: d.querySelector('.arr') };
}
const _mv = new THREE.Vector3();
const STAMP_COLS = ['#e76f51', '#2a9d8f', '#1e6091', '#c0392b', '#c98a12', '#6a4c93'];
// 3D: a navigation buoy with a pennant and a ring on the water at each stop
const PIN_COL = { target: '#e76f51', visited: '#2a9d8f', todo: '#f4f1ea' };
const TOUR_RING_GEO = (() => { const g = new THREE.RingGeometry(0.97, 1, 64); g.rotateX(-Math.PI / 2); return g; })();
const BUOY_GEO = {
  base: VX.cyl(2.2, 2.8, 2.4, 14),
  band: VX.cyl(1.7, 2.1, 2.2, 14),
  top: VX.cone(1.6, 3, 14),
  mast: VX.cyl(0.12, 0.12, 6, 5),
  flag: (() => { const g = new THREE.PlaneGeometry(3, 1.8); g.translate(1.5, 0, 0); return g; })(),
};
const tourBuoys = TOUR_SPOTS.map((sp) => {
  const g = new THREE.Group(), buoy = new THREE.Group();
  const colMat = new ToonMat({ color: PIN_COL.todo, roughness: 0.5 });
  const flagMat = new ToonMat({ color: PIN_COL.todo, side: THREE.DoubleSide, roughness: 0.8 });
  mesh(BUOY_GEO.base, colMat, buoy, 0, 0.6, 0);
  mesh(BUOY_GEO.band, MAT.white, buoy, 0, 2.9, 0);
  mesh(BUOY_GEO.top, colMat, buoy, 0, 5.5, 0);
  mesh(BUOY_GEO.mast, MAT.ink, buoy, 0, 9, 0);
  const flag = mesh(BUOY_GEO.flag, flagMat, buoy, 0, 11, 0);
  buoy.scale.setScalar(1.5);
  g.add(buoy);
  const ringMat = new THREE.MeshBasicMaterial({ color: PIN_COL.todo, transparent: true, opacity: 0.3, depthWrite: false, fog: false });
  const ring = new THREE.Mesh(TOUR_RING_GEO, ringMat); ring.scale.setScalar(70); ring.position.y = 0.4; g.add(ring);
  g.position.set(sp.sea.x, 0, sp.sea.z);
  scene.add(g);
  return { g, buoy, flag, colMat, flagMat, ringMat, ring, kind: '' };
});
// DOM labels
const tourLabels = TOUR_SPOTS.map((sp) => {
  const m = makeMarker();
  m.el.classList.add('tl');
  m.nm.textContent = sp.name;
  return m;
});

function pickNextTarget(fromIdx = tourState.target) {
  const from = TOUR_SPOTS[fromIdx]?.sea || { x: B.x, z: B.z };
  let best = -1, bd = Infinity;
  TOUR_SPOTS.forEach((sp, i) => {
    if (tourState.visited.has(sp.id) || i === fromIdx) return;
    const d = Math.hypot(sp.sea.x - from.x, sp.sea.z - from.z);
    if (d < bd) { bd = d; best = i; }
  });
  return best;
}
function setTourTarget(i) {
  if (i < 0 || i >= TOUR_SPOTS.length) return;
  tourState.target = i;
  const sp = TOUR_SPOTS[i];
  toast(`目的地：${sp.name}`, `${sp.region} · ${TOUR_KM(Math.hypot(sp.sea.x - B.x, sp.sea.z - B.z)).toFixed(1)} km`, 'cyan', 1600);
}
function startTour() {
  tourState.here = -1;
  tourState.done = tourState.visited.size >= TOUR_SPOTS.length;
  const n = pickNextTarget(-1);
  tourState.target = n >= 0 ? n : 0;
  toast('出航囉！', `第一站：${tourTarget().name} · 按 L 打開景點護照`, 'gold', 3200);
}
function showSpot(i, fresh = false) {
  const sp = TOUR_SPOTS[i];
  tourState.here = i;
  $('spotRegion').textContent = sp.region;
  $('spotName').textContent = sp.name;
  $('spotDesc').textContent = sp.desc;
  $('spotWeb').href = sp.url;
  $('spotMap').href = sp.maps;
  const st = $('spotStamp');
  st.style.setProperty('--c', STAMP_COLS[i % STAMP_COLS.length]);
  st.querySelector('b').textContent = sp.name;
  st.querySelector('b').style.fontSize = sp.name.length > 5 ? '12px' : '';
  st.querySelector('small').textContent = `No.${String(i + 1).padStart(2, '0')}`;
  st.classList.remove('fresh'); void st.offsetWidth; st.classList.toggle('fresh', fresh);
  $('spotCount').textContent = `護照集章 ${tourState.visited.size} / ${TOUR_SPOTS.length}`;
  const nx = pickNextTarget(i);
  $('spotNext').textContent = nx >= 0 ? `下一站：${TOUR_SPOTS[nx].name} →` : '全部景點都去過了 🎉';
  $('spotNext').disabled = nx < 0;
  $('spotNext').dataset.next = nx;
  $('spot').classList.remove('hidden');
}
function hideSpot() { $('spot').classList.add('hidden'); }
function closeTourUI() {
  let closed = false;
  if (!$('spot').classList.contains('hidden')) { hideSpot(); closed = true; }
  if (tourState.listOpen) { tourState.listOpen = false; $('tourList').classList.add('hidden'); closed = true; }
  return closed;
}
$('spotClose').addEventListener('click', hideSpot);
$('spotNext').addEventListener('click', () => { const n = +$('spotNext').dataset.next; if (n >= 0) setTourTarget(n); hideSpot(); });
$('tourListBtn').addEventListener('click', (e) => { e.currentTarget.blur(); toggleTourList(); });
$('tourListClose').addEventListener('click', () => toggleTourList(false));
$('tourReset').addEventListener('click', () => {
  if (!confirm('確定要清除所有集章紀錄嗎？')) return;
  tourState.visited.clear(); saveVisited(); tourState.done = false; renderTourList();
});

// full-island map + list
const tmap = $('tourMap'), tctx = tmap.getContext('2d');
let tmapProj = null;
function renderTourList() {
  // map
  // drawn in a 360×560 logical space onto a half-resolution canvas (pixel look)
  const W = 360, H = 560;
  tctx.setTransform(tmap.width / W, 0, 0, tmap.height / H, 0, 0);
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const p of [...TW_COAST, ...islands]) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); }
  const pad = 30, sc = Math.min((W - pad * 2) / (x1 - x0), (H - pad * 2) / (z1 - z0));
  const ox = (W - (x1 - x0) * sc) / 2, oz = (H - (z1 - z0) * sc) / 2;
  const pr = (x, z) => [ox + (x - x0) * sc, oz + (z - z0) * sc];
  tmapProj = { pr, sc };
  tctx.clearRect(0, 0, W, H);
  tctx.fillStyle = '#cfe7ee'; tctx.fillRect(0, 0, W, H);
  tctx.strokeStyle = 'rgba(30,96,145,0.13)'; tctx.lineWidth = 1;
  for (let y = 10; y < H; y += 14) { tctx.beginPath(); for (let x = 0; x <= W; x += 6) tctx.lineTo(x, y + Math.sin(x * 0.09 + y) * 1.6); tctx.stroke(); }
  tctx.fillStyle = '#f3e6c4'; tctx.strokeStyle = '#b89c66'; tctx.lineWidth = 1.5;
  tctx.beginPath();
  TW_COAST.forEach((p, i) => { const [x, y] = pr(p.x, p.z); i ? tctx.lineTo(x, y) : tctx.moveTo(x, y); });
  tctx.closePath(); tctx.fill(); tctx.stroke();
  for (const is of islands) { const [x, y] = pr(is.x, is.z); tctx.beginPath(); tctx.arc(x, y, Math.max(2.5, is.r * sc), 0, Math.PI * 2); tctx.fill(); tctx.stroke(); }
  // dotted route ship → target
  const tg = tourTarget(), [sx, sy] = pr(B.x, B.z), [gx, gy] = pr(tg.sea.x, tg.sea.z);
  tctx.strokeStyle = '#e76f51'; tctx.lineWidth = 2; tctx.setLineDash([3, 5]);
  tctx.beginPath(); tctx.moveTo(sx, sy); tctx.lineTo(gx, gy); tctx.stroke(); tctx.setLineDash([]);
  TOUR_SPOTS.forEach((sp, i) => {
    const [x, y] = pr(sp.sea.x, sp.sea.z);
    const v = tourState.visited.has(sp.id), t = i === tourState.target;
    tctx.fillStyle = t ? '#e76f51' : v ? '#2a9d8f' : '#ffffff';
    tctx.beginPath(); tctx.arc(x, y, t ? 7 : 5, 0, Math.PI * 2); tctx.fill();
    tctx.strokeStyle = t || v ? '#ffffff' : '#1f2a37'; tctx.lineWidth = 1.5; tctx.stroke();
  });
  tctx.save(); tctx.translate(sx, sy); tctx.rotate(Math.PI - B.yaw);
  tctx.fillStyle = '#1f2a37'; tctx.beginPath(); tctx.moveTo(0, -9); tctx.lineTo(5, 6); tctx.lineTo(-5, 6); tctx.closePath(); tctx.fill();
  tctx.restore();
  // passport stamps
  const ul = $('tourItems');
  ul.innerHTML = '';
  TOUR_SPOTS.forEach((sp, i) => {
    const b = document.createElement('button');
    const v = tourState.visited.has(sp.id), t = i === tourState.target;
    b.className = 'stamp' + (v ? ' v' : '') + (t ? ' t' : '');
    b.style.setProperty('--c', STAMP_COLS[i % STAMP_COLS.length]);
    b.style.setProperty('--r', `${((i * 47) % 19) - 9}deg`);
    const d = TOUR_KM(Math.hypot(sp.sea.x - B.x, sp.sea.z - B.z));
    b.innerHTML = `<span class="no">${String(i + 1).padStart(2, '0')}</span><b></b><small></small><em>${t ? '目的地' : v ? '已集章' : d.toFixed(0) + ' km'}</em>`;
    b.querySelector('b').textContent = sp.name;
    if (sp.name.length > 5) b.querySelector('b').style.fontSize = '12px';
    b.querySelector('small').textContent = sp.region.replace(/(縣|市).*/, '$1');
    b.title = `${sp.name} · ${sp.region}`;
    b.addEventListener('click', () => { setTourTarget(i); toggleTourList(false); });
    ul.appendChild(b);
  });
  $('tourListCount').textContent = `${tourState.visited.size} / ${TOUR_SPOTS.length}`;
}
tmap.addEventListener('click', (e) => {
  if (!tmapProj) return;
  const r = tmap.getBoundingClientRect();
  const mx = ((e.clientX - r.left) / r.width) * 360, my = ((e.clientY - r.top) / r.height) * 560;
  let best = -1, bd = 22;
  TOUR_SPOTS.forEach((sp, i) => { const [x, y] = tmapProj.pr(sp.sea.x, sp.sea.z); const d = Math.hypot(x - mx, y - my); if (d < bd) { bd = d; best = i; } });
  if (best >= 0) { setTourTarget(best); toggleTourList(false); }
});
function toggleTourList(force) {
  tourState.listOpen = force ?? !tourState.listOpen;
  $('tourList').classList.toggle('hidden', !tourState.listOpen);
  if (tourState.listOpen) renderTourList();
}

function updateTour(dt) {
  const active = state.mode === 'play';
  const W = window.innerWidth, H = window.innerHeight;
  TOUR_SPOTS.forEach((sp, i) => {
    const b = tourBuoys[i], v = tourState.visited.has(sp.id), t = i === tourState.target && active;
    const kind = t ? 'target' : v ? 'visited' : 'todo';
    if (b.kind !== kind) { b.kind = kind; for (const mt of [b.colMat, b.flagMat, b.ringMat]) mt.color.set(PIN_COL[kind]); }
    b.ringMat.opacity = t ? 0.55 : 0.22;
    b.ring.scale.setScalar(70 + (t ? Math.sin(time * 2) * 4 : 0));
    b.g.position.y = waterHeight(sp.sea.x, sp.sea.z);
    b.buoy.rotation.set(Math.sin(time * 1.1 + i) * 0.08, 0, Math.cos(time * 1.3 + i) * 0.08);
    b.flag.rotation.y = Math.sin(time * 3 + i) * 0.3;
    // label
    const m = tourLabels[i];
    const d = Math.hypot(sp.sea.x - B.x, sp.sea.z - B.z);
    if (!active || (!t && d > 1400)) { m.el.style.display = 'none'; return; }
    _mv.set(sp.sea.x, b.g.position.y + 30, sp.sea.z).project(camera);
    let x = _mv.x, y = _mv.y;
    const behind = _mv.z > 1;
    if (behind) { x = -x; y = -y; }
    const on = !behind && Math.abs(x) < 0.94 && Math.abs(y) < 0.9;
    if (!on && !t) { m.el.style.display = 'none'; return; }
    m.el.style.display = '';
    if (!on) {
      const k = Math.max(Math.abs(x) / 0.9, Math.abs(y) / 0.82, 1e-3); x /= k; y /= k;
      if (behind && Math.abs(y) < 0.5) y = -0.82;
      m.arr.style.transform = `rotate(${Math.atan2(x, y)}rad)`;
    }
    m.el.classList.toggle('off', !on);
    m.el.classList.toggle('lock', t);
    m.el.classList.toggle('v', v && !t);
    m.el.style.transform = `translate(${((x + 1) / 2) * W}px, ${((1 - y) / 2) * H}px)`;
    m.ds.textContent = `${v ? '✓ ' : ''}${TOUR_KM(d).toFixed(1)} km`;
  });
  if (!active) return;

  // arrival
  let near = -1, nd = Infinity;
  TOUR_SPOTS.forEach((sp, i) => { const d = Math.hypot(sp.sea.x - B.x, sp.sea.z - B.z); if (d < nd) { nd = d; near = i; } });
  if (nd < 75 && tourState.here !== near) {
    const sp = TOUR_SPOTS[near];
    const first = !tourState.visited.has(sp.id);
    if (first) {
      tourState.visited.add(sp.id); saveVisited();
      sfx.stamp();
      toast(`抵達 ${sp.name}！`, `集章 ${tourState.visited.size} / ${TOUR_SPOTS.length}`, 'gold', 2400);
      for (let k = 0; k < 40; k++) spawnSpray(sp.sea.x, waterHeight(sp.sea.x, sp.sea.z) + 2, sp.sea.z, rand(-8, 8), rand(6, 16), rand(-8, 8), rand(0.8, 1.6), 1, 0.85, 0.3);
    } else { sfx.chime(); }
    showSpot(near, first);
    if (near === tourState.target || first) { const n = pickNextTarget(near); if (n >= 0) tourState.target = n; }
    if (!tourState.done && tourState.visited.size >= TOUR_SPOTS.length) {
      tourState.done = true;
      setTimeout(() => toast('環島完成！🎉', `${TOUR_SPOTS.length} 個景點全部到齊`, 'gold', 4000), 2600);
    }
  } else if (tourState.here >= 0 && nd > 180) {
    tourState.here = -1; hideSpot();
  }

  // HUD
  const tg = tourTarget();
  const td = Math.hypot(tg.sea.x - B.x, tg.sea.z - B.z);
  $('tourCount').textContent = `${tourState.visited.size}/${TOUR_SPOTS.length}`;
  $('tourTarget').textContent = tg.name;
  $('tourDist').textContent = `${TOUR_KM(td).toFixed(1)} km`;
  $('tourRegion').textContent = tg.region;
  if (tourState.listOpen && Math.floor(time * 2) !== Math.floor((time - dt) * 2)) renderTourList();
}
function drawTourMinimap(ctx, proj) {
  TOUR_SPOTS.forEach((sp, i) => {
    const [x, y] = proj(sp.sea.x, sp.sea.z);
    const v = tourState.visited.has(sp.id), t = i === tourState.target;
    ctx.fillStyle = t ? '#e76f51' : v ? '#2a9d8f' : '#ffffff';
    ctx.beginPath(); ctx.arc(x, y, t ? 5 : 3, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#1f2a37'; ctx.lineWidth = 1; ctx.stroke();
  });
}

// ---------- fireworks ----------
const FW_N = 5000;
const fwPos = new Float32Array(FW_N * 3), fwCol = new Float32Array(FW_N * 3);
const fwGeo = new THREE.BufferGeometry();
fwGeo.setAttribute('position', new THREE.BufferAttribute(fwPos, 3).setUsage(THREE.DynamicDrawUsage));
fwGeo.setAttribute('color', new THREE.BufferAttribute(fwCol, 3).setUsage(THREE.DynamicDrawUsage));
const fwPoints = new THREE.Points(fwGeo, new THREE.PointsMaterial({ size: 6, map: softTex, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true, fog: false }));
fwPoints.frustumCulled = false;
scene.add(fwPoints);
const fwP = [];
for (let i = 0; i < FW_N; i++) { fwP.push({ x: 0, y: -999, z: 0, vx: 0, vy: 0, vz: 0, age: 1, life: 1, r: 1, g: 1, b: 1, drag: 1, grav: 3, tw: 0 }); fwPos[i * 3 + 1] = -999; }
let fwIdx = 0;
function spawnFW(x, y, z, vx, vy, vz, life, c, drag = 1.2, grav = 3, tw = 0) {
  const p = fwP[fwIdx]; fwIdx = (fwIdx + 1) % FW_N;
  Object.assign(p, { x, y, z, vx, vy, vz, age: 0, life, r: c.r, g: c.g, b: c.b, drag, grav, tw });
}
const FW_COLORS = ['#ff4d6d', '#ffd166', '#06d6a0', '#4cc9f0', '#b388ff', '#ff9f1c', '#f15bb5', '#ffffff', '#9ef01a'].map((h) => new THREE.Color(h));
const fwColor = () => FW_COLORS[Math.floor(rng() * FW_COLORS.length)];
const rockets = [];
let fwShow = 0, fwCam = 0; // camera tilts up while a show is on
const _fwc = new THREE.Color(), _right = new THREE.Vector3();
function fireRocket(from, small, spread = 4) {
  const h = small ? rand(38, 52) : rand(70, 95);
  const tx = aim.x + rand(-spread, spread), tz = aim.z + rand(-spread, spread);
  const top = waterHeight(tx, tz) + h;
  const g = 9.8, vy = Math.sqrt(2 * g * Math.max(10, top - from.y)), T = vy / g;
  rockets.push({ x: from.x, y: from.y, z: from.z, vx: (tx - from.x) / T, vy, vz: (tz - from.z) / T, t: 0, T, small, c: fwColor() });
}
function launchFirework(small) {
  fwShow = 6;
  const tur = parts.turrets.filter((t) => t.main === !small);
  if (tur.length) {
    // Yamato: a salute from the main turrets (big) or one secondary turret (small)
    const list = small ? [tur[Math.floor(rng() * tur.length)]] : tur;
    for (const t of list) {
      t.muzzles[1].getWorldPosition(_p);
      fireRocket(_p, small, list.length > 1 ? 30 : 4);
      for (let k = 0; k < 3; k++) spawnSmoke(_p.x, _p.y, _p.z, rand(-2, 2), rand(1, 3), rand(-2, 2), 2.5, 5, rand(1.5, 2.5), 0.45, '#e6e1d6');
    }
    if (!small) { sfx.burst(0.9, 260, 0.35); state.shake = Math.max(state.shake, 0.15); }
  } else {
    (parts.launcher || parts.funnelTop).getWorldPosition(_p);
    fireRocket(_p, small);
    spawnSmoke(_p.x, _p.y, _p.z, 0, 2, 0, 1.5, 3, 1.2, 0.4, '#cfcac0');
  }
  sfx.fwLaunch(small);
}
function fwBurst(x, y, z, small, base) {
  const kinds = small ? ['peony', 'ring', 'peony'] : ['peony', 'ring', 'willow', 'heart', 'double', 'peony'];
  const kind = kinds[Math.floor(rng() * kinds.length)];
  const n = small ? 110 : 300, sp = small ? 20 : 36;
  const c2 = fwColor();
  const dir = (s) => { const u = rand(-1, 1), a = rand(0, Math.PI * 2), r = Math.sqrt(1 - u * u); return [Math.cos(a) * r * s, u * s, Math.sin(a) * r * s]; };
  if (kind === 'peony' || kind === 'double') {
    for (let i = 0; i < n; i++) { const [vx, vy, vz] = dir(sp * rand(0.9, 1.05)); spawnFW(x, y, z, vx, vy, vz, rand(1.4, 2.0), base, 1.3, 3); }
    if (kind === 'double') for (let i = 0; i < n * 0.5; i++) { const [vx, vy, vz] = dir(sp * 0.5 * rand(0.9, 1.05)); spawnFW(x, y, z, vx, vy, vz, rand(1.2, 1.6), c2, 1.3, 3, 1); }
  } else if (kind === 'ring') {
    // ring in a random tilted plane
    const ax = new THREE.Vector3(rand(-1, 1), rand(-0.3, 1), rand(-1, 1)).normalize();
    const u = new THREE.Vector3(1, 0, 0).cross(ax).normalize(), v = ax.clone().cross(u);
    for (let i = 0; i < n * 0.7; i++) {
      const a = (i / (n * 0.7)) * Math.PI * 2, s = sp * rand(0.97, 1.03);
      spawnFW(x, y, z, (u.x * Math.cos(a) + v.x * Math.sin(a)) * s, (u.y * Math.cos(a) + v.y * Math.sin(a)) * s, (u.z * Math.cos(a) + v.z * Math.sin(a)) * s, rand(1.5, 1.9), base, 1.2, 2.5);
    }
    for (let i = 0; i < 30; i++) { const [vx, vy, vz] = dir(sp * 0.25); spawnFW(x, y, z, vx, vy, vz, 1.2, c2, 1.5, 2, 1); }
  } else if (kind === 'willow') {
    _fwc.set('#ffc85a');
    for (let i = 0; i < n; i++) { const [vx, vy, vz] = dir(sp * rand(0.75, 1.0)); spawnFW(x, y, z, vx, vy, vz, rand(3.0, 4.2), _fwc, 1.6, 7, 1); }
  } else if (kind === 'heart') {
    // heart outline facing the camera
    _right.setFromMatrixColumn(camera.matrixWorld, 0); _right.y = 0; _right.normalize();
    _fwc.set(rng() < 0.5 ? '#ff4d6d' : '#f15bb5');
    for (let i = 0; i < 160; i++) {
      const t = (i / 160) * Math.PI * 2;
      const hx = 16 * Math.pow(Math.sin(t), 3), hy = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
      const k = 2.1;
      spawnFW(x, y, z, _right.x * hx * k, hy * k, _right.z * hx * k, rand(1.6, 2.0), _fwc, 1.4, 1.5);
    }
  }
  flashLight.position.set(x, y, z); flashLight.color.copy(kind === 'heart' || kind === 'willow' ? _fwc : base); flashLight.intensity = Math.max(flashLight.intensity, small ? 3000 : 9000);
  sfx.fwBoom(Math.hypot(x - camera.position.x, y - camera.position.y, z - camera.position.z), small);
}
function updateFireworks(dt) {
  fwShow = Math.max(0, fwShow - dt);
  fwCam = damp(fwCam, fwShow > 0 ? 1 : 0, 1.5, dt);
  for (let i = rockets.length - 1; i >= 0; i--) {
    const r = rockets[i];
    r.t += dt;
    r.vy -= 9.8 * dt;
    r.x += r.vx * dt; r.y += r.vy * dt; r.z += r.vz * dt;
    spawnFW(r.x, r.y, r.z, rand(-1, 1), rand(-2, 0), rand(-1, 1), 0.5, _fwc.set('#ffd8a0'), 2, 4, 1);
    if (r.t >= r.T) { fwBurst(r.x, r.y, r.z, r.small, r.c); rockets.splice(i, 1); }
  }
  let any = false;
  for (let i = 0; i < FW_N; i++) {
    const p = fwP[i];
    if (p.age >= p.life) { if (fwPos[i * 3 + 1] !== -999) fwPos[i * 3 + 1] = -999; continue; }
    any = true;
    p.age += dt;
    const k = Math.exp(-p.drag * dt);
    p.vx *= k; p.vy = p.vy * k - p.grav * dt; p.vz *= k;
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    let f = Math.min(1, 1.8 * (1 - p.age / p.life));
    if (p.tw && p.age > p.life * 0.4) f *= 0.4 + 0.6 * (Math.sin(p.age * 45 + i) > 0 ? 1 : 0.2);
    f *= 0.55 + 0.45 * (1 - dayF);
    fwPos[i * 3] = p.x; fwPos[i * 3 + 1] = p.y; fwPos[i * 3 + 2] = p.z;
    fwCol[i * 3] = p.r * f; fwCol[i * 3 + 1] = p.g * f; fwCol[i * 3 + 2] = p.b * f;
  }
  fwPoints.visible = any || rockets.length > 0;
  fwGeo.attributes.position.needsUpdate = true;
  fwGeo.attributes.color.needsUpdate = true;
}

function updateWorldObjects(dt) {
  // arrow toward the next stop
  const g = tourTarget().sea;
  const dx = g.x - B.x, dz = g.z - B.z;
  arrow.visible = state.mode === 'play' && state.camMode !== 2;
  arrow.position.set(B.x, B.y + 32 + Math.sin(time * 3) * 0.5, B.z);
  arrow.rotation.y = Math.atan2(dx, dz);
  for (const f of animated) f(dt);

  // dolphins riding the bow wave
  podTimer -= dt;
  if (!pod.active && podTimer <= 0) {
    const sy = Math.sin(B.yaw), cy = Math.cos(B.yaw), side = rng() < 0.5 ? -1 : 1;
    pod.active = true; pod.t = 0; pod.dx = sy; pod.dz = cy;
    pod.x = B.x + sy * 70 - cy * side * 22; pod.z = B.z + cy * 70 + sy * side * 22;
    pod.speed = clamp(B.speed, 8, 25);
    pod.members.forEach((m) => { m.mesh.visible = true; });
  }
  if (pod.active) {
    pod.t += dt;
    const rel = (B.x - pod.x) * pod.dx + (B.z - pod.z) * pod.dz + 40;
    pod.speed = damp(pod.speed, clamp(B.speed + rel * 0.08, 7, 28), 0.5, dt);
    pod.x += pod.dx * pod.speed * dt; pod.z += pod.dz * pod.speed * dt;
    const blocked = islands.some((o) => Math.hypot(o.x - pod.x, o.z - pod.z) < o.r * 1.4 + 10) || landSD(pod.x, pod.z) > -15;
    for (const m of pod.members) {
      const px = pod.x - pod.dz * m.lat + pod.dx * m.fwd, pz = pod.z + pod.dx * m.lat + pod.dz * m.fwd;
      const ph = pod.t * 1.7 + m.phase, s = Math.sin(ph);
      const fade = pod.t > 22 || blocked ? -4 : 0;
      m.mesh.position.set(px, waterHeight(px, pz) + s * 2.4 - 0.8 + fade, pz);
      m.mesh.rotation.set(-Math.cos(ph) * 0.75, Math.atan2(pod.dx, pod.dz), 0);
      const up = s > 0.35;
      if (up !== m.prevUp && fade === 0) splashBurst(px, pz, 10, 3, 2);
      m.prevUp = up;
    }
    if (pod.t > 23 || (blocked && pod.t > 1)) { pod.active = false; podTimer = rand(20, 40); pod.members.forEach((m) => (m.mesh.visible = false)); }
  }
  for (const gl of gulls) {
    gl.a += gl.sp * dt;
    gl.g.position.set(gl.cx + Math.cos(gl.a) * gl.rad, gl.h + Math.sin(time * 0.7 + gl.ph) * 2, gl.cz + Math.sin(gl.a) * gl.rad);
    const tx = -Math.sin(gl.a) * Math.sign(gl.sp), tz = Math.cos(gl.a) * Math.sign(gl.sp);
    gl.g.rotation.set(0, Math.atan2(tx, tz), -0.25 * Math.sign(gl.sp));
    const fl = Math.sin(time * 7 + gl.ph) * 0.55;
    gl.l.rotation.z = fl; gl.r.rotation.z = -fl;
  }
}

function updateParticles(dt) {
  for (let i = 0; i < WAKE_N; i++) {
    const w = wake[i];
    if (w.age >= w.life) { if (w.age < 1e9) { wakeMesh.setMatrixAt(i, _m.makeScale(0, 0, 0)); w.age = 1e10; } continue; }
    w.age += dt;
    w.x += w.vx * dt; w.z += w.vz * dt;
    const k = Math.exp(-0.6 * dt); w.vx *= k; w.vz *= k;
    const t = w.age / w.life;
    const s = w.s0 + w.grow * w.age;
    _p.set(w.x, waterHeight(w.x, w.z) + 0.15, w.z);
    _q.setFromAxisAngle(_up, w.rot + w.age * 0.1);
    _s.set(s, 1, s);
    wakeMesh.setMatrixAt(i, _m.compose(_p, _q, _s));
    const camD = Math.hypot(w.x - camera.position.x, w.z - camera.position.z);
    const a = w.a * (1 - t) * (1 - t) * Math.min(1, w.age * 5) * 0.75 * (1 - smooth(350, 900, camD));
    wakeMesh.setColorAt(i, _c.setRGB(a, 0.15 + 0.8 * dayF, 0));
  }
  wakeMesh.instanceMatrix.needsUpdate = true;
  wakeMesh.instanceColor.needsUpdate = true;

  for (let i = 0; i < SPRAY_N; i++) {
    const p = sprayP[i];
    if (p.age >= p.life) { if (sprayPos[i * 3 + 1] !== -999) sprayPos[i * 3 + 1] = -999; continue; }
    p.age += dt;
    p.vy -= 9.8 * dt;
    if (p.drag) { const k = Math.exp(-p.drag * dt); p.vx *= k; p.vy *= k; p.vz *= k; }
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    const f = Math.max(0, 1 - p.age / p.life) * (0.25 + 0.75 * dayF);
    sprayPos[i * 3] = p.x; sprayPos[i * 3 + 1] = p.y; sprayPos[i * 3 + 2] = p.z;
    sprayCol[i * 3] = p.r * f; sprayCol[i * 3 + 1] = p.g * f; sprayCol[i * 3 + 2] = p.b * f;
  }
  sprayGeo.attributes.position.needsUpdate = true;
  sprayGeo.attributes.color.needsUpdate = true;

  for (const p of smoke) {
    if (!p.s.visible) continue;
    p.age += dt;
    if (p.age >= p.life) { p.s.visible = false; continue; }
    const t = p.age / p.life;
    p.s.position.x += p.vx * dt; p.s.position.y += p.vy * dt; p.s.position.z += p.vz * dt;
    const k = Math.exp(-1.2 * dt); p.vx *= k; p.vz *= k; p.vy = p.vy * k + 0.4 * dt;
    p.s.scale.setScalar(p.s0 + p.grow * Math.sqrt(p.age) * 2);
    const op = p.op * (1 - t) * Math.min(1, p.age * 6);
    p.mat.opacity = op;
  }
  flashLight.intensity *= Math.exp(-14 * dt);

  if (rainMat.opacity > 0.01) {
    rain.visible = true;
    const cx = camera.position.x, cy = camera.position.y, cz = camera.position.z;
    const wx = 6, wz = 3;
    for (let i = 0; i < RAIN_N; i++) {
      const d = rainDrops[i];
      d.y -= d.v * dt; d.x += wx * dt; d.z += wz * dt;
      if (d.y < -20) { d.y = rand(30, 50); d.x = rand(-80, 80); d.z = rand(-80, 80); }
      if (d.x > 80) d.x -= 160; if (d.z > 80) d.z -= 160;
      const o = i * 6;
      rainPos[o] = cx + d.x; rainPos[o + 1] = cy + d.y; rainPos[o + 2] = cz + d.z;
      rainPos[o + 3] = cx + d.x - wx * 0.03; rainPos[o + 4] = cy + d.y + d.v * 0.035; rainPos[o + 5] = cz + d.z - wz * 0.03;
    }
    rainGeo.attributes.position.needsUpdate = true;
  } else rain.visible = false;
}

// ---------- camera ----------
const camTarget = new THREE.Vector3(), camLook = new THREE.Vector3(), _look = new THREE.Vector3();
let orbit = 0.6;
function desiredCam(out, look) {
  const fx = Math.sin(B.yaw), fz = Math.cos(B.yaw);
  const sp = B.speed;
  const mode = state.mode === 'menu' ? 3 : state.camMode;
  if (mode === 0 || mode === 1) {
    const dist = (mode === 0 ? 105 : 62) + sp * 0.8;
    const h = mode === 0 ? 34 : 17;
    // let the mouse swing the camera a bit to look where you aim
    const swing = mouse.has && !isTouch ? -mouse.x * 0.9 : 0;
    const cs = Math.cos(swing), sn = Math.sin(swing);
    const vx = fx * cs - fz * sn, vz = fz * cs + fx * sn;
    const up = fwCam;
    out.set(B.x - vx * dist, B.y + h - up * h * 0.3, B.z - vz * dist);
    look.set(B.x + vx * (45 + up * 50), B.y + 6 + up * 30, B.z + vz * (45 + up * 50));
    return 2.2;
  }
  if (mode === 2) {
    _p.copy(parts.bridgeCam).applyEuler(ship.rotation).add(ship.position); out.copy(_p);
    const swing = mouse.has && !isTouch ? -mouse.x * 1.4 : 0;
    _p.set(Math.sin(-swing) * 100, 15 + (mouse.has ? mouse.y * 30 : 0), Math.cos(swing) * 100).applyEuler(ship.rotation).add(ship.position);
    look.copy(_p);
    return 40;
  }
  out.set(B.x + Math.sin(orbit) * 150, B.y + 34 + Math.sin(orbit * 0.7) * 16, B.z + Math.cos(orbit) * 150);
  look.set(B.x, B.y + 10, B.z);
  return 2;
}
function snapCamera() { desiredCam(camTarget, camLook); camera.position.copy(camTarget); camera.lookAt(camLook); }
function updateCamera(dt) {
  orbit += dt * (state.mode === 'menu' ? 0.06 : 0.1);
  const rate = desiredCam(camTarget, _look);
  camera.position.x = damp(camera.position.x, camTarget.x, rate, dt);
  camera.position.z = damp(camera.position.z, camTarget.z, rate, dt);
  camera.position.y = damp(camera.position.y, camTarget.y, rate * 0.8, dt);
  camLook.x = damp(camLook.x, _look.x, rate * 1.5, dt);
  camLook.y = damp(camLook.y, _look.y, rate * 1.5, dt);
  camLook.z = damp(camLook.z, _look.z, rate * 1.5, dt);
  const minY = Math.max(waterHeight(camera.position.x, camera.position.z), terrainHeight(camera.position.x, camera.position.z) + 2) + 2;
  if (camera.position.y < minY) camera.position.y = minY;
  camera.lookAt(camLook);
  if (state.shake > 0) {
    const s = state.shake * 0.8;
    camera.position.x += rand(-s, s); camera.position.y += rand(-s, s); camera.position.z += rand(-s, s);
    state.shake = Math.max(0, state.shake - dt * 1.5);
  }
  const fov = 55 + clamp(B.speed, 0, 25) * 0.25 + (B.boosting ? 5 : 0);
  camera.fov = damp(camera.fov, fov, 2, dt);
  camera.updateProjectionMatrix();
}

// ---------- HUD ----------
const mm = $('minimap'), mctx = mm.getContext('2d');
function updateHUD(dt) {
  if (state.mode !== 'play') return;
  $('spd').textContent = Math.round(B.speed * 1.944);
  $('thr').style.width = `${Math.abs(B.throttle) * 100}%`;
  $('thr').parentElement.classList.toggle('rev', B.throttle < -0.02);
  $('nit').style.width = `${B.nitro * 100}%`;
  $('nit').parentElement.classList.toggle('full', B.nitro > 0.98);
  $('rel').style.width = `${state.reload * 100}%`;
  $('rel').parentElement.classList.toggle('full', state.reload >= 1);
  let hdg = ((Math.PI - B.yaw) * 180) / Math.PI; hdg = ((hdg % 360) + 360) % 360;
  const dirs = ['北', '東北', '東', '東南', '南', '西南', '西', '西北'];
  $('heading').textContent = `${dirs[Math.round(hdg / 45) % 8]} ${String(Math.round(hdg)).padStart(3, '0')}°`;

  // round chart, heading-up
  // drawn in a 180×180 logical space onto a low-resolution canvas (pixel look)
  const W = 180, cx = W / 2, cy = W / 2, S = (W / 2) / 1300;
  mctx.setTransform(mm.width / W, 0, 0, mm.width / W, 0, 0);
  const sy = Math.sin(B.yaw), cyw = Math.cos(B.yaw);
  const proj = (x, z) => {
    const dx = x - B.x, dz = z - B.z;
    const f = dx * sy + dz * cyw, r = -dx * cyw + dz * sy;
    return [cx + r * S, cy - f * S];
  };
  mctx.clearRect(0, 0, W, W);
  mctx.save();
  mctx.beginPath(); mctx.arc(cx, cy, W / 2 - 1, 0, Math.PI * 2); mctx.clip();
  mctx.fillStyle = '#cfe7ee'; mctx.fillRect(0, 0, W, W);
  mctx.strokeStyle = 'rgba(30,96,145,0.18)'; mctx.lineWidth = 1;
  for (const r of [0.33, 0.66]) { mctx.beginPath(); mctx.arc(cx, cy, (W / 2) * r, 0, Math.PI * 2); mctx.stroke(); }
  mctx.fillStyle = '#f3e6c4'; mctx.strokeStyle = '#b89c66'; mctx.lineWidth = 1.2;
  mctx.beginPath();
  TW_COAST.forEach((p, i) => { const [x, y] = proj(p.x, p.z); i ? mctx.lineTo(x, y) : mctx.moveTo(x, y); });
  mctx.closePath(); mctx.fill(); mctx.stroke();
  for (const is of islands) { const [x, y] = proj(is.x, is.z); mctx.beginPath(); mctx.arc(x, y, Math.max(2, is.r * S * 1.05), 0, Math.PI * 2); mctx.fill(); mctx.stroke(); }
  // dashed course line to the next stop
  const tg = tourTarget().sea, [tx, ty] = proj(tg.x, tg.z);
  mctx.strokeStyle = '#e76f51'; mctx.lineWidth = 1.5; mctx.setLineDash([4, 4]);
  mctx.beginPath(); mctx.moveTo(cx, cy); mctx.lineTo(tx, ty); mctx.stroke(); mctx.setLineDash([]);
  drawTourMinimap(mctx, proj);
  if (aimValid) { const [x, y] = proj(aim.x, aim.z); mctx.strokeStyle = '#e76f51'; mctx.lineWidth = 1.5; mctx.beginPath(); mctx.arc(x, y, 3.5, 0, Math.PI * 2); mctx.stroke(); }
  if (pod.active) { mctx.fillStyle = '#1e6091'; const [x, y] = proj(pod.x, pod.z); mctx.beginPath(); mctx.arc(x, y, 2.5, 0, Math.PI * 2); mctx.fill(); }
  mctx.restore();
  const nAng = Math.PI - B.yaw;
  const nxp = cx + Math.sin(-nAng) * (W / 2 - 13), nyp = cy - Math.cos(-nAng) * (W / 2 - 13);
  mctx.fillStyle = '#e76f51'; mctx.font = '16px Cubic11, sans-serif'; mctx.textAlign = 'center'; mctx.textBaseline = 'middle';
  mctx.fillText('北', nxp, nyp);
  // ship
  mctx.fillStyle = '#1f2a37';
  mctx.beginPath(); mctx.moveTo(cx, cy - 9); mctx.lineTo(cx + 3.5, cy - 2); mctx.lineTo(cx + 3, cy + 8); mctx.lineTo(cx - 3, cy + 8); mctx.lineTo(cx - 3.5, cy - 2); mctx.closePath(); mctx.fill();
}

// ---------- main loop ----------
function step(dt) {
  time += dt;
  updateEnvironment(dt);
  updateShip(dt);
  updateWorldObjects(dt);
  updateCamera(dt);
  updateAim(dt);
  updateReload(dt);
  updateTour(dt);
  updateFireworks(dt);
  updateParticles(dt);
  updateHUD(dt);
}
const clock = new THREE.Clock();
function frame() {
  const dt = Math.min(clock.getDelta(), 1 / 20);
  if (state.mode !== 'pause') step(dt);
  oceanUniforms.uTime.value = time;
  oceanUniforms.uAmp.value = waveAmp;
  oceanUniforms.uCam.value.copy(camera.position);
  ocean.position.set(camera.position.x, 0, camera.position.z);
  sky.position.copy(camera.position);
  const sl = parts.searchlight;
  sl.getWorldPosition(oceanUniforms.uHeadPos.value);
  sl.target.getWorldPosition(tmpV);
  oceanUniforms.uHeadDir.value.copy(tmpV).sub(oceanUniforms.uHeadPos.value).normalize();
  renderFrame();
  requestAnimationFrame(frame);
}

window.addEventListener('resize', resizeRender);
document.addEventListener('visibilitychange', () => { if (document.hidden && state.mode === 'play') togglePause(); });

// debug hook for automated checks
window.__game = {
  state, B, tourState, landSD, coastSD, keys, mouse, camera, startGame, fireBig, fireSmall, toggleTourList, showSpot, setShip,
  get tour() { return TOUR_SPOTS; },
  get time() { return time; },
  // advance the simulation without rendering (each(): optional per-step callback)
  sim(sec, each, dt = 1 / 30) { for (let t = 0; t < sec; t += dt) { if (each) each(); step(dt); } },
};

setShip(new URLSearchParams(location.search).get('ship') || store.get('tb_ship', 'cruise'));
resetShip();
B.y = waterHeight(B.x, B.z) - 0.4;
{
  const n = tourState.visited.size;
  $('menuStamps').textContent = n ? `已集章 ${n} / ${TOUR_SPOTS.length}` : `共 ${TOUR_SPOTS.length} 個景點等你集章`;
}
// URL options, e.g. ?play&cam=3&tod=10&weather=2
{
  const q = new URLSearchParams(location.search);
  if (q.has('tod')) state.tod = clamp(parseFloat(q.get('tod')) || 0, 0, 23.99);
  if (q.has('weather')) { state.weather = clamp(parseInt(q.get('weather'), 10) || 0, 0, 2); const W = WEATHERS[state.weather]; waveAmp = W.amp; state.cloud = W.cloud; state.storm = W.storm; }
  if (q.has('play')) startGame();
  if (q.has('cam')) state.camMode = clamp(parseInt(q.get('cam'), 10) || 0, 0, 3);
}
updateEnvironment(0);
snapCamera();
frame();
requestAnimationFrame(() => $('loading').classList.add('done'));
setTimeout(() => $('loading').classList.add('done'), 500);
