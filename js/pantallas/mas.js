// Menú «Más» y pantallas de configuración del mes: ingresos, presupuesto, tipo de cambio, ajustes.

import * as L from '../logic.js';
import * as ops from '../ops.js';
import * as st from '../store.js';
import { esc, fmt, fmt0, nombreMes, sumarMeses, parseMonto, num, r2, mesActual, SIMBOLO, APP_VERSION } from '../util.js';
import { encabezado, barraMes, tabbar, fila, avatar, icono, alerta, segmentado, dinero0 } from '../ui.js';
import { lineaSync, tarjetaPropuesta, usarPropuesta, placa } from './comun.js';
import { borrarDemo } from '../demo.js';
import { leerMascota, guardarMascota, svgDe, COLORES as COLORES_MASC, NOMBRES as NOMBRES_MASC, EDAD as EDAD_MASC, UMBRAL as UMBRAL_MASC } from '../mascota.js';
import { pendientes as fotosPendientes, procesarCola, estadoCola } from '../evidencia.js';
import { mensajeError } from '../api.js';
import { leerDiagnostico, borrarDiagnostico, appInstaladaIOS } from '../voz.js';
import { ACENTOS, PERSONAL, colorDe, MODOS, ESTILOS, MATERIALES, ESQUINAS, ICONOS, leerTema, guardarTema, leerIcono, guardarIcono, AUTO_TIPOS, modoEfectivo, textoAutomatico, elegirAspecto, ponerAutomatico, lugarSol, solDelDia, horaCorta } from '../tema.js';

const flecha = icono('adelante', 18);

const menu = {
  vista(c) {
    const { S, yo, admin, mes } = c;
    const tc = L.tipoCambioDelMes(S, mes);
    const avisosTxt = c.meta.demo ? 'No disponibles en el modo de ejemplo' : c.meta.avisos ? 'Activados en este iPhone' : 'Desactivados';
    const t = leerTema();
    const aspecto = t.modo === 'auto' ? 'Automático' : t.modo === 'dark' ? 'Oscuro' : 'Claro';
    const color = t.acento === PERSONAL ? 'Color propio' : ACENTOS.find((a) => a.v === t.acento)?.l || 'Verde';
    const sinVer = L.novedadesSinVer(S, yo?.id, c.meta.novedadesVistas || '');
    // 3.0 · Tres grupos: lo de este iPhone, lo que comparten (lo edita el administrador) y los datos.
    return `${encabezado({ titulo: 'Hogar y ajustes' })}
    <main class="pad ajustes30">
      <section class="card list">
        ${fila({ izq: avatar(yo, 48), titulo: `<span class="mid">${esc(yo?.nombre || '')}</span>`, sub: `${esc(yo?.rol || '')} · en este iPhone`, der: flecha, href: '#/ajustes' })}
      </section>
      <h3 class="sec-t">Para ti <span>solo en este iPhone</span></h3>
      <section class="card list">
        ${fila({ izq: placa('campana', '#B3362A', 34), titulo: 'Avisos de gastos nuevos', sub: avisosTxt, der: flecha, href: '#/avisos' })}
        ${fila({ izq: placa('porPagar', '#2F5D8A', 34), titulo: 'Novedades', sub: sinVer ? `${sinVer} sin ver · lo que registró la otra persona` : 'Lo que registró la otra persona', der: flecha, href: '#/novedades' })}
        ${fila({ izq: placa('porDia', 'var(--accent)', 34), titulo: 'Aspecto, color e ícono', sub: `${esc(aspecto)} · ${esc(color)} · ${esc(ESTILOS.find((m) => m.v === t.estilo)?.l || '')}`, der: flecha, href: '#/apariencia' })}
      </section>
      <h3 class="sec-t">El hogar <span>${admin ? 'lo ven todos' : 'solo lectura'}</span></h3>
      <section class="card list">
        ${fila({ izq: placa('hogarTodos', '#A23B72', 34), titulo: 'Personas y participación', sub: Object.entries(L.participacion(S, mes)).map(([id, p]) => `${esc(L.persona(S, id)?.alias || L.persona(S, id)?.nombre || '')} ${p} %`).join(' · '), der: flecha, href: '#/personas' })}
        ${fila({ izq: placa('sueldo', '#2E7D6B', 34), titulo: 'Ingresos', sub: `Sueldos de ${esc(nombreMes(mes).toLowerCase())}`, der: flecha, href: '#/ingresos' })}
        ${fila({ izq: placa('meta', 'var(--accent)', 34), titulo: 'Presupuesto y topes', sub: `${esc(fmt0(L.presupuestoMes(S, mes)))} en ${esc(nombreMes(mes).toLowerCase())}`, der: flecha, href: '#/presupuesto' })}
        ${fila({ izq: placa('olla', '#B4532A', 34), titulo: 'Categorías y grupos', sub: `${L.categorias(S).length} categorías en ${L.grupos(S).length} grupos`, der: flecha, href: '#/categorias' })}
        ${fila({ izq: placa('extra', '#8A6D1F', 34), titulo: 'Tipo de cambio', sub: tc ? `US$ 1 = S/ ${tc}` : 'Sin cargar este mes', der: flecha, href: '#/cambio' })}
      </section>
      <h3 class="sec-t">Datos y conexión</h3>
      <section class="card list">
        ${fila({ izq: placa('compromisos', '#6B4FA0', 34), titulo: 'Compromisos', sub: 'Cuotas y gastos mensuales que vienen', der: flecha, href: '#/compromisos' })}
        ${fila({ izq: placa('porPagar', '#B4532A', 34), titulo: 'Calendario de pagos', sub: 'Qué se paga cada día del mes', der: flecha, href: '#/calendario' })}
        ${fila({ izq: placa('regla', '#2F5D8A', 34), titulo: 'Reporte de gastos', sub: 'Filtrar, agrupar y exportar a Excel', der: flecha, href: '#/reporte' })}
        ${(() => { const n = S.Gastos.filter((g) => g.estado === L.ESTADO.ANUL).length; return fila({ izq: placa('anulado', '#9B2C1F', 34), titulo: 'Gastos anulados', sub: n ? `${n} para revisar o restaurar` : 'Ninguno por ahora', der: flecha, href: '#/anulados' }); })()}
        ${fila({ izq: placa(c.sync.error ? 'sinConexion' : 'nubeOk', c.sync.error ? '#B26B00' : 'var(--accent)', 34), titulo: 'Ajustes y sincronización', sub: lineaSync(c).replace(/<[^>]+>/g, ''), der: flecha, href: '#/ajustes' })}
      </section>
      <p class="xs muted center">Presupuesto del Hogar · versión ${APP_VERSION}</p>
    </main>`;
  }
};

