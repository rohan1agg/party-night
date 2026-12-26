// Battle Legend: one against one, in the round. Two fighters stand in a real ring (x and z, in metres), so stepping aside is
// a move like any other. Our own fighters, moves and places. The TV window runs it 60 times a second; ring.js draws it.
const N = require('../num');
const rule = require('../variants').of('fight');
const R = 5.2, NEAR = 0.62, GRAV = 15, KEYS = ['P', 'K', 'H', 'G'];   // the size of the ring, how close two bodies get, and the four buttons
// Who's fighting. pow: how hard, quick: frames off every move, far: extra reach, walk: speed, step: how far they step aside
const CAST = {
  lupe: { name: 'Lupe', job: 'The baker', like: 'Good at everything', color: '#ff8a5c', hp: 149, pow: 1, quick: 0, far: 0, walk: 1, step: 1, sig: 'Rising dough' },
  kofi: { name: 'Kofi', job: 'The crane driver', like: 'Slow, huge, and mean up close', color: '#4aa3ff', hp: 154, pow: 1.06, quick: -1, far: 0.06, walk: 0.86, step: 0.9, sig: 'Heavy load' },
  juno: { name: 'Juno', job: 'The bike courier', like: 'Quick feet, lighter hits', color: '#ffd23f', hp: 140, pow: 0.93, quick: 1, far: 0, walk: 1.18, step: 1.05, sig: 'Red light' },
  ansel: { name: 'Ansel', job: 'The librarian', like: 'Long arms, keeps you away', color: '#8fd694', hp: 142, pow: 0.96, quick: 0, far: 0.16, walk: 0.98, step: 0.95, sig: 'Overdue' },
  ines: { name: 'Ines', job: 'The salsa teacher', like: 'Hard to hit, wide kicks', color: '#e879c6', hp: 146, pow: 1, quick: 0, far: 0.03, walk: 1.08, step: 1.3, sig: 'Last dance' },
  vendo: { name: 'Vendo', job: 'The vending machine', like: 'Nobody taught it to box. It learned', color: '#b8c4d6', hp: 153, pow: 1.04, quick: -1, far: 0.1, walk: 0.9, step: 0.85, sig: 'Exact change' },
};
const PLACES = { alley: 'Neon alley', roof: 'Rooftop at dusk', baths: 'The old swimming baths', depot: 'Night bus depot', square: 'Market square, snowing' };
// a move: [frames before it lands, frames it lands, frames after, damage, reach, height, stun when blocked, stun when it hits], then what's special.
// high: ducking goes under it · mid: beats ducking · low: only a ducking guard stops it. wide: catches somebody stepping aside
const mv = (name, a, more) => Object.assign({ name, start: a[0], on: a[1], rec: a[2], dmg: a[3], reach: a[4], lv: a[5], blk: a[6], hit: a[7], push: 0.25, go: 0.1 }, more);
const MOVES = {
  jab: mv('Jab', [7, 2, 15, 6, 1.12, 'high', 18, 20], { then: { P: 'cross', K: 'snap' } }),
  cross: mv('Cross', [8, 2, 19, 8, 1.2, 'high', 18, 23], { then: { H: 'hook', K: 'round', P: 'elbow' }, go: 0.2 }),
  hook: mv('Hook', [12, 3, 25, 15, 1.2, 'mid', 15, 27], { fall: 1, go: 0.25, push: 0.5 }),
  elbow: mv('Elbow', [10, 2, 21, 12, 1.08, 'mid', 17, 24], { go: 0.42 }),
  dip: mv('Low punch', [8, 2, 16, 5, 1.05, 'low', 13, 17], { duck: 1 }),
  back: mv('Backfist', [11, 3, 22, 11, 1.2, 'high', 18, 26], { wide: 1 }),
  kick: mv('Front kick', [10, 3, 22, 12, 1.42, 'mid', 16, 23], { then: { K: 'side' }, push: 0.4 }),
  snap: mv('Shin kick', [9, 2, 23, 8, 1.3, 'low', 13, 18], {}),
  side: mv('Side kick', [13, 3, 25, 17, 1.72, 'mid', 19, 28], { push: 1, go: 0.25 }),
  sweep: mv('Sweep', [14, 3, 30, 10, 1.4, 'low', 17, 24], { duck: 1, wide: 1, trip: 1 }),
  round: mv('Roundhouse', [12, 3, 24, 16, 1.42, 'high', 19, 28], { wide: 1, trip: 1, push: 0.5 }),
  power: mv('Haymaker', [16, 3, 28, 21, 1.25, 'mid', 21, 31], { fall: 1, go: 0.4, push: 0.6 }),
  upper: mv('Uppercut', [12, 3, 33, 13, 1.08, 'mid', 16, 27], { lift: 6.4, go: 0.25 }),
  spin: mv('Spinning kick', [18, 4, 29, 23, 1.48, 'mid', 22, 31], { wide: 1, fall: 1, go: 0.3, push: 0.8 }),
  sig: mv('Special', [15, 4, 30, 24, 1.4, 'mid', 18, 31], { fall: 1, go: 0.7, push: 0.7 }),
  last: mv('Second wind', [17, 5, 34, 36, 1.5, 'mid', 20, 37], { fall: 1, wide: 1, go: 0.8, push: 1.1 }),
  fly: mv('Flying kick', [10, 7, 28, 20, 1.7, 'mid', 24, 31], { fall: 1, go: 0.9, push: 0.9 }),
  up: mv('Kick from the ground', [11, 4, 27, 9, 1.4, 'low', 14, 22], { duck: 1, wide: 1 }),
  grab: mv('Grab', [10, 3, 27, 22, 0.98, 'grab', 0, 0], { go: 0.25 }),
};
const SIG = { lupe: { lift: 5.6, dmg: 18, start: 14 }, kofi: { dmg: 29, start: 17, go: 1.1, push: 1.2 }, juno: { start: 13, dmg: 20, go: 1 }, ansel: { reach: 2, dmg: 21, start: 15 }, ines: { wide: 1, dmg: 21, start: 15, duck: 1 }, vendo: { dmg: 27, start: 17, wide: 1, blk: 26 } };
const PICK = { P: { n: 'jab', f: 'elbow', d: 'dip', b: 'back' }, K: { n: 'kick', f: 'side', d: 'sweep', b: 'round' }, H: { n: 'power', f: 'sig', d: 'upper', b: 'spin' }, G: { n: 'grab', f: 'grab', d: 'grab', b: 'grab' } };
const moveOf = (f) => { const M = MOVES[f.mv]; return f.mv === 'sig' ? Object.assign({}, M, SIG[f.who]) : M; }, startOf = (f) => moveOf(f).start - CAST[f.who].quick, whole = (f) => { const M = moveOf(f); return startOf(f) + M.on + M.rec; };
const SKILL = { easy: { see: 22, guard: 0.32, right: 0.6, idle: 46, combo: 0.1, punish: 0.15, tech: 0.15 }, normal: { see: 15, guard: 0.62, right: 0.75, idle: 27, combo: 0.45, punish: 0.45, tech: 0.4 }, hard: { see: 10, guard: 0.86, right: 0.9, idle: 14, combo: 0.9, punish: 0.85, tech: 0.75 } };
const hyp = Math.hypot, clampN = (v, a) => Math.max(-a, Math.min(a, v)), isBot = (id) => /^bot/.test(id);

