// Street King's street pictures: our own little poster-style drawings, made of plain SVG shapes. One for every
// street and line in every city, no image files and nothing to download. PNStreets.draw('nyc', 3) → an <svg>.
(() => {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg';
  // times of day: [sky top, sky bottom, far shapes, ground, light]
  const SKY = {
    day: ['#6ec3ee', '#d8f1fb', '#a5cfe0', '#7d8794', '#fffbe0'], dawn: ['#f7a072', '#ffe3b8', '#d99a86', '#7a6a72', '#fff3c4'],
    dusk: ['#4b3b7c', '#f58a6c', '#6d4a80', '#3f3554', '#ffd98a'], night: ['#101a3c', '#34508a', '#223666', '#1c2440', '#ffe28a'],
    mist: ['#a9bcc9', '#eaf0f2', '#c3d0d8', '#7f8c94', '#ffffff'], hot: ['#f3b54a', '#fdeab5', '#dfab5e', '#a07c50', '#fff6d6'],
  };
  const n1 = (v) => Math.round(v * 10) / 10;

  function pen(svg, sky) {
    const [, , far, ground, light] = SKY[sky];
    const add = (tag, at) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); svg.appendChild(e); return e; };
    const p = {
      far, ground, light,
      r: (x, y, w, h, f, rx) => add('rect', { x: n1(x), y: n1(y), width: n1(w), height: n1(h), fill: f, rx: rx || 0 }),
      c: (x, y, r, f) => add('circle', { cx: n1(x), cy: n1(y), r: n1(r), fill: f }),
      e: (x, y, a, b, f) => add('ellipse', { cx: n1(x), cy: n1(y), rx: n1(a), ry: n1(b), fill: f }),
      d: (d, f, s, w) => add('path', { d, fill: f || 'none', stroke: s || 'none', 'stroke-width': w || 0, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }),
      // lit windows in a block
      win: (x, y, w, h, cols, rows, f) => { const cw = w / (cols * 2 + 1), rh = h / (rows * 2 + 1); let d = ''; for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) d += `M${n1(x + cw * (2 * i + 1))} ${n1(y + rh * (2 * j + 1))}h${n1(cw)}v${n1(rh)}h${n1(-cw)}z`; p.d(d, f || light); },
      floor: (f) => p.r(0, 74, 160, 16, f || ground),
      road: () => { p.r(0, 74, 160, 16, ground); p.d('M4 83h14M34 83h14M64 83h14M94 83h14M124 83h14M150 83h10', null, '#ffffff99', 1.6); },
      skyline: () => p.d('M0 74V52h12V40h14v18h10V34h12v20h14V44h10v14h16V38h12v16h12V30h13v22h12V42h13v14h10V46h10v28z', far),
      sun: (x, y, r) => p.c(x, y, r, light),
      tree: (x, y, s, f) => { p.r(x - 1.2 * s, y - 8 * s, 2.4 * s, 8 * s, '#6b4a32'); p.c(x, y - 13 * s, 7 * s, f || '#3f9b57'); p.c(x - 4 * s, y - 9 * s, 5 * s, f || '#3f9b57'); p.c(x + 4 * s, y - 9 * s, 5 * s, f || '#3f9b57'); },
      palm: (x, y, h) => { p.d(`M${x} ${y}q3 ${-h / 2} 0 ${-h}`, null, '#7a5636', 2.6); for (const [a, b] of [[-14, 2], [-11, -7], [11, -7], [14, 2], [0, -11]]) p.d(`M${x} ${y - h}q${a / 2} ${b - 5} ${a} ${b + 3}`, null, '#2f8f54', 3); },
      water: (y, f) => { p.r(0, y, 160, 90 - y, f || '#2f7fa8'); p.d(`M10 ${y + 5}h16M52 ${y + 8}h20M104 ${y + 5}h18M132 ${y + 10}h14M28 ${y + 12}h14`, null, '#ffffff66', 1.4); },
      flag: (x, y, f) => { p.d(`M${x} ${y}v-13`, null, '#e8e8e8', 1.2); p.d(`M${x} ${y - 13}l9 2.5l-9 3z`, f); },
    };
    return p;
  }

  // ---------- what a street can look like; o = its own colours and details ----------
  const HOUSES = ['#d9695f', '#e9b44c', '#5fa8a0', '#8f7cc3', '#e58fb0', '#7fb069'];
  const M = {
    shops(p, o) {                                        // a row of small shops with striped awnings
      p.skyline(); const c = o.c || HOUSES;
      for (let i = 0; i < 4; i++) {
        const x = 6 + i * 38, h = 34 + (i * 7) % 12; p.r(x, 74 - h, 34, h, c[i % c.length]); p.win(x, 74 - h, 34, h - 20, 3, 1);
        p.r(x + 4, 61, 26, 13, '#2b2533'); p.r(x + 6, 63, 11, 9, p.light);
        for (let k = 0; k < 6; k++) p.d(`M${x + k * 5.7} 54h5.7l0 6a2.85 2.85 0 0 1-5.7 0z`, k % 2 ? '#fff' : (o.a || ['#c0392b', '#2471a3', '#1e8449', '#b9770e'])[i % 4]);
      }
      p.road();
      if (o.lanterns) { p.d('M0 26Q40 44 80 26T160 26', null, '#5b3a2e', 1); for (let i = 0; i < 8; i++) { const x = 10 + i * 20; p.e(x, 36 + (i % 2) * 2, 4, 5, '#e23b2e'); p.r(x - 1.5, 41 + (i % 2) * 2, 3, 2.5, '#ffd35a'); } }
      if (o.bunting) { p.d('M0 22Q80 44 160 22', null, '#7a5a44', 1); for (let i = 0; i < 13; i++) { const x = 8 + i * 12, y = 22 + 11 * (1 - ((x - 80) / 80) ** 2); p.d(`M${x - 4} ${n1(y)}h8l-4 8z`, HOUSES[i % 6]); } }
    },
    stalls(p, o) {                                       // open market stalls
      p.skyline(); p.floor(o.g);
      for (let i = 0; i < 4; i++) {
        const x = 5 + i * 39, col = (o.c || ['#e0503f', '#f0a030', '#2f9e8f', '#7d5ba6'])[i % 4]; p.d(`M${x + 2} 76V50M${x + 32} 76V50`, null, '#6b4a32', 1.8);
        p.d(`M${x - 2} 52l6-12h26l6 12z`, col); p.d(`M${x + 9} 52l3-12h5v12zM${x + 23} 52v-12h4l3 12z`, '#fff8'); p.r(x, 64, 34, 12, '#8a5a3a');
        for (let k = 0; k < 6; k++) p.c(x + 4 + k * 5.2, 63, 2.8, (o.goods || ['#ffcf3f', '#e2483d', '#6fbf4b', '#ff8c42'])[(k + i) % 4]);
      }
    },
    clothes(p, o) { M.stalls(p, { c: ['#d84f8b', '#3a86c8', '#f2a03d', '#43a06b'], goods: ['#fff', '#fff', '#fff', '#fff'] }); for (let i = 0; i < 4; i++) for (let k = 0; k < 3; k++) { const x = 12 + i * 39 + k * 9; p.d(`M${x} 53l-3 2 1 2 1-.6V62h5v-5.6l1 .6 1-2-3-2z`, HOUSES[(i + k * 2) % 6]); } },
    homes(p, o) {                                        // painted houses with gables, on a slope if o.hill
      const c = o.c || HOUSES; p.d('M0 74Q50 44 100 56T160 50V74z', p.far);
      for (let i = 0; i < 5; i++) {
        const x = 3 + i * 31, y = 74 - (o.hill ? i * 5 : 0); p.r(x, y - 32, 29, 36 + (o.hill ? i * 5 : 0), c[i % c.length]); p.d(`M${x - 1} ${y - 32}l15.5-13 15.5 13z`, '#fff'); p.d(`M${x + 3} ${y - 33}l11.5-9.6 11.5 9.6z`, c[(i + 2) % c.length]);
        p.r(x + 3, y - 27, 11, 11, '#fff'); p.r(x + 5, y - 25, 7, 9, '#4d6a8a'); p.r(x + 18, y - 14, 8, 14, '#5a3b2e'); p.r(x + 18, y - 27, 7, 8, p.light); p.r(x + 4, y - 11, 9, 7, p.light);
      }
      if (o.hill) p.d('M0 74L160 52V90H0z', p.ground); else p.road();
    },
    brown(p, o) {                                        // brownstones with stoops and fire escapes
      p.skyline();
      for (let i = 0; i < 4; i++) {
        const x = 2 + i * 40, f = ['#8d4f3a', '#a5644a', '#7a4636', '#b27355'][i]; p.r(x, 26, 37, 48, f); p.r(x - 1, 24, 39, 4, '#5d3528'); p.win(x, 28, 37, 30, 3, 2);
        p.r(x + 24, 58, 9, 16, '#3a231c'); p.d(`M${x + 20} 74v-4h4v-4h12v8z`, '#cdb49c');
        if (o.fire && i % 2 === 0) p.d(`M${x + 3} 40h20M${x + 3} 51h20M${x + 5} 40l14 11M${x + 5} 51l10 9`, null, '#241a18', 1.2);
      }
      p.road(); p.tree(41, 76, 0.9); p.tree(121, 76, 0.9);
      if (o.bike) { p.c(76, 80, 4, 'none').setAttribute('stroke', '#fff'); p.c(88, 80, 4, 'none').setAttribute('stroke', '#fff'); p.d('M76 80l4-7h6l2 7M80 73l4 7', null, '#ffd35a', 1.4); }
    },
    cafe(p, o) {                                         // a corner café with tables
      p.skyline(); p.r(18, 24, 124, 50, o.f || '#b5533f'); p.win(18, 24, 124, 20, 8, 1); p.r(26, 52, 108, 22, '#33242a'); for (let i = 0; i < 4; i++) p.r(30 + i * 26, 55, 21, 16, p.light);
      for (let k = 0; k < 12; k++) p.r(22 + k * 9.7, 46, 9.7, 8, k % 2 ? '#fff' : (o.a || '#1f7a5a')); p.floor('#a59a90');
      for (const x of [34, 78, 122]) { p.d(`M${x} 82V60`, null, '#5b4636', 1.6); p.d(`M${x - 14} 64q14-14 28 0z`, o.u || '#e9b44c'); p.e(x, 78, 9, 2.4, '#fff'); }
      if (o.sign === 'bread') { p.e(80, 35, 16, 8, '#e0a458'); p.d('M70 33l4 5M78 31l4 6M86 31l4 5', null, '#a86a2c', 1.8); }
    },
    marquee(p, o) {                                      // a theatre front with bulbs
      p.skyline(); p.r(26, 16, 108, 58, o.f || '#5b2a5e'); p.r(68, 4, 24, 48, o.a || '#e0315a'); p.r(20, 48, 120, 15, '#fff7df'); p.r(20, 46, 120, 3, o.a || '#e0315a'); p.r(20, 62, 120, 3, o.a || '#e0315a');
      for (let i = 0; i < 16; i++) { p.c(24 + i * 7.5, 47.5, 1.3, '#ffe28a'); p.c(24 + i * 7.5, 63.5, 1.3, '#ffe28a'); }
      p.d('M80 12l2.6 5.4 6 .7-4.4 4 1.2 5.9-5.4-3-5.4 3 1.2-5.9-4.4-4 6-.7z', '#ffe28a'); p.d('M36 53h30M36 58h20M96 53h30M106 58h20', null, '#40324a', 2.4);
      if (o.rainbow) ['#e23b3b', '#f59331', '#f9d342', '#3fa35b', '#3b7dd8', '#8347a8'].forEach((c, i) => p.r(69.5, 28 + i * 3, 21, 3, c));
      p.r(52, 65, 56, 9, '#2a1a2c'); p.r(56, 66, 22, 8, p.light); p.r(82, 66, 22, 8, p.light); p.road();
    },
    tower(p, o) {                                        // one famous-looking stepped tower
      p.skyline(); const f = o.f || '#c9b79a'; p.r(56, 40, 48, 34, f); p.r(62, 24, 36, 20, f); p.r(69, 14, 22, 12, f);
      if (o.arc) { p.d('M69 14a11 13 0 0 1 22 0z', '#d7dde2'); p.d('M73 13a7 8 0 0 1 14 0M76 12a4 5 0 0 1 8 0', null, '#8d99a3', 1); } else p.r(74, 9, 12, 6, f);
      p.d('M80 10V0', null, '#e9edf0', 2); p.win(56, 42, 48, 32, 6, 4); p.win(62, 26, 36, 14, 5, 2); p.r(6, 34, 26, 40, '#75808f'); p.win(6, 34, 26, 40, 3, 5); p.r(126, 28, 28, 46, '#5f6b7c'); p.win(126, 28, 28, 46, 3, 6);
      p.road(); if (o.park) { p.r(0, 70, 160, 6, '#4f9d5a'); [14, 34, 122, 146].forEach(x => p.tree(x, 76, 1)); }
    },
    towers(p, o) {                                       // glass towers
      p.skyline(); const g = o.c || ['#3f6f9c', '#5b8fb8', '#2f5678', '#7aa9c9'];
      [[8, 30, 26], [40, 14, 24], [70, 24, 22], [98, 8, 26], [130, 26, 24]].forEach(([x, y, w], i) => { p.r(x, y, w, 74 - y, g[i % g.length]); p.win(x, y, w, 72 - y, 3, 7); });
      if (o.screens) { p.r(42, 30, 20, 13, '#ff4f8b'); p.r(100, 26, 22, 15, '#35d0ba'); p.r(72, 40, 18, 11, '#ffc93c'); }
      p.road(); if (o.trees) { p.r(0, 72, 160, 5, '#4f9d5a'); [20, 50, 80, 110, 140].forEach(x => p.tree(x, 77, 0.9)); }
      if (o.lake) p.water(74, '#3a86a8');
    },
    columns(p, o) {                                      // a grand building with columns
      const f = o.f || '#e9e2d0'; p.skyline(); p.r(24, 34, 112, 40, f); if (!o.ring) p.d('M18 34L80 10l62 24z', f); else { p.r(18, 26, 124, 8, f); p.r(24, 16, 112, 10, '#fff'); p.win(24, 16, 112, 10, 9, 1, '#6d7480'); }
      if (!o.ring) p.d('M34 32L80 15l46 17z', '#cfc5ad'); for (let i = 0; i < 8; i++) { p.r(30 + i * 13.4, 38, 6.4, 34, '#fff'); p.r(37 + i * 13.4, 40, 6, 32, '#8b8473'); } p.r(18, 71, 124, 4, '#cfc5ad'); p.road();
      if (o.flag) p.flag(80, 12, o.flag); if (o.ring) { p.e(80, 82, 34, 6, '#4f9d5a'); p.flag(80, 82, '#ff8c42'); }
    },
    arch(p, o) {                                         // a great gate
      const f = o.f || '#d9a566'; p.d('M0 74V60q40-10 80-4t80-2v20z', p.far); p.d('M44 74V18h72v56H96V48a16 16 0 0 0-32 0v26z', f); p.r(40, 14, 80, 6, '#f3dcae'); p.r(50, 8, 60, 6, f);
      p.d('M50 74V52a5 5 0 0 1 10 0v22zM100 74V52a5 5 0 0 1 10 0v22z', '#0003'); if (o.turrets) [46, 66, 94, 114].forEach(x => { p.r(x - 3, 2, 6, 12, f); p.c(x, 3, 3.6, '#f3dcae'); });
      if (o.sea) p.water(74); else { p.floor('#6fae62'); p.d('M62 90l12-16h12l12 16z', '#d8cdb8'); }
    },
    fort(p, o) {                                         // red fort-style walls and domes
      const f = o.f || '#b5442e'; p.r(0, 46, 160, 28, f); for (let i = 0; i < 20; i++) p.r(i * 8 + 1, 41, 5, 6, f); p.r(58, 26, 44, 48, '#c4553c'); p.d('M68 74V52q12-16 24 0v22z', '#4a1d18');
      [54, 106].forEach(x => { p.r(x - 7, 18, 14, 56, f); p.d(`M${x - 8} 18q8-15 16 0z`, '#f4ead6'); p.d(`M${x} 9V4`, null, '#f4ead6', 1.4); }); [68, 76, 84, 92].forEach(x => p.d(`M${x - 4} 26q4-8 8 0z`, '#f4ead6')); p.flag(80, 20, '#ff9933'); p.floor('#c79a63');
    },
    minar(p, o) {                                        // a tall fluted stone tower
      p.d('M0 74V62q40-8 80-2t80-6v20z', p.far); p.d('M70 74l5-66h10l5 66z', '#c87f4e'); p.d('M74.5 74l2.6-66M80 74V8M85.500 74l-2.6-66', null, '#9c5a34', 1); [[60, 13], [45, 11.6], [31, 10], [19, 8.4]].forEach(([y, w]) => p.r(80 - w, y, w * 2, 3, '#efc79a')); p.d('M75 8q5-8 10 0z', '#efc79a');
      p.d('M14 74V52h34v22h-7V62a5 5 0 0 0-10 0v12zM112 74V56h30v18h-7v-8a4 4 0 0 0-9 0v8z', '#b26c44'); p.floor('#76a35c'); p.tree(56, 76, 0.8); p.tree(104, 76, 0.8);
    },
    ruins(p, o) { p.d('M0 62q50-16 100-6t60-6v14z', p.far); for (let i = 0; i < 5; i++) { const x = 10 + i * 24; p.d(`M${x} 66V36h22v30h-5V50a6 6 0 0 0-12 0v16z`, i % 2 ? '#a88a66' : '#bb9c74'); } p.r(130, 30, 22, 36, '#a88a66'); p.d('M129 30q12-18 24 0z', '#c9ad85'); p.water(66, '#4b9aa5'); p.tree(6, 68, 1); },
    clock(p, o) {                                        // a clock-tower building
      const f = o.f || '#c7a27a'; p.skyline(); p.r(18, 44, 124, 30, f); for (let i = 0; i < 8; i++) if (i < 3 || i > 4) p.d(`M${24 + i * 15} 74V58a4.500 4.500 0 0 1 9 0v16z`, '#4a3a34'); p.r(68, 14, 24, 60, f); p.r(65, 12, 30, 4, '#f1e3c8'); p.d(o.gothic ? 'M68 12L80-8l12 20z' : 'M68 12q12-14 24 0z', o.roof || '#7a4a3a');
      p.c(80, 26, 7.5, '#fff'); p.d('M80 26v-5M80 26l4 2', null, '#222', 1.5); p.win(68, 38, 24, 14, 2, 1); if (o.sea) p.water(74); else p.road(); if (o.gothic) [22, 138].forEach(x => p.d(`M${x - 5} 44l5-12 5 12z`, o.roof || '#7a4a3a'));
    },
    bridge(p, o) {                                       // a suspension bridge
      const f = o.f || '#5a7fa8'; p.skyline(); p.water(66); [44, 116].forEach(x => { p.r(x - 6, 14, 4, 62, f); p.r(x + 2, 14, 4, 62, f); [18, 34].forEach(y => p.r(x - 6, y, 12, 4, f)); });
      p.d('M0 44Q24 40 44 15Q80 82 116 15Q136 40 160 44', null, f, 2); let d = ''; for (let x = 52; x < 112; x += 7) d += `M${x} 58V${n1(15 + 33.5 * (1 - ((x - 80) / 36) ** 2))}`; p.d(d, null, f, 0.9); p.r(0, 57, 160, 5, f); p.r(0, 56, 160, 1.4, '#fff8'); if (o.boat) M.sail(p, 80, 80);
    },
    stay(p, o) { p.skyline(); p.water(64); [52, 112].forEach(x => { p.d(`M${x - 5} 78L${x} 10L${x + 5} 78`, null, '#f3f5f7', 3); let d = ''; for (let k = 1; k < 7; k++) d += `M${x} ${12 + k * 2.6}L${x - k * 7} 58M${x} ${12 + k * 2.6}L${x + k * 7} 58`; p.d(d, null, '#ffffffb0', 0.8); }); p.r(0, 57, 160, 4, '#e6eaee'); p.d('M0 62h160', null, '#8794a1', 1.4); },
    sail(p, x, y) { p.d(`M${x - 10} ${y}h20l-4 5h-12z`, '#8a4b32'); p.d(`M${x} ${y - 1}v-15l9 13zM${x - 1} ${y - 1}v-11l-7 9z`, '#fff'); },
    bay(p, o) {                                          // a curved sea front with a necklace of lights
      p.d('M160 26q-40 0-66 14T62 74h98z', p.far); [[150, 12], [138, 18], [126, 16], [116, 24], [106, 26]].forEach(([x, y], i) => { p.r(x - 5, y, 9, 40 - i * 2, ['#6f7f9c', '#8b9ab5', '#5d6d8c'][i % 3]); p.win(x - 5, y, 9, 28, 2, 5); });
      p.water(52, '#235a86'); p.d('M160 46Q84 46 62 90h98z', '#4a4f62'); p.d('M160 50Q92 50 72 90', null, '#ffffff80', 1.2); for (let i = 0; i < 10; i++) { const t = i / 9, x = (1 - t) ** 2 * 160 + 2 * t * (1 - t) * 84 + t * t * 62, y = (1 - t) ** 2 * 46 + 2 * t * (1 - t) * 46 + t * t * 90; p.c(x, y - 3, 1.2 + t * 1.6, '#ffe28a'); }
      if (o.gem) p.d('M24 62l6-8h12l6 8-12 14z', '#bff3ff', '#fff', 1.4); else M.sail(p, 30, 74);
    },
    beach(p, o) { p.sun(118, 24, 13); p.water(46, o.w || '#2f9bb5'); p.d('M0 64q50-10 90 2t70-4v28H0z', '#f1d9a0'); p.palm(24, 74, 42); p.palm(42, 78, 30); if (o.boats) { M.sail(p, 92, 54); M.sail(p, 128, 56); } p.d('M92 78q12-16 24 0z', '#e8503f'); p.d('M100 78q4-14 8 0z', '#fff'); p.d('M104 86V66', null, '#6b4a32', 1.4); },
    pier(p, o) { p.skyline(); if (o.bridge) { p.d('M0 48q40-26 80 0t80 0', null, '#8b98a8', 1.6); p.r(0, 50, 160, 2.4, '#8b98a8'); [40, 120].forEach(x => p.r(x - 2, 28, 4, 34, '#8b98a8')); } p.water(60); p.r(20, 44, 70, 20, o.f || '#e8e0cf'); p.d('M16 44l39-15 39 15z', o.a || '#b5442e'); p.win(20, 46, 70, 16, 6, 1, '#5b7d99'); p.r(0, 64, 104, 5, '#8a6a4c'); p.d('M8 69v14M30 69v14M54 69v14M78 69v14M98 69v14', null, '#6b4f38', 2.4); M.sail(p, 130, 76); },
    winding(p, o) {                                      // the famous crooked hill
      p.d('M0 90V40L70 14h20l70 26v50z', '#5ba35f'); p.d('M80 14q26 6 4 14t-14 13q34 6 22 14t-34 14q50 6 40 20', null, '#d9c9b2', 9); p.d('M80 14q26 6 4 14t-14 13q34 6 22 14t-34 14q50 6 40 20', null, '#b9604a', 5.5);
      [[50, 34], [112, 34], [44, 58], [118, 60], [30, 76], [132, 78]].forEach(([x, y], i) => { for (let k = 0; k < 4; k++) p.c(x + (k % 2) * 6 - 3, y + (k > 1 ? 5 : 0), 3, ['#ef6fa5', '#fff', '#b77be0', '#ffd35a'][(i + k) % 4]); });
      p.r(8, 26, 20, 26, '#f2e3cd'); p.r(132, 26, 20, 26, '#e7b7a0'); p.win(8, 28, 20, 18, 2, 2, '#56728c'); p.win(132, 28, 20, 18, 2, 2, '#56728c'); p.r(74, 42, 9, 5, '#2b6cb0', 2);
    },
    hill(p, o) {                                         // homes among trees on a hillside
      p.d('M0 90V58Q50 20 96 36t64-10v64z', '#4f8f56'); p.d('M0 90V74q60-24 160-10v26z', '#69a85f'); [[34, 40], [66, 32], [104, 36], [136, 28]].forEach(([x, y], i) => { if (o.tall) { p.r(x - 8, y - 20 - i * 3, 15, 46, ['#e9e2d6', '#cfd6df', '#e6cdb8', '#d6dccb'][i]); p.win(x - 8, y - 20 - i * 3, 15, 34, 2, 5, '#5b7d99'); } else { p.r(x - 11, y, 22, 17, ['#f4e8d4', '#eec9a8', '#fff', '#d8e6ea'][i]); p.d(`M${x - 14} ${y}l14-11 14 11z`, '#b5553d'); p.r(x - 7, y + 4, 6, 6, '#56728c'); p.r(x + 2, y + 6, 6, 11, '#6b4636'); } });
      [[14, 74], [50, 70], [86, 72], [122, 70], [150, 76]].forEach(([x, y]) => p.tree(x, y, 1, o.leaf)); if (o.sea) p.water(78);
    },
    trees(p, o) {                                        // an avenue of trees
      p.d('M0 62q80-12 160 0v28H0z', '#7fb36a'); p.d('M66 90l10-34h8l10 34z', '#d8c7a8'); if (o.dome) { p.r(62, 38, 36, 18, '#f1ebdf'); p.d('M66 38q14-22 28 0z', '#dfe6ea'); p.flag(80, 28, o.dome); }
      [[52, 62, .7], [108, 62, .7], [38, 70, 1.1], [122, 70, 1.1], [16, 82, 1.6], [144, 82, 1.6]].forEach(([x, y, s], i) => { if (o.birch) { p.r(x - 1.6 * s, y - 24 * s, 3.2 * s, 24 * s, '#f5f3ee'); p.d(`M${x - 1.5 * s} ${y - 8 * s}h${2 * s}M${x} ${y - 14 * s}h${1.6 * s}`, null, '#333', 1.1); p.e(x, y - 25 * s, 7 * s, 10 * s, '#e3c84a'); } else p.tree(x, y, s, o.leaf && o.leaf[i % o.leaf.length]); });
    },
    viaduct(p, o) {                                      // a train on an elevated track
      p.skyline(); for (let i = 0; i < 4; i++) { const x = 4 + i * 40; p.r(x, 50, 34, 24, HOUSES[(i + (o.k || 0)) % 6]); p.win(x, 52, 34, 14, 3, 1); } p.road();
      p.r(0, 42, 160, 5, '#46515e'); [18, 58, 98, 138].forEach(x => { p.r(x - 2.5, 47, 5, 32, '#46515e'); p.d(`M${x - 11} 47l9 8M${x + 11} 47l-9 8`, null, '#46515e', 2); }); M.cars(p, 22, 24, o.a || '#d7dde2', o.b || '#c0392b', 17);
    },
    cars(p, x, y, f, stripe, h) { for (let i = 0; i < 3; i++) { const a = x + i * 41; p.r(a, y, 39, h, f, 3); p.r(a, y + h - 5, 39, 2.4, stripe); for (let k = 0; k < 4; k++) p.r(a + 3 + k * 9, y + 3.5, 6.5, 5.5, '#26394d'); } },
    train(p, o) {                                        // a train at a platform
      p.skyline(); p.r(0, 18, 160, 7, o.roof || '#546170'); [20, 80, 140].forEach(x => p.r(x - 2, 25, 4, 50, '#6d7a88')); M.cars(p, 19, 40, o.f || '#e6eaee', o.a || '#2471a3', 28); p.r(0, 70, 160, 4, '#e8c547'); p.floor('#8f97a0'); p.c(80, 33, 5.5, '#fff'); p.d('M80 33v-3.500M80 33l2.500 1.500', null, '#222', 1.1);
    },
    metro(p, o) {                                        // underground station
      p.r(0, 0, 160, 90, '#26303c'); p.d('M0 74V34Q80-14 160 34v40z', '#dfe4e6'); let d = ''; for (let i = 0; i < 9; i++) d += `M${i * 20} 74V${n1(34 - 24 * (1 - ((i * 20 - 80) / 80) ** 2))}`; p.d(d, null, '#b9c2c8', 1); p.r(0, 28, 160, 5, o.a || '#f2b705'); M.cars(p, 19, 42, '#f3f5f6', o.a || '#f2b705', 26); p.r(0, 70, 160, 4, '#e8c547'); p.floor('#59636e');
    },
    tram(p, o) {                                         // a tram in the street
      if (o.sea) { p.water(50); p.d('M0 62h160v12H0z', '#ecd7a2'); } else M.homes(p, {}); p.road(); p.d('M0 26h160', null, '#333a', 1); p.d('M80 26l-6 10', null, '#444', 1.4); p.r(34, 36, 92, 38, o.f || '#c0392b', 6); p.r(34, 58, 92, 5, '#f5e6c4'); for (let i = 0; i < 6; i++) p.r(40 + i * 14, 42, 11, 12, '#dff1f7'); p.c(54, 76, 5, '#2a2a2a'); p.c(106, 76, 5, '#2a2a2a'); p.c(38, 66, 2.4, '#ffe28a'); p.c(122, 66, 2.4, '#ffe28a');
    },
    cable(p, o) {                                        // a cable car climbing a hill, bay behind
      p.water(40, '#4f9fc0'); p.d('M0 90L160 40v50z', p.ground); p.d('M0 84L160 34', null, '#ffffff70', 1.2); p.r(4, 34, 20, 44, '#e9b44c'); p.win(4, 36, 20, 26, 2, 2, '#56728c'); p.r(136, 6, 20, 38, '#e58fb0'); p.win(136, 8, 20, 24, 2, 2, '#56728c');
      const g = document.createElementNS(NS, 'g'); const q = p.r(44, 32, 66, 8, '#7a2d22', 3); g.setAttribute('transform', 'rotate(-17.4 78 60)'); q.parentNode.insertBefore(g, q); g.appendChild(q);
      [p.r(48, 40, 58, 14, '#f3e2bd'), p.r(46, 54, 62, 9, '#a5382b'), ...[0, 1, 2, 3].map(i => p.r(52 + i * 13.5, 41.5, 9, 11, '#3a5872')), p.c(60, 65, 3.6, '#222'), p.c(94, 65, 3.6, '#222')].forEach(e => g.appendChild(e));
    },
    ferry(p, o) { p.sun(126, 22, 10); p.skyline(); p.water(56); p.d('M28 62h104l-12 16H40z', o.f || '#d9622b'); p.r(44, 48, 72, 14, '#fff'); p.r(58, 38, 40, 10, '#fff'); for (let i = 0; i < 7; i++) p.r(48 + i * 9.6, 51, 6, 6, '#34607f'); p.r(74, 26, 9, 12, '#33414f'); p.d('M80 24q8-8 18-5t16-6', null, '#ffffffa0', 4); },
    bus(p, o) { M.towers(p, {}); p.r(28, 34, 104, 42, o.f || '#c0392b', 6); p.r(28, 53, 104, 3, '#fff'); for (let i = 0; i < 6; i++) { p.r(34 + i * 16, 39, 12, 10, '#ffe9a8'); if (i < 5) p.r(34 + i * 16, 59, 12, 9, '#ffe9a8'); } p.r(116, 58, 10, 18, '#26394d'); p.c(52, 77, 6.5, '#222'); p.c(108, 77, 6.5, '#222'); p.c(52, 77, 2.4, '#bbb'); p.c(108, 77, 2.4, '#bbb'); },
    monorail(p, o) { M.towers(p, { c: ['#5c6bc0', '#7986cb', '#3f51b5', '#9fa8da'] }); p.d('M0 50q80-14 160 0v6q-80-14-160 0z', '#dfe4ea'); [30, 130].forEach(x => p.r(x - 3, 48, 6, 30, '#c3cbd4')); p.d('M34 30h84q12 4 14 13q-50-8-100 0q-4-10 2-13z', '#ff6f61'); for (let i = 0; i < 6; i++) p.r(42 + i * 13, 32, 9, 6, '#fff4d0'); },
    pagoda(p, o) { p.skyline(); [[40, 112], [120, 112]].forEach(([x]) => p.r(x - 4, 34, 8, 42, '#c0392b')); p.d('M22 36q58-10 116 0l8-8q-66-10-132 0z', '#1f7a5a'); p.d('M50 22q30-6 60 0l8-8q-38-9-76 0z', '#1f7a5a'); p.r(56, 21, 48, 7, '#c0392b'); p.r(44, 36, 72, 7, '#e9b44c'); [30, 130].forEach(x => { p.d(`M${x} 36v6`, null, '#5b3a2e', 1); p.e(x, 47, 5, 6, '#e23b2e'); }); p.road(); },
    pyramid(p, o) { p.skyline(); p.d('M80-6L58 74h44z', '#f2efe8'); p.d('M80-6l4 80h18z', '#d5d0c4'); p.d('M66 50h28M64 58h32M70 38h20M73 26h14M62 66h36', null, '#8a96a3', 1.6); p.r(6, 44, 40, 30, '#b5533f'); p.win(6, 44, 40, 18, 4, 1); p.r(114, 40, 40, 34, '#4f9d8f'); p.win(114, 40, 40, 20, 4, 1); for (let k = 0; k < 8; k++) { p.r(6 + k * 5, 62, 5, 5, ['#1e8449', '#fff', '#c0392b', '#fff'][k % 4]); p.r(114 + k * 5, 62, 5, 5, ['#1e8449', '#fff', '#c0392b', '#fff'][k % 4]); } p.road(); },
    church(p, o) { p.d('M0 74V58q50-14 100-4t60-6v26z', p.far); p.r(40, 36, 80, 38, '#f7efe0'); p.d('M58 36q22-26 44 0z', '#f7efe0'); p.d('M36 36h88', null, '#b5553d', 3); [44, 116].forEach(x => { p.r(x - 8, 16, 16, 58, '#f7efe0'); p.d(`M${x - 9} 16q9-14 18 0z`, '#b5553d'); p.d(`M${x - 3} 32v-7a3 3 0 0 1 6 0v7z`, '#5a4636'); }); p.d('M72 74V56a8 8 0 0 1 16 0v18z', '#6b4636'); p.d('M80 24V12M76 16h8', null, '#5a4636', 1.8); p.road(); p.palm(16, 78, 44); p.palm(146, 78, 38); },
    lighthouse(p, o) { p.d('M80 22L160 6v26z', '#fff3b055'); p.d('M80 22L0 10v22z', '#fff3b055'); p.water(62, '#2b6a94'); p.d('M44 76q36-26 76 0v14H44z', '#6a6f78'); p.d('M71 66l4-38h10l4 38z', '#fff'); p.d('M73 50h14l1 8H72zM74.500 34h11l.8 8H73.600z', '#d8432f'); p.r(73, 18, 14, 10, '#ffe28a'); p.d('M71 18l9-8 9 8z', '#d8432f'); p.r(98, 58, 18, 12, '#f2e3cd'); p.d('M96 58l11-8 11 8z', '#b5553d'); },
    rain(p, o) { M.homes(p, {}); let d = ''; for (let i = 0; i < 26; i++) d += `M${(i * 37) % 160} ${(i * 23) % 66}l-3 8`; p.d(d, null, '#ffffffa0', 1.2); [[30, 82, 18], [84, 85, 22], [134, 81, 14]].forEach(([x, y, r]) => { p.e(x, y, r, 3.6, '#8fc4e0'); p.e(x, y, r * 0.5, 1.6, '#d9f0fa'); }); p.d('M66 66q12-18 24 0z', '#ffcf3f'); p.d('M78 66v14', null, '#444', 1.6); },
    rocket(p, o) { p.skyline(); p.floor('#6a6f8a'); p.d('M80 2q16 18 13 48H67Q64 20 80 2z', '#f4f6f8'); p.d('M80 2q9 9 11.500 18h-23Q71 11 80 2z', '#e0315a'); p.c(80, 31, 5.5, '#4fb3d9'); p.d('M67 40l-12 18h13zM93 40l12 18H92z', '#e0315a'); p.d('M71 50h18l-9 22z', '#ffb02e'); p.d('M75 50h10l-5 13z', '#fff3b0'); [58, 72, 88, 102].forEach((x, i) => p.c(x, 74, 8 + (i % 2) * 3, '#fff')); },
    comet(p, o) { for (let i = 0; i < 24; i++) p.c((i * 53) % 160, (i * 29) % 56, 0.6 + (i % 3) * 0.4, '#fff'); p.d('M112 16L20 44q46-14 96-20z', '#8fd3ff80'); p.d('M112 16L44 36q34-10 74-13z', '#d9f2ff'); p.c(114, 20, 7, '#fff'); p.d('M0 74V62h160v12z', p.far); M.homesSmall(p); },
    homesSmall(p) { for (let i = 0; i < 6; i++) { const x = 6 + i * 26; p.r(x, 60, 18, 16, HOUSES[i]); p.d(`M${x - 2} 60l11-9 11 9z`, '#4a3f66'); p.r(x + 6, 65, 6, 6, '#ffe28a'); } p.floor(); },
    crystals(p, o) { p.d('M0 74q80-18 160 0v16H0z', '#51487d'); [[40, 74, 12, 40, '#7fe0f0'], [62, 76, 15, 58, '#b69cf0'], [90, 76, 17, 66, '#8fd0ff'], [118, 74, 13, 46, '#f0a4dc'], [138, 74, 8, 26, '#7fe0f0'], [20, 76, 8, 24, '#f0a4dc']].forEach(([x, y, w, h, f]) => { p.d(`M${x - w} ${y}V${y - h + w}L${x} ${y - h}l${w} ${w}V${y}z`, f); p.d(`M${x} ${y}V${y - h}l${w} ${w}V${y}z`, '#ffffff40'); }); M.homesTiny(p); },
    homesTiny(p) { [30, 76, 122].forEach(x => { p.r(x, 74, 10, 8, '#fff4e0'); p.d(`M${x - 1.5} 74l6.500-6 6.500 6z`, '#b5553d'); }); },
    peak(p, o) { p.sun(122, 22, 11); p.d('M0 74L34 38l20 18L88 8l34 40 14-10 24 36z', '#8d7f9c'); p.d('M88 8L68 36l12-4 7 8 8-7 12 5z', '#ffd35a'); p.d('M34 38l-9 10 8-2 6 4 5-4z', '#ffd35a'); p.floor('#5b9a5f'); p.d('M20 90q50-14 60-30t10-30', null, '#e8d6a8', 2.6); p.flag(88, 10, '#e0315a'); M.homesTiny(p); },
    cottages(p, o) { p.d('M0 66q40-18 80-6t80-6v36H0z', '#7fb36a'); [[14, '#f7ead2'], [60, '#eec9a8'], [108, '#f4e8d4']].forEach(([x, f], i) => { p.r(x, 46, 36, 26, f); p.d(`M${x - 5} 48q23-34 46 0z`, '#a77b4a'); p.r(x + 5, 53, 9, 9, '#8fc4e0'); p.d(`M${x + 21} 72V60a4.500 4.500 0 0 1 9 0v12z`, '#5a7f4f'); }); p.d('M0 84q80-14 160 0v6H0z', '#cbbfae'); for (let i = 0; i < 22; i++) p.e(4 + i * 7.4, 85 - 4 * Math.sin(i / 21 * Math.PI) + (i % 2) * 3, 3, 1.7, i % 3 ? '#a89a88' : '#e6dccd'); },
    harbour(p, o) { M.homesRow(p); p.water(62); [[34, 74], [82, 78], [128, 73]].forEach(([x, y]) => M.sail(p, x, y)); p.r(0, 60, 160, 4, '#8a6a4c'); },
    homesRow(p) { for (let i = 0; i < 6; i++) { const x = 2 + i * 26.5, h = 26 + (i * 5) % 11; p.r(x, 62 - h, 25, h, HOUSES[i]); p.d(`M${x - 1} ${62 - h}l13.500-9 13.500 9z`, '#7a4a3a'); p.win(x, 62 - h, 25, h - 4, 2, 2); } },
    mall(p, o) { p.skyline(); p.d('M10 74V34q70-20 140 0v40z', '#cfe3ee'); let d = ''; for (let i = 1; i < 10; i++) d += `M${10 + i * 14} 74V${n1(34 - 10 * (1 - ((i * 14 - 70) / 70) ** 2))}`; p.d(d, null, '#8fb0c2', 1); p.r(10, 50, 140, 3, '#8fb0c2'); p.r(58, 28, 44, 12, o.a || '#e0315a', 2); p.d('M66 34h28', null, '#fff', 3); p.r(66, 58, 28, 16, '#33465a'); p.r(68, 60, 11, 14, p.light); p.r(81, 60, 11, 14, p.light); p.road(); [22, 138].forEach(x => p.tree(x, 76, 1)); },
    huts(p, o) { p.skyline(); p.floor('#c9a06a'); for (let i = 0; i < 4; i++) { const x = 4 + i * 39; p.r(x + 3, 50, 28, 26, ['#c9683f', '#dba04a', '#b5533f', '#c98a4a'][i]); p.d(`M${x - 2} 52l19-20 19 20z`, '#a8814a'); p.d(`M${x + 5} 46l12-10M${x + 11} 48l10-9M${x + 27} 47l-8-9`, null, '#7d5c30', 1.2); p.r(x + 12, 58, 11, 18, '#4a2f24'); for (let k = 0; k < 4; k++) p.d(`M${x + 5 + k * 7} 54l3-3 3 3-3 3z`, '#fff5d6'); } },
    stacks(p, o) { M.stalls(p, { c: ['#7d5ba6', '#b5533f', '#4f7f8f', '#a8813a'], goods: ['#d9b36a', '#b98a4a', '#e6d3a0', '#9c6b3a'] }); [[20, 56], [62, 54], [100, 56], [138, 54]].forEach(([x, y], i) => { if (i % 2) { p.c(x, y, 5, '#e6b84a'); p.c(x, y, 3.2, '#fff8df'); p.d(`M${x} ${y}v-2.4M${x} ${y}h1.8`, null, '#333', 0.9); } else { p.d(`M${x - 3} ${y + 6}l2-9h2l2 9z`, '#e6b84a'); p.d(`M${x - 6} ${y - 3}q6-9 12 0z`, '#4fa39a'); } }); },
  };

  // ---------- which picture each street gets, in the order the streets go around the board ----------
  const CITY = {
    nyc: {
      streets: [['shops', 'day'], ['viaduct', 'dusk', { a: '#cfd6dc', b: '#d35400' }], ['bridge', 'day', { f: '#4f79a8', boat: 1 }], ['brown', 'day', { bike: 1 }], ['shops', 'dusk', { c: ['#8d6e63', '#5d8aa8', '#a1887f', '#607d8b'] }], ['viaduct', 'day', { a: '#e3e8ec', b: '#8e44ad', k: 2 }], ['shops', 'night', { lanterns: 1 }], ['brown', 'dusk', { fire: 1 }],
        ['clock', 'dawn', { f: '#b8674c', roof: '#7a3b2a' }], ['cafe', 'dusk', { f: '#a5533f' }], ['marquee', 'night'], ['tower', 'dusk', { f: '#bfc6cc', arc: 1 }], ['columns', 'day', { flag: '#c0392b' }], ['towers', 'night', { screens: 1 }], ['towers', 'day', { trees: 1, c: ['#8a97a5', '#5f7387', '#a9b4bf', '#6d7f91'] }], ['tower', 'dawn', { park: 1 }]],
      lines: [['metro', 'day', { a: '#2864b0' }], ['viaduct', 'dusk', { b: '#8e44ad', k: 3 }], ['metro', 'day', { a: '#8b9299' }], ['bridge', 'dusk', { f: '#a8794f' }]],
    },
    sf: {
      streets: [['homes', 'mist'], ['tram', 'mist', { sea: 1, f: '#b03a2e' }], ['shops', 'mist', { c: ['#a7c7b7', '#e8c39e', '#9fb8d0', '#e6a5a5'] }], ['beach', 'mist', { w: '#6fa6b8' }], ['homes', 'dusk', { c: ['#e0315a', '#f5a623', '#3fa35b', '#3b7dd8', '#8347a8'] }], ['homes', 'day', { hill: 1 }], ['church', 'hot'], ['cafe', 'day', { f: '#2f8f83', a: '#e0503f', u: '#e0315a' }],
        ['marquee', 'dusk', { rainbow: 1, f: '#7a4a3a' }], ['pagoda', 'dusk'], ['pyramid', 'day'], ['marquee', 'night', { f: '#1f3a5f', a: '#f0a030' }], ['clock', 'dawn', { f: '#e6ddca', roof: '#8b98a8', sea: 1 }], ['pier', 'day', { bridge: 1 }], ['cable', 'day'], ['winding', 'day']],
      lines: [['tram', 'mist', { f: '#7f8c8d' }], ['tram', 'day', { f: '#2e7d5b' }], ['cable', 'dusk'], ['metro', 'day', { a: '#2f9bd6' }]],
    },
    delhi: {
      streets: [['shops', 'night', { c: ['#c0563f', '#4f86a8', '#b98a2f', '#6d5ba0'] }], ['stacks', 'hot'], ['shops', 'hot', { bunting: 1 }], ['fort', 'dawn'], ['stalls', 'day'], ['clothes', 'hot'], ['mall', 'dusk', { a: '#d35400' }], ['huts', 'day'],
        ['ruins', 'dusk'], ['minar', 'dawn'], ['mall', 'day', { a: '#1f7a5a' }], ['hill', 'day'], ['arch', 'hot'], ['cafe', 'dusk', { f: '#6d5ba0', a: '#b98a2f' }], ['columns', 'day', { ring: 1 }], ['trees', 'day', { dome: '#1e88e5' }]],
      lines: [['metro', 'day', { a: '#f2c200' }], ['viaduct', 'hot', { a: '#dfe6ec', b: '#2471c8', k: 1 }], ['viaduct', 'dawn', { a: '#eef0f2', b: '#e573a8', k: 4 }], ['train', 'dusk', { a: '#e67e22', f: '#f4f6f8' }]],
    },
    mumbai: {
      streets: [['train', 'hot', { a: '#7b3fa0', f: '#f0e9f5' }], ['stacks', 'dusk'], ['clock', 'hot', { f: '#c99a6a', roof: '#a5442e' }], ['stalls', 'dawn', { goods: ['#ff9f1c', '#ffd23f', '#e2483d', '#ff7aa8'] }], ['viaduct', 'dusk', { a: '#e3e8ec', b: '#2471a3', k: 5 }], ['towers', 'dawn', { lake: 1 }], ['beach', 'day', { boats: 1 }], ['beach', 'dusk'],
        ['homes', 'dawn', { c: ['#e8c39e', '#a7c7b7', '#e6a5a5', '#9fb8d0', '#f0dc9a'], hill: 1 }], ['clothes', 'dusk'], ['arch', 'dawn', { f: '#c9a06a', turrets: 1, sea: 1 }], ['clock', 'dusk', { f: '#b59a7a', gothic: 1 }], ['stay', 'dusk'], ['bay', 'night'], ['hill', 'dawn'], ['hill', 'dusk', { tall: 1, sea: 1 }]],
      lines: [['train', 'day', { a: '#b03a6e', f: '#f3e6ec' }], ['train', 'dawn', { a: '#8c6d1f', f: '#efe8d2' }], ['train', 'mist', { a: '#1b7f8c', f: '#e2f0f1' }], ['viaduct', 'day', { b: '#1e88e5', k: 2 }]],
    },
    town: {
      streets: [['cottages', 'day'], ['rain', 'mist'], ['trees', 'dawn', { leaf: ['#d9622b', '#e8a02e', '#c0392b'] }], ['trees', 'day', { birch: 1 }], ['harbour', 'day'], ['lighthouse', 'night'], ['stalls', 'day'], ['cafe', 'dawn', { sign: 'bread', f: '#d9a066', a: '#b5533f' }],
        ['rocket', 'dusk'], ['comet', 'night'], ['beach', 'dusk', { w: '#8b5a9c' }], ['beach', 'hot'], ['crystals', 'dusk'], ['bay', 'dusk', { gem: 1 }], ['tower', 'night', { f: '#7f8fd0' }], ['peak', 'dawn']],
      lines: [['tram', 'day', { f: '#2f7d6b' }], ['ferry', 'dawn'], ['monorail', 'day'], ['bus', 'night', { f: '#3b5bb5' }]],
    },
  };

  let seq = 0;
  function draw(city, n, line) {
    const c = CITY[city] || CITY.town, [kind, sky, o] = (line ? c.lines : c.streets)[n] || ['shops', 'day'];
    const svg = document.createElementNS(NS, 'svg'), id = 'sky' + (++seq);
    svg.setAttribute('viewBox', '0 0 160 90'); svg.setAttribute('preserveAspectRatio', 'xMidYMid slice'); svg.setAttribute('class', 'street'); svg.setAttribute('aria-hidden', 'true');
    const g = document.createElementNS(NS, 'linearGradient'); g.setAttribute('id', id); g.setAttribute('x2', '0'); g.setAttribute('y2', '1');
    SKY[sky].slice(0, 2).forEach((f, i) => { const s = document.createElementNS(NS, 'stop'); s.setAttribute('offset', i); s.setAttribute('stop-color', f); g.appendChild(s); });
    svg.appendChild(g);
    const p = pen(svg, sky); p.r(0, 0, 160, 90, `url(#${id})`);
    if (sky === 'night') for (let i = 0; i < 14; i++) p.c((i * 47 + 9) % 160, (i * 17) % 34, 0.7, '#fff');
    else if (sky === 'dusk' || sky === 'dawn') p.sun(130, 26, 9);
    else if (sky === 'day') { p.e(28, 14, 12, 4, '#ffffffc0'); p.e(38, 11, 9, 4, '#ffffffc0'); p.e(134, 18, 11, 3.6, '#ffffffc0'); }
    M[kind](p, o || {});
    return svg;
  }
  window.PNStreets = { draw, CITY, kinds: Object.keys(M) };
})();
