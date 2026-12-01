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
- **Pagos** de cada reserva: precio del tatuaje y lo que el cliente ya ha
  entregado. El panel hace la resta y muestra lo que falta por cobrar («Sin
  señal», «Falta por cobrar: 150 €» o «Pagado entero»). Con **Apuntar pago** se
  actualiza cuando el cliente da más dinero.
- **Editar** cualquier dato de una reserva: día, horas, cliente, contacto, nota,
  precio y lo entregado.
- **Facturación** por mes: estimado (suma de los precios de las reservas del
  mes), cobrado (señales y pagos entregados), lo que falta por cobrar y la lista
  de reservas con lo pendiente de cada una.
- Calendario con las dos agendas para coordinarse. **Cada tatuador sólo ve lo
  suyo**: de su compañero ve las horas ocupadas, sin clientes, notas ni dinero
  (lo impide la base de datos, no sólo la pantalla).
- Una reserva no se puede solapar con otra del mismo tatuador; lo impide la
  base de datos.
- `/panel/qr/`: cartel para imprimir con un QR grande del estudio y uno por tatuador.

## Cómo está montado

- **Next.js 16** como **web estática** (`output: 'export'`, carpeta `out/`) +
  Tailwind 4. Se sirve desde Cloudflare Pages sin servidor propio.
- **Supabase**: Postgres y Auth. Las reglas de quién ve qué viven en la base de
  datos (RLS), así que no dependen de la web: aunque alguien manipule el
  navegador, el público no puede leer reservas ni solicitudes.
- Datos del estudio (nombre, dirección, teléfono, tatuadores) en
  `src/lib/estudio.ts`; colores en `src/app/globals.css`.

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
