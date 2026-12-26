// Party Night shell: the part of the host that rarely changes. It does NOT run the games.
// It serves the games bundle's pages, checks who is who, announces partynight.local, draws the QR code,
// and relays messages between the phones and the game engine, which runs inside the TV window
// (the bundle is pure front-end code: engine, games and pages).
//
//   phone ◀──WebSocket──▶ shell ◀──WebSocket──▶ TV window (engine)
//   phone ◀─────────── WebRTC ───────────────▶ TV window (engine)      once the shell has introduced them
//
// Taps and screens go down both lines and the first to arrive counts, so a stuck line never holds a player up.
// The older way (POST /api, POST /host and event streams at /events) still works, for games from before this.
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const QRCode = require('qrcode');
const Bundle = require('./bundle');
const { packModules } = require('./pack');
const WS = require('./ws'), Meet = require('./meet');

const PORT = Number(process.env.PORT) || 3000;
const DEV = process.env.PN_DEV === '1';              // allows ?id=Name test players; never use at a real party
const log = (t) => console.log('  ' + t);
const rnd = (n) => crypto.randomBytes(n).toString('hex');

// ---------- who is who ----------
// Each phone makes a random secret key and keeps it in its browser. Its public player id is a one-way hash
// of that key, so it is the same after a restart, and nobody who sees the id can work out the key. Only
// the shell ever sees keys; the engine and other screens only see public ids.
// The TV gets its own key automatically when opened on this computer. Any other screen (a smart TV's
// browser) shows a pairing code instead, and the host types that code on their own TV screen to let it in:
// nobody can turn a screen into the TV without the host's say-so, and nobody types on a TV remote.
const TV_KEY = rnd(16);
const KEY_RE = /^[0-9a-f]{32}$/;
const DEV_RE = /^dev-[A-Za-z0-9]{1,12}$/;
function idForKey(k) {
  if (typeof k !== 'string') return null;
  if (k === TV_KEY) return 'tv';
  if (DEV && DEV_RE.test(k)) return 'p_' + k.slice(4);
  if (!KEY_RE.test(k)) return null;
  return 'p' + crypto.createHash('sha256').update('partynight-player:' + k).digest('hex').slice(0, 10);
}
const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
// Opened on this very computer, by its own name (not a web page pretending via DNS tricks), not via a tunnel.
// The connection must come from this machine (loopback, or one of its own network addresses, as when the
// host opens partynight.local here), and the address typed must be one of this machine's own names.
// A web page using DNS tricks would show up under its own name, so it has to pair like any other screen.
function ownAddresses() {
  const out = new Set(LOOPBACK);
  for (const list of Object.values(os.networkInterfaces())) for (const a of list || []) { out.add(a.address); out.add('::ffff:' + a.address); }
  return out;
}
function isLocalTv(req) {
  const host = String(req.headers.host || '').replace(/:\d+$/, '').toLowerCase();
  const names = new Set(['localhost', '127.0.0.1', '[::1]', NICE_NAME, String(LOCAL_NAME).toLowerCase()]);
  for (const a of ownAddresses()) if (!a.includes(':')) names.add(a);
  return ownAddresses().has(req.socket.remoteAddress) && names.has(host) &&
    !req.headers['x-forwarded-for'] && !req.headers['cf-connecting-ip'] && !req.headers.forwarded;
}
const MAX_WAITING_SCREENS = 20;                    // screens showing a pairing code at once
function newPairCode(conns) {
  const used = new Set([...conns].map(c => c.pairCode));
  for (;;) { const code = String(crypto.randomInt(0, 1e4)).padStart(4, '0'); if (!used.has(code)) return code; }
}

// Strip invisible control and text-direction characters from everything players type.
const BAD_CHARS = /[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁠-⁤⁦-⁩﻿]/g;
function clean(v, depth = 0) {
  if (depth > 6) return null;
  if (typeof v === 'string') return v.replace(BAD_CHARS, '').slice(0, 500);
  if (Array.isArray(v)) return v.slice(0, 100).map(x => clean(x, depth + 1));
  if (v && typeof v === 'object') {
    const o = {};
    for (const [k, x] of Object.entries(v).slice(0, 50)) if (k !== '__proto__' && k !== 'constructor' && k !== 'prototype') o[k] = clean(x, depth + 1);
    return o;
  }
  return v;
}

