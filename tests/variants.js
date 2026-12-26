// House rules: every option on every list really changes the game the way it says, and the usual rules stay the usual ones.
const assert = require('assert'), V = require('../bundle/variants');
let T = 2e12, n = 0, dice = []; const ok = (name, f) => { f(); n++; console.log('✓ ' + name); };
const ctx = { isHost: p => p === 'tv', now: () => T, player: id => ({ id }), name: id => id, color: () => '#fff', shuffle: a => a.slice(), pick: a => a[0], rint: (l, h) => (dice.length ? dice.shift() : l) };
const P = (k) => [...Array(k)].map((_, i) => 'p' + i), G = (id) => require('../bundle/games/' + id), J = JSON.stringify;
const mk = (id, k, rules, more) => Object.assign(G(id).create(P(k), ctx), { rules, real: false }, more);
const act = (id, s, p, m) => G(id).action(s, p, m, ctx);

ok('the first option of every rule is the usual one, and the rulebooks list them all', () => {
  const book = require('../bundle/public/rules.json');
  for (const id of Object.keys(V.RULES)) { assert.deepEqual(book[id].house, V.book(id), id); const s = G(id).create(P(Math.max(4, G(id).min)), ctx); assert.deepEqual(V.changed(id, s), []); for (const [k, r] of Object.entries(V.RULES[id])) { assert.equal(V.of(id)(s, k), r.opts[0][0]); assert.equal(V.of(id)({ rules: { [k]: 'junk' } }, k), r.opts[0][0]); } }
  for (const id of Object.keys(book)) if (!V.has(id)) assert(!book[id].house, id);
});

// ---- Street King
const town = (rules, more) => { const s = mk('tycoon', 3, rules, more); act('tycoon', s, 'tv', { type: 'begin' }); return s; };
const roll = (s, a, b) => { dice = [a, b]; return act('tycoon', s, s.order[s.turn], { type: 'roll' }); };
ok('Street King: the City Park pot, START, lockup rent, the first lap and building', () => {
  for (const pot of [false, true]) {
    let s = town(pot ? { park: 'pot' } : {}); s.pl.p0.pos = 7; roll(s, 1, 2); assert.equal(s.pl.p0.cash, 1400); assert.equal(s.pot || 0, pot ? 100 : 0);
    s.stage = 'roll'; s.pl.p0.pos = 11; roll(s, 1, 2); assert.equal(s.pl.p0.cash, pot ? 1500 : 1400); assert(!s.pot);
  }
  for (const [v, exact, past] of [['once', 1700, 1700], ['double', 1900, 1700]]) { let s = town({ start: v }); s.pl.p0.pos = 25; roll(s, 1, 2); assert.equal(s.pl.p0.cash, exact); s = town({ start: v }); s.pl.p0.pos = 26; s.owner[1] = 'p0'; roll(s, 1, 2); assert.equal(s.pl.p0.cash, past); }
  for (const [v, cash] of [['yes', 1495], ['no', 1500]]) { const s = town({ jail: v }); s.owner[1] = 'p1'; s.pl.p1.jail = 1; s.pl.p0.pos = 26; s.pl.p0.cash = 1300; roll(s, 1, 2); assert.equal(s.pl.p0.cash, cash); assert.equal(s.stage, 'end'); }
  for (const [v, a, b] of [['now', 'buy', 'buy'], ['lap', 'end', 'buy']]) { const s = town({ lap: v }); roll(s, 1, 4); assert.equal(s.stage, a); s.stage = 'roll'; s.pl.p0.pos = 26; roll(s, 1, 2); assert.equal(s.stage, b); }
  for (const v of ['even', 'any']) { const s = town({ even: v }); s.owner[1] = s.owner[2] = 'p0'; assert(!act('tycoon', s, 'p0', { type: 'build', i: 1 })); assert.equal(!act('tycoon', s, 'p0', { type: 'build', i: 1 }), v === 'any'); assert.equal(s.houses[1], v === 'any' ? 2 : 1); if (v === 'any') { act('tycoon', s, 'p0', { type: 'build', i: 2 }); assert(!act('tycoon', s, 'p0', { type: 'sell', i: 2 })); } }
});
ok('Street King: a street nobody buys is auctioned to everyone', () => {
  const open = (k) => { const s = town({ auction: 'auction' }); roll(s, 1, 4); act('tycoon', s, 'p0', { type: 'pass' }); assert.equal(s.stage, 'auction'); return s; }, up = (s, p, add, from) => act('tycoon', s, p, { type: 'bidup', add, from });
  let s = town({}); roll(s, 1, 4); act('tycoon', s, 'p0', { type: 'pass' }); assert.equal(s.stage, 'end', 'usually it stays free');
  s = open(); assert(!up(s, 'p1', 50, 0)); assert(up(s, 'p1', 10, 50), 'not over yourself'); assert(up(s, 'p2', 10, 0), 'not on an old price'); assert(!up(s, 'p0', 10, 50)); assert(act('tycoon', s, 'p0', { type: 'bidout' }), 'the highest bidder stays in');
  assert(act('tycoon', s, 'p0', { type: 'endturn' })); assert(act('tycoon', s, 'p1', { type: 'mortgage', i: 1 })); for (const p of s.pids) J(G('tycoon').phone(s, p, ctx)); J(G('tycoon').tv(s, ctx));
  act('tycoon', s, 'p1', { type: 'bidout' }); assert.equal(s.stage, 'auction'); act('tycoon', s, 'p2', { type: 'bidout' }); assert.equal(s.owner[5], 'p0'); assert.equal(s.pl.p0.cash, 1440); assert.equal(s.stage, 'end');
  s = open(); T += 60000; G('tycoon').tick(s, ctx); assert(!s.owner[5]); assert.equal(s.stage, 'end', 'nobody bid');
  s = open(); up(s, 'p1', 100, 0); G('tycoon').remove(s, 'p1', ctx); assert.equal(s.auction.by, null); assert.equal(s.auction.high, 0); G('tycoon').remove(s, 'p0', ctx); assert(!s.auction); assert.equal(s.phase, 'over');
  s = open(); G('tycoon').remove(s, 'p0', ctx); assert(!s.auction); assert.equal(s.stage, 'roll');
  s = open(); s.pl.p1.cash = 5; s.pl.p2.cash = 5; up(s, 'p0', 10, 0); assert.equal(s.owner[5], 'p0', 'nobody else could pay more');
});

