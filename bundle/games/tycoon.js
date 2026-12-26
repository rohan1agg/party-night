// Street King: roll, buy streets, build houses, trade, and bankrupt your friends.
const D = require('./dicekit');
const rule = require('../variants').of('tycoon');
const START_CASH = 1500, PASS_START = 200, JAIL_FINE = 50;
const GROUPS = [
  { color: '#a1887f', house: 50 }, { color: '#4fc3f7', house: 50 }, { color: '#f06292', house: 100 }, { color: '#ff9f43', house: 100 },
  { color: '#e53935', house: 150 }, { color: '#fdd835', house: 150 }, { color: '#43a047', house: 200 }, { color: '#5c6bc0', house: 200 },
];
const RENT_X = [1, 5, 14, 30, 42, 52]; // multiplier of base rent by houses (5 = hotel)
// The board: 28 spaces, each side a corner, four streets, a transit line and a special. The streets take their
// names from the city the group picks; prices and rules are the same everywhere.
const P = (g, price) => ({ kind: 'prop', g, price, base: Math.round(price * 0.08) });
const T = () => ({ kind: 'prop', g: TRANSIT, price: 150, base: 25, transit: true, icon: '🚇' });
const TRANSIT = 8;
GROUPS.push({ color: '#90a4ae', house: 0 });
const SURPRISE = { kind: 'special', name: 'Surprise!', card: true, icon: '🎁' };
const BOARD = [
  { kind: 'corner', name: 'START', note: `Collect $${PASS_START}`, icon: '🏁' },
  P(0, 60), P(0, 80), SURPRISE, T(), P(1, 100), P(1, 120),
  { kind: 'corner', name: 'Lockup', note: 'Just visiting', icon: '🔒' },
  P(2, 140), P(2, 160), { kind: 'special', name: 'City Tax', tax: 100, icon: '🧾' }, T(), P(3, 180), P(3, 200),
  { kind: 'corner', name: 'City Park', note: 'Take a break', icon: '🌳' },
  P(4, 220), P(4, 240), SURPRISE, T(), P(5, 260), P(5, 280),
  { kind: 'corner', name: 'Go to Lockup', gotojail: true, icon: '🚔' },
  P(6, 300), P(6, 320), { kind: 'special', name: 'Luxury Tax', tax: 150, icon: '💎' }, T(), P(7, 350), P(7, 400),
];
const CITIES = {
  nyc: { name: 'New York', icon: '🗽', streets: ['Fordham Road', 'Jerome Avenue', 'Flatbush Avenue', 'Bedford Avenue', 'Steinway Street', 'Queens Boulevard', 'Canal Street', 'St Marks Place', 'Houston Street', 'Bleecker Street', 'Broadway', '42nd Street', 'Wall Street', 'Madison Avenue', 'Park Avenue', 'Fifth Avenue'], lines: ['A Train', '7 Train', 'L Train', 'Q Train'] },
  sf: { name: 'San Francisco', icon: '🌉', streets: ['Geneva Avenue', 'Ocean Avenue', 'Irving Street', 'Judah Street', 'Haight Street', 'Divisadero Street', 'Mission Street', 'Valencia Street', 'Castro Street', 'Grant Avenue', 'Columbus Avenue', 'Fillmore Street', 'Market Street', 'The Embarcadero', 'California Street', 'Lombard Street'], lines: ['N Judah', 'F Market', 'Cable Car', 'BART'] },
  delhi: { name: 'Delhi', icon: '🕌', streets: ['Paharganj', 'Chawri Bazar', 'Karol Bagh', 'Chandni Chowk', 'Lajpat Nagar', 'Sarojini Nagar', 'Rajouri Garden', 'Dilli Haat', 'Hauz Khas', 'Saket', 'Vasant Kunj', 'Greater Kailash', 'Janpath', 'Khan Market', 'Connaught Place', 'Chanakyapuri'], lines: ['Yellow Line', 'Blue Line', 'Pink Line', 'Airport Express'] },
  mumbai: { name: 'Mumbai', icon: '🌊', streets: ['Kurla', 'Chor Bazaar', 'Crawford Market', 'Dadar', 'Andheri', 'Powai', 'Versova', 'Juhu Beach', 'Hill Road', 'Linking Road', 'Colaba Causeway', 'Fort', 'Worli Sea Face', 'Marine Drive', 'Pali Hill', 'Malabar Hill'], lines: ['Western Line', 'Central Line', 'Harbour Line', 'Metro Line 1'] },
  town: { name: 'Street King', icon: '🎪', streets: ['Pebble Lane', 'Puddle Street', 'Maple Row', 'Birch Avenue', 'Harbour Walk', 'Lighthouse Road', 'Market Square', 'Bakers Lane', 'Rocket Plaza', 'Comet Court', 'Sunset Strip', 'Palm Drive', 'Crystal Heights', 'Diamond Bay', 'Skyline Tower', 'Golden Summit'], lines: ['Old Tram', 'Harbour Ferry', 'Sky Rail', 'Night Bus'] },
};
const EDITIONS = { classic: { name: 'The classic', sub: 'just the streets' }, news: { name: 'Front Page', sub: 'a headline every round' } };
// Front Page: from round 2, each round has one headline. All of them come up once before any comes back
const NEWS = {
  party: { icon: '🎪', title: 'Street party', text: 'rent is double on @' }, strike: { icon: '🚇', title: 'Transit strike', text: 'no rent on transit lines' },
  sale: { icon: '🏗️', title: 'Builders’ sale', text: 'houses cost half' }, holiday: { icon: '🧾', title: 'Tax holiday', text: 'nobody pays tax' },
  parade: { icon: '🏁', title: 'Parade at START', text: '$200 extra when you pass START' }, rain: { icon: '🌧️', title: 'Washout', text: 'rent is half on every street' },
  gift: { icon: '🎂', title: 'The bank’s birthday', text: 'everyone just got $50' }, police: { icon: '🚓', title: 'Police picnic', text: 'nobody can be sent to Lockup' },
};
const STREET_NO = {}, LINE_NO = {};
BOARD.forEach((b, i) => { if (b.transit) LINE_NO[i] = Object.keys(LINE_NO).length; else if (b.kind === 'prop') STREET_NO[i] = Object.keys(STREET_NO).length; });
function nm(s, i) { const c = CITIES[s.city] || CITIES.town; return i in LINE_NO ? c.lines[LINE_NO[i]] : i in STREET_NO ? c.streets[STREET_NO[i]] : BOARD[i].name; }
const pic = (s, i) => (i in LINE_NO ? { city: s.city, n: LINE_NO[i], line: true } : i in STREET_NO ? { city: s.city, n: STREET_NO[i] } : undefined);   // drawn by public/streets.js
const JAIL = 7;
const PIECES = ['🛺', '🚕', '🛵', '🚁', '🛹', '🦜'];
const CARDS = [
  { text: 'Advance to START. Collect $200.', moveTo: 0 },
  { text: 'Your lemonade stand is a hit! Collect $100.', cash: 100 },
  { text: 'You won a pie-eating contest. Collect $50.', cash: 50 },
  { text: 'Found $20 in an old coat.', cash: 20 },
  { text: 'It’s your birthday! Every player gives you $20.', birthday: 20 },
  { text: 'Parking ticket. Pay $50.', cash: -50 },
  { text: 'Your dog ate the sofa. Pay $100.', cash: -100 },
  { text: 'House repairs: pay $25 per house you own.', repairs: 25 },
  { text: 'Busted for jaywalking! Go straight to Lockup.', jail: true },
  { text: 'Lucky break: Get Out of Lockup Free. Keep this card.', free: true },
  { text: 'Oops, wrong turn. Go back 3 spaces.', back: 3 },
  { text: 'Late for lunch! Take a cab to @.', moveTo: 15 },
  { text: 'Treat yourself: advance to @.', moveTo: 26 },
  { text: 'Tax refund! Collect $75.', cash: 75 },
  { text: 'Catch the next ride: go to @.', moveTo: 11 },
];

