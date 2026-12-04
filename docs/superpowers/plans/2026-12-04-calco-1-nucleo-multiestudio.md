# Calco 1 — Núcleo multiestudio. Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Tener en `calco/` la app de Origin funcionando para varios estudios a la vez, con datos aislados por estudio, configuración del estudio en la base de datos y la web del cliente resuelta por subdominio. Todo se prueba en local, con dos estudios de prueba.

**Architecture:** Copia de `agenda-tatuajes/` en `calco/`. Se conservan las 15 migraciones de Origin tal cual, para que más adelante Origin se pueda pasar aplicándole solo las nuevas. Encima van las migraciones `0016+`, que añaden `estudios` y `miembros`, `estudio_id` en todas las tablas y las reglas RLS por estudio. El front sigue siendo export estático: lee el estudio por el subdominio al cargar. Un Worker de Cloudflare reescribe los metadatos y las rutas de tatuador.

**Tech Stack:** Next.js 16 (`output:'export'`), React 19, Tailwind 4, TypeScript, Supabase (Postgres 16 + RLS, Storage, pg_net, pg_cron), Cloudflare Pages + Workers (HTMLRewriter), `node:test` para el Worker, Playwright para el e2e.

**Spec:** `docs/superpowers/specs/2026-12-04-calco-design.md`

**Este es el plan 1 de 4.** Los otros se detallarán al terminar este (al final hay un esquema):
- 2: panel de Calco, cuota y soporte.
- 3: marca y textos legales.
- 4: web de venta y puesta en marcha.

## Global Constraints

- Mobile first. Textos y nombres de código en español de España, como en Origin.
- Mismo stack que Origin; no se añaden dependencias de ejecución nuevas. Se permiten `wrangler` como dependencia de desarrollo del Worker.
- Calco tiene un proyecto de Supabase y otro de Cloudflare **nuevos**. Este plan no toca nada de producción, ni de Origin ni de Calco: todo se prueba en local.
- Antiobjetivo número 1: **ningún usuario, ni anónimo, puede leer ni escribir datos de otro estudio.** Esto vale para todas las tablas y para Storage.
- Roles por estudio: tatuador (lo suyo), recepción (las agendas de todos los tatuadores de su estudio) y responsable (todo su estudio, menos dar de alta o de baja tatuadores). El rol global es superadministrador; en este plan solo existe en la base de datos.
- Estudio inactivo: la web pública responde «no disponible» y no acepta solicitudes, firmas ni avisos de señal; su personal no puede leer ni escribir.
- Dirección de cada estudio: `<subdominio>.calco.app`. El subdominio va en minúsculas, cumple `^[a-z0-9](?:[a-z0-9-]{1,30}[a-z0-9])$` y no puede ser una palabra reservada: `www`, `app`, `admin`, `api`, `panel`, `calco`, `demo`, `soporte`, `ayuda`, `correo`, `mail`, `static`.
- Slug de tatuador: único dentro de su estudio. No puede coincidir con una ruta de la app: `panel`, `cita`, `consentimiento`, `senal`, `privacidad`, `aviso-legal`, `tatuador`, `_next`, `iconos`, `trabajos`.

## Review Focus

1. **Subdominio raro.** Mayúsculas, `www.estudio.calco.app`, un estudio que no existe o uno inactivo deben dar «no disponible» o un 404, nunca los datos de otro estudio. → Tareas 4 y 7.
2. **Sesión de otro estudio.** Alguien con sesión del estudio A abre `b.calco.app/panel/`. Debe ver «Esta cuenta es de otro estudio» y no los datos de A con la marca de B. → Tarea 6.
3. **Slug que choca con una ruta.** Un tatuador llamado `panel` o `cita` debe rechazarse en la base de datos. → Tarea 2.
4. **Enlaces de un estudio dado de baja.** Abrir el enlace de consentimiento o de señal de un estudio inactivo debe mostrar «no disponible» y no dejar firmar. → Tarea 4.
5. **Storage cruzado.** Subir o leer `galeria`/`referencias` bajo el prefijo de otro estudio debe fallar, también al subir como anónimo desde el formulario de cita. → Tarea 3.

---

## Esquema de ficheros

