export function iso(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function deIso(s: string) {
  const [a, m, d] = s.split('-').map(Number);
  return new Date(a, m - 1, d);
}

export function hoy() {
  return iso(new Date());
}

/** "11:00:00" → minutos desde medianoche. "24:00" = 1440. */
export function minutos(h: string) {
  const [hh, mm] = h.split(':').map(Number);
  return hh * 60 + mm;
}

export function esTodoElDia(o: { inicio: string; fin: string }) {
  return minutos(o.inicio) === 0 && minutos(o.fin) >= 1440;
}

export function rango(o: { inicio: string; fin: string }) {
  return esTodoElDia(o) ? 'Todo el día' : `${o.inicio.slice(0, 5)} – ${o.fin.slice(0, 5)}`;
}

const mayuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function nombreMes(anio: number, mes: number) {
  return mayuscula(new Date(anio, mes, 1).toLocaleDateString('es-ES', { month: 'long', year: 'numeric' }));
}

export function diaLargo(s: string) {
  return mayuscula(deIso(s).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }));
}

/** Días que pinta la cuadrícula del mes, de lunes a domingo. */
export function diasDelMes(anio: number, mes: number) {
  const desfase = (new Date(anio, mes, 1).getDay() + 6) % 7;
  const total = Math.ceil((desfase + new Date(anio, mes + 1, 0).getDate()) / 7) * 7;
  return Array.from({ length: total }, (_, i) => {
    const d = new Date(anio, mes, 1 - desfase + i);
    return { fecha: iso(d), dia: d.getDate(), delMes: d.getMonth() === mes };
  });
}
