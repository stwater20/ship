// A 130 × 86 foreground sprite. All coordinates stay on the pixel grid.
const ink = '#101a32';
const paints = {
  '#': ink, W: '#fff7cd', w: '#f5d9a6', s: '#cfbcc0', v: '#8288a3',
  n: '#213359', b: '#354e77', c: '#6382a1', p: '#532d39', m: '#8d493b',
  h: '#c76e3e', f: '#ffca89', l: '#ffe6ab', d: '#e69065', r: '#f36d52',
  R: '#af382c', o: '#fa6b2d', a: '#ffab3a', y: '#ffdf70', t: '#bd5326',
};

// The coat, hair and cap are separate from the scarf so the tails can blow in the wind.
const cap = [
  '        ##########',
  '      ##WWWWWWWWww##',
  '    ##WWWWWWWWWWwwww##',
  '   #WWWWWWWWWWwwwwsssv#',
  '  #WWWWWWWWWWwwwsssssvv#',
  '  #WWWwwwwwwwwsssssssvv#',
  '  #wwwwwws####sssvvvvv#',
  '  #wws####nnnn#########',
  '   ###nbWWcbbbbnnyaan#',
  '  ##nbb############n#',
  ' #bbnn#hmmhhmmpmppp##',
  '#nnn##hhmmmhmmmpppnp#',
  '####pllpmppmmmppppnn#',
  '   #lllfpldpppppmppn#',
  '   #l###ffdpmdfdppnn#',
  '   #l#W#lfdpdfldppn#',
  '  #ll###lfdppddmpnp#',
  '  #ff#n#frdppmmppn##',
  '   #fflfrrfdppmnpn#',
  '    #ffflffddp#np##',
  '     ##ffffdd#p##',
  '       ######',
];
const coat = [
  '      ##yayaaaaaaaa##',
  '      #yaoooooooorRt#',
  '      #oorRRRRRRotR#',
  '      #WwwwWWWwwssv#',
  '     #WcbbcwWWwsbvbn#',
  '     #wbnnnbwwwsnbsn#',
  '     #yb#ccbnwwbnsn##',
  '     #an#bbbnnbbvn#n#',
  '     #bn#bnn#nnnnn#n#',
  '    #cb#bbnn#nnnnn#b#',
  '    #bb#cwww#nnnnn#v#',
  '    #yb#bbnb#nnbbn###',
  '    #b#flff#nnnnnn#',
  '     ##fdd#nnnnnnn#',
  '      ####nnn######',
  '      #bn###nbnn#',
  '     ##nn#  #nnn#',
  '    #mmpn# ###np#',
  '    #pppp##pmmpn#',
  '     #### #ppppp#',
  '           #####',
];
const kitten = [
  '  ##       ##',
  ' #ya#     #at#',
  ' #yra#####art#',
  ' #yyaatatatot#',
  ' #yyaatatatot#',
  '#yyaaaoaaaooot#',
  '#y##yaaaooottt#',
  '#y##ywaaaaooot#',
  '#WwWWwwwaoooot#',
  ' #WWWwwwaoot##',
  '  #WWwwaaoott#',
  '  #WWwaaaotto#',
  '  #Wwwyaoooot#',
  '  #Wwwyaoootto#',
  '  #Wwwyaooooto#',
  '  #ww#wooottoot#',
  ' #WWW#wwoootttt#',
  ' #www#Wwwttttt#',
  '  ############',
];
const lantern = [
  '    ###',
  '   #a#b#',
  '   #a#b#',
  '  #yaatn#',
  ' #yayyaon#',
  '#yaaaottpn#',
  '##ppppppp##',
  ' #tyaaaat#',
  ' #tyyyyot#',
  ' #tyWyyot#',
  ' #tyWWyot#',
  ' #oyWWWao#',
  ' #oyWWWyo#',
  ' #oyWWWyo#',
  ' #tyWWyat#',
  ' #taayoot#',
  '#pyyyaatpn#',
  ' #mttppm##',
  '  #######',
];
function sprite(ctx, rows, x, y) {
  rows.forEach((row, i) => {
    for (let j = 0; j < row.length; ) {
      const token = row[j];
      let end = j + 1;
      while (row[end] === token) end++;
      if (paints[token]) {
        ctx.fillStyle = paints[token];
        ctx.fillRect(x + j, y + i, end - j, 1);
      }
      j = end;
    }
  });
}
function box(c, color, x, y, w, h) {
  c.fillStyle = color;
  c.fillRect(x, y, w, h);
}
function post(c, x, y, h) {
  const top = y - h;
  box(c, ink, x - 5, top, 11, h + 1);
  box(c, '#583337', x - 4, top + 1, 8, h - 2);
  box(c, '#b65c37', x - 4, top + 1, 3, h - 2);
  box(c, '#2d2433', x + 2, top + 2, 2, h - 1);
  box(c, '#784135', x, top + 2, 1, h - 5);
  box(c, ink, x - 3, top - 1, 7, 1);
  box(c, '#f2ad57', x - 4, top, 9, 2);
  box(c, '#943c27', x - 2, top + 1, 6, 1);
  for (const dy of [3, 5]) {
    box(c, '#362635', x - 6, top + dy, 13, 2);
    box(c, '#916049', x - 5, top + dy, 11, 1);
    box(c, '#f1bb71', x - 5, top + dy, 4, 1);
  }
}
function rope(c, x, y, end, rise, sag) {
  for (let i = 0; i <= end - x; i++) {
    const f = i / (end - x);
    const top = y + Math.round(rise * f + sag * 4 * f * (1 - f));
    box(c, ink, x + i, top, 1, 3);
    box(c, i % 3 ? '#d39459' : '#925346', x + i, top, 1, 1);
  }
}
function dock(c) {
  // Project the planks from the near edge toward the far handrail.
  const timber = ['#87463a', '#a15437', '#9c4d35', '#79393a', '#985137'];
  for (const x of [19, 54, 103]) {
    const y = 64 + Math.round((x - 8) * 0.26);
    box(c, ink, x - 5, y, 11, 22);
    box(c, '#352233', x - 4, y + 3, 6, 19);
    box(c, '#713b30', x - 4, y + 1, 1, 21);
  }
  for (let u = 0; u < 122; u++) {
    const x = u + 8, y = 60 + Math.round(u * 0.26);
    box(c, ink, x, y, 1, 8);
    box(c, '#38212f', x, y + 1, 1, 5);
    box(c, '#5c2f32', x, y + 1, 1, 2);
    box(c, u % 10 ? '#d37840' : '#5c3035', x, y, 1, 1);
    const depth = Math.min(28, Math.round(u * 0.61));
    for (let i = 0; i < depth; i++) {
      const row = y - 1 - i;
      const board = (u - (59 + u * 0.26 - row) * 1.64 + 10) / 10;
      const grain = board % 1;
      let color = timber[Math.floor(board) % timber.length];
      if (grain < 0.13) color = '#552632';
      else if (grain < 0.25) color = '#e98b46';
      else if (grain > 0.72 && grain < 0.81 && i % 11 > 4) color = '#733335';
      else if ((i === 2 || i === 25) && grain > 0.4 && grain < 0.51) color = '#4a2730';
      box(c, color, x, row, 1, 1);
      if (i > 13 && u < 77) box(c, '#ffb55536', x, row, 1, 1);
    }
    box(c, '#613335', x, y - depth - 1, 1, 1);
    box(c, '#f0a053', x, y - depth, 1, 1);
  }
  rope(c, 16, 51, 51, -15, 6);
  rope(c, 51, 36, 121, 18, 8);
  post(c, 121, 61, 12);
  post(c, 119, 88, 11);
  post(c, 16, 60, 13);
  post(c, 51, 46, 14);
  sprite(c, lantern, 46, 14);
  for (const [x, y, w] of [[61, 62, 24], [87, 68, 19]]) {
    box(c, '#20183274', x, y, w, 3);
    box(c, '#20183278', x + 2, y + 2, w + 3, 2);
  }
}

