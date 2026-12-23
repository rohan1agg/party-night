// Seep (Sweep, Sip), from north India: pairs capture cards from the floor and build houses worth 9 to 13.
// Spades count their value, aces 1, the ten of diamonds 6: 100 points. Rules follow pagat.com's 100-point game.
const C = require('./cardkit');
const rule = require('../variants').of('seep');
const mod = (i) => i % 4, at = (s) => s.pids[s.turn], mate = (s, p) => s.pids[mod(s.pids.indexOf(p) + 2)], val = C.value;
const worth = (c) => (C.suit(c) === 'S' ? val(c) : C.rank(c) === 'A' ? 1 : c === '10D' ? 6 : 0);
const NAME = { 9: '9', 10: '10', 11: 'jack (11)', 12: 'queen (12)', 13: 'king (13)' };
const opts = (s) => [C.setting(s), C.seg(s, 'target', 'Play to', [[1, '1 baazi', 'a lead of 100'], [2, '2 baazis'], [3, '3 baazis']])];
const cards = (l) => l.map(C.label).join(' '), sumOf = (l) => l.reduce((a, c) => a + val(c), 0);

// ---------- what a card can do ----------
// every set of loose cards that adds up to n
function sets(loose, n) {
  const l = loose.slice().sort((a, b) => val(b) - val(a)), out = [];
  (function go(i, need, got) { if (!need) { out.push(got); return; } if (out.length >= 80) return; for (let j = i; j < l.length; j++) if (val(l[j]) <= need) go(j + 1, need - val(l[j]), got.concat(l[j])); })(0, n, []);
  return n > 0 ? out : [];
}
// ways to take as many of those sets at once as possible: no card twice, nothing takeable left behind. Most cards first.
function takes(loose, n) {
  const all = sets(loose, n), out = new Map(); let steps = 0;
  (function go(i, got) {
    if (++steps > 6000) return;
    const free = all.filter(x => x.every(c => !got.includes(c)));
    if (!free.length) { if (got.length) out.set(got.slice().sort().join(), got); return; }
    for (let j = i; j < all.length; j++) if (all[j].every(c => !got.includes(c))) go(j + 1, got.concat(all[j]));
  })(0, []);
  const pts = (l) => l.reduce((a, c) => a + worth(c), 0);
  return [...out.values()].sort((a, b) => b.length - a.length || pts(b) - pts(a)).slice(0, 6);
}
function moves(s, pid, card) {
  const v = val(card), rest = s.hands[pid].filter(c => c !== card), pal = mate(s, pid), out = [], has = (n) => rest.some(c => val(c) === n);
  const house = (n) => s.houses.find(h => h.v === n), without = (l) => s.loose.filter(c => !l.includes(c));
  // a play that leaves houses behind is only allowed if you can still pick up every house you own
  const keeps = (houses) => houses.every(h => !h.own.includes(pid) || has(h.v));
  const add = (m) => { if (m.kind === 'take' || keeps(m.houses)) out.push(m); };
  // pick up: a house of this value and every set of loose cards that adds up to it
  const H = house(v), T = takes(s.loose, v);
  for (const t of T.length ? T : H ? [[]] : []) add({ id: 'take:' + t.join(), kind: 'take', got: (H ? H.cards : []).concat(t), loose: without(t), houses: s.houses.filter(h => h !== H), text: 'Pick up', sub: [H ? `the ${NAME[v]} house` : '', cards(t)].filter(Boolean).join(' + ') });
  // put cards together into a house worth n; loose sets that also make n join in by themselves
  const build = (id, n, used, floor, others, text, sub) => {
    const E = others.find(h => h.v === n), more = takes(floor, n)[0] || [], mineToo = E && E.own.includes(pal);
    if (!(has(n) || mineToo)) return;                  // you need a card to pick it up with, unless it's your partner's
    if (!E && used.length === 1 && !more.length) return; // one card on its own isn't a house
    const own = E ? (E.own.includes(pid) || mineToo ? E.own : E.own.concat(pid)) : [pid];
    const single = used.length === 1 && !E ? more.length : 0;
    add({ id, kind: 'house', n, loose: floor.filter(c => !more.includes(c)), houses: others.filter(h => h !== E).concat({ v: n, cards: (E ? E.cards : []).concat(used, more), pukka: !!E || more.length > 0, own }), text: E ? `Add to the ${NAME[n]} house` : text, sub: sub + (more.length ? `${sub ? ' + ' : ''}${single ? 'with ' : ''}${cards(more)}` : '') });
  };
  for (let n = 9; n <= 13; n++) {
    if (n === v) build(`house:${n}:`, n, [card], s.loose, s.houses, `Make a ${NAME[n]} house`, '');
    else if (n > v) sets(s.loose, n - v).slice(0, 8).forEach(x => build(`house:${n}:${x.join()}`, n, [card].concat(x), without(x), s.houses, `Make a ${NAME[n]} house`, `with ${cards(x)}`));
  }
  // break someone else's simple house by making it worth more
  for (const b of s.houses) if (!b.pukka && !b.own.includes(pid) && b.v + v <= 13) build(`break:${b.v}`, b.v + v, b.cards.concat(card), s.loose, s.houses.filter(h => h !== b), `Turn the ${NAME[b.v]} house into a ${NAME[b.v + v]} house`, '');
  out.forEach(m => { if (m.id.startsWith('break') && m.text.startsWith('Add')) m.text = `Break the ${NAME[Number(m.id.slice(6))]} house into the ${NAME[m.n]} house`; });
  if (!out.some(m => m.kind === 'take')) add({ id: 'drop', kind: 'drop', loose: s.loose.concat(card), houses: s.houses, text: 'Leave it on the floor', sub: '' });
  if (s.phase === 'first') return out.filter(m => (m.kind === 'house' ? m.n === s.bid : v === s.bid));
  return out;
}

