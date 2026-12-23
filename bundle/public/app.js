// Shared renderer for the TV and phone pages. The server sends a list of components; we draw them.
(function () {
  const TV_PAGE = document.body.classList.contains('tv');   // this page is the TV (and runs the games)
  let IS_TV = TV_PAGE;                                        // drawing as the TV right now (the phone app can switch)
  const qs = new URLSearchParams(location.search);
  // Who am I? A random secret key that never leaves this browser except to the host. It is never shown
  // on any screen; other phones only ever see a public player id.
  function secretKey() {
    if (qs.get('id')) return 'dev-' + qs.get('id').replace(/[^A-Za-z0-9]/g, '').slice(0, 12); // test players (host in dev mode only)
    let k = localStorage.getItem('pn_key');
    if (!/^[0-9a-f]{32}$/.test(k || '')) {
      const a = new Uint8Array(16); crypto.getRandomValues(a);
      k = Array.from(a, b => b.toString(16).padStart(2, '0')).join('');
      localStorage.setItem('pn_key', k);
    }
    localStorage.removeItem('pn_id'); // old, guessable ids from earlier versions
    return k;
  }
  let KEY = TV_PAGE ? (localStorage.getItem('pn_tvkey') || '') : secretKey();
  // Inside the phone host app the same screen is both the "TV" and the host's own controller.
  if (qs.get('app')) localStorage.setItem('pn_app', '1');
  const IN_APP = localStorage.getItem('pn_app') === '1';
  let session = qs.get('s') || '';
  const root = document.getElementById('root');
  let offset = 0, lastJSON = '', lastSfx = null;

  // ---------- sounds (made on the fly, no audio files) ----------
  const Sound = (() => {
    let ac = null, muted = localStorage.getItem('pn_mute') === '1';
    const unlock = () => { if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; } } if (ac.state === 'suspended') ac.resume(); loadSamples(); };
    ['pointerdown', 'keydown', 'touchstart'].forEach(ev => window.addEventListener(ev, unlock, { passive: true }));
    let noiseBuf = null;
    function noise() {
      if (noiseBuf) return noiseBuf;
      noiseBuf = ac.createBuffer(1, ac.sampleRate * 0.4, ac.sampleRate);
      const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      return noiseBuf;
    }
    // one clay chip hitting another: a bright click plus two short ringing tones
    function clink(t, vol = 0.5) {
      const out = ac.createGain(); out.gain.value = vol; out.connect(ac.destination);
      const n = ac.createBufferSource(); n.buffer = noise();
      const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 3200 + Math.random() * 1800; bp.Q.value = 6;
      const ng = ac.createGain(); ng.gain.setValueAtTime(0.9, t); ng.gain.exponentialRampToValueAtTime(0.001, t + 0.035);
      n.connect(bp).connect(ng).connect(out); n.start(t, Math.random() * 0.3); n.stop(t + 0.05);
      [2600 + Math.random() * 900, 4100 + Math.random() * 1200].forEach((f, i) => {
        const o = ac.createOscillator(); o.type = 'sine'; o.frequency.value = f;
        const g = ac.createGain(); g.gain.setValueAtTime(i ? 0.12 : 0.2, t); g.gain.exponentialRampToValueAtTime(0.0005, t + 0.07 + Math.random() * 0.05);
        o.connect(g).connect(out); o.start(t); o.stop(t + 0.14);
      });
    }
    function swish(t) { // cards sliding away
      const n = ac.createBufferSource(); n.buffer = noise();
      const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.2;
      f.frequency.setValueAtTime(900, t); f.frequency.exponentialRampToValueAtTime(3500, t + 0.22);
      const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25, t + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.26);
      n.connect(f).connect(g).connect(ac.destination); n.start(t); n.stop(t + 0.3);
    }
    function thump(t) {
      const o = ac.createOscillator(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(55, t + 0.18);
      const g = ac.createGain(); g.gain.setValueAtTime(0.5, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      o.connect(g).connect(ac.destination); o.start(t); o.stop(t + 0.25);
    }
    // knuckles on a wooden table: a low thud plus a short woody click, twice
    function knock(t) {
      [0, 0.13].forEach((d, k) => {
        const at = t + d;
        const o = ac.createOscillator(); o.type = 'sine';
        o.frequency.setValueAtTime(190, at); o.frequency.exponentialRampToValueAtTime(95, at + 0.09);
        const g = ac.createGain(); g.gain.setValueAtTime(k ? 0.55 : 0.7, at); g.gain.exponentialRampToValueAtTime(0.001, at + 0.13);
        o.connect(g).connect(ac.destination); o.start(at); o.stop(at + 0.15);
        const n = ac.createBufferSource(); n.buffer = noise();
        const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1100; bp.Q.value = 3;
        const ng = ac.createGain(); ng.gain.setValueAtTime(0.35, at); ng.gain.exponentialRampToValueAtTime(0.001, at + 0.04);
        n.connect(bp).connect(ng).connect(ac.destination); n.start(at, Math.random() * 0.3); n.stop(at + 0.05);
      });
    }
    // Recorded casino sounds (Kenney "Casino Audio", CC0). Loaded once; if a browser can't decode them,
    // the synthesized versions above are used instead.
    const SAMPLES = {
      bet: ['chip-lay-1', 'chip-lay-2', 'chip-lay-3'],
      allin: ['chips-handle-1', 'chips-handle-2', 'chips-handle-3', 'chips-handle-4', 'chips-handle-5', 'chips-handle-6'],
      stack: ['chips-stack-1', 'chips-stack-2', 'chips-stack-3', 'chips-stack-4', 'chips-stack-5', 'chips-stack-6'],
      collide: ['chips-collide-1', 'chips-collide-2', 'chips-collide-3', 'chips-collide-4'],
      fold: ['card-shove-1', 'card-shove-2', 'card-shove-3', 'card-shove-4'],
      card: ['card-place-1', 'card-place-2', 'card-place-3', 'card-place-4'],
      throw1: ['die-throw-1', 'die-throw-2'],
      throw2: ['dice-throw-1', 'dice-throw-2', 'dice-throw-3'],
      shake: ['dice-shake-1', 'dice-shake-2', 'dice-shake-3'],
      slide: ['card-slide-1', 'card-slide-2', 'card-slide-3', 'card-slide-4'],
      shuffle: ['card-shuffle'],
    };
    const buffers = {};
    let loading = false;
    function loadSamples() {
      if (loading || !ac) return; loading = true;
      for (const [kind, names] of Object.entries(SAMPLES)) {
        buffers[kind] = [];
        names.forEach(n => fetch('/sounds/' + n + '.ogg').then(r => r.ok ? r.arrayBuffer() : Promise.reject())
          .then(b => new Promise((ok, no) => ac.decodeAudioData(b, ok, no))).then(buf => buffers[kind].push(buf)).catch(() => {}));
      }
    }
    function sample(kind, at, vol = 1, rate = 1, len = 0) {
      const list = buffers[kind];
      if (!list || !list.length) return false;
      const src = ac.createBufferSource(); src.buffer = list[Math.floor(Math.random() * list.length)];
      src.playbackRate.value = rate * (0.94 + Math.random() * 0.12);
      const g = ac.createGain(); g.gain.value = vol;
      src.connect(g).connect(ac.destination); src.start(at);
      if (len) { g.gain.setValueAtTime(vol, at + len - 0.06); g.gain.linearRampToValueAtTime(0.0001, at + len); src.stop(at + len); }   // cut short, with a tiny fade
      return true;
    }
    function play(kind) {
      if (muted || !ac || ac.state !== 'running') return;
      loadSamples();
      const t = ac.currentTime + 0.02;
      if (kind === 'bet' && sample('bet', t, 0.9)) return;
      if (kind === 'allin' && sample('allin', t, 1)) { sample('stack', t + 0.35, 0.8); return; }
      if (kind === 'win' && sample('allin', t, 1)) { sample('collide', t + 0.25, 0.7); sample('stack', t + 0.55, 0.9); sample('stack', t + 0.8, 0.7); return; }
      if (kind === 'fold' && sample('fold', t, 0.9)) return;
      if (kind === 'throw1' || kind === 'throw2' || kind === 'shake' || kind === 'shuffle') { if (!sample(kind, t, 1, 1, kind === 'shake' ? 1.2 : 0) && kind !== 'shuffle') knock(t); return; }
      if (kind === 'slide') { if (!sample('slide', t, 0.9)) swish(t); return; }
      if (kind === 'swish') { swish(t); sample('slide', t + 0.03, 0.7); return; }
      if (kind === 'land') { if (!sample('card', t, 1)) knock(t); return; }
      if (kind === 'capture' && sample('collide', t, 1)) { sample('stack', t + 0.2, 0.6); return; }
      if (kind === 'step' && sample('bet', t, 0.7)) return;
      if (kind === 'knock') return knock(t);
      if (kind === 'wheel') { // ball rattling over the frets, slowing down over ~7 s
        let at = t, gap = 0.045;
        while (at < t + 6.6) {
          const o = ac.createOscillator(); o.type = 'triangle'; o.frequency.value = 2400 + Math.random() * 900;
          const g = ac.createGain(); g.gain.setValueAtTime(0.12, at); g.gain.exponentialRampToValueAtTime(0.001, at + 0.03);
          o.connect(g).connect(ac.destination); o.start(at); o.stop(at + 0.035);
          at += gap; gap *= 1.045;
        }
        return;
      }
      if (kind === 'fold') return swish(t);
      const count = kind === 'win' ? 14 : kind === 'allin' ? 9 : 2 + Math.floor(Math.random() * 3);
      let at = t;
      for (let i = 0; i < count; i++) { clink(at, kind === 'win' ? 0.35 + 0.25 * Math.random() : 0.5); at += kind === 'win' ? 0.03 + Math.random() * 0.06 : 0.045 + Math.random() * 0.05; }
      if (kind === 'allin') thump(t);
    }
    return { play, get muted() { return muted; }, toggle() { muted = !muted; localStorage.setItem('pn_mute', muted ? '1' : '0'); unlock(); if (!muted) play('bet'); return muted; } };
  })();
  // the TV's toolbar: always at the top, above the game and the sidebar
  const toolbar = document.createElement('header');
  const rulesBtn = document.createElement('button'); rulesBtn.className = 'castbtn'; rulesBtn.textContent = '📖 Rules'; rulesBtn.hidden = true;
  if (IS_TV) {
    toolbar.id = 'bar';
    const name = document.createElement('b'); name.className = 'barname'; name.textContent = 'Party Night'; toolbar.appendChild(name);
    document.body.insertBefore(toolbar, document.body.firstChild);
    const b = document.createElement('button'); b.className = 'mute';
    const label = () => { b.textContent = Sound.muted ? '🔇' : '🔊'; b.title = Sound.muted ? 'Sound off' : 'Sound on'; };
    b.onclick = () => { Sound.toggle(); label(); }; label();
    toolbar.appendChild(b);
    toolbar.insertBefore(rulesBtn, b);
  }

  // ---------- "Cast to TV" ----------
  // Web pages can't start AirPlay or Chromecast on their own, so this panel shows the way that works on
  // this device (and in the desktop app, opens the system's own screen-casting settings), plus the option
  // of opening Party Night in the TV's own web browser.
  function device() {
    const ua = navigator.userAgent, touch = navigator.maxTouchPoints > 1;
    if (/iPhone|iPad/.test(ua) || (/Macintosh/.test(ua) && touch)) return 'ios';
    if (/Android/.test(ua)) return 'android';
    if (/Macintosh|Mac OS X/.test(ua)) return 'mac';
    if (/Windows/.test(ua)) return 'windows';
    return 'other';
  }
  const DESKTOP_APP = !!(window.partyNight && window.partyNight.cast);
  function castSteps() {
    const ua = navigator.userAgent, browser = /Edg\//.test(ua) ? 'edge' : /Chrome\//.test(ua) ? 'chrome' : null;
    switch (device()) {
      case 'mac': return { title: 'AirPlay from this Mac', steps: [
        'Click the Control Centre icon in the menu bar (top right), then Screen Mirroring.',
        'Pick your Apple TV or AirPlay TV.',
        'Choose “Use as separate display”, drag this window onto it, and press Full screen.'].concat(browser === 'chrome' ? ['Chromecast instead? Click ⋮ (top right of Chrome) → Cast… → pick your TV.'] : []),
        settings: DESKTOP_APP ? 'Open AirPlay (Displays settings)' : null };
      case 'windows': return { title: 'Cast from this PC', steps: [
        'Press Windows key + K (or open Quick Settings → Cast).',
        'Pick your TV or wireless display.',
        'Choose Extend, drag this window onto the TV, and press Full screen.'].concat(browser ? [`Chromecast? Click ⋯ in ${browser === 'edge' ? 'Edge → More tools → Cast media to device' : 'Chrome → Cast…'} and pick your TV.`] : []),
        settings: DESKTOP_APP ? 'Open Cast' : null };
      case 'ios': return { title: 'AirPlay from this iPhone or iPad', steps: [
        'Swipe down from the top-right corner to open Control Centre.',
        'Tap Screen Mirroring and pick your Apple TV or AirPlay TV.',
        'Turn the phone sideways for a bigger picture.'] };
      case 'android': return { title: 'Cast from this phone', steps: [
        'Swipe down twice from the top to open Quick Settings.',
        'Tap Cast, Smart View or Screen Cast (the name depends on the phone) and pick your TV.',
        'Turn the phone sideways for a bigger picture.'] };
      default: return { title: 'Mirror this screen', steps: ['Use your device’s screen mirroring or cast option, or plug the TV in with an HDMI cable, then press Full screen.'] };
    }
  }
  function openCast() {
    if (document.querySelector('.castpanel')) return;
    const bg = el('div', 'castbg'), box = el('div', 'castpanel');
    box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Show Party Night on the TV');
    const close = () => bg.remove();
    bg.onclick = (e) => { if (e.target === bg) close(); };
    document.addEventListener('keydown', function esc(e) { if (e.key === 'Escape') { close(); document.removeEventListener('keydown', esc); } });
    box.appendChild(el('h2', '', '📺 Show this on the TV'));
    const c = castSteps();
    const sec = el('div', 'castsec');
    sec.appendChild(el('h3', '', c.title));
    const ol = el('ol'); c.steps.filter(t => !/^Chromecast/.test(t)).forEach(t => ol.appendChild(el('li', '', t))); sec.appendChild(ol);
    c.steps.filter(t => /^Chromecast/.test(t)).forEach(t => sec.appendChild(el('p', 'muted', t)));
    const row = el('div', 'buttons small');
    if (c.settings) { const b = el('button', 'btn primary', c.settings); b.onclick = () => window.partyNight.cast(); row.appendChild(b); }
    if (document.fullscreenEnabled) { const f = el('button', 'btn', document.fullscreenElement ? 'Exit full screen' : 'Full screen'); f.onclick = () => { close(); document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => {}); }; row.appendChild(f); }
    if (row.children.length) sec.appendChild(row);
    box.appendChild(sec);
    const cc = chromecastSection(close);
    if (cc) box.appendChild(cc);
    const scr = hostInfo && hostInfo.screen;
    if (scr && scr.url) {
      const s2 = el('div', 'castsec');
      s2.appendChild(el('h3', '', 'Smart TV? Use its own web browser'));
      const ol2 = el('ol');
      ol2.appendChild(el('li', '', 'On the TV (same Wi-Fi), open the web browser and go to:'));
      s2.appendChild(ol2);
      s2.appendChild(el('div', 'castaddr', scr.url.replace(/^https?:\/\//, '')));
      const ol3 = el('ol'); ol3.start = 2;
      ol3.appendChild(el('li', '', 'The TV shows a 4-digit code. Type it here:'));
      s2.appendChild(ol3);
      s2.appendChild(pairForm(close));
      s2.appendChild(el('p', 'muted', 'Keep this screen open too: it runs the games.'));
      box.appendChild(s2);
    }
    const done = el('button', 'btn ghost', 'Done'); done.onclick = close;
    box.appendChild(done);
    bg.appendChild(box); document.body.appendChild(bg);
  }
  // ---------- Chromecast ----------
  // Chrome can cast a tab. In the desktop app, one click opens this TV page in Chrome; in Chrome itself the
  // page asks Chrome to show its own Cast picker (Chrome only allows that after a click on the page).
  const IN_CHROME = /Chrome\//.test(navigator.userAgent) && !/Edg\/|OPR\//.test(navigator.userAgent) && !window.partyNight;
  async function pickChromecast() {
    if (window.PresentationRequest) {
      try {
        const req = new PresentationRequest([location.origin + '/tv']);
        await req.start();                               // Chrome's own device picker
        toast('📺 Casting to your TV'); return;
      } catch (e) {
        if (e && e.name === 'NotAllowedError') return;   // closed the picker
      }
    }
    toast('Click ⋮ at the top right of Chrome → Cast… → pick your TV', 7000);
  }
  function chromecastSection(close) {
    if (!(window.partyNight && window.partyNight.castChrome) && !IN_CHROME) return null;
    const sec = el('div', 'castsec');
    sec.appendChild(el('h3', '', 'Chromecast or Google TV'));
    const row = el('div', 'buttons small');
    if (window.partyNight && window.partyNight.castChrome) {
      sec.appendChild(el('p', 'muted', 'Opens this screen in Google Chrome, which can cast it. Keep this window open too: it runs the games.'));
      const b = el('button', 'btn primary', 'Open in Chrome to cast');
      b.onclick = async () => { const r = await window.partyNight.castChrome(); if (r && r.error) toast(r.error, 7000); else close(); };
      row.appendChild(b);
    } else {
      sec.appendChild(el('p', 'muted', 'Pick your Chromecast and the TV shows this screen. If no list appears: ⋮ (top right of Chrome) → Cast… → your TV.'));
      const b = el('button', 'btn primary', 'Pick your Chromecast');
      b.onclick = () => { close(); pickChromecast(); };
      row.appendChild(b);
    }
    sec.appendChild(row);
    return sec;
  }
  // opened by the desktop app's "Open in Chrome to cast": offer the Cast picker straight away
  if (TV_PAGE && IN_CHROME && qs.get('cast') === '1') {
    const bar = el('div', 'castbar');
    bar.appendChild(el('b', '', '📺 Cast this tab to your TV'));
    const go = el('button', 'btn primary', 'Pick your Chromecast'); go.onclick = () => { bar.remove(); pickChromecast(); };
    const no = el('button', 'btn ghost', '✕'); no.setAttribute('aria-label', 'Close'); no.onclick = () => bar.remove();
    bar.appendChild(go); bar.appendChild(no);
    bar.appendChild(el('p', '', 'Or click ⋮ at the top right of Chrome → Cast… → pick your TV. Then press Full screen in the Cast panel.'));
    document.body.appendChild(bar);
  }

  // ---------- letting another screen in ----------
  // A screen that isn't this computer shows a code; the host types it here. Only this screen holds the TV key.
  async function pairScreen(code) {
    try {
      const r = await fetch('/pair', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-PN-Key': KEY }, body: JSON.stringify({ code }) });
      const j = await r.json();
      if (!j.ok) { toast(j.error || 'That didn’t work, try again'); return false; }
      toast('✅ The other screen now shows the game'); return true;
    } catch (e) { toast('Connection problem, try again'); return false; }
  }
  function pairForm(done) {
    const f = el('form', 'pairform');
    const inp = el('input'); inp.inputMode = 'numeric'; inp.maxLength = 4; inp.placeholder = '1234'; inp.autocomplete = 'off'; inp.setAttribute('aria-label', 'Code shown on the other screen');
    f.appendChild(inp); f.appendChild(el('button', 'btn primary', 'Show the game there'));
    f.onsubmit = async (e) => { e.preventDefault(); if (await pairScreen(inp.value.trim())) { inp.value = ''; if (done) done(); } };
    return f;
  }
  let pairHidden = 0;                                   // "Not now" hides the prompt until another screen asks
  function updatePairPrompt() {
    const n = (TV_PAGE && role === 'engine' && !showPhone && hostInfo.pairing) || 0;
    const old = document.querySelector('.pairprompt');
    if (!n || n <= pairHidden) { if (old) old.remove(); if (!n) pairHidden = 0; return; }
    if (old) return;
    const card = el('div', 'pairprompt'); card.setAttribute('role', 'dialog');
    card.appendChild(el('b', '', '📺 Another screen wants to show the game'));
    card.appendChild(el('p', '', 'Type the 4-digit code it shows. Don’t recognise it? Ignore this.'));
    card.appendChild(pairForm(() => card.remove()));
    const no = el('button', 'btn ghost', 'Not now'); no.onclick = () => { pairHidden = n; card.remove(); };
    card.appendChild(no);
    document.body.appendChild(card);
    card.querySelector('input').focus();
  }

  if (TV_PAGE) {
    const cb = el('button', 'castbtn', '📺 Cast to TV'); cb.title = 'Show Party Night on the TV';
    cb.onclick = openCast;
    toolbar.insertBefore(cb, toolbar.querySelector('.mute'));
    // AirPlay, on Apple devices. A page can't start screen mirroring itself: the desktop app opens the Mac's
    // Displays settings (its AirPlay list), and anywhere else this shows the steps.
    const apple = ['mac', 'ios'].includes(device());
    if (apple) {
      const ab = el('button', 'castbtn airplay', 'AirPlay'); ab.title = 'Mirror this screen to an Apple TV or AirPlay TV';
      ab.onclick = () => {
        if (device() === 'mac' && DESKTOP_APP) { window.partyNight.cast(); airplayGuide(); }
        else openCast();
      };
      toolbar.insertBefore(ab, cb);
    }
  }
  function airplayGuide() {
    if (document.querySelector('.castbar')) return;
    const bar = el('div', 'castbar');
    bar.appendChild(el('b', '', '📡 AirPlay to your TV'));
    const no = el('button', 'btn ghost', '✕'); no.setAttribute('aria-label', 'Close'); no.onclick = () => bar.remove();
    bar.appendChild(el('span')); bar.appendChild(no);
    bar.appendChild(el('p', '', 'In Displays settings, click the + (or “Add display”) menu and pick your Apple TV or AirPlay TV. Choose “Use as separate display”, drag this window onto the TV and press Full screen.'));
    bar.appendChild(el('p', '', 'Quicker next time: Control Centre (top-right of the menu bar) → Screen Mirroring → your TV.'));
    document.body.appendChild(bar);
    setTimeout(() => bar.remove(), 30000);
  }

  // ---------- networking ----------
  // Phones: a live connection (Server-Sent Events) brings this phone's screen; taps go up as POST /api.
  // TV: this window RUNS THE GAMES. The host (shell) relays every phone's taps here as "action" events,
  // the engine in this page applies them, and this page sends each phone its next screen via POST /host.
  // A second, paired TV screen is just a mirror that shows the TV view.
  let engine = null, role = null, hostInfo = {};
  let sentViews = {}, replies = {}, online = [], posting = false, again = false, ticker = null;
  let showPhone = false, phoneES = null, phoneView = null;   // phone host app: the host's own controller

  function showView(v) {
    const j = JSON.stringify(v);
    if (j === lastJSON) return;
    lastJSON = j; nextView = v;
    const a = v.anim, first = lastAnim === null, isNew = a && !first && a.id !== lastAnim;
    if (a) lastAnim = a.id; else if (first) lastAnim = '';
    // a throw or a card just now: act it out, and show the new screen when it's done (or right away if nobody would see it)
    if (isNew && !document.hidden && Date.now() + offset - a.at < 4000 && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      if (playing) { const p = playing; playing = null; p.end(); }
      // somebody else's dice don't cover a phone while its player is typing
      const typing = !IS_TV && /^(INPUT|TEXTAREA)$/.test((document.activeElement || {}).tagName || '');
      const steps = typing ? a.steps.map(s => (s.k === 'dice' && s.name ? { k: 'wait', for: 'dice' } : s)) : a.steps;
      const mine = playing = window.PNAnim.run(steps, { tv: IS_TV, sound: Sound.play, hand: landInHand, release: () => { if (playing === mine || !playing) render(nextView); }, done: () => { if (playing === mine) playing = null; } });
      return;
    }
    if (isNew && IS_TV && a.steps.some(s => s.k === 'dice')) Sound.play('throw2');
    if (!playing || !playing.holding()) render(v);
  }
  let nextView = null, lastAnim = null, playing = null;   // lastAnim: null until the first screen arrives, so a reload replays nothing
  // new cards drop into the hand on this phone, from the direction of the TV; survives redraws while they fall
  let landing = null;
  function landInHand(n, delay) {
    landing = { n, start: performance.now() + delay }; showLanding();
    for (let i = 0; i < n; i++) setTimeout(() => { Sound.play(i ? 'land' : 'swish'); if (navigator.vibrate) navigator.vibrate(14); }, delay + i * 120);
    if (n === 1) setTimeout(() => Sound.play('land'), delay + window.PNAnim.LAND - 110);
  }
  function showLanding() {
    if (!landing) return;
    const t = performance.now() - landing.start; if (t > landing.n * 120 + window.PNAnim.LAND) { landing = null; return; }
    [...root.querySelectorAll('.phand.big .pcard')].slice(-landing.n).forEach((c, i) => {
      const a = c.animate([{ transform: 'translateY(-100vh) rotate(-30deg) scale(1.4)', opacity: 1 }, { transform: 'translateY(10px) rotate(3deg)', offset: 0.8 }, { transform: 'none' }], { duration: window.PNAnim.LAND, delay: 5000, easing: 'cubic-bezier(.3, .7, .3, 1)', fill: 'backwards' });
      a.currentTime = 5000 + t - i * 120;
    });
  }
  function listen(url, onView) {
    const es = new EventSource(url);
    es.onmessage = (e) => { const d = JSON.parse(e.data); offset = d.now - Date.now(); onView(d.view); document.body.classList.remove('offline'); };
    es.onerror = () => document.body.classList.add('offline');
    return es;
  }
  function connect() {
    if (!TV_PAGE) { listen('/events?k=' + encodeURIComponent(KEY) + (qs.get('s') ? '&s=' + encodeURIComponent(qs.get('s')) : ''), showView); return; }
    const es = listen('/events?tv=1&k=' + encodeURIComponent(KEY), (v) => { if (role !== 'engine' && !showPhone) showView(v); });
    const on = (name, fn) => es.addEventListener(name, (e) => fn(JSON.parse(e.data)));
    on('tvkey', (d) => { KEY = d.k; localStorage.setItem('pn_tvkey', KEY); });
    on('hello', (h) => { role = h.role; if (role === 'engine') startEngine(h); });
    on('packs', (d) => { if (engine && engine.packs.setBuiltin(d)) flush(); });
    on('info', (d) => { hostInfo = d; flush(); updatePairPrompt(); });
    on('arrive', (d) => { if (engine) { engine.opened(d.who, d.s); flush(); } });
    on('online', (ids) => { online = ids; if (engine) { engine.setOnline(ids); engine.dropUnnamed(); flush(); } });
    on('action', (d) => {
      if (!engine) return;
      let err = null;
      try { err = engine.handle(d.who, d.msg) || null; } catch (e) { console.error(e); err = 'Something went wrong'; }
      replies[d.id] = err; flush();
    });
  }

  // ----- the engine (TV window only) -----
  function savedRules() { try { const o = JSON.parse(localStorage.getItem('pn_house') || '{}'); return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; } catch (e) { return {}; } }
  function savedPlays() { try { const l = JSON.parse(localStorage.getItem('pn_plays') || '[]'); return Array.isArray(l) ? l : []; } catch (e) { return []; } }
  function startEngine(h) {
    document.body.classList.remove('offline');
    hostInfo = h.info || {}; online = h.online || [];
    setTimeout(updatePairPrompt, 0);
    sentViews = {};                                    // the host forgot everything: send all screens again
    if (!engine) {
      const rnd = new Uint32Array(1);
      engine = window.PartyNightEngine.createEngine({
        random: () => { crypto.getRandomValues(rnd); return rnd[0] / 4294967296; },
        log: (t) => console.log('[party night] ' + t),
        sessionChanged: () => flush(),
        toggleAddress: () => post({ cmd: 'addrMode' }),
        refreshPacks: () => post({ cmd: 'packs' }),
        // what was played stays in this browser: it only feeds the “Picked for you” row
        plays: savedPlays,
        played: (p) => { try { localStorage.setItem('pn_plays', JSON.stringify(savedPlays().concat([p]).slice(-200))); } catch (e) { /* storage full */ } },
        clearPlays: () => { localStorage.removeItem('pn_plays'); toast('Cleared. Nothing about past games is kept now.'); },
        // each game's last settings, so it opens the same way next time; also only in this browser
        houseRules: savedRules,
        keepHouseRules: (all) => { try { localStorage.setItem('pn_house', JSON.stringify(all)); } catch (e) { /* storage full */ } },
        lobbyInfo: () => hostInfo,
      });
      engine.packs.setCustom(savedPacks());
      // carry on where this TV left off (page reload, host restart, laptop slept)
      try {
        const saved = JSON.parse(localStorage.getItem('pn_state') || 'null');
        if (saved && saved.room && (saved.room.game || saved.room.players.length)) {
          const err = engine.restore(saved.room, saved.savedAt);
          if (err) console.log('Not restored: ' + err);
        }
      } catch (e) { console.error(e); }
      localStorage.removeItem('pn_backup');            // backups from older versions
      ticker = setInterval(() => { try { engine.tick(); } catch (e) { console.error(e); } flush(); }, 250);
      setInterval(saveState, 1000);
    }
    engine.setOnline(online);
    post({ cmd: 'hello' });
    post({ cmd: 'packs' });
    flush();
  }
  let lastSaved = '';
  function saveState() {
    try {
      const room = JSON.stringify(engine.snapshot());
      if (room === lastSaved) return;
      lastSaved = room;
      localStorage.setItem('pn_state', `{"savedAt":${Date.now()},"room":${room}}`);
    } catch (e) { /* storage full */ }
  }
  // Work out every screen; send the host only the ones that changed (plus answers to phones' taps).
  function flush() {
    if (!engine) return;
    const tvView = engine.viewFor('tv');
    if (!showPhone) showView(tvView);
    if (role !== 'engine') return;
    if (posting) { again = true; return; }
    const views = {};
    const tvJ = JSON.stringify(tvView);
    if (sentViews.tv !== tvJ) { views.tv = tvView; sentViews.tv = tvJ; }
    for (const who of online) {
      let v; try { v = engine.viewFor(who); } catch (e) { console.error(e); continue; }
      const j = JSON.stringify(v);
      if (sentViews[who] !== j) { views[who] = v; sentViews[who] = j; }
    }
    const r = replies; replies = {};
    if (!Object.keys(views).length && !Object.keys(r).length && sentViews._session === engine.session()) return;
    sentViews._session = engine.session();
    post({ views, replies: r, session: engine.session() });
  }
  async function post(body) {
    posting = true;
    try {
      body.now = Date.now();
      const res = await fetch('/host', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-PN-Key': KEY }, body: JSON.stringify(body) });
      const j = await res.json();
      if (!j.ok) sentViews = {};                       // not accepted (host restarted?): resend everything later
    } catch (e) { sentViews = {}; }
    posting = false;
    if (again) { again = false; flush(); }
  }

  // ----- taps -----
  async function act(a, extra) {
    if (navigator.vibrate) navigator.vibrate(12);
    const msg = Object.assign({}, a, extra || {});
    if (playing && playing.holding()) playing.end();     // someone did something meanwhile: show them where things stand
    if (TV_PAGE && engine && role === 'engine' && !showPhone) {   // the TV's own taps go straight to the engine
      let err = null;
      try { err = engine.handle('tv', msg); } catch (e) { console.error(e); err = 'Something went wrong'; }
      if (err) toast(err);
      flush();
      return;
    }
    const key = showPhone ? hostPhoneKey() : KEY;
    try {
      const r = await fetch('/api', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign(msg, { k: key, session: (showPhone ? engine && engine.session() : qs.get('s')) || undefined })) });
      const j = await r.json();
      if (j.error) toast(j.error);
      else if (!TV_PAGE && a.type === 'enterCode' && extra && extra.values) {
        // remember the code in the address, so a reload or reconnect stays in this session
        qs.set('s', String(extra.values.code).trim().toUpperCase());
        history.replaceState(null, '', '?' + qs.toString());
      }
    } catch (e) { toast('Connection problem, try again'); }
  }
  // Phone host app: the host can play on the same screen that runs the games. The engine keeps running;
  // this page just shows the host's own phone screen, which arrives like any other phone's.
  function hostPhoneKey() { return localStorage.getItem('pn_key') && /^[0-9a-f]{32}$/.test(localStorage.getItem('pn_key')) ? localStorage.getItem('pn_key') : secretKey(); }
  function setPhoneMode(on) {
    showPhone = on; IS_TV = !on;
    document.body.classList.toggle('tv', !on); document.body.classList.toggle('phone', on);
    lastJSON = '';
    if (on) {
      if (!phoneES) phoneES = listen('/events?k=' + encodeURIComponent(hostPhoneKey()) + '&s=' + encodeURIComponent(engine ? engine.session() : ''), (v) => { phoneView = v; if (showPhone) showView(v); });
      if (phoneView) showView(phoneView);
    } else flush();
  }

  // ---------- tiny DOM helpers ----------
  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function toast(msg, ms) {
    const t = el('div', 'toast', msg);
    document.body.appendChild(t);
    setTimeout(() => t.classList.add('show'), 10);
    setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 300); }, ms || 2600);
  }
  function button(b) {
    const e = el('button', 'btn ' + (b.cls || ''));
    e.textContent = b.label;
    if (b.sub) e.appendChild(el('small', '', b.sub));
    if (b.tag) e.appendChild(el('span', 'tag ' + (b.tagCls || ''), b.tag));
    if (b.color) e.style.setProperty('--c', b.color);
    e.disabled = !!b.disabled || !b.act;
    e.onclick = () => {
      if (b.confirm && !confirm(b.confirm)) return;
      e.disabled = true; setTimeout(() => { e.disabled = !!b.disabled; }, 400);
      act(b.act);
    };
    return e;
  }

  // Game cards. A small card shows only its art; pointing at it (mouse), tapping it (touch) or pressing Enter
  // on it (keyboard, TV remote) opens the big version: the same card scaled up, with the details underneath.
  // The big one floats over the page, outside the scrolling row, so nothing cuts it off.
  // A double click or double tap plays the game straight away.
  const cardKey = (it, row) => row + '/' + it.id;
  let pop = null;                                      // { key, el, back, mouse }
  let hoverTimer = null, lastTap = { key: null, at: 0 };
  const isMouse = (e) => e.pointerType === 'mouse';
  function gameCard(it, row) {
    const key = cardKey(it, row), b = el('button', 'gcard gface');
    b.dataset.card = key; b.dataset.k = 'card:' + key;  // data-k: keeps the keyboard focus when the screen redraws
    b.setAttribute('aria-label', `${it.label}: ${it.sub}`); b.setAttribute('aria-haspopup', 'dialog');
    face(b, it);
    if (it.why) b.appendChild(el('span', 'gwhy', it.why.split(' · ')[0]));
    b.onpointerenter = (e) => { if (!isMouse(e)) return; clearTimeout(hoverTimer); hoverTimer = setTimeout(() => { if (b.isConnected) openPop(b, it, row, true); }, 280); };
    b.onpointerleave = (e) => { if (isMouse(e)) clearTimeout(hoverTimer); };
    b.onclick = (e) => { clearTimeout(hoverTimer); if (!twice(key, it)) openPop(b, it, row, false, e.detail === 0); };
    b.onkeydown = (e) => {                             // arrows walk along the row and between rows
      const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key], line = { ArrowUp: -1, ArrowDown: 1 }[e.key];
      if (!step && !line) return;
      const rows = [...root.querySelectorAll('.srow')], r = b.closest('.srow'), i = [...r.children].indexOf(b);
      const to = step ? r.children[i + step] : (() => { const n = rows[rows.indexOf(r) + line]; return n && n.children[Math.min(i, n.children.length - 1)]; })();
      if (to) { e.preventDefault(); to.focus(); to.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
    };
    return b;
  }
  function face(w, it) {
    const img = el('img'); img.src = it.art; img.alt = ''; img.draggable = false; img.onerror = () => img.remove();
    w.appendChild(img); w.appendChild(el('span', 'gname', it.label));
    if (it.tag) w.appendChild(el('span', 'tag ' + (it.tagCls || ''), it.tag));
  }
  // the second click of a double click: play now (kept outside the card, as the first click puts the big one on top)
  function twice(key, it) {
    const now = Date.now(), yes = lastTap.key === key && now - lastTap.at < 350;
    lastTap = { key: yes ? null : key, at: now };
    if (yes && it.play) { closePop(); act(it.play); }
    return yes && !!it.play;
  }
  function fillPop(p, it) {
    p.replaceChildren();
    const f = el('div', 'gface'); face(f, it); p.appendChild(f);
    f.onclick = () => twice(pop.key, it);
    const d = el('div', 'gmore'), row = el('div', 'buttons');
    if (it.button) { const go = button(it.button); go.dataset.k = 'pop:go'; const press = go.onclick; go.onclick = () => { press(); closePop(); }; row.appendChild(go); }
    const how = el('button', it.button ? 'btn ghost' : 'btn primary', '📖 How to play'); how.dataset.k = 'pop:how'; how.onclick = () => { closePop(); openRules({ id: it.id, name: it.label }); };
    row.appendChild(how); d.appendChild(row);
    d.appendChild(el('div', 'ometa', it.why ? `${it.meta} · ⭐ ${it.why}` : it.meta));
    d.appendChild(el('div', 'osub', it.sub));
    if (it.about) d.appendChild(el('p', 'oabout', it.about));
    p.appendChild(d);
  }
  function openPop(card, it, row, mouse, keyboard) {
    const key = cardKey(it, row);
    if (pop && pop.key === key) { pop.mouse = pop.mouse && mouse; return; }
    closePop();
    const r = card.getBoundingClientRect(), p = el('div', 'gpop'), back = mouse || IS_TV ? null : el('div', 'gback');
    p.setAttribute('role', 'dialog'); p.setAttribute('aria-label', it.label);
    pop = { key, el: p, back, mouse };
    fillPop(p, it);
    if (back) { back.onclick = () => closePop(); document.body.appendChild(back); }
    document.body.appendChild(p);
    // sit centred over the small card, pushed back inside the screen where needed
    const W = document.documentElement.clientWidth, H = window.innerHeight, top = IS_TV ? toolbar.offsetHeight + 8 : 12;
    const w = Math.min(W - 24, Math.max(330, Math.min(440, r.width * 1.5)));
    p.style.width = w + 'px';
    const h = p.offsetHeight, x = Math.max(12, Math.min(W - w - 12, r.left + r.width / 2 - w / 2));
    const y = back ? Math.max(top, (H - h) / 2) : Math.max(top, Math.min(H - h - 12, r.top + r.height / 2 - w * 9 / 32));
    p.style.left = x + 'px'; p.style.top = y + 'px';
    // grow out of the card, keeping its shape
    p.style.transformOrigin = '0 0'; p.style.transform = `translate(${r.left - x}px, ${r.top - y}px) scale(${r.width / w})`;
    p.getBoundingClientRect(); p.classList.add('on'); p.style.transform = 'none';
    p.onpointerleave = (e) => { if (isMouse(e) && pop && pop.mouse) closePop(); };
    p.onkeydown = (e) => { if (e.key === 'Escape') { closePop(); const c = findCard(key); if (c) c.focus(); } };
    p.addEventListener('focusout', (e) => { if (e.relatedTarget && !p.contains(e.relatedTarget)) closePop(); });
    if (keyboard) p.querySelector('.btn').focus();
  }
  const findCard = (key) => [...root.querySelectorAll('[data-card]')].find(c => c.dataset.card === key);
  function closePop() { clearTimeout(hoverTimer); if (!pop) return; const p = pop; pop = null; p.el.remove(); if (p.back) p.back.remove(); }
  // the lobby was redrawn (someone joined): keep the open card, with fresh details
  function refreshPop() {
    if (!pop) return;
    const it = shelfItems.get(pop.key);
    if (!it || !findCard(pop.key)) return closePop();
    const at = document.activeElement && pop.el.contains(document.activeElement) ? document.activeElement.dataset.k : null;
    fillPop(pop.el, it);
    const f = at && pop.el.querySelector(`[data-k="${CSS.escape(at)}"]`); if (f) f.focus();
  }
  const shelfItems = new Map();
  document.addEventListener('pointerdown', (e) => { if (pop && !pop.el.contains(e.target) && !(e.target.closest && e.target.closest('[data-card]'))) closePop(); });
  window.addEventListener('scroll', (e) => { if (pop && !pop.back && !pop.el.contains(e.target)) closePop(); }, true);
  window.addEventListener('resize', closePop);

  // Letter Hunt: swipe across touching letters; let go to send the word. Going back one letter undoes it.
  // Keyboard and switch users can press letters one by one and then Enter.
  let swiping = null;                                  // kept while a redraw (someone's score) replaces the grid
  function swipeGrid(c, g, tiles) {
    const w = el('div', 'swipe'), word = el('div', 'sword'), id = c.letters.join();
    const lines = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); lines.setAttribute('class', 'sline'); lines.setAttribute('viewBox', `0 0 ${c.size} ${c.size}`);
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'polyline'); lines.appendChild(line);
    if (!swiping || swiping.id !== id) swiping = { id, path: [], down: false };
    const S = swiping, near = (a, b) => a !== b && Math.max(Math.abs(Math.floor(a / c.size) - Math.floor(b / c.size)), Math.abs(a % c.size - b % c.size)) === 1;
    const draw = () => {
      tiles.forEach((t, i) => t.classList.toggle('on', S.path.includes(i)));
      line.setAttribute('points', S.path.map(i => `${i % c.size + 0.5},${Math.floor(i / c.size) + 0.5}`).join(' '));
      word.textContent = S.path.map(i => c.letters[i]).join('') || 'Swipe across letters that touch';
      word.classList.toggle('empty', !S.path.length);
    };
    const step = (i) => {
      const at = S.path.indexOf(i), last = S.path[S.path.length - 1];
      if (at >= 0) { if (at === S.path.length - 2) S.path.pop(); else return; }
      else if (!S.path.length || near(i, last)) S.path.push(i); else return;
      if (navigator.vibrate) navigator.vibrate(8);
      draw();
    };
    const send = () => {
      const path = S.path, n = path.map(i => c.letters[i]).join('').length; S.path = []; S.down = false; draw();
      if (n >= c.min) act(c.act, { path }); else if (path.length > 1) toast(`Words need ${c.min}+ letters`);
    };
    // the tile under the finger; only its middle counts, so diagonal swipes don't catch the corners
    const under = (e) => {
      return tiles.findIndex(t => { const b = t.getBoundingClientRect(); return Math.hypot(e.clientX - (b.left + b.width / 2), e.clientY - (b.top + b.height / 2)) < b.width * 0.42; });
    };
    g.addEventListener('pointerdown', (e) => {
      if (e.button) return;
      e.preventDefault(); const i = tiles.findIndex(t => t.contains(e.target)); if (i < 0) return;
      S.path = []; S.down = true; step(i);
    });
    const move = (e) => { if (!g.isConnected) return off(); if (!S.down || swiping !== S) return; (e.getCoalescedEvents && e.getCoalescedEvents().length ? e.getCoalescedEvents() : [e]).forEach(x => { const i = under(x); if (i >= 0) step(i); }); };
    const up = () => { if (!g.isConnected) return off(); if (S.down) send(); };
    const cancel = () => { if (!g.isConnected) return off(); if (S.down) { S.path = []; S.down = false; draw(); } };
    // on the document, not the grid: a redraw mid-swipe replaces the grid under the finger
    const off = () => { document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', up); document.removeEventListener('pointercancel', cancel); };
    document.addEventListener('pointermove', move); document.addEventListener('pointerup', up); document.addEventListener('pointercancel', cancel);
    tiles.forEach((t, i) => {
      t.tabIndex = 0; t.dataset.k = 'lt' + i; t.setAttribute('role', 'button');
      t.onkeydown = (e) => { if (e.key === ' ') { e.preventDefault(); step(i); } else if (e.key === 'Enter') { e.preventDefault(); send(); } else if (e.key === 'Escape') { S.path = []; draw(); } };
    });
    const box = el('div', 'sgrid'); box.appendChild(g); g.appendChild(lines); w.appendChild(word); w.appendChild(box); draw();
    return w;
  }

  // ---------- components ----------
  const C = {
    h(c) { const w = el('div', 'h'); w.appendChild(el('h2', '', c.text)); if (c.sub) w.appendChild(el('p', 'sub', c.sub)); return w; },
    p(c) { return el('p', 'p ' + (c.cls || ''), c.text); },
    big(c) {
      const w = el('div', 'big ' + (c.cls || ''));
      if (c.color) w.style.setProperty('--c', c.color);
      if (c.label) w.appendChild(el('div', 'label', c.label));
      w.appendChild(el('div', 'text', c.text));
      if (c.sub) w.appendChild(el('div', 'sub', c.sub));
      return w;
    },
    banner(c) { return el('div', 'banner ' + (c.cls || ''), c.text); },
    buttons(c) { const w = el('div', 'buttons' + (c.small ? ' small' : '') + (c.stack ? ' stack' : '')); c.items.forEach(b => b && w.appendChild(button(b))); return w; },
    choice(c) {
      const w = el('div', 'choice ' + (c.cls || ''));
      if (c.title) w.appendChild(el('div', 'ctitle', c.title));
      const g = el('div', 'cgrid');
      if (c.cols) { g.style.gridTemplateColumns = `repeat(${c.cols}, minmax(0, 1fr))`; if (c.cols > 2) g.classList.add('tight'); }
      c.items.forEach(it => g.appendChild(button(Object.assign({}, it, { cls: 'tile ' + (it.selected ? 'sel ' : '') + (it.cls || '') }))));
      w.appendChild(g);
      return w;
    },
    // a row of game cards that scrolls sideways
    shelf(c) {
      const w = el('div', 'shelf');
      const head = el('div', 'shead'); head.appendChild(el('div', 'ctitle', c.title)); w.appendChild(head);
      if (c.clear) {
        const b = el('button', 'linkbtn', 'Clear history'); b.title = 'Past games are only kept on this device';
        b.onclick = () => { if (confirm('Forget which games were played on this device?')) act(c.clear); }; head.appendChild(b);
      }
      const r = el('div', 'srow'); r.dataset.scroll = c.title;
      c.items.forEach(it => {
        shelfItems.set(cardKey(it, c.title), it); r.appendChild(gameCard(it, c.title));
      });
      // arrows at the edges, only on the sides where there is more to see
      const box = el('div', 'sbox'); box.appendChild(r);
      const arrow = (dir, name, icon) => {
        const b = el('button', 'sarrow ' + name); b.hidden = true;
        b.appendChild(el('span', '', icon));
        b.setAttribute('aria-label', `${dir > 0 ? 'More' : 'Previous'} games: ${c.title}`);
        const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
        b.onclick = () => r.scrollBy({ left: dir * r.clientWidth * 0.8, behavior: calm ? 'auto' : 'smooth' });
        box.appendChild(b); return b;
      };
      const prev = arrow(-1, 'prev', '‹'), next = arrow(1, 'next', '›');
      const edges = () => { prev.hidden = r.scrollLeft < 8; next.hidden = r.scrollLeft + r.clientWidth > r.scrollWidth - 8; };
      r.onscroll = edges;
      new ResizeObserver(edges).observe(r);            // also runs once as soon as the row is on screen
      w.appendChild(box);
      return w;
    },
    claimbar(c) { const w = el('div', 'claimbar'); w.appendChild(el('span', '', c.text)); w.appendChild(button({ label: c.label, act: c.act })); return w; },
    housenote(c) { const w = el('div', 'housenote'); w.appendChild(el('span', '', c.text)); w.appendChild(button({ label: c.label, cls: 'ghost', act: c.act })); return w; },
    mission(c) { const w = el('div', 'mission'); w.appendChild(el('span', '', '🎲')); w.appendChild(el('p', '', c.text)); return w; },
    hero(c) {
      const w = el('div', 'hero');
      const img = el('img'); img.src = c.art; img.alt = ''; img.onerror = () => img.remove(); w.appendChild(img);
      const t = el('div', 'herotext'); t.appendChild(el('h1', '', c.text)); t.appendChild(el('p', '', c.sub)); w.appendChild(t);
      return w;
    },
    // a labelled dropdown that acts as soon as something is picked
    pick(c) {
      const w = el('label', 'pick'); w.appendChild(el('span', '', c.label));
      const s = el('select');
      c.items.forEach(it => { const o = el('option', '', it.label); o.value = it.value; s.appendChild(o); });
      s.value = c.value; s.onchange = () => act(Object.assign({}, c.act, { [c.name]: s.value }));
      w.appendChild(s); return w;
    },
    packsbtn() {
      const b = el('button', 'btn ghost', '📚 Content packs'); b.onclick = openPacks;
      if (role !== 'engine') b.hidden = true;          // packs live on the screen that runs the games
      return b;
    },
    form(c) {
      const f = el('form', 'form');
      c.fields.forEach(fd => {
        const key = c.key + ':' + fd.name;
        const row = el('div', 'field');
        if (fd.label) row.appendChild(el('span', 'flabel', fd.label));
        if (fd.type === 'checks') {
          const box = el('div', 'checks');
          if (!fd.items.length) box.appendChild(el('span', 'muted', fd.empty || 'Nothing'));
          fd.items.forEach(it => {
            const l = el('label', 'check');
            const i = el('input'); i.type = 'checkbox'; i.value = it.value; i.dataset.k = key + ':' + it.value; i.name = fd.name;
            l.appendChild(i);
            const s = el('span', '', it.label); if (it.color) s.style.borderLeft = `6px solid ${it.color}`;
            l.appendChild(s);
            box.appendChild(l);
          });
          row.appendChild(box);
        } else if (fd.type === 'select') {
          const s = el('select'); s.name = fd.name; s.dataset.k = key;
          fd.items.forEach(it => { const o = el('option', '', it.label); o.value = it.value; s.appendChild(o); });
          row.appendChild(s);
        } else {
          const i = el('input'); i.name = fd.name; i.dataset.k = key;
          i.type = fd.type === 'number' ? 'number' : 'text';
          if (fd.type === 'number') { i.inputMode = 'numeric'; if (fd.min != null) i.min = fd.min; if (fd.max != null) i.max = fd.max; i.value = fd.value != null ? fd.value : ''; }
          if (fd.max && fd.type !== 'number') i.maxLength = fd.max;
          i.placeholder = fd.placeholder || ''; i.autocomplete = 'off';
          if (fd.autofocus) i.dataset.autofocus = '1';
          if (fd.upper) { i.autocapitalize = 'characters'; i.classList.add('codeinput'); i.oninput = () => { i.value = i.value.toUpperCase(); }; }
          if (fd.remember) { i.value = localStorage.getItem(fd.remember) || ''; i.dataset.remember = fd.remember; }
          row.appendChild(i);
        }
        f.appendChild(row);
      });
      const sb = el('button', 'btn primary', c.submit.label); sb.type = 'submit';
      if (c.submit.disabled) sb.disabled = true;
      f.appendChild(sb);
      f.onsubmit = (e) => {
        e.preventDefault();
        const values = {};
        c.fields.forEach(fd => {
          if (fd.type === 'checks') values[fd.name] = [...f.querySelectorAll(`input[name="${fd.name}"]:checked`)].map(i => i.value);
          else { const v = f.elements[fd.name].value; values[fd.name] = fd.type === 'number' ? Number(v || 0) : v; }
        });
        f.querySelectorAll('[data-remember]').forEach(i => { if (i.value.trim()) localStorage.setItem(i.dataset.remember, i.value.trim()); });
        if (c.clear !== false) f.querySelectorAll('input[type=text]:not([data-remember])').forEach(i => { i.value = ''; });
        act(c.submit.act, { values });
      };
      return f;
    },
    list(c) {
      const w = el('div', 'list');
      if (c.title) w.appendChild(el('div', 'ctitle', c.title));
      c.items.forEach(it => {
        const r = el('div', 'li ' + (it.cls || ''));
        if (it.color) r.style.setProperty('--c', it.color);
        const m = el('div', 'main'); m.appendChild(el('div', 'txt', it.text)); if (it.sub) m.appendChild(el('div', 'sub', it.sub));
        r.appendChild(m);
        if (it.right != null) r.appendChild(el('div', 'right', it.right));
        w.appendChild(r);
      });
      if (!c.items.length && c.empty) w.appendChild(el('div', 'muted', c.empty));
      return w;
    },
    players(c) {
      const w = el('div', 'players');
      c.items.forEach(it => {
        const p = el('div', 'chip ' + (it.cls || ''));
        p.style.setProperty('--c', it.color || '#888');
        p.appendChild(el('span', 'dot'));
        p.appendChild(el('span', 'nm', it.name));
        if (it.badge) p.appendChild(el('span', 'badge', it.badge));
        if (it.sub) p.appendChild(el('span', 'psub', it.sub));
        if (it.x && IS_TV) {
          const x = el('button', 'px', '✕');
          x.title = 'Remove';
          x.onclick = (e) => { e.stopPropagation(); if (!it.xconfirm || confirm(it.xconfirm)) act(it.x); };
          p.appendChild(x);
        }
        w.appendChild(p);
      });
      if (!c.items.length && c.empty) w.appendChild(el('div', 'muted', c.empty));
      return w;
    },
    timer(c) {
      const w = el('div', 'timer' + (c.big ? ' bigtimer' : ''));
      if (c.label) w.appendChild(el('span', 'tl', c.label));
      const s = el('span', 'tv'); s.dataset.ends = c.endsAt; w.appendChild(s);
      return w;
    },
    grid(c) {
      const w = el('div', 'lgrid');
      const store = 'pn_cross_' + (c.key || '');
      let crossed = new Set(JSON.parse(localStorage.getItem(store) || '[]'));
      if (c.hint) w.appendChild(el('div', 'ctitle', c.hint));
      const g = el('div', 'lg');
      c.items.forEach(name => {
        const t = el('div', 'lcell' + (crossed.has(name) ? ' crossed' : '') + (c.highlight === name ? ' hl' : ''), name);
        if (c.toggle) t.onclick = () => {
          crossed.has(name) ? crossed.delete(name) : crossed.add(name);
          t.classList.toggle('crossed');
          localStorage.setItem(store, JSON.stringify([...crossed]));
        };
        g.appendChild(t);
      });
      w.appendChild(g);
      return w;
    },
    qr(c) {
      const w = el('div', 'qr' + (c.small ? ' small' : ''));
      if (c.label) w.appendChild(el('div', 'qrlabel', c.label));
      const box = el('div', 'qrbox'); const q = safeSvg(c.svg); if (q) box.appendChild(q);
      w.appendChild(box);
      if (c.code) { const k = el('div', 'qrcode'); k.appendChild(el('span', 'ql', 'CODE')); k.appendChild(el('span', 'qc', c.code)); w.appendChild(k); }
      if (c.url) w.appendChild(el('div', 'qrurl', c.url));
      return w;
    },
    bomb(c) {
      const w = el('div', 'bombwrap');
      const b = el('div', 'bomb', '💣');
      b.style.animationDuration = (1.1 - 0.9 * (c.intensity || 0)).toFixed(2) + 's';
      w.appendChild(b);
      if (c.holder) { const n = el('div', 'holder', c.holder); n.style.color = c.color || '#fff'; w.appendChild(n); }
      return w;
    },
    boom(c) { const w = el('div', 'boom'); w.appendChild(el('div', 'bang', '💥')); w.appendChild(el('div', 'text', c.text)); if (c.sub) w.appendChild(el('div', 'sub', c.sub)); return w; },
    // The Inside Job: the five jobs, how many people each takes, and how they went
    jobs(c) {
      const w = el('div', 'jobs');
      c.items.forEach((j, i) => {
        const d = el('div', 'job ' + j.state);
        d.appendChild(el('b', '', j.state === 'good' ? '💰' : j.state === 'bad' ? '🚨' : String(j.size)));
        d.appendChild(el('span', '', `${i + 1}. ${j.name}`));
        d.appendChild(el('small', '', j.state === 'good' || j.state === 'bad' ? (j.bad ? `${j.bad} sabotage${j.bad > 1 ? 's' : ''}` : 'clean') : `${j.size} people${j.hard ? ', fails with 2' : ''}`));
        w.appendChild(d);
      });
      return w;
    },
    // Settle Down: your goods as little cards
    goods(c) {
      const w = el('div', 'goods');
      w.appendChild(el('div', 'ctitle', c.title));
      const r = el('div', 'grow');
      c.items.forEach(g => { const d = el('div', 'good' + (g.n ? '' : ' none')); d.style.setProperty('--c', g.c); d.setAttribute('aria-label', `${g.n} ${g.name}`); d.appendChild(el('span', '', g.icon)); d.appendChild(el('b', '', String(g.n))); r.appendChild(d); });
      w.appendChild(r); return w;
    },
    // Settle Down: the hex map, drawn as SVG
    hexes(c) {
      const S = (tag, at, text) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); Object.entries(at || {}).forEach(([k, v]) => e.setAttribute(k, v)); if (text != null) e.textContent = text; return e; };
      const tap = (e, a, label) => { e.setAttribute('role', 'button'); e.setAttribute('tabindex', '0'); e.setAttribute('aria-label', label); e.onclick = () => act(a); e.onkeydown = (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); act(a); } }; };
      const svg = S('svg', { class: 'hexes', viewBox: `${-c.w / 2} ${-c.h / 2} ${c.w} ${c.h}` });
      const hex = (x, y, r) => Array.from({ length: 6 }, (_, k) => { const a = Math.PI / 180 * (60 * k - 90); return `${(x + r * Math.cos(a)).toFixed(3)},${(y + r * Math.sin(a)).toFixed(3)}`; }).join(' ');
      c.tiles.forEach(t => svg.appendChild(S('polygon', { points: hex(t.x, t.y, 1.16), class: 'hshore' })));
      c.docks.forEach(d => {
        [d.a, d.b].forEach(p => svg.appendChild(S('line', { x1: d.x, y1: d.y, x2: p[0], y2: p[1], class: 'hpier' })));
        svg.appendChild(S('circle', { cx: d.x, cy: d.y, r: 0.32, class: 'hdock' }));
        svg.appendChild(S('text', { x: d.x, y: d.y - 0.06, class: 'hdi' }, d.icon)); svg.appendChild(S('text', { x: d.x, y: d.y + 0.17, class: 'hdt' }, d.text));
      });
      c.tiles.forEach((t, i) => {
        const g = S('g', { class: 'htile' + (t.lit ? ' lit' : '') + (t.act ? ' tap' : '') + (t.off ? ' off' : '') + (t.sel ? ' sel' : '') });
        g.appendChild(S('polygon', { points: hex(t.x, t.y, 0.965), fill: t.c }));
        g.appendChild(S('text', { x: t.x, y: t.y - 0.4, class: 'hicon' }, t.icon));
        if (t.num) {
          const hot = t.num === 6 || t.num === 8;
          g.appendChild(S('circle', { cx: t.x, cy: t.y + 0.3, r: 0.31, class: 'hnum' }));
          g.appendChild(S('text', { x: t.x, y: t.y + 0.28, class: 'hn' + (hot ? ' hot' : '') }, t.num));
          g.appendChild(S('text', { x: t.x, y: t.y + 0.5, class: 'hdots' + (hot ? ' hot' : '') }, '•'.repeat(6 - Math.abs(7 - t.num))));
        }
        if (t.raccoon) { g.appendChild(S('circle', { cx: t.x, cy: t.y + 0.28, r: 0.36, class: 'hrac' })); g.appendChild(S('text', { x: t.x, y: t.y + 0.3, class: 'hraci' }, '🦝')); }
        if (t.act) tap(g, t.act, `Hex ${i + 1}, number ${t.num || 'none'}`);
        svg.appendChild(g);
      });
      const line = (l, at) => { const [x1, y1, x2, y2] = l, k = 0.14; return S('line', Object.assign({ x1: x1 + (x2 - x1) * k, y1: y1 + (y2 - y1) * k, x2: x2 - (x2 - x1) * k, y2: y2 - (y2 - y1) * k }, at)); };
      c.trails.forEach(t => { svg.appendChild(line(t.l, { class: 'htrail back' })); svg.appendChild(line(t.l, { class: 'htrail', stroke: t.c })); });
      c.homes.forEach(h => {
        const pts = h.town ? [[-0.34, 0.24], [-0.34, -0.06], [-0.17, -0.22], [0, -0.06], [0, -0.2], [0.17, -0.38], [0.34, -0.2], [0.34, 0.24]] : [[-0.2, 0.2], [-0.2, -0.05], [0, -0.25], [0.2, -0.05], [0.2, 0.2]];
        svg.appendChild(S('polygon', { points: pts.map(([x, y]) => `${h.x + x},${h.y + y}`).join(' '), fill: h.c, class: 'hhome' }));
      });
      c.spots.forEach((p, i) => {
        const g = S('g', { class: 'hspot' + (p.sel ? ' sel' : '') });
        if (p.l) { g.appendChild(line(p.l, { class: 'hhit' })); g.appendChild(line(p.l, { class: 'hglow' })); }
        else { g.appendChild(S('circle', { cx: p.x, cy: p.y, r: 0.42, class: 'hhitc' })); g.appendChild(S('circle', { cx: p.x, cy: p.y, r: 0.19, class: 'hglowc' })); }
        tap(g, p.act, `Spot ${i + 1}`); svg.appendChild(g);
      });
      const w = el('div', 'hexwrap'); w.appendChild(svg); return w;
    },
    // Tycoon Town: a street's picture, big
    street(c) { const w = el('div', 'streetpic'); w.appendChild(picture(c.pic)); w.appendChild(el('b', '', c.text)); if (c.sub) w.appendChild(el('span', '', c.sub)); if (c.color) w.style.setProperty('--g', c.color); return w; },
    citymark(c) { const w = el('div', 'citymark'); w.appendChild(el('span', '', c.icon)); w.appendChild(el('b', '', c.text)); return w; },
    // one big die with real pips; it tumbles for a moment after each roll (timed from the roll, so redraws don't restart it)
    bigdie(c) {
      const w = el('div', 'bigdie'); w.style.setProperty('--c', c.color || '#fff');
      const d = el('div', 'bdie'), on = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] }[c.value] || [];
      for (let i = 0; i < 9; i++) d.appendChild(el('i', on.includes(i) ? 'pip' : ''));
      d.style.animationDelay = -Math.max(0, Date.now() + offset - c.at) + 'ms';
      w.appendChild(d); w.appendChild(el('div', 'bdl', c.label));
      return w;
    },
    dice(c) {
      const faces = ['', '⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];
      const w = el('div', 'dice' + (c.big ? ' big' : ''));
      (c.values || []).forEach(v => w.appendChild(el('span', 'die', faces[v] || '?')));
      if (c.label) w.appendChild(el('span', 'dl', c.label));
      return w;
    },
    row(c) {
      const w = el('div', 'row');
      c.children.forEach(col => { const d = el('div', 'col'); renderInto(d, col); w.appendChild(d); });
      return w;
    },
    card(c) { const w = el('div', 'card ' + (c.cls || '')); if (c.color) w.style.setProperty('--c', c.color); renderInto(w, c.children); return w; },
    board(c) {
      const w = el('div', 'board');
      const N = c.spaces.length / 4;                   // spaces per side
      const pos = (i) => i <= N ? [N, N - i] : i <= 2 * N ? [2 * N - i, 0] : i <= 3 * N ? [0, i - 2 * N] : [i - 3 * N, N];
      c.spaces.forEach((s, i) => {
        const [r, col] = pos(i);
        const cell = el('div', 'sp ' + s.kind + (s.mortgaged ? ' mort' : '') + (i % N === 0 ? ' corner' : '') + (c.highlight === i ? ' hl' : '') + (s.owner ? ' owned' : ''));
        cell.style.gridRow = r + 1; cell.style.gridColumn = col + 1;
        if (s.group) {
          const band = el('div', 'band'); band.style.setProperty('--g', s.group);
          if (s.houses >= 5) band.appendChild(el('i', 'hotel')); else for (let h = 0; h < s.houses; h++) band.appendChild(el('i', 'house'));
          cell.appendChild(band);
        }
        if (s.pic) { cell.classList.add('pic'); cell.appendChild(picture(s.pic)); }
        else if (s.icon) cell.appendChild(el('div', 'sicon', s.icon));
        cell.appendChild(el('div', 'sname', s.name));
        if (s.note) cell.appendChild(el('div', 'sprice', s.note));
        if (s.price) cell.appendChild(el('div', 'sprice', '$' + s.price));
        // sold: a ribbon in the owner's colour with their piece on it
        if (s.owner) { const o = el('div', 'owner'); o.style.setProperty('--o', s.owner.c); o.appendChild(el('span', '', s.owner.p)); o.appendChild(el('b', '', s.owner.rent)); cell.appendChild(o); }
        const tk = el('div', 'tokens n' + Math.min(4, (s.tokens || []).length));
        (s.tokens || []).forEach(t => { const d = el('span', 'tok' + (t.now ? ' now' : ''), t.p); d.style.setProperty('--o', t.c); tk.appendChild(d); });
        cell.appendChild(tk);
        w.appendChild(cell);
      });
      const mid = el('div', 'bcenter');
      renderInto(mid, c.center || []);
      w.appendChild(mid);
      return w;
    },
    cards(c) {
      // Word Spies grid: revealed cards show their colour; clue-givers also see the secret key
      const g = el('div', 'wcards');
      g.style.gridTemplateColumns = `repeat(${c.cols || 5}, 1fr)`;
      c.items.forEach(it => {
        const cls = 'wcard' + (it.reveal ? ' rev rev-' + it.reveal : '') + (it.key ? ' key-' + it.key : '') + (it.act ? ' live' : '');
        const card = el(it.act ? 'button' : 'div', cls);
        card.appendChild(el('span', 'ww' + (it.label.length > 7 ? ' long' : ''), it.label));
        if (it.reveal === 'trap' || (!it.reveal && it.key === 'trap')) card.appendChild(el('span', 'wi', '💀'));
        if (it.act) card.onclick = () => { if (it.confirm && !confirm(it.confirm)) return; act(it.act); };
        g.appendChild(card);
      });
      return g;
    },
    seg(c) {
      // labelled row of options; the selected one is highlighted
      const w = el('div', 'seg');
      if (c.label) w.appendChild(el('div', 'seglabel', c.label));
      const r = el('div', 'segopts');
      c.items.forEach(it => {
        const b = el('button', 'segopt' + (it.selected ? ' on' : ''));
        b.appendChild(el('span', 'segt', it.label));
        if (it.sub) b.appendChild(el('span', 'segs', it.sub));
        b.setAttribute('aria-pressed', it.selected ? 'true' : 'false');
        if (it.act) b.onclick = () => act(it.act);
        r.appendChild(b);
      });
      w.appendChild(r);
      return w;
    },
    // A card table seen from above: players seated around a padded rail, their chips on the felt in
    // front of them, bets further in, the pot in the middle. The viewer's own seat (me: true) is at the bottom.
    table(c) {
      const w = el('div', 'pt');
      const rail = el('div', 'pt-rail'); const felt = el('div', 'pt-felt');
      felt.appendChild(el('div', 'pt-line'));
      felt.appendChild(el('div', 'pt-logo', 'PARTY NIGHT'));
      rail.appendChild(felt); w.appendChild(rail);
      const seats = c.seats.slice();
      const meAt = seats.findIndex(x => x.me);
      if (meAt > 0) seats.push(...seats.splice(0, meAt));
      const n = seats.length;
      // ellipse radii (in % of the box) for the seat ring; stacks and bets sit further in
      const RX = 46, RY = IS_TV ? 44 : 45;
      const at = (a, k) => ({ left: (50 + RX * k * Math.cos(a)) + '%', top: (50 + RY * k * Math.sin(a)) + '%' });
      seats.forEach((st, i) => {
        const a = Math.PI / 2 + (i * 2 * Math.PI) / n;
        const seat = el('div', 'pt-seat' + (st.turn ? ' turn' : '') + (st.dim ? ' dim' : '') + (st.me ? ' me' : ''));
        Object.assign(seat.style, at(a, 1)); seat.style.setProperty('--c', st.color || '#888');
        seat.appendChild(el('div', 'pt-av', (st.name || '?').trim().charAt(0).toUpperCase()));
        const info = el('div', 'pt-info');
        info.appendChild(el('div', 'pt-nm', st.name));
        info.appendChild(el('div', 'pt-amt', fmtNum(st.chips)));
        seat.appendChild(info);
        if (st.tags) seat.appendChild(el('div', 'pt-tag', st.tags));
        w.appendChild(seat);
        // the player's own chips, on the felt just inside the rail
        if (st.chips > 0) { const sk = el('div', 'pt-stack'); Object.assign(sk.style, at(a, IS_TV ? 0.74 : 0.8)); sk.appendChild(chipPile(st.chips, 4)); w.appendChild(sk); }
        if (st.dealer) { const d = el('div', 'pt-dealer', 'DEALER'); Object.assign(d.style, at(a + (Math.PI / n) * 0.55, 0.7)); w.appendChild(d); }
        if (st.bet) {
          const b = el('div', 'pt-bet'); Object.assign(b.style, at(a, IS_TV ? 0.47 : 0.6));
          b.appendChild(chipPile(st.bet, 3)); b.appendChild(el('span', 'pt-bval', fmtNum(st.bet)));
          w.appendChild(b);
        }
      });
      const mid = el('div', 'pt-pot');
      if (c.center) {
        if (c.center.label) mid.appendChild(el('div', 'pt-plabel', c.center.label));
        if (c.center.amount) mid.appendChild(chipPile(c.center.amount, 6, true));
        if (c.center.amount != null) mid.appendChild(el('div', 'pt-pval', fmtNum(c.center.amount)));
        if (c.center.text) mid.appendChild(el('div', 'pt-ptext', c.center.text));
        if (c.center.sub) mid.appendChild(el('div', 'pt-psub', c.center.sub));
        if (c.center.total && IS_TV) mid.appendChild(el('div', 'pt-psub', c.center.total));
      }
      w.appendChild(mid);
      return w;
    },
    // Prize wheel. The server decides where it lands; the spin is timed from the server clock, so it
    // carries on smoothly even if the screen redraws mid-spin.
    wheel(c) {
      const w = el('div', 'wheelwrap' + (c.cls ? ' ' + c.cls : ''));
      const n = c.items.length, seg = 360 / n;
      const disc = el('div', 'wheel');
      disc.style.background = 'conic-gradient(' + c.items.map((it, i) => `${it.color} ${i * seg}deg ${(i + 1) * seg}deg`).join(',') + ')';
      c.items.forEach((it, i) => {
        const lab = el('div', 'wlabel', it.label);
        lab.style.transform = `rotate(${i * seg + seg / 2}deg)`;
        disc.appendChild(lab);
      });
      // land with the target's slice under the pointer at the top: 6 full turns plus the offset
      const end = 360 * 6 + (360 - (c.target * seg + seg / 2));
      const elapsed = Math.max(0, (Date.now() + offset) - c.at);
      disc.style.setProperty('--end', end + 'deg');
      disc.style.animation = `wheelspin ${c.ms}ms cubic-bezier(.12,.62,.08,1) ${-elapsed}ms forwards`;
      w.appendChild(disc);
      w.appendChild(el('div', 'wpointer'));
      w.appendChild(el('div', 'whub', '🎡'));
      return w;
    },
    // letter grid for Letter Hunt
    lgrid(c) {
      const g = el('div', 'lgrid' + (c.big ? ' big' : ''));
      g.style.gridTemplateColumns = `repeat(${c.size}, 1fr)`;
      const tiles = c.letters.map(l => { const t = el('div', 'ltile' + (l.length > 1 ? ' qu' : ''), l === 'QU' ? 'Qu' : l); g.appendChild(t); return t; });
      return c.act ? swipeGrid(c, g, tiles) : g;
    },
    // Lineup board: 10×10 card faces with team chips on top
    cboard(c) {
      const g = el('div', 'cboard' + (c.big ? ' big' : ''));
      c.cells.forEach(cell => {
        const d = el(cell.act ? 'button' : 'div', 'cbcell' + (cell.red ? ' red' : '') + (cell.corner ? ' corner' : '') + (cell.hl ? ' hl' : '') + (cell.last ? ' last' : ''));
        d.appendChild(el('span', 'cbl', cell.label));
        if (cell.chip) { const ch = el('span', 'cbchip' + (cell.locked ? ' locked' : '')); ch.style.setProperty('--cc', cell.chip); d.appendChild(ch); }
        if (cell.mark) d.appendChild(el('span', 'cbmark', cell.mark));
        if (cell.act) d.onclick = () => act(cell.act);
        g.appendChild(d);
      });
      return g;
    },
    // a fanned hand of playing cards
    hand(c) {
      const w = el('div', 'phand' + (c.big ? ' big' : '') + (c.dim ? ' dim' : ''));
      c.items.forEach(it => {
        const b = el(it.act ? 'button' : 'div', 'pcard' + (it.red ? ' red' : '') + (it.down ? ' down' : '') + (it.old ? ' old' : '') + (it.selected ? ' sel' : ''));
        b.appendChild(el('span', 'pcl', it.label));
        if (it.sub) b.appendChild(el('span', 'pcs', it.sub));
        if (it.act) b.onclick = () => act(it.act);
        w.appendChild(b);
      });
      return w;
    },
    // roulette betting layout: landscape on the TV, upright on phones
    // Ludo: a 15 × 15 board; corners are bases, the cross is the track, the middle is home
    ludo(c) {
      const w = el('div', 'ludo');
      const pct = (v) => (v / 15 * 100) + '%';
      const used = new Set(c.corners);
      [[0, 0], [9, 0], [9, 9], [0, 9]].forEach(([x, y], k) => {
        const b = el('div', 'lbase' + (used.has(k) ? '' : ' empty') + (c.turn === k ? ' turn' : ''));
        b.style.left = pct(x); b.style.top = pct(y); b.style.setProperty('--c', c.colors[k]);
        const inner = el('div', 'lbin');
        if (c.names && c.names[k]) inner.appendChild(el('span', 'lname', c.names[k]));
        b.appendChild(inner);
        w.appendChild(b);
      });
      const mid = el('div', 'lhome');
      mid.style.background = `conic-gradient(from -45deg, ${c.colors[1]} 0 90deg, ${c.colors[2]} 90deg 180deg, ${c.colors[3]} 180deg 270deg, ${c.colors[0]} 270deg 360deg)`;
      w.appendChild(mid);
      c.cells.forEach(cell => {
        const d = el('div', 'lcell' + (cell.lane ? ' lane' : '') + (cell.start ? ' start' : '') + (cell.safe && !cell.start ? ' safe' : ''));
        d.style.left = pct(cell.x); d.style.top = pct(cell.y);
        if (cell.c !== null && cell.c !== undefined) d.style.setProperty('--c', c.colors[cell.c]);
        if (cell.safe && !cell.start) d.textContent = '★';
        w.appendChild(d);
      });
      // tokens sharing a square are nudged apart so all stay visible
      const at = {};
      c.tokens.forEach(t => { const k = t.x + ',' + t.y; (at[k] = at[k] || []).push(t); });
      Object.values(at).forEach(group => group.forEach((t, j) => {
        const off = group.length > 1 ? [[-0.18, -0.18], [0.18, 0.18], [0.18, -0.18], [-0.18, 0.18]][j % 4] : [0, 0];
        const d = el(t.act ? 'button' : 'div', 'ltok' + (t.hl ? ' hl' : '') + (t.last ? ' last' : '') + (group.length > 1 ? ' small' : ''));
        d.style.left = pct(t.x + off[0]); d.style.top = pct(t.y + off[1]); d.style.setProperty('--c', t.c);
        d.appendChild(el('span', 'ln', t.label));
        if (t.n) d.appendChild(el('span', 'lx', '×' + t.n));
        if (t.act) { d.onclick = () => act(t.act); d.setAttribute('aria-label', 'Move token ' + t.label); }
        w.appendChild(d);
      }));
      return w;
    },
    rboard(c) {
      const g = el('div', 'rboard' + (IS_TV ? ' wide' : ' tall'));
      const put = (cell, col, row, cs = 1, rs = 1) => {
        const b = el(cell.act ? 'button' : 'div', 'rcell ' + (cell.cls || '') + (cell.win ? ' win' : ''));
        b.style.gridColumn = `${col} / span ${cs}`; b.style.gridRow = `${row} / span ${rs}`;
        b.appendChild(el('span', 'rl', cell.label));
        if (cell.chips && cell.chips.length) {
          const tot = cell.chips.reduce((a, x) => a + x.amt, 0);
          const ch = el('span', 'rchip' + (cell.chips.some(x => x.mine) ? ' mine' : ''), fmtNum(tot));
          ch.style.setProperty('--cc', (cell.chips.find(x => x.mine) || cell.chips[0]).color);
          if (cell.chips.length > 1) ch.classList.add('multi');
          b.appendChild(ch);
        }
        if (cell.act) b.onclick = () => act(cell.act);
        g.appendChild(b);
      };
      if (IS_TV) {
        put(c.zero, 1, 1, 1, 3);
        c.nums.forEach((cell, i) => { const n = i + 1; put(cell, 2 + Math.floor((n - 1) / 3), 3 - ((n - 1) % 3)); });
        put(c.cols[2], 14, 1); put(c.cols[1], 14, 2); put(c.cols[0], 14, 3);
        c.dozens.forEach((cell, i) => put(cell, 2 + i * 4, 4, 4));
        c.outs.forEach((cell, i) => put(cell, 2 + i * 2, 5, 2));
      } else {
        put(c.zero, 1, 1, 3);
        c.nums.forEach((cell, i) => { const n = i + 1; put(cell, 1 + ((n - 1) % 3), 2 + Math.floor((n - 1) / 3)); });
        c.cols.forEach((cell, i) => put(cell, 1 + i, 14));
        c.dozens.forEach((cell, i) => put(cell, 1 + i, 15));
        c.outs.forEach((cell, i) => put(cell, 1 + (i % 3), 16 + Math.floor(i / 3)));
      }
      return g;
    },
    spacer() { return el('div', 'spacer'); },
  };

  // The QR code arrives as SVG text. Never insert it as HTML: parse it as SVG and copy over only
  // drawing elements and plain attributes, so nothing in it could ever run code.
  const SVG_TAGS = new Set(['svg', 'circle', 'path', 'rect', 'g', 'ellipse']);
  const SVG_ATTRS = new Set(['viewBox', 'role', 'aria-label', 'r', 'cx', 'cy', 'x', 'y', 'width', 'height', 'rx', 'ry', 'd', 'fill', 'stroke', 'stroke-width', 'opacity']);
  function safeSvg(text) {
    if (typeof text !== 'string' || !text) return null;
    const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
    const copy = (n) => {
      if (n.nodeType !== 1 || !SVG_TAGS.has(n.localName) || n.namespaceURI !== SVGNS) return null;
      const e = document.createElementNS(SVGNS, n.localName);
      for (const a of n.attributes) {
        if (!SVG_ATTRS.has(a.name)) continue;
        if (/url\s*\(|javascript:|expression/i.test(a.value)) continue;
        e.setAttribute(a.name, a.value);
      }
      for (const ch of n.childNodes) { const k = copy(ch); if (k) e.appendChild(k); }
      return e;
    };
    return copy(doc.documentElement);
  }

  const fmtNum = (n) => Number(n || 0).toLocaleString('en-US');
  // Casino chips drawn in SVG: each chip has a coloured top, white edge inserts and visible thickness.
  // Values: 1 white, 5 red, 25 green, 100 blue, 500 purple, 1000 gold.
  const DENOMS = [[1000, '#d8a530', '#8a6414'], [500, '#7d3cb5', '#4a1f72'], [100, '#2f5d9e', '#193661'], [25, '#1f9a55', '#0f5a30'], [5, '#d0312d', '#7d1614'], [1, '#ecebe6', '#9d9b93']];
  const SVGNS = 'http://www.w3.org/2000/svg';
  const sv = (tag, attrs) => { const e = document.createElementNS(SVGNS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };
  function chipPile(amount, maxStacks, big) {
    let left = Math.max(0, Math.floor(amount || 0));
    const stacks = [];
    // like a real table: use chips small enough that the stacks have some height
    const biggest = (DENOMS.find(([v]) => left / v >= 6) || DENOMS[DENOMS.length - 1])[0];
    for (const [v, top, side] of DENOMS) {
      if (v > biggest) continue;
      if (stacks.length >= maxStacks) break;
      const k = Math.floor(left / v); if (!k) continue;
      left -= k * v;
      stacks.push({ top, side, count: Math.min(k, big ? 12 : 8) });
    }
    if (!stacks.length && amount > 0) stacks.push({ top: DENOMS[5][1], side: DENOMS[5][2], count: 1 });
    const R = 10, RY = 4.2, T = 2.6, GAP = 2;                        // chip radius, squash, thickness
    const tallest = Math.max(1, ...stacks.map(x => x.count));
    // stacks in a little cluster: two rows when there are many
    const perRow = stacks.length > 3 ? Math.ceil(stacks.length / 2) : stacks.length;
    const W = perRow * (2 * R + GAP) + 4, rows = Math.ceil(stacks.length / perRow);
    const H = tallest * T + 2 * RY + 4 + (rows - 1) * (RY * 2 + 3);
    const svg = sv('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chips' + (big ? ' lg' : ''), width: W * (big ? 1.5 : 1.1), height: H * (big ? 1.5 : 1.1) });
    stacks.forEach((st, i) => {
      const row = Math.floor(i / perRow), col = i % perRow;
      const cx = 2 + R + col * (2 * R + GAP) + (row ? R * 0.6 : 0);
      const base = H - 2 - RY - (rows - 1 - row) * (RY * 2 + 3);
      for (let j = 0; j < st.count; j++) {
        const y = base - j * T, jit = ((i * 7 + j * 13) % 5 - 2) * 0.25;   // a tiny wobble so stacks look hand-placed
        const g = sv('g', {});
        g.appendChild(sv('ellipse', { cx: cx + jit, cy: y + T, rx: R, ry: RY, fill: st.side }));
        g.appendChild(sv('rect', { x: cx + jit - R, y, width: 2 * R, height: T, fill: st.side }));
        for (const dx of [-0.72, -0.2, 0.32, 0.8]) g.appendChild(sv('rect', { x: cx + jit + dx * R - 1.2, y: y + 0.4, width: 2.4, height: T - 0.6, fill: '#fff', opacity: 0.85 }));
        g.appendChild(sv('ellipse', { cx: cx + jit, cy: y, rx: R, ry: RY, fill: st.top }));
        g.appendChild(sv('ellipse', { cx: cx + jit, cy: y, rx: R * 0.78, ry: RY * 0.78, fill: 'none', stroke: '#fff', 'stroke-width': 1.3, 'stroke-dasharray': '2.6 2.4', opacity: 0.9 }));
        g.appendChild(sv('ellipse', { cx: cx + jit, cy: y, rx: R * 0.5, ry: RY * 0.5, fill: '#fff', opacity: 0.18 }));
        svg.appendChild(g);
      }
    });
    return svg;
  }

  const picture = (p) => window.PNStreets.draw(p.city, p.n, p.line);
  function renderInto(parent, comps) {
    (comps || []).forEach(c => {
      if (!c) return;
      const f = C[c.t];
      if (f) parent.appendChild(f(c));
    });
  }

  // ---------- the TV's right-hand sidebar ----------
  let sideJSON = '', sideKey = null, sideOpen = true;
  function renderSide(side) {
    let a = document.getElementById('side'), tab = document.getElementById('sidetab');
    if (!side || !IS_TV) { if (a) a.remove(); if (tab) tab.remove(); sideJSON = ''; document.body.classList.remove('hasside'); return; }
    if (side.key !== sideKey) { sideKey = side.key; sideOpen = !side.hide; }   // a new game decides; after that, the buttons do
    if (!a) {
      a = el('aside'); a.id = 'side'; a.setAttribute('aria-label', 'Join and settings'); document.body.insertBefore(a, root);
      tab = el('button', 'castbtn sidetab'); tab.id = 'sidetab'; tab.onclick = () => setSide(true); toolbar.insertBefore(tab, toolbar.querySelector('.castbtn, .mute'));
    }
    const j = JSON.stringify(side) + role;
    if (j !== sideJSON) {                              // untouched while it stays the same, so an open dropdown isn't closed
      sideJSON = j;
      a.replaceChildren();
      const h = el('button', 'sidehide', 'Hide ›'); h.onclick = () => setSide(false); a.appendChild(h);
      renderInto(a, side.components);
      a.appendChild(el('p', 'muted versions', versionText()));
      tab.textContent = '📱 Join: ' + side.code;
    }
    setSide(sideOpen);
  }
  // which games and which app are running, at the bottom of the sidebar. A plain browser has no app to name.
  let appVersion = null;
  const versionText = () => [window.PartyNightEngine && `Games ${window.PartyNightEngine.version}`, appVersion && `App ${appVersion}`].filter(Boolean).join(' · ');
  if (TV_PAGE && window.partyNight) window.partyNight.info().then(i => {
    appVersion = i && i.app ? i.app + (i.env === 'dev' ? ' dev' : '') : null;
    const p = document.querySelector('#side .versions'); if (p) p.textContent = versionText();
  }).catch(() => {});
  function setSide(on) { sideOpen = on; document.body.classList.toggle('hasside', on); }

  // ---------- the TV reading things out (Mafia's narrator); works offline with the computer's own voices ----------
  let lastSay = null;
  function speak(say) {
    const n = say ? say.n : 0;
    if (lastSay !== null && n && n !== lastSay && IS_TV && !Sound.muted && window.speechSynthesis) {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(say.text); u.rate = 0.92; u.pitch = 0.85; u.lang = 'en-US';
      speechSynthesis.speak(u);
    }
    lastSay = n;
  }

  // ---------- content packs: more questions and words, no code needed ----------
  function savedPacks() { try { const l = JSON.parse(localStorage.getItem('pn_packs') || '[]'); return Array.isArray(l) ? l : []; } catch (e) { return []; } }
  function savePacks(list) {
    try { localStorage.setItem('pn_packs', JSON.stringify(list)); } catch (e) { toast('This browser’s storage is full'); return false; }
    engine.packs.setCustom(list); flush(); return true;
  }
  function openPacks() {
    if (!engine || document.querySelector('.castpanel')) return;
    const P = engine.packs;
    const bg = el('div', 'castbg'), box = el('div', 'castpanel packs');
    box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Content packs');
    const close = () => { bg.remove(); document.removeEventListener('keydown', esc); };
    function esc(e) { if (e.key === 'Escape') close(); }
    document.addEventListener('keydown', esc);
    bg.onclick = (e) => { if (e.target === bg) close(); };
    box.appendChild(el('h2', '', '📚 Content packs'));
    const have = el('div', 'castsec');
    function drawHave() {
      have.replaceChildren(el('h3', '', 'Your packs'));
      const mine = savedPacks();
      if (!mine.length) have.appendChild(el('p', 'muted', 'None yet. The built-in packs are always there; add your own below.'));
      mine.forEach((p, i) => {
        const r = el('div', 'packrow');
        r.appendChild(el('span', '', `${p.name} · ${P.KINDS[p.kind] ? P.KINDS[p.kind].game : p.kind} · ${p.items.length}`));
        const x = el('button', 'btn ghost', 'Remove');
        x.onclick = () => { if (!confirm(`Remove “${p.name}”?`)) return; const l = savedPacks(); l.splice(i, 1); if (savePacks(l)) drawHave(); };
        r.appendChild(x); have.appendChild(r);
      });
    }
    drawHave(); box.appendChild(have);
    const add = el('div', 'castsec');
    add.appendChild(el('h3', '', 'Add your own'));
    const kind = el('select'); kind.setAttribute('aria-label', 'Which game');
    Object.entries(P.KINDS).forEach(([k, v]) => { const o = el('option', '', v.game); o.value = k; kind.appendChild(o); });
    const topic = el('input'); topic.type = 'text'; topic.maxLength = 80; topic.placeholder = 'Topic, e.g. 90s cricket, our office, Bollywood songs'; topic.setAttribute('aria-label', 'Topic');
    const prompt = el('textarea', 'ptext'); prompt.rows = 7; prompt.setAttribute('aria-label', 'Prompt for an AI chatbot');
    const paste = el('textarea', 'ptext'); paste.rows = 5; paste.placeholder = 'Paste the chatbot’s answer here'; paste.setAttribute('aria-label', 'Pack to add');
    const fill = () => { prompt.value = P.prompt(kind.value, topic.value.trim()); };
    kind.onchange = fill; topic.oninput = fill; fill();
    add.appendChild(kind); add.appendChild(topic);
    add.appendChild(el('p', 'muted', '1. Copy this prompt into any AI chatbot. Change it however you like: harder, funnier, in Hindi, about your friends.'));
    add.appendChild(prompt);
    const row = el('div', 'buttons small');
    const cp = el('button', 'btn', 'Copy prompt');
    cp.onclick = async () => { try { await navigator.clipboard.writeText(prompt.value); toast('Copied'); } catch (e) { prompt.select(); document.execCommand('copy'); toast('Copied'); } };
    row.appendChild(cp); add.appendChild(row);
    add.appendChild(el('p', 'muted', '2. Paste the answer and add it. AI gets facts wrong sometimes, so skim it first.'));
    add.appendChild(paste);
    const row2 = el('div', 'buttons small');
    // the Mac app has no Edit menu, and without one macOS doesn't paste on Cmd+V: do it here
    if (window.partyNight) box.addEventListener('keydown', async (e) => {
      if (!e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || e.key.toLowerCase() !== 'v') return;
      e.preventDefault();
      const at = document.activeElement, to = at === topic || at === prompt ? at : paste;
      try {
        let t = await navigator.clipboard.readText(); if (to === topic) t = t.replace(/\s+/g, ' ').slice(0, 80);
        to.focus(); to.setRangeText(t, to.selectionStart, to.selectionEnd, 'end'); to.dispatchEvent(new Event('input', { bubbles: true }));
      } catch (err) { toast('Couldn’t read the clipboard. Update Party Night, then try again.', 5000); }
    });
    const pb = el('button', 'btn', '📋 Paste from clipboard');
    pb.onclick = async () => {
      try {
        const t = await navigator.clipboard.readText();
        if (!t.trim()) return toast('The clipboard is empty. Copy the chatbot’s answer first.', 5000);
        paste.value = t; toast('Pasted. Now press Add pack.');
      } catch (e) { toast(window.partyNight ? 'This version of the app can’t read the clipboard. Update Party Night, then try again.' : 'The browser didn’t allow it. Click in the box and paste there instead.', 6000); paste.focus(); }
    };
    row2.appendChild(pb);
    const ok = el('button', 'btn primary', 'Add pack');
    ok.onclick = () => {
      const got = P.parse(kind.value, paste.value, topic.value.trim());
      if (got.error) { toast(got.error, 6000); return; }
      if (!savePacks(savedPacks().concat([got.pack]))) return;
      paste.value = ''; drawHave();
      toast(`Added “${got.pack.name}”: ${got.pack.items.length} items${got.skipped ? `, ${got.skipped} skipped` : ''}`, 5000);
    };
    row2.appendChild(ok); add.appendChild(row2); box.appendChild(add);
    const done = el('button', 'btn ghost', 'Done'); done.onclick = close; box.appendChild(done);
    bg.appendChild(box); document.body.appendChild(bg);
  }

  // ---------- rulebooks: one file for all games, part of the games bundle, so it works offline ----------
  let books = null, reading = null, gameNow = null;    // reading: the open rulebook { id, close }
  async function openRules(which) {
    if (document.querySelector('.castpanel')) return;
    const bg = el('div', 'castbg'), box = el('div', 'castpanel rules'), from = document.activeElement;
    box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'How to play ' + which.name); box.tabIndex = -1;
    const close = () => { bg.remove(); reading = null; document.removeEventListener('keydown', esc); if (from && from.isConnected) from.focus(); };
    function esc(e) { if (e.key === 'Escape') close(); }
    document.addEventListener('keydown', esc);
    bg.onclick = (e) => { if (e.target === bg) close(); };
    const x = el('button', 'rclose', '✕'); x.setAttribute('aria-label', 'Close'); x.onclick = close; box.appendChild(x);
    box.appendChild(el('h2', '', which.name));
    bg.appendChild(box); document.body.appendChild(bg); box.focus(); reading = { id: which.id, close };
    try { if (!books) books = await (await fetch('/rules.json')).json(); } catch (e) { box.appendChild(el('p', 'muted', 'The rulebook didn’t load. Check the connection and try again.')); return; }
    const b = books[which.id];
    if (!b) { box.appendChild(el('p', 'muted', 'No rulebook for this game yet.')); return; }
    box.appendChild(el('p', 'rgoal', b.goal));
    if (which.house && which.house.length) { const s = el('div', 'castsec rhouse'), l = el('ul'); s.appendChild(el('h3', '', '🏠 House rules at this table')); which.house.forEach(t => l.appendChild(el('li', '', t))); s.appendChild(l); box.appendChild(s); }
    [['You need', b.need], ['Setting up', b.setup], ['How a turn goes', b.turn], ['Scoring', b.scoring], ['Winning', b.win], ['Good to know', b.tips], ['House rules you can choose', b.house]].forEach(([title, list]) => {
      if (!list || !list.length) return;
      const s = el('div', 'castsec'); s.appendChild(el('h3', '', title));
      const l = el(title === 'How a turn goes' ? 'ol' : 'ul'); list.forEach(t => l.appendChild(el('li', '', t))); s.appendChild(l); box.appendChild(s);
    });
    const done = el('button', 'btn primary', 'Got it'); done.onclick = close; box.appendChild(done);
  }

  let wasMyTurn = false, shownTitle = null;
  function render(view) {
    // keep whatever the person was typing / ticking across re-renders
    const saved = {};
    root.querySelectorAll('[data-k]').forEach(i => { saved[i.dataset.k] = i.type === 'checkbox' ? i.checked : i.value; });
    const focused = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.k : null;
    // same screen, new content: stay put. A different screen starts at the top.
    const scroll = view.title === shownTitle ? window.scrollY : 0, rows = {}; shownTitle = view.title;
    root.querySelectorAll('[data-scroll]').forEach(r => { rows[r.dataset.scroll] = r.scrollLeft; });
    root.replaceChildren();
    document.title = view.title && view.title !== 'Party Night' ? view.title + ' · Party Night' : 'Party Night';
    if (view.theme) document.body.dataset.theme = view.theme; else delete document.body.dataset.theme;
    document.body.dataset.palette = view.palette || 'cinema';
    if (view.session) session = view.session;
    const fxN = view.sfx ? view.sfx.n : 0;               // a new game counts from 1 again, so compare for "different"
    if (lastSfx !== null && fxN && fxN !== lastSfx) Sound.play(view.sfx.kind);
    lastSfx = fxN;
    speak(view.say);
    const myTurn = !IS_TV && /your turn/i.test(view.title || '');
    if (myTurn && !wasMyTurn && navigator.vibrate) navigator.vibrate([90, 60, 90]);
    wasMyTurn = myTurn;
    renderSide(view.side);
    renderInto(root, view.components);
    // another game was picked while this phone was reading a rulebook: put it away, so nobody misses the start
    const nowId = view.rules ? view.rules.id : null;
    if (nowId && nowId !== gameNow && reading && reading.id !== nowId) reading.close();
    gameNow = nowId;
    rulesBtn.hidden = !(IS_TV && view.rules); rulesBtn.onclick = () => openRules(view.rules);
    if (!IS_TV && view.rules) { const b = el('button', 'btn ghost rulesbtn', '📖 How to play'); b.onclick = () => openRules(view.rules); root.appendChild(b); }
    refreshPop();
    root.querySelectorAll('[data-scroll]').forEach(r => { if (rows[r.dataset.scroll]) r.scrollLeft = rows[r.dataset.scroll]; });
    root.querySelectorAll('[data-k]').forEach(i => {
      if (!(i.dataset.k in saved)) return;
      if (i.type === 'checkbox') i.checked = saved[i.dataset.k]; else i.value = saved[i.dataset.k];
    });
    const f = focused && root.querySelector(`[data-k="${CSS.escape(focused)}"]`);
    if (f) f.focus(); else if (!IS_TV) { const a = root.querySelector('[data-autofocus]'); if (a && !('ontouchstart' in window)) a.focus(); }
    window.scrollTo(0, scroll);
    tickTimers(); showLanding();
  }

  function tickTimers() {
    const now = Date.now() + offset;
    document.querySelectorAll('[data-ends]').forEach(s => {
      const left = Math.max(0, Math.ceil((Number(s.dataset.ends) - now) / 1000));
      s.textContent = Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0');
      s.parentElement.classList.toggle('low', left <= 10);
    });
  }
  setInterval(tickTimers, 200);
  if (IN_APP && TV_PAGE) {
    const sw = el('button', 'appswitch', '🎮 Play on this phone');
    sw.onclick = () => { setPhoneMode(!showPhone); sw.textContent = showPhone ? '📺 Show TV screen' : '🎮 Play on this phone'; };
    document.body.appendChild(sw);
  }
  connect();
})();
