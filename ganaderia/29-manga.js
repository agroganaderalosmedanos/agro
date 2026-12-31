// ══ n11 -- IMPORTAR LA PLANILLA DE LA BALANZA (Crist, 31/12/2026) ═══════════
// Nacho pesa en la manga con la balanza Tru-Test, sin señal, y manda la planilla
// (.csv). Acá se lee, se corrige y se graba todo junto o nada:
//  - Destete: un destete por rodeo y por sexo, cada uno con su traslado a Recría
//    y su precio (igual que el importador de Fielddata), y el peso estimado de los
//    terneros que quedan al pie. Puede ser parcial.
//  - Pesada: la pesada del rodeo. Si no se pesaron todos, el resto se estima.
// Cada animal queda en Manga Animales. "Deshacer" borra la importación completa.
const MG_SX_ = ['Macho', 'Hembra'], MG_PARTES_ = ['Cabeza', 'Cuerpo', 'Cola'];
const mgEsc_ = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const mgNor_ = t => String(t == null ? '' : t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const mgNum_ = t => { const n = parseFloat(String(t == null ? '' : t).trim().replace(',', '.')); return isFinite(n) ? n : 0; };
const mgProm_ = a => a.length ? a.reduce((t, r) => t + r.p, 0) / a.length : 0;
const mgR1_ = n => Math.round(n * 10) / 10;
const mgPl_ = (n, t) => fn(n) + ' ' + t + (n === 1 ? '' : 's');
// 032 es Argentina: Excel y otros programas le sacan el cero de adelante
function mgCaravana_(t) { const c = String(t == null ? '' : t).replace(/\s/g, ''); return /^32\d{12}$/.test(c) ? '0' + c : c; }
function mgHuella_(t) { let a = 0xdeadbeef, b = 0x41c6ce57; for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); } return (a >>> 0).toString(16) + (b >>> 0).toString(16) + '-' + t.length; }
// Reparte un total entero en proporción a los pesos dados, sin perder ninguno
function mgParte_(t, w) {
  const s = w.reduce((a, b) => a + b, 0) || 1, x = w.map(v => t * v / s), y = x.map(Math.floor); let f = t - y.reduce((a, b) => a + b, 0);
  x.map((v, i) => [v - y[i], i]).sort((a, b) => b[0] - a[0]).forEach(p => { if (f > 0) { y[p[1]]++; f--; } }); return y;
}
const mgActivo_ = r => String(r.activo == null ? 'TRUE' : r.activo).toUpperCase() !== 'FALSE';
const mgNombre_ = r => campoNombre(r.campo_id) + ' — ' + r.nombre;
function mgFecha_(t) {
  const s = String(t || '').trim(); let m = /^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})/.exec(s);
  if (m) return m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2);
  m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s); return m ? m[0] : '';
}
// El rodeo que nombra un texto (la columna Origen o el nombre del archivo). Si hay
// dos con el mismo nombre en distintos campos y el texto no dice el campo, ninguno.
function mgHallar_(texto, rodeos) {
  const t = ' ' + mgNor_(texto) + ' '; if (!t.trim()) return '';
  const cand = rodeos.map(r => {
    const campo = mgNor_(campoNombre(r.campo_id)), corto = campo.replace(/^el /, ''), n = mgNor_(r.nombre);
    const base = n.replace(' ' + campo, ''), sin = base.replace(/^(vacas|novillos) /, '');
    const v = [n, base, /[a-z]/.test(sin) ? sin : ''].filter(x => x && (x.includes(' ') || t.trim() === x) && t.includes(' ' + x + ' '));
    return v.length ? { id: String(r.rodeo_id), p: Math.max(...v.map(x => x.length)) + (t.includes(' ' + corto + ' ') ? 100 : 0) } : null;
  }).filter(Boolean).sort((a, b) => b.p - a.p);
  return cand.length && (cand.length === 1 || cand[0].p > cand[1].p) ? cand[0].id : '';
}
// SENASA está pasando de la caravana ND a la electrónica 032, y por un tiempo conviven:
// un animal se reconoce por la electrónica o, si se la cambiaron, por la visual completa
const mgVis_ = l => { const v = String(l || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); return /^[A-Z]{2}\d{3}[A-Z]\d{3}$/.test(v) ? v : ''; };
const mgUlt_ = (u, i, l) => { const R = carRaiz_(); return [i, mgVis_(l), R(i), R(mgVis_(l))].map(k => k && u[k]).filter(Boolean).sort((a, b) => a.orden < b.orden ? 1 : -1)[0] || null; }; // n12 -- también por los cambios anotados
// Última pasada por la manga de cada animal, hasta una fecha
function mgUltimas_(fecha, antesDe) { // antesDe: solo las planillas anteriores a esa
  const R = carRaiz_(), tope = antesDe ? String(antesDe.fecha) + ('00000000' + antesDe.manga_id).slice(-8) : '~';
  const f = {}; (S.cache.manga || []).forEach(m => { f[String(m.manga_id)] = m; });
  const u = {}; (S.cache.manga_animales || []).forEach(a => {
    const m = f[String(a.manga_id)]; if (!m || String(m.fecha) > String(fecha)) return;
    const o = String(m.fecha) + ('00000000' + m.manga_id).slice(-8), y = { orden: o, id: a.lectura_id, l: a.visual || '', i: a.caravana || '', gdm: a.gdm === '' || a.gdm == null ? null : Number(a.gdm), fecha: String(m.fecha), peso: Number(a.peso) || 0, rodeo: String(a.rodeo_id || ''), tipo: m.tipo };
    if (o >= tope) return;
    [a.caravana, mgVis_(a.visual), R(a.caravana), R(mgVis_(a.visual))].filter(Boolean).forEach(k => { if (!u[k] || o >= u[k].orden) u[k] = y; });
  }); return u;
}
function mgLeer_(texto, nombre) {
  const L = texto.replace(/^\uFEFF/, '').split(/\r?\n/).filter(x => x.trim());
  const sep = (L[0] || '').includes(';') ? ';' : (L[0] || '').includes('\t') ? '\t' : ',', cel = x => x.split(sep).map(c => c.replace(/^"|"$/g, '').trim());
  const H = cel(L[0] || '').map(mgNor_), c = (...a) => H.findIndex(h => a.includes(h));
  const I = c('ide', 'eid'), P = c('peso', 'weight', 'peso kg'), V = c('lid', 'vid'), X = c('sexo', 'sex'), O = c('origen', 'rodeo', 'rodeo de origen', 'rodeo origen'), G = c('gdm'), PA = c('peso ant'), DI = c('dias'), D = c('fecha', 'date');
  if (I < 0 || P < 0) throw new Error('No reconozco esta planilla: falta la columna IDE o la columna Peso.');
  const g = (r, k) => k < 0 ? '' : r[k] || '', fechas = {};
  const filas = L.slice(1).map(x => {
    const r = cel(x), s = g(r, X).toLowerCase(), f = mgFecha_(g(r, D)); if (f) fechas[f] = (fechas[f] || 0) + 1;
    let ide = g(r, I); const roto = /e\+/i.test(ide); if (roto) ide = '';
    return { l: g(r, V), i: mgCaravana_(ide), p: mgNum_(g(r, P)), s: /^m/.test(s) ? 'Macho' : /^(h|f)/.test(s) ? 'Hembra' : '', o: g(r, O), g: g(r, G) ? mgNum_(g(r, G)) : null, pa0: mgNum_(g(r, PA)), di0: mgNum_(g(r, DI)), roto };
  });
  if (!filas.length) throw new Error('La planilla no tiene animales.');
  if (filas.filter(r => r.roto).length > 2) throw new Error('Las caravanas vienen como 9,82E+14: la planilla se abrió y guardó en Excel, y se perdieron los números. Subí la original, tal como sale de la balanza.');
  const f = Object.keys(fechas).sort((a, b) => fechas[b] - fechas[a]);
  return { filas, nombre, huella: mgHuella_(filas.map(r => [r.l, r.i, r.p].join('|')).join('\n') + f[0]), fecha: f[0] || '', otras: f.slice(1) };
}
function mgEstado_() { return S._manga || (S._manga = { pas: 'Destete', modo: 'uno', filas: null }); }
const mgDest_ = E => E.pas === 'Destete', mgJun_ = E => mgDest_(E) && E.modo === 'jun';
function mgMadres_() { return rodeosTodos().filter(r => fdHacEsVaca_(r) && fdHacRodeoTerneros_(r.rodeo_id)); }
const mgCab_ = (E, st, r) => Number(st[String(mgDest_(E) ? fdHacRodeoTerneros_(r.rodeo_id).rodeo_id : r.rodeo_id)]) || 0;
// Destete: solo los rodeos con terneros al pie. Pesada: solo los que tienen animales en esa fecha
function mgRodeos_(E) {
  const st = stockPorRodeoACorte_(E.fecha || today());
  return (mgDest_(E) ? mgMadres_() : rodeosTodos().filter(mgActivo_)).filter(r => mgCab_(E, st, r) > 0 || String(r.rodeo_id) === String(E.uno));
}
const mgCat_ = r => { const c = String(r.categoria || '').trim().toLowerCase() || 'sin categoría'; return c.charAt(0).toUpperCase() + c.slice(1); };
const mgDeCampo_ = E => mgRodeos_(E).filter(r => String(r.campo_id) === String(E.campo));
// Al elegir la planilla, o al cambiar de destete a pesada: propone rodeo y cortes
function mgProponer_(E) {
  Object.assign(E, { uno: '', sug: '', dice: '', rep: null, resto: {}, conf: false, precio: {}, corte: 0, cor: {}, min: 0, camb: {}, q: '', ver: false });
  const R = mgRodeos_(E), u = [...new Set(E.filas.map(r => r.o).filter(Boolean))], a = u.length === 1 ? mgHallar_(u[0], R) : '', b = mgHallar_(E.nombre, R);
  E.uno = E.sug = a || b;
  E.dice = a ? 'Lo dice la columna Origen.' : b ? 'Lo dice el nombre de la planilla.' : u.length === 1 ? 'La planilla dice «' + u[0] + '», y no hay un rodeo con ese nombre.' : 'La planilla no lo dice.';
  E.cat = E.uno && !mgDest_(E) ? mgCat_(fdHacRodeo_(E.uno)) : '';
  if (E.uno) E.campo = fdHacCampoDeRodeo_(E.uno);
  if (!E.campo) { const n = ' ' + mgNor_(E.nombre) + ' ', c = ((S.catalogs && S.catalogs.campos) || []).filter(x => n.includes(' ' + mgNor_(x.nombre).replace(/^el /, '') + ' ')); E.campo = c.length === 1 ? String(c[0].campo_id) : ''; }
  const p = E.filas.map(r => r.p).filter(x => x).sort((x, y) => x - y); E.med = p[p.length >> 1] || 0; E.corte = Math.round(E.med / 10) * 10;
  MG_SX_.forEach(s => { const w = E.filas.filter(r => r.s === s && r.p > E.med * .5 && r.p < E.med * 1.6).map(r => r.p).sort((x, y) => x - y), q = f => Math.round((w[Math.floor(w.length * f)] || 0) / 5) * 5; E.cor[s] = [q(2 / 3), q(1 / 3)]; });
}
const mgCl_ = (E, r) => r.p >= E.cor[r.s][0] ? 0 : r.p >= E.cor[r.s][1] ? 1 : 2;

