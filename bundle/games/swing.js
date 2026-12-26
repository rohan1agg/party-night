// Rajneeti: a light political strategy game, our own design. Everyone answers the same made-up issue at once, in
// secret. Answers bring money, crowds or goodwill, which win voters: each region of the map cares about one of them.
const N = require('../num'); const ROUNDS = N.R(4, 12);
const ISSUES = require('./swing-issues');
const rule = require('../variants').of('swing');
const KIND = { m: { icon: '💰', name: 'money', color: '#3f9bbb' }, c: { icon: '📣', name: 'crowds', color: '#a878cc' }, g: { icon: '🤝', name: 'goodwill', color: '#7fb05f' } }, KEYS = ['m', 'c', 'g'];
const PERK = { m: ['💰 Big Donors', '+1 💰 every round'], c: ['📣 Household Name', 'winning a rival’s voter costs you 1 less'], g: ['🤝 Salt of the Earth', 'winning your voters off you costs rivals 1 more'] };
const PARTIES = ['Umbrella Party', 'Nap Alliance', 'Soup Front', 'Moustache Union', 'Second Breakfast Party', 'Left Sock Movement', 'Big Hat Coalition', 'Reasonable Volume Party', 'Party Party', 'Lost Keys League', 'Free Parking Front', 'Extra Cheese Union'];
// [name, region, size]: three regions of three. Sizes grow with the table.
const MAP = [['Port Muddle', 'm', 1], ['Pearl Bay', 'm', 2], ['Saltmarket', 'm', 0], ['Old Capital', 'c', 2], ['Tramline', 'c', 1], ['Neonside', 'c', 0], ['Upper Moo', 'g', 0], ['Hayfield', 'g', 1], ['Mount Mild', 'g', 2]];
const REGION = { m: 'The Coast', c: 'The City', g: 'The Hills' };
const TRICKS = {
  bank: ['📞 Phone bank', 'One undecided voter in any open district joins you'],
  rain: ['🌧️ Rain on your parade', 'One rival voter in an open district is undecided again'],
  leak: ['📰 Leaked memo', 'A rival loses 2 random tokens'],
  gala: ['🎩 Charity gala', 'You get one of each token'],
  move: ['🚚 Moving vans', 'One of your voters moves to another open district'],
  recount: ['🔎 Recount', 'A district won by a single voter opens again, one voter short'],
};
const ASK_MS = 60000, SHOW_MS = 14000, MAX_TRICKS = 3;

const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
const need = (d) => Math.floor(d.size / 2) + 1, free = (d) => d.size - sum(d.v), open = (d) => !d.won;
const at = (s) => s.order[s.turn];
const seats = (s, p) => s.map.reduce((a, d) => a + (d.won === p ? d.seats : d.half && d.half.includes(p) ? Math.floor(d.seats / 2) : 0), 0);
const voters = (s, p) => s.map.reduce((a, d) => a + (d.v[p] || 0), 0);
const TOTAL = (s) => s.map.reduce((a, d) => a + d.seats, 0);
const perk = (s, p, k) => s.rec[p][k] >= 3;
const coins = (t) => KEYS.filter(k => t[k]).map(k => `${KIND[k].icon}${t[k]}`).join(' ') || 'nothing';
const word = (y) => KEYS.map(k => [k, y.split(k).length - 1]).filter(x => x[1]).map(([k, n]) => KIND[k].icon.repeat(n)).join('');
function log(s, text) { s.log.unshift(text); s.log.length = Math.min(s.log.length, 12); }
// tokens on their way to somebody: on the TV from the map to their name, on their own phone into the right pile
function gain(s, ctx, got) {
  const tv = [], mine = {}; for (const [p, g] of Object.entries(got)) for (const k of KEYS) for (let i = 0; i < (g[k] || 0); i++) { const c = { k, icon: KIND[k].icon, c: KIND[k].color }; (mine[p] = mine[p] || []).push(c); tv.push(Object.assign({ to: p }, c)); }
  fx(s, ctx, null, { k: 'goods', tv, got: mine });
}
function fx(s, ctx, who, step) { s.fxN = (s.fxN || 0) + 1; s.fx = { n: s.fxN, at: ctx.now(), who, steps: [step] }; }
function sfx(s, kind) { s.sfxN = (s.sfxN || 0) + 1; s.sfx = { n: s.sfxN, kind }; }

