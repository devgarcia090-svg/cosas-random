'use client';

import type { Session } from '@supabase/supabase-js';
import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

type Estado =
  | { cargando: true }
  | { cargando: false; sesion: Session | null; estudioId: string | null; tatuadorId: string | null; responsable: boolean; recepcion: boolean; debeCambiarClave: boolean };

/** Sesión del navegador, su estudio, el tatuador vinculado a ella (null = no es tatuador) y si es responsable o de mostrador. */
export function useSesion() {
  const [estado, setEstado] = useState<Estado>({ cargando: true });

  useEffect(() => {
    const sb = supabase();
    async function cargar(sesion: Session | null) {
      if (!sesion) return setEstado({ cargando: false, sesion: null, estudioId: null, tatuadorId: null, responsable: false, recepcion: false, debeCambiarClave: false });
      const [{ data: estudioId }, { data: tatuadorId }, { data: responsable }, { data: recepcion }] = await Promise.all([
        sb.rpc('mi_estudio'), sb.rpc('mi_tatuador'), sb.rpc('es_responsable'), sb.rpc('es_recepcion'),
      ]);
      setEstado({
        cargando: false,
        sesion,
        estudioId: (estudioId as string | null) ?? null,
        tatuadorId: (tatuadorId as string | null) ?? null,
        responsable: responsable === true,
        recepcion: recepcion === true,
        debeCambiarClave: sesion.user.user_metadata?.must_change_password === true,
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