```
calco/                         copia de agenda-tatuajes/ (sin node_modules, .next, out)
  supabase/migrations/0001…0015  sin cambios (base de Origin)
  supabase/migrations/0016_estudios.sql        estudios, miembros, superadmins, estudio_id + rellenos
  supabase/migrations/0017_reglas_por_estudio.sql  todas las políticas RLS y de Storage, reescritas
  supabase/migrations/0018_publico_por_estudio.sql funciones anónimas y avisos por estudio
  supabase/seed.sql            dos estudios de prueba: «demo» (Ana, Leo) y «otro» (Rita)
  supabase/tests/correr.sh     levanta Postgres local, migra, siembra y pasa las pruebas
  supabase/tests/02_multiestudio.sql  pruebas de aislamiento (función prueba())
  src/lib/estudio.ts           tipos + cargarEstudio(); sin datos fijos
  src/lib/subdominio.ts        subdominioDe(host)  (compartido con el Worker)
  src/components/estudio-contexto.tsx  <EstudioProvider>, useEstudio()
  src/app/tatuador/page.tsx    agenda pública de un tatuador (slug sacado de la ruta)
  src/app/panel/ajustes-estudio.tsx  el responsable edita los datos y los módulos
  worker/index.ts, worker/reglas.ts, worker/reglas.test.ts, wrangler.toml
  pruebas/mock.js, pruebas/e2e.js   mock de Supabase y recorrido con Playwright
```

---

### Task 1: Arranque de `calco/` y pruebas locales

**Files:**
- Create: `calco/` (copia), `calco/supabase/tests/correr.sh`
- Modify: `calco/package.json` (`"name": "calco"`), `calco/README.md` (cabecera nueva, una línea sobre el origen), `/home/user/cosas-random/README.md` (añadir Calco a la lista de proyectos)

**Interfaces:**
- Produces: `bash supabase/tests/correr.sh` → aplica `migrations/*.sql` en orden y después `seed.sql`. Ejecuta `tests/0*.sql`, imprime la salida y **sale con código 1 si alguna línea contiene `FALLO`**.

- [ ] **Step 1:** Copia el proyecto: `rsync -a --exclude node_modules --exclude .next --exclude out agenda-tatuajes/ calco/`.
- [ ] **Step 2:** Escribe `correr.sh` con la misma lógica que el script de pruebas de Origin:
  - Postgres 16 en `/tmp/pgcalco`, puerto 5498;
  - `00_shim_postgres_local.sql`, más los stubs de `net` y de `storage`;
  - quitar `pg_net`, `pg_cron` y `cron.schedule` al aplicar las migraciones.

  Al final: `grep -q FALLO && exit 1`.
- [ ] **Step 3:** `cd calco && npm ci && npm run build && bash supabase/tests/correr.sh`. Esperado: el build termina bien y la batería T1–T66 de Origin da los mismos resultados que en Origin.
- [ ] **Step 4:** Commit: `Calco: arranque desde la agenda de Origin`.

### Task 2: Estudios, miembros y `estudio_id` (0016)

**Files:**
- Create: `calco/supabase/migrations/0016_estudios.sql`, `calco/supabase/tests/02_multiestudio.sql`
- Modify: `calco/supabase/seed.sql`

