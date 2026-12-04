'use client';

import { useState } from 'react';
import type { Clave } from '@/lib/cuentas';

/** Contraseñas recién creadas: solo se ven aquí, una vez. */
export function Claves({ claves }: { claves: Clave[] }) {
  if (!claves.length) return null;
  return (
    <ul className="flex flex-col gap-2">
      {claves.map((c) => <ClaveCopiable key={c.email} c={c} />)}
    </ul>
  );
}

function ClaveCopiable({ c }: { c: Clave }) {
  const [copiado, setCopiado] = useState('');
  const texto = `Contraseña provisional de ${c.email}: ${c.clave}. Cámbiala al entrar.`;
  return (
    <li role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-ok/50 bg-elevada px-4 py-3 text-sm">
      <span className="min-w-0 break-all select-all">
        Contraseña provisional de {c.email}: <span className="font-semibold tabular-nums">{c.clave}</span>. Cámbiala al entrar.
      </span>
      <button type="button" onClick={() => navigator.clipboard.writeText(texto).then(() => setCopiado('Copiado'), () => setCopiado('Cópiala a mano'))}
        className="shrink-0 rounded-full border border-borde px-3 py-1.5 text-xs font-semibold hover:border-tenue">
        {copiado || 'Copiar'}
      </button>
    </li>
  );
}
