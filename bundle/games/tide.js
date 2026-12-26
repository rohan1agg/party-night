// Low Tide: a strategy game on a hex map, our own design. The sea has drained away. Crews of haulers and giant crabs
// work the sea floor until it comes back, a few hexes at a time, from the outside in.
// Every turn you give one order. An order you left alone for a while is stronger. Then you may build one thing.
const N = require('../num');
const rule = require('../variants').of('tide');
const GOODS = { kelp: { icon: '🌿', name: 'kelp' }, scrap: { icon: '⚙️', name: 'scrap' }, wood: { icon: '🪵', name: 'driftwood' }, salt: { icon: '🧂', name: 'salt' } }, KEYS = Object.keys(GOODS);
const ORDERS = {
  march: { icon: '🥾', name: 'March', does: (n) => `${n + 1} steps, shared between your haulers and crabs` },
  gather: { icon: '🧺', name: 'Gather', does: (n) => `up to ${n + 1} hexes give 1 of their goods per hauler` },
  trade: { icon: '⚖️', name: 'Trade', does: (n) => `take any ${n} good${n > 1 ? 's' : ''} or 🐚` },
  fill: { icon: '💧', name: 'Fill up', does: (n) => `${2 * n} 💧 for your tank` },
}, OKEYS = Object.keys(ORDERS);
const BUILDS = {
  hauler: { icon: '🧑‍🌾', name: 'Hauler', cost: ['kelp', 2], max: 6, pay: 1, does: 'gathers goods' },
  crab: { icon: '🦀', name: 'Giant crab', cost: ['scrap', 3], max: 3, pay: 1, does: 'chases rivals off, and guards' },
  camp: { icon: '⛺', name: 'Camp', cost: ['wood', 3], max: 4, pay: 2, does: 'holds its hex, and new crew can start there' },
  tune: { icon: '🔧', name: 'Better order', cost: ['salt', 3], max: 4, pay: 1, does: 'one order is 1 stronger for good' },
};
const CREWS = {
  rust: ['The Rust Buckets', 'Crabs cost 1 ⚙️ less and pay 1 more 🐚'], choir: ['The Kelp Choir', 'Start with 1 more hauler'], circus: ['The Salt Circus', '1 more step when you march'],
  knots: ['The Knot Club', 'Camps cost 1 🪵 less'], bank: ['Barnacle & Sons', 'Start with 4 more 🐚'], fog: ['The Fog Society', '2 stronger in every showdown, and start with 4 more 💧'],
};
const FEATS = {
  crowd: ['Full crew', '5 haulers'], pinch: ['Pinchers', '3 giant crabs'], camps: ['Tent town', '3 camps'], tuned: ['Well drilled', '3 better orders'],
  win: ['Tough shell', 'Win a showdown'], plug: ['Plug puller', 'Stand on the Plughole'], wide: ['Beachfront', 'Hold 6 hexes'], tank: ['Tank’s full', '12 💧 in your tank'],
};
// what's in a chest: two ways to deal with it. A gain can hold any goods, w (water), sh (shells)
const FINDS = [
  ['A piano, full of eels', ['Sell tickets', { sh: 4 }], ['Eat the eels', { w: 5 }]],
  ['A message in a bottle: “Never mind”', ['Sell the bottle', { sh: 3 }], ['Burn the cork', { wood: 2, w: 1 }]],
  ['A submarine with the engine still running', ['Strip it', { scrap: 3 }], ['Drain it', { w: 6 }]],
  ['Four hundred left boots', ['Boot soup', { kelp: 3 }], ['Sell them as hats', { sh: 4 }]],
  ['A very old lobster who gives advice', ['Listen politely', { kelp: 1, scrap: 1, wood: 1, salt: 1 }], ['Ask about money', { sh: 4 }]],
  ['The world’s largest salt shaker', ['Empty it', { salt: 3 }], ['Polish it', { sh: 4 }]],
  ['A pirate ship, badly parked', ['Take the masts', { wood: 3 }], ['Write a ticket', { sh: 4 }]],
  ['A vending machine that takes shells', ['Kick it', { w: 5 }], ['Shake it', { kelp: 2, sh: 2 }]],
  ['Somebody’s lost homework', ['Hand it in', { sh: 3 }], ['Make paper boats', { wood: 2, salt: 1 }]],
];
const ROUNDS = N.R(6, 12), BID_MS = 45000, MAX_BID = 8, FEAT = [4, 2];

// ---------- the map: 37 hexes. The 6 corners are rocks where crews live, the middle is the Plughole ----------
const MAP = (() => {
  const h = []; for (let r = -3; r <= 3; r++) for (let q = -3; q <= 3; q++) if (Math.abs(q + r) <= 3) h.push({ q, r, x: Math.sqrt(3) * (q + r / 2), y: 1.5 * r, ring: Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r)) });
  const D = [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]]; h.forEach(a => { a.n = D.map(([q, r]) => h.findIndex(b => b.q === a.q + q && b.r === a.r + r)).filter(i => i >= 0); }); return h;
})();
const HOMES = [[3, -3], [3, 0], [0, 3], [-3, 3], [-3, 0], [0, -3]].map(([q, r]) => MAP.findIndex(h => h.q === q && h.r === r)), PLUG = MAP.findIndex(h => h.ring === 0);
const SEATS = { 1: [0], 2: [0, 3], 3: [0, 2, 4], 4: [0, 1, 3, 4], 5: [0, 1, 2, 3, 4] };

