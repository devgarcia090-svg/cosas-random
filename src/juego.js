import '../sitio-recuperado/juego/sim.js';
// Ranking del juego. Necesita una base D1 enlazada con el nombre DB. Las tablas se crean solas.
const J = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
const RAZAS = ['rott', 'gal', 'chi', 'can', 'gold', 'mil'];
let listo = null, clave = null;

async function preparar(db) {
  await db.batch([
    db.prepare('CREATE TABLE IF NOT EXISTS dia (id TEXT NOT NULL, d INTEGER NOT NULL, nombre TEXT, perro TEXT, raza TEXT, pais TEXT, p INTEGER, m INTEGER, ayuda INTEGER, t INTEGER, PRIMARY KEY (id, d))'),
    db.prepare('CREATE TABLE IF NOT EXISTS siempre (id TEXT PRIMARY KEY, nombre TEXT, perro TEXT, raza TEXT, pais TEXT, p INTEGER, m INTEGER, ayuda INTEGER, t INTEGER)'),
    db.prepare('CREATE TABLE IF NOT EXISTS usados (id TEXT PRIMARY KEY, t INTEGER)'),
    db.prepare('CREATE TABLE IF NOT EXISTS carreras (h TEXT PRIMARY KEY, id TEXT, d INTEGER)'),
    db.prepare('CREATE TABLE IF NOT EXISTS tramos (id TEXT PRIMARY KEY, t INTEGER, n INTEGER, h TEXT, w TEXT)'),
    db.prepare('CREATE TABLE IF NOT EXISTS resumen (k TEXT PRIMARY KEY, t INTEGER, v TEXT)'),
    db.prepare('CREATE TABLE IF NOT EXISTS ajustes (k TEXT PRIMARY KEY, v TEXT)'),
    db.prepare('CREATE INDEX IF NOT EXISTS dia_p ON dia (d, p DESC)'),
    db.prepare('CREATE INDEX IF NOT EXISTS carreras_d ON carreras (d)'),
    db.prepare('CREATE INDEX IF NOT EXISTS siempre_p ON siempre (p DESC)'),
    db.prepare("INSERT OR IGNORE INTO ajustes VALUES ('clave', ?)").bind(crypto.randomUUID() + crypto.randomUUID())
  ]);
  const r = await db.prepare("SELECT v FROM ajustes WHERE k = 'clave'").first();
  clave = await crypto.subtle.importKey('raw', new TextEncoder().encode(r.v), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
}
async function firma(x) {
  const b = await crypto.subtle.sign('HMAC', clave, new TextEncoder().encode(x));
  return [...new Uint8Array(b)].map(v => v.toString(16).padStart(2, '0')).join('').slice(0, 40);
}
// --- nombres
const MALAS = ['puta', 'puto', 'maricas', 'maricones', 'maricona', 'nazis', 'putita', 'zorra', 'maricon', 'marica', 'mierda', 'cabron', 'gilipolla', 'subnormal', 'retrasad', 'coño', 'polla', 'follar', 'follad', 'pene', 'vagina', 'chocho', 'hijoput', 'hijodeput', 'nazi', 'hitler', 'violad', 'pedofil', 'pederast', 'sudaca', 'negrata', 'panchit', 'fuck', 'bitch', 'nigg', 'cunt', 'rape', 'porn', 'sex', 'verga', 'pendej', 'culero', 'capull', 'bollera', 'travelo', 'cancer', 'suicid', 'matate'];
const SUELTAS = new Set(['pene', 'sex', 'rape', 'cancer', 'polla', 'puto', 'puta', 'chocho', 'marica', 'maricas', 'maricon', 'maricones', 'maricona', 'nazi', 'nazis']);
function limpia(x, max) {
  return String(x ?? '').normalize('NFC').replace(/[^\p{L}\p{N} ._-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, max);
}
function feo(x) {
  const base = x.toLowerCase().replace(/ñ/g, '\u0001').normalize('NFD').replace(/\p{M}/gu, '').replace(/\u0001/g, 'ñ')
    .replace(/0/g, 'o').replace(/1/g, 'i').replace(/3/g, 'e').replace(/4/g, 'a').replace(/5/g, 's').replace(/7/g, 't');
  const junto = base.replace(/[^a-zñ]/g, '').replace(/(.)\1+/g, '$1'), palabras = base.split(/[^a-zñ]+/);
  const separadas = palabras.every(q => q.length < 2);
  return MALAS.some(m => { const q = m.replace(/(.)\1+/g, '$1'); return SUELTAS.has(m) ? palabras.some(z => z.replace(/(.)\1+/g, '$1') === q) || (separadas && junto === q) : junto.includes(q); });
}
const diaN = t => { const f = new Date(t); return f.getUTCFullYear() * 372 + f.getUTCMonth() * 31 + f.getUTCDate(); };
const diaOk = d => { const n = Date.now(); return d === diaN(n) || d === diaN(n - 12 * 36e5) || d === diaN(n + 14 * 36e5); };
const huella = async x => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(x)))].map(v => v.toString(16).padStart(2, '0')).join('').slice(0, 32);
const idOk = x => /^[0-9a-f-]{36}$/.test(x || '');

