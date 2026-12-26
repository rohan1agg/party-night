// The lines between phones, the host and the TV window: WebSockets, the introductions for direct links, and safety.
process.env.PORT = process.env.PORT || '3097'; process.env.PORT80 = 'off'; process.env.NICE_NAME = 'off'; process.env.PN_UPDATE_URL = 'off';
const host = require('../server'), Meet = require('../shell/meet'), assert = require('assert'), net = require('net'), fs = require('fs'), path = require('path'), vm = require('vm');
const PORT = Number(process.env.PORT), wait = (ms) => new Promise(r => setTimeout(r, ms)), key = (c) => c.repeat(32);
let passed = 0; const ok = (name) => { passed++; console.log('✓ ' + name); };
// a browser's end of a WebSocket, by hand, so broken messages can be sent too
function frame(text, { op = 1, fin = true, mask = true } = {}) {
  const b = Buffer.from(text), n = b.length, h = n < 126 ? Buffer.from([0, n]) : n < 65536 ? Buffer.from([0, 126, n >> 8, n & 255]) : Buffer.concat([Buffer.from([0, 127, 0, 0, 0, 0]), Buffer.from([n >>> 24, (n >> 16) & 255, (n >> 8) & 255, n & 255])]);
  h[0] = (fin ? 0x80 : 0) | op; if (!mask) return Buffer.concat([h, b]);
  h[1] |= 0x80; const m = Buffer.from([1, 2, 3, 4]); return Buffer.concat([h, m, b.map((x, i) => x ^ m[i & 3])]);
}
function line(o = {}) {
  const l = { got: [], closed: false, status: '' }, s = net.connect(PORT, '127.0.0.1'); let buf = Buffer.alloc(0), up = false;
  const H = o.host || `localhost:${PORT}`, origin = o.origin === undefined ? `http://${H}` : o.origin;
  s.write(`GET ${o.path || '/ws'} HTTP/1.1\r\nHost: ${H}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Version: 13\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\n${origin ? `Origin: ${origin}\r\n` : ''}\r\n`);
  s.on('data', (d) => {
    buf = Buffer.concat([buf, d]);
    if (!up) { const i = buf.indexOf('\r\n\r\n'); if (i < 0) return; l.head = buf.subarray(0, i).toString(); l.status = l.head.slice(9, 12); up = true; buf = buf.subarray(i + 4); }
    while (buf.length >= 2 && l.status === '101') { let n = buf[1], at = 2; if (n === 126) { n = buf.readUInt16BE(2); at = 4; } else if (n === 127) { n = Number(buf.readBigUInt64BE(2)); at = 10; } if (buf.length < at + n) return; const op = buf[0] & 15, t = buf.subarray(at, at + n).toString(); buf = buf.subarray(at + n); if (op === 1) l.got.push(JSON.parse(t)); }
  });
  s.on('close', () => { l.closed = true; }); s.on('error', () => { l.closed = true; });
  l.raw = (b) => s.write(b); l.send = (m) => s.write(frame(JSON.stringify(m))); l.end = () => s.destroy();
  l.last = (e) => l.got.filter(m => m.e === e).map(m => m.d).pop();
  return wait(120).then(() => l);
}
const sdp = (...c) => ['v=0', 'o=- 1 2 IN IP4 127.0.0.1', 's=-', 't=0 0', 'm=application 9 UDP/DTLS/SCTP webrtc-datachannel', 'c=IN IP4 0.0.0.0', ...c.map((x, i) => `a=candidate:${i + 1} 1 udp 2113937151 ${x}`), 'a=mid:0', ''].join('\r\n');

