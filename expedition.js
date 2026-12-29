import { BY_ID, ROSTER } from './fleet.js';

// A leg uses a tested weather / navigation lane from the escort exercises.
// Map IDs are stable save keys and not indexes into the single-battle medals.
export const passages = [
  [
    '港外燈塔',
    0,
    'kongo',
    'mutsuki',
    'survive',
    40,
    120,
    '夕陽把船影拉得很長。兩艦守住燈塔外的航道，等最後一艘補給船進港。',
  ],
  [
    '青礁灣',
    1,
    'takao',
    'akizuki',
    'leader',
    50,
    150,
    '秋月正試著引開注意。集中攻擊敵方旗艦高雄，便能穿過淺礁。',
  ],
  [
    '雙子岬',
    1,
    'tone',
    'fubuki',
    'clear',
    70,
    210,
    '繞向外海，利根與吹雪擋住去路。擊沉兩艦後可取得額外研發點。',
  ],
  [
    '雨幕海峽',
    2,
    'fuso',
    'mogami',
    'survive',
    50,
    180,
    '暴雨遮住海岸。注意僚艦的警示，及時切換防守，撐到風勢減弱。',
  ],
  [
    '碎浪灘',
    2,
    'nagato',
    'kagero',
    'clear',
    75,
    240,
    '風浪越過甲板。擊退長門和陽炎，從外側航道抵達北方灣口。',
  ],
  [
    '月白灣',
    3,
    'yamato',
    'yukikaze',
    'clear',
    80,
    400,
    '最後一戰。大和耐久降到一半時會提前重砲反擊，留一次閃避給這一刻。',
  ],
].map(([name, stage, a, b, goal, seconds, reward, story], id) => ({
  id,
  name,
  stage,
  goal,
  seconds,
  reward,
  story,
  enemies: [BY_ID[a], BY_ID[b]],
  short: goal === 'leader' ? '擊沉' + BY_ID[a].name : goal === 'clear' ? '殲滅雙艦' : '雙艦存活',
}));
export const legs = [[0], [1, 2], [3, 4], [5]];
export const upgrades = {
  reload: { name: '快速裝填', detail: '旗艦一般攻擊裝填時間縮短 20%', icon: 'rapid' },
  armor: { name: '加固艦體', detail: '兩艦受到的傷害降低 20%', icon: 'shield' },
  wing: { name: '協同射擊', detail: '僚艦攻擊傷害提高 30%', icon: 'formation' },
};
export const paints = {
  standard: { name: '原艦灰', hint: '初始塗裝' },
  indigo: { name: '紺海金浪', hint: '完成一次遠征' },
  frost: { name: '白潮', hint: '累計攻克六個海域' },
};
export const canPaint = (book, id) =>
  id === 'standard' ||
  (id === 'indigo' && book.clears > 0) ||
  (id === 'frost' && book.records.every(Boolean));

// A ribbon records the accomplishment once. Speed records and research
// rewards remain independent, so revisiting the log can never credit XP.
export const ribbons = [
  ['steady', '一路平安', '四戰全勝，沒有敗北', 'shield', (run) => !run.losses],
  ['reserve', '完好歸航', '通關時雙艦耐久皆達 50', 'anchor', (run) => Math.min(...run.hp) >= 50],
  ['hunter', '破浪先鋒', '一輪擊沉至少七艘敵艦', 'reticle', (run) => run.sunk >= 7],
  ['stock', '原艦挑戰', '只選進塢大修通關', 'gear', (run) => !run.mods.length],
  ['atlas', '群島領航', '攻克全部六個海域', 'compass', (_, book) => book.records.every(Boolean)],
  [
    'fleet',
    '艦隊指揮',
    '以四種旗艦艦種各通關一次',
    'formation',
    (_, book) => new Set(book.flags.map((id) => BY_ID[id].type)).size === 4,
  ],
].map(([id, name, desc, icon, earned]) => ({ id, name, desc, icon, earned }));
const ribbonIds = (value) =>
  ribbons.filter((r) => Array.isArray(value) && value.includes(r.id)).map((r) => r.id);