// Puestos y países se calculan cada 10 minutos y valen para todos: así una avalancha
// de jugadores no agota las lecturas gratis de la base de datos.
const REFRESCO = 10 * 60e3;
async function resumen(db, tabla, d) {
  const k = tabla + d, r = await db.prepare('SELECT t, v FROM resumen WHERE k = ?').bind(k).first(), t = Date.now();
  if (r) { const v = JSON.parse(r.v); if (t - r.t < (v.ps.length < 300 ? 30e3 : REFRESCO)) return v; }
  const w = tabla === 'dia' ? 'd = ? AND ' : '', a = tabla === 'dia' ? [d] : [];
  const f = (await db.prepare(`SELECT p, pais FROM ${tabla} WHERE ${w}p > 0 ORDER BY p DESC LIMIT 5000`).bind(...a).all()).results, por = {};
  // Cada país suma sus 10 mejores marcas.
  for (const x of f) if (x.pais) { const q = por[x.pais] ||= { pais: x.pais, n: 0, p: 0 }; if (q.n++ < 10) q.p += x.p; }
  const v = { ps: f.map(x => x.p), paises: Object.values(por).sort((x, y) => y.p - x.p).slice(0, 20) };
  await db.batch([db.prepare('INSERT INTO resumen VALUES (?1, ?2, ?3) ON CONFLICT(k) DO UPDATE SET t = ?2, v = ?3').bind(k, t, JSON.stringify(v)),
    db.prepare("DELETE FROM resumen WHERE k LIKE 'dia%' AND t < ?").bind(t - 3 * 864e5),
    db.prepare('DELETE FROM dia WHERE d < ?').bind(diaN(t - 30 * 864e5)), db.prepare('DELETE FROM carreras WHERE d < ?').bind(diaN(t - 3 * 864e5)),
    db.prepare('DELETE FROM usados WHERE t < ?').bind(t - 864e5), db.prepare('DELETE FROM tramos WHERE t < ?').bind(t - 864e5), db.prepare('DELETE FROM siempre WHERE t < ?').bind(t - 365 * 864e5)]);
  return v;
}
async function lista(db, tabla, d, id) {
  const w = tabla === 'dia' ? 'd = ? AND ' : '', a = tabla === 'dia' ? [d] : [], C = 'id, nombre, perro, raza, pais, p, m, ayuda';
  const [res, tq] = await Promise.all([resumen(db, tabla, d), db.prepare(`SELECT ${C} FROM ${tabla} WHERE ${w}p > 0 ORDER BY p DESC LIMIT 20`).bind(...a).all()]), top = tq.results;
  const fuera = r => ({ nombre: r.nombre, perro: r.perro, raza: r.raza, pais: r.pais, p: r.p, m: r.m, ayuda: r.ayuda, yo: r.id === id ? 1 : 0 });
  let yo = null;
  if (idOk(id)) {
    const mio = await db.prepare(`SELECT ${C} FROM ${tabla} WHERE ${w}id = ?`).bind(...a, id).first();
    if (mio) {
      let n = top.findIndex(x => x.p <= mio.p);
      if (n < 0) { let lo = 0, hi = res.ps.length; while (lo < hi) { const z = (lo + hi) >> 1; if (res.ps[z] > mio.p) lo = z + 1; else hi = z; } n = Math.max(20, lo); }
      yo = { puesto: n + 1, mas: n >= 5000 ? 1 : 0, ...fuera(mio) };
      if (n >= 20) yo.cerca = (await db.prepare(`SELECT ${C} FROM ${tabla} WHERE ${w}p > ? ORDER BY p ASC LIMIT 2`).bind(...a, mio.p).all()).results.reverse().map(fuera);
    }
  }
  return { top: top.map(fuera), yo, paises: res.paises };
}
async function api(req, env, url) {
  const db = env.DB;
  if (!db) return J({ error: 'Falta enlazar la base de datos con el nombre DB' }, 503);
  await (listo ||= preparar(db).catch(e => { listo = null; throw e; }));
  const ruta = url.pathname.replace('/juego', ''), q = url.searchParams;
  if (ruta === '/api/top' && req.method === 'GET') {
    const d = +q.get('d'), id = q.get('id');
    if (!diaOk(d)) return J({ error: 'dia' }, 400);
    const [hoy, siempre] = await Promise.all([lista(db, 'dia', d, id), lista(db, 'siempre', 0, id)]);
    return J({ hoy, siempre, pais: req.cf?.country });
  }
  if (req.method !== 'POST') return J({ error: 'ruta' }, 404);
  // Tope por conexión: nadie puede llenar el ranking a base de envíos. Los tramos no cuentan
  // aquí porque llevan la firma de la salida, y muchos móviles comparten conexión.
  if (ruta !== '/api/tramo' && env.LIMITE && !(await env.LIMITE.limit({ key: req.headers.get('cf-connecting-ip') || '' })).success) return J({ error: 'Demasiados intentos. Espera un minuto.' }, 429);
  const orig = req.headers.get('origin');
  if (orig && new URL(orig).host !== url.host) return J({ error: 'origen' }, 403);
  const txt = await req.text();
  if (txt.length > 40000) return J({ error: 'largo' }, 413);
  let b; try { b = JSON.parse(txt); } catch { return J({ error: 'json' }, 400); }
  if (!b || !idOk(b.id)) return J({ error: 'id' }, 400);
  if (ruta === '/api/salida') {
    const t = Date.now();
    // Con la salida va la mejor marca de siempre: es la que hay que superar.
    const q = await db.prepare('SELECT id, nombre, pais, p FROM siempre ORDER BY p DESC LIMIT 1').first();
    return J({ t, f: await firma(b.id + '.' + t), top: q && { nombre: q.nombre, pais: q.pais, p: q.p, yo: q.id === b.id ? 1 : 0 } });
  }
  // Quitar un apodo ofensivo: abre /juego/#moderar, toca la fila en el ranking y pon la clave de la tienda.
  if (ruta === '/api/moderar') {
    const h = async x => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(x))));
    const [x, y] = await Promise.all([h(b.clave), h(env.CLAVE_TIENDA)]);
    if (!env.CLAVE_TIENDA || x.reduce((s, v, i) => s | (v ^ y[i]), 0)) return J({ error: 'clave' }, 403);
    const n = limpia(b.nombre, 14), q = await db.batch(['dia', 'siempre'].map(z => db.prepare(`DELETE FROM ${z} WHERE nombre = ?`).bind(n)));
    await db.prepare('DELETE FROM resumen').run();
    return J({ ok: 1, n: q.reduce((s, z) => s + z.meta.changes, 0) });
  }
  if (ruta === '/api/borrar') {
    await db.batch(['dia', 'siempre', 'usados', 'carreras', 'tramos'].map(x => db.prepare(`DELETE FROM ${x} WHERE id = ?`).bind(b.id)));
    return J({ ok: 1 });
  }
  if (ruta === '/api/marca' || ruta === '/api/tramo') {
    const final = ruta === '/api/marca', nombre = limpia(b.nombre, 14), perro = limpia(b.perro, 14) || 'Perro', ent = x => Number.isInteger(x) && x >= 0, up = {};
    for (const k of ['food', 'ball', 'trick']) if (b.up?.[k]) up[k] = 1;
    if (final) {
      if (nombre.length < 2) return J({ error: 'El apodo tiene que tener al menos 2 letras.' }, 422);
      if (feo(nombre)) return J({ error: 'Ese apodo no vale. Prueba con otro.' }, 422);
      if (feo(perro)) return J({ error: 'El nombre del perro no vale para el ranking.' }, 422);
    }
    if (!RAZAS.includes(b.raza) || !ent(b.s) || !ent(b.n) || typeof b.k !== 'string' || !/^(\d{1,6}[lrud])*$/.test(b.k) || !diaOk(b.d)) return J({ error: 'datos' }, 400);
    if (!ent(b.t) || b.f !== await firma(b.id + '.' + b.t)) return J({ error: 'firma' }, 403);
    const seg = (Date.now() - b.t) / 1000;
    if (seg > 6 * 3600 || b.s > (b.n + 1) * SIM.TRAMO || (!final && b.s !== (b.n + 1) * SIM.TRAMO) || b.s * SIM.DT > seg + 10) return J({ error: 'marca' }, 422);
    // Los puntos no los dice el jugador: salen de repetir su carrera, tramo a tramo.
    // La base guarda cómo iba al acabar cada tramo, y solo se avanza: no se puede repetir uno.
    const g = await db.prepare('SELECT n, h, w FROM tramos WHERE id = ? AND t = ?').bind(b.id, b.t).first();
    if (!final && g && g.n === b.n + 1) return J({ ok: 1 });
    if ((g ? g.n : 0) !== b.n) return J({ error: 'tramo' }, 409);
    const w = g ? JSON.parse(g.w) : SIM.nueva(b.d, b.raza, up);
    if (g && (w.dia !== b.d || w.raza !== b.raza)) return J({ error: 'datos' }, 400);
    w.tr = SIM.RAZAS[b.raza]; w.dia = b.d; w.raza = b.raza; if (!g) w.ay = Object.keys(up).length ? 1 : 0;
    SIM.sigue(w, b.k, b.s);
    const h = await huella((g ? g.h : b.d + b.raza) + b.k);
    if (!final) {
      if (w.over) return J({ error: 'marca' }, 422);
      const r = await db.prepare('INSERT INTO tramos VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT(id) DO UPDATE SET t = ?2, n = ?3, h = ?4, w = ?5 WHERE t < ?2 OR (t = ?2 AND n = ?3 - 1)').bind(b.id, b.t, b.n + 1, h, JSON.stringify(w)).run();
      return r.meta.changes ? J({ ok: 1 }) : J({ error: 'tramo' }, 409);
    }
    const c = { p: Math.round(w.c + w.d), m: Math.round(w.d) };
    if (!w.over || c.p < 1) return J({ error: 'marca' }, 422);
    // Cada salida vale para una sola marca.
    const u = await db.prepare('INSERT INTO usados VALUES (?1, ?2) ON CONFLICT(id) DO UPDATE SET t = ?2 WHERE t < ?2').bind(b.id, b.t).run();
    if (!u.meta.changes) return J({ error: 'repetida' }, 409);
    // La misma carrera calcada no vale para dos jugadores.
    if (b.n || b.k.length > 20) {
      const ya = await db.prepare('INSERT INTO carreras VALUES (?, ?, ?) ON CONFLICT(h) DO NOTHING').bind(h, b.id, b.d).run();
      if (!ya.meta.changes) return J({ error: 'repetida' }, 409);
    }
    const cc = req.cf?.country, pais = /^[A-Z]{2}$/.test(cc || '') && cc !== 'XX' ? cc : null;
    const v = [nombre, perro, b.raza, pais, c.p, c.m, w.ay, Date.now()],
      sube = 'nombre = excluded.nombre, perro = excluded.perro, raza = excluded.raza, pais = excluded.pais, p = excluded.p, m = excluded.m, ayuda = excluded.ayuda, t = excluded.t';
    await db.batch([
      db.prepare('DELETE FROM tramos WHERE id = ?').bind(b.id),
      db.prepare(`INSERT INTO dia (id, d, nombre, perro, raza, pais, p, m, ayuda, t) VALUES (?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id, d) DO UPDATE SET ${sube} WHERE excluded.p > dia.p`).bind(b.id, b.d, ...v),
      db.prepare(`INSERT INTO siempre (id, nombre, perro, raza, pais, p, m, ayuda, t) VALUES (?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET ${sube} WHERE excluded.p > siempre.p`).bind(b.id, ...v)
    ]);
    const [hoy, siempre] = await Promise.all([lista(db, 'dia', b.d, b.id), lista(db, 'siempre', 0, b.id)]);
    return J({ hoy, siempre, pais: req.cf?.country });
  }
  return J({ error: 'ruta' }, 404);
}
export default async function juego(req, env) {
  try { return await api(req, env, new URL(req.url)); } catch (e) { console.error(e); return J({ error: 'servidor' }, 500); }
}
