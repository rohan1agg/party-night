// Rule checks for The Inside Job, Central Banks and Settle Down: whole games with sensible players.
const assert = require('assert');
let T = 2e12, n = 0; const ok = (name) => { n++; console.log('✓ ' + name); };
const ctx = { isHost: p => p === 'tv', now: () => T, player: id => ({ id }), name: id => id, color: () => '#fff',
  shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; },
  pick: a => a[Math.floor(Math.random() * a.length)], rint: (l, h) => l + Math.floor(Math.random() * (h - l + 1)) };
const P = (k) => [...Array(k)].map((_, i) => 'p' + i);
const [H, M, S] = ['heist', 'printer', 'settle'].map(g => require('../bundle/games/' + g));

// ---- The Inside Job
const mole = ['mole', 'decoy', 'ghost'];
for (const [k, moles] of [[5, 2], [6, 2], [7, 3], [8, 3], [9, 3], [10, 4]]) for (const extra of [false, true]) for (const sabotage of [true, false]) {
  const s = H.create(P(k), ctx); s.extra = extra; s.ghost = true; H.action(s, 'tv', { type: 'begin' }, ctx);
  const R = Object.values(s.roles);
  assert.equal(R.filter(r => mole.includes(r)).length, moles); assert.equal(R.filter(r => r === 'insider').length, 1); assert.equal(R.length, k);
  const ins = s.pids.find(p => s.roles[p] === 'insider'), view = JSON.stringify(H.phone(s, ins, ctx).components[1]);
  s.pids.forEach(p => { if (p !== ins) assert.equal(view.includes(`"${p}"`), mole.includes(s.roles[p]) && s.roles[p] !== 'ghost', 'the Insider sees exactly the visible Moles'); });
  const crew = s.pids.find(p => s.roles[p] === 'crew'); if (crew) assert(!JSON.stringify(H.phone(s, crew, ctx)).includes('Moles":') && !JSON.stringify(H.phone(s, crew, ctx)).includes('fellow'));
  s.pids.forEach(p => H.action(s, p, { type: 'ready' }, ctx));
  for (let i = 0; i < 40 && s.phase !== 'over' && s.phase !== 'guess'; i++) {
    const lead = s.pids[s.lead % k], want = [2, 3][0] && H.tv(s, ctx).components[0].items[s.jobs.length].size;
    const team = sabotage ? s.pids.slice().sort((a, b) => mole.includes(s.roles[b]) - mole.includes(s.roles[a])).slice(0, want) : s.pids.slice(0, want);
    team.forEach(p => H.action(s, lead, { type: 'toggle', p }, ctx)); H.action(s, lead, { type: 'propose' }, ctx);
    s.pids.forEach(p => H.action(s, p, { type: 'vote', yes: true }, ctx)); T += 8000; H.tick(s, ctx); assert.equal(s.phase, 'job');
    team.forEach(p => { if (!mole.includes(s.roles[p])) assert(H.action(s, p, { type: 'play', card: 'bad' }, ctx), 'the Crew can’t sabotage'); H.action(s, p, { type: 'play', card: sabotage && mole.includes(s.roles[p]) ? 'bad' : 'good' }, ctx); });
    T += 10000; H.tick(s, ctx);
  }
  if (sabotage) assert.equal(s.winner, 'mole'); else {
    assert.equal(s.phase, 'guess'); const f = s.pids.find(p => s.roles[p] === 'decoy') || s.pids.find(p => mole.includes(s.roles[p]));
    H.action(s, f, { type: 'guess', p: ins }, ctx); assert.equal(s.winner, 'mole');
  }
}
{ const s = H.create(P(5), ctx); H.action(s, 'tv', { type: 'begin' }, ctx); H.action(s, 'tv', { type: 'force', phase: 'roles' }, ctx);
  for (let i = 0; i < 5; i++) { const l = s.pids[s.lead % 5]; ['p0', 'p1', 'p2'].slice(0, 2).forEach(p => H.action(s, l, { type: 'toggle', p }, ctx)); H.action(s, l, { type: 'propose' }, ctx); s.pids.forEach(p => H.action(s, p, { type: 'vote', yes: false }, ctx)); T += 8000; H.tick(s, ctx); }
  assert.equal(s.winner, 'mole'); }
ok('The Inside Job: roles, secrets, sabotage, the Insider guess and five rejected teams');

