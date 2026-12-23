// Real version numbers go up only for a release (docs/deploy.md). In between, local updates get a suffix:
//   npm run build-bundle -- --bump     games 1.0.4 → 1.0.4-v1 → 1.0.4-v2
//   npm run build-update -- --bump     the app, the same way (in desktop/)
// Before publishing:
//   npm run release                    raises whichever changed to the next number (1.0.4-v2 → 1.0.5) and publishes it
// The Publish workflow (.github/workflows/publish.yml) runs `node scripts/release.js --check <folder>` first.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const check = process.argv.includes('--check');
const ROOT = path.resolve((check && process.argv[process.argv.indexOf('--check') + 1]) || path.join(__dirname, '..'));
const json = (...p) => JSON.parse(fs.readFileSync(path.join(ROOT, ...p), 'utf8'));
const published = (index) => json('site', 'updates', json('site', 'updates', index).file);

function read(dir, prefix = '', out = {}) {
  for (const e of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
    if (e.name.startsWith('.')) continue;
    if (e.isDirectory()) read(path.join(dir, e.name), prefix + e.name + '/', out);
    else out[prefix + e.name] = fs.readFileSync(path.join(ROOT, dir, e.name)).toString('base64');
  }
  return out;
}
const differs = (a, b) => [...new Set(Object.keys(a).concat(Object.keys(b)))].filter(k => a[k] !== b[k]);
const SUFFIX = /-v\d+$/;

// why each part needs a new number, or null if it's exactly what was last published under a real one
function games() {
  const version = json('bundle', 'manifest.json').version, now = read('bundle'); delete now['manifest.json'];
  if (SUFFIX.test(version)) return `games are still ${version}`;
  const d = differs(now, published('latest.json').files);
  return d.length ? `games changed since ${version} (${d[0]}${d.length > 1 ? ` and ${d.length - 1} more` : ''})` : null;
}
function app() {
  const version = json('desktop', 'package.json').version, now = {}, was = {};
  if (SUFFIX.test(version)) return `the app is still ${version}`;
  for (const f of ['updater.js', 'main.js', 'preload.js', 'start.html', 'start.css', 'start.js', 'icon.svg']) now[f] = fs.readFileSync(path.join(ROOT, 'desktop', f)).toString('base64');
  now['app/server.js'] = fs.readFileSync(path.join(ROOT, 'server.js')).toString('base64');
  read('shell', 'app/shell/', now);
  // left out: the games inside it (they update on their own), packages, and package.json (it holds the version)
  for (const [k, v] of Object.entries(published('app-latest.json').files)) if (!/^(app\/bundle|node_modules)\/|^package\.json$/.test(k)) was[k] = v;
  const d = differs(now, was);
  return d.length ? `the app changed since ${version} (${d[0]}${d.length > 1 ? ` and ${d.length - 1} more` : ''})` : null;
}

const g = games(), a = app();
if (check) {
  if (!g && !a) process.exit(0);
  console.error(`\nNot ready to publish: ${[g, a].filter(Boolean).join(', and ')}.\nRaise the version on a branch, then merge it and publish again:\n\n  npm run release\n  git add -A && git commit -m "Release"\n`);
  process.exit(1);
}
if (!g && !a) { console.log('Nothing to release: games and app are already published under real version numbers.'); process.exit(0); }
const run = (file) => execFileSync(process.execPath, [path.join(ROOT, file), '--bump=patch'], { stdio: 'inherit' });
if (g) run('scripts/build-bundle.js');                 // games first: the app takes the published games along
if (a) run('desktop/scripts/build-app-update.js');
console.log(`\nReleased: games ${json('bundle', 'manifest.json').version}, app ${json('desktop', 'package.json').version}. Now commit it on a branch, merge it and publish.`);
