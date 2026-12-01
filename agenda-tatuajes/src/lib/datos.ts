'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { diasDelMes } from '@/lib/fechas';
import type { Ocupacion, Tatuador } from '@/lib/types';

export function useTatuadores() {
  const [tatuadores, setTatuadores] = useState<Tatuador[]>([]);
  const [error, setError] = useState(false);
  useEffect(() => {
    supabase()
      .from('tatuadores')
      .select('id, slug, nombre, orden')
      .order('orden')
      .then(({ data, error }) => (error ? setError(true) : setTatuadores(data ?? [])));
  }, []);
  return { tatuadores, error };
}

/** Rango de fechas que pinta la cuadrícula de un mes. */
export function rangoVisible(anio: number, mes: number) {
  const dias = diasDelMes(anio, mes);
  return { desde: dias[0].fecha, hasta: dias[dias.length - 1].fecha };
}

/** Horas ocupadas del mes visible (sin datos de clientes). */
export function useOcupacion(anio: number, mes: number) {
  const [res, setRes] = useState<{ clave: string; datos: Ocupacion[]; error: boolean } | null>(null);
  const clave = `${anio}-${mes}`;
  useEffect(() => {
    const { desde, hasta } = rangoVisible(anio, mes);
    let vivo = true;
    supabase()
      .rpc('ocupacion', { desde, hasta })
      .then(({ data, error }) => {
        if (vivo) setRes({ clave, datos: (data as Ocupacion[]) ?? [], error: Boolean(error) });
      });
    return () => {
      vivo = false;
    };
  }, [anio, mes, clave]);
  const actual = res?.clave === clave ? res : null;
  return { ocupado: actual?.datos ?? [], cargando: !actual, error: actual?.error ?? false };
}
