# Calco 2 — Panel de Calco, cuota y soporte. Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Que el superadministrador lleve Calco desde `calco.app/admin` (alta de estudios, tatuadores y cuentas, activar/desactivar, cuota del mes, exportar y borrar un estudio) y que el responsable de un estudio pueda dar un permiso de soporte de 48 h que queda registrado. Todo se prueba en local.

**Architecture:** Cinco migraciones nuevas (`0021`–`0025`) con funciones `security definer` que comprueban `es_superadmin()`; el front nunca escribe directamente en `estudios`, `tatuadores` ni `miembros`. Las cuentas (crear, quitar) y el borrado de Storage van en una Edge Function `cuentas`, cuya lógica es un módulo puro (`logica.ts`) que se prueba con `node:test` y dependencias falsas. La página `/admin/` vive en el mismo export estático, fuera de `<EstudioProvider>`. El soporte no crea un panel nuevo: el superadmin entra en `<subdominio>.calco.app/panel/` y las políticas RLS le dejan **leer** el estudio mientras el permiso esté vigente y haya registrado su entrada.

**Tech Stack:** Next.js 16 (`output:'export'`), React 19, Tailwind 4, TypeScript, Supabase (Postgres 16 + RLS, Storage, Edge Functions en Deno con `@supabase/supabase-js`), `node:test` con `--experimental-strip-types`, Playwright con `pruebas/mock.js`.

**Spec:** `docs/superpowers/specs/2026-12-04-calco-design.md` (Precio, «Panel de Calco», «Estudio desactivado y fin de contrato», permiso de soporte en «Datos y aislamiento»). Plan anterior: `docs/superpowers/plans/2026-12-04-calco-1-nucleo-multiestudio.md` (seed, ids, `correr.sh`, helpers de prueba).

**Este es el plan 2 de 4.** Después: 3 (marca y textos legales) y 4 (web de venta y puesta en marcha).

## Global Constraints

- Todo lo de Global Constraints del plan 1 sigue valiendo (aislamiento entre estudios, subdominio y slugs reservados, textos en español de España, mobile first).
- Nada contra servicios reales: ni Supabase ni Cloudflare de Calco, ni nada de Origin (`agenda-tatuajes/` no se toca). Se prueba con `correr.sh` (Postgres 16 local), `pruebas/mock.js` + Playwright y `node:test`.
- Sin dependencias de ejecución nuevas en la web. La Edge Function importa `npm:@supabase/supabase-js@2` (como `avisar` importa `npm:web-push`). El PDF de consentimientos lo genera el navegador (imprimir / guardar como PDF).
- Precio: **19 € el primer tatuador facturable y 10 € cada uno más, sin IVA**. Se guarda y calcula en céntimos: `0` si no hay ninguno, si no `1900 + 1000 × (n − 1)`.
- Tatuador facturable en un mes = de alta algún día de ese mes. Un tatuador está de alta el día `d` si `alta <= d and (baja is null or baja > d)` (la misma regla que `estudio_publico` en 0018: `baja` es el primer día que ya no está). Los tatuadores no se borran.
- El superadmin **no lee datos de clientes** (reservas, solicitudes, clientes, pagos, consentimientos, galería, señales, tarjetas, fotos) salvo: (a) con permiso de soporte vigente y entrada registrada, solo lectura; (b) exportación de un estudio **inactivo**.
- Permiso de soporte: dura 48 h desde que el responsable lo activa; lo puede retirar antes. Cada entrada se registra con usuario, correo, estudio y hora, y el responsable ve el registro.
- Borrado de un estudio: solo si está inactivo y escribiendo exactamente su subdominio (sin pasar a minúsculas ni recortar). Borra base de datos, fotos de Storage (`referencias/<id>/…`, `galeria/<id>/…`) y las cuentas de acceso de sus miembros.
- Contraseña temporal: 14 caracteres, con minúsculas, mayúsculas y cifras, sin `0 O o 1 l I`. La cuenta se crea con `email_confirm: true` y `user_metadata.must_change_password = true` (el panel ya obliga a cambiarla: `cambiar-clave.tsx`). La contraseña se muestra una sola vez a quien la crea.
- El responsable crea y quita **solo** cuentas de recepción de su estudio. Tatuadores, responsables y cualquier cuenta de otro estudio: solo el superadmin.
- Errores de las funciones SQL: sin permiso → `errcode '42501'`; estudio activo cuando se pide inactivo → `'55000'`; confirmación o dato no válido → `'22023'`. Subdominio repetido → `23505` y reservado o mal formado → `23514` (los checks de 0016).

## Review Focus

1. **Permiso que caduca o se retira con el panel abierto.** El superadmin entró en soporte y el responsable retira el permiso (o pasan las 48 h): la siguiente consulta ya no devuelve nada. Las políticas miran el permiso en cada consulta, no solo al entrar. → Tarea 4 (M74, M75).
2. **Baja con fecha futura.** Un tatuador con `baja` dentro de 10 días sigue en la web hasta el día antes, pero no admite solicitudes con fecha preferida en o después de su baja. → Tarea 1 (M46).
3. **Cambio de subdominio raro.** `' Nuevo-Sub '` se guarda como `nuevo-sub`; uno que ya usa otro estudio o uno reservado (`admin`) falla con un mensaje claro en el panel y no toca nada. → Tarea 2 (M55) y Tarea 7.
4. **Correo que ya tiene cuenta.** Dar de alta una cuenta con un correo que ya existe (de este u otro estudio) responde «Ese correo ya tiene cuenta en Calco» y no mueve a nadie de estudio; si falla el vínculo con `miembros`, el usuario recién creado se borra. → Tarea 3 (pruebas de `manejar`).
5. **Borrado con datos enlazados.** Un estudio con un consentimiento que reutiliza otro (`reutiliza … on delete restrict`), pagos de reservas y tarjetas regalo se borra entero sin errores de clave foránea, y los otros estudios quedan igual. → Tarea 5 (M84, M85).

---

## Esquema de ficheros

