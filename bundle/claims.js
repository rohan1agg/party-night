// Results people type in themselves (a real roll, a real card, a score) run on trust. The engine keeps the last
// one, with the game as it was just before, so others can protest and the VIP or the TV can correct or undo it.
// describe() says whether an action was such an entry: { who, text, and how it can be corrected }.
const D = require('./games/dicekit'), C = require('./games/cardkit');
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

// what the player had already tapped in, plus this last face → every die, or null while some are missing
function dice(n, roller) {
  return (b, s, m) => {
    const f = Number(m.face);
    if (!b.real || m.type !== 'roll' || m.face == null || !(Number.isInteger(f) && f >= 1 && f <= 6)) return null;
    const who = roller(b), v = (b.got && b.got.p === who ? b.got.v : []).concat(f), need = n(b);
    return v.length === need ? { who, text: `rolled ${v.length < 3 ? v.join(' and ') : v.join(', ')}`, dice: need } : null;
  };
}
const values = (m) => m.values || {};
const num = (name, label, value, more) => Object.assign({ type: 'number', name, label, value }, more);

const GAMES = {
  ludo: dice(() => 1, (b) => b.players[b.turn].pid),
  tycoon: dice(() => 2, (b) => b.order[b.turn]),
  settle: dice(() => 2, (b) => b.pids[b.turn]),
  dicecup: dice((b) => b.n, (b) => b.pids[b.turn % b.pids.length]),
  line(b, s, m, pid, ctx) {
    if (!b.real || m.type !== 'play') return null;
    const l = s.last; if (!l || l.pid !== pid) return null;
    const jack = /^J/.test(l.card);
    return { text: l.removed != null ? 'removed a chip with a one-eyed jack' : `played ${jack ? 'a two-eyed jack' : C.label(l.card)}` };
  },
  pegs(b, s, m) {
    if (!b.real || !['play', 'discard'].includes(m.type)) return null;
    return { text: m.type === 'discard' ? 'says they can’t move' : `played ${m.card === 'X' ? 'a joker' : /^(A|8)$/.test(m.card) ? `an ${m.card}` : `a ${m.card}`}` };
  },
  cardtable(b, s, m) {
    if (m.type !== 'score') return null;
    const n = Number(values(m).pts);
    return n ? { text: n < 0 ? `took off ${plural(-n, 'point')}` : `added ${plural(n, 'point')}`, form: { fields: [num('pts', 'The right points (or minus)', n)], act: { type: 'score' } } } : null;
  },
  chips(b, s, m, pid, ctx) {
    if (m.type === 'award' && b.hand) return { text: `gave the pot to ${b.hand.pick.map(p => ctx.name(p)).join(' and ')}` };
    if (m.type === 'bjpay') return { text: 'marked the results and paid out' };
    return null;
  },
};
const TYPES = ['roll', 'play', 'discard', 'score', 'award', 'bjpay'];
const applies = (id, m) => !!GAMES[id] && TYPES.includes(m.type);

// a copy of the game to go back to. Chip Bank's own undo list is long, so only its length is kept.
function copy(s) { const c = JSON.parse(JSON.stringify(Array.isArray(s.history) ? Object.assign({}, s, { history: s.history.length }) : s)); return c; }
// the game as it was. Counters that tell screens "this is new" never go back, and old moments aren't acted out again.
function back(before, now) {
  const s = JSON.parse(JSON.stringify(before));
  if (typeof s.history === 'number') s.history = (now.history || []).slice(0, s.history);
  for (const k of ['fxN', 'sfxN', 'sfxAt', 'rolls']) if (typeof now[k] === 'number') s[k] = Math.max(now[k], s[k] || 0);
  if ('fx' in s) s.fx = null; if ('sfx' in s) s.sfx = now.sfx || null; if ('got' in s) s.got = null;
  return s;
}
const describe = (id, before, s, m, pid, ctx) => { const c = GAMES[id](before, s, m, pid, ctx); return c && Object.assign({ who: pid }, c); };

module.exports = { GAMES, applies, copy, back, describe, FACE: D.FACE };
