// Piezas de la consola del director para un lugar: escaneo de GPS, foto y formulario.
import { ACERTIJOS } from './story.js';
import { averageFix } from './geo.js';
import { $, esc, render, toast, safePhoto } from './ui.js';

const SEGUNDOS_ESCANEO = 8;
const FOTO_LADO_MAX = 800;
export const ICONOS = ['📍', '🚪', '🏠', '💿', '🏊', '🌱', '🥕', '⚽', '🐴', '🏡', '🌳', '🔥', '🚜', '🪑', '⭐'];
export const NOMBRE_TIPO = { pista: 'Pista', tesoro: 'Tesoro', referencia: 'Solo mapa' };

/**
 * Escanea la posición durante unos segundos y devuelve el promedio de las mejores lecturas.
 * @returns {Promise<{lat:number,lng:number,acc:number}|null>} null si se canceló o no hubo señal
 */
export function escanearGps(titulo = 'Escaneando lugar') {
  return new Promise((resolver) => {
    if (!('geolocation' in navigator)) {
      toast('Este navegador no tiene GPS disponible.');
      resolver(null);
      return;
    }
    const capa = document.createElement('div');
    capa.className = 'escaner';
    capa.innerHTML = `<div class="radar escaneo"><div class="barrido"></div><div class="nucleo"></div></div>
      <p class="etiqueta">${esc(titulo)}</p>
      <p class="temp" id="esc-cuenta">${SEGUNDOS_ESCANEO}</p>
      <p class="nota" id="esc-detalle">Quedate quieto en el lugar, con el teléfono a cielo abierto.</p>
      <button type="button" class="enlace" id="esc-cancelar">Cancelar</button>`;
    document.body.append(capa);

    const muestras = [];
    let quedan = SEGUNDOS_ESCANEO;
    let prorroga = true;
    let error = null;
    const wid = navigator.geolocation.watchPosition(
      (p) => muestras.push({ lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy }),
      (e) => { error = e; },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 }
    );
    const timer = setInterval(() => {
      quedan -= 1;
      // Si todavía no llegó ninguna lectura, se le da una prórroga antes de rendirse.
      if (quedan <= 0 && !muestras.length && prorroga && error?.code !== 1) {
        prorroga = false;
        quedan = 8;
      }
      if (quedan <= 0) return terminar(true);
      const ult = muestras[muestras.length - 1];
      capa.querySelector('#esc-cuenta').textContent = String(quedan);
      capa.querySelector('#esc-detalle').textContent = ult
        ? `Precisión ±${Math.round(ult.acc)} m · ${muestras.length} lecturas`
        : 'Buscando señal de GPS…';
    }, 1000);

    function terminar(aplicar) {
      clearInterval(timer);
      navigator.geolocation.clearWatch(wid);
      capa.remove();
      if (!aplicar) return resolver(null);
      const fix = averageFix(muestras);
      if (!fix) {
        toast(error?.code === 1
          ? 'El teléfono no dio permiso de ubicación. Activalo en Ajustes > Safari > Ubicación y probá de nuevo.'
          : 'No conseguí señal de GPS. Salí a cielo abierto y probá de nuevo.', 6000);
      } else if (fix.acc > 15) {
        toast('La señal está floja (más de ±15 m). Si podés, esperá un poco y escaneá de nuevo.', 5000);
      }
      resolver(fix);
    }
    capa.querySelector('#esc-cancelar').addEventListener('click', () => terminar(false));
  });
}