**Interfaces:**
- Produces (SQL):
  - `estudios(id uuid pk, subdominio text unique, nombre text, nombre_corto text, direccion text, ciudad text, region text, normativa text, telefono text, instagram text, mapa text, titular text, nif text, resenas text, logo text, color_principal text, color_secundario text, fondo text check in ('oscuro','claro'), modulos jsonb, activo bool default true, notas text, created_at)`.
    - `modulos` por defecto: `{"regalos":true,"bizum":true,"galeria":true,"consentimientos":true,"cuidados":true,"telegram":true}`.
    - Check del subdominio: el patrón y la lista de reservadas de Global Constraints.
  - `superadmins(user_id uuid pk)`.
  - `miembros(user_id uuid pk, estudio_id uuid not null, rol text check in ('tatuador','recepcion','responsable'), tatuador_id uuid null)`.
    - Check: `rol='tatuador'` ⇔ `tatuador_id is not null`.
    - Se rellena con lo que hay en `tatuadores.user_id`, `admins` (→ responsable) y `recepcion`. Después se borran `admins` y `recepcion`, y también la columna `tatuadores.user_id`.
  - `tatuadores.estudio_id` (not null), `alta date default current_date`, `baja date null`.
    - `unique (estudio_id, slug)` en lugar del `unique(slug)` actual.
    - Check del slug con la lista de rutas reservadas.
  - `estudio_id uuid not null references estudios` con índice en todas las tablas por estudio:
    - `reservas`, `solicitudes`, `pagos`, `horarios`, `cierres`, `clientes`, `consentimientos`, `galeria`, `senales`, `tarjetas_regalo`, `suscripciones_push`.
    - Un trigger `before insert or update` (`fijar_estudio()`) lo copia del tatuador (o de `mi_estudio()` en `tarjetas_regalo`). Rechaza cambiarlo y rechaza un `tatuador_id` de otro estudio.
  - `estudio` (la tabla de una sola fila de 0015) se borra; `web_panel()` pasa a leer `estudios`.
  - Funciones `security definer`, `stable`, con `search_path` fijo:
    - `mi_estudio() → uuid`;
    - `es_responsable() → bool`;
    - `es_superadmin() → bool`;
    - `mi_tatuador()` y `es_recepcion()` reescritas sobre `miembros`;
    - `es_admin()` se borra y se sustituye por `es_responsable()`.
    - Todas devuelven null/false si el estudio está inactivo, salvo `es_superadmin()`.
- Datos para el seed y las pruebas:
  - Estudio `demo`: `…0d01`, tatuadores Ana `…0a01` (slug `ana`) y Leo `…0a02` (slug `leo`).
  - Estudio `otro`: `…0d02`, tatuadora Rita `…0a03` (slug `rita`).
  - Prefijo de los UUID: `00000000-0000-4000-8000-00000000`.

- [ ] **Step 1: Prueba que falla.** Arriba de `02_multiestudio.sql`, crea la función `prueba(nombre text, obtenido anyelement, esperado anyelement)`. Escribe `OK  <nombre>` o `FALLO <nombre>: <obtenido> (esperado <esperado>)`. Casos:
  - `M1` `insert into estudios (subdominio,…) values ('Www',…)` → error (se prueba con `do $$ … exception when others … $$`).
  - `M2` un tatuador del estudio `otro` con slug `panel` → error.
  - `M3` `insert into reservas` con `tatuador_id` de Rita: `estudio_id` queda en `…0d02` aunque se haya pasado `…0d01`.
  - `M4` como usuario de Ana: `mi_estudio() = …0d01` y `es_responsable() = false`.
  - `M5` con el estudio `demo` inactivo: `mi_tatuador()` de Ana es null.
- [ ] **Step 2:** `bash supabase/tests/correr.sh` → FALLO (las tablas no existen).
- [ ] **Step 3:** Escribe `0016_estudios.sql` y el seed nuevo.
- [ ] **Step 4:** `correr.sh` → M1–M5 OK. Las pruebas de Origin (`01_pruebas.sql`) se adaptan a los ids del seed nuevo. Se quitan las que comprueban `admins`; el rol que cubrían pasa a probarse en la tarea 3.
- [ ] **Step 5:** Commit: `Calco: estudios, miembros y estudio_id`.

### Task 3: Reglas por estudio en tablas y Storage (0017)

**Files:**
- Create: `calco/supabase/migrations/0017_reglas_por_estudio.sql`
- Modify: `calco/supabase/tests/02_multiestudio.sql`, `calco/src/lib/fotos.ts`, `calco/src/app/panel/galeria.tsx`

