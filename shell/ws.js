// A small WebSocket server: text messages only, both ways, over one open line. No extra packages needed.
const crypto = require('crypto');
const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11', PING_MS = 15000, MAX_WAITING = 16e6;

// Browsers let any web page open a WebSocket to any address, and say honestly which page asked. Only our own
// pages may: otherwise a website open on this computer could connect and be taken for the TV.
function sameOrigin(req) {
  const m = /^https?:\/\/([^/]+)$/i.exec(req.headers.origin || '');
  return !!m && !!req.headers.host && m[1].toLowerCase() === req.headers.host.toLowerCase();
}
// → a line {send, close, max, onmessage, onclose}, or null when refused
function accept(req, socket, head) {
  const key = req.headers['sec-websocket-key'];
  if (!sameOrigin(req) || !/^websocket$/i.test(req.headers.upgrade || '') || req.headers['sec-websocket-version'] !== '13' || !/^[A-Za-z0-9+/]{22}==$/.test(key || '')) {
    socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\nContent-Length: 0\r\n\r\n'); return null;
  }
  socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${crypto.createHash('sha1').update(key + GUID).digest('base64')}\r\n\r\n`);
  socket.setNoDelay(true); socket.setTimeout(0);
  let buf = Buffer.alloc(0), text = [], size = 0, inText = false, open = true, alive = true;
  const line = { max: 4096, onmessage: null, onclose: null, send: (t) => frame(1, Buffer.from(t)), close: () => { frame(8, Buffer.alloc(0)); end(); } };
  function frame(op, data) {
    if (!open) return;
    if (socket.writableLength > MAX_WAITING) return end();                       // the other side stopped reading
    const n = data.length, h = n < 126 ? Buffer.from([0x80 | op, n]) : n < 65536 ? Buffer.from([0x80 | op, 126, n >> 8, n & 255]) : Buffer.alloc(10);
    if (n >= 65536) { h[0] = 0x80 | op; h[1] = 127; h.writeBigUInt64BE(BigInt(n), 2); }
    socket.write(Buffer.concat([h, data]));
  }
  function end() { if (!open) return; open = false; clearInterval(timer); socket.destroy(); if (line.onclose) line.onclose(); }
  const timer = setInterval(() => { if (!alive) return end(); alive = false; frame(9, Buffer.alloc(0)); }, PING_MS);
  function read(d) {
    buf = buf.length ? Buffer.concat([buf, d]) : d; alive = true;
    while (open && buf.length >= 2) {
      const fin = buf[0] & 0x80, op = buf[0] & 15; let n = buf[1] & 127, at = 2;
      if ((buf[0] & 0x70) || !(buf[1] & 0x80)) return end();                      // browsers always mask what they send
      if (n === 126) { if (buf.length < 4) return; n = buf.readUInt16BE(2); at = 4; } else if (n === 127) { if (buf.length < 10) return; const big = buf.readBigUInt64BE(2); if (big > 1e9) return end(); n = Number(big); at = 10; }
      if (op >= 8 ? (n > 125 || !fin) : size + n > line.max) return end();
      if (buf.length < at + 4 + n) return;
      const mask = buf.subarray(at, at + 4), body = Buffer.from(buf.subarray(at + 4, at + 4 + n)); for (let i = 0; i < n; i++) body[i] ^= mask[i & 3];
      buf = buf.subarray(at + 4 + n);
      if (op === 8) { frame(8, Buffer.alloc(0)); return end(); }
      if (op === 9) { frame(10, body); continue; }
      if (op === 10) continue;
      if (op === 1 ? inText : op !== 0 || !inText) return end();                  // text only, parts in order
      text.push(body); size += n; inText = !fin;
      if (fin) { const t = Buffer.concat(text).toString('utf8'); text = []; size = 0; if (line.onmessage) line.onmessage(t); }
    }
  }
  socket.on('data', read); socket.on('end', end); socket.on('close', end); socket.on('error', end); if (head && head.length) read(head);
  return line;
}
module.exports = { accept, sameOrigin };
