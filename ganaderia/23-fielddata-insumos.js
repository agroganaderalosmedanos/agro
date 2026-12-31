// ══════════════════════════════════════════════════════════════════════
// v257 — IMPORTAR FIELDDATA (primera versión: rollos)
// ══════════════════════════════════════════════════════════════════════
// Lee los exports de Fielddata (un archivo por campo), arma los traslados y
// los consumos de ROLLOS, los cruza contra lo que ya está en el sistema y
// contra la huella (hoja "Fielddata Importados"), y graba SOLO lo que el
// usuario tilda, por los mismos caminos de siempre (backend:
// importarFielddata -> createEntity). No toca hacienda ni ningún cálculo de
// stock: los traslados/consumos grabados quedan iguales a uno cargado a mano.
//
// Reglas (acordadas con Crist, 23/10/2026):
// - Fielddata es lo correcto; las fechas pueden diferir 1-2 días.
// - Un traslado aparece en Fielddata como salida en un campo + ingreso en el
//   otro. Se graba UN traslado, con la fecha de la salida. Si falta una de
//   las dos patas, la fila va a "Revisar" y no se graba.
// - El rodeo de un consumo sale de la nota ("Novillos corral", "Vq 2024"...).
//   La primera vez se confirma a mano y queda guardado en "Fielddata
//   Equivalencias" (por campo).
// - "Ya cargado": mismo producto, campo y cantidad, con hasta 2 días de
//   diferencia, contra un registro del sistema que no esté ya usado por otra
//   fila. No exige el mismo rodeo (si difiere, se avisa) para no duplicar.

const FD_TOLERANCIA_DIAS_YA_CARGADO_ = 2;
const FD_TOLERANCIA_DIAS_TRASLADO_ = 3;
const FD_TOLERANCIA_DIAS_CASI_IGUAL_ = 3;  // v263
const FD_TOLERANCIA_DIAS_CERCA_ = 15;      // v263
const FD_LOTE_GRABAR_ = 15;

function fdNorm_(s) {
  return String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9ñ ]+/g, ' ').replace(/\s+/g, ' ').trim();
}
function fdEsc_(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function fdDias_(a, b) {
  const pa = String(a).split('-').map(Number), pb = String(b).split('-').map(Number);
  return Math.round((Date.UTC(pa[0], pa[1] - 1, pa[2]) - Date.UTC(pb[0], pb[1] - 1, pb[2])) / 86400000);
}
function fdFechaISO_(v) {
  if (v instanceof Date && !isNaN(v)) {
    const d = new Date(v.getTime() + 12 * 3600 * 1000); // evita correrse un día por zona horaria
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  if (typeof v === 'number' && window.XLSX && XLSX.SSF) {
    const o = XLSX.SSF.parse_date_code(v);
    if (o) return o.y + '-' + String(o.m).padStart(2, '0') + '-' + String(o.d).padStart(2, '0');
  }
  const s = String(v || '').trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const m = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (m) return m[3] + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0');
  return '';
}
// Palabra clave de cada campo ("El Misterio" -> "misterio", "El Clavo Chico" -> "clavo"),
// para reconocer el campo en el nombre del archivo y en las notas de traslado.
function fdClaveCampo_(nombre) {
  const w = fdNorm_(nombre).split(' ').filter(x => x && !['el', 'la', 'los', 'las', 'de', 'del'].includes(x));
  return w[0] || '';
}
function fdCampoEnTexto_(texto, excluirCampoId) {
  const t = ' ' + fdNorm_(texto) + ' ';
  const campos = (S.catalogs && S.catalogs.campos) || [];
  const hits = campos.filter(c => String(c.campo_id) !== String(excluirCampoId || '') && fdClaveCampo_(c.nombre) && t.indexOf(' ' + fdClaveCampo_(c.nombre) + ' ') !== -1);
  return hits.length === 1 ? String(hits[0].campo_id) : '';
}
function fdCampoNombre_(id) {
  const c = ((S.catalogs && S.catalogs.campos) || []).find(x => String(x.campo_id) === String(id));
  return c ? c.nombre : '—';
}
function fdRodeoNombre_(id) {
  const r = rodeosTodos().find(x => String(x.rodeo_id) === String(id));
  return r ? r.nombre : '—';
}
function fdStockRodeo_(id) {
  const row = (S.stock || []).find(s => String(s.rodeo_id) === String(id));
  return row ? Number(row.stock) || 0 : 0;
}

async function fdAsegurarXlsx_() {
  if (window.XLSX) return window.XLSX;
  await new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://cdn.jsdelivr.net/npm/xlsx-js-style@1.2.0/dist/xlsx.bundle.js';
    s.onload = () => { window.__xlsxStyleLoaded = true; resolve(); };
    s.onerror = () => reject(new Error('No se pudo cargar la librería de Excel'));
    document.head.appendChild(s);
  });
  return window.XLSX;
}

// n7 -- Cantidad de Fielddata: número, o texto como "8k", "-8 k", "7,5k", "8.000".
function fdNum_(v) {
  if (typeof v === 'number') return v;
  const m = String(v == null ? '' : v).trim().toLowerCase().match(/^([+-]?)\s*(\d[\d.,]*)\s*(k|mil)?\s*(kg|kgs|kilos)?\.?$/);
  if (!m) return 0;
  let t = m[2];
  if (/^\d{1,3}([.,]\d{3})+$/.test(t)) t = t.replace(/[.,]/g, ''); else t = t.replace(',', '.');
  return (Number(t) || 0) * (m[3] ? 1000 : 1) * (m[1] === '-' ? -1 : 1);
}
// n7 -- "8k" o "8 mil" escrito en la nota -> 8000
function fdKEnNota_(nota) {
  const m = String(nota || '').toLowerCase().match(/(?:^|[^\d.,])(\d+(?:[.,]\d+)?)\s*(?:k|mil)(?![a-zñ])/);
  return m ? Math.round(Number(m[1].replace(',', '.')) * 1000) : 0;
}