const groupIdx = (g) => BOARD.map((b, i) => (b.g === g ? i : -1)).filter(i => i >= 0);

// ---------- rules helpers ----------
function current(s) { return s.order[s.turn]; }
function ownsGroup(s, pid, g) { return groupIdx(g).every(i => s.owner[i] === pid); }
const news = (s, id) => !!s.news && s.news.id === id;
const houseCost = (s, i) => GROUPS[BOARD[i].g].house / (news(s, 'sale') ? 2 : 1);
const headline = (s) => { const n = NEWS[s.news.id]; return `${n.icon} ${n.title}: ${n.text.replace('@', () => setStreets(s, s.news.g))}`; };
const paper = (s) => (s.news && s.phase === 'play' ? { t: 'banner', cls: 'warn', text: '🗞️ ' + headline(s) } : null);
function print(s, ctx) {
  if (s.edition !== 'news') return;
  if (!s.press || !s.press.length) s.press = ctx.shuffle(Object.keys(NEWS));
  s.news = { id: s.press.pop(), g: 0 };
  // the party is somewhere it matters: a colour somebody owns, if there is one
  if (s.news.id === 'party') { const owned = [...new Set(BOARD.map((b, i) => (s.owner[i] && !b.transit ? b.g : -1)).filter(g => g >= 0))]; s.news.g = owned.length ? ctx.pick(owned) : ctx.rint(0, 7); }
  if (s.news.id === 'gift') active(s).forEach(p => { s.pl[p].cash += 50; });
  log(s, `🗞️ ${headline(s)}`);
}
function rentFor(s, i, dice) {
  const b = BOARD[i], h = s.houses[i] || 0;
  if (b.transit) return news(s, 'strike') ? 0 : b.base * 2 ** (groupIdx(TRANSIT).filter(j => s.owner[j] === s.owner[i]).length - 1);   // 25, 50, 100, 200
  const rent = h > 0 ? b.base * RENT_X[h] : b.base * (ownsGroup(s, s.owner[i], b.g) ? 2 : 1);
  return news(s, 'rain') ? Math.ceil(rent / 2) : news(s, 'party') && s.news.g === b.g ? 2 * rent : rent;
}
function netWorth(s, pid) {
  let w = s.pl[pid].cash;
  BOARD.forEach((b, i) => { if (s.owner[i] === pid) w += (s.mort[i] ? b.price / 2 : b.price) + (s.houses[i] || 0) * GROUPS[b.g].house; });
  return w;
}
function log(s, text) { s.log.unshift(text); s.log = s.log.slice(0, 8); }
function active(s) { return s.order.filter(p => !s.pl[p].out); }

function canBuild(s, pid, i) {
  const b = BOARD[i];
  if (!b || b.kind !== 'prop' || b.transit || s.owner[i] !== pid || !ownsGroup(s, pid, b.g)) return false;
  const gi = groupIdx(b.g);
  if (gi.some(j => s.mort[j])) return false;
  const h = s.houses[i] || 0;
  return h < 5 && (rule(s, 'even') === 'any' || h === Math.min(...gi.map(j => s.houses[j] || 0)));
}
function canSell(s, pid, i) {
  const b = BOARD[i];
  if (!b || b.kind !== 'prop' || s.owner[i] !== pid) return false;
  const h = s.houses[i] || 0;
  return h > 0 && (rule(s, 'even') === 'any' || h === Math.max(...groupIdx(b.g).map(j => s.houses[j] || 0)));
}
function canMortgage(s, pid, i) {
  const b = BOARD[i];
  return !!b && b.kind === 'prop' && s.owner[i] === pid && !s.mort[i] && groupIdx(b.g).every(j => !s.houses[j]);
}
const lastBuild = (s, pid) => (s.undo || []).filter(u => u.pid === pid).pop() || null;
const unmortgageCost = (i) => Math.ceil(BOARD[i].price * 0.55);

// ---------- money ----------
const PARK = BOARD.findIndex(b => b.name === 'City Park');
function toPot(s, n) { if (rule(s, 'park') === 'pot') s.pot = (s.pot || 0) + n; }   // house rule: what goes to the bank waits in City Park
function charge(s, ctx, pid, amount, to, why) {
  // to: player id or null (bank)
  const pl = s.pl[pid];
  if (pl.cash >= amount) {
    pl.cash -= amount;
    if (to) s.pl[to].cash += amount; else toPot(s, amount);
    log(s, `${ctx.name(pid)} paid $${amount}${to ? ' to ' + ctx.name(to) : ''}${why ? ' (' + why + ')' : ''}`);
    return true;
  }
  s.debt = { amount, to, why };
  s.stage = 'debt';
  log(s, `${ctx.name(pid)} owes $${amount}${to ? ' to ' + ctx.name(to) : ''} and must raise money!`);
  return false;
}

function goJail(s, ctx, pid) {
  if (news(s, 'police')) { log(s, `🚓 The police are at a picnic: ${ctx.name(pid)} gets away with it`); return; }
  const pl = s.pl[pid];
  pl.pos = JAIL; pl.jail = 1; pl.doubles = 0;
  s.again = false;
  log(s, `${ctx.name(pid)} went to Lockup 🚔`);
}

function moveTo(s, ctx, pid, to, collect) {
  const pl = s.pl[pid];
  if (collect && to < pl.pos) {
    const n = to === 0 && !s.card && rule(s, 'start') === 'double' ? 2 * PASS_START : PASS_START;   // a card that sends you there pays what it says
    const more = news(s, 'parade') ? 200 : 0;
    pl.cash += n + more; pl.lap = true; log(s, `${ctx.name(pid)} ${n > PASS_START ? 'landed on' : 'passed'} START: +$${n + more}`);
  }
  pl.pos = to;
  land(s, ctx, pid);
}

