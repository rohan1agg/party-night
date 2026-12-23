// Blackjack mode for Chip Bank. Real cards at the table; the app only moves chips.
// Flow: bets -> (cards dealt at the table) -> play (double / split / surrender on phones) -> settle (dealer marks each hand).
// Who pays: 'dealer' = the dealer's own chips are the bank (dealer rotates each hand), 'house' = an endless house bank.

const rule = require('../variants').of('chips');
const RESULTS = {
  win: { label: 'Win', sub: 'paid 1:1', mult: 2 },
  bj: { label: 'Blackjack', sub: 'paid 3:2', mult: 2.5 },
  push: { label: 'Push', sub: 'bet back', mult: 1 },
  lose: { label: 'Lose', sub: '', mult: 0 },
};
const BJ = { '3:2': 2.5, '6:5': 2.2, '2:1': 3 };
const mult = (s, r) => (r === 'bj' ? BJ[rule(s, 'bj')] : RESULTS[r].mult);
const MAX_HANDS = 4;

function bettors(s) { return Object.keys(s.hand.hands); }
function isDealerSide(s, pid, ctx) { return pid === s.dealer || ctx.isHost(pid); }
function handTotal(hs) { return hs.reduce((a, x) => a + x.bet, 0); }

function start(s, ctx, H, players) {
  const h = { bj: true, stage: 'bets', total: {}, bet: {}, folded: {}, allIn: {}, ready: {}, done: {}, hands: {}, turn: null };
  players.filter(p => p !== s.dealer).forEach(p => { h.hands[p] = []; h.total[p] = 0; h.bet[p] = 0; });
  s.hand = h;
  s.phase = 'hand';
  H.log(s, ctx, `Hand ${s.handNo}: ${ctx.name(s.dealer)} deals${s.settings.bank === 'dealer' ? ' and is the bank' : ''}. Min bet ${s.settings.minbet}.`);
}

function placeBet(s, h, H, pid, amount) {
  // replace any earlier bet
  const prev = h.hands[pid].length ? h.hands[pid][0].bet : 0;
  if (prev) { s.chips[pid] += prev; h.total[pid] -= prev; h.bet[pid] -= prev; h.allIn[pid] = false; }
  h.hands[pid] = [];
  if (amount > 0) { const a = H.put(s, h, pid, amount); h.hands[pid] = [{ bet: a, doubled: false, surrendered: false, result: null }]; }
}

function goToPlay(s, ctx, H) {
  const h = s.hand;
  // players who never bet sit this hand out
  bettors(s).forEach(p => { if (!h.hands[p].length) { delete h.hands[p]; delete h.total[p]; delete h.bet[p]; } });
  if (!bettors(s).length) { H.log(s, ctx, 'Nobody bet. New hand.'); s.phase = 'between'; return; }
  h.stage = 'play';
  H.log(s, ctx, `Bets are in (${bettors(s).map(p => `${ctx.name(p)} ${h.total[p]}`).join(', ')}). Deal the cards!`);
}

function maybeSettleStage(s, ctx, H) {
  const h = s.hand;
  if (bettors(s).every(p => h.done[p])) { h.stage = 'settle'; H.log(s, ctx, 'Everyone’s done. Dealer: play your hand, then mark each result.'); }
}

