'use client';

import Link from 'next/link';
import { useContext, useEffect, useState } from 'react';
import { useEstudio } from '@/components/estudio-contexto';
import { conModulo, type Estudio } from '@/lib/estudio';
import { aCents, euros } from '@/lib/dinero';
import { diaLargo, hoy } from '@/lib/fechas';
import { supabase } from '@/lib/supabase';
import type { TarjetaRegalo } from '@/lib/types';
import { CampoForma, normalizarCodigo } from './pagos';
import { fotoRegalo } from './regalo-foto';
import { SoloLectura } from './soporte';

/** Importes a la venta (€). */
const IMPORTES = [50, 60, 70, 80, 90, 100, 120, 150, 180, 200, 250, 300, 350];

const fecha = (f: string) => f.split('-').reverse().join('/');
const dentroDeUnAnio = () => { const d = new Date(); d.setFullYear(d.getFullYear() + 1); return d.toISOString().slice(0, 10); };
const viva = (t: TarjetaRegalo) => !t.anulada && t.saldo_cents > 0 && t.caduca >= hoy();

export function textoRegalo(estudio: Estudio, t: TarjetaRegalo) {
  return `${t.para ? `${t.para}, tienes` : 'Tienes'} una tarjeta regalo de ${euros(t.importe_cents)} para tatuarte en ${estudio.nombre}` +
    `${t.comprador ? `, de parte de ${t.comprador}` : ''}. Código: ${t.codigo}. Válida hasta el ${fecha(t.caduca)} con cualquiera de nuestros tatuadores. ` +
    `Pide cita en la web o escríbenos al ${estudio.telefono}. ${estudio.direccion}.`;
}

/** Tarjetas regalo del estudio: venderlas, buscarlas por código, imprimirlas y anularlas. Se canjean al cobrar una cita. */
export function TarjetasRegalo() {
  const estudio = useEstudio();
  const [tarjetas, setTarjetas] = useState<TarjetaRegalo[] | null>(null);
  const [abierto, setAbierto] = useState(false);
  const [vender, setVender] = useState(false);
  const [todas, setTodas] = useState(false);
  const [buscar, setBuscar] = useState('');
  const [nueva, setNueva] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const cargar = () => setVersion((v) => v + 1);
  const soloLectura = useContext(SoloLectura);

  useEffect(() => {
    if (!abierto) return;
    supabase().from('tarjetas_regalo').select('*').order('created_at', { ascending: false })
      .then(({ data }) => setTarjetas((data as TarjetaRegalo[]) ?? []));
  }, [abierto, version]);

  const activas = (tarjetas ?? []).filter(viva);
  const codigo = normalizarCodigo(buscar);
  const lista = (tarjetas ?? []).filter((t) => (buscar ? t.codigo.includes(codigo) || t.para.toLowerCase().includes(buscar.toLowerCase()) : todas || viva(t)));
  if (!conModulo(estudio, 'regalos')) return null;

  return (
    <section aria-labelledby="t-regalos" className="flex flex-col gap-3 rounded-2xl border border-borde bg-superficie p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <h2 id="t-regalos" className="font-display text-lg">Tarjetas regalo</h2>
          <p className="text-sm text-tenue">Del estudio: valen con cualquier tatuador y se canjean al cobrar la cita.</p>
        </div>
        <span className="flex gap-2">
          {soloLectura ? null : (
            <button type="button" onClick={() => { setAbierto(true); setVender(true); setNueva(null); }} className="atardecer rounded-xl px-4 py-2.5 text-sm font-semibold text-noche">
              + Vender tarjeta
            </button>
          )}
          {abierto ? null : (
            <button type="button" onClick={() => setAbierto(true)} className="rounded-xl border border-borde px-4 py-2.5 text-sm font-semibold hover:border-tenue">Ver</button>
          )}
        </span>
      </div>

      {abierto && vender ? <Vender onHecha={(id) => { setVender(false); setNueva(id); cargar(); }} onCancelar={() => setVender(false)} /> : null}
      {nueva && tarjetas ? <Nueva t={tarjetas.find((t) => t.id === nueva)} /> : null}

      {abierto && tarjetas ? (
        <>
          <div className="flex flex-col gap-2">
            <label className="flex flex-col gap-1 text-sm font-semibold">
              Buscar por código o nombre
              <input id="buscar-regalo" value={buscar} onChange={(e) => setBuscar(e.target.value)} autoComplete="off" placeholder="ABCD-2345" className="campo" />
            </label>
            {buscar ? null : (
              <button type="button" onClick={() => setTodas((v) => !v)} className="self-start text-sm text-tenue underline underline-offset-2">
                {todas ? `Solo las activas (${activas.length})` : `Ver también gastadas y caducadas (${tarjetas.length - activas.length})`}
              </button>
            )}
          </div>
          {lista.length ? (
            <ul className="flex flex-col divide-y divide-borde rounded-xl border border-borde">
              {lista.map((t) => <Fila key={t.id} t={t} onCambio={cargar} />)}
            </ul>
          ) : (
            <p className="text-sm text-tenue">{buscar ? 'No hay ninguna tarjeta con ese código o nombre.' : 'No hay tarjetas activas.'}</p>
          )}
        </>
      ) : null}
    </section>
  );
}

