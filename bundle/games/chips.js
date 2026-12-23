// Chip Bank: you have real cards but no chips. Phones are everyone's stack; the TV shows the pot.
// Modes: Poker (Texas Hold'em style blinds and betting rounds, side pots) and Teen Patti (boot, blind/seen, chaal, show).
const STREETS = ['Pre-flop', 'Flop', 'Turn', 'River'];

const clone = (o) => JSON.parse(JSON.stringify(o));

const BJ = require('./chips-blackjack');
const RL = require('./chips-roulette');
function seats(s) { return s.pids.filter(p => !s.out[p]); }
function nextSeat(s, from, ok) {
  const n = s.pids.length, start = s.pids.indexOf(from);
  for (let k = 1; k <= n; k++) { const p = s.pids[(start + k) % n]; if (ok(p)) return p; }
  return null;
}
function inHand(h) { return Object.keys(h.total).filter(p => !h.folded[p]); }
function canAct(s, h, p) { return !h.folded[p] && !h.allIn[p]; }
function potTotal(h) { return Object.values(h.total).reduce((a, b) => a + b, 0); }

function put(s, h, p, amount) {
  const a = Math.max(0, Math.min(amount, s.chips[p]));
  s.chips[p] -= a; h.bet[p] = (h.bet[p] || 0) + a; h.total[p] = (h.total[p] || 0) + a;
  if (s.chips[p] === 0) h.allIn[p] = true;
  if (a > 0) sfx(s, h.allIn[p] ? 'allin' : 'bet', p);
  return a;
}
// sound cue for the TV (and the phones involved): the client plays it when n goes up
function sfx(s, kind, who, to) {
  const n = (s.sfx ? s.sfx.n : 0) + 1;
  // several chips moving in one action (e.g. everyone paying the boot): keep the biggest sound
  const rank = { knock: 0, fold: 0, bet: 1, allin: 2, win: 3 };
  if (s.sfx && s.sfx.at === s.sfxAt && rank[s.sfx.kind] > rank[kind]) { s.sfx.n = n; return; }
  s.sfx = { n, kind, who: who || null, to: to || [], at: s.sfxAt };
}
const H = { put: (...a) => put(...a), log: (...a) => log(...a), sfx: (...a) => sfx(...a), endHand: (...a) => endHand(...a), startHand: (...a) => startHand(...a) };
function log(s, ctx, text) { s.log.unshift(text); s.log = s.log.slice(0, 10); }

// Build main pot + side pots. Side pots only form around all-in players: in Teen Patti seen players
// pay double, so unequal amounts are normal and everyone still in plays for the whole pot.
function buildPots(s, h) {
  const live = inHand(h), all = Object.keys(h.total);
  const top = Math.max(0, ...all.map(p => h.total[p]));
  const levels = [...new Set(live.filter(p => h.allIn[p]).map(p => h.total[p]).concat([top]))].sort((a, b) => a - b);
  const pots = [];
  let prev = 0;
  for (const L of levels) {
    let amount = 0;
    for (const p of all) amount += Math.max(0, Math.min(h.total[p], L) - prev);
    const eligible = live.filter(p => !h.allIn[p] || h.total[p] >= L);
    if (amount > 0) {
      const last = pots[pots.length - 1];
      if (last && (!eligible.length || last.eligible.length === eligible.length)) last.amount += amount;
      else pots.push({ amount, eligible });
    }
    prev = L;
  }
  return pots;
}

function startHand(s, ctx) {
  const players = s.pids.filter(p => !s.out[p] && s.chips[p] > 0);
  if (players.length < (s.mode === 'roulette' ? 1 : 2)) { s.phase = 'between'; s.notice = 'Need at least 2 players with chips. The VIP can give a rebuy with “Adjust chips”.'; return; }
  s.handNo++;
  s.dealer = nextSeat(s, s.dealer || s.pids[s.pids.length - 1], p => players.includes(p));
  if (s.mode === 'blackjack') return BJ.start(s, ctx, H, players);
  if (s.mode === 'roulette') return RL.start(s, ctx, H, players);
  const h = { total: {}, bet: {}, folded: {}, allIn: {}, acted: {}, seen: {}, street: 0, currentBet: 0, minRaise: 0, turn: null, pots: null, potIdx: 0, pick: [] };
  players.forEach(p => { h.total[p] = 0; h.bet[p] = 0; });
  s.hand = h;
  s.phase = 'hand';
  const live = (p) => players.includes(p);
  if (s.mode === 'poker') {
    const bb = s.settings.bb, sb = Math.max(1, Math.floor(bb / 2));
    const sbP = players.length === 2 ? s.dealer : nextSeat(s, s.dealer, live);
    const bbP = nextSeat(s, sbP, live);
    put(s, h, sbP, sb); put(s, h, bbP, bb);
    h.sb = sbP; h.bb = bbP;
    h.currentBet = bb; h.minRaise = bb;
    h.turn = nextSeat(s, bbP, p => live(p) && canAct(s, h, p));
    log(s, ctx, `Hand ${s.handNo}: ${ctx.name(s.dealer)} deals. Blinds ${sb}/${bb}.`);
    if (!h.turn || needsNoAction(s, h)) return advanceStreet(s, ctx);
  } else {
    const boot = s.settings.boot;
    players.forEach(p => put(s, h, p, boot));
    h.stake = boot;
    Object.keys(h.bet).forEach(p => { h.bet[p] = 0; });
    h.turn = nextSeat(s, s.dealer, p => live(p) && canAct(s, h, p));
    log(s, ctx, `Hand ${s.handNo}: ${ctx.name(s.dealer)} deals. Boot ${boot} each.`);
    checkTeenPattiEnd(s, ctx);
  }
}

