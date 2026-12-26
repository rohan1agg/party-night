// Mahjong for four: draw a tile, throw one away, and be first to four sets and a pair. Hands are on the phones, the
// table is on the TV, and the computer takes the empty seats. Simple Hong Kong-style scoring.
// A tile is a number: 0–8 characters, 9–17 dots, 18–26 bamboo, 27–30 the winds (E S W N), 31–33 the dragons.
const C = require('./cardkit');
const rule = require('../variants').of('mahjong');
const SUIT = ['characters', 'dots', 'bamboo'], WIND = ['East', 'South', 'West', 'North'], DRAGON = ['Red', 'Green', 'White'];
const BOTS = ['Pickle', 'Biscuit', 'Turnip', 'Crumpet'], GREY = ['#9aa7b8', '#c9a06a', '#b79ad6', '#8fb8a8'];
const ASK_MS = 20000, LOOK_MS = 1300, BOT_MS = 1100, DONE_MS = 30000;
const WORTH = [1, 2, 4, 8, 16, 24, 32, 48, 64, 96, 128], MOST = 13;

const name = (t) => (t < 27 ? `${t % 9 + 1} of ${SUIT[Math.floor(t / 9)]}` : t < 31 ? `${WIND[t - 27]} wind` : `${DRAGON[t - 31]} dragon`);
const honour = (t) => t >= 27, count = (l) => { const c = Array(34).fill(0); l.forEach(t => { c[t]++; }); return c; };
const up = (t) => t < 27 && t % 9 <= 6;                // a run can start here
const order = (l) => l.sort((a, b) => a - b);
const without = (l, ...out) => { l = l.slice(); for (const t of out) l.splice(l.indexOf(t), 1); return l; };

