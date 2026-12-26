// Settle Down: settle a wild valley, gather, trade and build. Each hex makes something when its number is
// rolled; cabins and towns on its corners collect. First to the target score on their own turn wins.
// Beware of the raccoon: it sits on a hex, stops it producing, and steals.
const N = require('../num');
const D = require('./dicekit');
const rule = require('../variants').of('settle');
const RES = {
  wood: { name: 'Wood', icon: '🪵', color: '#2f7d4a' }, clay: { name: 'Clay', icon: '🧱', color: '#c4643a' }, wool: { name: 'Wool', icon: '🐑', color: '#9ccc65' },
  hay: { name: 'Hay', icon: '🌾', color: '#e3b83a' }, rock: { name: 'Rock', icon: '🪨', color: '#8a94a6' },
};
const KEYS = Object.keys(RES);
const COST = { trail: { wood: 1, clay: 1 }, boat: { wood: 1, wool: 1 }, cabin: { wood: 1, clay: 1, wool: 1, hay: 1 }, town: { hay: 2, rock: 3 }, find: { wool: 1, hay: 1, rock: 1 } };
const LIMIT = { trail: 15, boat: 15, cabin: 5, town: 4 };
const THING = { trail: '🥾 Trail', boat: '⛵ Boat', cabin: '🏡 Cabin', town: '🏘️ Town', find: '🎁 Lucky find' };
const FINDS = {
  scarecrow: { name: 'Scarecrow', icon: '🧟', text: 'Chase the raccoon to another hex and grab a card' },
  shortcut: { name: 'Shortcut', icon: '🥾', text: 'Build two trails for free' },
  harvest: { name: 'Bumper crop', icon: '🧺', text: 'Take any two goods' },
  festival: { name: 'Village fair', icon: '🎪', text: 'Name one good: everyone hands you all of theirs' },
  landmark: { name: 'Landmark', icon: '🗿', text: 'Worth 1 point. Stays secret until the end' },
};
const MAPS = {
  small: { rows: [3, 4, 5, 4, 3], res: { wood: 4, hay: 4, wool: 4, clay: 3, rock: 3 }, nums: [2, 3, 3, 4, 4, 5, 5, 6, 6, 8, 8, 9, 9, 10, 10, 11, 11, 12], docks: 9, bank: 19 },
  big: { rows: [3, 4, 5, 6, 5, 4, 3], res: { wood: 6, hay: 6, wool: 6, clay: 5, rock: 5 }, nums: [2, 2, 3, 3, 3, 4, 4, 4, 5, 5, 5, 6, 6, 6, 8, 8, 8, 9, 9, 9, 10, 10, 10, 11, 11, 11, 12, 12], docks: 11, bank: 24 },
  // Islands: M is the main island, letters are small islands, dots are sea. `far` is what the small islands are made of.
  isles: { grid: ['aa.bb', 'a....b', '.MMM.', 'MMMMMM', '.MMM.', 'c.MM.d', 'c...d'], res: { wood: 3, hay: 3, wool: 3, clay: 2, rock: 2 }, far: { gold: 2, clay: 2, rock: 2, wool: 2, wood: 1, hay: 1 },
    nums: [2, 3, 3, 4, 4, 4, 5, 5, 5, 6, 6, 8, 8, 9, 9, 9, 10, 10, 10, 11, 11, 12, 12], docks: 7, bank: 22 },
  bigisles: { grid: ['aa..bb', 'a..M..b', '.MMMM.', 'MMMMMMM', '.MMMM.', 'c.MMM.d', 'c....d'], res: { wood: 4, hay: 4, wool: 4, clay: 3, rock: 3 }, far: { gold: 2, clay: 2, rock: 2, wool: 2, wood: 1, hay: 1 },
    nums: [2, 2, 3, 3, 3, 4, 4, 4, 5, 5, 5, 6, 6, 6, 8, 8, 8, 9, 9, 9, 10, 10, 10, 11, 11, 11, 12, 12], docks: 9, bank: 28 },
  // 7 and 8 players
  huge: { rows: [4, 5, 6, 7, 6, 5, 4], res: { wood: 8, hay: 7, wool: 7, clay: 7, rock: 6 }, nums: [2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 6, 6, 6, 6, 8, 8, 8, 8, 9, 9, 9, 9, 10, 10, 10, 10, 11, 11, 11, 11, 12], docks: 13, bank: 32 },
  hugeisles: { grid: ['aa....bb', 'a...M...b', '..MMMM..', '.MMMMMMM.', '.MMMMMM.', '.MMMMMMM.', '..MMMM..', 'c...M...d', 'cc....dd'], res: { wood: 6, hay: 6, wool: 6, clay: 6, rock: 5 }, far: { gold: 3, clay: 3, rock: 3, wool: 1, wood: 1, hay: 1 },
    nums: [2, 2, 3, 3, 3, 3, 3, 4, 4, 4, 4, 4, 5, 5, 5, 5, 5, 6, 6, 6, 6, 8, 8, 8, 8, 9, 9, 9, 9, 9, 10, 10, 10, 10, 10, 11, 11, 11, 11, 11, 12], docks: 12, bank: 36 },
};
for (const M of Object.values(MAPS)) if (M.grid) M.rows = M.grid.map(r => r.length);
// editions: the same game on another kind of map. The first one is the usual one.
const EDITIONS = {
  valley: { name: 'The valley', sub: 'the classic game', maps: ['small', 'big', 'huge'], targets: [8, 10, 12] },
  isles: { name: 'Islands', sub: 'boats, treasure and new shores', maps: ['isles', 'bigisles', 'hugeisles'], targets: [10, 12, 14] },
  seasons: { name: 'The Seasons', sub: 'the weather changes every round', maps: ['small', 'big', 'huge'], targets: [9, 11, 13] },
};
// The Seasons: each lasts one round of turns. Three make one good grow better; in winter hay stops, and a feast is worth a point
const SEASONS = [
  { name: 'Spring', icon: '🌱', more: 'wool', text: 'wool hexes make 1 extra' }, { name: 'Summer', icon: '☀️', more: 'hay', text: 'hay hexes make 1 extra' },
  { name: 'Autumn', icon: '🍂', more: 'wood', text: 'wood hexes make 1 extra' }, { name: 'Winter', icon: '❄️', none: 'hay', text: 'hay hexes make nothing, and you can hold a feast' },
];
const FEAST = { wood: 1, wool: 1, hay: 1 };
const LAND = 2;                                        // points for your first cabin on each small island

// ---------- the map's shape: hexes, corners (nodes) and sides (edges), worked out once per size ----------
const GEO = {};
for (const [size, M] of Object.entries(MAPS)) {
  const hexes = [], nodes = [], edges = [], nodeAt = {}, edgeAt = {}, W = Math.sqrt(3);
  M.rows.forEach((n, r) => { for (let i = 0; i < n; i++) hexes.push({ x: (i - (n - 1) / 2) * W, y: (r - (M.rows.length - 1) / 2) * 1.5, isle: !M.grid || M.grid[r][i] === 'M' ? 0 : M.grid[r][i] === '.' ? -1 : M.grid[r].charCodeAt(i) - 96, n: [], e: [] }); });
  hexes.forEach((h, hi) => {
    for (let k = 0; k < 6; k++) {
      const a = Math.PI / 180 * (60 * k - 90), x = h.x + Math.cos(a), y = h.y + Math.sin(a), key = Math.round(x * 50) + ',' + Math.round(y * 50);
      if (!(key in nodeAt)) { nodeAt[key] = nodes.length; nodes.push({ x, y, h: [], e: [], n: [] }); }
      h.n.push(nodeAt[key]); nodes[nodeAt[key]].h.push(hi);
    }
    for (let k = 0; k < 6; k++) {
      const a = h.n[k], b = h.n[(k + 1) % 6], key = Math.min(a, b) + '-' + Math.max(a, b);
      if (!(key in edgeAt)) { edgeAt[key] = edges.length; edges.push({ a, b, h: [] }); const e = edgeAt[key]; nodes[a].e.push(e); nodes[b].e.push(e); nodes[a].n.push(b); nodes[b].n.push(a); }
      h.e.push(edgeAt[key]); edges[edgeAt[key]].h.push(hi);
    }
  });
  hexes.forEach(h => { h.next = [...new Set(h.n.flatMap(n => nodes[n].h))].map(i => hexes[i]).filter(o => o !== h).map(o => hexes.indexOf(o)); });
  // which island a corner is on (-1: open sea), and how many sides of an edge are land: a trail needs one, a boat needs a side of water
  nodes.forEach(n => { n.isle = Math.max(...n.h.map(h => hexes[h].isle)); });
  edges.forEach(e => { e.land = e.h.filter(h => hexes[h].isle >= 0); });
  // docks are spread evenly around the main island's shore
  const mid = (e) => [(nodes[e.a].x + nodes[e.b].x) / 2, (nodes[e.a].y + nodes[e.b].y) / 2];
  const shore = edges.map((e, i) => i).filter(i => edges[i].land.length === 1 && hexes[edges[i].land[0]].isle === 0).sort((i, j) => { const [ax, ay] = mid(edges[i]), [bx, by] = mid(edges[j]); return Math.atan2(ay, ax) - Math.atan2(by, bx); });
  GEO[size] = { hexes, nodes, edges, docks: Array.from({ length: M.docks }, (_, i) => shore[Math.floor(i * shore.length / M.docks)]) };
}