// Todo lo que sale de los datos: qué está mal, los totales y lo que se graba
function mgCalcular_(E) {
  const de = mgDest_(E), ult = mgUltimas_(E.fecha || today()), vis = new Map(), lar = {};
  E.filas.forEach(r => { if (r.l) lar[r.l.length] = (lar[r.l.length] || 0) + 1; });
  const len = +Object.keys(lar).sort((a, b) => lar[b] - lar[a])[0];
  E.filas.forEach(r => {
    r.e = []; r.w = ''; if (!r.toc) r.av = false; if (r.no) { r.av = true; return; }
    if (!r.p) r.e.push('sin peso'); else if (!r.pok && (r.p < E.med * .5 || r.p > E.med * 1.6)) r.e.push('peso raro: ' + fn(r.p, 1) + ' kg');
    if (de && !r.s) r.e.push('sin sexo');
    const a = mgUlt_(ult, r.i, r.l), ks = [...new Set([r.i, mgVis_(r.l), carRaiz_()(r.i), carRaiz_()(mgVis_(r.l))].filter(Boolean))];
    if (ks.some(k => vis.has(k))) r.e.push('caravana repetida'); ks.forEach(k => vis.set(k, r));
    if (de && a && a.tipo === 'Destete') r.e.push('ya se destetó el ' + fd(a.fecha));
    if (r.i) {
      if (!/^\d{15}$/.test(r.i)) r.w = 'la caravana electrónica no tiene 15 números'; else if (r.l && r.l.length < len) r.w = 'caravana visual incompleta: se identifica por la electrónica';
    } else if (mgVis_(r.l)) r.w = 'sin electrónica: se identifica por la visual';
    else r.w = 'sin caravana: cuenta como cabeza, pero queda sin identificar';
    const dias = a && a.peso ? Math.round((new Date(E.fecha) - new Date(a.fecha)) / 864e5) : 0;
    r.u = a; r.pa = dias > 0 ? a.peso : r.pa0 || null; r.di = dias > 0 ? dias : r.di0 || null;
    r.gd = dias > 0 ? Math.round((r.p - a.peso) / dias * 100) / 100 : r.g;
    if (r.e.length || r.w) r.av = true;
  });
  const C = { ok: E.filas.filter(r => !r.no && !r.e.length), falta: E.filas.filter(r => !r.no && r.e.length).length, av: E.filas.filter(r => r.av), traba: '', conf: [] };
  C.M = C.ok.filter(r => r.s === 'Macho'); C.H = C.ok.filter(r => r.s === 'Hembra');
  const no = t => { if (!C.traba) C.traba = t; }, f = E.fecha, st = f ? stockPorRodeoACorte_(f) : {};
  const camp = f && campanaDeFecha_(f); C.camp = camp;
  if (!f) no('Falta la fecha.'); else if (f > today()) no('La fecha es posterior a hoy.'); else if (!camp) no('La fecha no cae en ninguna campaña.');
  if ((S.cache.manga || []).some(m => String(m.huella) === E.huella)) no('Esta planilla ya está importada.');
  if (!C.ok.length) no('No hay animales para importar.');
  if (de) {
    const madres = mgJun_(E) ? mgMadres_().filter(r => String(r.campo_id) === String(E.campo) && (Number(st[String(fdHacRodeoTerneros_(r.rodeo_id).rodeo_id)]) || 0) > 0) : mgMadres_().filter(r => String(r.rodeo_id) === String(E.uno));
    if (mgJun_(E)) { if (!E.campo) no('Falta elegir el campo.'); else if (!madres.length) no('Ese campo no tiene terneros al pie en esa fecha.'); } else if (!E.uno) no('Falta elegir de qué rodeo son los terneros.');
    const pie = madres.map(r => Math.max(0, Number(st[String(fdHacRodeoTerneros_(r.rodeo_id).rodeo_id)]) || 0));
    const T = mgJun_(E) ? (E.rep && E.rep.length === madres.length ? E.rep : mgParte_(C.ok.length, pie)) : madres.map(() => C.ok.length), m = mgParte_(C.M.length, T);
    C.lin = madres.map((r, k) => { const t = fdHacRodeoTerneros_(r.rodeo_id); return { r, t, pie: pie[k], tot: T[k], m: m[k], h: T[k] - m[k], queda: pie[k] - T[k], antes: ultimaPesadaACorte_(t.rodeo_id, f || today()) || pesoIngresoRodeoAFecha_(t.rodeo_id, f || today()).peso }; });
    const su = T.reduce((a, b) => a + b, 0);
    if (mgJun_(E) && madres.length && su !== C.ok.length) no('El reparto suma ' + fn(su) + ' y los terneros son ' + fn(C.ok.length) + '.');
    C.lin.forEach(l => {
      if (l.queda < 0) no(l.r.nombre + ' tiene ' + fn(l.pie) + ' terneros al pie y se destetan ' + fn(l.tot) + '. Falta cargar nacimientos, o el rodeo no es ese.');
      else if (l.h < 0) no('El reparto de machos y hembras no cierra en ' + l.r.nombre + '.');
      else if (l.queda > 0 && l.tot > 0 && !(mgNum_(E.resto[l.r.rodeo_id]) > 0)) no('Falta el peso estimado de los ' + fn(l.queda) + ' que quedan al pie en ' + l.r.nombre + '.');
      const ya = (S.cache.destetes || []).filter(d => String(d.rodeo_id) === String(l.r.rodeo_id) && Math.abs(new Date(d.fecha) - new Date(f)) <= 3 * 864e5);
      if (ya.length && l.tot) C.conf.push('Ya hay un destete de ' + fn(ya.reduce((a, d) => a + (Number(d.total) || 0), 0)) + ' terneros de ' + l.r.nombre + ' el ' + fd(ya[0].fecha) + '. Fijate que no sea el mismo.');
    });
    const pv = f ? preciosValGet_(f) : {};
    C.sx = [['m', C.M, 'Machos', 'ternero'], ['h', C.H, 'Hembras', 'ternera']].map(([k, a, lab, cat]) => {
      const id = E.dos === false ? E.du : E['d' + k], d = id ? fdHacRodeo_(id) : null, kg = mgR1_(mgProm_(a)), pr = Math.round(precioKgCat_(pv, cat, kg)) || 0;
      return { k, a, lab, d, kg, prop: pr, precio: E.precio[k] === undefined || E.precio[k] === '' ? pr : mgNum_(E.precio[k]) };
    });
    C.sx.forEach(x => { if (!x.a.length) return; if (!x.d) no('Falta elegir adónde van ' + (E.dos === false ? 'los terneros' : x.k === 'm' ? 'los machos' : 'las hembras') + '.'); else if (!(x.precio > 0)) no('Falta el precio por kilo de ' + (x.k === 'm' ? 'los machos' : 'las hembras') + '.'); });
  } else {
    const r = E.uno && fdHacRodeo_(E.uno); C.rod = r || null; if (!r) no('Falta elegir el rodeo que se pesó.');
    C.hay = r ? Number(st[String(r.rodeo_id)]) || 0 : 0; C.resto = r ? C.hay - C.ok.length : 0; C.kg = mgProm_(C.ok);
    const man = r ? mgManual_(E, f) : { l: [], usa: null }; C.mans = man.l; C.man = man.usa;
    if (C.man) C.resto = Math.min(C.resto, 0);
    if (C.resto > 0) {
      const auto = C.ok.length >= C.hay * .9 ? mgR1_(C.kg) : 0; C.kgResto = mgNum_(E.resto.pes) || auto;
      if (!C.kgResto) no('Falta el peso estimado de los ' + fn(C.resto) + ' que no se pesaron.');
    }
    C.kgRod = C.resto > 0 ? mgR1_((C.kg * C.ok.length + C.kgResto * C.resto) / C.hay) : mgR1_(C.kg); C.cab = C.resto > 0 ? C.hay : C.ok.length;
    if (r) {
      // n12 -- los que estaban en la pasada anterior y no aparecieron, y los que aparecen por primera vez
      const ids = new Set(C.ok.map(x => x.u && x.u.id).filter(Boolean)), vistos = {}; Object.values(ult).forEach(u => { if (u.rodeo === String(r.rodeo_id)) vistos[u.id] = u; });
      C.hist = Object.keys(vistos).length; C.faltan = C.hist ? Object.values(vistos).filter(u => !ids.has(u.id)) : [];
      C.nuevas = C.hist ? C.ok.filter(x => !x.u && (x.i || mgVis_(x.l))) : [];
      C.usadas = {}; C.nuevas.forEach(x => { const k = x.i || mgVis_(x.l), v = E.camb[k]; if (v) (C.usadas[v] = C.usadas[v] || []).push(k); });
      if (Object.values(C.usadas).some(l => l.length > 1)) no('Elegiste la misma caravana anterior para dos animales.');
      C.camb = C.nuevas.map(x => { const k = x.i || mgVis_(x.l), u = C.faltan.find(y => String(y.id) === String(E.camb[k])); return u ? { anterior: u.i || mgVis_(u.l), nueva: k, u, x } : null; }).filter(x => x && x.anterior);
      C.camb.forEach(c => { const dd = Math.round((new Date(f) - new Date(c.u.fecha)) / 864e5); if (dd > 0 && c.u.peso) { c.x.pa = c.u.peso; c.x.di = dd; c.x.gd = Math.round((c.x.p - c.u.peso) / dd * 100) / 100; c.x.u = c.u; } const mal = carControl_(c.anterior, c.nueva); if (mal) no(mal); });
      if (C.resto < 0) C.conf.push('Se pesaron ' + fn(C.ok.length) + ' y ' + r.nombre + ' tiene ' + fn(C.hay) + ' cabezas.');
      const otros = {}; C.ok.forEach(a => { const u = mgUlt_(ult, a.i, a.l); if (u && u.rodeo && u.rodeo !== String(r.rodeo_id)) (otros[u.rodeo] = otros[u.rodeo] || []).push(a.l || a.i); }); C.otros = otros;
      Object.keys(otros).forEach(id => { if (otros[id].length > C.ok.length / 2) C.conf.push('La mayoría de estas caravanas figura en ' + rodeoNombre(id) + '.'); });
      if (!C.man && (S.cache.pesadas || []).some(p => String(p.rodeo_id) === String(r.rodeo_id) && String(p.fecha) === f)) C.conf.push('Ya hay una pesada de ' + r.nombre + ' el ' + fd(f) + '.');
    }
  }
  if (!mgJun_(E) && E.sug && E.uno && E.sug !== E.uno) C.conf.unshift('La planilla dice ' + rodeoNombre(E.sug) + ' y elegiste ' + rodeoNombre(E.uno) + '.');
  if (camp && campanaCerrada_(camp.campana_id)) C.conf.push('La campaña ' + camp.nombre + ' está cerrada: esto no cambia su cierre.');
  if (C.conf.length && !E.conf) no('Falta confirmar los avisos.');
  return C;
}

