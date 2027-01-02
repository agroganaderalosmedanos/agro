

async function goto(page) {
  S.page = page;
  S.sidebarOpen = false;
  render(); // render inmediato para que el ítem del menú se ponga activo
  const entityMap = { servicios: 'servicios', tactos: 'tactos', abortos: 'abortos', pariciones: 'pariciones', mortandad: 'mortandad', destetes: 'destetes', movimientos: 'movimientos', ventas: 'ventas', insumos: 'consumos_insumos', sueldos: 'sueldos', compras_hacienda: 'compras_hacienda' };
  if (entityMap[page] && !S.cache[entityMap[page]]) {
    S.loading = true; render();
    try { await loadEntity(entityMap[page]); } catch (err) { toast(err.message, 'err'); }
    S.loading = false;
  }
  // Tactos, Abortos y Pariciones necesitan la caché de Servicios para filtrar rodeos con servicio registrado
  if ((page === 'tactos' || page === 'abortos' || page === 'pariciones') && !S.cache.servicios) {
    try { await loadEntity('servicios'); } catch (err) { /* silencioso */ }
  }
  // v298 -- el selector de campaña propone la más nueva con pariciones
  if (['abortos','destetes','curva_nacimientos'].includes(page) && !S.cache.pariciones) {
    try { await loadEntity('pariciones'); render(); } catch (err) { /* silencioso */ }
  }
  // Estas pantallas necesitan el catálogo de Campañas para el selector de
  // "Campaña" en sus formularios de carga (propuesta por fecha, editable).
  // Normalmente ya está cargado por el paquete inicial (initBundle), esto es
  // solo una red de seguridad para el caso de entrar a la página antes de que
  // ese paquete termine.
  if ((page === 'servicios' || page === 'ventas' || page === 'movimientos' || page === 'cesiones_cria' || page === 'cesiones_recria' || page === 'compras_hacienda' || page === 'insumos' || page === 'dashboard' || page === 'dashboard_costos' || page === 'recria_dashboard' || page === 'recria_dashboard_costos' || page === 'engorde' || page === 'engorde_costos' || page === 'engorde_comparacion' || page === 'engorde_proyeccion' || page === 'engorde_cierre' || page === 'engorde_historial' || page === 'tactos') && !S.cache.campanas) {
    try { await loadEntity('campanas'); } catch (err) { /* silencioso */ }
  }
  // Destetes necesita la caché de Tactos para filtrar rodeos con vacas preñadas confirmadas.
  // Pariciones también la necesita ahora, para el aviso de "cuántas vacas faltan parir".
  if ((page === 'destetes' || page === 'pariciones') && !S.cache.tactos) {
    try { await loadEntity('tactos'); } catch (err) { /* silencioso */ }
  }
  // Si el Resumen fue invalidado por un registro reciente (Pariciones/Destetes/Mortandad/Abortos),
  // se recarga automáticamente al volver a visitarlo.
  if (page === 'dashboard' || page === 'dashboard_costos') {
    const t = setTimeout(() => { if (!S.dashboard) { S.dashboardError = 'La conexión tardó demasiado.'; render(); } }, 15000);
    const loads = [];
    if (!S.cache.movimientos)      loads.push(loadEntity('movimientos').catch(()=>{}));
    if (!S.cache.ventas)           loads.push(loadEntity('ventas').catch(()=>{}));
    if (!S.cache.consumos_insumos) loads.push(loadEntity('consumos_insumos').catch(()=>{}));
    if (!S.cache.compras_hacienda) loads.push(loadEntity('compras_hacienda').catch(()=>{}));
    if (!S.cache.sueldos)          loads.push(loadEntity('sueldos').catch(()=>{}));
    if (!S.cache.pesadas)          loads.push(loadEntity('pesadas').catch(()=>{}));
    if (!S.cache.rodeo_productos)  loads.push(loadEntity('rodeo_productos').catch(()=>{}));
    if (!S.cache.productos)        loads.push(loadEntity('productos').catch(()=>{}));
    if (!S.cache.mortandad)        loads.push(loadEntity('mortandad').catch(()=>{}));
    if (!S.cache.abortos)          loads.push(loadEntity('abortos').catch(()=>{}));
    // OJO — faltaban estos dos: el panel "Vacas — resumen de la campaña" (al
    // final del Dashboard) necesita Tactos y Pariciones para calcular
    // Preñadas/Pendientes por rodeo. Sin ellos, si el usuario entraba directo
    // al Dashboard sin haber visitado antes Tactos o Pariciones en esa misma
    // sesión, el cálculo corría con esos datos vacíos — mostrando "Sin Tacto
    // final cargado" en TODOS los rodeos, aunque sí estuviera cargado.
    if (!S.cache.tactos)           loads.push(loadEntity('tactos').catch(()=>{}));
    if (!S.cache.pariciones)       loads.push(loadEntity('pariciones').catch(()=>{}));
    if (!S.cache.servicios)        loads.push(loadEntity('servicios').catch(()=>{}));
    Promise.all(loads).then(() => { clearTimeout(t); render(); }).catch(err => { clearTimeout(t); render(); });
  }
  if (page === 'costo_iatf') {
    // v286 -- honorarios/gastos (hoja Sueldos), servicios y tactos de la campaña
    const ciLoads = [
      loadEntity('sueldos', true).catch(()=>{}),
      loadEntity('servicios', true).catch(()=>{}),
      loadEntity('tactos', true).catch(()=>{}),
      loadEntity('consumos_insumos', true).catch(()=>{}), // v301 -- pajuelas, pack y remedios de IATF
      loadEntity('compras_insumos', true).catch(()=>{}),
    ];
    if (!S.cache.campanas) ciLoads.push(loadEntity('campanas').catch(()=>{}));
    S.loading = true; render(); await Promise.all(ciLoads); S.loading = false;
  }
  if (page === 'mortandad_analisis') {
    const maLoads = [];
    if (!S.cache.pariciones)  maLoads.push(loadEntity('pariciones').catch(()=>{}));
    if (!S.cache.mortandad)   maLoads.push(loadEntity('mortandad').catch(()=>{}));
    if (!S.cache.abortos)     maLoads.push(loadEntity('abortos').catch(()=>{}));
    if (!S.cache.movimientos) maLoads.push(loadEntity('movimientos').catch(()=>{}));
    if (!S.cache.campanas)    maLoads.push(loadEntity('campanas').catch(()=>{}));
    // v321 -- "No van a nacer" y Estado de Vientres usan Tactos, Servicios y Ventas: antes no se cargaban y daba 0
    if (!S.cache.tactos)      maLoads.push(loadEntity('tactos').catch(()=>{}));
    if (!S.cache.servicios)   maLoads.push(loadEntity('servicios').catch(()=>{}));
    if (!S.cache.ventas)      maLoads.push(loadEntity('ventas').catch(()=>{}));
    if (maLoads.length) { S.loading = true; render(); await Promise.all(maLoads); S.loading = false; }
  }
  if (page === 'indices_reproduccion') {
    // Antes esta pantalla pedía su propio snapshot aparte (S.indicesData, vía
    // apiCall('dashboard')) — un cálculo plano, siempre "a hoy", sin ninguna
    // noción de campaña. Ahora se calcula en el frontend a partir de estos
    // datos crudos, filtrados por la campaña elegida (ver
    // datosReproduccionCampana_ / calcKpisReproduccionJS_), así queda
    // consistente con el resto del sistema y permite comparar una campaña
    // contra otra.
    const irLoads = [];
    if (!S.cache.tactos)     irLoads.push(loadEntity('tactos').catch(()=>{}));
    if (!S.cache.pariciones) irLoads.push(loadEntity('pariciones').catch(()=>{}));
    if (!S.cache.destetes)   irLoads.push(loadEntity('destetes').catch(()=>{}));
    if (!S.cache.abortos)    irLoads.push(loadEntity('abortos').catch(()=>{}));
    if (!S.cache.mortandad)  irLoads.push(loadEntity('mortandad').catch(()=>{}));
    if (!S.cache.servicios)  irLoads.push(loadEntity('servicios').catch(()=>{}));
    if (!S.cache.campanas)   irLoads.push(loadEntity('campanas').catch(()=>{}));
    if (irLoads.length) { S.loading = true; render(); await Promise.all(irLoads); S.loading = false; }
  }
  if (page === 'estado_vientres') {
    // Mismos datos que necesitaba el panel "Vacas — resumen de la campaña" cuando
    // vivía en el Dashboard: Tactos y Pariciones para Preñadas/Pendientes, más
    // Movimientos/Ventas (redistribución de preñez entre rodeos) y Mortandad/
    // Abortos (bajas). Servicios se usa para el mismo filtro "rodeos con servicio
    // registrado" que usan Tactos/Abortos/Pariciones.
    const evLoads = [];
    if (!S.cache.movimientos) evLoads.push(loadEntity('movimientos').catch(()=>{}));
    if (!S.cache.ventas)      evLoads.push(loadEntity('ventas').catch(()=>{}));
    if (!S.cache.tactos)      evLoads.push(loadEntity('tactos').catch(()=>{}));
    if (!S.cache.pariciones)  evLoads.push(loadEntity('pariciones').catch(()=>{}));
    if (!S.cache.mortandad)   evLoads.push(loadEntity('mortandad').catch(()=>{}));
    if (!S.cache.abortos)     evLoads.push(loadEntity('abortos').catch(()=>{}));
    if (!S.cache.servicios)   evLoads.push(loadEntity('servicios').catch(()=>{}));
    if (evLoads.length) { S.loading = true; render(); await Promise.all(evLoads); S.loading = false; }
  }
  if (page === 'rentabilidad' || page === 'rent_terneros') { S.loading = true; render(); await renCargar_(); S.loading = false; } // n29
  if (page === 'pastoreo') { S.loading = true; render(); await paCargar_(); S.loading = false; } // n19
  if (NV_PAG_[page]) { S.loading = true; render(); await nvCargar_(page); S.loading = false; } // n14
  if (page === 'cambio_caravana') { // n12
    S.loading = true; render();
    await Promise.all(['cambios_caravana', 'manga', 'manga_animales', 'animales'].map(e => loadEntity(e, true).catch(() => { S.cache[e] = S.cache[e] || []; })));
    S.loading = false;
  }
  if (page === 'manga') { // n11
    S.loading = true; render();
    await Promise.all(['manga', 'manga_animales', 'cambios_caravana', 'animales', 'destetes', 'movimientos', 'pesadas', 'ventas', 'mortandad', 'campanas', 'cierres_campana'].map(e => loadEntity(e, true).catch(() => { S.cache[e] = S.cache[e] || []; })));
    S.loading = false;
  }
  if (page === 'importar_fielddata') {
    // v257 -- El importador cruza contra Consumos/Traslados de insumos, la
    // huella y las equivalencias guardadas. Se recargan siempre (force) para
    // no comparar contra datos viejos de la sesion.
    const fdLoads = [
      loadEntity('compras_insumos', true).catch(()=>{}),
      loadEntity('consumos_insumos', true).catch(()=>{}),
      loadEntity('traslados_insumos', true).catch(()=>{}),
      loadEntity('ajustes_insumos', true).catch(()=>{ S.cache.ajustes_insumos = []; }), // v284 -- stock a la fecha en Tratamientos
      loadEntity('servicios', true).catch(()=>{}), // v301 -- ventana de IATF (dispositivo → inseminación) en Tratamientos
      loadEntity('fielddata_importados', true).catch(()=>{ S.cache.fielddata_importados = []; }),
      loadEntity('fielddata_equivalencias', true).catch(()=>{ S.cache.fielddata_equivalencias = []; }),
    ];
    if (!S.cache.campanas) fdLoads.push(loadEntity('campanas').catch(()=>{}));
    if (!S.stock) fdLoads.push(loadStock().catch(()=>{}));
    S.loading = true; render(); await Promise.all(fdLoads); S.loading = false;
  }
  if (page === 'importar_facturas') {
    // v278 -- Para saber si una factura ya se importó (huella) y cruzar con las compras.
    const fvLoads = [
      loadEntity('compras_insumos', true).catch(()=>{}),
      loadEntity('consumos_insumos', true).catch(()=>{}),
      loadEntity('ajustes_insumos', true).catch(()=>{ S.cache.ajustes_insumos = []; }),
      loadEntity('fielddata_importados', true).catch(()=>{ S.cache.fielddata_importados = []; }),
      loadEntity('fielddata_equivalencias', true).catch(()=>{ S.cache.fielddata_equivalencias = []; }),
    ];
    S.loading = true; render(); await Promise.all(fvLoads); S.loading = false;
  }
  if (page === 'movimientos') {
    // Cargar todo en paralelo para evitar múltiples re-renders
    const movPromises = [];
    if (!S.stock) movPromises.push(loadStock().catch(() => {}));
    if (!S.cache.ventas) movPromises.push(loadEntity('ventas').catch(() => {}));
    if (S.corralesStock === undefined) movPromises.push(loadCorralesStock().catch(() => {}));
    if (movPromises.length) await Promise.all(movPromises);
  }
  if ((page === 'stock_hacienda' || page === 'insumos') && !S.stock) {
    try {
      await loadStock();
      // Re-renderizar stock actual una vez cargado
      if (page === 'stock_hacienda') {
        const el = document.getElementById('sh-stock-actual');
        if (el) el.innerHTML = buildStockTable_(S.stock || [], '', '');
        // Repoblar categorías en los selects
        const catSel = document.getElementById('sh-stock-cat');
        if (catSel && (S.stock||[]).length) {
          const cats = [...new Set((S.stock||[]).map(s=>s.categoria).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'es'));
          catSel.innerHTML = '<option value="">Todas las categorías</option>' + cats.map(c=>`<option value="${c}">${c}</option>`).join('');
        }
      }
    } catch (err) { /* silencioso */ }
  }
  if (['superficie_actividad', 'dashboard', 'dashboard_costos', 'recria_dashboard', 'recria_dashboard_costos', 'margenbruto'].includes(page) || page.startsWith('engorde')) { // v333
    for (const e of ['superficie_actividad', 'ev_coeficientes', 'campanas']) { if (!S.cache[e]) { try { await loadEntity(e); } catch (err) { S.cache[e] = S.cache[e] || []; } } }
  }
  if (page === 'insumos_precios') { // v330
    for (const e of ['campanas', 'compras_insumos', 'consumos_insumos']) { if (!S.cache[e]) { try { await loadEntity(e); } catch (err) { /* silencioso */ } } }
    if (!(S.catalogs && S.catalogs.productos && S.catalogs.productos.length)) { try { await loadCatalogs(); } catch (err) { /* silencioso */ } }
  }
  if (page === 'insumos' && !S.cache.compras_insumos) {
    try { await loadEntity('compras_insumos'); } catch (err) { /* silencioso */ }
  }
  if (page === 'insumos' && !S.cache.productos) {
    try { await loadEntity('productos'); } catch (err) { /* silencioso */ }
  }
  if (page === 'insumos') {
    // Siempre refrescar catálogo al entrar a Insumos para que por_campo esté actualizado
    try { await loadCatalogs(); } catch (err) { /* silencioso */ }
  }
  if (page === 'insumos') { // v351 -- la planilla de cada producto usa traslados, ajustes y campañas
    for (const e of ['traslados_insumos', 'ajustes_insumos', 'campanas']) { if (!S.cache[e]) { try { await loadEntity(e); } catch (err) { S.cache[e] = S.cache[e] || []; } } }
  }
  if (page === 'abm' && S.abmTab === 'productos') { // v351 -- Productos pasó a Configuración
    if (!S.cache.productos) { try { await loadEntity('productos'); } catch (err) { /* silencioso */ } }
    if (!S.stockProductos) { try { await loadStockProductos(); } catch (err) { /* silencioso */ } }
  }
  if (page === 'insumos' && !S.stockProductos) {
    try { await loadStockProductos(); } catch (err) { toast(err.message, 'err'); }
  }
  if (page.startsWith('engorde')) {
    // Cargar todo en paralelo
    const engPromises = [];
    if (!S.stock)                    engPromises.push(loadStock().catch(()=>{}));
    if (!S.cache.pesadas)            engPromises.push(loadEntity('pesadas').catch(()=>{}));
    if (!S.cache.ventas)             engPromises.push(loadEntity('ventas').catch(()=>{}));
    if (!S.cache.consumos_insumos)   engPromises.push(loadEntity('consumos_insumos').catch(()=>{}));
    if (!S.cache.compras_insumos)    engPromises.push(loadEntity('compras_insumos').catch(()=>{}));
    if (!S.cache.movimientos)        engPromises.push(loadEntity('movimientos').catch(()=>{}));
    if (!S.cache.sueldos)            engPromises.push(loadEntity('sueldos').catch(()=>{}));
    if (engPromises.length) await Promise.all(engPromises);
    // Intentar cargar cotización desde localStorage si no vino de la API
    if (!S.corralesTipoCambio || !S.corralesTipoCambio.length) {
      try {
        const cached = JSON.parse(localStorage.getItem('gan_lm_tipo_cambio') || 'null');
        if (cached && cached.length) S.corralesTipoCambio = cached;
      } catch(e) {}
    }
    if (S.corralesTipoCambio === undefined) { try { await loadCorralesStock(); } catch (err) { /* silencioso */ } }
    // Inicializar corral seleccionado con el primero de Engorde que tenga animales
    if (!egGetCorralId()) {
      const rEng = rodeosEngordeValidos_();
      if (rEng.length) egSetCorralId(String(rEng[0].rodeo_id));
    }
  }
  if (page === 'cesiones_cria' || page === 'cesiones_recria') {
    // v339 -- en paralelo (antes de a una)
    await Promise.all(['movimientos', 'egresos_recria', 'pesadas'].filter(e => !S.cache[e]).map(e => loadEntity(e).catch(() => {})));
    if (!S.resumenRecria)         { try { S.resumenRecria = await apiCall('resumenRecria'); } catch(e){} }
  }
  if (page === 'recria_dashboard' || page === 'recria_dashboard_costos') {
    const recLoads = [];
    if (!S.resumenRecria)           recLoads.push(apiCall('resumenRecria').then(d=>{ S.resumenRecria=d; }).catch(()=>{}));
    if (!S.cache.pesadas)           recLoads.push(loadEntity('pesadas').catch(()=>{}));
    if (!S.cache.ventas)            recLoads.push(loadEntity('ventas').catch(()=>{}));
    if (!S.cache.egresos_recria)    recLoads.push(loadEntity('egresos_recria').catch(()=>{}));
    if (!S.cache.consumos_insumos)  recLoads.push(loadEntity('consumos_insumos').catch(()=>{}));
    if (!S.cache.destetes)          recLoads.push(loadEntity('destetes').catch(()=>{}));
    if (!S.cache.movimientos)       recLoads.push(loadEntity('movimientos').catch(()=>{}));
    if (!S.cache.mortandad)         recLoads.push(loadEntity('mortandad').catch(()=>{}));
    if (!S.cache.sueldos)           recLoads.push(loadEntity('sueldos').catch(()=>{}));
    if (!S.cache.precios_internos)  recLoads.push(loadEntity('precios_internos').catch(()=>{}));
    if (recLoads.length) await Promise.all(recLoads);
  }
  if (page === 'margenbruto') {
    // v339 -- ANTES se pedían hasta 22 cosas a Apps Script UNA ATRÁS DE LA OTRA
    // (1 a 3 segundos cada una): entrando apenas abierta la app eran 30-60
    // segundos en "Cargando datos", y varias se pedían dos veces porque la
    // precarga del inicio todavía las estaba trayendo. Ahora: primero se espera
    // la precarga del inicio (si sigue en curso) y después se pide TODO lo que
    // falte AL MISMO TIEMPO. Mismos datos que antes (lista completa de abajo,
    // con el mismo motivo de cada una: ver historial v270/v271 y el bug de
    // compras_hacienda/productos/rodeo_productos de esta misma pantalla).
    // v340 -- lo que la precarga del inicio NO trae se pide YA, en paralelo con ella
    // v341 -- con backend v35 la precarga ya las trae: no se piden dos veces
    const mbPropias = S._sinLote ? ['tactos', 'servicios', 'compras_hacienda', 'productos'].filter(e => !S.cache[e]).map(e => loadEntity(e).catch(() => {})) : [];
    if (S._sinLote && !S.cache.fielddata_importados) mbPropias.push(loadEntity('fielddata_importados').catch(() => { S.cache.fielddata_importados = []; }));
    if (S._precarga) { try { await S._precarga; } catch (err) { /* sigue */ } }
    await Promise.all(mbPropias);
    const mbLoads = [];
    ['precios_internos', 'campanas', 'ventas', 'egresos_recria', 'consumos_insumos', 'destetes', 'movimientos', 'sueldos',
     'mortandad', 'abortos', 'tactos', 'servicios', 'pesadas', 'compras_hacienda', 'compras_insumos', 'pariciones',
     'productos', 'rodeo_productos'].forEach(e => { if (!S.cache[e]) mbLoads.push(loadEntity(e).catch(() => {})); });
    if (!S.cache.fielddata_importados) mbLoads.push(loadEntity('fielddata_importados').catch(() => { S.cache.fielddata_importados = []; })); // v271 -- "Está bien así" del Control
    if (!S.resumenRecria) mbLoads.push(apiCall('resumenRecria').then(r => { S.resumenRecria = r; }).catch(() => {}));
    if (!S.stock)         mbLoads.push(loadStock().catch(() => {}));
    if (!S.dashboard)     mbLoads.push(loadDashboard().catch(() => {}));
    if (S.corralesTipoCambio === undefined) mbLoads.push(loadCorralesStock().catch(() => {}));
    if (mbLoads.length) await Promise.all(mbLoads);
    if (!S.margenBruto) {
      if (!S.margenBrutoPeriodo) S.margenBrutoPeriodo = periodoPreset_('anio');
      try { await calcularMargenBruto_(); } catch (err) { toast(err.message, 'err'); }
    }
    S._mbCargaIntentada = true; // v320
  }
  render();
}

