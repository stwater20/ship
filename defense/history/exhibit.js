const entries = [
  ['kongo', '戰艦・金剛', '留意艦橋後方的兩座煙囪，以及分布在艦首和艦尾的主砲塔。'],
  ['nagato', '戰艦・長門', '艏艉各有兩座雙聯裝主砲塔。看看改裝後的艦橋，觀測台一層層向上堆疊。'],
  ['yamato', '戰艦・大和', '兩座主砲塔在艦首，一座在艦尾。每座有三根砲管，艦橋頂端橫跨著測距儀。'],
  [
    'ddg173',
    '神盾護衛艦・金剛',
    '舷號 DDG-173。網格狀的桅杆下方是有平面雷達天線的艦橋，艦尾則留給飛行甲板。',
  ],
  [
    'maya',
    '神盾護衛艦・摩耶',
    '舷號 DDG-179。比較兩艘現代護衛艦，可以看到不同形狀的桅杆，以及摩耶艦尾的機庫。',
  ],
];
const get = (id) => document.getElementById(id);
const buttons = document.querySelectorAll('.choices button');
buttons.forEach((button, index) => {
  button.addEventListener('click', () => {
    const [name, type, description] = entries[index];
    buttons.forEach((other) => other.setAttribute('aria-pressed', String(button === other)));
    get('portrait').src = '../art/' + name + '.webp';
    get('portrait').alt = type + '側視插畫';
    get('type').textContent = type;
    get('feature').textContent = description;
  });
});

const links = [...document.querySelectorAll('nav a')];
const sections = links.map((link) => document.querySelector(link.hash));
let current = -1;
function update() {
  const span = document.documentElement.scrollHeight - innerHeight;
  get('progress').style.transform = 'scaleX(' + Math.min(1, Math.max(0, scrollY / Math.max(1, span))) + ')';
  const next = sections.reduce(
    (active, section, i) => (section.getBoundingClientRect().top < 125 ? i : active),
    0,
  );
  if (current === next) return;
  current = next;
  links.forEach((link, i) =>
    i === next ? link.setAttribute('aria-current', 'location') : link.removeAttribute('aria-current'),
  );
}
window.addEventListener('scroll', update, { passive: true });
window.addEventListener('resize', update);
update();