```
calco/supabase/migrations/0021_tatuador_de_baja.sql   de_alta(); baja fuera de lo público; push al quitar miembro
calco/supabase/migrations/0022_cuota_y_superadmin.sql tatuadores_facturables, cuota_mes, admin_estudios, admin_estudio_guardar,
                                                      admin_tatuador_baja, admin_telegram
calco/supabase/migrations/0023_alta_de_estudios.sql   admin_crear_estudio, admin_tatuador_alta, cuentas_estudio
calco/supabase/migrations/0024_permiso_de_soporte.sql soporte_desde/hasta, soporte_entradas, soporte_permitir/entrar/vigente, políticas
calco/supabase/migrations/0025_baja_de_estudio.sql    exportar_estudio, admin_borrar_estudio
calco/supabase/tests/03_panel_calco.sql               pruebas M40–M86 (usa prueba/cuenta/intenta/valor y usuarios de 02)
calco/supabase/functions/cuentas/logica.ts            permiso(), claveTemporal(), manejar() — puro, sin Deno
calco/supabase/functions/cuentas/logica.test.ts       node:test con dependencias falsas
calco/supabase/functions/cuentas/index.ts             Deno.serve + clientes de Supabase (JWT de quien llama y service_role)
calco/src/lib/csv.ts, calco/pruebas/csv.test.mjs      aCsv() y su prueba
calco/src/app/admin/page.tsx, admin.tsx               acceso, Telegram, lista de estudios, alta
calco/src/app/admin/exportar/page.tsx, exportar.tsx   CSV y consentimientos para imprimir en PDF; borrado
calco/src/app/panel/soporte.tsx                       permiso y registro (Ajustes) y modo soporte del superadmin
calco/src/app/panel/cuentas.tsx                       cuentas del estudio; el responsable añade/quita recepción
```

---

### Task 1: Tatuador de baja fuera de lo público y avisos al quitar un miembro (0021)

**Files:**
- Create: `calco/supabase/migrations/0021_tatuador_de_baja.sql`, `calco/supabase/tests/03_panel_calco.sql`

**Interfaces:**
- Consumes: `galeria_publica`, `horarios_publicos`, `cierres_publicos` (0020), `dia_abierto`, `estudio_publico`, política «cualquiera pide cita» (0018), `carpeta_valida` (0017), `mi_tatuador` (0016).
- Produces:
  - `de_alta(p_alta date, p_baja date, p_dia date default current_date) → boolean`, `immutable`: `p_alta <= p_dia and (p_baja is null or p_baja > p_dia)`.
  - Las tres funciones públicas de 0020 solo devuelven filas de tatuadores `de_alta` hoy; `carpeta_valida` exige tatuador `de_alta` hoy; `estudio_publico` usa `de_alta`.
  - `dia_abierto(p_tatuador, p_fecha)` es false si el tatuador no está `de_alta(alta, baja, p_fecha)` o no lo está hoy.
  - La política «cualquiera pide cita» exige además que el tatuador esté de alta hoy (con o sin fecha preferida).
  - `mi_tatuador()` devuelve null si su tatuador no está de alta hoy (además de lo de 0016).
  - Trigger `after delete on miembros` → `delete from suscripciones_push where user_id = old.user_id`.

- [ ] **Step 1: Prueba que falla.** `03_panel_calco.sql` empieza como `02` (`\pset tuples_only on`, `\set ON_ERROR_STOP on`, los `\set` de ids y usuarios de 02; usa `prueba`, `cuenta`, `intenta` y `valor`, que ya creó 02). Como postgres, mete una foto de Leo en `galeria`, un cierre suyo y `update tatuadores set baja = current_date where id = :leo`. Casos (anon salvo donde se diga):
  - `M40` `galeria_publica(demo)` no tiene filas de Leo → `0`.
  - `M41` `horarios_publicos(demo)` sin filas de Leo → `0`.
  - `M42` `cierres_publicos(demo)` sin filas de Leo → `0`.
  - `M43` `dia_abierto(leo, <próximo lunes>)` → `false`; control con Ana → `true`.
  - `M44` anon inserta una solicitud para Leo sin fecha → `error 42501`.
  - `M45` `carpeta_valida('<demo>/<leo>/x.jpg')` → `false`.
  - `M46` con `baja = current_date + 10`: `dia_abierto(leo, current_date + 3)` sigue el horario (`true` si ese día abre) y `dia_abierto(leo, current_date + 10)` → `false`; solicitud con `fecha_preferida = current_date + 12` → `error 42501` (Review Focus 2).
  - `M47` como `u_leo` con `baja = current_date`: `mi_tatuador()` → null.
  - `M48` con una suscripción push de `u_ana`: `delete from miembros where user_id = :u_ana` deja 0 suscripciones suyas; después se vuelve a insertar el miembro (para los ficheros que siguen).
  - Al final: `update tatuadores set baja = null where id = :leo`.
- [ ] **Step 2:** `bash supabase/tests/correr.sh` → FALLO en M40–M48.
- [ ] **Step 3:** Escribe `0021` (`create or replace` de cada función con su firma de antes; la política se borra y se crea por su nombre).
- [ ] **Step 4:** `correr.sh` → todo OK, también 01 y 02.
- [ ] **Step 5:** Commit: `Calco: tatuador de baja fuera de la web y avisos al quitar una cuenta`.

### Task 2: Cuota, lista de estudios y Telegram del superadmin (0022)

**Files:**
- Create: `calco/supabase/migrations/0022_cuota_y_superadmin.sql`
- Modify: `calco/supabase/tests/03_panel_calco.sql`

**Interfaces:**
- Consumes: `de_alta()` (Task 1), `es_superadmin()`, `configurar_telegram()` (0016), `avisos_config`.
- Produces (todas `security definer`, `search_path = public`, `grant execute … to authenticated`; las `admin_*` lanzan `42501` si no es superadmin):
  - `tatuadores_facturables(p_estudio uuid, p_mes date) → integer`: tatuadores del estudio con `alta <= fin_de_mes and (baja is null or baja > inicio_de_mes)`; `p_mes` es cualquier día del mes.
  - `cuota_mes(p_estudio uuid, p_mes date) → integer` (céntimos): `0` o `1900 + 1000 * (n - 1)`.
  - `admin_estudios(p_mes date) → table (id uuid, subdominio text, nombre text, activo boolean, notas text, created_at timestamptz, facturables integer, cuota_cents integer, soporte_hasta timestamptz, tatuadores jsonb)`, ordenada por nombre. `tatuadores`: `[{id, nombre, slug, alta, baja}]`. (`soporte_hasta` existe desde la Task 4: en esta tarea la columna sale `null::timestamptz` y la Task 4 rehace la función.)
  - `admin_estudio_guardar(p_estudio uuid, p_subdominio text, p_activo boolean, p_notas text) → void`: guarda `lower(trim(p_subdominio))`, `p_activo` y `p_notas`.
  - `admin_tatuador_baja(p_tatuador uuid, p_baja date) → void`: fija la fecha de baja (`null` la anula).
  - `admin_telegram() → jsonb` `{"bot_usuario": text|null, "configurado": boolean}`; nunca devuelve el token.

