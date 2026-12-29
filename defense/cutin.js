// The simulation resumes at the instant of discharge. Skipping a cut-in never consumes another skill.
export function createCutin(root, finish) {
  const get = (selector) => root.querySelector(selector);
  const art = get('#keyArt');
  const fewer = matchMedia('(prefers-reduced-motion:reduce)');
  const artFor = (ship) => 'art/' + (ship.vls ? 'aegis' : 'salvo') + '-sky.webp';
  for (const vls of [true, false]) {
    const img = new Image();
    img.src = artFor({ vls });
  }
  for (let i = 0; i < 38; i++) {
    const spark = document.createElement('i');
    spark.style.cssText =
      'left:' +
      ((i * 43) % 103) +
      '%;top:' +
      ((i * 17) % 98) +
      '%;animation-delay:-' +
      (i % 13) / 10 +
      's;animation-duration:' +
      (1.05 + (i % 7) * 0.15) +
      's';
    get('.sparks').appendChild(spark);
  }
  let timer;
  function skip() {
    if (root.hidden) return;
    clearTimeout(timer);
    root.hidden = true;
    finish();
  }
  root.onclick = skip;
  return {
    skip,
    play(ship, count) {
      if (fewer.matches) return false;
      const modern = !!ship.vls;
      art.src = artFor(ship);
      root.classList.toggle('aegis', modern);
      get('#specialShip').textContent = ship.name + '　/　' + ship.roman;
      get('#specialTitle').textContent = modern ? '垂直齊射' : '彈幕齊射';
      get('#specialTargets').textContent =
        (modern ? 'VLS' : '全艦主砲') + '　·　鎖定 ' + String(count).padStart(2, '0') + ' 個目標';
      root.hidden = false;
      root.focus({ preventScroll: true });
      timer = setTimeout(skip, 2050);
      return true;
    },
  };
}
