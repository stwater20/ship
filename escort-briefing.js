import { icon } from './icons.js';
import { TYPES, modelArt } from './fleet.js';
import { SKILLS } from './duel.js';
import { operations } from './escort-missions.js';

const partnerRole = {
  DD: '驅逐艦每第五輪發射魚雷，適合集中攻擊。',
  CL: '巡洋艦裝填快，每第五輪連續砲擊三次。',
  BB: '戰艦裝填較慢，每第五輪施放重砲齊射。',
};
function hero(index, marks, subtitle) {
  return `<div class="opPanorama op${index}">
    <div><small>0${index + 1}　/　雙艦護航</small><strong>${operations[index].name}</strong>
    <span>${subtitle}</span></div>${marks}</div>`;
}
export function missionPreview(index, marks) {
  const names = operations[index].enemies.map((ship) => ship.name).join(' ・ ');
  return hero(index, marks, '敵艦　' + names);
}
export function briefing({ flagship, candidates, selected, index, marks, stars, auto, unlocked }) {
  const operation = operations[index];
  return `<div class="opLayout">
    <div class="opTabs">${operations.map(({ name }, i) => `<button data-operation="${i}" aria-pressed="${i === index}">${name}</button>`).join('')}</div>
    ${missionPreview(index, stars(marks[index]))}
    <p class="opStory">${operation.story}</p>
    <div class="opHeading"><b>${icon('formation')} 選擇僚艦</b><span>旗艦　${flagship.name} · ${SKILLS[flagship.type].name}</span></div>
    <div class="opRoster">${candidates
      .map(
        (s) => `<button data-partner="${s.id}" aria-pressed="${s === selected}">
      <img src="${modelArt(s)}" alt=""><span><b>${s.name}</b><small>${TYPES[s.type].name}</small></span>${icon('check')}</button>`,
      )
      .join('')}</div>
    <p class="opRole">${icon('shield')}<span>${partnerRole[selected.type]}</span></p>
    <div class="opRules"><b>兩艦一起返航</b>　兩艦存活 75 秒或擊沉全部敵艦即可獲勝。獲勝時，擊沉兩艘敵艦或讓僚艦保留至少 50 點耐久，各可多得一星。<br>
      <b>R</b> 切換目標　<b>V</b> 切換僚艦集火或防守。防守時，僚艦的火力與承受的傷害都減半。</div>
    <div class="opFooter">
      <button class="auto" role="switch" id="escortAuto" aria-checked="${auto}"><span class="switch"></span>自動戰鬥</button>
      <button class="primary" id="sailEscort">${icon('formation')}${unlocked ? '編隊出擊' : flagship.type === 'CV' ? '免費體驗' : '研發艦艇'}${icon('right')}</button>
    </div>
  </div>`;
}
export function roleCopy(ally) {
  return partnerRole[ally.type];
}
export function debrief(match, index, report, stars, elapsed) {
  const { ally, playerSpec, playerHP, enemies, stats } = match;
  const hpLine = (spec, hp) =>
    `<div><b>${spec.name}</b><i><em style="width:${hp}%"></em></i><span>${hp}</span></div>`;
  const title =
    match.result === 'win'
      ? stats.sunk === 2
        ? '敵艦全數擊沉'
        : '雙艦成功護航'
      : playerHP
        ? '僚艦失守'
        : '旗艦失守';
  const tip =
    match.result === 'win'
      ? !(report.earned & 4)
        ? '下次在僚艦遭鎖定時切換防守，爭取保留 50 點耐久。'
        : stats.sunk < 2
          ? '試試集火同一艘敵艦，爭取在倒數結束前擊沉兩艘。'
          : '雙艦完成全部目標。'
      : playerHP
        ? '在來襲的攻擊命中僚艦前切換防守，可以減少僚艦受到的傷害。'
        : '保持航速，留意來襲倒數。最後 0.55 秒內按閃避就能避開攻擊。';
  return `<div class="report opLayout">
    ${hero(index, stars(report.best), title + '　·　' + elapsed)}
    <div class="opScore"><section><strong>我方耐久</strong>${hpLine(playerSpec, playerHP)}${hpLine(ally.spec, ally.hp)}</section>
    <section><strong>敵方耐久</strong>${enemies.map((e) => hpLine(e.spec, e.hp)).join('')}</section></div>
    <div class="battleStats"><span><b>${stats.hits} / ${stats.shots}</b>旗艦命中 / 攻擊</span><span><b>${stats.sunk}</b>合計擊沉</span>
    <span><b>${stats.dodges}</b>閃避</span><span><b>${stats.skills}</b>${match.skill.name}</span></div>
    <div class="goals">${['護航成功', '擊沉兩艦', '僚艦耐久 50+'].map((goal, i) => `<span class="${report.earned & (1 << i) ? 'earned' : ''}">${icon('star')}${goal}</span>`).join('')}</div>
    <b class="bonus">${icon('star')} 獲得 ${report.reward} 研發點${report.bonus ? '（含新星獎勵 ' + report.bonus + ' 點）' : ''}</b>
    <p class="opStory">${tip}</p><div class="dialogActions"><button id="redoEscort" class="outline">再戰一次</button>
      <button id="chooseOperation" class="primary">${index < operations.length - 1 && match.result === 'win' ? '下一關 · ' + operations[index + 1].name : '調整編隊'}</button></div></div>`;
}