**Interfaces:**
- Consumes: `mi_estudio()`, `mi_tatuador()`, `es_recepcion()`, `es_responsable()` (Task 2).
- Produces:
  - Cada política de las tablas de la tarea 2 exige `estudio_id = mi_estudio()` y además:
    - tatuador: `tatuador_id = mi_tatuador()`;
    - recepción: igual que hoy;
    - responsable: lectura y escritura de todo su estudio.
    - Hay dos excepciones: `tatuadores`, `estudios` y `miembros` no los escribe el responsable (solo el superadmin), y el responsable sí puede hacer `update` de los campos de marca, datos, legales y `modulos` de su fila de `estudios` (se aplica con un permiso de columna).
  - Storage:
    - rutas `<estudio_id>/<tatuador_id>/<archivo>` en `referencias` y `galeria`;
    - subida anónima a `referencias`: solo si el tatuador es de ese estudio y el estudio está activo.
  - Front: las rutas de subida pasan a llevar `${estudioId}/${tatuadorId}/…`.

- [ ] **Step 1: Prueba que falla.** Una sola tabla de casos en `02_multiestudio.sql` que recorre las 11 tablas por estudio + `tatuadores` + `estudios` + `miembros`, con cuatro usuarios: Ana, recepción de demo, responsable de demo y Rita. Por cada tabla:
  - `M10 <tabla>`: lo que ve Rita del estudio demo = 0.
  - `M11 <tabla>`: Rita no puede insertar ni actualizar filas con `estudio_id` de demo (se espera error o 0 filas).
  - `M12`: la responsable de demo ve las reservas de Ana y de Leo (2 tatuadores).
  - `M13`: la responsable no puede `insert into tatuadores`.
  - `M14`: la responsable cambia `estudios.nombre` y no puede cambiar `estudios.activo`.

  Storage (Review Focus 5):
  - `M15`: anon sube a `referencias` con el prefijo `…0d01/…0a03/` (Rita no es de demo) → error.
  - `M16`: Rita lee `galeria` con el prefijo de demo → 0.
- [ ] **Step 2:** `correr.sh` → FALLO en M10–M16.
- [ ] **Step 3:** Escribe `0017` (borra y vuelve a crear cada política por su nombre) y cambia las rutas en `fotos.ts` y `galeria.tsx`.
- [ ] **Step 4:** `correr.sh` → todo OK, incluidas las de Origin adaptadas.
- [ ] **Step 5:** Commit: `Calco: reglas por estudio en tablas y Storage`.

### Task 4: Funciones públicas y avisos por estudio (0018)

**Files:**
- Create: `calco/supabase/migrations/0018_publico_por_estudio.sql`
- Modify: `calco/supabase/tests/02_multiestudio.sql`

**Interfaces:**
- Produces (todas con `grant execute … to anon, authenticated` salvo donde se diga):
  - `estudio_publico(p_subdominio text) → jsonb`, o null si no existe o está inactivo. Devuelve: `id, subdominio, nombre, nombre_corto, direccion, ciudad, region, normativa, telefono, instagram, mapa, titular, nif, resenas, logo, color_principal, color_secundario, fondo, modulos` y `tatuadores: [{id, slug, nombre, color, estilo, instagram}]`, solo los dados de alta. Compara `lower(trim(p_subdominio))`.
  - `ocupacion(p_estudio uuid, desde date, hasta date)` sustituye a la versión sin estudio.
  - La lectura anónima directa de `tatuadores` y `galeria` queda limitada a los estudios activos. La web pide siempre por `estudio_id`.
  - `consentimiento_ver`, `consentimiento_firmar`, `senal_ver` y `senal_avisar` devuelven `{"error":"no_disponible"}` si el estudio de ese token está inactivo.
  - El insert anónimo en `solicitudes` falla si el estudio está inactivo.
  - `avisar`, `avisar_solicitud`, `resumen_diario` y `telegram_comprobar` usan `estudios.nombre` del estudio del tatuador. `resumen_diario` recorre solo los estudios activos.
  - Columnas nuevas en `tatuadores`: `color text` (antes en `estudio.ts`), `estilo text`, `instagram text`.

- [ ] **Step 1: Prueba que falla:**
  - `M20`: `estudio_publico('DEMO ')->>'nombre'` es el de demo.
  - `M21`: `estudio_publico('nada')` es null.
  - `M22`: con demo inactivo, `estudio_publico('demo')` es null.
  - `M23`: `ocupacion(…0d02, …)` no contiene reservas de Ana.
  - `M24`: con demo inactivo, `senal_ver(<token de demo>)->>'error' = 'no_disponible'`.
  - `M25`: con demo inactivo, anon no puede `insert into solicitudes` para Ana.
  - `M26`: con demo inactivo, `consentimiento_firmar(<token de demo>, …)` no firma (Review Focus 4).
