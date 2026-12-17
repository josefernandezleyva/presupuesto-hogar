// 3.10 · Presupuesto por bloques: Fijos (desde los pagos programados), Variables (tope a mano), Ahorro y
// Eventos (viajes o temporadas con fechas y monto total). Más: alertas en tres niveles, revisión de
// clasificaciones y los próximos 12 meses. Nada de esto agrega columnas a la hoja: los eventos y las alertas
// viven en Config.

import * as L from '../logic.js';
import * as ops from '../ops.js';
import { esc, fmt, fmt0, nombreMes, parseMonto, num, r2, mesActual, hoy, fechaCorta, pct } from '../util.js';
import { encabezado, barraMes, alerta, icono, dinero0, barra } from '../ui.js';
import { placa, puntoCat } from './comun.js';

const flecha = icono('adelante', 18);
const COLORES = { fijos: '#1F7A5C', variables: '#7BB79C', ahorro: '#2F5D8A', eventos: '#C9A227' };

/* ---------------------------------------------------------------- Presupuesto --- */

/** Totales mientras se escriben los topes (para la tarjeta de arriba). */
function totalesVivos(c, b) {
  const e = c.estado;
  const val = (id, def) => (e['t_' + id] === undefined ? def : (parseMonto(e['t_' + id]) || 0));
  const fijos = r2(b.fijos.filas.reduce((a, f) => a + Math.max(f.calc, val(f.cat.id, f.man)), 0) + b.fijos.cuotas.reduce((a, x) => a + x.monto, 0));
  const variables = r2(b.variables.filas.reduce((a, f) => a + val(f.cat.id, f.man), 0));
  const ahorro = r2(b.ahorro.filas.reduce((a, f) => a + val(f.cat.id, f.man), 0));
  const eventos = b.eventos.total;
  return { fijos, variables, ahorro, eventos, total: r2(fijos + variables + ahorro + eventos), ingreso: b.ingreso };
}

function resumenHtml(t) {
  const partes = ['fijos', 'variables', 'ahorro', 'eventos'];
  const base = Math.max(t.total, t.ingreso) || 1;
  const nombres = { fijos: 'Fijos', variables: 'Variables', ahorro: 'Ahorro', eventos: 'Eventos' };
  const libre = r2(t.ingreso - t.total);
  return `<div class="pb-total"><span class="pb-g num">${esc(fmt0(t.total))}</span>${t.ingreso > 0 ? `<span class="muted sm">de ${esc(fmt0(t.ingreso))} de ingreso</span>` : ''}</div>
    <div class="pb-barra" role="img" aria-label="Fijos ${esc(fmt0(t.fijos))}, variables ${esc(fmt0(t.variables))}, ahorro ${esc(fmt0(t.ahorro))}, eventos ${esc(fmt0(t.eventos))}">${partes.map((k) => `<i style="width:${Math.max(0, t[k] / base * 100)}%;background:${COLORES[k]}"></i>`).join('')}</div>
    <div class="pb-ley">${partes.map((k) => `<span><em style="background:${COLORES[k]}"></em>${nombres[k]}<b class="num">${esc(fmt0(t[k]))}</b></span>`).join('')}</div>
    ${t.ingreso > 0 ? `<p class="sm b ${libre < -0.004 ? 'bad-t' : 'ok-t'}">${libre < -0.004 ? `${esc(fmt0(-libre))} por encima de los ingresos` : `Sin asignar: ${esc(fmt0(libre))}`}</p>` : '<p class="xs muted">Registra los ingresos del mes para ver cuánto queda sin asignar.</p>'}`;
}

