// Bluff (also Cheat, or I Doubt It): put cards face down and say what they are. True or not, someone may call it.
const C = require('./cardkit');
const rule = require('../variants').of('bluff');
const LAST_CALL = 12000, SHOW = 6500;
const cur = (s) => s.pids[s.turn % s.pids.length];
const left = (s, p) => (s.real ? s.count[p] : (s.hands[p] || []).length);
const inPile = (s) => s.pile.reduce((a, g) => a + g.n, 0);
const last = (s) => s.pile[s.pile.length - 1];
const says = (n, r) => `${n} × ${r}`;
const opts = (s) => [C.setting(s), C.seg(s, 'decks', 'Decks', [[1, '1 deck'], [2, '2 decks', 'better with 7 or more']])];

function begin(s, ctx) {
  Object.assign(s, { phase: 'play', hands: {}, count: {}, pile: [], out: 0, rank: null, show: null, ends: 0, winner: null, sel: {}, calling: null, many: null, log: [], turn: ctx.rint(0, s.pids.length - 1) });
  const d = ctx.shuffle(C.deck(s.decks)); s.pids.forEach(p => { s.hands[p] = []; s.count[p] = 0; });
  d.forEach((c, i) => { const p = s.pids[(s.turn + i) % s.pids.length]; s.count[p]++; if (!s.real) s.hands[p].push(c); });
  s.pids.forEach(p => C.byRank(s.hands[p]));
  if (!s.real) C.fx(s, ctx, null, { k: 'deal', hand: Math.ceil(d.length / s.pids.length) });
  C.log(s, `${ctx.name(cur(s))} starts`);
}
const said = (s, g) => g.rank || s.rank;                 // what was claimed for those cards
const climbs = (s) => rule(s, 'rank') === 'up';
function newRound(s, starter) { s.pile = []; s.rank = null; s.ends = 0; s.sel = {}; s.turn = Math.max(0, s.pids.indexOf(starter)); }
function win(s, ctx, p) { s.phase = 'over'; s.winner = p; s.show = null; s.calling = null; s.ends = 0; C.sfx(s, 'win'); C.log(s, `🏆 ${ctx.name(p)} is out of cards and wins!`); }
// someone called it: work out who takes the pile
function settle(s, ctx, by, lie) {
  const g = last(s), loser = lie ? g.p : by, n = inPile(s);
  if (s.real) s.count[loser] += n; else { s.pile.forEach(x => s.hands[loser].push(...x.cards)); C.byRank(s.hands[loser]); }
  s.ends = 0; s.show = { by, who: g.p, lie, n, cards: g.cards || null, claim: says(g.n, said(s, g)), next: (rule(s, 'next') === 'pile') === lie ? g.p : by, until: ctx.now() + SHOW };
  C.sfx(s, 'capture'); C.log(s, `${ctx.name(by)} called ${ctx.name(g.p)}: ${lie ? 'a bluff!' : 'it was true'}. ${ctx.name(loser)} takes ${n}`);
}
function step(s, ctx) {                                // on to the next player; back at the last one to play means everyone passed
  s.turn = (s.turn + 1) % s.pids.length;
  if (last(s) && cur(s) === last(s).p) { s.out += inPile(s); C.log(s, `Everyone passed. ${ctx.name(cur(s))} starts again`); newRound(s, cur(s)); }
}

