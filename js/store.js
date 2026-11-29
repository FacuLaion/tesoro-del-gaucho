// Lectura y guardado de la misión. Con CONFIG completo usa la base en la nube;
// con CONFIG vacío guarda todo en este navegador (modo local de prueba).
import { CONFIG } from './config.js';
import { storage, safePhoto } from './ui.js';

/**
 * @typedef {'pista'|'tesoro'|'referencia'} TipoLugar
 *   pista: guarda un papelito que hace avanzar la misión
 *   tesoro: guarda un premio
 *   referencia: solo aparece en el mapa
 *
 * @typedef {Object} Lugar
 * @property {string} id
 * @property {string} nombre       Aparece en el mapa cuando lo descubren
 * @property {string} icono
 * @property {TipoLugar} tipo
 * @property {number|null} lat     null mientras el director no lo escaneó
 * @property {number|null} lng
 * @property {number|null} acc     Precisión del GPS al escanearlo, en metros
 * @property {string} foto         Foto del lugar como data URL (o vacío)
 * @property {{id?:string, texto?:string, respuestas?:string[]}} acertijo
 * @property {string} pista        Pista del lugar
 * @property {string} pistaExtra   Primera ayuda
 * @property {string} premio
 * @property {string} codigo       Palabra secreta escondida en el lugar
 * @property {string} consejo      Sugerencia para el director sobre cómo esconder
 *
 * @typedef {Object} Juego
 * @property {number} v
 * @property {string} anfitrion
 * @property {string[]} exploradores
 * @property {string} historia
 * @property {{lat:number,lng:number,acc:number|null}[]} perimetro
 * @property {number} actualizado
 * @property {Lugar[]} stops
 */

export const MAX_LUGARES = 12;
export const TIPOS = ['pista', 'tesoro', 'referencia'];

const esRemoto = () => Boolean(CONFIG.supabaseUrl && CONFIG.supabaseKey);
const txt = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');
const coordenada = (lat, lng) =>
  Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;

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
 * Los lugares sin escanear se conservan (los necesita el director).
 * @returns {Juego|null}
 */
export function limpiarJuego(g) {
  if (!g || typeof g !== 'object' || !Array.isArray(g.stops)) return null;
  const stops = g.stops
    .filter((s) => s && typeof s === 'object')
    .slice(0, MAX_LUGARES)
    .map((s, i) => {
      const a = s.acertijo && typeof s.acertijo === 'object' ? s.acertijo : {};
      const ok = coordenada(s.lat, s.lng);
      return {
        id: txt(s.id, 40) || `lugar-${i}`,
        nombre: txt(s.nombre, 60),
        icono: txt(s.icono, 8) || '📍',
        tipo: TIPOS.includes(s.tipo) ? s.tipo : 'tesoro',
        lat: ok ? s.lat : null,
        lng: ok ? s.lng : null,
        acc: ok && Number.isFinite(s.acc) ? s.acc : null,
        foto: safePhoto(s.foto),
        acertijo: {
          id: txt(a.id, 20),
          texto: txt(a.texto, 400),
          respuestas: Array.isArray(a.respuestas)
            ? a.respuestas.map((r) => txt(r, 40)).filter(Boolean).slice(0, 12)
            : [],
        },
        pista: txt(s.pista, 400),
        pistaExtra: txt(s.pistaExtra, 300),
        premio: txt(s.premio, 120),
        codigo: txt(s.codigo, 30),
        consejo: txt(s.consejo, 400),
      };
    });
  return {
    v: 2,
    anfitrion: txt(g.anfitrion, 40),
    exploradores: Array.isArray(g.exploradores)
      ? g.exploradores.map((n) => txt(n, 20).trim()).filter(Boolean).slice(0, 8)
      : [],
    historia: txt(g.historia, 1800),
    perimetro: Array.isArray(g.perimetro)
      ? g.perimetro
          .filter((p) => p && coordenada(p.lat, p.lng))
          .slice(0, 12)
          .map((p) => ({ lat: p.lat, lng: p.lng, acc: Number.isFinite(p.acc) ? p.acc : null }))
      : [],
    actualizado: Number.isFinite(g.actualizado) ? g.actualizado : 0,
    stops,
  };
}

/**
 * Trae la misión. Si no hay conexión usa la última copia guardada en el teléfono.
 * @param {string} id
 * @param {{borradores?:boolean}} [opts] con borradores incluye los lugares sin escanear
 * @returns {Promise<Juego|null>} null si la misión no existe
 */
export async function fetchGame(id, { borradores = false } = {}) {
  const copia = `tesoro:juego:${id}`;
  let juego;
  try {
    const crudo = esRemoto()
      ? await rpc('tesoro_obtener', { p_id: id })
      : storage.get(`tesoro:servidor:${id}`);
    juego = limpiarJuego(crudo);
    if (juego) storage.set(copia, juego);
  } catch (e) {
    juego = limpiarJuego(storage.get(copia));
    if (!juego) throw e;
  }
  if (juego && !borradores) juego.stops = juego.stops.filter((s) => s.lat !== null);
  return juego;
}

/**
 * Marca de la última edición de la misión en la nube.
 * @returns {Promise<number|null>} null si no se pudo consultar
 */
export async function fetchVersion(id) {
  if (!esRemoto()) return null;
  try {
    const v = await rpc('tesoro_version', { p_id: id });
    return Number.isFinite(v) ? v : null;
  } catch {
    return null;
  }
}

/**
 * Guarda la misión. Solo funciona con la clave de director correcta.
 * @returns {Promise<boolean>} false si la clave no es válida
 */
export async function saveGame(id, clave, juego) {
  if (!esRemoto()) return storage.set(`tesoro:servidor:${id}`, juego);
  return (await rpc('tesoro_guardar', { p_id: id, p_clave: clave, p_datos: juego })) === true;
}
