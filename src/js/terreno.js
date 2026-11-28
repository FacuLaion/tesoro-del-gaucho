// Geometría del minimapa: pasa de coordenadas GPS a un plano en metros,
// lo gira para que el lado largo del terreno quede horizontal y arma la
// grilla de celdas que se van "explorando". Módulo puro (sin navegador).

const M_POR_GRADO = 111195;
const rad = (d) => (d * Math.PI) / 180;
const ubicado = (p) => p && Number.isFinite(p.lat) && Number.isFinite(p.lng);

/** Metros al este (x) y al norte (y) de un origen. */
export function aLocal(origen, p) {
  return {
    x: (p.lng - origen.lng) * M_POR_GRADO * Math.cos(rad(origen.lat)),
    y: (p.lat - origen.lat) * M_POR_GRADO,
  };
}

/** Casco convexo (cadena monótona de Andrew). */
export function cascoConvexo(puntos) {
  const p = [...puntos].sort((a, b) => a.x - b.x || a.y - b.y);
  if (p.length < 3) return p;
  const cruz = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const mitad = (lista) => {
    const h = [];
    for (const q of lista) {
      while (h.length >= 2 && cruz(h[h.length - 2], h[h.length - 1], q) <= 0) h.pop();
      h.push(q);
    }
    h.pop();
    return h;
  };
  return mitad(p).concat(mitad([...p].reverse()));
}

/** ¿El punto está dentro del polígono? (trazado de rayos) */
export function dentro(poligono, p) {
  let adentro = false;
  for (let i = 0, j = poligono.length - 1; i < poligono.length; j = i++) {
    const a = poligono[i];
    const b = poligono[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) {
      adentro = !adentro;
    }
  }
  return adentro;
}

/**
 * Ángulo del lado largo del terreno, en grados antihorarios desde el este,
 * dentro de (-90, 90] para que el norte nunca quede apuntando hacia abajo.
 */
export function ejeLargo(puntos) {
  let mejor = { area: Infinity, ang: 0 };
  for (let a = 0; a < 180; a += 2) {
    const c = Math.cos(rad(a));
    const s = Math.sin(rad(a));
    let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
    for (const p of puntos) {
      const u = p.x * c + p.y * s;
      const v = -p.x * s + p.y * c;
      minU = Math.min(minU, u); maxU = Math.max(maxU, u);
      minV = Math.min(minV, v); maxV = Math.max(maxV, v);
    }
    const w = maxU - minU;
    const h = maxV - minV;
    if (w * h < mejor.area - 1e-6) mejor = { area: w * h, ang: h > w ? a + 90 : a };
  }
  const ang = mejor.ang % 180;
  return ang > 90 ? ang - 180 : ang;
}

/**
 * Prepara todo lo necesario para dibujar el mapa.
 * @param {{lat:number,lng:number}[]} perimetro  Esquinas marcadas (puede venir vacío)
 * @param {{lat:number,lng:number}[]} lugares    Lugares escaneados
 * @returns {null | {poligono:{x:number,y:number}[], caja:{x:number,y:number,w:number,h:number},
 *   giro:number, lado:number, celdas:{x:number,y:number}[], proyectar:(p:{lat:number,lng:number})=>{x:number,y:number}}}
 */
export function prepararTerreno(perimetro = [], lugares = [], margen = 7) {
  const esquinas = perimetro.filter(ubicado);
  const sitios = lugares.filter(ubicado);
  const todos = [...esquinas, ...sitios];
  if (!todos.length) return null;
  const origen = {
    lat: todos.reduce((a, p) => a + p.lat, 0) / todos.length,
    lng: todos.reduce((a, p) => a + p.lng, 0) / todos.length,
  };

  // Con 3 esquinas o más se usa el perímetro marcado; si no, un contorno
  // automático que rodea los lugares con 12 m de aire.
  let base;
  if (esquinas.length >= 3) {
    base = esquinas.map((p) => aLocal(origen, p));
  } else {
    base = [];
    for (const p of todos.map((q) => aLocal(origen, q))) {
      for (let a = 0; a < 360; a += 45) {
        base.push({ x: p.x + 12 * Math.cos(rad(a)), y: p.y + 12 * Math.sin(rad(a)) });
      }
    }
  }
  const casco = cascoConvexo(base);
  const giro = ejeLargo(casco);
  const c = Math.cos(rad(giro));
  const s = Math.sin(rad(giro));
  // Gira el plano y da vuelta el eje vertical (en pantalla "y" crece hacia abajo).
  const girar = (p) => ({ x: p.x * c + p.y * s, y: p.x * s - p.y * c });
  const proyectar = (p) => girar(aLocal(origen, p));

  const poligono = casco.map(girar);
  const visibles = [...poligono, ...sitios.map(proyectar)];
  const minX = Math.min(...visibles.map((p) => p.x)) - margen;
  const maxX = Math.max(...visibles.map((p) => p.x)) + margen;
  const minY = Math.min(...visibles.map((p) => p.y)) - margen;
  const maxY = Math.max(...visibles.map((p) => p.y)) + margen;

  const px = poligono.map((p) => p.x);
  const py = poligono.map((p) => p.y);
  const area = (Math.max(...px) - Math.min(...px)) * (Math.max(...py) - Math.min(...py));
  const lado = Math.max(5, Math.sqrt(area / 350));
  const celdas = [];
  for (let y = Math.min(...py) + lado / 2; y < Math.max(...py); y += lado) {
    for (let x = Math.min(...px) + lado / 2; x < Math.max(...px); x += lado) {
      if (dentro(poligono, { x, y })) celdas.push({ x, y });
    }
  }
  return { poligono, caja: { x: minX, y: minY, w: maxX - minX, h: maxY - minY }, giro, lado, celdas, proyectar };
}

/** Índices de las celdas que quedan al alcance de un punto ya proyectado. */
export function celdasCerca(terreno, p, radio = terreno.lado * 1.5) {
  const cerca = [];
  terreno.celdas.forEach((c, i) => {
    if (Math.hypot(c.x - p.x, c.y - p.y) <= radio) cerca.push(i);
  });
  return cerca;
}
