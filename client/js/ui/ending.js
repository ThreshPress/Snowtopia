// The end of The Melted Invitation (v0.34): the letter, whole at last (five torn pieces sliding together, and the cocoa
// fading out of it), and the very last card. Both are the one time something fills the screen on a phone: they're
// closed with a tap, and the letter closes itself.
const W = 1100, H = 720;
const LINES = [
  // [the words, size, how far down (0..1), centred?]
  ['Dear Jack Frost,', 62, 0.115], ['You are invited to', 46, 0.285], ['the very first Snowball Fest!', 58, 0.385], ['We saved you the best seat.', 50, 0.545], ['It just won\u2019t be the same without you.', 46, 0.685], ['Your friend, Santa', 52, 0.875],
];
// where it's torn: five pieces, each a ragged band (Jack's is the top one)
const TEARS = [0.2, 0.455, 0.612, 0.775];
const rag = (k, i) => Math.sin(k * 12.9 + i * 4.7) * 0.5 + Math.sin(k * 5.3 + i * 9.1) * 0.5; // (the same ragged line every time)
const edge = (k, rev) => { const n = 26, p = []; for (let i = 0; i <= n; i++) p.push([(i / n) * 100, (TEARS[k] + rag(k + 1, i) * 0.014) * 100]); return rev ? p.reverse() : p; };
const pieceShape = (k) => 'polygon(' + [...(k ? edge(k - 1) : [[0, 0], [100, 0]]), ...(k < 4 ? edge(k, true) : [[100, 100], [0, 100]])].map(([x, y]) => `${x.toFixed(2)}% ${y.toFixed(2)}%`).join(',') + ')';

function paper(stain) {
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d');
  if (stain) { // the cocoa, on its own, so it can fade
    c.fillStyle = 'rgba(112,64,30,.8)'; for (const [u, v, r] of [[0.62, 0.17, 0.12], [0.5, 0.22, 0.16], [0.36, 0.3, 0.1], [0.72, 0.3, 0.1], [0.3, 0.52, 0.09], [0.78, 0.6, 0.1], [0.2, 0.7, 0.06], [0.56, 0.78, 0.09], [0.86, 0.44, 0.04], [0.14, 0.4, 0.035], [0.9, 0.8, 0.045]]) { c.beginPath(); c.ellipse(W * u, H * v, H * r * 1.5, H * r, u * 3, 0, 7); c.fill(); }
    c.strokeStyle = 'rgba(112,64,30,.55)'; c.lineWidth = 16; c.beginPath(); c.arc(W * 0.8, H * 0.3, H * 0.14, 0, 7); c.stroke(); return cv.toDataURL('image/png');
  }
  const g = c.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#fdf3d8'); g.addColorStop(0.5, '#f8e8c2'); g.addColorStop(1, '#f1dcae'); c.fillStyle = g; c.fillRect(0, 0, W, H);
  c.strokeStyle = '#c8503f'; c.lineWidth = 7; c.strokeRect(26, 26, W - 52, H - 52); c.strokeStyle = '#3f8a5a'; c.lineWidth = 3; c.strokeRect(38, 38, W - 76, H - 76);
  for (const [x, y] of [[70, 70], [W - 70, 70], [70, H - 70], [W - 70, H - 70]]) { c.strokeStyle = '#8fb8d8'; c.lineWidth = 4; for (let k = 0; k < 3; k++) { const a = (k * Math.PI) / 3; c.beginPath(); c.moveTo(x - Math.cos(a) * 20, y - Math.sin(a) * 20); c.lineTo(x + Math.cos(a) * 20, y + Math.sin(a) * 20); c.stroke(); } }
  c.fillStyle = '#4a2c1a'; c.textAlign = 'center'; c.textBaseline = 'middle';
  for (const [t, px, v] of LINES) { c.font = `italic 700 ${px}px "Snell Roundhand", "Segoe Script", "Brush Script MT", Georgia, "Times New Roman", serif`; c.fillText(t, W / 2, H * v, W - 170); }
  return cv.toDataURL('image/jpeg', 0.9);
}
const node = (html) => { const t = document.createElement('template'); t.innerHTML = html; return t.content.firstChild; };
const START = [[0, -70, -4], [-86, -8, 9], [84, 6, -10], [-78, 26, -13], [70, 60, 12]]; // (where each piece comes in from: % across, % down, tilt)