function Fila({ t, onCambio }: { t: TarjetaRegalo; onCambio: () => void }) {
  const [anular, setAnular] = useState(false);
  const soloLectura = useContext(SoloLectura);
  const estado = t.anulada ? 'Anulada' : t.saldo_cents <= 0 ? 'Gastada' : t.caduca < hoy() ? 'Caducada' : null;

  async function confirmarAnulacion() {
    await supabase().from('tarjetas_regalo').update({ anulada: true }).eq('id', t.id);
    setAnular(false);
    onCambio();
  }

  return (
    <li className="flex flex-col gap-1.5 px-4 py-3 text-sm">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <span className="font-mono text-base font-semibold tracking-wider">{t.codigo}</span>
        <span className="tabular-nums">
          {estado ? <span className="text-tenue">{estado}</span> : <><b>{euros(t.saldo_cents)}</b>{t.saldo_cents < t.importe_cents ? <span className="text-tenue"> de {euros(t.importe_cents)}</span> : null}</>}
        </span>
      </div>
      <span className="text-tenue">
        {t.para ? `Para ${t.para}` : 'Sin nombre'}{t.comprador ? ` · de ${t.comprador}` : ''} · vendida el {fecha(t.created_at.slice(0, 10))} · caduca el {fecha(t.caduca)}
      </span>
      <span className="flex gap-4 text-xs">
        <Link href={`/panel/regalo/?id=${t.id}`} className="font-semibold underline underline-offset-2">Imprimir</Link>
        {estado || soloLectura ? null : anular ? (
          <>
            <button type="button" onClick={confirmarAnulacion} className="font-semibold text-aviso">Sí, anular</button>
            <button type="button" onClick={() => setAnular(false)} className="text-tenue">No</button>
          </>
        ) : (
          <button type="button" onClick={() => setAnular(true)} className="text-tenue underline underline-offset-2">Anular</button>
        )}
      </span>
    </li>
  );
}

