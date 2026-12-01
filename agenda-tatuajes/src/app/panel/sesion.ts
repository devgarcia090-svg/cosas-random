'use client';

import type { Session } from '@supabase/supabase-js';
import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

/** Sesión del navegador y el tatuador vinculado a ella (null = cuenta sin agenda). */
export function useSesion() {
  const [estado, setEstado] = useState<
    { cargando: true } | { cargando: false; sesion: Session | null; tatuadorId: string | null }
  >({ cargando: true });

  useEffect(() => {
    const sb = supabase();
    async function cargar(sesion: Session | null) {
      if (!sesion) return setEstado({ cargando: false, sesion: null, tatuadorId: null });
      const { data } = await sb.rpc('mi_tatuador');
      setEstado({ cargando: false, sesion, tatuadorId: (data as string | null) ?? null });
    }
    sb.auth.getSession().then(({ data }) => cargar(data.session));
    const { data } = sb.auth.onAuthStateChange((evento, sesion) => {
      if (evento === 'SIGNED_IN' || evento === 'SIGNED_OUT') cargar(sesion);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  return estado;
}
