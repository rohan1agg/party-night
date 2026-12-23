// Copies the Party Night host (shell) and games bundle into the app's embedded Node.js project,
// so the phone runs exactly the same code as the laptop. Run before `cap sync` (npm run sync does it).
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..', '..');           // partynight/
const NODE_DIR = path.resolve(__dirname, '..', 'www', 'nodejs');
const APP_DIR = path.join(NODE_DIR, 'app');

fs.rmSync(APP_DIR, { recursive: true, force: true });
fs.mkdirSync(APP_DIR, { recursive: true });
fs.copyFileSync(path.join(ROOT, 'server.js'), path.join(APP_DIR, 'server.js'));
for (const dir of ['shell', 'bundle']) {
  fs.cpSync(path.join(ROOT, dir), path.join(APP_DIR, dir), { recursive: true });
}
console.log('Copied server.js, shell/ (the host) and bundle/ (games and pages) into www/nodejs/app');

if (!fs.existsSync(path.join(NODE_DIR, 'node_modules', 'qrcode'))) {
  console.log('Installing the server’s dependencies for the phone…');
  execSync('npm install --omit=dev --no-audit --no-fund', { cwd: NODE_DIR, stdio: 'inherit' });
}
