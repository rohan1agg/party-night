// The extension packs: every new rule on a hand-made table, and whole games of Settle Down for up to 8.
const assert = require('assert'); let T = 3e12, dice = null; const ok = (name, f) => { const x = f(); console.log('✓ ' + name + (x ? ': ' + x : '')); };
const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }, pick = (a) => a[Math.floor(Math.random() * a.length)];
const ctx = { isHost: p => p === 'tv', now: () => T, name: id => id, color: () => '#ffffff', shuffle, pick, rint: (l, h) => (dice && dice.length ? dice.shift() : l + Math.floor(Math.random() * (h - l + 1))) };
const P = (k) => [...Array(k)].map((_, i) => 'p' + i), J = JSON.stringify, game = (id) => require('../bundle/games/' + id);
const S = game('settle'), L = game('ludo'), M = game('mafia'), Y = game('tycoon'), KEYS = ['wood', 'clay', 'wool', 'hay', 'rock'];
const make = (G, k, v, more) => { const s = Object.assign(G.create(P(k), ctx), { real: false }, more); G.action(s, 'tv', { type: 'edition', v }, ctx); assert.equal(s.edition, v); G.action(s, 'tv', { type: 'begin' }, ctx); return s; };
const acts = (comps, out = []) => { for (const c of comps || []) { if (!c) continue; if (c.t === 'hexes') c.spots.concat(c.tiles).forEach(x => x.act && out.push(x.act)); else if (c.items) c.items.forEach(x => x && x.act && !x.disabled && out.push(x.act)); if (c.children) acts(c.children.flat(), out); } return out; };