// ---------- the address phones use ----------
// Rank this computer's network addresses so the real Wi-Fi/LAN one wins over VPNs, Docker, virtual adapters etc.
const ON_PHONE = process.platform === 'ios' || process.platform === 'android';
const VIRTUAL = /^(lo|utun|tun|tap|bridge|docker|br-|veth|vboxnet|vmnet|virbr|awdl|llw|gif|stf|anpi|ap\d|tailscale|zt|wg|ham|vethernet)/i;
function lanCandidates() {
  const out = [];
  for (const [name, list] of Object.entries(os.networkInterfaces())) {
    for (const a of list || []) {
      if ((a.family !== 'IPv4' && a.family !== 4) || a.internal) continue;
      let score = 0;
      if (ON_PHONE && /^(bridge|ap\d|swlan|softap)/i.test(name)) score += 4; // this phone's own hotspot
      else if (/^(en0|wlan|wlp|wl|wi-?fi|wireless)/i.test(name)) score += 3;  // Wi-Fi on Mac / Linux / Windows / phones
      else if (/^(en\d|eth|enp|ethernet)/i.test(name)) score += 2;          // wired LAN is fine too
      else if (VIRTUAL.test(name)) score -= 5;
      if (/^(pdp_ip|rmnet|ccmni|v4-rmnet|clat|dummy)/i.test(name)) score -= 10; // mobile data: other phones can't reach it
      if (/^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a.address)) score += 2; // home/office network ranges
      if (/^169\.254\./.test(a.address)) score -= 6;                         // no DHCP: unusable
      out.push({ name, address: a.address, score });
    }
  }
  return out.sort((a, b) => b.score - a.score);
}
// The Bonjour/mDNS name (e.g. MacBook-Pro.local) stays the same when the IP changes.
function localName() {
  if (ON_PHONE) return '';
  try {
    if (process.platform === 'darwin') return require('child_process').execFileSync('scutil', ['--get', 'LocalHostName'], { encoding: 'utf8', timeout: 2000 }).trim() + '.local';
  } catch (e) { /* fall through */ }
  return os.hostname().split('.')[0] + '.local';
}
// ---------- partynight.local: a short, typeable name announced on the Wi-Fi ----------
// macOS: the built-in dns-sd tool; Linux: avahi-publish if installed. Re-announced whenever the IP changes.
const NICE_NAME = (process.env.NICE_NAME || 'partynight').toLowerCase().replace(/[^a-z0-9-]/g, '') + '.local';
let announcer = null, announcedIp = '', niceOk = false, port80 = false;
function announce(ip) {
  if (ON_PHONE || process.env.PUBLIC_URL || process.env.NICE_NAME === 'off') return;
  if (ip === announcedIp && announcer) return;
  stopAnnounce();
  if (!ip) return;
  announcedIp = ip;
  const { spawn } = require('child_process');
  const web = port80 ? 80 : PORT;
  let cmd, args;
  if (process.platform === 'darwin') { cmd = 'dns-sd'; args = ['-P', 'Party Night', '_http._tcp', 'local', String(web), NICE_NAME, ip]; }
  else if (process.platform === 'linux') { cmd = 'avahi-publish'; args = ['-a', '-R', NICE_NAME, ip]; }
  else return;
  try {
    const child = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    announcer = child;
    child.stdout.on('data', (d) => {
      const t = String(d);
      if (/Name now registered|Got response|Established/i.test(t) && !niceOk) { niceOk = true; refreshAddress(true); }
      if (/conflict|already in use|Name collision/i.test(t)) { niceOk = false; log(`${NICE_NAME} is already used by another computer on this network; using ${LOCAL_NAME} instead.`); }
    });
    child.stderr.on('data', () => {});
    child.on('error', () => { if (announcer === child) { announcer = null; niceOk = false; } });
    child.on('exit', () => { if (announcer === child) { announcer = null; niceOk = false; announcedIp = ''; } });
  } catch (e) { announcer = null; }
}
function stopAnnounce() { if (announcer) { try { announcer.kill(); } catch (e) {} } announcer = null; announcedIp = ''; }
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { stopAnnounce(); process.exit(0); });
process.on('exit', stopAnnounce);

