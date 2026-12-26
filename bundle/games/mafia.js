// Mafia: hidden roles on phones, the TV narrates.
const N = require('../num');
const rule = require('../variants').of('mafia');
const ROLES = {
  mafia: { label: 'Mafia', color: '#ff5d5d', desc: 'Each night, choose someone to eliminate with your team. By day, blend in.' },
  doctor: { label: 'Doctor', color: '#4ade80', desc: 'Each night, choose one person to protect. You may protect yourself, but not the same person two nights in a row.' },
  detective: { label: 'Detective', color: '#4fc3f7', desc: 'Each night, investigate one person to learn if they are Mafia.' },
  villager: { label: 'Villager', color: '#ffd54f', desc: 'Find the Mafia and vote them out during the day.' },
  fool: { label: 'Fool', color: '#ff9bd2', desc: 'Get the town to vote you out. If they do, you win, whoever wins in the end. If the Mafia get you, you don’t.' },
  hunter: { label: 'Hunter', color: '#ffa24f', desc: 'Each night, set a trap for someone. If the Mafia eliminate you that night, the one you trapped goes too. You’re on the town’s side.' },
  lookout: { label: 'Lookout', color: '#b39ddb', desc: 'Each night, watch one house to learn if that person has a job at night. The Mafia do, and so do the town’s helpers. You’re on the town’s side.' },
};
const EDITIONS = { classic: { name: 'Quiet Town', sub: 'the classic game' }, strange: { name: 'Strange Folk', sub: 'the Fool, the Hunter, the Lookout' } };
const EXTRAS = ['fool', 'hunter', 'lookout'], IDLE = ['villager', 'fool'];
const DAWN_MS = 8000, VERDICT_MS = 8000;

function alivePids(s) { return s.pids.filter(p => s.alive[p]); }
function mafiaAlive(s) { return alivePids(s).filter(p => s.roles[p] === 'mafia'); }

function checkWin(s) {
  const m = mafiaAlive(s).length, town = alivePids(s).length - m;
  if (m === 0) s.winner = 'town';
  else if (m >= town) s.winner = 'mafia';
  if (s.winner) { s.phase = 'over'; return true; }
  return false;
}

const mafiaAuto = (n) => (n >= 12 ? 3 : n >= 7 ? 2 : 1);
const mafiaMax = (n) => Math.max(1, Math.ceil(n / 2) - 2);      // the town always starts comfortably ahead
const mafiaCount = (s) => Math.min(mafiaMax(s.pids.length), s.set.mafia || mafiaAuto(s.pids.length));
const DAY_MINS = N.R(1, 30, { words: { 0: 'No limit' }, unit: 'min' });

function deckFor(s) {
  const deck = Array(mafiaCount(s)).fill('mafia');
  if (s.set.doctor) deck.push('doctor');
  if (s.set.detective) deck.push('detective');
  if (s.edition === 'strange') for (const r of EXTRAS) if (deck.length < s.pids.length - 1) deck.push(r);   // there’s always a plain Villager too
  while (deck.length < s.pids.length) deck.push('villager');
  return deck;
}
function deal(s, ctx) {
  const deck = deckFor(s), shuffled = ctx.shuffle(deck);
  s.roles = {}; s.alive = {}; s.counts = {};
  s.pids.forEach((p, i) => { s.roles[p] = shuffled[i]; s.alive[p] = true; });
  deck.forEach(r => { s.counts[r] = (s.counts[r] || 0) + 1; });
  s.phase = 'roles';
  say(s, ctx, 'Welcome to our quiet little town. Look at your phone to learn who you are. Tell no one.');
}
// the narrator: the TV reads these out loud (and shows them as text)
function say(s, ctx, text) { if (s.set.voice) s.say = { n: ctx.now() + (s.sayN = (s.sayN || 0) + 1), text }; }
const role = (s, p) => (s.set.reveal ? `They were ${s.roles[p] === 'mafia' ? 'Mafia' : 'the ' + ROLES[s.roles[p]].label}.`.replace('the Villager', 'a Villager') : 'Their role stays a secret.');
function calls(s) {                                    // never says who is still alive: every role in the game is called every night
  return ['Mafia, open your eyes and choose your victim.', s.counts.doctor ? 'Doctor, choose someone to save.' : '', s.counts.detective ? 'Detective, choose someone to investigate.' : '', s.counts.hunter ? 'Hunter, set your trap.' : '', s.counts.lookout ? 'Lookout, choose a house to watch.' : ''].filter(Boolean).join(' ');
}
function win(s, ctx) {
  if (!checkWin(s)) return false;
  say(s, ctx, s.winner === 'town' ? 'The last of the Mafia is gone. The town can sleep in peace. The town wins!' : 'There is no one left to stop them. The Mafia wins.');
  return true;
}

