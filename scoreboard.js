import { canCounter } from './counter.js';
import { escortHUD, escortSummary, missionOrder } from './escort-hud.js';
import { SKILLS } from './duel.js';
import { trials } from './battle-records.js';
import { icon } from './icons.js';

const $ = (id) => document.getElementById(id);
function label(el, value) {
  if (el.textContent !== value) el.textContent = value;
}
function side(id, spec, hp) {
  const el = $(id);
  const name = el.querySelector('span');
  if (name.dataset.ship !== spec.id) {
    name.dataset.ship = spec.id;
    name.innerHTML = icon(spec.type) + spec.name;
  }
  label(el.querySelector('b'), String(hp));
  el.style.setProperty('--hp', hp + '%');
}
export function showPoints(m) {
  side('playerSide', m.playerSpec, m.playerHP);
  side('rivalSide', m.opponentSpec, m.rivalHP);
  const btn = $('skill');
  if (btn.dataset.skill !== m.skill.id) {
    btn.dataset.skill = m.skill.id;
    btn.innerHTML = icon(m.skill.id) + '<span>' + m.skill.name + '</span><kbd>E</kbd>';
    btn.title = m.skill.name + ' (E)　' + m.skill.desc;
  }
}
function reload(id, left, total, done) {
  const btn = $(id);
  btn.classList.toggle('ready', !left && !done);
  btn.style.setProperty('--charge', 100 - Math.round((left / total) * 100) + '%');
  const time = left > 0 ? (Math.ceil(left * 100) / 100).toFixed(2) + 's' : '';
  if (btn.dataset.left !== time) btn.dataset.left = time;
}
const threats = Object.fromEntries(Object.values(SKILLS).map((s) => [s.id, s.name]));
export function updateDuelHUD(m, touch, boat) {
  if (m.escort) {
    escortHUD(m, boat);
    if ($('rivalSide').querySelector('span').dataset.ship !== m.opponentSpec.id) showPoints(m);
  }
  const sec = Math.ceil(m.timeLeft);
  label($('battleTime').querySelector('b'), Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0'));
  const attack = m.incomingShot;
  const incoming = attack && !m.result;
  const left = m.incoming;
  const dodge = incoming && left <= 0.55 && !m.dodgeCooldown && boat.nitro > 0.02;
  const cue = $('incoming');
  cue.hidden = !incoming;
  $('hud').classList.toggle('danger', !!dodge);
  if (incoming) {
    const threat = threats[attack.special] || (attack.air ? '敵機來襲' : '砲彈來襲');
    const perfect = dodge && left <= 0.2;
    cue.classList.toggle('perfect', perfect);
    const action =
      m.dodgeLeft >= left
        ? '閃避中'
        : perfect
          ? '完美時機'
          : dodge
            ? touch
              ? '立即閃避'
              : 'Shift 閃避'
            : m.dodgeCooldown > left
              ? '閃避冷卻'
              : boat.nitro <= 0.02
                ? '能量回復中'
                : '準備閃避';
    label(cue.querySelector('span'), threat + '　' + (Math.ceil(left * 100) / 100).toFixed(2) + 's');
    label(cue.querySelector('b'), action);
    cue.style.setProperty('--remain', (left / attack.duration) * 100 + '%');
  }
  const dx = m.rival.x - boat.x,
    dz = m.rival.z - boat.z;
  const angle = Math.atan2(dx, dz) - boat.yaw;
  const bearing = Math.round((Math.acos(Math.cos(angle)) * 180) / Math.PI);
  const direction = Math.sin(angle) > 0 ? '左舷' : '右舷';
  const masked = m.cover && m.playerSpec.type !== 'CV';
  label(
    $('opponentMark'),
    m.opponentSpec.name + '  ·  ' + (masked ? '島嶼遮蔽' : Math.round(Math.hypot(dx, dz)) + ' m'),
  );
  const counter = canCounter(m);
  label($('speedBonus'), m.cruising ? '高速 +3' : '16 節加成');
  label(
    $('bearing'),
    m.result
      ? { win: '對戰勝利', draw: '雙方平手', loss: '電腦勝出' }[m.result]
      : masked
        ? '射線受阻'
        : counter
          ? '反擊 +3　' + m.counterLeft.toFixed(1) + 's'
          : m.playerSpec.type === 'CV'
            ? m.sorties.some((s) => s.side === 'player')
              ? '機隊飛行中'
              : '飛行甲板'
            : direction + ' ' + bearing + '°' + (m.broadside ? ' +2' : ''),
  );
  $('speedBonus').classList.toggle('active', m.cruising);
  $('bearing').classList.toggle('active', !masked && (counter || m.broadside));
  const action = counter ? '反擊' : m.playerSpec.type === 'CV' ? '派機' : '開砲';
  label($('fireLabel'), action);
  const title = action + ' (F 或空白鍵)';
  if ($('fire').title !== title) $('fire').title = title;
  reload('fire', counter ? 0 : m.cooldown, m.cooldownMax, m.result);
  reload('tBoost', m.dodgeCooldown, 2, m.result);
  reload('skill', m.skillCooldown, m.skillMax, m.result);
}
const counterGuide = '命中前 0.2 秒閃避，4 秒內再按 F 或點「反擊」可跳過裝填，傷害 +3。';
export function stageSummary({ stage, ship, opponent, stageIndex }, match) {
  if (match.escort) return escortSummary(match, stage) + '\n' + counterGuide;
  return `${stage.name} · ${stage.date}\n${stage.intro}\n\n本關目標　${trials[stageIndex].goal}\n剩餘耐久　${ship.name} ${match.playerHP} ／ ${opponent.name} ${match.rivalHP}\n${match.skill.name}（E）　${match.skill.desc}\n${ship.type === 'CV' ? '加速至約 16 節可提高機隊傷害。' : '約 16 節可加 3 點傷害，敵艦在左右舷 60° 至 120° 可再加 2 點。'}\n${counterGuide}\n對手耐久歸零或倒數結束時耐久較高即可獲勝。`;
}
export function battleGuide(auto, touch, match) {
  if (match?.expedition) return missionOrder(match) + (touch ? '' : '　·　R 換目標　V 切換防守');
  if (match?.escort)
    return touch ? '點敵艦標記鎖定 · 僚艦可切換防守' : '兩艦存活 75 秒　·　R 切換目標　·　V 集火或防守';
  const attack = match?.playerSpec?.type === 'CV' ? '派機' : '開砲';
  if (auto) return touch ? '自動戰鬥中 · 拖曳船舵接手' : '自動戰鬥中　·　按 G 或 WASD 接手';
  return touch
    ? '拖曳操艦 · 長按' + attack + ' · 亮起時閃避'
    : 'W / S 換檔　A / D 轉舵　F ' + attack + '　E 戰技　Shift 閃避';
}
const counters = new WeakSet();
const banners = new WeakMap();
export function hitNotice(e, toast, match) {
  if (match?.escort) {
    if (e.lost) return;
    if (match.counterattack && !counters.has(match) && !match.result) {
      counters.add(match);
      return toast('大和反擊 · 準備閃避', '', 'hot', 1800);
    }
    if (e.sunk && e.targetId?.startsWith('enemy')) {
      const lost = match.enemies[Number(e.targetId.slice(-1))];
      return toast('擊沉 ' + lost.spec.name, '', 'cyan', 1350);
    }
    if (e.sourceId === 'ally') return;
    if (e.targetId === 'ally') {
      if (e.type === 'hit') toast(match.ally.spec.name + '  −' + e.damage, '', 'hot', 780);
      return;
    }
  }
  const mine = e.side === 'player';
  if (e.type === 'fire' && e.special && mine && banners.get(match) !== match.stats.skills) {
    banners.set(match, match.stats.skills);
    const el = $('skillBanner');
    el.style.setProperty('--ship', 'url("' + match.playerSpec.art + '")');
    label(el.querySelector('small'), match.playerSpec.name + '　/　' + match.playerSpec.id.toUpperCase());
    label(el.querySelector('strong'), match.skill.name);
    el.hidden = false;
    el.onanimationend = () => {
      el.hidden = true;
    };
  }
  if (e.type === 'fire' && mine && e.counter)
    return toast(e.air && e.upgrade ? '空中機隊反擊 · 傷害 +3' : '反擊出手 · 傷害 +3', '', 'cyan', 800);
  if (e.type === 'hit') {
    const hit = e.counter
      ? '反擊命中'
      : e.special
        ? threats[e.special]
        : e.air
          ? '機隊命中'
          : e.broadside
            ? '側舷命中'
            : '命中';
    toast((mine ? hit : '耐久') + '  −' + e.damage, '', mine ? 'cyan' : 'hot', 900);
  }
  if (e.type === 'miss' && e.cover) return toast(mine ? '射線受阻 · 請轉舵' : '島嶼擋下攻擊', '', '', 1000);
  if (e.type === 'miss' && !mine && !e.perfect && match.counterLeft > 3.5) return;
  if (e.type === 'miss') {
    if (mine) return toast('對手閃避', '', '', 900);
    if (!e.perfect) return toast('閃避成功', '', '', 900);
    const hint = canCounter(match) ? ' · 再按反擊可免裝填' : '';
    toast('完美閃避' + hint, '', 'cyan', 1200);
  }
}

// The same 60°–120° sector is drawn in heading-up and north-up views.
export function drawBroadside(ctx, match, x, y, rotation) {
  if (match.playerSpec.type === 'CV') return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  const active = match.broadside && !match.cover;
  ctx.fillStyle = active ? '#55eecc57' : '#65e8d91f';
  ctx.strokeStyle = active ? '#87fff2e6' : '#9dfbf279';
  ctx.lineWidth = 1.1;
  for (const side of [0, Math.PI]) {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, 84, side - Math.PI / 6, side + Math.PI / 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}
