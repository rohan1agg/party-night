// Sip Roulette: a drinking game that runs in the background of a party.
// Every few minutes the wheel spins and lands on a player with a fate (drink, give sips, make a rule, a question…).
// A table rule stays in force until the next new rule. Anyone can report a rule-breaker; the group votes.
// "Sips" can always be water, a dare or a push-up: the game only keeps count.

const N = require('../num');
const RULES = {
  chill: [
    'No first names: call people by a nickname',
    'Drink with your other hand',
    'No pointing at anyone',
    'Say “cheers” before every sip',
    'No saying “drink”, “sip” or “shot”',
    'Speak in a whisper whenever you ask a question',
    'Every sentence must start with “Captain,”',
    'Thumb on the table: last one to copy whoever does it sips',
    'No swearing',
    'Compliment someone before you speak',
    'Rhyme the last word of whoever spoke before you',
    'You must stand up to sip',
    'No phones in hand (except to play)',
    'Say “please” when you ask anything',
    'Laugh like a villain whenever someone sips',
  ],
  spicy: [
    'No saying “yes” or “no”',
    'Everyone must keep eye contact when talking',
    'Use only your opposite hand for everything',
    'Talk in an accent until the next rule',
    'Questions only: answer a question with a question',
    'Anyone who says a number sips',
    'No laughing',
    'Add “…in bed” to the end of every sentence',
    'Every time someone sips, the person on their left does too',
    'Must clink glasses with someone before sipping',
    'You can only speak in song lyrics you make up',
    'Speak in the third person',
  ],
};

const QUESTIONS = {
  chill: [
    'What’s the most embarrassing song on your playlist?',
    'Who here would survive longest on a desert island?',
    'What’s your worst cooking disaster?',
    'What’s the weirdest thing you believed as a kid?',
    'Which person here would you swap lives with for a day?',
    'What’s the last lie you told?',
    'What’s your most useless talent? Show it.',
    'Describe your last date in three words.',
    'What’s the worst gift you’ve ever received?',
    'Who here is most likely to become famous, and for what?',
  ],
  spicy: [
    'Who in this room would you call at 3 a.m. for help hiding something?',
    'What’s the most trouble you’ve ever been in?',
    'Read out your last sent text (or drink double).',
    'Who here gives the worst advice?',
    'What’s your biggest red flag?',
    'Who was your most embarrassing crush?',
    'What’s something you’ve never told your parents?',
    'Show the last photo in your camera roll (or drink double).',
  ],
};

// fates on the wheel; weight = how often
const FATES = [
  { id: 'drink1', w: 4, text: 'Take 1 sip', sips: 1 },
  { id: 'drink2', w: 3, text: 'Take 2 sips', sips: 2 },
  { id: 'give2', w: 3, text: 'Give out 2 sips', give: 2 },
  { id: 'give3', w: 2, text: 'Give out 3 sips', give: 3 },
  { id: 'rule', w: 3, text: 'Make a new table rule' },
  { id: 'question', w: 3, text: 'Answer the question or take 2' },
  { id: 'cheers', w: 2, text: 'Cheers! Everyone takes a sip' },
  { id: 'buddy', w: 2, text: 'Pick a drinking buddy: they sip whenever you do, until the next spin' },
  { id: 'safe', w: 2, text: 'Safe! Nothing happens' },
  { id: 'waterfall', w: 1, text: 'Waterfall! Everyone drinks until you stop' },
];

const SPIN_MS = 5200;
const VOTE_MS = 25000;
const minutes = N.R(1, 60, { stops: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 15, 20, 30, 45, 60], unit: 'min' });

