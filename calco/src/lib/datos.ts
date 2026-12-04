'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { deIso, diasDelMes, hoy } from '@/lib/fechas';
import type { Cierre, Horario, Ocupacion, Tatuador } from '@/lib/types';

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

/** Horario semanal y días cerrados de todos los tatuadores (públicos, sin el motivo). */
export function useHorarios(conMotivo = false) {
  const [horarios, setHorarios] = useState<Horario[]>([]);
  const [cierres, setCierres] = useState<Cierre[]>([]);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const sb = supabase();
    sb.from('horarios').select('*').then(({ data }) => setHorarios((data as Horario[]) ?? []));
    sb.from('cierres').select(conMotivo ? '*' : 'id, tatuador_id, desde, hasta').gte('hasta', hoy()).order('desde')
      .then(({ data }) => setCierres((data as unknown as Cierre[]) ?? []));
  }, [conMotivo, version]);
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
