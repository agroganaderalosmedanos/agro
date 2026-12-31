// ══ n14 -- NOVEDADES DEL CAMPO (Crist, 31/12/2026) ══════════════════════════
// Lo que Nacho carga en el celular (carpeta campo/) llega acá. Crist lo revisa y
// lo graba. Además: en qué lote está cada rodeo, calendario veterinario, silo de
// picado, lluvias, y trabajos y notas. Las tablas las crea el Paso 45.
const NV_T_ = ['novedades', 'cambios_lote', 'sanidad', 'sanidad_hechos', 'lluvias', 'notas', 'silo_picado'];
const NV_PAG_ = { novedades: 'Novedades del campo', hacienda_lotes: 'Dónde está la hacienda', calendario_vet: 'Calendario veterinario', silo_picado: 'Silo de picado', lluvias: 'Lluvias', notas_campo: 'Trabajos y notas' };
const NV_MANGA_ = ['Destete', 'Tacto', 'Inseminación', 'Pesada'];
const nvMm_ = v => fn(v, Number.isInteger(Number(v)) ? 0 : 1), nvE_ = t => mgEsc_(t), nvNum_ = t => { const s = String(t == null ? '' : t).trim().replace(/\s/g, ''); if (!s) return 0; const v = Number(/,/.test(s) ? s.replace(/\./g, '').replace(',', '.') : /^\d{1,3}(\.\d{3})+$/.test(s) ? s.replace(/\./g, '') : s); return isFinite(v) ? v : NaN; };
const nvRod_ = id => ((S.catalogs && S.catalogs.rodeos) || []).find(r => String(r.rodeo_id) === String(id));
const nvProd_ = id => ((S.catalogs && S.catalogs.productos) || []).find(p => String(p.producto_id) === String(id));
const nvLote_ = id => (S.nvLotes || []).find(l => String(l.id) === String(id)), nvLoteN_ = id => (nvLote_(id) || {}).nombre || 'otro lote';
const nvCampos_ = () => ((S.catalogs && S.catalogs.campos) || []).filter(c => nvStock_().some(s => String(s.campo_id) === String(c.campo_id) && s.stock > 0));
const nvCorto_ = r => r.nombre.replace(' - ' + campoNombre(r.campo_id), '');
const nvStock_ = () => S.stock || [], nvCab_ = id => (nvStock_().find(s => String(s.rodeo_id) === String(id)) || {}).stock || 0;
const nvDat_ = n => { try { return JSON.parse(n.datos) || {}; } catch (e) { return {}; } };
const nvVer_ = (a, b) => Math.max(1, Math.round((new Date(b) - new Date(a)) / 864e5));

async function nvCargar_(page) {
  if (!GAN.tiene('novedades')) return;
  GAN.viejo(); // que mire si llegó algo nuevo
  await Promise.all(NV_T_.map(e => loadEntity(e, true).catch(() => { S.cache[e] = S.cache[e] || []; })));
  await Promise.all(['campanas', 'servicios', 'consumos_insumos', 'ventas'].filter(e => !S.cache[e]).map(e => loadEntity(e).catch(() => { S.cache[e] = []; })));
  if (page === 'notas_campo') await Promise.all(['tactos', 'destetes', 'pesadas', 'manga'].map(e => loadEntity(e, true).catch(() => { S.cache[e] = S.cache[e] || []; })));
  S.stock = null; await loadStock().catch(() => {});
  if (!S.nvLotes) try { S.nvLotes = await GAN.lotes(); } catch (e) { S.nvLotes = []; toast(e.message, 'err'); }
  if (!S.nvSilos && page === 'novedades') try { S.nvSilos = await GAN.silos(); } catch (e) { S.nvSilos = []; }
  nvContar_();
}
// el número de novedades sin revisar, al lado del nombre en el menú
function nvContar_() { try { parent.ganNov(nvPend_().length); } catch (e) {} }
const nvPend_ = () => (S.cache.novedades || []).filter(n => n.estado === 'pendiente');
// grabar una novedad puede tocar cualquier dato: se vuelve a pedir todo cuando haga falta
async function nvOlvidar_() {
  Object.keys(S.cache).forEach(k => { if (k !== 'campanas') invalidateCache(k); });
  S.dashboard = null; S.margenBruto = null; S._resultCria = null; S._resultRecria = null; S._resultEng = null; S.resumenRecria = null; S.stockProductos = null; S.nvSilos = null;
  await loadCatalogs().catch(() => {});
}
const nvFalta_ = p => `<div class="page-header"><div class="page-title">${NV_PAG_[p]}</div></div><div class="panel"><p>Para usar esta pantalla falta correr el <b>Paso 45</b> en Supabase. Después, volvé a entrar a Ganadería.</p></div>`;