- [ ] **Step 2:** `correr.sh` → FALLO.
- [ ] **Step 3:** Escribe `0018`.
- [ ] **Step 4:** `correr.sh` → todo OK.
- [ ] **Step 5:** Commit: `Calco: funciones públicas y avisos por estudio`.

### Task 5: El estudio se carga en el front

**Files:**
- Create: `calco/src/lib/subdominio.ts`, `calco/src/components/estudio-contexto.tsx`, `calco/pruebas/mock.js`, `calco/pruebas/e2e.js`
- Modify:
  - `calco/src/lib/estudio.ts`;
  - `calco/src/app/layout.tsx`;
  - los 29 ficheros que importan `ESTUDIO`, `TATUADORES`, `ARTISTAS`, `NOMBRES_TATUADORES` o `colorDe` (lista: `grep -rln "ESTUDIO\|TATUADORES\|ARTISTAS\|NOMBRES_TATUADORES\|colorDe" src`).
- Delete: `calco/src/components/trabajos.tsx` y `calco/public/trabajos/` (los destacados salen de la galería del estudio); los logos de Origin en `public/` (se dejan unos neutros de Calco).

**Interfaces:**
- Produces:
  - `subdominioDe(host: string): string | null` en `src/lib/subdominio.ts`.
    - `'demo.calco.app'` → `'demo'`;
    - `'www.demo.calco.app'` → null;
    - `'calco.app'` → null;
    - `'localhost'` → valor de `?estudio=` o `NEXT_PUBLIC_ESTUDIO_LOCAL`.
  - `type Estudio` (los campos de `estudio_publico`) y `cargarEstudio(subdominio: string): Promise<Estudio | null>` en `src/lib/estudio.ts`.
  - `nombresTatuadores(e: Estudio): string`, que produce «Ana y Leo».
  - `<EstudioProvider>` en el layout: muestra «Cargando…» y, si no hay estudio, «Este estudio no está disponible».
  - `useEstudio(): Estudio`.
  - Metadatos estáticos genéricos (`title: 'Citas'`). El Worker los cambia por los del estudio (Task 7).
  - `pruebas/mock.js`: el mock de Supabase de Origin, ampliado con `estudio_publico` y `ocupacion` por estudio. Atiende `demo` y `otro`, y sirve `out/` en el puerto 4321.

- [ ] **Step 1: Prueba que falla.** Recorrido `e2e.js` (iPhone 13) contra `http://localhost:4321/?estudio=demo`:
  - el título visible contiene el nombre de demo y no «Origin»;
  - la portada lista «Ana» y «Leo» y no «Rita»;
  - `/?estudio=nada` muestra «no está disponible»;
  - 0 errores en la consola.
- [ ] **Step 2:** `npm run build && node pruebas/mock.js out & node pruebas/e2e.js` → FALLO.
- [ ] **Step 3:** Implementa y sustituye los usos.
  - `grep -rn "Origin\|Cartagena\|Sergio\|Josan\|690 314" src` debe dar 0.
- [ ] **Step 4:** Build + e2e → OK. `npx tsc --noEmit` y `npx eslint src` limpios.
- [ ] **Step 5:** Commit: `Calco: datos del estudio desde la base de datos`.

### Task 6: Agenda del tatuador, panel y ajustes del estudio

**Files:**
- Create: `calco/src/app/tatuador/page.tsx`, `calco/src/app/panel/ajustes-estudio.tsx`
- Delete: `calco/src/app/[slug]/`
- Modify:
  - `calco/src/app/panel/sesion.ts`: `admin` pasa a ser `responsable`, y se añade `estudioId`;
  - `calco/src/app/panel/panel.tsx`;
  - los componentes del panel que dependen de un módulo: `regalos.tsx`, `bizum.tsx`, `galeria.tsx`, `consentimiento.tsx`, `seguimiento.tsx`, `avisos.tsx`;
  - `calco/public/_headers`.

