// Roulette mode for Chip Bank: European single-zero wheel on the TV, the betting layout on every phone.
// The house is the bank. Flow: bets -> spin (wheel animates) -> result (payouts) -> next spin.

const ORDER = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26];
const REDS = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
const SPIN_MS = 7000;
const colorOf = (n) => n === 0 ? 'green' : REDS.has(n) ? 'red' : 'black';

const OUTSIDE = {
  red: { label: 'RED', pays: 1, wins: n => n && REDS.has(n) },
  black: { label: 'BLACK', pays: 1, wins: n => n && !REDS.has(n) },
  odd: { label: 'ODD', pays: 1, wins: n => n && n % 2 === 1 },
  even: { label: 'EVEN', pays: 1, wins: n => n && n % 2 === 0 },
  low: { label: '1–18', pays: 1, wins: n => n >= 1 && n <= 18 },
  high: { label: '19–36', pays: 1, wins: n => n >= 19 },
  d1: { label: '1st 12', pays: 2, wins: n => n >= 1 && n <= 12 },
  d2: { label: '2nd 12', pays: 2, wins: n => n >= 13 && n <= 24 },
  d3: { label: '3rd 12', pays: 2, wins: n => n >= 25 },
  c1: { label: '2:1', pays: 2, wins: n => n && n % 3 === 1 },
  c2: { label: '2:1', pays: 2, wins: n => n && n % 3 === 2 },
  c3: { label: '2:1', pays: 2, wins: n => n && n % 3 === 0 },
};
function betInfo(key) {
  if (key.startsWith('n:')) { const n = Number(key.slice(2)); return Number.isInteger(n) && n >= 0 && n <= 36 ? { label: String(n), pays: 35, wins: x => x === n } : null; }
  return OUTSIDE[key] || null;
}
const nameOf = (key) => key.startsWith('n:') ? `#${key.slice(2)}` : (key[0] === 'c' ? `column ${key[1]}` : OUTSIDE[key].label);

function start(s, ctx, H, players) {
  const h = { rl: true, stage: 'bets', total: {}, bet: {}, folded: {}, allIn: {}, bets: {}, chip: {}, turn: null, result: null, spinAt: 0 };
  players.forEach(p => { h.total[p] = 0; h.bet[p] = 0; h.bets[p] = []; });
  s.hand = h; s.phase = 'hand';
  H.log(s, ctx, `Spin ${s.handNo}: place your bets!`);
}

function spinNow(s, ctx, H) {
  const h = s.hand;
  h.stage = 'spin';
  h.result = ORDER[Math.floor(Math.random() * ORDER.length)];
  h.spinAt = ctx.now();
  H.sfx(s, 'wheel', null, s.pids);
}

function settle(s, ctx, H) {
  const h = s.hand, n = h.result;
  let houseNet = 0;
  const winners = [];
  Object.entries(h.bets).forEach(([p, list]) => {
    let back = 0;
    list.forEach(b => { if (betInfo(b.key).wins(n)) back += b.amt * (betInfo(b.key).pays + 1); });
    const staked = list.reduce((a, b) => a + b.amt, 0);
    if (!staked) return;
    s.chips[p] += back;
    houseNet += staked - back;
    if (back > staked) winners.push(p);
    H.log(s, ctx, `${ctx.name(p)} ${back - staked >= 0 ? '+' : ''}${back - staked}`);
  });
  s.house = (s.house || 0) + houseNet;
  Object.keys(h.total).forEach(p => { h.total[p] = 0; h.bet[p] = 0; }); // settled: chips are back in stacks
  H.log(s, ctx, `🎯 ${n} ${colorOf(n).toUpperCase()} · house ${houseNet >= 0 ? 'won' : 'paid'} ${Math.abs(houseNet)}`);
  if (winners.length) H.sfx(s, 'win', null, winners);
  h.stage = 'result';
}

