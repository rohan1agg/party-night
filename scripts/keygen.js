// One-time: make the Ed25519 key pair that signs games bundles.
//   public key  -> shell/bundle-signing-key.pub.pem   (committed; every host uses it to check updates)
//   private key -> .signing/bundle-signing-key.pem    (NEVER commit; keep it in a password manager / CI secret)
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.resolve(__dirname, '..');
const PRIV = process.env.PN_SIGNING_KEY || path.join(ROOT, '.signing', 'bundle-signing-key.pem');
const PUB = path.join(ROOT, 'shell', 'bundle-signing-key.pub.pem');
if (fs.existsSync(PRIV) || fs.existsSync(PUB)) {
  console.error('A signing key already exists. Delete it first if you really want a new one (old hosts will reject bundles signed with the new key).');
  process.exit(1);
}
const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
fs.mkdirSync(path.dirname(PRIV), { recursive: true });
fs.writeFileSync(PRIV, privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600 });
fs.writeFileSync(PUB, publicKey.export({ type: 'spki', format: 'pem' }));
console.log(`Private key: ${path.relative(ROOT, PRIV)}  (keep secret, never commit)`);
console.log(`Public key:  ${path.relative(ROOT, PUB)}  (commit this)`);