const at = (s) => s.pids[s.turn], alive = (s, i) => !s.hexes[i].wet, name = (s, p) => CREWS[s.crew[p]][0];
const units = (s, p, i) => ({ h: s.men[p].filter(x => x === i).length, c: s.crabs[p].filter(x => x === i).length });
const owner = (s, i) => s.pids.find(p => s.men[p].includes(i) || s.crabs[p].includes(i)) || null;
const holder = (s, i) => (s.hexes[i].t === 'home' || !alive(s, i) ? null : owner(s, i) || s.camps[i] || null);
const held = (s, p) => MAP.map((h, i) => i).filter(i => holder(s, i) === p);
const camps = (s, p) => Object.keys(s.camps).map(Number).filter(i => s.camps[i] === p);
const tunes = (s, p) => OKEYS.filter(o => s.up[p][o]).length;
const power = (s, p, o) => Math.min(3, s.rest[p][o]) + s.up[p][o];
const cost = (s, p, w) => BUILDS[w].cost[1] - ((w === 'crab' && s.crew[p] === 'rust') || (w === 'camp' && s.crew[p] === 'knots') ? 1 : 0);
const count = (s, p, w) => ({ hauler: s.men[p].length, crab: s.crabs[p].length, camp: camps(s, p).length, tune: tunes(s, p) }[w]);
// one step: next door, or by raft to any dry hex on the same stretch of water
function near(s, i) {
  const out = new Set(), seen = new Set(), go = [i];
  while (go.length) for (const j of MAP[go.pop()].n) if (alive(s, j)) out.add(j); else if (!seen.has(j)) { seen.add(j); go.push(j); }
  out.delete(i); return [...out];
}
// haulers never walk in on rivals; a crab does. Nobody enters somebody else's rock
function steps(s, p, i, kind) { return near(s, i).filter(j => { const o = owner(s, j); return (s.hexes[j].t !== 'home' || s.home[p] === j) && (!o || o === p || kind === 'c'); }); }
const places = (s, p) => [s.home[p], ...camps(s, p).filter(i => alive(s, i) && [null, p].includes(owner(s, i)))];
const sites = (s, p) => [...new Set(s.men[p].concat(s.crabs[p]))].filter(i => alive(s, i) && s.hexes[i].t !== 'home' && i !== PLUG && !s.camps[i]);
const canBuild = (s, p, w) => !s.built && s.goods[p][BUILDS[w].cost[0]] >= cost(s, p, w) && count(s, p, w) < BUILDS[w].max && (w !== 'camp' || sites(s, p).length > 0);
const gatherable = (s, p) => [...new Set(s.men[p])].filter(i => GOODS[s.hexes[i].t] && alive(s, i) && !s.done.includes(i));
const stuff = (g) => KEYS.filter(k => g[k]).map(k => `${g[k]} ${GOODS[k].icon}`).concat(g.w ? `${g.w} 💧` : [], g.sh ? `${g.sh} 🐚` : []).join(', ');
function score(s, p) {
  const c = camps(s, p), dry = c.filter(i => alive(s, i)).length, land = held(s, p).reduce((a, i) => a + (i === PLUG ? 3 : 1), 0), feats = Object.values(s.feats).reduce((a, l) => a + (l[0] === p ? FEAT[0] : l.includes(p) ? FEAT[1] : 0), 0);
  const o = { land: land * 2, camps: c.length * 2 + dry * 2, crew: s.crabs[p].length * 2 + s.men[p].length, feats, shells: s.shells[p] }; o.all = Object.values(o).reduce((a, b) => a + b, 0); return o;
}
function log(s, t) { s.log.unshift(t); s.log.length = Math.min(s.log.length, 12); }
function sfx(s, kind) { s.sfxN = (s.sfxN || 0) + 1; s.sfx = { n: s.sfxN, kind }; }
function gain(s, p, g) { KEYS.forEach(k => { s.goods[p][k] += g[k] || 0; }); s.water[p] += g.w || 0; s.shells[p] += g.sh || 0; }

