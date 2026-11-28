// Estado de los sensores durante el juego: posición, brújula y rumbo "por pasos".
import { distanceM, bearingDeg } from './geo.js';
import { watchPosition, requestCompass, watchHeading, keepAwake } from './sensors.js';

export function crearRastreo() {
  const s = {
    activo: false,
    pos: null,
    gpsError: null,
    heading: null,
    headingAt: 0,
    course: null,
    courseAt: 0,
    courseFrom: null,
    compass: 'pendiente',
  };
  const oyentes = new Set();
  const avisar = () => oyentes.forEach((f) => f());

  /** Hay que llamarlo desde un toque del usuario: iPhone solo da el permiso así. */
  async function iniciar() {
    if (s.activo) return;
    s.activo = true;
    const permiso = requestCompass();
    watchPosition(
      (p) => {
        s.pos = p;
        s.gpsError = null;
        // Rumbo "por pasos": sirve cuando el teléfono no informa brújula.
        if (!s.courseFrom) s.courseFrom = p;
        else if (p.acc <= 25 && distanceM(s.courseFrom, p) >= 5) {
          s.course = bearingDeg(s.courseFrom, p);
          s.courseAt = p.t;
          s.courseFrom = p;
        }
        avisar();
      },
      (e) => {
        s.gpsError = e;
        avisar();
      }
    );
    // Se escucha la brújula siempre: hay navegadores que informan mal el permiso
    // pero igual mandan lecturas.
    watchHeading((h) => {
      s.heading = h;
      s.headingAt = Date.now();
    });
    s.compass = await permiso;
    keepAwake();
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') keepAwake();
    });
  }

  const hayBrujula = () => s.heading !== null && Date.now() - s.headingAt < 3000;

  /** Hacia dónde mira el jugador (0 = norte), o null si todavía no se sabe. */
  function rumbo() {
    if (hayBrujula()) return s.heading;
    if (s.course !== null && Date.now() - s.courseAt < 20000) return s.course;
    return null;
  }

  return {
    s,
    iniciar,
    rumbo,
    hayBrujula,
    /** Avisa en cada lectura nueva de GPS. Devuelve la función para dejar de escuchar. */
    alCambiar(f) {
      oyentes.add(f);
      return () => oyentes.delete(f);
    },
  };
}
