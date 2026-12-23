// The Inside Job: a hidden-loyalty heist. The Crew needs three clean jobs out of five; the Moles hiding
// among them need to sabotage three. One of the Crew, the Insider, knows who the Moles are but has to
// be careful: if the Crew wins, the Moles get one guess at who the Insider was, and steal it all if right.
const MOLES = { 5: 2, 6: 2, 7: 3, 8: 3, 9: 3, 10: 4 };
const rule = require('../variants').of('heist');
const SIZES = { 5: [2, 3, 2, 3, 3], 6: [2, 3, 4, 3, 4], 7: [2, 3, 3, 4, 4], 8: [3, 4, 4, 5, 5], 9: [3, 4, 4, 5, 5], 10: [3, 4, 4, 5, 5] };
const MAX_NO = 5;                                      // this many rejected teams in a row and the Moles win
const JOBS = ['The Corner Jeweller', 'The Night Train', 'The Museum Gala', 'The Casino Vault', 'The Royal Mint'];
const CREW = '#4fc3f7', MOLE = '#ff5d5d';
const ROLES = {
  insider: { name: 'The Insider', side: 'crew', icon: '🕶️', text: 'You know who the Moles are. Steer the Crew without giving yourself away: if the Moles work out who you are, they steal the win.' },
  crew: { name: 'Crew', side: 'crew', icon: '🧰', text: 'You know nothing, so trust no one. Watch who picks whom and who votes for what.' },
  lookout: { name: 'The Lookout', side: 'crew', icon: '🔭', text: 'One of these two is the Insider, the other is the Decoy. Work out which, and protect the real one.' },
  mole: { name: 'Mole', side: 'mole', icon: '🐀', text: 'Get onto the jobs, sabotage them, and look innocent. Keep an eye out for who knows too much.' },
  decoy: { name: 'The Decoy', side: 'mole', icon: '🎭', text: 'You are a Mole who looks just like the Insider to the Lookout. Act like you know things.' },
  ghost: { name: 'The Ghost', side: 'mole', icon: '👻', text: 'You are a Mole, and the Insider can’t see you. Use it.' },
};
const isMole = (s, p) => !!s.roles[p] && ROLES[s.roles[p]].side === 'mole';
const leader = (s) => s.pids[s.lead % s.pids.length];
const size = (s) => SIZES[s.n][s.jobs.length];
const needs = (s, i) => (s.n >= 7 && i === 3 ? 2 : 1); // the fourth job takes two saboteurs in a big group
const wins = (s, ok) => s.jobs.filter(j => j.ok === ok).length;
const names = (ctx, list) => list.map(p => ctx.name(p)).join(', ');

const lastGoes = (s) => s.no === MAX_NO - 1 && rule(s, 'five') === 'go';   // house rule: the fifth team isn't voted on

function deal(s, ctx) {
  s.n = s.pids.length;
  const moles = MOLES[s.n], deck = ['insider'];
  if (s.extra) deck.push('lookout', 'decoy');
  if (s.ghost && s.n >= 7) deck.push('ghost');
  while (deck.filter(r => ROLES[r].side === 'mole').length < moles) deck.push('mole');
  while (deck.length < s.n) deck.push('crew');
  const d = ctx.shuffle(deck);
  s.roles = {}; s.pids.forEach((p, i) => { s.roles[p] = d[i]; });
  Object.assign(s, { phase: 'roles', ready: {}, lead: ctx.rint(0, s.n - 1), jobs: [], no: 0, team: [], votes: {}, cards: {}, last: null, winner: null, why: '', guess: null, log: [] });
}
function nextLeader(s) { s.lead = (s.lead + 1) % s.pids.length; s.team = []; s.votes = {}; s.cards = {}; s.phase = 'pick'; }
function over(s, winner, why) { s.phase = 'over'; s.winner = winner; s.why = why; }