// n12 -- la pesada que ya se cargó a mano (mismo rodeo, hasta 5 días de diferencia): la planilla le suma las caravanas y no la repite
const mgRegs_ = m => { try { return JSON.parse(m.registros || '[]') || []; } catch (e) { return []; } };
function mgManual_(E, f) {
  const de = new Set((S.cache.manga || []).flatMap(m => mgRegs_(m).filter(r => r[0] === 'pesadas').map(r => String(r[1]))));
  const dif = p => Math.abs(new Date(p.fecha) - new Date(f)) / 864e5;
  const l = f ? (S.cache.pesadas || []).filter(p => String(p.rodeo_id) === String(E.uno) && dif(p) <= 5 && !de.has(String(p.pesada_id))).sort((a, b) => dif(a) - dif(b) || b.pesada_id - a.pesada_id) : [];
  const el = E.man && E.man.k === E.uno + '|' + f ? E.man.v : undefined;
  return { l, usa: el === 'otra' ? null : l.find(p => String(p.pesada_id) === String(el)) || l.find(p => !/estimad/i.test(p.observacion || '')) || null };
}

function mgCuerpo_(E, C) {
  const sel = (id, l, v, txt) => `<select id="${id}"><option value="">${txt || 'Elegir…'}</option>${l.map(r => `<option value="${r.rodeo_id}"${String(r.rodeo_id) === String(v) ? ' selected' : ''}>${mgEsc_(mgNombre_(r))}</option>`).join('')}</select>`;
  const orden = l => l.slice().sort((a, b) => mgNombre_(a).localeCompare(mgNombre_(b), 'es'));
  const barras = (a, col) => { // cantidad de animales cada 10 kg
    const lo = Math.floor(Math.min(...a.map(r => r.p)) / 10), hi = Math.floor(Math.max(...a.map(r => r.p)) / 10), b = []; for (let x = lo; x <= hi; x++) b.push([x * 10, a.filter(r => Math.floor(r.p / 10) === x)]);
    const mx = Math.max(...b.map(x => x[1].length)), paso = Math.ceil(b.length / 7);
    return `<div class="mg-h">${b.map(([, q]) => { let t = 0; const c = col(q).map(([v, k]) => { const y = t; t += v; return `${k} ${y / q.length * 100}% ${t / q.length * 100}%`; }); return `<i style="height:${q.length / mx * 100}%;background:${q.length ? `linear-gradient(to right,${c})` : 'none'}"></i>`; }).join('')}</div><div class="mg-x">${b.map(([x], j) => `<span>${j % paso ? '' : x}</span>`).join('')}</div>`;
  };
  let h = '';
  // 1. Rodeo
  const stF = stockPorRodeoACorte_(E.fecha || today()), delC = E.campo ? mgDeCampo_(E) : [], cats = [...new Set(delC.map(mgCat_))].sort((a, b) => a.localeCompare(b, 'es'));
  const lisR = delC.filter(r => mgDest_(E) || !E.cat || mgCat_(r) === E.cat).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  h += `<div class="panel"><div class="panel-title">${mgDest_(E) ? 'De qué rodeo son los terneros' : 'Qué rodeo se pesó'}</div><div class="fgrid"><div class="fg"><label>Fecha</label><input type="date" id="mg-fecha" value="${E.fecha}"></div>
    <div class="fg"><label>Campo</label><select id="mg-campo"><option value="">Elegir…</option>${((S.catalogs && S.catalogs.campos) || []).map(c => `<option value="${c.campo_id}"${String(c.campo_id) === String(E.campo) ? ' selected' : ''}>${mgEsc_(c.nombre)}</option>`).join('')}</select></div>`;
  if (!mgDest_(E)) h += `<div class="fg"><label>Categoría</label><select id="mg-cat"${E.campo ? '' : ' disabled'}><option value="">Todas</option>${cats.map(c => `<option${c === E.cat ? ' selected' : ''}>${mgEsc_(c)}</option>`).join('')}</select></div>`;
  if (!mgJun_(E)) h += `<div class="fg" style="min-width:300px"><label>${mgDest_(E) ? 'Terneros de' : 'Rodeo'} <span class="opt">${mgEsc_(E.dice)}</span></label><select id="mg-rodeo"${E.campo ? '' : ' disabled'}><option value="">${!E.campo ? 'Primero elegí el campo' : lisR.length ? 'Elegir…' : mgDest_(E) ? 'No hay terneros al pie en este campo' : 'No hay rodeos con animales'}</option>${lisR.map(r => `<option value="${r.rodeo_id}"${String(r.rodeo_id) === String(E.uno) ? ' selected' : ''}>${mgEsc_(r.nombre)} (${fn(mgCab_(E, stF, r))})</option>`).join('')}</select></div>`;
  if (mgDest_(E)) h += `</div><div class="mg-r"><label><input type="checkbox" id="mg-jun"${mgJun_(E) ? ' checked' : ''}> Están todos juntos, no se sabe de qué rodeo es cada uno</label>`;
  h += `</div>${E.otras.length ? `<p class="helper-text">La planilla tiene también pesadas del ${E.otras.map(fd).join(' y ')}: se graban todas con la fecha de arriba.</p>` : ''}</div>`;
  // 2. Para revisar
  if (C.av.length) h += `<div class="panel"><div class="panel-title">Para revisar</div>${C.av.map(r => { const k = E.filas.indexOf(r); return `<div class="mg-av${r.no || !r.e.length ? ' ok' : ''}"><div><b>${mgEsc_(r.l || r.i || 'Renglón ' + (k + 2))}</b><br><span${r.no || !r.e.length ? '' : ' class="mg-mal"'}>${mgEsc_(r.no ? 'No se importa' : r.e.length ? r.e.join(', ') : r.w || 'Corregido')}</span></div>
    <div class="fg"><label>Caravana electrónica</label><input id="mg-i${k}" data-k="${k}" data-c="i" value="${mgEsc_(r.i)}" inputmode="numeric"></div><div class="fg"><label>Peso</label><input id="mg-p${k}" data-k="${k}" data-c="p" value="${r.p || ''}" inputmode="decimal"></div>
    <div class="fg"><label>Sexo</label><select id="mg-s${k}" data-k="${k}" data-c="s"><option value="">—</option>${MG_SX_.map(s => `<option${s === r.s ? ' selected' : ''}>${s}</option>`).join('')}</select></div>
    <div><label><input type="checkbox" id="mg-n${k}" data-k="${k}" data-c="no"${r.no ? ' checked' : ''}> No importar</label>${r.pok || r.e.some(x => /^peso raro/.test(x)) ? `<label><input type="checkbox" id="mg-k${k}" data-k="${k}" data-c="pok"${r.pok ? ' checked' : ''}> El peso está bien</label>` : ''}</div></div>`; }).join('')}</div>`;
  const nota = C.falta ? `<p class="helper-text">Los ${fn(C.falta)} con algo por corregir todavía no están sumados.</p>` : '';
  let li = '';
  if (mgDest_(E)) {
    // 3. Destetados y los que quedan al pie
    const L = C.lin, S1 = k => L.reduce((a, l) => a + l[k], 0);
    if (L.length) h += `<div class="panel"><div class="panel-title">Destetados y los que quedan al pie</div>${mgJun_(E) ? '<p class="helper-text">El total se reparte según los terneros al pie de cada rodeo. Si sabés cuántos salieron de cada uno, corregilo.</p>' : ''}
      <div class="tw"><table class="dt"><thead><tr><th>Rodeo</th><th class="tc">Al pie</th><th class="tc">Machos</th><th class="tc">Hembras</th><th class="tc">Destetados</th><th class="tc">Quedan al pie</th><th class="tc">Peso estimado de los que quedan</th></tr></thead><tbody>
      ${L.map((l, k) => `<tr><td><strong>${mgEsc_(l.r.nombre)}</strong></td><td class="tc">${fn(l.pie)}</td><td class="tc">${fn(l.m)}</td><td class="tc">${fn(l.h)}</td><td class="tc">${mgJun_(E) ? `<input type="number" min="0" class="mg-n" id="mg-rep${k}" data-r="${k}" value="${l.tot}">` : fn(l.tot)}</td><td class="tc${l.queda < 0 ? ' mg-mal' : ''}"><strong>${fn(l.queda)}</strong></td>
        <td class="tc">${l.queda > 0 && l.tot > 0 ? `<input type="number" min="0" class="mg-n" id="mg-q${l.r.rodeo_id}" data-q="${l.r.rodeo_id}" value="${mgEsc_(E.resto[l.r.rodeo_id] || '')}" placeholder="kg"> <span class="opt">hoy figura ${l.antes ? fn(l.antes, 1) + ' kg' : 'sin peso'}</span>` : '—'}</td></tr>`).join('')}
      ${L.length > 1 ? `<tr style="font-weight:800;background:var(--bg2)"><td>TOTAL</td><td class="tc">${fn(S1('pie'))}</td><td class="tc">${fn(S1('m'))}</td><td class="tc">${fn(S1('h'))}</td><td class="tc">${fn(S1('tot'))}</td><td class="tc">${fn(S1('queda'))}</td><td></td></tr>` : ''}</tbody></table></div>
      ${S1('queda') > 0 ? '<p class="helper-text">Los que quedan siguen con la madre para el próximo destete. El promedio de los destetados no sirve para ellos, porque primero salen los más pesados.</p>' : ''}${mgJun_(E) && E.rep ? '<button class="btn btn-secondary btn-sm" id="mg-rre">Volver al reparto propuesto</button>' : ''}${nota}</div>`;
    // 4. Cabeza, cuerpo y cola
    h += `<div class="panel"><div class="panel-title">Cabeza, cuerpo y cola según el peso</div><p class="helper-text">Queda como dato de cada animal. Cambiá los kilos de corte si hace falta.</p><div class="mg-2">${C.sx.filter(x => x.a.length).map(x => { const s = x.k === 'm' ? 'Macho' : 'Hembra', K = ['var(--green)', '#b8923a', 'var(--border2)'], g = [0, 1, 2].map(c => x.a.filter(r => mgCl_(E, r) === c));
      return `<div><strong>${x.lab}: ${fn(x.a.length)}, ${fn(x.kg, 1)} kg de promedio</strong>${barras(x.a, q => [2, 1, 0].map(c => [q.filter(r => mgCl_(E, r) === c).length, K[c]]))}
        <div class="mg-k">${g.map((q, c) => `<div><i style="background:${K[c]}"></i>${MG_PARTES_[c]}<b>${fn(q.length)}</b>${q.length ? fn(mgProm_(q)) + ' kg' : '—'}</div>`).join('')}</div>
        <div class="fgrid"><div class="fg"><label>Cabeza, desde (kg)</label><input type="number" step="5" id="mg-c0${x.k}" data-s="${s}" data-j="0" value="${E.cor[s][0]}"></div><div class="fg"><label>Cuerpo, desde (kg)</label><input type="number" step="5" id="mg-c1${x.k}" data-s="${s}" data-j="1" value="${E.cor[s][1]}"></div></div></div>`; }).join('')}</div></div>`;
    // 5. Adónde van
    const rec = orden(rodeosTodos().filter(r => mgActivo_(r) && normAct_(r.actividad) === 'recria')), pr = x => `<div class="fg"><label>Precio por kg, ${x.lab.toLowerCase()} <span class="opt">el del mes, ${fn(x.kg, 1)} kg</span></label><input id="mg-pr${x.k}" data-pr="${x.k}" value="${x.precio || ''}" inputmode="decimal"></div>`;
    h += `<div class="panel"><div class="panel-title">Adónde van</div><div class="mg-r"><label><input type="radio" name="mg-d" id="mg-d2"${E.dos === false ? '' : ' checked'}> Machos y hembras separados</label><label><input type="radio" name="mg-d" id="mg-d1"${E.dos === false ? ' checked' : ''}> Todos a un solo rodeo</label></div>
      <div class="fgrid">${E.dos === false ? `<div class="fg" style="min-width:300px"><label>Rodeo de Recría</label>${sel('mg-du', rec, E.du)}</div>` : `<div class="fg" style="min-width:300px"><label>Rodeo de los machos</label>${sel('mg-dm', rec, E.dm)}</div><div class="fg" style="min-width:300px"><label>Rodeo de las hembras</label>${sel('mg-dh', rec, E.dh)}</div>`}${C.sx.filter(x => x.a.length).map(pr).join('')}</div>
      <p class="helper-text">Si el rodeo no está en la lista, crealo en Configuración, Rodeos, con actividad Recría.</p></div>`;
    li = C.lin.filter(l => l.tot > 0).map(l => `<li>Destete de <b>${mgEsc_(l.r.nombre)}</b>: ${mgPl_(l.m, 'macho')} y ${mgPl_(l.h, 'hembra')}.${l.queda > 0 ? ` Quedan ${fn(l.queda)} al pie${mgNum_(E.resto[l.r.rodeo_id]) ? ', a ' + fn(mgNum_(E.resto[l.r.rodeo_id]), 1) + ' kg estimados' : ''}.` : l.queda === 0 ? ' No queda ninguno al pie.' : ''}</li>`).join('')
      + C.sx.filter(x => x.a.length).map(x => `<li>${mgPl_(x.a.length, x.k === 'm' ? 'macho' : 'hembra')} a <b>${x.d ? mgEsc_(mgNombre_(x.d)) : '…'}</b>, con ${fn(x.kg, 1)} kg de promedio y a $${fn(x.precio)} el kilo.</li>`).join('');
  } else {
    // Pesada común
    const g = C.ok.filter(r => r.gd !== null && r.gd !== undefined), si = C.ok.filter(r => r.p >= E.corte);
    h += `<div class="panel"><div class="panel-title">Resultado de la pesada</div><div class="mg-k"><div>Cabezas pesadas<b>${fn(C.ok.length)}</b>${C.rod ? 'de ' + fn(C.hay) + ' que tiene el rodeo' : ''}</div><div>Peso promedio<b>${fn(C.kg, 1)} kg</b>${C.ok.length ? 'de ' + fn(Math.min(...C.ok.map(r => r.p))) + ' a ' + fn(Math.max(...C.ok.map(r => r.p))) + ' kg' : ''}</div><div>Ganancia por día<b>${g.length ? fn(g.reduce((t, r) => t + r.gd, 0) / g.length, 2) + ' kg' : '—'}</b>${g.length ? 'desde la pesada anterior' : 'sin pesada anterior'}</div></div>${nota}
      ${C.mans.length ? `<div class="fg" style="max-width:560px"><label>Esta pesada, ¿ya la habías cargado a mano?</label><select id="mg-man">${C.mans.map(p => `<option value="${p.pesada_id}"${p === C.man ? ' selected' : ''}>Sí, es la del ${fd(p.fecha)}: ${fn(p.cantidad)} cabezas a ${fn(p.peso_prom_kg, 1)} kg${/estimad/i.test(p.observacion || '') ? ' (estimado)' : ''}</option>`).join('')}<option value="otra"${C.man ? '' : ' selected'}>No, es otra pesada</option></select></div><p class="helper-text">${C.man ? 'La que cargaste a mano queda igual y no se repite. La planilla le suma el peso de cada caravana.' : 'Se va a grabar una pesada nueva del rodeo.'}</p>${C.man && Math.abs(Number(C.man.peso_prom_kg) - C.kg) > C.kg * .03 ? `<p class="mg-mal">La cargada a mano dice ${fn(C.man.peso_prom_kg, 1)} kg de promedio y la planilla, ${fn(C.kg, 1)} kg. Fijate que sea la misma.</p>` : ''}` : ''}
      ${C.resto > 0 ? `<div class="fgrid"><div class="fg" style="min-width:300px"><label>Peso estimado de los ${fn(C.resto)} que no se pesaron</label><input type="number" min="0" id="mg-rp" value="${mgEsc_(E.resto.pes || (C.kgResto || ''))}" placeholder="kg"></div></div><p class="helper-text">Con eso, el rodeo entero queda en ${C.kgResto ? fn(C.kgRod, 1) + ' kg' : '…'} de promedio.</p>` : ''}</div>`;
    if (C.ok.length) h += `<div class="panel"><div class="panel-title">Para analizar</div>${carAnalisisHtml_(carAnalizar_(C.ok, E.min, r => r.u ? r.u.gdm : null), true)}</div>`;
    if (C.hist && (C.faltan.length || C.nuevas.length)) {
      const cam = GAN.tiene('cambios_caravana'), fal = C.faltan.slice().sort((a, b) => (a.l || a.i).localeCompare(b.l || b.i));
      h += `<div class="panel"><div class="panel-title">Caravanas que no coinciden con la pasada anterior</div>
        ${C.nuevas.length ? `<p><b>${C.nuevas.length === 1 ? '1 aparece' : fn(C.nuevas.length) + ' aparecen'} por primera vez.</b>${cam && C.faltan.length ? ' Si a alguno le cambiaron la caravana, elegí cuál tenía antes y conserva su historia.' : ''}</p>${cam && C.faltan.length ? `<div class="tw" style="max-height:320px;overflow:auto"><table class="dt"><thead><tr><th>Caravana nueva</th><th class="tc">Peso</th><th>¿Tenía otra antes?</th></tr></thead><tbody>${C.nuevas.map(x => { const k = x.i || mgVis_(x.l); return `<tr><td><strong>${mgEsc_(x.l || x.i)}</strong></td><td class="tc">${fn(x.p, 1)}</td><td><select id="mg-cc${mgEsc_(k)}" data-cc="${mgEsc_(k)}"><option value="">No, es un animal nuevo en el rodeo</option>${fal.map(u => `<option value="${u.id}"${String(E.camb[k]) === String(u.id) ? ' selected' : ''}>${mgEsc_(u.l || u.i)}, ${fn(u.peso, 1)} kg el ${fd(u.fecha)}</option>`).join('')}</select></td></tr>`; }).join('')}</tbody></table></div>` : `<p>${C.nuevas.slice(0, 20).map(x => mgEsc_(x.l || x.i)).join(', ')}${C.nuevas.length > 20 ? ' y ' + (C.nuevas.length - 20) + ' más' : ''}.</p>`}` : ''}
        ${C.faltan.length ? `<p><b>${C.faltan.length === 1 ? '1 estaba y no apareció' : fn(C.faltan.length) + ' estaban y no aparecieron'}:</b> ${fal.slice(0, 40).map(u => mgEsc_(u.l || u.i)).join(', ')}${fal.length > 40 ? ' y ' + (fal.length - 40) + ' más' : ''}. Pueden haberse vendido, muerto, pasado a otro rodeo, no haberse pesado o haber perdido la caravana.</p>` : ''}</div>`;
    }
    if (C.ok.length) h += `<div class="panel"><div class="panel-title">Cuántos llegan a un peso</div>${barras(C.ok, q => [[q.filter(r => r.p < E.corte).length, 'var(--border2)'], [q.filter(r => r.p >= E.corte).length, 'var(--green)']])}<div class="fgrid" style="align-items:end"><div class="fg"><label>Desde (kg)</label><input type="number" step="10" id="mg-corte" value="${E.corte}"></div><p style="flex:1 1 260px"><b>${mgPl_(si.length, 'animal').replace('animals', 'animales')}</b> con ${fn(E.corte)} kg o más${si.length ? ', de ' + fn(mgProm_(si), 1) + ' kg de promedio' : ''}. Con menos, ${fn(C.ok.length - si.length)}.</p></div></div>`;
    const ot = Object.keys(C.otros || {}); if (ot.length) h += `<div class="panel"><div class="panel-title">Animales que figuraban en otro rodeo</div>${ot.map(id => `<p><b>${mgEsc_(rodeoNombre(id))}</b>, ${fn(C.otros[id].length)}: ${C.otros[id].slice(0, 12).map(mgEsc_).join(', ')}${C.otros[id].length > 12 ? ' y ' + (C.otros[id].length - 12) + ' más' : ''}.</p>`).join('')}<p class="helper-text">Al importar, esas caravanas pasan a este rodeo. El stock no cambia: si de verdad se cruzaron, cargá el traslado en Movimientos.</p></div>`;
    li = C.man ? `<li>La pesada de <b>${mgEsc_(mgNombre_(C.rod))}</b> del ${fd(C.man.fecha)} ya está cargada a mano: queda como está.</li>` : `<li>Pesada de <b>${C.rod ? mgEsc_(mgNombre_(C.rod)) : '…'}</b>${E.fecha ? ', del ' + fd(E.fecha) : ''}: ${fn(C.cab)} cabezas a ${C.resto > 0 && !C.kgResto ? '…' : fn(C.kgRod, 1)} kg de promedio${C.resto > 0 ? ` (${fn(C.ok.length)} pesadas y ${fn(C.resto)} estimadas)` : ''}.</li>`;
    li += `${(C.camb || []).map(c => `<li>Cambio de caravana: ${mgEsc_(c.u.l || c.anterior)} pasa a ser <b>${mgEsc_(c.nueva)}</b>.</li>`).join('')}`;
  }
  const sc = C.ok.filter(r => !r.i && !mgVis_(r.l)).length;
  li += `<li>El peso de ${fn(C.ok.length - sc)} caravanas${sc ? '; ' + fn(sc) + ' sin identificar' : ''}.</li>`;
  h += `<div class="panel"><div class="panel-title">Qué se va a grabar</div>${C.conf.length ? `<div class="mg-av" style="display:block"><b>Fijate antes de seguir</b><ul>${C.conf.map(t => `<li>${mgEsc_(t)}</li>`).join('')}</ul><label><input type="checkbox" id="mg-conf"${E.conf ? ' checked' : ''}> Lo revisé y está bien</label></div>` : ''}<ul>${li}</ul>
    <p>${C.camp ? 'Campaña ' + mgEsc_(C.camp.nombre) + '.' : ''}</p><button class="btn btn-primary" id="mg-ok"${C.falta || C.traba ? ' disabled' : ''}>Confirmar e importar</button> <span class="${C.falta || C.traba ? 'mg-mal' : ''}">${C.falta ? (C.falta === 1 ? 'Falta corregir 1 animal.' : 'Falta corregir ' + fn(C.falta) + ' animales.') : mgEsc_(C.traba)}</span></div>`;
  h += `<div class="panel"><div class="panel-title">Animales</div><div class="fgrid" style="align-items:end"><div class="fg"><label>Buscar caravana</label><input id="mg-bus" value="${mgEsc_(E.q)}"></div><button class="btn btn-secondary btn-sm" id="mg-ver">${E.ver ? 'Ver menos' : 'Ver todos'}</button></div><div id="mg-li"></div></div>`;
  return h;
}
function mgLista_(E, C) {
  const el = document.getElementById('mg-li'); if (!el) return;
  const a = C.ok.filter(r => (r.l + ' ' + r.i).toLowerCase().includes(E.q.toLowerCase())).sort((x, y) => y.p - x.p), m = E.ver ? a : a.slice(0, 10), de = mgDest_(E);
  el.innerHTML = `<div class="tw"><table class="dt"><thead><tr><th>Caravana</th><th>Electrónica</th><th>Sexo</th><th class="tc">Peso</th><th class="tc">${de ? 'Parte' : 'kg por día'}</th></tr></thead><tbody>${m.map(r => `<tr><td>${mgEsc_(r.l || '—')}</td><td>${mgEsc_(r.i || '—')}</td><td>${r.s || '—'}</td><td class="tc">${fn(r.p, 1)}</td><td class="tc">${de ? MG_PARTES_[mgCl_(E, r)] : r.gd == null ? '—' : fn(r.gd, 2)}</td></tr>`).join('')}</tbody></table></div><p class="helper-text">${fn(m.length)} de ${fn(a.length)}, del más pesado al más liviano.</p>`;
}
function mgHistorial_() {
  const l = (S.cache.manga || []).slice().sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)) || b.manga_id - a.manga_id);
  return `<div class="panel"><div class="panel-title">Planillas importadas</div>${!l.length ? '<p class="helper-text">Todavía no hay ninguna.</p>' : `<div class="tw"><table class="dt"><thead><tr><th>Fecha</th><th>Pasada</th><th>Rodeo</th><th>Planilla</th><th class="tc">Animales</th><th class="tc">Peso prom.</th><th></th></tr></thead><tbody>${l.map(m => `<tr><td>${fd(m.fecha)}</td><td>${mgEsc_(m.tipo)}</td><td>${m.rodeo_id ? mgEsc_(rodeoNombre(m.rodeo_id)) : 'Todos, ' + mgEsc_(campoNombre(m.campo_id))}</td><td>${mgEsc_(m.archivo)}</td><td class="tc">${fn(m.cantidad)}</td><td class="tc">${fn(m.peso_prom_kg, 1)} kg</td><td style="white-space:nowrap">${m.tipo === 'Pesada' ? `<button class="btn btn-secondary btn-sm" data-ver="${m.manga_id}">Analizar</button> ` : ''}<button class="btn btn-secondary btn-sm" data-des="${m.manga_id}">Deshacer</button></td></tr>`).join('')}</tbody></table></div>`}</div>${mgVer_()}`;
}
// n12 -- el análisis de una pesada ya importada
function mgVer_() {
  const m = (S.cache.manga || []).find(x => String(x.manga_id) === String(S._mgVer)); if (!m) return '';
  const u = mgUltimas_(m.fecha, m), f = (S.cache.manga_animales || []).filter(a => String(a.manga_id) === String(m.manga_id)).map(a => ({ l: a.visual, i: a.caravana, p: Number(a.peso) || 0, gd: a.gdm === '' || a.gdm == null ? null : Number(a.gdm), pa: Number(a.peso_ant) || null, di: Number(a.dias) || null }));
  return `<div class="panel" id="mg-ver-p"><div class="panel-title">Análisis de ${mgEsc_(rodeoNombre(m.rodeo_id))}, ${fd(m.fecha)}</div>${carAnalisisHtml_(carAnalizar_(f, 0, r => { const x = mgUlt_(u, r.i, r.l); return x ? x.gdm : null; }), false)}<button class="btn btn-secondary btn-sm" data-ver="">Cerrar</button></div>`;
}
function buildManga() {
  const E = mgEstado_();
  let h = `<style>#mg-v ul{margin:6px 0 10px;padding-left:20px}.mg-r label,.mg-av label{display:inline-block;margin:4px 18px 8px 0;font-size:14px}.mg-av{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(0,1.3fr) 90px 120px 150px;gap:12px;align-items:end;background:var(--bg2);border-radius:10px;padding:10px 14px;margin:8px 0}.mg-av.ok{opacity:.65}.mg-av .fg{min-width:0;margin:0}.mg-av .fg label{display:block;margin:0 0 4px;font-size:12px}.mg-av .fg input,.mg-av .fg select{width:100%;min-width:0}.mg-mal{color:var(--clay-text);font-weight:700}
    .mg-2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:28px}.mg-h{display:flex;align-items:end;gap:3px;height:140px;border-bottom:1px solid var(--border2);margin-top:8px}.mg-h i{flex:1;border-radius:3px 3px 0 0}.mg-x{display:flex;gap:3px;font-size:12px;color:var(--text2)}.mg-x span{flex:1;text-align:center;white-space:nowrap}
    .mg-k{display:flex;flex-wrap:wrap;gap:16px;margin:12px 0;font-size:13px;color:var(--text2)}.mg-k div{flex:1;min-width:90px}.mg-k b{display:block;font-size:22px;line-height:1.2;color:var(--text)}.mg-k i{display:inline-block;width:11px;height:11px;border-radius:3px;margin-right:5px}.mg-n{width:90px;text-align:right;padding:6px 8px}
    @media(max-width:760px){.mg-2,.mg-av{grid-template-columns:minmax(0,1fr)}}</style><div class="page-header"><div class="page-title">Planilla de la balanza</div></div>`;
  if (!GAN.tiene('manga')) return h + '<div class="panel"><p>Para usar esta pantalla falta correr el <b>Paso 43</b> en Supabase. Después, volvé a entrar a Ganadería.</p></div>';
  h += `<div class="panel"><div class="fgrid"><div class="fg"><label>Pasada por la manga</label><select id="mg-pas"><option value="Destete"${mgDest_(E) ? ' selected' : ''}>Destete de terneros</option><option value="Pesada"${mgDest_(E) ? '' : ' selected'}>Pesada de un rodeo</option></select></div><div class="fg" style="min-width:300px"><label>Planilla de Tru-Test (.csv)</label><input type="file" id="mg-arc" accept=".csv,.txt"></div></div>
    <p class="helper-text" id="mg-msg">${E.filas ? `<b>${mgEsc_(E.nombre)}</b>: ${fn(E.filas.length)} animales leídos.` : 'Subila tal como sale de la balanza, sin abrirla en Excel. Si el nombre del archivo dice el rodeo, se elige solo.'}</p></div><div id="mg-v"></div>`;
  return h + mgHistorial_();
}
function mgPintar_() {
  const E = mgEstado_(), v = document.getElementById('mg-v'); if (!v || !E.filas) return;
  const ya = (S.cache.manga || []).find(m => String(m.huella) === E.huella);
  if (ya) { v.innerHTML = `<div class="panel"><p class="mg-mal">Esta planilla ya está importada, con fecha ${fd(ya.fecha)}. Si hay que corregirla, tocá «Deshacer» acá abajo y volvé a subirla.</p></div>`; return; }
  E._C = mgCalcular_(E); v.innerHTML = mgCuerpo_(E, E._C); mgLista_(E, E._C);
}
async function mgGrabar_(E) {
  const C = mgCalcular_(E); if (C.falta || C.traba) { mgPintar_(); return; }
  const de = mgDest_(E), arch = 'Planilla ' + E.nombre, rodD = r => (r.s === 'Macho' ? C.sx[0] : C.sx[1]).d.rodeo_id;
  const body = { tipo: E.pas, fecha: E.fecha, campana_id: C.camp.campana_id, campo_id: mgJun_(E) ? E.campo : fdHacCampoDeRodeo_(E.uno), rodeo_id: mgJun_(E) ? '' : E.uno, archivo: E.nombre, huella: E.huella, peso_prom_kg: mgR1_(mgProm_(C.ok)), cortes: de ? JSON.stringify(E.cor) : '', observacion: '', destetes: [], pesadas: [],
    animales: C.ok.map(r => ({ caravana: r.i, visual: r.l, sexo: r.s, peso: r.p, gdm: de ? null : r.gd, peso_ant: de ? '' : r.pa, dias: de ? '' : r.di, parte: de ? MG_PARTES_[mgCl_(E, r)] : '', rodeo_id: de ? rodD(r) : E.uno, rodeo_origen_id: de && !mgJun_(E) ? E.uno : '' })) };
  if (de) C.lin.filter(l => l.tot > 0).forEach(l => {
    C.sx.forEach(x => { const n = x.k === 'm' ? l.m : l.h; if (n) body.destetes.push({ rodeo_id: l.r.rodeo_id, machos: x.k === 'm' ? n : 0, hembras: x.k === 'h' ? n : 0, peso_prom_kg: x.kg, precio_kg: x.precio, rodeo_terneros_id: l.t.rodeo_id, campo_origen_id: l.t.campo_id, rodeo_destino_id: x.d.rodeo_id, campo_destino_id: x.d.campo_id, observacion: arch + (mgJun_(E) ? ' — rodeo estimado' : '') }); });
    if (l.queda > 0) body.pesadas.push({ rodeo_id: l.t.rodeo_id, campo_id: l.t.campo_id, cantidad: l.queda, peso_prom_kg: mgNum_(E.resto[l.r.rodeo_id]), observacion: 'Estimado: quedaron al pie después del destete' });
  });
  else if (C.man) { body.a_mano = true; body.observacion = 'Pesada cargada a mano el ' + fd(C.man.fecha) + ' [pid:' + C.man.pesada_id + ']'; }
  else body.pesadas.push({ rodeo_id: E.uno, campo_id: C.rod.campo_id, cantidad: C.cab, peso_prom_kg: C.kgRod, observacion: arch + (C.resto > 0 ? ' — ' + C.ok.length + ' pesadas a ' + fn(C.kg, 1) + ' kg y ' + C.resto + ' estimadas a ' + fn(C.kgResto, 1) + ' kg' : '') });
  if (!de) body.cambios = (C.camb || []).map(c => ({ anterior: c.anterior, nueva: c.nueva, motivo: 'Cambio visto en la pesada' }));
  await apiCall('importarManga', { body });
}
async function mgRefrescar_() {
  ['destetes', 'movimientos', 'pesadas', 'manga', 'manga_animales', 'cambios_caravana'].forEach(invalidateCache);
  await Promise.all(['destetes', 'movimientos', 'pesadas', 'manga', 'manga_animales', 'cambios_caravana'].map(e => loadEntity(e, true)));
  S.stock = null; await loadStock(); S.dashboard = null; S.margenBruto = null; S._resultCria = null; S._resultRecria = null; S._resultEng = null; S.resumenRecria = null;
}
function attachMangaEvents() {
  const E = mgEstado_(), v = document.getElementById('mg-v'); if (!v) return;
  mgPintar_();
  document.getElementById('mg-pas').onchange = e => { E.pas = e.target.value; if (E.filas) mgProponer_(E); mgPintar_(); };
  document.getElementById('mg-arc').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const b = await f.arrayBuffer(); let t; try { t = new TextDecoder('utf-8', { fatal: true }).decode(b); } catch (x) { t = new TextDecoder('windows-1252').decode(b); }
      Object.assign(E, mgLeer_(t, f.name.replace(/\.(csv|txt)$/i, '')), { campo: '' }); mgProponer_(E); render();
    } catch (err) { toast(err.message, 'err'); }
  };
  v.onchange = e => {
    const t = e.target, d = t.dataset;
    if (t.id === 'mg-bus') return;
    if (d.k) { const r = E.filas[d.k]; r.toc = true; r[d.c] = t.type === 'checkbox' ? t.checked : d.c === 'p' ? mgNum_(t.value) : d.c === 'i' ? mgCaravana_(t.value) : t.value; }
    else if (d.s) { const c = E.cor[d.s]; c[d.j] = +t.value || 0; if (c[0] < c[1]) c[1 - d.j] = c[d.j]; }
    else if (d.r) E.rep = E._C.lin.map((l, k) => Math.max(0, Math.round(+document.getElementById('mg-rep' + k).value || 0)));
    else if (d.q) E.resto[d.q] = t.value; else if (d.pr) E.precio[d.pr] = t.value;
    else if (t.id === 'mg-conf') E.conf = t.checked;
    else if (t.id === 'mg-man') { E.man = { k: E.uno + '|' + E.fecha, v: t.value }; E.conf = false; }
    else if (t.id === 'mg-rp') E.resto.pes = t.value; else if (t.id === 'mg-min') E.min = mgNum_(t.value); else if (d.cc) E.camb[d.cc] = t.value; else if (t.id === 'mg-corte') E.corte = +t.value || 0;
    else if (t.id === 'mg-fecha') { E.fecha = t.value; E.rep = null; E.conf = false; } else if (t.id === 'mg-campo' || t.id === 'mg-cat') {
      if (t.id === 'mg-cat') E.cat = t.value; else { E.campo = t.value; E.cat = ''; E.rep = null; }
      const u = E.uno && fdHacRodeo_(E.uno); if (u && (String(u.campo_id) !== String(E.campo) || (E.cat && mgCat_(u) !== E.cat))) { E.uno = ''; E.resto = {}; E.dice = ''; }
      E.conf = false;
    }
    else if (t.id === 'mg-rodeo') { E.uno = t.value; E.dice = ''; E.conf = false; E.resto = {}; } else if (t.id === 'mg-jun') { E.modo = t.checked ? 'jun' : 'uno'; E.rep = null; E.conf = false; }
    else if (t.name === 'mg-d') E.dos = t.id === 'mg-d2'; else if (/^mg-d[mhu]$/.test(t.id)) E[t.id.slice(3)] = t.value; else return;
    const id = t.id; mgPintar_(); const f = document.getElementById(id); if (f) f.focus({ preventScroll: true });
  };
  v.oninput = e => { if (e.target.id === 'mg-bus') { E.q = e.target.value; mgLista_(E, E._C); } };
  v.onclick = async e => {
    const id = e.target.id;
    if (id === 'mg-ver') { E.ver = !E.ver; mgPintar_(); } else if (id === 'mg-rre') { E.rep = null; mgPintar_(); }
    else if (id === 'mg-ok') {
      e.target.disabled = true; e.target.textContent = 'Grabando…';
      try { await mgGrabar_(E); const p = E.pas; S._manga = { pas: p, modo: E.modo, filas: null, dm: E.dm, dh: E.dh, du: E.du, dos: E.dos }; toast('✓ Planilla importada', 'ok'); await mgRefrescar_(); S._mgVer = p === 'Pesada' ? Math.max(...S.cache.manga.map(m => Number(m.manga_id))) : ''; render(); }
      catch (err) { toast(err.message, 'err'); mgPintar_(); }
    }
  };
  document.querySelectorAll('[data-ver]').forEach(b => { b.onclick = () => { S._mgVer = b.dataset.ver; render(); const p = document.getElementById('mg-ver-p'); if (p) p.scrollIntoView({ block: 'start' }); }; });
  document.querySelectorAll('[data-des]').forEach(b => { b.onclick = async () => {
    const m = (S.cache.manga || []).find(x => String(x.manga_id) === b.dataset.des); if (!m) return;
    if (!confirm('¿Deshacer la importación de «' + m.archivo + '»?\n\nSe borran ' + (m.tipo === 'Destete' ? 'el destete, su pase a Recría y el peso estimado de los que quedaron al pie' : /\[pid:/.test(m.observacion || '') ? 'solo los pesos por caravana; la pesada que cargaste a mano queda' : 'la pesada') + (/\[pid:/.test(m.observacion || '') ? '.' : ', y el peso de los ' + m.cantidad + ' animales.'))) return;
    b.disabled = true;
    try { await apiCall('deshacerManga', { body: { manga_id: m.manga_id } }); toast('Importación deshecha', 'ok'); await mgRefrescar_(); render(); } catch (err) { toast(err.message, 'err'); b.disabled = false; }
  }; });
}
