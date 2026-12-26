// Fire in the Hole: a jetpack squad shooter. Two teams, a shop, and a bomb to plant or to stop; or everyone for
// themselves. Our own characters, places, prices and rules. An action game: the TV window calls step() for every frame
// and draws the world (public/arena.js), and phones stream their sticks and buttons (public/pad.js).
const N = require('../num');
const rule = require('../variants').of('fire');
const RUN = 350, bend = (v) => Math.sign(v) * Math.max(0, Math.min(1, (Math.abs(v) - 0.12) / 0.5));   // full speed well before the edge of the stick
const W = 1600, H = 900, PW = 16, PH = 26, FULL = 100, BUY = 10, CAP = 6000, PLANT = 2.5, DEFUSE = 4, FUSE = 30, ROUND = 75, MIST = 95;
const TEAMS = [{ name: 'Orange', color: '#ff9440' }, { name: 'Blue', color: '#4aa3ff' }];
// walls are [x, y, width, height]; a site is where the bomb goes; home[0] is where the attackers start
const MAPS = {
  mine: { name: 'Old mine', sites: [{ n: 'A', x: 1040, y: 380, w: 200 }, { n: 'B', x: 1030, y: 860, w: 220 }], home: [{ x: 130, y: 860 }, { x: 1470, y: 860 }],
    walls: [[0, 860, 1600, 40], [0, 640, 250, 22], [360, 700, 250, 22], [700, 590, 220, 22], [470, 470, 220, 22], [120, 410, 240, 22], [880, 380, 320, 22], [1290, 560, 310, 22], [1330, 300, 200, 22], [620, 250, 200, 22], [770, 780, 60, 80], [1240, 790, 60, 70]] },
  docks: { name: 'Night harbour', pit: 850, sites: [{ n: 'A', x: 1210, y: 400, w: 200 }, { n: 'B', x: 900, y: 760, w: 150 }], home: [{ x: 130, y: 780 }, { x: 1470, y: 780 }],
    walls: [[0, 780, 500, 120], [1100, 780, 500, 120], [600, 760, 400, 26], [80, 570, 240, 22], [420, 520, 200, 22], [720, 430, 200, 22], [1060, 400, 300, 22], [1400, 590, 200, 22], [250, 330, 220, 22], [620, 210, 260, 22], [1010, 610, 170, 22], [700, 690, 60, 70], [1250, 700, 60, 80], [330, 700, 60, 80]] },
  roofs: { name: 'Rooftops', pit: 895, sites: [{ n: 'A', x: 1360, y: 300, w: 160 }, { n: 'B', x: 1020, y: 640, w: 200 }], home: [{ x: 130, y: 650 }, { x: 1480, y: 560 }],
    walls: [[0, 650, 380, 250], [500, 560, 260, 340], [880, 640, 280, 260], [1280, 560, 320, 340], [120, 430, 200, 22], [560, 330, 220, 22], [900, 420, 220, 22], [1250, 300, 220, 22], [330, 220, 180, 22], [600, 490, 60, 70], [1130, 570, 30, 70]] },
  // seen from above: no jetpacks and no falling, you walk any way you like. y is how far down the picture. The bottom half mirrors the top
  market: { name: 'Market (from above)', flat: true, w: 2000, h: 1045, sites: [{ n: 'A', x: 1470, y: 200, w: 240, h: 180 }, { n: 'B', x: 1470, y: 845, w: 240, h: 180 }], home: [{ x: 130, y: 522 }, { x: 1890, y: 522 }],
    walls: [[0, 0, 2000, 24], [280, 300, 24, 150], [440, 220, 340, 170], [940, 190, 250, 160], [1300, 24, 24, 90], [1300, 220, 24, 144], [1324, 340, 156, 24], [1590, 340, 110, 24], [1700, 24, 24, 80], [1700, 220, 24, 144], [560, 24, 110, 60, 'stall'], [1060, 24, 110, 60, 'stall'], [1400, 90, 60, 60, 'crate'], [1600, 240, 60, 60, 'crate']].flatMap(r => [r, [r[0], 1045 - r[1] - r[3], ...r.slice(2)]])
      .concat([[0, 0, 24, 1045], [1976, 0, 24, 1045], [1790, 420, 24, 205], [940, 462, 120, 120, 'fountain'], [610, 480, 110, 60, 'stall'], [1200, 505, 110, 60, 'stall'], [1560, 470, 50, 105]]),
    spots: [[130, 130], [360, 110], [600, 150], [860, 120], [860, 300], [600, 430], [1130, 420], [1240, 200], [1500, 200], [1640, 110], [1850, 110], [1440, 420]].flatMap(([x, y]) => [{ x, y }, { x, y: 1045 - y }]).concat([{ x: 130, y: 522 }, { x: 1890, y: 522 }]) },
  woods: { name: 'Treetops', sites: [{ n: 'A', x: 1210, y: 410, w: 200 }, { n: 'B', x: 1120, y: 860, w: 220 }], home: [{ x: 130, y: 860 }, { x: 1470, y: 860 }],
    walls: [[0, 860, 1600, 40], [170, 700, 240, 22], [500, 640, 210, 22], [40, 520, 230, 22], [340, 420, 190, 22], [690, 470, 250, 22], [1000, 650, 220, 22], [1330, 690, 190, 22], [1080, 410, 260, 22], [1390, 540, 210, 22], [560, 250, 190, 22], [900, 240, 200, 22], [620, 790, 60, 70], [900, 780, 60, 80]] },
  snow: { name: 'Ice station', pit: 885, sites: [{ n: 'A', x: 1360, y: 430, w: 200 }, { n: 'B', x: 1140, y: 800, w: 180 }], home: [{ x: 130, y: 800 }, { x: 1470, y: 800 }],
    walls: [[0, 800, 560, 100], [1040, 800, 560, 100], [650, 730, 300, 24], [90, 610, 230, 22], [410, 540, 200, 22], [700, 420, 200, 22], [980, 570, 190, 22], [1230, 430, 260, 22], [1390, 620, 210, 22], [230, 360, 220, 22], [550, 240, 200, 22], [900, 230, 220, 22], [400, 720, 60, 80], [1290, 720, 60, 80]] },
  yard: { name: 'Container yard (from above)', flat: true, w: 2000, h: 1045, sites: [{ n: 'A', x: 1530, y: 190, w: 240, h: 180 }, { n: 'B', x: 1530, y: 855, w: 240, h: 180 }], home: [{ x: 130, y: 522 }, { x: 1890, y: 522 }],
    walls: [[0, 0, 2000, 24], [270, 140, 90, 240, 'container'], [470, 100, 240, 90, 'container'], [470, 300, 240, 90, 'container'], [840, 24, 90, 210, 'container'], [810, 340, 240, 90, 'container'], [1060, 130, 240, 90, 'container'], [1180, 320, 90, 60, 'crate'], [1390, 330, 200, 80, 'container'], [1330, 60, 60, 60, 'crate'], [1720, 110, 90, 240, 'container']].flatMap(r => [r, [r[0], 1045 - r[1] - r[3], ...r.slice(2)]])
      .concat([[0, 0, 24, 1045], [1976, 0, 24, 1045], [540, 477, 170, 90, 'container'], [970, 492, 60, 60, 'crate'], [1330, 477, 170, 90, 'container']]),
    spots: [[130, 110], [400, 90], [590, 245], [770, 120], [760, 340], [1000, 280], [1110, 470], [1000, 80], [1330, 270], [1500, 180], [1660, 390], [1890, 110]].flatMap(([x, y]) => [{ x, y }, { x, y: 1045 - y }]).concat([{ x: 130, y: 522 }, { x: 1890, y: 522 }]) },
  museum: { name: 'Night at the museum (from above)', flat: true, w: 2000, h: 1045, sites: [{ n: 'A', x: 1560, y: 190, w: 240, h: 180 }, { n: 'B', x: 1560, y: 855, w: 240, h: 180 }], home: [{ x: 130, y: 522 }, { x: 1890, y: 522 }],
    walls: [[0, 0, 2000, 24], [420, 24, 24, 150], [420, 300, 24, 130], [444, 406, 200, 24], [780, 406, 440, 24], [1300, 24, 24, 110], [1300, 250, 24, 180], [1324, 406, 130, 24], [1590, 406, 204, 24], [1770, 24, 24, 120], [1770, 270, 24, 136], [170, 130, 70, 150, 'case'], [560, 110, 120, 60, 'case'], [560, 260, 120, 60, 'case'], [860, 180, 180, 70, 'case'], [1140, 100, 60, 60, 'pillar'], [1140, 280, 60, 60, 'pillar'], [1370, 300, 60, 60, 'case']].flatMap(r => [r, [r[0], 1045 - r[1] - r[3], ...r.slice(2)]])
      .concat([[0, 0, 24, 1045], [1976, 0, 24, 1045], [880, 477, 240, 90, 'bones'], [560, 492, 60, 60, 'pillar'], [1400, 487, 110, 70, 'case']]),
    spots: [[130, 80], [320, 220], [500, 80], [620, 215], [760, 120], [760, 330], [1000, 330], [1090, 80], [1240, 200], [1500, 190], [1700, 330], [1890, 110], [1250, 470]].flatMap(([x, y]) => [{ x, y }, { x, y: 1045 - y }]).concat([{ x: 130, y: 522 }, { x: 1890, y: 522 }]) },
};
// first aid: one case at a time. It gives this much back, moves on if nobody takes it for so many seconds, and once taken, the next one takes so long
const AID = { heal: 50, stay: 12, back: 8 };
// places for it: [x, the ledge it stands on], as well as everywhere people start
const KITS = {
  mine: [[720, 250], [120, 640], [1450, 560]], docks: [[750, 210], [200, 570], [1500, 590]], roofs: [[670, 330], [200, 430], [1010, 420]],
  woods: [[655, 250], [150, 520], [1500, 540]], snow: [[800, 420], [200, 610], [1500, 620]],
  market: [[1000, 425], [380, 522], [1690, 522]], yard: [[860, 522], [415, 270], [1640, 522]], museum: [[760, 522], [330, 330], [1690, 522]],
};
const GUNS = {
  pistol: { name: 'Pistol', price: 0, cool: 0.22, dmg: 20, speed: 1500, spread: 0.025, life: 1, mag: 12, load: 1.1, kick: 0.25 },
  smg: { name: 'SMG', price: 700, cool: 0.08, dmg: 12, speed: 1400, spread: 0.06, life: 0.7, mag: 30, load: 1.5, kick: 0.1 },
  shotgun: { name: 'Shotgun', price: 800, cool: 0.8, dmg: 12, speed: 1300, spread: 0.17, life: 0.3, mag: 6, load: 2, kick: 0.3, n: 7 },
  rifle: { name: 'Rifle', price: 1500, cool: 0.12, dmg: 22, speed: 1900, spread: 0.02, life: 1, mag: 30, load: 1.9, kick: 0.14 },
  sniper: { name: 'Sniper', price: 2200, cool: 1.3, dmg: 90, speed: 3200, spread: 0, life: 1, mag: 5, load: 2.4, kick: 0.6 },
};
const KIT = { vest: { name: 'Vest', price: 400 }, frag: { name: 'Grenade', price: 200 }, smoke: { name: 'Smoke', price: 200 } };
const SKILL = { easy: { react: 0.9, wobble: 0.42, fire: 2, eye: 520 }, normal: { react: 0.55, wobble: 0.28, fire: 4, eye: 640 }, hard: { react: 0.3, wobble: 0.15, fire: 6, eye: 800 } };
const BOTS = ['Pickle', 'Biscuit', 'Turnip', 'Waffles', 'Gravy', 'Crumpet', 'Noodle', 'Mustard'], GREY = ['#9aa7b8', '#7fd1ae', '#c9a06a', '#b79ad6', '#d98f8f', '#8fc1d9', '#c4c979', '#a8a8a8'];
const hyp = Math.hypot, clampN = (v, a) => Math.max(-a, Math.min(a, v)), IDLE = { mx: 0, my: 0, ax: 0, ay: 0, b: null, at: Infinity };