// 'ip' (default) or 'name'. ADDRESS=name-only (the desktop app) always uses partynight.local and hides the switch.
const NAME_ONLY = process.env.ADDRESS === 'name-only';
let addrMode = process.env.ADDRESS === 'name' || NAME_ONLY ? 'name' : 'ip';
let BASE_URL = '', NET = null, LOCAL_NAME = localName();
function computeBase() {
  if (process.env.PUBLIC_URL) return { base: process.env.PUBLIC_URL.replace(/\/?$/, '/'), net: null };
  const best = lanCandidates()[0];
  const net = best && best.score > 0 ? best : null;
  if (addrMode === 'name' && niceOk) return { base: port80 ? `http://${NICE_NAME}/` : `http://${NICE_NAME}:${PORT}/`, net };
  const host = addrMode === 'name' ? LOCAL_NAME : (net ? net.address : 'localhost');
  return { base: `http://${host}:${PORT}/`, net };
}
function refreshAddress(force) {
  if (!force) LOCAL_NAME = localName();
  const { base, net } = computeBase();
  announce(net ? net.address : '');
  const changed = base !== BASE_URL || (net && NET && net.address !== NET.address) || (!net) !== (!NET);
  NET = net;
  if (!changed && !force) return;
  const first = !BASE_URL, moved = base !== BASE_URL;
  BASE_URL = base;
  makeQR();
  if (!first && moved) log(`Network changed: phones now join at ${JOIN_URL}`);
}
let JOIN_URL = '', QR_SVG = '';
const niceUrl = () => port80 ? `http://${NICE_NAME}` : `http://${NICE_NAME}:${PORT}`;

// A circular "badge" QR code: round dots, rounded eyes in the theme colour, a logo in the middle and
// rings of decorative dots around it. It is still a normal QR code (highest error correction, clean
// quiet zone), so every phone camera can scan it. Only numbers and fixed strings go into this SVG.
function badgeQR(text) {
  const qr = QRCode.create(text, { errorCorrectionLevel: 'H' });
  const n = qr.modules.size, data = qr.modules.data;
  const dark = (x, y) => x >= 0 && y >= 0 && x < n && y < n && data[y * n + x];
  const half = n / 2, quiet = 3;
  const R = Math.ceil((half + quiet) * Math.SQRT2) + 3.5;
  const inEye = (x, y) => (x < 7 && y < 7) || (x >= n - 7 && y < 7) || (x < 7 && y >= n - 7);
  const logoR = Math.max(2.6, n * 0.1);
  const c = (v) => +(v - half + 0.5).toFixed(2);
  let seed = 0; for (const ch of text) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
  const rand = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const out = [];
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-R} ${-R} ${2 * R} ${2 * R}" role="img" aria-label="QR code to join">`);
  out.push(`<circle r="${R}" fill="#fff"/>`);
  out.push(`<circle r="${R - 0.55}" fill="none" stroke="var(--accent,#e50914)" stroke-width="0.5" opacity="0.9"/>`);
  const lim = Math.ceil(R);
  for (let gy = -lim; gy <= lim; gy++) {
    for (let gx = -lim; gx <= lim; gx++) {
      const x = gx + 0.5 - (n % 2 ? 0.5 : 0), y = gy + 0.5 - (n % 2 ? 0.5 : 0);
      if (Math.abs(x) < half + quiet && Math.abs(y) < half + quiet) continue;
      if (Math.hypot(x, y) > R - 1.6) continue;
      if (rand() < 0.48) out.push(`<circle cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="${(0.24 + 0.14 * rand()).toFixed(2)}" fill="var(--accent,#e50914)" opacity="${(0.22 + 0.33 * rand()).toFixed(2)}"/>`);
    }
  }
  const dots = [];
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (!dark(x, y) || inEye(x, y)) continue;
      if (Math.hypot(c(x), c(y)) < logoR + 0.6) continue;
      dots.push(`M${c(x) - 0.45} ${c(y)}a0.45 0.45 0 1 0 0.9 0a0.45 0.45 0 1 0 -0.9 0`);
    }
  }
  out.push(`<path fill="#0d0d10" d="${dots.join('')}"/>`);
  for (const [ex, ey] of [[0, 0], [n - 7, 0], [0, n - 7]]) {
    const x0 = ex - half, y0 = ey - half;
    out.push(`<rect x="${x0 + 0.5}" y="${y0 + 0.5}" width="6" height="6" rx="2" fill="none" stroke="#0d0d10" stroke-width="1"/>`);
    out.push(`<rect x="${x0 + 2}" y="${y0 + 2}" width="3" height="3" rx="1" fill="var(--accent,#e50914)"/>`);
    out.push(`<rect x="${x0 + 2}" y="${y0 + 2}" width="3" height="3" rx="1" fill="#000" opacity="0.25"/>`);
  }
  out.push(`<circle r="${logoR}" fill="var(--accent,#e50914)"/>`);
  out.push(`<circle r="${(logoR * 0.62).toFixed(2)}" fill="none" stroke="#fff" stroke-width="${(logoR * 0.16).toFixed(2)}"/>`);
  out.push(`<circle r="${(logoR * 0.2).toFixed(2)}" fill="#fff"/>`);
  out.push('</svg>');
  return out.join('');
}
let session = '';                                    // the join code, decided by the engine
function makeQR() {
  if (!BASE_URL) return;
  JOIN_URL = session ? `${BASE_URL}?s=${session}` : BASE_URL;
  QR_SVG = badgeQR(JOIN_URL);
  sendInfo();
}

