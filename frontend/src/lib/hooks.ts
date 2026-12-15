/**
 * @file Hooks personalizados de React para accesibilidad, animaciones 8-bit e interacción.
 * Incluye detección de `prefers-reduced-motion` y puntero fino, paralaje por mouse,
 * contadores animados, máquina de escribir, inclinación 3D y secuencia Konami.
 */

import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';

/**
 * Evalúa de forma reactiva una media query CSS usando `window.matchMedia`.
 *
 * @param query - Expresión de media query (por ejemplo, `(prefers-reduced-motion: reduce)`).
 * @returns `true` mientras la media query coincida con el entorno actual.
 */
export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(() => typeof window !== 'undefined' && window.matchMedia(query).matches);

  useEffect(() => {
    const mq = window.matchMedia(query);
    const onChange = () => setMatches(mq.matches);
    onChange();
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [query]);

  return matches;
}

/** Indica si el usuario solicitó reducir animaciones a nivel del sistema operativo (`prefers-reduced-motion`). */
export const usePrefersReducedMotion = () => useMediaQuery('(prefers-reduced-motion: reduce)');

/** Indica si el dispositivo dispone de puntero preciso con soporte de hover (mouse/trackpad). */
export const useFinePointer = () => useMediaQuery('(hover: hover) and (pointer: fine)');

/**
 * Publica la posición normalizada del mouse (`-1` a `1`) en las variables CSS `--mx` y `--my`
 * del elemento raíz para impulsar efectos de paralaje sin provocar re-renders en React.
 *
 * @param enabled - Activa o restablece el seguimiento según preferencias de movimiento y puntero.
 */
export function useMouseParallax(enabled: boolean): void {
  useEffect(() => {
    const root = document.documentElement;
    if (!enabled) {
      root.style.setProperty('--mx', '0');
      root.style.setProperty('--my', '0');
      return;
    }

    let raf = 0;
    let tx = 0;
    let ty = 0;

    // Agrupa escrituras al DOM en un único requestAnimationFrame por cuadro
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      tx = (e.clientX / window.innerWidth - 0.5) * 2;
      ty = (e.clientY / window.innerHeight - 0.5) * 2;
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        root.style.setProperty('--mx', tx.toFixed(3));
        root.style.setProperty('--my', ty.toFixed(3));
      });
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    return () => {
      window.removeEventListener('pointermove', onMove);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [enabled]);
}

/**
 * Observa la entrada de un elemento en el viewport mediante `IntersectionObserver` (una sola vez).
 *
 * @returns Tupla `[ref, visible]` donde `visible` cambia a `true` al intersectar la pantalla.
 */
export function useReveal<T extends HTMLElement>(): [React.RefObject<T | null>, boolean] {
  const ref = useRef<T | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          io.disconnect();
        }
      },
      { threshold: 0.1, rootMargin: '0px 0px -30px 0px' }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return [ref, visible];
}

/**
 * Anima un contador numérico con suavizado cúbico desde su último valor hasta `target`.
 * Respeta `prefers-reduced-motion` actualizando el número de forma inmediata cuando está activo.
 *
 * @param target - Valor numérico final a mostrar.
 * @param duration - Duración de la transición en milisegundos.
 * @returns Valor interpolado actual listo para renderizar.
 */
export function useCountUp(target: number, duration = 420): number {
  const reduced = usePrefersReducedMotion();
  const [value, setValue] = useState(target);
  const fromRef = useRef(target);

  useEffect(() => {
    if (reduced || target === fromRef.current) {
      fromRef.current = target;
      setValue(target);
      return;
    }
    const from = fromRef.current;
    const start = performance.now();
    let raf = 0;

    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const next = Math.round(from + (target - from) * eased);
      fromRef.current = next;
      setValue(next);
      if (t < 1) raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, duration, reduced]);

  return value;
}

/**
 * Efecto de máquina de escribir que escribe, pausa y borra ciclando entre una lista de frases.
 * Cuando `enabled` es `false` (por ejemplo con movimiento reducido), muestra la primera frase estática.
 *
 * @param phrases - Arreglo constante y estable de frases a rotar.
 * @param enabled - Controla si la animación está activa.
 * @returns Subcadena visible en el instante actual.
 */
