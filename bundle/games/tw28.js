// 28 (Irupathiyettu), from Kerala: four players in pairs, 32 cards, a bid and a hidden trump.
// J 3 points, 9 2, A and 10 1 each: 28 in the pack. Rules follow pagat.com's description of the four-player game.
const C = require('./cardkit');
const rule = require('../variants').of('tw28');
const ORDER = ['J', '9', 'A', '10', 'K', 'Q', '8', '7'], PTS = { J: 3, 9: 2, A: 1, 10: 1 };
const HOLD = 2600, pts = (c) => PTS[C.rank(c)] || 0, mod = (i) => i % 4;
const at = (s) => s.pids[s.turn], mate = (s, p) => s.pids[mod(s.pids.indexOf(p) + 2)];
const opts = (s) => [C.setting(s), C.seg(s, 'target', 'Play to', [[5, '5 points', 'shorter'], [10, '10 points', 'longer']])];
const list = (hand) => C.sort(hand, ORDER);

function begin(s, ctx) { s.score = [0, 0]; s.dealer = ctx.rint(0, 3); s.log = []; newHand(s, ctx); }
function newHand(s, ctx) {
  Object.assign(s, { phase: 'bid', hands: {}, first: {}, bid: 0, bidder: null, passes: 0, trump: null, down: null, open: false, openAt: 0, must: null, kept: {}, trick: [], lastTrick: null, took: [0, 0], played: 0, hold: 0, result: null, sel: {}, turn: mod(s.dealer + 1) });
  s.deck = s.real ? [] : ctx.shuffle(C.deck(1, ORDER)); s.pids.forEach(p => { s.hands[p] = s.deck.splice(0, 4); list(s.hands[p]); });
  C.log(s, `${ctx.name(s.pids[s.dealer])} deals four cards each`);
  if (!s.real) C.fx(s, ctx, null, { k: 'deal', hand: 4 });
}
const minBid = (s) => Math.max(rule(s, 'min'), s.bid + 1, s.bidder && s.bidder === mate(s, at(s)) && rule(s, 'mate') === '20' ? 20 : 0);
const mayRedeal = (s) => !s.bidder && s.turn === mod(s.dealer + 1) && (s.real || s.hands[at(s)].every(c => !pts(c)));
function endBidding(s, ctx) { s.phase = 'trump'; s.turn = s.pids.indexOf(s.bidder); C.log(s, `${ctx.name(s.bidder)} won the bidding with ${s.bid}`); }
function afterTrump(s, ctx) {
  s.kept = {}; s.phase = 'raise';
  if (s.real) return;
  s.pids.forEach(p => { s.hands[p].push(...s.deck.splice(0, 4)); list(s.hands[p]); s.first[p] = s.hands[p].concat(p === s.bidder ? [s.down] : []); });
  const jacks = s.pids.find(p => s.first[p].filter(c => C.rank(c) === 'J').length === 4);
  if (jacks) { newHand(s, ctx); C.log(s, `${ctx.name(jacks)} had all four jacks: dealt again`); return; }
  C.fx(s, ctx, null, { k: 'deal', hand: 4 });
}
function startPlay(s) { s.phase = 'play'; s.turn = mod(s.dealer + 1); }

