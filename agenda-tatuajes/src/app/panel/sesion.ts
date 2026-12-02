'use client';

import type { Session } from '@supabase/supabase-js';
import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

type Estado =
  | { cargando: true }
  | { cargando: false; sesion: Session | null; tatuadorId: string | null; admin: boolean; recepcion: boolean; debeCambiarClave: boolean };

/** Sesión del navegador, el tatuador vinculado a ella (null = cuenta sin agenda) y si es la cuenta de administración o de mostrador. */
export function useSesion() {
  const [estado, setEstado] = useState<Estado>({ cargando: true });

  useEffect(() => {
    const sb = supabase();
    async function cargar(sesion: Session | null) {
      if (!sesion) return setEstado({ cargando: false, sesion: null, tatuadorId: null, admin: false, recepcion: false, debeCambiarClave: false });
      const [{ data: tatuadorId }, { data: admin }, { data: recepcion }] = await Promise.all([sb.rpc('mi_tatuador'), sb.rpc('es_admin'), sb.rpc('es_recepcion')]);
      setEstado({
        cargando: false,
        sesion,
        tatuadorId: (tatuadorId as string | null) ?? null,
        admin: admin === true,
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