// ---------- the games bundle ----------
let B, ENGINE_JS, PUBLIC;                             // set by useBundle() before the server starts listening
function useBundle() {
  B = Bundle.load(log);
  ENGINE_JS = packModules(B.dir, B.version);         // engine + games as one browser script, served at /engine.js
  PUBLIC = path.resolve(B.publicDir);
}
useBundle();
let update = null;                                   // {version} once a newer bundle is downloaded

// what the engine shows in the lobby about addresses (the shell knows the network, the engine doesn't)
function info() {
  return {
    qrSvg: QR_SVG,
    typeAddr: niceOk ? niceUrl().replace('http://', '') : null,
    offline: !NET && !process.env.PUBLIC_URL,
    addrButton: process.env.PUBLIC_URL || ON_PHONE || NAME_ONLY ? null : addrMode === 'ip'
      ? `QR link: network number · switch to ${niceOk ? NICE_NAME : 'device name'}`
      : `QR link: ${niceOk ? NICE_NAME : 'device name'} · switch to network number`,
    addrNote: NAME_ONLY ? null : addrMode === 'name' ? 'Name links keep working if the network number changes. If an Android phone can’t open the QR, switch back.' : null,
    notice: update ? `Games update ${update.version} downloaded. It’s used the next time Party Night starts.` : null,
    tvPair: ON_PHONE ? null : `Using another screen as the TV? Open ${BASE_URL}tv there, then type the code it shows into “📺 Cast to TV” here.`,
    screen: { url: (niceOk ? niceUrl() : BASE_URL.replace(/\/$/, '')) + '/tv' }, // for "Cast to TV": a smart TV's own browser
    pairing: [...conns].filter(c => c.who === '?tv').length,                       // screens waiting for the host's OK
  };
}

// ---------- relay ----------
const conns = new Set();                             // {who, res, tv: bool}
let engineConn = null;                               // the TV window that runs the engine
const views = new Map();                             // who -> latest view JSON from the engine
const seqs = new Map();                              // who -> its number, [run, n]
let clockSkew = 0;                                   // engine clock minus ours (a paired TV may differ)
const pending = new Map();                           // action id -> {reply, timer}
let seq = 0;

const WAITING = JSON.stringify({ title: 'Waiting for the TV', components: [
  { t: 'big', text: 'Waiting for the TV screen…', sub: 'The game runs on the host’s TV screen. Ask the host to open Party Night there.' },
] });
const pairingView = (code) => JSON.stringify({ title: 'Pair this screen', components: [
  { t: 'big', label: '📺 Show Party Night on this screen', text: code.split('').join(' '), cls: 'paircode',
    sub: 'On the host’s computer or phone, type this code into the box that just appeared (or 📺 Cast to TV). Nothing to type here.' },
] });

function write(c, event, data) {
  if (c.ws) return c.ws.send(`{"e":"${event || 'view'}","d":${data}}`);
  c.res.write(event ? `event: ${event}\ndata: ${data}\n\n` : `data: ${data}\n\n`);
}
function pushView(c) {
  const body = c.who === '?tv' ? pairingView(c.pairCode) : (engineConn && views.get(c.who)) || WAITING;
  if (body === c.last) return;
  c.last = body;
  const q = body === WAITING ? undefined : seqs.get(c.who);                         // which screen is newer, when it also comes directly
  write(c, null, `{"now":${Date.now() + clockSkew},${q ? `"q":${JSON.stringify(q)},` : ''}"view":${body}}`);
}
function toEngine(event, data) { if (engineConn) write(engineConn, event, JSON.stringify(data)); }
const onlineIds = () => [...new Set([...conns].filter(c => !c.tv && c.who[0] !== '?').map(c => c.who))];
function sendInfo() { toEngine('info', info()); }
// Fresh questions and words. The TV asks when it opens and whenever a game starts; the answer comes when
// it comes, so a game never waits for the internet. Without internet, the last download is used.
let packsAt = 0;
function sendPacks() { const p = Bundle.cachedPacks(); if (p) toEngine('packs', p); }
function refreshPacks() {
  sendPacks();
  if (Date.now() - packsAt < Bundle.PACKS_EVERY_MS) return;
  packsAt = Date.now();
  Bundle.checkForPacks(log).then(p => { if (p) sendPacks(); }).catch(e => { if (!/fetch failed|HTTP 404/.test(e.message)) log(`Content packs not refreshed: ${e.message}`); });
}
const replaced = new Set();                          // screens that slept and were taken over from, until they find out
function makeEngine(c) {
  engineConn = c; c.last = null; c.id = crypto.randomBytes(8).toString('hex'); c.missed = 0; c.heard = false;
  views.clear();
  write(c, 'hello', JSON.stringify({ role: 'engine', id: c.id, info: info(), online: onlineIds(), now: Date.now() }));
  log('The TV screen is running the games.');
  for (const p of conns) introduce(p);
}
// invite a phone to link up directly with the TV window running the games
function introduce(p) { if (engineConn && engineConn.rtc && p.rtc && !p.tv) write(p, 'meet', JSON.stringify({ tv: engineConn.id })); }

