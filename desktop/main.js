// Party Night desktop app: a thin wrapper around the host (shell). Click "Host a party", the shell starts,
// and this window becomes the TV screen, which runs the games bundle. Nothing to install but the app.
const { app, BrowserWindow, ipcMain, Menu, dialog, powerSaveBlocker, shell } = require('electron');
const path = require('path');
const net = require('net');
const fs = require('fs');
const { execFile } = require('child_process');

if (!app.requestSingleInstanceLock()) app.quit();

let win = null, host = null, tvUrl = null, awake = null;

// Downloaded games and app updates live in the app's data folder. (Set before the shell is loaded: it reads this once.)
// The name it was installed under decides where updates come from, so an update can't move an app to the other one.
process.env.PN_ENV = app.isPackaged && app.getName() !== 'Party Night Dev' ? 'production' : 'dev';
process.env.PN_DATA_DIR = path.join(app.getPath('userData'), 'data');
const Games = require(path.join(__dirname, 'app', 'shell', 'bundle.js'));
const Updater = require('./updater');
const VERSION = require('./package.json').version;     // of this code, which may be newer than the installed app
const UPDATE_DIR = path.join(app.getPath('userData'), 'app-update');

// ---------- "Update" button: newer app code, straight from inside the app ----------
let found = null;
async function checkApp() {
  if (!Games.UPDATE_URL) return { version: null };
  found = await Updater.check(Games.UPDATE_URL, VERSION);
  return found ? { version: found.version, reinstall: found.reinstall } : { version: null };
}
async function updateApp() {
  if (host) return { error: 'End the party first, then update.' };
  if (!found) return { error: 'No update found.' };
  if (found.reinstall) { shell.openExternal(new URL('/', Games.UPDATE_URL).toString()); return {}; }
  try {
    const key = require('crypto').createPublicKey(fs.readFileSync(path.join(__dirname, 'app', 'shell', 'bundle-signing-key.pub.pem')));
    await Updater.download(Games.UPDATE_URL, found, UPDATE_DIR, key);
  } catch (e) { return { error: 'Couldn’t update: ' + e.message + '. The app still works as it is.' }; }
  setTimeout(() => { app.relaunch(); app.quit(); }, 400);
  return { restarting: true };
}

// The first free port from 3000 up (another copy of a server, or some other app, may be using 3000).
function freePort(from) {
  return new Promise((resolve) => {
    const s = net.createServer();
    s.once('error', () => resolve(freePort(from + 1)));
    s.listen(from, '0.0.0.0', () => s.close(() => resolve(from)));
  });
}

async function startHost() {
  if (host) return {};
  try {
    process.env.PORT = String(await freePort(3000));
    process.env.ADDRESS = 'name-only';                                      // QR and links always use partynight.local
    host = require(path.join(__dirname, 'app', 'server.js'));
    await host.ready;
    tvUrl = host.tvUrl();
    awake = powerSaveBlocker.start('prevent-display-sleep');               // the TV shouldn't dim mid-game
    win.loadURL(tvUrl);
    buildMenu();
    return {};
  } catch (e) {
    host = null;
    return { error: 'Couldn’t start the party: ' + e.message };
  }
}

function mayUse(permission, url) {
  try { return permission === 'clipboard-read' && !!tvUrl && new URL(url).origin === new URL(tvUrl).origin; } catch (e) { return false; }
}