function startNight(s, ctx) {
  s.round++;
  s.phase = 'night';
  s.night = { mafia: {}, save: null, inspect: null, trap: null, watch: null, done: {} };
  say(s, ctx, `Night falls on the town. Everyone, keep your phone hidden. ${calls(s)} Everyone else, trust your hunch.`);
}

function resolveNight(s, ctx) {
  const votes = Object.values(s.night.mafia);
  const tally = {};
  votes.forEach(v => { tally[v] = (tally[v] || 0) + 1; });
  const max = Math.max(0, ...Object.values(tally));
  const top = Object.keys(tally).filter(k => tally[k] === max);
  const target = !top.length || (rule(s, 'agree') === 'all' && Object.keys(tally).length > 1) ? null : ctx.pick(top);
  let text, sub;
  if (target && target !== s.night.save) {
    s.alive[target] = false;
    text = `${ctx.name(target)} was eliminated in the night.`;
    sub = role(s, target);
    s.log.unshift(`Night ${s.round}: ${ctx.name(target)}${s.set.reveal ? ` (${ROLES[s.roles[target]].label})` : ''} was eliminated`);
    const caught = s.roles[target] === 'hunter' && s.night.trap && s.alive[s.night.trap] && s.night.trap !== s.night.save ? s.night.trap : null;
    if (caught) {
      s.alive[caught] = false;
      text = `${ctx.name(target)} and ${ctx.name(caught)} were eliminated in the night.`;
      sub = s.set.reveal ? `${ctx.name(target)} was the Hunter, and the trap caught ${ctx.name(caught)}. ${role(s, caught)}` : role(s, caught).replace('Their role stays', 'Their roles stay');
      s.log.unshift(`Night ${s.round}: ${ctx.name(caught)}${s.set.reveal ? ` (${ROLES[s.roles[caught]].label}) was caught in the trap` : ' was eliminated'}`);
    }
    say(s, ctx, `The sun rises. Everyone wakes up, except ${ctx.name(target)}${caught ? ` and ${ctx.name(caught)}` : ''}. ${sub}`);
  } else {
    text = 'Everyone survived the night!';
    sub = target ? 'The Doctor saved someone…' : 'The Mafia did not strike.';
    say(s, ctx, `The sun rises, and everyone wakes up. ${sub}`);
    s.log.unshift(`Night ${s.round}: no one died`);
  }
  s.lastSave = s.night.save;
  s.phase = 'dawn';
  s.announce = { text, sub };
  s.until = ctx.now() + DAWN_MS;
}