function payOut(s, ctx, H) {
  const h = s.hand;
  const bankIsDealer = s.settings.bank === 'dealer';
  let bankNet = 0; // what the bank gains (+) or pays (-)
  const owed = []; // [pid, amount to return to the player]
  bettors(s).forEach(p => h.hands[p].forEach(x => {
    const back = x.surrendered ? Math.floor(x.bet / 2) : Math.floor(x.bet * mult(s, x.result));
    owed.push([p, back, x]);
    bankNet += x.bet - back;
  }));
  // the dealer's chips may not cover everything: pay winners in order until the bank is empty
  let bank = bankIsDealer ? s.chips[s.dealer] + owed.reduce((a, [, , x]) => a + x.bet, 0) : Infinity;
  const winners = [];
  const lines = [];
  owed.forEach(([p, back, x]) => {
    const pay = Math.min(back, bank);
    bank -= pay;
    s.chips[p] += pay;
    const net = pay - x.bet;
    if (net > 0) winners.push(p);
    if (pay < back) lines.push(`${ctx.name(p)} was short-paid ${back - pay} (the bank ran dry)`);
    lines.push(`${ctx.name(p)} ${x.surrendered ? 'surrendered' : RESULTS[x.result].label.toLowerCase()} ${net >= 0 ? '+' : ''}${net}`);
  });
  if (bankIsDealer) s.chips[s.dealer] = bank;
  else s.house = (s.house || 0) + bankNet;
  lines.reverse().forEach(l => H.log(s, ctx, l));
  H.log(s, ctx, bankIsDealer
    ? `🏦 ${ctx.name(s.dealer)} (dealer) ${bankNet >= 0 ? 'won' : 'paid out'} ${Math.abs(bankNet)}`
    : `🏦 House ${bankNet >= 0 ? 'won' : 'paid'} ${Math.abs(bankNet)} (house total ${s.house >= 0 ? '+' : ''}${s.house})`);
  if (winners.length) H.sfx(s, 'win', null, winners.concat(bankIsDealer && bankNet > 0 ? [s.dealer] : []));
  else if (bankIsDealer && bankNet > 0) H.sfx(s, 'win', null, [s.dealer]);
  H.endHand(s, ctx);
}

function action(s, pid, m, ctx, H, snapshot) {
  const h = s.hand;
  const mine = h.hands[pid];
  if (h.stage === 'bets') {
    if (m.type === 'bjbet') {
      if (!mine) return pid === s.dealer ? 'You’re the dealer this hand' : 'You’re not in this hand';
      const amt = Math.floor(Number(m.amount != null ? m.amount : m.values && m.values.amount) || 0);
      const have = s.chips[pid] + (mine.length ? mine[0].bet : 0);
      if (amt < s.settings.minbet && amt < have) return `Minimum bet is ${s.settings.minbet}`;
      if (amt > have) return `You only have ${have}`;
      snapshot(); placeBet(s, h, H, pid, amt); h.ready[pid] = true;
      if (bettors(s).every(p => h.ready[p])) goToPlay(s, ctx, H);
      return;
    }
    if (m.type === 'bjsitout' && mine) { snapshot(); placeBet(s, h, H, pid, 0); h.ready[pid] = true; if (bettors(s).every(p => h.ready[p])) goToPlay(s, ctx, H); return; }
    if (m.type === 'bjdeal') {
      if (!isDealerSide(s, pid, ctx)) return 'Only the dealer or the VIP can start the deal';
      if (!bettors(s).some(p => h.hands[p].length)) return 'Nobody has bet yet';
      snapshot(); goToPlay(s, ctx, H); return;
    }
    return;
  }
  if (h.stage === 'play') {
    if (m.type === 'bjdone') {
      if (!mine) return;
      snapshot(); h.done[pid] = true; maybeSettleStage(s, ctx, H); return;
    }
    if (m.type === 'bjundone') { if (mine) { h.done[pid] = false; } return; }
    if (m.type === 'bjskip') {
      if (!isDealerSide(s, pid, ctx)) return;
      snapshot(); bettors(s).forEach(p => { h.done[p] = true; }); maybeSettleStage(s, ctx, H); return;
    }
    if (!mine || h.done[pid]) return;
    const x = mine[Number(m.i)];
    if (!x) return;
    if (x.surrendered) return 'That hand was surrendered';
    if (m.type === 'bjdouble') {
      if (x.doubled) return 'Already doubled';
      if (s.chips[pid] < x.bet) return `Doubling needs ${x.bet} more chips`;
      snapshot(); const a = H.put(s, h, pid, x.bet); x.bet += a; x.doubled = true;
      H.log(s, ctx, `${ctx.name(pid)} doubles down (${x.bet})${mine.length > 1 ? ` on hand ${Number(m.i) + 1}` : ''}: one more card`);
      return;
    }
    if (m.type === 'bjsplit') {
      if (mine.length >= MAX_HANDS) return `At most ${MAX_HANDS} hands`;
      if (x.doubled) return 'Can’t split a doubled hand';
      if (s.chips[pid] < x.bet) return `Splitting needs ${x.bet} more chips`;
      snapshot(); const a = H.put(s, h, pid, x.bet);
      mine.splice(Number(m.i) + 1, 0, { bet: a, doubled: false, surrendered: false, result: null });
      H.log(s, ctx, `${ctx.name(pid)} splits: now ${mine.length} hands`);
      return;
    }
    if (m.type === 'bjsurrender') {
      if (mine.length > 1 || x.doubled) return 'You can only surrender your first two cards';
      snapshot(); x.surrendered = true; h.done[pid] = true; H.sfx(s, 'fold', pid);
      H.log(s, ctx, `${ctx.name(pid)} surrenders (gets ${Math.floor(x.bet / 2)} back)`);
      maybeSettleStage(s, ctx, H); return;
    }
    return;
  }
  if (h.stage === 'settle') {
    if (!isDealerSide(s, pid, ctx)) return 'The dealer marks the results';
    if (m.type === 'bjresult') {
      const x = h.hands[m.p] && h.hands[m.p][Number(m.i)];
      if (!x || x.surrendered || !RESULTS[m.r]) return;
      x.result = x.result === m.r ? null : m.r; return;
    }
    if (m.type === 'bjall') {
      if (!RESULTS[m.r]) return;
      bettors(s).forEach(p => h.hands[p].forEach(x => { if (!x.surrendered && !x.result) x.result = m.r; })); return;
    }
    if (m.type === 'bjpay') {
      if (bettors(s).some(p => h.hands[p].some(x => !x.surrendered && !x.result))) return 'Mark every hand first';
      snapshot(); payOut(s, ctx, H); return;
    }
  }
}