function deal(s, ctx) {
  const n = s.pids.length, pool = ctx.shuffle([].concat(...KEYS.map((k, i) => Array(i < 2 ? 8 : 7).fill(k)))); s.pids = ctx.shuffle(s.pids);
  s.hexes = MAP.map((h, i) => ({ t: HOMES.includes(i) ? 'home' : i === PLUG ? 'plug' : pool.pop() }));
  HOMES.forEach(i => { const [a, b] = MAP[i].n.filter(j => MAP[j].ring === 3); if (s.hexes[a].t === s.hexes[b].t) { const j = MAP.findIndex((h, x) => h.ring < 3 && x !== PLUG && s.hexes[x].t !== s.hexes[a].t); [s.hexes[b].t, s.hexes[j].t] = [s.hexes[j].t, s.hexes[b].t]; } });
  const ring = (r) => ctx.shuffle(MAP.map((h, i) => i).filter(i => MAP[i].ring === r && s.hexes[i].t !== 'home'));
  ring(2).slice(0, 6).forEach(i => { s.hexes[i].chest = true; });
  s.tides = ring(3).concat(ring(2)); s.next = []; s.finds = ctx.shuffle(FINDS.map((_, i) => i));
  const all = (f) => Object.fromEntries(s.pids.map((p, i) => [p, f(p, i)]));
  s.home = all((p, i) => HOMES[SEATS[n][i]]); s.men = all(p => { const l = MAP[s.home[p]].n.filter(j => MAP[j].ring === 3); return s.crew[p] === 'choir' ? l.concat(s.home[p]) : l; }); s.crabs = all(p => [s.home[p]]);
  s.goods = all(() => ({ kelp: 1, scrap: 1, wood: 1, salt: 1 })); s.water = all(p => (s.crew[p] === 'fog' ? 7 : 3)); s.shells = all((p, i) => 2 + i + (s.crew[p] === 'bank' ? 4 : 0)); s.up = all(() => ({ march: 0, gather: 0, trade: 0, fill: 0 })); s.rest = all(() => ({ march: 2, gather: 2, trade: 2, fill: 2 }));
  s.camps = {}; s.feats = Object.fromEntries(Object.keys(FEATS).map(k => [k, []])); s.wins = all(() => 0); s.round = 1; s.turn = 0; s.log = []; s.fight = null; s.rank = []; s.phase = 'play'; fresh(s); warn(s);
}
function fresh(s) { s.stage = 'order'; s.order = null; s.left = 0; s.sel = null; s.kind = 'h'; s.want = null; s.done = []; s.built = false; s.find = null; s.last = null; }
// which hexes flood at the end of this round: everyone can see them coming
function warn(s) { const from = rule(s, 'flood') === 'late' ? 6 : 3, each = s.rounds > 10 ? 2 : 3; s.next = rule(s, 'flood') === 'never' || s.round < from ? [] : s.tides.slice(0, each); }
function flood(s, ctx) {
  for (const i of s.next) {
    s.hexes[i].wet = true; s.hexes[i].chest = false;
    for (const p of s.pids) for (const l of [s.men[p], s.crabs[p]]) l.forEach((x, k) => { if (x === i) l[k] = s.home[p]; });
  }
  if (s.next.length) { s.tides = s.tides.filter(i => !s.next.includes(i)); log(s, `🌊 The sea took ${s.next.length} hexes. Anyone there was washed home`); sfx(s, 'step'); }
}
function feats(s, p, ctx) {
  const ok = { crowd: s.men[p].length >= 5, pinch: s.crabs[p].length >= 3, camps: camps(s, p).length >= 3, tuned: tunes(s, p) >= 3, win: s.wins[p] > 0, plug: owner(s, PLUG) === p, wide: held(s, p).length >= 6, tank: s.water[p] >= 12 };
  for (const k of Object.keys(FEATS)) if (ok[k] && !s.feats[k].includes(p)) { s.feats[k].push(p); log(s, `🏅 ${ctx.name(p)}: ${FEATS[k][0]}${s.feats[k].length === 1 ? ', and first!' : ''}`); sfx(s, 'win'); }
}
function endTurn(s, ctx) {
  const p = at(s); feats(s, p, ctx); s.turn++;
  if (s.turn >= s.pids.length) { s.turn = 0; flood(s, ctx); if (s.round >= s.rounds) return finish(s, ctx); s.round++; warn(s); if (s.next.length) log(s, `⚠️ ${s.next.length} hexes flood at the end of this round`); }
  fresh(s);
}
function finish(s) { s.fight = null; s.rank = s.pids.slice().sort((a, b) => score(s, b).all - score(s, a).all || held(s, b).length - held(s, a).length); s.phase = 'over'; sfx(s, 'win'); }
const orderDone = (s) => { s.stage = 'build'; s.sel = null; s.left = 0; };
const resume = (s) => { s.stage = 'march'; if (s.left <= 0) orderDone(s); };

