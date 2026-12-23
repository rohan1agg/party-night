// The Mac install command on the download page, and the details filled into site/install.sh.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const DIST = path.join(__dirname, '..', 'desktop', 'dist');

// the installer built on this computer: { file, sha, arch } (arch is empty when it runs on every Mac)
let cache = null;
function macInstaller() {
  let file;
  try { file = fs.readdirSync(DIST).find(f => /^Party-Night-mac.*\.dmg$/.test(f)); } catch (e) { /* not built */ }
  if (!file) return null;
  const full = path.join(DIST, file), st = fs.statSync(full), key = `${file}:${st.size}:${st.mtimeMs}`;
  if (!cache || cache.key !== key) cache = { key, file, arch: file.includes('apple-silicon') ? 'arm64' : '', sha: crypto.createHash('sha256').update(fs.readFileSync(full)).digest('hex') };
  return cache;
}
const installHtml = (site) => !site ? '<p class="cmd soon">Coming soon</p>'
  : `<p class="cmd"><code>curl -fsSL ${site}/install.sh | sh</code></p>
          <p class="note">Open <b>Terminal</b>, paste this and press Return. It downloads the app, checks it and puts it in Applications. <a href="/install.sh">See what it does</a>.</p>`;
function fillScript(text, url, mac) {
  if (url && !/^https?:\/\/[A-Za-z0-9.:/_%-]+$/.test(url)) throw new Error('unexpected characters in the Mac download address');
  return text.replace(/^PN_URL='.*'$/m, `PN_URL='${url}'`).replace(/^PN_SHA='.*'$/m, `PN_SHA='${mac ? mac.sha : ''}'`).replace(/^PN_ARCH='.*'$/m, `PN_ARCH='${mac ? mac.arch : ''}'`);
}
module.exports = { macInstaller, installHtml, fillScript };
