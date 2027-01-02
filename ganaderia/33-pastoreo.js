// ══ n19 -- PASTOREO (Crist, 01/01/2027) ═════════════════════════════════════
// El costo del pasto se calcula solo: lo que costó cada lote (órdenes de trabajo de
// Agricultura) repartido entre los rodeos que entraron, por cabezas y días. No se carga
// nada acá. Hasta el 30/4/2027 es solo para comparar: no entra al margen.
// La tabla y la función las crea el Paso 51.
const PA_ACT_ = [['Cría', '#2c7437'], ['Recría', '#d99a2b'], ['Terminación', '#7f8fa6']], PA_AUTO_ = '2027-05-01';
const paAct_ = a => a === 'Engorde' ? 'Terminación' : a, paDia_ = f => Math.round(Date.parse(String(f).slice(0, 10) + 'T00:00:00Z') / 864e5), paFe_ = d => new Date(d * 864e5).toISOString().slice(0, 10);
const paU_ = v => 'u$s ' + fn(Math.round(v)), paS_ = (a, f) => a.reduce((t, x) => t + (Number(f ? f(x) : x) || 0), 0);

async function paCargar_() {
  GAN.viejo();
  await Promise.all(['cambios_lote', 'campanas'].map(e => loadEntity(e, true).catch(() => { S.cache[e] = S.cache[e] || []; })));
  S.stock = null; await loadStock().catch(() => {});
  try { S.pasto = await GAN.pastoreo(); S.pastoErr = ''; } catch (e) { S.pasto = null; S.pastoErr = /Paso 32/.test(e.message) ? 'Para usar esta pantalla, primero hay que correr el Paso 51 en Supabase.' : e.message; }
}

// Dónde estuvo cada rodeo desde el 31/12/2026, a partir de los cambios de lote
function paEstadias_(hoy) {
  const E = [], G = {}, R = (S.catalogs && S.catalogs.rodeos) || [], st = id => Number(((S.stock || []).find(s => String(s.rodeo_id) === String(id)) || {}).stock) || 0;
  (S.cache.cambios_lote || []).forEach(c => { const r = G[c.rodeo_id] = G[c.rodeo_id] || {}, n = Number(c.cantidad) || 0, p = (l, q) => { if (l) (r[l] = r[l] || []).push({ f: paDia_(c.fecha), q, o: q > 0 ? c.observacion : '' }); }; p(c.lote_destino_id, n); p(c.lote_origen_id, -n); });
  Object.entries(G).forEach(([id, L]) => {
    const r = R.find(x => String(x.rodeo_id) === id); if (!r) return;
    // los terneros al pie comen con la madre; los de los corrales no comen pasto
    if (/corral/i.test(r.nombre) || (/^terner/i.test(r.categoria || '') && r.actividad === 'Cría')) return;
    const abiertos = Object.values(L).filter(ev => paS_(ev, x => x.q) > 0).length;
    Object.entries(L).forEach(([l, ev]) => {
      ev.sort((a, b) => a.f - b.f); let q = 0;
      ev.forEach((x, i) => {
        q += x.q; if (i + 1 < ev.length && ev[i + 1].f === x.f) return;
        const fin = i + 1 < ev.length ? ev[i + 1].f : null; if (!(q > 0)) return;
        // las ventas y muertes bajan el rodeo sin un cambio de lote: promedio entre lo anotado y lo que queda
        const n = fin === null && abiertos === 1 && st(id) > 0 ? (q + st(id)) / 2 : q, o = x.o && !/Fielddata|Cargado a mano/.test(x.o) ? x.o : '';
        E.push({ l: [Number(l)], d: x.f, h: fin === null ? Math.max(hoy, x.f) : fin, sigue: fin === null, n, r: r.nombre, a: paAct_(r.actividad), o });
      });
    });
  });
  return E;
}