function friends(c, t) {
  const breath = Math.sin(t * 2.4) > 0.4 ? 1 : 0;
  const phase = t * 4;
  for (let i = 18; i >= 0; i--) {
    const y = 44 - Math.round(i * 0.25 + Math.sin(phase - i / 4) * i / 7);
    const x = 75 + i;
    box(c, '#812f33', x, y, 1, i > 15 ? 3 : 5);
    box(c, '#ff7127', x, y + 1, 1, i > 15 ? 1 : 2);
    box(c, '#ffba45', x, y, 1, 1);
  }
  sprite(c, coat, 59, 43);
  sprite(c, cap, 59, 22 + breath);
  if (t % 4.7 > 4.54) {
    box(c, paints.l, 64, 36 + breath, 3, 4);
    box(c, ink, 64, 38 + breath, 3, 1);
  }
  // The tail curls up behind the cat, with the same orange tabby bands as the coat.
  const tail = [];
  for (let i = 14; i >= 0; i--) {
    const x = 99 + Math.round(10 * Math.sin(i * 0.16) + Math.sin(t * 2) * i / 5);
    const y = 67 - Math.round(i * i / 14);
    box(c, ink, x - 2, y - 2, 5, 5);
    tail.push([x, y, i >= 12 ? paints.W : i % 4 < 2 ? paints.t : paints.a]);
  }
  for (const [x, y, color] of tail) box(c, color, x - 1, y - 1, 3, 3);
  sprite(c, kitten, 87, 51);
  if (t % 3.25 > 3.05) box(c, paints.y, 89, 57, 2, 1);
}

let scenery;
export function drawPier(ctx, t) {
  ctx.save();
  if (!scenery && ctx.canvas?.ownerDocument) {
    scenery = ctx.canvas.ownerDocument.createElement('canvas');
    scenery.width = 130;
    scenery.height = 86;
    dock(scenery.getContext('2d'));
  }
  if (scenery) ctx.drawImage(scenery, 0, 0);
  else dock(ctx);
  friends(ctx, t);
  const radius = 27 + Math.sin(6 * t) + 0.6 * Math.sin(13 * t);
  const light = ctx.createRadialGradient(51, 26, 1, 51, 26, radius);
  light.addColorStop(0, '#fff8bcce');
  light.addColorStop(0.21, '#ffae428f');
  light.addColorStop(0.53, '#ff722321');
  light.addColorStop(1, '#ff731800');
  box(ctx, light, 21, 0, 60, 56);
  ctx.restore();
}
