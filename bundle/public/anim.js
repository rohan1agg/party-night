// Dice that are really thrown, and cards that leave the deck on the TV and land on a player's phone.
// The engine says what happened (view.anim, see engine.js); app.js calls PNAnim.run and shows the new screen
// only when `release` is called, so nobody sees the number before the dice have stopped.
(() => {
  'use strict';
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const SHAKE = 1100, THROW = 1900, REST = 800;            // games/dicekit.js (MS) adds up to the same
  const DICE = SHAKE + THROW + REST;
  const SHOWN = { leave: 1650, all: 2150 }, HIDDEN = { leave: 620, all: 1100 };   // a card everyone may read; a secret one
  const LAND = 520, AWAY_MS = 480;

  // ---------- one die: a cube with pips; the thrown number ends up facing the viewer ----------
  const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
  const SIDE = { 1: '', 6: 'rotateY(180deg)', 3: 'rotateY(90deg)', 4: 'rotateY(-90deg)', 2: 'rotateX(90deg)', 5: 'rotateX(-90deg)' };
  const SHOW = { 1: '', 6: 'rotateY(180deg)', 3: 'rotateY(-90deg)', 4: 'rotateY(90deg)', 2: 'rotateX(-90deg)', 5: 'rotateX(90deg)' };
  function cube(size) {
    const c = el('div', 'd3');
    for (const inner of [true, false]) for (const v of [1, 2, 3, 4, 5, 6]) {
      const f = el('div', inner ? 'd3f in' : 'd3f'); f.style.transform = `${SIDE[v]} translateZ(${size / 2 * (inner ? 0.97 : 1)}px)`;
      if (!inner) for (let i = 0; i < 9; i++) f.appendChild(el('i', PIPS[v].includes(i) ? (v === 1 ? 'p one' : 'p') : ''));
      c.appendChild(f);
    }
    return c;
  }
  // height above the floor while thrown: one long fall, then smaller and smaller bounces
  const HITS = [0.2, 0.4, 0.54, 0.63, 0.69], AMP = [1, 0.34, 0.13, 0.05, 0.015];
  function height(u) {
    if (u < HITS[0]) return 1 - (u / HITS[0]) ** 2;
    for (let i = 1; i < HITS.length; i++) if (u < HITS[i]) { const s = (u - HITS[i - 1]) / (HITS[i] - HITS[i - 1]); return AMP[i] * 4 * s * (1 - s); }
    return 0;
  }
  const SWINGS = 3, ease = (x) => { const c = Math.max(0, Math.min(1, x)); return c * c * (3 - 2 * c); };
  function throwDice(step, tv, sound) {
    const W = window.innerWidth, H = window.innerHeight, many = step.v.length > 2, size = Math.round(Math.min(W, H) * (tv ? 0.17 : many ? 0.18 : 0.24)), rnd = (a, b) => a + Math.random() * (b - a);
    const wrap = el('div', 'athrow'), scene = el('div', 'afloor'); wrap.appendChild(scene); wrap.style.setProperty('--ds', size + 'px');
    const from = Math.random() < 0.5 ? -1 : 1, n = step.v.length;
    const cols = tv || W > H ? n : n === 4 ? 2 : Math.min(n, 3), rows = Math.ceil(n / cols);   // a phone is narrow: at most three side by side
    const hold = Math.max(0, Math.min(W * 0.2, W / 2 - size * 1.3 * (1.3 + (cols - 1) * 0.55)));   // where they are shaken, still on the screen
    const dice = step.v.map((v, k) => {
      const col = k % cols - ((Math.floor(k / cols) < rows - 1 || n % cols === 0 ? cols : n % cols) - 1) / 2, row = Math.floor(k / cols) - (rows - 1) / 2;
      const c = cube(size), sh = el('div', 'dshadow'); scene.appendChild(sh); scene.appendChild(c);
      return { c, sh, v, k, x1: col * size * 1.75 + rnd(-0.12, 0.12) * size, y1: row * size * 1.75 + rnd(-0.2, 0.2) * size, x0: from * hold + col * size * 1.05, y0: H * (rows > 1 ? 0.14 : 0.24) + row * size * 1.05,
        yaw: rnd(-24, 24), spinX: rnd(900, 1250), spinY: -from * rnd(760, 1100), lag: k * 0.05, ph: rnd(0, 6) };
    });
    const sum = step.v.reduce((a, b) => a + b, 0), cap = el('div', 'acap', `${step.name ? step.name + ' rolled' : 'You rolled'} ${sum}`); if (step.color) cap.style.setProperty('--c', step.color); wrap.appendChild(cap);
    let raf = 0, dead = false; const t0 = performance.now();
    const draw = () => {
      if (dead) return;
      const t = performance.now() - t0;
      dice.forEach(d => {
        let x, y, z, ax, ay, yaw;
        if (t < SHAKE) {
          // a hand swinging the dice: three wide arcs, low in the middle and high at the ends. They tumble the whole
          // time at the speed the throw starts with, each a little behind the others, and settle just before letting go.
          const w = t / SHAKE, p = w * SWINGS * Math.PI * 2, on = ease(w / 0.12) * ease((1 - w) / 0.22), mine = p - 0.35 - d.k * 0.22;
          x = d.x0 - from * Math.sin(p) * size * 0.62 * on + Math.sin(mine * 0.5 + d.ph) * size * 0.14 * on;
          y = d.y0 + Math.cos(mine * 0.5 + d.ph) * size * 0.14 * on;
          z = size * (2.2 + (0.5 * Math.sin(p) ** 2 + 0.16 * Math.sin(mine + d.ph)) * on);
          const left = 1.9 * (SHAKE - t) / THROW; ax = d.spinX * (1 + left) + Math.sin(mine) * 30 * on; ay = d.spinY * (1 + left) + Math.cos(mine) * 30 * on; yaw = d.yaw * 4 + Math.sin(p) * 14 * on;
        } else {
          const u = Math.max(0, Math.min(1, (t - SHAKE) / THROW - d.lag * (1 - Math.min(1, (t - SHAKE) / THROW)))), r = (1 - u) ** 1.9;
          x = d.x1 + (d.x0 - d.x1) * r; y = d.y1 + (d.y0 - d.y1) * r; z = size * 2.2 * height(u); ax = d.spinX * r; ay = d.spinY * r; yaw = d.yaw * (1 + r * 3);
          z += size * 0.2 * Math.max(Math.abs(Math.sin(ax * Math.PI / 90)), Math.abs(Math.sin(ay * Math.PI / 90)));   // tumbling over an edge lifts it
        }
        d.c.style.transform = `translate3d(${x}px, ${y}px, ${z + size / 2}px) rotateZ(${yaw}deg) rotateX(${ax}deg) rotateY(${ay}deg) ${SHOW[d.v]}`;
        const far = z / (size * 2.2);
        d.sh.style.transform = `translate3d(${x + far * size * 0.5}px, ${y + far * size * 0.6 + size * 0.08}px, 1px) scale(${1.15 + far * 0.7})`; d.sh.style.opacity = String(0.62 - far * 0.38);
      });
      if (t < SHAKE + THROW) raf = requestAnimationFrame(draw); else wrap.classList.add('still');
    };
    draw();
    if (tv) { sound('shake'); } else if (!step.name && navigator.vibrate) navigator.vibrate([22, 161, 22, 161, 22, 161, 22, 161, 22, 161, 22, 541, 45, 335, 30, 236, 18]);
    const s = setTimeout(() => { if (!dead && tv) sound(n > 1 ? 'throw2' : 'throw1'); }, SHAKE + HITS[0] * THROW - 160);
    return { el: wrap, stop() { dead = true; cancelAnimationFrame(raf); clearTimeout(s); } };
  }

  // the dice go around the table: rolled from one side to the player who has them next
  const PASS = 1250;
  function passDice(step, tv, sound) {
    const W = window.innerWidth, size = Math.round(Math.min(W, window.innerHeight) * (tv ? 0.11 : 0.16)), wrap = el('div', 'apass'), row = el('div', 'aprow'); wrap.style.setProperty('--ds', size + 'px');
    if (step.color) wrap.style.setProperty('--c', step.color);
    for (let i = 0; i < Math.min(6, step.n); i++) {
      const box = el('div', 'apdie'), c = cube(size); box.appendChild(c); row.appendChild(box);
      const v = 1 + (i * 2 + 3) % 6, t = { duration: 950, delay: i * 55, easing: 'cubic-bezier(.25, .7, .3, 1)', fill: 'both' };
      box.animate([{ transform: tv ? `translateX(${-W * 0.75}px)` : 'translateY(-90vh)' }, { transform: 'none' }], t);
      c.animate([{ transform: `rotateZ(-40deg) rotateX(-500deg) rotateY(-760deg) ${SHOW[v]}` }, { transform: `rotateZ(6deg) rotateX(-14deg) rotateY(16deg) ${SHOW[v]}` }], t);
    }
    wrap.appendChild(row); wrap.appendChild(el('div', 'acap', tv ? `${step.name || ''}, your roll` : 'The dice are yours'));
    if (tv) sound(step.n > 1 ? 'throw2' : 'throw1'); else if (navigator.vibrate) navigator.vibrate([60, 40, 90]);
    return { el: wrap, stop() {} };
  }

  // ---------- cards ----------
  function card(face) {
    const c = el('div', 'acard'), inner = el('div', 'acin'), back = el('div', 'acback'), front = el('div', 'acfront');
    back.appendChild(el('span', '', '★'));
    if (face) { front.appendChild(el('span', 'acicon', face.icon)); if (face.name) front.appendChild(el('b', '', face.name)); front.appendChild(el('span', 'actext', face.text)); }
    inner.appendChild(back); inner.appendChild(front); c.appendChild(inner); return { c, inner };
  }
  const EASE = 'cubic-bezier(.3, .7, .3, 1)', AWAY = 'cubic-bezier(.6, 0, .9, .4)';
  function deck(wrap) { const d = el('div', 'adeck'); for (let i = 0; i < 4; i++) { const b = card().c; b.style.transform = `translate(${i * -3}px, ${i * -4}px)`; d.appendChild(b); } wrap.appendChild(d); return d; }
  // TV: the top card is picked up, turned over if everyone may see it, and flies out of the screen to its player
  function pickCard(step, sound) {
    const wrap = el('div', 'apick' + (step.face ? ' shown' : '')); deck(wrap);
    const { c, inner } = card(step.face), T = step.face ? SHOWN : HIDDEN; c.classList.add('top'); wrap.appendChild(c);
    const cap = el('div', 'acap', step.name || ''); if (step.color) cap.style.setProperty('--c', step.color); wrap.appendChild(cap);
    const up = step.face ? 'translate(0, -8vh) scale(1.75)' : 'translate(0, -9vh) scale(1.12) rotate(-4deg)';
    c.animate([{ transform: 'translate(-9px, -12px)' }, { transform: up }], { duration: 380, easing: EASE, fill: 'forwards' });
    if (step.face) inner.animate([{ transform: 'rotateY(0)' }, { transform: 'rotateY(180deg)' }], { duration: 420, delay: 160, easing: 'ease-in-out', fill: 'forwards' });
    c.animate([{ transform: up, opacity: 1 }, { transform: 'translate(0, 75vh) scale(3.2) rotate(9deg)', opacity: 0.9 }], { duration: T.all - T.leave, delay: T.leave, easing: AWAY, fill: 'forwards' });
    sound('slide'); const s = setTimeout(() => sound('swish'), T.leave - 40);
    return { el: wrap, stop() { clearTimeout(s); } };
  }
  // TV: a full deal, cards going out around the table
  const dealt = (total) => Math.min(total, 28);
  const dealMs = (total) => 500 + dealt(total) * 75 + 500;
  function deal(step, sound) {
    const wrap = el('div', 'apick'), timers = [sound('shuffle')]; deck(wrap);
    for (let k = 0; k < dealt(step.n); k++) {
      const { c } = card(), a = (k % step.people + 0.5) / step.people * Math.PI * 2, at = 500 + k * 75; c.classList.add('top'); wrap.appendChild(c);
      c.animate([{ transform: 'translate(-9px, -12px)', opacity: 1 }, { transform: `translate(${Math.cos(a) * 75}vw, ${Math.sin(a) * 85}vh) scale(1.7) rotate(${a * 200}deg)`, opacity: 0.9 }], { duration: 480, delay: at, easing: AWAY, fill: 'both' });
      if (k % 2 === 0) timers.push(setTimeout(() => sound('slide'), at));
    }
    return { el: wrap, stop() { timers.forEach(clearTimeout); } };
  }
  // phone: the card comes in from the TV (over the top edge), lands and turns over
  function landCard(step, sound) {
    const wrap = el('div', 'aland'), { c, inner } = card(step.face); wrap.appendChild(c);
    c.animate([{ transform: 'translateY(-105vh) rotate(-28deg) scale(1.5)' }, { transform: 'translateY(14px) rotate(3deg) scale(1)', offset: 0.8 }, { transform: 'none' }], { duration: LAND, easing: EASE, fill: 'both' });
    inner.animate([{ transform: 'rotateY(0)' }, { transform: 'rotateY(180deg)' }], { duration: 380, delay: LAND - 60, easing: 'ease-in-out', fill: 'both' });
    sound('swish'); const s = setTimeout(() => { sound('land'); if (navigator.vibrate) navigator.vibrate(30); }, LAND - 110);
    return { el: wrap, stop() { clearTimeout(s); }, away(box) {
      const from = c.getBoundingClientRect(), y = Math.min(window.innerHeight + 40, Math.max(-40, box.top + box.height / 2)); wrap.classList.add('leaving'); sound('slide');
      c.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${box.left + box.width / 2 - from.left - from.width / 2}px, ${y - from.top - from.height / 2}px) scale(.16) rotate(8deg)`, opacity: 0.85 }], { duration: AWAY_MS, easing: 'cubic-bezier(.5, 0, .7, 1)', fill: 'forwards' });
    } };
  }

  // ---------- play the steps one after another ----------
  // opt: goods(cards) → goods fly to where they belong on this screen (app.js);
  //      pile(name) → where on this screen a card you've read belongs, so it goes there instead of just vanishing;
  //      tv, sound(kind), release() → show the new screen now, hand(n, delay) → n new cards land in this phone's hand
  function run(steps, opt) {
    const layer = el('div', 'alayer' + (opt.tv ? ' tv' : '')), timers = []; let now = null, over = false, released = false;
    const release = () => { if (!released) { released = true; opt.release(); } };
    const clear = () => { if (now) { now.stop(); now.el.remove(); now = null; } };
    const end = () => { if (over) return; over = true; timers.forEach(clearTimeout); clear(); layer.remove(); release(); if (opt.done) opt.done(); };
    const put = (x) => { clear(); now = x; layer.appendChild(x.el); if (!layer.isConnected) document.body.appendChild(layer); };
    const at = (ms, f) => timers.push(setTimeout(() => { if (!over) f(); }, ms));
    let owed = null;                                     // goods still to come: a tap skips the dice, not what you got
    layer.onclick = () => { const g = owed; owed = null; end(); if (g) opt.goods(g); };   // a tap skips it
    let t = 0;
    for (const s of steps) {
      if (s.k === 'dice') { at(t, () => put(throwDice(s, opt.tv, opt.sound))); t += DICE; }
      else if (s.k === 'pass') { at(t, () => { layer.classList.add('through'); release(); put(passDice(s, opt.tv, opt.sound)); }); t += PASS; }
      else if (s.k === 'goods') { owed = s.cards; at(t, () => { layer.classList.add('through'); clear(); release(); owed = null; opt.goods(s.cards); }); t += 60; }   // they fly by themselves from here
      else if (s.k === 'wait') t += s.for === 'dice' ? DICE : SHOWN.leave;
      else if (s.k === 'card' && opt.tv) { if (!s.face) at(t, release); at(t, () => put(pickCard(s, opt.sound))); if (s.face) at(t + SHOWN.leave, release); t += (s.face ? SHOWN : HIDDEN).all; }
      else if (s.k === 'deal' && opt.tv) { at(t, () => { release(); put(deal(s, opt.sound)); }); t += dealMs(s.n); }
      else if (s.k === 'card' || s.k === 'deal') {       // phone
        const leave = s.k === 'deal' ? 700 : s.open ? SHOWN.leave : HIDDEN.leave;
        if (s.hand) { at(t, () => { release(); opt.hand(s.hand, leave); }); t += leave; }
        else {
          at(t, () => { clear(); if (s.open) { const w = el('div', 'aland'); w.appendChild(el('p', 'await', 'You drew a card…')); put({ el: w, stop() {} }); } });
          at(t + leave, () => put(landCard(s, opt.sound))); at(t + leave + LAND, release); t += leave + LAND + 2400;
          if (s.to) { at(t, () => { const box = opt.pile(s.to); if (box && now && now.away) now.away(box); }); t += AWAY_MS; at(t, () => { opt.sound('land'); if (navigator.vibrate) navigator.vibrate(16); }); }
        }
      }
    }
    at(t, end);
    return { end, holding: () => !released };
  }
  window.PNAnim = { run, LAND, DICE };
})();
