// Word Spies: two teams, 25 words on the TV. Only the two clue-givers use phones: they see the
// secret key, send one-word clues, and tap the cards their team picks. Everyone else just talks.
const rule = require('../variants').of('words');
const PACKS = require('../packs/index');
// How a board is dealt. Clusters are 3 words from one theme (easy to link), doubles have two meanings
// (clever clues, nasty near-misses), and the rest are loners that are hard to tie to anything.
const LEVELS = {
  easy: { label: '🙂 Easy', sub: 'lots of links', clusters: 6, doubles: 3 },
  mixed: { label: '😏 Mixed', sub: 'a bit of both', clusters: 4, doubles: 6 },
  hard: { label: '🥵 Hard', sub: 'few links', clusters: 1, doubles: 11 },
};
function dealWords(s, ctx) {
  const B = PACKS.BUILTIN.words, out = [], L = LEVELS[s.level] || LEVELS.mixed, old = new Set(s.seen);
  const take = (list, n) => {                          // prefer words this group hasn't had tonight
    const pool = ctx.shuffle([...new Set(list)].filter(w => !out.includes(w)));
    out.push(...pool.filter(w => !old.has(w)).concat(pool.filter(w => old.has(w))).slice(0, n));
  };
  const own = PACKS.mine('words').find(p => p.id === s.pack);
  if (own) take(own.items, 25);
  else {
    ctx.shuffle(Object.keys(B.themes)).slice(0, L.clusters).forEach(k => take(B.themes[k], 3));
    take(B.double, L.doubles);
  }
  take(B.loners, 25 - out.length);
  s.seen = s.seen.concat(out).slice(-200);
  return ctx.shuffle(out);
}
function boardPicker(s) {
  const mine = PACKS.mine('words');
  return [
    mine.length ? { t: 'seg', label: 'Words', items: [{ label: 'Built-in', selected: !mine.some(p => p.id === s.pack), act: { type: 'pack', id: '' } }].concat(mine.map(p => ({ label: `⭐ ${p.name}`, selected: s.pack === p.id, act: { type: 'pack', id: p.id } }))) } : null,
    mine.some(p => p.id === s.pack) ? null : { t: 'seg', label: 'How hard are the words?', items: Object.entries(LEVELS).map(([id, l]) => ({ label: l.label, sub: l.sub, selected: s.level === id, act: { type: 'level', id } })) },
  ];
}

const TEAMS = {
  red: { label: 'Red', color: '#ff4757' },
  blue: { label: 'Blue', color: '#3ea6ff' },
};
const other = (t) => (t === 'red' ? 'blue' : 'red');

function newBoard(s, ctx) {
  const words = dealWords(s, ctx);
  const first = ctx.pick(['red', 'blue']);
  const key = [].concat(Array(9).fill(first), Array(8).fill(other(first)), Array(7).fill('neutral'), ['trap']);
  const shuffled = ctx.shuffle(key);
  s.cards = words.map((w, i) => ({ word: w, key: shuffled[i], revealed: false }));
  s.first = first;
  s.turn = first;
  s.stage = 'clue';
  s.clue = null;
  s.guessesLeft = 0;
  s.log = [];
  s.winner = null;
  s.winReason = null;
  s.paused = null;
  s.phase = 'play';
}

function left(s, team) { return s.cards.filter(c => c.key === team && !c.revealed).length; }
function giverOf(s, team) { return s.givers[team]; }
function teamOfGiver(s, pid) { return s.givers.red === pid ? 'red' : s.givers.blue === pid ? 'blue' : null; }
function log(s, text) { s.log.unshift(text); s.log = s.log.slice(0, 8); }

function endTurn(s) {
  s.turn = other(s.turn);
  s.stage = 'clue';
  s.clue = null;
  s.guessesLeft = 0;
}

