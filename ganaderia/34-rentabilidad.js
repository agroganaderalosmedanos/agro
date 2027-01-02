// ══ n29 -- RENTABILIDAD (Crist, 02/01/2027) ════════════════════════════════
// Dos pantallas: cuánto rinde la ganadería sobre el valor de la hacienda, y si conviene
// vender el ternero, recriarlo o terminarlo. Cada una con sus números y su análisis.
// El resultado sale de calcMargen…Campana_: son los mismos números del Margen Bruto.
// La tabla (alquiler y estructura por campaña, y la foto al cerrarla) la crea el Paso 53.
const REN_ACT_ = [['cria', 'Cría'], ['recria', 'Recría'], ['terminacion', 'Terminación']];
const REN_BASE_ = { alquiler_qq: 10, soja_usd: 310, estructura_usd: 0 }; // los de «Producir o alquilar»
const REN_TERN_ = { k0: 200, k2: 550, co: 2, cn: 0 }; // Crist, 02/01/2027: se vende con 200 kg, 2% de comisión y sin flete; a Azul el novillo no tiene gastos
const renN_ = (x, d) => Math.abs(Number(x) || 0).toLocaleString('es-AR', { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 });
const renS_ = (x, t) => (x < 0 ? '−' : '') + t, renPc_ = (x, d = 1) => renS_(x, renN_(x * 100, d) + '%'), renSum_ = (a, f) => a.reduce((s, x) => s + (Number(f(x)) || 0), 0);
const renMo_ = (x, u) => renS_(x, u ? 'u$s\u00a0' + renN_(x) : '$\u00a0' + renN_(x / 1e6) + ' millones'), renP_ = x => renS_(x, '$\u00a0' + renN_(Math.round(x / 1000) * 1000));
const renCamp_ = id => (S.cache.campanas || []).find(c => String(c.campana_id) === String(id));
const renFila_ = id => (S.cache.rentabilidad || []).find(r => String(r.campana_id) === String(id));
const renDia_ = f => Math.round(Date.parse(String(f).slice(0, 10) + 'T00:00:00Z') / 864e5), renFe_ = d => new Date(d * 864e5).toISOString().slice(0, 10);
const renTc_ = f => Number((tipoCambioVigente_(f) || {}).valor) || 0, renPaso_ = () => GAN.tiene('rentabilidad');

