import { upgrades } from './expedition.js';
import { gameHeight } from './viewport.js';
const $ = (id) => document.getElementById(id);
const label = (node, value) => {
  if (node.textContent !== value) node.textContent = value;
};
const markers = ['enemyTag0', 'enemyTag1', 'allyTag'];

// These markers represent ship IDs, never the current ordering of the targets.
export function positionEscortMarks(match, project) {
  const occupied = [];
  const narrow = innerWidth < 740;
  const short = gameHeight < 530;
  const padding = narrow ? 40 : 54;
  const head = short ? 84 : narrow ? 184 : 170;
  const bottom = gameHeight - (short ? 68 : narrow ? 150 : 98);
  for (const id of [match.targetIndex, 1 - match.targetIndex, 2]) {
    const actor = id === 2 ? match.ally : match.enemies[id];
    const el = $(markers[id]);
    const p = actor.hp && !match.result && project(actor.boat);
    el.hidden = !p || p.x < 0 || p.x > innerWidth || p.y < 0 || p.y >= bottom;
    if (el.hidden) continue;
    const x = Math.max(padding, Math.min(innerWidth - padding, p.x));
    let y = Math.max(head, p.y);
    // Projected silhouettes can overlap on the same bearing. Stack their labels.
    for (let pass = 0; pass < 2; pass++) {
      const other = occupied.find((q) => Math.abs(q.x - x) < padding * 2 && Math.abs(q.y - y) < 32);
      if (!other) break;
      y = other.y - 34;
    }
    if (y < head - 16) {
      y = Math.max(head, ...occupied.map((q) => q.y + 34));
    }
    occupied.push({ x, y });
    el.style.transform = 'translate(' + Math.round(x) + 'px,' + Math.round(y) + 'px) translate(-50%, -100%)';
  }
}

export function clearEscortHUD() {
  for (const id of markers) {
    const tag = $(id);
    tag.hidden = true;
    tag.onclick = null;
    tag.removeAttribute('aria-pressed');
  }
}

export function escortHUD(m, boat) {
  const target = m.targetIndex;
  const next = m.enemies[1 - target];
  const guard = m.order === 'guard';
  const underFire = m.shots.some((s) => s.targetId === 'ally' && !s.cover);
  const strip = $('escortStrip');
  strip.classList.toggle('warning', underFire || m.ally.hp < 26);
  label($('escortPartner'), '僚艦 ' + m.ally.spec.name + '　' + m.ally.hp);
  const status =
    m.expedition?.goal === 'leader'
      ? '目標 ' + m.enemies[0].spec.name
      : m.expedition?.goal === 'survive'
        ? '保護僚艦'
        : '擊沉 ' + m.stats.sunk + ' / 2';
  label($('escortThreat'), underFire ? (m.autoGuard ? '自動防守' : guard ? '防守中' : '遭鎖定') : status);
  const change = $('escortTarget');
  change.disabled = !next.hp || !!m.result;
  label(change.querySelector('span'), next.hp ? '鎖定' + next.spec.name : '最後一艦');
  const order = $('escortOrder');
  order.disabled = !!m.result;
  if (order.dataset.state !== m.order) {
    order.dataset.state = m.order;
    order.setAttribute('aria-pressed', String(guard));
    order.title = guard ? '改為集火，恢復僚艦火力 (V)' : '改為防守，僚艦受到與造成的傷害減半 (V)';
    label(order.querySelector('span'), guard ? '僚艦防守' : '僚艦集火');
  }
  const alive = m.enemies.concat(m.ally);
  alive.forEach(({ spec, boat: unit, hp }, i) => {
    const tag = $(markers[i]);
    const selected = i === target;
    const friendly = i === 2;
    const masked = selected && m.cover && m.playerSpec.type !== 'CV';
    const dist = Math.round(Math.hypot(unit.x - boat.x, unit.z - boat.z));
    const value = masked ? '遮蔽' : selected ? dist + ' m' : String(hp);
    tag.classList.toggle('locked', selected);
    if (tag.dataset.actor !== spec.id) {
      tag.dataset.actor = spec.id;
      label(tag.querySelector('b'), spec.name);
    }
    label(tag.querySelector('small'), value);
    if (tag.dataset.hp !== String(hp)) {
      tag.dataset.hp = hp;
      tag.style.setProperty('--hp', hp + '%');
    }
    if (!friendly) {
      if (tag.getAttribute('aria-pressed') !== String(selected)) {
        tag.setAttribute('aria-pressed', String(selected));
        tag.setAttribute('aria-label', (selected ? '已鎖定' : '鎖定') + spec.name);
      }
      if (!tag.onclick) {
        tag.onclick = () => {
          if (!$('pause').hidden || m.result) return;
          m.selectTarget(i);
          tag.blur();
        };
      }
    }
  });
}

export function missionOrder(m) {
  const goal = m.expedition?.goal;
  if (goal === 'leader') return '限時擊沉旗艦' + m.enemies[0].spec.name;
  if (goal === 'clear') return '限時擊沉兩艘敵艦';
  return '雙艦存活 ' + (m.expedition?.seconds || 75) + ' 秒或擊沉全部敵艦';
}
export function escortSummary(m, stage) {
  const hp = m.enemies.map((e) => e.spec.name + ' ' + e.hp).join(' ／ ');
  return (
    (m.expedition ? '群島遠征　·　' + stage.name : '護航演習') +
    '　·　' +
    (m.order === 'guard' ? '防守' : '集火') +
    '\n我方　' +
    m.playerSpec.name +
    ' ' +
    m.playerHP +
    ' ／ ' +
    m.ally.spec.name +
    ' ' +
    m.ally.hp +
    '\n敵方　' +
    hp +
    '\n\n' +
    missionOrder(m) +
    '。我方兩艦都必須存活。' +
    (m.expedition?.mods.length
      ? '\n改裝　' + m.expedition.mods.map((id) => upgrades[id].name).join('、')
      : '') +
    '\n按 R 或點敵艦標記切換目標。已發射的攻擊會繼續追蹤原目標。\n按 V 切換僚艦命令。集火會一起攻擊鎖定目標，防守時僚艦受到與造成的傷害都會減半。\n\n' +
    m.skill.name +
    '（E）　' +
    m.skill.desc
  );
}