function filaFijo(f, admin) {
  const det = [];
  if (f.n) det.push(`${f.n} ${f.n === 1 ? 'pago programado' : 'pagos programados'}`);
  if (f.prom > f.programado + 0.004) det.push(`promedio 3 meses ${fmt0(f.prom)}`);
  if (!f.n && !f.prom) det.push('Sin pagos programados ni historial');
  const dobles = f.dobles.length ? ` · <span class="tag-d">doble: ${esc(f.dobles.join(', '))}</span>` : '';
  const sub = `${esc(det.join(' · '))}${dobles}${f.usaManual ? ' · <span class="ok-t">se usa tu tope</span>' : ''}`;
  const inner = `<span class="row-m"><span class="row-t">${esc(f.cat.nombre)}</span><span class="row-s">${sub}</span></span><span class="pb-v num">${esc(fmt0(f.efectivo))}</span>`;
  return admin ? `<button type="button" class="row" data-a="editar-fijo" data-id="${esc(f.cat.id)}" aria-label="${esc(f.cat.nombre)}: ${esc(fmt0(f.efectivo))}. Toca para poner un tope propio">${inner}</button>` : `<div class="row">${inner}</div>`;
}

function filaEditable(c, f, { sugerido = 0, extra = '' } = {}) {
  const { estado: e, admin } = c;
  const k = 't_' + f.cat.id;
  if (e[k] === undefined) e[k] = f.man ? String(f.man) : '';
  const difiere = sugerido && Math.abs(sugerido - (parseMonto(e[k]) || 0)) > 0.5;
  return `<div class="frow tope34"><label class="row-m" for="${k}"><span class="row-t">${esc(f.cat.nombre)}</span><span class="row-s">${f.usado ? 'Lleva ' + esc(fmt0(f.usado)) : 'Sin gasto'}${f.estado === 'cerca' || f.estado === 'aviso' ? ` · <span class="warn-t">${esc(pct(f.usado / ((parseMonto(e[k]) || 0) + (f.cuotas || 0)) * 100))}</span>` : f.estado === 'excede' ? ' · <span class="bad-t">pasó el tope</span>' : ''}${extra}</span>
    ${difiere && admin ? `<button type="button" class="chip sug-tope" data-a="usar-tope" data-id="${esc(f.cat.id)}" data-v="${esc(sugerido)}" aria-label="Usar el promedio ${esc(fmt0(sugerido))} para ${esc(f.cat.nombre)}">Promedio ${esc(fmt0(sugerido))} · usar</button>` : ''}</label>
    <span class="pct-w">S/ <input id="${k}" class="inl num" data-f="${k}" inputmode="decimal" placeholder="Sin tope" value="${esc(e[k])}" ${admin ? '' : 'disabled'}></span></div>`;
}

function tarjetaEvento(x, mes) {
  const ev = x.ev;
  return `<a class="pb-ev" href="#/evento/${esc(ev.id)}">
    <span class="split"><span class="row-t">${esc(ev.nombre)}</span><span class="num b">${esc(fmt0(x.mes))} <span class="muted xs">este mes</span></span></span>
    <span class="row-s">${esc(fechaCorta(ev.desde))} – ${esc(fechaCorta(ev.hasta))} · ${x.n ? `${x.n} ${x.n === 1 ? 'gasto marcado' : 'gastos marcados'}` : 'sin gastos marcados'}</span>
    ${barra(x.pct, x.usado > num(ev.total) + 0.004 ? 'excede' : 'ok')}
    <span class="split xs"><span>${esc(fmt0(x.usado))} de ${esc(fmt0(ev.total))}</span><span class="muted">${esc(nombreMes(mes, { anio: false }))}: ${esc(fmt0(x.porMes[mes] || 0))} de ${esc(fmt0(x.mes))}</span></span>
  </a>`;
}