**Interfaces:**
- Consumes: `useEstudio()`, `subdominioDe()`, `mi_estudio()`.
- Produces:
  - `/tatuador/` lee el slug del primer segmento de `location.pathname`, o de `?t=` en local, y lo busca en `useEstudio().tatuadores`.
  - Las enlaces internos siguen siendo `/<slug>/`; el Worker los reescribe (Task 7).
  - En el panel, si `mi_estudio()` ≠ `useEstudio().id`, se muestra «Esta cuenta es de otro estudio», con un botón «Cerrar sesión» y sin cargar datos.
  - El panel del responsable ve las agendas de todos los tatuadores (selector de tatuador, como el mostrador) y tiene en Ajustes `<AjustesEstudio>`: datos, textos legales y módulos. El logo y los colores son del plan 3.
  - Un módulo apagado oculta su interfaz en el panel y en la web pública.
  - En `_headers`, la CSP lee la URL de Supabase de una variable puesta en el build (`scripts/cabeceras.mjs` genera `out/_headers`).

- [ ] **Step 1: Prueba que falla.** Amplía `e2e.js`:
  - `localhost:4321/ana/?estudio=demo` (el mock sirve `/tatuador/` para un segmento desconocido) muestra «Agenda de Ana»;
  - `/rita/?estudio=demo` da 404;
  - entrar como `rita@test` en `?estudio=demo` muestra «Esta cuenta es de otro estudio» (Review Focus 2);
  - entrar como `resp@test` (responsable de demo) muestra un selector con Ana y Leo y, en Ajustes, «Datos del estudio»;
  - con `modulos.regalos=false` no aparece «Tarjetas regalo» en Clientes.
- [ ] **Step 2:** Build + e2e → FALLO.
- [ ] **Step 3:** Implementa.
- [ ] **Step 4:** Build + e2e → OK; `tsc` y `eslint` limpios.
- [ ] **Step 5:** Commit: `Calco: agenda del tatuador, panel del responsable y módulos`.

### Task 7: Worker de subdominios

**Files:**
- Create: `calco/worker/reglas.ts`, `calco/worker/index.ts`, `calco/worker/reglas.test.ts`, `calco/worker/wrangler.toml`
- Modify: `calco/package.json` (script `"test:worker": "node --test --experimental-strip-types worker/reglas.test.ts"`), `calco/README.md` (cómo se despliega el Worker, ruta `*.calco.app/*`)

**Interfaces:**
- Consumes: `subdominioDe()` (Task 5), `estudio_publico` (Task 4) por REST con la clave anónima.
- Produces, en `reglas.ts` (funciones puras):
  - `rutaReal(pathname: string, existe: (p: string) => boolean): string`. `'/ana/'` → `'/tatuador/'` si no existe `'/ana/index.html'`; las rutas reales no cambian.
  - `metadatos(e: EstudioPublico, pathname: string): { title: string; description: string; image: string; icon: string }`.
  - `manifiesto(e: EstudioPublico): object`, con `name`, `short_name`, iconos y `theme_color` del estudio.
- `index.ts`:
  - `www.` y los hosts sin subdominio pasan sin tocar (`calco.app` es del plan 4);
  - un estudio desconocido o inactivo devuelve 404 con una página «Este estudio no está disponible»;
  - si existe, aplica `rutaReal`, pide a Pages y reescribe con `HTMLRewriter` `<title>`, `meta[name=description]`, `og:*`, `link[rel=icon]` y `link[rel=manifest]`;
  - `/manifest.webmanifest` sale de `manifiesto()`;
  - la búsqueda del estudio se cachea 60 s en `caches.default`.

- [ ] **Step 1: Pruebas que fallan** en `reglas.test.ts`:
  - `rutaReal('/ana/')` → `'/tatuador/'`;
  - `rutaReal('/panel/')` → `'/panel/'`;
  - `rutaReal('/_next/x.js')` sin cambios;
  - `metadatos(demo,'/ana/').title` contiene «Ana» y el nombre de demo;
  - `manifiesto(demo).short_name === demo.nombre_corto`;
  - `subdominioDe('DEMO.calco.app')` → `'demo'`;
  - `subdominioDe('www.demo.calco.app')` → null (Review Focus 1).
