// Bluff (also Cheat, or I Doubt It): put cards face down and say what they are. True or not, the next player may call it.
// On screen only: with a real deck, nobody needs the app for this.
const N = require('../num'); const DECKS = N.R(1, 2);
const C = require('./cardkit');
const rule = require('../variants').of('bluff');
const LAST_CALL = 12000, SHOW = 6500;
const cur = (s) => s.pids[s.turn % s.pids.length];
const left = (s, p) => (s.hands[p] || []).length;
const inPile = (s) => s.pile.reduce((a, g) => a + g.n, 0);
const last = (s) => s.pile[s.pile.length - 1];
const says = (n, r) => `${n} × ${r}`;
const opts = (s) => [N.num('Decks', s.decks, DECKS, { type: 'set', key: 'decks' }, { sub: 'Two are better with 7 or more players' })];

function begin(s, ctx) {
  Object.assign(s, { phase: 'play', hands: {}, pile: [], out: 0, rank: null, show: null, ends: 0, winner: null, sel: {}, log: [], turn: ctx.rint(0, s.pids.length - 1) });
  const d = ctx.shuffle(C.deck(s.decks)); s.pids.forEach(p => { s.hands[p] = []; });
  d.forEach((c, i) => s.hands[s.pids[(s.turn + i) % s.pids.length]].push(c));
  s.pids.forEach(p => C.byRank(s.hands[p]));
  C.fx(s, ctx, null, { k: 'deal', hand: Math.ceil(d.length / s.pids.length) });
  C.log(s, `${ctx.name(cur(s))} starts`);
}
const said = (s, g) => g.rank || s.rank;                 // what was claimed for those cards
// who may call the last cards: whoever's turn it is, or anyone with that house rule. Never the player who put them down.
const mayCall = (s, p) => !!last(s) && last(s).p !== p && (cur(s) === p || rule(s, 'call') === 'any');
const climbs = (s) => rule(s, 'rank') === 'up';
function newRound(s, starter) { s.pile = []; s.rank = null; s.ends = 0; s.sel = {}; s.turn = Math.max(0, s.pids.indexOf(starter)); }
function win(s, ctx, p) { s.phase = 'over'; s.winner = p; s.show = null; s.ends = 0; C.sfx(s, 'win'); C.log(s, `🏆 ${ctx.name(p)} is out of cards and wins!`); }
// someone called it: work out who takes the pile
function settle(s, ctx, by, lie) {
  const g = last(s), loser = lie ? g.p : by, n = inPile(s);
  s.pile.forEach(x => s.hands[loser].push(...x.cards)); C.byRank(s.hands[loser]);
  s.ends = 0; s.show = { by, who: g.p, lie, n, cards: g.cards, claim: says(g.n, said(s, g)), next: (rule(s, 'next') === 'pile') === lie ? g.p : by, until: ctx.now() + SHOW };
  C.fx(s, ctx, loser, { k: 'card', hand: n, quiet: true }); C.sfx(s, 'capture'); C.log(s, `${ctx.name(by)} called ${ctx.name(g.p)}: ${lie ? 'a bluff!' : 'it was true'}. ${ctx.name(loser)} takes ${n}`);
}
function step(s, ctx) {                                // on to the next player; back at the last one to play means everyone passed
  s.turn = (s.turn + 1) % s.pids.length;
  if (last(s) && cur(s) === last(s).p) { s.out += inPile(s); C.log(s, `Everyone passed. ${ctx.name(cur(s))} starts again`); newRound(s, cur(s)); }
}

