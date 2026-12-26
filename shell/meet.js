// Introducing a phone to the TV window for a direct (WebRTC) link: the connection details each side writes are
// passed on once, kept to this network. After that the two talk straight to each other.
const PRIVATE = /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|f[cd][0-9a-f]{2}:|fe80:)/i;
const v4 = (a) => { const m = /^(?:::ffff:)?(\d+\.\d+\.\d+\.\d+)$/i.exec(a || ''); return m ? m[1] : null; };

// one data link and nothing else: no camera, no microphone
function dataOnly(sdp) {
  if (typeof sdp !== 'string' || sdp.length > 8000 || !/^v=0\r?\n/.test(sdp) || /[^\x20-\x7e\r\n]/.test(sdp)) return false;
  const m = sdp.match(/^m=.*$/gm); return !!m && m.length === 1 && /^m=application /.test(m[0]);
}
// Keep only addresses on this network. Browsers hide their own address behind a random ".local" name that some
// Wi-Fi networks can't look up, but we know the real one from the connection we already have: offer that as well.
function local(sdp, address) {
  const ip = v4(address), out = [];
  for (const l of sdp.split(/\r?\n/)) {
    if (!/^a=candidate:/.test(l)) { out.push(l); continue; }
    const f = l.split(' '); if (f[6] !== 'typ' || f[7] !== 'host') continue;
    const hidden = /^[a-z0-9-]+\.local$/i.test(f[4]); if (!hidden && !PRIVATE.test(f[4])) continue;
    out.push(l);
    if (hidden && ip && PRIVATE.test(ip) && /^udp$/i.test(f[2])) { const g = f.slice(); g[0] += '9'; g[4] = ip; out.push(g.join(' ')); }
  }
  return out.join('\r\n');
}
module.exports = { dataOnly, local, v4 };
