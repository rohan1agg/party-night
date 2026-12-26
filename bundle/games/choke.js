// Narrow Straits: trade wars, shut straits and secret saboteurs. Our own design. Every country needs four goods a round and
// makes only two or three, so everyone has to deal. A round: news, deals, secret orders, one action each, results.
const N = require('../num'); const ROUNDS = N.R(5, 6);
const rule = require('../variants').of('choke');
const GOODS = { energy: { icon: '⚡', name: 'energy' }, chips: { icon: '💾', name: 'chips' }, minerals: { icon: '🪨', name: 'minerals' }, food: { icon: '🍞', name: 'food' } }, KEYS = Object.keys(GOODS);
const PORTS = [['Panama', -79.7, 9], ['Suez', 32.5, 30.5], ['Bosphorus', 29, 41], ['Hormuz', 56.5, 26.5], ['Malacca', 101, 3], ['Taiwan Strait', 119.5, 24.5]];
// name, flag, the two chokepoints its imports pass through, longitude, latitude. Places on a map, nothing more
const LANDS = {
  brazil: ['Brazil', '🇧🇷', [0, 4], -52, -12], china: ['China', '🇨🇳', [4, 5], 104, 35], egypt: ['Egypt', '🇪🇬', [1, 2], 29, 25], europe: ['Europe', '🇪🇺', [1, 2], 10, 48], india: ['India', '🇮🇳', [3, 4], 78, 22], japan: ['Japan', '🇯🇵', [5, 0], 139, 37],
  mexico: ['Mexico', '🇲🇽', [0, 5], -102, 24], saudi: ['Saudi Arabia', '🇸🇦', [3, 1], 43, 22], korea: ['South Korea', '🇰🇷', [3, 5], 127, 38], uae: ['UAE', '🇦🇪', [3, 4], 54, 20], uk: ['UK', '🇬🇧', [1, 2], -3, 54], usa: ['USA', '🇺🇸', [0, 5], -98, 40],
};
const EVENTS = {
  suez: ['Canal blocked', 'Suez is shut to everyone.', '🚢'], panama: ['Canal blocked', 'Panama is shut to everyone.', '🚢'], drought: ['Drought', 'Every food industry makes 1 less.', '🏜️'], shortage: ['Chip shortage', 'Every chips industry makes 1 less.', '📉'],
  winter: ['Cold winter', 'Every country uses 2 energy instead of 1.', '❄️'], strike: ['Port strike', 'Each chokepoint carries 1 good per country instead of 2.', '✊'], election: ['Election season', 'Countries that keep no deal lose 1 stability.', '🗳️'],
};
const AGENDAS = {
  gate: ['Gatekeeper', 'Control three chokepoints at the end of a round', (s, p) => mine(s, p).length >= 3], trust: ['Trusted partner', 'Keep a deal with every other country, over the whole game', (s, p) => s.pids.every(q => q === p || s.kept[p].includes(q))],
  self: ['Self-sufficient', 'Have all four goods three rounds in a row', (s, p) => s.full[p] >= 3], stock: ['Stockpiler', 'End a round with at least 2 of every good left over', (s, p) => KEYS.every(k => s.stock[p][k] >= 2)],
  catch: ['Spycatcher', 'Make two correct accusations', (s, p) => s.right[p] >= 2], ghost: ['Ghost', 'Pull off two sabotages without being caught', (s, p) => s.ghost[p] >= 2],
};
const LEVEL = ['Open', 'Tariffs', 'Embargo'], TOP = 5, SHIPS = 6, STEPS = ['News', 'Deals', 'Secret orders', 'Actions', 'Results'];

const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0), plus = (a, b) => { for (const k of KEYS) if (b[k]) a[k] = (a[k] || 0) + b[k]; return a; };
const flag = (s, p) => LANDS[s.land[p]][1], land = (s, p) => LANDS[s.land[p]][0], via = (s, p) => LANDS[s.land[p]][2], who = (s, ctx, p) => `${flag(s, p)} ${ctx.name(p)}`;
const list = (g) => KEYS.filter(k => g[k]).map(k => `${g[k]} ${GOODS[k].icon}`).join('  ') || 'nothing';
const log = (s, t) => { s.log.unshift(t); s.log.length = Math.min(s.log.length, 14); }, sfx = (s, kind) => { s.sfxN = (s.sfxN || 0) + 1; s.sfx = { n: s.sfxN, kind }; };
const pair = (a, b) => [a, b].sort().join('|'), ten = (s, a, b) => s.ten[pair(a, b)] || { lvl: 0 }, embargoed = (s, p) => s.pids.some(q => q !== p && ten(s, p, q).lvl === 2);
const holder = (s, c) => { const l = s.pids.map(p => [s.ships[c][p] || 0, p]).sort((a, b) => b[0] - a[0]); return l[0] && l[0][0] > 0 && (!l[1] || l[1][0] < l[0][0]) ? l[0][1] : null; };
const mine = (s, p) => PORTS.map((_, c) => c).filter(c => holder(s, c) === p), fleet = (s, p) => s.ships.reduce((a, x) => a + (x[p] || 0), 0);
const need = (s) => ({ energy: s.event === 'winter' ? 2 : 1, chips: 1, minerals: 1, food: 1 });
// can p's imports pass here this round? Whoever shut it can still use it; an embargo closes what the other side controls
const opens = (s, p, c) => { const h = holder(s, c); return (!s.shut[c] || s.shut[c] === p) && !(h && h !== p && ten(s, p, h).lvl === 2); };
const room = (s, p) => via(s, p).filter(c => opens(s, p, c)).length * (s.event === 'strike' ? 1 : 2);
const sends = (d, p) => { const g = plus({}, p === d.a ? d.aGives : d.bGives); return d.fee && d.fee.p === p ? plus(g, { [d.fee.g]: 1 }) : g; }, other = (d, p) => (d.a === p ? d.b : d.a);
const keeps = (s, d, p) => !(s.broke[p] || []).includes(d.id), dealsOf = (s, p) => s.deals.filter(d => d.a === p || d.b === p);
// what p can still promise or spend: everything not set aside for a deal they're keeping
const spare = (s, p) => { const g = Object.assign({}, s.stock[p]); if (['results', 'verdict', 'over'].includes(s.phase)) return g; /* the deals are done */ for (const d of dealsOf(s, p)) if (keeps(s, d, p)) { const x = sends(d, p); KEYS.forEach(k => { g[k] -= x[k] || 0; }); } return g; };
const covers = (have, want) => KEYS.every(k => (have[k] || 0) >= (want[k] || 0)), canAgent = (s, p) => s.bench[p] !== s.round;
const taxed = (s, a, b) => { const t = ten(s, a, b); return t.lvl === 1 ? (t.by === a ? b : a) : null; };                   // who pays the extra good

function score(s, notes) { for (const up of [true, false]) for (const x of notes) if ((x.n > 0) === up) s.inf[x.p] = Math.max(0, s.inf[x.p] + x.n); s.notes.push(...notes); }
function calm(s, p, n, why) { s.stab[p] = Math.max(0, Math.min(TOP, s.stab[p] + n)); s.report[p].push([n, why]); }
const grant = (s, p, q) => { if (!s.grant.some(x => x.p === p && x.q === q)) s.grant.push({ p, q }); };
function escalate(s, ctx, p, q, free) {
  const t = ten(s, p, q); if (t.lvl >= 2) return; s.ten[pair(p, q)] = t.lvl ? { lvl: 2, by: t.by } : { lvl: 1, by: p }; if (!t.lvl && !free) grant(s, q, p);
  log(s, t.lvl ? `🚫 ${land(s, p)} and ${land(s, q)}: embargo` : `📈 ${land(s, p)} puts tariffs on ${land(s, q)}`); sfx(s, 'capture');
}

