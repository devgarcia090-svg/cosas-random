'use client';

import { useEffect, useState } from 'react';
import { useEstudio } from '@/components/estudio-contexto';
import { conModulo } from '@/lib/estudio';
import { supabase } from '@/lib/supabase';
import type { FotoGaleria, Reserva } from '@/lib/types';

/** Publicar en la web las fotos del trabajo terminado de una cita (solo con el permiso de fotos firmado). */
export function PublicarFotos(props: { r: Reserva; soloLectura: boolean }) {
  return conModulo(useEstudio(), 'galeria') ? <Publicar {...props} /> : null;
}

function Publicar({ r, soloLectura }: { r: Reserva; soloLectura: boolean }) {
  const fotos = r.fotos_final ?? [];
  const [permiso, setPermiso] = useState<boolean | null>(null);
  const [publicadas, setPublicadas] = useState<FotoGaleria[]>([]);
  const [version, setVersion] = useState(0);
  const [ocupada, setOcupada] = useState<string | null>(null);
  const [error, setError] = useState('');
  const { id: estudioId } = useEstudio();
  const hayFotos = fotos.length > 0 && !soloLectura;

  useEffect(() => {
    if (!hayFotos) return;
    const sb = supabase();
    sb.rpc('puede_publicar', { p_reserva: r.id }).then(({ data }) => setPermiso(Boolean(data)));
    sb.from('galeria').select('*').eq('reserva_id', r.id).then(({ data }) => setPublicadas((data as FotoGaleria[]) ?? []));
  }, [r.id, hayFotos, version]);

  if (!hayFotos || permiso === null) return null;
  if (!permiso) {
    return <p className="text-xs text-tenue">Para publicarlas en la web, el cliente tiene que dar permiso de fotos al firmar el consentimiento.</p>;
  }

  async function publicar(origen: string) {
    setOcupada(origen);
    setError('');
    try {
      const sb = supabase();
      const { data: firmada } = await sb.storage.from('referencias').createSignedUrl(origen, 60);
      const blob = await (await fetch(firmada!.signedUrl)).blob();
      const ruta = `${estudioId}/${r.tatuador_id}/${crypto.randomUUID()}.jpg`;
      const titulo = (r.nota.split('\n')[0] ?? '').slice(0, 60);
      // Primero la fila (ahí la base de datos comprueba el permiso de fotos) y luego el archivo público.
      const { error } = await sb.from('galeria').insert({ tatuador_id: r.tatuador_id, reserva_id: r.id, origen, ruta, titulo });
      if (error) throw error;
      const subida = await sb.storage.from('galeria').upload(ruta, blob, { contentType: 'image/jpeg' });
      if (subida.error) { await sb.from('galeria').delete().eq('ruta', ruta); throw subida.error; }
    } catch {
      setError('No se pudo publicar. Inténtalo de nuevo.');
    }
    setOcupada(null);
    setVersion((v) => v + 1);
  }

  async function quitar(g: FotoGaleria) {
    setOcupada(g.origen ?? g.id);
    const sb = supabase();
    await sb.from('galeria').delete().eq('id', g.id);
    await sb.storage.from('galeria').remove([g.ruta]);
    setOcupada(null);
    setVersion((v) => v + 1);
  }

  return (
    <div className="flex flex-col gap-1.5">
      <ul className="flex flex-wrap gap-2 text-xs">
        {fotos.map((f, i) => {
          const g = publicadas.find((p) => p.origen === f);
          return (
            <li key={f}>
              {g ? (
                <button type="button" disabled={ocupada !== null} onClick={() => quitar(g)} className="rounded-full border border-ok/50 px-3 py-1.5 font-semibold text-ok disabled:opacity-60">
                  ✓ Foto {i + 1} en la web · Quitar
                </button>
              ) : (
                <button type="button" disabled={ocupada !== null} onClick={() => publicar(f)} className="rounded-full border border-borde px-3 py-1.5 font-semibold hover:border-tenue disabled:opacity-60">
                  {ocupada === f ? 'Publicando…' : `Publicar foto ${i + 1} en la web`}
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {error ? <p role="alert" className="text-xs text-aviso">{error}</p> : null}
    </div>
  );
}
