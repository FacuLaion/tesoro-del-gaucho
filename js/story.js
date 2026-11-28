// La historia de Don Ciriaco Luna y el banco de acertijos. Módulo puro.

export const TITULO = 'El tesoro del gaucho';

const ORDINALES = ['Primera', 'Segunda', 'Tercera', 'Cuarta', 'Quinta', 'Sexta'];
const NUMEROS = ['', 'una sola parte', 'dos partes', 'tres partes', 'cuatro partes', 'cinco partes', 'seis partes'];

export const ordinal = (i) => ORDINALES[i] ?? `Hoja ${i + 1}`;

/** Párrafos de la portada. */
export function intro(n) {
  return [
    'Hace más de cien años andaba por estos campos un gaucho al que llamaban Don Ciriaco Luna. Nadie conocía la tierra como él, y decían que su brújula de plata no apuntaba al norte: apuntaba a lo que uno más quería encontrar.',
    `Antes de su último viaje, Don Ciriaco guardó su tesoro en ${NUMEROS[n] ?? `${n} partes`} y lo escondió en esta misma chacra. Dejó un cuaderno con acertijos y una promesa: «Mi brújula va a guiar solo a quien tenga la cabeza despierta y el paso firme».`,
    'Hoy ese cuaderno llegó a tus manos.',
  ];
}

/** Lo que dice el gaucho al abrir cada hoja del cuaderno. */
export function hoja(i, n) {
  if (i === 0) {
    return '«Si estás leyendo esto, mi cuaderno encontró buenas manos. Pero mi brújula no despierta con cualquiera. Primero respondeme:»';
  }
  if (i === n - 1) {
    return '«Ya casi. La última parte la escondí donde solo llegan los que no aflojan. Un acertijo más y la brújula es tuya:»';
  }
  return '«Vas bien, pero el campo todavía guarda secretos. La brújula se volvió a dormir. Despertala con esto:»';
}

export function hallazgo(i, n) {
  if (n === 1) return '¡Encontraron el tesoro de Don Ciriaco!';
  if (i === n - 1) return '¡Encontraron la última parte del tesoro!';
  return `¡Encontraron la ${ordinal(i).toLowerCase()} parte del tesoro!`;
}

export function final(anfitrion) {
  const quien = anfitrion || 'quien armó el juego';
  return [
    'El tesoro volvió a estar completo. Don Ciriaco decía que su brújula apuntaba a lo que uno más quería encontrar, y los trajo hasta acá.',
    `Ahora mostrale esta pantalla a ${quien} para cobrar los premios.`,
  ];
}

export const FALLOS = [
  'Don Ciriaco niega con la cabeza. Probá otra vez.',
  'Mmm… por ahí no es. Leelo de nuevo, despacio.',
  'Casi, casi. O no tanto. ¡Otra vez!',
];

/** @typedef {{id:string, texto:string, respuestas:string[]}} Acertijo */

/** @type {Acertijo[]} */
export const ACERTIJOS = [
  { id: 'choclo', texto: 'Tiene dientes y no come, tiene barbas y no es hombre. ¿Qué es?', respuestas: ['choclo', 'maíz', 'mazorca'] },
  { id: 'caballos', texto: 'Si un gaucho ensilla su caballo en 5 minutos, ¿cuántos minutos tardan 3 gauchos en ensillar 3 caballos, cada uno el suyo y todos a la vez?', respuestas: ['5', 'cinco'] },
  { id: 'huevo', texto: 'Una cajita blanca como la cal, que todos saben abrir y nadie sabe cerrar. ¿Qué es?', respuestas: ['huevo'] },
  { id: 'pozo', texto: 'Cuanto más le sacás, más grande se hace. ¿Qué es?', respuestas: ['pozo', 'agujero', 'hoyo', 'hueco'] },
  { id: 'sombra', texto: 'Te sigo de sol a sol, cruzo el agua sin mojarme y el fuego sin quemarme. ¿Quién soy?', respuestas: ['sombra'] },
  { id: 'mate', texto: 'Paso de mano en mano en la rueda de amigos; me toman calentito y casi siempre amargo. ¿Qué soy?', respuestas: ['mate'] },
  { id: 'camino', texto: 'Todos me pisan a mí y yo no piso a nadie; llego a todos los pueblos sin moverme nunca. ¿Qué soy?', respuestas: ['camino', 'calle', 'ruta', 'sendero'] },
  { id: 'eco', texto: 'Hablo sin boca y escucho sin oídos; si me gritás en el monte, te contesto lo mismo. ¿Qué soy?', respuestas: ['eco'] },
  { id: 'luna', texto: 'De noche llego sin que me llamen y de día me pierdo sin que me roben; a veces entera, a veces en tajada. ¿Qué soy?', respuestas: ['luna'] },
  { id: 'reloj', texto: 'Tengo agujas y no coso, tengo números y no sé contar. ¿Qué soy?', respuestas: ['reloj'] },
];

/** Acertijo que le toca a un escondite: el propio, el elegido del banco o uno por defecto. */
export function acertijoDe(stop, i) {
  const a = stop?.acertijo ?? {};
  if (a.texto && Array.isArray(a.respuestas) && a.respuestas.length) {
    return { id: 'propio', texto: a.texto, respuestas: a.respuestas };
  }
  return ACERTIJOS.find((x) => x.id === a.id) ?? ACERTIJOS[i % ACERTIJOS.length];
}