// ---- Central Banks
for (const k of [3, 4, 5, 6]) {
  const s = M.create(P(k), ctx); M.action(s, 'tv', { type: 'begin' }, ctx);
  const rounds = s.deck.length, spent = {}; s.pids.forEach(p => { spent[p] = 0; });
  while (s.phase !== 'over') {
    M.action(s, s.chair, { type: 'bid', values: { bid: ctx.rint(1, 500) } }, ctx);
    s.pids.filter(p => p !== s.chair).forEach(p => M.action(s, p, { type: 'bid', values: { bid: p === 'p1' ? 1e6 : ctx.rint(0, 900) } }, ctx));
    if (s.phase === 'tie') M.action(s, s.chair, { type: 'award', p: s.tied[0] }, ctx);
    spent[s.last.who] += s.last.price;
    const out = s.pids.find(p => p !== s.last.who && p !== s.last.chair), price = (p) => JSON.stringify(M.phone(s, p, ctx)).includes('The price was');
    assert(!price(out)); assert(price(s.last.who) && price(s.last.chair)); assert(!JSON.stringify(M.tv(s, ctx)).includes('"price"'));
    T += 10000; M.tick(s, ctx);
  }
  assert.equal(Object.values(s.won).flat().length, rounds); assert.deepEqual(s.spent, spent);
  const b = s.results.find(r => r.p === 'p1'); assert(b.bust); assert.equal(s.results[s.results.length - 1].p, 'p1');
}
{ const s = M.create(P(3), ctx); M.action(s, 'tv', { type: 'begin' }, ctx);
  for (const bad of ['', '-5', '1.5', 'x', 1e13, null]) assert(M.action(s, s.chair, { type: 'bid', values: { bid: bad } }, ctx)); assert.equal(s.phase, 'open'); }
ok('Central Banks: prices stay secret, sums add up, the biggest printer goes bust');

// ---- Settle Down
const KEYS = ['wood', 'clay', 'wool', 'hay', 'rock']; let finished = 0, turns = 0, sea = { boats: 0, landed: 0, gold: 0, sailed: 0, raft: 0 };
const acts = (comps, out = []) => { for (const c of comps || []) { if (!c) continue; if (c.t === 'hexes') c.spots.concat(c.tiles).forEach(x => x.act && out.push(x.act)); else if (c.items) c.items.forEach(x => x && x.act && !x.disabled && out.push(x.act)); if (c.children) acts(c.children.flat(), out); } return out; };
for (let g = 0; g < 40; g++) {
  const k = 2 + g % 5, s = S.create(P(k), ctx), isles = g >= 24; if (isles) { S.action(s, 'tv', { type: 'edition', v: 'isles' }, ctx); assert.equal(s.target, 12); } S.action(s, 'tv', { type: 'begin' }, ctx);
  const total = S.test.MAPS[s.map].bank, G = S.test.geo(s);
  assert.equal(s.map, isles ? (k > 4 ? 'bigisles' : 'isles') : k > 4 ? 'big' : 'small'); assert.equal(s.hexes.length, { small: 19, big: 30, isles: 38, bigisles: 45 }[s.map]); assert.equal(s.docks.length, G.docks.length); assert(s.hexes.every(h => !h.res === !h.num));
  G.nodes.forEach(n => assert(new Set(n.h.map(h => G.hexes[h].isle).filter(x => x >= 0)).size <= 1, 'islands never touch')); assert(s.hexes.every((h, i) => !!h.sea === (G.hexes[i].isle < 0) && (h.res !== 'gold' || G.hexes[i].isle > 0)));
  const sane = () => { for (const r of KEYS) { assert.equal(s.bank[r] + s.pids.reduce((a, p) => a + s.hands[p][r], 0), total, 'goods are never made or lost'); assert(s.bank[r] >= 0 && s.pids.every(p => s.hands[p][r] >= 0)); } };
  for (let i = 0; i < 40000 && s.phase !== 'over'; i++) {
    const p = s.phase === 'place' ? s.queue[0] : s.stage === 'drop' ? Object.keys(s.owe)[0] : s.stage === 'gold' ? Object.keys(s.pick)[0] : s.pids[s.turn], a = acts(S.phone(s, p, ctx).components);
    if (s.offer) s.pids.forEach(q => { if (q !== p) S.action(s, q, { type: 'answer', yes: Math.random() < 0.5 }, ctx); });
    const best = a.filter(x => ['build', 'place', 'raccoon', 'deal', 'find', 'gold', 'sail'].includes(x.type)), pages = a.filter(x => x.type === 'page' && (['town', 'cabin'].includes(x.id) || (x.id === 'boat' && Math.random() < 0.1))), end = a.find(x => x.type === 'end');
    S.action(s, p, best.length ? ctx.pick(best) : pages.length ? pages[pages.length - 1] : a.find(x => x.type === 'bank') || (end && Math.random() < 0.25 ? end : ctx.pick(a)), ctx); sane();   // a swap that's ready is confirmed
    if (s.stage === 'gold') sea.gold++; if (s.sailed) sea.sailed++; if (s.hexes[s.raccoon].sea) sea.raft++;
  }
  if (s.phase === 'over') { finished++; turns += s.turnNo; assert(S.tv(s, ctx).components[0].children[1][0].sub.match(/\d+/)[0] >= 10); }
  if (isles) { sea.boats += Object.keys(s.boats).length; sea.landed += Object.values(s.landed).flat().length;
    for (const e of Object.keys(s.boats)) assert(G.edges[e].land.length < 2 && !(e in s.edges), 'boats keep to the water'); for (const n of Object.keys(s.nodes)) assert(G.nodes[n].isle >= 0, 'nobody lives at sea');
    for (const p of s.pids) assert.equal(new Set(s.landed[p]).size, s.landed[p].length); } else assert(!Object.keys(s.boats).length);
  for (const e of Object.keys(s.edges)) assert(G.edges[e].land.length, 'trails need land');
  const own = {}; Object.values(s.nodes).forEach(b => { own[b.p] = own[b.p] || { cabin: 0, town: 0 }; own[b.p][b.kind]++; }); Object.values(own).forEach(o => assert(o.cabin <= 5 && o.town <= 4));
}
assert(finished === 40, `only ${finished} of 40 games finished`); for (const [what, n] of Object.entries(sea)) assert(n > 0, 'never happened on the islands: ' + what);
ok(`Settle Down: ${finished} whole games won, 16 of them on the Islands, by simple bots (about ${Math.round(turns / finished)} turns), goods always add up`);

