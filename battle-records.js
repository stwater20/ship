// Each individual objective can be cleared on a different visit.
// A previous save's win is the first star. Additional stars pay out once.
export const trials = [
  { sky: '夕照', goal: '使用 2 次戰技', test: (m) => m.stats.skills >= 2 },
  { sky: '晴空', goal: '閃避 3 次來襲', test: (m) => m.stats.dodges >= 3 },
  {
    sky: '風雨',
    goal: '命中率達 75%',
    test: (m) => m.stats.shots > 0 && 4 * m.stats.hits >= 3 * m.stats.shots,
  },
  { sky: '月夜', goal: '保留至少 50 耐久', test: (m) => m.playerHP >= 50 },
];

export function readMedals(wins, stored) {
  return trials.map((_, index) => {
    const record = stored?.[index];
    return wins.has(index) ? 1 | (Number.isInteger(record) ? record & 6 : 0) : 0;
  });
}
export function evaluateTrial(index, match, previous) {
  const earned =
    match.result === 'win' ? 1 | (trials[index].test(match) ? 2 : 0) | (match.stats.perfect ? 4 : 0) : 0;
  const first = earned & ~previous;
  return {
    earned,
    best: previous | earned,
    bonus: ((first & 2 ? 1 : 0) + (first & 4 ? 1 : 0)) * 50,
  };
}
