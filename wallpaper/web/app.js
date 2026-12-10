// Wallpaper window: shows the real screen layout, scales the current map instantly when the radius changes,
// and re-renders in the background (the server cancels a render when newer settings arrive).
(() => {
  const $ = (s) => document.querySelector(s);
  const fmt = (t, o = {}) => t.replace(/\{(\w+)\}/g, (_, k) => o[k]);
  const TOKEN = $('meta[name=token]').content;
  const FIELDS = ['city', 'country', 'lat', 'lon', 'theme', 'km', 'labels'];
  const DEBOUNCE_MS = 350;

  let state;                 // screens, themes, defaults from the server
  let cfg;                   // what the controls say right now
  let shown = null;          // the render on screen: {key, km, sig}
  let pending = null;        // the render being made: {key, sig, km}
  let applyWhenReady = false;
  let timer = 0;
  let busyApply = false;

  async function api(path, body) {
    const opt = body === undefined ? {} : {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Token': TOKEN }, body: JSON.stringify(body),
    };
    const r = await fetch(path, opt);
    const j = await r.json();
    if (!r.ok) throw new Error(j.error || r.status);
    return j;
  }

  const sig = (c) => JSON.stringify(FIELDS.map((f) => c[f]));
  const themeOf = (id) => state.themes.find((t) => t.id === id) || state.themes[0];

  function toast(text, error = false) {
    const el = document.createElement('div');
    el.className = 'toast' + (error ? ' error' : '');
    el.textContent = text;
    $('#toasts').append(el);
    setTimeout(() => el.remove(), 4200);
  }

  function setPill(kind, text, progress) {
    $('#pill').className = 'pill ' + kind;
    $('#pill-text').textContent = text;
    $('#bar').classList.toggle('on', kind === 'busy');
    if (progress !== undefined) $('#bar-fill').style.width = Math.round(progress * 100) + '%';
    $('#stage').classList.toggle('busy', kind === 'busy');
  }

  // ---------- URL: every setting is in the hash so a link restores the view ----------
  function readHash() {
    const p = new URLSearchParams(location.hash.slice(1));
    const out = {};
    for (const f of FIELDS) if (p.has(f)) out[f] = f === 'km' ? Number(p.get(f)) : f === 'labels' ? p.get(f) === '1' : p.get(f);
    return out;
  }
  function writeHash() {
    const p = new URLSearchParams();
    for (const f of FIELDS) p.set(f, f === 'labels' ? (cfg[f] ? '1' : '0') : cfg[f]);
    history.replaceState(null, '', '#' + p);
  }

  // ---------- drawing ----------
  function draw() {
    const { w: vw, h: vh } = state.desktop;
    const stage = $('#stage').getBoundingClientRect();
    const k = Math.min((stage.width - 56) / vw, (stage.height - 78) / vh);
    const desk = $('#desk');
    desk.style.width = vw * k + 'px';
    desk.style.height = vh * k + 'px';
    // Instant zoom: the map on screen was made for shown.km, so scale it by shown.km / cfg.km around the centre.
    const s = shown ? shown.km / cfg.km : 1;
    const bg = themeOf(cfg.theme).bg;
    const img = shown ? `url(/img/${shown.key}.jpg)` : 'none';
    const place = (el, x, y, w, h) => {
      el.style.backgroundColor = bg;
      el.style.backgroundImage = img;
      el.style.backgroundSize = `${s * vw * k}px ${s * vh * k}px`;
      el.style.backgroundPosition = `${(vw * (1 - s) / 2 - x) * k}px ${(vh * (1 - s) / 2 - y) * k}px`;
    };
    place($('#wash'), 0, 0, vw, vh);
    const holder = $('#screens');
    if (holder.children.length !== state.screens.length) buildScreens();
    state.screens.forEach((m, i) => {
      const el = holder.children[i];
      Object.assign(el.style, { left: m.x * k + 'px', top: m.y * k + 'px', width: m.w * k + 'px', height: m.h * k + 'px' });
      place(el, m.x, m.y, m.w, m.h);
    });
  }

  function buildScreens() {
    const holder = $('#screens');
    holder.textContent = '';
    state.screens.forEach((m, i) => {
      const el = document.createElement('div');
      el.className = 'screen' + (m.primary ? ' primary' : '');
      const chip = document.createElement('div');
      chip.className = 'chip';
      chip.textContent = fmt(STR.chip, { n: i + 1, w: m.w, h: m.h, label: m.label });
      el.append(chip);
      holder.append(el);
    });
  }

  function buildSide() {
    $('#screen-list').textContent = '';
    state.screens.forEach((m, i) => {
      const li = document.createElement('li');
      const a = document.createElement('span');
      a.textContent = fmt(STR.screenRow, { n: i + 1 });
      if (m.primary) { const e = document.createElement('em'); e.textContent = STR.primary; a.append(e); }
      const b = document.createElement('span');
      b.textContent = `${m.w} × ${m.h} (${m.label})`;
      li.append(a, b);
      $('#screen-list').append(li);
    });
    const d = state.desktop;
    $('#desk-note').textContent = fmt(STR.desk, { w: d.w, h: d.h });
    $('#scale-note').textContent = d.upscale > 1.02
      ? fmt(STR.scaleNote, { w: d.raw[0], h: d.raw[1], f: d.upscale.toFixed(2) }) : STR.scaleOk;
    $('#themes').textContent = '';
    for (const t of state.themes) {
      const b = document.createElement('button');
      b.className = 'theme';
      b.dataset.id = t.id;
      b.innerHTML = `<svg viewBox="0 0 80 44" aria-hidden="true"><rect width="80" height="44" fill="${t.bg}"/>`
        + `<ellipse cx="64" cy="38" rx="22" ry="12" fill="${t.water}"/>`
        + `<path d="M20 0 L34 44M0 10 L80 34" stroke="${t.minor}" stroke-width="1.6" fill="none"/>`
        + `<path d="M0 30 L80 12" stroke="${t.road}" stroke-width="3" fill="none"/></svg><span></span>`;
      b.lastChild.textContent = t.name;
      b.addEventListener('click', () => set({ theme: t.id }));
      $('#themes').append(b);
    }
  }

  function syncControls() {
    for (const f of ['city', 'country', 'lat', 'lon']) if ($('#' + f) !== document.activeElement) $('#' + f).value = cfg[f];
    $('#labels').checked = cfg.labels;
    $('#km').value = cfg.km;
    $('#km-out').textContent = fmt(STR.km, { km: cfg.km });
    document.querySelectorAll('.theme').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.id === cfg.theme)));
  }

  // ---------- rendering ----------
  function set(change) {
    Object.assign(cfg, change);
    syncControls();
    writeHash();
    draw();
    clearTimeout(timer);
    timer = setTimeout(requestRender, DEBOUNCE_MS);
    updateApply();
  }

  async function requestRender() {
    const mine = { sig: sig(cfg), km: cfg.km };
    if (shown && shown.sig === mine.sig) { pending = null; setPill('', STR.ready, 0); updateApply(); return; }
    try {
      const r = await api('/api/render', cfg);
      if (r.cached) { pending = null; show(r.key, mine); return; }
      pending = { key: r.key, ...mine };
      setPill('busy', STR.rendering + '…', 0.02);
      poll();
    } catch (e) {
      pending = null; applyWhenReady = false;
      setPill('error', fmt(STR.error, { msg: e.message }));
      updateApply();
    }
  }

  function show(key, made) {
    const probe = new Image();
    probe.onload = () => {
      shown = { key, km: made.km, sig: made.sig };
      pending = null;
      setPill('', STR.cached, 1);
      setTimeout(() => !pending && setPill('', STR.ready, 0), 1200);
      draw();
      updateApply();
      if (applyWhenReady && made.sig === sig(cfg)) { applyWhenReady = false; doApply(); }
    };
    probe.src = `/img/${key}.jpg`;
  }

  async function poll() {
    const mine = pending;
    while (pending === mine && mine) {
      await new Promise((r) => setTimeout(r, 350));
      if (pending !== mine) return;
      let job;
      try { job = await api('/api/job'); } catch { setPill('error', STR.offline); return; }
      if (job.key !== mine.key) continue;
      if (job.state === 'running') setPill('busy', `${job.message}…`, job.progress);
      else if (job.state === 'done') return show(mine.key, mine);
      else if (job.state === 'error') {
        pending = null; applyWhenReady = false;
        setPill('error', fmt(STR.error, { msg: job.error }));
        updateApply();
        return;
      }
    }
  }

  // ---------- actions ----------
  function updateApply() {
    const waiting = applyWhenReady || busyApply;
    $('#apply').classList.toggle('wait', waiting);
    $('#apply').disabled = busyApply;
    $('#apply-text').textContent = waiting ? STR.applyWaiting : STR.apply;
  }

  async function doApply() {
    busyApply = true; updateApply();
    try {
      await api('/api/apply', { key: shown.key });
      state.canRestore = true;
      toast(STR.applied);
    } catch (e) { toast(fmt(STR.error, { msg: e.message }), true); }
    busyApply = false; updateApply(); syncRestore();
  }

  function onApply() {
    if (shown && shown.sig === sig(cfg)) return doApply();
    applyWhenReady = true; updateApply();
    clearTimeout(timer);
    requestRender();
  }

  function syncRestore() { $('#restore').disabled = !state.canRestore; }

  async function rescan() {
    state = await api('/api/rescan', {});
    buildSide(); buildScreens(); syncControls(); draw(); syncRestore();
  }

  async function init() {
    for (const [id, key] of [['title', 'title'], ['h-screens', 'screens'], ['rescan', 'rescan'], ['h-zoom', 'zoom'],
      ['h-theme', 'theme'], ['h-place', 'place'], ['l-city', 'city'], ['l-country', 'country'], ['h-coords', 'coords'],
      ['l-lat', 'lat'], ['l-lon', 'lon'], ['l-labels', 'labels'], ['restore', 'restore'], ['folder', 'folder']]) {
      $('#' + id).textContent = STR[key];
    }
    document.title = STR.title;
    state = await api('/api/state');
    if (!state.screens.length) { toast(state.error || STR.noScreens, true); return; }
    cfg = { ...state.defaults, ...readHash() };
    if (!themeOf(cfg.theme) || !state.themes.some((t) => t.id === cfg.theme)) cfg.theme = state.themes[0].id;
    $('#km').min = state.km.min;
    $('#km').max = state.km.max;
    buildSide(); buildScreens(); syncControls(); draw(); syncRestore(); updateApply();
    for (const f of ['city', 'country', 'lat', 'lon']) $('#' + f).addEventListener('input', (e) => set({ [f]: e.target.value }));
    $('#km').addEventListener('input', (e) => set({ km: Number(e.target.value) }));
    $('#labels').addEventListener('change', (e) => set({ labels: e.target.checked }));
    $('#apply').addEventListener('click', onApply);
    $('#rescan').addEventListener('click', rescan);
    $('#restore').addEventListener('click', async () => {
      try { await api('/api/restore', {}); toast(STR.restored); } catch (e) { toast(fmt(STR.error, { msg: e.message }), true); }
    });
    $('#folder').addEventListener('click', () => api('/api/open-folder', {}));
    window.addEventListener('keydown', (e) => { if (e.ctrlKey && e.key === 'Enter') onApply(); });
    new ResizeObserver(draw).observe($('#stage'));
    setInterval(() => api('/api/ping').catch(() => setPill('error', STR.offline)), 3000);
    writeHash();
    requestRender();
  }

  init();
})();
