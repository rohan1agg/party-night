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
  bluff(b, s, m) {
    if (!b.real) return null;
    if (m.type === 'was' && b.calling) return { text: m.ok ? 'says it was true' : 'says it was a bluff', alts: [{ label: m.ok ? 'It was a bluff' : 'It was true', acts: [{ type: 'was', ok: !m.ok }] }] };
    if (s.pile.length <= b.pile.length) return null;
    const g = s.pile[s.pile.length - 1], opening = !b.pile.length, who = g.p, max = Math.min(4 * b.decks, b.count[who]);
    return { text: `put down ${plural(g.n, 'card')}`, alts: Array.from({ length: max }, (_, i) => i + 1).filter(n => n !== g.n)
      .map(n => ({ label: String(n), acts: [{ type: 'many', n }].concat(opening ? [{ type: 'play', rank: g.rank || s.rank }] : []) })) };
  },
  tw28(b, s, m) {
    if (!b.real) return null;
    if (m.type === 'redeal') return { text: 'had no points and asked for a new deal' };
    if (m.type !== 'points' || b.phase !== 'play') return null;
    const n = Number(values(m).pts);
    return { text: `entered ${plural(n, 'point')}`, form: { fields: [num('pts', 'The right points (0–28)', n, { min: 0, max: 28 })], act: { type: 'points' } } };
  },
  seep(b, s, m, pid, ctx) {
    if (!b.real || m.type !== 'points' || b.phase !== 'play') return null;
    const v = values(m), n = (t) => C.teamName(b, t, ctx);
    return { text: `entered ${Number(v.pts)} card points for ${n(0)}${Number(v.s0) || Number(v.s1) ? `, and seeps of ${Number(v.s0)} and ${Number(v.s1)}` : ''}`,
      form: { fields: [num('pts', `Card points for ${n(0)}`, Number(v.pts), { min: 0, max: 100 }), num('s0', `Seep points: ${n(0)}`, Number(v.s0), { min: 0 }), num('s1', `Seep points: ${n(1)}`, Number(v.s1), { min: 0 })], act: { type: 'points' } } };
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
const TYPES = ['roll', 'play', 'many', 'was', 'redeal', 'points', 'score', 'award', 'bjpay'];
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
