// Consola del director: historia, terreno, lugares y lanzamiento de la misión.
import { TITULO, generarHistoria } from './story.js';
import { fetchGame, saveGame, MAX_LUGARES } from './store.js';
import { prepararTerreno } from './terreno.js';
import { crearMapa } from './mapa.js';
import { escanearGps, formularioLugar, lugarNuevo, NOMBRE_TIPO } from './director-lugar.js';
import { $, esc, render, toast, storage } from './ui.js';

const PESTANAS = [['mision', 'Misión'], ['terreno', 'Terreno'], ['lugares', 'Lugares'], ['lanzar', 'Lanzar']];
const SYNC = {
  ok: '✓ Guardado en la nube',
  guardando: 'Guardando…',
  pendiente: '⚠ Sin conexión: quedó guardado en este teléfono. Tocá para reintentar.',
  rechazado: '⚠ No se pudo guardar: el enlace de director no es válido.',
};

export async function startDirector(id, clave) {
  const dkey = `tesoro:borrador:${id}`;
  const base = `${location.origin}${location.pathname}?j=${encodeURIComponent(id)}`;
  let sync = 'ok';
  let tab = storage.get(`tesoro:pestana:${id}`) ?? 'mision';

  render('<p class="cargando">Abriendo la consola del director…</p>');
  const local = storage.get(dkey);
  let remoto = null;
  try {
    remoto = await fetchGame(id, { borradores: true });
  } catch {
    sync = 'pendiente';
  }
  /** @type {import('./store.js').Juego} */
  const game = (local?.pendiente ? local.game : remoto ?? local?.game) ??
    { v: 2, anfitrion: '', exploradores: [], historia: '', perimetro: [], actualizado: 0, stops: [] };
  game.stops ??= [];
  game.perimetro ??= [];
  game.exploradores ??= [];
  if (local?.pendiente) persistir();

  const ubicados = () => game.stops.filter((s) => s.lat !== null);
  const cadena = () => game.stops.filter((s) => s.tipo !== 'referencia');
  const tesoros = () => game.stops.filter((s) => s.tipo === 'tesoro').length;
  const historiaAuto = () => generarHistoria({ exploradores: game.exploradores, tesoros: tesoros() || 1 });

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

  function pintar() {
    const vistas = { mision: vMision, terreno: vTerreno, lugares: vLugares, lanzar: vLanzar };
    const vista = vistas[tab] ?? vMision;
    render(`<section class="pantalla director">
      <p class="etiqueta">Consola del director</p>
      <h1>${TITULO}</h1>
      <button id="sync" class="sync"></button>
      <nav class="pestanas">${PESTANAS.map(([k, t], i) =>
        `<button data-tab="${k}" class="${k === tab ? 'activa' : ''}"><b>${i + 1}</b> ${t}</button>`).join('')}</nav>
      <div id="vista">${vista.html()}</div>
    </section>`);
    pintarSync();
    $('#sync').addEventListener('click', () => sync !== 'ok' && sync !== 'guardando' && persistir());
    $('.pestanas').addEventListener('click', (e) => {
      const b = e.target.closest('[data-tab]');
      if (!b) return;
      tab = b.dataset.tab;
      storage.set(`tesoro:pestana:${id}`, tab);
      pintar();
    });
    vista.activar?.();
  }

  // ---------- 1. Misión ----------
  const vMision = {
    html: () => `<div class="panel"><h2>Tripulación</h2>
        <label class="campo">Nombres de los exploradores <small>(separados por coma)</small>
          <input id="exploradores" maxlength="160" placeholder="Ej.: Mateo, Lola, Juan" value="${esc(game.exploradores.join(', '))}"></label>
        <label class="campo">Quién entrega los premios <small>(aparece al final)</small>
          <input id="anfitrion" maxlength="40" placeholder="Ej.: la tía, el tío" value="${esc(game.anfitrion)}"></label>
      </div>
      <div class="panel"><h2>Historia</h2>
        <textarea id="historia" rows="12" maxlength="1800">${esc(game.historia || historiaAuto())}</textarea>
        <p class="nota">Es lo primero que leen al escanear el QR. Podés retocarla a mano.</p>
        <button id="generar" class="btn">Generar de nuevo con los nombres</button>
      </div>
      <button class="btn principal" data-ir="terreno">Siguiente: el terreno</button>`,
    activar() {
      $('#exploradores').addEventListener('change', (e) => {
        const antes = historiaAuto();
        game.exploradores = e.target.value.split(',').map((x) => x.trim()).filter(Boolean).slice(0, 8);
        // Si la historia no fue retocada a mano, se actualiza sola con los nombres.
        if (!game.historia || game.historia === antes) {
          game.historia = historiaAuto();
          $('#historia').value = game.historia;
        }
        persistir();
      });
      $('#anfitrion').addEventListener('change', (e) => {
        game.anfitrion = e.target.value.trim();
        persistir();
      });
      $('#historia').addEventListener('change', (e) => {
        game.historia = e.target.value.trim();
        persistir();
      });
      $('#generar').addEventListener('click', () => {
        const nueva = historiaAuto();
        if ($('#historia').value.trim() !== nueva && !confirm('¿Reemplazar la historia actual por una nueva?')) return;
        game.historia = nueva;
        $('#historia').value = nueva;
        persistir();
      });
      irA();
    },
  };

  // ---------- 2. Terreno ----------
  const vTerreno = {
    html: () => `<div class="panel panel-mapa"><h2>Mapa</h2>
        ${ubicados().length || game.perimetro.length
          ? '<div id="mapa" class="mapa"></div><p class="nota">Vos ves todos los lugares. Los exploradores los van descubriendo a medida que recorren el terreno.</p>'
          : '<p>Todavía no hay nada escaneado. El mapa aparece cuando marques esquinas o lugares.</p>'}
      </div>
      <div class="panel"><h2>Perímetro</h2>
        <p>Caminá hasta cada esquina del terreno y escaneala. Con las cuatro esquinas alcanza.</p>
        ${game.perimetro.length ? `<ol class="lista">${game.perimetro.map((p, i) => `<li><div><strong>Esquina ${i + 1}</strong>
          <small>${p.acc ? `GPS ±${Math.round(p.acc)} m` : 'GPS marcado'}</small></div>
          <div class="acciones"><button data-borrar="${i}">Borrar</button></div></li>`).join('')}</ol>` : ''}
        <button id="esquina" class="btn principal" ${game.perimetro.length >= 12 ? 'disabled' : ''}>Escanear esquina</button>
        <p class="nota">Si no marcás esquinas, el mapa se arma solo alrededor de los lugares escaneados.</p>
      </div>
      <button class="btn principal" data-ir="lugares">Siguiente: los lugares</button>`,
    activar() {
      crearMapa($('#mapa'), prepararTerreno(game.perimetro, ubicados()), ubicados()).actualizar({ pos: null, todo: true });
      $('#esquina').addEventListener('click', async () => {
        const fix = await escanearGps(`Esquina ${game.perimetro.length + 1}`);
        if (!fix) return;
        game.perimetro.push(fix);
        persistir();
        pintar();
      });
      $('.lista')?.addEventListener('click', (e) => {
        const b = e.target.closest('[data-borrar]');
        if (!b || !confirm('¿Borrar esta esquina?')) return;
        game.perimetro.splice(Number(b.dataset.borrar), 1);
        persistir();
        pintar();
      });
      irA();
    },
  };

  // ---------- 3. Lugares ----------
  function tarjeta(s, i) {
    const orden = s.tipo === 'referencia' ? '' : `${cadena().indexOf(s) + 1}. `;
    const datos = s.lat === null
      ? '<em class="falta">Falta escanear</em>'
      : [
          s.acc ? `GPS ±${Math.round(s.acc)} m` : 'GPS marcado',
          s.tipo !== 'referencia' && (s.foto ? 'con foto' : 'sin foto'),
          s.tipo !== 'referencia' && (s.codigo ? `palabra: ${esc(s.codigo)}` : 'sin palabra secreta'),
          s.tipo === 'tesoro' && (s.premio ? `premio: ${esc(s.premio)}` : '<em class="falta">falta el premio</em>'),
        ].filter(Boolean).join(' · ');
    return `<li><div><strong>${orden}${esc(s.icono)} ${esc(s.nombre)}</strong>
        <span class="tipo ${s.tipo}">${NOMBRE_TIPO[s.tipo]}</span><small>${datos}</small></div>
      <div class="acciones">
        <button data-a="subir" data-i="${i}" aria-label="Subir" ${i === 0 ? 'disabled' : ''}>↑</button>
        <button data-a="bajar" data-i="${i}" aria-label="Bajar" ${i === game.stops.length - 1 ? 'disabled' : ''}>↓</button>
        <button data-a="editar" data-i="${i}" class="${s.lat === null ? 'resaltado' : ''}">${s.lat === null ? 'Escanear' : 'Editar'}</button>
        <button data-a="borrar" data-i="${i}">Borrar</button>
      </div></li>`;
  }

  const vLugares = {
    html: () => `<div class="panel"><h2>Lugares de la misión</h2>
        <p>Caminá hasta cada lugar, tocá «Escanear» y sacale una foto. Las pistas y los tesoros se juegan en este orden.</p>
        ${game.stops.length ? `<ol class="lista" id="lugares">${game.stops.map(tarjeta).join('')}</ol>` : '<p>Todavía no hay lugares.</p>'}
        <button id="agregar" class="btn" ${game.stops.length >= MAX_LUGARES ? 'disabled' : ''}>+ Agregar otro lugar</button>
      </div>
      <button class="btn principal" data-ir="lanzar">Siguiente: lanzar la misión</button>`,
    activar() {
      const abrir = (i) => formularioLugar(i < 0 ? lugarNuevo(game.stops.length) : game.stops[i], {
        alCancelar: pintar,
        alGuardar(lugar) {
          if (i < 0) game.stops.push(lugar);
          else game.stops[i] = lugar;
          persistir();
          pintar();
          toast('Lugar guardado.');
        },
      });
      $('#agregar').addEventListener('click', () => abrir(-1));
      $('#lugares')?.addEventListener('click', (e) => {
        const b = e.target.closest('button[data-a]');
        if (!b) return;
        const i = Number(b.dataset.i);
        const a = b.dataset.a;
        if (a === 'editar') return abrir(i);
        if (a === 'borrar') {
          if (!confirm(`¿Borrar «${game.stops[i].nombre}»?`)) return;
          game.stops.splice(i, 1);
        } else {
          const j = a === 'subir' ? i - 1 : i + 1;
          [game.stops[i], game.stops[j]] = [game.stops[j], game.stops[i]];
        }
        persistir();
        pintar();
      });
      irA();
    },
  };

  // ---------- 4. Lanzar ----------
  function pendientes() {
    const lista = [];
    const sinGps = game.stops.filter((s) => s.lat === null);
    const listos = cadena().filter((s) => s.lat !== null);
    if (!listos.length) lista.push('Todavía no hay ninguna pista ni tesoro escaneado: la misión no se puede jugar.');
    if (sinGps.length) lista.push(`Sin escanear (no van a aparecer): ${sinGps.map((s) => esc(s.nombre)).join(', ')}.`);
    const sinPremio = listos.filter((s) => s.tipo === 'tesoro' && !s.premio);
    if (sinPremio.length) lista.push(`Tesoros sin premio cargado: ${sinPremio.map((s) => esc(s.nombre)).join(', ')}.`);
    if (game.perimetro.length < 3) lista.push('No hay perímetro marcado: el mapa se arma solo alrededor de los lugares.');
    return lista;
  }

  const vLanzar = {
    html: () => {
      const avisos = pendientes();
      const listos = cadena().filter((s) => s.lat !== null);
      return `<div class="panel"><h2>Estado</h2>
        ${avisos.length ? `<ul class="avisos">${avisos.map((a) => `<li>${a}</li>`).join('')}</ul>` : '<p class="listo">✓ Todo listo para jugar.</p>'}
      </div>
      <div class="panel"><h2>Lista para esconder</h2>
        ${listos.length ? `<ol class="lista">${listos.map((s) => `<li><div><strong>${esc(s.icono)} ${esc(s.nombre)}</strong>
          <span class="tipo ${s.tipo}">${NOMBRE_TIPO[s.tipo]}</span>
          <small>${s.codigo ? `Papelito con la palabra: <b>${esc(s.codigo)}</b>` : s.tipo === 'tesoro' ? 'Sin papelito' : 'Sin papelito: se desbloquea al llegar'}${s.tipo === 'tesoro' ? ` · Premio: ${esc(s.premio || '—')}` : ''}</small></div></li>`).join('')}</ol>`
          : '<p>Acá vas a ver qué papelito y qué premio va en cada lugar.</p>'}
      </div>
      <div class="panel qr-tarjeta"><h2>QR para los exploradores</h2>
        <div id="qr" class="qr"></div>
        <p class="url">${esc(base)}</p>
        <div class="fila no-imprimir">
          <button id="compartir" class="btn">Compartir enlace</button>
          <button id="imprimir" class="btn">Imprimir QR</button>
        </div>
      </div>
      <a class="btn principal" href="#jugar">Probar la misión</a>
      <details class="panel no-imprimir"><summary>QR del director (para abrir esta consola en otro teléfono)</summary>
        <p class="nota">No se lo muestres a los exploradores: con este QR se ven las respuestas y se puede cambiar todo.</p>
        <div id="qr-director" class="qr"></div></details>`;
    },
    activar() {
      pintarQr($('#qr'), base);
      pintarQr($('#qr-director'), `${base}&k=${encodeURIComponent(clave)}`);
      $('#imprimir').addEventListener('click', () => window.print());
      $('#compartir').addEventListener('click', async () => {
        try {
          if (navigator.share) await navigator.share({ title: TITULO, url: base });
          else {
            await navigator.clipboard.writeText(base);
            toast('Enlace copiado.');
          }
        } catch {
          /* se canceló el menú de compartir */
        }
      });
    },
  };

  /** Botones "Siguiente" al pie de cada pestaña. */
  function irA() {
    $('[data-ir]')?.addEventListener('click', (e) => {
      tab = e.currentTarget.dataset.ir;
      storage.set(`tesoro:pestana:${id}`, tab);
      pintar();
    });
  }

  pintar();
}

function pintarQr(caja, texto) {
  if (!caja) return;
  if (typeof window.qrcode !== 'function') {
    caja.textContent = 'No se pudo generar el QR. Usá el enlace.';
    return;
  }
  const qr = window.qrcode(0, 'M');
  qr.addData(texto);
  qr.make();
  caja.innerHTML = qr.createSvgTag({ cellSize: 6, margin: 12, scalable: true });
  caja.querySelector('svg')?.setAttribute('aria-label', 'Código QR');
}