// ---------- helpers ----------
const geo = (s) => GEO[s.map];
const current = (s) => (s.phase === 'place' ? s.queue[0] : s.helper || s.pids[s.turn]);   // helper: with 7 or 8, someone has a building turn
const count = (h) => KEYS.reduce((a, k) => a + h[k], 0);
const empty = () => ({ wood: 0, clay: 0, wool: 0, hay: 0, rock: 0 });
const can = (h, cost) => Object.entries(cost).every(([k, n]) => h[k] >= n);
const goods = (o) => KEYS.filter(k => o[k] > 0).map(k => `${o[k]} ${RES[k].icon}`).join(' ');
const built = (s, p, kind) => kind === 'trail' || kind === 'boat' ? Object.values(kind === 'boat' ? s.boats : s.edges).filter(x => x === p).length : Object.values(s.nodes).filter(x => x.p === p && x.kind === kind).length;
function log(s, text) { s.log.unshift(text); s.log = s.log.slice(0, 12); }
// what the TV and that player's phone act out (public/anim.js)
function fx(s, ctx, who, ...steps) { s.fxN = (s.fxN || 0) + 1; s.fx = { n: s.fxN, at: ctx.now(), who, steps }; }
function sfx(s, kind, to) { s.sfxN = (s.sfxN || 0) + 1; s.sfx = { n: s.sfxN, kind, to }; }   // `to`: phones that hear it too
// Goods being handed out, as cards that fly. moves: { p, k, n, hexes (where they were made) or from (who they came from), secret }.
// Each phone is sent only its own cards; the TV shows them all, face down when nobody else may know.
const FLY = 14;                                        // enough to see; nobody counts a pile of 30
function cards(s, moves) {
  const tv = [], got = {};
  for (const m of moves) for (let i = 0; i < m.n; i++) {
    const c = { k: m.k, icon: RES[m.k].icon, c: RES[m.k].color }, h = m.hexes && geo(s).hexes[m.hexes[i % m.hexes.length]];
    (got[m.p] = got[m.p] || []).push(c);
    tv.push(Object.assign({ to: m.p }, m.secret ? {} : c, h ? { at: [h.x, h.y] } : {}, m.from ? { from: m.from } : {}));
  }
  Object.keys(got).forEach(p => { got[p] = got[p].slice(0, FLY); });
  return { k: 'goods', tv: tv.slice(0, FLY * 2), got };
}
const hand = (s, ctx, moves) => { const l = moves.filter(m => m.n > 0); if (l.length) fx(s, ctx, null, cards(s, l)); };
function pay(s, p, cost) { for (const [k, n] of Object.entries(cost)) { s.hands[p][k] -= n; s.bank[k] += n; } }
function take(s, p, k, n) { const got = Math.min(n, s.bank[k]); s.hands[p][k] += got; s.bank[k] -= got; return got; }
const ownNode = (s, n, p) => !!s.nodes[n] && s.nodes[n].p === p;
const isles = (s) => s.edition === 'isles';
const season = (s) => (s.edition === 'seasons' && s.season >= 0 ? SEASONS[s.season] : null);
const canFeast = (s, p) => !!season(s) && !!season(s).none && !s.feasted.includes(p) && can(s.hands[p], FEAST);
const freeNode = (s, n) => geo(s).nodes[n].isle >= 0 && !s.nodes[n] && geo(s).nodes[n].n.every(m => !s.nodes[m]);          // cabins need a gap between them
function trailSpots(s, p) {
  const G = geo(s);
  return G.edges.map((e, i) => i).filter(i => G.edges[i].land.length && !(i in s.edges) && !(i in s.boats) && [G.edges[i].a, G.edges[i].b].some(n =>
    ownNode(s, n, p) || (!s.nodes[n] && G.nodes[n].e.some(e => s.edges[e] === p))));
}
// ---------- boats: along any side with water, from your own cabin or another of your boats ----------
const held = (s, e) => s.hexes[s.raccoon].sea && geo(s).hexes[s.raccoon].e.includes(e);     // the raccoon's raft is in the way
function boatSpots(s, p, lift) {                       // `lift`: a boat being moved, which can't hold on to itself
  const G = geo(s); if (!isles(s)) return [];
  return G.edges.map((e, i) => i).filter(i => G.edges[i].land.length < 2 && !(i in s.edges) && !(i in s.boats) && !held(s, i) && [G.edges[i].a, G.edges[i].b].some(n =>
    ownNode(s, n, p) || (!s.nodes[n] && G.nodes[n].e.some(e => e !== lift && s.boats[e] === p))));
}
// boats with a loose end can sail somewhere else, unless they were built this turn
const looseBoats = (s, p) => Object.keys(s.boats).map(Number).filter(i => s.boats[i] === p && !s.fresh.includes(i) && !held(s, i) && [geo(s).edges[i].a, geo(s).edges[i].b].some(n => !ownNode(s, n, p) && !geo(s).nodes[n].e.some(e => e !== i && s.boats[e] === p)));
const canSail = (s, p) => !s.sailed && looseBoats(s, p).some(i => boatSpots(s, p, i).length);
const sailSpots = (s, p) => (s.lift == null ? looseBoats(s, p).filter(i => boatSpots(s, p, i).length) : boatSpots(s, p, s.lift));
const cabinSpots = (s, p) => geo(s).nodes.map((n, i) => i).filter(i => freeNode(s, i) && geo(s).nodes[i].e.some(e => s.edges[e] === p || s.boats[e] === p));
const townSpots = (s, p) => Object.keys(s.nodes).map(Number).filter(i => ownNode(s, i, p) && s.nodes[i].kind === 'cabin');
const spotsFor = (s, p, what) => (what === 'trail' ? trailSpots(s, p) : what === 'boat' ? boatSpots(s, p) : what === 'cabin' ? cabinSpots(s, p) : townSpots(s, p));
function rate(s, p, k) {                               // how many of a good the bank wants for one of another
  let r = 4;
  s.docks.forEach((d, i) => { const e = geo(s).edges[geo(s).docks[i]]; if (ownNode(s, e.a, p) || ownNode(s, e.b, p)) { if (d === 'any') r = Math.min(r, 3); if (d === k) r = 2; } });
  return r;
}
function longest(s, p) {
  const G = geo(s), used = new Set(); let best = 0;
  const walk = (n, len, by) => {                       // trails and boats join up only at your own cabin or town
    best = Math.max(best, len);
    if (len && s.nodes[n] && s.nodes[n].p !== p) return;                                  // someone else's cabin breaks the trail
    for (const e of G.nodes[n].e) { const k = s.edges[e] === p ? 'trail' : s.boats[e] === p ? 'boat' : null; if (k && !used.has(e) && (!by || by === k || ownNode(s, n, p))) { used.add(e); walk(G.edges[e].a === n ? G.edges[e].b : G.edges[e].a, len + 1, k); used.delete(e); } }
  };
  new Set(Object.keys(s.edges).filter(e => s.edges[e] === p).concat(Object.keys(s.boats).filter(e => s.boats[e] === p)).flatMap(e => [G.edges[e].a, G.edges[e].b])).forEach(n => walk(n, 0));
  return best;
}
function awards(s, ctx) {
  const give = (key, min, val, label) => {
    const v = {}; s.pids.forEach(p => { v[p] = val(p); });
    const top = Math.max(0, ...Object.values(v)), old = s[key];
    if (old && s.pids.includes(old) && v[old] === top && top >= min) return;                // a tie never takes it away
    const lead = s.pids.filter(p => v[p] === top);
    s[key] = top >= min && lead.length === 1 ? lead[0] : null;
    if (s[key] && s[key] !== old) log(s, `${label}: ${ctx.name(s[key])} (+2)`);
  };
  give('trailKing', 5, p => longest(s, p), '🥾 Longest trail');
  give('crowKing', 3, p => s.crows[p] || 0, '🧟 Most scarecrows');
}
const openPoints = (s, p) => built(s, p, 'cabin') + 2 * built(s, p, 'town') + (s.trailKing === p ? 2 : 0) + (s.crowKing === p ? 2 : 0) + LAND * s.landed[p].length + ((s.feasts || {})[p] || 0);
const points = (s, p) => openPoints(s, p) + s.finds[p].filter(f => f.kind === 'landmark').length;
function check(s, ctx) {
  awards(s, ctx);
  const p = current(s);
  if (s.phase === 'play' && points(s, p) >= s.target) { s.phase = 'over'; s.winner = p; s.offer = null; sfx(s, 'win'); }
}

