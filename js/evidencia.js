// Adjuntos de un gasto (3.6): hasta MAX fotos o capturas por gasto, comprimidas en el celular y guardadas en Drive.
// Si no hay conexión, quedan en una cola del celular y se suben en la próxima sincronización.
// Se ven SIEMPRE dentro de la app (la hoja las entrega con el código del hogar): nadie necesita permiso de Drive.

import * as idb from './idb.js';
import * as st from './store.js';
import { llamar } from './api.js';
import { uuid } from './util.js';

/** Reduce la imagen a 1600 px y JPEG: una foto de 4 MB queda en unos 250 KB. */
export async function comprimir(file, max = 1600, calidad = 0.72) {
  if (!file || !/^image\//.test(file.type || 'image/')) throw new Error('Elige una imagen.');
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, ko) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = () => ko(new Error('No se pudo leer la imagen. Prueba con otra foto o una captura.'));
      i.src = url;
    });
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * k)), h = Math.max(1, Math.round(img.naturalHeight * k));
    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    const dataUrl = cv.toDataURL('image/jpeg', calidad);
    return { mime: 'image/jpeg', data: dataUrl.split(',')[1], w, h };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export const MAX = 6;
export const ETIQUETAS = ['Comprobante', 'Captura', 'Otro'];

export const urlDe = (ev) => (ev ? `data:${ev.mime};base64,${ev.data}` : '');
export const tamanoKB = (ev) => Math.round((ev?.data?.length || 0) * 0.75 / 1024);

/* ----------------------------------------------------------- Formato --- */
/*
 * Dónde se guarda la lista: en la misma columna de siempre, `evidencia_id` de la hoja Gastos (sin cambiar la hoja).
 *  · Un adjunto sin etiqueta: el id de Drive solo, como antes (los celulares con la versión anterior lo siguen leyendo).
 *  · Varios, o con etiqueta: un JSON corto [{i: id, l: etiqueta, p: persona que lo subió, f: fecha ISO}].
 */
export function listar(g) {
  const v = String(g?.evidencia_id || '').trim();
  if (!v) return [];
  if (v[0] === '[') {
    try {
      return JSON.parse(v).filter((x) => x && x.i).map((x) => ({ id: String(x.i), l: x.l || '', p: x.p || '', f: x.f || '' }));
    } catch { return []; }
  }
  return [{ id: v, l: '', p: '', f: '' }];
}

export function serializar(items) {
  const l = (items || []).filter((x) => x && x.id);
  if (!l.length) return '';
  if (l.length === 1 && !l[0].l && !l[0].p && !l[0].f) return l[0].id;
  return JSON.stringify(l.map((x) => ({ i: x.id, ...(x.l ? { l: x.l } : {}), ...(x.p ? { p: x.p } : {}), ...(x.f ? { f: x.f } : {}) })));
}

/** Pone la lista de adjuntos ya subidos de un gasto (conserva lo demás de la fila). */
export function fijarLista(gastoId, items) {
  const g = st.fila('Gastos', gastoId);
  if (!g) return;
  const nueva = serializar(items);
  if (nueva === String(g.evidencia_id || '')) return;
  st.guardarUno('Gastos', { id: gastoId, evidencia_id: nueva, evidencia_url: items.length && items[0].id === listar(g)[0]?.id ? (g.evidencia_url || '') : '' });
}

/* ---------------------------------------------------------- Imágenes --- */

const cargarImg = (src) => new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ko(new Error('No se pudo leer la imagen.')); i.src = src; });

/** Miniatura cuadrada de 160 px (JPEG) a partir de una imagen ya comprimida {mime, data}. */
export async function miniaturaDe(ev, lado = 160) {
  const img = await cargarImg(urlDe(ev));
  const k = Math.max(lado / img.naturalWidth, lado / img.naturalHeight);
  const w = img.naturalWidth * k, h = img.naturalHeight * k;
  const cv = document.createElement('canvas');
  cv.width = lado; cv.height = lado;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, lado, lado);
  ctx.drawImage(img, (lado - w) / 2, (lado - h) / 2, w, h);
  return cv.toDataURL('image/jpeg', 0.7);
}

// Miniaturas ya calculadas en esta sesión (para que se vean al instante al redibujar la pantalla).
const minis = new Map();
export const miniSync = (id) => minis.get(id) || '';

/** Imagen completa de un adjunto: la guardada en el celular o la que entrega la hoja (se guarda para la próxima). */
export async function traer(id) {
  const c = await idb.leer('cache', id);
  if (c) return c;
  const r = await llamar(st.getMeta(), { action: 'evidencia', id });
  if (!r || !r.ok) throw new Error(r?.error || 'respuesta_invalida');
  const ev = { mime: r.mime, data: r.data };
  await idb.guardar('cache', id, ev);
  return ev;
}

/** Miniatura de un adjunto ya subido. La primera vez baja la imagen y la reduce; después sale del celular. */
export async function miniatura(id) {
  if (minis.has(id)) return minis.get(id);
  let m = await idb.leer('cache', 'mini:' + id);
  if (!m) {
    m = await miniaturaDe(await traer(id));
    await idb.guardar('cache', 'mini:' + id, m);
  }
  minis.set(id, m);
  return m;
}

/**
 * Rellena las miniaturas de la pantalla: cada elemento [data-mini="id"] recibe su imagen de fondo.
 * Se baja de a 2 a la vez para no saturar la hoja; las que fallan quedan con el icono (no rompen nada).
 */