const hits = (r, x, y, pw, ph) => x + pw > r[0] && x - pw < r[0] + r[2] && y + ph > r[1] && y - ph < r[1] + r[3];
const wallAt = (M, x, y, pw = 0, ph = 0) => M.walls.find(r => hits(r, x, y, pw, ph));
function sees(M, a, b, pw = 0, ph = 0) {                // nothing solid between two points (or in the way of a whole body)
  const n = Math.ceil(hyp(b.x - a.x, b.y - a.y) / 14);
  for (let i = 1; i < n; i++) if (wallAt(M, a.x + (b.x - a.x) * i / n, a.y + (b.y - a.y) * i / n, pw, ph)) return false;
  return true;
}
const wide = (M) => M.w || W, tall = (M) => M.h || H;
// half a person's height, how far their feet are below the middle, and where their gun is; from above a person is as long as they're wide
const half = (M) => (M.flat ? PW : PH), feet = (M) => (M.flat ? 0 : PH), hip = (M) => (M.flat ? 0 : 6);
const map = (s) => MAPS[s.w.map], all = (s) => Object.values(s.w.pots), alive = (s) => all(s).filter(p => p.dead <= 0);
const foes = (s, p) => alive(s).filter(o => o !== p && (s.w.mode === 'ffa' || o.team !== p.team)), attacks = (s, p) => p.team === s.w.att;
function misty(s, a, b) {                              // smoke between two people hides them from the computer's players
  return s.w.smokes.some(q => { const dx = b.x - a.x, dy = b.y - a.y, t = Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.y - a.y) * dy) / (dx * dx + dy * dy || 1))); return hyp(a.x + dx * t - q.x, a.y + dy * t - q.y) < MIST - 15; });
}
const onSite = (M, p) => M.sites.find(q => Math.abs(p.x - q.x) < q.w / 2 && Math.abs(p.y + feet(M) - q.y) < (M.flat ? q.h / 2 : 6));

