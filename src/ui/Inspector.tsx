import { resolveReducedMotion, useThemeStore } from '@/state/themeStore';
import { X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ReactNode, PointerEvent as ReactPointerEvent } from 'react';
import { Button } from './Button';
import { InsideGlassContext } from './Glass';
import { FADE_REDUCED, SPRING_UI, getTransition } from './motion';
import './Inspector.css';

export type InspectorSide = 'trailing' | 'leading';

export interface InspectorProps {
  open: boolean;
  onClose?: () => void;
  side?: InspectorSide;
  /** Floating fixed over map (default) or inline embedded (for style guide showcase). */
  floating?: boolean;
  title: string;
  eyebrow?: ReactNode;
  subtitle?: string;
  headerActions?: ReactNode;
  footer?: ReactNode;
  defaultWidth?: number;
  minWidth?: number;
  maxWidth?: number;
  children: ReactNode;
}

export function Inspector({
  open,
  onClose,
  side = 'trailing',
  floating = true,
  title,
  eyebrow,
  subtitle,
  headerActions,
  footer,
  defaultWidth = 360,
  minWidth = 320,
  maxWidth = 520,
  children,
}: InspectorProps) {
  const [width, setWidth] = useState(defaultWidth);
  const draggingRef = useRef<{ startX: number; startW: number } | null>(null);
  const reduceMotionPref = useThemeStore((s) => s.reduceMotion);
  const reducedMotion = resolveReducedMotion(reduceMotionPref);

  const onResizeStart = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      e.preventDefault();
      draggingRef.current = { startX: e.clientX, startW: width };
      const target = e.currentTarget;
      target.setPointerCapture(e.pointerId);

      const onMove = (ev: PointerEvent) => {
        const drag = draggingRef.current;
        if (!drag) return;
        const delta = side === 'trailing' ? drag.startX - ev.clientX : ev.clientX - drag.startX;
        const next = Math.max(minWidth, Math.min(maxWidth, drag.startW + delta));
        setWidth(next);
      };

      const onUp = () => {
        draggingRef.current = null;
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    },
    [width, side, minWidth, maxWidth],
  );

  useEffect(() => {
    if (!open || !floating || !onClose) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        // Yield Escape to modal sheets / command palettes (innermost-first rule)
        if (
          document.documentElement.hasAttribute('data-sheet-open') ||
          document.querySelector('[role="dialog"][aria-modal="true"]')
        ) {
          return;
        }
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, floating, onClose]);

  const slideOffset = side === 'trailing' ? 28 : -28;

  return (
    <AnimatePresence>
      {open && (
        <motion.aside
          aria-label={title}
          className={[
            'glass',
            'inspector-panel',
            floating ? 'inspector-panel--floating' : '',
            floating ? `inspector-panel--${side}` : '',
          ]
            .filter(Boolean)
            .join(' ')}
          style={{ width }}
          initial={reducedMotion ? { opacity: 0 } : { opacity: 0, x: slideOffset }}
          animate={reducedMotion ? { opacity: 1 } : { opacity: 1, x: 0 }}
          exit={reducedMotion ? { opacity: 0 } : { opacity: 0, x: slideOffset }}
          transition={reducedMotion ? FADE_REDUCED : getTransition(false, SPRING_UI)}
        >
          <InsideGlassContext.Provider value={true}>
            <div
              role="separator"
              aria-orientation="vertical"
              aria-label="Resize inspector panel"
              aria-valuenow={width}
              aria-valuemin={minWidth}
              aria-valuemax={maxWidth}
              tabIndex={0}
              className={`inspector-resize-handle inspector-resize-handle--${side}`}
              onPointerDown={onResizeStart}
              onKeyDown={(e) => {
                const step = e.shiftKey ? 24 : 12;
                if (e.key === 'ArrowLeft') {
                  e.preventDefault();
                  setWidth((w) =>
                    Math.max(
                      minWidth,
                      Math.min(maxWidth, side === 'trailing' ? w + step : w - step),
                    ),
                  );
                } else if (e.key === 'ArrowRight') {
                  e.preventDefault();
                  setWidth((w) =>
                    Math.max(
                      minWidth,
                      Math.min(maxWidth, side === 'trailing' ? w - step : w + step),
                    ),
                  );
                }
              }}
            />

            <header className="inspector-header">
              <div className="inspector-header__titles">
                {eyebrow && <div className="inspector-header__eyebrow">{eyebrow}</div>}
                <h3 className="t-title-2" style={{ margin: 0 }}>
                  {title}
                </h3>
                {subtitle && (
                  <p className="t-caption" style={{ margin: '2px 0 0' }}>
                    {subtitle}
                  </p>
                )}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                {headerActions}
                {onClose && (
                  <Button
                    roleVariant="plain"
                    size="sm"
                    iconOnly
                    shape="capsule"
                    aria-label={`Close ${title} inspector`}
                    onClick={onClose}
                  >
                    <X size={16} strokeWidth={1.75} aria-hidden="true" />
                  </Button>
                )}
              </div>
            </header>

            <div className="inspector-body scroll-edge-mask">{children}</div>

            {footer && <footer className="inspector-footer">{footer}</footer>}
          </InsideGlassContext.Provider>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
