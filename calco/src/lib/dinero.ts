import type { FormaPago } from './types';

const formato = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', maximumFractionDigits: 2, minimumFractionDigits: 0 });

export function euros(cents: number) {
  return formato.format(cents / 100);
}

/** "150", "49,90", "1.200", "1.200,50 €" → céntimos. Vacío → null. Texto no válido → NaN. */
export function aCents(texto: FormDataEntryValue | null): number | null {
  let s = String(texto ?? '').replace(/[€\s]/g, '');
  if (!s) return null;
  // Formato español: el punto separa miles (1.200) y la coma decimales (49,90).
  if (s.includes(',') || /^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : NaN;
}

export const FORMAS: { id: FormaPago; nombre: string }[] = [
  { id: 'efectivo', nombre: 'Efectivo' },
  { id: 'tarjeta', nombre: 'Tarjeta' },
  { id: 'bizum', nombre: 'Bizum' },
  { id: 'transferencia', nombre: 'Transferencia' },
  { id: 'regalo', nombre: 'Tarjeta regalo' },
];

export const nombreForma = (f: FormaPago | null) => FORMAS.find((x) => x.id === f)?.nombre ?? 'Sin indicar';

/** Estado de pago de una reserva, para la etiqueta del panel. */
export function estadoPago(precio: number | null, entregado: number) {
  if (precio !== null && entregado >= precio) return { tipo: 'pagado' as const, texto: 'Pagado entero' };
  const falta = precio === null ? '' : `Falta por cobrar: ${euros(precio - entregado)}`;
  if (entregado <= 0) return { tipo: 'sin-senal' as const, texto: falta ? `Sin señal · ${falta}` : 'Sin señal · sin precio' };
  return { tipo: 'parcial' as const, texto: falta || `Entregado ${euros(entregado)} · sin precio` };
}