// ---------- prices ----------
const swingCost = (s, p, from) => 4 - (perk(s, p, 'c') ? 1 : 0) + (perk(s, from, 'g') ? 1 : 0);
// three tokens of any kind also buy one voter: take them from the biggest piles, keeping the region's own for last
function mixed(t, region) {
  const left = Object.assign({}, t), pay = { m: 0, c: 0, g: 0 };
  for (let i = 0; i < 3; i++) { const k = KEYS.filter(x => left[x]).sort((a, b) => (a === region) - (b === region) || left[b] - left[a])[0]; if (!k) return null; left[k]--; pay[k]++; }
  return pay;
}
function spend(s, p, pay) { KEYS.forEach(k => { s.t[p][k] -= pay[k] || 0; }); }
// what a player can do in a district right now
function offers(s, p, i) {
  const d = s.map[i], t = s.t[p], r = d.r, out = []; if (!d || d.won) return out;
  if (t[r] >= 2 && free(d) >= 1) out.push({ id: 'one', label: 'Win 1 voter', cost: { [r]: 2 }, n: 1 });
  if (t[r] >= 5 && free(d) >= 3) out.push({ id: 'three', label: 'Win 3 voters', cost: { [r]: 5 }, n: 3 });
  if (t[r] < 2 && sum(t) >= 3 && free(d) >= 1) out.push({ id: 'mix', label: 'Win 1 voter with a mix', cost: mixed(t, r), n: 1 });
  if (rule(s, 'poach') === 'yes') for (const q of s.pids) if (q !== p && d.v[q] && t[r] >= swingCost(s, p, q)) out.push({ id: 'from:' + q, label: 'from', from: q, cost: { [r]: swingCost(s, p, q) }, n: 1 });
  return out;
}
function settle(s, ctx, d) {                           // more than half of a district: it's called, and closed
  const w = Object.keys(d.v).find(p => d.v[p] >= need(d)); if (!w || d.won) return;
  d.won = w; log(s, `🏛️ ${ctx.name(w)} takes ${d.name}: ${d.seats} seats`); sfx(s, 'win');
  if (seats(s, w) * 2 > TOTAL(s)) finish(s, ctx, true);
}