// Browsers put hidden tabs to sleep (a closed tab group, say). A sleeping tab stays connected but the games stop,
// so when another screen on this computer is open, ask the one running the games if it's awake. Three questions
// without an answer and the other one takes over. The games are saved in the browser, so it carries on from there.
const ASK_MS = 2000, ASKS = 3;
function askEngine() {
  const c = engineConn; if (!c || (c.heard && !c.answers)) return;                  // games from before this check can't answer it
  const next = [...conns].find(x => x.who === 'tv' && x !== c && x.local && !x.asleep);
  if (!next) { c.missed = 0; return; }
  if (c.missed >= ASKS) {
    c.asleep = true; replaced.add(c.id); log('The screen running the games is asleep: another one on this computer takes over.');
    write(c, 'hello', JSON.stringify({ role: 'mirror' })); makeEngine(next); return;
  }
  c.missed++; write(c, 'awake', '1');
}
setInterval(askEngine, ASK_MS);

setInterval(() => { for (const c of conns) if (c.res) c.res.write(': ping\n\n'); }, 15000);

// ---------- http ----------
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ogg': 'audio/ogg', '.txt': 'text/plain; charset=utf-8', '.json': 'application/json' };
// Strict Content Security Policy: only our own scripts, styles, sounds and connections. No inline scripts,
// no inline style attributes, no plugins, no framing by other sites.
const SECURITY = {
  'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; media-src 'self'; connect-src 'self'; font-src 'self'; manifest-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Frame-Options': 'DENY',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
};
function head(res, code, type, extra) { res.writeHead(code, Object.assign({ 'Content-Type': type }, SECURITY, extra || {})); }
function json(res, obj) { head(res, 200, 'application/json', { 'Cache-Control': 'no-store' }); res.end(JSON.stringify(obj)); }
function readBody(req, limit, done) {
  let body = '';
  req.on('data', d => { body += d; if (body.length > limit) { req.destroy(); } });
  req.on('end', () => { let v = null; try { v = JSON.parse(body); } catch (e) { /* bad json */ } done(v); });
}

