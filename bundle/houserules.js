// House rules: every game opens with the choices made last time on this device.
// For each game: the settings worth keeping, each as the actions that would set it again. They are replayed
// through the game's own checks, so a choice that no longer fits (fewer players, a deleted pack) is just skipped.
// Who plays which part (clue-givers, partners) isn't a rule, so it isn't kept.
const one = (type, field, value) => [{ type, [field]: value }];
const real = (s) => ({ real: one('real', 'v', s.real) });
const edition = (s) => ({ edition: one('edition', 'v', s.edition) });
const set = (from, keys, field = 'v') => Object.fromEntries(keys.map(k => [k, [{ type: 'set', key: k, [field]: from[k] }]]));

const V = require('./variants');

const RULES = {
  mafia: (s) => ({ ...edition(s), ...set(s.set, ['mafia', 'doctor', 'detective', 'voice', 'reveal', 'day']) }),
  potato: (s) => ({ drinks: one('drinks', 'v', !!s.drinks), cats: one('cat', 'id', 'mix').concat(s.cats.map(id => ({ type: 'cat', id }))) }),
  spy: (s) => ({ drinks: s.drinks ? [{ type: 'drinks' }] : [] }),
  agenda: (s) => ({ minutes: one('minutes', 'v', s.minutes) }),
  tycoon: (s) => ({ ...real(s), ...edition(s), city: one('city', 'id', s.city) }),
  chips: (s) => ({ mode: [{ type: 'set', key: 'mode', value: s.mode }], ...set(s.settings, ['start', 'bb', 'boot', 'minbet', 'bank'], 'value') }),
  words: (s) => ({ level: one('level', 'id', s.level), pack: one('pack', 'id', s.pack) }),
  sips: (s) => set(s, ['simple', 'intensity', 'limit', 'every'], 'value'),
  letters: (s) => set(s, ['level', 'size', 'secs'], 'value'),
  line: (s) => ({ ...real(s), teams: one('teams', 'value', s.teams), secs: one('secs', 'value', s.secs) }),
  fib: (s) => ({ mode: one('mode', 'value', s.mode), pack: one('pack', 'id', s.pack), rounds: one('rounds', 'value', s.rounds) }),
  ludo: (s) => ({ ...real(s), ...edition(s), ...set(s.settings, ['tokens', 'exit', 'end']) }),
  pegs: (s) => ({ ...real(s), ...set(s, ['pegs']) }),
  swing: (s) => set(s, ['rounds']),
  tide: (s) => set(s, ['rounds']),
  summit: (s) => set(s, ['rounds']),
  choke: (s) => set(s, ['rounds', 'clock']),
  fight: (s) => set(s, ['rounds', 'clock', 'target', 'bot', 'skill', 'place']),
  fire: (s) => set(s, ['mode', 'target', 'size', 'mins', 'bots', 'skill', 'map']),
  heist: (s) => set(s, ['extra', 'ghost']),
  settle: (s) => ({ ...real(s), edition: one('edition', 'v', s.edition), target: one('target', 'v', s.target) }),
  bluff: (s) => set(s, ['decks']),
  mahjong: (s) => set(s, ['length', 'hints']),
  tw28: (s) => set(s, ['target']),
  seep: (s) => set(s, ['target']),
  cardtable: (s) => ({ ...real(s), ...set(s, ['decks', 'jokers', 'deal', 'up', 'open', 'turns']) }),
  dicecup: (s) => ({ ...real(s), ...set(s, ['n', 'order']) }),
};
// the actions that change a setting; anything else (starting over, undo) is not somebody choosing a rule
const TYPES = ['set', 'real', 'cat', 'drinks', 'minutes', 'city', 'edition', 'level', 'pack', 'teams', 'secs', 'mode', 'rounds', 'target', 'rule'];

const read = (id, s, now) => Object.assign(RULES[id] ? RULES[id](s, now) : {}, V.kept(id, s));
const act = (G, s, m, ctx) => V.act(G.id, s, m, true, inSetup(s)) || G.action(s, 'tv', m, ctx);
const inSetup = (s) => s.phase === 'setup' || s.phase === 'intro';
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// what this action changed: the kept rules with the new choices added, or null when it changed no setting
function learn(id, before, s, kept) {
  const after = read(id, s), keys = Object.keys(after).filter(k => !same(before[k], after[k]));
  if (!keys.length) return null;
  return Object.assign({}, kept, ...keys.map(k => ({ [k]: after[k] })));
}
// play the kept choices back → true if the game now differs from the usual setup
function apply(G, s, kept, ctx) {
  const before = read(G.id, s);
  for (const k of Object.keys(before)) {
    for (const m of Array.isArray(kept[k]) ? kept[k] : []) {
      if (!m || !TYPES.includes(m.type)) continue;
      if (G.id === 'line' && m.type === 'teams' && m.value > s.pids.length) continue;
      try { act(G, s, m, ctx); } catch (e) { /* from an older version: keep the usual */ }
    }
  }
  return !same(before, read(G.id, s));
}
// back to the usual rules, without touching anything else already set up
function reset(G, s, ctx) {
  const usual = read(G.id, G.create(s.pids.slice(), ctx), s);
  for (const list of Object.values(usual)) for (const m of list) act(G, s, m, ctx);
}

module.exports = { RULES, TYPES, read, learn, apply, reset, inSetup };
