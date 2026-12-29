// The MPB passenger register pairs Chinese and English names. Fleet pages below
// supply silhouettes and published dimensions (metres). No network calls here.
const register = 'https://www.motcmpb.gov.tw/PassengerShip?NodeId=610&SiteId=1';
const entries = new Map();
function normalize(name) {
  if (typeof name !== 'string') return '';
  return name
    .normalize('NFKC')
    .toUpperCase()
    .replaceAll('台', '臺')
    .replace(/[\s.-]/g, '')
    .replace(/@+$/, '')
    .replace(/NO(?=\d+$)/, '');
}
function group(kind, label, source, names, length, beam) {
  const profile = { kind, label, source };
  if (length && beam) Object.assign(profile, { length, beam });
  for (const name of names) entries.set(normalize(name), Object.freeze(profile));
}

// Donggang and Yanpu. A fast monohull and a wave-piercing catamaran can
// report the same speed. Use the operator's fleet list, never live SOG.
const east = 'https://www.tungliu.com/3';
group('catamaran', '雙體客輪', east, ['飛馬3號', '飛馬三號', 'FEI MA 3'], 30.95, 10);
group('catamaran', '雙體客輪', east, ['翔信', '翔信輪', 'SHIANG SHIN']);
group('express', '快速客輪', east, [
  '光輝',
  '光輝輪',
  'GUANG HUI',
  '誠翔',
  '誠翔輪',
  'CHERNG SHYANG',
  '群益',
  '群益輪',
  'CHYUN YI',
  '東昇11號',
  'DONG SHENG 11',
]);
for (const n of [1, 2, 3]) {
  group('express', '快速客輪', 'https://www.tfexpress.com.tw/about.html', [
    '泰富' + n + '號',
    'TAIFU NO.' + n,
  ]);
  group('passenger', '交通船', 'https://www.leucosapphire.com/', [
    '藍白' + n + '號',
    'LEUCO SAPPHIRE NO.' + n,
  ]);
  group('passenger', '交通船', register, ['大福' + n + '號', 'DAFU NO.' + n]);
}
group('passenger', '交通船', register, ['琉興', '琉興號', 'LIU XIN']);

// Kaohsiung harbour. A vessel profile does not imply a current route.
const city = 'https://takao.kcg.gov.tw/article/';
const ferries =
  'https://orgws.kcg.gov.tw/001/KcgOrgUploadFiles/316/relfile/0/65067/4eae6b85-2cf4-4f84-b944-a89a04085f2b.pdf';
group('vehicle', '港內渡輪', ferries, [
  '健康',
  '健康輪',
  'HEALTH',
  '幸福',
  '幸福輪',
  'SHING FU',
  '快樂',
  '快樂輪',
  'HAPPINESS',
  '旗鼓',
  '旗鼓輪',
  'CHI KUO',
  '旗鼓1號',
  '旗鼓一號',
  'CHI GU NO.1',
  '旗鼓2號',
  '旗鼓二號',
  'CHI GU NO.2',
]);
group('vehicle', '電動渡輪', city + '346', ['旗福1號', '旗福一號', 'CHI FU NO.1']);
group(
  'vehicle',
  '電動渡輪',
  'https://www.ssf.com.tw/zh-TW/product/passenger_boat-87gt.html',
  ['旗福2號', '旗福二號', 'CHI FU NO.2'],
  25.2,
  6.5,
);
group(
  'vehicle',
  '港內渡輪',
  'https://cissearch.kcc.gov.tw/Upload/Attachment/公報資料/高雄市議會/12卷/4期/12卷4期02565起頁02700迄頁.pdf#page=3',
  ['平安', '平安輪', 'PING AN'],
);
group('launch', '文化遊艇', city + '3672', [
  '保庇',
  '保庇號',
  'PAO PI',
  '海汕',
  '海汕號',
  'HAI SAN',
  '烏金',
  '烏金號',
  'WU CHIN',
]);
group('sightseeing', '觀光船', city + '1651', ['光榮', '光榮輪', 'GUANG RONG', '真愛', '真愛輪', 'JEN AY']);
group('sightseeing', '觀光船', city + '346', ['高雄輪']);

// Penghu and Matsu services.
group(
  'passenger',
  '客貨船',
  'https://www.motc.gov.tw/ch/app/data/view?id=14&module=news&serno=202208230004',
  ['澎湖', '澎湖輪', 'PENGHU'],
  120,
  21,
);
const matsu = 'https://etravel.matsu.gov.tw/inter_island_flight_schedules';
group('passenger', '客貨船', matsu, ['新臺馬', '新臺馬輪', 'NEW TAIMA'], 101.5, 16);
group('passenger', '客貨船', matsu, ['臺馬之星', 'TAIMA STAR'], 104.6, 16);
group('passenger', '客船', matsu, ['東海明珠', 'TUNGHAI PEARL'], 40, 8.2);
group('express', '快速客輪', matsu, ['南北之星', 'SOUTH-NORTH STAR'], 50, 8.5);
group('express', '快速客輪', 'https://www.matsu-news.gov.tw/news/article/198740', [
  '南北之星2號',
  'SOUTH-NORTH STAR 2',
]);

// Selected international passenger ships listed by Taiwan International Ports.
group(
  'cruise',
  '郵輪',
  'https://www.msccruises.com/int/our-cruises/ships/msc-bellissima',
  ['地中海榮耀', '地中海榮耀號', 'MSC BELLISSIMA'],
  316,
  43,
);
group(
  'cruise',
  '郵輪',
  'https://cruise.twport.com.tw/Sailing-List.aspx?a=2587&aId=&e_date=2027-02-04&hId=5&l=1&naId=0&npId=0&q=&s_date=2027-01-15',
  ['探索星號', 'STAR NAVIGATOR', '銀妙號', 'SILVER MUSE'],
);
group('cruise', '郵輪', 'https://cruise.twport.com.tw/Articles.aspx?a=2633&l=1', [
  '盛世公主',
  'MAJESTIC PRINCESS',
  '藍寶石公主',
  'SAPPHIRE PRINCESS',
  '鑽石公主',
  'DIAMOND PRINCESS',
  '珊瑚公主',
  'CORAL PRINCESS',
  '尋夢公主',
  'DISCOVERY PRINCESS',
  '歌詩達幸運號',
  'COSTA FORTUNA',
  '海洋贊禮號',
  'OVATION OF THE SEAS',
  '海洋量子號',
  'QUANTUM OF THE SEAS',
  '海洋水手號',
  'MARINER OF THE SEAS',
  '海洋航行者',
  'VOYAGER OF THE SEAS',
]);

const generic = Object.freeze({ kind: 'passenger', label: '客船' });
export function vesselProfile(boat) {
  return entries.get(normalize(boat?.name)) ?? generic;
}