// ---- Settle Down, Islands: each new rule, on a hand-made table
{ const { geo, longest, points, boatSpots, looseBoats, raccoonSpots, EDITIONS } = S.test, s = S.create(P(3), ctx); s.real = false;
  S.action(s, 'tv', { type: 'target', v: 8 }, ctx); S.action(s, 'tv', { type: 'edition', v: 'isles' }, ctx); assert.equal(s.target, 10, 'shorter stays shorter'); S.action(s, 'tv', { type: 'edition', v: 'nope' }, ctx); assert.equal(s.edition, 'isles');
  S.action(s, 'tv', { type: 'begin' }, ctx); const G = geo(s), me = s.pids[0], you = s.pids[1], far = (e) => (n) => (G.edges[e].a === n ? G.edges[e].b : G.edges[e].a);
  assert(S.phone(s, s.queue[0], ctx).components.find(c => c.t === 'hexes').spots.every(x => G.nodes[x.act.i].isle === 0), 'everyone starts on the main island');
  s.phase = 'play'; s.stage = 'main'; s.turn = 0; s.queue = []; const rich = () => KEYS.forEach(k => { s.hands[me][k] = 5; });
  // sail from the main island until a boat reaches a small one
  const home = G.nodes.findIndex(n => n.isle === 0 && n.e.some(e => G.edges[e].land.length < 2)), seen = { [home]: [] }, line = [home]; let there = null;
  while (there === null) { const n = line.shift(); for (const e of G.nodes[n].e) { const m = far(e)(n); if (m in seen || G.edges[e].land.length > 1) continue; seen[m] = seen[n].concat(e); if (G.nodes[m].isle > 0 && seen[m].length >= 3) { there = m; break; } line.push(m); } }
  s.nodes[home] = { p: me, kind: 'cabin' }; const way = seen[there]; rich();
  assert(S.action(s, me, { type: 'build', what: 'boat', i: way[1] }, ctx) === undefined && !(way[1] in s.boats), 'boats start from home');
  way.forEach(e => { rich(); assert(boatSpots(s, me).includes(e)); S.action(s, me, { type: 'build', what: 'boat', i: e }, ctx); assert.equal(s.boats[e], me); assert.equal(s.hands[me].wood, 4); assert.equal(s.hands[me].wool, 4); });
  assert.equal(longest(s, me), way.length); const was = points(s, me); s.trailKing = null; rich();
  assert.equal(S.action(s, me, { type: 'build', what: 'cabin', i: there }, ctx), undefined); assert(there in s.nodes, 'built'); assert.deepEqual(s.landed[me], [G.nodes[there].isle]); assert.equal(points(s, me), was + 1 + 2);
  // a trail doesn't carry on from a boat, unless there's a cabin where they meet
  const t = G.nodes[there].e.find(e => !(e in s.boats)); s.edges[t] = me; assert.equal(longest(s, me), way.length + 1); const cabin = s.nodes[there]; delete s.nodes[there]; assert.equal(longest(s, me), way.length); s.nodes[there] = cabin; delete s.edges[t];
  // moving: only the loose end, not one built this turn, once
  delete s.nodes[there]; assert.deepEqual(looseBoats(s, me), []); s.fresh = []; assert.deepEqual(looseBoats(s, me), [way[way.length - 1]]); s.page[me] = 'sail';
  const last = way[way.length - 1]; S.action(s, me, { type: 'sail', i: way[0] }, ctx); assert.equal(s.lift, null); S.action(s, me, { type: 'sail', i: last }, ctx); assert.equal(s.lift, last); const to = boatSpots(s, me, last)[0], n = Object.keys(s.boats).length;
  S.action(s, me, { type: 'sail', i: to }, ctx); assert(!(last in s.boats)); assert.equal(s.boats[to], me); assert.equal(Object.keys(s.boats).length, n); assert(S.action(s, me, { type: 'sail', i: to }, ctx), 'once a turn');
  // the raccoon goes to sea only beside boats, blocks them and robs their owner
  s.boats = { [way[0]]: you }; const wet = G.edges[way[0]].h.find(h => s.hexes[h].sea), dry = s.hexes.findIndex((h, i) => h.sea && !G.hexes[i].e.includes(way[0])); assert(raccoonSpots(s).includes(wet) && !raccoonSpots(s).includes(dry));
  s.stage = 'raccoon'; s.dice = [3, 4]; assert(S.action(s, me, { type: 'raccoon', i: dry }, ctx)); KEYS.forEach(k => { s.hands[you][k] = 0; }); s.hands[you].hay = 1; const hay = s.hands[me].hay;
  S.action(s, me, { type: 'raccoon', i: wet }, ctx); assert.equal(s.hands[you].hay, 0); assert.equal(s.hands[me].hay, hay + 1); assert(!boatSpots(s, me).some(e => G.hexes[wet].e.includes(e)));
  // treasure: a town picks two, and the turn waits for it
  const chest = s.hexes.findIndex(h => h.res === 'gold'); s.hexes.forEach(h => { h.num = 0; }); s.hexes[chest].num = 5; s.nodes = { [G.hexes[chest].n[0]]: { p: you, kind: 'town' } }; s.stage = 'roll'; const dice = Object.assign({}, ctx, { rint: () => 2 }); s.hexes[chest].num = 4;
  S.action(s, me, { type: 'roll' }, dice); assert.equal(s.stage, 'gold'); assert.deepEqual(s.pick, { [you]: 2 }); S.action(s, me, { type: 'gold', res: 'rock' }, ctx); S.action(s, me, { type: 'end' }, ctx); assert.equal(s.stage, 'gold'); s.bank.clay = 0; s.bank.rock = 9; s.bank.wool = 9;
  assert(S.action(s, you, { type: 'gold', res: 'clay' }, ctx), 'the bank is out'); S.action(s, you, { type: 'gold', res: 'rock' }, ctx); S.action(s, you, { type: 'gold', res: 'wool' }, ctx); assert.equal(s.stage, 'main'); assert.equal(s.hands[you].rock + s.hands[you].wool, 2);
  s.stage = 'gold'; s.pick = { [you]: 1 }; S.remove(s, you, ctx); assert.equal(s.stage, 'main', 'nobody waits for someone who left'); assert.equal(Object.keys(EDITIONS)[0], 'valley'); }