/* ----------------------------------------------------------- Ingresos --- */

const ingresos = {
  vista(c) {
    const { S, mes, estado: e } = c;
    const ps = L.personas(S);
    const total = L.ingresoMes(S, mes);
    return `${encabezado({ titulo: 'Ingresos' })}
    <main class="pad">
      ${barraMes(mes)}
      <p class="muted sm">El sueldo que registras se mantiene en los meses siguientes. Si cambia, regístralo en el mes del cambio: rige desde ese mes en adelante.</p>
      ${ps.map((p) => {
        const v = L.ingresoVigente(S, p.id, mes);
        const anterior = v?.propio ? L.ingresoVigente(S, p.id, sumarMeses(mes, -1)) : null;
        const puede = c.admin || p.id === c.meta.personaId;
        const k = 'm_' + p.id, km = 'mo_' + p.id;
        if (e[k] === undefined) { e[k] = v ? String(v.monto) : ''; e[km] = v?.moneda || 'PEN'; }
        const origen = !v ? '<span class="muted sm">Sin registrar</span>'
          : v.propio ? `<span class="row-s">${anterior ? `Cambió este mes (antes ${esc(fmt0(anterior.soles))})` : 'Registrado este mes'}</span>`
          : `<span class="row-s">Vigente desde ${esc(nombreMes(v.desde).toLowerCase())}</span>`;
        return `<section class="card stack">
          <div class="split vc">${avatar(p, 32)}<div class="grow"><div class="b">${esc(p.nombre)}</div>${v ? origen : ''}</div><div class="right">${v ? `<div class="mid">${dinero0(v.soles)}</div>` : origen}</div></div>
          ${puede ? `<div class="split gap"><input class="input" data-f="${k}" inputmode="decimal" placeholder="Sueldo mensual" value="${esc(e[k])}" aria-label="Sueldo de ${esc(p.nombre)}">
            ${segmentado(km, [{ v: 'PEN', l: 'S/' }, { v: 'USD', l: 'US$' }], e[km], 'Moneda')}</div>
            <button class="btn sec" data-a="guardar" data-p="${esc(p.id)}">${v && !v.propio ? `Cambiar desde ${esc(nombreMes(mes).toLowerCase())}` : 'Guardar'}</button>
            ${v?.propio && anterior ? `<button class="link bad-t" data-a="quitar" data-p="${esc(p.id)}">Quitar el cambio de este mes (vuelve a ${esc(fmt0(anterior.soles))})</button>` : ''}` : ''}
        </section>`;
      }).join('')}
      <p class="sum-l">Ingreso del hogar: <strong>${dinero0(total)}</strong></p>
      ${tarjetaPropuesta(c, mes)}
    </main>`;
  },
  alCambiarMes(c) { Object.keys(c.estado).forEach((k) => delete c.estado[k]); },
  acciones: {
    'usar-propuesta'(c, d) { usarPropuesta(c, d, ops); },
    guardar(c, d) {
      const v = parseMonto(c.estado['m_' + d.p]);
      if (isNaN(v)) throw new ops.ErrorApp('Escribe el monto del sueldo.');
      const antes = L.ingresoVigente(c.S, d.p, c.mes);
      if (antes && !antes.propio && Math.abs(antes.monto - v) < 0.005 && antes.moneda === (c.estado['mo_' + d.p] || 'PEN')) { c.avisar('Es el mismo sueldo vigente: no hay nada que cambiar'); return; }
      ops.guardarIngreso(d.p, c.mes, v, c.estado['mo_' + d.p] || 'PEN');
      c.avisar(antes && !antes.propio ? `Nuevo sueldo desde ${nombreMes(c.mes).toLowerCase()}` : 'Sueldo guardado');
    },
    quitar(c, d) {
      ops.quitarIngreso(d.p, c.mes);
      delete c.estado['m_' + d.p];
      c.avisar('Se quitó el cambio de este mes');
    }
  }
};

/* -------------------------------------------------------- Presupuesto --- */

/** 3.5 · Suma de los topes y, si hay ingresos, cuánto queda sin asignar (P6), mientras se escriben. */
function sumaTopesHtml(S, mes, suma) {
  const ing = L.ingresoMes(S, mes);
  if (!(ing > 0)) return `Presupuesto del mes: <strong>${esc(fmt0(suma))}</strong>`;
  const libre = ing - suma;
  return `Presupuesto del mes: <strong>${esc(fmt0(suma))}</strong> de ${esc(fmt0(ing))} de ingresos ·
    <span class="${libre < -0.004 ? 'bad-t' : 'ok-t'}">${libre < -0.004 ? `${esc(fmt0(-libre))} por encima de los ingresos` : `${esc(fmt0(libre))} sin asignar`}</span>`;
}

