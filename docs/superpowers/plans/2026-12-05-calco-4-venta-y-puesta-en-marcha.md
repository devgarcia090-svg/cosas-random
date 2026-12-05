# Calco 4 — Web de venta y puesta en marcha. Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. **Forma de trabajo barata** (ver `CLAUDE.md`, «Ahorro de tokens»): Sonnet, una revisión por tarea, cambios pequeños directos, Opus solo si se toca aislamiento, RLS o soporte.

**Goal:** Que Calco se pueda vender y poner en marcha: una web de venta en `calco.app` (qué hace, capturas, precio, contacto), los textos legales y el contrato de la propia Calco, los pendientes técnicos que dejaron los planes 1–3, y una guía paso a paso para el día que se contrate la infraestructura y se dé de alta el primer estudio.

**Decisión del usuario (2026-12-05):** **no se compra nada hasta que empiece a vender.** Por eso el plan va en dos partes:

- **Parte A — ahora, sin gastar ni crear cuentas.** Todo se construye y se prueba en local (`correr.sh`, mock, Playwright).
- **Parte B — al empezar a vender.** Es una lista de pasos con lo que hay que contratar y comprobar. No se ejecuta hasta que el usuario lo diga; aquí solo se deja preparada para que sea mecánica.

**Architecture:** La web de venta vive en el mismo export estático: cuando `EstudioProvider` ve el dominio raíz (`calco.app`, sin subdominio) enseña la web de venta en `/` y las páginas legales de Calco, en vez de «Este estudio no está disponible». `/admin/` ya está fuera del contexto de estudio y no cambia. El Worker ya deja pasar `calco.app` y `www.` sin tocar. Los pendientes técnicos son migraciones pequeñas (`0030+`) y retoques del Worker.

**Tech Stack:** el de los planes anteriores. Sin dependencias nuevas de ejecución.

**Spec:** `docs/superpowers/specs/2026-12-04-calco-design.md` (Objetivos, Precio, RGPD, Restricciones). Planes anteriores: `…-calco-1-…`, `…-calco-2-…`; el 3 no tiene fichero de plan (se hizo directo, commit `caf7d3a`).

## Global Constraints

- Todo lo de Global Constraints de los planes 1 y 2 sigue valiendo. En especial: **nada contra servicios reales** en la Parte A, y `agenda-tatuajes/` (Origin) no se toca.
- **Sin cuentas ni compras en la Parte A.** Nada que requiera pagar, registrarse o dar datos personales a un servicio externo. Si una tarea lo necesita, pasa a la Parte B.
- Precio: 19 €/mes el primer tatuador y 10 €/mes cada uno más, **sin IVA**. Alta y cobro a mano (transferencia o Bizum de empresa, factura aparte). La web de venta no promete pasarela, prueba gratis ni facturas automáticas.
- Contacto de venta: **WhatsApp**. El número lo da el usuario; va en una variable `NEXT_PUBLIC_WHATSAPP` (con `.env.example`), nunca escrito en el código ni en el repo.
- **Textos legales y contrato: borradores.** Los redacto yo con los datos de Calco que dé el usuario (titular, NIF, domicilio, correo); el texto final lo revisa quien corresponda (asesor o abogado). La web no los presenta como asesoramiento jurídico. Mientras falten los datos del titular salen marcados «pendiente» y el build no los inventa.
- Las capturas de la web de venta salen del estudio de demostración (datos inventados). Nunca de Origin ni de datos reales.
- Mobile first; español de España; marca con las skills `impeccable`, `copywriting` y `brand` (sin tópicos de «solución integral»; sin afirmaciones que no se puedan sostener, p. ej. cifras de clientes que no existen).

## Parte A — Se hace ahora (sin comprar nada)

### Task 1: Web de venta en `calco.app`

**Files:** Modify `src/components/estudio-contexto.tsx`, `src/app/page.tsx`; Create `src/app/venta/*` (secciones), `public/venta/*` (capturas), `.env.example` (variable del WhatsApp). Modify `pruebas/e2e.js` y `pruebas/mock.js` si hace falta (abrir el dominio raíz).

