import type { Metadata } from 'next';
import { Privacidad } from './texto';

export const metadata: Metadata = { title: 'Política de privacidad' };

export default function Pagina() {
  return <Privacidad />;
}