const presupuesto = {
  vista(c) {
    const { S, mes, estado: e, admin } = c;
    const cats = L.categorias(S);
    const r = L.resumenMes(S, mes);
    const sug = L.topesSugeridos(S, mes);
    let suma = 0;
    let distintos = 0;
    const filas = cats.map((cat) => {
      const k = 't_' + cat.id;
      if (e[k] === undefined) e[k] = String(L.tope(S, mes, cat.id) || '');
      suma += num(parseMonto(e[k]) || 0);
      const uso = r.porCategoria.find((f) => f.cat.id === cat.id);
      const propio = !!L.topeExplicito(S, mes, cat.id);
      const s = sug.porCat.get(cat.id);
      const difiere = s && Math.abs(s - (parseMonto(e[k]) || 0)) > 0.5;
      if (difiere) distintos++;
      return `<div class="frow tope34"><label class="row-m" for="${k}"><span class="row-t">${esc(cat.nombre)}</span><span class="row-s">${uso?.usado ? 'Lleva ' + esc(fmt0(uso.usado)) : 'Sin gasto'}${!propio && L.tope(S, mes, cat.id) ? ' · viene de un mes anterior' : ''}</span>
        ${difiere && admin ? `<button type="button" class="chip sug-tope" data-a="usar-tope" data-id="${esc(cat.id)}" aria-label="Usar el promedio ${esc(fmt0(s))} para ${esc(cat.nombre)}">Promedio ${esc(fmt0(s))} · usar</button>` : ''}</label>
        <span class="pct-w">S/ <input id="${k}" class="inl num" data-f="${k}" inputmode="decimal" placeholder="Sin tope" value="${esc(e[k])}" ${admin ? '' : 'disabled'}></span></div>`;
    });
    return `${encabezado({ titulo: 'Presupuesto y topes' })}
    <main class="pad">
      ${barraMes(mes)}
      <p class="muted sm">El tope de cada categoría se mantiene en los meses siguientes hasta que lo cambies. El presupuesto del mes es la suma de los topes. Las alertas salen al ${L.umbral(S)} % del tope.</p>
      ${!admin ? alerta('info', 'Solo el administrador cambia los topes') : ''}
      ${admin && distintos ? `<section class="card sug34">${placa('regla', '#2F5D8A', 36)}<div class="row-m"><span class="row-t">Topes sugeridos</span><span class="row-s">Según lo que pagaron en ${sug.meses === 1 ? 'el mes anterior' : `los últimos ${sug.meses} meses`} (promedio por categoría, redondeado).</span></div><button type="button" class="btn sec mini" data-a="usar-topes">Usar todos</button></section>` : ''}
      <section class="card list">${filas.join('')}</section>
      <p class="sum-l" id="sumaTopes">${sumaTopesHtml(S, mes, suma)}</p>
      ${admin ? '<div class="actions"><button class="btn pri" data-a="guardar">Guardar topes</button></div>' : ''}
    </main>`;
  },
  alCambiarMes(c) { Object.keys(c.estado).forEach((k) => delete c.estado[k]); },
  alEscribir(c) {
    const suma = L.categorias(c.S).reduce((a, cat) => a + (parseMonto(c.estado['t_' + cat.id]) || 0), 0);
    const el = document.getElementById('sumaTopes');
    if (el) el.innerHTML = sumaTopesHtml(c.S, c.mes, suma);
  },
  acciones: {
    'usar-tope'(c, d) {
      const s = L.topesSugeridos(c.S, c.mes).porCat.get(d.id);
      if (s) { c.estado['t_' + d.id] = String(s); c.render(); }
    },
    'usar-topes'(c) {
      const sug = L.topesSugeridos(c.S, c.mes);
      let n = 0;
      sug.porCat.forEach((v, id) => { if (L.categoria(c.S, id) && L.activo(L.categoria(c.S, id))) { c.estado['t_' + id] = String(v); n++; } });
      c.render();
      c.avisar(n === 1 ? '1 tope sugerido: revísalo y toca Guardar' : `${n} topes sugeridos: revísalos y toca Guardar`);
    },
    guardar(c) {
      const topes = {};
      L.categorias(c.S).forEach((cat) => {
        const v = parseMonto(c.estado['t_' + cat.id]) || 0;
        if (Math.abs(v - L.tope(c.S, c.mes, cat.id)) > 0.004 || !L.topeExplicito(c.S, c.mes, cat.id)) topes[cat.id] = v;
      });
      ops.guardarTopes(c.mes, topes);
      c.avisar('Topes guardados');
    }
  }
};

/* ------------------------------------------------------ Tipo de cambio --- */

const cambio = {
  vista(c) {
    const { S, mes, estado: e, admin } = c;
    const actual = L.tipoCambioDelMes(S, mes);
    if (e.v === undefined) e.v = actual ? String(actual) : '';
    const hist = S.TiposCambio.filter((t) => t.moneda === 'USD').sort((a, b) => (a.mes < b.mes ? 1 : -1)).slice(0, 12);
    return `${encabezado({ titulo: 'Tipo de cambio' })}
    <main class="pad">
      ${barraMes(mes)}
      <p class="muted sm">Los gastos en dólares se convierten a soles con el tipo de cambio de su mes. Cada gasto guarda el que usó, así un cambio posterior no lo modifica.</p>
      <section class="card stack">
        <label class="lbl" for="tc">US$ 1 equivale a</label>
        <div class="monto-w"><span class="monto-s">S/</span><input id="tc" class="monto-i" data-f="v" inputmode="decimal" placeholder="3.75" value="${esc(e.v)}" ${admin ? '' : 'disabled'}></div>
        ${!actual && L.tipoCambio(S, mes) ? `<p class="muted sm">Mientras tanto se usa el del último mes cargado: S/ ${L.tipoCambio(S, mes)}.</p>` : ''}
        ${admin ? '<button class="btn pri" data-a="guardar">Guardar</button>' : alerta('info', 'Solo el administrador carga el tipo de cambio')}
      </section>
      ${hist.length ? `<h3 class="dia">Historial</h3><section class="card list">${hist.map((t) => fila({ titulo: esc(nombreMes(t.mes)), der: `<span class="amt">S/ ${esc(t.tipo_cambio)}</span>` })).join('')}</section>` : ''}
    </main>`;
  },
  alCambiarMes(c) { delete c.estado.v; },
  acciones: {
    guardar(c) { ops.guardarTipoCambio(c.mes, parseMonto(c.estado.v)); c.avisar('Tipo de cambio guardado'); }
  }
};

