// Letter Hunt: a grid of letters on the TV. Everyone swipes words on their phone: each word must trace a path
// of touching letters (sideways or diagonal, no tile twice). Words two people found cancel out.
// There's no dictionary (works offline): after each round, anyone can challenge a word and the group decides.

// Letters are drawn from a weighted bag (roughly English letter frequency, Q comes as "Qu"),
// re-drawn until the grid has a playable share of vowels.
const rule = require('../variants').of('letters');
const BAG = Object.entries({ E: 12, A: 9, I: 8, O: 8, N: 6, R: 6, T: 6, S: 5, L: 4, U: 4, D: 4, G: 3, H: 3, C: 3, M: 3, P: 2, B: 2, F: 2, Y: 2, W: 2, K: 1, V: 1, X: 1, J: 1, Z: 1, QU: 1 })
  .reduce((a, [l, n]) => a.concat(Array(n).fill(l)), []);
const VOWELS = new Set(['A', 'E', 'I', 'O', 'U']);
const SCORE = (n) => n <= 4 ? 1 : n === 5 ? 2 : n === 6 ? 3 : n === 7 ? 5 : 11;
const ROUND_SECS = [90, 120, 180];
const CHALLENGE_MS = 40000;

function makeGrid(ctx, size) {
  const n = size * size;
  for (let tries = 0; ; tries++) {
    const g = Array.from({ length: n }, () => ctx.pick(BAG));
    const v = g.filter(l => VOWELS.has(l) || l === 'QU').length;
    const counts = {}; g.forEach(l => { counts[l] = (counts[l] || 0) + 1; });
    if ((v >= n * 0.3 && v <= n * 0.5 && Math.max(...Object.values(counts)) <= 3) || tries > 200) return g;
  }
}

// the word a swipe spells, or null if it isn't a real path (letters touching, each tile used once)
function wordOf(grid, size, path) {
  if (!Array.isArray(path) || !path.length || path.length > grid.length || new Set(path).size !== path.length) return null;
  for (let k = 0; k < path.length; k++) {
    const i = path[k], j = path[k - 1];
    if (!Number.isInteger(i) || i < 0 || i >= grid.length) return null;
    if (k && Math.max(Math.abs(Math.floor(i / size) - Math.floor(j / size)), Math.abs(i % size - j % size)) !== 1) return null;
  }
  return path.map(i => grid[i]).join('').toLowerCase();
}
// can `word` be traced on the grid? (letters touching, each tile used once)
function onGrid(grid, size, word) {
  const W = word.toUpperCase();
  const used = new Array(grid.length).fill(false);
  function from(i, pos) {
    const t = grid[i];
    if (W.substr(pos, t.length) !== t) return false;
    const next = pos + t.length;
    if (next === W.length) return true;
    used[i] = true;
    const r = Math.floor(i / size), c = i % size;
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      if (!dr && !dc) continue;
      const rr = r + dr, cc = c + dc;
      if (rr < 0 || cc < 0 || rr >= size || cc >= size) continue;
      const j = rr * size + cc;
      if (!used[j] && from(j, next)) { used[i] = false; return true; }
    }
    used[i] = false;
    return false;
  }
  for (let i = 0; i < grid.length; i++) if (from(i, 0)) return true;
  return false;
}

function newRound(s, ctx) {
  s.round++;
  s.grid = makeGrid(ctx, s.size);
  s.words = {}; s.pids.forEach(p => { s.words[p] = []; });
  s.flags = {};          // word -> { pid: true }
  s.phase = 'play';
  s.ends = ctx.now() + s.secs * 1000;
  s.results = null;
}

function wordOwners(s) {
  const owners = {};
  s.pids.forEach(p => s.words[p].forEach(w => { (owners[w] = owners[w] || []).push(p); }));
  return owners;
}
function rejected(s, w, owners) {
  // thrown out when at least half of the players who didn't write it say it isn't a word
  const judges = s.pids.filter(p => !(owners[w] || []).includes(p));
  const no = Object.keys(s.flags[w] || {}).filter(p => judges.includes(p)).length;
  return judges.length > 0 && no * 2 >= judges.length && no > 0;
}
// words worth arguing about: the ones that would score
const contested = (s, owners, w) => owners[w].length === 1 || rule(s, 'shared') === 'all';
function score(s) {
  const owners = wordOwners(s);
  const res = {};
  s.pids.forEach(p => { res[p] = { pts: 0, words: [] }; });
  Object.entries(owners).forEach(([w, ps]) => {
    const out = rejected(s, w, owners), shared = ps.length > 1 && rule(s, 'shared') === 'none';
    ps.forEach(p => {
      const pts = out || shared ? 0 : SCORE(w.length);
      res[p].pts += pts;
      res[p].words.push({ w, pts, shared, out });
    });
  });
  s.pids.forEach(p => { res[p].words.sort((a, b) => b.pts - a.pts || a.w.localeCompare(b.w)); s.scores[p] = (s.scores[p] || 0) + res[p].pts; });
  s.results = res;
}