export function useTypewriter(phrases: readonly string[], enabled: boolean): string {
  const [text, setText] = useState(enabled ? '' : (phrases[0] ?? ''));

  useEffect(() => {
    if (!enabled) {
      setText(phrases[0] ?? '');
      return;
    }

    let phraseIdx = 0;
    let charIdx = 0;
    let deleting = false;
    let timer = 0;

    const step = () => {
      const phrase = phrases[phraseIdx];
      if (!deleting) {
        charIdx += 1;
        setText(phrase.slice(0, charIdx));
        if (charIdx >= phrase.length) {
          deleting = true;
          timer = window.setTimeout(step, 1900);
          return;
        }
        timer = window.setTimeout(step, 48);
      } else {
        charIdx -= 1;
        setText(phrase.slice(0, Math.max(0, charIdx)));
        if (charIdx <= 0) {
          deleting = false;
          phraseIdx = (phraseIdx + 1) % phrases.length;
          timer = window.setTimeout(step, 350);
          return;
        }
        timer = window.setTimeout(step, 22);
      }
    };

    timer = window.setTimeout(step, 400);
    return () => window.clearTimeout(timer);
  }, [phrases, enabled]);

  return text;
}

/**
 * Proporciona manejadores de puntero para inclinar tarjetas en 3D y mover el halo de brillo
 * mediante las variables CSS `--rx`, `--ry`, `--gx` y `--gy` (solo para mouse).
 *
 * @param enabled - Activa el cálculo de inclinación cuando los efectos visuales están habilitados.
 * @returns Objeto con `onPointerMove` y `onPointerLeave` para enlazar a un elemento JSX.
 */
export function useTilt(enabled: boolean) {
  const onPointerMove = useCallback(
    (e: ReactPointerEvent<HTMLElement>) => {
      if (!enabled || e.pointerType !== 'mouse') return;
      const el = e.currentTarget;
      const rect = el.getBoundingClientRect();
      const px = (e.clientX - rect.left) / rect.width;
      const py = (e.clientY - rect.top) / rect.height;
      el.style.setProperty('--rx', `${((0.5 - py) * 7).toFixed(2)}deg`);
      el.style.setProperty('--ry', `${((px - 0.5) * 9).toFixed(2)}deg`);
      el.style.setProperty('--gx', `${(px * 100).toFixed(1)}%`);
      el.style.setProperty('--gy', `${(py * 100).toFixed(1)}%`);
    },
    [enabled]
  );

  const onPointerLeave = useCallback((e: ReactPointerEvent<HTMLElement>) => {
    const el = e.currentTarget;
    el.style.setProperty('--rx', '0deg');
    el.style.setProperty('--ry', '0deg');
  }, []);

  return { onPointerMove, onPointerLeave };
}

const KONAMI = ['arrowup', 'arrowup', 'arrowdown', 'arrowdown', 'arrowleft', 'arrowright', 'arrowleft', 'arrowright', 'b', 'a'];

/**
 * Escucha globalmente la secuencia de teclado del código Konami (`↑↑↓↓←→←→BA`)
 * e invoca el callback al completarla, ignorando pulsaciones dentro de campos de formulario.
 *
 * @param onSuccess - Callback ejecutado cada vez que el usuario completa la secuencia.
 */
export function useKonami(onSuccess: () => void): void {
  const callbackRef = useRef(onSuccess);

  useEffect(() => {
    callbackRef.current = onSuccess;
  }, [onSuccess]);

  useEffect(() => {
    let index = 0;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      const key = e.key.toLowerCase();
      if (key === KONAMI[index]) {
        index += 1;
        if (index === KONAMI.length) {
          index = 0;
          callbackRef.current();
        }
      } else {
        // Si la tecla rompe la secuencia pero coincide con el inicio (ArrowUp), reinicia en 1
        index = key === KONAMI[0] ? 1 : 0;
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}