const presupuesto = {
  vista(c) {
    const { S, mes, estado: e, admin } = c;
    const b = L.presupuestoBloques(S, mes);
    const t = totalesVivos(c, b);
    const al = L.alertas(S);
    const rev = admin ? L.revisionClasificaciones(S) : [];
    const variables = b.variables.filas.map((f) => filaEditable(c, f, { sugerido: f.sugerido, extra: f.cuotas ? ` · <span class="muted">+ cuotas ${esc(fmt0(f.cuotas))} en Fijos</span>` : '' })).join('');
    const ahorro = b.ahorro.filas.map((f) => filaEditable(c, f)).join('');
    const sinTope = b.variables.filas.filter((f) => !f.man && f.sugerido).length;
    return `${encabezado({ titulo: 'Presupuesto', derecha: '<a class="link" href="#/proximos">12 meses</a>' })}
    <main class="pad pb310">
      ${barraMes(mes)}
      ${!admin ? alerta('info', 'Solo el administrador cambia los topes') : ''}
      <section class="card stack" id="pbResumen">${resumenHtml(t)}</section>
      ${rev.length ? `<section class="card list"><a class="row" href="#/revisar">${placa('regla', '#B7791F', 36)}<span class="row-m"><span class="row-t">Revisar ${rev.length} ${rev.length === 1 ? 'clasificación' : 'clasificaciones'}</span><span class="row-s">Categorías o pagos que probablemente están en el bloque equivocado</span></span>${flecha}</a></section>` : ''}

      <div class="pb-h"><h2 class="h2">Fijos</h2><span class="num b" id="pbFijos">${esc(fmt0(t.fijos))}</span></div>
      <p class="xs muted pb-nota">Salen de tus pagos programados del mes (con los meses dobles) o del promedio de 3 meses, lo que sea mayor. Si tu tope es mayor, se usa el tuyo.</p>
      <section class="card list">${b.fijos.filas.map((f) => filaFijo(f, admin)).join('') || '<div class="row"><span class="muted sm">No hay categorías fijas.</span></div>'}
        ${b.fijos.cuotas.length ? `<div class="row pb-cuotas"><span class="row-m"><span class="row-t">Cuotas en otras categorías</span><span class="row-s">${b.fijos.cuotas.map((x) => `${esc(x.nota)}${x.cuota ? ' ' + esc(x.cuota) : ''} (${esc(x.cat.nombre)}) ${esc(fmt0(x.monto))}${x.doble ? ' · doble' : ''}`).join(' · ')}</span></span><span class="pb-v num">${esc(fmt0(b.fijos.cuotas.reduce((a, x) => a + x.monto, 0)))}</span></div>` : ''}
      </section>

      <div class="pb-h"><h2 class="h2">Variables</h2><span class="num b" id="pbVariables">${esc(fmt0(t.variables))}</span></div>
      <p class="xs muted pb-nota">El tope de cada categoría lo pones tú y se mantiene en los meses siguientes hasta que lo cambies.${admin && sinTope ? ` <button type="button" class="link" data-a="usar-topes">Usar el promedio en las ${sinTope} sin tope</button>` : ''}</p>
      <section class="card list">${variables}</section>

      ${ahorro ? `<div class="pb-h"><h2 class="h2">Ahorro</h2><span class="num b" id="pbAhorro">${esc(fmt0(t.ahorro))}</span></div>
      <section class="card list">${ahorro}</section>` : ''}

      <div class="pb-h"><h2 class="h2">Eventos y temporadas</h2><span class="num b">${esc(fmt0(t.eventos))}</span></div>
      <p class="xs muted pb-nota">Viajes u otros gastos de un periodo: monto total con fechas, repartido en los meses que dura. Al registrar un gasto lo marcas como del evento.</p>
      <section class="stack">${b.eventos.lista.map((x) => tarjetaEvento(x, mes)).join('') || ''}
        ${admin ? '<section class="card list"><a class="row" href="#/evento/nuevo">' + placa('viaje', '#C9A227', 36) + '<span class="row-m"><span class="row-t">Nuevo evento</span><span class="row-s">Por ejemplo: Vacaciones, del 15 dic al 28 feb, S/ 4,000</span></span>' + flecha + '</a></section>' : ''}</section>

      <section class="card list pb-sep"><a class="row" href="#/alertas">${placa('aviso', '#B7791F', 36)}<span class="row-m"><span class="row-t">Alertas de topes</span><span class="row-s">${[al.on1 ? al.n1 + ' %' : '', al.on2 ? al.n2 + ' %' : '', al.on100 ? 'al pasar el 100 %' : ''].filter(Boolean).join(' · ') || 'Apagadas'}</span></span>${flecha}</a></section>
      ${admin ? '<div class="actions"><button class="btn pri" data-a="guardar">Guardar topes</button></div>' : ''}
    </main>`;
  },
  alCambiarMes(c) { Object.keys(c.estado).forEach((k) => delete c.estado[k]); },
  alEscribir(c) {
    const b = L.presupuestoBloques(c.S, c.mes);
    const t = totalesVivos(c, b);
    const r = document.getElementById('pbResumen');
    if (r) r.innerHTML = resumenHtml(t);
    [['pbFijos', t.fijos], ['pbVariables', t.variables], ['pbAhorro', t.ahorro]].forEach(([id, v]) => { const el = document.getElementById(id); if (el) el.textContent = fmt0(v); });
  },
  acciones: {
    'usar-tope'(c, d) { c.estado['t_' + d.id] = String(d.v); c.render(); },
    'usar-topes'(c) {
      const b = L.presupuestoBloques(c.S, c.mes);
      let n = 0;
      b.variables.filas.forEach((f) => { if (!f.man && f.sugerido) { c.estado['t_' + f.cat.id] = String(f.sugerido); n++; } });
      c.render();
      c.avisar(n === 1 ? '1 tope sugerido: revísalo y toca Guardar' : `${n} topes sugeridos: revísalos y toca Guardar`);
    },
    'editar-fijo'(c, d) {
      const b = L.presupuestoBloques(c.S, c.mes);
      const f = b.fijos.filas.find((x) => x.cat.id === d.id);
      if (!f) return;
      c.estado.topeFijo = f.man ? String(f.man) : '';
      c.preguntar({
        titulo: f.cat.nombre,
        html: `<p class="sm">Calculado para ${esc(nombreMes(c.mes).toLowerCase())}: <b>${esc(fmt0(f.calc))}</b> (programado ${esc(fmt0(f.programado))}${f.prom ? `, promedio de 3 meses ${esc(fmt0(f.prom))}` : ''}).</p>
          <label class="lbl" for="topeFijo">Tu tope (se usa si es mayor que el calculado)</label>
          <div class="monto-w"><span class="monto-s">S/</span><input id="topeFijo" class="monto-i" data-f="topeFijo" inputmode="decimal" placeholder="Automático" value="${f.man ? esc(String(f.man)) : ''}"></div>
          <p class="xs muted">Déjalo vacío para usar siempre el calculado. Se mantiene en los meses siguientes.</p>`,
        botones: [{ l: 'Guardar', estilo: 'pri', fn: (c2) => {
          const v = parseMonto(String(c2.estado.topeFijo ?? document.getElementById('topeFijo')?.value ?? '')) || 0;
          delete c2.estado.topeFijo;
          ops.guardarTopes(c2.mes, { [f.cat.id]: v });
          c2.avisar(v > f.calc ? 'Se usará tu tope' : 'Se usará el calculado');
        } }]
      });
    },
    guardar(c) {
      const topes = {};
      const b = L.presupuestoBloques(c.S, c.mes);
      [...b.variables.filas, ...b.ahorro.filas].forEach((f) => {
        const k = 't_' + f.cat.id;
        if (c.estado[k] === undefined) return;
        const v = parseMonto(c.estado[k]) || 0;
        if (Math.abs(v - f.man) > 0.004 || !L.topeExplicito(c.S, c.mes, f.cat.id)) topes[f.cat.id] = v;
      });
      ops.guardarTopes(c.mes, topes);
      Object.keys(c.estado).forEach((k) => { if (k.startsWith('t_')) delete c.estado[k]; });
      c.avisar('Topes guardados');
    }
  }
};