function gridComp(s, big) { return { t: 'lgrid', size: s.size, letters: s.grid, big }; }

module.exports = {
  id: 'letters', mood: 'words', name: 'Letter Hunt', tagline: 'Like Boggle: find words in the letter grid', min: 1, max: 16, about: 'A grid of letters fills the TV. Find as many words as you can before the timer runs out. Words nobody else found score extra.', time: '5–15 min',

  create(pids, ctx) {
    const scores = {}; pids.forEach(p => { scores[p] = 0; });
    return { pids, scores, round: 0, size: 4, secs: 120, phase: 'setup', grid: [], words: {}, flags: {}, results: null, ends: 0 };
  },
  remove(s, pid) { s.pids = s.pids.filter(p => p !== pid); delete s.words[pid]; },

  action(s, pid, m, ctx) {
    const host = ctx.isHost(pid);
    if (m.type === 'set' && host && (s.phase === 'setup' || s.phase === 'results')) {
      if (m.key === 'size' && [4, 5].includes(Number(m.value))) s.size = Number(m.value);
      if (m.key === 'secs' && ROUND_SECS.includes(Number(m.value))) s.secs = Number(m.value);
      return;
    }
    if (m.type === 'go' && host && (s.phase === 'setup' || s.phase === 'results')) { newRound(s, ctx); return; }
    if (m.type === 'path' && s.phase === 'play') {
      if (!s.words[pid]) return;
      const w = wordOf(s.grid, s.size, m.path);
      if (!w) return;
      if (w.length < rule(s, 'min')) return `Words need ${rule(s, 'min')}+ letters`;
      if (s.words[pid].includes(w)) return `You already have “${w}”`;
      s.words[pid].push(w);
      return;
    }
    if (m.type === 'unword' && s.phase === 'play' && s.words[pid]) { s.words[pid] = s.words[pid].filter(w => w !== m.w); return; }
    if (m.type === 'flag' && s.phase === 'challenge') {
      const owners = wordOwners(s);
      if (!owners[m.w] || owners[m.w].includes(pid)) return;
      const f = s.flags[m.w] = s.flags[m.w] || {};
      if (f[pid]) delete f[pid]; else f[pid] = true;
      return;
    }
    if (m.type === 'endchallenge' && s.phase === 'challenge' && host) { score(s); s.phase = 'results'; return; }
    if (m.type === 'endround' && s.phase === 'play' && host) { s.ends = ctx.now(); return; }
  },

  tick(s, ctx) {
    if (s.phase === 'play' && ctx.now() >= s.ends) { s.phase = 'challenge'; s.chEnds = ctx.now() + CHALLENGE_MS; }
    else if (s.phase === 'challenge' && ctx.now() >= s.chEnds) { score(s); s.phase = 'results'; }
  },

  tv(s, ctx) {
    const board = { t: 'list', title: 'Scores', items: s.pids.slice().sort((a, b) => s.scores[b] - s.scores[a]).map(p => ({ text: ctx.name(p), color: ctx.color(p), right: s.scores[p], sub: s.phase === 'play' ? `${s.words[p].length} words` : '' })) };
    const settings = { t: 'card', children: [
      { t: 'seg', label: 'Grid', items: [4, 5].map(v => ({ label: `${v} × ${v}`, selected: s.size === v, act: { type: 'set', key: 'size', value: v } })) },
      { t: 'seg', label: 'Round length', items: ROUND_SECS.map(v => ({ label: v < 120 ? `${v} sec` : `${v / 60} min`, selected: s.secs === v, act: { type: 'set', key: 'secs', value: v } })) },
    ] };
    if (s.phase === 'setup') {
      return { title: 'Letter Hunt', components: [
        { t: 'big', label: 'Letter Hunt', text: '🔤 Find words in the grid', sub: 'Swipe across letters on your phone. Letters must touch (diagonals count) and each tile is used once per word. 3+ letters. Words someone else also found don’t score, so go for unusual ones!' },
        settings,
        { t: 'buttons', items: [{ label: 'Start round 1', cls: 'primary', act: { type: 'go' } }] },
      ] };
    }
    if (s.phase === 'play') {
      return { title: 'Letter Hunt', components: [
        { t: 'row', children: [[gridComp(s, true)], [{ t: 'timer', label: `Round ${s.round}`, endsAt: s.ends, big: true }, board, { t: 'buttons', small: true, items: [{ label: 'End round now', cls: 'ghost', act: { type: 'endround' } }] }]] },
      ] };
    }
    const owners = wordOwners(s);
    if (s.phase === 'challenge') {
      const uniq = Object.keys(owners).filter(w => contested(s, owners, w)).sort((a, b) => b.length - a.length);
      return { title: 'Letter Hunt', components: [
        { t: 'big', label: 'Challenge time', text: 'Any fake words?', sub: 'Tap words you think aren’t real on your phone. If half the others agree, it’s out.' },
        { t: 'timer', endsAt: s.chEnds },
        { t: 'list', items: uniq.map(w => ({ text: w.toUpperCase(), color: ctx.color(owners[w][0]), sub: owners[w].map(p => ctx.name(p)).join(', '), right: rejected(s, w, owners) ? '❌ out' : `${SCORE(w.length)} pt` })) },
        { t: 'buttons', small: true, items: [{ label: 'Done challenging', cls: 'ghost', act: { type: 'endchallenge' } }] },
      ] };
    }
    // results
    const r = s.results;
    return { title: 'Letter Hunt', components: [
      { t: 'big', label: `Round ${s.round} results`, text: (() => { const best = s.pids.slice().sort((a, b) => r[b].pts - r[a].pts)[0]; return best ? `${ctx.name(best)} scored ${r[best].pts} this round` : ''; })(), sub: rule(s, 'shared') === 'all' ? 'Crossed out: voted fake.' : 'Crossed out: someone else found it too, or the group rejected it.' },
      { t: 'row', children: s.pids.map(p => [{ t: 'list', title: `${ctx.name(p)} · ${r[p].pts}`, items: r[p].words.slice(0, 14).map(x => ({ text: x.w.toUpperCase(), cls: x.pts ? '' : 'muted', sub: x.out ? 'rejected' : x.shared ? 'also found' : '', right: x.pts || '' })) }]) },
      board,
      gridComp(s, false),
      settings,
      { t: 'buttons', items: [{ label: `Start round ${s.round + 1}`, cls: 'primary', act: { type: 'go' } }] },
    ] };
  },

  phone(s, pid, ctx) {
    if (s.phase === 'setup') return { title: 'Letter Hunt', components: [{ t: 'big', text: '🔤 Letter Hunt', sub: 'Get ready to swipe. The grid shows on the TV and here.' }].concat(ctx.isHost(pid) ? [{ t: 'buttons', items: [{ label: 'Start round 1', cls: 'primary', act: { type: 'go' } }] }] : []) };
    if (s.phase === 'play') {
      const mine = s.words[pid] || [];
      return { title: 'Letter Hunt', components: [
        { t: 'timer', endsAt: s.ends },
        Object.assign(gridComp(s, false), { act: { type: 'path' }, min: rule(s, 'min') }),
        { t: 'p', text: `${mine.length} word${mine.length === 1 ? '' : 's'} · ${mine.reduce((a, w) => a + SCORE(w.length), 0)} pts${rule(s, 'shared') === 'none' ? ' if nobody else finds them' : ''}`, cls: 'muted' },
        { t: 'buttons', small: true, items: mine.slice().reverse().map(w => ({ label: `${w.toUpperCase()} ✕`, cls: 'ghost', act: { type: 'unword', w } })) },
      ] };
    }
    const owners = wordOwners(s);
    if (s.phase === 'challenge') {
      const theirs = Object.keys(owners).filter(w => contested(s, owners, w) && !owners[w].includes(pid)).sort();
      return { title: 'Challenge', components: [
        { t: 'h', text: 'Fake words?', sub: 'Tap any word you think isn’t real.' },
        { t: 'timer', endsAt: s.chEnds },
        theirs.length ? { t: 'choice', items: theirs.map(w => ({ label: w.toUpperCase(), sub: owners[w].map(p => ctx.name(p)).join(', '), selected: !!(s.flags[w] && s.flags[w][pid]), act: { type: 'flag', w } })) } : { t: 'p', text: 'No words from others to check.', cls: 'muted' },
      ] };
    }
    const r = s.results[pid];
    return { title: 'Results', components: [
      { t: 'big', label: 'This round', text: `${r ? r.pts : 0} points`, sub: `Total: ${s.scores[pid]}`, color: ctx.color(pid) },
      r ? { t: 'list', items: r.words.map(x => ({ text: x.w.toUpperCase(), sub: x.out ? 'rejected' : x.shared ? 'someone else found it too' : '', right: x.pts || '', cls: x.pts ? '' : 'muted' })) } : null,
    ].concat(ctx.isHost(pid) ? [{ t: 'buttons', items: [{ label: 'Next round', cls: 'primary', act: { type: 'go' } }] }] : []) };
  },
  onGrid, wordOf,
};
