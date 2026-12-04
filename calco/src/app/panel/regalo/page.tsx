import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Tarjeta } from './tarjeta';

export const metadata: Metadata = { title: 'Tarjeta regalo', robots: { index: false } };

export default function PaginaTarjetaRegalo() {
  return (
    <Suspense>
      <Tarjeta />
    </Suspense>
  );
}
