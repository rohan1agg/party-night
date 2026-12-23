// Money Printer: blind bidding where money is unlimited. Every player runs a country's central bank and
// buys companies with money they print themselves. Best collection wins, except that whoever printed the
// most in total is ruined by inflation and can't win. Nobody but the Chair and the buyer knows what was paid.
const LANDS = [['🦊', 'Foxland'], ['🐻', 'Bearovia'], ['🦉', 'Owlstria'], ['🐙', 'Octavia'], ['🦩', 'Flamingia'], ['🐢', 'Turtonia']];
const SECTORS = { food: ['🍜', 'Food'], rail: ['🚂', 'Railways'], tech: ['🤖', 'Robots'], film: ['🎬', 'Movies'], power: ['⚡', 'Power'] };
const FIRMS = {
  food: ['Slurp & Sons', 'Big Dumpling', 'Toast Holdings', 'Midnight Snacks'], rail: ['Slow & Steady Rail', 'Choo Choo Capital', 'Loop Line', 'Tunnel Vision'],
  tech: ['Beep Boop', 'Clankworks', 'Toaster AI', 'Gearhead Labs'], film: ['Popcorn Pictures', 'Sequel Studios', 'Plot Twist', 'Slow Motion'],
  power: ['Bright Idea', 'Windy Hill', 'Socket & Co', 'Thunder Bros'],
};
const ROUNDS = { 3: 12, 4: 12, 5: 15, 6: 18 };
const MAX = 1e12, SET = [0, 0, 3, 6, 10], MIX = [0, 0, 0, 3, 6, 10], HOME = 2, THRIFT = 6, ZERO_CAP = 4;
const money = (n) => '$' + String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const land = (s, p) => LANDS[s.land[p]] || ['🏳️', 'Nowhere'];
const others = (s) => s.pids.filter(p => p !== s.chair);
const stars = (n) => '★'.repeat(n);

