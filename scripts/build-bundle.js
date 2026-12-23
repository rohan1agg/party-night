// Pack bundle/ into one signed file for hosts to download:
//   site/updates/partynight-games-<version>.json   { manifest, files: { path: base64 } }
//   site/updates/latest.json                        { version, api, file, sha256, signature }
// They are part of the website: deploying site/ publishes them. Until then `npm run site` serves the
// site, updates included, on this computer. `--bump` raises the version first: 1.0.4 → 1.0.4-v1 → 1.0.4-v2.
// `--bump=patch` starts the next number instead (1.0.4-v2 → 1.0.5).
// The signing key comes from PN_SIGNING_KEY (path to a PEM file) or .signing/bundle-signing-key.pem.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.resolve(__dirname, '..');
const cmp = require(path.join(ROOT, 'shell', 'bundle.js')).cmpVersion;
const SRC = path.join(ROOT, 'bundle');
const OUT = path.resolve(process.env.PN_BUNDLE_OUT || path.join(ROOT, 'site', 'updates'));
const KEY = process.env.PN_SIGNING_KEY || path.join(ROOT, '.signing', 'bundle-signing-key.pem');

const manifest = JSON.parse(fs.readFileSync(path.join(SRC, 'manifest.json'), 'utf8'));
const bump = process.argv.find(a => /^--bump(=patch)?$/.test(a));
if (bump) {                                            // so installed copies see it as new
  const [, a, b, c, v] = /^(\d+)\.(\d+)\.(\d+)(?:-v(\d+))?$/.exec(manifest.version);
  manifest.version = bump === '--bump=patch' ? `${a}.${b}.${Number(c) + 1}` : `${a}.${b}.${c}-v${Number(v || 0) + 1}`;
  fs.writeFileSync(path.join(SRC, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  console.log(`Games version is now ${manifest.version}`);
}
const files = {};
(function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name.startsWith('.')) continue;
    const full = path.join(dir, e.name), rel = path.relative(SRC, full).split(path.sep).join('/');
    if (e.isDirectory()) walk(full);
    else if (rel !== 'manifest.json') files[rel] = fs.readFileSync(full).toString('base64');
  }
})(SRC);

const raw = Buffer.from(JSON.stringify({ manifest, files }));
const key = crypto.createPrivateKey(fs.readFileSync(KEY));
const signature = crypto.sign(null, raw, key).toString('base64');
const pub = crypto.createPublicKey(fs.readFileSync(path.join(ROOT, 'shell', 'bundle-signing-key.pub.pem')));
if (!crypto.verify(null, raw, pub, Buffer.from(signature, 'base64'))) throw new Error('This private key does not match shell/bundle-signing-key.pub.pem');

fs.mkdirSync(OUT, { recursive: true });
const file = `partynight-games-${manifest.version}.json`;
fs.writeFileSync(path.join(OUT, file), raw);
// keep only this version and the one before it (an app may be mid-download of that one)
const packs = fs.readdirSync(OUT).filter(f => /^partynight-games-\d+\.\d+\.\d+(-v\d+)?\.json$/.test(f) && f !== file)
  .sort((a, b) => cmp(b.slice(17, -5), a.slice(17, -5)));
for (const old of packs.slice(1)) fs.unlinkSync(path.join(OUT, old));
fs.writeFileSync(path.join(OUT, 'latest.json'), JSON.stringify({
  version: manifest.version, api: manifest.api, file, sha256: crypto.createHash('sha256').update(raw).digest('hex'), signature,
}, null, 2));
const shown = path.relative(ROOT, OUT) || '.';
console.log(`Built ${shown}/${file} (${Object.keys(files).length} files, ${(raw.length / 1024).toFixed(0)} KB) and ${shown}/latest.json`);