// ---- Ludo
const ludo = (rules, a, b) => { const s = mk('ludo', 2, rules); act('ludo', s, 'tv', { type: 'begin' }); s.players[0].tokens = a; s.players[1].tokens = b; return s; };
const step = (s, v, i) => { dice = [v]; act('ludo', s, 'p0', { type: 'roll' }); return act('ludo', s, 'p0', { type: 'move', i }); };
ok('Ludo: three 6s, pairs, extra rolls and the last step', () => {
  for (const v of ['lose', 'fine']) { const s = ludo({ sixes: v }, [0, 9, -1, -1], [-1, -1, -1, -1]); step(s, 6, 0); step(s, 6, 0); dice = [6]; act('ludo', s, 'p0', { type: 'roll' }); assert.equal(s.sixes === 3, v === 'lose'); }
  // Red on 1; two of Yellow's (26 further) on Red's square 4
  for (const [v, over, onto, hit] of [['safe', true, true, 0], ['wall', false, false, 0], ['none', true, true, 2]]) {
    const at = [1, 20, -1, -1], y = [30, 30, -1, -1]; assert.equal(!step(ludo({ block: v }, at.slice(), y.slice()), 5, 0), over, v + ' past');
    const s = ludo({ block: v }, at.slice(), y.slice()); assert.equal(!step(s, 3, 0), onto, v + ' onto'); assert.equal(s.players[1].tokens.filter(t => t === -1).length - 2, hit);
  }
  for (const v of ['roll', 'none']) { let s = ludo({ bonus: v }, [1, 20, -1, -1], [30, -1, -1, -1]); step(s, 3, 0); assert.equal(s.players[1].tokens[0], -1); assert.equal(s.turn === 0, v === 'roll'); s = ludo({ bonus: v }, [53, 20, -1, -1], [-1, -1, -1, -1]); step(s, 3, 0); assert.equal(s.turn === 0, v === 'roll'); }
  for (const v of ['exact', 'over']) { const s = ludo({ exact: v }, [54, 20, -1, -1], [-1, -1, -1, -1]); assert.equal(!step(s, 5, 0), v === 'over'); assert.equal(s.players[0].tokens[0], v === 'over' ? 56 : 54); }
});