function known(s, p) {                                 // who a player secretly knows about
  const r = s.roles[p], others = s.pids.filter(x => x !== p);
  if (r === 'insider') return { label: 'The Moles you can see', who: others.filter(x => isMole(s, x) && s.roles[x] !== 'ghost') };
  if (r === 'lookout') return { label: 'The Insider or the Decoy', who: others.filter(x => ['insider', 'decoy'].includes(s.roles[x])) };
  if (isMole(s, p)) return { label: 'Your fellow Moles', who: others.filter(x => isMole(s, x)) };
  return null;
}
function countVotes(s, ctx) {
  const yes = s.pids.filter(p => s.votes[p] === true), ok = yes.length * 2 > s.pids.length;
  s.last = { yes, no: s.pids.filter(p => s.votes[p] !== true), ok, by: leader(s), team: s.team.slice() };
  s.log.unshift(`Job ${s.jobs.length + 1}: ${ctx.name(leader(s))} picked ${names(ctx, s.team)} (${yes.length}–${s.last.no.length}, ${ok ? 'approved' : 'rejected'})`);
  s.phase = 'voted'; s.until = ctx.now() + 7000;
}
function finishJob(s, ctx) {
  const i = s.jobs.length, bad = s.team.filter(p => s.cards[p] === 'bad').length;
  s.jobs.push({ team: s.team.slice(), bad, ok: bad < needs(s, i) });
  s.no = 0; s.phase = 'result'; s.until = ctx.now() + 9000;
  s.log.unshift(`${JOBS[i]}: ${bad ? `${bad} sabotage${bad > 1 ? 's' : ''}` : 'clean'}${bad && bad < needs(s, i) ? ', but the job still worked' : ''}`);
}
function advance(s, ctx) {
  if (s.phase === 'voted') {
    if (s.last.ok) { s.phase = 'job'; s.cards = {}; return; }
    s.no++;
    if (s.no >= MAX_NO) return over(s, 'mole', `${MAX_NO} teams in a row were voted down. The Crew fell apart.`);
    nextLeader(s);
  } else if (s.phase === 'result') {
    if (wins(s, false) >= 3) return over(s, 'mole', 'Three jobs were sabotaged.');
    if (wins(s, true) >= 3) { s.phase = 'guess'; return; }
    nextLeader(s);
  }
}
const finger = (s) => s.pids.find(p => s.roles[p] === 'decoy') || s.pids.find(p => isMole(s, p));   // who gives the Moles' final answer

function track(s) {
  return { t: 'jobs', items: JOBS.map((name, i) => ({ name, size: SIZES[s.n][i], hard: needs(s, i) > 1, state: s.jobs[i] ? (s.jobs[i].ok ? 'good' : 'bad') : i === s.jobs.length && s.phase !== 'over' ? 'now' : '', bad: s.jobs[i] ? s.jobs[i].bad : 0 })) };
}
function setup(s) {
  const yn = (key, label, on, off) => ({ t: 'seg', label, items: [[true, 'In', on], [false, 'Out', off]].map(([v, l, sub]) => ({ label: l, sub, selected: s[key] === v, act: { type: 'set', key, v } })) });
  return { t: 'card', children: [yn('extra', '🔭 Lookout & 🎭 Decoy', 'more mind games', 'best for a first game'), yn('ghost', '👻 Ghost (7 or more players)', 'the Insider misses one Mole', 'the Insider sees all')] };
}
const startBtn = { t: 'buttons', items: [{ label: 'Hand out the roles', cls: 'primary', act: { type: 'begin' } }] };