ok('only the host picks an edition, and only one that exists', () => {
  for (const G of [S, L, M, Y]) { const s = G.create(P(5), ctx), was = s.edition; for (const v of Object.keys(G.test.EDITIONS)) { G.action(s, 'p1', { type: 'edition', v }, ctx); assert.equal(s.edition, was); } G.action(s, 'tv', { type: 'edition', v: 'constructor' }, ctx); assert.equal(s.edition, was); assert.equal(was, Object.keys(G.test.EDITIONS)[0]); }
});
ok('Settle Down for 7 and 8: whole games on every edition', () => {
  const { current, MAPS, geo } = S.test; let done = 0, helped = 0, feasts = 0, turns = 0; const seen = new Set();
  for (let g = 0; g < 18; g++) {
    const v = ['valley', 'isles', 'seasons'][g % 3], k = g < 12 ? 7 + (g >> 1) % 2 : 4, s = make(S, k, v), G = geo(s), total = MAPS[s.map].bank;
    assert.equal(s.map, k < 5 ? 'small' === s.map ? 'small' : 'isles' : v === 'isles' ? 'hugeisles' : 'huge'); assert.equal(s.hexes.filter(h => !h.res && !h.sea).length, k > 6 ? (v === 'isles' ? 1 : 2) : 1);
    assert(s.hexes.every(h => !h.res === !h.num)); s.hexes.forEach((h, i) => { if ([6, 8].includes(h.num)) assert(h.res !== 'gold' && !G.hexes[i].next.some(j => [6, 8].includes(s.hexes[j].num)), 'the best numbers are kept apart'); });
    G.nodes.forEach(n => assert(new Set(n.h.map(h => G.hexes[h].isle).filter(x => x >= 0)).size <= 1, 'islands never touch'));
    for (let i = 0; i < 60000 && s.phase !== 'over'; i++) {
      const p = s.phase === 'place' ? s.queue[0] : s.stage === 'drop' ? Object.keys(s.owe)[0] : s.stage === 'gold' ? Object.keys(s.pick)[0] : current(s), a = acts(S.phone(s, p, ctx).components);
      if (i % 50 === 0) { J(S.tv(s, ctx)); s.pids.forEach(q => J(S.phone(s, q, ctx))); }
      if (s.helper) { helped++; assert(!a.some(x => ['roll', 'find', 'sail', 'offer'].includes(x.type) || x.id === 'trade')); assert.notEqual(s.helper, s.pids[s.turn]); assert(k > 6); }
      if (S.test.season(s)) seen.add(s.season);
      const best = a.filter(x => ['build', 'place', 'raccoon', 'deal', 'find', 'gold', 'feast'].includes(x.type)), pages = a.filter(x => x.type === 'page' && ['town', 'cabin'].includes(x.id)), end = a.find(x => x.type === 'end');
      assert(a.length, 'always something to tap'); S.action(s, p, best.length ? pick(best) : pages.length ? pages[pages.length - 1] : a.find(x => x.type === 'bank') || (end && Math.random() < 0.25 ? end : pick(a)), ctx);   // a swap that's ready is confirmed
      for (const r of KEYS) { assert.equal(s.bank[r] + s.pids.reduce((n, q) => n + s.hands[q][r], 0), total, 'goods add up'); assert(s.bank[r] >= 0); }
    }
    if (s.phase === 'over') { done++; turns += s.turnNo; assert(S.test.points(s, s.winner) >= s.target); } feasts += Object.values(s.feasts).reduce((x, y) => x + y, 0);
  }
  assert.equal(done, 18); assert(helped > 0 && feasts > 0); assert.equal(seen.size, 4); return `18 won, about ${Math.round(turns / done)} turns each, ${feasts} feasts`;
});
ok('Settle Down for 7 and 8: whose building turn it is, and people leaving', () => {
  const start = (k) => { const s = make(S, k, 'valley'); s.phase = 'play'; s.stage = 'main'; s.turn = 1; s.queue = []; return s; }, next = (s) => S.action(s, S.test.current(s), { type: 'end' }, ctx), rich = (s, p) => { s.hands[p].rock = 4; };
  let s = start(8), at = s.pids.slice(); next(s); assert.equal(s.helper, null, 'skipped: nothing they could do'); assert.equal(s.turn, 2);
  s = start(8); at = s.pids.slice(); rich(s, at[5]); next(s); assert.equal(s.helper, at[5]); assert(S.action(s, at[5], { type: 'offer' }, ctx) || s.offer === null); S.action(s, at[5], { type: 'bank', give: 'rock', get: 'hay' }, ctx); assert.equal(s.hands[at[5]].hay, 1); next(s); assert.equal(s.helper, null); assert.equal(s.pids[s.turn], at[2]); assert.equal(s.stage, 'roll');
  for (const [who, then] of [[5, 2], [1, 2], [0, 2], [2, 3], [7, 2]]) { s = start(8); at = s.pids.slice(); rich(s, at[5]); next(s); S.remove(s, at[who], ctx); if (who !== 5) { assert.equal(s.helper, at[5]); next(s); } assert.equal(s.helper, null); assert.equal(s.pids[s.turn], at[then], `after player ${who} left`); }
  s = start(6); rich(s, s.pids[4]); next(s); assert.equal(s.helper, null, 'not with 6');
});
ok('Settle Down, The Seasons: what grows, and winter feasts', () => {
  const s = make(S, 3, 'seasons'), G = S.test.geo(s), [a, b] = s.pids; assert.equal(s.target, 11); s.phase = 'play'; s.queue = []; s.turn = 0; s.nodes = {};
  const i = s.hexes.findIndex((h, j) => h.res && j !== s.raccoon); s.nodes[G.hexes[i].n[0]] = { p: a, kind: 'cabin' }; s.nodes[G.hexes[i].n[3]] = { p: b, kind: 'town' }; s.hexes.forEach(h => { h.num = 0; }); s.hexes[i].num = 5;
  for (const [n, res, x, y] of [[0, 'wool', 2, 3], [0, 'hay', 1, 2], [1, 'hay', 2, 3], [2, 'wood', 2, 3], [2, 'clay', 1, 2], [3, 'hay', 0, 0], [3, 'wool', 1, 2]]) {
    s.season = n; s.hexes[i].res = res; s.stage = 'roll'; KEYS.forEach(r => [a, b].forEach(p => { s.hands[p][r] = 0; })); dice = [2, 3]; S.action(s, a, { type: 'roll' }, ctx); dice = null; assert.deepEqual([s.hands[a][res], s.hands[b][res]], [x, y], `${res} in season ${n}`); }
  const gift = () => { s.hands[a] = { wood: 2, clay: 0, wool: 2, hay: 2, rock: 0 }; }; s.stage = 'main'; s.season = 1; gift(); assert(S.action(s, a, { type: 'feast' }, ctx)); s.season = 3; const was = S.test.points(s, a);
  assert(!S.action(s, a, { type: 'feast' }, ctx)); assert.equal(S.test.points(s, a), was + 1); assert(S.action(s, a, { type: 'feast' }, ctx), 'one each winter'); assert.deepEqual(s.hands[a], { wood: 1, clay: 0, wool: 1, hay: 1, rock: 0 });
  s.season = 0; s.seasonLeft = 3; for (const n of [0, 0, 1, 1, 1, 2]) { s.stage = 'main'; S.action(s, S.test.current(s), { type: 'end' }, ctx); assert.equal(s.season, n); }
  s.season = 3; s.seasonLeft = 1; s.stage = 'main'; S.action(s, S.test.current(s), { type: 'end' }, ctx); assert.deepEqual([s.season, s.feasted.length], [0, 0]);
  const v = make(S, 3, 'valley'); v.phase = 'play'; v.stage = 'main'; v.queue = []; assert(S.action(v, v.pids[0], { type: 'feast' }, ctx)); assert.equal(S.test.season(v), null);
});
ok('Ludo, Wild Board: rockets, dice, shields and bananas', () => {
  const at = (v, a, b) => { const s = make(L, 2, v); s.players[0].tokens = a; s.players[1].tokens = b; s.turn = 0; return s; }, go = (s, v, i = 0) => { dice = [v]; L.action(s, 'p0', { type: 'roll' }, ctx); dice = null; J(L.phone(s, 'p0', ctx)); J(L.tv(s, ctx)); L.action(s, 'p0', { type: 'move', i }, ctx); return s.players[0].tokens[i]; };
  const far = [-1, -1, -1, -1];
  for (const lap of [0, 13, 26, 39]) { assert.equal(go(at('wild', [lap + 1, 0, -1, -1], far), 2), lap + 8, 'rocket'); assert.equal(go(at('wild', [lap + 7, 0, -1, -1], far), 4), lap + 7, 'banana'); assert.equal(go(at('classic', [lap + 1, 0, -1, -1], far), 2), lap + 3); }
  let s = at('wild', [2, 0, -1, -1], far); go(s, 3); assert.equal(s.turn, 0, 'rolls again'); s = at('classic', [2, 0, -1, -1], far); go(s, 3); assert.equal(s.turn, 1);
  s = at('wild', [2, 0, -1, -1], far); go(s, 4); assert(s.players[0].shield[0]); assert(J(L.tv(s, ctx)).includes('"sh":true'));
  // p1 sits opposite: their square 28 is p0's square 2
  s = at('wild', [1, 0, -1, -1], [28, -1, -1, -1]); s.players[1].shield = { 0: true }; go(s, 1); assert.equal(s.players[1].tokens[0], 28, 'the shield holds'); assert(!s.players[1].shield[0]); assert.equal(s.turn, 1, 'no extra roll for a blocked hit');
  s = at('wild', [1, 0, -1, -1], [28, -1, -1, -1]); go(s, 1); assert.equal(s.players[1].tokens[0], -1, 'no shield: back to base'); assert.equal(s.turn, 0);
  s = at('wild', [7, 0, -1, -1], [33, -1, -1, -1]); go(s, 4); assert.equal(s.players[1].tokens[0], -1, 'a banana can land on somebody'); s = at('wild', [49, 0, -1, -1], far); s.players[0].shield = { 0: true }; go(s, 3); assert(!s.players[0].shield[0], 'used up in the home lane');
});
ok('Mafia, Strange Folk: who is in, the Fool, the trap and the Lookout', () => {
  const count = (k, more) => { const s = M.create(P(k), ctx); s.edition = 'strange'; Object.assign(s.set, more); const d = M.test.deckFor(s); assert.equal(d.length, k); assert(d.includes('villager')); return ['fool', 'hunter', 'lookout'].filter(r => d.includes(r)).length; };
  assert.deepEqual([5, 6, 7, 8, 12, 16].map(k => count(k)), [1, 2, 2, 3, 3, 3]); assert(!M.test.deckFor(M.create(P(9), ctx)).includes('fool'));
  const night = (more) => { const s = make(M, 9, 'strange'); s.set.reveal = true; s.phase = 'night'; s.round = 1; s.roles = Object.fromEntries(['mafia', 'mafia', 'doctor', 'detective', 'fool', 'hunter', 'lookout', 'villager', 'villager'].map((r, i) => ['p' + i, r])); s.night = { mafia: {}, save: null, inspect: null, trap: null, watch: null, done: {} }; return Object.assign(s, more); };
  const tap = (s, i, t) => M.action(s, 'p' + i, { type: 'night', target: 'p' + t }, ctx), all = (s, kill, save, trap, watch = 7) => { tap(s, 0, kill); tap(s, 1, kill); tap(s, 2, save); tap(s, 3, 0); tap(s, 4, 0); tap(s, 5, trap); tap(s, 6, watch); s.pids.forEach(p => J(M.phone(s, p, ctx))); tap(s, 7, 0); tap(s, 8, 0); assert.equal(s.phase, 'dawn'); J(M.tv(s, ctx)); }, out = (s) => s.pids.filter(p => !s.alive[p]).join();
  let s = night(); all(s, 5, 7, 0); assert.equal(out(s), 'p0,p5', 'the trap takes them along'); s = night(); all(s, 5, 0, 0); assert.equal(out(s), 'p5', 'the Doctor protects from the trap too'); s = night(); all(s, 5, 5, 0); assert.equal(out(s), ''); s = night(); all(s, 7, 8, 0); assert.equal(out(s), 'p7', 'only when the Hunter is hit');
  for (const [t, busy] of [[0, true], [2, true], [5, true], [4, false], [7, false]]) { s = night(); tap(s, 6, t); assert.equal(s.seen.p6[0].busy, busy); assert(tap(s, 6, 1), 'one house a night'); for (const p of s.pids.filter(q => q !== 'p6')) assert(!/Out at night|At home/.test(J(M.phone(s, p, ctx)))); }
  // the Fool's phone looks like a Villager's at night, apart from their own role
  s = night(); const plain = (i) => J(M.phone(s, 'p' + i, ctx).components.slice(1)).replace(/"p\d"/g, ''); assert.equal(plain(4).includes('Who do you suspect'), plain(7).includes('Who do you suspect'));
  s = night({ phase: 'day', votes: {} }); s.pids.forEach((p, i) => M.action(s, p, { type: 'vote', target: i === 4 ? 'skip' : 'p4' }, ctx)); assert.equal(s.fooled, 'p4'); assert(!s.winner, 'the game goes on'); assert(J(M.phone(s, 'p4', ctx)).includes('You win')); s.winner = 'mafia'; s.phase = 'over'; assert(J(M.phone(s, 'p4', ctx)).includes('You won')); assert(J(M.tv(s, ctx)).includes('the Fool, got voted out'));
  s = night(); all(s, 4, 7, 0); assert(!s.fooled); s.winner = 'town'; s.phase = 'over'; assert(J(M.phone(s, 'p4', ctx)).includes('You lost')); s = night({ phase: 'day', votes: {} }); s.set.reveal = false; s.pids.forEach((p, i) => M.action(s, p, { type: 'vote', target: i === 4 ? 'skip' : 'p4' }, ctx)); assert(!J(M.tv(s, ctx)).includes('Fool wins'), 'kept secret when roles aren’t shown');
});
ok('Street King, Front Page: all eight headlines', () => {
  const s = make(Y, 3, 'news'), { rentFor, NEWS, headline, BOARD } = Y.test, [a, b] = s.order; assert.equal(s.news, null, 'round 1 is quiet');
  const seen = new Set(), end = () => { s.stage = 'end'; Y.action(s, s.order[s.turn], { type: 'endturn' }, ctx); }; for (let r = 0; r < 8; r++) { const was = s.news; end(); assert.equal(s.news, was); end(); assert.equal(s.news, was, 'it lasts the whole round'); end(); assert.notEqual(s.news, was); seen.add(s.news.id); assert(!/@|undefined/.test(headline(s))); J(Y.tv(s, ctx)); s.order.forEach(p => J(Y.phone(s, p, ctx))); } assert.equal(seen.size, Object.keys(NEWS).length, 'all before any repeats');
  const on = (id, g = 0) => { s.news = id && { id, g }; }, line = BOARD.findIndex(x => x.transit), tax = BOARD.findIndex(x => x.tax), jail = BOARD.findIndex(x => x.gotojail); s.owner = { 1: a, 2: a, 5: a, [line]: a };
  on(null); const base = [1, 5, line].map(i => rentFor(s, i)); for (const [id, f] of [['party', [2, 1, 1]], ['rain', [0.5, 0.5, 1]], ['strike', [1, 1, 0]]]) { on(id); assert.deepEqual([1, 5, line].map(i => rentFor(s, i)), base.map((x, i) => Math.ceil(x * f[i])), id); }
  const land = (i, id) => { on(id); s.turn = 1; s.stage = 'roll'; s.pl[b].pos = i - 3; s.pl[b].jail = 0; s.pl[b].doubles = 0; const was = s.pl[b].cash; dice = [1, 2]; Y.action(s, b, { type: 'roll' }, ctx); dice = null; return s.pl[b].cash - was; };
  assert.equal(land(tax, null), -BOARD[tax].tax); assert.equal(land(tax, 'holiday'), 0); assert.equal(s.stage, 'end'); assert.equal(land(line, 'strike'), 0); assert.equal(s.stage, 'end'); land(jail, 'police'); assert(!s.pl[b].jail); assert.equal(s.stage, 'end'); land(jail, null); assert(s.pl[b].jail);
  s.owner[1] = null; for (const [id, n] of [[null, 200], ['parade', 400]]) { on(id); s.turn = 1; s.stage = 'roll'; Object.assign(s.pl[b], { pos: BOARD.length - 2, jail: 0 }); const was = s.pl[b].cash; dice = [1, 2]; Y.action(s, b, { type: 'roll' }, ctx); dice = null; assert.equal(s.pl[b].cash - was, n, 'START ' + id); }
  s.owner = { 1: a, 2: a }; s.stage = 'end'; for (const [id, n] of [[null, 50], ['sale', 25]]) { on(id); const was = s.pl[a].cash; assert(!Y.action(s, a, { type: 'build', i: id ? 2 : 1 }, ctx)); assert.equal(was - s.pl[a].cash, n); } on(null); const was = s.pl[a].cash; Y.action(s, a, { type: 'undo' }, ctx); assert.equal(s.pl[a].cash - was, 25, 'you get back what you paid');
});
ok('Settle Down: the map rules hold on every map, alone and all together', () => {
  const { geo, MAPS } = S.test, hot = [6, 8], ends = [2, 12]; let maps = 0, touched = 0;
  const pairs = (s, f) => s.hexes.reduce((a, h, i) => a + geo(s).hexes[i].next.filter(j => j > i && f(h, s.hexes[j])).length, 0), two = (l) => (a, b) => l.includes(a.num) && l.includes(b.num);
  const count = { hot: two(hot), ends: two(ends), twins: (a, b) => a.num && a.num === b.num, same: (a, b) => a.res && a.res === b.res };
  for (const v of ['valley', 'isles']) for (const k of [4, 6, 8]) for (const rules of [{}, { ends: 'no' }, { twins: 'no' }, { same: 'no' }, { hot: 'yes' }, { ends: 'no', twins: 'no', same: 'no' }]) for (let g = 0; g < 4; g++) {
    const s = make(S, k, v, { rules }), M = MAPS[s.map]; maps++;
    for (const key of Object.keys(count)) { const n = pairs(s, count[key]); if ((rules[key] || (key === 'hot' ? 'no' : 'yes')) === 'no') assert.equal(n, 0, `${s.map} ${key} ${J(rules)}`); else touched += n; }
    assert.deepEqual(s.hexes.map(h => h.num).filter(Boolean).sort(), M.nums.slice().sort()); assert(!s.hexes.some(h => h.res === 'gold' && hot.includes(h.num)));
    for (const [r, n] of Object.entries(M.res)) assert.equal(s.hexes.filter((h, i) => h.res === r && !geo(s).hexes[i].isle).length, n);
  }
  assert(touched > 0); return `${maps} maps`;
});
ok('Settle Down: goods fly to the right people, and the asker sees every answer', () => {
  const fresh = () => require('../bundle/engine').createEngine({ random: Math.random, log: (e) => { if (/error/i.test(e)) throw new Error(e); }, sessionChanged() {}, toggleAddress() {}, lobbyInfo: () => ({ qrSvg: '' }) }), ids = P(4); let E = fresh();
  const load = (x) => { E = fresh(); assert(!E.restore(JSON.parse(J(x)), Date.now())); E.setOnline(ids); }, copy = () => JSON.parse(J(E.snapshot())), st = () => E.snapshot().state;
  E.setOnline(ids); ids.forEach(p => assert(!E.handle(p, { type: 'join', session: E.session(), values: { name: 'N' + p } }))); E.handle('tv', { type: 'playGame', gameId: 'settle' }); E.handle('tv', { type: 'real', v: false }); E.handle('tv', { type: 'begin' });
  let snap = copy(), s = snap.state;
  assert.equal(s.phase, 'place'); const [a, b, c, d] = s.pids, hex = s.hexes.findIndex(h => h.res && h.num), key = s.hexes[hex].res, G = S.test.geo(s);
  Object.assign(s, { phase: 'play', stage: 'raccoon', turn: 0, queue: [], raccoon: s.hexes.findIndex((h, i) => i !== hex && !G.hexes[i].next.includes(hex)), nodes: { [G.hexes[hex].n[0]]: { p: b, kind: 'cabin' } }, dice: [3, 4], page: {} }); KEYS.forEach(k => { s.hands[b][k] = 0; }); s.hands[b][key] = 1; load(snap);
  // a stolen card: only the thief is told what it is
  E.handle(a, { type: 'raccoon', i: hex }); assert.equal(st().hands[a][key], 1); const steps = (w) => ((E.viewFor(w).anim || {}).steps || []).filter(x => x.k === 'goods');
  assert.deepEqual(steps(a)[0].cards.map(x => x.k), [key]); assert.deepEqual(steps('tv')[0].cards, [{ to: a, from: b }]); for (const w of [b, c, d]) assert.equal(steps(w).length, 0);
  // an offer: heard by the others, answered, and shown to the one who asked
  const text = (w) => J(E.viewFor(w).components), sound = (w) => (E.viewFor(w).sfx || {}).kind; snap = copy(); const o = snap.state; o.hands[a] = { wood: 2, clay: 0, wool: 0, hay: 0, rock: 0 }; [b, c, d].forEach(p => { o.hands[p] = { wood: 0, clay: 1, wool: 0, hay: 0, rock: 0 }; }); load(snap);
  E.handle(a, { type: 'page', id: 'trade' }); E.handle(a, { type: 'adj', side: 'give', res: 'wood' }); E.handle(a, { type: 'adj', side: 'get', res: 'clay' }); E.handle(a, { type: 'offer' });
  assert.equal(sound(b), 'offer'); assert.notEqual(sound(a), 'offer'); assert(text(a).includes('Waiting for answers'));
  E.handle(b, { type: 'answer', yes: false }); assert.equal(sound(a), 'no'); assert.notEqual(sound(c), 'no'); assert(text(a).includes('👎 no'));
  E.handle(c, { type: 'answer', yes: false }); E.handle(d, { type: 'answer', yes: false }); assert(text(a).includes('Everyone said no')); assert(text('tv').includes('Everyone said no'));
  E.handle(d, { type: 'answer', yes: true }); assert.equal(sound(a), 'yes'); assert(text(a).includes('said yes!')); assert(E.viewFor(a).components[0].cls.includes('yes'), 'the answer is the first thing on the screen');
  E.handle(a, { type: 'page', id: 'trade' }); assert.equal(st().draft[a].give.wood, 1, 'changing an offer starts from the old one');
  E.handle(a, { type: 'deal', p: d }); assert.deepEqual(steps(a)[0].cards.map(x => x.k), ['clay']); assert.deepEqual(steps(d)[0].cards.map(x => x.k), ['wood']); assert.equal(steps(b).length, 0); assert.equal(steps('tv')[0].cards.length, 2);
  // only the players who were picked are asked
  const card = (w) => text(w).includes('offers you'); snap = copy(); snap.state.hands[a].wood = 2; [b, c, d].forEach(p => { snap.state.hands[p].clay = 1; }); load(snap);
  E.handle(a, { type: 'page', id: 'trade' }); E.handle(a, { type: 'adj', side: 'give', res: 'wood' }); E.handle(a, { type: 'adj', side: 'get', res: 'clay' });
  E.handle(a, { type: 'whom', p: a }); assert.deepEqual(st().draft[a].to, []); for (const p of [b, c, d, d]) E.handle(a, { type: 'whom', p }); assert.deepEqual(st().draft[a].to, [b, c]); E.handle(a, { type: 'whom' }); assert.deepEqual(st().draft[a].to, []);
  E.handle(a, { type: 'whom', p: b }); E.handle(a, { type: 'offer' }); assert(card(b) && !card(c) && !card(d)); assert.equal(sound(b), 'offer'); assert.notEqual(sound(c), 'offer');
  assert(E.handle(c, { type: 'answer', yes: true })); assert(!(c in st().offer.said)); E.handle(a, { type: 'deal', p: c }); assert(st().offer, 'no deal with someone who wasn’t asked');
  E.handle(b, { type: 'answer', yes: false }); assert(!text(a).includes('Everyone said no') && /👎 .* said no/.test(text(a)), 'one no is enough when only one was asked');
  E.handle(a, { type: 'page', id: 'trade' }); assert.deepEqual(st().draft[a].to, [b]); E.handle(b, { type: 'answer', yes: true }); E.handle(a, { type: 'deal', p: b }); assert(!st().offer); assert.equal(st().hands[a].clay, snap.state.hands[a].clay + 1);
  // the bank: tapping goods only marks them, the button swaps, and once
  snap = copy(); Object.assign(snap.state.hands[a], { wood: 8, hay: 0 }); snap.state.docks = snap.state.docks.map(() => 'any'); load(snap); const find = () => acts(E.viewFor(a).components).filter(x => x.type === 'bank'), wood = () => st().hands[a].wood;
  E.handle(a, { type: 'page', id: 'bank' }); assert.equal(find().length, 0); E.handle(a, { type: 'want', res: 'hay' }); assert.equal(find().length, 0); E.handle(a, { type: 'paywith', res: 'wood' }); assert.equal(wood(), 8, 'nothing is swapped yet'); assert.equal(find().length, 1);
  E.handle(a, find()[0]); assert(wood() < 8); assert.equal(st().hands[a].hay, 1); assert.equal(find().length, 0, 'pick again for another swap');
  // a roll: each phone gets exactly what went into its hand, after the dice
  const was = copy(), x = was.state; Object.assign(x, { stage: 'roll', offer: null, raccoon: x.hexes.findIndex(h => !h.res), dice: null, real: false, turnNo: 99 }); G.hexes.forEach((h, i) => { if (!x.hexes[i].sea && i % 2) x.nodes[h.n[2]] = { p: ids[i % 4], kind: 'town' }; }); let paid = 0;
  for (let g = 0; g < 40; g++) { load(was); const old = JSON.parse(J(x.hands)); E.handle(a, { type: 'roll' }); const after = st(); if (after.stage !== 'main') continue;
    for (const p of ids) { const got = steps(p).flatMap(q => q.cards), all = KEYS.reduce((n, k) => n + after.hands[p][k] - old[p][k], 0); assert.equal(got.length, Math.min(14, all)); paid += got.length; if (got.length) assert.equal(E.viewFor(p).anim.steps[0].k, 'dice'); } }
  assert(paid > 20); return `${paid} cards`;
});
console.log('\n9 checks passed');
