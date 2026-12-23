// Updates for the desktop app itself (the games and questions update on their own, see app/shell/bundle.js).
// The app's code is small: only the browser engine around it is big, and that rarely changes. So an update
// is one signed file with the code, kept in the app's data folder. The installed app is never modified,
// nothing is reinstalled, and macOS has nothing new to warn about.
//   app-latest.json: { version, boot, file, sha256, signature }   the file: { kind: 'app', version, boot, files: { path: base64 } }
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const BOOT = 2;                                        // what boot.js can start; raise it when an update needs a new installer
const SAFE_PATH = /^[A-Za-z0-9_@-][A-Za-z0-9._@/-]*$/;
// 1.1.2, then small updates to it (1.1.2-v1, 1.1.2-v2 …), then 1.1.3. Installers older than boot 2 don't know the
// suffix, and it's the installer's own copy of this file that picks the update at start: hence BOOT 2.
const VERSION = /^(\d+)\.(\d+)\.(\d+)(?:-v(\d+))?$/;
const MAX = 30 * 1024 * 1024;

function newer(a, b) {
  const [x, y] = [a, b].map(v => (VERSION.exec(String(v)) || []).slice(1).map(n => Number(n) || 0));
  for (let i = 0; i < 4; i++) if (x[i] !== y[i]) return x[i] > y[i];
  return false;
}
const readJSON = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return null; } };
function writeJSON(f, v) { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f + '.tmp', JSON.stringify(v)); fs.renameSync(f + '.tmp', f); }

// the signed file's contents, or an error if anything at all is off
function open(raw, signature, key) {
  if (!crypto.verify(null, raw, key, Buffer.from(String(signature), 'base64'))) throw new Error('bad signature');
  const p = JSON.parse(raw.toString('utf8'));
  if (p.kind !== 'app' || !VERSION.test(p.version) || !p.files || !p.files['main.js']) throw new Error('not an app update');
  for (const rel of Object.keys(p.files)) if (!SAFE_PATH.test(rel) || rel.split('/').some(s => s === '..' || s === '.' || s === '')) throw new Error('unsafe path: ' + rel);
  return p;
}

// Which code to run: a downloaded update if it's newer, still correctly signed, and hasn't failed to start twice.
function choose(dir, builtinVersion, key, log) {
  const cur = readJSON(path.join(dir, 'current.json'));
  if (!cur || !VERSION.test(cur.version) || !newer(cur.version, builtinVersion) || cur.tries >= 2) return null;
  try {
    const p = open(fs.readFileSync(path.join(dir, 'update.json')), cur.signature, key);
    if (p.version !== cur.version || p.boot > BOOT) throw new Error('wrong version');
    const code = path.join(dir, 'code');               // unpacked afresh every start, so it always matches the signed file
    fs.rmSync(code, { recursive: true, force: true });
    for (const [rel, b64] of Object.entries(p.files)) {
      const f = path.join(code, rel);
      fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, Buffer.from(b64, 'base64'));
    }
    writeJSON(path.join(dir, 'current.json'), Object.assign({}, cur, { tries: (cur.tries || 0) + 1 }));
    return { dir: code, version: p.version };
  } catch (e) { log(`App update ignored: ${e.message}`); return null; }
}
// it opened its window: this version works
function worked(dir) { const cur = readJSON(path.join(dir, 'current.json')); if (cur && cur.tries) writeJSON(path.join(dir, 'current.json'), Object.assign(cur, { tries: 0 })); }

async function get(url, limit, ms) {
  const r = await fetch(url, { signal: AbortSignal.timeout(ms), redirect: 'follow' });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const b = Buffer.from(await r.arrayBuffer());
  if (b.length > limit) throw new Error('too big');
  return b;
}
// is there a newer app? → { version, reinstall } or null
async function check(updateUrl, running) {
  const i = JSON.parse((await get(new URL('app-latest.json', updateUrl), 64 * 1024, 8000)).toString('utf8'));
  if (!i || !VERSION.test(i.version) || !newer(i.version, running)) return null;
  return { version: i.version, reinstall: !(i.boot <= BOOT), index: i };
}
async function download(updateUrl, found, dir, key) {
  const i = found.index;
  if (!/^[A-Za-z0-9._-]+$/.test(String(i.file))) throw new Error('bad file name');
  const raw = await get(new URL(i.file, updateUrl), MAX, 60000);
  if (crypto.createHash('sha256').update(raw).digest('hex') !== i.sha256) throw new Error('the download was damaged');
  if (open(raw, i.signature, key).version !== i.version) throw new Error('wrong version');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'update.json.tmp'), raw); fs.renameSync(path.join(dir, 'update.json.tmp'), path.join(dir, 'update.json'));
  writeJSON(path.join(dir, 'current.json'), { version: i.version, signature: i.signature, tries: 0 });
}
module.exports = { BOOT, choose, worked, check, download, newer };
