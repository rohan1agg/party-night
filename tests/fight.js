// Rule checks for Battle Legend. Run: npm test
const assert = require('assert'); let n = 0; const ok = (name, f) => { f(); n++; console.log('✓ ' + name); };
const F = require('../bundle/games/fight'), T = F.test, { bout } = require('./fight-sim');
const ctx = { isHost: p => p === 'p0' || p === 'tv', now: () => 1000, name: p => p, color: () => '#ff0000', pick: l => l[0], shuffle: l => l.slice() }, P = k => [...Array(k)].map((_, i) => 'p' + i);
const setup = (k, o, rules) => { const s = F.create(P(k), ctx); s.rules = Object.assign({ guard: 'back' }, rules); Object.assign(s, o); s.pids.forEach(p => { s.pick[p] = 'lupe'; }); F.action(s, 'tv', { type: 'begin' }, ctx); return s; };
const ring = (o, rules) => { const s = setup(2, o, rules); F.action(s, 'p0', { type: 'go' }, ctx); const i = { p0: hand(), p1: hand() }; run(s, i, 131); assert.equal(s.w.stage, 'live'); const [a, b] = T.two(s.w); return { s, i, a, b }; };
const hand = () => ({ mx: 0, my: 0, ax: 0, ay: 0, b: [0, 0, 0, 0], at: 1000, gap: 0 });
function run(s, i, k) { const ev = []; for (let j = 0; j < k; j++) ev.push(...F.step(s, ctx, i, 1 / 60 + 1e-9)); return ev; }
const near = (a, b, gap) => { Object.assign(a, { x: -gap / 2, z: 0 }); Object.assign(b, { x: gap / 2, z: 0 }); }, tap = (c, k) => { c.b[{ P: 0, K: 1, H: 2, G: 3 }[k]]++; }, got = (ev, k) => ev.filter(e => e.k === k);
// one attack against somebody doing something: what comes of it
const trial = (k, dir, foe, gap = 0.75, rules) => { const { s, i, a, b } = ring({}, rules); near(a, b, gap); Object.assign(i.p1, foe); run(s, i, 8); near(a, b, gap); Object.assign(i.p0, dir); tap(i.p0, k); const ev = run(s, i, 40); return { ev, a, b, s, i }; };