module.exports = {
  id: 'heist', mood: 'bluff', name: 'The Inside Job', tagline: 'Like Avalon: pull off the heists, find the Moles', min: 5, max: 10, time: '30–45 min',
  about: 'A crew plans five heists, but some of you are Moles. Pick teams, vote on them, and work out who keeps sabotaging the jobs. No one gets knocked out.',
  okState: (s) => s.v === 1,

  create(pids) { return { v: 1, pids, phase: 'setup', extra: false, ghost: false, n: pids.length, roles: {}, jobs: [], team: [], votes: {}, cards: {}, log: [], no: 0, lead: 0 }; },

  remove(s, pid, ctx) {
    s.pids = s.pids.filter(p => p !== pid);
    if (s.phase === 'setup' || s.phase === 'over') return;
    // roles and team sizes depend on the headcount, so the game can't fairly go on without someone
    s.gone = true; over(s, null, `${ctx.name(pid)} left, and a heist needs its whole crew. Deal again to carry on.`);
  },

  tick(s, ctx) { if ((s.phase === 'voted' || s.phase === 'result') && ctx.now() >= s.until) advance(s, ctx); },

  action(s, pid, m, ctx) {
    const host = ctx.isHost(pid);
    if (s.phase === 'setup' || s.phase === 'over') {
      if (!host) return;
      if (m.type === 'set' && s.phase === 'setup' && ['extra', 'ghost'].includes(m.key)) s[m.key] = !!m.v;
      if (m.type === 'options') s.phase = 'setup';
      if (m.type === 'begin') { if (!MOLES[s.pids.length]) return `The Inside Job takes 5 to 10 players`; deal(s, ctx); }
      return;
    }
    if (m.type === 'force' && host && m.phase === s.phase) {   // someone wandered off
      if (s.phase === 'roles') s.phase = 'pick';
      else if (s.phase === 'vote') countVotes(s, ctx);         // a missing vote counts as a no
      else if (s.phase === 'pick') nextLeader(s);
      else if (s.phase === 'voted' || s.phase === 'result') advance(s, ctx);
      return;
    }
    if (pid === 'tv' || !s.pids.includes(pid)) return;
    if (s.phase === 'roles' && m.type === 'ready') { s.ready[pid] = true; if (s.pids.every(p => s.ready[p])) s.phase = 'pick'; return; }
    if (s.phase === 'pick' && pid === leader(s)) {
      if (m.type === 'toggle' && s.pids.includes(m.p)) {
        if (s.team.includes(m.p)) s.team = s.team.filter(p => p !== m.p);
        else if (s.team.length >= size(s)) return `This job takes ${size(s)}. Tap someone to take them off first`;
        else s.team.push(m.p);
      }
      if (m.type === 'propose') { if (s.team.length !== size(s)) return `Pick ${size(s)} people`; s.votes = {}; s.phase = 'vote'; if (lastGoes(s)) { s.log.unshift(`Job ${s.jobs.length + 1}: ${ctx.name(pid)} picked ${names(ctx, s.team)} (no vote)`); s.cards = {}; s.phase = 'job'; } }
      return;
    }
    if (s.phase === 'vote' && m.type === 'vote') { s.votes[pid] = !!m.yes; if (s.pids.every(p => p in s.votes)) countVotes(s, ctx); return; }
    if (s.phase === 'job' && m.type === 'play' && s.team.includes(pid) && !(pid in s.cards)) {
      if (m.card === 'bad' && !isMole(s, pid)) return 'You’re on the Crew: do the job properly';
      s.cards[pid] = m.card === 'bad' ? 'bad' : 'good';
      if (s.team.every(p => p in s.cards)) finishJob(s, ctx);
      return;
    }
    if (s.phase === 'guess' && m.type === 'guess' && pid === finger(s) && s.pids.includes(m.p) && !isMole(s, m.p)) {
      s.guess = m.p;
      if (s.roles[m.p] === 'insider') over(s, 'mole', `The Crew pulled off three jobs, but the Moles spotted the Insider: ${ctx.name(m.p)}.`);
      else over(s, 'crew', `Three clean jobs, and the Moles wrongly fingered ${ctx.name(m.p)}.`);
    }
  },

  tv(s, ctx) {
    const title = 'The Inside Job', job = JOBS[s.jobs.length];
    if (s.phase === 'setup') {
      return { title, components: [
        { t: 'big', label: title, text: '🕶️ Five heists. A few Moles.', sub: `The Crew needs three clean jobs. The Moles need three sabotaged ones. With ${s.pids.length} players there are ${MOLES[s.pids.length] || '?'} Moles.` },
        setup(s), startBtn,
        { t: 'list', title: 'How it goes', items: ['Each round, a leader picks a team for the job', 'Everyone votes on the team. No majority? The next leader tries', 'The team secretly does the job right, or sabotages it', 'If the Crew wins, the Moles get one guess at the Insider to steal it'].map((text, i) => ({ text: `${i + 1}. ${text}` })) },
      ] };
    }
    const force = (label, confirm) => ({ t: 'buttons', small: true, items: [{ label, cls: 'ghost', act: { type: 'force', phase: s.phase }, confirm }] });
    const crew = (mark) => ({ t: 'players', items: s.pids.map(p => Object.assign({ name: ctx.name(p), color: ctx.color(p), badge: p === leader(s) ? 'LEADER' : '' }, mark ? mark(p) : {})) });
    const log = s.log.length ? { t: 'list', title: 'So far', items: s.log.slice(0, 6).map(text => ({ text })) } : null;
    const strikes = { t: 'banner', cls: s.no >= 3 ? 'bad' : 'info', text: lastGoes(s) ? 'Four teams were voted down: the next one goes without a vote' : s.no === MAX_NO - 1 ? 'Last chance: if this team is rejected, the Moles win' : `Teams rejected in a row: ${s.no} of ${MAX_NO}` };
    if (s.phase === 'over') {
      return { title, components: [
        { t: 'big', label: 'Case closed', text: s.winner ? (s.winner === 'crew' ? '🧰 The Crew wins!' : '🐀 The Moles win!') : 'Game stopped', sub: s.why, color: s.winner === 'crew' ? CREW : MOLE },
        track(s),
        { t: 'list', title: 'Who was who', items: s.pids.map(p => ({ text: `${ROLES[s.roles[p]].icon} ${ctx.name(p)}`, right: ROLES[s.roles[p]].name, color: isMole(s, p) ? MOLE : CREW })) },
        { t: 'buttons', items: [{ label: 'Play again', cls: 'primary', act: { type: 'begin' } }, { label: 'Change options', act: { type: 'options' } }] }, log,
      ] };
    }
    let main;
    if (s.phase === 'roles') main = [{ t: 'big', label: 'Secret roles', text: 'Check your phone', sub: 'Tap “Got it” when you know who you are. Keep it hidden!' }, crew(p => ({ badge: s.ready[p] ? '✓' : '', cls: s.ready[p] ? 'done' : 'muted' })), force('Start anyway', 'Start even though not everyone is ready?')];
    if (s.phase === 'pick') main = [{ t: 'big', label: `Job ${s.jobs.length + 1}: ${job}`, text: `${ctx.name(leader(s))} picks ${size(s)}`, sub: s.team.length ? `On the team: ${names(ctx, s.team)}` : `Talk it over. Who do you trust?${needs(s, s.jobs.length) > 1 ? ' This job only fails with two sabotages.' : ''}`, color: ctx.color(leader(s)) }, strikes, crew(p => ({ cls: s.team.includes(p) ? 'done' : '' })), force('Skip this leader', 'Skip to the next leader?')];
    if (s.phase === 'vote') main = [{ t: 'big', label: `Vote: ${job}`, text: names(ctx, s.team), sub: `Picked by ${ctx.name(leader(s))}. Vote on your phone; everyone’s vote is shown at the end.` }, strikes, crew(p => ({ badge: p in s.votes ? '✓' : '', cls: p in s.votes ? 'done' : 'muted' })), force('Count the votes now', 'Count now? Missing votes count as no.')];
    if (s.phase === 'voted') main = [{ t: 'big', label: names(ctx, s.last.team), text: s.last.ok ? '👍 Team approved' : '👎 Team rejected', sub: s.last.ok ? 'They’re going in…' : 'The next leader tries.', color: s.last.ok ? '#2fe07a' : MOLE },
      { t: 'row', children: [[{ t: 'list', title: `Yes (${s.last.yes.length})`, items: s.last.yes.map(p => ({ text: ctx.name(p), color: ctx.color(p) })) }], [{ t: 'list', title: `No (${s.last.no.length})`, items: s.last.no.map(p => ({ text: ctx.name(p), color: ctx.color(p) })) }]] }];
    if (s.phase === 'job') main = [{ t: 'big', label: job, text: '🤫 The job is on…', sub: `${names(ctx, s.team)}: do it right, or sabotage it, on your phone.` }, crew(p => ({ cls: s.team.includes(p) ? (p in s.cards ? 'done' : '') : 'muted', badge: s.team.includes(p) ? (p in s.cards ? '✓' : '…') : '' }))];
    if (s.phase === 'result') { const j = s.jobs[s.jobs.length - 1]; main = [{ t: 'big', label: JOBS[s.jobs.length - 1], text: j.ok ? '💰 Clean getaway!' : '🚨 Sabotaged!', sub: j.bad ? `${j.bad} of ${j.team.length} sabotaged it: ${names(ctx, j.team)}` : `Nobody touched a thing. Or did they just wait?`, color: j.ok ? '#2fe07a' : MOLE }]; }
    if (s.phase === 'guess') main = [{ t: 'big', label: 'The Crew has three clean jobs, but…', text: '🐀 Who is the Insider?', sub: `Moles, show yourselves and talk it over out loud. ${ctx.name(finger(s))} gives the final answer. Get it right and you steal the win.`, color: MOLE }, crew(p => ({ badge: isMole(s, p) ? 'MOLE' : '', cls: isMole(s, p) ? 'done' : '' }))];
    return { title, components: [track(s)].concat(main, [log]) };
  },

  phone(s, pid, ctx) {
    const title = 'The Inside Job', host = ctx.isHost(pid);
    if (s.phase === 'setup') return { title, components: host ? [{ t: 'h', text: 'Set up the heist', sub: `${s.pids.length} players, ${MOLES[s.pids.length] || '?'} Moles` }, setup(s), startBtn] : [{ t: 'big', text: '🕶️ The Inside Job', sub: 'Your secret role is coming. Keep your screen to yourself.' }] };
    const R = ROLES[s.roles[pid]], k = known(s, pid);
    const me = { t: 'big', label: R.side === 'mole' ? 'You’re with the Moles' : 'You’re on the Crew', text: `${R.icon} ${R.name}`, sub: R.text, color: R.side === 'mole' ? MOLE : CREW };
    const know = k ? { t: 'list', title: k.label, items: k.who.map(p => ({ text: ctx.name(p), color: ctx.color(p) })), empty: 'Nobody' } : null;
    if (s.phase === 'over') return { title: 'Game over', components: [{ t: 'big', label: 'Game over', text: !s.winner ? 'Game stopped' : s.winner === R.side ? 'You win! 🏆' : 'You lose', sub: s.why }, host ? { t: 'buttons', items: [{ label: 'Play again', cls: 'primary', act: { type: 'begin' } }] } : null] };
    if (s.phase === 'roles') return { title, components: [me, know, s.ready[pid] ? { t: 'p', text: 'Waiting for the others…', cls: 'muted' } : { t: 'buttons', items: [{ label: 'Got it', cls: 'primary', act: { type: 'ready' } }] }] };
    const c = [];
    if (s.phase === 'pick' && pid === leader(s)) {
      c.push({ t: 'choice', title: `Your turn: pick ${size(s)} for ${JOBS[s.jobs.length]}`, items: s.pids.map(p => ({ label: ctx.name(p), color: ctx.color(p), selected: s.team.includes(p), act: { type: 'toggle', p } })) },
        { t: 'buttons', items: [{ label: s.team.length === size(s) ? 'Put it to a vote' : `Pick ${size(s) - s.team.length} more`, cls: 'primary', disabled: s.team.length !== size(s), act: { type: 'propose' } }] });
      return { title: 'Your turn', components: c.concat(me, know) };
    }
    if (s.phase === 'vote') {
      c.push({ t: 'big', label: `${ctx.name(leader(s))} wants to send`, text: names(ctx, s.team), sub: pid in s.votes ? 'Voted. You can still change it.' : 'Do you trust them?' },
        { t: 'choice', cols: 2, items: [{ label: '👍 Yes', selected: s.votes[pid] === true, act: { type: 'vote', yes: true } }, { label: '👎 No', selected: s.votes[pid] === false, act: { type: 'vote', yes: false } }] });
    } else if (s.phase === 'job' && s.team.includes(pid)) {
      c.push(pid in s.cards ? { t: 'big', text: '🤐 Done', sub: 'Waiting for the rest of the team.' } : { t: 'h', text: JOBS[s.jobs.length], sub: 'Everyone sees these same buttons. Nobody finds out who tapped what.' });
      if (!(pid in s.cards)) c.push({ t: 'choice', cols: 2, items: [{ label: '💰 Do it right', act: { type: 'play', card: 'good' } }, { label: '💣 Sabotage', act: { type: 'play', card: 'bad' } }] });
    } else if (s.phase === 'guess') {
      if (pid === finger(s)) c.push({ t: 'choice', title: 'Talk with the other Moles, then tap the Insider', items: s.pids.filter(p => !isMole(s, p)).map(p => ({ label: ctx.name(p), color: ctx.color(p), act: { type: 'guess', p }, confirm: `Is ${ctx.name(p)} the Insider? You only get one guess.` })) });
      else c.push({ t: 'big', text: isMole(s, pid) ? '🐀 Who is the Insider?' : '😐 Give nothing away', sub: isMole(s, pid) ? `Talk it over. ${ctx.name(finger(s))} gives the answer.` : 'The Moles are guessing who the Insider is.' });
    } else c.push({ t: 'big', text: s.phase === 'pick' ? `${ctx.name(leader(s))} is picking` : s.phase === 'job' ? 'The job is on…' : 'Look at the TV', sub: s.phase === 'pick' ? `A team of ${size(s)}. Speak up!` : '' });
    return { title, components: c.concat({ t: 'p', cls: 'muted', text: `You are ${R.icon} ${R.name}` + (k && k.who.length ? `. ${k.label}: ${names(ctx, k.who)}` : '') }) };
  },
};
