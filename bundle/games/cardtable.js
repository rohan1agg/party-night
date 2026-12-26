// Card Table: a deck, a table and turns, with no rules of its own. Play any card game you know.
// With real cards the app only keeps the turns and the score.
const N = require('../num');
const C = require('./cardkit');
const ALL = 27, DEAL = N.R(0, ALL, { words: { [ALL]: 'Everything' }, stops: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 17, 26, ALL] }), DECKS = N.R(1, 3);
const cur = (s) => s.pids[s.turn % s.pids.length];
const can = (s, pid) => s.turns === 'free' || cur(s) === pid;
const opts = (s) => [C.setting(s)].concat(s.real ? [] : [
  N.num('Decks', s.decks, DECKS, { type: 'set', key: 'decks' }), C.seg(s, 'jokers', 'Jokers', [[false, 'None'], [true, '2 per deck']]),
]).concat([N.num('Cards for each player', s.deal === 'all' ? ALL : s.deal, DEAL, { type: 'set', key: 'deal' })]).concat(s.real ? [] : [
  C.seg(s, 'up', 'Cards on the table', [[true, 'Face up'], [false, 'Face down']]), C.seg(s, 'open', 'Hands', [[false, 'Secret', 'only on your own phone'], [true, 'Visible', 'everyone sees them on the TV']]),
]).concat([C.seg(s, 'turns', 'Turns', [['order', 'One at a time'], ['free', 'Anyone, any time']])]);
const VALID = { jokers: [true, false], up: [true, false], open: [true, false], turns: ['order', 'free'] };

function begin(s, ctx) {
  s.hands = {}; s.table = []; s.won = {}; s.sel = {}; s.deck = []; s.turn = (s.dealer + 1) % s.pids.length; s.phase = 'play';
  s.pids.forEach(p => { s.hands[p] = []; s.won[p] = 0; });
  C.log(s, `${ctx.name(s.pids[s.dealer % s.pids.length])} deals`);
  if (s.real) return;
  s.deck = ctx.shuffle(C.deck(s.decks, C.RANKS, s.jokers));
  const n = s.deal === 'all' ? Infinity : s.deal;
  for (let k = 0; k < n && s.deck.length && (s.deal === 'all' || s.deck.length >= s.pids.length); k++) for (const p of s.pids) if (s.deck.length) s.hands[p].push(s.deck.pop());
  s.pids.forEach(p => C.sort(s.hands[p]));
  const most = Math.max(...s.pids.map(p => s.hands[p].length)); if (most) C.fx(s, ctx, null, { k: 'deal', hand: most });
}
const picked = (s, pid) => (s.sel[pid] || []).filter(i => i < s.hands[pid].length);
const scores = (s, ctx) => ({ t: 'list', title: 'Scores', items: s.pids.map(p => ({ text: ctx.name(p), color: ctx.color(p), cls: s.turns === 'order' && p === cur(s) ? 'on' : '', sub: s.real ? undefined : `${s.hands[p].length} in hand${s.won[p] ? ` · won ${s.won[p]}` : ''}`, right: String(s.score[p] || 0) })) });
const group = (g, ctx, open) => g.cards.map((c, i) => (g.up || open ? C.face(c, { sub: i ? '' : ctx.name(g.p) }) : C.back({ sub: i ? '' : ctx.name(g.p) })));

