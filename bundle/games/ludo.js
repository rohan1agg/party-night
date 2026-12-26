// Ludo: the traditional race game. Roll on your phone, move a token, send rivals back to base.
// Each token's progress p: -1 = in base, 0..50 = on the shared track (counted from its own start square),
// 51..55 = its own home column, 56 = home.

const N = require('../num'); const TOKENS = N.R(1, 4);
const D = require('./dicekit');
const rule = require('../variants').of('ludo');
const SEATS = [
  { key: 'red', label: 'Red', color: '#e53935' },
  { key: 'green', label: 'Green', color: '#43a047' },
  { key: 'yellow', label: 'Yellow', color: '#fdd835' },
  { key: 'blue', label: 'Blue', color: '#1e88e5' },
];
// which corners are used for 2, 3 and 4 players (2 players sit opposite)
const CORNERS = { 2: [0, 2], 3: [0, 1, 2], 4: [0, 1, 2, 3] };
const HOME = 56, LAST_TRACK = 50;
const SAFE = new Set([0, 8, 13, 21, 26, 34, 39, 47]);   // start squares and star squares (absolute)

const EDITIONS = { classic: { name: 'The classic', sub: 'just the race' }, wild: { name: 'Wild Board', sub: 'rockets, shields, bananas' } };
// Wild Board: these squares, counted from each colour's start, are the same for everyone. A rocket ends on the next star
const WILD = { 3: 'rocket', 5: 'dice', 6: 'shield', 11: 'banana' }, ICON = { rocket: '🚀', dice: '🎲', shield: '🛡️', banana: '🍌' };
const JUMP = { rocket: 5, banana: -4 };
const LEGEND = '🚀 fly to the next ★ · 🎲 roll again · 🛡️ survive one hit · 🍌 slip back 4';

// ---------- board geometry (15 × 15 cells; Red's corner is top-left, play runs clockwise) ----------
const TRACK = (() => {
  const t = [];
  for (let x = 1; x <= 5; x++) t.push([x, 6]);
  for (let y = 5; y >= 0; y--) t.push([6, y]);
  t.push([7, 0], [8, 0]);
  for (let y = 1; y <= 5; y++) t.push([8, y]);
  for (let x = 9; x <= 14; x++) t.push([x, 6]);
  t.push([14, 7], [14, 8]);
  for (let x = 13; x >= 9; x--) t.push([x, 8]);
  for (let y = 9; y <= 14; y++) t.push([8, y]);
  t.push([7, 14], [6, 14]);
  for (let y = 13; y >= 9; y--) t.push([6, y]);
  for (let x = 5; x >= 0; x--) t.push([x, 8]);
  t.push([0, 7], [0, 6]);
  return t;                                               // 52 squares, index 0 = Red's start
})();
// rotate a point a quarter turn clockwise around the board's centre, k times
function rot([x, y], k) { for (let i = 0; i < k; i++) [x, y] = [15 - y, x]; return [x, y]; }
const absSquare = (corner, p) => (corner * 13 + p) % 52;
// centre of where a token is drawn, in cell units (0..15)
function spot(corner, p, idx) {
  if (p < 0) return rot([[2, 2], [4, 2], [2, 4], [4, 4]][idx % 4], corner);
  if (p <= LAST_TRACK) { const [x, y] = TRACK[absSquare(corner, p)]; return [x + 0.5, y + 0.5]; }
  if (p < HOME) return rot([p - 50 + 0.5, 7.5], corner);
  return rot([6.55, 7.5], corner);
}
function staticCells(corners, wild) {
  const cells = [];
  TRACK.forEach(([x, y], i) => {
    const start = i % 13 === 0 && corners.includes(i / 13) ? i / 13 : null;
    cells.push({ x, y, c: start !== null ? start : null, safe: SAFE.has(i), start: start !== null, w: wild && WILD[i % 13] ? ICON[WILD[i % 13]] : undefined });
  });
  // rotate each lane cell's centre, then convert back to its top-left corner
  for (const k of corners) for (let s = 1; s <= 5; s++) { const [x, y] = rot([s + 0.5, 7.5], k); cells.push({ x: x - 0.5, y: y - 0.5, c: k, lane: true }); }
  return cells;
}

