import { areas } from './geo.js';
import { paintings } from './paintings.js';

const $ = (id) => document.getElementById(id);
const hero = document.querySelector('.panorama');
const gallery = $('gallery');
const frame = gallery.querySelector('.printFrame');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let painting = $('painting');
let current = 0;
let requested = 0;
let pending = 0;

function loadArt(url) {
  const img = new Image();
  img.src = url;
  return img.decode().then(() => img);
}

// Keep the last scene, caption and destination together until the new image is ready.
async function change(step) {
  requested = (requested + step + paintings.length) % paintings.length;
  const index = requested;
  const request = ++pending;
  if (index === current) return;
  const scene = paintings[index];
  let image;
  try {
    image = await loadArt('./scenes/' + scene.key + '.webp?v=5');
  } catch {
    if (request === pending) {
      requested = current;
      document.querySelector(gallery.open ? '#printStatus' : '#savedNotice').textContent =
        '暫時無法載入這幅海景。';
    }
    return;
  }
  if (request !== pending) return;
  current = index;
  image.alt = scene.alt;
  image.id = 'painting';
  painting.replaceWith(image);
  painting = image;
  hero.dataset.port = scene.key;
  for (const label of document.querySelectorAll('.paintingName')) label.textContent = scene.caption;
  $('portLink').href = './' + scene.key + '/';
  $('portLink').querySelector('span').textContent = scene.link;
  if (gallery.open) renderPrint();
  else if (!reduced.matches) painting.animate([{ opacity: 0.55 }, { opacity: 1 }], { duration: 420 });
}

// The preview is the same canvas sent to the visitor, without a server round trip.
async function renderPrint() {
  const art = painting;
  const { key, alt } = paintings[current];
  const area = areas[key];
  $('savePrint').disabled = true;
  $('printStatus').textContent = '';
  const seal = await loadArt('./seals/' + key + '.svg').catch(() => null);
  if (!gallery.open || art !== painting) return;
  const card = document.createElement('canvas');
  card.width = 1800;
  card.height = 1080;
  card.setAttribute('role', 'img');
  card.setAttribute('aria-label', area.name + '明信片，' + alt);
  const g = card.getContext('2d');
  g.fillStyle = '#fffdf5';
  g.fillRect(0, 0, card.width, card.height);
  g.drawImage(art, 310, 0, 1731, 770, 44, 44, 1712, 762);
  const ink = { keelung: '#15567d', kaohsiung: '#9b432f', liuqiu: '#116359' }[key];
  g.fillStyle = ink;
  g.font = 'bold 77px "Songti TC", "Noto Serif TC", serif';
  g.fillText(area.name, 62, 930);
  g.font = 'bold 29px system-ui, sans-serif';
  g.fillText(area.en.toUpperCase().split('').join(' ') + '    /    T A I W A N', 69, 1001);
  g.font = '500 29px system-ui, sans-serif';
  g.textAlign = 'right';
  g.fillText('海港漫遊   ·   SecTools.tw', 1466, 999);
  if (seal) {
    g.translate(1629, 933);
    g.rotate(-0.17);
    g.drawImage(seal, -109, -109, 218, 218);
  }
  frame.replaceChildren(card);
  $('savePrint').disabled = false;
}

$('savePrint').onclick = () => {
  const filename = paintings[current].caption + '.png';
  frame.firstChild.toBlob((blob) => {
    if (!blob) {
      $('printStatus').textContent = '無法儲存明信片，請稍後再試。';
      return;
    }
    const a = document.createElement('a');
    a.download = filename;
    a.href = URL.createObjectURL(blob);
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }, 'image/png');
};
$('viewPrint').onclick = async () => {
  try {
    await painting.decode();
    gallery.showModal();
    renderPrint();
  } catch {
    $('savedNotice').textContent = '暫時無法載入明信片。';
  }
};
$('closePrint').onclick = () => gallery.close();
gallery.addEventListener('close', () => frame.replaceChildren());
gallery.addEventListener('click', (e) => {
  if (e.target === gallery) gallery.close();
});
for (const btn of document.querySelectorAll('[data-step]'))
  btn.onclick = () => change(Number(btn.dataset.step));
