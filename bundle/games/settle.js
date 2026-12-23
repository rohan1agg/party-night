// Settle Down: settle a wild valley, gather, trade and build. Each hex makes something when its number is
// rolled; cabins and towns on its corners collect. First to the target score on their own turn wins.
// Beware of the raccoon: it sits on a hex, stops it producing, and steals.
const D = require('./dicekit');
const rule = require('../variants').of('settle');
const RES = {
  wood: { name: 'Wood', icon: '🪵', color: '#2f7d4a' }, clay: { name: 'Clay', icon: '🧱', color: '#c4643a' }, wool: { name: 'Wool', icon: '🐑', color: '#9ccc65' },
  hay: { name: 'Hay', icon: '🌾', color: '#e3b83a' }, rock: { name: 'Rock', icon: '🪨', color: '#8a94a6' },
};
const KEYS = Object.keys(RES);
const COST = { trail: { wood: 1, clay: 1 }, cabin: { wood: 1, clay: 1, wool: 1, hay: 1 }, town: { hay: 2, rock: 3 }, find: { wool: 1, hay: 1, rock: 1 } };
const LIMIT = { trail: 15, cabin: 5, town: 4 };
const THING = { trail: '🥾 Trail', cabin: '🏡 Cabin', town: '🏘️ Town', find: '🎁 Lucky find' };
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
};

// ---------- the map's shape: hexes, corners (nodes) and sides (edges), worked out once per size ----------
const GEO = {};
for (const [size, M] of Object.entries(MAPS)) {
  const hexes = [], nodes = [], edges = [], nodeAt = {}, edgeAt = {}, W = Math.sqrt(3);
  M.rows.forEach((n, r) => { for (let i = 0; i < n; i++) hexes.push({ x: (i - (n - 1) / 2) * W, y: (r - (M.rows.length - 1) / 2) * 1.5, n: [], e: [] }); });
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
  // docks are spread evenly around the shore
  const mid = (e) => [(nodes[e.a].x + nodes[e.b].x) / 2, (nodes[e.a].y + nodes[e.b].y) / 2];
  const shore = edges.map((e, i) => i).filter(i => edges[i].h.length === 1).sort((i, j) => { const [ax, ay] = mid(edges[i]), [bx, by] = mid(edges[j]); return Math.atan2(ay, ax) - Math.atan2(by, bx); });
  GEO[size] = { hexes, nodes, edges, docks: Array.from({ length: M.docks }, (_, i) => shore[Math.floor(i * shore.length / M.docks)]) };
}

