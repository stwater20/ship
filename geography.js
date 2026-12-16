// Shared deterministic landscape and sightseeing data. No renderer required.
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

// lon/lat → world units (x = east, -z = north); 8 units per km
const GEO = { lon0: 120.95, lat0: 23.7, S: 8 };
const geo = (lon, lat) => ({ x: (lon - GEO.lon0) * 101.9 * GEO.S, z: -(lat - GEO.lat0) * 110.8 * GEO.S });

// ---------- world layout ----------
function distToSeg(px, pz, a, b) {
  const vx = b.x - a.x, vz = b.z - a.z;
  const t = clamp(((px - a.x) * vx + (pz - a.z) * vz) / (vx * vx + vz * vz), 0, 1);
  return Math.hypot(px - (a.x + vx * t), pz - (a.z + vz * t));
}
// home port: off Keelung
const START = { ...geo(121.809, 25.328), yaw: -0.28 };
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

// coast incl. outlying islands: + on land
function coastSD(x, z) {
  let s = landSD(x, z);
  for (const is of islands) {
    const dx = x - is.x, dz = z - is.z;
    s = Math.max(s, islandR(is, Math.atan2(dz, dx)) - Math.hypot(dx, dz));
  }
  return s;
}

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
  // The nearest offshore point on Guishan's west side overlaps the Waiao buoy.
  const sea = id === 'guishan' ? { x: lm.x + 80, z: lm.z } : seaPointFor(lm);
  return { id, name, region, desc, url, maps: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`, lm, sea };
});

export {
  mulberry32, rng, rand, clamp, GEO, geo, START, WORLD_X, WORLD_Z,
  islands, islandByName, islandR, TW_COAST, TW_RIDGE, TW_BOX,
  landSD, coastSD, TOUR_DATA, TOUR_SPOTS,
};
