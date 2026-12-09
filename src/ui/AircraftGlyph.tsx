import type { SVGProps } from 'react';

export type AircraftSizeClass =
  | 'turboprop'
  | 'regional'
  | 'narrow'
  | 'wide'
  | 'freighter'
  | 'flagship';

export interface AircraftGlyphProps extends SVGProps<SVGSVGElement> {
  sizeClass: AircraftSizeClass;
  size?: number;
  bearingDeg?: number;
  title?: string;
}

/**
 * Original top-down aircraft silhouettes per size class (24x24 viewBox, nose up).
 * Designed for map overlays (rotatable to route bearing) and Fleet/Market cards.
 */
export function AircraftGlyph({
  sizeClass,
  size = 20,
  bearingDeg = 0,
  title,
  style,
  ...rest
}: AircraftGlyphProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden={title || rest['aria-label'] ? undefined : true}
      role={title || rest['aria-label'] ? 'img' : undefined}
      style={{
        transform: bearingDeg ? `rotate(${bearingDeg}deg)` : undefined,
        flexShrink: 0,
        ...style,
      }}
      {...rest}
    >
      {title && <title>{title}</title>}
      {sizeClass === 'turboprop' && (
        /* Straight high-aspect wing, slim fuselage, T-tail */
        <path d="M12 2.5c.8 0 1.25 1.1 1.25 2.4V9.2l7.5 1.1v1.7l-7.5-.4v6.3l3.1 1.3v1.3L12 19.6l-4.35.9v-1.3l3.1-1.3v-6.3l-7.5.4v-1.7l7.5-1.1V4.9c0-1.3.45-2.4 1.25-2.4Zm-4.8 6.4h1.6v1.1H7.2V8.9Zm8 0h1.6v1.1h-1.6V8.9Z" />
      )}
      {sizeClass === 'regional' && (
        /* Compact swept wing, rear-engine silhouette */
        <path d="M12 2.8c.85 0 1.35 1.15 1.35 2.6v4.1l6.65 3.1v1.7l-6.65-1.5v4.3l2.9 1.6v1.4L12 19l-4.25 1.1v-1.4l2.9-1.6v-4.3L4 14.3v-1.7l6.65-3.1V5.4c0-1.45.5-2.6 1.35-2.6Z" />
      )}
      {sizeClass === 'narrow' && (
        /* Classic twin-jet swept wing (737/A320 class) */
        <path d="M12 2c.9 0 1.45 1.3 1.45 2.9v3.6l7.8 4.4v1.8l-7.8-2v4.9l3.35 1.9v1.5L12 19.8 7.2 21v-1.5l3.35-1.9v-4.9l-7.8 2v-1.8l7.8-4.4V4.9C10.55 3.3 11.1 2 12 2Z" />
      )}
      {sizeClass === 'wide' && (
        /* Broad fuselage, long swept wing with twin underwing nacelles (787/A350) */
        <path d="M12 1.8c1.1 0 1.85 1.45 1.85 3.2v3.1l8.4 4.9v2l-8.4-2.1v5.1l3.9 2.1v1.6L12 20.4l-5.75 1.3v-1.6l3.9-2.1v-5.1l-8.4 2.1v-2l8.4-4.9V5c0-1.75.75-3.2 1.85-3.2Z" />
      )}
      {sizeClass === 'freighter' && (
        /* Heavy widebody with distinct boxy nose & reinforced twin-pod wings */
        <path d="M12 2c1.25 0 2.05 1.25 2.05 3v2.9l8.2 4.6v2.2l-8.2-2v5.2l3.8 2v1.7L12 20.3l-5.85 1.3v-1.7l3.8-2v-5.2l-8.2 2v-2.2l8.2-4.6V5c0-1.75.8-3 2.05-3Zm-1.1 3.8v4.2h2.2V5.8h-2.2Z" />
      )}
      {sizeClass === 'flagship' && (
        /* Four-engine superjumbo wide wing + double-deck fuselage (A380/747) */
        <path d="M12 1.5c1.3 0 2.15 1.6 2.15 3.5v2.6l8.6 5.3v2.1l-8.6-2.2v5.4l4.3 2.2v1.7L12 20.7l-6.45 1.4v-1.7l4.3-2.2v-5.4l-8.6 2.2v-2.1l8.6-5.3V5c0-1.9.85-3.5 2.15-3.5Z" />
      )}
    </svg>
  );
}