function firmDeck(s, ctx) {
  const all = [], homes = s.pids.map(p => s.land[p]);
  for (const k of Object.keys(SECTORS)) FIRMS[k].forEach((name, i) => all.push({ name, sector: k, value: i + 1 }));
  return ctx.shuffle(all).slice(0, ROUNDS[s.pids.length] || 12).map((f, i) => Object.assign(f, { home: homes[i % homes.length] }));
}
function begin(s, ctx) {
  Object.assign(s, { phase: 'open', won: {}, spent: {}, zeros: {}, peek: {}, seen: {}, bids: {}, round: 0, last: null, tied: null, log: [], results: null });
  s.land = {}; ctx.shuffle([0, 1, 2, 3, 4, 5]).slice(0, s.pids.length).forEach((l, i) => { s.land[s.pids[i]] = l; });
  s.pids.forEach(p => { s.won[p] = []; s.spent[p] = 0; s.zeros[p] = 0; });
  s.deck = firmDeck(s, ctx); s.chair = s.pids[0];
}
function sell(s, ctx, who) {
  const firm = s.deck[s.round], price = s.bids[who];
  s.won[who].push(firm); s.spent[who] += price;
  s.pids.forEach(p => { if (p !== s.chair && s.bids[p] === 0 && p !== who) s.zeros[p]++; });
  s.last = { who, chair: s.chair, price, open: s.bids[s.chair], firm };
  s.log.unshift(`${SECTORS[firm.sector][0]} ${firm.name} → ${ctx.name(who)}`);
  s.tied = null; s.phase = 'sold'; s.until = ctx.now() + 9000;
}
function resolve(s, ctx) {
  const top = Math.max(...s.pids.map(p => s.bids[p] || 0));
  let best = s.pids.filter(p => (s.bids[p] || 0) === top);
  if (best.length > 1) best = best.filter(p => p !== s.chair);          // the Chair never wins a tie…
  if (best.length > 1) { s.tied = best; s.phase = 'tie'; return; }      // …but does settle one
  sell(s, ctx, best[0]);
}
function next(s) {
  s.round++; s.bids = {};
  if (s.round >= s.deck.length) return finish(s);
  s.chair = s.pids[(s.pids.indexOf(s.chair) + 1) % s.pids.length];
  s.phase = 'open';
}
function score(s, p) {
  const won = s.won[p], count = {}, out = [];
  won.forEach(f => { count[f.sector] = (count[f.sector] || 0) + 1; });
  const add = (label, n) => { if (n) out.push([label, n]); };
  add('Companies', won.reduce((a, f) => a + f.value, 0));
  add('Same industry', Object.values(count).reduce((a, n) => a + SET[Math.min(4, n)], 0));
  add('Many industries', MIX[Object.keys(count).length]);
  add('Home-grown', won.filter(f => f.home === s.land[p]).length * HOME);
  add('Bid nothing', Math.min(ZERO_CAP, s.zeros[p]));
  return out;
}
function finish(s) {
  s.phase = 'over';
  const sp = s.pids.map(p => s.spent[p]), hi = Math.max(...sp), lo = Math.min(...sp);
  s.results = s.pids.map(p => {
    const parts = score(s, p);
    if (s.spent[p] === lo && lo !== hi) parts.push(['Printed the least', THRIFT]);
    return { p, parts, total: parts.reduce((a, x) => a + x[1], 0), spent: s.spent[p], bust: hi !== lo && s.spent[p] === hi };
  }).sort((a, b) => a.bust - b.bust || b.total - a.total || a.spent - b.spent);
}
function firmCard(f, s) {
  return { t: 'big', label: `${SECTORS[f.sector][0]} ${SECTORS[f.sector][1]} · based in ${LANDS[f.home][0]} ${LANDS[f.home][1]}`, text: f.name, sub: `Worth ${stars(f.value)} (${f.value})`, color: '#ffd54f' };
}
const holdings = (s, ctx) => ({ t: 'list', title: 'Collections', items: s.pids.map(p => ({ text: `${land(s, p)[0]} ${ctx.name(p)}`, color: ctx.color(p), sub: s.won[p].length ? s.won[p].map(f => SECTORS[f.sector][0] + f.value + (f.home === s.land[p] ? '⌂' : '')).join('  ') : 'nothing yet', right: p === s.chair && s.phase !== 'over' ? 'Chair' : '' })) });
const rules = { t: 'list', title: 'What scores', items: [['Each company', 'its stars'], ['2 / 3 / 4 in the same industry', '+3 / 6 / 10'], ['3 / 4 / 5 different industries', '+3 / 6 / 10'], ['Company from your own country (⌂)', `+${HOME} each`], ['Bidding exactly $0', `+1 each, up to ${ZERO_CAP}`], ['Printing the least money overall', `+${THRIFT}`], ['Printing the MOST money overall', 'you can’t win']].map(([text, right]) => ({ text, right })) };
const bidForm = (s, label) => ({ t: 'form', key: `bid${s.round}`, fields: [{ type: 'number', name: 'bid', label, min: 0, max: MAX, value: '', placeholder: 'e.g. 5000' }], submit: { label: 'Lock it in', act: { type: 'bid' } } });