// a player left mid-hand: take back an unplaced bet, finish their turn
function remove(s, pid, ctx, H) {
  const h = s.hand;
  if (!h || !h.hands[pid]) return;
  if (h.stage === 'bets') {
    placeBet(s, h, H, pid, 0); delete h.hands[pid]; delete h.total[pid]; delete h.bet[pid];
    if (bettors(s).length && bettors(s).every(p => h.ready[p])) goToPlay(s, ctx, H);
    else if (!bettors(s).length) { s.phase = 'between'; }
  } else if (h.stage === 'play') { h.done[pid] = true; maybeSettleStage(s, ctx, H); }
}

function handLabel(hs, i) { return hs.length > 1 ? `Hand ${i + 1}` : 'Your hand'; }
function handTags(x) { return [x.doubled ? 'doubled' : '', x.surrendered ? 'surrendered' : '', x.result ? RESULTS[x.result].label : ''].filter(Boolean).join(' · '); }

function settleGrid(s, ctx) {
  const h = s.hand, comps = [];
  bettors(s).forEach(p => h.hands[p].forEach((x, i) => {
    if (x.surrendered) { comps.push({ t: 'p', text: `${ctx.name(p)}${h.hands[p].length > 1 ? ` hand ${i + 1}` : ''}: surrendered (${x.bet})`, cls: 'muted' }); return; }
    comps.push({ t: 'seg', label: `${ctx.name(p)}${h.hands[p].length > 1 ? ` · hand ${i + 1}` : ''} · bet ${x.bet}${x.doubled ? ' (doubled)' : ''}`,
      items: Object.entries(RESULTS).map(([r, R]) => ({ label: R.label, sub: r === 'bj' ? `paid ${rule(s, 'bj')}` : R.sub, selected: x.result === r, act: { type: 'bjresult', p, i, r } })) });
  }));
  const left = bettors(s).reduce((a, p) => a + h.hands[p].filter(x => !x.surrendered && !x.result).length, 0);
  comps.push({ t: 'buttons', small: true, items: [
    { label: 'Dealer bust: rest win', cls: 'ghost', act: { type: 'bjall', r: 'win' }, disabled: !left },
    { label: 'Rest lose', cls: 'ghost', act: { type: 'bjall', r: 'lose' }, disabled: !left },
    { label: 'Rest push', cls: 'ghost', act: { type: 'bjall', r: 'push' }, disabled: !left },
  ] });
  comps.push({ t: 'buttons', items: [{ label: left ? `Mark ${left} more hand${left > 1 ? 's' : ''}` : 'Pay out', cls: 'primary', disabled: !!left, act: { type: 'bjpay' } }] });
  return { t: 'card', children: comps };
}