function give(s, p, o, ctx) {
  const n = power(s, p, o); s.order = o; OKEYS.forEach(k => { s.rest[p][k] = k === o ? 1 : Math.min(3, s.rest[p][k] + 1); });
  log(s, `${ORDERS[o].icon} ${ctx.name(p)}: ${ORDERS[o].name.toLowerCase()}, strength ${n}`); sfx(s, 'step');
  if (o === 'fill') { s.water[p] += 2 * n; return orderDone(s); }
  s.stage = o; s.left = o === 'trade' ? n : n + 1 + (o === 'march' && s.crew[p] === 'circus' ? 1 : 0);
  if (o === 'gather') { const l = gatherable(s, p); if (l.length <= s.left) { l.forEach(i => gather(s, p, i)); orderDone(s); } }
}
function gather(s, p, i) { s.goods[p][s.hexes[i].t] += units(s, p, i).h; s.done.push(i); s.left--; }
function arrive(s, p, i, ctx) {                        // a chest is opened by whoever gets there first
  if (!s.hexes[i].chest) return resume(s);
  s.hexes[i].chest = false; if (!s.finds.length) s.finds = ctx.shuffle(FINDS.map((_, k) => k)); s.find = s.finds.pop(); s.stage = 'find'; log(s, `🎁 ${ctx.name(p)} found: ${FINDS[s.find][0].toLowerCase()}`); sfx(s, 'card');
}
function move(s, p, from, to, kind, ctx) {
  const l = kind === 'c' ? s.crabs[p] : s.men[p], k = l.indexOf(from); if (k < 0 || !steps(s, p, from, kind).includes(to)) return 'It can’t go there';
  const o = owner(s, to); s.left--; s.sel = null;
  if (o && o !== p) {
    if (units(s, o, to).c) { s.fight = { a: p, d: o, from, to, bid: {}, until: ctx.now() + BID_MS }; s.stage = 'fight'; log(s, `🦀 ${ctx.name(p)} challenges ${ctx.name(o)}`); sfx(s, 'bet'); return; }
    let n = 0; s.men[o].forEach((x, j) => { if (x === to) { s.men[o][j] = s.home[o]; n++; } });
    const pay = rule(s, 'sorry') === 'no' ? 0 : Math.min(n, s.shells[p]); s.shells[p] -= pay; s.shells[o] += pay; log(s, `🏃 ${ctx.name(p)} chased ${n} of ${ctx.name(o)}’s haulers home${pay ? `, and paid ${pay} 🐚 for the fright` : ''}`); sfx(s, 'capture');
  }
  l[k] = to; if (s.left > 0) { s.sel = to; s.kind = kind; } arrive(s, p, to, ctx);
}
function showdown(s, ctx) {
  const f = s.fight, plus = (p) => (s.crew[p] === 'fog' ? 2 : 0), bid = (p) => Math.min(s.water[p], f.bid[p] || 0), A = 2 + plus(f.a) + bid(f.a), D = 2 * units(s, f.d, f.to).c + plus(f.d) + bid(f.d), won = A > D ? f.a : f.d, lost = A > D ? f.d : f.a;
  s.last = { a: f.a, d: f.d, A, D, won, bids: [bid(f.a), bid(f.d)] }; const [x, y] = s.last.bids; s.water[f.a] -= x; s.water[f.d] -= y;
  if (won === f.a) { for (const l of [s.men[f.d], s.crabs[f.d]]) l.forEach((h, j) => { if (h === f.to) l[j] = s.home[f.d]; }); s.crabs[f.a][s.crabs[f.a].indexOf(f.from)] = f.to; } else s.crabs[f.a][s.crabs[f.a].indexOf(f.from)] = s.home[f.a];
  s.wins[won]++; s.shells[lost] += 2; s.fight = null; log(s, `💦 ${ctx.name(won)} wins the showdown, ${Math.max(A, D)} to ${Math.min(A, D)}`); sfx(s, 'capture'); feats(s, f.d, ctx);
  if (won === f.a) arrive(s, f.a, f.to, ctx); else resume(s);
}

