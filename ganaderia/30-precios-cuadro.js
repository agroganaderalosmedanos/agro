// ══ n12 -- PRECIOS DE INSUMOS EN UN CUADRO (Crist, 31/12/2026) ══════════════
// Como el de Agricultura: un renglón por insumo y una columna por mes. El precio de
// un mes vale para los siguientes hasta que se carga otro. Marca lo que falta y lo
// que se usó con un precio de un mes anterior. Se guarda solo, casillero por casillero,
// como valorización del día 1 (igual que "Precios del mes"). El precio de una compra
// no se toca desde acá: se corrige en el detalle del producto.
const ipqN_ = v => new Intl.NumberFormat('es-AR', { maximumFractionDigits: 2 }).format(v);
const ipqMes_ = ym => { const n = ip330NombreMes_(ym); return n.slice(0, 3).toLowerCase() + ' ' + ym.slice(2, 4); };
// 7,80  7.80  35.000  1.234,50
function ipqLeer_(s) { s = String(s).trim().replace(/\s|\$/g, ''); if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.'); else if (/^[1-9]\d{0,2}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, ''); return /^\d+(\.\d+)?$/.test(s) && +s > 0 ? +s : null; }
function ipqDatos_() {
  const camps = (S.cache.campanas || []).slice().sort((a, b) => String(b.fecha_inicio).localeCompare(String(a.fecha_inicio)));
  const camp = camps.find(c => String(c.campana_id) === String(S._ipCamp)) || camps.find(c => c.activa === true || String(c.activa).toUpperCase() === 'TRUE') || camps[0];
  const M = ip330Meses_(camp).filter(ym => ym <= today().slice(0, 7)), rec = {}, uso = {};
  (S.cache.compras_insumos || []).forEach(c => { if (Number(c.precio_unitario) > 0) (rec[String(c.producto_id)] = rec[String(c.producto_id)] || []).push(c); });
  Object.values(rec).forEach(l => l.sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)) || (Number(a.compra_id) || 0) - (Number(b.compra_id) || 0)));
  (S.cache.consumos_insumos || []).forEach(c => { const p = String(c.producto_id), ym = String(c.fecha || '').slice(0, 7), u = uso[p] = uso[p] || {}, x = u[ym] = u[ym] || { q: 0, primero: '9' }; x.q += Number(c.cantidad) || 0; if (String(c.fecha) < x.primero) x.primero = String(c.fecha); });
  const R = ((S.catalogs && S.catalogs.productos) || []).filter(p => ['alimentacion', 'veterinaria'].includes(mgNor_(p.categoria))).map(p => ({ p, id: String(p.producto_id), rec: rec[String(p.producto_id)] || [], uso: uso[String(p.producto_id)] || {} }))
    .filter(r => M.some(ym => r.uso[ym]) || (S._ipTodos && mgActivo_(r.p)));
  return { camps, camp, M, R };
}
function ipqCelda_(r, ym) {
  const mes = r.rec.filter(c => String(c.fecha).slice(0, 7) === ym), ant = r.rec.filter(c => String(c.fecha).slice(0, 7) < ym).pop() || null, u = r.uso[ym], v = mes[mes.length - 1] || ant;
  const compra = mes.length > 0 && !ip330EsValuacion_(mes[mes.length - 1]), dias = {}; mes.forEach(c => { dias[c.fecha] = (dias[c.fecha] || 0) + 1; });
  // con el precio cargado a mitad de mes, lo que se usó antes salió con el anterior
  const antes = mes.length && u && u.primero < String(mes[0].fecha);
  const est = mes.length ? (Object.values(dias).some(n => n > 1) && new Set(mes.map(c => +c.precio_unitario)).size > 1 ? 'dup' : 'pp') : u ? (ant ? 'rv' : 'fa') : 'he';
  return { v, mes, ant, u, compra, antes, est };
}
const ipqRevisar_ = (r, M) => M.filter(ym => ['rv', 'fa', 'dup'].includes(ipqCelda_(r, ym).est));
const ipqLista_ = D => { const q = mgNor_(S._ipQ || ''); return D.R.filter(r => (!S._ipSolo || ipqRevisar_(r, D.M).length) && (!q || mgNor_(r.p.nombre + ' ' + r.p.categoria).includes(q))); };
function ipqTitulo_(r, ym, c) {
  return (c.u ? `Se usaron ${fn(c.u.q)} ${r.p.unidad || ''} en ${ipqMes_(ym)}. ` : `No se usó en ${ipqMes_(ym)}. `) + (c.mes.length ? c.mes.map(x => (ip330EsValuacion_(x) ? 'Cargado' : 'Compra') + ' del ' + fd(x.fecha) + ': $ ' + ipqN_(+x.precio_unitario)).join('; ') + '.' + (c.compra ? ' El precio de una compra se corrige en el detalle del producto.' : '') + (c.antes ? ' Lo que se usó antes de esa fecha salió con el precio anterior.' : '') : c.v ? `Viene del ${fd(c.v.fecha)}.` : 'Sin ningún precio hasta ese mes.');
}
function ipqFila_(r, M) {
  const n = M.filter(ym => ipqCelda_(r, ym).est === 'rv').length;
  return `<th scope="row"><a href="javascript:void(0)" onclick="S._ipProd='${r.id}';S._ipVista='detalle';render()" title="Ver el detalle">${mgEsc_(r.p.nombre)}</a><small>por ${mgEsc_(String(r.p.unidad || 'unidad').toLowerCase())}</small></th>${M.map(ym => { const c = ipqCelda_(r, ym); return `<td class="${c.est}${c.compra ? ' co' : ''}"><input data-p="${r.id}" data-ym="${ym}" inputmode="decimal" autocomplete="off" value="${c.v ? ipqN_(+c.v.precio_unitario) : ''}"${c.compra ? ' readonly' : ''} title="${mgEsc_(ipqTitulo_(r, ym, c))}" aria-label="${mgEsc_(r.p.nombre + ', ' + ipqMes_(ym) + '. ' + ipqTitulo_(r, ym, c))}"></td>`; }).join('')}<td class="ac">${n ? `<button class="btn btn-secondary btn-sm" data-si="${r.id}">${n === 1 ? 'Sigue igual' : 'Siguen iguales'}</button>` : ''}</td>`;
}
function ipqTabla_(D) {
  const V = ipqLista_(D); if (!V.length) return `<p class="helper-text">${S._ipSolo ? 'No hay nada para revisar.' : 'Ningún insumo coincide.'}</p>`;
  return `<div class="ipq-w"><table class="ipq"><thead><tr><th>Insumo</th>${D.M.map(ym => `<th>${ipqMes_(ym)}</th>`).join('')}<th></th></tr></thead><tbody>${['Alimentación', 'Veterinaria'].map(cat => { const l = V.filter(r => mgNor_(r.p.categoria) === mgNor_(cat)).sort((a, b) => a.p.nombre.localeCompare(b.p.nombre, 'es')); return l.length ? `<tr class="gt"><th colspan="${D.M.length + 2}"><span>${cat}</span></th></tr>` + l.map(r => `<tr data-f="${r.id}">${ipqFila_(r, D.M)}</tr>`).join('') : ''; }).join('')}</tbody></table></div>`;
}
// De un precio al siguiente cambió más de 3 veces: casi siempre es otra unidad o un error
function ipqSaltos_(D) { const o = []; D.R.forEach(r => { let a = null; r.rec.forEach(c => { const v = +c.precio_unitario, ym = String(c.fecha).slice(0, 7); if (a && D.M.includes(ym) && (v > a * 3 || v < a / 3)) o.push(`${r.p.nombre}, ${ipqMes_(ym)}: de $ ${ipqN_(a)} a $ ${ipqN_(v)}`); a = v; }); }); return o; }
const ipqCuenta_ = D => { let rv = 0, fa = 0, du = 0; D.R.forEach(r => D.M.forEach(ym => { const e = ipqCelda_(r, ym).est; if (e === 'rv') rv++; else if (e === 'fa') fa++; else if (e === 'dup') du++; })); return { rv, fa, du, n: D.R.filter(r => ipqRevisar_(r, D.M).length).length }; };
function ipqResumen_(D) { const c = ipqCuenta_(D), t = []; if (c.fa) t.push(c.fa === 1 ? 'falta 1 precio' : `faltan ${fn(c.fa)} precios`); if (c.rv) t.push(c.rv === 1 ? '1 repite el de un mes anterior' : `${fn(c.rv)} repiten el de un mes anterior`); if (c.du) t.push(c.du === 1 ? '1 mes tiene dos precios el mismo día' : `${fn(c.du)} meses tienen dos precios el mismo día`); const sa = ipqSaltos_(D); return (t.length ? `<b>Para revisar:</b> ${t.join(', ')}.` : '<b>Está todo al día.</b>') + (sa.length ? `<br><b>Cambió mucho de golpe:</b> ${sa.map(mgEsc_).join('; ')}. Fijate que esté en la misma unidad.` : ''); }
function buildPreciosCuadro_() {
  const D = ipqDatos_(); if (!D.camp) return '<div class="panel"><p>No hay campañas cargadas.</p></div>';
  return `<style>.ipq-w{overflow:auto;max-height:70vh;border:1px solid var(--border);border-radius:8px;margin-top:10px}.ipq{border-collapse:separate;border-spacing:0;font-size:14px;min-width:100%}.ipq th{font-weight:600;text-align:left;padding:7px 10px;background:var(--bg);border-top:1px solid var(--border)}.ipq thead th{position:sticky;top:0;z-index:2;text-align:right;color:var(--text2);border-top:0;border-bottom:1px solid var(--border)}.ipq tr>th:first-child{position:sticky;left:0;z-index:1;text-align:left;min-width:170px}.ipq thead tr>th:first-child{z-index:3}.ipq small{display:block;font-weight:400;color:var(--text2);font-size:12px}
    .ipq .gt th{background:var(--bg2);color:var(--ti)}.ipq td{padding:3px;border-top:1px solid var(--border)}.ipq input{width:92px;text-align:right;padding:7px 6px;border:1px solid transparent;border-radius:6px;background:none;color:inherit;font:inherit;font-variant-numeric:tabular-nums}.ipq input:focus{background:#fff;color:#16241a;border-color:var(--text);outline:none}
    .ipq th a{color:inherit;text-decoration:none}.ipq th a:hover{text-decoration:underline}.ipq .pp,.ipq .dup{font-weight:650}.ipq .he{color:var(--text3)}.rv{background:#f6d36b;color:#2b2000}.fa{box-shadow:inset 0 0 0 1.5px var(--clay-text)}.dup{box-shadow:inset 0 0 0 2.5px #d97a00}.ipq .co input{cursor:default;font-style:italic}.ipq .mal{box-shadow:inset 0 0 0 2px var(--red)}.ipq .gu{opacity:.5}.ipq-l{display:flex;flex-wrap:wrap;gap:6px 10px;font-size:13px;margin-top:8px}.ipq-l span{padding:2px 8px;border-radius:5px;border:1px solid var(--border)}</style>
  <div class="panel"><div class="panel-title">Precios de alimentación y veterinaria</div>${ipqPestanas_()}
    <p class="helper-text">En pesos por unidad. El precio que cargás en un mes se repite en los siguientes hasta que pongas otro. Escribí en cualquier casillero y se guarda solo; con Tab pasás al mes siguiente y con Enter al insumo de abajo.</p>
    <div class="fgrid" style="align-items:end"><div class="fg"><label>Campaña</label><select onchange="S._ipCamp=this.value;render()">${D.camps.map(c => `<option value="${c.campana_id}"${c === D.camp ? ' selected' : ''}>${mgEsc_(c.nombre)}</option>`).join('')}</select></div><div class="fg"><label>Buscar</label><input id="ipq-q" value="${mgEsc_(S._ipQ || '')}"></div>
      <label style="font-size:14px"><input type="checkbox" id="ipq-solo"${S._ipSolo ? ' checked' : ''}> Solo los que hay que revisar (<span id="ipq-n">${ipqCuenta_(D).n}</span>)</label><label style="font-size:14px"><input type="checkbox" id="ipq-todos"${S._ipTodos ? ' checked' : ''}> Mostrar también los que no se usaron</label></div>
    <p id="ipq-res">${ipqResumen_(D)}</p><p class="ipq-l"><span style="font-weight:650">Cargado</span><span style="font-weight:650;font-style:italic">De una compra</span><span class="rv">Repetido y usado: revisar</span><span class="fa">Falta</span><span style="color:var(--text3)">Repetido, no se usó ese mes</span><span class="dup">Dos precios el mismo día</span></p><div id="ipq-t">${ipqTabla_(D)}</div></div>`;
}
const ipqPestanas_ = () => `<div class="radio-group" style="margin-bottom:10px">${[['cuadro', 'Cuadro por mes'], ['detalle', 'Un producto en detalle']].map(([k, t]) => `<div class="radio-pill ${(S._ipVista || 'cuadro') === k ? 'selected' : ''}" onclick="S._ipVista='${k}';render()">${t}</div>`).join('')}</div>`;
// Graba (o borra) la valorización de un insumo en un mes. Todo en un solo envío
function ipqOps_(r, ym, precio) {
  const vals = r.rec.filter(c => String(c.fecha).slice(0, 7) === ym && ip330EsValuacion_(c)), d = { fecha: ym + '-01', producto_id: r.id, cantidad: 0, precio_unitario: precio, proveedor: '', observaciones: 'Actualización de precio vigente (Precios del mes)', campo_id: '' };
  const borrar = l => l.map(c => ({ op: 'delete', entity: 'compras_insumos', id: c.compra_id, grupo: 'P' }));
  if (precio == null) return borrar(vals);
  return vals.length ? [{ op: 'update', entity: 'compras_insumos', id: vals[0].compra_id, data: d, grupo: 'P' }].concat(borrar(vals.slice(1))) : [{ op: 'create', entity: 'compras_insumos', data: d, grupo: 'P' }];
}
async function ipqGrabar_(ops) {
  const l = await apiLote_(ops, ['compras_insumos']), mal = l && l.resultados.find(x => !x.ok); if (mal) throw new Error(mal.error);
  S.stockProductos = null; S.margenBruto = null; S._resultCria = null; S._resultRecria = null; S._resultEng = null;
}
function attachPreciosCuadro_() {
  const t = document.getElementById('ipq-t'); if (!t) return;
  const tabla = () => { const D = ipqDatos_(); t.innerHTML = ipqTabla_(D); }, fila = id => { const D = ipqDatos_(), r = D.R.find(x => x.id === id), tr = t.querySelector(`[data-f="${id}"]`), a = document.activeElement, ym = a && a.dataset && tr && tr.contains(a) ? a.dataset.ym : ''; if (tr && r) { tr.innerHTML = ipqFila_(r, D.M); if (ym) { const i = tr.querySelector(`[data-ym="${ym}"]`); if (i) i.focus(); } } document.getElementById('ipq-res').innerHTML = ipqResumen_(D); document.getElementById('ipq-n').textContent = ipqCuenta_(D).n; };
  document.getElementById('ipq-q').oninput = e => { S._ipQ = e.target.value; tabla(); };
  document.getElementById('ipq-solo').onchange = e => { S._ipSolo = e.target.checked; tabla(); };
  document.getElementById('ipq-todos').onchange = e => { S._ipTodos = e.target.checked; render(); };
  t.onfocusin = null; t.addEventListener('focusin', e => { if (e.target.dataset.ym) e.target.select(); });
  t.oninput = e => { if (e.target.dataset.ym) { e.target.dataset.tocado = '1'; e.target.parentNode.classList.remove('mal'); } };
  t.onkeydown = e => {
    const i = e.target; if (!i.dataset.ym) return;
    if (e.key === 'Escape') { delete i.dataset.tocado; fila(i.dataset.p); return; }
    if (!['Enter', 'ArrowDown', 'ArrowUp'].includes(e.key)) return; e.preventDefault();
    const L = [...t.querySelectorAll(`[data-ym="${i.dataset.ym}"]`)], n = L[L.indexOf(i) + (e.key === 'ArrowUp' ? -1 : 1)]; if (n) n.focus(); else i.blur();
  };
  t.onchange = async e => {
    const i = e.target; if (!i.dataset.ym || !i.dataset.tocado) return;
    const D = ipqDatos_(), r = D.R.find(x => x.id === i.dataset.p), ym = i.dataset.ym, c = ipqCelda_(r, ym), s = i.value.trim(), v = s ? ipqLeer_(s) : null, mal = m => { i.parentNode.classList.add('mal'); toast(m, 'err'); };
    if (s && !v) return mal('Eso no es un número válido.');
    if (!s && !c.mes.length) return fila(r.id);
    if (v && ip330EsKg_(r.p) && v > IP330_UMBRAL_KG_) return mal(`$ ${ipqN_(v)} por kilo parece el precio por tonelada. Por kilo sería $ ${ipqN_(v / 1000)}.`);
    if (v && c.ant && (v > c.ant.precio_unitario * 5 || v < c.ant.precio_unitario / 5) && !confirm(`${r.p.nombre}: pasa de $ ${ipqN_(+c.ant.precio_unitario)} a $ ${ipqN_(v)}. ¿Está bien?`)) return fila(r.id);
    i.parentNode.classList.add('gu');
    try { await ipqGrabar_(ipqOps_(r, ym, v)); toast(v ? `${r.p.nombre}: $ ${ipqN_(v)} desde ${ipqMes_(ym)}` : `${r.p.nombre}: se quitó el precio de ${ipqMes_(ym)}`, 'ok'); fila(r.id); } catch (err) { i.parentNode.classList.remove('gu'); mal(err.message); }
  };
  t.onclick = async e => {
    const id = e.target.dataset && e.target.dataset.si; if (!id) return; e.target.disabled = true;
    const D = ipqDatos_(), r = D.R.find(x => x.id === id), ops = []; D.M.forEach(ym => { const c = ipqCelda_(r, ym); if (c.est === 'rv') ops.push(...ipqOps_(r, ym, +c.ant.precio_unitario)); });
    try { await ipqGrabar_(ops); toast(`${r.p.nombre}: confirmado, sigue igual`, 'ok'); fila(id); } catch (err) { toast(err.message, 'err'); e.target.disabled = false; }
  };
}
