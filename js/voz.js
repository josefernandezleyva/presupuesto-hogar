// 3.8 · Reconocimiento de voz del propio celular (Web Speech API). Sin claves ni servicios contratados:
// en iPhone lo resuelve el reconocimiento de Apple, igual que el dictado del teclado.
// 3.8.1 · En la app instalada en la pantalla de inicio de iPhone el API existe y enciende el micrófono,
// pero no devuelve texto ni termina (fallo conocido de iOS). Por eso:
//   - en esa situación se usa de entrada el dictado del teclado (appInstaladaIOS);
//   - si en otro caso no llega texto en unos segundos, o «Listo» no recibe respuesta, se corta y se avisa.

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
const SIN_TEXTO_MS = 7000;   // sin ningún resultado en este tiempo: el reconocimiento no está funcionando
const CIERRE_MS = 1500;      // tras «Listo», espera máxima a que el sistema cierre

let actual = null;

/** Errores con los que no vale la pena reintentar el micrófono en este celular: se pasa al teclado. */
export const BLOQUEO = new Set(['not-allowed', 'service-not-allowed', 'audio-capture', 'language-not-supported', 'sin-resultado', 'no-inicia', 'sin-soporte']);

/**
 * Empieza a escuchar. Debe llamarse dentro del toque de la persona (iOS lo exige).
 * cb: { parcial(texto, final), fin(texto), error(codigo) }. Devuelve true si arrancó.
 * Se garantiza una sola llamada final (fin o error).
 */
export function escuchar(cb, intento = 0) {
  const R = Rec();
  if (!R) { cb.error?.('sin-soporte'); return false; }
  if (actual) { actual.ses.reemplazada = true; try { actual.r.abort(); } catch { /* */ } actual = null; }
  const ses = { texto: '', fallo: '', resultados: 0, cerrada: false, reemplazada: false, timers: [] };
  const r = new R();
  const cerrar = (tipo, valor) => {
    if (ses.cerrada || ses.reemplazada) return;
    ses.cerrada = true;
    ses.timers.forEach(clearTimeout);
    if (actual?.r === r) actual = null;
    try { r.abort(); } catch { /* */ }
    if (tipo === 'error') cb.error?.(valor); else cb.fin?.(valor);
  };
  r.lang = IDIOMAS[intento] || 'es-ES';
  r.interimResults = true;
  r.continuous = false;
  r.maxAlternatives = 1;
  r.onresult = (ev) => {
    let t = '', fin = false;
    for (let i = 0; i < ev.results.length; i++) { t += ev.results[i][0].transcript; if (ev.results[i].isFinal) fin = true; }
    ses.texto = t.trim();
    ses.resultados++;
    cb.parcial?.(ses.texto, fin);
  };
  r.onerror = (ev) => { ses.fallo = ev.error || 'error'; };
  r.onend = () => {
    if (ses.cerrada || ses.reemplazada) return;
    if (ses.fallo === 'language-not-supported' && intento + 1 < IDIOMAS.length) {
      ses.cerrada = true; ses.timers.forEach(clearTimeout); if (actual?.r === r) actual = null;
      escuchar(cb, intento + 1);
      return;
    }
    if (ses.fallo && ses.fallo !== 'aborted' && !ses.texto) cerrar('error', ses.fallo);
    else cerrar('fin', ses.texto);
  };
  try { r.start(); } catch { cb.error?.('no-inicia'); return false; }
  actual = { r, ses, cerrar };
  ses.timers.push(setTimeout(() => { if (!ses.resultados) cerrar('error', 'sin-resultado'); }, SIN_TEXTO_MS));
  return true;
}

/** «Listo»: pide cerrar y, si el sistema no responde, cierra igual con lo que haya. */
export function parar() {
  const a = actual;
  if (!a) return;
  try { a.r.stop(); } catch { /* */ }
  a.ses.timers.push(setTimeout(() => {
    if (a.ses.texto) a.cerrar('fin', a.ses.texto);
    else a.cerrar('error', a.ses.resultados ? 'no-speech' : 'sin-resultado');
  }, CIERRE_MS));
}
/** Cancelar sin resultado (salir de la pantalla). */
export function cancelar() {
  const a = actual;
  if (!a) return;
  a.ses.reemplazada = true;
  a.ses.timers.forEach(clearTimeout);
  actual = null;
  try { a.r.abort(); } catch { /* */ }
}
export const escuchando = () => !!actual;