// the cards a player may play now
function legal(s, p) {
  const h = s.hands[p], lead = s.trick[0], tr = C.suit(s.down || 'xx');
  if (!s.open && p === s.bidder) {
    const other = h.filter(c => C.suit(c) !== tr);
    if (!lead) return other.length ? other : h;
    const same = h.filter(c => C.suit(c) === C.suit(lead.c)); return same.length ? same : other;
  }
  if (lead) { const same = h.filter(c => C.suit(c) === C.suit(lead.c)); if (same.length) return same; }
  if (s.must === p) { const t = h.filter(c => C.suit(c) === s.trump); if (t.length) return t; }
  return h;
}
// may this player have the hidden trump turned up now? (the bidder turns it up to play it)
function mayOpen(s, p) {
  if (s.open || p !== at(s) || s.hold) return false;
  if (p === s.bidder && !s.hands[p].length) return true;
  if (!s.trick.length || s.hands[p].some(c => C.suit(c) === C.suit(s.trick[0].c))) return false;
  return p !== s.bidder || C.suit(s.trick[0].c) !== s.trump;
}
function best(s) {
  const lead = C.suit(s.trick[0].c), up = (c) => ORDER.length - ORDER.indexOf(C.rank(c));
  let w = 0, top = -1; s.trick.forEach((x, i) => { const v = s.open && i >= s.openAt && C.suit(x.c) === s.trump ? 100 + up(x.c) : C.suit(x.c) === lead ? up(x.c) : 0; if (v > top) { top = v; w = i; } });
  return s.trick[w].p;
}
function openTrump(s, ctx, by) {
  s.open = true; s.openAt = s.trick.length; C.log(s, `${ctx.name(by)} ${by === s.bidder ? 'shows' : 'asks for'} the trump: ${C.SYM[s.trump]}`); C.sfx(s, 'capture');
  if (s.real) return true;
  s.hands[s.bidder].push(s.down); list(s.hands[s.bidder]);
  const us = [s.bidder, mate(s, s.bidder)].reduce((a, p) => a + s.first[p].filter(c => C.suit(c) === s.trump).length, 0);
  if (us === 8) { const why = `${C.teamName(s, C.team(s, s.bidder), ctx)} held every trump: dealt again`; newHand(s, ctx); C.log(s, why); return false; }
  return true;
}
function playCard(s, ctx, p, c) {
  s.hands[p] = s.hands[p].filter(x => x !== c); s.trick.push({ p, c }); s.must = null; delete s.sel[p]; C.sfx(s, 'fold');
  if (s.trick.length === 4) s.hold = ctx.now() + HOLD; else s.turn = mod(s.turn + 1);
}
function score(s, ctx, got) {
  const t = C.team(s, s.bidder), ok = got >= s.bid, big = s.bid >= 25 ? 3 : s.bid >= 20 ? 2 : 1;
  s.before = s.score.slice(); s.score[t] += ok ? big : -(big + 1); s.result = { t, got, ok, by: ok ? big : -(big + 1) }; s.phase = 'done'; s.hold = 0;
  C.sfx(s, ok ? 'win' : 'capture'); C.log(s, `${C.teamName(s, t, ctx)} took ${got} of the ${s.bid} they bid: ${ok ? '+' : ''}${s.result.by}`);
}

