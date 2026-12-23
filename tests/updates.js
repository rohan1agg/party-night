// The real host against a real update server: a new games version is used on this very start, content packs
// arrive on their own, and tampered files are refused. Needs the signing key, so only maintainers can run it.
const fs = require('fs'), path = require('path'), os = require('os'), http = require('http'), crypto = require('crypto'), assert = require('assert'), { spawn } = require('child_process');
const ROOT = path.join(__dirname, '..'), KEYF = process.env.PN_SIGNING_KEY || path.join(ROOT, '.signing', 'bundle-signing-key.pem');
if (!fs.existsSync(KEYF)) { console.log('– update checks skipped (no signing key here)'); process.exit(0); }
const key = crypto.createPrivateKey(fs.readFileSync(KEYF)), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pn-upd-'));
const files = {}; let delay = 0;
const signed = (raw, extra) => Object.assign({ sha256: crypto.createHash('sha256').update(raw).digest('hex'), signature: crypto.sign(null, raw, key).toString('base64') }, extra);
function games(v) {
  const f = {}, src = path.join(ROOT, 'bundle');
  (function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { if (e.name.startsWith('.')) continue; const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (e.name !== 'manifest.json') f[path.relative(src, p).split(path.sep).join('/')] = fs.readFileSync(p).toString('base64'); } })(src);
  const m = JSON.parse(fs.readFileSync(path.join(src, 'manifest.json'))); m.version = v;
  const raw = Buffer.from(JSON.stringify({ manifest: m, files: f })); files['g.json'] = raw; files['latest.json'] = JSON.stringify(signed(raw, { version: v, api: m.api, file: 'g.json' }));
}
function packs(v, tamper) {
  const raw = Buffer.from(JSON.stringify({ kind: 'packs', version: v, packs: { potato: require('../bundle/packs/potato'), sike: require('../bundle/packs/sike'), words: require('../bundle/packs/words') } }));
  files['packs-latest.json'] = JSON.stringify(signed(raw, { version: v, file: 'p.json' })); files['p.json'] = tamper ? Buffer.concat([raw, Buffer.from(' ')]) : raw;
}
const srv = http.createServer((q, r) => setTimeout(() => { const f = files[q.url.split('/').pop()]; r.writeHead(f ? 200 : 404); r.end(f || ''); }, delay));
let port = 3110, upPort = 0;
function host(dir) {
  const c = spawn(process.execPath, [path.join(ROOT, 'server.js')], { env: Object.assign({}, process.env, { PORT: String(++port), PORT80: 'off', NICE_NAME: 'off', PN_DATA_DIR: path.join(tmp, dir), PN_UPDATE_URL: `http://127.0.0.1:${upPort}/updates/latest.json` }) });
  let out = ''; c.stdout.on('data', d => { out += d; }); c.stderr.on('data', d => { out += d; }); const t0 = Date.now();
  return new Promise((res, rej) => { const i = setInterval(() => { if (/is running/.test(out)) { clearInterval(i); res({ ms: Date.now() - t0, port, out: () => out, stop: () => c.kill() }); } if (Date.now() - t0 > 15000) { clearInterval(i); c.kill(); rej(new Error('did not start: ' + out)); } }, 50); });
}
// open the TV, ask for packs, and return the first pack event
const tvPacks = (h, ms) => new Promise((res) => { let k = null, buf = '', got = null; const q = http.get(`http://localhost:${h.port}/events?tv=1`, r => r.on('data', d => { buf += d; const m = buf.match(/event: tvkey\ndata: (.*)\n\n/); if (m && !k) { k = JSON.parse(m[1]).k; fetch(`http://localhost:${h.port}/host`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-pn-key': k }, body: JSON.stringify({ cmd: 'packs' }) }); } const p = buf.match(/event: packs\ndata: (.*)\n\n/); if (p) got = JSON.parse(p[1]); })); q.on('error', () => {}); setTimeout(() => { q.destroy(); res(got); }, ms); });
(async () => {
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); let h; upPort = srv.address().port;
  games('99.0.0'); packs(50);
  h = await host('a'); assert.match(h.out(), /games 99\.0\.0, downloaded update/); console.log(`✓ a new games version is used on the same start (${h.ms} ms)`);
  const p = await tvPacks(h, 1500); h.stop(); assert.equal(p && p.version, 50); console.log('✓ new content packs reach the TV');
  for (const v of ['99.0.0-v2', '99.0.0-v10']) { games(v); h = await host('a'); h.stop(); assert(h.out().includes(`games ${v}, downloaded update`), h.out()); }
  games('99.0.0-v9'); h = await host('a'); h.stop(); assert(h.out().includes('games 99.0.0-v10'), 'v9 is older than v10'); console.log('✓ small updates (-v2, -v10) are picked up in order, and never go backwards');
  packs(51, true); h = await host('b'); const bad = await tvPacks(h, 1200); h.stop(); assert.equal(bad, null); assert.match(h.out(), /checksum mismatch/); console.log('✓ tampered content packs are refused');
  delay = 9000; h = await host('c'); h.stop(); assert(h.ms > 5500 && h.ms < 8500, h.ms); console.log(`✓ a very slow connection can’t hold up the start (${h.ms} ms)`);
  delay = 0; srv.close(); srv.closeAllConnections(); h = await host('d'); const none = await tvPacks(h, 500); h.stop(); assert(h.ms < 4000); assert.equal(none, null); console.log(`✓ starts normally with no update server (${h.ms} ms)`);
  h = await host('a'); assert.match(h.out(), /99\.0\.0-v10/); const kept = await tvPacks(h, 500); h.stop(); assert.equal(kept.version, 50); console.log('✓ downloaded games and packs keep working offline');
  const E = require('../bundle/packs/index'); assert(E.setBuiltin(p) && E.version() === 50); assert(!E.setBuiltin(p)); assert(!E.setBuiltin({ version: 60, packs: { potato: [] } })); assert.equal(E.version(), 50); console.log('✓ broken or older packs never replace good ones');
  fs.rmSync(tmp, { recursive: true, force: true }); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
