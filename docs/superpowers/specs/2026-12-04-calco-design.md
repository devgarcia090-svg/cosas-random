# Calco — diseño

Versión comercial y genérica de la agenda de Origin Tattoo Studio (`agenda-tatuajes/`):
una sola app para muchos estudios de tatuaje, vendida por suscripción por tatuador.

## Intención

Convertir lo que ya funciona en Origin en un producto que se pueda vender a otros estudios
sin montar una copia para cada uno. Cada estudio debe sentir que la web de citas es **suya**
(su logo, sus colores, su nombre), y el dueño de Calco debe poder dar de alta, cobrar y
desactivar estudios desde un panel propio sin tocar código.

## Objetivos

- Una sola base de datos, un solo despliegue y un solo código para todos los estudios.
- Todo lo que hace hoy Origin, disponible en Calco: web de citas y solicitudes, panel
  (agenda, clientes, fichas, consentimientos, pagos y facturación, señal por Bizum, tarjetas
  regalo, galería, cuidados y reseñas, horario y cierres, recepción/mostrador, avisos en la
  app, Telegram, resumen diario, cartel QR, instalar como app).
- Cada estudio puede **apagar** módulos que no use (al menos: tarjetas regalo, señal por
  Bizum, galería, consentimientos, cuidados/reseñas, Telegram).
- Web del cliente final con la marca del estudio, en `<estudio>.calco.app`.
- Panel de Calco (superadministrador) para dar de alta estudios, tatuadores y cuentas,
  activar/desactivar estudios y ver cuántos tatuadores activos tiene cada uno (para cobrar).
- Web de venta de Calco en `calco.app`: qué hace, capturas, precio y contacto por WhatsApp.

## No objetivos (por ahora)

- Registro y pago automáticos (pasarela, pruebas gratis, facturas automáticas). El alta y el
  cobro son **a mano**: transferencia o Bizum de empresa, factura aparte.
- Dominio propio por estudio (`citas.suestudio.com`). Más adelante.
- Pasar Origin a Calco. Origin sigue en `agenda-tatuajes/` con su base de datos; se migrará
  cuando Calco esté probado (proyecto aparte).
- SMS, app nativa en tiendas, varios idiomas.

## Antiobjetivos (sería un fracaso aunque funcione)

- Que un estudio pueda ver, aunque sea por error, datos de otro (citas, clientes,
  consentimientos con datos de salud, fotos, pagos). Es el requisito número uno.
- Que la web del cliente parezca de Calco y no del estudio.
- Que cada mejora haya que aplicarla N veces.
- Que los costes fijos crezcan con el número de estudios.

## Restricciones

- Mismo stack que Origin: Next.js 16 con `output: 'export'`, React 19, Tailwind 4, Supabase
  (Postgres con RLS, Storage, Edge Functions, pg_cron, pg_net), Cloudflare Pages.
- Presupuesto fijo objetivo: unos 30 €/mes (Supabase Pro ~25 $, Cloudflare Workers de pago
  5 $, dominio ~15-20 €/año). Por tatuador el coste variable es < 0,50 €/mes.
- Mobile first; tema y textos en español de España.
- Código nuevo en `calco/` dentro de este repo, partiendo de una copia de `agenda-tatuajes/`.
  Proyecto de Supabase y proyecto de Cloudflare **nuevos**, separados de los de Origin.
- RGPD: Calco es encargado del tratamiento de cada estudio (consentimientos = datos de salud).
  Hace falta un contrato de encargo por estudio y textos legales con los datos de cada uno.

## Precio (decidido)

19 €/mes el primer tatuador y 10 €/mes cada tatuador más, sin IVA. Se cobra por tatuador
activo; el panel de Calco muestra el recuento y el importe del mes de cada estudio.

## Enfoques considerados