module.exports = {
  id: 'tw28', mood: 'table', name: '28', tagline: 'Kerala’s favourite: bid high, hide the trump, win the jacks', min: 4, max: 4, time: '20–40 min', wide: true,
  about: 'A trick-taking game for two pairs. Bid on how many of the 28 points your side will win, then hide a trump card. Jacks and nines are the top cards.',
  okState: (s) => !!s.took && !!s.first,
  create(pids) { return { pids, phase: 'setup', real: true, target: 5, score: [0, 0], hands: {}, first: {}, took: [0, 0], trick: [], sel: {}, dealer: 0, turn: 0, log: [], result: null }; },

  remove(s, pid, ctx) {
    if (!s.pids.includes(pid)) return;
    if (s.phase !== 'setup') { s.names = s.names || [0, 1].map(t => C.teamName(s, t, ctx)); s.phase = 'over'; s.left = ctx.name(pid); s.fx = null; }
    s.pids = s.pids.filter(p => p !== pid);
  },

  tick(s, ctx) {
    if (s.phase !== 'play' || !s.hold || ctx.now() < s.hold) return;
    const w = best(s), p = s.trick.reduce((a, x) => a + pts(x.c), 0); s.took[C.team(s, w)] += p;
    C.log(s, `${ctx.name(w)} won the trick${p ? ` (${p} point${p > 1 ? 's' : ''})` : ''}`);
    s.lastTrick = s.trick; s.trick = []; s.openAt = 0; s.hold = 0; s.turn = s.pids.indexOf(w); s.played++;
    if (s.played === 8) score(s, ctx, s.took[C.team(s, s.bidder)]);
  },

  action(s, pid, m, ctx) {
    const host = ctx.isHost(pid), four = () => (s.pids.length === 4 ? null : '28 needs exactly 4 players');
    if (s.phase === 'setup' || s.phase === 'over') {
      if (!host) return;
      if (m.type === 'begin') { if (four()) return four(); s.names = null; s.left = null; return begin(s, ctx); }
      if (s.phase === 'over' || C.set(s, m)) return;
      if (m.type === 'set' && m.key === 'target' && [5, 10].includes(m.v)) s.target = m.v;
      if (m.type === 'mix' && s.pids.length === 4) C.mix(s);
      return;
    }
    if (s.phase === 'done') {
      if (m.type === 'fix' && s.real && (host || s.pids.includes(pid))) { s.score = s.before; s.phase = 'play'; s.result = null; return; }
      if (m.type === 'next' && (host || s.pids.includes(pid))) { if (s.score.some(x => Math.abs(x) >= s.target)) { s.names = [0, 1].map(t => C.teamName(s, t, ctx)); s.phase = 'over'; return; } s.dealer = mod(s.dealer + 1); newHand(s, ctx); }
      return;
    }
    if (s.phase === 'play' && s.real && (host || s.pids.includes(pid))) {
      if (m.type === 'open' && !s.open) { openTrump(s, ctx, s.pids.includes(pid) ? pid : s.bidder); return; }
      if (m.type === 'points') { const n = Number(m.values && m.values.pts); if (!m.values || m.values.pts === '' || !Number.isInteger(n) || n < 0 || n > 28) return 'Enter 0 to 28'; s.open = true; score(s, ctx, n); }
      return;
    }
    if (!s.pids.includes(pid)) return;
    if (s.phase === 'raise') {
      if (C.team(s, pid) !== C.team(s, s.bidder)) return;
      if (m.type === 'bid') { const n = Number(m.n); if (!Number.isInteger(n) || n < Math.max(24, s.bid + 1) || n > 28) return; s.bid = n; C.log(s, `${ctx.name(pid)} raised the bid to ${n}`); startPlay(s); }
      if (m.type === 'pass') { s.kept[pid] = true; if (s.kept[s.bidder] && s.kept[mate(s, s.bidder)]) startPlay(s); }
      return;
    }
    if (m.type === 'pick' && s.phase === 'play') { const c = String(m.card); if (s.hands[pid].includes(c)) s.sel[pid] = s.sel[pid] === c ? null : c; return; }
    if (pid !== at(s)) return `It’s ${ctx.name(at(s))}’s turn`;
    if (s.phase === 'bid') {
      if (m.type === 'redeal') { if (!mayRedeal(s)) return; newHand(s, ctx); C.log(s, `${ctx.name(pid)} had no points and asked for a new deal`); return; }
      if (m.type === 'bid') {
        const n = Number(m.n); if (!Number.isInteger(n) || n < minBid(s) || n > 28) return `Bid ${minBid(s)} to 28`;
        s.bid = n; s.bidder = pid; s.passes = 0; C.log(s, `${ctx.name(pid)} bids ${n}`); C.sfx(s, 'bet'); if (n === 28) return endBidding(s, ctx);
      } else if (m.type === 'pass') { if (!s.bidder) return `The first player has to bid at least ${rule(s, 'min')}`; s.passes++; C.log(s, `${ctx.name(pid)} passes`); if (s.passes === 3) return endBidding(s, ctx); } else return;
      s.turn = mod(s.turn + 1); return;
    }
    if (s.phase === 'trump') {
      if (s.real) { if (m.type !== 'suit' || !C.SUITS.includes(m.suit)) return; s.trump = m.suit; } else { const c = String(m.card); if (m.type !== 'hide' || !s.hands[pid].includes(c)) return; s.trump = C.suit(c); s.down = c; s.hands[pid] = s.hands[pid].filter(x => x !== c); }
      C.log(s, `${ctx.name(pid)} hid the trump`); return afterTrump(s, ctx);
    }
    if (s.phase === 'play' && !s.hold) {
      if (m.type === 'open') {
        if (!mayOpen(s, pid)) return;
        const down = s.down; if (!openTrump(s, ctx, pid)) return;
        if (pid === s.bidder) playCard(s, ctx, pid, down); else if (rule(s, 'ask') === 'must') s.must = pid;
        return;
      }
      if (m.type === 'play') { const c = String(m.card); if (!s.hands[pid].includes(c)) return; if (!legal(s, pid).includes(c)) return 'You can’t play that card now'; playCard(s, ctx, pid, c); }
    }
  },

  tv(s, ctx) {
    const title = '28';
    if (s.phase === 'setup') return { title, components: [{ t: 'big', label: title, text: '🌴 Bid it, hide it, win it', sub: 'Jack 3 · Nine 2 · Ace 1 · Ten 1. That’s 28 points, and your side has to win what it bid.' }, ...opts(s), ...C.partners(s, ctx),
      s.real ? { t: 'banner', cls: 'info', text: 'Take out the 2s to 6s. You play with 7 up to ace: 32 cards.' } : null, { t: 'buttons', items: [{ label: 'Start', cls: 'primary', act: { type: 'begin' } }] }].filter(Boolean) };
    if (s.phase === 'over') return { title, components: over(s).concat([{ t: 'list', title: 'Final score', items: scoreItems(s, ctx) }, { t: 'buttons', items: [{ label: 'New game', cls: 'primary', act: { type: 'begin' } }] }]) };
    const p = at(s), T = s.bidder ? C.teamName(s, C.team(s, s.bidder), ctx) : '', main = [];
    if (s.phase === 'bid') main.push({ t: 'big', label: s.bidder ? `${ctx.name(s.bidder)} bid` : 'Bidding', text: s.bidder ? String(s.bid) : ctx.name(p), sub: s.bidder ? `${ctx.name(p)}: more, or pass?` : `has to bid at least ${rule(s, 'min')}`, color: ctx.color(s.bidder || p) });
    if (s.phase === 'trump') main.push({ t: 'big', label: `The bid is ${s.bid}`, text: ctx.name(s.bidder), sub: s.real ? 'Pick a card of your trump suit, put it face down, and tell only your phone' : 'is hiding a trump card', color: ctx.color(s.bidder) });
    if (s.phase === 'raise') main.push({ t: 'big', label: `${T} bid ${s.bid}`, text: s.real ? 'Deal four more each' : 'Everyone has eight cards', sub: 'The bidding side may still raise to 24 or more' });
    if (s.phase === 'play') {
      if (s.real) main.push({ t: 'big', label: `${T} need`, text: `${s.bid} points`, sub: `${ctx.name(s.pids[mod(s.dealer + 1)])} leads the first trick` }, { t: 'buttons', items: [s.open ? null : { label: 'Open the trump', act: { type: 'open' } }].filter(Boolean) }, enter(T));
      else main.push({ t: 'big', label: `Trick ${Math.min(8, s.played + 1)} of 8`, text: s.hold ? `${ctx.name(best(s))} wins it` : ctx.name(p), sub: s.hold ? '' : s.trick.length ? 'to play' : 'leads', color: ctx.color(s.hold ? best(s) : p) },
        { t: 'card', cls: 'felt', children: [{ t: 'hand', big: true, items: s.trick.length ? s.trick.map(x => C.face(x.c, { sub: ctx.name(x.p) })) : s.lastTrick ? s.lastTrick.map(x => C.face(x.c, { sub: ctx.name(x.p), old: true })) : [] }, s.trick.length || !s.lastTrick ? null : { t: 'p', cls: 'muted', text: 'Last trick' }].filter(Boolean) });
    }
    if (s.phase === 'done') { const r = s.result; main.push({ t: 'big', label: `${C.teamName(s, r.t, ctx)} bid ${s.bid}`, text: r.ok ? `Made it with ${r.got}!` : `Only ${r.got}`, sub: `${r.by > 0 ? '+' : ''}${r.by} game point${Math.abs(r.by) > 1 ? 's' : ''}`, color: r.ok ? '#34d17a' : '#ff4d5e' }, { t: 'buttons', items: [{ label: s.score.some(x => Math.abs(x) >= s.target) ? 'See the result' : 'Next hand', cls: 'primary', act: { type: 'next' } }, s.real ? { label: 'Fix the points', cls: 'ghost', act: { type: 'fix' } } : null].filter(Boolean) }); }
    const side = [s.trump ? { t: 'big', label: 'Trump', text: s.open ? `${C.SYM[s.trump]} ${C.SUIT_NAME[s.trump]}` : '🂠 Hidden', sub: `Bid ${s.bid} by ${ctx.name(s.bidder)}` } : null, { t: 'list', title: `First to ${s.target}, or the other side at −${s.target}`, items: scoreItems(s, ctx) }, { t: 'list', title: 'Latest', items: s.log.slice(0, 5).map(text => ({ text })) }];
    return { title, components: [{ t: 'row', children: [main, side.filter(Boolean)] }] };
  },

  phone(s, pid, ctx) {
    const title = '28', host = ctx.isHost(pid);
    if (s.phase === 'setup') return { title, components: [{ t: 'big', label: 'Your team', text: C.TEAMS[C.team(s, pid)].label, sub: `Your partner: ${s.pids.length === 4 ? ctx.name(mate(s, pid)) : '…'}. Sit opposite each other.`, color: C.TEAMS[C.team(s, pid)].color }].concat(host ? [...opts(s), ...C.partners(s, ctx).slice(1), { t: 'buttons', items: [{ label: 'Start', cls: 'primary', act: { type: 'begin' } }] }] : [{ t: 'p', cls: 'muted', text: 'Waiting for the VIP to start…' }]) };
    if (s.phase === 'over') return { title: 'Game over', components: over(s).concat(host ? [{ t: 'buttons', items: [{ label: 'New game', cls: 'primary', act: { type: 'begin' } }] }] : []) };
    const h = s.hands[pid] || [], mine = at(s) === pid, ours = s.bidder && C.team(s, pid) === C.team(s, s.bidder), c = [], T = s.bidder ? C.teamName(s, C.team(s, s.bidder), ctx) : '';
    const hand = (ok, act) => (s.real ? null : { t: 'hand', big: true, dim: !!ok && !mine, items: h.map(x => C.face(x, { old: !!(ok && mine && !s.hold && !ok.includes(x)), sub: pts(x) ? `${pts(x)} pt` : '', selected: s.sel[pid] === x, act: act ? act(x) : null })) });
    const bids = (from) => ({ t: 'choice', cols: 5, items: Array.from({ length: Math.max(0, 29 - from) }, (_, i) => ({ label: String(from + i), act: { type: 'bid', n: from + i } })) });
    if (s.phase === 'bid') {
      if (!mine) c.push({ t: 'big', cls: 'wait', text: `${ctx.name(at(s))} is bidding`, sub: s.bidder ? `${ctx.name(s.bidder)} has it at ${s.bid}` : '' }, hand());
      else c.push({ t: 'big', cls: 'go', text: 'Your bid', sub: s.bidder ? `${ctx.name(s.bidder)} has it at ${s.bid}${s.bidder === mate(s, pid) && rule(s, 'mate') === '20' ? '. Over your partner you need 20 or more' : ''}` : `You speak first: at least ${rule(s, 'min')}` }, hand(), bids(minBid(s)), { t: 'buttons', items: [s.bidder ? { label: 'Pass', cls: 'primary', act: { type: 'pass' } } : null, mayRedeal(s) ? { label: s.real ? 'I have no points: deal again' : 'No points: deal again', act: { type: 'redeal' } } : null].filter(Boolean) });
    } else if (s.phase === 'trump') {
      if (!mine) c.push({ t: 'big', cls: 'wait', text: `${ctx.name(s.bidder)} is choosing the trump`, sub: `The bid is ${s.bid}` }, hand());
      else c.push({ t: 'big', cls: 'go', text: 'Hide your trump', sub: s.real ? 'Put a card of that suit face down in front of you, then tap its suit. Only you see this.' : 'Tap a card. Its suit is trump, and it stays face down until someone asks.' }, s.real ? { t: 'choice', cols: 2, items: C.SUITS.map(x => ({ label: `${C.SYM[x]} ${C.SUIT_NAME[x]}`, act: { type: 'suit', suit: x } })) } : hand(null, x => ({ type: 'hide', card: x })));
    } else if (s.phase === 'raise') {
      const from = Math.max(24, s.bid + 1);
      if (ours && !s.kept[pid] && from <= 28) c.push({ t: 'big', text: `Your side bid ${s.bid}`, sub: 'Raise it to 24 or more, or keep it' }, hand(), { t: 'buttons', items: [{ label: `Keep ${s.bid}`, cls: 'primary', act: { type: 'pass' } }] }, bids(from));
      else if (ours && !s.kept[pid]) c.push(hand(), { t: 'buttons', items: [{ label: 'Ready', cls: 'primary', act: { type: 'pass' } }] });
      else c.push({ t: 'big', cls: 'wait', text: `${T} bid ${s.bid}`, sub: 'They may still raise it' }, hand());
    } else if (s.phase === 'play') {
      const secret = !s.open && pid === s.bidder ? { t: 'p', cls: 'muted', text: `Your hidden trump: ${s.real ? C.SYM[s.trump] : C.label(s.down)}` } : { t: 'p', cls: 'muted', text: s.open ? `Trump: ${C.SYM[s.trump]} ${C.SUIT_NAME[s.trump]}` : 'The trump is still hidden' };
      if (s.real) c.push({ t: 'big', text: ours ? `You need ${s.bid} points` : `Stop them at ${s.bid - 1}`, sub: ours ? 'You and your partner' : `${T} bid ${s.bid}` }, secret, s.open ? null : { t: 'buttons', items: [{ label: 'Open the trump', act: { type: 'open' } }] }, enter(T));
      else {
        const ok = mine && !s.hold ? legal(s, pid) : [], may = mayOpen(s, pid), x = s.sel[pid];
        c.push({ t: 'big', cls: mine && !s.hold ? 'go' : 'wait', text: s.hold ? `${ctx.name(best(s))} wins the trick` : mine ? 'Your turn!' : `${ctx.name(at(s))}’s turn`, sub: `${T} need ${s.bid} · you have ${s.took[C.team(s, pid)]}, they have ${s.took[1 - C.team(s, pid)]}`, color: mine ? ctx.color(pid) : undefined });
        if (s.trick.length) c.push({ t: 'hand', items: s.trick.map(y => C.face(y.c, { sub: ctx.name(y.p) })) });
        if (s.must === pid) c.push({ t: 'banner', cls: 'warn', text: `Trump is ${C.SYM[s.trump]}. You asked, so play one if you have it.` });
        c.push(hand(ok, y => ({ type: 'pick', card: y })));
        if (x && ok.includes(x)) c.push({ t: 'buttons', items: [{ label: `Play ${C.label(x)}`, cls: 'primary huge', act: { type: 'play', card: x } }] });
        if (may) c.push({ t: 'buttons', items: [{ label: pid === s.bidder ? `Show the trump and play ${C.label(s.down)}` : 'Ask to see the trump', act: { type: 'open' } }] });
        c.push(secret);
      }
    } else if (s.phase === 'done') { const r = s.result, good = (C.team(s, pid) === r.t) === r.ok; c.push({ t: 'big', text: good ? '🎉 Good hand!' : 'Not this time', sub: `${C.teamName(s, r.t, ctx)} took ${r.got}, bid ${s.bid}: ${r.by > 0 ? '+' : ''}${r.by}` }, { t: 'buttons', items: [{ label: 'Next', cls: 'primary', act: { type: 'next' } }] }); }
    return { title: mine && s.phase !== 'done' && s.phase !== 'raise' && !(s.real && s.phase === 'play') && !s.hold ? 'Your turn!' : title, components: c.filter(Boolean) };
  },
};
const enter = (T) => ({ t: 'form', key: 'pts28', fields: [{ type: 'number', name: 'pts', label: `Hand over? Points ${T} won in tricks (0–28)`, min: 0, max: 28 }], submit: { label: 'Score it', act: { type: 'points' } } });
const scoreItems = (s, ctx) => [0, 1].map(t => ({ text: s.names ? s.names[t] : C.teamName(s, t, ctx), color: C.TEAMS[t].color, sub: s.phase === 'play' && !s.real ? `${s.took[t]} points this hand` : undefined, right: String(s.score[t]) }));
function over(s) {
  const w = s.score[0] === s.score[1] ? -1 : s.score[0] > s.score[1] ? 0 : 1;
  return [{ t: 'big', label: s.left ? `${s.left} left, so the game ends here` : 'Game over', text: w < 0 ? 'It’s a draw' : `🏆 ${(s.names || [])[w] || C.TEAMS[w].label} win!`, sub: `${Math.max(...s.score)} to ${Math.min(...s.score)}`, color: w < 0 ? undefined : C.TEAMS[w].color }];
}
module.exports.test = { legal, best, minBid };