// someone connected, either way → what to do when they leave
function arrive(c, code) {
  conns.add(c);
  if (c.who === 'tv') {
    write(c, 'tvkey', JSON.stringify({ k: TV_KEY }));
    if (!engineConn) makeEngine(c);
    else { write(c, 'hello', JSON.stringify({ role: 'mirror' })); pushView(c); }
  } else if (c.who === '?tv') {
    c.pairCode = newPairCode(conns);
    pushView(c); sendInfo();
  } else {
    toEngine('arrive', { who: c.who, s: String(code || '').slice(0, 8) });
    toEngine('online', onlineIds());
    pushView(c); introduce(c);
  }
  return () => {
    if (!conns.delete(c)) return;
    if (c === engineConn) {
      engineConn = null; views.clear();
      const next = [...conns].find(x => x.who === 'tv');
      if (next) makeEngine(next);
      else { log('The TV screen closed: the game is paused until it reopens.'); for (const x of conns) pushView(x); }
    } else if (c.who === '?tv') sendInfo();
    else if (!c.tv) toEngine('online', onlineIds());
  };
}
// screens and answers from the TV window
function fromEngine(b) {
  engineConn.missed = 0; engineConn.heard = true;
  if (typeof b.now === 'number') clockSkew = b.now - Date.now();
  if (b.views && typeof b.views === 'object') {
    const q = Array.isArray(b.q) && /^[0-9a-f]{8}$/.test(b.q[0]) && Number.isInteger(b.q[1]) ? [b.q[0], b.q[1]] : undefined;
    for (const [who, v] of Object.entries(b.views)) {
      if (who !== 'tv' && !/^p[_a-zA-Z0-9]{1,24}$/.test(who)) continue;
      views.set(who, JSON.stringify(v)); seqs.set(who, q);
    }
    for (const c of conns) if (c !== engineConn && b.views[c.who] !== undefined) pushView(c);
  }
  for (const [id, err] of Object.entries(b.replies || {})) {
    const p = pending.get(Number(id));
    if (p) { clearTimeout(p.timer); pending.delete(Number(id)); p.reply({ ok: !err, error: err || null }); }
  }
  if (typeof b.session === 'string' && /^[A-Z]{4}$/.test(b.session) && b.session !== session) { session = b.session; makeQR(); }
  if (b.cmd === 'addrMode' && !process.env.PUBLIC_URL && !ON_PHONE && !NAME_ONLY) { addrMode = addrMode === 'ip' ? 'name' : 'ip'; refreshAddress(true); }
  if (b.cmd === 'hello') sendInfo();
  if (b.cmd === 'packs') refreshPacks();
}
// a tap from a phone: ask the TV window, and pass on its answer
function tap(who, msg, once, reply) {
  if (!engineConn) return reply({ ok: false, lost: true, error: 'The TV screen isn’t open. Ask the host to open it.' });
  delete msg.k;
  const id = ++seq;
  pending.set(id, { reply, timer: setTimeout(() => { pending.delete(id); reply({ ok: false, lost: true, error: 'The TV didn’t answer. Try again.' }); }, 8000) });
  toEngine('action', { id, who, msg, once });
}

