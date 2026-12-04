'use client';

import { Cabecera } from '@/components/cabecera';
import { Pie } from '@/components/pie';
import { useEstudio } from '@/components/estudio-contexto';

/** Política de privacidad de la agenda (RGPD). Revisarla con la gestoría y completar el titular y su NIF. */
export function Privacidad() {
  const estudio = useEstudio();
  const titular = estudio.titular ? `${estudio.titular}${estudio.nif ? `, con NIF ${estudio.nif}` : ''}` : estudio.nombre;
  return (
    <>
      <Cabecera />
      <main className="gutter mx-auto flex w-full max-w-2xl flex-col gap-6 pt-4 pb-12 leading-relaxed">
        <h1 className="font-display text-3xl">Política de privacidad</h1>
        <p className="text-tenue">
          Aquí te contamos qué hacemos con los datos que nos das al pedir cita en la agenda de {estudio.nombre}.
        </p>

        <Bloque titulo="Quién es el responsable">
          <p>
            {titular}.{estudio.direccion ? ` ${estudio.direccion}.` : null}{estudio.telefono ? ` Teléfono ${estudio.telefono}.` : null}
            {estudio.instagram ? ` Instagram @${estudio.instagram}.` : null}
          </p>
        </Bloque>

        <Bloque titulo="Qué datos recogemos">
          <p>
            Tu nombre, tu teléfono o usuario de Instagram, la descripción de tu idea, el día que prefieres y, si las
            adjuntas, fotos de referencia. Si se cierra la cita, también el día, la hora, el precio y lo que hayas
            pagado.
          </p>
          <p className="mt-2">
            Antes de tatuarte, el consentimiento informado: tu nombre, DNI, fecha de nacimiento, teléfono, la zona
            del tatuaje, tus respuestas a las preguntas de salud y tu firma (y, si eres menor, los de tu madre, padre
            o tutor). Si nos das permiso, también fotos del tatuaje terminado.
          </p>
          <p className="mt-2">
            Si compras o recibes una tarjeta regalo, el nombre de quien la regala y de quien la recibe (los dos
            opcionales), su importe y su código.
          </p>
        </Bloque>

        <Bloque titulo="Para qué los usamos">
          <p>
            Solo para atender tu solicitud: contactarte, darte cita, preparar el diseño y llevar la cuenta de la
            señal y los pagos. No los usamos para publicidad ni los vendemos.
          </p>
        </Bloque>

        <Bloque titulo="Por qué podemos usarlos">
          <p>
            Porque nos das tu consentimiento al enviar la solicitud y porque son necesarios para preparar y
            prestar el servicio que nos pides. Puedes retirar tu consentimiento cuando quieras. Los datos de salud
            del consentimiento informado los pedimos porque la normativa sanitaria de tatuaje nos obliga a
            recogerlos y conservarlos, y nos sirven para tatuarte con seguridad.
          </p>
        </Bloque>

        <Bloque titulo="Quién los ve">
          <p>
            Solo el tatuador que elijas y la administración del estudio. Para que la agenda funcione usamos
            proveedores que guardan o transmiten los datos por nosotros: Supabase (base de datos y fotos, con
            servidores en la Unión Europea), Cloudflare (la web) y Telegram (el aviso al tatuador de que tiene una
            solicitud nueva). Cloudflare y Telegram pueden tratar datos fuera de la Unión Europea, con las garantías
            que exige el RGPD (cláusulas contractuales tipo de la Comisión Europea). Los avisos de Telegram nunca
            llevan datos de salud.
          </p>
        </Bloque>

        <Bloque titulo="Cuánto tiempo los guardamos">
          <p>
            Mientras gestionamos tu solicitud o tu cita y, después, el tiempo que obliguen las leyes (por ejemplo,
            las fiscales y sanitarias: el consentimiento informado se conserva aunque se borre la cita). Si tu
            solicitud no termina en cita y nos lo pides, la borramos.
          </p>
        </Bloque>

        <Bloque titulo="Cookies y almacenamiento">
          <p>
            Esta web no usa cookies de publicidad ni de analítica, ni carga contenido de terceros. Solo el panel del
            estudio guarda en el navegador la sesión del tatuador para no pedirle la contraseña cada vez: es
            almacenamiento técnico, necesario para que funcione, y no necesita tu consentimiento.
          </p>
        </Bloque>

        <Bloque titulo="Tus derechos">
          <p>
            Puedes pedirnos ver, corregir o borrar tus datos, limitar su uso u oponerte a él, y llevártelos.
            {estudio.telefono
              ? `Escríbenos por WhatsApp${estudio.instagram ? ' o Instagram' : ''}, o llámanos al ${estudio.telefono}.`
              : `Escríbenos${estudio.instagram ? ' por Instagram' : ''} o pásate por el estudio.`}{' '}
            Si crees que no los tratamos
            bien, puedes reclamar ante la Agencia Española de Protección de Datos (aepd.es).
          </p>
        </Bloque>
      </main>
      <Pie />
    </>
  );
}

function Bloque({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="font-display text-lg">{titulo}</h2>
      <div className="text-tenue">{children}</div>
    </section>
  );
}
