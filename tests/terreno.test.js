import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aLocal, cascoConvexo, dentro, ejeLargo, prepararTerreno, celdasCerca } from '../src/js/terreno.js';

const M = 111195;
const base = { lat: -34.6, lng: -56.2 };
const mover = (norte, este) => ({
  lat: base.lat + norte / M,
  lng: base.lng + este / (M * Math.cos((base.lat * Math.PI) / 180)),
});
// Chacra de 40 m de frente (este-oeste) por 160 m de fondo (norte-sur).
const chacra = [mover(0, 0), mover(0, 40), mover(160, 40), mover(160, 0)];

test('aLocal convierte a metros al este y al norte', () => {
  const p = aLocal(base, mover(160, 40));
  assert.ok(Math.abs(p.x - 40) < 0.01);
  assert.ok(Math.abs(p.y - 160) < 0.01);
});

test('cascoConvexo descarta los puntos interiores', () => {
  const casco = cascoConvexo([{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 4 }, { x: 0, y: 4 }, { x: 2, y: 2 }, { x: 1, y: 3 }]);
  assert.equal(casco.length, 4);
  assert.ok(!casco.some((p) => p.x === 2 && p.y === 2));
});

test('dentro distingue adentro y afuera del polígono', () => {
  const cuadrado = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }];
  assert.ok(dentro(cuadrado, { x: 5, y: 5 }));
  assert.ok(!dentro(cuadrado, { x: 15, y: 5 }));
  assert.ok(!dentro(cuadrado, { x: 5, y: -1 }));
});

test('ejeLargo encuentra el lado largo y nunca deja el norte hacia abajo', () => {
  const nortesur = [{ x: 0, y: 0 }, { x: 40, y: 0 }, { x: 40, y: 160 }, { x: 0, y: 160 }];
  const esteoeste = [{ x: 0, y: 0 }, { x: 160, y: 0 }, { x: 160, y: 40 }, { x: 0, y: 40 }];
  assert.equal(ejeLargo(nortesur), 90);
  assert.equal(ejeLargo(esteoeste), 0);
  const girado = nortesur.map((p) => ({ x: p.x * Math.cos(2) - p.y * Math.sin(2), y: p.x * Math.sin(2) + p.y * Math.cos(2) }));
  const ang = ejeLargo(girado);
  assert.ok(ang > -90 && ang <= 90);
});

test('prepararTerreno acuesta la chacra: el fondo queda a lo ancho del mapa', () => {
  const t = prepararTerreno(chacra, []);
  assert.ok(t.caja.w > t.caja.h * 2.5, 'el mapa tiene que ser apaisado');
  assert.ok(Math.abs(t.caja.w - 174) < 1 && Math.abs(t.caja.h - 54) < 1, 'tamaño con 7 m de margen');
  // Caminar hacia el norte (el fondo) es avanzar hacia la derecha del mapa.
  const frente = t.proyectar(mover(10, 20));
  const fondo = t.proyectar(mover(150, 20));
  assert.ok(fondo.x - frente.x > 139 && Math.abs(fondo.y - frente.y) < 0.5);
  // Con el norte a la derecha, el este queda hacia abajo: es una vista desde arriba, sin espejar.
  assert.ok(t.proyectar(mover(80, 35)).y > t.proyectar(mover(80, 5)).y);
  assert.equal(t.giro, 90);
});

test('prepararTerreno arma celdas de exploración solo dentro del perímetro', () => {
  const t = prepararTerreno(chacra, []);
  assert.ok(t.celdas.length > 200 && t.celdas.length < 400);
  assert.ok(t.celdas.every((c) => dentro(t.poligono, c)));
  const cerca = celdasCerca(t, t.proyectar(mover(80, 20)));
  assert.ok(cerca.length >= 4 && cerca.length <= 12);
  assert.equal(celdasCerca(t, t.proyectar(mover(500, 500))).length, 0);
});

test('prepararTerreno sin perímetro rodea los lugares, y sin nada devuelve null', () => {
  assert.equal(prepararTerreno([], []), null);
  assert.equal(prepararTerreno([], [{ lat: null, lng: null }]), null);
  const t = prepararTerreno([], [mover(0, 0), mover(60, 10)]);
  assert.ok(t.poligono.length >= 3 && t.celdas.length > 0);
  assert.ok(dentro(t.poligono, t.proyectar(mover(30, 5))));
  // Un lugar fuera del perímetro igual entra en el encuadre del mapa.
  const conVecino = prepararTerreno(chacra, [mover(80, 70)]);
  const p = conVecino.proyectar(mover(80, 70));
  const c = conVecino.caja;
  assert.ok(p.x > c.x && p.x < c.x + c.w && p.y > c.y && p.y < c.y + c.h);
});