- [ ] **Step 1: Prueba que falla.** Como postgres crea el estudio `cuota` y cinco tatuadores (slugs `t1`–`t5`): `t1` alta 2026-01-10; `t2` alta 2026-03-31; `t3` alta 2026-02-01 baja 2026-03-01; `t4` alta 2026-02-01 baja 2026-03-02; `t5` alta 2026-04-01.
  - `M50` `tatuadores_facturables(cuota, '2026-03-15')` → `3` (t1, t2, t4; t3 se fue el día 1).
  - `M51` `cuota_mes(cuota, '2026-03-01')` → `3900`; `cuota_mes(cuota, '2026-01-31')` → `1900`; `cuota_mes(cuota, '2025-12-01')` → `0`.
  - `M52` como `u_super`, `admin_estudios('2026-03-01')` tiene la fila `cuota` con `facturables = 3` y `cuota_cents = 3900`, y una fila por estudio.
  - `M53` como `u_ana` y como `u_resp`: `admin_estudios(current_date)` → `error 42501`.
  - `M54` como `u_super`: `admin_estudio_guardar(cuota, ' Nuevo-Sub ', false, 'Paga por Bizum')` deja `subdominio = 'nuevo-sub'`, `activo = false`, `notas = 'Paga por Bizum'`.
  - `M55` como `u_super`: con subdominio `'otro'` → `error 23505`; con `'admin'` → `error 23514`; el estudio sigue con `nuevo-sub` (Review Focus 3).
  - `M56` como `u_resp`: `admin_estudio_guardar(demo, 'demo', true, 'x')` → `error 42501`.
  - `M57` `admin_tatuador_baja(t1, '2026-04-10')`: como `u_resp` → `error 42501`; como `u_super` deja `baja = 2026-04-10`.
  - `M58` como `u_super`: `configurar_telegram('123:abc', '@CalcoBot')` y `admin_telegram()` → `{"bot_usuario":"CalcoBot","configurado":true}`, sin la clave `bot_token`; como `u_ana` → `error 42501`.
- [ ] **Step 2:** `correr.sh` → FALLO en M50–M58.
- [ ] **Step 3:** Escribe `0022`.
- [ ] **Step 4:** `correr.sh` → todo OK.
- [ ] **Step 5:** Commit: `Calco: cuota del mes y funciones del superadmin`.

### Task 3: Alta de estudios y Edge Function `cuentas` (0023)

**Files:**
- Create: `calco/supabase/migrations/0023_alta_de_estudios.sql`, `calco/supabase/functions/cuentas/logica.ts`, `calco/supabase/functions/cuentas/logica.test.ts`, `calco/supabase/functions/cuentas/index.ts`
- Modify: `calco/supabase/tests/03_panel_calco.sql`, `calco/package.json` (script `"test:unidad": "node --no-warnings=MODULE_TYPELESS_PACKAGE_JSON --test --experimental-strip-types worker/reglas.test.ts supabase/functions/cuentas/logica.test.ts"`; la Task 9 le añade `pruebas/csv.test.mjs`), `calco/README.md` (despliegue de la función: `supabase functions deploy cuentas`; usa `SUPABASE_URL`, `SUPABASE_ANON_KEY` y `SUPABASE_SERVICE_ROLE_KEY`, que pone Supabase)

**Interfaces:**
- Produces (SQL):
  - `admin_crear_estudio(p_datos jsonb) → uuid`: lee `subdominio, nombre, nombre_corto, ciudad, region, telefono` y crea el estudio **inactivo** (se activa al terminar el alta, Task 7).
  - `admin_tatuador_alta(p_estudio uuid, p_nombre text, p_slug text) → uuid` con `alta = current_date`.
  - `cuentas_estudio(p_estudio uuid) → table (user_id uuid, email text, rol text, tatuador text)`: para el responsable de ese estudio o el superadmin (si no, `42501`); lee el correo de `auth.users`.
- Produces (`logica.ts`, sin imports de Deno):
  ```ts
  export type Rol = 'tatuador' | 'recepcion' | 'responsable';
  export type Quien = { superadmin: boolean; estudio: string | null; responsable: boolean };
  export type Peticion =
    | { accion: 'crear'; estudio_id: string; email: string; rol: Rol; tatuador_id?: string }
    | { accion: 'quitar'; user_id: string }
    | { accion: 'borrar_estudio'; estudio_id: string; confirmacion: string };  // Task 5
  export interface Deps {
    quien(): Promise<Quien | null>;                                  // RPCs con el JWT de quien llama
    miembro(userId: string): Promise<{ estudio_id: string; rol: Rol } | null>;
    crearUsuario(email: string, clave: string): Promise<{ id: string } | { error: 'existe' | string }>;
    borrarUsuario(id: string): Promise<void>;
    vincular(f: { user_id: string; estudio_id: string; rol: Rol; tatuador_id: string | null }): Promise<string | null>; // error o null
    borrarEstudioBD(estudioId: string, confirmacion: string): Promise<{ usuarios: string[] } | { error: string }>; // Task 5
    borrarCarpeta(bucket: 'referencias' | 'galeria', prefijo: string): Promise<number>;                            // Task 5
  }
  export function permiso(q: Quien | null, p: Peticion, objetivo?: { estudio_id: string; rol: Rol } | null): string | null;
  export function claveTemporal(): string;
  export async function manejar(cuerpo: unknown, d: Deps): Promise<{ status: number; cuerpo: Record<string, unknown> }>;
  ```
  - `crear` responde `200 {email, clave}`; `quitar` responde `200 {}`.
  - Errores: `401` sin sesión; `403` con el texto de `permiso()`; `400` con datos no válidos; `409 {error: 'Ese correo ya tiene cuenta en Calco'}`.
  - El correo se pasa a minúsculas y se recorta. Para `rol='tatuador'` hace falta `tatuador_id`; en los demás roles no se admite.
