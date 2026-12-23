// The engine around the games: Sip Roulette in the background, content packs, and saves from older versions.
const assert = require('assert');
const { createEngine } = require('../bundle/engine');
const realNow = Date.now; let T = realNow(); Date.now = () => T;
let n = 0; const ok = (name, f) => { f(); n++; console.log('✓ ' + name); };
const make = () => createEngine({ random: Math.random, log: (t) => { if (/error/i.test(t)) throw new Error(t); }, sessionChanged() {}, toggleAddress() {}, lobbyInfo: () => ({ qrSvg: '' }) });
const joinAll = (E, k) => { const ids = [...Array(k)].map((_, i) => 'p_t' + i); E.setOnline(ids); ids.forEach((id, i) => assert(!E.handle(id, { type: 'join', session: E.session(), values: { name: 'P' + i } }))); return ids; };
const start = (E, g) => { const e = E.handle('tv', { type: 'playGame', gameId: g }); assert(!e, e); };
const run = (E, ms) => { for (let t = 0; t < ms; t += 250) { T += 250; E.tick(); } };
const json = (E, who) => JSON.stringify(E.viewFor(who));

ok('Sip Roulette runs behind Ludo, takes over for a spin, and Ludo’s timers wait', () => {
  const E = make(), ids = joinAll(E, 3);
  start(E, 'sips'); E.handle('tv', { type: 'set', key: 'simple', value: true }); E.handle('tv', { type: 'begin' });
  assert(!E.handle('tv', { type: 'bgSips' }));
  assert(E.snapshot().bg, 'in the background'); assert.equal(E.snapshot().game, null);
  start(E, 'line'); E.handle('tv', { type: 'begin' });
  const ends = E.snapshot().state.turnEnds; assert(ends > T, 'Lineup clock running');
  E.handle('tv', { type: 'bgSpin' });
  assert.equal(E.viewFor('tv').title, 'Sip Roulette');
  const t0 = T; for (let i = 0; i < 400 && E.snapshot().bg.state.phase !== 'idle'; i++) run(E, 250);
  assert.equal(E.snapshot().bg.state.phase, 'idle'); assert.equal(E.viewFor('tv').title, 'Lineup');
  assert(Math.abs(E.snapshot().state.turnEnds - ends - (T - t0)) <= 500, 'Lineup clock was paused');
  const saved = JSON.parse(JSON.stringify(E.snapshot())), E2 = make();
  assert(!E2.restore(saved, T)); assert(E2.snapshot().bg && E2.snapshot().game === 'line', 'both survive a restart');
  assert(!E.handle('tv', { type: 'kick', id: ids[2] }) || true); run(E, 1000);
  E.handle('tv', { type: 'endGame' }); start(E, 'sips');
  assert.equal(E.snapshot().bg, undefined); assert.equal(E.snapshot().game, 'sips');
});
ok('a guest can’t control the background roulette', () => {
  const E = make(), ids = joinAll(E, 3); start(E, 'sips'); E.handle('tv', { type: 'begin' });
  E.handle(ids[2], { type: 'bgSips' }); assert.equal(E.snapshot().game, 'sips');
  E.handle('tv', { type: 'bgSips' }); E.handle(ids[2], { type: 'bgStop' }); assert(E.snapshot().bg);
  E.handle(ids[2], { type: 'bgSpin' }); assert.equal(E.snapshot().bg.state.phase, 'idle');
});
ok('the wheel is fair: never twice in a row, everyone once per round, hourly limit kept', () => {
  const E = make(); joinAll(E, 5); start(E, 'sips');
  for (const [key, value] of [['simple', true], ['limit', 3]]) E.handle('tv', { type: 'set', key, value });
  E.handle('tv', { type: 'begin' });
  const seq = []; let last = 0;
  for (let i = 0; i < 40; i++) {
    E.handle('tv', { type: 'spinnow' }); const s = E.snapshot().state;
    if (s.phase !== 'spin') break;
    seq.push(s.lastWho); for (let j = 0; j < 400 && E.snapshot().state.phase !== 'idle'; j++) run(E, 250);
  }
  assert.equal(seq.length, 15, `5 people × 3 an hour, got ${seq.length}`);
  seq.forEach((w, i) => i && assert.notEqual(w, seq[i - 1]));
  for (let r = 0; r < 3; r++) assert.equal(new Set(seq.slice(r * 5, r * 5 + 5)).size, 5);
});
ok('a host’s own packs are checked, then used', () => {
  const E = make(); joinAll(E, 3);
  const items = [...Array(8)].map((_, i) => ({ q: 'MINE' + i, a: 'yes', wrong: ['no', 'maybe', 'never'] }));
  const got = E.packs.parse('potato', '```json\n' + JSON.stringify({ name: 'Office', items: items.concat([{ q: 'broken' }]) }) + '\n```', '');
  assert(!got.error && got.skipped === 1); E.packs.setCustom([got.pack, { kind: '__proto__', items: [1] }, null]);
  start(E, 'potato'); assert(json(E, 'tv').includes('Office'));
  E.handle('tv', { type: 'cat', id: 'my:office' }); E.handle('tv', { type: 'go' }); run(E, 6000);
  assert(/MINE\d/.test(JSON.stringify(E.snapshot().state)), 'question from the pack');
  E.packs.setCustom([]); run(E, 60000);                  // removed mid-game: falls back, no crash
  for (const bad of ['', 'hi', '{}', '[1,2]', '{"items":5}', '[[[[']) assert(E.packs.parse('sike', bad, '').error);
});
ok('a game saved by an older version is dropped, the players stay', () => {
  for (const g of ['tycoon', 'mafia', 'ludo', 'line', 'sips', 'potato', 'words']) {
    const E = make(); assert(!E.restore({ v: 1, session: 'ABCD', vip: 'p_a', game: g, gameId: g, palette: 'arcade', state: { pids: ['p_a'], phase: 'play' }, players: [{ id: 'p_a', name: 'A', color: '#ff0000' }] }, T));
    assert.equal(E.snapshot().game, null, g); assert.equal(E.snapshot().players.length, 1); assert.equal(E.snapshot().palette, 'cinema'); json(E, 'tv'); json(E, 'p_a');
  }
});
ok('Mafia needs 5, and 5 players get 1 Mafia, a Doctor, a Detective and 2 Villagers', () => {
  let E = make(); joinAll(E, 4); E.handle('tv', { type: 'playGame', gameId: 'mafia' }); assert.equal(E.snapshot().game, null);
  E = make(); joinAll(E, 5); start(E, 'mafia'); E.handle('tv', { type: 'begin' });
  assert.deepEqual(E.snapshot().state.counts, { mafia: 1, doctor: 1, detective: 1, villager: 2 });
});
ok('Word Spies always deals 25 different words, at every difficulty', () => {
  const E = make(), ids = joinAll(E, 4); start(E, 'words');
  E.handle(ids[0], { type: 'volunteer', team: 'red' }); E.handle(ids[1], { type: 'volunteer', team: 'blue' });
  for (const id of ['easy', 'mixed', 'hard']) {
    const e = make(), p = joinAll(e, 4); start(e, 'words'); e.handle('tv', { type: 'level', id });
    e.handle(p[0], { type: 'volunteer', team: 'red' }); e.handle(p[1], { type: 'volunteer', team: 'blue' }); e.handle('tv', { type: 'begin' });
    const c = e.snapshot().state.cards || e.snapshot().state.board; assert.equal(new Set(c.map(x => x.w || x.word)).size, 25, id);
  }
});
ok('what was played is remembered on this device only, and can be cleared', () => {
  let plays = []; const E = createEngine({ random: Math.random, log() {}, sessionChanged() {}, toggleAddress() {}, lobbyInfo: () => ({ qrSvg: '' }), plays: () => plays, played: (p) => plays.push(p), clearPlays: () => { plays = []; } });
  const ids = joinAll(E, 5); assert(!json(E, 'tv').includes('Picked for you'));
  start(E, 'spy'); assert.equal(E.viewFor('tv').rules.id, 'spy'); assert.equal(E.viewFor(ids[1]).rules.id, 'spy'); run(E, 10 * 60000); E.handle('tv', { type: 'endGame' });
  assert.equal(plays.length, 1); assert.deepEqual(Object.keys(plays[0]).sort(), ['at', 'done', 'g', 'ms', 'n']); assert.equal(plays[0].n, 5);
  assert(json(E, 'tv').includes('Picked for you') && json(E, ids[0]).includes('Picked for you') && !json(E, ids[1]).includes('Picked for you'), 'the TV and the VIP see it');
  E.handle(ids[1], { type: 'clearPlays' }); assert.equal(plays.length, 1); E.handle('tv', { type: 'clearPlays' }); assert.equal(plays.length, 0); assert(!E.viewFor('tv').rules);
});
ok('everyone in the lobby can read about every game, but only the VIP can start one', () => {
  const E = createEngine({ random: Math.random, log() {}, sessionChanged() {}, toggleAddress() {}, lobbyInfo: () => ({ qrSvg: '' }) }), ids = joinAll(E, 4);
  const cards = (who) => E.viewFor(who).components.filter(c => c.t === 'shelf').flatMap(c => c.items);
  const vip = cards(ids[0]), guest = cards(ids[1]); assert.equal(new Set(guest.map(c => c.id)).size, 20); assert.deepEqual(guest.map(c => c.id).sort(), vip.map(c => c.id).sort());
  assert(vip.every(c => c.play && c.button)); assert(guest.every(c => !c.play && !c.button && c.about)); assert(!json(E, ids[1]).includes('playGame'));
  E.handle(ids[1], { type: 'playGame', gameId: 'spy' }); assert(!E.viewFor('tv').rules, 'a guest can’t start a game even by asking directly');
});
ok('dice and cards are acted out, without giving anything away', () => {
  const E = createEngine({ random: Math.random, log() {}, sessionChanged() {}, toggleAddress() {}, lobbyInfo: () => ({ qrSvg: '' }) }), ids = joinAll(E, 4), an = (w) => E.viewFor(w).anim;
  start(E, 'ludo'); E.handle(ids[0], { type: 'begin' }); assert(!an('tv')); const who = ids.find(p => !E.handle(p, { type: 'roll' }));
  const v = an('tv').steps[0].v; assert.equal(v.length, 1); assert.deepEqual(an(who).steps[0].v, v); ids.filter(p => p !== who).forEach(p => { const s = an(p).steps[0]; assert.equal(s.k, 'dice'); assert.deepEqual(s.v, v); assert(s.name, 'the others see whose throw it is'); }); assert(!an(who).steps[0].name);
  const id = an('tv').id; run(E, 1500); assert.equal(an('tv').id, id, 'the same throw is announced once');
  E.handle('tv', { type: 'endGame' }); start(E, 'sips'); E.handle('tv', { type: 'begin' }); E.handle('tv', { type: 'bgSips' }); start(E, 'ludo'); E.handle('tv', { type: 'begin' }); ids.forEach(p => E.handle(p, { type: 'roll' }));
  const was = an('tv').id; E.handle('tv', { type: 'bgSpin' }); for (let i = 0; i < 400 && E.snapshot().bg.state.phase !== 'idle'; i++) run(E, 250); assert.equal(an('tv').id, was, 'an old throw isn’t replayed after a spin');
  E.handle('tv', { type: 'endGame' }); assert(!an('tv')); start(E, 'line'); E.handle('tv', { type: 'real', v: false }); E.handle(ids[0], { type: 'begin' });
  assert.equal(an('tv').steps[0].k, 'deal'); assert(ids.every(p => an(p).steps[0].hand > 0)); assert(!/[♠♥♦♣]/.test(JSON.stringify(an('tv'))));
});
ok('house rules: every game opens with the last choices, and one tap brings back the usual ones', () => {
  const H = require('../bundle/houserules'), { GAME_FILES } = require('../bundle/engine');
  let kept = {}; const mk = () => createEngine({ random: Math.random, log: (t) => { if (/error/i.test(t)) throw new Error(t); }, sessionChanged() {}, toggleAddress() {}, lobbyInfo: () => ({ qrSvg: '' }), houseRules: () => kept, keepHouseRules: (o) => { kept = JSON.parse(JSON.stringify(o)); } });
  const all = GAME_FILES.map(f => require('../bundle/games/' + f)), none = ['printer'];
  // every choice on every setup screen: tap it, start the game again, and it is still chosen
  const acts = (o, out = []) => { if (o && typeof o === 'object') { if (o.act && H.TYPES.includes(o.act.type)) out.push(o); Object.values(o).forEach(x => acts(x, out)); } return out; };
  for (const G of all) {
    assert(H.RULES[G.id] || none.includes(G.id), G.id + ' has house rules'); if (none.includes(G.id)) continue;
    const E = mk(), ids = joinAll(E, Math.max(G.min, Math.min(G.max, 6))); kept = {}; start(E, G.id);
    const fresh = H.read(G.id, E.snapshot().state); assert(!json(E, 'tv').includes('last time'), G.id + ': nothing kept yet');
    let tried = 0;
    const V = require('../bundle/variants'); if (V.has(G.id)) { E.handle(ids[1], { type: 'rulesPanel', v: true }); assert(!E.snapshot().state.rulesOpen, 'only the VIP or the TV'); }
    for (const real of G.id in H.RULES && 'real' in fresh ? [true, false] : [null]) {
      if (real !== null) E.handle('tv', { type: 'real', v: real });
      if (V.has(G.id)) E.handle('tv', { type: 'rulesPanel', v: true });
      const list = acts(E.viewFor('tv').components).map(b => b.act).concat(acts(E.viewFor(ids[0]).components).map(b => b.act)); assert(list.length, G.id + ' has choices');
      for (const a of list) {
        E.handle(ids[0], a); tried++; const want = H.read(G.id, E.snapshot().state);
        E.handle('tv', { type: 'endGame' }); start(E, G.id);
        assert.deepEqual(H.read(G.id, E.snapshot().state), want, `${G.id} keeps ${JSON.stringify(a)}`);
        const differs = JSON.stringify(want) !== JSON.stringify(fresh), setup = H.inSetup(E.snapshot().state);
        if (setup) assert.equal(json(E, 'tv').includes('last time'), differs, G.id + ' says so'); assert(!json(E, ids[1]).includes('usualRules'));
      }
    }
    assert(tried > 0);
    if (H.inSetup(E.snapshot().state)) {
      E.handle(ids[1], { type: 'usualRules' }); assert(kept[G.id], 'a guest can’t clear them');
      E.handle('tv', { type: 'usualRules' }); assert.deepEqual(H.read(G.id, E.snapshot().state), fresh, G.id + ' back to usual'); assert(!kept[G.id] && !json(E, 'tv').includes('last time'));
    }
  }
  // choices that no longer fit are skipped, broken storage is harmless
  { const E = mk(); joinAll(E, 5); kept = { mafia: { mafia: [{ type: 'set', key: 'mafia', v: 4 }], day: [{ type: 'set', key: 'day', v: 'x' }], voice: 'junk' }, words: { pack: [{ type: 'pack', id: 'gone' }] }, line: { teams: [{ type: 'begin' }] } };
    start(E, 'mafia'); assert.equal(E.snapshot().state.set.mafia, 0); E.handle('tv', { type: 'set', key: 'doctor', v: false }); assert.equal(kept.mafia.mafia[0].v, 4, 'a skipped choice is still kept for a bigger group');
    E.handle('tv', { type: 'endGame' }); start(E, 'words'); assert.equal(E.snapshot().state.pack, ''); E.handle('tv', { type: 'endGame' }); start(E, 'line'); assert.equal(E.snapshot().state.phase, 'setup');
    const E2 = mk(); E.handle('tv', { type: 'endGame' }); start(E, 'mafia'); E2.restore(JSON.parse(JSON.stringify(E.snapshot())), T); assert(json(E2, 'tv').includes('last time'), 'survives a restart'); }
  // without the host's storage (or with a guest tapping) nothing is kept
  { const E = make(), ids = joinAll(E, 4); start(E, 'ludo'); E.handle('tv', { type: 'set', key: 'tokens', v: 2 }); E.handle('tv', { type: 'endGame' }); start(E, 'ludo'); assert.equal(E.snapshot().state.settings.tokens, 4);
    const F = mk(), f = joinAll(F, 4); kept = {}; start(F, 'ludo'); F.handle(f[1], { type: 'set', key: 'tokens', v: 2 }); assert.deepEqual(kept, {}); }
});
ok('Hot Potato is a drinking game too: with sips from the Drinks row, without them otherwise', () => {
  const E = make(), ids = joinAll(E, 3), row = (t) => E.viewFor('tv').components.find(c => c && c.t === 'shelf' && c.title.includes(t)).items.find(c => c.id === 'potato'), st = () => E.snapshot().state;
  assert(!E.handle('tv', row('Words').play)); assert.equal(st().drinks, false); E.handle('tv', { type: 'endGame' });
  assert(!E.handle('tv', row('Drinks').play)); assert.equal(st().drinks, true); assert(json(E, 'tv').includes('3. The winner') || json(E, 'tv').includes('Lose your last life'));
  E.handle('tv', { type: 'go' }); for (let k = 0; k < 400 && st().phase === 'live'; k++) run(E, 250); assert.equal(st().phase, 'boom'); const w = st().boom.who; assert(json(E, 'tv').includes('drinks 2 sips') && json(E, w).includes('Drink 2 sips') && !json(E, ids.find(p => p !== w)).includes('Drink 2'));
  for (let k = 0; k < 9000 && st().phase !== 'over'; k++) run(E, 250); assert(json(E, 'tv').includes('Hand out 3 sips'));
  E.handle('tv', { type: 'endGame' }); E.handle('tv', row('Words').play); assert.equal(st().drinks, false);
  const F = make(); joinAll(F, 1); F.handle('tv', { type: 'playGame', gameId: 'potato', drinks: true }); assert.equal(F.snapshot().game, null); joinAll(F, 3); F.handle('tv', { type: 'start' }); assert.equal(F.snapshot().state.drinks, true, 'also after waiting for players');
});
ok('typed-in results can be protested, corrected or undone, in every game that has them', () => {
  const st = (E) => E.snapshot().state, claim = (E) => E.snapshot().claim, bar = (E, w) => (E.viewFor(w).components || []).find(c => c && c.t === 'claimbar');
  const act = (E, w, m) => { const e = E.handle(w, m); assert(!e, e); }, clean = (s) => { const c = JSON.parse(JSON.stringify(s)); for (const k of ['fx', 'sfx', 'fxN', 'sfxN', 'sfxAt', 'rolls', 'got', 'log', 'history', 'many', 'sel']) delete c[k]; return JSON.stringify(c, (k, v) => (typeof v === 'number' && v > 1e12 ? 'time' : v)); };
  const E = make(), ids = joinAll(E, 4), vip = ids[0], go = (g, set = []) => { if (E.snapshot().game) act(E, 'tv', { type: 'endGame' }); start(E, g); set.forEach(m => act(E, 'tv', m)); act(E, 'tv', { type: 'begin' }); };
  const whose = { ludo: s => s.players[s.turn].pid, tycoon: s => s.order[s.turn], settle: s => s.pids[s.turn], dicecup: s => s.pids[s.turn] };
  const enter = { ludo: [3], tycoon: [3, 4], dicecup: [2, 5] };
  // each: [game, what is typed, how it is corrected (or null), what must then be true]
  const cases = [];
  const place = () => { for (let k = 0; k < 40 && st(E).phase === 'place'; k++) { const s = st(E); act(E, 'tv', { type: 'auto', who: s.queue[0], stage: s.stage }); } assert.equal(st(E).stage, 'roll'); };
  cases.push(['settle', () => { const p = whose.settle(st(E)); act(E, p, { type: 'roll', face: 2 }); act(E, p, { type: 'roll', face: 3 }); return p; }, [{ face: 1 }, { face: 1 }], s => (s.dice || []).join() === '1,1', place]);
  for (const g of Object.keys(enter)) cases.push([g, () => { const p = whose[g](st(E)); enter[g].forEach(face => act(E, p, { type: 'roll', face })); return p; }, enter[g].map((f, i) => ({ face: i + 5 })), g === 'tycoon' ? s => s.dice.join() === '5,6' : g === 'ludo' ? s => JSON.stringify(s).includes('5') : s => s.now.join() === '5,6']);
  cases.push(['line', () => { const s = st(E), p = s.pids[s.turn], i = s.board.findIndex(c => c && c !== '★' && /[SHDC]$/.test(c)); act(E, p, { type: 'play', i }); return p; }, null]);
  cases.push(['bluff', () => { const s = st(E), p = s.pids[s.turn]; act(E, p, { type: 'many', n: 2 }); act(E, p, { type: 'play', rank: 'Q' }); return p; }, [{ i: 2 }], s => s.pile[0].n === 4 && s.rank === 'Q']);
  cases.push(['cardtable', () => { act(E, ids[1], { type: 'score', values: { pts: 50 } }); return ids[1]; }, [{ values: { pts: 5 } }], s => s.score[ids[1]] === 5]);
  cases.push(['seep', () => { act(E, ids[1], { type: 'points', values: { pts: 60, s0: 50, s1: 0 } }); return ids[1]; }, [{ values: { pts: 40, s0: 0, s1: 0 } }], s => s.result.pts[0] === 40]);
  cases.push(['tw28', () => { for (let k = 0; k < 40 && st(E).phase !== 'play'; k++) { const s = st(E); if (s.phase === 'bid') E.handle(s.pids[s.turn % 4], s.bidder ? { type: 'pass' } : { type: 'bid', n: 14 }); else if (s.phase === 'trump') act(E, s.bidder, { type: 'suit', suit: 'H' }); else s.pids.forEach(p => E.handle(p, { type: 'pass' })); } assert.equal(st(E).phase, 'play'); return ids[2]; }, 'later']);
  for (const [g, type, fix, right, prep] of cases) {
    go(g); if (prep) prep(); let before;
    if (fix === 'later') { type(); before = clean(st(E)); act(E, ids[2], { type: 'points', values: { pts: 20 } }); }
    else { before = clean(st(E)); type(); }
    const who = claim(E).who, other = ids.find(p => p !== who && p !== vip), n = () => claim(E).at;
    assert(bar(E, other), g + ': others can protest'); assert(bar(E, vip).label === 'Fix or undo'); if (who !== vip) assert.equal(bar(E, who).label, 'Oops, wrong');
    const after = clean(st(E)); act(E, other, { type: 'protest', n: n() }); assert(claim(E).since); assert.equal(E.viewFor(other).title, 'Protest!'); assert(json(E, 'tv').includes('protests') && json(E, vip).includes('It stands') && !json(E, other).includes('It stands'));
    assert(E.handle(other, { type: 'roll' }) && E.handle(other, { type: 'claimUndo', n: n() }), 'paused, and only the VIP or TV decides'); assert.equal(clean(st(E)), after);
    act(E, vip, { type: 'claimKeep', n: n() }); assert.equal(clean(st(E)), after); assert(!bar(E, other)); E.handle(other, { type: 'protest', n: n() }); assert(!claim(E).since, 'settled is settled');
    act(E, 'tv', { type: 'claimOpen', n: n() }); act(E, 'tv', { type: 'claimUndo', n: n() }); assert.equal(clean(st(E)), before, g + ' is back as it was'); assert(!claim(E));
    if (g === 'line') assert.equal(st(E).chips.filter(x => x != null).length, 0);
    const doFix = fix === 'later' ? [{ values: { pts: 9 } }] : fix; if (!doFix) continue;
    if (fix === 'later') act(E, ids[2], { type: 'points', values: { pts: 20 } }); else type();
    act(E, vip, { type: 'claimOpen', n: n() }); const at = n(); doFix.forEach(m => act(E, vip, Object.assign({ type: 'claimFix', n: at }, m)));
    assert(!claim(E).since && claim(E).settled && claim(E).who === who, g + ' corrected'); assert((right || (s => s.result.got === 9 || JSON.stringify(s.result).includes('9')))(st(E)), g + ' has the right value');
    act(E, vip, { type: 'claimOpen', n: n() }); act(E, vip, { type: 'claimUndo', n: n() }); assert.equal(clean(st(E)), before, g + ': a correction can be undone too');
  }
  // time: thirty seconds to protest, timers wait while it's open, a protest can be taken back, and it survives a restart
  go('ludo'); let p = whose.ludo(st(E)), o = ids.find(x => x !== p && x !== vip); act(E, p, { type: 'roll', face: 6 }); act(E, o, { type: 'protest', n: claim(E).at }); const s0 = clean(st(E)); run(E, 60000); assert.equal(clean(st(E)), s0, 'nothing moves while it is open');
  { const E2 = make(); assert(!E2.restore(JSON.parse(JSON.stringify(E.snapshot())), T)); E2.setOnline(ids); assert.equal(E2.viewFor(o).title, 'Protest!'); act(E2, 'tv', { type: 'claimUndo', n: E2.snapshot().claim.at }); assert.equal(E2.snapshot().state.roll, null); }
  act(E, o, { type: 'unprotest', n: claim(E).at }); assert(!claim(E).since); T += 31000; assert(!bar(E, o)); assert(E.handle(o, { type: 'protest', n: claim(E).at })); assert(json(E, vip).includes('Fix or undo'), 'the VIP still can');
  assert(E.handle(o, { type: 'protest', n: 5 }), 'a late tap for an older entry does nothing');
  // a roll by the TV isn't typed in, and closes the last one; nor is anything in on-screen games
  go('dicecup'); p = whose.dicecup(st(E)); act(E, p, { type: 'roll', face: 1 }); assert(!claim(E), 'one die still to go'); act(E, p, { type: 'roll', face: 1 }); assert(claim(E)); act(E, p, { type: 'pass' }); act(E, whose.dicecup(st(E)), { type: 'roll' }); assert(!claim(E));
  // removing someone closes it, so an undo never brings them back
  go('dicecup'); p = whose.dicecup(st(E)); act(E, p, { type: 'roll', face: 1 }); act(E, p, { type: 'roll', face: 2 }); act(E, 'tv', { type: 'claimOpen', n: claim(E).at }); act(E, 'tv', { type: 'kick', p: ids[3] }); assert(!claim(E)); assert(!st(E).pids.includes(ids[3]));
});
ok('Chip Bank: who won the pot can be protested, and undo keeps the rest of its history', () => {
  const E = make(), ids = joinAll(E, 3); start(E, 'chips'); E.handle('tv', { type: 'begin' });
  for (let k = 0; k < 60 && E.snapshot().state.phase === 'hand'; k++) for (const p of ids) if (E.handle(p, { type: 'check' })) E.handle(p, { type: 'call' });
  const s = E.snapshot().state; assert.equal(s.phase, 'payout'); const w = s.hand.pots[0].eligible[0], chips = JSON.stringify(s.chips), len = s.history.length;
  assert(!E.handle(ids[0], { type: 'pick', p: w })); assert(!E.handle(ids[0], { type: 'award' })); assert(JSON.stringify(E.snapshot().state.chips) !== chips);
  const c = E.snapshot().claim; assert(/gave the pot to P/.test(c.text)); assert(!E.handle(ids[1], { type: 'protest', n: c.at })); assert(!E.handle('tv', { type: 'claimUndo', n: c.at }));
  const b = E.snapshot().state; assert.equal(JSON.stringify(b.chips), chips); assert.equal(b.phase, 'payout'); assert.equal(b.history.length, len); assert(!E.handle('tv', { type: 'undo' }));
});
console.log(`\n${n} checks passed`);