ok('Settle Down, Islands: boats, new shores, treasure, moving a boat and the raccoon’s raft');

// ---- Settle Down: a tap only marks a spot, and the raccoon can't stay put
{ const s = S.create(P(3), ctx); S.action(s, 'tv', { type: 'begin' }, ctx);
  const p = s.queue[0], map = () => S.phone(s, p, ctx).components.find(c => c.t === 'hexes'), spot = map().spots[3].act;
  assert.equal(spot.type, 'aim'); S.action(s, p, spot, ctx); assert.equal(Object.keys(s.nodes).length, 0, 'a tap builds nothing');
  const other = map().spots[7].act; S.action(s, p, other, ctx);
  const yes = S.phone(s, p, ctx).components.find(c => c.t === 'buttons').items[0].act; assert.equal(yes.i, other.i); S.action(s, p, yes, ctx); assert.deepEqual(Object.keys(s.nodes).map(Number), [other.i]);
  s.phase = 'play'; s.stage = 'raccoon'; s.turn = 0; s.dice = [3, 4]; const q = s.pids[0], hex = S.phone(s, q, ctx).components.find(c => c.t === 'hexes');
  assert(hex.tiles[s.raccoon].off && !hex.tiles[s.raccoon].act); assert.equal(hex.tiles.filter(t => t.off).length, 1);
  assert(S.action(s, q, { type: 'raccoon', i: s.raccoon }, ctx)); assert.equal(s.stage, 'raccoon'); }
ok('Settle Down: builds need confirming, and the raccoon must move');

// ---- Lineup: a picked card is a secret until it is played
{ const L = require('../bundle/games/line'), s = L.create(P(4), ctx); s.real = false; L.action(s, 'tv', { type: 'begin' }, ctx);
  s.hands.p0 = ['JD', 'JS', '5H', 'KS', '9C', 'AD', '2H']; s.hands.p2[0] = 'QH';
  const seen = (me) => JSON.stringify(['tv'].concat(s.pids.filter(p => p !== me)).map(w => (w === 'tv' ? L.tv(s, ctx) : L.phone(s, w, ctx))));
  for (const turn of [0, 1]) { s.turn = turn;           // on your own turn, and while planning on someone else's
    for (const me of ['p0', 'p2']) for (let k = 0; k < s.hands[me].length; k++) {
      const before = seen(me), mine = JSON.stringify(L.phone(s, me, ctx)); L.action(s, me, { type: 'select', card: k }, ctx);
      assert.equal(seen(me), before, 'nobody else may see which card was picked'); assert.notEqual(JSON.stringify(L.phone(s, me, ctx)), mine, 'but the player does'); L.action(s, me, { type: 'select', card: k }, ctx);
    } }
  s.turn = 0; L.action(s, 'p0', { type: 'select', card: 0 }, ctx); L.action(s, 'p0', { type: 'play', i: 44 }, ctx); assert(JSON.stringify(L.tv(s, ctx)).includes('J♦'), 'a played card is public'); }
ok('Lineup: the TV and other phones never learn about an unplayed card');

