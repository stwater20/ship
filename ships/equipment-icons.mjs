// Small illustrations for the harbour and static ship pages. Each heading keeps its visible text.
const brass = '#ffb32d';
const water = '#60c9df';
const sea = '<path d="M3 36q5 4 10 0t10 0 10 0 11 0"/>';
const dial = `<circle cx="24" cy="24" r="18" fill="${brass}"/><circle cx="24" cy="24" r="14"/>
  <path d="M24 10v3m0 22v3M10 24h3m22 0h3"/>`;
const book = `<rect x="8" y="5" width="31" height="37" rx="3" fill="${brass}"/><path d="M39 36H11a3 3 0 0 0 0 6h28zM14 5v31"/>`;
const boat = `<path fill="${water}" d="M3 24h42l-7 10H10Z"/><path d="M7 29h35"/>${sea}`;
const rope = `<path d="M4 35 44 12" stroke-width="6"/><path d="M4 35 44 12" stroke="${brass}" stroke-width="2.6"/>`;
const compass = dial + `<path d="m14 34 6-14 14-6-6 14Z" fill="${water}"/><path d="m20 20 14-6-6 14Z" fill="${brass}"/>`;
const flag = `<path d="M9 42V7"/><circle cx="9" cy="6" r="3" fill="${brass}"/><path d="M9 11q8-4 16 0t15 0v18q-7 4-15 0t-16 0z" fill="${water}"/><path d="M9 11q8-4 16 0v18q-8-4-16 0z" fill="${brass}"/>`;
const deck = `<path d="M6 38V13L24 5l18 8v25z" fill="${water}"/><path d="M6 13h36M6 26h36"/>`;
const reel = `<rect x="10" y="14" width="28" height="18" rx="1" fill="${brass}"/><path d="M14 14v18m5 0V14m5 0v18m5 0V14m5 0v18"/><rect x="5" y="8" width="5" height="30" rx="2"/><rect x="38" y="8" width="5" height="30" rx="2"/>`;
const icons = {
  信號旗: flag,
  船旗: flag,
  磁羅經: compass,
  電羅經: compass,
  方位圈: dial + '<path d="m11 32 26-16m-27 9 2 9m22-21 4 9"/>',
  車鐘: `<path d="M19 43V26h10v17M13 43h22"/><circle cx="24" cy="19" r="15" fill="${brass}"/><circle cx="24" cy="19" r="10"/><path d="M24 5v5M11 19h4m18 0h4M24 19l12-9" stroke-width="3"/>`,
  救生衣: `<path d="M5 41V19q6-1 6-12l8-2 5 13 5-13 8 2q0 11 6 12v22H5Z" fill="${brass}"/><path d="M24 18v23M5 24h38v5H5ZM13 14h4v5h-4zm18 0h4v5h-4Z"/>`,
  救生圈: `<path d="M15 6h18l9 9v18l-9 9H15l-9-9V15z"/><circle cx="24" cy="24" r="19" fill="${brass}"/><path d="m7 15 8-8 26 26-8 8Zm26-8 8 8-26 26-8-8z"/><circle cx="24" cy="24" r="10"/>`,
  救生艇: `<path d="M8 25v-8l9-7h14l9 7v8" fill="${brass}"/><path d="M9 17h30M25 11v11"/>${boat}`,
  救生筏: `<path d="M6 26 14 9h20l8 17z" fill="${brass}"/><path d="M18 26V16h12v10Z"/><rect x="3" y="25" width="42" height="9" rx="4" fill="${water}"/>${sea}`,
  拖船: `<path d="M8 24V13h19v11M6 13h23M18 13V6M31 24V9h7v15" fill="${brass}"/><path d="M12 17h3m5 0h3"/>${boat}`,
  六分儀: `<path d="M23 5 4 33q20 17 40 0Z" fill="${brass}"/><path d="M23 13 11 31q12 9 25 0Z"/><path d="M23 6v38M5 13l34 8" fill="none"/><path d="m27 15 15 3-1 6-15-3Z" fill="${water}"/>`,
  航海天文鐘: dial + '<path d="M24 15v9l8 5"/><circle cx="24" cy="24" r="2"/>',
  氣壓計: dial + `<path d="M15 21a10 10 0 0 1 18 0" fill="none" stroke="${water}" stroke-width="4"/><path d="m21 29 9-13"/><circle cx="24" cy="24" r="2"/>`,
  舷窗: `<circle cx="24" cy="24" r="19" fill="${brass}"/><circle cx="24" cy="24" r="13" fill="${water}"/><path d="M24 8h.1M8 24h.1M40 24h.1M24 40h.1"/><path d="m16 25 9-9m-4 13 7-7" stroke="white"/>`,
  繫船絞車: reel + '<path d="M3 39h42"/>',
  測速繩: rope + `<g fill="${water}"><circle cx="11" cy="31" r="4"/><circle cx="24" cy="24" r="4"/><circle cx="37" cy="16" r="4"/></g>`,
  繫纜: rope + `<path d="M11 8h26v7h-5v22h8v5H8v-5h8V15h-5Z" fill="${water}"/><path d="m11 30 26-9v6l-26 9Z" fill="${brass}"/>`,
  測深鉛錘: `<path d="M24 4v19m-5-15h10m-10 7h10"/><path d="m17 41 4-18h6l4 18Z" fill="${brass}"/>`,
  曳繩計程儀: `<path d="M3 24h25"/><path d="M26 24c-7-22 16-24 5 0 8 23-16 23-5 0" fill="${water}"/><path d="M15 21h20l8 3-8 3H15z" fill="${brass}"/>`,
  防鼠板: rope + `<ellipse cx="24" cy="24" rx="13" ry="20" transform="rotate(-25 24 24)" fill="${water}"/><path d="M4 35 24 24" stroke-width="6"/><path d="M4 35 24 24" stroke="${brass}" stroke-width="2.6"/>`,
  蒸汽動力: `<path d="M10 24V13h9v11m9 0V13h9v11" fill="${brass}"/><path d="M15 9q-2-5 8-5m10 5q0-4 9-4" fill="none"/>${boat}`,
  艏錨: `<circle cx="24" cy="9" r="6" fill="${brass}"/><path d="M24 15v27M5 25q3 12 19 17 16-4 19-17M13 20h22m-30 12v-8l8 4m22 0 8-4v8" stroke-width="3" fill="none"/>`,
  吃水標: `<path d="M15 38V5h17v33" fill="${brass}"/><path d="M15 11h9m-9 6h5m-5 6h9m-9 6h5"/>${sea}`,
  主甲板: deck + `<path d="M5 12h38v6H5Z" fill="${brass}"/>`,
  船體肋骨: `<path d="M4 9q3 28 20 32Q41 37 44 9Z" fill="${water}"/><path d="M12 9q2 20 12 26Q34 29 36 9M24 9v31" fill="none"/>`,
  隔艙壁: deck + `<path d="M21 6h6v32h-6Z" fill="${brass}"/>`,
  飛行甲板: `<path d="M9 43 16 5h16l7 38Z" fill="${water}"/><path d="M24 9v32" stroke-dasharray="4 4"/><path d="M9 35h30v6H9z" fill="${brass}"/>`,
  機庫甲板: deck + `<path d="M12 38V19h24v19z" fill="${brass}"/><path d="M12 24h24m-24 7h24"/>`,
  航海日誌: book + '<path d="M19 14h14m-14 6h14m-14 6h9"/>',
  航海曆: book + '<path d="m26 11 2 6 6 2-6 2-2 6-2-6-6-2 6-2Z"/>',
  海圖: `<path d="m4 10 13-5 14 5 13-5v33l-13 5-14-5-13 5Z" fill="${water}"/><path d="M17 5v33m14-28v33"/><path d="m9 30 16-12 11 9" fill="none" stroke-dasharray="3 4"/><circle cx="36" cy="27" r="4" fill="${brass}"/>`,
};

export function equipmentIcon(name) {
  if (!icons[name]) throw new Error(`Missing equipment illustration for ${name}`);
  return `<svg class="instrument" aria-hidden="true" viewBox="0 0 48 48" stroke="#11384c" stroke-width="2.3" fill="white" stroke-linejoin="round" stroke-linecap="round">${icons[name]}</svg>`;
}