function action(s, pid, m, ctx, H, snapshot) {
  const h = s.hand, host = ctx.isHost(pid);
  if (h.stage === 'bets') {
    if (m.type === 'rlchip') { const v = Number(m.v); if ([1, 2, 5, 10, 25].includes(v / s.settings.minbet) || v === s.settings.minbet) h.chip[pid] = v; return; }
    if (m.type === 'rlbet') {
      if (!h.bets[pid]) return 'You’re not at the table this spin';
      const info = betInfo(String(m.bet || ''));
      if (!info) return;
      const amt = h.chip[pid] || s.settings.minbet;
      if (s.chips[pid] < amt) return `You only have ${s.chips[pid]} left`;
      snapshot();
      H.put(s, h, pid, amt);
      const existing = h.bets[pid].find(b => b.key === m.bet);
      if (existing) existing.amt += amt; else h.bets[pid].push({ key: m.bet, amt });
      h.lastBet = h.lastBet || {}; (h.lastBet[pid] = h.lastBet[pid] || []).push({ key: m.bet, amt });
      return;
    }
    if (m.type === 'rlundo') {
      const stack = h.lastBet && h.lastBet[pid];
      if (!stack || !stack.length) return 'Nothing to take back';
      snapshot();
      const last = stack.pop(), b = h.bets[pid].find(x => x.key === last.key);
      b.amt -= last.amt; if (b.amt <= 0) h.bets[pid] = h.bets[pid].filter(x => x !== b);
      s.chips[pid] += last.amt; h.total[pid] -= last.amt; h.bet[pid] -= last.amt; h.allIn[pid] = false;
      return;
    }
    if (m.type === 'rlclear') {
      if (!h.bets[pid] || !h.bets[pid].length) return;
      snapshot();
      const t = h.total[pid]; s.chips[pid] += t; h.total[pid] = 0; h.bet[pid] = 0; h.bets[pid] = []; h.allIn[pid] = false; if (h.lastBet) h.lastBet[pid] = [];
      return;
    }
    if (m.type === 'rlspin') {
      if (!host) return 'The VIP or the TV spins the wheel';
      if (!Object.values(h.bets).some(l => l.length)) return 'Nobody has bet yet';
      snapshot(); spinNow(s, ctx, H); return;
    }
    return;
  }
  if (h.stage === 'result' && m.type === 'nexthand') { s.phase = 'between'; return; }
}

function tick(s, ctx, H) {
  const h = s.hand;
  if (h && h.rl && h.stage === 'spin' && ctx.now() >= h.spinAt + SPIN_MS) settle(s, ctx, H);
}

function remove(s, pid, ctx) {
  const h = s.hand;
  if (!h || !h.bets[pid] || h.stage !== 'bets') return;
  s.chips[pid] += h.total[pid] || 0;
  delete h.bets[pid]; delete h.total[pid]; delete h.bet[pid];
}

// layout cells (the server sends the data, the phone/TV draw the felt)
function layout(s, viewer) {
  const h = s.hand;
  const marks = {};
  Object.entries(h.bets).forEach(([p, list]) => list.forEach(b => { (marks[b.key] = marks[b.key] || []).push({ p, amt: b.amt }); }));
  return marks;
}

function boardComp(s, ctx, viewer, interactive) {
  const h = s.hand, marks = layout(s);
  const chipsOn = (key) => (marks[key] || []).map(x => ({ color: ctx.color(x.p), amt: x.amt, mine: x.p === viewer }));
  const cell = (key, label, cls) => ({ key, label, cls, chips: chipsOn(key), win: h.stage === 'result' && betInfo(key).wins(h.result), act: interactive ? { type: 'rlbet', bet: key } : null });
  const nums = [];
  for (let n = 1; n <= 36; n++) nums.push(cell('n:' + n, String(n), colorOf(n)));
  return { t: 'rboard', zero: cell('n:0', '0', 'green'), nums, cols: ['c1', 'c2', 'c3'].map(k => cell(k, '2:1', 'out')),
    dozens: ['d1', 'd2', 'd3'].map(k => cell(k, OUTSIDE[k].label, 'out')),
    outs: ['low', 'even', 'red', 'black', 'odd', 'high'].map(k => cell(k, OUTSIDE[k].label, 'out ' + (k === 'red' ? 'red' : k === 'black' ? 'black' : ''))) };
}

function wheelComp(s) {
  const h = s.hand;
  return { t: 'wheel', cls: 'roulette', items: ORDER.map(n => ({ label: String(n), color: n === 0 ? '#11823b' : REDS.has(n) ? '#c0262d' : '#151515' })), target: ORDER.indexOf(h.result), at: h.spinAt, ms: SPIN_MS, spinId: h.spinAt };
}

