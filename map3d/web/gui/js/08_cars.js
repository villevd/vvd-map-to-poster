// ---- cars from the aerial pictures: the Insights tab shows how many there are, and Detect cars finds them --------
// The viewer draws them when the model loads (carsUrl), so after a detection the model is reopened to show them.
let carsPoll = null;

async function refreshCars() {
  const box = $('#carsBox');
  if (!box) return;
  if (!selected || !selected.endsWith('.db')) { box.innerHTML = ''; return; }
  const file = selected;
  let n = null;
  try {
    const r = await fetch('/api/cars?map=' + encodeURIComponent(file), { cache: 'no-store' });
    if (r.ok) { const d = await r.json(); if (d.detected !== false) n = d.cars.length; }
  } catch (e) { /* no file yet: shown as none */ }
  if (file !== selected) return;                 // another model was opened meanwhile
  let st = { state: 'idle' };
  try { st = await api('/api/detect-cars'); } catch (e) { /* an older server: no detection */ }
  if (file !== selected) return;
  if (st.state === 'running' && st.map === file) { startCarsPoll(file); return; }
  renderCarsCard(file, n, st.map === file ? st : null);
}

function renderCarsCard(file, n, st) {
  const box = $('#carsBox');
  if (!box) return;
  const text = n == null ? 'No cars found for this map yet.' : `${n.toLocaleString('en-US')} cars seen in the aerial pictures.`;
  const last = st && st.lines && st.lines.length ? st.lines[st.lines.length - 1] : '';
  const msg = st && st.state === 'error' ? last : (st && st.state === 'done' ? last : '');
  box.innerHTML = `<div class="card" style="padding:12px 14px;margin-bottom:10px">
      <div class="rowk" style="border:0;padding:0"><span>Cars from the aerial pictures</span></div>
      <div class="dim">${esc(text)}</div>
      <div class="acts">
        <button type="button" class="mini-btn" id="detectCars">${n == null ? 'Detect cars' : 'Detect again'}</button>
        ${st && st.state === 'done' ? '<button type="button" class="mini-btn" id="reloadCars">Reload model</button>' : ''}
      </div>
      <div class="dim" id="carsMsg" role="status" style="margin-top:8px">${esc(msg)}</div>
    </div>`;
  $('#detectCars').onclick = () => startDetectCars(file);
  const rb = $('#reloadCars');
  if (rb) rb.onclick = () => openModel(file);
}

function renderCarsProgress(st) {
  const box = $('#carsBox');
  if (!box) return;
  const pct = st.total ? Math.round(100 * st.done / st.total) : 0;
  const detail = st.total ? `${pct}% · ${st.done} of ${st.total} windows · ${st.count} cars so far`
    : 'Starting: loading the detector and the aerial pictures…';
  box.innerHTML = `<div class="card" style="padding:12px 14px;margin-bottom:10px">
      <div class="rowk" style="border:0;padding:0"><span>Finding cars</span><b>${pct}%</b></div>
      <div class="meter"><i style="width:${pct}%"></i></div>
      <div class="dim" role="status">${esc(detail)}. This takes a while on a computer without a graphics card.</div>
    </div>`;
}

async function startDetectCars(file) {
  const box = $('#carsBox');
  try {
    await api('/api/detect-cars', { map: file });
  } catch (e) {
    if (box) { const m = $('#carsMsg') || box; m.textContent = e.message; }
    return;
  }
  startCarsPoll(file);
}

function startCarsPoll(file) {
  clearInterval(carsPoll);
  let since = 0;
  renderCarsProgress({ done: 0, total: 0, count: 0 });
  carsPoll = setInterval(async () => {
    let st;
    try { st = await api(`/api/detect-cars?since=${since}`); } catch (e) { return; }
    since = st.next || since;
    if (st.state === 'running') { if (file === selected && st.map === file) renderCarsProgress(st); return; }
    clearInterval(carsPoll); carsPoll = null;
    if (file === selected) refreshCars();
  }, 800);
}