// ---------- rules ----------
const playerOf = (s, pid) => s.players.find(p => p.pid === pid);
const cur = (s) => s.players[s.turn];
const shielded = (pl, i) => !!(pl.shield && pl.shield[i]);
// where a token really ends up after a square does its thing
function landing(s, np) { const w = s.edition === 'wild' && np >= 0 && np <= LAST_TRACK ? WILD[np % 13] : null; return { w, to: np + (JUMP[w] || 0) }; }
const dest = (p, roll) => (p < 0 ? 0 : Math.min(HOME, p + roll));
// two rival tokens on one square, when the house says nobody passes them (never on a safe square, which everyone shares)
function walled(s, pl, q) {
  const sq = absSquare(pl.corner, q);
  return !SAFE.has(sq) && s.players.some(o => o !== pl && !o.gone && o.tokens.filter(t => t >= 0 && t <= LAST_TRACK && absSquare(o.corner, t) === sq).length > 1);
}
function canMove(s, pl, i, roll) {
  const p = pl.tokens[i];
  if (p === HOME) return false;
  if (p < 0) return roll === 6 || (s.settings.exit === '16' && roll === 1);
  if (rule(s, 'block') === 'wall') for (let q = p + 1; q <= Math.min(p + roll, LAST_TRACK); q++) if (walled(s, pl, q)) return false;
  return p + roll <= HOME || rule(s, 'exact') === 'over';
}
const moves = (s, pl, roll) => pl.tokens.map((_, i) => i).filter(i => canMove(s, pl, i, roll));
// several tokens in the same place make the same move: only offer one of them
function distinctMoves(s, pl, roll) {
  const seen = new Set();
  return moves(s, pl, roll).filter(i => { const k = pl.tokens[i] + (shielded(pl, i) ? 's' : ''); if (seen.has(k)) return false; seen.add(k); return true; });
}
function sfx(s, kind) { s.sfxN = (s.sfxN || 0) + 1; s.sfx = { n: s.sfxN, kind }; }
function log(s, text) { s.log.unshift(text); s.log.length = Math.min(s.log.length, 12); }

function describe(s, pl, i, roll, ctx) {
  const p = pl.tokens[i], { w, to: np } = landing(s, dest(p, roll));
  const what = p < 0 ? 'Bring out' : np === HOME ? 'Move home 🏁' : `Move ${roll}`;
  const near = np <= LAST_TRACK ? victims(s, pl, np) : [], hits = near.filter(h => !shielded(h.pl, h.i));
  const where = np === HOME ? '' : np > LAST_TRACK ? ' · into the home lane' : SAFE.has(absSquare(pl.corner, np)) ? ' · ⭐ safe square' : '';
  return { label: `Token ${i + 1}: ${what}`, sub: hits.length ? `Sends ${[...new Set(hits.map(h => ctx.name(h.pl.pid)))].join(' & ')} back to base! 💥` : (w ? ICON[w] + ' ' : '') + (near.length ? '🛡️ blocked · ' : '') + (p < 0 ? 'Leaves base' : `${steps(p)} → ${steps(np)}`) + where };
}
const steps = (p) => p === HOME ? 'home' : p > LAST_TRACK ? `lane ${p - LAST_TRACK}` : `square ${p + 1}`;
// rival tokens a token would capture at progress np (single tokens only; a pair of the same colour is a block)
function victims(s, pl, np) {
  const sq = absSquare(pl.corner, np);
  if (SAFE.has(sq)) return [];
  const out = [];
  for (const o of s.players) {
    if (o === pl || o.gone) continue;
    const idx = o.tokens.map((t, i) => i).filter(i => o.tokens[i] >= 0 && o.tokens[i] <= LAST_TRACK && absSquare(o.corner, o.tokens[i]) === sq);
    if (idx.length === 1 || rule(s, 'block') === 'none') idx.forEach(i => out.push({ pl: o, i }));
  }
  return out;
}

function nextTurn(s, ctx) {
  s.sixes = 0; s.roll = null; s.auto = null;
  const live = s.players.filter(p => !p.gone && !p.finished);
  if (live.length <= 1 || (s.settings.end === 'first' && s.ranks.length)) return finish(s, ctx);
  const was = s.turn;
  do s.turn = (s.turn + 1) % s.players.length; while (s.players[s.turn].gone || s.players[s.turn].finished);
  if (s.turn <= was) s.fresh = true;                   // everyone has had a go: the next roll starts a new log
}
function finish(s, ctx) {
  for (const p of s.players) if (!p.gone && !p.finished && !s.ranks.includes(p.pid)) s.ranks.push(p.pid);
  s.phase = 'over'; s.roll = null; s.auto = null;
  sfx(s, 'win');
}