const count = (n) => (Number.isSafeInteger(n) && n >= 0 ? n : 0);
const validHp = (n) => Number.isInteger(n) && n >= 1 && n <= 100;
function restoreRun(data, owned) {
  if (
    !data ||
    !owned.has(data.flag) ||
    !owned.has(data.ally) ||
    data.flag === data.ally ||
    BY_ID[data.ally]?.type === 'CV'
  )
    return null;
  const { flag, ally, route, mods, hp, target, phase } = data;
  if (!Array.isArray(route) || route.length > 4 || !route.every((id, i) => legs[i].includes(id))) return null;
  if (!Array.isArray(hp) || hp.length !== 2 || !hp.every(validHp)) return null;
  if (
    !Array.isArray(mods) ||
    !mods.every((id) => typeof id === 'string' && Object.hasOwn(upgrades, id)) ||
    new Set(mods).size !== mods.length
  )
    return null;
  if (!['ready', 'supply', 'won', 'lost'].includes(phase)) return null;
  const landed = phase === 'supply' || phase === 'won';
  if ((phase === 'won') !== (route.length === 4) || (landed && !route.length)) return null;
  if (mods.length > route.length - Number(landed)) return null;
  if (landed ? target !== route[route.length - 1] : !legs[route.length]?.includes(target)) return null;
  return {
    flag,
    ally,
    route: [...route],
    mods: [...mods],
    hp: [...hp],
    target,
    phase,
    ...(phase === 'won' ? { awarded: ribbonIds(data.awarded) } : {}),
    losses: count(data.losses),
    elapsed: count(data.elapsed),
    sunk: count(data.sunk),
  };
}
export function restoreExpedition(saved, owned) {
  const book = {
    flags: ROSTER.filter(
      (s) => owned.has(s.id) && Array.isArray(saved?.flags) && saved.flags.includes(s.id),
    ).map((s) => s.id),
    awards: ribbonIds(saved?.awards),
    clears: count(saved?.clears),
    best: count(saved?.best),
    records: passages.map(({ id, seconds }) => Math.min(count(saved?.records?.[id]), seconds)),
    run: restoreRun(saved?.run, owned),
  };
  book.paint = canPaint(book, saved?.paint) ? saved.paint : 'standard';
  return book;
}
export function newRun(flag, ally) {
  return {
    flag,
    ally,
    hp: [100, 100],
    mods: [],
    target: 0,
    route: [],
    phase: 'ready',
    losses: 0,
    elapsed: 0,
    sunk: 0,
  };
}
export function choosePassage(run, id) {
  if (run.phase !== 'ready' || !legs[run.route.length].includes(id)) return false;
  run.target = id;
  return true;
}

export function battlePlan(run) {
  if (run.phase !== 'ready') return null;
  const node = passages[run.target];
  return {
    playerHP: run.hp[0],
    allyHP: run.hp[1],
    mods: [...run.mods],
    elite: node.stage === 3,
    goal: node.goal,
    seconds: node.seconds,
  };
}
export const runReward = (run) => run.route.reduce((sum, id) => sum + passages[id].reward, 0);

// Only a completed battle can settle the current leg. A second delivery of
// the result, quitting to port, or reopening a supply screen cannot award XP.
export function settleLeg(book, match) {
  const run = book.run;
  if (!run || run.phase !== 'ready' || !['win', 'loss'].includes(match?.result)) return 0;
  if (match.result === 'loss') {
    run.losses++;
    run.phase = 'lost';
    run.hp = [100, 100];
    return 0;
  }
  const { target } = run;
  const node = passages[target];
  const time = Math.max(1, Math.ceil(node.seconds - match.timeLeft - 1e-7));
  run.route.push(target);
  run.hp = [match.playerHP, match.ally.hp];
  run.elapsed += time;
  run.sunk += match.stats.sunk;
  book.records[target] = Math.min(time, book.records[target] || Infinity);
  run.phase = run.route.length === legs.length ? 'won' : 'supply';
  if (run.phase === 'won') {
    book.clears++;
    if (!book.flags.includes(run.flag)) book.flags.push(run.flag);
    run.awarded = ribbons.filter((r) => !book.awards.includes(r.id) && r.earned(run, book)).map((r) => r.id);
    book.awards.push(...run.awarded);
    book.best = Math.min(run.elapsed, book.best || Infinity);
  }
  return node.reward;
}
export function resupply(run, id) {
  if (run.phase !== 'supply') return false;
  if (id === 'repair') run.hp = [100, 100];
  else {
    if (!Object.hasOwn(upgrades, id) || run.mods.includes(id)) return false;
    run.mods.push(id);
    run.hp = run.hp.map((n) => Math.min(100, n + 35));
  }
  run.phase = 'ready';
  run.target = legs[run.route.length][0];
  return true;
}