/* ---------------------------------------------------------------- Evento --- */

const evento = {
  iniciar(c) {
    const e = c.estado;
    if (e.cargado === c.param) return;
    const ev = c.param !== 'nuevo' ? L.evento(c.S, c.param) : null;
    const grupoVac = L.categorias(c.S).filter((x) => /vacacion|viaje/i.test(x.grupo || '')).map((x) => x.id);
    Object.keys(e).forEach((k) => delete e[k]);
    Object.assign(e, {
      cargado: c.param, id: ev?.id || '', nombre: ev?.nombre || '', desde: ev?.desde || hoy(), hasta: ev?.hasta || '',
      total: ev ? String(ev.total) : '', cats: ev ? [...(ev.cats || [])] : grupoVac, manual: !!ev?.reparto, rep: { ...(ev?.reparto || {}) }
    });
  },
  vista(c) {
    const { S, estado: e, admin } = c;
    const ev = e.id ? L.evento(S, e.id) : null;
    if (c.param !== 'nuevo' && !ev) return `${encabezado({ titulo: 'Evento' })}<main class="pad">${alerta('warn', 'No encontré el evento', 'Puede que lo hayan borrado en otro celular.')}</main>`;
    const borrador = { desde: e.desde, hasta: e.hasta, total: parseMonto(e.total) || 0 };
    const meses = e.desde && e.hasta && e.hasta >= e.desde ? L.mesesEvento(borrador) : [];
    const auto = L.repartoAuto(borrador);
    const u = ev ? L.usoEvento(S, ev) : null;
    const candidatos = ev ? meses.flatMap((m) => L.gastosMes(S, m)).filter((g) => g.fecha >= ev.desde && g.fecha <= ev.hasta && (ev.cats || []).includes(g.categoria_id) && !(ev.gastos || []).includes(g.id) && !L.eventoDeGasto(S, g.id)) : [];
    const marcados = ev ? (ev.gastos || []).map((id) => L.idx(S).gasto.get(id)).filter((g) => g && g.estado !== L.ESTADO.ANUL) : [];
    const cats = L.categorias(S);
    return `${encabezado({ titulo: ev ? ev.nombre : 'Nuevo evento' })}
    <main class="pad form pb310">
      ${ev && u ? `<section class="card stack"><span class="split"><span class="b">${esc(fmt0(u.usado))} de ${esc(fmt0(ev.total))}</span><span class="muted sm">${esc(pct(u.pct))}</span></span>${barra(u.pct, u.usado > num(ev.total) + 0.004 ? 'excede' : 'ok')}</section>` : ''}
      <section class="card stack">
        <label class="lbl" for="evN">Nombre</label>
        <input id="evN" class="input" data-f="nombre" data-keep maxlength="60" placeholder="Vacaciones Brasil" value="${esc(e.nombre)}" ${admin ? '' : 'disabled'}>
        <div class="dos-col"><div><label class="lbl" for="evD">Desde</label><input id="evD" class="input" type="date" data-f="desde" data-r value="${esc(e.desde)}" ${admin ? '' : 'disabled'}></div>
          <div><label class="lbl" for="evH">Hasta</label><input id="evH" class="input" type="date" data-f="hasta" data-r value="${esc(e.hasta)}" ${admin ? '' : 'disabled'}></div></div>
        <label class="lbl" for="evT">Presupuesto total</label>
        <div class="monto-w"><span class="monto-s">S/</span><input id="evT" class="monto-i" data-f="total" data-r inputmode="decimal" placeholder="0" value="${esc(e.total)}" ${admin ? '' : 'disabled'}></div>
      </section>
      <h3 class="dia">Categorías del evento</h3>
      <p class="xs muted">Sirven para proponerte los gastos del periodo que podrías marcar.</p>
      <div class="chips pb-chips">${cats.map((x) => `<button type="button" class="chip${e.cats.includes(x.id) ? ' on' : ''}" data-a="ev-cat" data-id="${esc(x.id)}" aria-pressed="${e.cats.includes(x.id)}" ${admin ? '' : 'disabled'}>${puntoCat(x)} ${esc(x.nombre)}</button>`).join('')}</div>
      ${meses.length ? `<h3 class="dia">Cuánto cuenta en cada mes</h3>
      <div class="pb-meses">${meses.map((m) => `<label class="card"><span class="xs muted">${esc(nombreMes(m))}</span>${e.manual ? `<input class="inl num" data-f="rep_${m}" inputmode="decimal" value="${esc(e.rep[m] ?? auto[m] ?? '')}" ${admin ? '' : 'disabled'}>` : `<b class="num">${esc(fmt0(auto[m] || 0))}</b>`}</label>`).join('')}</div>
      ${admin ? `<button type="button" class="link sm" data-a="ev-manual">${e.manual ? 'Repartir automático (según los días de cada mes)' : 'Ajustar el reparto a mano'}</button>` : ''}` : ''}
      ${ev ? `<h3 class="dia">Gastos marcados (${marcados.length})</h3>
      <section class="card list">${marcados.map((g) => `<div class="row"><span class="row-m"><span class="row-t">${esc(g.nota || L.categoria(S, g.categoria_id)?.nombre || 'Gasto')}</span><span class="row-s">${esc(fechaCorta(g.fecha))} · ${esc(L.categoria(S, g.categoria_id)?.nombre || '')}${g.estado === L.ESTADO.PROG ? ' · por pagar' : ''}</span></span><span class="num">${esc(fmt0(num(g.monto_soles)))}</span>${admin ? `<button type="button" class="btn-ic" data-a="ev-quitar" data-id="${esc(g.id)}" aria-label="Quitar del evento">${icono('cerrar', 18)}</button>` : ''}</div>`).join('') || '<div class="row"><span class="muted sm">Todavía no hay gastos marcados. Al registrar un gasto entre estas fechas aparece la opción «Del evento».</span></div>'}</section>
      ${candidatos.length && admin ? `<h3 class="dia">Del periodo y sus categorías, sin marcar (${candidatos.length})</h3>
      <section class="card list">${candidatos.slice(0, 30).map((g) => `<div class="row"><span class="row-m"><span class="row-t">${esc(g.nota || 'Gasto')}</span><span class="row-s">${esc(fechaCorta(g.fecha))} · ${esc(L.categoria(S, g.categoria_id)?.nombre || '')}${g.estado === L.ESTADO.PROG ? ' · por pagar' : ''}</span></span><span class="num">${esc(fmt0(num(g.monto_soles)))}</span><button type="button" class="btn sec mini" data-a="ev-agregar" data-id="${esc(g.id)}">Marcar</button></div>`).join('')}</section>
      <button type="button" class="btn sec" data-a="ev-agregar-todos">Marcar los ${candidatos.length}</button>` : ''}` : ''}
      ${admin ? `<div class="actions"><button class="btn pri" data-a="ev-guardar">${ev ? 'Guardar cambios' : 'Crear evento'}</button>${ev ? '<button class="btn ghost bad-t" data-a="ev-borrar">Borrar evento</button>' : ''}</div>` : ''}
    </main>`;
  },
  acciones: {
    'ev-cat'(c, d) { const e = c.estado; e.cats = e.cats.includes(d.id) ? e.cats.filter((x) => x !== d.id) : [...e.cats, d.id]; c.render(); },
    'ev-manual'(c) {
      const e = c.estado;
      e.manual = !e.manual;
      if (e.manual) { const a = L.repartoAuto({ desde: e.desde, hasta: e.hasta, total: parseMonto(e.total) || 0 }); Object.keys(a).forEach((m) => { e.rep[m] = String(a[m]); }); }
      c.render();
    },
    'ev-guardar'(c) {
      const e = c.estado;
      Object.keys(e).filter((k) => k.startsWith('rep_')).forEach((k) => { e.rep[k.slice(4)] = e[k]; });
      const id = ops.guardarEvento({ id: e.id || null, nombre: e.nombre, desde: e.desde, hasta: e.hasta, total: parseMonto(e.total), cats: e.cats,
        reparto: e.manual ? Object.fromEntries(Object.entries(e.rep).map(([m, v]) => [m, parseMonto(String(v)) || 0])) : null });
      c.avisar(e.id ? 'Evento guardado' : 'Evento creado');
      if (!e.id) { location.hash = `#/evento/${id}`; }
    },
    'ev-borrar'(c) {
      c.preguntar({ titulo: '¿Borrar el evento?', texto: 'Los gastos no se borran: vuelven a contar en el tope de su categoría.',
        botones: [{ l: 'Borrar', estilo: 'danger', fn: (c2) => { ops.borrarEvento(c.estado.id); c2.avisar('Evento borrado'); history.back(); } }] });
    },
    'ev-quitar'(c, d) { ops.marcarEnEvento([d.id], null); c.avisar('Quitado del evento'); },
    'ev-agregar'(c, d) { ops.marcarEnEvento([d.id], c.estado.id); c.avisar('Marcado en el evento'); },
    'ev-agregar-todos'(c) {
      const ev = L.evento(c.S, c.estado.id);
      const meses = L.mesesEvento(ev);
      const ids = meses.flatMap((m) => L.gastosMes(c.S, m)).filter((g) => g.fecha >= ev.desde && g.fecha <= ev.hasta && (ev.cats || []).includes(g.categoria_id) && !L.eventoDeGasto(c.S, g.id)).map((g) => g.id);
      ops.marcarEnEvento(ids, ev.id);
      c.avisar(`${ids.length} ${ids.length === 1 ? 'gasto marcado' : 'gastos marcados'}`);
    }
  }
};

