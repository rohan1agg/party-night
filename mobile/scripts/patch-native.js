// Adds the settings the host app needs to the generated native projects.
// Run once after `cap add ios` / `cap add android` (npm run add-platforms does it). Safe to re-run.
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');

// ---------- iOS: local network permission + allow the app's web view to load the local game server ----------
const plistPath = path.join(ROOT, 'ios', 'App', 'App', 'Info.plist');
if (fs.existsSync(plistPath)) {
  let plist = fs.readFileSync(plistPath, 'utf8');
  const add = [];
  if (!plist.includes('NSLocalNetworkUsageDescription')) {
    add.push(`\t<key>NSLocalNetworkUsageDescription</key>
\t<string>Party Night uses your local network so friends’ phones can join the game you’re hosting.</string>`);
  }
  if (!plist.includes('NSAppTransportSecurity')) {
    add.push(`\t<key>NSAppTransportSecurity</key>
\t<dict>
\t\t<key>NSAllowsLocalNetworking</key>
\t\t<true/>
\t\t<key>NSAllowsArbitraryLoadsInWebContent</key>
\t\t<true/>
\t</dict>`);
  }
  if (!plist.includes('UIStatusBarStyle')) {
    add.push(`\t<key>UIStatusBarStyle</key>
\t<string>UIStatusBarStyleLightContent</string>`);
  }
  if (add.length) {
    const end = plist.lastIndexOf('</dict>');
    plist = plist.slice(0, end) + add.join('\n') + '\n' + plist.slice(end);
    fs.writeFileSync(plistPath, plist);
    console.log('iOS: added local network permission and local web server access to Info.plist');
  } else console.log('iOS: Info.plist already set up');
} else console.log('iOS project not found (run `npx cap add ios` first) — skipped');

// ---------- Android: allow plain http to the local game server ----------
const manifestPath = path.join(ROOT, 'android', 'app', 'src', 'main', 'AndroidManifest.xml');
if (fs.existsSync(manifestPath)) {
  let m = fs.readFileSync(manifestPath, 'utf8');
  let changed = false;
  if (!m.includes('android:usesCleartextTraffic')) {
    m = m.replace('<application', '<application\n        android:usesCleartextTraffic="true"');
    changed = true;
  }
  for (const perm of ['android.permission.INTERNET', 'android.permission.ACCESS_NETWORK_STATE', 'android.permission.ACCESS_WIFI_STATE']) {
    if (!m.includes(perm)) { m = m.replace('</manifest>', `    <uses-permission android:name="${perm}" />\n</manifest>`); changed = true; }
  }
  if (changed) { fs.writeFileSync(manifestPath, m); console.log('Android: allowed local http and network permissions'); }
  else console.log('Android: manifest already set up');
} else console.log('Android project not found (run `npx cap add android` first) — skipped');
