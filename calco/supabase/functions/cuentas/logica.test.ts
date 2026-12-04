// npm run test:unidad (node:test, sin dependencias). Deps falsas que apuntan cada llamada.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { claveTemporal, manejar, permiso, type Deps, type Quien, type Rol } from './logica.ts';

const respA: Quien = { id: 'u-resp', superadmin: false, estudio: 'A', responsable: true };
const recepA: Quien = { id: 'u-rec', superadmin: false, estudio: 'A', responsable: false };
const superadmin: Quien = { id: 'u-super', superadmin: true, estudio: null, responsable: false };
// Responsable de un estudio inactivo: mi_estudio() da null.
const respInactivo: Quien = { id: 'u-resp', superadmin: false, estudio: null, responsable: false };
const crear = (estudio_id: string, rol: Rol, tatuador_id?: string) =>
  ({ accion: 'crear', estudio_id, email: 'x@test', rol, ...(tatuador_id ? { tatuador_id } : {}) }) as const;

type Opciones = {
  quien?: Quien | null;
  miembros?: Record<string, { estudio_id: string; rol: Rol }>;
  crear?: { id: string } | { error: string };
  vincular?: string | null;
  superadmins?: string[];
  borrarFalla?: boolean;
  borrarBD?: { usuarios: string[] } | { error: string };
  borrarUsuarioFalla?: string[];
  carpetaFalla?: string[];
};
function falsas(o: Opciones = {}) {
  const llamadas: unknown[][] = [];
  const d: Deps = {
    quien: async () => (o.quien === undefined ? respA : o.quien),
    miembro: async (id) => o.miembros?.[id] ?? null,
    esSuperadmin: async (id) => (o.superadmins ?? []).includes(id),
    crearUsuario: async (email, clave) => (llamadas.push(['crearUsuario', email, clave]), o.crear ?? { id: 'u-nuevo' }),
    borrarUsuario: async (id) => {
      llamadas.push(['borrarUsuario', id]);
      if (o.borrarFalla || o.borrarUsuarioFalla?.includes(id)) throw new Error('auth caído');
    },
    vincular: async (f) => (llamadas.push(['vincular', f]), o.vincular ?? null),
    borrarEstudioBD: async (id, confirmacion) => (llamadas.push(['borrarEstudioBD', id, confirmacion]), o.borrarBD ?? { usuarios: [] }),
    borrarCarpeta: async (bucket, prefijo) => {
      llamadas.push(['borrarCarpeta', bucket, prefijo]);
      if (o.carpetaFalla?.includes(bucket)) throw new Error('storage caído');
      return bucket === 'galeria' ? 2 : 3;
    },
  };
  return { d, llamadas };
}

// ------------------------------------------------------------------ permiso --
test('permiso: el responsable de A crea recepción en A', () => assert.equal(permiso(respA, crear('A', 'recepcion')), null));
test('permiso: el responsable no crea tatuadores ni responsables', () => {
  assert.equal(permiso(respA, crear('A', 'tatuador', 't1')), 'Solo Calco da de alta tatuadores y responsables');
  assert.equal(permiso(respA, crear('A', 'responsable')), 'Solo Calco da de alta tatuadores y responsables');
});
test('permiso: el responsable de A no crea en B', () =>
  assert.equal(permiso(respA, crear('B', 'recepcion')), 'Esa cuenta es de otro estudio'));
test('permiso: recepción o tatuador de A no gestionan cuentas', () =>
  assert.equal(permiso(recepA, crear('A', 'recepcion')), 'Solo el responsable del estudio gestiona cuentas'));
test('permiso: el superadmin, cualquier cosa', () => {
  assert.equal(permiso(superadmin, crear('B', 'tatuador', 't1')), null);
  assert.equal(permiso(superadmin, crear('A', 'responsable')), null);
  assert.equal(permiso(superadmin, { accion: 'quitar', user_id: 'u' }, { estudio_id: 'B', rol: 'responsable' }), null);
});
test('manejar: sin sesión → 401', async () => {
  const { d, llamadas } = falsas({ quien: null });
  assert.equal((await manejar(crear('A', 'recepcion'), d)).status, 401);
  assert.deepEqual(llamadas, []);
});