// what the TV and that player's phone act out (public/anim.js); a card drawn right after a roll follows the dice
function fx(s, ctx, who, step) {
  if (step.k === 'card' && s.fx && s.fx.who === who && ctx.now() - s.fx.at < 200) { s.fx.steps.push(step); return; }
  s.fxN = (s.fxN || 0) + 1; s.fx = { n: s.fxN, at: ctx.now(), who, steps: [step] };
}

function land(s, ctx, pid) {
  const pl = s.pl[pid], i = pl.pos, b = BOARD[i];
  s.landed = i;
  if (b.kind === 'prop') {
    if (!s.owner[i] && rule(s, 'lap') === 'lap' && !pl.lap) { log(s, `${ctx.name(pid)} can buy after passing START`); return afterLanding(s); }
    if (!s.owner[i]) { s.stage = 'buy'; return; }
    if (s.owner[i] !== pid && s.pl[s.owner[i]].jail && !s.mort[i] && rule(s, 'jail') === 'no') { log(s, `${ctx.name(s.owner[i])} is in Lockup: no rent`); return afterLanding(s); }
    if (s.owner[i] !== pid && !s.mort[i] && !s.pl[s.owner[i]].out) {
      if (!rentFor(s, i)) { log(s, `🚇 Strike: ${ctx.name(pid)} pays no rent on ${nm(s, i)}`); return afterLanding(s); }
      if (!charge(s, ctx, pid, rentFor(s, i), s.owner[i], 'rent on ' + nm(s, i))) return;
    }
  } else if (b.tax) {
    if (news(s, 'holiday')) { log(s, `🧾 Tax holiday: ${ctx.name(pid)} pays nothing`); return afterLanding(s); }
    if (!charge(s, ctx, pid, b.tax, null, b.name)) return;
  } else if (i === PARK && s.pot) {
    pl.cash += s.pot; log(s, `🌳 ${ctx.name(pid)} won the City Park pot: +$${s.pot}`); s.pot = 0;
  } else if (b.gotojail) {
    goJail(s, ctx, pid);
  } else if (b.card) {
    if (!s.deck.length) s.deck = ctx.shuffle(CARDS.map((_, k) => k));
    const c = CARDS[s.deck.pop()];
    const text = c.text.replace('@', () => nm(s, c.moveTo));
    s.card = { text, who: pid }; fx(s, ctx, pid, { k: 'card', open: true, face: { icon: '🎁', text } });
    log(s, `${ctx.name(pid)} drew: ${text}`);
    if (c.moveTo != null) return moveTo(s, ctx, pid, c.moveTo, true);
    if (c.back) { pl.pos = (pl.pos - c.back + BOARD.length) % BOARD.length; return land(s, ctx, pid); }
    if (c.jail) goJail(s, ctx, pid);
    if (c.free) pl.free++;
    if (c.cash > 0) pl.cash += c.cash;
    if (c.cash < 0 && !charge(s, ctx, pid, -c.cash, null, 'card')) return;
    if (c.birthday) active(s).forEach(o => { if (o !== pid) { const amt = Math.min(c.birthday, s.pl[o].cash); s.pl[o].cash -= amt; pl.cash += amt; } });
    if (c.repairs) {
      const n = BOARD.reduce((a, _, j) => a + (s.owner[j] === pid ? (s.houses[j] || 0) : 0), 0);
      if (n && !charge(s, ctx, pid, n * c.repairs, null, 'repairs')) return;
    }
  }
  afterLanding(s);
}

function afterLanding(s) {
  s.stage = s.again ? 'roll' : 'end';
}

// house rule: a street nobody bought goes to the highest bidder. Everyone can bid, also whoever passed.
const AUCTION = 20000, MORE = 10000, STEPS = [10, 50, 100];
function startAuction(s, ctx, i) { s.stage = 'auction'; s.auction = { i, by: null, high: 0, in: active(s), until: ctx.now() + AUCTION }; log(s, `🔨 ${nm(s, i)} is up for auction`); }
function checkAuction(s, ctx) {
  const a = s.auction; if (!a || s.stage !== 'auction' || s.phase !== 'play') return;
  const could = a.in.filter(p => p !== a.by && s.pl[p].cash >= a.high + STEPS[0]);
  if (could.length && ctx.now() < a.until) return;
  if (a.by) {
    s.pl[a.by].cash -= a.high; s.owner[a.i] = a.by; const g = BOARD[a.i].g;
    log(s, `🔨 ${ctx.name(a.by)} won ${nm(s, a.i)} for $${a.high}`); if (!BOARD[a.i].transit && ownsGroup(s, a.by, g)) s.newSet = { pid: a.by, g };
  } else log(s, `Nobody bid for ${nm(s, a.i)}`);
  s.auction = null; afterLanding(s);
}
function bid(s, ctx, pid, m) {
  const a = s.auction;
  if (!a.in.includes(pid)) return 'You dropped out of this auction';
  if (m.type === 'bidout') { if (a.by === pid) return 'You have the highest bid'; a.in = a.in.filter(p => p !== pid); return checkAuction(s, ctx); }
  if (a.by === pid) return 'You already have the highest bid';
  if (m.from !== a.high) return `Someone was faster: it’s at $${a.high} now`;
  if (!STEPS.includes(m.add) || s.pl[pid].cash < a.high + m.add) return 'Not enough cash';
  a.high += m.add; a.by = pid; a.until = Math.max(a.until, ctx.now() + MORE); checkAuction(s, ctx);
}

function nextTurn(s, ctx) {
  s.card = null; s.landed = null; s.newSet = null; s.again = false; s.dice = s.dice || null;
  const n = s.order.length, was = s.turn;
  for (let k = 1; k <= n; k++) {
    const t = (s.turn + k) % n;
    if (!s.pl[s.order[t]].out) { s.turn = t; break; }
  }
  s.pl[current(s)].doubles = 0;
  s.stage = 'roll';
  s.turnNo++;
  if (s.turn <= was) print(s, ctx);                    // back at the top of the table: a new round
}

function bankrupt(s, ctx, pid) {
  const d = s.debt, to = d && d.to;
  BOARD.forEach((b, i) => {
    if (s.owner[i] !== pid) return;
    if (s.houses[i]) { s.pl[pid].cash += s.houses[i] * GROUPS[b.g].house / 2; s.houses[i] = 0; }
    if (to) s.owner[i] = to; else { s.owner[i] = null; s.mort[i] = false; }
  });
  if (to) { s.pl[to].cash += s.pl[pid].cash; s.pl[to].free += s.pl[pid].free; }
  s.pl[pid].cash = 0; s.pl[pid].out = true; s.pl[pid].free = 0;
  s.trades = s.trades.filter(t => t.from !== pid && t.to !== pid);
  s.debt = null;
  log(s, `💸 ${ctx.name(pid)} went bankrupt${to ? ' to ' + ctx.name(to) : ''}!`);
  if (active(s).length <= 1) { s.phase = 'over'; s.winner = active(s)[0]; return; }
  if (current(s) === pid) nextTurn(s, ctx);
}