/* --------------------------------------------------------------- 12 meses --- */

const proximos = {
  vista(c) {
    const { S } = c;
    const lista = L.proximosMeses(S, mesActual(), 12);
    const max = Math.max(...lista.map((x) => x.total), 1);
    const base = lista.slice().sort((a, b) => a.total - b.total)[Math.floor(lista.length / 2)]?.total || 0;
    return `${encabezado({ titulo: 'Próximos 12 meses' })}
    <main class="pad pb310">
      <p class="muted sm">Fijos (pagos programados, cuotas y meses dobles) y eventos de cada mes. Los variables no se incluyen: dependen de tu día a día.</p>
      <section class="card stack pb-12">${lista.map((x) => `<button type="button" class="pb-mm${x.total > base * 1.15 ? ' alto' : ''}" data-a="ir-mes" data-mes="${esc(x.mes)}" aria-label="${esc(nombreMes(x.mes))}: ${esc(fmt0(x.total))}. Ver su presupuesto">
        <span class="b">${esc(nombreMes(x.mes, { anio: false }).slice(0, 3))}</span>
        <span class="pb-bb"><i style="width:${x.fijos / max * 100}%;background:${COLORES.fijos}"></i><i style="width:${x.eventos / max * 100}%;background:${COLORES.eventos}"></i></span>
        <span class="num b">${esc(fmt0(x.total))}</span>
        ${x.dobles.length || x.eventosLista.length ? `<span class="xs muted pb-det">${x.dobles.length ? 'Doble: ' + esc(x.dobles.join(', ')) : ''}${x.dobles.length && x.eventosLista.length ? ' · ' : ''}${x.eventosLista.length ? 'Evento: ' + esc(x.eventosLista.join(', ')) : ''}</span>` : ''}
      </button>`).join('')}</section>
      <p class="xs muted"><span class="legend" style="background:${COLORES.fijos}"></span> Fijos y cuotas · <span class="legend" style="background:${COLORES.eventos}"></span> Eventos · en rojo, los meses bastante más altos que lo habitual.</p>
    </main>`;
  },
  acciones: {
    'ir-mes'(c, d) { c.setMes(d.mes); location.hash = '#/presupuesto'; }
  }
};

