# Calco

Agenda de citas para estudios de tatuaje, para muchos estudios a la vez: cada uno
tiene su web en `<subdominio>.calco.app` con sus tatuadores, su panel y sus datos,
y la base de datos impide que un estudio vea o toque nada de otro. Sale de la
agenda de Origin Tattoo Studio (`agenda-tatuajes/`), que se describe abajo.

**Hecho (plan 1, núcleo multiestudio):** tabla `estudios` y `miembros` con roles
(responsable, tatuador, recepción), reglas por estudio en todas las tablas
(0016–0020), la web y el panel leen el estudio del subdominio, ajustes y módulos
del estudio para su responsable, y el Worker de subdominios.

**Hecho (plan 3, textos legales y pulido; 0028–0029):**

- **Texto del consentimiento por comunidad:** plantillas globales (`plantillas_consentimiento`:
  genérica y Región de Murcia; añadir una comunidad es insertar una fila con su norma).
  La responsable puede dejar su propio texto en Ajustes (solo las declaraciones; las
  preguntas de salud y el consentimiento RGPD no se editan) con el aviso de que el
  texto final es responsabilidad del estudio. Al firmar, el consentimiento guarda el
  texto firmado: cambiarlo después no toca lo ya firmado.
- Enlaces del estudio (mapa, reseñas, logo) solo `https://`; el título de la pestaña
  es el del estudio; la tarjeta regalo aguanta teléfono o Instagram vacíos; la ficha
  del cliente oculta los consentimientos con ese módulo apagado; la cabecera del
  tatuador aguanta muchos compañeros en móvil.

**Hecho (plan 2, panel de Calco, cuota y soporte; 0021–0027):**

- **Panel de Calco** en `calco.app/admin/`, solo para la superadministración (tabla
  `superadmins`; nunca en el subdominio de un estudio): lista de estudios con su
  cuota del mes, notas y avisos por Telegram de la plataforma.
- **Cuota:** 19 € el primer tatuador + 10 € cada uno más, contando los tatuadores
  de alta algún día del mes (`cuota_mes()`, `tatuadores_facturables()`).
- **Alta de estudios:** datos, tatuadores y cuentas. Un estudio nuevo nace
  inactivo y el alta lo activa al final. Un tatuador de baja (fecha, puede ser
  futura) deja de salir en la web y su cuenta ya no entra en su agenda; la cuenta
  se quita aparte con «Quitar».
- **Permiso de soporte de 48 h:** lo da (y lo retira) la responsable en
  «Ajustes». Con él, la superadministración entra en el panel del estudio en
  **solo lectura**, y solo tras dejar su entrada en un registro que la responsable
  ve. Si caduca o se retira, la siguiente consulta ya no devuelve nada. En
  soporte no se ven los consentimientos sin firmar ni las señales sin avisar
  (con su enlace se podría firmar o avisar).
- **Exportar y borrar un estudio** (`/admin/exportar/?e=<id>`), solo desactivado:
  tres CSV (citas, clientes, pagos), los consentimientos firmados para imprimir o
  guardar en PDF, y el borrado de datos, fotos y cuentas tras escribir su
  subdominio. Cada exportación queda apuntada en el registro de soporte del
  estudio. No incluye fotos ni tarjetas regalo.
- **Lo que la superadministración puede hacer sin permiso de soporte:** crear
  estudios, tatuadores y cuentas (también en un estudio activo; la cuenta sale en
  «Cuentas del estudio»), dar de baja tatuadores, desactivar, exportar y borrar
  estudios. No escribe a mano en tablas de un estudio: todo va por funciones.
- **Edge Function `cuentas`:** crea y quita cuentas de acceso (ver «Cuentas de
  acceso»).

**Falta:**

- **Plan 3. Marca y textos legales:** logo y colores del estudio, consentimiento
  por comunidad autónoma, piezas con su marca (cartel QR, tarjeta regalo, avisos)
  y pie «Hecho con Calco».
- **Plan 4. Web de venta y puesta en marcha:** web de `calco.app` y la
  infraestructura real (Supabase, Pages, Worker, dominio, correo, VAPID, Telegram
  y estudio de demostración). Necesita cuentas y compras.

### Probarlo en local

Todo sin servicios reales, desde `calco/`:

- **Web**: en `localhost` no hay subdominio; el estudio sale de `?estudio=demo` (o
  de `NEXT_PUBLIC_ESTUDIO_LOCAL`).
