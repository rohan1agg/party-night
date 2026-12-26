// Rule checks for Low Tide and Global Order, and whole games by simple players.
const assert = require('assert'); let T = 2e12; const ok = (name, f) => { const x = f(); console.log('✓ ' + name + (x ? ': ' + x : '')); };
const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }, pick = (a) => a[Math.floor(Math.random() * a.length)];
const ctx = { isHost: p => p === 'tv', now: () => T, name: id => id, color: () => '#ffffff', shuffle, pick, rint: (l, h) => l + Math.floor(Math.random() * (h - l + 1)) };
const P = (k) => [...Array(k)].map((_, i) => 'p' + i), L = require('../bundle/games/tide'), W = require('../bundle/games/summit'), t = L.test, w = W.test;
const sea = (k, rules, crews) => { const s = L.create(P(k), ctx); s.rules = rules; const c = crews || ['rust', 'circus', 'knots', 'bank', 'fog']; s.pids.forEach((p, i) => { s.crew[p] = c[i]; }); L.action(s, 'tv', { type: 'begin' }, ctx); return s; };

ok('Low Tide: the map, the start, and orders that get stronger', () => {
  assert.equal(t.MAP.length, 37); assert.equal(t.HOMES.length, 6);
  for (let i = 0; i < 40; i++) { const s = sea(5); for (const p of s.pids) { const [a, b] = s.men[p]; assert.notEqual(s.hexes[a].t, s.hexes[b].t, 'two different goods next to home'); } }
  const s = sea(2), a = t.at(s); assert.equal(t.power(s, a, 'fill'), 2); L.action(s, a, { type: 'order', o: 'fill' }, ctx); assert.equal(s.water[a], 7); assert.equal(s.stage, 'build'); assert.equal(t.power(s, a, 'fill'), 1); assert.equal(t.power(s, a, 'march'), 3);
  assert(L.action(s, s.pids[1], { type: 'order', o: 'fill' }, ctx).includes('turn')); L.action(s, a, { type: 'skip' }, ctx); assert.equal(t.at(s), s.pids[1]);
});
ok('Low Tide: chasing, showdowns, secret bids, and the raft', () => {
  const s = sea(2, undefined, ['rust', 'circus']), a = t.at(s), b = s.pids[1], [x, y] = [t.PLUG, t.MAP[t.PLUG].n[0]]; s.hexes.forEach(h => { h.chest = false; });
  s.crabs[a] = [y]; s.men[b] = [x, x]; s.crabs[b] = [s.home[b]]; assert(!t.steps(s, a, y, 'h').includes(x), 'haulers stay out'); const had = s.shells[a];
  s.stage = 'march'; s.left = 3; L.action(s, a, { type: 'tap', i: y }, ctx); L.action(s, a, { type: 'tap', i: x }, ctx); assert.deepEqual(s.men[b], [s.home[b], s.home[b]]); assert.equal(s.shells[a], had - 2, 'you pay for the fright'); assert.deepEqual(s.crabs[a], [x]);
  s.crabs[a] = [y]; s.crabs[b] = [x]; s.water[a] = 5; s.water[b] = 5; s.sel = y; s.kind = 'c'; s.left = 2; L.action(s, a, { type: 'tap', i: x }, ctx); assert.equal(s.stage, 'fight'); L.action(s, a, { type: 'bid', n: 3 }, ctx);
  assert(!JSON.stringify([L.tv(s, ctx), L.phone(s, b, ctx)]).includes('poured in 3'), 'bids are secret'); assert(L.action(s, b, { type: 'bid', n: 6 }, ctx)); L.action(s, b, { type: 'bid', n: 3 }, ctx);
  assert.equal(s.last.won, b, 'level: the defender holds'); assert.deepEqual(s.crabs[a], [s.home[a]]); assert.equal(s.water[a], 2); assert.equal(s.water[b], 2); assert(s.feats.win.includes(b));
  const h = s.home[a]; t.MAP[h].n.forEach(i => { s.hexes[i].wet = true; }); assert(t.near(s, h).length >= 3, 'over the water by raft'); assert(t.near(s, h).every(i => !s.hexes[i].wet));
});
ok('Low Tide: the sea takes what it said it would', () => {
  const s = sea(3), p = s.pids[0]; s.round = 3; s.next = s.tides.slice(0, 3); const i = s.next[0]; s.men[p] = [i]; L.test.flood(s, ctx); assert(s.hexes[i].wet); assert.deepEqual(s.men[p], [s.home[p]]); assert.equal(s.tides.length, 21);
});

