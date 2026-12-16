// 3.6 · Visor de adjuntos: pantalla completa, deslizar entre los adjuntos de un gasto.
// Las imágenes llegan por la app (la hoja las entrega con el código del hogar): no abre Drive ni pide permisos.

import * as L from '../logic.js';
import * as st from '../store.js';
import * as evid from '../evidencia.js';
import { esc, fechaCorta } from '../util.js';
import { icono } from '../ui.js';
import { mensajeError } from '../api.js';

const corto = (p) => String(p?.alias || p?.nombre || '').split(' ')[0];
const puedeEditar = (S, g) => g && g.estado !== L.ESTADO.ANUL && !L.mesCerrado(S, g.mes);
const cuando = (f) => (f ? `${fechaCorta(f.slice(0, 10))}, ${new Date(f).toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit', hour12: false })}` : '');

// Imágenes completas ya abiertas en esta sesión (se acotan para no llenar la memoria).
const abiertas = new Map();
const recordar = (id, ev) => { abiertas.set(id, evid.urlDe(ev)); if (abiertas.size > 8) abiertas.delete(abiertas.keys().next().value); };

export default {
  adjunto: {
    iniciar(c) { c.estado.n = Math.max(0, Number(c.query.n) || 0); },
    vista(c) {
      const g = st.fila('Gastos', c.param);
      const lista = g ? evid.listar(g) : [];
      if (!g || !lista.length) return `<main class="visor"><div class="visor-bar"><button data-a="atras">Cerrar</button></div><div class="visor-pasos"><div class="visor-paso"><p>Este gasto ya no tiene adjuntos.</p></div></div></main>`;
      const n = Math.min(c.estado.n, lista.length - 1);
      const it = lista[n];
      const quien = it.p ? corto(L.persona(c.S, it.p)) : '';
      const titulo = g.nota || L.categoria(c.S, g.categoria_id)?.nombre || 'Gasto';
      return `<main class="visor" aria-label="Adjuntos de ${esc(titulo)}">
        <div class="visor-bar"><button type="button" data-a="atras">Cerrar</button><span id="visorN" aria-live="polite">${n + 1} de ${lista.length}</span></div>
        <div class="visor-pasos" id="visorPasos">${lista.map((x, i) => `<div class="visor-paso" data-id="${esc(x.id)}" data-i="${i}">${abiertas.has(x.id) ? `<img src="${abiertas.get(x.id)}" alt="${esc(x.l || 'Comprobante')} ${i + 1} de ${lista.length}">` : '<p>Cargando…</p>'}</div>`).join('')}</div>
        <div class="visor-pie">
          <div class="visor-cap" id="visorCap"><b>${esc(it.l || 'Comprobante')}</b><span>${[quien && `Subido por ${esc(quien)}`, cuando(it.f), esc(titulo)].filter(Boolean).join(' · ')}</span></div>
          ${lista.length > 1 ? `<div class="visor-mini" id="visorMini">${lista.map((x, i) => `<button type="button" class="${i === n ? 'on' : ''}" data-a="ir-adj" data-i="${i}" data-mini="${esc(x.id)}" aria-label="Ir al adjunto ${i + 1}"></button>`).join('')}</div>` : ''}
          ${puedeEditar(c.S, g) ? `<div class="visor-acc"><button type="button" data-a="etiqueta-adj">Cambiar etiqueta</button><button type="button" class="bad" data-a="quitar-adj">Quitar</button></div>` : ''}
        </div>
      </main>`;
    },
    montar(raiz, c) {
      const g = st.fila('Gastos', c.param);
      const lista = g ? evid.listar(g) : [];
      const cont = raiz.querySelector('#visorPasos');
      if (!cont || !lista.length) return;
      evid.pintarMiniaturas(raiz);
      const n = Math.min(c.estado.n, lista.length - 1);
      cont.scrollLeft = n * cont.clientWidth;
      // Carga cada imagen una vez; la del adjunto abierto va primero.
      [lista[n], ...lista.filter((_, i) => i !== n)].forEach((x) => {
        if (abiertas.has(x.id)) return;
        evid.traer(x.id).then((ev) => {
          recordar(x.id, ev);
          const p = raiz.querySelector(`.visor-paso[data-id="${CSS.escape(x.id)}"]`);
          if (p) p.innerHTML = `<img src="${abiertas.get(x.id)}" alt="${esc(x.l || 'Comprobante')}">`;
        }).catch((err) => {
          const p = raiz.querySelector(`.visor-paso[data-id="${CSS.escape(x.id)}"]`);
          if (p) p.innerHTML = `<p>${esc(mensajeError(err.message))}</p>`;
        });
      });
      // Al deslizar se actualizan contador, pie y miniatura activa sin redibujar la pantalla.
      let t;
      cont.addEventListener('scroll', () => {
        clearTimeout(t);
        t = setTimeout(() => {
          const i = Math.round(cont.scrollLeft / Math.max(1, cont.clientWidth));
          if (i === c.estado.n || !lista[i]) return;
          c.estado.n = i;
          const x = lista[i];
          const quien = x.p ? corto(L.persona(c.S, x.p)) : '';
          raiz.querySelector('#visorN').textContent = `${i + 1} de ${lista.length}`;
          raiz.querySelector('#visorCap').innerHTML = `<b>${esc(x.l || 'Comprobante')}</b><span>${[quien && `Subido por ${esc(quien)}`, cuando(x.f), esc(g.nota || L.categoria(c.S, g.categoria_id)?.nombre || 'Gasto')].filter(Boolean).join(' · ')}</span>`;
          raiz.querySelectorAll('#visorMini button').forEach((b, k) => b.classList.toggle('on', k === i));
        }, 60);
      }, { passive: true });
    },
    acciones: {
      'ir-adj'(c, d) {
        const cont = document.getElementById('visorPasos');
        if (cont) cont.scrollTo({ left: Number(d.i) * cont.clientWidth, behavior: 'smooth' });
      },
      'etiqueta-adj'(c) {
        const g = st.fila('Gastos', c.param);
        const lista = g ? evid.listar(g) : [];
        const it = lista[c.estado.n];
        if (!it) return;
        c.preguntar({
          titulo: '¿Qué es este adjunto?',
          botones: evid.ETIQUETAS.map((l) => ({ l, estilo: (it.l || evid.ETIQUETAS[0]) === l ? 'pri' : 'sec', fn: (c2) => {
            const fresco = evid.listar(st.fila('Gastos', c2.param));
            const k = fresco.findIndex((x) => x.id === it.id);
            if (k < 0) return;
            fresco[k] = { ...fresco[k], l: l === evid.ETIQUETAS[0] ? '' : l };
            evid.fijarLista(c2.param, fresco);
            c2.render();
          } })),
          cancelar: 'Cancelar'
        });
      },
      'quitar-adj'(c) {
        const g = st.fila('Gastos', c.param);
        const lista = g ? evid.listar(g) : [];
        const it = lista[c.estado.n];
        if (!it) return;
        c.preguntar({
          titulo: '¿Quitar este adjunto?',
          texto: 'Deja de verse en el gasto. El archivo sigue en tu Drive.',
          botones: [{ l: 'Quitar', estilo: 'danger', fn: (c2) => {
            const fresco = evid.listar(st.fila('Gastos', c2.param)).filter((x) => x.id !== it.id);
            evid.fijarLista(c2.param, fresco);
            if (!fresco.length) c2.volver('inicio');
            else { c2.estado.n = Math.min(c2.estado.n, fresco.length - 1); c2.render(); }
            c2.avisar('Adjunto quitado');
          } }],
          cancelar: 'Cancelar'
        });
      }
    }
  }
};
