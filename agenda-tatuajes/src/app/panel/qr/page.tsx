import type { Metadata } from 'next';
import { Cartel } from './cartel';

export const metadata: Metadata = { title: 'Cartel QR', robots: { index: false } };

export default function PaginaQR() {
  return <Cartel />;
}
