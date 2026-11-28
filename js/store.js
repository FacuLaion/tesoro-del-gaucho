// Lectura y guardado del juego. Con CONFIG completo usa la base en la nube;
// con CONFIG vacío guarda todo en este navegador (modo local de prueba).
import { CONFIG } from './config.js';
import { storage, safePhoto } from './ui.js';

/**
 * @typedef {Object} Escondite
 * @property {string} id
 * @property {string} nombre       Nombre del lugar (solo lo ve quien arma el juego)
 * @property {number} lat
 * @property {number} lng
 * @property {number|null} acc     Precisión del GPS al marcarlo, en metros
 * @property {string} foto         Foto del lugar como data URL (o vacío)
 * @property {{id?:string, texto?:string, respuestas?:string[]}} acertijo
 * @property {string} pista        Pista del lugar
 * @property {string} pistaExtra   Primera ayuda
 * @property {string} premio
 * @property {string} codigo       Palabra secreta que acompaña al premio
 *
 * @typedef {{v:number, anfitrion:string, actualizado:number, stops:Escondite[]}} Juego
 */

export const MAX_ESCONDITES = 6;

const esRemoto = () => Boolean(CONFIG.supabaseUrl && CONFIG.supabaseKey);
const txt = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');

async function rpc(fn, body) {
  const r = await fetch(`${CONFIG.supabaseUrl}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: CONFIG.supabaseKey,
      Authorization: `Bearer ${CONFIG.supabaseKey}`,
    },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error(`${fn} respondió ${r.status}`);
  return r.json();
}

/**
 * Valida todo lo que llega de afuera antes de usarlo en pantalla.
 * @returns {Juego|null}
 */
export function limpiarJuego(g) {
  if (!g || typeof g !== 'object' || !Array.isArray(g.stops)) return null;
  const stops = g.stops
    .filter((s) => s && Number.isFinite(s.lat) && Number.isFinite(s.lng))
    .filter((s) => Math.abs(s.lat) <= 90 && Math.abs(s.lng) <= 180)
    .slice(0, MAX_ESCONDITES)
    .map((s) => {
      const a = s.acertijo && typeof s.acertijo === 'object' ? s.acertijo : {};
      return {
        id: txt(s.id, 40),
        nombre: txt(s.nombre, 60),
        lat: s.lat,
        lng: s.lng,
        acc: Number.isFinite(s.acc) ? s.acc : null,
        foto: safePhoto(s.foto),
        acertijo: {
          id: txt(a.id, 20),
          texto: txt(a.texto, 400),
          respuestas: Array.isArray(a.respuestas)
            ? a.respuestas.map((r) => txt(r, 40)).filter(Boolean).slice(0, 10)
            : [],
        },
        pista: txt(s.pista, 300),
        pistaExtra: txt(s.pistaExtra, 300),
        premio: txt(s.premio, 120),
        codigo: txt(s.codigo, 30),
      };
    });
  return {
    v: 1,
    anfitrion: txt(g.anfitrion, 40),
    actualizado: Number.isFinite(g.actualizado) ? g.actualizado : 0,
    stops,
  };
}

/**
 * Trae el juego. Si no hay conexión usa la última copia guardada en el teléfono.
 * @returns {Promise<Juego|null>} null si el juego no existe
 */
export async function fetchGame(id) {
  const copia = `tesoro:juego:${id}`;
  try {
    const crudo = esRemoto()
      ? await rpc('tesoro_obtener', { p_id: id })
      : storage.get(`tesoro:servidor:${id}`);
    const juego = limpiarJuego(crudo);
    if (juego) storage.set(copia, juego);
    return juego;
  } catch (e) {
    const guardado = limpiarJuego(storage.get(copia));
    if (guardado) return guardado;
    throw e;
  }
}

/**
 * Guarda el juego. Solo funciona con la clave de edición correcta.
 * @returns {Promise<boolean>} false si la clave no es válida
 */
export async function saveGame(id, clave, juego) {
  if (!esRemoto()) return storage.set(`tesoro:servidor:${id}`, juego);
  return (await rpc('tesoro_guardar', { p_id: id, p_clave: clave, p_datos: juego })) === true;
}