function finishByWorth(s) {
  s.phase = 'over';
  s.winner = active(s).sort((a, b) => netWorth(s, b) - netWorth(s, a))[0];
}

// ---------- views ----------
const streets = (n) => `${n} street${n === 1 ? '' : 's'}`;
function propLabel(s, i) { return nm(s, i); }
function myProps(s, pid) { return BOARD.map((_, i) => i).filter(i => s.owner[i] === pid); }

function standings(s, ctx) {
  return { t: 'list', items: s.order.map(p => ({
    text: `${piece(s, p)} ${ctx.name(p)}` + (s.pl[p].jail ? ' 🚔' : '') + (s.pl[p].free ? ' 🎟' : ''), color: ctx.color(p),
    sub: s.pl[p].out ? 'Bankrupt' : `${streets(myProps(s, p).length)} · worth $${netWorth(s, p)}`,
    right: s.pl[p].out ? '' : '$' + s.pl[p].cash, cls: (s.pl[p].out ? 'muted' : '') + (p === current(s) && s.phase === 'play' ? ' hl' : ''),
  })) };
}

const piece = (s, p) => PIECES[s.pids.indexOf(p) % PIECES.length] || '🚕';
function boardComp(s, ctx, center) {
  return {
    t: 'board', highlight: s.landed, center,
    spaces: BOARD.map((b, i) => ({
      name: nm(s, i), kind: b.kind, icon: b.icon, pic: pic(s, i), note: i === PARK && rule(s, 'park') === 'pot' ? `Pot: $${s.pot || 0}` : b.note, price: b.kind === 'prop' && !s.owner[i] ? b.price : null,
      group: b.kind === 'prop' ? GROUPS[b.g].color : null, houses: s.houses[i] || 0, mortgaged: s.mort[i],
      owner: s.owner[i] ? { c: ctx.color(s.owner[i]), p: piece(s, s.owner[i]), rent: s.mort[i] ? 'mortgaged' : `rent $${rentFor(s, i)}` } : null,
      tokens: s.order.filter(p => !s.pl[p].out && s.pl[p].pos === i).map(p => ({ c: ctx.color(p), p: piece(s, p), now: p === current(s) })),
    })),
  };
}
const setStreets = (s, g) => groupIdx(g).map(i => nm(s, i)).join(' & ');
function cityPicker(s) {
  return { t: 'choice', cols: undefined, title: 'Pick a city', items: Object.entries(CITIES).map(([id, c]) => ({ label: `${c.icon} ${c.name}`, sub: `${c.streets[15]}, ${c.lines[0]}…`, selected: s.city === id, act: { type: 'city', id } })) };
}

const editionPicker = (s) => ({ t: 'seg', label: 'Edition', items: Object.entries(EDITIONS).map(([v, e]) => ({ label: e.name, sub: e.sub, selected: s.edition === v, act: { type: 'edition', v } })) });
function stageText(s, ctx) {
  const p = current(s), name = ctx.name(p);
  if (s.stage === 'roll') return s.pl[p].jail ? `${name} is in Lockup: pay $${JAIL_FINE} or try for doubles` : s.again ? `Doubles! ${name} rolls again` : `${name}’s turn: roll the dice`;
  if (s.stage === 'buy') return `${name} landed on ${nm(s, s.landed)}: buy it for $${BOARD[s.landed].price}?`;
  if (s.stage === 'auction') return `🔨 ${nm(s, s.auction.i)}: ${s.auction.by ? `$${s.auction.high} by ${ctx.name(s.auction.by)}` : 'no bids yet'}`;
  if (s.stage === 'debt') return `${name} owes $${s.debt.amount} and needs to raise cash`;
  return `${name} can build, trade, or end their turn`;
}

function propInfo(s, i) {
  const b = BOARD[i];
  if (b.transit) return `Transit line: price $${b.price}. Rent $25, doubling with every line you own (up to $200).`;
  return `${nm(s, i)}: price $${b.price}, rent $${b.base} (×2 with full set), houses $${GROUPS[b.g].house} each`;
}

