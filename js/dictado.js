// 3.7 · Dictado: convierte una frase («8.90 taxi ayer», «gasté 45 soles en Wong, pagó Mayra») en un borrador de gasto.
// Todo ocurre en el celular y sin servicios externos: el texto viene del dictado del teclado (o se escribe).
// Módulo puro (sin DOM) para poder probarlo en Node.

const norm = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

const UNI = { cero: 0, un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12, trece: 13, catorce: 14, quince: 15,
  dieciseis: 16, diecisiete: 17, dieciocho: 18, diecinueve: 19, veinte: 20, veintiun: 21, veintiuno: 21, veintiuna: 21, veintidos: 22, veintitres: 23, veinticuatro: 24, veinticinco: 25,
  veintiseis: 26, veintisiete: 27, veintiocho: 28, veintinueve: 29 };
const DEC = { treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, setenta: 70, ochenta: 80, noventa: 90 };
const CEN = { cien: 100, ciento: 100, doscientos: 200, trescientos: 300, cuatrocientos: 400, quinientos: 500, seiscientos: 600, setecientos: 700, ochocientos: 800, novecientos: 900 };
const esPalabraNum = (w) => w in UNI || w in DEC || w in CEN || w === 'mil' || w === 'y';

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'setiembre', 'octubre', 'noviembre', 'diciembre'];
const DIAS = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];
const RELLENO = new Set(['de', 'del', 'la', 'el', 'los', 'las', 'un', 'una', 'en', 'y', 'e', 'a', 'al', 'por', 'para', 'con', 'mi', 'mis', 'su', 'se', 'que', 'lo']);
const VERBOS = /^(gaste|gasto|gastamos|pague|pago|pagamos|compre|compro|compramos|registra|registrar|registro|anota|anotar|agrega|agregar|fue|fueron|son|es|ha|hemos|hice|puse|saque)$/;

const clase = (w) => (w in CEN ? 'c' : w in DEC ? 'd' : w === 'mil' ? 'm' : w === 'y' ? 'y' : 'u');
const SIGUE = { c: 'dum', d: 'ym', y: 'u', u: 'm', m: 'cdu' };
/** Parte una tira de palabras numéricas en trozos válidos; devuelve el largo (en palabras) de cada trozo. */
function trozos(ws) {
  const out = [];
  let n = 0, prev = null;
  for (const w of ws) {
    const k = clase(w);
    if (prev && !SIGUE[prev].includes(k)) { out.push(n); n = 0; prev = null; }
    if (k === 'y' && !prev) continue;
    n++; prev = k;
  }
  if (n) out.push(n);
  return out.length ? out : [ws.length];
}

/** Convierte una tira de palabras numéricas en español a número: «ciento veinte» → 120, «dos mil quinientos» → 2500. */
export function palabrasANumero(ws) {
  let total = 0, actual = 0, visto = false;
  for (const w of ws) {
    if (w === 'y') continue;
    if (w in UNI) { actual += UNI[w]; visto = true; } else if (w in DEC) { actual += DEC[w]; visto = true; } else if (w in CEN) { actual += CEN[w]; visto = true; } else if (w === 'mil') { total += (actual || 1) * 1000; actual = 0; visto = true; } else return null;
  }
  return visto ? total + actual : null;
}

function aNumeroDigitos(t) {
  // «1,250.50» «1.250,50» «8,90» «8.90» «1250» «1 250»
  let s = t.replace(/\s/g, '');
  const ultimoP = s.lastIndexOf('.'), ultimoC = s.lastIndexOf(',');
  const sep = Math.max(ultimoP, ultimoC);
  if (sep < 0) return Number(s);
  const dec = s.slice(sep + 1);
  if (dec.length === 3 && (ultimoP < 0 || ultimoC < 0) && s.split(/[.,]/).length === 2 && !/^0/.test(s)) return Number(s.replace(/[.,]/g, '')); // «1.250» = mil doscientos cincuenta
  return Number(s.slice(0, sep).replace(/[.,]/g, '') + '.' + dec);
}