// ---------- one fight ----------
const full = (s, f) => Math.round(CAST[f.who].hp * (rule(s, 'health') === 'long' ? 1.4 : rule(s, 'health') === 'short' ? 0.7 : 1));
function fighter(id, who, side, color, name) { return { id, who, side, color, name, wins: 0, gap: 0, seen: null }; }
function stand(s, f) { Object.assign(f, { x: f.side ? 1.2 : -1.2, z: 0, y: 0, vx: 0, vz: 0, vy: 0, dx: f.side ? -1 : 1, dz: 0, st: 'stand', t: 0, mv: null, hp: full(s, f), top: full(s, f), done: false, buf: null, more: null, combo: 0, wall: false, wind: true, held: 0, up: 0, guard: null, stun: 0, tap: null, n: f.n || 0 }); }
function fight(s, ctx) {
  const [a, b] = s.line, mk = (id, side) => fighter(id, s.pick[id], side, isBot(id) ? '#b9c0cc' : ctx.color(id), isBot(id) ? 'Computer' : ctx.name(id)), A = mk(a, 0), B = mk(b, 1); B.alt = A.who === B.who;
  s.w = { fight: true, place: s.place === 'any' ? ctx.pick(Object.keys(PLACES)) : s.place, pots: { [a]: A, [b]: B }, ids: [a, b], round: 0, draws: 0, acc: 0, slow: 0, stop: 0, stage: 'intro', t: 0, left: 0, n: (s.w ? s.w.n : 0) + 1 };
  s.phase = 'play'; s.guess = {}; round(s);
}
function round(s) { const w = s.w; w.round++; w.stage = 'intro'; w.t = 0; w.left = s.clock || 99; w.end = null; w.stop = w.slow = 0; two(w).forEach(f => stand(s, f)); }
const two = (w) => w.ids.map(id => w.pots[id]);
const free = (f) => f.st === 'stand' || f.st === 'crouch' || f.st === 'run', low = (f) => f.st === 'crouch' || (f.st === 'atk' && MOVES[f.mv].duck && f.t > 3) || (f.st === 'block' && f.low);
const to = (f, st, more) => Object.assign(f, { st, t: 0 }, more);

// what a player wants right now, turned so that "forward" is always towards the other one
function wants(ctx, f, c) {
  if (!c || !c.b) return { f: 0 };
  if (f.seen === null) f.seen = c.b.slice(); f.gap = Math.max(f.gap, c.gap || 0);
  const quiet = ctx.now() - c.at > 600, mx = quiet ? 0 : (f.side ? -c.mx : c.mx), my = quiet ? 0 : c.my, k = KEYS.find((_, i) => (c.b[i] || 0) !== (f.seen[i] || 0)); f.seen = c.b.slice();
  return { f: mx > 0.38 ? 1 : mx < -0.38 ? -1 : 0, d: my > 0.5, u: my < -0.6 && Math.abs(my) > Math.abs(mx), k };
}
function start(f, o, key, dir, ev) {
  let mvId = PICK[key][dir]; if (mvId === 'sig' && f.hp <= f.top * 0.25 && f.wind) { mvId = 'last'; f.wind = false; }
  if (f.st === 'run' && key !== 'G') mvId = 'fly'; go(f, mvId, ev); f.key = key;
}
function go(f, id, ev, chain) { to(f, 'atk', { mv: id, done: false, n: f.n + 1, buf: f.more || null, more: null, combo: 0 }); if (!chain) f.links = 0; ev.push({ k: 'swing', who: f.id, side: f.side, mv: id, big: MOVES[id].dmg > 14 }); }

