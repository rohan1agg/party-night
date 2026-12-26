// Hot Potato: answer a quick question to pass the bomb before it blows.
const LIVES = 3;
const rule = require('../variants').of('potato');
const PACKS = require('../packs/index');
// question categories: maths is made up on the spot, the rest are content packs (built-in and the host's own)
const cats = () => [{ id: 'math', name: 'Maths', icon: '➗' }].concat(PACKS.BUILTIN.potato, PACKS.mine('potato'));

function mathQuestion(ctx) {
  const t = ctx.pick(['+', '−', '×']);
  let x, y, ans;
  if (t === '+') { x = ctx.rint(5, 60); y = ctx.rint(5, 40); ans = x + y; }
  else if (t === '−') { x = ctx.rint(20, 90); y = ctx.rint(3, x - 1); ans = x - y; }
  else { x = ctx.rint(2, 12); y = ctx.rint(2, 12); ans = x * y; }
  const w = new Set();
  while (w.size < 3) { const d = ans + ctx.pick([-10, -2, -1, 1, 2, 10, t === '×' ? x : 3]); if (d !== ans && d >= 0) w.add(String(d)); }
  return [`${x} ${t} ${y} = ?`, String(ans), [...w]];
}
function makeQuestion(ctx, s) {
  const all = cats(), on = all.filter(c => s.cats.includes(c.id));
  const cat = ctx.pick(on.length ? on : all);
  let it;
  if (cat.id === 'math') it = mathQuestion(ctx);
  else {                                               // no repeats until a category runs dry
    let left = cat.items.filter(x => !s.used.includes(x[0] + x[1]));
    if (!left.length) { const keys = cat.items.map(x => x[0] + x[1]); s.used = s.used.filter(k => !keys.includes(k)); left = cat.items; }
    it = ctx.pick(left); s.used.push(it[0] + it[1]);
  }
  return { q: it[0], a: it[1], cat: `${cat.icon} ${cat.name}`, options: ctx.shuffle([it[1]].concat(it[2])) };
}
function catPicker(s) {
  return { t: 'seg', label: 'Questions about (pick any)', items: [{ label: '🔀 Mix', sub: 'everything', selected: !s.cats.length, act: { type: 'cat', id: 'mix' } }]
    .concat(cats().map(c => ({ label: `${c.icon} ${c.name}`, selected: s.cats.includes(c.id), act: { type: 'cat', id: c.id } }))) };
}

// optional drinking rules. Water always counts.
const DRINK_RULES = 'Hold the bomb when it blows: 2 sips. Lose your last life: 3. The winner hands out 3. Water counts too.';
const drinkPicker = (s) => ({ t: 'seg', label: 'Drinking rules', items: [[false, 'Off'], [true, '🍻 On', '2 sips a boom, 3 when you’re out']].map(([v, label, sub]) => ({ label, sub, selected: !!s.drinks === v, act: { type: 'drinks', v } })) });
const sips = (s) => (s.boom.out ? 3 : 2);

// why: 'time' or 'wrong'. After a wrong answer that only cost them time, say so too.
function explode(s, ctx, why) {
  s.lives[s.holder]--;
  s.boom = { who: s.holder, out: s.lives[s.holder] <= 0, why, slip: why === 'time' && !!s.wrong };
  s.phase = 'boom'; s.until = ctx.now() + 5000;
}
const reason = (s) => (s.boom.why === 'wrong' ? '❌ Wrong answer' : s.boom.why === 'time' ? `⏱ Time ran out${s.boom.slip ? ', after a wrong answer' : ''}` : '');
const clock = (s) => (rule(s, 'fuse') === 'shown' ? { t: 'timer', endsAt: s.fuseStart + s.fuse, big: true } : null);
// how angry the bomb looks: true to the timer when it's shown, no hint of the real end when it's secret
const heat = (s, ctx) => Math.min(1, (ctx.now() - s.fuseStart) / (rule(s, 'fuse') === 'shown' ? s.fuse : 45000));

function alive(s) { return s.pids.filter(p => s.lives[p] > 0); }

function startRound(s, ctx, first) {
  s.round++;
  s.phase = 'live';
  s.holder = first || ctx.pick(alive(s));
  s.from = null;
  s.stage = 'answer';
  s.question = makeQuestion(ctx, s);
  s.lock = 0; s.wrong = false;
  s.fuseStart = ctx.now();
  s.fuse = ctx.rint(20, 45) * 1000;
  s.passes = 0;
}

