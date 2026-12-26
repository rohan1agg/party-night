// Global Order: world powers compete for influence, our own design. Everyone plans three moves in secret, at the same
// time, then all first moves are shown together, then all second moves, then the third. Every round one region holds
// a summit: whoever has the most influence there scores.
const N = require('../num');
const rule = require('../variants').of('summit');
const GOODS = { cash: { icon: '💰', name: 'money' }, fuel: { icon: '⚡', name: 'energy' }, food: { icon: '🍞', name: 'food' }, tech: { icon: '💻', name: 'tech' } }, KEYS = Object.keys(GOODS);
const POWERS = {
  usa: ['United States', '🇺🇸', { cash: 2, tech: 2 }], eu: ['European Union', '🇪🇺', { cash: 2, food: 1, tech: 1 }], china: ['China', '🇨🇳', { cash: 2, tech: 1, fuel: 1 }],
  india: ['India', '🇮🇳', { cash: 2, food: 1, fuel: 1 }], brazil: ['Brazil', '🇧🇷', { cash: 2, food: 2 }], russia: ['Russia', '🇷🇺', { cash: 2, fuel: 2 }],
};
// [name, what it needs, longitude, latitude]: the map is drawn from these (public/maps.js)
const REGIONS = [['Caribbean', 'food', -70, 19], ['Andes', 'tech', -73, -16], ['West Africa', 'fuel', -4, 12], ['East Africa', 'tech', 37, -3], ['Middle East', 'food', 46, 27], ['Central Asia', 'tech', 67, 45], ['South-East Asia', 'fuel', 106, 12], ['Pacific Islands', 'food', 162, -9]];
const MOVES = {
  aid: { icon: '📦', name: 'Send aid', does: '1 of what they need: +2 influence. Any other good: +1' },
  build: { icon: '🏗️', name: 'Build a project', does: '3 💰: counts as 2 influence for good, 1 per region' },
  visit: { icon: '🛬', name: 'State visit', does: 'Free: +1 influence. Two visits at once spoil each other' },
  block: { icon: '🚫', name: 'Block', does: '1 💰: rivals’ moves there fail right now. +1 if you caught someone' },
  home: { icon: '🏭', name: 'Work at home', does: 'Collect what your country makes once more' },
}, MKEYS = Object.keys(MOVES);
const NEWS = [
  ['Quiet summer', 'Nothing happens. Enjoy it.', {}], ['Bumper harvest', 'Everyone gets 1 🍞.', { gain: { food: 1 } }], ['New power plants', 'Everyone gets 1 ⚡.', { gain: { fuel: 1 } }], ['A gadget nobody needs', 'Everyone gets 1 💻.', { gain: { tech: 1 } }],
  ['Cheap loans', 'Projects cost 2 💰 this round.', { build: 2 }], ['Concrete runs short', 'Projects cost 4 💰 this round.', { build: 4 }], ['Everyone loves a parade', 'State visits bring 2 influence this round.', { visit: 2 }],
  ['Generous mood', 'Aid brings 1 more influence this round.', { aid: 1 }], ['Open borders', 'Blocks don’t work this round.', { noblock: true }], ['Two for one', 'The summit scores 2 more ⭐ for first place.', { star: 2 }], ['Tax refund', 'Everyone gets 1 💰.', { gain: { cash: 1 } }],
];
const GOALS = {
  globe: ['Seen everywhere', 'Have influence in 7 regions', (s, p) => REGIONS.filter((_, r) => infl(s, p, r) > 0).length >= 7],
  crane: ['Master builder', 'Have 4 projects', (s, p) => REGIONS.filter((_, r) => s.built[r].includes(p)).length >= 4],
  vault: ['Rainy day fund', 'End with 8 goods or more', (s, p) => sum(s.goods[p]) >= 8],
  host: ['Life of the party', 'Come first at 2 summits', (s, p) => s.firsts[p] >= 2],
  africa: ['African partner', 'Lead in West or East Africa, with influence in both', (s, p) => infl(s, p, 2) > 0 && infl(s, p, 3) > 0 && (leads(s, p, 2) || leads(s, p, 3))],
  asia: ['Asian partner', 'Lead in Central or South-East Asia, with influence in both', (s, p) => infl(s, p, 5) > 0 && infl(s, p, 6) > 0 && (leads(s, p, 5) || leads(s, p, 6))],
  sea: ['Sea breeze', 'Lead in the Caribbean or the Pacific, with influence in both', (s, p) => infl(s, p, 0) > 0 && infl(s, p, 7) > 0 && (leads(s, p, 0) || leads(s, p, 7))],
  catch: ['Good timing', 'Catch 3 moves with blocks', (s, p) => s.caught[p] >= 3],
}, GKEYS = Object.keys(GOALS);
const ROUNDS = N.R(4, 8), PLAN_MS = 150000, SHOW_MS = 11000, SCORE_MS = 16000, STARS = { 2: [5, 2], 3: [5, 3], 4: [5, 3, 1], 5: [6, 4, 2], 6: [6, 4, 2] }, GOAL = 4;

