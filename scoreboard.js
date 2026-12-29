const $ = (id) => document.getElementById(id);
export function showPoints({ playerHP, rivalHP }) {
  $('tourTarget').innerHTML = `<span>你 ${playerHP}</span><small>耐久</small><span>${rivalHP} 電腦</span>`;
  $('progress').style.setProperty('--at', playerHP + '%');
  $('progress').style.setProperty('--rival', rivalHP + '%');
}
export function updateDuelHUD(m, touch) {
  const sec = Math.ceil(m.timeLeft);
  $('tourCount').textContent = Math.floor(sec / 60) + '∶' + String(sec % 60).padStart(2, '0');
  const incoming = m.incoming != null && m.incoming > 0 && !m.result;
  $('hud').classList.toggle('danger', incoming);
  $('tourRegion').textContent = m.result
    ? '對戰結束'
    : m.dodgeLeft > 0
      ? '閃避中'
      : incoming
        ? m.opponentSpec?.type === 'CV'
          ? '敵機來襲'
          : '來襲！'
        : m.cooldown > 0
          ? '冷卻 ' + (Math.ceil(m.cooldown * 10) / 10).toFixed(1) + ' s'
          : m.playerSpec?.type === 'CV'
            ? '機隊就緒'
            : '艦砲就緒';
  $('tourDist').textContent = m.result
    ? '結算中'
    : incoming
      ? m.incoming > 0.55
        ? '準備閃避'
        : touch
          ? '按閃避'
          : 'Shift 閃避'
      : m.dodgeCooldown > 0
        ? '閃避 ' + m.dodgeCooldown.toFixed(1) + ' s'
        : '閃避就緒';
  $('fire').classList.toggle('ready', m.cooldown <= 0 && !m.result);
  $('fire').style.setProperty('--charge', (1 - m.cooldown / m.cooldownMax) * 100 + '%');
}
export function stageSummary({ stage, ship, opponent }, match) {
  return `${stage.name} · ${stage.date}\n${stage.intro}\n\n剩餘耐久　${ship.name} ${match.playerHP} ／ ${opponent.name} ${match.rivalHP}\n對手耐久歸零或倒數結束時耐久較高即可獲勝。`;
}
export function battleGuide(auto, touch, match) {
  if (match?.playerSpec?.type === 'CV') {
    if (auto) return '自動操艦與派機中 · 隨時可手動接手';
    return touch ? '拖曳操艦 · 點按派機與閃避' : 'W / S 換檔 · A / D 轉舵 · F 派機 · Shift 閃避';
  }
  if (auto) return '自動操艦與開砲中 · 隨時可手動接手';
  return touch ? '拖曳操艦 · 點按開砲與閃避' : 'W / S 換檔 · A / D 轉舵 · F 開砲 · Shift 閃避';
}
export function hitNotice(e, toast) {
  const mine = e.side === 'player';
  if (e.type === 'hit')
    toast(
      mine ? (e.air ? '機隊命中！ −' : '命中！ −') + e.damage : (e.air ? '敵機命中 −' : '耐久 −') + e.damage,
      '',
      mine ? 'cyan' : 'hot',
      900,
    );
  if (e.type === 'miss') toast(mine ? '對手閃避' : '閃避成功', '', '', 850);
}