// ---------- the round ----------
function go(s, ctx, phase, secs) { s.phase = phase; s.done = []; s.page = {}; s.until = s.clock ? ctx.now() + secs * 1000 * s.clock : 0; }
function startRound(s, ctx) {
  s.event = s.round > 1 ? s.events[s.round - 2] : null; s.shut = {}; s.offers = []; s.deals = []; s.broke = {}; s.order = {}; s.truce = []; s.acc = {}; s.news = []; s.notes = []; s.cargo = {}; s.load = {}; s.may = s.grant; s.grant = []; s.report = Object.fromEntries(s.pids.map(p => [p, []])); s.was = s.hit; s.hit = [];
  for (const h of s.was) if (h.c != null) s.shut[h.c] = 'sabotage'; if (s.event === 'suez') s.shut[1] = 'event'; if (s.event === 'panama') s.shut[0] = 'event';
  s.made = {};
  for (const p of s.pids) { const g = {}; s.ind[p].forEach((x, i) => { let n = x.n; if (s.was.some(h => h.p === p && h.i === i)) n = rule(s, 'down') === 'less' ? n - 1 : 0; if ((s.event === 'drought' && x.g === 'food') || (s.event === 'shortage' && x.g === 'chips')) n--; if (n > 0) g[x.g] = (g[x.g] || 0) + n; }); s.made[p] = g; plus(s.stock[p], g); }
  go(s, ctx, 'news', s.may.length ? 30 : 15); log(s, `Round ${s.round}${s.event ? `: ${EVENTS[s.event][0]}` : ''}`); sfx(s, 'card');
}
const seq = (s) => s.pids.map((_, i) => s.pids[(i + s.round - 1) % s.pids.length]), turnOf = (s) => seq(s).find(p => !s.acted.includes(p));
function onward(s, ctx) {
  if (s.phase === 'news') { s.may = []; go(s, ctx, 'deals', 90); }
  else if (s.phase === 'deals') { s.offers = []; go(s, ctx, 'orders', 60); }
  else if (s.phase === 'orders') { s.acted = []; go(s, ctx, 'act', 30); sfx(s, 'step'); }
  else if (s.phase === 'act') { const p = turnOf(s); if (p) act(s, ctx, p, `${land(s, p)} waits`); }
  else if (s.phase === 'port') unload(s, ctx);
  else if (s.phase === 'results') verdict(s, ctx);
  else if (s.phase === 'verdict') { if (s.round >= s.rounds) return finish(s); s.round++; startRound(s, ctx); }
}
function act(s, ctx, p, text) { s.acted.push(p); log(s, text); s.page = {}; s.until = s.clock ? ctx.now() + 30000 * s.clock : 0; if (!turnOf(s)) deliver(s, ctx); }

// deals: who kept their word, and what's on its way
function deliver(s, ctx) {
  const notes = []; for (const p of s.pids) s.cargo[p] = [];
  for (const d of s.deals) {
    const [a, b] = [d.a, d.b], ka = keeps(s, d, a), kb = keeps(s, d, b), ship = (from, to) => KEYS.forEach(k => { for (let i = 0; i < (sends(d, from)[k] || 0); i++) s.cargo[to].push({ g: k, from }); });
    for (const [p, q, k, o] of [[a, b, ka, kb], [b, a, kb, ka]]) { if (k) { if (!s.kept[p].includes(q)) s.kept[p].push(q); ship(p, q); } else { notes.push({ p, n: -1, why: `broke a deal with ${land(s, q)}` }); s.news.push({ icon: '💔', text: `${land(s, p)} broke a deal with ${land(s, q)}`, sub: rule(s, 'terms') === 'yes' ? `promised ${list(sends(d, p))} for ${list(sends(d, q))}` : '' }); if (o) grant(s, q, p); } }
    if (ka && kb && !s.pals.includes(pair(a, b))) { s.pals.push(pair(a, b)); notes.push({ p: a, n: 1, why: `first deal kept with ${land(s, b)}` }, { p: b, n: 1, why: `first deal kept with ${land(s, a)}` }); }
  }
  score(s, notes);
  for (const p of s.pids) s.load[p] = best(s, p); const full = s.pids.filter(p => room(s, p) && s.cargo[p].length > room(s, p)); go(s, ctx, 'port', 25); s.done = s.pids.filter(p => !full.includes(p)); if (!full.length) unload(s, ctx);
}
// the sensible choice when not everything fits: first what you'd run out of, then whatever you have least of
function best(s, p) {
  const have = Object.assign({}, s.stock[p]), out = []; dealsOf(s, p).forEach(d => { if (keeps(s, d, p)) { const x = sends(d, p); KEYS.forEach(k => { have[k] -= x[k] || 0; }); } }); const n = need(s);
  while (out.length < Math.min(room(s, p), s.cargo[p].length)) { const i = s.cargo[p].map((_, j) => j).filter(j => !out.includes(j)).sort((a, b) => (have[s.cargo[p][a].g] - n[s.cargo[p][a].g]) - (have[s.cargo[p][b].g] - n[s.cargo[p][b].g]))[0]; out.push(i); have[s.cargo[p][i].g]++; }
  return out;
}
function unload(s, ctx) {
  s.got = {}; for (const p of s.pids) { s.got[p] = {}; for (const i of s.load[p]) { const x = s.cargo[p][i]; if (!s.stock[x.from]) continue; s.stock[x.from][x.g]--; s.got[p][x.g] = (s.got[p][x.g] || 0) + 1; } }
  for (const p of s.pids) { plus(s.stock[p], s.got[p]); const left = s.cargo[p].length - s.load[p].length; if (left) s.report[p].push([0, `${left} good${left > 1 ? 's' : ''} couldn’t get through`]); }
  const n = need(s);
  for (const p of s.pids) {
    const short = KEYS.flatMap(k => Array(Math.max(0, n[k] - s.stock[p][k])).fill(k)); KEYS.forEach(k => { s.stock[p][k] = Math.max(0, s.stock[p][k] - n[k]); }); s.full[p] = short.length ? 0 : s.full[p] + 1; const war = embargoed(s, p);
    if (short.length) calm(s, p, -short.length, `short of ${short.map(k => GOODS[k].icon).join(' ')}`); else if (!war) { if (s.stab[p] < TOP) calm(s, p, 1, 'had everything'); else s.report[p].push([0, 'had everything']); }
    if (war && rule(s, 'embargo') === 'cost') calm(s, p, -1, 'embargo'); if (s.event === 'election' && !dealsOf(s, p).some(d => keeps(s, d, p))) calm(s, p, -1, 'kept no deals');
  }
  sabotage(s, ctx); go(s, ctx, 'results', s.hit.length ? 75 : 25); sfx(s, s.hit.length ? 'capture' : 'step');
}