const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
const infl = (s, p, r) => (s.v[r][p] || 0) + (s.built[r].includes(p) ? 2 : 0);
const leads = (s, p, r) => infl(s, p, r) > 0 && s.pids.every(q => q === p || infl(s, q, r) < infl(s, p, r));
const flag = (s, p) => POWERS[s.power[p]][1], land = (s, p) => POWERS[s.power[p]][0], stuff = (g) => KEYS.filter(k => g[k]).map(k => `${g[k]} ${GOODS[k].icon}`).join('  ') || 'nothing';
const news = (s) => NEWS[s.news][2], price = (s) => news(s).build || 3, partner = (s, p) => (s.pact[p] && s.pact[s.pact[p]] === p ? s.pact[p] : null);
function log(s, t) { s.log.unshift(t); s.log.length = Math.min(s.log.length, 14); }
function sfx(s, kind) { s.sfxN = (s.sfxN || 0) + 1; s.sfx = { n: s.sfxN, kind }; }
const gain = (s, p, g) => KEYS.forEach(k => { s.goods[p][k] += g[k] || 0; });
// what's left to spend once the moves planned so far are paid for (goods from working at home come too late to plan with)
function purse(s, p) { const g = Object.assign({}, s.goods[p]); for (const m of s.plan[p] || []) { const c = bill(s, m); KEYS.forEach(k => { g[k] -= c[k] || 0; }); } return g; }
const bill = (s, m) => (m.v === 'aid' ? { [m.g]: 1 } : m.v === 'build' ? { cash: price(s) } : m.v === 'block' ? { cash: 1 } : {});
function fits(s, p, m) {
  if (m.v === 'home') return true; if (!REGIONS[m.r]) return false; const g = purse(s, p), c = bill(s, m);
  return KEYS.every(k => g[k] >= (c[k] || 0)) && (m.v !== 'build' || (!s.built[m.r].includes(p) && !s.plan[p].some(x => x.v === 'build' && x.r === m.r))) && (m.v !== 'block' || !news(s).noblock);
}

