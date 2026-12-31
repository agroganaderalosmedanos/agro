// ══ n12 -- CAMBIO DE CARAVANA (Crist, 31/12/2026) ═══════════════════════════
// Cuando a un animal se le cambia la caravana se anota cuál reemplaza a cuál, para
// no perder su historia. Todos los números de un animal llevan a la misma raíz.
const CAR_MOTIVOS_ = ['Se perdió', 'Se rompió o no lee', 'Pasó de ND a chip', 'Estaba mal cargada', 'Otro'];
const carNum_ = t => { const c = mgCaravana_(String(t || '').toUpperCase().replace(/[^A-Z0-9]/g, '')); return c; };
const carBien_ = c => /^\d{15}$/.test(c) || !!mgVis_(c);
function carRaiz_() {
  const s = S.cache.cambios_caravana || []; if (carRaiz_.s === s) return carRaiz_.f;
  const de = {}; s.forEach(c => { de[c.nueva] = c.anterior; });
  carRaiz_.s = s; carRaiz_.f = n => { let i = 0; while (n && de[n] && i++ < 50) n = de[n]; return n; }; return carRaiz_.f;
}
// Todos los números conocidos: los de las pesadas, los del listado y los reemplazados
function carConocidas_() {
  const k = new Set(); (S.cache.manga_animales || []).forEach(a => { if (a.caravana) k.add(a.caravana); if (mgVis_(a.visual)) k.add(mgVis_(a.visual)); });
  (S.cache.animales || []).forEach(a => k.add(mgCaravana_(a.caravana))); (S.cache.cambios_caravana || []).forEach(c => { k.add(c.anterior); k.add(c.nueva); }); return k;
}
function carControl_(ant, nue) {
  if (!carBien_(ant)) return 'La caravana anterior no está completa: son 15 números, o la ND entera (ND633L574).';
  if (!carBien_(nue)) return 'La caravana nueva no está completa: son 15 números, o la ND entera.';
  if (ant === nue) return 'Las dos caravanas son la misma.';
  const l = S.cache.cambios_caravana || [], r = carRaiz_();
  if (l.some(c => c.nueva === nue)) return 'La caravana nueva ya reemplaza a otra: ' + l.find(c => c.nueva === nue).anterior + '.';
  if (l.some(c => c.anterior === ant)) return 'La caravana anterior ya fue reemplazada por ' + l.find(c => c.anterior === ant).nueva + '. Poné esa como anterior.';
  if (r(ant) === r(nue)) return 'Esas dos caravanas ya son del mismo animal.';
  return '';
}
function buildCambioCaravana() {
  let h = '<div class="page-header"><div class="page-title">Cambio de caravana</div></div>';
  if (!GAN.tiene('cambios_caravana')) return h + '<div class="panel"><p>Para usar esta pantalla falta correr el <b>Paso 44</b> en Supabase. Después, volvé a entrar a Ganadería.</p></div>';
  const E = S._car || (S._car = { fecha: today(), ant: '', nue: '', mot: CAR_MOTIVOS_[0], obs: '' }), l = (S.cache.cambios_caravana || []).slice().sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)) || b.cambio_id - a.cambio_id);
  h += `<div class="panel"><div class="panel-title">Anotar un cambio</div><p class="helper-text">El animal conserva sus pesadas y su rodeo con la caravana nueva. Si el cambio se hizo en una pesada, también lo podés anotar al importar la planilla.</p>
    <div class="fgrid"><div class="fg"><label>Fecha</label><input type="date" id="car-fecha" value="${E.fecha}"></div><div class="fg"><label>Caravana anterior</label><input id="car-ant" value="${mgEsc_(E.ant)}" placeholder="ND633L574 o los 15 números"></div><div class="fg"><label>Caravana nueva</label><input id="car-nue" value="${mgEsc_(E.nue)}" placeholder="Los 15 números"></div>
      <div class="fg"><label>Motivo</label><select id="car-mot">${CAR_MOTIVOS_.map(m => `<option${m === E.mot ? ' selected' : ''}>${m}</option>`).join('')}</select></div><div class="fg"><label>Observación <span class="opt">(opcional)</span></label><input id="car-obs" value="${mgEsc_(E.obs)}"></div></div><p id="car-dice" class="helper-text"></p><button class="btn btn-primary" id="car-ok">Guardar el cambio</button></div>
    <div class="panel"><div class="panel-title">Cambios anotados</div>${!l.length ? '<p class="helper-text">Todavía no hay ninguno.</p>' : `<div class="tw"><table class="dt"><thead><tr><th>Fecha</th><th>Anterior</th><th>Nueva</th><th>Rodeo</th><th>Motivo</th><th></th></tr></thead><tbody>${l.map(c => `<tr><td>${fd(c.fecha)}</td><td>${mgEsc_(c.anterior)}</td><td><strong>${mgEsc_(c.nueva)}</strong></td><td>${c.rodeo_id ? mgEsc_(rodeoNombre(c.rodeo_id)) : '—'}</td><td>${mgEsc_(c.motivo)}${c.observacion ? `<br><small>${mgEsc_(c.observacion)}</small>` : ''}</td><td><button class="btn btn-secondary btn-sm" data-cb="${c.cambio_id}">Borrar</button></td></tr>`).join('')}</tbody></table></div>`}</div>`;
  return h;
}
function attachCambioCaravana() {
  const g = i => document.getElementById('car-' + i); if (!g('ok')) return; const E = S._car;
  const u = mgUltimas_(today()), busca = n => mgUlt_(u, n, '');
  const decir = () => { E.fecha = g('fecha').value; E.ant = carNum_(g('ant').value); E.nue = carNum_(g('nue').value); E.mot = g('mot').value; E.obs = g('obs').value.trim();
    const a = E.ant && busca(E.ant); g('dice').textContent = !E.ant ? '' : a ? `Última pasada de la anterior: ${fd(a.fecha)}, ${fn(a.peso, 1)} kg, ${rodeoNombre(a.rodeo)}.` : carConocidas_().has(E.ant) ? 'La anterior está en el listado, sin pesadas todavía.' : carBien_(E.ant) ? 'La anterior no figura en ninguna pesada ni en el listado. Fijate que esté bien escrita.' : ''; };
  ['fecha', 'ant', 'nue', 'mot', 'obs'].forEach(i => { g(i).onchange = decir; }); decir();
  g('ok').onclick = async () => {
    decir(); const mal = !E.fecha || E.fecha > today() ? 'Revisá la fecha.' : carControl_(E.ant, E.nue); if (mal) { toast(mal, 'err'); return; }
    const a = busca(E.ant); if (!a && !carConocidas_().has(E.ant) && !confirm('La caravana ' + E.ant + ' no figura en ninguna pesada ni en el listado. ¿Guardás el cambio igual?')) return;
    g('ok').disabled = true;
    try { await apiCall('create', { body: { entity: 'cambios_caravana', data: { fecha: E.fecha, anterior: E.ant, nueva: E.nue, rodeo_id: a ? a.rodeo : '', motivo: E.mot, observacion: E.obs } } }); S._car = null; await loadEntity('cambios_caravana', true); toast('✓ Cambio guardado', 'ok'); render(); } catch (err) { toast(err.message, 'err'); g('ok').disabled = false; }
  };
  document.querySelectorAll('[data-cb]').forEach(b => { b.onclick = async () => { const c = S.cache.cambios_caravana.find(x => String(x.cambio_id) === b.dataset.cb); if (!c || !confirm(`¿Borrar el cambio de ${c.anterior} por ${c.nueva}?\n\nVuelven a figurar como dos animales distintos.`)) return; try { await apiCall('delete', { body: { entity: 'cambios_caravana', id: c.cambio_id } }); await loadEntity('cambios_caravana', true); toast('Cambio borrado', 'ok'); render(); } catch (err) { toast(err.message, 'err'); } }; });
}