// ---- Settle Down
ok('Settle Down: early 7s, the kind raccoon and the card limit', () => {
  const start = (rules) => { const s = mk('settle', 3, rules); act('settle', s, 'tv', { type: 'begin' }); for (let k = 0; k < 200 && s.phase === 'place'; k++) act('settle', s, 'tv', { type: 'auto', who: s.queue[0], stage: s.stage }); assert.equal(s.phase, 'play'); return s; };
  const seven = (s) => { dice = [3, 4]; act('settle', s, s.pids[s.turn], { type: 'roll' }); };
  for (const v of ['raccoon', 'again']) { const s = start({ early: v }); seven(s); assert.equal(s.stage, v === 'again' ? 'roll' : 'raccoon'); s.stage = 'roll'; s.turnNo = 7; seven(s); assert.equal(s.stage, 'raccoon', 'only the first two rounds'); }
  for (const v of ['any', 'kind']) { const s = start({ kind: v }); seven(s); const me = s.pids[s.turn], near = s.hexes.findIndex((h, i) => i !== s.raccoon && J(G('settle').phone(s, me, ctx)) && Object.entries(s.nodes).some(([k, b]) => b.p !== me && G('settle').test.geo(s).hexes[i].n.includes(Number(k)))); assert.equal(!act('settle', s, me, { type: 'raccoon', i: near }), v === 'any'); }
  for (const [v, a, b] of [[7, 4, 5], [9, 0, 5], [0, 0, 0]]) for (const [n, want] of [[8, a], [10, b]]) { const s = start({ limit: v }), p = s.pids[1]; s.hands[p] = { wood: n, clay: 0, wool: 0, hay: 0, rock: 0 }; seven(s); assert.equal(s.owe[p] || 0, want); if (want) assert(J(G('settle').phone(s, p, ctx)).includes(`more than ${v} cards`)); }
});

// ---- Mafia
ok('Mafia: ties, a split Mafia and the Doctor', () => {
  const day = (rules) => { const s = mk('mafia', 7, rules); act('mafia', s, 'tv', { type: 'begin' }); s.phase = 'day'; s.round = 1; s.votes = {}; s.roles = { p0: 'mafia', p1: 'mafia', p2: 'doctor', p3: 'detective', p4: 'villager', p5: 'villager', p6: 'villager' }; return s; };
  const vote = (s, v) => v.forEach((t, i) => act('mafia', s, 'p' + i, { type: 'vote', target: t })), tie = ['p5', 'p5', 'p5', 'p6', 'p6', 'p6', 'skip'], out = (s) => s.pids.filter(p => !s.alive[p]);
  let s = day({}); vote(s, tie); assert.equal(s.phase, 'verdict'); assert.deepEqual(out(s), []);
  s = day({ tie: 'fate' }); vote(s, tie); assert.equal(out(s).length, 1); assert(['p5', 'p6'].includes(out(s)[0]));
  s = day({ tie: 'again' }); vote(s, tie); assert.equal(s.phase, 'day'); assert(act('mafia', s, 'p0', { type: 'vote', target: 'p4' })); assert(!J(G('mafia').phone(s, 'p0', ctx)).includes('"target":"p4"')); vote(s, ['p5', 'p5', 'p5', 'p5', 'p6', 'p6', 'skip']); assert.deepEqual(out(s), ['p5']);
  s = day({ tie: 'again' }); vote(s, tie); vote(s, tie); assert.equal(s.phase, 'verdict'); assert.deepEqual(out(s), [], 'only once');
  const night = (rules, a, b, save) => { const q = day(rules); q.phase = 'night'; q.night = { mafia: {}, save: null, inspect: null, done: {} }; act('mafia', q, 'p0', { type: 'night', target: a }); act('mafia', q, 'p1', { type: 'night', target: b }); q.err = act('mafia', q, 'p2', { type: 'night', target: save }); act('mafia', q, 'tv', { type: 'force', phase: 'night' }); return q; };
  assert.equal(out(night({}, 'p5', 'p6', 'p3')).length, 1); assert.equal(out(night({ agree: 'all' }, 'p5', 'p6', 'p3')).length, 0); assert.equal(out(night({ agree: 'all' }, 'p5', 'p5', 'p3')).length, 1);
  assert.deepEqual(out(night({}, 'p2', 'p2', 'p2')), []); s = night({ self: 'no' }, 'p2', 'p2', 'p2'); assert(s.err); assert.deepEqual(out(s), ['p2']);
  for (const v of ['no', 'yes']) { const q = day({ repeat: v }); q.phase = 'night'; q.night = { mafia: {}, save: null, inspect: null, done: {} }; q.lastSave = 'p4'; assert.equal(!act('mafia', q, 'p2', { type: 'night', target: 'p4' }), v === 'yes'); }
});