function doRoll(s, ctx, r) {
  const pl = cur(s);
  const wait = r.thrown ? D.MS : 600;                    // the TV throws it first; a real die has already landed
  s.roll = r.v[0]; s.rolls = (s.rolls || 0) + 1;
  if (r.thrown) s.fx = { n: s.rolls, at: ctx.now(), who: pl.pid, steps: [{ k: 'dice', v: [s.roll] }] };   // the throw everyone watches (public/anim.js)
  if (s.fresh) { s.log = []; s.fresh = false; }
  s.shown = { v: s.roll, pid: pl.pid, at: ctx.now() }; // stays on the TV until the next roll
  log(s, `🎲 ${ctx.name(pl.pid)} rolled ${s.roll}`);
  if (s.roll === 6 && rule(s, 'sixes') === 'lose') s.sixes++; else s.sixes = 0;
  if (s.sixes === 3) {
    log(s, `${ctx.name(pl.pid)} rolled three 6s in a row: turn lost`);
    s.auto = { at: ctx.now() + wait + 2000, kind: 'pass' }; return;
  }
  const ms = distinctMoves(s, pl, s.roll);
  if (!ms.length) { s.auto = { at: ctx.now() + wait + 1800, kind: 'pass' }; return; }
  if (ms.length === 1) s.auto = { at: ctx.now() + wait + 1100, kind: 'move', i: ms[0] };
}

function doMove(s, ctx, i) {
  const pl = cur(s), roll = s.roll;
  if (!canMove(s, pl, i, roll)) return 'That token can’t move';
  const p = pl.tokens[i], { w, to: np } = landing(s, dest(p, roll));
  const extra = rule(s, 'bonus') === 'roll';
  let bonus = roll === 6;
  const near = np <= LAST_TRACK ? victims(s, pl, np) : [], hits = near.filter(h => !shielded(h.pl, h.i));
  if (w) log(s, `${ICON[w]} ${ctx.name(pl.pid)} ${{ rocket: 'flew to the next star', dice: 'gets another roll', shield: 'picked up a shield', banana: 'slipped back 4' }[w]}`);
  if (w === 'dice') bonus = true;
  if (w === 'shield') (pl.shield = pl.shield || {})[i] = true;
  if (np > LAST_TRACK && pl.shield) delete pl.shield[i];
  for (const h of near) if (shielded(h.pl, h.i)) { delete h.pl.shield[h.i]; log(s, `🛡️ ${ctx.name(h.pl.pid)}’s shield took the hit`); }
  pl.tokens[i] = np; s.last = { pid: pl.pid, i };
  for (const h of hits) { h.pl.tokens[h.i] = -1; bonus = bonus || extra; log(s, `💥 ${ctx.name(pl.pid)} sent ${ctx.name(h.pl.pid)} back to base`); }
  if (np === HOME) { bonus = bonus || extra; log(s, `🏁 ${ctx.name(pl.pid)} got a token home`); }
  sfx(s, hits.length ? 'capture' : np === HOME ? 'bet' : 'step');
  if (pl.tokens.every(t => t === HOME)) {
    pl.finished = true; s.ranks.push(pl.pid);
    log(s, `🏆 ${ctx.name(pl.pid)} finished ${['first', 'second', 'third'][s.ranks.length - 1] || ''}!`);
    return nextTurn(s, ctx);
  }
  s.auto = null;
  if (bonus) { s.roll = null; s.bonus = true; return; }  // same player rolls again
  nextTurn(s, ctx);
}

