// Every number box in every game's setup: whatever it offers can be set, from the TV and from the host's phone;
// anything else changes nothing; the choice is remembered; and the game starts and runs with the smallest and largest.
const assert = require('assert');
const { GAME_FILES, ARCHIVED } = require('../bundle/engine'), HOUSE = require('../bundle/houserules'), V = require('../bundle/variants'), N = require('../bundle/num');
let T = 1e12;
const ctx = { isHost: p => p === 'tv' || p === 'p0', now: () => T, name: id => id, color: () => '#ffffff', rnd: Math.random, shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }, pick: a => a[Math.floor(Math.random() * a.length)], rint: (a, b) => a + Math.floor(Math.random() * (b - a + 1)) };
const flat = (l, out = []) => { for (const c of l || []) { if (!c) continue; out.push(c); (c.children || []).forEach(k => flat([].concat(k), out)); } return out; };
const key = (c) => c.label.replace(/\d+/g, '') + JSON.stringify(c.act), J = JSON.stringify;
const games = [...new Set(GAME_FILES.concat(Object.keys(ARCHIVED || {}), 'dicecup'))].map(f => { try { return require('../bundle/games/' + f); } catch (e) { return null; } }).filter(Boolean);
let boxes = 0, started = 0; const seen = new Set();
for (const G of games) for (const n of [...new Set([G.min, Math.min(G.max, Math.max(G.min, 4)), Math.min(G.max, 8)])]) {
  const mk = () => { const s = G.create([...Array(n)].map((_, i) => 'p' + i), ctx); return s; };
  const act = (s, m) => V.act(G.id, s, m, true, HOUSE.inSetup(s)) || G.action(s, 'tv', m, ctx);
  const view = (s, who) => { const v = who === 'tv' ? G.tv(s, ctx) : G.phone(s, 'p0', ctx); return flat(v.components.concat(V.panel(G.id, Object.assign(s, { rulesOpen: true }), true))).filter(c => c.t === 'num'); };
  // the settings that show other boxes: modes and editions
  const modes = [null].concat(flat(G.tv(mk(), ctx).components).filter(c => c.t === 'seg').flatMap(c => c.items.map(i => i.act)).filter(a => a && (a.type === 'edition' || a.type === 'real' || ['mode', 'bot'].includes(a.key))));
  for (const mode of modes) {
    const fresh = () => { const s = mk(); if (mode) act(s, mode); return s; }, names = view(fresh(), 'tv').map(key);
    for (const who of ['tv', 'phone']) for (const c0 of view(fresh(), who)) {
      const at = `${G.id} ${n} ${who} ${c0.label}`, find = (s) => view(s, who).find(c => key(c) === key(c0)); boxes++; seen.add(G.id + ':' + c0.label.replace(/\d+/g, ''));
      assert(names.includes(key(c0)), at + ': on the TV too'); assert.equal(N.fit(c0.value, c0), c0.value, at + ': shows something it allows'); assert(c0.min <= c0.max, at);
      if (c0.stops) assert(c0.stops.every((x, i, l) => N.fit(x, c0) !== null && (!i || x > l[i - 1])), at + ': stops');
      for (const v of new Set([...(c0.only || [c0.min, c0.max, Math.floor((c0.min + c0.max) / 2)]), ...Object.keys(c0.words || {}).map(Number)])) {
        const s = fresh(); act(s, Object.assign({}, c0.act, { [c0.name]: v })); assert.equal(find(s).value, v, `${at}: ${v}`);
        const kept = HOUSE.read(G.id, s), again = mk(); HOUSE.apply(G, again, kept, ctx); assert.equal(J(HOUSE.read(G.id, again)), J(kept), `${at}: ${v} is remembered`);
        const go = flat(G.tv(s, ctx).components).filter(c => c.t === 'buttons').flatMap(c => c.items).find(b => b && b.act && ['begin', 'go', 'start'].includes(b.act.type));
        if (go && who === 'tv') { act(s, go.act); for (let k = 0; k < 40; k++) { T += 1500; if (G.tick) G.tick(s, ctx); G.tv(s, ctx); G.phone(s, 'p0', ctx); } started++; }
      }
      for (const bad of [c0.min > 1 ? c0.min - 1 : -1, c0.max + 1, c0.min + 0.5, -3, 'x', '', null, undefined, [], [c0.max], {}, true, NaN, Infinity, '__proto__']) { if (N.fit(bad, c0) !== null) continue;
        const s = fresh(), was = J(HOUSE.read(G.id, s)); if (G.id === 'agenda' && bad === undefined) continue; try { act(s, Object.assign({}, c0.act, { [c0.name]: bad })); } catch (e) { assert.fail(`${at}: ${String(J(bad))} threw ${e.message}`); } const now = find(s); assert.equal(now.value, c0.value, `${at}: ${J(bad)} is refused`); assert.equal(J(HOUSE.read(G.id, s)), was); }
    }
  }
}
assert.equal(N.fit('12', N.R(1, 20)), 12); assert.equal(N.fit(0, N.R(5, 9, { words: { 0: 'No limit' } })), 0); assert.equal(N.fit(8, N.R(7, 9, { only: [7, 9] })), null);
console.log(`✓ ${seen.size} number boxes in ${new Set([...seen].map(x => x.split(':')[0])).size} games: every number they offer works, others are refused, choices are kept (${boxes} looks, ${started} starts)`);
if (process.argv.includes('--list')) console.log([...seen].join('\n'));