- **Base de datos**: `bash supabase/tests/correr.sh` aplica las migraciones en un
  Postgres 16 local y pasa `supabase/tests/01_pruebas.sql` (permisos) y
  `02_multiestudio.sql` (aislamiento entre estudios). Sale con 1 si hay algún FALLO.
- **Recorrido e2e**: con la web construida contra el mock
  (`NEXT_PUBLIC_SUPABASE_URL=http://localhost:4321 NEXT_PUBLIC_SUPABASE_ANON_KEY=dummy NEXT_PUBLIC_VAPID_KEY=BAbc npm run build`),
  `node pruebas/mock.js out &` (Supabase de mentira con los estudios «demo» y
  «otro», que sirve también `out/` en el 4321) y `node pruebas/e2e.js`.
- **Panel de Calco**: `/admin/` con `super@test` (cualquier contraseña) contra el
  mock; `resp@test` es la responsable de demo (da el permiso de soporte) y
  `ana@test` una tatuadora.
- **Lógica sin red**: `npm run test:unidad` (reglas del Worker, lógica de la
  función `cuentas` y CSV).
- **Worker**: `npm run test:worker` (reglas) y `wrangler dev` con el mock (ver
  «Worker de subdominios»).
- `npx tsc --noEmit` y `npx eslint src worker`.

**Sin probar en local:** `supabase/functions/cuentas/index.ts` (la parte que
habla con Supabase y el CORS) necesita Deno y un Supabase de verdad; aquí solo se
prueba su lógica (`logica.ts`) con `npm run test:unidad`.

## Agenda de Origin Tattoo Studio (origen)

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
  `insert into public.miembros (user_id, estudio_id, rol) values ('<id del usuario>', '<id del estudio>', 'recepcion');`.
- **Señal por Bizum**: cada tatuador pone su número en Ajustes. Desde la cita,
  **Pedir señal por Bizum** prepara un enlace (`/senal/`) con el número, el
  importe y el concepto, que se manda por WhatsApp. El cliente pulsa **Ya he
  hecho el Bizum**, al estudio le llega el aviso y, al verlo en su banco, lo
  confirma con un toque (se apunta como pago por Bizum). Bizum no deja
  comprobarlo solo: eso exigiría un TPV del banco.
- **Tarjetas regalo** (pestaña Clientes): se venden en el mostrador, se
  imprimen (A6 con línea de corte) o se mandan con su código, y valen con
  cualquier tatuador hasta que caducan (un año por defecto). Se canjean al
  cobrar una cita eligiendo «Tarjeta regalo» y escribiendo el código; la base de
  datos descuenta el saldo y cuenta como ingreso de quien la canjea.
- **Avisos en la app** (Ajustes → Avisos en este dispositivo): solicitud nueva,
  consentimiento firmado, señal por Bizum y resumen del día, en el móvil o la
  tablet con la app instalada. Conviven con los de Telegram.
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

### Avisos en la app

En iPhone y iPad llegan con la app instalada (iOS 16.4 o posterior). Los manda
la función de Supabase `supabase/functions/avisar` cuando la base de datos se lo
pide (`enviar_push`). Para ponerlos en marcha, una vez por estudio:

```bash
npx web-push generate-vapid-keys          # una clave pública y una privada
npx supabase login && npx supabase link --project-ref <ref del proyecto>
npx supabase secrets set AVISO_SECRETO=<una clave larga inventada> \
  VAPID_PUBLICA=<pública> VAPID_PRIVADA=<privada> VAPID_CONTACTO=<web del estudio>
npx supabase functions deploy avisar --no-verify-jwt
```

Y en el SQL Editor (la misma `AVISO_SECRETO`; nadie puede leerla desde la web):

```sql
insert into public.push_config (url, secreto)
values ('https://<ref del proyecto>.supabase.co/functions/v1/avisar', '<AVISO_SECRETO>');
```

La clave pública va también en Cloudflare como `NEXT_PUBLIC_VAPID_KEY`.

### Cuentas de acceso

Las crea y las quita la función de Supabase `supabase/functions/cuentas` (el panel
de Calco y, para las cuentas de recepción, el responsable del estudio). Usa
`SUPABASE_URL`, `SUPABASE_ANON_KEY` y `SUPABASE_SERVICE_ROLE_KEY`, que pone
Supabase: no hay secretos que configurar. Se despliega una vez (y tras cada cambio):

```bash
npx supabase functions deploy cuentas
```

