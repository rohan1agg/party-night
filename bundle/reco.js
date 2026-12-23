// "Picked for you": suggests games from what was played on this device. The list of past games lives in the
// TV window's own storage and is never sent anywhere; this file only turns it into a short, explained list.
//
// A play is { g: game id, n: players, at: when it ended, ms: how long, done: reached the end }.
const DAY = 86400000, KEEP = 200, SHOW = 6;
const mid = (G) => { const m = String(G.time || '').match(/(\d+)(?:–(\d+))? min/); return m ? (Number(m[1]) + Number(m[2] || m[1])) / 2 : 30; };

// what's in storage may be old or damaged: keep only entries that make sense
function clean(list) {
  return (Array.isArray(list) ? list : []).filter(p => p && typeof p.g === 'string' && Number.isFinite(p.at) && Number.isFinite(p.n) && Number.isFinite(p.ms)).slice(-KEEP);
}
// a game that was opened and closed again straight away says nothing about what people like
const counts = (p) => p.done || p.ms >= 3 * 60000;

function suggest(games, plays, players, now) {
  const past = clean(plays).filter(counts).filter(p => games.some(G => G.id === p.g));
  if (!past.length) return [];
  const byId = Object.fromEntries(games.map(G => [G.id, G]));
  const own = {}, mood = {}, last = {}; let total = 0, mins = 0;
  for (const p of past) {
    const w = 0.5 ** (Math.max(0, now - p.at) / (30 * DAY)) * (p.done ? 1 : 0.6);   // fades by half every month
    own[p.g] = (own[p.g] || 0) + w; mood[byId[p.g].mood] = (mood[byId[p.g].mood] || 0) + w;
    last[p.g] = Math.max(last[p.g] || 0, p.at); total += w; mins += w * mid(byId[p.g]);
  }
  const usual = mins / total;
  const fav = past[past.length - 1].g;
  return games.filter(G => !players || (players >= G.min && players <= G.max))
    .filter(G => G.mood !== 'drinks' || own[G.id])                                    // never suggest drinking out of the blue
    .map(G => {
      const hours = last[G.id] ? (now - last[G.id]) / 3600000 : Infinity;
      const like = (mood[G.mood] || 0) / total, again = own[G.id] ? Math.min(1, own[G.id] / 3) : 0;
      const score = 1.2 * like + 0.8 * again
        + (own[G.id] ? 0 : 0.35)                                                      // something new
        + 0.4 * Math.max(0, 1 - Math.abs(mid(G) - usual) / 60)                        // about as long as usual
        - (hours < 48 ? 1.2 * (1 - hours / 48) : 0);                                  // but not the one you just played
      const kin = past.slice().reverse().find(p => p.g !== G.id && byId[p.g].mood === G.mood);
      const why = own[G.id] && again >= 0.5 ? 'You play this a lot' : own[G.id] ? 'Play it again' : kin ? `New to you · you played ${byId[kin.g].name}` : 'Something different';
      return { id: G.id, score, why };
    })
    .sort((a, b) => b.score - a.score || (a.id === fav) - (b.id === fav) || a.id.localeCompare(b.id))
    .slice(0, SHOW);
}

module.exports = { suggest, clean, KEEP };
