// Party Night engine: the room, lobby, views and actions. Part of the games bundle, so it can be updated
// without reinstalling the host. It knows nothing about HTTP, files or the network: the host (shell)
// passes connections in, asks for views, and hands it actions from already-identified players.
//
// Ids: 'tv' is the big screen. Every phone has a public player id (like "p3k9x2a1"). Phones prove who they
// are with a secret key that only the shell ever sees; by the time an action reaches the engine it is trusted.

// The order in every row: the games with the most to them first, simpler classics later. A new game goes where it fits.
const GAME_FILES = ['settle', 'tide', 'summit', 'choke', 'swing', 'printer', 'tycoon', 'pegs', 'mahjong', 'line', 'ludo', 'mafia', 'heist', 'spy', 'agenda', 'fire', 'fight', 'words', 'letters', 'fib', 'potato', 'bluff', 'tw28', 'seep', 'sips', 'chips', 'cardtable', 'dicecup'];
// put away: they still work and are still tested, but no list shows them. Take one out of here to bring it back.
const ARCHIVED = ['dicecup'];
const COLORS = ['#ff5d5d', '#4fc3f7', '#ffd54f', '#81c784', '#ba68c8', '#ff9f43', '#f06292', '#4db6ac',
  '#9575cd', '#aed581', '#e57373', '#64b5f6', '#ffb74d', '#a1887f', '#90a4ae', '#dce775'];
const PALETTES = [
  ['cinema', 'Cinema'], ['violet', 'Violet'],
];
const PACKS = require('./packs/index');
const RECO = require('./reco');
const HOUSE = require('./houserules');
const VARIANTS = require('./variants');
const CLAIMS = require('./claims');
const PROTEST_MS = 30000;            // how long others can protest a result somebody typed in
const MISSION = 'Made to get people around one table. If you own the real game, or real cards and dice, play with those. If you love one here, go and buy a copy.';
// The lobby groups games by mood, in this order. A game names its group with `mood`; `also` lists it in others too.
const inMood = (G, mood) => G.mood === mood || (G.also || []).includes(mood);
const MOODS = [                                          // [mood, the row's title, its filter button]
  ['board', '🎲 Board games', '🎲 Board'],
  ['bluff', '🕵️ Secrets & suspects', '🕵️ Secrets'],
  ['action', '🕹️ Action', '🕹️ Action'],
  ['words', '🧠 Words & quick wits', '🧠 Words'],
  ['cards', '🃏 Card games', '🃏 Cards'],
  ['drinks', '🍻 Drinks', '🍻 Drinks'],
  ['tools', '🧰 Tools for your own games', '🧰 Tools'],     // not games: they help while you play with real cards and dice
];
const AWAY_SHOW_MS = 15000;          // in a game, show an offline phone after this long
const LOBBY_DROP_MS = 5 * 60000;     // in the lobby, players gone this long are dropped automatically

