// Lineup: a team game on a 10×10 board of playing cards (each card appears twice, corners are free for everyone).
// Play a card from your hand (on your phone) to drop your team's chip on a matching space. Get five in a row.
// Two-eyed jacks (♦ ♣) are wild: place anywhere. One-eyed jacks (♠ ♥) remove an opponent's chip (not from a finished line).
// The board is shuffled fresh every game. Two teams need 2 lines to win, three teams need 1.

const rule = require('../variants').of('line');
const C = require('./cardkit');
const SUITS = ['S', 'H', 'D', 'C'];
const SYM = { S: '♠', H: '♥', D: '♦', C: '♣' };
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'Q', 'K'];
const TEAMS = [{ label: 'Blue', color: '#3ea6ff' }, { label: 'Green', color: '#34d17a' }, { label: 'Red', color: '#ff4d5e' }];
const HAND = { 2: 7, 3: 6, 4: 6, 5: 5, 6: 5, 7: 4, 8: 4, 9: 4, 10: 3, 11: 3, 12: 3 };
const CORNERS = [0, 9, 90, 99];
const isJack = (c) => c[0] === 'J';
const twoEyed = (c) => c === 'JD' || c === 'JC';
const oneEyed = (c) => c === 'JS' || c === 'JH';
// real cards: the phone can't know the hand, so it offers what you may have played: any card, or a jack
const REAL = ['*', 'JD', 'JS'];
const label = (c) => c === '*' ? 'Any card' : c ? `${c.slice(0, -1)}${SYM[c.slice(-1)]}` : '★';

function buildBoard(ctx) {
  const cards = [];
  for (let k = 0; k < 2; k++) for (const s of SUITS) for (const r of RANKS) cards.push(r + s);
  const shuffled = ctx.shuffle(cards);
  const board = [];
  for (let i = 0; i < 100; i++) board.push(CORNERS.includes(i) ? null : shuffled.pop());
  return board;
}
function buildDeck(ctx) {
  const d = [];
  for (let k = 0; k < 2; k++) for (const s of SUITS) for (const r of RANKS.concat(['J'])) d.push(r + s);
  return ctx.shuffle(d);
}
// what the TV and the phones act out (public/anim.js). Never which card it was: hands are secret.
function fx(s, ctx, who, step) { s.fxN = (s.fxN || 0) + 1; s.fx = { n: s.fxN, at: ctx.now(), who, steps: [step] }; }
function deal(s, ctx, pid) { const c = draw(s, ctx); s.hands[pid].push(c); if (c) fx(s, ctx, pid, { k: 'card', hand: 1 }); }
function draw(s, ctx) {
  if (!s.deck.length) { s.deck = ctx.shuffle(s.discard); s.discard = []; }
  return s.deck.pop();
}
function teamOf(s, pid) { return s.team[pid]; }
function current(s) { return s.pids[s.turn % s.pids.length]; }
function owner(s, i) { return CORNERS.includes(i) ? 'corner' : s.chips[i]; }

// spaces a card can go on right now
function targets(s, pid, card) {
  const t = teamOf(s, pid);
  if (twoEyed(card) || card === '*') return s.board.map((_, i) => i).filter(i => !CORNERS.includes(i) && s.chips[i] == null);
  if (oneEyed(card)) return s.board.map((_, i) => i).filter(i => s.chips[i] != null && s.chips[i] !== t && !s.locked[i]);
  return s.board.map((c, i) => c === card && s.chips[i] == null ? i : -1).filter(i => i >= 0);
}
function isDead(s, card) { return card !== '*' && !isJack(card) && s.board.every((c, i) => c !== card || s.chips[i] != null); }

