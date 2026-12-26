// Pegs and Jokers: the traditional race moved by cards instead of dice. Rules follow pagat.com's basic game;
// the regional differences are house rules (variants.js).
// A peg is -1 in its start, 0…L-1 on the shared track, or HOME + k in its own home row.
const N = require('../num'); const PEGS = N.R(2, 5);
const C = require('./cardkit');
const rule = require('../variants').of('pegs');
const SEATS = [['Red', '#e5484d'], ['Blue', '#3b82f6'], ['Green', '#2fa866'], ['Yellow', '#f2c230'], ['Purple', '#a259d9'], ['Orange', '#f2812b'], ['Pink', '#ec5fa3'], ['Teal', '#22b8b0']].map(([label, color]) => ({ label, color }));
const SIDE = 18, IN = 3, OUT = 8, HOME = 1000;        // holes per side, and the two that matter on each player's own side
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'X'];
const NAME = (r) => (r === 'X' ? 'joker' : { A: 'ace', J: 'jack', Q: 'queen', K: 'king' }[r] || r);

const len = (s) => s.sides * SIDE, wrap = (s, n) => ((n % len(s)) + len(s)) % len(s);
const door = (s, k) => s.players[k].side * SIDE + IN, gate = (s, k) => s.players[k].side * SIDE + OUT;
const seatOf = (s, pid) => s.players.findIndex(p => p.pid === pid);
const at = (s) => s.players[s.turn];
const allHome = (st, k) => st[k].every(x => x >= HOME);
const pals = (s, k) => s.players.map((_, i) => i).filter(i => !s.players[i].gone && s.players[i].team === s.players[k].team);
const snap = (s) => s.players.map(p => p.pegs.slice());

// ---------- moving ----------
// whoever's pegs this player moves: their own, or once those are home, the next teammate's to their left
function moving(s, st, k) {
  for (let d = 0; d < s.players.length; d++) { const i = (k + d) % s.players.length; if (!s.players[i].gone && s.players[i].team === s.players[k].team && !allHome(st, i)) return i; }
  return -1;
}
// put peg i of player k on hole q; whoever stands there is sent off. → false when that isn't allowed
function land(s, st, k, i, q, hits, depth = 0) {
  if (depth > 6) return false;
  for (let o = 0; o < st.length; o++) for (let j = 0; j < st[o].length; j++) {
    if (st[o][j] !== q || (o === k && j === i)) continue;
    if (o === k) return false;                         // never onto your own peg
    if (s.players[o].team !== s.players[k].team) { st[o][j] = -1; hits.push({ o, back: true }); }
    else { const d = door(s, o); if (d === q) return false; st[o][j] = -2; if (!land(s, st, o, j, d, hits, depth + 1)) return false; hits.push({ o, back: false }); }   // a partner is helped along to their in-spot
  }
  st[k][i] = q; return true;
}
// every way peg i of player k can go n holes (backwards when n < 0) → new positions
function go(s, st, k, i, n) {
  const p = st[k][i], out = [], mine = (q) => st[k].some((x, j) => j !== i && x === q);
  const put = (q) => { const t = st.map(a => a.slice()), hits = []; if (q >= HOME) { t[k][i] = q; out.push({ st: t, hits, q }); } else if (land(s, t, k, i, q, hits)) out.push({ st: t, hits, q }); };
  const row = (from, to) => { for (let h = from; h <= to; h++) if (mine(HOME + h)) return false; return to < st[k].length; };
  if (p < 0) return out;
  if (p >= HOME) { if (n > 0 && row(p - HOME + 1, p - HOME + n)) put(p + n); return out; }
  const clear = (d) => { for (let h = 1; h <= Math.abs(d); h++) if (mine(wrap(s, p + Math.sign(d) * h))) return false; return true; };
  const left = wrap(s, door(s, k) - p);                // steps to the in-spot
  if (n > left && clear(left) && row(0, n - left - 1)) put(HOME + n - left - 1);
  if (clear(n)) put(wrap(s, p + n));
  return out;
}
const count = (s, r) => (r === 'A' ? 1 : 'JQK'.includes(r) ? (rule(s, 'faces') === 'ten' ? 10 : 11 + 'JQK'.indexOf(r)) : r === '8' ? -8 : Number(r));