/* -------------------------------------------------------------- Ajustes --- */

function enlaceConexion(meta) {
  const base = location.href.split('#')[0];
  return `${base}#/conectar?u=${encodeURIComponent(meta.url || '')}&c=${encodeURIComponent(meta.token || '')}`;
}

const ajustes = {
  vista(c) {
    const { S, meta, admin, yo } = c;
    const standalone = window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone;
    return `${encabezado({ titulo: 'Ajustes' })}
    <main class="pad">
      <h3 class="dia">Quién usa este celular</h3>
      <section class="card list">
        ${fila({ izq: avatar(yo, 36), titulo: esc(yo?.nombre || ''), sub: esc(yo?.rol || ''), der: '<span class="link">Cambiar</span>', a: 'cambiar-persona' })}
      </section>
      <h3 class="dia">Avisos</h3>
      <section class="card list">
        ${fila({ izq: icono('campana', 22), titulo: 'Avisos de gastos nuevos', sub: meta.demo ? 'No disponibles en el modo de ejemplo' : meta.avisos ? 'Activados en este iPhone' : 'Desactivados', der: icono('adelante', 18), href: '#/avisos' })}
        ${fila({ izq: icono('micro', 22), titulo: 'Diagnóstico de voz', sub: (() => { const n = leerDiagnostico().length; return n ? `${n} intento${n === 1 ? '' : 's'} registrado${n === 1 ? '' : 's'} en este iPhone` : 'Sin intentos registrados'; })(), der: icono('adelante', 18), href: '#/diagvoz' })}
      </section>
      <h3 class="dia">Sincronización</h3>
      <section class="card stack">
        ${lineaSync(c)}
        <button class="btn sec" data-a="sync">${icono('sync', 18)} Sincronizar ahora</button>
        <div id="fotosCola"></div>
        ${!meta.demo && meta.url && meta.ultimoSync && (num(meta.schemaServidor) || 3) < 4 ? alerta('warn', 'La hoja tiene un Code.gs anterior', 'Los grupos y las cuotas dobles esperan en este celular hasta que el dueño de la hoja pegue el Code.gs de la versión 2.0 y publique una nueva versión.') : ''}
        ${!meta.demo && meta.url && meta.ultimoSync && (num(meta.schemaServidor) || 3) >= 4 && (parseFloat(meta.codigoServidor) || 0) < 2.1 ? `<p class="xs muted">La hoja tiene el Code.gs ${esc(meta.codigoServidor || '1.4')}: todo funciona, salvo ${(parseFloat(meta.codigoServidor) || 0) < 2 ? 'los avisos al celular y los recordatorios, que necesitan' : 'los recordatorios de pagos, que necesitan'} el de la 2.1.</p>` : ''}
        ${!meta.demo ? `<p class="xs muted ell">Hoja: ${esc(meta.url || '')}</p>` : ''}
      </section>
      ${admin && !meta.demo ? `<h3 class="dia">Sumar otro celular</h3>
      <section class="card stack">
        <p class="sm">Envía este enlace a la otra persona. Ella instala la app desde el enlace y, dentro de la app, lo pega en la pantalla de conexión.</p>
        <div class="split gap"><button class="btn sec" data-a="compartir">${icono('compartir', 18)} Compartir</button><button class="btn sec" data-a="copiar">${icono('copiar', 18)} Copiar</button></div>
        <p class="xs muted">El enlace incluye el código del hogar: compártelo solo con tu familia.</p>
      </section>` : ''}
      ${admin ? `<h3 class="dia">Alertas</h3>
      <section class="card stack">
        <label class="frow"><span class="muted">Avisar al llegar al</span><span class="pct-w"><input class="inl pct" data-f="umbral" inputmode="numeric" value="${esc(c.estado.umbral ?? L.umbral(S))}"> % del tope</span></label>
        <button class="btn sec" data-a="umbral">Guardar</button>
      </section>` : ''}
      ${!standalone ? `<h3 class="dia">Instalar en el iPhone</h3><section class="card"><p class="sm">En Safari, toca Compartir ${icono('compartir', 16)} y luego «Agregar a inicio». La app se abre como cualquier otra y funciona sin conexión.</p></section>` : ''}
      <h3 class="dia">Este celular</h3>
      <section class="card stack">
        ${meta.demo ? '<button class="btn sec" data-a="salir-demo">Salir del modo de ejemplo</button>' : ''}
        <button class="btn ghost bad-t" data-a="desconectar">Desconectar y borrar datos de este celular</button>
        <p class="xs muted">Los datos de la hoja no se borran.</p>
      </section>
      <p class="xs muted center" id="version">Presupuesto del Hogar · versión ${APP_VERSION}${!meta.demo && meta.ultimoSync ? ` · Code.gs ${esc(meta.codigoServidor || (num(meta.schemaServidor) >= 4 ? '1.4' : 'anterior'))}` : ''}</p>
      <p class="xs muted center">Copia en este celular: ${st.infoCopia().gastos} ${st.infoCopia().gastos === 1 ? 'gasto' : 'gastos'}, en ${esc(st.infoCopia().donde)}</p>
    </main>`;
  },
  montar() {
    // Fotos que aún esperan subir a Drive (por ejemplo, registradas sin conexión).
    fotosPendientes().then((n) => {
      const box = document.getElementById('fotosCola');
      if (!box || !n) return;
      box.innerHTML = `<div class="split gap sm"><span>${icono('foto', 16)} ${n} ${n === 1 ? 'foto espera' : 'fotos esperan'} subir a Drive</span><button type="button" class="link" data-a="subir-fotos">Subir ahora</button></div>
        ${estadoCola.error ? `<p class="xs bad-t">${esc(mensajeError(estadoCola.error))}</p>` : ''}`;
    }).catch(() => {});
  },
  acciones: {
    async 'subir-fotos'(c) {
      const n = await procesarCola();
      c.render();
      c.avisar(n ? `${n} ${n === 1 ? 'foto subida' : 'fotos subidas'}` : (estadoCola.error ? mensajeError(estadoCola.error) : 'Sin conexión: se reintenta después.'), n ? '' : 'bad');
    },
    'cambiar-persona'(c) {
      c.preguntar({ titulo: '¿Quién usa este celular?', texto: 'Los gastos nuevos aparecerán pagados por esta persona por defecto.',
        botones: L.personas(c.S).map((p) => ({ l: p.nombre, estilo: p.id === c.meta.personaId ? 'pri' : 'sec', fn: (c2) => { st.setMeta({ personaId: p.id }); c2.avisar('Listo'); } })) });
    },
    async compartir(c) {
      const url = enlaceConexion(c.meta);
      if (navigator.share) { try { await navigator.share({ title: 'Presupuesto del hogar', text: 'Instala la app de presupuesto del hogar con este enlace:', url }); } catch { /* cancelado */ } }
      else { await navigator.clipboard?.writeText(url); c.avisar('Enlace copiado'); }
    },
    async copiar(c) {
      try { await navigator.clipboard.writeText(enlaceConexion(c.meta)); c.avisar('Enlace copiado'); }
      catch { c.preguntar({ titulo: 'Copia este enlace', html: `<textarea class="input" rows="4" readonly>${esc(enlaceConexion(c.meta))}</textarea>`, botones: [] }); }
    },
    umbral(c) {
      const v = Math.round(num(c.estado.umbral));
      if (v < 1 || v > 100) throw new ops.ErrorApp('Escribe un porcentaje entre 1 y 100.');
      ops.setConfig('umbral_alerta', v); c.avisar('Guardado');
    },
    'salir-demo'(c) {
      c.preguntar({ titulo: 'Salir del modo de ejemplo', texto: 'Se borran los datos de ejemplo de este celular.', botones: [{ l: 'Salir', estilo: 'pri', fn: () => { borrarDemo(); st.reiniciar(); location.hash = '#/conectar'; location.reload(); } }] });
    },
    desconectar(c) {
      c.preguntar({ titulo: '¿Desconectar este celular?', texto: 'Se borra la copia local. Si hay cambios sin subir, se perderán. La hoja queda intacta.',
        botones: [{ l: 'Desconectar', estilo: 'danger', fn: () => { if (c.meta.demo) borrarDemo(); st.reiniciar(); location.hash = '#/conectar'; location.reload(); } }] });
    }
  }
};