function createWindow() {
  win = new BrowserWindow({
    width: 1280, height: 800, minWidth: 720, minHeight: 520, backgroundColor: '#0a0a0b', title: 'Party Night',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  win.loadFile(path.join(__dirname, 'start.html'));
  // Stay on our own pages. Anything else (a link in a page) opens in the normal browser.
  win.webContents.on('will-navigate', (e, url) => {
    if (url.startsWith('file:') || (tvUrl && new URL(url).origin === new URL(tvUrl).origin)) return;
    e.preventDefault(); if (/^https:\/\//.test(url)) shell.openExternal(url);
  });
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  // No camera, mic, location… Only our own TV page may read the clipboard, for its "Paste from clipboard" button.
  win.webContents.session.setPermissionRequestHandler((wc, permission, cb, d) => cb(mayUse(permission, d && d.requestingUrl)));
  // Closing the window ends the party: check first.
  win.on('close', (e) => {
    if (!host) return;
    const choice = dialog.showMessageBoxSync(win, { type: 'question', buttons: ['End the party', 'Keep playing'], defaultId: 1, cancelId: 1,
      message: 'End the party?', detail: 'The games run in this window. Closing it stops the game for everyone.' });
    if (choice === 1) e.preventDefault();
  });
  win.on('closed', () => { win = null; });
}

function buildMenu() {
  const isMac = process.platform === 'darwin';
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    ...(isMac ? [{ role: 'appMenu' }] : []),
    { label: 'Party', submenu: [
      { label: 'Show TV screen', accelerator: 'CmdOrCtrl+T', enabled: !!host, click: () => win && win.loadURL(tvUrl) },
      { label: 'Copy join link', enabled: !!host, click: () => require('electron').clipboard.writeText(host.joinUrl()) },
      { type: 'separator' },
      { label: 'End the party', accelerator: 'CmdOrCtrl+Q', click: () => app.quit() },
    ] },
    { role: 'viewMenu', submenu: [{ role: 'togglefullscreen' }, { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { type: 'separator' }, { role: 'reload' }] },
    { role: 'windowMenu' },
  ]));
}

ipcMain.handle('host', () => startHost());
// "Cast to TV": open the system's own screen-casting settings (fixed addresses, nothing from the page)
ipcMain.handle('cast', () => {
  if (process.platform === 'darwin') return shell.openExternal('x-apple.systempreferences:com.apple.Displays-Settings.extension');
  if (process.platform === 'win32') return shell.openExternal('ms-settings-connectabledevices:devicediscovery');
});
// "Chromecast": open this party's TV page in Google Chrome, which can cast a tab. That tab is on this
// computer, so it becomes a second TV screen by itself. Only our own fixed address is ever opened.
function chromePath() {
  if (process.platform === 'darwin') return fs.existsSync('/Applications/Google Chrome.app') ? 'mac' : null;
  if (process.platform === 'win32') {
    const roots = [process.env.PROGRAMFILES, process.env['PROGRAMFILES(X86)'], process.env.LOCALAPPDATA].filter(Boolean);
    return roots.map(r => path.join(r, 'Google', 'Chrome', 'Application', 'chrome.exe')).find(p => fs.existsSync(p)) || null;
  }
  return ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium'].find(p => fs.existsSync(p)) || null;
}
ipcMain.handle('castChrome', () => new Promise((resolve) => {
  if (!host || !tvUrl) return resolve({ error: 'Start the party first' });
  const url = tvUrl.replace(/\/tv.*$/, '/tv') + '?cast=1';
  const chrome = chromePath();
  if (!chrome) return resolve({ error: 'Google Chrome isn’t installed. Install it from google.com/chrome, or use AirPlay / Windows Cast instead.' });
  const done = (err) => resolve(err ? { error: 'Couldn’t open Chrome: ' + err.message } : {});
  if (chrome === 'mac') execFile('open', ['-a', 'Google Chrome', url], done);
  else execFile(chrome, ['--new-window', url], done);
}));
ipcMain.handle('info', () => {
  let games = '?';
  try { games = Games.load(() => {}).version; } catch (e) { /* not prepared */ }
  return { app: VERSION, games, env: Games.ENV };
});
ipcMain.handle('checkApp', () => checkApp().catch(() => ({ offline: true })));
ipcMain.handle('updateApp', () => updateApp());

app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.whenReady().then(() => { buildMenu(); createWindow(); });
app.on('window-all-closed', () => app.quit());
app.on('before-quit', () => { if (awake !== null) powerSaveBlocker.stop(awake); if (host && host.stop) host.stop(); });
