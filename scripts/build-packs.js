// Publish just the questions and words (bundle/packs/), without a games update:
//   site/updates/partynight-packs-<version>.json   { kind: 'packs', version, packs }
//   site/updates/packs-latest.json                  { version, file, sha256, signature }
// Apps pick them up when they open and whenever a game starts. Run: npm run build-packs -- --bump
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.resolve(__dirname, '..');
const DIR = path.join(ROOT, 'bundle', 'packs');
const OUT = path.resolve(process.env.PN_BUNDLE_OUT || path.join(ROOT, 'site', 'updates'));
const KEY = process.env.PN_SIGNING_KEY || path.join(ROOT, '.signing', 'bundle-signing-key.pem');
let version = require(path.join(DIR, 'version'));
if (process.argv.includes('--bump')) { version++; fs.writeFileSync(path.join(DIR, 'version.js'), `module.exports = ${version};\n`); }

const packs = { potato: require(path.join(DIR, 'potato')), sike: require(path.join(DIR, 'sike')), words: require(path.join(DIR, 'words')) };
const data = { kind: 'packs', version, packs };
// the games refuse a broken file, so find out here instead of at a party
const P = require(path.join(DIR, 'index'));
if (!P.setBuiltin({ version: P.version() + 1, packs: JSON.parse(JSON.stringify(packs)) })) throw new Error('These packs are missing something: the games would refuse them');
const raw = Buffer.from(JSON.stringify(data));
const signature = crypto.sign(null, raw, crypto.createPrivateKey(fs.readFileSync(KEY))).toString('base64');
const pub = crypto.createPublicKey(fs.readFileSync(path.join(ROOT, 'shell', 'bundle-signing-key.pub.pem')));
if (!crypto.verify(null, raw, pub, Buffer.from(signature, 'base64'))) throw new Error('This private key does not match shell/bundle-signing-key.pub.pem');
fs.mkdirSync(OUT, { recursive: true });
const file = `partynight-packs-${version}.json`;
fs.writeFileSync(path.join(OUT, file), raw);
fs.writeFileSync(path.join(OUT, 'packs-latest.json'), JSON.stringify({ version, file, sha256: crypto.createHash('sha256').update(raw).digest('hex'), signature }, null, 2));
console.log(`Built content packs version ${version} (${(raw.length / 1024).toFixed(0)} KB)`);