function reveal(s, ctx, i) {
  const c = s.cards[i];
  if (!c || c.revealed) return 'That card is already revealed';
  c.revealed = true;
  const team = s.turn, T = TEAMS[team].label;
  if (c.key === 'trap') {
    s.winner = other(team); s.winReason = `${T} touched the trap card “${c.word}”!`; s.phase = 'over';
    log(s, `💀 ${T} picked “${c.word}”: the trap!`);
    return;
  }
  if (c.key === 'neutral') log(s, `${T} picked “${c.word}”: a bystander. Turn over.`);
  else log(s, `${T} picked “${c.word}”: ${c.key === team ? '✅ correct!' : `❌ ${TEAMS[c.key].label}’s card!`}`);
  for (const t of ['red', 'blue']) {
    if (left(s, t) === 0) { s.winner = t; s.winReason = `${TEAMS[t].label} found all their words!`; s.phase = 'over'; return; }
  }
  if (c.key !== team) return endTurn(s);
  s.guessesLeft--;
  if (s.guessesLeft <= 0) { log(s, `${T} used all their guesses.`); endTurn(s); }
}

function cardsFor(s, view, act) {
  // view: 'tv' (hidden key) or 'giver' (sees key) or 'over' (everything)
  return { t: 'cards', cols: 5, items: s.cards.map((c, i) => ({
    label: c.word,
    reveal: c.revealed ? c.key : null,
    key: view !== 'tv' ? c.key : null,
    act: act && !c.revealed ? { type: 'pick', i } : null,
    confirm: act && !c.revealed ? `Your team picks “${c.word.toUpperCase()}”?` : null,
  })) };
}

function scoreBar(s) {
  return { t: 'row', children: [
    [{ t: 'big', label: 'Red needs', text: String(left(s, 'red')), color: TEAMS.red.color }],
    [{ t: 'big', label: 'Blue needs', text: String(left(s, 'blue')), color: TEAMS.blue.color }],
  ] };
}

// the host's lists: tap a name to make them that team's clue-giver
function chooseGivers(s, ctx, cols) {
  return ['red', 'blue'].map(t => ({ t: 'choice', cols, title: `${TEAMS[t].label} clue-giver`, items: s.pids.map(p => ({
    label: ctx.name(p), color: TEAMS[t].color, selected: s.givers[t] === p,
    sub: s.givers[other(t)] === p ? `${TEAMS[other(t)].label}’s now: tap to switch` : undefined,
    act: { type: 'assign', team: t, p },
  })) }));
}