function startRound(s, ctx) {
  if (!s.pile.length) s.pile = ctx.shuffle(NEWS.map((_, i) => i)); s.news = s.pile.pop(); s.phase = 'plan'; s.plan = {}; s.ready = []; s.pick = {}; s.pact = {}; s.step = -1; s.shown = null; s.until = ctx.now() + PLAN_MS;
  for (const p of s.pids) { s.plan[p] = []; gain(s, p, POWERS[s.power[p]][2]); if (news(s).gain) gain(s, p, news(s).gain); REGIONS.forEach((R, r) => { if (s.built[r].includes(p) && r === s.hosts[s.round - 1]) s.goods[p].cash++; }); }
  log(s, `🗞️ ${NEWS[s.news][0]}`); sfx(s, 'card');
}
function reveal(s, ctx) {                              // pacts are sealed first: both sides get 1 of the good the other makes most of
  if (rule(s, 'pacts') === 'yes') for (const p of s.pids) { const q = partner(s, p); if (q) { const h = POWERS[s.power[q]][2], k = KEYS.filter(x => x !== 'cash').sort((a, b) => (h[b] || 0) - (h[a] || 0))[0]; s.goods[p][k]++; if (s.pids.indexOf(p) < s.pids.indexOf(q)) log(s, `🤝 Pact: ${land(s, p)} and ${land(s, q)}`); } }
  s.phase = 'reveal'; s.step = -1; next(s, ctx);
}
function next(s, ctx) { s.step++; if (s.step >= 3) return summit(s, ctx); resolve(s, ctx); s.until = ctx.now() + SHOW_MS; }
function resolve(s, ctx) {
  const all = s.pids.map(p => ({ p, m: s.plan[p][s.step] })).filter(x => x.m), out = [], N = news(s);
  for (const { p, m } of all) { const c = bill(s, m); KEYS.forEach(k => { s.goods[p][k] -= c[k] || 0; }); }   // planned moves are always covered
  const blocks = (p, r) => (N.noblock ? [] : all.filter(x => x.m.v === 'block' && x.m.r === r && x.p !== p && partner(s, p) !== x.p)), caught = {};
  for (const { p, m } of all) {
    if (m.v === 'home') { gain(s, p, POWERS[s.power[p]][2]); out.push({ p, m, note: `+ ${stuff(POWERS[s.power[p]][2])}` }); continue; }
    if (m.v === 'block') continue;
    const by = blocks(p, m.r);
    if (by.length) { by.forEach(x => { caught[x.p] = (caught[x.p] || 0) + 1; }); const c = bill(s, m); gain(s, p, c); out.push({ p, m, bad: true, note: `blocked by ${by.map(x => land(s, x.p)).join(' and ')}` }); continue; }
    if (m.v === 'visit') { const clash = rule(s, 'visits') === 'clash' && all.some(x => x.p !== p && x.m.v === 'visit' && x.m.r === m.r && !blocks(x.p, m.r).length); if (clash) { out.push({ p, m, bad: true, note: 'two visits at once, nobody noticed' }); continue; } }
    if (m.v === 'build') { if (!s.built[m.r].includes(p)) s.built[m.r].push(p); out.push({ p, m, note: '+2 for good' }); continue; }
    const n = m.v === 'visit' ? N.visit || 1 : (m.g === REGIONS[m.r][1] ? 2 : 1) + (N.aid || 0); s.v[m.r][p] = (s.v[m.r][p] || 0) + n; out.push({ p, m, note: `+${n} influence` });
  }
  for (const { p, m } of all) if (m.v === 'block') { const n = caught[p] || 0; if (n) { s.v[m.r][p] = (s.v[m.r][p] || 0) + 1; s.caught[p] += n; } out.push({ p, m, bad: !n, note: N.noblock ? 'blocks don’t work this round' : n ? `caught ${n}, +1 influence` : 'nobody was there' }); }
  s.shown = out.sort((a, b) => s.pids.indexOf(a.p) - s.pids.indexOf(b.p)); sfx(s, out.some(o => o.bad) ? 'capture' : 'step');
}
// 1st, 2nd and maybe 3rd score. Level: everyone level gets the points of the last place they share
function placing(s, r) {
  const st = STARS[Math.max(2, Math.min(6, s.pids.length))], l = s.pids.filter(p => infl(s, p, r) > 0).sort((a, b) => infl(s, b, r) - infl(s, a, r));
  return l.map(p => { const mine = infl(s, p, r), above = l.filter(q => infl(s, q, r) > mine).length, tied = l.filter(q => infl(s, q, r) === mine).length; return { p, n: mine, place: above + 1, alone: tied === 1, stars: (st[above + tied - 1] || 0) + (above === 0 && tied === 1 ? news(s).star || 0 : 0) }; });
}
function summit(s, ctx) {
  const r = s.hosts[s.round - 1]; s.res = placing(s, r); for (const x of s.res) { s.stars[x.p] += x.stars; if (x.place === 1 && x.alone) s.firsts[x.p]++; }
  const top = s.res[0]; log(s, top ? `⭐ ${REGIONS[r][0]} summit: ${top.alone ? land(s, top.p) : 'level at the top'}` : `⭐ ${REGIONS[r][0]} summit: nobody came`);
  for (const p of Object.keys(s.v[r])) s.v[r][p] = Math.floor(s.v[r][p] / 2);          // the attention moves on. Projects stay
  s.phase = 'score'; s.until = ctx.now() + SCORE_MS; sfx(s, 'win');
}
function after(s, ctx) { if (s.round >= s.rounds) return finish(s); s.round++; startRound(s, ctx); }
const extras = (s, p) => ({ lead: 2 * REGIONS.filter((_, r) => leads(s, p, r)).length, goods: Math.floor(sum(s.goods[p]) / 4), goal: rule(s, 'goals') === 'yes' && s.goal[p] && GOALS[s.goal[p]][2](s, p) ? GOAL : 0 });
const total = (s, p) => s.stars[p] + (s.phase === 'over' ? sum(extras(s, p)) : 0);
const reach = (s, p) => REGIONS.reduce((a, _, r) => a + infl(s, p, r), 0);
function finish(s) { s.phase = 'over'; s.until = 0; s.rank = s.pids.slice().sort((a, b) => total(s, b) - total(s, a) || reach(s, b) - reach(s, a)); sfx(s, 'win'); }