module.exports = {
  id: 'bluff', mood: 'cards', name: 'Bluff', tagline: 'Lie about your cards. Get rid of them all.', min: 3, max: 10, time: '10–25 min',
  about: 'Put cards face down and say what they are. The next player can call your bluff: if you lied, you take the pile; if you didn’t, they do. First to run out of cards wins.',
  okState: (s) => !!s.pile && !s.real,
  create(pids) { return { pids, phase: 'setup', decks: pids.length > 6 ? 2 : 1, hands: {}, pile: [], out: 0, rank: null, turn: 0, sel: {}, show: null, ends: 0, winner: null, log: [] }; },

  remove(s, pid, ctx) {
    const i = s.pids.indexOf(pid); if (i < 0) return;
    const at = cur(s); s.pids = s.pids.filter(p => p !== pid); s.out += left(s, pid) || 0; delete s.hands[pid]; delete s.sel[pid];
    if (s.phase !== 'play' || !s.pids.length) return;
    if (s.pids.length === 1) return win(s, ctx, s.pids[0]);
    s.turn = at === pid ? i % s.pids.length : s.pids.indexOf(at);
    if (s.show || s.pile.some(g => g.p === pid)) { const next = s.show && s.pids.includes(s.show.next) ? s.show.next : cur(s); if (!s.show) s.out += inPile(s); s.show = null; newRound(s, next); }
  },

  tick(s, ctx) {
    if (s.phase !== 'play') return;
    if (s.show && ctx.now() >= s.show.until) { const h = s.show; s.show = null; if (!h.lie && !left(s, h.who)) return win(s, ctx, h.who); newRound(s, h.next); return; }
    if (!s.show && s.ends && ctx.now() >= s.ends) win(s, ctx, last(s).p);
  },

  action(s, pid, m, ctx) {
    const host = ctx.isHost(pid);
    if (s.phase !== 'play') {
      if (!host) return;
      if (m.type === 'set' && m.key === 'decks') s.decks = N.fit(m.v, DECKS) || s.decks;
      if (m.type === 'begin') begin(s, ctx);
      if (m.type === 'change') s.phase = 'setup';
      return;
    }
    if (s.show) return;
    const g = last(s);
    if (m.type === 'skip') { if (host && m.who === cur(s) && !s.ends) { C.log(s, `${ctx.name(cur(s))} was skipped`); step(s, ctx); } return; }
    if (!s.pids.includes(pid)) return;
    if (m.type === 'call') {
      if (!mayCall(s, pid)) return g && g.p !== pid ? `Only ${ctx.name(cur(s))} can call it now` : undefined;
      return settle(s, ctx, pid, g.cards.some(c => C.rank(c) !== said(s, g)));
    }
    const hand = s.hands[pid], sel = (s.sel[pid] || []).filter(i => i < hand.length);
    if (m.type === 'pick') { const i = Number(m.card); if (hand[i] === undefined) return; s.sel[pid] = sel.includes(i) ? sel.filter(x => x !== i) : sel.concat(i); return; }
    if (pid !== cur(s)) return `It’s ${ctx.name(cur(s))}’s turn`;
    if (s.ends) return m.type === 'pass' ? win(s, ctx, g.p) : 'Last cards! Call it or let it go';
    if (m.type === 'pass') { if (!g) return 'You start this round, so you have to play'; if (climbs(s)) return 'No passing with these house rules'; C.log(s, `${ctx.name(pid)} passes`); C.sfx(s, 'knock'); return step(s, ctx); }
    if (m.type === 'play') {
      const n = sel.length;
      if (!n) return 'Pick your cards first';
      if (n > 4 * s.decks) return `No more than ${4 * s.decks} at once`;
      if (!g) { if (!C.RANKS.includes(m.rank)) return 'Say what they are'; s.rank = m.rank; }
      return put(s, ctx, pid, n, sel.map(i => hand[i]));
    }
  },

  tv(s, ctx) {
    const title = 'Bluff';
    if (s.phase === 'setup') return { title, components: [{ t: 'big', label: title, text: '🤥 They’re all queens. Promise.', sub: 'Play face down, say what it is, and keep a straight face.' }, ...opts(s), { t: 'buttons', items: [{ label: 'Deal', cls: 'primary', act: { type: 'begin' } }] }] };
    const g = last(s), p = cur(s), comps = [];
    if (s.phase === 'over') comps.push({ t: 'big', label: 'Game over', text: `🏆 ${ctx.name(s.winner)} wins!`, sub: 'Out of cards, and nobody could stop them.', color: ctx.color(s.winner) });
    else if (s.show) {
      const h = s.show; comps.push({ t: 'big', label: `${ctx.name(h.who)} said ${h.claim}`, text: h.lie ? '🤥 Bluff!' : '😇 It was true!', sub: `${ctx.name(h.lie ? h.who : h.by)} takes ${h.n} card${h.n > 1 ? 's' : ''}`, color: h.lie ? '#ff4d5e' : '#34d17a' });
      comps.push({ t: 'card', cls: 'felt', children: [{ t: 'hand', big: true, items: h.cards.map(c => C.face(c)) }] });
    }
    else {
      comps.push(g ? { t: 'big', label: `${ctx.name(g.p)} says`, text: says(g.n, said(s, g)), color: ctx.color(g.p), sub: s.ends ? rule(s, 'call') === 'any' ? 'Those were the last cards! Does anyone doubt it?' : `Those were the last cards! ${ctx.name(p)}, do you believe it?` : `Next: ${ctx.name(p)}` } : { t: 'big', label: 'New round', text: ctx.name(p), sub: 'Plays any cards and names a rank', color: ctx.color(p) });
      if (s.ends) comps.push({ t: 'timer', endsAt: s.ends, big: true });
      if (g) comps.push({ t: 'card', cls: 'felt', children: [{ t: 'hand', big: true, items: Array.from({ length: g.n }, () => C.back()) }, { t: 'p', cls: 'muted', text: `${inPile(s)} card${inPile(s) > 1 ? 's' : ''} in the pile` }] });
    }
    comps.push({ t: 'players', items: s.pids.map(q => ({ name: ctx.name(q), color: ctx.color(q), badge: `${left(s, q)} 🃏`, cls: s.phase === 'play' && q === p && !s.show ? 'on' : '' })) }, { t: 'list', title: 'Latest', items: s.log.slice(0, 4).map(text => ({ text })) });
    comps.push({ t: 'buttons', small: s.phase === 'play', items: s.phase === 'over' ? [{ label: 'Play again', cls: 'primary', act: { type: 'begin' } }, { label: 'Change the setup', cls: 'ghost', act: { type: 'change' } }] : s.show || s.ends ? [] : [{ label: `Skip ${ctx.name(p)}`, cls: 'ghost', act: { type: 'skip', who: p } }] });
    return { title, components: comps };
  },

  phone(s, pid, ctx) {
    const title = 'Bluff', host = ctx.isHost(pid), g = last(s), mine = cur(s) === pid;
    if (s.phase === 'setup') return { title, components: [{ t: 'big', label: title, text: '🤥', sub: host ? 'Set it up here or on the TV' : 'Waiting for the VIP to start…' }].concat(host ? [...opts(s), { t: 'buttons', items: [{ label: 'Deal', cls: 'primary', act: { type: 'begin' } }] }] : []) };
    if (s.phase === 'over') return { title: 'Game over', components: [{ t: 'big', label: 'Game over', text: s.winner === pid ? 'You win! 🏆' : `${ctx.name(s.winner)} wins` }, host ? { t: 'buttons', items: [{ label: 'Play again', cls: 'primary', act: { type: 'begin' } }] } : null].filter(Boolean) };
    const hand = s.hands[pid] || [], sel = (s.sel[pid] || []).filter(i => i < hand.length), c = [];
    const cards = { t: 'hand', big: true, dim: !mine, items: hand.map((x, i) => C.face(x, { selected: sel.includes(i), act: { type: 'pick', card: i } })) };
    if (s.show) { const h = s.show; return { title, components: [{ t: 'big', text: h.lie ? '🤥 It was a bluff!' : '😇 It was true!', sub: `${ctx.name(h.lie ? h.who : h.by)} takes ${h.n} cards` }, cards] }; }
    const call = mayCall(s, pid) ? { t: 'buttons', items: [{ label: `🤨 Call ${ctx.name(g.p)}’s bluff`, cls: 'danger', act: { type: 'call' } }] } : null;
    if (g) c.push({ t: 'banner', cls: 'info', text: `${g.p === pid ? 'You said' : `${ctx.name(g.p)} says`} ${says(g.n, said(s, g))} · ${inPile(s)} in the pile` });
    if (s.ends) return { title, components: [{ t: 'big', text: g.p === pid ? 'Hold your breath…' : 'Last cards!', sub: g.p === pid ? 'If nobody calls it, you win' : call ? 'Call it now, or they win' : `${ctx.name(cur(s))} decides whether to call it` }, { t: 'timer', endsAt: s.ends }, ...c, call, mine ? { t: 'buttons', items: [{ label: 'Let it go', act: { type: 'pass' } }] } : null, cards].filter(Boolean) };
    if (!mine) return { title, components: [{ t: 'big', cls: 'wait', text: `${ctx.name(cur(s))}’s turn` }, ...c, call, cards].filter(Boolean) };
    const n = sel.length;
    c.unshift({ t: 'big', cls: 'go', text: 'Your turn!', color: ctx.color(pid), sub: g ? `Add cards and say they’re ${s.rank}${climbs(s) ? '' : ', pass'}, or call` : 'Play 1 or more cards and name a rank. True or not.' });
    c.push(cards);
    if (!g && n && n <= 4 * s.decks) c.push({ t: 'choice', cols: 5, title: `Say they’re ${n} ×`, items: C.RANKS.map(r => ({ label: r, act: { type: 'play', rank: r } })) });
    if (g) c.push({ t: 'buttons', items: [n ? { label: `Say ${says(n, s.rank)}`, cls: 'primary', act: { type: 'play' } } : null, climbs(s) ? null : { label: 'Pass', act: { type: 'pass' } }].filter(Boolean) }, call);
    return { title: 'Your turn!', components: c.filter(Boolean) };
  },
};
function put(s, ctx, pid, n, cards) {
  s.hands[pid] = s.hands[pid].filter((_, i) => !s.sel[pid].includes(i));
  s.pile.push({ p: pid, n, cards, rank: s.rank }); s.sel = Object.assign({}, s.sel, { [pid]: [] }); C.sfx(s, 'fold'); C.log(s, `${ctx.name(pid)} says ${says(n, s.rank)}`);
  if (!left(s, pid)) { s.ends = ctx.now() + LAST_CALL; s.turn = (s.turn + 1) % s.pids.length; return; }
  if (climbs(s)) s.rank = C.RANKS[(C.RANKS.indexOf(s.rank) + 1) % C.RANKS.length];
  s.turn = (s.turn + 1) % s.pids.length;
}
