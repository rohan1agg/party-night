// Finds, verifies and updates the games bundle (engine + games + pages).
//
// The shell ships with a built-in bundle (../bundle). When an update address is configured and there is
// internet, it also downloads newer bundles, checks their Ed25519 signature against the public key in
// this folder, and keeps them in the data folder for offline nights. The check runs as the app
// starts and a new bundle is used right away (or next time, if the internet is slow); if it ever fails to load, the shell falls back to the built-in one.
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');

const SHELL_API = 2;                                  // the engine interface this shell speaks (2: engine runs in the TV window)
const BUILTIN = path.resolve(__dirname, '..', 'bundle');
const PUBLIC_KEY_FILE = path.join(__dirname, 'bundle-signing-key.pub.pem');
// Where to look for newer games: the /updates/ folder of this environment's website (see env.js).
// PN_UPDATE_URL overrides it with the address of a latest.json, "off" disables it.
const { ENV, updates } = require('./env');
const UPDATE_URL = process.env.PN_UPDATE_URL === 'off' ? '' : (process.env.PN_UPDATE_URL || updates(ENV));
const DATA_DIR = process.env.PN_DATA_DIR || path.join(os.homedir() || os.tmpdir(), ENV === 'dev' ? '.partynight-dev' : '.partynight');
const CACHE = path.join(DATA_DIR, 'bundles');
const SAFE_PATH = /^[A-Za-z0-9_-][A-Za-z0-9._/-]*$/;

// Games versions: 1.0.4, then small updates to it (1.0.4-v1, 1.0.4-v2 … 1.0.4-v10), then 1.0.5
const VERSION = /^(\d+)\.(\d+)\.(\d+)(?:-v(\d+))?$/;
function cmpVersion(a, b) {
  const pa = (VERSION.exec(String(a)) || []).slice(1), pb = (VERSION.exec(String(b)) || []).slice(1);
  for (let i = 0; i < 4; i++) { const d = (Number(pa[i]) || 0) - (Number(pb[i]) || 0); if (d) return d; }
  return 0;
}
function readManifest(dir) {
  try {
    const m = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
    if (typeof m.version !== 'string' || !VERSION.test(m.version)) return null;
    return m;
  } catch (e) { return null; }
}

// All usable bundles, newest first. Cached bundles were verified when they were downloaded.
function candidates() {
  const out = [];
  const builtin = readManifest(BUILTIN);
  if (builtin) out.push({ dir: BUILTIN, manifest: builtin, builtin: true });
  try {
    for (const name of fs.readdirSync(CACHE)) {
      const dir = path.join(CACHE, name);
      if (!VERSION.test(name)) continue;
      const m = readManifest(dir);
      if (m && m.version === name && m.api === SHELL_API) out.push({ dir, manifest: m, builtin: false });
    }
  } catch (e) { /* no cache yet */ }
  return out.filter(c => c.manifest.api === SHELL_API).sort((a, b) => cmpVersion(b.manifest.version, a.manifest.version) || (a.builtin ? -1 : 1));   // on a tie the games that came with this copy win: a download of the same number is the same games, or older than the code being worked on
}

// Load the newest bundle that works; fall back to older ones (finally the built-in one). The engine runs
// in the TV window, but loading it here once checks the bundle isn't broken before serving it.
function load(log) {
  for (const c of candidates()) {
    try {
      const mod = require(path.join(c.dir, 'engine.js'));
      if (typeof mod.createEngine !== 'function' || mod.apiLevel !== SHELL_API) throw new Error('wrong engine interface');
      if (!fs.existsSync(path.join(c.dir, 'public', 'tv.html'))) throw new Error('pages missing');
      return { dir: c.dir, publicDir: path.join(c.dir, 'public'), version: c.manifest.version, builtin: c.builtin };
    } catch (e) {
      log(`Games bundle ${c.manifest.version} didn't load (${e.message}); trying an older one.`);
    }
  }
  throw new Error('No working games bundle found');
}

// ---------- updates ----------
function publicKey() {
  try { return crypto.createPublicKey(fs.readFileSync(PUBLIC_KEY_FILE)); } catch (e) { return null; }
}
async function fetchBuf(url, limit) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 20000);
  try {
    const r = await fetch(url, { signal: ctl.signal, redirect: 'follow' });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const b = Buffer.from(await r.arrayBuffer());
    if (b.length > limit) throw new Error('too big');
    return b;
  } finally { clearTimeout(t); }
}