// everything a card can do for the player in seat k: [{ id, steps, st, hits }]
function moves(s, k, r) {
  const st = snap(s), found = new Map(), m = moving(s, st, k);
  if (m < 0) return [];
  const add = (steps, t, hits) => { const key = JSON.stringify(t); if (!found.has(key)) found.set(key, { id: steps.map(x => x.id).join('+'), steps, st: t, hits }); };
  const one = (from, seat, n, not = -1) => from[seat].flatMap((_, i) => (i === not ? [] : go(s, from, seat, i, n).map(x => ({ x, step: { id: `${seat}.${i}.${n}.${x.q >= HOME ? 'h' : 't'}`, seat, i, n, q: x.q } }))));
  const start = st[m].findIndex(x => x === -1);
  if (r === 'X') {                                     // onto a hole where somebody else's peg stands
    const from = st[m].map((x, i) => i).filter(i => st[m][i] < HOME && (st[m][i] >= 0 || i === start));
    for (const i of from) for (let o = 0; o < st.length; o++) if (o !== m && !s.players[o].gone) st[o].forEach((q) => {
      if (q < 0 || q >= HOME) return; const t = st.map(a => a.slice()), hits = [];
      if (land(s, t, m, i, q, hits)) add([{ id: `${m}.${i}.x${q}`, seat: m, i, joker: o, q }], t, hits);
    });
    return [...found.values()];
  }
  if ('AJQK'.includes(r) && start >= 0) { const t = st.map(a => a.slice()), hits = []; if (land(s, t, m, start, gate(s, m), hits)) add([{ id: `${m}.${start}.out`, seat: m, i: start, out: true, q: gate(s, m) }], t, hits); }
  one(st, m, count(s, r)).forEach(({ x, step }) => add([step], x.st, x.hits));
  const split = (a, b) => one(st, m, a).forEach(({ x, step }) => {
    const m2 = moving(s, x.st, k); if (m2 < 0) return;   // the last own peg went home: the rest can go to a partner's
    one(x.st, m2, b, m2 === m ? step.i : -1).forEach(y => add([step, y.step], y.x.st, x.hits.concat(y.x.hits)));
  });
  if (r === '7') for (let a = 1; a < 7; a++) split(a, 7 - a);
  if (r === '9' && rule(s, 'nine') === 'split') for (let a = 1; a < 9; a++) { split(a, a - 9); split(a - 9, a); }
  return [...found.values()];
}
const canPlay = (s, k, hand) => hand.some(c => C.rank(c) !== 'X' && moves(s, k, C.rank(c)).length);   // nobody has to play a joker

// ---------- turns ----------
function draw(s, ctx) {
  if (!s.deck.length) { s.deck = ctx.shuffle(s.pile); s.pile = []; }
  return s.deck.pop();
}
function startTurn(s, ctx) {
  s.sel = null; s.first = null; s.fresh = null;
  if (!s.real) { const c = draw(s, ctx); if (c) { at(s).hand.push(c); C.sort(at(s).hand); s.fresh = c; } }
}
function winner(s) {
  const st = snap(s), left = s.players.filter(p => !p.gone), teams = [...new Set(left.map(p => p.team))];
  if (teams.length === 1) return teams[0];
  const t = teams.find(x => left.every(p => p.team !== x || allHome(st, seatOf(s, p.pid)))); return t === undefined ? null : t;
}
function next(s, ctx) {
  const w = winner(s); if (w !== null) { s.phase = 'over'; s.won = w; s.sel = null; C.sfx(s, 'win'); return; }
  do s.turn = (s.turn + 1) % s.players.length; while (at(s).gone);
  startTurn(s, ctx);
}
function use(s, r, card) { if (s.real) return; const h = at(s).hand; h.splice(h.indexOf(card), 1); s.pile.push(card); }

const hole = (s, k, q) => (q >= HOME ? (HOME + s.players[k].pegs.length - 1 === q ? 'to the end of home' : '') : q === door(s, k) ? 'onto the in-spot' : `then ${wrap(s, door(s, k) - q)} more to the in-spot`);
function stepText(s, k, x, ctx) {
  const own = x.seat === k, peg = `${own ? 'Peg' : `${ctx.name(s.players[x.seat].pid)}’s peg`} ${x.i + 1}`;
  return x.out ? `${peg} comes out` : x.joker != null ? `${peg} takes ${ctx.name(s.players[x.joker].pid)}’s place` : x.q >= HOME ? `${peg} goes home` : `${peg} ${x.n < 0 ? `back ${-x.n}` : `forward ${x.n}`}`;
}
const hitText = (s, k, hits, ctx) => [...new Set(hits.map(h => (h.back ? `💥 sends ${ctx.name(s.players[h.o].pid)} back to start` : `🤝 moves ${ctx.name(s.players[h.o].pid)} to their in-spot`)))].join(', ');

