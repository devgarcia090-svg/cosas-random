# Agenda de Origin Tattoo Studio

Web de citas para Sergio y Josan. El cliente escanea el QR del estudio, ve qué
horas tiene ocupadas cada tatuador y pide cita. Cada tatuador entra en su panel
con su propia cuenta para gestionar su agenda y contestar las solicitudes.

## Qué hace

**Público** (sin registrarse)

- `/`: agenda del estudio con los dos tatuadores, juntos o por separado.
- `/sergio/` y `/josan/`: la agenda de cada uno.
- Cada día del calendario lleva una franja por tatuador (de 10:00 a 21:00); lo
  pintado está ocupado. Al tocar un día se ven las horas ocupadas.
- `/cita/`: formulario de solicitud (con quién, nombre, teléfono o Instagram,
  idea, día y franja preferidos).
- El público **nunca** ve nombres de clientes ni notas: sólo las horas ocupadas.

**Panel** (`/panel/`, con cuenta)

- Solicitudes pendientes: botones de WhatsApp, llamar o Instagram para hablar
  con el cliente, **Dar cita** (crea la reserva) o **Rechazar**.
- **Pagos** de cada reserva: precio del tatuaje y cada cobro apuntado con su
  día y su forma (efectivo, tarjeta, Bizum o transferencia). Lo entregado es la
  suma de los pagos (lo calcula la base de datos) y el panel muestra lo que
  falta. **+ Ha dado más** y **✓ Pagado** apuntan un pago; en **Ver pagos y
  recibo** se ven, se quitan y se manda el recibo al cliente por WhatsApp.
- **Editar** cualquier dato de una reserva: día, horas, cliente, contacto, nota
  y precio.
- **Facturación** por mes: estimado (precios de las citas del mes), cobrado
  (pagos recibidos ese mes, separados por forma), lo que falta, **quién te
  debe** (citas pasadas sin pagar enteras, con botón para recordar el pago por
  WhatsApp), los pagos del mes con **descarga en hoja de cálculo** para la
  gestoría y el **resumen del año** con gráfica de facturado frente a cobrado.
- **Clientes**: cada cita se une sola a la ficha de su cliente (mismo teléfono,
  Instagram o, si no dejó contacto, nombre). La ficha tiene notas, el historial
  de citas con sus pagos, las fotos de referencia y del **trabajo terminado**, y
  sus consentimientos. Cada tatuador ve sólo sus clientes.
- **Consentimiento informado**: desde la cita se prepara un enlace secreto que
  se manda por WhatsApp o se abre en el móvil del estudio. El cliente rellena
  sus datos, las preguntas de salud y las declaraciones, y firma con el dedo (si
  es menor, firma su madre, padre o tutor). Una vez firmado no se puede cambiar,
  se conserva aunque se borre la cita y se imprime o guarda en PDF desde el
  panel. Los textos están en `src/lib/consentimiento.ts`: revisadlos con el
  estudio y su normativa (Decreto 17/2003 de la Región de Murcia).
  Un consentimiento por tatuaje: si el cliente ya firmó antes, el formulario
  sale con sus datos rellenos (la salud la contesta de nuevo); en otra sesión
  de la misma pieza, la cita se puede cubrir con el ya firmado («Misma pieza»).
- **Cuidados y reseña**: en una cita de hoy o pasada, **Enviar cuidados por
  WhatsApp** abre el mensaje con los cuidados ya escrito (los textos están en
  `src/lib/cuidados.ts`). Entre 7 y 21 días después, la agenda muestra a quién
  preguntar por la curación; si `ESTUDIO.resenas` tiene el enlace de reseñas de
  Google, el mensaje lo incluye.
- **Galería**: desde la ficha, cada foto del trabajo terminado se puede publicar
  en la web del tatuador (y quitar). Solo si el cliente dio permiso de fotos al
  firmar el consentimiento; lo comprueba la base de datos.
