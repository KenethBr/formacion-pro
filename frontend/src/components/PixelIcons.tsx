/** Colección de íconos SVG monocromáticos 16x16 con estética pixel-art (`crispEdges`). */

/** Propiedades comunes para los íconos SVG pixel-art. */
interface IconProps {
  size?: number;
}

/** Ícono pixel-art de marca (monograma FP). */
export function PixelBrandIcon({ size = 20 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="currentColor" shapeRendering="crispEdges" aria-hidden="true">
      <rect x="2" y="2" width="12" height="2" />
      <rect x="2" y="4" width="2" height="10" />
      <rect x="4" y="7" width="8" height="2" />
      <rect x="10" y="9" width="2" height="5" />
      <rect x="12" y="9" width="2" height="2" />
    </svg>
  );
}

/** Ícono pixel-art de sol para el cambio a modo claro. */
export function PixelSunIcon({ size = 16 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="currentColor" shapeRendering="crispEdges" aria-hidden="true">
      <rect x="7" y="1" width="2" height="2" />
      <rect x="7" y="13" width="2" height="2" />
      <rect x="1" y="7" width="2" height="2" />
      <rect x="13" y="7" width="2" height="2" />
      <rect x="3" y="3" width="2" height="2" />
      <rect x="11" y="3" width="2" height="2" />
      <rect x="3" y="11" width="2" height="2" />
      <rect x="11" y="11" width="2" height="2" />
      <rect x="5" y="5" width="6" height="6" />
    </svg>
  );
}

/** Ícono pixel-art de luna para el cambio a modo oscuro. */
export function PixelMoonIcon({ size = 16 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="currentColor" shapeRendering="crispEdges" aria-hidden="true">
      <rect x="6" y="2" width="4" height="2" />
      <rect x="4" y="4" width="4" height="2" />
      <rect x="3" y="6" width="4" height="4" />
      <rect x="4" y="10" width="4" height="2" />
      <rect x="6" y="12" width="6" height="2" />
      <rect x="10" y="10" width="3" height="2" />
    </svg>
  );
}

/** Ícono pixel-art de calendario para fechas y horarios de talleres. */
export function PixelCalendarIcon({ size = 14 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="currentColor" shapeRendering="crispEdges" aria-hidden="true">
      <rect x="4" y="1" width="2" height="2" />
      <rect x="10" y="1" width="2" height="2" />
      <rect x="2" y="3" width="12" height="2" />
      <rect x="2" y="5" width="2" height="9" />
      <rect x="12" y="5" width="2" height="9" />
      <rect x="2" y="13" width="12" height="2" />
      <rect x="5" y="7" width="2" height="2" />
      <rect x="9" y="7" width="2" height="2" />
      <rect x="5" y="10" width="2" height="2" />
    </svg>
  );
}

/** Ícono pixel-art de pin para la ubicación o modalidad del taller. */
export function PixelPinIcon({ size = 14 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="currentColor" shapeRendering="crispEdges" aria-hidden="true">
      <rect x="5" y="1" width="6" height="2" />
      <rect x="3" y="3" width="2" height="4" />
      <rect x="11" y="3" width="2" height="4" />
      <rect x="7" y="4" width="2" height="2" />
      <rect x="4" y="7" width="2" height="2" />
      <rect x="10" y="7" width="2" height="2" />
      <rect x="5" y="9" width="6" height="2" />
      <rect x="7" y="11" width="2" height="4" />
    </svg>
  );
}

/** Ícono pixel-art de usuario para el indicador de rol en la barra de navegación. */
export function PixelUsersIcon({ size = 14 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="currentColor" shapeRendering="crispEdges" aria-hidden="true">
      <rect x="6" y="2" width="4" height="4" />
      <rect x="3" y="8" width="10" height="2" />
      <rect x="2" y="10" width="12" height="4" />
    </svg>
  );
}

/** Ícono pixel-art de signo más para acciones de creación de talleres. */
export function PixelPlusIcon({ size = 14 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="currentColor" shapeRendering="crispEdges" aria-hidden="true">
      <rect x="7" y="2" width="2" height="12" />
      <rect x="2" y="7" width="12" height="2" />
    </svg>
  );
}

/** Ícono pixel-art de descarga para enlaces de brochure firmado en S3. */
export function PixelDownloadIcon({ size = 14 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="currentColor" shapeRendering="crispEdges" aria-hidden="true">
      <rect x="7" y="2" width="2" height="7" />
      <rect x="5" y="7" width="2" height="2" />
      <rect x="9" y="7" width="2" height="2" />
      <rect x="7" y="9" width="2" height="2" />
      <rect x="2" y="12" width="12" height="2" />
    </svg>
  );
}

/** Ícono pixel-art de confirmación para talleres con cupo inscrito. */
export function PixelCheckIcon({ size = 14 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="currentColor" shapeRendering="crispEdges" aria-hidden="true">
      <rect x="2" y="8" width="2" height="2" />
      <rect x="4" y="10" width="2" height="2" />
      <rect x="6" y="8" width="2" height="2" />
      <rect x="8" y="6" width="2" height="2" />
      <rect x="10" y="4" width="2" height="2" />
      <rect x="12" y="2" width="2" height="2" />
    </svg>
  );
}

/** Ícono pixel-art de candado para el botón de acceso/autenticación. */
export function PixelLockIcon({ size = 14 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="currentColor" shapeRendering="crispEdges" aria-hidden="true">
      <rect x="5" y="2" width="6" height="2" />
      <rect x="4" y="4" width="2" height="3" />
      <rect x="10" y="4" width="2" height="3" />
      <rect x="3" y="7" width="10" height="7" />
    </svg>
  );
}