// ---- Hot Potato
ok('Hot Potato: the timer, and what a wrong answer does', () => {
  const live = (rules) => { const s = mk('potato', 3, rules); s.cats = [require('../bundle/packs/index').BUILTIN.potato[0].id]; act('potato', s, 'tv', { type: 'go' }); return s; }, tv = (s) => J(G('potato').tv(s, ctx)), ph = (s, p) => J(G('potato').phone(s, p, ctx)), other = (s) => s.pids.find(p => p !== s.holder);
  const wrong = (s) => act('potato', s, s.holder, { type: 'answer', value: s.question.options.find(o => o !== s.question.a) }), right = (s) => act('potato', s, s.holder, { type: 'answer', value: s.question.a }), late = (s) => { T += 60000; G('potato').tick(s, ctx); };
  let s = live({}); for (const v of [tv(s), ph(s, s.holder), ph(s, other(s))]) assert(v.includes(`"endsAt":${s.fuseStart + s.fuse}`)); right(s); assert(ph(s, s.holder).includes('endsAt'), 'also while choosing who to throw it to');
  s = live({ fuse: 'secret' }); for (const v of [tv(s), ph(s, s.holder), ph(s, other(s))]) assert(!v.includes('endsAt') && !v.includes(String(s.fuse)));
  s = live({}); late(s); assert.equal(s.phase, 'boom'); assert(tv(s).includes('Time ran out. 2 lives left')); assert(ph(s, 'p1').includes('Time ran out'));
  s = live({}); assert(wrong(s)); assert.equal(s.phase, 'live'); late(s); assert(tv(s).includes('Time ran out, after a wrong answer'));
  s = live({}); wrong(s); T += 2000; right(s); act('potato', s, s.holder, { type: 'pass', target: other(s) }); late(s); assert(!tv(s).includes('after a wrong'), 'someone else’s mistake');
  s = live({ wrong: 'boom' }); const h = s.holder; wrong(s); assert.equal(s.phase, 'boom'); assert.equal(s.lives[h], 2); assert(tv(s).includes('Wrong answer. 2 lives left')); assert(ph(s, h).includes('Wrong answer'));
  s.lives[h] = 1; T += 6000; G('potato').tick(s, ctx); wrong(s); assert(tv(s).includes('Wrong answer. They are out of the game'));
});

// ---- The Inside Job, Word Spies, Letter Hunt
ok('The Inside Job: the fifth team goes without a vote', () => {
  for (const v of ['moles', 'go']) { const s = mk('heist', 5, { five: v }); act('heist', s, 'tv', { type: 'begin' }); s.phase = 'pick'; s.no = 4; const l = s.pids[s.lead % 5]; s.team = s.pids.slice(0, 2); J(G('heist').tv(s, ctx)); act('heist', s, l, { type: 'propose' }); assert.equal(s.phase, v === 'go' ? 'job' : 'vote'); J(G('heist').tv(s, ctx)); s.pids.forEach(p => J(G('heist').phone(s, p, ctx))); }
});
ok('Word Spies: guesses per clue', () => {
  for (const [v, want] of [['plus', 3], ['exact', 2]]) { const s = mk('words', 4, { extra: v }); Object.assign(s, { phase: 'play', stage: 'clue', turn: 'red', givers: { red: 'p0', blue: 'p1' }, cards: [] }); act('words', s, 'p0', { type: 'clue', values: { word: 'sky', num: '2' } }); assert.equal(s.guessesLeft, want); act('words', s, 'p0', { type: 'clue' }); }
});
ok('Letter Hunt: shared words and the shortest word', () => {
  for (const [v, pts] of [['none', 0], ['all', 1]]) { const s = mk('letters', 3, { shared: v }); act('letters', s, 'tv', { type: 'go' }); s.words = { p0: ['cat'], p1: ['cat'], p2: [] }; s.phase = 'challenge'; s.chEnds = T + 9e4; assert.equal(J(G('letters').phone(s, 'p2', ctx)).includes('CAT'), v === 'all'); J(G('letters').tv(s, ctx)); act('letters', s, 'tv', { type: 'endchallenge' }); assert.equal(s.scores.p0, pts); assert.equal(s.scores.p1, pts); }
  for (const v of [3, 4]) { const s = mk('letters', 2, { min: v }); act('letters', s, 'tv', { type: 'go' }); s.grid = 'CATSABCDEFGHIJKL'.split(''); act('letters', s, 'p0', { type: 'path', path: [0, 1, 2] }); assert.equal(s.words.p0.length, v === 3 ? 1 : 0); act('letters', s, 'p0', { type: 'path', path: [0, 1, 2, 3] }); assert.equal(s.words.p0.length, v === 3 ? 2 : 1); }
});

