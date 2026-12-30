// Keep all ships and category anchors usable even when JavaScript is disabled.
(() => {
  const search = document.querySelector('.search');
  const input = search.querySelector('input');
  const results = document.querySelector('.results');
  const groupsTop = document.querySelector('.groups');
  const links = [...document.querySelectorAll('.classes a')];
  const normalize = (s) => s.normalize('NFKD').replace(/[\u0300-\u036f\s]/g, '').toLowerCase();
  const groups = links.map((link) => {
    const section = document.querySelector(link.hash);
    const cards = [...section.querySelectorAll('.card')].map((card) => ({
      card,
      words: normalize(card.textContent + card.dataset.keywords),
    }));
    return { section, cards };
  });

  function filter() {
    const query = normalize(input.value);
    let total = 0;
    for (const { section, cards } of groups) {
      let count = 0;
      for (const { card, words } of cards) {
        card.hidden = !words.includes(query);
        if (!card.hidden) count++;
      }
      section.hidden = count === 0;
      total += count;
    }
    results.hidden = !query;
    results.querySelector('[role="status"]').textContent = total ? '找到 ' + total + ' 艘艦艇' : '找不到符合的艦艇';
  }

  function resetSearch() {
    input.value = '';
    filter();
  }

  search.hidden = false;
  input.addEventListener('input', () => {
    filter();
    // Bring results back into view when a search starts deep in the directory.
    if (groupsTop.getBoundingClientRect().top < 0) groupsTop.scrollIntoView();
  });
  results.querySelector('button').addEventListener('click', () => {
    resetSearch();
    input.focus();
  });
  for (const link of links) link.addEventListener('click', resetSearch);
  window.addEventListener('pageshow', filter);
  window.addEventListener('popstate', () => {
    const target = document.getElementById(location.hash.slice(1));
    if (target?.hidden) {
      resetSearch();
      target.scrollIntoView();
    }
  });
})();
