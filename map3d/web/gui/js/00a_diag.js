// ---- diagnostics: tagged console logs, request log, error toast, connectivity and "new version" banner -------
// Loaded by the GUI (joined with the other parts) and by the standard pages (/assets/diag.js). Everything is in
// try/catch: a diagnostics bug must never break the page.
(function () {
  if (window.diag) return;
  const QUIET = /^\/(api\/(job|current|logs|dev-stamp|posters-stamp|detect-cars|version|health)|assets\/)/;
  const lang = () => { try { return localStorage.getItem('map3d-lang') || 'fr'; } catch (e) { return 'fr'; } };
  const T = {
    fr: { down: 'Serveur injoignable', downSub: 'En attente de son retour. La page reprend toute seule.', back: 'Serveur de retour',
      fresh: 'Une nouvelle version est disponible', reload: 'Rafraîchir', dismiss: 'Plus tard', fail: 'Échec de la requête',
      error: 'Une erreur est survenue', copy: 'Copier l’erreur', copied: 'Copié' },
    en: { down: 'Server unreachable', downSub: 'Waiting for it to come back. The page resumes on its own.', back: 'Server is back',
      fresh: 'A new version is available', reload: 'Refresh', dismiss: 'Later', fail: 'Request failed',
      error: 'Something went wrong', copy: 'Copy error', copied: 'Copied' },
  };
  const t = k => (T[lang()] || T.fr)[k];
  const tag = (area, level, ...args) => { try { console[level](`[app:${area}]`, ...args); } catch (e) {} };

  const css = document.createElement('style');
  css.textContent = `
  #diagBox{position:fixed;right:16px;bottom:16px;z-index:99999;display:flex;flex-direction:column;gap:8px;max-width:min(420px,calc(100vw - 32px));font:14px/1.4 system-ui,sans-serif}
  .diag-card{display:flex;gap:10px;align-items:flex-start;padding:10px 12px;border-radius:10px;background:var(--panel,#fff);color:var(--text,#1b2030);border:1px solid var(--line,#d5d9e2);box-shadow:0 6px 24px rgba(0,0,0,.25)}
  .diag-card.err{border-color:var(--bad,#c0362c)}
  .diag-card .msg{flex:1;min-width:0;overflow-wrap:anywhere}
  .diag-card button{font:inherit;padding:4px 10px;border-radius:8px;border:1px solid var(--line,#d5d9e2);background:var(--card,#f6f7fa);color:inherit;cursor:pointer}
  .diag-card button:hover{border-color:var(--dim,#5d6678)}
  .diag-card button.primary{background:var(--accent,#a8741a);color:var(--accent-ink,#fff);border-color:transparent}
  #diagDown{position:fixed;inset:0;z-index:99998;display:none;place-items:center;background:rgba(10,12,18,.72);color:#fff;text-align:center;font:15px/1.5 system-ui,sans-serif}
  #diagDown b{display:block;font-size:20px;margin-bottom:4px}`;
  document.head.appendChild(css);
  const box = document.createElement('div'); box.id = 'diagBox'; box.setAttribute('role', 'status'); box.setAttribute('aria-live', 'polite');
  const down = document.createElement('div'); down.id = 'diagDown'; down.setAttribute('role', 'alert');
  const mount = () => { document.body.appendChild(box); document.body.appendChild(down); };
  if (document.body) mount(); else document.addEventListener('DOMContentLoaded', mount);

  function toast(text, opts) {
    opts = opts || {};
    const card = document.createElement('div'); card.className = 'diag-card' + (opts.error ? ' err' : '');
    const msg = document.createElement('div'); msg.className = 'msg'; msg.textContent = text; card.appendChild(msg);
    for (const a of opts.actions || []) {
      const b = document.createElement('button'); b.type = 'button'; b.textContent = a.label; if (a.primary) b.className = 'primary';
      b.onclick = () => { try { a.run(card); } catch (e) {} if (a.close !== false) card.remove(); };
      card.appendChild(b);
    }
    box.appendChild(card);
    if (!opts.sticky) setTimeout(() => card.remove(), opts.ms || 7000);
    return card;
  }
  function errorToast(summary, detail) {
    toast(summary, { error: true, ms: 12000, actions: [{ label: t('copy'), close: false, run: c => {
      navigator.clipboard.writeText(detail || summary).then(() => { c.querySelector('button').textContent = t('copied'); }); } }] });
  }

  // Wrap fetch once: every request logs a line and its reply; polls stay quiet unless they fail or are slow.
  let n = 0;
  const realFetch = window.fetch.bind(window);
  window.fetch = async function (input, init) {
    const id = ++n, url = typeof input === 'string' ? input : (input && input.url) || '', method = ((init && init.method) || 'GET').toUpperCase();
    let path = url; try { path = new URL(url, location.href).pathname; } catch (e) {}
    const quiet = QUIET.test(path), t0 = performance.now();
    if (!quiet) tag('net', 'debug', `#${id} -> ${method} ${url}`, init && init.body ? String(init.body).slice(0, 120) : '');
    try {
      const r = await realFetch(input, init), ms = (performance.now() - t0).toFixed(1);
      if (!r.ok) tag('net', 'warn', `#${id} <- ${r.status} ${method} ${url} in ${ms}ms`);
      else if (!quiet || ms > 1000) tag('net', 'debug', `#${id} <- ${r.status} in ${ms}ms`);
      return r;
    } catch (e) {
      if (e && e.name === 'AbortError') throw e;                 // a superseded request is not an error
      tag('net', 'error', `#${id} !! ${method} ${url}: ${e && e.message}`);
      throw e;
    }
  };

  window.addEventListener('error', e => { tag('error', 'error', e.message, e.filename + ':' + e.lineno); errorToast(t('error'), `${e.message} (${e.filename}:${e.lineno})`); });
  window.addEventListener('unhandledrejection', e => {
    const m = (e.reason && (e.reason.stack || e.reason.message)) || String(e.reason);
    tag('error', 'error', 'unhandledrejection', m); errorToast(t('error'), m);
  });

  // Connectivity and freshness: poll the version; three misses show the overlay, a changed build shows the banner.
  let first = null, misses = 0, isDown = false, announced = false;
  async function beat() {
    try {
      const r = await realFetch('/api/version', { cache: 'no-store' });
      if (!r.ok) throw new Error(r.status);
      const v = await r.json(); misses = 0;
      if (isDown) { isDown = false; down.style.display = 'none'; tag('connectivity', 'info', 'server is back'); toast(t('back')); }
      const sig = v.commit + '|' + v.built_at;
      if (first === null) first = sig;
      else if (sig !== first && !announced) {
        announced = true; tag('connectivity', 'info', 'new build', sig);
        toast(t('fresh'), { sticky: true, actions: [{ label: t('reload'), primary: true, run: () => location.reload() }, { label: t('dismiss'), run: () => {} }] });
      }
    } catch (e) {
      if (++misses >= 3 && !isDown) {
        isDown = true; down.innerHTML = `<div><b>${t('down')}</b>${t('downSub')}</div>`; down.style.display = 'grid';
        tag('connectivity', 'warn', 'server unreachable', e && e.message);
      }
    }
    setTimeout(beat, isDown ? 2000 : 8000);
  }
  beat();

  try {
    console.info('%c Cartes 3D %c ' + location.pathname, 'background:#a8741a;color:#fff;border-radius:4px;padding:2px 6px', '');
    window.addEventListener('load', () => tag('app', 'info', 'ready'));
  } catch (e) {}
  window.diag = { toast, errorToast, t, tag, lang };
})();
