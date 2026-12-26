// Secret Agenda: everyone has a hidden mission. Pull it off without getting spotted.
const N = require('../num'); const MINS = N.R(3, 180, { stops: [3, 5, 10, 15, 20, 30, 45, 60, 90, 120, 180], unit: 'min' });
const MISSIONS = [
  'Get someone to say “banana”', 'Get someone to say your name', 'Get someone to ask you what time it is',
  'Get someone to high-five you', 'Make someone laugh out loud', 'Get someone to stand up',
  'Get someone to say a colour', 'Get someone to say a number bigger than 100', 'Get someone to touch their face',
  'Get someone to ask you a question about food', 'Get someone to say “yes” three times', 'Get two people to say the same word at once',
  'Get someone to hum or sing', 'Get someone to say the name of an animal', 'Get someone to say “why”',
  'Get someone to clap', 'Get someone to mention the weather', 'Get someone to say “I don’t know”',
  'Get someone to pass you something', 'Get someone to give you a compliment', 'Get someone to say a country’s name',
  'Get someone to tell you about their day', 'Get someone to yawn', 'Get someone to say “seriously?”',
  'Get someone to agree with an obviously wrong fact', 'Get someone to point at something', 'Get someone to say “sorry”',
  'Get someone to name a movie', 'Get someone to say “wait”', 'Get someone to check their phone',
  'Get someone to cross their arms', 'Get someone to say “exactly”', 'Get someone to repeat what you said',
  'Get someone to say a day of the week', 'Get someone to whisper', 'Get someone to do a thumbs up',
  'Get someone to name a superhero', 'Get someone to say “never”', 'Get someone to tell a joke',
  'Get someone to say a type of fruit', 'Get someone to ask “are you okay?”', 'Get someone to shrug',
];
const COMPLETE = 3, CATCH = 2, CAUGHT = -1, WRONG = -1, COOLDOWN = 45000;

function deal(s, pid, ctx) {
  const taken = new Set(Object.values(s.missions));
  const options = MISSIONS.filter(m => !taken.has(m) && m !== s.missions[pid]);
  s.missions[pid] = ctx.pick(options.length ? options : MISSIONS);
}
function feed(s, ctx, text, cls) { s.feed.unshift({ text, cls, at: ctx.now() }); s.feed = s.feed.slice(0, 12); }