// The newest tap counts: it takes the place of an older one that's still waiting. Only a known combo (punch, punch, heavy)
// may be tapped ahead, one more deep. Whatever is still waiting after a fifth of a second is forgotten.
const KEEP = 12, heavy = (M) => M.dmg > 14;
function tapIn(f, c) {
  if (!c.k) return false; const b = { k: c.k, t: KEEP, dir: c.d ? 'd' : c.f > 0 ? 'f' : c.f < 0 ? 'b' : 'n' }, next = f.buf && f.st === 'atk' && MOVES[f.mv].then && MOVES[f.mv].then[f.buf.k];
  if (next && MOVES[next].then && MOVES[next].then[c.k]) f.more = Object.assign(b, { ahead: true }); else { f.buf = b; f.more = null; } return true;
}
// from which frame may something else cut a move short? Missed: soon. It reached them: nearly at the end. A heavy one that was blocked: not at all
const cutAt = (f, M) => startOf(f) + M.on + Math.ceil(M.rec * (f.done === 'stop' ? (heavy(M) ? 1 : 0.8) : f.done ? 0.8 : 0.45));
function drive(s, w, f, o, c, ev) {
  f.t++; const M = f.st === 'atk' && moveOf(f), gap = hyp(o.x - f.x, o.z - f.z) || 1, C = CAST[f.who];
  if (f.st !== 'atk') f.more = null; if (!tapIn(f, c) && f.buf && --f.buf.t <= 0) { f.buf = f.more; f.more = null; }
  const fresh = c.f && c.f !== f.was, push = c.u && !f.wasUp; f.up = push ? KEEP : Math.max(0, (f.up || 0) - 1); if (c.k) f.up = 0; const up = f.up > 0; let dash = 0; if (fresh) { if (f.tap && f.tap.f === c.f && w.tick - f.tap.at < 17) dash = c.f; f.tap = { f: c.f, at: w.tick }; } f.was = c.f; f.wasUp = c.u; if (M && fresh && c.f < 0 && !c.k) f.buf = f.more = null;   // pulling back means: stop, block
  f.guard = null; f.held = c.f > 0 ? f.held + 1 : 0;
  // they look at each other, unless they're busy
  if (free(f) || f.st === 'block' || f.st === 'step' || (M && f.t <= 3)) { f.dx = (o.x - f.x) / gap; f.dz = (o.z - f.z) / gap; }
  const walk = (v) => { f.x += f.dx * v / 60; f.z += f.dz * v / 60; };
  if (free(f)) {
    if (f.buf) { const b = f.buf; return start(f, o, b.k, b.dir, ev); }
    if (up) return to(f, 'step', { up: 0 });
    if (dash < 0) return to(f, 'hop');
    if (f.st === 'run') { if (c.f <= 0 || c.d || gap < 0.95) return to(f, 'stand'); return walk(4.3 * C.walk); }
    if (c.d) { if (f.st !== 'crouch') to(f, 'crouch'); } else if (f.st === 'crouch') to(f, 'stand');
    if ((dash > 0 || f.held > 26) && gap > 1.7 && !c.d) return to(f, 'run');
    if (c.f < 0 || (!c.f && rule(s, 'guard') === 'auto')) f.guard = c.d ? 'low' : 'high';
    f.go = c.d ? 0 : c.f; if (f.go > 0 && gap > NEAR + 0.02) walk(2.4 * C.walk); if (f.go < 0) walk(-2.1 * C.walk); return;
  }
  if (f.st === 'step') { const v = 4 * C.step * Math.max(0, 1 - f.t / 14), q = f.side ? -1 : 1; f.x += -f.dz * q * v / 60; f.z += f.dx * q * v / 60; if (f.t > 5 && f.buf) return start(f, o, f.buf.k, f.buf.dir, ev); if (f.t > 14 || (f.t > 9 && (c.f || c.d))) to(f, 'stand'); return; }
  if (f.st === 'hop') { walk(-6 * Math.max(0, 1 - f.t / 14)); if (f.t > 6 && f.buf) return start(f, o, f.buf.k, f.buf.dir, ev); if (f.t > 14 || (f.t > 9 && (c.f || c.d))) to(f, 'stand'); return; }
  if (f.st === 'atk') {
    const at = startOf(f); if (f.t <= at && gap > NEAR + 0.08) walk(M.go * 60 / at);
    if (f.buf) {
      const b = f.buf, next = M.then && M.then[b.k], other = b.k !== f.key, link = f.links < 3;
      if (other && !b.ahead && f.t <= 5 && f.t < at - 2) return start(f, o, b.k, b.dir, ev);                                                    // changed your mind before it got going
      if (next && link && f.t > at && (f.done || f.t > at + M.on)) { const key = b.k; f.links++; go(f, next, ev, true); f.key = key; return; }   // the next one of a combo
      if (other && link && f.done && f.t > at) { f.links++; const n = f.links; start(f, o, b.k, b.dir, ev); f.links = n; return; }        // it reached them: any other button follows at once
      if (!f.done && f.t >= cutAt(f, M)) return start(f, o, b.k, b.dir, ev);
    }
    if (f.t >= cutAt(f, M) && f.t < whole(f)) { if (up) return to(f, 'step', { mv: null, up: 0 }); if (c.f || c.d) return to(f, c.d ? 'crouch' : 'stand', { mv: null, guard: c.f < 0 ? (c.d ? 'low' : 'high') : null }); }
    if (f.t >= whole(f)) to(f, M.duck && c.d ? 'crouch' : 'stand', { mv: null }); return;
  }
  if (f.st === 'hit' || f.st === 'block' || f.st === 'splat') { f.x += f.vx / 60; f.z += f.vz / 60; f.vx *= 0.86; f.vz *= 0.86; if (f.st === 'block') f.guard = c.d ? 'low' : f.low ? 'low' : 'high'; if (f.t >= f.stun) to(f, f.low ? 'crouch' : 'stand', { combo: 0, wall: false, low: false }); return; }
  if (f.st === 'air') {
    f.x += f.vx / 60; f.z += f.vz / 60; f.y += f.vy / 60; f.vy -= GRAV / 60;
    if (f.y <= 0 && f.vy < 0) { f.y = 0; ev.push({ k: 'floor', side: f.side, x: f.x, z: f.z }); to(f, 'down', { vx: f.vx * 0.3, vz: f.vz * 0.3 }); } return;
  }
  if (f.st === 'down') {
    f.x += f.vx / 60; f.z += f.vz / 60; f.vx *= 0.8; f.vz *= 0.8; if (f.hp <= 0) return;
    if (f.t > 22 && (c.u || f.buf || c.f || c.d || f.t > 55)) { f.combo = 0; f.wall = false; if (f.buf && f.buf.k === 'K') return go(f, 'up', ev); f.buf = null; to(f, 'rise', { roll: c.u ? 1 : 0 }); } return;
  }
  if (f.st === 'rise') { if (f.roll) { const q = f.side ? -1 : 1, v = 2.6; f.x += -f.dz * q * v / 60; f.z += f.dx * q * v / 60; } if (f.t > 17) to(f, 'stand'); return; }
  if (f.st === 'grip') { if (f.t === 26) toss(s, w, f, o, ev); if (f.t > 40) to(f, 'stand'); return; }
  if (f.st === 'held') { if (c.k && f.t < 20 && f.t > 1 && (c.k === 'G' || c.k === 'P')) { ev.push({ k: 'break', side: f.side, buzz: { [f.id]: 'score', [o.id]: 'kick' } }); for (const [p, q] of [[f, o], [o, f]]) to(p, 'block', { stun: 16, vx: -q.dx * -2.6, vz: -q.dz * -2.6, low: false }); return; } if (f.t > 60) to(f, 'stand'); }
}
function toss(s, w, f, o, ev) { if (o.st !== 'held') return; harm(s, w, f, o, MOVES.grab.dmg * (f.who === 'kofi' ? 1.25 : 1) * CAST[f.who].pow, ev, { big: true }); to(o, 'air', { y: 0.5, vy: 3.4, vx: f.dx * 1.8, vz: f.dz * 1.8, combo: 9 }); }
function harm(s, w, f, o, n, ev, more) {
  n = Math.max(1, Math.round(n)); o.hp = Math.max(0, o.hp - n); f.dealt = (f.dealt || 0) + n; ev.push(Object.assign({ k: 'smack', side: o.side, n, x: o.x, z: o.z, y: o.y, buzz: { [o.id]: 'hit', [f.id]: 'thump' } }, more));
}
// does the move that's out right now reach them, and do they stop it?
function lands(s, w, f, o, ev) {
  if (f.st !== 'atk' || f.done) return; const M = moveOf(f), at = startOf(f); if (f.t < at || f.t >= at + M.on) return;
  const ax = o.x - f.x, az = o.z - f.z, ahead = ax * f.dx + az * f.dz, off = Math.abs(ax * f.dz - az * f.dx); if (ahead < -0.2 || ahead > M.reach + CAST[f.who].far || off > (M.wide ? 1.15 : 0.36)) return;
  if (o.st === 'rise' || o.st === 'held' || o.st === 'grip') return; const air = o.st === 'air', down = o.st === 'down';
  if (M.lv === 'grab') { if (air || down || low(o) || !(free(o) || o.st === 'block' || o.st === 'atk' || o.st === 'hop')) return; f.done = true; return { f, o, grab: true }; }
  if (air && (M.lv === 'low' || o.y > 1.5)) return; if (down && (M.lv !== 'low' || o.t > 20 || o.floored)) return; if (M.lv === 'high' && !air && low(o)) return;
  f.done = true; return { f, o, M, air, down, stopped: !air && !down && (o.guard === 'high' ? M.lv !== 'low' : o.guard === 'low' ? M.lv === 'low' : false) };
}
function strike(s, w, h, ev) {
  const { f, o, M } = h;
  if (h.grab) { if (o.st === 'atk' && o.mv === 'grab') { for (const [p, q] of [[f, o], [o, f]]) to(p, 'block', { stun: 16, vx: -p.dx * 2.6, vz: -p.dz * 2.6, low: false }); ev.push({ k: 'break', side: o.side }); return; } to(f, 'grip', { mv: null }); to(o, 'held', { mv: null, buf: null }); ev.push({ k: 'grab', side: o.side, buzz: { [o.id]: 'thump' } }); return; }
  const push = (v) => ({ vx: f.dx * v * 6, vz: f.dz * v * 6 });
  if (h.stopped) { f.done = 'stop'; w.stop = 3; const chip = M.dmg > 20 ? 2 : 0; if (chip) o.hp = Math.max(1, o.hp - chip); to(o, 'block', Object.assign({ stun: M.blk, low: o.guard === 'low', mv: null }, push(M.push * 0.7 + 0.12))); ev.push({ k: 'stop', side: o.side, x: o.x, z: o.z, low: o.low, buzz: { [o.id]: 'kick' } }); return; }
  const counter = o.st === 'atk' && !h.air && !h.down && o.t < startOf(o), n = o.combo, scale = n ? Math.max(0.25, 0.72 * Math.pow(0.82, n - 1)) : 1; o.combo++;
  harm(s, w, f, o, M.dmg * CAST[f.who].pow * scale * (counter ? 1.25 : 1) * (h.down ? 0.6 : 1), ev, { lv: M.lv, big: M.dmg > 14 && !n, combo: o.combo, counter, mv: f.mv }); w.stop = M.dmg > 14 && !n ? 8 : 4;
  if (o.hp <= 0) { to(o, 'air', Object.assign({ mv: null }, push(0.55), { vy: 4.2 })); return; }
  if (h.down) { o.floored = true; return; } o.floored = false;
  if (M.lift && !h.air) f.t += 16;                       // it landed: time to follow up. Blocked, it stays as slow as it was
  if (M.lift && !h.air) return void to(o, 'air', Object.assign({ mv: null }, push(0.12), { vy: M.lift }));
  if (h.air) return void to(o, 'air', Object.assign({ mv: null }, push(0.2 + n * 0.05), { vy: Math.max(1.2, 4.1 - n * 0.55), y: Math.max(0.35, o.y) }));
  if (M.fall || (M.trip && counter)) return void to(o, 'air', Object.assign({ mv: null }, push(M.push), { vy: M.trip ? 2.2 : 2.9 }));
  if (o.combo > 5) return void to(o, 'air', Object.assign({ mv: null }, push(0.4), { vy: 2.9 }));   // enough: down they go
  to(o, 'hit', Object.assign({ stun: M.hit + (counter ? 6 : 0), lv: M.lv, low: false, mv: null }, push(M.push)));
}
function tick(s, ctx, inputs, ev) {
  const w = s.w, [A, B] = two(w); w.tick = (w.tick || 0) + 1; w.t++;
  if (w.stage === 'intro') { for (const f of [A, B]) if (!isBot(f.id)) wants(ctx, f, inputs[f.id]); if (w.t === 6) ev.push({ k: 'bell', n: w.round }); if (w.t >= (w.round === 1 ? 130 : 95)) { w.stage = 'live'; w.t = 0; ev.push({ k: 'fight' }, { k: 'view' }); } return; }
  const live = w.stage === 'live', c = [A, B].map((f, i) => (!live ? { f: 0 } : isBot(f.id) ? think(s, w, f, i ? A : B) : wants(ctx, f, inputs[f.id])));
  if (w.stop > 0) { w.stop--; [A, B].forEach((f, i) => { tapIn(f, c[i]); }); return; }
  drive(s, w, A, B, c[0], ev); drive(s, w, B, A, c[1], ev);
  if (live) [lands(s, w, A, B, ev), lands(s, w, B, A, ev)].filter(Boolean).forEach((h, i, l) => { if (i && (h.grab || l[0].grab)) return; strike(s, w, h, ev); });
  // two bodies can't share a place, and nobody leaves the ring
  const dx = B.x - A.x, dz = B.z - A.z, d = hyp(dx, dz) || 0.01, over = NEAR - d; if (over > 0 && ![A, B].some(f => f.st === 'down' || f.y > 0.9)) { A.x -= dx / d * over / 2; A.z -= dz / d * over / 2; B.x += dx / d * over / 2; B.z += dz / d * over / 2; }
  for (const [f, o] of [[A, B], [B, A]]) {
    const r = hyp(f.x, f.z); if (r <= R - 0.4) continue; const fast = hyp(f.vx, f.vz) > 1.6; f.x *= (R - 0.4) / r; f.z *= (R - 0.4) / r;
    if (live && fast && !f.wall && f.hp > 0 && (f.st === 'air' || f.st === 'hit') && f.combo && f.combo < 7) { f.wall = true; to(f, 'splat', { y: 0, vx: 0, vz: 0, stun: 42, low: false }); f.hp = Math.max(1, f.hp - 4); ev.push({ k: 'wall', side: f.side, x: f.x, z: f.z, buzz: { [f.id]: 'hit' } }); }
  }
  for (const f of [A, B]) { f.log = f.log || []; f.log.push([f.st, f.mv, f.t, f.n]); if (f.log.length > 30) f.log.shift(); }
  if (live) {
    if (s.clock) w.left -= 1 / 60; const dead = [A, B].filter(f => f.hp <= 0), late = s.clock && w.left <= 0; if (!dead.length && !late) return;
    const a = A.hp / A.top, b = B.hp / B.top, win = a === b ? null : a > b ? A : B; w.stage = 'done'; w.t = 0; w.left = Math.max(0, w.left); w.end = { win: win ? win.id : null, how: dead.length ? 'ko' : 'time', clean: win && win.hp === win.top };
    if (win) win.wins++; else w.draws++; if (dead.length) w.slow = 70; const L = win && (win === A ? B : A); ev.push({ k: dead.length ? 'ko' : 'time', side: L ? L.side : 0, buzz: win ? { [L.id]: 'pop', [win.id]: 'score' } : {} });
  } else { const v = w.end.win && w.pots[w.end.win]; if (v && w.t > 45 && free(v)) to(v, 'cheer'); if (w.t > 170) { if ([A, B].some(f => f.wins >= s.rounds) || w.draws > 3) finish(s, ctx, ev); else round(s); ev.push({ k: 'view' }); } }
}
function step(s, ctx, inputs, dt) {
  const w = s.w, ev = []; if (s.phase !== 'play' || !w) return ev;
  w.acc += dt * (w.slow > 0 ? 0.35 : 1); if (w.slow > 0) w.slow -= dt * 60;
  while (w.acc >= 1 / 60 && s.phase === 'play') { w.acc -= 1 / 60; tick(s, ctx, inputs, ev); } return ev;
}

