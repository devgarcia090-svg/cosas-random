'use client';

import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let cliente: SupabaseClient | null = null;
let anonimo: SupabaseClient | null = null;

const RECORDAR = 'origin-recordar';
export const CORREO = 'origin-correo';

/** El navegador puede bloquear el almacenamiento (modo privado): entonces no se recuerda nada. */
function seguro<T>(f: () => T, otro: T): T {
  try { return f(); } catch { return otro; }
}

/** ¿Guardar la sesión en este dispositivo? Si no, dura hasta cerrar el navegador. */
export function recordarSesion(si: boolean) {
  seguro(() => localStorage.setItem(RECORDAR, si ? 'si' : 'no'), undefined);
}

const almacen = () => (seguro(() => localStorage.getItem(RECORDAR), null) === 'no' ? sessionStorage : localStorage);

/** Cliente único del navegador. La sesión del panel se guarda en localStorage o, si no se recuerda, en sessionStorage. */
export function supabase() {
  cliente ??= createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      auth: {
        storage: {
          getItem: (k) => seguro(() => almacen().getItem(k), null),
          setItem: (k, v) => seguro(() => almacen().setItem(k, v), undefined),
          removeItem: (k) => seguro(() => { localStorage.removeItem(k); sessionStorage.removeItem(k); }, undefined),
        },
      },
    },
  );
  return cliente;
}

/**
 * Cliente anónimo para la web pública (portada, agenda, cita, galería, consentimiento y señal).
 * Nunca lleva la sesión del panel: con la sesión de un estudio, las tablas de otro dan 0 filas.
 */
export function publico() {
  anonimo ??= createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'calco-publico' },
  });
  return anonimo;
}
