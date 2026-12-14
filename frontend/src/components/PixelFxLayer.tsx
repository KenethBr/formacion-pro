import { useEffect, useRef } from 'react';
import { spawnBurst, spawnTrail } from '../lib/fx';

interface PixelFxLayerProps {
  enabled: boolean;
  burstTrigger?: { x: number; y: number; id: number } | null;
}

export function PixelFxLayer({ enabled, burstTrigger }: PixelFxLayerProps) {
  const layerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!enabled) return;
    const layer = layerRef.current;
    if (!layer) return;

    let lastTrail = 0;

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      const now = performance.now();
      if (now - lastTrail < 65) return;
      lastTrail = now;
      spawnTrail(layer, e.clientX, e.clientY);
    };

    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && target.closest('button, a, .pill-btn, .sprite-actor')) {
        spawnBurst(layer, e.clientX, e.clientY);
      }
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
    };
  }, [enabled]);

  useEffect(() => {
    if (!burstTrigger || !enabled || !layerRef.current) return;
    spawnBurst(layerRef.current, burstTrigger.x, burstTrigger.y);
  }, [burstTrigger, enabled]);

  return <div ref={layerRef} className="fx-layer" aria-hidden="true" />;
}
