// Local web Mercator, in metres at each view's central latitude. North is up.
export const areas = {
  keelung: {
    name: '基隆港',
    en: 'Keelung',
    code: 'KEL',
    lon: 121.744,
    lat: 25.152,
    width: 18,
    height: 15,
    span: 6.9,
  },
  kaohsiung: {
    name: '高雄港',
    en: 'Kaohsiung',
    code: 'KHH',
    lon: 120.283,
    lat: 22.6,
    width: 24,
    height: 25,
    span: 10.8,
  },
  liuqiu: {
    name: '小琉球',
    en: 'Xiaoliuqiu',
    code: 'LQ',
    lon: 120.406,
    lat: 22.3995,
    width: 44,
    height: 31,
    span: 21.7,
  },
};
const turn = Math.PI / 180;
const mercator = (lat) => Math.asinh(Math.tan(lat * turn));
export function project({ lon, lat }, x, y) {
  const r = 6378137 * Math.cos(lat * turn);
  return [r * (x - lon) * turn, r * (mercator(lat) - mercator(y))];
}
export function inside(area, [x, y]) {
  return Math.abs(x) <= area.width * 500 && Math.abs(y) <= area.height * 500;
}
