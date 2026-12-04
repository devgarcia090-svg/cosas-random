// aCsv: CSV con «;» para Excel en español (`npm run test:unidad`).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aCsv } from '../src/lib/csv.ts';

test('cabecera, «;» entre comillas y null vacío', () => {
  assert.equal(aCsv([{ a: 'x;y', b: null }], [['a', 'A'], ['b', 'B']]), 'A;B\r\n"x;y";');
});

test('las comillas se doblan y los saltos van entre comillas', () => {
  assert.equal(aCsv([{ a: 'di "hola"' }, { a: 'dos\nlíneas' }], [['a', 'A']]), 'A\r\n"di ""hola"""\r\n"dos\nlíneas"');
});

test('una fórmula lleva delante una comilla simple', () => {
  assert.equal(aCsv([{ a: '=1+1' }, { a: '+34 600' }, { a: '-2' }, { a: '@x' }, { a: 12 }], [['a', 'A']]), "A\r\n'=1+1\r\n'+34 600\r\n'-2\r\n'@x\r\n12");
});

test('también si empieza por tabulador o \\r', () => {
  assert.equal(aCsv([{ a: '\t=1' }, { a: '\r=1' }], [['a', 'A']]), "A\r\n'\t=1\r\n\"'\r=1\"");
});