- `index.ts`:
  - `Deno.serve`, con CORS para el origen de la web.
  - `quien()` llama a `es_superadmin`, `mi_estudio` y `es_responsable` con el `Authorization` de la petición.
  - El resto usa un cliente con `service_role`:
    - `auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { must_change_password: true } })`; el error «already been registered» se convierte en `'existe'`;
    - `auth.admin.deleteUser`;
    - `insert` en `miembros`.
  - Llama a `manejar()` y nada más.

- [ ] **Step 1: Pruebas que fallan (SQL)** en `03`:
  - `M60` como `u_super`: `admin_crear_estudio('{"subdominio":"nuevo","nombre":"Nuevo"}')` crea el estudio con `activo = false`. Como `u_resp` → `error 42501`.
  - `M61` `admin_tatuador_alta(nuevo, 'Bea', 'bea')` deja `alta = current_date`. Con slug `'panel'` → `error 23514`; `'bea'` otra vez → `error 23505`.
  - `M62` `cuentas_estudio(demo)`:
    - como `u_resp`, contiene `resp@test responsable`, `ana@test tatuador Ana` y `recepcion@test recepcion`, y no contiene `rita@test`;
    - como `u_rita` y como `u_ana` → `error 42501`;
    - como `u_super` → el mismo número de filas que como `u_resp`.
- [ ] **Step 2: Pruebas que fallan (`logica.test.ts`)**, con un `Deps` falso que apunta las llamadas:
  - `permiso`:
    - el responsable de A crea `recepcion` en A → `null`;
    - crea `tatuador` o `responsable` en A → «Solo Calco da de alta tatuadores y responsables»;
    - crea `recepcion` en B → «Esa cuenta es de otro estudio»;
    - recepción o tatuador de A → «Solo el responsable del estudio gestiona cuentas»;
    - el superadmin, cualquier cosa → `null`;
    - sin sesión → `manejar` da `401`.
  - `quitar`:
    - el responsable quita una `recepcion` de A → OK;
    - una `responsable` de A o una `recepcion` de B → `403`.
  - `claveTemporal()`: 14 caracteres, cumple `/[a-z]/`, `/[A-Z]/` y `/\d/`, no cumple `/[0Oo1lI]/`, y dos llamadas dan resultados distintos.
  - `manejar` `crear`:
    - con `email: ' Nueva@Test '`, llama a `crearUsuario('nueva@test', <clave>)` y después a `vincular`, y devuelve `{email:'nueva@test', clave}`;
    - si `crearUsuario` da `'existe'` → `409` y no llama a `vincular` (Review Focus 4);
    - si `vincular` da error → llama a `borrarUsuario(<id nuevo>)` y devuelve `400`;
    - `rol='tatuador'` sin `tatuador_id` → `400`.
- [ ] **Step 3:** `correr.sh` y `npm run test:unidad` → FALLO.
- [ ] **Step 4:** Escribe `0023`, `logica.ts` e `index.ts`.
- [ ] **Step 5:** `correr.sh` y `npm run test:unidad` → todo OK.
- [ ] **Step 6:** Commit: `Calco: alta de estudios y Edge Function de cuentas`.

### Task 4: Permiso de soporte de 48 h (0024)

**Files:**
- Create: `calco/supabase/migrations/0024_permiso_de_soporte.sql`
- Modify: `calco/supabase/tests/03_panel_calco.sql`

**Interfaces:**
- Consumes: `mi_estudio()`, `es_responsable()`, `es_superadmin()`; políticas «solo su estudio» de 0017; `admin_estudios` (Task 2).
- Produces:
  - `estudios.soporte_desde timestamptz`, `estudios.soporte_hasta timestamptz` (las dos null = sin permiso). Se añaden al `grant select` de columnas de `authenticated`, pero no al de `update`.
  - `soporte_entradas(id bigint identity pk, estudio_id uuid not null references estudios on delete cascade, user_id uuid not null, email text not null, entrada timestamptz not null default now())`.
    - RLS: solo `select`, para el responsable de ese estudio.
    - Nadie la escribe directamente.
  - `soporte_permitir(p_activar boolean) → timestamptz`, solo para el responsable (`42501` si no lo es).
    - `true` pone `desde = now()` y `hasta = now() + interval '48 hours'`, y devuelve `hasta`.
    - `false` pone las dos a null y devuelve null.
  - `soporte_entrar(p_estudio uuid) → timestamptz`.
    - Si es superadmin y `soporte_hasta > now()`, inserta la entrada (con el correo de `auth.users`) y devuelve `soporte_hasta`.
    - Si no, devuelve null y no apunta nada.
  - `soporte_vigente(p_estudio uuid) → boolean`, `stable`: `es_superadmin()`, `soporte_hasta > now()` y una entrada de `auth.uid()` en ese estudio con `entrada >= soporte_desde`.
  - Políticas en las tablas por estudio salvo `suscripciones_push`:
    - la restrictiva «solo su estudio» pasa a `using (estudio_id = mi_estudio() or soporte_vigente(estudio_id)) with check (estudio_id = mi_estudio())`;
    - una política nueva, «soporte de Calco lee», `for select using (soporte_vigente(estudio_id))`.
    - No hay ninguna para escribir: el soporte es solo lectura.
  - Storage: «soporte: ver fotos», `for select` en `referencias` y `galeria`. Compara `(storage.foldername(name))[1]` como texto con el id del estudio, sin cast a uuid, para no fallar con rutas raras.
  - `admin_estudios` se rehace para devolver `soporte_hasta` real.

