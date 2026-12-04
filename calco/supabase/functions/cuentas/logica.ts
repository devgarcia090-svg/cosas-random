// Lógica de la función «cuentas» (crear y quitar cuentas de acceso, borrar un estudio), sin Deno ni red:
// index.ts le pasa las dependencias y logica.test.ts unas falsas.
// El responsable de un estudio solo gestiona las cuentas de recepción de su estudio;
// tatuadores, responsables y cuentas de otro estudio, solo el superadmin. Borrar un estudio, solo el superadmin.

export type Rol = 'tatuador' | 'recepcion' | 'responsable';
export type Quien = { id: string; superadmin: boolean; estudio: string | null; responsable: boolean };
export type Peticion =
  | { accion: 'crear'; estudio_id: string; email: string; rol: Rol; tatuador_id?: string }
  | { accion: 'quitar'; user_id: string }
  | { accion: 'borrar_estudio'; estudio_id: string; confirmacion: string };

export interface Deps {
  quien(): Promise<Quien | null>; // con el JWT de quien llama
  miembro(userId: string): Promise<{ estudio_id: string; rol: Rol } | null>;
  esSuperadmin(userId: string): Promise<boolean>;
  crearUsuario(email: string, clave: string): Promise<{ id: string } | { error: 'existe' | string }>;
  borrarUsuario(id: string): Promise<void>;
  vincular(f: { user_id: string; estudio_id: string; rol: Rol; tatuador_id: string | null }): Promise<string | null>; // error o null
  // admin_borrar_estudio con el JWT de quien llama: las cuentas de sus miembros, o el error.
  borrarEstudioBD(estudioId: string, confirmacion: string): Promise<{ usuarios: string[] } | { error: string }>;
  borrarCarpeta(bucket: 'referencias' | 'galeria', prefijo: string): Promise<number>; // los archivos borrados
}

type Respuesta = { status: number; cuerpo: Record<string, unknown> };

// null si puede; si no, el motivo. En «quitar», objetivo es el miembro que se quita.
export function permiso(q: Quien | null, p: Exclude<Peticion, { accion: 'borrar_estudio' }>, objetivo?: { estudio_id: string; rol: Rol } | null): string | null {
  if (!q) return 'Inicia sesión';
  if (q.superadmin) return null;
  if (!q.responsable || !q.estudio) return 'Solo el responsable del estudio gestiona cuentas';
  const de = p.accion === 'crear' ? { estudio_id: p.estudio_id, rol: p.rol } : objetivo;
  if (de?.estudio_id !== q.estudio) return 'Esa cuenta es de otro estudio';
  if (de.rol !== 'recepcion') {
    return p.accion === 'crear' ? 'Solo Calco da de alta tatuadores y responsables'
                                : 'Solo Calco quita cuentas de tatuadores y responsables';
  }
  return null;
}

// 14 caracteres con minúsculas, mayúsculas y cifras, sin 0 O o 1 l I (se confunden al dictarla).
const LETRAS = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function claveTemporal(): string {
  for (;;) {
    let c = '';
    while (c.length < 14) {
      const b = crypto.getRandomValues(new Uint8Array(32));
      // Solo los bytes por debajo del último múltiplo de LETRAS.length (sin sesgo).
      for (const x of b) if (x < 256 - (256 % LETRAS.length) && c.length < 14) c += LETRAS[x % LETRAS.length];
    }
    if (/[a-z]/.test(c) && /[A-Z]/.test(c) && /\d/.test(c)) return c;
  }
}

const ROLES: Rol[] = ['tatuador', 'recepcion', 'responsable'];
const texto = (v: unknown) => (typeof v === 'string' && v.trim() !== '' ? v.trim() : null);

// La petición, o el motivo por el que no vale.
function leer(c: unknown): Peticion | string {
  if (!c || typeof c !== 'object') return 'Petición no válida';
  const o = c as Record<string, unknown>;
  if (o.accion === 'quitar') {
    const user_id = texto(o.user_id);
    return user_id ? { accion: 'quitar', user_id } : 'Falta la cuenta';
  }
  if (o.accion === 'borrar_estudio') {
    const estudio_id = texto(o.estudio_id);
    if (!estudio_id) return 'Falta el estudio';
    // Sin recortar: la base de datos pide el subdominio exacto.
    if (typeof o.confirmacion !== 'string' || o.confirmacion === '') return 'Falta la confirmación';
    return { accion: 'borrar_estudio', estudio_id, confirmacion: o.confirmacion };
  }
  if (o.accion !== 'crear') return 'Petición no válida';
  const estudio_id = texto(o.estudio_id);
  const email = texto(o.email)?.toLowerCase();
  const rol = o.rol as Rol;
  const tatuador_id = texto(o.tatuador_id);
  if (!estudio_id) return 'Falta el estudio';
  if (!email || !/^[^\s@]+@[^\s@]+$/.test(email)) return 'Correo no válido';
  if (!ROLES.includes(rol)) return 'Rol no válido';
  if (rol === 'tatuador' && !tatuador_id) return 'Falta el tatuador';
  if (rol !== 'tatuador' && o.tatuador_id != null) return 'Solo las cuentas de tatuador llevan tatuador';
  return { accion: 'crear', estudio_id, email, rol, ...(tatuador_id ? { tatuador_id } : {}) };
}

