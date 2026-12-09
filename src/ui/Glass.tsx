import { createContext, forwardRef, useContext } from 'react';
import type { HTMLAttributes } from 'react';

export const InsideGlassContext = createContext(false);

export type GlassVariant = 'regular' | 'subtle' | 'clear';
export type GlassElevation = 'chrome' | 'popover' | 'sheet';
export type GlassRadius = 'sheet' | 'inspector' | 'card' | 'control' | 'capsule';

export interface GlassProps extends HTMLAttributes<HTMLDivElement> {
  /**
   * 'regular' = default for anything containing text.
   * 'subtle'  = lighter chrome.
   * 'clear'   = ONLY over media/map imagery (includes dark dimming layer).
   */
  variant?: GlassVariant;
  elevation?: GlassElevation;
  radius?: GlassRadius;
  /** Override nested-glass guard only when rendering in a portal (e.g., Sheet/Popover). */
  portalRoot?: boolean;
}

const RADIUS_MAP: Record<GlassRadius, string> = {
  sheet: 'var(--radius-sheet)',
  inspector: 'var(--radius-inspector)',
  card: 'var(--radius-card)',
  control: 'var(--radius-control)',
  capsule: 'var(--radius-capsule)',
};

export const Glass = forwardRef<HTMLDivElement, GlassProps>(function Glass(
  {
    variant = 'regular',
    elevation = 'chrome',
    radius = 'card',
    portalRoot = false,
    className = '',
    style,
    children,
    ...rest
  },
  ref,
) {
  const isNested = useContext(InsideGlassContext) && !portalRoot;

  const classes = isNested
    ? ['glass-nested', className].filter(Boolean).join(' ')
    : [
        variant === 'clear' ? 'glass--clear' : 'glass',
        variant === 'subtle' ? 'glass--subtle' : '',
        elevation === 'popover' ? 'glass--popover' : '',
        elevation === 'sheet' ? 'glass--sheet' : '',
        className,
      ]
        .filter(Boolean)
        .join(' ');

  return (
    <InsideGlassContext.Provider value={true}>
      <div
        ref={ref}
        className={classes}
        style={{
          borderRadius: RADIUS_MAP[radius],
          ...style,
        }}
        {...rest}
      >
        {children}
      </div>
    </InsideGlassContext.Provider>
  );
});