/** Busca el monto en el texto normalizado. Devuelve { valor, ini, fin } (posiciones en el texto) o null. */
function buscarMonto(t) {
  const cand = [];
  // 1) con dígitos
  const re = /(\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?)(?:\s*(?:con|y)\s*(\d{1,2})(?!\d))?/g;
  let m;
  while ((m = re.exec(t))) {
    let valor = aNumeroDigitos(m[1]);
    let fin = m.index + m[0].length;
    if (m[2] !== undefined) { const d = m[2].length === 1 ? Number(m[2]) * 10 : Number(m[2]); valor = Math.trunc(valor) + d / 100; }
    if (!isFinite(valor)) continue;
    cand.push({ valor, ini: m.index, fin, tipo: 'dig' });
  }
  // 1b) «8 90» (el dictado a veces separa los céntimos con un espacio)
  const re2 = /(?<![\d.,])(\d{1,4}) (\d{2})(?![\d.,])(?!\s*(?:de\s|%|dias?\b|cuotas?\b|meses|soles?\b|dolares?\b))/g;
  while ((m = re2.exec(t))) cand.push({ valor: Number(m[1]) + Number(m[2]) / 100, ini: m.index, fin: m.index + m[0].length, tipo: 'dig' });
  // 2) con palabras
  const ws = [...t.matchAll(/[a-z]+/g)].map((x) => ({ w: x[0], i: x.index, f: x.index + x[0].length }));
  for (let i = 0; i < ws.length; i++) {
    if (!esPalabraNum(ws[i].w) || ws[i].w === 'y') continue;
    let j = i;
    while (j + 1 < ws.length && esPalabraNum(ws[j + 1].w) && !(ws[j + 1].w === 'y' && (j + 2 >= ws.length || !esPalabraNum(ws[j + 2].w)))) j++;
    // «ocho noventa», «doce cincuenta»: un número que no puede seguir al anterior empieza otro trozo = céntimos.
    const tr = trozos(ws.slice(i, j + 1).map((x) => x.w));
    const k1 = i + tr[0] - 1;
    let valor = palabrasANumero(ws.slice(i, k1 + 1).map((x) => x.w));
    let fin = ws[k1].f;
    if (valor === null) { i = j; continue; }
    if (tr.length > 1) {
      const k2 = k1 + tr[1];
      const cent = palabrasANumero(ws.slice(k1 + 1, k2 + 1).map((x) => x.w));
      if (cent !== null && cent < 100 && Number.isInteger(valor) && valor < 10000) { valor += cent / 100; fin = ws[k2].f; j = k2; } else j = k1;
    }
    // «ocho con noventa» / «ocho con 90»
    const resto = t.slice(fin);
    const dm = resto.match(/^\s+con\s+(?:(\d{1,2})(?!\d)|([a-z]+(?:\s+y\s+[a-z]+)?))/);
    if (dm) {
      let d = null; let largo = 0;
      if (dm[1] !== undefined) { d = dm[1].length === 1 ? Number(dm[1]) * 10 : Number(dm[1]); largo = dm[0].length; } else {
        const pw = dm[2].split(/\s+/);
        const n = palabrasANumero(pw);
        if (n !== null && n < 100) { d = n; largo = dm[0].length; }
      }
      if (d !== null && d < 100) { valor += d / 100; fin += largo; }
    }
    cand.push({ valor, ini: ws[i].i, fin, tipo: 'pal' });
    i = j;
  }
  if (!cand.length) return null;
  cand.sort((a, b) => a.ini - b.ini || b.fin - a.fin);
  for (let i = cand.length - 1; i >= 0; i--) if (cand.some((o, k) => k !== i && o.ini <= cand[i].ini && o.fin >= cand[i].fin && (o.fin - o.ini) > (cand[i].fin - cand[i].ini))) cand.splice(i, 1);
  // Descarta lo que es parte de una fecha («el 15», «15 de diciembre», «día 3») o un porcentaje.
  const util = cand.filter((c) => {
    const antes = t.slice(Math.max(0, c.ini - 8), c.ini), despues = t.slice(c.fin, c.fin + 14);
    if (/(?:\bel|\bdia|\bdel)\s*$/.test(antes) && !/^\s*(soles|sol|dolares|dolar|usd|s\/|\$)/.test(despues)) return false;
    if (new RegExp('^\\s*de\\s+(' + MESES.join('|') + ')').test(despues)) return false;
    if (/^\s*(%|por ciento|dias?\b|cuotas?\b|meses|veces|personas|kg|km|litros?)/.test(despues)) return false;
    return true;
  });
  if (!util.length) return null;
  // Prefiere el que va pegado a una moneda; si no, el primero.
  // «3 dólares 50» → 3.50 (los céntimos dichos después de la moneda)
  util.forEach((c) => {
    const m = /^\s*(soles|sol|dolares|dolar)\s+(?:con\s+)?(\d{2})(?!\d)(?!\s*(?:soles|dolares|%|de\b|dias|cuotas|personas|veces|horas|noches|unidades|kg|km|litros))/.exec(t.slice(c.fin));
    if (m && Number.isInteger(c.valor)) { c.valor += (m[2].length === 1 ? Number(m[2]) * 10 : Number(m[2])) / 100; c.fin += m[0].length; }
  });
  const conMoneda = util.find((c) => /^\s*(soles|sol|dolares|dolar|usd|pen|s\/|\$|us\$)/.test(t.slice(c.fin, c.fin + 10)) || /(s\/|\$|us\$)\s*$/.test(t.slice(Math.max(0, c.ini - 5), c.ini)));
  return conMoneda || util[0];
}