// ------------------------------------------------------------------- quitar --
const miembros = {
  rec: { estudio_id: 'A', rol: 'recepcion' as const },
  tatA: { estudio_id: 'A', rol: 'tatuador' as const },
  'u-super': { estudio_id: 'A', rol: 'recepcion' as const }, // superadmin que además es recepción de A
  jefa: { estudio_id: 'A', rol: 'responsable' as const },
  recB: { estudio_id: 'B', rol: 'recepcion' as const },
};
test('quitar: el responsable quita una recepción de A', async () => {
  const { d, llamadas } = falsas({ miembros });
  assert.deepEqual(await manejar({ accion: 'quitar', user_id: 'rec' }, d), { status: 200, cuerpo: {} });
  assert.deepEqual(llamadas, [['borrarUsuario', 'rec']]);
});
test('quitar: el responsable no quita una responsable de A ni una recepción de B', async () => {
  const { d, llamadas } = falsas({ miembros });
  assert.equal((await manejar({ accion: 'quitar', user_id: 'jefa' }, d)).status, 403);
  assert.equal((await manejar({ accion: 'quitar', user_id: 'recB' }, d)).status, 403);
  assert.deepEqual(llamadas, []);
});

test('quitar: el responsable no quita un tatuador de A', async () => {
  const { d, llamadas } = falsas({ miembros });
  assert.deepEqual(await manejar({ accion: 'quitar', user_id: 'tatA' }, d),
    { status: 403, cuerpo: { error: 'Solo Calco quita cuentas de tatuadores y responsables' } });
  assert.deepEqual(llamadas, []);
});
test('quitar: una cuenta que no es de ningún estudio: responsable → 403, superadmin → 400', async () => {
  const resp = falsas({ miembros });
  assert.equal((await manejar({ accion: 'quitar', user_id: 'nadie' }, resp.d)).status, 403);
  const sup = falsas({ quien: superadmin, miembros });
  assert.equal((await manejar({ accion: 'quitar', user_id: 'nadie' }, sup.d)).status, 400);
  assert.deepEqual([...resp.llamadas, ...sup.llamadas], []);
});
test('quitar: recepción o tatuador no quitan cuentas', async () => {
  const { d, llamadas } = falsas({ quien: recepA, miembros });
  assert.equal((await manejar({ accion: 'quitar', user_id: 'rec' }, d)).status, 403);
  assert.deepEqual(llamadas, []);
});
test('quitar: nadie quita la cuenta de un superadmin, aunque sea miembro de un estudio', async () => {
  const resp = falsas({ miembros, superadmins: ['u-super'] });
  assert.deepEqual(await manejar({ accion: 'quitar', user_id: 'u-super' }, resp.d),
    { status: 403, cuerpo: { error: 'Esa cuenta es de la administración de Calco' } });
  const otro = falsas({ quien: { ...superadmin, id: 'u-super2' }, miembros, superadmins: ['u-super', 'u-super2'] });
  assert.equal((await manejar({ accion: 'quitar', user_id: 'u-super' }, otro.d)).status, 403);
  assert.deepEqual([...resp.llamadas, ...otro.llamadas], []);
});
test('quitar: nadie quita su propia cuenta', async () => {
  const sup = falsas({ quien: superadmin, miembros, superadmins: ['u-super'] });
  assert.deepEqual(await manejar({ accion: 'quitar', user_id: 'u-super' }, sup.d),
    { status: 403, cuerpo: { error: 'No puedes quitar tu propia cuenta' } });
  const resp = falsas({ miembros: { ...miembros, 'u-resp': { estudio_id: 'A', rol: 'responsable' } } });
  assert.equal((await manejar({ accion: 'quitar', user_id: 'u-resp' }, resp.d)).status, 403);
  assert.deepEqual([...sup.llamadas, ...resp.llamadas], []);
});
test('responsable de un estudio inactivo (estudio null) → 403', async () => {
  const { d, llamadas } = falsas({ quien: respInactivo, miembros });
  assert.equal((await manejar(crear('A', 'recepcion'), d)).status, 403);
  assert.equal((await manejar({ accion: 'quitar', user_id: 'rec' }, d)).status, 403);
  assert.deepEqual(llamadas, []);
});

// ------------------------------------------------------------ claveTemporal --
test('claveTemporal: 14 caracteres, con minúsculas, mayúsculas y cifras, sin 0Oo1lI', () => {
  for (let i = 0; i < 200; i++) {
    const c = claveTemporal();
    assert.equal(c.length, 14);
    assert.match(c, /[a-z]/);
    assert.match(c, /[A-Z]/);
    assert.match(c, /\d/);
    assert.doesNotMatch(c, /[0Oo1lI]/);
  }
  assert.notEqual(claveTemporal(), claveTemporal());
});