module.exports = {
  id: 'tide', mood: 'board', name: 'Low Tide', tagline: 'Like Scythe: the sea has gone. Grab what you can before it’s back', min: 2, max: 5, time: '45–75 min', wide: true,
  about: 'Lead a crew of haulers and giant crabs across the empty sea floor. Give one order a turn, gather goods, build camps and bid water in secret showdowns, while the sea comes back from the edges.',
  okState: (s) => !!s.crew && (s.phase === 'setup' || (Array.isArray(s.hexes) && s.hexes.length === MAP.length)),

  create(pids, ctx) { const c = ctx.shuffle(Object.keys(CREWS)); return { pids, phase: 'setup', rounds: 10, crew: Object.fromEntries(pids.map((p, i) => [p, c[i % c.length]])), log: [], rank: [], last: null }; },

  action(s, pid, m, ctx) {
    const host = ctx.isHost(pid), inGame = s.pids.includes(pid);
    if (s.phase === 'setup') {
      if (m.type === 'crew' && inGame) { const c = String(m.v); if (!Object.keys(CREWS).includes(c)) return; if (s.pids.some(p => p !== pid && s.crew[p] === c)) return 'Somebody already leads that crew'; s.crew[pid] = c; return; }
      if (host && m.type === 'set' && m.key === 'rounds') s.rounds = N.fit(m.v, ROUNDS) || s.rounds;
      if (host && m.type === 'begin') { if (s.pids.length < 2) return 'Low Tide needs 2 players'; deal(s, ctx); } return;
    }
    if (s.phase === 'over') { if (m.type === 'again' && host) { const { rounds, crew, rules } = s; Object.assign(s, module.exports.create(s.pids.slice(), ctx), { rounds, crew, rules, last: null }); } return; }
    if (s.stage === 'fight') {
      const f = s.fight; if (m.type === 'hurry' && host) return showdown(s, ctx);
      if (m.type !== 'bid' || ![f.a, f.d].includes(pid)) return; const n = Number(m.n); if (!Number.isInteger(n) || n < 0 || n > Math.min(MAX_BID, s.water[pid])) return 'You don’t have that much water';
      f.bid[pid] = n; if (f.a in f.bid && f.d in f.bid) showdown(s, ctx); return;
    }
    if (m.type === 'skip' && (host || pid === at(s))) return endTurn(s, ctx);
    if (pid !== at(s)) return inGame ? `It’s ${ctx.name(at(s))}’s turn` : undefined;
    const p = pid, i = Number(m.i);
    if (m.type === 'order' && s.stage === 'order' && OKEYS.includes(String(m.o))) return give(s, p, String(m.o), ctx);
    if (m.type === 'find' && s.stage === 'find') { const c = FINDS[s.find][Number(m.o) + 1]; if (!Array.isArray(c)) return; gain(s, p, c[1]); s.find = null; return resume(s); }
    if (m.type === 'stop' && ['march', 'gather', 'trade'].includes(s.stage)) return orderDone(s);
    if (m.type === 'kind' && s.stage === 'march' && s.sel != null) { const k = m.v === 'c' ? 'c' : 'h'; if (units(s, p, s.sel)[k]) s.kind = k; return; }
    if (m.type === 'take' && s.stage === 'trade') { if (m.g === 'sh') s.shells[p]++; else if (KEYS.includes(String(m.g))) s.goods[p][m.g]++; else return; if (--s.left <= 0) orderDone(s); return; }
    if (m.type === 'want' && s.stage === 'build') {
      const w = m.w == null ? null : String(m.w); if (w && (!Object.keys(BUILDS).includes(w) || !canBuild(s, p, w))) return 'You can’t build that now'; s.want = w;
      if (['hauler', 'crab'].includes(w) && places(s, p).length === 1) return build(s, p, s.home[p], null, ctx); return;
    }
    if (m.type === 'tune' && s.want === 'tune' && s.stage === 'build') return build(s, p, null, String(m.o), ctx);
    if (m.type !== 'tap' || !MAP[i]) return;
    if (s.stage === 'gather' && gatherable(s, p).includes(i)) { gather(s, p, i); sfx(s, 'step'); if (s.left <= 0 || !gatherable(s, p).length) orderDone(s); return; }
    if (s.stage === 'build' && s.want) return build(s, p, i, null, ctx);
    if (s.stage === 'march') {
      if (s.sel != null && i !== s.sel && steps(s, p, s.sel, s.kind).includes(i)) return move(s, p, s.sel, i, s.kind, ctx);
      const u = units(s, p, i); if (i === s.sel || !(u.h + u.c)) { s.sel = null; return; } s.sel = i; s.kind = u.h ? 'h' : 'c';
    }
  },

  tick(s, ctx) { if (s.phase === 'play' && s.stage === 'fight' && ctx.now() >= s.fight.until) showdown(s, ctx); },

  remove(s, pid, ctx) {
    const k = s.pids.indexOf(pid); if (k < 0) return; const f = s.fight, inFight = f && [f.a, f.d].includes(pid), cur = s.phase === 'play' && at(s) === pid;
    s.pids = s.pids.filter(p => p !== pid); s.rank = s.rank.filter(p => p !== pid); if (s.phase === 'setup') return;
    for (const i of Object.keys(s.camps)) if (s.camps[i] === pid) delete s.camps[i];
    for (const id of Object.keys(s.feats)) s.feats[id] = s.feats[id].filter(p => p !== pid); if (s.last && [s.last.a, s.last.d].includes(pid)) s.last = null;
    if (s.phase === 'over') return; if (s.pids.length < 2) return finish(s);
    log(s, `${ctx.name(pid)}’s crew went home`); if (inFight) { s.fight = null; if (!cur) { s.crabs[f.a][s.crabs[f.a].indexOf(f.from)] = f.to; arrive(s, f.a, f.to, ctx); } }
    if (k < s.turn) s.turn--; else if (cur) { fresh(s); if (s.turn >= s.pids.length) { s.turn = s.pids.length - 1; endTurn(s, ctx); } }
  },

  tv(s, ctx) {
    const title = 'Low Tide';
    if (s.phase === 'setup') return { title, components: [{ t: 'h', text: '🦀 Low Tide', sub: 'The sea has drained away. It will be back.' }, { t: 'list', title: 'The crews', items: s.pids.map(p => ({ text: ctx.name(p), sub: `${name(s, p)} · ${CREWS[s.crew[p]][1]}`, color: ctx.color(p) })) }, { t: 'p', cls: 'muted', text: 'Pick a different crew on your phone.' }, length(s), begin()] };
    if (s.phase === 'over') return { title, components: [{ t: 'row', cls: 'hexrow', children: [[board(s, ctx)], [result(s, ctx), totals(s, ctx), { t: 'buttons', items: [{ label: 'Play again', cls: 'primary', act: { type: 'again' } }] }]] }] };
    const p = at(s), side = [{ t: 'big', label: `Round ${s.round} of ${s.rounds}`, text: ctx.name(p), sub: doing(s, ctx), color: ctx.color(p) }];
    if (s.fight) side.push({ t: 'timer', label: 'Secret bids', endsAt: s.fight.until }, { t: 'buttons', small: true, items: [{ label: 'Don’t wait any longer', cls: 'ghost', act: { type: 'hurry' } }] });
    else if (s.last) side.push(lastFight(s, ctx));
    if (s.next.length) side.push({ t: 'banner', cls: 'warn', text: `🌊 ${s.next.length} hexes flood at the end of this round` });
    side.push(standings(s, ctx), featList(s, ctx), { t: 'list', title: 'Latest', items: s.log.slice(0, 4).map(text => ({ text })) });
    if (!s.fight) side.push({ t: 'buttons', small: true, items: [{ label: `Skip ${ctx.name(p)}`, cls: 'ghost', act: { type: 'skip' }, confirm: 'End this turn for them?' }] });
    return { title, components: [{ t: 'row', cls: 'hexrow', children: [[board(s, ctx)], side.filter(Boolean)] }] };
  },

  phone(s, pid, ctx) {
    const title = 'Low Tide', host = ctx.isHost(pid);
    if (s.phase === 'setup') return { title, components: [{ t: 'big', label: 'You lead', text: name(s, pid), sub: CREWS[s.crew[pid]][1], color: ctx.color(pid) }, { t: 'choice', cols: 1, title: 'Pick a crew', items: Object.keys(CREWS).map(c => ({ label: CREWS[c][0], sub: CREWS[c][1], selected: s.crew[pid] === c, disabled: s.pids.some(p => p !== pid && s.crew[p] === c), act: { type: 'crew', v: c } })) }].concat(host ? [length(s), begin()] : [{ t: 'p', cls: 'muted', text: 'Waiting for the VIP to start…' }]) };
    if (s.phase === 'over') return { title: 'Game over', components: [result(s, ctx), totals(s, ctx)].concat(host ? [{ t: 'buttons', items: [{ label: 'Play again', cls: 'primary', act: { type: 'again' } }] }] : []) };
    const p = pid, mine = at(s) === p, T = mine ? 'Your turn!' : title, own = [purse(s, p), { t: 'p', cls: 'muted', text: `${name(s, p)}: ${CREWS[s.crew[p]][1]}` }], rest = [...own, featList(s, ctx, p), standings(s, ctx)];
    const f = s.fight;
    if (f && [f.a, f.d].includes(p)) {
      const foe = p === f.a ? f.d : f.a, base = (p === f.a ? 2 : 2 * units(s, p, f.to).c) + (s.crew[p] === 'fog' ? 2 : 0), other = (foe === f.a ? 2 : 2 * units(s, foe, f.to).c) + (s.crew[foe] === 'fog' ? 2 : 0), max = Math.min(MAX_BID, s.water[p]);
      return { title: 'Showdown!', components: [{ t: 'big', label: 'Showdown', text: `You against ${ctx.name(foe)}`, sub: `You start at ${base}, they start at ${other}. They have ${s.water[foe]} 💧. ${p === f.a ? 'If it’s level, they hold.' : 'If it’s level, you hold.'}` }, { t: 'timer', endsAt: f.until },
        p in f.bid ? { t: 'banner', cls: 'good', text: `You poured in ${f.bid[p]} 💧. Waiting for ${ctx.name(foe)}` } : { t: 'choice', cols: 3, title: 'Pour in water, in secret. It’s gone either way', items: Array.from({ length: max + 1 }, (_, n) => ({ label: `${n} 💧`, sub: `makes ${base + n}`, act: { type: 'bid', n } })) }] };
    }
    if (!mine) return { title, components: [{ t: 'big', cls: 'wait', text: `${ctx.name(at(s))}’s turn`, sub: doing(s, ctx) }, ...rest] };
    const skip = { t: 'buttons', small: true, items: [{ label: 'End my turn', cls: 'ghost', act: { type: 'skip' }, confirm: s.stage === 'build' ? undefined : 'End your turn already?' }] }, stop = (label) => ({ t: 'buttons', items: [{ label, act: { type: 'stop' } }] });
    if (s.stage === 'order') return { title: T, components: [{ t: 'big', cls: 'go', label: `Round ${s.round} of ${s.rounds}`, text: 'Your turn!', sub: 'Give one order. The ones you left alone are stronger.', color: ctx.color(p) },
      { t: 'choice', cols: 1, items: OKEYS.map(o => { const n = power(s, p, o); return { label: `${ORDERS[o].icon} ${ORDERS[o].name}  ${'●'.repeat(n)}`, sub: ORDERS[o].does(n + (o === 'march' && s.crew[p] === 'circus' ? 1 : 0)), act: { type: 'order', o } }; }) }, purse(s, p), board(s, ctx), ...rest.slice(1)] };
    if (s.stage === 'find') { const c = FINDS[s.find]; return { title: T, components: [{ t: 'big', label: 'You open the chest', text: '🎁', sub: c[0] }, { t: 'choice', cols: 1, items: [1, 2].map(k => ({ label: c[k][0], sub: `get ${stuff(c[k][1])}`, act: { type: 'find', o: k - 1 } })) }, purse(s, p)] }; }
    if (s.stage === 'trade') return { title: T, components: [{ t: 'h', text: `⚖️ Take ${s.left} more`, sub: 'Tap what you want.' }, { t: 'choice', cols: 2, items: KEYS.map(k => ({ label: `${GOODS[k].icon} ${GOODS[k].name}`, sub: `you have ${s.goods[p][k]}`, act: { type: 'take', g: k } })).concat({ label: '🐚 shell', sub: 'worth 1 point', act: { type: 'take', g: 'sh' } }) }, prices(s, p)] };
    if (s.stage === 'gather') return { title: T, components: [{ t: 'h', text: `🧺 Gather from ${s.left} more`, sub: 'Tap a glowing hex. It gives 1 for every hauler there.' }, board(s, ctx, p), stop('That’s enough'), purse(s, p)] };
    if (s.stage === 'march') {
      const u = s.sel == null ? null : units(s, p, s.sel), both = u && u.h && u.c;
      return { title: T, components: [{ t: 'h', text: `🥾 ${s.left} step${s.left === 1 ? '' : 's'} left`, sub: s.sel == null ? 'Tap one of your hexes, then where to go.' : `Moving a ${s.kind === 'c' ? 'giant crab. It can chase rivals' : 'hauler'}. Tap a glowing hex.` }, both ? { t: 'choice', cols: 2, items: [['h', '🧑‍🌾 Hauler'], ['c', '🦀 Crab']].map(([v, label]) => ({ label, selected: s.kind === v, act: { type: 'kind', v } })) } : null, board(s, ctx, p), s.last ? lastFight(s, ctx) : null, stop('Done marching'), purse(s, p)].filter(Boolean) };
    }
    // building
    if (s.want) {
      const W = BUILDS[s.want], back = { t: 'buttons', small: true, items: [{ label: '↩ Back', cls: 'ghost', act: { type: 'want' } }] };
      if (s.want === 'tune') return { title: T, components: [{ t: 'h', text: '🔧 Which order gets better?', sub: '1 stronger, for the rest of the game.' }, { t: 'choice', cols: 1, items: OKEYS.map(o => ({ label: `${ORDERS[o].icon} ${ORDERS[o].name}`, disabled: !!s.up[p][o], sub: s.up[p][o] ? 'already better' : '', act: { type: 'tune', o } })) }, back] };
      return { title: T, components: [{ t: 'h', text: `${W.icon} Where does it go?`, sub: s.want === 'camp' ? 'Tap a hex where you have crew.' : 'Tap your rock or one of your camps.' }, board(s, ctx, p), back] };
    }
    return { title: T, components: [{ t: 'h', text: '🔨 Build one thing, if you like', sub: 'Every build pays a few 🐚 too.' }, { t: 'choice', cols: 1, items: Object.keys(BUILDS).map(w => ({ label: `${BUILDS[w].icon} ${BUILDS[w].name}`, sub: `${cost(s, p, w)} ${GOODS[BUILDS[w].cost[0]].icon} · ${BUILDS[w].does} · ${count(s, p, w)} of ${BUILDS[w].max}`, disabled: !canBuild(s, p, w), act: { type: 'want', w } })) }, { t: 'buttons', items: [{ label: 'End my turn', cls: 'primary', act: { type: 'skip' } }] }, purse(s, p), board(s, ctx), featList(s, ctx, p)] };
  },
};