// ---------- what a hand is worth ----------
// every way to split these tiles into `sets` sets and one pair
function splits(c, sets) {
  const out = [];
  const go = (i, left, got, pair) => {
    while (i < 34 && !c[i]) i++;
    if (i === 34) { if (!left && pair >= 0) out.push({ pair, sets: got }); return; }
    if (c[i] >= 3 && left) { c[i] -= 3; go(i, left - 1, got.concat({ kind: 'pung', t: i }), pair); c[i] += 3; }
    if (up(i) && c[i + 1] && c[i + 2] && left) { c[i]--; c[i + 1]--; c[i + 2]--; go(i, left - 1, got.concat({ kind: 'chow', t: i }), pair); c[i]++; c[i + 1]++; c[i + 2]++; }
    if (c[i] >= 2 && pair < 0) { c[i] -= 2; go(i, left, got, i); c[i] += 2; }
  };
  go(0, sets, [], -1); return out;
}
const tilesOf = (m) => (m.kind === 'chow' ? [m.t, m.t + 1, m.t + 2] : Array(m.kind === 'kong' ? 4 : 3).fill(m.t));
// → { faan, why: [[what, how many]] }, or null if it isn't a winning hand. seat and round are winds, 0–3
function value(hand, melds, { self, seat, round }) {
  const c = count(hand), all = hand.concat(...melds.map(tilesOf)), suits = new Set(all.filter(t => !honour(t)).map(t => Math.floor(t / 9))), found = [];
  const flush = () => (!suits.size ? [['Only winds and dragons', 10]] : suits.size > 1 ? [] : all.some(honour) ? [['One suit, plus winds or dragons', 3]] : [['All one suit', 7]]);
  const pairs = () => order(hand.slice()).reduce((l, t, i) => (i % 2 ? l[l.length - 1].push(t) : l.push([t]), l), []);
  const add = (why, groups) => found.push({ faan: Math.min(MOST, why.reduce((a, [, n]) => a + n, 0)), why, groups });
  if (!melds.length && hand.length === 14) {
    if (c.filter(n => n === 2).length === 7) add([['Seven pairs', 4], ...flush(), ...(self ? [['Drew it yourself', 1]] : [])], pairs());
    if (c.every((n, t) => (t < 27 && t % 9 > 0 && t % 9 < 8 ? !n : n >= 1))) add([['Thirteen orphans', 13]], [order(hand.slice())]);
  }
  if (hand.length === 14 - 3 * melds.length) for (const x of splits(c, 4 - melds.length)) {
    const sets = x.sets.concat(melds), same = sets.filter(m => m.kind !== 'chow'), dragons = same.filter(m => m.t >= 31).length, why = [...flush()];
    if (same.length === 4 && suits.size) why.push(['No runs, all threes', 3]);
    if (!same.length) why.push(['All runs', 1]);
    if (dragons === 3) why.push(['All three dragons', 8]); else { if (dragons === 2 && x.pair >= 31) why.push(['Two dragons and a pair of the third', 3]); if (dragons) why.push([dragons === 1 ? 'Three dragons alike' : 'Two sets of dragons', dragons]); }
    if (same.some(m => m.t === 27 + seat)) why.push(['Your own wind', 1]);
    if (same.some(m => m.t === 27 + round)) why.push(['The wind of the round', 1]);
    if (self) why.push(['Drew it yourself', 1]);
    if (melds.every(m => m.hidden)) why.push(['Took nothing to build it', 1]);
    add(why, sets.map(tilesOf).concat([[x.pair, x.pair]]));
  }
  return found.sort((a, b) => b.faan - a.faan)[0] || null;
}
// how many tiles away from being one short of winning: 0 means waiting for the last one
function away(hand, melds) {
  const c = count(hand), base = melds; let best = 8;
  const go = (i, sets, parts, pair) => {
    while (i < 34 && !c[i]) i++;
    const p = Math.min(parts, 4 - sets); best = Math.min(best, 8 - 2 * sets - p - pair); if (i === 34 || sets > 4) return;
    if (c[i] >= 3 && sets < 4) { c[i] -= 3; go(i, sets + 1, parts, pair); c[i] += 3; }
    if (up(i) && c[i + 1] && c[i + 2] && sets < 4) { c[i]--; c[i + 1]--; c[i + 2]--; go(i, sets + 1, parts, pair); c[i]++; c[i + 1]++; c[i + 2]++; }
    if (c[i] >= 2) { c[i] -= 2; if (!pair) go(i, sets, parts, 1); if (sets + parts < 4) go(i, sets, parts + 1, pair); c[i] += 2; }
    if (sets + parts < 4 && i < 27) for (const d of [1, 2]) if (i % 9 + d < 9 && c[i + d]) { c[i]--; c[i + d]--; go(i, sets, parts + 1, pair); c[i]++; c[i + d]++; }
    const n = c[i]; c[i] = 0; go(i + 1, sets, parts, pair); c[i] = n;
  };
  go(0, base, 0, 0); if (!base) best = Math.min(best, 6 - c.filter(n => n >= 2).length);
  return best;
}

// ---------- the table ----------
const isBot = (id) => /^cpu\d$/.test(id), who = (s, ctx, id) => (isBot(id) ? BOTS[id[3]] : ctx.name(id)), colour = (ctx, id) => (isBot(id) ? GREY[id[3]] : ctx.color(id));
const cur = (s) => s.seats[s.turn], seatWind = (s, id) => (s.seats.indexOf(id) - s.dealer + 4) % 4, roundWind = (s) => Math.floor(s.moves / 4) % 4;
const least = (s) => Number(rule(s, 'least')) || 0;
const winWith = (s, id, hand, self) => { const v = value(hand, s.melds[id], { self, seat: seatWind(s, id), round: roundWind(s) }); return v && v.faan >= least(s) ? v : null; };
const waits = (s, id, hand) => [...Array(34).keys()].filter(t => winWith(s, id, hand.concat(t), false) || winWith(s, id, hand.concat(t), true));

