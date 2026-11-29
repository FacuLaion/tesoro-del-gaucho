import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hayQueRecargar } from '../src/js/actualizar.js';

test('no recarga si no se pudo consultar o si la misión no cambió', () => {
  assert.equal(hayQueRecargar(null, 100, null), false);
  assert.equal(hayQueRecargar(100, 100, null), false);
});

test('recarga cuando la misión cambió, aunque el reloj del director atrase', () => {
  assert.equal(hayQueRecargar(200, 100, null), true);
  assert.equal(hayQueRecargar(50, 100, null), true);
  assert.equal(hayQueRecargar(300, 100, '200'), true);
});

test('recarga una sola vez por versión para no entrar en un bucle', () => {
  assert.equal(hayQueRecargar(200, 100, '200'), false);
});