function resolveDay(s, ctx) {
  const tally = {};
  Object.values(s.votes).forEach(v => { tally[v] = (tally[v] || 0) + 1; });
  const max = Math.max(0, ...Object.values(tally));
  const top = Object.keys(tally).filter(k => tally[k] === max);
  if (top.length > 1 && rule(s, 'tie') !== 'nobody') {
    const tied = top.filter(k => k !== 'skip');
    if (rule(s, 'tie') === 'fate') top.splice(0, top.length, ctx.pick(tied));
    else if (!s.revote) {                              // once more, between the tied players only
      s.revote = tied; s.votes = {}; s.dayEnds = s.set.day ? ctx.now() + 60000 : 0;
      s.log.unshift(`Day ${s.round}: a tie, so vote again`);
      say(s, ctx, `The vote is tied. Vote again: ${tied.map(p => ctx.name(p)).join(' or ')}?`);
      return;
    }
  }
  s.revote = null;
  let text, sub;
  if (top.length === 1 && top[0] !== 'skip') {
    const t = top[0];
    s.alive[t] = false;
    const r = s.roles[t];
    text = `The town voted out ${ctx.name(t)}.`;
    sub = !s.set.reveal ? role(s, t) : r === 'mafia' ? `${ctx.name(t)} WAS Mafia!` : r === 'fool' ? `${ctx.name(t)} was the Fool, and wanted exactly this. The Fool wins!` : `${ctx.name(t)} was a ${ROLES[r].label}. Innocent…`;
    if (r === 'fool') s.fooled = t;
    s.log.unshift(`Day ${s.round}: ${ctx.name(t)}${s.set.reveal ? ` (${ROLES[r].label})` : ''} voted out`);
  } else {
    text = top.length > 1 ? 'The vote was tied: no one is voted out.' : 'The town chose not to vote anyone out.';
    sub = 'Night falls again…';
    s.log.unshift(`Day ${s.round}: no one voted out`);
  }
  s.phase = 'verdict';
  say(s, ctx, `The town has spoken. ${text} ${sub}`);
  s.announce = { text, sub };
  s.until = ctx.now() + VERDICT_MS;
}

function tallyList(s, ctx) {
  const tally = {};
  Object.entries(s.votes).forEach(([voter, v]) => { (tally[v] = tally[v] || []).push(ctx.name(voter)); });
  const items = alivePids(s).map(p => ({ text: ctx.name(p), color: ctx.color(p), sub: (tally[p] || []).join(', '), right: (tally[p] || []).length || '' }));
  items.push({ text: 'Skip (no one)', sub: (tally.skip || []).join(', '), right: (tally.skip || []).length || '' });
  return items.sort((a, b) => (b.right || 0) - (a.right || 0));
}

function rolesList(s, ctx) {
  return s.pids.map(p => ({ text: ctx.name(p), color: ROLES[s.roles[p]].color, sub: ROLES[s.roles[p]].label, cls: s.alive[p] ? '' : 'dead' }));
}

