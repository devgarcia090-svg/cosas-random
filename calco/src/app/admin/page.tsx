import type { Metadata } from 'next';
import { FaltaConfigurar } from '@/components/falta-configurar';
import { hasSupabaseEnv } from '@/lib/env';
import { Admin } from './admin';

export const metadata: Metadata = { title: 'Calco · Administración', robots: { index: false } };

export default function PaginaAdmin() {
  if (!hasSupabaseEnv()) return <FaltaConfigurar />;
  return <Admin />;
}