// ---- Letter Hunt: a swipe is only a word if it is a real path
{ const W = require('../bundle/games/letters'), g = ['C', 'A', 'T', 'S', 'QU', 'I', 'T', 'E', 'X', 'Y', 'Z', 'R', 'D', 'O', 'G', 'S'];
  assert.equal(W.wordOf(g, 4, [0, 1, 2, 3]), 'cats'); assert.equal(W.wordOf(g, 4, [4, 5, 6]), 'quit');
  for (const bad of [[0, 2], [0, 1, 0], [3, 4], [0, 1, 16], [-1, 0], ['0', '1'], 'cat', null, []]) assert.equal(W.wordOf(g, 4, bad), null, JSON.stringify(bad));
  const s = W.create(P(2), ctx); W.action(s, 'tv', { type: 'go' }, ctx); s.grid = g; s.size = 4;
  assert(!W.action(s, 'p0', { type: 'path', path: [0, 1, 2] }, ctx)); assert.deepEqual(s.words.p0, ['cat']); assert(W.action(s, 'p0', { type: 'path', path: [0, 1, 2] }, ctx)); assert(W.action(s, 'p0', { type: 'path', path: [0, 1] }, ctx)); }
ok('Letter Hunt: swipes become words, impossible ones don’t');

// ---- Street King: undo a build, until something depends on it
{ const Y = require('../bundle/games/tycoon'), s = Y.create(P(2), ctx); Y.action(s, 'tv', { type: 'begin' }, ctx); s.stage = 'end';
  s.owner = { 1: 'p0', 2: 'p0' }; const cash = s.pl.p0.cash;
  assert(!Y.action(s, 'p0', { type: 'build', i: 1 }, ctx)); assert(!Y.action(s, 'p0', { type: 'build', i: 2 }, ctx)); assert.equal(s.pl.p0.cash, cash - 100);
  Y.action(s, 'p0', { type: 'nav', to: 'manage' }, ctx); assert(JSON.stringify(Y.phone(s, 'p0', ctx)).includes('Undo')); assert(!JSON.stringify(Y.phone(s, 'p1', ctx)).includes('Undo')); assert(Y.action(s, 'p1', { type: 'undo' }, ctx));
  Y.action(s, 'p0', { type: 'undo' }, ctx); Y.action(s, 'p0', { type: 'undo' }, ctx); assert.equal(s.pl.p0.cash, cash); assert.equal((s.houses[1] || 0) + (s.houses[2] || 0), 0); assert(Y.action(s, 'p0', { type: 'undo' }, ctx));
  Y.action(s, 'p0', { type: 'build', i: 1 }, ctx); Y.action(s, 'p0', { type: 'endturn' }, ctx); assert(Y.action(s, 'p0', { type: 'undo' }, ctx), 'too late after the turn'); assert.equal(s.houses[1], 1); }
ok('Street King: builds can be undone, but not once play has moved on');

// ---- a rulebook for every game, and a picture for every street
{ const { GAME_FILES } = require('../bundle/engine'), fs = require('fs'), path = require('path'), pub = path.join(__dirname, '..', 'bundle', 'public');
  const books = JSON.parse(fs.readFileSync(path.join(pub, 'rules.json'), 'utf8')), ids = GAME_FILES.map(f => require('../bundle/games/' + f));
  assert.deepEqual(Object.keys(books).sort(), ids.map(G => G.id).sort());
  for (const G of ids) { const b = books[G.id]; assert(b.goal && b.need.length && b.setup.length && b.turn.length && (b.win || ['sips', 'dicecup', 'cardtable'].includes(G.id)), G.id); assert(b.need[0].includes(G.min === G.max ? `Exactly ${G.min} players` : `${G.min} to ${G.max} players`) || (G.id === 'agenda' && b.need[0].includes('3 to 16')), `${G.id}: player count in the rulebook`); }
  for (const G of ids) { const b = books[G.id], tool = ['dicecup', 'cardtable'].includes(G.id); assert(!b.brief && b.what.length >= 1 && b.what.length <= 3 && b.what.join(' ').length > 90, `${G.id}: says what the game is`); assert(tool || b.example.length >= 3, `${G.id}: an example`); for (const m of b.more || []) assert(m.title && m.list.length, G.id); for (const t of b.tables || []) assert(t.title && t.rows.every(r => r.length === 2 && r.every(x => x)), `${G.id}: ${t.title}`); }
  // a game with editions has a tab for each, and only the extension's own tab talks about it
  for (const G of ids) { const E = G.test && G.test.EDITIONS, tabs = books[G.id].editions || []; assert.deepEqual(tabs.map(t => [t.id, t.name]), Object.entries(E || {}).map(([k, e]) => [k, e.name]), `${G.id}: a tab for every edition`);
    for (const t of tabs) for (const [k, l] of Object.entries(t.swap || {})) for (const [from] of l) assert(books[G.id][k].includes(from), `${G.id}: ${from}`);
    if (tabs.length) { const { editions, ...main } = books[G.id]; for (const t of tabs.slice(1)) assert(t.news.rows.length && !JSON.stringify(main).includes(t.name), `${G.id}: ${t.name} only on its own tab`); } }
  const mk = () => ({ kids: [], at: {}, setAttribute(k, v) { this.at[k] = v; }, appendChild(e) { this.kids.push(e); e.parentNode = this; return e; }, insertBefore(e) { return this.appendChild(e); } });
  const win = {}; new Function('window', 'document', fs.readFileSync(path.join(pub, 'streets.js'), 'utf8'))(win, { createElementNS: mk });
  const all = new Set(); let pics = 0;
  for (const [city, c] of Object.entries(win.PNStreets.CITY)) { assert.equal(c.streets.length, 16, city); assert.equal(c.lines.length, 4, city);
    for (const line of [false, true]) (line ? c.lines : c.streets).forEach((_, i) => { const svg = win.PNStreets.draw(city, i, line), txt = JSON.stringify(svg.kids.slice(1).map(k => k.at)); assert(svg.kids.length > 6 && !/NaN|undefined|null/.test(txt), `${city} ${i}`); pics++; all.add(city + JSON.stringify((line ? c.lines : c.streets)[i])); }); }
  assert.equal(all.size, pics, 'no picture twice in one city'); }
