// Vigila si el director cambió la misión mientras se juega y recarga la página
// para tomar los cambios. El avance está guardado en el teléfono, así que no se pierde.
import { fetchVersion } from './store.js';

const CADA_MS = 40000;

/**
 * Decide si hay que recargar. Función pura para poder probarla.
 * @param {number|null} remota   versión en la nube (null: no se pudo consultar)
 * @param {number} cargada       versión con la que se abrió el juego
 * @param {string|null} yaProbada  versión por la que ya se recargó en esta pestaña
 */
export function hayQueRecargar(remota, cargada, yaProbada) {
  if (remota === null || remota === cargada) return false;
  // Una sola recarga por versión: si después de recargar seguimos atrasados
  // (por ejemplo, sin conexión), no insistimos para no entrar en un bucle.
  return yaProbada !== String(remota);
}

/** Empieza a vigilar. `cargada` es el campo `actualizado` de la misión abierta. */
export function vigilarCambios(id, cargada) {
  const clave = `tesoro:recarga:${id}`;
  let ocupado = false;
  async function revisar() {
    if (ocupado || document.hidden) return;
    ocupado = true;
    const remota = await fetchVersion(id);
    ocupado = false;
    try {
      if (!hayQueRecargar(remota, cargada, sessionStorage.getItem(clave))) return;
      sessionStorage.setItem(clave, String(remota));
    } catch {
      return; // sin sessionStorage no podemos evitar el bucle: mejor no recargar
    }
    location.reload();
  }
  setInterval(revisar, CADA_MS);
  document.addEventListener('visibilitychange', revisar);
}