module.exports = {
  id: 'ludo', mood: 'board', name: 'Ludo', tagline: 'The classic race: roll, move, send rivals home', min: 2, max: 4,
  about: 'Race your four tokens around the board and into home. Roll on your phone; a 6 brings a token out and rolls again. Land on a rival to send them back to base. Star squares are safe.',
  time: '20–40 min', wide: true,
  okState: (s) => 'shown' in s,

  create(pids, ctx) {
    const corners = CORNERS[pids.length] || CORNERS[4];
    return {
      pids, phase: 'setup', edition: 'classic', real: true, got: null, settings: { tokens: 4, exit: '6', end: 'first' },
      players: pids.map((pid, k) => ({ pid, corner: corners[k], tokens: [], finished: false, gone: false })),
      turn: 0, roll: null, sixes: 0, auto: null, bonus: false, last: null, ranks: [], log: [], shown: null, fresh: false,
    };
  },

  action(s, pid, m, ctx) {
    const host = ctx.isHost(pid);
    if (m.type === 'real' && s.phase === 'setup') { if (host) D.set(s, m); return; }
    if (m.type === 'edition' && s.phase === 'setup') { if (!host) return 'Only the VIP changes the rules'; if (Object.prototype.hasOwnProperty.call(EDITIONS, m.v)) s.edition = m.v; return; }
    if (m.type === 'set' && s.phase === 'setup') {
      if (!host) return 'Only the VIP changes the rules';
      if (m.key === 'tokens') s.settings.tokens = N.fit(m.v, TOKENS) || s.settings.tokens;
      if (m.key === 'exit' && ['6', '16'].includes(m.v)) s.settings.exit = m.v;
      if (m.key === 'end' && ['first', 'all'].includes(m.v)) s.settings.end = m.v;
      return;
    }
    if (m.type === 'begin' && s.phase === 'setup') {
      if (!host) return 'Only the VIP starts the game';
      for (const p of s.players) { p.tokens = Array(s.settings.tokens).fill(-1); p.shield = {}; }
      s.phase = 'play'; s.turn = s.players.findIndex(p => !p.gone); log(s, `${ctx.name(cur(s).pid)} goes first`);
      return;
    }
    if (m.type === 'again' && s.phase === 'over') {
      if (!host) return;
      const keep = s.settings, real = s.real, edition = s.edition;
      Object.assign(s, module.exports.create(s.players.filter(p => !p.gone).map(p => p.pid), ctx), { settings: keep, real, edition });
      return;
    }
    if (s.phase !== 'play') return;
    const pl = cur(s);
    // the player whose turn it is, or the TV on their behalf (a dead phone shouldn't stop the game)
    if (pid !== pl.pid && pid !== 'tv') return `It’s ${ctx.name(pl.pid)}’s turn`;
    if (m.type === 'roll') {
      if (s.roll !== null) return 'Move a token first';
      const r = D.read(s, pl.pid, m, 1, ctx); if (!r) return;
      s.bonus = false; doRoll(s, ctx, r); return;
    }
    if (m.type === 'move') {
      if (s.roll === null) return 'Roll first';
      if (s.auto && s.auto.kind === 'pass') return;
      return doMove(s, ctx, Number(m.i));
    }
  },

  tick(s, ctx) {
    if (s.phase === 'play' && s.auto && ctx.now() >= s.auto.at) {
      const a = s.auto; s.auto = null;
      if (a.kind === 'move') doMove(s, ctx, a.i);
      else { if (s.sixes !== 3 && s.roll !== null) log(s, `${ctx.name(cur(s).pid)} can’t move`); nextTurn(s, ctx); }
    }
  },

  // a player left: their tokens leave the board
  remove(s, pid, ctx) {
    const pl = playerOf(s, pid);
    if (!pl) return;
    s.pids = s.pids.filter(p => p !== pid);
    pl.gone = true; pl.tokens = pl.tokens.map(() => -1);
    if (s.phase === 'play') {
      log(s, `${ctx.name(pid)} left the game`);
      if (cur(s) === pl) nextTurn(s, ctx);
      else if (s.players.filter(p => !p.gone && !p.finished).length <= 1) finish(s, ctx);
    }
  },

  tv(s, ctx) {
    const board = boardView(s, ctx, true);
    if (s.phase === 'setup') {
      return { title: 'Ludo', components: [
        { t: 'row', children: [
          [board],
          [{ t: 'h', text: '🎲 Ludo', sub: 'Get all your tokens home first. Roll on your phone.' },
            { t: 'list', title: 'Players', items: s.players.map(p => ({ text: `${SEATS[p.corner].label}: ${ctx.name(p.pid)}`, color: SEATS[p.corner].color })) },
            ...settingsComps(s),
            { t: 'buttons', items: [{ label: 'Start', cls: 'primary', act: { type: 'begin' } }] }],
        ] },
      ] };
    }
    const side = [statusComp(s, ctx), bigDie(s, ctx), s.edition === 'wild' && s.phase === 'play' ? { t: 'p', cls: 'muted', text: LEGEND } : null, { t: 'list', title: 'This round', items: s.log.map(text => ({ text })) }, standings(s, ctx)];
    if (s.phase === 'over') side.push({ t: 'buttons', items: [{ label: 'Play again', cls: 'primary', act: { type: 'again' } }] });
    else if (s.roll === null) side.push({ t: 'buttons', small: true, items: [{ label: `${s.real ? 'Roll on the screen' : 'Roll'} for ${ctx.name(cur(s).pid)}`, cls: 'ghost', act: { type: 'roll' } }] });
    return { title: 'Ludo', components: [{ t: 'row', children: [[board], side.filter(Boolean)] }] };
  },

  phone(s, pid, ctx) {
    const me = playerOf(s, pid);
    const seat = me ? SEATS[me.corner] : null;
    if (s.phase === 'setup') {
      return { title: 'Ludo', components: [
        { t: 'big', label: 'Ludo', text: seat ? `You’re ${seat.label}` : 'Watching', sub: 'Your tokens wait in your corner of the board on the TV.', color: seat && seat.color },
        ...(ctx.isHost(pid) ? settingsComps(s).concat([{ t: 'buttons', items: [{ label: 'Start', cls: 'primary', act: { type: 'begin' } }] }]) : [{ t: 'p', text: 'Waiting for the VIP to start…', cls: 'muted' }]),
      ] };
    }
    if (s.phase === 'over') {
      return { title: 'Ludo', components: [statusComp(s, ctx), standings(s, ctx),
        ctx.isHost(pid) ? { t: 'buttons', items: [{ label: 'Play again', cls: 'primary', act: { type: 'again' } }] } : null].filter(Boolean) };
    }
    if (!me || me.gone) return { title: 'Ludo', components: [statusComp(s, ctx)] };
    const mine = { t: 'p', cls: 'muted', text: `${seat.label} · base ${me.tokens.filter(t => t < 0).length} · on the board ${me.tokens.filter(t => t >= 0 && t < HOME).length} · home ${me.tokens.filter(t => t === HOME).length}` };
    if (me.finished) return { title: 'Ludo', components: [{ t: 'big', text: '🏁 All home!', sub: 'You finished. Cheer the others on.', color: seat.color }, mine] };
    if (cur(s) !== me) {
      return { title: 'Ludo', components: [
        { t: 'big', label: seat.label, text: `${ctx.name(cur(s).pid)}’s turn`, sub: s.roll !== null ? `They rolled ${s.roll}` : 'Get ready…', color: seat.color }, bigDie(s, ctx), mine,
      ] };
    }
    if (s.roll === null) {
      return { title: '🎲 Your turn', components: [
        { t: 'big', label: seat.label, text: s.bonus ? 'Roll again!' : 'Your turn', sub: s.bonus ? 'Bonus roll.' : '', color: seat.color },
        ...D.ask(s, pid, 1), mine,
      ] };
    }
    const ms = distinctMoves(s, me, s.roll);
    return { title: `You rolled ${s.roll}`, components: [
      bigDie(s, ctx),
      s.sixes === 3 ? { t: 'big', text: 'Three 6s!', sub: 'Turn lost.', color: seat.color }
        : !ms.length ? { t: 'big', text: 'No move', sub: s.roll === 6 ? '' : 'You need a 6 to bring a token out.', color: seat.color }
        : ms.length === 1 ? { t: 'p', text: 'Only one move: making it for you…', cls: 'muted' } : { t: 'h', text: 'Pick a token', sub: 'Numbers match the tokens on the TV.' },
      ms.length > 1 ? { t: 'choice', cols: 1, items: ms.map(i => Object.assign(describe(s, me, i, s.roll, ctx), { color: seat.color, act: { type: 'move', i } })) } : null,
      mine,
    ].filter(Boolean) };
  },
};

