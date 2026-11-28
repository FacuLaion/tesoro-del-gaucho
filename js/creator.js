// Modo creador: marcar los escondites caminando el terreno, con foto, pistas y premio.
import { ACERTIJOS, TITULO } from './story.js';
import { fetchGame, saveGame, MAX_ESCONDITES } from './store.js';
import { averageFix } from './geo.js';
import { $, esc, render, toast, storage, safePhoto } from './ui.js';

const SEGUNDOS_MEDICION = 8;
const FOTO_LADO_MAX = 800;

const SYNC = {
  ok: '✓ Guardado en la nube',
  guardando: 'Guardando…',
  pendiente: '⚠ Sin conexión: quedó guardado en este teléfono. Tocá acá para reintentar.',
  rechazado: '⚠ No se pudo guardar: el enlace de creador no es válido.',
};

export async function startCreator(id, clave) {
  const dkey = `tesoro:borrador:${id}`;
  const urlJuego = `${location.origin}${location.pathname}?j=${encodeURIComponent(id)}`;
  let sync = 'ok';
  let detenerMedicion = () => {};

  render('<p class="cargando">Abriendo el modo creador…</p>');
  const local = storage.get(dkey);
  let remoto = null;
  try {
    remoto = await fetchGame(id);
  } catch {
    sync = 'pendiente';
  }
  /** @type {import('./store.js').Juego} */
  let game = (local?.pendiente ? local.game : remoto ?? local?.game) ?? { v: 1, anfitrion: '', actualizado: 0, stops: [] };
  if (!Array.isArray(game.stops)) game.stops = [];
  if (local?.pendiente) persistir();
  lista();

  function pintarSync() {
    const el = $('#sync');
    if (!el) return;
    el.textContent = SYNC[sync];
    el.className = `sync ${sync}`;
  }

  async function persistir() {
    game.actualizado = Date.now();
    if (!storage.set(dkey, { game, pendiente: true })) {
      toast('El teléfono se quedó sin espacio para el borrador. Probá con fotos más livianas.');
    }
    sync = 'guardando';
    pintarSync();
    try {
      const ok = await saveGame(id, clave, game);
      sync = ok ? 'ok' : 'rechazado';
      if (ok) storage.set(dkey, { game, pendiente: false });
    } catch {
      sync = 'pendiente';
    }
    pintarSync();
  }

  // ---------- Lista de escondites ----------
  function tarjeta(s, i) {
    const datos = [
      s.acc ? `GPS ±${Math.round(s.acc)} m` : 'GPS marcado',
      s.foto ? 'con foto' : 'sin foto',
      s.codigo ? 'con palabra secreta' : '',
      s.premio ? `premio: ${esc(s.premio)}` : 'sin premio',
    ].filter(Boolean).join(' · ');
    return `<li><div><strong>${i + 1}. ${esc(s.nombre)}</strong><small>${datos}</small></div>
      <div class="acciones">
        <button data-a="subir" data-i="${i}" aria-label="Subir" ${i === 0 ? 'disabled' : ''}>↑</button>
        <button data-a="bajar" data-i="${i}" aria-label="Bajar" ${i === game.stops.length - 1 ? 'disabled' : ''}>↓</button>
        <button data-a="editar" data-i="${i}">Editar</button>
        <button data-a="borrar" data-i="${i}">Borrar</button>
      </div></li>`;
  }

  function lista() {
    detenerMedicion();
    const lleno = game.stops.length >= MAX_ESCONDITES;
    render(`<section class="pantalla crear">
      <p class="sobretitulo">Modo creador</p>
      <h1>${TITULO}</h1>
      <button id="sync" class="sync"></button>
      <div class="papel"><h2>Escondites</h2>
        ${game.stops.length
          ? `<ol class="stops">${game.stops.map(tarjeta).join('')}</ol><p class="nota">Se juegan en este orden.</p>`
          : '<p>Todavía no hay ninguno. Caminá hasta el primer escondite y tocá «Agregar escondite» parándote justo ahí.</p>'}
        <button id="agregar" class="btn principal" ${lleno ? 'disabled' : ''}>+ Agregar escondite</button>
      </div>
      <div class="papel"><h2>Quién entrega los premios</h2>
        <label class="campo">Aparece en la pantalla final
          <input id="anfitrion" maxlength="40" placeholder="Ej.: la tía Sofi" value="${esc(game.anfitrion)}"></label>
      </div>
      <div class="papel qr-tarjeta"><h2>Código QR para jugar</h2>
        <div id="qr" class="qr"></div>
        <p class="url">${esc(urlJuego)}</p>
        <div class="fila no-imprimir">
          <button id="compartir" class="btn">Compartir enlace</button>
          <button id="imprimir" class="btn">Imprimir QR</button>
        </div>
      </div>
      <div class="papel"><h2>Antes de que lleguen</h2>
        <ul class="tips">
          <li>Marcá cada escondite parándote justo en el lugar, a cielo abierto si se puede.</li>
          <li>Si usás palabra secreta, escribila en un papelito y dejala junto al premio.</li>
          <li>Probá el juego completo caminando el terreno con tu teléfono.</li>
          <li>No compartas el enlace de creador: usá el QR o «Compartir enlace».</li>
        </ul>
        <a class="btn" href="#jugar">Probar el juego</a>
      </div>
    </section>`);
    pintarSync();
    pintarQr();
    $('#sync').addEventListener('click', () => sync !== 'ok' && sync !== 'guardando' && persistir());
    $('#agregar').addEventListener('click', () => formulario(-1));
    $('#anfitrion').addEventListener('change', (e) => {
      game.anfitrion = e.target.value.trim();
      persistir();
    });
    $('#imprimir').addEventListener('click', () => window.print());
    $('#compartir').addEventListener('click', async () => {
      try {
        if (navigator.share) await navigator.share({ title: TITULO, url: urlJuego });
        else {
          await navigator.clipboard.writeText(urlJuego);
          toast('Enlace copiado.');
        }
      } catch {
        /* se canceló el menú de compartir */
      }
    });
    $('.stops')?.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-a]');
      if (!b) return;
      const i = Number(b.dataset.i);
      const a = b.dataset.a;
      if (a === 'editar') return formulario(i);
      if (a === 'borrar') {
        if (!confirm(`¿Borrar el escondite «${game.stops[i].nombre}»?`)) return;
        game.stops.splice(i, 1);
      } else {
        const j = a === 'subir' ? i - 1 : i + 1;
        [game.stops[i], game.stops[j]] = [game.stops[j], game.stops[i]];
      }
      persistir();
      lista();
    });
  }

  function pintarQr() {
    const caja = $('#qr');
    if (typeof window.qrcode !== 'function') {
      caja.textContent = 'No se pudo generar el QR. Usá el enlace de abajo.';
      return;
    }
    const qr = window.qrcode(0, 'M');
    qr.addData(urlJuego);
    qr.make();
    caja.innerHTML = qr.createSvgTag({ cellSize: 6, margin: 12, scalable: true });
    caja.querySelector('svg')?.setAttribute('aria-label', 'Código QR del juego');
  }

  // ---------- Formulario de un escondite ----------
  function formulario(i) {
    const nuevo = i < 0;
    const num = nuevo ? game.stops.length + 1 : i + 1;
    /** @type {import('./store.js').Escondite} */
    const s = nuevo
      ? { id: crypto.randomUUID?.() ?? `e${Date.now()}`, nombre: '', lat: NaN, lng: NaN, acc: null, foto: '', acertijo: { id: ACERTIJOS[(num - 1) % ACERTIJOS.length].id }, pista: '', pistaExtra: '', premio: '', codigo: '' }
      : structuredClone(game.stops[i]);
    const propio = Boolean(s.acertijo?.texto);
    render(`<form id="f-stop" class="pantalla crear" novalidate>
      <p class="sobretitulo">Modo creador</p>
      <h1>Escondite ${num}</h1>
      <div class="papel">
        <label class="campo">Nombre del lugar <small>(solo lo ves vos)</small>
          <input name="nombre" maxlength="40" placeholder="Ej.: El ombú del fondo" value="${esc(s.nombre)}"></label>
        <h2>Ubicación</h2>
        <p id="ubi" class="ubi"></p>
        <button type="button" id="marcar" class="btn">📍 Marcar este lugar</button>
        <p class="nota">Parate justo donde va a estar el premio y quedate quieto unos segundos. Lo ideal es que diga ±10 m o menos.</p>
        <h2>Foto del lugar <small>(se muestra como ayuda)</small></h2>
        <img id="foto-prev" class="foto-prev" alt="Foto del escondite" ${s.foto ? `src="${safePhoto(s.foto)}"` : 'hidden'}>
        <div class="fila">
          <label class="btn archivo">Sacar o elegir foto<input type="file" id="foto" accept="image/*"></label>
          <button type="button" id="sin-foto" class="enlace" ${s.foto ? '' : 'hidden'}>Quitar foto</button>
        </div>
      </div>
      <div class="papel">
        <label class="campo">Acertijo que despierta la brújula
          <select name="acertijo">
            ${ACERTIJOS.map((a) => `<option value="${a.id}" ${!propio && s.acertijo?.id === a.id ? 'selected' : ''}>${esc(a.texto)}</option>`).join('')}
            <option value="propio" ${propio ? 'selected' : ''}>Escribir el mío…</option>
          </select></label>
        <div id="propio" ${propio ? '' : 'hidden'}>
          <label class="campo">Tu acertijo
            <textarea name="acertijoTexto" maxlength="400" rows="3">${esc(s.acertijo?.texto ?? '')}</textarea></label>
          <label class="campo">Respuestas válidas <small>(separadas por coma)</small>
            <input name="acertijoResp" maxlength="200" value="${esc((s.acertijo?.respuestas ?? []).join(', '))}"></label>
        </div>
        <label class="campo">Pista del lugar <small>(la ven mientras buscan)</small>
          <textarea name="pista" maxlength="300" rows="3" placeholder="Ej.: Donde el viejo gigante da sombra a la hora de la siesta">${esc(s.pista)}</textarea></label>
        <label class="campo">Pista extra <small>(primera ayuda, opcional)</small>
          <textarea name="pistaExtra" maxlength="300" rows="2" placeholder="Ej.: Mirá entre las raíces">${esc(s.pistaExtra)}</textarea></label>
        <label class="campo">Premio
          <input name="premio" maxlength="120" placeholder="Ej.: Vale por un helado" value="${esc(s.premio)}"></label>
        <label class="campo">Palabra secreta <small>(opcional)</small>
          <input name="codigo" maxlength="30" autocapitalize="characters" placeholder="Ej.: FACÓN" value="${esc(s.codigo)}"></label>
        <p class="nota">Si ponés una, escribila en un papelito junto al premio: la tienen que ingresar para demostrar que lo encontraron.</p>
      </div>
      <p id="msg" class="msg" role="alert"></p>
      <div class="fila">
        <button type="button" id="cancelar" class="btn">Cancelar</button>
        <button class="btn principal">Guardar escondite</button>
      </div>
    </form>`);
    const f = $('#f-stop');
    const pintarUbi = () => {
      $('#ubi').textContent = Number.isFinite(s.lat)
        ? `✓ Marcado: ${s.lat.toFixed(6)}, ${s.lng.toFixed(6)}${s.acc ? ` (precisión ±${Math.round(s.acc)} m)` : ''}`
        : 'Todavía sin marcar.';
    };
    pintarUbi();
    $('#marcar').addEventListener('click', () => medir(s, pintarUbi));
    $('#cancelar').addEventListener('click', lista);
    f.elements.acertijo.addEventListener('change', (e) => {
      $('#propio').hidden = e.target.value !== 'propio';
    });
    $('#foto').addEventListener('change', async (e) => {
      const archivo = e.target.files?.[0];
      if (!archivo) return;
      try {
        s.foto = await comprimir(archivo);
        $('#foto-prev').src = s.foto;
        $('#foto-prev').hidden = false;
        $('#sin-foto').hidden = false;
      } catch {
        toast('No pude leer esa foto. Probá con otra.');
      }
    });
    $('#sin-foto').addEventListener('click', () => {
      s.foto = '';
      $('#foto-prev').hidden = true;
      $('#sin-foto').hidden = true;
    });
    f.addEventListener('submit', (e) => {
      e.preventDefault();
      const v = (nombre) => f.elements[nombre].value.trim();
      s.nombre = v('nombre');
      s.pista = v('pista');
      s.pistaExtra = v('pistaExtra');
      s.premio = v('premio');
      s.codigo = v('codigo');
      if (v('acertijo') === 'propio') {
        const respuestas = v('acertijoResp').split(',').map((r) => r.trim()).filter(Boolean);
        s.acertijo = { texto: v('acertijoTexto'), respuestas };
      } else {
        s.acertijo = { id: v('acertijo') };
      }
      const falta =
        (!s.nombre && 'Ponele un nombre al lugar.') ||
        (!Number.isFinite(s.lat) && 'Falta marcar la ubicación: parate en el lugar y tocá «Marcar este lugar».') ||
        (!s.pista && 'Escribí la pista del lugar.') ||
        (s.acertijo.texto !== undefined && (!s.acertijo.texto || !s.acertijo.respuestas.length) && 'Completá tu acertijo y al menos una respuesta válida.');
      if (falta) {
        $('#msg').textContent = falta;
        return;
      }
      if (nuevo) game.stops.push(s);
      else game.stops[i] = s;
      persistir();
      lista();
      toast('Escondite guardado.');
    });
  }

  /** Toma lecturas de GPS durante unos segundos y se queda con el promedio de las mejores. */
  function medir(s, alTerminar) {
    const btn = $('#marcar');
    const ubi = $('#ubi');
    if (!('geolocation' in navigator)) {
      ubi.textContent = 'Este navegador no tiene GPS disponible.';
      return;
    }
    const muestras = [];
    let quedan = SEGUNDOS_MEDICION;
    let error = null;
    btn.disabled = true;
    ubi.textContent = `Buscando señal… ${quedan} s`;
    const wid = navigator.geolocation.watchPosition(
      (p) => muestras.push({ lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy }),
      (e) => { error = e; },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 }
    );
    const timer = setInterval(() => {
      quedan -= 1;
      if (quedan <= 0) return terminar(true);
      const ult = muestras[muestras.length - 1];
      ubi.textContent = ult ? `Midiendo… ${quedan} s · precisión ±${Math.round(ult.acc)} m` : `Buscando señal… ${quedan} s`;
    }, 1000);
    function terminar(aplicar) {
      clearInterval(timer);
      navigator.geolocation.clearWatch(wid);
      detenerMedicion = () => {};
      if (!aplicar) return;
      btn.disabled = false;
      const fix = averageFix(muestras);
      if (!fix) {
        ubi.textContent = error?.code === 1
          ? 'El teléfono no dio permiso de ubicación. Activalo en los ajustes del navegador y probá de nuevo.'
          : 'No conseguí señal de GPS. Salí a cielo abierto y probá de nuevo.';
        return;
      }
      Object.assign(s, fix);
      alTerminar();
      if (fix.acc > 15) toast('La señal está floja (más de ±15 m). Si podés, esperá un poco y marcá de nuevo.', 5000);
    }
    detenerMedicion = () => terminar(false);
  }
}

/** Achica la foto para que el juego cargue rápido en cualquier teléfono. */
async function comprimir(archivo) {
  const url = URL.createObjectURL(archivo);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const escala = Math.min(1, FOTO_LADO_MAX / Math.max(img.naturalWidth, img.naturalHeight));
    const lienzo = document.createElement('canvas');
    lienzo.width = Math.round(img.naturalWidth * escala);
    lienzo.height = Math.round(img.naturalHeight * escala);
    lienzo.getContext('2d').drawImage(img, 0, 0, lienzo.width, lienzo.height);
    return lienzo.toDataURL('image/jpeg', 0.6);
  } finally {
    URL.revokeObjectURL(url);
  }
}