// ---------- people ----------
const arm = (p, gun) => { p.gun = gun; p.mag = GUNS[gun].mag; p.loading = 0; };
function fresh(p) { return Object.assign(p, { hp: FULL, fuel: 1, cool: 0, heat: 0, dead: 0, safe: 0, vx: 0, vy: 0, jet: false, work: 0, loading: 0, mag: GUNS[p.gun].mag, last: null, mind: null, ready: false }); }
function person(id, name, color, bot, team) { return fresh({ id, name, color, bot, team, x: 0, y: 0, face: 1, aim: 0, gun: 'pistol', vest: 0, frags: 0, mists: 0, spare: 0, money: 0, pops: 0, falls: 0, plants: 0, seen: null, gap: 0, quiet: 0 }); }
// for everyone-for-themselves: the free ledge furthest from the others
function spot(s, ctx, far) {
  const M = map(s), at = M.spots || M.walls.filter(r => r[2] > 100 && r[1] > 90).map(r => ({ x: r[0] + r[2] / 2 + ctx.rint(-50, 50), y: r[1] - PH - 1 })).filter(p => !wallAt(M, p.x, p.y, PW, PH));
  const score = (p) => Math.min(1200, ...alive(s).map(o => hyp(o.x - p.x, o.y - p.y))) + ctx.rint(0, far ? 150 : 900);
  const p = at.map(p => [score(p), p]).sort((a, b) => b[0] - a[0])[0][1]; return { x: p.x, y: p.y };
}
// how many computer players join a free for all: eight people at most, and somebody to play against
const helpers = (s) => Math.min(8 - s.pids.length, s.pids.length === 1 ? Math.max(1, s.bots) : s.bots), least = (s) => Math.max(1, ...[0, 1].map(t => s.pids.filter(p => s.team[p] === t).length));
function begin(s, ctx) {
  const ffa = s.mode === 'ffa', names = Object.keys(MAPS), bots = ctx.shuffle(BOTS.map((_, i) => i)); let k = 0;
  s.w = { mode: s.mode, t: -3, left: s.mins * 60, map: s.map === 'any' ? ctx.pick(names) : s.map, pots: {}, shots: [], frags: [], smokes: [], items: [], kits: [], nextItem: 4, n: 0, bomb: null, score: [0, 0], round: 0, att: 0, stage: 'live', end: null };
  const w = s.w, bot = (team) => { const i = bots[k++], id = 'bot' + k; w.pots[id] = person(id, BOTS[i], GREY[i], true, team); };
  s.pids.forEach(p => { w.pots[p] = person(p, ctx.name(p), ctx.color(p), false, ffa ? 0 : s.team[p]); });
  if (ffa) {
    lay(s, ctx); const n = helpers(s); for (let i = 0; i < n; i++) bot(0);
    all(s).forEach(p => { p.dead = 1; }); all(s).forEach(p => { Object.assign(p, spot(s, ctx, true)); p.dead = 0; p.safe = 1.5; p.frags = 2; });
  } else {
    const size = Math.max(s.size, ...[0, 1].map(t => s.pids.filter(p => s.team[p] === t).length));
    [0, 1].forEach(t => { while (all(s).filter(p => p.team === t).length < size) bot(t); });
    w.att = ctx.rint(0, 1); w.first = w.att; purse(s); round(s, ctx);
  }
  s.phase = 'play';
}
// where the first aid can turn up, and putting it somewhere new: a good way from the last place, and not in anybody's lap
const nooks = (s) => { const M = map(s), up = M.flat ? 0 : PH + 1; return KITS[s.w.map].map(([x, y]) => ({ x, y: y - up })).concat((M.spots || M.walls.filter(r => r[2] > 100 && r[1] > 90).map(r => ({ x: r[0] + r[2] / 2, y: r[1] - up }))).filter(p => !wallAt(M, p.x, p.y, PW, PH))); };
function lay(s, ctx) {
  const w = s.w, last = w.kits && w.kits[0] || w.lastKit; w.kits = []; if (rule(s, 'aid') !== 'on') return; const all0 = nooks(s), far = last ? all0.filter(p => hyp(p.x - last.x, p.y - last.y) > wide(map(s)) / 4) : all0, clear = far.filter(p => alive(s).every(o => hyp(o.x - p.x, o.y - p.y) > 160));
  const at = ctx.pick(clear.length ? clear : far); w.kits = [{ x: at.x, y: at.y, left: AID.stay }]; w.lastKit = { x: at.x, y: at.y };
}
const purse = (s) => all(s).forEach(p => { p.money = rule(s, 'money') === 'rich' ? CAP : 500; p.gun = 'pistol'; p.vest = p.frags = p.mists = 0; });

// ---------- rounds ----------
function round(s, ctx) {
  const w = s.w, M = map(s); w.round++; w.stage = 'buy'; w.t = -BUY; w.left = ROUND; w.shots = []; w.frags = []; w.smokes = []; w.items = []; w.kits = []; lay(s, ctx); w.end = null; w.plan = ctx.rint(0, 1);
  [0, 1].forEach(t => {
    const h = M.home[t === w.att ? 0 : 1], team = all(s).filter(p => p.team === t);
    team.forEach((p, i) => { if (p.dead > 0) { p.gun = 'pistol'; p.vest = p.frags = p.mists = 0; } fresh(p); if (rule(s, 'money') === 'rich') p.money = CAP; const off = (i - (team.length - 1) / 2) * (M.flat ? 86 : 62); p.x = h.x + (M.flat ? 0 : off); p.y = M.flat ? h.y + off : h.y - PH - 0.01; p.face = h.x < wide(M) / 2 ? 1 : -1; p.aim = p.face > 0 ? 0 : Math.PI; if (p.bot) stock(s, ctx, p); });
  });
  const team = all(s).filter(p => p.team === w.att), who = ctx.pick(team); w.bomb = { at: 'held', by: who.id, x: who.x, y: who.y };
}
const COST = (id) => (GUNS[id] || KIT[id]).price;
function cannot(p, id) {
  if (typeof id !== 'string' || (!Object.hasOwn(GUNS, id) && !Object.hasOwn(KIT, id))) return 'No such thing';
  if (p.gun === id || (id === 'vest' && p.vest >= 50) || (id === 'frag' && p.frags >= 2) || (id === 'smoke' && p.mists >= 1)) return 'You have that already';
  return p.money < COST(id) ? 'Not enough money' : null;
}
function buy(p, id) { p.money -= COST(id); if (GUNS[id]) arm(p, id); else if (id === 'vest') p.vest = 50; else if (id === 'frag') p.frags++; else p.mists++; }
function stock(s, ctx, p) {
  const want = p.gun !== 'pistol' ? [] : p.money >= 2600 && ctx.rint(0, 3) === 0 ? ['sniper'] : p.money >= 1500 ? ['rifle'] : p.money >= 1000 || ctx.rint(0, 2) === 0 ? [ctx.pick(['smg', 'shotgun'])] : [];
  [...want, 'vest', 'frag', 'smoke'].forEach(id => { if (!cannot(p, id) && !(id === 'smoke' && ctx.rint(0, 1))) buy(p, id); });
}
function settle(s, team, why, ev) {                    // a round is won
  const w = s.w; if (w.stage === 'done') return; w.stage = 'done'; w.score[team]++; w.end = { team, why, t: 5 };
  all(s).forEach(p => { p.work = 0; p.money = Math.min(CAP, p.money + (p.team === team ? 1500 : 1100)); }); ev.push({ k: 'round', team, why });
}
function verdict(s, ev) {
  const w = s.w, up = [0, 1].map(t => alive(s).filter(p => p.team === t).length), d = 1 - w.att, planted = w.bomb.at === 'planted';
  if (!up[d] && (planted || up[w.att])) settle(s, w.att, 'All the defenders are down', ev);
  else if (!up[w.att] && !planted) settle(s, d, 'All the attackers are down', ev);
  else if (!planted && w.left <= 0) settle(s, d, 'Time ran out', ev);
}
function next(s, ctx, ev) {
  const w = s.w;
  if (Math.max(...w.score) >= s.target) return finish(s, ev);
  if (w.round === s.target - 1) { w.att = 1 - w.att; purse(s); all(s).forEach(p => { p.dead = 1; }); w.swap = w.round + 1; }   // half-time: change sides, and start again from nothing
  round(s, ctx); ev.push({ k: 'view' });
}
function finish(s, ev) { s.phase = 'over'; s.w.left = Math.max(0, s.w.left); s.sfxN = (s.sfxN || 0) + 1; s.sfx = { n: s.sfxN, kind: 'win' }; ev.push({ k: 'end' }); }

