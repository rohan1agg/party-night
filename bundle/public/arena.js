// Draws Fire in the Hole on the TV. It only looks at the world the game keeps (games/fire.js) and at what just
// happened; sparks, dust and flames live here, because they don't matter to the game.
window.PNArena = (() => {
  const W = 1600, H = 900, TAU = Math.PI * 2, F = '"Inter", system-ui, sans-serif';
  const canvas = document.createElement('canvas'); canvas.className = 'arena'; canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', 'Fire in the Hole');
  const g = canvas.getContext('2d'); let bits = [], back = null, backFor = '', shake = 0, blows = 0, news = [], clock = 0, calls = [], across = W;   // how wide the place is; a wider one is drawn smaller
  const rnd = (a, b) => a + Math.random() * (b - a), odd = (n) => { const x = Math.sin(n * 127.1) * 43758.5; return x - Math.floor(x); };
  function shade(hex, f) { const n = parseInt(hex.slice(1), 16), c = [n >> 16, (n >> 8) & 255, n & 255].map(v => Math.round(f < 0 ? v * (1 + f) : v + (255 - v) * f)); return `rgb(${c})`; }
  function box(c, x, y, w, h, r, fill) { c.beginPath(); c.roundRect(x, y, w, h, r); if (fill) { c.fillStyle = fill; c.fill(); } }
  function fade(c, y0, y1, ...cols) { const l = c.createLinearGradient(0, y0, 0, y1); cols.forEach((x, i) => l.addColorStop(i / (cols.length - 1), x)); return l; }

  // ---------- the places: painted once per map and size, then copied ----------
  const LOOK = {
    mine: { sky: ['#2d2119', '#150f0c'], top: '#c99a5b', body: '#6e4c30', dark: '#42291a',
      behind(c) {
        for (let i = 0; i < 70; i++) { c.fillStyle = `rgba(${i % 2 ? '255,205,150' : '0,0,0'},${0.03 + odd(i) * 0.04})`; c.beginPath(); c.ellipse(odd(i + 9) * W, odd(i + 31) * H, 40 + odd(i + 5) * 130, 25 + odd(i + 7) * 60, odd(i) * 3, 0, TAU); c.fill(); }
        c.fillStyle = '#3b281a'; for (const x of [210, 800, 1390]) { c.fillRect(x - 11, 90, 22, 770); c.fillRect(x - 130, 90, 260, 20); }
        for (const [x, y] of [[210, 200], [800, 170], [1390, 200]]) { const l = c.createRadialGradient(x, y, 4, x, y, 290); l.addColorStop(0, 'rgba(255,190,90,.42)'); l.addColorStop(1, 'rgba(255,190,90,0)'); c.fillStyle = l; c.fillRect(x - 290, y - 290, 580, 580); box(c, x - 9, y - 14, 18, 26, 5, '#ffd98a'); }
        for (let i = 0; i < 30; i++) { const x = odd(i + 60) * W, y = 130 + odd(i + 80) * 660, r = 5 + odd(i + 21) * 9; c.fillStyle = 'rgba(0,0,0,.2)'; c.beginPath(); c.ellipse(x + 2, y + 3, r * 1.5, r, 0.3, 0, TAU); c.fill(); c.fillStyle = `rgba(150,112,76,${0.16 + odd(i + 4) * 0.12})`; c.beginPath(); c.ellipse(x, y, r * 1.4, r * 0.9, 0.3, 0, TAU); c.fill(); }   // stones in the wall
      } },
    docks: { sky: ['#1d2550', '#e07a5f'], top: '#cfd6dc', body: '#4b5966', dark: '#2a343d',
      behind(c) {
        c.fillStyle = '#ffd9a0'; c.beginPath(); c.arc(1080, 690, 60, 0, TAU); c.fill(); c.fillStyle = '#3a3157'; for (let i = 0; i < 17; i++) { const h = 60 + odd(i) * 170; c.fillRect(i * 100 - 20, 720 - h, 92, h + 60); } c.fillStyle = 'rgba(255,220,150,.55)'; for (let i = 0; i < 90; i++) c.fillRect(odd(i) * W, 560 + odd(i + 50) * 150, 5, 7);
        c.strokeStyle = 'rgba(20,22,44,.8)'; c.lineWidth = 14; for (const x of [330, 1330]) { c.beginPath(); c.moveTo(x, 780); c.lineTo(x, 130); c.lineTo(x + (x < 800 ? 330 : -330), 130); c.moveTo(x, 260); c.lineTo(x + (x < 800 ? 150 : -150), 130); c.stroke(); } c.fillStyle = '#23305a'; c.fillRect(0, 740, W, 160);
      } },
    roofs: { sky: ['#10142e', '#3f3a78'], top: '#e6b08c', body: '#8a4a3c', dark: '#54291f',
      behind(c) {
        c.fillStyle = '#f4f1dc'; c.beginPath(); c.arc(250, 130, 44, 0, TAU); c.fill(); c.fillStyle = '#fff'; for (let i = 0; i < 90; i++) { c.globalAlpha = 0.3 + odd(i) * 0.6; c.fillRect(odd(i + 3) * W, odd(i + 77) * 460, 2.5, 2.5); } c.globalAlpha = 1;
        for (let k = 0; k < 2; k++) for (let i = 0; i < 15; i++) { const h = 180 + odd(i + k * 40) * 330 - k * 90, x = i * 114 - 30 + k * 40; c.fillStyle = k ? '#1c2047' : '#262a58'; c.fillRect(x, H - h, 100, h); c.fillStyle = 'rgba(255,214,130,.4)'; for (let j = 0; j < 14; j++) if (odd(i * 31 + j + k * 7) > 0.55) c.fillRect(x + 14 + (j % 3) * 28, H - h + 18 + Math.floor(j / 3) * 34, 12, 16); }
      } },
    woods: { sky: ['#9fd0c4', '#3f7058'], top: '#8fc25a', body: '#8a6238', dark: '#553a20',
      behind(c) {                                      // a deep wood: pale trees far off, big trunks near, and light coming down between them
        for (let k = 0; k < 3; k++) for (let i = 0; i < 15 - k * 3; i++) { const x = (i + odd(i + k * 30) * 0.8) * W / (14 - k * 3) - 30, wd = 16 + k * 16; c.fillStyle = ['#7fb3a2', '#5d927f', '#44735f'][k]; c.fillRect(x, 0, wd, H); for (let j = 0; j < 3; j++) { c.beginPath(); c.ellipse(x + wd / 2 + (odd(i * 7 + j + k) - 0.5) * 130, odd(i * 3 + j * 11 + k) * 260 - 30, 90 + odd(i + j) * 70, 46 + odd(j + k) * 34, 0, 0, TAU); c.fill(); } }
        c.fillStyle = 'rgba(255,250,205,.13)'; for (const x of [260, 640, 1010, 1330]) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x + 90, 0); c.lineTo(x - 90, H); c.lineTo(x - 270, H); c.fill(); }
        for (const x of [120, 440, 815, 1210, 1490]) { c.fillStyle = '#4b3520'; c.beginPath(); c.moveTo(x - 24, 0); c.lineTo(x + 24, 0); c.lineTo(x + 32, 800); c.lineTo(x + 66, 860); c.lineTo(x - 66, 860); c.lineTo(x - 32, 800); c.fill(); c.strokeStyle = 'rgba(0,0,0,.25)'; c.lineWidth = 3; for (let j = 0; j < 3; j++) { c.beginPath(); c.moveTo(x - 14 + j * 14, 20); c.lineTo(x - 18 + j * 18, 790); c.stroke(); } }
        c.fillStyle = '#2f5a3f'; for (let i = 0; i < 26; i++) { c.beginPath(); c.ellipse(odd(i + 3) * W, 862, 30 + odd(i) * 46, 20 + odd(i + 8) * 26, 0, 0, TAU); c.fill(); }
      } },
    snow: { sky: ['#0e2342', '#7fa9cc'], top: '#ffffff', body: '#a9c9e2', dark: '#5c86aa', cap: 11,
      behind(c) {                                      // northern lights over ice mountains, and a crack you don't want to fall into
        c.fillStyle = '#fff'; for (let i = 0; i < 100; i++) { c.globalAlpha = 0.25 + odd(i) * 0.6; c.fillRect(odd(i + 3) * W, odd(i + 77) * 420, 2.5, 2.5); } c.globalAlpha = 1;
        for (let k = 0; k < 3; k++) { c.strokeStyle = ['rgba(90,240,180,.13)', 'rgba(120,200,255,.12)', 'rgba(190,130,255,.1)'][k]; c.lineWidth = 60; c.beginPath(); for (let x = -40; x <= W + 40; x += 40) c.lineTo(x, 130 + k * 55 + Math.sin(x / (170 + k * 40) + k * 2) * 48); c.stroke(); }
        for (let k = 0; k < 2; k++) for (let i = 0; i < 7; i++) { const x = i * 260 - 60 + k * 120, h = 300 + odd(i + k * 9) * 230 - k * 110; c.fillStyle = k ? '#2c4a70' : '#47698f'; c.beginPath(); c.moveTo(x - 210, H); c.lineTo(x, H - h); c.lineTo(x + 210, H); c.fill(); c.fillStyle = k ? '#e4f1fb' : '#a9c4dd'; c.beginPath(); c.moveTo(x - 48, H - h + 69); c.lineTo(x, H - h); c.lineTo(x + 48, H - h + 69); c.lineTo(x + 18, H - h + 54); c.lineTo(x, H - h + 76); c.lineTo(x - 20, H - h + 54); c.fill(); }
        c.fillStyle = fade(c, 740, H, 'rgba(6,18,40,0)', '#030a1a'); c.fillRect(560, 740, 480, 160);
      } },
    yard: { flat: true, sky: ['#5d666e', '#4d555c'], top: '#8d979f', body: '#6d767e', dark: '#30363b', mark: '#ffd23f', shade: 'rgba(10,14,18,.42)',
      behind(c, X, Y) {                                // tarmac: slabs, oil, painted lanes and an arrow or two
        c.strokeStyle = 'rgba(0,0,0,.16)'; c.lineWidth = 3; for (let x = 0; x < X; x += 200) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, Y); c.stroke(); } for (let y = 122; y < Y; y += 200) { c.beginPath(); c.moveTo(0, y); c.lineTo(X, y); c.stroke(); }
        for (let i = 0; i < 40; i++) { c.fillStyle = i % 3 ? `rgba(255,255,255,${0.02 + odd(i) * 0.04})` : 'rgba(15,15,20,.16)'; c.beginPath(); c.ellipse(odd(i + 9) * X, odd(i + 31) * Y, 18 + odd(i + 5) * 60, 12 + odd(i + 7) * 32, odd(i) * 3, 0, TAU); c.fill(); }
        c.fillStyle = 'rgba(255,255,255,.34)'; for (const y of [440, 598]) for (let x = 230; x < 1780; x += 74) c.fillRect(x, y, 42, 7);
        for (const [x, d] of [[250, 1], [1740, -1]]) { c.beginPath(); c.moveTo(x, 510); c.lineTo(x + 44 * d, 510); c.lineTo(x + 44 * d, 496); c.lineTo(x + 80 * d, 522); c.lineTo(x + 44 * d, 548); c.lineTo(x + 44 * d, 534); c.lineTo(x, 534); c.fill(); }
      } },
    museum: { flat: true, sky: ['#8a3a3f', '#722d34'], top: '#efe6d2', body: '#b7a988', dark: '#4c3f33', mark: '#8a1f2c', shade: 'rgba(20,8,10,.42)',
      behind(c, X, Y) {                                // chequered marble in the rooms, a long red carpet between them, pools of light
        const hall = (x, y, w, h, a, b) => { for (let i = 0; i * 58 < w; i++) for (let j = 0; j * 58 < h; j++) { c.fillStyle = (i + j) % 2 ? a : b; c.fillRect(x + i * 58, y + j * 58, Math.min(58, w - i * 58), Math.min(58, h - j * 58)); } };
        for (const y of [24, 615]) { hall(24, y, 396, 406, '#cbbfa6', '#b9ac92'); hall(444, y, 856, 406, '#a9b9c0', '#98a9b1'); hall(1324, y, 652, 406, '#b9c3a8', '#a8b397'); } hall(24, 430, 1952, 185, '#c4b69b', '#b3a58a');
        box(c, 210, 466, 1580, 113, 4, '#a5303a'); c.strokeStyle = '#e0b04a'; c.lineWidth = 5; c.strokeRect(220, 476, 1560, 93);
        for (const [x, y] of [[220, 215], [620, 215], [1000, 300], [1240, 200], [1560, 190], [1000, 522], [220, 830], [620, 830], [1000, 745], [1240, 845], [1560, 855]]) { const l = c.createRadialGradient(x, y, 10, x, y, 230); l.addColorStop(0, 'rgba(255,240,195,.34)'); l.addColorStop(1, 'rgba(255,240,195,0)'); c.fillStyle = l; c.fillRect(x - 230, y - 230, 460, 460); }
      } },
    market: { flat: true, sky: ['#d8b98a', '#cda877'], top: '#f0d9ae', body: '#b98a58', dark: '#8d6440', mark: '#7a4a10', shade: 'rgba(60,32,14,.34)',
      behind(c, X, Y) {                                // the ground: big worn stones, sand, and a paved ring round the fountain
        for (let y = 0; y * 58 < Y; y++) for (let x = -1; x * 92 < X; x++) { const n = y * 53 + x; c.fillStyle = odd(n) > 0.5 ? `rgba(255,240,205,${0.05 + odd(n + 3) * 0.13})` : `rgba(105,70,35,${0.03 + odd(n + 5) * 0.09})`; box(c, x * 92 + (y % 2) * 46 + 2, y * 58 + 2, 88, 54, 5, c.fillStyle); }
        c.strokeStyle = 'rgba(120,80,45,.35)'; c.lineWidth = 22; c.setLineDash([26, 7]); for (const r of [122, 152]) { c.beginPath(); c.arc(1000, 522, r, 0, TAU); c.stroke(); } c.setLineDash([]);
        for (let i = 0; i < 60; i++) { c.fillStyle = `rgba(245,222,175,${0.1 + odd(i) * 0.16})`; c.beginPath(); c.ellipse(odd(i + 9) * X, odd(i + 31) * Y, 25 + odd(i + 5) * 80, 14 + odd(i + 7) * 34, odd(i) * 3, 0, TAU); c.fill(); }
        for (const [x, y, w, h, a, b] of [[60, 440, 130, 165, '#a8483a', '#e8c37a'], [1826, 440, 126, 165, '#2f6a78', '#e8dcb4']]) { box(c, x, y, w, h, 4, a); c.strokeStyle = b; c.lineWidth = 5; c.strokeRect(x + 11, y + 11, w - 22, h - 22); c.fillStyle = b; for (let k = 0; k < 3; k++) { c.save(); c.translate(x + w / 2, y + h / 2 + (k - 1) * 40); c.rotate(TAU / 8); c.fillRect(-11, -11, 22, 22); c.restore(); } }   // a rug where each team starts
      } },
  };
  // walls seen from above: a shadow on the ground, the side that faces you, and the top
  function above(c, map, team, A) {
    if (team) map.sites.forEach(q => { const x = q.x - q.w / 2, y = q.y - q.h / 2; c.fillStyle = 'rgba(255,210,63,.16)'; c.fillRect(x, y, q.w, q.h); c.strokeStyle = A.mark; c.lineWidth = 6; c.setLineDash([24, 14]); c.strokeRect(x, y, q.w, q.h); c.setLineDash([]); c.globalAlpha = 0.6; c.fillStyle = A.mark; c.font = `900 110px ${F}`; c.textAlign = 'center'; c.fillText(q.n, q.x, q.y + 39); c.globalAlpha = 1; });
    c.fillStyle = A.shade; map.walls.forEach(([x, y, w, h]) => c.fillRect(x + 9, y + 10, w, h));
    map.walls.forEach(([x, y, w, h, kind], n) => {
      if (kind === 'fountain') { const X = x + w / 2, Y = y + h / 2, ring = (r, f) => { c.fillStyle = f; c.beginPath(); for (let k = 0; k < 8; k++) c.lineTo(X + Math.cos((k + 0.5) * TAU / 8) * r, Y + Math.sin((k + 0.5) * TAU / 8) * r); c.fill(); }; ring(72, '#94714a'); ring(66, '#ecd9b2'); ring(50, '#2f8fa3'); c.fillStyle = 'rgba(255,255,255,.3)'; for (let k = 0; k < 9; k++) c.fillRect(X - 34 + odd(k) * 56, Y - 34 + odd(k + 9) * 62, 14, 3); ring(17, '#c9ab7c'); ring(9, '#bdeaf2'); return; }
      if (kind === 'stall') { const cols = [['#c94f3d', '#f6ead0'], ['#2f7f8a', '#f6ead0'], ['#d99a2b', '#f6ead0']][n % 3]; for (let k = 0; k < 6; k++) { c.fillStyle = cols[k % 2]; c.fillRect(x + k * w / 6, y, w / 6 + 0.5, h); } c.fillStyle = 'rgba(0,0,0,.16)'; c.fillRect(x, y + h / 2, w, h / 2); c.strokeStyle = 'rgba(60,32,14,.55)'; c.lineWidth = 3; c.strokeRect(x, y, w, h); return; }
      if (kind === 'crate') { box(c, x, y, w, h, 4, '#a97842'); c.strokeStyle = '#6b4520'; c.lineWidth = 5; c.strokeRect(x + 5, y + 5, w - 10, h - 10); c.beginPath(); c.moveTo(x + 7, y + 7); c.lineTo(x + w - 7, y + h - 7); c.moveTo(x + w - 7, y + 7); c.lineTo(x + 7, y + h - 7); c.stroke(); return; }
      if (kind === 'container') {                      // corrugated steel, with doors at one end
        const [a, b] = [['#c4513f', '#a23d2e'], ['#2f7fa6', '#24668a'], ['#d39a2f', '#b27f20'], ['#4c8f5b', '#3a7447'], ['#8a5aa0', '#714785']][n % 5], tall = h > w; box(c, x, y, w, h, 3, a); c.fillStyle = b; for (let k = 10; k < (tall ? h : w) - 8; k += 16) tall ? c.fillRect(x + 5, y + k, w - 10, 7) : c.fillRect(x + k, y + 5, 7, h - 10);
        c.strokeStyle = 'rgba(0,0,0,.4)'; c.lineWidth = 4; c.strokeRect(x + 2, y + 2, w - 4, h - 4); c.fillStyle = 'rgba(255,255,255,.22)'; tall ? c.fillRect(x + 4, y + 4, 6, h - 8) : c.fillRect(x + 4, y + 4, w - 8, 6); return;
      }
      if (kind === 'case') { box(c, x, y, w, h, 4, '#5a3d28'); box(c, x + 6, y + 6, w - 12, h - 12, 2, '#cfeaf0'); c.fillStyle = ['#d9a441', '#7a5ab5', '#c2503f'][n % 3]; const X = x + w / 2, Y = y + h / 2; c.beginPath(); if (n % 2) c.ellipse(X, Y, w / 6, h / 5, 0, 0, TAU); else for (let k = 0; k < 5; k++) c.lineTo(X + Math.cos(k * TAU / 5) * Math.min(w, h) / 4, Y + Math.sin(k * TAU / 5) * Math.min(w, h) / 4); c.fill(); c.fillStyle = 'rgba(255,255,255,.55)'; c.beginPath(); c.moveTo(x + 10, y + 10); c.lineTo(x + 34, y + 10); c.lineTo(x + 10, y + 34); c.fill(); return; }
      if (kind === 'pillar') { const X = x + w / 2, Y = y + h / 2; box(c, x, y, w, h, 3, '#cdbf9f'); for (const [r, f] of [[27, '#a8997a'], [24, '#f6eedb'], [13, '#e2d6bb']]) { c.fillStyle = f; c.beginPath(); c.arc(X, Y, r, 0, TAU); c.fill(); } return; }
      if (kind === 'bones') {                          // a very long dinosaur on a stand
        box(c, x, y, w, h, 6, '#3a3230'); c.strokeStyle = '#e0b04a'; c.lineWidth = 4; c.strokeRect(x + 5, y + 5, w - 10, h - 10); const Y = y + h / 2; c.strokeStyle = '#f4ecd6'; c.lineCap = 'round'; c.lineWidth = 6; c.beginPath(); c.moveTo(x + 18, Y + 12); c.quadraticCurveTo(x + 70, Y - 8, x + 192, Y); c.stroke();
        c.lineWidth = 4; for (let k = 0; k < 8; k++) { const X = x + 74 + k * 13, l = 24 - Math.abs(k - 3) * 3; c.beginPath(); c.moveTo(X - 5, Y - l); c.quadraticCurveTo(X + 5, Y, X - 5, Y + l); c.stroke(); } c.fillStyle = '#f4ecd6'; c.beginPath(); c.ellipse(x + 208, Y, 20, 13, 0, 0, TAU); c.fill(); c.fillStyle = '#3a3230'; c.beginPath(); c.arc(x + 206, Y - 5, 3, 0, TAU); c.arc(x + 206, Y + 5, 3, 0, TAU); c.fill(); c.lineCap = 'butt'; return;
      }
      c.fillStyle = A.dark; c.fillRect(x, y, w, h); box(c, x, y, w, h - 9, 2, A.body); c.fillStyle = A.top; c.fillRect(x + 4, y + 4, w - 8, h - 17);
      if (A === LOOK.market && w > 100 && h > 100) {   // a house: a flat roof with an edge, a dome and a few things left up there
        c.fillStyle = '#dcbd8b'; c.fillRect(x + 16, y + 16, w - 32, h - 41); const X = x + w * 0.3, Y = y + h * 0.47, l = c.createRadialGradient(X - 14, Y - 14, 4, X, Y, 46); l.addColorStop(0, '#8fd0cf'); l.addColorStop(1, '#2d7480'); c.fillStyle = 'rgba(60,32,14,.28)'; c.beginPath(); c.arc(X + 7, Y + 8, 46, 0, TAU); c.fill(); c.fillStyle = l; c.beginPath(); c.arc(X, Y, 44, 0, TAU); c.fill();
        box(c, x + w * 0.62, y + h * 0.26, 54, 32, 3, '#b5533f'); c.fillStyle = 'rgba(255,255,255,.35)'; for (let k = 0; k < 4; k++) c.fillRect(x + w * 0.62 + 6 + k * 12, y + h * 0.26, 4, 32); for (let k = 0; k < 3; k++) { c.fillStyle = '#8d6440'; c.beginPath(); c.arc(x + w * 0.64 + k * 24, y + h * 0.66, 9, 0, TAU); c.fill(); c.fillStyle = '#5d3f26'; c.beginPath(); c.arc(x + w * 0.64 + k * 24, y + h * 0.66, 5, 0, TAU); c.fill(); }
      }
    });
  }
  function place(name, map, scale, team) {
    const cv = document.createElement('canvas'), A = LOOK[name], X = map.w || W, Y = map.h || H; cv.width = X * scale; cv.height = Y * scale; const c = cv.getContext('2d'); c.scale(scale, scale);
    c.fillStyle = fade(c, 0, Y, ...A.sky); c.fillRect(0, 0, X, Y); A.behind(c, X, Y); if (map.flat) { above(c, map, team, A); return cv; }
    map.walls.forEach(([x, y, w, h], n) => {
      if (h > 60 && h < 100 && w < 100) {              // a crate to hide behind
        box(c, x, y, w, h, 4, { docks: '#b0483c', snow: '#4f86ad' }[name] || '#a97842'); c.strokeStyle = 'rgba(0,0,0,.35)'; c.lineWidth = 5; c.strokeRect(x + 5, y + 5, w - 10, h - 10); c.beginPath(); c.moveTo(x + 6, y + 6); c.lineTo(x + w - 6, y + h - 6); c.stroke(); return;
      }
      c.fillStyle = 'rgba(0,0,0,.3)'; if (h < 30) c.fillRect(x + 6, y + h, w - 12, 9);
      box(c, x, y, w, h + (y + h >= H ? 10 : 0), h < 30 ? 5 : 3, fade(c, y, y + h, A.body, A.dark)); c.save(); c.clip(); c.strokeStyle = 'rgba(0,0,0,.22)'; c.lineWidth = 2;
      if (name === 'roofs' && h > 30) { for (let r = 0; r * 24 < h; r++) for (let k = 0; k * 46 < w + 46; k++) c.strokeRect(x + k * 46 - (r % 2) * 23, y + r * 24, 46, 24); c.fillStyle = 'rgba(255,214,130,.8)'; for (let k = 0; k * 90 < w - 60; k++) if (odd(n * 9 + k) > 0.3) { c.fillRect(x + 32 + k * 90, y + 70, 30, 40); } }
      else for (let k = 0; k < w / 60; k++) { c.beginPath(); c.moveTo(x + k * 60 + 20, y); c.lineTo(x + k * 60 + (name === 'docks' ? 20 : 4), y + h); c.stroke(); }
      c.fillStyle = A.top; c.fillRect(x, y, w, A.cap || 5); if (A.cap) for (let k = 0; k * 34 < w; k++) { c.beginPath(); c.ellipse(x + k * 34 + 17, y + A.cap, 15, 4 + odd(n * 5 + k) * 5, 0, 0, TAU); c.fill(); } c.restore();
    });
    if (team) map.sites.forEach(q => {                 // where the bomb goes: striped ground and a big letter
      c.save(); c.beginPath(); c.rect(q.x - q.w / 2, q.y, q.w, 12); c.clip(); c.fillStyle = '#ffd23f'; c.fillRect(q.x - q.w / 2, q.y, q.w, 12); c.fillStyle = '#20180a'; for (let x = -20; x < q.w + 20; x += 28) { c.beginPath(); c.moveTo(q.x - q.w / 2 + x, q.y + 12); c.lineTo(q.x - q.w / 2 + x + 14, q.y); c.lineTo(q.x - q.w / 2 + x + 28, q.y); c.lineTo(q.x - q.w / 2 + x + 14, q.y + 12); c.fill(); } c.restore();
      c.globalAlpha = 0.32; c.strokeStyle = '#ffd23f'; c.lineWidth = 6; c.beginPath(); c.arc(q.x, q.y - 72, 40, 0, TAU); c.stroke(); c.fillStyle = '#ffd23f'; c.font = `900 54px ${F}`; c.textAlign = 'center'; c.fillText(q.n, q.x, q.y - 53); c.globalAlpha = 1;
    });
    return cv;
  }

  // ---------- small things flying about ----------
  const add = (o) => { if (bits.length < 600) bits.push(Object.assign({ t: 0, vx: 0, vy: 0, grav: 0 }, o)); };
  function spray(n, e, v0, v1, o) { for (let i = 0; i < n; i++) { const a = rnd(0, TAU), v = rnd(v0, v1); add(Object.assign({ x: e.x, y: e.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 80, a, spin: rnd(-9, 9) }, o(i))); } }
  function happen(e, w) {
    if (e.k === 'boom' || e.k === 'blast') { const big = e.k === 'blast'; shake = big ? 34 : 13; bits = bits.filter(b => b.k !== 'blow' || b.t < 1.6); bits.unshift({ k: 'blow', t: 0, vx: 0, vy: 0, grav: 0, x: e.x, y: e.y, big, seed: ++blows, life: big ? window.PNBoom.LIFE : window.PNBoom.LIFE / 2.1 }); }
    if (e.k === 'pop') { shake = Math.max(shake, 6); bits.unshift({ k: 'blow', t: 0, vx: 0, vy: 0, grav: 0, x: e.x, y: e.y, R: 40, seed: ++blows, life: window.PNBoom.LIFE / 2.6, fast: 2.6 }); spray(9, e, 90, 380, i => ({ k: 'shard', grav: 1100, life: rnd(0.5, 1), size: rnd(4, 9), c: i % 2 ? '#2a2725' : '#5d5853' })); }   // the jetpack goes up
    if (e.k === 'hit') spray(e.head ? 8 : 4, e, 60, 230, () => ({ k: 'dot', grav: 800, life: 0.35, size: rnd(2, 5), c: e.head ? '#fff' : '#ffd98a' }));
    if (e.k === 'tick') spray(3, e, 30, 170, () => ({ k: 'dot', grav: 700, life: 0.28, size: rnd(1.5, 3.5), c: '#ffe2a0' }));
    if (e.k === 'splash') spray(18, e, 60, 320, () => ({ k: 'dot', grav: 1000, life: 0.7, size: rnd(3, 8), c: '#bfe3f2' }));
    if (e.k === 'shot') add({ k: 'flash', x: e.x, y: e.y, life: 0.06, size: e.g === 'sniper' || e.g === 'shotgun' ? 34 : 20 });
    if (e.k === 'back' || e.k === 'get' || e.k === 'plant') add({ k: 'ring', x: e.x, y: e.y, life: 0.4, size: 55 });
    if (e.k === 'land' || e.k === 'lift') for (let i = 0; i < (e.hard ? 9 : 5); i++) add({ k: 'dot', x: e.x + rnd(-12, 12), y: e.y + 24, vx: rnd(-110, 110), vy: rnd(-50, -5), life: 0.32, size: rnd(2, 5), c: 'rgba(210,200,185,.6)' });
    if (e.k === 'heal') { add({ k: 'ring', x: e.x, y: e.y, life: 0.5, size: 60, c: '125,220,138' }); add({ k: 'say', x: e.x, y: e.y - 20, vy: -60, life: 1, text: '+' + e.n }); }
    if (e.k === 'beep') add({ k: 'ring', x: e.x, y: e.y - 10, life: 0.35, size: 40 });
    if (e.k === 'throw' && e.who) calls.push({ who: e.who, t: 0 });
    if (e.k === 'pop') { const a = e.by && w.pots[e.by], b = w.pots[e.who]; if (b) news.unshift({ t: 0, a: a && a !== b ? a : null, b, how: e.how, head: e.head }); news.length = Math.min(news.length, 4); }
  }
  function drawBits(dt) {
    bits = bits.filter(b => (b.t += dt) < b.life);
    for (const b of bits) {
      b.vy += b.grav * dt; b.x += b.vx * dt; b.y += b.vy * dt; const f = 1 - b.t / b.life;
      if (b.k === 'fire') { g.fillStyle = `rgba(255,${120 + 110 * f | 0},60,${0.75 * f})`; g.beginPath(); g.arc(b.x, b.y, b.size * f + 1, 0, TAU); g.fill(); }
      else if (b.k === 'blow') window.PNBoom.draw(g, b.x, b.y, b.big ? b.t : b.t * (b.fast || 2.1), b.big ? 250 : b.R || 92, b.seed, b.big ? 0.95 : 0.6);   // a grenade's smoke clears fast, so it hides nobody
      else if (b.k === 'flash') { const l = g.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.size); l.addColorStop(0, `rgba(255,246,205,${f})`); l.addColorStop(1, 'rgba(255,150,40,0)'); g.fillStyle = l; g.beginPath(); g.arc(b.x, b.y, b.size, 0, TAU); g.fill(); }
      else if (b.k === 'ring') { g.strokeStyle = `rgba(${b.c || '255,232,190'},${f})`; g.lineWidth = 9 * f + 1; g.beginPath(); g.arc(b.x, b.y, b.size * (1 - f * f), 0, TAU); g.stroke(); }
      else if (b.k === 'say') { g.globalAlpha = Math.min(1, f * 2); words(b.text, b.x, b.y, 28 * across / W, '#8ff0a0'); g.globalAlpha = 1; }
      else if (b.k === 'shard') { g.save(); g.translate(b.x, b.y); g.rotate(b.a + b.spin * b.t); g.globalAlpha = Math.min(1, f * 2); g.fillStyle = b.c; g.fillRect(-b.size / 2, -b.size / 3, b.size, b.size * 0.66); g.restore(); }
      else { g.globalAlpha = Math.min(1, f * 2); g.fillStyle = b.c; g.beginPath(); g.arc(b.x, b.y, b.size, 0, TAU); g.fill(); g.globalAlpha = 1; }
    }
  }

  // ---------- people and their gear ----------
  const SHAPE = { pistol: [20, 6], smg: [27, 8], shotgun: [38, 7], rifle: [42, 7], sniper: [54, 6] };
  function gun(c, kind) {                              // pointing right, held at 0,0
    const [l, h] = SHAPE[kind]; c.fillStyle = '#23272e'; box(c, 4, -h / 2, l, h, 2, '#2b3038'); c.fillRect(6, 0, 6, 10);
    if (kind !== 'pistol') { c.fillStyle = kind === 'shotgun' ? '#8a5a35' : '#454c57'; c.fillRect(-7, -2, 13, 7); } if (kind === 'rifle') { c.save(); c.translate(20, 3); c.rotate(-0.25); c.fillStyle = '#5b6470'; c.fillRect(0, 0, 7, 13); c.restore(); } if (kind === 'smg') { c.fillStyle = '#5b6470'; c.fillRect(17, 3, 5, 12); } if (kind === 'sniper') { c.fillStyle = '#6f7a88'; c.fillRect(14, -9, 17, 5); } if (kind === 'shotgun') { c.fillStyle = '#8a5a35'; c.fillRect(23, 1, 11, 5); }
  }
  function walker(p, coat, bomb) {                     // somebody seen from above
    const v = Math.hypot(p.vx, p.vy), walk = v > 25 ? Math.sin(clock * 15) : 0; g.save(); g.translate(p.x, p.y); g.fillStyle = 'rgba(50,28,12,.35)'; g.beginPath(); g.arc(5, 7, 22, 0, TAU); g.fill();
    if (p.safe > 0) { g.strokeStyle = `rgba(255,255,255,${0.5 + 0.3 * Math.sin(clock * 14)})`; g.lineWidth = 3; g.beginPath(); g.arc(0, 0, 34, 0, TAU); g.stroke(); }
    g.scale(1.25, 1.25); if (v > 25) { g.save(); g.rotate(Math.atan2(p.vy, p.vx)); box(g, -5 + walk * 10, -11, 12, 8, 4, '#2a2f3a'); box(g, -5 - walk * 10, 3, 12, 8, 4, '#2a2f3a'); g.restore(); }
    g.rotate(p.aim); box(g, -19, -9, 10, 18, 3, bomb ? '#e8423a' : '#59616e'); if (bomb) { g.fillStyle = Math.sin(clock * 9) > 0 ? '#fff' : '#7a1410'; g.beginPath(); g.arc(-14, 0, 3, 0, TAU); g.fill(); }
    g.fillStyle = shade(coat, -0.4); g.beginPath(); g.ellipse(-1, 0, 11.5, 18, 0, 0, TAU); g.fill(); g.fillStyle = coat; g.beginPath(); g.ellipse(-1, 0, 9.5, 16, 0, 0, TAU); g.fill(); if (p.vest > 0) box(g, -8, -9, 13, 18, 4, 'rgba(25,29,38,.72)');
    g.save(); g.translate(7 - p.heat * 3, 5); if (p.loading > 0) g.rotate(0.6); g.strokeStyle = shade(coat, -0.2); g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); g.moveTo(-8, 8); g.lineTo(5, 1); g.moveTo(-8, -17); g.lineTo(13, -1); g.stroke(); gun(g, p.gun); g.restore();
    g.fillStyle = shade(p.color, -0.35); g.beginPath(); g.arc(0, 0, 10.5, 0, TAU); g.fill(); g.fillStyle = p.color; g.beginPath(); g.arc(-0.5, -0.5, 9, 0, TAU); g.fill(); box(g, 4, -6, 5, 12, 2.5, '#141a26'); g.restore();
  }
  function person(p, coat, bomb) {
    const f = p.face, walk = p.air ? 0.5 : Math.abs(p.vx) > 25 ? Math.sin(p.x / 11) : 0;
    g.save(); g.translate(p.x, p.y); if (p.safe > 0) { g.strokeStyle = `rgba(255,255,255,${0.4 + 0.3 * Math.sin(clock * 14)})`; g.lineWidth = 3; g.beginPath(); g.arc(0, 0, 40, 0, TAU); g.stroke(); }
    g.translate(0, 26); g.scale(1.2, 1.2); g.translate(0, -26);   // drawn a little larger than they are, to read well from a sofa
    g.save(); g.scale(f, 1); g.rotate(Math.max(-0.22, Math.min(0.22, p.vx * f / 1500)));
    g.strokeStyle = '#2a2f3a'; g.lineWidth = 8; g.lineCap = 'round'; g.beginPath(); g.moveTo(-3, 10); g.lineTo(-3 - walk * 8, 22); g.moveTo(4, 10); g.lineTo(4 + walk * 8, 22); g.stroke();
    box(g, -21, -10, 11, 22, 4, '#59616e'); box(g, -20, 10, 8, 5, 1, '#2b3038');   // jetpack
    box(g, -11, -9, 23, 23, 7, coat); box(g, -11, 5, 23, 4, 0, shade(coat, -0.45)); if (p.vest > 0) box(g, -7, -7, 17, 12, 3, 'rgba(25,29,38,.72)');
    if (bomb) { box(g, -31, -9, 11, 17, 2, '#e8423a'); g.fillStyle = Math.sin(clock * 9) > 0 ? '#fff' : '#7a1410'; g.beginPath(); g.arc(-25, -12, 3, 0, TAU); g.fill(); }
    g.fillStyle = p.color; g.beginPath(); g.arc(1, -17, 11, 0, TAU); g.fill(); g.fillStyle = shade(p.color, -0.35); g.fillRect(-10, -15, 11, 4); box(g, 1, -21, 12, 8, 4, '#141a26'); g.fillStyle = 'rgba(255,255,255,.65)'; g.fillRect(4, -19.5, 5, 2);
    g.restore();
    g.save(); g.translate(0, -6); g.rotate(p.aim); if (Math.cos(p.aim) < 0) g.scale(1, -1); if (p.loading > 0) g.rotate(0.6); g.translate(6 - p.heat * 3, 0); gun(g, p.gun); g.strokeStyle = shade(coat, -0.25); g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); g.moveTo(-6, 3); g.lineTo(8, 4); g.stroke(); g.restore();
    g.restore();
    if (p.jet) add({ k: 'fire', x: p.x - f * 16 + rnd(-3, 3), y: p.y + 17, vx: p.vx * 0.2 + rnd(-25, 25), vy: 260, life: 0.28, size: rnd(5, 9) });
  }
  // names, bars and speech stay the same size on the TV however far out the picture is
  function steady(p) { const z = across / W; g.translate(p.x, p.y - 34); g.scale(z, z); g.translate(-p.x, 34 - p.y); }
  function tag(p, colour, B, G, flat) {
    g.save(); steady(p); if (flat && p.y < 85) g.translate(0, 100); g.textAlign = 'center'; g.font = `700 17px ${F}`; g.lineWidth = 4; g.strokeStyle = 'rgba(0,0,0,.65)'; g.fillStyle = colour; g.strokeText(p.name, p.x, p.y - 57); g.fillText(p.name, p.x, p.y - 57);
    box(g, p.x - 27, p.y - 52, 54, 8, 4, 'rgba(0,0,0,.6)'); box(g, p.x - 26, p.y - 51, Math.max(3, 52 * p.hp / 100), 6, 3, p.hp > 50 ? '#7ddc8a' : p.hp > 25 ? '#ffc24d' : '#ff5d5d'); if (!flat) { g.fillStyle = '#8fd3ff'; g.fillRect(p.x - 26, p.y - 43, 52 * p.fuel, 2); }
    if (p.work > 0) { const f = p.work / (B && B.at === 'planted' ? 4 : 2.5); box(g, p.x - 45, p.y - 98, 90, 16, 8, 'rgba(0,0,0,.7)'); box(g, p.x - 43, p.y - 96, Math.max(6, 86 * f), 12, 6, '#ffd23f'); g.fillStyle = '#fff'; g.font = `800 15px ${F}`; g.fillText(B && B.at === 'planted' ? 'Defusing' : 'Planting', p.x, p.y - 104); }
    else if (p.loading > 0) { g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.arc(p.x + 38, p.y - 48, 7, -TAU / 4, -TAU / 4 + TAU * (1 - p.loading / G.guns[p.gun].load)); g.stroke(); }
    g.restore();
  }
  // where a person is aiming: a dotted line to the first wall, since a thumb can't feel its angle
  function sight(p, colour, map) {
    const ax = Math.cos(p.aim), ay = Math.sin(p.aim), hip = map.flat ? 0 : 6; let d = 46; while (d < 620) { const x = p.x + ax * d, y = p.y - hip + ay * d; if (x < 0 || x > (map.w || W) || y > (map.h || H) || map.walls.some(r => x > r[0] && x < r[0] + r[2] && y > r[1] && y < r[1] + r[3])) break; d += 12; }
    g.save(); g.globalAlpha = p.hot ? 0.95 : 0.7; g.strokeStyle = colour; g.lineWidth = 3.5; g.lineCap = 'round'; g.setLineDash([2, 13]); g.beginPath(); g.moveTo(p.x + ax * 46, p.y - hip + ay * 46); g.lineTo(p.x + ax * d, p.y - hip + ay * d); g.stroke(); g.setLineDash([]); g.beginPath(); g.arc(p.x + ax * d, p.y - hip + ay * d, 5, 0, TAU); g.stroke(); g.restore();
  }
  // first aid: a white case with a green cross. It pops up, and blinks before it moves on
  function aid(k, stay, still) {
    if (k.left < 3 && Math.sin(clock * 16) < -0.2) return; const y = k.y + Math.sin(clock * 3 + k.x) * 4, age = Math.max(0, stay - k.left), pop = still ? 1 : age < 0.3 ? 0.3 + age / 0.3 * 0.9 : age < 0.42 ? 1.2 - (age - 0.3) / 0.12 * 0.2 : 1;
    g.save(); g.translate(k.x, y); g.scale(pop, pop); const l = g.createRadialGradient(0, 0, 4, 0, 0, 56); l.addColorStop(0, 'rgba(125,240,150,.6)'); l.addColorStop(1, 'rgba(125,240,150,0)'); g.fillStyle = l; g.fillRect(-56, -56, 112, 112);
    box(g, -8, -20, 16, 8, 3, '#8b97a3'); box(g, -20, -15, 40, 30, 6, '#fff'); g.fillStyle = '#23a455'; g.fillRect(-4, -10, 8, 20); g.fillRect(-10, -4, 20, 8); g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 2; g.strokeRect(-19, -14, 38, 28); g.restore();
  }
  function pack(x, y, lit) { box(g, x - 15, y - 16, 30, 16, 3, '#e8423a'); g.fillStyle = '#a12720'; g.fillRect(x - 6, y - 16, 2, 16); g.fillRect(x + 5, y - 16, 2, 16); box(g, x - 7, y - 22, 14, 8, 2, '#20252e'); g.fillStyle = lit ? '#fff36b' : '#5a2020'; g.beginPath(); g.arc(x, y - 18, 3, 0, TAU); g.fill(); }
  const words = (t, x, y, size, c) => { g.textAlign = 'center'; g.font = `900 ${size}px ${F}`; g.lineJoin = 'round'; g.lineWidth = Math.max(5, size / 11); g.strokeStyle = 'rgba(0,0,0,.7)'; g.strokeText(t, x, y); g.fillStyle = c || '#fff'; g.fillText(t, x, y); };

  // where something is from left (-1) to right (1) of the screen, for the sounds
  const side = (x) => x / across * 2 - 1;

  function draw(s, G, events, dt) {
    const w = s.w, map = G.maps[w.map], scale = canvas.width / W, near = canvas.width / (map.w || W), down = map.h ? canvas.height / near - map.h : 0, team = w.mode === 'bomb', B = w.bomb, key = w.map + scale + team; clock += dt;
    if (backFor !== key) { back = place(w.map, map, near, team); across = map.w || W; backFor = key; bits = []; news = []; calls = []; }
    const colour = (p) => (team ? G.teams[p.team].color : p.color); events.forEach(e => happen(e, w));
    // near: how large things are drawn here. A place with its own height leaves room (down) for the names along the top
    g.setTransform(1, 0, 0, 1, 0, 0); if (down) { g.fillStyle = LOOK[w.map].dark; g.fillRect(0, 0, canvas.width, canvas.height); } g.drawImage(back, 0, Math.round(down * near)); shake = Math.max(0, shake - dt * 40); g.setTransform(near, 0, 0, near, rnd(-shake, shake) * near, (rnd(-shake, shake) + down) * near);
    for (const k of w.kits || []) aid(k, G.aid.stay, w.t < 0.5);
    for (const i of w.items) {
      if (i.drop) { g.save(); g.translate(i.x - 18, i.y + 7); gun(g, i.kind); g.restore(); continue; }
      const y = i.y + Math.sin(clock * 3 + i.n) * 5 - 6; g.fillStyle = 'rgba(236,241,248,.92)'; g.beginPath(); g.arc(i.x, y, 23, 0, TAU); g.fill(); g.strokeStyle = '#ffd23f'; g.lineWidth = 3; g.stroke();
      if (G.guns[i.kind]) { g.save(); g.translate(i.x - 15, y); g.scale(0.72, 0.72); gun(g, i.kind); g.restore(); } else { g.font = '24px sans-serif'; g.textAlign = 'center'; g.fillStyle = '#000'; g.fillText({ med: '➕', vest: '🛡️', frags: '💣' }[i.kind], i.x, y + 9); }
    }
    if (B && B.at === 'loose') { pack(B.x, B.y + 10, Math.sin(clock * 9) > 0); words('▼', B.x, B.y - 24 + Math.sin(clock * 5) * 5, 24, '#ff6b5e'); } if (B && (B.at === 'planted' || B.at === 'safe')) pack(B.x, B.y, B.at === 'planted' && (B.fuse % 1) > 0.5);
    for (const b of w.shots) { const v = Math.hypot(b.vx, b.vy), l = b.g === 'sniper' ? 90 : b.g === 'shotgun' ? 14 : 30; g.strokeStyle = b.g === 'sniper' ? '#e6fbff' : '#ffe08a'; g.lineWidth = b.g === 'sniper' ? 4 : 3; g.lineCap = 'round'; g.beginPath(); g.moveTo(b.x, b.y); g.lineTo(b.x - b.vx / v * l, b.y - b.vy / v * l); g.stroke(); }
    for (const b of w.frags) { const hot = !b.mist && b.fuse < 0.5 && Math.floor(clock * 16) % 2; g.save(); g.translate(b.x, b.y); g.rotate(b.x / 30); if (b.mist) { box(g, -6, -10, 12, 20, 3, '#9aa5b3'); g.fillStyle = '#fff'; g.fillRect(-6, -3, 12, 4); } else { g.fillStyle = hot ? '#ff5a3a' : '#44603a'; g.beginPath(); g.ellipse(0, 1, 8, 10, 0, 0, TAU); g.fill(); g.fillStyle = '#c9ced6'; g.fillRect(-3, -13, 9, 4); } g.restore(); }
    const up = Object.values(w.pots).filter(p => p.dead <= 0); up.forEach(p => { if (!p.bot && p.quiet < 1) sight(p, shade(colour(p), 0.5), map); }); up.forEach(p => (map.flat ? walker : person)(p, colour(p), B && B.at === 'held' && B.by === p.id)); drawBits(dt);
    if (map.pit && w.map === 'docks') { g.fillStyle = 'rgba(40,74,130,.82)'; for (const [a, b] of [[500, 1100]]) { g.beginPath(); g.moveTo(a, H); for (let x = a; x <= b; x += 10) g.lineTo(x, 845 + Math.sin(x / 26 + clock * 2.4) * 5); g.lineTo(b, H); g.fill(); } }
    for (const q of w.smokes) for (let k = 0; k < 13; k++) { const f = Math.min(1, q.t * 2.5, (9 - q.t) / 1.5), a = k * 2.4, r = Math.sqrt(k / 13) * 78; g.fillStyle = `rgba(${200 - k * 3},${206 - k * 3},${214 - k * 3},${0.93 * f})`; g.beginPath(); g.arc(q.x + Math.cos(a + q.t * 0.12) * r, q.y + Math.sin(a + q.t * 0.12) * r * 0.85, 40 * (0.4 + 0.6 * f), 0, TAU); g.fill(); }
    up.forEach(p => { if (!w.smokes.some(q => Math.hypot(p.x - q.x, p.y - q.y) < 85 && q.t > 0.3)) tag(p, team ? shade(colour(p), 0.35) : '#fff', B, G, map.flat); });
    calls = calls.filter(c => (c.t += dt) < 1.3 && w.pots[c.who]); calls.forEach(c => { const p = w.pots[c.who], z = across / W; g.save(); steady(p); if (map.flat && p.y < 170) g.translate(0, p.y < 85 ? 168 : 140);   /* by the top wall: below them, not behind the scores */ g.font = `800 19px ${F}`; const l = g.measureText('Fire in the hole!').width + 24, x = p.x + (Math.max((l / 2 + 6) * z, Math.min(across - (l / 2 + 6) * z, p.x)) - p.x) / z; box(g, x - l / 2, p.y - 102, l, 32, 14, '#fff'); g.fillStyle = '#1b1e25'; g.textAlign = 'center'; g.fillText('Fire in the hole!', x, p.y - 79); g.restore(); });

    // ---------- the top of the screen ----------
    g.setTransform(scale, 0, 0, scale, 0, 0); const planted = B && B.at === 'planted', secs = Math.max(0, Math.ceil(planted ? B.fuse : w.left)), time = planted ? `💣 ${secs}` : `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`, dark = 'rgba(12,14,18,.76)';
    const card = (p, x, wd, right) => { const down = p.dead > 0; g.globalAlpha = down ? 0.5 : 1; box(g, x, 10, wd, 50, 9, dark); box(g, right ? x + wd - 6 : x, 10, 6, 50, 3, colour(p)); g.textAlign = 'left'; g.font = `700 17px ${F}`; g.fillStyle = '#fff'; g.fillText((down && team ? '✕ ' : '') + p.name, x + 13, 31, wd - 50); g.font = `600 13px ${F}`; g.fillStyle = '#b4bcc8'; g.fillText(w.stage === 'buy' ? `$${p.money} · ${G.guns[p.gun].name}` : `${G.guns[p.gun].name} ${p.loading > 0 ? '…' : p.mag}${p.frags ? ' · 💣' + p.frags : ''}`, x + 13, 50, wd - 48); g.textAlign = 'right'; g.font = `800 22px ${F}`; g.fillStyle = '#fff'; g.fillText(p.pops, x + wd - 13, 42); g.globalAlpha = 1; };
    if (team) {
      box(g, W / 2 - 66, 8, 132, 54, 12, planted ? 'rgba(150,24,18,.9)' : dark); g.textAlign = 'center'; g.fillStyle = '#fff'; g.font = `800 27px ${F}`; g.fillText(w.stage === 'buy' ? 'Shop' : time, W / 2, 38); g.font = `600 12px ${F}`; g.fillStyle = '#c5ccd6'; g.fillText(`Round ${w.round} · first to ${s.target}`, W / 2, 55);
      [0, 1].forEach(t => { const x = t ? W / 2 + 74 : W / 2 - 124; box(g, x, 8, 50, 54, 12, G.teams[t].color); g.textAlign = 'center'; g.font = `900 32px ${F}`; g.fillStyle = '#14161c'; g.fillText(w.score[t], x + 25, 47); const l = Object.values(w.pots).filter(p => p.team === t), wd = Math.min(158, 640 / l.length); l.forEach((p, i) => card(p, t ? W / 2 + 132 + i * (wd + 6) : W / 2 - 132 - wd - i * (wd + 6), wd, t)); });
    } else { box(g, 12, 10, 104, 50, 10, dark); g.textAlign = 'center'; g.font = `800 27px ${F}`; g.fillStyle = secs <= 10 ? '#ff6b6b' : '#fff'; g.fillText(time, 64, 44); const l = Object.values(w.pots).sort((a, b) => b.pops - a.pops || a.falls - b.falls), wd = Math.min(180, 1440 / l.length); l.forEach((p, i) => card(p, 126 + i * (wd + 6), wd)); }
    news = news.filter(n => (n.t += dt) < 4.5); g.font = `700 18px ${F}`;
    news.forEach((n, i) => { const how = { fall: 'fell', bomb: 'was too close to the bomb', frag: '💣' }[n.how] || (G.guns[n.how] ? G.guns[n.how].name + (n.head ? ' ⌖' : '') : ''), t = n.a ? [[n.a.name, colour(n.a)], [`  ${how === 'fell' ? '↘' : how}  `, '#dfe4ea'], [n.b.name, colour(n.b)]] : [[n.b.name, colour(n.b)], [` ${n.how === 'frag' ? 'met their own grenade' : how}`, '#dfe4ea']], width = t.reduce((a, [x]) => a + g.measureText(x).width, 0); let x = W - 26 - width; const y = 92 + i * 34; g.globalAlpha = Math.min(1, 4.5 - n.t); box(g, x - 12, y - 21, width + 24, 30, 9, dark); g.textAlign = 'left'; t.forEach(([a, c]) => { g.fillStyle = c; g.fillText(a, x, y); x += g.measureText(a).width; }); g.globalAlpha = 1; });
    if (w.t < 0) {
      if (team && w.t < -1.5) { const A = G.teams[w.att], D = G.teams[1 - w.att]; words(w.swap === w.round ? 'Half-time: change sides' : `Round ${w.round}`, W / 2, 330, 74); words(`${A.name} attacks`, W / 2 - 230, 400, 38, A.color); words(`${D.name} defends`, W / 2 + 230, 400, 38, D.color); words(`Buy on your phone · ${Math.ceil(-w.t)}`, W / 2, 465, 34); } else words(String(Math.ceil(-w.t)), W / 2, H / 2 + 50, 170);
    } else if (w.t < 0.8) words('Go!', W / 2, H / 2 + 50, 170);
    if (w.end) { const T = G.teams[w.end.team]; words(`${T.name} wins the round`, W / 2, 370, 78, T.color); words(w.end.why, W / 2, 430, 36); }
  }
  // as sharp as the space it gets, but never more than the TV can show; a slower computer still has to manage 60 a second
  function fit() { const w = Math.round(Math.min(1920, Math.max(640, canvas.clientWidth * Math.min(2, window.devicePixelRatio || 1)))); if (canvas.width !== w) { canvas.width = w; canvas.height = Math.round(w * H / W); } }
  return { canvas, draw, fit, side, flat: (name) => !!(LOOK[name] && LOOK[name].flat) };
})();