// everything a player can do
function act(s, pid, m, ctx) {
    if (s.phase === 'over') return;
    if (s.phase === 'setup') {
      if (!ctx.isHost(pid)) return;
      if (D.set(s, m)) return;
      if (m.type === 'edition' && Object.prototype.hasOwnProperty.call(EDITIONS, m.v)) s.edition = m.v;
      if (m.type === 'city' && Object.prototype.hasOwnProperty.call(CITIES, m.id)) s.city = m.id;
      if (m.type === 'begin') { if (s.pids.length < 2) return 'Street King needs at least 2 players'; s.phase = 'play'; }
      return;
    }
    if (m.type === 'finish') { if (ctx.isHost(pid)) finishByWorth(s); return; }
    if (pid === 'tv') return;
    const me = s.pl[pid];
    if (me.out) return 'You are bankrupt: just watch now';
    const myTurn = current(s) === pid;
    if (s.stage === 'auction') {
      if (['bidup', 'bidout'].includes(m.type)) return bid(s, ctx, pid, m);
      if (!['nav', 'withdraw', 'decline'].includes(m.type)) return 'Finish the auction first';
    }

    // navigation between phone screens
    if (m.type === 'nav') { s.ui[pid] = m.to; if (m.to !== 'trade2') delete s.draft[pid]; return; }

    // ----- turn actions -----
    if (m.type === 'unroll') { if (myTurn) D.clear(s); return; }
    if (m.type === 'roll' || m.type === 'payjail' || m.type === 'usefree') {
      if (!myTurn || s.stage !== 'roll') return 'Not your roll';
      if (m.type === 'payjail') {
        if (!me.jail) return; if (me.cash < JAIL_FINE) return 'Not enough cash';
        me.cash -= JAIL_FINE; toPot(s, JAIL_FINE); me.jail = 0; log(s, `${ctx.name(pid)} paid $${JAIL_FINE} to leave Lockup`); return;
      }
      if (m.type === 'usefree') {
        if (!me.jail || !me.free) return; me.free--; me.jail = 0; log(s, `${ctx.name(pid)} used a Get Out of Lockup Free card`); return;
      }
      const r = D.read(s, pid, m, 2, ctx); if (!r) return;
      const [d1, d2] = r.v, dbl = d1 === d2;
      s.dice = [d1, d2]; s.card = null; if (r.thrown) fx(s, ctx, pid, { k: 'dice', v: s.dice });
      if (me.jail) {
        if (dbl) { me.jail = 0; log(s, `${ctx.name(pid)} rolled doubles and escaped Lockup!`); s.again = false; }
        else if (me.jail >= 3) {
          me.jail = 0; log(s, `${ctx.name(pid)} served their time and pays $${JAIL_FINE}`);
          s.again = false;
          if (!charge(s, ctx, pid, JAIL_FINE, null, 'Lockup fine')) { s.pendingMove = d1 + d2; return; }
        } else { me.jail++; log(s, `${ctx.name(pid)} rolled ${d1}+${d2}: still in Lockup`); s.stage = 'end'; return; }
      } else if (dbl) {
        me.doubles++;
        if (me.doubles >= 3) { log(s, `${ctx.name(pid)} rolled doubles 3 times: speeding!`); goJail(s, ctx, pid); s.stage = 'end'; return; }
        s.again = true;
      } else s.again = false;
      log(s, `${ctx.name(pid)} rolled ${d1} + ${d2} = ${d1 + d2}`);
      moveTo(s, ctx, pid, (me.pos + d1 + d2) % BOARD.length, true);
      return;
    }
    if (m.type === 'buy' || m.type === 'pass') {
      if (!myTurn || s.stage !== 'buy') return;
      const i = s.landed, b = BOARD[i];
      if (m.type === 'buy') {
        if (me.cash < b.price) return 'Not enough cash: mortgage something first, or pass';
        me.cash -= b.price; s.owner[i] = pid;
        log(s, `${ctx.name(pid)} bought ${nm(s, i)} for $${b.price}` + (ownsGroup(s, pid, b.g) ? ' and owns the full set! 🎉' : ''));
        if (!b.transit && ownsGroup(s, pid, b.g)) s.newSet = { pid, g: b.g };
      } else {
        log(s, `${ctx.name(pid)} passed on ${nm(s, i)}`);
        if (rule(s, 'auction') === 'auction') return startAuction(s, ctx, i);
      }
      afterLanding(s);
      return;
    }
    if (m.type === 'endturn') {
      if (!myTurn || s.stage !== 'end') return;
      s.ui[pid] = 'main';
      nextTurn(s, ctx);
      return;
    }
    if (m.type === 'paydebt') {
      if (!myTurn || s.stage !== 'debt') return;
      const d = s.debt;
      if (me.cash < d.amount) return `You need $${d.amount - me.cash} more`;
      me.cash -= d.amount; if (d.to) s.pl[d.to].cash += d.amount; else toPot(s, d.amount);
      log(s, `${ctx.name(pid)} paid off $${d.amount}${d.to ? ' to ' + ctx.name(d.to) : ''}`);
      s.debt = null;
      if (s.pendingMove) { const mv = s.pendingMove; s.pendingMove = null; moveTo(s, ctx, pid, (me.pos + mv) % BOARD.length, true); }
      else afterLanding(s);
      return;
    }
    if (m.type === 'bankrupt') {
      if (!myTurn || s.stage !== 'debt') return;
      s.pendingMove = null;
      bankrupt(s, ctx, pid);
      return;
    }

    // ----- managing property (any time) -----
    const i = Number(m.i);
    if (m.type === 'build') {
      if (!canBuild(s, pid, i)) return 'You can’t build there';
      const cost = houseCost(s, i);
      if (me.cash < cost) return 'Not enough cash';
      me.cash -= cost; s.houses[i] = (s.houses[i] || 0) + 1; (s.undo = s.undo || []).push({ pid, i, cost });
      log(s, `${ctx.name(pid)} built ${s.houses[i] === 5 ? 'a hotel 🏨' : 'a house 🏠'} on ${nm(s, i)}`);
      return;
    }
    if (m.type === 'undo') {
      const u = lastBuild(s, pid);
      if (!u) return 'Too late to undo that';
      s.undo.splice(s.undo.indexOf(u), 1); s.houses[u.i]--; me.cash += u.cost;
      log(s, `${ctx.name(pid)} took back a build on ${nm(s, u.i)}`);
      return;
    }
    if (m.type === 'sell') {
      if (!canSell(s, pid, i)) return 'You can’t sell there';
      s.houses[i]--; me.cash += GROUPS[BOARD[i].g].house / 2;
      log(s, `${ctx.name(pid)} sold a house on ${nm(s, i)}`);
      return;
    }
    if (m.type === 'mortgage') {
      if (!canMortgage(s, pid, i)) return 'Sell the houses in that set first';
      s.mort[i] = true; me.cash += BOARD[i].price / 2;
      log(s, `${ctx.name(pid)} mortgaged ${nm(s, i)} (+$${BOARD[i].price / 2})`);
      return;
    }
    if (m.type === 'unmortgage') {
      if (s.owner[i] !== pid || !s.mort[i]) return;
      const c = unmortgageCost(i);
      if (me.cash < c) return 'Not enough cash';
      me.cash -= c; s.mort[i] = false;
      log(s, `${ctx.name(pid)} paid off the mortgage on ${nm(s, i)}`);
      return;
    }

    // ----- trading -----
    if (m.type === 'tradewith') {
      if (!s.pl[m.target] || s.pl[m.target].out || m.target === pid) return;
      s.draft[pid] = m.target; s.ui[pid] = 'trade2'; return;
    }
    if (m.type === 'propose') {
      const to = s.draft[pid];
      if (!to) return;
      const v = m.values || {};
      const give = (v.give || []).map(Number), get = (v.get || []).map(Number);
      const cashGive = Math.max(0, Math.floor(v.cashGive || 0)), cashGet = Math.max(0, Math.floor(v.cashGet || 0));
      if (!give.length && !get.length && !cashGive && !cashGet) return 'Add something to the deal';
      if (give.concat(get).some(j => !BOARD[j])) return;
      if (give.some(j => s.owner[j] !== pid || s.houses[j]) || get.some(j => s.owner[j] !== to || s.houses[j])) return 'Those streets can’t be traded (sell houses first)';
      if (cashGive > me.cash) return 'You don’t have that much cash';
      s.trades.push({ id: ++s.tradeSeq, from: pid, to, give, get, cashGive, cashGet });
      log(s, `🤝 ${ctx.name(pid)} offered a trade to ${ctx.name(to)}`);
      delete s.draft[pid]; s.ui[pid] = 'main';
      return;
    }
    if (m.type === 'accept' || m.type === 'decline' || m.type === 'withdraw') {
      const t = s.trades.find(x => x.id === m.id);
      if (!t) return 'That offer is gone';
      if (m.type === 'withdraw') { if (t.from !== pid) return; s.trades = s.trades.filter(x => x !== t); return; }
      if (t.to !== pid) return;
      s.trades = s.trades.filter(x => x !== t);
      if (m.type === 'decline') { log(s, `${ctx.name(pid)} declined ${ctx.name(t.from)}’s trade`); return; }
      const A = s.pl[t.from], B = s.pl[t.to];
      if (t.give.some(j => s.owner[j] !== t.from || s.houses[j]) || t.get.some(j => s.owner[j] !== t.to || s.houses[j])) return 'The deal is no longer valid';
      if (A.cash < t.cashGive || B.cash < t.cashGet) return 'Someone can’t afford it anymore';
      t.give.forEach(j => { s.owner[j] = t.to; }); t.get.forEach(j => { s.owner[j] = t.from; });
      A.cash += t.cashGet - t.cashGive; B.cash += t.cashGive - t.cashGet;
      log(s, `🤝 ${ctx.name(t.from)} and ${ctx.name(t.to)} made a deal!`);
      for (const p of [t.from, t.to]) for (const j of t.give.concat(t.get)) if (!BOARD[j].transit && ownsGroup(s, p, BOARD[j].g)) s.newSet = { pid: p, g: BOARD[j].g };
      // other offers that involve the traded streets are now stale
      const moved = new Set(t.give.concat(t.get));
      s.trades = s.trades.filter(x => !x.give.concat(x.get).some(j => moved.has(j)));
    }
}

