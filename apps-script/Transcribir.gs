/**
 * Presupuesto del hogar · Transcripción de voz (app 3.9)
 *
 * ARCHIVO NUEVO. Se pega como un archivo aparte llamado «Transcribir» en el mismo proyecto de Apps Script
 * de la hoja (Extensiones › Apps Script › + › Secuencia de comandos). NO modifica Code.gs.
 *
 * Qué hace: agrega a la aplicación web la acción «transcribir». La app graba la voz (WAV, 16 kHz, mono),
 * la envía aquí, este script comprueba el código del hogar con el propio Code.gs (acción «ping») y pide
 * a Gemini el texto. Todo lo demás (sync, fotos, avisos…) sigue pasando por el doPost de Code.gs sin cambios.
 *
 * La clave de Gemini va en Configuración del proyecto › Propiedades de la secuencia de comandos:
 *   GEMINI_API_KEY = (tu clave de https://aistudio.google.com/apikey)
 * Nunca en la hoja ni en la app.
 *
 * Importante: este archivo debe quedar DESPUÉS de Code.gs en la lista de archivos del editor
 * (los archivos nuevos se agregan al final, así que basta con crearlo nuevo).
 */

var TRANSCRIBIR_CFG_ = {
  modelo: 'gemini-2.5-flash-lite',
  maxBytes: 1200 * 1024,  // ≈ 38 s de WAV a 16 kHz; la app corta a los 30 s
  maxPorDia: 80,          // dictados por día para todo el hogar (protege la clave si alguien obtiene el código)
  zona: 'America/Lima'
};

// Envoltorio del doPost de Code.gs: solo atiende «transcribir»; el resto pasa intacto al original.
var doPostOriginalTranscribir_ = (typeof doPost === 'function') ? doPost : null;
if (doPostOriginalTranscribir_) {
  doPost = function (e) {
    var cuerpo = null;
    try { cuerpo = JSON.parse((e && e.postData && e.postData.contents) || '{}'); } catch (err) { cuerpo = null; }
    if (!cuerpo || cuerpo.action !== 'transcribir') return doPostOriginalTranscribir_(e);
    var r;
    try { r = transcribirAudio_(cuerpo); } catch (err) { r = { ok: false, error: 'fallo_servidor', detalle: String(err && err.message || err).slice(0, 200) }; }
    return ContentService.createTextOutput(JSON.stringify(r)).setMimeType(ContentService.MimeType.JSON);
  };
}

function transcribirAudio_(cuerpo) {
  // 1) El código del hogar lo valida Code.gs, igual que para cualquier otra acción.
  if (!hogarValidoTranscribir_(cuerpo.token)) return { ok: false, error: 'codigo_invalido' };

  // 2) Datos del audio
  var mime = String(cuerpo.mime || '');
  var data = String(cuerpo.data || '');
  if (!/^audio\/(wav|x-wav|mp4|aac|mpeg|ogg|webm)$/.test(mime) || !data) return { ok: false, error: 'audio_invalido' };
  if (data.length * 0.75 > TRANSCRIBIR_CFG_.maxBytes) return { ok: false, error: 'audio_largo' };

  // 3) Clave y límite diario
  var props = PropertiesService.getScriptProperties();
  var clave = props.getProperty('GEMINI_API_KEY');
  if (!clave) return { ok: false, error: 'sin_clave' };
  if (!contarDictadoTranscribir_(props)) return { ok: false, error: 'limite_diario' };

  // 4) Gemini
  var instruccion =
    'Transcribe literalmente este audio en español (Perú). Es una persona registrando un gasto del hogar: ' +
    'dice un monto en soles o dólares, en qué gastó y a veces para qué, la fecha o quién pagó. ' +
    'Escribe los montos con cifras y punto decimal (por ejemplo «8.90», «20», «1250.50»). ' +
    'Devuelve solo el texto dicho, sin comillas, sin explicaciones y sin agregar nada. Si no hay voz, devuelve un texto vacío.';
  var url = 'https://generativelanguage.googleapis.com/v1beta/models/' + TRANSCRIBIR_CFG_.modelo + ':generateContent';
  var resp = UrlFetchApp.fetch(url, {
    method: 'post',
    contentType: 'application/json',
    headers: { 'x-goog-api-key': clave },
    muteHttpExceptions: true,
    payload: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: instruccion }, { inline_data: { mime_type: mime === 'audio/x-wav' ? 'audio/wav' : mime, data: data } }] }],
      generationConfig: { temperature: 0, maxOutputTokens: 200 }
    })
  });
  var codigo = resp.getResponseCode();
  if (codigo === 400) return { ok: false, error: 'audio_invalido' };
  if (codigo === 401 || codigo === 403) return { ok: false, error: 'clave_invalida' };
  if (codigo === 429) return { ok: false, error: 'limite_gemini' };
  if (codigo >= 300) return { ok: false, error: 'gemini_' + codigo };
  var json = JSON.parse(resp.getContentText() || '{}');
  var partes = (((json.candidates || [])[0] || {}).content || {}).parts || [];
  var texto = partes.map(function (p) { return p.text || ''; }).join(' ').replace(/\s+/g, ' ').trim();
  texto = texto.replace(/^["«“]+|["»”]+$/g, '').trim();
  return { ok: true, texto: texto.slice(0, 300) };
}