// ---------- starting ----------
// Deals each bag out over its own hexes at random, then swaps pairs until nothing is where it mustn't be.
// wrong(hex, value): not allowed there; clash(a, b): not allowed side by side. Ends with the best it found.
function arrange(ctx, G, groups, wrong, clash) {
  let best = null, least = Infinity;
  for (let go = 0; go < 30; go++) {
    const on = {}, home = {}; groups.forEach(g => { const b = ctx.shuffle(g.bag); g.at.forEach((i, k) => { on[i] = b[k]; home[i] = g.at; }); });
    const all = Object.keys(on).map(Number), bad = (i) => (wrong(i, on[i]) ? 1 : 0) + G.hexes[i].next.filter(j => j in on && clash(on[i], on[j])).length;
    const swap = (i, j) => { const x = on[i]; on[i] = on[j]; on[j] = x; };
    for (let step = 0; step < 120; step++) {
      const hurt = all.filter(bad); if (hurt.length < least) { least = hurt.length; best = Object.assign({}, on); } if (!hurt.length) return best;
      const i = ctx.pick(hurt); let to = [], low = Infinity;
      for (const j of home[i]) { if (on[j] === on[i]) continue; swap(i, j); const n = all.reduce((a, x) => a + bad(x), 0); swap(i, j); if (n < low) { low = n; to = [j]; } else if (n === low) to.push(j); }
      if (!to.length) break;
      swap(i, ctx.pick(to));
    }
  }
  return best;
}
function begin(s, ctx) {
  s.map = EDITIONS[s.edition].maps[s.pids.length > 6 ? 2 : s.pids.length > 4 ? 1 : 0];
  const M = MAPS[s.map], G = geo(s), bag = (res, n) => { const t = Object.entries(res || {}).flatMap(([k, c]) => Array(c).fill(k)); while (t.length < n) t.push(null); return t; };
  const main = bag(M.res, G.hexes.filter(h => h.isle === 0).length), far = bag(M.far, G.hexes.filter(h => h.isle > 0).length);
  // the goods first, then the numbers on top of them, each by the table's rules about what may touch
  const never = (k) => rule(s, k) === 'no', which = (f) => G.hexes.map((h, i) => i).filter(i => f(G.hexes[i]));
  const res = arrange(ctx, G, [{ at: which(h => h.isle === 0), bag: main }, { at: which(h => h.isle > 0), bag: far }], () => false, (a, b) => never('same') && !!a && a === b);
  const hot = (n) => n === 6 || n === 8, end = (n) => n === 2 || n === 12;
  const num = arrange(ctx, G, [{ at: which(h => h.isle >= 0).filter(i => res[i]), bag: M.nums }], (i, n) => hot(n) && res[i] === 'gold',   // the best numbers never sit on treasure
    (a, b) => (never('hot') && hot(a) && hot(b)) || (never('ends') && end(a) && end(b)) || (never('twins') && a === b));
  s.hexes = G.hexes.map((h, i) => (h.isle < 0 ? { res: null, num: 0, sea: true } : { res: res[i], num: num[i] || 0 }));
  s.docks = ctx.shuffle(KEYS.concat(Array(M.docks - 5).fill('any')));
  s.pids = ctx.shuffle(s.pids);
  Object.assign(s, { phase: 'place', stage: 'cabin', queue: s.pids.concat(s.pids.slice().reverse()), raccoon: s.hexes.findIndex(h => !h.res && !h.sea), nodes: {}, edges: {}, boats: {}, fresh: [], sailed: false, lift: null, pick: {}, landed: {}, bank: {}, hands: {}, finds: {}, crows: {}, owe: {}, page: {}, draft: {}, offer: null,
    helper: null, season: s.edition === 'seasons' ? 0 : -1, seasonLeft: s.pids.length, feasts: {}, feasted: [],
    turn: 0, turnNo: 1, dice: null, shown: null, free: 0, played: false, trailKing: null, crowKing: null, winner: null, last: null, log: ['Place a cabin and a trail each, then once more in reverse order'] });
  KEYS.forEach(k => { s.bank[k] = M.bank; });
  s.pids.forEach(p => { s.hands[p] = empty(); s.finds[p] = []; s.crows[p] = 0; s.landed[p] = []; s.feasts[p] = 0; });
  const deck = [].concat(Array(14).fill('scarecrow'), Array(5).fill('landmark'), ...['shortcut', 'harvest', 'festival'].map(k => [k, k]));
  s.deck = ctx.shuffle(s.map === 'big' ? deck.concat(Array(6).fill('scarecrow'), 'shortcut', 'harvest', 'festival') : /^huge/.test(s.map) ? deck.concat(Array(12).fill('scarecrow'), 'landmark', 'landmark', ...['shortcut', 'harvest', 'festival'].map(k => [k, k]).flat()) : deck);
}
const placeSpots = (s) => (s.stage === 'cabin' ? geo(s).nodes.map((n, i) => i).filter(i => geo(s).nodes[i].isle === 0 && freeNode(s, i)) : geo(s).nodes[s.last].e.filter(e => geo(s).edges[e].land.length && !(e in s.edges)));
function place(s, ctx, i) {
  const p = s.queue[0];
  if (!placeSpots(s).includes(i)) return;
  s.aim = null;
  if (s.stage === 'cabin') {
    s.nodes[i] = { p, kind: 'cabin' }; s.last = i; s.stage = 'trail'; sfx(s, 'bet');
    if (built(s, p, 'cabin') === 2) { hand(s, ctx, geo(s).nodes[i].h.filter(h => s.hexes[h].res).map(h => ({ p, k: s.hexes[h].res, n: take(s, p, s.hexes[h].res, 1), hexes: [h] }))); log(s, `${ctx.name(p)} starts with ${goods(s.hands[p]) || 'nothing'}`); }
    return;
  }
  s.edges[i] = p; s.stage = 'cabin'; s.last = null; s.queue.shift(); sfx(s, 'step');
  if (!s.queue.length) startPlay(s, ctx);
}
function startPlay(s, ctx) { s.phase = 'play'; s.stage = 'roll'; s.turn = 0; log(s, `${ctx.name(current(s))} goes first`); }

