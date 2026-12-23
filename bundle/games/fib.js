// Sike!: a bluffing game. Two kinds of rounds:
//  • Facts: a strange-but-true fact with a blank. Everyone writes a believable FAKE answer. All the fakes plus the
//    real answer appear; everyone votes for what they think is true. +2 for finding the truth, +1 for every
//    player your fake fooled.
//  • Friends: a prompt about someone in the room. Everyone writes an answer; everyone votes for their favourite.
//    +1 per vote.

const PACKS = require('../packs/index');
// the built-in facts, or one of the host's own packs, or everything together
const factsFor = (s) => {
  const mine = PACKS.mine('sike'), one = mine.find(p => p.id === s.pack);
  if (one) return one.items;
  return s.pack === 'builtin' ? PACKS.BUILTIN.sike.facts : PACKS.BUILTIN.sike.facts.concat(...mine.map(p => p.items));
};
const pickFresh = (ctx, list, used, key) => {
  let left = list.filter(x => !used.includes(key(x)));
  if (!left.length) { const keys = list.map(key); used.splice(0, used.length, ...used.filter(k => !keys.includes(k))); left = list; }
  const x = ctx.pick(left); used.push(key(x)); return x;
};

const WRITE_MS = 75000, VOTE_MS = 40000, REVEAL_MS = 0;
const norm = (x) => String(x || '').toLowerCase().replace(/[^a-z0-9]/g, '');

function newRound(s, ctx) {
  s.round++;
  const kind = s.mode === 'mix' ? (s.round % 2 ? 'fact' : 'friends') : s.mode;
  s.kind = kind;
  if (kind === 'fact') {
    const f = pickFresh(ctx, factsFor(s), s.usedFacts, x => x[0]);
    s.prompt = f[0]; s.truth = f[1]; s.about = null;
  } else {
    s.about = ctx.pick(s.pids);
    s.prompt = pickFresh(ctx, PACKS.BUILTIN.sike.friends, s.usedFacts, x => x); s.truth = null;
  }
  s.answers = {}; s.votes = {}; s.options = null;
  s.phase = 'write'; s.ends = ctx.now() + WRITE_MS;
}

function toVote(s, ctx) {
  const opts = Object.entries(s.answers).map(([p, text]) => ({ id: 'p:' + p, text, by: p }));
  if (s.kind === 'fact') opts.push({ id: 'truth', text: s.truth, by: null });
  s.options = ctx.shuffle(opts);
  s.phase = 'vote'; s.ends = ctx.now() + VOTE_MS;
}

function reveal(s) {
  s.gained = {}; s.pids.forEach(p => { s.gained[p] = 0; });
  Object.entries(s.votes).forEach(([voter, id]) => {
    if (id === 'truth') s.gained[voter] = (s.gained[voter] || 0) + 2;
    else { const by = id.slice(2); if (by !== voter && s.gained[by] !== undefined) s.gained[by] += 1; }
  });
  s.pids.forEach(p => { s.scores[p] = (s.scores[p] || 0) + (s.gained[p] || 0); });
  s.phase = 'reveal';
}

function promptText(s, ctx) { return s.kind === 'friends' ? s.prompt.replace('___', ctx.name(s.about)) : s.prompt; }

