// Rule checks for Narrow Straits. Run: npm test
const assert = require('assert'); let T = 2e12, n = 0; const ok = (name, f) => { f(); n++; console.log('✓ ' + name); };
const K = require('../bundle/games/choke'), Q = K.test, { game, ctx: base } = require('./choke-sim'), ctx = Object.assign({}, base, { now: () => T, isHost: p => p === 'tv' }), P = (k) => [...Array(k)].map((_, i) => 'p' + i);
const war = (k, rules) => { const s = K.create(P(k), ctx); s.rules = rules || {}; s.pids.forEach((p, i) => { s.land[p] = ['india', 'korea', 'egypt', 'brazil', 'usa'][i]; }); K.action(s, 'tv', { type: 'begin' }, ctx); return s; };
const go = (s, to) => { for (let i = 0; i < 30 && s.phase !== to; i++) K.action(s, 'tv', { type: 'next' }, ctx); assert.equal(s.phase, to); };
const stock = (s, o) => s.pids.forEach((p, i) => { s.stock[p] = Object.assign({ energy: 0, chips: 0, minerals: 0, food: 0 }, o[i] || { energy: 1, chips: 1, minerals: 1, food: 1 }); });
const deal = (s, a, b, give, get, fee) => { const e = (m, p = a) => K.action(s, p, m, ctx); let r = e({ type: 'open', to: b }); if (r) return r; give.forEach(g => { r = r || e({ type: 'add', side: 'give', g }); }); get.forEach(g => e({ type: 'add', side: 'get', g })); if (fee) e({ type: 'fee', g: fee }); r = r || e({ type: 'send' }); return r || e({ type: 'accept', id: s.offers.find(o => o.from === a && o.to === b).id }, b); };

