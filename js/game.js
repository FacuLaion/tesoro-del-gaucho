// El juego que ven los chicos: portada, acertijo, búsqueda con brújula, hallazgo y final.
import { distanceM, bearingDeg, angleDiff, temperature, cardinal, nearRadius } from './geo.js';
import { matches, normalize, letterHint } from './text.js';
import { watchPosition, requestCompass, watchHeading, keepAwake } from './sensors.js';
import * as H from './story.js';
import { $, esc, render, toast, vibrate, storage, stars } from './ui.js';

const MAX_ESTRELLAS = 3;
const FLECHA = `<svg viewBox="0 0 100 100" aria-hidden="true">
  <polygon points="50,3 64,52 50,45 36,52" fill="#a63c2b" stroke="#3b2616" stroke-width="1.5"/>
  <polygon points="50,97 60,54 50,60 40,54" fill="#8a7a63" stroke="#3b2616" stroke-width="1.5"/>
  <circle cx="50" cy="52" r="5" fill="#c98a1b" stroke="#3b2616" stroke-width="1.5"/></svg>`;

/**
 * @param {import('./store.js').Juego} game
 * @param {string} id
 * @param {{canEdit?:boolean}} [opts]
 */
export function startGame(game, id, { canEdit = false } = {}) {
  const stops = game.stops;
  const n = stops.length;
  const pkey = `tesoro:progreso:${id}`;
  const sens = { activo: false, pos: null, gpsError: null, heading: null, headingAt: 0, course: null, courseAt: 0, courseFrom: null, compass: 'pendiente', hist: [] };
  let prog = cargar();
  let raf = 0;
  let reloj = 0;
  let flecha = 0;
  let rosa = 0;
  let estabaCerca = false;

  function nuevo() {
    return { etapa: 0, fase: 'inicio', ayudas: [], fallos: [], estrellas: [], equipo: '', inicio: 0, fin: 0 };
  }
  function cargar() {
    const p = storage.get(pkey);
    if (!p || typeof p.etapa !== 'number' || p.etapa < 0 || p.etapa >= n) return nuevo();
    return { ...nuevo(), ...p };
  }
  const guardar = () => storage.set(pkey, prog);
  const usadas = (i = prog.etapa) => prog.ayudas[i] ?? 0;
  const estrellasDe = (i = prog.etapa) => Math.max(1, MAX_ESTRELLAS - usadas(i));

  function ir(fase) {
    prog.fase = fase;
    guardar();
    pintar();
  }
  function pintar() {
    cancelAnimationFrame(raf);
    clearInterval(reloj);
    const pantallas = { acertijo: pAcertijo, busqueda: pBusqueda, hallazgo: pHallazgo, final: pFinal };
    (pantallas[prog.fase] ?? pPortada)();
  }
  const barra = () => `<header class="barra"><span>Tesoro ${prog.etapa + 1} de ${n}</span>
    <span class="estrellas" aria-label="${estrellasDe()} de ${MAX_ESTRELLAS} estrellas">${stars(estrellasDe())}</span></header>`;

  // ---------- Sensores ----------
  async function iniciarSensores() {
    if (sens.activo) return;
    sens.activo = true;
    const permiso = requestCompass(); // tiene que salir dentro del toque del botón
    watchPosition(onFix, (e) => {
      sens.gpsError = e;
      estado();
    });
    // Se escucha la brújula siempre: hay navegadores que informan mal el permiso
    // pero igual mandan lecturas. Si no llega nada, la flecha se guía por los pasos.
    watchHeading((h) => {
      sens.heading = h;
      sens.headingAt = Date.now();
    });
    sens.compass = await permiso;
    keepAwake();
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') keepAwake();
    });
  }

  function onFix(p) {
    sens.pos = p;
    sens.gpsError = null;
    // Rumbo "por pasos": sirve cuando el teléfono no tiene brújula.
    if (!sens.courseFrom) sens.courseFrom = p;
    else if (p.acc <= 25 && distanceM(sens.courseFrom, p) >= 5) {
      sens.course = bearingDeg(sens.courseFrom, p);
      sens.courseAt = p.t;
      sens.courseFrom = p;
    }
    if (prog.fase === 'busqueda') {
      sens.hist.push({ t: p.t, d: distanceM(p, stops[prog.etapa]) });
      if (sens.hist.length > 30) sens.hist.shift();
    }
    estado();
  }

  /** Hacia dónde mira el jugador: brújula si hay, si no el rumbo de sus pasos. */
  function rumbo() {
    const ahora = Date.now();
    if (sens.heading !== null && ahora - sens.headingAt < 3000) return sens.heading;
    if (sens.course !== null && ahora - sens.courseAt < 20000) return sens.course;
    return null;
  }

  function tendencia() {
    const ult = sens.hist[sens.hist.length - 1];
    if (!ult) return '';
    const ref = sens.hist.find((x) => ult.t - x.t >= 4000 && ult.t - x.t <= 15000);
    if (!ref) return '';
    if (ref.d - ult.d > 2.5) return '▲ Se están acercando';
    if (ult.d - ref.d > 2.5) return '▼ Se están alejando';
    return '';
  }

  // ---------- Portada ----------
  function pPortada() {
    const enCurso = prog.fase !== 'inicio';
    render(`<section class="pantalla portada">
      <p class="sobretitulo">El cuaderno de Don Ciriaco Luna</p>
      <h1>${H.TITULO}</h1>
      <div class="papel">${
        enCurso
          ? `<p>El cuaderno quedó abierto en la hoja ${prog.etapa + 1} de ${n}. La brújula los está esperando.</p>`
          : H.intro(n).map((p) => `<p>${p}</p>`).join('')
      }</div>
      ${enCurso ? '' : `<label class="campo">Nombre del equipo
        <input id="equipo" maxlength="24" autocomplete="off" placeholder="Los Baqueanos"></label>`}
      <button id="empezar" class="btn principal">${enCurso ? 'Seguir la aventura' : 'Abrir el cuaderno'}</button>
      <p class="nota">El teléfono te va a pedir permiso para usar la ubicación y la brújula: decile que sí, sin eso la brújula del gaucho no funciona.</p>
      ${enCurso ? '<button id="reiniciar" class="enlace">Empezar de cero</button>' : ''}
      ${canEdit ? '<a class="enlace" href="#crear">✎ Editar el juego</a>' : ''}
    </section>`);
    $('#empezar').addEventListener('click', () => {
      iniciarSensores();
      if (!enCurso) {
        prog.equipo = $('#equipo').value.trim().slice(0, 24);
        prog.inicio = Date.now();
        prog.fase = 'acertijo';
      }
      guardar();
      pintar();
    });
    $('#reiniciar')?.addEventListener('click', () => {
      if (!confirm('¿Borrar el avance y empezar de cero?')) return;
      storage.del(pkey);
      prog = nuevo();
      pintar();
    });
  }

  // ---------- Acertijo ----------
  function pAcertijo() {
    const i = prog.etapa;
    const a = H.acertijoDe(stops[i], i);
    render(`<section class="pantalla">${barra()}
      <div class="papel">
        <p class="sobretitulo">${H.ordinal(i)} hoja del cuaderno</p>
        <p class="cuento">${H.hoja(i, n)}</p>
        <p class="acertijo">${esc(a.texto)}</p>
      </div>
      <form id="f-acertijo" class="fila-entrada">
        <input id="resp" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Tu respuesta" aria-label="Tu respuesta">
        <button class="btn principal">Responder</button>
      </form>
      <p id="msg" class="msg" role="status"></p>
      <div id="extra"></div>
    </section>`);
    const pintarExtra = () => {
      const f = prog.fallos[i] ?? 0;
      $('#extra').innerHTML =
        (f >= 2 ? `<p class="ayuda-caja">Una manito: ${esc(letterHint(a.respuestas[0]))}</p>` : '') +
        (f >= 5 ? '<button id="pasar" class="enlace">El gaucho se apiada: pasar al siguiente paso</button>' : '');
      $('#pasar')?.addEventListener('click', () => ir('busqueda'));
    };
    pintarExtra();
    $('#f-acertijo').addEventListener('submit', (e) => {
      e.preventDefault();
      const valor = $('#resp').value;
      if (!normalize(valor)) return;
      if (matches(valor, a.respuestas)) {
        vibrate([80, 60, 160]);
        toast('¡Correcto! La brújula tiembla y se despierta.');
        sens.hist = [];
        ir('busqueda');
        return;
      }
      prog.fallos[i] = (prog.fallos[i] ?? 0) + 1;
      guardar();
      $('#msg').textContent = H.FALLOS[(prog.fallos[i] - 1) % H.FALLOS.length];
      $('#resp').select();
      pintarExtra();
    });
  }

  // ---------- Búsqueda ----------
  function ayudasDe(stop) {
    const lista = [];
    if (stop.pistaExtra) lista.push({ tipo: 'pista', titulo: 'Otra pista' });
    if (stop.foto) lista.push({ tipo: 'foto', titulo: 'Foto del lugar' });
    lista.push({ tipo: 'metros', titulo: 'Brújula de precisión' });
    return lista;
  }

  function pBusqueda() {
    const i = prog.etapa;
    const stop = stops[i];
    const ayudas = ayudasDe(stop);
    const abiertas = ayudas.slice(0, usadas(i));
    const quedan = ayudas.length - abiertas.length;
    estabaCerca = false;
    render(`<section class="pantalla">${barra()}
      <div class="papel pista"><p class="sobretitulo">Pista del gaucho</p><p class="cuento">«${esc(stop.pista)}»</p></div>
      <div id="zona" class="zona">
        <div class="brujula" id="brujula">
          <div class="rosa" id="rosa"><span class="n">N</span><span class="e">E</span><span class="s">S</span><span class="o">O</span></div>
          <div class="flecha" id="flecha">${FLECHA}</div>
          <div class="pulso" aria-hidden="true"></div>
        </div>
        <p id="temp" class="temp">…</p>
        <p id="metros" class="metros" ${abiertas.some((a) => a.tipo === 'metros') ? '' : 'hidden'}></p>
        <p id="tendencia" class="tendencia"></p>
        <p id="aviso" class="aviso" role="status"></p>
        <p id="gps" class="gps"></p>
      </div>
      <div id="ayudas">${abiertas.map((a) => vistaAyuda(a, stop)).join('')}</div>
      ${quedan ? `<button id="pedir" class="btn">Pedir ayuda al gaucho (cuesta 1 ★ · ${quedan === 1 ? 'queda 1' : `quedan ${quedan}`})</button>` : ''}
      <form id="f-hallazgo" class="papel hallazgo">
        <p class="sobretitulo">¿Lo encontraron?</p>
        ${stop.codigo ? `<label class="campo">Palabra secreta que está junto al tesoro
          <input id="codigo" autocomplete="off" autocapitalize="characters" spellcheck="false"></label>` : ''}
        <button class="btn principal">¡Lo encontramos!</button>
        <p id="msg" class="msg" role="status"></p>
      </form>
    </section>`);
    $('#pedir')?.addEventListener('click', () => {
      prog.ayudas[i] = usadas(i) + 1;
      guardar();
      pintar();
    });
    $('#f-hallazgo').addEventListener('submit', (e) => {
      e.preventDefault();
      if (stop.codigo) {
        if (normalize($('#codigo').value) !== normalize(stop.codigo)) {
          $('#msg').textContent = 'Esa no es la palabra secreta. Fijate bien en el papelito que está con el tesoro.';
          return;
        }
      } else if (!estabaCerca && !confirm('La brújula dice que todavía no llegaron. ¿Seguro que ya tienen el tesoro en la mano?')) {
        return;
      }
      prog.estrellas[i] = estrellasDe(i);
      vibrate([120, 60, 120, 60, 300]);
      ir('hallazgo');
    });
    estado();
    reloj = setInterval(estado, 1000);
    raf = requestAnimationFrame(girar);
  }

  function vistaAyuda(a, stop) {
    if (a.tipo === 'pista') return `<div class="ayuda-caja"><strong>Otra pista:</strong> ${esc(stop.pistaExtra)}</div>`;
    if (a.tipo === 'foto') return `<figure class="ayuda-caja foto"><img src="${stop.foto}" alt="Foto del lugar donde está escondido el tesoro"><figcaption>Así se ve el lugar.</figcaption></figure>`;
    return '<div class="ayuda-caja"><strong>Brújula de precisión:</strong> ahora ves cuántos metros faltan.</div>';
  }

  /** Actualiza los textos de la búsqueda (temperatura, avisos, señal). */
  function estado() {
    const zona = $('#zona');
    if (!zona || prog.fase !== 'busqueda') return;
    const stop = stops[prog.etapa];
    if (!sens.pos) {
      zona.className = 'zona sin-rumbo';
      $('#temp').textContent = '…';
      $('#gps').textContent = '';
      $('#aviso').textContent = errorGps(sens.gpsError) ?? 'Buscando señal de GPS… Salgan a cielo abierto.';
      return;
    }
    const d = distanceM(sens.pos, stop);
    const cerca = d <= nearRadius(sens.pos.acc);
    const banda = cerca ? temperature(0) : temperature(d);
    const h = rumbo();
    zona.className = `zona t-${banda.key}${cerca ? ' cerca' : ''}${h === null ? ' sin-rumbo' : ''}`;
    $('#temp').textContent = banda.label;
    $('#metros').textContent = `Faltan unos ${Math.round(d)} m`;
    $('#tendencia').textContent = cerca ? '' : tendencia();
    if (cerca) {
      $('#aviso').textContent = 'Están encima del tesoro. Guarden el teléfono y busquen con los ojos.';
      if (!estabaCerca) vibrate([200, 100, 200]);
    } else if (h === null) {
      $('#aviso').textContent = `Caminen unos pasos para que la flecha se oriente. El tesoro está hacia el ${cardinal(bearingDeg(sens.pos, stop))}.`;
    } else {
      $('#aviso').textContent = 'Sigan la flecha roja.';
    }
    estabaCerca = cerca;
    const acc = Math.round(sens.pos.acc);
    $('#gps').textContent =
      `GPS ±${acc} m` +
      (acc > 20 ? ' · señal floja: aléjense de árboles y techos' : '') +
      (cerca || Date.now() - sens.headingAt < 3000 ? '' : ' · sin brújula: la flecha se guía por sus pasos') +
      (sens.compass === 'denied' && sens.heading === null ? ' (para activarla, cierren esta pestaña, abran de nuevo el juego y acepten el permiso de movimiento)' : '');
  }

  function errorGps(e) {
    if (!e) return null;
    if (e.code === 1) return 'El teléfono no dio permiso de ubicación. Actívenlo en los ajustes del navegador para esta página y vuelvan a cargarla.';
    if (e.code === 0) return 'Este teléfono no tiene GPS disponible en el navegador.';
    return 'No encuentro señal de GPS. Salgan a cielo abierto y esperen unos segundos.';
  }

  /** Gira la flecha y la rosa suavemente, sin saltos al pasar por el norte. */
  function girar() {
    const el = $('#flecha');
    if (!el) return;
    const h = rumbo();
    if (sens.pos && h !== null) {
      const objetivo = bearingDeg(sens.pos, stops[prog.etapa]) - h;
      flecha += angleDiff(objetivo, flecha) * 0.18;
      rosa += angleDiff(-h, rosa) * 0.18;
      el.style.transform = `rotate(${flecha.toFixed(1)}deg)`;
      $('#rosa').style.transform = `rotate(${rosa.toFixed(1)}deg)`;
    }
    raf = requestAnimationFrame(girar);
  }

  // ---------- Hallazgo y final ----------
  function pHallazgo() {
    const i = prog.etapa;
    const ultimo = i === n - 1;
    render(`<section class="pantalla centro">${barra()}
      <p class="cofre" aria-hidden="true">🪙</p>
      <h1>${H.hallazgo(i, n)}</h1>
      <p class="estrellas grande" aria-label="${prog.estrellas[i]} de ${MAX_ESTRELLAS} estrellas">${stars(prog.estrellas[i] ?? 1)}</p>
      ${stops[i].premio ? `<div class="papel premio"><p class="sobretitulo">Este tesoro vale por</p><p class="premio-texto">${esc(stops[i].premio)}</p></div>` : ''}
      <button id="seguir" class="btn principal">${ultimo ? 'Ver el final' : 'Pasar a la siguiente hoja'}</button>
    </section>`);
    $('#seguir').addEventListener('click', () => {
      if (ultimo) {
        prog.fin = Date.now();
        ir('final');
      } else {
        prog.etapa = i + 1;
        ir('acertijo');
      }
    });
  }

  function pFinal() {
    const total = prog.estrellas.reduce((a, b) => a + (b ?? 0), 0);
    const min = prog.inicio && prog.fin ? Math.max(1, Math.round((prog.fin - prog.inicio) / 60000)) : null;
    render(`<section class="pantalla centro">
      <p class="sobretitulo">Fin del cuaderno</p>
      <h1>¡Tesoro completo!</h1>
      ${prog.equipo ? `<p class="equipo">Equipo ${esc(prog.equipo)}</p>` : ''}
      <p class="estrellas grande">${total} de ${n * MAX_ESTRELLAS} ★${min ? ` · ${min} min` : ''}</p>
      <div class="papel">${H.final(esc(game.anfitrion)).map((p) => `<p>${p}</p>`).join('')}</div>
      <div class="papel"><p class="sobretitulo">Premios ganados</p>
        <ol class="premios">${stops.map((s, i) => `<li><span>${esc(s.premio || 'Parte del tesoro')}</span><span class="estrellas">${stars(prog.estrellas[i] ?? 1)}</span></li>`).join('')}</ol>
      </div>
      <button id="otra" class="enlace">Jugar de nuevo</button>
    </section>`);
    $('#otra').addEventListener('click', () => {
      if (!confirm('¿Borrar el avance y jugar de nuevo?')) return;
      storage.del(pkey);
      prog = nuevo();
      pintar();
    });
  }

  if (prog.fase === 'final') pFinal();
  else pPortada();
}