function headline(s, ctx) {
  const h = s.hand;
  const bank = s.settings.bank === 'dealer' ? `${ctx.name(s.dealer)} deals and is the bank (${s.chips[s.dealer]})` : `${ctx.name(s.dealer)} deals · the house pays`;
  if (h.stage === 'bets') {
    const ready = bettors(s).filter(p => h.ready[p]).length;
    return { t: 'big', label: `Hand ${s.handNo} · Blackjack`, text: 'Place your bets', sub: `${ready} of ${bettors(s).length} ready · min ${s.settings.minbet} · ${bank}`, color: '#ffcc33' };
  }
  if (h.stage === 'play') {
    const waiting = bettors(s).filter(p => !h.done[p]).map(ctx.name);
    return { t: 'big', label: `Hand ${s.handNo} · Blackjack`, text: `In play ${bettors(s).reduce((a, p) => a + h.total[p], 0)}`, sub: `Dealer: deal two cards each. Hit or stand at the table; double, split or surrender on your phone. Waiting for: ${waiting.join(', ')}`, color: '#ffcc33' };
  }
  return { t: 'big', label: `Hand ${s.handNo} · Blackjack`, text: 'Dealer’s turn', sub: 'Dealer plays their hand (hit to 17), then marks each result.', color: '#ffcc33' };
}