module.exports = {
  id: 'summit', mood: 'board', name: 'Global Order', tagline: 'Like World Order: plan in secret, shake hands, win the world over', min: 2, max: 6, time: '40–60 min', wide: true,
  about: 'Lead a world power from summit to summit. Everyone plans three moves in secret at the same time: send aid, build, visit, or block a rival. Then the plans are shown, one move at a time.',
  okState: (s) => !!s.power && (s.phase === 'setup' || (Array.isArray(s.hosts) && Array.isArray(s.v))),

  create(pids, ctx) { const l = ctx.shuffle(Object.keys(POWERS)); return { pids, phase: 'setup', rounds: 6, power: Object.fromEntries(pids.map((p, i) => [p, l[i % l.length]])), log: [], rank: [], until: 0 }; },

  action(s, pid, m, ctx) {
    const host = ctx.isHost(pid), inGame = s.pids.includes(pid);
    if (s.phase === 'setup') {
      if (m.type === 'power' && inGame) { const c = String(m.v); if (!Object.keys(POWERS).includes(c)) return; if (s.pids.some(p => p !== pid && s.power[p] === c)) return 'Somebody already leads them'; s.power[pid] = c; return; }
      if (host && m.type === 'set' && m.key === 'rounds') s.rounds = N.fit(m.v, ROUNDS) || s.rounds;
      if (host && m.type === 'begin') {
        if (s.pids.length < 2) return 'Global Order needs 2 players'; const all = (f) => Object.fromEntries(s.pids.map(p => [p, f(p)])), bag = ctx.shuffle(GKEYS);
        Object.assign(s, { goods: all(() => ({ cash: 0, fuel: 0, food: 0, tech: 0 })), stars: all(() => 0), firsts: all(() => 0), caught: all(() => 0), v: REGIONS.map(() => ({})), built: REGIONS.map(() => []), hosts: ctx.shuffle(REGIONS.map((_, i) => i)).slice(0, s.rounds), pile: [], round: 1, log: [], res: [], goal: all((p) => bag[s.pids.indexOf(p) % bag.length]) });
        startRound(s, ctx);
      } return;
    }
    if (s.phase === 'over') { if (m.type === 'again' && host) { const { rounds, power, rules } = s; Object.assign(s, module.exports.create(s.pids.slice(), ctx), { rounds, power, rules }); } return; }
    if (m.type === 'next' && host) { if (s.phase === 'plan') reveal(s, ctx); else if (s.phase === 'reveal') next(s, ctx); else after(s, ctx); return; }
    if (s.phase !== 'plan' || !inGame) return; const mine = s.plan[pid], pick = s.pick[pid] || {};
    if (m.type === 'change') { s.ready = s.ready.filter(p => p !== pid); return; }
    if (m.type === 'pact' && rule(s, 'pacts') === 'yes') { const q = m.p == null ? null : String(m.p); if (q === null) { delete s.pact[pid]; return; } if (!s.pids.includes(q) || q === pid) return; if (partner(s, q) && partner(s, q) !== pid) return `${ctx.name(q)} already has a pact`; s.pact[pid] = q; if (partner(s, pid)) sfx(s, 'bet'); return; }
    if (m.type === 'give') {
      const g = String(m.g), q = String(m.p); if (!KEYS.includes(g) || !s.pids.includes(q) || q === pid) return; if (s.ready.includes(pid)) return 'Change your plan first'; if (purse(s, pid)[g] < 1) return `You have no ${GOODS[g].name} to spare`;
      s.goods[pid][g]--; s.goods[q][g]++; log(s, `🎁 ${land(s, pid)} gave ${land(s, q)} 1 ${GOODS[g].icon}`); return;
    }
    if (m.type === 'page') { s.pick[pid] = m.v === 'give' ? { page: 'give' } : {}; return; }
    if (s.ready.includes(pid)) return;
    if (m.type === 'undo') { mine.pop(); s.pick[pid] = {}; return; }
    if (m.type === 'ready') { if (mine.length < 3) return 'Plan all three moves first'; s.ready.push(pid); s.pick[pid] = {}; if (s.pids.every(p => s.ready.includes(p))) reveal(s, ctx); return; }
    if (mine.length >= 3) return;
    const add = (x) => { if (!fits(s, pid, x)) return 'You can’t pay for that'; mine.push(x); s.pick[pid] = {}; };
    if (m.type === 'move') { const v = String(m.v); if (!MKEYS.includes(v)) return; return v === 'home' ? add({ v }) : void (s.pick[pid] = { v }); }
    if (m.type === 'tap' && pick.v) { const r = Number(m.i); if (!REGIONS[r]) return; if (pick.v === 'aid') { s.pick[pid] = { v: 'aid', r }; return; } return add({ v: pick.v, r }); }
    if (m.type === 'good' && pick.v === 'aid' && pick.r != null && KEYS.includes(String(m.g))) return add({ v: 'aid', r: pick.r, g: String(m.g) });
  },

  tick(s, ctx) { if (!s.until || ctx.now() < s.until) return; if (s.phase === 'plan') reveal(s, ctx); else if (s.phase === 'reveal') next(s, ctx); else if (s.phase === 'score') after(s, ctx); },

  remove(s, pid, ctx) {
    s.pids = s.pids.filter(p => p !== pid); s.rank = s.rank.filter(p => p !== pid); if (s.phase === 'setup') return;
    s.v.forEach(v => { delete v[pid]; }); s.built = s.built.map(l => l.filter(p => p !== pid)); s.ready = s.ready.filter(p => p !== pid); delete s.pact[pid]; for (const p of s.pids) if (s.pact[p] === pid) delete s.pact[p];
    if (s.shown) s.shown = s.shown.filter(x => x.p !== pid); s.res = s.res.filter(x => x.p !== pid);
    if (s.phase === 'over') return; log(s, `${ctx.name(pid)} left the table`); if (s.pids.length < 2) return finish(s);
    if (s.phase === 'plan' && s.pids.every(p => s.ready.includes(p))) reveal(s, ctx);
  },

  tv(s, ctx) {
    const title = 'Global Order';
    if (s.phase === 'setup') return { title, components: [{ t: 'h', text: '🌍 Global Order', sub: 'Six world powers, eight regions, and a lot of handshakes.' }, { t: 'list', title: 'At the table', items: s.pids.map(p => ({ text: ctx.name(p), sub: `${flag(s, p)} ${land(s, p)} · makes ${stuff(POWERS[s.power[p]][2])}`, color: ctx.color(p) })) }, { t: 'p', cls: 'muted', text: 'Pick another power on your phone.' }, rounds(s), begin()] };
    if (s.phase === 'over') return { title, components: [{ t: 'row', children: [[world(s, ctx)], [result(s, ctx), counted(s, ctx), { t: 'buttons', items: [{ label: 'Play again', cls: 'primary', act: { type: 'again' } }] }]] }] };
    const side = [];
    if (s.phase === 'plan') side.push(paper(s), { t: 'timer', label: 'Time to plan', endsAt: s.until }, { t: 'p', cls: 'muted', text: `Ready: ${s.pids.filter(p => s.ready.includes(p)).map(p => ctx.name(p)).join(', ') || 'nobody yet'}. Talk, trade and make pacts while you plan.` });
    if (s.phase === 'reveal') side.push(...moves(s, ctx));
    if (s.phase === 'score') side.push(summary(s, ctx));
    side.push({ t: 'buttons', small: true, items: [{ label: s.phase === 'plan' ? 'Don’t wait any longer' : 'Next', cls: s.phase === 'plan' ? 'ghost' : '', act: { type: 'next' } }] });
    return { title, components: [{ t: 'row', children: [[world(s, ctx), standings(s, ctx)], side] }] };
  },

  phone(s, pid, ctx) {
    const title = 'Global Order', host = ctx.isHost(pid), p = pid;
    if (s.phase === 'setup') return { title, components: [{ t: 'big', label: 'You lead', text: `${flag(s, p)} ${land(s, p)}`, sub: `Makes ${stuff(POWERS[s.power[p]][2])} every round`, color: ctx.color(p) }, { t: 'choice', cols: 1, title: 'Pick a power', items: Object.keys(POWERS).map(c => ({ label: `${POWERS[c][1]} ${POWERS[c][0]}`, sub: `makes ${stuff(POWERS[c][2])}`, selected: s.power[p] === c, disabled: s.pids.some(q => q !== p && s.power[q] === c), act: { type: 'power', v: c } })) }].concat(host ? [rounds(s), begin()] : [{ t: 'p', cls: 'muted', text: 'Waiting for the VIP to start…' }]) };
    if (s.phase === 'over') return { title: 'Game over', components: [result(s, ctx), counted(s, ctx)].concat(host ? [{ t: 'buttons', items: [{ label: 'Play again', cls: 'primary', act: { type: 'again' } }] }] : []) };
    if (s.phase === 'reveal') return { title, components: [...moves(s, ctx), bag(s, p, s.goods[p]), planned(s, p), secret(s, p)].filter(Boolean) };
    if (s.phase === 'score') return { title, components: [summary(s, ctx), hosts(s), standings(s, ctx), secret(s, p)].filter(Boolean) };
    const pick = s.pick[p] || {}, mine = s.plan[p], done = s.ready.includes(p), left = purse(s, p), n = mine.length, back = { t: 'buttons', small: true, items: [{ label: '↩ Back', cls: 'ghost', act: { type: 'page' } }] };
    if (done) return { title, components: [{ t: 'big', cls: 'wait', text: 'Plan sent', sub: `Waiting for ${s.pids.filter(q => !s.ready.includes(q)).map(q => ctx.name(q)).join(', ')}` }, { t: 'timer', endsAt: s.until }, planned(s, p), { t: 'buttons', small: true, items: [{ label: 'Change my plan', cls: 'ghost', act: { type: 'change' } }] }, pacts(s, p, ctx), secret(s, p)].filter(Boolean) };
    if (pick.page === 'give') return { title, components: [bag(s, p, left), ...s.pids.filter(q => q !== p).map(q => ({ t: 'choice', cols: 4, title: `Give ${ctx.name(q)}, ${flag(s, q)} ${land(s, q)}`, items: KEYS.map(k => ({ label: GOODS[k].icon, sub: `you have ${left[k]}`, disabled: !left[k], act: { type: 'give', p: q, g: k } })) })), back] };
    if (pick.v === 'aid' && pick.r != null) { const R = REGIONS[pick.r]; return { title: `Move ${n + 1} of 3`, components: [{ t: 'h', text: `📦 What do you send to ${R[0]}?`, sub: `They need ${GOODS[R[1]].icon} ${GOODS[R[1]].name}.` }, { t: 'choice', cols: 2, items: KEYS.map(k => ({ label: `${GOODS[k].icon} ${GOODS[k].name}`, sub: `+${(k === R[1] ? 2 : 1) + (news(s).aid || 0)} influence · you have ${left[k]}`, disabled: !left[k], act: { type: 'good', g: k } })) }, back] }; }
    if (pick.v) return { title: `Move ${n + 1} of 3`, components: [{ t: 'h', text: `${MOVES[pick.v].icon} ${MOVES[pick.v].name}: where?`, sub: MOVES[pick.v].does }, { t: 'choice', cols: 1, items: REGIONS.map((R, r) => ({ r, ok: pick.v === 'aid' ? KEYS.some(k => left[k]) : fits(s, p, { v: pick.v, r }) })).sort((a, b) => when(s, a.r) - when(s, b.r)).map(({ r, ok }) => ({ label: `${GOODS[REGIONS[r][1]].icon} ${REGIONS[r][0]}${r === s.hosts[s.round - 1] ? ' ⭐ now' : ''}`, sub: spot(s, r, p, ctx), disabled: !ok, act: { type: 'tap', i: r } })) }, back] };
    const c = [paper(s), { t: 'timer', label: 'Time to plan', endsAt: s.until }, bag(s, p, left)];
    if (n) c.push(planned(s, p));
    if (n < 3) c.push({ t: 'choice', cols: 1, title: `Move ${n + 1} of 3`, items: MKEYS.map(v => ({ label: `${MOVES[v].icon} ${MOVES[v].name}`, sub: v === 'build' ? MOVES[v].does.replace('3 💰', `${price(s)} 💰`) : v === 'home' ? `+ ${stuff(POWERS[s.power[p]][2])}, to spend from next round` : MOVES[v].does, disabled: v === 'aid' ? !KEYS.some(k => left[k]) : v !== 'home' && !REGIONS.some((_, r) => fits(s, p, { v, r })), act: { type: 'move', v } })) });
    c.push({ t: 'buttons', items: [n === 3 ? { label: 'Send the plan', cls: 'primary', act: { type: 'ready' } } : null, n ? { label: 'Take back the last move', cls: 'ghost', act: { type: 'undo' } } : null, { label: '🎁 Give goods', cls: 'ghost', act: { type: 'page', v: 'give' } }].filter(Boolean) }, pacts(s, p, ctx), secret(s, p), hosts(s), standings(s, ctx));
    return { title: 'Plan in secret', components: c.filter(Boolean) };
  },
};