- [ ] Estado `venta` en `EstudioProvider`: dominio raíz (sin subdominio) y no `/admin/` → renderiza la web de venta en `/` y deja pasar `/aviso-legal/` y `/privacidad/` de Calco (ver Task 2). Cualquier otra ruta en el dominio raíz sigue dando «no disponible».
- [ ] Contenido (con `copywriting`): qué hace (citas por solicitud, agenda, clientes y fichas, consentimientos, pagos y señal, tarjetas regalo, galería, avisos), cómo es (web con la marca del estudio en su subdominio, instalable en el móvil), precio con ejemplo (1 tatuador 19 €, 2 tatuadores 29 €, 3 tatuadores 39 €, sin IVA), cómo se empieza (escribir por WhatsApp), preguntas frecuentes (datos y RGPD, qué pasa si me doy de baja, quién ve mis datos —solo el estudio; Calco solo con tu permiso de 48 h y queda apuntado—).
- [ ] Diseño con `impeccable` (primera vez en el proyecto: `/impeccable init`) y `frontend-design`. Capturas reales del demo con Playwright (`foto()` ya las hace en `pruebas/e2e.js`), a 2×, optimizadas (webp).
- [ ] Botón de contacto = enlace `https://wa.me/<número>?text=…`. Sin la variable, el botón no sale y el build avisa por consola (no falla).
- [ ] SEO básico de una sola página: título, descripción, Open Graph propios de Calco (no los del estudio), `schema` `SoftwareApplication` sin `aggregateRating`. `robots`/`sitemap` del dominio raíz.
- [ ] **Verificar:** build, `tsc`, `eslint`; e2e: abrir `http://localhost:4321/` sin `?estudio=` y ver la web de venta, el precio y el botón de WhatsApp; `?estudio=demo` sigue igual; screenshot 390 px y 1280 px revisado a ojo (sin desbordes).

### Task 2: Textos legales y contrato de Calco (borradores)

**Files:** Create `src/app/aviso-legal/…` y `src/app/privacidad/…` variantes para el dominio raíz (o ramificar las existentes por `useEstudioSiHay()`), `docs/legal/contrato-encargo-tratamiento.md`, `docs/legal/condiciones-de-servicio.md`.

- [ ] Aviso legal y política de privacidad **de Calco** (cuando no hay estudio): titular, NIF, domicilio, correo y WhatsApp salen de variables públicas (`NEXT_PUBLIC_CALCO_TITULAR`, `…_NIF`, `…_DOMICILIO`, `…_CORREO`); si faltan, el texto dice «pendiente de completar» y la página no se indexa.
- [ ] **Contrato de encargo del tratamiento (art. 28 RGPD)** como borrador en `docs/legal/`: Calco encargada, estudio responsable; objeto, datos (incluye salud), duración, subencargados (Supabase, Cloudflare, el servicio de correo), medidas de seguridad (RLS, soporte de 48 h con registro, copias), devolución y borrado (exportación y borrado en 90 días), asistencia en derechos y brechas. Con huecos marcados `[[…]]` para los datos de cada estudio.
- [ ] **Condiciones de servicio** (borrador): precio por tatuador, facturación mensual a mano, baja, desactivación por impago, disponibilidad sin garantías de SLA.
- [ ] Enlazar desde el pie de la web de venta. Pie «Hecho con Calco» de los estudios ya existe.
- [ ] **Verificar:** build; los marcadores `[[…]]` no aparecen en la web pública (solo en `docs/legal/`); e2e abre las dos páginas en el dominio raíz. **Entregar al usuario la lista de datos que faltan** (titular, NIF, domicilio, correo, número de WhatsApp) en un mensaje, sin pedirlos por chat si son sensibles.

### Task 3: Pendientes técnicos del plan 1 (migraciones y Worker)

