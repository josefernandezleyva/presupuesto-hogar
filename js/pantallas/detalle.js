// 3.0 · Detalle de un gasto, de solo lectura. Tocar un gasto ya no abre directamente la edición (evita
// cambios sin querer): aquí se ve todo y se elige qué hacer. La edición sigue siendo la misma pantalla.

import * as L from '../logic.js';
import * as ops from '../ops.js';
import * as st from '../store.js';
import { esc, num, fmt, fechaCorta, nombreMes, sumarMeses } from '../util.js';
import { encabezado, avatar, icono, vacio } from '../ui.js';
import { placaCat, placa, sinMonto, montoTxt, marcarPagado, pedirAnular, pedirRestaurar, silenciado } from './comun.js';
import { llamar, mensajeError } from '../api.js';
import * as evid from '../evidencia.js';

/** 3.4 · Tarjeta de recordatorios de un gasto por pagar: qué avisos llegan y el interruptor para silenciarlos. */
function tarjetaRecordatorio(c, g, plan) {
  const { meta } = c;
  if (!meta.demo && !meta.url) return '';
  const rec = meta.recordatorios;
  const sil = silenciado(meta, g);
  const cuando = sinMonto(g) ? 'El día programado y cada 3 días, hasta que tenga monto.' : '1 día antes, el día del vencimiento y al día siguiente si sigue pendiente.';
  const sub = !rec ? 'La hoja tiene un Code.gs anterior: el dueño debe pegar el de la 2.1 para recibir recordatorios.'
    : sil ? `Silenciado: no llegarán recordatorios de ${plan?.modalidad === 'Recurrente' ? 'este gasto mensual' : 'este pago'}.`
    : !rec.activos ? cuando + ' Falta activarlos en la hoja: Presupuesto › Activar recordatorios.'
    : cuando + ` Le llegan a ${esc(L.persona(c.S, g.pagado_por)?.alias || String(L.persona(c.S, g.pagado_por)?.nombre || 'quien paga').split(' ')[0])}.`;
  return `<section class="card det-rec">
    <span class="det-rec-i${sil ? ' off' : ''}">${icono(sil ? 'campanaNo' : 'campana', 22)}</span>
    <span class="row-m"><span class="row-t">Recordatorios</span><span class="row-s">${sub}</span></span>
    ${rec ? `<button type="button" class="interruptor" role="switch" aria-checked="${!sil}" aria-label="Recordatorios de este pago" data-a="silenciar" data-id="${esc(g.id)}"><span></span></button>` : ''}
  </section>`;
}

/** 3.3 · ¿El gasto mensual sigue después de este mes? (sin fin o con un último mes posterior). */
const terminaDespues = (plan, g) => !num(plan.duracion_meses) || sumarMeses(plan.mes_inicio, num(plan.duracion_meses) - 1) > g.mes;

/** 3.6 · Franja de adjuntos: todas las miniaturas juntas, cada una se abre dentro de la app (sin enlaces a Drive). */
function adjuntosHtml(c, g, puedeAgregar) {
  const lista = evid.listar(g);
  const mas = puedeAgregar && lista.length < evid.MAX
    ? `<label class="adj-mas">${icono('foto', 20)}<span>Agregar</span><input type="file" accept="image/*" multiple class="sr" data-file="adj" aria-label="Agregar fotos o capturas al gasto"></label>` : '';
  if (!lista.length && !mas) return '';
  const tile = (x, i) => {
    const quien = x.p ? String(L.persona(c.S, x.p)?.alias || L.persona(c.S, x.p)?.nombre || '').split(' ')[0] : '';
    const m = evid.miniSync(x.id);
    return `<a class="adj-t" href="#/adjunto/${encodeURIComponent(g.id)}?n=${i}" aria-label="Ver ${esc((x.l || 'Comprobante').toLowerCase())} ${i + 1} de ${lista.length}">
      <span class="adj-img${m ? ' con-img' : ''}" data-mini="${esc(x.id)}"${m ? ` style="background-image:url(${m})"` : ''}><span class="adj-ic">${icono('foto', 22)}</span></span>
      <span class="lb">${esc(x.l || 'Comprobante')}</span>${quien || x.f ? `<span class="po">${esc([quien, x.f ? `${Number(x.f.slice(8, 10))} ${L.MESES_CORTOS[Number(x.f.slice(5, 7)) - 1].toLowerCase()}` : ''].filter(Boolean).join(' · '))}</span>` : ''}</a>`;
  };
  return `<section class="card det-adj" id="adjBox">
    <div class="adj-cab"><span class="row-t">${lista.length === 1 ? 'Comprobante' : 'Comprobantes'}</span><span class="row-s">${lista.length ? `${lista.length} · los ve todo el hogar` : 'Sin adjuntos'}</span></div>
    <div class="adj-tira">${lista.map(tile).join('')}${mas}</div>
    <p class="xs muted" id="adjEsp" hidden></p>
  </section>`;
}