ok('every game has a rulebook, every street has its own picture');

// ---- a lucky find lands on its owner's phone only
{ const { createEngine } = require('../bundle/engine'), make = () => createEngine({ random: Math.random, log() {}, sessionChanged() {}, toggleAddress() {}, lobbyInfo: () => ({ qrSvg: '' }) }); let E = make();
  ['p0', 'p1'].forEach(p => { E.opened(p, E.session()); }); E.setOnline(['p0', 'p1']); ['p0', 'p1'].forEach(p => E.handle(p, { type: 'join', values: { name: p } }));
  E.handle('p0', { type: 'playGame', gameId: 'settle' }); E.handle('tv', { type: 'begin' });
  const snap = E.snapshot(), s = snap.state; s.phase = 'play'; s.stage = 'main'; s.turn = 0; const me = s.pids[0], other = s.pids[1]; KEYS.forEach(k => { s.hands[me][k] = 1; }); s.deck.push('landmark');
  E = make(); assert(!E.restore(JSON.parse(JSON.stringify(snap)), Date.now())); assert(!E.handle(me, { type: 'buyfind' }));
  const a = (w) => E.viewFor(w).anim; assert.match(a(me).steps[0].face.name, /./); assert(!a('tv').steps[0].face, 'the TV must not know the card'); assert(!a(other)); }
ok('a secret card is dealt from the TV, but only its owner’s phone shows it');

// ---- real dice: the players' word counts, nothing is thrown on the TV; on screen, a phone can't pick its own number
for (const g of ['ludo', 'tycoon', 'settle', 'dicecup']) {
  const G = require('../bundle/games/' + g), n = g === 'ludo' ? 1 : 2, s = G.create(P(2), ctx); assert.equal(s.real, true, g);
  G.action(s, 'tv', { type: 'begin' }, ctx); if (g === 'settle') { s.phase = 'play'; s.stage = 'roll'; s.turn = 0; s.nodes = s.nodes || {}; }
  const who = s.pids[0]; for (let i = 0; i < n; i++) { assert(!G.action(s, who, { type: 'roll', face: 9 }, ctx)); G.action(s, who, { type: 'roll', face: i + 3 }, ctx); }
  assert.deepEqual(g === 'ludo' ? [s.shown.v] : g === 'dicecup' ? s.now : s.dice, n === 1 ? [3] : [3, 4], g); assert(!s.fx, g + ': no throw on the TV');
  const D = require('../bundle/games/dicekit'), x = { real: false }; let same = 0; for (let i = 0; i < 60; i++) same += D.read(x, 'a', { face: 6 }, 1, ctx).v[0] === 6; assert(same < 40);
}
ok('real dice are tapped in one by one; dice on the screen can’t be chosen');

// ---- Lineup with real cards
{ const L = require('../bundle/games/line'), s = L.create(P(4), ctx); L.action(s, 'tv', { type: 'begin' }, ctx);
  const i = s.board.findIndex(Boolean); assert(!L.action(s, 'p0', { type: 'play', i }, ctx)); assert.equal(s.chips[i], 0); assert(s.log[0].includes('played'));
  assert(L.action(s, 'p1', { type: 'play', i }, ctx), 'a taken space'); L.action(s, 'p1', { type: 'select', card: 2 }, ctx); assert(!L.action(s, 'p1', { type: 'play', i }, ctx)); assert.equal(s.chips[i], null); assert.equal(s.hands.p1.length, 3); }
ok('Lineup with real cards: tap the space you played, jacks included');

