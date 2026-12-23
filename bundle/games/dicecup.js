// Dice Cup: just the dice, for any game you already know. Pick how many, and the dice go around the table.
const D = require('./dicekit');
const cur = (s) => s.pids[s.turn % s.pids.length];
const sum = (v) => v.reduce((a, b) => a + b, 0);
const setup = (s) => [D.setting(s),
  { t: 'seg', label: 'How many dice', items: [1, 2, 3, 4, 5, 6].map(v => ({ label: String(v), selected: s.n === v, act: { type: 'set', key: 'n', v } })) },
  { t: 'seg', label: 'Turn order', items: [['join', 'As you joined'], ['mix', 'Shuffled']].map(([v, label]) => ({ label, selected: s.order === v, act: { type: 'set', key: 'order', v } })) }];
function pass(s, ctx) {
  s.turn = (s.turn + 1) % s.pids.length; s.now = null; D.clear(s);
  s.fxN++; s.fx = { n: s.fxN, at: ctx.now(), who: cur(s), steps: [{ k: 'pass', n: s.n }] };
}

module.exports = {
  id: 'dicecup', mood: 'table', name: 'Dice Cup', tagline: 'Just the dice, for any game you know', min: 2, max: 14, time: '5–30 min',
  about: 'Lost the dice, or need more of them? Pick 1 to 6 dice and pass them around. Roll real ones or throw them on the TV, which keeps the turns and the totals.',
  okState: (s) => 'fxN' in s && !!s.tot,

  create(pids) { return { pids, phase: 'setup', real: true, n: 2, order: 'join', turn: 0, now: null, got: null, last: {}, tot: {}, fx: null, fxN: 0 }; },

  action(s, pid, m, ctx) {
    const host = ctx.isHost(pid);
    if (s.phase === 'setup') {
      if (!host) return;
      if (D.set(s, m)) return;
      if (m.type === 'set' && m.key === 'n' && [1, 2, 3, 4, 5, 6].includes(m.v)) s.n = m.v;
      if (m.type === 'set' && m.key === 'order' && ['join', 'mix'].includes(m.v)) s.order = m.v;
      if (m.type === 'begin') { if (s.order === 'mix') s.pids = ctx.shuffle(s.pids); s.phase = 'play'; s.turn = 0; s.now = null; D.clear(s); }
      return;
    }
    if (m.type === 'change') { if (host) { s.phase = 'setup'; s.now = null; } return; }
    if (m.type === 'zero') { if (host) { s.tot = {}; s.last = {}; s.now = null; } return; }
    if (pid !== cur(s) && pid !== 'tv') return `${ctx.name(cur(s))} has the dice`;
    const p = cur(s);
    if (m.type === 'unroll') { D.clear(s); return; }
    if (m.type === 'pass') { pass(s, ctx); return; }
    if (m.type === 'roll') {
      const r = D.read(s, p, m, s.n, ctx); if (!r) return;
      s.now = r.v; s.last[p] = r.v; s.tot[p] = (s.tot[p] || 0) + sum(r.v);
      if (r.thrown) { s.fxN++; s.fx = { n: s.fxN, at: ctx.now(), who: p, steps: [{ k: 'dice', v: r.v }] }; }
    }
  },

  remove(s, pid) {
    const i = s.pids.indexOf(pid); if (i < 0) return;
    if (i === s.turn) { s.now = null; D.clear(s); }
    s.pids = s.pids.filter(p => p !== pid); if (i < s.turn) s.turn--;
    s.turn = s.pids.length ? s.turn % s.pids.length : 0;
  },

  tv(s, ctx) {
    const title = 'Dice Cup';
    if (s.phase === 'setup') return { title, components: [{ t: 'big', label: title, text: '🎲 Whose roll is it?', sub: 'Real dice are more fun. No dice in the house? Throw them on the screen.' }, ...setup(s), { t: 'buttons', items: [{ label: 'Start', cls: 'primary', act: { type: 'begin' } }] }] };
    const p = cur(s), next = s.pids[(s.turn + 1) % s.pids.length];
    return { title, components: [
      { t: 'big', label: s.now ? 'Rolled by' : 'The dice are with', text: ctx.name(p), color: ctx.color(p), sub: s.now ? '' : s.real ? 'Roll, then tap it in on your phone' : 'Roll on your phone' },
      s.now ? { t: 'dice', big: true, values: s.now, label: s.n > 1 ? `= ${sum(s.now)}` : '' } : null,
      { t: 'list', title: 'Around the table', items: s.pids.map(q => ({ text: ctx.name(q), color: ctx.color(q), cls: q === p ? 'on' : '', sub: s.last[q] ? `Last: ${s.last[q].map(x => D.FACE[x]).join(' ')}` : 'No roll yet', right: `Total ${s.tot[q] || 0}` })) },
      { t: 'buttons', small: true, items: [{ label: `Pass to ${ctx.name(next)}`, cls: 'ghost', act: { type: 'pass' } }, { label: 'Totals to 0', cls: 'ghost', act: { type: 'zero' }, confirm: 'Set everyone’s total back to 0?' }, { label: 'Change the dice', cls: 'ghost', act: { type: 'change' } }] },
    ].filter(Boolean) };
  },

  phone(s, pid, ctx) {
    const title = 'Dice Cup', host = ctx.isHost(pid);
    if (s.phase === 'setup') return { title, components: [{ t: 'big', label: title, text: '🎲', sub: host ? 'Set it up here or on the TV' : 'Waiting for the VIP to start…' }].concat(host ? [...setup(s), { t: 'buttons', items: [{ label: 'Start', cls: 'primary', act: { type: 'begin' } }] }] : []) };
    const p = cur(s), next = s.pids[(s.turn + 1) % s.pids.length], mine = { t: 'p', cls: 'muted', text: `Your total: ${s.tot[pid] || 0}` };
    if (p !== pid) return { title, components: [{ t: 'big', cls: 'wait', text: `${ctx.name(p)} has the dice`, sub: next === pid ? 'You’re next' : '' }, s.now ? { t: 'dice', values: s.now, label: s.n > 1 ? `= ${sum(s.now)}` : '' } : null, mine].filter(Boolean) };
    if (!s.now) return { title: '🎲 Your turn', components: [{ t: 'big', cls: 'go', text: 'Your turn!', color: ctx.color(pid) }, ...D.ask(s, pid, s.n, s.n === 1 ? '🎲 Roll the die' : `🎲 Roll ${s.n} dice`), mine] };
    return { title: '🎲 Your turn', components: [{ t: 'dice', big: true, values: s.now, label: s.n > 1 ? `= ${sum(s.now)}` : '' },
      { t: 'buttons', stack: true, items: [{ label: `Pass to ${ctx.name(next)} →`, cls: 'primary huge', act: { type: 'pass' } }, s.real ? null : { label: '🎲 Roll again', act: { type: 'roll' } }].filter(Boolean) },
      ...(s.real ? D.ask(s, pid, s.n).map((c, i) => (i ? c : Object.assign({}, c, { text: 'Rolling again?' }))) : []), mine] };
  },
};