// Lee un export de Fielddata y devuelve las filas como objetos con claves
// normalizadas (fecha, area, tipo, lote, insumo, cantidad, unidad, nota...).
// v276 -- Lee TODAS las hojas del archivo (Fielddata baja un solo archivo por
// campo con Insumos, Movimientos Ganaderos y Tratamientos). Cada hoja se
// reconoce por sus columnas; "Cambios de Potrero" se ignora por ahora.
async function fdLeerArchivo_(file) {
  const X = await fdAsegurarXlsx_();
  const buf = await file.arrayBuffer();
  const wb = X.read(buf, { type: 'array', cellDates: true });
  const filas = [];
  let reconocidas = 0;
  wb.SheetNames.forEach(nombre => {
    if (/cambio.*potrero/.test(fdNorm_(nombre))) return;
    const aoa = X.utils.sheet_to_json(wb.Sheets[nombre], { header: 1, raw: true, defval: '' });
    const r = fdLeerHoja_(aoa);
    if (!r) return;
    reconocidas++;
    r.forEach(f => { f.hoja = nombre; filas.push(f); });
  });
  if (!reconocidas) throw new Error('El archivo "' + file.name + '" no tiene ninguna hoja con formato de Fielddata (Insumos, Movimientos Ganaderos o Tratamientos).');
  return filas;
}
// v276 -- Tipo de animal de "Movimientos Ganaderos" y "Tratamientos" llevado
// al mismo texto que traía el export unificado (así las huellas y los rodeos
// ya confirmados siguen sirviendo).
function fdTipoAnimal_(t) {
  const n = fdNorm_(t);
  if (n === 'terneros as' || n === 'ternero a' || n === 'terneros a') return 'ternero/a';
  return String(t || '').trim();
}
function fdLeerHoja_(aoa) {
  if (!aoa.length) return null;
  const headers = aoa[0].map(h => fdNorm_(h));
  const idx = n => headers.indexOf(n);
  const noVacia = r => r.some(x => x !== '' && x != null);
  // v276 -- Movimientos Ganaderos: Fecha · Razón · Cantidad de Animales (con
  // signo) · Tipo de Animal · Peso Promedio · Potrero · Hectáreas · Rodeo · Usuario · Nota
  if (idx('razon') >= 0 && idx('cantidad de animales') >= 0 && idx('fecha') >= 0) {
    const c = { fecha: idx('fecha'), razon: idx('razon'), cant: idx('cantidad de animales'), tipo: idx('tipo de animal'), peso: idx('peso promedio kg'),
      potrero: idx('potrero'), rodeo: idx('rodeo'), nota: idx('nota') };
    const v = (r, k) => c[k] >= 0 ? r[c[k]] : '';
    return aoa.slice(1).filter(noVacia).map(r => {
      const cant = Number(v(r, 'cant')) || 0;
      return { fecha: fdFechaISO_(v(r, 'fecha')), area: 'Movimientos de hacienda', formato: 'mov_ganaderos', movimiento: String(v(r, 'razon') || '').trim(),
        cabezas: Math.abs(cant), signo: cant < 0 ? -1 : 1, catAnimal: fdTipoAnimal_(v(r, 'tipo')), peso: Number(v(r, 'peso')) || 0,
        lote: String(v(r, 'potrero') || ''), rodeo: String(v(r, 'rodeo') || '').trim(), nota: String(v(r, 'nota') || '').trim(),
        tipo: '', insumo: '', cantidad: 0, unidad: '', categoria: '' };
    });
  }
  // v276 -- Tratamientos: Fecha · Tratamiento · Producto · Potrero · Hectáreas ·
  // Rodeo · Cantidad de Animales · Tipo de Animal · Peso · Usuario · Nota
  if (idx('tratamiento') >= 0 && idx('producto') >= 0 && idx('fecha') >= 0) {
    const c = { fecha: idx('fecha'), trat: idx('tratamiento'), prod: idx('producto'), potrero: idx('potrero'), rodeo: idx('rodeo'),
      cant: idx('cantidad de animales'), tipo: idx('tipo de animal'), nota: idx('nota') };
    const v = (r, k) => c[k] >= 0 ? r[c[k]] : '';
    return aoa.slice(1).filter(noVacia).map(r => ({ fecha: fdFechaISO_(v(r, 'fecha')), area: 'Tratamientos', formato: 'tratamientos',
      tratamiento: String(v(r, 'trat') || '').trim(), producto: String(v(r, 'prod') || '').trim(), lote: String(v(r, 'potrero') || ''),
      rodeo: String(v(r, 'rodeo') || '').trim(), cabezas: Math.abs(Number(v(r, 'cant')) || 0), catAnimal: fdTipoAnimal_(v(r, 'tipo')),
      nota: String(v(r, 'nota') || '').trim(), tipo: '', insumo: '', cantidad: 0, unidad: '', categoria: '' }));
  }
  // v259 -- Reporte de Insumos de Fielddata (el que se baja desde la pantalla
  // de Insumos): Fecha · Potrero · Hectáreas · Producto · Categoría · Cantidad
  // · Unidad · Usuario · Nota. No trae Área ni Tipo: el signo de la cantidad
  // dice si es ingreso (+) o salida (-). Se convierte al mismo formato del
  // export unificado, así el resto del importador (y la huella) no cambia.
  if (idx('area') < 0 && idx('producto') >= 0 && idx('cantidad') >= 0 && idx('fecha') >= 0) {
    const c = { fecha: idx('fecha'), potrero: idx('potrero'), ha: idx('hectareas'), producto: idx('producto'),
      categoria: idx('categoria'), cantidad: idx('cantidad'), unidad: idx('unidad'), nota: idx('nota') };
    const v = (r, k) => c[k] >= 0 ? r[c[k]] : '';
    return aoa.slice(1).filter(noVacia).map(r => {
      const cant = fdNum_(v(r, 'cantidad'));
      return {
        cantidadTxt: String(v(r, 'cantidad')), fecha: fdFechaISO_(v(r, 'fecha')), area: 'Insumos', tipo: cant < 0 ? 'Salida de insumo' : 'Ingreso de insumo',
        lote: String(v(r, 'potrero') || ''), hectareas: Number(v(r, 'ha')) || null, rodeo: '',
        insumo: String(v(r, 'producto') || ''), cantidad: Math.abs(cant), unidad: String(v(r, 'unidad') || ''),
        categoria: String(v(r, 'categoria') || ''), nota: String(v(r, 'nota') || '').trim(), formato: 'reporte_insumos',
      };
    });
  }
  const col = { fecha: idx('fecha'), area: idx('area'), tipo: idx('tipo'), lote: idx('lote'), rodeo: idx('rodeo'),
    insumo: idx('insumo'), cantidad: idx('cantidad'), unidad: idx('unidad'), categoria: idx('categoria'), nota: idx('nota'),
    // v268 -- columnas de hacienda del export unificado
    catAnimal: idx('categoria animal'), cabezas: idx('cabezas'), movimiento: idx('movimiento'), peso: idx('peso') };
  if (col.fecha < 0 || col.area < 0 || col.tipo < 0 || col.insumo < 0 || col.cantidad < 0) return null;
  const g = (r, k) => col[k] >= 0 ? r[col[k]] : '';
  return aoa.slice(1).filter(noVacia).map(r => ({
    fecha: fdFechaISO_(g(r, 'fecha')), area: String(g(r, 'area') || ''), tipo: String(g(r, 'tipo') || ''),
    lote: String(g(r, 'lote') || ''), rodeo: String(g(r, 'rodeo') || ''), insumo: String(g(r, 'insumo') || ''),
    cantidad: fdNum_(g(r, 'cantidad')), cantidadTxt: String(g(r, 'cantidad')), unidad: String(g(r, 'unidad') || ''), categoria: String(g(r, 'categoria') || ''),
    nota: String(g(r, 'nota') || '').trim(), formato: 'unificado',
    catAnimal: String(g(r, 'catAnimal') || ''), cabezas: Number(g(r, 'cabezas')) || 0, movimiento: String(g(r, 'movimiento') || ''), peso: Number(g(r, 'peso')) || 0,
  }));
}

