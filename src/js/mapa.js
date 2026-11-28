// Minimapa del terreno: perímetro, zonas exploradas, lugares y posición del jugador.
import { esc } from './ui.js';

const f = (n) => n.toFixed(1);

/**
 * Dibuja el mapa dentro de un contenedor y devuelve cómo actualizarlo.
 * @param {HTMLElement} caja
 * @param {ReturnType<typeof import('./terreno.js').prepararTerreno>} terreno
 * @param {{id:string, icono:string, lat:number, lng:number}[]} lugares
 */
export function crearMapa(caja, terreno, lugares) {
  if (!caja || !terreno) {
    if (caja) caja.hidden = true;
    return { actualizar() {}, girar() {} };
  }
  const { x, y, w, h } = terreno.caja;
  const u = Math.max(w, h) / 20; // tamaño base de los marcadores, en metros del mapa
  const l = terreno.lado;
  caja.style.aspectRatio = String(Math.min(3.2, Math.max(1.1, w / h)));
  caja.innerHTML = `<svg viewBox="${f(x)} ${f(y)} ${f(w)} ${f(h)}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Mapa del terreno">
    <g class="celdas">${terreno.celdas.map((c) => `<rect x="${f(c.x - l / 2)}" y="${f(c.y - l / 2)}" width="${f(l)}" height="${f(l)}"/>`).join('')}</g>
    <polygon class="perimetro" points="${terreno.poligono.map((p) => `${f(p.x)},${f(p.y)}`).join(' ')}"/>
    <circle class="objetivo" r="0" hidden/>
    ${lugares.map((s) => {
      const p = terreno.proyectar(s);
      return `<g class="lugar" data-id="${esc(s.id)}" transform="translate(${f(p.x)} ${f(p.y)})">
        <circle r="${f(u * 0.8)}"/>
        <text class="icono" font-size="${f(u)}" dy="0.36em">${esc(s.icono)}</text>
        <text class="incognita" font-size="${f(u)}" dy="0.36em">?</text></g>`;
    }).join('')}
    <g class="norte" transform="translate(${f(x + w - u * 1.1)} ${f(y + u * 1.3)}) rotate(${f(terreno.giro)})">
      <path d="M0 ${f(-u * 0.9)} L${f(u * 0.4)} ${f(u * 0.5)} L0 ${f(u * 0.2)} L${f(-u * 0.4)} ${f(u * 0.5)}Z"/></g>
    <g class="jugador" hidden>
      <path class="cono" d="M0 0 L${f(-u * 1.1)} ${f(-u * 2.4)} L${f(u * 1.1)} ${f(-u * 2.4)}Z"/>
      <circle class="halo" r="${f(u * 0.85)}"/><circle class="punto" r="${f(u * 0.42)}"/></g>
  </svg>`;

  const celdas = [...caja.querySelectorAll('.celdas rect')];
  const marcas = new Map([...caja.querySelectorAll('.lugar')].map((g) => [g.dataset.id, g]));
  const zona = caja.querySelector('.objetivo');
  const jugador = caja.querySelector('.jugador');
  const cono = caja.querySelector('.cono');
  let punto = null;

  function girar(rumbo) {
    if (!punto) return;
    cono.toggleAttribute('hidden', rumbo === null);
    const ang = rumbo === null ? 0 : rumbo + terreno.giro;
    jugador.setAttribute('transform', `translate(${f(punto.x)} ${f(punto.y)}) rotate(${f(ang)})`);
  }

  return {
    girar,
    /**
     * @param {Object} e
     * @param {{lat:number,lng:number}|null} e.pos
     * @param {number|null} e.rumbo
     * @param {Iterable<number>} [e.exploradas] índices de celdas ya recorridas
     * @param {Set<string>} [e.revelados] ids de lugares ya descubiertos
     * @param {{lat:number,lng:number,radio:number}|null} [e.zona]
     * @param {boolean} [e.todo] muestra todos los lugares (vista del director)
     */
    actualizar({ pos, rumbo = null, exploradas = [], revelados = new Set(), zona: z = null, todo = false }) {
      for (const i of exploradas) celdas[i]?.classList.add('on');
      marcas.forEach((g, id) => g.classList.toggle('visto', todo || revelados.has(id)));
      if (z) {
        const p = terreno.proyectar(z);
        zona.setAttribute('cx', f(p.x));
        zona.setAttribute('cy', f(p.y));
        zona.setAttribute('r', f(z.radio));
      }
      zona.toggleAttribute('hidden', !z);
      if (pos) {
        const p = terreno.proyectar(pos);
        // Si el jugador sale del mapa, el marcador queda pegado al borde.
        punto = { x: Math.min(x + w - u, Math.max(x + u, p.x)), y: Math.min(y + h - u, Math.max(y + u, p.y)) };
        girar(rumbo);
      }
      jugador.toggleAttribute('hidden', !pos);
    },
  };
}