function begin(s, ctx) {
  const all = s.pids.slice(0, 4); for (let i = 0; all.length < 4; i++) all.push('cpu' + i);
  s.seats = ctx.shuffle(all); s.points = Object.fromEntries(s.seats.map(p => [p, 0])); s.dealer = 0; s.moves = 0; s.hand = 0; s.log = []; s.phase = 'play'; deal(s, ctx);
}
function deal(s, ctx) {
  s.hand++; s.wall = ctx.shuffle([...Array(136).keys()].map(i => i >> 2)); s.hands = {}; s.melds = {}; s.river = {}; s.sel = {}; s.last = null; s.end = null; s.asked = {}; s.said = {};
  s.seats.forEach(p => { s.hands[p] = order(s.wall.splice(0, 13)); s.melds[p] = []; s.river[p] = []; });
  s.turn = s.dealer; C.log(s, `Hand ${s.hand}: ${who(s, ctx, cur(s))} is East and starts`); draw(s, ctx);
}
function draw(s, ctx, back) {
  if (!s.wall.length) return over(s, ctx, null);
  const p = cur(s), t = back ? s.wall.shift() : s.wall.pop(); s.hands[p].push(t); s.drawn = t; s.drawnN = (s.drawnN || 0) + 1; s.stage = 'turn'; s.sel = {}; s.until = ctx.now() + BOT_MS;
}
const kongs = (s, p) => (s.drawn === null || !s.wall.length ? [] : count(s.hands[p]).flatMap((n, t) => (n === 4 || (n && s.melds[p].some(m => m.kind === 'pung' && m.t === t)) ? [t] : [])));
function discard(s, ctx, t) {
  const p = cur(s); s.hands[p] = order(without(s.hands[p], t)); s.river[p].push(t); s.last = { t, by: p, n: (s.last ? s.last.n : 0) + 1 }; s.drawn = null; s.sel = {}; C.sfx(s, 'step');
  s.stage = 'claim'; s.asked = {}; s.said = {}; s.wait = ctx.now() + LOOK_MS; s.until = ctx.now() + ASK_MS;
  for (const q of s.seats) { if (q === p) continue; const o = options(s, q); if (o.win || o.kong || o.pung || o.chow.length) { s.asked[q] = o; if (isBot(q)) s.said[q] = botTakes(s, q, o); } }
}
function options(s, q) {
  const { t, by } = s.last, h = s.hands[q], c = count(h), next = s.seats[(s.seats.indexOf(by) + 1) % 4] === q;
  return { win: !!winWith(s, q, h.concat(t), false), kong: c[t] >= 3 && s.wall.length > 0, pung: c[t] >= 2,
    chow: next && t < 27 ? [t - 2, t - 1, t].filter(a => a >= 0 && up(a) && Math.floor(a / 9) === Math.floor(t / 9) && a + 2 >= t && [a, a + 1, a + 2].every(x => x === t || c[x])) : [] };
}
// who gets the tile: a win first (the nearest after whoever threw it), then three or four alike, then a run
const RANK = { win: 3, kong: 2, pung: 2, chow: 1 };
function resolve(s, ctx) {
  const now = ctx.now(); if (now < s.wait) return; const from = s.seats.indexOf(s.last.by), far = (q) => (s.seats.indexOf(q) - from + 4) % 4, late = now >= s.until;
  const best = Object.entries(s.said).filter(([, x]) => x).sort((a, b) => RANK[b[1].take] - RANK[a[1].take] || far(a[0]) - far(b[0]))[0], mine = best ? RANK[best[1].take] : 0;
  const could = (q) => { const o = s.asked[q]; return o.win ? 3 : o.kong || o.pung ? 2 : 1; };
  if (!late && Object.keys(s.asked).some(q => !(q in s.said) && (could(q) > mine || (could(q) === mine && far(q) < far(best[0]))))) return;
  s.asked = {}; s.said = {};
  if (!best) { s.turn = (from + 1) % 4; return draw(s, ctx); }
  const [q, x] = best, { t, by } = s.last; s.river[by].pop(); s.turn = s.seats.indexOf(q);
  if (x.take === 'win') { s.hands[q].push(t); return over(s, ctx, q, by); }
  const m = { kind: x.take, t: x.take === 'chow' ? x.from : t, by }; s.hands[q] = without(s.hands[q], ...without(tilesOf(m), t)); s.melds[q].push(m); C.sfx(s, 'capture'); C.log(s, `${who(s, ctx, q)} took the ${name(t)} for ${{ chow: 'a run', pung: 'three alike', kong: 'four alike' }[x.take]}`);
  s.drawn = null; s.stage = 'turn'; s.until = ctx.now() + BOT_MS; if (x.take === 'kong') draw(s, ctx, true);
}
function kong(s, ctx, t) {
  const p = cur(s), m = s.melds[p].find(x => x.kind === 'pung' && x.t === t); if (count(s.hands[p])[t] === 4) { s.hands[p] = without(s.hands[p], t, t, t, t); s.melds[p].push({ kind: 'kong', t, hidden: true }); } else { s.hands[p] = without(s.hands[p], t); m.kind = 'kong'; }
  order(s.hands[p]); C.sfx(s, 'capture'); C.log(s, `${who(s, ctx, p)} has four of the ${name(t)}`); draw(s, ctx, true);
}
// a hand is over. by: who threw the winning tile; nobody if it was drawn
function over(s, ctx, p, by) {
  s.stage = 'done'; s.until = ctx.now() + DONE_MS; s.asked = {}; s.said = {}; s.ready = {};
  if (!p) { s.end = { p: null }; C.log(s, 'The wall is empty: nobody wins'); return; }
  const v = winWith(s, p, s.hands[p], !by) || { faan: 0, why: [] }, base = WORTH[Math.min(v.faan, WORTH.length - 1)], tile = s.hands[p][s.hands[p].length - 1], pay = {};
  for (const q of s.seats) if (q !== p) pay[q] = !by ? 2 * base : rule(s, 'pay') === 'solo' ? (q === by ? 4 * base : 0) : q === by ? 2 * base : base;
  const got = Object.values(pay).reduce((a, b) => a + b, 0); Object.entries(pay).forEach(([q, n]) => { s.points[q] -= n; }); s.points[p] += got;
  s.hands[p] = order(s.hands[p].slice(0, -1)).concat(tile); s.end = { p, by: by || null, faan: v.faan, why: v.why, groups: v.groups || [s.hands[p]], got, pay }; C.sfx(s, 'win'); C.log(s, `🏆 ${who(s, ctx, p)} wins ${got} points${by ? ` off ${who(s, ctx, by)}` : ''}`);
}
function next(s, ctx) {
  const stays = s.end.p === s.seats[s.dealer] && rule(s, 'stay') === 'yes';
  if (!stays) { s.moves++; s.dealer = (s.dealer + 1) % 4; }
  if (s.length === 1 || s.moves >= s.length) { s.phase = 'over'; s.until = 0; return; }
  deal(s, ctx);
}