// ---------- cómo se lee cada novedad ----------
const NV_UNO_ = { rollos: 'rollo', bolsas: 'bolsa', baldes: 'balde', unidades: 'unidad' };
function nvCuanto_(x) {
  if (x.t === 'k') return fn(x.c) + ' kg';
  if (x.t === 'b') return fn(x.c) + (x.c === 1 ? ' bolsa' : ' bolsas') + ' (' + fn(x.q) + ' kg)';
  if (x.u === 'cc') return x.fr === 1 || !x.fr ? fn(x.q) + ' cc' : fn(x.c) + (x.c === 1 ? ' frasco' : ' frascos') + ' de ' + x.fr + ' cc (' + fn(x.q) + ' cc)';
  return fn(x.c) + ' ' + (x.c === 1 ? NV_UNO_[x.u] || x.u : x.u === 'unidad' ? 'unidades' : x.u);
}
function nvLeer_(n) {
  const d = nvDat_(n), ro = id => { const r = nvRod_(id); return r ? nvCorto_(r) : d.r || ''; }, ca = campoNombre(d.cid), c = Number(d.c) || 0, y = (k, a, b) => fn(k) + ' ' + (k === 1 ? a : b);
  const L = {
    con: () => [d.p === 'Rollos' ? `Comieron ${nvCuanto_(d)}` : `${d.p}: ${nvCuanto_(d)}`, `${ro(d.rid)}, ${ca}`],
    trt: () => [d.tt === 'Otro' ? 'Tratamiento' : d.tt, `${ro(d.rid)}, ${ca}`],
    lot: () => [`${ro(d.rid)} al lote ${d.lo}`, `${y(c, 'cabeza', 'cabezas')}${d.de ? d.de === 'De todos' ? ', de todos sus lotes' : ', del lote ' + d.de : ''}, ${String(d.cdid) === String(d.cid) ? ca : 'de ' + ca + ' a ' + campoNombre(d.cdid)}`],
    vta: () => [`Salida por venta: ${y(c, 'animal', 'animales')}, ${fn(d.kt)} kg`, `${ro(d.rid)}, ${ca}`],
    mue: () => [`Muerte: ${y(c, 'animal', 'animales')}`, `${ro(d.rid)}, ${ca}`],
    nac: () => [`Nacimientos: ${y(c, 'vivo', 'vivos')}${d.mu ? ', ' + y(d.mu, 'muerto', 'muertos') : ''}`, `${ro(d.rid)}, ${ca}`],
    abo: () => [`Aborto: ${y(c, 'vaca', 'vacas')}`, `${ro(d.rid)}, ${ca}`],
    rol: () => [`Rollos hechos: ${fn(c)} de ${String(d.de).toLowerCase()}`, `Lote ${d.lo}, ${ca}`],
    tra: () => [`Traslado de ${d.p}: ${nvCuanto_(d)}`, `De ${ca} a ${campoNombre(d.cdid)}`],
    llu: () => [`Lluvia: ${nvMm_(c)} mm`, ca],
    not: () => [d.tn === 'Otra cosa' ? 'Nota' : d.tn, [d.rn, ca].filter(Boolean).join(', ')],
    sil: () => [`Empezaron a comer el silo ${d.si}`, `${ro(d.rid)}, ${ca}`],
    sif: () => [`Dejaron el silo ${d.si}: comieron ${y(nvVer_(d.de, d.f), 'día', 'días')}`, `${ro(d.rid)}, ${ca}`],
    fis: () => [`Se terminó el silo ${d.si}`, ca],
  };
  const [t, s] = (L[d.k] || (() => [n.tipo, ca]))();
  const de = [d.k === 'vta' && `${fn(Math.round(d.kt / c))} kg por animal, para ${d.cp === 'Otro' ? d.cpo : d.cp}${d.de ? ', del lote ' + d.de : ''}`, (d.rs || []).map(x => x.p + ', ' + nvCuanto_({ ...x, t: 'm' })).join('; '), d.an && y(+d.an, 'animal', 'animales'), d.ct && 'Calendario: ' + d.ct + (d.cum ? ', cumplido' : ', todavía faltan animales'), d.ca && 'Causa: ' + d.ca, d.cv && 'Caravana ' + d.cv, d.pa && 'Ya había parido: ' + d.pa, d.va, d.la && 'Muestra al laboratorio: ' + d.la, d.me && y(d.me, 'vaca con mellizos', 'vacas con mellizos'), d.ha && d.ha + ' ha cortadas', d.qh && 'Los hizo: ' + d.qh, d.bol && 'De: ' + d.bol, d.fin && 'se terminó el bolsón', d.fp && 'se terminó el pasto del lote que dejan', d.ci && 'Salió ese día: ' + d.ci, d.no].filter(Boolean).join(' · ');
  return { d, t, s, de };
}
// lo que se va a grabar además de lo evidente, y lo que conviene mirar
function nvAvisos_(n) {
  const d = nvDat_(n), dos = [], ojo = [], p = nvProd_(d.pid), silo = (S.nvSilos || []).find(s => String(s.id) === String(d.bid));
  if (d.k === 'con' && silo && String(silo.gan_campo_id) !== String(d.cid)) dos.push(`Se graban dos cosas: el traslado de ${campoNombre(silo.gan_campo_id)} a ${campoNombre(d.cid)} y el consumo.`);
  if (d.cam) dos.push('Es de un camión de la cosecha: entra al campo y se consume, sin pasar por un bolsón.');
  if (d.k === 'abo' && /Venta/.test(d.va || '')) dos.push('Se graban dos cosas: el aborto y el traslado a Vacas Venta.');
  if (d.k === 'vta') { dos.push('Queda en Ventas sin precio: después completás el precio ahí.'); const v = (S.cache.ventas || []).find(v => String(v.rodeo_id) === String(d.rid) && Math.abs(new Date(v.fecha_salida) - new Date(d.f)) <= 2 * 864e5 && Number(v.cant_animales) === Number(d.c)), o = (S.cache.novedades || []).find(m => m.novedad_id < n.novedad_id && m.estado === 'pendiente' && m.tipo === 'vta' && String(nvDat_(m).rid) === String(d.rid) && nvDat_(m).f === d.f && Number(nvDat_(m).c) === Number(d.c)); if (v || o) ojo.push(v ? `Puede estar repetida: ya hay una venta de ${fn(v.cant_animales)} de ese rodeo el ${fd(v.fecha_salida)}, a ${v.comprador || 'sin comprador'}.` : 'Puede estar repetida: hay otra salida igual ese día.'); }
  if (d.k === 'rol') dos.push('Entran al stock de Ganadería y a Cosecha, Rollos.');
  if (d.k === 'tra' && p && !esPorCampo_(p.por_campo)) dos.push('Es de stock común: queda anotado en Trabajos y notas, y el stock no cambia.');
  if (d.k === 'not' && NV_MANGA_.includes(d.tn)) dos.push('Falta importar el archivo.');
  if (d.k === 'trt' && !(d.rs || []).length) dos.push('No usó remedio: queda en Trabajos y notas.');
  if (d.raro) ojo.push(d.raro);
  if (d.k === 'con') { // dos cargas iguales: del celular o de Fielddata
    const otra = (S.cache.novedades || []).find(m => { if (m === n || m.estado === 'descartada' || m.tipo !== 'con') return false; const x = nvDat_(m); return String(x.pid) === String(d.pid) && String(x.rid) === String(d.rid) && Math.abs(new Date(x.f) - new Date(d.f)) <= 864e5 && Math.abs(x.q - d.q) <= d.q * .1 && (m.estado === 'grabada' || Number(m.novedad_id) < Number(n.novedad_id)); });
    const c = !otra && (S.cache.consumos_insumos || []).find(x => String(x.producto_id) === String(d.pid) && String(x.rodeo_id) === String(d.rid) && Math.abs(new Date(x.fecha) - new Date(d.f)) <= 864e5 && Math.abs(x.cantidad - d.q) <= d.q * .1);
    if (otra || c) ojo.push(`Puede estar repetida: ya hay ${fn(otra ? nvDat_(otra).q : c.cantidad)} para ese rodeo, del ${fd(otra ? otra.fecha : c.fecha)}.`);
  }
  if (['mue', 'lot', 'vta'].includes(d.k) && Number(d.c) > nvCab_(d.rid)) ojo.push(`El rodeo tiene ${fn(nvCab_(d.rid))} cabezas en el sistema.`);
  if (campanaCerradaDeFecha_(d.f, '')) ojo.push('La fecha es de una campaña cerrada.');
  return { dos, ojo };
}
const nvEditable_ = d => ({ con: d.t === 'k' ? 'Kilos' : d.t === 'b' ? 'Bolsas de 25 kg' : 'Cantidad', mue: 'Animales', vta: 'Animales', nac: 'Nacidos vivos', abo: 'Vacas', rol: 'Rollos', tra: 'Cantidad', llu: 'Milímetros', lot: 'Cabezas' }[d.k]);
function nvCuerpo_(n) { // lo que recibe el motor
  const e = S.nvEd && S.nvEd[n.novedad_id], d = e ? e.d : nvDat_(n), camp = campanaDeFecha_(d.f), silo = (S.nvSilos || []).find(s => String(s.id) === String(d.bid));
  return { id: n.novedad_id, datos: d, campana_id: camp ? camp.campana_id : '', campana: camp ? camp.nombre : '', silo_campo_id: silo ? silo.gan_campo_id : '', rodeo_destino_id: S.nvDest && S.nvDest[n.novedad_id] || nvDestino_(d), texto: d.k === 'tra' ? `${d.p}, ${nvCuanto_(d)}, de ${campoNombre(d.cid)} a ${campoNombre(d.cdid)}` : '' };
}
const nvOtros_ = d => ((S.catalogs && S.catalogs.rodeos) || []).filter(r => String(r.campo_id) === String(d.cdid) && r.activo !== false && String(r.activo).toUpperCase() !== 'FALSE');
const nvDestino_ = d => { if (d.k !== 'lot' || String(d.cdid) === String(d.cid)) return ''; const o = nvRod_(d.rid) || {}, L = nvOtros_(d).filter(r => r.categoria === o.categoria), m = L.find(r => r.nombre === o.nombre); return m ? m.rodeo_id : L.length === 1 ? L[0].rodeo_id : ''; };

