// Reconocimiento de voz del propio celular (Web Speech API). Sin claves ni servicios contratados:
// en iPhone lo resuelve el reconocimiento de Apple.
//
// 3.8.4 · Lo observado en el iPhone de la casa con la app instalada:
//   - en la primera apertura funciona (pide permisos de micrófono y reconocimiento y entrega texto);
//   - tras pasar a segundo plano y volver, enciende el micrófono pero no entrega texto («Escuchando…» para siempre).
// iOS congela la página al irse a segundo plano sin avisar después; por eso:
//   1. al ocultarse la página se corta en el acto cualquier escucha (y se suelta el micrófono);
//   2. se cuenta cuántas veces pasó a segundo plano; si después de eso no llega texto en 3 s, se avisa con
//      el código 'colgado-tras-fondo' para que la pantalla recargue la app (iOS exige luego un toque para escuchar).

const Rec = () => globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition || null;
export const soporta = () => !!Rec();

/** iPhone/iPad con la app abierta desde la pantalla de inicio (no en Safari). */
export function appInstaladaIOS() {
  const nav = globalThis.navigator || {};
  const ios = /iPhone|iPad|iPod/.test(nav.userAgent || '') || (nav.platform === 'MacIntel' && nav.maxTouchPoints > 1);
  const sola = nav.standalone === true || !!globalThis.matchMedia?.('(display-mode: standalone)').matches;
  return ios && sola;
}

const IDIOMAS = ['es-PE', 'es-MX', 'es-ES'];
export const ESPERA_TRAS_FONDO_MS = 5000; // tras volver de segundo plano: sin texto en este tiempo = colgado
const SIN_TEXTO_MS = 7000;                // apertura normal: sin ningún resultado = no se escuchó nada
const CIERRE_MS = 1500;                   // tras «Listo», espera máxima a que el sistema cierre
const MAX_MS = 25000;                     // tope absoluto de una escucha: nunca se queda en «Escuchando…»
const PAUSA_MS = 2500;                    // con texto ya recibido, sin novedades en este tiempo = terminó la frase

let actual = null;
let vecesFondo = 0;
export const vecesEnFondo = () => vecesFondo;

if (globalThis.document) {
  // Debe ser síncrono: después de esto iOS congela la página y no corre nada más.
  document.addEventListener('visibilitychange', () => { if (document.hidden) { vecesFondo++; cancelar(); } });
  globalThis.addEventListener?.('pagehide', () => cancelar());
}

/** Errores de permiso: no vale la pena reintentar hasta que la persona cambie el permiso. */
export const PERMISO = new Set(['not-allowed', 'service-not-allowed']);

/**
 * Empieza a escuchar. Debe llamarse dentro del toque de la persona (iOS lo exige).
 * cb: { parcial(texto, final), fin(texto), error(codigo), evento(nombre, detalle) }. Devuelve true si arrancó.
 * opciones: { esperaMs } tiempo máximo sin resultados antes de dar por colgado el reconocimiento.
 * Se garantiza una sola llamada final (fin o error).
 */
