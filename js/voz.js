// 3.8 · Reconocimiento de voz del propio celular (Web Speech API). Sin claves ni servicios contratados:
// en iPhone lo resuelve el reconocimiento de Apple, igual que el dictado del teclado.
// Si el sistema no lo permite (algunas versiones de iOS lo bloquean dentro de la app instalada),
// quien llama recibe el error y ofrece el dictado del teclado.

const Rec = () => globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition || null;
export const soporta = () => !!Rec();

const IDIOMAS = ['es-PE', 'es-MX', 'es-ES'];
let actual = null;

/** Errores con los que no vale la pena reintentar el micrófono en este celular: se pasa al teclado. */
export const BLOQUEO = new Set(['not-allowed', 'service-not-allowed', 'audio-capture', 'language-not-supported']);

/**
 * Empieza a escuchar. Debe llamarse dentro del toque de la persona (iOS lo exige).
 * cb: { parcial(texto, final), fin(texto), error(codigo) }. Devuelve true si arrancó.
 */
export function escuchar(cb, intento = 0) {
  const R = Rec();
  if (!R) { cb.error?.('sin-soporte'); return false; }
  if (actual) { actual._reemplazado = true; try { actual.abort(); } catch { /* */ } actual = null; }
  let texto = '';
  let fallo = '';
  const r = new R();
  r.lang = IDIOMAS[intento] || 'es-ES';
  r.interimResults = true;
  r.continuous = false;
  r.maxAlternatives = 1;
  r.onresult = (ev) => {
    let t = '', fin = false;
    for (let i = 0; i < ev.results.length; i++) { t += ev.results[i][0].transcript; if (ev.results[i].isFinal) fin = true; }
    texto = t.trim();
    cb.parcial?.(texto, fin);
  };
  r.onerror = (ev) => { fallo = ev.error || 'error'; };
  r.onend = () => {
    if (actual === r) actual = null;
    if (r._reemplazado) return;
    if (fallo === 'language-not-supported' && intento + 1 < IDIOMAS.length) { escuchar(cb, intento + 1); return; }
    if (fallo && fallo !== 'aborted' && !texto) cb.error?.(fallo);
    else cb.fin?.(texto);
  };
  try { r.start(); } catch (err) { cb.error?.('no-inicia'); return false; }
  actual = r;
  return true;
}

export function parar() {
  const r = actual;
  actual = null;
  try { r?.stop(); } catch { /* ya terminó */ }
}
export const escuchando = () => !!actual;
