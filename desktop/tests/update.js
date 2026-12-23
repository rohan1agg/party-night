// Rehearses the "Update and restart" button with a stand-in for Electron: the real boot.js, main.js and
// updater.js, a throwaway install and signing key, and a local update server. Run: npm test
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), http = require('http'), crypto = require('crypto');
const { spawnSync } = require('child_process');
const D = path.resolve(__dirname, '..');
const { BOOT, newer } = require('../updater');

if (process.env.PN_FAKE_RUN) {                         // ---- child: one start of the app, then maybe a click on the buttons
  const handlers = {}, out = { ran: null, relaunch: false };
  const noop = () => {};
  const web = { on: noop, once: (e, f) => { if (process.env.PN_OPENS !== '0') f(); }, setWindowOpenHandler: noop, session: { setPermissionRequestHandler: noop } };
  const ev = {};
  const app = { isPackaged: process.env.PN_NAME !== undefined, getName: () => process.env.PN_NAME, setPath: (k, v) => { out.userData = v; }, requestSingleInstanceLock: () => true, getPath: () => process.env.PN_USERDATA, getVersion: () => '0', on: (e, f) => { (ev[e] = ev[e] || []).push(f); },
    whenReady: () => Promise.resolve(), relaunch: () => { out.relaunch = true; }, quit: noop, exit: () => finish() };
  class BrowserWindow { constructor() { this.webContents = web; (ev['browser-window-created'] || []).forEach(f => f({}, this)); } loadFile(f) { out.ran = f; } loadURL() {} on() {} }
  const electron = { app, BrowserWindow, ipcMain: { handle: (n, f) => { handlers[n] = f; } }, Menu: { buildFromTemplate: noop, setApplicationMenu: noop }, dialog: {}, powerSaveBlocker: { start: noop, stop: noop }, shell: { openExternal: (u) => { out.opened = u; } } };
  const M = require('module'), load = M._load; M._load = function (n, ...a) { return n === 'electron' ? electron : load.call(this, n, ...a); };
  const finish = () => { fs.writeFileSync(process.env.PN_OUT, JSON.stringify(out)); process.exit(0); };
  require(path.join(process.env.PN_FAKE_RUN, 'boot.js'));
  setTimeout(async () => {
    out.info = await handlers.info(); out.url = require(path.join(process.env.PN_FAKE_RUN, 'app', 'shell', 'bundle.js')).UPDATE_URL; out.check = await handlers.checkApp();
    if (process.env.PN_CLICK) { out.click = await handlers.updateApp(); await new Promise(r => setTimeout(r, 600)); }
    finish();
  }, 100);
  return;
}