// Sugiere el rodeo de un consumo a partir de la nota de Fielddata. Solo es una
// sugerencia: el usuario la confirma (o cambia) antes de grabar.
function fdSugerirRodeo_(campoId, nota) {
  const syn = { vq: 'vaquillonas', vaq: 'vaquillonas', vaquillona: 'vaquillonas', vc: 'vacas', vcas: 'vacas', vaca: 'vacas', novillo: 'novillos', ternero: 'terneros', terneras: 'terneros', r1: 'rodeo 1', r3: 'rodeo 3', r5: 'rodeo 5' };
  const toks = s => fdNorm_(s).split(' ').map(t => syn[t] || t).join(' ').split(' ').filter(t => t && !['el', 'la', 'de', 'del', 'mas', 'y', 'para', 'los', 'las', 'al'].includes(t));
  const tn = toks(nota);
  if (!tn.length) return '';
  const nombreCampo = fdNorm_(fdCampoNombre_(campoId)).split(' ');
  const mencionaTerneros = tn.includes('terneros');
  let mejor = null, mejorScore = 0, empate = false;
  rodeosPorCampo(campoId).forEach(r => {
    const tr = toks(r.nombre).filter(t => !nombreCampo.includes(t));
    let sc = 0;
    tr.forEach(t => { if (tn.includes(t)) sc += /^\d+$/.test(t) ? 3 : 1; });
    if (!sc) return;
    if (!mencionaTerneros && /terner/.test(fdNorm_(r.categoria) + ' ' + fdNorm_(r.nombre))) sc -= 2;
    if (fdStockRodeo_(r.rodeo_id) > 0) sc += 0.5; // desempate: el que hoy tiene animales
    if (sc > mejorScore) { mejor = r; mejorScore = sc; empate = false; }
    else if (sc === mejorScore) empate = true;
  });
  return (mejor && mejorScore >= 1 && !empate) ? String(mejor.rodeo_id) : '';
}

// v258 -- Insumos que sabe importar.
// v261 -- "Sales Magnesiadas" y "Concentrado Magnesiado Fortificado" son DOS
// productos distintos (Crist, 06/11/2026; antes se juntaban en Sales Magnesio).
// Sales Magnesiadas de Fielddata -> "Sales Magnesio" del sistema; Concentrado
// Magnesiado Fortificado -> el producto del sistema con ese nombre.
const FD_RUBROS_ = {
  rollos:      { label: 'Rollos', unidad: 'Rollos', corte: '2026-09-01', esDelRubro: n => n === 'rollos', producto: p => fdNorm_(p.nombre) === 'rollos' },
  sales_mg:    { label: 'Sales Magnesiadas', unidad: 'Bolsas', corte: '2026-07-01', esDelRubro: n => /^sales magnes/.test(n), producto: p => /^sales magnes/.test(fdNorm_(p.nombre)) },
  concentrado_mg: { label: 'Concentrado Magnesiado Fortificado', unidad: 'Bolsas', corte: '2026-07-01', esDelRubro: n => /concentrado magnes/.test(n), producto: p => /concentrado magnes/.test(fdNorm_(p.nombre)) },
  // v262 -- Sales Proteicas (stock común, solo consumos).
  sales_prot:  { label: 'Sales Proteicas', unidad: 'Bolsas', corte: '2026-06-01', esDelRubro: n => /^sales proteic/.test(n), producto: p => /^sales proteic/.test(fdNorm_(p.nombre)) },
  // v266 -- Calostro y Rumex: por campo (entran a El Clavo Chico y se
  // trasladan). 'compras': los ingresos sin campo de origen se graban como
  // compra SIN PRECIO (en Insumos quedan marcadas "Falta precio").
  calostro:    { label: 'Calostro', unidad: 'Bolsas', corte: '2026-01-01', compras: true, esDelRubro: n => /^calostro/.test(n), producto: p => /^calostro/.test(fdNorm_(p.nombre)) },
  rumex:       { label: 'Rumex', unidad: 'Unidades', corte: '2026-07-27', compras: true, esDelRubro: n => /^rumex/.test(n), producto: p => /^rumex/.test(fdNorm_(p.nombre)) },
  // n7 -- Maíz y concentrado de novillos, en KILOS (Crist, 28 y 30/12/2026).
  // 'kg': cantidades chicas ("15" por 15.000) van a Revisar con un botón para
  // corregirlas; los ingresos (cosecha, compra) no se graban desde acá.
  maiz:        { label: 'Maíz', unidad: 'Kilos', corte: '2026-09-16', kg: { minimo: 500, multiplo: 1000, hasta: 60 }, esDelRubro: n => /^maiz/.test(n) && !/semilla/.test(n), producto: p => fdNorm_(p.nombre) === 'maiz' },
  concentrado: { label: 'Concentrado de novillos', unidad: 'Kilos', corte: '2026-09-16', kg: { minimo: 150, multiplo: 25, hasta: 149, bolsa: 25 }, esDelRubro: n => /concentrad/.test(n) && !/magnes/.test(n), producto: p => /^concentrado( (de |para )?novillos?)?$/.test(fdNorm_(p.nombre)) },
  // v268 -- Hacienda (nacimientos, muertes, abortos, ventas, recategorizaciones).
  // v269 -- Corte 23/10/2026: hasta el 22/10 el sistema coincide con el recuento físico.
  hacienda:    { label: 'Hacienda', unidad: 'Cabezas', corte: '2026-10-23', hacienda: true, esDelRubro: () => false, producto: () => false },
  // v276 -- Tratamientos (medicamentos), desde el 01/05/2026 (Crist, 08/11/2026)
  tratamientos: { label: 'Tratamientos (medicamentos)', unidad: 'cc / dosis', corte: '2026-05-01', trat: true, esDelRubro: () => false, producto: () => false },
};
// v266 -- Todos los campos mencionados en un texto (para detectar traslados
// repartidos entre varios campos en una sola fila).
function fdCamposEnTexto_(texto, excluirCampoId) {
  const t = ' ' + fdNorm_(texto) + ' ';
  return ((S.catalogs && S.catalogs.campos) || []).filter(c => String(c.campo_id) !== String(excluirCampoId || '') && fdClaveCampo_(c.nombre) && t.indexOf(' ' + fdClaveCampo_(c.nombre) + ' ') !== -1).map(c => String(c.campo_id));
}
// v267 -- Fecha de corte de cada insumo: desde ahí el sistema y Fielddata
// están cruzados. "Desde" no puede ser anterior (Crist, 07/11/2026).
function fdCorte_(rubroKey) { const r = FD_RUBROS_[rubroKey]; return (r && r.corte) || '2026-09-01'; }
function fdDesdeValido_(rubroKey, desde) { const c = fdCorte_(rubroKey); return (!desde || desde < c) ? c : desde; }
// n7 -- Pasa la cantidad de Fielddata a kilos. Devuelve { cant, aviso, revisar, sugerido }.
function fdKilos_(rubro, f, corregida) {
  const k = rubro.kg, n = Number(f.cantidad) || 0, u = fdNorm_(f.unidad);
  if (/^(tn|ton|tonelada)/.test(u)) return { cant: n * 1000, aviso: fn(n) + ' toneladas.' };
  if (/^(bolsa|bl)/.test(u)) return k.bolsa ? { cant: n * k.bolsa, aviso: fn(n) + ' bolsas de ' + k.bolsa + ' kg.' }
    : { cant: n, revisar: 'Está en bolsas en Fielddata: no sé cuántos kilos son. Cargalo a mano.' };
  if (!n) return { cant: 0, revisar: 'No entiendo la cantidad de Fielddata: "' + f.cantidadTxt + '". Corregila ahí o cargalo a mano.' };
  if (n >= k.minimo) return { cant: n };
  const enNota = fdKEnNota_(f.nota); // "8k" en la nota y 8 en la cantidad: no hay duda
  if (enNota && enNota === n * 1000) return { cant: enNota, aviso: 'Fielddata dice ' + fn(n) + ' y la nota aclara ' + fn(enNota) + ' kg.' };
  const sugerido = n <= k.hasta ? n * k.multiplo : 0;
  if (corregida && sugerido) return { cant: sugerido, aviso: 'En Fielddata dice ' + fn(n) + '; confirmaste ' + fn(sugerido) + ' kg.' };
  return { cant: n, sugerido, revisar: 'Fielddata dice ' + fn(n) + ' kg: es muy poco.' + (sugerido ? ' ¿Son ' + (k.bolsa ? fn(n) + ' bolsas, ' : '') + fn(sugerido) + ' kg?' : ' Corregilo en Fielddata o cargalo a mano.') };
}
// n7 -- Saca "bolsón 2", "silo 1", "lote 4A" y la palabra maíz de la nota: el
// número del bolsón no es el del corral.
function fdNotaSinSilo_(nota) {
  const n0 = fdNorm_(nota);
  // "Se abre bolsón 1, novillos corral cencerro" -> "novillos corral": una sola confirmación por corral
  const mc = n0.match(/\bnovil+os?( del| de los| de)? corral( n| nro)?( (\d{1,2}))?\b/);
  if (mc) return 'novillos corral' + (mc[4] ? ' ' + mc[4] : '');
  return n0.replace(/\b(del |de |el |la )*(bol?son(es)?|b|silo( bolsa)?|lote)( n| nro)? ?\d+ ?[a-z]?\b/g, ' ').replace(/\b\d+( \d+)? ?(k|mil|kg|kgs|kilos)\b/g, ' ').replace(/\b(maiz|concentrado|kg|kgs|kilos|de)\b/g, ' ').replace(/\s+/g, ' ').trim();
}
// n7 -- Salida "bolsón 2 del Cencerro para los novillos corral 2": el otro campo es
// el origen del maíz, no el destino. Es consumo, salvo que diga que se traslada.
function fdSalidaEsConsumo_(nota) {
  const n = fdNorm_(nota);
  return /\bnovil|\bcorral\b/.test(n) && !/traslad|\bllev/.test(n);
}
// n7 -- Subconjunto (2 a 4) de 'lista' cuyas cantidades suman 'total'.
function fdSubSuma_(lista, total) {
  const l = lista.slice(0, 12); let res = null;
  const ir = (i, sel, s) => {
    if (res || s > total || sel.length > 4) return;
    if (s === total && sel.length > 1) { res = sel; return; }
    for (let j = i; j < l.length; j++) ir(j + 1, sel.concat([l[j]]), s + l[j].cantidad);
  };
  ir(0, [], 0);
  return res;
}
function fdEquivKey_(campoId, nota) { return String(campoId) + '|' + fdNorm_(nota); }