async function renCargar_() {
  if (S._precarga) { try { await S._precarga; } catch (e) {} }
  const falta = ['campanas', 'ventas', 'egresos_recria', 'consumos_insumos', 'compras_insumos', 'movimientos', 'sueldos', 'mortandad', 'pesadas', 'compras_hacienda', 'productos',
    'superficie_actividad', 'cierres_campana', 'pariciones', 'destetes', 'precios_internos'].filter(e => !S.cache[e]);
  await Promise.all(falta.map(e => loadEntity(e).catch(() => { S.cache[e] = S.cache[e] || []; })));
  await loadEntity('rentabilidad', true).catch(() => { S.cache.rentabilidad = []; });
  if (S.corralesTipoCambio === undefined) await loadCorralesStock().catch(() => {});
  S._ren = {}; S._renT = null;
}
// Cabezas por día de un grupo de rodeos, entre dos fechas
function renDias_(rodeos, desde, hasta) {
  let n = 0; const ids = rodeos.map(r => String(r.rodeo_id));
  for (let d = renDia_(desde); d < renDia_(hasta); d++) { const st = stockPorRodeoACorte_(renFe_(d)); ids.forEach(i => { n += Math.max(0, st[i] || 0); }); }
  return n;
}
// La cuenta de una campaña, sin alquiler ni estructura. Es lo que se guarda al cerrarla.
function renCalc_(id) {
  S._ren = S._ren || {}; if (S._ren[id]) return S._ren[id];
  const c = renCamp_(id); if (!c) return { no: 'No hay campañas cargadas.' };
  const ini = String(c.fecha_inicio).slice(0, 10), fin = String(c.fecha_fin).slice(0, 10), corte = today() < fin ? today() : fin;
  if (ini > today()) return { no: `La campaña ${mgEsc_(c.nombre)} todavía no empezó.` };
  if (!campanaAnteriorA_(id)) return { no: `De la campaña ${mgEsc_(c.nombre)} no se puede sacar la rentabilidad: el sistema no tiene la hacienda del principio ni los gastos de todo el año.` };
  const R = { cria: calcMargenCriaCampana_(id, corte), recria: calcMargenRecriaCampana_(id, corte), terminacion: calcMargenTerminacionCampana_(id, corte) };
  // hacienda promedio: el inicio, el cierre de cada mes y el corte
  const fechas = [renFe_(renDia_(ini) - 1)];
  for (let y = +ini.slice(0, 4), m = +ini.slice(5, 7); ; m === 12 ? (y++, m = 1) : m++) { const f = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10); if (f >= corte) break; fechas.push(f); }
  fechas.push(corte);
  const A = {};
  REN_ACT_.forEach(([a]) => {
    const r = R[a], rs = rodeosActCierre313_(a); let kp = 0, ku = 0;
    fechas.forEach(f => {
      const st = stockPorRodeoACorte_(f);
      rs.forEach(x => {
        const n = Math.max(0, st[String(x.rodeo_id)] || 0); if (!n) return;
        kp += f === corte ? valorizarRodeoAFecha_(x, n, f) : valorizarRodeoAFecha_(x, n, f, corte, true); // todo al precio del corte
        ku += convertirAMoneda_(valorizarRodeoAFecha_(x, n, f), f, 'USD');                                // cada fecha, a su precio y su dólar
      });
    });
    A[a] = { ha: haActividad333_(id, a).ha, k: kp / fechas.length, ku: ku / fechas.length, g: r.margen - (r.ten || 0), gu: r.margenUSD, util: r.margen, cab0: r.eiCab, cab1: r.efCab };
  });
  const caja = renSum_(Object.values(R), r => (r.ingVentas || 0) - (r.compras || 0) - (r.egCompraExt || 0) - (r.egCompras || 0) - (r.egAlim || 0) - (r.egVet || 0) - (r.egOtros || 0) - (r.egSueldos || 0) - (r.egHonVet || 0));
  // la parte de los sueldos que va a Estructura no está en ningún margen
  const sEst = renSum_((S.cache.sueldos || []).filter(s => String(s.periodo).slice(0, 7) >= ini.slice(0, 7) && String(s.periodo).slice(0, 7) <= corte.slice(0, 7)), s => convertirAMoneda_((Number(s.monto) || 0) * (Number(s.dist_estructura) || 0) / 100, String(s.periodo).slice(0, 7) + '-01', 'USD'));
  return S._ren[id] = { ini, fin, corte, dias: renDia_(corte) - renDia_(ini) + 1, tc: renTc_(corte), A, caja, sEst, _R: R };
}
// La foto guardada, si la campaña está cerrada; si no, la cuenta de hoy
function renDatos_(id) {
  const f = renFila_(id);
  if (f && f.datos && campanaCerrada_(id)) { try { return Object.assign(JSON.parse(f.datos), { foto: f.fijada_el }); } catch (e) {} }
  return renCalc_(id);
}
function renResultado_(D, v, acts, conAl, u) {
  const al$ = conAl ? v.alquiler_qq / 10 * v.soja_usd * renSum_(acts, a => D.A[a].ha) * D.dias / 365 : 0, K = a => u ? D.A[a].ku : D.A[a].k;
  const k = renSum_(acts, K), kt = renSum_(REN_ACT_, x => K(x[0])), g = renSum_(acts, a => u ? D.A[a].gu : D.A[a].g), es$ = v.estructura_usd * D.dias / 365 * (kt ? k / kt : 0), m = u ? 1 : D.tc;
  const al = al$ * m, es = es$ * m; return { k, g, al, es, r: g - al - es, p: k ? (g - al - es) / k : 0 };
}
function renValores_(id) {
  const f = renFila_(id), e = (S._renE || {})[id] || {}, o = {};
  // si la campaña no tiene los suyos, propone los de la última que los tenga
  const ant = f ? null : (S.cache.rentabilidad || []).slice().sort((a, b) => String((renCamp_(b.campana_id) || {}).fecha_inicio).localeCompare(String((renCamp_(a.campana_id) || {}).fecha_inicio)))[0];
  Object.keys(REN_BASE_).forEach(k => { const s = f || ant; o[k] = e[k] !== undefined ? e[k] : s && s[k] !== null && s[k] !== '' && !(ant && k === 'estructura_usd') ? Number(s[k]) : REN_BASE_[k]; });
  return o;
}
const renFila3_ = (t, sub, x, mx, der, cls) => `<div class="ren-r"><span>${t}${sub ? `<small>${sub}</small>` : ''}</span><div><i class="${cls || ''}" style="width:${mx > 0 ? Math.max(0, Math.min(100, Math.abs(x) / mx * 100)) : 0}%"></i></div><span>${der}</span></div>`;
const renMeses_ = d => { const m = Math.round(d / 30.4); return d < 15 ? renN_(d) + ' días' : m === 1 ? '1 mes' : renN_(m) + ' meses'; };
const renLista_ = a => a.filter(Boolean).join(', ').replace(/, ([^,]*)$/, ' y $1');

