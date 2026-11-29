// Punto de entrada: decide si se abre la misión o la consola del director.
//   ?j=ID            → jugar
//   ?j=ID&k=CLAVE    → guarda la clave en este teléfono y abre la consola del director
//   ?j=ID#director   → consola del director (solo si este teléfono ya tiene la clave)
import { CONFIG } from './config.js';
import { fetchGame } from './store.js';
import { startGame } from './game.js';
import { startDirector } from './director.js';
import { vigilarCambios } from './actualizar.js';
import { TITULO } from './story.js';
import { render, storage } from './ui.js';

const ID_VALIDO = /^[A-Za-z0-9_-]{4,40}$/;

function aviso(titulo, texto, extra = '') {
  render(`<section class="pantalla portada"><p class="etiqueta">Rastreador en espera</p><h1>${titulo}</h1>
    <div class="panel"><p>${texto}</p></div>${extra}</section>`);
}

async function iniciar() {
  const params = new URLSearchParams(location.search);
  const id = params.get('j') ?? '';
  if (!ID_VALIDO.test(id)) {
    const local = !CONFIG.supabaseUrl;
    aviso(TITULO, 'Para empezar la misión, escaneá el código QR que te dieron.',
      local ? '<a class="btn" href="?j=demo&k=demo">Crear una misión de prueba en este navegador</a>' : '');
    return;
  }

  // La clave del director se guarda en el teléfono y se saca de la barra de direcciones,
  // así no se comparte sin querer junto con el enlace de la misión.
  const claveUrl = params.get('k');
  const ckey = `tesoro:clave:${id}`;
  if (claveUrl) {
    storage.set(ckey, claveUrl);
    history.replaceState(null, '', `${location.pathname}?j=${encodeURIComponent(id)}#director`);
  }
  const clave = storage.get(ckey);

  if ((location.hash === '#director' || location.hash === '#crear') && clave) {
    await startDirector(id, clave);
    return;
  }

  render('<p class="cargando">Sintonizando la señal…</p>');
  let game = null;
  try {
    game = await fetchGame(id);
  } catch {
    aviso('Sin conexión', 'No pude sintonizar la señal. Revisá la conexión y volvé a intentar.',
      '<button class="btn principal" onclick="location.reload()">Reintentar</button>');
    return;
  }
  if (!game || !game.stops.some((s) => s.tipo !== 'referencia')) {
    aviso(TITULO, 'El tesoro todavía no está escondido. Volvé a intentar en un ratito.',
      clave ? '<a class="btn principal" href="#director">Abrir la consola del director</a>' : '');
    return;
  }
  startGame(game, id, { canEdit: Boolean(clave) });
  vigilarCambios(id, game.actualizado);
}

window.addEventListener('hashchange', () => location.reload());
iniciar();