/** Pregunta a Code.gs si el código del hogar es válido (acción ping). */
function hogarValidoTranscribir_(token) {
  if (!token || !doPostOriginalTranscribir_) return false;
  var salida = doPostOriginalTranscribir_({
    postData: { contents: JSON.stringify({ action: 'ping', token: token }), type: 'text/plain', length: 0 },
    parameter: {}, parameters: {}, contentLength: 0, queryString: ''
  });
  try { var r = JSON.parse(salida.getContent()); return !!(r && r.ok); } catch (err) { return false; }
}

/** Cuenta los dictados del día; devuelve false si ya se llegó al máximo. */
function contarDictadoTranscribir_(props) {
  var lock = LockService.getScriptLock();
  try { lock.waitLock(5000); } catch (err) { return true; }
  try {
    var hoy = Utilities.formatDate(new Date(), TRANSCRIBIR_CFG_.zona, 'yyyy-MM-dd');
    var c = {};
    try { c = JSON.parse(props.getProperty('TRANSCRIBIR_CUENTA') || '{}'); } catch (err) { c = {}; }
    if (c.d !== hoy) c = { d: hoy, n: 0 };
    if (c.n >= TRANSCRIBIR_CFG_.maxPorDia) return false;
    c.n++;
    props.setProperty('TRANSCRIBIR_CUENTA', JSON.stringify(c));
    return true;
  } finally { lock.releaseLock(); }
}

/**
 * Ejecutar UNA VEZ desde el editor (botón ▶ con esta función elegida) después de pegar el archivo y la clave.
 * Autoriza la conexión externa si hace falta y comprueba los tres puntos. Mira el resultado en «Registro de ejecución».
 */
function probarTranscripcion() {
  var r = [];
  // a) El envoltorio está activo: una petición «transcribir» con un código falso debe responder codigo_invalido
  //    (si respondiera accion_desconocida, este archivo quedó ANTES de Code.gs en la lista).
  var falso = doPost({ postData: { contents: JSON.stringify({ action: 'transcribir', token: 'x', mime: 'audio/wav', data: 'AA==' }) }, parameter: {} });
  var rf = JSON.parse(falso.getContent());
  r.push(rf.error === 'codigo_invalido' ? 'OK  envoltorio activo' : 'ERROR envoltorio: respondió ' + JSON.stringify(rf) + ' (mueve Transcribir debajo de Code.gs)');
  // b) Clave configurada
  var clave = PropertiesService.getScriptProperties().getProperty('GEMINI_API_KEY');
  r.push(clave ? 'OK  clave GEMINI_API_KEY presente' : 'ERROR falta la propiedad GEMINI_API_KEY');
  // c) Gemini responde con esa clave
  if (clave) {
    var resp = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/models/' + TRANSCRIBIR_CFG_.modelo + ':generateContent', {
      method: 'post', contentType: 'application/json', headers: { 'x-goog-api-key': clave }, muteHttpExceptions: true,
      payload: JSON.stringify({ contents: [{ parts: [{ text: 'Responde solo: OK' }] }], generationConfig: { temperature: 0, maxOutputTokens: 5 } })
    });
    r.push(resp.getResponseCode() === 200 ? 'OK  Gemini responde' : 'ERROR Gemini respondió ' + resp.getResponseCode() + ': ' + resp.getContentText().slice(0, 200));
  }
  Logger.log(r.join('\n'));
  return r.join('\n');
}