function renResumen_(id, D) {
  const u = S._renU === 'u', al = !!S._renAl, v = renValores_(id), T = REN_ACT_.map(x => x[0]), t = renResultado_(D, v, T, al, u), me = renMeses_(D.dias), G = REN_ACT_.map(([a, n]) => ({ n, g: renResultado_(D, v, [a], false, u).g })), M = Math.max(...G.map(x => Math.abs(x.g)), t.al, t.es), sb = t.g / (t.k || 1);
  const fa = renLista_([t.al ? '' : 'el alquiler de la tierra', t.es ? '' : 'la estructura', 'los impuestos']), ha = renSum_(T, a => D.A[a].ha);
  const A = REN_ACT_.map(([a, n]) => ({ a, n, c: renResultado_(D, v, [a], al, u), ha: D.A[a].ha })).filter(x => x.c.k > 0).sort((a, b) => b.c.p - a.c.p), mx = Math.max(...A.map(x => Math.abs(x.c.p)), 0), cr = A.find(x => x.a === 'cria'), z = A[0], l = A[A.length - 1];
  const util = renSum_(T, a => D.A[a].util), c1 = renResultado_(D, v, T, true, u), q = util > 0 ? D.caja / util : 0, n0 = renSum_(T, a => D.A[a].cab0), n1 = renSum_(T, a => D.A[a].cab1), resta = renDia_(D.fin) - renDia_(D.corte), neg = x => x < 0 ? ' class="ren-neg"' : '';
  const B = (x, c) => `<b${c || neg(x)}>${renMo_(x, u)}</b>`, ana = [
    t.p > 0 ? `<b>La ganadería ${t.p < .02 ? 'casi no deja' : 'deja'} ganancia:</b> por cada $ 100 de hacienda quedaron $\u00a0${renN_(t.p * 100)} en ${me}${u ? ', medidos en dólares' : ', sin contar la suba de precios'}.` : `<b>Con estos descuentos la ganadería pierde:</b> ${renPc_(t.p)} en ${me}.`,
    cr ? `<b>Cría tiene ${renN_(cr.c.k / t.k * 100)}% de la plata puesta en hacienda</b>${t.r > 0 && cr.c.r > 0 ? ` y aporta ${renN_(cr.c.r / t.r * 100)}% de lo que queda` : ''}. Son sobre todo las vacas madres, que no se venden cada año, y por eso marcan el resultado del conjunto.` : '',
    z && l && z !== l ? `<b>${z.n} es la que más rinde, ${renPc_(z.c.p)}, y ${l.n} la que menos, ${renPc_(l.c.p)}.</b> Esta diferencia depende del precio de las cesiones: si Recría recibe los terneros más baratos, ella gana más y Cría menos, y el total no cambia.` : '',
    q > 0 && q < 1 ? `<b>Solo ${renN_(q * 100)}% de la utilidad entró en plata.</b> El resto está en más cabezas, más kilos y mejor precio: se cobra cuando se vende, y al precio de ese momento.` : D.caja < 0 ? '<b>Todavía no entró plata:</b> se gastó más de lo que se vendió. La utilidad está en la hacienda.' : '',
    c1.al ? `<b>${al ? 'El alquiler pesa' : 'El alquiler cambiaría el resultado'}:</b> ${al ? 'resta' : 'restaría'} ${renN_(c1.al / c1.k * 100, 1)} puntos, con ${renN_(v.alquiler_qq, v.alquiler_qq % 1 ? 1 : 0)} quintales por ha.` : '',
    `<b>${resta > 15 ? 'Todavía no es un año completo.' : 'Para tener en cuenta:'}</b> ${resta > 15 ? `${resta > 45 ? 'Faltan' : 'Falta'} ${renMeses_(resta)} de campaña. ` : ''}No están contados ${fa}.`].filter(Boolean);
  const pl = util > 0 && q > 0 && q < 1;
  return `<div class="panel"><div class="ren-big${t.p < 0 ? ' ren-neg' : ''}">${renPc_(t.p)}</div><p>en ${me}, sobre la hacienda${t.al || t.es ? `. Antes de descontar ${renLista_([t.al ? 'el alquiler' : '', t.es ? 'la estructura' : ''])}, ${renPc_(sb)}` : ''}.</p>
    <p class="ren-s">De dónde sale${u ? ', con el cambio de precios' : ', sin la suba de precios'}:</p>${G.map(x => renFila3_(x.n, '', x.g, M, B(x.g), x.g < 0 ? 'x' : '')).join('')}${t.al || t.es ? `<div class="ren-r"><span>Ganancia de las tres</span><span></span><span>${B(t.g)}</span></div>` : ''}${t.al ? renFila3_(`Alquiler de ${renN_(ha)} ha`, me, t.al, M, `<b>−${renMo_(t.al, u)}</b>`, 'x') : ''}${t.es ? renFila3_('Estructura y administración', me, t.es, M, `<b>−${renMo_(t.es, u)}</b>`, 'x') : ''}
    <div class="ren-r"><span>${t.al || t.es ? 'Queda' : 'Ganancia de las tres'}</span><span class="ren-s">sobre ${renMo_(t.k, u)} de hacienda promedio</span><span>${B(t.r)}</span></div></div>
  <div class="panel ren-an"><div class="panel-title">Análisis</div>${ana.map(x => `<p>${x}</p>`).join('')}</div>
  <div class="panel"><div class="panel-title">Por actividad</div><p class="ren-s">Cada una con su propia hacienda. La que pasa de una a otra se cuenta al valor de la cesión.</p>${A.map(x => renFila3_(x.n, x.ha ? renN_(x.ha) + ' ha' : 'sin hectáreas cargadas', x.c.p, mx, `<b${neg(x.c.p)}>${renPc_(x.c.p)}</b><small>${renMo_(x.c.r, u)} sobre ${renMo_(x.c.k, u)}</small>`, x.c.p < 0 ? 'x' : '')).join('')}</div>
  <div class="panel"><div class="panel-title">Dónde quedó la ganancia</div><p>${util >= 0 ? 'De la utilidad' : 'Pérdida'} de las tres actividades, contando la suba de precios: <b>${renMo_(util)}</b>.</p>
    ${pl ? `<div class="ren-op" role="img" aria-label="En plata ${renPc_(q)}, en hacienda ${renPc_(1 - q)}"><i style="width:${q * 100}%;background:var(--ti)"></i><i style="width:${(1 - q) * 100}%;background:var(--ren)"></i></div>` : ''}
    <p><i class="ren-pt" style="background:var(--ti)"></i>En plata, lo vendido menos lo gastado: ${renMo_(D.caja)}${pl ? ` (${renPc_(q)})` : ''}</p><p><i class="ren-pt" style="background:var(--ren)"></i>En hacienda, más cabezas, kilos y precio: ${renMo_(util - D.caja)}${pl ? ` (${renPc_(1 - q)})` : ''}</p><p class="ren-s">Empezó con ${renN_(n0)} cabezas y ${D.fin <= D.corte ? 'terminó con' : 'hoy hay'} ${renN_(n1)}.</p></div>
  ${renAnios_(al, u)}`;
}
function renAnios_(al, u) {
  const F = (S.cache.campanas || []).slice().sort((a, b) => String(a.fecha_inicio).localeCompare(String(b.fecha_inicio))).map(c => ({ c, D: renDatos_(c.campana_id) })), T = REN_ACT_.map(x => x[0]);
  const X = F.map(({ c, D }) => D.no ? { c, no: 1 } : { c, D, t: renResultado_(D, renValores_(c.campana_id), T, al, u) }), ce = X.filter(x => !x.no && campanaCerrada_(x.c.campana_id));
  const nota = x => x.c.fecha_inicio > today() ? 'Todavía no empezó' : 'Sin datos de todo el año';
  return `<div class="panel"><div class="panel-title">Año por año</div><p class="ren-s">Cada campaña guarda su alquiler y su estructura. Al cerrarla queda fija.</p><div class="tw"><table class="dt"><thead><tr><th>Campaña</th><th class="tr">Ganancia</th><th class="tr">Hacienda promedio</th><th class="tr">Rentabilidad</th></tr></thead><tbody>${X.map(x => `<tr><td>${mgEsc_(x.c.nombre)}${x.no ? '' : campanaCerrada_(x.c.campana_id) ? ', cerrada' : `, van ${renMeses_(x.D.dias)}`}</td>${x.no ? `<td colspan="3" class="tr ren-s">${nota(x)}</td>` : `<td class="tr">${renMo_(x.t.r, u)}</td><td class="tr">${renMo_(x.t.k, u)}</td><td class="tr"><b>${renPc_(x.t.p)}</b></td>`}</tr>`).join('')}${ce.length > 1 ? `<tr><td><b>Promedio de las cerradas</b></td><td></td><td></td><td class="tr"><b>${renPc_(renSum_(ce, x => x.t.p) / ce.length)}</b></td></tr>` : ''}</tbody></table></div></div>`;
}
function renEntradas_(id) { // alquiler, igual en las dos pantallas
  const v = renValores_(id), c = (k, t, st) => `<div class="fg"><label for="ren-${k}">${t}</label><input type="number" id="ren-${k}" data-ren="${k}" min="0" step="${st}" value="${v[k]}"></div>`;
  return { ck: `<label class="ren-ck"><input type="checkbox" id="ren-al"${S._renAl ? ' checked' : ''}> Descontar el alquiler de la tierra</label>`, al: S._renAl ? c('alquiler_qq', 'Quintales de soja por ha, por año', .5) + c('soja_usd', 'Soja, u$s por tonelada', 5) : '', es: c('estructura_usd', 'Estructura y administración por año, en u$s', 1000) };
}
function renBarra_(id, est, antes) {
  const e = renEntradas_(id), D = renDatos_(id), cer = !!D.foto, hay = Object.keys((S._renE || {})[id] || {}).length;
  return `<div class="panel">${e.ck}<div class="fgrid">${antes || ''}${e.al}${est ? e.es : ''}</div>${est && D.sEst > 1 ? `<p class="ren-s">De los sueldos cargados, u$s\u00a0${renN_(D.sEst)} de lo que va de la campaña están repartidos a Estructura y no figuran en los márgenes. Si corresponde, sumalos ahí, llevados al año.</p>` : ''}
    ${est || S._renAl ? `<button type="button" class="btn btn-primary btn-sm" id="ren-g"${hay ? '' : ' hidden'}>Guardar para esta campaña</button>` : ''}${cer ? `<p class="ren-s">Campaña cerrada: la hacienda y la ganancia quedaron fijas el ${fd(String(D.foto).slice(0, 10))}.</p>` : ''}${renPaso_() ? '' : '<p class="ren-s">Para guardar el alquiler y la estructura, primero hay que correr el Paso 53 en Supabase. Mientras tanto se puede probar.</p>'}</div>`;
}
function buildRentabilidad() {
  const id = campGlobal_(), D = renDatos_(id), c = renCamp_(id), T = '<div class="page-header"><div class="page-title">Cuánto rinde la ganadería</div></div>';
  if (D.no) return `<div class="ren">${T}<div class="panel"><p>${D.no}</p></div>${renAnios_(!!S._renAl, S._renU === 'u')}</div>`;
  const med = `<div class="fg"><label for="ren-u">Cómo medirlo</label><select id="ren-u"><option value="p">En pesos, sin la suba de precios</option><option value="u"${S._renU === 'u' ? ' selected' : ''}>En dólares, con el cambio de precios</option></select></div>`;
  return `<div class="ren">${T}<p class="ren-s">Lo que ganaron Cría, Recría y Terminación juntas, sobre el valor promedio de toda la hacienda, con las vacas madres adentro. Campaña ${mgEsc_(c.nombre)}, del ${fd(D.ini)} al ${fd(D.corte)}.</p>${renBarra_(id, true, med)}<div id="ren-x" aria-live="polite">${renResumen_(id, D)}</div></div>`;
}

