// The first thing the installed app runs. It picks the newest app code that is signed and works (a
// downloaded update, or the code it was installed with) and hands over to that code's main.js.
const { app } = require('electron');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const U = require('./updater');

// run from the source code (npm start): keep its data apart from the installed app's
if (app.isPackaged === false) app.setPath('userData', path.join(app.getPath('appData'), 'Party Night Dev'));

if (!app.requestSingleInstanceLock()) app.quit();
else {
  const dir = path.join(app.getPath('userData'), 'app-update');
  const log = (t) => console.log('[party night] ' + t);
  let pick = null;
  try {
    const key = crypto.createPublicKey(fs.readFileSync(path.join(__dirname, 'app', 'shell', 'bundle-signing-key.pub.pem')));
    pick = U.choose(dir, require('./package.json').version, key, log);
  } catch (e) { log(`App update skipped: ${e.message}`); }
  if (!pick) require('./main.js');
  else {
    log(`Running app update ${pick.version}`);
    app.on('browser-window-created', (e, w) => w.webContents.once('did-finish-load', () => U.worked(dir)));
    try { require(path.join(pick.dir, 'main.js')); }
    catch (e) { log(`App update ${pick.version} didn't start: ${e.message}`); app.relaunch(); app.exit(1); }   // two failures and it's skipped
  }
}