// ---------- a turn ----------
// With 7 or 8 it's a long wait, so after each turn the player halfway round the table may build and use the bank.
// Nobody is asked who couldn't do anything anyway.
const useful = (s, p) => ['trail', 'boat', 'cabin', 'town'].some(w => can(s.hands[p], COST[w]) && built(s, p, w) < LIMIT[w] && spotsFor(s, p, w).length) || (can(s.hands[p], COST.find) && s.deck.length > 0) || canFeast(s, p) || KEYS.some(k => s.hands[p][k] >= rate(s, p, k));
function endTurn(s, ctx) {
  const n = s.pids.length, h = s.pids[(s.turn + Math.floor(n / 2)) % n];
  if (!s.helper && n > 6 && useful(s, h)) {
    Object.assign(s, { helper: h, stage: 'main', aim: null, offer: null, free: 0, played: true, fresh: [], sailed: true, lift: null, page: {}, draft: {} });
    log(s, `🔨 ${ctx.name(h)} has a building turn`); return check(s, ctx);
  }
  s.helper = null; nextSeason(s, ctx); s.turn = (s.turn + 1) % n; startTurn(s, ctx);
}
function nextSeason(s, ctx) {
  if (!season(s) || --s.seasonLeft > 0) return;
  s.season = (s.season + 1) % SEASONS.length; s.seasonLeft = s.pids.length; s.feasted = []; const x = season(s); log(s, `${x.icon} ${x.name}: ${x.text}`); sfx(s, 'bet');
}
function startTurn(s, ctx) { s.stage = 'roll'; s.turnNo++; s.aim = null; s.offer = null; s.free = 0; s.played = false; s.fresh = []; s.sailed = false; s.lift = null; s.pick = {}; s.owe = {}; s.page = {}; s.draft = {}; s.pids.forEach(p => s.finds[p].forEach(f => { f.fresh = false; })); check(s, ctx); }
function roll(s, ctx, r) {
  const d = r.v, n = d[0] + d[1], p = current(s);
  s.dice = d; const thrown = r.thrown ? [{ k: 'dice', v: d }] : []; if (r.thrown) fx(s, ctx, p, ...thrown); log(s, `🎲 ${ctx.name(p)} rolled ${n}`);
  if (n === 7 && s.turnNo <= 2 * s.pids.length && rule(s, 'early') === 'again') { log(s, 'A 7 this early doesn’t count: roll again'); s.dice = null; return; }
  if (n === 7) {
    s.owe = {}; s.pids.forEach(q => { const c = count(s.hands[q]); if (rule(s, 'limit') && c > rule(s, 'limit')) s.owe[q] = Math.floor(c / 2); });
    s.stage = Object.keys(s.owe).length ? 'drop' : 'raccoon';
    return;
  }
  const want = { gold: {} }, moves = [], from = {}; KEYS.forEach(k => { want[k] = {}; });
  const sn = season(s) || {};
  s.hexes.forEach((h, i) => { if (h.num === n && i !== s.raccoon && h.res !== sn.none) geo(s).hexes[i].n.forEach(c => { const b = s.nodes[c]; if (b && s.pids.includes(b.p)) { const c = (b.kind === 'town' ? 2 : 1) + (h.res === sn.more ? 1 : 0), key = h.res + b.p; want[h.res][b.p] = (want[h.res][b.p] || 0) + c; from[key] = (from[key] || []).concat(Array(c).fill(i)); } }); });
  const got = {};
  for (const k of KEYS) {
    const who = Object.keys(want[k]), sum = who.reduce((a, q) => a + want[k][q], 0);
    if (sum > s.bank[k] && who.length > 1) { log(s, `Not enough ${RES[k].icon} left for everyone, so nobody gets any`); continue; }
    who.forEach(q => { const t = take(s, q, k, want[k][q]); if (t) { (got[q] = got[q] || empty())[k] = t; moves.push({ p: q, k, n: t, hexes: from[k + q] }); } });
  }
  s.pids.filter(q => got[q]).forEach(q => log(s, `${ctx.name(q)} gets ${goods(got[q])}`));
  if (moves.length) fx(s, ctx, p, ...thrown, cards(s, moves));   // the dice stop, then the cards fly
  s.pick = want.gold;                                  // treasure: they choose
  s.stage = 'gold'; picked(s);
}
const stock = (s) => KEYS.filter(k => s.bank[k] > 0);
function picked(s) { if (!Object.keys(s.pick).length || !stock(s).length) { s.pick = {}; s.stage = 'main'; } }
function treasure(s, ctx, p, k) {
  if (!s.pick[p]) return;
  if (!s.bank[k]) return `The bank is out of ${RES[k].icon}`;
  hand(s, ctx, [{ p, k, n: take(s, p, k, 1) }]); log(s, `💰 ${ctx.name(p)} chose ${RES[k].icon}`);
  if (--s.pick[p] <= 0) delete s.pick[p];
  picked(s);
}
function drop(s, p, k) {
  if (!s.owe[p] || !s.hands[p][k]) return;
  pay(s, p, { [k]: 1 });
  if (--s.owe[p] <= 0) delete s.owe[p];
  if (!Object.keys(s.owe).length) s.stage = 'raccoon';
}
// whose things are beside a hex: homes on land, boats at sea
const beside = (s, i) => [...new Set(s.hexes[i].sea ? geo(s).hexes[i].e.map(e => s.boats[e]) : geo(s).hexes[i].n.map(n => s.nodes[n] && s.nodes[n].p))].filter(Boolean);
const victims = (s) => beside(s, s.raccoon).filter(p => p !== current(s) && s.pids.includes(p) && count(s.hands[p]));
// where the raccoon may go: any land, or on its raft to sea with boats beside it. With the kind house rule not next to low scorers, unless that leaves nowhere
function raccoonSpots(s) {
  const all = s.hexes.map((h, i) => i).filter(i => i !== s.raccoon && (!s.hexes[i].sea || beside(s, i).length)); if (rule(s, 'kind') !== 'kind') return all;
  const ok = all.filter(i => !beside(s, i).some(q => s.pids.includes(q) && q !== current(s) && openPoints(s, q) <= 2));
  return ok.length ? ok : all;
}
const afterRaccoon = (s) => { s.stage = s.dice && !s.early ? 'main' : 'roll'; s.early = false; };
function moveRaccoon(s, ctx, i) {
  if (!s.hexes[i] || i === s.raccoon) return 'Move it to a different hex';
  if (s.hexes[i].sea && !beside(s, i).length) return 'It only goes to sea where there are boats';
  if (!raccoonSpots(s).includes(i)) return 'House rule: leave players with 2 points or fewer alone';
  s.raccoon = i; s.aim = null; sfx(s, 'capture');
  const v = victims(s);
  if (!v.length) afterRaccoon(s); else if (v.length === 1) steal(s, ctx, v[0]); else s.stage = 'steal';
}
function steal(s, ctx, from) {
  if (!victims(s).includes(from)) return;
  const k = ctx.pick(KEYS.flatMap(x => Array(s.hands[from][x]).fill(x))), p = current(s);
  s.hands[from][k]--; s.hands[p][k]++; hand(s, ctx, [{ p, k, n: 1, from, secret: true }]);
  log(s, `🦝 ${ctx.name(p)} took a card from ${ctx.name(from)}`);
  afterRaccoon(s);
}
function build(s, ctx, what, i) {
  const p = current(s), free = what === 'trail' && s.free > 0;
  if (!COST[what] || what === 'find' || !spotsFor(s, p, what).includes(i)) return;
  if (built(s, p, what) >= LIMIT[what]) return `You’ve used all your ${what}s`;
  if (!free && !can(s.hands[p], COST[what])) return 'You can’t afford that';
  s.aim = null;
  if (free) s.free--; else pay(s, p, COST[what]);
  if (what === 'trail') s.edges[i] = p; else if (what === 'boat') { s.boats[i] = p; s.fresh.push(i); } else s.nodes[i] = { p, kind: what };
  sfx(s, what === 'trail' || what === 'boat' ? 'step' : 'bet'); log(s, `${ctx.name(p)} built a ${what}`);
  const isle = what === 'cabin' ? geo(s).nodes[i].isle : 0;
  if (isle > 0 && !s.landed[p].includes(isle)) { s.landed[p].push(isle); log(s, `🏝️ ${ctx.name(p)} settled a new island (+${LAND})`); }
  if (s.free && !trailSpots(s, p).length) s.free = 0;
  if (!s.free) delete s.page[p];
  check(s, ctx);
}
// once a turn: pick up a boat with a loose end, then put it down somewhere else
function sail(s, ctx, i) {
  const p = current(s);
  if (s.sailed) return 'One boat can move each turn';
  if (!sailSpots(s, p).includes(i)) return;
  s.aim = null;
  if (s.lift == null) { s.lift = i; return; }
  delete s.boats[s.lift]; s.boats[i] = p; s.lift = null; s.sailed = true; delete s.page[p];
  sfx(s, 'step'); log(s, `⛵ ${ctx.name(p)} moved a boat`); check(s, ctx);
}
const roomForTrail = (s, p) => built(s, p, 'trail') < LIMIT.trail && trailSpots(s, p).length > 0;
function useFind(s, ctx, kind, m) {
  const p = current(s), f = s.finds[p].find(x => x.kind === kind && !x.fresh);
  if (!f || kind === 'landmark') return;
  if (s.helper) return 'Lucky finds are for your own turn';
  if (s.played) return 'One lucky find per turn';
  if (s.stage !== 'main' && !(s.stage === 'roll' && kind === 'scarecrow')) return 'Roll first';
  if (kind === 'shortcut' && !roomForTrail(s, p)) return 'No room for a trail';
  if (kind === 'festival' && !RES[m.res]) return;
  if (kind === 'harvest' && !(RES[m.res] && RES[m.res2])) return;
  s.finds[p].splice(s.finds[p].indexOf(f), 1); s.played = true; s.offer = null; delete s.page[p];
  log(s, `${FINDS[kind].icon} ${ctx.name(p)} used ${FINDS[kind].name}`);
  if (kind === 'scarecrow') { s.crows[p]++; s.early = s.stage === 'roll'; s.stage = 'raccoon'; check(s, ctx); }
  if (kind === 'shortcut') { s.free = Math.min(2, LIMIT.trail - built(s, p, 'trail')); if (s.free) s.page[p] = 'trail'; }
  if (kind === 'harvest') hand(s, ctx, [m.res, m.res2].map(k => ({ p, k, n: take(s, p, k, 1) })));
  if (kind === 'festival') { let n = 0; hand(s, ctx, s.pids.filter(q => q !== p).map(q => ({ p, k: m.res, n: s.hands[q][m.res], from: q }))); s.pids.forEach(q => { if (q !== p) { n += s.hands[q][m.res]; s.hands[p][m.res] += s.hands[q][m.res]; s.hands[q][m.res] = 0; } }); log(s, `…and collected ${n} ${RES[m.res].icon}`); }
}
// do something sensible for whoever is holding things up
function auto(s, ctx) {
  const p = current(s);
  if (s.phase === 'place') return place(s, ctx, ctx.pick(placeSpots(s)));
  if (s.stage === 'roll') return roll(s, ctx, D.read(s, current(s), {}, 2, ctx));
  if (s.stage === 'drop') { for (const q of Object.keys(s.owe)) while (s.owe[q]) drop(s, q, ctx.pick(KEYS.filter(k => s.hands[q][k]))); return; }
  if (s.stage === 'gold') { for (const q of Object.keys(s.pick)) while (s.pick[q]) treasure(s, ctx, q, ctx.pick(stock(s))); return; }
  if (s.stage === 'raccoon') return moveRaccoon(s, ctx, ctx.pick(raccoonSpots(s)));
  if (s.stage === 'steal') return steal(s, ctx, ctx.pick(victims(s)));
  log(s, `${ctx.name(p)}’s turn was ended`); endTurn(s, ctx);
}