function needsNoAction(s, h) {
  const actors = inHand(h).filter(p => canAct(s, h, p));
  return actors.length === 0 || (actors.length === 1 && (h.bet[actors[0]] || 0) >= h.currentBet);
}

// ----- poker flow -----
function afterPokerAction(s, ctx, p) {
  const h = s.hand;
  h.acted[p] = true;
  if (inHand(h).length === 1) return toPayout(s, ctx);
  const next = nextSeat(s, p, q => h.total[q] !== undefined && canAct(s, h, q) && (!h.acted[q] || (h.bet[q] || 0) < h.currentBet));
  if (next) { h.turn = next; return; }
  advanceStreet(s, ctx);
}

function advanceStreet(s, ctx) {
  const h = s.hand;
  while (true) {
    if (h.street >= 3) return toPayout(s, ctx);
    h.street++;
    Object.keys(h.bet).forEach(p => { h.bet[p] = 0; });
    h.acted = {}; h.currentBet = 0; h.minRaise = s.settings.bb;
    const actors = inHand(h).filter(p => canAct(s, h, p));
    if (actors.length >= 2) {
      h.turn = nextSeat(s, s.dealer, q => h.total[q] !== undefined && canAct(s, h, q));
      log(s, ctx, `— ${STREETS[h.street]} — deal the cards. Pot ${potTotal(h)}`);
      return;
    }
    // everyone (but one) is all-in: just deal the rest of the board
    log(s, ctx, `— ${STREETS[h.street]} — (no more betting)`);
  }
}

// ----- teen patti flow -----
function tpCost(h, p, raise) { return h.stake * (h.seen[p] ? 2 : 1) * (raise ? 2 : 1); }
function checkTeenPattiEnd(s, ctx) {
  const h = s.hand;
  if (inHand(h).length === 1) return toPayout(s, ctx);
  if (inHand(h).filter(p => canAct(s, h, p)).length <= 1) { log(s, ctx, 'Everyone else is all-in: show cards!'); return toPayout(s, ctx); }
}
function afterTpAction(s, ctx, p) {
  const h = s.hand;
  if (inHand(h).length === 1 || inHand(h).filter(q => canAct(s, h, q)).length <= 1) return checkTeenPattiEnd(s, ctx);
  h.turn = nextSeat(s, p, q => h.total[q] !== undefined && canAct(s, h, q));
}

// ----- payout -----
function toPayout(s, ctx) {
  const h = s.hand;
  h.turn = null;
  h.pots = buildPots(s, h);
  h.potIdx = 0; h.pick = [];
  s.phase = 'payout';
  // a pot with a single eligible player pays automatically
  autoPay(s, ctx);
}
function autoPay(s, ctx) {
  const h = s.hand;
  while (h.potIdx < h.pots.length && h.pots[h.potIdx].eligible.length === 1) {
    const pot = h.pots[h.potIdx], w = pot.eligible[0];
    s.chips[w] += pot.amount; sfx(s, 'win', null, [w]);
    log(s, ctx, h.pots.length > 1 && h.potIdx === h.pots.length - 1 ? `↩︎ ${ctx.name(w)} gets back ${pot.amount} nobody could match` : `💰 ${ctx.name(w)} wins ${pot.amount}${h.pots.length > 1 ? ` (${potName(h, h.potIdx)})` : ''}`);
    h.potIdx++;
  }
  if (h.potIdx >= h.pots.length) endHand(s, ctx);
}
function potName(h, i) { return h.pots.length === 1 ? 'the pot' : i === 0 ? 'main pot' : `side pot ${i}`; }
function payPot(s, ctx, winners) {
  const h = s.hand, pot = h.pots[h.potIdx];
  const order = s.pids.filter(p => winners.includes(p));
  const share = Math.floor(pot.amount / order.length);
  let rem = pot.amount - share * order.length;
  // odd chips go to the first winner after the dealer
  const firstAfterDealer = nextSeat(s, s.dealer, q => order.includes(q));
  order.forEach(p => { s.chips[p] += share; });
  sfx(s, 'win', null, order);
  if (rem) s.chips[firstAfterDealer] += rem;
  log(s, ctx, `💰 ${order.map(ctx.name).join(' & ')} ${order.length > 1 ? 'split' : 'wins'} ${pot.amount} (${potName(h, h.potIdx)})`);
  h.potIdx++; h.pick = [];
  autoPay(s, ctx);
}
function endHand(s, ctx) {
  s.phase = 'between';
  s.pids.forEach(p => { if (s.chips[p] === 0 && !s.out[p]) log(s, ctx, `${ctx.name(p)} is out of chips (host can give a rebuy)`); });
}

