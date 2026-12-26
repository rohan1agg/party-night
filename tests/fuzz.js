// Random play-throughs of every game: players tap random buttons, fill forms with junk and sometimes get
// removed mid-game. Fails if any game throws. Run: npm test  (or: node tests/fuzz.js chips 200)
const path = require('path');
const GAMES_DIR = path.join(__dirname, '..', 'bundle', 'games');
const ALL = eval(/const GAME_FILES = (\[.*?\]);/.exec(require('fs').readFileSync(path.join(GAMES_DIR, '..', 'engine.js'), 'utf8'))[1]);

let T = 1e12;
const names = {};
const ctx = {
  isHost: p => p === 'p0' || p === 'tv', now: () => T, player: id => ({ id }), name: id => names[id] || id, color: () => '#fff',
  shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; },
  pick: a => a[Math.floor(Math.random() * a.length)], rint: (l, h) => l + Math.floor(Math.random() * (h - l + 1)),
};

// a random swipe across touching letters (and sometimes nonsense)
function swipe(size) {
  if (Math.random() < 0.1) return ctx.pick([null, 'abc', [], [0, 0, 1], [0, 99], [0, size * size - 1, 1], [-1, 0, 1], [0.5, 1, 2]]);
  const path = [ctx.rint(0, size * size - 1)];
  for (let k = ctx.rint(1, 5); k > 0; k--) {
    const at = path[path.length - 1], next = [...Array(size * size).keys()].filter(i => !path.includes(i) && Math.max(Math.abs(Math.floor(i / size) - Math.floor(at / size)), Math.abs(i % size - at % size)) === 1);
    if (!next.length) break; path.push(ctx.pick(next));
  }
  return path;
}
// every action a screen offers
function acts(comps, out = []) {
  for (const c of comps || []) {
    if (!c) continue;
    if (c.t === 'num') [c.min, c.max, ctx.rint(c.min, c.max), 0, 'x'].forEach(v => out.push(Object.assign({}, c.act, { [c.name]: v })));
    if (c.t === 'pick') c.items.forEach(i => out.push(Object.assign({}, c.act, { [c.name]: i.value })));
    if (c.items && (c.t === 'buttons' || c.t === 'choice' || c.t === 'cards' || c.t === 'seg' || c.t === 'hand' || c.t === 'mjhand')) c.items.forEach(b => b && b.act && !b.disabled && out.push(b.act));
    if (c.t === 'form') {
      const v = {};
      c.fields.forEach(f => { v[f.name] = f.type === 'checks' ? f.items.filter(() => Math.random() < 0.4).map(i => i.value) : f.type === 'number' ? ctx.rint(0, 50) : f.type === 'select' ? ctx.pick(f.items).value : ctx.pick(['zzq', 'qqx', 'blorp', '<b>x</b>']); });
      out.push(Object.assign({}, c.submit.act, { values: v }));
    }
    if (c.t === 'hexes') c.spots.concat(c.tiles).forEach(i => i.act && out.push(i.act));
    if (c.t === 'seabed') c.tiles.forEach(i => i.act && out.push(i.act));
    if (c.t === 'lgrid' && c.act) for (let k = 0; k < 6; k++) out.push(Object.assign({}, c.act, { path: swipe(c.size) }));
    if (c.t === 'cboard') c.cells.forEach(i => i.act && out.push(i.act));
    if (c.t === 'ludo') c.tokens.forEach(x => x.act && out.push(x.act));
    if (c.t === 'rboard') [c.zero, ...c.nums, ...c.cols, ...c.dozens, ...c.outs].forEach(x => x.act && out.push(x.act));
    if (c.children) c.children.forEach(ch => acts(Array.isArray(ch) ? ch : [ch], out));
    if (Array.isArray(c.center)) acts(c.center, out);
  }
  return out;
}

const only = process.argv[2], rounds = Number(process.argv[3]) || 25;
const V = require('../bundle/variants');
let failed = 0;
for (const g of only ? [only] : ALL) {
  const G = require(path.join(GAMES_DIR, g));
  let errs = 0;
  for (let game = 0; game < rounds; game++) {
    const n = Math.min(G.max, ctx.rint(Math.max(G.min, 4), 8));
    const all = [...Array(n)].map((_, i) => 'p' + i); all.forEach(p => { names[p] = p; });
    const s = G.create(all.slice(), ctx);
    // every other game is played with random house rules
    if (V.has(G.id) && game % 2) { s.rules = {}; for (const [k, r] of Object.entries(V.RULES[G.id])) s.rules[k] = ctx.pick(r.opts)[0]; }
    // and the editions take turns
    if (s.edition && G.test && G.test.EDITIONS) G.action(s, 'tv', { type: 'edition', v: Object.keys(G.test.EDITIONS)[game % Object.keys(G.test.EDITIONS).length] }, ctx);
    for (let step = 0; step < 2500; step++) {
      T += ctx.rint(0, 4000);
      try {
        if (G.tick) G.tick(s, ctx);
        if (G.step && s.phase === 'play') for (let k = 0; k < 12; k++) JSON.stringify(G.step(s, ctx, Object.fromEntries(s.pids.map(p => [p, { mx: ctx.rint(-1, 1), my: ctx.rint(-1, 1), ax: ctx.rint(-1, 1), ay: ctx.rint(-1, 1), b: [ctx.rint(0, 3), ctx.rint(0, 3), ctx.rint(0, 3)], at: T, gap: 20 }])), ctx.rint(1, 100) / 1000));
        if (Math.random() < 0.004 && s.pids.length > 1) {
          const victim = ctx.pick(s.pids.filter(p => p !== 'p0'));
          if (victim) { const e = G.remove && G.remove(s, victim, ctx); if (!e && s.pids.includes(victim) && !G.keepsRemoved) s.pids = s.pids.filter(p => p !== victim); }
        }
        const who = ctx.pick(s.pids.concat(['tv']));
        JSON.stringify(G.tv(s, ctx));
        const v = who === 'tv' ? G.tv(s, ctx) : G.phone(s, who, ctx); JSON.stringify(v);
        const a = acts(v.components).filter(x => (x.type !== 'finish' && x.type !== 'bankrupt') || Math.random() < 0.02);
        // phones send actions through the shell, which uses 'k' (the player's key) and 'session' itself:
        // a game action carrying either would be overwritten on the way and silently fail
        const bad = a.find(x => 'k' in x || 'session' in x);
        if (bad) throw new Error(`action uses a reserved field (k or session): ${JSON.stringify(bad)}`);
        if (a.length) G.action(s, who, ctx.pick(a), ctx);
      } catch (e) { errs++; if (errs < 3) console.log(g, e.stack.split('\n').slice(0, 3).join(' | ')); break; }
      if (s.phase === 'over') break;
    }
  }
  console.log(`${errs ? '✗' : '✓'} ${G.name}: ${rounds} random games${errs ? `, ${errs} crashed` : ''}`);
  failed += errs;
}
process.exit(failed ? 1 : 0);