// ---------- a deal ----------
function begin(s, ctx) { s.diff = 0; s.baazi = [0, 0]; s.dealer = ctx.rint(0, 3); s.log = []; newHand(s, ctx); }
function newHand(s, ctx) {
  Object.assign(s, { hands: {}, loose: [], houses: [], got: [[], []], seep: [0, 0], taker: null, bid: 0, last: null, sel: {}, result: null, turn: mod(s.dealer + 1) });
  if (s.real) { s.phase = 'play'; s.deck = []; return; }
  s.phase = 'bid'; const p = at(s);
  for (let k = 0; k < 500; k++) { s.deck = ctx.shuffle(C.deck()); if (s.deck.slice(0, 4).some(c => val(c) >= 9)) break; }   // no card of 9 or more: dealt again
  s.pids.forEach(q => { s.hands[q] = []; }); s.hands[p] = C.byRank(s.deck.splice(0, 4)); s.floor = s.deck.splice(0, 4);
  C.log(s, `${ctx.name(s.pids[s.dealer])} deals. ${ctx.name(p)} names a house`);
}
function apply(s, ctx, pid, card, m) {
  const t = C.team(s, pid), first = s.phase === 'first';
  s.hands[pid] = s.hands[pid].filter(c => c !== card); s.loose = m.loose; s.houses = m.houses; delete s.sel[pid];
  const end = !first && s.pids.every(p => !s.hands[p].length); let extra = 0;
  if (m.kind === 'take') {
    s.got[t].push(card, ...m.got); s.taker = t;
    if (!s.loose.length && !s.houses.length && (!end || rule(s, 'last') === 'yes')) { extra = first ? rule(s, 'first') : 50; s.seep[t] += extra; }
  }
  s.last = { p: pid, card, text: m.kind === 'take' ? `picked up ${m.got.length} card${m.got.length > 1 ? 's' : ''}` : m.kind === 'drop' ? 'left it on the floor' : m.text.replace(/^./, x => x.toLowerCase()).replace(/^make/, 'made').replace(/^add/, 'added').replace(/^turn/, 'turned').replace(/^break/, 'broke'), extra };
  C.log(s, `${ctx.name(pid)} played ${C.label(card)} and ${s.last.text}${extra ? `. Seep! +${extra}` : ''}`); C.sfx(s, extra ? 'win' : m.kind === 'take' ? 'capture' : 'fold');
  if (first) { s.phase = 'play'; while (s.deck.length) for (const p of s.pids) if (s.hands[p].length < (p === pid ? 11 : 12) && s.deck.length) s.hands[p].push(s.deck.pop()); s.pids.forEach(p => C.byRank(s.hands[p])); C.fx(s, ctx, null, { k: 'deal', hand: 12 }); }
  if (end) {
    const rest = s.loose.concat(...s.houses.map(h => h.cards)); if (s.taker !== null) s.got[s.taker].push(...rest); s.loose = []; s.houses = [];
    return score(s, ctx, s.got.map(l => l.reduce((a, c) => a + worth(c), 0)), s.seep);
  }
  s.turn = mod(s.turn + 1);
}
function score(s, ctx, pts, seep) {
  s.before = { diff: s.diff, baazi: s.baazi.slice(), dealer: s.dealer };
  const low = rule(s, 'low') === 'lose' ? pts.findIndex(x => x < 9) : -1, d = pts[0] + seep[0] - pts[1] - seep[1]; let won = -1;
  if (low >= 0) won = 1 - low; else { s.diff += d; if (Math.abs(s.diff) >= 100) won = s.diff > 0 ? 0 : 1; }
  // the losing side deals: the same dealer unless their side is now ahead
  const dt = s.dealer % 2, lead = low >= 0 ? (won === 0 ? 1 : -1) : s.diff; if (dt === 0 ? lead > 0 : lead < 0) s.dealer = mod(s.dealer + 1);
  if (won >= 0) { s.baazi[won]++; s.diff = 0; s.dealer = mod(s.dealer + 2); }
  s.result = { pts, seep: seep.slice(), d, won, low }; s.phase = 'done'; C.sfx(s, won >= 0 ? 'win' : 'bet');
  C.log(s, `${C.teamName(s, 0, ctx)} ${pts[0] + seep[0]}, ${C.teamName(s, 1, ctx)} ${pts[1] + seep[1]}${won >= 0 ? `. ${C.teamName(s, won, ctx)} win a baazi!` : ''}`);
}