export function escuchar(cb, opciones = {}, intento = 0) {
  const R = Rec();
  if (!R) { cb.error?.('sin-soporte'); return false; }
  if (actual) { actual.ses.reemplazada = true; try { actual.r.abort(); } catch { /* */ } actual = null; }
  const trasFondo = opciones.trasFondo ?? vecesFondo > 0;
  const espera = opciones.esperaMs ?? (trasFondo ? ESPERA_TRAS_FONDO_MS : SIN_TEXTO_MS);
  const ses = { texto: '', fallo: '', resultados: 0, cerrada: false, reemplazada: false, timers: [], t0: Date.now() };
  const r = new R();
  const ev = (n, d) => cb.evento?.(n, d, Date.now() - ses.t0);
  const cerrar = (tipo, valor) => {
    if (ses.cerrada || ses.reemplazada) return;
    ses.cerrada = true;
    ses.timers.forEach((x) => { clearTimeout(x); clearInterval(x); });
    if (actual?.r === r) actual = null;
    try { r.abort(); } catch { /* */ }
    ev(tipo === 'error' ? 'final-error' : 'final-texto', valor);
    if (tipo === 'error') cb.error?.(valor); else cb.fin?.(valor);
  };
  r.lang = IDIOMAS[intento] || 'es-ES';
  r.interimResults = true;
  r.continuous = false;
  r.maxAlternatives = 1;
  ['start', 'audiostart', 'soundstart', 'speechstart', 'speechend', 'soundend', 'audioend'].forEach((n) => { r['on' + n] = () => ev(n); });
  r.onresult = (e) => {
    let t = '', fin = false;
    for (let i = 0; i < e.results.length; i++) { t += e.results[i][0].transcript; if (e.results[i].isFinal) fin = true; }
    ses.texto = t.trim();
    // iOS a veces entrega resultados vacíos aunque no esté oyendo: solo cuenta el texto real.
    if (ses.texto) { ses.resultados++; ses.ultimo = Date.now(); }
    ev('result', ses.texto);
    cb.parcial?.(ses.texto, fin);
  };
  r.onerror = (e) => { ses.fallo = e.error || 'error'; ev('error', ses.fallo); };
  r.onend = () => {
    ev('end');
    if (ses.cerrada || ses.reemplazada) return;
    if (ses.fallo === 'language-not-supported' && intento + 1 < IDIOMAS.length) {
      ses.cerrada = true; ses.timers.forEach(clearTimeout); if (actual?.r === r) actual = null;
      escuchar(cb, opciones, intento + 1);
      return;
    }
    if (ses.fallo && ses.fallo !== 'aborted' && !ses.texto) cerrar('error', ses.fallo);
    else if (!ses.texto && trasFondo) cerrar('error', 'colgado-tras-fondo');
    else cerrar('fin', ses.texto);
  };
  try { r.start(); } catch { cb.error?.('no-inicia'); return false; }
  actual = { r, ses, cerrar, trasFondo };
  ev('pedido', `${r.lang}${trasFondo ? ' · tras segundo plano' : ''}`);
  ses.timers.push(setTimeout(() => { if (!ses.resultados) cerrar('error', trasFondo ? 'colgado-tras-fondo' : 'sin-resultado'); }, espera));
  // Con texto recibido: si el sistema no cierra solo tras una pausa, se cierra con lo que hay.
  const vigilar = setInterval(() => {
    if (ses.cerrada || ses.reemplazada) { clearInterval(vigilar); return; }
    if (ses.resultados && Date.now() - ses.ultimo > PAUSA_MS) { clearInterval(vigilar); cerrar('fin', ses.texto); }
  }, 500);
  ses.timers.push(vigilar);
  ses.timers.push(setTimeout(() => {
    if (ses.texto) cerrar('fin', ses.texto); else cerrar('error', trasFondo ? 'colgado-tras-fondo' : 'sin-resultado');
  }, MAX_MS));
  return true;
}

/** «Listo»: pide cerrar y, si el sistema no responde, cierra igual con lo que haya. */
export function parar() {
  const a = actual;
  if (!a) return;
  try { a.r.stop(); } catch { /* */ }
  a.ses.timers.push(setTimeout(() => {
    if (a.ses.texto) a.cerrar('fin', a.ses.texto);
    else a.cerrar('error', a.trasFondo ? 'colgado-tras-fondo' : a.ses.resultados ? 'no-speech' : 'sin-resultado');
  }, CIERRE_MS));
}
/** Cortar sin resultado (salir de la pantalla o pasar a segundo plano). Síncrono. */
export function cancelar() {
  const a = actual;
  if (!a) return;
  a.ses.reemplazada = true;
  a.ses.timers.forEach(clearTimeout);
  actual = null;
  try { a.r.abort(); } catch { /* */ }
}
export const escuchando = () => !!actual;

/* ---- Recuperación por recarga (máximo una vez cada 90 s, para no entrar en un bucle) ---- */
const CLAVE = 'pp1:vozRecarga';
const VENTANA_MS = 90000;
/** Marca y recarga la app. Devuelve false si ya se recargó hace poco (no recarga otra vez). */
export function recargarPorVoz(ruta = '#/nuevo') {
  let previo = 0;
  try { previo = Number(JSON.parse(localStorage.getItem(CLAVE) || '{}').t) || 0; } catch { /* */ }
  if (Date.now() - previo < VENTANA_MS) return false;
  try { localStorage.setItem(CLAVE, JSON.stringify({ t: Date.now(), ruta })); } catch { return false; }
  try { history.replaceState(null, '', ruta); } catch { /* */ }
  location.reload();
  return true;
}
/** ¿Esta carga viene de una recarga por voz reciente? (se usa para avisar «toca el micrófono otra vez»). */
export function vieneDeRecarga() {
  try { const t = Number(JSON.parse(localStorage.getItem(CLAVE) || '{}').t) || 0; return Date.now() - t < VENTANA_MS ? t : 0; } catch { return 0; }
}
export function olvidarRecarga() { try { localStorage.removeItem(CLAVE); } catch { /* */ } }
