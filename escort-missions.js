import { BY_ID, ROSTER } from './fleet.js';

// Fictional exercises in the same four conditions as the single-ship duels.
export const operations = [
  ['落日航道', 'kongo', 'mutsuki', '夕照下，金剛與睦月分列航道兩側。先集中火力擊退其中一艘，減輕僚艦壓力。'],
  ['珊瑚水道', 'akizuki', 'takao', '秋月與高雄守住水道。當高雄展開三連速射，留意僚艦是否遭到鎖定。'],
  ['風雨海峽', 'fuso', 'mogami', '暴雨裡，扶桑的重砲與最上的速射交錯。保持航速，等敵艦進入側舷再發動戰技。'],
  ['月下歸航', 'yamato', 'yukikaze', '月光照亮大和與雪風的航跡。及時下達防守命令，讓兩艘友艦一起返航。'],
].map(([name, a, b, story]) => ({ name, short: name, enemies: [BY_ID[a], BY_ID[b]], story }));

export function partnerOptions(flagship, owned) {
  return ROSTER.filter((s) => s.type !== 'CV' && s.id !== flagship.id && owned.has(s.id));
}
export function choosePartner(flagship, owned, id) {
  const candidates = partnerOptions(flagship, owned);
  return candidates.find((s) => s.id === id) || candidates.find((s) => s.id === 'takao') || candidates[0];
}
export function restoreOperations(data) {
  return operations.map((_, i) => ([1, 3, 5, 7].includes(data?.[i]) ? data[i] : 0));
}
export function escortReport(match, previous) {
  const win = match.result === 'win';
  const earned = win ? 1 | (match.stats.sunk === 2 ? 2 : 0) | (match.ally.hp >= 50 ? 4 : 0) : 0;
  const first = earned & ~previous;
  const bonus = ((first & 2 ? 1 : 0) + (first & 4 ? 1 : 0)) * 50;
  return { earned, best: previous | earned, bonus, reward: (win ? 260 : 100) + bonus };
}