- **Resumen diario por Telegram** a las 8:00 (Madrid): las citas de hoy, lo que
  falta cobrar, los consentimientos sin firmar y quién de mañana no ha firmado.
- **Mostrador** (cuenta de recepción): elige la agenda de cada tatuador y
  gestiona por él citas, solicitudes, clientes, consentimientos (también verlos e
  imprimirlos), cobros de cada cita, horario y días cerrados. No ve la pestaña de
  Facturación ni publica en la galería ni toca los avisos de Telegram. Para dar
  de alta una cuenta de mostrador: crea el usuario en Supabase y
  `insert into public.recepcion (user_id) values ('<id del usuario>');`.
- Calendario con las dos agendas para coordinarse. **Cada tatuador sólo ve lo
  suyo**: de su compañero ve las horas ocupadas, sin clientes, notas ni dinero
  (lo impide la base de datos, no sólo la pantalla).
- Una reserva no se puede solapar con otra del mismo tatuador; lo impide la
  base de datos.
- `/panel/qr/`: cartel para imprimir con un QR grande del estudio y uno por tatuador.

## App en el móvil y la tablet

El panel se instala como app (PWA) sin tiendas: en iPhone o iPad, desde Safari,
**Compartir → Añadir a pantalla de inicio**; en Android, el botón «Instalar la
app» del panel. Se abre directamente en `/panel/`, a pantalla completa, con el
icono del estudio, y se actualiza sola con cada despliegue. La primera vez hay
que entrar con la cuenta dentro de la app (iOS no comparte la sesión con Safari).
Manifiesto en `src/app/manifest.ts`, iconos en `public/iconos/`.

## Cómo está montado

- **Next.js 16** como **web estática** (`output: 'export'`, carpeta `out/`) +
  Tailwind 4. Se sirve desde Cloudflare Pages sin servidor propio.
- **Supabase**: Postgres y Auth. Las reglas de quién ve qué viven en la base de
  datos (RLS), así que no dependen de la web: aunque alguien manipule el
  navegador, el público no puede leer reservas ni solicitudes.
- Datos del estudio (nombre, dirección, teléfono, tatuadores) en
  `src/lib/estudio.ts`; colores en `src/app/globals.css`.

## Seguridad y cumplimiento

- **Permisos en la base de datos** (RLS, permisos por columna y de funciones):
  se prueban en `supabase/tests/01_pruebas.sql`. Ojo: Supabase da permiso de
  ejecución a `anon` en cada función nueva de `public`; `0014_seguridad.sql` lo
  retira de las existentes y de las futuras. Si añades una función que deba ser
  pública, concédela a mano.
- **Acceso al panel**: registro cerrado (solo cuentas creadas a mano) y
  contraseñas de al menos 10 caracteres con minúsculas, mayúsculas y números,
  exigido por Supabase (Authentication → Policies) y por la pantalla de cambio.
- **Límite contra spam**: una solicitud por contacto cada 10 minutos y 30 por
  tatuador a la hora.
- **Enlaces de consentimiento**: caducan a los 30 días sin firmar.
- **Cabeceras HTTP** (`public/_headers`): CSP, no se puede incrustar la web,
  sin referrer en el panel y el consentimiento. Si cambias de proyecto de
  Supabase, cambia su dirección en la CSP.
- **Legal**: política de privacidad (`/privacidad/`) y aviso legal
  (`/aviso-legal/`). Rellena `titular` y `nif` en `src/lib/estudio.ts` antes de
  dar la web por terminada. El consentimiento pide consentimiento explícito para
  los datos de salud (versión 2).
- **SEO**: `robots.txt`, `sitemap.xml`, vista previa al compartir (`public/og.jpg`)
  y ficha de negocio local (schema.org) en la portada.

## Puesta en marcha

### 1. Supabase

1. Crea un proyecto nuevo en [supabase.com](https://supabase.com) (vale el plan
   gratuito; elige región de Europa).