module.exports = {
  id: 'bluff', mood: 'cards', name: 'Bluff', tagline: 'Lie about your cards. Get rid of them all.', min: 3, max: 10, time: '10–25 min',
  about: 'Put cards face down and say what they are. Anyone can call your bluff: if you lied, you take the pile; if you didn’t, they do. First to run out of cards wins.',
  okState: (s) => !!s.pile && !!s.count,
  create(pids) { return { pids, phase: 'setup', real: true, decks: pids.length > 6 ? 2 : 1, hands: {}, count: {}, pile: [], out: 0, rank: null, turn: 0, sel: {}, show: null, ends: 0, winner: null, log: [] }; },

  remove(s, pid, ctx) {
    const i = s.pids.indexOf(pid); if (i < 0) return;
    const at = cur(s); s.pids = s.pids.filter(p => p !== pid); s.out += left(s, pid) || 0; delete s.hands[pid]; delete s.sel[pid];
    if (s.phase !== 'play' || !s.pids.length) return;
    if (s.pids.length === 1) return win(s, ctx, s.pids[0]);
    s.turn = at === pid ? i % s.pids.length : s.pids.indexOf(at);
    if (s.show || s.pile.some(g => g.p === pid)) { const next = s.show && s.pids.includes(s.show.next) ? s.show.next : cur(s); if (!s.show) s.out += inPile(s); s.show = null; s.calling = null; newRound(s, next); }
    if (s.calling === pid) s.calling = null;
  },

  tick(s, ctx) {
    if (s.phase !== 'play') return;
    if (s.show && ctx.now() >= s.show.until) { const h = s.show; s.show = null; if (!h.lie && !left(s, h.who)) return win(s, ctx, h.who); newRound(s, h.next); return; }
    if (!s.show && !s.calling && s.ends && ctx.now() >= s.ends) win(s, ctx, last(s).p);
  },

  action(s, pid, m, ctx) {
    const host = ctx.isHost(pid);
    if (s.phase !== 'play') {
      if (!host || C.set(s, m)) return;
      if (m.type === 'set' && m.key === 'decks' && [1, 2].includes(m.v)) s.decks = m.v;
      if (m.type === 'begin') begin(s, ctx);
      if (m.type === 'change') s.phase = 'setup';
      return;
    }
    if (s.show) return;
    const g = last(s);
    if (s.calling) {                                   // real cards: someone turned them over, now say what they were
      if (m.type === 'was' && (pid === 'tv' || pid === g.p || pid === s.calling)) { const by = s.calling; s.calling = null; settle(s, ctx, by, !m.ok); }
      return;
    }
    if (m.type === 'skip') { if (host && m.who === cur(s) && !s.ends) { C.log(s, `${ctx.name(cur(s))} was skipped`); step(s, ctx); } return; }
    if (!s.pids.includes(pid)) return;
    if (m.type === 'call') {
      if (!g || g.p === pid) return;
      if (s.real) { s.calling = pid; C.sfx(s, 'knock'); return; }
      return settle(s, ctx, pid, g.cards.some(c => C.rank(c) !== said(s, g)));
    }
    const hand = s.hands[pid], sel = (s.sel[pid] || []).filter(i => i < hand.length);
    if (m.type === 'pick' && !s.real) { const i = Number(m.card); if (hand[i] === undefined) return; s.sel[pid] = sel.includes(i) ? sel.filter(x => x !== i) : sel.concat(i); return; }
    if (s.ends) return 'Last cards! Call it or let it go';
    if (pid !== cur(s)) return `It’s ${ctx.name(cur(s))}’s turn`;
    if (m.type === 'pass') { if (!g) return 'You start this round, so you have to play'; if (climbs(s)) return 'No passing with these house rules'; C.log(s, `${ctx.name(pid)} passes`); C.sfx(s, 'knock'); return step(s, ctx); }
    if (m.type === 'many' && s.real) { const n = Number(m.n); if (n >= 1 && n <= Math.min(4 * s.decks, left(s, pid))) { s.sel[pid] = []; s.many = { p: pid, n }; if (g) return put(s, ctx, pid, n, null); } return; }
    if (m.type === 'play') {
      const n = s.real ? (s.many && s.many.p === pid ? s.many.n : 0) : sel.length;
      if (!n) return s.real ? 'Say how many first' : 'Pick your cards first';
      if (n > 4 * s.decks) return `No more than ${4 * s.decks} at once`;
      if (!g) { if (!C.RANKS.includes(m.rank)) return 'Say what they are'; s.rank = m.rank; }
      return put(s, ctx, pid, n, s.real ? null : sel.map(i => hand[i]));
    }
  },

  tv(s, ctx) {
    const title = 'Bluff';
    if (s.phase === 'setup') return { title, components: [{ t: 'big', label: title, text: '🤥 They’re all queens. Promise.', sub: 'Play face down, say what it is, and keep a straight face.' }, ...opts(s), s.real ? { t: 'banner', cls: 'info', text: 'Shuffle and deal out every card, one at a time' } : null, { t: 'buttons', items: [{ label: s.real ? 'We’ve dealt: start' : 'Deal', cls: 'primary', act: { type: 'begin' } }] }].filter(Boolean) };
    const g = last(s), p = cur(s), comps = [];
    if (s.phase === 'over') comps.push({ t: 'big', label: 'Game over', text: `🏆 ${ctx.name(s.winner)} wins!`, sub: 'Out of cards, and nobody could stop them.', color: ctx.color(s.winner) });
    else if (s.show) {
      const h = s.show; comps.push({ t: 'big', label: `${ctx.name(h.who)} said ${h.claim}`, text: h.lie ? '🤥 Bluff!' : '😇 It was true!', sub: `${ctx.name(h.lie ? h.who : h.by)} takes ${h.n} card${h.n > 1 ? 's' : ''}`, color: h.lie ? '#ff4d5e' : '#34d17a' });
      if (h.cards) comps.push({ t: 'card', cls: 'felt', children: [{ t: 'hand', big: true, items: h.cards.map(c => C.face(c)) }] });
    } else if (s.calling) comps.push({ t: 'big', label: `${ctx.name(s.calling)} doesn’t believe it`, text: `Turn them over, ${ctx.name(g.p)}!`, sub: `Is it really ${says(g.n, said(s, g))}?` }, { t: 'buttons', items: [{ label: '😇 It was true', act: { type: 'was', ok: true } }, { label: '🤥 It was a bluff', act: { type: 'was', ok: false } }] });
    else {
      comps.push(g ? { t: 'big', label: `${ctx.name(g.p)} says`, text: says(g.n, said(s, g)), color: ctx.color(g.p), sub: s.ends ? 'Those were the last cards! Does anyone doubt it?' : `Next: ${ctx.name(p)}` } : { t: 'big', label: 'New round', text: ctx.name(p), sub: 'Plays any cards and names a rank', color: ctx.color(p) });
      if (s.ends) comps.push({ t: 'timer', endsAt: s.ends, big: true });
      if (g) comps.push({ t: 'card', cls: 'felt', children: [{ t: 'hand', big: true, items: Array.from({ length: g.n }, () => C.back()) }, { t: 'p', cls: 'muted', text: `${inPile(s)} card${inPile(s) > 1 ? 's' : ''} in the pile` }] });
    }
    comps.push({ t: 'players', items: s.pids.map(q => ({ name: ctx.name(q), color: ctx.color(q), badge: `${left(s, q)} 🃏`, cls: s.phase === 'play' && q === p && !s.show ? 'on' : '' })) }, { t: 'list', title: 'Latest', items: s.log.slice(0, 4).map(text => ({ text })) });
    comps.push({ t: 'buttons', small: s.phase === 'play', items: s.phase === 'over' ? [{ label: 'Play again', cls: 'primary', act: { type: 'begin' } }, { label: 'Change the setup', cls: 'ghost', act: { type: 'change' } }] : s.show || s.calling || s.ends ? [] : [{ label: `Skip ${ctx.name(p)}`, cls: 'ghost', act: { type: 'skip', who: p } }] });
    return { title, components: comps };
  },

  phone(s, pid, ctx) {
    const title = 'Bluff', host = ctx.isHost(pid), g = last(s), mine = cur(s) === pid;
    if (s.phase === 'setup') return { title, components: [{ t: 'big', label: title, text: '🤥', sub: host ? 'Set it up here or on the TV' : 'Waiting for the VIP to start…' }].concat(host ? [...opts(s), { t: 'buttons', items: [{ label: s.real ? 'We’ve dealt: start' : 'Deal', cls: 'primary', act: { type: 'begin' } }] }] : []) };
    if (s.phase === 'over') return { title: 'Game over', components: [{ t: 'big', label: 'Game over', text: s.winner === pid ? 'You win! 🏆' : `${ctx.name(s.winner)} wins` }, host ? { t: 'buttons', items: [{ label: 'Play again', cls: 'primary', act: { type: 'begin' } }] } : null].filter(Boolean) };
    const hand = s.hands[pid] || [], sel = (s.sel[pid] || []).filter(i => i < hand.length), c = [];
    const cards = s.real ? { t: 'p', cls: 'muted', text: `You should have ${left(s, pid)} cards` } : { t: 'hand', big: true, dim: !mine, items: hand.map((x, i) => C.face(x, { selected: sel.includes(i), act: { type: 'pick', card: i } })) };
    if (s.show) { const h = s.show; return { title, components: [{ t: 'big', text: h.lie ? '🤥 It was a bluff!' : '😇 It was true!', sub: `${ctx.name(h.lie ? h.who : h.by)} takes ${h.n} cards` }, cards] }; }
    if (s.calling) return { title, components: [{ t: 'big', text: g.p === pid ? 'Turn them over!' : `${ctx.name(g.p)} turns them over`, sub: `Really ${says(g.n, said(s, g))}?` }, g.p === pid || s.calling === pid ? { t: 'buttons', items: [{ label: '😇 It was true', act: { type: 'was', ok: true } }, { label: '🤥 It was a bluff', act: { type: 'was', ok: false } }] } : null, cards].filter(Boolean) };
    const call = g && g.p !== pid ? { t: 'buttons', items: [{ label: `🤨 Call ${ctx.name(g.p)}’s bluff`, cls: 'danger', act: { type: 'call' } }] } : null;
    if (g) c.push({ t: 'banner', cls: 'info', text: `${g.p === pid ? 'You said' : `${ctx.name(g.p)} says`} ${says(g.n, said(s, g))} · ${inPile(s)} in the pile` });
    if (s.ends) return { title, components: [{ t: 'big', text: g.p === pid ? 'Hold your breath…' : 'Last cards!', sub: g.p === pid ? 'If nobody calls it, you win' : 'Call it now, or they win' }, { t: 'timer', endsAt: s.ends }, ...c, call, cards].filter(Boolean) };
    if (!mine) return { title, components: [{ t: 'big', cls: 'wait', text: `${ctx.name(cur(s))}’s turn` }, ...c, call, cards].filter(Boolean) };
    const max = Math.min(4 * s.decks, left(s, pid)), n = s.real ? (s.many && s.many.p === pid && !g ? s.many.n : 0) : sel.length;
    c.unshift({ t: 'big', cls: 'go', text: 'Your turn!', color: ctx.color(pid), sub: g ? `Add cards and say they’re ${s.rank}${climbs(s) ? '' : ', pass'}, or call` : 'Play 1 or more cards and name a rank. True or not.' });
    if (s.real) c.push({ t: 'choice', cols: 4, title: g ? `Put down how many “${s.rank}”?` : 'How many are you putting down?', items: Array.from({ length: max }, (_, i) => ({ label: String(i + 1), selected: n === i + 1, act: { type: 'many', n: i + 1 } })) }); else c.push(cards);
    if (!g && n && n <= 4 * s.decks) c.push({ t: 'choice', cols: 5, title: `Say they’re ${n} ×`, items: C.RANKS.map(r => ({ label: r, act: { type: 'play', rank: r } })) });
    if (g) c.push({ t: 'buttons', items: [!s.real && n ? { label: `Say ${says(n, s.rank)}`, cls: 'primary', act: { type: 'play' } } : null, climbs(s) ? null : { label: 'Pass', act: { type: 'pass' } }].filter(Boolean) }, call);
    if (s.real) c.push(cards);
    return { title: 'Your turn!', components: c.filter(Boolean) };
  },
};
function put(s, ctx, pid, n, cards) {
  if (cards) s.hands[pid] = s.hands[pid].filter((_, i) => !s.sel[pid].includes(i)); else s.count[pid] -= n;
  s.pile.push({ p: pid, n, cards, rank: s.rank }); s.sel = Object.assign({}, s.sel, { [pid]: [] }); s.many = null; C.sfx(s, 'fold'); C.log(s, `${ctx.name(pid)} says ${says(n, s.rank)}`);
  if (!left(s, pid)) { s.ends = ctx.now() + LAST_CALL; return; }
  if (climbs(s)) s.rank = C.RANKS[(C.RANKS.indexOf(s.rank) + 1) % C.RANKS.length];
  s.turn = (s.turn + 1) % s.pids.length;
}
