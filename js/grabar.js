// 3.9 · Grabación de voz dentro de la app (funciona también en el iPhone con la app instalada).
// No usa MediaRecorder: toma el sonido del micrófono, lo baja a 16 kHz mono y arma un WAV pequeño
// (≈32 KB por segundo) que el Apps Script envía a transcribir. Así no dependemos del formato que elija cada celular.
// Se detiene solo cuando la persona se calla (tras haber hablado), con «Listo», o a los 30 s.

const AC = () => globalThis.AudioContext || globalThis.webkitAudioContext || null;
export const soporta = () => !!(globalThis.navigator?.mediaDevices?.getUserMedia && AC());

const HZ = 16000;
const UMBRAL = 0.018;        // nivel (RMS) que cuenta como voz
const SILENCIO_MS = 1600;    // silencio tras hablar que da por terminada la frase
const SIN_VOZ_MS = 7000;     // si en este tiempo no se oye nada, se corta
const MAX_MS = 30000;

let actual = null;

/**
 * Empieza a grabar. Llamar dentro del toque (iOS exige el gesto para el audio).
 * cb: { nivel(0..1), tiempo(ms), fin({ wav: base64, ms }), error(codigo) } · codigo: permiso | sin-voz | sin-soporte | fallo
 */
export function grabar(cb) {
  const Ctx = AC();
  if (!soporta()) { cb.error?.('sin-soporte'); return false; }
  cancelar();
  let ctx;
  try { ctx = new Ctx(); ctx.resume?.(); } catch { cb.error?.('sin-soporte'); return false; }
  const ses = { ctx, stream: null, nodo: null, fuente: null, trozos: [], hablo: false, ultimoVoz: 0, inicio: performance.now(), cerrada: false, timer: 0 };
  actual = ses;

  const cerrar = (tipo, valor) => {
    if (ses.cerrada) return;
    ses.cerrada = true;
    clearInterval(ses.timer);
    try { ses.nodo?.disconnect(); ses.fuente?.disconnect(); } catch { /* */ }
    // Soltar el micrófono siempre: evita que iOS deje de grabar al reabrir la app.
    ses.stream?.getTracks().forEach((t) => { try { t.stop(); } catch { /* */ } });
    try { ses.ctx.close(); } catch { /* */ }
    if (actual === ses) actual = null;
    if (tipo === 'fin') cb.fin?.(valor); else if (tipo === 'error') cb.error?.(valor);
  };
  ses.cerrar = cerrar;
  ses.terminar = () => {
    const ms = performance.now() - ses.inicio;
    if (!ses.hablo || !ses.trozos.length) { cerrar('error', 'sin-voz'); return; }
    try { cerrar('fin', { wav: wavBase64(ses.trozos, ctx.sampleRate), ms }); } catch { cerrar('error', 'fallo'); }
  };

  navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 } })
    .then((stream) => {
      if (ses.cerrada) { stream.getTracks().forEach((t) => t.stop()); return; }
      ses.stream = stream;
      ses.fuente = ctx.createMediaStreamSource(stream);
      // ScriptProcessor: obsoleto pero disponible en todos los Safari/Chrome; suficiente para unos segundos de voz.
      ses.nodo = ctx.createScriptProcessor(4096, 1, 1);
      ses.nodo.onaudioprocess = (ev) => {
        if (ses.cerrada) return;
        const d = ev.inputBuffer.getChannelData(0);
        ses.trozos.push(new Float32Array(d));
        let s = 0;
        for (let i = 0; i < d.length; i += 4) s += d[i] * d[i];
        const rms = Math.sqrt(s / (d.length / 4));
        const ahora = performance.now();
        if (rms > UMBRAL) { ses.hablo = true; ses.ultimoVoz = ahora; }
        cb.nivel?.(Math.min(1, rms * 8));
      };
      ses.fuente.connect(ses.nodo);
      ses.nodo.connect(ctx.destination);
      ses.inicio = performance.now();
      ses.timer = setInterval(() => {
        const t = performance.now() - ses.inicio;
        cb.tiempo?.(t);
        if (t >= MAX_MS) ses.terminar();
        else if (ses.hablo && performance.now() - ses.ultimoVoz > SILENCIO_MS) ses.terminar();
        else if (!ses.hablo && t > SIN_VOZ_MS) cerrar('error', 'sin-voz');
      }, 200);
    })
    .catch((err) => cerrar('error', err && (err.name === 'NotAllowedError' || err.name === 'SecurityError') ? 'permiso' : 'fallo'));
  return true;
}

/** «Listo»: termina y entrega lo grabado. */
export function parar() { actual?.terminar(); }
/** Salir sin entregar nada. */
export function cancelar() { actual?.cerrar('cancelado'); }
export const grabando = () => !!actual;

/** Junta los trozos, baja a 16 kHz mono y devuelve un WAV PCM16 en base64. */
export function wavBase64(trozos, rate) {
  const total = trozos.reduce((n, t) => n + t.length, 0);
  const todo = new Float32Array(total);
  let o = 0;
  for (const t of trozos) { todo.set(t, o); o += t.length; }
  const paso = rate / HZ;
  const n = Math.floor(total / paso);
  const pcm = new Int16Array(n);
  for (let i = 0; i < n; i++) {
    // promedio simple del tramo: filtro paso bajo suficiente para voz
    const a = Math.floor(i * paso), b = Math.min(total, Math.floor((i + 1) * paso));
    let s = 0;
    for (let j = a; j < b; j++) s += todo[j];
    const v = Math.max(-1, Math.min(1, s / Math.max(1, b - a)));
    pcm[i] = v < 0 ? v * 0x8000 : v * 0x7fff;
  }
  const buf = new ArrayBuffer(44 + pcm.length * 2);
  const dv = new DataView(buf);
  const txt = (p, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(p + i, s.charCodeAt(i)); };
  txt(0, 'RIFF'); dv.setUint32(4, 36 + pcm.length * 2, true); txt(8, 'WAVE');
  txt(12, 'fmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
  dv.setUint32(24, HZ, true); dv.setUint32(28, HZ * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true);
  txt(36, 'data'); dv.setUint32(40, pcm.length * 2, true);
  new Int16Array(buf, 44).set(pcm);
  const bytes = new Uint8Array(buf);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
