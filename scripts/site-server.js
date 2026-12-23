// The Party Night website, served on this computer the way Cloudflare Pages will serve it once deployed:
//   http://localhost:3050/                     the download page (site/)
//   http://localhost:3050/updates/latest.json  game updates that installed apps check on start
// It also offers the Mac and Windows installers you built yourself (desktop/dist) from the download page,
// until they are on GitHub Releases. Updates must be signed with your key, so nothing else running on
// this computer can slip in fake games.
// Run: npm run site      (port with SITE_PORT=…)
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SITE = path.join(ROOT, 'site');
const LOCAL_DOWNLOADS = path.join(ROOT, 'desktop', 'dist');
const PORT = Number(process.env.SITE_PORT) || 3050;
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.json': 'application/json',
  '.png': 'image/png', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8', '.dmg': 'application/x-apple-diskimage', '.exe': 'application/vnd.microsoft.portable-executable' };

// the same headers Cloudflare adds from site/_headers (its "/*" block)
function siteHeaders() {
  const out = {};
  let inAll = false;
  for (const line of fs.readFileSync(path.join(SITE, '_headers'), 'utf8').split('\n')) {
    if (/^\S/.test(line)) { inAll = line.trim() === '/*'; continue; }
    const m = inAll && line.match(/^\s+([A-Za-z-]+):\s*(.+)$/);
    if (m && m[1] !== 'Strict-Transport-Security') out[m[1]] = m[2].trim();   // HSTS means nothing on http://localhost
  }
  return out;
}

// installers built on this computer, shown on the download page while the site's own links are empty
const { macInstaller, installHtml, fillScript } = require('./mac-install');
const INSTALLERS = { mac: /^Party-Night-mac.*\.dmg$/, win: /^Party-Night-windows.*\.exe$/ };
function localInstaller(kind) {
  try { return fs.readdirSync(LOCAL_DOWNLOADS).find(f => INSTALLERS[kind].test(f)) || null; } catch (e) { return null; }
}
function withLocalLinks(html) {
  if (localInstaller('mac')) html = html.replace(/(<!-- install:mac -->)[\s\S]*?(<!-- \/install -->)/, (m, a, b) => a + installHtml(`http://localhost:${PORT}`) + b);
  const label = { win: '⊞ Download for Windows (built on this computer)' };
  for (const kind of Object.keys(label)) {
    const f = localInstaller(kind);
    if (!f) continue;
    html = html.replace(new RegExp(`<!-- link:${kind} -->[\\s\\S]*?<!-- /link -->`),
      () => `<!-- link:${kind} --><a class="btn store" href="/downloads/${encodeURIComponent(f)}" download>${label[kind]}</a><!-- /link -->`);
  }
  return html;
}

http.createServer((req, res) => {
  const headers = siteHeaders();
  const send = (code, type, body, extra) => { res.writeHead(code, Object.assign({ 'Content-Type': type }, headers, extra || {})); res.end(body); };
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(405, 'text/plain', 'Method not allowed');
  let p;
  try { p = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch (e) { return send(400, 'text/plain', 'Bad request'); }
  if (p.endsWith('/')) p += 'index.html';

  // installers built locally (never deployed: Cloudflare Pages can't hold files this big)
  const dl = p.match(/^\/downloads\/([^/]+)$/);
  if (dl) {
    const f = Object.keys(INSTALLERS).map(localInstaller).find(x => x === dl[1]);
    if (!f) return send(404, 'text/plain', 'Not found');
    const file = path.join(LOCAL_DOWNLOADS, f);
    res.writeHead(200, Object.assign({ 'Content-Type': TYPES[path.extname(f)], 'Content-Length': fs.statSync(file).size, 'Content-Disposition': `attachment; filename="${f}"` }, headers));
    console.log(new Date().toLocaleTimeString(), 'download', f);
    return fs.createReadStream(file).pipe(res);
  }

  const file = path.resolve(SITE, '.' + p);
  const base = path.basename(file);
  if (!file.startsWith(SITE + path.sep) || base.startsWith('.') || base.startsWith('_') || base === 'config.json' || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    return send(404, 'text/plain', 'Not found');
  }
  const type = TYPES[path.extname(file)] || 'application/octet-stream';
  const extra = p.startsWith('/updates/') ? { 'Cache-Control': 'no-store' } : {};
  if (p.startsWith('/updates/')) console.log(new Date().toLocaleTimeString(), 'update check:', base);
  if (base === 'index.html') return send(200, type, withLocalLinks(fs.readFileSync(file, 'utf8')), extra);
  if (p === '/install.sh') {                           // offer the installer built here
    const mac = macInstaller();
    return send(200, 'text/plain; charset=utf-8', fillScript(fs.readFileSync(file, 'utf8'), mac ? `http://localhost:${PORT}/downloads/${encodeURIComponent(mac.file)}` : '', mac));
  }
  res.writeHead(200, Object.assign({ 'Content-Type': type }, headers, extra));
  fs.createReadStream(file).pipe(res);
}).listen(PORT, '127.0.0.1', () => {
  let v = 'none yet: run npm run build-bundle';
  try { v = JSON.parse(fs.readFileSync(path.join(SITE, 'updates', 'latest.json'), 'utf8')).version; } catch (e) { /* not built */ }
  console.log(`Party Night site on http://localhost:${PORT}/   (download page)`);
  console.log(`Game updates at  http://localhost:${PORT}/updates/latest.json   (latest: ${v})`);
  const mac = localInstaller('mac'), win = localInstaller('win');
  if (mac || win) console.log(`Offering installers built here: ${[mac, win].filter(Boolean).join(', ')}`);
  console.log('Leave this running. To publish a games update: npm run build-bundle -- --bump');
});