function paCalcular_(P, camp, hoy) {
  const ci = paDia_(camp.fecha_inicio), cf = paDia_(camp.fecha_fin) + 1, tope = Math.min(cf, Math.max(hoy, ci));
  const nom = String(camp.nombre).replace(/20(\d\d)\/20(\d\d)/, '$1-$2');
  const E = P.antes.map(a => ({ l: a.l, d: paDia_(a.d), h: paDia_(a.h), n: Number(a.n), r: a.r, a: paAct_(a.a), o: a.o || '' })).concat(paEstadias_(hoy)).filter(e => e.h > ci && e.d < tope);
  // los lotes que Fielddata tenía como uno solo van juntos
  const G = {}; P.lotes.forEach(l => { G[l.id] = l.id; }); E.forEach(e => e.l.forEach(x => { const a = G[e.l[0]], b = G[x]; if (a !== b) Object.keys(G).forEach(k => { if (G[k] === b) G[k] = a; }); }));
  const U = P.usos.filter(u => u.ca === nom), F = {};
  const de = id => F[G[id]] = F[G[id]] || { k: G[id], L: P.lotes.filter(l => G[l.id] === G[id]).sort((a, b) => a.n.localeCompare(b.n, 'es', { numeric: true })), E: [], U: [] };
  E.forEach(e => de(e.l[0]).E.push(e)); U.forEach(u => de(u.l).U.push(u));
  return Object.values(F).map(x => {
    const dias = (i, f) => { const o = {}; x.E.forEach(e => { const d = Math.min(e.h, f, tope) - Math.max(e.d, i, ci); if (d > 0) o[e.a] = (o[e.a] || 0) + d * e.n; }); return o; };
    // dh: días con 10 cabezas o más; un par de toros sueltos no cuenta como lote ocupado
    x.c = x.L[0].c; x.n = x.L.map((l, i) => i ? l.n.replace(/^Lote /, '') : l.n).join(' y '); x.ha = paS_(x.L, l => l.h); x.G = dias(ci, tope); x.da = paS_(Object.values(x.G)); { const s = {}; x.E.forEach(e => { for (let d = Math.max(e.d, ci); d < Math.min(e.h, tope); d++) s[d] = (s[d] || 0) + e.n; }); x.dh = Object.values(s).filter(n => n >= 10).length; } x.g = {}; x.usd = 0; x.sin = 0; x.falta = []; x.it = [];
    x.U.forEach(u => {
      const nueva = Number(u.imp) > 0, mant = Number(u.usd) - (Number(u.ct) || 0), va = nueva ? Number(u.imp) + mant : Number(u.usd), pl = /alfalfa|pastura|campo natural/i.test(u.k), y = String(u.sie || u.pri || camp.fecha_inicio).slice(0, 4);
      const ini = pl ? ci : paDia_(u.sie || u.pri || camp.fecha_inicio), fin = /centeno|altina|cebada/i.test(u.k) ? paDia_(y + '-11-01') : cf; // el centeno se termina en octubre
      const D = dias(ini, fin), t = paS_(Object.values(D)), it = { u, va, D, t, nueva, mant, pl, no: '' };
      if (!/natural/i.test(u.k)) {
        if (!Number(u.usd)) x.falta.push(`${u.k}: no tiene ninguna orden de trabajo`);
        else if (pl && !nueva) { x.falta.push(`${u.k}: falta el año y el costo de siembra`); it.solo = 1; }
        else if (!pl && !u.sie) { x.falta.push(`${u.k}: falta la orden de la siembra`); it.no = 'Falta la siembra: todavía no se reparte.'; }
        (u.fal || []).forEach(p => x.falta.push(`Falta el precio de ${p}`));
      }
      x.it.push(it); if (!va) return;
      if (it.no || !t) { x.sin += va; if (!it.no) it.no = 'No figura que haya entrado hacienda.'; return; }
      x.usd += va; Object.entries(D).forEach(([a, d]) => { x.g[a] = (x.g[a] || 0) + va * d / t; });
    });
    // Nacho anotó centeno y el lote no tiene ninguno cargado
    if (!x.U.some(u => /centeno|altina/i.test(u.k)) && !x.U.some(u => /alfalfa|pastura/i.test(u.k) && Number(u.usd)) && x.E.some(e => /centeno|verdeo/i.test(e.o))) x.falta.push('Comieron centeno y no hay ninguna orden de centeno en este lote');
    x.falta = [...new Set(x.falta)]; return x;
  });
}