function Vender({ onHecha, onCancelar }: { onHecha: (id: string) => void; onCancelar: () => void }) {
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);

  async function guardar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const importe = aCents(f.get('importe'));
    if (importe === null || Number.isNaN(importe) || importe <= 0) return setError('Elige el importe de la tarjeta.');
    setOcupado(true);
    setError('');
    const { data, error } = await supabase().from('tarjetas_regalo').insert({
      importe_cents: importe,
      para: String(f.get('para') ?? '').trim(),
      comprador: String(f.get('comprador') ?? '').trim(),
      forma: f.get('forma'),
      caduca: f.get('caduca'),
    }).select('id').single();
    setOcupado(false);
    if (error) return setError('No se pudo guardar. Revisa la conexión y vuelve a intentarlo.');
    onHecha(data.id);
  }

  return (
    <form onSubmit={guardar} className="flex flex-col gap-3 rounded-xl border border-borde bg-noche p-3">
      <fieldset className="flex flex-col gap-1.5">
        <legend className="mb-1.5 text-sm font-semibold">Importe</legend>
        <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-7">
          {IMPORTES.map((n) => (
            <label key={n} className="cursor-pointer rounded-lg border border-borde px-2 py-2.5 text-center text-sm tabular-nums has-checked:border-texto has-checked:bg-elevada has-checked:font-semibold">
              <input id={`regalo-importe-${n}`} type="radio" name="importe" value={n} required className="sr-only" />
              {n} €
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid grid-cols-2 gap-2 [&>*]:min-w-0">
        <label className="col-span-2 flex flex-col gap-1 text-sm font-semibold">
          Válida hasta
          <input id="regalo-caduca" name="caduca" type="date" required min={hoy()} defaultValue={dentroDeUnAnio()} className="campo" />
        </label>
        <label className="flex flex-col gap-1 text-sm font-semibold">
          Para (opcional)
          <input id="regalo-para" name="para" maxLength={80} placeholder="Quien la recibe" className="campo" />
        </label>
        <label className="flex flex-col gap-1 text-sm font-semibold">
          De (opcional)
          <input id="regalo-comprador" name="comprador" maxLength={80} placeholder="Quien la regala" className="campo" />
        </label>
      </div>
      <CampoForma prefijo="regalo" />
      {error ? <p role="alert" className="text-xs text-aviso">{error}</p> : null}
      <div className="flex gap-2">
        <button type="submit" disabled={ocupado} className="atardecer flex-1 rounded-xl px-4 py-3 text-sm font-semibold text-noche disabled:opacity-60">
          {ocupado ? 'Guardando…' : 'Crear la tarjeta'}
        </button>
        <button type="button" onClick={onCancelar} className="rounded-xl px-3 py-3 text-sm text-tenue">Cancelar</button>
      </div>
    </form>
  );
}

/** Recién vendida: el código y la tarjeta como foto, para mandarla por WhatsApp o imprimirla. */
function Nueva({ t }: { t?: TarjetaRegalo }) {
  const estudio = useEstudio();
  const [foto, setFoto] = useState<{ file: File; url: string } | null>(null);
  const [aviso, setAviso] = useState('');

  useEffect(() => {
    if (!t) return;
    let url = '';
    fotoRegalo(estudio, t).then((file) => { url = URL.createObjectURL(file); setFoto({ file, url }); }).catch(() => {});
    return () => { if (url) URL.revokeObjectURL(url); };
  }, [estudio, t]);

  if (!t) return null;
  const texto = textoRegalo(estudio, t);

  async function enviar() {
    if (foto && navigator.canShare?.({ files: [foto.file] })) {
      await navigator.share({ files: [foto.file], text: texto }).catch(() => {});
      return;
    }
    // Sin compartir con foto (ordenador): se descarga la foto y se copia el texto.
    if (foto) {
      const a = document.createElement('a');
      a.href = foto.url;
      a.download = foto.file.name;
      a.click();
    }
    await navigator.clipboard.writeText(texto).catch(() => {});
    setAviso(foto ? 'Foto descargada y texto copiado: mándalos por WhatsApp.' : 'Texto copiado.');
  }

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-ok/50 p-3 text-sm" role="status">
      <span><span className="text-ok">✓ Tarjeta creada:</span> <b className="font-mono tracking-wider">{t.codigo}</b> · {euros(t.importe_cents)} · hasta el {diaLargo(t.caduca).toLowerCase()}</span>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {foto ? <img src={foto.url} alt={`Tarjeta regalo de ${euros(t.importe_cents)}, código ${t.codigo}`} className="w-full rounded-lg border border-borde" /> : null}
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={enviar} className="atardecer rounded-xl px-3 py-2.5 font-semibold text-noche">Enviar foto</button>
        <Link href={`/panel/regalo/?id=${t.id}`} className="rounded-xl border border-borde px-3 py-2.5 text-center font-semibold hover:border-tenue">Imprimir</Link>
      </div>
      {aviso ? <p className="text-tenue">{aviso}</p> : null}
    </div>
  );
}
