import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalize, matches, letterHint } from '../src/js/text.js';
import { ACERTIJOS, acertijoDe, generarHistoria, enumerar, final } from '../src/js/story.js';

test('el final cambia según haya un tesoro o varios', () => {
  const uno = final('Pacuno', 1).join(' ');
  assert.match(uno, /Pacuno/);
  assert.doesNotMatch(uno, /premios|completo/);
  assert.match(final('Pacuno', 3).join(' '), /cobrar los premios/);
  assert.match(final('', 1).join(' '), /quien dirigió la misión/);
});

test('normalize ignora mayúsculas, tildes, signos y artículos', () => {
  assert.equal(normalize('  El MAÍZ!! '), 'maiz');
  assert.equal(normalize('Una sombra'), 'sombra');
  assert.equal(normalize('¿¡...!?'), '');
  assert.equal(normalize(null), '');
});

test('matches acepta la respuesta sola o dentro de una frase', () => {
  assert.ok(matches('choclo', ['choclo', 'maíz']));
  assert.ok(matches('Es el CHOCLO', ['choclo']));
  assert.ok(matches('maiz', ['maíz']));
  assert.ok(matches('5 minutos', ['5', 'cinco']));
  assert.ok(matches('Cinco', ['5', 'cinco']));
});

test('matches rechaza respuestas vacías o parecidas pero distintas', () => {
  assert.ok(!matches('', ['choclo']));
  assert.ok(!matches('   ', ['choclo']));
  assert.ok(!matches('15', ['5', 'cinco']));
  assert.ok(!matches('chocolate', ['choclo']));
  assert.ok(!matches('algo', ['']));
});

test('letterHint da primera letra y largo, o avisa que es un número', () => {
  assert.equal(letterHint('choclo'), 'Empieza con «C» y tiene 6 letras.');
  assert.equal(letterHint('5'), 'La respuesta es un número.');
  assert.equal(letterHint(''), '');
});

test('cada acertijo del banco se resuelve con su primera respuesta', () => {
  const ids = new Set();
  for (const a of ACERTIJOS) {
    assert.ok(a.texto.length > 10, a.id);
    assert.ok(matches(a.respuestas[0], a.respuestas), a.id);
    ids.add(a.id);
  }
  assert.equal(ids.size, ACERTIJOS.length, 'ids repetidos');
});

test('acertijoDe elige el propio, el del banco o uno por defecto', () => {
  const propio = { acertijo: { texto: '¿Qué tengo en el bolsillo?', respuestas: ['nada'] } };
  assert.equal(acertijoDe(propio, 0).texto, '¿Qué tengo en el bolsillo?');
  assert.equal(acertijoDe({ acertijo: { id: 'mate' } }, 0).id, 'mate');
  assert.equal(acertijoDe({ acertijo: { id: 'no-existe' } }, 1).id, ACERTIJOS[1].id);
  assert.equal(acertijoDe({}, ACERTIJOS.length).id, ACERTIJOS[0].id);
});

test('enumerar une nombres con comas y con «y» o «e»', () => {
  assert.equal(enumerar([]), '');
  assert.equal(enumerar(['Ana']), 'Ana');
  assert.equal(enumerar(['Ana', 'Beto']), 'Ana y Beto');
  assert.equal(enumerar(['Ana', ' Beto ', '', 'Inés']), 'Ana, Beto e Inés');
});

test('la historia se arma con los nombres y la cantidad de tesoros', () => {
  const h = generarHistoria({ exploradores: ['Mateo', 'Lola'], tesoros: 3 });
  assert.equal(h.split('\n\n').length, 3);
  assert.match(h, /tres partes/);
  assert.match(h, /Mateo y Lola: el rastreador/);
  const sola = generarHistoria({ tesoros: 1 });
  assert.match(sola, /escondió su tesoro en esta chacra/);
  assert.match(sola, /El rastreador/);
});