const paBarra_ = (G, t) => `<div style="display:flex;height:12px;border-radius:3px;overflow:hidden;background:var(--border);margin-top:4px">${PA_ACT_.map(([a, c]) => G[a] ? `<i style="display:block;background:${c};width:${G[a] / t * 100}%"></i>` : '').join('')}</div>`;
function paDetalle_(x, camp) {
  const it = x.it.map(i => `<p style="margin:0 0 6px"><b>${mgEsc_(i.u.k)}</b>, ${fn(i.u.h, i.u.h % 1 ? 1 : 0)} ha${i.va ? ': ' + (i.nueva ? `${paU_(i.u.imp)}, un año de los ${i.u.an}${i.mant > .5 ? `, más ${paU_(i.mant)} de mantenimiento` : ''}` : paU_(i.va) + (i.solo ? ' de mantenimiento' : '')) : ''}. ${i.no || !i.va ? i.no : `${PA_ACT_.filter(([a]) => i.D[a]).map(([a]) => `${a} ${paU_(i.va * i.D[a] / i.t)}`).join(', ')}.${i.solo ? '' : ` Cada día-animal: ${paU_(i.va)} ÷ ${fn(Math.round(i.t))} = u$s ${fn(i.va / i.t, 2)}.`}`}</p>`).join('');
  return `<div style="padding:10px 12px;background:var(--bg2);border-radius:8px">${it || '<p style="margin:0 0 6px">Este lote no tiene un cultivo para la hacienda: no hay costo para repartir.</p>'}${x.falta.map(f => `<div style="color:var(--clay-text);font-weight:600">${mgEsc_(f)}</div>`).join('')}
    ${x.E.length ? `<div class="tw" style="margin-top:8px"><table class="dt"><thead><tr><th>Entró</th><th>Salió</th><th class="tr">Días</th><th class="tr">Cabezas</th><th>Rodeo</th><th>Actividad</th><th>Nota de Nacho</th></tr></thead><tbody>${x.E.slice().sort((a, b) => a.d - b.d).map(e => `<tr><td>${e.d <= paDia_(camp.fecha_inicio) ? 'antes' : fd(paFe_(e.d))}</td><td>${e.sigue ? 'sigue' : fd(paFe_(e.h))}</td><td class="tr">${fn(e.h - Math.max(e.d, paDia_(camp.fecha_inicio)))}</td><td class="tr">${fn(Math.round(e.n))}</td><td>${mgEsc_(e.r)}</td><td>${e.a}</td><td style="white-space:normal">${mgEsc_(e.o)}</td></tr>`).join('')}</tbody></table></div>` : ''}</div>`;
}
function buildPastoreo() {
  if (!S.pasto) return `<div class="page-header"><div class="page-title">Pastoreo</div></div><div class="panel"><p>${mgEsc_(S.pastoErr || 'Cargando…')}</p></div>`;
  const camps = (S.cache.campanas || []).slice().sort((a, b) => String(b.fecha_inicio).localeCompare(String(a.fecha_inicio))).filter(c => c.fecha_inicio <= today() && c.fecha_fin >= '2026-05-01'), camp = camps.find(c => String(c.campana_id) === String(S._paCamp));
  if (!camp) { const g = (S.cache.campanas || []).find(c => String(c.campana_id) === campGlobal_()); return `<div class="page-header"><div class="page-title">Pastoreo</div></div><div class="panel"><p>${!g ? 'No hay campañas cargadas.' : g.fecha_inicio > today() ? `La campaña ${mgEsc_(g.nombre)} todavía no empezó: no hay pastoreo para mostrar.` : `De la campaña ${mgEsc_(g.nombre)} no hay cambios de lote anotados. Hay desde el 1/5/2026.`}</p></div>`; }
  const T = paCalcular_(S.pasto, camp, paDia_(today())), campos = [...new Set(T.filter(x => x.da || x.sin).map(x => x.c))].sort(), V = T.filter(x => !S._paC || x.c === S._paC), R = {}; V.forEach(x => Object.entries(x.g).forEach(([a, v]) => { R[a] = (R[a] || 0) + v; }));
  const con = V.filter(x => x.da && (x.U.length || S._paTodos || x.falta.length)).sort((a, b) => b.da / b.ha - a.da / a.ha), sin = V.filter(x => x.sin > .5), total = paS_(Object.values(R));
  return `<div class="page-header"><div class="page-title">Pastoreo</div></div>
  ${camp.fecha_inicio < PA_AUTO_ ? '<div class="panel"><p style="margin:0"><b>Solo para comparar.</b> El margen de esta campaña sigue con el pasto que ya estaba cargado: lo de acá no se suma.</p></div>' : ''}
  <div class="panel"><div class="fgrid"><div class="fg"><label>Campo</label><select id="pa-c"><option value="">Todos</option>${campos.map(c => `<option${c === S._paC ? ' selected' : ''}>${mgEsc_(c)}</option>`).join('')}</select></div>
    <div class="fg" style="justify-content:flex-end"><label style="display:flex;gap:8px;align-items:center;font-size:14px"><input type="checkbox" id="pa-t" style="width:auto"${S._paTodos ? ' checked' : ''}> Mostrar también los rastrojos</label></div></div>
    <div style="display:flex;flex-wrap:wrap;gap:10px 36px;margin:12px 0 4px"><div><b style="font-size:23px;display:block">${paU_(total)}</b><span style="color:var(--text2)">repartido hasta hoy</span></div>${PA_ACT_.filter(([a]) => R[a] >= 1).map(([a, c]) => `<div><b style="font-size:23px;display:block">${paU_(R[a])}</b><span style="color:var(--text2)"><i style="display:inline-block;width:11px;height:11px;border-radius:3px;background:${c};margin-right:6px"></i>${a}</span></div>`).join('')}</div>
    <p class="helper-text">El costo de cada lote sale de las órdenes de trabajo y se reparte entre los rodeos que entraron, por cabezas y días. No cuenta los terneros al pie ni los corrales. Tocá un lote para ver la cuenta.</p></div>
  <div class="panel"><div class="tw"><table class="dt" id="pa-l"><thead><tr><th>Lote</th><th class="tr">Costo</th><th style="min-width:130px">Quién comió</th><th class="tr">Días con hacienda</th><th class="tr">Días-animal</th><th class="tr">Por ha</th></tr></thead><tbody>${con.map(x => `<tr><td style="white-space:normal"><button type="button" data-pa="${x.k}" aria-expanded="${S._paV === x.k}" style="border:0;background:none;padding:6px 0;font:inherit;color:inherit;text-align:left;cursor:pointer"><b style="text-decoration:underline">${mgEsc_(x.n)}</b><br><small style="color:var(--text2)">${mgEsc_(x.c)} · ${x.U.length ? mgEsc_([...new Set(x.U.map(u => u.k))].join(', ')) : 'rastrojo'} · ${fn(x.ha)} ha</small></button></td><td class="tr">${x.usd ? `<b>${paU_(x.usd)}</b>` : x.falta.length ? '' : '—'}${x.falta.length ? '<br><small style="color:var(--clay-text);font-weight:600">Incompleto</small>' : ''}</td><td><small>${PA_ACT_.filter(([a]) => x.G[a] / x.da > .005).map(([a]) => `${a} ${fn(Math.round(x.G[a] / x.da * 100))}%`).join(', ')}</small>${paBarra_(x.G, x.da)}</td><td class="tr">${fn(x.dh)}</td><td class="tr">${fn(Math.round(x.da))}</td><td class="tr"><b>${fn(Math.round(x.da / x.ha))}</b></td></tr>${S._paV === x.k ? `<tr><td colspan="6">${paDetalle_(x, camp)}</td></tr>` : ''}`).join('') || '<tr><td colspan="6">No hay hacienda anotada en estos lotes.</td></tr>'}</tbody></table></div></div>
  ${sin.length ? `<div class="panel"><div class="panel-title">Con costo y sin repartir: ${paU_(paS_(sin, x => x.sin))}</div><div class="tw"><table class="dt"><thead><tr><th>Lote</th><th>Cultivo</th><th class="tr">Costo</th><th>Por qué</th></tr></thead><tbody>${sin.flatMap(x => x.it.filter(i => i.no && i.va).map(i => `<tr><td><b>${mgEsc_(x.L.length > 1 ? x.L.find(l => l.id === i.u.l).n : x.n)}</b>, ${mgEsc_(x.c)}</td><td>${mgEsc_(i.u.k)}</td><td class="tr">${paU_(i.va)}</td><td style="white-space:normal">${i.no}</td></tr>`)).join('')}</tbody></table></div></div>` : ''}`;
}
function attachPastoreo() {
  const $ = i => document.getElementById(i), Y = () => { const y = scrollY; render(); scrollTo(0, y); }; if (!$('pa-camp')) return;
  $('pa-c').onchange = e => { S._paC = e.target.value; Y(); }; $('pa-t').onchange = e => { S._paTodos = e.target.checked; Y(); };
  document.querySelectorAll('[data-pa]').forEach(b => { b.onclick = () => { const k = Number(b.dataset.pa); S._paV = S._paV === k ? null : k; Y(); const n = document.querySelector(`[data-pa="${k}"]`); if (n) n.focus({ preventScroll: true }); }; });
}
