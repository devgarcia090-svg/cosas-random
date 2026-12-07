'use client';

import Link from 'next/link';
import { useContext, useEffect, useState } from 'react';
import { euros } from '@/lib/dinero';
import { deIso, diaLargo, rango } from '@/lib/fechas';
import { useEstudio } from '@/components/estudio-contexto';
import { conModulo } from '@/lib/estudio';
import { subirFotos } from '@/lib/fotos';
import { supabase } from '@/lib/supabase';
import type { Cliente, Consentimiento, Reserva, Tatuador } from '@/lib/types';
import { ConsentimientoCita, fechaFirma } from './consentimiento';
import { EnlacesContacto } from './contacto';
import { FotosReferencia } from './fotos';
import { PublicarFotos } from './galeria';
import { AccionesPago, HistorialPagos } from './pagos';
import { SoloLectura } from './soporte';

type Props = {
  yo: Tatuador;
  /** Publicar fotos en la galería: solo el propio tatuador (el mostrador no). */
  publicar?: boolean;
  abierto: string | null;
  onAbrir: (id: string | null) => void;
  version: number;
  onCambio: () => void;
};

const diaYMes = (f: string) => deIso(f).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' });

export function Clientes({ yo, publicar = true, abierto, onAbrir, version, onCambio }: Props) {
  const [clientes, setClientes] = useState<Cliente[] | null>(null);
  const [reservas, setReservas] = useState<Reserva[]>([]);
  const [busca, setBusca] = useState('');

  useEffect(() => {
    const sb = supabase();
    sb.from('clientes').select('*').eq('tatuador_id', yo.id).then(({ data }) => setClientes((data as Cliente[]) ?? []));
    sb.from('reservas').select('*').eq('tatuador_id', yo.id).not('cliente_id', 'is', null).order('fecha', { ascending: false }).order('inicio')
      .then(({ data }) => setReservas((data as Reserva[]) ?? []));
  }, [yo.id, version]);

  if (!clientes) return <p className="text-tenue">Cargando…</p>;

  const citasDe = (id: string) => reservas.filter((r) => r.cliente_id === id);
  const cliente = clientes.find((c) => c.id === abierto);
  if (cliente) {
    return <Ficha c={cliente} citas={citasDe(cliente.id)} yo={yo} publicar={publicar} onVolver={() => onAbrir(null)} onCambio={onCambio} />;
  }

  const q = busca.trim().toLowerCase();
  const lista = clientes
    .map((c) => {
      const citas = citasDe(c.id);
      return { c, citas, ultima: citas[0]?.fecha ?? '', debe: citas.reduce((t, r) => t + (r.falta_cents ?? 0), 0) };
    })
    .filter(({ c }) => !q || c.nombre.toLowerCase().includes(q) || c.contacto.toLowerCase().includes(q))
    .sort((a, b) => b.ultima.localeCompare(a.ultima));

  return (
    <section className="flex flex-col gap-4" aria-labelledby="t-clientes">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="t-clientes" className="font-display text-xl">Clientes</h2>
        <span className="text-sm text-tenue tabular-nums">{clientes.length}</span>
      </div>
      <input
        id="buscar-cliente"
        type="search"
        value={busca}
        onChange={(e) => setBusca(e.target.value)}
        placeholder="Buscar por nombre, teléfono o Instagram"
        aria-label="Buscar cliente"
        className="campo"
      />
      {lista.length ? (
        <ul className="flex flex-col divide-y divide-borde rounded-2xl border border-borde bg-superficie">
          {lista.map(({ c, citas, ultima, debe }) => (
            <li key={c.id}>
              <button type="button" onClick={() => onAbrir(c.id)} className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-sm">
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{c.nombre || c.contacto || 'Sin nombre'}</span>
                  <span className="text-xs text-tenue tabular-nums">
                    {citas.length} cita{citas.length === 1 ? '' : 's'}{ultima ? ` · última ${diaYMes(ultima)}` : ''}
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-3 tabular-nums">
                  {debe > 0 ? <span className="font-semibold text-naranja">Debe {euros(debe)}</span> : null}
                  <span className="text-tenue" aria-hidden>›</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-tenue">
          {clientes.length ? 'Nadie coincide con la búsqueda.' : 'Aún no hay clientes. Se crean solos al guardar citas con nombre o contacto.'}
        </p>
      )}
      <p className="text-xs text-tenue">
        Cada cita se une sola a la ficha del cliente con el mismo teléfono o Instagram (o el mismo nombre si no dejó contacto).
      </p>
    </section>
  );
}

function Ficha({ c, citas, yo, publicar, onVolver, onCambio }: {
  c: Cliente; citas: Reserva[]; yo: Tatuador; publicar: boolean; onVolver: () => void; onCambio: () => void;
}) {
  const [firmados, setFirmados] = useState<Consentimiento[]>([]);
  const [guardando, setGuardando] = useState(false);
  const [aviso, setAviso] = useState('');
  const soloLectura = useContext(SoloLectura);

  const estudio = useEstudio();
  const conConsentimientos = conModulo(estudio, 'consentimientos');

  useEffect(() => {
    if (!conConsentimientos) return;
    supabase().from('consentimientos').select('*').eq('cliente_id', c.id).not('firmado_at', 'is', null).order('firmado_at', { ascending: false })
      .then(({ data }) => setFirmados((data as Consentimiento[]) ?? []));
  }, [c.id, citas, conConsentimientos]);

  const pagado = citas.reduce((t, r) => t + r.entregado_cents, 0);
  const debe = citas.reduce((t, r) => t + (r.falta_cents ?? 0), 0);

  async function guardar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setGuardando(true);
    const { error } = await supabase().from('clientes').update({
      nombre: String(f.get('nombre')).trim(),
      contacto: String(f.get('contacto')).trim(),
      notas: String(f.get('notas')).trim(),
    }).eq('id', c.id);
    setGuardando(false);
    setAviso(error ? 'No se pudo guardar. Inténtalo de nuevo.' : 'Guardado.');
    if (!error) onCambio();
  }

  return (
    <section className="flex flex-col gap-6" aria-labelledby="t-ficha">
      <button type="button" onClick={onVolver} className="self-start text-sm text-tenue hover:text-texto">← Clientes</button>
      <div className="flex flex-col gap-2">
        <h2 id="t-ficha" className="font-display text-2xl">{c.nombre || 'Sin nombre'}</h2>
        {c.contacto ? <EnlacesContacto contacto={c.contacto} /> : null}
      </div>

      <div className="grid grid-cols-3 gap-2">
        <Dato titulo="Citas" valor={String(citas.length)} />
        <Dato titulo="Ha pagado" valor={euros(pagado)} tono="text-ok" />
        <Dato titulo="Debe" valor={euros(debe)} tono={debe ? 'text-naranja' : ''} />
      </div>

      {/* En soporte se ve la ficha sin poder cambiarla. */}
      <fieldset disabled={soloLectura} className="contents">
      <form key={c.id + c.notas} onSubmit={guardar} className="flex flex-col gap-3 rounded-2xl border border-borde bg-superficie p-4">
        <label className="flex flex-col gap-1 text-sm font-semibold">
          Notas
          <textarea id="ficha-notas" name="notas" rows={3} maxLength={2000} defaultValue={c.notas}
            placeholder="Alergias, piel, cómo cicatriza, ideas para la próxima pieza…" className="campo" />
        </label>
        <div className="grid grid-cols-2 gap-2 [&>*]:min-w-0">
          <label className="flex flex-col gap-1 text-sm font-semibold">
            Nombre
            <input id="ficha-nombre" name="nombre" maxLength={80} defaultValue={c.nombre} className="campo" />
          </label>
          <label className="flex flex-col gap-1 text-sm font-semibold">
            Teléfono o Instagram
            <input id="ficha-contacto" name="contacto" maxLength={80} defaultValue={c.contacto} className="campo" />
          </label>
        </div>
        <div className="flex items-center gap-3">
          <button type="submit" disabled={guardando} className="atardecer rounded-xl px-4 py-2.5 text-sm font-semibold text-noche disabled:opacity-60">
            {guardando ? 'Guardando…' : 'Guardar ficha'}
          </button>
          {aviso ? <span role="status" className="text-sm text-tenue">{aviso}</span> : null}
        </div>
      </form>
      </fieldset>

      <div className="flex flex-col gap-3">
        <h3 className="text-xs font-semibold tracking-[0.3em] text-tenue uppercase">Historial de citas</h3>
        <ul className="flex flex-col gap-3">
          {citas.map((r) => (
            <li key={r.id} className="flex flex-col gap-2.5 rounded-2xl border border-borde bg-superficie p-4 text-sm">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                <span className="font-semibold">{diaLargo(r.fecha)}</span>
                <span className="text-tenue tabular-nums">{rango(r)}</span>
              </div>
              {r.nota ? <p className="whitespace-pre-line text-tenue">{r.nota}</p> : null}
              <p className="tabular-nums">
                {r.precio_cents === null ? <span className="text-aviso">Sin precio</span> : (
                  <>
                    {euros(r.precio_cents)} <span className="text-tenue">· ha dado {euros(r.entregado_cents)}</span>{' '}
                    {(r.falta_cents ?? 0) > 0 ? <b className="text-naranja">· falta {euros(r.falta_cents ?? 0)}</b> : <b className="text-ok">· pagado</b>}
                  </>
                )}
              </p>
              {r.fotos?.length ? (
                <div className="flex flex-col gap-1.5">
                  <span className="text-xs text-tenue">Referencias</span>
                  <FotosReferencia rutas={r.fotos} />
                </div>
              ) : null}
              <FotosTrabajo r={r} campo="fotos_diseno" titulo="Diseño" boton="+ Añadir diseño" alt="Diseño del tatuaje" onCambio={onCambio} />
              <FotosTrabajo r={r} publicar={publicar} onCambio={onCambio} />
              <AccionesPago r={r} onHecho={onCambio} />
              <HistorialPagos key={`${r.id}-${r.entregado_cents}`} r={r} tatuador={yo} onCambio={onCambio} />
              <ConsentimientoCita r={r} tatuador={yo} />
            </li>
          ))}
        </ul>
      </div>

      {firmados.some((f) => !citas.some((r) => r.id === f.reserva_id)) ? (
        <div className="flex flex-col gap-2">
          <h3 className="text-xs font-semibold tracking-[0.3em] text-tenue uppercase">Otros consentimientos firmados</h3>
          {firmados.filter((f) => !citas.some((r) => r.id === f.reserva_id)).map((f) => (
            <Link key={f.id} href={`/panel/consentimiento/?id=${f.id}`} className="text-sm underline underline-offset-2">
              Firmado el {fechaFirma(f.firmado_at!)} (cita borrada)
            </Link>
          ))}
        </div>
      ) : null}
    </section>
  );
}

function Dato({ titulo, valor, tono = '' }: { titulo: string; valor: string; tono?: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-2xl border border-borde bg-superficie p-3">
      <span className="text-[10px] font-semibold tracking-wider text-tenue uppercase">{titulo}</span>
      <span className={`font-display text-lg tabular-nums ${tono}`}>{valor}</span>
    </div>
  );
}

/** Fotos del tatuaje terminado o del diseño (hasta 6 por cita cada una), privadas como las de referencia. */
function FotosTrabajo({ r, publicar = false, campo = 'fotos_final', titulo = 'Trabajo terminado', boton = '+ Añadir foto del tatuaje', alt = 'Foto del tatuaje', onCambio }: { r: Reserva; publicar?: boolean; campo?: 'fotos_final' | 'fotos_diseno'; titulo?: string; boton?: string; alt?: string; onCambio: () => void }) {
  const [subiendo, setSubiendo] = useState(false);
  const [error, setError] = useState('');
  const { id: estudioId } = useEstudio();
  const soloLectura = useContext(SoloLectura);
  const fotos = r[campo] ?? [];

  async function subir(archivos: File[]) {
    setSubiendo(true);
    setError('');
    try {
      const rutas = await subirFotos(estudioId, r.tatuador_id, archivos.slice(0, 6 - fotos.length));
      const { error } = await supabase().from('reservas').update({ [campo]: [...fotos, ...rutas] }).eq('id', r.id);
      if (error) throw error;
      onCambio();
    } catch {
      setError('No se pudo subir la foto. Inténtalo de nuevo.');
    }
    setSubiendo(false);
  }

  if (soloLectura && !fotos.length) return null;
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-xs text-tenue">{titulo}</span>
      <FotosReferencia rutas={fotos} nombre={alt} />
      {publicar && !soloLectura ? <PublicarFotos r={r} /> : null}
      {fotos.length < 6 && !soloLectura ? (
        <label className="cursor-pointer self-start rounded-xl border border-dashed border-tenue px-3 py-2 text-xs text-tenue hover:border-texto">
          {subiendo ? 'Subiendo…' : boton}
          <input
            id={`${campo}-${r.id}`}
            type="file"
            accept="image/*"
            multiple
            disabled={subiendo}
            className="sr-only"
            onChange={(e) => {
              const lista = Array.from(e.target.files ?? []).filter((f) => f.type.startsWith('image/'));
              e.target.value = '';
              if (lista.length) subir(lista);
            }}
          />
        </label>
      ) : null}
      {error ? <p role="alert" className="text-xs text-aviso">{error}</p> : null}
    </div>
  );
}