function fechaISO(d) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
function desdeISO(s) { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); }

/** Fecha dicha: «hoy», «ayer», «anteayer», «el lunes», «el 15», «15 de diciembre». Devuelve { fecha, ini, fin } o null. */
function buscarFecha(t, hoyISO, usados) {
  const hoy = desdeISO(hoyISO);
  const suma = (n) => { const d = new Date(hoy); d.setDate(d.getDate() + n); return fechaISO(d); };
  let m;
  if ((m = /\b(anteayer|antes de ayer|antier|antes de ayer)\b/.exec(t))) return { fecha: suma(-2), ini: m.index, fin: m.index + m[0].length };
  if ((m = /\bayer\b/.exec(t))) return { fecha: suma(-1), ini: m.index, fin: m.index + m[0].length };
  if ((m = /\bhoy\b/.exec(t))) return { fecha: suma(0), ini: m.index, fin: m.index + m[0].length };
  if ((m = /\bmanana\b/.exec(t))) return { fecha: suma(1), ini: m.index, fin: m.index + m[0].length };
  if ((m = new RegExp('\\b(?:el\\s+)?(\\d{1,2})\\s+de\\s+(' + MESES.join('|') + ')(?:\\s+(?:de|del)\\s+(\\d{4}))?').exec(t))) {
    const dia = Number(m[1]), mes = MESES.indexOf(m[2]);
    let anio = m[3] ? Number(m[3]) : hoy.getFullYear();
    const f = new Date(anio, mes, dia);
    if (!m[3] && f > hoy && (f - hoy) / 86400000 > 60) f.setFullYear(anio - 1);
    if (f.getMonth() === mes) return { fecha: fechaISO(f), ini: m.index, fin: m.index + m[0].length };
  }
  if ((m = new RegExp('\\b(?:el\\s+|este\\s+|el\\s+pasado\\s+)?(' + DIAS.join('|') + ')(?:\\s+pasado)?\\b').exec(t))) {
    const objetivo = DIAS.indexOf(m[1]);
    let atras = (hoy.getDay() - objetivo + 7) % 7;
    if (atras === 0) atras = 7;
    return { fecha: suma(-atras), ini: m.index, fin: m.index + m[0].length };
  }
  if ((m = /\b(?:el\s+)?dia\s+(\d{1,2})\b|\bel\s+(\d{1,2})\b(?!\s*(?:soles|dolares|con))/.exec(t))) {
    const dia = Number(m[1] || m[2]);
    if (dia >= 1 && dia <= 31 && !usados.some((u) => m.index < u.fin && m.index + m[0].length > u.ini)) {
      const f = new Date(hoy.getFullYear(), hoy.getMonth(), dia);
      if (f.getDate() === dia) return { fecha: fechaISO(f), ini: m.index, fin: m.index + m[0].length };
    }
  }
  return null;
}

function stem(w) {
  if (w.length > 4 && w.endsWith('es')) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith('s')) return w.slice(0, -1);
  return w;
}
const tokens = (s) => norm(s).replace(/[^a-z0-9\s]/g, ' ').split(' ').filter((w) => w && !RELLENO.has(w)).map(stem);
const coincide = (a, b) => a === b || (a.length >= 4 && b.length >= 4 && (a.startsWith(b) || b.startsWith(a)));

/**
 * Puntúa las categorías: por su nombre (y el de su grupo, con menos peso) y por las descripciones de gastos anteriores.
 * categorias: [{ id, nombre, grupo? }]; historial: [{ nota, categoria_id }].
 */