function weighted(ctx, list) {
  let r = ctx.rint(0, list.reduce((a, f) => a + f.w, 0) - 1);
  for (const f of list) { r -= f.w; if (r < 0) return f; }
  return list[0];
}
// Simple mode: no rules, questions or buddies. The wheel picks someone and they drink.
const SIMPLE = [
  { id: 'sip', w: 7, text: 'Take a sip', sips: 1 },
  { id: 'shot', w: 2, text: 'Down a shot', sips: 1, shot: true },
];
const HOUR = 3600000, LIMITS = N.R(1, 30, { words: { 0: 'No limit' }, unit: 'times' });
const lastHour = (s, p, now) => (s.drawn[p] || []).filter(t => now - t < HOUR);
// Who's next: like drawing names from a hat. Everyone comes up once before anyone comes up again, never the
// same person twice in a row, and nobody more often per hour than the house rule allows.
function drawPlayer(s, ctx) {
  const now = ctx.now(), ok = s.pids.filter(p => !s.limit || lastHour(s, p, now).length < s.limit);
  if (!ok.length) return null;
  s.bag = s.bag.filter(p => s.pids.includes(p));
  let from = s.bag.filter(p => ok.includes(p));
  if (!from.length) { s.bag = s.pids.slice(); from = ok; }
  if (from.length > 1) from = from.filter(p => p !== s.lastWho);
  const who = ctx.pick(from);
  s.bag = s.bag.filter(p => p !== who); s.lastWho = who;
  s.drawn[who] = lastHour(s, who, now).concat(now);
  return who;
}
function addSips(s, p, n) { if (s.pids.includes(p)) s.tally[p] = (s.tally[p] || 0) + n; const b = s.buddy && s.buddy.of === p ? s.buddy.with : null; if (b && s.pids.includes(b)) s.tally[b] = (s.tally[b] || 0) + n; }
function log(s, t) { s.log.unshift(t); s.log = s.log.slice(0, 8); }

function spin(s, ctx) {
  const who = drawPlayer(s, ctx);
  if (!who) {                                          // everyone is at the hourly limit: the wheel rests
    log(s, '💧 Everyone has reached the hourly limit. Water round!');
    s.nextSpin = ctx.now() + s.every * 60000; return 'Everyone has reached the hourly limit. Have some water!';
  }
  const fate = weighted(ctx, s.simple ? SIMPLE : FATES);
  s.spinSeq = (s.spinSeq || 0) + 1;
  s.spin = { id: s.spinSeq, at: ctx.now(), who, target: s.pids.indexOf(who), order: s.pids.slice(), fate: fate.id, stage: 'spinning', given: {}, question: null };
  if (fate.id === 'question') s.spin.question = ctx.pick(QUESTIONS[s.intensity].concat(s.intensity === 'spicy' ? QUESTIONS.chill : []));
  s.phase = 'spin';
  if (s.buddy) s.buddy = null; // buddies last until the next spin
}
function fateOf(s) { return FATES.concat(SIMPLE).find(f => f.id === s.spin.fate); }

function land(s, ctx) {
  const f = fateOf(s), who = s.spin.who;
  s.phase = 'fate';
  s.spin.stage = 'landed';
  if (f.sips) { addSips(s, who, f.sips); log(s, `🎯 ${ctx.name(who)}: ${f.text.toLowerCase()}`); }
  else if (f.id === 'cheers') { s.pids.forEach(p => addSips(s, p, 1)); log(s, '🥂 Cheers! Everyone took a sip'); }
  else if (f.id === 'safe') log(s, `😇 ${ctx.name(who)} is safe`);
  else if (f.id === 'waterfall') { s.pids.forEach(p => addSips(s, p, 3)); log(s, `🌊 Waterfall started by ${ctx.name(who)}`); }
}

function finishFate(s, ctx) {
  s.phase = 'idle';
  s.nextSpin = ctx.now() + s.every * 60000;
}