(async () => {
  await host.ready;
  // --- who may connect
  for (const o of [{ origin: 'https://evil.example' }, { origin: '' }, { origin: 'null' }, { origin: 'http://localhost:9' }]) { const l = await line(o); assert.equal(l.status, '403', JSON.stringify(o)); assert(l.closed); }
  assert.equal((await line({ path: '/other' })).status, '404');
  const far = await line({ host: 'evil.example' }); far.send({ e: 'hi', tv: true }); await wait(100);      // a page using DNS tricks under its own name
  assert(!far.last('tvkey')); assert(/Pair this screen/.test(JSON.stringify(far.got))); far.end();
  const bad = await line(); assert(/s3pPLMBiTxaQ9kYGzzhZRbK\+xOo=/.test(bad.head), 'the handshake from the standard'); bad.send({ e: 'hi', k: 'nope' }); await wait(80); assert(bad.closed);
  ok('other websites can’t connect, and nobody gets in without a proper key');

  // --- broken messages
  for (const b of [frame('{}', { mask: false }), frame('not json'), frame('x', { op: 2 }), frame('x', { op: 0 }), frame('x'.repeat(5000)), Buffer.from([0xf1, 0x80, 0, 0, 0, 0])]) { const l = await line(); l.raw(b); await wait(60); assert(l.closed); }
  ok('broken, oversized and unmasked messages hang up');

  // --- a phone and a TV window
  const tv = await line(); tv.send({ e: 'hi', tv: true, rtc: true }); await wait(80);
  assert.equal(tv.last('hello').role, 'engine'); const tvId = tv.last('hello').id; tv.send({ e: 'host', d: { cmd: 'hello' } });
  const a = await line(), page = 'ab'.repeat(8), hi = JSON.stringify({ e: 'hi', k: key('a'), s: 'ABCD', page, rtc: true });
  a.raw(frame(hi.slice(0, 20), { fin: false })); a.raw(frame('', { op: 9 })); a.raw(frame(hi.slice(20), { op: 0 })); await wait(80);   // in two parts, with a ping between
  const who = tv.last('arrive').who; assert(/^p[0-9a-f]{10}$/.test(who)); assert.equal(tv.last('arrive').s, 'ABCD'); assert.deepEqual(tv.last('online'), [who]);
  assert(!JSON.stringify(tv.got).includes(key('a')), 'the TV window never sees a phone’s key');
  const big = '🎲'.repeat(40000); tv.send({ e: 'host', d: { views: { [who]: { title: big } }, q: ['0123abcd', 7] } }); await wait(150);
  assert.equal(a.last('view').view.title, big); assert.deepEqual(a.last('view').q, ['0123abcd', 7]);
  ok('screens reach the phone whole, with their number');

  a.send({ e: 'act', n: 3, msg: { type: 'join', k: 'x', values: { name: 'Ev\u202eil' } } }); await wait(80);
  const act = tv.last('action'); assert.equal(act.who, who); assert.equal(act.once, page + ':3'); assert.equal(act.msg.values.name, 'Evil'); assert(!('k' in act.msg));
  tv.send({ e: 'host', d: { replies: { [act.id]: 'Nope' } } }); await wait(80); assert.deepEqual(a.last('ans'), { n: 3, ok: false, error: 'Nope' });
  a.send({ e: 'host', d: { views: { [who]: { title: 'mine' } } } }); await wait(80); assert.equal(a.last('view').view.title, big, 'a phone can’t send screens');
  ok('taps are cleaned, numbered and answered; a phone can’t act as the TV');

  // --- an action game's sticks: passed on as they are, never answered, and not too many
  const sent = a.got.length; a.send({ e: 'in', d: 'ab,1,100,0,0,0,0,0,0,5' }); a.send({ e: 'in', d: 'x'.repeat(121) }); a.send({ e: 'in', d: { a: 1 } }); await wait(80);
  assert.deepEqual(tv.got.filter(m => m.e === 'in').map(m => m.d), [{ who, d: 'ab,1,100,0,0,0,0,0,0,5' }]); for (let i = 0; i < 300; i++) a.send({ e: 'in', d: 'ab,2' }); await wait(200);
  assert(tv.got.filter(m => m.e === 'in').length <= 165); assert.equal(a.got.length, sent); assert(!a.closed);
  ok('an action game’s sticks go through quickly, and can’t flood the TV');

  // --- introductions
  assert.deepEqual(a.last('meet'), { tv: tvId });
  const hidden = '1f0e-22.local 50001 typ host', out = ['8.8.8.8 50002 typ host', '203.0.113.9 50003 typ srflx raddr 0.0.0.0 rport 0', '203.0.113.9 50004 typ relay'];
  a.send({ e: 'rtc', tv: tvId, sdp: sdp(hidden, ...out) }); await wait(80);
  const r = tv.last('rtc'); assert.equal(r.who, who); assert.equal(r.page, page); assert(r.sdp.includes('1f0e-22.local')); assert(!/8\.8\.8\.8|203\.0\.113/.test(r.sdp));
  tv.send({ e: 'rtc', line: r.line, sdp: sdp(hidden) }); await wait(80); assert.equal(a.last('rtc').tv, tvId);
  const n = tv.got.length; a.send({ e: 'rtc', tv: 'someone-else', sdp: sdp(hidden) }); a.send({ e: 'rtc', tv: tvId, sdp: 'hello there' }); a.send({ e: 'rtc', tv: tvId, sdp: sdp(hidden).replace('m=application', 'm=audio') }); await wait(80); assert.equal(tv.got.length, n);
  const made = Meet.local(sdp(hidden, ...out), '::ffff:192.168.1.23'); assert(/a=candidate:19 1 udp \d+ 192\.168\.1\.23 50001 typ host/.test(made)); assert.equal((made.match(/^a=candidate/gm) || []).length, 2); assert(!/8\.8\.8\.8/.test(Meet.local(sdp(hidden), '8.8.8.8')));
  ok('introductions stay on this network, and carry only a data link');

  // --- the older way, next to the new one
  const old = await fetch(`http://localhost:${PORT}/api`, { method: 'POST', body: JSON.stringify({ k: key('b'), type: 'x' }), signal: AbortSignal.timeout(300) }).catch(() => null); assert(!old); assert.equal(tv.last('action').msg.type, 'x');
  tv.end(); await wait(100); a.send({ e: 'act', n: 4, msg: { type: 'x' } }); await wait(80); assert.equal(a.last('ans').lost, true); assert(/Waiting/.test(a.last('view').view.title)); assert.equal(a.last('view').q, undefined);
  ok('games from before this still get their taps, and phones hear it when the TV closes');

  // --- cutting long messages into pieces
  const box = { window: {} }; vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../bundle/public/link.js'), 'utf8'), box); const L = box.window.PNLink;
  for (const text of ['x', 'a'.repeat(15999) + '🎲' + 'b'.repeat(40000), '🎲'.repeat(20000)]) { const read = L.reader(4e6), p = L.parts(JSON.stringify({ t: 'v', text })); let m; p.forEach((x, i) => { assert(Buffer.from(x).toString() === x, 'no emoji cut in half'); m = read(x); assert.equal(m === undefined, i < p.length - 1); }); assert.equal(m.text, text); }
  assert.equal(L.reader(100)('+' + 'x'.repeat(200)), null); assert.equal(L.reader(100)('.[1]'), null); assert.equal(L.reader(100)('{}'), null);
  ok('long messages survive being cut up, broken ones hang up');
  // --- an action game's sticks never queue up behind a slow connection
  let up = 0, gone = []; const ch = (label) => ({ label, readyState: 'open', bufferedAmount: 0, send(x) { gone.push(x); }, close() {} }); let made2 = [];
  box.RTCPeerConnection = function () { Object.assign(this, { iceGatheringState: 'complete', localDescription: { sdp: 'x' }, createDataChannel: (n) => { const c = ch(n); made2.push(c); return c; }, createOffer: async () => ({}), setLocalDescription: async () => {}, close() {} }); }; Object.assign(box, { setTimeout, clearTimeout });
  const l = await L.call({ free() { up++; }, message() {}, close() {} }), q = made2.find(c => c.label === 'fast'); assert.equal(l.fast('a'), true); q.bufferedAmount = 400; assert.equal(l.fast('b'), null); assert.deepEqual(gone, ['a']); q.bufferedAmount = 0; q.onbufferedamountlow(); q.onbufferedamountlow(); assert.equal(up, 1, 'asks for the newest once'); assert.equal(l.fast('c'), true); q.readyState = 'closed'; assert.equal(l.fast('d'), false); l.close();
  ok('the sticks never queue up behind a slow connection');
  console.log(`\n${passed} checks passed`); process.exit(0);
})().catch((e) => { console.error('✗', e.stack.split('\n').slice(0, 4).join('\n')); process.exit(1); });