// ----- views -----
function statusOf(s, p) {
  const h = s.hand;
  if (s.out[p]) return 'sitting out';
  if (!h || h.total[p] === undefined) return s.chips[p] === 0 ? 'no chips' : '';
  if (h && h.bj) return BJ.status(s, p);
  if (h && h.rl) return RL.status(s, p);
  const tags = [];
  if (p === s.dealer) tags.push('Dealer');
  if (s.mode === 'poker' && p === h.sb) tags.push('SB');
  if (s.mode === 'poker' && p === h.bb) tags.push('BB');
  if (h.folded[p]) tags.push(s.mode === 'poker' ? 'folded' : 'packed');
  else if (h.allIn[p]) tags.push('ALL-IN');
  if (s.mode === 'teenpatti' && !h.folded[p]) tags.push(h.seen[p] ? 'seen 👀' : 'blind 🙈');
  return tags.join(' · ');
}
function seatList(s, ctx) {
  const h = s.hand;
  return { t: 'list', items: s.pids.map(p => ({
    text: ctx.name(p) + (p === s.dealer ? ' Ⓓ' : ''), color: ctx.color(p), sub: statusOf(s, p),
    right: (h && (s.phase === 'hand') && h.bet[p] ? `bet ${h.bet[p]} · ` : '') + s.chips[p],
    cls: (h && h.turn === p && s.phase === 'hand' ? 'hl' : '') + (s.out[p] || (h && h.folded[p] && s.phase !== 'between') ? ' muted' : ''),
  })) };
}
// the table seen from above: everyone's stack, bets in front, the pot in the middle
function tableComp(s, ctx, viewer) {
  const h = s.hand, inHandPhase = s.phase === 'hand' && h;
  const seats = s.pids.map(p => {
    let bet = 0;
    if (inHandPhase) bet = h.bj ? (h.total[p] || 0) : s.mode === 'poker' ? (h.bet[p] || 0) : 0;
    const tags = statusOf(s, p).split(' · ').filter(t => t && t !== 'Dealer' && t !== 'Dealer · bank').join(' · ');
    return {
      name: ctx.name(p), color: ctx.color(p), chips: s.chips[p] != null ? s.chips[p] : s.settings.start, bet,
      tags: (h && h.bj && p === s.dealer && s.phase === 'hand' && s.settings.bank === 'dealer' ? 'bank' : '') + (s.out[p] ? 'sitting out' : tags),
      turn: !!(inHandPhase && h.turn === p), dim: !!(s.out[p] || (h && (s.phase === 'hand' || s.phase === 'payout') && h.folded && h.folded[p])),
      me: p === viewer, dealer: p === s.dealer && s.phase !== 'setup',
    };
  });
  const onTable = s.pids.reduce((a, p) => a + (s.chips[p] != null ? s.chips[p] : s.settings.start), 0) + (h && (s.phase === 'hand' || s.phase === 'payout') ? potTotal(h) : 0);
  let center;
  if (s.phase === 'setup') center = { label: 'Chip Bank', text: `${s.settings.start.toLocaleString('en-US')} each`, sub: stakeText(s) };
  else if (s.phase === 'hand' && h.rl) center = { label: 'Bets on the layout', amount: potTotal(h), sub: `House ${s.house >= 0 ? '+' : ''}${s.house || 0}` };
  else if (s.phase === 'hand' && h.bj) center = { label: { bets: 'Place bets', play: 'In play', settle: 'Dealer’s turn' }[h.stage], amount: potTotal(h), sub: `Min bet ${s.settings.minbet}${s.settings.bank === 'house' ? ` · house ${s.house >= 0 ? '+' : ''}${s.house || 0}` : ''}` };
  else if (s.phase === 'hand' && s.mode === 'poker') {
    center = { label: `Pot · ${STREETS[h.street]}`, amount: potTotal(h), sub: h.currentBet ? `Current bet ${h.currentBet}` : 'No bet yet' };
  } else if (s.phase === 'hand') center = { label: 'Pot', amount: potTotal(h), sub: `Stake ${h.stake} · seen ${h.stake * 2}` };
  else if (s.phase === 'payout') center = { label: `Showdown · ${potName(h, h.potIdx)}`, amount: h.pots[h.potIdx].amount, sub: h.pots.length > 1 ? `${h.pots.length - h.potIdx} pot${h.pots.length - h.potIdx > 1 ? 's' : ''} to award` : 'Show your cards!' };
  else center = { label: `Hand ${s.handNo} done`, text: (s.log.find(l => /wins|split|won|paid/.test(l)) || 'Shuffle up!').replace(/^💰 |^🏦 /, '') };
  center.total = `${onTable.toLocaleString('en-US')} chips on the table`;
  return { t: 'table', seats, center };
}
function stakeText(s) {
  if (s.mode === 'blackjack' || s.mode === 'roulette') return `Min bet ${s.settings.minbet}`;
  return s.mode === 'poker' ? `Blinds ${Math.max(1, Math.floor(s.settings.bb / 2))}/${s.settings.bb}` : `Boot ${s.settings.boot}`;
}
function hostTools(s, ctx, forTV) {
  return [
    { t: 'form', key: 'adjust', fields: [
      { type: 'select', name: 'p', label: 'Adjust chips (rebuy, fix mistakes)', items: s.pids.map(p => ({ value: p, label: `${ctx.name(p)} (${s.chips[p]})` })) },
      { type: 'number', name: 'amt', label: 'Add (use minus to take away)', value: s.settings.start },
    ], submit: { label: 'Apply', act: { type: 'adjust' } }, clear: false },
    { t: 'buttons', items: s.pids.map(p => ({ label: s.out[p] ? `Seat ${ctx.name(p)}` : `Sit out ${ctx.name(p)}`, cls: 'ghost', act: { type: 'sitout', p } })) },
  ];
}
const CYCLES = { start: [500, 1000, 2000, 5000, 10000], bb: [2, 10, 20, 50, 100, 200], boot: [1, 5, 10, 20, 50, 100], minbet: [5, 10, 25, 50, 100] };
const MODES = ['poker', 'teenpatti', 'blackjack', 'roulette'];