export function puntuarCategorias(texto, categorias, historial = []) {
  const tt = tokens(texto);
  if (!tt.length) return [];
  const puntos = new Map();
  const suma = (id, v) => puntos.set(id, (puntos.get(id) || 0) + v);
  for (const c of categorias) {
    const nom = tokens(c.nombre);
    nom.forEach((n) => { if (tt.some((t) => coincide(t, n))) suma(c.id, 3 / Math.max(1, nom.length) + 1.5); });
    if (c.grupo) tokens(c.grupo).forEach((n) => { if (tt.some((t) => coincide(t, n))) suma(c.id, 0.4); });
  }
  // Historial: cada descripción anterior que comparte palabras con lo dictado aporta a su categoría.
  const porNota = new Map();
  for (const h of historial) {
    const k = norm(h.nota);
    if (!k) continue;
    const a = porNota.get(k) || { toks: tokens(h.nota), cats: new Map() };
    a.cats.set(h.categoria_id, (a.cats.get(h.categoria_id) || 0) + 1);
    porNota.set(k, a);
  }
  for (const { toks, cats } of porNota.values()) {
    const comun = toks.filter((n) => tt.some((t) => coincide(t, n))).length;
    if (!comun) continue;
    const frac = comun / Math.max(toks.length, tt.length);
    const total = [...cats.values()].reduce((a, b) => a + b, 0);
    cats.forEach((n, id) => suma(id, 2.2 * frac * (n / total) * Math.min(1.6, 1 + Math.log10(1 + total))));
  }
  const validas = new Set(categorias.map((c) => c.id));
  return [...puntos.entries()].filter(([id]) => validas.has(id)).map(([id, p]) => ({ id, puntos: Math.round(p * 100) / 100 })).sort((a, b) => b.puntos - a.puntos);
}

/** Palabras que señalan un grupo aunque no lo nombren. La clave se compara con el nombre del grupo. */
const CONTEXTO = { vacacion: ['viaje', 'viajes', 'vacacion', 'vacaciones', 'paseo', 'turismo', 'tour', 'excursion', 'feriado largo'] };
const prefijoComun = (a, b, n = 6) => a.length >= n && b.length >= n && a.slice(0, n) === b.slice(0, n);

/**
 * Si el texto apunta a un grupo distinto del de la categoría elegida y ese grupo tiene una categoría equivalente
 * (mismo nombre que el grupo de la elegida, o que comparte palabras con ella o con lo dicho), devuelve su id.
 */
export function alternaPorContexto(texto, categorias, elegidaId) {
  const elegida = categorias.find((c) => c.id === elegidaId);
  if (!elegida) return null;
  const tt = tokens(texto);
  const nt = norm(texto);
  const grupos = new Set();
  for (const c of categorias) {
    const g = norm(c.grupo);
    if (!g || g === norm(elegida.grupo)) continue;
    const gTok = tokens(c.grupo);
    const nombra = gTok.some((n) => tt.some((t) => coincide(t, n)));
    const porContexto = Object.entries(CONTEXTO).some(([k, ps]) => g.includes(k) && ps.some((p) => new RegExp('\\b' + p + '\\b').test(nt)));
    if (nombra || porContexto) grupos.add(g);
  }
  if (!grupos.size) return null;
  const ref = [...tokens(elegida.grupo), ...tokens(elegida.nombre), ...tt];
  const igual = (a, b) => coincide(a, b) || prefijoComun(a, b);
  const cand = categorias.filter((c) => c.id !== elegidaId && grupos.has(norm(c.grupo)) && tokens(c.nombre).some((n) => ref.some((r) => igual(n, r))));
  return cand[0]?.id || null;
}

/**
 * Interpreta el dictado.
 * opciones: { hoy:'YYYY-MM-DD', categorias:[{id,nombre,grupo}], personas:[{id,nombre,alias}], yo: id, historial:[{nota,categoria_id}] }
 * Devuelve { monto, moneda, fecha, pagado_por, nota, candidatos:[{id,puntos}], seguro:boolean, entendido:{...} }
 */
