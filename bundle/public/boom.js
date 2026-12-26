// An explosion: flash, fireball, sparks, a shock wave and rolling smoke. Our own drawing, used by Fire in the Hole and Hot Potato.
// Everything follows from its age, so a page that redraws itself carries on exactly where it was.
window.PNBoom = (() => {
  const TAU = Math.PI * 2, LIFE = 3.4, HEAT = ['255,250,222', '255,214,92', '255,136,30', '205,52,16'], made = {}, plans = new Map();
  const seeded = (n) => { let s = (n * 7919 + 13) % 2147483647; return () => { s = (s * 16807 + 11) % 2147483647; return s / 2147483647; }; };
  // a soft, lumpy puff in one colour, a few shapes of each
  function puff(rgb, i) {
    const key = rgb + i; if (made[key]) return made[key];
    const c = made[key] = document.createElement('canvas'), g = c.getContext('2d'), r = seeded(i * 31 + 5); c.width = c.height = 128;
    for (let k = 0; k < 15; k++) { const a = r() * TAU, d = r() * 32, x = 64 + Math.cos(a) * d, y = 64 + Math.sin(a) * d, s = 14 + r() * 17, l = g.createRadialGradient(x, y, 0, x, y, s); l.addColorStop(0, `rgba(${rgb},.62)`); l.addColorStop(0.55, `rgba(${rgb},.3)`); l.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = l; g.fillRect(x - s, y - s, 2 * s, 2 * s); }
    return c;
  }
  function plan(seed) {
    if (plans.has(seed)) return plans.get(seed); if (plans.size > 12) plans.delete(plans.keys().next().value); const r = seeded(seed + 1), some = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const turn = (i) => i * 2.39996 + r() * 0.5;                            // spread evenly all round
    const p = { smoke: some(30, i => ({ a: turn(i), d: 0.2 + Math.sqrt((i + r()) / 30) * 0.85, s: 0.3 + r() * 0.42, w: 0.05 + r() * 0.3, up: 0.25 + r() * 0.5, spin: (r() - 0.5) * 1.6, i: i % 4, pale: r() > 0.6 })), fire: some(46, i => ({ a: turn(i), d: Math.sqrt((46 - i) / 46) * (0.75 + r() * 0.4), s: 0.2 + r() * 0.34, l: 0.4 + r() * 0.75, spin: (r() - 0.5) * 5, i: i % 4 })), spark: some(46, i => ({ a: turn(i), v: 1.4 + r() * 3.6, l: 0.35 + r() * 0.95, w: 0.01 + r() * 0.02 })), lump: some(9, i => ({ a: -Math.PI * (i + r()) / 9, v: 1.7 + r() * 1.9, l: 0.7 + r() * 0.6 })) };
    plans.set(seed, p); return p;
  }
  // x, y: where. t: seconds since it went off. R: how big the fireball gets. thin: 0 to 1, how much the smoke hides
  function draw(g, x, y, t, R, seed, thin = 1) {
    if (t < 0 || t > LIFE) return; const P = plan(seed), stamp = (c, px, py, s, turn, alpha) => { if (alpha <= 0.01) return; g.globalAlpha = Math.min(1, alpha); g.translate(px, py); g.rotate(turn); g.drawImage(c, -s, -s, 2 * s, 2 * s); g.rotate(-turn); g.translate(-px, -py); };
    g.save();
    for (const q of P.smoke) {                          // smoke: thrown out, then it rises, spreads and thins
      const u = t - q.w; if (u <= 0) continue; const out = 1 - Math.exp(-3.2 * u), f = Math.min(1, u / (LIFE - q.w)), px = x + Math.cos(q.a) * q.d * R * out * 1.1 + Math.sin(u * 1.3 + q.a) * R * 0.06, py = y + Math.sin(q.a) * q.d * R * out * 0.8 - q.up * R * u * 0.62, s = R * q.s * (0.55 + 0.85 * out + 0.22 * u);
      stamp(puff(q.pale ? '112,104,99' : '46,41,40', q.i), px, py, s, q.a + q.spin * u, Math.min(1, u * 6) * (1 - f) ** 1.25 * 0.95 * thin); stamp(puff(q.pale ? '176,166,158' : '104,97,93', (q.i + 1) % 4), px - s * 0.2, py - s * 0.3, s * 0.55, q.a - q.spin * u, Math.min(1, u * 4) * (1 - f) ** 1.6 * 0.42 * thin); if (u < 0.8) stamp(puff(HEAT[2], q.i), px, py + s * 0.2, s * 0.75, q.a - q.spin * u, (0.8 - u) * 0.5);
    }
    for (const q of P.fire) {                           // fire: white hot, then yellow, orange and deep red
      const f = t / q.l; if (f >= 1) continue; const out = 1 - Math.exp(-7 * t), px = x + Math.cos(q.a) * q.d * R * out, py = y + Math.sin(q.a) * q.d * R * out * 0.88 - R * 0.35 * t * t, s = R * q.s * (0.35 + 0.75 * out) * (1 - f * f * 0.45), h = Math.min(2.999, f * 2.6 + q.d * 1.1), k = Math.floor(h), a = (1 - f) ** 0.55, spin = q.a + q.spin * t;
      stamp(puff('120,22,8', q.i), px + s * 0.1, py + s * 0.16, s * 1.18, spin, a * 0.75);                  // dark underside, hot face, brightest spot towards the light
      stamp(puff(HEAT[k], q.i), px, py, s, spin, a * (1 - (h - k))); stamp(puff(HEAT[k + 1], q.i), px, py, s, spin, a * (0.3 + (h - k) * 0.7));
      if (k < 3) stamp(puff(HEAT[Math.max(0, k - 1)], (q.i + 2) % 4), px - s * 0.16, py - s * 0.2, s * 0.5, -spin, a * 0.7);
    }
    g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
    if (t < 0.9) { const a = (1 - t / 0.9) ** 2, l = g.createRadialGradient(x, y, 0, x, y, R * 2.4); l.addColorStop(0, `rgba(255,170,70,${0.55 * a})`); l.addColorStop(1, 'rgba(255,90,20,0)'); g.globalAlpha = 1; g.fillStyle = l; g.fillRect(x - R * 2.4, y - R * 2.4, R * 4.8, R * 4.8); }
    if (t < 0.16) { const a = 1 - t / 0.16, l = g.createRadialGradient(x, y, 0, x, y, R * 1.9); l.addColorStop(0, `rgba(255,255,245,${a})`); l.addColorStop(0.35, `rgba(255,236,170,${a * 0.75})`); l.addColorStop(1, 'rgba(255,170,60,0)'); g.fillStyle = l; g.fillRect(x - R * 2, y - R * 2, R * 4, R * 4); }
    const trail = (q, w, drop, colour) => { const f = t / q.l; if (f >= 1) return; const at = (u) => { const o = (1 - Math.exp(-2.6 * u)) / 2.6; return [x + Math.cos(q.a) * q.v * R * o, y + Math.sin(q.a) * q.v * R * o + drop * R * u * u]; }, [ax, ay] = at(Math.max(0, t - 0.055)), [bx, by] = at(t); g.globalAlpha = 1 - f * f; g.strokeStyle = colour(f); g.lineWidth = w * R * (1 - f * 0.6); g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke(); };
    P.spark.forEach(q => trail(q, q.w, 0.75, f => `rgb(255,${225 - 120 * f | 0},${130 - 110 * f | 0})`));
    g.globalCompositeOperation = 'source-over'; if (t > 0.24) P.lump.forEach(q => trail(q, 0.045, 1.5, () => '#1d1715'));
    if (t < 0.42) { const f = t / 0.42; g.globalAlpha = (1 - f) ** 2 * 0.5; g.strokeStyle = '#fff1cf'; g.lineWidth = R * 0.06 * (1 - f) + 0.5; g.beginPath(); g.arc(x, y, R * (0.4 + 2.1 * (1 - (1 - f) ** 3)), 0, TAU); g.stroke(); }
    g.restore();
  }
  // over the whole page, from the middle of an element. age(): seconds since it went off
  function over(canvas, from, age) {
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches; let done = false;
    const frame = () => {
      if (done || !canvas.isConnected) return; const q = Math.min(1.5, devicePixelRatio || 1), W = Math.round(innerWidth * q), H = Math.round(innerHeight * q); if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
      const g = canvas.getContext('2d'), b = from.getBoundingClientRect(), t = calm ? 0.55 : age(); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H); g.setTransform(q, 0, 0, q, 0, 0); draw(g, b.left + b.width / 2, b.top + b.height / 2, t, Math.min(innerWidth * 0.34, innerHeight * 0.27), 7);
      if (calm || t > LIFE) { done = true; return; } requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }
  for (const c of [...HEAT, '112,104,99', '46,41,40']) for (let i = 0; i < 4; i++) puff(c, i);
  return { draw, over, LIFE };
})();
