import type { Metadata } from 'next';
import { FaltaConfigurar } from '@/components/falta-configurar';
import { hasSupabaseEnv } from '@/lib/env';
import { Panel } from './panel';

export const metadata: Metadata = { title: 'Panel', robots: { index: false } };

export default function PaginaPanel() {
  if (!hasSupabaseEnv()) return <FaltaConfigurar />;
  return <Panel />;
}
