'use client';

import type { Session } from '@supabase/supabase-js';
import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

type Estado =
  | { cargando: true }
  | {
      cargando: false;
      sesion: Session | null;
      estudioId: string | null;
      tatuadorId: string | null;
      responsable: boolean;
      recepcion: boolean;
      superadmin: boolean;
      debeCambiarClave: boolean;
      error: boolean;
    };

const NADA = { estudioId: null, tatuadorId: null, responsable: false, recepcion: false, superadmin: false, debeCambiarClave: false };

/**
 * Sesión del navegador, su estudio, el tatuador vinculado a ella (null = no es tatuador), si es responsable,
 * de mostrador o de la administración de Calco. `error`: alguna consulta falló y no se sabe nada de la cuenta.
 */
export function useSesion() {
  const [estado, setEstado] = useState<Estado>({ cargando: true });

  useEffect(() => {
    const sb = supabase();
    async function cargar(sesion: Session | null) {
      if (!sesion) return setEstado({ cargando: false, sesion: null, ...NADA, error: false });
      const r = await Promise.all([
        sb.rpc('mi_estudio'), sb.rpc('mi_tatuador'), sb.rpc('es_responsable'), sb.rpc('es_recepcion'), sb.rpc('es_superadmin'),
      ]);
      if (r.some((x) => x.error)) return setEstado({ cargando: false, sesion, ...NADA, error: true });
      const [{ data: estudioId }, { data: tatuadorId }, { data: responsable }, { data: recepcion }, { data: superadmin }] = r;
      setEstado({
        cargando: false,
        sesion,
        estudioId: (estudioId as string | null) ?? null,
        tatuadorId: (tatuadorId as string | null) ?? null,
        responsable: responsable === true,
        recepcion: recepcion === true,
        superadmin: superadmin === true,
        debeCambiarClave: sesion.user.user_metadata?.must_change_password === true,
        error: false,
      });
    }
    sb.auth.getSession().then(({ data }) => cargar(data.session));
    const { data } = sb.auth.onAuthStateChange((evento, sesion) => {
      if (evento === 'SIGNED_IN' || evento === 'SIGNED_OUT' || evento === 'USER_UPDATED') cargar(sesion);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  return estado;
}
