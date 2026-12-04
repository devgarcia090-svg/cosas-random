import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Documento } from './documento';

export const metadata: Metadata = { title: 'Consentimiento firmado', robots: { index: false } };

export default function PaginaConsentimiento() {
  return (
    <Suspense>
      <Documento />
    </Suspense>
  );
}