// ---------- espionage ----------
const same = (a, b) => (a.c != null ? a.c === b.c : a.p === b.p && a.i === b.i), aim = (s, t) => (t.c != null ? PORTS[t.c][0] : `${land(s, t.p)}’s ${GOODS[s.ind[t.p][t.i].g].name}`);
const targets = (s, p) => PORTS.map((_, c) => ({ c })).concat(s.pids.filter(q => q !== p).flatMap(q => s.ind[q].map((x, i) => ({ p: q, i })).filter(t => s.ind[q][t.i].kind !== 'secret'))).filter(t => !s.was.some(h => same(h, t)));
function sabotage(s) {
  const o = s.pids.map(p => ({ p, o: s.order[p] })).filter(x => x.o), guards = o.filter(x => x.o.v === 'guard').map(x => x.o);
  for (const { p, o: x } of o) if (x.v === 'sabotage') {
    if (guards.some(g => (x.c != null ? g.c === x.c : g.p === x.p))) { s.bench[p] = s.round + 1; s.news.push({ icon: '🛡️', text: `${land(s, p)} was caught sabotaging ${aim(s, x)}`, sub: 'It was guarded, so nothing happened. Their agent sits out next round.' }); continue; }
    const h = s.hit.find(y => same(y, x)); if (h) h.by.push(p); else s.hit.push(x.c != null ? { c: x.c, by: [p] } : { p: x.p, i: x.i, by: [p] });
  }
  for (const h of s.hit) h.clue = clue(s, h);
}
// everyone who might have done it, from what the whole table knows
const suspects = (s, h) => s.pids.filter(p => p !== h.p && canAgent(s, p) && s.bench[p] !== s.round + 1);
function clue(s, h) {
  const all = suspects(s, h), says = [], put = (yes, no, f) => { const v = f(h.by[0]); if (h.by.every(p => f(p) === v)) says.push([v ? yes : no, all.filter(p => f(p) === v).length]); };
  PORTS.forEach(([n], c) => put(`relies on ${n}`, `doesn’t rely on ${n}`, p => via(s, p).includes(c))); KEYS.forEach(k => put(`has a big ${GOODS[k].name} industry`, `has no big ${GOODS[k].name} industry`, p => s.ind[p][0].g === k));
  put('controls a chokepoint', 'controls no chokepoint', p => mine(s, p).length > 0); put('has tariffs or an embargo with somebody', 'is on open terms with everyone', p => s.pids.some(q => q !== p && ten(s, p, q).lvl)); put('broke a deal this round', 'broke no deals this round', p => dealsOf(s, p).some(d => !keeps(s, d, p)));
  const ok = says.filter(x => x[1] >= 2), sharp = ok.filter(x => x[1] < all.length), l = sharp.length ? sharp : ok; if (!l.length) return 'The culprit left no trace';
  return `The culprit ${l[(s.round * 7 + s.hit.indexOf(h) * 3 + s.seed) % l.length][0]}`;
}
function verdict(s, ctx) {
  const notes = [], W = Number(rule(s, 'wrong')), out = [];
  for (const p of s.pids) {
    const a = s.acc[p]; if (!a || !s.hit[a.i]) continue; const h = s.hit[a.i], yes = h.by.includes(a.q); out.push({ p, q: a.q, i: a.i, yes });
    if (yes) { notes.push({ p, n: 2, why: 'accused the right country' }); s.right[p]++; if (!(h.caught = h.caught || []).includes(a.q)) { h.caught.push(a.q); s.bench[a.q] = s.round + 1; notes.push({ p: a.q, n: -2, why: `caught sabotaging ${aim(s, h)}` }); } if (h.p === p || (h.c != null && via(s, p).includes(h.c))) grant(s, p, a.q); }
    else notes.push({ p, n: -W, why: `wrongly accused ${land(s, a.q)}` }, { p: a.q, n: W, why: 'wrongly accused' });
  }
  for (const h of s.hit) for (const p of h.by) if (!(h.caught || []).includes(p)) s.ghost[p]++;
  s.pids.forEach(p => { const n = mine(s, p).length; if (n >= 2) notes.push({ p, n: 1, why: `controls ${n} chokepoints` }); });
  s.notes = []; score(s, notes); s.said = out; const extra = s.pids.filter(p => !s.goal[p].done && AGENDAS[s.goal[p].id][2](s, p)); extra.forEach(p => { s.goal[p].done = true; }); score(s, extra.map(p => ({ p, n: 3, why: 'secret agenda complete' })));
  go(s, ctx, 'verdict', 18); sfx(s, extra.length || out.some(x => x.yes) ? 'win' : 'step');
}
function finish(s) { s.phase = 'over'; s.until = 0; const any = s.pids.some(p => s.stab[p] > 0); s.out = any ? s.pids.filter(p => !s.stab[p]) : []; s.rank = s.pids.slice().sort((a, b) => s.out.includes(a) - s.out.includes(b) || s.inf[b] - s.inf[a] || s.stab[b] - s.stab[a]); sfx(s, 'win'); }

function begin(s, ctx) {
  const all = (f) => Object.fromEntries(s.pids.map((p, i) => [p, f(p, i)])), n = s.pids.length, g = ctx.shuffle(KEYS); let major, minor;
  if (n === 3) { major = g.slice(0, 3); minor = [g[3], g[3], g[3]]; } else if (n === 4) { major = g; minor = g.map((_, i) => g[(i + 1) % 4]); } else { major = [g[0], g[0], g[1], g[2], g[3]]; const [x, y, z] = [g[1], g[2], g[3]]; minor = [x, y, y, x, z]; if (minor[4] === major[4]) { minor[4] = x; minor[3] = x; minor[0] = z; } }
  const bag = ctx.shuffle(Object.keys(AGENDAS)), sit = ctx.shuffle(s.pids.map((_, i) => i));
  Object.assign(s, { ind: all((p, i) => [{ g: major[sit[i]], n: 3, kind: 'major' }, { g: minor[sit[i]], n: 1, kind: 'minor' }, { g: ctx.pick(KEYS), n: 1, kind: 'secret' }]), goal: all((p, i) => ({ id: bag[i % bag.length], done: false })), stock: all(() => ({ energy: 0, chips: 0, minerals: 0, food: 0 })), stab: all(() => TOP), inf: all(() => 0), ships: PORTS.map(() => ({})),
    ten: {}, kept: all(() => []), full: all(() => 0), right: all(() => 0), ghost: all(() => 0), built: all(() => 0), intel: all(() => []), bench: {}, pals: [], hit: [], grant: [], log: [], acted: [], said: [], out: [], seed: ctx.rint(0, 999), round: 1 });
  for (const p of s.pids) for (const c of via(s, p)) s.ships[c][p] = 1; const canal = ctx.pick(['suez', 'panama']); s.events = ctx.shuffle([canal, 'drought', 'shortage', 'winter', 'strike', 'election']).slice(0, s.rounds - 1); startRound(s, ctx);
}