Su lógica se prueba sin red con `npm run test:unidad`.
Solo admite peticiones (CORS) desde `https://calco.app` y `https://*.calco.app`:
para probarla en local con `supabase functions serve` desde otro origen hay que
añadirlo en `cors()` de `index.ts`.

Al crear una cuenta, si el correo ya existe responde 409 «Ese correo ya tiene
cuenta en Calco». Eso deja saber si un correo tiene cuenta, pero solo a la
superadministración y a la responsable de un estudio con sesión: se decidió así
en el plan 2 para que el mensaje sea claro.

### Primer superadmin

Crea su cuenta en **Authentication → Users → Add user** y, en el SQL Editor:

```sql
insert into public.superadmins (user_id) select id from auth.users where email = 'tu-correo@...';
```

Desde entonces entra en `calco.app/admin/`. El superadmin no se da de alta como
miembro de un estudio (0024 le quita ese permiso; en 0017 aún se lee «Escribe:
superadmin», pero desde 0024 solo puede quitar miembros): las altas van por la
función `cuentas`.

## Otro estudio

Cada estudio es una fila de la tabla `estudios` con su subdominio
(`<subdominio>.calco.app`) y sus tatuadores; la web lo carga de la base de
datos. Su responsable cambia los datos, los textos legales y los módulos desde
«Ajustes» en el panel.

## Cómo está montado

- **Next.js 16** como **web estática** (`output: 'export'`, carpeta `out/`) +
  Tailwind 4. Se sirve desde Cloudflare Pages sin servidor propio.
- **Supabase**: Postgres y Auth. Las reglas de quién ve qué viven en la base de
  datos (RLS), así que no dependen de la web: aunque alguien manipule el
  navegador, el público no puede leer reservas ni solicitudes.
- Datos del estudio (nombre, dirección, teléfono, tatuadores) en la base de
  datos (`estudios`, `estudio_publico`); colores en `src/app/globals.css`.
- **Función de Supabase** `avisar` (Deno) solo para enviar los avisos en la app.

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
- **Enlaces de señal**: solo enseñan el Bizum del tatuador, el importe y el
  concepto, y el aviso «ya la he enviado» se manda una sola vez.
- **Cabeceras HTTP** (`public/_headers`): CSP, no se puede incrustar la web,
  sin referrer en el panel, el consentimiento y la señal. La dirección de Supabase
  de la CSP la pone el build (`scripts/cabeceras.mjs`) con `NEXT_PUBLIC_SUPABASE_URL`.
- **Legal**: política de privacidad (`/privacidad/`) y aviso legal
  (`/aviso-legal/`). La responsable rellena `titular` y `nif` en «Ajustes» antes de
  dar la web por terminada. El consentimiento pide consentimiento explícito para
  los datos de salud (versión 2).
- **SEO**: `robots.txt`, vista previa al compartir (`public/og.jpg`)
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
   - `supabase/migrations/0015_bizum_regalos_avisos.sql` (datos del estudio, avisos en la app, señal por Bizum y tarjetas regalo)
   - `supabase/migrations/0016_estudios.sql` (estudios, miembros y roles)
   - `supabase/migrations/0017_reglas_por_estudio.sql` (cada tabla, solo lo de su estudio)
   - `supabase/migrations/0018_publico_por_estudio.sql` (lo público y los avisos, por estudio)
   - `supabase/migrations/0019_token_con_estudio.sql` (los enlaces dicen de qué estudio son)
   - `supabase/migrations/0020_publico_por_funciones.sql` (el público no lee tablas, solo funciones por estudio)
   - `supabase/migrations/0021_tatuador_de_baja.sql` (tatuador de baja; al quitar una cuenta se van sus avisos)
   - `supabase/migrations/0022_cuota_y_superadmin.sql` (cuota del mes y funciones del panel de Calco)
   - `supabase/migrations/0023_alta_de_estudios.sql` (alta de estudios, tatuadores y cuentas)
   - `supabase/migrations/0024_permiso_de_soporte.sql` (permiso de soporte de 48 h con registro)
   - `supabase/migrations/0025_baja_de_estudio.sql` (exportar y borrar un estudio)
   - `supabase/migrations/0026_cuentas_con_tatuador_id.sql`
   - `supabase/migrations/0027_arreglos_revision_plan2.sql` (soporte sin enlaces vivos, exportación apuntada)
   - `supabase/migrations/0028_texto_consentimiento.sql` (plantillas y texto propio del consentimiento)
   - `supabase/migrations/0029_enlaces_https.sql`
   - `supabase/seed.sql` (estudios de prueba: «demo» con Ana y Leo, y «otro» con Rita)
