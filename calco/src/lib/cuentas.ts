import { supabase } from '@/lib/supabase';

/** Contraseña provisional de una cuenta recién creada. */
export type Clave = { email: string; clave: string };

const SIN_RED = 'No llegó al servidor. Revisa la conexión y vuelve a intentarlo.';

/** Llama a la función «cuentas»: sus datos, o el motivo por el que no (su {error}; si no responde, que no llegó). */
async function cuentas<T>(body: Record<string, unknown>): Promise<{ data: T } | string> {
  const { data, error } = await supabase().functions.invoke('cuentas', { body });
  if (!error) return { data: data as T };
  const motivo = await (error.context instanceof Response ? error.context.json().then((j: { error?: string }) => j.error ?? '').catch(() => '') : '');
  return motivo || SIN_RED;
}

/** Crea una cuenta: la contraseña provisional, o el motivo por el que no. */
export async function crearCuenta(cuerpo: { estudio_id: string; email: string; rol: string; tatuador_id?: string }): Promise<Clave | string> {
  const r = await cuentas<Clave>({ accion: 'crear', ...cuerpo });
  return typeof r === 'string' ? r : r.data;
}

/** Quita una cuenta: null, o el motivo por el que no. */
export async function quitarCuenta(userId: string): Promise<string | null> {
  const r = await cuentas({ accion: 'quitar', user_id: userId });
  return typeof r === 'string' ? r : null;
}

/** Borra un estudio entero (desactivado; `confirmacion`: su subdominio tal cual): lo borrado y lo que quedó pendiente, o el motivo por el que no. */
export async function borrarEstudio(estudioId: string, confirmacion: string): Promise<{ fotos: number; cuentas: number; pendiente: string[] } | string> {
  const r = await cuentas<{ fotos: number; cuentas: number; pendiente: string[] }>({ accion: 'borrar_estudio', estudio_id: estudioId, confirmacion });
  return typeof r === 'string' ? r : r.data;
}
