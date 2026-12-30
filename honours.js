import { SHIPS, VOYAGES } from './fleet.js';
import { icon } from './icons.js';

// Use existing voyage and combat records wherever possible, so old saves
// qualify without replaying a route. Only the payment receipt is permanent.
const awards = [
  ['duel', '初戰告捷', '贏得一場單艦戰', '選擇海戰', 1, 60],
  ['escort', '並肩返航', '完成一次雙艦護航', '編組艦隊', 1, 80],
  ['counter', '浪間反擊', '在一場演習中反擊命中一次，並完成該場演習', '挑戰反擊', 1, 100],
  ['wing', '離艦之翼', '單趟試飛或自由飛行穿越 3 個光環後回港', '前往試飛', 3, 80],
  ['coast', '燈塔之約', '完整航行一條臺灣觀光航線', '選擇航線', 1, 60],
  ['story', '航海筆記', '完成任一艘艦艇的四章艦歷', '開啟艦歷', 1, 60],
  ['expedition', '越過群島', '通過群島遠征的四場演習', '開啟海圖', 4, 120],
  ['collection', '艦影成列', '將 12 艘不同艦艇編入艦隊', '前往科技樹', 12, 120],
].map(([id, name, desc, action, target, reward]) => ({ id, name, desc, action, target, reward }));
const validCount = (n) => (Number.isSafeInteger(n) && n >= 0 ? n : 0);
export function restoreService(saved) {
  return {
    paid: awards.filter((a) => Array.isArray(saved?.paid) && saved.paid.includes(a.id)).map((a) => a.id),
    rings: validCount(saved?.rings),
    counters: validCount(saved?.counters),
    battles: validCount(saved?.battles),
    victories: Math.min(validCount(saved?.battles), validCount(saved?.victories)),
  };
}
export function recordBattle(service, match) {
  if (!match?.result) return;
  service.battles++;
  if (match.result === 'win') service.victories++;
  service.counters += validCount(match.counterHits);
}
export function honourList(service, { wins, fleetStars, book, complete, owned }) {
  const counts = {
    duel: wins.size,
    escort: fleetStars.filter((mask) => mask & 1).length,
    wing: service.rings,
    counter: service.counters,
    expedition: book.clears ? 4 : book.run?.route.length || 0,
    collection: owned.size,
    story: SHIPS.filter((s) => complete.has(s.id)).length,
    coast: VOYAGES.filter((_, i) => complete.has(String(i + 1))).length,
  };
  return awards.map((a) => {
    const paid = service.paid.includes(a.id);
    return { ...a, paid, progress: Math.min(counts[a.id], a.target), done: paid || counts[a.id] >= a.target };
  });
}
export function collectHonour(service, records, id) {
  const item = honourList(service, records).find((a) => a.id === id);
  if (!item?.done || item.paid) return 0;
  service.paid.push(id);
  return item.reward;
}
export function honourDesk(items, service, receipt) {
  const total = items.filter((a) => a.done).length;
  return `<div class="honourSummary"><div><small>FLEET CHRONICLES</small><h3>已獲得 ${total} / ${items.length} 枚勳章</h3></div>
  <p>最佳試飛 <b>${service.rings}</b> 環　反擊命中 <b>${service.counters}</b> 次</p></div>
  <div role="status" class="receipt">${receipt || '達成條件後，點選勳章下方的按鈕領取研發點。每枚限領一次。'}</div>
  <div class="honourGrid">${items
    .map(
      (a) => `<section class="${a.paid ? 'received' : a.done ? 'earned' : 'pending'}">
    <img src="art/badges/${a.id}.svg" width="96" height="96" alt="">
    <div class="honourText"><strong>${a.name}</strong><p>${a.desc}</p>
    <div class="ribbonTrack"><progress aria-label="${a.name}進度" max="${a.target}" value="${a.progress}"></progress><span>${a.progress} / ${a.target}</span></div></div>
    <button data-badge="${a.id}" ${a.paid ? 'disabled' : ''} aria-label="${a.name}，${a.paid ? '已領取' : a.done ? '領取 ' + a.reward + ' 研發點' : a.action}">
      ${a.paid ? icon('check') + '已領取 ' + a.reward + ' 點' : a.done ? icon('star') + '領取 ' + a.reward + ' 研發點' : a.action + icon('right')}
    </button></section>`,
    )
    .join('')}</div>
  <p class="serviceNote">單艦、護航與遠征合計 ${service.battles} 場，勝利 ${service.victories} 場。場次、試飛與反擊從本次更新開始記錄。</p>`;
}