function tvExtra(s, ctx) {
  const h = s.hand;
  if (h.stage === 'bets') return [{ t: 'buttons', small: true, items: [{ label: 'Deal now (skip anyone not ready)', cls: 'ghost', act: { type: 'bjdeal' } }] }];
  if (h.stage === 'play') return [
    { t: 'list', items: bettors(s).map(p => ({ text: ctx.name(p), color: ctx.color(p), sub: h.hands[p].map((x, i) => `${h.hands[p].length > 1 ? `#${i + 1} ` : ''}${x.bet}${handTags(x) ? ' ' + handTags(x) : ''}`).join(' | '), right: h.done[p] ? '✓ done' : 'playing…' })) },
    { t: 'buttons', small: true, items: [{ label: 'Everyone’s done → dealer’s turn', cls: 'ghost', act: { type: 'bjskip' } }] },
  ];
  return [settleGrid(s, ctx)];
}

function phone(s, pid, ctx) {
  const h = s.hand, mine = h.hands[pid], comps = [headline(s, ctx)];
  if (h.stage === 'settle') {
    if (isDealerSide(s, pid, ctx)) comps.push(settleGrid(s, ctx));
    else if (mine) comps.push({ t: 'list', title: 'Your hands', items: mine.map((x, i) => ({ text: `${handLabel(mine, i)} · bet ${x.bet}`, sub: handTags(x) || 'waiting for the dealer' })) });
    return comps;
  }
  if (!mine) {
    comps.push({ t: 'banner', text: pid === s.dealer ? (s.settings.bank === 'dealer' ? 'You’re the dealer and the bank this hand. Deal, then play your hand to 17.' : 'You’re dealing this hand. Deal, then play the dealer’s hand to 17.') : 'You’re not in this hand.', cls: 'info' });
    if (pid === s.dealer && h.stage === 'bets') comps.push({ t: 'buttons', items: [{ label: 'Deal now (skip anyone not ready)', act: { type: 'bjdeal' } }] });
    if (pid === s.dealer && h.stage === 'play') comps.push({ t: 'buttons', items: [{ label: 'Everyone’s done → my turn', act: { type: 'bjskip' } }] });
    return comps;
  }
  if (h.stage === 'bets') {
    const have = s.chips[pid] + (mine.length ? mine[0].bet : 0), min = s.settings.minbet;
    const sizes = [min, min * 2, min * 5, min * 10].filter((x, i, a) => x <= have && a.indexOf(x) === i);
    comps.push({ t: 'choice', title: mine.length ? `Your bet: ${mine[0].bet} (tap to change)` : 'Your bet', items: sizes.map(x => ({ label: String(x), selected: mine.length && mine[0].bet === x, act: { type: 'bjbet', amount: x } })).concat(have > 0 ? [{ label: `All ${have}`, cls: 'danger', act: { type: 'bjbet', amount: have }, confirm: `Bet everything (${have})?` }] : []) });
    comps.push({ t: 'form', key: 'bjbet', fields: [{ type: 'number', name: 'amount', label: `Custom bet (min ${min})`, min, max: have }], submit: { label: 'Bet', act: { type: 'bjbet' } } });
    comps.push({ t: 'buttons', small: true, items: [{ label: 'Sit this hand out', cls: 'ghost', act: { type: 'bjsitout' } }] });
    return comps;
  }
  // play
  if (h.done[pid]) {
    comps.push({ t: 'banner', text: 'You’re done. Waiting for the others and the dealer.', cls: 'good' });
    comps.push({ t: 'list', items: mine.map((x, i) => ({ text: `${handLabel(mine, i)} · bet ${x.bet}`, sub: handTags(x) })) });
    if (!mine.some(x => x.surrendered)) comps.push({ t: 'buttons', small: true, items: [{ label: 'Oops, not done yet', cls: 'ghost', act: { type: 'bjundone' } }] });
    return comps;
  }
  comps.push({ t: 'banner', text: 'Hit or stand out loud at the table. Use these only when chips change:', cls: 'info' });
  mine.forEach((x, i) => {
    comps.push({ t: 'card', children: [
      { t: 'h', text: `${handLabel(mine, i)} · bet ${x.bet}`, sub: handTags(x) },
      { t: 'buttons', small: true, items: [
        { label: `Double (+${x.bet})`, act: { type: 'bjdouble', i }, disabled: x.doubled || s.chips[pid] < x.bet },
        { label: `Split (+${x.bet})`, act: { type: 'bjsplit', i }, disabled: x.doubled || mine.length >= MAX_HANDS || s.chips[pid] < x.bet },
        mine.length === 1 && !x.doubled ? { label: 'Surrender (½ back)', cls: 'danger', act: { type: 'bjsurrender', i }, confirm: `Give up this hand and get ${Math.floor(x.bet / 2)} back?` } : null,
      ].filter(Boolean) },
    ] });
  });
  comps.push({ t: 'buttons', items: [{ label: 'I’m done (stand / bust)', cls: 'primary', act: { type: 'bjdone' } }] });
  return comps;
}

function status(s, p) {
  const h = s.hand;
  if (!h || !h.bj) return '';
  if (p === s.dealer) return s.settings.bank === 'dealer' ? 'Dealer · bank' : 'Dealer';
  const mine = h.hands[p];
  if (!mine) return '';
  if (h.stage === 'bets') return h.ready[p] ? (mine.length ? `bet ${mine[0].bet}` : 'sitting out') : 'betting…';
  return mine.map(x => `${x.bet}${handTags(x) ? ' ' + handTags(x) : ''}`).join(' | ') + (h.stage === 'play' && h.done[p] ? ' ✓' : '');
}

module.exports = { start, action, remove, phone, tvExtra, headline, status, handTotal };