// ---------- fighting ----------
function hurt(s, p, dmg, by, ev, how, head) {
  const w = s.w; if (p.dead > 0 || p.safe > 0 || dmg <= 0 || w.stage === 'done') return; const from = by && w.pots[by];
  if (from && from !== p && w.mode === 'bomb' && from.team === p.team && rule(s, 'mates') !== 'on') return;
  if (p.vest > 0 && how !== 'fall') { const soak = Math.min(p.vest, dmg * 0.45); p.vest -= soak; dmg -= soak; }
  p.hp -= dmg; ev.push({ k: 'hit', who: p.id, x: p.x, y: p.y, head });
  if (from && from !== p) p.last = { by, t: w.t };
  if (p.hp > 0) return;
  const credit = from && from !== p ? by : p.last && w.t - p.last.t < 4 ? p.last.by : null, k = credit && w.pots[credit], mate = k && w.mode === 'bomb' && k.team === p.team;
  p.dead = w.mode === 'ffa' ? 2.2 : 1; p.falls++; p.last = null; p.work = 0; p.jet = false;
  if (k && !mate) { k.pops++; k.money = Math.min(CAP, k.money + 200); } else if (mate) k.pops--; else if (w.mode === 'ffa' && rule(s, 'own') === 'lose') p.pops--;
  if (p.gun !== 'pistol' && how !== 'fall') { w.items.push({ kind: p.gun, x: p.x, y: p.y, n: ++w.n, drop: true, vy: -200 }); if (w.items.length > 12) w.items.shift(); }
  if (w.bomb && w.bomb.by === p.id) loose(s, p, how === 'fall');
  ev.push({ k: 'pop', who: p.id, by: k ? k.id : null, x: p.x, y: p.y, color: w.mode === 'ffa' ? p.color : TEAMS[p.team].color, how, head });
}
// the bomb falls where its carrier was; out of a pit it comes back to the attackers' start
function loose(s, p, lost) { const h = map(s).home[0]; s.w.bomb = { at: 'loose', x: lost ? h.x : p.x, y: lost ? h.y - 12 : p.y, vy: 0, not: p.id, wait: 0.8 }; }
function burst(s, b, ev) {
  const M = map(s); ev.push({ k: 'boom', x: b.x, y: b.y });
  for (const p of alive(s)) {
    const dx = p.x - b.x, dy = p.y - b.y, d = hyp(dx, dy), f = (1 - d / 180) * (sees(M, b, p) ? 1 : 0.3); if (f <= 0) continue;
    p.vx += dx / (d || 1) * 520 * f; p.vy += dy / (d || 1) * 520 * f - (M.flat ? 0 : 160 * f); hurt(s, p, 20 + 100 * f, b.by, ev, 'frag');
  }
}
function shoot(s, ctx, p, ev) {
  const g = GUNS[p.gun], M = map(s), loose = g.spread + p.heat * 0.09 + (p.air && p.gun !== 'shotgun' ? 0.03 : 0); p.cool = g.cool; p.safe = 0; p.heat = Math.min(1, p.heat + g.kick);
  for (let i = 0; i < (g.n || 1); i++) {
    const a = p.aim + loose * ctx.rint(-100, 100) / 100, sx = p.x, sy = p.y - hip(M), x = sx + Math.cos(a) * 28, y = sy + Math.sin(a) * 28;
    if (sees(M, { x: sx, y: sy }, { x, y })) s.w.shots.push({ x, y, vx: Math.cos(a) * g.speed, vy: Math.sin(a) * g.speed, by: p.id, g: p.gun, life: g.life });
  }
  if (p.gun === 'shotgun' || p.gun === 'sniper') { p.vx -= Math.cos(p.aim) * 130; if (M.flat) p.vy -= Math.sin(p.aim) * 130; }
  ev.push({ k: 'shot', who: p.id, g: p.gun, x: p.x + Math.cos(p.aim) * 38, y: p.y - hip(M) + Math.sin(p.aim) * 38, a: p.aim });
  if (--p.mag <= 0) reload(p, ev);
}
function reload(p, ev) {
  const g = GUNS[p.gun]; if (p.loading > 0 || p.mag >= g.mag) return;
  if (p.spare === 1 && p.gun !== 'pistol') { p.spare = 0; arm(p, 'pistol'); return; }   // everyone for themselves: a gun you found runs out
  if (p.spare > 1) p.spare--;
  p.loading = g.load; ev.push({ k: 'load', who: p.id, g: p.gun, load: g.load, x: p.x, y: p.y });
}

// ---------- the computer's players: a map of ways from ledge to ledge, made once ----------
const nets = {};
function net(M) {
  const id = Object.keys(MAPS).find(k => MAPS[k] === M); if (nets[id]) return nets[id];
  const grid = () => { const out = []; for (let y = 60; y < tall(M); y += 77) for (let x = 60; x < wide(M); x += 80) out.push([x, y]); return out; };
  const pts = (M.flat ? grid() : M.walls.flatMap(r => { const y = r[1] - PH - 8, out = []; for (let x = r[0] + 40; x < r[0] + r[2] - 20; x += 170) out.push([x, y]); return out.concat([[r[0] - 32, y], [r[0] + r[2] + 32, y], [r[0] + r[2] / 2, y]]); }))
    .map(([x, y]) => ({ x, y })).filter(q => q.x > PW && q.x < wide(M) - PW && q.y > half(M) && !wallAt(M, q.x, q.y, PW + 3, half(M) + 3));
  const n = pts.length, d = pts.map((a, i) => pts.map((b, j) => (i === j ? 0 : hyp(a.x - b.x, a.y - b.y) < (M.flat ? 170 : M.pit ? 380 : 620) && sees(M, a, b, PW + 2, half(M) + 2) ? hyp(a.x - b.x, a.y - b.y) + (M.flat ? 1 : Math.max(0, a.y - b.y) * 0.5 + 25) : Infinity)));
  for (let k = 0; k < n; k++) for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (d[i][k] + d[k][j] < d[i][j]) d[i][j] = d[i][k] + d[k][j];
  return nets[id] = { pts, d };
}
function way(M, p, to) {
  const body = half(M) - (M.flat ? 0 : 2), foe = body - (M.flat ? 0 : 2);
  if (sees(M, p, to, PW, body) && (!M.pit || hyp(to.x - p.x, to.y - p.y) < 380)) return to;
  const N = net(M), end = N.pts.map((q, i) => [hyp(q.x - to.x, q.y - to.y) + (sees(M, q, to, PW, foe) ? 0 : 900), i]).sort((a, b) => a[0] - b[0])[0][1];
  let best = null, least = Infinity; N.pts.forEach((q, i) => { const a = hyp(q.x - p.x, q.y - p.y), v = a + N.d[i][end]; if (a > 26 && (!M.pit || a < 380) && v < least && sees(M, p, q, PW, body)) { least = v; best = q; } });
  return best || N.pts.map(q => [hyp(q.x - p.x, q.y - p.y), q]).filter(x => x[0] > 26).sort((a, b) => a[0] - b[0])[0][1];
}
function wish(s, ctx, p, b) {                          // where to go, and whether to stand still there
  const w = s.w, M = map(s), B = w.bomb, up = M.flat ? 0 : PH + 1, near = (q) => hyp(q.x - p.x, q.y - p.y), site = (i) => ({ x: M.sites[i].x + b.side * M.sites[i].w * 0.3, y: M.sites[i].y - up });
  const by = (q, far) => { const t = { x: q.x + b.side * far, y: q.y - up }; return M.flat && !sees(M, q, t, PW, PW) ? { x: q.x, y: q.y } : t; };   // next to something, but not in or behind a wall
  // hurt, and first aid isn't far: get it, unless the bomb needs them more
  const busy = w.mode === 'bomb' && (B.at === 'planted' ? !attacks(s, p) : B.at === 'held' && B.by === p.id && onSite(M, p)), kit = p.hp < 55 && !busy && (w.kits || []).find(k => near(k) < 620);
  if (kit) return { to: kit };
  if (w.mode === 'ffa') { const it = w.items.filter(i => i.kind !== 'med' || p.hp < 70).sort((x, y) => near(x) - near(y))[0], foe = foes(s, p).sort((x, y) => near(x) - near(y))[0]; return { to: it && (!foe || near(it) < near(foe) || p.hp < 40) ? it : foe }; }
  const mates = alive(s).filter(o => o.team === p.team), closest = (q) => mates.slice().sort((x, y) => hyp(x.x - q.x, x.y - q.y) - hyp(y.x - q.x, y.y - q.y))[0] === p;
  if (attacks(s, p)) {
    if (B.at === 'held' && B.by === p.id) return onSite(M, p) ? { still: true } : { to: { x: M.sites[w.plan].x, y: M.sites[w.plan].y - up }, push: true };
    if (B.at === 'loose' && closest(B)) return { to: { x: B.x, y: B.y - (M.flat ? 0 : 12) }, push: true };
    if (B.at === 'planted') return { to: by(B, 170), hold: 60 };
    return { to: site(mates.length > 2 && b.side < -0.4 ? 1 - w.plan : w.plan), hold: 60, push: !foes(s, p).some(o => near(o) < 420) };   // some go to the other place, to split the defenders
  }
  if (B.at === 'planted') { const c = reach(M, p, B); return closest(B) ? (c ? { still: true } : { to: { x: B.x, y: B.y - up }, push: true }) : { to: by(B, 110), hold: 50 }; }
  if (B.at === 'loose') return { to: by(B, 90), hold: 80 };
  const hot = M.sites.findIndex(q => hyp(q.x - B.x, q.y - B.y) < 680); return { to: site(hot >= 0 ? hot : (mates.indexOf(p) + w.round) % 2), hold: 60 };
}
function think(s, ctx, p) {
  const M = map(s), w = s.w, k = SKILL[s.skill] || SKILL.normal, b = p.mind = p.mind || { mx: 0, my: 0, ax: 0, ay: 0, b: [0, 0, 0], next: 0, off: 0, turn: 1, side: ctx.rint(-100, 100) / 100, saw: null };
  if (w.t < b.next) return b;
  b.next = w.t + 0.1; b.mx = b.my = b.ax = b.ay = 0; if (ctx.rint(0, 20) === 0) b.turn = -b.turn;
  const d = (o) => hyp(o.x - p.x, o.y - p.y), foe = foes(s, p).filter(o => d(o) < k.eye && sees(M, p, o) && !misty(s, p, o)).sort((x, y) => d(x) - d(y))[0], go = wish(s, ctx, p, b);
  if (!foe) b.saw = null; else if (b.saw === null) b.saw = w.t;
  const fight = foe && w.t - b.saw >= k.react, busy = go.still && !(foe && d(foe) < 520 && (w.bomb.at !== 'planted' || w.bomb.fuse > DEFUSE - p.work + 1.5));
  if (busy) return b;                                  // hands off everything: planting or defusing
  if (go.to && M.flat) {                               // walk there, or step from side to side in a fight
    const there = d(go.to) < (go.hold || 8), brawl = foe && !go.push && d(foe) < 600, to = there || brawl ? null : way(M, p, go.to), q = to || foe;
    if (q) { const x = q.x - p.x, y = q.y - p.y, l = hyp(x, y) || 1, v = to ? Math.min(1, 0.25 + l / 90) : b.turn * 0.75; if (!to && wallAt(M, p.x - y / l * Math.sign(v) * 24, p.y + x / l * Math.sign(v) * 24, PW, PW)) b.turn = -b.turn; if (l > 6) { b.mx = (to ? x : -y) / l * v; b.my = (to ? y : x) / l * v; } }
  } else if (go.to) {
    const floor = (x) => M.walls.some(r => r[0] < x + 8 && r[0] + r[2] > x - 8 && r[1] > p.y), there = d(go.to) < (go.hold || 8), to = there ? null : way(M, p, go.to), brawl = foe && !go.push && d(foe) < 600 && (!M.pit || floor(p.x));
    if (brawl || !to) { if (M.pit && !floor(p.x + b.turn * 50)) b.turn = -b.turn; b.mx = foe ? b.turn * 0.7 : 0; }
    else {
      const dx = to.x - p.x, rise = p.y - to.y; b.mx = Math.abs(dx) < 10 ? 0 : Math.sign(dx) * Math.min(1, 0.2 + Math.abs(dx) / 90);
      const block = wallAt(M, p.x + Math.sign(dx) * 26, p.y, PW, PH - 3), under = M.walls.some(r => r[0] < p.x + 12 && r[0] + r[2] > p.x - 12 && r[1] > p.y);
      if (rise > 14 || (block && rise > -30) || (!under && p.vy > 40 && rise > -60) || (Math.abs(dx) > 90 && rise > -20 && p.air && p.vy > 0)) b.my = -1;
    }
    if (brawl && p.fuel > 0.6 && ctx.rint(0, 4) === 0) b.my = -1;
    if (M.pit && !M.walls.some(r => r[0] < p.x + 14 && r[0] + r[2] > p.x - 14 && r[1] > p.y) && p.vy > 0) b.my = -1;
  }
  if (fight) {
    const q = d(foe) / GUNS[p.gun].speed; b.off = b.off * 0.75 + ctx.rint(-100, 100) / 100 * k.wobble;
    const a = Math.atan2(foe.y + foe.vy * q * 0.7 - p.y, foe.x + foe.vx * q * 0.7 - p.x) + b.off, pull = ctx.rint(0, 9) < k.fire && (p.gun !== 'shotgun' || d(foe) < 380) ? 1 : 0.35; b.ax = Math.cos(a) * pull; b.ay = Math.sin(a) * pull;
    if (p.frags && d(foe) > 190 && d(foe) < 480 && ctx.rint(0, 45) === 0) b.b = [b.b[0] + 1, b.b[1], b.b[2]];
  } else if (!foe && p.mag < GUNS[p.gun].mag * 0.4 && p.loading <= 0) b.b = [b.b[0], b.b[1], b.b[2] + 1];
  if (go.push && p.mists && w.mode === 'bomb' && attacks(s, p) && Math.abs(p.x - M.sites[w.plan].x) < 420 && ctx.rint(0, 12) === 0) { b.b = [b.b[0], b.b[1] + 1, b.b[2]]; p.aim = Math.atan2(M.sites[w.plan].y - 80 - p.y, M.sites[w.plan].x - p.x); }
  return b;
}