// v261 -- Busca el registro del sistema que grabó (o marcó como ya cargado)
// una fila importada: primero por el id guardado en la huella; si la huella
// no lo tiene, por fecha + campo + cantidad + "Fielddata: <nota>".
// v350 -- Última fecha de Fielddata ya procesada (grabada, ya cargada o descartada)
// para un rubro y un campo. Una fila "nueva" con fecha anterior casi seguro es un
// registro viejo que se corrigió en Fielddata: va a "¿Ya cargado?", no se graba sola.
function fdUltimaFechaImportada_(rubro, campoId) {
  let ult = '';
  (S.cache.fielddata_importados || []).forEach(h => {
    if (String(h.rubro) !== String(rubro) || String(h.campo_id) !== String(campoId) || String(h.huella || '').indexOf('sis|') === 0) return;
    const f = String(h.fecha || '').slice(0, 10);
    if (f > ult) ult = f;
  });
  return ult;
}
function fdMarcarFechaVieja_(it, rubro) {
  const ult = fdUltimaFechaImportada_(rubro, it.campo_id);
  if (!ult || !(String(it.fecha) < ult)) return;
  it.estado = 'posible_dup'; it.grabable = true; it.registroId = it.registroId || '';
  it.motivo = 'Fecha anterior a la última importación de este campo (' + fd(ult) + '): puede ser un registro viejo que se corrigió en Fielddata, y lo de antes ya está en la app con tus correcciones. Si es un registro nuevo cargado tarde, grabalo como nuevo.';
}
function fdRegistroDeHuella_(it, h, usados) {
  const entidad = it.clase === 'traslado' ? 'traslados_insumos' : (it.clase === 'consumo' ? 'consumos_insumos' : (it.clase === 'ingreso' ? 'compras_insumos' : ''));
  if (!entidad) return null;
  const idCol = entidad === 'traslados_insumos' ? 'traslado_id' : (entidad === 'compras_insumos' ? 'compra_id' : 'consumo_id');
  const lista = S.cache[entidad] || [];
  let reg = null;
  if (h.registro_id) reg = lista.find(r => String(r[idCol]) === String(h.registro_id)) || null;
  if (!reg && !h.registro_id && it.clase === 'consumo') {
    const obs = 'Fielddata: ' + (it.nota || '');
    reg = lista.find(r => !usados.has(String(r[idCol])) && r.fecha === it.fecha && String(r.campo_id) === it.campo_id
      && Number(r.cantidad) === it.cantidad && String(r.observaciones || '') === obs) || null;
  }
  if (!reg) return null;
  usados.add(String(reg[idCol]));
  return { entidad, id: reg[idCol], registro: reg };
}

// ══ n9 -- MAÍZ POR BOLSÓN (Crist, 30/12/2026) ═══════════════════════════
// Cada consumo o traslado de maíz guarda de qué bolsón salió (silo_id) y la
// base anota sola la salida en Sistema Agro, Cosecha, Silos. El maíz que vino
// de otro campo ya se descontó en el traslado: ese consumo va con 'no'.
async function maizSilosCargar_() {
  try { S.silosMaiz = (await GAN.silos()).filter(s => s.grano === 'Maíz' && s.gan_campo_id); }
  catch (e) { S.silosMaiz = null; } // sin el Paso 41 todo sigue como antes
  return S.silosMaiz;
}
function maizSilosDe_(campoId) { return (S.silosMaiz || []).filter(s => String(s.gan_campo_id) === String(campoId)); }
function maizEs_(productoId) { const p = ((S.catalogs && S.catalogs.productos) || []).find(x => String(x.producto_id) === String(productoId)); return !!p && fdNorm_(p.nombre) === 'maiz'; }
function maizSiloOpciones_(campoId, elegido) {
  const l = maizSilosDe_(campoId).filter(s => !s.terminado || String(s.id) === String(elegido));
  return `<option value="">— Elegí el bolsón —</option>` + l.map(s => `<option value="${s.id}" ${String(s.id) === String(elegido) ? 'selected' : ''}>Bolsón ${fdEsc_(s.numero)} · ${fdEsc_(s.campana)} (quedan ${fn(s.queda)} kg)</option>`).join('')
    + `<option value="no" ${elegido === 'no' ? 'selected' : ''}>No sale de un bolsón de este campo</option>`;
}
// Bolsón según la nota de Nacho: '' = no se sabe
function maizSiloSugerido_(it, items) {
  const notas = it.fuentes.map(f => f.nota).join(' / '), n = fdNorm_(notas);
  if (it.clase === 'consumo' && fdCamposEnTexto_(it.nota, it.campo_id).length) return 'no';
  const m = n.match(/\b(?:bol?son|b) ?(\d{1,2})\b/);
  if (m) {
    const s = maizSilosDe_(it.campo_id).filter(x => String(x.numero).trim() === m[1]);
    const abiertos = s.filter(x => !x.terminado);
    return (abiertos.length || s.length) === 1 ? String((abiertos[0] || s[0]).id) : '';
  }
  if (it.clase === 'consumo') {
    const cerca = f => Math.abs(fdDias_(f, it.fecha)) <= FD_TOLERANCIA_DIAS_YA_CARGADO_;
    const vino = items.some(x => x.clase === 'traslado' && x.destino === it.campo_id && x.cantidad === it.cantidad && cerca(x.fecha))
      || (S.cache.traslados_insumos || []).some(t => maizEs_(t.producto_id) && String(t.campo_destino_id) === it.campo_id && Number(t.cantidad) === it.cantidad && cerca(t.fecha));
    if (vino) return 'no';
  }
  return '';
}
function maizAsignarSilos_(items) {
  const st = S.fd; st.silo = st.silo || {};
  items.forEach(it => {
    if ((it.clase !== 'consumo' && it.clase !== 'traslado') || !(it.estado === 'nuevo' || it.estado === 'pendiente' || it.estado === 'posible_dup')) return;
    if (!maizSilosDe_(it.campo_id).length) return;
    const el = st.silo[it.id];
    it.conSilo = true; it.siloId = el !== undefined ? el : maizSiloSugerido_(it, items);
    if (it.siloId) return;
    const falta = 'Falta elegir de qué bolsón salió.';
    it.motivo = (it.motivo ? it.motivo + ' ' : '') + falta;
    if (it.estado === 'nuevo') it.estado = 'pendiente'; else if (it.estado === 'posible_dup') it.grabable = false;
  });
}