// ---------- aiming: a tap on the map only marks a spot; a button then confirms it ----------
function aimSpots(s, p) {
  if (s.phase === 'place') return placeSpots(s);
  if (s.stage === 'raccoon') return raccoonSpots(s);
  const what = s.free ? 'trail' : s.page[p];
  if (s.stage === 'main' && what === 'sail') return s.sailed ? [] : sailSpots(s, p);
  return s.stage === 'main' && ['trail', 'boat', 'cabin', 'town'].includes(what) ? spotsFor(s, p, what) : [];
}
const aimed = (s, p) => (s.aim != null && aimSpots(s, p).includes(s.aim) ? s.aim : null);

// ---------- screens ----------
const ground = (h) => (h.sea ? { color: '#2484b4', icon: '🌊' } : h.res === 'gold' ? { color: '#f2c14e', icon: '💰' } : h.res ? RES[h.res] : { color: '#d9c08c', icon: '🏜️' });
function mapView(s, ctx, spots) {
  const free = spots && spots.kind === 'hex' ? raccoonSpots(s) : [];
  const G = geo(s), out = { t: 'hexes', w: Math.max(...MAPS[s.map].rows) * Math.sqrt(3) + 1.5, h: (MAPS[s.map].rows.length - 1) * 1.5 + 3.5 };
  out.tiles = G.hexes.map((h, i) => ({ x: h.x, y: h.y, c: ground(s.hexes[i]).color, icon: ground(s.hexes[i]).icon, res: s.hexes[i].sea ? 'sea' : s.hexes[i].res || 'sand', num: s.hexes[i].num, raccoon: i === s.raccoon, off: !!spots && spots.kind === 'hex' && i === s.raccoon, sel: !!spots && spots.kind === 'hex' && spots.sel === i, lit: !!s.dice && s.stage === 'main' && s.hexes[i].num === s.dice[0] + s.dice[1], act: free.includes(i) ? { type: 'aim', i } : null }));
  if (season(s) && s.phase !== 'over') out.tiles.forEach(t => { if (t.res === season(s).more) t.plus = true; if (t.res === season(s).none) t.snow = true; });
  out.docks = G.docks.map((e, i) => { const a = G.nodes[G.edges[e].a], b = G.nodes[G.edges[e].b], x = (a.x + b.x) / 2, y = (a.y + b.y) / 2, h = G.hexes[G.edges[e].land[0]]; return { a: [a.x, a.y], b: [b.x, b.y], x: x + (x - h.x) * 0.55, y: y + (y - h.y) * 0.55, text: s.docks[i] === 'any' ? '3:1' : '2:1', icon: s.docks[i] === 'any' ? '⛵' : RES[s.docks[i]].icon }; });
  const line = (e) => [G.nodes[G.edges[e].a].x, G.nodes[G.edges[e].a].y, G.nodes[G.edges[e].b].x, G.nodes[G.edges[e].b].y];
  out.trails = Object.entries(s.edges).map(([e, p]) => ({ l: line(e), c: ctx.color(p) }));
  out.boats = Object.entries(s.boats).map(([e, p]) => ({ l: line(e), c: ctx.color(p) }));
  out.homes = Object.entries(s.nodes).map(([n, b]) => ({ x: G.nodes[n].x, y: G.nodes[n].y, c: ctx.color(b.p), town: b.kind === 'town' }));
  out.spots = !spots || spots.kind === 'hex' ? [] : spots.list.map(i => Object.assign({ act: { type: 'aim', i }, sel: spots.sel === i }, spots.kind === 'edge' ? { l: line(i) } : { x: G.nodes[i].x, y: G.nodes[i].y }));
  return out;
}
const standings = (s, ctx) => ({ t: 'list', title: `First to ${s.target}`, items: s.pids.map(p => ({ who: p, text: ctx.name(p), color: ctx.color(p), cls: s.phase !== 'over' && p === current(s) ? 'hl' : '', right: s.phase === 'over' ? points(s, p) : openPoints(s, p),
  sub: `🃏 ${count(s.hands[p])}${s.finds[p].length ? ` · 🎁 ${s.finds[p].length}` : ''} · 🥾 ${longest(s, p)}${s.trailKing === p ? ' 👑' : ''}${s.crows[p] ? ` · 🧟 ${s.crows[p]}${s.crowKing === p ? ' 👑' : ''}` : ''}${s.landed[p].length ? ` · 🏝️ ${s.landed[p].length}` : ''}${(s.feasts || {})[p] ? ` · 🍲 ${s.feasts[p]}` : ''}` })) });