// ---- the card games, played to the end by random players who only use what their screens offer
const items = (comps, out = []) => { for (const c of comps || []) { if (!c) continue; if (['buttons', 'choice', 'hand', 'seg'].includes(c.t)) c.items.forEach(x => x && x.act && !x.disabled && out.push(x.act)); (c.children || []).forEach(k => items(Array.isArray(k) ? k : [k], out)); } return out; };
const count = (s) => Object.values(s.hands).flat().length;
{ const G = require('../bundle/games/tw28'), { legal, best } = G.test; let hands = 0, opened = 0;
  for (let g = 0; g < 25; g++) {
    const s = G.create(P(4), ctx); G.action(s, 'tv', { type: 'begin' }, ctx); let last = null;
    for (let i = 0; i < 90000 && s.phase !== 'over'; i++) {
      T += 700; G.tick(s, ctx); if (s.phase === 'done' && last !== s.result) { last = s.result; hands++; opened += s.open; assert.equal(s.took[0] + s.took[1], 28); assert.equal(last.ok, last.got >= s.bid); }
      if (s.phase === 'play' && !s.hold) { const p = s.pids[s.turn]; assert(legal(s, p).length || JSON.stringify(G.phone(s, p, ctx)).includes('Show the trump'), 'someone can always play');
        if (!s.open) { const tv = JSON.stringify(G.tv(s, ctx)); assert(tv.includes('Hidden')); s.pids.filter(q => q !== s.bidder).forEach(q => assert(!JSON.stringify(G.phone(s, q, ctx)).includes('Your hidden trump'))); } }
      const p = ctx.pick(s.pids), a = items(G.phone(s, p, ctx).components).filter(x => !(x.type === 'bid' && x.n > 17 && Math.random() < 0.9)); if (a.length) G.action(s, p, ctx.pick(a), ctx);
      if (s.phase === 'play' && s.pids.every(q => s.first[q]) && !s.trick.length && !s.played) assert.equal(count(s) + (s.open ? 0 : 1), 32);
    }
    assert.equal(s.phase, 'over', '28 finishes');
  }
  assert(hands > 40 && opened > hands / 2);
  const s = { pids: P(4), trump: 'C', open: true, openAt: 2, trick: [{ p: 'p0', c: '8H' }, { p: 'p1', c: 'AC' }, { p: 'p2', c: 'QC' }, { p: 'p3', c: 'AH' }] }; assert.equal(best(s), 'p2', 'a trump played before it was shown doesn’t count');
  s.trick = [{ p: 'p0', c: 'JS' }, { p: 'p1', c: '7D' }, { p: 'p2', c: 'KS' }, { p: 'p3', c: '9S' }]; s.trump = 'S'; s.openAt = 1; assert.equal(best(s), 'p3'); }
ok('28: always a legal card, every hand adds up to 28, the trump stays secret until shown');
{ const G = require('../bundle/games/seep'), { moves, takes } = G.test; let deals = 0, kinds = {};
  const at = (loose, houses, hand, phase = 'play') => ({ pids: P(4), phase, loose, houses, hands: { p0: hand, p1: [], p2: [], p3: [] } }), ids = (s, c) => moves(s, 'p0', c).map(m => m.id);
  assert.equal(takes(['AS', '3H', '5D', '7C', '8S'], 8)[0].length, 5); assert.equal(takes(['AS', '3H', '5D', '7C', '8S'], 12)[0].length, 5);
  assert.deepEqual(takes(['2H', '3H', '5H', '6H'], 11).map(x => x.length), [3, 2]);
  assert(ids(at(['5D', '2C', '3H'], [], ['6S', 'JD']), '6S').includes('house:11:5D')); assert(!ids(at(['5D'], [], ['6S', '2D']), '6S').some(x => x.startsWith('house')), 'needs a jack in hand');
  const h = (v, own, pukka) => ({ v, cards: ['9C', '2C'], pukka: !!pukka, own: [own] });
  assert(ids(at([], [h(11, 'p1')], ['2S', 'KD']), '2S').includes('break:11')); assert(!ids(at([], [h(11, 'p1', true)], ['2S', 'KD']), '2S').includes('break:11')); assert(!ids(at([], [h(11, 'p0')], ['2S', 'KD', 'JH']), '2S').includes('break:11'), 'not your own');
  assert.deepEqual(ids(at([], [h(11, 'p0')], ['JS', '2D']), 'JS'), ['take:'], 'the last jack has to pick up your own house'); assert(ids(at([], [h(11, 'p2')], ['JS', '2D']), 'JS').includes('house:11:'), 'your partner’s house needs no second jack');
  for (let g = 0; g < 40; g++) {
    const s = G.create(P(4), ctx); G.action(s, 'tv', { type: 'begin' }, ctx); let last = null;
    for (let i = 0; i < 30000 && s.phase !== 'over'; i++) {
      const p = s.phase === 'done' ? 'p0' : s.pids[s.turn]; if (s.phase === 'play') { assert(s.hands[p].some(c => moves(s, p, c).length), 'someone can always play');
        assert.equal(count(s) + s.loose.length + s.houses.reduce((a, x) => a + x.cards.length, 0) + s.got.flat().length, 52); s.houses.forEach(x => x.own.forEach(q => assert(s.hands[q].some(c => ['9', '10', 'J', 'Q', 'K'].indexOf(c.slice(0, -1)) + 9 === x.v), 'an owner can still pick it up'))); }
      const a = items(G.phone(s, p, ctx).components), d = a.filter(x => x.type === 'do'), m = d.length ? ctx.pick(d) : ctx.pick(a); if (m.type === 'do') { const k = m.move.split(':')[0]; kinds[k] = (kinds[k] || 0) + 1; } assert(!G.action(s, p, m, ctx));
      if (s.phase === 'done' && s.result !== last) { last = s.result; deals++; assert.equal(last.pts[0] + last.pts[1], 100); assert.equal(s.got.flat().length, 52); }
    }
    assert.equal(s.phase, 'over', 'Seep finishes');
  }
  assert(deals >= 40 && ['take', 'house', 'break', 'drop'].every(k => kinds[k])); }
