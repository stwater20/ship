import { SHIPS } from '../fleet.js';

const clerk = '港務員 · 澪';
const mechanic = '技師 · 阿澤';
const grocer = '商販 · 小杏';
const sailor = '水手 · 阿青';
const sites = ['yard', 'factory', 'dock', 'office', 'expedition'];

// IDs are saved in the port log. Display order is independent of claim order.
const jobs = [
  [
    'paws',
    clerk,
    '沾墨的腳印',
    '橘貓剛才一腳踩進我的印泥。你去港裡繞一圈，看看牠把小梅花蓋到哪幾家了？',
    '走訪 3 處不同設施',
    'visits',
    3,
    15,
  ],
  [
    'keel',
    mechanic,
    '船底的一枚硬幣',
    '我把女兒的幸運硬幣藏在船台下。等新船下水，就能帶她去找回來了。',
    '建造 1 艘船，或集齊全艦',
    'built',
    1,
    25,
  ],
  [
    'stamp',
    mechanic,
    '第一張合格證',
    '新刻的鋼印到貨了。等工廠交出第一件成品，你按住紙角，我來敲。',
    '在工廠開發裝備 1 次',
    'developed',
    1,
    20,
  ],
  [
    'post',
    grocer,
    '一封有魚乾味的信',
    '我把回郵信封夾在魚乾箱裡寄去外島了。遠征回來時，記得去郵袋裡翻翻。',
    '完成 1 趟遠征並回港',
    'trips',
    1,
    20,
  ],
  [
    'wake',
    sailor,
    '白線畫到哪裡',
    '第一次跟船時，我以為尾流會一路連回碼頭。你跑完一場演習，回來告訴我它在哪兒消失。',
    '結束 1 場出擊演習，勝負不限',
    'sorties',
    1,
    15,
  ],
  [
    'fifth',
    clerk,
    '第五個飯盒',
    '食堂每天都多留一份熱飯給支援艦。你把名字填進編隊名冊，我好叫老闆開飯。',
    '在編隊中派遣 1 艘支援艦',
    'support',
    1,
    20,
  ],
  [
    'bell',
    sailor,
    '霧裡的晚鐘',
    '朝霧群島的鐘聲隔著霧能傳好遠。等第四場演習結束，幫我記下最後一聲鐘響的時間。',
    '通過第 4 關朝霧群島',
    'cleared',
    4,
    35,
  ],
  [
    'paint',
    mechanic,
    '三道油漆印',
    '整備過的船，我會在工具櫃上補一道藍漆。湊齊三道，就能蓋住上回搬家刮出的痕跡。',
    '讓 3 艘不同的艦艇各整備至少 1 次',
    'refitted',
    3,
    40,
  ],
  [
    'deck',
    sailor,
    '甲板上的長椅',
    '我和弟弟分在兩艘航母上。把我們排進同一隊吧，這次總算能一起看日出了。',
    '讓第一艦隊同時編入 2 艘航母',
    'carriers',
    2,
    35,
  ],
  [
    'recipe',
    grocer,
    '第四種咖哩',
    '四座島上的咖哩店，一家加蘋果，一家放咖啡。趁遠征替我打聽剩下兩家用什麼提味。',
    '累積完成 4 趟遠征',
    'trips',
    4,
    45,
  ],
  [
    'whistle',
    mechanic,
    '船台小樂隊',
    '女兒聽過下水的汽笛，說想湊三個音，吹一首給橘貓聽的歌。就差你的新船了。',
    '累積建造 3 艘船，或集齊全艦',
    'built',
    3,
    55,
  ],
  [
    'mugs',
    grocer,
    '靠窗那一排',
    '老客人把船名寫在琺瑯杯底，說下次還會再來。靠窗的架子剛好能掛一打。',
    '收藏 12 艘不同的艦艇',
    'owned',
    12,
    45,
  ],
  [
    'ledger',
    clerk,
    '藍色複寫紙',
    '工廠送來的單子一張比一張淡。等第五份開發紀錄送到，我就把這疊複寫紙換了。',
    '累積開發或升級裝備 5 次',
    'developed',
    5,
    55,
  ],
  [
    'parcels',
    grocer,
    '會回信的島',
    '收到第八袋回信就能把店裡的牆貼滿。最上面那排空著，留給你帶回來的明信片。',
    '累積完成 8 趟遠征',
    'trips',
    8,
    75,
  ],
  [
    'album',
    sailor,
    '一張也不能少',
    '我想做本剪影相簿送給弟弟。二十四艘船都來過這座港，他就能靠著輪廓猜船名了。',
    '集齊 24 艘艦艇',
    'owned',
    24,
    100,
  ],
  [
    'lights',
    clerk,
    '一直亮著的燈',
    '你走訪五片海域的日子裡，我每晚都把燈留著。最後一趟回港時，換你來點亮它吧。',
    '通過第 20 關歸港航道',
    'cleared',
    20,
    120,
  ],
];

const jobIds = jobs.map(([id]) => id);
const count = (n) => (Number.isSafeInteger(n) && n > 0 ? n : 0);
function unique(values, allowed) {
  return Array.isArray(values) ? [...new Set(values.filter((v) => allowed.includes(v)))] : [];
}

export function restorePort(value) {
  return {
    claimed: unique(value?.claimed, jobIds),
    built: count(value?.built),
    developed: count(value?.developed),
    trips: count(value?.trips),
    visited: unique(value?.visited, sites),
  };
}

export function requests(g) {
  const port = restorePort(g.port);
  const owned = SHIPS.filter(({ id }) => g.ships?.[id]);
  const metrics = {
    visits: port.visited.length,
    // A previous save may have collected every hull before the yard existed.
    built: owned.length === SHIPS.length ? SHIPS.length : port.built,
    developed: port.developed,
    trips: port.trips,
    sorties: count(g.sorties),
    cleared: count(g.cleared),
    support: Number(owned.some(({ id }) => id === g.support)),
    carriers: owned.filter(({ type, id }) => type === 'CV' && g.team?.includes(id)).length,
    refitted: owned.filter(({ id }) => g.ships[id].tune > 0).length,
    owned: owned.length,
  };
  return jobs.map(([id, who, title, story, goal, metric, target, steel]) => {
    const claimed = port.claimed.includes(id);
    // An already completed commission stays complete when the fleet changes.
    const progress = claimed ? target : Math.min(target, metrics[metric]);
    return {
      id,
      who,
      title,
      story,
      goal,
      progress,
      target,
      steel,
      claimed,
      ready: !claimed && progress === target,
    };
  });
}

export function claim(g, id) {
  const job = requests(g).find((item) => item.id === id);
  if (!job?.ready) return false;
  if (!Array.isArray(g.port?.claimed)) g.port = restorePort(g.port);
  g.port.claimed.push(id);
  g.steel += job.steel;
  return true;
}

export function portRank(g) {
  const n = restorePort(g.port).claimed.length;
  if (n === jobs.length) return '星潮港長';
  if (n >= 12) return '母港大管家';
  if (n >= 7) return '潮汐領航員';
  if (n >= 3) return '碼頭熟客';
  return '見習港務員';
}
