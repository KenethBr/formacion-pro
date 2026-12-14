const COLORS = ['#38bdf8', '#facc15', '#f472b6', '#4ade80', '#a78bfa'];
const MAX_NODES = 90;

function trim(layer: HTMLElement): void {
  while (layer.childElementCount > MAX_NODES && layer.firstElementChild) {
    layer.firstElementChild.remove();
  }
}

function pickColor(): string {
  return COLORS[Math.floor(Math.random() * COLORS.length)];
}

/** Explosion de pixeles al hacer clic o tocar. */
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
    el.style.setProperty('--dx', `${(Math.cos(angle) * dist).toFixed(1)}px`);
    el.style.setProperty('--dy', `${(Math.sin(angle) * dist).toFixed(1)}px`);
    el.addEventListener('animationend', () => el.remove(), { once: true });
    layer.appendChild(el);
  }
  trim(layer);
}

/** Pixel suelto que se desvanece detras del cursor. */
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
