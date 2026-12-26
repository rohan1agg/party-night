// The phone as a game controller, always sideways: a stick under each thumb, three buttons, and the shop between rounds.
// For a fighting game: one stick, and four big buttons where the other one was.
// It sends where everything is, many times a second. Every message says it all, so a lost one doesn't matter.
window.PNPad = (() => {
  const REACH = 44, FIRE = 0.52; let quick = false, send = null, tap = null, seq = 0, timer = null, last = '', sentAt = 0, soon = null, shown = '';
  const press = [0, 0, 0, 0], four = make0('padfour');
  function make0(cls) { const e = document.createElement('div'); e.className = cls; return e; }
  let fight = false; const id = Math.random().toString(36).slice(2, 6), make = (cls, text, tag) => { const e = document.createElement(tag || 'div'); e.className = cls; if (text) e.textContent = text; return e; };
  const el = make('pad'), info = make('padinfo'), more = make('padmore', '☰', 'button'), shop = make('padshop'), keys = make('padkeys');
  // a phone held upright, or with its rotation locked, gets the controller drawn sideways (style.css turns it), so
  // where a thumb is has to be turned too
  const upright = window.matchMedia('(orientation: portrait)'), at = (e) => (upright.matches ? { x: e.clientY, y: window.innerWidth - e.clientX } : { x: e.clientX, y: e.clientY });
  function stick(side, label) {
    const zone = make('padzone ' + side), base = make('padbase'), knob = make('padknob'), st = { x: 0, y: 0, on: null };
    if (side === 'right') base.appendChild(make('padfire')); base.appendChild(knob); st.label = make('padlabel', label); base.appendChild(st.label); zone.appendChild(base); let ox = 0, oy = 0;
    const show = () => { knob.style.transform = `translate(${st.x * REACH}px, ${st.y * REACH}px)`; };
    const move = (e) => { const q = at(e); let x = (q.x - ox) / REACH, y = (q.y - oy) / REACH; const d = Math.hypot(x, y); if (d > 1) { x /= d; y /= d; ox = q.x - x * REACH; oy = q.y - y * REACH; } st.x = x; st.y = y; show(); const hot = side === 'right' && Math.hypot(x, y) > (st.hot ? 0.42 : FIRE); if (hot !== !!st.hot) { st.hot = hot; base.classList.toggle('hot', hot); push(true); if (hot && navigator.vibrate) navigator.vibrate(12); } else push(); };   // the stick follows a thumb that drifts away
    st.drop = () => { st.on = null; st.x = st.y = 0; st.hot = false; base.classList.remove('on', 'hot'); base.style.left = base.style.top = ''; show(); };
    const up = (e) => { if (e.pointerId === st.on) { st.drop(); push(true); } };
    zone.addEventListener('pointerdown', (e) => { if (st.on !== null) return; e.preventDefault(); st.on = e.pointerId; try { zone.setPointerCapture(e.pointerId); } catch (x) { /* gone already */ } const q = at(e); ox = q.x; oy = q.y; base.style.left = ox - zone.offsetLeft + 'px'; base.style.top = oy - zone.offsetTop + 'px'; base.classList.add('on'); move(e); });
    zone.addEventListener('pointermove', (e) => { if (e.pointerId === st.on) move(e); });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(k => zone.addEventListener(k, up));
    el.appendChild(zone); return st;
  }
  const L = stick('left', 'run · up to fly'), R = stick('right', 'aim · pull to shoot');
  [['💣', 'Grenade'], ['💨', 'Smoke'], ['🔄', 'Reload']].forEach(([icon, name], i) => {
    const b = make('padkey', icon, 'button'); b.setAttribute('aria-label', name); b.appendChild(make('padkeyname', name, 'span'));
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); press[i]++; push(true); if (navigator.vibrate) navigator.vibrate(20); }); keys.appendChild(b);
  });
  [['👊', 'Punch'], ['🦵', 'Kick'], ['💥', 'Heavy'], ['🤝', 'Grab']].forEach(([icon, name], i) => {
    const b = make('padbig k' + i, icon, 'button'); b.setAttribute('aria-label', name); b.appendChild(make('padkeyname', name, 'span')); const off = () => b.classList.remove('on');
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); b.classList.add('on'); press[i]++; push(true); if (navigator.vibrate) navigator.vibrate(12); }); ['pointerup', 'pointercancel', 'pointerleave'].forEach(k => b.addEventListener(k, off)); four.appendChild(b);
  });
  more.setAttribute('aria-label', 'Menu'); more.onclick = () => { const on = el.classList.toggle('small'); more.textContent = on ? 'Back to the game' : '☰'; };
  el.append(keys, four, info, shop, more); el.addEventListener('contextmenu', (e) => e.preventDefault()); el.addEventListener('touchstart', (e) => { if (e.target !== more && !shop.contains(e.target)) e.preventDefault(); }, { passive: false });
  const r = (v) => Math.round(v * 100);
  function now() { soon = null; sentAt = performance.now(); if (send) quick = !!send([id, ++seq, r(L.x), r(L.y), r(R.x), r(R.y), ...(fight ? press : press.slice(0, 3)), Math.round(performance.now())].join(',')); }
  // straight away when something changed: up to 80 times a second on a direct line, 60 through the app. More only fills the air
  function push(hurry) { const wait = (quick ? 12 : 16) - (performance.now() - sentAt); if (hurry || wait <= 0) { clearTimeout(soon); now(); } else if (!soon) soon = setTimeout(now, wait); }
  // the screen from the TV: the team's colour, and the shop while it's open
  function set(c) {
    el.style.setProperty('--c', c.color); fight = c.mode === 'fight'; el.classList.toggle('fight', fight); const walk = fight ? (c.side ? 'you’re on the right · pull right to block' : 'you’re on the left · pull left to block') : c.flat ? 'walk' : 'run · up to fly'; if (L.label.textContent !== walk) L.label.textContent = walk; const key = JSON.stringify(c.shop || null); if (key === shown) return; shown = key; shop.replaceChildren(); el.classList.toggle('shopping', !!c.shop); if (!c.shop) return;
    [L, R].forEach(s => s.drop());
    const top = make('padshoptop'), ready = make('padready', c.shop.ready ? '✓ Ready' : 'Ready', 'button'); ready.disabled = c.shop.ready; ready.onclick = () => tap({ type: 'ready' });
    top.append(make('padmoney', '$' + c.shop.money), make('padrole', c.shop.role), ready); const grid = make('padgoods');
    c.shop.items.forEach(i => { const b = make('padgood' + (i.have ? ' have' : ''), '', 'button'); b.append(make('padgoodname', i.label, 'span'), make('padprice', i.have ? '✓' : '$' + i.price, 'span')); b.disabled = !i.can; b.onclick = () => tap({ type: 'buy', id: i.id }); grid.appendChild(b); });
    shop.append(top, grid);
  }
  function start(fn, c, act) { send = fn; tap = act; set(c); if (!timer) timer = setInterval(() => { if (performance.now() - sentAt > 26) now(); }, 30); return el; }
  function stop() { if (!timer) return; clearInterval(timer); timer = null; clearTimeout(soon); soon = null; send = null; shown = ''; el.classList.remove('small', 'shopping'); more.textContent = '☰'; [L, R].forEach(s => s.drop()); }
  return { el, start, set, stop, fresh: () => { if (timer) now(); }, say: (t) => { if (info.textContent !== t) info.textContent = t; } };
})();
