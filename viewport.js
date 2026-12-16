// Some hosts add a fixed banner outside <body>. Reserve its visible area,
// including the collapse handle. The host continues to own the banner.
export let gameHeight = globalThis.innerHeight;

export function getPlayArea(height, boxes) {
  let top = 0,
    bottom = 0;
  const handle = 28;
  for (const box of boxes) {
    if (!box.width || !box.height || box.height > height * 0.55) continue;
    if (box.bottom >= height - 1 && box.top <= height) bottom = Math.max(bottom, height - box.top + handle);
    else if (box.top <= 1 && box.bottom >= 0) top = Math.max(top, box.bottom + handle);
  }
  top = Math.ceil(top);
  bottom = Math.ceil(bottom);
  // Do not let multiple overlapping overlays collapse the render buffer.
  if (height - top - bottom < 160) return { top: 0, bottom: 0, available: height };
  return { top, bottom, available: height - top - bottom };
}

export function observeViewport() {
  const root = document.documentElement;
  const body = document.body;
  let frame;
  const anchors = new Set();
  const queue = () => {
    if (!frame) frame = requestAnimationFrame(measure);
  };
  const sizes = new ResizeObserver(queue);
  const changes = new MutationObserver(queue);
  const discover = () => {
    const candidates = document.querySelectorAll('html > ins, body > ins');
    sizes.disconnect();
    changes.disconnect();
    anchors.clear();
    changes.observe(body, { attributes: true, attributeFilter: ['style'] });
    for (const el of candidates) {
      anchors.add(el);
      sizes.observe(el);
      changes.observe(el, { attributes: true, attributeFilter: ['style', 'class'] });
    }
    queue();
  };
  function measure() {
    frame = null;
    const boxes = [];
    for (const el of anchors) {
      const css = getComputedStyle(el);
      if (css.position === 'fixed' && css.visibility !== 'hidden') boxes.push(el.getBoundingClientRect());
    }
    const { top, bottom, available } = getPlayArea(innerHeight, boxes);
    const css = getComputedStyle(body);
    root.style.setProperty('--reserved-top', top + 'px');
    root.style.setProperty('--reserved-bottom', bottom + 'px');
    root.style.setProperty('--extra-top', Math.max(0, top - parseFloat(css.paddingTop)) + 'px');
    root.style.setProperty('--extra-bottom', Math.max(0, bottom - parseFloat(css.paddingBottom)) + 'px');
    root.classList.toggle('inset-page', top + bottom > 0);
    root.classList.toggle('short-page', top + bottom > 0 && available < 645);
    root.classList.toggle('compact-page', top + bottom > 0 && available < 555);
    if (gameHeight !== available) {
      gameHeight = available;
      window.dispatchEvent(new Event('playresize'));
    }
  }
  const tree = new MutationObserver(discover);
  tree.observe(root, { childList: true });
  tree.observe(body, { childList: true });
  window.addEventListener('resize', measure);
  document.addEventListener('transitionend', (e) => {
    if (anchors.has(e.target)) queue();
  });
  discover();
  measure();
}