- [ ] **Step 2:** `npm run test:worker` → FALLO.
- [ ] **Step 3:** Implementa `reglas.ts` e `index.ts`.
- [ ] **Step 4:** `npm run test:worker` → OK. `npx wrangler deploy --dry-run --config worker/wrangler.toml` compila sin errores.
- [ ] **Step 5:** Commit: `Calco: Worker de subdominios`.

### Task 8: Cierre del plan 1

- [ ] **Step 1:** Todo a la vez:
  - `bash supabase/tests/correr.sh`;
  - `npm run test:worker`;
  - `npm run build`;
  - `node pruebas/e2e.js`;
  - `npx tsc --noEmit`;
  - `npx eslint src`.

  Esperado: ningún FALLO y ningún error.
- [ ] **Step 2:** README de `calco/` al día: qué es, cómo se prueba en local con `?estudio=demo`, qué falta (planes 2–4).
- [ ] **Step 3:** Revisión de toda la rama con el subagente `code-reviewer`, centrada en el aislamiento entre estudios.
- [ ] **Step 4:** Commit y push a `claude/loving-clarke-npz5ab`. Borra `out/` antes.

---

## Esquema de los planes siguientes (se detallan al acabar este)

- **Plan 2. Panel de Calco, cuota y soporte.**
  - `calco.app/admin`, solo para superadmin.
  - Alta de estudios con tatuadores y cuentas, mediante una Edge Function con `service_role` y `auth.admin.createUser`, y contraseña temporal con `must_change_password`.
  - Lista de estudios con activar/desactivar.
  - Cuota: `cuota_mes(estudio, mes)` = 19 € el primer tatuador facturable + 10 € cada uno más; facturable = de alta algún día del mes.
  - Permiso de soporte de 48 h, con registro que el estudio ve.
  - Exportación (CSV y consentimientos en PDF) y borrado en cascada (base de datos y Storage), que pide escribir el subdominio para confirmar.
- **Plan 3. Marca y textos legales.**
  - Logo subido, del que salen los iconos de la app, y colores convertidos a tokens CSS, con comprobación de contraste y fondo claro u oscuro.
  - Plantillas de consentimiento por comunidad autónoma, editables por el estudio y con aviso de responsabilidad.
  - Las piezas con la marca del estudio: cartel QR, tarjeta regalo impresa, foto de la tarjeta y avisos.
  - Pie «Hecho con Calco».
- **Plan 4. Web de venta y puesta en marcha.**
  - Web de venta en `calco.app`: qué hace, capturas, 19 € + 10 € por tatuador y contacto por WhatsApp.
  - Infraestructura: proyecto de Supabase Pro nuevo, Pages y Worker en `*.calco.app`, dominio, SMTP (Resend), clave VAPID nueva, bot de Telegram de Calco y estudio de demostración.
  - Comprobaciones en vivo.
  - Este plan necesita cuentas y compras del usuario.

---

## Pendientes que deja el plan 1 (de las revisiones)

- **Plan 2:** tatuador de baja sigue recibiendo solicitudes y saliendo en galeria_publica/horarios_publicos/cierres_publicos y dia_abierto/carpeta_valida (filtrar alta/baja); borrar suscripciones push al quitar un miembro; fotos de la galería de un estudio dado de baja (las borra el borrado en cascada); reponer la configuración de Telegram en el panel de superadmin; funciones de superadmin para activo/subdominio/notas; mensaje «cuenta de otro estudio» cuando falla la red.
- **Plan 3:** título de la pestaña vuelve al genérico al hidratar (debe salir el del estudio); check `^https://` en mapa y logo; foto de tarjeta regalo con teléfono o Instagram vacíos; ficha muestra consentimientos con el módulo apagado; cabecera de /tatuador/ con muchos tatuadores en móvil.
- **Plan 4:** `(select mi_estudio())` en las políticas por rendimiento; telegram_buscar sin offset con muchos estudios; nombre real del proyecto de Pages en el Worker (`PAGES`); 404 limpio para `www.<estudio>.calco.app`.
- **Migración de Origin a Calco:** mover las rutas de Storage antiguas (`<tatuador>/…`) a `<estudio>/<tatuador>/…`.