2. En **SQL Editor** ejecuta, en este orden:
   - `supabase/migrations/0001_agenda.sql`
   - `supabase/migrations/0002_pagos.sql`
   - `supabase/migrations/0003_cada_uno_lo_suyo.sql`
   - `supabase/migrations/0004_administracion.sql`
   - `supabase/migrations/0005_horarios.sql`
   - `supabase/migrations/0006_avisos_telegram.sql`
   - `supabase/migrations/0007_fotos_y_privacidad.sql`
   - `supabase/migrations/0008_pagos_con_fecha.sql`
   - `supabase/migrations/0009_clientes_y_consentimientos.sql`
   - `supabase/migrations/0010_cuidados_y_galeria.sql`
   - `supabase/migrations/0011_resumen_diario.sql` (usa `pg_cron`)
   - `supabase/migrations/0012_consentimiento_reutilizable.sql`
   - `supabase/migrations/0013_recepcion.sql`
   - `supabase/migrations/0014_seguridad.sql` (permisos de funciones, columnas y límites; ver «Seguridad»)
   - `supabase/seed.sql` (da de alta a Sergio y Josan)
3. En **Authentication → Sign In / Providers**, desactiva **Allow new users to
   sign up**. Las cuentas las creas tú: así nadie más puede registrarse.
4. En **Authentication → Users → Add user**, crea una cuenta para cada uno
   (correo y contraseña, marcando *Auto Confirm User*).
5. Vincula cada cuenta con su agenda. En el SQL Editor:

   ```sql
   update public.tatuadores
   set user_id = (select id from auth.users where email = 'correo-de-sergio@...')
   where slug = 'sergio';

   update public.tatuadores
   set user_id = (select id from auth.users where email = 'correo-de-josan@...')
   where slug = 'josan';
   ```

   (Lo mismo está en `supabase/vincular_tatuador.sql` para usarlo con `psql`.)

### 2. Cloudflare Pages

1. **Workers & Pages → Create → Pages → Connect to Git** y elige este repositorio.
2. Configuración de build:
   - **Root directory**: `agenda-tatuajes`
   - **Build command**: `npm run build`
   - **Build output directory**: `out`
3. **Environment variables** (Production):
   - `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_ANON_KEY`: en Supabase,
     *Project Settings → API*.
   - `NEXT_PUBLIC_SITE_URL`: la dirección final de la web (p. ej.
     `https://origin-tattoo.pages.dev` o tu dominio). Es la que llevan los QR.
   - `NODE_VERSION`: `22`
4. Despliega. Si después le pones un dominio propio, cambia
   `NEXT_PUBLIC_SITE_URL`, vuelve a desplegar y **reimprime el cartel QR**.

### 3. Imprimir el QR

Entra en `/panel/qr/` y pulsa **Imprimir cartel** (sale en blanco y negro con el
logo en negro).

## En local

```bash
cp .env.example .env.local   # y rellénalo
npm install
npm run dev
```

## Pruebas

Los permisos y las reglas se prueban en SQL, que es donde viven:

```bash
psql "$DATABASE_URL" -f supabase/tests/01_pruebas.sql
```

Comprueba que no se solapan reservas, que un tatuador no puede leer, tocar ni
ver los clientes o el dinero del otro (sólo sus horas ocupadas), ni sus
solicitudes, que el público sólo ve horas ocupadas (ni clientes,
ni notas, ni solicitudes, ni pagos), que aceptar una solicitud crea la reserva
una sola vez con su precio y señal, y que no se aceptan importes negativos. Las líneas `ERROR` que salen son los intentos que tienen que fallar. Contra
un Postgres local sin Supabase, ejecuta antes
`supabase/tests/00_shim_postgres_local.sql`. Usa una base de pruebas, no la real.

## Pendiente

- **Avisos**: ahora el tatuador ve las solicitudes al abrir el panel. Se puede
  añadir un aviso por correo o Telegram cuando llega una nueva.
- **Límite de solicitudes**: hay una trampa para bots, pero nada impide que
  alguien envíe muchas a mano. Si pasa, se añade un límite por día.