// ---------- WebSocket: one open line per screen ----------
const MAX_LINES = 200, PAGE_RE = /^[0-9a-f]{16}$/;
let lines = 0;
function onUpgrade(req, socket, head) {
  socket.on('error', () => {});
  if (new URL(req.url, 'http://x').pathname !== '/ws' || lines >= MAX_LINES) return socket.end('HTTP/1.1 404 Not Found\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');
  const ws = WS.accept(req, socket, head); if (!ws) return;
  lines++;
  let c = null, gone = null;
  const late = setTimeout(() => ws.close(), 10000);                                // connected but never said who it is
  ws.onclose = () => { lines--; clearTimeout(late); if (gone) gone(); };
  ws.onmessage = (raw) => {
    let m = null; try { m = JSON.parse(raw); } catch (e) { /* bad json */ }
    if (!m || typeof m !== 'object') return ws.close();
    if (!c) {
      if (m.e !== 'hi') return ws.close();
      const wantsTv = m.tv === true, who = wantsTv ? (m.k === TV_KEY || isLocalTv(req) ? 'tv' : '?tv') : idForKey(m.k);
      if (!who || (who === 'tv' && !wantsTv) || (who === '?tv' && [...conns].filter(x => x.who === '?tv').length >= MAX_WAITING_SCREENS)) return ws.close();
      clearTimeout(late); ws.max = wantsTv ? 8e6 : 20000;
      c = { who, ws, tv: wantsTv, last: null, local: wantsTv && isLocalTv(req), rtc: m.rtc === true, line: rnd(8), page: PAGE_RE.test(m.page) ? m.page : null, from: req.socket.remoteAddress, to: req.socket.localAddress };
      gone = arrive(c, m.s); return;
    }
    if (m.e === 'host') {
      if (c !== engineConn || !m.d || typeof m.d !== 'object') return;
      c.answers = true; return fromEngine(m.d);
    }
    // an action game's stick: passed on as it is and never answered. The phone's direct line is the quick way.
    if (m.e === 'in' && !c.tv) {
      const t = Date.now(); if (t - (c.inAt || 0) > 1000) { c.inAt = t; c.ins = 0; }
      if (typeof m.d === 'string' && m.d.length <= 120 && ++c.ins <= 80) toEngine('in', { who: c.who, d: m.d });
      return;
    }
    if (m.e === 'act' && !c.tv) {
      const msg = clean(m.msg), n = Number(m.n), answer = (r) => write(c, 'ans', JSON.stringify({ n, ok: r.ok, lost: r.lost, error: r.error }));
      if (!msg || typeof msg !== 'object' || typeof msg.type !== 'string' || !Number.isInteger(n)) return;
      return tap(c.who, msg, c.page ? `${c.page}:${n}` : undefined, answer);
    }
    if (m.e === 'rtc' && Meet.dataOnly(m.sdp)) {
      // the laptop's own address, as the phone reached it; for a phone page on this same computer, its Wi-Fi address
      const here = (a) => { const ip = Meet.v4(a); return ip && !ip.startsWith('127.') ? ip : NET && NET.address; };
      if (!c.tv && engineConn && m.tv === engineConn.id) toEngine('rtc', { who: c.who, line: c.line, page: c.page, sdp: Meet.local(m.sdp, here(c.from)) });
      else if (c === engineConn) { const p = [...conns].find(x => x.line === m.line && !x.tv); if (p) write(p, 'rtc', JSON.stringify({ tv: c.id, sdp: Meet.local(m.sdp, here(p.to)) })); }
    }
  };
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');

  // ----- live connections: phones, the engine TV, and extra (paired) TV screens -----
  if (url.pathname === '/events') {
    const k = String(url.searchParams.get('k') || '').slice(0, 64);
    const wantsTv = url.searchParams.get('tv') === '1';
    let who;
    if (wantsTv) who = k === TV_KEY || isLocalTv(req) ? 'tv' : '?tv';
    else who = idForKey(k);
    if (!who || (who === 'tv' && !wantsTv)) { head(res, 400, 'text/plain'); return res.end('Bad key'); }
    if (who === '?tv' && [...conns].filter(x => x.who === '?tv').length >= MAX_WAITING_SCREENS) { head(res, 429, 'text/plain'); return res.end('Too many screens waiting'); }
    head(res, 200, 'text/event-stream', { 'Cache-Control': 'no-store', Connection: 'keep-alive' });
    res.write('retry: 1000\n\n');
    const gone = arrive({ who, res, tv: wantsTv, last: null, local: wantsTv && isLocalTv(req) }, url.searchParams.get('s'));
    req.on('close', gone);
    return;
  }

  // ----- the engine (in the TV window) sends views and answers -----
  if (url.pathname === '/host' && req.method === 'POST') {
    if (req.headers['x-pn-key'] !== TV_KEY || !engineConn) return json(res, { ok: false, error: 'Not the TV' });
    return readBody(req, 8e6, (b) => {
      if (!b || typeof b !== 'object') return json(res, { ok: false });
      if (b.id !== undefined && (!engineConn || b.id !== engineConn.id)) return json(res, { ok: false, moved: replaced.has(b.id) });
      if (b.id !== undefined) engineConn.answers = true;
      fromEngine(b);
      json(res, { ok: true });
    });
  }

  // ----- the host lets another screen in: it typed the code that screen shows -----
  if (url.pathname === '/pair' && req.method === 'POST') {
    if (req.headers['x-pn-key'] !== TV_KEY) return json(res, { ok: false, error: 'Only the host’s screen can do this' });
    return readBody(req, 1000, (b) => {
      const code = String(b && b.code || '').replace(/\D/g, '');
      const c = code.length === 4 && [...conns].find(x => x.who === '?tv' && x.pairCode === code);
      if (!c) return json(res, { ok: false, error: 'No screen is showing that code. Check the TV and try again.' });
      c.who = 'tv'; delete c.pairCode; c.last = null;
      write(c, 'tvkey', JSON.stringify({ k: TV_KEY }));
      if (!engineConn) makeEngine(c);
      else { write(c, 'hello', JSON.stringify({ role: 'mirror' })); pushView(c); }
      log('Another screen was paired as a TV.');
      sendInfo();
      json(res, { ok: true });
    });
  }

  // ----- taps from phones -----
  if (url.pathname === '/api' && req.method === 'POST') {
    return readBody(req, 20000, (raw) => {
      const msg = clean(raw);
      if (!msg || typeof msg !== 'object' || typeof msg.type !== 'string') return json(res, { ok: false, error: 'Bad request' });
      const who = idForKey(msg.k);
      if (!who) return json(res, { ok: false, error: 'Reload the page and try again' });
      tap(who, msg, undefined, (r) => json(res, r));
    });
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') { head(res, 405, 'text/plain'); return res.end(); }
  if (url.pathname === '/engine.js') {
    head(res, 200, MIME['.js'], { 'Cache-Control': 'no-cache' });
    return res.end(req.method === 'HEAD' ? undefined : ENGINE_JS);
  }
  // static files from the bundle's public folder
  const name = url.pathname === '/' ? '/phone.html' : url.pathname === '/tv' ? '/tv.html' : url.pathname;
  let full;
  try { full = path.resolve(PUBLIC, '.' + path.posix.normalize(decodeURIComponent(name))); } catch (e) { full = ''; }
  if (!full.startsWith(PUBLIC + path.sep) || /(^|[\/\\])\./.test(path.relative(PUBLIC, full))) { head(res, 404, 'text/plain'); return res.end('Not found'); }
  fs.readFile(full, (e, data) => {
    if (e) { head(res, 404, 'text/plain'); return res.end('Not found'); }
    head(res, 200, MIME[path.extname(full)] || 'application/octet-stream', { 'Cache-Control': 'no-cache' });
    res.end(req.method === 'HEAD' ? undefined : data);
  });
});