/* ---------------------------------------------------------------- Revisar --- */

const revisar = {
  vista(c) {
    const { S, admin } = c;
    const l = L.revisionClasificaciones(S);
    return `${encabezado({ titulo: 'Revisar clasificaciones' })}
    <main class="pad pb310">
      ${!admin ? alerta('info', 'Solo el administrador puede corregirlas') : ''}
      ${l.length ? l.map((x) => `<section class="card stack pb-rev"><span class="b">${esc(x.titulo)}</span><span class="sm muted">${esc(x.texto)}</span>
        ${x.tipo !== 'naturaleza' ? '<span class="xs muted">Se cambian el pago programado y sus pagos por pagar desde este mes; lo ya pagado y los meses cerrados no se tocan.</span>' : ''}
        ${admin ? `<div class="split gap">${x.opciones.map((o) => `<button class="btn pri mini" data-a="rev-aplicar" data-k="${esc(x.k)}" data-v="${esc(o.v)}">${esc(o.l)}</button>`).join('')}<button class="btn sec mini" data-a="rev-dejar" data-k="${esc(x.k)}">Dejar así</button></div>` : ''}
      </section>`).join('') : `<section class="card"><p class="sm">No hay nada que revisar: las categorías y los pagos programados están en su bloque.</p></section>`}
    </main>`;
  },
  acciones: {
    'rev-aplicar'(c, d) {
      const x = L.revisionClasificaciones(c.S).find((r) => r.k === d.k);
      if (!x) return;
      if (x.tipo === 'naturaleza') ops.corregirNaturaleza(x.cat.id, d.v);
      else if (x.tipo === 'plan-categoria') ops.corregirPlan(x.plan.id, { categoria_id: d.v });
      else if (x.tipo === 'plan-tipo') {
        // Se iguala el tipo en ambos lados: el pago programado y su categoría.
        ops.corregirPlan(x.plan.id, { tipo: d.v });
        if (x.cat.tipo !== d.v) ops.guardarCategoria({ ...x.cat, tipo: d.v });
      }
      c.avisar('Corregido');
    },
    'rev-dejar'(c, d) { ops.descartarRevision(d.k); c.avisar('No se volverá a proponer'); }
  }
};