// ---------- a round ----------
function build(n, rounds) {
  const base = Math.max(3, 2 * Math.round((n * rounds * (1.6 - 0.12 * Math.max(0, n - 3)) / 9 - 1) / 2) + 1);
  return MAP.map(([name, r, k]) => ({ name, r, size: Math.max(3, base + (k - 1) * 2), seats: k + 2, v: {}, won: null }));
}
function ask(s, ctx) {
  if (!s.bag.length) s.bag = ctx.shuffle(ISSUES.map((_, i) => i));
  s.issue = s.bag.pop(); s.ans = {}; s.got = null; s.sel = {}; s.phase = 'issue'; s.until = ctx.now() + ASK_MS;
}
function reveal(s, ctx) {
  const Q = ISSUES[s.issue], side = [0, 1].map(k => s.pids.filter(p => s.ans[p] === k)), few = side[0].length === side[1].length ? -1 : side[0].length < side[1].length ? 0 : 1;
  s.got = {};
  for (const p of s.pids) {
    const a = s.ans[p], g = { m: 0, c: 0, g: 0 };
    if (a === undefined) g.g = 1;                      // no comment
    else { for (const k of Q[a + 1][1]) g[k]++; s.rec[p][Q[a + 1][1][0]]++; if (a === few) g.c++; }
    if (perk(s, p, 'm')) g.m++;
    KEYS.forEach(k => { s.t[p][k] += g[k]; }); s.got[p] = g;
  }
  s.few = few; s.phase = 'reveal'; s.until = ctx.now() + SHOW_MS; gain(s, ctx, s.got); sfx(s, 'bet');
}
function campaign(s) { const k = (s.round - 1) % s.pids.length; s.order = s.pids.slice(k).concat(s.pids.slice(0, k)); s.turn = 0; s.phase = 'campaign'; s.until = 0; s.sel = {}; }
function nextTurn(s, ctx) {
  s.sel = {}; s.turn++; if (s.turn < s.order.length) return;
  if (s.round >= s.rounds || !s.map.some(open)) return finish(s, ctx);
  s.round++; ask(s, ctx);
}
function finish(s, ctx, early) {
  s.early = !!early;
  if (!early) for (const d of s.map) if (!d.won) {     // whoever has the most voters takes what's left
    const most = Math.max(0, ...Object.values(d.v)), top = Object.keys(d.v).filter(p => d.v[p] === most); if (!most) continue;
    if (top.length === 1) d.won = top[0]; else { d.tied = true; if (rule(s, 'level') === 'share' && top.length === 2) d.half = top; }
  }
  s.rank = s.pids.slice().sort((a, b) => seats(s, b) - seats(s, a) || voters(s, b) - voters(s, a));
  s.phase = 'over'; s.until = 0; sfx(s, 'win');
}
function trick(s, p, id, m, ctx) {
  const d = s.map[Number(m.d)], q = String(m.p || ''), rival = s.pids.includes(q) && q !== p, gone = (x, who) => { if (!--x.v[who]) delete x.v[who]; };
  if (id === 'gala') { KEYS.forEach(k => { s.t[p][k]++; }); return 'held a charity gala'; }
  if (id === 'leak') { if (!rival || !sum(s.t[q])) return; for (let i = 0; i < 2; i++) { const l = KEYS.flatMap(k => Array(s.t[q][k]).fill(k)); if (l.length) s.t[q][ctx.pick(l)]--; } return `leaked a memo about ${ctx.name(q)}`; }
  if (!d) return;
  if (id === 'bank') { if (d.won || !free(d)) return; d.v[p] = (d.v[p] || 0) + 1; return `rang round ${d.name}`; }
  if (id === 'rain') { if (d.won || !rival || !d.v[q]) return; gone(d, q); return `made it rain on ${ctx.name(q)} in ${d.name}`; }
  if (id === 'move') { const to = s.map[Number(m.to)]; if (!to || to === d || d.won || to.won || !d.v[p] || !free(to)) return; gone(d, p); to.v[p] = (to.v[p] || 0) + 1; d.also = to; return `moved a voter from ${d.name} to ${to.name}`; }
  if (id === 'recount') { if (!d.won || d.won === p || d.v[d.won] !== need(d)) return; const w = d.won; d.won = null; gone(d, w); return `got a recount in ${d.name}`; }
}
// every way to play a favour, as choices
function plays(s, p, id, ctx) {
  const each = (f) => s.map.flatMap((d, i) => f(d, i)), rivals = s.pids.filter(q => q !== p), one = (label, sub, more) => ({ label, sub, act: Object.assign({ type: 'trick', id }, more) });
  if (id === 'gala') return [one('Hold it now', '', {})];
  if (id === 'leak') return rivals.filter(q => sum(s.t[q])).map(q => one(ctx.name(q), `has ${coins(s.t[q])}`, { p: q }));
  if (id === 'bank') return each((d, i) => (d.won || !free(d) ? [] : [one(d.name, `${d.v[p] || 0} yours, ${need(d)} to win`, { d: i })]));
  if (id === 'rain') return each((d, i) => (d.won ? [] : rivals.filter(q => d.v[q]).map(q => one(`${ctx.name(q)}, ${d.name}`, `has ${d.v[q]}, ${need(d)} to win`, { d: i, p: q }))));
  if (id === 'recount') return each((d, i) => (d.won && d.won !== p && d.v[d.won] === need(d) ? [one(d.name, `held by ${ctx.name(d.won)}`, { d: i })] : []));
  if (id === 'move') return each((d, i) => (d.won || !d.v[p] ? [] : each((e, j) => (j === i || e.won || !free(e) ? [] : [one(`${d.name} → ${e.name}`, `${e.v[p] || 0} there, ${need(e)} to win`, { d: i, to: j })]))));
  return [];
}

