// CSV para abrir con Excel en español: «;» entre columnas y \r\n entre líneas.

function celda(v: unknown): string {
  if (v == null) return '';
  let s = String(v);
  // Excel ejecuta lo que empieza por = + - @ (o tabulador o \r delante): con la comilla simple delante queda como texto.
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[;"\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}

/** Las filas en CSV, con una cabecera de títulos. `columnas`: [clave de la fila, título]. */
export function aCsv(filas: Record<string, unknown>[], columnas: [clave: string, titulo: string][]): string {
  return [columnas.map(([, titulo]) => titulo), ...filas.map((f) => columnas.map(([clave]) => f[clave]))]
    .map((l) => l.map(celda).join(';'))
    .join('\r\n');
}
