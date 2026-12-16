// Both the 3D scene and the chart describe the same game state.
const $ = (id) => document.getElementById(id);
export function showPoints({ playerScore, rivalScore, targetScore }) {
  $('tourTarget').innerHTML =
    `<span>你 ${playerScore}</span><small>先得 ${targetScore} 分</small><span>${rivalScore} 電腦</span>`;
  $('progress').style.setProperty('--at', (playerScore / targetScore) * 100 + '%');
}
export function showLantern(match, distance, auto) {
  const sec = Math.ceil(match.timeLeft);
  const inside = distance <= match.radius;
  $('tourCount').textContent = Math.floor(sec / 60) + '∶' + String(sec % 60).padStart(2, '0');
  $('tourRegion').textContent = inside ? '已進入光圈' : '距光圈';
  $('tourDist').textContent = inside
    ? auto
      ? '自動點燈'
      : '請放煙火'
    : Math.ceil(distance - match.radius) + ' m';
  $('fire').classList.toggle('ready', inside && !match.result && !match.cooldown);
  return inside ? '放煙火！' : '燈籠 ' + (match.playerScore + match.rivalScore + 1);
}
export function stageSummary({ stage, ship, opponent }, match) {
  return `${stage.name} · ${stage.date}\n${stage.intro}\n\n${ship.name} ${match.playerScore} 比 ${match.rivalScore} ${opponent.name}。進入光圈放煙火，先得 ${match.targetScore} 分或時間到時領先即獲勝。`;
}
export function battleGuide(auto, touch) {
  if (auto) return '自動點燈中 · 先得 4 分獲勝';
  return touch ? '拖曳船舵，進光圈後放煙火' : 'WASD 掌舵　·　Shift 加速　·　進入光圈後按 F 放煙火';
}
