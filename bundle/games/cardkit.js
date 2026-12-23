// Shared by the card games: cards, decks, dealing, teams, and the real-or-on-screen choice.
// A card is rank + suit: 'AS', '10D'. Jokers are 'XR' and 'XB'.
const SUITS = ['S', 'H', 'C', 'D'], SYM = { S: '♠', H: '♥', D: '♦', C: '♣' }, SUIT_NAME = { S: 'Spades', H: 'Hearts', D: 'Diamonds', C: 'Clubs' };
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const TEAMS = [{ label: 'Blue', color: '#3ea6ff' }, { label: 'Red', color: '#ff4d5e' }];

const rank = (c) => c.slice(0, -1), suit = (c) => c.slice(-1);
const label = (c) => (rank(c) === 'X' ? '🃏' : rank(c) + SYM[suit(c)]);
const value = (c) => RANKS.indexOf(rank(c)) + 1;       // A = 1 … K = 13, joker = 0
function deck(n = 1, ranks = RANKS, jokers = false) {
  const d = [];
  for (let k = 0; k < n; k++) { for (const s of SUITS) for (const r of ranks) d.push(r + s); if (jokers) d.push('XR', 'XB'); }
  return d;
}
// by suit (black, red, black, red), then by rank; `order` lists ranks from high to low
const sort = (hand, order) => hand.sort((a, b) => ('SHCDRB'.indexOf(suit(a)) - 'SHCDRB'.indexOf(suit(b))) || (order ? order.indexOf(rank(a)) - order.indexOf(rank(b)) : value(a) - value(b)));
const byRank = (hand) => hand.sort((a, b) => value(a) - value(b) || (a < b ? -1 : 1));

const face = (c, more) => Object.assign({ label: label(c), red: 'HDR'.includes(suit(c)) }, more);
const back = (more) => Object.assign({ down: true, label: '' }, more);

// what the TV and the phones act out (public/anim.js)
function fx(s, ctx, who, step) { s.fxN = (s.fxN || 0) + 1; s.fx = { n: s.fxN, at: ctx.now(), who, steps: [step] }; }
function sfx(s, kind) { s.sfxN = (s.sfxN || 0) + 1; s.sfx = { n: s.sfxN, kind }; }
function log(s, text) { s.log.unshift(text); s.log.length = Math.min(s.log.length, 12); }

const setting = (s) => ({ t: 'seg', label: 'Cards', items: [[true, 'Real cards', 'we keep the turns and the score'], [false, 'On screen', 'hands on your phones']]
  .map(([v, l, sub]) => ({ label: l, sub, selected: !!s.real === v, act: { type: 'real', v } })) });
function set(s, m) { if (m.type !== 'real') return false; s.real = !!m.v; return true; }
const seg = (s, key, title, opts) => ({ t: 'seg', label: title, items: opts.map(([v, l, sub]) => ({ label: l, sub, selected: s[key] === v, act: { type: 'set', key, v } })) });

// two teams of two; partners sit opposite each other, so seats 0 and 2 play seats 1 and 3
const team = (s, p) => s.pids.indexOf(p) % 2;
const teamName = (s, t, ctx) => s.pids.filter((_, i) => i % 2 === t).map(p => ctx.name(p)).join(' & ');
function partners(s, ctx) {
  return [{ t: 'list', title: 'Partners sit opposite each other, in this order around the table', items: s.pids.map((p, i) => ({ text: ctx.name(p), color: TEAMS[i % 2].color, right: TEAMS[i % 2].label })) },
    { t: 'buttons', small: true, items: [{ label: '🔀 Change partners', cls: 'ghost', act: { type: 'mix' } }] }];
}
const mix = (s) => { const [a, b, c, d] = s.pids; s.pids = [a, c, d, b]; };

module.exports = { SUITS, SYM, SUIT_NAME, RANKS, TEAMS, rank, suit, label, value, deck, sort, byRank, face, back, fx, sfx, log, setting, set, seg, team, teamName, partners, mix };