- [ ] **Step 1: Prueba que falla.** Recorre las 10 tablas con la tabla `casos` y `pg_temp.ve()` de 02. Las dos son temporales: créalas otra vez en 03, copiadas de 02. Pasos con `u_super` sobre demo:
  - `M70` **sin permiso**:
    - para cada tabla, lo que ve de demo → `nada`;
    - `soporte_entrar(demo)` → null;
    - no queda ninguna fila en `soporte_entradas`.
  - `M71` `soporte_permitir(true)`:
    - como `u_ana` → `error 42501`;
    - como `u_resp` → `soporte_hasta` entre `now() + 47h59m` y `now() + 48h`.
  - `M72` **con permiso pero sin entrar**: `reservas` → `nada`.
  - `M73` **con permiso y entrada** (`soporte_entrar(demo)` no es null):
    - `reservas`, `clientes` y `consentimientos` de demo → más de 0;
    - `intenta('update reservas set nota = ''x''')` → `0`;
    - `insert` de una reserva para Ana → `error 42501`;
    - `reservas` de «otro» → `nada`.
  - `M74` **permiso caducado** (`update estudios set soporte_hasta = now() - interval '1 second'`): `reservas` de demo → `nada` (Review Focus 1).
  - `M75` **permiso retirado** (`soporte_permitir(false)` como `u_resp` tras volver a permitir y entrar) → `nada`. **Permiso nuevo**: sin una entrada nueva → `nada`; después de `soporte_entrar` → más de 0.
  - `M76` Storage: con permiso y entrada, `u_super` ve el objeto `galeria` de demo; sin permiso, no.
  - `M77` registro:
    - como `u_resp`, `select count(*) from soporte_entradas` → `3` (las entradas de M73 y M75 y la del permiso nuevo), con `email = 'super@test'`;
    - como `u_rita` → `0`;
    - como `u_ana` → `0`.
  - `M78` `admin_estudios(current_date)` como `u_super`: la fila de demo trae `soporte_hasta` no null.
  - Al terminar: `soporte_permitir(false)` como `u_resp`.
- [ ] **Step 2:** `correr.sh` → FALLO en M70–M78.
- [ ] **Step 3:** Escribe `0024`.
- [ ] **Step 4:** `correr.sh` → todo OK, incluidas las M10/M11 de 02 (siguen sin ver nada de otro estudio).
- [ ] **Step 5:** Commit: `Calco: permiso de soporte de 48 h con registro`.

### Task 5: Exportación y borrado completo de un estudio (0025)

**Files:**
- Create: `calco/supabase/migrations/0025_baja_de_estudio.sql`
- Modify: `calco/supabase/tests/03_panel_calco.sql`, `calco/supabase/functions/cuentas/logica.ts`, `logica.test.ts`, `index.ts`

**Interfaces:**
- Consumes: `es_superadmin()`; `Deps.borrarEstudioBD` y `Deps.borrarCarpeta` (Task 3).
- Produces:
  - `exportar_estudio(p_estudio uuid) → jsonb`, solo para el superadmin (`42501`) y con el estudio inactivo (`55000`). Devuelve:
    - `estudio`: los campos de `estudio_publico`, con todos los tatuadores;
    - `reservas`: `[{fecha, inicio, fin, tatuador, cliente, contacto, nota, precio_cents, entregado_cents}]`;
    - `clientes`: `[{nombre, contacto, notas, tatuador, created_at}]`;
    - `pagos`: `[{fecha, tatuador, cliente, importe_cents, forma}]`;
    - `consentimientos`: `[{id, firmado_at, datos, firma, tatuador, fecha}]`, solo los firmados.
  - `admin_borrar_estudio(p_estudio uuid, p_confirmacion text) → jsonb {"usuarios": [uuid…]}`.
    - Exige superadmin (`42501`), estudio inactivo (`55000`) y `p_confirmacion = subdominio` exacto (`22023`).
    - Devuelve las cuentas de sus miembros y borra todas las filas del estudio en las 11 tablas, `tatuadores`, `miembros`, `soporte_entradas` y `estudios`.
    - Borra en el orden que piden las claves foráneas, incluido `consentimientos.reutiliza … on delete restrict`: primero pone `reutiliza = null` en las filas del estudio.
  - `manejar({accion:'borrar_estudio', estudio_id, confirmacion})`, solo para el superadmin:
    - primero `borrarEstudioBD` (con el JWT de quien llama);
    - si va bien, `borrarCarpeta('referencias', id + '/')`, `borrarCarpeta('galeria', id + '/')` y `borrarUsuario` de cada cuenta;
    - devuelve `200 {fotos: <n>, cuentas: <n>}`.
    - Si la base de datos falla, no toca Storage ni las cuentas, y devuelve `400 {error}`.
  - `index.ts`: `borrarCarpeta` lista en recursivo con `storage.from(bucket).list` y borra en lotes de 100 con `remove`.

- [ ] **Step 1: Prueba que falla (SQL).** Como postgres crea el estudio `adios` con:
  - una tatuadora;
  - una cuenta `adios@test` con una suscripción push;
  - una reserva con cliente y pago;
  - un consentimiento firmado y otro sin firmar que lo `reutiliza`;
  - una foto de galería, una señal, una solicitud y una tarjeta regalo.

  Casos:
  - `M80` con `adios` activo, como `u_super`: `exportar_estudio(adios)` → `error 55000`.
  - `M81` con `adios` inactivo, como `u_resp` → `error 42501`.
  - `M82` como `u_super`:
    - `reservas`, `clientes`, `pagos` y `consentimientos` traen 1 elemento cada uno (solo el firmado);
    - `estudio->>'subdominio'` → `adios`.
  - `M83` `admin_borrar_estudio(adios, 'ADIOS')` y `(adios, ' adios')` → `error 22023`. Con `adios` activo y `'adios'` → `error 55000`.
  - `M84` inactivo y con `'adios'`:
    - `usuarios` contiene la cuenta de `adios@test`;
    - después, 0 filas de `adios` en las 11 tablas, `tatuadores`, `miembros` y `estudios`;
    - 0 suscripciones de `adios@test` (Review Focus 5).
  - `M85` control: el número de filas de demo y de «otro» en las 11 tablas no ha cambiado (se cuenta antes y después).
- [ ] **Step 2: Prueba que falla (`logica.test.ts`):**
  - el borrado lo pide el responsable → `403`;
  - `borrarEstudioBD` da `{error}` → `400`, y no se llama ni a `borrarCarpeta` ni a `borrarUsuario`;
  - si va bien, llama a `borrarCarpeta('referencias', '<id>/')` y a `borrarCarpeta('galeria', '<id>/')`, y a `borrarUsuario` por cada cuenta.