// ── ¿VENDER LOS TERNEROS O TERMINARLOS? ────────────────────────────────────
// Los datos salen de la campaña elegida; si recién empieza, de la anterior (con pocos meses, el costo por día no sirve)
function renTernBase_() {
  if (S._renT) return S._renT;
  let id = campGlobal_(), D = renCalc_(id); const an = D.no || D.dias < 120 ? campanaAnteriorA_(id) : null;
  if (an) { const d = renCalc_(an.campana_id); if (!d.no) { id = String(an.campana_id); D = d; } }
  if (D.no) return S._renT = { no: D.no };
  const hoy = today(), p = preciosValGet_(hoy), rs = (S.catalogs && S.catalogs.rodeos) || [], esR = r => normAct_(r.actividad) === 'recria', movs = S.cache.movimientos || [], pes = S.cache.pesadas || [], ven = S.cache.ventas || [], R = D._R, hasta = renFe_(renDia_(D.corte) + 1);
  const ult = (rid, f) => ultimaPesadaACorte_(rid, f) || pesoIngresoRodeoAFecha_(rid, f).peso || 0;
  // Recría: de la entrada a la última pesada de verdad, en los rodeos de novillitos
  const G = rs.filter(r => esR(r) && /^novillito/i.test(r.categoria || '')).map(r => {
    const i = pesoIngresoRodeoAFecha_(r.rodeo_id, hoy), u = pes.filter(x => String(x.rodeo_id) === String(r.rodeo_id) && !/estimad/i.test(x.observacion || '') && i.fecha && String(x.fecha) > i.fecha).sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)))[0];
    const d = u ? renDia_(u.fecha) - renDia_(i.fecha) : 0; return d >= 60 && Number(u.peso_prom_kg) > i.peso ? { n: r.nombre, a: i.peso, f: i.fecha, b: Number(u.peso_prom_kg), h: u.fecha, g: (Number(u.peso_prom_kg) - i.peso) / d } : null;
  }).filter(Boolean).sort((a, b) => b.h.localeCompare(a.h))[0];
  // Corral: los cuatro últimos que ya vendieron, toda su vida
  const cor = soloCorrales_(rodeosEngordeValidos_()).map(r => {
    const rid = String(r.rodeo_id), en = movs.filter(m => String(m.rodeo_destino_id) === rid && String(m.fecha) <= hoy), sa = movs.filter(m => String(m.rodeo_origen_id) === rid && m.tipo !== 'Saldo inicial' && String(m.fecha) <= hoy), ve = ven.filter(v => String(v.rodeo_id) === rid && String(v.fecha_salida) <= hoy);
    if (!en.length || renSum_(ve, v => v.cant_animales) < 20) return null;
    const ini = en.map(m => String(m.fecha)).sort()[0], kg = m => (Number(m.cantidad) || 0) * (Number(m.peso_prom_kg) || ult(rid, m.fecha)), st = Math.max(0, stockPorRodeoACorte_(hoy)[rid] || 0);
    const afuera = en.filter(m => { const o = rs.find(x => String(x.rodeo_id) === String(m.rodeo_origen_id)); return !o || !/^(engorde|terminacion)$/.test(normAct_(o.actividad)); });
    const pc = {}; (S.cache.consumos_insumos || []).filter(c => String(c.rodeo_id) === rid && String(c.fecha) <= hoy).forEach(c => { pc[c.producto_id] = (pc[c.producto_id] || 0) + (Number(c.cantidad) || 0); });
    return { r, ini, pc, dias: renDias_([r], ini, renFe_(renDia_(hoy) + 1)), ne: renSum_(afuera, m => m.cantidad), ke: renSum_(afuera, kg), ent: renSum_(en, kg), sal: renSum_(sa, kg) + renSum_(ve, v => Number(v.peso_campo_kg) || Number(v.kg_liquidados)) + st * ult(rid, hoy) };
  }).filter(Boolean).sort((a, b) => b.ini.localeCompare(a.ini)).slice(0, 4);
  const dc = renSum_(cor, x => x.dias), cons = {}; cor.forEach(x => Object.entries(x.pc).forEach(([k, v]) => { cons[k] = (cons[k] || 0) + v; }));
  const prod = k => (S.cache.productos || []).find(x => String(x.producto_id) === k) || {}, cat = k => String(prod(k).categoria || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(), mz = Object.keys(cons).filter(k => /^ma[ií]z/i.test(prod(k).nombre || '')), pv = k => Number(egPrecioVigenteProducto_(k, hoy)) || 0;
  const mk = renSum_(mz, k => cons[k]), ot = Object.keys(cons).filter(k => !mz.includes(k) && !/veterin|sanid/.test(cat(k)));
  const dR = renDias_(rs.filter(esR), D.ini, hasta), dT = renDias_(rodeosActCierre313_('terminacion'), D.ini, hasta), pd = (x, d) => d ? x / d : 0;
  // merma: lo que pesó en el campo contra lo liquidado, en las ventas que tienen las dos pesadas
  const me = ven.filter(v => { const a = Number(v.peso_campo_kg), b = Number(v.kg_liquidados), r = rs.find(x => String(x.rodeo_id) === String(v.rodeo_id)) || {}; return /^(engorde|terminacion)$/.test(normAct_(r.actividad)) && Number(v.cant_animales) >= 10 && a && b && a !== b && b / a > .85 && b < a && campanaEfectiva_(v.fecha_salida, v.campana_id) === id; });
  const st = stockPorRodeoACorte_(hoy), ca = Math.round(renSum_(rs.filter(r => normAct_(r.actividad) === 'cria' && /^terner/i.test(r.categoria || '')), r => Math.max(0, st[String(r.rodeo_id)] || 0)) / 2);
  const ne = renSum_(cor, x => x.ne), k1 = ne ? Math.round(renSum_(cor, x => x.ke) / ne) : 336, red = (x, d) => Math.round(x * 10 ** d) / 10 ** d;
  const v = { k0: REN_TERN_.k0, p0: precioKgCat_(p, 'ternero', REN_TERN_.k0), k1, p1: precioKgCat_(p, 'novillito', k1), k2: REN_TERN_.k2, p2: precioKgCat_(p, 'novillo', REN_TERN_.k2), gr: G ? red(G.g, 2) : 0, gc: red(pd(renSum_(cor, x => x.sal - x.ent), dc), 2),
    mz: mz.length ? pv(mz.sort((a, b) => cons[b] - cons[a])[0]) : 0, mk: red(pd(mk, dc), 1), ot: Math.round(pd(renSum_(ot, k => cons[k] * pv(k)), dc)), sc: Math.round(pd(R.terminacion.egSueldos, dT)), cr: Math.round(pd(R.recria.egAlim, dR)), sr: Math.round(pd(R.recria.egSueldos, dR)),
    vr: Math.round(pd((R.recria.egVet || 0) + (R.recria.egHonVet || 0), dR)), vc: Math.round(pd((R.terminacion.egVet || 0) + (R.terminacion.egHonVet || 0), dT)), co: REN_TERN_.co, cn: REN_TERN_.cn, me: me.length ? red((1 - renSum_(me, x => x.kg_liquidados) / renSum_(me, x => x.peso_campo_kg)) * 100, 1) : 4, ca };
  const falta = [!v.gr && 'una pesada de los novillitos', !v.gc && 'un corral con ventas', !v.p0 && 'el precio del ternero', !v.p1 && 'el precio del novillito', !v.p2 && 'el precio del novillo'].filter(Boolean);
  return S._renT = { id, D, v, falta, G, cor, mes: p._fecha, hR: D.A.recria.ha, hT: D.A.terminacion.ha, dR: pd(dR, D.dias), dT: pd(dT, D.dias), nMe: me.length, tc: renTc_(hoy) };
}
const REN_CAMPOS_ = [['k0', 'Peso de venta del ternero, kg', 1], ['p0', 'Precio del ternero, $/kg', 10], ['k1', 'Peso al entrar al corral, kg', 1], ['p1', 'Precio del novillito, $/kg', 10], ['k2', 'Peso de venta del novillo, kg', 5], ['p2', 'Precio del novillo, $/kg', 10], ['gr', 'Aumento en Recría, kg por día', .01], ['gc', 'Aumento en el corral, kg por día', .01], ['mz', 'Maíz, $/kg', 5], ['mk', 'Maíz por cabeza y día, kg', .1], ['ot', 'Otra comida del corral, $ por día', 10], ['sc', 'Sueldos del corral, $ por día', 10], ['cr', 'Comida en Recría, $ por día', 10], ['sr', 'Sueldos en Recría, $ por día', 5], ['vr', 'Veterinaria en Recría, $ por día', 5], ['vc', 'Veterinaria en el corral, $ por día', 5], ['co', 'Comisión de ternero y novillito, %', .5], ['cn', 'Comisión del novillo, %', .5], ['me', 'Merma de novillito y novillo, %', .1], ['ca', 'Terneros machos', 5]];
const renTv_ = B => Object.assign({}, B.v, S._renTE || {});
function renTernCta_(B, al, o) {
  const g = Object.assign(renTv_(B), o || {}), v = renValores_(campGlobal_()), ren = v.alquiler_qq / 10 * v.soja_usd * B.tc / 365, AR = al && B.dR ? ren * B.hR / B.dR : 0, AT = al && B.dT ? ren * B.hT / B.dT : 0;
  const me = 1 - g.me / 100, V = [g.k0 * g.p0 * (1 - g.co / 100), g.k1 * g.p1 * (1 - g.co / 100) * me, g.k2 * g.p2 * (1 - g.cn / 100) * me], kr = Math.max(0, g.k1 - g.k0), kc = Math.max(0, g.k2 - g.k1), dr = kr / (g.gr || .01), dc = kc / (g.gc || .01);
  const cr = [['Comida', dr * g.cr], ['Sueldos', dr * g.sr], ['Veterinaria', dr * g.vr]].concat(al ? [['Alquiler', dr * AR]] : []), cc = [['Maíz', dc * g.mk * g.mz], ['Otra comida', dc * g.ot], ['Sueldos', dc * g.sc], ['Veterinaria', dc * g.vc]].concat(al ? [['Alquiler', dc * AT]] : []), R = renSum_(cr, x => x[1]), K = renSum_(cc, x => x[1]);
  return { g, V, cr, cc, R, K, dr, dc, kr, kc, al: dr * AR + dc * AT, N: [V[0], V[1] - R, V[2] - R - K] };
}
function renTernRes_(B) {
  const al = !!S._renAl, C = o => renTernCta_(B, al, o), t = C(), N = t.N, g = t.g, mx = Math.max(...N), w = N.indexOf(mx), nm = ['Vender el ternero', 'Vender recriado', 'Terminar en el corral'], di = [0, t.dr, t.dr + t.dc];
  // el valor de un dato con el que fn da cero: las cuentas son lineales en cada precio
  const eq = (i, fn) => { const a = fn(C({ [i]: 0 })), b = fn(C({ [i]: 1000 })); return a === b ? NaN : -a * 1000 / (b - a); }, D = x => x.N[2] - x.N[0], K = x => x.N[2] - x.N[1], an = i => (N[i] - N[0]) / (N[0] + (i > 1 ? t.R + t.K : t.R) / 2) / (di[i] / 365);
  const rR = N[1] - N[0], rC = N[2] - N[1], mz = eq('mz', K), nv = eq('p2', K), tn = eq('p0', D), A = [], po = (x, y) => renN_((x / y - 1) * 100) + '%';
  A.push(w ? `<b>${nm[w]} es lo que más deja:</b> ${renP_(mx - N[0])} por ternero sobre venderlo con ${renN_(g.k0)} kg, ${renN_((mx / N[0] - 1) * 100)}% más. Hay que esperar ${renMeses_(di[w])} y poner ${renP_(w > 1 ? t.R + t.K : t.R)} de gastos por cabeza, además de no cobrar el ternero.` : `<b>Con estos números conviene vender el ternero.</b> Recriarlo cambia ${renP_(rR)} por cabeza, y llevarlo hasta el final, ${renP_(N[2] - N[0])}.`);
  A.push(rR > 0 && rC > 0 ? `<b>La Recría aporta ${renN_(rR / (rR + rC) * 100)}% de esa mejora.</b> Cada kilo cuesta $\u00a0${renN_(t.R / (t.kr || 1))} en Recría y $\u00a0${renN_(t.K / (t.kc || 1))} en el corral. Por año, la plata puesta rinde ${renPc_(rR / (N[0] + t.R / 2) / (t.dr / 365), 0)} en Recría y ${renPc_(rC / (t.V[1] + t.K / 2) / (t.dc / 365), 0)} en el corral, sin contar la suba de precios.` : `<b>La Recría ${rR > 0 ? 'suma' : 'resta'} ${renP_(Math.abs(rR))} y el corral ${rC > 0 ? 'suma' : 'resta'} ${renP_(Math.abs(rC))} por cabeza.</b>${w === 1 ? ' Conviene recriar y vender antes del corral.' : ''}`);
  if (rC > 0 && mz > 0) A.push(`<b>Hasta dónde aguanta el corral:</b> deja de convenir si el maíz sube ${po(mz, g.mz)} (a $\u00a0${renN_(mz)}) o si el novillo baja ${renN_((1 - nv / g.p2) * 100)}% (a $\u00a0${renN_(nv)}), con el novillito al mismo precio.`);
  if (g.gc > 0) { const b = C({ gc: g.gc + .2 }); A.push(`<b>El aumento diario del corral pesa mucho.</b> Con 0,2 kg más por día y la misma comida, quedan ${renP_(b.N[2] - N[2])} más por cabeza y salen ${renN_(t.dc - b.dc)} días antes.`); }
  if (w && tn > g.p0) A.push(`<b>Cuándo vender el ternero:</b> si te pagan más de $\u00a0${renN_(tn)} por kg, ${po(tn, g.p0)} arriba del precio de hoy, con el novillo sin cambios.`);
  A.push(al ? `<b>Con el alquiler descontado.</b> Le resta ${renP_(t.al)} a cada novillo terminado.` : `<b>Falta mirar la tierra.</b> La Recría usa ${renN_(B.hR)} ha. Tildá el alquiler para ver cuánto queda si ese campo se pudiera alquilar.`);
  const et = (h, k, d, v, c, T) => `<div><h3>${h}</h3><dl><dt>Kilos que gana</dt><dd>${renN_(k)} kg en ${renN_(d)} días</dd><dt>Sube el valor del animal</dt><dd>${renP_(v)}</dd>${c.map(x => `<dt>${x[0]}</dt><dd>−${renP_(x[1])}</dd>`).join('')}<dt>Cuesta cada kilo ganado</dt><dd>$\u00a0${renN_(T / (k || 1))}</dd><dt class="t">Queda por cabeza</dt><dd class="t${v - T < 0 ? ' ren-neg' : ''}">${renP_(v - T)}</dd></dl></div>`;
  const L = (a, v, s) => `<dt>${a}</dt><dd><b>${v > 0 && isFinite(v) ? '$\u00a0' + renN_(v) : 'Nunca'}</b> <span class="ren-s">por kg; hoy ${renN_(s)}</span></dd>`;
  return `<div class="panel"><div class="ren-big">${w ? `${nm[w]} deja ${renP_(mx - N[0])} más por ternero` : 'Conviene vender el ternero'}</div><p>${w ? `que venderlo con ${renN_(g.k0)} kg, ${renMeses_(di[w])} después. Con ${renN_(g.ca)} machos son ${renMo_((mx - N[0]) * g.ca)} más, y la plata que dejás puesta rinde ${renPc_(an(w), 0)} por año, sin contar la suba de precios.` : 'Con estos números, seguir con el ternero no paga los gastos.'}</p>
    ${N.map((x, i) => renFila3_(nm[i], `${renN_([g.k0, g.k1, g.k2][i])} kg${i ? ', ' + renMeses_(di[i]) + ' después' : ''}`, Math.max(0, x), mx, `<b${x < 0 ? ' class="ren-neg"' : ''}>${renP_(x)}</b><small>${B.tc ? 'u$s\u00a0' + renN_(x / B.tc) : ''}${i ? ` · ${x < N[0] ? '−' : '+'}${renP_(Math.abs(x - N[0]))}` : ''}</small>`, i === w ? '' : 'c')).join('')}</div>
  <div class="panel ren-an"><div class="panel-title">Análisis</div>${A.map(x => `<p>${x}</p>`).join('')}</div>
  <div class="panel"><div class="panel-title">Qué agrega cada etapa</div><div class="ren-et">${et('Recría', t.kr, t.dr, t.V[1] - t.V[0], t.cr, t.R)}${et('Corral', t.kc, t.dc, t.V[2] - t.V[1], t.cc, t.K)}</div></div>
  <div class="panel"><div class="panel-title">Hasta dónde conviene</div><p class="ren-s">Cada renglón mueve un solo dato y deja igual los demás.</p><dl class="ren-dl">${L('Terminar le gana a vender el ternero mientras se pague menos de', tn, g.p0)}${L('…y mientras el novillo valga más de', eq('p2', D), g.p2)}${L('El corral le gana a vender recriado mientras el maíz valga menos de', mz, g.mz)}${L('…y mientras el novillo valga más de', nv, g.p2)}</dl></div>`;
}
function buildRentTerneros() {
  const B = renTernBase_(), T = '<div class="page-header"><div class="page-title">¿Vender los terneros o terminarlos?</div></div>';
  if (B.no) return `<div class="ren">${T}<div class="panel"><p>${B.no}</p></div></div>`;
  if (B.falta.length) return `<div class="ren">${T}<div class="panel"><p>Para hacer la cuenta falta ${renLista_(B.falta)}.</p></div></div>`;
  const v = renTv_(B), cn = renCamp_(B.id).nombre, G = B.G;
  return `<div class="ren">${T}<p class="ren-s">Lo que queda por cada ternero macho, desde que llega a ${renN_(B.v.k0)} kg. Lo gastado hasta ese peso es igual en los tres casos y no cambia la comparación. Precios de ${nombreMes_(B.mes)} para las tres ventas.</p>${renBarra_(campGlobal_(), false)}<div id="ren-x" aria-live="polite">${renTernRes_(B)}</div>
  <div class="panel"><div class="panel-title">Probá con otros números</div><p class="ren-s">Es solo para probar: no cambia ni guarda nada en el sistema.</p><div class="ren-fo">${REN_CAMPOS_.map(([k, l, s]) => `<div class="fg"><label for="ren-t-${k}">${l}</label><input type="number" id="ren-t-${k}" data-rent="${k}" min="0" step="${s}" value="${v[k]}"></div>`).join('')}</div><button type="button" class="btn btn-secondary btn-sm" id="ren-v" style="margin-top:12px">Volver a los del sistema</button></div>
  <div class="panel ren-an"><div class="panel-title">De dónde sale cada número</div>
    <p><b>Precios:</b> los de Precios, Hacienda, de ${nombreMes_(B.mes)}, según el peso. El maíz y la otra comida, al último precio cargado.</p>
    ${G ? `<p><b>Aumento en Recría:</b> ${mgEsc_(G.n)}, de ${renN_(G.a)} kg el ${fd(G.f)} a ${renN_(G.b)} kg el ${fd(G.h)}.</p>` : ''}<p><b>Gastos de Recría:</b> los de la campaña ${mgEsc_(cn)}, repartidos por cabeza y por día.</p>
    <p><b>Corral:</b> ${B.cor.map(x => mgEsc_(x.r.nombre)).join(', ')}. Es el promedio de toda su vida, incluidos los animales que se pasaron de ${renN_(B.v.k2)} kg.</p>
    <p><b>Merma:</b> ${B.nMe ? `la de las ${B.nMe} ventas de novillos de la campaña que tienen el peso del campo y el liquidado` : 'un 4%, porque todavía no hay ventas con las dos pesadas'}. En el ternero no hay, porque ${renN_(B.v.k0)} kg ya es el peso de venta.</p>
    <p><b>Machos:</b> la mitad de los terneros que hay en Cría.</p><p class="ren-s">No están los impuestos, la estructura ni las muertes. Las hembras van aparte, porque parte queda para madres.</p></div></div>`;
}
const nombreMes_ = f => f ? ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'][+String(f).slice(5, 7) - 1] + ' de ' + String(f).slice(0, 4) : 'la lista';