module.exports = {
  id: 'mafia', mood: 'bluff', name: 'Mafia', tagline: 'Find the killers among you', min: 5, max: 16, about: 'A few players are secretly Mafia. Each night they strike, each day the town argues and votes someone out. Trust no one, and keep a straight face.', time: '20–40 min',

  create(pids, ctx) {
    return { pids, edition: 'classic', seen: {}, fooled: null, set: { mafia: 0, doctor: true, detective: true, voice: true, reveal: true, day: 4 }, roles: {}, alive: {}, counts: {}, phase: 'setup', ready: {}, round: 0, night: null, lastSave: null, votes: {}, inspected: {}, log: [], announce: null, until: 0, dayEnds: 0, winner: null, say: null };
  },
  okState: (s) => !!s.set,

  action(s, pid, m, ctx) {
    const host = ctx.isHost(pid);
    if (s.phase === 'setup') {
      if (!host) return;
      if (m.type === 'set') {
        if (m.key === 'mafia' && N.fit(m.v, N.R(0, mafiaMax(s.pids.length))) !== null) s.set.mafia = Number(m.v);
        if (['doctor', 'detective', 'voice', 'reveal'].includes(m.key)) s.set[m.key] = !!m.v;
        if (m.key === 'day' && N.fit(m.v, DAY_MINS) !== null) s.set.day = Number(m.v);
      }
      if (m.type === 'edition' && Object.prototype.hasOwnProperty.call(EDITIONS, m.v)) s.edition = m.v;
      if (m.type === 'begin') {
        if (s.pids.length < 5) return 'Mafia needs at least 5 players';
        deal(s, ctx);
      }
      return;
    }
    // someone fell asleep or wandered off: the TV or the VIP can move things along
    if (m.type === 'force' && host && m.phase === s.phase) {
      if (s.phase === 'roles') startNight(s, ctx);
      else if (s.phase === 'night') resolveNight(s, ctx);
      else if (s.phase === 'day') resolveDay(s, ctx);
      return;
    }
    if (pid === 'tv') {
      if (m.type === 'next' && (s.phase === 'dawn' || s.phase === 'verdict')) { s.until = 0; this.tick(s, ctx); }
      return;
    }
    const role = s.roles[pid];
    if (!role) return;
    if (s.phase === 'roles' && m.type === 'ready') {
      s.ready[pid] = true;
      if (s.pids.every(p => s.ready[p])) startNight(s, ctx);
      return;
    }
    if (!s.alive[pid]) return 'Ghosts can’t act. Shhh!';
    if (s.phase === 'night' && m.type === 'night') {
      const t = m.target;
      if (!s.alive[t]) return 'That player is not alive';
      if (role === 'mafia') {
        if (s.roles[t] === 'mafia') return 'Pick someone outside your team';
        s.night.mafia[pid] = t;
      } else if (role === 'doctor') {
        if (t === pid && rule(s, 'self') === 'no') return 'House rule: the Doctor can’t save themself';
        if (t === s.lastSave && rule(s, 'repeat') === 'no') return 'You protected them last night. Pick someone else.';
        s.night.save = t;
      } else if (role === 'detective') {
        if (t === pid) return 'Investigate someone else';
        if (s.night.done[pid]) return 'You already investigated tonight';
        s.night.inspect = t;
        (s.inspected[pid] = s.inspected[pid] || []).unshift({ target: t, mafia: s.roles[t] === 'mafia', round: s.round });
      }
      else if (role === 'hunter') { if (t === pid) return 'Set it for someone else'; s.night.trap = t; }
      else if (role === 'lookout') {
        if (t === pid) return 'Watch someone else';
        if (s.night.done[pid]) return 'You already watched a house tonight';
        s.night.watch = t; (s.seen[pid] = s.seen[pid] || []).unshift({ target: t, busy: !IDLE.includes(s.roles[t]), round: s.round });
      }
      s.night.done[pid] = true;
      if (alivePids(s).every(p => s.night.done[p])) resolveNight(s, ctx);
      return;
    }
    if (s.phase === 'day' && m.type === 'vote') {
      if (m.target !== 'skip' && (!s.alive[m.target] || m.target === pid)) return 'You can’t vote for that player';
      if (s.revote && m.target !== 'skip' && !s.revote.includes(m.target)) return 'Only the tied players this time';
      s.votes[pid] = m.target;
      if (alivePids(s).every(p => s.votes[p])) resolveDay(s, ctx);
      return;
    }
    if (m.type === 'unvote' && s.phase === 'day') { delete s.votes[pid]; return; }
  },

  // a player's phone died / they left: they're out, and nobody waits for them
  remove(s, pid, ctx) {
    if (s.phase === 'setup') { s.pids = s.pids.filter(p => p !== pid); return; }
    if (!s.alive[pid] && s.phase !== 'roles') return;
    const wasAlive = s.alive[pid];
    s.alive[pid] = false; s.ready[pid] = true;
    if (wasAlive) s.log.unshift(`${ctx.name(pid)} left the game ${s.set.reveal ? `(${ROLES[s.roles[pid]].label})` : ''}`);
    if (s.night) delete s.night.mafia[pid];
    delete s.votes[pid];
    if (s.revote) s.revote = s.revote.filter(p => p !== pid);
    Object.keys(s.votes).forEach(v => { if (s.votes[v] === pid) delete s.votes[v]; });
    if (s.phase === 'roles') { if (s.pids.every(p => s.ready[p])) startNight(s, ctx); return; }
    if (s.phase === 'dawn' || s.phase === 'verdict') return; // tick checks the win
    if (win(s, ctx)) return;
    if (s.phase === 'night' && alivePids(s).every(p => s.night.done[p])) resolveNight(s, ctx);
    else if (s.phase === 'day' && alivePids(s).every(p => s.votes[p])) resolveDay(s, ctx);
  },
  keepsRemoved: true, // stays in the role reveal at the end

  tick(s, ctx) {
    if ((s.phase === 'dawn' || s.phase === 'verdict') && ctx.now() >= s.until) {
      if (win(s, ctx)) return;
      if (s.phase === 'dawn') {
        s.phase = 'day'; s.votes = {}; s.revote = null; s.dayEnds = s.set.day ? ctx.now() + s.set.day * 60000 : 0;
        say(s, ctx, 'Someone at this table is lying. Talk it over, then vote on your phones.');
      }
      else startNight(s, ctx);
    } else if (s.phase === 'day' && s.dayEnds && ctx.now() >= s.dayEnds) resolveDay(s, ctx);
  },

  tv(s, ctx) { const v = this.screen(s, ctx); if (s.say) v.say = s.say; return v; },
  screen(s, ctx) {
    if (s.phase === 'setup') {
      return { title: 'Mafia', theme: 'night', components: [
        { t: 'big', label: 'Mafia', text: '🌙 A quiet little town…', sub: 'Some of you are secretly Mafia. They strike at night; by day the town argues and votes someone out. This screen is the narrator, so everyone gets to play.' },
        ...settings(s),
        { t: 'buttons', items: [{ label: 'Deal the roles', cls: 'primary', act: { type: 'begin' } }] },
        { t: 'players', items: s.pids.map(p => ({ name: ctx.name(p), color: ctx.color(p) })) },
      ] };
    }
    const force = (label, confirm) => ({ t: 'buttons', small: true, items: [{ label, cls: 'ghost', act: { type: 'force', phase: s.phase }, confirm }] });
    const summary = Object.entries(s.counts).map(([r, n]) => `${n} ${ROLES[r].label}${n > 1 ? 's' : ''}`).join(' · ');
    const alive = { t: 'players', items: s.pids.map(p => ({ name: ctx.name(p), color: ctx.color(p), cls: s.alive[p] ? '' : 'dead' })) };
    const log = s.log.length ? { t: 'list', title: 'What happened', items: s.log.slice(0, 6).map(x => ({ text: x })) } : null;
    if (s.phase === 'roles') {
      return { title: 'Mafia', components: [
        { t: 'big', label: 'Mafia', text: 'Check your phone', sub: 'Look at your secret role, keep it hidden, then tap Ready.' },
        { t: 'banner', text: `This game: ${summary}`, cls: 'info' },
        { t: 'players', items: s.pids.map(p => ({ name: ctx.name(p), color: ctx.color(p), cls: s.ready[p] ? 'done' : 'muted', badge: s.ready[p] ? '✓' : '' })) },
        force('Start the night anyway', 'Start even though not everyone is ready?'),
      ] };
    }
    if (s.phase === 'night') {
      const done = Object.keys(s.night.done).length, n = alivePids(s).length;
      return { title: 'Night', theme: 'night', components: [
        { t: 'big', label: `Night ${s.round}`, text: '🌙 The town sleeps…', sub: 'Everyone: make your choice on your phone. Keep your screen hidden!', color: '#9cc8ff' },
        { t: 'banner', text: `${done} of ${n} players have chosen`, cls: 'info' },
        alive, log, force('End the night now', 'End the night? Anyone who hasn’t chosen misses out.'),
      ] };
    }
    if (s.phase === 'dawn' || s.phase === 'verdict') {
      return { title: 'Mafia', theme: s.phase === 'dawn' ? 'night' : undefined, components: [
        { t: 'big', label: s.phase === 'dawn' ? `Morning ${s.round}` : `Verdict, day ${s.round}`, text: s.announce.text, sub: s.announce.sub, color: '#ffcc33' },
        { t: 'buttons', items: [{ label: 'Continue', act: { type: 'next' } }] },
        alive,
      ] };
    }
    if (s.phase === 'day') {
      const voted = Object.keys(s.votes).length, n = alivePids(s).length;
      return { title: 'Day', components: [
        { t: 'big', label: `Day ${s.round}`, text: '☀️ Discuss and vote', sub: 'Who is Mafia? Argue it out, then vote on your phones. Most votes is out; a tie saves everyone.' },
        s.dayEnds ? { t: 'timer', label: 'Vote closes in', endsAt: s.dayEnds, big: true } : null,
        { t: 'row', children: [
          [{ t: 'list', title: `Votes (${voted}/${n})`, items: tallyList(s, ctx) }],
          [log, { t: 'banner', text: `This game started with ${summary}`, cls: 'info' }],
        ] },
        force('Close the vote now', 'Count the votes now?'),
      ] };
    }
    // over
    return { title: 'Game over', components: [
      { t: 'big', label: 'Game over', text: s.winner === 'town' ? '🎉 The Town wins!' : '🔪 The Mafia wins!', sub: s.winner === 'town' ? 'All Mafia have been found.' : 'The Mafia now control the town.', color: s.winner === 'town' ? '#4ade80' : '#ff5d5d' },
      s.fooled ? { t: 'banner', cls: 'good', text: `🤡 ${ctx.name(s.fooled)}, the Fool, got voted out and wins too!` } : null,
      { t: 'list', title: 'Everyone’s roles', items: rolesList(s, ctx) },
      log,
    ].filter(Boolean) };
  },

  phone(s, pid, ctx) {
    if (s.phase === 'setup') {
      return { title: 'Mafia', theme: 'night', components: ctx.isHost(pid)
        ? [{ t: 'h', text: 'Set up the town', sub: 'Then deal the roles.' }, ...settings(s), { t: 'buttons', items: [{ label: 'Deal the roles', cls: 'primary', act: { type: 'begin' } }] }]
        : [{ t: 'big', text: '🌙 Mafia', sub: 'Your secret role is on its way. Keep your screen to yourself!' }] };
    }
    const role = s.roles[pid], R = ROLES[role];
    const roleCard = { t: 'big', label: 'Your secret role', text: R.label, sub: R.desc, color: R.color };
    const team = role === 'mafia' ? { t: 'p', text: 'Your Mafia team: ' + s.pids.filter(p => s.roles[p] === 'mafia').map(p => ctx.name(p) + (s.alive[p] ? '' : ' ☠')).join(', '), cls: 'bad' } : null;
    const myInspections = role === 'detective' && s.inspected[pid] ? { t: 'list', title: 'Your investigations', items: s.inspected[pid].map(x => ({ text: ctx.name(x.target), right: x.mafia ? 'MAFIA' : 'Innocent', cls: x.mafia ? 'hl' : '', sub: `Night ${x.round}` })) } : null;

    const mySights = role === 'lookout' && (s.seen || {})[pid] ? { t: 'list', title: 'What you saw', items: s.seen[pid].map(x => ({ text: ctx.name(x.target), right: x.busy ? 'Out at night' : 'At home', cls: x.busy ? 'hl' : '', sub: `Night ${x.round}` })) } : null;
    if (s.phase === 'over') {
      const won = role === 'fool' ? s.fooled === pid : (s.winner === 'mafia') === (role === 'mafia');
      return { title: 'Game over', components: [
        { t: 'big', label: 'Game over', text: won ? 'You won! 🎉' : 'You lost', sub: s.winner === 'town' ? 'The Town wins' : 'The Mafia wins', color: won ? '#4ade80' : '#ff5d5d' },
        { t: 'list', title: 'Roles', items: rolesList(s, ctx) },
      ] };
    }
    if (s.phase === 'roles') {
      return { title: 'Your role', components: [roleCard, team,
        s.ready[pid] ? { t: 'banner', text: 'Waiting for everyone else…' } : { t: 'buttons', items: [{ label: 'Got it, I’m ready', cls: 'primary huge', act: { type: 'ready' } }] }] };
    }
    if (!s.alive[pid]) {
      return { title: 'Ghost', components: [
        { t: 'big', label: 'You were eliminated', text: s.fooled === pid ? '🤡 You win!' : '👻 Ghost', sub: (s.fooled === pid ? 'You fooled the whole town. ' : '') + 'No talking! You can now see everyone’s roles. Enjoy the drama.', color: '#a39fc0' },
        { t: 'list', title: 'Roles', items: rolesList(s, ctx) },
      ] };
    }
    const others = alivePids(s).filter(p => p !== pid);
    if (s.phase === 'night') {
      const done = s.night.done[pid];
      let comps = [];
      if (role === 'mafia') {
        const targets = alivePids(s).filter(p => s.roles[p] !== 'mafia');
        const picks = Object.entries(s.night.mafia).map(([m, t]) => `${ctx.name(m)} → ${ctx.name(t)}`).join(' · ');
        comps = [
          { t: 'h', text: '🔪 Choose your target', sub: rule(s, 'agree') === 'all' ? 'You all have to pick the same person, or nobody dies.' : 'Agree with your team. If you split, a random choice among the top picks is made.' },
          { t: 'choice', items: targets.map(p => ({ label: ctx.name(p), color: ctx.color(p), selected: s.night.mafia[pid] === p, act: { type: 'night', target: p } })) },
          picks ? { t: 'p', text: 'Team picks: ' + picks, cls: 'muted' } : null,
        ];
      } else if (role === 'doctor') {
        comps = [
          { t: 'h', text: '🩺 Who will you protect?', sub: 'If the Mafia targets them, they survive.' },
          { t: 'choice', items: alivePids(s).filter(p => p !== pid || rule(s, 'self') === 'yes').map(p => ({ label: ctx.name(p), color: ctx.color(p), selected: s.night.save === p, disabled: p === s.lastSave && rule(s, 'repeat') === 'no', sub: p === s.lastSave ? 'protected last night' : undefined, act: { type: 'night', target: p } })) },
        ];
      } else if (role === 'detective') {
        comps = done ? [{ t: 'banner', text: `Result: ${ctx.name(s.night.inspect)} is ${s.roles[s.night.inspect] === 'mafia' ? 'MAFIA!' : 'not Mafia.'}`, cls: s.roles[s.night.inspect] === 'mafia' ? 'bad' : 'good' }] : [
          { t: 'h', text: '🔎 Who will you investigate?', sub: 'You will learn if they are Mafia.' },
          { t: 'choice', items: others.map(p => ({ label: ctx.name(p), color: ctx.color(p), act: { type: 'night', target: p } })) },
        ];
      } else if (role === 'hunter') {
        comps = [
          { t: 'h', text: '🪤 Who gets your trap?', sub: 'If the Mafia eliminate you tonight, this person goes too, unless the Doctor protects them.' },
          { t: 'choice', items: others.map(p => ({ label: ctx.name(p), color: ctx.color(p), act: { type: 'night', target: p } })) },
        ];
      } else if (role === 'lookout') {
        const saw = done && s.seen[pid][0];
        comps = done ? [{ t: 'banner', cls: 'info', text: saw.busy ? `${ctx.name(saw.target)} was out tonight: they have a job at night. Mafia, or a helper?` : `${ctx.name(saw.target)} stayed at home: no job at night, so not Mafia.` }] : [
          { t: 'h', text: '🔭 Whose house will you watch?', sub: 'You will learn if they have a job at night. That could be Mafia, or somebody helping the town.' },
          { t: 'choice', items: others.map(p => ({ label: ctx.name(p), color: ctx.color(p), act: { type: 'night', target: p } })) },
        ];
      } else {
        comps = [
          { t: 'h', text: '😴 Who do you suspect?', sub: 'Just a hunch: this keeps everyone tapping so no one can tell the roles apart.' },
          { t: 'choice', items: others.map(p => ({ label: ctx.name(p), color: ctx.color(p), selected: false, act: { type: 'night', target: p } })) },
        ];
      }
      if (done && !['detective', 'mafia', 'lookout'].includes(role)) comps = [{ t: 'banner', text: 'Done. Waiting for the night to end…' }];
      if (done && role === 'mafia') comps.push({ t: 'banner', text: 'Waiting for the night to end… (you can still change your pick)' });
      return { title: `Night ${s.round}`, theme: 'night', components: [{ t: 'p', text: `You are: ${R.label}`, cls: 'muted' }].concat(comps, [team, myInspections, mySights]) };
    }
    if (s.phase === 'dawn' || s.phase === 'verdict') {
      return { title: 'Mafia', components: [{ t: 'big', text: s.announce.text, sub: s.announce.sub }, team, myInspections, mySights] };
    }
    // day
    const mine = s.votes[pid];
    return { title: `Day ${s.round}`, components: [
      { t: 'h', text: s.revote ? 'It’s a tie: vote again' : 'Vote someone out', sub: mine ? `You voted: ${mine === 'skip' ? 'Skip' : ctx.name(mine)}. You can change it until everyone has voted.` : 'Discuss first, then vote.' },
      { t: 'choice', items: others.filter(p => !s.revote || s.revote.includes(p)).map(p => ({ label: ctx.name(p), color: ctx.color(p), selected: mine === p, act: { type: 'vote', target: p } })).concat([{ label: 'Skip', sub: 'Vote out no one', selected: mine === 'skip', act: { type: 'vote', target: 'skip' } }]) },
      { t: 'p', text: `You are: ${R.label}`, cls: 'muted' }, team, myInspections, mySights,
    ] };
  },
};