module.exports = {
  id: 'swing', mood: 'board', name: 'Rajneeti', tagline: 'Like SHASN: take a stand, win voters, steal the election', min: 2, max: 6, time: '30–60 min', wide: true,
  about: 'Run a very silly party in the Republic of Maybe. Everyone answers the same issue in secret, and answers bring money, crowds or goodwill. Spend them on voters, make deals, call in favours, and take the most seats.',
  okState: (s) => Array.isArray(s.map) && !!s.rec,

  create(pids, ctx) {
    const names = ctx.shuffle(PARTIES), zero = () => Object.fromEntries(pids.map(p => [p, { m: 0, c: 0, g: 0 }]));
    return { pids, phase: 'setup', rounds: 8, round: 1, party: Object.fromEntries(pids.map((p, i) => [p, names[i]])), t: zero(), rec: zero(), tricks: Object.fromEntries(pids.map(p => [p, []])),
      map: build(pids.length, 8), bag: [], issue: 0, ans: {}, got: null, few: -1, order: [], turn: 0, sel: {}, log: [], until: 0, rank: [] };
  },

  action(s, pid, m, ctx) {
    const host = ctx.isHost(pid), inGame = s.pids.includes(pid);
    if (s.phase === 'setup') {
      if (m.type === 'party' && inGame) { const used = Object.values(s.party); s.party[pid] = ctx.pick(PARTIES.filter(x => !used.includes(x))) || s.party[pid]; return; }
      if (!host) return;
      if (m.type === 'set' && m.key === 'rounds' && N.fit(m.v, ROUNDS)) { s.rounds = Number(m.v); s.map = build(s.pids.length, s.rounds); }
      if (m.type === 'begin') { s.map = build(s.pids.length, s.rounds); s.pids = ctx.shuffle(s.pids); s.round = 1; s.log = []; ask(s, ctx); }
      return;
    }
    if (s.phase === 'over') { if (m.type === 'again' && host) { const { rounds, party, rules, bag } = s; delete s.fx; Object.assign(s, module.exports.create(s.pids.slice(), ctx), { rounds, party, rules, bag, map: build(s.pids.length, rounds) }); } return; }
    if (m.type === 'answer' && s.phase === 'issue' && inGame) {
      const a = Number(m.a); if (a !== 0 && a !== 1) return; s.ans[pid] = a;
      if (s.pids.every(p => p in s.ans)) reveal(s, ctx); return;
    }
    if (m.type === 'next' && host) { if (s.phase === 'issue') reveal(s, ctx); else if (s.phase === 'reveal') campaign(s); return; }
    if (s.phase !== 'campaign') return;
    if (m.type === 'give' && inGame) {                 // deals are talked out loud; the phone only hands things over
      const k = String(m.kind), to = String(m.to); if (!KEYS.includes(k) || !s.pids.includes(to) || to === pid) return; if (!s.t[pid][k]) return `You have no ${KIND[k].name}`;
      s.t[pid][k]--; s.t[to][k]++; gain(s, ctx, { [to]: { [k]: 1 } }); log(s, `🎁 ${ctx.name(pid)} gave ${ctx.name(to)} ${KIND[k].icon}`); return;
    }
    if (m.type === 'panel' && inGame) { s.sel[pid] = m.v == null ? null : String(m.v); return; }
    if (m.type === 'end' && (pid === at(s) || pid === 'tv')) return nextTurn(s, ctx);
    if (pid !== at(s)) return `It’s ${ctx.name(at(s))}’s turn`;
    if (m.type === 'buy') {
      const i = Number(m.d), d = s.map[i], o = d && offers(s, pid, i).find(x => x.id === m.id); if (!o) return 'You can’t do that any more';
      spend(s, pid, o.cost); if (o.from && !--d.v[o.from]) delete d.v[o.from]; d.v[pid] = (d.v[pid] || 0) + o.n;
      log(s, o.from ? `😈 ${ctx.name(pid)} won a voter off ${ctx.name(o.from)} in ${d.name}` : `${ctx.name(pid)} won ${o.n} voter${o.n > 1 ? 's' : ''} in ${d.name}`); sfx(s, o.from ? 'capture' : 'step');
      return settle(s, ctx, d);
    }
    if (m.type === 'favour' && rule(s, 'tricks') === 'yes') {
      if (s.tricks[pid].length >= MAX_TRICKS) return `You can hold ${MAX_TRICKS} favours`; const pay = mixed(s.t[pid]); if (!pay) return 'A favour costs 3 tokens';
      spend(s, pid, pay); const got = ctx.pick(Object.keys(TRICKS)); s.tricks[pid].push(got); fx(s, ctx, pid, { k: 'card', face: { icon: TRICKS[got][0].split(' ')[0], name: TRICKS[got][0].split(' ').slice(1).join(' '), text: TRICKS[got][1] }, to: 'favours' }); log(s, `🤫 ${ctx.name(pid)} is owed a favour`); sfx(s, 'card'); return;
    }
    if (m.type === 'trick') {
      const id = String(m.id), i = s.tricks[pid].indexOf(id); if (i < 0) return;
      const did = trick(s, pid, id, m, ctx); if (!did) return 'That doesn’t work there';
      s.tricks[pid].splice(i, 1); s.sel[pid] = null; log(s, `${TRICKS[id][0].split(' ')[0]} ${ctx.name(pid)} ${did}`); sfx(s, 'capture');
      s.map.forEach(d => { delete d.also; }); for (const d of s.map) if (s.phase === 'campaign') settle(s, ctx, d);
    }
  },

  tick(s, ctx) {
    if (!s.until || ctx.now() < s.until) return;
    if (s.phase === 'issue') reveal(s, ctx); else if (s.phase === 'reveal') campaign(s);
  },

  remove(s, pid, ctx) {
    const turn = s.phase === 'campaign' && at(s) === pid, i = s.order.indexOf(pid);
    s.pids = s.pids.filter(p => p !== pid); s.rank = s.rank.filter(p => p !== pid); s.order = s.order.filter(p => p !== pid); if (i >= 0 && i < s.turn) s.turn--;
    for (const d of s.map) { delete d.v[pid]; if (d.won === pid) d.won = null; if (d.half) d.half = d.half.filter(p => p !== pid); }
    if (s.phase === 'setup') { s.map = build(Math.max(2, s.pids.length), s.rounds); return; }
    if (s.phase === 'over') return;
    log(s, `${ctx.name(pid)} left politics. Their voters are undecided again`);
    if (s.pids.length < 2) return finish(s, ctx);
    if (s.phase === 'issue' && s.pids.every(p => p in s.ans)) reveal(s, ctx);
    if (turn) { s.turn--; nextTurn(s, ctx); }
  },

  tv(s, ctx) {
    const title = 'Rajneeti';
    if (s.phase === 'setup') return { title, components: [{ t: 'row', children: [[country(s, ctx)], [
      { t: 'h', text: '🗳️ Rajneeti', sub: 'An election in the Republic of Maybe. The most seats wins.' }, { t: 'steps', items: HOW }, parties(s, ctx), roundsSeg(s),
      { t: 'buttons', items: [{ label: 'Start the campaign', cls: 'primary', act: { type: 'begin' } }] }]] }] };
    const side = s.phase === 'over' ? [] : [where(s)];
    if (s.phase === 'issue') side.push(issueCard(s, true), { t: 'p', cls: 'muted', text: `${Object.keys(s.ans).length} of ${s.pids.length} have answered, in secret` }, { t: 'timer', label: 'Time to answer', endsAt: s.until }, { t: 'buttons', small: true, items: [{ label: 'Don’t wait any longer', cls: 'ghost', act: { type: 'next' } }] });
    if (s.phase === 'reveal') side.push(...revealed(s, ctx), { t: 'buttons', small: true, items: [{ label: 'On with the campaign', act: { type: 'next' } }] });
    if (s.phase === 'campaign') side.push({ t: 'big', label: `Round ${s.round} of ${s.rounds} · campaigning`, text: ctx.name(at(s)), sub: `has ${coins(s.t[at(s)])} to spend on voters`, color: ctx.color(at(s)) }, s.round <= 2 ? { t: 'p', cls: 'muted', text: 'Two tokens a district likes win one voter there. Fill more than half of its circles and its seats are yours. Everyone else: offer deals!' } : null, s.log.length ? { t: 'list', title: 'Latest', items: s.log.slice(0, 5).map(text => ({ text })) } : null);
    if (s.phase === 'over') side.push(result(s, ctx));
    side.push(standing(s, ctx));
    if (s.phase === 'campaign') side.push({ t: 'buttons', small: true, items: [{ label: `Skip ${ctx.name(at(s))}`, cls: 'ghost', act: { type: 'end' }, confirm: 'End this turn for them?' }] });
    if (s.phase === 'over') side.push({ t: 'buttons', items: [{ label: 'New election', cls: 'primary', act: { type: 'again' } }] });
    return { title, components: [{ t: 'row', children: [[country(s, ctx)], side.filter(Boolean)] }] };
  },

  phone(s, pid, ctx) {
    const title = 'Rajneeti', host = ctx.isHost(pid), t = s.t[pid];
    if (s.phase === 'setup') return { title, components: [{ t: 'big', label: 'You lead the', text: s.party[pid], sub: 'Spread the word.', color: ctx.color(pid) }, { t: 'buttons', small: true, items: [{ label: '🎲 Another name', cls: 'ghost', act: { type: 'party' } }] }, { t: 'steps', items: HOW }]
      .concat(host ? [roundsSeg(s), { t: 'buttons', items: [{ label: 'Start the campaign', cls: 'primary', act: { type: 'begin' } }] }] : [{ t: 'p', cls: 'muted', text: 'Waiting for the VIP to start…' }]) };
    if (s.phase === 'issue') { const Q = ISSUES[s.issue], a = s.ans[pid]; return { title: 'Your answer', components: [where(s), issueCard(s),
      { t: 'choice', cols: 1, items: [0, 1].map(k => ({ label: Q[k + 1][0], sub: `you get ${word(Q[k + 1][1])}`, selected: a === k, act: { type: 'answer', a: k } })) },
      { t: 'p', cls: 'muted', text: a === undefined ? 'There’s no right answer: pick the tokens you want. Nobody sees it until everyone has answered. If fewer people pick your side, you get 1 more 📣.' : 'Waiting for the others. You can still change your mind.' }, purse(s, pid), record(s, pid)] }; }
    if (s.phase === 'reveal') return { title, components: [where(s), { t: 'big', label: 'You get', text: coins(s.got[pid] || {}), sub: 'Next, everyone takes a turn to spend their tokens on voters.' }, purse(s, pid), ...revealed(s, ctx), record(s, pid)] };
    if (s.phase === 'over') return { title: 'Election night', components: [result(s, ctx), standing(s, ctx)].concat(host ? [{ t: 'buttons', items: [{ label: 'New election', cls: 'primary', act: { type: 'again' } }] }] : []) };
    const mine = at(s) === pid, x = s.sel[pid] || '', comps = [where(s), { t: 'big', cls: mine ? 'go' : 'wait', label: `Round ${s.round} of ${s.rounds}`, text: mine ? 'Your turn!' : `${ctx.name(at(s))} is campaigning`, sub: mine ? advice(s, pid) : 'Make them an offer. You can give tokens at any time.', color: mine ? ctx.color(pid) : undefined }, purse(s, pid)];
    const back = { t: 'buttons', small: true, items: [{ label: '↩ Back', cls: 'ghost', act: { type: 'panel' } }] };
    if (x === 'give') return { title: mine ? 'Your turn!' : title, components: comps.concat(s.pids.filter(q => q !== pid).map(q => ({ t: 'choice', cols: 3, title: `Give ${ctx.name(q)}`, items: KEYS.map(k => ({ label: KIND[k].icon, sub: `you have ${t[k]}`, disabled: !t[k], act: { type: 'give', to: q, kind: k } })) })), back) };
    if (mine && x.startsWith('t:') && s.tricks[pid].includes(x.slice(2))) {
      const id = x.slice(2), l = plays(s, pid, id, ctx);
      return { title: 'Your turn!', components: comps.concat([{ t: 'h', text: TRICKS[id][0], sub: TRICKS[id][1] }, l.length ? { t: 'choice', cols: 1, items: l } : { t: 'banner', cls: 'warn', text: 'There’s nowhere to use it right now' }, back]) };
    }
    if (mine && x.startsWith('d:') && s.map[Number(x.slice(2))]) {
      const i = Number(x.slice(2)), d = s.map[i], l = offers(s, pid, i);
      return { title: 'Your turn!', components: comps.concat([{ t: 'h', text: `${KIND[d.r].icon} ${d.name}`, sub: d.won ? `${d.seats} seats` : `Get ${need(d)} of the ${d.size} voters here to win its ${d.seats} seats. You have ${d.v[pid] || 0}. ${REGION[d.r]} likes ${KIND[d.r].icon} ${KIND[d.r].name}.` }, { t: 'list', items: Object.keys(d.v).map(p => ({ text: ctx.name(p), color: ctx.color(p), right: `${d.v[p]} of ${need(d)}` })).concat({ text: 'Undecided', right: String(free(d)) }) },
        d.won ? { t: 'banner', cls: 'good', text: `${ctx.name(d.won)} has won this district` } : l.length ? { t: 'choice', cols: 1, items: l.map(o => ({ label: o.from ? `Win 1 voter off ${ctx.name(o.from)}` : o.label, sub: `costs ${coins(Object.assign({ m: 0, c: 0, g: 0 }, o.cost))}`, act: { type: 'buy', d: i, id: o.id } })) } : { t: 'banner', cls: 'warn', text: free(d) ? `A voter here costs 2 ${KIND[d.r].icon}, or any 3 tokens. You don’t have enough yet.` : 'Nobody here is undecided. You can only win voters off a rival.' }, back]) };
    }
    if (mine) {
      comps.push({ t: 'choice', cols: 1, title: 'Where do you want voters?', items: s.map.map((d, i) => ({ d, i, ok: price(s, pid, i) })).filter(o => open(o.d)).sort((a, b) => a.ok.rank - b.ok.rank).map(({ d, i, ok }) => ({ label: `${KIND[d.r].icon} ${d.name}, ${d.seats} seats`, cls: ok.text ? 'ready' : '', sub: `${ok.text}you have ${d.v[pid] || 0} of the ${need(d)} you need · ${free(d)} undecided${lead(s, d, pid, ctx)}`, act: { type: 'panel', v: 'd:' + i } })) });
      if (rule(s, 'tricks') === 'yes') comps.push({ t: 'choice', cols: 1, title: 'Favours', items: s.tricks[pid].map(id => ({ pile: 'favours', label: TRICKS[id][0], sub: TRICKS[id][1], act: { type: 'panel', v: 't:' + id } })).concat({ label: '🤫 Ask for a favour', sub: 'any 3 tokens, and you don’t know what you get', disabled: sum(t) < 3 || s.tricks[pid].length >= MAX_TRICKS, act: { type: 'favour' } }) });
    } else { comps.push(mapList(s, ctx)); if (s.tricks[pid].length) comps.push({ t: 'list', title: 'Your favours, secret', items: s.tricks[pid].map(id => ({ text: TRICKS[id][0], sub: TRICKS[id][1] })) }); }
    comps.push(record(s, pid), { t: 'buttons', items: [mine ? { label: 'End my turn', cls: 'primary', act: { type: 'end' } } : null, { label: '🎁 Give tokens', cls: 'ghost', act: { type: 'panel', v: 'give' } }].filter(Boolean) });
    return { title: mine ? 'Your turn!' : title, components: comps };
  },
};