// ---------- the computer's players: always one step closer to a full hand ----------
function throwaway(s, p) {
  const h = s.hands[p], c = count(h), m = s.melds[p].length, seen = count(s.seats.flatMap(q => s.river[q]));
  const use = (t) => { let v = (c[t] - 1) * 6 - seen[t]; if (t < 27) { for (const d of [-2, -1, 1, 2]) if (Math.floor((t + d) / 9) === Math.floor(t / 9) && t + d >= 0 && c[t + d]) v += Math.abs(d) === 1 ? 4 : 2; v += Math.min(t % 9, 8 - t % 9) / 2; } else if (t >= 31 || t === 27 + seatWind(s, p) || t === 27 + roundWind(s)) v += 1.5; return v; };
  return [...new Set(h)].map(t => [away(without(h, t), m), use(t), t]).sort((a, b) => a[0] - b[0] || a[1] - b[1])[0][2];
}
function botTakes(s, q, o) {
  if (o.win) return { take: 'win' };
  const { t } = s.last, h = s.hands[q], m = s.melds[q].length, now = away(h, m), good = t >= 31 || t === 27 + seatWind(s, q) || t === 27 + roundWind(s), better = (...out) => away(without(h, ...out), m + 1) < now, open = least(s) && !s.melds[q].some(x => !x.hidden);
  if (o.pung && (good || (!open && better(t, t)))) return { take: o.kong && good ? 'kong' : 'pung' };
  const a = !open && o.chow.find(x => better(...[x, x + 1, x + 2].filter(y => y !== t))); return a === undefined || a === false ? null : { take: 'chow', from: a };
}
function botPlays(s, ctx) {
  const p = cur(s); if (s.drawn !== null && winWith(s, p, s.hands[p], true)) return over(s, ctx, p);
  const k = kongs(s, p)[0]; if (k !== undefined && away(without(s.hands[p], ...Array(count(s.hands[p])[k]).fill(k)), s.melds[p].length + (count(s.hands[p])[k] === 4 ? 1 : 0)) <= away(s.hands[p], s.melds[p].length)) return kong(s, ctx, k);
  discard(s, ctx, throwaway(s, p));
}