// ---------- the computer: it sees what you did a moment ago, like a person would ----------
const minds = new WeakMap();
function think(s, w, f, o) {
  const m = minds.get(f) || {}; if (!minds.has(f)) { minds.set(f, m); Object.assign(m, { plan: null, wait: 20, n: -1 }); } const K = SKILL[f.skill || s.skill] || SKILL.normal, rnd = Math.random, gap = hyp(o.x - f.x, o.z - f.z), out = { f: 0 };
  const L = o.log || [], was = L[Math.max(0, L.length - K.see)] || ['stand', null, 0, 0], M = was[0] === 'atk' && MOVES[was[1]];
  if (f.st === 'held') { if (m.held !== w.tick - f.t) { m.held = w.tick - f.t; m.tech = rnd() < K.tech ? 6 + Math.floor(rnd() * 12) : 99; } if (f.t === m.tech) out.k = 'G'; return out; }
  if (f.st === 'down') { if (f.t > 24) { if (rnd() < 0.05) out.k = 'K'; else if (rnd() < 0.06) out.u = true; else if (rnd() < 0.08) out.f = -1; } return out; }
  // something is coming: once per attack, decide what to do about it
  if (M && was[3] !== m.n) { m.n = was[3]; m.act = null; if (rnd() < K.guard && gap < M.reach + 0.7) { const right = rnd() < K.right; m.act = M.lv === 'grab' ? 'duck' : !M.wide && rnd() < 0.18 ? 'step' : M.lv === 'high' && rnd() < 0.2 ? 'duck' : (M.lv === 'low') === right ? 'low' : 'high'; m.for = 26; } }
  if (m.act) { if (--m.for <= 0 || (o.st !== 'atk' && f.st !== 'block')) m.act = null; else { if (m.act === 'step') { out.u = true; m.act = null; } else if (m.act === 'duck') out.d = true; else { out.f = -1; out.d = m.act === 'low'; } } }
  const open = o.st === 'atk' && o.t > startOf(o) + moveOf(o).on ? whole(o) - o.t : 0;
  if (free(f) && open > 15 && gap < 1.35 && m.p !== o.n) { m.p = o.n; if (rnd() < K.punish) { m.act = null; return open > 17 && rnd() < 0.6 ? { f: 0, d: true, k: 'H' } : { f: 1, k: 'P' }; } }
  if (o.st === 'air' && o.hp > 0) { if (free(f) && o.y < 1.25 && o.vy < 0.5 && gap < 1.5 && m.air !== o.combo) { m.air = o.combo; if (rnd() < K.combo) return o.combo > 3 ? { f: 1, k: 'K' } : { f: 0, k: rnd() < 0.5 ? 'P' : 'K' }; } return gap > 1 ? { f: 1 } : out; } m.air = 0;
  if (o.st === 'splat' && free(f) && gap < 1.6 && rnd() < K.combo * 0.3) return { f: 0, k: 'H' };
  if (f.st === 'atk') { const N = moveOf(f); if (N.then && f.done && f.t === startOf(f) + 3 && rnd() < K.combo * 0.8 + 0.15) { const k = Object.keys(N.then); out.k = k[Math.floor(rnd() * k.length)]; } return out; }
  if (m.act || !free(f)) return out;
  if (o.st === 'down' || o.st === 'rise') { if (gap < 1.5) out.f = -1; return out; }
  if (--m.wait > 0) { if (m.plan === 'in') out.f = gap > 1.15 ? 1 : 0; else if (m.plan === 'out') out.f = -1; return out; }
  m.wait = Math.round(K.idle * (0.5 + rnd())); const r = rnd();
  if (gap > 1.95) { m.plan = r < 0.85 ? 'in' : null; if (r > 0.95) out.u = true; return out; }
  if (gap > 1.35) { m.plan = r < 0.4 ? 'in' : r < 0.52 ? 'out' : null; return r > 0.78 ? { f: 1, k: rnd() < 0.7 ? 'K' : 'H' } : r > 0.7 ? { f: 0, k: 'K' } : r > 0.64 ? { u: true, f: 0 } : out; }
  m.plan = rnd() < 0.3 ? 'out' : null; return r < 0.3 ? { f: 0, k: 'P' } : r < 0.42 ? { f: 1, k: 'P' } : r < 0.53 ? { f: 0, d: true, k: 'K' } : r < 0.6 ? { f: 0, d: true, k: 'P' } : r < 0.72 ? { f: 0, k: 'G' } : r < 0.79 ? { f: 0, k: 'K' } : r < 0.84 ? { f: -1, k: 'K' } : r < 0.89 ? { f: 1, k: 'H' } : r < 0.92 ? { f: 0, d: true, k: 'H' } : r < 0.96 ? { f: 0, u: true } : out;
}