module.exports = {
  id: 'cardtable', mood: 'tools', name: 'Card Table', tagline: 'Any card game you know, with or without a deck', min: 2, max: 10, time: '10–60 min', wide: true,
  about: 'A free card table with no built-in rules. Play with real cards and let the TV keep turns and scores, or hold your hand on your phone and play to the TV.',
  okState: (s) => !!s.table && !!s.score,
  create(pids) { return { pids, phase: 'setup', real: true, decks: 1, jokers: false, deal: 7, up: true, open: false, turns: 'order', dealer: 0, turn: 0, hands: {}, table: [], won: {}, sel: {}, deck: [], score: {}, log: [] }; },

  remove(s, pid) {
    const i = s.pids.indexOf(pid); if (i < 0) return;
    s.pids = s.pids.filter(p => p !== pid); if (i < s.turn) s.turn--; if (i < s.dealer) s.dealer--;
    const n = s.pids.length || 1; s.turn %= n; s.dealer %= n;
    if (s.hands[pid]) s.deck.unshift(...s.hands[pid]);
    delete s.hands[pid]; delete s.sel[pid];
  },

  action(s, pid, m, ctx) {
    const host = ctx.isHost(pid);
    if (s.phase === 'setup') {
      if (!host || C.set(s, m)) return;
      if (m.type === 'set' && m.key === 'decks') s.decks = N.fit(m.v, DECKS) || s.decks;
      if (m.type === 'set' && m.key === 'deal') { const v = m.v === 'all' ? ALL : N.fit(m.v, DEAL); if (v !== null) s.deal = v === ALL ? 'all' : v; }
      if (m.type === 'set' && Object.prototype.hasOwnProperty.call(VALID, m.key) && VALID[m.key].includes(m.v)) s[m.key] = m.v;
      if (m.type === 'begin') begin(s, ctx);
      return;
    }
    if (m.type === 'change') { if (host) s.phase = 'setup'; return; }
    if (m.type === 'redeal') { if (host) { s.dealer = (s.dealer + 1) % s.pids.length; begin(s, ctx); } return; }
    if (m.type === 'next') { if (host || pid === cur(s)) { s.turn = (s.turn + 1) % s.pids.length; C.sfx(s, 'step'); } return; }
    if (!s.pids.includes(pid)) return;
    if (m.type === 'score') {
      const n = Number(m.values && m.values.pts); if (!Number.isInteger(n) || Math.abs(n) > 100000) return 'Enter a whole number';
      s.score[pid] = (s.score[pid] || 0) + n; C.log(s, `${ctx.name(pid)} ${n < 0 ? 'loses' : 'scores'} ${Math.abs(n)}`); return;
    }
    if (s.real) return;
    const hand = s.hands[pid], sel = picked(s, pid);
    if (m.type === 'pick') { const i = Number(m.card); if (hand[i] === undefined) return; s.sel[pid] = sel.includes(i) ? sel.filter(x => x !== i) : sel.concat(i); return; }
    if (m.type === 'sort') { s.byRank = s.byRank || {}; s.byRank[pid] = !s.byRank[pid]; (s.byRank[pid] ? C.byRank : C.sort)(hand); s.sel[pid] = []; return; }
    if (m.type === 'flip') { const g = s.table[s.table.length - 1]; if (g && !g.up) { g.up = true; C.log(s, `${ctx.name(pid)} turned over ${ctx.name(g.p)}’s cards`); } return; }
    if (!can(s, pid)) return `It’s ${ctx.name(cur(s))}’s turn`;
    if (m.type === 'play') {
      if (!sel.length) return 'Pick a card first';
      const cards = sel.map(i => hand[i]); s.hands[pid] = hand.filter((_, i) => !sel.includes(i)); s.sel[pid] = [];
      s.table.push({ p: pid, cards, up: !!m.up }); C.sfx(s, 'fold'); C.log(s, `${ctx.name(pid)} played ${m.up ? cards.map(C.label).join(' ') : `${cards.length} face down`}`); return;
    }
    if (m.type === 'draw') { if (!s.deck.length) return 'The deck is empty'; hand.push(s.deck.pop()); s.sel[pid] = []; C.fx(s, ctx, pid, { k: 'card', hand: 1 }); C.log(s, `${ctx.name(pid)} drew a card`); return; }
    if (m.type === 'takelast') { const g = s.table.pop(); if (!g) return; hand.push(...g.cards); s.sel[pid] = []; C.fx(s, ctx, pid, { k: 'card', hand: g.cards.length, quiet: true }); C.sfx(s, 'fold'); C.log(s, `${ctx.name(pid)} picked up ${g.up ? g.cards.map(C.label).join(' ') : `${g.cards.length} face down`}`); return; }
    if (m.type === 'win') { const n = s.table.reduce((a, g) => a + g.cards.length, 0); if (!n) return; s.table = []; s.won[pid] += n; C.sfx(s, 'fold'); C.log(s, `${ctx.name(pid)} won ${n} cards`); }
  },

  tv(s, ctx) {
    const title = 'Card Table';
    if (s.phase === 'setup') return { title, components: [{ t: 'big', label: title, text: '🃏 Your game, your rules', sub: 'We keep the turns and the score. Everything else is up to you.' }, ...opts(s), { t: 'buttons', items: [{ label: s.real ? 'Start' : 'Deal', cls: 'primary', act: { type: 'begin' } }] }] };
    const p = cur(s), turn = s.turns === 'order' ? { t: 'big', label: 'Turn', text: ctx.name(p), color: ctx.color(p) } : { t: 'big', text: 'Everyone plays', sub: 'No turns' };
    const more = { t: 'buttons', small: true, items: [s.turns === 'order' ? { label: `End ${ctx.name(p)}’s turn`, cls: 'ghost', act: { type: 'next' } } : null, { label: s.real ? 'Next hand' : 'New deal', cls: 'ghost', act: { type: 'redeal' }, confirm: s.real ? undefined : 'Collect every card and deal again?' }, { label: 'Change the table', cls: 'ghost', act: { type: 'change' } }].filter(Boolean) };
    if (s.real) return { title, components: [turn, s.log.length === 1 && s.deal ? { t: 'banner', cls: 'info', text: `${ctx.name(s.pids[s.dealer])} deals ${s.deal === 'all' ? 'every card' : `${s.deal} cards each`}` } : null, scores(s, ctx), more].filter(Boolean) };
    const shown = s.table.slice(-10);
    return { title, components: [{ t: 'row', children: [
      [{ t: 'card', cls: 'felt', children: [s.table.length ? { t: 'hand', big: true, items: shown.flatMap(g => group(g, ctx)) } : { t: 'big', text: 'The table is empty', sub: '' }, { t: 'p', cls: 'muted', text: `${s.deck.length} cards left in the deck` }] }]
        .concat(s.open ? s.pids.map(q => ({ t: 'card', color: ctx.color(q), children: [{ t: 'h', text: ctx.name(q) }, { t: 'hand', items: s.hands[q].map(c => C.face(c)) }] })) : []),
      [turn, scores(s, ctx), { t: 'list', title: 'Latest', items: s.log.slice(0, 5).map(text => ({ text })) }, more]] }] };
  },

  phone(s, pid, ctx) {
    const title = 'Card Table', host = ctx.isHost(pid);
    if (s.phase === 'setup') return { title, components: [{ t: 'big', label: title, text: '🃏', sub: host ? 'Set it up here or on the TV' : 'Waiting for the VIP to start…' }].concat(host ? [...opts(s), { t: 'buttons', items: [{ label: s.real ? 'Start' : 'Deal', cls: 'primary', act: { type: 'begin' } }] }] : []) };
    const mine = s.turns === 'order' && cur(s) === pid, ok = can(s, pid), c = [];
    c.push(s.turns === 'free' ? { t: 'h', text: 'Play any time' } : { t: 'big', cls: mine ? 'go' : 'wait', text: mine ? 'Your turn!' : `${ctx.name(cur(s))}’s turn`, color: mine ? ctx.color(pid) : undefined });
    const pad = { t: 'form', key: 'pts', fields: [{ type: 'number', name: 'pts', label: `Your score: ${s.score[pid] || 0}. Add points (or minus)`, value: 0 }], submit: { label: 'Add', act: { type: 'score' } } };
    const end = mine ? { t: 'buttons', items: [{ label: 'End turn', cls: 'primary', act: { type: 'next' } }] } : null;
    if (s.real) return { title: mine ? 'Your turn!' : title, components: c.concat(end, pad).filter(Boolean) };
    const hand = s.hands[pid] || [], sel = picked(s, pid), top = s.table[s.table.length - 1], up = { label: `Play face up${sel.length > 1 ? ` (${sel.length})` : ''}`, act: { type: 'play', up: true } }, down = { label: `Play face down${sel.length > 1 ? ` (${sel.length})` : ''}`, act: { type: 'play', up: false } };
    c.push({ t: 'hand', big: true, items: hand.map((x, i) => C.face(x, { selected: sel.includes(i), act: { type: 'pick', card: i } })) });
    if (!hand.length) c.push({ t: 'p', cls: 'muted', text: 'No cards in your hand' });
    if (sel.length && ok) c.push({ t: 'buttons', items: (s.up ? [up, down] : [down, up]).map((b, i) => Object.assign({ cls: i ? '' : 'primary' }, b)) });
    if (top) c.push({ t: 'h', text: 'On the table' }, { t: 'hand', items: s.table.slice(-6).flatMap(g => group(g, ctx)) });
    c.push({ t: 'buttons', small: true, items: [ok && s.deck.length ? { label: `Draw a card (${s.deck.length})`, act: { type: 'draw' } } : null, ok && top ? { label: 'Pick up the last play', act: { type: 'takelast' } } : null, ok && top ? { label: 'I won these', act: { type: 'win' } } : null, top && !top.up ? { label: 'Turn them over', act: { type: 'flip' } } : null, hand.length > 1 ? { label: 'Sort', cls: 'ghost', act: { type: 'sort' } } : null].filter(Boolean) });
    return { title: mine ? 'Your turn!' : title, components: c.concat(end, pad).filter(Boolean) };
  },
};