// a simple crew: strongest order that is any use, walk to new land, build whenever possible
function sail(k, only) {
  const s = L.create(P(k), ctx); if (only) s.pids.forEach((p, i) => { s.crew[p] = only[i]; }); L.action(s, 'tv', { type: 'begin' }, ctx); const first = s.pids.slice(); let n = 0, fights = 0;
  while (s.phase === 'play' && n++ < 20000) {
    const p = t.at(s), go = (m) => { const e = L.action(s, p, m, ctx); if (e) throw new Error(`${s.stage}: ${e}`); };
    for (const q of s.pids) JSON.stringify(L.phone(s, q, ctx)); JSON.stringify(L.tv(s, ctx));
    for (const q of s.pids) assert(s.water[q] >= 0 && s.shells[q] >= 0 && t.KEYS.every(g => s.goods[q][g] >= 0)); for (let i = 0; i < 37; i++) assert(s.pids.filter(q => s.men[q].includes(i) || s.crabs[q].includes(i)).length < 2, 'one crew per hex');
    if (s.stage === 'fight') { fights++; for (const q of [s.fight.a, s.fight.d]) if (s.fight) L.action(s, q, { type: 'bid', n: ctx.rint(0, Math.min(8, s.water[q])) }, ctx); }
    else if (s.stage === 'order') go({ type: 'order', o: t.OKEYS.map(o => [o, t.power(s, p, o) * { march: 1.2, gather: t.gatherable(s, p).length * 0.45, trade: 1, fill: 0.7 }[o] + Math.random() * 0.8]).sort((a, b) => b[1] - a[1])[0][0] });
    else if (s.stage === 'find') go({ type: 'find', o: ctx.rint(0, 1) });
    else if (s.stage === 'trade') go({ type: 'take', g: pick(t.KEYS.concat('sh')) });
    else if (s.stage === 'gather') go({ type: 'tap', i: pick(t.gatherable(s, p)) });
    else if (s.stage === 'march') {
      const opts = []; for (const [kind, l] of [['h', s.men[p]], ['c', s.crabs[p]]]) for (const i of new Set(l)) for (const j of t.steps(s, p, i, kind)) { const o = t.owner(s, j), left = l.filter(x => x === i).length > 1 || s.hexes[i].t === 'home'; opts.push([kind, i, j, (o === p ? -1 : 2) + (left ? 1 : -1) + (s.hexes[j].chest ? 3 : 0) + (j === t.PLUG ? 3 : 0) + (o && o !== p ? -1 : 0) - (s.next.includes(j) ? 2 : 0) + (s.next.includes(i) ? 2 : 0) + Math.random()]); }
      const b = opts.sort((x, y) => y[3] - x[3])[0]; if (!b || b[3] < 1) { go({ type: 'stop' }); continue; } if (s.sel !== b[1]) { s.sel = null; go({ type: 'tap', i: b[1] }); } if (s.kind !== b[0]) go({ type: 'kind', v: b[0] }); go({ type: 'tap', i: b[2] });
    } else { const l = Object.keys(t.BUILDS).filter(x => t.canBuild(s, p, x)); if (!l.length) { go({ type: 'skip' }); continue; } const x = pick(l); go({ type: 'want', w: x }); if (s.want === 'tune') go({ type: 'tune', o: pick(t.OKEYS.filter(o => !s.up[p][o])) }); else if (s.want) go({ type: 'tap', i: pick(x === 'camp' ? t.sites(s, p) : t.places(s, p)) }); }
  }
  assert.equal(s.phase, 'over'); return { s, first, fights };
}
ok('Low Tide: 250 whole games by simple crews', () => {
  const seat = [0, 0, 0, 0], crew = {}, all = []; let fights = 0, feats = 0; for (let i = 0; i < 250; i++) { const k = 2 + i % 4, r = sail(k); fights += r.fights; feats += Object.values(r.s.feats).filter(l => l.length).length; all.push(t.score(r.s, r.s.rank[0]).all); if (k === 4) seat[r.first.indexOf(r.s.rank[0])]++; r.s.pids.forEach(p => { const c = crew[r.s.crew[p]] = crew[r.s.crew[p]] || [0, 0]; c[1]++; if (r.s.rank[0] === p) c[0] += k; }); }
  return `winners average ${Math.round(all.reduce((a, b) => a + b) / 250)} points, ${(fights / 250).toFixed(1)} showdowns, ${(feats / 250).toFixed(1)} of 8 feats; wins by seat (4 players) ${seat.join('/')}; crews, 1 is fair: ${Object.entries(crew).map(([c, [a, b]]) => `${c} ${(a / b).toFixed(2)}`).join(', ')}`;
});

