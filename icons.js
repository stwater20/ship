const shapes = {
  formation: '<path d="M12 2l4 12-4-2-4 2 4-12ZM5 10l3 11-3-2-4 2 4-11Zm14 0 4 11-4-2-3 2 3-11Z"/>',
  shield: '<path d="M12 2 3 6v5q0 7 9 11 9-4 9-11V6zM8 12l3 3 5-6"/>',
  reticle: '<circle cx="12" cy="12" r="8"/><path d="M2 12h5m10 0h5M12 2v5m0 10v5"/><circle cx="12" cy="12" r="1"/>',
  torpedo: '<path d="M12 2l2 4v8l1 3-3-1-3 1 1-3V6zM12 19v3M6 8 3 5l-1 4 4 8m0 2 1 2M18 8l3-3 1 4-4 8m0 2-1 2"/>',
  rapid: '<path d="M3 6h11l-2-2m2 2-2 2M6 12h15l-2-2m2 2-2 2M3 18h11l-2-2m2 2-2 2"/>',
  heavy: '<path d="M2 21v-5l3-3h9l4 4v4H2zm4-8L16 3l2 2-8 8m3 0 7-7 2 2-7 7M5 17h7"/>',
  wing: '<path d="m12 2 2 7 8 5v2l-9-2v5l3 2-4-1-4 1 3-2v-5l-9 2v-2l8-5zM3 4l3 3m15-3-3 3"/>',
  plane: '<path d="M10 9 2 14v2l8-2v5l-3 2v1l5-1 5 1v-1l-3-2v-5l8 2v-2l-8-5V5c0-4-4-4-4 0z" fill="currentColor" stroke-width="1"/>',
  duel: '<path d="m3 3 5 1 12 13-3 3L4 8zm10 15 5-5m0 5 3 3M14 7l3-3 4-1-1 5-3 3M7 14l-3 3 3 3 3-3M3 21l3-3m0-5 5 5"/>',
  festival: '<path d="M4 21Q6 12 13 9M9 21q0-4 5-8M3 16q0-4 6-7M13 2v3m7-1-3 3m5 3h-3m1 6-3-3M7 3l3 3M2 6l2 1m11 13h4m-2-2v4"/>',
  anchor:
    '<circle cx="12" cy="5" r="3"/><path d="M12 8v14M7 11h10M2 14q2 7 10 8 8-1 10-8M2 18v-4l4 1m12 0 4-1v4"/>',
  book: '<path d="M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14"/>',
  tree: '<path d="M9 3h6v5H9zM2 16h6v5H2zm14 0h6v5h-6zM12 8v4M5 16v-4h14v4"/>',
  map: '<path d="m2 5 7-2 6 3 7-2v15l-7 2-6-3-7 2V5Zm7-2v15m6-12v15"/>',
  compass: '<circle cx="12" cy="12" r="10"/><path d="m17 7-3 7-7 3 3-7zM10 10l4 4"/>',
  medal:
    '<path d="M8 14 5 22l5-2 2-4 2 4 5 2-3-8"/><circle cx="12" cy="9" r="7"/><path d="m12 6 1 2 2 .4-1.6 1.5.3 2.4L12 11l-2 1.3.5-2.4L9 8.4l2-.4Z" fill="currentColor" stroke="none"/>',
  sound: '<path d="M3 9h4l5-4v14l-5-4H3zM16 8q4 4 0 8M19 5q7 7 0 14"/>',
  mute: '<path d="M3 9h4l5-4v14l-5-4H3zM16 9l6 6m0-6-6 6"/>',
  wheel:
    '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2"/><path d="M12 1v9m0 4v9M1 12h9m4 0h9M4 4l6.5 6.5m3 3L20 20M4 20l6.5-6.5m3-3L20 4"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M10 2h4l.8 2.6 2 .9 2.6-1 2.1 3.7-2 2v3.6l2 2-2.1 3.7-2.6-1-2 .9L14 22h-4l-.8-2.6-2-.9-2.6 1-2.1-3.7 2-2v-3.6l-2-2 2.1-3.7 2.6 1 2-.9Z"/>',
  ship: '<path d="M3 17l-1-5 10-3 10 3-2 5M6 11V6h12v5M10 6V3h4v3M12 9v7M2 20q3 2 5 0t5 0 5 0 5 0"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="1"/><path d="M8 10V7a4 4 0 1 1 8 0v3m-4 5v2"/>',
  right: '<path d="m9 5 7 7-7 7"/>',
  left: '<path d="m15 5-7 7 7 7"/>',
  down: '<path d="m5 8 7 7 7-7"/>',
  cross: '<path d="m5 5 14 14M5 19 19 5"/>',
  check: '<path d="m4 12 5 5L20 6"/>',
  arrow: '<path d="M2 12h19m-7-7 7 7-7 7"/>',
  history: '<path d="M4 4v5h5M4.5 9a9 9 0 1 1-.6 6M12 7v5l4 2"/>',
  pause: '<path d="M8 5v14M16 5v14" stroke-width="4"/>',
  camera: '<path d="M3 7h4l2-3h6l2 3h4v13H3Z"/><circle cx="12" cy="13" r="4"/>',
  sun: '<circle cx="12" cy="12" r="5"/><path d="M12 1v2m0 18v2M1 12h2m18 0h2M4 4l1.5 1.5m13 13L20 20M4 20l1.5-1.5m13-13L20 4"/>',
  cloud: '<path d="M6 18a4 4 0 0 1 0-8 6 6 0 0 1 12 0 4 4 0 0 1 0 8Z"/>',
  play: '<path d="M6 4v16l14-8z" fill="currentColor"/>',
  star: '<path fill="currentColor" d="m12 2 2.9 6.6 7.1.7-5.4 4.9 1.6 7L12 17.5l-6.2 3.7 1.6-7L2 9.3l7.1-.7Z"/>',
};
const profiles = {
  DD: 'M0 13h5v-2h4v2h5V7h2V4h1v3h2v6h3V9h3v4h3v-3h3v3h9l-2 4H4z',
  CL: 'M0 12h5v-2h5v2h3V6h2V3h1v3h3v6h2V8h3v4h2V8h3v4h4v-2h4v2h3l-2 5H4z',
  BB: 'M0 11h5V9h5v2h3V6h2V2h3v3h2v6h2V7h5v4h3V8h3v3h7l-2 6H4z',
  CV: 'M0 8h23V5h2V2h1v3h3v3h11v2h-2v4l-3 3H6l-3-4v-3H0z',
};
export function icon(key) {
  const p = profiles[key];
  if (p)
    return (
      '<svg aria-hidden="true" class="profile" viewBox="0 0 40 20" fill="currentColor"><path d="' +
      p +
      '"/></svg>'
    );
  return (
    '<svg aria-hidden="true" class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">' +
    shapes[key] +
    '</svg>'
  );
}