function doing(s, ctx) {
  const n = ctx.name(current(s));
  if (s.phase === 'place') return `${n} is placing a ${s.stage}`;
  if (s.stage === 'drop') return `Too many cards! Dropping half: ${Object.keys(s.owe).map(p => ctx.name(p)).join(', ')}`;
  if (s.stage === 'gold') return `💰 Choosing from the treasure: ${Object.keys(s.pick).map(p => ctx.name(p)).join(', ')}`;
  return { roll: `${n} is about to roll`, raccoon: `🦝 ${n} is moving the raccoon`, steal: `🦝 ${n} is choosing who to rob`, main: s.helper ? `🔨 ${n} has a building turn` : `${n} is trading and building` }[s.stage];
}
const offerText = (o) => `${goods(o.give)}  →  ${goods(o.get)}`;
// where an offer stands, in words: for whoever made it, and for the TV
const asked = (s) => s.pids.filter(q => q !== current(s) && (!s.offer.to || s.offer.to.includes(q)));   // `to`: only these players, else everyone
const answers = (s) => { const o = s.offer, all = asked(s); return { all, yes: all.filter(q => o.said[q] === true), no: all.filter(q => o.said[q] === false), left: all.filter(q => !(q in o.said)) }; };
const and = (l) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}`);
const standing = (s, ctx) => { const a = answers(s), n = (l) => and(l.map(p => ctx.name(p))); return a.yes.length ? `👍 ${n(a.yes)} said yes` : !a.left.length ? `👎 ${s.offer.to ? n(a.no) : 'Everyone'} said no` : a.no.length ? `👎 ${n(a.no)} said no. Waiting for ${n(a.left)}` : `Waiting for ${n(a.left)}`; };
// the card on the phone of the player who asked: everybody's answer, and what to do now
function offerCard(s, ctx) {
  const a = answers(s), none = !a.yes.length && !a.left.length;
  return { t: 'card', cls: 'offer' + (a.yes.length ? ' yes' : none ? ' no' : ''), color: a.yes.length ? '#2fe07a' : none ? '#ff6b6b' : '#ffd54f', children: [
    { t: 'h', text: a.yes.length ? `👍 ${and(a.yes.map(p => ctx.name(p)))} said yes!` : none ? `👎 ${s.offer.to ? and(a.all.map(p => ctx.name(p))) : 'Everyone'} said no` : '🤝 Waiting for answers…', sub: `Your offer: ${offerText(s.offer)}` },
    a.yes.length ? { t: 'buttons', stack: true, items: a.yes.map(p => ({ label: `✓ Trade with ${ctx.name(p)}`, cls: 'good', act: { type: 'deal', p } })) } : null,
    { t: 'players', items: a.all.map(q => ({ name: ctx.name(q), color: ctx.color(q), cls: s.offer.said[q] === true ? 'yes' : s.offer.said[q] === false ? 'no' : 'dim', badge: s.offer.said[q] === true ? '👍 yes' : s.offer.said[q] === false ? '👎 no' : '… thinking' })) },
    { t: 'buttons', small: true, items: [{ label: none ? 'Make a better offer' : 'Change offer', cls: none ? 'primary' : '', act: { type: 'page', id: 'trade' } }, { label: 'Withdraw', cls: 'ghost', act: { type: 'cancel' } }] }].filter(Boolean) };
}
const costList = (s) => ({ t: 'list', title: 'What things cost', items: Object.keys(COST).filter(k => k !== 'boat' || isles(s)).map(k => ({ text: THING[k], right: Object.entries(COST[k]).map(([r, n]) => RES[r].icon.repeat(n)).join('') })) });
const goals = (s) => { const [a, , b] = EDITIONS[s.edition].targets; return N.R(a, b); };
const editions = (s) => ({ t: 'seg', label: 'Edition', items: Object.entries(EDITIONS).map(([v, e]) => ({ label: e.name, sub: e.sub, selected: s.edition === v, act: { type: 'edition', v } })) });
const sky = (s) => { const x = season(s); return x && { t: 'banner', cls: 'info', text: `${x.icon} ${x.name}: ${x.text}. ${s.seasonLeft} turn${s.seasonLeft === 1 ? '' : 's'} left` }; };
const blurb = (s) => (s.edition === 'seasons' ? 'The season changes every round. In spring, summer and autumn, one kind of hex makes extra. In winter no hay grows, but a feast (🪵🐑🌾) is worth a point.' : isles(s) ? 'Everyone starts on the big island. Build boats to reach the small ones: your first cabin on each is worth 2 extra points, and treasure hexes pay any goods you like. The raccoon has a raft.' : 'Hexes make goods when their number is rolled. Build next to them, trade with your neighbours, and score with cabins (1) and towns (2). Roll a 7 and the raccoon comes out.');

module.exports = {
  id: 'settle', mood: 'board', name: 'Settle Down', tagline: 'Like Catan: trade, build, blame the raccoon', min: 2, max: 8, time: '60–90 min', wide: true,
  about: 'Settle a wild valley together, sort of. Gather goods, haggle with your neighbours, build trails, cabins and towns, and keep the raccoon on someone else’s doorstep.',
  okState: (s) => s.v === 3,

  create(pids) { return { v: 3, pids, phase: 'setup', edition: 'valley', real: true, got: null, target: 10, log: [] }; },

  remove(s, pid, ctx) {
    const at = s.pids.indexOf(pid), was = s.phase === 'place' || s.phase === 'play' ? current(s) : null;
    s.pids = s.pids.filter(p => p !== pid);
    if (!was) return;
    KEYS.forEach(k => { s.bank[k] += s.hands[pid][k]; s.hands[pid][k] = 0; });
    delete s.owe[pid]; delete s.pick[pid];
    if (s.pids.length < 2) { s.phase = 'over'; s.winner = s.pids[0] || null; return; }
    s.offer = null;                                    // what they built stays on the map
    if (s.phase === 'play' && s.helper) {              // someone was on a building turn
      if (at <= s.turn) s.turn--;                      // so that the next turn goes to whoever is next at the table
      if (pid === s.helper) endTurn(s, ctx); else awards(s, ctx);
      if (season(s)) s.seasonLeft = Math.min(s.seasonLeft, s.pids.length);
      return;
    }
    if (s.phase === 'place') { s.queue = s.queue.filter(p => p !== pid); if (was === pid) { s.stage = 'cabin'; s.last = null; } if (!s.queue.length) startPlay(s, ctx); return; }
    if (was === pid) nextSeason(s, ctx);
    if (season(s)) s.seasonLeft = Math.min(s.seasonLeft, s.pids.length);
    if (was === pid) { s.turn = at % s.pids.length; startTurn(s, ctx); return; }
    if (at < s.turn) s.turn--;
    if (s.stage === 'drop' && !Object.keys(s.owe).length) s.stage = 'raccoon';
    if (s.stage === 'steal' && !victims(s).length) afterRaccoon(s);
    if (s.stage === 'gold') picked(s);
    awards(s, ctx);
  },

  action(s, pid, m, ctx) {
    const host = ctx.isHost(pid);
    if (s.phase === 'setup' || s.phase === 'over') {
      if (!host) return;
      if (s.phase === 'setup' && D.set(s, m)) return;
      if (m.type === 'edition' && s.phase === 'setup' && Object.prototype.hasOwnProperty.call(EDITIONS, m.v)) { const more = s.target - EDITIONS[s.edition].targets[1]; s.edition = m.v; s.target = EDITIONS[m.v].targets[1] + more; return; }   // as much shorter or longer as before
      if (m.type === 'target' && s.phase === 'setup') s.target = N.fit(m.v, goals(s)) || s.target;
      if (m.type === 'begin') { if (s.pids.length < 2) return 'Settle Down needs at least 2 players'; begin(s, ctx); }
      return;
    }
    if (m.type === 'auto') { if (host && m.who === current(s) && m.stage === s.stage) auto(s, ctx); return; }
    if (pid === 'tv' || !s.pids.includes(pid)) return;
    const mine = pid === current(s), i = Number(m.i);
    if (m.type === 'aim') { if (mine) s.aim = m.i != null && aimSpots(s, pid).includes(i) && s.aim !== i ? i : null; return; }
    if (s.phase === 'place') { if (m.type === 'place') return mine ? place(s, ctx, i) : `Wait, it’s ${ctx.name(current(s))}’s turn`; return; }
    if (m.type === 'drop' && s.stage === 'drop' && RES[m.res]) return drop(s, pid, m.res);
    if (m.type === 'gold' && s.stage === 'gold' && RES[m.res]) return treasure(s, ctx, pid, m.res);
    if (m.type === 'answer' && s.offer && !mine) {
      if (!asked(s).includes(pid)) return 'This offer isn’t for you';
      if (m.yes && !can(s.hands[pid], s.offer.get)) return 'You don’t have those goods';
      if (s.offer.said[pid] === !!m.yes) return;
      s.offer.said[pid] = !!m.yes; sfx(s, m.yes ? 'yes' : 'no', [current(s)]); return;   // the one who asked hears it
    }
    if (!mine) return;
    if (m.type === 'unroll') return D.clear(s);
    if (m.type === 'roll' && s.stage === 'roll') { const r = D.read(s, pid, m, 2, ctx); return r ? roll(s, ctx, r) : undefined; }
    if (m.type === 'raccoon' && s.stage === 'raccoon') return moveRaccoon(s, ctx, i);
    if (m.type === 'steal' && s.stage === 'steal') return steal(s, ctx, m.p);
    if (m.type === 'page') { if (['', 'trail', 'boat', 'sail', 'cabin', 'town', 'trade', 'bank', 'finds', 'harvest', 'festival'].includes(m.id)) { s.page[pid] = m.id; s.aim = null; s.lift = null; if (m.id === 'trade') s.draft[pid] = s.offer ? { give: Object.assign({}, s.offer.give), get: Object.assign({}, s.offer.get), to: (s.offer.to || []).slice() } : { give: empty(), get: empty(), to: [] }; if (m.id === 'bank' || m.id === 'harvest') s.draft[pid] = {}; } return; }
    if (m.type === 'find' && Object.prototype.hasOwnProperty.call(FINDS, m.kind)) return useFind(s, ctx, m.kind, m);
    if (s.stage !== 'main') return;
    if (m.type === 'build') return build(s, ctx, m.what, i);
    if (m.type === 'sail') return sail(s, ctx, i);
    if (m.type === 'feast') {
      if (!canFeast(s, pid)) return season(s) && season(s).none ? (s.feasted.includes(pid) ? 'One feast each winter' : 'A feast takes 🪵🐑🌾') : 'Feasts are for winter';
      pay(s, pid, FEAST); s.feasted.push(pid); s.feasts[pid]++; log(s, `🍲 ${ctx.name(pid)} held a winter feast (+1)`); sfx(s, 'bet'); return check(s, ctx);
    }
    if (s.helper && ['adj', 'whom', 'offer'].includes(m.type)) return 'A building turn is for building and the bank';
    if (m.type === 'stopfree') { s.free = 0; s.aim = null; delete s.page[pid]; return; }
    if (m.type === 'buyfind') {
      if (!s.deck.length) return 'No lucky finds left';
      if (!can(s.hands[pid], COST.find)) return 'You can’t afford that';
      pay(s, pid, COST.find); const kind = s.deck.pop(); s.finds[pid].push({ kind, fresh: true }); fx(s, ctx, pid, { k: 'card', face: { icon: FINDS[kind].icon, name: FINDS[kind].name, text: FINDS[kind].text }, to: 'finds' }); log(s, `${ctx.name(pid)} bought a lucky find`); s.page[pid] = 'finds'; return check(s, ctx);
    }
    const d = s.draft[pid];
    if (m.type === 'want' && d && RES[m.res]) { d.want = m.res; if (d.pay === m.res) d.pay = null; return; }
    if (m.type === 'paywith' && d && RES[m.res]) { d.pay = d.pay === m.res || m.res === d.want ? null : m.res; return; }   // only marked: the button swaps
    if (m.type === 'bank' && RES[m.give] && RES[m.get] && m.give !== m.get) {
      const n = rate(s, pid, m.give);
      if (s.hands[pid][m.give] < n) return `You need ${n} ${RES[m.give].icon}`;
      if (!s.bank[m.get]) return `The bank is out of ${RES[m.get].icon}`;
      if (d) d.pay = null;                             // a second tap doesn't swap again
      pay(s, pid, { [m.give]: n }); hand(s, ctx, [{ p: pid, k: m.get, n: take(s, pid, m.get, 1) }]); log(s, `${ctx.name(pid)} swapped ${n} ${RES[m.give].icon} for 1 ${RES[m.get].icon}`); return;
    }
    if (m.type === 'adj' && d && d.give && ['give', 'get'].includes(m.side) && RES[m.res]) {
      const max = m.side === 'give' ? s.hands[pid][m.res] : 9;
      d[m.side][m.res] = d[m.side][m.res] >= max ? 0 : d[m.side][m.res] + 1;
      if (d[m.side][m.res]) d[m.side === 'give' ? 'get' : 'give'][m.res] = 0;
      return;
    }
    if (m.type === 'whom' && d && d.give) {              // who to ask: nobody picked means everyone
      const to = d.to || [], q = m.p; if (q == null) { d.to = []; return; }
      if (q === pid || !s.pids.includes(q)) return;
      d.to = to.includes(q) ? to.filter(x => x !== q) : to.concat(q); return;
    }
    if (m.type === 'offer' && d && d.give) {
      if (!count(d.give) || !count(d.get)) return 'Choose something to give and something to get';
      if (!can(s.hands[pid], d.give)) return 'You don’t have those goods';
      const to = (d.to || []).filter(q => s.pids.includes(q));
      if ((d.to || []).length && !to.length) { d.to = []; return 'They’ve left the game. Pick who to ask'; }
      s.offer = { give: Object.assign({}, d.give), get: Object.assign({}, d.get), said: {}, to: to.length ? to : null }; s.page[pid] = ''; sfx(s, 'offer', asked(s)); return;
    }
    if (m.type === 'cancel') { s.offer = null; return; }
    if (m.type === 'deal' && s.offer && s.offer.said[m.p] && asked(s).includes(m.p)) {
      const o = s.offer;
      if (!can(s.hands[pid], o.give) || !can(s.hands[m.p], o.get)) { delete o.said[m.p]; return 'They no longer have those goods'; }
      KEYS.forEach(k => { s.hands[pid][k] += o.get[k] - o.give[k]; s.hands[m.p][k] += o.give[k] - o.get[k]; });
      log(s, `🤝 ${ctx.name(pid)} and ${ctx.name(m.p)}: ${offerText(o)}`); s.offer = null; sfx(s, 'bet');
      return hand(s, ctx, KEYS.flatMap(k => [{ p: m.p, k, n: o.give[k], from: pid }, { p: pid, k, n: o.get[k], from: m.p }]));
    }
    if (m.type === 'end') { if (s.free) s.free = 0; endTurn(s, ctx); }
  },

  tv(s, ctx) {
    const title = 'Settle Down';
    if (s.phase === 'setup') {
      return { title, components: [
        { t: 'big', label: title, text: isles(s) ? '⛵ Land ahoy' : s.edition === 'seasons' ? '🍂 Dress for the weather' : '🏡 A nice quiet valley', sub: blurb(s) },
        { t: 'card', children: [editions(s), N.num('Points to win', s.target, goals(s), { type: 'target' }, { sub: `Usually ${EDITIONS[s.edition].targets[1]}` }), D.setting(s)] },
        { t: 'buttons', items: [{ label: 'Draw the map', cls: 'primary', act: { type: 'begin' } }] }, costList(s),
      ] };
    }
    const p = current(s), over = s.phase === 'over';
    const side = [
      over ? { t: 'big', label: 'Game over', text: s.winner ? `🏆 ${ctx.name(s.winner)}` : 'Game over', sub: s.winner ? `${points(s, s.winner)} points` : '', color: ctx.color(s.winner) }
        : { t: 'big', label: s.phase === 'place' ? 'Settling in' : `Turn ${s.turnNo}`, text: ctx.name(p), sub: doing(s, ctx), color: ctx.color(p) },
      over ? null : sky(s), !over && s.dice ? { t: 'dice', values: s.dice } : null,
      s.offer ? { t: 'card', cls: 'offer', color: '#ffd54f', children: [{ t: 'h', text: `🤝 ${ctx.name(p)} offers${s.offer.to ? ' ' + and(asked(s).map(q => ctx.name(q))) : ''}`, sub: `${offerText(s.offer)} · ${standing(s, ctx)}` }, { t: 'players', items: asked(s).map(q => ({ name: ctx.name(q), color: ctx.color(q), cls: s.offer.said[q] ? 'yes' : '', badge: q in s.offer.said ? (s.offer.said[q] ? '👍 yes' : '👎 no') : '…' })) }] } : null,
      standings(s, ctx), { t: 'list', title: 'Latest', items: s.log.slice(0, 5).map(text => ({ text })) },
      { t: 'buttons', small: true, items: over ? [{ label: 'New map', cls: 'primary', act: { type: 'begin' } }] : [{ label: s.stage === 'main' ? `End ${ctx.name(p)}’s turn` : `Do it for ${ctx.name(p)}`, cls: 'ghost', act: { type: 'auto', who: p, stage: s.stage }, confirm: `Step in for ${ctx.name(p)}?` }] },
    ];
    return { title, components: [{ t: 'row', cls: 'hexrow', children: [[mapView(s, ctx)], side] }] };
  },

  phone(s, pid, ctx) {
    const title = 'Settle Down', host = ctx.isHost(pid), begin = (label) => (host ? { t: 'buttons', items: [{ label, cls: 'primary', act: { type: 'begin' } }] } : null);
    if (s.phase === 'setup') return { title, components: [{ t: 'big', text: '🏡 Settle Down', sub: `${EDITIONS[s.edition].name} · first to ${s.target} points` }, host ? editions(s) : null, host ? D.setting(s) : null, s.edition !== 'valley' ? { t: 'p', cls: 'muted', text: blurb(s) } : null, begin('Draw the map'), costList(s)].filter(Boolean) };
    if (s.phase === 'over') return { title: 'Game over', components: [{ t: 'big', label: 'Game over', text: s.winner === pid ? 'You win! 🏆' : s.winner ? `${ctx.name(s.winner)} wins` : 'Game over' }, standings(s, ctx), begin('New map')] };
    const mine = pid === current(s), h = s.hands[pid], page = s.page[pid] || '', c = [];
    const go = (label, id, more) => Object.assign({ label, act: { type: 'page', id } }, more), back = { t: 'buttons', small: true, items: [go('‹ Back', '', { cls: 'ghost' })] };
    const res = (title2, act, more) => ({ t: 'choice', cols: 5, cls: 'res', title: title2, items: KEYS.map(k => Object.assign({ label: RES[k].icon, act: act(k) }, more ? more(k) : {})) });
    // the confirm bar under a map: only there once a spot is marked
    const at = aimed(s, pid), sure = (label, act) => (at === null ? null : { t: 'buttons', items: [{ label, cls: 'primary', act: Object.assign({ i: at }, act) }, { label: 'Pick another spot', act: { type: 'aim' } }] });
    const mygoods = { t: 'goods', title: `Your goods (${count(h)})`, items: KEYS.map(k => ({ k, icon: RES[k].icon, name: RES[k].name, n: h[k], c: RES[k].color })) };
    if (s.phase === 'place') {
      if (!mine) return { title, components: [{ t: 'big', text: `${ctx.name(current(s))} is placing`, sub: `You’re up in ${s.queue.indexOf(pid) < 0 ? 'a moment, once everyone has settled' : `${s.queue.indexOf(pid)} turn${s.queue.indexOf(pid) === 1 ? '' : 's'}`}. Look at the TV for good spots.` }, count(h) ? mygoods : null] };
      return { title: 'Your turn', components: [{ t: 'h', text: s.stage === 'cabin' ? '🏡 Tap a corner for your cabin' : '🥾 Now a trail leading out of it', sub: s.stage === 'cabin' ? 'Aim for red numbers (6 and 8) and a mix of goods.' + (built(s, pid, 'cabin') ? ' This one gives you your starting goods.' : '') : '' }, ...(count(h) ? [mygoods] : []), mapView(s, ctx, { kind: s.stage === 'cabin' ? 'node' : 'edge', list: placeSpots(s), sel: at }), sure(`✓ Place ${s.stage} here`, { type: 'place' })] };
    }
    if (s.stage === 'drop' && s.owe[pid]) return { title: 'Your turn', components: [{ t: 'big', text: `🦝 Drop ${s.owe[pid]}`, sub: 'A 7 was rolled and you have more than ' + rule(s, 'limit') + ' cards. Tap what to give up.' }, res('', k => ({ type: 'drop', res: k }), k => ({ sub: String(h[k]), disabled: !h[k] }))] };
    if (s.stage === 'gold' && s.pick[pid]) return { title: 'Your turn', components: [{ t: 'big', text: `💰 Choose ${s.pick[pid]}`, sub: 'Your treasure hex paid out. Take any goods you like.' }, res('', k => ({ type: 'gold', res: k }), k => ({ sub: `you have ${h[k]}`, disabled: !s.bank[k] })), mygoods] };
    if (mine && ['drop', 'gold'].includes(s.stage)) return { title, components: [{ t: 'big', cls: 'wait', text: 'One moment', sub: doing(s, ctx) }, mygoods, standings(s, ctx)] };
    if (!mine) {
      c.push({ t: 'big', cls: 'wait', text: `${ctx.name(current(s))}’s turn`, sub: doing(s, ctx) }, sky(s));
      if (s.offer && asked(s).includes(pid)) c.push({ t: 'card', color: '#ffd54f', children: [{ t: 'h', text: `🤝 ${ctx.name(current(s))} offers you ${goods(s.offer.give)}`, sub: `for your ${goods(s.offer.get)}` }, { t: 'choice', cols: 2, items: [{ label: '👍 Deal', selected: s.offer.said[pid] === true, disabled: !can(h, s.offer.get), act: { type: 'answer', yes: true } }, { label: '👎 No', selected: s.offer.said[pid] === false, act: { type: 'answer', yes: false } }] }, pid in s.offer.said ? { t: 'p', cls: 'muted', text: s.offer.said[pid] ? `You said yes. ${ctx.name(current(s))} picks who to trade with.` : 'You said no. You can still change your mind.' } : null].filter(Boolean) });
      return { title, components: c.concat(mygoods, standings(s, ctx), costList(s)) };
    }
    const T = 'Your turn';
    if (s.stage === 'raccoon') return { title: T, components: [{ t: 'h', text: '🦝 Move it to a different hex', sub: 'It can’t stay where it is (the grey one). It stops its new hex, and you steal from a neighbour there.' + (isles(s) ? ' It can also raft out to sea beside boats: none can be built or moved there, and you steal from a boat’s owner.' : '') }, mapView(s, ctx, { kind: 'hex', sel: at }), sure('✓ Move the raccoon here', { type: 'raccoon' })] };
    if (s.stage === 'steal') return { title: T, components: [{ t: 'choice', title: '🦝 Take a card from', items: victims(s).map(p => ({ label: ctx.name(p), sub: `${count(s.hands[p])} cards`, color: ctx.color(p), act: { type: 'steal', p } })) }] };
    if (page === 'sail' && s.stage === 'main' && !s.sailed) {
      return { title: T, components: [{ t: 'h', text: s.lift == null ? '⛵ Which boat moves?' : '⛵ Where to?', sub: s.lift == null ? 'Only boats at the end of a line, and not ones built this turn. One move per turn.' : '' }, mapView(s, ctx, { kind: 'edge', list: sailSpots(s, pid), sel: at }), sure(s.lift == null ? '✓ Move this boat' : '✓ Sail here', { type: 'sail' }), back] };
    }
    if (s.free || (['trail', 'boat', 'cabin', 'town'].includes(page) && s.stage === 'main')) {
      const what = s.free ? 'trail' : page;
      return { title: T, components: [{ t: 'h', text: `${THING[what]}: tap a glowing spot`, sub: s.free ? `${s.free} free` : '' }, mapView(s, ctx, { kind: what === 'trail' || what === 'boat' ? 'edge' : 'node', list: spotsFor(s, pid, what), sel: at }), sure(`✓ Build ${what} here`, { type: 'build', what }), s.free ? { t: 'buttons', small: true, items: [{ label: 'Skip the free trails', cls: 'ghost', act: { type: 'stopfree' } }] } : back] };
    }
    const crow = s.finds[pid].some(f => f.kind === 'scarecrow' && !f.fresh) && !s.played;
    if (page === 'finds') {
      return { title: T, components: [{ t: 'h', text: '🎁 Your lucky finds', sub: s.helper ? 'You can use them on your own turn.' : s.played ? 'You’ve used one this turn.' : 'One per turn, and not on the turn you buy it.' },
        { t: 'choice', cols: 1, items: s.finds[pid].map(f => ({ pile: 'finds', label: `${FINDS[f.kind].icon} ${FINDS[f.kind].name}`, sub: FINDS[f.kind].text + (f.fresh && f.kind !== 'landmark' ? ' (next turn)' : f.kind === 'shortcut' && !roomForTrail(s, pid) ? ' (no room for a trail)' : ''), disabled: f.kind === 'landmark' || f.fresh || s.played || (s.stage === 'roll' && f.kind !== 'scarecrow') || (f.kind === 'shortcut' && !roomForTrail(s, pid)), act: ['harvest', 'festival'].includes(f.kind) ? { type: 'page', id: f.kind } : { type: 'find', kind: f.kind } })) }, back] };
    }
    if (page === 'festival') return { title: T, components: [res('🎪 Everyone hands you all their…', k => ({ type: 'find', kind: 'festival', res: k })), back] };
    if (page === 'harvest') { const w = (s.draft[pid] || {}).want; return { title: T, components: [res(w ? `🧺 ${RES[w].icon} and…` : '🧺 Take one good, then another', k => (w ? { type: 'find', kind: 'harvest', res: w, res2: k } : { type: 'want', res: k })), back] }; }
    if (s.stage === 'roll') return { title: T, components: [{ t: 'big', cls: 'go', text: 'Your turn!', color: ctx.color(pid) }, ...D.ask(s, pid, 2), crow ? { t: 'buttons', items: [go('🧟 Use a scarecrow first', 'finds')] } : null, mygoods, costList(s)] };
    if (page === 'trade') {
      const d = s.draft[pid], to = (d.to || []).filter(q => s.pids.includes(q)), others = s.pids.filter(q => q !== pid);
      return { title: T, components: [{ t: 'h', text: '🤝 Make an offer', sub: 'Only the players you ask get it on their phone. If several say yes, you choose.' },
        others.length > 1 ? { t: 'choice', cols: 2, title: 'Who to ask', items: [{ label: 'Everyone', selected: !to.length, act: { type: 'whom' } }].concat(others.map(q => ({ label: ctx.name(q), sub: `${openPoints(s, q)} points · ${count(s.hands[q])} cards`, color: ctx.color(q), selected: to.includes(q), act: { type: 'whom', p: q } }))) } : null,
        res('You give', k => ({ type: 'adj', side: 'give', res: k }), k => ({ sub: `${d.give[k]}/${h[k]}`, selected: d.give[k] > 0, disabled: !h[k] })),
        res('You get', k => ({ type: 'adj', side: 'get', res: k }), k => ({ sub: String(d.get[k]), selected: d.get[k] > 0 })),
        { t: 'buttons', items: [{ label: count(d.give) && count(d.get) ? `Offer ${to.length ? and(to.map(q => ctx.name(q))) + ': ' : ''}${offerText(d)}` : 'Offer', cls: 'primary', disabled: !count(d.give) || !count(d.get), act: { type: 'offer' } }] }, back].filter(Boolean) };
    }
    if (page === 'bank') {
      const w = (s.draft[pid] || {}).want, x = (s.draft[pid] || {}).pay, n = x ? rate(s, pid, x) : 0, ok = !!w && !!x && x !== w && h[x] >= n && s.bank[w] > 0;
      return { title: T, components: [res('🏦 Which good do you need?', k => ({ type: 'want', res: k }), k => ({ selected: w === k, disabled: !s.bank[k] })),
        w ? res('What do you give?', k => ({ type: 'paywith', res: k }), k => ({ sub: `${rate(s, pid, k)}:1`, selected: ok && x === k, disabled: k === w || h[k] < rate(s, pid, k) })) : null,
        { t: 'buttons', items: [{ label: ok ? `✓ Swap ${n} ${RES[x].icon} for 1 ${RES[w].icon}` : 'Swap', cls: 'primary', disabled: !ok, act: { type: 'bank', give: x || '', get: w || '' } }] }, mygoods, back].filter(Boolean) };
    }
    const row = (what) => { const left = LIMIT[what] - built(s, pid, what), ok = can(h, COST[what]), room = left > 0 && spotsFor(s, pid, what).length > 0; return go(THING[what], what, { sub: !left ? 'none left' : !room ? 'nowhere to build' : Object.entries(COST[what]).map(([r, n]) => RES[r].icon.repeat(n)).join(''), disabled: !ok || !room, cls: ok && room ? 'ready' : '' }); };
    c.push(s.offer ? offerCard(s, ctx) : null, s.helper ? { t: 'banner', cls: 'good', text: '🔨 Your building turn: build and use the bank. No rolling, trading with players or lucky finds.' } : null, { t: 'p', cls: 'muted', text: `${s.helper ? '' : `You rolled ${s.dice ? s.dice[0] + s.dice[1] : ''} · `}${points(s, pid)} of ${s.target} points` }, sky(s), mygoods);
    c.push({ t: 'choice', cols: 2, title: 'Build', items: [row('trail'), isles(s) ? row('boat') : null, row('cabin'), row('town'), { label: THING.find, sub: '🐑🌾🪨', disabled: !can(h, COST.find) || !s.deck.length, act: { type: 'buyfind' } }, season(s) && season(s).none ? { label: '🍲 Winter feast', sub: s.feasted.includes(pid) ? 'done this winter' : '🪵🐑🌾 · 1 point', disabled: !canFeast(s, pid), cls: canFeast(s, pid) ? 'ready' : '', act: { type: 'feast' } } : null, isles(s) && !s.helper ? go('⛵ Move a boat', 'sail', { sub: s.sailed ? 'done this turn' : 'free, once a turn', disabled: !canSail(s, pid) }) : null].filter(Boolean) },
      { t: 'choice', cols: s.finds[pid].length ? 3 : 2, title: 'Trade', items: [s.helper ? null : go('🤝 Players', 'trade', { disabled: !count(h) }), go('🏦 Bank', 'bank', { disabled: !KEYS.some(k => h[k] >= rate(s, pid, k)) })].concat(s.finds[pid].length ? [go(`🎁 Finds (${s.finds[pid].length})`, 'finds')] : []).filter(Boolean) },
      { t: 'buttons', items: [{ label: s.helper ? 'Done building' : 'End turn', cls: 'primary', act: { type: 'end' } }] });
    return { title: T, components: c };
  },
};
module.exports.test = { geo, MAPS, EDITIONS, longest, points, boatSpots, looseBoats, raccoonSpots, answers, SEASONS, season, current, useful };