module.exports = {
  id: 'potato', mood: 'words', also: ['drinks'], name: 'Hot Potato', tagline: 'Answer fast, pass the bomb', min: 3, max: 16, about: 'The bomb starts with someone. Answer your quick question right to throw it on. Hold it when it blows and you lose a life. Last one standing wins.', time: '5–10 min',

  create(pids, ctx) {
    const lives = {};
    pids.forEach(p => { lives[p] = LIVES; });
    return { pids, lives, phase: 'intro', drinks: false, cats: [], used: [], until: 0, round: 0, holder: null, from: null, stage: null, question: null, lock: 0, fuseStart: 0, fuse: 0, passes: 0, boom: null, winner: null };
  },

  action(s, pid, m, ctx) {
    if (s.phase === 'intro') {
      if (!ctx.isHost(pid)) return;
      if (m.type === 'go') startRound(s, ctx);
      if (m.type === 'drinks') s.drinks = !!m.v;
      if (m.type === 'cat') {
        if (m.id === 'mix') s.cats = [];
        else if (cats().some(c => c.id === m.id)) s.cats = s.cats.includes(m.id) ? s.cats.filter(x => x !== m.id) : s.cats.concat(m.id);
      }
      return;
    }
    if (s.phase !== 'live' || pid !== s.holder) return;
    if (m.type === 'answer' && s.stage === 'answer') {
      if (ctx.now() < s.lock) return 'Wait a moment…';
      if (m.value === s.question.a) {
        s.stage = 'pass'; s.wrong = false;
      } else if (rule(s, 'wrong') === 'boom') {
        explode(s, ctx, 'wrong');
      } else {
        s.wrong = true;
        s.lock = ctx.now() + 1500;
        s.question = makeQuestion(ctx, s);
        return 'Wrong! New question…';
      }
    } else if (m.type === 'pass' && s.stage === 'pass') {
      if (m.target === pid || !(s.lives[m.target] > 0)) return 'Pick someone else';
      s.from = pid; s.wrong = false;
      s.holder = m.target;
      s.stage = 'answer';
      s.question = makeQuestion(ctx, s);
      s.passes++;
    }
  },

  remove(s, pid, ctx) {
    s.lives[pid] = 0;
    const left = alive(s);
    if (s.phase === 'over') return;
    if (left.length <= 1) { s.phase = 'over'; s.winner = left[0] || pid; return; }
    if (s.phase === 'live' && s.holder === pid) { s.from = null; s.wrong = false; s.holder = ctx.pick(left); s.stage = 'answer'; s.question = makeQuestion(ctx, s); s.lock = 0; }
    if (s.phase === 'boom' && s.boom && s.boom.who === pid) s.boom.out = true;
  },
  keepsRemoved: true,
  okState: (s) => Array.isArray(s.cats) && Array.isArray(s.used),

  tick(s, ctx) {
    const now = ctx.now();
    if (s.phase === 'live' && now >= s.fuseStart + s.fuse) {
      explode(s, ctx, 'time');
    } else if (s.phase === 'boom' && now >= s.until) {
      const left = alive(s);
      if (left.length <= 1) { s.phase = 'over'; s.winner = left[0] || s.boom.who; }
      else startRound(s, ctx, s.boom.out ? null : s.boom.who);
    }
  },

  tv(s, ctx) {
    const scoreboard = { t: 'players', items: s.pids.map(p => ({ name: ctx.name(p), color: ctx.color(p), sub: s.lives[p] > 0 ? '❤️'.repeat(s.lives[p]) : 'OUT', cls: (s.lives[p] > 0 ? '' : 'dead') + (p === s.holder && s.phase === 'live' ? ' hl' : '') })) };
    if (s.phase === 'intro') {
      return { title: 'Hot Potato', components: [
        { t: 'big', label: 'Hot Potato', text: '💣 Don’t get caught holding it', sub: 'When the bomb is yours, answer the question on your phone, then throw it to anyone' + (rule(s, 'fuse') === 'secret' ? '. The fuse is secret.' : ' before the time runs out.') + (rule(s, 'wrong') === 'boom' ? ' A wrong answer blows it up.' : '') + ' Everyone has 3 lives.' },
        { t: 'card', children: [catPicker(s), drinkPicker(s)] }, s.drinks ? { t: 'p', cls: 'muted', text: `🍻 ${DRINK_RULES}` } : null,
        { t: 'buttons', items: [{ label: 'Start', cls: 'primary', act: { type: 'go' } }] },
        scoreboard,
      ].filter(Boolean) };
    }
    if (s.phase === 'live') {
      const intensity = heat(s, ctx);
      return { title: 'Hot Potato', theme: 'danger', components: [
        { t: 'p', text: `Round ${s.round}`, cls: 'muted' },
        { t: 'bomb', holder: ctx.name(s.holder), color: ctx.color(s.holder), intensity: Math.round(intensity * 10) / 10 },
        clock(s),
        { t: 'banner', text: s.stage === 'pass' ? `${ctx.name(s.holder)} got it right: choosing who to throw it to…` : (s.from ? `${ctx.name(s.from)} threw it to ${ctx.name(s.holder)}!` : `${ctx.name(s.holder)} starts with the bomb!`), cls: 'warn' },
        { t: 'big', text: s.question.q, color: '#ffffff', label: s.stage === 'answer' ? s.question.cat || 'Their question' : 'Answered' },
        scoreboard,
      ].filter(Boolean) };
    }
    if (s.phase === 'boom') {
      return { title: 'BOOM', theme: 'danger', components: [
        { t: 'boom', at: s.until - 5000, text: `${ctx.name(s.boom.who)} exploded!`, sub: (reason(s) ? reason(s) + '. ' : '') + (s.boom.out ? 'They are out of the game.' : `${s.lives[s.boom.who]} ${s.lives[s.boom.who] === 1 ? 'life' : 'lives'} left. They start the next round.`) },
        s.drinks ? { t: 'banner', cls: 'warn', text: `🍻 ${ctx.name(s.boom.who)} drinks ${sips(s)} sips` } : null,
        scoreboard,
      ].filter(Boolean) };
    }
    return { title: 'Hot Potato', components: [
      { t: 'big', label: 'Winner', text: `🏆 ${ctx.name(s.winner)}`, sub: s.drinks ? 'Last one standing! Hand out 3 sips 🍻' : 'Last one standing!', color: ctx.color(s.winner) },
      scoreboard,
    ] };
  },

  phone(s, pid, ctx) {
    const me = { t: 'p', text: `Lives: ${s.lives[pid] > 0 ? '❤️'.repeat(s.lives[pid]) : 'OUT'}`, cls: 'muted' };
    if (s.phase === 'intro') return { title: 'Hot Potato', components: [{ t: 'big', text: 'Get ready!', sub: 'When the bomb is yours: answer, then throw it fast.' }].concat(ctx.isHost(pid) ? [catPicker(s), drinkPicker(s), { t: 'buttons', items: [{ label: 'Start', cls: 'primary', act: { type: 'go' } }] }] : [], [me]) };
    if (s.phase === 'boom') return { title: 'BOOM', theme: 'danger', components: [{ t: 'boom', at: s.until - 5000, me: s.boom.who === pid, text: s.boom.who === pid ? 'You exploded!' : `${ctx.name(s.boom.who)} exploded!`, sub: reason(s) }, s.drinks && s.boom.who === pid ? { t: 'banner', cls: 'warn', text: `🍻 Drink ${sips(s)} sips` } : null, me].filter(Boolean) };
    if (s.phase === 'over') return { title: 'Hot Potato', components: [{ t: 'big', label: 'Winner', text: s.winner === pid ? 'You win! 🏆' : ctx.name(s.winner), sub: s.drinks && s.winner === pid ? 'Hand out 3 sips 🍻' : undefined, color: ctx.color(s.winner) }] };
    if (s.lives[pid] <= 0) return { title: 'Hot Potato', components: [{ t: 'big', text: 'You’re out', sub: 'Cheer (or heckle) from the sidelines.', color: '#a39fc0' }] };
    if (s.holder !== pid) {
      return { title: 'Hot Potato', components: [
        { t: 'big', text: `${ctx.name(s.holder)} has the bomb`, sub: 'Look innocent. Don’t make eye contact.', color: ctx.color(s.holder) }, clock(s), me,
      ].filter(Boolean) };
    }
    if (s.stage === 'answer') {
      return { title: '💣 YOU HAVE IT', theme: 'danger', components: [
        { t: 'bomb', intensity: heat(s, ctx) > 0.6 ? 1 : 0.5 }, clock(s),
        { t: 'big', label: 'Answer to throw it', text: s.question.q },
        { t: 'choice', items: s.question.options.map(o => ({ label: o, act: { type: 'answer', value: o } })) },
      ].filter(Boolean) };
    }
    return { title: '💣 THROW IT', theme: 'danger', components: [
      clock(s),
      { t: 'h', text: 'Correct! Throw it to…' },
      { t: 'choice', items: alive(s).filter(p => p !== pid).map(p => ({ label: ctx.name(p), color: ctx.color(p), act: { type: 'pass', target: p } })) },
    ].filter(Boolean) };
  },
};