const LENGTH = [[1, 'One hand', 'about 10 min'], [4, 'One round', 'everyone deals'], [16, 'Four rounds', 'a whole evening']];
module.exports = {
  id: 'mahjong', mood: 'board', also: ['cards'], name: 'Mahjong', tagline: 'Draw, throw away, and build four sets and a pair', min: 1, max: 4, time: '10–90 min', wide: true,
  about: 'The classic tile game for four. Your tiles are on your phone, the table is on the TV. Collect runs and threes, grab what the others throw away, and be first to finish. The computer takes any empty seats, and your phone tells you what you can do.',
  okState: (s) => s.phase === 'setup' || (Array.isArray(s.seats) && !!s.melds),
  create(pids) { return { pids, phase: 'setup', length: 4, hints: true, seats: [], log: [], sel: {} }; },

  // the computer takes over from someone who leaves
  remove(s, pid) {
    s.pids = s.pids.filter(p => p !== pid); const i = s.seats.indexOf(pid); if (i < 0 || s.phase === 'setup') return; let n = 0; while (s.seats.includes('cpu' + n)) n++; const id = 'cpu' + n;
    s.seats[i] = id; for (const o of [s.hands, s.melds, s.river, s.points, s.asked, s.said, s.sel, s.end && s.end.pay]) if (o && pid in o) { o[id] = o[pid]; delete o[pid]; }
    for (const o of [s.last, s.end]) if (o) { if (o.by === pid) o.by = id; if (o.p === pid) o.p = id; } s.seats.forEach(p => s.melds[p].forEach(m => { if (m.by === pid) m.by = id; }));
    if (s.stage === 'claim' && s.asked[id] && !(id in s.said)) s.said[id] = botTakes(s, id, s.asked[id]);
  },

  tick(s, ctx) {
    if (s.phase !== 'play') return;
    if (s.stage === 'claim') return resolve(s, ctx);
    if (s.stage === 'done') { if (ctx.now() >= s.until) next(s, ctx); return; }
    if (isBot(cur(s)) && ctx.now() >= s.until) botPlays(s, ctx);
  },

  action(s, pid, m, ctx) {
    const host = ctx.isHost(pid);
    if (s.phase !== 'play') {
      if (!host) return;
      if (s.phase === 'setup' && m.type === 'set') { if (m.key === 'length' && [1, 4, 16].includes(m.v)) s.length = m.v; if (m.key === 'hints' && typeof m.v === 'boolean') s.hints = m.v; }
      if (m.type === 'begin') begin(s, ctx); if (m.type === 'change') s.phase = 'setup'; return;
    }
    if (s.stage === 'done') { if (m.type === 'next' && (host || s.seats.includes(pid))) { s.ready[pid] = true; if (host || s.pids.every(p => s.ready[p] || !s.seats.includes(p))) next(s, ctx); } return; }
    if (m.type === 'skip') { if (!host) return; if (s.stage === 'turn' && m.who === cur(s)) { C.log(s, `${who(s, ctx, cur(s))} was skipped`); discard(s, ctx, s.drawn === null ? throwaway(s, cur(s)) : s.drawn); } return; }
    if (!s.seats.includes(pid)) return;
    if (m.type === 'claim') {
      const o = s.stage === 'claim' && s.asked[pid]; if (!o) return 'Too late, that tile is gone'; if (pid in s.said) return;
      if (m.take === 'pass') s.said[pid] = null;
      else if (m.take === 'chow') { if (!o.chow.includes(m.from)) return; s.said[pid] = { take: 'chow', from: m.from }; } else if (['win', 'kong', 'pung'].includes(m.take) && o[m.take]) s.said[pid] = { take: m.take };
      return;
    }
    if (pid !== cur(s) || s.stage !== 'turn') return m.type === 'pick' ? undefined : 'Wait for your turn';
    if (m.type === 'win') { if (s.drawn === null || !winWith(s, pid, s.hands[pid], true)) return 'That isn’t a winning hand yet'; return over(s, ctx, pid); }
    if (m.type === 'kong') { if (kongs(s, pid).includes(m.tile)) kong(s, ctx, m.tile); return; }
    if (m.type === 'pick') { const i = Number(m.i); if (s.hands[pid][i] === undefined) return; s.sel[pid] = s.sel[pid] === i ? undefined : i; return; }
    if (m.type === 'discard') { const t = s.hands[pid][s.sel[pid]]; if (t === undefined) return 'Tap a tile first'; discard(s, ctx, t); }
  },

  tv(s, ctx) {
    const title = 'Mahjong';
    if (s.phase === 'setup') return { title, components: [{ t: 'h', text: '🀄 Mahjong', sub: s.pids.length < 4 ? `The computer takes ${4 - s.pids.length === 1 ? 'the last seat' : `${4 - s.pids.length} seats`}.` : 'Four players, four winds.' }, { t: 'steps', across: true, items: HOW }, { t: 'tiles', title: 'A winning hand: four sets and a pair', groups: [[0, 1, 2], [13, 14, 15], [22, 22, 22], [32, 32, 32], [27, 27]] }, ...opts(s), { t: 'buttons', items: [{ label: 'Start', cls: 'primary', act: { type: 'begin' } }] }] };
    if (s.phase === 'over') return { title, components: [final(s, ctx), standings(s, ctx), again] };
    if (s.stage === 'done') return { title, components: [ended(s, ctx), won(s, ctx), standings(s, ctx), { t: 'buttons', small: true, items: [{ label: 'Next', cls: 'primary', act: { type: 'next' } }] }].filter(Boolean) };
    const c = [table(s, ctx)], p = cur(s);
    if (s.stage === 'turn' && !isBot(p)) c.push({ t: 'buttons', small: true, items: [{ label: `Skip ${who(s, ctx, p)}`, cls: 'ghost', act: { type: 'skip', who: p } }] });
    return { title, components: c };
  },

  phone(s, pid, ctx) {
    const title = 'Mahjong', host = ctx.isHost(pid);
    if (s.phase === 'setup') return { title, components: [{ t: 'big', label: title, text: '🀄', sub: host ? 'Set it up here or on the TV' : 'Waiting for the VIP to start…' }, { t: 'steps', items: HOW }].concat(host ? [...opts(s), { t: 'buttons', items: [{ label: 'Start', cls: 'primary', act: { type: 'begin' } }] }] : []) };
    if (s.phase === 'over') return { title: 'Game over', components: [final(s, ctx), standings(s, ctx)].concat(host ? [again] : []) };
    if (!s.seats.includes(pid)) return { title, components: [{ t: 'p', text: 'Watch the TV. You’re in the next game.' }, standings(s, ctx)] };
    const h = s.hands[pid], me = s.stage === 'turn' && cur(s) === pid, sel = s.sel[pid], c = [], wind = seatWind(s, pid), melds = s.melds[pid].length ? { t: 'tiles', title: 'On the table', groups: s.melds[pid].map(tilesOf) } : null;
    if (s.stage === 'done') return { title: 'Hand over', components: [ended(s, ctx), won(s, ctx), standings(s, ctx), { t: 'buttons', items: [{ label: s.ready[pid] ? 'Waiting for the others…' : 'Next', cls: 'primary', disabled: !!s.ready[pid], act: { type: 'next' } }] }].filter(Boolean) };
    const hand = { t: 'mjhand', drop: me && s.drawn !== null ? s.drawnN : 0, items: h.map((t, i) => ({ tile: t, fresh: me && s.drawn !== null && i === h.length - 1, selected: me && sel === i, act: me ? { type: 'pick', i } : undefined })) };
    const o = s.stage === 'claim' && s.asked[pid];
    if (o && !(pid in s.said)) {
      const { t, by } = s.last, take = (label, sub, act, cls) => ({ label, sub, cls, act: Object.assign({ type: 'claim' }, act) });
      return { title: 'Do you want it?', components: [{ t: 'tiles', title: `${who(s, ctx, by)} threw away the ${name(t)}`, big: true, groups: [[t]] }, { t: 'choice', cols: 1, items: [o.win ? take('🏆 Win with it!', 'Your hand is complete', { take: 'win' }, 'ready') : null, o.kong ? take('Take it: four alike', 'You also draw a new tile', { take: 'kong' }) : null, o.pung ? take('Take it: three alike', name(t), { take: 'pung' }) : null,
        ...o.chow.map(a => take(`Take it: run ${a % 9 + 1}-${a % 9 + 2}-${a % 9 + 3}`, SUIT[Math.floor(a / 9)], { take: 'chow', from: a })), take('No thanks', 'Taking it shows that set to everyone', { take: 'pass' })].filter(Boolean) }, { t: 'timer', label: 'Time to decide', endsAt: s.until }, hand, melds].filter(Boolean) };
    }
    if (me) {
      const win = s.drawn !== null && winWith(s, pid, h, true), k = kongs(s, pid);
      c.push({ t: 'big', cls: 'go', text: win ? 'You can win!' : 'Your turn!', color: ctx.color(pid), sub: win ? win.why.map(x => x[0]).join(', ') || 'Four sets and a pair' : sel !== undefined ? `Throw away the ${name(h[sel])}?` : s.drawn !== null ? `You drew the ${name(s.drawn)}. Tap a tile to throw away.` : 'Now tap a tile to throw away.' });
      if (win) c.push({ t: 'buttons', items: [{ label: '🏆 Win!', cls: 'primary', act: { type: 'win' } }] });
      c.push(hand); if (sel !== undefined) c.push({ t: 'buttons', items: [{ label: `Throw away the ${name(h[sel])}`, cls: win ? '' : 'primary', act: { type: 'discard' } }] });
      if (k.length) c.push({ t: 'buttons', items: k.map(t => ({ label: `Show four of the ${name(t)}`, act: { type: 'kong', tile: t } })) });
      if (s.hints && !win) c.push(hint(s, pid, sel === undefined ? null : without(h, h[sel]), h));
    } else c.push({ t: 'big', cls: 'wait', text: s.stage === 'claim' ? `${who(s, ctx, s.last.by)} threw the ${name(s.last.t)}` : `${who(s, ctx, cur(s))}’s turn`, sub: s.stage === 'claim' ? 'Does anyone want it?' : '' }, hand, s.hints ? hint(s, pid, h) : null);
    c.push(melds, { t: 'p', cls: 'muted', text: `You’re ${WIND[wind]}. It’s the ${WIND[roundWind(s)]} round, with ${s.wall.length} tiles left.` });
    return { title: me ? 'Your turn!' : title, components: c.filter(Boolean) };
  },
};