function nvTarjeta_(n) {
  const l = nvLeer_(n), a = nvAvisos_(n), id = n.novedad_id, e = S.nvEd && S.nvEd[id], er = S.nvErr && S.nvErr[id], d = e ? e.d : l.d, otroCampo = d.k === 'lot' && String(d.cdid) !== String(d.cid);
  return `<div class="nv" data-nv="${id}"><div class="nv-h"><b>${nvE_(l.t)}</b><span>${fd(l.d.f)}</span></div><div>${nvE_(l.s)}</div>${l.de ? `<div class="nv-s">${nvE_(l.de)}</div>` : ''}
    ${a.dos.map(t => `<div class="nv-s">${nvE_(t)}</div>`).join('')}${a.ojo.map(t => `<div class="nv-o">${nvE_(t)}</div>`).join('')}${er ? `<div class="nv-o"><b>No se grabó.</b> ${nvE_(er)}</div>` : ''}
    ${otroCampo ? `<div class="fg nv-d"><label>¿A qué rodeo de ${nvE_(campoNombre(d.cdid))} pasan?</label><select data-dest="${id}"><option value="">Elegí el rodeo</option>${nvOtros_(d).map(r => `<option value="${r.rodeo_id}" ${String(S.nvDest && S.nvDest[id] || nvDestino_(d)) === String(r.rodeo_id) ? 'selected' : ''}>${nvE_(r.nombre)}</option>`).join('')}</select></div>` : ''}
    ${e ? `<div class="fgrid nv-e"><div class="fg"><label>Fecha</label><input type="date" data-ef="f" value="${d.f}" max="${today()}"></div>${nvEditable_(d) ? `<div class="fg"><label>${nvEditable_(d)}</label><input data-ef="c" inputmode="decimal" value="${String(d.c).replace('.', ',')}"></div>` : ''}${d.k === 'vta' ? `<div class="fg"><label>Kilos en total</label><input data-ef="kt" inputmode="decimal" value="${String(d.kt).replace('.', ',')}"></div>` : ''}${d.k === 'trt' ? `<div class="fg"><label>Animales</label><input data-ef="an" inputmode="numeric" value="${d.an || ''}"></div>${(d.rs || []).map((x, i) => `<div class="fg"><label>${nvE_(x.p)} (${nvE_(x.u)})</label><input data-er="${i}" inputmode="decimal" value="${String(x.q).replace('.', ',')}"></div>`).join('')}` : ''}${d.rid && ['con', 'mue', 'trt', 'abo', 'nac', 'vta'].includes(d.k) ? `<div class="fg"><label>Rodeo</label><select data-ef="rid">${nvStock_().filter(s => String(s.campo_id) === String(d.cid) && (s.stock > 0 || String(s.rodeo_id) === String(d.rid))).map(s => `<option value="${s.rodeo_id}" ${String(s.rodeo_id) === String(d.rid) ? 'selected' : ''}>${nvE_(s.nombre)}</option>`).join('')}</select></div>` : ''}<div class="fg"><label>Nota</label><input data-ef="no" value="${nvE_(d.no || '')}"></div></div>` : ''}
    <div class="nv-b"><button class="btn btn-primary" data-ng="${id}">${e ? 'Grabar corregida' : 'Grabar'}</button><button class="btn btn-secondary" data-ne="${id}">${e ? 'No corregir' : 'Corregir'}</button><button class="btn btn-danger" data-nd="${id}">Descartar</button></div></div>`;
}
function buildNovedades() {
  if (!GAN.tiene('novedades')) return nvFalta_('novedades');
  const P = nvPend_().sort((a, b) => a.novedad_id - b.novedad_id), H = (S.cache.novedades || []).filter(n => n.estado !== 'pendiente').sort((a, b) => String(b.revisada_el).localeCompare(String(a.revisada_el)) || b.novedad_id - a.novedad_id), ver = S.nvMas ? 200 : 15, u = P.at(-1);
  return `<div class="page-header"><div class="page-title">${NV_PAG_.novedades}</div></div>
    <div class="nv-top"><p>${P.length ? `<b>${P.length === 1 ? '1 novedad para revisar' : fn(P.length) + ' novedades para revisar'}</b>. La última la mandó ${nvE_(u.quien || 'el celular')} el ${fd(String(u.enviada_el).slice(0, 10))} a las ${String(u.enviada_el).slice(11, 16)}.` : 'No hay novedades para revisar.'}</p>${P.length > 1 ? '<button class="btn btn-primary" id="nv-todo">Grabar todas</button>' : ''}<button class="btn btn-secondary" id="nv-act">Actualizar</button></div>
    <div class="nv-l">${P.map(nvTarjeta_).join('')}</div>
    ${H.length ? `<div class="panel"><div class="panel-title">Ya revisadas</div><div class="tw"><table class="dt"><thead><tr><th>Fecha</th><th>Novedad</th><th>Dónde</th><th>Quedó</th><th></th></tr></thead><tbody>${H.slice(0, ver).map(n => { const l = nvLeer_(n); return `<tr><td>${fd(n.fecha)}</td><td>${nvE_(l.t)}${l.de ? `<div class="nv-s">${nvE_(l.de)}</div>` : ''}</td><td>${nvE_(l.s)}</td><td>${n.estado === 'grabada' ? 'Grabada' : 'Descartada' + (n.motivo ? ': ' + nvE_(n.motivo) : '')}</td><td><button class="btn btn-ghost btn-sm" data-nz="${n.novedad_id}">${n.estado === 'grabada' ? 'Deshacer' : 'Volver a revisar'}</button></td></tr>`; }).join('')}</tbody></table></div>${H.length > ver ? `<button class="btn btn-ghost" id="nv-mas">Ver más</button>` : ''}</div>` : ''}`;
}
function attachNovedades() {
  if (S.loading || !GAN.tiene('novedades')) return; S.nvEd = S.nvEd || {}; S.nvErr = S.nvErr || {}; S.nvDest = S.nvDest || {};
  const $ = i => document.getElementById(i), de = id => (S.cache.novedades || []).find(n => String(n.novedad_id) === String(id)), Y = () => { const y = scrollY; render(); scrollTo(0, y); };
  const traer = async () => { await nvOlvidar_(); await nvCargar_('novedades'); };
  const leerEd = id => { const c = document.querySelector(`[data-nv="${id}"]`), e = S.nvEd[id]; if (!e || !c) return ''; const d = e.d; let mal = '';
    c.querySelectorAll('[data-ef]').forEach(i => { const k = i.dataset.ef, v = i.value; if (k === 'kt') { const x = nvNum_(v); if (!(x > 0)) mal = 'Revisá los kilos.'; else d.kt = x; } else if (k === 'c' || k === 'an') { const x = nvNum_(v); if (!(x > 0) && !(k === 'c' && d.k === 'nac' && x === 0)) mal = 'Revisá la cantidad.'; else if (k === 'an') d.an = x; else if (x !== Number(d.c)) { const f = Number(d.c) ? d.q / d.c : 1; d.c = x; if (d.q != null) d.q = Math.round(x * f * 100) / 100; if (d.k === 'lot') { d.todos = false; d.vac = false; if ((d.sac || []).length === 1) d.sac[0][1] = x; else if ((d.sac || []).length) mal = 'Salieron de varios lotes: descartala y anotá el cambio en Dónde está la hacienda.'; } } } else if (k === 'rid') { if (String(v) !== String(d.rid)) { d.rid = Number(v); d.r = (nvRod_(v) || {}).nombre || d.r; } } else if (k === 'f') { if (!v || v > today()) mal = 'Revisá la fecha.'; d.f = v; } else d[k] = v; });
    c.querySelectorAll('[data-er]').forEach(i => { const x = nvNum_(i.value); if (!(x > 0)) mal = 'Revisá la cantidad del remedio.'; else if (x !== Number(d.rs[i.dataset.er].q)) Object.assign(d.rs[i.dataset.er], { q: x, c: x, fr: 1 }); });
    return mal; };
  const uno = async id => { delete S.nvErr[id]; const mal = leerEd(id); if (mal) { S.nvErr[id] = mal; return false; } try { await apiCall('grabarNovedad', { body: nvCuerpo_(de(id)) }); delete S.nvEd[id]; return true; } catch (e) { S.nvErr[id] = e.message; return false; } };
  document.querySelectorAll('[data-dest]').forEach(s => { s.onchange = () => { S.nvDest[s.dataset.dest] = s.value; }; });
  document.querySelectorAll('[data-ng]').forEach(b => { b.onclick = async () => { b.disabled = true; b.textContent = 'Grabando…'; const ok = await uno(b.dataset.ng); if (ok) { await traer(); toast('✓ Grabada', 'ok'); } Y(); }; });
  document.querySelectorAll('[data-ne]').forEach(b => { b.onclick = () => { const id = b.dataset.ne; if (S.nvEd[id]) delete S.nvEd[id]; else S.nvEd[id] = { d: nvDat_(de(id)) }; delete S.nvErr[id]; Y(); }; });
  document.querySelectorAll('[data-nd]').forEach(b => { b.onclick = async () => { const m = prompt('No se va a grabar. ¿Por qué? Nacho lo ve en su teléfono. Lo podés dejar vacío.', ''); if (m === null) return; b.disabled = true; try { await apiCall('descartarNovedad', { body: { id: b.dataset.nd, motivo: m.trim() } }); await loadEntity('novedades', true); nvContar_(); } catch (e) { toast(e.message, 'err'); } Y(); }; });
  document.querySelectorAll('[data-nz]').forEach(b => { b.onclick = async () => { const n = de(b.dataset.nz); if (n.estado === 'grabada' && !confirm('Se borra lo que se grabó con esta novedad y vuelve a quedar para revisar. ¿Seguimos?')) return; b.disabled = true; try { await apiCall('deshacerNovedad', { body: { id: b.dataset.nz } }); await traer(); toast('Volvió a la lista para revisar', 'ok'); } catch (e) { toast(e.message, 'err'); } Y(); }; });
  if ($('nv-act')) $('nv-act').onclick = async e => { e.target.disabled = true; await nvCargar_('novedades'); Y(); };
  if ($('nv-mas')) $('nv-mas').onclick = () => { S.nvMas = true; Y(); };
  if ($('nv-todo')) $('nv-todo').onclick = async e => { const b = e.target, L = nvPend_().sort((a, z) => a.novedad_id - z.novedad_id), oj = L.filter(n => nvAvisos_(n).ojo.length); if (!confirm(`Se graban ${L.length} novedades.${oj.length ? ` Hay ${oj.length} con un aviso para mirar: esas quedan sin grabar.` : ''} ¿Seguimos?`)) return; b.disabled = true; let k = 0, mal = 0;
    for (const n of L.filter(n => !oj.includes(n))) { b.textContent = `Grabando ${k + mal + 1} de ${L.length - oj.length}…`; await uno(n.novedad_id) ? k++ : mal++; }
    await traer(); toast(`${k} grabadas${mal ? `, ${mal} no se pudieron` : ''}`, mal ? 'err' : 'ok'); Y(); };
}