// ══ n12 -- QUÉ MIRAR EN UNA PESADA ══════════════════════════════════════════
// filas: { l, i, p (peso), gd (kg por día), pa (peso anterior), di (días) }. min: kg por día para avisar.
// ant: la pasada anterior de cada animal, para ver si repite. faltan: los que estaban y no aparecieron.
function carAnalizar_(filas, min, reps) {
  const g = filas.filter(r => r.gd != null), prom = g.length ? g.reduce((t, r) => t + r.gd, 0) / g.length : null, di = g.map(r => r.di).filter(x => x > 0).sort((a, b) => a - b), dias = di.length ? di[di.length >> 1] : null;
  const m = min > 0 ? min : prom > 0 ? Math.max(.2, Math.round(prom / 2 * 10) / 10) : .3;
  const baja = g.filter(r => r.gd < 0), poco = g.filter(r => r.gd >= 0 && r.gd < m), av = [];
  if (g.length && dias != null && dias < 15) av.push(`Pasaron solo ${dias} días desde la pesada anterior. En tan poco tiempo la diferencia puede ser el llenado (comido o encerrado) y no engorde: no saques conclusiones animal por animal.`);
  if (g.length >= 5 && baja.length > g.length * .5) av.push(`Bajaron ${fn(baja.length)} de ${fn(g.length)}. Cuando baja más de la mitad, la causa suele ser común a todos: horas de encierre antes de pesar, un cambio de comida, falta de agua o la balanza mal en cero.`);
  else if (baja.length) av.push(`${baja.length === 1 ? 'Bajó 1 animal' : `Bajaron ${fn(baja.length)} animales`} mientras el resto engordó: conviene mirarlos uno por uno (enfermedad, patas, dientes o que no los dejen comer).`);
  if (g.length >= 5 && baja.length <= g.length * .5 && poco.length > g.length * .4) av.push(`${fn(poco.length)} de ${fn(g.length)} engordaron poco. Con tantos, mirá primero la comida y el espacio de comedero.`);
  const lista = baja.concat(poco).sort((a, b) => a.gd - b.gd).map(r => ({ r, t: r.gd < 0 ? 'Bajó de peso' : 'Engordó poco', rep: !!(reps && reps(r) != null && reps(r) < m) }));
  if (lista.some(x => x.rep)) av.push(`${fn(lista.filter(x => x.rep).length)} ya venían mal en la pesada anterior: son los primeros para revisar o para sacar del rodeo.`);
  return { g, prom, dias, m, baja, poco, av, lista };
}
function carAnalisisHtml_(A, conMin) {
  if (!A.g.length) return `<p class="helper-text">No hay pesada anterior de estos animales, así que todavía no se puede ver cuánto engordó cada uno. Desde la próxima, sí.</p>`;
  return `<div class="mg-k"><div>Ganancia promedio<b>${fn(A.prom, 2)} kg por día</b>${A.dias ? 'en ' + fn(A.dias) + ' días' : ''}</div><div>Bajaron de peso<b>${fn(A.baja.length)}</b>de ${fn(A.g.length)}</div><div>Engordaron poco<b>${fn(A.poco.length)}</b>menos de ${fn(A.m, 2)} kg por día</div></div>
    ${conMin ? `<div class="fgrid"><div class="fg" style="max-width:260px"><label>Avisar si engordan menos de (kg por día)</label><input id="mg-min" value="${String(A.m).replace('.', ',')}" inputmode="decimal"></div></div>` : ''}
    ${A.av.length ? `<ul>${A.av.map(t => `<li>${mgEsc_(t)}</li>`).join('')}</ul>` : A.lista.length ? '<p>El rodeo viene parejo. Estos son los que engordaron menos:</p>' : '<p>No hay nada que llame la atención.</p>'}
    ${A.lista.length ? `<div class="tw" style="max-height:420px;overflow:auto"><table class="dt"><thead><tr><th>Caravana</th><th class="tc">Peso anterior</th><th class="tc">Peso</th><th class="tc">Diferencia</th><th class="tc">kg por día</th><th>Qué pasó</th></tr></thead><tbody>${A.lista.map(({ r, t, rep }) => `<tr><td><strong>${mgEsc_(r.l || r.i || '—')}</strong></td><td class="tc">${r.pa ? fn(r.pa, 1) : '—'}</td><td class="tc">${fn(r.p, 1)}</td><td class="tc">${r.pa ? (r.p > r.pa ? '+' : '') + fn(r.p - r.pa, 1) : '—'}</td><td class="tc">${fn(r.gd, 2)}</td><td><span class="${r.gd < 0 ? 'mg-mal' : ''}">${t}</span>${rep ? ', y ya venía mal' : ''}</td></tr>`).join('')}</tbody></table></div>` : ''}`;
}
