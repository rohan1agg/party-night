// "Picked for you": suggests games from what was played on this device. The list of past games lives in the
// TV window's own storage and is never sent anywhere; this file only turns it into a short, explained list.
//
// It's for the host and the people in the room together: what this device has seen, and what each player here has played.
//
// A play is { g: game id, n: players, p: who played, at: when it ended, ms: how long, done: reached the end }. `p` holds the
// phones' anonymous ids, never names. Plays from before Dec 23, 2026 don't have it and only count for the host.
const DAY = 86400000, KEEP = 200, SHOW = 6;
const mid = (G) => { const m = String(G.time || '').match(/(\d+)(?:–(\d+))? min/); return m ? (Number(m[1]) + Number(m[2] || m[1])) / 2 : 30; };

// what's in storage may be old or damaged: keep only entries that make sense
function clean(list) {
  return (Array.isArray(list) ? list : []).filter(p => p && typeof p.g === 'string' && Number.isFinite(p.at) && Number.isFinite(p.n) && Number.isFinite(p.ms)).slice(-KEEP);
}
// a game that was opened and closed again straight away says nothing about what people like
const counts = (p) => p.done || p.ms >= 3 * 60000;

// one taste: how much each game and each kind of game was played, and how lately. Fades by half every month.
function taste(past, byId, now) {
  const t = { own: {}, mood: {}, last: {}, total: 0, mins: 0 };
  for (const p of past) {
    const w = 0.5 ** (Math.max(0, now - p.at) / (30 * DAY)) * (p.done ? 1 : 0.6), m = byId[p.g].mood;
    t.own[p.g] = (t.own[p.g] || 0) + w; t.mood[m] = (t.mood[m] || 0) + w; t.last[p.g] = Math.max(t.last[p.g] || 0, p.at); t.total += w; t.mins += w * mid(byId[p.g]);
  }
  return t;
}
const again = (t, id) => (t.own[id] ? Math.min(1, t.own[id] / 3) : 0);
function rate(t, G, now) {
  const hours = t.last[G.id] ? (now - t.last[G.id]) / 3600000 : Infinity;
  return 1.2 * (t.mood[G.mood] || 0) / t.total + 0.8 * again(t, G.id)
    + (t.own[G.id] ? 0 : 0.35)                                                      // something new
    + 0.4 * Math.max(0, 1 - Math.abs(mid(G) - t.mins / t.total) / 60)               // about as long as usual
    - (hours < 48 ? 1.2 * (1 - hours / 48) : 0);                                    // but not the one just played
}
const mean = (l) => l.reduce((a, b) => a + b, 0) / l.length;

// `here`: ids of the players in the room. The host's taste is everything played on this device. Every player here who
// has played before has a taste too, and they all count the same. The more of them we know, the more the group counts.
function suggest(games, plays, players, now, here = []) {
  const byId = Object.fromEntries(games.map(G => [G.id, G])), past = clean(plays).filter(counts).filter(p => Object.prototype.hasOwnProperty.call(byId, p.g));
  if (!past.length) return [];
  const host = taste(past, byId, now), of = (id) => past.filter(p => Array.isArray(p.p) && p.p.includes(id));
  const group = here.map(of).filter(l => l.length).map(l => taste(l, byId, now)), share = group.length ? 0.7 * group.length / here.length : 0;
  const ours = past.filter(p => Array.isArray(p.p) && p.p.some(id => here.includes(id))), known = ours.length ? ours : past;
  const fav = past[past.length - 1].g;
  return games.filter(G => !players || (players >= G.min && players <= G.max))
    .filter(G => G.mood !== 'drinks' || known.some(p => p.g === G.id))                // never suggest drinking out of the blue
    .map(G => {
      const score = (1 - share) * rate(host, G, now) + (share ? share * mean(group.map(t => rate(t, G, now))) : 0);
      const kin = known.slice().reverse().find(p => p.g !== G.id && byId[p.g].mood === G.mood), fans = group.filter(t => t.own[G.id]).length;
      const why = fans > 1 && mean(group.map(t => again(t, G.id))) >= 0.5 ? 'Your group plays this a lot'
        : fans > 1 ? `${fans} of you have played this`
        : group.length > 1 && host.own[G.id] && !fans ? 'New to this group'
        : again(host, G.id) >= 0.5 ? 'You play this a lot' : host.own[G.id] ? 'Play it again' : kin ? `New to you · you played ${byId[kin.g].name}` : 'Something different';
      return { id: G.id, score, why };
    })
    .sort((a, b) => b.score - a.score || (a.id === fav) - (b.id === fav))    // still equal: the usual order
    .slice(0, SHOW);
}

module.exports = { suggest, clean, KEEP };