// ---------- dónde está cada rodeo ----------
function nvUbic_() { // rodeo -> [[lote, cabezas]]. Si está en un solo lote, vale el stock de hoy
  const M = {}; (S.cache.cambios_lote || []).forEach(c => { const m = M[c.rodeo_id] = M[c.rodeo_id] || {}, q = Number(c.cantidad) || 0; if (c.lote_destino_id) m[c.lote_destino_id] = (m[c.lote_destino_id] || 0) + q; if (c.lote_origen_id) m[c.lote_origen_id] = (m[c.lote_origen_id] || 0) - q; });
  return nvStock_().filter(s => s.stock > 0).map(s => { const L = Object.entries(M[s.rodeo_id] || {}).filter(x => x[1] > 0), U = L.length === 1 ? [[L[0][0], s.stock]] : L; return { s, L: U, resta: s.stock - U.reduce((t, x) => t + x[1], 0) }; });
}
function buildHaciendaLotes() {
  if (!GAN.tiene('novedades')) return nvFalta_('hacienda_lotes');
  const U = nvUbic_(), sl = U.filter(u => !u.L.length), por = S.nvPor || 'lote', q = (S.nvBus || '').toLowerCase(), C = nvCampos_(), cf = S.nvCampo || '', E = S.nvMov || (S.nvMov = { rid: '', de: '', a: '', n: '', f: today(), fp: false });
  const filas = por === 'lote' ? (S.nvLotes || []).slice().sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { numeric: true })).flatMap(l => { const R = U.flatMap(u => u.L.filter(x => String(x[0]) === String(l.id)).map(x => [nvCorto_(u.s), x[1]])); return R.length ? [{ c: l.campo_id, t: 'Lote ' + l.nombre, R }] : []; }) : U.map(u => ({ c: u.s.campo_id, t: nvCorto_(u.s), n: u.s.stock, R: u.L.map(x => ['Lote ' + nvLoteN_(x[0]), x[1]]), resta: u.resta }));
  const F = filas.filter(f => (!cf || String(f.c) === cf) && (!q || (f.t + ' ' + f.R.map(r => r[0]).join(' ')).toLowerCase().includes(q))), mal = U.filter(u => u.resta !== 0 && u.L.length), rs = U.find(u => String(u.s.rodeo_id) === String(E.rid));
  return `<div class="page-header"><div class="page-title">${NV_PAG_.hacienda_lotes}</div></div>
    ${sl.length ? `<div class="nv-o" style="margin-bottom:14px"><b>Sin lote:</b> falta decir dónde están.${sl.map(u => `<div style="display:flex;flex-wrap:wrap;gap:6px 12px;align-items:center;margin-top:8px"><span>${nvE_(nvCorto_(u.s))}, ${campoNombre(u.s.campo_id)}: ${fn(u.s.stock)} cabezas</span><button class="btn btn-primary" data-ubi="${u.s.rodeo_id}">Ubicar</button></div>`).join('')}</div>` : ''}
    ${mal.length ? `<div class="nv-o" style="margin-bottom:14px"><b>Para corregir:</b> ${mal.map(u => u.L.length ? `${nvE_(nvCorto_(u.s))}, ${campoNombre(u.s.campo_id)}: ${u.resta > 0 ? `faltan ubicar ${fn(u.resta)}` : `hay ${fn(-u.resta)} de más en los lotes`}` : `${nvE_(nvCorto_(u.s))}, ${campoNombre(u.s.campo_id)}: no tiene lote`).join('; ')}. Se arregla anotando un cambio acá abajo.</div>` : ''}
    <div class="nv-f"><div class="nv-seg"><button data-por="lote" aria-pressed="${por === 'lote'}">Por lote</button><button data-por="rodeo" aria-pressed="${por === 'rodeo'}">Por rodeo</button></div><select id="nv-campo" aria-label="Campo"><option value="">Todos los campos</option>${C.map(c => `<option value="${c.campo_id}" ${String(c.campo_id) === cf ? 'selected' : ''}>${nvE_(c.nombre)}</option>`).join('')}</select><input id="nv-bus" type="search" placeholder="Buscar un lote o un rodeo" aria-label="Buscar un lote o un rodeo" value="${nvE_(S.nvBus || '')}"></div>
    ${C.filter(c => F.some(f => String(f.c) === String(c.campo_id))).map(c => { const G = F.filter(f => String(f.c) === String(c.campo_id)), t = G.reduce((a, f) => a + f.R.reduce((b, r) => b + r[1], 0), 0); return `<div class="panel"><div class="panel-title">${nvE_(c.nombre)} <span class="count-badge">${fn(t)} cabezas</span></div><div class="nv-g">${G.map(f => { const n = f.R.reduce((a, r) => a + r[1], 0); return `<div><b>${nvE_(f.t)}</b> <span class="nv-s">${fn(por === 'lote' ? n : f.n)} cabezas</span>${f.R.map(r => `<div class="nv-r"><span>${nvE_(r[0])}</span><span>${fn(r[1])}</span></div>`).join('') || '<div class="nv-s">Sin lote</div>'}</div>`; }).join('')}</div></div>`; }).join('') || '<p>No hay nada con ese nombre.</p>'}
    <div class="panel"><div class="panel-title">Anotar un cambio de lote</div><p class="helper-text">Los que manda Nacho entran solos al grabarlos. Esto es para corregir o para cargar uno a mano, dentro del mismo campo.</p>
      <div class="fgrid"><div class="fg"><label>Rodeo</label><select id="nv-rid"><option value="">Elegí el rodeo</option>${C.map(c => `<optgroup label="${nvE_(c.nombre)}">${U.filter(u => String(u.s.campo_id) === String(c.campo_id)).map(u => `<option value="${u.s.rodeo_id}" ${String(u.s.rodeo_id) === String(E.rid) ? 'selected' : ''}>${nvE_(u.s.nombre)} (${fn(u.s.stock)})</option>`).join('')}</optgroup>`).join('')}</select></div>
      ${rs ? `<div class="fg"><label>Sale de</label><select id="nv-de"><option value="">Sin lote anotado</option>${rs.L.map(x => `<option value="${x[0]}" ${String(E.de) === String(x[0]) ? 'selected' : ''}>${nvE_(nvLoteN_(x[0]))} (${fn(x[1])})</option>`).join('')}</select></div><div class="fg"><label>Va a</label><select id="nv-a"><option value="">Elegí el lote</option>${(S.nvLotes || []).filter(l => String(l.campo_id) === String(rs.s.campo_id)).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { numeric: true })).map(l => `<option value="${l.id}" ${String(E.a) === String(l.id) ? 'selected' : ''}>${nvE_(l.nombre)}</option>`).join('')}</select></div><div class="fg"><label>Cabezas</label><input id="nv-n" inputmode="numeric" value="${E.n}"></div><div class="fg"><label>Fecha</label><input type="date" id="nv-fe" value="${E.f}" max="${today()}"></div>` : ''}</div>${rs ? '<button class="btn btn-primary" id="nv-ok">Guardar el cambio</button>' : ''}</div>
    ${(S.cache.cambios_lote || []).length ? `<div class="panel"><div class="panel-title">Últimos cambios</div><div class="tw"><table class="dt"><thead><tr><th>Fecha</th><th>Rodeo</th><th>De</th><th>A</th><th>Cabezas</th><th>Nota</th></tr></thead><tbody>${S.cache.cambios_lote.slice().sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)) || b.cambio_id - a.cambio_id).filter(c => !cf || String((nvRod_(c.rodeo_id) || {}).campo_id) === cf).slice(0, 40).map(c => `<tr><td>${fd(c.fecha)}</td><td>${nvE_(rodeoNombre(c.rodeo_id))}</td><td>${c.lote_origen_id ? nvE_(nvLoteN_(c.lote_origen_id)) : '—'}</td><td>${c.lote_destino_id ? nvE_(nvLoteN_(c.lote_destino_id)) : '—'}</td><td>${fn(c.cantidad)}</td><td>${c.fin_pasto === true ? 'Se terminó el pasto. ' : ''}${nvE_(c.observacion || '')}</td></tr>`).join('')}</tbody></table></div></div>` : ''}`;
}
function attachHaciendaLotes() {
  if (S.loading || !GAN.tiene('novedades')) return; const $ = i => document.getElementById(i), E = S.nvMov, Y = () => { const y = scrollY; render(); scrollTo(0, y); }, rs = () => nvUbic_().find(u => String(u.s.rodeo_id) === String(E.rid));
  document.querySelectorAll('[data-por]').forEach(b => { b.onclick = () => { S.nvPor = b.dataset.por; Y(); }; });
  $('nv-campo').onchange = e => { S.nvCampo = e.target.value; Y(); };
  $('nv-bus').oninput = e => { S.nvBus = e.target.value; const p = e.target.selectionStart; Y(); const n = $('nv-bus'); n.focus(); n.setSelectionRange(p, p); };
  const elige = v => { E.rid = v; const r = rs(); E.de = r && r.L.length ? r.L[0][0] : ''; E.n = r ? r.L.length ? r.L[0][1] : r.s.stock : ''; E.a = ''; Y(); };
  $('nv-rid').onchange = e => elige(e.target.value);
  document.querySelectorAll('[data-ubi]').forEach(b => { b.onclick = () => { elige(b.dataset.ubi); const a = document.getElementById('nv-a'); if (a) { a.scrollIntoView({ block: 'center' }); a.focus({ preventScroll: true }); } }; });
  if (!$('nv-ok')) return;
  $('nv-de').onchange = e => { E.de = e.target.value; const r = rs(), x = r.L.find(x => String(x[0]) === String(E.de)); E.n = x ? x[1] : r.resta > 0 ? r.resta : r.s.stock; Y(); };
  $('nv-a').onchange = e => { E.a = e.target.value; }; $('nv-n').onchange = e => { E.n = e.target.value; }; $('nv-fe').onchange = e => { E.f = e.target.value; };
  $('nv-ok').onclick = async e => { const n = nvNum_($('nv-n').value), r = rs(), x = r.L.find(x => String(x[0]) === String(E.de)), mal = !E.a ? 'Elegí a qué lote va.' : String(E.a) === String(E.de) ? 'Es el mismo lote.' : !(n > 0) || !Number.isInteger(n) ? 'Revisá las cabezas.' : x && n > x[1] ? `En ese lote hay ${fn(x[1])}.` : !E.f || E.f > today() ? 'Revisá la fecha.' : ''; if (mal) { toast(mal, 'err'); return; }
    e.target.disabled = true; const real = x ? (S.cache.cambios_lote || []).reduce((t, c) => t + (String(c.rodeo_id) === String(E.rid) ? (String(c.lote_destino_id) === String(E.de) ? Number(c.cantidad) : 0) - (String(c.lote_origen_id) === String(E.de) ? Number(c.cantidad) : 0) : 0), 0) : 0, D = { fecha: E.f, rodeo_id: E.rid, fin_pasto: false, observacion: 'Cargado a mano' };
    // si se van todos, el lote queda en cero aunque el stock haya cambiado
    const ops = x && n === x[1] && real !== n ? [{ ...D, lote_origen_id: E.de, lote_destino_id: '', cantidad: real }, { ...D, lote_origen_id: '', lote_destino_id: E.a, cantidad: n }] : [{ ...D, lote_origen_id: E.de, lote_destino_id: E.a, cantidad: n }];
    try { const l = await apiCall('lote', { body: { ops: ops.map(data => ({ op: 'create', entity: 'cambios_lote', data, grupo: 'x' })) } }), f = l.resultados.find(q => !q.ok); if (f) throw new Error(f.error); S.nvMov = null; await loadEntity('cambios_lote', true); toast('✓ Cambio guardado', 'ok'); } catch (er) { toast(er.message, 'err'); } Y(); };
}