module.exports = {
  id: 'printer', mood: 'table', name: 'Money Printer', tagline: 'Like QE: print any amount, just not the most', min: 3, max: 6, time: '30–45 min',
  about: 'You run a central bank, so bid whatever you like: money is endless. Buy the best companies in secret auctions, but whoever printed the most by the end goes bust and can’t win.',
  okState: (s) => s.v === 1,

  create(pids) { return { v: 1, pids, phase: 'setup', land: {}, won: {}, spent: {}, zeros: {}, bids: {}, deck: [], round: 0, chair: pids[0], log: [] }; },

  remove(s, pid, ctx) {
    const i = s.pids.indexOf(pid), playing = !['setup', 'over'].includes(s.phase);
    const rest = s.pids.filter(p => p !== pid);
    if (playing && s.chair === pid && rest.length) {   // their auction starts over with the next Chair
      s.chair = rest[i % rest.length]; s.bids = {}; s.tied = null;
      if (s.phase !== 'sold') s.phase = 'open';
    }
    s.pids = rest; delete s.bids[pid];
    if (s.phase === 'over') { s.results = s.results.filter(r => r.p !== pid); return; }
    if (!playing) { s.chair = rest[0]; return; }
    if (rest.length < 3) return finish(s);
    if (s.phase === 'tie') { s.tied = s.tied.filter(p => p !== pid); if (s.tied.length === 1) sell(s, ctx, s.tied[0]); }
    if (s.phase === 'bids' && others(s).every(p => p in s.bids)) resolve(s, ctx);
  },

  tick(s, ctx) { if (s.phase === 'sold' && ctx.now() >= s.until) next(s); },

  action(s, pid, m, ctx) {
    const host = ctx.isHost(pid);
    if (s.phase === 'setup' || s.phase === 'over') {
      if (m.type === 'begin' && host) { if (s.pids.length < 3) return 'Money Printer needs at least 3 players'; begin(s, ctx); }
      return;
    }
    if (m.type === 'force' && host && m.phase === s.phase && m.round === s.round) {
      if (s.phase === 'open') { s.bids[s.chair] = 1; s.phase = 'bids'; }
      else if (s.phase === 'bids') { others(s).forEach(p => { if (!(p in s.bids)) s.bids[p] = 0; }); resolve(s, ctx); }
      else if (s.phase === 'tie') sell(s, ctx, ctx.pick(s.tied));
      else if (s.phase === 'sold') next(s);
      return;
    }
    if (pid === 'tv' || !s.pids.includes(pid)) return;
    if (m.type === 'bid') {
      const raw = m.values && m.values.bid, n = Number(raw);
      if (raw === '' || raw == null || !Number.isInteger(n) || n < 0 || n > MAX) return 'Type a whole number, up to a trillion';
      if (s.phase === 'open' && pid === s.chair) { if (n < 1) return 'The Chair’s open bid must be at least $1'; s.bids[pid] = n; s.phase = 'bids'; return; }
      if (s.phase === 'bids' && pid !== s.chair) { if (pid in s.bids) return 'Your bid is locked in'; s.bids[pid] = n; if (others(s).every(p => p in s.bids)) resolve(s, ctx); }
      return;
    }
    if (m.type === 'award' && s.phase === 'tie' && pid === s.chair && s.tied.includes(m.p)) return sell(s, ctx, m.p);
    if (m.type === 'audit' && s.phase === 'sold' && !s.peek[pid] && pid !== s.last.who && pid !== s.last.chair) { s.peek[pid] = true; s.seen[pid] = s.round; }
  },

  tv(s, ctx) {
    const title = 'Money Printer';
    if (s.phase === 'setup') {
      return { title, components: [
        { t: 'big', label: title, text: '🖨️ Money is endless. Restraint isn’t.', sub: 'Each round the Chair makes an open bid and everyone else bids in secret. Bid anything at all, and the highest bid buys the company. But whoever printed the most by the end can’t win.' },
        { t: 'buttons', items: [{ label: 'Start printing', cls: 'primary', act: { type: 'begin' } }] }, rules,
      ] };
    }
    if (s.phase === 'over') {
      const w = s.results.find(r => !r.bust);
      return { title, components: [
        w ? { t: 'big', label: 'Winner', text: `🏆 ${ctx.name(w.p)}`, sub: `${w.total} points for ${land(s, w.p)[1]}`, color: ctx.color(w.p) } : { t: 'big', text: 'Everyone is bust' },
        { t: 'list', title: 'The books are open', items: s.results.map(r => ({ text: `${land(s, r.p)[0]} ${ctx.name(r.p)}${r.bust ? ' 💸 BUST' : ''}`, sub: `Printed ${money(r.spent)} · ${r.parts.map(([l, n]) => `${l} ${n}`).join(', ') || 'no points'}`, right: r.total, color: ctx.color(r.p), cls: r.bust ? 'muted' : '' })) },
        { t: 'buttons', items: [{ label: 'Play again', cls: 'primary', act: { type: 'begin' } }] },
      ] };
    }
    const f = s.deck[s.round], chair = ctx.name(s.chair);
    const force = (label, confirm) => ({ t: 'buttons', small: true, items: [{ label, cls: 'ghost', act: { type: 'force', phase: s.phase, round: s.round }, confirm }] });
    let status;
    if (s.phase === 'open') status = [{ t: 'banner', cls: 'info', text: `${chair} is the Chair and opens with a public bid…` }, force(`Skip ${chair}’s opening bid`, 'Open at $1 for them?')];
    if (s.phase === 'bids') status = [{ t: 'big', label: `${chair}’s open bid`, text: money(s.bids[s.chair]), sub: 'Everyone else: bid in secret on your phone. Match it, beat it, or bid $0 for a point.', color: ctx.color(s.chair) },
      { t: 'players', items: others(s).map(p => ({ name: ctx.name(p), color: ctx.color(p), badge: p in s.bids ? '✓' : '…', cls: p in s.bids ? 'done' : 'muted' })) }, force('Close the bidding', 'Close it? Missing bids count as $0.')];
    if (s.phase === 'tie') status = [{ t: 'big', label: 'A tie!', text: s.tied.map(p => ctx.name(p)).join(' or '), sub: `${chair} decides who gets it. Bribes and begging welcome.` }, force('Pick at random')];
    if (s.phase === 'sold') status = [{ t: 'big', label: 'Sold!', text: `${land(s, s.last.who)[0]} ${ctx.name(s.last.who)}`, sub: `for… only ${ctx.name(s.last.who)}${s.last.who === s.last.chair ? '' : ` and ${ctx.name(s.last.chair)}`} know. The open bid was ${money(s.last.open)}.`, color: ctx.color(s.last.who) }, force('Next company')];
    return { title, components: [{ t: 'row', children: [[firmCard(f, s)].concat(status), [{ t: 'p', cls: 'muted', text: `Company ${s.round + 1} of ${s.deck.length}` }, holdings(s, ctx), rules]] }] };
  },

  phone(s, pid, ctx) {
    const title = 'Money Printer', host = ctx.isHost(pid);
    const again = (label) => host ? { t: 'buttons', items: [{ label, cls: 'primary', act: { type: 'begin' } }] } : null;
    if (s.phase === 'setup') return { title, components: [{ t: 'big', text: '🖨️ Money Printer', sub: 'Bid any amount you like. Just don’t print the most.' }, again('Start printing'), rules] };
    if (s.phase === 'over') { const i = s.results.findIndex(r => r.p === pid), r = s.results[i], first = s.results.find(x => !x.bust); return { title: 'Game over', components: [r ? { t: 'big', label: 'Final result', text: r.bust ? '💸 Bust!' : first === r ? 'You win! 🏆' : `${r.total} points`, sub: `You printed ${money(r.spent)}` } : null, again('Play again')] }; }
    const f = s.deck[s.round], c = [], chair = pid === s.chair;
    const mine = { t: 'card', children: [{ t: 'h', text: `${land(s, pid)[0]} ${land(s, pid)[1]}`, sub: `You’ve printed ${money(s.spent[pid])} so far. Keep that quiet.` }, { t: 'list', items: s.won[pid].map(x => ({ text: `${SECTORS[x.sector][0]} ${x.name}`, right: stars(x.value) + (x.home === s.land[pid] ? ' ⌂' : '') })), empty: 'No companies yet' }] };
    if (s.phase === 'sold') {
      const L = s.last, knows = pid === L.who || pid === L.chair || s.seen[pid] === s.round;
      c.push({ t: 'big', label: 'Sold!', text: L.who === pid ? 'It’s yours!' : ctx.name(L.who), sub: knows ? `The price was ${money(L.price)}. Your secret.` : 'The price stays secret.', color: ctx.color(L.who) });
      if (!knows && !s.peek[pid]) c.push({ t: 'buttons', items: [{ label: '🔎 Audit: see the price', act: { type: 'audit' }, confirm: 'Use your one audit of the game on this sale?' }] });
      return { title, components: c.concat(mine) };
    }
    c.push(firmCard(f, s));
    if (s.phase === 'open') c.push(chair ? { t: 'h', text: 'You’re the Chair', sub: 'Everyone will see your opening bid. You’ll be the only one who sees all the others.' } : { t: 'p', cls: 'muted', text: `Waiting for ${ctx.name(s.chair)}’s open bid…` }, chair ? bidForm(s, 'Your open bid ($)') : null);
    if (s.phase === 'bids') {
      if (chair) c.push({ t: 'list', title: 'Secret bids (only you see these)', items: others(s).map(p => ({ text: ctx.name(p), color: ctx.color(p), right: p in s.bids ? money(s.bids[p]) : '…' })) });
      else c.push({ t: 'big', label: `${ctx.name(s.chair)}’s open bid`, text: money(s.bids[s.chair]) }, pid in s.bids ? { t: 'banner', cls: 'good', text: `You bid ${money(s.bids[pid])}` } : bidForm(s, 'Your secret bid ($)'));
    }
    if (s.phase === 'tie') c.push(chair ? { t: 'choice', title: `Tied at ${money(s.bids[s.tied[0]])}. Who gets it?`, items: s.tied.map(p => ({ label: ctx.name(p), color: ctx.color(p), act: { type: 'award', p } })) } : { t: 'big', text: 'A tie!', sub: s.tied.includes(pid) ? `Convince ${ctx.name(s.chair)} it should be you.` : `${ctx.name(s.chair)} is choosing.` });
    const turn = (s.phase !== 'bids' && chair) || (s.phase === 'bids' && !chair && !(pid in s.bids));
    return { title: turn ? 'Your turn' : title, components: c.concat(mine) };
  },
};
