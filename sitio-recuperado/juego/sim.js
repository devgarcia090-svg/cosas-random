// Reglas de la carrera, sin gráficos. Las usan el juego y el servidor: el servidor
// repite la carrera con las teclas del jugador, así que nadie puede inventarse los puntos.
(() => {
const cl = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, t) => a + (b - a) * t, DT = 1 / 60, LX = 1.12;
const VB = d => 7.6 + Math.min(d / 1100, 1) * 8.4 + Math.max(0, d - 1100) / 600;
const SD = [200, 500, 900, 1400, 2000, 2700, 3500], stopD = i => i < 7 ? SD[i] : 3500 + 700 * (i - 6);
// Largo del rótulo pintado en el suelo de cada refugio.
const LARGO = [2, 2, 2, 1, 1, 2, 2].map(n => (300 * n + 130) / 768 * 3.5 * 1.25);
const HL = { valla: .12, banco: .22, obra: .12, toldo: .42, conte: .5, coche: 1.12, sc: .42 }, KD = { valla: 1, banco: 1, obra: 2, toldo: 2, conte: 3, coche: 3, sc: 3 };
const RAZAS = { rott: { boost: 7.5, jump: 1, turn: .9 }, gal: { boost: 6, jump: 1.12, turn: 1.15, v: 1.12 }, chi: { boost: 5, jump: .95, turn: 1.35 }, can: { boost: 5.5, jump: 1.15, turn: 1.1 }, gold: { boost: 6, jump: 1, turn: 1, mag: 1 }, mil: { boost: 6, jump: 1.05, turn: 1.1, v: .95 } };
const nada = () => {}, E4 = 1 - Math.exp(-DT * 4), E10 = 1 - Math.exp(-DT * 10), E14 = 1 - Math.exp(-DT * 14);

function nueva(dia, raza, up) {
  return { w0: (dia * 7919 + 11) % 9973, tr: RAZAS[raza], s: 0, d: 0, c: 0, n: 0, o: [], lane: 0, pl: 0, lt: -9, x: 0, tx: 0, y: 0, vy: 0, duck: 0, risk: false, bt: 0, inv: 0, chase: 3.2, trip: 0, over: 0, ri: 0, nr: 32, up: { ...up }, sg: 0, si: 0, free: 0, fr: 0, spd: 0, k: 0, kt: -9, why: '' };
}
function calle(w, ev) {
  if (w.nr >= w.d + 44) return;
  const hr = n => { const x = Math.sin(n * 12.9898 + w.w0 * 78.233) * 43758.5453; return x - Math.floor(x); };
  const nace = o => { w.o.push(o); ev('nace', o); };
  const addO = (k, l, d, sp) => nace({ k, t: KD[k], l, x: l * LX, y: 0, z: -(d - w.d) * (1 + (sp || 0) / Math.max(w.spd, 7)), L: HL[k], sp: sp || 0 });
  while (w.nr < w.d + 44) {
    const sd = stopD(w.sg);
    if (w.nr > sd - VB(sd) * .85) { nace({ k: 'gate', t: 0, i: w.sg, x: 0, y: 0, z: -(sd - w.d) }); w.nr = sd + LARGO[w.sg % 7] + VB(sd) * .8; w.sg++; continue; }
    const i = w.ri++, h = n => hr(i * 17 + n), d = w.nr, v = VB(d), df = Math.min(d / 1300, 1), lo = () => h(9) < .5 ? 'valla' : 'banco', hi = () => h(10) < .6 ? 'obra' : 'toldo';
    let f = cl(w.free + (h(1) < .36 ? -1 : h(1) < .72 ? 1 : 0), -1, 1); if (f === w.free && h(2) < .4) f = cl(f + (h(3) < .5 ? 1 : -1), -1, 1);
    const all = h(4) < .13 + df * .12 && i > 3; let cell = 0;
    if (all) { const u = h(5) < .55; for (const l of [-1, 0, 1]) addO(u ? lo() : hi(), l, d); cell = u ? 1 : 2; }
    else for (const l of [-1, 0, 1]) {
      const q = hr(i * 31 + l * 7 + 100);
      if (l === f) { if (i > 3 && q < .22 + df * .2) { const u = q * 97 % 1 < .55; addO(u ? lo() : hi(), l, d); cell = u ? 1 : 2; } }
      else if (q < .44 + Math.min(d / 400, 1) * .2 + df * .26) { const z = hr(i * 41 + l * 5 + 500); addO(z < .3 ? 'coche' : z < .5 ? 'conte' : z < .62 ? 'sc' : z < .82 ? lo() : hi(), l, d, z >= .5 && z < .62 ? 2.2 : 0); }
    }
    const gap = v * mix(1.12, .74, df), n = 4;
    if (h(6) < .8) for (let b = 0; b < n; b++) { const q = d - gap * .5 + b * gap / n * .95; nace({ k: 'b', t: 0, l: f, x: f * LX, y: cell === 1 && Math.abs(q - d) < gap * .24 ? 1.25 : .42, z: -(q - w.d) }); }
    if (i % 16 === 7) nace({ k: 'p', t: 0, l: f, x: f * LX, y: cell === 1 ? 1.25 : .75, z: -(d + gap * .5 - w.d) });
    w.free = f; w.nr += gap;
  }
}
function tecla(w, k, ev = nada) {
  if (w.over) return;
  if (k === 'l' || k === 'r') { const n = cl(w.lane + (k === 'l' ? -1 : 1), -1, 1); if (n === w.lane) return; w.pl = w.lane; w.lane = n; w.lt = w.s * DT; ev('carril'); }
  else if (k === 'u') { if (w.y < .02) { w.vy = 7.4 * Math.sqrt(w.tr.jump); w.duck = 0; ev('salto'); } else w.buf = .16; }
  else { if (w.y > .02) w.vy = -9; w.duck = .62; ev('agacha'); }
}
function fin(w, why, ev) { if (w.over) return; w.over = 1; w.why = why; w.spd = 0; ev('fin', why); }
function suelta(w, ev) { w.bt = w.bm = w.tr.boost * (w.up.ball ? 1.5 : 1); w.risk = true; w.chase = 0; ev('suelto'); }
function tropieza(w, ev) {
  if (w.trip > 0) return;
  if (w.chase > 0 && w.d > 60 && !w.up.food) return fin(w, 'El municipal te ha cazado', ev);
  if (w.up.food) { w.up.food = 0; w.trip = .4; w.inv = .9; ev('salchicha'); return; }
  const bz = w.bt > 0; if (bz) { w.bt = 0; w.risk = false; }
  w.trip = .55; w.chase = 5.5; w.inv = .9; ev('tropiezo', bz);
}
function paso(w, ev = nada) {
  if (w.over) return; const dt = DT, t = w.tr, T = ++w.s * DT;
  w.trip = Math.max(0, w.trip - dt); w.inv = Math.max(0, w.inv - dt); w.chase = Math.max(0, w.chase - dt);
  if (w.up.trick && w.d > 12) { w.up.trick = 0; ev('truco'); suelta(w, ev); }
  w.duck = Math.max(0, w.duck - dt);
  if (w.bt > 0) { w.bt -= dt; if (w.bt <= 0) { w.risk = false; ev('atado'); } }
  w.fr += ((w.bt > 0 ? 1 : 0) - w.fr) * E4; w.spd = VB(w.d) * (t.v || 1) * (1 + w.fr * .32) * (w.trip > 0 ? .5 : 1); w.d += w.spd * dt; calle(w, ev);
  w.tx = w.lane * LX; w.x += (w.tx - w.x) * (w.ex ||= 1 - Math.exp(-dt * 13 * t.turn));
  if (w.buf > 0) w.buf -= dt;
  if (w.y > 0 || w.vy > 0) { w.vy -= 22 * dt; w.y += w.vy * dt; if (w.y <= 0) { w.y = 0; w.vy = 0; ev('suelo'); if (w.buf > 0) { w.buf = 0; tecla(w, 'u', ev); } } }
  for (const o of w.o) {
    o.z += (w.spd + o_sp(o)) * dt; const z = o.z;
    if (o.k === 'gate') { if (!o.done && z > -.3) { o.done = 1; w.si = o.i + 1; w.chase = 0; ev('refugio', o.i); } continue; }
    if (z < -8 || o.done) continue;
    if (o.k === 'b' || o.k === 'p') {
      if ((w.bt > 0 || (t.mag && Math.abs(o.l - w.lane) < 2)) && o.k === 'b' && z > -(w.bt > 0 ? 7 : 3)) { const e = w.bt > 0 ? E14 : E10; o.x += (w.x - o.x) * e; o.y += (w.y + .45 - o.y) * e; }
      if (z > -.75 && z < .55 && Math.abs(o.x - w.x) < .55 && Math.abs(o.y - (w.y + .4)) < .75) {
        o.done = 1;
        if (o.k === 'b') { w.n++; w.c += w.bt > 0 ? 2 : 1; w.k = T - w.kt < .5 ? Math.min(14, w.k + 1) : 0; w.kt = T; ev('hueso', o); } else { ev('premio', o); suelta(w, ev); }
      }
      continue;
    }
    if (w.inv > 0 || z + o.L < -.5 || z - o.L > .32 || Math.abs(o.l * LX - w.x) > .68) continue;
    if (o.t === 1 && w.y > .36) continue; if (o.t === 2 && w.duck > 0 && w.y < .25) continue; if (o.t === 3 && o.k !== 'coche' && w.y > 1.05) continue;
    o.done = 1;
    if (o.t === 3) {
      if (T - w.lt < .28 && z + o.L > .25) { o.done = 0; w.lane = w.pl; w.lt = -9; tropieza(w, ev); }
      else return fin(w, { coche: 'Contra un coche mal aparcado', conte: 'De cabeza al contenedor', sc: 'Atropellado por un patinete' }[o.k], ev);
    } else tropieza(w, ev);
    if (w.over) return;
  }
  if (w.s % 6) return;
  let j = 0; for (const o of w.o) if (o.z > (o.k === 'gate' ? 14 : 4.5)) ev('muere', o); else w.o[j++] = o; w.o.length = j;
}
const o_sp = o => o.sp || 0;
// teclas: "12l5u…" = pasos desde la anterior y tecla. pasos: duración total.
function repite(dia, raza, up, teclas, pasos) {
  const w = nueva(dia, raza, up), t = [...teclas.matchAll(/(\d+)([lrud])/g)]; let i = 0, sig = t.length ? +t[0][1] : Infinity;
  while (!w.over && w.s <= pasos) {
    while (i < t.length && sig <= w.s) { tecla(w, t[i][2]); i++; sig = i < t.length ? sig + +t[i][1] : Infinity; }
    paso(w);
  }
  return { ok: !!w.over, p: Math.round(w.c + w.d), m: Math.round(w.d), n: w.n, pasos: w.s };
}
globalThis.SIM = { DT, LX, VB, stopD, RAZAS, nueva, paso, tecla, repite };
})();
