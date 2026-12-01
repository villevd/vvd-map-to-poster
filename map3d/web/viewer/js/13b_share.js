// ---------------------------------------------------------------- shareable link: the view in the address bar
// #lat=..&lon=..&d=..&az=..&pol=..&ty=..&sky=1&s=..&theme=..
// The camera is the point it looks at (lat/lon and height), its distance, compass direction and tilt; s holds the
// settings the browser remembers (14_settings.js) and theme the map's colour theme. Opening the link applies them over
// this browser's saved settings; moving the view rewrites the address without reloading the page.
const SHARE = new URLSearchParams(location.hash.slice(1));
const SHARE_ON = SHARE.has('lat') && SHARE.has('lon');
function shareSettings() {   // the settings from the link, or null
  if (!SHARE.has('s')) return null;
  try { return JSON.parse(SHARE.get('s')) || null; } catch (e) { return null; }
}
function shareCamera() {   // where the camera is now, in the terms the link uses
  const off = camera.position.clone().sub(controls.target), r = Math.max(1e-6, off.length());
  const [lon, lat] = metresToLonLat(controls.target.x, -controls.target.z);
  const d = (v, k) => +v.toFixed(k);
  return { lat: d(lat, 6), lon: d(lon, 6), d: d(r, 1), az: d(Math.atan2(off.x, off.z) * 180 / Math.PI, 1),
    pol: d(Math.acos(THREE.MathUtils.clamp(off.y / r, -1, 1)) * 180 / Math.PI, 1),
    ty: d(controls.target.y / root.scale.y, 1), sky: skyDir ? 1 : 0 };
}
function shareApplyCamera() {   // true when the link set the camera (then the saved camera and the sky view are skipped)
  if (!SHARE_ON) return false;
  const lat = +SHARE.get('lat'), lon = +SHARE.get('lon');
  if (!isFinite(lat) || !isFinite(lon)) return false;
  const [x, north] = lonLatToMetres(lon, lat);
  controls.target.set(x, (+SHARE.get('ty') || 0) * root.scale.y, -north);
  const r = +SHARE.get('d') || startDist, az = (+SHARE.get('az') || 0) * Math.PI / 180, pol = (+SHARE.get('pol') || 60) * Math.PI / 180;
  camera.position.set(controls.target.x + r * Math.sin(pol) * Math.sin(az), controls.target.y + r * Math.cos(pol),
    controls.target.z + r * Math.sin(pol) * Math.cos(az));
  controls.update();
  if (SHARE.get('sky') === '1') horizonView();
  return true;
}
function shareUrl() {   // the page address with this view and these settings in it
  const p = new URLSearchParams();
  if (CFG.geo) { const c = shareCamera(); for (const k in c) p.set(k, c[k]); }
  if (typeof viewGather === 'function') p.set('s', JSON.stringify(viewGather()));
  const theme = $('themeSel') && $('themeSel').value; if (theme) p.set('theme', theme);
  return location.href.split('#')[0] + '#' + p.toString();
}
let shareTimer = 0;
function shareWriteSoon() {   // the address bar follows the view and the settings, a little after they stop changing
  clearTimeout(shareTimer);
  shareTimer = setTimeout(() => {
    try { history.replaceState(null, '', shareUrl()); } catch (e) { /* a sandboxed frame may refuse the address bar: the view still works */ }
  }, 400);
}
const shareBtn = $('shareBtn');
if (shareBtn) shareBtn.onclick = async () => {
  const url = shareUrl();
  try { await navigator.clipboard.writeText(url); shareBtn.textContent = 'Link copied'; }
  catch (e) { window.prompt('Copy this link', url); }
  setTimeout(() => { shareBtn.textContent = 'Copy link to this view'; }, 2000);
};
