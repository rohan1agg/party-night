// Checks the host's safety rules against a real server: security headers, no file access outside the
// pages, no acting as the TV without its key, pairing lockout, and player text cleaned of hidden characters.
process.env.PORT = process.env.PORT || '3099';
process.env.PORT80 = 'off'; process.env.NICE_NAME = 'off'; process.env.PN_UPDATE_URL = 'off';
const host = require('../server');
const assert = require('assert');
const H = `http://localhost:${process.env.PORT}`;
const post = (p, body, headers) => fetch(H + p, { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, headers || {}), body: JSON.stringify(body) }).then(r => r.json());
const key = (c) => c.repeat(32);
let passed = 0;
const ok = (name) => { passed++; console.log('✓ ' + name); };

// read the SSE stream until an event shows up (plain http, so a custom Host header is really sent)
function events(q, headers, until) {
  return new Promise((resolve, reject) => {
    let text = '';
    const req = require('http').get(H + '/events?' + q, { headers }, (r) => {
      if (r.statusCode !== 200) { r.resume(); resolve({ status: r.statusCode, text: '' }); return; }
      const done = () => { clearTimeout(t); req.destroy(); resolve({ status: 200, text }); };
      const t = setTimeout(done, 1500);
      r.on('data', (d) => { text += d; if (until && until(text)) done(); });
    });
    req.on('error', (e) => { if (!/socket hang up|aborted/.test(e.message)) reject(e); });
  });
}

(async () => {
  await host.ready;
  const page = await fetch(H + '/');
  assert.match(page.headers.get('content-security-policy'), /script-src 'self'/);
  assert.match(page.headers.get('content-security-policy'), /frame-ancestors 'none'/);
  assert.equal(page.headers.get('x-content-type-options'), 'nosniff');
  ok('pages carry a strict Content Security Policy and safety headers');

  for (const p of ['/../shell/server.js', '/..%2f..%2fshell%2fserver.js', '/..%2fengine.js', '/.hidden']) {
    assert.equal((await fetch(H + p)).status, 404, p);
  }
  ok('no files outside the pages folder can be read');

  assert.equal((await events('k=not-a-key', {})).status, 400);
  assert.equal((await post('/api', { k: 'tv', type: 'start' })).error, 'Reload the page and try again');
  ok('requests without a valid secret key are refused, and "tv" is not a key');

  const rebound = await events('tv=1', { Host: 'evil.example' }, t => t.includes('"view"'));
  assert(!rebound.text.includes('tvkey') && rebound.text.includes('Pair this screen'));
  ok('a page reaching the host under another name must pair before acting as the TV');

  // a stand-in TV window: runs the real engine in Node and relays like tv.html does
  const { createEngine } = require('../bundle/engine');
  let TV = null, engine = null, lastViews = {};
  const engineReady = new Promise((resolve) => {
    require('http').get(H + '/events?tv=1', (r) => {
      let buf = '';
      r.on('data', (d) => {
        buf += d; let i;
        while ((i = buf.indexOf('\n\n')) >= 0) {
          const block = buf.slice(0, i); buf = buf.slice(i + 2);
          const ev = (block.match(/^event: (.*)$/m) || [])[1], data = (block.match(/^data: (.*)$/m) || [])[1];
          if (!ev) continue;
          const d2 = JSON.parse(data);
          if (ev === 'tvkey') TV = d2.k;
          if (ev === 'hello') {
            engine = createEngine({ random: Math.random, log: () => {}, sessionChanged: () => {}, toggleAddress: () => {}, lobbyInfo: () => d2.info });
            engine.setOnline(d2.online); resolve();
          }
          if (ev === 'arrive') engine.opened(d2.who, d2.s);
          if (ev === 'online') engine.setOnline(d2);
          if (ev === 'action') {
            const err = engine.handle(d2.who, d2.msg) || null;
            lastViews = { tv: engine.viewFor('tv') };
            post('/host', { views: lastViews, replies: { [d2.id]: err }, session: engine.session(), now: Date.now() }, { 'X-PN-Key': TV });
          }
        }
      });
    });
  });
  await engineReady;
  assert.match(TV, /^[0-9a-f]{32}$/);
  ok('the TV opened on the host computer gets its key and runs the engine');

  assert.equal((await post('/host', { views: { p1: { title: 'fake' } } })).ok, false);
  assert.equal((await post('/host', { views: {} }, { 'X-PN-Key': key('a') })).ok, false);
  ok('only the TV can send screens to phones');

  // another screen (reached under another name) shows a code; only the host's TV can let it in
  let remoteText = '';
  const remote = await new Promise((resolve) => {
    const r = require('http').get(H + '/events?tv=1', { headers: { Host: 'tv.example' } }, (res) => {
      res.on('data', (d) => { remoteText += d; if (/Pair this screen/.test(remoteText)) resolve(r); });
    });
  });
  const shown = remoteText.match(/"text":"(\d) (\d) (\d) (\d)"/).slice(1).join('');
  assert(!remoteText.includes('tvkey'));
  assert.equal((await post('/pair', { code: shown })).ok, false, 'pairing without the TV key');
  assert.equal((await post('/pair', { code: shown }, { 'X-PN-Key': key('a') })).ok, false, 'pairing with a phone key');
  assert.equal((await post('/api', { type: 'pairTv', values: { code: shown } })).ok, false, 'the old phone-typed pairing is gone');
  assert.equal((await post('/pair', { code: shown === '0000' ? '0001' : '0000' }, { 'X-PN-Key': TV })).ok, false, 'a code no screen shows');
  assert.equal((await post('/pair', { code: shown }, { 'X-PN-Key': TV })).ok, true);
  await new Promise(r => setTimeout(r, 200));
  assert(remoteText.includes('event: tvkey'), 'the approved screen gets the TV key');
  remote.destroy();
  ok('another screen only becomes a TV when the host types the code it shows');

  require('http').get(H + '/events?k=' + key('a'), (r) => r.resume()); // a phone that stays connected
  await new Promise(r => setTimeout(r, 300));
  const code = engine.session();
  const ec = await post('/api', { k: key('a'), type: 'enterCode', values: { code } }); assert.equal(ec.ok, true, 'enterCode: ' + ec.error);
  const jn = await post('/api', { k: key('a'), type: 'join', values: { name: 'Ev\u202eil\u200b<b>' } });
  assert.equal(jn.ok, true, 'join: ' + jn.error);
  const tvView = JSON.stringify(lastViews.tv);
  assert(tvView.includes('"Evil<b>"'), 'name reaches the engine without hidden characters, as plain text');
  assert(!tvView.includes(key('a')), 'a phone\'s secret key never reaches the engine or a view');
  assert(/"p[0-9a-f]{10}"/.test(JSON.stringify(engine.snapshot().players.map(p => p.id))), 'the engine only sees public ids');
  ok('player text is cleaned of hidden characters; the engine sees public ids, never secret keys');

  const notVip = await post('/api', { k: key('b'), type: 'start' });
  assert.equal(notVip.error, 'Only the VIP starts the game');
  ok('a phone that hasn’t joined can’t start or control the game');

  console.log(`\n${passed} checks passed`);
  process.exit(0);
})().catch((e) => { console.error('✗', e.message); process.exit(1); });