const NO_SE_CREA = 'No se ha podido crear la cuenta. Revisa el estudio y el tatuador.';

export async function manejar(cuerpo: unknown, d: Deps): Promise<Respuesta> {
  const q = await d.quien();
  if (!q) return { status: 401, cuerpo: { error: 'Inicia sesión' } };
  const p = leer(cuerpo);
  if (typeof p === 'string') return { status: 400, cuerpo: { error: p } };

  if (p.accion === 'borrar_estudio') {
    if (!q.superadmin) return { status: 403, cuerpo: { error: 'Solo la administración de Calco borra estudios' } };
    // Primero la base de datos (comprueba superadmin, estudio inactivo y confirmación);
    // si falla, no se toca nada más.
    const bd = await d.borrarEstudioBD(p.estudio_id, p.confirmacion);
    if ('error' in bd) {
      console.error('cuentas: borrarEstudioBD', bd.error);
      return { status: 400, cuerpo: { error: 'No se ha podido borrar. Revisa que el estudio esté desactivado y el subdominio escrito tal cual.' } };
    }
    // El estudio ya no existe: se sigue aunque falle un paso y lo que quede va en «pendiente».
    // Primero las cuentas (la lista solo está aquí); las carpetas se deducen del id.
    const pendiente: string[] = [];
    let cuentas = 0;
    for (const u of bd.usuarios) {
      try {
        await d.borrarUsuario(u);
        cuentas++;
      } catch (e) {
        console.error('cuentas: borrar_estudio', p.estudio_id, 'borrarUsuario', u, e);
        pendiente.push(`cuenta ${u}`);
      }
    }
    let fotos = 0;
    for (const bucket of ['referencias', 'galeria'] as const) {
      try {
        fotos += await d.borrarCarpeta(bucket, p.estudio_id + '/');
      } catch (e) {
        console.error('cuentas: borrar_estudio', p.estudio_id, 'borrarCarpeta', bucket, e);
        pendiente.push(`${bucket}/${p.estudio_id}/`);
      }
    }
    if (pendiente.length) console.error('cuentas: borrar_estudio', p.estudio_id, 'pendiente', pendiente);
    return { status: 200, cuerpo: { fotos, cuentas, pendiente } };
  }

  if (p.accion === 'quitar') {
    if (p.user_id === q.id) return { status: 403, cuerpo: { error: 'No puedes quitar tu propia cuenta' } };
    if (await d.esSuperadmin(p.user_id)) return { status: 403, cuerpo: { error: 'Esa cuenta es de la administración de Calco' } };
    const objetivo = await d.miembro(p.user_id);
    const no = permiso(q, p, objetivo);
    if (no) return { status: 403, cuerpo: { error: no } };
    // (Solo cuentas de un estudio: así no se quita una del superadmin.)
    if (!objetivo) return { status: 400, cuerpo: { error: 'Esa cuenta no es de ningún estudio' } };
    await d.borrarUsuario(p.user_id);
    return { status: 200, cuerpo: {} };
  }

  const no = permiso(q, p);
  if (no) return { status: 403, cuerpo: { error: no } };
  const clave = claveTemporal();
  const u = await d.crearUsuario(p.email, clave);
  if ('error' in u) {
    if (u.error === 'existe') return { status: 409, cuerpo: { error: 'Ese correo ya tiene cuenta en Calco' } };
    console.error('cuentas: crearUsuario', u.error);
    return { status: 400, cuerpo: { error: NO_SE_CREA } };
  }
  const error = await d.vincular({ user_id: u.id, estudio_id: p.estudio_id, rol: p.rol, tatuador_id: p.tatuador_id ?? null });
  if (error) {
    console.error('cuentas: vincular', error);
    // Sin vínculo la cuenta no sirve: se borra (y si no se puede, queda en el registro).
    try {
      await d.borrarUsuario(u.id);
    } catch (e) {
      console.error('cuentas: borrarUsuario', u.id, e);
    }
    return { status: 400, cuerpo: { error: NO_SE_CREA } };
  }
  return { status: 200, cuerpo: { email: p.email, clave } };
}
