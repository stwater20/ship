import { findStop, stops, cleanIds, sharedIds, move, spotUrl, mapLink } from './trip.js';

const root = new URL('./', import.meta.url);
const $ = (id) => document.getElementById(id);
const key = 'harbor.saved.v1';
function read() {
  try {
    return cleanIds(JSON.parse(localStorage.getItem(key)));
  } catch {
    return [];
  }
}
function el(tag, label, cls) {
  const n = document.createElement(tag);
  if (label) n.textContent = label;
  if (cls) n.className = cls;
  return n;
}
function action(text, label, fn) {
  const btn = el('button', text);
  btn.title = label;
  btn.setAttribute('aria-label', label);
  btn.onclick = fn;
  return btn;
}
function link(text, href, cls) {
  const a = el('a', text, cls);
  a.href = href;
  return a;
}
async function illustration(path) {
  const image = new Image();
  image.src = new URL(path, root);
  // A missing illustration should never prevent downloading the itinerary.
  return image.decode().then(
    () => image,
    () => null,
  );
}
const vignette = (stop) => 'spots/' + stop.id + '.svg';

// All artwork, typography and the itinerary stay on the visitor's device.
async function postcard(ids) {
  const points = ids.map(findStop);
  const ports = [...new Set(points.map((p) => p.key))];
  const [cover, seals, scenes] = await Promise.all([
    illustration('scenes/' + ports[0] + '.webp?v=5'),
    Promise.all(ports.map((port) => illustration('seals/' + port + '.svg'))),
    Promise.all(points.map((p) => illustration(vignette(p)))),
  ]);
  const c = document.createElement('canvas');
  const top = cover ? 448 : 22;
  const route = top + 196;
  const stride = 128;
  const end = route + points.length * stride;
  c.width = 1080;
  c.height = end + 132;
  const g = c.getContext('2d');
  g.fillStyle = '#fffdf5';
  g.fillRect(0, 0, c.width, c.height);
  // Two airmail edges and the port panorama, framed by unprinted paper.
  g.save();
  for (const y of [0, c.height - 16]) {
    g.setTransform(1, 0, -0.75, 1, 18, y);
    for (let i = 0; i < 18; i++) {
      g.fillStyle = i % 2 ? '#e36e54' : '#18547a';
      g.fillRect(i * 60, 0, 36, 16);
    }
  }
  g.restore();
  if (cover) g.drawImage(cover, 147, 0, 1894, 770, 48, 48, 984, 400);
  const line = (x, y, label, size, color, align = 'left') => {
    g.fillStyle = color;
    g.textAlign = align;
    g.font = '650 ' + size + 'px -apple-system,BlinkMacSystemFont,"PingFang TC",sans-serif';
    g.fillText(label, x, y);
  };
  line(64, top + 71, 'TAIWAN    /    HARBOR GUIDE', 25, '#137778');
  line(60, top + 151, '我的海港行程', 62, '#113d58');
  const stamps = seals.filter(Boolean);
  stamps.forEach((seal, i) => {
    g.save();
    g.translate(942 - (stamps.length - i - 1) * 167, top + 98);
    g.rotate(i % 2 ? 0.12 : -0.16);
    g.drawImage(seal, -78, -78, 156, 156);
    g.restore();
  });
  g.fillStyle = '#afc6c3';
  for (const y of [route, end]) g.fillRect(60, y, 960, 2);
  for (let y = route + stride / 2; y < end - stride / 2; y += 14) g.fillRect(101, y, 4, 7);
  points.forEach((p, i) => {
    const y = route + stride * (i + 0.5);
    g.fillStyle = '#116b78';
    g.beginPath();
    g.arc(103, y, 33, 0, Math.PI * 2);
    g.fill();
    line(103, y + 11, String(i + 1).padStart(2, '0'), 30, '#fffdf5', 'center');
    if (scenes[i]) g.drawImage(scenes[i], 168, y - 46, 188, 92);
    line(scenes[i] ? 388 : 168, y + 15, p.name, 42, '#153d56');
    line(1016, y + 11, p.port, 32, '#456a7e', 'right');
  });
  line(64, end + 69, '海港漫遊   ·   SecTools.tw', 30, '#17506b');
  line(1016, end + 69, 'ship.sectools.tw/coast/', 30, '#176a83', 'right');
  const blob = await new Promise((resolve) => c.toBlob(resolve, 'image/png'));
  if (!blob) throw Error('image');
  const a = link('', URL.createObjectURL(blob));
  a.download = '海港漫遊行程.png';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
export function planner() {
  const dialog = $('plan'),
    list = $('planList');
  let saved = read(),
    shared = [],
    persistent = true;
  const active = () => (shared.length ? shared : saved);
  function update() {
    $('planCount').textContent = saved.length || '';
    $('myPlan').setAttribute('aria-label', '我的行程，' + saved.length + ' 個景點');
    for (const btn of document.querySelectorAll('button[data-save]')) {
      const spot = findStop(btn.dataset.save);
      if (!spot) continue;
      const on = saved.includes(spot.id);
      btn.setAttribute('aria-pressed', String(on));
      btn.title = on ? '從行程移除' + spot.name : '加入行程 · ' + spot.name;
      btn.setAttribute('aria-label', btn.title);
      btn.querySelector('span').textContent = on ? '已加入' : '加入行程';
    }
    for (const btn of document.querySelectorAll('[data-add-area]')) {
      const done = stops.filter((s) => s.key === btn.dataset.addArea).every((s) => saved.includes(s.id));
      btn.querySelector('span').textContent = done ? '查看我的行程' : '整條路線加入行程';
    }
  }
  function persist(ids) {
    saved = cleanIds(ids);
    try {
      localStorage.setItem(key, JSON.stringify(saved));
      persistent = true;
    } catch {
      persistent = false;
    }
    update();
  }
  function draw() {
    const ids = active(),
      preview = !!shared.length;
    $('planTitle').textContent = preview ? '朋友分享的海港行程' : '我的海港行程';
    $('planHint').textContent = preview
      ? '可把這些景點加入自己的行程，原有安排會保留。'
      : ids.length
        ? persistent
          ? '行程保存在這台裝置的瀏覽器，可用箭頭調整順序。'
          : '瀏覽器沒有啟用儲存。離開前請先複製連結或下載行程圖。'
        : '從下方選一個海域，點景點旁的書籤就能加入行程。';
    list.replaceChildren();
    $('addShared').hidden = !preview;
    $('tripActions').hidden = !ids.length;
    $('planMsg').textContent = '';
    $('shareUrl').hidden = true;
    $('planEmpty').hidden = !!ids.length;
    ids.forEach((id, i) => {
      const s = findStop(id);
      const row = el('li');
      const location = link('', new URL(spotUrl(s), root), 'stopLink');
      const photo = el('span', '', 'stopPhoto');
      photo.setAttribute('aria-hidden', 'true');
      const art = el('img');
      art.alt = '';
      art.onerror = () => art.remove();
      art.src = new URL(vignette(s), root);
      photo.append(art, el('b', String(i + 1).padStart(2, '0')));
      const label = el('span');
      label.append(el('small', s.port), el('strong', s.name));
      location.append(photo, label);
      location.onclick = () => dialog.close();
      row.append(location);
      const tools = el('div');
      if (!preview) {
        for (const step of [-1, 1]) {
          const btn = action(step < 0 ? '↑' : '↓', (step < 0 ? '上移' : '下移') + s.name, () => {
            persist(move(ids, id, step));
            draw();
            const target = list.children[i + step];
            (target.querySelector('button:not(:disabled)') || target.querySelector('a')).focus({
              preventScroll: true,
            });
            target.scrollIntoView({ block: 'nearest' });
          });
          btn.disabled = i + step < 0 || i + step >= ids.length;
          tools.append(btn);
        }
        tools.append(
          action('×', '移除' + s.name, () => {
            persist(ids.filter((v) => v !== id));
            draw();
            (
              list.children[Math.min(i, list.children.length - 1)]?.querySelector('button:last-child') ||
              $('planClose')
            ).focus();
          }),
        );
      } else {
        const a = link('地圖', mapLink(s));
        a.target = '_blank';
        a.rel = 'noopener';
        tools.append(a);
      }
      row.append(tools);
      list.append(row);
    });
  }
  function open(ids = []) {
    shared = ids;
    draw();
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
  }
  $('myPlan').onclick = () => open();
  $('planClose').onclick = () => dialog.close();
  dialog.addEventListener('close', () => {
    if (shared.length && location.hash.startsWith('#trip='))
      history.replaceState(null, '', location.pathname + location.search);
    shared = [];
  });
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) {
      const r = dialog.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
        dialog.close();
    }
  });
  $('addShared').onclick = () => {
    persist([...saved, ...shared]);
    if (location.hash.startsWith('#trip='))
      history.replaceState(null, '', location.pathname + location.search);
    open();
    $('planMsg').textContent = '已將分享的景點加入行程。';
  };
  $('copyPlan').onclick = async () => {
    const url = root.href + '#trip=' + active().join(',');
    try {
      await navigator.clipboard.writeText(url);
      $('planMsg').textContent = '已複製行程連結，可傳給同行的朋友。';
    } catch {
      const input = $('shareUrl');
      input.hidden = false;
      input.value = url;
      input.select();
      $('planMsg').textContent = '選取下方連結即可複製。';
    }
  };
  $('downloadPlan').onclick = async () => {
    $('downloadPlan').disabled = true;
    try {
      await postcard(active());
      $('planMsg').textContent = '行程圖已產生。';
    } catch {
      $('planMsg').textContent = '無法下載圖片，請使用複製連結。';
    } finally {
      $('downloadPlan').disabled = false;
    }
  };
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-save],button[data-add-area]');
    if (!btn) return;
    if (btn.dataset.addArea) {
      persist([...saved, ...stops.filter((s) => s.key === btn.dataset.addArea).map((s) => s.id)]);
      open();
      return;
    }
    const id = btn.dataset.save,
      added = !saved.includes(id);
    persist(added ? [...saved, id] : saved.filter((s) => s !== id));
    $('savedNotice').textContent = findStop(id).name + (added ? '已加入行程' : '已從行程移除');
  });
  const receive = () => {
    const ids = sharedIds(location.hash);
    if (ids.length) open(ids);
    else if (dialog.open && shared.length) dialog.close();
  };
  window.addEventListener('hashchange', receive);
  window.addEventListener('storage', (e) => {
    if (e.key === key) {
      saved = read();
      update();
      if (dialog.open) draw();
    }
  });
  window.addEventListener('pageshow', (e) => {
    if (e.persisted && persistent) {
      saved = read();
      update();
    }
  });
  update();
  receive();
  return update;
}