const corto = (p) => esc(p?.alias || String(p?.nombre || '').split(' ')[0] || '');

export default {
  ver: {
    vista(c) {
      const { S, param: id, meta } = c;
      const g = st.fila('Gastos', id);
      if (!g) return `${encabezado({ titulo: 'Gasto' })}<main class="pad">${vacio('No encontré este gasto. Puede que se haya borrado al sincronizar.', '<a class="btn pri" href="#/gastos">Ir a Gastos</a>')}</main>`;
      const cat = L.categoria(S, g.categoria_id);
      const plan = g.plan_id ? L.idx(S).plan.get(g.plan_id) : null;
      const cerrado = L.mesCerrado(S, g.mes);
      const anulado = g.estado === L.ESTADO.ANUL;
      const pagado = g.estado === L.ESTADO.CONF;
      const vencido = !pagado && !anulado && g.fecha < new Date().toISOString().slice(0, 10);
      const pcts = L.pctsDeGasto(S, g);
      const filas = L.calcularReparto(num(g.monto_soles), pcts);
      const ps = L.personas(S);
      const pagador = L.persona(S, g.pagado_por);
      const ajenos = filas.filter((r) => r.persona_id !== g.pagado_por && r.monto_soles > 0);
      const prog = plan ? L.progresoPlan(S, plan) : null;
      const est = anulado ? ['', 'Anulado'] : pagado ? ['ok', 'Pagado'] : vencido ? ['bad', 'Por pagar · vencido'] : ['warn', 'Por pagar'];
      const repHogar = !g.plan_id ? null : null;
      const fila = (k, v) => `<div class="det-f"><span class="muted">${k}</span><span class="b">${v}</span></div>`;
      return `${encabezado({ titulo: '', derecha: !anulado && !cerrado ? `<a class="link det-editar" href="#/gasto/${esc(g.id)}">Editar</a>` : '' })}
      <main class="pad det">
        <section class="det-cab">
          ${placaCat(cat, 60)}
          <h1 class="det-t">${esc(g.nota || cat?.nombre || 'Gasto')}</h1>
          <div class="det-m num${anulado ? ' tachado' : ''}${sinMonto(g) ? ' por-def' : ''}">${esc(montoTxt(g))}</div>
          ${sinMonto(g) ? '<p class="sm muted center">Es un recordatorio mensual: escribe el monto cuando llegue el recibo (Editar), o al marcarlo como pagado.</p>' : ''}
          ${g.moneda !== 'PEN' && !sinMonto(g) ? `<div class="sm muted">${esc(fmt(num(g.monto_soles)))} al cambio de ${esc(String(g.tipo_cambio))}</div>` : ''}
          <span class="badge ${est[0]} det-est">${est[1]}</span>
        </section>

        <section class="card det-lista">
          ${fila('Categoría', `${esc(cat?.nombre || '—')}${cat?.grupo ? ` <span class="muted">· ${esc(cat.grupo)}</span>` : ''}`)}
          ${fila('Fecha', esc(fechaCorta(g.fecha)) + ' ' + esc(g.fecha.slice(0, 4)))}
          ${fila('Pagó', corto(pagador) || '—')}
          ${fila('Tipo', esc(g.tipo || '—'))}
          ${fila('Registró', corto(L.persona(S, g.registrado_por)) || '—')}
        </section>

        ${ps.length > 1 && filas.length ? `<section class="card det-rep">
          <div class="split vc"><span class="b">Le toca a cada uno</span>${placa('reparto', 'var(--accent)', 28)}</div>
          <div class="rr-bar" aria-hidden="true">${filas.filter((r) => r.monto_soles > 0).map((r) => `<span style="flex:${num(r.porcentaje)};background:${esc(L.persona(S, r.persona_id)?.color || '#888')}"></span>`).join('')}</div>
          <div class="rr-cols${ps.length > 2 ? ' muchas' : ''}">${ps.map((p) => { const r = filas.find((x) => x.persona_id === p.id); return `<div class="rr-p${r && r.monto_soles > 0 ? '' : ' cero'}"><span class="rr-n">${avatar(p, 20)} ${corto(p)}${p.id === meta.personaId ? ' <span class="muted">(tú)</span>' : ''}</span><span class="rr-m num">${esc(fmt(r ? r.monto_soles : 0))}</span><span class="rr-pct">${Number(num(r?.porcentaje || 0).toFixed(2))} %</span></div>`; }).join('')}</div>
          <p class="xs muted">${anulado ? 'Anulado: no cuenta en las cuentas entre ustedes.' : !ajenos.length ? 'Lo asume quien lo pagó: no cambia las cuentas entre ustedes.' : pagado ? `Pagó ${corto(pagador)}: lo que le toca a ${ajenos.map((r) => corto(L.persona(S, r.persona_id))).join(' y ')} ya está en las cuentas entre ustedes.` : `Cuando se marque como pagado, lo que le toca a ${ajenos.map((r) => corto(L.persona(S, r.persona_id))).join(' y ')} se sumará a las cuentas entre ustedes.`}</p>
        </section>` : ''}

        ${plan ? `<a class="card det-plan" href="${plan.modalidad === 'Cuotas' ? '#/plan/' + esc(plan.id) : '#/gasto/' + esc(g.id)}">
          <span class="split vc"><span class="b">${plan.modalidad === 'Cuotas' ? `Cuota ${esc(g.nro_cuota)} de ${esc(plan.nro_cuotas)}` : 'Gasto mensual'}</span><span class="link sm">${plan.modalidad === 'Cuotas' ? 'Ver y ajustar el plan' : 'Ajustar la repetición'} ${icono('adelante', 14)}</span></span>
          ${plan.modalidad === 'Cuotas' ? `<span class="plan-segs" aria-label="${prog.confirmadas} de ${prog.total} cuotas pagadas">${Array.from({ length: prog.total }, (_, i) => `<span class="${i < prog.confirmadas ? 'pag' : ''}"></span>`).join('')}</span>
          <span class="xs muted">${prog.confirmadas} de ${prog.total} pagadas · total ${esc(fmt(plan.monto_total, { moneda: plan.moneda }))}</span>` : `<span class="xs muted">${esc(plan.descripcion)} · ${num(plan.dia) >= 31 ? 'a fin de mes' : `el ${esc(String(num(plan.dia) || Number(g.fecha.slice(8, 10))))} de cada mes`}${num(plan.duracion_meses) ? `, hasta ${esc(nombreMes(sumarMeses(plan.mes_inicio, num(plan.duracion_meses) - 1)).toLowerCase())}` : ', sin fin'}</span>`}
        </a>
        ${plan.modalidad === 'Recurrente' && plan.estado !== 'Cancelado' && !anulado && !cerrado && terminaDespues(plan, g) ? `<button type="button" class="btn sec det-terminar" data-a="terminar" data-id="${esc(g.id)}">Terminar en ${esc(nombreMes(g.mes, { anio: false }).toLowerCase())}</button>` : ''}` : ''}

        ${g.estado === L.ESTADO.PROG && !cerrado ? tarjetaRecordatorio(c, g, plan) : ''}

        ${adjuntosHtml(c, g, !anulado && !cerrado)}

        ${cerrado ? `<div class="det-nota">${placa('cerrado', 'var(--muted)', 28)}<span class="sm">${esc(nombreMes(g.mes))} está cerrado: este gasto ya no se puede cambiar. El administrador puede reabrir el mes en Cuentas.</span></div>` : ''}

        <div class="det-acc">
          ${anulado ? (!cerrado ? `<button class="btn pri" data-a="restaurar" data-id="${esc(g.id)}">Restaurar gasto</button>` : '')
            : cerrado ? '' : pagado ? `<button class="btn sec" data-a="desconfirmar" data-id="${esc(g.id)}">Volver a «por pagar»</button>`
            : `<button class="btn pri" data-a="confirmar" data-id="${esc(g.id)}">${icono('check', 18)} Marcar como pagado</button>`}
          ${!anulado && !cerrado ? `<button class="btn ghost bad-t" data-a="anular" data-id="${esc(g.id)}">Anular gasto</button>` : ''}
        </div>
      </main>`;
    },
    montar(raiz, c) {
      evid.pintarMiniaturas(raiz);
      const g = st.fila('Gastos', c.param);
      if (!g) return;
      const nota = (n, lista) => { const p = raiz.querySelector('#adjEsp'); if (p) { p.hidden = !n; p.textContent = n ? `${n} ${n === 1 ? 'adjunto' : 'adjuntos'} por subir${lista || ''}.` : ''; } };
      evid.enEspera(g.id).then((e) => nota(e.length, evid.estadoCola.error ? ': ' + mensajeError(evid.estadoCola.error) : ' (se suben al volver la conexión)')).catch(() => {});
      raiz.querySelectorAll('input[data-file="adj"]').forEach((inp) => inp.addEventListener('change', async () => {
        const archivos = [...(inp.files || [])];
        inp.value = '';
        const libres = evid.MAX - evid.listar(st.fila('Gastos', g.id)).length - (await evid.enEspera(g.id)).length;
        if (!archivos.length) return;
        if (archivos.length > libres) c.avisar(libres > 0 ? `Caben ${libres} más: se agregan las primeras ${libres}.` : `Máximo ${evid.MAX} adjuntos por gasto.`, 'bad');
        const cat = L.categoria(c.S, g.categoria_id);
        let k = 0;
        for (const file of archivos.slice(0, Math.max(0, libres))) {
          try {
            const ev = await evid.comprimir(file);
            k++;
            await evid.encolar(g.id, ev, `${g.fecha} ${cat?.nombre || 'gasto'} ${fmt(num(g.monto), { moneda: g.moneda })}${k > 1 ? ` (${k})` : ''}.jpg`, { etiqueta: evid.listar(st.fila('Gastos', g.id)).length || k > 1 ? 'Otro' : '' });
          } catch (err) { c.avisar(err.message, 'bad'); }
        }
        if (k) { c.avisar(k === 1 ? 'Subiendo el adjunto…' : `Subiendo ${k} adjuntos…`); evid.procesarCola().then(() => c.render()).catch(() => {}); evid.enEspera(g.id).then((e) => nota(e.length, ' (se suben al volver la conexión)')); }
      }));
    },
    acciones: {
      confirmar(c, d) { marcarPagado(c, d.id); },
      desconfirmar(c, d) {
        ops.desconfirmarGasto(d.id);
        c.avisar('Vuelve a estar por pagar', '', { l: 'Deshacer', fn: (c2) => { ops.confirmarGasto(d.id); c2.avisar('Marcado como pagado'); } });
      },
      restaurar(c, d) { pedirRestaurar(c, d.id); },
      // 3.4 · «No recordar este pago»: se guarda en el Code.gs (vale para todos los celulares del hogar).
      async silenciar(c, d) {
        const g = st.fila('Gastos', d.id);
        if (!g) return;
        const meta = st.getMeta();
        const ya = silenciado(meta, g);
        const cambiar = async (silenciar) => {
          // Al silenciar se usa el gasto mensual completo; al reactivar se quitan los dos.
          const actual = st.getMeta().recordatorios?.silencio || [];
          const ids = silenciar ? [g.plan_id || g.id] : [g.id, g.plan_id].filter((x) => x && actual.includes(x));
          let lista = actual;
          for (const id of ids) {
            const res = await llamar(st.getMeta(), { action: 'silenciar', id, silenciar });
            if (!res || !res.ok) throw new Error(res?.error || 'respuesta_invalida');
            lista = res.silencio || [];
          }
          st.setMeta({ recordatorios: { ...(st.getMeta().recordatorios || {}), silencio: lista } });
        };
        try {
          await cambiar(!ya);
          c.render();
          c.avisar(ya ? 'Volverán los recordatorios de este pago' : 'Listo: no se recordará este pago', '', { l: 'Deshacer', fn: async (c2) => { try { await cambiar(ya); c2.render(); } catch (e) { c2.avisar(mensajeError(e.message), 'bad'); } } });
        } catch (e) { c.avisar(mensajeError(e.message), 'bad'); }
      },
      // 3.3: terminar un gasto mensual en este mes (por ejemplo, en julio): este mes queda y se anulan los siguientes.
      terminar(c, d) {
        const g = st.fila('Gastos', d.id);
        const plan = g && st.fila('Planes', g.plan_id);
        if (!plan) return;
        const siguen = (L.idx(c.S).gastosPorPlan.get(plan.id) || []).filter((x) => x.estado === L.ESTADO.PROG && x.mes > g.mes && !L.mesCerrado(c.S, x.mes));
        const mes = nombreMes(g.mes).toLowerCase();
        c.preguntar({
          titulo: `¿Terminar en ${mes}?`,
          html: `<p class="sm">«${esc(plan.descripcion || g.nota || 'Gasto mensual')}» se repite por última vez en <b>${esc(mes)}</b>. Este mes se mantiene${g.estado === L.ESTADO.PROG ? ' (por pagar)' : ''}.</p>
            <p class="sm">${siguen.length ? `Se anulan ${siguen.length === 1 ? 'el mes programado que sigue' : `los ${siguen.length} meses programados que siguen`} (${esc(nombreMes(siguen[0].mes, { anio: false }).toLowerCase())}${siguen.length > 1 ? ` a ${esc(nombreMes(siguen[siguen.length - 1].mes, { anio: false }).toLowerCase())}` : ''}).` : 'No hay meses programados después.'}</p>
            <p class="xs muted">Si cambias de idea, edita el gasto y elige «Sin fin»: los meses vuelven.</p>`,
          botones: [{ l: `Sí, terminar en ${nombreMes(g.mes, { anio: false }).toLowerCase()}`, estilo: 'danger', fn: (c2) => {
            const antes = { duracion: num(plan.duracion_meses) };
            ops.actualizarPlan(plan.id, { terminar: true }, g.mes);
            c2.avisar(`Termina en ${mes}`, '', { l: 'Deshacer', fn: (c3) => { ops.actualizarPlan(plan.id, { duracion: antes.duracion }, g.mes); c3.avisar('Vuelve a repetirse'); } });
          } }],
          cancelar: 'No, que siga'
        });
      },
      anular(c, d) { pedirAnular(c, d.id); }
    }
  }
};
