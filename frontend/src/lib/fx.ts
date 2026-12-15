/**
 * @file Motor ligero de partículas pixel-art basado en nodos DOM y animaciones CSS.
 * Genera estelas detrás del cursor y explosiones de píxeles en eventos de clic sin bloquear el render de React.
 */

const COLORS = ['#38bdf8', '#facc15', '#f472b6', '#4ade80', '#a78bfa'];
const MAX_NODES = 90;

// Recorta los nodos más antiguos cuando se supera el tope para evitar acumulación de DOM en clics rápidos
function trim(layer: HTMLElement): void {
  while (layer.childElementCount > MAX_NODES && layer.firstElementChild) {
    layer.firstElementChild.remove();
  }
}

function pickColor(): string {
  return COLORS[Math.floor(Math.random() * COLORS.length)];
}

/**
 * Emite una explosión radial de partículas pixeladas desde las coordenadas de pantalla indicadas.
 *
 * @param layer - Contenedor DOM fijo donde se insertan los nodos temporales de partículas.
 * @param x - Coordenada horizontal del viewport en píxeles.
 * @param y - Coordenada vertical del viewport en píxeles.
 */
export function spawnBurst(layer: HTMLElement, x: number, y: number): void {
  const count = 10;
  for (let i = 0; i < count; i += 1) {
    const el = document.createElement('span');
    el.className = 'fx-px';
    const angle = (Math.PI * 2 * i) / count + Math.random() * 0.5;
    const dist = 24 + Math.random() * 34;
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    el.style.background = pickColor();
    // Pasa el desplazamiento objetivo mediante variables CSS consumidas por el keyframe `.fx-px`
    el.style.setProperty('--dx', `${(Math.cos(angle) * dist).toFixed(1)}px`);
    el.style.setProperty('--dy', `${(Math.sin(angle) * dist).toFixed(1)}px`);
    el.addEventListener('animationend', () => el.remove(), { once: true });
    layer.appendChild(el);
  }
  trim(layer);
}

/**
 * Inserta un píxel individual que se desvanece detrás del cursor al desplazarse.
 *
 * @param layer - Contenedor DOM fijo de efectos visuales.
 * @param x - Coordenada horizontal del viewport en píxeles.
 * @param y - Coordenada vertical del viewport en píxeles.
 */
export function spawnTrail(layer: HTMLElement, x: number, y: number): void {
  const el = document.createElement('span');
  el.className = 'fx-trail';
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
  el.style.background = pickColor();
  el.addEventListener('animationend', () => el.remove(), { once: true });
  layer.appendChild(el);
  trim(layer);
}