1. **Web estática + Worker que identifica el estudio por subdominio (elegido).** Se mantiene
   el export estático. Un Worker de Cloudflare en `*.calco.app` sirve los archivos de Pages,
   identifica el estudio por el subdominio, reescribe `<title>`, descripción, iconos y
   etiquetas Open Graph con los del estudio (HTMLRewriter) y responde 404 o «estudio no
   disponible» si no existe o está desactivado. Colores y textos se cargan al abrir.
   Datos aislados por `estudio_id` y RLS. A favor: casi todo el código probado se reutiliza;
   barato (cabe en el plan de 5 $). En contra: menos SEO por estudio (poco relevante: los
   clientes llegan desde Instagram, WhatsApp o el QR).
2. **Render en el servidor en cada visita (OpenNext en Workers).** Mejor SEO, pero hay que
   reescribir cómo se sirve la app, más consumo y más riesgo. Descartado por coste y tiempo.
3. **Una base de datos por estudio.** ~10 $/mes de cómputo por estudio y cada cambio N veces.
   Descartado (contradice los antiobjetivos).

## Cómo se construye (lo decidido)

### Datos y aislamiento

- Tabla `estudios`: id, subdominio (único, minúsculas), nombre, nombre corto, logo, colores
  (principal, secundario, fondo claro/oscuro), dirección, ciudad, comunidad autónoma, teléfono,
  Instagram, mapa, titular, NIF, enlace de reseñas, módulos activos, activo (sí/no), fecha de
  alta, notas internas de cobro.
- Todas las tablas de datos de un estudio llevan `estudio_id not null` con clave foránea e índice. Las políticas RLS pasan
  de «es mi tatuador / soy admin / soy recepción» a «…**y del mismo estudio**».
- Tablas **globales** (sin `estudio_id`): `estudios`, superadministradores, `avisos_config`
  (un solo bot de Telegram para todos) y `push_config` (una sola clave VAPID y una sola
  función de envío). La tabla `estudio` de Origin desaparece (la sustituye `estudios`).
  *(Decisión del constructor.)*
- Roles por estudio (tabla de miembros `user_id → estudio_id, rol, tatuador_id`; un usuario
  pertenece a un solo estudio):
  - **Tatuador**: como en Origin, ve y gestiona solo lo suyo.
  - **Recepción (mostrador)**: como en Origin, gestiona las agendas de todos los tatuadores
    del estudio.
  - **Responsable del estudio** *(decidido por el usuario)*: ve agenda, clientes,
    consentimientos y facturación de todos los tatuadores de su estudio; cambia logo,
    colores, textos, módulos y datos legales; crea y quita cuentas de recepción. **No** da
    de alta ni de baja tatuadores: eso lo hace el superadministrador, porque cambia la cuota.
- Rol global **superadministrador de Calco** (tabla aparte): crea estudios, tatuadores y
  cuentas, ve el listado de estudios y la cuota. **No** lee datos de clientes de ningún
  estudio *(decidido por el usuario)*, salvo con **permiso de soporte**: el responsable del
  estudio lo activa en Ajustes durante 48 h (lo puede retirar antes); mientras dure, el
  superadministrador puede entrar a ver el panel de ese estudio. Cada entrada queda
  registrada (quién, qué estudio, cuándo) y el estudio ve ese registro. Las pruebas de
  aislamiento cubren al superadministrador sin permiso, con permiso y con permiso caducado.
- Funciones públicas (anon) para la web del cliente reciben el subdominio o el `estudio_id`
  y solo devuelven datos de ese estudio activo. Un estudio desactivado no acepta solicitudes,
  firmas ni avisos de señal.
- Storage: rutas con prefijo `<estudio_id>/…` y políticas que comprueban el estudio.
- Configuración del estudio que hoy está en `src/lib/estudio.ts` (nombre, dirección,
  normativa, textos legales, tatuadores, artistas y trabajos destacados) pasa a la base de
  datos y se edita desde el panel del estudio.
- Pruebas SQL (como `supabase/tests/01_pruebas.sql`) que demuestren el aislamiento: usuario
  del estudio A no puede leer ni escribir nada del B en ninguna tabla ni en Storage, y anon no
  puede listar estudios ni datos.

### Web y marca