// ---------- calendario veterinario ----------
const NV_TT_ = ['Vacunación', 'Desparasitación', 'Otro'], NV_REP_ = ['No se repite', 'Cada 6 meses', 'Cada año'];
function buildCalendarioVet() {
  if (!GAN.tiene('novedades')) return nvFalta_('calendario_vet');
  const h = today(), T = (S.cache.sanidad || []).map(t => { const H = (S.cache.sanidad_hechos || []).filter(x => String(x.tarea_id) === String(t.tarea_id)), R = String(t.rodeos).split(',').map(r => { const X = H.filter(x => String(x.rodeo_id) === r), ok = X.find(x => x.cumplido === true); return { r, ok, an: X.reduce((a, x) => a + (Number(x.animales) || 0), 0) }; }); return { t, R, f: R.filter(x => !x.ok).length }; });
  const d30 = new Date(Date.now() + 30 * 864e5).toLocaleDateString('sv-SE'), G = [['Atrasadas', x => x.f && x.t.fecha < h], ['Próximos 30 días', x => x.f && x.t.fecha >= h && x.t.fecha <= d30], ['Más adelante', x => x.f && x.t.fecha > d30], ['Cumplidas', x => !x.f]], E = S.nvTar, vivas = T.filter(x => x.t.activa !== false || !x.f);
  const V = ((S.catalogs && S.catalogs.productos) || []).filter(p => p.categoria === 'Veterinaria' && String(p.activo).toUpperCase() !== 'FALSE').sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  return `<div class="page-header"><div class="page-title">${NV_PAG_.calendario_vet}</div></div>
    ${E ? `<div class="panel"><div class="panel-title">${E.id ? 'Cambiar la tarea' : 'Nueva tarea'}</div><div class="fgrid"><div class="fg"><label>Nombre</label><input data-ta="nombre" value="${nvE_(E.nombre)}" placeholder="Por ejemplo: carbunclo"></div><div class="fg"><label>Qué es</label><select data-ta="tipo">${NV_TT_.map(x => `<option ${x === E.tipo ? 'selected' : ''}>${x}</option>`).join('')}</select></div><div class="fg"><label>Remedio o vacuna</label><select data-ta="producto_id"><option value="">Lo elige Nacho</option>${V.map(p => `<option value="${p.producto_id}" ${String(p.producto_id) === String(E.producto_id) ? 'selected' : ''}>${nvE_(p.nombre)}</option>`).join('')}</select></div><div class="fg"><label>Campo</label><select data-ta="campo_id"><option value="">Elegí el campo</option>${nvCampos_().map(c => `<option value="${c.campo_id}" ${String(c.campo_id) === String(E.campo_id) ? 'selected' : ''}>${nvE_(c.nombre)}</option>`).join('')}</select></div><div class="fg"><label>Para qué día</label><input type="date" data-ta="fecha" value="${E.fecha}"></div><div class="fg"><label>Se repite</label><select data-ta="repite">${NV_REP_.map(x => `<option ${x === E.repite ? 'selected' : ''}>${x}</option>`).join('')}</select></div></div>
      ${E.campo_id ? `<div class="nv-ck">${nvStock_().filter(s => String(s.campo_id) === String(E.campo_id) && (s.stock > 0 || E.rs.includes(String(s.rodeo_id)))).map(s => `<label><input type="checkbox" data-tr="${s.rodeo_id}" ${E.rs.includes(String(s.rodeo_id)) ? 'checked' : ''}> ${nvE_(s.nombre)} (${fn(s.stock)})</label>`).join('')}</div>` : ''}<div class="nv-b"><button class="btn btn-primary" id="ta-ok">Guardar</button><button class="btn btn-secondary" id="ta-no">Cancelar</button></div></div>` : `<p style="margin-bottom:14px"><button class="btn btn-primary" id="ta-nu">Agregar una tarea</button></p>`}
    ${!vivas.length && !E ? '<div class="panel"><p>Todavía no hay tareas. Las que agregues le aparecen a Nacho en el celular, y al marcarlas como cumplidas queda cargado el tratamiento.</p></div>' : ''}
    ${G.map(([t, q]) => { const L = vivas.filter(q).sort((a, b) => t === 'Cumplidas' ? String(b.t.fecha).localeCompare(a.t.fecha) : String(a.t.fecha).localeCompare(b.t.fecha)); return !L.length ? '' : `<h3 class="nv-t">${t}</h3><div class="nv-l">${L.slice(0, t === 'Cumplidas' ? 12 : 200).map(x => `<div class="nv"><div class="nv-h"><b>${nvE_(x.t.nombre)}</b><span>${x.R.length - x.f} de ${x.R.length}</span></div><div>${t === 'Atrasadas' ? `<b class="nv-ro">Atrasada: era para el ${fd(x.t.fecha)}</b>` : t === 'Cumplidas' ? 'Era para el ' + fd(x.t.fecha) : 'Para el ' + fd(x.t.fecha)}. ${nvE_(campoNombre(x.t.campo_id))}</div><div class="nv-s">${nvE_(x.t.tipo || '')}${x.t.producto_id ? ' con ' + nvE_((nvProd_(x.t.producto_id) || {}).nombre || '') : ''}${x.t.repite && x.t.repite !== NV_REP_[0] ? '. ' + x.t.repite : ''}</div>${x.R.map(r => `<div class="nv-r"><span>${nvE_(rodeoNombre(r.r))}</span><span>${r.ok ? `✓ ${fn(r.an)}, el ${fd(r.ok.fecha)}` : r.an ? `van ${fn(r.an)} de ${fn(nvCab_(r.r))}` : 'Falta'}</span></div>`).join('')}${t !== 'Cumplidas' ? `<div class="nv-b"><button class="btn btn-secondary" data-te="${x.t.tarea_id}">Cambiar</button><button class="btn btn-danger" data-tq="${x.t.tarea_id}">Quitar</button></div>` : ''}</div>`).join('')}</div>`; }).join('')}`;
}
function attachCalendarioVet() {
  if (S.loading || !GAN.tiene('novedades')) return; const $ = i => document.getElementById(i), Y = () => { const y = scrollY; render(); scrollTo(0, y); }, E = S.nvTar, sale = async t => { await loadEntity('sanidad', true); if (t) toast(t, 'ok'); Y(); };
  if ($('ta-nu')) $('ta-nu').onclick = () => { S.nvTar = { nombre: '', tipo: NV_TT_[0], producto_id: '', campo_id: '', fecha: '', repite: NV_REP_[0], rs: [] }; Y(); };
  if ($('ta-no')) $('ta-no').onclick = () => { S.nvTar = null; Y(); };
  document.querySelectorAll('[data-ta]').forEach(i => { i.onchange = () => { E[i.dataset.ta] = i.value; if (i.dataset.ta === 'campo_id') { E.rs = []; Y(); } }; });
  document.querySelectorAll('[data-tr]').forEach(i => { i.onchange = () => { E.rs = i.checked ? E.rs.concat(i.dataset.tr) : E.rs.filter(r => r !== i.dataset.tr); }; });
  document.querySelectorAll('[data-te]').forEach(b => { b.onclick = () => { const t = S.cache.sanidad.find(x => String(x.tarea_id) === b.dataset.te); S.nvTar = { id: t.tarea_id, nombre: t.nombre, tipo: t.tipo, producto_id: t.producto_id, campo_id: t.campo_id, fecha: t.fecha, repite: t.repite || NV_REP_[0], rs: String(t.rodeos).split(',') }; render(); scrollTo(0, 0); }; });
  document.querySelectorAll('[data-tq]').forEach(b => { b.onclick = async () => { const t = S.cache.sanidad.find(x => String(x.tarea_id) === b.dataset.tq), hay = (S.cache.sanidad_hechos || []).some(x => String(x.tarea_id) === b.dataset.tq); if (!confirm(`¿Quitar «${t.nombre}» del calendario?${hay ? '\n\nLos tratamientos que ya se cargaron quedan.' : ''}`)) return; b.disabled = true; try { if (hay) await apiCall('update', { body: { entity: 'sanidad', id: t.tarea_id, data: { activa: false } } }); else await apiCall('delete', { body: { entity: 'sanidad', id: t.tarea_id } }); await sale('Quitada'); } catch (e) { toast(e.message, 'err'); Y(); } }; });
  if ($('ta-ok')) $('ta-ok').onclick = async e => { const mal = !E.nombre.trim() ? 'Falta el nombre.' : !E.campo_id ? 'Falta el campo.' : !E.rs.length ? 'Marcá al menos un rodeo.' : !E.fecha ? 'Falta el día.' : ''; if (mal) { toast(mal, 'err'); return; } e.target.disabled = true; const data = { nombre: E.nombre.trim(), tipo: E.tipo, producto_id: E.producto_id, campo_id: E.campo_id, rodeos: E.rs.join(','), fecha: E.fecha, repite: E.repite, activa: true };
    try { await apiCall(E.id ? 'update' : 'create', { body: { entity: 'sanidad', id: E.id, data } }); S.nvTar = null; await sale('✓ Guardada'); } catch (er) { toast(er.message, 'err'); Y(); } };
}

