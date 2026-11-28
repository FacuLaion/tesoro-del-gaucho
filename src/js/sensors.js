// Acceso al GPS y a la brújula del teléfono.
import { normDeg } from './geo.js';

/**
 * Sigue la posición del teléfono.
 * @param {(p:{lat:number,lng:number,acc:number,t:number})=>void} onFix
 * @param {(e:{code:number})=>void} onError
 * @returns {()=>void} función para dejar de seguir
 */
export function watchPosition(onFix, onError) {
  if (!('geolocation' in navigator)) {
    onError({ code: 0 });
    return () => {};
  }
  const id = navigator.geolocation.watchPosition(
    (p) =>
      onFix({
        lat: p.coords.latitude,
        lng: p.coords.longitude,
        acc: p.coords.accuracy,
        t: Date.now(),
      }),
    (e) => onError({ code: e.code }),
    { enableHighAccuracy: true, maximumAge: 1000, timeout: 20000 }
  );
  return () => navigator.geolocation.clearWatch(id);
}

/**
 * Pide permiso para la brújula. En iPhone hay que llamarlo desde un toque
 * del usuario (un botón), si no el sistema lo rechaza.
 * @returns {Promise<'granted'|'denied'|'unsupported'>}
 */
export async function requestCompass() {
  const DOE = window.DeviceOrientationEvent;
  if (!DOE) return 'unsupported';
  if (typeof DOE.requestPermission === 'function') {
    try {
      return (await DOE.requestPermission()) === 'granted' ? 'granted' : 'denied';
    } catch {
      return 'denied';
    }
  }
  return 'granted';
}

/**
 * Sigue hacia dónde apunta la parte de arriba del teléfono (0 = norte).
 * iPhone informa webkitCompassHeading; Android informa alpha absoluto,
 * que gira al revés (por eso 360 - alpha).
 * @param {(grados:number)=>void} onHeading
 * @returns {()=>void}
 */
export function watchHeading(onHeading) {
  const handler = (e) => {
    let h = null;
    if (typeof e.webkitCompassHeading === 'number' && !Number.isNaN(e.webkitCompassHeading)) {
      h = e.webkitCompassHeading;
    } else if (e.absolute === true && typeof e.alpha === 'number') {
      h = 360 - e.alpha;
    }
    if (h === null) return;
    const giro = screen.orientation?.angle ?? window.orientation ?? 0;
    onHeading(normDeg(h + giro));
  };
  window.addEventListener('deviceorientationabsolute', handler);
  window.addEventListener('deviceorientation', handler);
  return () => {
    window.removeEventListener('deviceorientationabsolute', handler);
    window.removeEventListener('deviceorientation', handler);
  };
}

/** Mantiene la pantalla encendida mientras se busca (si el teléfono lo permite). */
export async function keepAwake() {
  try {
    return (await navigator.wakeLock?.request('screen')) ?? null;
  } catch {
    return null;
  }
}