// ---------- one small step of time; returns what happened, for sounds, sparks and buzzes ----------
function step(s, ctx, inputs, dt) {
  const w = s.w, ev = []; if (s.phase !== 'play' || !w) return ev; const M = map(s), bomb = w.mode === 'bomb';
  w.t += dt;
  if (w.t < 0) {
    if (w.stage === 'buy' && w.t < -1.5 && all(s).some(p => !p.bot) && all(s).every(p => p.bot || p.ready)) w.t = -1.5;
    all(s).forEach(p => { const c = inputs[p.id]; if (c && Math.hypot(c.ax, c.ay) > 0.3) { p.aim = Math.atan2(c.ay, c.ax); p.face = Math.cos(p.aim) < 0 ? -1 : 1; } if (c && c.b) p.seen = c.b.slice(); });
    return ev;
  }
  if (w.stage === 'buy') { w.stage = 'live'; ev.push({ k: 'view' }, { k: 'go' }); }
  if (w.stage === 'done') { w.end.t -= dt; if (w.end.t <= 0) { next(s, ctx, ev); return ev; } } else if (!(bomb && w.bomb.at === 'planted')) w.left -= dt;
  for (const p of all(s)) {
    if (p.dead > 0) { if (bomb) continue; p.dead -= dt; if (p.dead <= 0) { const n = spot(s, ctx, true); arm(p, 'pistol'); fresh(p); Object.assign(p, { x: n.x, y: n.y, safe: 1.5, frags: 2, vest: 0, spare: 0 }); ev.push({ k: 'back', who: p.id, x: p.x, y: p.y }); } continue; }
    p.safe = Math.max(0, p.safe - dt); p.cool = Math.max(0, p.cool - dt); p.heat = Math.max(0, p.heat - dt * 1.4);
    if (p.loading > 0) { p.loading -= dt; if (p.loading <= 0) { p.loading = 0; p.mag = GUNS[p.gun].mag; } }
    let c = p.bot ? think(s, ctx, p) : inputs[p.id] || IDLE;
    if (!p.bot) { p.gap = Math.max(p.gap, c.gap || 0); if (c === IDLE || ctx.now() - c.at > 600) { c = Object.assign({}, IDLE, { b: c.b }); p.quiet += dt; } else p.quiet = 0; }   // a phone that went quiet lets go of its sticks
    const ground = wallAt(M, p.x, p.y + 2, PW, PH), pull = hyp(c.ax, c.ay); p.air = !ground;
    // run and fly: quick on the ground, softer in the air
    if (M.flat) {                                      // from above: the same speed every way, and walls you slide along
      const l = hyp(c.mx, c.my), v = bend(l) * RUN * 0.86 / (l || 1), q = Math.min(1, dt * (v ? 24 : 20)); p.air = p.jet = false; p.fuel = 1; p.vx = clampN(p.vx + (c.mx * v - p.vx) * q, 700); p.vy = clampN(p.vy + (c.my * v - p.vy) * q, 700);
      const nx = p.x + p.vx * dt; if (wallAt(M, nx, p.y, PW, PW)) p.vx = 0; else p.x = nx;
      const ny = p.y + p.vy * dt; if (wallAt(M, p.x, ny, PW, PW)) p.vy = 0; else p.y = ny;
    } else {
    const go = bend(c.mx), back = go && go * p.vx < 0; if (go) p.vx += (go * RUN - p.vx) * Math.min(1, dt * (ground ? (back ? 38 : 28) : back ? 16 : 11)); else p.vx *= Math.max(0, 1 - dt * (ground ? 26 : 2.5));
    const was = p.jet; p.jet = c.my < (was ? -0.25 : -0.38) && p.fuel > (was ? 0 : 0.08);
    if (p.jet && !was && ground) { p.vy = -240; ev.push({ k: 'lift', x: p.x, y: p.y }); }   // a hop to start with, so taking off is instant
    if (p.jet) { p.vy -= 3600 * dt; p.fuel = Math.max(0, p.fuel - dt / 1.6); } else p.fuel = Math.min(1, p.fuel + dt / (ground ? 0.8 : 2.6));
    p.vy = Math.max(-460, Math.min(860, p.vy + 1700 * dt)); p.vx = clampN(p.vx, 700);
    let nx = p.x + p.vx * dt; const a = wallAt(M, nx, p.y, PW, PH); if (a) { nx = p.vx > 0 ? a[0] - PW - 0.01 : a[0] + a[2] + PW + 0.01; p.vx = 0; }
    p.x = Math.max(PW, Math.min(W - PW, nx));
    let ny = p.y + p.vy * dt; const b = wallAt(M, p.x, ny, PW, PH); if (b) { if (p.vy > 330) ev.push({ k: 'land', x: p.x, y: p.y, hard: p.vy > 620 }); ny = p.vy > 0 ? b[1] - PH - 0.01 : b[1] + b[3] + PH + 0.01; p.vy = 0; }
    p.y = Math.max(PH, ny); if (p.y === PH) p.vy = Math.max(0, p.vy);
    }
    if (M.pit && p.y > M.pit) { p.safe = 0; ev.push({ k: 'splash', x: p.x, y: M.pit }); if (w.stage === 'done') { p.dead = 1; continue; } hurt(s, p, 999, null, ev, 'fall'); continue; }
    // aim and shoot
    if (pull > 0.2) {
      p.aim = Math.atan2(c.ay, c.ax);
      if (!p.bot && rule(s, 'help') === 'on') {        // a thumb on glass is less exact than a mouse: lean towards what you nearly hit
        let best = 0.18, on = false; for (const o of foes(s, p)) { const lead = hyp(o.x - p.x, o.y - p.y) / GUNS[p.gun].speed, q = Math.atan2(o.y + o.vy * lead * 0.6 + 2 - p.y, o.x + o.vx * lead * 0.6 - p.x), off = Math.atan2(Math.sin(q - p.aim), Math.cos(q - p.aim)); if (Math.abs(off) < Math.abs(best) && hyp(o.x - p.x, o.y - p.y) < 1000 && !misty(s, p, o) && sees(M, p, o)) { best = off; on = true; } }
        if (on) p.aim += best;
      }
      if (Math.abs(Math.cos(p.aim)) > 0.1) p.face = Math.sign(Math.cos(p.aim));
      p.hot = pull > (p.hot ? 0.42 : 0.52); if (p.hot && p.cool <= 0 && p.loading <= 0 && w.stage !== 'done') shoot(s, ctx, p, ev);
    } else if (M.flat) { if (hyp(c.mx, c.my) > 0.2) { p.aim = Math.atan2(c.my, c.mx); p.face = Math.cos(p.aim) < 0 ? -1 : 1; } } else if (Math.abs(c.mx) > 0.2) { p.face = Math.sign(c.mx); p.aim = p.face > 0 ? 0 : Math.PI; }
    if (pull <= 0.2) p.hot = false;
    // buttons: phones and the computer count their presses, so a lost message can't lose one
    if (c.b) {
      const was = p.seen || (p.bot ? [0, 0, 0] : c.b), hit = c.b.map((v, i) => v !== was[i]); p.seen = c.b.slice();
      const toss = (list, more) => { list.push(Object.assign({ x: p.x, y: p.y - (M.flat ? 0 : 14), vx: Math.cos(p.aim) * 640 + p.vx * 0.4, vy: Math.sin(p.aim) * 640 - (M.flat ? 0 : 150) + p.vy * 0.3, by: p.id }, more)); p.safe = 0; };
      if (hit[0] && p.frags > 0 && w.stage !== 'done') { p.frags--; toss(w.frags, { fuse: 1.5 }); ev.push({ k: 'throw', who: p.id, x: p.x, y: p.y }); }
      if (hit[1] && p.mists > 0 && w.stage !== 'done') { p.mists--; toss(w.frags, { fuse: 0.9, mist: true }); ev.push({ k: 'throw', x: p.x, y: p.y }); }
      if (hit[2]) reload(p, ev);
    }
    // things lying about: a better gun than yours, or anything useful
    const got = w.items.find(i => Math.abs(i.x - p.x) < 34 && Math.abs(i.y - p.y) < 44 && (GUNS[i.kind] ? (bomb ? GUNS[i.kind].price > GUNS[p.gun].price : i.kind !== p.gun) : i.kind !== 'med' || p.hp < FULL));
    if (got) { w.items.splice(w.items.indexOf(got), 1); ev.push({ k: 'get', who: p.id, x: got.x, y: got.y, kind: got.kind }); if (GUNS[got.kind]) { arm(p, got.kind); p.spare = bomb ? 0 : 3; } else if (got.kind === 'med') p.hp = Math.min(FULL, p.hp + 50); else if (got.kind === 'vest') p.vest = 50; else { p.frags = Math.min(4, p.frags + 2); p.mists = 1; } }
    const kit = p.hp < FULL && (w.kits || []).find(k => Math.abs(k.x - p.x) < 34 && Math.abs(k.y - p.y) < 44); if (kit) { const n = Math.ceil(Math.min(AID.heal, FULL - p.hp)); p.hp = Math.min(FULL, p.hp + n); w.kits = []; w.nextKit = AID.back; ev.push({ k: 'heal', who: p.id, x: p.x, y: p.y, n }); }
    if (bomb && w.stage !== 'done') work(s, p, dt, (ground || M.flat) && pull <= 0.2 && Math.abs(c.mx) < 0.15 && Math.abs(c.my) < 0.3, ev);
  }
  if (s.phase !== 'play') return ev;
  if (bomb) { bombs(s, dt, ev); if (w.stage !== 'done') verdict(s, ev); }
  // shots, in short hops so a fast one can't jump over anybody
  w.shots = w.shots.filter(b => {
    b.life -= dt; const n = Math.ceil(hyp(b.vx, b.vy) * dt / 12);
    for (let i = 0; i < n; i++) {
      b.x += b.vx * dt / n; b.y += b.vy * dt / n;
      if (b.x < 0 || b.x > wide(M) || b.y < 0 || b.y > tall(M) || wallAt(M, b.x, b.y)) { ev.push({ k: 'tick', x: b.x, y: b.y, g: b.g }); return false; }
      const from = w.pots[b.by], p = alive(s).find(o => o.id !== b.by && Math.abs(o.x - b.x) < PW + 3 && Math.abs(o.y - b.y) < half(M) + 3 && !(bomb && from && from.team === o.team && rule(s, 'mates') !== 'on'));
      if (p) { const head = !M.flat && b.y < p.y - 10 && rule(s, 'head') === 'on'; if (p.safe <= 0) { p.vx += b.vx * 0.008; if (M.flat) p.vy += b.vy * 0.008; } hurt(s, p, GUNS[b.g].dmg * (head ? 1.8 : 1), b.by, ev, b.g, head); return false; }
    }
    return b.life > 0;
  });
  const going = [];
  w.frags = w.frags.filter(b => {
    b.fuse -= dt; if (M.flat) { const f = Math.exp(-1.5 * dt); b.vx *= f; b.vy *= f; } else b.vy += 1250 * dt; if (b.fuse <= 0) { going.push(b); return false; }
    let nx = b.x + b.vx * dt; if (nx < 8 || nx > wide(M) - 8 || wallAt(M, nx, b.y, 7, 7)) { b.vx *= -0.5; nx = b.x; } b.x = nx;
    let ny = b.y + b.vy * dt; if (ny < 8 || wallAt(M, b.x, ny, 7, 7)) { b.vy *= M.flat ? -0.5 : -0.4; if (!M.flat) b.vx *= 0.75; ny = b.y; } b.y = ny;
    return !(M.pit && b.y > M.pit);
  });
  going.forEach(b => { if (b.mist) { w.smokes.push({ x: b.x, y: b.y - (M.flat ? 0 : 25), t: 0 }); ev.push({ k: 'mist', x: b.x, y: b.y }); } else burst(s, b, ev); });
  w.smokes = w.smokes.filter(q => (q.t += dt) < 9);
  w.items = w.items.filter(i => { if (!i.drop || M.flat) return true; i.vy += 1200 * dt; const y = i.y + i.vy * dt; if (wallAt(M, i.x, y, 8, 12)) i.vy = 0; else i.y = y; return !(M.pit && i.y > M.pit); });
  if (rule(s, 'aid') === 'on') { const k = (w.kits || [])[0]; if (k ? !((k.left -= dt) > 0) : !((w.nextKit = (w.nextKit || 0) - dt) > 0)) lay(s, ctx); }
  if (!bomb) {
    w.nextItem -= dt;
    if (w.nextItem <= 0) { w.nextItem = 4; if (w.items.length < 5) { const at = spot(s, ctx, false); if (!w.items.some(i => hyp(i.x - at.x, i.y - at.y) < 60)) w.items.push({ kind: ctx.pick(['smg', 'shotgun', 'rifle', 'sniper', 'vest', 'frags']), x: at.x, y: at.y, n: ++w.n }); } }
    if (w.left <= 0) finish(s, ev);
  }
  return ev;
}
const reach = (M, p, B) => Math.abs(B.x - p.x) < 60 && Math.abs(p.y + feet(M) - B.y) < (M.flat ? 60 : 8);
// planting and defusing: stand on the spot and let go of both sticks
function work(s, p, dt, still, ev) {
  const w = s.w, M = map(s), B = w.bomb; if (p.dead > 0) return;
  const at = attacks(s, p) ? B.at === 'held' && B.by === p.id && onSite(M, p) : B.at === 'planted' && reach(M, p, B);
  if (!at || !still) { p.work = 0; return; }
  if (!p.work) ev.push({ k: 'work', x: p.x, y: p.y }); p.work += dt;
  if (attacks(s, p)) { if (p.work >= PLANT) { p.work = 0; p.plants++; p.money = Math.min(CAP, p.money + 300); w.bomb = { at: 'planted', x: p.x, y: p.y + feet(M), fuse: FUSE, site: at.n, by: null }; ev.push({ k: 'plant', x: p.x, y: p.y, site: at.n }); } } else if (p.work >= DEFUSE) { p.work = 0; p.plants++; p.money = Math.min(CAP, p.money + 300); w.bomb = { at: 'safe', x: B.x, y: B.y, by: null }; settle(s, p.team, `${p.name} defused the bomb`, ev); }
}
function bombs(s, dt, ev) {
  const w = s.w, M = map(s), B = w.bomb;
  if (B.at === 'held') { const p = w.pots[B.by]; if (!p || p.dead > 0) loose(s, p || B); else { B.x = p.x; B.y = p.y; if (p.quiet > 6 && w.stage === 'live') loose(s, p); } }   // someone who left their phone doesn't keep it
  else if (B.at === 'loose') {
    B.wait -= dt; if (!M.flat) { B.vy += 1200 * dt; const y = B.y + B.vy * dt; if (wallAt(M, B.x, y, 8, 10)) B.vy = 0; else B.y = y; } if (M.pit && B.y > M.pit) { B.x = M.home[0].x; B.y = M.home[0].y - 12; B.vy = 0; }
    const p = alive(s).find(o => attacks(s, o) && o.quiet < 6 && (B.wait <= 0 || o.id !== B.not) && Math.abs(o.x - B.x) < 34 && Math.abs(o.y - B.y) < 44); if (p) { w.bomb = { at: 'held', by: p.id, x: p.x, y: p.y }; ev.push({ k: 'get', who: p.id, x: p.x, y: p.y, kind: 'bomb' }); }
  } else if (B.at === 'planted') {
    const was = B.fuse; B.fuse -= dt; const beat = B.fuse > 10 ? 1 : B.fuse > 4 ? 0.5 : 0.22; if (Math.floor(was / beat) !== Math.floor(B.fuse / beat)) ev.push({ k: 'beep', x: B.x, y: B.y });
    if (B.fuse <= 0 && w.stage !== 'done') { w.bomb = { at: 'gone', x: B.x, y: B.y, by: null }; ev.push({ k: 'blast', x: B.x, y: B.y }); alive(s).forEach(p => { if (hyp(p.x - B.x, p.y - B.y) < 330) { hurt(s, p, 999, null, ev, 'bomb'); } }); settle(s, w.att, 'The bomb went off', ev); }
  }
}
const ranking = (s) => all(s).sort((a, b) => b.pops - a.pops || a.falls - b.falls);