module.exports = {
  id: 'tycoon', mood: 'board', name: 'Street King', tagline: 'Like Monopoly: buy streets, build, trade, get rich', min: 2, max: 6, about: 'Roll, buy streets, build houses and hotels, and charge rent. Trade with friends on your phone. Bankrupt everyone else to win.', time: '45–90 min', wide: true,

  create(pids, ctx) {
    const pl = {};
    pids.forEach(p => { pl[p] = { cash: START_CASH, pos: 0, jail: 0, doubles: 0, free: 0, out: false }; });
    return {
      pids, order: pids, pl, turn: 0, turnNo: 1, stage: 'roll', phase: 'setup', edition: 'classic', news: null, press: [], real: true, got: null, city: 'nyc', newSet: null, again: false,
      owner: {}, houses: {}, mort: {}, dice: null, landed: null, card: null, debt: null,
      deck: ctx.shuffle(CARDS.map((_, k) => k)), log: ['Game started. Everyone has $' + START_CASH], trades: [], tradeSeq: 0, ui: {}, draft: {}, winner: null,
    };
  },

  okState: (s) => !!s.city,
  tick(s, ctx) { checkAuction(s, ctx); },

  remove(s, pid, ctx) {
    if (s.phase === 'setup') { s.pids = s.pids.filter(p => p !== pid); s.order = s.pids; delete s.pl[pid]; return; }
    if (s.pl[pid].out || s.phase === 'over') return;
    const isCur = current(s) === pid, d = s.debt;
    if (!isCur) s.debt = null;
    else if (d) d.to = null; // their debts are written off; everything goes back to the bank
    const a = s.auction;                               // the auction goes on without them, or ends with their turn
    if (a && isCur) s.auction = null; else if (a) { a.in = a.in.filter(p => p !== pid); if (a.by === pid) { a.by = null; a.high = 0; a.until = ctx.now() + AUCTION; } }
    bankrupt(s, ctx, pid);
    if (!isCur) s.debt = d;
    log(s, `👋 ${ctx.name(pid)} left the game; their streets went back to the bank`);
  },
  keepsRemoved: true,

  // a build can be taken back until something happens that could depend on it (a roll, a deal, a sale…)
  action(s, pid, m, ctx) {
    const before = s.log[0], err = act(s, pid, m, ctx);
    if (!err && !['nav', 'build', 'undo', 'tradewith', 'propose', 'decline', 'withdraw'].includes(m.type) && (s.log[0] !== before || m.type === 'endturn')) s.undo = [];
    return err;
  },

  tv(s, ctx) {
    if (s.phase === 'setup') {
      return { title: 'Street King', components: [
        { t: 'big', label: 'Street King', text: '🏙️ Which city are we buying?', sub: 'Buy streets and transit lines, complete a colour to build houses and hotels, and charge everyone rent.' },
        cityPicker(s), editionPicker(s), D.setting(s),
        { t: 'list', title: 'Players', items: s.pids.map(p => ({ text: `${piece(s, p)} ${ctx.name(p)}`, color: ctx.color(p) })) },
        { t: 'buttons', items: [{ label: `Start in ${CITIES[s.city].name}`, cls: 'primary', act: { type: 'begin' } }] },
      ] };
    }
    if (s.phase === 'over') {
      return { title: 'Street King', components: [
        { t: 'big', label: 'Game over', text: `🏆 ${ctx.name(s.winner)} wins!`, sub: `Net worth $${netWorth(s, s.winner)}`, color: ctx.color(s.winner) },
        standings(s, ctx),
      ] };
    }
    const p = current(s);
    const center = [
      ['buy', 'auction'].includes(s.stage) ? { t: 'street', pic: pic(s, s.landed), text: nm(s, s.landed), sub: s.stage === 'auction' ? `🔨 $${s.auction.high}` : `$${BOARD[s.landed].price}`, color: GROUPS[BOARD[s.landed].g].color } : { t: 'citymark', icon: CITIES[s.city].icon, text: CITIES[s.city].name },
      { t: 'row', children: [
        [{ t: 'big', label: `Turn ${s.turnNo}`, text: ctx.name(p), color: ctx.color(p) }],
        [s.dice ? { t: 'dice', values: s.dice } : null, { t: 'banner', text: stageText(s, ctx), cls: s.stage === 'debt' ? 'bad' : 'info' }, s.stage === 'auction' ? { t: 'timer', endsAt: s.auction.until } : null].filter(Boolean),
      ] },
      paper(s),
      s.newSet ? { t: 'banner', cls: 'good', text: `🏗️ ${ctx.name(s.newSet.pid)} owns all of ${setStreets(s, s.newSet.g)} and can start building!` } : null,
      s.card ? { t: 'banner', text: '🃏 ' + s.card.text, cls: 'warn' } : null,
      { t: 'row', children: [[standings(s, ctx)], [{ t: 'list', items: s.log.slice(0, 5).map(x => ({ text: x })) }]] },
      { t: 'buttons', small: true, items: [{ label: 'Finish now (richest wins)', cls: 'ghost', act: { type: 'finish' }, confirm: 'End the game now? The player with the highest net worth wins.' }] },
    ];
    return { title: 'Street King', components: [boardComp(s, ctx, center)] };
  },

  phone(s, pid, ctx) {
    if (s.phase === 'setup') {
      return { title: 'Street King', components: [{ t: 'big', label: 'Your piece', text: piece(s, pid), sub: 'Look for it on the TV.', color: ctx.color(pid) }]
        .concat(ctx.isHost(pid) ? [cityPicker(s), editionPicker(s), D.setting(s), { t: 'buttons', items: [{ label: `Start in ${CITIES[s.city].name}`, cls: 'primary', act: { type: 'begin' } }] }] : [{ t: 'p', text: `Next stop: ${CITIES[s.city].name}. Waiting for the host to start…`, cls: 'muted' }]) };
    }
    const me = s.pl[pid];
    const header = { t: 'big', label: `${piece(s, pid)} Your cash`, text: '$' + me.cash, sub: me.out ? 'Bankrupt' : `Worth $${netWorth(s, pid)} · on ${nm(s, me.pos)}${me.jail ? ' (in Lockup)' : ''}`, color: ctx.color(pid) };
    if (s.phase === 'over') {
      return { title: 'Game over', components: [{ t: 'big', label: 'Game over', text: s.winner === pid ? 'You win! 🏆' : `${ctx.name(s.winner)} wins`, color: ctx.color(s.winner) }, standings(s, ctx)] };
    }
    if (me.out) return { title: 'Street King', components: [{ t: 'big', text: 'Bankrupt 💸', sub: 'Watch the TV and enjoy the chaos.', color: '#a39fc0' }, standings(s, ctx)] };
    const myTurn = current(s) === pid;
    const screen = s.ui[pid] || 'main';
    const back = { t: 'buttons', items: [{ label: myTurn ? '← Back (it’s your turn!)' : '← Back', cls: myTurn ? 'primary' : 'ghost', act: { type: 'nav', to: 'main' } }] };
    const props = myProps(s, pid);
    const ub = lastBuild(s, pid), undo = ub ? { t: 'card', color: GROUPS[BOARD[ub.i].g].color, children: [{ t: 'p', text: `Built on ${nm(s, ub.i)}. You can take it back until the next roll or deal.` }, { t: 'buttons', small: true, items: [{ label: `↩ Undo (+$${ub.cost})`, act: { type: 'undo' } }] }] } : null;

    if (screen === 'manage') {
      const tiles = (filter, type, sub) => props.filter(i => filter(i)).map(i => ({ label: propLabel(s, i), sub: sub(i), color: GROUPS[BOARD[i].g].color, act: { type, i }, disabled: type === 'build' && me.cash < houseCost(s, i) }));
      const build = tiles(i => canBuild(s, pid, i), 'build', i => `+🏠 $${houseCost(s, i)} → rent $${BOARD[i].base * RENT_X[(s.houses[i] || 0) + 1]}`);
      const sell = tiles(i => canSell(s, pid, i), 'sell', i => `+$${GROUPS[BOARD[i].g].house / 2}`);
      const mort = tiles(i => canMortgage(s, pid, i), 'mortgage', i => `+$${BOARD[i].price / 2}`);
      const unm = tiles(i => s.mort[i], 'unmortgage', i => `−$${unmortgageCost(i)}`);
      return { title: 'Manage', components: [header, back, undo,
        { t: 'list', title: 'Your streets', items: props.map(i => ({ text: propLabel(s, i) + (s.mort[i] ? ' (mortgaged)' : ''), color: GROUPS[BOARD[i].g].color, sub: s.houses[i] ? (s.houses[i] === 5 ? '🏨 hotel' : '🏠'.repeat(s.houses[i])) : '', right: s.mort[i] ? '—' : '$' + rentFor(s, i) })), empty: 'You don’t own any streets yet.' },
        build.length ? { t: 'choice', title: rule(s, 'even') === 'any' ? 'Build' : 'Build (houses go up evenly across a set)', items: build } : { t: 'card', children: [{ t: 'h', text: '🏗️ Nothing to build on yet', sub: 'Own every street of one colour, with none mortgaged, and you can build here. Trading is the quickest way.' }] },
        sell.length ? { t: 'choice', title: 'Sell a house (half price)', items: sell } : null,
        mort.length ? { t: 'choice', title: 'Mortgage (get half the price)', items: mort } : null,
        unm.length ? { t: 'choice', title: 'Pay off a mortgage', items: unm } : null,
      ] };
    }
    if (screen === 'trade') {
      return { title: 'Trade', components: [header, back,
        { t: 'choice', title: 'Trade with…', items: active(s).filter(p => p !== pid).map(p => ({ label: ctx.name(p), sub: `$${s.pl[p].cash} · ${streets(myProps(s, p).length)}`, color: ctx.color(p), act: { type: 'tradewith', target: p } })) },
      ] };
    }
    if (screen === 'trade2' && s.draft[pid]) {
      const to = s.draft[pid];
      const opt = (p) => myProps(s, p).filter(i => !s.houses[i]).map(i => ({ value: String(i), label: propLabel(s, i) + (s.mort[i] ? ' (mortgaged)' : ''), color: GROUPS[BOARD[i].g].color }));
      return { title: 'Trade', components: [header,
        { t: 'h', text: `Deal with ${ctx.name(to)}`, sub: `They have $${s.pl[to].cash}. Streets with houses can’t be traded.` },
        { t: 'form', key: 'trade' + to, clear: false, fields: [
          { type: 'checks', name: 'give', label: 'You give', items: opt(pid), empty: 'No tradeable streets' },
          { type: 'number', name: 'cashGive', label: 'Plus cash from you', min: 0, max: me.cash, value: 0 },
          { type: 'checks', name: 'get', label: 'You get', items: opt(to), empty: 'They have no tradeable streets' },
          { type: 'number', name: 'cashGet', label: 'Plus cash from them', min: 0, value: 0 },
        ], submit: { label: 'Send offer', act: { type: 'propose' } } },
        { t: 'buttons', items: [{ label: 'Cancel', cls: 'ghost', act: { type: 'nav', to: 'main' } }] },
      ] };
    }

    // main screen
    const comps = [header, paper(s)];
    if (s.stage === 'auction') {
      const a = s.auction, b = BOARD[a.i], live = a.in.includes(pid) && a.by !== pid;
      comps.push({ t: 'card', color: GROUPS[b.g].color, children: [
        { t: 'h', text: `🔨 ${nm(s, a.i)}`, sub: a.by ? `${a.by === pid ? 'You have' : ctx.name(a.by) + ' has'} it at $${a.high}` : `No bids yet · usual price $${b.price}` }, { t: 'p', text: propInfo(s, a.i) }, { t: 'timer', endsAt: a.until },
        live ? { t: 'choice', cols: 3, title: 'Your bid', items: STEPS.map(n => ({ label: `$${a.high + n}`, disabled: me.cash < a.high + n, act: { type: 'bidup', add: n, from: a.high } })) } : null,
        live ? { t: 'buttons', small: true, items: [{ label: 'I’m out', cls: 'ghost', act: { type: 'bidout' } }] } : a.by === pid ? null : { t: 'p', cls: 'muted', text: 'You’re out of this one.' },
      ].filter(Boolean) });
    } else if (myTurn) {
      if (s.stage === 'roll') {
        const items = [];
        comps.push(...D.ask(s, pid, 2, me.jail ? '🎲 Try for doubles' : s.again ? '🎲 Roll again (doubles!)' : '🎲 Roll the dice'));
        if (me.jail) {
          items.push({ label: `Pay $${JAIL_FINE} to get out`, act: { type: 'payjail' }, disabled: me.cash < JAIL_FINE });
          if (me.free) items.push({ label: 'Use Get Out Free card', act: { type: 'usefree' } });
        }
        if (items.length) comps.push({ t: 'buttons', stack: true, items });
      } else if (s.stage === 'buy') {
        const i = s.landed, b = BOARD[i];
        comps.push({ t: 'card', color: GROUPS[b.g].color, children: [
          { t: 'street', pic: pic(s, i), text: nm(s, i), color: GROUPS[b.g].color }, { t: 'p', text: propInfo(s, i) },
          { t: 'buttons', items: [{ label: `Buy for $${b.price}`, cls: 'primary', disabled: me.cash < b.price, act: { type: 'buy' } }, { label: 'Pass', act: { type: 'pass' } }] },
          me.cash < b.price ? { t: 'p', text: 'Not enough cash: mortgage something in “Manage” first, or pass.', cls: 'muted' } : null,
        ] });
      } else if (s.stage === 'debt') {
        comps.push({ t: 'banner', text: `You owe $${s.debt.amount}${s.debt.to ? ' to ' + ctx.name(s.debt.to) : ''}. Sell houses or mortgage streets to raise cash.`, cls: 'bad' });
        comps.push({ t: 'buttons', items: [
          { label: `Pay $${s.debt.amount}`, cls: 'primary', disabled: me.cash < s.debt.amount, act: { type: 'paydebt' } },
          { label: 'Declare bankruptcy', cls: 'danger', act: { type: 'bankrupt' }, confirm: 'Give up everything and leave the game?' },
        ] });
      } else {
        comps.push({ t: 'buttons', items: [{ label: 'End turn ✓', cls: 'primary huge', act: { type: 'endturn' } }] });
      }
    } else {
      comps.push({ t: 'banner', text: stageText(s, ctx), cls: 'info' });
    }
    if (s.dice && myTurn && s.stage !== 'roll') comps.push({ t: 'dice', values: s.dice });
    if (s.card && s.card.who === pid) comps.push({ t: 'banner', text: '🃏 ' + s.card.text, cls: 'warn' });

    const incoming = s.trades.filter(t => t.to === pid), outgoing = s.trades.filter(t => t.from === pid);
    const describe = (t, mine) => {
      const a = t.give.map(i => propLabel(s, i)).concat(t.cashGive ? ['$' + t.cashGive] : []).join(', ') || 'nothing';
      const b = t.get.map(i => propLabel(s, i)).concat(t.cashGet ? ['$' + t.cashGet] : []).join(', ') || 'nothing';
      return mine ? `You give ${a} · you get ${b}` : `${ctx.name(t.from)} gives ${a} · you give ${b}`;
    };
    incoming.forEach(t => comps.push({ t: 'card', color: ctx.color(t.from), children: [
      { t: 'p', text: `🤝 Offer from ${ctx.name(t.from)}` }, { t: 'p', text: describe(t, false), cls: 'muted' },
      { t: 'buttons', items: [{ label: 'Accept', cls: 'good', act: { type: 'accept', id: t.id } }, { label: 'Decline', act: { type: 'decline', id: t.id } }] },
    ] }));
    outgoing.forEach(t => comps.push({ t: 'card', children: [
      { t: 'p', text: `Your offer to ${ctx.name(t.to)} (waiting)` }, { t: 'p', text: describe(t, true), cls: 'muted' },
      { t: 'buttons', small: true, items: [{ label: 'Withdraw', cls: 'ghost', act: { type: 'withdraw', id: t.id } }] },
    ] }));

    comps.push(undo);
    const sites = s.stage === 'auction' ? [] : props.filter(i => canBuild(s, pid, i));
    if (sites.length && s.stage !== 'debt') {
      const fresh = s.newSet && s.newSet.pid === pid;
      comps.push({ t: 'card', color: '#2fe07a', children: [
        { t: 'h', text: fresh ? `🎉 You own all of ${setStreets(s, s.newSet.g)}!` : '🏗️ Build', sub: 'Every house pushes the rent up. The fifth becomes a hotel.' },
        { t: 'choice', items: sites.map(i => ({ label: `${(s.houses[i] || 0) === 4 ? '🏨' : '🏠'} ${nm(s, i)}`, color: GROUPS[BOARD[i].g].color, disabled: me.cash < houseCost(s, i),
          sub: `$${houseCost(s, i)}: rent $${BOARD[i].base * (RENT_X[s.houses[i] || 0] * (s.houses[i] ? 1 : 2))} → $${BOARD[i].base * RENT_X[(s.houses[i] || 0) + 1]}`, act: { type: 'build', i } })) },
      ] });
    } else if (props.some(i => !BOARD[i].transit) && s.stage !== 'debt') {
      const g = [...new Set(props.filter(i => !BOARD[i].transit).map(i => BOARD[i].g))].find(x => !ownsGroup(s, pid, x));
      const need = g === undefined ? null : groupIdx(g).find(i => s.owner[i] !== pid);
      if (need != null) comps.push({ t: 'p', cls: 'muted', text: `🏗️ To build, get ${nm(s, need)}${s.owner[need] ? ` from ${ctx.name(s.owner[need])}` : ''}: it completes your set.` });
    }
    comps.push({ t: 'buttons', items: [
      { label: '🏠 Manage streets', act: { type: 'nav', to: 'manage' } },
      { label: '🤝 Trade', act: { type: 'nav', to: 'trade' } },
    ] });
    comps.push({ t: 'list', title: 'Your streets', items: props.map(i => ({ text: propLabel(s, i) + (s.mort[i] ? ' (mortgaged)' : ''), color: GROUPS[BOARD[i].g].color, sub: s.houses[i] ? (s.houses[i] === 5 ? '🏨 hotel' : '🏠'.repeat(s.houses[i])) : '', right: s.mort[i] ? '—' : 'rent $' + rentFor(s, i) })), empty: 'None yet. Land on a street to buy it.' });
    comps.push({ t: 'list', title: 'Latest', items: s.log.slice(0, 3).map(x => ({ text: x })) });
    return { title: myTurn ? 'Your turn!' : 'Street King', components: comps };
  },
};
module.exports.test = { EDITIONS, NEWS, BOARD, rentFor, headline };