- [ ] **Step 3:** `correr.sh` y `npm run test:unidad` → FALLO.
- [ ] **Step 4:** Implementa.
- [ ] **Step 5:** `correr.sh` y `npm run test:unidad` → todo OK.
- [ ] **Step 6:** Commit: `Calco: exportación y borrado completo de un estudio`.

### Task 6: `/admin/` solo para el superadmin, Telegram y error de red en la sesión

**Files:**
- Create: `calco/src/app/admin/page.tsx` (metadatos `title: 'Calco · Administración'`, `robots: { index: false }`), `calco/src/app/admin/admin.tsx`
- Modify:
  - `calco/src/components/estudio-contexto.tsx`;
  - `calco/src/app/panel/sesion.ts`;
  - `calco/src/app/panel/panel.tsx`;
  - `calco/src/app/panel/avisos.tsx`: el texto «La administración del estudio todavía no ha activado los avisos.» pasa a «Calco todavía no ha activado los avisos por Telegram.»;
  - `calco/pruebas/mock.js`;
  - `calco/pruebas/e2e.js`.

**Interfaces:**
- Consumes: `es_superadmin`, `admin_telegram`, `configurar_telegram` (Task 2); `subdominioDe()`.
- Produces:
  - `EstudioProvider`: si `location.pathname` empieza por `/admin`, pinta `children` sin contexto y sin cargar el estudio.
  - `useSesion()` añade `superadmin: boolean` (RPC `es_superadmin`) y `error: boolean`. `error` es true si alguna de las RPC de la sesión devuelve `error`; en ese caso no se decide nada más.
  - `Panel`: si `sesion.error`, muestra «No se pudo comprobar tu cuenta», el texto «Revisa la conexión y vuelve a intentarlo.» y un botón «Reintentar» (`location.reload()`). Así ya no sale «cuenta de otro estudio».
  - `<Admin>` en `admin.tsx`:
    - si `subdominioDe(location.hostname)` da un estudio → «El panel de Calco está en calco.app/admin/»;
    - sin sesión → el `<Login>` del panel;
    - sesión sin superadmin → «Solo para la administración de Calco» y «Cerrar sesión», sin pedir nada más;
    - superadmin → cabecera «Calco», la lista de estudios (Task 7) y la sección «Avisos por Telegram» (`admin_telegram`), con un formulario de clave y usuario del bot que llama a `configurar_telegram`.
- `mock.js`:
  - cuenta `super@test` (`superadmin: true`, sin estudio);
  - `es_superadmin`, `admin_telegram` y `configurar_telegram` (apunta `TELEGRAM <body>`);
  - `POST /__fallar` con `{"rpc":"mi_estudio"}`: hace que esa RPC responda 503 hasta un `POST /__fallar` con `{}`.

- [ ] **Step 1: Prueba que falla** (`e2e.js`, nuevos casos):
  - con `/__fallar` en `mi_estudio`, entrar como `ana@test` en `/panel/?estudio=demo` muestra «No se pudo comprobar tu cuenta» y no «otro estudio»;
  - `/admin/` como `ana@test` → «Solo para la administración de Calco»;
  - `/admin/?estudio=demo` → «calco.app/admin»;
  - `/admin/` como `super@test`: se ven «Estudios» y «Avisos por Telegram»;
  - guardar el bot apunta `TELEGRAM` con `"p_usuario"`.
  - La comprobación final «0 errores en la consola» no cuenta el 503 provocado (se filtra por URL).
- [ ] **Step 2:** `npm run build && (node pruebas/mock.js out &) && node pruebas/e2e.js` → FALLO.
- [ ] **Step 3:** Implementa.
- [ ] **Step 4:** Build + e2e → OK; `npx tsc --noEmit` y `npx eslint src` limpios.
- [ ] **Step 5:** Commit: `Calco: /admin/ solo para superadmin, Telegram y error de red en la sesión`.

### Task 7: Lista de estudios, cuota y alta en `/admin/`

**Files:**
- Create: `calco/src/app/admin/estudios.tsx`, `calco/src/app/admin/alta.tsx`
- Modify: `calco/src/app/admin/admin.tsx`, `calco/pruebas/mock.js`, `calco/pruebas/e2e.js`

**Interfaces:**
- Consumes: `admin_estudios`, `admin_estudio_guardar`, `admin_tatuador_baja` (Task 2); `admin_crear_estudio`, `admin_tatuador_alta` y la función `cuentas` (`supabase().functions.invoke('cuentas', { body })`) (Task 3); `euros()` de `src/lib/dinero.ts`.
- Produces:
  - `<Estudios>`:
    - un selector de mes (por defecto el actual) y una tarjeta por estudio con:
      - nombre, `subdominio.calco.app` y la etiqueta Activo/Inactivo;
      - «N tatuadores facturables · 39,00 €» (sin IVA);
      - notas.
    - Al final, el total del mes.
    - «Editar» abre subdominio, activo y notas → `admin_estudio_guardar`. Errores: `23505` → «Ese subdominio ya lo usa otro estudio», `23514` → «Subdominio no válido o reservado».
    - Lista de tatuadores con alta y baja, «Dar de baja» (fecha, por defecto hoy) → `admin_tatuador_baja`, y «Añadir tatuador» (nombre y slug, y correo opcional para crearle la cuenta).
    - «Añadir cuenta» (correo y rol `responsable` o `recepcion`).
    - Cada contraseña creada se muestra una vez, en un bloque copiable: «Contraseña provisional de <correo>: <clave>. Cámbiala al entrar.».
    - Enlaces «Exportar y borrar» (Task 9) y «Entrar en soporte» (solo si `soporte_hasta > now`, Task 8).
  - `<Alta>` («Nuevo estudio»): subdominio, nombre, ciudad, región, teléfono, tatuadores (nombre, slug y correo opcional, varias filas) y correo del responsable. Al enviar:
    1. `admin_crear_estudio`;
    2. `admin_tatuador_alta` por cada tatuador;
    3. `cuentas` `crear` por cada correo;
    4. `admin_estudio_guardar(…, activo = true, …)`.
    - Si un paso falla, se para, enseña qué falta y deja el estudio inactivo en la lista para completarlo desde allí.