// Arma la lista de movimientos (traslados y consumos de rollos) con su estado.
function fdAnalizar_() {
  const st = S.fd;
  st.error = '';
  if (!FD_RUBROS_[st.rubro]) st.rubro = 'rollos';
  const rubro = FD_RUBROS_[st.rubro];
  if (rubro.hacienda) return fdAnalizarHacienda_(); // v268
  if (rubro.trat) return fdAnalizarTrat_(); // v276
  const productos = (S.catalogs && S.catalogs.productos) || [];
  const prodsRubro = productos.filter(rubro.producto);
  if (prodsRubro.length !== 1) { st.error = prodsRubro.length ? 'Hay más de un producto del catálogo que corresponde a "' + rubro.label + '": ' + prodsRubro.map(p => p.nombre).join(', ') + '.' : 'No encuentro en el catálogo el producto de "' + rubro.label + '".'; st.items = []; return; }
  const prod = prodsRubro[0];
  const prodId = String(prod.producto_id);
  // Producto de stock común (no por campo): los traslados entre campos no se cargan.
  const porCampo = esPorCampo_(prod.por_campo);
  st.desde = fdDesdeValido_(st.rubro, st.desde);
  const desde = st.desde;

  // Huellas ya registradas
  const huellaEstado = {};
  (S.cache.fielddata_importados || []).forEach(h => { huellaEstado[String(h.huella)] = h; });

  // Equivalencias guardadas
  const equivGuardadas = {};
  (S.cache.fielddata_equivalencias || []).filter(e => e.tipo === 'rodeo_nota').forEach(e => {
    equivGuardadas[String(e.campo_id) + '|' + String(e.texto)] = String(e.destino_id);
  });

  // 1. Filas fuente de cada archivo
  const fuentes = [];
  const camposCargados = new Set();
  st.archivos.forEach(a => {
    if (!a.campo_id) return;
    // v290 -- el campo cuenta como cargado solo si ESTE archivo trae insumos
    if (a.filas.some(f => fdNorm_(f.area) === 'insumos')) camposCargados.add(String(a.campo_id));
    const ocurr = {};
    a.filas.forEach(f => {
      if (fdNorm_(f.area) !== 'insumos' || !rubro.esDelRubro(fdNorm_(f.insumo))) return;
      if (!f.fecha || f.fecha < desde || (!f.cantidad && !(rubro.kg && String(f.cantidadTxt || '').trim()))) return;
      const tipo = /ingreso/i.test(f.tipo) ? 'ingreso' : (/salida/i.test(f.tipo) ? 'salida' : '');
      if (!tipo) return;
      const base = ['fd', a.campo_id, f.fecha, tipo, fdNorm_(f.insumo), f.cantidad, fdNorm_(f.nota), fdNorm_(f.lote)].join('|');
      ocurr[base] = (ocurr[base] || 0) + 1;
      const huella = base + '|' + ocurr[base];
      const kg = rubro.kg ? fdKilos_(rubro, f, st.kgOk && st.kgOk[huella]) : null; // n7
      fuentes.push({ huella, kg, campo_id: String(a.campo_id), fecha: f.fecha, tipo, cantidad: kg ? kg.cant : f.cantidad,
        nota: f.nota, lote: f.lote, otroCampoId: rubro.kg && tipo === 'salida' && fdSalidaEsConsumo_(f.nota) ? '' : fdCampoEnTexto_(f.nota, a.campo_id),
        ajuste: /\bajuste\b/.test(fdNorm_(f.nota)), multiCampo: fdCamposEnTexto_(f.nota, a.campo_id).length > 1 });
    });
  });

  const items = [];
  // v266 -- Ajustes de stock y traslados repartidos entre varios campos: no
  // se importan solos; quedan en Revisar para cargarlos a mano.
  fuentes.filter(f => f.ajuste).forEach(f => {
    items.push({ clase: f.tipo === 'ingreso' ? 'ingreso' : 'consumo', fecha: f.fecha, campo_id: f.campo_id, cantidad: f.cantidad, nota: f.nota, fuentes: [f],
      revisar: 'Ajuste de stock en Fielddata (' + (f.tipo === 'ingreso' ? '+' : '−') + f.cantidad + '). No se importa: si corresponde, cargalo a mano como Ajuste.' });
  });
  // n7 -- Cantidades dudosas: a Revisar, con la corrección propuesta
  fuentes.filter(f => !f.ajuste && f.kg && f.kg.revisar).forEach(f => {
    items.push({ clase: f.tipo === 'ingreso' ? 'ingreso' : 'consumo', fecha: f.fecha, campo_id: f.campo_id, cantidad: f.cantidad, nota: f.nota, fuentes: [f], revisar: f.kg.revisar, sugerido: f.kg.sugerido });
  });
  const repartidas = fuentes.filter(f => !f.ajuste && !(f.kg && f.kg.revisar) && f.tipo === 'salida' && f.multiCampo);
  repartidas.forEach(f => {
    items.push({ clase: 'traslado', fecha: f.fecha, campo_id: f.campo_id, origen: f.campo_id, destino: '', cantidad: f.cantidad, nota: f.nota, fuentes: [f], noAplica: !porCampo,
      revisar: 'Traslado repartido entre varios campos en una sola fila. Cargá cada traslado a mano.' });
  });
  const fuentesOk = fuentes.filter(f => !f.ajuste && !(f.kg && f.kg.revisar) && !(f.tipo === 'salida' && f.multiCampo));
  // 2. Traslados: se juntan salida (campo A, nota menciona B) con ingreso (campo B, nota menciona A)
  const outs = fuentesOk.filter(f => f.tipo === 'salida' && f.otroCampoId);
  const ins = fuentesOk.filter(f => f.tipo === 'ingreso' && f.otroCampoId);
  const usadosIn = new Set();
  outs.sort((a, b) => a.fecha.localeCompare(b.fecha)).forEach(o => {
    let mejor = null, mejorD = 99;
    ins.forEach((i, k) => {
      if (usadosIn.has(k)) return;
      if (i.campo_id !== o.otroCampoId || i.otroCampoId !== o.campo_id || i.cantidad !== o.cantidad) return;
      const d = Math.abs(fdDias_(i.fecha, o.fecha));
      if (d <= FD_TOLERANCIA_DIAS_TRASLADO_ && d < mejorD) { mejor = k; mejorD = d; }
    });
    const it = { clase: 'traslado', fecha: o.fecha, campo_id: o.campo_id, origen: o.campo_id, destino: o.otroCampoId,
      cantidad: o.cantidad, nota: o.nota, fuentes: [o] };
    if (!porCampo) it.noAplica = true;
    if (mejor !== null) {
      usadosIn.add(mejor);
      it.fuentes.push(ins[mejor]);
      if (ins[mejor].fecha !== o.fecha) it.aviso = 'El ingreso en ' + fdCampoNombre_(o.otroCampoId) + ' está el ' + fd(ins[mejor].fecha) + '.';
    } else {
      it.revisar = camposCargados.has(o.otroCampoId)
        ? 'No encuentro el ingreso de ' + o.cantidad + ' en ' + fdCampoNombre_(o.otroCampoId) + ' (±' + FD_TOLERANCIA_DIAS_TRASLADO_ + ' días).'
        : 'Falta subir el archivo de ' + fdCampoNombre_(o.otroCampoId) + ' para cerrar el traslado.';
    }
    items.push(it);
  });
  // n7 -- Un ingreso que es la suma de varias salidas (18.000 = 10.000 + 8.000)
  if (rubro.kg) ins.forEach((i, k) => {
    if (usadosIn.has(k)) return;
    const g = fdSubSuma_(items.filter(it => it.clase === 'traslado' && it.fuentes.length === 1 && it.fuentes[0].tipo === 'salida' && !it.noAplica
      && it.origen === i.otroCampoId && it.destino === i.campo_id && Math.abs(fdDias_(i.fecha, it.fecha)) <= FD_TOLERANCIA_DIAS_TRASLADO_), i.cantidad);
    if (!g) return;
    usadosIn.add(k); g[0].fuentes.push(i);
    g.forEach(it => { delete it.revisar; it.aviso = 'En ' + fdCampoNombre_(i.campo_id) + ' figura en un solo ingreso de ' + fn(i.cantidad) + '.'; });
  });
  ins.forEach((i, k) => {
    if (usadosIn.has(k)) return;
    items.push({ clase: 'traslado', fecha: i.fecha, campo_id: i.campo_id, origen: i.otroCampoId, destino: i.campo_id, cantidad: i.cantidad,
      nota: i.nota, fuentes: [i], noAplica: !porCampo,
      revisar: camposCargados.has(i.otroCampoId)
        ? 'No encuentro la salida de ' + i.cantidad + ' en ' + fdCampoNombre_(i.otroCampoId) + ' (±' + FD_TOLERANCIA_DIAS_TRASLADO_ + ' días).'
        : 'Falta subir el archivo de ' + fdCampoNombre_(i.otroCampoId) + ' para cerrar el traslado.' });
  });
  // 3. Ingresos que no son traslados (compras, cosechas): fuera de esta versión
  fuentesOk.filter(f => f.tipo === 'ingreso' && !f.otroCampoId).forEach(f => {
    const it = { clase: 'ingreso', fecha: f.fecha, campo_id: f.campo_id, cantidad: f.cantidad, nota: f.nota, fuentes: [f] };
    if (rubro.kg) it.revisarSiFalta = 'Ingreso sin campo de origen (¿cosecha o compra?). No se graba desde acá: si falta en el sistema, cargalo en Insumos.'; // n7
    else if (!rubro.compras) it.revisar = 'Ingreso sin campo de origen en la nota (¿compra?). Este insumo no importa compras.';
    else {
      // v266 -- Si el mismo día (±3) otro campo hizo un traslado repartido, este
      // ingreso puede ser una parte de ese traslado y no una compra.
      const rep = repartidas.find(r => r.campo_id !== f.campo_id && Math.abs(fdDias_(r.fecha, f.fecha)) <= FD_TOLERANCIA_DIAS_TRASLADO_);
      if (rep) it.revisar = 'Puede ser parte del traslado repartido de ' + fdCampoNombre_(rep.campo_id) + ' del ' + fd(rep.fecha) + ' ("' + rep.nota + '"), no una compra.';
    }
    items.push(it);
  });
  // 4. Consumos
  fuentesOk.filter(f => f.tipo === 'salida' && !f.otroCampoId).forEach(f => {
    const notaEq = rubro.kg ? fdNotaSinSilo_(f.nota) : f.nota; // n7
    const key = fdEquivKey_(f.campo_id, notaEq);
    if (!st.equiv[key]) {
      // v266 -- Nota vacía: no se usa ni se guarda una equivalencia (sería para todas las notas vacías del campo).
      const guardado = fdNorm_(notaEq) ? equivGuardadas[f.campo_id + '|' + fdNorm_(notaEq)] : '';
      st.equiv[key] = guardado
        ? { campo_id: f.campo_id, texto: fdNorm_(notaEq), notaOriginal: notaEq, rodeo_id: guardado, origen: 'guardado', confirmado: true }
        : { campo_id: f.campo_id, texto: fdNorm_(notaEq), notaOriginal: notaEq, rodeo_id: fdSugerirRodeo_(f.campo_id, notaEq), origen: 'sugerido', confirmado: false };
    }
    items.push({ clase: 'consumo', fecha: f.fecha, campo_id: f.campo_id, cantidad: f.cantidad, nota: f.nota, equivKey: key, fuentes: [f], aviso: (f.kg && f.kg.aviso) || '' });
  });

  // 5. Estado de cada item: huella -> ya en el sistema -> listo / pendiente
  // v263 -- Control contra duplicados (acordado con Crist, 06/11/2026). Para
  // los CONSUMOS, en tres pasadas sobre todas las filas (no fila por fila, así
  // una fila temprana no le "roba" el par exacto a otra):
  //  A. Igual: mismo campo, cantidad, FECHA y rodeo -> Ya cargado (solo).
  //  B. Casi igual: misma cantidad con hasta 3 días de diferencia, o con
  //     distinto rodeo, o en otro campo (primero se buscan en el mismo campo)
  //     -> Revisar (lo confirma Crist).
  //  C. Algo cerca: queda en el sistema un consumo SIN CRUZAR del mismo rodeo
  //     (o del mismo campo, si la nota todavía no tiene rodeo) dentro de ±15
  //     días, con cualquier cantidad -> Revisar.
  // Sin nada de eso -> Nuevo. Los consumos del sistema ya ligados a una
  // huella cuentan como cruzados. Los traslados siguen con la regla anterior.
  const consSis = (S.cache.consumos_insumos || []).filter(c => String(c.producto_id) === prodId);
  const trasSis = (S.cache.traslados_insumos || []).filter(t => String(t.producto_id) === prodId);
  const usadosC = new Set(), usadosT = new Set(), usadosCompra = new Set();
  const comprasSis = (S.cache.compras_insumos || []).filter(c => String(c.producto_id) === prodId && Number(c.cantidad) > 0);
  // v264 -- Consumos del sistema que Crist marcó como "ya cubiertos en
  // Fielddata" desde el panel 4: quedan cruzados (huella 'sis|consumos_insumos|<id>').
  Object.keys(huellaEstado).forEach(k => { if (k.indexOf('sis|consumos_insumos|') === 0) usadosC.add(k.split('|')[2]); });
  items.sort((a, b) => a.fecha.localeCompare(b.fecha) || (a.clase === 'traslado' ? -1 : 1));
  const porResolver = [];
  items.forEach(it => {
    it.huellas = it.fuentes.map(f => f.huella);
    it.id = it.huellas.join('##');
    const h = it.huellas.map(x => huellaEstado[x]).find(Boolean);
    if (h) {
      if (h.estado === 'grabado' || h.estado === 'ya_cargado') {
        const reg = fdRegistroDeHuella_(it, h, it.clase === 'traslado' ? usadosT : (it.clase === 'ingreso' ? usadosCompra : usadosC));
        // v261 -- Ya importado, pero el registro del sistema quedó con OTRO
        // producto: se ofrece corregir el producto de ese registro.
        // v350 -- corregido a mano en la app: no se toca
        if (reg && String(reg.registro.producto_id) !== prodId && /\[editado\]/.test(String(reg.registro.observaciones || ''))) {
          it.estado = 'importado'; it.motivo = 'Corregido a mano en la app (id ' + reg.id + '): no se toca.';
          return;
        }
        if (reg && String(reg.registro.producto_id) !== prodId) {
          it.estado = 'otro_producto'; it.registroId = reg.id; it.entidad = reg.entidad;
          const pa = productos.find(p => String(p.producto_id) === String(reg.registro.producto_id));
          it.motivo = 'Está en el sistema como ' + (pa ? pa.nombre : 'otro producto') + ' (id ' + reg.id + '). Según Fielddata es ' + prod.nombre + '.';
          return;
        }
      }
      it.estado = h.estado === 'grabado' ? 'importado' : (h.estado === 'ya_cargado' ? 'ya_cargado' : 'descartado');
      it.motivo = h.estado === 'grabado' ? 'Grabado por el importador' + (h.registro_id ? ' (id ' + h.registro_id + ')' : '') + '.' : (h.estado === 'ya_cargado' ? 'Ya estaba en el sistema.' : 'Descartado.');
      return;
    }
    if (it.noAplica) { it.estado = 'no_aplica'; it.motivo = prod.nombre + ' es de stock común: los traslados entre campos no se cargan.'; return; }
    if (it.revisar) { it.estado = 'revisar'; it.motivo = it.revisar; return; }
    porResolver.push(it);
  });
  // Traslados: regla de siempre (mismo origen, destino y cantidad, ±2 días)
  porResolver.filter(it => it.clase === 'traslado').forEach(it => {
    let mejor = null, mejorD = 99;
    trasSis.forEach(t => {
      if (usadosT.has(String(t.traslado_id))) return;
      if (String(t.campo_origen_id) !== it.origen || String(t.campo_destino_id) !== it.destino || Number(t.cantidad) !== it.cantidad) return;
      const d = Math.abs(fdDias_(t.fecha, it.fecha));
      if (d <= FD_TOLERANCIA_DIAS_YA_CARGADO_ && d < mejorD) { mejor = t; mejorD = d; }
    });
    if (mejor) { usadosT.add(String(mejor.traslado_id)); it.estado = 'ya_cargado'; it.registroId = mejor.traslado_id; it.entidad = 'traslados_insumos'; it.motivo = 'En el sistema: traslado del ' + fd(mejor.fecha) + '.'; }
  });
  // n7 -- Un traslado del sistema que en Fielddata está en varias partes
  if (rubro.kg) trasSis.filter(t => !usadosT.has(String(t.traslado_id)) && String(t.fecha || '') >= desde).forEach(t => {
    const g = fdSubSuma_(porResolver.filter(it => it.clase === 'traslado' && !it.estado && it.origen === String(t.campo_origen_id) && it.destino === String(t.campo_destino_id)
      && Math.abs(fdDias_(t.fecha, it.fecha)) <= FD_TOLERANCIA_DIAS_YA_CARGADO_), Number(t.cantidad));
    if (!g) return;
    usadosT.add(String(t.traslado_id));
    g.forEach(it => { it.estado = 'ya_cargado'; it.registroId = t.traslado_id; it.entidad = 'traslados_insumos'; it.motivo = 'En el sistema: parte del traslado de ' + fn(Number(t.cantidad)) + ' del ' + fd(t.fecha) + '.'; });
  });
  // v266 -- Ingresos (compras): misma fecha, campo y cantidad -> Ya cargado;
  // hasta 3 días de diferencia -> Revisar; si no, se graba como compra sin precio.
  porResolver.filter(it => it.clase === 'ingreso').forEach(it => {
    let mejor = null, mejorD = 99;
    comprasSis.forEach(c => {
      if (usadosCompra.has(String(c.compra_id))) return;
      if (String(c.campo_id) !== it.campo_id || Number(c.cantidad) !== it.cantidad) return;
      const d = Math.abs(fdDias_(c.fecha, it.fecha));
      if (d <= FD_TOLERANCIA_DIAS_CASI_IGUAL_ && d < mejorD) { mejor = c; mejorD = d; }
    });
    if (!mejor && it.revisarSiFalta) { it.estado = 'revisar'; it.motivo = it.revisarSiFalta; } // n7
    if (!mejor) return;
    usadosCompra.add(String(mejor.compra_id));
    it.registroId = mejor.compra_id; it.entidad = 'compras_insumos';
    if (!mejorD) { it.estado = 'ya_cargado'; it.motivo = 'En el sistema: compra del ' + fd(mejor.fecha) + '.'; }
    else { it.estado = 'posible_dup'; it.motivo = '¿Ya cargado? En el sistema: compra del ' + fd(mejor.fecha) + ' (' + mejorD + (mejorD === 1 ? ' día' : ' días') + ' de diferencia).'; }
  });
  const consPorResolver = porResolver.filter(it => it.clase === 'consumo');
  const rodeoEq = it => { const eq = st.equiv[it.equivKey]; return eq && eq.rodeo_id ? String(eq.rodeo_id) : ''; };
  const descSis = c => fd(c.fecha) + ' ' + fn(Number(c.cantidad) || 0) + ' en ' + fdRodeoNombre_(c.rodeo_id) + ' (' + fdCampoNombre_(c.campo_id) + ')';
  // A. Igual
  consPorResolver.forEach(it => {
    const rid = rodeoEq(it);
    if (!rid) return;
    const c = consSis.find(c => !usadosC.has(String(c.consumo_id)) && String(c.campo_id) === it.campo_id && Number(c.cantidad) === it.cantidad
      && c.fecha === it.fecha && String(c.rodeo_id) === rid);
    if (!c) return;
    usadosC.add(String(c.consumo_id));
    it.estado = 'ya_cargado'; it.registroId = c.consumo_id; it.entidad = 'consumos_insumos';
    it.motivo = 'En el sistema: ' + descSis(c) + '.';
  });
  if (rubro.kg) {
    // n7 -- Misma fecha, campo y cantidad, y la nota no dice el rodeo: es el mismo
    consPorResolver.filter(it => !it.estado && !rodeoEq(it)).forEach(it => {
      const cs = consSis.filter(c => !usadosC.has(String(c.consumo_id)) && String(c.campo_id) === it.campo_id && Number(c.cantidad) === it.cantidad && c.fecha === it.fecha);
      if (cs.length !== 1) return;
      usadosC.add(String(cs[0].consumo_id));
      it.estado = 'ya_cargado'; it.registroId = cs[0].consumo_id; it.entidad = 'consumos_insumos'; it.motivo = 'En el sistema: ' + descSis(cs[0]) + '.';
    });
    // n7 -- Un consumo del sistema que en Fielddata está en varias partes
    consSis.filter(c => !usadosC.has(String(c.consumo_id)) && String(c.fecha || '') >= desde).forEach(c => {
      const g = fdSubSuma_(consPorResolver.filter(it => !it.estado && it.campo_id === String(c.campo_id) && (!rodeoEq(it) || rodeoEq(it) === String(c.rodeo_id))
        && Math.abs(fdDias_(c.fecha, it.fecha)) <= FD_TOLERANCIA_DIAS_YA_CARGADO_), Number(c.cantidad));
      if (!g) return;
      usadosC.add(String(c.consumo_id));
      const seguro = g.every(it => rodeoEq(it) && it.fecha === c.fecha);
      g.forEach(it => { it.estado = seguro ? 'ya_cargado' : 'posible_dup'; it.registroId = c.consumo_id; it.entidad = 'consumos_insumos';
        it.motivo = (seguro ? '' : '¿Ya cargado? ') + 'En el sistema: parte de ' + descSis(c) + '.'; });
    });
  }
  // n7 -- Salida sin rodeo que coincide con un TRASLADO ya cargado (Nacho no puso
  // a qué campo iba): se avisa, no se ofrece como consumo.
  if (rubro.kg) consPorResolver.filter(it => !it.estado && !rodeoEq(it)).forEach(it => {
    const t = trasSis.find(t => !usadosT.has(String(t.traslado_id)) && String(t.campo_origen_id) === it.campo_id && Number(t.cantidad) === it.cantidad
      && Math.abs(fdDias_(t.fecha, it.fecha)) <= FD_TOLERANCIA_DIAS_YA_CARGADO_);
    if (!t) return;
    usadosT.add(String(t.traslado_id));
    it.estado = 'posible_dup'; it.registroId = t.traslado_id; it.entidad = 'traslados_insumos';
    it.motivo = '¿Ya cargado? En el sistema: traslado a ' + fdCampoNombre_(t.campo_destino_id) + ' del ' + fd(t.fecha) + '.';
  });
  // B. Casi igual (B1: mismo campo; B2: otro campo)
  [true, false].forEach(mismoCampo => consPorResolver.filter(it => !it.estado).forEach(it => {
    const rid = rodeoEq(it);
    let mejor = null, mejorScore = -99;
    consSis.forEach(c => {
      if (usadosC.has(String(c.consumo_id))) return;
      if ((String(c.campo_id) === it.campo_id) !== mismoCampo || Number(c.cantidad) !== it.cantidad) return;
      const d = Math.abs(fdDias_(c.fecha, it.fecha));
      if (d > FD_TOLERANCIA_DIAS_CASI_IGUAL_) return;
      const sc = (rid && String(c.rodeo_id) === rid ? 10 : 0) - d;
      if (sc > mejorScore) { mejor = c; mejorScore = sc; }
    });
    if (!mejor) return;
    usadosC.add(String(mejor.consumo_id));
    const d = Math.abs(fdDias_(mejor.fecha, it.fecha));
    const difs = [];
    if (d) difs.push(d + (d === 1 ? ' día' : ' días') + ' de diferencia');
    if (!mismoCampo) difs.push('otro campo (Fielddata dice ' + fdCampoNombre_(it.campo_id) + ')');
    if (!rid) difs.push('falta confirmar el rodeo de la nota');
    else if (String(mejor.rodeo_id) !== rid) difs.push('distinto rodeo (la nota dice ' + fdRodeoNombre_(rid) + ')');
    it.estado = 'posible_dup'; it.registroId = mejor.consumo_id; it.entidad = 'consumos_insumos';
    it.motivo = '¿Ya cargado? En el sistema: ' + descSis(mejor) + (difs.length ? ' — ' + difs.join(', ') : '') + '.';
  }));
  // C. Algo cerca (consumos del sistema que quedaron sin cruzar)
  consPorResolver.filter(it => !it.estado).forEach(it => {
    const rid = rodeoEq(it);
    // n7 -- maíz y concentrado: lo cargado antes de la fecha de corte ya está cerrado, no cuenta como sin cruzar
    const cerca = consSis.filter(c => !usadosC.has(String(c.consumo_id)) && (!rubro.kg || String(c.fecha || '') >= desde)
      && (rid ? String(c.rodeo_id) === rid : String(c.campo_id) === it.campo_id)
      && Math.abs(fdDias_(c.fecha, it.fecha)) <= FD_TOLERANCIA_DIAS_CERCA_)
      .sort((a, b) => Math.abs(fdDias_(a.fecha, it.fecha)) - Math.abs(fdDias_(b.fecha, it.fecha)));
    if (!cerca.length) return;
    it.estado = 'posible_dup'; it.registroId = '';
    it.motivo = '¿Ya cargado con otra fecha o cantidad? El sistema tiene sin cruzar: ' + cerca.slice(0, 4).map(descSis).join('; ') + (cerca.length > 4 ? ' y ' + (cerca.length - 4) + ' más' : '') + '.';
  });
  // Lo que queda: campaña, rodeo, nuevo
  porResolver.filter(it => !it.estado || it.estado === 'posible_dup').forEach(it => {
    const dup = it.estado === 'posible_dup';
    let falta = '';
    if (it.clase !== 'ingreso' && !campanaDeFecha_(it.fecha)) falta = 'La fecha no cae en ninguna campaña del catálogo.';
    else if (it.clase === 'consumo') {
      const eq = st.equiv[it.equivKey];
      if (!eq || !eq.rodeo_id || !eq.confirmado) falta = 'Falta confirmar el rodeo de esta nota (arriba).';
    }
    if (dup) { it.grabable = !falta; if (falta) it.motivo += ' ' + falta; return; }
    if (falta) { it.estado = falta.indexOf('campaña') >= 0 ? 'revisar' : 'pendiente'; it.motivo = falta; return; }
    it.estado = 'nuevo'; it.motivo = it.clase === 'ingreso' ? 'Se graba como compra en ' + fdCampoNombre_(it.campo_id) + ', sin precio (queda marcada "Falta precio").' : (it.aviso || '');
  });
  items.filter(it => it.estado === 'nuevo').forEach(it => fdMarcarFechaVieja_(it, st.rubro)); // v350
  if (st.rubro === 'maiz' && S.silosMaiz) maizAsignarSilos_(items); // n9
  // "Solo en el sistema": consumos del producto, desde la fecha elegida y en
  // los campos de los archivos subidos, que no se cruzaron con ninguna fila.
  st.soloSistema = consSis.filter(c => !usadosC.has(String(c.consumo_id)) && String(c.fecha || '') >= desde && camposCargados.has(String(c.campo_id)))
    .sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)));
  // Selección por defecto: todo lo nuevo (lo de "Revisar" se decide a mano)
  const prevSel = st.sel || {};
  st.sel = {};
  // v350 -- "Corregir producto" ya NO viene tildado: se decide a mano
  items.forEach(it => { if (it.estado === 'nuevo') st.sel[it.id] = prevSel[it.id] !== undefined ? prevSel[it.id] : true; else if (prevSel[it.id] && it.estado !== 'importado' && it.estado !== 'ya_cargado' && it.estado !== 'descartado') st.sel[it.id] = true; });
  st.items = items;
  st.prodId = prodId;
}
