'use client';

import { useEffect, useState } from 'react';
import { useEstudio } from '@/components/estudio-contexto';
import { supabase } from '@/lib/supabase';

const OCULTO = 'origin-avisos-oculto';
const CLAVE = process.env.NEXT_PUBLIC_VAPID_KEY ?? '';

type Estado = 'cargando' | 'sin-soporte' | 'instalar' | 'bloqueados' | 'apagados' | 'activos';

/** Clave pública VAPID (base64url) → bytes, como la pide el navegador. */
function bytes(base64: string) {
  const b = atob((base64 + '='.repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
}

async function suscripcion() {
  const reg = await navigator.serviceWorker.register('/sw.js');
  return { reg, sub: await reg.pushManager.getSubscription() };
}

async function leerEstado(): Promise<Estado> {
  const nav = window.navigator as Navigator & { standalone?: boolean };
  const instalada = window.matchMedia('(display-mode: standalone)').matches || nav.standalone === true;
  const apple = /iPhone|iPad|iPod/.test(nav.userAgent) || (nav.userAgent.includes('Macintosh') && nav.maxTouchPoints > 1);
  // En el iPhone y el iPad los avisos solo existen con la app instalada (iOS 16.4 o posterior).
  if (apple && !instalada) return 'instalar';
  if (!CLAVE || !('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'sin-soporte';
  if (Notification.permission === 'denied') return 'bloqueados';
  const { sub } = await suscripcion();
  if (!sub) return 'apagados';
  const { data } = await supabase().rpc('push_activo', { p_endpoint: sub.endpoint });
  return data ? 'activos' : 'apagados';
}

/** Avisos en este dispositivo: solicitudes, consentimientos firmados, señales por Bizum y el resumen del día. */
export function AvisosApp({ compacto = false }: { compacto?: boolean }) {
  const estudio = useEstudio();
  const [estado, setEstado] = useState<Estado>('cargando');
  const [oculto, setOculto] = useState(true);
  const [ocupado, setOcupado] = useState(false);
  const [mensaje, setMensaje] = useState('');

  useEffect(() => {
    let o = false;
    try { o = localStorage.getItem(OCULTO) === '1'; } catch {}
    leerEstado().then((e) => { setEstado(e); setOculto(o); }).catch(() => setEstado('sin-soporte'));
  }, []);

  // En la agenda solo se ofrece una vez instalada la app y si aún no están activos.
  if (compacto && (oculto || estado !== 'apagados')) return null;
  if (estado === 'cargando' || estado === 'sin-soporte') return null;

  async function activar() {
    setOcupado(true);
    setMensaje('');
    try {
      if ((await Notification.requestPermission()) !== 'granted') {
        setEstado('bloqueados');
        return;
      }
      const { reg, sub: previa } = await suscripcion();
      const sub = previa ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(CLAVE) }));
      const j = sub.toJSON();
      const { error } = await supabase().rpc('push_guardar', { p_endpoint: sub.endpoint, p_p256dh: j.keys?.p256dh, p_auth: j.keys?.auth });
      if (error) throw error;
      await supabase().rpc('push_probar', { p_endpoint: sub.endpoint });
      setEstado('activos');
      setMensaje('Listo. Te acaba de llegar un aviso de prueba.');
    } catch {
      setMensaje('No se pudieron activar. Inténtalo de nuevo en unos segundos.');
    } finally {
      setOcupado(false);
    }
  }

  async function desactivar() {
    setOcupado(true);
    const { sub } = await suscripcion();
    if (sub) {
      await supabase().rpc('push_quitar', { p_endpoint: sub.endpoint });
      await sub.unsubscribe();
    }
    setOcupado(false);
    setMensaje('');
    setEstado('apagados');
  }

  async function probar() {
    const { sub } = await suscripcion();
    if (sub) await supabase().rpc('push_probar', { p_endpoint: sub.endpoint });
    setMensaje('Enviado. Si no llega en unos segundos, desactívalos y vuelve a activarlos.');
  }

  function ocultar() {
    try { localStorage.setItem(OCULTO, '1'); } catch {}
    setOculto(true);
  }

  return (
    <section aria-labelledby="t-avisos-app" className="flex flex-col gap-3 rounded-2xl border border-borde bg-superficie p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 id="t-avisos-app" className="font-display text-lg">Avisos en este dispositivo</h2>
          <p className="text-sm text-tenue">Solicitudes de cita, consentimientos firmados, señales por Bizum y el resumen del día a las 8:00.</p>
        </div>
        {compacto ? <button type="button" onClick={ocultar} className="shrink-0 text-sm text-tenue hover:text-texto">Ahora no</button> : null}
      </div>
      {estado === 'instalar' ? (
        <p className="text-sm">En el iPhone y el iPad los avisos llegan a la app: instálala primero (arriba lo explica) y actívalos desde ella.</p>
      ) : estado === 'bloqueados' ? (
        <p className="text-sm">Los avisos están bloqueados. Actívalos en <b>Ajustes del móvil → Notificaciones → {estudio.nombre_corto}</b> y vuelve aquí.</p>
      ) : estado === 'activos' ? (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
          <span className="font-semibold text-ok">✓ Activados en este dispositivo</span>
          <button type="button" onClick={probar} className="font-semibold underline underline-offset-2">Probar</button>
          <button type="button" onClick={desactivar} disabled={ocupado} className="text-tenue underline underline-offset-2">Desactivar</button>
        </div>
      ) : (
        <button type="button" onClick={activar} disabled={ocupado} className="atardecer self-start rounded-xl px-5 py-3 text-sm font-semibold text-noche disabled:opacity-60">
          {ocupado ? 'Activando…' : 'Activar avisos'}
        </button>
      )}
      {mensaje ? <p role="status" className="text-sm text-tenue">{mensaje}</p> : null}
    </section>
  );
}