module.exports = {
  id: 'words', mood: 'words', name: 'Word Spies', tagline: 'Like Codenames: team word clues, only clue-givers need phones', min: 2, max: 16, about: 'Two teams, one grid of words. Clue-givers give one-word hints to steer their team to the right words while avoiding the trap.', time: '15–25 min',

  create(pids, ctx) {
    return { pids, givers: { red: null, blue: null }, phase: 'setup', level: 'mixed', pack: '', seen: [], cards: [], log: [], turn: null, stage: null, clue: null, guessesLeft: 0, winner: null, paused: null };
  },

  okState: (s) => Array.isArray(s.seen),

  action(s, pid, m, ctx) {
    const host = ctx.isHost(pid);
    if (s.phase === 'setup') {
      if (m.type === 'level' && host && Object.prototype.hasOwnProperty.call(LEVELS, m.id)) { s.level = m.id; return; }
      if (m.type === 'pack' && host && (m.id === '' || PACKS.mine('words').some(p => p.id === m.id))) { s.pack = m.id; return; }
      if (m.type === 'volunteer') {
        if (pid === 'tv') return;
        if (s.givers[m.team] && s.givers[m.team] !== pid) return `${ctx.name(s.givers[m.team])} is already ${TEAMS[m.team].label}’s clue-giver`;
        if (s.givers[other(m.team)] === pid) s.givers[other(m.team)] = null;
        s.givers[m.team] = pid; return;
      }
      if (m.type === 'unvolunteer') { for (const t of ['red', 'blue']) if (s.givers[t] === pid) s.givers[t] = null; return; }
      if (m.type === 'assign') {                        // the host chooses a team's clue-giver
        if (!host) return 'Only the VIP can choose clue-givers';
        if (!TEAMS[m.team] || !s.pids.includes(m.p)) return;
        if (s.givers[m.team] === m.p) { s.givers[m.team] = null; return; }   // tap again to undo
        if (s.givers[other(m.team)] === m.p) s.givers[other(m.team)] = null;
        s.givers[m.team] = m.p; return;
      }
      if (m.type === 'clear' && host) { s.givers = { red: null, blue: null }; return; }
      if (m.type === 'begin') {
        if (!s.givers.red || !s.givers.blue) return 'Each team needs a clue-giver first';
        newBoard(s, ctx); return;
      }
      return;
    }
    if (m.type === 'volunteer' && s.paused && m.team === s.paused) {
      if (pid === 'tv' || teamOfGiver(s, pid)) return 'You’re already a clue-giver';
      s.givers[m.team] = pid; s.paused = null;
      log(s, `${ctx.name(pid)} now gives ${TEAMS[m.team].label}’s clues`); return;
    }
    if (m.type === 'again') { if (s.phase !== 'over' && !host) return; newBoard(s, ctx); return; }
    if (m.type === 'swap') { if (!host) return; s.phase = 'setup'; s.givers = { red: null, blue: null }; return; }
    if (s.phase !== 'play') return;
    if (s.paused) return `${TEAMS[s.paused].label} needs a new clue-giver first`;

    const myTeam = pid === 'tv' ? null : teamOfGiver(s, pid);
    if (m.type === 'clue') {
      if (myTeam !== s.turn || s.stage !== 'clue') return 'It’s not your turn to give a clue';
      const word = String(m.values && m.values.word || '').trim();
      const num = String(m.values && m.values.num || '1');
      if (!word) return 'Type a one-word clue';
      if (/\s/.test(word)) return 'Clues are one word (hyphens are OK)';
      if (word.length > 24) return 'That clue is too long';
      const w = word.toLowerCase();
      if (s.cards.some(c => !c.revealed && (c.word === w || c.word.startsWith(w) || w.startsWith(c.word)))) return 'Your clue can’t be (part of) a word on the board';
      const n = num === '∞' ? 99 : Math.max(0, Math.min(9, parseInt(num, 10) || 0));
      s.clue = { word: word.toUpperCase(), num: num === '∞' ? '∞' : String(n) };
      s.guessesLeft = n === 0 || n === 99 ? 99 : rule(s, 'extra') === 'exact' ? n : n + 1;
      s.stage = 'guess';
      log(s, `${TEAMS[s.turn].label} clue: ${s.clue.word} · ${s.clue.num}`);
      return;
    }
    if (m.type === 'pick') {
      // the current team's clue-giver taps what their team decides (or the host clicks on the TV)
      if (s.stage !== 'guess') return 'Wait for the clue first';
      if (!(myTeam === s.turn || pid === 'tv')) return 'Only the current team’s clue-giver (or the TV) can tap cards';
      return reveal(s, ctx, Number(m.i));
    }
    if (m.type === 'pass') {
      if (s.stage !== 'guess') return;
      if (!(myTeam === s.turn || pid === 'tv')) return;
      log(s, `${TEAMS[s.turn].label} stopped guessing.`);
      endTurn(s);
    }
  },

  // a clue-giver left: their team needs a new one before play continues
  remove(s, pid, ctx) {
    s.pids = s.pids.filter(p => p !== pid);
    const team = teamOfGiver(s, pid);
    if (!team) return;
    s.givers[team] = null;
    if (s.phase === 'play') { s.paused = team; log(s, `${ctx.name(pid)} left: ${TEAMS[team].label} needs a new clue-giver`); }
  },

  tv(s, ctx) {
    if (s.phase === 'setup') {
      const g = (t) => s.givers[t] ? ctx.name(s.givers[t]) : 'nobody yet';
      return { title: 'Word Spies', components: [
        { t: 'big', label: 'Word Spies', text: '🕵️ Split into two teams', sub: 'Each team picks one clue-giver, who gives one-word clues to lead their team to their secret words. Only clue-givers need their phones; everyone else just talks.' },
        { t: 'row', children: [
          [{ t: 'big', label: 'Red clue-giver', text: g('red'), color: TEAMS.red.color }],
          [{ t: 'big', label: 'Blue clue-giver', text: g('blue'), color: TEAMS.blue.color }],
        ] },
        ...chooseGivers(s, ctx, 4),
        { t: 'card', children: boardPicker(s) },
        { t: 'buttons', items: [
          { label: !s.givers.red || !s.givers.blue ? 'Choose both clue-givers first' : 'Start', cls: 'primary', disabled: !s.givers.red || !s.givers.blue, act: { type: 'begin' } },
        ] },
        { t: 'p', text: 'Click a name above, or clue-givers can tap “I’ll give Red’s clues” or “Blue’s” on their phone.', cls: 'muted' },
      ] };
    }
    const T = TEAMS[s.turn];
    if (s.phase === 'play' && s.paused) {
      return { title: 'Word Spies', components: [
        { t: 'big', label: 'Paused', text: `${TEAMS[s.paused].label} needs a new clue-giver`, sub: `Someone from ${TEAMS[s.paused].label} team: tap “I’ll give the clues” on your phone.`, color: TEAMS[s.paused].color },
        cardsFor(s, 'tv', false),
      ] };
    }
    if (s.phase === 'over') {
      return { title: 'Word Spies', components: [
        { t: 'big', label: 'Game over', text: `🏆 ${TEAMS[s.winner].label} wins!`, sub: s.winReason, color: TEAMS[s.winner].color },
        cardsFor(s, 'over', false),
        { t: 'buttons', items: [{ label: 'New board', cls: 'primary', act: { type: 'again' } }, { label: 'Change clue-givers', act: { type: 'swap' } }] },
      ] };
    }
    const status = s.stage === 'clue'
      ? { t: 'big', label: `${T.label}’s turn`, text: `Waiting for ${ctx.name(giverOf(s, s.turn))}’s clue…`, color: T.color }
      : { t: 'big', label: `${T.label}’s clue`, text: `${s.clue.word} · ${s.clue.num}`, sub: `${T.label} team: discuss, then tell ${ctx.name(giverOf(s, s.turn))} which word. ${s.guessesLeft >= 99 ? 'Unlimited guesses.' : `${s.guessesLeft} guess${s.guessesLeft === 1 ? '' : 'es'} left.`}`, color: T.color };
    return { title: 'Word Spies', components: [
      { t: 'row', children: [[status],
        [{ t: 'big', label: 'Red needs', text: String(left(s, 'red')), color: TEAMS.red.color }],
        [{ t: 'big', label: 'Blue needs', text: String(left(s, 'blue')), color: TEAMS.blue.color }]] },
      cardsFor(s, 'tv', s.stage === 'guess'),
      s.stage === 'guess' ? { t: 'buttons', small: true, items: [{ label: `End ${T.label}’s turn`, cls: 'ghost', act: { type: 'pass' } }] } : null,
      s.log.length ? { t: 'list', items: s.log.slice(0, 4).map(x => ({ text: x })) } : null,
    ] };
  },

  phone(s, pid, ctx) {
    if (s.phase === 'setup') {
      const mine = teamOfGiver(s, pid);
      return { title: 'Word Spies', components: [
        { t: 'h', text: 'Clue-givers needed', sub: 'One per team. Everyone else can put their phone down and just talk.' },
        { t: 'choice', items: ['red', 'blue'].map(t => ({
          label: `I’ll give ${TEAMS[t].label}’s clues`, sub: s.givers[t] ? (s.givers[t] === pid ? 'That’s you' : `Taken by ${ctx.name(s.givers[t])}`) : 'Open',
          color: TEAMS[t].color, selected: s.givers[t] === pid, disabled: !!s.givers[t] && s.givers[t] !== pid, act: { type: 'volunteer', team: t },
        })) },
        mine ? { t: 'buttons', small: true, items: [{ label: 'Never mind, I’ll guess instead', cls: 'ghost', act: { type: 'unvolunteer' } }] } : null,
        ...(ctx.isHost(pid) ? [{ t: 'h', text: 'Or choose them (VIP)', sub: 'Tap a name to make them that team’s clue-giver.' }].concat(chooseGivers(s, ctx, 2), boardPicker(s)) : []),
        s.givers.red && s.givers.blue ? { t: 'buttons', items: [{ label: 'Start', cls: 'primary', act: { type: 'begin' } }] } : null,
      ] };
    }
    const team = teamOfGiver(s, pid);
    if (s.phase === 'play' && s.paused && !team) {
      return { title: 'Word Spies', components: [
        { t: 'big', label: 'New clue-giver needed', text: `Are you on ${TEAMS[s.paused].label}?`, sub: 'Then you can take over giving the clues.', color: TEAMS[s.paused].color },
        { t: 'buttons', items: [{ label: `I’ll give ${TEAMS[s.paused].label}’s clues`, cls: 'primary', act: { type: 'volunteer', team: s.paused } }] },
      ] };
    }
    if (!team) {
      // regular players don't need their phone in this game
      return { title: 'Word Spies', components: [
        { t: 'big', label: 'Word Spies', text: '📺 Look at the TV', sub: 'Talk with your team and tell your clue-giver which word to pick. You don’t need your phone for this one.', color: s.turn ? TEAMS[s.turn].color : undefined },
      ] };
    }
    const T = TEAMS[team];
    const header = { t: 'big', label: `You give ${T.label}’s clues`, text: `${left(s, team)} to find`, sub: 'Coloured borders show the secret key. Don’t let anyone see your screen!', color: T.color };
    if (s.phase === 'over') {
      return { title: 'Game over', components: [
        { t: 'big', label: 'Game over', text: s.winner === team ? 'Your team wins! 🏆' : `${TEAMS[s.winner].label} wins`, sub: s.winReason, color: TEAMS[s.winner].color },
        { t: 'buttons', items: [{ label: 'New board', cls: 'primary', act: { type: 'again' } }] },
      ] };
    }
    const myTurn = s.turn === team;
    const comps = [header];
    if (myTurn && s.stage === 'clue') {
      comps.push({ t: 'form', key: 'clue' + s.log.length, fields: [
        { type: 'text', name: 'word', label: 'Your one-word clue', placeholder: 'e.g. OCEAN', max: 24, autofocus: true },
        { type: 'select', name: 'num', label: 'How many words it points to', items: ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '∞'].map(v => ({ value: v, label: v })) },
      ], submit: { label: 'Send clue to the TV', act: { type: 'clue' } } });
    } else if (myTurn && s.stage === 'guess') {
      comps.push({ t: 'banner', text: `Clue: ${s.clue.word} · ${s.clue.num}. Tap the card your team picks.`, cls: 'info' });
      comps.push({ t: 'buttons', items: [{ label: 'Team stops guessing', act: { type: 'pass' } }] });
    } else {
      comps.push({ t: 'banner', text: s.stage === 'clue' ? `${TEAMS[s.turn].label} is thinking of a clue…` : `${TEAMS[s.turn].label} is guessing: ${s.clue.word} · ${s.clue.num}` });
    }
    comps.push(cardsFor(s, 'giver', myTurn && s.stage === 'guess'));
    return { title: myTurn ? 'Your turn!' : 'Word Spies', components: comps };
  },
};
