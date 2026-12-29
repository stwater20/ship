import * as navy from './navy.js';
import * as extra from './extra.js';

const query = document.querySelector('#query');
const role = document.querySelector('#role');
const buttons = [...document.querySelectorAll('[data-state]')];
const reset = document.querySelector('#reset');
const inventory = document.querySelector('#inventory');
const count = document.querySelector('#count');
const empty = document.querySelector('#empty');
const filters = document.querySelector('#filters');
const list = document.querySelector('#planes');
const back = document.querySelector('#back');
const details = document.querySelector('details');

function element(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

// Normalize full-width model codes and both common ways of typing a dash.
const normalize = (text) => text.normalize('NFKC').toLowerCase().replace(/[‐‑–—-]/g, '');
function entry([code, name, maker, use, status, note, ref], sources) {
  const [label, url] = sources[ref];
  const row = document.createElement('li');
  const title = element('div', 'name', '');
  title.append(element('h3', '', name), element('span', 'maker', maker));
  const badge = element('span', 'status', status);
  badge.dataset.kind = status;
  const source = element('a', 'source', '來源');
  source.href = url;
  source.target = '_blank';
  source.rel = 'noopener noreferrer';
  source.title = label;
  source.setAttribute('aria-label', `${name}的來源，${label}（另開分頁）`);
  row.append(
    element('span', 'code', code),
    title,
    element('span', 'role', use),
    badge,
    element('p', 'note', note),
    source,
  );
  const text = normalize([code, name, maker, use, status, note].join(' '));
  return { row, text, use, status };
}

const records = [navy, extra].flatMap(({ planes, sources }) => planes.map((p) => entry(p, sources)));
list.append(...records.map((record) => record.row));
for (const use of ['戰鬥', '攻擊', '轟炸', '偵察', '水上', '教練', '運輸', '其他']) {
  role.add(new Option(use, use));
}

const url = new URL(location.href);
query.value = url.searchParams.get('q') || '';
role.value = url.searchParams.get('role') || '';
if (role.selectedIndex < 0) role.selectedIndex = 0;
let state = buttons.find((b) => b.dataset.state === url.searchParams.get('state'))?.dataset.state || '';

function filter() {
  const terms = normalize(query.value).trim().split(/\s+/).filter(Boolean);
  let matches = 0;
  for (const { row, text, use, status } of records) {
    const visible = (!role.value || role.value === use) && (!state || state === status)
      && terms.every((term) => text.includes(term));
    row.hidden = !visible;
    if (visible) matches++;
  }
  for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset.state === state));
  reset.hidden = !query.value && !role.value && !state;
  count.textContent = reset.hidden ? `收錄 ${records.length} 筆` : `${matches} / ${records.length} 筆`;
  inventory.hidden = !matches;
  empty.hidden = !!matches;
}

function update() {
  const catalogue = document.querySelector('#catalogue');
  const scrolled = catalogue.getBoundingClientRect().top < 0;
  filter();
  if (scrolled) window.scrollTo(0, catalogue.getBoundingClientRect().top + scrollY);
  const current = new URL(location.href);
  for (const [key, value] of Object.entries({ q: query.value.trim(), role: role.value, state })) {
    if (value) current.searchParams.set(key, value);
    else current.searchParams.delete(key);
  }
  if (current.href !== location.href) history.replaceState(null, '', current);
}

function clear() {
  state = role.value = query.value = '';
  update();
  query.focus({ preventScroll: true });
}

filter();
filters.addEventListener('submit', (event) => {
  event.preventDefault();
  query.blur();
  update();
});
query.addEventListener('input', update);
role.addEventListener('change', update);
for (const button of buttons) button.addEventListener('click', () => {
  state = button.dataset.state;
  update();
});
reset.addEventListener('click', clear);
empty.querySelector('button').addEventListener('click', clear);
document.addEventListener('click', (event) => {
  if (!details.contains(event.target)) details.open = false;
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && details.open) {
    details.open = false;
    details.querySelector('summary').focus();
  }
});
function toggleBack() {
  back.hidden = scrollY < 650;
}
toggleBack();
window.addEventListener('scroll', toggleBack, { passive: true });