function setup(pids, n) {
  const k = pids.length, sides = Math.max(4, k), teams = k >= 4 && k % 2 === 0;
  return { sides, teams, players: pids.map((pid, i) => ({ pid, side: k === 2 ? i * 2 : i, team: teams ? i % 2 : i, pegs: Array(n).fill(-1), hand: [], stuck: 0, gone: false })) };
}
const teamName = (s, t, ctx) => s.players.filter(p => p.team === t && !p.gone).map(p => ctx.name(p.pid)).join(' & ');
const decks = (s) => (s.players.length > 6 ? 4 : 3);

module.exports = {
  id: 'pegs', mood: 'board', name: 'Pegs and Jokers', tagline: 'Race your pegs home with cards, not dice', min: 2, max: 8, time: '30–120 min', wide: true,
  about: 'Every card is a move. Aces and face cards bring a peg out, a 7 can be split, an 8 goes backwards, and a joker lands on anyone’s head. With 4, 6 or 8 players, partners sit opposite and win together.',
  okState: (s) => Array.isArray(s.players) && 'sides' in s,

  create(pids) { return Object.assign({ pids, phase: 'setup', real: true, pegs: 5, deck: [], pile: [], turn: 0, sel: null, first: null, last: null, log: [], won: null }, setup(pids, 5)); },

  action(s, pid, m, ctx) {
    const host = ctx.isHost(pid);
    if (s.phase === 'setup') {
      if (!host) return;
      if (m.type === 'real') C.set(s, m);
      if (m.type === 'set' && m.key === 'pegs') s.pegs = N.fit(m.v, PEGS) || s.pegs;
      if (m.type === 'mix' && s.teams) { s.pids = [s.pids[0]].concat(ctx.shuffle(s.pids.slice(1))); Object.assign(s, setup(s.pids, s.pegs)); }
      if (m.type === 'begin') {
        Object.assign(s, setup(s.pids, s.pegs), { phase: 'play', turn: ctx.rint(0, s.pids.length - 1), pile: [], last: null, won: null, log: [] });
        s.deck = s.real ? [] : ctx.shuffle(C.deck(decks(s), C.RANKS, true));
        if (!s.real) { s.players.forEach(p => { p.hand = C.sort(s.deck.splice(0, 5)); }); C.fx(s, ctx, null, { k: 'deal', hand: 5 }); }
        startTurn(s, ctx); C.log(s, `${ctx.name(at(s).pid)} starts`);
      }
      return;
    }
    if (s.phase === 'over') { if (m.type === 'again' && host) Object.assign(s, { phase: 'setup' }, setup(s.pids, s.pegs)); return; }
    const k = s.turn, me = at(s);
    if (pid !== me.pid) return `It’s ${ctx.name(me.pid)}’s turn`;
    const card = String(m.card), r = s.real ? card : C.rank(card), has = s.real ? RANKS.includes(card) : me.hand.includes(card);
    if (m.type === 'pick') { if (has) { s.sel = s.sel === card ? null : card; s.first = null; } return; }
    if (m.type === 'first') { s.first = m.id == null ? null : String(m.id); return; }
    if (m.type === 'play') {
      if (!has) return;
      const mv = moves(s, k, r).find(x => x.id === m.move); if (!mv) return 'That isn’t possible any more';
      s.last = { pid, r, seat: mv.steps.map(x => x.seat), i: mv.steps.map(x => x.i) };
      C.log(s, `${ctx.name(pid)}, ${NAME(r)}: ${mv.steps.map(x => stepText(s, k, x, ctx).replace(/^P/, 'p')).join(', ')}${mv.hits.length ? '. ' + hitText(s, k, mv.hits, ctx) : ''}`);
      mv.st.forEach((a, i) => { s.players[i].pegs = a; }); me.stuck = 0; use(s, r, card);
      C.sfx(s, mv.hits.some(h => h.back) ? 'capture' : mv.steps.some(x => x.q >= HOME) ? 'win' : 'step');
      return next(s, ctx);
    }
    if (m.type === 'discard') {
      if (!s.real) { if (!has) return; if (canPlay(s, k, me.hand)) return 'You have a card that can move'; }
      me.stuck++; use(s, r, card); s.last = null; C.sfx(s, 'fold');
      const i = me.pegs.indexOf(-1); let freed = false;
      if (rule(s, 'stuck') === 'free' && me.stuck >= 3 && i >= 0) { const st = snap(s); if (land(s, st, k, i, gate(s, k), [])) { st.forEach((a, j) => { s.players[j].pegs = a; }); me.stuck = 0; freed = true; } }
      C.log(s, `${ctx.name(pid)} couldn’t move${freed ? ' for the third time, so a peg comes out for free' : ''}`);
      return next(s, ctx);
    }
  },

  remove(s, pid, ctx) {
    s.pids = s.pids.filter(p => p !== pid);
    if (s.phase === 'setup') { Object.assign(s, setup(s.pids, s.pegs)); return; }
    const p = s.players[seatOf(s, pid)]; if (!p) return;
    const mine = at(s) === p; p.gone = true; p.pegs = p.pegs.map(() => -1); s.pile.push(...p.hand); p.hand = [];
    if (s.phase !== 'play') return;
    C.log(s, `${ctx.name(pid)} left, and their pegs come off the board`);
    if (mine || winner(s) !== null) next(s, ctx);
  },

  tv(s, ctx) {
    const title = 'Pegs and Jokers', b = board(s, ctx);
    if (s.phase === 'setup') return { title, components: [{ t: 'row', children: [[b], [
      { t: 'h', text: '🃏 Pegs and Jokers', sub: 'Every card is a move. Get all your pegs home first.' }, C.setting(s),
      s.real ? { t: 'banner', cls: 'info', text: `Shuffle ${decks(s)} decks together with their jokers. Deal 5 cards each. On your turn: draw one, play one.` } : null,
      N.num('Pegs each', s.pegs, PEGS, { type: 'set', key: 'pegs' }, { sub: 'Usually 5. Fewer is quicker' }),
      { t: 'list', title: s.teams ? 'Two teams, sitting in this order around the table' : 'Everyone for themselves', items: s.players.map(p => ({ text: ctx.name(p.pid), color: SEATS[p.side].color, right: s.teams ? `Team ${'AB'[p.team]}` : SEATS[p.side].label })) },
      s.teams ? { t: 'buttons', small: true, items: [{ label: '🔀 Change partners', cls: 'ghost', act: { type: 'mix' } }] } : null,
      { t: 'buttons', items: [{ label: s.real ? 'Start' : 'Deal', cls: 'primary', act: { type: 'begin' } }] }].filter(Boolean)] }] };
    const side = s.phase === 'over' ? [over(s, ctx), { t: 'buttons', items: [{ label: 'Play again', cls: 'primary', act: { type: 'again' } }] }]
      : [{ t: 'big', label: s.teams ? `Team ${'AB'[at(s).team]}` : 'Turn', text: ctx.name(at(s).pid), sub: 'Draw one, play one', color: SEATS[at(s).side].color }];
    return { title, components: [{ t: 'row', children: [[b], side.concat([standing(s, ctx), { t: 'list', title: 'Latest', items: s.log.slice(0, 5).map(text => ({ text })) }])] }] };
  },

  phone(s, pid, ctx) {
    const title = 'Pegs and Jokers', k = seatOf(s, pid), me = s.players[k], host = ctx.isHost(pid), seat = me ? SEATS[me.side] : SEATS[0];
    if (!me) return { title, components: [standing(s, ctx)] };
    const mates = pals(s, k).filter(i => i !== k).map(i => ctx.name(s.players[i].pid)).join(' & ');
    if (s.phase === 'setup') return { title, components: [{ t: 'big', label: 'Your pegs', text: seat.label, sub: s.teams ? `You play with ${mates}. Teammates never sit next to each other.` : 'Everyone for themselves.', color: seat.color }]
      .concat(host ? [C.setting(s), N.num('Pegs each', s.pegs, PEGS, { type: 'set', key: 'pegs' }, { sub: 'Usually 5. Fewer is quicker' }), { t: 'buttons', items: [{ label: s.real ? 'Start' : 'Deal', cls: 'primary', act: { type: 'begin' } }] }] : [{ t: 'p', cls: 'muted', text: 'Waiting for the VIP to start…' }]) };
    if (s.phase === 'over') return { title: 'Game over', components: [over(s, ctx), standing(s, ctx)].concat(host ? [{ t: 'buttons', items: [{ label: 'Play again', cls: 'primary', act: { type: 'again' } }] }] : []) };
    const mine = at(s) === me, comps = [{ t: 'big', cls: mine ? 'go' : 'wait', label: s.teams ? `${seat.label} · with ${mates}` : seat.label, text: mine ? 'Your turn!' : `${ctx.name(at(s).pid)}’s turn`, color: seat.color,
      sub: !mine ? '' : s.real ? 'Draw a card, then tap the one you play' : s.sel ? '' : 'Tap a card to see what it can do' }, board(s, ctx, k)];
    if (!mine) { if (!s.real) comps.push({ t: 'hand', big: true, dim: true, items: me.hand.map(c => C.face(c)) }); return { title, components: comps }; }
    if (s.real) comps.push({ t: 'choice', cols: 5, title: 'Your card', items: RANKS.map(r => ({ label: r === 'X' ? '🃏' : r, selected: s.sel === r, act: { type: 'pick', card: r } })) });
    else comps.push({ t: 'hand', big: true, items: me.hand.map((c, j) => C.face(c, { sub: c === s.fresh && me.hand.indexOf(c) === j ? 'new' : '', selected: s.sel === c && me.hand.indexOf(c) === j, act: { type: 'pick', card: c } })) });
    if (s.sel) comps.push(...options(s, k, ctx));
    if (s.real) comps.push({ t: 'buttons', small: true, items: [{ label: 'I can’t move: put a card away', cls: 'ghost', act: { type: 'discard', card: 'X' }, confirm: 'End your turn without moving?' }] });
    else if (!canPlay(s, k, me.hand)) comps.push({ t: 'banner', cls: 'warn', text: s.sel ? 'Nothing here can move a peg' : 'Nothing here can move a peg. Tap a card to throw away.' }, s.sel ? { t: 'buttons', items: [{ label: `Throw away ${C.label(s.sel)}`, act: { type: 'discard', card: s.sel } }] } : null);
    return { title: 'Your turn!', components: comps.filter(Boolean) };
  },
};