- `mock.js`: `admin_estudios` devuelve demo (2 facturables, 2900), otro (1, 1900) y `cerrado` (inactivo, 0, 0). Apunta (`ADMIN <rpc> <body>`) y responde a las demás RPC de admin y a `POST /functions/v1/cuentas`, que responde `{email, clave:'Provisional2345'}`. Con `subdominio:'otro'`, `admin_estudio_guardar` responde `409 {code:'23505'}`.

- [ ] **Step 1: Prueba que falla** (`e2e.js`, como `super@test` en `/admin/`):
  - se ven «Estudio Demo», «2 tatuadores facturables · 29,00 €» y el total «48,00 €»;
  - editar demo con subdominio `otro` → «Ese subdominio ya lo usa otro estudio»;
  - desactivar demo apunta `admin_estudio_guardar` con `"p_activo":false`;
  - alta de «Nuevo» con 2 tatuadores (uno con correo) y un responsable:
    - en el registro, en este orden: `admin_crear_estudio`, 2× `admin_tatuador_alta`, 2× `CUENTAS` y `admin_estudio_guardar` con `"p_activo":true`;
    - en pantalla, «Contraseña provisional de» dos veces.
  - Captura del móvil en `S/admin.png`.
- [ ] **Step 2:** Build + e2e → FALLO.
- [ ] **Step 3:** Implementa (diseño con la skill `impeccable`, con los mismos tokens que el panel).
- [ ] **Step 4:** Build + e2e → OK; `tsc` y `eslint` limpios.
- [ ] **Step 5:** Commit: `Calco: lista de estudios con cuota y alta de estudios en el panel de Calco`.

### Task 8: Soporte y cuentas de recepción en el panel del estudio

**Files:**
- Create: `calco/src/app/panel/soporte.tsx`, `calco/src/app/panel/cuentas.tsx`
- Modify:
  - `calco/src/app/panel/panel.tsx`: modo soporte;
  - `calco/src/app/panel/ajustes-estudio.tsx`: monta `<PermisoSoporte>` y `<CuentasEstudio>` en Ajustes del responsable;
  - `calco/src/app/admin/estudios.tsx`: enlace «Entrar en soporte»;
  - `calco/pruebas/mock.js`;
  - `calco/pruebas/e2e.js`.

**Interfaces:**
- Consumes: `soporte_permitir`, `soporte_entrar`, `soporte_entradas`, `estudios.soporte_hasta` (Task 4); `cuentas_estudio` y la función `cuentas` (Task 3); `useSesion().superadmin` (Task 6).
- Produces:
  - `<PermisoSoporte>`:
    - sin permiso: «Permitir acceso de soporte (48 h)»;
    - con permiso: «Calco puede ver tu panel hasta el <día> a las <hh:mm>» y «Retirar permiso».
    - Debajo, «Entradas de soporte»: correo y fecha de cada fila de `soporte_entradas`, de la más nueva a la más antigua, o «Nadie ha entrado».
  - `<CuentasEstudio>`: la lista de `cuentas_estudio` (correo, rol y tatuador).
    - «Añadir cuenta de recepción» (correo) → `cuentas` `crear` con `rol:'recepcion'`, y se muestra la contraseña provisional.
    - «Quitar» solo en las filas de recepción → `cuentas` `quitar`, con confirmación.
  - `Panel`: si `sesion.estudioId !== estudio.id` y `sesion.superadmin`, llama una vez a `soporte_entrar(estudio.id)`, con un `useRef` para que no se repita.
    - Si da fecha, pinta el `Mostrador` con `responsable={false}` y una banda fija: «Modo soporte de Calco · solo lectura · hasta <hh:mm>».
    - Si da null: «<Estudio> no ha dado permiso de soporte», con el texto «El responsable lo activa en Ajustes durante 48 h.».
  - Enlace «Entrar en soporte»: `/panel/?estudio=<sub>` en `localhost`; si no, `https://<sub>.calco.app/panel/`.
- `mock.js`: estado `SOPORTE = {hasta: null, entradas: []}` con `soporte_permitir`, `soporte_entrar` (apunta `SOPORTE ENTRA`), `GET soporte_entradas` y `estudios.soporte_hasta`. Con soporte vigente, `super@test` ve las filas de demo en `GET`. `cuentas_estudio` de demo devuelve `resp@test`, `ana@test` y `recepcion@test`.

- [ ] **Step 1: Prueba que falla** (`e2e.js`):
  - `super@test` en `/panel/?estudio=demo` sin permiso: «no ha dado permiso de soporte» y ninguna petición a `reservas`;
  - `resp@test` → Ajustes:
    - «Permitir acceso de soporte» → se ve «Calco puede ver tu panel hasta»;
    - «Añadir cuenta de recepción» con `nueva@test` → `CUENTAS` con `"rol":"recepcion"` y «Contraseña provisional»;
    - solo la fila de `recepcion@test` tiene «Quitar».
  - `super@test` otra vez:
    - se ven «Modo soporte de Calco» y «Agenda de Ana»;
    - en el registro hay un solo `SOPORTE ENTRA`.
  - `resp@test` → Ajustes:
    - en «Entradas de soporte» sale `super@test`;
    - «Retirar permiso» → `super@test` vuelve a ver «no ha dado permiso».
- [ ] **Step 2:** Build + e2e → FALLO.
- [ ] **Step 3:** Implementa.
- [ ] **Step 4:** Build + e2e → OK; `tsc` y `eslint` limpios.
- [ ] **Step 5:** Commit: `Calco: permiso de soporte y cuentas de recepción en el panel del estudio`.

### Task 9: Exportar y borrar un estudio desde `/admin/`

**Files:**
- Create:
  - `calco/src/lib/csv.ts`;
  - `calco/pruebas/csv.test.mjs` (`.mjs`: fuera del `tsc` de Next; importa `../src/lib/csv.ts`);
  - `calco/src/app/admin/exportar/page.tsx`;
  - `calco/src/app/admin/exportar/exportar.tsx`.
- Modify:
  - `calco/src/app/panel/consentimiento/documento.tsx`: separa la hoja en `export function HojaConsentimiento({ doc, estudio }: { doc: Firmado; estudio: Estudio })`, que pinta lo mismo que ahora; `Documento` la usa y `Firmado` se exporta;
  - `calco/package.json`: `test:unidad` añade `pruebas/csv.test.mjs`;
  - `calco/pruebas/mock.js`;
  - `calco/pruebas/e2e.js`.

