import type { Metadata } from 'next';
import { AvisoLegal } from './texto';

export const metadata: Metadata = { title: 'Aviso legal' };

export default function Pagina() {
  return <AvisoLegal />;
}