// ---------- the evening: who's next ----------
const names = (s, ctx, id) => (isBot(id) ? 'Computer' : ctx.name(id)), solo = (s) => s.pids.length === 1;
function finish(s, ctx, ev) {
  const w = s.w, [A, B] = two(w), win = A.wins === B.wins ? (A.dealt || 0) >= (B.dealt || 0) ? A : B : A.wins > B.wins ? A : B, lose = win === A ? B : A; ended(s, ctx, win.id, lose.id, `${win.wins} rounds to ${lose.wins}`); ev.push({ k: 'end' }, { k: 'view' });
}
function ended(s, ctx, win, lose, sub) {
  s.won[win] = (s.won[win] || 0) + 1; s.last = { win, lose, sub, who: s.pick[win], loser: s.pick[lose] }; s.ready = []; Object.entries(s.guess).forEach(([p, v]) => { if (v === win) s.right[p] = (s.right[p] || 0) + 1; });
  s.sfxN = (s.sfxN || 0) + 1; s.sfx = { n: s.sfxN, kind: 'win' };
  if (solo(s)) { if (isBot(win)) { s.phase = 'next'; return; } s.beaten.push(s.pick[lose]); if (s.beaten.length >= s.ladder.length) { s.phase = 'over'; return; } s.pick[lose] = s.ladder[s.beaten.length]; s.phase = 'next'; return; }
  if (s.won[win] >= s.target) { s.phase = 'over'; return; } s.line = s.line.filter(p => p !== lose).concat(lose); s.phase = 'next';
}
function begin(s, ctx) {
  s.won = {}; s.right = {}; s.last = null; s.ready = []; s.guess = {}; s.beaten = []; s.w = null; s.line = ctx.shuffle(s.pids); if (solo(s) || s.bot === 'yes') s.line.push('bot'); if (solo(s)) s.line = [s.pids[0], 'bot'];
  s.pids.forEach(p => { s.pick[p] = s.pick[p] || ctx.pick(Object.keys(CAST)); }); s.ladder = ctx.shuffle(Object.keys(CAST).filter(k => k !== s.pick[s.pids[0]])); s.pick.bot = solo(s) ? s.ladder[0] : ctx.pick(Object.keys(CAST)); s.phase = 'next';
}
function set(s, ctx) { fight(s, ctx); if (solo(s)) { const b = s.w.pots.bot, i = s.beaten.length; b.skill = s.skill === 'easy' ? (i > 3 ? 'normal' : 'easy') : s.skill === 'hard' ? (i < 1 ? 'normal' : 'hard') : i < 1 ? 'easy' : i > 3 ? 'hard' : 'normal'; } }