ok('Seep: picking up, building, breaking; owners can always pick up; every deal is worth 100');
{ const G = require('../bundle/games/bluff'); let done = 0;
  for (let g = 0; g < 40; g++) {
    const s = G.create(P(ctx.rint(3, 8)), ctx); G.action(s, 'tv', { type: 'begin' }, ctx); const all = 52 * s.decks;
    for (let i = 0; i < 40000 && s.phase === 'play'; i++) {
      T += 600; G.tick(s, ctx); if (s.phase !== 'play') break;
      if (!s.show) assert.equal(count(s) + s.pile.reduce((a, x) => a + x.n, 0) + s.out, all, 'no card gets lost');
      if (s.pile.length && !s.show) assert(!JSON.stringify(G.tv(s, ctx)).match(/[♠♥♦♣]/), 'the TV never shows a hidden card');
      const p = ctx.pick(s.pids), a = items(G.phone(s, p, ctx).components).filter(x => x.type !== 'call' || Math.random() < 0.04); if (a.length) G.action(s, p, ctx.pick(a), ctx);
    }
    done += s.phase === 'over';
  }
  assert(done >= 36, `Bluff finished ${done} of 40`); }
ok('Bluff: no card gets lost, the pile stays secret, games end');

// ---- "Picked for you"
{ const R = require('../bundle/reco'), games = require('../bundle/engine').GAME_FILES.map(f => require('../bundle/games/' + f)), now = 2e12, H1 = 3600000;
  const play = (g, h, n = 5, ms = 20 * 60000, done = true) => ({ g, n, at: now - h * H1, ms, done });
  assert.deepEqual(R.suggest(games, [], 5, now), [], 'nothing played, nothing suggested'); assert.deepEqual(R.suggest(games, [play('spy', 5, 5, 5000, false)], 5, now), [], 'closed straight away');
  for (const junk of [null, 'x', [null, 1, {}, { g: 'nope', at: 1, n: 1, ms: 1e9, done: true }]]) assert.deepEqual(R.suggest(games, junk, 5, now), []);
  const s = R.suggest(games, [play('spy', 100), play('heist', 90), play('spy', 80)], 6, now); assert.equal(games.find(G => G.id === s[0].id).mood, 'bluff'); assert(s.every(x => x.why && x.id !== 'sips'));
  assert(s.every(x => { const G = games.find(g => g.id === x.id); return 6 >= G.min && 6 <= G.max; }), 'only games that fit the group');
  assert.notEqual(R.suggest(games, [play('ludo', 0.1, 3)], 3, now)[0].id, 'ludo', 'not the one just played');
  // the host and the people in the room together
  const by = (p, ...a) => Object.assign(play(...a), { p }), top = (plays, here) => R.suggest(games, plays, here.length, now, here), mood = (id) => games.find(G => G.id === id).mood;
  const night = [by(['a', 'b', 'c'], 'tycoon', 300), by(['a', 'b', 'c'], 'ludo', 290), by(['a', 'b', 'c'], 'tycoon', 280)], other = [1, 2, 3, 4, 5].map(k => by(['x', 'y', 'z'], 'spy', 200 + k));
  assert.equal(mood(top(night.concat(other), ['a', 'b', 'c'])[0].id), 'board', 'this group likes board games'); assert.equal(mood(top(night.concat(other), ['x', 'y', 'z'])[0].id), 'bluff');
  assert.equal(mood(top(night.concat(other), ['q', 'r', 's'])[0].id), 'bluff', 'strangers: what the host plays'); assert.deepEqual(top(night.concat(other), ['q', 'r', 's']), R.suggest(games, night.concat(other), 3, now));
  const g = top(night.concat(other), ['a', 'b', 'c']); assert(/of you have played|group plays/.test(g.find(x => x.id === 'tycoon').why)); const sp = g.find(x => x.id === 'spy'); assert(!sp || sp.why === 'New to this group');
  // one keen player doesn't outvote the others
  const keen = [1, 2, 3, 4, 5, 6, 7, 8].map(k => by(['a', 'q'], 'words', 300 + k)), rest = ['b', 'c', 'd'].flatMap((p, i) => [by([p, 'w'], 'tycoon', 310 + i), by([p, 'w'], 'settle', 320 + i)]);
  assert.equal(mood(top(keen.concat(rest), ['a', 'b', 'c', 'd'])[0].id), 'board');
  // drinking only comes up if someone here has done it
  const sip = night.concat([1, 2, 3].map(k => by(['x', 'y', 'z'], 'sips', 100 + k))); assert(!top(sip, ['a', 'b', 'c']).some(x => x.id === 'sips')); assert(top(sip, ['x', 'y', 'z']).some(x => x.id === 'sips'));
  assert.deepEqual(top([Object.assign(play('spy', 9), { p: 'junk' })], ['a']), R.suggest(games, [play('spy', 9)], 1, now)); }
ok('suggestions fit the host and the players here together, skip the last game and never push drinking');
console.log(`\n${n} checks passed`);