/** Achica la foto para que la misión cargue rápido en cualquier teléfono. */
export async function comprimir(archivo) {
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

export function lugarNuevo(n) {
  return {
    id: crypto.randomUUID?.() ?? `l${Date.now()}`,
    nombre: '', icono: '📍', tipo: 'pista', lat: null, lng: null, acc: null, foto: '',
    acertijo: { id: ACERTIJOS[n % ACERTIJOS.length].id },
    pista: '', pistaExtra: '', premio: '', codigo: '', consejo: '',
  };
}

/**
 * Formulario de un lugar. Trabaja sobre una copia y avisa al guardar o cancelar.
 * @param {import('./store.js').Lugar} original
 * @param {{alGuardar:(l:import('./store.js').Lugar)=>void, alCancelar:()=>void}} acciones
 */
export function formularioLugar(original, { alGuardar, alCancelar }) {
  const s = structuredClone(original);
  const propio = Boolean(s.acertijo?.texto);
  render(`<form id="f-lugar" class="pantalla director" novalidate>
    <p class="etiqueta">Consola del director · lugar</p>
    <h1>${esc(s.nombre || 'Lugar nuevo')}</h1>
    ${s.consejo ? `<div class="ayuda-caja"><strong>Idea para esconder:</strong> ${esc(s.consejo)}</div>` : ''}
    <div class="panel">
      <label class="campo">Nombre del lugar <small>(aparece en el mapa cuando lo descubren)</small>
        <input name="nombre" maxlength="40" placeholder="Ej.: La pileta" value="${esc(s.nombre)}"></label>
      <div class="fila">
        <label class="campo">Ícono
          <select name="icono">${[...new Set([s.icono, ...ICONOS])].map((i) => `<option ${i === s.icono ? 'selected' : ''}>${esc(i)}</option>`).join('')}</select></label>
        <label class="campo crece">Qué hay acá
          <select name="tipo">
            <option value="pista" ${s.tipo === 'pista' ? 'selected' : ''}>Pista (un paso que lleva a otro lugar)</option>
            <option value="tesoro" ${s.tipo === 'tesoro' ? 'selected' : ''}>Tesoro (un premio)</option>
            <option value="referencia" ${s.tipo === 'referencia' ? 'selected' : ''}>Nada: solo aparece en el mapa</option>
          </select></label>
      </div>
      <h2>Ubicación</h2>
      <p id="ubi" class="ubi"></p>
      <button type="button" id="escanear" class="btn principal">Escanear este lugar</button>
      <p class="nota">Parate justo donde va a estar escondido y quedate quieto unos segundos. Lo ideal es ±10 m o menos.</p>
      <div data-reto>
        <h2>Foto del lugar <small>(se muestra como ayuda)</small></h2>
        <img id="foto-prev" class="foto-prev" alt="Foto del lugar" ${s.foto ? `src="${safePhoto(s.foto)}"` : 'hidden'}>
        <div class="fila">
          <label class="btn archivo">Sacar o elegir foto<input type="file" id="foto" accept="image/*"></label>
          <button type="button" id="sin-foto" class="enlace" ${s.foto ? '' : 'hidden'}>Quitar foto</button>
        </div>
      </div>
    </div>
    <div class="panel" data-reto>
      <label class="campo">Acertijo que despierta la brújula
        <select name="acertijo">
          <option value="propio" ${propio ? 'selected' : ''}>Uno propio (abajo)</option>
          ${ACERTIJOS.map((a) => `<option value="${a.id}" ${!propio && s.acertijo?.id === a.id ? 'selected' : ''}>${esc(a.texto)}</option>`).join('')}
        </select></label>
      <div id="propio" ${propio ? '' : 'hidden'}>
        <label class="campo">Texto del acertijo
          <textarea name="acertijoTexto" maxlength="400" rows="4">${esc(s.acertijo?.texto ?? '')}</textarea></label>
        <label class="campo">Respuestas válidas <small>(separadas por coma)</small>
          <input name="acertijoResp" maxlength="300" value="${esc((s.acertijo?.respuestas ?? []).join(', '))}"></label>
      </div>
      <label class="campo">Pista del lugar <small>(la ven mientras buscan)</small>
        <textarea name="pista" maxlength="400" rows="4" placeholder="Ej.: Cuatro esquinas tiene, pero solo una guarda el tesoro">${esc(s.pista)}</textarea></label>
      <label class="campo">Pista extra <small>(primera ayuda, opcional)</small>
        <textarea name="pistaExtra" maxlength="300" rows="2">${esc(s.pistaExtra)}</textarea></label>
      <label class="campo" data-premio>Premio
        <input name="premio" maxlength="120" placeholder="Ej.: Vale por un helado" value="${esc(s.premio)}"></label>
      <label class="campo">Palabra secreta <small>(opcional)</small>
        <input name="codigo" maxlength="30" autocapitalize="characters" placeholder="Ej.: FACÓN" value="${esc(s.codigo)}"></label>
      <p class="nota">Si la dejás vacía, el paso se desbloquea cuando el GPS ve que llegaron al lugar. Si ponés una, escribila en un papelito y escondela ahí: la tienen que ingresar para avanzar.</p>
    </div>
    <p id="msg" class="msg" role="alert"></p>
    <div class="fila">
      <button type="button" id="cancelar" class="btn">Cancelar</button>
      <button id="guardar" class="btn principal">Guardar lugar</button>
    </div>
  </form>`);

  const f = $('#f-lugar');
  const pintarUbi = () => {
    $('#ubi').textContent = s.lat !== null
      ? `✓ Escaneado: ${s.lat.toFixed(6)}, ${s.lng.toFixed(6)}${s.acc ? ` (precisión ±${Math.round(s.acc)} m)` : ''}`
      : 'Todavía sin escanear.';
    $('#escanear').textContent = s.lat !== null ? 'Escanear de nuevo' : 'Escanear este lugar';
  };
  const pintarTipo = () => {
    const tipo = f.elements.tipo.value;
    f.querySelectorAll('[data-reto]').forEach((el) => { el.hidden = tipo === 'referencia'; });
    f.querySelector('[data-premio]').hidden = tipo !== 'tesoro';
  };
  pintarUbi();
  pintarTipo();
  f.elements.tipo.addEventListener('change', pintarTipo);
  f.elements.acertijo.addEventListener('change', (e) => { $('#propio').hidden = e.target.value !== 'propio'; });
  $('#cancelar').addEventListener('click', alCancelar);
  $('#escanear').addEventListener('click', async () => {
    const fix = await escanearGps(f.elements.nombre.value.trim() || 'Escaneando lugar');
    if (!fix) return;
    Object.assign(s, fix);
    pintarUbi();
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
    Object.assign(s, { nombre: v('nombre'), icono: v('icono'), tipo: v('tipo'), pista: v('pista'), pistaExtra: v('pistaExtra'), premio: v('premio'), codigo: v('codigo') });
    s.acertijo = v('acertijo') === 'propio'
      ? { texto: v('acertijoTexto'), respuestas: v('acertijoResp').split(',').map((r) => r.trim()).filter(Boolean) }
      : { id: v('acertijo') };
    const reto = s.tipo !== 'referencia';
    const falta =
      (!s.nombre && 'Ponele un nombre al lugar.') ||
      (s.lat === null && 'Falta escanear la ubicación: parate en el lugar y tocá «Escanear este lugar».') ||
      (reto && !s.pista && 'Escribí la pista del lugar.') ||
      (reto && s.acertijo.texto !== undefined && (!s.acertijo.texto || !s.acertijo.respuestas.length) && 'Completá el acertijo y al menos una respuesta válida.');
    if (falta) {
      $('#msg').textContent = falta;
      return;
    }
    alGuardar(s);
  });
}