const HOW = [
  { title: 'Draw a tile, throw one away', text: 'You always hold 13. On your turn you get one more, then throw away the one you need least.' },
  { title: 'Build four sets and a pair', text: 'A set is a run of three in one suit, like 4-5-6, or three tiles that are exactly the same.' },
  { title: 'Grab what others throw away', text: 'Need the tile someone just threw? Your phone asks if you want it. The first full hand wins.' },
];
// in plain words, how close you are
function hint(s, p, h, all) {
  const m = s.melds[p].length;
  if (h) { const w = away(h, m) === 0 ? waits(s, p, h) : []; if (w.length) return { t: 'tiles', title: 'One tile away! You’re waiting for', small: true, groups: [w] }; }
  const n = Math.max(0, h ? away(h, m) : Math.min(...[...new Set(all)].map(t => away(without(all, t), m))));
  if (!n && !h) return { t: 'p', cls: 'muted', text: '💡 Throw away the right tile and you’ll be one tile from winning.' };
  return { t: 'p', cls: 'muted', text: n ? `💡 You need at least ${n + 1} more good tiles.` : `💡 Your hand is nearly full, but it isn’t worth enough points to win yet.` };
}
const opts = (s) => [{ t: 'seg', label: 'How long', items: LENGTH.map(([v, label, sub]) => ({ label, sub, selected: s.length === v, act: { type: 'set', key: 'length', v } })) }, { t: 'seg', label: 'Hints on your phone', items: [[true, 'On', 'how close you are'], [false, 'Off']].map(([v, label, sub]) => ({ label, sub, selected: s.hints === v, act: { type: 'set', key: 'hints', v } })) }];
const again = { t: 'buttons', items: [{ label: 'Play again', cls: 'primary', act: { type: 'begin' } }, { label: 'Change the setup', cls: 'ghost', act: { type: 'change' } }] };
const signed = (n) => (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n), ranked = (s) => s.seats.slice().sort((a, b) => s.points[b] - s.points[a]);
const standings = (s, ctx) => ({ t: 'list', title: 'Points', items: ranked(s).map(p => ({ text: who(s, ctx, p), color: colour(ctx, p), right: signed(s.points[p]) })) });
function final(s, ctx) { const [a, b] = ranked(s), tie = s.points[a] === s.points[b]; return { t: 'big', label: 'Game over', text: tie ? 'A draw!' : `🏆 ${who(s, ctx, a)} wins!`, sub: tie ? '' : `${signed(s.points[a])} points`, color: tie ? undefined : colour(ctx, a) }; }
const won = (s, ctx) => (s.end.p ? { t: 'tiles', title: `${who(s, ctx, s.end.p)}’s hand`, groups: s.end.groups } : null);
function ended(s, ctx) {
  const e = s.end; if (!e.p) return { t: 'big', label: `Hand ${s.hand}`, text: 'Nobody wins', sub: 'All the tiles are gone. No points change hands.' };
  return { t: 'big', label: e.by ? `with the tile ${who(s, ctx, e.by)} threw away` : 'drew the last tile', text: `🏆 ${who(s, ctx, e.p)} wins ${e.got} points!`, sub: `${e.why.map(([w, n]) => `${w} (${n})`).join(' · ') || 'A plain hand'} · ${e.faan} ${e.faan === 1 ? 'double' : 'doubles'}`, color: colour(ctx, e.p) };
}
const table = (s, ctx) => ({ t: 'mjtable', round: WIND[roundWind(s)], hand: s.hand, left: s.wall.length, last: s.stage === 'claim' ? { tile: s.last.t, n: s.last.n, by: who(s, ctx, s.last.by), text: name(s.last.t) } : null, turn: s.stage === 'turn' ? who(s, ctx, cur(s)) : null,
  seats: s.seats.map((p, i) => ({ name: who(s, ctx, p), color: colour(ctx, p), wind: WIND[seatWind(s, p)], points: signed(s.points[p]), now: s.stage === 'turn' && i === s.turn, n: s.hands[p].length, melds: s.melds[p].map(tilesOf), river: s.river[p] })) });
module.exports.test = { value, splits, away, waits, name, options, discard, resolve, deal, WORTH, isBot };