function settings(s) {
  const seg = (key, title, opts) => ({ t: 'seg', label: title, items: opts.map(([v, label, sub]) => ({ label, sub, selected: s.set[key] === v, act: { type: 'set', key, v } })) });
  const n = s.pids.length, deck = deckFor(s), c = (r) => deck.filter(x => x === r).length;
  return [
    { t: 'card', children: [
      { t: 'seg', label: 'Edition', items: Object.entries(EDITIONS).map(([v, e]) => ({ label: e.name, sub: e.sub, selected: s.edition === v, act: { type: 'edition', v } })) },
      N.num('Mafia', Math.min(s.set.mafia, mafiaMax(n)), N.R(1, mafiaMax(n), { words: { 0: `Auto (${Math.min(mafiaMax(n), mafiaAuto(n))})` } }), { type: 'set', key: 'mafia' }, { sub: `Up to ${mafiaMax(n)} with ${n} players` }),
      { t: 'row', children: [[seg('doctor', 'Doctor', [[true, 'In'], [false, 'Out']])], [seg('detective', 'Detective', [[true, 'In'], [false, 'Out']])]] },
      { t: 'row', children: [[seg('voice', 'Narrator voice', [[true, '🔊 On'], [false, 'Off']])], [seg('reveal', 'Reveal roles when out', [[true, 'Yes'], [false, 'No']])]] },
      N.num('Time to discuss', s.set.day, DAY_MINS, { type: 'set', key: 'day' }),
    ] },
    { t: 'banner', cls: 'info', text: `${c('mafia')} Mafia · ${c('doctor') ? '1 Doctor · ' : ''}${c('detective') ? '1 Detective · ' : ''}${EXTRAS.filter(c).map(r => `1 ${ROLES[r].label} · `).join('')}${c('villager')} Villager${c('villager') === 1 ? '' : 's'}` },
  ];
}
module.exports.test = { EDITIONS, deckFor };
