// Spy Hunt: everyone knows the secret location except the spy.
const LOCATIONS = [
  'Beach', 'Hospital', 'Space Station', 'Pirate Ship', 'School', 'Circus', 'Bank', 'Submarine',
  'Movie Studio', 'Restaurant', 'Airplane', 'Train', 'Hotel', 'Police Station', 'Supermarket',
  'Theatre', 'Zoo', 'Museum', 'Farm', 'Ski Resort', 'Wedding', 'Amusement Park', 'Library',
  'Army Base', 'Spa', 'Cruise Ship', 'Haunted House', 'Football Stadium', 'Bakery', 'Desert Island',
];
const VOTE_MS = 25000;

function roundMs(n) { return (n <= 4 ? 6 : n <= 7 ? 8 : 10) * 60 * 1000; }

function newRound(s, ctx) {
  s.round++;
  s.spy = ctx.pick(s.pids);
  s.location = ctx.pick(LOCATIONS);
  s.first = ctx.pick(s.pids);
  s.phase = 'play';
  s.ends = ctx.now() + roundMs(s.pids.length);
  s.accusation = null;
  s.usedAccuse = {};
  s.finalVotes = {};
  s.result = null;
  s.caughtBy = null;
  s.sips = [];
}

// optional drinking rules (toggle on the TV): who sips at the end of a round, and why
function sip(s, who, n, why) { if (s.drinks) who.forEach(p => s.sips.push({ p, n, why })); }

function finish(s, ctx, spyWon, text, how) {
  s.phase = 'result';
  const others = s.pids.filter(p => p !== s.spy);
  if (spyWon && how === 'guess') sip(s, others, 2, 'the spy named the location');
  else if (spyWon) sip(s, others, 1, 'the spy got away');
  else sip(s, [s.spy], 3, 'caught spy');
  const spyName = ctx.name(s.spy);
  if (spyWon) s.scores[s.spy] += how === 'guess' ? 4 : 2;
  else s.pids.forEach(p => { if (p !== s.spy) s.scores[p] += 1 + (p === s.caughtBy ? 1 : 0); });
  s.result = { spyWon, text, sub: `The spy was ${spyName}. The location was ${s.location}.` };
}

function catchSpy(s, ctx) {
  // spy gets one last chance to name the location
  s.phase = 'lastchance';
  s.ends2 = ctx.now() + 30000;
}

function resolveFinal(s, ctx) {
  const tally = {};
  Object.values(s.finalVotes).forEach(v => { tally[v] = (tally[v] || 0) + 1; });
  const max = Math.max(0, ...Object.values(tally));
  const top = Object.keys(tally).filter(k => tally[k] === max);
  if (top.length === 1 && top[0] === s.spy) { catchSpy(s, ctx); return; }
  const who = top.length === 1 ? ctx.name(top[0]) : null;
  finish(s, ctx, true, who ? `The group accused ${who}: wrong person! The spy escapes.` : 'The vote was split. The spy escapes!');
}

function resolveAccusation(s, ctx) {
  const a = s.accusation;
  const voters = s.pids.filter(p => p !== a.target);
  const yes = voters.every(p => a.votes[p] === true);
  if (!yes) { sip(s, [a.by], 1, 'accusation fell flat'); s.phase = s.ends <= ctx.now() ? 'final' : 'play'; if (s.phase === 'final') s.finalEnds = ctx.now() + VOTE_MS; s.lastFail = `Not everyone agreed that ${ctx.name(a.target)} is the spy. Keep asking!`; s.accusation = null; return; }
  if (a.target === s.spy) { s.caughtBy = a.by; catchSpy(s, ctx); }
  else { sip(s, [a.by], 2, `accused innocent ${ctx.name(a.target)}`); finish(s, ctx, true, `Everyone accused ${ctx.name(a.target)}… but they were innocent! The spy wins.`); }
  s.accusation = null;
}