export function showLetter(ui, game, ms = 9400) {
  document.querySelectorAll('.bigletter').forEach((q) => q.remove());
  const a = paper(false), b = paper(true), calm = !ui.fancy, d = node('<div class="bigletter"><div class="ltr"></div><button class="btn gold">Lovely</button></div>'), s = d.querySelector('.ltr');
  for (let k = 0; k < 5; k++) {
    const p = node('<div class="piece"><b></b><i></i></div>'); p.style.clipPath = p.style.webkitClipPath = pieceShape(k); p.firstChild.style.backgroundImage = `url(${a})`; p.lastChild.style.backgroundImage = `url(${b})`; s.appendChild(p);
    if (!calm) { const [x, y, r] = START[k]; p.animate([{ transform: `translate(${x}vw,${y}vh) rotate(${r}deg)`, opacity: 0 }, { opacity: 1, offset: 0.3 }, { transform: `translate(${x * 0.05}vw,${y * 0.05}vh) rotate(${r * 0.18}deg)`, offset: 0.82 }, { transform: 'none', opacity: 1 }], { duration: 1500, delay: 250 + (4 - k) * 380, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'both' }); setTimeout(() => d.isConnected && ui.app.audio.play('tink', { vol: 0.5, pitch: 1.5 - k * 0.12 }), 1600 + (4 - k) * 380); }
  }
  // Jack's piece goes in last of all; then the gold runs along the tears, and the cocoa lets go of the words
  const heal = calm ? 200 : 3500; setTimeout(() => { if (!d.isConnected) return; d.classList.add('whole'); ui.app.audio.play('twinkle', { vol: 0.9 }); ui.app.audio.play('chime', { vol: 0.7 }); }, heal);
  let shut = false; const close = () => { if (shut) return; shut = true; ui.app.input.uiOpen = !!(ui.modalEl || ui.dlgEl); d.classList.add('bye'); setTimeout(() => d.remove(), 350); };
  d.querySelector('button').onclick = close; setTimeout(close, ms); document.body.appendChild(d); ui.app.input.uiOpen = true; ui.app.input.unlock(); ui.letterClose = close; return d;
}

// "The End": when Jack's finished talking. The camera goes slowly round the tree behind it (Game.cineCam), with the
// fireworks going up
export function showEnd(ui, game) {
  document.querySelectorAll('.theend').forEach((q) => q.remove()); const name = (game.me && game.me.info.name) || 'you';
  const d = node('<div class="theend"><div><small>The Melted Invitation</small><h1>The End</h1><p class="a">And after a hundred winters, <b>everybody</b> came.</p><p class="b"></p><p class="c">You can play as Jack Frost now: pick him on the title screen!</p><button class="btn gold">Back to the party</button>' + (ui.app.shop() && !ui.app.shop().draft && !ui.app.profile.data.pass ? '<button class="gulink">For grown-ups</button>' : '') + '</div></div>');
  d.querySelector('.b').textContent = `Thank you for bringing him home, ${name}.`; if (!ui.fancy) d.classList.add('calm');
  let shut = false; const close = () => { if (shut) return; shut = true; game.theEnd = false; ui.app.input.uiOpen = !!(ui.modalEl || ui.dlgEl); document.body.classList.remove('cine'); if (game.cine && game.cine.orbit) game.cine = null; clearInterval(iv); d.classList.add('bye'); setTimeout(() => d.remove(), 400); };
  let n = 0; const iv = setInterval(() => { if (!d.isConnected || game.alive === false) return close(); const a = Math.random() * 6.28; game.effects.fireworks(Math.sin(a) * 9, 26 + Math.random() * 8, Math.cos(a) * 9, 2); if (n++ % 2 === 0) ui.app.audio.play('firework', { vol: 0.5 }); }, 1100);
  d.querySelector('button').onclick = () => { ui.app.audio.play('click'); close(); }; const gu = d.querySelector('.gulink'); if (gu) gu.onclick = () => { close(); ui.grownUps(); }; document.body.appendChild(d); document.body.classList.add('cine'); ui.app.input.uiOpen = true; ui.app.input.unlock(); ui.app.audio.play('fanfare', { vol: 0.9 }); game.theEnd = true; ui.endClose = close; return d;
}

// The flight's title: bars top and bottom all the way, the name for the first few seconds
export function flightCard(name, sub, ms) {
  const c = node('<div class="bosscard fly"><u></u><u></u><div><small></small><h2></h2></div><em>Tap to skip</em></div>'); c.querySelector('h2').textContent = name; c.querySelector('small').textContent = sub; c.style.setProperty('--ms', ms + 'ms'); c.querySelector('div').style.setProperty('--ms', '4200ms'); document.body.appendChild(c); document.body.classList.add('cine'); return c;
}