function settingsComps(s) {
  const seg = (key, title, opts) => ({ t: 'seg', label: title, items: opts.map(([v, label]) => ({ label, selected: String(s.settings[key]) === String(v), act: { type: 'set', key, v } })) });
  return [{ t: 'seg', label: 'Edition', items: Object.entries(EDITIONS).map(([v, e]) => ({ label: e.name, sub: e.sub, selected: s.edition === v, act: { type: 'edition', v } })) }, s.edition === 'wild' ? { t: 'p', cls: 'muted', text: LEGEND } : null, D.setting(s),
    N.num('Tokens each', s.settings.tokens, TOKENS, { type: 'set', key: 'tokens' }, { sub: 'Usually 4. Fewer is quicker' }),
    seg('exit', 'Leave base on', [['6', 'a 6'], ['16', 'a 1 or a 6']]),
    seg('end', 'Game ends', [['first', 'at the first winner'], ['all', 'when all places are decided']]),
  ].filter(Boolean);
}

function statusComp(s, ctx) {
  if (s.phase === 'over') {
    const w = playerOf(s, s.ranks[0]);
    return { t: 'big', label: 'Game over', text: `🏆 ${w ? ctx.name(w.pid) : 'Nobody'} wins!`, color: w && SEATS[w.corner].color };
  }
  const pl = cur(s), seat = SEATS[pl.corner];
  return { t: 'big', label: `${seat.label}’s turn`, text: ctx.name(pl.pid),
    sub: s.roll === null ? (s.bonus ? 'Rolls again…' : s.real ? 'Rolling the die…' : 'Rolling on their phone…') : s.sixes === 3 ? 'Three 6s: turn lost' : `Rolled ${s.roll}`, color: seat.color };
}