module.exports = {
  id: 'fib', mood: 'bluff', name: 'Sike!', tagline: 'Like Psych!: write fake answers, spot the real one', min: 3, max: 16, about: 'A strange question appears. Everyone writes a fake answer that sounds real, then tries to pick the true one. Fool friends for points.', time: '15–20 min',

  create(pids, ctx) {
    const scores = {}; pids.forEach(p => { scores[p] = 0; });
    return { pids, scores, mode: 'mix', pack: 'all', rounds: 8, round: 0, phase: 'setup', usedFacts: [], answers: {}, votes: {}, options: null, gained: {} };
  },
  remove(s, pid, ctx) {
    s.pids = s.pids.filter(p => p !== pid);
    delete s.answers[pid]; delete s.votes[pid];
    if (s.options) s.options = s.options.filter(o => o.by !== pid);
    Object.keys(s.votes).forEach(v => { if (s.votes[v] === 'p:' + pid) delete s.votes[v]; });
    if (s.about === pid && s.phase === 'write') s.about = ctx.pick(s.pids);
    this.tick(s, ctx);
  },

  action(s, pid, m, ctx) {
    const host = ctx.isHost(pid);
    if (s.phase === 'setup' || s.phase === 'over') {
      if (m.type === 'mode' && host && ['mix', 'fact', 'friends'].includes(m.value)) { s.mode = m.value; return; }
      if (m.type === 'pack' && host && (['all', 'builtin'].includes(m.id) || PACKS.mine('sike').some(p => p.id === m.id))) { s.pack = m.id; return; }
      if (m.type === 'rounds' && host && [5, 8, 12].includes(Number(m.value))) { s.rounds = Number(m.value); return; }
      if (m.type === 'begin' && host) { if (s.phase === 'over') { s.round = 0; s.pids.forEach(p => { s.scores[p] = 0; }); } newRound(s, ctx); return; }
      return;
    }
    if (m.type === 'answer' && s.phase === 'write') {
      if (pid === 'tv') return;
      const text = String(m.values && m.values.text || '').trim().slice(0, 60);
      if (!text) return 'Write something!';
      if (s.kind === 'fact' && norm(text) === norm(s.truth)) return 'Whoa, that’s the real answer! Write a fake one instead.';
      if (Object.entries(s.answers).some(([p, a]) => p !== pid && norm(a) === norm(text))) return 'Someone already wrote that. Try another.';
      s.answers[pid] = text;
      if (s.pids.every(p => s.answers[p])) toVote(s, ctx);
      return;
    }
    if (m.type === 'vote' && s.phase === 'vote') {
      if (pid === 'tv') return;
      const o = s.options.find(x => x.id === m.id);
      if (!o) return;
      if (o.by === pid) return 'You can’t vote for your own answer';
      s.votes[pid] = m.id;
      if (s.pids.every(p => s.votes[p] || !s.options.some(x => x.by !== p))) reveal(s);
      return;
    }
    if (m.type === 'skip' && host) { if (s.phase === 'write') toVote(s, ctx); else if (s.phase === 'vote') reveal(s); return; }
    if (m.type === 'next' && s.phase === 'reveal' && host) { if (s.round >= s.rounds) s.phase = 'over'; else newRound(s, ctx); }
  },

  tick(s, ctx) {
    const now = ctx.now();
    if (s.phase === 'write' && (now >= s.ends || (s.pids.length && s.pids.every(p => s.answers[p])))) toVote(s, ctx);
    else if (s.phase === 'vote' && now >= s.ends) reveal(s);
  },

  tv(s, ctx) {
    const board = { t: 'list', title: 'Scores', items: s.pids.slice().sort((a, b) => s.scores[b] - s.scores[a]).map(p => ({ text: ctx.name(p), color: ctx.color(p), right: s.scores[p], sub: s.phase === 'reveal' && s.gained[p] ? `+${s.gained[p]}` : '' })) };
    if (s.phase === 'setup' || s.phase === 'over') {
      const comps = [];
      if (s.phase === 'over') { const top = s.pids.slice().sort((a, b) => s.scores[b] - s.scores[a])[0]; comps.push({ t: 'big', label: 'Game over', text: `🏆 ${ctx.name(top)} is the Biggest Fibber`, color: ctx.color(top) }, board); }
      else comps.push({ t: 'big', label: 'Sike!', text: '🤥 Lie well. Spot the truth.', sub: 'Fact rounds: write a believable fake answer to a strange-but-true fact, then find the real one. Friend rounds: answer a prompt about someone here and vote for the best.' });
      comps.push({ t: 'card', children: [
        { t: 'seg', label: 'Rounds', items: [{ v: 'mix', l: '🔀 Mix' }, { v: 'fact', l: '🧠 Facts' }, { v: 'friends', l: '😂 Friends' }].map(o => ({ label: o.l, selected: s.mode === o.v, act: { type: 'mode', value: o.v } })) },
        PACKS.mine('sike').length ? { t: 'seg', label: 'Facts from', items: [['all', 'All'], ['builtin', 'Built-in']].concat(PACKS.mine('sike').map(p => [p.id, `⭐ ${p.name}`])).map(([id, label]) => ({ label, selected: s.pack === id, act: { type: 'pack', id } })) } : null,
        { t: 'seg', label: 'How many', items: [5, 8, 12].map(v => ({ label: String(v), selected: s.rounds === v, act: { type: 'rounds', value: v } })) },
      ] });
      comps.push({ t: 'buttons', items: [{ label: s.phase === 'over' ? 'Play again' : 'Start', cls: 'primary', act: { type: 'begin' } }] });
      return { title: 'Sike!', components: comps };
    }
    const head = { t: 'big', label: `Round ${s.round} of ${s.rounds} · ${s.kind === 'fact' ? 'Fact or fib?' : 'Friends'}`, text: promptText(s, ctx), color: s.kind === 'fact' ? '#ffcc33' : ctx.color(s.about) };
    if (s.phase === 'write') {
      return { title: 'Sike!', components: [head,
        { t: 'banner', cls: 'info', text: s.kind === 'fact' ? 'Write a FAKE answer that sounds true, to fool the others.' : 'Write your funniest answer.' },
        { t: 'timer', endsAt: s.ends },
        { t: 'players', items: s.pids.map(p => ({ name: ctx.name(p), color: ctx.color(p), cls: s.answers[p] ? 'done' : 'muted', badge: s.answers[p] ? '✓' : '' })) },
        { t: 'buttons', small: true, items: [{ label: 'Stop writing', cls: 'ghost', act: { type: 'skip' } }] }] };
    }
    if (s.phase === 'vote') {
      return { title: 'Sike!', components: [head,
        { t: 'banner', cls: 'info', text: s.kind === 'fact' ? 'Which one is TRUE? Vote on your phone.' : 'Vote for your favourite on your phone.' },
        { t: 'choice', cols: 2, items: s.options.map(o => ({ label: o.text })) },
        { t: 'timer', endsAt: s.ends },
        { t: 'buttons', small: true, items: [{ label: 'Reveal now', cls: 'ghost', act: { type: 'skip' } }] }] };
    }
    // reveal
    const votersFor = (id) => Object.entries(s.votes).filter(([, v]) => v === id).map(([p]) => ctx.name(p));
    return { title: 'Sike!', components: [head,
      { t: 'list', items: s.options.map(o => ({ text: o.text, color: o.by ? ctx.color(o.by) : '#4ade80', sub: (o.by ? `${s.kind === 'fact' ? 'fib by' : 'by'} ${ctx.name(o.by)}` : '✅ THE TRUTH') + (votersFor(o.id).length ? ` · picked by ${votersFor(o.id).join(', ')}` : ''), right: votersFor(o.id).length || '', cls: o.by ? '' : 'hl' })) },
      board,
      { t: 'buttons', items: [{ label: s.round >= s.rounds ? 'Final scores' : 'Next round', cls: 'primary', act: { type: 'next' } }] }] };
  },

  phone(s, pid, ctx) {
    if (s.phase === 'setup') return { title: 'Sike!', components: [{ t: 'big', text: '🤥 Sike!', sub: 'Get your poker face ready.' }].concat(ctx.isHost(pid) ? [{ t: 'buttons', items: [{ label: 'Start', cls: 'primary', act: { type: 'begin' } }] }] : []) };
    if (s.phase === 'over') return { title: 'Sike!', components: [{ t: 'big', label: 'Game over', text: `You scored ${s.scores[pid]}`, color: ctx.color(pid) }] };
    const head = { t: 'h', text: promptText(s, ctx), sub: s.kind === 'fact' ? 'Fact or fib?' : 'Friends round' };
    if (s.phase === 'write') {
      if (s.answers[pid]) return { title: 'Sike!', components: [head, { t: 'banner', cls: 'good', text: `You wrote: “${s.answers[pid]}”. Waiting for the others…` }, { t: 'timer', endsAt: s.ends }] };
      return { title: 'Write!', components: [head, { t: 'timer', endsAt: s.ends },
        { t: 'form', key: 'fib' + s.round, fields: [{ type: 'text', name: 'text', label: s.kind === 'fact' ? 'Your fake answer (make it believable)' : 'Your answer', max: 60, autofocus: true }], submit: { label: 'Submit', act: { type: 'answer' } } }] };
    }
    if (s.phase === 'vote') {
      const mineId = 'p:' + pid;
      return { title: 'Vote!', components: [head, { t: 'timer', endsAt: s.ends },
        { t: 'choice', items: s.options.filter(o => o.id !== mineId).map(o => ({ label: o.text, selected: s.votes[pid] === o.id, act: { type: 'vote', id: o.id } })) }] };
    }
    const fooled = Object.entries(s.votes).filter(([, v]) => v === 'p:' + pid).map(([p]) => ctx.name(p));
    return { title: 'Results', components: [head,
      { t: 'big', label: 'This round', text: `+${s.gained[pid] || 0}`, sub: (s.kind === 'fact' ? (s.votes[pid] === 'truth' ? 'You found the truth! ' : `The truth was “${s.truth}”. `) : '') + (fooled.length ? `${s.kind === 'fact' ? 'You fooled' : 'Votes from'} ${fooled.join(', ')}` : ''), color: ctx.color(pid) },
      { t: 'p', text: `Total: ${s.scores[pid]}`, cls: 'muted' }].concat(ctx.isHost(pid) ? [{ t: 'buttons', items: [{ label: 'Next', cls: 'primary', act: { type: 'next' } }] }] : []) };
  },
};