module.exports = {
  id: 'agenda', mood: 'bluff', name: 'Secret Agenda', tagline: 'Sneaky missions while you hang out', min: 3, max: 16, about: 'Everyone gets a secret mission to pull off during normal conversation: get someone to say a word, make the room laugh, swap seats. Catch others in the act before they finish.', time: '10–30 min',

  create(pids, ctx) {
    const s = { pids, scores: {}, missions: {}, done: {}, draft: {}, cooldown: {}, feed: [], phase: 'intro', ends: 0, minutes: 10 };
    pids.forEach(p => { s.scores[p] = 0; s.done[p] = 0; deal(s, p, ctx); });
    return s;
  },

  remove(s, pid) { s.pids = s.pids.filter(p => p !== pid); },

  action(s, pid, m, ctx) {
    if (m.type === 'start' && s.phase === 'intro') { s.phase = 'play'; s.ends = ctx.now() + s.minutes * 60000; return; }
    if (m.type === 'minutes' && s.phase === 'intro') { s.minutes = N.fit(m.v !== undefined ? m.v : s.minutes + m.delta, MINS) || s.minutes; return; }   // delta: choices kept by older versions
    if (m.type === 'extend' && s.phase === 'play') { s.ends += 5 * 60000; return; }
    if (m.type === 'again' && s.phase === 'over') { Object.assign(s, module.exports.create(s.pids, ctx), { minutes: s.minutes }); return; }
    if (pid === 'tv' || s.phase !== 'play') return;
    if (m.type === 'complete') {
      const was = s.missions[pid];
      s.scores[pid] += COMPLETE; s.done[pid]++;
      feed(s, ctx, `✅ ${ctx.name(pid)} completed “${was}” (+${COMPLETE})`, 'good');
      deal(s, pid, ctx);
      delete s.draft[pid];
      return;
    }
    if (m.type === 'skip') {
      s.scores[pid] -= 1;
      deal(s, pid, ctx);
      return;
    }
    if (m.type === 'target') {
      if (m.target === pid || !s.pids.includes(m.target)) return;
      if ((s.cooldown[pid] || 0) > ctx.now()) return 'You’re still cooling down from a wrong guess';
      const decoys = ctx.shuffle(MISSIONS.filter(x => x !== s.missions[m.target])).slice(0, 3);
      s.draft[pid] = { target: m.target, options: ctx.shuffle(decoys.concat([s.missions[m.target]])) };
      return;
    }
    if (m.type === 'cancel') { delete s.draft[pid]; return; }
    if (m.type === 'guess') {
      const d = s.draft[pid];
      if (!d) return;
      delete s.draft[pid];
      if (s.missions[d.target] === m.mission) {
        s.scores[pid] += CATCH; s.scores[d.target] += CAUGHT;
        feed(s, ctx, `🚨 ${ctx.name(pid)} busted ${ctx.name(d.target)}: “${m.mission}”`, 'bad');
        deal(s, d.target, ctx);
        // anyone else mid-guess on that player now has a stale list
        for (const [k, v] of Object.entries(s.draft)) if (v.target === d.target) delete s.draft[k];
      } else {
        s.scores[pid] += WRONG;
        s.cooldown[pid] = ctx.now() + COOLDOWN;
        feed(s, ctx, `❌ ${ctx.name(pid)} wrongly accused ${ctx.name(d.target)} (${WRONG})`, 'muted');
      }
    }
  },

  tick(s, ctx) {
    if (s.phase === 'play' && ctx.now() >= s.ends) s.phase = 'over';
  },

  tv(s, ctx) {
    const board = { t: 'list', title: 'Scores', items: s.pids.slice().sort((a, b) => s.scores[b] - s.scores[a]).map(p => ({ text: ctx.name(p), color: ctx.color(p), sub: `${s.done[p]} mission${s.done[p] === 1 ? '' : 's'} done`, right: s.scores[p] })) };
    if (s.phase === 'intro') {
      return { title: 'Secret Agenda', components: [
        { t: 'big', label: 'Secret Agenda', text: '🤫 Everyone has a secret mission', sub: 'Check your phone. Sneak your mission into conversation. Pulled it off? Tap “Done” (honour system!). Suspect someone? Accuse them and guess their mission.' },
        { t: 'list', items: [
          { text: 'Complete your mission', right: `+${COMPLETE}` }, { text: 'Catch someone (guess their mission)', right: `+${CATCH}` },
          { text: 'Get caught', right: `${CAUGHT}` }, { text: 'Wrong accusation', right: `${WRONG}` }, { text: 'Swap a mission you hate', right: '-1' },
        ] },
        { t: 'card', children: [N.num('How long', s.minutes, MINS, { type: 'minutes' })] },
        { t: 'buttons', items: [{ label: 'Start', cls: 'primary', act: { type: 'start' } }] },
        { t: 'p', text: 'Tip: play this while you do something else: eat, chat, or play another game!', cls: 'muted' },
      ] };
    }
    if (s.phase === 'play') {
      return { title: 'Secret Agenda', components: [
        { t: 'row', children: [
          [{ t: 'timer', label: 'Time left', endsAt: s.ends, big: true }, board, { t: 'buttons', small: true, items: [{ label: '+5 minutes', act: { type: 'extend' } }] }],
          [{ t: 'list', title: 'Live feed', items: s.feed.map(f => ({ text: f.text, cls: f.cls === 'muted' ? 'muted' : '' })), empty: 'Nothing yet… everyone is acting suspiciously normal.' }],
        ] },
      ] };
    }
    const top = s.pids.slice().sort((a, b) => s.scores[b] - s.scores[a])[0];
    return { title: 'Secret Agenda', components: [
      { t: 'big', label: 'Time’s up!', text: `🏆 ${ctx.name(top)}`, sub: 'Best secret agent', color: ctx.color(top) },
      board,
      { t: 'list', title: 'Unfinished missions', items: s.pids.map(p => ({ text: ctx.name(p), sub: s.missions[p], color: ctx.color(p) })) },
      { t: 'buttons', items: [{ label: 'Play again', cls: 'primary', act: { type: 'again' } }] },
    ] };
  },

  phone(s, pid, ctx) {
    const mission = { t: 'big', label: 'Your secret mission', text: s.missions[pid], color: '#ba68c8' };
    if (s.phase === 'intro') return { title: 'Secret Agenda', components: [mission, { t: 'p', text: 'Keep it secret! The game starts when the timer does.', cls: 'muted' }, { t: 'buttons', items: [{ label: `Start (${s.minutes} min)`, cls: 'primary', act: { type: 'start' } }] }] };
    if (s.phase === 'over') {
      const rank = s.pids.slice().sort((a, b) => s.scores[b] - s.scores[a]).indexOf(pid) + 1;
      return { title: 'Done', components: [{ t: 'big', label: 'Final score', text: String(s.scores[pid]), sub: `You placed #${rank}` }, { t: 'buttons', items: [{ label: 'Play again', cls: 'primary', act: { type: 'again' } }] }] };
    }
    const d = s.draft[pid];
    if (d) {
      return { title: 'Accuse', components: [
        { t: 'h', text: `What is ${ctx.name(d.target)}’s mission?`, sub: `Right: +${CATCH} for you, ${CAUGHT} for them. Wrong: ${WRONG} and a short cooldown.` },
        { t: 'choice', items: d.options.map(o => ({ label: o, act: { type: 'guess', mission: o } })) },
        { t: 'buttons', items: [{ label: 'Cancel', cls: 'ghost', act: { type: 'cancel' } }] },
      ] };
    }
    const cool = (s.cooldown[pid] || 0) > ctx.now();
    return { title: 'Secret Agenda', components: [
      mission,
      { t: 'buttons', items: [{ label: 'I did it! ✅', cls: 'good huge', act: { type: 'complete' }, confirm: 'Did you really complete it? (Honour system!)' }] },
      { t: 'p', text: `Score: ${s.scores[pid]}`, cls: 'muted' },
      cool ? { t: 'timer', label: 'Can accuse again in', endsAt: s.cooldown[pid] } : { t: 'choice', title: 'Suspect someone? Accuse them', items: s.pids.filter(p => p !== pid).map(p => ({ label: ctx.name(p), color: ctx.color(p), act: { type: 'target', target: p } })) },
      { t: 'buttons', small: true, items: [{ label: 'Swap my mission (−1)', cls: 'ghost', act: { type: 'skip' }, confirm: 'Swap for a new mission? Costs 1 point.' }] },
    ] };
  },
};