function sipTotals(s) { const t = {}; (s.sips || []).forEach(x => { t[x.p] = (t[x.p] || 0) + x.n; }); return t; }
function sipBanner(s, ctx) {
  if (!s.drinks) return null;
  const t = sipTotals(s);
  if (!Object.keys(t).length) return { t: 'banner', cls: 'info', text: '🍻 Nobody drinks this round.' };
  return { t: 'banner', cls: 'warn', text: '🍻 Drink up: ' + Object.entries(t).map(([p, n]) => `${ctx.name(p)} ${n} sip${n > 1 ? 's' : ''}`).join(' · ') };
}
const drinkToggle = (s) => ({ label: s.drinks ? '🍻 Drinking rules: on' : '🍻 Drinking rules: off', cls: 'ghost', act: { type: 'drinks' } });
const DRINK_RULES = 'Wrong accusation: accuser sips. Spy escapes: everyone else sips. Spy names the place: everyone else 2. Spy caught: spy 3. Water works too.';

module.exports = {
  id: 'spy', mood: 'bluff', name: 'Spy Hunt', tagline: 'Like Spyfall: who doesn’t know where we are?', min: 3, max: 12, about: 'Everyone sees the same secret place, except the spy. Take turns asking questions. Find the spy before they work out where you are.', time: '10–15 min',
  LOCATIONS,

  create(pids, ctx) {
    const scores = {};
    pids.forEach(p => { scores[p] = 0; });
    const s = { pids, scores, round: 0 };
    newRound(s, ctx);
    return s;
  },

  action(s, pid, m, ctx) {
    if (m.type === 'next' && s.phase === 'result') { newRound(s, ctx); return; }
    if (m.type === 'drinks') { if (!ctx.isHost(pid)) return 'Only the TV or VIP can change this'; s.drinks = !s.drinks; return; }
    if (pid === 'tv') return;
    if (m.type === 'guess' && pid === s.spy && (s.phase === 'play' || s.phase === 'lastchance')) {
      const right = m.location === s.location;
      const caught = s.phase === 'lastchance';
      if (right) finish(s, ctx, true, caught ? `Caught, but the spy named the location: ${m.location}! Spy wins.` : `The spy revealed themself and guessed ${m.location}: correct!`, 'guess');
      else finish(s, ctx, false, caught ? `The spy was caught and guessed ${m.location}: wrong! Everyone else wins.` : `The spy guessed ${m.location}: wrong! Everyone else wins.`);
      return;
    }
    if (m.type === 'accuse' && s.phase === 'play') {
      if (s.usedAccuse[pid]) return 'You already used your accusation this round';
      if (m.target === pid || !s.pids.includes(m.target)) return 'Pick someone else';
      s.usedAccuse[pid] = true;
      s.accusation = { by: pid, target: m.target, votes: { [pid]: true }, ends: ctx.now() + VOTE_MS };
      s.phase = 'accuse';
      s.lastFail = null;
      return;
    }
    if (m.type === 'vote' && s.phase === 'accuse') {
      if (pid === s.accusation.target) return 'You can’t vote on yourself';
      s.accusation.votes[pid] = !!m.yes;
      if (m.yes === false || s.pids.filter(p => p !== s.accusation.target).every(p => s.accusation.votes[p] !== undefined)) resolveAccusation(s, ctx);
      return;
    }
    if (m.type === 'final' && s.phase === 'final') {
      if (m.target === pid) return 'You can’t vote for yourself';
      s.finalVotes[pid] = m.target;
      if (s.pids.every(p => s.finalVotes[p])) resolveFinal(s, ctx);
    }
  },

  remove(s, pid, ctx) {
    if (s.pids.length <= 3) return 'Spy Hunt needs at least 3 players. End the game instead, or wait for them to rescan.';
    s.pids = s.pids.filter(p => p !== pid);
    delete s.finalVotes[pid];
    Object.keys(s.finalVotes).forEach(v => { if (s.finalVotes[v] === pid) delete s.finalVotes[v]; });
    if (s.phase === 'result') return;
    if (pid === s.spy) { newRound(s, ctx); s.lastFail = `${ctx.name(pid)} left, and they were the spy! New round with a new spy.`; return; }
    if (s.first === pid) s.first = s.pids[0];
    if (s.phase === 'accuse') {
      const a = s.accusation;
      if (a.target === pid || a.by === pid) { s.accusation = null; s.phase = 'play'; return; }
      delete a.votes[pid];
      if (s.pids.filter(p => p !== a.target).every(p => a.votes[p] !== undefined)) resolveAccusation(s, ctx);
    } else if (s.phase === 'final' && s.pids.every(p => s.finalVotes[p])) resolveFinal(s, ctx);
  },

  tick(s, ctx) {
    const now = ctx.now();
    if (s.phase === 'play' && now >= s.ends) { s.phase = 'final'; s.finalEnds = now + VOTE_MS * 2; }
    else if (s.phase === 'accuse' && now >= s.accusation.ends) resolveAccusation(s, ctx);
    else if (s.phase === 'final' && now >= s.finalEnds) resolveFinal(s, ctx);
    else if (s.phase === 'lastchance' && now >= s.ends2) finish(s, ctx, false, 'The spy was caught and ran out of time to guess. Everyone else wins!');
  },

  tv(s, ctx) {
    const scores = { t: 'list', title: 'Scores', items: s.pids.slice().sort((a, b) => s.scores[b] - s.scores[a]).map(p => ({ text: ctx.name(p), color: ctx.color(p), right: s.scores[p] })) };
    const grid = (hl) => ({ t: 'grid', items: LOCATIONS, highlight: hl });
    if (s.phase === 'play') {
      return { title: 'Spy Hunt', components: [
        { t: 'row', children: [
          [{ t: 'big', label: `Round ${s.round}`, text: `${ctx.name(s.first)} asks first`, sub: 'Take turns asking anyone a question about the place. Answer so others trust you, without giving it away to the spy.', color: ctx.color(s.first) }],
          [{ t: 'timer', label: 'Time left', endsAt: s.ends, big: true }, s.lastFail ? { t: 'banner', text: s.lastFail, cls: 'warn' } : null, scores],
        ] },
        { t: 'p', text: 'Possible locations', cls: 'muted' },
        grid(),
        s.drinks ? { t: 'p', text: '🍻 ' + DRINK_RULES, cls: 'muted' } : null,
        { t: 'buttons', small: true, items: [drinkToggle(s)] },
      ] };
    }
    if (s.phase === 'accuse') {
      const a = s.accusation;
      const voters = s.pids.filter(p => p !== a.target);
      return { title: 'Accusation!', theme: 'danger', components: [
        { t: 'big', label: 'Accusation', text: `${ctx.name(a.by)} accuses ${ctx.name(a.target)}!`, sub: 'Everyone else must agree for it to count. One “no” and the game goes on.', color: '#ff5d5d' },
        { t: 'timer', label: 'Vote ends in', endsAt: a.ends },
        { t: 'players', items: voters.map(p => ({ name: ctx.name(p), color: ctx.color(p), cls: a.votes[p] !== undefined ? 'done' : 'muted', badge: a.votes[p] !== undefined ? '✓' : '' })) },
      ] };
    }
    if (s.phase === 'final') {
      return { title: 'Time’s up!', theme: 'danger', components: [
        { t: 'big', label: 'Time’s up', text: 'Final vote: who is the spy?', sub: 'Vote on your phones. Most votes is accused. A tie lets the spy escape.' },
        { t: 'timer', endsAt: s.finalEnds },
        { t: 'players', items: s.pids.map(p => ({ name: ctx.name(p), color: ctx.color(p), cls: s.finalVotes[p] ? 'done' : 'muted', badge: s.finalVotes[p] ? '✓' : '' })) },
      ] };
    }
    if (s.phase === 'lastchance') {
      return { title: 'Spy caught!', components: [
        { t: 'big', label: 'Caught!', text: `${ctx.name(s.spy)} is the spy!`, sub: 'But they get one last chance: if they guess the location, they still win.', color: '#ffcc33' },
        { t: 'timer', endsAt: s.ends2 },
      ] };
    }
    return { title: 'Spy Hunt', components: [
      { t: 'big', label: s.result.spyWon ? 'The spy wins' : 'Everyone else wins', text: s.result.text, sub: s.result.sub, color: s.result.spyWon ? '#ff5d5d' : '#4ade80' },
      sipBanner(s, ctx),
      { t: 'row', children: [[scores], [{ t: 'buttons', items: [{ label: 'Next round', cls: 'primary', act: { type: 'next' } }, drinkToggle(s)] }]] },
      grid(s.location),
    ] };
  },

  phone(s, pid, ctx) {
    const isSpy = pid === s.spy;
    const secret = isSpy
      ? { t: 'big', label: 'Your secret', text: '🕵️ You are the SPY', sub: 'Figure out the location from the questions. You can guess any time, but only once.', color: '#ff5d5d' }
      : { t: 'big', label: 'The location is', text: s.location, sub: 'One player is a spy who doesn’t know this. Find them!', color: '#4ade80' };
    const others = s.pids.filter(p => p !== pid);
    const grid = { t: 'grid', items: LOCATIONS, toggle: true, key: `spy${s.round}`, hint: 'Tap to cross out places (only you see this)' };
    if (s.phase === 'play') {
      const comps = [secret];
      if (isSpy) {
        comps.push({ t: 'choice', title: 'Guess the location (ends the round!)', items: LOCATIONS.map(l => ({ label: l, act: { type: 'guess', location: l }, confirm: `Guess “${l}”? This ends the round.` })) });
      } else {
        comps.push(grid);
      }
      comps.push(s.usedAccuse[pid]
        ? { t: 'p', text: 'You used your accusation this round.', cls: 'muted' }
        : { t: 'choice', title: 'Accuse someone of being the spy (once per round)', items: others.map(p => ({ label: ctx.name(p), color: ctx.color(p), act: { type: 'accuse', target: p }, confirm: `Accuse ${ctx.name(p)}? Everyone will vote.` })) });
      if (s.lastFail) comps.splice(1, 0, { t: 'banner', text: s.lastFail, cls: 'warn' });
      return { title: 'Spy Hunt', components: comps };
    }
    if (s.phase === 'accuse') {
      const a = s.accusation;
      if (pid === a.target) return { title: 'Accused!', components: [{ t: 'big', text: 'You’ve been accused!', sub: 'Plead your case out loud.', color: '#ff5d5d' }, secret] };
      const v = a.votes[pid];
      return { title: 'Vote', components: [
        { t: 'h', text: `Is ${ctx.name(a.target)} the spy?`, sub: `${ctx.name(a.by)} thinks so. It needs everyone to agree.` },
        v !== undefined ? { t: 'banner', text: v ? 'You voted YES' : 'You voted NO' } : { t: 'buttons', items: [{ label: 'Yes, it’s them', cls: 'danger', act: { type: 'vote', yes: true } }, { label: 'No', cls: 'good', act: { type: 'vote', yes: false } }] },
        secret,
      ] };
    }
    if (s.phase === 'final') {
      return { title: 'Final vote', components: [
        { t: 'h', text: 'Who is the spy?', sub: s.finalVotes[pid] ? `You voted for ${ctx.name(s.finalVotes[pid])}. You can change it.` : 'Most votes is accused.' },
        { t: 'choice', items: others.map(p => ({ label: ctx.name(p), color: ctx.color(p), selected: s.finalVotes[pid] === p, act: { type: 'final', target: p } })) },
        secret,
      ] };
    }
    if (s.phase === 'lastchance') {
      if (isSpy) return { title: 'Last chance!', components: [
        { t: 'big', text: 'You’ve been caught!', sub: 'Name the location to steal the win.', color: '#ff5d5d' },
        { t: 'timer', endsAt: s.ends2 },
        { t: 'choice', items: LOCATIONS.map(l => ({ label: l, act: { type: 'guess', location: l } })) },
      ] };
      return { title: 'Spy caught', components: [{ t: 'big', text: `${ctx.name(s.spy)} was the spy!`, sub: 'They are making one last guess…' }] };
    }
    const won = s.result.spyWon === isSpy;
    return { title: 'Round over', components: [
      { t: 'big', label: won ? 'You win this round' : 'You lose this round', text: s.result.text, sub: s.result.sub, color: won ? '#4ade80' : '#ff5d5d' },
      s.drinks && sipTotals(s)[pid] ? { t: 'banner', cls: 'warn', text: `🍻 You drink ${sipTotals(s)[pid]} sip${sipTotals(s)[pid] > 1 ? 's' : ''}: ${s.sips.filter(x => x.p === pid).map(x => x.why).join(', ')}` } : null,
      { t: 'p', text: `Your score: ${s.scores[pid]}`, cls: 'muted' },
      { t: 'buttons', items: [{ label: 'Next round', cls: 'primary', act: { type: 'next' } }] },
    ] };
  },
};
