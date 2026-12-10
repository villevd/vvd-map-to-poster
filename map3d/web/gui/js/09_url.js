// ---- URL state: tab, open model, library search and sort live in the address bar --------------------------------
// ?tab=library&map=Val-d-Or.db&q=midnight&sort=mtime&dir=desc. A refresh, Back or a pasted link restores the same view.
// Defaults are left out; typing replaces the history entry, a tab or model change adds one (Back returns to the last).
const URL_KEYS = ['tab', 'map', 'q', 'sort', 'dir'];
let urlReady = false, fromPop = false;
function syncUrl(patch, push) {
  if (fromPop) return;
  const cur = Object.fromEntries(new URLSearchParams(location.search));
  const next = { ...cur, ...patch };
  if (next.tab === 'create') delete next.tab;
  const p = new URLSearchParams();
  for (const k of URL_KEYS) if (next[k]) p.set(k, next[k]);
  const url = location.pathname + (p.toString() ? '?' + p : '');
  if (url !== location.pathname + location.search) history[push && urlReady ? 'pushState' : 'replaceState'](null, '', url);
}
{
  const _showTab = showTab, _openModel = openModel;
  showTab = function (name) { _showTab(name); syncUrl({ tab: currentTab }, true); };
  openModel = function (file) { _openModel(file); syncUrl({ map: file }, true); };
  const p = new URLSearchParams(location.search);
  if (p.get('map')) store.set('map3d-open', p.get('map'));            // loadModels reopens it
  if (TABS.includes(p.get('tab'))) _showTab(p.get('tab'));
  addEventListener('popstate', () => {
    const q = new URLSearchParams(location.search);
    fromPop = true;
    try {
      _showTab(TABS.includes(q.get('tab')) ? q.get('tab') : 'create');
      if (q.get('map') && q.get('map') !== selected && modelMeta[q.get('map')]) _openModel(q.get('map'));
    } finally { fromPop = false; }
  });
  setTimeout(() => { urlReady = true; }, 4000);                         // the first automatic opens do not add entries
  // Version and build time, discreetly, where the user checks freshness.
  fetch('/api/version', { cache: 'no-store' }).then(r => r.json()).then(v => {
    const s = Math.max(0, (Date.now() - new Date(v.built_at).getTime()) / 1000);
    const ago = s < 60 ? 'à l’instant' : s < 3600 ? `il y a ${Math.floor(s / 60)} min` : s < 86400 ? `il y a ${Math.floor(s / 3600)} h` : `il y a ${Math.floor(s / 86400)} j`;
    const el = $('#buildTag'); el.textContent = `v${v.version} · ${ago} · ${v.commit}`; el.title = new Date(v.built_at).toLocaleString('fr-CA');
  }).catch(() => {});
}