// ---- card games
ok('Lineup: lines to win and dead cards', () => {
  for (const [teams, v, before, wins] of [[2, 'usual', 0, false], [2, 'usual', 1, true], [2, '1', 0, true], [2, '3', 1, false], [2, '3', 2, true], [3, '2', 0, false], [3, 'usual', 0, true]]) {
    const s = mk('line', teams === 3 ? 3 : 2, { need: v }, { teams }); act('line', s, 'tv', { type: 'begin' }); const p = s.pids[0], t = s.team[p]; for (const i of [22, 23, 24, 25]) s.chips[i] = t;
    s.lines = { [t]: Array.from({ length: before }, () => []) }; s.hands[p][0] = s.board[26]; s.sel[p] = 0; assert(!act('line', s, p, { type: 'play', i: 26 })); assert.equal(s.phase === 'over', wins, `${teams} teams, ${v}, ${before}`);
  }
  for (const v of ['free', 'turn']) { const s = mk('line', 2, { dead: v }); act('line', s, 'tv', { type: 'begin' }); const p = s.pids[0], c = s.board[11]; s.board.forEach((x, i) => { if (x === c) s.chips[i] = 1; }); s.hands[p][0] = c; assert(!act('line', s, p, { type: 'dead', card: 0 })); assert.equal(s.turn, v === 'turn' ? 1 : 0); }
});
ok('Bluff: climbing ranks, no passing, and who starts after a call', () => {
  const start = (rules) => { const s = mk('bluff', 3, rules); act('bluff', s, 'tv', { type: 'begin' }); s.turn = 0; s.hands = { p0: ['KS', '2S', '3S'], p1: ['AS', '4S', '5S'], p2: ['6S', '7S', '8S'] }; return s; };
  const lay = (s, p, i, r) => { act('bluff', s, p, { type: 'pick', card: i }); return act('bluff', s, p, { type: 'play', rank: r }); };
  let s = start({ rank: 'up' }); lay(s, 'p0', 0, 'K'); assert.equal(s.rank, 'A'); assert(J(G('bluff').tv(s, ctx)).includes('1 × K')); assert(act('bluff', s, 'p1', { type: 'pass' })); assert(!J(G('bluff').phone(s, 'p1', ctx)).includes('"pass"')); lay(s, 'p1', 0); assert.equal(s.rank, '2');
  act('bluff', s, 'p2', { type: 'call' }); assert.equal(s.show.lie, false, 'an ace was the right thing to say'); assert.equal(s.show.claim, '1 × A');
  s = start({}); lay(s, 'p0', 0, 'K'); assert.equal(s.rank, 'K'); assert(!act('bluff', s, 'p1', { type: 'pass' }));
  for (const [v, truth, next] of [['right', true, 'p0'], ['right', false, 'p1'], ['pile', true, 'p1'], ['pile', false, 'p0']]) { s = start({ next: v }); lay(s, 'p0', truth ? 0 : 1, 'K'); act('bluff', s, 'p1', { type: 'call' }); assert.equal(s.show.next, next); T += 9000; G('bluff').tick(s, ctx); assert.equal(s.pids[s.turn], next); }
});
ok('Letter Hunt: the dictionary, three votes each, and sneaking in fakes', () => {
  const D = require('../bundle/dictionary'); for (const w of ['cat', 'cats', 'box', 'boxes', 'went', 'children', 'stopped', 'cities', 'pizza', 'bigger', 'emails', 'colour']) assert(D.has(w), w); for (const w of ['xqz', 'catt', 'citys', 'boxs', 'zzz', 's', '']) assert(!D.has(w), w);
  const L = G('letters'), go = (k, rules) => { const s = mk('letters', k, rules); act('letters', s, 'tv', { type: 'go' }); s.grid = 'CATSXQZDABEFGHIJ'.split(''); return s; }, sw = (s, p, path) => act('letters', s, p, { type: 'path', path });
  const vote = (s, words) => { s.words = words; s.phase = 'challenge'; s.chEnds = T + 9e4; }, flag = (s, p, w) => act('letters', s, p, { type: 'flag', w });
  let s = go(2, {}); assert(/dictionary/.test(sw(s, 'p0', [4, 5, 6]))); assert(!sw(s, 'p0', [0, 1, 2])); assert.deepEqual(s.words.p0, ['cat']);
  s = go(2, { dict: 'off' }); assert(!sw(s, 'p0', [4, 5, 6])); assert.deepEqual(s.words.p0, ['xqz']);
  const real = Object.assign({}, ctx, { pick: (a) => a[Math.floor(Math.random() * a.length)] }), deal = (s) => { s.phase = 'results'; L.action(s, 'tv', { type: 'go' }, real); };   // truly random grids
  // the phones get every good word on the grid, as numbers, so a swipe can turn green; exactly the words the game would take
  s = go(2, {}); act('letters', s, 'tv', { type: 'endround' }); { const s2 = mk('letters', 2, {}); let n = 0; for (let k = 0; k < 12; k++) { deal(s2); const ok = new Set(s2.ok), near = (a, b) => a !== b && Math.max(Math.abs((a >> 2) - (b >> 2)), Math.abs(a % 4 - b % 4)) === 1;
    const walk = (p) => { const w = L.wordOf(s2.grid, 4, p); if (w.length >= 3) { assert.equal(ok.has(D.code(w)), D.has(w), w); n++; } if (p.length < 5) for (let i = 0; i < 16; i++) if (!p.includes(i) && near(p[p.length - 1], i)) walk(p.concat(i)); }; for (let i = 0; i < 16; i++) walk([i]); } assert(n > 1e4); }
  s = go(2, { dict: 'off' }); assert.equal(s.ok, null);
  // difficulty: easy has clearly more words, hard doesn't tell the phones what counts, and leaves the shortest word to the house rule
  { const words = (level) => { const s = mk('letters', 2, {}); act('letters', s, 'tv', { type: 'set', key: 'level', value: level }); assert.equal(s.level, level); let n = 0; for (let k = 0; k < 40; k++) { deal(s); n += s.ok ? s.ok.length : 0; } return n / 40; };
    const e = words('easy'), n = words('normal'); assert(e > n * 1.25, `easy ${e}, normal ${n}`); assert.equal(words('hard'), 0);
    const s = mk('letters', 2, {}); act('letters', s, 'p1', { type: 'set', key: 'level', value: 'hard' }); assert.equal(s.level, 'normal', 'only the host'); act('letters', s, 'tv', { type: 'set', key: 'level', value: 'silly' }); assert.equal(s.level, 'normal');
    act('letters', s, 'tv', { type: 'set', key: 'level', value: 'hard' }); act('letters', s, 'tv', { type: 'go' }); s.grid = 'CATSABCDEFGHIJKL'.split('');
    assert(!sw(s, 'p0', [0, 1, 2])); assert.deepEqual(s.words.p0, ['cat']); s.rules = { min: 4 }; assert(/4\+/.test(sw(s, 'p1', [0, 1, 2]))); assert(!sw(s, 'p1', [0, 1, 2, 3])); assert(!/"ok":/.test(J(L.phone(s, 'p0', ctx)))); }
  // usual: three votes, even against real words; a vote can be taken back
  s = go(4, {}); vote(s, { p0: ['cat', 'dog', 'sun', 'pen'], p1: [], p2: [], p3: [] }); for (const w of ['cat', 'dog', 'sun']) assert(!flag(s, 'p1', w)); assert(/3 votes/.test(flag(s, 'p1', 'pen'))); assert(!flag(s, 'p1', 'dog')); assert(!flag(s, 'p1', 'pen')); flag(s, 'p2', 'cat');
  act('letters', s, 'tv', { type: 'endchallenge' }); assert.equal(s.scores.p0, 3, 'only the cat had half the votes'); assert.equal(s.scores.p1, 0);
  s = go(3, { dict: 'off' }); vote(s, { p0: ['cat', 'dog', 'sun', 'pen'], p1: [], p2: [] }); for (const w of ['cat', 'dog', 'sun', 'pen']) assert(!flag(s, 'p1', w));
  // fakes: three at most, nobody else is told, one spotter is enough, and real words are safe
  s = go(3, { dict: 'sneak' }); for (const p of [[4, 5, 6], [5, 6, 7], [6, 5, 4]]) assert(!sw(s, 'p0', p)); assert(/already/.test(sw(s, 'p0', [7, 6, 5]))); assert(!sw(s, 'p0', [0, 1, 2])); assert.equal(s.words.p0.length, 4);
  assert(/"fakes":\["xqz"/.test(J(L.phone(s, 'p0', ctx)))); assert(!/xqz/i.test(J(L.phone(s, 'p1', ctx)) + J(L.tv(s, ctx))), 'only you know about your fakes');
  vote(s, s.words); flag(s, 'p1', 'xqz'); flag(s, 'p2', 'xqz'); flag(s, 'p1', 'cat'); flag(s, 'p2', 'cat'); for (const v of [J(L.tv(s, ctx)), J(L.phone(s, 'p2', ctx))]) assert(!/❌|spotted|got away/.test(v));
  act('letters', s, 'tv', { type: 'endchallenge' }); assert.equal(s.scores.p0, 3, 'the cat and two fakes'); assert.equal(s.scores.p1, 1); assert.equal(s.scores.p2, 1); assert(/got away/.test(J(L.tv(s, ctx))) && /spotted/.test(J(L.tv(s, ctx))));
  // alone, or with nothing to vote on, there is no waiting
  s = go(1, {}); sw(s, 'p0', [0, 1, 2]); T += 2e5; L.tick(s, ctx); assert.equal(s.phase, 'results'); assert.equal(s.scores.p0, 1); s = go(3, {}); T += 2e5; L.tick(s, ctx); assert.equal(s.phase, 'results');
});
ok('Bluff: only the player whose turn it is can call, or anyone if the house says so', () => {
  const start = (rules) => { const s = mk('bluff', 3, rules); act('bluff', s, 'tv', { type: 'begin' }); s.turn = 0; s.hands = { p0: ['KS', '2S'], p1: ['AS', '4S'], p2: ['6S', '7S'] }; return s; };
  const lay = (s, p, r) => { act('bluff', s, p, { type: 'pick', card: 0 }); return act('bluff', s, p, { type: 'play', rank: r }); }, sees = (s, p) => J(G('bluff').phone(s, p, ctx)).includes('"type":"call"');
  let s = start({}); lay(s, 'p0', 'K'); assert(sees(s, 'p1') && !sees(s, 'p2') && !sees(s, 'p0')); assert(act('bluff', s, 'p2', { type: 'call' })); assert(!s.show); act('bluff', s, 'p0', { type: 'call' }); assert(!s.show);
  act('bluff', s, 'p1', { type: 'pass' }); assert(sees(s, 'p2') && !sees(s, 'p1')); act('bluff', s, 'p2', { type: 'call' }); assert.equal(s.show.by, 'p2');
  s = start({ call: 'any' }); lay(s, 'p0', 'K'); assert(sees(s, 'p1') && sees(s, 'p2') && !sees(s, 'p0')); act('bluff', s, 'p2', { type: 'call' }); assert.equal(s.show.by, 'p2');
  // last cards: the next player calls, lets it go, or runs out of time
  const end = (rules) => { const x = start(rules); x.hands.p0 = ['2S']; lay(x, 'p0', 'K'); assert(x.ends); return x; };
  s = end({}); assert(sees(s, 'p1') && !sees(s, 'p2')); act('bluff', s, 'p2', { type: 'call' }); act('bluff', s, 'p2', { type: 'pass' }); assert(!s.show && s.phase === 'play'); act('bluff', s, 'p1', { type: 'call' }); assert(s.show.lie); assert.equal(s.hands.p0.length, 1);
  s = end({}); act('bluff', s, 'p1', { type: 'pass' }); assert.equal(s.winner, 'p0'); s = end({}); T += 13000; G('bluff').tick(s, ctx); assert.equal(s.winner, 'p0');
  s = end({}); G('bluff').remove(s, 'p1', ctx); assert(sees(s, 'p2')); s = end({ call: 'any' }); assert(sees(s, 'p2'));
});
ok('28: the first bid, bidding over a partner, and asking for the trump', () => {
  const B = G('tw28').test, at = { pids: P(4), turn: 2, bid: 0, bidder: null };
  for (const v of [14, 15, 16]) assert.equal(B.minBid({ ...at, rules: { min: v } }), v); assert.equal(B.minBid({ ...at, bid: 15, bidder: 'p0', rules: {} }), 20); assert.equal(B.minBid({ ...at, bid: 15, bidder: 'p0', rules: { mate: 'any' } }), 16);
  for (const v of ['must', 'any']) { const s = mk('tw28', 4, { ask: v }); Object.assign(s, { phase: 'play', bidder: 'p0', bid: 14, turn: 1, trump: 'S', down: '7S', open: false, first: { p0: ['7S'], p1: [], p2: [], p3: [] }, hands: { p0: ['8H'], p1: ['JS', '7D'], p2: ['9H'], p3: ['KH'] }, trick: [{ p: 'p0', c: 'AH' }] }); act('tw28', s, 'p1', { type: 'open' }); assert(s.open); assert.equal(B.legal(s, 'p1').length, v === 'must' ? 1 : 2); }
});
ok('Seep: under 9 points, the first seep and the last card', () => {
  const last = (rules, hands, more) => { const s = mk('seep', 4, rules); act('seep', s, 'tv', { type: 'begin' }); Object.assign(s, { phase: 'play', turn: 0, loose: ['5H'], houses: [], hands, seep: [0, 0], got: [[], []] }, more); if (s.phase === 'play') act('seep', s, 'p0', { type: 'do', card: '5S', move: 'take:5H' }); return s; };
  for (const [v, won] of [['lose', 1], ['play', -1]]) { const s = last({ low: v }, { p0: ['5S'], p1: [], p2: [], p3: [] }, { seep: [50, 0], taker: 1, got: [[], ['KS', 'QS', 'JS', '10S', '9S', '8S', '7S', '6S', '4S', '3S', '2S', 'AS', '10D', 'AH', 'AD', 'AC']] }); assert.equal(s.result.pts[0], 5); assert.equal(s.result.won, won); }
  for (const v of ['no', 'yes']) { const s = last({ last: v }, { p0: ['5S'], p1: [], p2: [], p3: [] }); assert(s.result, 'the deal is over'); assert.equal(s.result.seep[0], v === 'yes' ? 50 : 0); }
  for (const v of [25, 50]) { const s = last({ first: v }, { p0: ['9S', '2D'], p1: [], p2: [], p3: [] }, { phase: 'first', bid: 9, loose: ['9H'], deck: ['KD', 'QD', 'JD', '8D'] }); assert(!act('seep', s, 'p0', { type: 'do', card: '9S', move: 'take:9H' })); assert.equal(s.seep[0], v); }
});
ok('Chip Bank: what a blackjack pays', () => {
  for (const [v, chips] of [['3:2', 1150], ['6:5', 1120], ['2:1', 1200]]) { const s = mk('chips', 2, { bj: v }); s.mode = 'blackjack'; s.settings.bank = 'house'; act('chips', s, 'tv', { type: 'begin' }); const h = s.hand; h.stage = 'settle'; s.chips.p0 = 900; h.hands = { p0: [{ bet: 100, doubled: false, surrendered: false, result: 'bj' }] }; h.total = { p0: 100 }; J(G('chips').tv(s, ctx)); act('chips', s, 'tv', { type: 'bjpay' }); assert.equal(s.chips.p0, chips); }
});
console.log(`\n${n} checks passed`);
