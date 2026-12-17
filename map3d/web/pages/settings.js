// /settings: about (real version and health), appearance (theme and language kept in localStorage) and the live server log.
// Registered on window.mapPages and run by pages.js, which loads after this file.
(function () {
  async function settings(ctx) {
    const { main, $, esc, t, params, setParams, getJson, fmtDate, ago, dur, failBox, store, chrome } = ctx;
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
          ${[['fr', 'Français'], ['en', 'English']].map(([k, l]) => `<label><input type="radio" name="lg" value="${k}" ${ctx.lang() === k ? 'checked' : ''}> ${l}</label>`).join('')}</div></div>`;
        box.querySelectorAll('[name="th"]').forEach(r => { r.onchange = () => { store.set('map3d-ui-theme', r.value);
          if (r.value === 'auto') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = r.value; }; });
        box.querySelectorAll('[name="lg"]').forEach(r => { r.onchange = () => { ctx.setLang(r.value); chrome(); draw(); }; });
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
  (window.mapPages = window.mapPages || {}).settings = settings;
})();