// n15 -- quien ve Ganadería sin márgenes: solo las pantallas marcadas «sm», y solo para mirar
const smHoja_ = it => !GAN.sinMargen() || !!it.sm;
function smPuede_() { if (!GAN.sinMargen()) return true; const H = NAV.flatMap(navHojas_).filter(it => it.k === S.page && it.sm); if (!H.length) return false; if (H[0].set && !H.some(it => (S[it.set[0]] || '') === it.set[1])) S[H[0].set[0]] = H[0].set[1]; return true; }
// deja la pantalla para mirar: saca los formularios de carga y los botones que graban. La base igual rechaza cualquier cambio
const SM_BOT_ = /^(✎|✕|✏️|🧮|💾|🔄|🧹|\+ ?Agregar|🔍 ?Buscar|Registrar|Guardar|Importar|Agregar|Copiar de|Siguen? igual|Borrar|Quitar|Cambiar$|Ya lo|Crear|Actualizar|Confirmar)/;
function smMirar_() {
  const c = document.getElementById('content'); if (!c || !GAN.sinMargen()) return;
  c.querySelectorAll('button, .btn, .icon-btn').forEach(b => {
    if (b.hidden || !SM_BOT_.test(b.textContent.trim()) || /limpiar/i.test(b.textContent)) return;
    b.hidden = true; b.style.display = 'none';
    const p = b.closest('.panel'); if (p && !p.querySelector('table') && p.querySelector('input,select,textarea')) p.style.display = 'none';
  });
  c.querySelectorAll('.panel').forEach(p => { if (/^(⚠ Productos sin precio|🧾 Compras con factura)/.test(p.textContent.trim())) p.style.display = 'none'; });
  if (S.page === 'movimientos') c.querySelectorAll('div').forEach(d => { if (/^⚠ \d+ movimientos? de entrada sin costo/.test(d.textContent.trim())) d.style.display = 'none'; });
  if (['insumos_precios', 'superficie_actividad'].includes(S.page)) c.querySelectorAll('td input, td select').forEach(i => { i.disabled = true; });
  if (S.page === 'movimientos') c.querySelectorAll('table').forEach(t => [...t.querySelectorAll('thead th')].forEach((h, i) => { if (/\$|precio|valor|costo/i.test(h.textContent)) t.querySelectorAll('tr').forEach(r => { if (r.children[i]) r.children[i].style.display = 'none'; }); }));
}
let smObs_ = null;
function smVigila_() { if (smObs_ || !GAN.sinMargen()) return; let t = 0; smObs_ = new MutationObserver(() => { cancelAnimationFrame(t); t = requestAnimationFrame(smMirar_); }); smObs_.observe(document.getElementById('root'), { childList: true, subtree: true }); }
function render() {
  campAplicar_();
  if (S.page && S.page !== 'setup' && !S._loading && window.__lmSession) { if (smPuede_()) S._smPag = S.page; else { const otra = S._smPag || 'stock_hacienda'; if (S._smPag) toast('Esa pantalla no está habilitada para tu usuario.', 'err'); S.page = otra; } smVigila_(); }
  const root = document.getElementById('root');

  if (S._loading) {
    root.innerHTML = `
    <div style="min-height:100vh;background:var(--bg);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:24px">
      <img src="https://agroganaderalosmedanos.github.io/isologo.png" style="width:90px;animation:lm-pulse 1.5s ease-in-out infinite">
      <div style="text-align:center">
        <div style="font-family:var(--serif);font-size:26px;font-weight:700;color:var(--text);margin-bottom:6px">Agroganadera Los Médanos</div>
        <div style="font-size:14px;color:var(--text2)">${S._loadingMsg||'Cargando…'}</div>
      </div>
      <div style="display:flex;gap:8px">
        <div style="width:8px;height:8px;border-radius:50%;background:var(--green);animation:lm-bounce 1.2s ease-in-out infinite 0s"></div>
        <div style="width:8px;height:8px;border-radius:50%;background:var(--green);animation:lm-bounce 1.2s ease-in-out infinite .2s"></div>
        <div style="width:8px;height:8px;border-radius:50%;background:var(--green);animation:lm-bounce 1.2s ease-in-out infinite .4s"></div>
      </div>
    </div>
    <style>
      @keyframes lm-pulse{0%,100%{opacity:.7}50%{opacity:1}}
      @keyframes lm-bounce{0%,100%{transform:translateY(0)}50%{transform:translateY(-8px)}}
    </style>`;
    return;
  }

  if (S.page === 'setup') {
    root.innerHTML = buildSetup();
    attachSetupEvents();
    return;
  }
  // Guardar scroll del sidebar antes de reconstruir
  const sidebarNav = document.querySelector('.sidebar-nav');
  const savedScroll = sidebarNav ? sidebarNav.scrollTop : 0;

  root.innerHTML = buildShell();
  attachShellEvents();
  ganAvisar_();
  smMirar_();

  // Restaurar scroll del sidebar
  const newSidebarNav = document.querySelector('.sidebar-nav');
  if (newSidebarNav && savedScroll > 0) {
    newSidebarNav.scrollTop = savedScroll;
  }
}

