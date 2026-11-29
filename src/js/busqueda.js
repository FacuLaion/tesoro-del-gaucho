// Pantalla de búsqueda: radar que apunta al lugar, intensidad de señal, ayudas y hallazgo.
import { distanceM, bearingDeg, angleDiff, temperature, cardinal, nearRadius } from './geo.js';
import { normalize } from './text.js';
import { $, esc, render, vibrate } from './ui.js';

const SEGMENTOS = 12;
const ALCANCE_SENAL_M = 90;
const RADIO_ZONA_M = 16;

const FLECHA = `<svg viewBox="0 0 100 100" aria-hidden="true">
  <path class="punta" d="M50 5 L70 50 L50 39 L30 50Z"/><path class="cola" d="M50 46 L50 80"/></svg>`;

function ayudasDe(stop) {
  const lista = [];
  if (stop.pistaExtra) lista.push('pista');
  if (stop.foto) lista.push('foto');
  lista.push('zona');
  return lista;
}

function vistaAyuda(tipo, stop) {
  if (tipo === 'pista') return `<div class="ayuda-caja"><strong>Otra pista:</strong> ${esc(stop.pistaExtra)}</div>`;
  if (tipo === 'foto') return `<figure class="ayuda-caja foto"><img src="${stop.foto}" alt="Foto del lugar donde está escondido"><figcaption>Imagen recuperada del lugar.</figcaption></figure>`;
  return '<div class="ayuda-caja"><strong>Rastreo de precisión:</strong> la zona quedó marcada en el mapa y ahora ven cuántos metros faltan.</div>';
}

function errorGps(e) {
  if (!e) return null;
  if (e.code === 1) return 'El teléfono no dio permiso de ubicación. Actívenlo en los ajustes del navegador para esta página y vuelvan a cargarla.';
  if (e.code === 0) return 'Este teléfono no tiene GPS disponible en el navegador.';
  return 'No encuentro señal de GPS. Salgan a cielo abierto y esperen unos segundos.';
}

/**
 * @param {Object} ctx  Lo que la pantalla necesita del juego (ver game.js)
 * @returns {() => void} función de limpieza al salir de la pantalla
 */