module.exports = {
  id: 'seep', mood: 'cards', name: 'Seep', tagline: 'Punjab’s great card game: build houses, sweep the floor', min: 4, max: 4, time: '30–60 min', wide: true,
  about: 'Two pairs capture cards from the floor by matching or adding up. Build houses worth 9 to 13, guard them, and clear the whole floor for a 50-point seep.',
  okState: (s) => !!s.houses && !!s.baazi,
  create(pids) { return { pids, phase: 'setup', real: true, target: 1, diff: 0, baazi: [0, 0], hands: {}, loose: [], houses: [], got: [[], []], seep: [0, 0], sel: {}, dealer: 0, turn: 0, log: [], result: null }; },

  remove(s, pid, ctx) {
    if (!s.pids.includes(pid)) return;
    if (s.phase !== 'setup') { s.names = s.names || [0, 1].map(t => C.teamName(s, t, ctx)); s.phase = 'over'; s.left = ctx.name(pid); s.fx = null; }
    s.pids = s.pids.filter(p => p !== pid);
  },

  action(s, pid, m, ctx) {
    const host = ctx.isHost(pid), any = host || s.pids.includes(pid);
    if (s.phase === 'setup' || s.phase === 'over') {
      if (!host) return;
      if (m.type === 'begin') { if (s.pids.length !== 4) return 'Seep needs exactly 4 players'; s.names = null; s.left = null; return begin(s, ctx); }
      if (s.phase === 'over' || C.set(s, m)) return;
      if (m.type === 'set' && m.key === 'target' && [1, 2, 3].includes(m.v)) s.target = m.v;
      if (m.type === 'mix' && s.pids.length === 4) C.mix(s);
      return;
    }
    if (s.phase === 'done') {
      if (m.type === 'fix' && s.real && any) { Object.assign(s, s.before); s.phase = 'play'; s.result = null; }
      if (m.type === 'next' && any) { if (Math.max(...s.baazi) >= s.target) { s.names = [0, 1].map(t => C.teamName(s, t, ctx)); s.phase = 'over'; } else newHand(s, ctx); }
      return;
    }
    if (s.real) {
      if (m.type !== 'points' || !any) return;
      const v = m.values || {}, n = ['pts', 's0', 's1'].map(x => Number(v[x]));
      if (v.pts === '' || v.pts == null || !Number.isInteger(n[0]) || n[0] < 0 || n[0] > 100) return 'Card points go from 0 to 100';
      if (n.slice(1).some(x => !Number.isInteger(x) || x < 0 || x > 600 || x % 25)) return 'Seeps are 50 points each (25 on the very first turn)';
      return score(s, ctx, [n[0], 100 - n[0]], n.slice(1));
    }
    if (!s.pids.includes(pid)) return;
    if (m.type === 'pick') { const c = String(m.card); if (s.hands[pid].includes(c)) s.sel[pid] = s.sel[pid] === c ? null : c; return; }
    if (pid !== at(s)) return `It’s ${ctx.name(at(s))}’s turn`;
    if (s.phase === 'bid') { const n = Number(m.n); if (m.type !== 'bid' || n < 9 || !s.hands[pid].some(c => val(c) === n)) return; s.bid = n; s.phase = 'first'; s.loose = s.floor; s.floor = null; C.log(s, `${ctx.name(pid)} calls a ${NAME[n]} house`); return; }
    if (m.type === 'do') { const c = String(m.card); if (!s.hands[pid].includes(c)) return; const mv = moves(s, pid, c).find(x => x.id === m.move); if (!mv) return 'That isn’t possible any more'; return apply(s, ctx, pid, c, mv); }
  },

  tv(s, ctx) {
    const title = 'Seep';
    if (s.phase === 'setup') return { title, components: [{ t: 'big', label: title, text: '🏠 Build houses, sweep the floor', sub: 'Every spade counts its value, aces 1, the 10♦ 6. That’s 100 points, plus 50 whenever you clear the floor.' }, ...opts(s), ...C.partners(s, ctx), { t: 'buttons', items: [{ label: 'Start', cls: 'primary', act: { type: 'begin' } }] }] };
    if (s.phase === 'over') return { title, components: over(s).concat([standing(s, ctx), { t: 'buttons', items: [{ label: 'New game', cls: 'primary', act: { type: 'begin' } }] }]) };
    const p = at(s), main = [];
    if (s.phase === 'done') main.push(...done(s, ctx), { t: 'buttons', items: [{ label: Math.max(...s.baazi) >= s.target ? 'See the result' : 'Next deal', cls: 'primary', act: { type: 'next' } }, s.real ? { label: 'Fix the points', cls: 'ghost', act: { type: 'fix' } } : null].filter(Boolean) });
    else if (s.real) main.push({ t: 'big', label: `${ctx.name(s.pids[s.dealer])} deals`, text: `${ctx.name(p)} goes first`, sub: 'Four cards to them and four on the floor. They name a house and play, then everyone gets the rest.' }, enter(s, ctx));
    else main.push({ t: 'big', label: s.phase === 'bid' ? 'Naming a house' : s.phase === 'first' ? `Has to use a ${NAME[s.bid]}` : 'Turn', text: ctx.name(p), sub: s.last ? `${ctx.name(s.last.p)} played ${C.label(s.last.card)} and ${s.last.text}` : '', color: ctx.color(p) },
      s.last && s.last.extra ? { t: 'banner', cls: 'good', text: `🧹 Seep! ${s.last.extra} points for ${C.teamName(s, C.team(s, s.last.p), ctx)}` } : null, floor(s, ctx, true));
    return { title, components: [{ t: 'row', children: [main.filter(Boolean), [standing(s, ctx), s.real ? null : { t: 'players', items: s.pids.map(q => ({ name: ctx.name(q), color: C.TEAMS[C.team(s, q)].color, badge: `${s.hands[q].length} 🃏`, cls: q === p ? 'on' : '' })) }, { t: 'list', title: 'Latest', items: s.log.slice(0, 5).map(text => ({ text })) }].filter(Boolean)] }] };
  },

  phone(s, pid, ctx) {
    const title = 'Seep', host = ctx.isHost(pid), T = C.TEAMS[C.team(s, pid)] || C.TEAMS[0];
    if (s.phase === 'setup') return { title, components: [{ t: 'big', label: 'Your team', text: T.label, sub: `Your partner: ${s.pids.length === 4 ? ctx.name(mate(s, pid)) : '…'}. Sit opposite each other.`, color: T.color }].concat(host ? [...opts(s), ...C.partners(s, ctx).slice(1), { t: 'buttons', items: [{ label: 'Start', cls: 'primary', act: { type: 'begin' } }] }] : [{ t: 'p', cls: 'muted', text: 'Waiting for the VIP to start…' }]) };
    if (s.phase === 'over') return { title: 'Game over', components: over(s).concat(host ? [{ t: 'buttons', items: [{ label: 'New game', cls: 'primary', act: { type: 'begin' } }] }] : []) };
    if (s.phase === 'done') return { title, components: [...done(s, ctx), { t: 'buttons', items: [{ label: 'Next', cls: 'primary', act: { type: 'next' } }] }] };
    if (s.real) return { title, components: [{ t: 'big', label: `${ctx.name(s.pids[s.dealer])} deals`, text: `${ctx.name(at(s))} goes first`, sub: 'Play the hand with your real cards, then count up.' }, { t: 'p', cls: 'muted', text: 'Spades: their value (king 13, queen 12, jack 11). Other aces: 1. Ten of diamonds: 6.' }, enter(s, ctx), standing(s, ctx)] };
    const hand = s.hands[pid], mine = at(s) === pid, x = s.sel[pid], c = [], own = s.houses.filter(h => h.own.includes(pid));
    const show = { t: 'hand', big: true, dim: !mine, items: hand.map(y => C.face(y, { sub: worth(y) ? `${worth(y)} pt` : '', selected: x === y, act: { type: 'pick', card: y } })) };
    if (s.phase === 'bid') return mine ? { title: 'Your turn!', components: [{ t: 'big', cls: 'go', text: 'Name your house', sub: 'Then you make it, pick up with it, or put that card down.' }, show, { t: 'choice', items: [...new Set(hand.map(val))].filter(v => v >= 9).map(v => ({ label: NAME[v], act: { type: 'bid', n: v } })) }] } : { title, components: [{ t: 'big', cls: 'wait', text: `${ctx.name(at(s))} is naming a house`, sub: 'You get your cards right after their turn' }] };
    c.push({ t: 'big', cls: mine ? 'go' : 'wait', text: mine ? 'Your turn!' : `${ctx.name(at(s))}’s turn`, sub: s.phase === 'first' ? `The first turn has to use the ${NAME[s.bid]}` : mine && !x ? 'Tap a card to see what it can do' : '', color: mine ? T.color : undefined }, floor(s, ctx), show);
    if (x && (s.phase === 'play' || mine)) {
      const mv = moves(s, pid, x);
      if (!mv.length) c.push({ t: 'banner', cls: 'warn', text: `${C.label(x)} can’t be played on this turn` });
      else c.push({ t: 'choice', cols: 1, title: mine ? `Play ${C.label(x)}` : `${C.label(x)} could do this if it were your turn`, items: mv.map(y => ({ label: y.text, sub: y.sub, disabled: !mine, act: { type: 'do', card: x, move: y.id } })) });
    }
    if (own.length) c.push({ t: 'p', cls: 'muted', text: `Your house${own.length > 1 ? 's' : ''}: ${own.map(h => NAME[h.v]).join(', ')}. Keep a card to pick ${own.length > 1 ? 'them' : 'it'} up.` });
    return { title: mine ? 'Your turn!' : title, components: c.filter(Boolean) };
  },
};
function floor(s, ctx, big) {
  if (s.phase === 'bid') return { t: 'card', cls: 'felt', children: [{ t: 'hand', big, items: [0, 1, 2, 3].map(() => C.back()) }] };
  const kids = [s.loose.length || s.houses.length ? { t: 'hand', big, items: s.loose.map(c => C.face(c)) } : { t: 'p', cls: 'muted', text: 'The floor is empty' }];
  s.houses.slice().sort((a, b) => a.v - b.v).forEach(h => kids.push({ t: 'h', text: `🏠 ${NAME[h.v]} house${h.pukka ? ' · pukka' : ''}`, sub: h.own.map(p => ctx.name(p)).join(' & ') }, { t: 'hand', items: h.cards.map(c => C.face(c)) }));
  return { t: 'card', cls: 'felt', children: kids };
}
const enter = (s, ctx) => ({ t: 'form', key: 'ptsseep', fields: [{ type: 'number', name: 'pts', label: `Hand over? Card points for ${C.teamName(s, 0, ctx)} (the others get the rest of 100)`, min: 0, max: 100 }, { type: 'number', name: 's0', label: `Seep points: ${C.teamName(s, 0, ctx)} (50 each)`, min: 0, value: 0 }, { type: 'number', name: 's1', label: `Seep points: ${C.teamName(s, 1, ctx)}`, min: 0, value: 0 }], submit: { label: 'Score it', act: { type: 'points' } } });
const standing = (s, ctx) => ({ t: 'list', title: `First to ${s.target} baazi${s.target > 1 ? 's' : ''} (a lead of 100 each)`, items: [0, 1].map(t => { const d = t ? -s.diff : s.diff; return { text: s.names ? s.names[t] : C.teamName(s, t, ctx), color: C.TEAMS[t].color, sub: d > 0 ? `ahead by ${d}` : undefined, right: `${s.baazi[t]} won` }; }) });
function done(s, ctx) {
  const r = s.result, n = (t) => C.teamName(s, t, ctx), w = r.won >= 0 ? r.won : r.d === 0 ? -1 : r.d > 0 ? 0 : 1;
  return [{ t: 'big', label: 'Hand over', text: r.won >= 0 ? `🏆 ${n(w)} win a baazi!` : w < 0 ? 'All even' : `${n(w)} +${Math.abs(r.d)}`, sub: r.low >= 0 ? `${n(r.low)} took under 9 points, which loses the baazi outright` : '', color: w < 0 ? undefined : C.TEAMS[w].color },
    { t: 'list', items: [0, 1].map(t => ({ text: n(t), color: C.TEAMS[t].color, sub: `${r.pts[t]} in cards${r.seep[t] ? ` + ${r.seep[t]} for seeps` : ''}`, right: String(r.pts[t] + r.seep[t]) })) }];
}
function over(s) {
  const [a, b] = s.baazi, w = a !== b ? (a > b ? 0 : 1) : s.diff ? (s.diff > 0 ? 0 : 1) : -1;
  return [{ t: 'big', label: s.left ? `${s.left} left, so the game ends here` : 'Game over', text: w < 0 ? 'It’s a draw' : `🏆 ${(s.names || [])[w] || C.TEAMS[w].label} win!`, sub: `${Math.max(a, b)} to ${Math.min(a, b)}`, color: w < 0 ? undefined : C.TEAMS[w].color }];
}
module.exports.test = { moves, takes, sets, worth };
