// /status: is the local server answering, which build is it, and what does it hold. Every value is read live from
// /api/health, /api/models, /api/themes and /api/tests; nothing here is typed by hand. Registered on window.mapPages.
(function () {
  async function status(ctx) {
    const { main, esc, t, getJson, fmtDate, dur, failBox } = ctx;
    let timer = null;

    // One request, timed, so the page can show a real response time.
    const timed = async url => { const t0 = performance.now(); const data = await getJson(url); return { data, ms: Math.round(performance.now() - t0) }; };

    const draw = async () => {
      clearTimeout(timer);
      try {
        const [health, models, themes, tests] = await Promise.all([
          timed('/api/health'), getJson('/api/models'), getJson('/api/themes'), getJson('/api/tests'),
        ]);
        const v = health.data, report = tests.report;
        main.innerHTML = `<h1>${esc(t().statusPage)}</h1>
          <h2>${esc(t().sServer)}</h2><div class="card"><dl class="kv">
            <dt>${esc(t().status)}</dt><dd><span class="status ok">${esc(t().sOk)}</span></dd>
            <dt>${esc(t().sLatency)}</dt><dd>${health.ms} ms</dd>
            <dt>${esc(t().version)}</dt><dd><b>v${esc(v.version)}</b> <span class="dim">${esc(v.commit)}</span></dd>
            <dt>${esc(t().built)}</dt><dd>${esc(fmtDate(v.built_at))}</dd>
            <dt>${esc(t().uptime)}</dt><dd>${esc(dur(v.uptime_s))}</dd>
            <dt>${esc(t().sChecked)}</dt><dd>${esc(fmtDate(new Date().toISOString()))}</dd></dl></div>
          <h2>${esc(t().sData)}</h2><div class="card"><dl class="kv">
            <dt>${esc(t().sModels)}</dt><dd>${models.length}</dd>
            <dt>${esc(t().sThemes)}</dt><dd>${themes.length}</dd></dl></div>
          <h2>${esc(t().sTests)}</h2><div class="card">${report
            ? `<span class="status ${report.totals.failed ? 'bad' : 'ok'}">${report.totals.passed} ${esc(t().passed)}, ${report.totals.failed} ${esc(t().failed)}</span> <a href="/tests">${esc(t().testsLink)}</a>`
            : `<span class="dim">${esc(t().sNoReport)}</span> <a href="/tests">${esc(t().testsLink)}</a>`}</div>
          <p class="row"><a href="https://villevd.ca/carte" target="_blank" rel="noopener">${esc(t().sPublic)}</a> <span class="dim small">${esc(t().sRefresh)}</span></p>`;
      } catch (e) {
        // The server is the thing being checked: say it is down instead of leaving a blank page.
        main.innerHTML = `<h1>${esc(t().statusPage)}</h1><p><span class="status bad">${esc(t().sDown)}</span></p>${failBox()}`;
        const retry = main.querySelector('#retry'); if (retry) retry.onclick = draw;
      }
      timer = setTimeout(draw, 10000);
    };
    draw();
  }

  (window.mapPages = window.mapPages || {}).status = status;
})();