for (const target of [gallery, hero.querySelector('.artControls')]) {
  target.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    change(e.key === 'ArrowLeft' ? -1 : 1);
  });
}
hero.querySelector('.artControls').hidden = false;
for (const target of [hero.querySelector('.bay'), frame]) {
  let start;
  target.addEventListener(
    'touchstart',
    (e) => {
      start = e.touches.length === 1 ? e.touches[0] : null;
    },
    { passive: true },
  );
  target.addEventListener('touchend', (e) => {
    if (!start) return;
    const dx = e.changedTouches[0].clientX - start.clientX;
    const dy = e.changedTouches[0].clientY - start.clientY;
    if (Math.abs(dx) > Math.max(48, 2 * Math.abs(dy))) change(dx < 0 ? 1 : -1);
    start = null;
  });
}

// Animate only the water. The hull and coastline stay perfectly still.
function seaLight() {
  const canvas = $('surf');
  const ctx = canvas.getContext('2d');
  const gleam = new Path2D('M-15 0Q-1 -1 0 -13Q1 -1 15 0Q1 1 0 13Q-1 1 -15 0Z');
  const spray = Array.from({ length: 165 }, () => ({
    speed: 0.6 + Math.random() * 1.4,
    phase: Math.random(),
    x: Math.random(),
    y: Math.random(),
  }));
  let raf = 0,
    last = 0,
    inView = false;
  function tick(ms) {
    raf = requestAnimationFrame(tick);
    if (ms - last < 40) return;
    last = ms;
    const { bow, stern, key } = paintings[current];
    const t = ms / 1000;
    ctx.clearRect(0, 420, 2041, 350);
    ctx.fillStyle = key === 'kaohsiung' ? '#fff7d2' : '#fff';
    for (const [i, p] of spray.entries()) {
      const f = (t * p.speed + p.phase) % 1;
      if (i < 80) {
        // Individual droplets thrown off the bow, falling back under gravity.
        const x = bow[0] - p.x * 90 + 80 * f;
        const y = bow[1] - (26 + p.y * 77) * 4 * f * (1 - f) + 19 * f;
        ctx.globalAlpha = Math.sin(Math.PI * f) * 0.91;
        ctx.beginPath();
        ctx.arc(x, y, 0.6 + 1.6 * p.x, 0, Math.PI * 2);
        ctx.fill();
      } else if (i < 105) {
        const a = (0.4 * t + p.phase) % 1;
        ctx.globalAlpha = 0.68 * Math.sin(a * Math.PI);
        ctx.beginPath();
        ctx.ellipse(
          stern[0] + 455 * a,
          stern[1] - 60 * a + p.y * 48,
          4 + p.x * 24,
          1.6,
          -0.15,
          0,
          2 * Math.PI,
        );
        ctx.fill();
      } else {
        const x = 380 + 1580 * p.x + 12 * Math.cos(2 * f * Math.PI);
        const y = (x < 950 ? 525 : 658) + p.y * (x < 950 ? 244 : 111);
        const light = Math.max(0, Math.sin(t * p.speed * 2 + p.phase * 7)) ** 4;
        ctx.globalAlpha = light;
        if (i % 3) ctx.fillRect(x, y, 3 + 22 * light, 2);
        else {
          ctx.save();
          ctx.translate(x, y);
          ctx.scale(light, light);
          ctx.fill(gleam);
          ctx.restore();
        }
      }
    }
  }
  function sync() {
    const active = inView && !reduced.matches && !document.hidden && !gallery.open;
    if (active && !raf) raf = requestAnimationFrame(tick);
    if (!active && raf) {
      cancelAnimationFrame(raf);
      raf = 0;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  }
  new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting;
    sync();
  }).observe(canvas);
  reduced.addEventListener('change', sync);
  document.addEventListener('visibilitychange', sync);
  new MutationObserver(sync).observe(gallery, { attributes: true, attributeFilter: ['open'] });
}
seaLight();