const talks = (k, rules) => { const s = W.create(P(k), ctx); s.rules = rules; ['usa', 'eu', 'china', 'india', 'brazil', 'russia'].slice(0, k).forEach((c, i) => { s.power['p' + i] = c; }); W.action(s, 'tv', { type: 'begin' }, ctx); s.news = 0; s.pids.forEach(p => { s.goods[p] = { cash: 5, fuel: 3, food: 3, tech: 3 }; }); return s; };
const plan = (s, l) => { s.plan = Object.fromEntries(s.pids.map((p, i) => [p, l[i]])); s.ready = []; W.action(s, 'tv', { type: 'next' }, ctx); };
const home = { v: 'home' }, rest = [home, home];
ok('Global Order: aid, projects, visits and blocks, shown together', () => {
  let s = talks(3); plan(s, [[{ v: 'aid', r: 0, g: 'food' }, ...rest], [{ v: 'aid', r: 0, g: 'tech' }, ...rest], [{ v: 'build', r: 0 }, ...rest]]); assert.deepEqual(s.pids.map(p => w.infl(s, p, 0)), [2, 1, 2]); assert.equal(s.goods.p2.cash, 2);
  s = talks(3); plan(s, [[{ v: 'visit', r: 1 }, ...rest], [{ v: 'visit', r: 1 }, ...rest], [{ v: 'visit', r: 2 }, ...rest]]); assert.deepEqual([w.infl(s, 'p0', 1), w.infl(s, 'p1', 1), w.infl(s, 'p2', 2)], [0, 0, 1], 'two visits spoil each other');
  s = talks(3, { visits: 'fine' }); plan(s, [[{ v: 'visit', r: 1 }, ...rest], [{ v: 'visit', r: 1 }, ...rest], [home, ...rest]]); assert.equal(w.infl(s, 'p0', 1), 1);
  s = talks(3); plan(s, [[{ v: 'block', r: 3 }, ...rest], [{ v: 'build', r: 3 }, ...rest], [{ v: 'block', r: 4 }, ...rest]]); assert.equal(w.infl(s, 'p1', 3), 0); assert.equal(s.goods.p1.cash, 5, 'a blocked move costs nothing'); assert.equal(w.infl(s, 'p0', 3), 1); assert.equal(w.infl(s, 'p2', 4), 0); assert.equal(s.caught.p0, 1);
  s = talks(3); s.pact = { p0: 'p1', p1: 'p0' }; plan(s, [[{ v: 'block', r: 3 }, ...rest], [{ v: 'build', r: 3 }, ...rest], [home, ...rest]]); assert.equal(w.infl(s, 'p1', 3), 2, 'partners don’t block each other');
});
ok('Global Order: plans stay secret, cost what they say, and summits score fairly', () => {
  const s = talks(3); s.goods.p0 = { cash: 3, fuel: 0, food: 0, tech: 0 }; const act = (m) => W.action(s, 'p0', m, ctx); act({ type: 'move', v: 'build' }); act({ type: 'tap', i: 6 }); assert.equal(s.plan.p0.length, 1); act({ type: 'move', v: 'block' }); assert(act({ type: 'tap', i: 2 }), 'no money left'); act({ type: 'move', v: 'home' }); assert(act({ type: 'ready' }), 'needs three'); act({ type: 'move', v: 'home' }); assert(W.action(s, 'p0', { type: 'give', p: 'p1', g: 'cash' }, ctx), 'promised money can’t be given away'); act({ type: 'ready' });
  const seen = JSON.stringify([W.tv(s, ctx), W.phone(s, 'p1', ctx)]); assert(!seen.includes('Build a project: ')); assert(!seen.includes(w.GOALS[s.goal.p0][1]) || s.goal.p0 === s.goal.p1);
  s.v[0] = { p0: 4, p1: 4, p2: 1 }; s.built[0] = []; assert.deepEqual(w.placing(s, 0).map(x => x.stars), [3, 3, 0], 'level at the top: both score as second');
});
function season(k) {
  const s = W.create(P(k), ctx); W.action(s, 'tv', { type: 'begin' }, ctx); let n = 0; const hit = { all: 0, bad: 0 };
  while (s.phase !== 'over' && n++ < 400) {
    JSON.stringify(W.tv(s, ctx)); s.pids.forEach(p => JSON.stringify(W.phone(s, p, ctx)));
    if (s.phase === 'plan') for (const p of s.pids) { const now = s.hosts[s.round - 1], soon = s.hosts[s.round] ?? now; while (s.plan[p].length < 3) { const g = w.purse(s, p), r = Math.random() < 0.55 ? now : Math.random() < 0.6 ? soon : ctx.rint(0, 7), l = [{ v: 'home' }, { v: 'visit', r }, { v: 'build', r }, { v: 'build', r }, { v: 'block', r }, ...w.KEYS.filter(x => g[x] && x !== 'cash').map(x => ({ v: 'aid', r, g: x })), { v: 'aid', r, g: w.REGIONS[r][1] }].filter(m => w.fits(s, p, m)); s.plan[p].push(pick(l)); } W.action(s, p, { type: 'ready' }, ctx); }
    else { if (s.phase === 'reveal') s.shown.forEach(x => { hit.all++; if (x.bad) hit.bad++; }); W.action(s, 'tv', { type: 'next' }, ctx); }
    for (const p of s.pids) assert(w.KEYS.every(g => s.goods[p][g] >= 0), 'nobody goes into debt');
  }
  assert.equal(s.phase, 'over'); return { s, hit };
}
ok('Global Order: 400 whole games by simple players', () => {
  const pow = {}, all = []; let bad = 0, n = 0, goals = 0, seats = 0; for (let i = 0; i < 400; i++) { const k = 2 + i % 5, { s, hit } = season(k); bad += hit.bad; n += hit.all; all.push(w.total(s, s.rank[0])); s.pids.forEach(p => { seats++; if (w.extras(s, p).goal) goals++; const c = pow[s.power[p]] = pow[s.power[p]] || [0, 0]; c[1]++; if (s.rank[0] === p) c[0] += k; }); }
  return `winners average ${Math.round(all.reduce((a, b) => a + b) / 400)} stars, ${Math.round(100 * bad / n)}% of moves fail, ${Math.round(100 * goals / seats)}% reach their secret goal; powers, 1 is fair: ${Object.entries(pow).map(([c, [a, b]]) => `${c} ${(a / b).toFixed(2)}`).join(', ')}`;
});
