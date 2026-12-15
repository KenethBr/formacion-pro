/** Renderizador SVG memoizado para los sprites pixel-art definidos en `lib/sprites.ts`. */

import { memo, useMemo, type CSSProperties } from 'react';
import { buildRects, SPRITES, type SpriteName } from '../lib/sprites';

/** Propiedades de tamaño, orientación y accesibilidad para `PixelSprite`. */
interface PixelSpriteProps {
  name: SpriteName;
  /** Ancho en px (se ignora con `fluid`). */
  size?: number;
  /** Ocupa el 100% del ancho de su contenedor. */
  fluid?: boolean;
  flip?: boolean;
  className?: string;
  style?: CSSProperties;
  /** Si se indica, el sprite se anuncia a lectores de pantalla; si no, es decorativo. */
  title?: string;
}

/**
 * Dibuja un sprite pixel-art en SVG con `crispEdges` y rectángulos fusionados por fila.
 */
export const PixelSprite = memo(function PixelSprite({
  name,
  size = 48,
  fluid = false,
  flip = false,
  className,
  style,
  title,
}: PixelSpriteProps) {
  const def = SPRITES[name];
  const rects = useMemo(() => buildRects(def), [def]);
  const width = def.grid[0].length;
  const height = def.grid.length;

  const svgStyle: CSSProperties = {
    display: 'block',
    ...(fluid ? { width: '100%', height: 'auto' } : {}),
    ...(flip ? { transform: 'scaleX(-1)' } : {}),
    ...style,
  };

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      width={fluid ? undefined : size}
      height={fluid ? undefined : Math.round((size * height) / width)}
      shapeRendering="crispEdges"
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      focusable="false"
      className={className}
      style={svgStyle}
    >
      {rects.map((r) => (
        // Altura 1.02 evita grietas subpíxel entre filas al escalar el SVG
        <rect key={`${r.x}-${r.y}-${r.color}`} x={r.x} y={r.y} width={r.w} height={1.02} fill={r.color} />
      ))}
    </svg>
  );
});