function attachRentabilidad() {
  const $ = i => document.getElementById(i), id = campGlobal_(), Y = () => { const y = scrollY; render(); scrollTo(0, y); }, x = $('ren-x');
  const pinta = () => { if (x) x.innerHTML = S.page === 'rentabilidad' ? renResumen_(id, renDatos_(id)) : renTernRes_(renTernBase_()); };
  if ($('ren-al')) $('ren-al').onchange = e => { S._renAl = e.target.checked; Y(); $('ren-al').focus({ preventScroll: true }); };
  if ($('ren-u')) $('ren-u').onchange = e => { S._renU = e.target.value; pinta(); };
  document.querySelectorAll('[data-ren]').forEach(i => { i.oninput = () => { S._renE = S._renE || {}; (S._renE[id] = S._renE[id] || {})[i.dataset.ren] = Math.max(0, Number(i.value) || 0); $('ren-g').hidden = false; pinta(); }; });
  document.querySelectorAll('[data-rent]').forEach(i => {
    i.oninput = () => { S._renTE = S._renTE || {}; S._renTE[i.dataset.rent] = Math.max(0, Number(i.value) || 0); i.defaultValue = i.value; pinta(); }; // defaultValue: no es una carga sin guardar
    // al cambiar un peso, el precio pasa al de ese tramo
    i.onchange = () => { const q = { k0: ['p0', 'ternero'], k1: ['p1', 'novillito'], k2: ['p2', 'novillo'] }[i.dataset.rent], p = q && precioKgCat_(preciosValGet_(today()), q[1], Number(i.value)); if (p) { const j = $('ren-t-' + q[0]); j.value = j.defaultValue = p; S._renTE[q[0]] = p; pinta(); } };
  });
  if ($('ren-v')) $('ren-v').onclick = () => { S._renTE = null; Y(); };
  if ($('ren-g')) $('ren-g').onclick = async () => {
    const b = $('ren-g'); if (!renPaso_()) { toast('Primero hay que correr el Paso 53 en Supabase.', 'err'); return; }
    b.disabled = true;
    try { await renGrabar_(id, renValores_(id)); if (S._renE) delete S._renE[id]; toast('Guardado para la campaña ' + renCamp_(id).nombre, 'ok'); Y(); } catch (e) { toast(e.message, 'err'); b.disabled = false; }
  };
}
async function renGrabar_(id, datos) {
  const f = renFila_(id), d = Object.assign({ campana_id: Number(id), alquiler_qq: REN_BASE_.alquiler_qq, soja_usd: REN_BASE_.soja_usd, estructura_usd: 0, datos: '', fijada_el: '' }, f || {}, datos);
  await apiCall(f ? 'update' : 'create', { body: Object.assign({ entity: 'rentabilidad', data: d }, f ? { id: f.renta_id } : {}) });
  await loadEntity('rentabilidad', true);
}
// Al cerrar una campaña se guarda la foto; al reabrirla se borra. Si falla, el cierre vale igual y se avisa.
async function renFijar_(id, abrir) {
  if (!renPaso_()) return;
  try {
    await renCargar_(); if (abrir) { if (renFila_(id)) await renGrabar_(id, { datos: '', fijada_el: '' }); return; }
    const D = renCalc_(id); if (D.no) return; const d = Object.assign({}, D); delete d._R;
    await renGrabar_(id, Object.assign(renValores_(id), { datos: JSON.stringify(d), fijada_el: today() })); S._ren = {};
  } catch (e) { toast('La campaña quedó ' + (abrir ? 'abierta' : 'cerrada') + ', pero no se pudo ' + (abrir ? 'soltar' : 'fijar') + ' su rentabilidad: ' + e.message, 'err'); }
}