// the last roll, big enough to read from the sofa; it tumbles for a moment first
function bigDie(s, ctx) {
  if (!s.shown || s.phase === 'over') return null;
  const pl = playerOf(s, s.shown.pid);
  return { t: 'bigdie', value: s.shown.v, at: s.shown.at, color: pl ? SEATS[pl.corner].color : '#fff', label: `${ctx.name(s.shown.pid)} rolled ${s.shown.v}` };
}

function standings(s, ctx) {
  return { t: 'list', title: 'Home', items: s.players.filter(p => !p.gone).map(p => {
    const rank = s.ranks.indexOf(p.pid);
    return { text: `${ctx.name(p.pid)}: ${p.tokens.filter(t => t === HOME).length}/${p.tokens.length || s.settings.tokens}${rank >= 0 ? ['  🥇', '  🥈', '  🥉', ''][rank] : ''}`, color: SEATS[p.corner].color };
  }) };
}

// the board for the TV: static squares plus where every token is
function boardView(s, ctx, tv) {
  const corners = s.players.map(p => p.corner);
  const tokens = [];
  const movable = s.phase === 'play' && s.roll !== null && !(s.auto && s.auto.kind === 'pass') ? new Set(distinctMoves(s, cur(s), s.roll)) : new Set();
  for (const pl of s.players) {
    if (pl.gone) continue;
    const n = pl.tokens.length ? pl.tokens.length : s.settings.tokens;
    const groups = new Map();
    for (let i = 0; i < n; i++) {
      const p = pl.tokens.length ? pl.tokens[i] : -1;
      const key = p < 0 ? 'b' + i : p + (shielded(pl, i) ? 's' : '');
      if (!groups.has(key)) groups.set(key, { i, p, n: 0 });
      groups.get(key).n++;
    }
    for (const g of groups.values()) {
      const [x, y] = spot(pl.corner, g.p, g.i);
      const mine = pl === cur(s);
      tokens.push({ sh: shielded(pl, g.i) || undefined, x, y, c: SEATS[pl.corner].color, label: String(g.i + 1), n: g.n > 1 ? g.n : undefined,
        hl: mine && movable.has(g.i) ? true : undefined, last: s.last && s.last.pid === pl.pid && s.last.i === g.i ? true : undefined,
        act: tv && mine && movable.has(g.i) ? { type: 'move', i: g.i } : undefined });
    }
  }
  return { t: 'ludo', colors: SEATS.map(x => x.color), corners, names: Object.fromEntries(s.players.map(p => [p.corner, ctx.name(p.pid)])),
    turn: s.phase === 'play' ? cur(s).corner : null, cells: staticCells(corners, s.edition === 'wild'), tokens };
}
module.exports.test = { EDITIONS, WILD, landing, victims };