// what the picked card can do; a split is chosen one peg at a time
function options(s, k, ctx) {
  const r = s.real ? s.sel : C.rank(s.sel), all = moves(s, k, r), one = all.filter(m => m.steps.length === 1), two = all.filter(m => m.steps.length > 1);
  if (!all.length) return [{ t: 'banner', cls: 'warn', text: `${r === 'X' ? 'A joker needs somebody else’s peg on the track' : `No peg can use the ${NAME(r)}`}` }];
  const item = (m, x, n = 0) => ({ label: stepText(s, k, x, ctx), sub: [hole(s, x.seat, x.q), hitText(s, k, m.hits, ctx)].filter(Boolean).join(' · '), color: SEATS[s.players[x.seat].side].color, act: { type: 'play', card: s.sel, move: m.id } });
  const then = s.first && two.filter(m => m.steps[0].id === s.first);
  if (then && then.length) return [{ t: 'choice', cols: 1, title: `${stepText(s, k, then[0].steps[0], ctx)}, and then`, items: then.map(m => item(m, m.steps[1])) }, { t: 'buttons', small: true, items: [{ label: '↩ Back', cls: 'ghost', act: { type: 'first' } }] }];
  const starts = [...new Map(two.map(m => [m.steps[0].id, m.steps[0]])).values()];
  return [one.length ? { t: 'choice', cols: 1, title: `Play the ${NAME(r)}`, items: one.map(m => item(m, m.steps[0])) } : null,
    starts.length ? { t: 'choice', cols: 2, title: 'Or split it: first', items: starts.map(x => ({ label: stepText(s, k, x, ctx), color: SEATS[s.players[x.seat].side].color, act: { type: 'first', id: x.id } })) } : null].filter(Boolean);
}
function over(s, ctx) {
  const t = s.players.find(p => p.team === s.won && !p.gone);
  return { t: 'big', label: 'Game over', text: `🏆 ${teamName(s, s.won, ctx) || 'Nobody'} win${s.teams ? '' : 's'}!`, color: t && SEATS[t.side].color };
}
const standing = (s, ctx) => ({ t: 'list', title: 'Home', items: s.players.filter(p => !p.gone).map(p => ({ text: ctx.name(p.pid), color: SEATS[p.side].color, sub: s.teams ? `Team ${'AB'[p.team]}` : undefined, right: `${p.pegs.filter(x => x >= HOME).length}/${p.pegs.length}` })) });
// the board is worked out by the screen (public/app.js) from the number of sides
function board(s, ctx, me) {
  return { t: 'pegs', sides: s.sides, seats: s.players.map((p, k) => ({ side: p.side, color: SEATS[p.side].color, name: ctx.name(p.pid), me: k === me || undefined, turn: s.phase === 'play' && k === s.turn || undefined, gone: p.gone || undefined, pegs: p.pegs.slice(), last: s.last ? s.last.i.filter((_, j) => s.last.seat[j] === k) : [] })) };
}
module.exports.test = { moves, go, land, moving, winner, canPlay, HOME, IN, OUT, SIDE };