const newCode = (rand) => Array.from({ length: 4 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ'[Math.floor(rand() * 24)]).join('');

/**
 * host = {
 *   random(): number in [0,1)          (crypto-quality if available)
 *   lobbyInfo(): { qrSvg, typeAddr, offline, addrButton, addrNote, tvPair }
 *   toggleAddress()                    the "QR link" button on the TV
 *   sessionChanged(code)               the join code changed: redraw the QR
 *   refreshPacks()                     optional: look for newer content packs in the background
 *   plays(): past games, played(p), clearPlays()   optional: what was played, kept on this device only
 *   houseRules(): last choices per game, keepHouseRules(all)    optional: also kept on this device only
 *   log(text)
 * }
 */
function createEngine(host) {
  const GAMES = {};
  for (const f of GAME_FILES) { const g = require('./games/' + f); GAMES[g.id] = g; }
  const rand = host.random || Math.random;

  const room = {
    session: newCode(rand),
    players: [],      // {id, name, color, named, connected, awaySince}
    vip: null,        // first player: picks and ends games
    gameId: null,     // selected game in lobby
    open: false,      // the picked game is open: its waiting room shows until enough players join
    game: null,       // running game module
    started: null,    // { at, n, p }: when the running game began, with how many players and who
    state: null,      // running game state
    msg: null,        // short lobby notice
    palette: 'cinema',
    claim: null,      // the last result somebody typed in, which others can protest (see claims.js)
    drinks: false,    // opened from the Drinks row
    house: false,     // the running game was set up like last time (see houserules.js)
    bg: null,         // { state, since }: Sip Roulette running behind other games
    restored: false,
  };
  let online = new Set();  // ids with an open connection
  let VIEWER = null;

  // ---------- helpers given to games ----------
  const ctx = {
    now: () => Date.now(),
    isHost: (id) => id === 'tv' || id === room.vip,
    player: (id) => room.players.find(p => p.id === id),
    // while a phone's view is being built, that player's own name reads "Name (You)"
    name: (id) => { const n = (room.players.find(p => p.id === id) || { name: '?' }).name; return id && id === VIEWER ? `${n} (You)` : n; },
    color: (id) => (room.players.find(p => p.id === id) || { color: '#888' }).color,
    shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; },
    pick: (a) => a[Math.floor(rand() * a.length)],
    rint: (lo, hi) => lo + Math.floor(rand() * (hi - lo + 1)),
  };

  const named = () => room.players.filter(p => p.named);
  // the game list, one section per mood, each game tagged with how many players it takes
  // browse: for guests in the lobby, who can read about every game and its rules but not start one
  function gameLists(phone, browse) {
    const n = named().length;
    const shown = Object.values(GAMES).filter(G => !ARCHIVED.includes(G.id));
    const groups = MOODS.concat([[null, '✨ More games', '✨ More']]).map(([mood, title, short]) => ({
      title, short, games: shown.filter(G => mood ? inMood(G, mood) : !MOODS.some(m => inMood(G, m[0]))), mood,
    })).filter(g => g.games.length);
    // hovering, tapping or pressing Enter opens a card (the screen does that by itself); this is all it needs to know
    const card = (G, why, drinks) => {                 // opened from the Drinks row, a game that also works without starts with them on
      const players = `👥 ${G.min === G.max ? G.min : G.min + '–' + G.max}`;
      return {
        id: G.id, label: G.name, sub: G.tagline, art: `/art/${G.id}.svg`, play: browse ? undefined : { type: 'playGame', gameId: G.id, drinks }, why,
        tag: players, tagCls: n && (n < G.min || n > G.max) ? 'off' : '',
        about: G.about || '', meta: [players + ' players', G.time ? '⏱ ' + G.time : null].filter(Boolean).join('  ·  '),
        button: browse ? undefined : playButton(G, phone, drinks),
      };
    };
    const picks = host.plays && !browse ? RECO.suggest(shown, host.plays(), n, Date.now(), named().map(p => p.id)) : [];
    const mine = picks.length ? [{ t: 'shelf', title: '⭐ Picked for you', items: picks.map(p => card(GAMES[p.id], p.why)), clear: phone ? undefined : { type: 'clearPlays' } }] : [];
    const filter = { t: 'gamefilter', items: groups.map(g => ({ label: g.short, row: g.title })) };   // each screen filters for itself
    return [filter].concat(mine, groups.map(g => ({ t: 'shelf', title: g.title, items: g.games.map(G => card(G, undefined, (g.mood === 'drinks' && G.mood !== 'drinks') || undefined)) })));
  }
  // a card's button: start now if the player count fits, otherwise open the game and wait for people there
  function playButton(g, phone, drinks) {
    const n = named().length, act = { type: 'playGame', gameId: g.id, drinks };
    if (n > g.max) return { label: `Too many players (max ${g.max})`, cls: 'primary', disabled: true, act };
    return { label: n >= g.min ? `Start ${g.name}` : phone ? `Open ${g.name}` : 'Open and wait for players', cls: 'primary', act };
  }
  function playerList() {
    return { t: 'players', items: room.players.map(p => ({ name: p.named ? p.name : 'Joining…', sub: !p.connected ? `away ${ago(awayFor(p))}` : p.named ? '' : 'typing name', color: p.color, badge: p.id === room.vip ? 'VIP' : '', cls: p.connected && p.named ? '' : 'muted', x: { type: 'kick', p: p.id }, xconfirm: `Remove ${p.named ? p.name : 'this player'}?` })), empty: 'Waiting for players…' };
  }
  // the lobby's main button: Start when the player count fits, otherwise Open (wait for players there)
  function startButton(g, phone) {
    const n = named().length;
    if (n > g.max) return { label: `Too many players (max ${g.max})`, cls: 'primary', disabled: true, act: { type: 'start' } };
    if (n >= g.min) return { label: `Start ${g.name}`, cls: 'primary', act: { type: 'start' } };
    if (room.open) return { label: `Need ${g.min - n} more player${g.min - n > 1 ? 's' : ''}`, cls: 'primary', disabled: true, act: { type: 'start' } };
    return { label: phone ? `Open ${g.name}` : `Open ${g.name} and wait for players`, cls: 'primary', act: { type: 'openGame' } };
  }
  function addPlayer(id) {
    const used = new Set(room.players.map(p => p.color));
    room.players.push({ id, name: 'New player', named: false, color: COLORS.find(c => !used.has(c)) || ctx.pick(COLORS), connected: online.has(id) });
  }
  function fixVip() {
    if (!room.players.some(p => p.id === room.vip && p.named)) { const n = named()[0]; room.vip = n ? n.id : null; }
  }
  function setConnected() {
    const now = Date.now();
    for (const p of room.players) {
      p.connected = online.has(p.id);
      if (p.connected) delete p.awaySince;
      else if (!p.awaySince) p.awaySince = now;
    }
  }
  const awayFor = (p) => p.connected || !p.awaySince ? 0 : Date.now() - p.awaySince;
  const ago = (ms) => ms < 60000 ? `${Math.max(1, Math.round(ms / 1000))}s` : `${Math.floor(ms / 60000)}m`;
  function newSession() { room.session = newCode(rand); host.sessionChanged(room.session); }

  // ---------- views ----------
  // The sidebar on the right of the TV: how to join, who's here, theme. Games that need the whole screen
  // (`wide`) start with it tucked away; the TV can always bring it back.
  function sidebar() {
    const info = host.lobbyInfo();
    const waiting = room.game ? named().filter(p => !room.state.pids.includes(p.id)) : [];
    const bg = room.bg && room.bg.state;
    return { hide: !!(room.game && room.game.wide), key: room.game ? room.game.id : 'lobby', code: room.session, components: [
      { t: 'qr', svg: info.qrSvg, code: room.session, label: room.game ? 'Scan to join the next game' : '📱 Scan to join' },
      info.typeAddr ? { t: 'p', text: `Unable to scan? Open ${info.typeAddr} and type the code.`, cls: 'typeaddr' } : null,
      room.game ? (waiting.length ? { t: 'p', text: `Waiting for the next game: ${waiting.map(p => p.name).join(', ')}`, cls: 'muted' } : null) : playerList(),
      info.offline ? { t: 'banner', text: 'This computer doesn’t seem to be on Wi-Fi, so phones can’t reach it. Connect to Wi-Fi (or a phone hotspot); the code updates by itself.', cls: 'bad' } : null,
      bg ? { t: 'card', children: [
        { t: 'h', text: '🎡 Sip Roulette', sub: bg.rule ? `Rule: ${bg.rule.text}` : 'Running in the background' },
        { t: 'timer', label: 'Next spin', endsAt: bg.nextSpin },
        { t: 'buttons', small: true, items: [{ label: 'Spin now', act: { type: 'bgSpin' } }, { label: 'Stop', cls: 'ghost', act: { type: 'bgStop' }, confirm: 'Stop Sip Roulette and clear its tally?' }] },
      ] } : null,
      { t: 'pick', label: 'Theme', value: room.palette, items: PALETTES.map(([value, label]) => ({ value, label })), act: { type: 'palette' }, name: 'id' },
      { t: 'packsbtn' },
      info.addrButton ? { t: 'buttons', small: true, items: [{ label: info.addrButton, cls: 'ghost', act: { type: 'addrMode' } }] } : null,
      info.addrNote ? { t: 'p', text: info.addrNote, cls: 'muted' } : null,
      info.notice ? { t: 'p', text: info.notice, cls: 'muted' } : null,
      !room.game && info.tvPair ? { t: 'p', text: info.tvPair, cls: 'muted' } : null,
    ].filter(Boolean) };
  }

  function lobbyTV() {
    return {
      title: 'Party Night', components: [
        room.msg ? { t: 'banner', text: room.msg, cls: 'warn' } : null,
        restoredNote(),
        { t: 'h', text: 'Pick a game', sub: room.vip ? `${ctx.name(room.vip)} (VIP) chooses on their phone, or point at a game here.` : 'Scan the code on the right with your phone, then type your name. No app or login needed.' },
        ...gameLists(false),
        { t: 'mission', text: MISSION },
      ],
    };
  }

  function lobbyPhone(pid) {
    const me = ctx.player(pid);
    if (!me) {
      return { title: 'Enter code', components: [
        { t: 'h', text: 'Party Night', sub: 'Type the 4-letter code shown on the TV.' },
        { t: 'form', key: 'code', fields: [{ type: 'text', name: 'code', placeholder: 'ABCD', max: 4, autofocus: true, upper: true }], submit: { label: 'Join session', act: { type: 'enterCode' } } },
      ] };
    }
    if (!me.named) {
      return { title: 'Your name', components: [
        { t: 'big', label: `Session ${room.session}`, text: 'You’re in! 🎉', sub: 'Now tell everyone your name. No login or account needed.', color: me.color },
        { t: 'form', key: 'join', fields: [{ type: 'text', name: 'name', placeholder: 'Your name', max: 14, autofocus: true, remember: 'pn_name' }], submit: { label: 'Join', act: { type: 'join' } } },
      ] };
    }
    const isVip = pid === room.vip;
    const comps = [
      { t: 'big', text: `${me.name} (You)`, sub: isVip ? 'You are the VIP: pick the game' : 'You’re in! Watch the TV.', color: me.color },
    ];
    if (isVip) {
      comps.push(...gameLists(true));
    } else comps.push({ t: 'p', text: `Waiting for ${ctx.name(room.vip)} to pick a game…`, cls: 'muted' }, { t: 'h', text: 'Look around while you wait', sub: 'Tap a game to see what it is and read the rules.' }, ...gameLists(true, true));
    comps.push({ t: 'p', text: `Session ${room.session}`, cls: 'muted' });
    comps.push({ t: 'buttons', items: [{ label: 'Change my name', cls: 'ghost', act: { type: 'leave' } }] });
    comps.push({ t: 'mission', text: MISSION });
    return { title: 'Lobby', components: comps };
  }

  // ---------- an opened game, waiting for enough players ----------
  function needText(g) {
    const n = named().length;
    if (n > g.max) return { big: `${n} players`, sub: `${g.name} takes at most ${g.max}. Remove someone to start.` };
    if (n >= g.min) return { big: 'Ready! 🎉', sub: `${n} player${n > 1 ? 's' : ''} in. More can still join until the game starts.` };
    return { big: `${n} of ${g.min}`, sub: `Waiting for ${g.min - n} more player${g.min - n > 1 ? 's' : ''} to join.` };
  }
  function waitTV(g) {
    const need = needText(g);
    return { title: g.name + ' · waiting', components: [
      { t: 'hero', art: `/art/${g.id}.svg`, text: g.name, sub: g.about || g.tagline },
      { t: 'big', label: `Players (${g.min === g.max ? g.min : g.min + '–' + g.max})`, text: need.big, sub: need.sub },
      room.msg ? { t: 'banner', text: room.msg, cls: 'warn' } : null,
      restoredNote(),
      { t: 'buttons', items: [startButton(g), { label: 'Back to games', cls: 'ghost', act: { type: 'closeGame' } }] },
    ] };
  }
  function waitPhone(pid, g) {
    const me = ctx.player(pid), need = needText(g);
    const comps = [
      { t: 'big', label: `Up next: ${g.name}`, text: need.big, sub: need.sub, color: me.color },
      { t: 'p', text: `${me.name} (You) · ${g.tagline}`, cls: 'muted' },
    ];
    if (pid === room.vip) comps.push({ t: 'buttons', items: [startButton(g, true), { label: 'Back to games', cls: 'ghost', act: { type: 'closeGame' } }] });
    else comps.push({ t: 'p', text: `${ctx.name(room.vip)} starts it once everyone’s in.`, cls: 'muted' });
    comps.push({ t: 'p', text: `Session ${room.session}: friends can still scan the TV to join.`, cls: 'muted' });
    return { title: g.name, components: comps };
  }

  function restoredNote() {
    if (!room.restored) return null;
    return { t: 'card', children: [
      { t: 'banner', text: '♻️ Session restored after a restart. Phones reconnect by themselves (or rescan the code).', cls: 'good' },
      { t: 'buttons', small: true, items: [
        { label: 'OK', cls: 'ghost', act: { type: 'dismissRestore' } },
        { label: 'Start a fresh session instead', cls: 'ghost', act: { type: 'reset' }, confirm: 'Clear all players and the game?' },
      ] },
    ] };
  }

  // setup screens say so when they opened with last time's choices, with one tap back to the usual rules
  function houseNote() {
    if (!room.house || !HOUSE.inSetup(room.state)) return null;
    return { t: 'housenote', text: '🏠 Set up like last time', label: 'Use the usual rules', act: { type: 'usualRules' } };
  }

  // ---------- protests: results typed in by hand run on trust, so others can object ----------
  const claimNow = () => (room.claim && room.game && room.started && room.claim.game === room.started.at && !bgBusy() ? room.claim : null);
  const held = () => { const c = claimNow(); return !!(c && c.since); };        // the game waits while the VIP decides
  const claimName = (c) => (c.who === 'tv' ? 'The TV' : ctx.name(c.who));
  const claimText = (c) => `${claimName(c)} ${c.text}`;
  function resume() { const c = room.claim; if (c && c.since) { shiftTimes(room.state, Date.now() - c.since); c.since = 0; c.fix = []; c.protests = []; } }
  function dropClaim() { resume(); room.claim = null; }
  function noteClaim(before, who, msg) {
    const c = CLAIMS.describe(room.game.id, before, room.state, msg, who, ctx);
    if (c) room.claim = Object.assign({ game: room.started.at, at: Date.now(), as: who, before, protests: [], since: 0, fix: [], settled: false }, c);
    return !!c;
  }
  function rewind() {
    const c = room.claim; shiftTimes(c.before, Date.now() - c.at);
    room.state = CLAIMS.back(c.before, room.state); room.claim = null; return c;
  }
  // the VIP says what it really was: go back, then enter that instead, through the game's own checks
  function correct(acts) {
    const c = rewind(), before = CLAIMS.copy(room.state); let err;
    for (const m of acts) { err = room.game.action(room.state, c.dice ? c.who : c.as, m, ctx) || undefined; if (err) break; }
    const last = acts[acts.length - 1], b = c.dice ? Object.assign({}, before, { got: { p: c.who, v: acts.slice(0, -1).map(m => m.face) } }) : before;
    const ok = !err && noteClaim(b, c.dice ? c.who : c.as, last);
    if (!ok) { room.state = CLAIMS.back(before, room.state); return err || 'That can’t be right. It was taken back, so enter it again.'; }
    room.claim.before = before; room.claim.settled = true;
  }
  function claimAction(who, msg, isHost) {
    const c = claimNow(), t = msg.type, inGame = who !== 'tv' && room.game && room.state.pids.includes(who);
    if (!c || msg.n !== c.at) return 'That has already moved on';                 // a tap that was meant for an earlier entry
    if (t === 'protest') {
      if (!inGame || c.settled || c.protests.includes(who)) return;
      if (!c.since && Date.now() - c.at > PROTEST_MS) return 'Too late to protest that one';
      if (!c.since) c.since = Date.now();
      c.protests.push(who); return;
    }
    if (t === 'unprotest') { c.protests = c.protests.filter(p => p !== who); if (c.since && !c.protests.length && !c.byHost) resume(); return; }
    if (!isHost) return 'The VIP or the TV decides';
    if (t === 'claimOpen') { if (!c.since) c.since = Date.now(); c.byHost = true; return; }
    if (!c.since) return;
    if (t === 'claimKeep') { c.settled = true; c.byHost = false; resume(); return; }
    if (t === 'claimUndo') { rewind(); return; }
    if (t === 'claimFix') {
      if (c.dice) {
        if (msg.clear) { c.fix = []; return; }
        const f = Number(msg.face); if (!(Number.isInteger(f) && f >= 1 && f <= 6)) return;
        c.fix.push(f); if (c.fix.length < c.dice) return;
        return correct(c.fix.map(face => ({ type: 'roll', face })));
      }
      if (c.alts) { const a = c.alts[Number(msg.i)]; return a ? correct(a.acts) : undefined; }
      if (c.form) return correct([Object.assign({}, c.form.act, { values: msg.values || {} })]);
    }
  }
  // while a protest is open: what it's about for everyone, and the choices for whoever decides
  function claimPanel(who) {
    const c = claimNow(), isHost = ctx.isHost(who), mine = c.protests.includes(who), others = c.protests.filter(p => p !== c.who), act = (type, more) => Object.assign({ type, n: c.at }, more);
    const label = others.length ? `✋ ${others.map(p => ctx.name(p)).join(', ')} protest${others.length === 1 ? 's' : ''}` : c.protests.length ? `✋ ${claimName(c)} made a mistake` : '✋ Checking this one';
    const vip = room.vip ? ctx.name(room.vip) : 'the TV', parts = [{ t: 'big', label, text: claimText(c), sub: isHost && who !== 'tv' ? 'Talk it out, then you decide. The game is paused.' : `Talk it out. ${vip === 'the TV' ? 'The TV' : `${vip} (VIP) or the TV`} decides. The game is paused.` }];
    if (isHost) {
      if (c.dice) parts.push({ t: 'choice', cols: who === 'tv' ? 6 : 3, cls: 'faces', title: `What was it really?${c.dice > 1 ? ` ${c.fix.length ? c.fix.map(f => CLAIMS.FACE[f]).join(' ') + ' · ' : ''}${c.dice - c.fix.length} to go` : ''}`, items: [1, 2, 3, 4, 5, 6].map(f => ({ label: CLAIMS.FACE[f], sub: String(f), act: act('claimFix', { face: f }) })) },
        c.fix.length ? { t: 'buttons', small: true, items: [{ label: '↩ Start again', cls: 'ghost', act: act('claimFix', { clear: true }) }] } : null);
      else if (c.alts && c.alts.length) parts.push({ t: 'choice', cols: c.alts.length > 1 ? 4 : 1, title: 'What was it really?', items: c.alts.map((a, i) => ({ label: a.label, act: act('claimFix', { i }) })) });
      else if (c.form) parts.push({ t: 'form', key: 'claimfix', fields: c.form.fields, submit: { label: 'Correct it', act: act('claimFix') } });
      parts.push({ t: 'buttons', items: [{ label: 'It stands', cls: 'primary', act: act('claimKeep') }, { label: 'Undo, enter it again', act: act('claimUndo') }] },
        { t: 'p', cls: 'muted', text: 'Correcting or undoing also takes back anything that happened after it.' });
    }
    if (who !== 'tv' && !isHost && !c.settled) parts.push({ t: 'buttons', small: true, items: [mine ? { label: 'Never mind', cls: 'ghost', act: act('unprotest') } : { label: '✋ I protest too', cls: 'ghost', act: act('protest') }] });
    return parts.filter(Boolean);
  }
  // for a while after somebody types in a result: a small bar on the phones to object to it
  function claimBar(who) {
    const c = claimNow(); if (!c || c.since || c.settled || Date.now() - c.at > PROTEST_MS || !room.state.pids.includes(who)) return null;
    const isHost = ctx.isHost(who), mine = c.who === who;
    return { t: 'claimbar', text: mine ? `You ${c.text.replace(/^says /, 'said ')}` : claimText(c), label: isHost ? 'Fix or undo' : mine ? 'Oops, wrong' : '✋ Protest', act: { type: isHost ? 'claimOpen' : 'protest', n: c.at } };
  }
  const claimButton = () => { const c = claimNow(); return c && !c.since ? { label: `Fix or undo: ${claimText(c)}`, cls: 'ghost', act: { type: 'claimOpen', n: c.at } } : null; };

  // TV/VIP panel listing in-game phones that have gone quiet
  function awayPanel() {
    if (!room.game) return null;
    const gone = room.players.filter(p => room.state.pids.includes(p.id) && awayFor(p) > AWAY_SHOW_MS);
    if (!gone.length) return null;
    return { t: 'card', cls: 'away', children: [
      { t: 'banner', cls: 'warn', text: `📵 ${gone.map(p => `${p.name} (offline ${ago(awayFor(p))})`).join(', ')}. They can rescan the QR to come back, or remove them so the game can go on.` },
      { t: 'buttons', small: true, items: gone.map(p => ({ label: `Remove ${p.name}`, cls: 'ghost', act: { type: 'kick', p: p.id }, confirm: `Remove ${p.name} from the game?` })) },
    ] };
  }

  // Sip Roulette behind another game: while the wheel spins (or someone has to act) it takes over every
  // screen, and the other game is paused; then everything carries on where it was.
  const bgBusy = () => !!room.bg && (room.bg.state.phase === 'spin' || room.bg.state.phase === 'fate' || !!room.bg.state.report);
  function syncBg() {
    const bg = room.bg;
    if (!bg) return;
    if (bgBusy()) { if (!bg.since) bg.since = Date.now(); }
    else if (bg.since) { if (room.state) shiftTimes(room.state, Date.now() - bg.since); bg.since = 0; }
  }
  function stopBg() { if (room.bg && room.bg.since && room.state) shiftTimes(room.state, Date.now() - room.bg.since); room.bg = null; }

  function viewInner(who) {
    if (bgBusy() && (who === 'tv' || room.bg.state.pids.includes(who))) {
      return who === 'tv' ? GAMES.sips.tv(room.bg.state, ctx) : GAMES.sips.phone(room.bg.state, who, ctx);
    }
    if (!room.game) {
      const g = room.open && room.gameId && GAMES[room.gameId], me = who !== 'tv' && ctx.player(who);
      if (g && (who === 'tv' || (me && me.named))) return who === 'tv' ? waitTV(g) : waitPhone(who, g);
      return who === 'tv' ? lobbyTV() : lobbyPhone(who);
    }
    const G = room.game;
    if (who === 'tv') {
      const v = G.tv(room.state, ctx);
      if (HOUSE.inSetup(room.state)) v.components = VARIANTS.place(v.components || [], VARIANTS.panel(G.id, room.state, true));
      const fast = G.step && room.state.phase === 'play', notes = [restoredNote(), awayPanel(), houseNote()];   // nothing may push an action game's picture around
      v.components = (fast ? [] : notes).concat(held() ? [{ t: 'card', cls: 'claim', children: claimPanel('tv') }] : [], v.components || [], [
        { t: 'buttons', small: true, items: [
          claimButton(),
          room.game.id === 'sips' && room.state.phase !== 'setup' ? { label: '🎡 Keep it in the background & pick another game', cls: 'ghost', act: { type: 'bgSips' } } : null,
          { label: 'End game → lobby', cls: 'ghost', act: { type: 'endGame' }, confirm: 'End this game for everyone?' }].filter(Boolean) },
      ], fast ? notes : []);
      return v;
    }
    if (!ctx.player(who) || !ctx.player(who).named) return lobbyPhone(who);
    if (!room.state.pids.includes(who)) {
      // joined mid-game: wait in the lobby, in for the next game automatically
      const waiting = named().filter(p => !room.state.pids.includes(p.id));
      return { title: 'Next game', components: [
        { t: 'big', label: `${G.name} is on`, text: `${ctx.name(who)}`, sub: 'You’re in for the next game, nothing else to do. Watch the TV meanwhile!', color: ctx.color(who) },
        { t: 'players', items: waiting.map(p => ({ name: ctx.name(p.id), color: p.color, cls: p.connected ? '' : 'muted' })), empty: '' },
        { t: 'p', text: waiting.length > 1 ? `${waiting.length} people waiting for the next game` : 'Friends who scan now wait here with you.', cls: 'muted' },
        { t: 'buttons', small: true, items: [{ label: 'Change my name', cls: 'ghost', act: { type: 'leave' } }] },
      ] };
    }
    const v = held() ? { title: 'Protest!', components: claimPanel(who) } : G.phone(room.state, who, ctx);
    if (!held() && HOUSE.inSetup(room.state)) v.components = VARIANTS.place(v.components || [], VARIANTS.panel(G.id, room.state, who === room.vip));
    if (who === room.vip) {
      v.components = [houseNote()].filter(Boolean).concat(v.components || [], [awayPanel(), { t: 'buttons', small: true, items: [claimButton(), { label: 'End game (VIP)', cls: 'ghost', act: { type: 'endGame' }, confirm: 'End this game for everyone and go back to the lobby?' }].filter(Boolean) }].filter(Boolean));
    }
    const bar = claimBar(who); if (bar) v.components = (v.components || []).concat(bar);
    return v;
  }

  // Dice throws and cards, acted out by the screens (public/anim.js). The TV shows everything but the face of a
  // secret card. Every player's phone shows the dice too, at the
  // same moment; for an open card the others only wait, so they don't give it away. A `quiet` step is only for its player.
  function animFor(fx, who) {
    const id = `${room.started ? room.started.at : 0}-${fx.n}`, me = ctx.player(fx.who), tag = me ? { name: me.name, color: me.color } : {};
    let steps;
    // goods handed out: a phone is told only about its own cards, the TV shows whose they are
    const goods = (s) => (who === 'tv' ? { k: 'goods', cards: s.tv } : s.got[who] ? { k: 'goods', cards: s.got[who] } : null), rest = fx.steps.filter(s => s.k !== 'goods' && !(s.quiet && who !== fx.who)), end = fx.steps.filter(s => s.k === 'goods').map(goods).filter(Boolean);
    if (who === 'tv') steps = rest.map(s => (s.k === 'pass' ? Object.assign({ k: 'pass', n: s.n }, tag) : s.k === 'dice' ? Object.assign({ k: 'dice', v: s.v }, tag) : s.k === 'deal' ? { k: 'deal', n: s.hand * room.state.pids.length, people: room.state.pids.length } : Object.assign({ k: 'card', face: s.open ? s.face : undefined }, tag)));
    else if (who === fx.who) steps = rest;
    else steps = rest.map(s => (s.k === 'deal' ? (room.state.pids.includes(who) ? s : null) : s.k === 'dice' && room.state.pids.includes(who) ? Object.assign({ k: 'dice', v: s.v }, tag) : s.k === 'dice' || s.open ? { k: 'wait', for: s.k } : null)).filter(Boolean);
    steps = steps.concat(end);
    return steps.length ? { id, at: fx.at, steps } : null;
  }

  function viewFor(who) {
    VIEWER = who === 'tv' ? null : who;
    let v;
    try { v = viewInner(who); } finally { VIEWER = null; }
    // game sound cues: the TV hears everything, a phone hears its own moves and its own wins
    const fx = !bgBusy() && room.game && room.state && room.state.sfx;
    if (fx && (who === 'tv' || fx.who === who || (fx.to || []).includes(who))) v.sfx = { n: fx.n, kind: fx.kind };
    const an = !bgBusy() && room.game && room.state && room.state.fx && animFor(room.state.fx, who); if (an) v.anim = an;
    if (who === 'tv') v.side = sidebar();
    else if (room.bg && !bgBusy() && room.bg.state.pids.includes(who)) {
      const b = room.bg.state;
      v.components = (v.components || []).concat([{ t: 'p', cls: 'muted', text: `🎡 Your sips: ${b.tally[who] || 0}${b.rule ? ` · Rule: ${b.rule.text}` : ''}` }]);
    }
    v.palette = room.palette;
    v.session = room.session;
    const shown = bgBusy() ? GAMES.sips : room.game || (room.open && GAMES[room.gameId]) || null;
    if (shown && (who === 'tv' || (ctx.player(who) && ctx.player(who).named))) v.rules = { id: shown.id, name: shown.name, house: room.game && room.game.id === shown.id ? VARIANTS.changed(shown.id, room.state) : [], edition: room.game && room.game.id === shown.id && room.state ? room.state.edition : undefined };   // which rulebook the “How to play” button opens
    return v;
  }

  // Remove a player for good (stale phone, someone who left). In a game, the game hands their turn/role on.
  function kick(pid) {
    const p = ctx.player(pid);
    if (!p) return 'That player already left';
    if (room.game && room.state.pids.includes(pid)) {
      const G = room.game; dropClaim();              // nobody can be brought back by an undo
      const err = G.remove ? G.remove(room.state, pid, ctx) : null;
      if (err) return err;
      if (room.state.pids.includes(pid) && !G.keepsRemoved) room.state.pids = room.state.pids.filter(x => x !== pid);
    }
    if (room.bg && room.bg.state.pids.includes(pid)) GAMES.sips.remove(room.bg.state, pid, ctx);
    room.players = room.players.filter(x => x.id !== pid);
    fixVip(); syncBg();
    host.log(`Removed ${p.name || 'a player'} from the session.`);
  }

  // ---------- actions (who is already verified by the shell) ----------
  function handle(who, msg) { const err = handleInner(who, msg); syncBg(); return err; }
  function handleInner(who, msg) {
    const t = msg.type;
    room.msg = null;
    if (t === 'join') {
      if (who === 'tv') return;
      const name = String(msg.values && msg.values.name || '').trim().slice(0, 14);
      if (!name) return 'Please type your name';
      if (room.players.some(p => p.id !== who && p.name.toLowerCase() === name.toLowerCase())) return 'That name is taken';
      if (!ctx.player(who)) {
        if (msg.session !== room.session) return 'Enter the session code first';
        addPlayer(who);
      }
      const p = ctx.player(who);
      p.name = name; p.named = true;
      if (!room.vip) room.vip = who;
      setConnected();
      return;
    }
    if (t === 'enterCode') {
      if (who === 'tv') return;
      const code = String(msg.values && msg.values.code || '').trim().toUpperCase();
      if (code !== room.session) return 'That code doesn’t match the TV. Check the screen and try again.';
      if (!ctx.player(who)) addPlayer(who);
      setConnected();
      return;
    }
    const isHost = ctx.isHost(who);
    if (t === 'dismissRestore') { if (isHost) room.restored = false; return; }
    if (t === 'palette') { if (!isHost) return; if (PALETTES.some(p => p[0] === msg.id)) room.palette = msg.id; return; }
    if (t === 'addrMode') { if (who === 'tv') host.toggleAddress(); return; }
    if (t === 'reset') {
      if (!isHost) return;
      room.game = null; room.state = null; room.bg = null; room.gameId = null; room.open = false; room.vip = null; room.restored = false;
      room.players = room.players.filter(p => p.connected).map(p => Object.assign(p, { named: false }));
      newSession();
      return;
    }
    if (t === 'kick') {
      if (!isHost) return 'Only the TV or the VIP can remove players';
      return kick(String(msg.p || ''));
    }
    if (t === 'leave') {
      if (room.game && room.state.pids.includes(who)) return 'You can change your name after this game ends';
      const p = ctx.player(who);
      if (p) p.named = false;
      fixVip();
      return;
    }
    if (t === 'pickGame') {
      if (!isHost) return 'Only the VIP picks the game';
      if (!room.game && Object.prototype.hasOwnProperty.call(GAMES, msg.gameId)) room.gameId = msg.gameId;
      return;
    }
    if (t === 'playGame') {                            // double click: start now, or open the waiting room
      if (!isHost) return 'Only the VIP picks the game';
      if (room.game || !Object.prototype.hasOwnProperty.call(GAMES, msg.gameId)) return;
      room.gameId = msg.gameId; room.drinks = msg.drinks === true;
      const G = GAMES[room.gameId], n = named().length;
      if (n >= G.min && n <= G.max) return startGame();
      room.open = true;
      return;
    }
    if (t === 'openGame') {
      if (!isHost) return 'Only the VIP opens a game';
      if (!room.game && GAMES[room.gameId]) room.open = true;
      return;
    }
    if (t === 'closeGame') { if (isHost) { room.open = false; room.drinks = false; } return; }
    if (t === 'start') {
      if (!isHost) return 'Only the VIP starts the game';
      return startGame();
    }
    if (t === 'endGame') {
      if (!isHost) return 'Only the VIP can end the game';
      remember();
      room.game = null; room.state = null;
      return;
    }
    if (t === 'clearPlays') { if (who === 'tv' && host.clearPlays) host.clearPlays(); return; }
    if (t === 'bgSips') {                              // tuck the running Sip Roulette behind the next games
      if (!isHost || !room.game || room.game.id !== 'sips' || room.state.phase === 'setup') return;
      room.bg = { state: room.state, since: 0 }; room.bg.state.bg = true;
      remember();
      room.game = null; room.state = null; room.gameId = null;
      return;
    }
    if (t === 'bgStop') { if (isHost) stopBg(); return; }
    if (t === 'bgSpin') { if (held()) return 'Settle the protest first'; return isHost && room.bg ? GAMES.sips.action(room.bg.state, who, { type: 'spinnow' }, ctx) || undefined : undefined; }
    if (bgBusy()) return GAMES.sips.action(room.bg.state, who, msg, ctx) || undefined;
    if (!room.game) return;
    if (['protest', 'unprotest', 'claimOpen', 'claimKeep', 'claimUndo', 'claimFix'].includes(t)) return claimAction(who, msg, isHost);
    if (held()) return 'The game is paused until the protest is settled';
    if (who !== 'tv' && !room.state.pids.includes(who)) return 'You are watching this game';
    if (t === 'usualRules') {
      if (!isHost || !HOUSE.inSetup(room.state)) return;
      HOUSE.reset(room.game, room.state, ctx); room.house = false;
      const all = Object.assign({}, host.houseRules && host.houseRules()); delete all[room.game.id];
      if (host.keepHouseRules) host.keepHouseRules(all);
      return;
    }
    const G = room.game, before = HOUSE.TYPES.includes(t) && host.keepHouseRules ? HOUSE.read(G.id, room.state) : null;
    const was = CLAIMS.applies(G.id, msg) ? CLAIMS.copy(room.state) : null;
    const err = VARIANTS.act(G.id, room.state, msg, isHost, HOUSE.inSetup(room.state)) ? undefined : G.action(room.state, who, msg, ctx) || undefined;
    if (was && !err && JSON.stringify(CLAIMS.copy(room.state)) !== JSON.stringify(was) && !noteClaim(was, who, msg) && t === 'roll' && msg.face == null) room.claim = null;   // the TV rolled: the last typed one is settled
    if (!err && (HOUSE.inSetup(room.state) || ['begin', 'again', 'undo', 'fix'].includes(t))) room.claim = null;
    if (before && !err) {
      const all = host.houseRules(), kept = HOUSE.learn(G.id, before, room.state, all[G.id]);
      if (kept) host.keepHouseRules(Object.assign({}, all, { [G.id]: kept }));
    }
    return err;
  }

  // note what was played, on this device only (see reco.js)
  function remember() {
    const st = room.started; room.started = null;
    if (room.game && st && host.played) host.played({ g: room.game.id, n: st.n, p: st.p, at: Date.now(), ms: Date.now() - st.at, done: room.state.phase === 'over' });
  }

  function startGame() {
    const G = GAMES[room.gameId];
    if (!G || room.game) return;
    const pids = named().map(p => p.id);
    if (pids.length < G.min) return `${G.name} needs at least ${G.min} players. Waiting for ${G.min - pids.length} more.`;
    if (pids.length > G.max) return `${G.name} takes at most ${G.max} players`;
    room.game = G; room.open = false; room.started = { at: Date.now(), n: pids.length, p: pids.slice() };
    room.house = false; room.claim = null;
    if (host.refreshPacks) host.refreshPacks();         // ask for newer questions and words; never waits for them
    if (G.id === 'sips' && room.bg) {                  // it was in the background: bring it back to the front
      room.state = room.bg.state; room.state.bg = false; room.bg = null;
      return;
    }
    room.state = G.create(ctx.shuffle(pids), ctx);
    const kept = host.houseRules && host.houseRules()[G.id];                     // open it the way it was set up last time
    if (kept) room.house = HOUSE.apply(G, room.state, kept, ctx);
    if (room.drinks && 'drinks' in room.state) room.state.drinks = true;
    room.drinks = false;
  }

  function tick() {
    if (!room.game) {
      const before = room.players.length;
      room.players = room.players.filter(p => awayFor(p) < LOBBY_DROP_MS);
      if (room.players.length !== before) fixVip();
    }
    if (held()) return;                                // everything waits for the VIP
    if (room.bg) {
      const b = room.bg.state;
      for (const p of named()) if (!b.pids.includes(p.id)) { b.pids.push(p.id); b.tally[p.id] = b.tally[p.id] || 0; }
      try { GAMES.sips.tick(b, ctx); } catch (e) { host.log('Game error: ' + (e && e.stack || e)); }
      syncBg();
      if (bgBusy()) return;                            // the other game waits
    }
    if (room.game && room.game.tick) {
      try { room.game.tick(room.state, ctx); } catch (e) { host.log('Game error: ' + (e && e.stack || e)); }
    }
  }

  // ---------- connections ----------
  function setOnline(ids) { online = new Set(ids); setConnected(); }
  // opening the site from the QR joins the session straight away; the name comes next
  function opened(who, code) {
    if (who !== 'tv' && !ctx.player(who) && String(code || '').toUpperCase() === room.session) addPlayer(who);
  }
  // someone who opened the page but never typed a name just disappears when they leave
  function dropUnnamed() { room.players = room.players.filter(p => p.named || p.connected); }

  // ---------- backup to the TV's browser ----------
  const isFresh = () => !room.game && !room.players.some(p => p.named);
  function snapshot() {
    return {
      v: 1, session: room.session, vip: room.vip, palette: room.palette, gameId: room.gameId, open: room.open || undefined, started: room.started || undefined, house: room.house || undefined, claim: room.claim || undefined, game: room.game ? room.game.id : null, state: room.state, bg: room.bg || undefined,
      players: room.players.filter(p => p.named).map(({ id, name, color }) => ({ id, name, color })),
    };
  }
  // Timers are stored as clock times. Push them forward by the time the server was down so nobody loses their turn.
  function shiftTimes(o, delta) {
    if (!o || typeof o !== 'object') return;
    for (const k of Object.keys(o)) {
      if (typeof o[k] === 'number' && o[k] > 1e12) o[k] += delta;
      else if (typeof o[k] === 'object') shiftTimes(o[k], delta);
    }
  }
  function restore(r, savedAt) {
    if (!r || r.v !== 1 || !Array.isArray(r.players)) return 'Not a Party Night backup';
    if (Date.now() - savedAt > 24 * 3600 * 1000) return 'That backup is more than a day old';
    if (r.game && !Object.prototype.hasOwnProperty.call(GAMES, r.game)) return 'Unknown game in backup';
    if (!isFresh()) return 'This server already has a session going';
    const okId = (x) => typeof x === 'string' && /^p[_a-zA-Z0-9]{1,24}$/.test(x);
    const okColor = (c) => typeof c === 'string' && /^#[0-9a-fA-F]{6}$/.test(c) ? c : COLORS[0];
    const players = r.players.filter(p => p && okId(p.id)).slice(0, 40);
    shiftTimes(r.state, Math.max(0, Date.now() - savedAt));
    const waiting = room.players.filter(p => !players.some(q => q.id === p.id)); // phones that connected before the TV
    room.players = players.map(p => ({ id: p.id, name: String(p.name || '?').slice(0, 14), color: okColor(p.color), named: true, connected: false })).concat(waiting);
    room.vip = okId(r.vip) ? r.vip : null;
    room.gameId = Object.prototype.hasOwnProperty.call(GAMES, r.gameId) ? r.gameId : null;
    room.open = !!(r.open && room.gameId);
    if (PALETTES.some(p => p[0] === r.palette)) room.palette = r.palette;
    // a game saved by an older version may not fit the new rules: keep the players, drop that game
    const G = r.game ? GAMES[r.game] : null, fits = G && r.state && (!G.okState || G.okState(r.state));
    room.game = fits ? G : null; room.state = fits ? r.state : null;
    room.house = !!(fits && r.house); room.claim = null;
    room.started = fits && r.started && Number.isFinite(r.started.at) && Number.isFinite(r.started.n) ? { at: r.started.at, n: r.started.n, p: Array.isArray(r.started.p) ? r.started.p.filter(okId).slice(0, 40) : [] } : null;
    if (room.started && r.claim && r.claim.before && Array.isArray(r.claim.protests) && r.claim.game === r.started.at && (!G.okState || G.okState(r.claim.before))) { shiftTimes(r.claim, Math.max(0, Date.now() - savedAt)); r.claim.game = room.started.at; room.claim = r.claim; }
    if (r.bg && r.bg.state && GAMES.sips.okState(r.bg.state)) { shiftTimes(r.bg, Math.max(0, Date.now() - savedAt)); room.bg = r.bg; }
    if (/^[A-Z]{4}$/.test(String(r.session))) { room.session = r.session; host.sessionChanged(room.session); }
    room.restored = true;
    setConnected(); fixVip();
    host.log(`Restored session ${room.session} from the TV's backup${room.game ? ' (' + room.game.name + ' in progress)' : ''}.`);
  }

  // ---------- action games: the TV window moves them along for every frame ----------
  const live = () => (room.game && room.game.step && room.state.phase === 'play' && !held() && !bgBusy() ? room.state : null);
  function step(dt, inputs) {
    if (!live()) return [];
    try { return room.game.step(room.state, ctx, inputs, dt); } catch (e) { host.log('Game error: ' + (e && e.stack || e)); return []; }
  }

  return {
    live, step,
    packs: PACKS,
    games: GAMES,
    session: () => room.session,
    hasPlayer: (id) => !!ctx.player(id),
    playerIds: () => room.players.map(p => p.id),
    viewFor, handle, tick, setOnline, opened, dropUnnamed, isFresh, snapshot, restore,
  };
}

module.exports = { createEngine, apiLevel: 2, MOODS, inMood, GAME_FILES, ARCHIVED };