server.on('upgrade', onUpgrade);

refreshAddress(true);
setInterval(() => refreshAddress(false), 4000); // Wi-Fi changed or the router handed out a new IP: update the QR by itself

// lets the phone and desktop apps know when the server is up, and stop it
let markReady;
const ready = new Promise(r => { markReady = r; });
function stop() { stopAnnounce(); for (const c of conns) { try { c.ws ? c.ws.close() : c.res.end(); } catch (e) {} } server.close(); if (s80) s80.close(); }
module.exports = { ready, joinUrl: () => JOIN_URL, tvUrl: () => `http://localhost:${PORT}/tv`, server, stop };
server.on('error', (e) => {
  if (e.code !== 'EADDRINUSE') { console.error('Server error:', e.message); return; }
  console.error(`\n  ⚠️  This copy did NOT start: port ${PORT} is already in use, probably by a Party Night that is still running.\n      http://localhost:${PORT} still shows that older one. Stop it, then start again:\n`);
  console.error(process.platform === 'win32' ? '      close its window, or end "node" in the Task Manager\n' : `      kill $(lsof -ti tcp:${PORT} -sTCP:LISTEN)\n`);
  // started by hand: quit, rather than sit there looking as if it runs (the desktop app picks a free port itself)
  if (require.main && path.resolve(require.main.filename) === path.resolve(__dirname, '..', 'server.js')) process.exit(1);
});
// Also answer on the standard web port 80 when allowed (macOS allows it without admin rights), so the
// short address needs no ":3000". If it's taken or not allowed, everything still works on PORT.
let s80 = null;
if (!ON_PHONE && !process.env.PUBLIC_URL && PORT !== 80 && process.env.PORT80 !== 'off') {
  s80 = http.createServer(server.listeners('request')[0]);
  s80.on('upgrade', onUpgrade);
  s80.on('error', () => { port80 = false; s80 = null; });
  s80.listen(80, '0.0.0.0', () => { port80 = true; stopAnnounce(); refreshAddress(true); });
}
// Newest games first: check for an update before opening, and use it straight away. A slow or missing
// connection never holds up the party: after a few seconds we start with what we have, and a download that
// finishes later is used next time.
const START_WAIT_MS = 6000;
async function updateThenListen() {
  let started = false;
  const check = Bundle.checkForUpdate(B.version, log).then(u => {
    if (!u) return;
    if (!started) useBundle(); else { update = u; sendInfo(); }
  }).catch(e => log(/fetch failed|ECONNREFUSED/.test(String(e && (e.cause && e.cause.code || e.message))) ? `No update server reachable at ${Bundle.UPDATE_URL}` : `Update check skipped: ${e.message}`));
  await Promise.race([check, new Promise(r => setTimeout(r, START_WAIT_MS))]);
  started = true;
  server.listen(PORT, '0.0.0.0', onListening);
}
function onListening() {
  markReady({ port: PORT, joinUrl: JOIN_URL });
  console.log(`\n  Party Night is running! (games ${B.version}${B.builtin ? '' : ', downloaded update'})\n`);
  log(`TV / big screen:  http://localhost:${PORT}/tv   (the games run there: keep it open)`);
  log(`Phones join at:   ${BASE_URL}`);
  if (!ON_PHONE) log(`Other screen as TV: open ${BASE_URL}tv there, then type the code it shows on this TV screen`);
  if (DEV) log('DEV mode: ?id=Name test players are allowed. Don’t use this at a real party.');
  const all = lanCandidates();
  if (all.length > 1) log('Other addresses:  ' + all.slice(1).map(a => `${a.address} (${a.name})`).join(', '));
  if (!process.env.PUBLIC_URL && !ON_PHONE) setTimeout(() => {
    if (niceOk) log(`Typeable address: ${niceUrl()}\n`);
    else if (!NAME_ONLY) log(`Fixed-name mode:  ADDRESS=name npm start  →  http://${LOCAL_NAME}:${PORT}/\n`);
  }, 2500);
  console.log('');
}
updateThenListen();