/* ----------------------------------------------------------- Apariencia --- */

/** Enlace para agregar la app con otro ícono; trae la conexión para no tener que escribirla. */
function enlaceIcono(meta, icono) {
  const base = location.origin + location.pathname;
  return `${base}?icono=${icono}` + (meta.url ? `#/conectar?u=${encodeURIComponent(meta.url)}&c=${encodeURIComponent(meta.token || '')}` : '');
}

const apariencia = {
  // Color propio: se ve en vivo mientras se elige y la pantalla se redibuja al terminar.
  alEscribir(c, f, el, ev) {
    // Horario personalizado: se guarda al terminar de elegir la hora.
    if ((f === 'claroDesde' || f === 'oscuroDesde') && /^\d{2}:\d{2}$/.test(el.value)) {
      if (ev?.type === 'change') { guardarTema({ [f]: el.value, forzado: undefined }); c.render(); }
      return;
    }
    if (f !== 'acentoColor' || !/^#[0-9a-f]{6}$/i.test(el.value)) return;
    guardarTema({ acento: PERSONAL, acentoColor: el.value.toUpperCase() });
    if (ev?.type === 'change') c.render();
  },
  vista(c) {
    const t = leerTema();
    const glass = t.estilo === 'glass';
    const ico = leerIcono();
    const instalada = window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true;
    return `${encabezado({ titulo: 'Apariencia' })}
    <main class="pad has-tabs">
      ${seccionAspecto(c, t)}
      <h3 class="dia">Ícono de la app</h3>
      <div class="iconos" role="group" aria-label="Ícono de la app">
        ${ICONOS.map((i) => `<button type="button" class="icono-op${i.v === ico ? ' on' : ''}" data-a="icono" data-v="${i.v}" aria-pressed="${i.v === ico}">
          <img src="./icons/${i.v === 'verde' ? '' : i.v + '/'}icon-192.png" alt="" width="60" height="60" loading="lazy"><span>${esc(i.l)}</span></button>`).join('')}
      </div>
      ${c.estado.icoCambiado || ico !== 'verde' ? `<section class="card stack pasos-icono">
        <p class="sm"><strong>Para verlo en la pantalla de inicio</strong>, el iPhone pide agregar la app otra vez:</p>
        <ol class="sm">
          <li>Toca <strong>Copiar enlace con este ícono</strong>.</li>
          <li>Abre <strong>Safari</strong>, pega el enlace y toca <strong>Compartir › Agregar a inicio</strong>. Ya aparece el ícono nuevo.</li>
          <li>Abre la app desde el ícono nuevo, pega el mismo enlace y toca <strong>Conectar</strong>.</li>
          <li>Borra el ícono anterior: mantenlo presionado y toca <strong>Eliminar app</strong>.</li>
        </ol>
        <button type="button" class="btn pri" data-a="copiar-icono">${icono('copiar', 18)} Copiar enlace con este ícono</button>
        <p class="xs muted">${instalada ? 'Los datos están en la hoja, así que no se pierden. Antes de borrar el ícono anterior, revisa en Ajustes que no queden cambios por subir.' : 'Como estás en Safari, puedes tocar Compartir › Agregar a inicio ahora mismo.'} El enlace trae el código del hogar: no lo compartas fuera de la familia.</p>
      </section>` : '<p class="xs muted">Elige el ícono que verás en la pantalla de inicio del iPhone.</p>'}
      ${seccionMascota()}
      <h3 class="dia">Diseño</h3>
      ${segmentadoTema('estilo', ESTILOS, t.estilo, 'Diseño')}
      <p class="xs muted">${glass ? 'Liquid Glass: tarjetas, botones y barras de cristal que dejan ver el color de fondo, con la barra de pestañas flotante.' : 'Clásico: superficies sólidas y planas.'}</p>
      ${glass ? `<h3 class="dia">Material</h3>
      ${segmentadoTema('material', MATERIALES, t.material, 'Material')}
      <p class="xs muted">De más transparente (ultrafino) a más opaco (grueso). Si activas «Reducir transparencia» en el iPhone, el cristal se vuelve opaco.</p>` : ''}
      <h3 class="dia">Esquinas</h3>
      ${segmentadoTema('esquinas', ESQUINAS, t.esquinas, 'Esquinas')}
      <p class="xs muted">Squircle: curvatura continua, como las esquinas del iPhone. Redondeadas: arco circular.</p>
      <h3 class="dia">Formas concéntricas</h3>
      ${segmentadoTema('concentrico', [{ v: '1', l: 'Activadas' }, { v: '0', l: 'Desactivadas' }], t.concentrico ? '1' : '0', 'Formas concéntricas')}
      <p class="xs muted">El radio de lo que va dentro de una tarjeta es el de la tarjeta menos su margen, y las hojas flotantes siguen las esquinas de la pantalla.</p>
      <h3 class="dia">Color</h3>
      <div class="colores" role="group" aria-label="Color de la app">
        ${ACENTOS.map((a) => `<button type="button" class="color-op${a.v === t.acento ? ' on' : ''}" data-a="acento" data-v="${a.v}" aria-pressed="${a.v === t.acento}"><span class="color-dot" style="background:${a.c}">${a.v === t.acento ? icono('check', 18) : ''}</span><span class="color-l">${esc(a.l)}</span></button>`).join('')}
        <label class="color-op${t.acento === PERSONAL ? ' on' : ''}"><span class="color-dot propio" style="${t.acento === PERSONAL ? `background:${esc(colorDe(t))}` : ''}">${t.acento === PERSONAL ? icono('check', 18) : icono('mas', 18)}</span><span class="color-l">Propio</span>
          <input type="color" class="sr" data-f="acentoColor" value="${esc(colorDe({ ...t, acento: PERSONAL }))}" aria-label="Elegir un color propio"></label>
      </div>
      <p class="xs muted">${ACENTOS.length} colores y uno propio. Los tonos claros y oscuros se ajustan para que el texto se lea bien.</p>
      <h3 class="dia">Vista previa</h3>
      <section class="card stack">
        <div class="split sm"><span>Comida</span><span class="muted">S/ 865 de S/ 1,400</span></div>
        ${'<div class="track"><div class="fill ok" style="width:62%"></div></div>'}
        <div class="mini-c"><div class="xs muted">Contenido interior</div><div class="sm b">Radio concéntrico</div></div>
        <div class="chips"><span class="chip on">Seleccionado</span><span class="chip">Opción</span></div>
        <button type="button" class="btn pri" tabindex="-1">Botón principal</button>
      </section>
      <p class="xs muted">Se guarda solo en este celular; cada persona elige el suyo.</p>
    </main>`;
  },
  acciones: {
    icono(c, d) { guardarIcono(d.v); c.estado.icoCambiado = true; c.render(); },
    async 'copiar-icono'(c) {
      const url = enlaceIcono(c.meta, leerIcono());
      try { await navigator.clipboard.writeText(url); c.avisar('Enlace copiado: pégalo en Safari'); }
      catch { c.preguntar({ titulo: 'Copia este enlace', html: `<textarea class="input" rows="4" readonly>${esc(url)}</textarea>`, botones: [], cancelar: 'Cerrar' }); }
    },
    modo(c, d) { elegirAspecto(d.v); c.render(); },
    automatico(c) { ponerAutomatico(leerTema().modo !== 'auto'); c.render(); },
    'auto-tipo'(c, d) { guardarTema({ autoTipo: d.v, forzado: undefined }); c.render(); },
    ubicacion(c) {
      if (!navigator.geolocation) { c.avisar('Este navegador no da la ubicación', 'bad'); return; }
      c.estado.buscandoLugar = true; c.render();
      navigator.geolocation.getCurrentPosition((pos) => {
        // Con dos decimales (± 1 km) basta para el sol, y no se guarda más precisión de la necesaria.
        guardarTema({ lat: Math.round(pos.coords.latitude * 100) / 100, lon: Math.round(pos.coords.longitude * 100) / 100 });
        c.estado.buscandoLugar = false; c.render(); c.avisar('Horas del sol calculadas para tu ubicación');
      }, () => { c.estado.buscandoLugar = false; c.render(); c.avisar('No se pudo obtener la ubicación. Se usa la de tu zona horaria.', 'bad'); },
      { enableHighAccuracy: false, timeout: 15000, maximumAge: 86400000 });
    },
    'ubicacion-quitar'(c) { guardarTema({ lat: undefined, lon: undefined }); c.render(); },
    acento(c, d) { guardarTema({ acento: d.v }); c.render(); },
    estilo(c, d) { guardarTema({ estilo: d.v }); c.render(); },
    material(c, d) { guardarTema({ material: d.v }); c.render(); },
    esquinas(c, d) { guardarTema({ esquinas: d.v }); c.render(); },
    concentrico(c, d) { guardarTema({ concentrico: d.v === '1' }); c.render(); },
    'masc-ver'(c) { const v = !leerMascota().ver; guardarMascota({ ver: v }); c.render(); if (v) c.avisar('Moti pasea por Inicio, Gastos, Plan y Cuentas'); },
    'masc-sonido'(c) { guardarMascota({ sonido: !leerMascota().sonido }); c.render(); },
    'masc-color'(c, d) { guardarMascota({ color: d.v }); c.render(); }
  }
};

/** 3.4 · Mascota (3.4.3: Moti, el pug), opcional y solo en este celular. */
function seccionMascota() {
  const m = leerMascota();
  const sig = m.monedas < UMBRAL_MASC[2] ? 2 : m.monedas < UMBRAL_MASC[3] ? 3 : null;
  const desde = sig === 3 ? UMBRAL_MASC[2] : 0;
  const prog = sig ? Math.round((m.monedas - desde) / (UMBRAL_MASC[sig] - desde) * 100) : 100;
  const [a, l, d] = COLORES_MASC[m.color].c;
  return `<h3 class="dia">Mascota</h3>
  <section class="card masc-aj">
    <div class="masc-aj-cab">
      <div class="masc-prev" style="--cr:${a};--cr-light:${l};--cr-dark:${d}">${svgDe(m.etapa, 'sentado')}</div>
      <div class="row-m"><span class="row-t">${esc(NOMBRES_MASC[m.etapa])}, el pug ahorrador</span>
        <span class="xs muted">${m.ver ? `${esc(EDAD_MASC[m.etapa].charAt(0).toUpperCase() + EDAD_MASC[m.etapa].slice(1))} · ${m.monedas === 1 ? '1 moneda' : m.monedas + ' monedas'}` : 'Camina sobre la barra de pestañas, te sigue de pestaña en pestaña y te cuenta cómo va el mes.'}</span></div>
      <button type="button" class="interruptor" role="switch" aria-checked="${m.ver}" aria-label="Mostrar a la mascota" data-a="masc-ver"><span></span></button>
    </div>
    ${m.ver ? `<div class="masc-prog"><span class="track"><span class="fill ok" style="width:${prog}%"></span></span><span class="xs muted">${sig ? `${UMBRAL_MASC[sig] - m.monedas} ${UMBRAL_MASC[sig] - m.monedas === 1 ? 'moneda' : 'monedas'} para ${EDAD_MASC[sig]}` : 'Ya es adulto'}</span></div>
    <div class="ajuste-fila sep"><span class="ajuste-t"><span>Ladridos</span><span class="xs muted">Ladra solo cuando lo tocas</span></span>
      <button type="button" class="interruptor" role="switch" aria-checked="${m.sonido}" aria-label="Ladridos" data-a="masc-sonido"><span></span></button></div>
    <div class="ajuste-fila sep"><span class="ajuste-t"><span>Pañuelo</span></span>
      <span class="masc-cols" role="group" aria-label="Color del pañuelo">${Object.entries(COLORES_MASC).map(([k, v]) => `<button type="button" class="masc-col${k === m.color ? ' on' : ''}" style="background:${v.c[0]}" data-a="masc-color" data-v="${k}" aria-pressed="${k === m.color}" aria-label="${esc(v.l)}"></button>`).join('')}</span></div>` : ''}
  </section>
  <p class="xs muted">Solo en este celular. Tócalo para que te cuente algo del mes, mantenlo presionado para acariciarlo y arrástralo para moverlo. Gana una moneda por cada gasto que anotas y crece: cachorro, joven (con medalla) y adulto (con su atado de ahorros). Cambia de postura: camina, saluda, celebra, duerme y te muestra su moneda. Se esconde al escribir y en las hojas.</p>`;
}

/** Celular en miniatura para elegir Claro u Oscuro (como en Ajustes › Pantalla y brillo). */
const miniTel = (modo) => `<span class="mini-tel ${modo}" aria-hidden="true">
  <span class="mt-hora">9:41</span><span class="mt-t"></span>
  <span class="mt-card"><span class="mt-l w70"></span><span class="mt-l w40"></span><span class="mt-bar"></span></span>
  <span class="mt-card"><span class="mt-l w55"></span><span class="mt-l w80"></span></span>
  <span class="mt-tab"><span></span><span></span><span></span><span class="mt-mas"></span></span>
</span>`;

function seccionAspecto(c, t) {
  const auto = t.modo === 'auto';
  const sistemaOscuro = window.matchMedia?.('(prefers-color-scheme: dark)').matches;
  const visto = modoEfectivo(t) || (sistemaOscuro ? 'dark' : 'light');
  const tipo = t.autoTipo || 'sistema';
  const op = (v, l) => `<button type="button" class="aspecto-op${visto === v ? ' on' : ''}" role="radio" aria-checked="${visto === v}" data-a="modo" data-v="${v}">
    ${miniTel(v)}<span class="aspecto-l">${l}</span><span class="radio" aria-hidden="true">${visto === v ? icono('check', 14) : ''}</span></button>`;
  let detalle = '';
  if (auto && tipo === 'sol') {
    const l = lugarSol(t);
    const sol = solDelDia(new Date(), l.lat, l.lon);
    detalle = `<div class="ajuste-sub">
      <p class="sm">${sol ? `Hoy en ${esc(l.nombre)}: claro desde las <b>${horaCorta(sol.sale)}</b> y oscuro desde las <b>${horaCorta(sol.pone)}</b>.` : 'Hoy no hay salida ni puesta del sol en tu ubicación: se usa claro de 7:00 a 19:00.'}</p>
      ${l.exacto ? '<button type="button" class="link" data-a="ubicacion-quitar">Usar la zona horaria del iPhone</button>'
        : `<button type="button" class="link" data-a="ubicacion" ${c.estado.buscandoLugar ? 'disabled' : ''}>${c.estado.buscandoLugar ? 'Buscando…' : 'Usar mi ubicación exacta'}</button>`}
    </div>`;
  } else if (auto && tipo === 'horario') {
    detalle = `<div class="ajuste-sub horas">
      <label class="ajuste-fila"><span>${icono('sol', 18)} Claro desde</span><input type="time" class="hora-in" data-f="claroDesde" value="${esc(t.claroDesde || '07:00')}"></label>
      <label class="ajuste-fila"><span>${icono('luna', 18)} Oscuro desde</span><input type="time" class="hora-in" data-f="oscuroDesde" value="${esc(t.oscuroDesde || '22:00')}"></label>
    </div>`;
  }
  return `<h3 class="dia">Aspecto</h3>
  <section class="card aspecto">
    <div class="aspecto-ops" role="radiogroup" aria-label="Aspecto">${op('light', 'Claro')}${op('dark', 'Oscuro')}</div>
    <div class="ajuste-fila sep">
      <span class="ajuste-t"><span>Automático</span>${auto ? `<span class="xs muted" id="auto-txt">${esc(textoAutomatico(t))}</span>` : ''}</span>
      <button type="button" class="interruptor" role="switch" aria-checked="${auto}" aria-label="Automático" data-a="automatico"><span></span></button>
    </div>
  </section>
  ${auto ? `<h3 class="dia">Cuándo cambia</h3>
  <section class="card list aspecto-tipos" role="radiogroup" aria-label="Cuándo cambia">
    ${AUTO_TIPOS.map((a) => `<button type="button" class="row tipo-op" role="radio" aria-checked="${tipo === a.v}" data-a="auto-tipo" data-v="${a.v}">
      <span class="row-m"><span class="row-t">${esc(a.l)}</span><span class="row-s">${esc(a.d)}</span></span>
      <span class="tipo-check">${tipo === a.v ? icono('check', 20) : ''}</span></button>
      ${tipo === a.v ? detalle : ''}`).join('')}
  </section>` : ''}
  <p class="xs muted">${auto ? (tipo === 'sistema' ? 'La app se ve clara u oscura igual que el iPhone.' : 'Si tocas Claro u Oscuro, queda así hasta el próximo cambio, como en el iPhone.') : 'Con Automático desactivado, la app se queda siempre en el aspecto elegido.'}</p>`;
}

function segmentadoTema(k, opciones, sel, label) {
  return `<div class="seg" role="group" aria-label="${esc(label)}">${opciones.map((o) => `<button type="button" class="${o.v === sel ? 'on' : ''}" data-a="${k}" data-v="${o.v}" aria-pressed="${o.v === sel}">${esc(o.l)}</button>`).join('')}</div>`;
}


/* --------------------------------------------- 3.8.5 · Diagnóstico de voz --- */

const FIN_TXT = { texto: 'Entregó texto', 'colgado-tras-fondo': 'Colgado (sin texto)', 'sin-resultado': 'No escuchó nada', 'no-speech': 'No escuchó nada',
  cancelado: 'Cancelado', 'segundo-plano': 'Cortado: app en segundo plano', pagehide: 'Cortado: app cerrada', 'not-allowed': 'Sin permiso', 'service-not-allowed': 'Sin permiso',
  network: 'Sin conexión', 'audio-capture': 'Micrófono no disponible' };

function textoDiagnostico(lista) {
  const cab = [`App ${APP_VERSION} · ${appInstaladaIOS() ? 'instalada (inicio)' : 'navegador'} · ${navigator.userAgent.replace(/^.*?\(([^)]*)\).*$/, '$1').slice(0, 60)}`];
  return cab.concat(lista.map((r, i) => {
    const h = new Date(r.t).toLocaleString('es-PE', { hour12: false });
    const ev = (r.eventos || []).map(([ms, n, d]) => `   ${String(ms).padStart(5)} ms ${n}${d ? ' · ' + d : ''}`).join('\n');
    return `#${lista.length - i} ${h} · v${r.v} · ${r.via || 'iphone'} · uso ${r.uso ?? '?'} en la página · segundo plano ${r.fondo ?? '?'}${r.vigilado ? ' · vigilado' : ''}\n   → ${FIN_TXT[r.fin] || r.fin} (${r.ms ?? '?'} ms)${ev ? '\n' + ev : ''}`;
  })).join('\n');
}

const diagvoz = {
  vista() {
    const lista = leerDiagnostico();
    return `${encabezado({ titulo: 'Diagnóstico de voz' })}
    <main class="pad">
      <p class="muted sm">Lo que respondió el micrófono en cada intento de dictado en este iPhone (los últimos 15). Si la voz falla, comparte este texto para revisarlo.</p>
      ${lista.length ? `<section class="card list">${lista.map((r, i) => `<details class="diag-i"><summary class="row"><span class="row-m"><span class="row-t">${esc(FIN_TXT[r.fin] || r.fin)}</span><span class="row-s">${esc(new Date(r.t).toLocaleString('es-PE', { hour12: false }))} · intento ${esc(String(r.uso ?? '?'))} en la apertura${r.fondo ? ' · tras segundo plano' : ''}</span></span><span class="muted sm num">${esc(String(Math.round((r.ms || 0) / 100) / 10))} s</span></summary><pre class="xs">${esc((r.eventos || []).map(([ms, n, d]) => `${String(ms).padStart(5)} ms ${n}${d ? ' · ' + d : ''}`).join('\n') || 'Sin eventos')}</pre></details>`).join('')}</section>
      <div class="actions"><button class="btn pri" data-a="compartir-diag">Compartir el diagnóstico</button><button class="btn sec" data-a="copiar-diag">Copiar</button><button class="btn sec" data-a="borrar-diag">Borrar</button></div>`
      : '<section class="card"><p class="sm muted">Todavía no hay intentos. Dicta un gasto y vuelve aquí.</p></section>'}
    </main>`;
  },
  acciones: {
    async 'compartir-diag'(c) {
      const t = textoDiagnostico(leerDiagnostico());
      if (navigator.share) { try { await navigator.share({ title: 'Diagnóstico de voz', text: t }); return; } catch { /* cancelado */ return; } }
      try { await navigator.clipboard.writeText(t); c.avisar('Copiado'); } catch { c.avisar('No se pudo compartir'); }
    },
    async 'copiar-diag'(c) {
      try { await navigator.clipboard.writeText(textoDiagnostico(leerDiagnostico())); c.avisar('Diagnóstico copiado'); } catch { c.avisar('No se pudo copiar'); }
    },
    'borrar-diag'(c) { borrarDiagnostico(); c.render(); c.avisar('Diagnóstico borrado'); }
  }
};

export default { mas: menu, ingresos, presupuesto, cambio, ajustes, apariencia, diagvoz };
export { r2, SIMBOLO, mesActual };
