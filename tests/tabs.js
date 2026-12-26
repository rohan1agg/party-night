// Two TV tabs on one computer: if the one running the games is put to sleep by the browser, the other takes over.
process.env.PORT = process.env.PORT || '3098';
process.env.PORT80 = 'off'; process.env.NICE_NAME = 'off'; process.env.PN_UPDATE_URL = 'off';
const host = require('../server'), assert = require('assert'), http = require('http');
const H = `http://localhost:${process.env.PORT}`, wait = (ms) => new Promise(r => setTimeout(r, ms));
let passed = 0; const ok = (name) => { passed++; console.log('✓ ' + name); };
const open = [];
// a TV tab. how: 'awake' answers the host, 'old' is from games that don't know the question, 'asleep' never answers
function tab(how) {
  const t = { how, role: null, id: null, key: null, asked: 0 }; let buf = '';
  t.post = (body) => fetch(H + '/host', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-PN-Key': t.key }, body: JSON.stringify(Object.assign({ now: Date.now() }, t.how === 'old' ? {} : { id: t.id }, body)) }).then(r => r.json());
  t.req = http.get(H + '/events?tv=1', (r) => r.on('data', (d) => {
    buf += d; let i;
    while ((i = buf.indexOf('\n\n')) >= 0) {
      const m = /^event: (\w+)\ndata: (.*)$/s.exec(buf.slice(0, i)); buf = buf.slice(i + 2); if (!m) continue;
      const data = JSON.parse(m[2]);
      if (m[1] === 'tvkey') t.key = data.k;
      if (m[1] === 'hello') { t.role = data.role; if (data.id) t.id = data.id; if (t.role === 'engine' && t.how !== 'asleep') t.post({ cmd: 'hello' }); }
      if (m[1] === 'awake') { t.asked++; if (t.how === 'awake') t.post({}); }
    }
  }));
  t.req.on('error', () => {}); t.close = async () => { t.req.destroy(); await wait(200); }; open.push(t);
  return wait(300).then(() => t);
}
(async () => {
  await host.ready;
  let a = await tab('awake'), b = await tab('awake');
  assert.equal(a.role, 'engine'); assert.equal(b.role, 'mirror');
  await wait(9000); assert(a.asked >= 3); assert.equal(a.role, 'engine'); assert.equal(b.role, 'mirror');
  ok('a tab that answers keeps running the games');
  a.how = 'asleep'; await wait(9000);
  assert.equal(b.role, 'engine'); assert.equal(a.role, 'mirror');
  const late = await a.post({ views: { tv: { title: 'stale' } } }); assert.equal(late.ok, false); assert.equal(late.moved, true);
  assert.equal((await b.post({})).ok, true);
  assert.equal((await a.post({ id: 'from-before-a-restart' })).moved, false, 'only a tab that was replaced is told to start again');
  ok('a sleeping tab is replaced, and can’t disturb the game when it wakes');
  await a.close(); await b.close();
  a = await tab('asleep'); b = await tab('awake'); assert.equal(b.role, 'mirror'); await wait(9000); assert.equal(b.role, 'engine');
  ok('a tab that never started the games is replaced too');
  await a.close(); await b.close();
  a = await tab('old'); b = await tab('awake'); await wait(9000); assert.equal(a.role, 'engine'); assert.equal(b.role, 'mirror');
  ok('games from before this check are left alone');
  console.log(`\n${passed} checks passed`); process.exit(0);
})().catch((e) => { console.error('✗', e.message); process.exit(1); });