export function interpretar(texto, opciones = {}) {
  const original = String(texto ?? '').replace(/\s+/g, ' ').trim();
  const t = norm(original);
  const res = { texto: original, monto: null, moneda: null, fecha: null, pagado_por: null, nota: '', candidatos: [], seguro: false };
  if (!t) return res;
  const marcas = []; // tramos del texto ya explicados: no pasan a la nota.
  const marcar = (ini, fin) => marcas.push({ ini, fin });

  const mo = buscarMonto(t);
  if (mo) { res.monto = Math.round(mo.valor * 100) / 100; marcar(mo.ini, mo.fin); }

  // Moneda
  let m;
  const reUsd = /(?:\b(?:dolares|dolar|dolares americanos|usd|us\$)\b|\$)/g;
  const reSol = /(?:\b(?:soles|sol|nuevos soles|pen)\b|s\/\.?)/g;
  const mu = reUsd.exec(t); const ms = reSol.exec(t);
  if (mu && (!ms || mu.index < ms.index || (mo && Math.abs(mu.index - mo.fin) <= Math.abs(ms.index - mo.fin)))) { res.moneda = 'USD'; marcar(mu.index, mu.index + mu[0].length); } else if (ms) { res.moneda = 'PEN'; marcar(ms.index, ms.index + ms[0].length); }

  // Quién pagó
  const personas = opciones.personas || [];
  const nombresDe = (p) => [p.alias, p.nombre, String(p.nombre || '').split(' ')[0]].map(norm).filter(Boolean);
  const buscaPersona = (palabra) => personas.find((p) => nombresDe(p).some((n) => n === palabra));
  if ((m = /\b(?:lo\s+)?(?:pago|pague|paga|pagaron|pagamos)\s+(?:yo|(?:\w+))\b/.exec(t))) {
    const w = m[0].split(' ').pop();
    if (/\bpague\b/.test(m[0]) || w === 'yo') { if (opciones.yo) res.pagado_por = opciones.yo; marcar(m.index, m.index + m[0].length); } else {
      const p = buscaPersona(w);
      if (p) { res.pagado_por = p.id; marcar(m.index, m.index + m[0].length); }
    }
  }
  if (!res.pagado_por) {
    const mp = /\b(yo|pague)\b/.exec(t);
    if (mp && /\b(pague|pago yo|yo pague)\b/.test(t) && opciones.yo) { res.pagado_por = opciones.yo; }
  }
  if (!res.pagado_por) {
    for (const p of personas) {
      for (const n of nombresDe(p)) {
        const r = new RegExp('\\b' + n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s+(?:lo\\s+)?(?:pago|pague|paga)\\b').exec(t);
        if (r) { res.pagado_por = p.id; marcar(r.index, r.index + r[0].length); break; }
      }
      if (res.pagado_por) break;
    }
  }

  const f = buscarFecha(t, opciones.hoy, marcas);
  if (f) { res.fecha = f.fecha; marcar(f.ini, f.fin); }

  // Nota: lo que sobra, sin verbos ni conectores sueltos al inicio o al final.
  let resto = '';
  let pos = 0;
  const orden = marcas.slice().sort((a, b) => a.ini - b.ini);
  const mapa = []; // índices del texto normalizado → palabra del original (misma longitud al normalizar sin cambiar el largo)
  const sinMarcas = [];
  for (const mk of orden) { if (mk.ini > pos) sinMarcas.push([pos, mk.ini]); pos = Math.max(pos, mk.fin); }
  if (pos < t.length) sinMarcas.push([pos, t.length]);
  void mapa;
  resto = sinMarcas.map(([a, b]) => t.slice(a, b)).join(' ');
  let pals = resto.replace(/[,.;:!?¿¡"]/g, ' ').split(/\s+/).filter(Boolean);
  while (pals.length && (RELLENO.has(pals[0]) || VERBOS.test(pals[0]) || pals[0] === 'yo')) pals.shift();
  while (pals.length && (RELLENO.has(pals[pals.length - 1]) || VERBOS.test(pals[pals.length - 1]) || pals[pals.length - 1] === 'yo')) pals.pop();
  // Se recupera la forma original (con tildes y mayúsculas) buscando cada palabra en el texto original.
  const origPals = original.replace(/[,.;:!?¿¡"]/g, ' ').split(/\s+/).filter(Boolean);
  const porNorm = new Map(); origPals.forEach((w) => { if (!porNorm.has(norm(w))) porNorm.set(norm(w), w); });
  res.nota = pals.map((w) => porNorm.get(w) || w).join(' ');
  if (res.nota) res.nota = res.nota.charAt(0).toUpperCase() + res.nota.slice(1);

  // Categoría
  const cats = opciones.categorias || [];
  const cat = puntuarCategorias(res.nota || t, cats, opciones.historial || []);
  res.candidatos = cat.slice(0, 4);
  if (cat.length) {
    const [a, b] = cat;
    res.seguro = a.puntos >= 2 && (!b || b.puntos <= a.puntos * 0.6);
  }
  // 3.8.2 · El motivo también cuenta: «taxi por viaje» apunta al grupo Vacaciones. Si ahí hay una categoría
  // equivalente a la elegida (Transporte de Vacaciones frente a Taxi y movilidad), se pregunta entre las dos.
  const alterna = alternaPorContexto(res.nota || t, cats, cat[0]?.id);
  if (alterna) {
    res.candidatos = [cat[0], { id: alterna, puntos: cat[0].puntos }, ...res.candidatos.filter((x) => x.id !== cat[0].id && x.id !== alterna)].slice(0, 4);
    res.seguro = false;
  }
  return res;
}
