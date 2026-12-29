import { BY_ID } from '../fleet.js';

// A tiny overhead sprite. The port and starboard wings share the same outline.
function aircraft(hostile, gear) {
  const plane = document.createElement('canvas');
  plane.className = 'wing';
  plane.setAttribute('aria-hidden', 'true');
  plane.width = plane.height = 32;
  const c = plane.getContext('2d');
  const dark = '#162239',
    gold = '#ffd482';
  const paint = hostile ? '#af4047' : gear === 'kate' ? '#207777' : gear === 'dive' ? '#346592' : '#4d8276';
  const light = hostile ? '#ffc484' : '#acf2dc';
  function rect(color, x, y, w, h) {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  }
  for (let i = 0; i < 2; i++) {
    c.save();
    if (i) {
      c.translate(32, 0);
      c.scale(-1, 1);
    }
    for (let k = 0; k < 14; k++) {
      const far = k > 11;
      rect(dark, 15 - k, 9 + Math.floor(k * 0.2), 1, far ? 4 : 9 - Math.floor(k * 0.26));
      rect(paint, 15 - k, 10 + Math.floor(k * 0.2), 1, far ? 2 : 7 - Math.floor(k * 0.26));
      rect(far ? gold : light, 15 - k, 9 + Math.floor(k * 0.2), 1, 1);
    }
    rect(dark, 8, 24, 8, 4);
    rect(paint, 9, 24, 6, 3);
    rect(gold, 8, 24, 2, 2);
    rect('#defafcaa', 8, 3, 7, 1);
    c.restore();
  }
  rect(dark, 13, 5, 6, 14);
  rect(dark, 14, 2, 4, 27);
  rect(paint, 14, 6, 4, 12);
  rect(gold, 14, 5, 4, 2);
  rect(light, 15, 8, 2, 16);
  rect(dark, 14, 10, 4, 6);
  rect('#84cff4', 15, 10, 2, 4);
  rect('#ffebb5', 15, 10, 2, 1);
  rect(paint, 15, 23, 2, 6);
  rect(light, 15, 24, 1, 5);
  return plane;
}
function blast(field, x, y, delay, speed, size) {
  const star = document.createElement('i');
  star.className = 'impact';
  star.style.left = x + 'px';
  star.style.top = y + 'px';
  field.appendChild(star);
  star.animate(
    [
      { transform: 'translate(-50%,-50%) scale(.1)', opacity: 0.9 },
      { transform: 'translate(-50%,-50%) scale(' + size + ')', opacity: 1, offset: 0.37 },
      { transform: 'translate(-50%,-50%) scale(' + size * 1.35 + ')', opacity: 0 },
    ],
    { delay: speed * delay, duration: speed * 0.19 },
  );
}
export function exchange(field, team, ships, foeId, retaliate, speed) {
  if (!speed) return;
  const origin = field.getBoundingClientRect();
  function point(unit, fraction) {
    const r = unit.getBoundingClientRect();
    return [r.left - origin.left + r.width * fraction, r.top - origin.top + r.height * 0.48];
  }
  const rival = field.querySelector('.rival');
  const fleet = field.querySelectorAll('.unit');
  const carrier = BY_ID[foeId].type === 'CV';
  const pose = (x, y, a) => 'translate(' + x + 'px,' + y + 'px) translate(-50%,-50%) rotate(' + a + 'deg)';
  function launch([x, y], [u, v], air, j, enemy, gear) {
    const dx = u - x,
      dy = v - y;
    const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
    const start = enemy ? 0.46 + 0.019 * j : 0.019 * j;
    const flight = enemy ? 0.47 : 0.86;
    const gap = Math.min(20, origin.width * 0.034);
    if (!air) blast(field, x, y, enemy ? start + 0.14 : start, speed, 0.46);
    const n = enemy ? 1 : air ? 3 : 2;
    for (let k = 0; k < n; k++) {
      const p = air ? aircraft(enemy, gear) : document.createElement('span');
      if (!air) p.className = enemy ? 'shell hostile' : 'shell';
      field.appendChild(p);
      const lane = (k - (n - 1) / 2) * gap;
      const path = air
        ? [
            { transform: pose(x, y, angle + 90), opacity: 0 },
            {
              transform: pose(x + dx * 0.27, y + dy * 0.27 + lane - 20, angle + 90),
              opacity: 1,
              offset: 0.22,
            },
            { transform: pose(u, v + lane, angle + 90), opacity: 1, offset: 0.57 },
            { transform: pose(u - dx * 0.16, v + lane + 24, angle + 236), opacity: 1, offset: 0.73 },
            { transform: pose(x, y, angle + 270), opacity: 0 },
          ]
        : [
            { transform: pose(x, y, angle), opacity: 1 },
            { transform: pose(x + dx * 0.5, y + dy * 0.5 - 20 + lane, angle), opacity: 1 },
            { transform: pose(u, v + lane * 0.3, angle), opacity: 0.66 },
          ];
      p.animate(path, {
        duration: speed * (air ? flight : enemy ? 0.23 : 0.41),
        delay: speed * (start + 0.036 * k + (enemy && !air ? 0.14 : 0)),
      });
    }
  }
  for (const [j, unit] of fleet.entries()) {
    const ship = team[j];
    const cv = ship.type === 'CV';
    launch(point(unit, cv ? 0.54 : 0.78), point(rival, 0.36 + 0.07 * j), cv, j, false, ships[ship.id].gear);
    if (retaliate) {
      launch(point(rival, carrier ? 0.48 : 0.24), point(unit, 0.43), carrier, j, true);
      blast(field, ...point(unit, 0.43), 0.8 + j * 0.018, speed, 0.72);
    }
  }
  for (let k = 0; k < 3; k++)
    blast(field, ...point(rival, 0.28 + 0.19 * k), 0.427 + k * 0.057, speed, 1.24 - k * 0.12);
  rival.animate(
    [{ filter: 'none' }, { filter: 'brightness(1.9) drop-shadow(0 0 18px orange)' }, { filter: 'none' }],
    { duration: speed * 0.23, delay: speed * 0.44 },
  );
}
