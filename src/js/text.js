// Comparación de respuestas escritas por los chicos. Módulo puro.

const ARTICULOS = /^(el|la|los|las|un|una|unos|unas|lo)\s+/;

/** Minúsculas, sin tildes ni signos, sin artículo inicial y sin espacios de más. */
export function normalize(s) {
  return String(s ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(ARTICULOS, '')
    .trim();
}

/**
 * ¿La respuesta coincide con alguna de las aceptadas?
 * Vale la palabra sola ("choclo") o dentro de una frase ("es el choclo").
 * @param {string} entrada
 * @param {string[]} aceptadas
 */
export function matches(entrada, aceptadas) {
  const n = normalize(entrada);
  if (!n) return false;
  return aceptadas.some((a) => {
    const na = normalize(a);
    return na !== '' && (n === na || ` ${n} `.includes(` ${na} `));
  });
}

/** Ayuda para un acertijo trabado: primera letra y cantidad de letras. */
export function letterHint(respuesta) {
  const limpia = String(respuesta ?? '').trim();
  if (!limpia) return '';
  if (/^\d+$/.test(limpia)) return 'La respuesta es un número.';
  const letras = limpia.replace(/\s+/g, '').length;
  return `Empieza con «${limpia[0].toUpperCase()}» y tiene ${letras} letras.`;
}