// Option rows: every choice visible, the current one highlighted. withStart=false between hands (stacks already dealt).
function settingsPickers(s, withStart = true) {
  const opt = (key, v, label) => ({ label, selected: s.settings[key] === v, act: { type: 'set', key, value: v } });
  const rows = [
    { t: 'seg', label: 'Game', items: [
      { label: '♠️ Poker', sub: 'Blinds, flop, turn, river', selected: s.mode === 'poker', act: { type: 'set', key: 'mode', value: 'poker' } },
      { label: '🃏 Teen Patti', sub: 'Boot, blind or seen, show', selected: s.mode === 'teenpatti', act: { type: 'set', key: 'mode', value: 'teenpatti' } },
      { label: '🂡 Blackjack', sub: 'Beat the dealer to 21', selected: s.mode === 'blackjack', act: { type: 'set', key: 'mode', value: 'blackjack' } },
      { label: '🎡 Roulette', sub: 'Bet on the wheel, house pays', selected: s.mode === 'roulette', act: { type: 'set', key: 'mode', value: 'roulette' } },
    ] },
  ];
  if (withStart) rows.push({ t: 'seg', label: 'Chips each player starts with', items: CYCLES.start.map(v => opt('start', v, v.toLocaleString('en-US'))) });
  if (s.mode === 'roulette') rows.push({ t: 'seg', label: 'Smallest chip', items: CYCLES.minbet.map(v => opt('minbet', v, String(v))) });
  else if (s.mode === 'blackjack') {
    rows.push({ t: 'seg', label: 'Minimum bet', items: CYCLES.minbet.map(v => opt('minbet', v, String(v))) });
    rows.push({ t: 'seg', label: 'Who pays the winners', items: [
      { label: 'The dealer', sub: 'dealer’s chips are the bank; dealer rotates', selected: s.settings.bank === 'dealer', act: { type: 'set', key: 'bank', value: 'dealer' } },
      { label: 'The house', sub: 'an endless bank; the TV keeps score', selected: s.settings.bank === 'house', act: { type: 'set', key: 'bank', value: 'house' } },
    ] });
  } else if (s.mode === 'poker') rows.push({ t: 'seg', label: 'Blinds (small / big)', items: CYCLES.bb.map(v => opt('bb', v, `${Math.max(1, Math.floor(v / 2))} / ${v}`)) });
  else rows.push({ t: 'seg', label: 'Boot (everyone pays this to start a hand)', items: CYCLES.boot.map(v => opt('boot', v, String(v))) });
  return { t: 'card', children: rows };
}
function applySetting(s, m) {
  if (m.key === 'mode') { if (MODES.includes(m.value)) s.mode = m.value; return; }
  if (m.key === 'bank') { if (m.value === 'dealer' || m.value === 'house') s.settings.bank = m.value; return; }
  if (CYCLES[m.key] && CYCLES[m.key].includes(Number(m.value))) s.settings[m.key] = Number(m.value);
}

