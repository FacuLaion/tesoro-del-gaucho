import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  normDeg, angleDiff, distanceM, bearingDeg, temperature, cardinal, nearRadius, averageFix,
} from '../src/js/geo.js';

// Un punto cualquiera de campo y otros a distancias conocidas.
const base = { lat: -34.6, lng: -56.2 };
const M_POR_GRADO_LAT = 111195; // metros por grado de latitud con el radio usado
const alNorte = (m) => ({ lat: base.lat + m / M_POR_GRADO_LAT, lng: base.lng });
const alEste = (m) => ({
  lat: base.lat,
  lng: base.lng + m / (M_POR_GRADO_LAT * Math.cos((base.lat * Math.PI) / 180)),
});

test('normDeg lleva los ángulos a [0, 360)', () => {
  assert.equal(normDeg(370), 10);
  assert.equal(normDeg(-10), 350);
  assert.equal(normDeg(360), 0);
});

test('angleDiff da el giro más corto con signo', () => {
  assert.equal(angleDiff(10, 350), 20);
  assert.equal(angleDiff(350, 10), -20);
  assert.equal(angleDiff(725, 0), 5);
  assert.equal(angleDiff(90, 90), 0);
});

test('distanceM mide bien en la escala de una chacra', () => {
  assert.ok(Math.abs(distanceM(base, alNorte(160)) - 160) < 0.5);
  assert.ok(Math.abs(distanceM(base, alEste(40)) - 40) < 0.5);
  assert.equal(distanceM(base, base), 0);
});

test('bearingDeg apunta a los cuatro puntos cardinales', () => {
  assert.ok(Math.abs(bearingDeg(base, alNorte(100))) < 0.5);
  assert.ok(Math.abs(bearingDeg(base, alEste(100)) - 90) < 0.5);
  assert.ok(Math.abs(bearingDeg(alNorte(100), base) - 180) < 0.5);
  assert.ok(Math.abs(bearingDeg(alEste(100), base) - 270) < 0.5);
});

test('temperature pasa de helado a quema al acercarse', () => {
  assert.equal(temperature(150).key, 'helado');
  assert.equal(temperature(45).key, 'frio');
  assert.equal(temperature(25).key, 'tibio');
  assert.equal(temperature(15).key, 'caliente');
  assert.equal(temperature(4).key, 'quema');
});

test('cardinal nombra el rumbo', () => {
  assert.equal(cardinal(0), 'norte');
  assert.equal(cardinal(44), 'noreste');
  assert.equal(cardinal(180), 'sur');
  assert.equal(cardinal(350), 'norte');
  assert.equal(cardinal(-90), 'oeste');
});

test('nearRadius se adapta a la precisión del GPS, entre 10 y 20 m', () => {
  assert.equal(nearRadius(4), 10);
  assert.equal(nearRadius(14), 14);
  assert.equal(nearRadius(60), 20);
  assert.equal(nearRadius(undefined), 10);
});

test('averageFix pesa más las lecturas precisas y descarta las malas', () => {
  const buena = { ...alNorte(0), acc: 4 };
  const mala = { ...alNorte(80), acc: 60 };
  const fix = averageFix([buena, mala, { ...buena }]);
  assert.ok(distanceM(fix, base) < 0.1);
  assert.equal(fix.acc, 4);
  assert.equal(averageFix([]), null);
  assert.equal(averageFix([{ lat: NaN, lng: 1, acc: 5 }]), null);
});