function build(s, p, i, o, ctx) {
  const w = s.want; if (!w || !canBuild(s, p, w)) return 'You can’t build that now';
  if (w === 'camp' ? !sites(s, p).includes(i) : w === 'tune' ? !OKEYS.includes(o) || s.up[p][o] : !places(s, p).includes(i)) return 'It can’t go there';
  s.goods[p][BUILDS[w].cost[0]] -= cost(s, p, w); const pay = BUILDS[w].pay + (w === 'crab' && s.crew[p] === 'rust' ? 1 : 0); s.shells[p] += pay;
  if (w === 'camp') s.camps[i] = p; else if (w === 'tune') s.up[p][o] = 1; else (w === 'crab' ? s.crabs : s.men)[p].push(i);
  log(s, `${BUILDS[w].icon} ${ctx.name(p)} built a ${BUILDS[w].name.toLowerCase()}`); sfx(s, 'bet'); s.built = true; s.want = null; endTurn(s, ctx);
}
const length = (s) => (N.num('Rounds', s.rounds, ROUNDS, { type: 'set', key: 'rounds' }, { sub: 'Usually 10' }));
const begin = () => ({ t: 'buttons', items: [{ label: 'Pull the plug', cls: 'primary', act: { type: 'begin' } }] });
const purse = (s, p) => ({ t: 'goods', items: KEYS.map(k => ({ icon: GOODS[k].icon, n: s.goods[p][k], name: GOODS[k].name })).concat({ icon: '💧', n: s.water[p], name: 'water' }, { icon: '🐚', n: s.shells[p], name: 'shells' }) });
const prices = (s, p) => ({ t: 'list', title: 'What things cost', items: Object.keys(BUILDS).map(w => ({ text: `${BUILDS[w].icon} ${BUILDS[w].name}`, right: `${cost(s, p, w)} ${GOODS[BUILDS[w].cost[0]].icon}` })) });
const standings = (s, ctx) => ({ t: 'list', title: 'Points so far', items: s.pids.map(p => ({ text: ctx.name(p), sub: `${KEYS.map(k => `${s.goods[p][k]} ${GOODS[k].icon}`).join('  ')}  ·  ${s.water[p]} 💧  ${s.shells[p]} 🐚`, color: ctx.color(p), cls: p === at(s) ? 'hl' : '', right: String(score(s, p).all) })) });
const featList = (s, ctx, me) => ({ t: 'list', title: `Feats · ${FEAT[0]} for the first, then ${FEAT[1]}`, items: Object.keys(FEATS).map(k => ({ text: FEATS[k][0], sub: FEATS[k][1], right: me && s.feats[k].includes(me) ? '✓ you' : s.feats[k].map(p => ctx.name(p)).join(', ') })) });
const lastFight = (s, ctx) => { const f = s.last; return { t: 'banner', text: `💦 ${ctx.name(f.a)} ${f.A} (${f.bids[0]} 💧) against ${ctx.name(f.d)} ${f.D} (${f.bids[1]} 💧): ${ctx.name(f.won)} wins` }; };
function doing(s, ctx) { return { order: 'is picking an order', march: `is marching, ${s.left} step${s.left === 1 ? '' : 's'} left`, gather: 'is gathering', trade: 'is trading', build: 'is deciding what to build', find: s.find != null ? `found: ${FINDS[s.find][0].toLowerCase()}` : '', fight: s.fight ? `Showdown: ${ctx.name(s.fight.a)} against ${ctx.name(s.fight.d)}` : '' }[s.stage]; }
const totals = (s, ctx) => ({ t: 'list', title: 'The count', items: s.rank.map(p => { const c = score(s, p); return { text: ctx.name(p), sub: `land ${c.land} · camps ${c.camps} · crew ${c.crew} · feats ${c.feats} · 🐚 ${c.shells}`, color: ctx.color(p), right: String(c.all) }; }) });
function result(s, ctx) { const [a, b] = s.rank, tie = b && score(s, a).all === score(s, b).all && held(s, a).length === held(s, b).length; return { t: 'big', label: 'The sea is back', text: !a ? 'Nobody won' : tie ? 'It’s a dead heat!' : `🏆 ${ctx.name(a)} wins!`, sub: a && !tie ? `${name(s, a)}, with ${score(s, a).all} points` : '', color: a && !tie ? ctx.color(a) : undefined }; }
// the sea floor; the screen draws it (public/maps.js). With `me`, the hexes that can be tapped now light up
function board(s, ctx, me) {
  const go = !me ? [] : s.stage === 'march' ? (s.sel == null ? [...new Set(s.men[me].concat(s.crabs[me]))].filter(i => (units(s, me, i).h && steps(s, me, i, 'h').length) || (units(s, me, i).c && steps(s, me, i, 'c').length)) : steps(s, me, s.sel, s.kind)) : s.stage === 'gather' ? gatherable(s, me) : s.want === 'camp' ? sites(s, me) : s.want ? places(s, me) : [];
  const mine = me && s.stage === 'march' ? s.men[me].concat(s.crabs[me]) : [];
  return { t: 'seabed', tiles: s.hexes.map((h, i) => { const o = owner(s, i), u = o ? units(s, o, i) : null, live = s.pids.find(p => s.home[p] === i); return { x: +MAP[i].x.toFixed(3), y: MAP[i].y, g: h.t, icon: GOODS[h.t] ? GOODS[h.t].icon : undefined, wet: h.wet || undefined, soon: s.phase === 'play' && s.next.includes(i) || undefined, chest: h.chest || undefined, home: live ? ctx.color(live) : undefined, camp: s.camps[i] ? ctx.color(s.camps[i]) : undefined, c: o ? ctx.color(o) : undefined, men: u ? u.h : 0, crabs: u ? u.c : 0, sel: (me && s.sel === i) || undefined, lit: go.includes(i) || undefined, act: go.includes(i) || mine.includes(i) ? { type: 'tap', i } : undefined }; }) };
}
module.exports.test = { MAP, HOMES, PLUG, GOODS, KEYS, OKEYS, ORDERS, BUILDS, FINDS, FEATS, CREWS, near, steps, owner, holder, held, units, camps, power, score, places, sites, canBuild, gatherable, at, showdown, flood, cost };
