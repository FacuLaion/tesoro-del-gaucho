// La misión que juegan los chicos: portada, transmisión (acertijo), búsqueda, hallazgo y final.
import { distanceM } from './geo.js';
import { matches, normalize, letterHint } from './text.js';
import { crearRastreo } from './rastreo.js';
import { prepararTerreno, celdasCerca } from './terreno.js';
import { crearMapa } from './mapa.js';
import { pantallaBusqueda } from './busqueda.js';
import * as H from './story.js';
import { $, esc, render, toast, vibrate, storage, stars } from './ui.js';

const MAX_ESTRELLAS = 3;
const RADIO_DESCUBRIR_M = 15;

/**
 * @param {import('./store.js').Juego} game
 * @param {string} id
 * @param {{canEdit?:boolean}} [opts]
 */
export function startGame(game, id, { canEdit = false } = {}) {
  const stops = game.stops;
  const etapas = stops.filter((s) => s.tipo !== 'referencia');
  const tesoros = etapas.filter((s) => s.tipo === 'tesoro');
  const n = etapas.length;
  const pkey = `tesoro:progreso:${id}`;
  const rastreo = crearRastreo();
  const terreno = prepararTerreno(game.perimetro, stops);
  const prog = cargar();
  const celdas = new Set(prog.celdas);
  const revelados = new Set(prog.revelados);
  let mapa = crearMapa(null, null, []);
  let zona = null;
  let alFix = () => {};
  let limpiar = () => {};

  function nuevo() {
    return { etapa: 0, fase: 'inicio', ayudas: [], fallos: [], estrellas: [], equipo: '', inicio: 0, fin: 0, celdas: [], revelados: [] };
  }
  function cargar() {
    const p = storage.get(pkey);
    if (!p || typeof p.etapa !== 'number' || p.etapa < 0 || p.etapa >= n) return nuevo();
    return { ...nuevo(), ...p };
  }
  const guardar = () => storage.set(pkey, prog);
  function reiniciar() {
    storage.del(pkey);
    Object.assign(prog, nuevo());
    celdas.clear();
    revelados.clear();
    pintar();
  }
  const usadas = (i = prog.etapa) => prog.ayudas[i] ?? 0;
  const estrellasDe = (i = prog.etapa) => Math.max(1, MAX_ESTRELLAS - usadas(i));
  const explorado = () => (terreno?.celdas.length ? Math.round((100 * celdas.size) / terreno.celdas.length) : 0);

  function ir(fase) {
    prog.fase = fase;
    guardar();
    pintar();
  }
  function pintar() {
    limpiar();
    limpiar = () => {};
    alFix = () => {};
    zona = null;
    const pantallas = { acertijo: pAcertijo, busqueda: pBusqueda, hallazgo: pHallazgo, final: pFinal };
    (pantallas[prog.fase] ?? pPortada)();
  }

  const barra = () => `<header class="barra">
    <span class="chips" aria-hidden="true">${etapas.map((s, i) =>
      `<i class="${i < prog.etapa ? 'hecho' : i === prog.etapa ? 'actual' : ''}${s.tipo === 'tesoro' ? ' tesoro' : ''}"></i>`).join('')}</span>
    <span class="etiqueta">Etapa ${prog.etapa + 1}/${n}</span>
    <span class="estrellas" aria-label="${estrellasDe()} de ${MAX_ESTRELLAS} estrellas">${stars(estrellasDe())}</span></header>`;

  // ---------- Mapa y exploración ----------
  const htmlMapa = () => (terreno ? `<div class="panel panel-mapa"><div id="mapa" class="mapa"></div>
    <p id="mapa-datos" class="etiqueta mapa-datos"></p></div>` : '');

  function montarMapa() {
    mapa = crearMapa($('#mapa'), terreno, stops);
    pintarMapa();
  }
  function pintarMapa() {
    mapa.actualizar({ pos: rastreo.s.pos, rumbo: rastreo.rumbo(), exploradas: celdas, revelados, zona });
    const datos = $('#mapa-datos');
    if (datos) datos.textContent = `Explorado ${explorado()}% · Lugares ${revelados.size}/${stops.length}`;
  }
  function revelar(stop) {
    if (revelados.has(stop.id)) return false;
    revelados.add(stop.id);
    prog.revelados = [...revelados];
    return true;
  }

  /** En cada lectura de GPS: marca celdas recorridas y descubre lugares cercanos. */
  function explorar() {
    const pos = rastreo.s.pos;
    if (!pos || pos.acc > 25 || prog.fase === 'inicio' || prog.fase === 'final') return;
    let cambio = false;
    if (terreno) {
      for (const i of celdasCerca(terreno, terreno.proyectar(pos))) {
        if (!celdas.has(i)) {
          celdas.add(i);
          cambio = true;
        }
      }
      prog.celdas = [...celdas];
    }
    for (const s of stops) {
      if (!revelados.has(s.id) && distanceM(pos, s) <= RADIO_DESCUBRIR_M) {
        revelar(s);
        cambio = true;
        vibrate(60);
        toast(`Lugar descubierto: ${s.icono} ${s.nombre}`);
      }
    }
    if (cambio) guardar();
  }
  rastreo.alCambiar(() => {
    explorar();
    pintarMapa();
    alFix();
  });

  // ---------- Portada ----------
  function pPortada() {
    const enCurso = prog.fase !== 'inicio';
    const historia = game.historia || H.generarHistoria({ exploradores: game.exploradores, tesoros: tesoros.length || 1 });
    render(`<section class="pantalla portada">
      <p class="etiqueta parpadeo">Rastreador ${H.RASTREADOR} · señal detectada</p>
      <h1>${H.TITULO}</h1>
      <div class="panel">${
        enCurso
          ? `<p>Misión en curso: etapa ${prog.etapa + 1} de ${n}. La señal los está esperando.</p>`
          : historia.split(/\n{2,}/).map((p) => `<p>${esc(p)}</p>`).join('')
      }</div>
      ${enCurso ? '' : `<label class="campo">Nombre del equipo
        <input id="equipo" maxlength="24" autocomplete="off" placeholder="Los Baqueanos"></label>`}
      <button id="empezar" class="btn principal">${enCurso ? 'Retomar la misión' : 'Iniciar la misión'}</button>
      <p class="nota">El teléfono va a pedir permiso para usar la ubicación y el movimiento. Acepten los dos: sin eso el rastreador no funciona.</p>
      ${enCurso ? '<button id="reiniciar" class="enlace">Empezar de cero</button>' : ''}
      ${canEdit ? '<a class="enlace" href="#director">Abrir la consola del director</a>' : ''}
    </section>`);
    $('#empezar').addEventListener('click', () => {
      rastreo.iniciar();
      if (!enCurso) {
        prog.equipo = $('#equipo').value.trim().slice(0, 24);
        prog.inicio = Date.now();
        prog.fase = 'acertijo';
      }
      guardar();
      pintar();
    });
    $('#reiniciar')?.addEventListener('click', () => {
      if (confirm('¿Borrar el avance y empezar de cero?')) reiniciar();
    });
  }

  // ---------- Transmisión (acertijo) ----------
  function pAcertijo() {
    const i = prog.etapa;
    const a = H.acertijoDe(etapas[i], i);
    render(`<section class="pantalla">${barra()}
      <div class="panel">
        <p class="etiqueta">Transmisión ${String(i + 1).padStart(2, '0')} · entrante</p>
        <p class="cuento">${H.transmision(i, n)}</p>
        <p class="acertijo">${esc(a.texto)}</p>
      </div>
      <form id="f-acertijo" class="fila-entrada">
        <input id="resp" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Respuesta" aria-label="Respuesta">
        <button class="btn principal">Descifrar</button>
      </form>
      <p id="msg" class="msg" role="status"></p>
      <div id="extra"></div>
      ${htmlMapa()}
    </section>`);
    montarMapa();
    const pintarExtra = () => {
      const fallos = prog.fallos[i] ?? 0;
      $('#extra').innerHTML =
        (fallos >= 2 ? `<p class="ayuda-caja">Una manito: ${esc(letterHint(a.respuestas[0]))}</p>` : '') +
        (fallos >= 5 ? '<button id="pasar" class="enlace">El gaucho se apiada: pasar al siguiente paso</button>' : '');
      $('#pasar')?.addEventListener('click', () => ir('busqueda'));
    };
    pintarExtra();
    $('#f-acertijo').addEventListener('submit', (e) => {
      e.preventDefault();
      const valor = $('#resp').value;
      if (!normalize(valor)) return;
      if (matches(valor, a.respuestas)) {
        vibrate([80, 60, 160]);
        toast('¡Descifrado! La brújula del gaucho se despierta.');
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
  function pBusqueda() {
    limpiar = pantallaBusqueda({
      stop: etapas[prog.etapa],
      prog,
      rastreo,
      barra,
      htmlMapa,
      montarMapa,
      usadas,
      pedirAyuda() {
        prog.ayudas[prog.etapa] = usadas() + 1;
        guardar();
        pintar();
      },
      ponerZona(z) {
        zona = z;
        pintarMapa();
      },
      girarMapa: (rumbo) => mapa.girar(rumbo),
      escucharFix(f) {
        alFix = f;
      },
      encontrado() {
        prog.estrellas[prog.etapa] = estrellasDe();
        revelar(etapas[prog.etapa]);
        vibrate([120, 60, 120, 60, 300]);
        ir('hallazgo');
      },
    });
  }

  // ---------- Hallazgo y final ----------
  function pHallazgo() {
    const i = prog.etapa;
    const stop = etapas[i];
    const ultimo = i === n - 1;
    const esTesoro = stop.tipo === 'tesoro';
    const k = tesoros.indexOf(stop) + 1;
    const unico = tesoros.length === 1;
    render(`<section class="pantalla centro">${barra()}
      <p class="emblema" aria-hidden="true">${esTesoro ? '◆' : '◇'}</p>
      <p class="etiqueta">${esc(stop.icono)} ${esc(stop.nombre)}</p>
      <h1>${!esTesoro ? 'Pista recuperada' : unico ? '¡Tesoro encontrado!' : `Tesoro ${k} de ${tesoros.length} desbloqueado`}</h1>
      <p class="estrellas grande" aria-label="${prog.estrellas[i]} de ${MAX_ESTRELLAS} estrellas">${stars(prog.estrellas[i] ?? 1)}</p>
      ${esTesoro && stop.premio ? `<div class="panel premio"><p class="etiqueta">${unico ? 'El tesoro de Don Ciriaco' : 'Este tesoro vale por'}</p><p class="premio-texto">${esc(stop.premio)}</p></div>` : ''}
      ${esTesoro ? '' : '<div class="panel"><p>La señal se mueve: hay una nueva transmisión del gaucho.</p></div>'}
      <button id="seguir" class="btn principal">${ultimo ? 'Ver el final' : 'Siguiente transmisión'}</button>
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
    const total = etapas.reduce((a, _, i) => a + (prog.estrellas[i] ?? 0), 0);
    const min = prog.inicio && prog.fin ? Math.max(1, Math.round((prog.fin - prog.inicio) / 60000)) : null;
    render(`<section class="pantalla centro">
      <p class="etiqueta">Fin de la transmisión</p>
      <h1>¡Misión cumplida!</h1>
      ${prog.equipo ? `<p class="equipo">Equipo ${esc(prog.equipo)}</p>` : ''}
      <div class="marcador">
        <div><strong>${total}/${n * MAX_ESTRELLAS}</strong><span class="etiqueta">Estrellas</span></div>
        ${min ? `<div><strong>${min}′</strong><span class="etiqueta">Tiempo</span></div>` : ''}
        ${terreno ? `<div><strong>${explorado()}%</strong><span class="etiqueta">Explorado</span></div>` : ''}
        <div><strong>${revelados.size}/${stops.length}</strong><span class="etiqueta">Lugares</span></div>
      </div>
      <div class="panel">${H.final(game.anfitrion, tesoros.length).map((p) => `<p>${esc(p)}</p>`).join('')}</div>
      ${tesoros.length ? `<div class="panel"><p class="etiqueta">${tesoros.length === 1 ? 'Tesoro encontrado' : 'Premios ganados'}</p>
        <ol class="premios">${tesoros.map((s) => `<li><span>${esc(s.premio || 'Parte del tesoro')}</span>
          <span class="estrellas">${stars(prog.estrellas[etapas.indexOf(s)] ?? 1)}</span></li>`).join('')}</ol></div>` : ''}
      ${htmlMapa()}
      <button id="otra" class="enlace">Jugar de nuevo</button>
    </section>`);
    montarMapa();
    $('#otra').addEventListener('click', () => {
      if (confirm('¿Borrar el avance y jugar de nuevo?')) reiniciar();
    });
  }

  if (prog.fase === 'final') pFinal();
  else pPortada();
}
