// Updates the landing page (site/index.html) from the code, so it never drifts:
//   • the game list, grouped by mood with player counts, comes from bundle/games
//   • the Mac install command appears once shell/environments.json has the real address and a Mac download
//   • store and source-code buttons become real links once site/config.json has their addresses
// Run: npm run build-site   Then deploy the site/ folder (e.g. Cloudflare Pages, output directory "site").
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const PAGE = path.join(ROOT, 'site', 'index.html');
const { MOODS, inMood, GAME_FILES, ARCHIVED } = require(path.join(ROOT, 'bundle', 'engine.js'));
const config = JSON.parse(fs.readFileSync(path.join(ROOT, 'site', 'config.json'), 'utf8'));
// the site's own address lives in one place, together with where the apps look for updates
config.site = require(path.join(ROOT, 'shell', 'environments.json')).production.site;
// "github": "owner/repo" fills in the source link and the newest installers from GitHub Releases
if (config.github) {
  if (!/^[A-Za-z0-9-]+\/[A-Za-z0-9._-]+$/.test(config.github)) throw new Error('site/config.json: "github" must look like owner/repo');
  const gh = `https://github.com/${config.github}`;
  config.repo = config.repo || gh;
  config.mac = config.mac || `${gh}/releases/latest/download/Party-Night-mac.dmg`;
  config.win = config.win || `${gh}/releases/latest/download/Party-Night-windows.exe`;
}
const esc = (s) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const games = GAME_FILES.filter(f => !ARCHIVED.includes(f)).map(f => require(path.join(ROOT, 'bundle', 'games', f)));
let html = fs.readFileSync(PAGE, 'utf8');

// game list
const groups = MOODS.concat([[null, '✨ More games']]).map(([mood, title]) => ({
  title, list: games.filter(G => mood ? inMood(G, mood) : !MOODS.some(m => inMood(G, m[0]))),
})).filter(g => g.list.length);
const list = groups.map(g => `    <div class="mood">
      <h3>${esc(g.title)}</h3>
      <div class="grid">
${g.list.map(G => `        <article class="game"><span class="tag">👥 ${G.min === G.max ? G.min : `${G.min}–${G.max}`}</span><h4>${esc(G.name)}</h4><p>${esc(G.tagline)}</p></article>`).join('\n')}
      </div>
    </div>`).join('\n');
html = html.replace(/(<!-- games:start[^>]*-->)[\s\S]*?(<!-- games:end -->)/, `$1\n${list}\n$2`);

// buttons that become links once there's somewhere to link to
const LINKS = {
  appstore: [' App Store', 'btn store', ' App Store · coming soon'],
  play: ['▶ Google Play', 'btn store', '▶ Google Play · coming soon'],
  win: ['⊞ Download for Windows', 'btn store', '⊞ Windows · coming soon'],
  repo: ['Source code on GitHub', 'btn', 'Source code · coming soon'],
};
for (const [key, [label, cls, soon]] of Object.entries(LINKS)) {
  const url = config[key];
  if (url && !/^https:\/\//.test(url)) throw new Error(`site/config.json: "${key}" must be an https:// address`);
  const inner = url ? `<a class="${cls}" href="${esc(url)}">${esc(label)}</a>` : `<span class="${cls} disabled" aria-disabled="true">${esc(soon)}</span>`;
  html = html.replace(new RegExp(`(<!-- link:${key} -->)[\\s\\S]*?(<!-- /link -->)`), `$1${inner}$2`);
}

// The Mac command, and the script it runs. The script only accepts the exact installer in desktop/dist, so
// upload that same file to the release, then run this.
const { macInstaller, installHtml, fillScript } = require('./mac-install');
const mac = macInstaller(), SCRIPT = path.join(ROOT, 'site', 'install.sh');
if (config.site && !/^https:\/\/[a-z0-9.-]+$/i.test(config.site)) throw new Error('shell/environments.json: "production" must look like https://example.com');
const macReady = !!(config.site && config.mac && mac);
html = html.replace(/(<!-- install:mac -->)[\s\S]*?(<!-- \/install -->)/, (m, a, b) => a + installHtml(macReady ? config.site : '') + b);
fs.writeFileSync(SCRIPT, fillScript(fs.readFileSync(SCRIPT, 'utf8'), macReady ? config.mac : '', macReady ? mac : null));

const tools = games.filter(G => G.mood === 'tools').length, count = games.length - tools;
html = html.replace(/<p class="lead small">\w+ games,[^<]*/, `<p class="lead small">${count} games, from quiet bluffing to loud chaos, and ${tools} tools for playing with your own cards and dice.`);
fs.writeFileSync(PAGE, html);
console.log(`site/index.html updated: ${count} games and ${tools} tools in ${groups.length} groups; links: ${Object.keys(LINKS).filter(k => config[k]).concat(macReady ? ['mac command'] : []).join(', ') || 'none yet'}`);
