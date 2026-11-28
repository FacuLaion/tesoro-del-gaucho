// Cálculos de posición: distancia, rumbo y "temperatura" de la búsqueda.
// Módulo puro (sin navegador) para poder probarlo con node --test.

const RADIO_TIERRA_M = 6371000;
const rad = (d) => (d * Math.PI) / 180;
const deg = (r) => (r * 180) / Math.PI;

/** @typedef {{lat:number, lng:number, acc?:number}} Punto */

/** Lleva cualquier ángulo al rango [0, 360). */
export function normDeg(d) {
  return ((d % 360) + 360) % 360;
}

/** Diferencia con signo más corta entre dos ángulos (a - b), en [-180, 180). */
export function angleDiff(a, b) {
  return normDeg(a - b + 180) - 180;
}

/** Distancia en metros entre dos puntos (haversine). */
export function distanceM(a, b) {
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * RADIO_TIERRA_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Rumbo inicial de a hacia b, en grados desde el norte en sentido horario. */
export function bearingDeg(a, b) {
  const lat1 = rad(a.lat);
  const lat2 = rad(b.lat);
  const dLng = rad(b.lng - a.lng);
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  return normDeg(deg(Math.atan2(y, x)));
}

const BANDAS = [
  { key: 'quema', label: '¡Quema!', hasta: 10 },
  { key: 'caliente', label: 'Caliente', hasta: 20 },
  { key: 'tibio', label: 'Tibio', hasta: 35 },
  { key: 'frio', label: 'Frío', hasta: 60 },
  { key: 'helado', label: 'Helado', hasta: Infinity },
];

/** Banda "frío / caliente" según la distancia en metros. */
export function temperature(dist) {
  return BANDAS.find((b) => dist < b.hasta) ?? BANDAS[BANDAS.length - 1];
}

const CARDINALES = ['norte', 'noreste', 'este', 'sureste', 'sur', 'suroeste', 'oeste', 'noroeste'];

/** Nombre del punto cardinal más cercano a un rumbo. */
export function cardinal(bearing) {
  return CARDINALES[Math.round(normDeg(bearing) / 45) % 8];
}

/**
 * Radio de "llegaste": 10 m como mínimo, y se agranda si el GPS está impreciso
 * (hasta 20 m) para que nadie quede dando vueltas por culpa de la señal.
 */
export function nearRadius(acc) {
  const a = Number.isFinite(acc) ? acc : 10;
  return Math.max(10, Math.min(20, a));
}

/**
 * Promedia varias lecturas de GPS dando más peso a las más precisas.
 * Descarta las que son mucho peores que la mejor lectura.
 * @param {Punto[]} muestras
 * @returns {Punto|null}
 */
export function averageFix(muestras) {
  const validas = muestras.filter(
    (m) => Number.isFinite(m.lat) && Number.isFinite(m.lng) && m.acc > 0
  );
  if (!validas.length) return null;
  const mejor = Math.min(...validas.map((m) => m.acc));
  const buenas = validas.filter((m) => m.acc <= Math.max(mejor * 2, 10));
  let peso = 0;
  let lat = 0;
  let lng = 0;
  for (const m of buenas) {
    const w = 1 / (m.acc * m.acc);
    peso += w;
    lat += m.lat * w;
    lng += m.lng * w;
  }
  return { lat: lat / peso, lng: lng / peso, acc: mejor };
}
