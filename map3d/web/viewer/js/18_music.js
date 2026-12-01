// ---------------------------------------------------------------- car radio and ambience (Ctrl+G easter egg)
// Procedural music for the car radio, played through the game's audio graph (GX.api.A). Three generative stations:
// synthwave, lo-fi and funk, each with seeded progressions, a look-ahead scheduler and kick ducking. Key N tunes the radio
// (off -> 1 -> 2 -> 3 -> off) but only in a car or kart. On foot the radio is muffled and quiet, and goes silent after a
// while; in a plane or while skydiving it is off. When on foot or driving, distant birds and a faint city rumble play.
(() => {
  if (EMBED) return;
  const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
  const RADIO_CAR = 0.22, RADIO_FOOT = 0.05, FOOT_LIMIT = 35;   // seconds on foot before the muffled radio goes quiet
  const STATIONS = [
    { name: 'NIGHTDRIVE 88.1', kind: 'synth', bpm: [96, 108], mel: 1800, bas: 320 },
    { name: 'DUSTY TAPES 94.7', kind: 'lofi', bpm: [76, 86], mel: 2600, bas: 240 },
    { name: 'CITY FUNK 101.3', kind: 'funk', bpm: [110, 120], mel: 2200, bas: 700 },
  ];
  const R = {
    ctx: null, A: null, api: null, bus: null, duck: null, radioLp: null, radioG: null, amb: null, ambG: null,
    st: 0, station: null, want: 'off', ambT: 0, keyDown: false, footT: 0, birdT: 3,
    timer: null, next: 0, stepN: 0, warned: false,
  };
  const warnOnce = (msg, e) => { if (!R.warned) { R.warned = true; console.warn(msg, e); } };
  const FILT = (c, type, f, q = 0.7) => { const x = c.createBiquadFilter(); x.type = type; x.frequency.value = f; x.Q.value = q; return x; };
  const setP = (p, v, tc) => { try { p.setTargetAtTime(v, R.ctx.currentTime, tc); } catch (e) { /* ignore */ } };

  // ---------------------------------------------------------------- seeded music helpers
  const mulberry = s => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const chord = (m, iv, add) => ({ m, v: iv.map(i => m + i + add) });
  function buildProg(kind, r) {
    const pk = a => a[Math.floor(r() * a.length)];
    if (kind === 'synth') {   // minor-key pads: i-VI-III-VII style loops
      const [deg, q] = pk([
        [[0, 8, 3, 10], ['m', 'M', 'M', 'M']], [[0, 5, 8, 7], ['m', 'm', 'M', 'M']],
        [[0, 10, 8, 10], ['m', 'M', 'M', 'M']], [[0, 7, 3, 10], ['m', 'M', 'M', 'M']],
      ]);
      const root = 36 + Math.floor(r() * 12);
      return deg.map((d, i) => chord(root + d, q[i] === 'm' ? [0, 3, 7] : [0, 4, 7], 12));
    }
    if (kind === 'lofi') {   // jazzy seventh chords: ii7-V7-Imaj7-vi7 style
      const [deg, q] = pk([
        [[2, 7, 0, 9], ['m7', '7', 'M7', 'm7']], [[0, 9, 2, 7], ['M7', 'm7', 'm7', '7']], [[5, 0, 7, 0], ['M7', 'M7', '7', 'M7']],
      ]);
      const Q = { m7: [0, 3, 7, 10], '7': [0, 4, 7, 10], M7: [0, 4, 7, 11] };
      const root = 48 + Math.floor(r() * 12);
      return deg.map((d, i) => chord(root + d, Q[q[i]], 0));
    }
    // funk: dominant sevenths on a I-IV-V style loop
    const deg = pk([[0, 5, 0, 7], [0, 7, 5, 0], [0, 0, 5, 7]]);
    const root = 40 + Math.floor(r() * 12);
    return deg.map(d => chord(root + d, [0, 4, 7, 10], 12));
  }
  // an 8-step bass pattern (semitone offsets; the root on the downbeats)
  const genPat = r => Array.from({ length: 8 }, (_, i) => (i === 0 || i === 4 ? 0 : [0, 0, 12, 7, 10, 3, 0][Math.floor(r() * 7)]));

  // ---------------------------------------------------------------- note helpers (all nodes are short-lived and stop themselves)
  function env(g, t, peak, a, hold, d) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.setTargetAtTime(0, t + a + hold, d / 4 + 0.001);
  }
  function tone(out, t, f, type, peak, a, hold, d, det = 0) {
    const c = R.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.value = f; if (det) o.detune.value = det;
    env(g, t, peak, a, hold, d); o.connect(g); g.connect(out);
    o.start(t); o.stop(t + a + hold + d * 3);
  }
  function hit(out, t, buf, type, f, q, peak, d) {   // a noise burst through a filter
    const c = R.ctx, s = c.createBufferSource(), fl = FILT(c, type, f, q), g = c.createGain();
    s.buffer = buf; s.connect(fl); fl.connect(g); g.connect(out);
    g.gain.setValueAtTime(peak, t); g.gain.setTargetAtTime(0, t, d / 4 + 0.001);
    s.start(t, Math.random() * 1.5, d * 3 + 0.01);
  }
  function kick(out, t, amp) {
    const c = R.ctx, o = c.createOscillator(), g = c.createGain();
    o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    g.gain.setValueAtTime(amp, t); g.gain.setTargetAtTime(0, t + 0.01, 0.06);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.45);
    // sidechain-ish: the melodic bus dips on every kick and recovers
    const d = R.duck.gain; d.cancelScheduledValues(t); d.setValueAtTime(0.45, t); d.setTargetAtTime(1, t + 0.02, 0.08);
  }

  // ---------------------------------------------------------------- the three stations, one 16th-note step at a time
  function synthStep(st, s, t, sIn, ch) {
    const sd = st.sd, dr = st.dr, mel = st.mel, bas = st.bas;
    if (sIn === 0) {   // pads for one bar: two detuned saws per voice
      const hold = Math.max(0, 16 * sd - 0.12);
      for (const m of ch.v) { const f = mtof(m); tone(mel, t, f, 'sawtooth', 0.02, 0.12, hold, 0.5, 7); tone(mel, t, f, 'sawtooth', 0.02, 0.12, hold, 0.5, -7); }
    }
    if (!(PERF.potato && (sIn & 1))) {   // arpeggio over the chord, an octave up every other pass
      const n = ch.v.length, m = ch.v[s % n] + ((s >> 2) & 1 ? 12 : 0);
      tone(mel, t, mtof(m), 'triangle', 0.06, 0.003, 0, sd * 1.2);
    }
    if ((sIn & 3) === 0) kick(dr, t, 0.6);
    if (sIn & 1) hit(dr, t, R.A.white, 'highpass', 7500, 0.7, 0.03, 0.03);
    if (sIn === 4 || sIn === 12) hit(dr, t, R.A.pink, 'bandpass', 1700, 1.2, 0.2, 0.14);
    if ((sIn & 1) === 0) tone(bas, t, mtof(ch.m + (sIn === 8 ? 12 : 0)), 'sawtooth', 0.12, 0.005, 0, sd * 1.6);
  }
  function lofiStep(st, s, t, sIn, ch) {
    const sd = st.sd, dr = st.dr, mel = st.mel, bas = st.bas;
    if (sIn === 0 || sIn === 10) {   // Rhodes-like comping: a sine body with a bright 2x partial
      const d = sIn === 0 ? 1.0 : 0.6;
      for (const m of ch.v) { const f = mtof(m); tone(mel, t, f, 'sine', 0.05, 0.004, 0, d); tone(mel, t, f * 2, 'sine', 0.008, 0.002, 0, 0.25); }
      kick(dr, t, 0.35);
      tone(bas, t, mtof(ch.m - 12), 'sine', 0.13, 0.01, 0.15, 1.0);
    }
    if (sIn === 4 || sIn === 12) hit(dr, t, R.A.pink, 'bandpass', 1300, 1.5, 0.12, 0.09);   // dusty rim
    if ((sIn & 3) === 2) hit(dr, t, R.A.white, 'highpass', 6000, 0.7, 0.012, 0.025);
    if (Math.random() < 0.05) hit(dr, t + Math.random() * sd, R.A.white, 'highpass', 2800, 0.7, 0.09, 0.01);   // vinyl crackle

  }
  function funkStep(st, s, t, sIn, ch) {
    const sd = st.sd, dr = st.dr, mel = st.mel, bas = st.bas;
    if ((sIn & 1) === 0) tone(bas, t, mtof(ch.m + st.pat[sIn >> 1]), 'sawtooth', 0.13, 0.004, 0, sd * 1.5);   // bass on the 8ths
    if (sIn === 2 || sIn === 6 || sIn === 10 || sIn === 14) for (const m of ch.v) tone(mel, t, mtof(m), 'square', 0.018, 0.003, 0, sd * 1.6);   // guitar stabs
    if (sIn === 0 || sIn === 6 || sIn === 10) kick(dr, t, 0.6);
    if (sIn === 4 || sIn === 12) hit(dr, t, R.A.pink, 'bandpass', 2200, 1.0, 0.2, 0.09);
    if ((sIn & 1) === 0) hit(dr, t, R.A.white, 'highpass', 8000, 0.7, sIn === 14 ? 0.03 : 0.016, sIn === 14 ? 0.14 : 0.03);   // hats, open on the last 16th

  }
  function playStep(st, s, t) {
    const sIn = s & 15, bar = s >> 4;
    if (sIn === 0 && bar > 0 && bar % 8 === 0) { st.prog = buildProg(st.kind, st.r); st.pat = genPat(st.r); }   // new progression every 8 bars
    const ch = st.prog[bar % st.prog.length];
    if (st.kind === 'synth') synthStep(st, s, t, sIn, ch);
    else if (st.kind === 'lofi') lofiStep(st, s, t, sIn, ch);
    else funkStep(st, s, t, sIn, ch);
  }
  function tick() {
    const st = R.station, c = R.ctx; if (!st || !c) return;
    const now = c.currentTime;
    if (R.next < now) R.next = now + 0.05;   // a throttled tab skips ahead instead of bursting
    const horizon = now + 0.12;
    while (R.next < horizon) { playStep(st, R.stepN++, R.next); R.next += st.sd; }
  }
  function tickSafe() { try { tick(); } catch (e) { warnOnce('car radio: scheduler failed', e); } }
  function startSched(now) { if (R.timer) return; R.next = now + 0.1; R.timer = setInterval(tickSafe, 25); }
  function stopSched() { if (R.timer) { clearInterval(R.timer); R.timer = null; } }

  function makeStation(idx) {
    const c = R.ctx, def = STATIONS[idx], r = mulberry((Math.random() * 2147483647) | 0);
    const bpm = def.bpm[0] + r() * (def.bpm[1] - def.bpm[0]);
    const st = { def, kind: def.kind, r, sd: 60 / bpm / 4, prog: null, pat: null, loop: null };
    st.sb = c.createGain(); st.sb.connect(R.duck);                 // melodic bus: ducked by the kick
    st.dr = c.createGain(); st.dr.connect(R.bus);                  // drums: not ducked
    st.mel = FILT(c, 'lowpass', def.mel); st.mel.connect(st.sb);
    st.bas = FILT(c, 'lowpass', def.bas); st.bas.connect(st.sb);
    st.prog = buildProg(def.kind, r); st.pat = genPat(r);
    if (def.kind === 'lofi') {   // vinyl hiss under the lo-fi station
      const src = c.createBufferSource(), hp = FILT(c, 'highpass', 3000), g = c.createGain();
      g.gain.value = 0.012; src.buffer = R.A.pink; src.loop = true; hp.connect(g); g.connect(st.sb); src.connect(hp);
      src.start(0, Math.random() * 2); st.loop = src;
    }
    return st;
  }
  function retireStation(st) {
    if (!st) return;
    const c = R.ctx;
    try { st.sb.gain.setTargetAtTime(0, c.currentTime, 0.1); st.dr.gain.setTargetAtTime(0, c.currentTime, 0.1); } catch (e) { /* ignore */ }
    setTimeout(() => {   // the old station's last notes have rung out by now
      try { if (st.loop) st.loop.stop(); } catch (e) { /* ignore */ }
      try { st.sb.disconnect(); st.dr.disconnect(); } catch (e) { /* ignore */ }
    }, 1200);
  }
  function inCar() { const S = R.api && R.api.S; return !!S && S.mode === 'car' && !!S.car; }
  function cycleStation() {
    const api = R.api; if (!api || !R.ctx) return;
    if (!inCar()) { api.toast('THE RADIO ONLY WORKS IN A CAR', 1600); return; }
    R.st = (R.st + 1) % 4;
    retireStation(R.station); R.station = null;
    if (R.st === 0) { api.toast('RADIO OFF', 1200); return; }
    R.station = makeStation(R.st - 1); R.stepN = 0; R.next = R.ctx.currentTime + 0.15; R.footT = 0;
    api.toast(STATIONS[R.st - 1].name, 2200);
  }

  // ---------------------------------------------------------------- ambience: birds and the rumble of the city
  function bird(c, peak) {
    const out = R.amb, now = c.currentTime, n = 2 + Math.floor(Math.random() * 4), base = 2000 + Math.random() * 2600;
    const pan = c.createStereoPanner ? c.createStereoPanner() : null;
    if (pan) { pan.pan.value = Math.random() * 1.6 - 0.8; pan.connect(out); }
    for (let i = 0; i < n; i++) {
      const t = now + i * (0.1 + Math.random() * 0.06), f = base * (0.9 + Math.random() * 0.2);
      const o = c.createOscillator(), g = c.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * (1.25 + Math.random() * 0.5), t + 0.04); o.frequency.exponentialRampToValueAtTime(f * 0.85, t + 0.1);
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak * (0.7 + Math.random() * 0.3), t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
      o.connect(g); g.connect(pan || out); o.start(t); o.stop(t + 0.12);
    }
  }

  // ---------------------------------------------------------------- graph: built once per audio context, torn down on leave
  function teardown() {
    stopSched();
    const dead = [R.station && R.station.sb, R.station && R.station.dr, R.duck, R.bus, R.radioLp, R.radioG, R.ambG, R.amb];
    for (const n of dead) { try { if (n) n.disconnect(); } catch (e) { /* ignore */ } }
    R.station = null; R.st = 0; R.ctx = null; R.A = null;
    R.duck = R.bus = R.radioLp = R.radioG = R.ambG = R.amb = null;
    R.want = 'off'; R.ambT = 0; R.footT = 0; R.keyDown = false; R.birdT = 3;
  }
  function buildGraph(A) {
    teardown();
    const c = A.ctx;
    R.ctx = c; R.A = A;
    R.bus = c.createGain();
    R.duck = c.createGain(); R.duck.connect(R.bus);
    R.radioLp = FILT(c, 'lowpass', 420, 0.5);
    R.radioG = c.createGain(); R.radioG.gain.value = 0;
    R.bus.connect(R.radioLp); R.radioLp.connect(R.radioG); R.radioG.connect(A.master);
    const send = c.createGain(); send.gain.value = 0.25; R.radioG.connect(send); send.connect(A.rev);   // a little room on the radio
    const hiss = c.createBufferSource(), hp = FILT(c, 'highpass', 2500), hg = c.createGain();   // static through the speaker
    hg.gain.value = 0.006; hiss.buffer = R.A.pink; hiss.loop = true; hiss.connect(hp); hp.connect(hg); hg.connect(R.radioG); hiss.start(0, Math.random() * 2);
    R.amb = c.createGain(); R.amb.connect(A.master);
    R.ambG = c.createGain(); R.ambG.gain.value = 0; R.ambG.connect(R.amb);
    const rum = c.createBufferSource(), rl = FILT(c, 'lowpass', 110, 0.5);   // faint city rumble with a slow swell
    rum.buffer = A.brown; rum.loop = true; rum.connect(rl); rl.connect(R.ambG); rum.start(0, Math.random() * 2);
    const lfo = c.createOscillator(), lg = c.createGain();
    lfo.frequency.value = 0.07; lg.gain.value = 0.012; lfo.connect(lg); lg.connect(R.ambG.gain); lfo.start();
  }

  // ---------------------------------------------------------------- per-frame control
  function update(dt) {
    const api = GX.api; if (!api) return;
    const A = api.A, S = api.S, K = api.K;
    if (!A || !A.ctx || !A.master || !A.rev || !A.pink || !A.brown || !S || !K) return;   // the game's audio is not up yet
    if (R.ctx !== A.ctx) buildGraph(A);
    R.api = api;
    const m = S.mode, car = inCar();

    const kn = K.has('KeyN');   // edge-detect N on the game's held-key set
    if (kn && !R.keyDown) cycleStation();
    R.keyDown = kn;

    if (car) R.footT = 0; else if (m === 'foot' && R.station) R.footT += dt;
    let want = 'off';
    if (R.station) {
      if (car) want = 'car';
      else if (m === 'foot' && R.footT < FOOT_LIMIT) want = 'foot';
    }
    const now = R.ctx.currentTime;
    if (want !== R.want) {
      R.want = want;
      const onCar = want === 'car', onFoot = want === 'foot';
      setP(R.radioG.gain, onCar ? RADIO_CAR : onFoot ? RADIO_FOOT : 0, onCar ? 0.2 : onFoot ? 0.5 : 0.12);
      setP(R.radioLp.frequency, onCar ? 4200 : 420, 0.3);
    }
    if (want !== 'off') startSched(now); else stopSched();

    const amb = (m === 'foot' || m === 'car') ? 0.03 : 0;
    if (amb !== R.ambT) { R.ambT = amb; setP(R.ambG.gain, amb, 1.0); }
    R.birdT -= dt;
    if (R.birdT <= 0) {
      R.birdT = 2.5 + Math.random() * 6;
      if (amb > 0 && !PERF.potato) bird(R.ctx, car ? 0.01 : 0.022);
    }
  }

  GX.on('enter', () => { R.st = 0; R.station = null; R.footT = 0; });
  GX.on('leave', () => teardown());
  GX.on('update', dt => { try { update(dt); } catch (e) { warnOnce('car radio failed', e); } });
})();
