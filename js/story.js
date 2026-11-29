// La historia de Don Ciriaco Luna y el banco de acertijos. Módulo puro.

export const TITULO = 'El tesoro del gaucho';
export const RASTREADOR = 'C1R1-4C0';

const PARTES = ['', '', 'dos partes', 'tres partes', 'cuatro partes', 'cinco partes', 'seis partes'];

/** "Ana", "Ana y Beto", "Ana, Beto e Inés". */
export function enumerar(nombres) {
  const n = nombres.map((x) => String(x).trim()).filter(Boolean);
  if (n.length < 2) return n[0] ?? '';
  const ultimo = n[n.length - 1];
  const y = /^h?i/i.test(ultimo) ? 'e' : 'y';
  return `${n.slice(0, -1).join(', ')} ${y} ${ultimo}`;
}

/**
 * Arma la historia de la portada con los nombres de los exploradores
 * y la cantidad de tesoros. Los párrafos van separados por una línea en blanco.
 */
export function generarHistoria({ exploradores = [], tesoros = 3 } = {}) {
  const quienes = enumerar(exploradores);
  const reparto =
    tesoros > 1
      ? `repartió su tesoro en ${PARTES[tesoros] ?? `${tesoros} partes`} por esta chacra`
      : 'escondió su tesoro en esta chacra';
  return [
    'Hace más de cien años, el gaucho Don Ciriaco Luna recorría estos campos con una brújula de plata que no apuntaba al norte: apuntaba a lo que uno más quería encontrar.',
    `Nadie supo de dónde la sacó. Dicen que cayó del cielo una noche de tormenta. Antes de su último viaje, Don Ciriaco ${reparto} y dejó la brújula dormida, esperando.`,
    `Hoy la señal volvió a encenderse… adentro de este teléfono. ${quienes ? `${quienes}: el` : 'El'} rastreador ${RASTREADOR} los eligió a ustedes. Descifren las transmisiones del gaucho, exploren el terreno y encuentren el tesoro antes de que la señal se apague.`,
  ].join('\n\n');
}

/** Lo que dice el gaucho al abrir cada transmisión. */
export function transmision(i, n) {
  if (i === 0) {
    return '«Si reciben esto, mi brújula encontró buenas manos. Pero no despierta con cualquiera. Primero respóndanme:»';
  }
  if (i === n - 1) {
    return '«Última transmisión. Lo mejor lo guardé para quienes no aflojan. Un acertijo más y la brújula es de ustedes:»';
  }
  return '«Van bien, pero la señal se volvió a dormir. Despiértenla con esto:»';
}

/** Cierre de la misión. Con un solo tesoro no hay partes que juntar ni premios que cobrar. */
export function final(anfitrion, tesoros = 2) {
  const quien = anfitrion || 'quien dirigió la misión';
  if (tesoros <= 1) {
    return [
      'El tesoro de Don Ciriaco ya tiene nuevos dueños. Él decía que su brújula apuntaba a lo que uno más quería encontrar, y los trajo hasta acá.',
      `Misión cumplida. Muéstrenle esta pantalla a ${quien}: quiere ver cómo les fue.`,
    ];
  }
  return [
    'El tesoro volvió a estar completo. Don Ciriaco decía que su brújula apuntaba a lo que uno más quería encontrar, y los trajo hasta acá.',
    `Misión cumplida. Ahora muéstrenle esta pantalla a ${quien} para cobrar los premios.`,
  ];
}

export const FALLOS = [
  'Señal rechazada. Don Ciriaco niega con la cabeza: prueben otra vez.',
  'Por ahí no es. Léanlo de nuevo, despacio.',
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

/** Acertijo que le toca a un lugar: el propio, el elegido del banco o uno por defecto. */
export function acertijoDe(stop, i) {
  const a = stop?.acertijo ?? {};
  if (a.texto && Array.isArray(a.respuestas) && a.respuestas.length) {
    return { id: 'propio', texto: a.texto, respuestas: a.respuestas };
  }
  return ACERTIJOS.find((x) => x.id === a.id) ?? ACERTIJOS[i % ACERTIJOS.length];
}