(async () => {
  const T = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'pn-app-'))), inst = path.join(T, 'install'), data = path.join(T, 'data'), site = path.join(T, 'site', 'updates');
  [inst, data, site].forEach(d => fs.mkdirSync(d, { recursive: true }));
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  for (const f of ['boot.js', 'updater.js', 'main.js', 'preload.js', 'start.html', 'start.js', 'start.css', 'package.json', 'app']) fs.cpSync(path.join(D, f), path.join(inst, f), { recursive: true });
  fs.symlinkSync(path.join(D, 'node_modules'), path.join(inst, 'node_modules'));
  const pubFile = path.join('app', 'shell', 'bundle-signing-key.pub.pem'), pub = publicKey.export({ type: 'spki', format: 'pem' });
  fs.writeFileSync(path.join(inst, pubFile), pub);
  const v0 = require('../package.json').version, bump = (n) => v0.replace(/-v\d+$/, '').replace(/\d+$/, x => Number(x) + n);

  function publish(version, change = {}, index = {}, key = privateKey) {
    const files = {};
    (function add(d, rel) { for (const n of fs.readdirSync(d)) { if (n === 'node_modules' || n === 'boot.js') continue; const f = path.join(d, n), r = rel ? rel + '/' + n : n; if (fs.statSync(f).isDirectory()) add(f, r); else files[r] = fs.readFileSync(f).toString('base64'); } })(inst, '');
    files['package.json'] = Buffer.from(JSON.stringify(Object.assign({}, require('../package.json'), { version }))).toString('base64');
    for (const [k, v] of Object.entries(change)) files[k] = Buffer.from(v).toString('base64');
    const raw = Buffer.from(JSON.stringify({ kind: 'app', version, boot: BOOT, files }));
    fs.writeFileSync(path.join(site, 'app.json'), raw);
    fs.writeFileSync(path.join(site, 'app-latest.json'), JSON.stringify(Object.assign({ version, boot: BOOT, file: 'app.json', sha256: crypto.createHash('sha256').update(raw).digest('hex'), signature: crypto.sign(null, raw, key).toString('base64') }, index)));
  }
  // the server is its own process, because each app start below blocks this one
  const srv = require('child_process').spawn(process.execPath, ['-e', `require('http').createServer((q,r)=>{try{r.end(require('fs').readFileSync(${JSON.stringify(path.join(T, 'site'))}+q.url))}catch(e){r.statusCode=404;r.end()}}).listen(0,'127.0.0.1',function(){console.log(this.address().port)})`]);
  const port = await new Promise(r => srv.stdout.once('data', d => r(String(d).trim())));
  const start = (env = {}) => {
    const o = path.join(T, 'out.json'); fs.rmSync(o, { force: true });
    const r = spawnSync(process.execPath, [__filename], { encoding: 'utf8', timeout: 20000, env: Object.assign({}, process.env, { PN_FAKE_RUN: inst, PN_USERDATA: data, PN_OUT: o, PN_UPDATE_URL: `http://127.0.0.1:${port}/updates/latest.json` }, env) });
    assert(fs.existsSync(o), 'app died: ' + r.stdout + r.stderr); return JSON.parse(fs.readFileSync(o, 'utf8'));
  };
  const ok = (t) => console.log('✓ ' + t);
  let failed = 0;
  try {
    // the environment comes from the name it was installed under
    const envs = JSON.parse(fs.readFileSync(path.join(inst, 'app', 'shell', 'environments.json'), 'utf8')), envFile = path.join(inst, 'app', 'shell', 'environments.json'), plain = (n) => start({ PN_UPDATE_URL: '', PN_DEV: '1', PN_ENV: '', ...(n ? { PN_NAME: n } : {}) });
    fs.writeFileSync(envFile, JSON.stringify(Object.assign({}, envs, { production: { site: 'https://party.example' }, dev: { site: 'http://localhost:9' } })));
    let e = plain('Party Night Dev'); assert.equal(e.info.env, 'dev'); assert.equal(e.url, 'http://localhost:9/updates/latest.json'); assert(!e.userData);
    e = plain('Party Night'); assert.equal(e.info.env, 'production'); assert.equal(e.url, 'https://party.example/updates/latest.json');
    e = plain(); assert.equal(e.info.env, 'dev'); assert(/Party Night Dev$/.test(e.userData)); fs.writeFileSync(envFile, JSON.stringify(Object.assign({}, envs, { production: { site: '' } })));
    e = plain('Party Night'); assert.equal(e.url, ''); assert.equal(e.check.version, null); fs.writeFileSync(envFile, JSON.stringify(envs)); ok('the dev app updates from this computer, the normal app from the real site (or not at all without one)');
    let r = start({ PN_CLICK: '1' }); assert.equal(r.info.app, v0); assert(r.check.offline && r.click.error); ok('no update server: the app opens normally');
    publish(bump(1)); r = start({ PN_CLICK: '1' }); assert.equal(r.check.version, bump(1)); assert(r.click.restarting && r.relaunch); ok('the button downloads the update and restarts');
    r = start(); assert.equal(r.info.app, bump(1)); assert(r.ran.startsWith(data)); assert.equal(r.check.version, null); for (let i = 0; i < 4; i++) assert.equal(start().info.app, bump(1)); ok('the next starts run the new version');
    publish(bump(2), {}, {}, crypto.generateKeyPairSync('ed25519').privateKey); r = start({ PN_CLICK: '1' }); assert(/bad signature/.test(r.click.error)); assert.equal(start().info.app, bump(1)); ok('an update signed by someone else is refused');
    publish(bump(2)); fs.appendFileSync(path.join(site, 'app.json'), ' '); r = start({ PN_CLICK: '1' }); assert(/damaged/.test(r.click.error)); ok('a damaged download is refused');
    publish(bump(2), { '../evil.js': 'x' }); r = start({ PN_CLICK: '1' }); assert(/unsafe path/.test(r.click.error)); ok('an update can’t write outside its folder');
    publish(bump(2), {}, { boot: BOOT + 1 }); r = start({ PN_CLICK: '1' }); assert(r.check.reinstall && r.opened && !r.relaunch); ok('an update that needs a new installer opens the download page');
    publish(bump(3), { 'main.js': 'throw new Error("broken")' }); start({ PN_CLICK: '1' }); r = start(); assert(r.relaunch); r = start(); assert(r.relaunch); r = start(); assert.equal(r.info.app, v0); ok('an update that crashes is dropped after two tries');
    publish(bump(4)); start({ PN_CLICK: '1' }); assert.equal(start().info.app, bump(4)); ok('and a later, fixed one installs');
    for (const v of ['-v2', '-v10']) { publish(bump(4) + v); start({ PN_CLICK: '1' }); r = start(); assert.equal(r.info.app, bump(4) + v); }
    publish(bump(4) + '-v9'); assert.equal(start().check.version, null); assert(newer(bump(5), bump(4) + '-v10') && newer(bump(4) + '-v1', bump(4)) && !newer(bump(4), bump(4) + '-v1')); ok('small updates (-v2, -v10) install in order');
    const f = path.join(data, 'app-update', 'update.json'); fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace('"kind"', '"kinD"')); assert.equal(start().info.app, v0); ok('a stored update that was tampered with isn’t run');
  } catch (e) { failed = 1; console.error('✗', e); }
  srv.kill(); fs.rmSync(T, { recursive: true, force: true }); process.exit(failed);
})();