function headline(s, ctx) {
  const h = s.hand;
  if (h.stage === 'bets') {
    const staked = Object.values(h.total).reduce((a, b) => a + b, 0);
    return { t: 'big', label: `Spin ${s.handNo} · Roulette`, text: 'Place your bets', sub: `Tap the layout on your phone · ${staked} on the table · then the VIP spins`, color: '#ffcc33' };
  }
  if (h.stage === 'spin') return { t: 'big', label: `Spin ${s.handNo}`, text: 'No more bets!', sub: 'The ball is rolling…', color: '#ffcc33' };
  return { t: 'big', label: `Spin ${s.handNo}`, text: `${h.result} ${colorOf(h.result).toUpperCase()}`, sub: [h.result && h.result % 2 ? 'odd' : h.result ? 'even' : '', h.result >= 19 ? '19–36' : h.result ? '1–18' : ''].filter(Boolean).join(' · '), color: h.result === 0 ? '#2ecc71' : REDS.has(h.result) ? '#ff4d5e' : '#e6e6e6' };
}

function tvExtra(s, ctx) {
  const h = s.hand, comps = [];
  if (h.stage !== 'bets') comps.push(wheelComp(s));
  comps.push(boardComp(s, ctx, null, false));
  if (h.stage === 'bets') comps.push({ t: 'buttons', items: [{ label: '🎡 No more bets: spin!', cls: 'primary', act: { type: 'rlspin' } }] });
  if (h.stage === 'result') comps.push({ t: 'buttons', items: [{ label: 'Next spin', cls: 'primary', act: { type: 'nexthand' } }] });
  return comps;
}

function phone(s, pid, ctx) {
  const h = s.hand, comps = [headline(s, ctx)], mine = h.bets[pid];
  if (h.stage === 'spin') { comps.push(wheelComp(s)); return comps; }
  if (h.stage === 'result') {
    if (mine && mine.length) {
      const won = mine.filter(b => betInfo(b.key).wins(h.result));
      comps.push({ t: 'banner', cls: won.length ? 'good' : 'info', text: won.length ? `You won on ${won.map(b => nameOf(b.key)).join(', ')}! +${won.reduce((a, b) => a + b.amt * betInfo(b.key).pays, 0)}` : 'No luck this spin.' });
    }
    comps.push(boardComp(s, ctx, pid, false));
    if (ctx.isHost(pid)) comps.push({ t: 'buttons', items: [{ label: 'Next spin', cls: 'primary', act: { type: 'nexthand' } }] });
    return comps;
  }
  if (!mine) { comps.push({ t: 'banner', text: 'You’re not at the table this spin.' }); return comps; }
  const min = s.settings.minbet, chip = h.chip[pid] || min;
  comps.push({ t: 'seg', label: 'Chip size', items: [1, 2, 5, 10, 25].map(k => ({ label: String(min * k), selected: chip === min * k, act: { type: 'rlchip', v: min * k } })) });
  comps.push(boardComp(s, ctx, pid, true));
  comps.push({ t: 'p', text: mine.length ? 'Your bets: ' + mine.map(b => `${nameOf(b.key)} ${b.amt}`).join(' · ') : 'Tap a number or an outside bet to place a chip.', cls: 'muted' });
  comps.push({ t: 'buttons', small: true, items: [{ label: '↩︎ Take back last', cls: 'ghost', act: { type: 'rlundo' } }, { label: 'Clear my bets', cls: 'ghost', act: { type: 'rlclear' } }] });
  if (ctx.isHost(pid)) comps.push({ t: 'buttons', items: [{ label: '🎡 No more bets: spin!', cls: 'primary', act: { type: 'rlspin' } }] });
  return comps;
}

function status(s, p) {
  const h = s.hand;
  if (!h || !h.rl || !h.bets[p]) return '';
  const t = h.bets[p].reduce((a, b) => a + b.amt, 0);
  return t ? `${h.bets[p].length} bet${h.bets[p].length > 1 ? 's' : ''}` : (h.stage === 'bets' ? 'betting…' : '');
}

module.exports = { start, action, tick, remove, headline, tvExtra, phone, status, SPIN_MS };