3. En **Authentication → Sign In / Providers**, desactiva **Allow new users to
   sign up**. Las cuentas las creas tú: así nadie más puede registrarse.
4. En **Authentication → Users → Add user**, crea una cuenta para cada uno
   (correo y contraseña, marcando *Auto Confirm User*).
5. Vincula cada cuenta con su agenda. En el SQL Editor:

   ```sql
   insert into public.miembros (user_id, estudio_id, rol, tatuador_id)
   select u.id, t.estudio_id, 'tatuador', t.id
   from auth.users u, public.tatuadores t
   where u.email = 'correo-de-sergio@...' and t.id = '<id del tatuador>';
   ```

   (Lo mismo está en `supabase/vincular_tatuador.sql` para usarlo con `psql`.)

### 2. Cloudflare Pages

1. **Workers & Pages → Create → Pages → Connect to Git** y elige este repositorio.
2. Configuración de build:
   - **Root directory**: `calco`
   - **Build command**: `npm run build`
   - **Build output directory**: `out`
3. **Environment variables** (Production):
   - `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_ANON_KEY`: en Supabase,
     *Project Settings → API*.
   - `NEXT_PUBLIC_VAPID_KEY`: la clave pública de los avisos en la app (ver «Avisos en la app»).
   - `NODE_VERSION`: `22`
4. Despliega. Es un solo build para todos los estudios.

### Worker de subdominios

Cada `<subdominio>.calco.app` pasa por un Worker (`worker/`) con la ruta
`*.calco.app/*`: busca el estudio (`estudio_publico`, guardado 60 s), sirve la
web de Pages, pone en el HTML el título, la descripción y la imagen del estudio
o del tatuador (vistas previas de WhatsApp e Instagram), sirve
`/<slug>/` con la página `/tatuador/` (`/<slug>` sin barra redirige con 308 a
`/<slug>/`; un slug que no es del estudio da 404) y `/manifest.webmanifest` con el
nombre y el color del estudio (el mismo color va en `theme-color`, y el logo, si
lo hay, en el icono de iPhone). A Pages no le pasa las cookies ni `Authorization`. Un estudio que no existe o
está de baja da 404 «Este estudio no está disponible». `www.` y `calco.app`
pasan sin tocar.

1. En Cloudflare, la zona `calco.app` con un registro DNS `*` con proxy (nube
   naranja; vale `AAAA 100::`).
2. En `worker/wrangler.toml`, `PAGES` es la dirección de la web en Pages
   (`https://<proyecto>.pages.dev`).
3. Desde `calco/`:

   ```bash
   npx wrangler login
   npx wrangler secret put SUPABASE_URL --config worker/wrangler.toml       # https://<ref>.supabase.co
   npx wrangler secret put SUPABASE_ANON_KEY --config worker/wrangler.toml  # la clave anónima
   npx wrangler deploy --config worker/wrangler.toml
   ```

Pruebas de las reglas: `npm run test:worker`. En local:
`npx wrangler dev --config worker/wrangler.toml --local-upstream demo.calco.app --var PAGES:http://localhost:4400 --var SUPABASE_URL:http://localhost:4321 --var SUPABASE_ANON_KEY:x`
con el mock (`node pruebas/mock.js out`) y `out/` servida en el 4400 (p. ej.
`cd out && python3 -m http.server 4400`).

### 3. Imprimir el QR

Entra en `<subdominio>.calco.app/panel/qr/` y pulsa **Imprimir cartel** (sale en
blanco y negro con el logo en negro). Los QR llevan a la dirección desde la que
abres el panel, la de tu estudio.

## En local

```bash
cp .env.example .env.local   # y rellénalo
npm install
npm run dev
```

## Pruebas

Las de Calco (base de datos, recorrido e2e con el mock, Worker, tipos y lint) se
cuentan en «Probarlo en local», al principio. Usa siempre una base de pruebas,
no la real.

## Pendiente

Los planes 3 y 4 del diseño (`docs/superpowers/specs/2026-12-04-calco-design.md`;
sus planes irán en `docs/superpowers/plans/`), resumidos al principio en «Falta»:
marca y textos legales; web de venta y puesta en marcha (con el despliegue real de
la función `cuentas` y el primer superadmin).