// Exponer funciones clave en window para que los onclick inline puedan acceder
setTimeout(() => { window.goto = goto; window.render = render; }, 0);

const NAV_DIB = {
  'Novedades del campo': '<path d="M7 3h10v18H7zM10 18h4M10 7h4M10 11h4"/>',
  'Cría': '<path d="M7 8C4 8 3 6 3 4c2 0 3 1 5 2h8c2-1 3-2 5-2 0 2-1 4-4 4l-1 7c0 3-1 5-4 5s-4-2-4-5zM10 16h4M10 11v.1M14 11v.1"/>',
  'Recría': '<path d="M4 18l5-6 4 3 7-9M15 6h5v5"/>',
  'Terminación': '<path d="M5 21V6l2-3 2 3v15zM15 21V6l2-3 2 3v15zM2 10h3M9 10h6M19 10h3M2 16h3M9 16h6M19 16h3"/>',
  'Hacienda': '<path d="M9 6h11M9 12h11M9 18h11M4 6v.1M4 12v.1M4 18v.1"/>',
  'Alimentación y veterinaria': '<path d="M12 21V10M12 13C6 13 4 9 4 5c5 0 8 3 8 8zM12 10c0-4 3-7 8-7 0 5-3 7-8 7z"/>',
  'Precios': '<path d="M12 3v18M16 7c-1-1-2-2-4-2-3 0-4 2-4 3 0 5 9 2 9 7 0 2-2 4-5 4-2 0-4-1-5-3"/>',
  'Resultados': '<path d="M4 20h16M7 20v-7M12 20V5M17 20v-11"/>',
  'Rentabilidad': '<path d="M4 17l6-6 4 4 6-8M15 7h5v5"/>',
  'Importar': '<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>',
  'Configuración': '<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.5"/><circle cx="8" cy="17" r="2.5"/>',
};
const navDib_ = (d, c) => `<svg class="${c || ''}" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const navHojas_ = sec => sec.items.flatMap(it => it.hijos || [it]);
// En las pantallas con solapas, el ítem activo es el de la solapa que se está viendo
function navActivo_(it) {
  if (it.k !== S.page) return false;
  if (!it.set) return true;
  const primero = NAV.flatMap(navHojas_).find(x => x.k === it.k);
  return (S[it.set[0]] || primero.set[1]) === it.set[1];
}
function navHtml_() {
  // Una sección abierta por vez. Al cambiar de pantalla se abre la suya
  if (S._navPag !== S.page) {
    S._navPag = S.page;
    const act = NAV.find(sec => navHojas_(sec).some(it => it.k === S.page));
    if (act) S._navSec = act.section;
    const gru = act && act.items.find(it => it.hijos && it.hijos.some(x => x.k === S.page));
    S._navGru = gru ? act.section + '|' + gru.label : null;
  }
  const hoja = it => { const on = navActivo_(it); return `<button class="nav-item${on ? ' active' : ''}"${on ? ' aria-current="page"' : ''} data-nav="${it.k}"${it.set ? ` data-navset="${it.set.join('|')}"` : ''}>${it.label}</button>`; };
  const fle = navDib_('<path d="m9 5 7 7-7 7"/>', 'fle');
  return NAV.filter(sec => navHojas_(sec).some(smHoja_)).map(sec => {
    const ab = S._navSec === sec.section;
    return `<button class="nav-section-btn" data-navsec="${sec.section}" aria-expanded="${ab}">${navDib_(NAV_DIB[sec.section])}<span>${sec.section}</span>${fle}</button>${ab ? `<div class="nav-sub">${sec.items.map(it => {
      if (!it.hijos) return hoja(it);
      const g = sec.section + '|' + it.label, ag = S._navGru === g;
      return `<button class="nav-item nav-gru" data-navgru="${g}" aria-expanded="${ag}"><span>${it.label}</span>${fle}</button>${ag ? `<div class="nav-sub">${it.hijos.map(hoja).join('')}</div>` : ''}`;
    }).join('')}</div>` : ''}`;
  }).join('');
}
function navEventos_() {
  const nav = document.querySelector('.sidebar-nav');
  if (!nav) return;
  // Abrir una sección o un ítem con subítems solo despliega: no cambia de pantalla ni borra lo que se esté cargando
  const abre = (dato, prop) => nav.querySelectorAll(`[data-${dato}]`).forEach(b => b.onclick = () => {
    const v = b.dataset[dato];
    S[prop] = S[prop] === v ? null : v;
    nav.innerHTML = navHtml_(); navEventos_();
    const n = [...nav.querySelectorAll(`[data-${dato}]`)].find(x => x.dataset[dato] === v);
    if (n) n.focus({ preventScroll: true });
  });
  abre('navsec', '_navSec'); abre('navgru', '_navGru');
  nav.querySelectorAll('[data-nav]').forEach(b => b.onclick = () => {
    if (b.dataset.navset) { const [p, v] = b.dataset.navset.split('|'); S[p] = v; if (p === '_ciTipo') S._ciAbiertos = {}; }
    S._navPag = b.dataset.nav; // queda abierta la sección desde donde se entró (Cesiones de Cría está en dos)
    goto(b.dataset.nav).then(() => {
      const active = document.querySelector('.nav-item.active');
      if (active) active.scrollIntoView({ block: 'nearest' });
    });
  });
}

// ══ n13 -- ADENTRO DE SISTEMA AGRO ═══════════════════════════════════════
// Ganadería se ve dentro de Sistema Agro, que pone el menú y el encabezado.
const navClave_ = it => it.k + '|' + (it.set || []).join('|');
const navActivas_ = () => NAV.flatMap(navHojas_).filter(navActivo_).map(navClave_);
// Le dice a Sistema Agro qué pantalla se está viendo, para marcarla en el menú
function ganAvisar_() {
  // el título no se repite debajo del encabezado
  const h = document.querySelector('.topbar h1'), t = document.querySelector('#content .page-title');
  if (h && t && h.textContent.trim() === t.textContent.trim()) t.style.display = 'none';
  try { parent.ganEn(navActivas_()); } catch (e) {}
  campAvisar_();
}
// La pide el menú. Si ya se está viendo, no se toca: puede haber algo a medio cargar
window.ganIr = (k, set, otraVez) => {
  if (!otraVez && navActivas_().includes(navClave_({ k, set }))) return;
  if (set) { S[set[0]] = set[1]; if (set[0] === '_ciTipo') S._ciAbiertos = {}; }
  scrollTo(0, 0); return goto(k);
};

function buildShell() {
  return `
  <div class="app-shell">
    <div class="sidebar ${S.sidebarOpen ? 'open' : ''}">
      <div class="sidebar-brand">
        <div class="marca"><img src="https://agroganaderalosmedanos.github.io/isologo.png" alt=""><div><b>Sistema Agro</b><small>Ganadería · versión ${GAN_VERSION}</small></div></div>
        <a href="../" class="btn-inicio-sidebar">← Volver a Sistema Agro</a>
        <button class="btn-logout-sidebar" onclick="loginClear()">Cerrar sesión</button>
      </div>
      <nav class="sidebar-nav" aria-label="Ganadería">${navHtml_()}</nav>
      <div class="sidebar-footer">
        <span class="sync-dot ${S.syncStatus === 'busy' ? 'busy' : S.syncStatus === 'bad' ? 'bad' : 'ok'}" id="sync-dot"></span>
        ${S.syncStatus === 'bad' ? 'Sin conexión' : 'Conectado'}
      </div>
    </div>
    <div id="gan-fondo" onclick="S.sidebarOpen=false;render()"></div>
    <div class="main">
      <div class="topbar">
        <div style="display:flex;align-items:center;gap:10px">
          <button class="mobile-menu-btn" id="btn-menu" aria-label="Abrir el menú">☰</button>
          <div>
            ${S.page !== 'home' && pageTitle(S.page) ? `<h1>${pageTitle(S.page)}</h1>` : ''}
            ${S.page !== 'home' ? `<div class="topbar-sub">${pageSubtitle(S.page)}</div>` : ''}
          </div>
        </div>
        <label class="camp-cel">Campaña<select id="camp-cel" onchange="ganCampana(this.value)"></select></label>
      </div>
      <div class="content" id="content"${S.page === 'importar_fielddata' ? ' style="max-width:none"' : ''}>${buildPage(S.page)}</div>
    </div>
  </div>
  `;
}

function pageTitle(p) {
  const titles = {
    dashboard: 'Resultados Económicos Cría', dashboard_costos: 'Alimentación y Veterinaria', indices_reproduccion: 'Índices de Reproducción', costo_iatf: 'Costo IATF', estado_vientres: 'Estado de Vientres', precios_valorizacion: 'Precios para Valorización de Stock', servicios: 'Servicios', tactos: 'Tactos',
    abortos: 'Abortos', pariciones: 'Pariciones', mortandad: 'Mortandad',
    home: '', pastoreo: 'Pastoreo', rentabilidad: 'Rentabilidad', rent_terneros: 'Rentabilidad', recria_dashboard: 'Dashboard Recría', recria_dashboard_costos: 'Dashboard Recría', campanas: 'Campañas', cesiones_cria: 'Cesiones — Cría a Recría', cesiones_recria: 'Cesiones — Recría a Terminación', destetes: 'Destetes', movimientos: 'Movimientos de Hacienda', ventas: 'Ventas de Hacienda', stock_hacienda: 'Stock de Hacienda', compras_hacienda: 'Compras de Hacienda', insumos: 'Insumos', margenbruto: 'Margen Bruto Ganadero', config: 'Configuración', abm: 'ABM — Catálogos', precios_valorizacion: 'Hacienda — Precios del mes', cotizacion: 'Cotización U$S', sueldos: 'Sueldos', pesadas: 'Pesadas', engorde: 'Resultado Económico Terminación', engorde_costos: 'Resultado Económico Terminación', engorde_comparacion: 'Resultado Económico Terminación', engorde_proyeccion: 'Resultado Económico Terminación', engorde_cierre: 'Resultado Económico Terminación', engorde_historial: 'Resultado Económico Terminación', engorde_pesadas: 'Pesadas — Engorde', importar_fielddata: 'Importar Fielddata', importar_facturas: 'Importar facturas veterinaria', manga: 'Planilla de la balanza', cambio_caravana: 'Cambio de caravana', ...NV_PAG_, insumos_precios: 'Insumos — Precios del mes', superficie_actividad: 'Hectáreas por actividad y EV',
  };
  return titles[p] !== undefined ? titles[p] : ({ curva_nacimientos: 'Curva de Nacimientos', mortandad_analisis: 'Análisis de Mortandad', ia: 'Análisis IA' }[p] || p);
}
function pageSubtitle(p) {
  const subs = {
    dashboard: 'Ingresos, egresos y margen por campaña', precios_valorizacion: 'Un registro por mes — el sistema usa el más reciente al generar informes', indices_reproduccion: 'Índices de preñez, parición y destete por rodeo', costo_iatf: 'Lo que costó la IATF de la campaña: productos y honorarios marcados como IATF',
    estado_vientres: 'Preñadas, paridas, abortadas, muertas y pendientes de parir por rodeo',
    servicios: 'IATF y servicio con toros a campo',
    tactos: 'Resultado de tacto por rodeo',
    abortos: 'Registro de gestaciones interrumpidas',
    pariciones: 'Conteo de nacimientos por rodeo',
    mortandad: 'Mortandad de terneros entre nacimiento y destete',
    destetes: 'Terneros destetados, caravaneados al plantel',
    movimientos: 'Transferencias de animales entre rodeos y saldo inicial',
    ventas: 'Registro de ventas y baja de stock',
    insumos: 'Compras y consumos de alimentación y veterinaria',
    margenbruto: 'Resultado económico consolidado de las tres actividades',
    config: 'Datos: copia de la planilla y respaldo',
    importar_fielddata: 'Cruce de los exports de Fielddata contra el sistema — insumos (rollos, maíz, concentrado, sales, calostro, rumex) y hacienda',
    importar_facturas: 'Facturas PDF de veterinaria — medicamentos al stock con su precio y control de compras',
  };
  return subs[p] || '';
}

function buildPage(page) {
  if (S.loading) return '<div class="loader"><div class="spinner"></div>Cargando datos…</div>';
  switch (page) {
    case 'home':       return buildHome();
    case 'dashboard':
    case 'dashboard_costos': return buildDashboard();
    case 'servicios':  return buildServicios();
    case 'tactos':     return buildTactos();
    case 'abortos':    return buildAbortos();
    case 'pariciones': return buildPariciones();
    case 'curva_nacimientos': return buildCurvaNacimientos();
    case 'mortandad_analisis': return buildMortandadAnalisis();
    case 'mortandad':  return buildMortandad();
    case 'destetes':   return buildDestetes();
    case 'movimientos': return buildMovimientos();
    case 'ventas':      return buildVentas();
    case 'insumos':     return buildInsumos();
    case 'insumos_precios': return buildInsumosPrecios330_();
    case 'superficie_actividad': return buildSuperficie333_();
    case 'margenbruto': return buildMargenBruto();
    case 'recria_dashboard':
    case 'recria_dashboard_costos':  return buildRecriaDashboard();
    case 'cesiones_cria':     return buildCesionesCria();
    case 'cesiones_recria':   return buildCesionesRecria();
    case 'engorde':
    case 'engorde_costos':
    case 'engorde_comparacion':
    case 'engorde_proyeccion':
    case 'engorde_cierre':
    case 'engorde_historial': return buildEngorde();
    case 'engorde_pesadas':   return buildEngordePesadasPage();
    case 'engorde_alim':    return buildEngordeAlim();
    case 'sueldos':          return buildSueldos();
    case 'indices_reproduccion': return buildIndicesReproduccion();
    case 'costo_iatf': return buildCostoIatf();
    case 'estado_vientres': return buildEstadoVientres();
    case 'compras_hacienda':     return buildComprasHacienda();
    case 'precios_valorizacion':  return buildPreciosValPage();
    case 'ia':           return buildIA();
    case 'stock_hacienda': return buildStockHacienda();
    case 'pesadas':      return buildPesadas();
    case 'cotizacion':  return buildCotizacion();
    case 'config':     return buildConfig();
    case 'abm':
      if (S.abmTab === 'corrales' && !S.cache.config_corral) {
        loadEntity('config_corral', true).catch(()=>{ S.cache.config_corral = []; }).then(render);
      }
      return buildABM();
    case 'campanas':    return buildCampanas();
    case 'manga': return buildManga();
    case 'cambio_caravana': return buildCambioCaravana();
    case 'novedades': return buildNovedades(); // n14
    case 'hacienda_lotes': return buildHaciendaLotes();
    case 'calendario_vet': return buildCalendarioVet();
    case 'silo_picado': return buildSiloPicado();
    case 'lluvias': return buildLluvias();
    case 'pastoreo': return buildPastoreo(); // n19
    case 'rentabilidad': return buildRentabilidad(); // n29
    case 'rent_terneros': return buildRentTerneros();
    case 'notas_campo': return buildNotasCampo();
    case 'importar_fielddata': return buildImportarFielddata();
    case 'importar_facturas': return buildImportarFacturas();
    default: return '';
  }
}

function buildSetup() { return ''; }
function attachSetupEvents() {}

function attachShellEvents() {
  navEventos_();
  const menuBtn = document.getElementById('btn-menu');
  if (menuBtn) menuBtn.onclick = () => { S.sidebarOpen = !S.sidebarOpen; render(); };
  attachPageEvents(S.page);
  try { ganCelular_(); } catch (e) {}
}

function attachPageEvents(page) {
  const fns = {
    dashboard: attachDashboardEvents, dashboard_costos: attachDashboardEvents, servicios: attachServiciosEvents, tactos: attachTactosEvents,
    abortos: attachAbortosEvents, pariciones: attachParicionesEvents, mortandad: attachMortandadEvents,
    manga: attachMangaEvents, cambio_caravana: attachCambioCaravana, novedades: attachNovedades, hacienda_lotes: attachHaciendaLotes, calendario_vet: attachCalendarioVet, lluvias: attachLluvias, pastoreo: attachPastoreo, rentabilidad: attachRentabilidad, rent_terneros: attachRentabilidad, notas_campo: attachNotasCampo, insumos_precios: attachPreciosCuadro_, destetes: attachDestetesEvents, movimientos: attachMovimientosEvents, ventas: attachVentasEvents, insumos: attachInsumosEvents, recria_dashboard: attachRecriaDashboardEvents, recria_dashboard_costos: attachRecriaDashboardEvents, cesiones_cria: attachCesionesCriaEvents, cesiones_recria: attachCesionesRecriaEvents, engorde: attachEngordeEvents, engorde_pesadas: attachEngordePesadasEvents, engorde_costos: attachEngordeEvents, engorde_comparacion: attachEngordeEvents, engorde_proyeccion: attachEngordeEvents, engorde_cierre: attachEngordeEvents, engorde_historial: attachEngordeEvents, margenbruto: attachMargenBrutoEvents, ia: attachIAEvents, stock_hacienda: attachStockHaciendaEvents, pesadas: attachPesadasEvents, cotizacion: attachCotizacionEvents, config: attachConfigEvents, abm: attachABMEvents, campanas: attachCampanasEvents, sueldos: attachSueldosEvents, indices_reproduccion: attachIndicesReproduccionEvents, costo_iatf: attachCostoIatfEvents, compras_hacienda: attachComprasHaciendaEvents, precios_valorizacion: attachPreciosValEvents, importar_fielddata: attachImportarFielddataEvents, importar_facturas: attachImportarFacturasEvents,
  };
  if (fns[page]) fns[page]();
}
