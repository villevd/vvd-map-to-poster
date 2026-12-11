// Standard pages: /settings (about, appearance, logs), /changelog, /tests, /brand. Text lives in STR (French first).
(function () {
  const STR = {
    fr: {
      app: 'Cartes 3D', nav: { map: 'Carte', settings: 'Réglages', changelog: 'Journal des changements', tests: 'Tests', brand: 'Marque' },
      settings: 'Réglages', about: 'À propos', appearance: 'Apparence', logs: 'Journal du serveur',
      version: 'Version', built: 'Construite', commit: 'Commit', run: 'Exécution CI', runNone: 'Hors CI (construction locale)', uptime: 'En marche depuis',
      changelogLink: 'Journal des changements', brandLink: 'Guide de marque', testsLink: 'Rapport de tests', health: 'État du serveur',
      theme: 'Thème', light: 'Clair', dark: 'Sombre', auto: 'Auto (suit le système)', language: 'Langue', logsHint: 'Dernières lignes du serveur, mises à jour en direct.',
      logsEmpty: 'Aucune ligne pour le moment.', ago: s => s < 60 ? 'à l’instant' : s < 3600 ? `il y a ${Math.floor(s / 60)} min` : s < 86400 ? `il y a ${Math.floor(s / 3600)} h` : `il y a ${Math.floor(s / 86400)} j`,
      changelog: 'Journal des changements', cSearch: 'Rechercher dans le journal', cEmpty: 'Aucun changement ne correspond.', cNone: 'Le journal est vide.', newBadge: 'Nouveau', build: 'Version',
      lastSeen: 'Les entrées marquées « Nouveau » sont arrivées depuis votre dernière visite.',
      tests: 'Tests', ran: 'Exécutés', onCommit: 'sur le commit', passed: 'réussis', failed: 'échoués', skipped: 'ignorés', duration: 'Durée', rerun: 'Relancer les tests', running: 'Tests en cours',
      noReport: 'Aucun rapport pour le moment. Lancez les tests pour en créer un.', stale: 'Ce rapport date de', suites: 'Suites', suite: 'Suite', failures: 'Tests échoués', noFailures: 'Aucun test échoué.',
      known: 'Échecs connus', noKnown: 'Aucun échec connu.', test: 'Test', message: 'Message', status: 'État', ok: 'Réussi', ko: 'Échoué', skip: 'Ignoré', seconds: 'Durée (s)', rows: n => `${n} lignes`,
      tSearch: 'Rechercher un test', ciRun: 'Voir l’exécution CI', smokes: 'Captures des tests de fumée', smokesNone: 'Pas encore de captures. Lancez : python -m pytest test/test_smoke_browser.py',
      brand: 'Guide de marque', brandLead: 'Généré à partir des vrais jetons de la feuille de style.', logo: 'Logo', download: 'Télécharger le SVG', colors: 'Couleurs', type: 'Typographie',
      spacing: 'Espacement et formes', components: 'Composants', voice: 'Ton et mots', voiceUse: 'À utiliser', voiceAvoid: 'À éviter', states: 'États',
      useWords: 'Phrases en minuscules avec une majuscule initiale, verbes d’action (« Générer le modèle »), courriel, fin de semaine, la Ville de Val-d’Or.',
      avoidWords: 'Tout en majuscules, « Soumettre » ou « OK » seuls, anglicismes inutiles, tirets cadratins.',
      btnDefault: 'Par défaut', btnPrimary: 'Principal', btnDisabled: 'Désactivé', btnLoading: 'Chargement', empty: 'Vide', error: 'Erreur', inputLabel: 'Champ de texte', contrast: 'contraste',
      loadFail: 'Impossible de charger les données.', retry: 'Réessayer', copyLink: 'Copier le lien', copied: 'Lien copié',
    },
    en: {
      app: '3D Maps', nav: { map: 'Map', settings: 'Settings', changelog: 'Changelog', tests: 'Tests', brand: 'Brand' },
      settings: 'Settings', about: 'About', appearance: 'Appearance', logs: 'Server log',
      version: 'Version', built: 'Built', commit: 'Commit', run: 'CI run', runNone: 'Not from CI (local build)', uptime: 'Running for',
      changelogLink: 'Changelog', brandLink: 'Brand guide', testsLink: 'Test report', health: 'Server health',
      theme: 'Theme', light: 'Light', dark: 'Dark', auto: 'Auto (follows the system)', language: 'Language', logsHint: 'Latest server lines, updated live.',
      logsEmpty: 'No lines yet.', ago: s => s < 60 ? 'just now' : s < 3600 ? `${Math.floor(s / 60)} min ago` : s < 86400 ? `${Math.floor(s / 3600)} h ago` : `${Math.floor(s / 86400)} d ago`,
      changelog: 'Changelog', cSearch: 'Search the changelog', cEmpty: 'No change matches.', cNone: 'The changelog is empty.', newBadge: 'New', build: 'Build',
      lastSeen: 'Entries marked "New" arrived since your last visit.',
      tests: 'Tests', ran: 'Ran', onCommit: 'on commit', passed: 'passed', failed: 'failed', skipped: 'skipped', duration: 'Duration', rerun: 'Run the tests again', running: 'Tests running',
      noReport: 'No report yet. Run the tests to create one.', stale: 'This report is from', suites: 'Suites', suite: 'Suite', failures: 'Failing tests', noFailures: 'No failing tests.',
      known: 'Known failures', noKnown: 'No known failures.', test: 'Test', message: 'Message', status: 'Status', ok: 'Passed', ko: 'Failed', skip: 'Skipped', seconds: 'Time (s)', rows: n => `${n} rows`,
      tSearch: 'Search a test', ciRun: 'View the CI run', smokes: 'Smoke test screenshots', smokesNone: 'No screenshots yet. Run: python -m pytest test/test_smoke_browser.py',
      brand: 'Brand guide', brandLead: 'Generated from the real tokens of the stylesheet.', logo: 'Logo', download: 'Download the SVG', colors: 'Colors', type: 'Typography',
      spacing: 'Spacing and shapes', components: 'Components', voice: 'Voice and words', voiceUse: 'Use', voiceAvoid: 'Avoid', states: 'States',
      useWords: 'Sentence case, action verbs ("Generate the model"), Québec French first, la Ville de Val-d’Or.',
      avoidWords: 'ALL CAPS, a lone "Submit" or "OK", needless anglicisms, em dashes.',
      btnDefault: 'Default', btnPrimary: 'Primary', btnDisabled: 'Disabled', btnLoading: 'Loading', empty: 'Empty', error: 'Error', inputLabel: 'Text field', contrast: 'contrast',
      loadFail: 'Could not load the data.', retry: 'Retry', copyLink: 'Copy link', copied: 'Link copied',
    },
  };
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
  };
  let lang = store.get('map3d-lang', 'fr'); if (!STR[lang]) lang = 'fr';
  const t = () => STR[lang];
  const page = document.body.dataset.page;
  const main = $('#main');

  // ---- URL state: places are paths, view state is query params; defaults are left out; typing replaces, navigation pushes
  const params = () => Object.fromEntries(new URLSearchParams(location.search));
  function setParams(obj, push) {
    const p = new URLSearchParams(); for (const [k, v] of Object.entries(obj)) if (v !== '' && v != null && v !== false) p.set(k, v);
    const url = location.pathname + (p.toString() ? '?' + p : '') + location.hash;
    if (url !== location.pathname + location.search + location.hash) history[push ? 'pushState' : 'replaceState'](null, '', url);
  }
  const fmtDate = iso => new Date(iso).toLocaleString(lang === 'fr' ? 'fr-CA' : 'en-CA');
  const ago = iso => t().ago(Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000));
  const dur = s => { s = Math.floor(s); return s < 60 ? `${s} s` : s < 3600 ? `${Math.floor(s / 60)} min` : `${Math.floor(s / 3600)} h ${Math.floor(s % 3600 / 60)} min`; };
  const getJson = async url => { const r = await fetch(url, { cache: 'no-store' }); if (!r.ok) throw new Error(url + ' ' + r.status); return r.json(); };
  const failBox = (retry) => `<div class="err-box" role="alert">${esc(t().loadFail)} <button type="button" id="retry">${esc(t().retry)}</button></div>`;

  function chrome() {
    document.documentElement.lang = lang; document.title = (page === 'settings' ? t().settings : t()[page]) + ' · ' + t().app;
    const nav = $('#nav'), links = [['/', t().nav.map, 'map'], ['/settings', t().nav.settings, 'settings'], ['/changelog', t().nav.changelog, 'changelog'], ['/tests', t().nav.tests, 'tests'], ['/brand', t().nav.brand, 'brand']];
    nav.innerHTML = links.map(([h, l, k]) => `<a href="${h}" ${k === page ? 'aria-current="page"' : ''}>${esc(l)}</a>`).join('');
    $('[data-i="app"]').textContent = t().app;
  }

  // ---------------------------------------------------------------- settings
  async function settings() {
    const sections = ['about', 'appearance', 'logs'];
    let sec = params().section; if (!sections.includes(sec)) sec = 'about';
    let logSeq = 0, timer = null;
    const draw = async () => {
      clearTimeout(timer);
      main.innerHTML = `<h1>${esc(t().settings)}</h1>
        <div class="tabs" role="tablist">${sections.map(s => `<button role="tab" type="button" data-s="${s}" aria-selected="${s === sec}">${esc(t()[s])}</button>`).join('')}</div><div id="sec"></div>`;
      main.querySelectorAll('[data-s]').forEach(b => { b.onclick = () => { sec = b.dataset.s; setParams({ section: sec === 'about' ? '' : sec }, true); draw(); }; });
      const box = $('#sec');
      if (sec === 'about') {
        try {
          const v = await getJson('/api/version');
          box.innerHTML = `<div class="card"><dl class="kv">
            <dt>${esc(t().version)}</dt><dd><b>v${esc(v.version)}</b></dd>
            <dt>${esc(t().built)}</dt><dd>${esc(fmtDate(v.built_at))} <span class="dim">(${esc(ago(v.built_at))})</span></dd>
            <dt>${esc(t().commit)}</dt><dd>${v.commit_url ? `<a href="${esc(v.commit_url)}" target="_blank" rel="noopener">${esc(v.commit)}</a>` : esc(v.commit)}</dd>
            <dt>${esc(t().run)}</dt><dd>${v.run_url ? `<a href="${esc(v.run_url)}" target="_blank" rel="noopener">#${esc(v.run_number)}</a>` : `<span class="dim">${esc(t().runNone)}</span>`}</dd>
            <dt>${esc(t().uptime)}</dt><dd>${esc(dur(v.uptime_s))}</dd>
            <dt>${esc(t().health)}</dt><dd><span class="status ok">OK</span> <a href="/api/health">/api/health</a></dd></dl></div>
            <p class="row"><a href="/changelog">${esc(t().changelogLink)}</a> <a href="/tests">${esc(t().testsLink)}</a> <a href="/brand">${esc(t().brandLink)}</a></p>`;
        } catch (e) { box.innerHTML = failBox(); $('#retry').onclick = draw; }
      } else if (sec === 'appearance') {
        const cur = store.get('map3d-ui-theme', 'auto');
        box.innerHTML = `<div class="card"><h3>${esc(t().theme)}</h3><div class="row" role="radiogroup" aria-label="${esc(t().theme)}">
          ${['light', 'dark', 'auto'].map(k => `<label><input type="radio" name="th" value="${k}" ${cur === k ? 'checked' : ''}> ${esc(t()[k])}</label>`).join('')}</div>
          <h3>${esc(t().language)}</h3><div class="row" role="radiogroup" aria-label="${esc(t().language)}">
          ${[['fr', 'Français'], ['en', 'English']].map(([k, l]) => `<label><input type="radio" name="lg" value="${k}" ${lang === k ? 'checked' : ''}> ${l}</label>`).join('')}</div></div>`;
        box.querySelectorAll('[name="th"]').forEach(r => { r.onchange = () => { store.set('map3d-ui-theme', r.value);
          if (r.value === 'auto') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = r.value; }; });
        box.querySelectorAll('[name="lg"]').forEach(r => { r.onchange = () => { lang = r.value; store.set('map3d-lang', lang); chrome(); draw(); }; });
      } else {
        box.innerHTML = `<p class="dim">${esc(t().logsHint)}</p><div class="log" id="log" role="log" aria-live="off"></div>`;
        const el = $('#log'); let first = true;
        const pump = async () => {
          try {
            const d = await getJson('/api/logs?since=' + logSeq);
            if (d.lines.length) {
              const atEnd = el.scrollTop + el.clientHeight >= el.scrollHeight - 20;
              el.insertAdjacentHTML('beforeend', d.lines.map(l => `<div class="${esc(l.level)}">${esc(l.line)}</div>`).join(''));
              logSeq = d.next; if (atEnd || first) el.scrollTop = el.scrollHeight;
            } else if (first) el.innerHTML = `<span class="dim">${esc(t().logsEmpty)}</span>`;
            first = false;
          } catch (e) {}
          timer = setTimeout(pump, 2000);
        };
        pump();
      }
    };
    window.addEventListener('popstate', () => { const s = params().section; sec = sections.includes(s) ? s : 'about'; draw(); });
    draw();
  }

  // ---------------------------------------------------------------- changelog
  async function changelog() {
    let data;
    try { data = await getJson('/api/changelog'); } catch (e) { main.innerHTML = `<h1>${esc(t().changelog)}</h1>` + failBox(); $('#retry').onclick = changelog; return; }
    const seen = store.get('map3d-changelog-seen', ''), newest = data.entries.length ? data.entries.map(e => e.date).sort().pop() : '';
    const text = i => (lang === 'fr' && i.fr) || i.en;
    let q = params().q || '';
    const draw = () => {
      const ql = q.trim().toLowerCase(), hash = decodeURIComponent(location.hash.slice(1));
      const shown = data.entries.map(e => ({ ...e, items: e.items.filter(i => !ql || (text(i) + ' ' + e.date).toLowerCase().includes(ql)) })).filter(e => e.items.length);
      main.innerHTML = `<h1>${esc(t().changelog)}</h1><p class="lead">${esc(t().lastSeen)}</p>
        <div class="row"><input type="search" id="q" value="${esc(q)}" placeholder="${esc(t().cSearch)}" aria-label="${esc(t().cSearch)}"></div>
        <div id="list">${shown.length ? shown.map(e => `<section class="entry ${hash === e.date ? 'hl' : ''}" id="${e.date}">
          <h3><a href="#${e.date}">${esc(e.date)}</a>${e.build ? `<span class="pill">${esc(t().build)} 1.0.${e.build}</span>` : ''}${e.date > seen ? `<span class="pill new">${esc(t().newBadge)}</span>` : ''}
          <button type="button" data-copy="${e.date}" class="small">${esc(t().copyLink)}</button></h3>
          <ul>${e.items.map(i => `<li>${esc(text(i))}</li>`).join('')}</ul></section>`).join('') : `<div class="empty">${esc(data.entries.length ? t().cEmpty : t().cNone)}</div>`}</div>`;
      const input = $('#q'); input.oninput = () => { q = input.value; setParams({ q }, false); const pos = input.selectionStart; draw(); const n = $('#q'); n.focus(); n.setSelectionRange(pos, pos); };
      main.querySelectorAll('[data-copy]').forEach(b => { b.onclick = () => { navigator.clipboard.writeText(location.origin + '/changelog#' + b.dataset.copy); window.diag && diag.toast(t().copied); }; });
      if (hash && $('#' + CSS.escape(hash))) $('#' + CSS.escape(hash)).scrollIntoView({ block: 'start' });
    };
    draw();
    window.addEventListener('hashchange', draw);
    window.addEventListener('popstate', () => { q = params().q || ''; draw(); });
    if (newest) store.set('map3d-changelog-seen', newest);
  }

  // ---------------------------------------------------------------- tests
  async function tests() {
    let state, table, failTable, poll = null;
    const load = async () => { state = await getJson('/api/tests'); };
    const statusCell = s => `<span class="status ${s === 'passed' ? 'ok' : s === 'failed' ? 'bad' : ''}">${esc(s === 'passed' ? t().ok : s === 'failed' ? t().ko : t().skip)}</span>`;
    const draw = () => {
      const r = state.report;
      main.innerHTML = `<h1>${esc(t().tests)}</h1><div class="row"><button type="button" class="primary ${state.running ? 'loading' : ''}" id="rerun" ${state.running ? 'disabled' : ''}>${esc(state.running ? t().running : t().rerun)}</button>
        ${r ? `<span class="dim">${esc(t().ran)} ${esc(fmtDate(r.ran_at))} (${esc(ago(r.ran_at))}) ${esc(t().onCommit)} ${esc(r.commit)} · v${esc(r.version)} · ${esc(t().duration)} ${esc(dur(r.duration_s))}${r.run_url ? ` · <a href="${esc(r.run_url)}" target="_blank" rel="noopener">${esc(t().ciRun)}</a>` : ''}</span>` : ''}</div>
        <div id="body">${r ? `<div class="row" style="margin:16px 0"><span class="status ok">${r.totals.passed} ${esc(t().passed)}</span><span class="status ${r.totals.failed ? 'bad' : ''}">${r.totals.failed} ${esc(t().failed)}</span><span class="status">${r.totals.skipped} ${esc(t().skipped)}</span></div>
          ${Date.now() - new Date(r.ran_at) > 86400000 ? `<p class="dim">${esc(t().stale)} ${esc(ago(r.ran_at))}.</p>` : ''}
          <h2>${esc(t().suites)}</h2><div id="suites"></div>
          <h2>${esc(t().failures)}</h2><div id="fails"></div>
          <h2>${esc(t().known)}</h2>${r.known_failures.length ? `<ul>${r.known_failures.map(k => `<li>${esc(k)}</li>`).join('')}</ul>` : `<p class="dim">${esc(t().noKnown)}</p>`}
          <h2>${esc(t().smokes)}</h2><div id="smoke"></div>`
          : `<div class="empty" style="margin-top:16px">${esc(t().noReport)}</div>`}</div>`;
      $('#rerun').onclick = async () => { try { await fetch('/api/tests/run', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }); } catch (e) {}
        await load(); draw(); watch(); };
      if (!r) return;
      const p = params(), sort = p.sort ? [{ key: p.sort, dir: p.dir === 'desc' ? 'desc' : 'asc' }] : [];
      const icon = { suite: '▤', passed: '✓', failed: '✗', skipped: '–', duration_s: '⏱', name: '▤', message: '✎' };
      table = VTable($('#suites'), { id: 'tests-suites', rows: r.suites, initial: { q: p.q || '', sort },
        labels: { search: t().tSearch, count: t().rows, empty: t().cEmpty, clear: lang === 'fr' ? 'Effacer la recherche' : 'Clear search', columns: lang === 'fr' ? 'Colonnes' : 'Columns', reset: lang === 'fr' ? 'Réinitialiser' : 'Reset', export: lang === 'fr' ? 'Exporter en CSV' : 'Export CSV', compact: lang === 'fr' ? 'Compact' : 'Compact', up: '↑', down: '↓', total: 'Total' },
        columns: [{ key: 'suite', label: t().suite, icon: icon.suite }, { key: 'passed', label: t().passed, type: 'number', icon: icon.passed, total: true },
          { key: 'failed', label: t().failed, type: 'number', icon: icon.failed, total: true, render: s => (s.failed ? `<span class="status bad">${s.failed}</span>` : '0') },
          { key: 'skipped', label: t().skipped, type: 'number', icon: icon.skipped, total: true }, { key: 'duration_s', label: t().seconds, type: 'number', icon: icon.duration_s, total: true, fmt: v => Math.round(v * 100) / 100 }],
        onState: s => setParams({ q: s.q, sort: s.sort[0] ? s.sort[0].key : '', dir: s.sort[0] && s.sort[0].dir === 'desc' ? 'desc' : '' }, false) });
      if (r.failures.length) failTable = VTable($('#fails'), { id: 'tests-failures', rows: r.failures,
        labels: { search: t().tSearch, count: t().rows }, columns: [{ key: 'suite', label: t().suite, icon: icon.suite }, { key: 'name', label: t().test, icon: icon.name }, { key: 'message', label: t().message, icon: icon.message }] });
      else $('#fails').innerHTML = `<p class="dim"><span class="status ok">${esc(t().noFailures)}</span></p>`;
      getJson('/api/smoke').then(d => {
        $('#smoke').innerHTML = d.shots.length ? `<div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(220px,1fr))">${d.shots.map(f => `<figure class="sw" style="margin:0"><a href="/smoke/${esc(f)}" target="_blank" rel="noopener"><img src="/smoke/${esc(f)}" alt="${esc(f.replace('.png', ''))}" loading="lazy" style="width:100%;display:block"></a><div>${esc(f.replace('.png', ''))}</div></figure>`).join('')}</div>` : `<p class="dim">${esc(t().smokesNone)}</p>`;
      }).catch(() => {});
    };
    const watch = () => { clearTimeout(poll); if (!state.running) return; poll = setTimeout(async () => { await load(); draw(); watch(); }, 3000); };
    try { await load(); } catch (e) { main.innerHTML = `<h1>${esc(t().tests)}</h1>` + failBox(); $('#retry').onclick = tests; return; }
    draw(); watch();
  }

  // ---------------------------------------------------------------- brand
  function lum(rgb) { const f = c => { c /= 255; return c <= .03928 ? c / 12.92 : Math.pow((c + .055) / 1.055, 2.4); }; return .2126 * f(rgb[0]) + .7152 * f(rgb[1]) + .0722 * f(rgb[2]); }
  function toRgb(css) { const c = document.createElement('canvas').getContext('2d'); c.fillStyle = '#000'; c.fillStyle = css; const h = c.fillStyle;
    if (h[0] === '#') return [1, 3, 5].map(i => parseInt(h.substr(i, 2), 16)); const m = h.match(/[\d.]+/g); return m ? m.slice(0, 3).map(Number) : [0, 0, 0]; }
  function ratio(a, b) { const x = lum(toRgb(a)), y = lum(toRgb(b)), [hi, lo] = x > y ? [x, y] : [y, x]; return ((hi + .05) / (lo + .05)).toFixed(1); }
  function brand() {
    const cs = getComputedStyle(document.documentElement), v = n => cs.getPropertyValue(n).trim();
    const colors = ['--bg', '--panel', '--card', '--line', '--text', '--dim', '--accent', '--accent-ink', '--ok', '--warn', '--bad'];
    const spaces = ['--s1', '--s2', '--s3', '--s4', '--s5', '--s6'], sizes = ['--fs-sm', '--fs', '--fs-lg', '--fs-xl', '--fs-2xl'];
    main.innerHTML = `<h1>${esc(t().brand)}</h1><p class="lead">${esc(t().brandLead)}</p>
      <h2>${esc(t().logo)}</h2><div class="row card"><img src="/favicon.svg" alt="" width="64" height="64" style="border-radius:14px"><a href="/favicon.svg" download="cartes-3d.svg">${esc(t().download)}</a><a href="/favicon.ico" download>favicon.ico</a></div>
      <h2>${esc(t().colors)}</h2><div class="grid">${colors.map(c => `<div class="sw"><i style="background:var(${c})"></i><div><b>${c}</b><br>${esc(v(c))}<br><span class="dim">${esc(t().contrast)} ${ratio(v(c), c === '--bg' || c === '--panel' || c === '--card' ? v('--text') : v('--panel'))}:1</span></div></div>`).join('')}</div>
      <h2>${esc(t().type)}</h2><div class="card">${sizes.map(s => `<div style="font-size:var(${s})"><span class="dim small">${s} · ${esc(v(s))}</span> Val-d’Or, cartes en trois dimensions</div>`).join('')}</div>
      <h2>${esc(t().spacing)}</h2><div class="card"><div class="row">${spaces.map(s => `<div><div style="width:var(${s});height:var(${s});background:var(--accent);border-radius:2px"></div><span class="small dim">${s} ${esc(v(s))}</span></div>`).join('')}
        <div><div style="width:48px;height:32px;border:2px solid var(--accent);border-radius:var(--r-sm)"></div><span class="small dim">--r-sm</span></div>
        <div><div style="width:48px;height:32px;border:2px solid var(--accent);border-radius:var(--r)"></div><span class="small dim">--r</span></div></div></div>
      <h2>${esc(t().components)}</h2><div class="card">
        <h3>${esc(t().states)}</h3><div class="row"><button type="button">${esc(t().btnDefault)}</button><button type="button" class="primary">${esc(t().btnPrimary)}</button>
          <button type="button" disabled title="${esc(t().btnDisabled)}">${esc(t().btnDisabled)}</button><button type="button" class="loading">${esc(t().btnLoading)}</button></div>
        <div class="row" style="margin-top:12px"><label>${esc(t().inputLabel)} <input type="text" value="Val-d’Or"></label><span class="status ok">${esc(t().ok)}</span><span class="status warn">${esc(t().stale.replace(/ de$/, ''))}</span><span class="status bad">${esc(t().ko)}</span><span class="pill">${esc(t().build)} 1.0</span></div>
        <div class="empty" style="margin-top:12px">${esc(t().empty)}</div><div class="err-box" style="margin-top:12px">${esc(t().error)}</div></div>
      <h2>${esc(t().voice)}</h2><div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(260px,1fr))"><div class="card"><h3>${esc(t().voiceUse)}</h3>${esc(t().useWords)}</div><div class="card"><h3>${esc(t().voiceAvoid)}</h3>${esc(t().avoidWords)}</div></div>`;
  }

  chrome();
  ({ settings, changelog, tests, brand }[page] || (() => {}))();
})();
