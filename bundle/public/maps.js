// The maps of Low Tide (the empty sea floor) and Global Order (the world). Our own drawings, as SVG.
window.PNMaps = (() => {
  const NS = 'http://www.w3.org/2000/svg', odd = (n) => { const x = Math.sin(n * 91.7 + 3.1) * 43758.5; return x - Math.floor(x); }; let ids = 0;
  const S = (tag, at, text) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(at || {})) if (v != null) { if (k === 'style') e.style.cssText = v; else e.setAttribute(k, v); } if (text != null) e.textContent = text; return e; };
  const hex = (x, y, r) => Array.from({ length: 6 }, (_, k) => { const a = Math.PI / 180 * (60 * k - 90); return `${(x + r * Math.cos(a)).toFixed(3)},${(y + r * Math.sin(a)).toFixed(3)}`; }).join(' ');
  const FLOOR = { kelp: ['#7c9a4e', '#4f7038'], scrap: ['#a88f7a', '#735c50'], wood: ['#d0a46a', '#9b7240'], salt: ['#efe9dd', '#c0b8ac'], home: ['#6d7486', '#444a5a'], plug: ['#3b3f5c', '#171a2c'] };
  // what lies on a hex, drawn around its middle and kept clear of the crew in the lower half
  function litter(t, x, y, n) {
    const g = S('g', { transform: `translate(${x} ${y})` }), put = (tag, at) => g.appendChild(S(tag, at)), r = (k) => odd(n * 17 + k);
    if (t === 'kelp') for (let i = 0; i < 7; i++) { const a = -0.62 + i * 0.2, h = 0.3 + r(i) * 0.3, b = -0.12 + r(i + 9) * 0.16; put('path', { d: `M${a} ${b}q${-0.09} ${-h / 2} 0 ${-h / 2}t0 ${-h / 2}`, class: 'sway', style: `animation-delay:${-r(i) * 4}s;transform-origin:${a}px ${b}px`, fill: 'none', stroke: i % 2 ? '#2f5a2c' : '#3f7a35', 'stroke-width': 0.075, 'stroke-linecap': 'round' }); }
    if (t === 'scrap') { put('path', { d: 'M-.55 -.05l.12-.42.5-.08.42.2.1.32z', fill: '#5d5552', stroke: '#3a3432', 'stroke-width': 0.03 }); put('path', { d: 'M-.4 -.44l.12.34M.02 -.54l.06.42', stroke: '#8d8078', 'stroke-width': 0.04 }); put('circle', { cx: 0.36, cy: -0.42, r: 0.16, fill: 'none', stroke: '#b56a3c', 'stroke-width': 0.09, 'stroke-dasharray': '.085 .04' }); put('circle', { cx: 0.36, cy: -0.42, r: 0.09, fill: 'none', stroke: '#b56a3c', 'stroke-width': 0.05 }); }
    if (t === 'wood') for (let i = 0; i < 4; i++) { const w = 0.62 + r(i) * 0.3; put('rect', { x: -0.45 + r(i + 4) * 0.12, y: -0.58 + i * 0.13, width: w, height: 0.1, rx: 0.05, fill: ['#7a5230', '#8f6238', '#6b4527', '#98693d'][i], transform: `rotate(${(r(i + 7) - 0.5) * 26} 0 ${-0.4 + i * 0.1})` }); }
    if (t === 'salt') for (let i = 0; i < 5; i++) { const a = -0.45 + i * 0.22, h = 0.18 + r(i) * 0.26; put('path', { d: `M${a - 0.1} -.12l.05 ${-h} .06 -.08 .07 .1 .04 ${h - 0.02}z`, fill: i % 2 ? '#fff' : '#d9e6ee', stroke: '#a9b8c4', 'stroke-width': 0.02 }); }
    if (t === 'plug') { for (let i = 4; i; i--) put('ellipse', { cx: 0, cy: -0.05, rx: 0.17 * i, ry: 0.13 * i, fill: ['#05060d', '#12152a', '#232845', '#363d63'][i - 1], stroke: '#6f79a8', 'stroke-width': 0.02 }); put('path', { d: 'M.1 -.12q.5 -.5 .52 .1', fill: 'none', stroke: '#c9b27a', 'stroke-width': 0.05, 'stroke-dasharray': '.05 .03' }); }
    if (t === 'home') { put('path', { d: 'M-.66 .3l.1-.5.3-.3.26.12.24-.2.3.36.12.52z', fill: '#8b93a6', stroke: '#3a4050', 'stroke-width': 0.03 }); put('path', { d: 'M-.26 -.5l.06.4-.2.3M.24 -.58l-.04.42.16.3', fill: 'none', stroke: '#5d6578', 'stroke-width': 0.03 }); }
    return g;
  }
  const crab = (x, y, k, c) => { const g = S('g', { transform: `translate(${x} ${y}) scale(${k})`, class: 'crabby' }), p = (d, at) => g.appendChild(S('path', Object.assign({ d, fill: 'none', stroke: '#1a1420', 'stroke-width': 0.07, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, at)));
    p('M-.3 .1l-.22 .02-.08 .16M-.26 .2l-.16 .1-.02 .14M.3 .1l.22 .02 .08 .16M.26 .2l.16 .1 .02 .14M-.28 -.02l-.2 -.14M.28 -.02l.2 -.14'); p('M-.5 -.14a.13 .13 0 1 1 .16 -.16l-.12 .04z', { fill: c, 'stroke-width': 0.05 }); p('M.5 -.14a.13 .13 0 1 0 -.16 -.16l.12 .04z', { fill: c, 'stroke-width': 0.05 }); p('M-.36 .06q.02 -.24 .36 -.24t.36 .24q-.04 .24 -.36 .24t-.36 -.24z', { fill: c, 'stroke-width': 0.055 }); p('M-.1 -.17v-.1M.1 -.17v-.1'); for (const e of [-0.1, 0.1]) { g.appendChild(S('circle', { cx: e, cy: -0.3, r: 0.065, fill: '#fff', stroke: '#1a1420', 'stroke-width': 0.03 })); g.appendChild(S('circle', { cx: e, cy: -0.29, r: 0.028, fill: '#1a1420' })); } return g; };
  const person = (x, y, c) => { const g = S('g', { transform: `translate(${x} ${y})` }); g.appendChild(S('path', { d: 'M-.15 .24v-.13q0-.17 .15-.17t.15 .17v.13z', fill: c, stroke: '#1a1420', 'stroke-width': 0.045 })); g.appendChild(S('circle', { cx: 0, cy: -0.12, r: 0.095, fill: '#f3cfa6', stroke: '#1a1420', 'stroke-width': 0.04 })); g.appendChild(S('path', { d: 'M-.15 -.14h.3l-.07-.1h-.16z', fill: c, stroke: '#1a1420', 'stroke-width': 0.035 })); return g; };

  function seabed(c, act) {
    const id = 'sb' + (++ids), svg = S('svg', { class: 'seabed', viewBox: '-6.35 -5.75 12.7 11.5', role: 'img', 'aria-label': 'Map of the sea floor' }), defs = svg.appendChild(S('defs'));
    for (const [k, [a, b]] of Object.entries(FLOOR)) { const g = defs.appendChild(S('radialGradient', { id: `${id}${k}`, cx: 0.4, cy: 0.3, r: 0.85 })); g.appendChild(S('stop', { offset: 0, 'stop-color': a })); g.appendChild(S('stop', { offset: 1, 'stop-color': b })); }
    const sea = defs.appendChild(S('radialGradient', { id: id + 'sea', gradientUnits: 'userSpaceOnUse', cx: 0, cy: 0, r: 7 })); sea.appendChild(S('stop', { offset: 0.45, 'stop-color': '#2f8fb0' })); sea.appendChild(S('stop', { offset: 1, 'stop-color': '#12405f' }));
    svg.appendChild(S('rect', { x: -6.35, y: -5.75, width: 12.7, height: 11.5, rx: 0.5, fill: `url(#${id}sea)` }));
    for (let i = 0; i < 16; i++) svg.appendChild(S('path', { d: `M${-6 + odd(i) * 11.4} ${-5.4 + odd(i + 40) * 10.8}q.16 -.12 .32 0t.32 0`, class: 'ripple', style: `animation-delay:${-odd(i + 9) * 5}s` }));
    c.tiles.filter(t => !t.wet).forEach(t => svg.appendChild(S('polygon', { points: hex(t.x, t.y + 0.16, 1.0), fill: '#2a2320' })));
    c.tiles.forEach((t, i) => {
      const g = svg.appendChild(S('g', { class: 'sbt' + (t.wet ? ' wet' : '') + (t.lit ? ' lit' : '') + (t.sel ? ' sel' : '') + (t.act ? ' tap' : '') }));
      if (t.wet) { g.appendChild(S('polygon', { points: hex(t.x, t.y, 0.95), class: 'sbw' })); for (const k of [0, 1]) g.appendChild(S('path', { d: `M${t.x - 0.4 + k * 0.2} ${t.y - 0.15 + k * 0.35}q.14 -.12 .28 0t.28 0`, class: 'ripple', style: `animation-delay:${-odd(i + k) * 5}s` })); }
      else {
        g.appendChild(S('polygon', { points: hex(t.x, t.y, 0.985), fill: `url(#${id}${t.g})` })); g.appendChild(litter(t.g, t.x, t.y + (t.g === 'plug' ? 0 : -0.14), i));
        if (t.c) g.appendChild(S('polygon', { points: hex(t.x, t.y, 0.9), fill: t.c, 'fill-opacity': 0.2, stroke: t.c, 'stroke-width': 0.07 }));
        if (t.home) { g.appendChild(S('path', { d: `M${t.x} ${t.y - 0.42}v-.52`, stroke: '#e9dcc4', 'stroke-width': 0.05 })); g.appendChild(S('path', { d: `M${t.x} ${t.y - 0.94}l.42 .14-.42 .15z`, fill: t.home, stroke: '#1a1420', 'stroke-width': 0.03 })); }
        if (t.icon) g.appendChild(S('text', { x: t.x + 0.56, y: t.y - 0.4, class: 'sbi' }, t.icon));
        if (t.chest) { g.appendChild(S('circle', { cx: t.x, cy: t.y + 0.36, r: 0.3, fill: '#ffd86b', opacity: 0.35 })); g.appendChild(S('text', { x: t.x, y: t.y + 0.38, class: 'sbc' }, '🎁')); }
        if (t.camp) { const x = t.x - 0.58, y = t.y + 0.24; g.appendChild(S('path', { d: `M${x - 0.24} ${y + 0.16}l.24-.42 .24 .42z`, fill: t.camp, stroke: '#1a1420', 'stroke-width': 0.045, 'stroke-linejoin': 'round' })); g.appendChild(S('path', { d: `M${x - 0.07} ${y + 0.16}l.07-.2 .07 .2z`, fill: '#1a1420' })); }
        const n = t.men, k = t.crabs, mid = t.camp ? 0.12 : 0;
        const badge = (x, y, v) => { if (v < 2) return; g.appendChild(S('circle', { cx: x, cy: y, r: 0.15, fill: '#14101c', stroke: '#fff', 'stroke-width': 0.03 })); g.appendChild(S('text', { x, y: y + 0.01, class: 'sbn' }, v)); };
        if (k) { const x = t.x + mid - (n ? 0.2 : 0), y = t.y + 0.36; g.appendChild(crab(x, y, n ? 0.78 : 1, t.c)); badge(x + 0.02, y + 0.31, k); }
        if (n) { const x = t.x + mid + (k ? 0.42 : 0), y = t.y + 0.38, m = k ? 1 : Math.min(n, 3); for (let j = 0; j < m; j++) g.appendChild(person(x + (j - (m - 1) / 2) * 0.32, y, t.c)); if (n > m) badge(x + (m - 1) * 0.16 + 0.17, y - 0.12, n); }
        if (t.soon) g.appendChild(S('polygon', { points: hex(t.x, t.y, 0.86), class: 'sbs' }));
      }
      if (t.lit || t.sel) g.appendChild(S('polygon', { points: hex(t.x, t.y, 0.9), class: t.sel ? 'sbsel' : 'sbl' }));
      if (t.act) { g.setAttribute('role', 'button'); g.setAttribute('tabindex', '0'); g.setAttribute('aria-label', `Hex ${i + 1}`); g.onclick = () => act(t.act); g.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); act(t.act); } }; }
    });
    return svg;
  }

  // rough coasts as longitude, latitude: simple shapes, just enough to know where you are
  const LAND = [
    [-166, 66, -140, 70, -110, 69, -92, 72, -82, 66, -95, 59, -80, 52, -77, 61, -64, 58, -56, 51, -66, 45, -75, 38, -81, 30, -81, 25, -86, 30, -97, 27, -96, 19, -88, 21, -87, 15, -82, 9, -78, 8, -84, 11, -95, 15, -105, 20, -112, 29, -124, 40, -125, 49, -135, 58, -152, 59, -164, 60],
    [-73, 78, -40, 82, -20, 76, -24, 69, -43, 60, -53, 66], [-78, 8, -62, 11, -50, 1, -35, -6, -40, -20, -48, -27, -58, -38, -66, -46, -70, -54, -75, -48, -71, -28, -71, -18, -81, -5],
    [-10, 36, -9, 43, -2, 44, 2, 50, 8, 54, 11, 57, 5, 60, 14, 68, 28, 71, 42, 67, 68, 69, 100, 77, 140, 72, 178, 68, 172, 61, 160, 60, 157, 52, 150, 59, 138, 54, 141, 47, 128, 40, 127, 35, 122, 39, 121, 30, 110, 21, 107, 16, 109, 11, 103, 11, 104, 2, 98, 9, 94, 17, 87, 21, 80, 13, 77, 8, 72, 20, 61, 25, 51, 28, 57, 24, 59, 21, 52, 16, 43, 13, 35, 28, 35, 36, 27, 37, 23, 37, 18, 41, 13, 45, 17, 39, 8, 44, 0, 40, -5, 36],
    [-6, 35, 10, 37, 20, 32, 32, 31, 37, 20, 43, 11, 51, 11, 41, -2, 40, -15, 33, -26, 26, -34, 18, -34, 12, -17, 9, -1, 9, 4, -4, 5, -13, 8, -17, 15, -13, 27], [44, -25, 50, -15, 47, -25], [114, -22, 122, -18, 131, -12, 136, -12, 142, -11, 146, -19, 153, -27, 149, -38, 138, -35, 129, -32, 115, -34],
    [96, 5, 104, -4, 106, -6, 101, 0], [109, 1, 117, 6, 118, 0, 114, -4, 110, -2], [131, -1, 141, -3, 150, -10, 141, -9], [-5, 50, 1, 51, -1, 55, -3, 58, -6, 56], [131, 32, 140, 36, 142, 43, 137, 37], [167, -46, 173, -41, 177, -38, 172, -44], [120, 17, 124, 11, 126, 7, 121, 13], [-84, 22, -75, 20, -80, 23],
  ];
  const X = (lon) => (lon + 175) * 1.02, Y = (lat) => (80 - lat) * 1.36, SPOT = [[66, 74], [58, 130], [151, 113], [228, 143], [209, 72], [264, 32], [289, 100], [324, 146]];
  function world(c) {
    const id = 'wd' + (++ids), svg = S('svg', { class: 'world', viewBox: '0 0 362 184', role: 'img', 'aria-label': 'World map' }), defs = svg.appendChild(S('defs')), g = defs.appendChild(S('linearGradient', { id, x2: 0, y2: 1 }));
    g.appendChild(S('stop', { offset: 0, 'stop-color': '#1b3556' })); g.appendChild(S('stop', { offset: 1, 'stop-color': '#10223a' })); svg.appendChild(S('rect', { width: 362, height: 184, rx: 8, fill: `url(#${id})` }));
    for (let i = 1; i < 9; i++) svg.appendChild(S('path', { d: `M${i * 40} 0V184`, class: 'wgrid' })); for (let i = 1; i < 5; i++) svg.appendChild(S('path', { d: `M0 ${i * 37}H362`, class: 'wgrid' }));
    for (const l of LAND) { let d = ''; for (let i = 0; i < l.length; i += 2) d += `${i ? 'L' : 'M'}${X(l[i]).toFixed(1)} ${Y(l[i + 1]).toFixed(1)}`; svg.appendChild(S('path', { d: d + 'Z', class: 'wland' })); }
    c.items.forEach((r, i) => { const [x, y] = SPOT[i], px = X(r.lon), py = Y(r.lat); svg.appendChild(S('path', { d: `M${px} ${py}L${x} ${y}`, class: 'wlead' })); svg.appendChild(S('circle', { cx: px, cy: py, r: r.now ? 3.4 : 2.2, class: 'wdot' + (r.now ? ' now' : '') })); });
    const top = S('g');                                // the tags go over every box
    c.items.forEach((r, i) => {
      const [x, y] = SPOT[i], W = 70, H = 32, L = x - W / 2, T = y - H / 2, b = svg.appendChild(S('g', { class: 'wreg' + (r.now ? ' now' : '') }));
      b.appendChild(S('rect', { x: L, y: T, width: W, height: H, rx: 5, class: 'wbox' })); b.appendChild(S('text', { x: L + 4, y: T + 9.4, class: 'wname' }, r.name)); b.appendChild(S('text', { x: L + W - 6.5, y: T + 9.6, class: 'wneed' }, r.icon));
      const n = r.v.length, step = Math.min(13, (W - 6) / Math.max(1, n)); r.v.forEach((v, k) => { const cx = L + 3 + step / 2 + k * step; b.appendChild(S('rect', { x: cx - step / 2 + 0.6, y: T + 14, width: step - 1.2, height: 14.5, rx: 2.4, fill: v.c, 'fill-opacity': k ? 0.42 : 0.8, stroke: v.c, 'stroke-width': 0.6 })); b.appendChild(S('text', { x: cx, y: T + 18.4, class: 'wflag' }, v.f)); b.appendChild(S('text', { x: cx, y: T + 25.2, class: 'wnum' }, v.built ? `${v.n}▪` : v.n)); });
      if (!n) b.appendChild(S('text', { x: L + 4, y: T + 23, class: 'wnone' }, 'nobody yet'));
      if (r.tag) { const w = r.tag.length * 3.5 + 7, b = top.appendChild(S('g', { class: 'wreg' + (r.now ? ' now' : '') })); b.appendChild(S('rect', { x: L + W - w, y: T - 6, width: w, height: 8.4, rx: 4.2, class: 'wtag' })); b.appendChild(S('text', { x: L + W - w / 2, y: T, class: 'wtagt' }, r.tag)); }
      r.hits.forEach((h, k) => { const cx = L + 6 + k * 11, m = top.appendChild(S('g', { class: 'whit' + (h.bad ? ' bad' : '') })); m.appendChild(S('circle', { cx, cy: T + H + 4, r: 5.2, fill: h.c, stroke: '#fff', 'stroke-width': 0.8 })); m.appendChild(S('text', { x: cx, y: T + H + 4.3 }, h.icon)); if (h.bad) m.appendChild(S('path', { d: `M${cx - 3.6} ${T + H + 0.4}l7.2 7.2`, stroke: '#e5203a', 'stroke-width': 1.5 })); });
    });
    svg.appendChild(top); return svg;
  }
  // Narrow Straits: the same world, with the six straits, everyone's country and the way their imports come
  const BOX = [[56, 128], [176, 100], [164, 17], [240, 122], [304, 148], [328, 112]];
  function straits(c) {
    const id = 'st' + (++ids), svg = S('svg', { class: 'world', viewBox: '0 0 362 184', role: 'img', 'aria-label': 'World map with six chokepoints' }), g = svg.appendChild(S('defs')).appendChild(S('linearGradient', { id, x2: 0, y2: 1 })), at = (o) => [X(o.lon), Y(o.lat)], put = (tag, a, text) => svg.appendChild(S(tag, a, text));
    g.appendChild(S('stop', { offset: 0, 'stop-color': '#17415a' })); g.appendChild(S('stop', { offset: 1, 'stop-color': '#0d2334' })); put('rect', { width: 362, height: 184, rx: 8, fill: `url(#${id})` });
    for (let i = 1; i < 9; i++) put('path', { d: `M${i * 40} 0V184`, class: 'wgrid' }); for (let i = 1; i < 5; i++) put('path', { d: `M0 ${i * 37}H362`, class: 'wgrid' });
    for (const l of LAND) { let d = ''; for (let i = 0; i < l.length; i += 2) d += `${i ? 'L' : 'M'}${X(l[i]).toFixed(1)} ${Y(l[i + 1]).toFixed(1)}`; put('path', { d: d + 'Z', class: 'wland' }); }
    c.homes.forEach((h, k) => h.via.forEach(v => { const [a, b] = at(h), [x, y] = at(c.items[v]), bend = (k % 2 ? 1 : -1) * (7 + k * 2); put('path', { d: `M${a} ${b}Q${(a + x) / 2 + bend * 0.4} ${(b + y) / 2 - Math.abs(bend)} ${x} ${y}`, stroke: h.c, class: 'sroute' + (c.items[v].shut ? ' cut' : '') }); }));
    c.items.forEach((r, i) => { const [x, y] = at(r); put('path', { d: `M${x} ${y}L${BOX[i][0]} ${BOX[i][1]}`, class: 'wlead' }); });
    c.homes.forEach(h => { const [x, y] = at(h); put('circle', { cx: x, cy: y, r: 6.2, fill: h.c, stroke: '#fff', 'stroke-width': 0.8 }); put('text', { x, y: y + 0.4, class: 'sflag' }, h.f); });
    c.items.forEach((r, i) => {
      const [px, py] = at(r), [x, y] = BOX[i], W = 64, H = 28, L = x - W / 2, T = y - H / 2, b = put('g', { class: 'sport' + (r.shut ? ' shut' : '') }), add = (tag, a, text) => b.appendChild(S(tag, a, text));
      add('circle', { cx: px, cy: py, r: 3.2, class: 'sdot', fill: r.shut ? '#ff4757' : r.own || '#fff' }); add('rect', { x: L, y: T, width: W, height: H, rx: 5, class: 'wbox', stroke: r.own || undefined, 'stroke-width': r.own ? 1.6 : undefined, style: r.own ? `stroke:${r.own}` : undefined }); add('text', { x: L + 4, y: T + 9, class: 'wname' }, r.name);
      const step = Math.min(14, (W - 6) / Math.max(1, r.v.length)); r.v.forEach((v, k) => { const cx = L + 3 + step / 2 + k * step; add('rect', { x: cx - step / 2 + 0.6, y: T + 12.5, width: step - 1.2, height: 13, rx: 2.4, fill: v.c, 'fill-opacity': k || !r.own ? 0.42 : 0.85 }); add('text', { x: cx, y: T + 16.4, class: 'wflag' }, v.f); add('text', { x: cx, y: T + 22.6, class: 'wnum' }, `${v.n}`); });
      if (!r.v.length) add('text', { x: L + 4, y: T + 21, class: 'wnone' }, 'no ships'); const t = r.shut || r.soon; if (t) { const w = t.length * 3.7 + 7; add('rect', { x: L + W - w + 3, y: T - 5, width: w, height: 8.6, rx: 4.3, fill: r.shut ? '#e5203a' : '#b86a00' }); add('text', { x: L + W - w / 2 + 3, y: T + 1, class: 'stag' }, t); }
    });
    return svg;
  }
  return { seabed, world, straits };
})();