// -------------------------------------------------------------------- crear --
test('crear: correo en minúsculas y recortado, crea, vincula y devuelve la clave', async () => {
  const { d, llamadas } = falsas();
  const r = await manejar({ accion: 'crear', estudio_id: 'A', email: ' Nueva@Test ', rol: 'recepcion' }, d);
  assert.equal(r.status, 200);
  const clave = r.cuerpo.clave as string;
  assert.equal(clave.length, 14);
  assert.deepEqual(r.cuerpo, { email: 'nueva@test', clave });
  assert.deepEqual(llamadas, [
    ['crearUsuario', 'nueva@test', clave],
    ['vincular', { user_id: 'u-nuevo', estudio_id: 'A', rol: 'recepcion', tatuador_id: null }],
  ]);
});
test('crear: correo que ya tiene cuenta → 409 y no vincula', async () => {
  const { d, llamadas } = falsas({ crear: { error: 'existe' } });
  const r = await manejar({ accion: 'crear', estudio_id: 'A', email: 'ana@test', rol: 'recepcion' }, d);
  assert.deepEqual(r, { status: 409, cuerpo: { error: 'Ese correo ya tiene cuenta en Calco' } });
  assert.deepEqual(llamadas.map((l) => l[0]), ['crearUsuario']);
});
test('crear: si falla el vínculo, borra el usuario nuevo → 400 sin el error interno', async (t) => {
  const log = t.mock.method(console, 'error', () => {});
  const { d, llamadas } = falsas({ vincular: 'violates foreign key' });
  const r = await manejar({ accion: 'crear', estudio_id: 'A', email: 'b@test', rol: 'recepcion' }, d);
  assert.equal(r.status, 400);
  assert.doesNotMatch(String(r.cuerpo.error), /foreign/);
  assert.deepEqual(llamadas.map((l) => l[0]), ['crearUsuario', 'vincular', 'borrarUsuario']);
  assert.deepEqual(llamadas[2], ['borrarUsuario', 'u-nuevo']);
  assert.equal(log.mock.callCount(), 1);
});
test('crear: si además falla borrar el usuario, responde 400 igual y lo registra', async (t) => {
  const log = t.mock.method(console, 'error', () => {});
  const { d } = falsas({ vincular: 'violates foreign key', borrarFalla: true });
  const r = await manejar({ accion: 'crear', estudio_id: 'A', email: 'b@test', rol: 'recepcion' }, d);
  assert.equal(r.status, 400);
  assert.equal(log.mock.callCount(), 2);
});
test('crear: otro error de Auth → 400 sin el texto interno', async (t) => {
  t.mock.method(console, 'error', () => {});
  const { d, llamadas } = falsas({ crear: { error: 'Database error saving new user' } });
  const r = await manejar({ accion: 'crear', estudio_id: 'A', email: 'b@test', rol: 'recepcion' }, d);
  assert.equal(r.status, 400);
  assert.doesNotMatch(String(r.cuerpo.error), /Database/);
  assert.deepEqual(llamadas.map((l) => l[0]), ['crearUsuario']);
});
test('crear: tatuador sin tatuador_id → 400; recepción con tatuador_id → 400', async () => {
  const { d, llamadas } = falsas({ quien: superadmin });
  assert.equal((await manejar({ accion: 'crear', estudio_id: 'A', email: 't@test', rol: 'tatuador' }, d)).status, 400);
  assert.equal((await manejar({ accion: 'crear', estudio_id: 'A', email: 't@test', rol: 'recepcion', tatuador_id: 't1' }, d)).status, 400);
  assert.deepEqual(llamadas, []);
});
test('crear: el superadmin da de alta un tatuador', async () => {
  const { d, llamadas } = falsas({ quien: superadmin });
  const r = await manejar({ accion: 'crear', estudio_id: 'B', email: 't@test', rol: 'tatuador', tatuador_id: 't1' }, d);
  assert.equal(r.status, 200);
  assert.deepEqual(llamadas[1], ['vincular', { user_id: 'u-nuevo', estudio_id: 'B', rol: 'tatuador', tatuador_id: 't1' }]);
});
test('crear: el responsable pide un tatuador → 403 con el motivo', async () => {
  const { d, llamadas } = falsas();
  const r = await manejar({ accion: 'crear', estudio_id: 'A', email: 't@test', rol: 'tatuador', tatuador_id: 't1' }, d);
  assert.deepEqual(r, { status: 403, cuerpo: { error: 'Solo Calco da de alta tatuadores y responsables' } });
  assert.deepEqual(llamadas, []);
});
test('datos no válidos → 400', async () => {
  const { d } = falsas({ quien: superadmin });
  for (const c of [null, 'x', {}, { accion: 'otra' }, { accion: 'crear', estudio_id: 'A', email: 'sin-arroba', rol: 'recepcion' },
    { accion: 'crear', estudio_id: 'A', email: 'a@test', rol: 'jefe' }, { accion: 'quitar' }]) {
    assert.equal((await manejar(c, d)).status, 400, JSON.stringify(c));
  }
});