/* ---------------------------------------------------------------- Alertas --- */

const alertasPant = {
  iniciar(c) { const a = L.alertas(c.S); if (c.estado.n1 === undefined) Object.assign(c.estado, { n1: String(a.n1), n2: String(a.n2), on1: a.on1, on2: a.on2, on100: a.on100 }); },
  vista(c) {
    const { estado: e, admin } = c;
    const sw = (k) => `<button type="button" class="sw310${e[k] ? ' on' : ''}" role="switch" aria-checked="${!!e[k]}" data-a="al-sw" data-k="${k}" ${admin ? '' : 'disabled'}><span></span></button>`;
    return `${encabezado({ titulo: 'Alertas de topes' })}
    <main class="pad pb310">
      <p class="muted sm">Se ven en Inicio y al registrar un gasto. En los fijos solo se avisa si se pasan (pagar lo programado es lo esperado).</p>
      <section class="card list">
        <div class="row"><span class="row-m"><span class="row-t">Atención</span><span class="row-s">«Mercado va en ${esc(e.n1)} %»</span></span><span class="pct-w"><input class="inl pct" data-f="n1" inputmode="numeric" value="${esc(e.n1)}" ${admin ? '' : 'disabled'}> %</span>${sw('on1')}</div>
        <div class="row"><span class="row-m"><span class="row-t">Casi en el tope</span><span class="row-s">«Taxi y movilidad: quedan S/ 45»</span></span><span class="pct-w"><input class="inl pct" data-f="n2" inputmode="numeric" value="${esc(e.n2)}" ${admin ? '' : 'disabled'}> %</span>${sw('on2')}</div>
        <div class="row"><span class="row-m"><span class="row-t bad-t">Se pasó</span><span class="row-s">«Delivery superó su tope por S/ 30»</span></span><span class="pct-w"><b>100 %</b></span>${sw('on100')}</div>
      </section>
      ${admin ? '<div class="actions"><button class="btn pri" data-a="al-guardar">Guardar</button></div>' : alerta('info', 'Solo el administrador cambia las alertas')}
    </main>`;
  },
  acciones: {
    'al-sw'(c, d) { c.estado[d.k] = !c.estado[d.k]; c.render(); },
    'al-guardar'(c) { const e = c.estado; ops.guardarAlertas({ n1: e.n1, n2: e.n2, on1: e.on1, on2: e.on2, on100: e.on100 }); c.avisar('Alertas guardadas'); }
  }
};

export default { presupuesto, evento, proximos, revisar, alertas: alertasPant };