const title = 'Battle Legend';
const NUMS = { rounds: N.R(1, 5), clock: N.R(20, 99, { words: { 0: 'No limit' }, stops: [0, 20, 30, 45, 60, 75, 90, 99], unit: 'sec' }), target: N.R(1, 10) };
const box = (s, key, label) => N.num(label, s[key], NUMS[key], { type: 'set', key });
const seg = (s) => [box(s, 'rounds', 'Rounds to win a fight'), box(s, 'clock', 'Time for a round')].concat(solo(s) ? [] : box(s, 'target', 'Fights to win the night')).concat((solo(s) ? [] : [['bot', 'The computer', [['no', 'Stays out'], ['yes', 'Joins the line']]]]).concat(
  solo(s) || s.bot === 'yes' ? [['skill', 'The computer plays', [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']]]] : [], [['place', 'Where', [['any', 'Surprise us']].concat(Object.entries(PLACES))]])
  .map(([key, label, o]) => ({ t: 'seg', label, items: o.map(([v, l]) => ({ label: l, selected: s[key] === v, act: { type: 'set', key, v } })) })));
const roster = (s, ctx, me) => ({ t: 'roster', title: me ? 'Pick your fighter' : null, items: Object.entries(CAST).map(([id, C]) => ({ id, name: C.name, job: C.job, like: me ? C.like : '', color: C.color, sig: C.sig, stats: [['Power', Math.round((C.pow - 0.88) * 26)], ['Speed', 3 + C.quick + (C.walk > 1.1 ? 1 : C.walk < 0.88 ? -1 : 0)], ['Reach', 2 + Math.round(C.far * 19)], ['Health', Math.round((C.hp - 134) / 3.6)]].map(([n, v]) => [n, Math.max(1, Math.min(5, v))]), on: me && s.pick[me] === id, by: me ? [] : s.pids.filter(p => s.pick[p] === id).map(p => ({ name: ctx.name(p), color: ctx.color(p) })), act: me ? { type: 'pick', v: id } : null })) });
const HOW = [['Left thumb', 'forward and back; down ducks; up steps aside'], ['👊 Punch', 'quick. Punch, punch, heavy is a combo'], ['🦵 Kick', 'further. With down: a sweep they must duck to block'], ['💥 Heavy', 'slow and hard. With down: throws them in the air, so you can hit them again'], ['🤝 Grab', 'beats blocking. Grabbed? Tap grab or punch at once'], ['Hold back', 'blocks. Hold back and down for low kicks']].map(([text, sub]) => ({ text, sub }));
const moveList = (who) => ({ t: 'list', title: `${CAST[who].name}’s moves`, items: KEYS.slice(0, 3).flatMap(k => ['n', 'f', 'd', 'b'].map(d => { const id = PICK[k][d], M = Object.assign({}, MOVES[id], id === 'sig' ? SIG[who] : null); return { text: `${{ n: '', f: 'Forward + ', d: 'Down + ', b: 'Back + ' }[d]}${{ P: '👊', K: '🦵', H: '💥' }[k]} ${id === 'sig' ? CAST[who].sig : M.name}`, sub: [M.lv, M.lift ? 'throws them up' : M.fall ? 'knocks them down' : '', M.wide ? 'catches a step aside' : ''].filter(Boolean).join(' · '), right: String(Math.round(M.dmg * CAST[who].pow)) }; })) });
const table = (s, ctx) => ({ t: 'list', title: 'Fights won', items: s.pids.concat(s.line.filter(isBot)).sort((a, b) => (s.won[b] || 0) - (s.won[a] || 0)).map(p => ({ text: names(s, ctx, p), sub: s.right[p] ? `guessed right ${s.right[p]} time${s.right[p] === 1 ? '' : 's'}` : '', right: String(s.won[p] || 0), color: isBot(p) ? '#b9c0cc' : ctx.color(p) })) });
const versus = (s, ctx) => ({ t: 'versus', place: s.place === 'any' ? null : PLACES[s.place], where: s.place === 'any' ? null : s.place, items: s.line.slice(0, 2).map(p => ({ id: s.pick[p], name: names(s, ctx, p), fighter: CAST[s.pick[p]].name, tone: CAST[s.pick[p]].color, job: CAST[s.pick[p]].job, color: isBot(p) ? '#b9c0cc' : ctx.color(p), ready: isBot(p) || s.ready.includes(p) })), alt: s.pick[s.line[0]] === s.pick[s.line[1]] });
const lastly = (s, ctx) => (s.last ? { t: 'banner', cls: 'info', text: `${names(s, ctx, s.last.win)} beat ${names(s, ctx, s.last.lose)}, ${s.last.sub}` } : null);

module.exports = {
  id: 'fight', mood: 'action', name: title, tagline: 'One against one. Winner stays on', min: 1, max: 8, time: '5–20 min', wide: true, step, cast: CAST, moves: MOVES, places: PLACES, ringSize: R, startOf, moveOf,
  about: 'A one-against-one fighting game like Tekken, with your phone as the controller. Six fighters, combos, side-steps and throws, against a friend or the computer. With more people, the winner stays on. The laptop runs the game; an HDMI cable is best, as casting adds a delay.',
  okState: (s) => 'rounds' in s && !!s.pick && (s.phase === 'setup' || Array.isArray(s.line)) && (s.phase !== 'play' || !!(s.w && s.w.fight)),
  create(pids, ctx) { const s = { pids, phase: 'setup', rounds: 2, clock: 60, target: pids.length > 1 ? 3 : 1, bot: 'no', skill: 'normal', place: 'any', pick: {}, w: null, line: [], won: {}, right: {}, guess: {}, ready: [], beaten: [], ladder: [], last: null }; const all = ctx.shuffle(Object.keys(CAST)); pids.forEach((p, i) => { s.pick[p] = all[i % all.length]; }); return s; },
  action(s, pid, m, ctx) {
    const mine = s.pids.includes(pid);
    if (m.type === 'pick' && mine && CAST[m.v] && s.phase !== 'play' && !(s.phase === 'next' && s.ready.includes(pid))) { s.pick[pid] = m.v; return; }
    if (s.phase === 'play') { if (m.type === 'guess' && mine && !s.w.ids.includes(pid) && s.w.ids.includes(m.v)) { if (s.w.round > 1) return 'Too late: guess in the first round'; s.guess[pid] = m.v; } return; }
    if (s.phase === 'next') {
      if (m.type === 'ready' && s.line.slice(0, 2).includes(pid) && !s.ready.includes(pid)) s.ready.push(pid);
      if ((m.type === 'go' && ctx.isHost(pid)) || (m.type === 'ready' && s.line.slice(0, 2).every(p => isBot(p) || s.ready.includes(p)))) set(s, ctx);
      if (m.type === 'stop' && ctx.isHost(pid)) s.phase = s.last ? 'over' : 'setup'; return;
    }
    if (!ctx.isHost(pid)) return;
    if (s.phase === 'setup') {
      if (m.type === 'set') { const has = (o) => Object.prototype.hasOwnProperty.call(o, m.key), ok = { bot: ['no', 'yes'], skill: Object.keys(SKILL), place: ['any', ...Object.keys(PLACES)] }; if (has(NUMS)) { const v = N.fit(m.v, NUMS[m.key]); if (v !== null) s[m.key] = v; } else if (has(ok) && ok[m.key].includes(m.v)) s[m.key] = m.v; }
      if (m.type === 'begin') begin(s, ctx); return;
    }
    if (s.phase === 'over') { if (m.type === 'again') begin(s, ctx); if (m.type === 'setup') { s.phase = 'setup'; s.w = null; } }
  },
  // somebody who leaves in the middle of a fight has lost it
  remove(s, pid) {
    const ctx = { shuffle: l => l, pick: l => l[0] }, fighting = s.phase === 'play' && s.w.ids.includes(pid), other = fighting && s.w.ids.find(p => p !== pid); s.pids = s.pids.filter(p => p !== pid); delete s.pick[pid]; if (!s.pids.length) return; if (s.phase === 'setup') return;
    s.line = s.line.filter(p => p !== pid); s.ready = s.ready.filter(p => p !== pid); [s.won, s.right, s.guess].forEach(o => delete o[pid]); Object.keys(s.guess).forEach(k => { if (s.guess[k] === pid) delete s.guess[k]; }); if (s.last && (s.last.win === pid || s.last.lose === pid)) s.last = null;
    if (fighting) { s.w = null; s.phase = 'next'; s.ready = []; if (!isBot(other)) s.won[other] = (s.won[other] || 0) + 1; if (s.won[other] >= s.target) s.phase = 'over'; }
    if (s.line.length < 2) { if (!s.line.some(isBot)) s.line.push('bot'); if (!s.line.some(p => !isBot(p))) s.line.unshift(s.pids[0]); s.ladder = Object.keys(CAST).filter(k => k !== s.pick[s.pids[0]]); s.beaten = []; s.pick.bot = s.ladder[0]; }
  },
  tv(s, ctx) {
    if (s.phase === 'setup') return { title, components: [Object.assign(roster(s, ctx), { title: solo(s) ? '🥊 You against all of them' : s.pids.length > 2 ? '🥊 Winner stays on' : '🥊 One against one', sub: solo(s) ? 'Beat the other five, one after the other. They get better.' : `Win ${s.target} fight${s.target === 1 ? '' : 's'} to win the night.` }), ...seg(s), { t: 'banner', cls: 'info', text: 'Best with this laptop plugged into the TV by HDMI. Casting or AirPlay works, but you’ll feel a delay.' }, { t: 'buttons', items: [{ label: 'Start', cls: 'primary', act: { type: 'begin' } }] }] };
    if (s.phase === 'next') return { title, components: [lastly(s, ctx), versus(s, ctx), solo(s) ? { t: 'p', cls: 'muted', text: `Beaten: ${s.beaten.length} of ${s.ladder.length}` } : { t: 'p', cls: 'muted', text: s.line.length > 2 ? `Then: ${s.line.slice(2).map(p => names(s, ctx, p)).join(', ')}` : `First to ${s.target}` }, { t: 'steps', across: true, items: [{ title: 'Left thumb', text: 'Back blocks, down ducks, up steps aside.' }, { title: 'Mix it up', text: 'High, middle and low. They have to guess which to block.' }, { title: 'Grab a blocker', text: 'Grabbed yourself? Tap grab at once.' }] }, solo(s) ? null : table(s, ctx), { t: 'buttons', items: [{ label: 'Fight!', cls: 'primary', act: { type: 'go' } }] }].filter(Boolean) };
    if (s.phase === 'over') return { title, components: [over(s, ctx), solo(s) ? null : table(s, ctx), again].filter(Boolean) };
    return { title, components: [{ t: 'arena', kind: 'fight' }] };
  },
  phone(s, pid, ctx) {
    const host = ctx.isHost(pid), mine = s.pids.includes(pid);
    if (s.phase === 'setup') return { title, components: [mine ? roster(s, ctx, pid) : null, ...(host ? [...seg(s), { t: 'buttons', items: [{ label: 'Start', cls: 'primary', act: { type: 'begin' } }] }] : [{ t: 'p', cls: 'muted', text: 'Waiting for the VIP to start…' }]), { t: 'list', title: 'Controls', items: HOW }].filter(Boolean) };
    if (s.phase === 'next') {
      const up = s.line.slice(0, 2).includes(pid), set = s.ready.includes(pid);
      return { title: up ? 'You’re up!' : 'Next fight', components: [{ t: 'big', label: up ? 'You’re up' : 'Next fight', text: up ? `Against ${names(s, ctx, s.line.find((p, i) => i < 2 && p !== pid))}` : s.line.slice(0, 2).map(p => names(s, ctx, p)).join(' against '), sub: up ? (set ? 'Turn your phone sideways and watch the TV.' : 'Pick your fighter, then tap ready.') : mine ? `You’re number ${s.line.indexOf(pid) - 1} in the line` : '' }, up && !set ? { t: 'buttons', items: [{ label: 'Ready', cls: 'primary', act: { type: 'ready' } }] } : null, mine && !set ? roster(s, ctx, pid) : null, host ? { t: 'buttons', small: true, items: [{ label: 'Start the fight now', act: { type: 'go' } }, { label: s.last ? 'Stop here' : 'Back to the setup', act: { type: 'stop' } }] } : null, mine ? moveList(s.pick[pid]) : null].filter(Boolean) };
    }
    if (s.phase === 'over') return { title: 'Game over', components: [over(s, ctx), solo(s) ? null : table(s, ctx), host ? again : null].filter(Boolean) };
    const f = s.w.pots[pid]; if (f) return { title, components: [{ t: 'pad', mode: 'fight', side: f.side, color: f.color }, moveList(f.who)] };
    const late = s.w.round > 1; return { title: 'Who wins?', components: [{ t: 'big', label: late ? 'Watch the TV' : 'Who wins this one?', text: late && s.guess[pid] ? `You say ${names(s, ctx, s.guess[pid])}` : '🥊' }, late || !mine ? null : { t: 'choice', items: s.w.ids.map(id => ({ label: names(s, ctx, id), sub: CAST[s.w.pots[id].who].name, selected: s.guess[pid] === id, act: { type: 'guess', v: id } })) }].filter(Boolean) };
  },
};
const again = { t: 'buttons', items: [{ label: 'Again', cls: 'primary', act: { type: 'again' } }, { label: 'Change the setup', act: { type: 'setup' } }] };
function over(s, ctx) { if (solo(s)) { const all = s.beaten.length >= s.ladder.length; return { t: 'big', label: 'Game over', text: all ? '🏆 You beat them all!' : `You beat ${s.beaten.length} of ${s.ladder.length}` }; } const id = Object.keys(s.won).sort((a, b) => s.won[b] - s.won[a])[0]; return { t: 'big', label: 'The night is over', text: id ? `🏆 ${names(s, ctx, id)} wins!` : 'Nobody won', sub: id ? `${s.won[id]} fight${s.won[id] === 1 ? '' : 's'} won, last with ${CAST[s.pick[id]].name}` : '', color: id && !isBot(id) ? ctx.color(id) : undefined }; }
module.exports.test = { CAST, MOVES, PICK, SIG, SKILL, PLACES, R, NEAR, two, tick, stand, fight, begin, startOf, whole, think, isBot };
