// The direct line (WebRTC) between a phone and the TV window. The host introduces the two; after that they talk
// straight to each other over the Wi-Fi. No internet server is ever asked, so it only works on the same network.
// Everything also goes through the host, so when this line can't be made or breaks, nobody notices.
window.PNLink = (() => {
  const PART = 16000;                                  // the longest piece every browser is sure to accept
  function parts(text) {                               // "+" means more is coming, "." is the last piece
    const out = [];
    while (text.length > PART) {
      let n = PART; const c = text.charCodeAt(n - 1); if (c >= 0xd800 && c < 0xdc00) n--;   // never cut an emoji in half
      out.push('+' + text.slice(0, n)); text = text.slice(n);
    }
    out.push('.' + text); return out;
  }
  // feed(piece) → a message, undefined (more to come) or null (broken: hang up)
  function reader(max) {
    let buf = '';
    return (p) => {
      if (typeof p !== 'string' || !/^[+.]/.test(p) || buf.length + p.length > max + 1) return null;
      buf += p.slice(1); if (p[0] === '+') return undefined;
      const text = buf; buf = '';
      try { const m = JSON.parse(text); return m && typeof m === 'object' && typeof m.t === 'string' ? m : null; } catch (e) { return null; }
    };
  }
  const can = () => typeof RTCPeerConnection === 'function';
  function line(pc, max, on) {
    let dc = null, quick = null, over = false, waiting = false; const read = reader(max);
    const l = {
      open: false,
      send(m) { if (!l.open || dc.bufferedAmount > 1e6) return false; try { parts(JSON.stringify(m)).forEach(p => dc.send(p)); return true; } catch (e) { l.close(); return false; } },
      // controls for action games: sent once and never again, so a lost one can't hold up the next. They never queue up
      // either: while the line is held up this says null, and on.free asks for the newest as soon as there's room
      fast(text) { if (!quick || quick.readyState !== 'open') return false; if (quick.bufferedAmount > 150) { waiting = true; return null; } try { quick.send(text); return true; } catch (e) { return false; } },
      useFast(d) { quick = d; d.bufferedAmountLowThreshold = 0; d.onbufferedamountlow = () => { if (waiting) { waiting = false; if (on.free) on.free(); } }; d.onmessage = (e) => { if (typeof e.data === 'string' && e.data.length <= 120 && on.fast) on.fast(e.data, l); }; },
      close() { if (over) return; over = true; l.open = false; clearTimeout(late); try { pc.close(); } catch (e) { /* already closed */ } if (on.close) on.close(l); },
      use(d) {
        dc = d; const ready = () => { if (over || l.open) return; l.open = true; clearTimeout(late); if (on.open) on.open(l); };
        dc.onopen = ready; dc.onclose = () => l.close(); dc.onerror = () => l.close();
        dc.onmessage = (e) => { const m = read(e.data); if (m === null) l.close(); else if (m) on.message(m, l); };
        if (dc.readyState === 'open') ready();
      },
    };
    const late = setTimeout(() => l.close(), 12000);
    pc.onconnectionstatechange = () => { if (/failed|closed/.test(pc.connectionState)) l.close(); };
    return l;
  }
  // wait until the browser has listed its own addresses, so one message each way is enough
  const listed = (pc) => new Promise((done) => {
    if (pc.iceGatheringState === 'complete') return done();
    const t = setTimeout(done, 2000); pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); done(); } });
  });
  // the phone starts: → a line with .sdp to pass on, and .accept(the TV's answer)
  async function call(on) {
    const pc = new RTCPeerConnection({ iceServers: [] }), l = line(pc, 4e6, on);
    try {
      l.use(pc.createDataChannel('game')); l.useFast(pc.createDataChannel('fast', { ordered: false, maxRetransmits: 0 })); await pc.setLocalDescription(await pc.createOffer()); await listed(pc);
      l.sdp = pc.localDescription.sdp; l.accept = (sdp) => pc.setRemoteDescription({ type: 'answer', sdp }).catch(() => l.close());
    } catch (e) { l.close(); throw e; }
    return l;
  }
  // the TV answers: → a line with .sdp to send back
  async function answer(sdp, on) {
    const pc = new RTCPeerConnection({ iceServers: [] }), l = line(pc, 20000, on);
    pc.ondatachannel = (e) => { if (e.channel.label === 'game') l.use(e.channel); else if (e.channel.label === 'fast') l.useFast(e.channel); };
    try { await pc.setRemoteDescription({ type: 'offer', sdp }); await pc.setLocalDescription(await pc.createAnswer()); await listed(pc); l.sdp = pc.localDescription.sdp; } catch (e) { l.close(); throw e; }
    return l;
  }
  return { can, call, answer, parts, reader, PART };
})();
