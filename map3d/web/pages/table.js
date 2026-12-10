// Shared data table: icons, sortable headers (shift-click adds a second sort), search ("/" focuses it), show/hide,
// reorder and resize columns, density, CSV export of exactly the rows shown, totals for numeric columns.
// View state (search, sort) goes to the URL; columns and density are remembered per table in localStorage.
(function () {
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
  };
  const csvCell = v => { let s = String(v == null ? '' : v); if (/^[=+\-@]/.test(s)) s = "'" + s; return /[",\n;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };

  // opts: { id, columns:[{key,label,icon,type:'text'|'number'|'date',render(row),value(row),width,hidden}], rows, labels, onState(state) }
  window.VTable = function (root, opts) {
    const L = Object.assign({ search: 'Rechercher', count: n => `${n} lignes`, empty: 'Aucun résultat', clear: 'Effacer la recherche', none: 'Rien à afficher',
      columns: 'Colonnes', reset: 'Réinitialiser', export: 'Exporter en CSV', compact: 'Compact', comfortable: 'Confortable', up: 'Monter', down: 'Descendre', total: 'Total' }, opts.labels || {});
    const key = 'vtable:' + opts.id;
    const saved = store.get(key, {});
    const cols = opts.columns;
    const st = {
      q: opts.initial && opts.initial.q || '', sort: opts.initial && opts.initial.sort || [],
      order: (saved.order || []).filter(k => cols.some(c => c.key === k)), hidden: saved.hidden || cols.filter(c => c.hidden).map(c => c.key),
      widths: saved.widths || {}, dense: saved.dense !== undefined ? saved.dense : true, menu: false,
    };
    for (const c of cols) if (!st.order.includes(c.key)) st.order.push(c.key);
    const val = (c, r) => (c.value ? c.value(r) : r[c.key]);
    const persist = () => store.set(key, { order: st.order, hidden: st.hidden, widths: st.widths, dense: st.dense });
    const emit = () => { if (opts.onState) opts.onState({ q: st.q, sort: st.sort.slice(), menu: st.menu }); };
    const visible = () => st.order.map(k => cols.find(c => c.key === k)).filter(c => c && !st.hidden.includes(c.key));

    function rowsShown() {
      const q = st.q.trim().toLowerCase();
      let rows = opts.rows.filter(r => !q || cols.some(c => String(val(c, r) == null ? '' : val(c, r)).toLowerCase().includes(q)));
      rows = rows.slice().sort((a, b) => {
        for (const s of st.sort) {
          const c = cols.find(x => x.key === s.key); if (!c) continue;
          let x = val(c, a), y = val(c, b);
          if (c.type === 'number') { x = +x || 0; y = +y || 0; } else { x = String(x == null ? '' : x); y = String(y == null ? '' : y); }
          if (x < y) return s.dir === 'desc' ? 1 : -1;
          if (x > y) return s.dir === 'desc' ? -1 : 1;
        }
        return 0;
      });
      return rows;
    }
    function sortBy(k, add) {
      const cur = st.sort.find(s => s.key === k);
      if (add) { if (cur) cur.dir = cur.dir === 'asc' ? 'desc' : 'asc'; else st.sort.push({ key: k, dir: 'asc' }); }
      else st.sort = [{ key: k, dir: cur && cur.dir === 'asc' ? 'desc' : 'asc' }];
      emit(); draw();
    }
    function exportCsv(rows, vc) {
      const lines = [vc.map(c => csvCell(c.label)).join(',')].concat(rows.map(r => vc.map(c => csvCell(val(c, r))).join(',')));
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv' }));
      a.download = opts.id + '.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    }
    function draw() {
      const vc = visible(), rows = rowsShown();
      const sortIcon = c => { const i = st.sort.findIndex(s => s.key === c.key); return i < 0 ? '' : `<span class="vt-chev" aria-hidden="true">${st.sort[i].dir === 'asc' ? '▲' : '▼'}${st.sort.length > 1 ? i + 1 : ''}</span>`; };
      const head = vc.map(c => {
        const i = st.sort.find(s => s.key === c.key);
        return `<th scope="col" class="${c.type === 'number' ? 'num' : ''}" style="${st.widths[c.key] ? 'width:' + st.widths[c.key] + 'px' : ''}" aria-sort="${i ? (i.dir === 'asc' ? 'ascending' : 'descending') : 'none'}">
          <button type="button" class="vt-h" data-k="${esc(c.key)}">${c.icon ? `<span class="vt-ic" aria-hidden="true">${c.icon}</span>` : ''}<span>${esc(c.label)}</span>${sortIcon(c)}</button>
          <span class="vt-grip" data-k="${esc(c.key)}" role="separator" aria-orientation="vertical" tabindex="-1"></span></th>`;
      }).join('');
      const body = rows.length ? rows.map((r, ri) => `<tr data-ri="${ri}" class="${opts.onRow ? 'vt-row ' : ''}${opts.rowClass ? opts.rowClass(r) : ''}" ${opts.onRow ? 'tabindex="0"' : ''}>${vc.map(c => `<td class="${c.type === 'number' ? 'num' : ''}">${c.render ? c.render(r) : esc(val(c, r))}</td>`).join('')}</tr>`).join('')
        : `<tr><td colspan="${vc.length}" class="vt-empty">${opts.rows.length ? `${esc(L.empty)} <button type="button" class="vt-clear">${esc(L.clear)}</button>` : esc(L.none)}</td></tr>`;
      const foot = vc.some(c => c.type === 'number' && c.total) ? `<tfoot><tr>${vc.map((c, i) => {
        if (c.type !== 'number' || !c.total) return `<td>${i === 0 ? esc(L.total) : ''}</td>`;
        const nums = rows.map(r => val(c, r)).filter(v => v !== null && v !== undefined && v !== '' && !isNaN(+v));
        return `<td class="num">${nums.length ? (c.fmt ? c.fmt(nums.reduce((a, b) => a + +b, 0)) : nums.reduce((a, b) => a + +b, 0)) : ''}</td>`; }).join('')}</tr></tfoot>` : '';
      const menu = st.menu ? `<div class="vt-menu" role="dialog" aria-label="${esc(L.columns)}">${st.order.map((k, i) => { const c = cols.find(x => x.key === k);
        return `<div class="vt-mrow"><label><input type="checkbox" data-show="${esc(k)}" ${st.hidden.includes(k) ? '' : 'checked'}> ${esc(c.label)}</label>
          <button type="button" data-mv="${esc(k)}:-1" aria-label="${esc(L.up)}" ${i === 0 ? 'disabled' : ''}>↑</button><button type="button" data-mv="${esc(k)}:1" aria-label="${esc(L.down)}" ${i === st.order.length - 1 ? 'disabled' : ''}>↓</button></div>`; }).join('')}
        <div class="vt-mrow"><label><input type="checkbox" data-dense ${st.dense ? 'checked' : ''}> ${esc(L.compact)}</label><button type="button" data-reset>${esc(L.reset)}</button></div></div>` : '';
      root.innerHTML = `<div class="vt ${st.dense ? 'dense' : ''}">
        <div class="vt-bar"><input type="search" class="vt-q" placeholder="${esc(L.search)}  ( / )" aria-label="${esc(L.search)}" value="${esc(st.q)}">
          <span class="vt-count" aria-live="polite">${esc(L.count(rows.length))}</span>
          <span class="vt-sp"></span><button type="button" data-export>${esc(L.export)}</button>
          <span class="vt-wrap"><button type="button" data-cols aria-expanded="${st.menu}">${esc(L.columns)}</button>${menu}</span></div>
        <div class="vt-scroll"><table><thead><tr>${head}</tr></thead><tbody>${body}</tbody>${foot}</table></div></div>`;
      if (opts.onRow) root.querySelectorAll('tbody tr[data-ri]').forEach(tr => {
        const go = e => { if (e.target.closest('a,button')) return; opts.onRow(rows[+tr.dataset.ri]); };
        tr.onclick = go; tr.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(e); } };
      });
      const q = root.querySelector('.vt-q');
      q.oninput = () => { st.q = q.value; emit(); const pos = q.selectionStart; draw(); const n = root.querySelector('.vt-q'); n.focus(); n.setSelectionRange(pos, pos); };
      root.querySelectorAll('.vt-h').forEach(b => { b.onclick = e => sortBy(b.dataset.k, e.shiftKey); });
      const clr = root.querySelector('.vt-clear'); if (clr) clr.onclick = () => { st.q = ''; emit(); draw(); };
      root.querySelector('[data-export]').onclick = () => exportCsv(rows, vc);
      root.querySelector('[data-cols]').onclick = () => { st.menu = !st.menu; emit(); draw(); };
      root.querySelectorAll('[data-show]').forEach(i => { i.onchange = () => { const k = i.dataset.show; st.hidden = i.checked ? st.hidden.filter(x => x !== k) : st.hidden.concat(k); persist(); draw(); }; });
      root.querySelectorAll('[data-mv]').forEach(b => { b.onclick = () => { const [k, d] = b.dataset.mv.split(':'), i = st.order.indexOf(k), j = i + +d;
        if (j >= 0 && j < st.order.length) { st.order.splice(j, 0, st.order.splice(i, 1)[0]); persist(); draw(); } }; });
      const dn = root.querySelector('[data-dense]'); if (dn) dn.onchange = () => { st.dense = dn.checked; persist(); draw(); };
      const rs = root.querySelector('[data-reset]'); if (rs) rs.onclick = () => { st.order = cols.map(c => c.key); st.hidden = cols.filter(c => c.hidden).map(c => c.key); st.widths = {}; st.dense = true; persist(); draw(); };
      root.querySelectorAll('.vt-grip').forEach(g => {
        g.addEventListener('pointerdown', e => {
          e.preventDefault(); g.setPointerCapture(e.pointerId);
          const th = g.parentElement, x0 = e.clientX, w0 = th.getBoundingClientRect().width;
          const move = ev => { th.style.width = Math.max(48, Math.round(w0 + ev.clientX - x0)) + 'px'; };
          const up = ev => { g.releasePointerCapture(e.pointerId); g.removeEventListener('pointermove', move); g.removeEventListener('pointerup', up);
            st.widths[g.dataset.k] = Math.max(48, Math.round(w0 + ev.clientX - x0)); persist(); };
          g.addEventListener('pointermove', move); g.addEventListener('pointerup', up);
        });
      });
    }
    document.addEventListener('keydown', e => {
      if (e.key === '/' && !/^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || '')) { const q = root.querySelector('.vt-q'); if (q) { e.preventDefault(); q.focus(); } }
    });
    draw();
    return { set(rows) { opts.rows = rows; draw(); }, state: st, redraw: draw };
  };
})();