const title = 'Fire in the Hole';
module.exports = {
  id: 'fire', mood: 'action', name: title, tagline: 'Jetpacks, two teams and one bomb', min: 1, max: 8, time: '10–15 min', wide: true, step, maps: MAPS, aid: AID, teams: TEAMS, guns: GUNS,
  about: 'A squad shooter with jetpacks. One team plants a bomb, the other stops them, and money from each round buys better gear. Or play everyone for themselves. Like Counter-Strike meets Mini Militia, with your phone as the controller. The laptop runs the game; an HDMI cable is best, as casting adds a delay.',
  okState: (s) => 'target' in s && (s.phase === 'setup' || !!s.w),

  create(pids) {
    const s = { pids, phase: 'setup', mode: 'bomb', target: 5, size: Math.min(4, Math.max(2, Math.ceil(pids.length / 2))), mins: 3, bots: pids.length < 3 ? 3 : pids.length < 5 ? 1 : 0, skill: 'normal', map: 'any', team: {}, w: null };
    pids.forEach((p, i) => { s.team[p] = i % 2; }); return s;
  },

  action(s, pid, m, ctx) {
    if (s.phase === 'play') {
      const p = s.w.pots[pid]; if (!p || s.w.mode !== 'bomb' || (m.type !== 'buy' && m.type !== 'ready')) return;
      if (s.w.stage !== 'buy') return 'The shop is closed until the next round';
      if (m.type === 'ready') { p.ready = true; return; }
      const no = cannot(p, m.id); if (no) return no; buy(p, m.id); return;
    }
    if (s.phase === 'setup' && m.type === 'side' && s.pids.includes(pid) && s.mode === 'bomb') { const to = 1 - s.team[pid]; if (s.pids.filter(p => s.team[p] === to).length >= 4) return 'That team is full'; s.team[pid] = to; return; }
    if (!ctx.isHost(pid)) return;
    if (s.phase === 'setup') {
      if (m.type === 'set') {
        const ok = { mode: ['bomb', 'ffa'], skill: Object.keys(SKILL), map: ['any', ...Object.keys(MAPS)] };
        if (Object.prototype.hasOwnProperty.call(NUMS, m.key)) { const v = N.fit(m.v, NUMS[m.key](s)); if (v !== null) s[m.key] = v; }
        else if (Object.prototype.hasOwnProperty.call(ok, m.key) && ok[m.key].includes(m.v)) s[m.key] = m.v;
      }
      if (m.type === 'mix') ctx.shuffle(s.pids).forEach((p, i) => { s.team[p] = i % 2; });
      if (m.type === 'begin') begin(s, ctx);
      return;
    }
    if (s.phase === 'over') { if (m.type === 'again') begin(s, ctx); if (m.type === 'setup') { s.phase = 'setup'; s.w = null; } }
  },

  // in a team game the computer takes over from someone who leaves, so the teams stay even
  remove(s, pid) {
    s.pids = s.pids.filter(p => p !== pid); delete s.team[pid]; if (!s.w || !s.w.pots[pid]) return; const w = s.w, p = w.pots[pid]; delete w.pots[pid]; let id = 1; while (w.pots['bot' + id]) id++; id = 'bot' + id;
    if (w.mode === 'bomb') { w.pots[id] = Object.assign(p, { id, bot: true, name: BOTS.find(n => !all(s).some(o => o.name === n)) || 'Bot', mind: null, seen: null, quiet: 0 }); if (w.bomb && w.bomb.by === pid) w.bomb.by = id; }
    [w.shots, w.frags].forEach(l => l.forEach(b => { if (b.by === pid) b.by = w.mode === 'bomb' ? id : null; }));
    all(s).forEach(o => { if (o.last && o.last.by === pid) o.last = null; }); if (w.bomb && w.bomb.not === pid) w.bomb.not = null;
  },

  tv(s, ctx) {
    if (s.phase === 'setup') return { title, components: [{ t: 'big', label: title, text: s.mode === 'bomb' ? '💣 Plant it, or stop them' : '🎯 Everyone for themselves', sub: s.mode === 'bomb' ? `Two teams with jetpacks. First to ${s.target} rounds; you change sides on the way.` : `Most knockouts in ${s.mins} minutes. You’re back in two seconds.` }, ...opts(s),
      { t: 'banner', cls: 'info', text: 'Best with this laptop plugged into the TV by HDMI. Casting or AirPlay works, but you’ll feel a delay.' }, ...line(s, ctx), { t: 'buttons', items: [{ label: 'Start', cls: 'primary', act: { type: 'begin' } }].concat(s.mode === 'bomb' && s.pids.length > 1 ? [{ label: '🔀 Mix the teams', act: { type: 'mix' } }] : []) }] };
    if (s.phase === 'over') return { title, components: [won(s), ...scores(s, true), again] };
    return { title, components: [{ t: 'arena' }] };
  },

  phone(s, pid, ctx) {
    const host = ctx.isHost(pid);
    if (s.phase === 'setup') {
      const T = TEAMS[s.team[pid]], bomb = s.mode === 'bomb';
      return { title, components: [{ t: 'big', label: 'You', text: bomb ? `Team ${T.name}` : '🎯', sub: 'Turn your phone sideways and watch the TV.', color: bomb ? T.color : ctx.color(pid) }].concat(bomb ? [{ t: 'buttons', small: true, items: [{ label: 'Switch team', act: { type: 'side' } }] }] : [],
        { t: 'list', title: 'Controls', items: [{ text: 'Left thumb', sub: 'run; push up to fly (on maps from above, walk any way)' }, { text: 'Right thumb', sub: 'aim, and pull further to shoot' }, { text: '💣 💨 🔄', sub: 'grenade, smoke, reload: right around your shooting thumb' }].concat(bomb ? [{ text: 'Let go of both', sub: 'on A or B: plants the bomb. Next to it: defuses it' }] : []) },
        host ? [...opts(s), { t: 'buttons', items: [{ label: 'Start', cls: 'primary', act: { type: 'begin' } }] }] : [{ t: 'p', cls: 'muted', text: 'Waiting for the VIP to start…' }]) };
    }
    if (s.phase === 'over') return { title: 'Game over', components: [won(s), ...scores(s)].concat(host ? [again] : []) };
    const p = s.w.pots[pid], bomb = s.w.mode === 'bomb'; if (!p) return { title, components: [{ t: 'p', text: 'Watch the TV' }] };
    const pad = { t: 'pad', flat: !!map(s).flat, color: bomb ? TEAMS[p.team].color : p.color };
    if (bomb && s.w.stage === 'buy') pad.shop = { money: p.money, ready: p.ready, role: attacks(s, p) ? 'Attack: plant the bomb at A or B' : 'Defend: guard A and B', items: Object.entries(Object.assign({}, GUNS, KIT)).filter(([, g]) => g.price).map(([id, g]) => ({ id, label: g.name, price: g.price, have: cannot(p, id) === 'You have that already', can: !cannot(p, id) })) };
    return { title, components: [pad] };
  },
};
const again = { t: 'buttons', items: [{ label: 'Again', cls: 'primary', act: { type: 'again' } }, { label: 'Change the setup', act: { type: 'setup' } }] };
// the number boxes: which numbers fit depends on who's here
const NUMS = { target: () => N.R(2, 10), mins: () => N.R(1, 15, { unit: 'min' }), size: (s) => N.R(least(s), 4), bots: (s) => N.R(s.pids.length > 1 ? 0 : 1, 8 - s.pids.length) };
const box = (s, key, label, value, sub) => N.num(label, value, NUMS[key](s), { type: 'set', key }, { sub });
const boxes = (s) => { const a = Math.max(s.size, least(s)), c = 2 * a - s.pids.length; return s.mode === 'bomb' ? [box(s, 'target', 'Rounds to win', s.target, 'Usually 5'), box(s, 'size', 'Players a side', a, c > 0 ? `With ${c} computer player${c > 1 ? 's' : ''}` : 'No computer players')] : [box(s, 'mins', 'How long', s.mins), s.pids.length > 7 ? null : box(s, 'bots', 'Computer players', helpers(s), `Up to ${8 - s.pids.length}`)].filter(Boolean); };
const choices = (s, l) => l.map(([key, label, o]) => ({ t: 'seg', label, items: o.map(([v, l2, sub]) => ({ label: l2, sub, selected: s[key] === v, act: { type: 'set', key, v } })) }));
const opts = (s) => [...choices(s, [['mode', 'Game', [['bomb', 'Bomb', 'two teams, rounds and a shop'], ['ffa', 'Free for all', 'come back after every knockout']]]]), ...boxes(s),
  ...choices(s, [['skill', 'The computer plays', [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']]], ['map', 'Where', [['any', 'Surprise us']].concat(Object.entries(MAPS).map(([k, M]) => [k, M.name]))]])];
const line = (s, ctx) => (s.mode === 'ffa' ? [{ t: 'list', title: 'Players', items: s.pids.map(p => ({ text: ctx.name(p), color: ctx.color(p) })) }]
  : [{ t: 'row', children: TEAMS.map((T, t) => [{ t: 'list', title: `Team ${T.name}`, items: s.pids.filter(p => s.team[p] === t).map(p => ({ text: ctx.name(p), color: T.color })).concat(Array(Math.max(0, s.size - s.pids.filter(p => s.team[p] === t).length)).fill({ text: 'Computer', color: '#8b919b' })) }]) }]);
function won(s) {
  const w = s.w;
  if (w.mode === 'bomb') { const t = w.score[0] > w.score[1] ? 0 : 1; return { t: 'big', label: 'Game over', text: `🏆 Team ${TEAMS[t].name} wins!`, sub: `${w.score[t]} rounds to ${w.score[1 - t]}`, color: TEAMS[t].color }; }
  const [a, b] = ranking(s), tie = a && b && a.pops === b.pops && a.falls === b.falls;
  return { t: 'big', label: 'Time’s up', text: !a || tie ? 'A draw!' : `🏆 ${a.name} wins!`, sub: a && !tie ? `${a.pops} knockout${a.pops === 1 ? '' : 's'}` : '', color: a && !tie ? a.color : undefined };
}
// the longest a phone went quiet says whether the Wi-Fi is good enough for this
function scores(s, tv) {
  const bomb = s.w.mode === 'bomb', row = (p) => ({ text: p.name, color: bomb ? TEAMS[p.team].color : p.color, sub: `down ${p.falls} time${p.falls === 1 ? '' : 's'}${p.plants ? ` · 💣 ${p.plants}` : ''}${tv && !p.bot && p.gap ? ` · phone’s longest pause ${Math.round(p.gap)} ms` : ''}`, right: String(p.pops) });
  return bomb ? TEAMS.map((T, t) => ({ t: 'list', title: `Team ${T.name} · knockouts`, items: ranking(s).filter(p => p.team === t).map(row) })) : [{ t: 'list', title: 'Knockouts', items: ranking(s).map(row) }];
}
module.exports.test = { KITS, AID, lay, MAPS, GUNS, KIT, W, H, PW, PH, wallAt, sees, step, begin, ranking, spot, nooks, round, net, way, cannot, onSite };