// latest.json: { version, api, file, sha256, signature }  (signature = Ed25519 over the bundle file's bytes)
// bundle file: { manifest, files: { "games/x.js": "<base64>", ... } }
async function checkForUpdate(current, log) {
  if (!UPDATE_URL || typeof fetch !== 'function') return null;
  const key = publicKey();
  if (!key) return null;
  const index = JSON.parse((await fetchBuf(UPDATE_URL, 64 * 1024)).toString('utf8'));
  if (!index || !VERSION.test(String(index.version)) || index.api !== SHELL_API) return null;
  if (cmpVersion(index.version, current) <= 0) return null;
  if (fs.existsSync(path.join(CACHE, index.version, 'manifest.json'))) return { version: index.version, ready: true };
  if (!/^[A-Za-z0-9._-]+$/.test(String(index.file))) throw new Error('bad file name in latest.json');
  const raw = await fetchBuf(new URL(index.file, UPDATE_URL).toString(), 20 * 1024 * 1024);
  if (crypto.createHash('sha256').update(raw).digest('hex') !== index.sha256) throw new Error('checksum mismatch');
  if (!crypto.verify(null, raw, key, Buffer.from(String(index.signature), 'base64'))) throw new Error('bad signature');
  const pack = JSON.parse(raw.toString('utf8'));
  if (!pack.manifest || pack.manifest.version !== index.version || pack.manifest.api !== SHELL_API) throw new Error('manifest mismatch');
  // unpack into a temporary folder, then move into place in one step
  const tmp = path.join(CACHE, `.tmp-${index.version}-${process.pid}`);
  fs.rmSync(tmp, { recursive: true, force: true });
  for (const [rel, b64] of Object.entries(pack.files || {})) {
    if (!SAFE_PATH.test(rel) || rel.split('/').some(s => s === '..' || s === '.' || s === '')) throw new Error('unsafe path in bundle: ' + rel);
    const dest = path.join(tmp, rel);
    if (!dest.startsWith(tmp + path.sep)) throw new Error('unsafe path in bundle: ' + rel);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, Buffer.from(b64, 'base64'));
  }
  fs.writeFileSync(path.join(tmp, 'manifest.json'), JSON.stringify(pack.manifest, null, 2));
  const final = path.join(CACHE, index.version);
  fs.rmSync(final, { recursive: true, force: true });
  fs.renameSync(tmp, final);
  // keep the two newest downloads, so there is always one to fall back to
  const old = fs.readdirSync(CACHE).filter(n => VERSION.test(n)).sort(cmpVersion).slice(0, -2);
  for (const n of old) fs.rmSync(path.join(CACHE, n), { recursive: true, force: true });
  log(`Downloaded games update ${index.version}. `);
  return { version: index.version, ready: true };
}

// ---------- content packs: questions and words, updated on their own ----------
// packs-latest.json: { version, file, sha256, signature }; the file: { kind: 'packs', version, packs }
// Same key and checks as the games, but only data: it is never run as code.
const PACKS_EVERY_MS = 5 * 60000;
const PACKS_FILE = path.join(DATA_DIR, 'packs.json');
let packs;
function cachedPacks() {
  if (packs === undefined) { try { packs = JSON.parse(fs.readFileSync(PACKS_FILE, 'utf8')); } catch (e) { packs = null; } }
  return packs;
}
async function checkForPacks(log) {
  if (!UPDATE_URL || typeof fetch !== 'function') return null;
  const key = publicKey();
  if (!key) return null;
  const base = new URL('packs-latest.json', UPDATE_URL).toString();
  const index = JSON.parse((await fetchBuf(base, 64 * 1024)).toString('utf8'));
  const have = cachedPacks();
  if (!index || !Number.isInteger(index.version) || (have && index.version <= have.version)) return null;
  if (!/^[A-Za-z0-9._-]+$/.test(String(index.file))) throw new Error('bad file name in packs-latest.json');
  const raw = await fetchBuf(new URL(index.file, base).toString(), 5 * 1024 * 1024);
  if (crypto.createHash('sha256').update(raw).digest('hex') !== index.sha256) throw new Error('checksum mismatch');
  if (!crypto.verify(null, raw, key, Buffer.from(String(index.signature), 'base64'))) throw new Error('bad signature');
  const p = JSON.parse(raw.toString('utf8'));
  if (p.kind !== 'packs' || p.version !== index.version || !p.packs) throw new Error('not a content pack file');
  packs = { version: p.version, packs: p.packs };
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(PACKS_FILE + '.tmp', JSON.stringify(packs)); fs.renameSync(PACKS_FILE + '.tmp', PACKS_FILE);
  log(`New content packs (version ${p.version}).`);
  return packs;
}

module.exports = { cachedPacks, checkForPacks, PACKS_EVERY_MS, load, checkForUpdate, SHELL_API, ENV, UPDATE_URL, DATA_DIR, cmpVersion };