module.exports = {
  id: 'sips', mood: 'drinks', name: 'Sip Roulette', tagline: 'Spinning wheel, table rules, sip tally (water counts)', min: 3, max: 20, about: 'Spin the wheel for dares, rules and sips. The TV keeps the tally, and water always counts. Play gently and only if everyone wants to.', time: 'As long as you like',

  create(pids, ctx) {
    const tally = {}; pids.forEach(p => { tally[p] = 0; });
    return { pids, phase: 'setup', intensity: 'chill', simple: false, limit: 5, drawn: {}, bag: [], lastWho: null, bg: false, every: 4, tally, rule: null, spin: null, report: null, reportSeq: 0, buddy: null, nextSpin: 0, log: [] };
  },

  okState: (s) => !!s.drawn && Array.isArray(s.bag),

  remove(s, pid, ctx) {
    s.pids = s.pids.filter(p => p !== pid);
    if (s.spin && s.spin.who === pid && (s.phase === 'spin' || s.phase === 'fate')) finishFate(s, ctx);
    if (s.report && (s.report.target === pid || s.report.by === pid)) s.report = null;
    if (s.buddy && (s.buddy.of === pid || s.buddy.with === pid)) s.buddy = null;
  },

  action(s, pid, m, ctx) {
    const host = ctx.isHost(pid);
    if (m.type === 'set') {
      if (!host) return 'Only the TV or VIP can change settings';
      if (m.key === 'intensity' && Object.prototype.hasOwnProperty.call(RULES, m.value)) s.intensity = m.value;
      if (m.key === 'simple' && s.phase === 'setup') s.simple = !!m.value;
      if (m.key === 'limit' && N.fit(m.value, LIMITS) !== null) s.limit = Number(m.value);
      if (m.key === 'every' && N.fit(m.value, minutes)) { s.every = Number(m.value); if (s.phase === 'idle') s.nextSpin = ctx.now() + s.every * 60000; }
      return;
    }
    if (m.type === 'begin' && s.phase === 'setup') {
      if (!host) return;
      if (!s.simple) { s.rule = { text: ctx.pick(RULES[s.intensity]), by: null }; log(s, `📜 First rule: ${s.rule.text}`); }
      s.phase = 'idle'; s.nextSpin = ctx.now() + 8000; return;
    }
    if (m.type === 'spinnow') { if (!host) return; if (s.phase === 'idle' && s.pids.length) return spin(s, ctx); return; }
    if (m.type === 'newrule' && host && !s.simple && s.phase === 'idle') { s.rule = { text: ctx.pick(RULES[s.intensity].filter(r => !s.rule || r !== s.rule.text)), by: null }; log(s, `📜 New rule: ${s.rule.text}`); return; }

    // the player the wheel picked finishes their fate
    if (s.phase === 'fate' && pid === s.spin.who) {
      const f = fateOf(s);
      if (m.type === 'give' && f.give) {
        const t = m.target; if (!s.pids.includes(t)) return;
        const used = Object.values(s.spin.given).reduce((a, b) => a + b, 0);
        if (used >= f.give) return;
        s.spin.given[t] = (s.spin.given[t] || 0) + 1; addSips(s, t, 1);
        if (used + 1 >= f.give) { log(s, `🎁 ${ctx.name(pid)} gave sips to ${Object.entries(s.spin.given).map(([p, n]) => `${ctx.name(p)} ×${n}`).join(', ')}`); finishFate(s, ctx); }
        return;
      }
      if (m.type === 'rule' && f.id === 'rule') {
        const text = String(m.values && m.values.rule || '').trim().slice(0, 90);
        if (!text) return 'Type a rule (or tap “Random rule”)';
        s.rule = { text, by: pid }; log(s, `📜 ${ctx.name(pid)}’s rule: ${text}`); finishFate(s, ctx); return;
      }
      if (m.type === 'randomrule' && f.id === 'rule') { s.rule = { text: ctx.pick(RULES[s.intensity]), by: pid }; log(s, `📜 New rule: ${s.rule.text}`); finishFate(s, ctx); return; }
      if (m.type === 'answered' && f.id === 'question') { log(s, `🗣️ ${ctx.name(pid)} answered the question`); finishFate(s, ctx); return; }
      if (m.type === 'skipq' && f.id === 'question') { addSips(s, pid, 2); log(s, `🤐 ${ctx.name(pid)} dodged the question: 2 sips`); finishFate(s, ctx); return; }
      if (m.type === 'buddy' && f.id === 'buddy') {
        if (!s.pids.includes(m.target) || m.target === pid) return 'Pick someone else';
        s.buddy = { of: pid, with: m.target }; log(s, `👯 ${ctx.name(m.target)} is ${ctx.name(pid)}’s drinking buddy`); s.phase = 'idle'; s.nextSpin = ctx.now() + s.every * 60000; return;
      }
    }
    if (m.type === 'done' && s.phase === 'fate' && (host || pid === s.spin.who)) { finishFate(s, ctx); return; }

    // report a rule-breaker: the others vote
    if (m.type === 'report' && s.rule && (s.phase === 'idle' || s.phase === 'fate') && !s.report) {
      if (pid === 'tv' || !s.pids.includes(m.target) || m.target === pid) return 'Pick someone else';
      s.report = { id: ++s.reportSeq, by: pid, target: m.target, votes: {}, ends: ctx.now() + VOTE_MS };
      return;
    }
    if (m.type === 'vote' && s.report) {
      if (pid === 'tv' || pid === s.report.target || pid === s.report.by) return;
      s.report.votes[pid] = !!m.yes;
      const voters = s.pids.filter(p => p !== s.report.target && p !== s.report.by);
      if (voters.every(p => s.report.votes[p] !== undefined)) this.tick(s, ctx, true);
    }
  },

  tick(s, ctx, closeVote) {
    const now = ctx.now();
    if (s.report && (closeVote || now >= s.report.ends)) {
      const r = s.report, yes = Object.values(r.votes).filter(Boolean).length, no = Object.values(r.votes).length - yes;
      if (yes > no) { addSips(s, r.target, 2); log(s, `🚨 ${ctx.name(r.target)} broke the rule: 2 sips`); }
      else { addSips(s, r.by, 1); log(s, `🙄 ${ctx.name(r.by)}’s report was thrown out: 1 sip`); }
      s.report = null;
    }
    if (s.phase === 'idle' && now >= s.nextSpin && !s.report && s.pids.length) spin(s, ctx);
    else if (s.phase === 'spin' && now >= s.spin.at + SPIN_MS) land(s, ctx);
    else if (s.phase === 'fate') {
      const f = fateOf(s);
      // fates that need nothing from the player end on their own after a moment
      if ((f.sips || f.id === 'cheers' || f.id === 'safe' || f.id === 'waterfall') && now >= s.spin.at + SPIN_MS + (s.bg ? 6000 : 9000)) finishFate(s, ctx);
      else if (s.bg && now >= s.spin.at + SPIN_MS + 45000) finishFate(s, ctx);   // never hold up the other game for long
    }
  },

  tv(s, ctx) {
    const tally = { t: 'list', title: 'Sip tally', items: s.pids.slice().sort((a, b) => s.tally[b] - s.tally[a]).map((p, i) => ({ text: ctx.name(p) + (i === 0 && s.tally[p] ? ' 👑' : ''), color: ctx.color(p), right: s.tally[p] || 0, sub: s.buddy && s.buddy.with === p ? `${ctx.name(s.buddy.of)}’s buddy` : '' })) };
    const seg = (key, label, opts) => ({ t: 'seg', label, items: opts.map(([value, l, sub]) => ({ label: l, sub, selected: s[key] === value, act: { type: 'set', key, value } })) });
    const settings = [
      s.phase === 'setup' ? seg('simple', 'How to play', [[false, '🎡 Full', 'rules, dares, questions'], [true, '🥤 Simple', 'just a sip or a shot']]) : null,
      s.simple ? null : { t: 'seg', label: 'Vibe', items: [{ label: '😌 Chill', selected: s.intensity === 'chill', act: { type: 'set', key: 'intensity', value: 'chill' } }, { label: '🌶️ Spicy', selected: s.intensity === 'spicy', act: { type: 'set', key: 'intensity', value: 'spicy' } }] },
      N.num('Spin the wheel every', s.every, minutes, { type: 'set', key: 'every' }, { name: 'value' }),
      N.num('Most picks for one person', s.limit, LIMITS, { type: 'set', key: 'limit' }, { name: 'value', sub: 'In an hour' }),
    ];
    if (s.phase === 'setup') {
      return { title: 'Sip Roulette', components: [
        { t: 'big', label: 'Sip Roulette', text: '🎡 Spin, sip, repeat', sub: s.simple ? 'Every few minutes the wheel picks someone: take a sip or down a shot. That’s it. Water always counts. Look after each other!' : 'Every few minutes the wheel picks someone and a fate. There’s always a table rule: break it and anyone can report you from their phone. Not drinking? Water, a dare or a push-up counts. Look after each other!' },
        { t: 'card', children: settings },
        { t: 'buttons', items: [{ label: 'Start the night', cls: 'primary', act: { type: 'begin' } }] },
      ] };
    }
    const comps = [];
    if (s.report) {
      const r = s.report, voters = s.pids.filter(p => p !== r.target && p !== r.by);
      comps.push({ t: 'card', cls: 'away', children: [
        { t: 'big', label: 'Rule-breaker reported!', text: `${ctx.name(r.by)} says ${ctx.name(r.target)} broke the rule`, sub: `“${s.rule ? s.rule.text : ''}” · vote on your phones`, color: '#ffb020' },
        { t: 'timer', endsAt: r.ends },
        { t: 'p', text: `${Object.keys(r.votes).length} of ${voters.length} voted`, cls: 'muted' },
      ] });
    }
    if (s.phase === 'spin' || s.phase === 'fate') {
      const f = fateOf(s), sp = s.spin;
      comps.push({ t: 'wheel', items: sp.order.map(p => ({ label: ctx.name(p), color: ctx.color(p) })), target: sp.target, spinId: sp.id, at: sp.at, ms: SPIN_MS });
      if (s.phase === 'fate') {
        let sub = '';
        if (f.give) sub = `${ctx.name(sp.who)}: hand them out on your phone (${Object.values(sp.given).reduce((a, b) => a + b, 0)} of ${f.give} given)`;
        if (f.id === 'rule') sub = `${ctx.name(sp.who)} is writing the new rule on their phone…`;
        if (f.id === 'question') sub = sp.question;
        if (f.id === 'buddy') sub = `${ctx.name(sp.who)} is choosing on their phone…`;
        comps.push({ t: 'big', label: ctx.name(sp.who), text: f.text, sub, color: ctx.color(sp.who) });
        comps.push({ t: 'buttons', small: true, items: [{ label: 'Done, carry on', cls: 'ghost', act: { type: 'done' } }] });
      }
    } else {
      comps.push({ t: 'row', children: [
        s.simple ? [{ t: 'big', label: 'Simple mode', text: '🥤 Sip or shot', sub: 'Water always counts.', color: '#ffcc33' }] : [{ t: 'big', label: 'Table rule', text: s.rule ? s.rule.text : 'No rule yet', sub: s.rule && s.rule.by ? `Rule by ${ctx.name(s.rule.by)}. Break it and someone can report you.` : 'Break it and someone can report you on their phone.', color: '#ffcc33' }],
        [{ t: 'timer', label: 'Next spin in', endsAt: s.nextSpin, big: true }],
      ] });
      comps.push({ t: 'buttons', items: [{ label: '🎡 Spin now', cls: 'primary', act: { type: 'spinnow' } }].concat(s.simple ? [] : [{ label: 'New random rule', cls: 'ghost', act: { type: 'newrule' } }]) });
    }
    comps.push({ t: 'row', children: [[tally], [{ t: 'list', title: 'Happened', items: s.log.slice(0, 6).map(x => ({ text: x })) }]] });
    if (!s.bg) comps.push({ t: 'card', children: settings });
    return { title: 'Sip Roulette', components: comps };
  },

  phone(s, pid, ctx) {
    const mine = { t: 'big', label: 'Your sips tonight', text: String(s.tally[pid] || 0), sub: s.rule ? `Rule: ${s.rule.text}` : '', color: ctx.color(pid) };
    if (s.phase === 'setup') return { title: 'Sip Roulette', components: [{ t: 'big', text: '🎡 Sip Roulette', sub: 'The VIP is picking the vibe. Water counts as a sip!' }] };
    const comps = [mine];
    // voting on a report
    if (s.report) {
      const r = s.report;
      if (pid === r.target) comps.push({ t: 'banner', cls: 'warn', text: `${ctx.name(r.by)} reported you for breaking the rule! The others are voting…` });
      else if (pid !== r.by) {
        const v = r.votes[pid];
        comps.push({ t: 'card', children: [
          { t: 'h', text: `Did ${ctx.name(r.target)} break the rule?`, sub: `“${s.rule ? s.rule.text : ''}” · reported by ${ctx.name(r.by)}` },
          { t: 'buttons', items: [{ label: '👍 Guilty', cls: v === true ? 'primary' : '', act: { type: 'vote', yes: true } }, { label: '👎 Not guilty', cls: v === false ? 'primary' : '', act: { type: 'vote', yes: false } }] },
        ] });
      } else comps.push({ t: 'banner', cls: 'info', text: 'Your report is being voted on…' });
    }
    // the wheel picked me
    if (s.phase === 'fate' && s.spin.who === pid) {
      const f = fateOf(s), sp = s.spin;
      comps.push({ t: 'big', label: 'The wheel picked you!', text: f.text, sub: f.id === 'question' ? sp.question : '', color: '#ffcc33' });
      const others = s.pids.filter(p => p !== pid);
      if (f.give) {
        const used = Object.values(sp.given).reduce((a, b) => a + b, 0);
        comps.push({ t: 'choice', title: `Tap to give a sip (${f.give - used} left)`, items: others.map(p => ({ label: ctx.name(p), sub: sp.given[p] ? `×${sp.given[p]}` : '', color: ctx.color(p), act: { type: 'give', target: p } })) });
      } else if (f.id === 'rule') {
        comps.push({ t: 'form', key: 'rule', fields: [{ type: 'text', name: 'rule', label: 'Your rule', placeholder: 'e.g. No saying “like”', max: 90, autofocus: true }], submit: { label: 'Set the rule', act: { type: 'rule' } } });
        comps.push({ t: 'buttons', small: true, items: [{ label: 'Random rule', cls: 'ghost', act: { type: 'randomrule' } }] });
      } else if (f.id === 'question') {
        comps.push({ t: 'buttons', items: [{ label: 'I answered it', cls: 'primary', act: { type: 'answered' } }, { label: 'Take 2 sips instead', act: { type: 'skipq' } }] });
      } else if (f.id === 'buddy') {
        comps.push({ t: 'choice', title: 'Your drinking buddy', items: others.map(p => ({ label: ctx.name(p), color: ctx.color(p), act: { type: 'buddy', target: p } })) });
      }
      return { title: 'Your turn!', components: comps };
    }
    if (s.phase === 'spin') comps.push({ t: 'banner', cls: 'info', text: '🎡 The wheel is spinning… watch the TV!' });
    else if (s.phase === 'fate') comps.push({ t: 'banner', cls: 'info', text: `${ctx.name(s.spin.who)}: ${fateOf(s).text}` });
    if (!s.report && s.rule && !s.bg) {
      comps.push({ t: 'choice', title: 'Report a rule-breaker', items: s.pids.filter(p => p !== pid).map(p => ({ label: ctx.name(p), color: ctx.color(p), act: { type: 'report', target: p }, confirm: `Report ${ctx.name(p)} for breaking the rule?` })) });
    }
    return { title: 'Sip Roulette', components: comps };
  },
};