let cola = [];
let activos = 0;
export function pintarMiniaturas(raiz) {
  raiz.querySelectorAll('[data-mini]').forEach((el) => {
    const id = el.dataset.mini;
    if (el.dataset.listo === id) return;
    const ya = minis.get(id);
    if (ya) { el.style.backgroundImage = `url(${ya})`; el.dataset.listo = id; el.classList.add('con-img'); return; }
    if (!cola.some((x) => x.id === id)) cola.push({ id });
  });
  const siguiente = () => {
    while (activos < 2 && cola.length) {
      const { id } = cola.shift();
      activos++;
      miniatura(id).catch(() => '').finally(() => {
        activos--;
        const m = minis.get(id);
        if (m) document.querySelectorAll(`[data-mini="${CSS.escape(id)}"]`).forEach((el) => { el.style.backgroundImage = `url(${m})`; el.dataset.listo = id; el.classList.add('con-img'); });
        siguiente();
      });
    }
  };
  siguiente();
}

/* ------------------------------------------------------------- Cola --- */

let contador = 0;
const clavePend = (gastoId, k) => `${gastoId}#${k}`;
const gastoDeClave = (clave) => String(clave).split('#')[0];

/** Pone un adjunto nuevo en la cola de subida. `etiqueta` es Comprobante, Captura u Otro. */
export async function encolar(gastoId, ev, nombre, { etiqueta = '' } = {}) {
  // La clave ordena por hora de llegada: los adjuntos se suben (y se ven) en el orden en que se agregaron.
  const k = Date.now().toString(36).padStart(9, '0') + (++contador % 1296).toString(36).padStart(2, '0');
  const meta = st.getMeta();
  await idb.guardar('pendientes', clavePend(gastoId, k), { ...ev, nombre, l: etiqueta, p: meta.personaId || '', f: new Date().toISOString() });
  procesarCola();
  return k;
}

/** Adjuntos en espera de un gasto (incluye los de la versión anterior, que se guardaban solo con el id del gasto). */
export async function enEspera(gastoId) {
  const out = [];
  for (const clave of await idb.claves('pendientes')) {
    if (gastoDeClave(clave) !== gastoId) continue;
    const p = await idb.leer('pendientes', clave);
    if (p) out.push({ clave, l: p.l || '', ev: { mime: p.mime, data: p.data } });
  }
  return out;
}

export const quitarEnEspera = (clave) => idb.borrar('pendientes', clave);

/** Pasa los adjuntos en espera de un gasto a otro (cuando un pago único se vuelve un plan). */
export async function mover(de, a) {
  for (const clave of await idb.claves('pendientes')) {
    if (gastoDeClave(clave) !== de) continue;
    const p = await idb.leer('pendientes', clave);
    if (!p) continue;
    const resto = String(clave).includes('#') ? String(clave).split('#')[1] : uuid().slice(0, 8);
    await idb.guardar('pendientes', clavePend(a, resto), p);
    await idb.borrar('pendientes', clave);
  }
  procesarCola();
}

export const pendientes = async () => (await idb.claves('pendientes')).length;

/** Último problema al subir fotos (vacío si todo va bien). */
export const estadoCola = { error: '' };
const ERRORES_RED = new Set(['sin_conexion', 'tiempo_agotado', 'ocupado']);

let enCurso = null;
/** Sube los adjuntos en cola. Se llama al guardar y después de cada sincronización. */
export function procesarCola() {
  if (enCurso) return enCurso;
  enCurso = (async () => {
    const meta = st.getMeta();
    if (!meta.url && !meta.demo) return 0;
    let subidas = 0;
    // Se repasa la cola hasta vaciarla: otros adjuntos pueden entrar mientras uno viaja.
    for (let vuelta = 0; vuelta < 20; vuelta++) {
      let avanzo = false, fallo = false;
      for (const clave of await idb.claves('pendientes')) {
        const gid = gastoDeClave(clave);
        const p = await idb.leer('pendientes', clave);
        const g = st.fila('Gastos', gid);
        if (!p) continue;
        if (!g || Number(g.eliminado) === 1) { await idb.borrar('pendientes', clave); avanzo = true; continue; }
        try {
          const r = await llamar(meta, { action: 'subirEvidencia', gastoId: gid, mime: p.mime, nombre: p.nombre, data: p.data, reemplaza: '' });
          if (!r || !r.ok) throw new Error(r?.error || 'respuesta_invalida');
          await idb.guardar('cache', r.id, { mime: p.mime, data: p.data });
          // La lista se lee de nuevo aquí: otro adjunto pudo cambiar mientras este viajaba.
          const actual = listar(st.fila('Gastos', gid)).filter((x) => x.id !== p.reemplaza);
          fijarLista(gid, [...actual, { id: r.id, l: p.l || '', p: p.p || '', f: p.f || '' }]);
          const nuevo = st.fila('Gastos', gid);
          if (nuevo && !nuevo.evidencia_url && r.url && listar(nuevo).length === 1) st.guardarUno('Gastos', { id: gid, evidencia_url: r.url });
          await idb.borrar('pendientes', clave);
          estadoCola.error = '';
          subidas++; avanzo = true;
        } catch (e) {
          // Sin conexión u otro problema: se reintenta en la próxima sincronización.
          estadoCola.error = ERRORES_RED.has(e.message) ? '' : e.message;
          fallo = true;
          break;
        }
      }
      if (fallo || !avanzo) break;
    }
    return subidas;
  })().finally(() => { enCurso = null; });
  return enCurso;
}