- Worker en `*.calco.app/*` delante de Pages: resuelve el subdominio → estudio (con caché
  corta), inyecta metadatos del estudio, sirve `manifest` e iconos del estudio (app
  instalable con su logo y nombre) y devuelve página de «no disponible» si está inactivo.
- `calco.app` (sin subdominio) sirve la web de venta y el panel de Calco (`/admin`).
- Las rutas de tatuador (`/sergio`) pasan de generarse en el build a resolverse en el
  cliente (una página contenedora + regla de reescritura).
- Tema: los colores del estudio se aplican como variables CSS sobre los tokens actuales
  (`--color-noche`, `--color-lavanda`, `--color-rosa`, `--color-naranja`…), con fondo oscuro
  o claro y comprobación de contraste para que el texto siempre se lea.
- Pie discreto «Hecho con Calco» con enlace a `calco.app`.
- Las piezas con la marca de Origin (vídeos, carteles, tarjeta regalo impresa y foto, cartel
  QR, correo y avisos) usan el nombre, logo y colores del estudio.

### Textos legales y sanitarios *(decidido por el usuario)*

- Calco trae un **modelo de consentimiento por comunidad autónoma** (tabla global de
  plantillas con la norma sanitaria que se cita) como punto de partida. Para empezar basta
  con un modelo genérico más las comunidades de los primeros clientes (Murcia ya existe).
- El estudio elige su comunidad, revisa el texto y lo puede editar. La app le avisa de que
  el texto final es responsabilidad suya. La política de privacidad y el aviso legal salen
  con el titular, NIF y datos del estudio.

### Estudio desactivado y fin de contrato *(decisión del constructor)*

- Desactivado: la web del cliente muestra «no disponible», no se aceptan solicitudes, firmas
  ni señales, y el personal no entra al panel (ve un aviso para contactar con Calco).
- Los datos se guardan 90 días tras la baja. El superadministrador puede generar una
  **exportación** (CSV de citas, clientes y pagos, y los consentimientos firmados en PDF)
  para entregársela al estudio, y luego un **borrado completo en cascada** (base de datos y
  Storage), que pide confirmación escribiendo el subdominio.

### Panel de Calco (superadmin)

- Alta de estudio: datos, subdominio, logo, colores, tatuadores y cuentas (correo y
  contraseña inicial que el estudio cambia al entrar).
- Listado de estudios: activo/inactivo, tatuadores facturables del mes, importe del mes según
  el precio, notas de cobro, botón para desactivar/reactivar, exportar y borrar.
- **Tatuador facturable** *(decisión del constructor)*: el que ha estado de alta algún día del
  mes. Cada tatuador guarda fecha de alta y de baja (no se borra al darse de baja: su
  historial sigue en el estudio), así el recuento de cualquier mes pasado se puede rehacer.

### Servicios

- Avisos push y Telegram: los mismos, con el nombre del estudio en los textos. Una sola
  Edge Function `avisar` para todos; las suscripciones llevan `estudio_id`.
- `resumen_diario` recorre todos los estudios activos.
- Correo de recuperación de contraseña con SMTP propio (p. ej. Resend, plan gratis).

## Para el constructor (decide tú, con sensatez)

- Nombres exactos de tablas, columnas y funciones; orden de las migraciones de `calco/`
  (puede empezar con una migración inicial consolidada en vez de las 15 de Origin).
- Cómo cachea el Worker la búsqueda de estudio y cuánto dura la caché.
- Diseño visual de la web de venta y del panel de Calco (con el skill `impeccable`).
- Cómo se generan los iconos de la app a partir del logo subido.
- Datos de ejemplo (un estudio de demostración para enseñar en ventas).

## Decisiones tomadas por el constructor (revisables)

- Tablas globales: un solo bot de Telegram y una sola clave de avisos push para todos.
- Tatuador facturable = de alta algún día del mes; alta y baja con fecha.
- Baja de estudio: acceso cerrado, datos 90 días, exportación y borrado completo.
- Permiso de soporte de 48 h, registrado y visible para el estudio.