// ---------- helpers ----------
const geo = (s) => GEO[s.map];
const current = (s) => (s.phase === 'place' ? s.queue[0] : s.pids[s.turn]);
const count = (h) => KEYS.reduce((a, k) => a + h[k], 0);
const empty = () => ({ wood: 0, clay: 0, wool: 0, hay: 0, rock: 0 });
const can = (h, cost) => Object.entries(cost).every(([k, n]) => h[k] >= n);
const goods = (o) => KEYS.filter(k => o[k] > 0).map(k => `${o[k]} ${RES[k].icon}`).join(' ');
const built = (s, p, kind) => kind === 'trail' ? Object.values(s.edges).filter(x => x === p).length : Object.values(s.nodes).filter(x => x.p === p && x.kind === kind).length;
function log(s, text) { s.log.unshift(text); s.log = s.log.slice(0, 12); }
// what the TV and that player's phone act out (public/anim.js)
function fx(s, ctx, who, step) { s.fxN = (s.fxN || 0) + 1; s.fx = { n: s.fxN, at: ctx.now(), who, steps: [step] }; }
function sfx(s, kind) { s.sfxN = (s.sfxN || 0) + 1; s.sfx = { n: s.sfxN, kind }; }
function pay(s, p, cost) { for (const [k, n] of Object.entries(cost)) { s.hands[p][k] -= n; s.bank[k] += n; } }
function take(s, p, k, n) { const got = Math.min(n, s.bank[k]); s.hands[p][k] += got; s.bank[k] -= got; return got; }
const ownNode = (s, n, p) => !!s.nodes[n] && s.nodes[n].p === p;
const freeNode = (s, n) => !s.nodes[n] && geo(s).nodes[n].n.every(m => !s.nodes[m]);          // cabins need a gap between them
function trailSpots(s, p) {
  const G = geo(s);
  return G.edges.map((e, i) => i).filter(i => !(i in s.edges) && [G.edges[i].a, G.edges[i].b].some(n =>
    ownNode(s, n, p) || (!s.nodes[n] && G.nodes[n].e.some(e => s.edges[e] === p))));
}
const cabinSpots = (s, p) => geo(s).nodes.map((n, i) => i).filter(i => freeNode(s, i) && geo(s).nodes[i].e.some(e => s.edges[e] === p));
const townSpots = (s, p) => Object.keys(s.nodes).map(Number).filter(i => ownNode(s, i, p) && s.nodes[i].kind === 'cabin');
const spotsFor = (s, p, what) => (what === 'trail' ? trailSpots(s, p) : what === 'cabin' ? cabinSpots(s, p) : townSpots(s, p));
function rate(s, p, k) {                               // how many of a good the bank wants for one of another
  let r = 4;
  s.docks.forEach((d, i) => { const e = geo(s).edges[geo(s).docks[i]]; if (ownNode(s, e.a, p) || ownNode(s, e.b, p)) { if (d === 'any') r = Math.min(r, 3); if (d === k) r = 2; } });
  return r;
}
function longest(s, p) {
  const G = geo(s), used = new Set(); let best = 0;
  const walk = (n, len) => {
    best = Math.max(best, len);
    if (len && s.nodes[n] && s.nodes[n].p !== p) return;                                  // someone else's cabin breaks the trail
    for (const e of G.nodes[n].e) if (s.edges[e] === p && !used.has(e)) { used.add(e); walk(G.edges[e].a === n ? G.edges[e].b : G.edges[e].a, len + 1); used.delete(e); }
  };
  new Set(Object.keys(s.edges).filter(e => s.edges[e] === p).flatMap(e => [G.edges[e].a, G.edges[e].b])).forEach(n => walk(n, 0));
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
const openPoints = (s, p) => built(s, p, 'cabin') + 2 * built(s, p, 'town') + (s.trailKing === p ? 2 : 0) + (s.crowKing === p ? 2 : 0);
const points = (s, p) => openPoints(s, p) + s.finds[p].filter(f => f.kind === 'landmark').length;
function check(s, ctx) {
  awards(s, ctx);
  const p = current(s);
  if (s.phase === 'play' && points(s, p) >= s.target) { s.phase = 'over'; s.winner = p; s.offer = null; sfx(s, 'win'); }
}

// ---------- starting ----------
function begin(s, ctx) {
  s.map = s.pids.length > 4 ? 'big' : 'small';
  const M = MAPS[s.map], G = geo(s), tiles = [];
  for (const [k, n] of Object.entries(M.res)) for (let i = 0; i < n; i++) tiles.push(k);
  while (tiles.length < G.hexes.length) tiles.push(null);
  for (let t = 0; t < 300; t++) {                      // shuffle until no two of the best numbers touch
    const nums = ctx.shuffle(M.nums);
    s.hexes = ctx.shuffle(tiles).map(res => ({ res, num: res ? nums.pop() : 0 }));
    if (!s.hexes.some((h, i) => [6, 8].includes(h.num) && G.hexes[i].next.some(j => [6, 8].includes(s.hexes[j].num)))) break;
  }
  s.docks = ctx.shuffle(KEYS.concat(Array(M.docks - 5).fill('any')));
  s.pids = ctx.shuffle(s.pids);
  Object.assign(s, { phase: 'place', stage: 'cabin', queue: s.pids.concat(s.pids.slice().reverse()), raccoon: s.hexes.findIndex(h => !h.res), nodes: {}, edges: {}, bank: {}, hands: {}, finds: {}, crows: {}, owe: {}, page: {}, draft: {}, offer: null,
    turn: 0, turnNo: 1, dice: null, shown: null, free: 0, played: false, trailKing: null, crowKing: null, winner: null, last: null, log: ['Place a cabin and a trail each, then once more in reverse order'] });
  KEYS.forEach(k => { s.bank[k] = M.bank; });
  s.pids.forEach(p => { s.hands[p] = empty(); s.finds[p] = []; s.crows[p] = 0; });
  const deck = [].concat(Array(14).fill('scarecrow'), Array(5).fill('landmark'), ...['shortcut', 'harvest', 'festival'].map(k => [k, k]));
  s.deck = ctx.shuffle(s.map === 'big' ? deck.concat(Array(6).fill('scarecrow'), 'shortcut', 'harvest', 'festival') : deck);
}
const placeSpots = (s) => (s.stage === 'cabin' ? geo(s).nodes.map((n, i) => i).filter(i => freeNode(s, i)) : geo(s).nodes[s.last].e.filter(e => !(e in s.edges)));
function place(s, ctx, i) {
  const p = s.queue[0];
  if (!placeSpots(s).includes(i)) return;
  s.aim = null;
  if (s.stage === 'cabin') {
    s.nodes[i] = { p, kind: 'cabin' }; s.last = i; s.stage = 'trail'; sfx(s, 'bet');
    if (built(s, p, 'cabin') === 2) { geo(s).nodes[i].h.forEach(h => { if (s.hexes[h].res) take(s, p, s.hexes[h].res, 1); }); log(s, `${ctx.name(p)} starts with ${goods(s.hands[p]) || 'nothing'}`); }
    return;
  }
  s.edges[i] = p; s.stage = 'cabin'; s.last = null; s.queue.shift(); sfx(s, 'step');
  if (!s.queue.length) startPlay(s, ctx);
}
function startPlay(s, ctx) { s.phase = 'play'; s.stage = 'roll'; s.turn = 0; log(s, `${ctx.name(current(s))} goes first`); }

// ---------- a turn ----------
function endTurn(s, ctx) { s.turn = (s.turn + 1) % s.pids.length; startTurn(s, ctx); }
function startTurn(s, ctx) { s.stage = 'roll'; s.turnNo++; s.aim = null; s.offer = null; s.free = 0; s.played = false; s.owe = {}; s.page = {}; s.draft = {}; s.pids.forEach(p => s.finds[p].forEach(f => { f.fresh = false; })); check(s, ctx); }
function roll(s, ctx, r) {
  const d = r.v, n = d[0] + d[1], p = current(s);
  s.dice = d; if (r.thrown) fx(s, ctx, p, { k: 'dice', v: d }); log(s, `🎲 ${ctx.name(p)} rolled ${n}`);
  if (n === 7 && s.turnNo <= 2 * s.pids.length && rule(s, 'early') === 'again') { log(s, 'A 7 this early doesn’t count: roll again'); s.dice = null; return; }
  if (n === 7) {
    s.owe = {}; s.pids.forEach(q => { const c = count(s.hands[q]); if (rule(s, 'limit') && c > rule(s, 'limit')) s.owe[q] = Math.floor(c / 2); });
    s.stage = Object.keys(s.owe).length ? 'drop' : 'raccoon';
    return;
  }
  const want = {}; KEYS.forEach(k => { want[k] = {}; });
  s.hexes.forEach((h, i) => { if (h.num === n && i !== s.raccoon) geo(s).hexes[i].n.forEach(c => { const b = s.nodes[c]; if (b && s.pids.includes(b.p)) want[h.res][b.p] = (want[h.res][b.p] || 0) + (b.kind === 'town' ? 2 : 1); }); });
  const got = {};
  for (const k of KEYS) {
    const who = Object.keys(want[k]), sum = who.reduce((a, q) => a + want[k][q], 0);
    if (sum > s.bank[k] && who.length > 1) { log(s, `Not enough ${RES[k].icon} left for everyone, so nobody gets any`); continue; }
    who.forEach(q => { const t = take(s, q, k, want[k][q]); if (t) (got[q] = got[q] || empty())[k] = t; });
  }
  s.pids.filter(q => got[q]).forEach(q => log(s, `${ctx.name(q)} gets ${goods(got[q])}`));
  s.stage = 'main';
}
function drop(s, p, k) {
  if (!s.owe[p] || !s.hands[p][k]) return;
  pay(s, p, { [k]: 1 });
  if (--s.owe[p] <= 0) delete s.owe[p];
  if (!Object.keys(s.owe).length) s.stage = 'raccoon';
}
const victims = (s) => [...new Set(geo(s).hexes[s.raccoon].n.map(n => s.nodes[n] && s.nodes[n].p))].filter(p => p && p !== current(s) && s.pids.includes(p) && count(s.hands[p]));
// where the raccoon may go; with the kind house rule not next to low scorers, unless that leaves nowhere
function raccoonSpots(s) {
  const all = s.hexes.map((h, i) => i).filter(i => i !== s.raccoon); if (rule(s, 'kind') !== 'kind') return all;
  const ok = all.filter(i => !geo(s).hexes[i].n.some(n => s.nodes[n] && s.pids.includes(s.nodes[n].p) && s.nodes[n].p !== current(s) && openPoints(s, s.nodes[n].p) <= 2));
  return ok.length ? ok : all;
}
const afterRaccoon = (s) => { s.stage = s.dice && !s.early ? 'main' : 'roll'; s.early = false; };
function moveRaccoon(s, ctx, i) {
  if (!s.hexes[i] || i === s.raccoon) return 'Move it to a different hex';
  if (!raccoonSpots(s).includes(i)) return 'House rule: leave players with 2 points or fewer alone';
  s.raccoon = i; s.aim = null; sfx(s, 'capture');
  const v = victims(s);
  if (!v.length) afterRaccoon(s); else if (v.length === 1) steal(s, ctx, v[0]); else s.stage = 'steal';
}
function steal(s, ctx, from) {
  if (!victims(s).includes(from)) return;
  const k = ctx.pick(KEYS.flatMap(x => Array(s.hands[from][x]).fill(x))), p = current(s);
  s.hands[from][k]--; s.hands[p][k]++;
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
  if (what === 'trail') s.edges[i] = p; else s.nodes[i] = { p, kind: what };
  sfx(s, what === 'trail' ? 'step' : 'bet'); log(s, `${ctx.name(p)} built a ${what}`);
  if (s.free && !trailSpots(s, p).length) s.free = 0;
  if (!s.free) delete s.page[p];
  check(s, ctx);
}
function useFind(s, ctx, kind, m) {
  const p = current(s), f = s.finds[p].find(x => x.kind === kind && !x.fresh);
  if (!f || kind === 'landmark') return;
  if (s.played) return 'One lucky find per turn';
  if (s.stage !== 'main' && !(s.stage === 'roll' && kind === 'scarecrow')) return 'Roll first';
  if (kind === 'shortcut' && !trailSpots(s, p).length) return 'No room for a trail';
  if (kind === 'festival' && !RES[m.res]) return;
  if (kind === 'harvest' && !(RES[m.res] && RES[m.res2])) return;
  s.finds[p].splice(s.finds[p].indexOf(f), 1); s.played = true; s.offer = null; delete s.page[p];
  log(s, `${FINDS[kind].icon} ${ctx.name(p)} used ${FINDS[kind].name}`);
  if (kind === 'scarecrow') { s.crows[p]++; s.early = s.stage === 'roll'; s.stage = 'raccoon'; check(s, ctx); }
  if (kind === 'shortcut') { s.free = Math.min(2, LIMIT.trail - built(s, p, 'trail')); if (s.free) s.page[p] = 'trail'; }
  if (kind === 'harvest') { take(s, p, m.res, 1); take(s, p, m.res2, 1); }
  if (kind === 'festival') { let n = 0; s.pids.forEach(q => { if (q !== p) { n += s.hands[q][m.res]; s.hands[p][m.res] += s.hands[q][m.res]; s.hands[q][m.res] = 0; } }); log(s, `…and collected ${n} ${RES[m.res].icon}`); }
}
// do something sensible for whoever is holding things up
function auto(s, ctx) {
  const p = current(s);
  if (s.phase === 'place') return place(s, ctx, ctx.pick(placeSpots(s)));
  if (s.stage === 'roll') return roll(s, ctx, D.read(s, current(s), {}, 2, ctx));
  if (s.stage === 'drop') { for (const q of Object.keys(s.owe)) while (s.owe[q]) drop(s, q, ctx.pick(KEYS.filter(k => s.hands[q][k]))); return; }
  if (s.stage === 'raccoon') return moveRaccoon(s, ctx, ctx.pick(raccoonSpots(s)));
  if (s.stage === 'steal') return steal(s, ctx, ctx.pick(victims(s)));
  log(s, `${ctx.name(p)}’s turn was ended`); endTurn(s, ctx);
}

// ---------- aiming: a tap on the map only marks a spot; a button then confirms it ----------
function aimSpots(s, p) {
  if (s.phase === 'place') return placeSpots(s);
  if (s.stage === 'raccoon') return raccoonSpots(s);
  const what = s.free ? 'trail' : s.page[p];
  return s.stage === 'main' && ['trail', 'cabin', 'town'].includes(what) ? spotsFor(s, p, what) : [];
}
const aimed = (s, p) => (s.aim != null && aimSpots(s, p).includes(s.aim) ? s.aim : null);

// ---------- screens ----------
function mapView(s, ctx, spots) {
  const G = geo(s), out = { t: 'hexes', w: Math.max(...MAPS[s.map].rows) * Math.sqrt(3) + 1.5, h: (MAPS[s.map].rows.length - 1) * 1.5 + 3.5 };
  out.tiles = G.hexes.map((h, i) => ({ x: h.x, y: h.y, c: s.hexes[i].res ? RES[s.hexes[i].res].color : '#d9c08c', icon: s.hexes[i].res ? RES[s.hexes[i].res].icon : '🏜️', num: s.hexes[i].num, raccoon: i === s.raccoon, off: !!spots && spots.kind === 'hex' && i === s.raccoon, sel: !!spots && spots.kind === 'hex' && spots.sel === i, lit: !!s.dice && s.stage === 'main' && s.hexes[i].num === s.dice[0] + s.dice[1], act: spots && spots.kind === 'hex' && i !== s.raccoon ? { type: 'aim', i } : null }));
  out.docks = G.docks.map((e, i) => { const a = G.nodes[G.edges[e].a], b = G.nodes[G.edges[e].b], x = (a.x + b.x) / 2, y = (a.y + b.y) / 2, h = G.hexes[G.edges[e].h[0]]; return { a: [a.x, a.y], b: [b.x, b.y], x: x + (x - h.x) * 0.55, y: y + (y - h.y) * 0.55, text: s.docks[i] === 'any' ? '3:1' : '2:1', icon: s.docks[i] === 'any' ? '⛵' : RES[s.docks[i]].icon }; });
  const line = (e) => [G.nodes[G.edges[e].a].x, G.nodes[G.edges[e].a].y, G.nodes[G.edges[e].b].x, G.nodes[G.edges[e].b].y];
  out.trails = Object.entries(s.edges).map(([e, p]) => ({ l: line(e), c: ctx.color(p) }));
  out.homes = Object.entries(s.nodes).map(([n, b]) => ({ x: G.nodes[n].x, y: G.nodes[n].y, c: ctx.color(b.p), town: b.kind === 'town' }));
  out.spots = !spots || spots.kind === 'hex' ? [] : spots.list.map(i => Object.assign({ act: { type: 'aim', i }, sel: spots.sel === i }, spots.kind === 'edge' ? { l: line(i) } : { x: G.nodes[i].x, y: G.nodes[i].y }));
  return out;
}
const standings = (s, ctx) => ({ t: 'list', title: `First to ${s.target}`, items: s.pids.map(p => ({ text: ctx.name(p), color: ctx.color(p), cls: s.phase !== 'over' && p === current(s) ? 'hl' : '', right: s.phase === 'over' ? points(s, p) : openPoints(s, p),
  sub: `🃏 ${count(s.hands[p])}${s.finds[p].length ? ` · 🎁 ${s.finds[p].length}` : ''} · 🥾 ${longest(s, p)}${s.trailKing === p ? ' 👑' : ''}${s.crows[p] ? ` · 🧟 ${s.crows[p]}${s.crowKing === p ? ' 👑' : ''}` : ''}` })) });
function doing(s, ctx) {
  const n = ctx.name(current(s));
  if (s.phase === 'place') return `${n} is placing a ${s.stage}`;
  if (s.stage === 'drop') return `Too many cards! Dropping half: ${Object.keys(s.owe).map(p => ctx.name(p)).join(', ')}`;
  return { roll: `${n} is about to roll`, raccoon: `🦝 ${n} is moving the raccoon`, steal: `🦝 ${n} is choosing who to rob`, main: `${n} is trading and building` }[s.stage];
}
const offerText = (o) => `${goods(o.give)}  →  ${goods(o.get)}`;
const costs = { t: 'list', title: 'What things cost', items: Object.keys(COST).map(k => ({ text: THING[k], right: Object.entries(COST[k]).map(([r, n]) => RES[r].icon.repeat(n)).join('') })) };
const TARGETS = [8, 10, 12];

module.exports = {
  id: 'settle', mood: 'table', name: 'Settle Down', tagline: 'Like Catan: trade, build, blame the raccoon', min: 2, max: 6, time: '60–90 min', wide: true,
  about: 'Settle a wild valley together, sort of. Gather goods, haggle with your neighbours, build trails, cabins and towns, and keep the raccoon on someone else’s doorstep.',
  okState: (s) => s.v === 2,

  create(pids) { return { v: 2, pids, phase: 'setup', real: true, got: null, target: 10, log: [] }; },

  remove(s, pid, ctx) {
    const at = s.pids.indexOf(pid), was = s.phase === 'place' || s.phase === 'play' ? current(s) : null;
    s.pids = s.pids.filter(p => p !== pid);
    if (!was) return;
    KEYS.forEach(k => { s.bank[k] += s.hands[pid][k]; s.hands[pid][k] = 0; });
    delete s.owe[pid];
    if (s.pids.length < 2) { s.phase = 'over'; s.winner = s.pids[0] || null; return; }
    s.offer = null;                                    // what they built stays on the map
    if (s.phase === 'place') { s.queue = s.queue.filter(p => p !== pid); if (was === pid) { s.stage = 'cabin'; s.last = null; } if (!s.queue.length) startPlay(s, ctx); return; }
    if (was === pid) { s.turn = at % s.pids.length; startTurn(s, ctx); return; }
    if (at < s.turn) s.turn--;
    if (s.stage === 'drop' && !Object.keys(s.owe).length) s.stage = 'raccoon';
    if (s.stage === 'steal' && !victims(s).length) afterRaccoon(s);
    awards(s, ctx);
  },

  action(s, pid, m, ctx) {
    const host = ctx.isHost(pid);
    if (s.phase === 'setup' || s.phase === 'over') {
      if (!host) return;
      if (s.phase === 'setup' && D.set(s, m)) return;
      if (m.type === 'target' && s.phase === 'setup' && TARGETS.includes(m.v)) s.target = m.v;
      if (m.type === 'begin') { if (s.pids.length < 2) return 'Settle Down needs at least 2 players'; begin(s, ctx); }
      return;
    }
    if (m.type === 'auto') { if (host && m.who === current(s) && m.stage === s.stage) auto(s, ctx); return; }
    if (pid === 'tv' || !s.pids.includes(pid)) return;
    const mine = pid === current(s), i = Number(m.i);
    if (m.type === 'aim') { if (mine) s.aim = m.i != null && aimSpots(s, pid).includes(i) && s.aim !== i ? i : null; return; }
    if (s.phase === 'place') { if (m.type === 'place') return mine ? place(s, ctx, i) : `Wait, it’s ${ctx.name(current(s))}’s turn`; return; }
    if (m.type === 'drop' && s.stage === 'drop' && RES[m.res]) return drop(s, pid, m.res);
    if (m.type === 'answer' && s.offer && !mine) {
      if (m.yes && !can(s.hands[pid], s.offer.get)) return 'You don’t have those goods';
      s.offer.said[pid] = !!m.yes; return;
    }
    if (!mine) return;
    if (m.type === 'unroll') return D.clear(s);
    if (m.type === 'roll' && s.stage === 'roll') { const r = D.read(s, pid, m, 2, ctx); return r ? roll(s, ctx, r) : undefined; }
    if (m.type === 'raccoon' && s.stage === 'raccoon') return moveRaccoon(s, ctx, i);
    if (m.type === 'steal' && s.stage === 'steal') return steal(s, ctx, m.p);
    if (m.type === 'page') { if (['', 'trail', 'cabin', 'town', 'trade', 'bank', 'finds', 'harvest', 'festival'].includes(m.id)) { s.page[pid] = m.id; s.aim = null; if (m.id === 'trade') s.draft[pid] = { give: empty(), get: empty() }; if (m.id === 'bank' || m.id === 'harvest') s.draft[pid] = {}; } return; }
    if (m.type === 'find' && Object.prototype.hasOwnProperty.call(FINDS, m.kind)) return useFind(s, ctx, m.kind, m);
    if (s.stage !== 'main') return;
    if (m.type === 'build') return build(s, ctx, m.what, i);
    if (m.type === 'stopfree') { s.free = 0; s.aim = null; delete s.page[pid]; return; }
    if (m.type === 'buyfind') {
      if (!s.deck.length) return 'No lucky finds left';
      if (!can(s.hands[pid], COST.find)) return 'You can’t afford that';
      pay(s, pid, COST.find); const kind = s.deck.pop(); s.finds[pid].push({ kind, fresh: true }); fx(s, ctx, pid, { k: 'card', face: { icon: FINDS[kind].icon, name: FINDS[kind].name, text: FINDS[kind].text } }); log(s, `${ctx.name(pid)} bought a lucky find`); s.page[pid] = 'finds'; return check(s, ctx);
    }
    const d = s.draft[pid];
    if (m.type === 'want' && d && RES[m.res]) { d.want = m.res; return; }
    if (m.type === 'bank' && RES[m.give] && RES[m.get] && m.give !== m.get) {
      const n = rate(s, pid, m.give);
      if (s.hands[pid][m.give] < n) return `You need ${n} ${RES[m.give].icon}`;
      if (!s.bank[m.get]) return `The bank is out of ${RES[m.get].icon}`;
      pay(s, pid, { [m.give]: n }); take(s, pid, m.get, 1); log(s, `${ctx.name(pid)} swapped ${n} ${RES[m.give].icon} for 1 ${RES[m.get].icon}`); return;
    }
    if (m.type === 'adj' && d && d.give && ['give', 'get'].includes(m.side) && RES[m.res]) {
      const max = m.side === 'give' ? s.hands[pid][m.res] : 9;
      d[m.side][m.res] = d[m.side][m.res] >= max ? 0 : d[m.side][m.res] + 1;
      if (d[m.side][m.res]) d[m.side === 'give' ? 'get' : 'give'][m.res] = 0;
      return;
    }
    if (m.type === 'offer' && d && d.give) {
      if (!count(d.give) || !count(d.get)) return 'Choose something to give and something to get';
      if (!can(s.hands[pid], d.give)) return 'You don’t have those goods';
      s.offer = { give: Object.assign({}, d.give), get: Object.assign({}, d.get), said: {} }; s.page[pid] = ''; return;
    }
    if (m.type === 'cancel') { s.offer = null; return; }
    if (m.type === 'deal' && s.offer && s.offer.said[m.p] && s.pids.includes(m.p)) {
      const o = s.offer;
      if (!can(s.hands[pid], o.give) || !can(s.hands[m.p], o.get)) { delete o.said[m.p]; return 'They no longer have those goods'; }
      KEYS.forEach(k => { s.hands[pid][k] += o.get[k] - o.give[k]; s.hands[m.p][k] += o.give[k] - o.get[k]; });
      log(s, `🤝 ${ctx.name(pid)} and ${ctx.name(m.p)}: ${offerText(o)}`); s.offer = null; sfx(s, 'bet'); return;
    }
    if (m.type === 'end') { if (s.free) s.free = 0; endTurn(s, ctx); }
  },

  tv(s, ctx) {
    const title = 'Settle Down';
    if (s.phase === 'setup') {
      return { title, components: [
        { t: 'big', label: title, text: '🏡 A nice quiet valley', sub: 'Hexes make goods when their number is rolled. Build next to them, trade with your neighbours, and score with cabins (1) and towns (2). Roll a 7 and the raccoon comes out.' },
        { t: 'card', children: [{ t: 'seg', label: 'Play to', items: TARGETS.map(v => ({ label: `${v} points`, sub: { 8: 'shorter', 10: 'classic', 12: 'longer' }[v], selected: s.target === v, act: { type: 'target', v } })) }, D.setting(s)] },
        { t: 'buttons', items: [{ label: 'Draw the map', cls: 'primary', act: { type: 'begin' } }] }, costs,
      ] };
    }
    const p = current(s), over = s.phase === 'over';
    const side = [
      over ? { t: 'big', label: 'Game over', text: s.winner ? `🏆 ${ctx.name(s.winner)}` : 'Game over', sub: s.winner ? `${points(s, s.winner)} points` : '', color: ctx.color(s.winner) }
        : { t: 'big', label: s.phase === 'place' ? 'Settling in' : `Turn ${s.turnNo}`, text: ctx.name(p), sub: doing(s, ctx), color: ctx.color(p) },
      !over && s.dice ? { t: 'dice', values: s.dice } : null,
      s.offer ? { t: 'card', color: '#ffd54f', children: [{ t: 'h', text: `🤝 ${ctx.name(p)} offers`, sub: offerText(s.offer) }, { t: 'players', items: s.pids.filter(q => q !== p).map(q => ({ name: ctx.name(q), color: ctx.color(q), badge: q in s.offer.said ? (s.offer.said[q] ? '👍' : '👎') : '…' })) }] } : null,
      standings(s, ctx), { t: 'list', title: 'Latest', items: s.log.slice(0, 5).map(text => ({ text })) },
      { t: 'buttons', small: true, items: over ? [{ label: 'New map', cls: 'primary', act: { type: 'begin' } }] : [{ label: s.stage === 'main' ? `End ${ctx.name(p)}’s turn` : `Do it for ${ctx.name(p)}`, cls: 'ghost', act: { type: 'auto', who: p, stage: s.stage }, confirm: `Step in for ${ctx.name(p)}?` }] },
    ];
    return { title, components: [{ t: 'row', cls: 'hexrow', children: [[mapView(s, ctx)], side] }] };
  },

  phone(s, pid, ctx) {
    const title = 'Settle Down', host = ctx.isHost(pid), begin = (label) => (host ? { t: 'buttons', items: [{ label, cls: 'primary', act: { type: 'begin' } }] } : null);
    if (s.phase === 'setup') return { title, components: [{ t: 'big', text: '🏡 Settle Down', sub: `First to ${s.target} points` }, host ? D.setting(s) : null, begin('Draw the map'), costs].filter(Boolean) };
    if (s.phase === 'over') return { title: 'Game over', components: [{ t: 'big', label: 'Game over', text: s.winner === pid ? 'You win! 🏆' : s.winner ? `${ctx.name(s.winner)} wins` : 'Game over' }, standings(s, ctx), begin('New map')] };
    const mine = pid === current(s), h = s.hands[pid], page = s.page[pid] || '', c = [];
    const go = (label, id, more) => Object.assign({ label, act: { type: 'page', id } }, more), back = { t: 'buttons', small: true, items: [go('‹ Back', '', { cls: 'ghost' })] };
    const res = (title2, act, more) => ({ t: 'choice', cols: 5, cls: 'res', title: title2, items: KEYS.map(k => Object.assign({ label: RES[k].icon, act: act(k) }, more ? more(k) : {})) });
    // the confirm bar under a map: only there once a spot is marked
    const at = aimed(s, pid), sure = (label, act) => (at === null ? null : { t: 'buttons', items: [{ label, cls: 'primary', act: Object.assign({ i: at }, act) }, { label: 'Pick another spot', act: { type: 'aim' } }] });
    const hand = { t: 'goods', title: `Your goods (${count(h)})`, items: KEYS.map(k => ({ icon: RES[k].icon, name: RES[k].name, n: h[k], c: RES[k].color })) };
    if (s.phase === 'place') {
      if (!mine) return { title, components: [{ t: 'big', text: `${ctx.name(current(s))} is placing`, sub: `You’re up in ${s.queue.indexOf(pid) < 0 ? 'a moment, once everyone has settled' : `${s.queue.indexOf(pid)} turn${s.queue.indexOf(pid) === 1 ? '' : 's'}`}. Look at the TV for good spots.` }, count(h) ? hand : null] };
      return { title: 'Your turn', components: [{ t: 'h', text: s.stage === 'cabin' ? '🏡 Tap a corner for your cabin' : '🥾 Now a trail leading out of it', sub: s.stage === 'cabin' ? 'Aim for red numbers (6 and 8) and a mix of goods.' + (built(s, pid, 'cabin') ? ' This one gives you your starting goods.' : '') : '' }, mapView(s, ctx, { kind: s.stage === 'cabin' ? 'node' : 'edge', list: placeSpots(s), sel: at }), sure(`✓ Place ${s.stage} here`, { type: 'place' })] };
    }
    if (s.stage === 'drop' && s.owe[pid]) return { title: 'Your turn', components: [{ t: 'big', text: `🦝 Drop ${s.owe[pid]}`, sub: 'A 7 was rolled and you have more than ' + rule(s, 'limit') + ' cards. Tap what to give up.' }, res('', k => ({ type: 'drop', res: k }), k => ({ sub: String(h[k]), disabled: !h[k] }))] };
    if (!mine) {
      c.push({ t: 'big', cls: 'wait', text: `${ctx.name(current(s))}’s turn`, sub: doing(s, ctx) });
      if (s.offer) c.push({ t: 'card', color: '#ffd54f', children: [{ t: 'h', text: `🤝 ${ctx.name(current(s))} offers you ${goods(s.offer.give)}`, sub: `for your ${goods(s.offer.get)}` }, { t: 'choice', cols: 2, items: [{ label: '👍 Deal', selected: s.offer.said[pid] === true, disabled: !can(h, s.offer.get), act: { type: 'answer', yes: true } }, { label: '👎 No', selected: s.offer.said[pid] === false, act: { type: 'answer', yes: false } }] }] });
      return { title, components: c.concat(hand, standings(s, ctx), costs) };
    }
    const T = 'Your turn';
    if (s.stage === 'raccoon') return { title: T, components: [{ t: 'h', text: '🦝 Move it to a different hex', sub: 'It can’t stay where it is (the grey one). It stops its new hex, and you steal from a neighbour there.' }, mapView(s, ctx, { kind: 'hex', sel: at }), sure('✓ Move the raccoon here', { type: 'raccoon' })] };
    if (s.stage === 'steal') return { title: T, components: [{ t: 'choice', title: '🦝 Take a card from', items: victims(s).map(p => ({ label: ctx.name(p), sub: `${count(s.hands[p])} cards`, color: ctx.color(p), act: { type: 'steal', p } })) }] };
    if (s.free || (['trail', 'cabin', 'town'].includes(page) && s.stage === 'main')) {
      const what = s.free ? 'trail' : page;
      return { title: T, components: [{ t: 'h', text: `${THING[what]}: tap a glowing spot`, sub: s.free ? `${s.free} free` : '' }, mapView(s, ctx, { kind: what === 'trail' ? 'edge' : 'node', list: spotsFor(s, pid, what), sel: at }), sure(`✓ Build ${what} here`, { type: 'build', what }), s.free ? { t: 'buttons', small: true, items: [{ label: 'Skip the free trails', cls: 'ghost', act: { type: 'stopfree' } }] } : back] };
    }
    const crow = s.finds[pid].some(f => f.kind === 'scarecrow' && !f.fresh) && !s.played;
    if (page === 'finds') {
      return { title: T, components: [{ t: 'h', text: '🎁 Your lucky finds', sub: s.played ? 'You’ve used one this turn.' : 'One per turn, and not on the turn you buy it.' },
        { t: 'choice', cols: 1, items: s.finds[pid].map(f => ({ label: `${FINDS[f.kind].icon} ${FINDS[f.kind].name}`, sub: FINDS[f.kind].text + (f.fresh && f.kind !== 'landmark' ? ' (next turn)' : ''), disabled: f.kind === 'landmark' || f.fresh || s.played || (s.stage === 'roll' && f.kind !== 'scarecrow'), act: ['harvest', 'festival'].includes(f.kind) ? { type: 'page', id: f.kind } : { type: 'find', kind: f.kind } })) }, back] };
    }
    if (page === 'festival') return { title: T, components: [res('🎪 Everyone hands you all their…', k => ({ type: 'find', kind: 'festival', res: k })), back] };
    if (page === 'harvest') { const w = (s.draft[pid] || {}).want; return { title: T, components: [res(w ? `🧺 ${RES[w].icon} and…` : '🧺 Take one good, then another', k => (w ? { type: 'find', kind: 'harvest', res: w, res2: k } : { type: 'want', res: k })), back] }; }
    if (s.stage === 'roll') return { title: T, components: [{ t: 'big', cls: 'go', text: 'Your turn!', color: ctx.color(pid) }, ...D.ask(s, pid, 2), crow ? { t: 'buttons', items: [go('🧟 Use a scarecrow first', 'finds')] } : null, hand, costs] };
    if (page === 'trade') {
      const d = s.draft[pid];
      return { title: T, components: [{ t: 'h', text: '🤝 Make an offer', sub: 'Tap to add one. It goes to everyone; you pick who to deal with.' },
        res('You give', k => ({ type: 'adj', side: 'give', res: k }), k => ({ sub: `${d.give[k]}/${h[k]}`, selected: d.give[k] > 0, disabled: !h[k] })),
        res('You get', k => ({ type: 'adj', side: 'get', res: k }), k => ({ sub: String(d.get[k]), selected: d.get[k] > 0 })),
        { t: 'buttons', items: [{ label: count(d.give) && count(d.get) ? `Offer ${offerText(d)}` : 'Offer', cls: 'primary', disabled: !count(d.give) || !count(d.get), act: { type: 'offer' } }] }, back] };
    }
    if (page === 'bank') {
      const w = (s.draft[pid] || {}).want;
      return { title: T, components: [res('🏦 Which good do you need?', k => ({ type: 'want', res: k }), k => ({ selected: w === k, disabled: !s.bank[k] })),
        w ? res(`Swap for ${RES[w].icon}`, k => ({ type: 'bank', give: k, get: w }), k => ({ sub: `${rate(s, pid, k)}:1`, disabled: k === w || h[k] < rate(s, pid, k) })) : null, hand, back] };
    }
    const row = (what) => { const left = LIMIT[what] - built(s, pid, what), ok = can(h, COST[what]), room = left > 0 && spotsFor(s, pid, what).length > 0; return go(THING[what], what, { sub: !left ? 'none left' : !room ? 'nowhere to build' : Object.entries(COST[what]).map(([r, n]) => RES[r].icon.repeat(n)).join(''), disabled: !ok || !room, cls: ok && room ? 'ready' : '' }); };
    c.push({ t: 'p', cls: 'muted', text: `You rolled ${s.dice ? s.dice[0] + s.dice[1] : ''} · ${points(s, pid)} of ${s.target} points` }, hand);
    if (s.offer) {
      const yes = s.pids.filter(q => s.offer.said[q]);
      c.push({ t: 'card', color: '#ffd54f', children: [{ t: 'h', text: `Your offer: ${offerText(s.offer)}`, sub: yes.length ? 'Tap who to deal with' : 'Waiting for answers…' }, yes.length ? { t: 'choice', items: yes.map(p => ({ label: ctx.name(p), color: ctx.color(p), act: { type: 'deal', p } })) } : null, { t: 'buttons', small: true, items: [{ label: 'Withdraw', cls: 'ghost', act: { type: 'cancel' } }] }] });
    }
    c.push({ t: 'choice', cols: 2, title: 'Build', items: [row('trail'), row('cabin'), row('town'), { label: THING.find, sub: '🐑🌾🪨', disabled: !can(h, COST.find) || !s.deck.length, act: { type: 'buyfind' } }] },
      { t: 'choice', cols: s.finds[pid].length ? 3 : 2, title: 'Trade', items: [go('🤝 Players', 'trade', { disabled: !count(h) }), go('🏦 Bank', 'bank', { disabled: !KEYS.some(k => h[k] >= rate(s, pid, k)) })].concat(s.finds[pid].length ? [go(`🎁 Finds (${s.finds[pid].length})`, 'finds')] : []) },
      { t: 'buttons', items: [{ label: 'End turn', cls: 'primary', act: { type: 'end' } }] });
    return { title: T, components: c };
  },
};
module.exports.test = { geo };