**Files:** Create `supabase/migrations/0030_rendimiento_politicas.sql` (+ pruebas en `supabase/tests/03_panel_calco.sql`); Modify `worker/reglas.ts`, `worker/index.ts`, `worker/reglas.test.ts`, `worker/wrangler.toml`, `supabase/functions/avisar/…` si toca `telegram_buscar`.

- [ ] **Políticas con `(select mi_estudio())`** en las tablas donde no cause recursión (`consentimientos` es la excepción conocida: su política de alta se lee a sí misma, 42P17). Medir con `explain` sobre un volumen sembrado (p. ej. 20 000 reservas) antes y después; si no hay mejora medible, no se cambia y se anota en el README. **Es RLS: revisar con Opus, una sola vez, solo esa migración.**
- [ ] **`telegram_buscar` sin límite:** paginar o acotar por estudio para que no recorra todos los estudios.
- [ ] **`www.<estudio>.calco.app`:** 404 limpio de «no disponible» en el Worker (hoy pasa sin tocar); test en `reglas.test.ts`.
- [ ] **Nombre real del proyecto de Pages en el Worker** (`PAGES` de `wrangler.toml`): dejar la variable documentada y fallar con un error claro si apunta a `calco.pages.dev` sin haberlo cambiado, en lugar de servir otra cosa.
- [ ] **Pendientes menores de los planes 2 y 3 que no necesitan servicios:** comentario desfasado de `0017:201`; ocultar botones de escritura en `/panel/qr/` y `/panel/regalo/` en modo soporte (`SoloLectura`); cuenta de recepción en el mock con un e2e del modo solo lectura; e2e de `CambiarClave` del superadmin.
- [ ] **Verificar:** `bash supabase/tests/correr.sh` sin FALLO, `npm run test:worker`, `npm run test:unidad`, `tsc`, `eslint`, build y e2e.

### Task 4: Prueba de humo de la Edge Function `cuentas` sin Supabase real

**Files:** Create `supabase/functions/cuentas/humo.test.ts` (o script en `pruebas/`).

La parte de `index.ts` (service_role, Auth, Storage) nunca se ha ejecutado porque no hay Deno ni Supabase local.

- [ ] Comprobar si hay `deno` instalable sin cuenta ni pago (binario público). Si lo hay: arrancar `index.ts` con un `supabase-js` falso (inyectado) y ejercitar las rutas `crear`, `quitar` y `borrar_estudio`, el CORS y los 401/403. Si no se puede instalar sin saltarse una restricción del entorno, **no se fuerza**: se deja el guion de la Parte B (Task 7) para hacerlo contra un proyecto de Supabase real.
- [ ] **Verificar:** el test pasa, o queda anotado por qué se aplaza.

### Task 5: Estudio de demostración y datos de ejemplo

**Files:** Create `supabase/demo.sql` (no se aplica solo), `docs/guia-demo.md`.

- [ ] Un estudio ficticio («Estudio Demo» con 2 tatuadores, citas, clientes, un par de consentimientos y galería con imágenes libres de derechos o generadas) que se pueda cargar en un proyecto de Supabase vacío para enseñar en ventas y para sacar las capturas de la Task 1.
- [ ] Guía de cómo cargarlo y cómo resetearlo. Nunca con datos reales.
- [ ] **Verificar:** cargarlo en el Postgres local de `correr.sh` y abrir el panel contra el mock; las capturas se regeneran sin tocar nada a mano.

### Task 6: Guías de operación (el día que se venda)

**Files:** Create `docs/operacion/alta-de-un-estudio.md`, `docs/operacion/cobro-mensual.md`, `docs/operacion/baja-de-un-estudio.md`, `docs/operacion/copias-y-recuperacion.md`.