ok('high, middle, low and grabs: each one has an answer', () => {
  const back = { mx: 1 }, duck = { my: 1 }, low = { mx: 0.6, my: 0.8 }, down = { my: 1 };   // the second fighter is on the right, so away is right
  assert(got(trial('P', {}, {}).ev, 'smack').length, 'a jab lands'); assert(got(trial('P', {}, back).ev, 'stop').length, 'and can be blocked'); assert(!got(trial('P', {}, duck).ev, 'smack').length, 'and ducked');
  assert(got(trial('K', {}, back).ev, 'stop').length); assert(got(trial('K', {}, duck).ev, 'smack').length, 'a middle kick beats ducking'); assert(got(trial('K', {}, low).ev, 'smack').length, 'even with a low guard');
  assert(got(trial('K', down, back).ev, 'smack').length, 'a sweep goes under a standing guard'); assert(got(trial('K', down, low).ev, 'stop').length, 'a low guard stops it');
  let r = trial('G', {}, back, 0.8); assert(got(r.ev, 'grab').length, 'a grab beats blocking'); assert(r.b.hp < r.b.top); assert(!got(trial('G', {}, duck, 0.8).ev, 'grab').length, 'but not ducking');
  assert(!got(trial('P', {}, {}, 2).ev, 'smack').length, 'too far away'); assert(got(trial('P', {}, {}, 0.75, { guard: 'auto' }).ev, 'stop').length, 'with the easy rule, standing still blocks'); assert(got(trial('K', down, {}, 0.75, { guard: 'auto' }).ev, 'smack').length, 'but not low kicks');
});
ok('grabs can be broken, and mirrored controls work from both sides', () => {
  const { s, i, a, b } = ring(); near(a, b, 0.8); tap(i.p0, 'G'); let ev = run(s, i, 16); assert.equal(b.st, 'held'); tap(i.p1, 'G'); ev = run(s, i, 5); assert(got(ev, 'break').length); assert.equal(b.hp, b.top); run(s, i, 40);
  near(a, b, 3); i.p0.mx = 1; i.p1.mx = -1; const d = b.x - a.x; run(s, i, 20); assert(b.x - a.x < d - 0.8, 'both walk forward'); i.p0.mx = -1; i.p1.mx = 1; run(s, i, 10); assert.equal(a.guard, 'high'); assert.equal(b.guard, 'high');
});
ok('a step aside dodges straight attacks, not wide ones', () => {
  for (const [k, dir, hit] of [['H', {}, 0], ['K', { mx: -1 }, 1]]) { const { s, i, a, b } = ring(); near(a, b, 1.1); Object.assign(i.p0, dir); tap(i.p0, k); run(s, i, hit ? 1 : 5); i.p1.my = -1; const ev = run(s, i, 2); i.p1.my = 0; ev.push(...run(s, i, 24)); assert(Math.abs(b.z) > 0.36, 'really moved'); assert.equal(got(ev, 'smack').length, hit, k); }
});
ok('combos, launching, juggling and counters', () => {
  let { s, i, a, b } = ring(); near(a, b, 0.9); tap(i.p0, 'P'); const ev = run(s, i, 8); tap(i.p0, 'P'); ev.push(...run(s, i, 12)); tap(i.p0, 'H'); ev.push(...run(s, i, 60)); assert.deepEqual(got(ev, 'smack').map(e => e.mv), ['jab', 'cross', 'hook']); assert.deepEqual(got(ev, 'smack').map(e => e.combo), [1, 2, 3]); assert(got(ev, 'smack')[1].n < 8, 'later hits do less');
  ({ s, i, a, b } = ring()); near(a, b, 0.9); const fast = []; for (const k of ['P', 'P', 'H']) { tap(i.p0, k); fast.push(...run(s, i, 4)); } fast.push(...run(s, i, 80)); assert.equal(got(fast, 'smack').length, 3, 'tapped in advance'); assert(a.st !== 'atk', 'and no more than was tapped');
  ({ s, i, a, b } = ring()); near(a, b, 0.9); i.p0.my = 1; tap(i.p0, 'H'); run(s, i, 24); assert.equal(b.st, 'air'); assert(b.y > 0.2); i.p0.my = 0; const top = b.hp; run(s, i, 22); tap(i.p0, 'K'); run(s, i, 30); assert(b.hp < top, 'hit again in the air'); run(s, i, 130); assert.equal(b.y, 0); assert(['stand', 'rise', 'down'].includes(b.st)); assert.equal(b.combo === 0 || b.st === 'down', true);
  ({ s, i, a, b } = ring()); near(a, b, 1); tap(i.p1, 'H'); run(s, i, 4); tap(i.p0, 'P'); assert(got(run(s, i, 16), 'smack')[0].counter);
});
ok('the newest tap answers at once: nothing waits for the last move to finish', () => {
  // [first button, frames until the next tap, the next one, how far apart, frames it may take]
  const next = (k, wait, then, gap, foe) => { const { s, i, a, b } = ring(); Object.assign(i.p1, foe || {}); run(s, i, 3); near(a, b, gap); tap(i.p0, k); run(s, i, 1); const was = a.n; run(s, i, wait); if (then === 'back') i.p0.mx = -1; else if (then === 'aside') i.p0.my = -1; else tap(i.p0, then); let n = 0; while (n < 99 && !(then === 'back' ? a.guard : then === 'aside' ? a.st === 'step' : a.n !== was)) { run(s, i, 1); n++; } return { n, a, b, s, i }; };
  for (const [k, wait, then, gap, most] of [['P', 2, 'K', 0.8, 1], ['P', 14, 'H', 0.8, 2], ['K', 18, 'P', 0.8, 2], ['K', 18, 'G', 0.8, 2], ['P', 10, 'P', 3, 7], ['H', 24, 'P', 3, 9], ['H', 24, 'back', 3, 9], ['P', 10, 'aside', 3, 7]]) { const r = next(k, wait, then, gap); assert(r.n <= most, `${k} then ${then}: ${r.n} frames`); }
  assert(next('H', 24, 'back', 0.8, { mx: 1 }).n > 15, 'a blocked heavy still leaves you open');
  const { s, i, a, b } = ring(); near(a, b, 3); tap(i.p0, 'H'); run(s, i, 23); tap(i.p0, 'P'); run(s, i, 5); tap(i.p0, 'K'); let ev = run(s, i, 60); assert.deepEqual(got(ev, 'swing').map(e => e.mv), ['kick'], 'an older tap gives way to the newest');
  const q = ring(); near(q.a, q.b, 0.9); let most = 0; for (let k = 0; k < 300; k++) { if (k % 5 === 0) tap(q.i.p0, 'PK'[k / 5 % 2]); ev = run(q.s, q.i, 1); got(ev, 'smack').forEach(e => { most = Math.max(most, e.combo); }); } assert(most <= 10 && q.b.hp > 0, `mashing doesn't go on for ever: ${most} hits, ${q.b.hp} left`);
});
ok('second wind once a round, health, time and rounds', () => {
  let { s, i, a, b } = ring({ rounds: 2 }); near(a, b, 1); a.hp = 20; i.p0.mx = 1; tap(i.p0, 'H'); run(s, i, 3); assert.equal(a.mv, 'last'); i.p0.mx = 0; run(s, i, 90); near(a, b, 1); i.p0.mx = 1; tap(i.p0, 'H'); run(s, i, 3); assert.equal(a.mv, 'sig'); run(s, i, 90);
  i.p0.mx = 0; b.hp = 1; run(s, i, 80); near(a, b, 0.9); b.st = 'stand'; tap(i.p0, 'P'); const ev = run(s, i, 20); assert(got(ev, 'ko').length); assert.equal(a.wins, 1); assert.equal(ev.find(e => e.k === 'ko').buzz.p1, 'pop'); run(s, i, 500); assert.equal(s.w.round, 2); assert.deepEqual([a.hp, b.hp], [a.top, b.top]);
  s.w.left = 0.01; a.hp = 50; run(s, i, 2); assert.equal(b.wins, 1); assert.equal(s.w.end.how, 'time'); run(s, i, 280); s.w.left = 0.01; run(s, i, 2); assert.equal(s.w.end.win, null, 'exactly level'); assert.equal(a.wins + b.wins, 2);
  assert(ring({}, { health: 'long' }).a.top > ring({}, { health: 'short' }).a.top);
});
ok('nobody leaves the ring, and the ropes hold', () => { const { s, i, a, b } = ring(); Object.assign(a, { x: 3.6, z: 0 }); Object.assign(b, { x: 4.6, z: 0 }); tap(i.p0, 'K'); i.p0.mx = 1; const ev = run(s, i, 40); assert(got(ev, 'wall').length); assert(Math.hypot(b.x, b.z) <= T.R - 0.39); run(s, i, 100); });
ok('winner stays on, guesses, leaving, and the ladder on your own', () => {
  const s = setup(4, { target: 2, rounds: 1 }); assert.equal(s.phase, 'next'); assert.match(JSON.stringify(F.phone(s, 'p2', ctx)), /number 1 in the line/); F.action(s, 'p0', { type: 'ready' }, ctx); assert.equal(s.phase, 'next'); F.action(s, 'p1', { type: 'ready' }, ctx); assert.equal(s.phase, 'play'); F.action(s, 'p2', { type: 'guess', v: 'p1' }, ctx); F.action(s, 'p0', { type: 'guess', v: 'p1' }, ctx); assert.deepEqual(s.guess, { p2: 'p1' });
  assert.equal(F.phone(s, 'p0', ctx).components[0].t, 'pad'); const i = { p0: hand(), p1: hand() }, win = (who) => { run(s, i, 135); const l = T.two(s.w).find(f => f.id !== who); s.w.pots[who].hp = 100; l.hp = 50; s.w.left = 0.001; run(s, i, 200); }; win('p1'); assert.equal(s.phase, 'next'); assert.deepEqual(s.line, ['p1', 'p2', 'p3', 'p0']); assert.equal(s.right.p2, 1); assert(JSON.parse(JSON.stringify(s)) && F.okState(s));
  F.action(s, 'p0', { type: 'go' }, ctx); F.remove(s, 'p2'); assert.equal(s.phase, 'over', 'leaving loses the fight, and that was the second one'); assert.equal(s.won.p1, 2); assert.match(JSON.stringify(F.tv(s, ctx)), /p1 wins!/);
  const one = setup(1, { rounds: 1 }), j = { p0: hand() }; assert.equal(one.ladder.length, 5); assert(!one.ladder.includes('lupe')); for (let k = 0; k < 5; k++) { assert.equal(one.pick.bot, one.ladder[k]); F.action(one, 'p0', { type: 'ready' }, ctx); while (one.w.stage !== 'live') run(one, j, 1); one.w.pots.bot.hp = 1; one.w.left = 0.001; run(one, j, 200); } assert.equal(one.phase, 'over'); assert.match(JSON.stringify(F.tv(one, ctx)), /beat them all/);
  const two = setup(2); F.action(two, 'p0', { type: 'go' }, ctx); F.remove(two, 'p1'); assert.deepEqual(two.line, ['p0', 'bot']); F.action(two, 'p0', { type: 'go' }, ctx); assert.equal(two.phase, 'play');
});
ok('the computer: better means better, and every fighter has a chance', () => {
  const C = Object.keys(T.CAST), won = {}, been = {}; let hard = 0, N = 0; for (let k = 0; k < 40; k++) hard += bout(C[k % 6], C[(k + 1) % 6], 'hard', 'easy').win === 0; assert(hard >= 36, `hard beats easy ${hard} of 40`);
  const end = Date.now() + 6000; while (Date.now() < end) { const a = C[N % 6], b = C[(N + 1 + Math.floor(N / 6) % 5) % 6]; const r = bout(a, b, 'hard', 'hard'); N++; been[a] = (been[a] || 0) + 1; been[b] = (been[b] || 0) + 1; const w = r.win ? b : a; won[w] = (won[w] || 0) + 1; } if (N > 300) C.forEach(c => assert(won[c] / been[c] > 0.3 && won[c] / been[c] < 0.7, `${c} wins ${won[c]} of ${been[c]}`));
});
console.log(`\n${n} checks passed`);
