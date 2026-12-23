// Publish an update to the desktop app's own code, for the "Update and restart" button:
//   site/updates/partynight-app-<version>.json and site/updates/app-latest.json
// Run: npm run build-update -- --bump     (games and questions have their own: npm run build-bundle / build-packs)
// A new Electron version can't travel this way: raise BOOT in updater.js and build new installers.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const D = path.resolve(__dirname, '..'), ROOT = path.resolve(D, '..');
const OUT = path.resolve(process.env.PN_BUNDLE_OUT || path.join(ROOT, 'site', 'updates'));
const KEY = process.env.PN_SIGNING_KEY || path.join(ROOT, '.signing', 'bundle-signing-key.pem');
const pkgFile = path.join(D, 'package.json'), pkg = JSON.parse(fs.readFileSync(pkgFile, 'utf8'));
// --bump: 1.1.2 → 1.1.2-v1 → 1.1.2-v2. --bump=patch: the next number, for a push (see scripts/release.js)
const bump = process.argv.find(a => /^--bump(=patch)?$/.test(a));
if (bump === '--bump=patch') require(path.join(ROOT, 'shell', 'env.js')).productionSite();   // a real version is for everyone
if (bump) {
  const [, a, b, c, v] = /^(\d+)\.(\d+)\.(\d+)(?:-v(\d+))?$/.exec(pkg.version);
  pkg.version = bump === '--bump=patch' ? `${a}.${b}.${Number(c) + 1}` : `${a}.${b}.${c}-v${Number(v || 0) + 1}`;
  fs.writeFileSync(pkgFile, JSON.stringify(pkg, null, 2) + '\n');
}
require('child_process').execFileSync(process.execPath, [path.join(__dirname, 'prepare-app.js'), '--published'], { stdio: 'inherit' });
const files = {};
const add = (abs, rel) => {
  if (path.basename(abs).startsWith('.')) return;
  if (fs.statSync(abs).isDirectory()) fs.readdirSync(abs).forEach(n => add(path.join(abs, n), rel + '/' + n));
  else files[rel] = fs.readFileSync(abs).toString('base64');
};
for (const f of ['updater.js', 'main.js', 'preload.js', 'start.html', 'start.css', 'start.js', 'icon.svg', 'package.json', 'app']) add(path.join(D, f), f);
const deps = new Set();
(function walk(n) { if (deps.has(n)) return; deps.add(n); Object.keys(require(path.join(D, 'node_modules', n, 'package.json')).dependencies || {}).forEach(walk); })('qrcode');
for (const n of deps) add(path.join(D, 'node_modules', n), 'node_modules/' + n);
const boot = require('../updater').BOOT;
const raw = Buffer.from(JSON.stringify({ kind: 'app', version: pkg.version, boot, files }));
const signature = crypto.sign(null, raw, crypto.createPrivateKey(fs.readFileSync(KEY))).toString('base64');
const pub = crypto.createPublicKey(fs.readFileSync(path.join(ROOT, 'shell', 'bundle-signing-key.pub.pem')));
if (!crypto.verify(null, raw, pub, Buffer.from(signature, 'base64'))) throw new Error('This private key does not match shell/bundle-signing-key.pub.pem');
fs.mkdirSync(OUT, { recursive: true });
const file = `partynight-app-${pkg.version}.json`;
fs.writeFileSync(path.join(OUT, file), raw);
fs.writeFileSync(path.join(OUT, 'app-latest.json'), JSON.stringify({ version: pkg.version, boot, file, sha256: crypto.createHash('sha256').update(raw).digest('hex'), signature }, null, 2));
console.log(`Built app update ${pkg.version} (${Object.keys(files).length} files, ${(raw.length / 1048576).toFixed(1)} MB)`);
