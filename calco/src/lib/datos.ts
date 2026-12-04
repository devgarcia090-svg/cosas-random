'use client';

import { useEffect, useState } from 'react';
import { conColores } from '@/lib/estudio';
import { publico, supabase } from '@/lib/supabase';
import { deIso, diasDelMes, hoy } from '@/lib/fechas';
import type { Cierre, Horario, Ocupacion, Tatuador } from '@/lib/types';

/** Tatuadores del estudio de la sesión (panel). La web pública usa useEstudio().tatuadores. */
export function useTatuadores(estudioId: string) {
  const [tatuadores, setTatuadores] = useState<Tatuador[]>([]);
  const [error, setError] = useState(false);
  useEffect(() => {
    supabase()
      .from('tatuadores')
      .select('id, slug, nombre, orden, color')
      .eq('estudio_id', estudioId)
      .order('orden')
      .then(({ data, error }) => (error ? setError(true) : setTatuadores(conColores(data ?? []))));
  }, [estudioId]);
  return { tatuadores, error };
}

/** Rango de fechas que pinta la cuadrícula de un mes. */
export function rangoVisible(anio: number, mes: number) {
  const dias = diasDelMes(anio, mes);
  return { desde: dias[0].fecha, hasta: dias[dias.length - 1].fecha };
}

/** Horas ocupadas del mes visible en un estudio (sin datos de clientes). */
export function useOcupacion(estudioId: string, anio: number, mes: number) {
  const [res, setRes] = useState<{ clave: string; datos: Ocupacion[]; error: boolean } | null>(null);
  const clave = `${estudioId}:${anio}-${mes}`;
  useEffect(() => {
    const { desde, hasta } = rangoVisible(anio, mes);
    let vivo = true;
    publico()
      .rpc('ocupacion', { p_estudio: estudioId, desde, hasta })
      .then(({ data, error }) => {
        if (vivo) setRes({ clave, datos: (data as Ocupacion[]) ?? [], error: Boolean(error) });
      });
    return () => {
      vivo = false;
    };
  }, [estudioId, anio, mes, clave]);
  const actual = res?.clave === clave ? res : null;
  return { ocupado: actual?.datos ?? [], cargando: !actual, error: actual?.error ?? false };
}

/**
 * Horario semanal y días cerrados de los tatuadores de un estudio. En la web, con las funciones públicas y
 * sin el motivo (cliente anónimo); con el motivo, en el panel, con la sesión.
 */
export function useHorarios(estudioId: string, conMotivo = false) {
  const [horarios, setHorarios] = useState<Horario[]>([]);
  const [cierres, setCierres] = useState<Cierre[]>([]);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const h = conMotivo ? supabase().from('horarios').select('*').eq('estudio_id', estudioId) : publico().rpc('horarios_publicos', { p_estudio: estudioId });
    h.then(({ data }) => setHorarios((data as Horario[]) ?? []));
    const c = conMotivo
      ? supabase().from('cierres').select('*').eq('estudio_id', estudioId).gte('hasta', hoy()).order('desde')
      : publico().rpc('cierres_publicos', { p_estudio: estudioId });
    c.then(({ data }) => setCierres((data as unknown as Cierre[]) ?? []));
  }, [estudioId, conMotivo, version]);
  return { horarios, cierres, recargar: () => setVersion((v) => v + 1) };
}

/** 1 = lunes … 7 = domingo, como en la base de datos. */
export function diaSemana(fecha: string) {
  return ((deIso(fecha).getDay() + 6) % 7) + 1;
}

/** Qué hace un tatuador un día: cerrado, o abierto con su horario. */
export function estadoDia(horarios: Horario[], cierres: Cierre[], tatuadorId: string, fecha: string) {
  const cierre = cierres.find((c) => c.tatuador_id === tatuadorId && fecha >= c.desde && fecha <= c.hasta);
  const h = horarios.find((x) => x.tatuador_id === tatuadorId && x.dia === diaSemana(fecha));
  if (cierre) return { cerrado: true as const, cierre };
  if (h && !h.abierto) return { cerrado: true as const };
  return { cerrado: false as const, abre: h?.abre.slice(0, 5) ?? '10:00', cierra: h?.cierra.slice(0, 5) ?? '21:00' };
}