const rounds = (s) => (N.num('Summits', s.rounds, ROUNDS, { type: 'set', key: 'rounds' }, { sub: 'Usually 6. Eight visits every region' }));
const begin = () => ({ t: 'buttons', items: [{ label: 'Open the first summit', cls: 'primary', act: { type: 'begin' } }] });
const when = (s, r) => { const k = s.hosts.indexOf(r); return k < s.round - 1 ? 99 : k; };
const spot = (s, r, me, ctx) => `you ${infl(s, me, r)}${s.pids.filter(q => q !== me && infl(s, q, r)).sort((a, b) => infl(s, b, r) - infl(s, a, r)).map(q => ` · ${flag(s, q)} ${infl(s, q, r)}`).join('')}${when(s, r) < 99 && when(s, r) >= s.round ? ` · summit in round ${when(s, r) + 1}` : ''}`;
const paper = (s) => ({ t: 'big', label: `Round ${s.round} of ${s.rounds} · summit in ${REGIONS[s.hosts[s.round - 1]][0]}`, text: `🗞️ ${NEWS[s.news][0]}`, sub: NEWS[s.news][1] });
const hosts = (s) => ({ t: 'list', title: 'Coming summits', items: s.hosts.map((r, i) => ({ r, i })).slice(s.round - 1).map(({ r, i }) => ({ text: REGIONS[r][0], sub: `needs ${GOODS[REGIONS[r][1]].icon} ${GOODS[REGIONS[r][1]].name}`, right: i === s.round - 1 ? 'now' : `round ${i + 1}` })) });
const bag = (s, p, g) => ({ t: 'goods', title: `${flag(s, p)} Left to spend`, items: KEYS.map(k => ({ icon: GOODS[k].icon, n: g[k], name: GOODS[k].name })) });
const said = (m) => `${MOVES[m.v].icon} ${MOVES[m.v].name}${m.r != null ? `: ${REGIONS[m.r][0]}` : ''}${m.g ? ` ${GOODS[m.g].icon}` : ''}`;
const planned = (s, p) => (s.plan[p].length ? { t: 'list', title: 'Your plan', items: s.plan[p].map((m, i) => ({ text: said(m), right: String(i + 1) })) } : null);
const secret = (s, p) => (rule(s, 'goals') === 'yes' ? { t: 'list', title: `Your secret goal · ${GOAL} ⭐ at the end`, items: [{ text: GOALS[s.goal[p]][0], sub: GOALS[s.goal[p]][1], right: GOALS[s.goal[p]][2](s, p) ? '✓ so far' : '' }] } : null);
function pacts(s, p, ctx) {
  if (rule(s, 'pacts') !== 'yes') return null; const q = partner(s, p);
  return { t: 'choice', cols: 1, title: 'A pact this round: 1 good each, and no blocking each other', items: s.pids.filter(x => x !== p).map(x => ({ label: `${flag(s, x)} ${ctx.name(x)}`, sub: q === x ? 'agreed ✓ tap to call it off' : s.pact[p] === x ? 'asked. They have to tap you too' : s.pact[x] === p ? 'wants a pact with you!' : partner(s, x) ? 'has a pact already' : 'tap to offer', selected: s.pact[p] === x, disabled: !!partner(s, x) && q !== x, act: s.pact[p] === x ? { type: 'pact' } : { type: 'pact', p: x } })) };
}
const moves = (s, ctx) => [{ t: 'big', label: `Round ${s.round} of ${s.rounds}`, text: `${['First', 'Second', 'Third'][s.step]} moves`, sub: `Summit in ${REGIONS[s.hosts[s.round - 1]][0]}` }, { t: 'list', items: s.shown.map(x => ({ text: `${flag(s, x.p)} ${said(x.m)}`, sub: `${ctx.name(x.p)} · ${x.note}`, color: ctx.color(x.p), right: x.bad ? '✗' : '✓' })), empty: 'Nobody planned anything' }];
const summary = (s, ctx) => ({ t: 'list', title: `⭐ The ${REGIONS[s.hosts[s.round - 1]][0]} summit`, items: s.res.map(x => ({ text: `${flag(s, x.p)} ${ctx.name(x.p)}`, sub: `${x.n} influence${x.alone ? '' : ', level'}`, color: ctx.color(x.p), right: x.stars ? `+${x.stars} ⭐` : '' })), empty: 'Nobody has any influence here' });
const standings = (s, ctx) => ({ t: 'list', title: 'Stars', items: s.pids.slice().sort((a, b) => total(s, b) - total(s, a)).map(p => ({ text: `${flag(s, p)} ${ctx.name(p)}`, sub: `${stuff(s.goods[p])}${partner(s, p) ? ` · 🤝 ${flag(s, partner(s, p))}` : ''}`, color: ctx.color(p), right: `${total(s, p)} ⭐` })) });
const counted = (s, ctx) => ({ t: 'list', title: 'The count', items: s.rank.map(p => { const x = extras(s, p); return { text: `${flag(s, p)} ${ctx.name(p)}`, sub: `summits ${s.stars[p]} · leading regions ${x.lead} · goods ${x.goods}${rule(s, 'goals') === 'yes' ? ` · “${GOALS[s.goal[p]][0]}” ${x.goal ? '+' + x.goal : 'missed'}` : ''}`, color: ctx.color(p), right: `${total(s, p)} ⭐` }; }) });
function result(s, ctx) { const [a, b] = s.rank, tie = b && total(s, a) === total(s, b) && reach(s, a) === reach(s, b); return { t: 'big', label: 'The last summit is over', text: !a ? 'Nobody won' : tie ? 'It’s a dead heat!' : `🏆 ${ctx.name(a)} wins!`, sub: a && !tie ? `${flag(s, a)} ${land(s, a)}, with ${total(s, a)} ⭐` : '', color: a && !tie ? ctx.color(a) : undefined }; }
// the world; the screen draws it (public/maps.js)
const world = (s, ctx) => ({ t: 'world', items: REGIONS.map((R, r) => { const k = s.hosts.indexOf(r), hit = s.phase === 'reveal' ? s.shown.filter(x => x.m.r === r) : []; return { name: R[0], icon: GOODS[R[1]].icon, lon: R[2], lat: R[3], now: s.phase !== 'over' && k === s.round - 1 || undefined, tag: s.phase === 'over' || k < 0 ? '' : k === s.round - 1 ? 'SUMMIT' : k >= s.round ? `round ${k + 1}` : 'done', v: s.pids.filter(p => infl(s, p, r)).sort((a, b) => infl(s, b, r) - infl(s, a, r)).map(p => ({ c: ctx.color(p), f: flag(s, p), n: infl(s, p, r), built: s.built[r].includes(p) })), hits: hit.map(x => ({ c: ctx.color(x.p), icon: MOVES[x.m.v].icon, bad: x.bad })) }; }) });
module.exports.test = { POWERS, REGIONS, GOODS, KEYS, MOVES, MKEYS, NEWS, GOALS, infl, leads, purse, fits, placing, total, partner, extras, reach };
