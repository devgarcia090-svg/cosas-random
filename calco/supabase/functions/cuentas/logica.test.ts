// npm run test:unidad (node:test, sin dependencias). Deps falsas que apuntan cada llamada.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { claveTemporal, manejar, permiso, type Deps, type Quien, type Rol } from './logica.ts';

const respA: Quien = { superadmin: false, estudio: 'A', responsable: true };
const recepA: Quien = { superadmin: false, estudio: 'A', responsable: false };
const superadmin: Quien = { superadmin: true, estudio: null, responsable: false };
const crear = (estudio_id: string, rol: Rol, tatuador_id?: string) =>
  ({ accion: 'crear', estudio_id, email: 'x@test', rol, ...(tatuador_id ? { tatuador_id } : {}) }) as const;

type Opciones = {
  quien?: Quien | null;
  miembros?: Record<string, { estudio_id: string; rol: Rol }>;
  crear?: { id: string } | { error: string };
  vincular?: string | null;
};
function falsas(o: Opciones = {}) {
  const llamadas: unknown[][] = [];
  const d: Deps = {
    quien: async () => (o.quien === undefined ? respA : o.quien),
    miembro: async (id) => o.miembros?.[id] ?? null,
    crearUsuario: async (email, clave) => (llamadas.push(['crearUsuario', email, clave]), o.crear ?? { id: 'u-nuevo' }),
    borrarUsuario: async (id) => void llamadas.push(['borrarUsuario', id]),
    vincular: async (f) => (llamadas.push(['vincular', f]), o.vincular ?? null),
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
test('crear: si falla el vínculo, borra el usuario nuevo → 400', async () => {
  const { d, llamadas } = falsas({ vincular: 'violates foreign key' });
  const r = await manejar({ accion: 'crear', estudio_id: 'A', email: 'b@test', rol: 'recepcion' }, d);
  assert.equal(r.status, 400);
  assert.deepEqual(llamadas.map((l) => l[0]), ['crearUsuario', 'vincular', 'borrarUsuario']);
  assert.deepEqual(llamadas[2], ['borrarUsuario', 'u-nuevo']);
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
