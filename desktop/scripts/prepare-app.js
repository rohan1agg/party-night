// Copies the host (shell) and the built-in games bundle into ./app, so the desktop app ships the exact
// same code as `npm start`. Run automatically by `npm start` and the dist scripts.
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..', '..');
const APP = path.resolve(__dirname, '..', 'app');
if (process.argv.includes('--production')) require(path.join(ROOT, 'shell', 'env.js')).productionSite();   // stops here without a real address
fs.rmSync(APP, { recursive: true, force: true });
fs.mkdirSync(APP, { recursive: true });
fs.copyFileSync(path.join(ROOT, 'server.js'), path.join(APP, 'server.js'));
const noDot = (src) => !path.basename(src).startsWith('.');
fs.cpSync(path.join(ROOT, 'shell'), path.join(APP, 'shell'), { recursive: true, filter: noDot });
if (process.argv.includes('--published')) {            // what people install: the last published games, never half-finished work
  const dir = path.join(ROOT, 'site', 'updates');
  const pack = JSON.parse(fs.readFileSync(path.join(dir, JSON.parse(fs.readFileSync(path.join(dir, 'latest.json'), 'utf8')).file), 'utf8'));
  for (const [rel, b64] of Object.entries(pack.files)) { const f = path.join(APP, 'bundle', rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, Buffer.from(b64, 'base64')); }
  fs.writeFileSync(path.join(APP, 'bundle', 'manifest.json'), JSON.stringify(pack.manifest, null, 2));
  console.log(`Using published games ${pack.manifest.version}`);
} else fs.cpSync(path.join(ROOT, 'bundle'), path.join(APP, 'bundle'), { recursive: true, filter: noDot });
console.log('Copied the host (shell/) and games bundle (bundle/) into desktop/app');