ok('no good is ever missing, and secrets stay off the TV and other phones', () => {
  for (let i = 0; i < 60; i++) {
    const k = 3 + i % 3, s = war(k), l = s.pids.map(p => s.ind[p]); assert.equal(new Set(l.flatMap(x => [x[0].g, x[1].g])).size, 4); assert(l.every(x => x[0].g !== x[1].g)); assert.equal(new Set(s.pids.map(p => s.goal[p].id)).size, k);
    if (k === 4) for (const j of [0, 1]) assert.equal(new Set(l.map(x => x[j].g)).size, 4); if (k === 5) assert.deepEqual(Q.KEYS.map(g => l.filter(x => x[1].g === g).length).sort(), [0, 1, 2, 2]);
  }
  const s = war(4); go(s, 'deals'); stock(s, [{ food: 4 }, { chips: 4 }]); assert(!deal(s, 'p0', 'p1', ['food', 'food'], ['chips'])); go(s, 'orders'); K.action(s, 'p2', { type: 'sabotage', c: 3 }, ctx); K.action(s, 'p1', { type: 'word', id: s.deals[0].id, keep: false }, ctx);
  for (const v of [K.tv(s, ctx), K.phone(s, 'p3', ctx)]) { const j = JSON.stringify(v); for (const x of ['sabotaging', 'you give', 'Break it']) assert(!j.includes(x), x); s.pids.filter(p => p !== 'p3').forEach(p => assert(!j.includes(Q.AGENDAS[s.goal[p].id][1]))); }
  K.action(s, 'p3', { type: 'spy', to: 'p1', what: 'deals' }, ctx); assert.match(JSON.stringify(K.phone(s, 'p3', ctx)), /South Korea’s deals: gives India 1 💾 for 2 🍞/); K.action(s, 'p3', { type: 'spy', to: 'p1', what: 'secret' }, ctx); assert.equal(s.intel.p3.length, 1, 'one order a round');
});
ok('keeping, breaking, running short and hitting back', () => {
  let s = war(3); go(s, 'deals'); stock(s, [{ food: 3, minerals: 1, energy: 1 }, { chips: 3, food: 1, energy: 1, minerals: 1 }]); assert(!deal(s, 'p0', 'p1', ['food'], ['chips'])); assert.match(deal(s, 'p0', 'p1', ['food'], ['chips']), /already/); assert.match(deal(s, 'p0', 'p2', ['chips'], ['food']), /any more/);
  go(s, 'results'); assert.deepEqual([s.inf.p0, s.inf.p1], [1, 1]); assert.deepEqual(s.stock.p0, { energy: 0, chips: 0, minerals: 0, food: 1 }); assert.equal(s.stab.p0, 5);
  s = war(3); go(s, 'deals'); stock(s, [{ food: 2, minerals: 1, energy: 1 }, { chips: 3, food: 1, energy: 1, minerals: 1 }]); s.inf.p1 = 3; deal(s, 'p0', 'p1', ['food'], ['chips']); go(s, 'orders'); K.action(s, 'p1', { type: 'word', id: s.deals[0].id, keep: false }, ctx);
  go(s, 'results'); assert.equal(s.inf.p1, 2); assert.equal(s.stab.p0, 4, 'no chips'); assert.equal(s.stock.p1.food, 1); assert.equal(s.stock.p1.chips, 2);
  go(s, 'verdict'); go(s, 'news'); assert.deepEqual(s.may, [{ p: 'p0', q: 'p1' }]); K.action(s, 'p0', { type: 'strike', to: 'p1' }, ctx); assert.equal(Q.ten(s, 'p0', 'p1').lvl, 1); assert.equal(s.grant.length, 0, 'a free one gives nothing back');
  go(s, 'deals'); s.event = null; stock(s, [{ food: 3 }, { chips: 3, food: 1 }]); deal(s, 'p0', 'p1', ['food'], ['chips'], 'food'); assert.deepEqual(Q.sends(s.deals[0], 'p1'), { chips: 1, food: 1 }, 'the target pays 1 more'); assert.deepEqual(Q.sends(s.deals[0], 'p0'), { food: 1 });
});
ok('ships, shutting, embargoes and what fits through', () => {
  let s = war(4); assert.equal(Q.holder(s, 3), null, 'India and Korea are level at Hormuz'); go(s, 'act'); K.action(s, 'p0', { type: 'ship', c: 3 }, ctx); assert.equal(Q.holder(s, 3), 'p0'); assert.match(K.action(s, 'p0', { type: 'ship', c: 3 }, ctx), /Wait/);
  K.action(s, 'p1', { type: 'escalate', to: 'p0' }, ctx); assert.deepEqual(s.grant, [{ p: 'p0', q: 'p1' }]); s.ten[Q.pair('p0', 'p1')].lvl = 2; assert.equal(Q.room(s, 'p1'), 2, 'an embargo closes what they control'); assert.equal(Q.room(s, 'p0'), 4);
  s = war(4); s.ships[3] = { p0: 2, p1: 1 }; go(s, 'deals'); stock(s, [0, { food: 3, energy: 1, minerals: 1, chips: 1 }, { chips: 3 }]); deal(s, 'p1', 'p2', ['food', 'food'], ['chips', 'chips', 'chips']); go(s, 'act');
  assert.equal(K.action(s, 'p0', { type: 'shut', c: 3 }, ctx), undefined); assert.equal(s.stab.p0, 4); assert.equal(Q.room(s, 'p0'), 4, 'whoever shut it can still use it'); assert.equal(Q.room(s, 'p1'), 2); for (const p of ['p1', 'p2', 'p3']) K.action(s, p, { type: 'pass' }, ctx);
  assert.equal(s.phase, 'port'); assert.deepEqual(s.done.sort(), ['p0', 'p2', 'p3']); assert.equal(s.load.p1.length, 2); assert(K.action(s, 'p1', { type: 'load', i: [0, 1, 2].find(i => !s.load.p1.includes(i)) }, ctx)); K.action(s, 'p1', { type: 'ready' }, ctx);
  assert.equal(s.phase, 'results'); assert.equal(s.stock.p1.chips, 2); assert.equal(s.stock.p2.chips, 0, 'the one that didn’t fit came back, and was used');
});
ok('sabotage, guards, honest clues and accusations', () => {
  const s = war(4); go(s, 'orders'); K.action(s, 'p3', { type: 'sabotage', c: 3 }, ctx); K.action(s, 'p2', { type: 'sabotage', to: 'p1', i: 0 }, ctx); K.action(s, 'p0', { type: 'guard', to: 'p1' }, ctx); go(s, 'results');
  assert.equal(s.hit.length, 1); assert.equal(s.bench.p2, 2, 'caught by the guard'); assert.match(s.news.map(x => x.text).join(), /Egypt was caught/); assert(!Q.suspects(s, s.hit[0]).includes('p2'), 'already accounted for');
  s.inf.p3 = 3; K.action(s, 'p0', { type: 'blame', i: 0, to: 'p3' }, ctx); K.action(s, 'p1', { type: 'blame', i: 0, to: 'p0' }, ctx); go(s, 'verdict'); assert.equal(s.inf.p3, 1); assert.equal(s.inf.p0, 4, '2 for being right, 2 for being accused'); assert.equal(s.inf.p1, 0); assert(s.grant.some(x => x.p === 'p0' && x.q === 'p3'), 'Hormuz is India’s, so India may hit back');
  go(s, 'news'); assert.equal(s.shut[3], 'sabotage'); assert(!Q.canAgent(s, 'p2') && !Q.canAgent(s, 'p3')); assert(!Q.targets(s, 'p0').some(t => t.c === 3), 'not twice in a row'); let seen = 0;
  for (let g = 0; g < 80; g++) { const x = war(4); go(x, 'orders'); const by = 'p' + g % 4, l = Q.targets(x, by), t = l[g % l.length]; K.action(x, by, t.c != null ? { type: 'sabotage', c: t.c } : { type: 'sabotage', to: t.p, i: t.i }, ctx); go(x, 'results'); const m = /relies on (.+)|doesn’t rely on (.+)/.exec(x.hit[0].clue); if (m) { seen++; assert.equal(Q.via(x, by).some(c => Q.PORTS[c][0] === (m[1] || m[2])), !!m[1], x.hit[0].clue); } } assert(seen > 10);
});
ok('whole games by simulated players end, and stay within bounds', () => { for (let g = 0; g < 90; g++) { const { s } = game(3 + g % 3, g % 2 ? { embargo: 'free', wrong: 3, down: 'less', terms: 'yes' } : {}); for (const p of s.pids) { assert(s.stab[p] >= 0 && s.stab[p] <= 5 && s.inf[p] >= 0 && Q.fleet(s, p) <= 6); assert(Object.values(s.stock[p]).every(x => x >= 0)); } assert(!s.out.includes(s.rank[0])); } });
console.log(`\n${n} checks passed`);