// how it's played, for anyone who hasn't read the rulebook; `where` is the same three steps, with the current one lit
const HOW = [
  { title: 'Answer the question', text: 'Everyone answers in secret, and each answer brings tokens: 💰 money, 📣 crowds or 🤝 goodwill.' },
  { title: 'Win voters', text: 'On your turn, spend tokens on voters. The Coast likes 💰, the City likes 📣 and the Hills like 🤝.' },
  { title: 'Take the seats', text: 'Win more than half of a district’s voters and its seats are yours. The most seats wins the election.' },
];
const where = (s) => ({ t: 'steps', small: true, now: s.phase === 'issue' ? 0 : s.phase === 'reveal' ? 1 : 2, items: [{ title: 'Answer' }, { title: 'Get tokens' }, { title: 'Win voters' }] });
// the cheapest thing to do in a district, and how good it is: winning it now, paying with what they like, any 3 tokens, nothing
function price(s, p, i) {
  const l = offers(s, p, i), d = s.map[i], o = l[0]; if (!o) return { rank: 3, text: '' };
  const wins = l.find(x => (d.v[p] || 0) + x.n >= need(d)); if (wins) return { rank: 0, text: 'You can win it now! · ' };
  return { rank: o.id === 'mix' ? 2 : 1, text: `${o.from ? 'a rival’s voter' : '1 voter'} for ${o.id === 'mix' ? 'any 3 tokens' : coins(o.cost)} · ` };
}
// one plain sentence about what you can do on your turn
function advice(s, p) {
  const can = s.map.map((d, i) => ({ d, l: offers(s, p, i) })).filter(x => x.l.length), close = can.find(({ d, l }) => l.some(o => (d.v[p] || 0) + o.n >= need(d)));
  if (close) return `You can win ${close.d.name} and its ${close.d.seats} seats right now!`;
  return can.length ? 'Pick a green district to win voters there, or save up.' : 'Nothing you can afford. Make a deal, or end your turn and save up.';
}
const lead = (s, d, me, ctx) => { const q = Object.keys(d.v).filter(p => p !== me).sort((a, b) => d.v[b] - d.v[a])[0]; return q ? ` · ${ctx.name(q)} ${d.v[q]}` : ''; };
const roundsSeg = (s) => (N.num('Rounds', s.rounds, ROUNDS, { type: 'set', key: 'rounds' }, { sub: 'Usually 8' }));
const purse = (s, p) => ({ t: 'goods', title: 'Your tokens, and who likes them', items: KEYS.map(k => ({ k, icon: KIND[k].icon, n: s.t[p][k], name: KIND[k].name, sub: REGION[k], c: KIND[k].color })) });
const record = (s, p) => ({ t: 'list', title: 'Bonuses: give 3 answers of a kind', items: KEYS.map(k => ({ text: PERK[k][0], sub: PERK[k][1], right: s.rec[p][k] >= 3 ? '✓ yours' : `${s.rec[p][k]}/3` })) });
const parties = (s, ctx) => ({ t: 'list', title: 'Running', items: s.pids.map(p => ({ text: ctx.name(p), sub: s.party[p], color: ctx.color(p) })) });
const mapList = (s, ctx) => ({ t: 'list', title: 'Districts', items: s.map.map(d => ({ text: `${KIND[d.r].icon} ${d.name}`, sub: d.won ? `won by ${ctx.name(d.won)}` : `${Object.keys(d.v).map(p => `${ctx.name(p)} ${d.v[p]}`).join(', ') || 'nobody yet'} · ${need(d)} to win`, color: d.won ? ctx.color(d.won) : undefined, right: `${d.seats} 🪑` })) });
const standing = (s, ctx) => ({ t: 'list', title: `Seats · ${Math.floor(TOTAL(s) / 2) + 1} wins outright`, items: s.pids.slice().sort((a, b) => seats(s, b) - seats(s, a) || voters(s, b) - voters(s, a)).map(p => ({ who: p, text: ctx.name(p), sub: `${s.party[p]} · ${s.phase === 'over' ? `${voters(s, p)} voters` : coins(s.t[p])}${KEYS.filter(k => perk(s, p, k)).map(k => ' · ' + PERK[k][0]).join('')}`, color: ctx.color(p), right: `${seats(s, p)} 🪑` })) });
const issueCard = (s, tv) => ({ t: 'big', label: `Round ${s.round} of ${s.rounds} · the issue`, text: tv ? '🗞️' : '', sub: ISSUES[s.issue][0], cls: 'issue' });
function revealed(s, ctx) {
  const Q = ISSUES[s.issue], quiet = s.pids.filter(p => !(p in s.ans));
  return [{ t: 'p', text: Q[0] }].concat([0, 1].map(k => ({ t: 'list', title: `${Q[k + 1][0]}${s.few === k && s.pids.some(p => s.ans[p] === k) ? ' · fewer people, 1 more 📣' : ''}`, items: s.pids.filter(p => s.ans[p] === k).map(p => ({ who: p, text: ctx.name(p), color: ctx.color(p), right: '+ ' + coins(s.got[p]) })), empty: 'Nobody' })),
    quiet.length ? { t: 'p', cls: 'muted', text: `No comment: ${quiet.map(p => ctx.name(p)).join(', ')} (1 🤝)` } : null).filter(Boolean);
}
function result(s, ctx) {
  const [a, b] = s.rank, tie = b && !s.early && seats(s, a) === seats(s, b) && voters(s, a) === voters(s, b);
  return { t: 'big', label: s.early ? 'More than half of all seats!' : 'The count is in', text: !a ? 'Nobody won' : tie ? 'It’s a dead heat!' : `🏆 ${ctx.name(a)} wins!`, sub: a && !tie ? `The ${s.party[a]} takes ${seats(s, a)} seats` : '', color: a && !tie ? ctx.color(a) : undefined };
}
// the map; the screen draws it (public/app.js)
const country = (s, ctx) => ({ t: 'country', regions: KEYS.map(k => `${KIND[k].icon} ${REGION[k]}`), items: s.map.map(d => ({ name: d.name, r: KEYS.indexOf(d.r), size: d.size, seats: d.seats, need: need(d), v: s.pids.filter(p => d.v[p]).map(p => ({ c: ctx.color(p), n: d.v[p] })), won: d.won ? { c: ctx.color(d.won), name: ctx.name(d.won) } : null, tied: d.tied || undefined })) });
module.exports.test = { offers, plays, reveal, settle, seats, voters, need, free, build, TRICKS, ISSUES, TOTAL };
