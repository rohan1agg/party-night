// Mahjong tiles, the table on the TV and the hand on the phones. Everything is drawn here: no pictures to load.
(() => {
  const NS = 'http://www.w3.org/2000/svg', el = (t, c, text) => { const e = document.createElement(t); if (c) e.className = c; if (text != null) e.textContent = text; return e; };
  const put = (svg, t, at, text) => { const e = document.createElementNS(NS, t); for (const [k, v] of Object.entries(at)) e.setAttribute(k, v); if (text != null) e.textContent = text; svg.appendChild(e); return e; };
  const RED = '#c3272f', GREEN = '#1d7a46', BLUE = '#1f4f9c', INK = '#23262d';
  const NUM = '一二三四五六七八九', WIND = [['東', 'E'], ['南', 'S'], ['西', 'W'], ['北', 'N']];
  const L = 18, M = 30, R = 42;                          // three columns
  const DOTS = [[[M, 42]], [[M, 24], [M, 60]], [[L, 22], [M, 42], [R, 62]], [[L, 24], [R, 24], [L, 60], [R, 60]], [[L, 22], [R, 22], [M, 42], [L, 62], [R, 62]], [[L, 21], [R, 21], [L, 44], [R, 44], [L, 63], [R, 63]],
    [[L, 17], [M, 24], [R, 31], [L, 47], [R, 47], [L, 65], [R, 65]], [[L, 16], [R, 16], [L, 33], [R, 33], [L, 50], [R, 50], [L, 67], [R, 67]], [[L, 21], [M, 21], [R, 21], [L, 42], [M, 42], [R, 42], [L, 63], [M, 63], [R, 63]]];
  const STICKS = [null, [[M, 24], [M, 60]], [[M, 24], [L, 60], [R, 60]], DOTS[3], [[L, 24], [R, 24], [M, 42], [L, 60], [R, 60]], [[L, 24], [M, 24], [R, 24], [L, 60], [M, 60], [R, 60]],
    [[M, 18], [L, 42], [M, 42], [R, 42], [L, 65], [M, 65], [R, 65]], [[L, 18], [M, 18], [R, 18], [L, 42], [R, 42], [L, 65], [M, 65], [R, 65]], DOTS[8]];
  const SUIT = ['characters', 'dots', 'bamboo'], say = (t) => (t < 27 ? `${t % 9 + 1} of ${SUIT[Math.floor(t / 9)]}` : t < 31 ? ['East', 'South', 'West', 'North'][t - 27] + ' wind' : ['Red', 'Green', 'White'][t - 31] + ' dragon');

  function face(svg, t) {
    const n = t % 9, corner = (s, c) => put(svg, 'text', { x: 6, y: 14, 'font-size': 12, 'font-weight': 800, fill: c }, s), big = (s, y, size, c) => put(svg, 'text', { x: 30, y, 'font-size': size, 'font-weight': 700, 'text-anchor': 'middle', fill: c, class: 'mjch' }, s);
    if (t < 9) { corner(n + 1, INK); big(NUM[n], 40, 27, INK); big('萬', 70, 27, RED); return; }
    if (t < 18) {
      const r = n === 0 ? 19 : n < 4 ? 9.5 : n < 6 ? 8.5 : n === 6 ? 7.8 : n === 7 ? 7.4 : 6.6;
      DOTS[n].forEach(([x, y], i) => { const c = n === 0 ? RED : [BLUE, GREEN, RED][(n === 4 && i === 2) || (n === 2 && i === 1) ? 2 : (n > 4 && y > 40) ? 2 : (n === 6 || i % 2 === 0) ? 1 : 0]; put(svg, 'circle', { cx: x, cy: y, r, fill: c }); put(svg, 'circle', { cx: x, cy: y, r: r * 0.68, fill: 'none', stroke: '#fff8e8', 'stroke-width': Math.max(1.1, r * 0.13) }); put(svg, 'circle', { cx: x, cy: y, r: r * 0.26, fill: '#fff8e8' }); });
      if (n === 0) for (let k = 0; k < 8; k++) put(svg, 'circle', { cx: 30 + 16 * Math.cos(k * Math.PI / 4), cy: 42 + 16 * Math.sin(k * Math.PI / 4), r: 1.7, fill: '#fff8e8' });
      if (n !== 8 && n !== 5 && n !== 7) corner(n + 1, BLUE); return;
    }
    if (t < 27) {
      if (n === 0) { // a little bird on a branch, as is traditional
        put(svg, 'path', { d: 'M12 64q18-7 36 0', stroke: '#7a5a34', 'stroke-width': 3, fill: 'none', 'stroke-linecap': 'round' });
        put(svg, 'path', { d: 'M20 60Q12 44 24 34q2-12 13-10 8 2 7 11l6 3-7 2q-1 14-13 19z', fill: GREEN }); put(svg, 'path', { d: 'M22 52l-12 14 18-8zM26 40q10 2 9 14-10-1-9-14z', fill: '#4fae74' });
        put(svg, 'path', { d: 'M43 34l8 4-8 2z', fill: RED }); put(svg, 'circle', { cx: 37, cy: 32, r: 2.1, fill: '#fff' }); return corner(1, GREEN);
      }
      const three = [5, 6, 7, 8].includes(n), tall = n > 5 ? 16 : 25;
      STICKS[n].forEach(([x, y], i) => { const c = (n === 4 && i === 2) || (n === 6 && i === 0) || (n === 8 && x === M) ? RED : n > 4 && x === M ? BLUE : GREEN, w = three ? 6 : 7, h = tall; put(svg, 'rect', { x: x - w / 2, y: y - h / 2, width: w, height: h, rx: w / 2, fill: c }); put(svg, 'rect', { x: x - w / 2 - 1, y: y - 1.4, width: w + 2, height: 2.8, rx: 1.4, fill: c }); put(svg, 'line', { x1: x - 1, x2: x - 1, y1: y - h / 2 + 4, y2: y + h / 2 - 4, stroke: '#fff', 'stroke-opacity': 0.45, 'stroke-width': 1.2 }); });
      if (n < 3 || n === 6) corner(n + 1, GREEN); return;
    }
    if (t < 31) { corner(WIND[t - 27][1], BLUE); return big(WIND[t - 27][0], 57, 38, INK); }
    if (t === 33) { put(svg, 'rect', { x: 13, y: 17, width: 34, height: 48, rx: 3, fill: 'none', stroke: BLUE, 'stroke-width': 4 }); put(svg, 'rect', { x: 20, y: 24, width: 20, height: 34, rx: 2, fill: 'none', stroke: BLUE, 'stroke-width': 1.6 }); return; }
    big(t === 31 ? '中' : '發', 57, 40, t === 31 ? RED : GREEN);
  }
  function tile(t, cls) {
    const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', '0 0 60 84'); svg.setAttribute('class', 'mjt' + (cls ? ' ' + cls : '')); svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', t == null ? 'A hidden tile' : say(t));
    put(svg, 'rect', { x: 1, y: 5, width: 58, height: 78, rx: 8, fill: '#14663f' }); put(svg, 'rect', { x: 1, y: 3, width: 58, height: 77, rx: 8, fill: '#cfc6ae' });
    put(svg, 'rect', { x: 1, y: 1, width: 58, height: 76, rx: 8, fill: t == null ? '#1f8a57' : '#fffaf0' }); if (t == null) put(svg, 'rect', { x: 9, y: 9, width: 42, height: 60, rx: 5, fill: 'none', stroke: '#fff', 'stroke-opacity': 0.25, 'stroke-width': 2 }); else face(svg, t); return svg;
  }
  const row = (cls, l) => { const d = el('div', cls); l.forEach(t => d.appendChild(tile(t))); return d; };

  let thrown = 0, dropped = 0;                           // so a tile only moves the first time it's shown
  window.PNTiles = {
    tile,
    tiles(c) {
      const w = el('div', 'mjtiles' + (c.big ? ' big' : '') + (c.small ? ' small' : '')); if (c.title) w.appendChild(el('div', 'ctitle', c.title));
      const g = el('div', 'mjgroups'); c.groups.forEach(l => g.appendChild(row('mjgroup', l))); w.appendChild(g); return w;
    },
    hand(c, act) {
      const w = el('div', 'mjhand'), isNew = c.drop && c.drop !== dropped; if (c.drop) dropped = c.drop;
      c.items.forEach(it => { const b = el(it.act ? 'button' : 'div', 'mjbtn' + (it.selected ? ' sel' : '') + (it.fresh ? ' fresh' : '') + (it.fresh && isNew ? ' drop' : '')); b.appendChild(tile(it.tile)); if (it.fresh) b.appendChild(el('span', 'mjnew', 'new')); if (it.act) { b.setAttribute('aria-pressed', !!it.selected); b.onclick = () => act(it.act); } w.appendChild(b); });
      return w;
    },
    // four seats round a felt table, in playing order: bottom, right, top, left. Tiles stay upright so everyone can read them
    table(c) {
      const w = el('div', 'mjtable'), isNew = c.last && c.last.n !== thrown; thrown = c.last ? c.last.n : thrown;
      c.seats.forEach((s, i) => {
        const d = el('section', 'mjseat s' + i + (s.now ? ' now' : '')); d.style.setProperty('--c', s.color);
        const h = el('header'); h.appendChild(el('span', 'mjwind', s.wind[0])); h.appendChild(el('b', '', s.name)); h.appendChild(el('span', 'mjpts', s.points)); d.appendChild(h);
        d.appendChild(row('mjbacks', Array(s.n).fill(null)));
        if (s.melds.length) { const m = el('div', 'mjmelds'); s.melds.forEach(l => m.appendChild(row('mjgroup', l))); d.appendChild(m); }
        const r = row('mjriver', s.river); if (c.last && s.name === c.last.by && r.lastChild) r.lastChild.classList.add('last', ...(isNew ? ['drop'] : [])); d.appendChild(r); w.appendChild(d);
      });
      const m = el('div', 'mjmid'); m.appendChild(el('small', '', `${c.round} round · hand ${c.hand}`));
      if (c.last) { m.appendChild(tile(c.last.tile, 'mjbig')); m.appendChild(el('b', '', `${c.last.by} threw the ${c.last.text}`)); } else if (c.turn) m.appendChild(el('b', 'mjturn', `${c.turn}’s turn`));
      m.appendChild(el('small', '', `${c.left} tiles left`)); w.appendChild(m); return w;
    },
  };
})();