- [ ] **Alta de un estudio:** qué datos pedir (nombre, subdominio, comunidad autónoma, titular y NIF, logo, colores, tatuadores, correos), firmar el contrato de encargo, crear el estudio en `/admin/`, entregar contraseñas temporales (una sola vez, por canal seguro), comprobar la web, el QR y el primer consentimiento de prueba, activar el estudio.
- [ ] **Cobro mensual:** abrir `/admin/` el día 1, leer la cuota de cada estudio, emitir la factura (con IVA) fuera de la app, anotar el cobro en «notas», y qué hacer con un impago (desactivar y avisar).
- [ ] **Baja:** desactivar, exportar, entregar la exportación, esperar los 90 días y borrar con el subdominio.
- [ ] **Copias y recuperación:** qué copias hace el plan de Supabase elegido, cómo restaurar a un proyecto de prueba, cada cuánto probar una restauración. (Los detalles dependen del plan contratado: se completa en la Parte B.)
- [ ] **Verificar:** cada guía se sigue de principio a fin contra el entorno local/mock sin pasos que dependan de algo no escrito.

## Parte B — Al empezar a vender (no se ejecuta ahora)

Se hace **solo cuando el usuario lo indique** y cada compra la hace él (o la autoriza expresamente). Ningún paso crea cuentas o gasta dinero sin su OK.

### Task 7: Contratación y despliegue

- [ ] **Dominio** `calco.app`: comprobar a quién pertenece y cómo se cambia lo que hoy muestra (una página de Squarespace). Apuntar el DNS a Cloudflare.
- [ ] **Supabase** proyecto nuevo de Calco, plan Pro (copias diarias y sin pausa). Aplicar `supabase/migrations/` en orden; **sin `seed.sql`** (es de pruebas). Crear el primer superadmin (README, «Primer superadmin»). Desactivar el registro libre de usuarios. Desplegar las Edge Functions `cuentas`, `avisar`, `resumen_diario` y programar `pg_cron`. Sembrar el estudio demo (Task 5).
- [ ] **Cloudflare:** Pages (build de `calco/`) y Worker de pago en `*.calco.app/*` con `SUPABASE_URL` y `SUPABASE_ANON_KEY` por `wrangler secret`; `PAGES` con el nombre real del proyecto.
- [ ] **Correo (SMTP)** para la recuperación de contraseña (p. ej. Resend, plan gratuito): dominio verificado (SPF/DKIM), remitente propio.
- [ ] **Prueba de humo real** (la que no se pudo hacer en la Task 4): crear estudio de prueba desde `/admin/`, crear y quitar cuentas, solicitud de cita, consentimiento firmado, aviso en la app, permiso de soporte (entrar y ver el registro), exportar y borrar. Después borrar el estudio de prueba.
- [ ] **Datos legales:** rellenar las variables públicas del titular y dejar de marcar «pendiente»; revisar los borradores de la Task 2 con quien corresponda antes de enseñarlos a un cliente.

### Task 8: Primer cliente piloto

- [ ] Elegir un estudio amigo, firmar el contrato de encargo, dar de alta con la guía de la Task 6, acompañar la primera semana y apuntar lo que falla o confunde.
- [ ] Ajustar con eso (plan 5 si hace falta). No se empieza a cobrar hasta que el piloto lo diga.

### Task 9: Migración de Origin a Calco (proyecto aparte)

- [ ] Fuera de este plan: Origin sigue en `agenda-tatuajes/` con su base de datos. Cuando Calco esté probado con el piloto se hace un plan propio (mover datos, rutas de Storage `<tatuador>/…` → `<estudio>/<tatuador>/…`, DNS y avisos), con ensayo previo sobre una copia y sin tocar producción hasta tenerlo ensayado.

## Qué sigue pendiente aunque se haga todo esto

- **Del usuario:** decidir cuándo empieza a vender, número de WhatsApp, datos del titular (nombre o razón social, NIF, domicilio, correo) y quién revisa los textos legales.
- **De Origin** (Sergio y Josan): Bizum, avisos, titular y NIF, reseñas de Google, textos legales; cambiar la contraseña de admin y revocar tokens antiguos.
- **Fuera de alcance:** pasarela de pago, pruebas gratis, facturas automáticas, dominio propio por estudio, SMS, apps de tienda, otros idiomas (ver «No objetivos» del spec).