// look for new lines of five through space i for team t
function findLines(s, i, t) {
  const r0 = Math.floor(i / 10), c0 = i % 10, found = [];
  for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
    const run = [i];
    for (const sgn of [-1, 1]) {
      let r = r0 + dr * sgn, c = c0 + dc * sgn;
      while (r >= 0 && r < 10 && c >= 0 && c < 10) {
        const j = r * 10 + c, o = owner(s, j);
        if (o !== t && o !== 'corner') break;
        if (sgn < 0) run.unshift(j); else run.push(j);
        r += dr * sgn; c += dc * sgn;
      }
    }
    if (run.length < 5) continue;
    const at = run.indexOf(i);
    // windows of five that include the new chip, sharing at most one space with each line this team already has
    for (let start = Math.max(0, at - 4); start <= Math.min(at, run.length - 5); start++) {
      const win = run.slice(start, start + 5);
      const ok = (s.lines[t] || []).every(L => L.filter(x => win.includes(x)).length <= 1) && found.every(L => L.filter(x => win.includes(x)).length <= 1);
      if (ok) { found.push(win); break; }
    }
  }
  return found;
}

const goal = (s) => Number(rule(s, 'need')) || (s.teams === 2 ? 2 : 1);
const TIMES = [0, 30, 60, 120];                       // seconds per turn (0 = no limit)
function startClock(s, ctx) { s.turnEnds = s.secs ? ctx.now() + s.secs * 1000 : 0; }
function nextTurn(s, ctx) {
  delete s.sel[current(s)]; delete s.board1[current(s)];
  s.turn = (s.turn + 1) % s.pids.length; s.deadUsed = false; startClock(s, ctx);
}
function skipTurn(s, ctx, why) { s.log.unshift(`${ctx.name(current(s))} ${why}`); s.log = s.log.slice(0, 8); nextTurn(s, ctx); }
const letter = (n) => String.fromCharCode(65 + n);
// a normal card has at most two spaces, so they get names (A, B); jacks can go in too many places for that
const spots = (s, pid, card) => (card && card !== '*' && !isJack(card) ? targets(s, pid, card) : []);

