// 航海遊戲的研發順序與平衡值，非實艦參數或艦級繼承關係。
export const TYPES = {
  DD: {
    name: '驅逐艦',
    role: '航速快，迴轉半徑小，適合手動穿越狹窄的近岸航道。',
    kit: '高速護航',
    protection: '輕型',
    bonus: '加速消耗減少 25%',
  },
  CL: {
    name: '巡洋艦',
    role: '兼顧航速與轉向，離開彎道後很快就能再次加速。',
    kit: '遠洋巡弋',
    protection: '中型',
    bonus: '加速能量回復快 50%',
  },
  BB: {
    name: '戰艦',
    role: '船體沉穩，轉向需要提前量。風浪中的甲板依然平穩。',
    kit: '艦隊主力',
    protection: '重型',
    bonus: '風浪造成的橫搖減少 40%',
  },
  CV: {
    name: '航空母艦',
    role: '寬闊的飛行甲板上視野遼闊，長程航線更容易掌握方向。',
    kit: '航空支援',
    protection: '中型',
    bonus: '小海圖顯示範圍增加 50%',
  },
};
export const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI'];
const branches = {
  DD: [
    ['mutsuki', '睦月', 81, 87, 20, 45],
    ['fubuki', '吹雪', 84, 92, 22, 54],
    ['kagero', '陽炎', 86, 90, 25, 62],
    ['yukikaze', '雪風', 87, 95, 26, 66],
    ['akizuki', '秋月', 82, 89, 32, 70],
    ['shimakaze', '島風', 99, 93, 24, 74],
  ],
  CL: [
    ['kuma', '球磨', 78, 78, 39, 48],
    ['sendai', '川內', 80, 80, 40, 55],
    ['myoko', '妙高', 77, 72, 52, 65],
    ['takao', '高雄', 80, 76, 56, 73],
    ['mogami', '最上', 82, 78, 53, 76],
    ['tone', '利根', 83, 79, 60, 77],
  ],
  BB: [
    ['kongo', '金剛', 72, 58, 72, 79],
    ['haruna', '榛名', 73, 60, 74, 80],
    ['fuso', '扶桑', 58, 55, 81, 84],
    ['nagato', '長門', 64, 52, 87, 88],
    ['musashi', '武藏', 63, 45, 98, 97],
    ['yamato', '大和', 65, 46, 99, 99],
  ],
  CV: [
    ['hosho', '鳳翔', 59, 68, 32, 42],
    ['akagi', '赤城', 74, 56, 55, 75],
    ['kaga', '加賀', 63, 53, 63, 79],
    ['soryu', '蒼龍', 79, 66, 45, 78],
    ['hiryu', '飛龍', 80, 65, 48, 82],
    ['shokaku', '翔鶴', 82, 63, 57, 90],
  ],
};
const covers = new Set(['shimakaze', 'takao', 'kongo', 'akagi']);
export const panorama = (ship) => covers.has(ship.id) ? 'art/panorama/' + ship.id + '.webp' : ship.art;
export const modelArt = (ship) => 'art/models/' + ship.id + '.webp';
const featured = ['shimakaze', 'kongo', 'akagi', 'takao', 'yamato', 'yukikaze'];
export const SHIPS = Object.entries(branches).flatMap(([type, list]) =>
  list.map(([id, name, speed, agility, armor, arms], index) => ({
    id,
    name,
    type,
    index,
    tier: ROMAN[index],
    speed,
    agility,
    armor,
    arms,
    prev: list[index - 1]?.[0],
    cost: [0, 100, 180, 260, 360, 480][index],
    starter: !index || featured.slice(0, 4).includes(id),
    art: 'art/' + id + '.webp',
  })),
);
export const BY_ID = Object.fromEntries(SHIPS.map((s) => [s.id, s]));
export const ROSTER = [...featured.map((id) => BY_ID[id]), ...SHIPS.filter((s) => !featured.includes(s.id))];

export const CHRONICLE = { name: '艦歷航程', start: 0, end: 3, story: true };
export const VOYAGES = [
  { name: '東北角巡航', start: 0, end: 4, desc: '從基隆外海啟航，沿著燈塔與海岬駛向龜山島。' },
  { name: '縱越東海岸', start: 5, end: 8, desc: '循著斷崖往南，從清水斷崖到三仙台的八拱橋。' },
  { name: '南方島嶼', start: 9, end: 12, desc: '跨越綠島與蘭嶼之間的深海，繞過鵝鑾鼻。' },
  { name: '澎湖遠航', start: 13, end: 17, desc: '從小琉球北上，駛過西南沿海，最後橫渡澎湖水道。' },
  { name: '北海岸歸途', start: 18, end: 21, desc: '從高美濕地出發，繞行北海岸，終點是野柳。' },
  { name: '環島長航', start: 0, end: 21, desc: '串起五段航程，一次走遍臺灣本島及離島 22 處航點。' },
];
export const legReward = 40;
export const finishReward = 100;
export const totalReward = (v) => (v.end - v.start + 1) * legReward + finishReward;
