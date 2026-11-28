// Punto de entrada: decide si se abre el juego o el modo creador.
//   ?j=ID          → jugar
//   ?j=ID&k=CLAVE  → guarda la clave en este teléfono y abre el modo creador
//   ?j=ID#crear    → modo creador (solo si este teléfono ya tiene la clave)
import { CONFIG } from './config.js';
import { fetchGame } from './store.js';
import { startGame } from './game.js';
import { startCreator } from './creator.js';
import { TITULO } from './story.js';
import { render, storage } from './ui.js';

const ID_VALIDO = /^[A-Za-z0-9_-]{4,40}$/;

function aviso(titulo, texto, extra = '') {
  render(`<section class="pantalla portada"><h1>${titulo}</h1><div class="papel"><p>${texto}</p></div>${extra}</section>`);
}

async function iniciar() {
  const params = new URLSearchParams(location.search);
  const id = params.get('j') ?? '';
  if (!ID_VALIDO.test(id)) {
    const local = !CONFIG.supabaseUrl;
    aviso(TITULO, 'Para empezar la aventura, escaneá el código QR que te dieron.',
      local ? '<a class="btn" href="?j=demo&k=demo">Crear un juego de prueba en este navegador</a>' : '');
    return;
  }

  // La clave de edición se guarda en el teléfono y se saca de la barra de direcciones,
  // así no se comparte sin querer junto con el enlace del juego.
  const claveUrl = params.get('k');
  const ckey = `tesoro:clave:${id}`;
  if (claveUrl) {
    storage.set(ckey, claveUrl);
    history.replaceState(null, '', `${location.pathname}?j=${encodeURIComponent(id)}#crear`);
  }
  const clave = storage.get(ckey);

  if (location.hash === '#crear' && clave) {
    await startCreator(id, clave);
    return;
  }

  render('<p class="cargando">Abriendo el cuaderno…</p>');
  let game = null;
  try {
    game = await fetchGame(id);
  } catch {
    aviso('Sin conexión', 'No pude abrir el cuaderno. Revisá la señal y volvé a intentar.',
      '<button class="btn principal" onclick="location.reload()">Reintentar</button>');
    return;
  }
  if (!game || !game.stops.length) {
    aviso(TITULO, 'El tesoro todavía no está escondido. Volvé a intentar en un ratito.',
      clave ? '<a class="btn principal" href="#crear">Ir al modo creador</a>' : '');
    return;
  }
  startGame(game, id, { canEdit: Boolean(clave) });
}

window.addEventListener('hashchange', () => location.reload());
iniciar();