// ---------- silo de picado: el costo se reparte por cabezas y días ----------
function buildSiloPicado() {
  if (!GAN.tiene('novedades')) return nvFalta_('silo_picado');
  const G = {}; (S.cache.silo_picado || []).forEach(x => { const k = x.campo_id + '|' + x.numero; (G[k] = G[k] || []).push(x); });
  const L = Object.values(G).map(X => { X.sort((a, b) => a.uso_id - b.uso_id); const R = X.map(x => ({ x, d: nvVer_(x.desde, x.hasta || today()), n: Number(x.cabezas) || 0 })), t = R.reduce((a, r) => a + r.d * r.n, 0); return { c: X[0].campo_id, n: X[0].numero, fin: X.map(x => x.terminado).filter(Boolean).sort().at(-1), R, t }; }).sort((a, b) => (a.fin ? 1 : 0) - (b.fin ? 1 : 0) || String(b.R[0].x.desde).localeCompare(a.R[0].x.desde));
  return `<div class="page-header"><div class="page-title">${NV_PAG_.silo_picado}</div></div>${!L.length ? '<div class="panel"><p>Todavía no hay silos anotados. Entran con las novedades de Nacho.</p></div>' : `<p class="helper-text" style="margin-bottom:12px">La última columna dice qué parte del silo comió cada rodeo, por cabezas y días. El día de la salida no se cuenta.</p>`}${L.map(s => `<div class="panel"><div class="panel-title">Silo ${s.n}, ${nvE_(campoNombre(s.c))} <span class="count-badge">${s.fin ? 'terminado el ' + fd(s.fin) : 'abierto'}</span></div><div class="tw"><table class="dt"><thead><tr><th>Rodeo</th><th>Cabezas</th><th>Desde</th><th>Hasta</th><th>Días</th><th>Parte del silo</th></tr></thead><tbody>${s.R.map(r => `<tr><td>${nvE_(nvCorto_(nvRod_(r.x.rodeo_id) || { nombre: '—' }))}</td><td>${fn(r.n)}</td><td>${fd(r.x.desde)}</td><td>${r.x.hasta ? fd(r.x.hasta) : 'Está comiendo'}</td><td>${fn(r.d)}</td><td>${s.t ? fn(r.d * r.n / s.t * 100, 1) + '%' : '—'}</td></tr>`).join('')}</tbody></table></div></div>`).join('')}`;
}

