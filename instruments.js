import { panorama } from './fleet.js';
// Marine log and gyro repeater. The compact and full-size faces share the same readings.
const $ = (id) => document.getElementById(id);
const limit = (flight) => (flight ? 150 : 50);
const sweep = 228;
const tapeScale = 3; // pixels per degree

function speedFace(flight) {
  const ticks = Array.from({ length: 51 }, (_, i) => {
    const angle = sweep * (i / 50 - 0.5);
    const len = i % 10 === 0 ? 9 : i % 5 === 0 ? 7 : 4;
    const label = (i * limit(flight)) / 50;
    return `<g transform="rotate(${angle} 54 54)">
      <path stroke="${i >= 45 ? '#ab3b27' : '#24353a'}" stroke-width="${len > 4 ? 1.9 : 1}" d="M54 7v${len}"/>
      ${i % 10 ? '' : `<text x="54" y="25" transform="rotate(${-angle} 54 22)">${label}</text>`}
    </g>`;
  }).join('');
  return `<svg aria-hidden="true" id="logDial" style="display:var(--show-dial,none)" viewBox="0 0 108 108">
    ${ticks}
    <text x="54" y="41" style="font-size:8px;letter-spacing:1px">KNOTS</text>
    <g id="logNeedle"><path d="M54 8l3 55h-6z" fill="#bc3320" stroke="#882114" stroke-width=".5"/></g>
    <circle cx="54" cy="54" r="5.5" fill="#374950" stroke="#102129"/>
    <circle cx="54" cy="54" r="2.5" fill="#dfbe77"/>
  </svg>`;
}

// Extend the scale past north so a 359° → 000° turn has no visible seam.
function compass() {
  const points = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const marks = Array.from({ length: 37 }, (_, i) => {
    const degrees = (i - 6) * 15;
    const label = points[((degrees + 360) % 360) / 45];
    return `<span style="left:${degrees * tapeScale}px">${label ? `<b>${label}</b>` : (degrees + 360) % 360}</span>`;
  }).join('');
  return `<div id="gyro" aria-hidden="true" style="display:var(--show-gyro,none)"><div><div id="gyroTape">${marks}</div></div></div>`;
}

export function mountInstruments(flight, ship) {
  if (!$('gyro')) $('hud').insertAdjacentHTML('afterbegin', compass());
  $('speed').innerHTML = speedFace(flight) + '<span class="logReading"><span id="spd">0</span> 節</span>';
  $('pause').style.setProperty('--vessel', `url("${ship ? panorama(ship) : 'art/expedition.webp'}")`);
}

export function updateInstruments(speed, yaw, flight) {
  const fraction = Math.min(1, speed / limit(flight));
  $('logNeedle').style.transform = `rotate(${((fraction - 0.5) * sweep).toFixed(1)}deg)`;
  $('speed').style.setProperty('--way', (100 * fraction).toFixed(1) + '%');
  if (!Number.isFinite(yaw) || $('hud').classList.contains('battle')) return;
  const bearing = (((180 - (yaw * 180) / Math.PI) % 360) + 360) % 360;
  $('gyroTape').style.transform = `translateX(${(-bearing * tapeScale).toFixed(1)}px)`;
}