module.exports = {
  id: 'line', mood: 'table', name: 'Lineup', tagline: 'Like Sequence: play cards, get five chips in a row', min: 2, max: 12, about: 'Teams play cards from their phones to place chips on the board. Get five in a row to score; jacks bend the rules. A mix of luck and plotting.', time: '20–40 min', wide: true,

  create(pids, ctx) {
    return { pids, phase: 'setup', real: true, teams: pids.length % 3 === 0 && pids.length > 3 ? 3 : 2, team: {}, board: [], chips: [], locked: [], lines: {}, deck: [], discard: [], hands: {}, turn: 0, sel: {}, board1: {}, played: {}, secs: 60, turnEnds: 0, last: null, deadUsed: false, winner: null, log: [] };
  },

  remove(s, pid, ctx) {
    const idx = s.pids.indexOf(pid);
    const wasTurn = s.phase === 'play' && current(s) === pid;
    if (s.hands[pid]) s.discard.push(...s.hands[pid]);
    delete s.hands[pid]; delete s.sel[pid]; delete s.board1[pid];
    s.pids = s.pids.filter(p => p !== pid);
    if (s.phase !== 'play') return;
    if (idx < s.turn) s.turn--;
    if (s.turn >= s.pids.length) s.turn = 0;
    if (!s.pids.length) return;
    if (wasTurn) { s.deadUsed = false; startClock(s, ctx); }
    s.log.unshift(`${ctx.name(pid)} left; their cards were discarded`);
  },
  keepsRemoved: false,
  okState: (s) => !!s.board1 && !!s.played,

  tick(s, ctx) { if (s.phase === 'play' && s.turnEnds && ctx.now() >= s.turnEnds) skipTurn(s, ctx, 'ran out of time'); },

  action(s, pid, m, ctx) {
    const host = ctx.isHost(pid);
    if (s.phase === 'setup') {
      if (m.type === 'real') { if (host) C.set(s, m); return; }
      if (m.type === 'teams' && host && [2, 3].includes(Number(m.value))) { s.teams = Number(m.value); return; }
      if (m.type === 'secs' && host && TIMES.includes(Number(m.value))) { s.secs = Number(m.value); return; }
      if (m.type === 'begin' && host) {
        if (s.pids.length < s.teams) return `Need at least ${s.teams} players`;
        s.board = buildBoard(ctx); s.chips = Array(100).fill(null); s.locked = Array(100).fill(false);
        s.lines = {}; s.deck = buildDeck(ctx); s.discard = [];
        s.pids.forEach((p, i) => { s.team[p] = i % s.teams; });
        const n = HAND[Math.min(12, Math.max(2, s.pids.length))];
        s.pids.forEach(p => { s.hands[p] = []; if (s.real) s.hands[p] = REAL.slice(); else for (let k = 0; k < n; k++) s.hands[p].push(draw(s, ctx)); });
        s.turn = 0; s.sel = {}; s.board1 = {}; s.played = {}; s.last = null; s.deadUsed = false; s.phase = 'play'; startClock(s, ctx); if (!s.real) fx(s, ctx, null, { k: 'deal', hand: n }); s.log = ['Game on! Sit so teams alternate around the room.'];
        return;
      }
      return;
    }
    if (m.type === 'again' && host && s.phase === 'over') { s.phase = 'setup'; s.winner = null; return; }
    if (s.phase !== 'play') return;
    if (m.type === 'skip') { if (host && m.who === current(s)) skipTurn(s, ctx, 'was skipped'); return; }
    const hand = s.hands[pid];
    if (!hand) return;
    // picking a card and looking at the board are fine any time: plan your move while others play
    if (m.type === 'select') { const k = Number(m.card); if (!hand[k]) return; s.sel[pid] = s.sel[pid] === k ? null : k; return; }
    if (m.type === 'board') { s.board1[pid] = !s.board1[pid]; return; }
    if (pid !== current(s)) return `Wait, it’s ${ctx.name(current(s))}’s turn`;
    if (m.type === 'dead') {
      const k = Number(m.card), card = hand[k];
      if (!card || !isDead(s, card)) return 'That card still has an open space';
      if (s.deadUsed) return 'Only one dead card per turn';
      hand.splice(k, 1); s.discard.push(card); deal(s, ctx, pid); s.deadUsed = true; delete s.sel[pid];
      s.log.unshift(`${ctx.name(pid)} swapped a dead ${label(card)}`); if (rule(s, 'dead') === 'turn') nextTurn(s, ctx); return;
    }
    if (m.type === 'play') {
      const k = s.sel[pid] != null ? s.sel[pid] : s.real ? 0 : Number(m.card), card = s.real && hand[k] === '*' && s.board[Number(m.i)] ? s.board[Number(m.i)] : hand[k], i = Number(m.i);
      if (!card) return 'Pick a card first';
      if (!targets(s, pid, card).includes(i)) return oneEyed(card) ? 'Pick an opponent chip that isn’t in a finished line' : 'That card can’t go there';
      const t = teamOf(s, pid);
      s.played[pid] = true;
      if (!s.real) { hand.splice(k, 1); s.discard.push(card); }
      if (oneEyed(card)) {
        const was = s.chips[i]; s.chips[i] = null;
        s.last = { pid, i, card, removed: was };
        s.log.unshift(`${ctx.name(pid)} used ${s.real ? 'a one-eyed jack' : label(card)} to remove a ${TEAMS[was].label} chip`);
      } else {
        s.chips[i] = t;
        s.last = { pid, i, card };
        const lines = findLines(s, i, t);
        lines.forEach(L => { (s.lines[t] = s.lines[t] || []).push(L); L.forEach(x => { s.locked[x] = true; }); });
        s.log.unshift(`${ctx.name(pid)} played ${s.real && isJack(card) ? 'a two-eyed jack' : `${label(card)}${isJack(card) ? ' (wild)' : ''}`}` + (lines.length ? ` and made ${lines.length > 1 ? lines.length + ' lines' : 'a line'}! 🎉` : ''));
        const need = goal(s);
        if ((s.lines[t] || []).length >= need) { s.phase = 'over'; s.winner = t; s.log.unshift(`${TEAMS[t].label} team wins!`); return; }
      }
      if (!s.real) deal(s, ctx, pid);
      s.log = s.log.slice(0, 8);
      nextTurn(s, ctx);
      return;
    }
  },

  tv(s, ctx) {
    if (s.phase === 'setup') {
      return { title: 'Lineup', components: [
        { t: 'big', label: 'Lineup', text: '🟦 Five in a row, with cards', sub: 'Play a card from your phone to put your team’s chip on a matching space. ★ corners count for everyone. Two-eyed jacks (♦ ♣) go anywhere; one-eyed jacks (♠ ♥) remove an opponent chip. Make 5 in a row!' },
        C.setting(s), s.real ? { t: 'banner', cls: 'info', text: `Shuffle two decks together, without jokers, and deal ${HAND[Math.min(12, Math.max(2, s.pids.length))]} cards each` } : null,
        { t: 'seg', label: 'Teams', items: [2, 3].map(v => ({ label: `${v} teams`, sub: `win with ${goal(Object.assign({}, s, { teams: v })) === 1 ? '1 line' : goal(Object.assign({}, s, { teams: v })) + ' lines'}`, selected: s.teams === v, act: { type: 'teams', value: v } })) },
        { t: 'seg', label: 'Time per turn', items: TIMES.map(v => ({ label: v ? `${v} sec` : 'No limit', selected: s.secs === v, act: { type: 'secs', value: v } })) },
        { t: 'list', title: 'Teams (sit so teams alternate)', items: s.pids.map((p, i) => ({ text: ctx.name(p), color: TEAMS[i % s.teams].color, right: TEAMS[i % s.teams].label })) },
        { t: 'buttons', items: [{ label: s.real ? 'Start' : 'Deal', cls: 'primary', act: { type: 'begin' } }] },
      ].filter(Boolean) };
    }
    const cur = current(s);                              // hands are secret: nothing here may depend on s.sel or s.hands
    const teamsList = { t: 'list', items: TEAMS.slice(0, s.teams).map((T, t) => ({ text: `${T.label}: ${s.pids.filter(p => s.team[p] === t).map(ctx.name).join(', ')}`, color: T.color, right: `${(s.lines[t] || []).length} / ${s.teams === 2 ? 2 : 1} lines` })) };
    const head = s.phase === 'over'
      ? { t: 'big', label: 'Game over', text: `🏆 ${TEAMS[s.winner].label} team wins!`, color: TEAMS[s.winner].color }
      : { t: 'big', label: `${TEAMS[s.team[cur]].label} team’s turn`, text: ctx.name(cur), sub: 'Choosing a card…', color: TEAMS[s.team[cur]].color };
    return { title: 'Lineup', components: [
      { t: 'row', children: [[boardComp(s, null, null, true)], [head, s.phase === 'play' && s.turnEnds ? { t: 'timer', endsAt: s.turnEnds, big: true } : null, teamsList, { t: 'list', title: 'Moves', items: s.log.slice(0, 5).map(x => ({ text: x })) },
        s.phase === 'play' ? { t: 'buttons', small: true, items: [{ label: `Skip ${ctx.name(cur)}`, cls: 'ghost', act: { type: 'skip', who: cur } }] } : null]] },
      s.phase === 'over' ? { t: 'buttons', items: [{ label: 'New game', cls: 'primary', act: { type: 'again' } }] } : null,
    ] };
  },

  phone(s, pid, ctx) {
    if (s.phase === 'setup') {
      const i = s.pids.indexOf(pid), T = TEAMS[i % s.teams];
      return { title: 'Lineup', components: [{ t: 'big', label: 'Your team', text: T.label, sub: 'Waiting for the deal…', color: T.color }].concat(ctx.isHost(pid) ? [C.setting(s), { t: 'buttons', items: [{ label: 'Deal', cls: 'primary', act: { type: 'begin' } }] }] : []) };
    }
    const T = TEAMS[s.team[pid]], hand = s.hands[pid] || [], myTurn = s.phase === 'play' && current(s) === pid;
    const k = s.sel[pid] != null ? s.sel[pid] : s.real ? 0 : s.sel[pid], card = s.phase === 'play' && k != null ? hand[k] : null, who = ctx.name(current(s));
    const tg = card ? targets(s, pid, card) : [], ab = spots(s, pid, card);
    const comps = [];
    if (s.phase === 'over') comps.push({ t: 'big', label: 'Game over', text: s.winner === s.team[pid] ? 'Your team wins! 🏆' : `${TEAMS[s.winner].label} wins`, color: TEAMS[s.winner].color });
    else {
      comps.push({ t: 'big', cls: myTurn ? 'go' : 'wait', label: `You’re ${T.label}`, text: myTurn ? 'Your turn!' : `${who}’s turn`, color: myTurn ? T.color : undefined,
        sub: s.real ? (myTurn ? 'Play a real card, then show us where it goes' : 'Have your card ready') : myTurn ? (card ? '' : 'Tap a card to pick it up') : 'Plan ahead: tap a card to see where it goes' });
      if (myTurn && s.turnEnds) comps.push({ t: 'timer', endsAt: s.turnEnds });
    }
    comps.push({ t: 'hand', big: true, dim: !myTurn, items: hand.map((c, j) => ({ label: s.real ? ['Card', 'J♦ J♣', 'J♠ J♥'][j] : label(c), red: /[HD]$/.test(c), sub: twoEyed(c) ? 'anywhere' : oneEyed(c) ? 'remove' : isDead(s, c) ? 'dead' : '', selected: j === k, act: s.phase === 'play' ? { type: 'select', card: j } : null })) });
    if (card) {
      if (isDead(s, card)) comps.push({ t: 'banner', cls: 'warn', text: `Both ${label(card)} spaces are taken` });
      else if (!tg.length) comps.push({ t: 'banner', cls: 'warn', text: oneEyed(card) ? 'No opponent chips to remove yet' : `${label(card)} has nowhere to go` });
      else if (ab.length) {
        comps.push({ t: 'h', text: `Where does ${label(card)} go?`, sub: myTurn ? 'Only you can see this. The TV shows it once you play.' : 'Only you can see this. You can place it when it’s your turn.' });
        comps.push({ t: 'buttons', items: ab.map((i, n) => ({ label: ab.length > 1 ? `Spot ${letter(n)}` : 'Place it', sub: `row ${Math.floor(i / 10) + 1}, column ${i % 10 + 1}`, cls: myTurn ? 'primary' : '', act: { type: 'play', i } })) });
      } else comps.push({ t: 'h', text: oneEyed(card) ? 'Tap a chip to remove it' : card === '*' ? 'Tap the space on your card' : 'Tap any glowing space', sub: card === '*' ? 'Then draw a new card. If both its spaces are taken, swap it for another first.' : oneEyed(card) ? 'One-eyed jacks take away an opponent’s chip.' : 'Two-eyed jacks go anywhere.' });
      if (myTurn && isDead(s, card) && !s.deadUsed) comps.push({ t: 'buttons', items: [{ label: `Swap dead ${label(card)} for a new card`, cls: 'primary', act: { type: 'dead', card: k } }] });
    } else if (myTurn && !s.played[pid]) comps.push({ t: 'banner', cls: 'info', text: '💡 Tap a card, then pick a spot. Your chip lands on the matching card on the TV. Five in a row scores.' });
    // a picked card shows its spaces on this phone only; otherwise the board is here just if you ask for it
    const aim = !!card && tg.length > 0, show = aim || s.board1[pid] || s.phase === 'over';
    if (show) comps.push(boardComp(s, tg, { type: 'play' }, false, !!ab.length));
    if (!aim && s.phase === 'play') comps.push({ t: 'buttons', small: true, items: [{ label: show ? 'Hide the board' : '🗺️ View board', cls: 'ghost', act: { type: 'board' } }] });
    if (s.phase === 'play' && ctx.isHost(pid) && !myTurn) comps.push({ t: 'buttons', small: true, items: [{ label: `Skip ${who}’s turn (VIP)`, cls: 'ghost', act: { type: 'skip', who: current(s) }, confirm: `Skip ${who}’s turn?` }] });
    return { title: myTurn ? 'Your turn!' : 'Lineup', components: comps };
  },
};

function boardComp(s, highlight, act, big, letters) {
  return { t: 'cboard', big, cells: s.board.map((c, i) => ({
    label: label(c), red: c ? /[HD]$/.test(c) : false, corner: !c,
    chip: s.chips[i] != null ? TEAMS[s.chips[i]].color : null, locked: s.locked[i],
    last: !!(s.last && s.last.i === i), hl: !!(highlight && highlight.includes(i)), mark: letters && highlight && highlight.length > 1 && highlight.includes(i) ? letter(highlight.indexOf(i)) : undefined,
    act: act && highlight && highlight.includes(i) ? Object.assign({ i }, act) : null,
  })) };
}