// ---------- lluvias ----------
function buildLluvias() {
  if (!GAN.tiene('novedades')) return nvFalta_('lluvias');
  const L = (S.cache.lluvias || []), C = nvCampos_(), M = [...new Set(L.map(l => String(l.fecha).slice(0, 7)))].sort().reverse(), sum = (f, c) => L.filter(l => f(l) && String(l.campo_id) === String(c.campo_id)).reduce((t, l) => t + Number(l.mm), 0), mm = v => v ? nvMm_(v) : '—', nm = m => { const t = new Date(m + '-15T12:00').toLocaleDateString('es-AR', { month: 'long', year: 'numeric' }); return t[0].toUpperCase() + t.slice(1); };
  const E = S.nvLl || (S.nvLl = { f: today() });
  return `<div class="page-header"><div class="page-title">${NV_PAG_.lluvias}</div></div>
    ${M.length ? `<div class="panel"><div class="panel-title">Milímetros por mes</div><div class="tw"><table class="dt"><thead><tr><th>Mes</th>${C.map(c => `<th>${nvE_(c.nombre)}</th>`).join('')}</tr></thead><tbody>${M.map(m => `<tr><td>${nm(m)}</td>${C.map(c => `<td>${mm(sum(l => String(l.fecha).slice(0, 7) === m, c))}</td>`).join('')}</tr>`).join('')}</tbody></table></div></div>` : '<div class="panel"><p>Todavía no hay lluvias cargadas.</p></div>'}
    <div class="panel"><div class="panel-title">Cargar una lluvia</div><div class="fgrid"><div class="fg"><label>Qué día llovió</label><input type="date" id="ll-f" value="${E.f}" max="${today()}"></div>${C.map(c => `<div class="fg"><label>${nvE_(c.nombre)} (mm)</label><input data-ll="${c.campo_id}" inputmode="decimal" autocomplete="off"></div>`).join('')}</div><button class="btn btn-primary" id="ll-ok">Guardar</button></div>
    ${L.length ? `<div class="panel"><div class="panel-title">Cada lluvia</div><div class="tw"><table class="dt"><thead><tr><th>Fecha</th><th>Campo</th><th>mm</th><th>Nota</th><th></th></tr></thead><tbody>${L.slice().sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)) || b.lluvia_id - a.lluvia_id).slice(0, 200).map(l => `<tr><td>${fd(l.fecha)}</td><td>${nvE_(campoNombre(l.campo_id))}</td><td>${nvMm_(l.mm)}</td><td>${nvE_(l.observacion || '')}</td><td><button class="btn btn-ghost btn-sm" data-lb="${l.lluvia_id}">Borrar</button></td></tr>`).join('')}</tbody></table></div></div>` : ''}`;
}
function attachLluvias() {
  if (S.loading || !GAN.tiene('novedades')) return; const Y = () => { const y = scrollY; render(); scrollTo(0, y); };
  document.getElementById('ll-f').onchange = e => { S.nvLl.f = e.target.value; };
  document.getElementById('ll-ok').onclick = async e => { const f = document.getElementById('ll-f').value, V = [...document.querySelectorAll('[data-ll]')].filter(i => i.value.trim()).map(i => [i.dataset.ll, nvNum_(i.value)]), mal = !f || f > today() ? 'Revisá la fecha.' : !V.length ? 'Poné los milímetros de algún campo.' : V.some(v => !(v[1] > 0)) ? 'Revisá los milímetros.' : ''; if (mal) { toast(mal, 'err'); return; }
    const ya = V.filter(v => (S.cache.lluvias || []).some(l => l.fecha === f && String(l.campo_id) === v[0])); if (ya.length && !confirm(`Ya hay una lluvia de ese día en ${ya.map(v => campoNombre(v[0])).join(' y ')}. ¿La sumás igual?`)) return;
    e.target.disabled = true; try { const l = await apiCall('lote', { body: { ops: V.map(v => ({ op: 'create', entity: 'lluvias', data: { fecha: f, campo_id: v[0], mm: v[1], observacion: '' }, grupo: 'x' })) } }), q = l.resultados.find(r => !r.ok); if (q) throw new Error(q.error); await loadEntity('lluvias', true); toast('✓ Lluvia guardada', 'ok'); } catch (er) { toast(er.message, 'err'); } Y(); };
  document.querySelectorAll('[data-lb]').forEach(b => { b.onclick = async () => { if (!confirm('¿Borrar esta lluvia?')) return; try { await apiCall('delete', { body: { entity: 'lluvias', id: b.dataset.lb } }); await loadEntity('lluvias', true); } catch (e) { toast(e.message, 'err'); } Y(); }; });
}