**Interfaces:**
- Consumes: `exportar_estudio`, `manejar` `borrar_estudio` vía la función `cuentas` (Task 5); `HojaConsentimiento`.
- Produces:
  - `aCsv(filas: Record<string, unknown>[], columnas: [clave: string, titulo: string][]): string`:
    - separador `;` y fin de línea `\r\n`, con una cabecera de títulos;
    - entre comillas los valores con `;`, `"` o saltos, con `"` doblada;
    - un valor que empieza por `= + - @` lleva delante `'` (fórmulas en Excel);
    - `null` se escribe como vacío.
    - La descarga añade el BOM `﻿` y los importes salen en euros con coma (`12,50`).
  - `/admin/exportar/?e=<estudio_id>`, solo para el superadmin (igual que la Task 6):
    - si `exportar_estudio` da `55000` → «Desactiva el estudio antes de exportarlo»;
    - si no, tres botones: `citas-<sub>.csv`, `clientes-<sub>.csv` y `pagos-<sub>.csv`;
    - «Consentimientos firmados (N)» pinta cada `HojaConsentimiento`, con `break-after: page` entre hojas, y «Imprimir / Guardar PDF» (`window.print()`);
    - «Borrar estudio»:
      - texto «Se borran todos los datos, fotos y cuentas de <nombre>. No se puede deshacer. Calco guarda los datos 90 días tras la baja: borra después de entregar la exportación.»;
      - un campo «Escribe <subdominio> para confirmar», con el botón desactivado hasta que el texto coincida exacto;
      - al pulsar, `cuentas` `borrar_estudio` → «Estudio borrado: N fotos y M cuentas», y vuelve a la lista.
- `mock.js`:
  - `exportar_estudio`: para `cerrado` devuelve 2 reservas, 1 cliente cuyo nombre empieza por `=`, 1 pago y 2 consentimientos (con los datos del `CONS[0]` actual); para demo responde `400 {code:'55000'}`.
  - La función `cuentas` con `accion:'borrar_estudio'` apunta `BORRAR <body>` y responde `{fotos:3, cuentas:2}`.

- [ ] **Step 1: Pruebas que fallan.** `csv.test.mjs`:
  - `aCsv([{a:'x;y', b:null}], [['a','A'],['b','B']])` → `'A;B\r\n"x;y";'`;
  - las comillas se doblan (`'di "hola"'` → `"di ""hola"""`);
  - `'=1+1'` → `'=1+1` con la comilla simple delante.

  `e2e.js`, como `super@test`:
  - `/admin/exportar/?e=<demo>` → «Desactiva el estudio antes de exportarlo»;
  - con `cerrado`:
    - la descarga de `citas-cerrado.csv` tiene 3 líneas y empieza por el BOM;
    - `clientes-cerrado.csv` contiene `'=`;
    - «Consentimientos firmados (2)»;
    - `page.pdf()` produce más de 10 000 bytes y el texto de la página contiene «Lucía Pérez Gil».
  - Borrar:
    - el botón está desactivado con `CERRADO`;
    - con `cerrado` se activa;
    - en el registro hay `BORRAR` con `"confirmacion":"cerrado"`;
    - se ve «Estudio borrado: 3 fotos y 2 cuentas».
- [ ] **Step 2:** `npm run test:unidad`, build + e2e → FALLO.
- [ ] **Step 3:** Implementa.
- [ ] **Step 4:** `npm run test:unidad`, build + e2e → OK; `tsc` y `eslint` limpios; el recorrido de la Task 6 del plan 1 que abre `/panel/consentimiento/?id=k1` sigue dando OK.
- [ ] **Step 5:** Commit: `Calco: exportación y borrado de un estudio desde el panel de Calco`.

### Task 10: Cierre del plan 2

- [ ] **Step 1:** Todo a la vez:
  - `bash supabase/tests/correr.sh`;
  - `npm run test:unidad`;
  - `npm run build`;
  - `node pruebas/mock.js out &` y `node pruebas/e2e.js`;
  - `npx tsc --noEmit`;
  - `npx eslint src`.

  Esperado: ningún FALLO y ningún error.
- [ ] **Step 2:** README de `calco/` al día:
  - `/admin/` en local (`super@test`);
  - la Edge Function `cuentas` y sus secretos;
  - cómo se da el primer superadmin: `insert into superadmins (user_id) select id from auth.users where email = …`, en el SQL Editor;
  - qué queda para los planes 3 y 4.

  Al final de este plan, la lista «Pendientes» queda sin la parte del plan 2.
- [ ] **Step 3:** Revisión de toda la rama con el subagente `code-reviewer`. Puntos:
  - que el superadmin no pueda leer datos de clientes fuera del soporte vigente o de la exportación de un estudio inactivo;
  - que el responsable no pueda crear tatuadores ni cuentas de otro estudio;
  - que el borrado no toque otros estudios.
- [ ] **Step 4:** Commit y push a `claude/loving-clarke-npz5ab`. Borra `out/` antes.

---

## Decisiones de este plan (revisables)

- **Soporte = solo lectura y en el panel del estudio.** El superadmin entra en `<sub>.calco.app/panel/` con su cuenta. Las políticas le dejan leer si el permiso está vigente **y** ha registrado su entrada después de activarse ese permiso. Así no se puede leer nada sin dejar rastro. No puede escribir.
- **El superadmin solo exporta estudios inactivos.** Así no se salta la regla de «no lee datos de clientes».
- **Los estudios nuevos nacen inactivos**, y el alta los activa al final. Si el alta se corta a medias, no queda una web pública incompleta.
- **Tatuador de baja:** el superadmin pone la fecha de baja (puede ser futura). No se borra ni se le quita la cuenta: `mi_tatuador()` deja de reconocerlo desde ese día y deja de salir en la web. Su cuenta de acceso se quita aparte, con «Quitar» (la función `cuentas`, que también borra sus avisos push).
- **PDF de consentimientos con el navegador** (hoja imprimible y `window.print()`), sin librería nueva. El e2e lo comprueba con `page.pdf()`.
- **Storage se borra desde la Edge Function**, con la API de Storage y `service_role`, no con `delete from storage.objects`: Supabase no deja borrar ahí los archivos de verdad.