module.exports = {
  id: 'chips', mood: 'table', name: 'Chip Bank', tagline: 'Chips for Poker, Teen Patti, Blackjack & Roulette (bring cards)', min: 2, max: 14, about: 'No chips? No problem. Every phone becomes a chip stack for poker, Teen Patti, blackjack or roulette. Bring real cards; the TV keeps the pot and whose turn it is.', time: 'As long as you like',

  create(pids, ctx) {
    return { pids, mode: 'poker', settings: { start: 1000, bb: 20, boot: 10, minbet: 10, bank: 'dealer' }, house: 0, chips: {}, out: {}, phase: 'setup', hand: null, handNo: 0, dealer: null, log: [], history: [], notice: null };
  },

  // they keep their chips on the books (they may come back), but sit out and fold any live hand
  remove(s, pid, ctx) {
    s.out[pid] = true;
    const h = s.hand;
    if (s.phase === 'hand' && h && h.bj) { BJ.remove(s, pid, ctx, H); log(s, ctx, `${ctx.name(pid)} left the table`); return; }
    if (s.phase === 'hand' && h && h.rl) { RL.remove(s, pid, ctx); log(s, ctx, `${ctx.name(pid)} left the table`); return; }
    if (s.phase === 'hand' && h && h.total[pid] !== undefined && !h.folded[pid]) {
      h.folded[pid] = true;
      log(s, ctx, `${ctx.name(pid)} left: their hand is folded`);
      if (h.turn === pid) return void (s.mode === 'poker' ? afterPokerAction(s, ctx, pid) : afterTpAction(s, ctx, pid));
      if (inHand(h).length === 1) return void toPayout(s, ctx);
      if (s.mode === 'teenpatti') return void checkTeenPattiEnd(s, ctx);
      if (needsNoAction(s, h) && !inHand(h).some(q => canAct(s, h, q) && (!h.acted[q] || (h.bet[q] || 0) < h.currentBet))) advanceStreet(s, ctx);
    } else log(s, ctx, `${ctx.name(pid)} left the table`);
  },
  keepsRemoved: true,

  action(s, pid, m, ctx) {
    s.sfxAt = (s.sfxAt || 0) + 1;
    const host = ctx.isHost(pid);
    if (m.type === 'undo') {
      if (!host) return 'Only the VIP or TV can undo';
      const prev = s.history.pop();
      if (!prev) return 'Nothing to undo';
      const hist = s.history; Object.keys(s).forEach(k => delete s[k]); Object.assign(s, prev, { history: hist });
      s.log.unshift('↩︎ Undo'); return;
    }
    // snapshot for undo (only real money-moving actions)
    const snapshot = () => { const c = clone(Object.assign({}, s, { history: [] })); s.history.push(c); if (s.history.length > 40) s.history.shift(); };
    s.notice = null;

    if (s.phase === 'setup') {
      if (!host) return 'The VIP sets up the table';
      if (m.type === 'set') { applySetting(s, m); return; }
      if (m.type === 'begin') {
        s.pids.forEach(p => { s.chips[p] = s.settings.start; });
        log(s, ctx, `Everyone gets ${s.settings.start} chips. ${{ poker: 'Poker', teenpatti: 'Teen Patti', blackjack: 'Blackjack', roulette: 'Roulette' }[s.mode]}, ${stakeText(s)}.`);
        startHand(s, ctx);
        return;
      }
      return;
    }
    if (m.type === 'adjust') {
      if (!host) return 'Only the VIP can adjust chips';
      const p = m.values && m.values.p, amt = Math.trunc(Number(m.values && m.values.amt) || 0);
      if (!s.pids.includes(p) || !amt) return 'Pick a player and an amount';
      snapshot();
      s.chips[p] = Math.max(0, s.chips[p] + amt);
      log(s, ctx, `🏦 ${ctx.name(p)} ${amt > 0 ? 'got' : 'lost'} ${Math.abs(amt)} chips (host)`);
      return;
    }
    if (m.type === 'sitout') {
      if (!host) return;
      if (s.phase === 'hand' && s.hand.total[m.p] !== undefined && !s.hand.folded[m.p]) return 'Wait until the hand ends';
      s.out[m.p] = !s.out[m.p]; return;
    }
    if (m.type === 'set' && s.phase === 'between') {
      if (!host) return;
      if (m.key === 'start') return;
      applySetting(s, m); return;
    }
    if (m.type === 'nexthand' && s.phase === 'between') { snapshot(); startHand(s, ctx); return; }
    if (m.type === 'toggleTools') { s.tools = s.tools || {}; s.tools[pid] = !s.tools[pid]; return; }

    const h = s.hand;
    if (s.phase === 'payout') {
      if (m.type === 'pick') {
        const pot = h.pots[h.potIdx];
        if (!pot.eligible.includes(m.p)) return 'That player can’t win this pot';
        h.pick = h.pick.includes(m.p) ? h.pick.filter(x => x !== m.p) : h.pick.concat([m.p]);
        return;
      }
      if (m.type === 'award') {
        if (!h.pick.length) return 'Tap the winner first';
        snapshot(); payPot(s, ctx, h.pick); return;
      }
      return;
    }
    if (s.phase !== 'hand') return;

    if (s.mode === 'blackjack' && h.bj) return BJ.action(s, pid, m, ctx, H, snapshot);
    if (h.rl) {
      if (m.type === 'nexthand' && h.stage === 'result') { snapshot(); H.endHand(s, ctx); if (s.phase === 'between' && !s.notice) startHand(s, ctx); return; }
      return RL.action(s, pid, m, ctx, H, snapshot);
    }
    // teen patti: seeing your cards can happen any time
    if (m.type === 'see' && s.mode === 'teenpatti') {
      if (h.total[pid] === undefined || h.folded[pid] || h.seen[pid]) return;
      snapshot(); h.seen[pid] = true; log(s, ctx, `👀 ${ctx.name(pid)} looked at their cards`); return;
    }
    if (h.turn !== pid) return 'Not your turn';
    snapshot();
    const name = ctx.name(pid);

    if (m.type === 'fold') {
      h.folded[pid] = true; sfx(s, 'fold', pid);
      log(s, ctx, `${name} ${s.mode === 'poker' ? 'folds' : 'packs'}`);
      return s.mode === 'poker' ? afterPokerAction(s, ctx, pid) : afterTpAction(s, ctx, pid);
    }

    if (s.mode === 'poker') {
      const toCall = h.currentBet - (h.bet[pid] || 0);
      if (m.type === 'check') {
        if (toCall > 0) { s.history.pop(); return `You need to call ${toCall}`; }
        log(s, ctx, `${name} checks`); sfx(s, 'knock', pid);
      } else if (m.type === 'call') {
        const a = put(s, h, pid, toCall);
        log(s, ctx, `${name} calls ${a}${h.allIn[pid] ? ' (all-in)' : ''}`);
      } else if (m.type === 'raise' || m.type === 'allin') {
        const maxTo = (h.bet[pid] || 0) + s.chips[pid];
        let to = m.type === 'allin' ? maxTo : Math.floor(Number(m.to != null ? m.to : m.values && m.values.to) || 0);
        const minTo = h.currentBet + h.minRaise;
        if (to > maxTo) to = maxTo;
        if (to < minTo && to < maxTo) { s.history.pop(); return `Minimum raise is to ${minTo}`; }
        if (to <= h.currentBet) { // all-in that doesn't even match: it's a call
          const a = put(s, h, pid, to - (h.bet[pid] || 0));
          log(s, ctx, `${name} calls ${a} (all-in)`);
        } else {
          const raiseBy = to - h.currentBet, wasBet = h.currentBet;
          put(s, h, pid, to - (h.bet[pid] || 0));
          if (raiseBy >= h.minRaise) { h.minRaise = raiseBy; h.acted = {}; }
          else h.acted = Object.fromEntries(Object.entries(h.acted).filter(([q]) => (h.bet[q] || 0) >= to)); // short all-in
          h.currentBet = to;
          log(s, ctx, `${name} ${wasBet === 0 ? 'bets' : 'raises to'} ${to}${h.allIn[pid] ? ' (all-in)' : ''}`);
        }
      } else { s.history.pop(); return; }
      return afterPokerAction(s, ctx, pid);
    }

    // teen patti
    if (m.type === 'chaal' || m.type === 'raise') {
      const raise = m.type === 'raise';
      const cost = tpCost(h, pid, raise);
      const a = put(s, h, pid, cost);
      if (raise && a === cost) h.stake *= 2;
      log(s, ctx, `${name} ${raise ? 'raises' : 'chaal'} ${a}${h.seen[pid] ? '' : ' (blind)'}${h.allIn[pid] ? ' · all-in' : ''}`);
      return afterTpAction(s, ctx, pid);
    }
    if (m.type === 'show') {
      if (inHand(h).length !== 2) { s.history.pop(); return 'Show is only when 2 players are left'; }
      const cost = tpCost(h, pid, false);
      const a = put(s, h, pid, cost);
      log(s, ctx, `${name} pays ${a} and asks for a SHOW 🃏`);
      return toPayout(s, ctx);
    }
    s.history.pop();
  },

  tick(s, ctx) { if (s.phase === 'hand' && s.hand && s.hand.rl) RL.tick(s, ctx, H); },

  tv(s, ctx) {
    const h = s.hand;
    const undo = { t: 'buttons', small: true, items: [{ label: '↩︎ Undo last action', cls: 'ghost', act: { type: 'undo' }, disabled: !s.history.length }] };
    const logList = { t: 'list', title: 'Table log', items: s.log.slice(0, 8).map(x => ({ text: x })) };
    if (s.phase === 'setup') {
      return { title: 'Chip Bank', components: [
        { t: 'big', label: 'Chip Bank', text: '🪙 Bring the cards, we’ll do the chips', sub: 'Deal real cards at the table. Bet on your phones. The TV keeps the pot.' },
        settingsPickers(s),
        s.notice ? { t: 'banner', text: s.notice, cls: 'warn' } : null,
        { t: 'buttons', items: [{ label: 'Deal the first hand', cls: 'primary', act: { type: 'begin' } }] },
        { t: 'p', text: 'Sit in this order, clockwise, like the table below.', cls: 'muted' },
        tableComp(s, ctx, null),
      ] };
    }
    const pot = h ? potTotal(h) : 0;
    let headline;
    if (s.phase === 'hand' && h.rl) {
      headline = RL.headline(s, ctx);
    } else if (s.phase === 'hand' && h.bj) {
      headline = BJ.headline(s, ctx);
    } else if (s.phase === 'hand') {
      const deal = s.mode === 'poker' && h.street > 0 ? ` · Dealer: deal ${['', 'the flop (3 cards)', 'the turn (1 card)', 'the river (1 card)'][h.street]}` : '';
      headline = { t: 'banner', cls: 'info', text: `Hand ${s.handNo} · ${ctx.name(h.turn)} to act${deal}` };
    } else if (s.phase === 'payout') {
      const p = h.pots[h.potIdx];
      headline = { t: 'big', label: 'Showdown', text: `Who wins ${potName(h, h.potIdx)}? (${p.amount})`, sub: 'Show your cards! Then tap the winner on the TV or the VIP’s phone. Tap two for a split.', color: '#ffcc33' };
    } else {
      headline = s.notice ? { t: 'banner', text: s.notice, cls: 'warn' } : { t: 'big', label: `Hand ${s.handNo} done`, text: 'Shuffle up!', sub: `Next dealer: ${ctx.name(nextSeat(s, s.dealer, p => !s.out[p] && s.chips[p] > 0) || s.dealer)}` };
    }
    const pickTiles = s.phase === 'payout' ? [
      { t: 'choice', items: h.pots[h.potIdx].eligible.map(p => ({ label: ctx.name(p), color: ctx.color(p), selected: h.pick.includes(p), act: { type: 'pick', p } })) },
      { t: 'buttons', items: [{ label: h.pick.length > 1 ? `Split between ${h.pick.length}` : 'Award pot', cls: 'primary', disabled: !h.pick.length, act: { type: 'award' } }] },
    ] : [];
    const between = s.phase === 'between' ? [
      { t: 'buttons', items: [{ label: 'Deal next hand', cls: 'primary', act: { type: 'nexthand' } }] },
      settingsPickers(s, false),
    ] : [];
    const bjExtra = s.phase === 'hand' && h.bj ? BJ.tvExtra(s, ctx) : s.phase === 'hand' && h.rl ? RL.tvExtra(s, ctx) : [];
    const houseLine = ((s.mode === 'blackjack' && s.settings.bank === 'house') || s.mode === 'roulette') && s.phase !== 'setup' ? [{ t: 'p', text: `House so far: ${s.house >= 0 ? '+' : ''}${s.house || 0}`, cls: 'muted' }] : [];
    return { title: 'Chip Bank', components: [headline].concat(bjExtra, pickTiles, between, houseLine, [
      tableComp(s, ctx, null),
      logList,
      undo,
      s.phase === 'between' ? { t: 'card', children: hostTools(s, ctx, true) } : null,
    ]) };
  },

  phone(s, pid, ctx) {
    const h = s.hand, host = ctx.isHost(pid);
    const stack = tableComp(s, ctx, pid);
    const hostBits = host ? [
      { t: 'buttons', small: true, items: [
        { label: '↩︎ Undo', cls: 'ghost', act: { type: 'undo' }, disabled: !s.history.length },
        { label: (s.tools && s.tools[pid]) ? 'Hide host tools' : 'Host tools', cls: 'ghost', act: { type: 'toggleTools' } },
      ] },
    ].concat(s.tools && s.tools[pid] ? hostTools(s, ctx) : []) : [];

    if (s.phase === 'setup') {
      return { title: 'Chip Bank', components: host
        ? [{ t: 'h', text: 'Set up the table', sub: 'Everyone needs their real cards. This app handles chips.' }, settingsPickers(s), s.notice ? { t: 'banner', text: s.notice, cls: 'warn' } : null, { t: 'buttons', items: [{ label: 'Deal the first hand', cls: 'primary', act: { type: 'begin' } }] }]
        : [{ t: 'big', text: 'Grab a seat', sub: 'The VIP is setting up the table.' }] };
    }
    if (s.phase === 'payout') {
      const pot = h.pots[h.potIdx];
      const comps = [stack];
      if (host) comps.push(
        { t: 'choice', title: 'Who won? (tap two to split)', items: pot.eligible.map(p => ({ label: ctx.name(p), color: ctx.color(p), selected: h.pick.includes(p), act: { type: 'pick', p } })) },
        { t: 'buttons', items: [{ label: 'Award pot', cls: 'primary', disabled: !h.pick.length, act: { type: 'award' } }] });
      else comps.push({ t: 'p', text: 'The VIP (or the TV) picks the winner.', cls: 'muted' });
      return { title: 'Showdown', components: comps.concat(hostBits) };
    }
    if (s.phase === 'between') {
      return { title: 'Chip Bank', components: [stack, { t: 'banner', text: s.notice || s.log[0] || 'Hand over', cls: s.notice ? 'warn' : '' }, { t: 'buttons', items: [{ label: 'Deal next hand', cls: 'primary', act: { type: 'nexthand' } }] }].concat(hostBits) };
    }

    if (h.bj) return { title: 'Blackjack', components: [stack].concat(BJ.phone(s, pid, ctx), hostBits) };
    if (h.rl) return { title: 'Roulette', components: RL.phone(s, pid, ctx).concat([stack], hostBits) };
    // in a hand
    const comps = [stack];
    const playing = h.total[pid] !== undefined;
    const status = statusOf(s, pid);
    if (!playing) comps.push({ t: 'banner', text: s.out[pid] ? 'You’re sitting out this hand.' : 'You’re not in this hand.' });
    else if (h.folded[pid]) comps.push({ t: 'banner', text: s.mode === 'poker' ? 'You folded.' : 'You packed.' });
    else if (h.allIn[pid]) comps.push({ t: 'banner', text: 'You’re ALL-IN. Sit tight!', cls: 'warn' });
    else if (h.turn === pid) {
      if (s.mode === 'poker') {
        const toCall = h.currentBet - (h.bet[pid] || 0);
        const maxTo = (h.bet[pid] || 0) + s.chips[pid];
        const minTo = Math.min(maxTo, h.currentBet + h.minRaise);
        const pot = potTotal(h);
        const afterCall = pot + toCall; // pot-sized raise = call, then raise by the whole pot
        const sizes = [[minTo, 'minimum'], [h.currentBet + Math.floor(afterCall / 2), '½ pot'], [h.currentBet + afterCall, 'pot']];
        const seenTo = new Set();
        const quick = sizes.filter(([x]) => x >= minTo && x < maxTo && !seenTo.has(x) && seenTo.add(x));
        comps.push({ t: 'banner', text: `Your turn · ${STREETS[h.street]}`, cls: 'good' });
        comps.push({ t: 'buttons', items: [
          { label: 'Fold', cls: 'danger', act: { type: 'fold' } },
          toCall > 0 ? { label: `Call ${Math.min(toCall, s.chips[pid])}`, cls: 'good', act: { type: 'call' } } : { label: 'Check', cls: 'good', act: { type: 'check' } },
        ] });
        if (maxTo > h.currentBet) {
          comps.push({ t: 'choice', title: h.currentBet ? 'Raise to' : 'Bet', items: quick.map(([x, sub]) => ({ label: String(x), sub, act: { type: 'raise', to: x } })).concat([{ label: `All-in ${maxTo}`, cls: 'danger', act: { type: 'allin' }, confirm: `Go all-in for ${s.chips[pid]}?` }]) });
          comps.push({ t: 'form', key: 'raise', fields: [{ type: 'number', name: 'to', label: `Custom: raise to (min ${minTo})`, min: minTo, max: maxTo }], submit: { label: 'Raise', act: { type: 'raise' } } });
        }
      } else {
        const chaal = tpCost(h, pid, false), raise = tpCost(h, pid, true);
        comps.push({ t: 'banner', text: `Your turn · you are ${h.seen[pid] ? 'SEEN 👀' : 'BLIND 🙈'}`, cls: 'good' });
        comps.push({ t: 'buttons', items: [
          { label: 'Pack', cls: 'danger', act: { type: 'fold' } },
          { label: `Chaal ${Math.min(chaal, s.chips[pid])}`, cls: 'good', act: { type: 'chaal' } },
          { label: `Raise ${Math.min(raise, s.chips[pid])}`, act: { type: 'raise' } },
        ] });
        if (inHand(h).length === 2) comps.push({ t: 'buttons', items: [{ label: `Show (${Math.min(chaal, s.chips[pid])})`, cls: 'primary', act: { type: 'show' }, confirm: 'Pay and ask for a show?' }] });
      }
    } else {
      comps.push({ t: 'banner', text: `${ctx.name(h.turn)} to act`, cls: 'info' });
    }
    if (s.mode === 'teenpatti' && playing && !h.folded[pid] && !h.seen[pid]) {
      comps.push({ t: 'buttons', items: [{ label: '👀 See my cards', act: { type: 'see' }, confirm: 'Mark yourself as seen? You’ll pay double from now on.' }] });
    }

    return { title: h.turn === pid ? 'Your turn!' : 'Chip Bank', components: comps.concat(hostBits) };
  },
};