// ---------- trabajos y notas ----------
// un aviso de tacto, destete, inseminación o pesada se cierra solo cuando aparece ese dato
function nvCerrada_(n) {
  if (n.pendiente !== true) return true; const cerca = f => Math.abs(new Date(f) - new Date(n.fecha)) <= 3 * 864e5, r = nvRod_(n.rodeo_id), madre = r && /^Terneros \((.*)\)$/.exec(r.nombre), ids = [String(n.rodeo_id)].concat(madre ? ((S.catalogs.rodeos || []).filter(x => x.nombre === madre[1] && String(x.campo_id) === String(r.campo_id)).map(x => String(x.rodeo_id))) : []);
  const hay = (e, c) => (S.cache[e] || []).some(x => ids.includes(String(x.rodeo_id)) && x[c] && cerca(x[c]));
  return n.tipo === 'Tacto' ? hay('tactos', 'fecha') : n.tipo === 'Destete' ? hay('destetes', 'fecha') : n.tipo === 'Pesada' ? hay('pesadas', 'fecha') || hay('manga', 'fecha') : hay('servicios', 'fecha_inicio');
}
function buildNotasCampo() {
  if (!GAN.tiene('novedades')) return nvFalta_('notas_campo');
  const L = (S.cache.notas || []).slice().sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)) || b.nota_id - a.nota_id), F = L.filter(n => !nvCerrada_(n)), fila = (n, f) => `<tr><td>${fd(n.fecha)}</td><td><b>${nvE_(n.tipo === 'Otra cosa' ? 'Nota' : n.tipo)}</b></td><td>${nvE_([n.rodeo_id ? rodeoNombre(n.rodeo_id) : '', campoNombre(n.campo_id)].filter(Boolean).join(', '))}</td><td style="white-space:normal">${nvE_(n.detalle || '')}</td><td>${f ? `<button class="btn btn-secondary btn-sm" data-nl="${n.nota_id}">Ya lo importé</button>` : `<button class="btn btn-ghost btn-sm" data-nb="${n.nota_id}">Borrar</button>`}</td></tr>`, tab = (X, f) => `<div class="tw"><table class="dt"><thead><tr><th>Fecha</th><th>Qué</th><th>Dónde</th><th>Detalle</th><th></th></tr></thead><tbody>${X.map(n => fila(n, f)).join('')}</tbody></table></div>`;
  return `<div class="page-header"><div class="page-title">${NV_PAG_.notas_campo}</div></div>${F.length ? `<div class="panel"><div class="panel-title">Falta importar el archivo</div><p class="helper-text" style="margin-bottom:10px">Se borran solos de esta lista cuando importás o cargás ese dato, con hasta 3 días de diferencia.</p>${tab(F, 1)}</div>` : ''}<div class="panel"><div class="panel-title">Todo lo anotado</div>${L.length ? tab(L.filter(n => !F.includes(n)).slice(0, 300)) : '<p>Todavía no hay nada anotado.</p>'}</div>`;
}
function attachNotasCampo() {
  if (S.loading || !GAN.tiene('novedades')) return; const va = async f => { try { await f(); await loadEntity('notas', true); } catch (e) { toast(e.message, 'err'); } const y = scrollY; render(); scrollTo(0, y); };
  document.querySelectorAll('[data-nl]').forEach(b => { b.onclick = () => { b.disabled = true; va(() => apiCall('update', { body: { entity: 'notas', id: b.dataset.nl, data: { pendiente: false } } })); }; });
  document.querySelectorAll('[data-nb]').forEach(b => { b.onclick = () => { if (confirm('¿Borrar esta nota?')) va(() => apiCall('delete', { body: { entity: 'notas', id: b.dataset.nb } })); }; });
}