module.exports = {
  id: 'choke', mood: 'board', name: 'Narrow Straits', tagline: 'Trade wars, shut straits and secret saboteurs', min: 3, max: 5, time: '60 min', wide: true,
  about: 'Every country needs four goods and makes only two or three. So make deals out loud, then secretly keep them or break them. Take control of the world’s narrow straits, start a trade war, and work out who’s behind the sabotage.',
  okState: (s) => !!s.land && (s.phase === 'setup' || (Array.isArray(s.ships) && !!s.ind)),
  create(pids, ctx) { const l = ctx.shuffle(Object.keys(LANDS)); return { pids, phase: 'setup', rounds: 6, clock: 1, land: Object.fromEntries(pids.map((p, i) => [p, l[i % l.length]])), log: [], rank: [], until: 0, page: {} }; },
  tick(s, ctx) { if (s.until && ctx.now() >= s.until && s.phase !== 'setup' && s.phase !== 'over') onward(s, ctx); },

  remove(s, pid, ctx) {
    if (s.phase === 'setup') { s.pids = s.pids.filter(p => p !== pid); return; } const turn = s.phase === 'act' && turnOf(s);
    s.pids = s.pids.filter(p => p !== pid); s.rank = s.rank.filter(p => p !== pid); if (s.phase === 'over') return;
    const free = (l) => l.filter(x => x.p !== pid && x.q !== pid); s.deals = s.deals.filter(d => d.a !== pid && d.b !== pid); s.offers = s.offers.filter(o => o.from !== pid && o.to !== pid); s.may = free(s.may); s.grant = free(s.grant); s.notes = free(s.notes); s.said = free(s.said); s.done = s.done.filter(p => p !== pid); s.acted = s.acted.filter(p => p !== pid);
    s.ships.forEach(x => { delete x[pid]; }); for (const c of Object.keys(s.shut)) if (s.shut[c] === pid) delete s.shut[c]; for (const k of Object.keys(s.ten)) if (k.split('|').includes(pid)) delete s.ten[k]; delete s.acc[pid]; delete s.order[pid]; delete s.page[pid];
    for (const p of s.pids) { if (s.order[p] && s.order[p].p === pid) delete s.order[p]; if (s.acc[p] && s.acc[p].q === pid) delete s.acc[p]; if (s.page[p]) s.page[p] = {}; if (s.cargo[p]) { const ok = s.cargo[p].filter(x => x.from !== pid); if (ok.length < s.cargo[p].length) { s.cargo[p] = ok; s.load[p] = best(s, p); } } }
    // accusations point at a sabotage by its number, so nothing is taken out of the list while people are accusing
    if (s.phase !== 'results') s.hit = s.hit.filter(h => h.p !== pid); s.was = s.was.filter(h => h.p !== pid); s.hit.forEach(h => { h.by = h.by.filter(p => p !== pid); if (h.p === pid) h.gone = true; }); if (s.phase === 'results') for (const p of s.pids) if (s.acc[p] && s.hit[s.acc[p].i].gone) delete s.acc[p];
    log(s, `${ctx.name(pid)} left the table`); if (s.pids.length < 2) return finish(s);
    if (turn) { if (turn === pid) s.until = s.clock ? ctx.now() + 30000 * s.clock : 0; if (!turnOf(s)) deliver(s, ctx); } else if (s.pids.every(p => s.done.includes(p))) onward(s, ctx);
  },

  action(s, pid, m, ctx) {
    const host = ctx.isHost(pid), inGame = s.pids.includes(pid), to = String(m.to), good = String(m.g), c = Number(m.c), isPal = s.pids.includes(to) && to !== pid;
    if (s.phase === 'setup') {
      if (m.type === 'land' && inGame) { const v = String(m.v); if (!Object.keys(LANDS).includes(v)) return; if (s.pids.some(p => p !== pid && s.land[p] === v)) return 'Somebody already has that country'; s.land[pid] = v; return; }
      if (!host) return; if (m.type === 'set' && m.key === 'rounds') s.rounds = N.fit(m.v, ROUNDS) || s.rounds; if (m.type === 'set' && m.key === 'clock' && [0, 1, 2].includes(m.v)) s.clock = m.v;
      if (m.type === 'begin') { if (s.pids.length < 3) return 'Narrow Straits needs 3 players'; begin(s, ctx); } return;
    }
    if (s.phase === 'over') { if (m.type === 'again' && host) { const { rounds, clock, rules, land: l } = s, all = s.pids.slice(); for (const k of Object.keys(s)) delete s[k]; Object.assign(s, module.exports.create(all, ctx), { rounds, clock, rules, land: l }); } return; }
    if (m.type === 'next' && host) { onward(s, ctx); return; }
    if (!inGame) return; const pg = s.page[pid] || {}, ready = () => { if (!s.done.includes(pid)) s.done.push(pid); s.page[pid] = {}; if (s.pids.every(p => s.done.includes(p))) onward(s, ctx); };
    if (m.type === 'page') { s.page[pid] = m.v ? { v: String(m.v) } : {}; return; }
    if (m.type === 'wait') { s.done = s.done.filter(p => p !== pid); return; }

    if (s.phase === 'news') {
      if (m.type === 'strike' && s.may.some(x => x.p === pid && x.q === to)) { s.may = s.may.filter(x => x.p !== pid || x.q !== to); escalate(s, ctx, pid, to, true); return; }
      if (m.type === 'ready') ready(); return;
    }
    if (s.phase === 'deals') {
      if (m.type === 'ready') return ready();
      if (m.type === 'truce' && isPal && ten(s, pid, to).lvl) { const k = pid + '>' + to; if (s.truce.includes(k)) { s.truce = s.truce.filter(x => x !== k); return; } if (s.truce.includes(to + '>' + pid)) { s.truce = s.truce.filter(x => x !== to + '>' + pid); delete s.ten[pair(pid, to)]; s.offers = s.offers.filter(o => pair(o.from, o.to) !== pair(pid, to)); log(s, `🕊️ Truce: ${land(s, pid)} and ${land(s, to)}`); sfx(s, 'bet'); } else s.truce.push(k); return; }
      if (m.type === 'open' && isPal) { if (ten(s, pid, to).lvl === 2) return 'No deals under an embargo'; if (s.deals.some(d => pair(d.a, d.b) === pair(pid, to))) return 'You already have a deal this round'; s.page[pid] = { v: 'offer', to, give: {}, get: {}, fee: null }; return; }
      if (pg.v === 'offer' && ['add', 'fee', 'clear', 'send'].includes(m.type)) {
        const pays = taxed(s, pid, pg.to);
        if (m.type === 'clear') { s.page[pid] = { v: 'offer', to: pg.to, give: {}, get: {}, fee: null }; return; }
        if (m.type === 'add') { if (!KEYS.includes(good) || !['give', 'get'].includes(m.side)) return; const side = pg[m.side]; if (sum(side) >= 4) return 'Four goods at most'; if (m.side === 'give' && (side[good] || 0) + (pays === pid && pg.fee === good ? 1 : 0) >= spare(s, pid)[good]) return 'You don’t have any more'; side[good] = (side[good] || 0) + 1; return; }
        if (m.type === 'fee') { if (KEYS.includes(good) && pays) pg.fee = good; return; }
        if (!sum(pg.give) || !sum(pg.get)) return 'A deal needs something from both sides'; if (pays && !pg.fee) return 'Pick the extra good for the tariff';
        const o = { id: s.nextId = (s.nextId || 0) + 1, from: pid, to: pg.to, give: pg.give, get: pg.get, fee: pays ? { p: pays, g: pg.fee } : null }; if (!covers(spare(s, pid), sends(asDeal(o), pid))) return 'You don’t have all that';
        s.offers = s.offers.filter(x => pair(x.from, x.to) !== pair(pid, pg.to)).concat(o); s.page[pid] = {}; s.done = s.done.filter(p => p !== pg.to); sfx(s, 'bet'); return;
      }
      const o = s.offers.find(x => x.id === m.id); if (!o) return m.type === 'accept' ? 'That offer is gone' : undefined;
      if ((m.type === 'refuse' && o.to === pid) || (m.type === 'cancel' && o.from === pid)) { s.offers = s.offers.filter(x => x !== o); return; }
      if (m.type === 'accept' && o.to === pid) {
        const d = asDeal(o); if (!covers(spare(s, pid), sends(d, pid))) return 'You don’t have all that'; if (!covers(spare(s, o.from), sends(d, o.from))) { s.offers = s.offers.filter(x => x !== o); return 'They’ve promised those goods to somebody else'; }
        s.deals.push(d); s.offers = s.offers.filter(x => x !== o); log(s, `🤝 ${land(s, d.a)} and ${land(s, d.b)} have a deal`); sfx(s, 'bet');
      } return;
    }
    if (s.phase === 'orders') {
      if (m.type === 'ready') return ready(); if (s.done.includes(pid)) return;
      if (m.type === 'word') { const d = dealsOf(s, pid).find(x => x.id === m.id); if (!d) return; const l = s.broke[pid] || []; s.broke[pid] = m.keep ? l.filter(x => x !== d.id) : l.includes(d.id) ? l : l.concat(d.id); return; }
      if (!canAgent(s, pid)) return; const last = s.round >= s.rounds, set = (o) => { s.order[pid] = o; s.page[pid] = {}; }, was = s.order[pid]; if (was && was.v === 'spy') return 'Your agent is busy spying';
      if (m.type === 'none') { delete s.order[pid]; return; }
      if (m.type === 'spy' && isPal && ['deals', 'secret', 'agenda'].includes(m.what)) { set({ v: 'spy', p: to, what: m.what }); s.intel[pid].unshift({ round: s.round, p: to, text: seen(s, ctx, to, m.what) }); return; }
      if (m.type === 'sabotage' && !last) { const t = m.to != null ? { p: to, i: Number(m.i) } : { c }; if (targets(s, pid).some(x => same(x, t))) set(Object.assign({ v: 'sabotage' }, t)); return; }
      if (m.type === 'guard') { if (m.to != null ? s.pids.includes(to) : PORTS[c]) set(m.to != null ? { v: 'guard', p: to } : { v: 'guard', c }); } return;
    }
    if (s.phase === 'act') {
      if (turnOf(s) !== pid) return 'Wait for your turn'; const L = land(s, pid);
      if (m.type === 'pass') return act(s, ctx, pid, `${L} waits`);
      if (m.type === 'pay' && KEYS.includes(good)) { const l = pg.pay || []; s.page[pid] = { v: 'build', pay: l.includes(good) ? l.filter(k => k !== good) : l.concat(good).slice(-2) }; return; }
      if (m.type === 'build') { const l = pg.pay || []; if (s.built[pid] >= 2) return 'You’ve built twice already'; if (l.length !== 2 || !l.every(k => spare(s, pid)[k] > 0)) return 'Pick 2 different goods you can spare'; l.forEach(k => { s.stock[pid][k]--; }); const g = ctx.pick(KEYS); s.ind[pid].push({ g, n: 1, kind: 'minor' }); s.built[pid]++; sfx(s, 'build'); return act(s, ctx, pid, `🏭 ${L} builds: 1 ${GOODS[g].icon} a round`); }
      if (m.type === 'ship' && PORTS[c]) { if (fleet(s, pid) >= SHIPS || (pg.moved || 0)) return 'You can only move ships now'; s.ships[c][pid] = (s.ships[c][pid] || 0) + 1; sfx(s, 'step'); return act(s, ctx, pid, `🚢 ${L} sends a new ship to ${PORTS[c][0]}`); }
      if (m.type === 'from' && PORTS[c] && s.ships[c][pid]) { s.page[pid] = { v: 'move', from: c, moved: pg.moved || 0, text: pg.text }; return; }
      if (m.type === 'dest' && PORTS[c] && pg.from != null && pg.from !== c && s.ships[pg.from][pid]) { s.ships[pg.from][pid]--; s.ships[c][pid] = (s.ships[c][pid] || 0) + 1; const n = (pg.moved || 0) + 1, text = [pg.text, `${PORTS[pg.from][0]} → ${PORTS[c][0]}`].filter(Boolean).join(', '); sfx(s, 'step'); if (n >= 2) return act(s, ctx, pid, `🚢 ${L}: ${text}`); s.page[pid] = { v: 'move', moved: n, text }; return; }
      if (m.type === 'moved' && pg.moved) return act(s, ctx, pid, `🚢 ${L}: ${pg.text}`);
      if (pg.moved) return 'Finish moving your ships first';
      if (m.type === 'escalate' && isPal) { if (ten(s, pid, to).lvl >= 2) return 'It can’t get any worse'; escalate(s, ctx, pid, to); return act(s, ctx, pid, `${L} raised the tension`); }
      if (m.type === 'shut' && PORTS[c]) { if (holder(s, c) !== pid) return 'You don’t control it'; if (s.stab[pid] < 1) return 'Your country is too shaky'; if (s.shut[c]) return 'It’s shut already'; s.shut[c] = pid; calm(s, pid, -1, `shut ${PORTS[c][0]}`); sfx(s, 'capture'); return act(s, ctx, pid, `⛔ ${L} shuts ${PORTS[c][0]} to everyone else`); }
      return;
    }
    if (s.phase === 'port') { if (s.done.includes(pid)) return; if (m.type === 'load') { const i = Number(m.i), l = s.load[pid]; if (!s.cargo[pid][i]) return; if (l.includes(i)) s.load[pid] = l.filter(x => x !== i); else if (l.length < room(s, pid)) l.push(i); else return 'That’s all that fits. Take something out first'; return; } if (m.type === 'ready') ready(); return; }
    if (s.phase === 'results') { if (m.type === 'ready') return ready(); if (s.done.includes(pid)) return; if (m.type === 'blame') { const i = Number(m.i), h = s.hit[i]; if (h && !h.gone && isPal && suspects(s, h).includes(to)) s.acc[pid] = { i, q: to }; } if (m.type === 'none') delete s.acc[pid]; return; }
    if (s.phase === 'verdict' && m.type === 'ready') ready();
  },

  tv(s, ctx) {
    const title = 'Narrow Straits', next = (label) => ({ t: 'buttons', small: true, items: [{ label: label || 'Next', cls: label ? 'ghost' : '', act: { type: 'next' } }] });
    if (s.phase === 'setup') return { title, components: [{ t: 'h', text: '🚢 Narrow Straits', sub: 'Everybody needs everybody. Nobody trusts anybody.' }, { t: 'steps', across: true, items: HOW }, { t: 'list', two: true, title: 'At the table', items: s.pids.map(p => ({ text: who(s, ctx, p), sub: `${land(s, p)} · imports through ${via(s, p).map(c => PORTS[c][0]).join(' and ')}`, color: ctx.color(p) })) }, ...opts(s), begins] };
    if (s.phase === 'over') return { title, components: [{ t: 'row', children: [[chart(s, ctx)], [result(s, ctx), counted(s, ctx), { t: 'buttons', items: [again] }]] }] };
    const side = [{ t: 'steps', small: true, now: at(s), items: STEPS.map(t => ({ title: t === 'Secret orders' ? 'Orders' : t })) }], clock = s.until ? { t: 'timer', endsAt: s.until } : null, left = s.pids.filter(p => !s.done.includes(p)).map(p => ctx.name(p)).join(', ');
    if (s.phase === 'news') side.push(paper(s), { t: 'p', text: s.may.length ? `Still angry: ${s.may.map(x => `${land(s, x.p)} may hit back at ${land(s, x.q)}`).join('. ')}.` : 'Every industry has made its goods. Look at your phone.' });
    if (s.phase === 'deals') side.push({ t: 'big', label: `Round ${s.round} of ${s.rounds}`, text: 'Make deals!', sub: 'Talk out loud, then seal it on your phones.' }, { t: 'list', title: 'Sealed deals', items: s.deals.map(d => ({ text: `${who(s, ctx, d.a)} 🤝 ${who(s, ctx, d.b)}`, sub: 'Only they know the terms' })), empty: 'None yet' });
    if (s.phase === 'orders') side.push({ t: 'big', label: 'Secret orders', text: 'Can you keep your word?', sub: 'Give your agent an order, and keep or break each deal.' });
    if (s.phase === 'act') side.push({ t: 'big', label: 'One action each', text: `${ctx.name(turnOf(s))}’s turn`, sub: `Then: ${seq(s).filter(p => !s.acted.includes(p)).slice(1).map(p => ctx.name(p)).join(', ') || 'the results'}`, color: ctx.color(turnOf(s)) });
    if (s.phase === 'port') side.push({ t: 'big', label: 'At the port', text: 'Not everything fits', sub: `${left} must choose what gets through.` });
    if (s.phase === 'results') side.push(...told(s, ctx), fallout(s, ctx));
    if (s.phase === 'verdict') side.push(...judged(s, ctx));
    if (['news', 'deals', 'orders', 'results'].includes(s.phase) && left) side.push({ t: 'p', cls: 'muted', text: `Waiting for ${left}` });
    if (s.phase === 'act' || s.phase === 'deals' || s.phase === 'news') side.push({ t: 'list', title: 'Latest', items: s.log.slice(0, 4).map(text => ({ text })) });
    side.push(clock, next(s.phase === 'verdict' ? null : 'Don’t wait any longer'));
    return { title, components: [{ t: 'row', children: [[chart(s, ctx), Object.assign(standings(s, ctx), { two: true }), tensions(s, ctx)].filter(Boolean), side.filter(Boolean)] }] };
  },

  phone(s, pid, ctx) {
    const title = 'Narrow Straits', host = ctx.isHost(pid), p = pid, L = (q) => `${flag(s, q)} ${ctx.name(q)}`, others = s.pids.filter(q => q !== p), back = { t: 'buttons', small: true, items: [{ label: '↩ Back', cls: 'ghost', act: { type: 'page' } }] };
    if (s.phase === 'setup') return { title, components: [{ t: 'big', label: 'You lead', text: `${flag(s, p)} ${land(s, p)}`, sub: `Your imports pass through ${via(s, p).map(c => PORTS[c][0]).join(' and ')}`, color: ctx.color(p) }, { t: 'steps', items: HOW }, { t: 'choice', cols: 2, title: 'Pick a country. Any of them can make anything', items: Object.entries(LANDS).map(([k, x]) => ({ label: `${x[1]} ${x[0]}`, sub: x[2].map(c => PORTS[c][0]).join(' + '), selected: s.land[p] === k, disabled: s.pids.some(q => q !== p && s.land[q] === k), act: { type: 'land', v: k } })) }].concat(host ? [...opts(s), begins] : []) };
    if (s.phase === 'over') return { title: 'Game over', components: [result(s, ctx), counted(s, ctx)].concat(host ? [{ t: 'buttons', items: [again] }] : []) };
    const pg = s.page[p] || {}, sp = spare(s, p), clock = s.until ? { t: 'timer', endsAt: s.until } : null, foot = [secrets(s, p), standings(s, ctx), tensions(s, ctx)], ok = (label) => ({ t: 'buttons', items: [{ label, cls: 'primary', act: { type: 'ready' } }] }), out = (t, ...c) => ({ title: t, components: c.flat().filter(Boolean) });
    const waiting = s.done.includes(p) && s.phase !== 'port' && { t: 'big', cls: 'wait', text: 'Done', sub: `Waiting for ${s.pids.filter(q => !s.done.includes(q)).map(q => ctx.name(q)).join(', ')}` };
    if (s.phase === 'news') { const may = s.may.filter(x => x.p === p && ten(s, p, x.q).lvl < 2); return out('News', waiting || paper(s), { t: 'p', text: `Your industries made ${list(s.made[p])}.` }, bag(s, p), may.length && !waiting ? { t: 'choice', cols: 1, title: 'You were wronged! Hit back for free, now or never', items: may.map(x => ({ label: `${L(x.q)}: ${ten(s, p, x.q).lvl ? 'turn it into an embargo' : 'put tariffs on them'}`, sub: 'They get no free answer to this', act: { type: 'strike', to: x.q } })) } : null, waiting ? null : ok('Ready'), foot); }
    if (s.phase === 'deals') {
      if (pg.v === 'offer') {
        const q = pg.to, pays = taxed(s, p, q), side = (k, t) => ({ t: 'choice', cols: 4, title: t, items: KEYS.map(g => ({ label: `${GOODS[g].icon} ${pg[k][g] || 0}`, sub: k === 'give' ? `of ${sp[g]}` : GOODS[g].name, selected: !!pg[k][g], disabled: k === 'give' && sp[g] < 1, act: { type: 'add', side: k, g } })) });
        return out('An offer', { t: 'h', text: `An offer to ${L(q)}`, sub: `${land(s, q)} makes ${makes(s, q)}. Tap a good to add one.` }, side('give', 'You give'), side('get', 'You get'), pays ? { t: 'choice', cols: 4, title: pays === p ? 'Their tariff: you pay 1 more' : 'Your tariff: they pay 1 more', items: KEYS.map(g => ({ label: GOODS[g].icon, sub: GOODS[g].name, selected: pg.fee === g, act: { type: 'fee', g } })) } : null, { t: 'buttons', items: [{ label: 'Send the offer', cls: 'primary', act: { type: 'send' } }, { label: 'Start over', cls: 'ghost', act: { type: 'clear' } }] }, back);
      }
      const inbox = s.offers.filter(o => o.to === p).flatMap(o => { const d = asDeal(o), can = covers(sp, sends(d, p)); return [{ t: 'big', label: `${L(o.from)} offers a deal`, text: `Get ${list(sends(d, o.from))}`, sub: `for ${list(sends(d, p))}${can ? '' : '. You don’t have that'}`, color: ctx.color(o.from) }, { t: 'buttons', items: [{ label: 'Seal the deal', cls: 'primary', disabled: !can, act: { type: 'accept', id: o.id } }, { label: 'No', cls: 'ghost', act: { type: 'refuse', id: o.id } }] }]; });
      return out('Deals', inbox, waiting || (inbox.length ? null : { t: 'big', label: `Round ${s.round} of ${s.rounds}`, text: 'Make deals!', sub: lacks(s, p) }), bag(s, p), { t: 'choice', cols: 1, title: 'Who do you deal with? One deal each', items: others.map(q => { const d = s.deals.find(x => pair(x.a, x.b) === pair(p, q)), o = s.offers.find(x => x.from === p && x.to === q), t = ten(s, p, q);
        return { label: L(q), sub: d ? `🤝 sealed: you give ${list(sends(d, p))}, you get ${list(sends(d, q))}` : t.lvl === 2 ? '🚫 embargo: no deals' : o ? `offer sent: ${list(sends(asDeal(o), p))} for ${list(sends(asDeal(o), q))}. Tap to change it` : `makes ${makes(s, q)}${t.lvl ? ` · 📈 tariff, ${taxed(s, p, q) === p ? 'you pay' : 'they pay'} 1 more` : ''}`, disabled: !!d || t.lvl === 2, act: { type: 'open', to: q } }; }) },
      others.some(q => ten(s, p, q).lvl) ? { t: 'choice', cols: 1, title: 'Make peace? You both have to tap', items: others.filter(q => ten(s, p, q).lvl).map(q => ({ label: `🕊️ Truce with ${L(q)}`, sub: s.truce.includes(p + '>' + q) ? 'You asked. Tap to take it back' : s.truce.includes(q + '>' + p) ? 'They want a truce!' : LEVEL[ten(s, p, q).lvl], selected: s.truce.includes(p + '>' + q), act: { type: 'truce', to: q } })) } : null, clock, waiting ? { t: 'buttons', small: true, items: [{ label: 'I’m not done yet', cls: 'ghost', act: { type: 'wait' } }] } : ok('I’m done dealing'), foot);
    }
    if (s.phase === 'orders') {
      const o = s.order[p], able = canAgent(s, p), last = s.round >= s.rounds; if (waiting) return out('Secret orders', waiting, clock, words(s, p, L, true), able ? { t: 'p', cls: 'muted', text: `Your agent: ${said(s, o)}` } : null, { t: 'buttons', small: true, items: [{ label: 'Change my orders', cls: 'ghost', act: { type: 'wait' } }] }, foot);
      if (pg.v === 'spy') return out('Spy', { t: 'h', text: '🕵️ Spy on whom?', sub: 'You see it at once, before you decide on your deals.' }, others.map(q => ({ t: 'choice', cols: 3, title: `${L(q)}, ${land(s, q)}`, items: [['deals', 'Their deals', 'this round'], ['secret', 'Secret industry', 'what they make'], ['agenda', 'Agenda', 'what they’re after']].map(([what, label, sub]) => ({ label, sub, act: { type: 'spy', to: q, what } })) })), back);
      if (pg.v === 'sabotage') { const l = targets(s, p); return out('Sabotage', { t: 'h', text: '💣 Sabotage what?', sub: `It’s ${rule(s, 'down') === 'less' ? 'slowed down or shut' : 'shut'} for all of next round. The TV gives everyone a clue about you.` }, { t: 'choice', cols: 2, title: 'A chokepoint', items: l.filter(t => t.c != null).map(t => ({ label: PORTS[t.c][0], sub: relies(s, t.c, ctx), act: { type: 'sabotage', c: t.c } })) }, { t: 'choice', cols: 2, title: 'An industry', items: l.filter(t => t.p).map(t => { const x = s.ind[t.p][t.i]; return { label: `${GOODS[x.g].icon} ${L(t.p)}`, sub: `makes ${x.n} ${GOODS[x.g].name}`, act: { type: 'sabotage', to: t.p, i: t.i } }; }) }, back); }
      if (pg.v === 'guard') return out('Guard', { t: 'h', text: '🛡️ Guard what?', sub: 'Sabotage there fails, and the TV names whoever tried it.' }, { t: 'choice', cols: 2, title: 'A country, with all its industries', items: s.pids.map(q => ({ label: L(q), sub: q === p ? 'your own' : land(s, q), act: { type: 'guard', to: q } })) }, { t: 'choice', cols: 2, title: 'A chokepoint', items: PORTS.map((x, c) => ({ label: x[0], sub: relies(s, c, ctx), act: { type: 'guard', c } })) }, back);
      return out('Secret orders', { t: 'big', label: `Round ${s.round} of ${s.rounds}`, text: 'Secret orders', sub: 'Nobody else sees this.' }, clock, o && o.v === 'spy' ? { t: 'big', label: 'Your spy reports', text: '🕵️', sub: s.intel[p][0].text } : null, words(s, p, L),
        !able ? { t: 'p', text: '🚷 Your agent was caught and sits out this round.' } : o && o.v === 'spy' ? null : { t: 'choice', cols: 1, title: `Your agent: ${said(s, o)}`, items: [['spy', '🕵️ Spy', 'See somebody’s deals, secret industry or agenda, right now'], last ? null : ['sabotage', '💣 Sabotage', 'Shut an industry or a chokepoint next round'], ['guard', '🛡️ Guard', 'Protect a country or a chokepoint'], o ? ['none', '✋ Do nothing', 'Call the agent back'] : null].filter(Boolean).map(([v, label, sub]) => ({ label, sub, selected: !!o && o.v === v, act: v === 'none' ? { type: 'none' } : { type: 'page', v } })) }, ok('Send my orders'), bag(s, p), foot);
    }
    if (s.phase === 'act') {
      const t = turnOf(s); if (t !== p) return out(title, { t: 'big', cls: 'wait', text: `${ctx.name(t)}’s turn`, sub: s.acted.includes(p) ? 'You’ve had yours' : 'Yours is coming up' }, clock, bag(s, p), fleetList(s, p, ctx), foot);
      if (pg.v === 'build') { const l = pg.pay || []; return out('Your turn!', { t: 'h', text: '🏭 Build an industry', sub: 'Spend 2 different goods. From next round it makes 1 good a round, but you can’t choose which.' }, { t: 'choice', cols: 4, items: KEYS.map(k => ({ label: GOODS[k].icon, sub: `${sp[k]} spare`, selected: l.includes(k), disabled: sp[k] < 1, act: { type: 'pay', g: k } })) }, { t: 'buttons', items: [{ label: 'Build it', cls: 'primary', disabled: l.length !== 2, act: { type: 'build' } }] }, back); }
      if (pg.v === 'ship') return out('Your turn!', { t: 'h', text: '🚢 Where does the new ship go?', sub: `You have ${fleet(s, p)} of ${SHIPS}.` }, ports(s, p, ctx, 'ship'), back);
      if (pg.v === 'move') return out('Your turn!', { t: 'h', text: pg.from == null ? '🚢 Move a ship from where?' : `🚢 From ${PORTS[pg.from][0]} to where?`, sub: pg.moved ? `Moved: ${pg.text}. You can move one more.` : 'You can move up to two.' }, ports(s, p, ctx, pg.from == null ? 'from' : 'dest', pg.from), pg.moved ? { t: 'buttons', items: [{ label: 'That’s enough', cls: 'primary', act: { type: 'moved' } }] } : back);
      if (pg.v === 'escalate') return out('Your turn!', { t: 'h', text: '📈 With whom?', sub: 'Tariffs: they pay you 1 more in every deal, but may hit back for free next round. Embargo: no deals, and it costs you both stability.' }, { t: 'choice', cols: 1, items: others.map(q => { const v = ten(s, p, q).lvl; return { label: L(q), sub: v >= 2 ? 'already an embargo' : `${LEVEL[v]} → ${LEVEL[v + 1]}`, disabled: v >= 2, act: { type: 'escalate', to: q } }; }) }, back);
      const own = mine(s, p).filter(c => !s.shut[c]); if (pg.v === 'shut') return out('Your turn!', { t: 'h', text: '⛔ Shut which one?', sub: 'It costs you 1 stability, and closes it to everyone else this round.' }, { t: 'choice', cols: 1, items: own.map(c => ({ label: PORTS[c][0], sub: relies(s, c, ctx), act: { type: 'shut', c } })) }, back);
      const two = KEYS.filter(k => sp[k] > 0).length >= 2;
      return out('Your turn!', { t: 'big', cls: 'go', text: 'Your turn!', sub: 'Pick one action.', color: ctx.color(p) }, clock, { t: 'choice', cols: 1, items: [['build', '🏭 Build an industry', s.built[p] >= 2 ? 'you’ve built twice already' : two ? 'spend 2 different goods, make 1 more every round' : 'you need 2 different goods to spare', s.built[p] >= 2 || !two], ['ship', '🚢 Add a ship', fleet(s, p) >= SHIPS ? `you have all ${SHIPS}` : 'the most ships at a chokepoint controls it', fleet(s, p) >= SHIPS], ['move', '🔀 Move ships', 'up to two', !fleet(s, p)], ['escalate', '📈 Raise the tension', 'tariffs, then an embargo', others.every(q => ten(s, p, q).lvl >= 2)], ['shut', '⛔ Shut a chokepoint', own.length ? 'costs you 1 stability' : 'you don’t control one that’s open', !own.length || s.stab[p] < 1]].map(([v, label, sub, disabled]) => ({ label, sub, disabled, act: { type: 'page', v } })) }, { t: 'buttons', small: true, items: [{ label: 'Do nothing', cls: 'ghost', act: { type: 'pass' } }] }, bag(s, p), fleetList(s, p, ctx), foot);
    }
    if (s.phase === 'port') { if (s.done.includes(p)) return out(title, { t: 'big', cls: 'wait', text: 'At the port', sub: 'Somebody’s goods don’t all fit.' }, clock, foot); return out('Not everything fits', { t: 'big', text: `Only ${room(s, p)} fit`, sub: 'Pick what gets through. The rest goes back to the seller.' }, { t: 'choice', cols: 2, items: s.cargo[p].map((x, i) => ({ label: `${GOODS[x.g].icon} ${GOODS[x.g].name}`, sub: `from ${ctx.name(x.from)}`, selected: s.load[p].includes(i), act: { type: 'load', i } })) }, clock, ok('Bring it in'), bag(s, p)); }
    if (s.phase === 'results') {
      const hits = s.hit.map((h, i) => ({ h, i })).filter(x => !x.h.gone), a = s.acc[p]; return out('Results', waiting || null, outcome(s, p), told(s, ctx).slice(0, -1),
        hits.length && !waiting ? [{ t: 'p', text: `Who did it? You may accuse one country. Right: +2 influence, and they lose 2. Wrong: you give them ${rule(s, 'wrong')}.` }, ...hits.map(({ h, i }) => ({ t: 'choice', cols: 2, title: `💣 ${aim(s, h)}. ${h.clue}`, items: suspects(s, h).filter(q => q !== p).map(q => ({ label: L(q), sub: land(s, q), selected: !!a && a.i === i && a.q === q, act: { type: 'blame', i, to: q } })) }))] : null, waiting ? null : { t: 'buttons', items: [{ label: a ? `Accuse ${ctx.name(a.q)}` : hits.length ? 'Accuse nobody' : 'Ready', cls: 'primary', act: { type: 'ready' } }, a ? { label: 'Never mind', cls: 'ghost', act: { type: 'none' } } : null].filter(Boolean) }, clock, bag(s, p), foot);
    }
    return out('Round over', judged(s, ctx), waiting ? null : ok('Ready'), foot);
  },
};

