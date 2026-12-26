// The sounds of Fire in the Hole, all made here: no recordings. Each one is worked out once, sample by sample, in a few
// slightly different takes. Then they're played from where they happen, with the echo of the place, through one limiter.
window.PNBlast = (() => {
  const TAU = Math.PI * 2, rnd = (a, b) => a + Math.random() * (b - a);
  // a gun in four layers: the crack, the body, the thump you feel, and the tail
  const GUN = {
    pistol: { len: 0.34, crack: 0.9, body: 0.8, decay: 0.032, from: 6500, to: 900, thump: 0.55, hz: 170, low: 62, drop: 0.045, tail: 0.1, tailHz: 1500, gain: 0.5 },
    smg: { len: 0.22, crack: 0.8, body: 0.7, decay: 0.02, from: 7500, to: 1300, thump: 0.38, hz: 210, low: 85, drop: 0.03, tail: 0.07, tailHz: 1900, gain: 0.46 },
    rifle: { len: 0.42, crack: 1.1, body: 0.95, decay: 0.034, from: 8500, to: 800, thump: 0.7, hz: 160, low: 52, drop: 0.05, tail: 0.15, tailHz: 1300, gain: 0.48 },
    shotgun: { len: 0.75, crack: 0.8, body: 1.4, decay: 0.075, from: 5200, to: 380, thump: 1.1, hz: 130, low: 40, drop: 0.09, tail: 0.24, tailHz: 850, gain: 0.72 },
    sniper: { len: 1.1, crack: 1.6, body: 1.1, decay: 0.05, from: 10500, to: 420, thump: 1, hz: 145, low: 38, drop: 0.08, tail: 0.42, tailHz: 1000, gain: 0.78 },
  };
  function make(ac) {
    const R = ac.sampleRate, takes = {}, cut = (hz) => 1 - Math.exp(-TAU * Math.min(hz, R * 0.45) / R);
    // f(t, noise, i) gives one sample; the peak is evened out afterwards, so loudness is set in one place
    function render(len, f, soft) { const n = Math.floor(len * R), b = ac.createBuffer(1, n, R), d = b.getChannelData(0); let top = 1e-6; for (let i = 0; i < n; i++) { const v = f(i / R, Math.random() * 2 - 1, i); d[i] = soft ? Math.tanh(v * soft) : v; top = Math.max(top, Math.abs(d[i])); } const end = Math.floor(R * 0.008); for (let i = 0; i < n; i++) d[i] *= 0.95 / top * Math.min(1, (n - i) / end); return b; }
    const sweep = (from, to, drop) => { let ph = 0; return (t) => { ph += TAU * (to + (from - to) * Math.exp(-t / drop)) / R; return Math.sin(ph); }; };
    function gun(k) {
      const G = GUN[k], v = rnd(0.94, 1.06), boom = sweep(G.hz * v, G.low, G.drop); let a = 0, a2 = 0, b = 0, b2 = 0, hp = 0;
      return render(G.len, (t, n) => {
        const c = cut(G.to + (G.from * v - G.to) * Math.exp(-t / G.decay)); a += (n - a) * c; a2 += (a - a2) * c; b += (n - b) * cut(G.tailHz); b2 += (b - b2) * cut(G.tailHz); hp += (n - hp) * cut(3500);
        return (n - hp) * G.crack * Math.exp(-t / 0.0022) + a2 * G.body * 2.2 * Math.exp(-t / G.decay) + boom(t) * G.thump * Math.exp(-t / (G.drop * 1.5)) + b2 * 1.1 * Math.min(1, t / 0.012) * Math.exp(-t / G.tail);
      }, 1.7);
    }
    const clack = (hz, len) => { let lp = 0; const ring = rnd(0.96, 1.04); return render(len, (t, n) => { lp += (n - lp) * cut(hz * 1.6); return (n - lp) * 0.8 * Math.exp(-t / 0.003) + (Math.sin(TAU * hz * ring * t) * 0.6 + Math.sin(TAU * hz * 2.43 * ring * t) * 0.4) * Math.exp(-t / (len * 0.16)); }); };
    function boom(big) { const s = sweep(big ? 95 : 120, big ? 24 : 34, big ? 0.28 : 0.11), len = big ? 3.2 : 1.3; let a = 0, a2 = 0, grit = 0; return render(len, (t, n) => { const c = cut(110 + (big ? 5200 : 4600) * Math.exp(-t / (big ? 0.16 : 0.07))); a += (n - a) * c; a2 += (a - a2) * c; if (Math.random() < 0.0016 * Math.exp(-t / (big ? 0.9 : 0.35))) grit = rnd(-1, 1); grit *= 0.985; return n * 0.9 * Math.exp(-t / 0.004) + a2 * 3.2 * Math.exp(-t / (big ? 0.7 : 0.26)) + s(t) * 1.5 * Math.exp(-t / (big ? 0.85 : 0.3)) + grit * 0.35; }, 2); }
    const RECIPE = {
      boom: () => boom(false), blast: () => boom(true),
      out: () => clack(1250, 0.09), in: () => clack(820, 0.12), rack: () => { let a = 0; return render(0.16, (t, n) => { a += (n - a) * cut(3800); const e = Math.exp(-t / 0.012) + 0.9 * (t > 0.075 ? Math.exp(-(t - 0.075) / 0.01) : 0); return (n - a * 0.5) * e * 0.7 + Math.sin(TAU * 1500 * t) * e * 0.35; }); },
      hurt: () => { const s = sweep(260, 95, 0.03); let a = 0; return render(0.13, (t, n) => { a += (n - a) * cut(1400); return s(t) * Math.exp(-t / 0.035) + a * 1.4 * Math.exp(-t / 0.018); }, 1.5); },
      head: () => render(0.3, (t, n) => [1870, 2790, 4210].reduce((v, f, k) => v + Math.sin(TAU * f * t) * Math.exp(-t / (0.09 / (k + 1))) / (k + 1), 0) + n * 0.8 * Math.exp(-t / 0.002)),
      down: () => { const s = sweep(210, 45, 0.07); let a = 0; return render(0.42, (t, n) => { a += (n - a) * cut(900 + 2600 * Math.exp(-t / 0.04)); return s(t) * 1.1 * Math.exp(-t / 0.13) + a * 1.6 * Math.exp(-t / 0.07); }, 1.6); },
      won: () => render(0.24, (t) => (t < 0.07 ? Math.sin(TAU * 880 * t) : Math.sin(TAU * 1320 * t) * Math.exp(-(t - 0.07) / 0.06)) * Math.min(1, t / 0.003)),
      chip: () => { let a = 0; return render(0.08, (t, n) => { a += (n - a) * cut(2600); return a * Math.exp(-t / 0.012); }); },
      zing: () => { const from = rnd(3600, 5200), s = sweep(from, from * 0.45, 0.13); return render(0.34, (t, n) => s(t) * Math.min(1, t / 0.004) * Math.exp(-t / 0.075) + n * 0.25 * Math.exp(-t / 0.004)); },
      foot: () => { const s = sweep(150, 70, 0.02); let a = 0; return render(0.09, (t, n) => { a += (n - a) * cut(1100); return s(t) * 0.7 * Math.exp(-t / 0.018) + a * 1.6 * Math.exp(-t / 0.014); }); },
      land: () => { const s = sweep(130, 48, 0.04); let a = 0; return render(0.22, (t, n) => { a += (n - a) * cut(700); return s(t) * Math.exp(-t / 0.055) + a * 1.8 * Math.exp(-t / 0.03); }, 1.3); },
      lift: () => { let a = 0, a2 = 0; return render(0.26, (t, n) => { const c = cut(500 + 2600 * Math.exp(-t / 0.06)); a += (n - a) * c; a2 += (a - a2) * c; return a2 * Math.min(1, t / 0.008) * Math.exp(-t / 0.07); }); },
      throw: () => { let a = 0, b = 0; return render(0.2, (t, n) => { const f = 600 + 2200 * Math.sin(Math.PI * t / 0.2); a += (n - a) * cut(f * 1.5); b += (a - b) * cut(f * 0.6); return (a - b) * Math.sin(Math.PI * t / 0.2) ** 2; }); },
      mist: () => { let a = 0, h = 0; return render(1.5, (t, n) => { a += (n - a) * cut(5200 - 2200 * t); h += (a - h) * cut(700); return (a - h) * Math.min(1, t / 0.02) * Math.exp(-t / 0.5); }); },
      beep: () => render(0.12, (t) => (Math.sin(TAU * 1975 * t) + 0.35 * Math.sin(TAU * 3950 * t)) * Math.min(1, t / 0.002) * (t < 0.07 ? 1 : Math.exp(-(t - 0.07) / 0.012))),
      get: () => render(0.2, (t, n) => (t < 0.06 ? Math.sin(TAU * 620 * t) : Math.sin(TAU * 930 * t) * Math.exp(-(t - 0.06) / 0.05)) * 0.7 + n * 0.5 * Math.exp(-t / 0.004)),
      // Battle Legend: skin and cloth, not steel
      whoosh: () => { let a = 0, b = 0; return render(0.19, (t, n) => { const k = Math.sin(Math.PI * Math.min(1, t / 0.17)), f = 500 + 1900 * k; a += (n - a) * cut(f * 1.6); b += (a - b) * cut(f * 0.5); return (a - b) * k * k; }); },
      jab: () => { const s = sweep(300, 90, 0.022); let a = 0; return render(0.16, (t, n) => { a += (n - a) * cut(3400); return a * 2 * Math.exp(-t / 0.011) + s(t) * 0.9 * Math.exp(-t / 0.04); }, 1.8); },
      slam: () => { const s = sweep(170, 42, 0.05); let a = 0, b = 0; return render(0.5, (t, n) => { a += (n - a) * cut(600 + 3800 * Math.exp(-t / 0.018)); b += (n - b) * cut(420); return a * 2.3 * Math.exp(-t / 0.03) + s(t) * 1.3 * Math.exp(-t / 0.12) + b * Math.exp(-t / 0.11); }, 2.2); },
      pat: () => { const s = sweep(210, 120, 0.03); let a = 0; return render(0.14, (t, n) => { a += (n - a) * cut(1000); return a * 2 * Math.exp(-t / 0.022) + s(t) * 0.5 * Math.exp(-t / 0.03); }, 1.3); },
      mat: () => { const s = sweep(95, 38, 0.06); let a = 0; return render(0.55, (t, n) => { a += (n - a) * cut(420); return s(t) * 1.2 * Math.exp(-t / 0.12) + a * 2 * Math.exp(-t / 0.07); }, 1.5); },
      rope: () => { let a = 0; return render(0.6, (t, n) => { a += (n - a) * cut(700); return a * 2.2 * Math.exp(-t / 0.05) + Math.sin(TAU * (118 + 14 * Math.sin(TAU * 9 * t)) * t) * 0.6 * Math.exp(-t / 0.16); }, 1.4); },
      ding: () => render(1.5, (t, n) => [1, 2.76, 5.4, 8.9].reduce((v, f, k) => v + Math.sin(TAU * 720 * f * t) * Math.exp(-t / (0.6 / (k + 1))) / (k + 1.2), 0) + n * 0.5 * Math.exp(-t / 0.002)),
      splash: () => { let a = 0; return render(0.7, (t, n) => { a += (n - a) * cut(900 + 2600 * Math.min(1, t / 0.12)); return a * Math.min(1, t / 0.02) * Math.exp(-t / 0.17); }); },
    };
    const horn = (hz, len) => { let lp = 0; return render(len, (t) => { const saw = [0.994, 1, 1.007].reduce((v, d) => v + ((hz * d * t) % 1) * 2 - 1, 0) / 3; lp += (saw - lp) * cut(500 + 2600 * Math.min(1, t / 0.05) * Math.exp(-t / 0.4)); return lp * Math.min(1, t / 0.012) * Math.min(1, (len - t) / 0.12); }); };
    const kinds = (k) => (GUN[k] ? 4 : /foot|chip|hurt|zing|whoosh|jab|pat/.test(k) ? 3 : 1);
    const take = (k) => { const l = takes[k] = takes[k] || [], many = kinds(k); if (l.length < many) { l.push(GUN[k] ? gun(k) : /^h\d/.test(k) ? horn(Number(k.slice(1)), 0.42) : RECIPE[k]()); return l[l.length - 1]; } return l[Math.floor(Math.random() * l.length)]; };

    // ---------- the mix: dry and echo, into one limiter ----------
    const out = ac.createGain(), limit = ac.createDynamicsCompressor(), echo = ac.createConvolver(), wet = ac.createGain(); out.gain.value = 0.85;
    limit.threshold.value = -14; limit.knee.value = 8; limit.ratio.value = 8; limit.attack.value = 0.002; limit.release.value = 0.14; out.connect(limit); echo.connect(wet).connect(out); limit.connect(ac.destination);
    const PLACE = { mine: [1.5, 1700, 0.5], docks: [1, 2600, 0.24], roofs: [0.8, 3200, 0.18], market: [0.8, 2400, 0.18], woods: [0.7, 1900, 0.14], snow: [1.3, 3400, 0.26], yard: [1.1, 2800, 0.26], museum: [1.9, 2300, 0.42], roof: [0.7, 3000, 0.14], alley: [1.4, 2200, 0.3], baths: [2.3, 2600, 0.4], depot: [1.2, 1900, 0.24], square: [0.6, 1800, 0.1] }; let where = '';
    function room(name) { if (where === name) return; where = name; const [len, hz, vol] = PLACE[name] || PLACE.mine, n = Math.floor(len * R), b = ac.createBuffer(2, n, R); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let lp = 0; for (let i = 0; i < n; i++) { lp += ((Math.random() * 2 - 1) - lp) * cut(hz); d[i] = i < R * 0.012 ? 0 : lp * Math.exp(-i / R / (len * 0.2)); } } echo.buffer = b; wet.gain.value = vol; }
    let live = 0; const lastAt = {};
    function hit(k, vol, x, o = {}) {
      const now = ac.currentTime, wait = o.gap || 0, key = o.key || k; if (live > 40 && !o.must) return; if (now - (lastAt[key] || -1) < wait) return; lastAt[key] = now;
      const n = ac.createBufferSource(), g = ac.createGain(), p = ac.createStereoPanner ? ac.createStereoPanner() : null; n.buffer = take(k); n.playbackRate.value = (o.rate || 1) * (o.flat ? 1 : rnd(0.96, 1.04)); g.gain.value = vol;
      n.connect(g); let end = g; if (p) { p.pan.value = x === undefined ? 0 : Math.max(-0.55, Math.min(0.55, window.PNArena.side(x) * 0.6)); if (o.pan) p.pan.value = o.pan; g.connect(p); end = p; }
      end.connect(out); if (o.echo !== 0) { const e = ac.createGain(); e.gain.value = o.echo === undefined ? 0.5 : o.echo; end.connect(e).connect(echo); n.onended = () => { live--; end.disconnect(); e.disconnect(); }; } else n.onended = () => { live--; end.disconnect(); }; live++; n.start(now + (o.at || 0));
    }
    const tune = (l, vol) => l.forEach(([hz, at]) => hit('h' + hz, vol, undefined, { at, flat: true, echo: 0.3, must: true }));
    const SAY = {
      shot: (e) => hit(e.g, GUN[e.g].gain, e.x, { key: 'shot' + e.who, gap: 0.03, echo: e.g === 'sniper' || e.g === 'shotgun' ? 0.8 : 0.45 }),
      load: (e) => { hit('out', 0.2, e.x, { echo: 0.2 }); hit('in', 0.3, e.x, { at: e.load * 0.55, echo: 0.2 }); hit('rack', 0.28, e.x, { at: e.load * 0.86, echo: 0.2 }); },
      hit: (e) => (e.head ? hit('head', 0.42, e.x, { gap: 0.03 }) : hit('hurt', 0.38, e.x, { gap: 0.03 })), pop: (e) => { hit('down', 0.6, e.x, { must: true }); if (e.by) hit('won', 0.13, undefined, { at: 0.05, flat: true, echo: 0 }); },
      tick: (e) => { if (Math.random() < 0.16) hit('zing', 0.09, e.x, { gap: 0.12 }); else hit('chip', 0.16, e.x, { gap: 0.03, echo: 0.2 }); },
      boom: (e) => hit('boom', 0.95, e.x, { must: true, echo: 0.8 }), blast: (e) => hit('blast', 1.25, e.x, { must: true, echo: 1 }), throw: (e) => hit('throw', 0.24, e.x), mist: (e) => hit('mist', 0.3, e.x, { echo: 0.2 }),
      land: (e) => hit('land', e.hard ? 0.36 : 0.2, e.x, { gap: 0.04 }), lift: (e) => hit('lift', 0.2, e.x, { gap: 0.04, echo: 0.2 }), splash: (e) => hit('splash', 0.4, e.x), get: (e) => hit('get', 0.2, e.x, { flat: true, echo: 0.1 }), back: (e) => hit('get', 0.12, e.x, { rate: 0.75, echo: 0.1 }),
      beep: (e) => hit('beep', 0.26, e.x, { flat: true, must: true, echo: 0.5 }), work: (e) => [0, 0.12, 0.24].forEach(at => hit('beep', 0.11, e.x, { at, rate: 0.7, flat: true, echo: 0.2 })), plant: (e) => { [0, 0.13, 0.26].forEach((at, i) => hit('beep', 0.28, e.x, { at, rate: 0.8 + i * 0.12, flat: true, must: true })); tune([[196, 0.35], [185, 0.6]], 0.26); },
      heal: (e) => [[1, 0], [1.26, 0.09], [1.5, 0.18]].forEach(([rate, at]) => hit('get', 0.2, e.x, { rate, at, flat: true, echo: 0.15, key: 'heal' + at })),
      go: () => tune([[392, 0], [587, 0.13]], 0.24), round: () => tune([[294, 0], [370, 0.14], [440, 0.28], [587, 0.42]], 0.26),
    };
    const at = (e) => ({ pan: e.side ? 0.22 : -0.22 }), bell = (n, vol) => { for (let i = 0; i < n; i++) hit('ding', vol, undefined, { at: i * 0.26, flat: true, must: true, key: 'ding' + i }); };
    Object.assign(SAY, {
      swing: (e) => hit('whoosh', e.big ? 0.3 : 0.17, undefined, Object.assign(at(e), { rate: e.big ? 0.72 : 1.1, at: e.big ? 0.13 : 0.03, echo: 0.1 })), smack: (e) => { hit(e.big ? 'slam' : 'jab', e.big ? 0.85 : 0.55, undefined, Object.assign(at(e), { must: true, rate: Math.min(1.35, 1 + (e.combo || 1) * 0.04), echo: 0.35 })); if (e.counter) hit('head', 0.16, undefined, { echo: 0.2 }); },
      stop: (e) => hit('pat', 0.42, undefined, Object.assign(at(e), { echo: 0.2 })), floor: (e) => hit('mat', 0.7, undefined, Object.assign(at(e), { must: true, echo: 0.4 })), wall: (e) => { hit('rope', 0.7, undefined, Object.assign(at(e), { must: true })); hit('slam', 0.4, undefined, at(e)); }, grab: (e) => hit('throw', 0.4, undefined, at(e)), break: () => hit('get', 0.25, undefined, { flat: true }),
      bell: () => bell(1, 0.3), fight: () => tune([[392, 0], [587, 0.1]], 0.26), ko: () => { hit('blast', 0.5, undefined, { must: true, rate: 1.5, echo: 0.6 }); hit('slam', 1, undefined, { must: true, rate: 0.7 }); [0.5, 0.76, 1.02].forEach((q, i) => hit('ding', 0.3, undefined, { at: q, flat: true, must: true, key: 'ko' + i })); }, time: () => bell(3, 0.32),
    });
    function play(events) { for (const e of events) if (SAY[e.k]) SAY[e.k](e); }

    // ---------- what goes on all the time: jetpacks and feet ----------
    let jet = null, hum = false; const feet = {};
    function burner() { let a = 0, b = 0; const buf = render(1.6, (t, n) => { a += (n - a) * cut(1500); b += (a - b) * cut(140); return (a - b) * (0.85 + 0.15 * Math.sin(TAU * 31.25 * t)); }), n = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), p = ac.createStereoPanner ? ac.createStereoPanner() : ac.createGain(); n.buffer = buf; n.loop = true; f.type = 'lowpass'; f.frequency.value = 900; g.gain.value = 0; n.connect(f).connect(g).connect(p).connect(out); n.start(); return { f, g, p }; }
    function scene(s) {
      const w = s.w; if (!w) return quiet(); if (w.fight) { room(w.place); return quiet(); } room(w.map); const up = Object.values(w.pots).filter(p => p.dead <= 0 && w.t >= 0 && s.phase === 'play'), fly = up.filter(p => p.jet), t = ac.currentTime; if (!jet) { if (!fly.length) return walk(up, w); jet = burner(); } hum = true;
      jet.g.gain.setTargetAtTime(fly.length ? 0.1 + 0.045 * Math.min(4, fly.length) : 0, t, fly.length ? 0.015 : 0.05); if (fly.length) { jet.f.frequency.setTargetAtTime(1100 + 500 * Math.min(3, fly.length), t, 0.04); if (jet.p.pan) jet.p.pan.setTargetAtTime(window.PNArena.side(fly.reduce((a, p) => a + p.x, 0) / fly.length) * 0.6, t, 0.05); }
      walk(up, w);
    }
    function walk(up, w) { for (const p of up) { const f = feet[p.id] = feet[p.id] || { x: p.x, y: p.y, d: 0 }; if (!p.air) f.d += Math.min(30, Math.hypot(p.x - f.x, window.PNArena.flat(w.map) ? p.y - f.y : 0)); f.x = p.x; f.y = p.y; if (f.d > 58) { f.d = 0; hit('foot', p.bot ? 0.08 : 0.13, p.x, { gap: 0.05, echo: 0.15 }); } } }
    function quiet() { if (!jet || !hum) return; hum = false; jet.g.gain.setTargetAtTime(0, ac.currentTime, 0.04); }
    room('mine'); let k = 0; const all = [...Object.keys(GUN), ...Object.keys(RECIPE)].flatMap(n => Array(kinds(n)).fill(n)); (function warm() { if (k < all.length) { take(all[k++]); setTimeout(warm, 25); } })();   // made a little at a time, so the picture doesn't stutter
    return { play, scene, quiet, take, GUN };
  }
  return { make };
})();