export function pantallaBusqueda(ctx) {
  const { stop, rastreo } = ctx;
  const ayudas = ayudasDe(stop);
  const abiertas = ayudas.slice(0, ctx.usadas());
  const quedan = ayudas.length - abiertas.length;
  const conZona = abiertas.includes('zona');
  const hist = [];
  // Sin palabra secreta, una pista se desbloquea al llegar al lugar: lo comprueba el GPS.
  const porLlegada = !stop.codigo && stop.tipo !== 'tesoro';
  let intentos = 0;
  let estabaCerca = false;
  let flecha = 0;
  let rosa = 0;

  render(`<section class="pantalla">${ctx.barra()}
    <div class="panel pista"><p class="etiqueta">Pista del gaucho</p><p class="cuento">«${esc(stop.pista)}»</p></div>
    ${ctx.htmlMapa()}
    <div id="zona" class="zona sin-rumbo">
      <div class="radar" id="radar">
        <div class="barrido" aria-hidden="true"></div>
        <div class="rosa" id="rosa"><span class="n">N</span></div>
        <div class="flecha" id="flecha">${FLECHA}</div>
        <div class="pulso" aria-hidden="true"></div>
        <div class="nucleo" aria-hidden="true"></div>
      </div>
      <div class="lectura">
        <p class="etiqueta">Intensidad de señal</p>
        <div id="senal" class="senal" aria-hidden="true">${'<i></i>'.repeat(SEGMENTOS)}</div>
        <p id="temp" class="temp">…</p>
        <p id="metros" class="metros" ${conZona ? '' : 'hidden'}></p>
        <p id="tendencia" class="tendencia"></p>
      </div>
      <p id="aviso" class="aviso" role="status"></p>
      <p id="gps" class="gps"></p>
    </div>
    <div id="ayudas">${abiertas.map((a) => vistaAyuda(a, stop)).join('')}</div>
    ${quedan ? `<button id="pedir" class="btn">Pedir ayuda (cuesta 1 ★ · ${quedan === 1 ? 'queda 1' : `quedan ${quedan}`})</button>` : ''}
    <form id="f-hallazgo" class="panel hallazgo">
      <p class="etiqueta">${porLlegada ? '¿Llegaron al lugar?' : '¿Lo encontraron?'}</p>
      ${stop.codigo ? `<label class="campo">Palabra secreta escondida en el lugar
        <input id="codigo" autocomplete="off" autocapitalize="characters" spellcheck="false"></label>` : ''}
      <button class="btn principal">${porLlegada ? 'Captar la señal' : '¡Lo encontramos!'}</button>
      <p id="msg" class="msg" role="status"></p>
    </form>
  </section>`);

  ctx.montarMapa();
  if (conZona) ctx.ponerZona({ lat: stop.lat, lng: stop.lng, radio: RADIO_ZONA_M });

  $('#pedir')?.addEventListener('click', ctx.pedirAyuda);
  $('#f-hallazgo').addEventListener('submit', (e) => {
    e.preventDefault();
    if (stop.codigo) {
      if (normalize($('#codigo').value) !== normalize(stop.codigo)) {
        $('#msg').textContent = 'Esa no es la palabra secreta. Fíjense bien en el papelito escondido.';
        return;
      }
    } else if (!estabaCerca && porLlegada) {
      // El GPS puede fallar bajo techo: después de tres intentos dejamos pasar con una confirmación.
      intentos += 1;
      if (intentos < 3) {
        $('#msg').textContent = 'El rastreador todavía no capta la señal. Acérquense hasta que diga «quema» y prueben de nuevo.';
        return;
      }
      if (!confirm(`El rastreador no logra confirmar la llegada. ¿Están parados en «${stop.nombre}»?`)) return;
    } else if (!estabaCerca && !confirm('El rastreador dice que todavía no llegaron. ¿Seguro que ya lo tienen en la mano?')) {
      return;
    }
    ctx.encontrado();
  });

  function tendencia() {
    const ult = hist[hist.length - 1];
    const ref = ult && hist.find((x) => ult.t - x.t >= 4000 && ult.t - x.t <= 15000);
    if (!ref) return '';
    if (ref.d - ult.d > 2.5) return '▲ Se están acercando';
    if (ult.d - ref.d > 2.5) return '▼ Se están alejando';
    return '';
  }

  /** Actualiza las lecturas del rastreador. */
  function estado() {
    const zona = $('#zona');
    if (!zona) return;
    const pos = rastreo.s.pos;
    if (!pos) {
      zona.className = 'zona sin-rumbo';
      $('#temp').textContent = '…';
      $('#gps').textContent = '';
      $('#aviso').textContent = errorGps(rastreo.s.gpsError) ?? 'Buscando señal de GPS… Salgan a cielo abierto.';
      return;
    }
    const d = distanceM(pos, stop);
    const cerca = d <= nearRadius(pos.acc);
    const banda = cerca ? temperature(0) : temperature(d);
    const h = rastreo.rumbo();
    zona.className = `zona t-${banda.key}${cerca ? ' cerca' : ''}${h === null ? ' sin-rumbo' : ''}`;
    $('#temp').textContent = banda.label;
    $('#metros').textContent = `Faltan unos ${Math.round(d)} m`;
    $('#tendencia').textContent = cerca ? '' : tendencia();
    const nivel = cerca ? SEGMENTOS : Math.round(SEGMENTOS * Math.max(0, 1 - d / ALCANCE_SENAL_M));
    [...$('#senal').children].forEach((seg, i) => seg.classList.toggle('on', i < nivel));
    if (cerca) {
      $('#aviso').textContent = porLlegada
        ? 'Llegaron. Toquen «Captar la señal» para recibir la próxima transmisión.'
        : 'Están encima. Guarden el teléfono y busquen con los ojos.';
      if (!estabaCerca) vibrate([200, 100, 200]);
    } else if (h === null) {
      $('#aviso').textContent = `Caminen unos pasos para que la flecha se oriente. La señal viene del ${cardinal(bearingDeg(pos, stop))}.`;
    } else {
      $('#aviso').textContent = 'Sigan la flecha.';
    }
    estabaCerca = cerca;
    const acc = Math.round(pos.acc);
    $('#gps').textContent =
      `GPS ±${acc} m` +
      (acc > 20 ? ' · señal floja: aléjense de árboles y techos' : '') +
      (cerca || rastreo.hayBrujula() ? '' : ' · sin brújula: la flecha se guía por sus pasos') +
      (rastreo.s.compass === 'denied' && rastreo.s.heading === null ? ' (para activarla, cierren esta pestaña, abran de nuevo el juego y acepten el permiso de movimiento)' : '');
  }

  /** Gira la flecha y la rosa suavemente, sin saltos al pasar por el norte. */
  let raf = requestAnimationFrame(function girar() {
    const el = $('#flecha');
    if (!el) return;
    const h = rastreo.rumbo();
    const pos = rastreo.s.pos;
    if (pos && h !== null) {
      flecha += angleDiff(bearingDeg(pos, stop) - h, flecha) * 0.18;
      rosa += angleDiff(-h, rosa) * 0.18;
      el.style.transform = `rotate(${flecha.toFixed(1)}deg)`;
      $('#rosa').style.transform = `rotate(${rosa.toFixed(1)}deg)`;
    }
    ctx.girarMapa(h);
    raf = requestAnimationFrame(girar);
  });

  ctx.escucharFix(() => {
    const pos = rastreo.s.pos;
    if (pos) {
      hist.push({ t: pos.t, d: distanceM(pos, stop) });
      if (hist.length > 30) hist.shift();
    }
    estado();
  });
  estado();
  const reloj = setInterval(estado, 1000);

  return () => {
    cancelAnimationFrame(raf);
    clearInterval(reloj);
  };
}