const HOW = [{ title: 'Trade to survive', text: 'You need 1 ⚡, 1 💾, 1 🪨 and 1 🍞 every round, and you don’t make them all. Each one missing costs stability.' }, { title: 'Keep your word, or don’t', text: 'Seal deals out loud, then secretly keep or break them. Your agent can spy, sabotage or guard.' }, { title: 'Rule the straits', text: 'Goods travel through narrow straits. The most ships controls one, and can shut it. The most influence after the last round wins.' }];
const again = { label: 'Play again', cls: 'primary', act: { type: 'again' } }, begins = { t: 'buttons', items: [{ label: 'Open the markets', cls: 'primary', act: { type: 'begin' } }] };
const opts = (s) => [N.num('Rounds', s.rounds, ROUNDS, { type: 'set', key: 'rounds' }, { sub: 'Usually 6' }), { t: 'seg', label: 'The clock', items: [[1, 'Usual', '90 seconds for deals'], [2, 'Double', 'good for a first game'], [0, 'Off', 'take your time']].map(([v, label, sub]) => ({ label, sub, selected: s.clock === v, act: { type: 'set', key: 'clock', v } })) }];
const at = (s) => ({ news: 0, deals: 1, orders: 2, act: 3 }[s.phase] ?? 4), asDeal = (o) => ({ id: o.id, a: o.from, b: o.to, aGives: o.give, bGives: o.get, fee: o.fee });
const makes = (s, p) => s.ind[p].filter(x => x.kind !== 'secret').map(x => `${x.n} ${GOODS[x.g].icon}`).join(' + ');
const said = (s, o) => (!o ? 'no order yet' : o.v === 'spy' ? `spying on ${land(s, o.p)}` : o.v === 'guard' ? `guarding ${o.c != null ? PORTS[o.c][0] : land(s, o.p)}` : `sabotaging ${aim(s, o)}`);
const relies = (s, c, ctx) => { const l = s.pids.filter(p => via(s, p).includes(c)); return l.length ? `used by ${l.map(p => ctx.name(p)).join(', ')}` : 'nobody here uses it'; };
const seen = (s, ctx, q, what) => (what === 'secret' ? `${land(s, q)}’s secret industry makes 1 ${GOODS[s.ind[q].find(x => x.kind === 'secret').g].icon} a round` : what === 'agenda' ? `${land(s, q)}’s agenda: ${AGENDAS[s.goal[q].id][0]}. ${AGENDAS[s.goal[q].id][1]}` : `${land(s, q)}’s deals: ${dealsOf(s, q).map(d => `gives ${land(s, other(d, q))} ${list(sends(d, q))} for ${list(sends(d, other(d, q)))}`).join('; ') || 'none this round'}`);
const paper = (s) => ({ t: 'big', label: `Round ${s.round} of ${s.rounds}`, text: s.event ? `${EVENTS[s.event][2]} ${EVENTS[s.event][0]}` : '🗞️ Business as usual', sub: `${s.event ? EVENTS[s.event][1] : 'Nothing special this round.'}${soon(s)}` });
const soon = (s) => (s.round < s.rounds ? ` Next round: ${EVENTS[s.events[s.round - 1]][0].toLowerCase()}. ${EVENTS[s.events[s.round - 1]][1]}` : ' This is the last round.');
const bag = (s, p) => { const g = spare(s, p), n = need(s); return { t: 'goods', title: `${flag(s, p)} Your goods · you use ${s.event === 'winter' ? '2 ⚡ and 1 of the others' : '1 of each'}`, items: KEYS.map(k => ({ icon: GOODS[k].icon, n: g[k], name: GOODS[k].name, sub: s.stock[p][k] > g[k] ? `+${s.stock[p][k] - g[k]} promised` : g[k] < n[k] ? 'need more' : '' })) }; };
function lacks(s, p) { const g = spare(s, p), n = need(s), l = KEYS.filter(k => g[k] < n[k]), more = KEYS.filter(k => g[k] > n[k]); return `${l.length ? `You still need ${l.map(k => `${n[k] - g[k]} ${GOODS[k].icon}`).join(' ')}` : 'You have all you need'}${more.length ? `, and can spare ${more.map(k => `${g[k] - n[k]} ${GOODS[k].icon}`).join(' ')}` : ''}. At most ${room(s, p)} goods can reach you.`; }
const secrets = (s, p) => ({ t: 'list', title: 'Only you know', items: [{ text: `Agenda: ${AGENDAS[s.goal[p].id][0]}`, sub: AGENDAS[s.goal[p].id][1], right: s.goal[p].done ? '✓ +3' : '+3' }, ...s.ind[p].filter(x => x.kind === 'secret').map(x => ({ text: `Secret industry: 1 ${GOODS[x.g].icon} a round`, sub: 'The others see only your other industries' })), ...s.intel[p].slice(0, 6).map(x => ({ text: `🕵️ ${x.text}`, sub: `round ${x.round}` }))] });
const words = (s, p, L, shut) => (dealsOf(s, p).length ? [{ t: 'choice', cols: 2, title: 'Keep or break your deals', items: dealsOf(s, p).flatMap(d => { const q = other(d, p), k = keeps(s, d, p); return [{ label: `🤝 Keep: ${L(q)}`, sub: `give ${list(sends(d, p))}, get ${list(sends(d, q))}`, selected: k, disabled: shut, act: { type: 'word', id: d.id, keep: true } }, { label: '💔 Break it', sub: 'send nothing, −1 influence', selected: !k, disabled: shut, act: { type: 'word', id: d.id, keep: false } }]; }) }] : [{ t: 'p', cls: 'muted', text: 'You have no deals this round.' }]);
const ports = (s, p, ctx, type, not) => ({ t: 'choice', cols: 2, items: PORTS.map((x, c) => ({ label: x[0], sub: `${s.pids.filter(q => s.ships[c][q]).map(q => `${flag(s, q)} ${s.ships[c][q]}`).join(' ') || 'no ships'}`, disabled: c === not || (type === 'from' && !s.ships[c][p]), act: { type, c } })) });
const fleetList = (s, p, ctx) => ({ t: 'list', title: 'Ships', items: PORTS.map((x, c) => ({ text: `${x[0]}${via(s, p).includes(c) ? ' · your imports' : ''}`, sub: `${s.pids.filter(q => s.ships[c][q]).map(q => `${flag(s, q)} ${s.ships[c][q]}`).join('  ') || 'no ships'}`, right: s.shut[c] ? '⛔' : holder(s, c) ? flag(s, holder(s, c)) : '' })) });
const standings = (s, ctx) => ({ t: 'list', title: 'Influence and stability', items: s.pids.slice().sort((a, b) => s.inf[b] - s.inf[a] || s.stab[b] - s.stab[a]).map(p => ({ text: `${flag(s, p)} ${ctx.name(p)}`, sub: `makes ${makes(s, p)}${s.bench[p] === s.round ? ' · 🚷 agent out' : ''}`, color: ctx.color(p), right: `${s.inf[p]} ⭐  ${s.stab[p]} 🏛️` })) });
const tensions = (s, ctx) => { const l = Object.entries(s.ten).filter(([, t]) => t.lvl); return l.length ? { t: 'list', title: 'Trade wars', items: l.map(([k, t]) => { const [a, b] = k.split('|'), x = t.by === a ? [a, b] : [b, a]; return { text: `${who(s, ctx, x[0])} ${t.lvl === 1 ? '→' : '✕'} ${who(s, ctx, x[1])}`, sub: t.lvl === 1 ? `${ctx.name(x[1])} pays 1 more in deals` : 'no deals, no passing through', right: t.lvl === 1 ? '📈 tariffs' : '🚫 embargo' }; }) } : null; };
const told = (s, ctx) => [{ t: 'list', title: 'What happened', items: s.news.map(x => ({ text: `${x.icon} ${x.text}`, sub: x.sub })), empty: 'Everyone kept their word' }, { t: 'list', title: 'Sabotage, for all of next round', items: s.hit.filter(h => !h.gone).map(h => ({ text: `💣 ${aim(s, h)} is ${h.c == null && rule(s, 'down') === 'less' ? 'slowed down' : 'shut'}`, sub: `${h.clue}.` })), empty: 'None. A quiet round' }];
const fallout = (s, ctx) => ({ t: 'list', title: 'How the countries are doing', items: s.pids.map(p => ({ text: who(s, ctx, p), sub: s.report[p].map(([n, w]) => `${w}${n ? ` ${n > 0 ? '+' : '−'}${Math.abs(n)}` : ''}`).join(' · '), color: ctx.color(p), right: `${s.stab[p]} 🏛️` })) });
const outcome = (s, p) => ({ t: 'big', label: 'Your country', text: `${s.stab[p]} of ${TOP} 🏛️`, sub: `You got ${list(s.got[p] || {})}. ${s.report[p].map(([n, w]) => `${w[0].toUpperCase()}${w.slice(1)}${n ? ` ${n > 0 ? '+' : '−'}${Math.abs(n)}` : ''}`).join('. ')}.` });
function judged(s, ctx) {
  return [{ t: 'big', label: `Round ${s.round} of ${s.rounds} is over`, text: s.said.some(x => x.yes) ? '🔎 Caught!' : s.said.length ? 'Wrong!' : s.round < s.rounds ? 'On to the next round' : 'That was the last round', sub: s.round < s.rounds ? soon(s).trim() : 'Time to count.' }, s.hit.length ? { t: 'list', title: 'Accusations', items: s.said.map(x => ({ text: `${who(s, ctx, x.p)} accused ${who(s, ctx, x.q)}`, sub: aim(s, s.hit[x.i]), right: x.yes ? '✓ right' : '✗ wrong' })), empty: 'Nobody accused anyone' } : null,
    { t: 'list', title: 'Influence', items: s.notes.map(x => ({ text: who(s, ctx, x.p), sub: x.why, color: ctx.color(x.p), right: `${x.n > 0 ? '+' : '−'}${Math.abs(x.n)} ⭐` })), empty: 'No changes' }].filter(Boolean);
}
const counted = (s, ctx) => ({ t: 'list', title: 'The count', items: s.rank.map(p => ({ text: who(s, ctx, p), sub: `${AGENDAS[s.goal[p].id][0]}: ${s.goal[p].done ? 'done, +3' : 'not done'} · secretly made ${GOODS[s.ind[p].find(x => x.kind === 'secret').g].icon}${s.ghost[p] ? ` · ${s.ghost[p]} sabotage${s.ghost[p] > 1 ? 's' : ''} never caught` : ''}${s.out.includes(p) ? ' · no stability, can’t win' : ''}`, color: ctx.color(p), right: `${s.inf[p]} ⭐  ${s.stab[p]} 🏛️` })) });
function result(s, ctx) { const [a, b] = s.rank, tie = a && b && s.out.includes(a) === s.out.includes(b) && s.inf[a] === s.inf[b] && s.stab[a] === s.stab[b]; return { t: 'big', label: 'The markets are closed', text: !a ? 'Nobody won' : tie ? 'It’s a tie!' : `🏆 ${ctx.name(a)} wins!`, sub: a && !tie ? `${flag(s, a)} ${land(s, a)}, with ${s.inf[a]} influence` : '', color: a && !tie ? ctx.color(a) : undefined }; }
// the map; the screen draws it (public/maps.js)
const chart = (s, ctx) => ({ t: 'straits', homes: s.pids.map(p => ({ f: flag(s, p), c: ctx.color(p), lon: LANDS[s.land[p]][3], lat: LANDS[s.land[p]][4], via: via(s, p) })), items: PORTS.map(([name, lon, lat], c) => { const h = holder(s, c), x = s.shut[c]; return { name, lon, lat, shut: x ? (x === 'event' ? 'BLOCKED' : x === 'sabotage' ? 'SABOTAGED' : 'SHUT') : '', soon: s.hit.some(y => y.c === c) && s.phase !== 'over' ? 'SHUT NEXT' : '', own: h ? ctx.color(h) : null, v: s.pids.filter(p => s.ships[c][p]).sort((a, b) => s.ships[c][b] - s.ships[c][a]).map(p => ({ f: flag(s, p), n: s.ships[c][p], c: ctx.color(p) })) }; }) });
module.exports.test = { GOODS, KEYS, PORTS, LANDS, EVENTS, AGENDAS, spare, room, holder, mine, ten, pair, sends, dealsOf, targets, suspects, clue, need, turnOf, canAgent, fleet, same, via };
