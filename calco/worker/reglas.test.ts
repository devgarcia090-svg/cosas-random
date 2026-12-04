// npm run test:worker (node:test, sin dependencias).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { colorTema, manifiesto, metadatos, rutaReal, type EstudioPublico } from './reglas.ts';
import { subdominioDe } from '../src/lib/subdominio.ts';

const demo: EstudioPublico = {
  subdominio: 'demo', nombre: 'Estudio Demo', nombre_corto: 'Demo', ciudad: 'Madrid', logo: null, color_principal: null,
  tatuadores: [{ slug: 'ana', nombre: 'Ana', estilo: 'Fine line' }, { slug: 'leo', nombre: 'Leo', estilo: null }],
};
// Lo que existe en out/: todo menos las carpetas de los tatuadores de demo.
const existe = (p: string) => !demo.tatuadores.some((t) => p === `/${t.slug}/index.html`);

test('rutaReal: /ana/ es la página del tatuador', () => assert.equal(rutaReal('/ana/', existe), '/tatuador/'));
test('rutaReal: las rutas reales no cambian', () => {
  assert.equal(rutaReal('/panel/', existe), '/panel/');
  assert.equal(rutaReal('/', existe), '/');
  assert.equal(rutaReal('/panel/qr/', existe), '/panel/qr/');
});
test('rutaReal: /_next/x.js no cambia', () => assert.equal(rutaReal('/_next/x.js', existe), '/_next/x.js'));
test('rutaReal: un slug de otro estudio no es la página del tatuador (Pages da 404)', () =>
  assert.equal(rutaReal('/rita/', existe), '/rita/'));

test('metadatos: la agenda de Ana lleva su nombre y el del estudio', () => {
  const m = metadatos(demo, '/ana/');
  assert.match(m.title, /Ana/);
  assert.match(m.title, /Estudio Demo/);
  assert.match(m.description, /Fine line/);
});
test('metadatos: portada, imagen e icono por defecto', () => {
  const m = metadatos(demo, '/');
  assert.match(m.title, /Estudio Demo/);
  assert.equal(m.image, 'https://demo.calco.app/og.jpg');
  assert.equal(m.icon, '/icon.png');
});
test('metadatos: con logo, el logo es la imagen y el icono', () => {
  const m = metadatos({ ...demo, logo: 'https://x.supabase.co/logo.png' }, '/leo/');
  assert.equal(m.image, 'https://x.supabase.co/logo.png');
  assert.equal(m.icon, 'https://x.supabase.co/logo.png');
});

test('manifiesto: nombre corto y color del estudio', () => {
  const m = manifiesto({ ...demo, color_principal: '#ff0055' }) as Record<string, unknown>;
  assert.equal(m.short_name, demo.nombre_corto);
  assert.equal(m.name, demo.nombre);
  assert.equal(m.theme_color, '#ff0055');
  assert.ok(Array.isArray(m.icons) && m.icons.length > 0);
});
test('colorTema: el del estudio o el oscuro por defecto, igual que el manifiesto', () => {
  assert.equal(colorTema(demo), '#0d0c11');
  assert.equal(colorTema({ ...demo, color_principal: '#ff0055' }), '#ff0055');
  assert.equal((manifiesto(demo) as Record<string, unknown>).theme_color, colorTema(demo));
});
test('manifiesto: sin nombre corto, el nombre', () =>
  assert.equal((manifiesto({ ...demo, nombre_corto: '' }) as Record<string, unknown>).short_name, 'Estudio Demo'));

test('subdominioDe: DEMO.calco.app es demo', () => assert.equal(subdominioDe('DEMO.calco.app'), 'demo'));
test('subdominioDe: www.demo.calco.app no es ningún estudio', () => assert.equal(subdominioDe('www.demo.calco.app'), null));
test('subdominioDe: www y calco.app pasan sin estudio', () => {
  assert.equal(subdominioDe('www.calco.app'), null);
  assert.equal(subdominioDe('calco.app'), null);
});
