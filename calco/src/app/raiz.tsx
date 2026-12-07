'use client';

import { useEstudioSiHay } from '@/components/estudio-contexto';
import { PortadaEstudio } from './portada-estudio';
import { Venta } from './venta/venta';

/** En el subdominio de un estudio, su portada; en el dominio raíz, la web de venta de Calco. */
export function Raiz() {
  return useEstudioSiHay() ? <PortadaEstudio /> : <Venta />;
}