// ----------------------------------------------------------- borrar_estudio --
const borrarE = { accion: 'borrar_estudio', estudio_id: 'E', confirmacion: 'adios' };
test('borrar_estudio: el responsable → 403 y no toca nada', async () => {
  const { d, llamadas } = falsas();
  assert.equal((await manejar(borrarE, d)).status, 403);
  assert.deepEqual(llamadas, []);
});
test('borrar_estudio: si la base de datos falla → 400 y no toca Storage ni cuentas', async (t) => {
  const log = t.mock.method(console, 'error', () => {});
  const { d, llamadas } = falsas({ quien: superadmin, borrarBD: { error: 'Escribe el subdominio exacto' } });
  const r = await manejar(borrarE, d);
  assert.equal(r.status, 400);
  assert.equal(typeof r.cuerpo.error, 'string');
  assert.deepEqual(llamadas, [['borrarEstudioBD', 'E', 'adios']]);
  assert.equal(log.mock.callCount(), 1);
});
test('borrar_estudio: borra la base de datos, después cada cuenta y al final las dos carpetas', async () => {
  const { d, llamadas } = falsas({ quien: superadmin, borrarBD: { usuarios: ['u1', 'u2'] } });
  assert.deepEqual(await manejar(borrarE, d), { status: 200, cuerpo: { fotos: 5, cuentas: 2, pendiente: [] } });
  assert.deepEqual(llamadas, [
    ['borrarEstudioBD', 'E', 'adios'],
    ['borrarUsuario', 'u1'],
    ['borrarUsuario', 'u2'],
    ['borrarCarpeta', 'referencias', 'E/'],
    ['borrarCarpeta', 'galeria', 'E/'],
  ]);
});
test('borrar_estudio: si falla una cuenta, sigue con las demás y con Storage, y la deja pendiente', async (t) => {
  const log = t.mock.method(console, 'error', () => {});
  const { d, llamadas } = falsas({ quien: superadmin, borrarBD: { usuarios: ['u1', 'u2'] }, borrarUsuarioFalla: ['u1'] });
  assert.deepEqual(await manejar(borrarE, d), { status: 200, cuerpo: { fotos: 5, cuentas: 1, pendiente: ['cuenta u1'] } });
  assert.deepEqual(llamadas.map((l) => l.slice(0, 2)), [
    ['borrarEstudioBD', 'E'], ['borrarUsuario', 'u1'], ['borrarUsuario', 'u2'],
    ['borrarCarpeta', 'referencias'], ['borrarCarpeta', 'galeria'],
  ]);
  assert.ok(log.mock.calls.some((c) => (c.arguments as unknown[]).includes('E')));
});
test('borrar_estudio: si falla una carpeta, sigue con la otra y la deja pendiente', async (t) => {
  t.mock.method(console, 'error', () => {});
  const { d, llamadas } = falsas({ quien: superadmin, borrarBD: { usuarios: ['u1'] }, carpetaFalla: ['referencias'] });
  assert.deepEqual(await manejar(borrarE, d), { status: 200, cuerpo: { fotos: 2, cuentas: 1, pendiente: ['referencias/E/'] } });
  assert.deepEqual(llamadas.at(-1), ['borrarCarpeta', 'galeria', 'E/']);
});
test('borrar_estudio: la confirmación llega sin recortar a la base de datos', async (t) => {
  t.mock.method(console, 'error', () => {});
  const { d, llamadas } = falsas({ quien: superadmin, borrarBD: { error: '22023' } });
  await manejar({ ...borrarE, confirmacion: ' adios' }, d);
  assert.deepEqual(llamadas[0], ['borrarEstudioBD', 'E', ' adios']);
});
test('borrar_estudio: sin estudio o sin confirmación → 400', async () => {
  const { d, llamadas } = falsas({ quien: superadmin });
  assert.equal((await manejar({ accion: 'borrar_estudio', confirmacion: 'adios' }, d)).status, 400);
  assert.equal((await manejar({ accion: 'borrar_estudio', estudio_id: 'E' }, d)).status, 400);
  assert.deepEqual(llamadas, []);
});
